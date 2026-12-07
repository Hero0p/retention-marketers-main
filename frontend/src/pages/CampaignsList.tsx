import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Plus, Megaphone, MoreHorizontal, Play, Trash2, ExternalLink, Users, Search } from "lucide-react";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { campaignsApi } from "../api/campaigns";
import { templatesApi } from "../api/templates";
import { contactsApi } from "../api/contacts";
import { useWhatsAppStore } from "../store/whatsappStore";
import PageHeader from "../components/PageHeader";
import { Button } from "../components/ui/button";
import { Input, Select } from "../components/ui/input";
import { Field } from "../components/ui/label";
import { Card } from "../components/ui/card";
import { CampaignStatusBadge } from "../components/ui/badge";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, ConfirmDialog } from "../components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../components/ui/dropdown-menu";
import { Alert, EmptyState, Meter, Skeleton } from "../components/ui/feedback";
import { Table, THead, TBody, TR, TH, TD } from "../components/ui/table";
import { getErrorMessage } from "../lib/errors";
import { formatDate, formatNumber, formatPercent, ratio } from "../lib/format";
import type { Campaign, CampaignStatus, Template } from "../lib/types";
import { useAsyncData } from "../lib/useAsyncData";
import { cn } from "@/lib/utils";

const campaignSchema = z.object({
  campaign_name: z.string().trim().min(2, "Give your campaign a name"),
  template_id: z.string().uuid("Select a template"),
});
type CampaignForm = z.infer<typeof campaignSchema>;

const FILTERS: ("All" | CampaignStatus)[] = ["All", "Draft", "Running", "Completed", "Stopped", "Failed"];

