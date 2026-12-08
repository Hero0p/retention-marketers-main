import { useState, type ChangeEvent } from "react";
import { toast } from "sonner";
import { Button } from "../../components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from "../../components/ui/dialog";
import { Alert } from "../../components/ui/feedback";
import { Input } from "../../components/ui/input";
import { Field } from "../../components/ui/label";
import { getErrorMessage } from "../../lib/errors";
import { emailApi } from "./api";

const EMPTY = { name: "", email: "", phone_number: "" };

/**
 * Add one contact without a CSV (e.g. a guest during a demo). Contacts are shared
 * with WhatsApp; an existing contact with the same phone number is updated.
 */
export default function AddContactDialog({
  open,
  onOpenChange,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdded?: () => void;
}) {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const close = (o: boolean) => {
    if (!o) {
      setForm(EMPTY);
      setError(null);
    }
    onOpenChange(o);
  };

  const submit = async () => {
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) return setError("Enter a valid email address");
    if (form.phone_number.replace(/\D/g, "").length < 8) return setError("Enter the phone number with country code");
    try {
      setSaving(true);
      setError(null);
      const c = await emailApi.addContact({
        name: form.name.trim() || undefined,
        email: form.email.trim(),
        phone_number: form.phone_number.trim(),
      });
      toast.success(c.created ? `${c.name || c.email} added to contacts` : `${c.name || c.email} updated (same phone number)`);
      onAdded?.();
      close(false);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to add contact"));
    } finally {
      setSaving(false);
    }
  };

  const set = (key: keyof typeof EMPTY) => (e: ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader title="Add a contact" description="They'll receive the email campaigns you start from now on." />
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
            <Field label="Name" htmlFor="contact-name">
              <Input id="contact-name" value={form.name} onChange={set("name")} placeholder="Priya Sharma" autoFocus />
            </Field>
            <Field label="Email" htmlFor="contact-email">
              <Input id="contact-email" type="email" value={form.email} onChange={set("email")} placeholder="priya@gmail.com" />
            </Field>
            <Field
              label="Phone number"
              htmlFor="contact-phone"
              hint="With country code. Contacts are shared with WhatsApp; an existing number gets its name and email updated."
            >
              <Input id="contact-phone" type="tel" value={form.phone_number} onChange={set("phone_number")} placeholder="+91 98765 43210" />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Add contact
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
