import { useEffect, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import { CheckCircle2, AlertCircle, ShieldCheck, Copy, RefreshCw, Unplug, ExternalLink, Server } from "lucide-react";
import { whatsappApi } from "../api/whatsapp";
import { API_URL } from "../api/axios";
import { useWhatsAppStore } from "../store/whatsappStore";
import { useAuthStore } from "../store/authStore";
import PageHeader from "../components/PageHeader";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Field } from "../components/ui/label";
import { Card, CardContent, CardFooter, CardHeading } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Alert, Skeleton } from "../components/ui/feedback";
import { ConfirmDialog } from "../components/ui/dialog";
import { getErrorMessage } from "../lib/errors";

const connectSchema = z.object({
  phone_number_id: z.string().trim().regex(/^\d{6,}$/, "The Phone Number ID is a long number from WhatsApp Manager → API Setup"),
  access_token: z.string().trim().min(20, "Paste a valid access token"),
});
type ConnectForm = z.infer<typeof connectSchema>;

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm font-medium sm:text-right">{children}</dd>
    </div>
  );
}

function CopyField({ value }: { value: string }) {
  return (
    <div className="flex items-center gap-2">
      <code className="min-w-0 flex-1 truncate rounded-md border bg-muted/50 px-3 py-2 font-mono text-xs">{value}</code>
      <Button
        variant="outline"
        size="icon"
        onClick={() => navigator.clipboard.writeText(value).then(() => toast.success("Copied"))}
        aria-label="Copy"
      >
        <Copy />
      </Button>
    </div>
  );
}

