"""
Email campaign logic – templates, campaigns, background sending, tracking, stats.

Mirrors app.services.campaign_service (the WhatsApp version) so both channels
behave the same way: campaigns start as Draft, sending runs in the background
and commits one message at a time so progress is visible live.
"""

import logging
import uuid
from datetime import datetime, timezone

from sqlalchemy import and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.db.session import async_session_factory
from app.email_channel import accounts, mailer
from app.email_channel.models import EmailCampaign, EmailMessage, EmailReply, EmailTemplate, EmailUnsubscribe
from app.email_channel.schemas import EmailCampaignIn, EmailCampaignStats, EmailTemplateIn
from app.models.company import Company
from app.models.contact import Contact

logger = logging.getLogger(__name__)

DRAFT, RUNNING, COMPLETED, FAILED, STOPPED = "Draft", "Running", "Completed", "Failed", "Stopped"
# Message status order: a later stage implies the earlier ones.
_STAGE = {"Sent": 1, "Opened": 2, "Clicked": 3}


class EmailError(ValueError):
    """Invalid operation (mapped to HTTP 400)."""


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _has_email():
    return and_(Contact.email.is_not(None), Contact.email != "")


def _sendable(company_id: uuid.UUID):
    """Contacts of this company with an email address that hasn't unsubscribed."""
    opted_out = select(EmailUnsubscribe.email).where(EmailUnsubscribe.company_id == company_id)
    return and_(Contact.company_id == company_id, _has_email(), func.lower(func.trim(Contact.email)).not_in(opted_out))


# ── Templates ────────────────────────────────────────────


async def list_templates(db: AsyncSession, company_id: uuid.UUID) -> list[EmailTemplate]:
    rows = await db.execute(
        select(EmailTemplate).where(EmailTemplate.company_id == company_id).order_by(EmailTemplate.created_at.desc())
    )
    return list(rows.scalars().all())


async def get_template(db: AsyncSession, company_id: uuid.UUID, template_id: uuid.UUID) -> EmailTemplate | None:
    return (
        await db.execute(
            select(EmailTemplate).where(and_(EmailTemplate.id == template_id, EmailTemplate.company_id == company_id))
        )
    ).scalar_one_or_none()


async def save_template(
    db: AsyncSession, company_id: uuid.UUID, data: EmailTemplateIn, template: EmailTemplate | None = None
) -> EmailTemplate:
    if template is None:
        template = EmailTemplate(company_id=company_id)
        db.add(template)
    template.name = data.name.strip()
    template.subject = data.subject.strip()
    template.body_html = data.body_html
    await db.flush()
    await db.refresh(template)
    return template


# ── Campaigns ────────────────────────────────────────────


async def count_email_contacts(db: AsyncSession, company_id: uuid.UUID) -> int:
    """Contacts a campaign would go to (have an email, not unsubscribed)."""
    return (await db.execute(select(func.count()).select_from(Contact).where(_sendable(company_id)))).scalar() or 0


async def create_campaign(db: AsyncSession, company_id: uuid.UUID, data: EmailCampaignIn) -> EmailCampaign:
    if await get_template(db, company_id, data.template_id) is None:
        raise EmailError("Template not found")
    campaign = EmailCampaign(
        company_id=company_id, template_id=data.template_id, name=data.name.strip(), status=DRAFT,
        track_engagement=data.track_engagement,
    )
    db.add(campaign)
    await db.flush()
    await db.refresh(campaign)
    return campaign


async def list_campaigns(db: AsyncSession, company_id: uuid.UUID) -> list[EmailCampaign]:
    rows = await db.execute(
        select(EmailCampaign).where(EmailCampaign.company_id == company_id).order_by(EmailCampaign.created_at.desc())
    )
    return list(rows.scalars().all())


async def get_campaign(db: AsyncSession, company_id: uuid.UUID, campaign_id: uuid.UUID) -> EmailCampaign | None:
    return (
        await db.execute(
            select(EmailCampaign).where(and_(EmailCampaign.id == campaign_id, EmailCampaign.company_id == company_id))
        )
    ).scalar_one_or_none()


async def delete_campaign(db: AsyncSession, campaign: EmailCampaign) -> None:
    if campaign.status == RUNNING:
        raise EmailError("Stop the campaign before deleting it")
    await db.delete(campaign)
    await db.flush()


