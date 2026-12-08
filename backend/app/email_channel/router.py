"""
Email channel API – everything under /api/email.
"""

import base64
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Response, status
from fastapi.responses import RedirectResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_current_company, get_db
from app.email_channel import accounts, ai_templates, inbox, mailer, service, settings_service, spam_check
from app.email_channel.config import email_settings
from app.email_channel.models import EmailCampaign
from app.email_channel.schemas import (
    BrandKitIn,
    BrandKitOut,
    EmailAccountIn,
    EmailAccountOut,
    EmailContactIn,
    EmailContactOut,
    UnsubscribeIn,
    UnsubscribeOut,
    EmailCampaignIn,
    EmailCampaignOut,
    EmailDraft,
    EmailMessageOut,
    EmailReplyOut,
    EmailStatusOut,
    EmailTemplateIn,
    EmailTemplateOut,
    GenerateTemplateRequest,
    SpamCheckRequest,
    SpamCheckResult,
    TestSendRequest,
)
from app.email_channel.service import EmailError
from app.models.company import Company
from app.schemas.auth import MessageResponse

router = APIRouter(prefix="/api/email", tags=["Email channel"])

# 1×1 transparent GIF for open tracking.
_PIXEL = base64.b64decode("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7")


def _bad_request(exc: Exception) -> HTTPException:
    return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


async def _owned_campaign(db: AsyncSession, company: Company, campaign_id: UUID) -> EmailCampaign:
    campaign = await service.get_campaign(db, company.id, campaign_id)
    if campaign is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Campaign not found")
    return campaign


# ── Status ───────────────────────────────────────────────


@router.get("/status", response_model=EmailStatusOut)
async def email_status(db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)):
    """Which parts of the email channel are ready for this company."""
    s = email_settings
    acc = await accounts.account_for(db, company.id)
    return EmailStatusOut(
        smtp_configured=acc is not None,
        from_address=acc.email if acc else None,
        imap_configured=bool(acc and acc.can_read_replies),
        tracking_enabled=bool(s.tracking_base),
        tracking_base_url=s.tracking_base or None,
        ai_configured=ai_templates.is_configured(),
        contacts_with_email=await service.count_email_contacts(db, company.id),
        unsubscribed=await settings_service.count_unsubscribes(db, company.id),
        account_source=acc.source if acc else None,
    )


# ── Templates ────────────────────────────────────────────


@router.get("/templates", response_model=list[EmailTemplateOut])
async def list_templates(db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)):
    return await service.list_templates(db, company.id)


@router.post("/templates", response_model=EmailTemplateOut, status_code=status.HTTP_201_CREATED)
async def create_template(
    data: EmailTemplateIn, db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)
):
    template = await service.save_template(db, company.id, data)
    await db.commit()
    return template


@router.put("/templates/{template_id}", response_model=EmailTemplateOut)
async def update_template(
    template_id: UUID,
    data: EmailTemplateIn,
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    template = await service.get_template(db, company.id, template_id)
    if template is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template not found")
    template = await service.save_template(db, company.id, data, template)
    await db.commit()
    return template


@router.delete("/templates/{template_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_template(
    template_id: UUID, db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)
):
    template = await service.get_template(db, company.id, template_id)
    if template is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template not found")
    await db.delete(template)


@router.post("/templates/generate", response_model=EmailDraft)
async def generate_template(
    data: GenerateTemplateRequest, db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)
):
    """AI assistant: write (or revise) a template from the chat so far, using the brand kit."""
    brand = await settings_service.get_brand_kit(db, company.id)
    try:
        return await ai_templates.generate_draft(
            company.company_name, data.messages, brand=brand, industry=data.industry, goal=data.goal
        )
    except ai_templates.AssistantError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc))


@router.get("/templates/presets")
async def template_presets(company: Company = Depends(get_current_company)):
    """Industries and email goals the AI assistant knows."""
    return {
        "industries": [{"key": k, "label": v[0]} for k, v in ai_templates.INDUSTRIES.items()],
        "goals": [{"key": k, "label": v[0]} for k, v in ai_templates.GOALS.items()],
    }


