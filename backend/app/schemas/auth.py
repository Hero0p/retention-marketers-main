"""
Auth request / response schemas.
"""

from uuid import UUID
from pydantic import BaseModel, EmailStr


# ── Requests ─────────────────────────────────────────────


class RegisterRequest(BaseModel):
    company_name: str
    email: EmailStr
    password: str


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


# ── Responses ────────────────────────────────────────────


class MessageResponse(BaseModel):
    message: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class CompanyMeResponse(BaseModel):
    id: UUID
    company_name: str
    email: str
    plan: str

    model_config = {"from_attributes": True}
