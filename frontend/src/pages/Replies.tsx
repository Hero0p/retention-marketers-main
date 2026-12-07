import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { MessagesSquare, Search, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { repliesApi } from "../api/replies";
import PageHeader from "../components/PageHeader";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Card } from "../components/ui/card";
import { Avatar, EmptyState, Skeleton } from "../components/ui/feedback";
import { Table, THead, TBody, TR, TH, TD } from "../components/ui/table";
import { getErrorMessage } from "../lib/errors";
import { formatDateTime, formatNumber, formatRelative } from "../lib/format";
import type { RecentReply } from "../lib/types";
import { useAsyncData } from "../lib/useAsyncData";

export default function Replies() {
  const [query, setQuery] = useState("");
  const loader = useCallback(() => repliesApi.getReplies(), []);
  const { data, loading: isLoading, error, reload: load } = useAsyncData(loader);
  const replies: RecentReply[] = useMemo(() => data ?? [], [data]);

  useEffect(() => {
    if (error) toast.error(getErrorMessage(error, "Failed to load replies"));
  }, [error]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return replies;
    return replies.filter((r) =>
      [r.contact_name, r.contact_phone, r.message, r.campaign_name].some((v) => v?.toLowerCase().includes(q))
    );
  }, [replies, query]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Replies"
        description="Messages customers sent back in response to your campaigns"
        actions={
          <Button variant="outline" onClick={load} disabled={isLoading}>
            <RefreshCw className={isLoading ? "animate-spin" : undefined} /> Refresh
          </Button>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search replies"
              className="pl-9"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search replies"
            />
          </div>
          {!isLoading && <p className="text-xs text-muted-foreground">{formatNumber(visible.length)} replies</p>}
        </div>

        {isLoading && replies.length === 0 ? (
          <div className="space-y-2 p-4 pt-0">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : replies.length === 0 ? (
          <EmptyState
            icon={MessagesSquare}
            title="No replies yet"
            description="When customers respond to a campaign, their messages appear here. Make sure your Meta webhook points at this backend (see Settings)."
          />
        ) : visible.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">No replies match your search.</p>
        ) : (
          <Table>
            <THead>
              <tr>
                <TH>Customer</TH>
                <TH>Message</TH>
                <TH className="hidden md:table-cell">Campaign</TH>
                <TH className="text-right">Received</TH>
              </tr>
            </THead>
            <TBody>
              {visible.map((r) => (
                <TR key={r.id}>
                  <TD>
                    <div className="flex items-center gap-3">
                      <Avatar name={r.contact_name || r.contact_phone} />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{r.contact_name || "Unnamed"}</p>
                        <p className="font-mono text-xs text-muted-foreground">{r.contact_phone}</p>
                      </div>
                    </div>
                  </TD>
                  <TD className="max-w-md">
                    <p className="line-clamp-2">{r.message}</p>
                  </TD>
                  <TD className="hidden md:table-cell">
                    {r.campaign_id ? (
                      <Link to={`/campaigns/${r.campaign_id}`} className="text-sm text-primary hover:underline">
                        {r.campaign_name}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TD>
                  <TD className="whitespace-nowrap text-right text-xs text-muted-foreground" title={formatDateTime(r.created_at)}>
                    {formatRelative(r.created_at)}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
