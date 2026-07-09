import { useEffect, useMemo, useState } from "react";
import { Download, Trash2, CheckCircle2, Archive, FileText, ImageIcon, Search, CalendarDays, X, Inbox } from "lucide-react";
import { format, isSameDay } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { logActivity } from "@/lib/activity";
import { AdminLayout } from "@/components/AdminLayout";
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

  const clearFilters = () => { setQuery(""); setSelectedDate(undefined); setStatusFilter("all"); };
  const hasFilters = query || selectedDate || statusFilter !== "all";

  return (
    <AdminLayout>
      <div className="relative -mx-4 sm:-mx-6 lg:-mx-8 -mt-4 sm:-mt-6 lg:-mt-8 px-3 sm:px-6 lg:px-8 pt-4 sm:pt-8 pb-8 sm:pb-10 min-h-full bg-gradient-to-b from-[#efeaff] via-[#f4f0ff] to-[#f8f5ff]">
        {/* Floating decorative dots — same DNA as Manage Admins */}
        <div className="pointer-events-none absolute top-6 left-1/3 h-2 w-2 rounded-full bg-[#b8a4ff]" />
        <div className="pointer-events-none absolute top-24 right-16 h-1.5 w-1.5 rounded-full bg-[#d9c9ff]" />
        <div className="pointer-events-none absolute top-40 left-10 h-1 w-1 rounded-full bg-[#c9b8ff]" />
        <div className="pointer-events-none absolute top-72 right-1/4 h-1.5 w-1.5 rounded-full bg-[#e8deff]" />

        {/* Hero */}
        <section className="relative rounded-[24px] sm:rounded-[32px] bg-[linear-gradient(135deg,#f4ecff_0%,#fce8ef_50%,#fff2e4_100%)] ring-1 ring-white/60 shadow-[0_20px_60px_-30px_rgba(80,60,180,0.35)] p-6 sm:p-9 mb-6 overflow-hidden">
          <div className="pointer-events-none absolute -top-16 -right-14 h-48 w-48 rounded-full bg-white/40" />
          <div className="pointer-events-none absolute -bottom-14 -left-10 h-40 w-40 rounded-full bg-[#c9b8ff]/40" />
          <div className="pointer-events-none absolute top-8 right-24 h-16 w-16 rounded-full bg-[#ffd9b8]/60" />
          <div className="pointer-events-none absolute bottom-8 right-1/3 h-10 w-10 rounded-full bg-[#ffc9de]/60" />
          <div className="relative">
            <p className="text-[11px] uppercase tracking-[0.24em] text-[#7a5cc4] mb-2 font-semibold">Arrangement Archive</p>
            <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold leading-tight text-neutral-900">All arrangements</h1>
            <p className="mt-2 text-sm sm:text-[15px] text-neutral-600 max-w-xl">
              Search, filter by date, and manage every published arrangement in one place.
            </p>
          </div>
        </section>

        <div className="grid lg:grid-cols-[1fr_320px] gap-4 sm:gap-6 items-start">
          {/* Main list */}
          <div className="min-w-0 order-2 lg:order-1">
            {/* Toolbar */}
            <div className="rounded-2xl bg-white/95 ring-1 ring-black/5 shadow-sm p-3 sm:p-4 mb-4 flex flex-wrap items-center gap-2 sm:gap-3">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400 pointer-events-none" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by title or uploader…"
                  className="pl-9 h-10 rounded-full bg-neutral-100/80 border-0 focus-visible:ring-2 focus-visible:ring-[#c9b8ff]"
                />
              </div>
              <div className="flex items-center gap-1 rounded-full bg-neutral-100/80 p-1 overflow-x-auto max-w-full">
                {(["all", "active", "scheduled", "archived"] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setStatusFilter(s)}
                    className={`px-3 h-8 rounded-full text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                      statusFilter === s ? "bg-neutral-900 text-white shadow-sm" : "text-neutral-600 hover:text-neutral-900"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
              {hasFilters && (
                <Button variant="ghost" size="sm" onClick={clearFilters} className="gap-1.5 h-9 rounded-full">
                  <X className="h-3.5 w-3.5" /> Clear
                </Button>
              )}
            </div>

            {loading ? (
              <div className="rounded-2xl bg-white ring-1 ring-black/5 p-10 text-center text-sm text-neutral-500">
                Loading…
              </div>
            ) : filtered.length === 0 ? (
              <div className="rounded-2xl bg-white ring-1 ring-black/5 p-12 text-center">
                <div className="h-14 w-14 rounded-full bg-neutral-100 flex items-center justify-center mx-auto mb-4">
                  <Inbox className="h-6 w-6 text-neutral-400" />
                </div>
                <p className="font-medium mb-1">No arrangements found</p>
                <p className="text-sm text-neutral-500">
                  {hasFilters ? "Try clearing filters or picking a different date." : "Upload one to get started."}
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {groups.map(([month, list]) => (
                  <div key={month}>
                    <div className="flex items-center gap-3 mb-2 px-1">
                      <h3 className="text-[11px] uppercase tracking-[0.2em] text-neutral-500 font-semibold">{month}</h3>
                      <div className="flex-1 h-px bg-neutral-200/70" />
                      <span className="text-[11px] text-neutral-400 tabular-nums">{list.length}</span>
                    </div>
                    <ul className="rounded-2xl bg-white/95 ring-1 ring-black/5 shadow-[0_2px_10px_-4px_rgba(80,60,180,0.15)] overflow-hidden divide-y divide-neutral-100">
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

          {/* Calendar sidebar — full width on mobile, sticky right rail on desktop */}
          <aside className="order-1 lg:order-2 lg:sticky lg:top-4">
            <div className="rounded-2xl bg-white/95 ring-1 ring-black/5 shadow-[0_10px_30px_-16px_rgba(80,60,180,0.25)] p-3 sm:p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-[#7a5cc4]" />
                  <h3 className="font-serif text-lg font-semibold">Calendar</h3>
                </div>
                {selectedDate && (
                  <button onClick={() => setSelectedDate(undefined)} className="text-xs text-[#7a5cc4] hover:underline">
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
                className="p-0 w-full [&_table]:w-full [&_.rdp-months]:w-full [&_.rdp-month]:w-full [&_.rdp-head_cell]:w-[14.28%] [&_.rdp-cell]:w-[14.28%]"
              />
              <div className="mt-3 pt-3 border-t border-neutral-100 flex items-center gap-2 text-[11px] text-neutral-500">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                day has an arrangement
              </div>
            </div>
          </aside>
        </div>
      </div>
    </AdminLayout>
  );
}

function Row({ it, onActive, onArchive, onDelete }: {
  it: Item; onActive: () => void; onArchive: () => void; onDelete: () => void;
}) {
  const isImg = it.file_type.startsWith("image/");
  return (
    <li className="group px-3 sm:px-4 py-3 flex items-center gap-3 hover:bg-neutral-50/70 transition-colors">
      <div className="h-10 w-10 rounded-xl bg-neutral-100 flex items-center justify-center shrink-0">
        {isImg
          ? <ImageIcon className="h-4 w-4 text-neutral-500" />
          : <FileText className="h-4 w-4 text-neutral-500" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <h4 className="font-medium text-sm truncate">{it.title}</h4>
          {it.status === "active" ? (
            <Badge className="bg-[#dcfce7] text-[#166534] hover:bg-[#dcfce7] border-0 h-5 text-[10px] px-1.5">Active</Badge>
          ) : it.status === "scheduled" ? (
            <Badge className="bg-[#ede9fe] text-[#5b21b6] hover:bg-[#ede9fe] border-0 h-5 text-[10px] px-1.5">Scheduled</Badge>
          ) : (
            <Badge variant="secondary" className="h-5 text-[10px] px-1.5">Archived</Badge>
          )}
        </div>
        <p className="text-xs text-neutral-500 truncate mt-0.5">
          {format(parseDateOnly(it.arrangement_date), "d MMM yyyy")}
          {it.uploaded_by_name && <> · {it.uploaded_by_name}</>}
        </p>
      </div>
      <div className="flex items-center gap-0.5 opacity-70 group-hover:opacity-100 transition-opacity">
        <Button asChild variant="ghost" size="icon" className="h-8 w-8 rounded-full" title="Download">
          <a href={it.file_url} target="_blank" rel="noopener noreferrer" download>
            <Download className="h-4 w-4" />
          </a>
        </Button>
        {it.status !== "active" ? (
          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" title="Set active" onClick={onActive}>
            <CheckCircle2 className="h-4 w-4" />
          </Button>
        ) : (
          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" title="Archive" onClick={onArchive}>
            <Archive className="h-4 w-4" />
          </Button>
        )}
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-destructive hover:text-destructive hover:bg-destructive/10">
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
