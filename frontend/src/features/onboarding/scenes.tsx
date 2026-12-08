/**
 * The eight scenes of the getting-started guide. Each one is a small animated
 * mock of a real screen, drawn on the 640×360 stage (see primitives.tsx).
 *
 * Inside <Frame>, the content area starts at stage x=120, y=22, so a target at
 * content (left, top) is at stage (left + 120, top + 22) for the cursor.
 */
import { Check, Inbox, Loader2, Mail, MessageSquareReply, Send, Sparkles, Upload, UserPlus, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { countUp, progress, typed } from "./anim";
import { Appear, Cursor, FakeButton, FakeInput, Frame, Toast } from "./primitives";

export interface SceneProps {
  t: number;
  company: string;
}

// ── 1. Welcome ───────────────────────────────────────────

export function WelcomeScene({ t, company }: SceneProps) {
  const steps = [
    { icon: Users, label: "Add contacts" },
    { icon: Mail, label: "Connect mailbox" },
    { icon: Sparkles, label: "AI writes emails" },
    { icon: Send, label: "Send & track" },
  ];
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-primary/15 via-card to-card text-center">
      <Appear t={t} at={200} from="scale">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg">
          <Mail className="h-7 w-7" />
        </div>
      </Appear>
      <Appear t={t} at={600}>
        <p className="text-[22px] font-bold tracking-tight">Welcome{company ? `, ${company}` : ""}!</p>
      </Appear>
      <Appear t={t} at={1100}>
        <p className="mt-1 text-[12px] text-muted-foreground">Bring customers back with emails they actually open.</p>
      </Appear>
      <div className="mt-7 flex gap-3">
        {steps.map((s, i) => (
          <Appear key={s.label} t={t} at={1800 + i * 450} from="up">
            <div className="flex w-[110px] flex-col items-center gap-1.5 rounded-xl border bg-card px-2 py-3 shadow-sm">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-primary">
                <s.icon className="h-3.5 w-3.5" />
              </span>
              <span className="text-[9px] font-semibold text-muted-foreground">STEP {i + 1}</span>
              <span className="text-[10px] font-medium">{s.label}</span>
            </div>
          </Appear>
        ))}
      </div>
    </div>
  );
}

// ── 2. Contacts ──────────────────────────────────────────

const PEOPLE = [
  ["Priya Sharma", "priya.s@gmail.com", "+91 98200 11234"],
  ["Rahul Verma", "rahul.v@gmail.com", "+91 99870 55678"],
  ["Ananya Iyer", "ananya.i@gmail.com", "+91 91234 90876"],
];

