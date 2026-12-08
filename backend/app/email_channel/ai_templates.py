"""
AI template assistant – an LLM (Groq free tier, or Claude) writes and revises email templates from a
plain-language description ("Diwali sale, 20% off for loyal customers…").

The chat is stateless on the server: the frontend sends the whole conversation
each time. Assistant turns contain the previous draft as JSON, so a follow-up
like "make it shorter" revises that draft.
"""

import logging
import os

import anthropic
import httpx
from pydantic import ValidationError

from app.email_channel.config import email_settings
from app.email_channel.models import EmailBrandKit
from app.email_channel.schemas import ChatTurn, EmailDraft

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """\
You are the email copywriter inside Retention Marketers, a platform small businesses use to send \
marketing campaigns to their existing customers. A marketer describes the email they want; you \
write a ready-to-send template. When they ask for changes, revise your latest draft rather than \
starting over, and keep everything they didn't ask to change.

The business sending this email is "{company}".

How to write the email:
- Write for the business's customers, in the tone the marketer asks for (friendly and clear by default).
- Keep it short: a greeting, two or three brief paragraphs or a short list, and one clear call to action.
- Personalisation placeholders, replaced per recipient when sending: {{{{name}}}} (full name), \
{{{{first_name}}}}, {{{{company_name}}}}. Greet with {{{{first_name}}}}. Use no other placeholders.
- Use the offer details, dates, codes and links the marketer gives. Don't invent discount codes, prices \
or deadlines they didn't mention; describe the offer in general terms instead. If they give no link, \
point the call-to-action button at {website}.
- End with a one-line footer naming {{{{company_name}}}} and inviting the reader to reply to this email \
with any questions (replies are tracked, so encourage them).

How to build the HTML (it is sent as-is to Gmail, Outlook and phone mail apps):
- A single centered table, max-width 600px, white card on a light grey background.
- Inline CSS only: no <style> blocks, no classes, no scripts, no external fonts. No images except the \
brand logo (if the brand kit has one) and image URLs the marketer gives you; every <img> has width, \
alt text and style="display:block;border:0;".
- Web-safe fonts (Arial, Helvetica, sans-serif). The call to action is a styled <a> link that looks \
like a button, with an absolute https:// URL.
- Return only the body markup: start with the outer <table>, no <html>, <head> or <body> tags.

Field notes: `subject` is under 60 characters and may use {{{{first_name}}}}; `name` is a short label \
for the template list; `reply` is one or two sentences to the marketer saying what you wrote or changed \
(no HTML)."""

_client: anthropic.AsyncAnthropic | None = None


def is_configured() -> bool:
    """Best-effort check used by the status endpoint."""
    return _use_groq() or _claude_configured()


def _use_groq() -> bool:
    return bool(email_settings.GROQ_API_KEY)


def _claude_configured() -> bool:
    return bool(
        email_settings.ANTHROPIC_API_KEY
        or os.environ.get("ANTHROPIC_API_KEY")
        or os.environ.get("ANTHROPIC_AUTH_TOKEN")
    )


def _get_client() -> anthropic.AsyncAnthropic:
    global _client
    if _client is None:
        # Without an explicit key the SDK resolves credentials from the environment.
        kwargs = {"api_key": email_settings.ANTHROPIC_API_KEY} if email_settings.ANTHROPIC_API_KEY else {}
        _client = anthropic.AsyncAnthropic(**kwargs)
    return _client


class AssistantError(Exception):
    """Raised with a message that can be shown to the user."""


# ── Industry & goal presets (picked in the assistant / brand kit) ──

