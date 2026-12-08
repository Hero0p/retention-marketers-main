import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Mail, Pencil, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "../../components/PageHeader";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { ConfirmDialog } from "../../components/ui/dialog";
import { EmptyState, Skeleton } from "../../components/ui/feedback";
import { getErrorMessage } from "../../lib/errors";
import { formatDate } from "../../lib/format";
import { useAsyncData } from "../../lib/useAsyncData";
import { useAuthStore } from "../../store/authStore";
import { emailApi } from "./api";
import { EmailPreview } from "./components";
import { fillSample } from "./lib";
import type { EmailTemplate } from "./types";

export default function EmailTemplatesPage() {
  const navigate = useNavigate();
  const companyName = useAuthStore((s) => s.user?.company_name) || "Your company";
  const [toDelete, setToDelete] = useState<EmailTemplate | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loader = useCallback(() => emailApi.getTemplates(), []);
  const { data, loading, error, reload } = useAsyncData(loader);
  const templates = data ?? [];

  useEffect(() => {
    if (error) toast.error(getErrorMessage(error, "Failed to load email templates"));
  }, [error]);

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      setDeleting(true);
      await emailApi.deleteTemplate(toDelete.id);
      toast.success("Template deleted");
      setToDelete(null);
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to delete template"));
    } finally {
      setDeleting(false);
    }
  };

  const createButton = (
    <Button asChild>
      <Link to="/email/templates/new">
        <Sparkles /> Create with AI
      </Link>
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Email templates" description="Write emails yourself or describe them to the AI assistant" actions={createButton} />

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-80 w-full rounded-xl" />
          ))}
        </div>
      ) : templates.length === 0 ? (
        <Card>
          <EmptyState
            icon={Mail}
            title="No email templates yet"
            description="Describe your email in a sentence, e.g. “Diwali sale, 20% off for loyal customers”, and the AI assistant will write the subject and the whole email."
            action={createButton}
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {templates.map((t) => (
            <Card key={t.id} className="flex flex-col overflow-hidden">
              <div className="flex items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold">{t.name}</h3>
                  <p className="truncate text-xs text-muted-foreground">{fillSample(t.subject, companyName)}</p>
                </div>
                <div className="flex shrink-0">
                  <Button variant="ghost" size="icon-sm" onClick={() => navigate(`/email/templates/${t.id}`)} aria-label={`Edit ${t.name}`}>
                    <Pencil />
                  </Button>
                  <Button variant="ghost-destructive" size="icon-sm" onClick={() => setToDelete(t)} aria-label={`Delete ${t.name}`}>
                    <Trash2 />
                  </Button>
                </div>
              </div>
              <button type="button" className="relative mx-4 block text-left" onClick={() => navigate(`/email/templates/${t.id}`)}>
                {/* Scaled-down, non-interactive preview */}
                <div className="pointer-events-none h-56 overflow-hidden rounded-lg">
                  <div className="origin-top-left scale-50" style={{ width: "200%" }}>
                    <EmailPreview subject={t.subject} bodyHtml={t.body_html} companyName={companyName} height={440} />
                  </div>
                </div>
              </button>
              <div className="mt-4 flex items-center border-t px-4 py-3 text-xs text-muted-foreground">
                Updated {formatDate(t.updated_at ?? t.created_at)}
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete template?"
        description={`“${toDelete?.name}” will be removed. Campaigns that used it keep their history but can't be started.`}
        confirmLabel="Delete template"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
