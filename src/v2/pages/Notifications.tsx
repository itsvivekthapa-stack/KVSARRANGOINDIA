// Phase 6 · M7 — Notifications inbox.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { apiRead, NotificationRow } from "@/v2/lib/apiRead";
import { invokeEdge } from "@/v2/lib/edge";
import { V2Shell, PageHeader, Card } from "@/v2/components/V2Layout";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "@/v2/components/StateViews";
import { Button } from "@/components/ui/button";
import { CheckCheck } from "lucide-react";

export default function NotificationsPage() {
  useDocumentTitle("Notifications · v2");
  return (
    <V2Shell title="Notifications">
      <Inner />
    </V2Shell>
  );
}

function Inner() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [selected, setSelected] = useState<NotificationRow | null>(null);

  const q = useQuery({
    queryKey: ["v2", "notifications"],
    queryFn: async () => {
      const { data, error } = await apiRead()
        .from("v_notifications_self")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as NotificationRow[];
    },
  });

  const items = (q.data ?? []).filter((n) => (filter === "unread" ? !n.read_at : true));
  const unreadCount = (q.data ?? []).filter((n) => !n.read_at).length;

  const mark = async (id: string, state: "read" | "queued") => {
    try {
      await invokeEdge("notifications-mark", { id, state });
      qc.invalidateQueries({ queryKey: ["v2", "notifications"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Failed");
    }
  };

  const markAll = async () => {
    for (const n of q.data ?? []) if (!n.read_at) await mark(n.id, "read");
    toast.success("All marked read");
  };

  return (
    <>
      <PageHeader
        eyebrow="Inbox"
        title="Notifications"
        description="System, arrangement, and workflow notifications addressed to you."
        actions={
          <>
            <div className="flex items-center gap-1 rounded-md border border-border p-0.5">
              {(["all", "unread"] as const).map((k) => (
                <button
                  key={k}
                  onClick={() => setFilter(k)}
                  className={
                    "rounded px-3 py-1 text-xs font-medium capitalize " +
                    (filter === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")
                  }
                >
                  {k}
                  {k === "unread" && unreadCount > 0 ? ` (${unreadCount})` : ""}
                </button>
              ))}
            </div>
            <Button variant="outline" size="sm" onClick={markAll} disabled={unreadCount === 0}>
              <CheckCheck className="mr-1.5 h-3 w-3" /> Mark all read
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Card>
          {q.isLoading ? <LoadingBlock /> : q.error ? (
            <ErrorBlock error={q.error as Error} onRetry={() => q.refetch()} />
          ) : items.length === 0 ? (
            <EmptyBlock title="Nothing here" description="Notifications will appear as events happen." />
          ) : (
            <ul className="divide-y divide-border">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    onClick={() => {
                      setSelected(n);
                      if (!n.read_at) mark(n.id, "read");
                    }}
                    className={
                      "flex w-full items-start justify-between gap-3 px-1 py-3 text-left transition " +
                      (selected?.id === n.id ? "bg-muted/50" : "hover:bg-muted/30")
                    }
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">{n.subject}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {n.kind} · {format(new Date(n.created_at), "d MMM, HH:mm")}
                      </p>
                    </div>
                    {!n.read_at ? <span className="mt-2 h-2 w-2 flex-none rounded-full bg-primary" aria-label="unread" /> : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          {selected ? (
            <div>
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{selected.kind}</p>
              <h3 className="mt-1 font-serif text-xl font-semibold text-foreground">{selected.subject}</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {format(new Date(selected.created_at), "d MMMM yyyy, HH:mm")} · {selected.channel} · {selected.state}
              </p>
              <div className="mt-4 whitespace-pre-wrap rounded-md border border-border bg-muted/20 p-4 text-sm text-foreground">
                {selected.body_md || "(no body)"}
              </div>
              {selected.payload ? (
                <details className="mt-3 text-xs">
                  <summary className="cursor-pointer text-muted-foreground">Payload</summary>
                  <pre className="mt-2 max-h-64 overflow-auto rounded-md bg-muted/40 p-3">
                    {JSON.stringify(selected.payload, null, 2)}
                  </pre>
                </details>
              ) : null}
            </div>
          ) : (
            <EmptyBlock title="Select a notification" description="Details will appear here." />
          )}
        </Card>
      </div>
    </>
  );
}