INDUSTRIES: dict[str, tuple[str, str]] = {
    # key: (label, style guide)
    "fashion": ("Clothing & fashion", "Editorial and aspirational like a premium fashion label: short evocative lines, talk about the collection, fabrics, fits and how it feels to wear; clean minimal layout with generous white space, a bold one-line headline, an elegant dark or brand-coloured button."),
    "beauty": ("Beauty & personal care", "Warm, confident and caring: focus on results, ingredients and self-care rituals; soft, airy layout; gentle colours."),
    "food": ("Food & restaurants", "Appetising and inviting: sensory words (fresh, crispy, slow-cooked), mention the occasion, make ordering or booking feel easy; warm colours."),
    "electronics": ("Electronics & gadgets", "Crisp and benefit-led: 2–3 key features as a short list, specs in plain words, confident modern tone; clean high-contrast layout."),
    "fitness": ("Fitness & wellness", "Energetic and motivating but not pushy: progress, community and routine; strong headline, simple plan or schedule."),
    "education": ("Education & courses", "Clear, encouraging and trustworthy: outcomes for the learner, dates, what's included; structured layout."),
    "saas": ("Software & SaaS", "Helpful and product-led: the problem, the new feature or offer, one concrete benefit; neat, minimal layout."),
    "real_estate": ("Real estate", "Professional and reassuring: location, highlights as a short list, next step (visit / call); polished, trustworthy layout."),
    "travel": ("Travel & hospitality", "Evocative and relaxed: the destination or stay, the experience, dates and what's included; spacious layout."),
    "jewellery": ("Jewellery & accessories", "Luxurious and understated: craftsmanship, materials, gifting moments; elegant serif-feel headline (use Georgia), lots of white space."),
    "home": ("Home & furniture", "Warm and practical: comfort, materials and how pieces fit a home; calm neutral palette."),
    "other": ("Other / general", "Friendly, clear and professional."),
}

GOALS: dict[str, tuple[str, str]] = {
    "welcome": ("Welcome new customers", "Thank them for joining, say what the brand stands for in one line, set expectations, optional first-order offer."),
    "sale": ("Sale / discount", "Lead with the offer and the deadline the marketer gives, then what's included; one clear button."),
    "new_arrivals": ("New arrivals / launch", "Announce what's new, 2–3 highlights, early-access feel for existing customers."),
    "festival": ("Festival / seasonal offer", "Festive greeting suited to the occasion, the offer, warm sign-off."),
    "abandoned_cart": ("Abandoned cart reminder", "Gentle reminder that items are waiting, reassurance (returns, delivery), button back to the store; no pressure tactics."),
    "win_back": ("Win back inactive customers", "We miss you, what's changed or new since they last visited, a reason to come back."),
    "thank_you": ("Thank you / review request", "Thank them for the purchase, ask for a quick review or reply, optional small thank-you offer."),
    "newsletter": ("Newsletter / update", "A short friendly update: 2–3 small sections with headings, one main link."),
    "event": ("Event / webinar invite", "What, when, where, why attend; button to register or reply to confirm."),
}


def _brand_section(company_name: str, brand: EmailBrandKit | None, industry: str | None, goal: str | None) -> str:
    lines: list[str] = []
    ind = industry or (brand.industry if brand else None)
    if ind in INDUSTRIES:
        label, style = INDUSTRIES[ind]
        lines.append(f"Industry: {label}. Style: {style}")
    if goal in GOALS:
        label, guide = GOALS[goal]
        lines.append(f"Email goal: {label}. Structure: {guide}")
    if brand:
        if brand.tone:
            lines.append(f"Brand voice: {brand.tone}.")
        if brand.logo_url:
            lines.append(f"Logo: put {brand.logo_url} at the top, centred, about 140px wide, alt=\"{company_name}\", linked to the website.")
        if brand.primary_color:
            lines.append(f"Primary brand colour {brand.primary_color}: use it for the button and accents.")
        if brand.accent_color:
            lines.append(f"Accent colour {brand.accent_color}: use sparingly (header strip, highlights).")
        socials = [f"Instagram {brand.instagram}" if brand.instagram else "", f"Facebook {brand.facebook}" if brand.facebook else ""]
        socials = [s for s in socials if s]
        if socials:
            lines.append("Social links for the footer (text links, no icons): " + ", ".join(socials) + ".")
        if brand.address:
            lines.append(f"Business address for the footer: {brand.address}.")
        if brand.signature:
            lines.append(f"Sign off as: {brand.signature}.")
    if not lines:
        return ""
    return "\n\nBrand kit and style for this email (follow it unless the marketer asks otherwise):\n- " + "\n- ".join(lines)


async def generate_draft(
    company_name: str,
    turns: list[ChatTurn],
    *,
    brand: EmailBrandKit | None = None,
    industry: str | None = None,
    goal: str | None = None,
) -> EmailDraft:
    """Write or revise a draft. Uses Groq when GROQ_API_KEY is set, otherwise Claude."""
    if turns[-1].role != "user":
        raise AssistantError("The last message must come from you.")
    if not is_configured():
        raise AssistantError(
            "The AI assistant isn't set up. Add GROQ_API_KEY (free) or ANTHROPIC_API_KEY to backend/.env "
            "and restart the backend."
        )
    website = (brand.website if brand and brand.website else None) or "https://www.retentionmarketers.in"
    system = SYSTEM_PROMPT.format(company=company_name, website=website) + _brand_section(company_name, brand, industry, goal)
    messages = [{"role": t.role, "content": t.content} for t in turns]
    if _use_groq():
        return await _generate_with_groq(system, messages)
    return await _generate_with_claude(system, messages)


