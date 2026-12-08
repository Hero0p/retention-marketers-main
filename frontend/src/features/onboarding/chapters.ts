import type { ComponentType } from "react";
import {
  AiScene,
  BrandScene,
  CampaignScene,
  ContactsScene,
  DeliverabilityScene,
  MailboxScene,
  RepliesScene,
  WelcomeScene,
  type SceneProps,
} from "./scenes";

export interface Chapter {
  id: string;
  title: string;
  /** Spoken by the narrator and shown as captions. */
  narration: string;
  /** How long the scene's animation needs (ms). The chapter also waits for the narration to finish. */
  minMs: number;
  /** The page this step happens on ("Open this page" button). */
  path?: string;
  Scene: ComponentType<SceneProps>;
}

/** The getting-started guide, in order. Edit the narration here; scenes are in scenes.tsx. */
export const CHAPTERS: Chapter[] = [
  {
    id: "welcome",
    title: "Welcome",
    narration:
      "Welcome to Retention Marketers. In about two minutes, this guide shows you how to bring customers back with email campaigns: add your contacts, connect your mailbox, let AI write your emails, then send and track every reply.",
    minMs: 5000,
    Scene: WelcomeScene,
  },
  {
    id: "contacts",
    title: "Add your contacts",
    narration:
      "Start with your customers. Upload a CSV file with name, phone number and email columns, or click Add contact to add one person in seconds.",
    minMs: 10000,
    path: "/contacts",
    Scene: ContactsScene,
  },
  {
    id: "mailbox",
    title: "Connect your mailbox",
    narration:
      "Next, connect the mailbox you send from in Email settings. Pick Gmail, paste a Google App Password, and click Test and connect. We check the login before saving, and keep the password encrypted.",
    minMs: 8500,
    path: "/email/settings",
    Scene: MailboxScene,
  },
  {
    id: "brand",
    title: "Set up your brand kit",
    narration:
      "Fill in your brand kit once: your industry, logo, colours, website and social links. The AI uses it in every email, so everything looks like your brand.",
    minMs: 6500,
    path: "/email/settings",
    Scene: BrandScene,
  },
  {
    id: "ai",
    title: "Let AI write your email",
    narration:
      "Now the fun part. Open Email templates, choose your industry and goal, and describe the email in plain words. The AI writes the subject line and a complete, professional email. Not quite right? Just ask for changes, like: make it shorter.",
    minMs: 9500,
    path: "/email/templates/new",
    Scene: AiScene,
  },
  {
    id: "deliverability",
    title: "Check it lands in the inbox",
    narration:
      "Before sending, check the deliverability score. It flags anything that could land you in spam and tells you how to fix it. Then send yourself a test, to see exactly where it lands.",
    minMs: 8000,
    path: "/email/templates/new",
    Scene: DeliverabilityScene,
  },
  {
    id: "campaign",
    title: "Send your campaign",
    narration:
      "Create a campaign, pick your template, and click Start sending. Emails go out one by one, and you can watch the progress live.",
    minMs: 9500,
    path: "/email/campaigns",
    Scene: CampaignScene,
  },
  {
    id: "replies",
    title: "Track replies",
    narration:
      "Replies show up on the campaign automatically, so you can follow up with interested customers. Anyone who asks to unsubscribe is skipped from then on. That's it. You're ready to send your first campaign!",
    minMs: 8500,
    path: "/email/campaigns",
    Scene: RepliesScene,
  },
];
