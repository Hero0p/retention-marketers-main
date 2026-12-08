"""
Template service – CRUD for WhatsApp message templates.
"""

import uuid

from sqlalchemy import select, and_
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.template import Template
from app.schemas.template import TemplateCreateRequest


async def create_template(
    db: AsyncSession, company_id: uuid.UUID, data: TemplateCreateRequest
) -> Template:
    """Create a new WhatsApp template for the company."""
    template = Template(
        company_id=company_id,
        template_name=data.template_name,
        meta_template_name=data.meta_template_name,
        message_body=data.message_body,
        language_code=data.language_code,
        header_image_url=data.header_image_url,
        body_variables=data.body_variables,
    )
    db.add(template)
    await db.flush()
    await db.refresh(template)
    return template


async def list_templates(
    db: AsyncSession, company_id: uuid.UUID
) -> list[Template]:
    """Return all templates for a company."""
    result = await db.execute(
        select(Template)
        .where(Template.company_id == company_id)
        .order_by(Template.created_at.desc())
    )
    return list(result.scalars().all())


async def get_template(
    db: AsyncSession, company_id: uuid.UUID, template_id: uuid.UUID
) -> Template | None:
    """Return a single template belonging to the company."""
    result = await db.execute(
        select(Template).where(
            and_(Template.id == template_id, Template.company_id == company_id)
        )
    )
    return result.scalar_one_or_none()


async def delete_template(
    db: AsyncSession, company_id: uuid.UUID, template_id: uuid.UUID
) -> bool:
    """Delete a template. Returns True if a row was removed."""
    template = await get_template(db, company_id, template_id)
    if template is None:
        return False
    await db.delete(template)
    await db.flush()
    return True
