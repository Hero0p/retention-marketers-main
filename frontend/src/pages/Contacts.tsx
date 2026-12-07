import { useCallback, useEffect, useRef, useState } from "react";
import { UploadCloud, Trash2, Search, Users, FileSpreadsheet, Download, X } from "lucide-react";
import { toast } from "sonner";
import { contactsApi } from "../api/contacts";
import PageHeader from "../components/PageHeader";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Card } from "../components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, ConfirmDialog } from "../components/ui/dialog";
import { Alert, Avatar, EmptyState, Skeleton } from "../components/ui/feedback";
import { Table, THead, TBody, TR, TH, TD, Pagination } from "../components/ui/table";
import { getErrorMessage } from "../lib/errors";
import { formatDate, formatNumber } from "../lib/format";
import type { Contact, ContactUploadResult } from "../lib/types";
import { useAsyncData } from "../lib/useAsyncData";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 25;
const SAMPLE_CSV = "name,phone_number,email\nJane Doe,+14155550123,jane@example.com\nRavi Kumar,+919876543210,\n";

function downloadSample() {
  const url = URL.createObjectURL(new Blob([SAMPLE_CSV], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "contacts_sample.csv";
  a.click();
  URL.revokeObjectURL(url);
}

function UploadDialog({ open, onOpenChange, onUploaded }: { open: boolean; onOpenChange: (o: boolean) => void; onUploaded: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<ContactUploadResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const close = (o: boolean) => {
    if (!o) {
      setFile(null);
      setResult(null);
      setError(null);
    }
    onOpenChange(o);
  };

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!f.name.toLowerCase().endsWith(".csv")) {
      setError("Please choose a .csv file");
      return;
    }
    setError(null);
    setResult(null);
    setFile(f);
  };

  const upload = async () => {
    if (!file) return;
    try {
      setUploading(true);
      setError(null);
      const res = await contactsApi.uploadCsv(file);
      setResult(res);
      setFile(null);
      onUploaded();
      toast.success(`${formatNumber(res.inserted)} contact${res.inserted === 1 ? "" : "s"} imported`);
    } catch (err) {
      setError(getErrorMessage(err, "Upload failed"));
    } finally {
      setUploading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader title="Import contacts" description="Upload a CSV file. Duplicate phone numbers are skipped automatically." />
        <DialogBody className="space-y-4">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              pick(e.dataTransfer.files?.[0]);
            }}
            className={cn(
              "flex w-full flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              dragging ? "border-primary bg-primary/5" : "hover:border-primary/50 hover:bg-muted/40"
            )}
          >
            <UploadCloud className="mb-2 h-7 w-7 text-muted-foreground" />
            <p className="text-sm font-medium">Drop your CSV here or click to browse</p>
            <p className="mt-1 text-xs text-muted-foreground">Columns: name, phone_number, email</p>
          </button>
          <input ref={inputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />

          {file && (
            <div className="flex items-center gap-3 rounded-lg border bg-muted/30 p-3">
              <FileSpreadsheet className="h-5 w-5 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{file.name}</p>
                <p className="text-xs text-muted-foreground">{(file.size / 1024).toFixed(1)} KB</p>
              </div>
              <Button variant="ghost" size="icon-sm" onClick={() => setFile(null)} aria-label="Remove file">
                <X />
              </Button>
            </div>
          )}

          {error && <Alert tone="danger">{error}</Alert>}
          {result && (
            <Alert tone="success" title="Import complete">
              {formatNumber(result.inserted)} added · {formatNumber(result.duplicates)} duplicates skipped · {formatNumber(result.invalid)} invalid
              numbers · {formatNumber(result.total_rows)} rows read
            </Alert>
          )}

          <div className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
            <p className="mb-1 font-medium text-foreground">Phone number format</p>
            Include the country code, e.g. <code className="rounded bg-muted px-1">+14155550123</code> or{" "}
            <code className="rounded bg-muted px-1">919876543210</code>. Spaces and dashes are removed automatically.
          </div>
        </DialogBody>
        <DialogFooter className="sm:justify-between">
          <Button variant="ghost" onClick={downloadSample}>
            <Download /> Sample CSV
          </Button>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button variant="outline" onClick={() => close(false)}>
              {result ? "Done" : "Cancel"}
            </Button>
            <Button onClick={upload} disabled={!file} loading={uploading}>
              Import
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function Contacts() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Contact | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const loader = useCallback(
    () => Promise.all([contactsApi.getContacts(page, PAGE_SIZE, debounced), contactsApi.getStats()]),
    [page, debounced]
  );
  const { data, loading: isLoading, error, reload: fetchContacts } = useAsyncData(loader);
  const contacts: Contact[] = data?.[0].contacts ?? [];
  const total = data?.[0].total ?? 0;
  const allTotal = data ? data[1].total_contacts : null;

  useEffect(() => {
    if (error) toast.error(getErrorMessage(error, "Failed to load contacts"));
  }, [error]);

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      setDeleting(true);
      await contactsApi.deleteContact(toDelete.id);
      toast.success("Contact deleted");
      setToDelete(null);
      if (contacts.length === 1 && page > 1) setPage(page - 1);
      else fetchContacts();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to delete contact"));
    } finally {
      setDeleting(false);
    }
  };

  const isEmptyAccount = !isLoading && allTotal === 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contacts"
        description={allTotal !== null ? `${formatNumber(allTotal)} contacts in your audience` : "Your customer audience"}
        actions={
          <Button onClick={() => setUploadOpen(true)}>
            <UploadCloud /> Import CSV
          </Button>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search name, phone or email"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search contacts"
            />
          </div>
          {debounced && !isLoading && (
            <p className="text-xs text-muted-foreground">
              {formatNumber(total)} result{total === 1 ? "" : "s"} for “{debounced}”
            </p>
          )}
        </div>

        {isEmptyAccount ? (
          <EmptyState
            icon={Users}
            title="No contacts yet"
            description="Import a CSV with your customers' names and WhatsApp numbers to start sending campaigns."
            action={
              <Button onClick={() => setUploadOpen(true)}>
                <UploadCloud /> Import CSV
              </Button>
            }
          />
        ) : (
          <>
            <Table>
              <THead>
                <tr>
                  <TH>Name</TH>
                  <TH>Phone number</TH>
                  <TH className="hidden md:table-cell">Email</TH>
                  <TH className="hidden sm:table-cell">Added</TH>
                  <TH className="w-12">
                    <span className="sr-only">Actions</span>
                  </TH>
                </tr>
              </THead>
              <TBody>
                {isLoading && contacts.length === 0 ? (
                  Array.from({ length: 6 }).map((_, i) => (
                    <TR key={i}>
                      <TD colSpan={5}>
                        <Skeleton className="h-6 w-full" />
                      </TD>
                    </TR>
                  ))
                ) : contacts.length === 0 ? (
                  <TR>
                    <TD colSpan={5} className="py-12 text-center text-sm text-muted-foreground">
                      No contacts match your search.
                    </TD>
                  </TR>
                ) : (
                  contacts.map((c) => (
                    <TR key={c.id} className={cn(isLoading && "opacity-60")}>
                      <TD>
                        <div className="flex items-center gap-3">
                          <Avatar name={c.name || c.phone_number} />
                          <span className="font-medium">{c.name || <span className="text-muted-foreground">Unnamed</span>}</span>
                        </div>
                      </TD>
                      <TD className="font-mono text-[13px] tabular">{c.phone_number}</TD>
                      <TD className="hidden text-muted-foreground md:table-cell">{c.email || "—"}</TD>
                      <TD className="hidden text-muted-foreground sm:table-cell">{formatDate(c.uploaded_at)}</TD>
                      <TD>
                        <Button variant="ghost-destructive" size="icon-sm" onClick={() => setToDelete(c)} aria-label={`Delete ${c.name || c.phone_number}`}>
                          <Trash2 />
                        </Button>
                      </TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
            {total > 0 && <Pagination page={page} limit={PAGE_SIZE} total={total} onPageChange={setPage} />}
          </>
        )}
      </Card>

      <UploadDialog open={uploadOpen} onOpenChange={setUploadOpen} onUploaded={fetchContacts} />
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete contact?"
        description={`${toDelete?.name || toDelete?.phone_number} will be removed, along with their message history and replies.`}
        confirmLabel="Delete contact"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
