"""
Settings for the email channel, read from the same backend/.env file.

Kept separate from app.core.config so the whole feature lives in one folder.
"""

from pydantic_settings import BaseSettings

from app.core.config import ENV_FILE


class EmailSettings(BaseSettings):
    # ── Outgoing mail (SMTP) ─────────────────────────────
    # Server-wide FALLBACK mailbox. Normally each company connects its own
    # mailbox in the app (Email → Email settings); these are only used for
    # companies that haven't. Leave empty to require that.
    # Gmail: smtp.gmail.com / 587 with an App Password
    # (Google Account → Security → 2-Step Verification → App passwords).
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587  # 587 = STARTTLS, 465 = SSL
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    EMAIL_FROM_ADDRESS: str = ""  # defaults to SMTP_USERNAME
    EMAIL_FROM_NAME: str = ""  # defaults to the company name

    # Optional: key used to encrypt mailbox passwords saved in Email settings.
    # Defaults to one derived from JWT_SECRET_KEY.
    EMAIL_ENCRYPTION_KEY: str = ""

    # ── Incoming mail (IMAP) – used to detect replies ────
    # Uses the SMTP username/password unless set separately.
    IMAP_HOST: str = "imap.gmail.com"
    IMAP_PORT: int = 993
    IMAP_USERNAME: str = ""
    IMAP_PASSWORD: str = ""
    IMAP_POLL_SECONDS: int = 20  # 0 disables background polling

    # ── Open / click tracking ────────────────────────────
    # Public URL of this backend (e.g. your ngrok URL). Without it, emails are
    # still sent but opens and clicks can't be tracked.
    PUBLIC_BASE_URL: str = ""

    # ── AI template assistant ────────────────────────────
    # Groq (free tier) is used when GROQ_API_KEY is set; otherwise Claude.
    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "openai/gpt-oss-120b"
    # Optional here: the Anthropic SDK also reads ANTHROPIC_API_KEY from the environment.
    ANTHROPIC_API_KEY: str = ""
    EMAIL_AI_MODEL: str = "claude-opus-5-5"

    model_config = {
        "env_file": str(ENV_FILE),
        "env_file_encoding": "utf-8",
        "extra": "ignore",
    }

    @property
    def smtp_configured(self) -> bool:
        return bool(self.SMTP_HOST and self.SMTP_USERNAME and self.SMTP_PASSWORD)

    @property
    def from_address(self) -> str:
        return self.EMAIL_FROM_ADDRESS or self.SMTP_USERNAME

    @property
    def imap_username(self) -> str:
        return self.IMAP_USERNAME or self.SMTP_USERNAME

    @property
    def imap_password(self) -> str:
        return self.IMAP_PASSWORD or self.SMTP_PASSWORD

    @property
    def imap_configured(self) -> bool:
        return bool(self.IMAP_HOST and self.imap_username and self.imap_password)

    @property
    def tracking_base(self) -> str:
        return self.PUBLIC_BASE_URL.rstrip("/")


email_settings = EmailSettings()
