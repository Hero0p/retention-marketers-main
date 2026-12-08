"""
WhatsApp Cloud API integration service.
"""

import json
import logging
import re

import httpx

from app.core.config import settings
from app.core.phone import to_wa_id

logger = logging.getLogger(__name__)

BASE_URL = "https://graph.facebook.com"

_PLACEHOLDER = re.compile(r"\{\{\s*(\d+)\s*\}\}")


def _graph_url(path: str) -> str:
    return f"{BASE_URL}/{settings.WHATSAPP_API_VERSION}/{path.lstrip('/')}"


def resolve_credentials(
    access_token: str | None, phone_number_id: str | None
) -> tuple[str, str]:
    """
    Company-level credentials win; otherwise fall back to the server-wide
    credentials from the environment. Token and phone number id are taken as a
    pair so a company token is never combined with the env phone number id.
    """
    if access_token and phone_number_id:
        return access_token, phone_number_id
    return settings.WHATSAPP_ACCESS_TOKEN, settings.WHATSAPP_PHONE_NUMBER_ID


def extract_error(response: httpx.Response) -> str:
    """Turn a Graph API error response into a short, human-readable reason."""
    try:
        err = response.json().get("error", {})
    except (ValueError, AttributeError):
        return f"HTTP {response.status_code}: {response.text[:300]}"
    parts = [err.get("message") or f"HTTP {response.status_code}"]
    details = (err.get("error_data") or {}).get("details")
    if details and details not in parts[0]:
        parts.append(details)
    code = err.get("code")
    if code is not None:
        sub = err.get("error_subcode")
        parts.append(f"(code {code}{f'/{sub}' if sub else ''})")
    return " ".join(parts)


def body_params_for(n_vars: int, values: list[str] | None, contact_name: str | None) -> list[str] | None:
    """Values for {{1}}..{{n_vars}}; "{name}" becomes the contact's name.

    Without saved values, {{1}} is the contact's name (the original behaviour).
    Raises ValueError when a variable has no value.
    """
    if n_vars <= 0:
        return None
    name = (contact_name or "").strip() or "Customer"
    values = list(values or [])
    if not values:
        values = ["{name}"]
    params = []
    for i in range(n_vars):
        if i >= len(values) or not values[i].strip():
            raise ValueError(
                f"Template body uses {n_vars} variables but no value is set for {{{{{i + 1}}}}}. "
                "Add the template again and fill in every variable."
            )
        params.append(values[i].replace("{name}", name))
    return params


def count_body_placeholders(message_body: str | None) -> int:
    """Return the highest {{n}} placeholder index used in a template body."""
    if not message_body:
        return 0
    return max((int(n) for n in _PLACEHOLDER.findall(message_body)), default=0)


def build_template_payload(
    phone_number: str,
    template_name: str,
    language_code: str = "en",
    header_image_url: str | None = None,
    body_params: list[str] | None = None,
) -> dict:
    payload: dict = {
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": to_wa_id(phone_number),
        "type": "template",
        "template": {
            "name": template_name,
            "language": {"code": language_code or "en"},
        },
    }
    components: list[dict] = []
    if header_image_url:
        components.append(
            {
                "type": "header",
                "parameters": [{"type": "image", "image": {"link": header_image_url}}],
            }
        )
    if body_params:
        components.append(
            {
                "type": "body",
                "parameters": [{"type": "text", "text": p} for p in body_params],
            }
        )
    if components:
        payload["template"]["components"] = components
    return payload


async def send_template_message(
    phone_number: str,
    template_name: str,
    language_code: str = "en",
    header_image_url: str | None = None,
    access_token: str | None = None,
    phone_number_id: str | None = None,
    body_params: list[str] | None = None,
    client: httpx.AsyncClient | None = None,
) -> dict:
    """
    Send a WhatsApp template message via the Meta Cloud API.

    Returns the API response JSON (containing `messages[0].id`) on success, or
    `{"error": <reason>, "status_code": <int>}` on failure. Never raises for
    HTTP/network errors.
    """
    token, pid = resolve_credentials(access_token, phone_number_id)
    if not token or not pid:
        return {"error": "WhatsApp is not configured (missing access token or phone number ID)", "status_code": 0}

    payload = build_template_payload(
        phone_number, template_name, language_code, header_image_url, body_params
    )
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    url = _graph_url(f"{pid}/messages")
    logger.info("WhatsApp send → %s template=%s lang=%s", payload["to"], template_name, language_code)
    logger.debug("WhatsApp payload: %s", json.dumps(payload))

    try:
        if client is None:
            async with httpx.AsyncClient(timeout=30.0) as c:
                response = await c.post(url, json=payload, headers=headers)
        else:
            response = await client.post(url, json=payload, headers=headers)
    except httpx.HTTPError as exc:
        logger.error("WhatsApp network error: %s", exc)
        return {"error": f"Network error: {exc}", "status_code": 0}

    if not response.is_success:
        reason = extract_error(response)
        logger.error("WhatsApp API error %s: %s", response.status_code, reason)
        return {"error": reason, "status_code": response.status_code}

    data = response.json()
    logger.info("WhatsApp accepted message: %s", data.get("messages"))
    return data


async def get_phone_number_info(access_token: str, phone_number_id: str) -> dict:
    """
    Look up a phone number ID with the given token.

    Returns `{"ok": True, "display_phone_number": ..., "verified_name": ..., ...}`
    or `{"ok": False, "error": <reason>}`.
    """
    if not access_token or not phone_number_id:
        return {"ok": False, "error": "Missing access token or phone number ID"}
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(
                _graph_url(phone_number_id),
                params={"fields": "display_phone_number,verified_name,quality_rating"},
                headers={"Authorization": f"Bearer {access_token}"},
            )
    except httpx.HTTPError as exc:
        return {"ok": False, "error": f"Network error: {exc}"}
    if not response.is_success:
        return {"ok": False, "error": extract_error(response)}
    return {"ok": True, **response.json()}


async def verify_credentials(access_token: str, phone_number_id: str) -> bool:
    """Check if the given WhatsApp credentials are valid by calling the API."""
    return (await get_phone_number_info(access_token, phone_number_id))["ok"]
