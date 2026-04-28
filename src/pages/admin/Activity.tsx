import { useEffect, useState } from "react";
import { format, formatDistanceToNow } from "date-fns";
import { Activity as ActivityIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AdminLayout } from "@/components/AdminLayout";
import { PageHeader } from "@/components/PageHeader";

interface Row { id: string; action: string; details: string | null; user_name: string | null; created_at: string; }

export default function Activity() {
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("activity_logs").select("*").order("created_at", { ascending: false }).limit(200);
      setRows((data ?? []) as Row[]);
    })();
  }, []);

  return (
    <AdminLayout>
      <PageHeader subtitle="History" title="Activity log" />
      {rows.length === 0 ? (
        <div className="institutional-card p-10 text-center text-muted-foreground">No activity recorded yet.</div>
      ) : (
        <div className="institutional-card p-2">
          <ul className="relative">
            {rows.map((r, i) => (
              <li key={r.id} className="grid grid-cols-[auto,1fr] gap-4 px-4 sm:px-6 py-4 border-b border-border last:border-b-0">
                <div className="flex flex-col items-center pt-1">
                  <div className="h-8 w-8 rounded-full bg-primary-soft text-primary flex items-center justify-center">
                    <ActivityIcon className="h-4 w-4" />
                  </div>
                  {i < rows.length - 1 && <div className="w-px flex-1 bg-border mt-1" />}
                </div>
                <div className="min-w-0 pb-2">
                  <p className="font-medium leading-tight">{r.action}</p>
                  {r.details && <p className="text-sm text-muted-foreground mt-1 break-words">{r.details}</p>}
                  <p className="text-xs text-muted-foreground mt-1.5">
                    {r.user_name ?? "Admin"} · {format(new Date(r.created_at), "d MMM yyyy, HH:mm")} · {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </AdminLayout>
  );
}
