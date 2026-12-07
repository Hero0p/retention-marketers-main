"""
Phone number helpers.
"""

import re

_NON_DIGITS = re.compile(r"\D")


def normalize_phone(raw: str | None) -> str:
    """
    Normalise a phone number to E.164-ish storage form: a leading '+' followed
    by digits only (spaces, dashes, dots and parentheses are removed).

    Spreadsheet artefacts such as "916265424813.0" are handled as well.
    Numbers without a '+' keep no prefix – they are assumed to already include
    the country code (as WhatsApp requires).
    """
    if raw is None:
        return ""
    s = str(raw).strip()
    if s.endswith(".0") and s[:-2].lstrip("+").isdigit():
        s = s[:-2]
    has_plus = s.startswith("+")
    digits = _NON_DIGITS.sub("", s)
    if s.startswith("00") and not has_plus:
        # International "00" prefix → "+"
        digits = digits[2:]
        has_plus = True
    return f"+{digits}" if has_plus and digits else digits


def to_wa_id(raw: str | None) -> str:
    """Return the digits-only form WhatsApp uses for `to` / `from` fields."""
    return _NON_DIGITS.sub("", normalize_phone(raw))