@router.post("/templates/spam-check", response_model=SpamCheckResult)
async def check_template_spam(data: SpamCheckRequest, company: Company = Depends(get_current_company)):
    """Deliverability score (0–100) and concrete fixes for a subject + body."""
    return spam_check.check(data.subject, data.body_html)


@router.post("/templates/test-send", response_model=MessageResponse)
async def test_send_template(
    data: TestSendRequest, db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)
):
    """Send one copy of a draft (sample values, no tracking) to check how and where it lands."""
    account = await accounts.account_for(db, company.id)
    if account is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Connect a mailbox in Email settings first.")
    to_email = str(data.to_email or account.email).strip()
    first = to_email.split("@")[0].split(".")[0].capitalize() or "there"
    values = {"name": first, "first_name": first, "email": to_email, "company_name": company.company_name}
    body = mailer.ensure_unsubscribe_footer(mailer.render(data.body_html, values, escape=True))
    msg, _ = mailer.build_message(
        account,
        to_email=to_email,
        to_name=None,
        from_name=account.from_name or company.company_name,
        subject=mailer.render(data.subject, values, escape=False),
        body_html=body,
    )
    smtp = mailer.SmtpSession(account)
    try:
        await smtp.open()
        await smtp.send(msg)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=mailer.describe_smtp_error(exc))
    finally:
        await smtp.close()
    return MessageResponse(message=f"Test email sent to {to_email}")


# ── Campaigns ────────────────────────────────────────────


@router.get("/campaigns", response_model=list[EmailCampaignOut])
async def list_campaigns(db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)):
    campaigns = await service.list_campaigns(db, company.id)
    stats = await service.stats_for(db, [c.id for c in campaigns])
    out = []
    for c in campaigns:
        item = EmailCampaignOut.model_validate(c)
        item.stats = stats.get(c.id)
        out.append(item)
    return out


@router.post("/campaigns", response_model=EmailCampaignOut, status_code=status.HTTP_201_CREATED)
async def create_campaign(
    data: EmailCampaignIn, db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)
):
    try:
        campaign = await service.create_campaign(db, company.id, data)
    except EmailError as exc:
        raise _bad_request(exc)
    await db.commit()
    return campaign


@router.get("/campaigns/{campaign_id}", response_model=EmailCampaignOut)
async def get_campaign(
    campaign_id: UUID, db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)
):
    campaign = await _owned_campaign(db, company, campaign_id)
    item = EmailCampaignOut.model_validate(campaign)
    item.stats = (await service.stats_for(db, [campaign.id]))[campaign.id]
    return item


@router.post("/campaigns/{campaign_id}/start", response_model=MessageResponse)
async def start_campaign(
    campaign_id: UUID,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    campaign = await _owned_campaign(db, company, campaign_id)
    try:
        campaign = await service.prepare_start(db, company, campaign)
    except EmailError as exc:
        raise _bad_request(exc)
    background_tasks.add_task(service.send_campaign_background, campaign_id=campaign.id, company_id=company.id)
    return MessageResponse(message=f"Sending to {campaign.total_contacts} contact(s) with an email address")


@router.post("/campaigns/{campaign_id}/stop", response_model=EmailCampaignOut)
async def stop_campaign(
    campaign_id: UUID, db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)
):
    campaign = await _owned_campaign(db, company, campaign_id)
    try:
        campaign = await service.stop_campaign(db, campaign)
    except EmailError as exc:
        raise _bad_request(exc)
    await db.commit()
    return campaign


@router.delete("/campaigns/{campaign_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_campaign(
    campaign_id: UUID, db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)
):
    campaign = await _owned_campaign(db, company, campaign_id)
    try:
        await service.delete_campaign(db, campaign)
    except EmailError as exc:
        raise _bad_request(exc)


@router.get("/campaigns/{campaign_id}/messages", response_model=list[EmailMessageOut])
async def campaign_messages(
    campaign_id: UUID, db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)
):
    await _owned_campaign(db, company, campaign_id)
    return await service.list_messages(db, campaign_id)