export default function WhatsAppSettings() {
  const { status, loading, refresh } = useWhatsAppStore();
  const user = useAuthStore((s) => s.user);
  const [checked, setChecked] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<ConnectForm>({
    resolver: zodResolver(connectSchema),
    defaultValues: { phone_number_id: "", access_token: "" },
  });

  useEffect(() => {
    refresh(true).finally(() => setChecked(true));
  }, [refresh]);

  const onSubmit = async (data: ConnectForm) => {
    try {
      setError(null);
      await whatsappApi.connect(data);
      toast.success("WhatsApp connected");
      reset();
      refresh(true);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to connect WhatsApp"));
    }
  };

  const disconnect = async () => {
    try {
      setDisconnecting(true);
      await whatsappApi.disconnect();
      toast.success("Workspace credentials removed");
      setDisconnectOpen(false);
      refresh(true);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDisconnecting(false);
    }
  };

  const webhookUrl = `${API_URL.replace(/\/$/, "")}/webhooks/whatsapp`;
  const verifying = loading || !checked;

  let statusBlock: ReactNode;
  if (verifying && !status?.verified) {
    statusBlock = (
      <div className="space-y-3">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  } else if (!status?.connected) {
    statusBlock = (
      <Alert tone="warning" title="Not connected">
        Add your WhatsApp Cloud API credentials below to start sending campaigns.
      </Alert>
    );
  } else {
    statusBlock = (
      <div className="space-y-4">
        {status.verified ? (
          <Alert tone="success" title="Connected and verified">
            Meta accepted these credentials{status.verified_name ? ` for ${status.verified_name}` : ""}.
          </Alert>
        ) : (
          <Alert tone="danger" title="Credentials are configured but Meta rejected them">
            <span className="font-mono text-xs">{status.error}</span>
            <p className="mt-1">
              Usually this means the Phone Number ID is wrong, or the access token's system user has not been assigned the WhatsApp
              Business Account in Business Settings.
            </p>
          </Alert>
        )}
        <dl className="divide-y rounded-lg border px-4">
          <Row label="Credential source">
            {status.source === "company" ? (
              <Badge tone="primary">
                <ShieldCheck /> This workspace
              </Badge>
            ) : (
              <Badge tone="outline">
                <Server /> Server default (.env)
              </Badge>
            )}
          </Row>
          <Row label="Phone Number ID">
            <span className="font-mono">{status.phone_number_id}</span>
          </Row>
          <Row label="Business phone">{status.display_phone_number ?? "—"}</Row>
          <Row label="Verified name">{status.verified_name ?? "—"}</Row>
        </dl>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Manage your WhatsApp Business connection and workspace" />

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card>
            <CardHeading
              title="WhatsApp connection"
              description="Campaigns are sent through the Meta WhatsApp Cloud API"
              actions={
                <Button variant="outline" size="sm" onClick={() => refresh(true)} loading={loading}>
                  {!loading && <RefreshCw />} Re-check
                </Button>
              }
            />
            <CardContent>{statusBlock}</CardContent>
            {status?.source === "company" && (
              <CardFooter className="justify-end">
                <Button variant="ghost-destructive" size="sm" onClick={() => setDisconnectOpen(true)}>
                  <Unplug /> Remove workspace credentials
                </Button>
              </CardFooter>
            )}
          </Card>

          <Card>
            <CardHeading
              title={status?.source === "company" ? "Update credentials" : "Connect your WhatsApp Business account"}
              description="Credentials are verified with Meta before they are saved."
            />
            <form onSubmit={handleSubmit(onSubmit)} noValidate>
              <CardContent className="space-y-4">
                {error && <Alert tone="danger">{error}</Alert>}
                <Field label="Phone Number ID" htmlFor="phone_number_id" error={errors.phone_number_id?.message}>
                  <Input id="phone_number_id" inputMode="numeric" placeholder="e.g. 106540352242922" className="font-mono" aria-invalid={!!errors.phone_number_id} {...register("phone_number_id")} />
                </Field>
                <Field
                  label="Access token"
                  htmlFor="access_token"
                  error={errors.access_token?.message}
                  hint="Use a permanent System User token with whatsapp_business_messaging permission."
                >
                  <Input id="access_token" type="password" autoComplete="off" placeholder="EAAG…" className="font-mono" aria-invalid={!!errors.access_token} {...register("access_token")} />
                </Field>
              </CardContent>
              <CardFooter className="justify-between gap-3">
                <a
                  href="https://developers.facebook.com/docs/whatsapp/cloud-api/get-started"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                >
                  Where do I find these? <ExternalLink className="h-3 w-3" />
                </a>
                <Button type="submit" loading={isSubmitting}>
                  Verify &amp; save
                </Button>
              </CardFooter>
            </form>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeading title="Webhook" description="Required for delivery/read receipts and replies" />
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <p className="text-xs font-medium">Callback URL</p>
                <CopyField value={webhookUrl} />
              </div>
              <p className="text-xs text-muted-foreground">
                In the Meta App dashboard go to <span className="font-medium text-foreground">WhatsApp → Configuration</span>, set this
                callback URL with the verify token from the backend's <code className="rounded bg-muted px-1">WHATSAPP_VERIFY_TOKEN</code>, then
                subscribe to the <code className="rounded bg-muted px-1">messages</code> field.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeading title="Workspace" />
            <CardContent>
              <dl className="divide-y">
                <Row label="Company">{user?.company_name ?? "—"}</Row>
                <Row label="Email">{user?.email ?? "—"}</Row>
                <Row label="Plan">
                  <Badge tone="outline" className="capitalize">
                    {user?.plan ?? "free"}
                  </Badge>
                </Row>
              </dl>
            </CardContent>
          </Card>

          {status?.connected && !status.verified && checked && !loading && (
            <Card className="border-destructive/30">
              <CardContent className="flex gap-3 p-4">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                <p className="text-xs text-muted-foreground">
                  Campaigns will fail until Meta accepts the credentials. Fix them above, then use <span className="font-medium">Re-check</span>.
                </p>
              </CardContent>
            </Card>
          )}
          {status?.verified && (
            <Card className="border-success/30">
              <CardContent className="flex gap-3 p-4">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                <p className="text-xs text-muted-foreground">You're ready to send campaigns.</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={disconnectOpen}
        onOpenChange={setDisconnectOpen}
        title="Remove workspace credentials?"
        description="Campaigns will fall back to the server's default credentials, if configured."
        confirmLabel="Remove"
        destructive
        loading={disconnecting}
        onConfirm={disconnect}
      />
    </div>
  );
}