export function ContactsScene({ t }: SceneProps) {
  // The CSV file chip flies into the upload box (0.6s → 1.9s)
  const fly = progress(t, 600, 1300);
  const fileX = 400 - 240 * fly;
  const fileY = 250 - 200 * fly;
  const uploaded = t >= 2000;
  const dialog = t >= 4300 && t < 8300;
  const added = t >= 8300;
  return (
    <Frame active="contacts" title="Contacts">
      <div className="absolute left-[200px] top-[10px] flex gap-1.5">
        <FakeButton variant="outline" className="w-[84px]">
          <Upload className="h-2.5 w-2.5" /> Upload CSV
        </FakeButton>
        <FakeButton className="w-[84px]">
          <UserPlus className="h-2.5 w-2.5" /> Add contact
        </FakeButton>
      </div>
      <div
        className={cn(
          "flex h-[54px] items-center justify-center rounded-lg border-2 border-dashed text-[9px] text-muted-foreground transition-colors",
          t >= 1700 && !uploaded && "border-primary bg-primary/5 text-primary"
        )}
      >
        {uploaded ? (
          <span className="flex items-center gap-1 font-medium text-success">
            <Check className="h-3 w-3" /> customers.csv uploaded: 3 contacts added
          </span>
        ) : (
          "Drop a CSV with name, phone_number, email"
        )}
      </div>
      {!uploaded && t >= 500 && (
        <div className="absolute z-20 flex items-center gap-1 rounded border bg-card px-2 py-1 text-[9px] font-medium shadow-md" style={{ left: fileX, top: fileY }}>
          <span className="rounded bg-success/15 px-1 text-[7px] font-bold text-success">CSV</span> customers.csv
        </div>
      )}
      <div className="mt-2 overflow-hidden rounded-lg border bg-card">
        <div className="grid grid-cols-[1fr_1.3fr_1fr] border-b bg-muted/50 px-2 py-1 text-[8px] font-semibold text-muted-foreground">
          <span>Name</span>
          <span>Email</span>
          <span>Phone</span>
        </div>
        {[...(added ? [["Mr. Kapoor", "kapoor.sir@gmail.com", "+91 98111 22334"]] : []), ...PEOPLE].map((p, i) => (
          <Appear key={p[0]} t={t} at={added && i === 0 ? 8300 : 2100 + i * 250} from="left">
            <div className={cn("grid grid-cols-[1fr_1.3fr_1fr] border-b px-2 py-1.5 text-[9px] last:border-0", added && i === 0 && "bg-primary/5")}>
              <span className="font-medium">{p[0]}</span>
              <span className="text-muted-foreground">{p[1]}</span>
              <span className="text-muted-foreground">{p[2]}</span>
            </div>
          </Appear>
        ))}
      </div>

      {dialog && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/30">
          <div className="w-[230px] space-y-2 rounded-lg border bg-card p-3 shadow-xl">
            <p className="text-[11px] font-semibold">Add a contact</p>
            <FakeInput label="Name" value={typed("Mr. Kapoor", t, 4800, 14)} focused={t < 5700} />
            <FakeInput label="Email" value={typed("kapoor.sir@gmail.com", t, 5800, 18)} focused={t >= 5800 && t < 7000} />
            <FakeInput label="Phone" value={typed("+91 98111 22334", t, 7000, 20)} focused={t >= 7000 && t < 7900} />
            <div className="flex justify-end pt-1">
              <FakeButton>Add contact</FakeButton>
            </div>
          </div>
        </div>
      )}
      <Toast t={t} at={8350} until={10500}>
        Mr. Kapoor added to contacts
      </Toast>
      <Cursor
        t={t}
        path={[
          { at: 2600, x: 480, y: 220 },
          { at: 4100, x: 452, y: 42, click: true },
          { at: 7950, x: 447, y: 264, click: true },
          { at: 9500, x: 520, y: 300 },
        ]}
      />
    </Frame>
  );
}

// ── 3. Connect mailbox ───────────────────────────────────

