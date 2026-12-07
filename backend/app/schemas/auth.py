"""
Auth request / response schemas.
"""

from uuid import UUID
from pydantic import BaseModel, EmailStr, Field


# ── Requests ─────────────────────────────────────────────


class RegisterRequest(BaseModel):
    company_name: str = Field(min_length=1, max_length=255)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)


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
