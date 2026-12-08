import { useEffect, useState, type ReactNode } from "react";
import { CheckCircle2, Mail, Palette, Plug, Trash2, UserX } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "../../components/PageHeader";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card, CardHeading } from "../../components/ui/card";
import { ConfirmDialog } from "../../components/ui/dialog";
import { Alert, Skeleton } from "../../components/ui/feedback";
import { Input, Select, Textarea } from "../../components/ui/input";
import { Field } from "../../components/ui/label";
import { Table, TBody, TD, TH, THead, TR } from "../../components/ui/table";
import { getErrorMessage } from "../../lib/errors";
import { formatRelative } from "../../lib/format";
import { cn } from "@/lib/utils";
import { emailApi } from "./api";
import type { BrandKit, EmailAccount, EmailAccountInput, MailProvider, Preset, Unsubscribe } from "./types";

/** /email/settings – the mailbox to send from, the brand kit for the AI, and the unsubscribe list. */
export default function EmailSettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Email settings"
        description="Connect the mailbox your campaigns are sent from, set up your brand for the AI, and manage opt-outs."
      />
      <MailboxCard />
      <BrandKitCard />
      <UnsubscribesCard />
    </div>
  );
}

// ── Mailbox ──────────────────────────────────────────────

const PROVIDERS: { key: MailProvider; label: string; passwordHelp: ReactNode }[] = [
  {
    key: "gmail",
    label: "Gmail / Google Workspace",
    passwordHelp: (
      <ol className="list-decimal space-y-1 pl-4">
        <li>
          Turn on <b>2-Step Verification</b> in your{" "}
          <a className="text-primary underline" href="https://myaccount.google.com/security" target="_blank" rel="noreferrer">
            Google Account security
          </a>{" "}
          page.
        </li>
        <li>
          Open{" "}
          <a className="text-primary underline" href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">
            App passwords
          </a>
          , type a name (e.g. “Retention Marketers”) and click <b>Create</b>.
        </li>
        <li>Copy the 16-character password Google shows and paste it below. Spaces are fine.</li>
      </ol>
    ),
  },
  {
    key: "outlook",
    label: "Outlook / Hotmail",
    passwordHelp: "Use an app password from account.microsoft.com → Security → Advanced security options (2-step verification must be on).",
  },
  { key: "zoho", label: "Zoho Mail", passwordHelp: "Use an app-specific password from Zoho Mail → Settings → Security → App Passwords." },
  { key: "yahoo", label: "Yahoo Mail", passwordHelp: "Use an app password from Yahoo Account Security → Generate app password." },
  { key: "custom", label: "Other (custom SMTP)", passwordHelp: "Use the mailbox password or an app password, as your email provider requires." },
];

const NEW_ACCOUNT: EmailAccountInput = { provider: "gmail", email: "", password: "", from_name: "", reply_to: "", track_replies: true };

