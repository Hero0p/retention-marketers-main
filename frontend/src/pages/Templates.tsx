import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, FileText, Image as ImageIcon, Languages } from "lucide-react";
import { toast } from "sonner";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { templatesApi } from "../api/templates";
import PageHeader from "../components/PageHeader";
import WhatsAppPreview from "../components/WhatsAppPreview";
import { Button } from "../components/ui/button";
import { Input, Select, Textarea } from "../components/ui/input";
import { Field } from "../components/ui/label";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, ConfirmDialog } from "../components/ui/dialog";
import { Alert, EmptyState, Skeleton } from "../components/ui/feedback";
import { getErrorMessage } from "../lib/errors";
import { formatDate } from "../lib/format";
import type { Template } from "../lib/types";
import { useAsyncData } from "../lib/useAsyncData";

const LANGUAGES = [
  ["en_US", "English (US)"],
  ["en", "English"],
  ["en_GB", "English (UK)"],
  ["hi", "Hindi"],
  ["es", "Spanish"],
  ["pt_BR", "Portuguese (BR)"],
  ["fr", "French"],
  ["de", "German"],
  ["ar", "Arabic"],
  ["id", "Indonesian"],
] as const;

const templateSchema = z.object({
  template_name: z.string().trim().min(2, "Give the template a name"),
  meta_template_name: z
    .string()
    .trim()
    .min(1, "Required")
    .regex(/^[a-z0-9_]+$/, "Use lowercase letters, numbers and underscores – exactly as in WhatsApp Manager"),
  message_body: z.string().trim().min(1, "Paste the template body"),
  language_code: z.string().min(2),
  header_image_url: z.union([z.literal(""), z.string().trim().url("Enter a valid https:// URL")]),
});

type TemplateForm = z.infer<typeof templateSchema>;

function CreateTemplateDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, reset, control, formState: { errors, isSubmitting } } = useForm<TemplateForm>({
    resolver: zodResolver(templateSchema),
    defaultValues: { template_name: "", meta_template_name: "", message_body: "", language_code: "en_US", header_image_url: "" },
  });

  const close = (o: boolean) => {
    if (!o) {
      reset();
      setError(null);
    }
    onOpenChange(o);
  };

  const body = useWatch({ control, name: "message_body" });
  const header = useWatch({ control, name: "header_image_url" });

  const onSubmit = async (data: TemplateForm) => {
    try {
      setError(null);
      await templatesApi.createTemplate({ ...data, header_image_url: data.header_image_url || null });
      toast.success("Template saved");
      close(false);
      onCreated();
    } catch (err) {
      setError(getErrorMessage(err, "Failed to save template"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent size="xl">
        <DialogHeader
          title="Add message template"
          description="Register a template that's already approved in WhatsApp Manager. The name and language must match exactly."
        />
        <form onSubmit={handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col" noValidate>
          <DialogBody className="grid gap-6 md:grid-cols-[1fr_300px]">
            <div className="space-y-4">
              {error && <Alert tone="danger">{error}</Alert>}
              <Field label="Display name" htmlFor="template_name" error={errors.template_name?.message} hint="Only visible inside this dashboard.">
                <Input id="template_name" placeholder="Summer sale announcement" aria-invalid={!!errors.template_name} {...register("template_name")} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Meta template name" htmlFor="meta_template_name" error={errors.meta_template_name?.message}>
                  <Input id="meta_template_name" placeholder="summer_sale_2026" className="font-mono" aria-invalid={!!errors.meta_template_name} {...register("meta_template_name")} />
                </Field>
                <Field label="Language" htmlFor="language_code">
                  <Select id="language_code" {...register("language_code")}>
                    {LANGUAGES.map(([code, label]) => (
                      <option key={code} value={code}>
                        {label} ({code})
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Field
                label="Header image URL (optional)"
                htmlFor="header_image_url"
                error={errors.header_image_url?.message}
                hint="Only for templates with an image header. Must be a public https URL."
              >
                <Input id="header_image_url" placeholder="https://example.com/banner.jpg" aria-invalid={!!errors.header_image_url} {...register("header_image_url")} />
              </Field>
              <Field
                label="Message body"
                htmlFor="message_body"
                error={errors.message_body?.message}
                hint={
                  <>
                    Copy the body from WhatsApp Manager. <code className="rounded bg-muted px-1">{"{{1}}"}</code> is filled with each contact's name.
                  </>
                }
              >
                <Textarea id="message_body" rows={6} placeholder={"Hi {{1}}, our summer sale starts today…"} aria-invalid={!!errors.message_body} {...register("message_body")} />
              </Field>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Preview</p>
              <WhatsAppPreview body={body} headerImageUrl={header && /^https?:\/\//.test(header) ? header : null} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              Save template
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Templates() {
  const [createOpen, setCreateOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Template | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loader = useCallback(() => templatesApi.getTemplates(), []);
  const { data, loading: isLoading, error, reload: fetchTemplates } = useAsyncData(loader);
  const templates: Template[] = data ?? [];

  useEffect(() => {
    if (error) toast.error(getErrorMessage(error, "Failed to load templates"));
  }, [error]);

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      setDeleting(true);
      await templatesApi.deleteTemplate(toDelete.id);
      toast.success("Template deleted");
      setToDelete(null);
      fetchTemplates();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to delete template"));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Templates"
        description="Approved WhatsApp message templates available for campaigns"
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus /> Add template
          </Button>
        }
      />

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-72 w-full rounded-xl" />
          ))}
        </div>
      ) : templates.length === 0 ? (
        <Card>
          <EmptyState
            icon={FileText}
            title="No templates yet"
            description="WhatsApp only allows business-initiated messages using pre-approved templates. Add one you've created in WhatsApp Manager – or start with Meta's default hello_world (en_US)."
            action={
              <Button onClick={() => setCreateOpen(true)}>
                <Plus /> Add template
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {templates.map((t) => (
            <Card key={t.id} className="flex flex-col overflow-hidden">
              <div className="flex items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold">{t.template_name}</h3>
                  <p className="truncate font-mono text-xs text-muted-foreground">{t.meta_template_name}</p>
                </div>
                <Button variant="ghost-destructive" size="icon-sm" onClick={() => setToDelete(t)} aria-label={`Delete ${t.template_name}`}>
                  <Trash2 />
                </Button>
              </div>
              <div className="flex-1 px-4">
                <WhatsAppPreview body={t.message_body} headerImageUrl={t.header_image_url} compact />
              </div>
              <div className="mt-4 flex items-center gap-2 border-t px-4 py-3 text-xs text-muted-foreground">
                <Badge tone="outline">
                  <Languages /> {t.language_code}
                </Badge>
                {t.header_image_url && (
                  <Badge tone="outline">
                    <ImageIcon /> Image header
                  </Badge>
                )}
                <span className="ml-auto">{formatDate(t.created_at)}</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      <CreateTemplateDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={fetchTemplates} />
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete template?"
        description={`“${toDelete?.template_name}” will be removed. Existing campaigns keep their history but can no longer be started.`}
        confirmLabel="Delete template"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