async def stop_campaign(db: AsyncSession, campaign: EmailCampaign) -> EmailCampaign:
    if campaign.status != RUNNING:
        raise EmailError(f"Only running campaigns can be stopped (current: {campaign.status})")
    campaign.status = STOPPED
    await db.flush()
    await db.refresh(campaign)
    return campaign


async def prepare_start(db: AsyncSession, company: Company, campaign: EmailCampaign) -> EmailCampaign:
    """Validate and atomically move the campaign to Running (before the background task)."""
    if campaign.status != DRAFT:
        raise EmailError(f"Campaign cannot be started from '{campaign.status}' status")
    if not campaign.template_id or await get_template(db, company.id, campaign.template_id) is None:
        raise EmailError("The campaign's template no longer exists")
    if await accounts.account_for(db, company.id) is None:
        raise EmailError("Connect the mailbox to send from first (Email → Email settings).")
    total = await count_email_contacts(db, company.id)
    if total == 0:
        raise EmailError("No contacts to email: add contacts with an email address (and not unsubscribed).")

    result = await db.execute(
        EmailCampaign.__table__.update()
        .where(and_(EmailCampaign.id == campaign.id, EmailCampaign.status == DRAFT))
        .values(status=RUNNING, total_contacts=total, sent_at=_now())
    )
    if result.rowcount != 1:
        raise EmailError("Campaign is already being started")
    await db.commit()
    await db.refresh(campaign)
    return campaign


async def _status(db: AsyncSession, campaign_id: uuid.UUID) -> str | None:
    return (await db.execute(select(EmailCampaign.status).where(EmailCampaign.id == campaign_id))).scalar_one_or_none()


async def _finish(db: AsyncSession, campaign_id: uuid.UUID, status: str) -> None:
    """Set the final status unless the campaign was stopped meanwhile."""
    await db.execute(
        EmailCampaign.__table__.update()
        .where(and_(EmailCampaign.id == campaign_id, EmailCampaign.status == RUNNING))
        .values(status=status)
    )
    await db.commit()


async def send_campaign_background(campaign_id: uuid.UUID, company_id: uuid.UUID) -> None:
    """Send the template to every contact with an email address."""
    async with async_session_factory() as db:
        smtp: mailer.SmtpSession | None = None
        try:
            campaign = (await db.execute(select(EmailCampaign).where(EmailCampaign.id == campaign_id))).scalar_one_or_none()
            company = (await db.execute(select(Company).where(Company.id == company_id))).scalar_one_or_none()
            template = await get_template(db, company_id, campaign.template_id) if campaign and campaign.template_id else None
            if campaign is None or company is None or template is None:
                logger.error("Email campaign %s: campaign, company or template missing", campaign_id)
                await _finish(db, campaign_id, FAILED)
                return

            contacts = list(
                (
                    await db.execute(
                        select(Contact)
                        .where(_sendable(company_id))
                        .order_by(Contact.uploaded_at, Contact.id)
                    )
                ).scalars().all()
            )
            already = set(
                (await db.execute(select(EmailMessage.contact_id).where(EmailMessage.campaign_id == campaign_id))).scalars().all()
            )
            account = await accounts.account_for(db, company_id)
            if account is None:
                logger.error("Email campaign %s: no mailbox connected", campaign_id)
                await _finish(db, campaign_id, FAILED)
                return
            smtp = mailer.SmtpSession(account)
            from_name = account.from_name or company.company_name
            track = bool(campaign.track_engagement)  # read now: attributes expire after each commit

            try:
                await smtp.open()
            except Exception as exc:  # login / connection failure affects every message
                reason = mailer.describe_smtp_error(exc)
                logger.error("Email campaign %s: SMTP connect failed: %s", campaign_id, reason)
                for contact in contacts:
                    if contact.id not in already:
                        db.add(EmailMessage(campaign_id=campaign_id, contact_id=contact.id, to_email=contact.email,
                                            status="Failed", error_reason=reason))
                await db.commit()
                await _finish(db, campaign_id, FAILED)
                return

            sent_ok = failed = 0
            for contact in contacts:
                if contact.id in already:
                    continue
                if await _status(db, campaign_id) != RUNNING:
                    logger.info("Email campaign %s stopped – halting", campaign_id)
                    return

                record = EmailMessage(campaign_id=campaign_id, contact_id=contact.id, to_email=contact.email.strip())
                db.add(record)
                await db.flush()  # assigns record.id, used in tracking links

                values = {
                    "name": (contact.name or "there").strip(),
                    "first_name": (contact.name or "there").strip().split(" ")[0],
                    "email": record.to_email,
                    "company_name": company.company_name,
                }
                subject = mailer.render(template.subject, values, escape=False)
                body = mailer.ensure_unsubscribe_footer(mailer.render(template.body_html, values, escape=True))
                if track:
                    body = mailer.add_tracking(body, str(record.id))
                msg, msg_id = mailer.build_message(
                    account,
                    to_email=record.to_email, to_name=contact.name, from_name=from_name, subject=subject, body_html=body
                )
                try:
                    await smtp.send(msg)
                    record.status, record.message_id_header, record.sent_at = "Sent", msg_id, _now()
                    sent_ok += 1
                except Exception as exc:
                    record.status, record.error_reason = "Failed", mailer.describe_smtp_error(exc)
                    failed += 1
                    logger.warning("Email campaign %s → %s failed: %s", campaign_id, record.to_email, record.error_reason)
                await db.commit()

            final = FAILED if sent_ok == 0 and failed > 0 else COMPLETED
            await _finish(db, campaign_id, final)
            logger.info("Email campaign %s finished: %s (sent=%d failed=%d)", campaign_id, final, sent_ok, failed)
        except Exception:
            logger.exception("Email campaign %s crashed", campaign_id)
            try:
                await db.rollback()
                await _finish(db, campaign_id, FAILED)
            except Exception:
                logger.exception("Could not mark email campaign %s as failed", campaign_id)
        finally:
            if smtp is not None:
                await smtp.close()