function MailboxCard() {
  const [account, setAccount] = useState<EmailAccount | null>(null);
  const [form, setForm] = useState<EmailAccountInput>(NEW_ACCOUNT);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  useEffect(() => {
    emailApi.getAccount().then(setAccount, (err) => toast.error(getErrorMessage(err, "Failed to load mailbox")));
  }, []);

  const own = account?.connected && account.source === "company";
  const showForm = editing || (account !== null && !own);
  const provider = PROVIDERS.find((p) => p.key === form.provider) ?? PROVIDERS[0];

  const startEdit = () => {
    setForm(
      own && account
        ? {
            provider: account.provider ?? "gmail",
            email: account.email ?? "",
            password: "",
            from_name: account.from_name ?? "",
            reply_to: account.reply_to ?? "",
            track_replies: account.track_replies,
            smtp_host: account.smtp_host,
            smtp_port: account.smtp_port,
            imap_host: account.imap_host,
            imap_port: account.imap_port,
          }
        : NEW_ACCOUNT
    );
    setError(null);
    setEditing(true);
  };

  const connect = async () => {
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) return setError("Enter the email address you send from");
    if (!own && !form.password?.trim()) return setError("Paste the App Password");
    try {
      setSaving(true);
      setError(null);
      const saved = await emailApi.connectAccount({
        ...form,
        email: form.email.trim(),
        password: form.password?.trim() || undefined,
        from_name: form.from_name?.trim() || null,
        reply_to: form.reply_to?.trim() || null,
      });
      setAccount(saved);
      setEditing(false);
      toast.success(`Connected ${saved.email}`, { description: "Login tested successfully. Campaigns will be sent from this mailbox." });
    } catch (err) {
      setError(getErrorMessage(err, "Couldn't connect the mailbox"));
    } finally {
      setSaving(false);
    }
  };

  const disconnect = async () => {
    try {
      setDisconnecting(true);
      setAccount(await emailApi.disconnectAccount());
      setConfirmDisconnect(false);
      setForm(NEW_ACCOUNT);
      toast.success("Mailbox disconnected");
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to disconnect"));
    } finally {
      setDisconnecting(false);
    }
  };

  const set = <K extends keyof EmailAccountInput>(key: K, value: EmailAccountInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  return (
    <Card>
      <CardHeading
        title={
          <span className="inline-flex items-center gap-2">
            <Mail className="h-4 w-4 text-muted-foreground" /> Mailbox
          </span>
        }
        description="Campaign emails are sent from this address, and customer replies are read from its inbox."
        actions={own && !editing ? <Badge tone="success"><CheckCircle2 /> Connected</Badge> : undefined}
      />
      <div className="space-y-4 p-5 pt-0">
        {account === null ? (
          <Skeleton className="h-24 w-full" />
        ) : own && !editing ? (
          <>
            {!account.password_ok && (
              <Alert tone="danger" title="Reconnect needed">
                The saved password can't be read any more (the server's secret key changed). Enter the App Password again.
              </Alert>
            )}
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <Info label="Sending from" value={account.email} />
              <Info label="Sender name" value={account.from_name || "Your company name"} />
              <Info label="Provider" value={PROVIDERS.find((p) => p.key === account.provider)?.label ?? account.provider} />
              <Info label="Reply tracking" value={account.track_replies ? "On: replies appear on each campaign" : "Off"} />
              {account.reply_to && <Info label="Replies go to" value={account.reply_to} />}
              <Info label="Last tested" value={formatRelative(account.verified_at)} />
            </dl>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={startEdit}>
                Edit
              </Button>
              <Button variant="ghost-destructive" onClick={() => setConfirmDisconnect(true)}>
                Disconnect
              </Button>
            </div>
          </>
        ) : (
          <>
            {account.source === "server" && !editing && (
              <Alert tone="info" title={`Currently using the server's default mailbox (${account.email})`}>
                It comes from backend/.env. Connect your own mailbox below so emails go out under your business's address.
              </Alert>
            )}
            {!account.connected && (
              <Alert tone="warning" title="No mailbox connected">
                Connect the mailbox you want to send campaigns from. The login is tested before anything is saved.
              </Alert>
            )}
            {showForm && (
              <form
                className="space-y-4"
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  connect();
                }}
              >
                {error && <Alert tone="danger">{error}</Alert>}
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Email provider">
                  {PROVIDERS.map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      role="radio"
                      aria-checked={form.provider === p.key}
                      onClick={() => set("provider", p.key)}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-sm transition-colors",
                        form.provider === p.key ? "border-primary bg-primary/10 font-medium text-primary" : "hover:bg-muted"
                      )}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Email address" htmlFor="acc-email">
                    <Input
                      id="acc-email"
                      type="email"
                      value={form.email}
                      onChange={(e) => set("email", e.target.value)}
                      placeholder={form.provider === "gmail" ? "yourbusiness@gmail.com" : "you@yourbusiness.com"}
                      autoComplete="off"
                    />
                  </Field>
                  <Field
                    label={form.provider === "custom" ? "Password" : "App Password"}
                    htmlFor="acc-password"
                    hint={own ? "Leave empty to keep the saved one." : undefined}
                  >
                    <Input
                      id="acc-password"
                      type="password"
                      value={form.password ?? ""}
                      onChange={(e) => set("password", e.target.value)}
                      placeholder={form.provider === "gmail" ? "abcd efgh ijkl mnop" : ""}
                      autoComplete="new-password"
                    />
                  </Field>
                </div>

                <div className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
                  <p className="mb-1.5 font-medium text-foreground">Where do I get the App Password?</p>
                  {provider.passwordHelp}
                  <p className="mt-1.5">Your normal password won't work, and the App Password is stored encrypted.</p>
                </div>

                {form.provider === "custom" && (
                  <div className="grid gap-4 sm:grid-cols-4">
                    <Field label="SMTP server" htmlFor="smtp-host" className="sm:col-span-3">
                      <Input id="smtp-host" value={form.smtp_host ?? ""} onChange={(e) => set("smtp_host", e.target.value)} placeholder="smtp.yourdomain.com" />
                    </Field>
                    <Field label="Port" htmlFor="smtp-port">
                      <Input id="smtp-port" type="number" value={form.smtp_port ?? 587} onChange={(e) => set("smtp_port", Number(e.target.value) || null)} />
                    </Field>
                    <Field label="IMAP server (for replies)" htmlFor="imap-host" className="sm:col-span-3">
                      <Input id="imap-host" value={form.imap_host ?? ""} onChange={(e) => set("imap_host", e.target.value)} placeholder="imap.yourdomain.com" />
                    </Field>
                    <Field label="Port" htmlFor="imap-port">
                      <Input id="imap-port" type="number" value={form.imap_port ?? 993} onChange={(e) => set("imap_port", Number(e.target.value) || null)} />
                    </Field>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Sender name" htmlFor="acc-from" hint="Shown in the inbox. Defaults to your company name.">
                    <Input id="acc-from" value={form.from_name ?? ""} onChange={(e) => set("from_name", e.target.value)} placeholder="Urban Threads" />
                  </Field>
                  <Field label="Reply-to address (optional)" htmlFor="acc-replyto" hint="Only if replies should go elsewhere. Replies are then not tracked here.">
                    <Input id="acc-replyto" type="email" value={form.reply_to ?? ""} onChange={(e) => set("reply_to", e.target.value)} placeholder="support@yourbusiness.com" />
                  </Field>
                </div>

                <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 accent-primary"
                    checked={form.track_replies}
                    onChange={(e) => set("track_replies", e.target.checked)}
                  />
                  <span className="text-sm">
                    <span className="font-medium">Track replies</span>
                    <span className="block text-xs text-muted-foreground">
                      Reads this inbox (read-only, nothing is marked as read) to show customer replies and handle “unsubscribe” requests.
                      Gmail needs IMAP on: Gmail settings → Forwarding and POP/IMAP.
                    </span>
                  </span>
                </label>

                <div className="flex flex-wrap gap-2">
                  <Button type="submit" loading={saving}>
                    <Plug /> {own ? "Save & re-test" : "Test & connect"}
                  </Button>
                  {own && (
                    <Button type="button" variant="outline" onClick={() => setEditing(false)}>
                      Cancel
                    </Button>
                  )}
                </div>
              </form>
            )}
          </>
        )}
      </div>
      <ConfirmDialog
        open={confirmDisconnect}
        onOpenChange={setConfirmDisconnect}
        title="Disconnect this mailbox?"
        description="Campaigns can't be sent (and replies aren't read) until you connect a mailbox again. The saved password is deleted."
        confirmLabel="Disconnect"
        destructive
        loading={disconnecting}
        onConfirm={disconnect}
      />
    </Card>
  );
}

