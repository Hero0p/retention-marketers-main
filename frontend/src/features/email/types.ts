// Types for the email channel (backend: app/email_channel/schemas.py).

export interface EmailTemplate {
  id: string;
  name: string;
  subject: string;
  body_html: string;
  created_at: string;
  updated_at: string | null;
}

export type EmailTemplateInput = Pick<EmailTemplate, "name" | "subject" | "body_html">;

/** A draft written by the AI assistant. */
export interface EmailDraft extends EmailTemplateInput {
  reply: string;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export type EmailCampaignStatus = "Draft" | "Running" | "Completed" | "Failed" | "Stopped";
export type EmailMessageStatus = "Sent" | "Opened" | "Clicked" | "Failed";

export interface EmailCampaignStats {
  sent: number;
  opened: number;
  clicked: number;
  replied: number;
  failed: number;
  processed: number;
}

export interface EmailCampaign {
  id: string;
  template_id: string | null;
  name: string;
  status: EmailCampaignStatus;
  total_contacts: number;
  /** Open pixel + click redirects (off by default: better inbox placement). */
  track_engagement: boolean;
  created_at: string;
  sent_at: string | null;
  stats: EmailCampaignStats | null;
}

export interface EmailMessage {
  id: string;
  contact_id: string;
  contact_name: string | null;
  to_email: string;
  status: EmailMessageStatus;
  error_reason: string | null;
  sent_at: string | null;
  opened_at: string | null;
  clicked_at: string | null;
  replied_at: string | null;
  created_at: string;
}

export interface EmailReply {
  id: string;
  campaign_id: string;
  from_email: string;
  from_name: string | null;
  subject: string | null;
  body: string;
  received_at: string;
}

/** Deliverability check (backend: app/email_channel/spam_check.py). */
export interface SpamCheckIssue {
  level: "high" | "medium" | "low";
  title: string;
  fix: string;
}

export interface SpamCheckResult {
  score: number;
  verdict: "good" | "fair" | "poor";
  issues: SpamCheckIssue[];
  word_count: number;
  link_count: number;
  image_count: number;
}

export interface EmailStatus {
  smtp_configured: boolean;
  from_address: string | null;
  imap_configured: boolean;
  tracking_enabled: boolean;
  tracking_base_url: string | null;
  ai_configured: boolean;
  /** Contacts a campaign goes to: has an email and hasn't unsubscribed. */
  contacts_with_email: number;
  unsubscribed: number;
  /** "company" = connected in Email settings, "server" = fallback from backend/.env. */
  account_source: "company" | "server" | null;
}

// ── Settings (backend: settings_service.py) ──

export type MailProvider = "gmail" | "outlook" | "zoho" | "yahoo" | "custom";

export interface EmailAccount {
  connected: boolean;
  source: "company" | "server" | null;
  provider: MailProvider | null;
  email: string | null;
  from_name: string | null;
  reply_to: string | null;
  smtp_host: string | null;
  smtp_port: number | null;
  imap_host: string | null;
  imap_port: number | null;
  track_replies: boolean;
  verified_at: string | null;
  password_ok: boolean;
}

export interface EmailAccountInput {
  provider: MailProvider;
  email: string;
  /** Leave empty when editing to keep the saved password. */
  password?: string;
  from_name?: string | null;
  reply_to?: string | null;
  track_replies: boolean;
  smtp_host?: string | null;
  smtp_port?: number | null;
  imap_host?: string | null;
  imap_port?: number | null;
}

export interface BrandKit {
  industry: string | null;
  tone: string | null;
  logo_url: string | null;
  primary_color: string | null;
  accent_color: string | null;
  website: string | null;
  instagram: string | null;
  facebook: string | null;
  address: string | null;
  signature: string | null;
  updated_at?: string | null;
}

export interface Unsubscribe {
  id: string;
  email: string;
  source: "manual" | "reply";
  created_at: string;
}

export interface EmailContactInput {
  name?: string;
  email: string;
  phone_number: string;
}

export interface EmailContact {
  id: string;
  name: string | null;
  email: string | null;
  phone_number: string;
  /** false = an existing contact with this phone number was updated. */
  created: boolean;
}

export interface Preset {
  key: string;
  label: string;
}

export interface TemplatePresets {
  industries: Preset[];
  goals: Preset[];
}
