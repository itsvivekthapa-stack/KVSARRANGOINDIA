import { useEffect, useState } from "react";
import { Download, Trash2, CheckCircle2, Archive, FileText, ImageIcon } from "lucide-react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { logActivity } from "@/lib/activity";
import { AdminLayout } from "@/components/AdminLayout";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { publishDueArrangements } from "@/lib/publishScheduled";
import { useArrangementsRealtime } from "@/hooks/useArrangementsRealtime";
import { parseDateOnly } from "@/lib/utils";

interface Item {
  id: string; title: string; status: string; file_url: string; file_type: string;
  arrangement_date: string; uploaded_at: string; uploaded_by_name: string | null;
  scheduled_publish_at: string | null;
}

export default function Arrangements() {
  useDocumentTitle("Arrangements");
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    await publishDueArrangements();
    const { data } = await supabase
      .from("arrangements")
      .select("id,title,status,file_url,file_type,arrangement_date,uploaded_at,uploaded_by_name,scheduled_publish_at")
      .order("uploaded_at", { ascending: false });
    setItems((data ?? []) as Item[]);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);
  useArrangementsRealtime(() => { load(); });

  const setActive = async (it: Item) => {
    const { error } = await supabase.from("arrangements").update({ status: "active" }).eq("id", it.id);
    if (error) return toast({ title: "Failed", description: error.message, variant: "destructive" });
    await logActivity("Arrangement set active", it.title);
    toast({ title: "Now active", description: it.title });
    load();
  };
  const archive = async (it: Item) => {
    const { error } = await supabase.from("arrangements").update({ status: "archived" }).eq("id", it.id);
    if (error) return toast({ title: "Failed", description: error.message, variant: "destructive" });
    await logActivity("Arrangement archived", it.title);
    load();
  };
  const remove = async (it: Item) => {
    const { error } = await supabase.from("arrangements").delete().eq("id", it.id);
    if (error) return toast({ title: "Failed", description: error.message, variant: "destructive" });
    // Best-effort delete file
    try {
      const path = it.file_url.split("/arrangements/")[1];
      if (path) await supabase.storage.from("arrangements").remove([path]);
    } catch {}
    await logActivity("Arrangement deleted", it.title);
    toast({ title: "Deleted", description: it.title });
    load();
  };

  return (
    <AdminLayout>
      <PageHeader title="All arrangements" />

      {loading ? (
        <p className="text-muted-foreground text-sm">Loading…</p>
      ) : items.length === 0 ? (
        <div className="institutional-card p-12 text-center">
          <p className="text-muted-foreground">No arrangements uploaded yet.</p>
        </div>
      ) : (
        <div className="institutional-card overflow-hidden">
          <ul className="divide-y divide-border">
            {items.map((it) => (
              <li key={it.id} className="p-4 sm:p-5 flex flex-wrap items-center gap-4">
                <div className="h-12 w-12 rounded-md bg-muted flex items-center justify-center shrink-0">
                  {it.file_type.startsWith("image/")
                    ? <ImageIcon className="h-5 w-5 text-muted-foreground" />
                    : <FileText className="h-5 w-5 text-muted-foreground" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <h3 className="font-medium truncate">{it.title}</h3>
                    {it.status === "active" ? (
                      <Badge className="bg-success text-success-foreground hover:bg-success">Active</Badge>
                    ) : it.status === "scheduled" ? (
                      <Badge className="bg-primary text-primary-foreground hover:bg-primary">Scheduled</Badge>
                    ) : (
                      <Badge variant="secondary">Archived</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {format(parseDateOnly(it.arrangement_date), "d MMM yyyy")}
                    {it.status === "scheduled" && it.scheduled_publish_at && (
                      <> · publishes {format(new Date(it.scheduled_publish_at), "d MMM, HH:mm")}</>
                    )}
                    {it.uploaded_by_name && <> · {it.uploaded_by_name}</>}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 ml-auto">
                  <Button asChild variant="ghost" size="sm" className="gap-1.5">
                    <a href={it.file_url} target="_blank" rel="noopener noreferrer" download>
                      <Download className="h-4 w-4" /> <span className="hidden sm:inline">Download</span>
                    </a>
                  </Button>
                  {it.status !== "active" ? (
                    <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setActive(it)}>
                      <CheckCircle2 className="h-4 w-4" /> <span className="hidden sm:inline">Set active</span>
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" className="gap-1.5" onClick={() => archive(it)}>
                      <Archive className="h-4 w-4" /> <span className="hidden sm:inline">Archive</span>
                    </Button>
                  )}
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive hover:bg-destructive/10">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete this arrangement?</AlertDialogTitle>
                        <AlertDialogDescription>
                          “{it.title}” will be permanently removed. This cannot be undone.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => remove(it)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                          Delete
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </AdminLayout>
  );
}
