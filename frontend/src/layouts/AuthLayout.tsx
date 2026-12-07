import { Outlet } from "react-router-dom";
import { BarChart3, CheckCheck, MessagesSquare, Users } from "lucide-react";
import Logo from "../components/Logo";

const FEATURES = [
  { icon: Users, title: "Import your audience", text: "Upload contacts from CSV with automatic de-duplication." },
  { icon: MessagesSquare, title: "Send approved templates", text: "Broadcast WhatsApp templates through the official Cloud API." },
  { icon: CheckCheck, title: "Track every message", text: "Delivery and read receipts arrive in real time via webhooks." },
  { icon: BarChart3, title: "Measure engagement", text: "See funnels, campaign performance and customer replies." },
];

export default function AuthLayout() {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <div className="relative hidden overflow-hidden bg-[#0c1f19] p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-emerald-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -left-20 h-96 w-96 rounded-full bg-emerald-400/10 blur-3xl" />
        <Logo className="relative" inverted />
        <div className="relative my-auto max-w-md space-y-8">
          <div className="space-y-3">
            <h2 className="text-3xl font-semibold leading-tight tracking-tight">
              Turn WhatsApp into your highest‑converting retention channel.
            </h2>
            <p className="text-sm text-white/60">
              Everything you need to run, deliver and measure WhatsApp campaigns – in one dashboard.
            </p>
          </div>
          <ul className="space-y-5">
            {FEATURES.map((f) => (
              <li key={f.title} className="flex gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/10">
                  <f.icon className="h-4 w-4 text-emerald-300" />
                </span>
                <div>
                  <p className="text-sm font-medium">{f.title}</p>
                  <p className="text-sm text-white/55">{f.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/40">© {new Date().getFullYear()} RetentionMarketers</p>
      </div>

      {/* Form panel */}
      <div className="flex flex-col items-center justify-center bg-background px-4 py-12 sm:px-8">
        <Logo className="mb-10 lg:hidden" />
        <div className="w-full max-w-sm">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