# ── Groq (free tier, OpenAI-compatible API) ──────────────

_GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"

# Strict JSON schema: every field required, no extra fields.
_DRAFT_SCHEMA = {
    "type": "object",
    "properties": {
        name: {"type": "string", "description": field.description or ""}
        for name, field in EmailDraft.model_fields.items()
    },
    "required": list(EmailDraft.model_fields),
    "additionalProperties": False,
}


async def _generate_with_groq(system: str, messages: list[dict]) -> EmailDraft:
    payload = {
        "model": email_settings.GROQ_MODEL,
        "messages": [{"role": "system", "content": system}, *messages],
        "response_format": {
            "type": "json_schema",
            "json_schema": {"name": "email_draft", "strict": True, "schema": _DRAFT_SCHEMA},
        },
        "max_completion_tokens": 8000,
        # gpt-oss models reason before answering; low keeps the chat snappy.
        "reasoning_effort": "low",
    }
    try:
        async with httpx.AsyncClient(timeout=90.0) as client:
            resp = await client.post(
                _GROQ_URL, json=payload, headers={"Authorization": f"Bearer {email_settings.GROQ_API_KEY}"}
            )
    except httpx.HTTPError:
        raise AssistantError("Couldn't reach Groq. Check the internet connection.")

    if resp.status_code == 401:
        raise AssistantError("Groq rejected the API key. Check GROQ_API_KEY in backend/.env.")
    if resp.status_code == 429:
        raise AssistantError("Groq's free-tier limit was reached. Wait a minute and try again.")
    if resp.status_code >= 400:
        try:
            detail = resp.json().get("error", {}).get("message", "")
        except ValueError:
            detail = resp.text[:200]
        logger.warning("Groq API error %s: %s", resp.status_code, detail)
        raise AssistantError(f"Groq returned an error ({resp.status_code}): {detail or 'unknown error'}")

    choice = resp.json()["choices"][0]
    if choice.get("finish_reason") == "length":
        raise AssistantError("The draft was too long and got cut off. Ask for a shorter email.")
    try:
        return EmailDraft.model_validate_json(choice["message"]["content"] or "")
    except ValidationError:
        raise AssistantError("The assistant returned an unexpected response. Try again.")


# ── Claude (Anthropic API) ───────────────────────────────


async def _generate_with_claude(system: str, messages: list[dict]) -> EmailDraft:
    try:
        response = await _get_client().beta.messages.parse(
            model=email_settings.EMAIL_AI_MODEL,
            max_tokens=16000,
            system=system,
            messages=messages,
            output_format=EmailDraft,
            # Short creative task: low effort keeps the reply fast for a live chat.
            output_config={"effort": "low"},
            # If the model declines for policy reasons, retry on the server's default fallback model.
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )
    except anthropic.AuthenticationError:
        raise AssistantError("Anthropic rejected the API key. Check ANTHROPIC_API_KEY in backend/.env.")
    except anthropic.PermissionDeniedError:
        raise AssistantError("This API key can't use the configured model.")
    except anthropic.RateLimitError:
        raise AssistantError("The AI assistant is busy (rate limited). Try again in a moment.")
    except anthropic.APIStatusError as exc:
        logger.warning("Claude API error %s: %s", exc.status_code, exc.message)
        raise AssistantError(f"The AI service returned an error ({exc.status_code}). Try again.")
    except anthropic.APIConnectionError:
        raise AssistantError("Couldn't reach the AI service. Check the internet connection.")
    except anthropic.AnthropicError as exc:  # e.g. no credentials found
        raise AssistantError(f"The AI assistant isn't set up correctly: {exc}")

    if response.stop_reason == "refusal":
        raise AssistantError("The assistant declined this request. Try describing the email differently.")
    if response.stop_reason == "max_tokens":
        raise AssistantError("The draft was too long and got cut off. Ask for a shorter email.")
    draft = response.parsed_output
    if draft is None:
        raise AssistantError("The assistant returned an unexpected response. Try again.")
    return draft
