# Email channel – frontend

Pages for sending campaigns by email, plus the AI template assistant. The backend and setup instructions
are documented in [`backend/app/email_channel/README.md`](../../../../backend/app/email_channel/README.md).

| File | Route / role |
|---|---|
| `EmailCampaignsPage.tsx` | `/email/campaigns`: list and create email campaigns |
| `EmailCampaignDetailPage.tsx` | `/email/campaigns/:id`: send, live Sent / Opened / Clicked / Replied stats, recipients, replies |
| `EmailTemplatesPage.tsx` | `/email/templates`: template gallery |
| `EmailTemplateEditorPage.tsx` | `/email/templates/new`, `/email/templates/:id`: AI chat on the left, editor + preview on the right |
| `EmailSettingsPage.tsx` | `/email/settings`: connect the mailbox (tested, encrypted), brand kit, unsubscribe list |
| `AddContactDialog.tsx` | Add one contact without a CSV (button on the Email campaigns page) |
| `DeliverabilityPanel.tsx` | Live spam score with fixes for the template being edited, and "Send test" to check where it lands |
| `TemplateAssistant.tsx` | The chat with the AI assistant (Groq or Claude), with industry and goal pickers (the brand kit is applied on the server). Each draft is applied to the editor, and follow-ups revise the current content (manual edits included) |
| `components.tsx` | `EmailPreview` (sandboxed iframe), `EmailStatusBadge`, `EmailSetupAlerts` |
| `lib.ts` | `fillSample` (placeholder preview), `useEmailStatus` |
| `api.ts`, `types.ts` | Client and types for `/api/email/*` |

Hooked into the app in `src/App.tsx` (routes) and `src/layouts/DashboardLayout.tsx` (the "Email" section of the sidebar).
Contacts are shared with WhatsApp: email campaigns go to every contact that has an `email` in the uploaded CSV.
