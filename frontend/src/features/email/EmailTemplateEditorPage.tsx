import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Code2, Eye, Save } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "../../components/PageHeader";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Input, Textarea } from "../../components/ui/input";
import { Field } from "../../components/ui/label";
import { Skeleton } from "../../components/ui/feedback";
import { getErrorMessage } from "../../lib/errors";
import { useAuthStore } from "../../store/authStore";
import { cn } from "@/lib/utils";
import { emailApi } from "./api";
import { EmailPreview, EmailSetupAlerts } from "./components";
import { useEmailStatus } from "./lib";
import DeliverabilityPanel from "./DeliverabilityPanel";
import TemplateAssistant from "./TemplateAssistant";
import type { EmailTemplateInput } from "./types";

const EMPTY: EmailTemplateInput = { name: "", subject: "", body_html: "" };

/** /email/templates/new and /email/templates/:id – AI chat on the left, editor + preview on the right. */
export default function EmailTemplateEditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const companyName = useAuthStore((s) => s.user?.company_name) || "Your company";
  const status = useEmailStatus();
  const [form, setForm] = useState<EmailTemplateInput>(EMPTY);
  const [loading, setLoading] = useState(!!id);
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState<"preview" | "html">("preview");

  useEffect(() => {
    if (!id) return;
    let ignore = false;
    emailApi.getTemplates().then(
      (all) => {
        if (ignore) return;
        const t = all.find((x) => x.id === id);
        if (!t) {
          toast.error("Template not found");
          navigate("/email/templates");
          return;
        }
        setForm({ name: t.name, subject: t.subject, body_html: t.body_html });
        setLoading(false);
      },
      (err) => {
        if (ignore) return;
        toast.error(getErrorMessage(err, "Failed to load template"));
        navigate("/email/templates");
      }
    );
    return () => {
      ignore = true;
    };
  }, [id, navigate]);

  const set = (key: keyof EmailTemplateInput) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const canSave = form.name.trim() && form.subject.trim() && form.body_html.trim();

  const save = async () => {
    if (!canSave) {
      toast.error("Add a name, a subject and the email body first");
      return;
    }
    try {
      setSaving(true);
      if (id) await emailApi.updateTemplate(id, form);
      else await emailApi.createTemplate(form);
      toast.success("Template saved");
      navigate("/email/templates");
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to save template"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <Link to="/email/templates" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-3 w-3" /> Email templates
          </Link>
        }
        title={id ? "Edit email template" : "New email template"}
        description="Describe the email to the assistant, or write it yourself. Placeholders like {{first_name}} are filled per recipient."
        actions={
          <Button onClick={save} loading={saving} disabled={loading}>
            <Save /> Save template
          </Button>
        }
      />

      <EmailSetupAlerts status={status} show={["ai"]} />

      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <TemplateAssistant
          current={form}
          onDraft={(d) => setForm({ name: d.name, subject: d.subject, body_html: d.body_html })}
          disabledReason={loading ? "Loading template…" : null}
        />

        <Card className="space-y-4 p-5">
          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-96 w-full" />
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Template name" htmlFor="name" hint="Only visible inside this dashboard.">
                  <Input id="name" value={form.name} onChange={(e) => set("name")(e.target.value)} placeholder="Diwali sale – 20% off" />
                </Field>
                <Field label="Subject line" htmlFor="subject" hint="{{first_name}} works here too.">
                  <Input id="subject" value={form.subject} onChange={(e) => set("subject")(e.target.value)} placeholder="{{first_name}}, your Diwali gift is inside 🎁" />
                </Field>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">Email body</p>
                  <div className="flex rounded-md border p-0.5" role="tablist">
                    {(
                      [
                        ["preview", "Preview", Eye],
                        ["html", "HTML", Code2],
                      ] as const
                    ).map(([key, label, Icon]) => (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={view === key}
                        onClick={() => setView(key)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors",
                          view === key ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" /> {label}
                      </button>
                    ))}
                  </div>
                </div>
                {view === "html" ? (
                  <Textarea
                    value={form.body_html}
                    onChange={(e) => set("body_html")(e.target.value)}
                    rows={22}
                    className="font-mono text-xs"
                    placeholder="<table>…</table>"
                    aria-label="Email HTML"
                  />
                ) : form.body_html.trim() ? (
                  <EmailPreview subject={form.subject} bodyHtml={form.body_html} companyName={companyName} fromAddress={status?.from_address} height={560} />
                ) : (
                  <div className="flex h-[400px] items-center justify-center rounded-lg border border-dashed text-center text-sm text-muted-foreground">
                    <p className="max-w-xs">Your email will appear here. Describe it to the assistant on the left, or paste HTML in the HTML tab.</p>
                  </div>
                )}
              </div>

              <DeliverabilityPanel
                subject={form.subject}
                bodyHtml={form.body_html}
                fromAddress={status?.from_address}
                canSend={!!status?.smtp_configured}
              />
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