# ── Tracking ─────────────────────────────────────────────


async def record_event(message_id: uuid.UUID, event: str) -> None:
    """Record an open or click. Opens/clicks never move a message backwards."""
    async with async_session_factory() as db:
        msg = (await db.execute(select(EmailMessage).where(EmailMessage.id == message_id))).scalar_one_or_none()
        if msg is None or msg.status == "Failed":
            return
        now = _now()
        if msg.opened_at is None:
            msg.opened_at = now  # a click implies the email was opened
        if event == "click" and msg.clicked_at is None:
            msg.clicked_at = now
        target = "Clicked" if event == "click" else "Opened"
        if _STAGE.get(target, 0) > _STAGE.get(msg.status, 0):
            msg.status = target
        await db.commit()


# ── Stats & lists ────────────────────────────────────────


def _stats(counts: dict[str, int], replied: int) -> EmailCampaignStats:
    sent, opened, clicked, failed = (counts.get(k, 0) for k in ("Sent", "Opened", "Clicked", "Failed"))
    return EmailCampaignStats(
        sent=sent + opened + clicked,
        opened=opened + clicked,
        clicked=clicked,
        replied=replied,
        failed=failed,
        processed=sent + opened + clicked + failed,
    )


async def stats_for(db: AsyncSession, campaign_ids: list[uuid.UUID]) -> dict[uuid.UUID, EmailCampaignStats]:
    if not campaign_ids:
        return {}
    counts: dict[uuid.UUID, dict[str, int]] = {}
    for cid, status, n in (
        await db.execute(
            select(EmailMessage.campaign_id, EmailMessage.status, func.count())
            .where(EmailMessage.campaign_id.in_(campaign_ids))
            .group_by(EmailMessage.campaign_id, EmailMessage.status)
        )
    ).all():
        counts.setdefault(cid, {})[status] = n
    # "Replied" counts people (messages answered), not individual reply emails.
    replied = dict(
        (
            await db.execute(
                select(EmailMessage.campaign_id, func.count())
                .where(EmailMessage.campaign_id.in_(campaign_ids), EmailMessage.replied_at.is_not(None))
                .group_by(EmailMessage.campaign_id)
            )
        ).all()
    )
    return {cid: _stats(counts.get(cid, {}), replied.get(cid, 0)) for cid in campaign_ids}


async def list_messages(db: AsyncSession, campaign_id: uuid.UUID) -> list[EmailMessage]:
    rows = await db.execute(
        select(EmailMessage)
        .options(joinedload(EmailMessage.contact))
        .where(EmailMessage.campaign_id == campaign_id)
        .order_by(EmailMessage.created_at, EmailMessage.id)
    )
    return list(rows.scalars().all())


async def list_replies(db: AsyncSession, campaign_id: uuid.UUID) -> list[EmailReply]:
    rows = await db.execute(
        select(EmailReply).where(EmailReply.campaign_id == campaign_id).order_by(EmailReply.received_at.desc())
    )
    return list(rows.scalars().all())