export function MailboxScene({ t }: SceneProps) {
  const gmail = t >= 1300;
  const dots = Math.min(16, Math.max(0, Math.floor((t - 3300) / 90)));
  const testing = t >= 5300 && t < 6500;
  const connected = t >= 6500;
  return (
    <Frame active="settings" title="Email settings">
      <div className="space-y-2.5 rounded-lg border bg-card p-3">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-1 text-[11px] font-semibold">
            <Mail className="h-3 w-3 text-muted-foreground" /> Mailbox
          </p>
          <Appear t={t} at={6500} from="scale">
            <span className="flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-[8.5px] font-semibold text-success">
              <Check className="h-2.5 w-2.5" /> Connected
            </span>
          </Appear>
        </div>
        <div className="flex gap-1.5">
          {["Gmail / Google Workspace", "Outlook", "Zoho Mail", "Other (SMTP)"].map((p, i) => (
            <span
              key={p}
              className={cn(
                "rounded-full border px-2 py-0.5 text-[8.5px]",
                i === 0 && gmail ? "border-primary bg-primary/10 font-semibold text-primary" : "text-muted-foreground"
              )}
            >
              {p}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <FakeInput label="Email address" value={typed("urbanthreads.store@gmail.com", t, 1700, 20)} placeholder="yourbusiness@gmail.com" focused={t >= 1700 && t < 3200} />
          <FakeInput label="App Password" value={"•".repeat(dots)} placeholder="abcd efgh ijkl mnop" focused={t >= 3200 && t < 5000} />
        </div>
        <div className="rounded border bg-muted/40 p-2 text-[8px] leading-relaxed text-muted-foreground">
          <p className="font-semibold text-foreground">Where do I get the App Password?</p>
          1. Turn on 2-Step Verification · 2. Open myaccount.google.com/apppasswords · 3. Create one and paste it here
        </div>
        <div className="flex items-center gap-2">
          <FakeButton className="w-[96px]">
            {testing ? (
              <>
                <Loader2 className="h-2.5 w-2.5 animate-spin" /> Testing login…
              </>
            ) : (
              "Test & connect"
            )}
          </FakeButton>
          <span className="text-[8px] text-muted-foreground">Password stored encrypted · login tested before saving</span>
        </div>
      </div>
      <Toast t={t} at={connected ? 6600 : Infinity} until={11000}>
        Connected urbanthreads.store@gmail.com
      </Toast>
      <Cursor
        t={t}
        path={[
          { at: 300, x: 460, y: 300 },
          { at: 1250, x: 196, y: 105, click: true },
          { at: 5200, x: 192, y: 226, click: true },
          { at: 7200, x: 420, y: 300 },
        ]}
      />
    </Frame>
  );
}

// ── 4. Brand kit ─────────────────────────────────────────

export function BrandScene({ t }: SceneProps) {
  const primary = t >= 2600 ? "#111827" : "#9ca3af";
  const accent = t >= 3400 ? "#c8a46b" : "#d1d5db";
  return (
    <Frame active="settings" title="Brand kit">
      <div className="grid grid-cols-[1fr_190px] gap-3">
        <div className="space-y-2 rounded-lg border bg-card p-3">
          <FakeInput label="Industry" value={t >= 700 ? "Clothing & fashion" : ""} placeholder="Choose your industry…" />
          <FakeInput label="Brand voice" value={typed("premium, warm, minimal", t, 1100, 22)} />
          <FakeInput label="Website" value={typed("https://urbanthreads.in", t, 1900, 26)} />
          <div className="grid grid-cols-2 gap-2">
            {[
              ["Primary colour", primary, "#111827", 2600],
              ["Accent colour", accent, "#c8a46b", 3400],
            ].map(([label, color, hex, at]) => (
              <div key={label as string}>
                <p className="mb-0.5 text-[8px] font-medium text-muted-foreground">{label}</p>
                <div className="flex items-center gap-1">
                  <span className="h-[20px] w-[24px] rounded border transition-colors duration-700" style={{ background: color as string }} />
                  <span className="font-mono text-[9px]">{t >= (at as number) ? (hex as string) : "#……"}</span>
                </div>
              </div>
            ))}
          </div>
          <FakeInput label="Instagram" value={typed("instagram.com/urbanthreads", t, 4300, 26)} />
        </div>
        {/* Live result: an email in the brand's style */}
        <Appear t={t} at={500} from="right">
          <div className="overflow-hidden rounded-lg border bg-white text-gray-900 shadow-md">
            <div className="flex h-[30px] items-center justify-center transition-colors duration-700" style={{ background: primary }}>
              <span className="text-[10px] font-bold tracking-[0.25em] text-white" style={{ opacity: t >= 1500 ? 1 : 0.2 }}>
                URBAN THREADS
              </span>
            </div>
            <div className="space-y-1.5 p-3">
              <p className="text-[11px] font-bold" style={{ fontFamily: "Georgia, serif" }}>
                The Winter Edit
              </p>
              <div className="h-1.5 w-full rounded bg-gray-200" />
              <div className="h-1.5 w-4/5 rounded bg-gray-200" />
              <div className="mx-auto mt-2 w-fit rounded px-3 py-1 text-[8px] font-semibold text-white transition-colors duration-700" style={{ background: primary }}>
                Shop the collection
              </div>
              <div className="mx-auto h-px w-full transition-colors duration-700" style={{ background: accent }} />
              <p className="text-center text-[7px] text-gray-500" style={{ opacity: t >= 4600 ? 1 : 0 }}>
                Instagram · urbanthreads.in · Team Urban Threads
              </p>
            </div>
          </div>
          <p className="mt-1 text-center text-[8px] text-muted-foreground">Every AI email uses your brand</p>
        </Appear>
      </div>
    </Frame>
  );
}

// ── 5. AI writes the email ───────────────────────────────

export function AiScene({ t }: SceneProps) {
  const prompt = "Winter collection launch, 15% off with code WINTER15 till Sunday";
  const sent = t >= 4300;
  const writing = t >= 4400 && t < 6000;
  const done = t >= 6000;
  const block = (at: number) => ({ opacity: t >= at ? 1 : 0, transform: t >= at ? "none" : "translateY(6px)", transition: "all .45s ease-out" });
  return (
    <Frame active="templates" title="New email template">
      <div className="grid h-[290px] grid-cols-[180px_1fr] gap-2.5">
        {/* Chat */}
        <div className="flex flex-col rounded-lg border bg-card">
          <div className="flex items-center gap-1 border-b px-2 py-1.5 text-[9px] font-semibold">
            <Sparkles className="h-2.5 w-2.5 text-primary" /> AI template assistant
          </div>
          <div className="grid grid-cols-2 gap-1 border-b p-1.5">
            <span className={cn("rounded border px-1 py-0.5 text-[7.5px]", t >= 600 && "border-primary/50 text-primary")}>{t >= 600 ? "Clothing & fashion" : "Any industry"}</span>
            <span className={cn("rounded border px-1 py-0.5 text-[7.5px]", t >= 1100 && "border-primary/50 text-primary")}>{t >= 1100 ? "New arrivals" : "Any goal"}</span>
          </div>
          <div className="flex-1 space-y-1.5 overflow-hidden p-1.5">
            {sent && <div className="ml-4 rounded-lg rounded-br-sm bg-primary px-2 py-1 text-[8px] text-primary-foreground">{prompt}</div>}
            {writing && (
              <div className="flex items-center gap-1 text-[8px] text-muted-foreground">
                <Loader2 className="h-2.5 w-2.5 animate-spin text-primary" /> Writing your email…
              </div>
            )}
            {done && (
              <Appear t={t} at={6000}>
                <div className="mr-4 rounded-lg rounded-bl-sm bg-muted px-2 py-1 text-[8px]">
                  Done! A premium launch email with your code and a clear button. Want any changes?
                </div>
              </Appear>
            )}
          </div>
          <div className="m-1.5 rounded border px-1.5 py-1 text-[8px]" style={{ minHeight: 30 }}>
            {!sent ? typed(prompt, t, 1600, 26) || <span className="text-muted-foreground">Describe the email you want…</span> : <span className="text-muted-foreground">Ask for changes…</span>}
          </div>
        </div>
        {/* Preview */}
        <div className="flex flex-col rounded-lg border bg-card p-2">
          <FakeInput label="Subject line" value={done ? typed("Aditya, the Winter Edit is here", t, 6000, 30) : ""} placeholder="—" />
          <div className="mt-2 flex-1 overflow-hidden rounded border bg-gray-100 p-2">
            <div className="mx-auto h-full w-[230px] overflow-hidden rounded bg-white text-gray-900">
              {!done ? (
                <div className="space-y-2 p-3">
                  {[100, 80, 90, 60].map((w, i) => (
                    <div key={i} className={cn("h-2 rounded bg-gray-200", writing && "animate-pulse")} style={{ width: `${w}%` }} />
                  ))}
                </div>
              ) : (
                <>
                  <div className="flex h-[26px] items-center justify-center bg-gray-900" style={block(6100)}>
                    <span className="text-[9px] font-bold tracking-[0.25em] text-white">URBAN THREADS</span>
                  </div>
                  <div className="space-y-1.5 p-2.5 text-center">
                    <p className="text-[12px] font-bold" style={{ ...block(6400), fontFamily: "Georgia, serif" }}>
                      The Winter Edit is here
                    </p>
                    <p className="text-[8px] leading-snug text-gray-600" style={block(6700)}>
                      Hi Aditya, wool coats and soft knits, picked for the colder days ahead. As one of our regulars, you get 15% off.
                    </p>
                    <div className="mx-auto w-fit rounded border border-dashed border-[#c8a46b] px-2 py-0.5 font-mono text-[9px] font-bold" style={block(7000)}>
                      WINTER15
                    </div>
                    <div className="mx-auto w-fit rounded bg-gray-900 px-3 py-1 text-[8px] font-semibold text-white" style={block(7300)}>
                      Shop the collection
                    </div>
                    <p className="text-[6.5px] text-gray-400" style={block(7600)}>
                      Questions? Just reply. Don't want these emails? Reply “unsubscribe”.
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
      <Cursor
        t={t}
        path={[
          { at: 300, x: 300, y: 300 },
          { at: 600, x: 179, y: 92, click: true },
          { at: 1100, x: 263, y: 92, click: true },
          { at: 4200, x: 290, y: 329, click: true },
          { at: 8200, x: 470, y: 250 },
        ]}
      />
    </Frame>
  );
}

// ── 6. Deliverability check + test send ──────────────────

export function DeliverabilityScene({ t }: SceneProps) {
  const score = countUp(94, t, 600, 2200);
  const ring = 2 * Math.PI * 26;
  const checks = ["No spam trigger words", "Clean links, all to your website", "Unsubscribe line included", "Good amount of real text"];
  const inbox = t >= 6200;
  return (
    <Frame active="templates" title="Deliverability check">
      <div className="grid grid-cols-[150px_1fr] gap-3 rounded-lg border bg-card p-3">
        <div className="flex flex-col items-center">
          <svg width="76" height="76" viewBox="0 0 64 64">
            <circle cx="32" cy="32" r="26" fill="none" stroke="currentColor" className="text-muted" strokeWidth="6" />
            <circle
              cx="32"
              cy="32"
              r="26"
              fill="none"
              stroke="currentColor"
              className="text-success"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={ring}
              strokeDashoffset={ring * (1 - score / 100)}
              transform="rotate(-90 32 32)"
            />
            <text x="32" y="37" textAnchor="middle" className="fill-foreground text-[15px] font-bold">
              {score}
            </text>
          </svg>
          <Appear t={t} at={2900} from="scale">
            <span className="mt-1 rounded-full bg-success/10 px-2 py-0.5 text-[8.5px] font-semibold text-success">Likely inbox</span>
          </Appear>
        </div>
        <div className="space-y-1.5 pt-1">
          {checks.map((c, i) => (
            <Appear key={c} t={t} at={1000 + i * 450} from="left">
              <p className="flex items-center gap-1.5 text-[9.5px]">
                <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-success text-white">
                  <Check className="h-2.5 w-2.5" />
                </span>
                {c}
              </p>
            </Appear>
          ))}
        </div>
      </div>
      <div className="mt-2.5 flex items-end gap-2 rounded-lg border bg-card p-2.5">
        <FakeInput className="flex-1" label="Send a test to" value={typed("aditya@gmail.com", t, 3400, 18)} placeholder="you@gmail.com" focused={t >= 3400 && t < 5000} />
        <FakeButton variant="outline" className="w-[70px]">
          <Send className="h-2.5 w-2.5" /> Send test
        </FakeButton>
      </div>
      {/* The test arriving in Gmail's Primary tab */}
      <div
        className="absolute bottom-3 left-3 right-3 overflow-hidden rounded-lg border bg-white text-gray-900 shadow-xl transition-all duration-500"
        style={{ opacity: inbox ? 1 : 0, transform: inbox ? "none" : "translateY(20px)" }}
      >
        <div className="flex items-center gap-3 border-b px-2 py-1 text-[8px]">
          <span className="flex items-center gap-1 border-b-2 border-blue-600 pb-0.5 font-semibold text-blue-700">
            <Inbox className="h-2.5 w-2.5" /> Primary
          </span>
          <span className="text-gray-500">Promotions</span>
          <span className="text-gray-500">Social</span>
        </div>
        <div className="flex items-center gap-2 bg-blue-50 px-2 py-1.5 text-[9px]">
          <span className="w-[90px] font-bold">Urban Threads</span>
          <span className="truncate">
            <b>Aditya, the Winter Edit is here</b> <span className="text-gray-500">· Wool coats and soft knits…</span>
          </span>
        </div>
      </div>
      <Toast t={t} at={5300} until={6200}>
        Test email sent: check which tab it lands in
      </Toast>
      <Cursor
        t={t}
        path={[
          { at: 300, x: 500, y: 300 },
          { at: 3300, x: 330, y: 224 },
          { at: 5100, x: 583, y: 224, click: true },
          { at: 6400, x: 560, y: 230 },
        ]}
      />
    </Frame>
  );
}

// ── 7. Create & send a campaign ──────────────────────────

export function CampaignScene({ t }: SceneProps) {
  const dialog = t >= 300 && t < 3400;
  const started = t >= 4400;
  const total = 248;
  const processed = Math.round(total * progress(t, 4600, 4200));
  const rows = ["Priya Sharma", "Rahul Verma", "Ananya Iyer", "Mr. Kapoor"];
  return (
    <Frame active="campaigns" title="Winter launch">
      <div className="flex items-center gap-2">
        <span className={cn("rounded-full px-2 py-0.5 text-[8.5px] font-semibold", !started ? "bg-muted text-muted-foreground" : processed < total ? "bg-info/10 text-info" : "bg-success/10 text-success")}>
          {!started ? "Draft" : processed < total ? "Running" : "Completed"}
        </span>
        <span className="text-[9px] text-muted-foreground">Template: The Winter Edit · Audience: {total} contacts</span>
      </div>
      <div className="absolute left-[402px] top-[8px]">
        <FakeButton className={cn("w-[96px]", started && "opacity-50")}>
          <Send className="h-2.5 w-2.5" /> Start sending
        </FakeButton>
      </div>
      <div className="mt-3 rounded-lg border bg-card p-2.5">
        <div className="mb-1 flex justify-between text-[9px]">
          <span className="font-medium">Sending progress</span>
          <span className="tabular-nums text-muted-foreground">
            {processed} / {total} processed
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary" style={{ width: `${(processed / total) * 100}%` }} />
        </div>
      </div>
      <div className="mt-2.5 overflow-hidden rounded-lg border bg-card">
        {rows.map((r, i) => {
          const sentAt = 4900 + i * 700;
          return (
            <div key={r} className="flex items-center justify-between border-b px-2.5 py-1.5 text-[9px] last:border-0">
              <span className="font-medium">{r}</span>
              {t >= sentAt ? (
                <span className="flex items-center gap-1 rounded-full bg-success/10 px-1.5 py-0.5 text-[8px] font-semibold text-success">
                  <Check className="h-2.5 w-2.5" /> Sent
                </span>
              ) : (
                <span className="text-[8px] text-muted-foreground">{started ? "Queued" : "Not sent"}</span>
              )}
            </div>
          );
        })}
      </div>

      {dialog && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/30">
          <div className="w-[240px] space-y-2 rounded-lg border bg-card p-3 shadow-xl">
            <p className="text-[11px] font-semibold">New email campaign</p>
            <FakeInput label="Campaign name" value={typed("Winter launch", t, 700, 16)} focused={t < 1700} />
            <FakeInput label="Email template" value={t >= 1900 ? "The Winter Edit" : ""} placeholder="Select a template…" />
            <p className="rounded border bg-muted/40 px-1.5 py-1 text-[8px]">Audience: {total} contacts with an email address</p>
            <div className="flex justify-end">
              <FakeButton>Create draft</FakeButton>
            </div>
          </div>
        </div>
      )}
      <Cursor
        t={t}
        path={[
          { at: 300, x: 470, y: 300 },
          { at: 1900, x: 380, y: 201, click: true },
          { at: 3100, x: 452, y: 255, click: true },
          { at: 4300, x: 570, y: 40, click: true },
          { at: 5600, x: 560, y: 250 },
        ]}
      />
    </Frame>
  );
}

// ── 8. Replies & unsubscribes ────────────────────────────

export function RepliesScene({ t }: SceneProps) {
  const stats = [
    { label: "Sent", value: countUp(248, t, 300, 1500), icon: Send },
    { label: "Replied", value: countUp(19, t, 700, 1800), icon: MessageSquareReply },
    { label: "Unsubscribed", value: t >= 5200 ? 1 : 0, icon: UserPlus },
  ];
  const replies = [
    { at: 2600, name: "Priya Sharma", text: "Love it! Is the wool coat available in size M?" },
    { at: 3800, name: "Mr. Kapoor", text: "Ordered the knit sweater. Thanks for the code!" },
  ];
  return (
    <Frame active="campaigns" title="Winter launch · Results">
      <div className="grid grid-cols-3 gap-2">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg border bg-card p-2">
            <p className="flex items-center gap-1 text-[8.5px] text-muted-foreground">
              <s.icon className="h-2.5 w-2.5" /> {s.label}
            </p>
            <p className="text-[17px] font-bold tabular-nums">{s.value}</p>
          </div>
        ))}
      </div>
      <p className="mb-1 mt-3 text-[10px] font-semibold">Replies</p>
      <div className="space-y-1.5">
        {replies.map((r) => (
          <Appear key={r.name} t={t} at={r.at} from="right">
            <div className="flex gap-2 rounded-lg border bg-card p-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[8px] font-bold text-primary">{r.name[0]}</span>
              <div>
                <p className="text-[9px] font-semibold">
                  {r.name} <span className="font-normal text-muted-foreground">· just now</span>
                </p>
                <p className="text-[9px]">{r.text}</p>
              </div>
            </div>
          </Appear>
        ))}
        <Appear t={t} at={5200} from="right">
          <div className="flex items-center gap-2 rounded-lg border border-dashed p-2 text-[9px] text-muted-foreground">
            <span className="rounded-full bg-muted px-1.5 py-0.5 text-[8px] font-semibold">Unsubscribed</span>
            ananya.i@gmail.com replied “stop”, so future campaigns skip her automatically
          </div>
        </Appear>
      </div>
      <Appear t={t} at={6800} from="scale" className="absolute inset-x-0 bottom-3 flex justify-center">
        <span className="rounded-full bg-primary px-4 py-1.5 text-[11px] font-semibold text-primary-foreground shadow-lg">You're ready to send your first campaign 🎉</span>
      </Appear>
    </Frame>
  );
}
