import { useEffect, useMemo, useState } from "react";
import { Download, Trash2, CheckCircle2, Archive, FileText, ImageIcon, Search, CalendarDays, X, Inbox } from "lucide-react";
import { format, isSameDay, isSameMonth } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { logActivity } from "@/lib/activity";
import { AdminLayout } from "@/components/AdminLayout";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { publishDueArrangements } from "@/lib/publishScheduled";
import { useArrangementsRealtime } from "@/hooks/useArrangementsRealtime";
import { parseDateOnly } from "@/lib/utils";
import heroIllustration from "@/assets/arrangements-hero.png";

interface Item {
  id: string; title: string; status: string; file_url: string; file_type: string;
  arrangement_date: string; uploaded_at: string; uploaded_by_name: string | null;
  scheduled_publish_at: string | null;
}

type StatusFilter = "all" | "active" | "scheduled" | "archived";

export default function Arrangements() {
  useDocumentTitle("Arrangements");
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [selectedDate, setSelectedDate] = useState<Date | undefined>();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [calendarMonth, setCalendarMonth] = useState<Date>(new Date());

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
    try {
      const path = it.file_url.split("/arrangements/")[1];
      if (path) await supabase.storage.from("arrangements").remove([path]);
    } catch {}
    await logActivity("Arrangement deleted", it.title);
    toast({ title: "Deleted", description: it.title });
    load();
  };

  const daysWithItems = useMemo(() => {
    const set = new Set<string>();
    for (const it of items) set.add(it.arrangement_date);
    return set;
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (statusFilter !== "all" && it.status !== statusFilter) return false;
      if (selectedDate && !isSameDay(parseDateOnly(it.arrangement_date), selectedDate)) return false;
      if (q) {
        const hay = `${it.title} ${it.uploaded_by_name ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, query, selectedDate, statusFilter]);

  // Group filtered items by month for a cleaner long list
  const groups = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const it of filtered) {
      const d = parseDateOnly(it.arrangement_date);
      const key = format(d, "MMMM yyyy");
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(it);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const stats = useMemo(() => ({
    total: items.length,
    active: items.filter((i) => i.status === "active").length,
    scheduled: items.filter((i) => i.status === "scheduled").length,
    thisMonth: items.filter((i) => isSameMonth(parseDateOnly(i.arrangement_date), new Date())).length,
  }), [items]);

  const clearFilters = () => { setQuery(""); setSelectedDate(undefined); setStatusFilter("all"); };
  const hasFilters = query || selectedDate || statusFilter !== "all";

  return (
    <AdminLayout>
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-soft via-secondary to-background border border-border/60 p-6 sm:p-8 mb-6">
        <div className="flex items-center gap-6 relative z-10">
          <div className="flex-1 min-w-0">
            <p className="text-xs uppercase tracking-[0.18em] text-primary/70 mb-2">Arrangement Archive</p>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold leading-tight mb-1">All arrangements</h1>
            <p className="text-sm text-muted-foreground max-w-xl">
              Search, filter by date, and manage every published arrangement in one place.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <StatChip label="Total" value={stats.total} />
              <StatChip label="Active" value={stats.active} tone="success" />
              <StatChip label="Scheduled" value={stats.scheduled} tone="primary" />
              <StatChip label="This month" value={stats.thisMonth} />
            </div>
          </div>
          <img
            src={heroIllustration}
            alt=""
            width={160}
            height={160}
            loading="lazy"
            className="hidden sm:block h-32 w-32 lg:h-40 lg:w-40 object-contain shrink-0 drop-shadow-md"
          />
        </div>
      </section>

      <div className="grid lg:grid-cols-[1fr_320px] gap-6 items-start">
        {/* Main list */}
        <div className="min-w-0 order-2 lg:order-1">
          {/* Toolbar */}
          <div className="rounded-2xl bg-card border border-border/70 shadow-sm p-3 sm:p-4 mb-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by title or uploader…"
                className="pl-9 h-10 rounded-xl bg-background/60"
              />
            </div>
            <div className="flex items-center gap-1 rounded-xl bg-muted/60 p-1">
              {(["all", "active", "scheduled", "archived"] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className={`px-3 h-8 rounded-lg text-xs font-medium capitalize transition-colors ${
                    statusFilter === s ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters} className="gap-1.5 h-9">
                <X className="h-3.5 w-3.5" /> Clear
              </Button>
            )}
          </div>

          {selectedDate && (
            <div className="mb-3 flex items-center gap-2 text-sm">
              <CalendarDays className="h-4 w-4 text-primary" />
              <span className="text-muted-foreground">Showing</span>
              <span className="font-medium">{format(selectedDate, "EEEE, d MMM yyyy")}</span>
              <button onClick={() => setSelectedDate(undefined)} className="ml-1 text-primary hover:underline text-xs">
                clear
              </button>
            </div>
          )}

          {loading ? (
            <div className="rounded-2xl bg-card border border-border/70 p-10 text-center text-sm text-muted-foreground">
              Loading…
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl bg-card border border-border/70 p-12 text-center">
              <div className="h-14 w-14 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
                <Inbox className="h-6 w-6 text-muted-foreground" />
              </div>
              <p className="font-medium mb-1">No arrangements found</p>
              <p className="text-sm text-muted-foreground">
                {hasFilters ? "Try clearing filters or picking a different date." : "Upload one to get started."}
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {groups.map(([month, list]) => (
                <div key={month}>
                  <div className="flex items-center gap-3 mb-2 px-1">
                    <h3 className="text-xs uppercase tracking-[0.16em] text-muted-foreground font-semibold">{month}</h3>
                    <div className="flex-1 h-px bg-border/60" />
                    <span className="text-xs text-muted-foreground">{list.length}</span>
                  </div>
                  <ul className="rounded-2xl bg-card border border-border/70 shadow-sm overflow-hidden divide-y divide-border/60">
                    {list.map((it) => (
                      <Row
                        key={it.id}
                        it={it}
                        onActive={() => setActive(it)}
                        onArchive={() => archive(it)}
                        onDelete={() => remove(it)}
                      />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Calendar sidebar */}
        <aside className="order-1 lg:order-2 lg:sticky lg:top-4">
          <div className="rounded-2xl bg-card border border-border/70 shadow-sm p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-primary" />
                <h3 className="font-serif text-lg font-semibold">Calendar</h3>
              </div>
              {selectedDate && (
                <button onClick={() => setSelectedDate(undefined)} className="text-xs text-primary hover:underline">
                  reset
                </button>
              )}
            </div>
            <Calendar
              mode="single"
              selected={selectedDate}
              onSelect={setSelectedDate}
              month={calendarMonth}
              onMonthChange={setCalendarMonth}
              modifiers={{
                hasItem: (date) => daysWithItems.has(format(date, "yyyy-MM-dd")),
              }}
              modifiersClassNames={{
                hasItem: "font-semibold text-primary relative after:content-[''] after:absolute after:bottom-1 after:left-1/2 after:-translate-x-1/2 after:h-1 after:w-1 after:rounded-full after:bg-primary",
              }}
              className="p-0"
            />
            <div className="mt-3 pt-3 border-t border-border/60 flex items-center gap-2 text-xs text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              day has an arrangement
            </div>
          </div>
        </aside>
      </div>
    </AdminLayout>
  );
}

function StatChip({ label, value, tone }: { label: string; value: number; tone?: "success" | "primary" }) {
  const toneCls =
    tone === "success" ? "bg-success/10 text-success border-success/20" :
    tone === "primary" ? "bg-primary/10 text-primary border-primary/20" :
    "bg-card/70 text-foreground border-border/60";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${toneCls}`}>
      <span className="tabular-nums font-semibold">{value}</span>
      <span className="text-muted-foreground font-normal">{label}</span>
    </span>
  );
}

function Row({ it, onActive, onArchive, onDelete }: {
  it: Item; onActive: () => void; onArchive: () => void; onDelete: () => void;
}) {
  const isImg = it.file_type.startsWith("image/");
  return (
    <li className="group px-3 sm:px-4 py-3 flex items-center gap-3 hover:bg-muted/40 transition-colors">
      <div className="h-10 w-10 rounded-xl bg-muted flex items-center justify-center shrink-0">
        {isImg
          ? <ImageIcon className="h-4 w-4 text-muted-foreground" />
          : <FileText className="h-4 w-4 text-muted-foreground" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <h4 className="font-medium text-sm truncate">{it.title}</h4>
          {it.status === "active" ? (
            <Badge className="bg-success/15 text-success hover:bg-success/15 border-0 h-5 text-[10px] px-1.5">Active</Badge>
          ) : it.status === "scheduled" ? (
            <Badge className="bg-primary/15 text-primary hover:bg-primary/15 border-0 h-5 text-[10px] px-1.5">Scheduled</Badge>
          ) : (
            <Badge variant="secondary" className="h-5 text-[10px] px-1.5">Archived</Badge>
          )}
        </div>
        <p className="text-xs text-muted-foreground truncate mt-0.5">
          {format(parseDateOnly(it.arrangement_date), "d MMM yyyy")}
          {it.uploaded_by_name && <> · {it.uploaded_by_name}</>}
        </p>
      </div>
      <div className="flex items-center gap-0.5 opacity-70 group-hover:opacity-100 transition-opacity">
        <Button asChild variant="ghost" size="icon" className="h-8 w-8" title="Download">
          <a href={it.file_url} target="_blank" rel="noopener noreferrer" download>
            <Download className="h-4 w-4" />
          </a>
        </Button>
        {it.status !== "active" ? (
          <Button variant="ghost" size="icon" className="h-8 w-8" title="Set active" onClick={onActive}>
            <CheckCircle2 className="h-4 w-4" />
          </Button>
        ) : (
          <Button variant="ghost" size="icon" className="h-8 w-8" title="Archive" onClick={onArchive}>
            <Archive className="h-4 w-4" />
          </Button>
        )}
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10">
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
              <AlertDialogAction onClick={onDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </li>
  );
}
