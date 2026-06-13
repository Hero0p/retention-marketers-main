"""
WhatsApp Cloud API integration service.
"""

import logging
from uuid import UUID

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)

BASE_URL = "https://graph.facebook.com"


async def send_template_message(
    phone_number: str,
    template_name: str,
    language_code: str = "en",
    header_image_url: str | None = None,
    access_token: str | None = None,
    phone_number_id: str | None = None,
) -> dict:
    """
    Send a WhatsApp template message via the Meta Cloud API.

    Returns the API response JSON including the message id, or raises on failure.
    """
    token = access_token or settings.WHATSAPP_ACCESS_TOKEN
    pid = phone_number_id or settings.WHATSAPP_PHONE_NUMBER_ID

    url = f"{BASE_URL}/{settings.WHATSAPP_API_VERSION}/{pid}/messages"
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }
    payload = {
        "messaging_product": "whatsapp",
        "to": phone_number,
        "type": "template",
        "template": {
            "name": template_name,
            "language": {"code": language_code},
        },
    }

    if header_image_url:
        payload["template"]["components"] = [
            {
                "type": "header",
                "parameters": [
                    {
                        "type": "image",
                        "image": {
                            "link": header_image_url
                        }
                    }
                ]
            }
        ]

    import json
    print(f"\n📤 [WhatsApp API Request]\nURL: {url}\nPayload:\n{json.dumps(payload, indent=2)}\n", flush=True)

    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.post(url, json=payload, headers=headers)

    print(f"\n📥 [WhatsApp API Response]\nStatus: {response.status_code}\nResponse:\n{response.text}\n", flush=True)

    if response.status_code != 200:
        logger.error("WhatsApp API error: %s %s", response.status_code, response.text)
        return {"error": response.text, "status_code": response.status_code}

    data = response.json()
    return data


async def verify_credentials(
    access_token: str, phone_number_id: str
) -> bool:
    """Check if the given WhatsApp credentials are valid by calling the API."""
    url = f"{BASE_URL}/{settings.WHATSAPP_API_VERSION}/{phone_number_id}"
    headers = {"Authorization": f"Bearer {access_token}"}

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(url, headers=headers)
        return response.status_code == 200
    except httpx.HTTPError:
        return False
