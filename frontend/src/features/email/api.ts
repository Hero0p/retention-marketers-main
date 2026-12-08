import { api } from "../../api/axios";
import type {
  ChatTurn,
  EmailCampaign,
  EmailDraft,
  EmailMessage,
  EmailReply,
  EmailStatus,
  EmailTemplate,
  EmailTemplateInput,
  SpamCheckResult,
  BrandKit,
  EmailAccount,
  EmailAccountInput,
  EmailContact,
  EmailContactInput,
  TemplatePresets,
  Unsubscribe,
} from "./types";

/** Client for /api/email (backend: app/email_channel/router.py). */
export const emailApi = {
  getStatus: async (): Promise<EmailStatus> => (await api.get("/email/status")).data,

  // Templates
  getTemplates: async (): Promise<EmailTemplate[]> => (await api.get("/email/templates")).data,
  createTemplate: async (data: EmailTemplateInput): Promise<EmailTemplate> => (await api.post("/email/templates", data)).data,
  updateTemplate: async (id: string, data: EmailTemplateInput): Promise<EmailTemplate> =>
    (await api.put(`/email/templates/${id}`, data)).data,
  deleteTemplate: async (id: string) => {
    await api.delete(`/email/templates/${id}`);
  },
  /** AI assistant – the AI call can take a while, so allow up to 2 minutes. */
  generateTemplate: async (
    messages: ChatTurn[],
    style: { industry?: string | null; goal?: string | null } = {}
  ): Promise<EmailDraft> =>
    (await api.post("/email/templates/generate", { messages, ...style }, { timeout: 120_000 })).data,
  getPresets: async (): Promise<TemplatePresets> => (await api.get("/email/templates/presets")).data,

  /** Deliverability score and fixes for a subject + body. */
  spamCheck: async (data: { subject: string; body_html: string }): Promise<SpamCheckResult> =>
    (await api.post("/email/templates/spam-check", data)).data,
  /** Send one copy of a draft (sample values) – to_email defaults to the sending address. */
  testSend: async (data: { subject: string; body_html: string; to_email?: string }): Promise<{ message: string }> =>
    (await api.post("/email/templates/test-send", data, { timeout: 60_000 })).data,

  // Campaigns
  getCampaigns: async (): Promise<EmailCampaign[]> => (await api.get("/email/campaigns")).data,
  getCampaign: async (id: string): Promise<EmailCampaign> => (await api.get(`/email/campaigns/${id}`)).data,
  createCampaign: async (data: { name: string; template_id: string; track_engagement: boolean }): Promise<EmailCampaign> =>
    (await api.post("/email/campaigns", data)).data,
  startCampaign: async (id: string): Promise<{ message: string }> => (await api.post(`/email/campaigns/${id}/start`)).data,
  stopCampaign: async (id: string): Promise<EmailCampaign> => (await api.post(`/email/campaigns/${id}/stop`)).data,
  deleteCampaign: async (id: string) => {
    await api.delete(`/email/campaigns/${id}`);
  },
  getMessages: async (id: string): Promise<EmailMessage[]> => (await api.get(`/email/campaigns/${id}/messages`)).data,
  getReplies: async (id: string): Promise<EmailReply[]> => (await api.get(`/email/campaigns/${id}/replies`)).data,

  // Replies
  checkInbox: async (): Promise<{ message: string }> => (await api.post("/email/inbox/check")).data,

  // Settings
  getAccount: async (): Promise<EmailAccount> => (await api.get("/email/settings/account")).data,
  /** Tests the login first – nothing is saved if it fails. */
  connectAccount: async (data: EmailAccountInput): Promise<EmailAccount> =>
    (await api.put("/email/settings/account", data, { timeout: 60_000 })).data,
  disconnectAccount: async (): Promise<EmailAccount> => (await api.delete("/email/settings/account")).data,
  getBrandKit: async (): Promise<BrandKit> => (await api.get("/email/settings/brand")).data,
  saveBrandKit: async (data: Partial<BrandKit>): Promise<BrandKit> => (await api.put("/email/settings/brand", data)).data,
  getUnsubscribes: async (): Promise<Unsubscribe[]> => (await api.get("/email/settings/unsubscribes")).data,
  addUnsubscribe: async (email: string): Promise<Unsubscribe> => (await api.post("/email/settings/unsubscribes", { email })).data,
  removeUnsubscribe: async (id: string) => {
    await api.delete(`/email/settings/unsubscribes/${id}`);
  },

  // Contacts (shared with WhatsApp)
  addContact: async (data: EmailContactInput): Promise<EmailContact> => (await api.post("/email/contacts", data)).data,
};