@router.get("/campaigns/{campaign_id}/replies", response_model=list[EmailReplyOut])
async def campaign_replies(
    campaign_id: UUID, db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)
):
    await _owned_campaign(db, company, campaign_id)
    return await service.list_replies(db, campaign_id)


# ── Replies (IMAP) ───────────────────────────────────────


@router.post("/inbox/check", response_model=MessageResponse)
async def check_inbox_now(db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)):
    """Check this company's mailbox for replies right now (the background poll also does this)."""
    acc = await accounts.account_for(db, company.id)
    if acc is None or not acc.can_read_replies:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Reply tracking is off for your mailbox.")
    try:
        n = await inbox.check_inbox(company.id)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=f"Couldn't read the mailbox: {exc}")
    return MessageResponse(message=f"{n} new repl{'y' if n == 1 else 'ies'} found")


# ── Settings: mailbox ────────────────────────────────────


@router.get("/settings/account", response_model=EmailAccountOut)
async def get_account(db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)):
    return settings_service.account_out(await accounts.get_row(db, company.id))


@router.put("/settings/account", response_model=EmailAccountOut)
async def connect_account(
    data: EmailAccountIn, db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)
):
    """Test the login, then save the mailbox. Nothing is saved if the login fails."""
    try:
        row = await settings_service.connect_account(db, company.id, data)
    except EmailError as exc:
        raise _bad_request(exc)
    return settings_service.account_out(row)


@router.delete("/settings/account", response_model=EmailAccountOut)
async def disconnect_account(db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)):
    await settings_service.disconnect_account(db, company.id)
    return settings_service.account_out(None)


# ── Settings: brand kit ──────────────────────────────────


@router.get("/settings/brand", response_model=BrandKitOut)
async def get_brand_kit(db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)):
    kit = await settings_service.get_brand_kit(db, company.id)
    return BrandKitOut.model_validate(kit) if kit else BrandKitOut()


@router.put("/settings/brand", response_model=BrandKitOut)
async def save_brand_kit(data: BrandKitIn, db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)):
    return await settings_service.save_brand_kit(db, company.id, data)


# ── Settings: unsubscribes ───────────────────────────────


@router.get("/settings/unsubscribes", response_model=list[UnsubscribeOut])
async def list_unsubscribes(db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)):
    return await settings_service.list_unsubscribes(db, company.id)


@router.post("/settings/unsubscribes", response_model=UnsubscribeOut, status_code=status.HTTP_201_CREATED)
async def add_unsubscribe(data: UnsubscribeIn, db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)):
    return await settings_service.add_unsubscribe(db, company.id, str(data.email))


@router.delete("/settings/unsubscribes/{unsubscribe_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_unsubscribe(
    unsubscribe_id: UUID, db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)
):
    if not await settings_service.remove_unsubscribe(db, company.id, unsubscribe_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")


# ── Contacts: quick add ──────────────────────────────────


@router.post("/contacts", response_model=EmailContactOut)
async def add_contact(data: EmailContactIn, db: AsyncSession = Depends(get_db), company: Company = Depends(get_current_company)):
    """Add one contact (or update the one with the same phone number). Shared with WhatsApp contacts."""
    try:
        contact, created = await settings_service.add_contact(db, company.id, data)
    except EmailError as exc:
        raise _bad_request(exc)
    return EmailContactOut(id=contact.id, name=contact.name, email=contact.email,
                           phone_number=contact.phone_number, created=created)


# ── Tracking (public – opened from the recipient's mail app) ─


@router.get("/track/open/{message_id}.gif", include_in_schema=False)
async def track_open(message_id: UUID):
    await service.record_event(message_id, "open")
    return Response(
        content=_PIXEL,
        media_type="image/gif",
        headers={"Cache-Control": "no-store, no-cache, must-revalidate, max-age=0"},
    )


@router.get("/track/click/{message_id}", include_in_schema=False)
async def track_click(message_id: UUID, u: str = Query(...), s: str = Query(...)):
    # The signature stops this endpoint being used as an open redirect.
    if not u.startswith(("http://", "https://")) or not mailer.verify_click(str(message_id), u, s):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid link")
    await service.record_event(message_id, "click")
    return RedirectResponse(u, status_code=status.HTTP_302_FOUND)