function Info({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

// ── Brand kit ────────────────────────────────────────────

const EMPTY_KIT: BrandKit = {
  industry: null,
  tone: null,
  logo_url: null,
  primary_color: null,
  accent_color: null,
  website: null,
  instagram: null,
  facebook: null,
  address: null,
  signature: null,
};

function BrandKitCard() {
  const [kit, setKit] = useState<BrandKit | null>(null);
  const [industries, setIndustries] = useState<Preset[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    emailApi.getBrandKit().then(
      (k) => setKit({ ...EMPTY_KIT, ...k }),
      (err) => toast.error(getErrorMessage(err, "Failed to load brand kit"))
    );
    emailApi.getPresets().then((p) => setIndustries(p.industries), () => undefined);
  }, []);

  const set = (key: keyof BrandKit) => (value: string) => setKit((k) => (k ? { ...k, [key]: value } : k));
  const val = (key: keyof BrandKit) => (kit?.[key] as string | null) ?? "";

  const save = async () => {
    if (!kit) return;
    const color = /^#[0-9a-fA-F]{6}$/;
    for (const key of ["primary_color", "accent_color"] as const) {
      if (kit[key] && !color.test(kit[key]!)) return setError("Colours must look like #1A2B3C");
    }
    if (kit.logo_url && !kit.logo_url.startsWith("https://")) return setError("The logo link must start with https://");
    if (kit.website && !/^https?:\/\//.test(kit.website)) return setError("The website must start with https://");
    try {
      setSaving(true);
      setError(null);
      const { updated_at: _ignored, ...data } = kit;
      void _ignored;
      setKit({ ...EMPTY_KIT, ...(await emailApi.saveBrandKit(data)) });
      toast.success("Brand kit saved", { description: "The AI assistant will use it for every new template." });
    } catch (err) {
      setError(getErrorMessage(err, "Failed to save brand kit"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeading
        title={
          <span className="inline-flex items-center gap-2">
            <Palette className="h-4 w-4 text-muted-foreground" /> Brand kit
          </span>
        }
        description="The AI assistant uses these in every template (logo, colours, links, footer), so your emails look like your brand without explaining it each time."
      />
      <div className="p-5 pt-0">
        {kit === null ? (
          <Skeleton className="h-48 w-full" />
        ) : (
          <form
            className="space-y-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            {error && <Alert tone="danger">{error}</Alert>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Industry" htmlFor="kit-industry" hint="Sets the writing and design style.">
                <Select id="kit-industry" value={val("industry")} onChange={(e) => set("industry")(e.target.value)}>
                  <option value="">Choose your industry…</option>
                  {industries.map((i) => (
                    <option key={i.key} value={i.key}>
                      {i.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Brand voice" htmlFor="kit-tone" hint="A few words, e.g. “premium, warm, minimal”.">
                <Input id="kit-tone" value={val("tone")} onChange={(e) => set("tone")(e.target.value)} placeholder="friendly, playful, youthful" />
              </Field>
              <Field label="Website" htmlFor="kit-website" hint="Buttons link here by default.">
                <Input id="kit-website" value={val("website")} onChange={(e) => set("website")(e.target.value)} placeholder="https://www.yourbrand.com" />
              </Field>
              <Field label="Logo image link" htmlFor="kit-logo" hint="A public https:// link to your logo (PNG/JPG).">
                <div className="flex items-center gap-3">
                  <Input id="kit-logo" value={val("logo_url")} onChange={(e) => set("logo_url")(e.target.value)} placeholder="https://yourbrand.com/logo.png" />
                  {kit.logo_url?.startsWith("https://") && (
                    <img src={kit.logo_url} alt="Logo preview" className="h-9 max-w-[90px] shrink-0 rounded border object-contain p-0.5" />
                  )}
                </div>
              </Field>
              <ColorField label="Primary colour" hint="Buttons and accents." value={val("primary_color")} onChange={set("primary_color")} id="kit-primary" />
              <ColorField label="Accent colour" hint="Used sparingly for highlights." value={val("accent_color")} onChange={set("accent_color")} id="kit-accent" />
              <Field label="Instagram" htmlFor="kit-ig">
                <Input id="kit-ig" value={val("instagram")} onChange={(e) => set("instagram")(e.target.value)} placeholder="https://instagram.com/yourbrand" />
              </Field>
              <Field label="Facebook" htmlFor="kit-fb">
                <Input id="kit-fb" value={val("facebook")} onChange={(e) => set("facebook")(e.target.value)} placeholder="https://facebook.com/yourbrand" />
              </Field>
              <Field label="Sign-off" htmlFor="kit-sign" hint="How emails are signed.">
                <Input id="kit-sign" value={val("signature")} onChange={(e) => set("signature")(e.target.value)} placeholder="Team Urban Threads" />
              </Field>
              <Field label="Business address" htmlFor="kit-address" hint="Shown in the footer. Real addresses build trust with spam filters.">
                <Textarea id="kit-address" rows={2} value={val("address")} onChange={(e) => set("address")(e.target.value)} placeholder="12 MG Road, Pune 411001" />
              </Field>
            </div>
            <Button type="submit" loading={saving}>
              Save brand kit
            </Button>
          </form>
        )}
      </div>
    </Card>
  );
}

function ColorField({ id, label, hint, value, onChange }: { id: string; label: string; hint: string; value: string; onChange: (v: string) => void }) {
  const valid = /^#[0-9a-fA-F]{6}$/.test(value);
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label} picker`}
          value={valid ? value : "#000000"}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-11 shrink-0 cursor-pointer rounded-md border bg-card p-1"
        />
        <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder="#1A2B3C" className="font-mono" />
      </div>
    </Field>
  );
}

// ── Unsubscribes ─────────────────────────────────────────

function UnsubscribesCard() {
  const [rows, setRows] = useState<Unsubscribe[] | null>(null);
  const [email, setEmail] = useState("");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    emailApi.getUnsubscribes().then(setRows, (err) => toast.error(getErrorMessage(err, "Failed to load unsubscribes")));
  }, []);

  const add = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      toast.error("Enter a valid email address");
      return;
    }
    try {
      setAdding(true);
      const row = await emailApi.addUnsubscribe(email.trim());
      setRows((r) => [row, ...(r ?? []).filter((x) => x.id !== row.id)]);
      setEmail("");
      toast.success(`${row.email} won't receive campaigns any more`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to add"));
    } finally {
      setAdding(false);
    }
  };

  const remove = async (row: Unsubscribe) => {
    try {
      await emailApi.removeUnsubscribe(row.id);
      setRows((r) => (r ?? []).filter((x) => x.id !== row.id));
      toast.success(`${row.email} can receive campaigns again`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to remove"));
    }
  };

  return (
    <Card>
      <CardHeading
        title={
          <span className="inline-flex items-center gap-2">
            <UserX className="h-4 w-4 text-muted-foreground" /> Unsubscribes
          </span>
        }
        description="People on this list are skipped by every campaign. Added automatically when someone clicks Gmail's Unsubscribe link or replies “unsubscribe” / “stop”."
      />
      <div className="space-y-4 p-5 pt-0">
        <form
          className="flex flex-col gap-2 sm:flex-row"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Add an address manually…" aria-label="Email to unsubscribe" />
          <Button type="submit" variant="outline" loading={adding} className="shrink-0">
            Unsubscribe address
          </Button>
        </form>
        {rows === null ? (
          <Skeleton className="h-16 w-full" />
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No one has unsubscribed.</p>
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Email</TH>
                <TH>How</TH>
                <TH>When</TH>
                <TH className="w-12" />
              </TR>
            </THead>
            <TBody>
              {rows.map((r) => (
                <TR key={r.id}>
                  <TD className="font-medium">{r.email}</TD>
                  <TD>{r.source === "reply" ? <Badge tone="info">From their email</Badge> : <Badge>Added manually</Badge>}</TD>
                  <TD className="text-muted-foreground">{formatRelative(r.created_at)}</TD>
                  <TD>
                    <Button variant="ghost" size="icon-sm" onClick={() => remove(r)} aria-label={`Re-subscribe ${r.email}`} title="Remove from list">
                      <Trash2 />
                    </Button>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
        <p className="text-xs text-muted-foreground">Only remove someone if they asked to receive emails again.</p>
      </div>
    </Card>
  );
}
