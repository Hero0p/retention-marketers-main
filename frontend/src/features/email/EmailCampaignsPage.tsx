import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Mail, Plus, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "../../components/PageHeader";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { CampaignStatusBadge } from "../../components/ui/badge";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from "../../components/ui/dialog";
import { Alert, EmptyState, Meter, Skeleton } from "../../components/ui/feedback";
import { Input, Select } from "../../components/ui/input";
import { Field } from "../../components/ui/label";
import { Table, TBody, TD, TH, THead, TR } from "../../components/ui/table";
import { getErrorMessage } from "../../lib/errors";
import { formatDate, formatNumber, formatPercent, ratio } from "../../lib/format";
import { useAsyncData } from "../../lib/useAsyncData";
import AddContactDialog from "./AddContactDialog";
import { emailApi } from "./api";
import { EmailSetupAlerts } from "./components";
import { useEmailStatus } from "./lib";
import type { EmailStatus, EmailTemplate } from "./types";

function CreateDialog({
  open,
  onOpenChange,
  templates,
  status,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  templates: EmailTemplate[];
  status: EmailStatus | null;
}) {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [track, setTrack] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const close = (o: boolean) => {
    if (!o) {
      setName("");
      setTemplateId("");
      setTrack(false);
      setError(null);
    }
    onOpenChange(o);
  };

  const submit = async () => {
    if (name.trim().length < 2) return setError("Give your campaign a name");
    if (!templateId) return setError("Select a template");
    try {
      setSaving(true);
      setError(null);
      const created = await emailApi.createCampaign({ name, template_id: templateId, track_engagement: track });
      toast.success("Email campaign created as draft");
      close(false);
      navigate(`/email/campaigns/${created.id}`);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to create campaign"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader title="New email campaign" description="Created as a draft. You'll review it before sending." />
        <form
          className="flex min-h-0 flex-1 flex-col"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <DialogBody className="space-y-4">
            {error && <Alert tone="danger">{error}</Alert>}
            {templates.length === 0 && (
              <Alert
                tone="warning"
                title="No email templates yet"
                action={
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/email/templates/new">Create one</Link>
                  </Button>
                }
              >
                Create a template first. The AI assistant can write one for you.
              </Alert>
            )}
            <Field label="Campaign name" htmlFor="name">
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Diwali offer – email" />
            </Field>
            <Field label="Email template" htmlFor="template">
              <Select id="template" value={templateId} onChange={(e) => setTemplateId(e.target.value)} disabled={templates.length === 0}>
                <option value="">Select a template…</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </Field>
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-primary"
                checked={track}
                onChange={(e) => setTrack(e.target.checked)}
              />
              <span className="text-sm">
                <span className="font-medium">Track opens &amp; clicks</span>
                <span className="block text-xs text-muted-foreground">
                  Off is recommended: emails stay clean (no tracking pixel or redirect links), so they land in the inbox far
                  more often. Replies are tracked either way.
                  {track && !status?.tracking_enabled && " Tracking also needs PUBLIC_BASE_URL in backend/.env."}
                </span>
              </span>
            </label>
            <div className="flex items-center gap-3 rounded-lg border bg-muted/30 p-3">
              <Users className="h-4 w-4 text-muted-foreground" />
              <p className="text-sm">
                Audience:{" "}
                <span className="font-medium">
                  {status
                    ? `${formatNumber(status.contacts_with_email)} contact(s) with an email address` +
                      (status.unsubscribed ? ` (${formatNumber(status.unsubscribed)} unsubscribed skipped)` : "")
                    : "…"}
                </span>
              </p>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving} disabled={templates.length === 0}>
              Create draft
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function EmailCampaignsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const createOpen = params.get("new") === "1";
  const setCreateOpen = (o: boolean) => setParams(o ? { new: "1" } : {}, { replace: true });
  const [contactOpen, setContactOpen] = useState(false);
  const [statusKey, setStatusKey] = useState(0);
  const status = useEmailStatus(statusKey);

  const loader = useCallback(() => Promise.all([emailApi.getCampaigns(), emailApi.getTemplates()]), []);
  const { data, loading, error, refreshSilently } = useAsyncData(loader);
  const campaigns = useMemo(() => data?.[0] ?? [], [data]);
  const templates = useMemo(() => data?.[1] ?? [], [data]);
  const templateName = useMemo(() => new Map(templates.map((t) => [t.id, t.name])), [templates]);

  useEffect(() => {
    if (error) toast.error(getErrorMessage(error, "Failed to load email campaigns"));
  }, [error]);

  // Keep the list fresh: sending progress, opens and replies arrive over time.
  useEffect(() => {
    const t = setInterval(refreshSilently, 5000);
    return () => clearInterval(t);
  }, [refreshSilently]);

  const newButton = (
    <Button onClick={() => setCreateOpen(true)}>
      <Plus /> New email campaign
    </Button>
  );
  const headerActions = (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => setContactOpen(true)}>
        <UserPlus /> Add contact
      </Button>
      {newButton}
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Email campaigns" description="Send a template to every contact with an email address and track opens, clicks and replies" actions={headerActions} />

      <EmailSetupAlerts status={status} />

      <Card className="overflow-hidden">
        {loading && campaigns.length === 0 ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : campaigns.length === 0 ? (
          <EmptyState icon={Mail} title="No email campaigns yet" description="Create a campaign to email your contacts." action={newButton} />
        ) : (
          <Table>
            <THead>
              <tr>
                <TH>Campaign</TH>
                <TH>Status</TH>
                <TH className="hidden md:table-cell">Template</TH>
                <TH className="min-w-[160px]">Progress</TH>
                <TH className="hidden text-right lg:table-cell">Opened</TH>
                <TH className="hidden text-right lg:table-cell">Clicked</TH>
                <TH className="hidden text-right lg:table-cell">Replied</TH>
                <TH className="hidden text-right sm:table-cell">Created</TH>
              </tr>
            </THead>
            <TBody>
              {campaigns.map((c) => {
                const s = c.stats;
                return (
                  <TR key={c.id} className="cursor-pointer" onClick={() => navigate(`/email/campaigns/${c.id}`)}>
                    <TD>
                      <p className="max-w-[240px] truncate font-medium">{c.name}</p>
                      {s && s.failed > 0 && <p className="text-xs text-destructive">{formatNumber(s.failed)} failed</p>}
                    </TD>
                    <TD>
                      <CampaignStatusBadge status={c.status} />
                    </TD>
                    <TD className="hidden max-w-[180px] truncate text-muted-foreground md:table-cell">
                      {(c.template_id && templateName.get(c.template_id)) || <span className="italic">Deleted</span>}
                    </TD>
                    <TD>
                      {c.status === "Draft" ? (
                        <span className="text-xs text-muted-foreground">Not sent</span>
                      ) : (
                        <div className="space-y-1">
                          <Meter value={ratio(s?.processed ?? 0, c.total_contacts)} label="Send progress" />
                          <p className="text-xs tabular text-muted-foreground">
                            {formatNumber(s?.processed ?? 0)} / {formatNumber(c.total_contacts)} processed
                          </p>
                        </div>
                      )}
                    </TD>
                    <TD className="hidden text-right tabular lg:table-cell">{s ? formatPercent(s.opened, s.sent) : "—"}</TD>
                    <TD className="hidden text-right tabular lg:table-cell">{s ? formatPercent(s.clicked, s.sent) : "—"}</TD>
                    <TD className="hidden text-right tabular lg:table-cell">{s ? formatNumber(s.replied) : "—"}</TD>
                    <TD className="hidden whitespace-nowrap text-right text-muted-foreground sm:table-cell">{formatDate(c.created_at)}</TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
      </Card>

      <CreateDialog open={createOpen} onOpenChange={setCreateOpen} templates={templates} status={status} />
      <AddContactDialog open={contactOpen} onOpenChange={setContactOpen} onAdded={() => setStatusKey((k) => k + 1)} />
    </div>
  );
}