function CreateCampaignDialog({
  open,
  onOpenChange,
  templates,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  templates: Template[];
}) {
  const navigate = useNavigate();
  const wa = useWhatsAppStore((s) => s.status);
  const [audience, setAudience] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<CampaignForm>({
    resolver: zodResolver(campaignSchema),
    defaultValues: { campaign_name: "", template_id: "" },
  });

  useEffect(() => {
    if (!open) return;
    let ignore = false;
    contactsApi.getStats().then(
      (s) => !ignore && setAudience(s.total_contacts),
      () => !ignore && setAudience(null)
    );
    return () => {
      ignore = true;
    };
  }, [open]);

  const close = (o: boolean) => {
    if (!o) {
      reset();
      setError(null);
    }
    onOpenChange(o);
  };

  const onSubmit = async (data: CampaignForm) => {
    try {
      setError(null);
      const created = await campaignsApi.createCampaign(data);
      toast.success("Campaign created as draft");
      close(false);
      navigate(`/campaigns/${created.id}`);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to create campaign"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader title="New campaign" description="Campaigns are created as drafts. You'll review everything before sending." />
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            {error && <Alert tone="danger">{error}</Alert>}
            {templates.length === 0 && (
              <Alert tone="warning" title="No templates yet" action={<Button size="sm" variant="outline" asChild><Link to="/templates">Add template</Link></Button>}>
                You need at least one approved template to create a campaign.
              </Alert>
            )}
            {wa && !wa.connected && (
              <Alert tone="warning" title="WhatsApp is not connected" action={<Button size="sm" variant="outline" asChild><Link to="/settings">Connect</Link></Button>}>
                You can create the draft now, but it can't be sent until WhatsApp is connected.
              </Alert>
            )}
            {wa?.connected && wa.verified === false && (
              <Alert tone="danger" title="Meta is rejecting your WhatsApp credentials" action={<Button size="sm" variant="outline" asChild><Link to="/settings">Fix</Link></Button>}>
                Messages will fail until the credentials are fixed.
              </Alert>
            )}
            <Field label="Campaign name" htmlFor="campaign_name" error={errors.campaign_name?.message}>
              <Input id="campaign_name" placeholder="Diwali offer – loyal customers" aria-invalid={!!errors.campaign_name} {...register("campaign_name")} />
            </Field>
            <Field label="Message template" htmlFor="template_id" error={errors.template_id?.message}>
              <Select id="template_id" aria-invalid={!!errors.template_id} {...register("template_id")} disabled={templates.length === 0}>
                <option value="">Select a template…</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.template_name} · {t.meta_template_name} ({t.language_code})
                  </option>
                ))}
              </Select>
            </Field>
            <div className="flex items-center gap-3 rounded-lg border bg-muted/30 p-3">
              <Users className="h-4 w-4 text-muted-foreground" />
              <p className="text-sm">
                Audience: <span className="font-medium">{audience === null ? "…" : `All contacts (${formatNumber(audience)})`}</span>
              </p>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting} disabled={templates.length === 0}>
              Create draft
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function CampaignsList() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [query, setQuery] = useState("");
  const [toDelete, setToDelete] = useState<Campaign | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toStart, setToStart] = useState<Campaign | null>(null);
  const [starting, setStarting] = useState(false);
  const createOpen = params.get("new") === "1";
  const setCreateOpen = (o: boolean) => setParams(o ? { new: "1" } : {}, { replace: true });

  const loader = useCallback(() => Promise.all([campaignsApi.getCampaigns(), templatesApi.getTemplates()]), []);
  const { data, loading: isLoading, error, reload: fetchData, refreshSilently } = useAsyncData(loader);
  const campaigns = useMemo<Campaign[]>(() => data?.[0] ?? [], [data]);
  const templates = useMemo<Template[]>(() => data?.[1] ?? [], [data]);

  useEffect(() => {
    if (error) toast.error(getErrorMessage(error, "Failed to load campaigns"));
  }, [error]);

  // Keep running campaigns fresh.
  const anyRunning = campaigns.some((c) => c.status === "Running");
  useEffect(() => {
    if (!anyRunning) return;
    const t = setInterval(refreshSilently, 4000);
    return () => clearInterval(t);
  }, [anyRunning, refreshSilently]);

  const templateName = useMemo(() => new Map(templates.map((t) => [t.id, t.template_name])), [templates]);
  const counts = useMemo(() => {
    const m: Record<string, number> = { All: campaigns.length };
    campaigns.forEach((c) => (m[c.status] = (m[c.status] ?? 0) + 1));
    return m;
  }, [campaigns]);
  const visible = campaigns.filter(
    (c) => (filter === "All" || c.status === filter) && c.campaign_name.toLowerCase().includes(query.trim().toLowerCase())
  );

  const confirmStart = async () => {
    if (!toStart) return;
    try {
      setStarting(true);
      const res = await campaignsApi.startCampaign(toStart.id);
      toast.success(res.message);
      setToStart(null);
      fetchData();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to start campaign"));
    } finally {
      setStarting(false);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      setDeleting(true);
      await campaignsApi.deleteCampaign(toDelete.id);
      toast.success("Campaign deleted");
      setToDelete(null);
      fetchData();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to delete campaign"));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campaigns"
        description="Broadcast approved templates to your contacts and track results"
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus /> New campaign
          </Button>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b p-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="-mb-px flex gap-1 overflow-x-auto" role="tablist">
            {FILTERS.map((f) => (
              <button
                key={f}
                role="tab"
                aria-selected={filter === f}
                onClick={() => setFilter(f)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  filter === f ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {f}
                <span className="rounded bg-muted px-1.5 text-[11px] tabular text-muted-foreground">{counts[f] ?? 0}</span>
              </button>
            ))}
          </div>
          <div className="relative w-full lg:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search campaigns" className="pl-9" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search campaigns" />
          </div>
        </div>

        {isLoading && campaigns.length === 0 ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : campaigns.length === 0 ? (
          <EmptyState
            icon={Megaphone}
            title="No campaigns yet"
            description="Create your first campaign to broadcast a WhatsApp template to your contacts."
            action={
              <Button onClick={() => setCreateOpen(true)}>
                <Plus /> New campaign
              </Button>
            }
          />
        ) : visible.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">No campaigns match this filter.</p>
        ) : (
          <Table>
            <THead>
              <tr>
                <TH>Campaign</TH>
                <TH>Status</TH>
                <TH className="hidden md:table-cell">Template</TH>
                <TH className="min-w-[180px]">Progress</TH>
                <TH className="hidden text-right lg:table-cell">Delivered</TH>
                <TH className="hidden text-right lg:table-cell">Read</TH>
                <TH className="hidden text-right sm:table-cell">Created</TH>
                <TH className="w-12">
                  <span className="sr-only">Actions</span>
                </TH>
              </tr>
            </THead>
            <TBody>
              {visible.map((c) => {
                const s = c.stats;
                const processed = s?.processed ?? 0;
                return (
                  <TR key={c.id} className="cursor-pointer" onClick={() => navigate(`/campaigns/${c.id}`)}>
                    <TD>
                      <p className="max-w-[240px] truncate font-medium">{c.campaign_name}</p>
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
                          <Meter value={ratio(processed, c.total_contacts)} label="Send progress" />
                          <p className="text-xs tabular text-muted-foreground">
                            {formatNumber(processed)} / {formatNumber(c.total_contacts)} processed
                          </p>
                        </div>
                      )}
                    </TD>
                    <TD className="hidden text-right tabular lg:table-cell">{s ? formatPercent(s.delivered, s.sent) : "—"}</TD>
                    <TD className="hidden text-right tabular lg:table-cell">{s ? formatPercent(s.read, s.sent) : "—"}</TD>
                    <TD className="hidden whitespace-nowrap text-right text-muted-foreground sm:table-cell">{formatDate(c.created_at)}</TD>
                    <TD onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label="Campaign actions">
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent>
                          <DropdownMenuItem onSelect={() => navigate(`/campaigns/${c.id}`)}>
                            <ExternalLink /> Open
                          </DropdownMenuItem>
                          {c.status === "Draft" && (
                            <DropdownMenuItem onSelect={() => setToStart(c)}>
                              <Play /> Start sending
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem destructive disabled={c.status === "Running"} onSelect={() => setToDelete(c)}>
                            <Trash2 /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
      </Card>

      <CreateCampaignDialog open={createOpen} onOpenChange={setCreateOpen} templates={templates} />
      <ConfirmDialog
        open={!!toStart}
        onOpenChange={(o) => !o && setToStart(null)}
        title="Start sending?"
        description={`“${toStart?.campaign_name}” will be sent to all of your contacts via WhatsApp. This can't be undone.`}
        confirmLabel="Start campaign"
        loading={starting}
        onConfirm={confirmStart}
      />
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete campaign?"
        description={`“${toDelete?.campaign_name}” and all of its message and reply history will be permanently removed.`}
        confirmLabel="Delete campaign"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
