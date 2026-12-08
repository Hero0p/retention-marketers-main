export type CampaignStatus = "Draft" | "Running" | "Completed" | "Failed" | "Stopped";
export type MessageStatus = "Sent" | "Delivered" | "Read" | "Failed";

export interface User {
  id: string;
  company_name: string;
  email: string;
  plan: string;
}

export interface Contact {
  id: string;
  company_id: string;
  name: string | null;
  phone_number: string;
  email: string | null;
  uploaded_at: string;
}

export interface Paginated<T> {
  total: number;
  page: number;
  limit: number;
  items: T[];
}

export interface ContactUploadResult {
  total_rows: number;
  inserted: number;
  duplicates: number;
  invalid: number;
}

export interface Template {
  id: string;
  company_id: string;
  template_name: string;
  meta_template_name: string;
  message_body: string;
  language_code: string;
  header_image_url: string | null;
  body_variables?: string[] | null;
  created_at: string;
}

export interface CampaignStats {
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  processed: number;
  replies: number;
}

export interface Campaign {
  id: string;
  company_id: string;
  template_id: string | null;
  campaign_name: string;
  status: CampaignStatus;
  total_contacts: number;
  created_at: string;
  sent_at: string | null;
  stats?: CampaignStats | null;
}

export interface CampaignMessage {
  id: string;
  campaign_id: string;
  contact_id: string;
  contact_name: string | null;
  contact_phone_number: string | null;
  whatsapp_message_id: string | null;
  status: MessageStatus;
  error_reason: string | null;
  created_at: string;
}

export interface DashboardOverview {
  contacts: number;
  campaigns: number;
  messages_sent: number;
  delivered: number;
  read: number;
  replies: number;
  failed: number;
}

export interface DashboardFunnel {
  contacts: number;
  sent: number;
  delivered: number;
  read: number;
  replied: number;
}

export interface RecentReply {
  id: string;
  contact_name: string | null;
  contact_phone: string;
  message: string;
  campaign_id: string | null;
  campaign_name: string | null;
  created_at: string;
}

export interface CampaignPerformance {
  id: string;
  campaign_name: string;
  status: CampaignStatus;
  created_at: string;
  total_contacts: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  replies: number;
}

export interface WhatsAppStatus {
  connected: boolean;
  source: "company" | "env" | "none";
  phone_number_id: string | null;
  display_phone_number: string | null;
  verified_name: string | null;
  verified: boolean | null;
  error: string | null;
}
