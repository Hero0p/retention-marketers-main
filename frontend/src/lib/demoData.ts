/**
 * Mock data for the "Sample report" page: what a finished, successful campaign
 * to 3,000 contacts looks like. Everything here is invented, but internally
 * consistent – every breakdown adds up to the totals it belongs to.
 */

export const DEMO_CAMPAIGN = {
  name: "Diwali Festive Sale",
  template: "festive_sale_2026",
  language: "en_US",
  body: "Hi {{1}}! 🪔 Our Diwali sale is live – up to 40% off on silk and Kosa sarees until Sunday. Reply YES to get your personal coupon.",
  sentAt: "2 Nov 2026, 6:00 PM",
  sendMinutes: 11,
  pricePerDelivered: 2, // ₹ per delivered message (Milestone I pricing)
};

const audience = 3000;
const failed = 42;
const sent = audience - failed; // 2,958 accepted by Meta
const delivered = 2871;
const read = 2239;
const replies = 412;
const redeemed = 121; // of the 168 who asked for the coupon (see DEMO_REPLY_TOPICS)

export const DEMO_TOTALS = { audience, sent, delivered, read, failed, replies, redeemed };

/** Why messages failed (sums to `failed`). */
export const DEMO_FAILURES = [
  { reason: "Number is not on WhatsApp", count: 23 },
  { reason: "Customer reached Meta's marketing limit", count: 12 },
  { reason: "Invalid phone number", count: 7 },
];

/** What customers replied about (sums to `replies`). */
export const DEMO_REPLY_TOPICS = [
  { topic: "Wants the coupon", count: 168 },
  { topic: "Product or price question", count: 104 },
  { topic: "Store timings and location", count: 61 },
  { topic: "Thanks or a reaction", count: 47 },
  { topic: "Asked to stop (opt-out)", count: 18 },
  { topic: "Other", count: 14 },
];

/** How long after delivery each message was read (sums to `read`). */
export const DEMO_TIME_TO_READ = [
  { bucket: "Under 5 minutes", short: "<5m", count: 612 },
  { bucket: "5 to 30 minutes", short: "5–30m", count: 547 },
  { bucket: "30 minutes to 2 hours", short: "30m–2h", count: 438 },
  { bucket: "2 to 6 hours", short: "2–6h", count: 329 },
  { bucket: "6 to 24 hours", short: "6–24h", count: 241 },
  { bucket: "Over 24 hours", short: ">24h", count: 72 },
];

/** Cumulative totals over the first 48 hours after sending started. */
type Anchor = [hours: number, value: number];
const DELIVERED: Anchor[] = [[0, 0], [0.05, 820], [0.1, 1690], [0.15, 2420], [0.2, 2790], [0.5, 2850], [2, 2866], [48, delivered]];
const READ: Anchor[] = [[0, 0], [0.1, 430], [0.25, 820], [0.5, 1159], [1, 1390], [2, 1597], [4, 1790], [6, 1926], [12, 2060], [24, 2167], [36, 2214], [48, read]];
const REPLIED: Anchor[] = [[0, 0], [0.25, 90], [0.5, 150], [1, 210], [2, 262], [4, 310], [6, 338], [12, 372], [24, 398], [48, replies]];

function at(series: Anchor[], t: number) {
  for (let i = 1; i < series.length; i++) {
    const [t0, v0] = series[i - 1];
    const [t1, v1] = series[i];
    if (t <= t1) return Math.round(v0 + ((v1 - v0) * (t - t0)) / (t1 - t0));
  }
  return series[series.length - 1][1];
}

const HOURS = [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 21, 24, 30, 36, 42, 48];

export const DEMO_TIMELINE = HOURS.map((h) => ({
  hour: h,
  delivered: at(DELIVERED, h),
  read: at(READ, h),
  replied: at(REPLIED, h),
}));

export const DEMO_REPLIES = [
  { name: "Ananya Sharma", phone: "+91 98•••••214", message: "YES please send the coupon 🙏", ago: "6 min after sending" },
  { name: "Rohit Verma", phone: "+91 99•••••078", message: "Is the offer valid on the Kosa silk collection?", ago: "14 min after sending" },
  { name: "Meera Iyer", phone: "+91 97•••••531", message: "What time does the store close on Saturday?", ago: "32 min after sending" },
  { name: "Kabir Khan", phone: "+91 98•••••902", message: "YES", ago: "48 min after sending" },
  { name: "Priya Nair", phone: "+91 90•••••466", message: "Do you deliver to Raipur?", ago: "1 h after sending" },
  { name: "Sneha Das", phone: "+91 93•••••117", message: "Beautiful designs! Coming tomorrow 😍", ago: "3 h after sending" },
];
