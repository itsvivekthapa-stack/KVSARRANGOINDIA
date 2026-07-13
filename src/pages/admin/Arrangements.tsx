import { useEffect, useMemo, useState } from "react";
import { Search, X, ChevronLeft, ChevronRight } from "lucide-react";
import { format, isSameDay, addDays, startOfWeek, addWeeks, subWeeks } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { logActivity } from "@/lib/activity";
import { AdminLayout } from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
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
import { assetUrl } from "@/lib/assetUrl";
import heroArt from "@/assets/arrangements-hero.png.asset.json";
import calendarArt from "@/assets/arrangements-calendar.png.asset.json";
import emptyArt from "@/assets/arrangements-empty.png.asset.json";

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

  const counts = useMemo(() => ({
    all: items.length,
    active: items.filter(i => i.status === "active").length,
    scheduled: items.filter(i => i.status === "scheduled").length,
    archived: items.filter(i => i.status === "archived").length,
  }), [items]);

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
  const hasFilters = !!(query || selectedDate || statusFilter !== "all");

  return (
    <AdminLayout fullWidth>
      <div className="upload-page relative -mx-4 -mt-4 min-h-full px-3 pb-10 pt-3 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6 lg:-mx-8 lg:-mt-8 lg:px-8 lg:pt-8">
        <div className="mx-auto w-full max-w-[1280px] space-y-4 sm:space-y-6">

          {/* HERO */}
          <section className="upload-panel relative overflow-hidden rounded-lg">
            <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(360px,0.95fr)]">
              <div className="flex flex-col justify-between gap-8 p-5 sm:p-8 lg:p-10">
                <div>
                  <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-[hsl(var(--upload-muted))]">
                    Arrangements
                  </p>
                  <h1 className="max-w-[16ch] font-serif text-[32px] font-semibold leading-[1.02] text-[hsl(var(--upload-ink))] sm:text-[44px] lg:text-[52px]">
                    Manage every arrangement.
                  </h1>
                </div>
                <div className="grid grid-cols-3 divide-x divide-[hsl(var(--upload-border))]">
                  <div className="pr-3 sm:pr-5">
                    <p className="font-serif text-[28px] font-semibold leading-none tabular-nums text-[hsl(var(--upload-ink))] sm:text-[36px]">{counts.all}</p>
                    <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[hsl(var(--upload-muted))] sm:text-xs">Total</p>
                  </div>
                  <div className="px-3 sm:px-5">
                    <p className="font-serif text-[28px] font-semibold leading-none tabular-nums text-[hsl(var(--upload-accent))] sm:text-[36px]">{counts.active}</p>
                    <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[hsl(var(--upload-muted))] sm:text-xs">Active</p>
                  </div>
                  <div className="pl-3 sm:pl-5">
                    <p className="font-serif text-[28px] font-semibold leading-none tabular-nums text-[hsl(var(--upload-ink))] sm:text-[36px]">{counts.scheduled}</p>
                    <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[hsl(var(--upload-muted))] sm:text-xs">Scheduled</p>
                  </div>
                </div>
              </div>
              <div className="relative h-[220px] overflow-hidden border-t border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-soft))] sm:h-[300px] lg:h-auto lg:min-h-[320px] lg:border-l lg:border-t-0">
                <img
                  src={assetUrl(heroArt)}
                  alt=""
                  className="absolute inset-0 h-full w-full object-contain object-bottom p-3 sm:p-4"
                  draggable={false}
                  loading="eager"
                  decoding="async"
                  // @ts-expect-error fetchpriority is valid
                  fetchpriority="high"
                />
              </div>
            </div>
          </section>

          {/* CONTENT */}
          <div className="grid gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_340px] items-start">
            {/* LIST */}
            <div className="min-w-0 space-y-4">
              {/* TOOLBAR */}
              <div className="upload-panel rounded-lg p-3 sm:p-4">
                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                  <div className="relative min-w-[180px] flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[hsl(var(--upload-muted))]" />
                    <Input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search"
                      className="h-10 rounded-md border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-field))] pl-9 text-sm focus-visible:ring-2 focus-visible:ring-[hsl(var(--upload-accent))]"
                    />
                  </div>
                  <div className="flex items-center gap-1 overflow-x-auto rounded-md bg-[hsl(var(--upload-field))] p-1">
                    {(["all", "active", "scheduled", "archived"] as const).map((s) => (
                      <button
                        key={s}
                        onClick={() => setStatusFilter(s)}
                        className={`h-8 whitespace-nowrap rounded px-3 text-xs font-semibold capitalize transition-colors ${
                          statusFilter === s
                            ? "bg-[hsl(var(--upload-ink))] text-[hsl(var(--upload-on-dark))]"
                            : "text-[hsl(var(--upload-muted))] hover:text-[hsl(var(--upload-ink))]"
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                  {hasFilters && (
                    <button
                      onClick={clearFilters}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-semibold text-[hsl(var(--upload-muted))] hover:text-[hsl(var(--upload-ink))]"
                    >
                      <X className="h-3.5 w-3.5" /> Clear
                    </button>
                  )}
                </div>
              </div>

              {loading ? (
                <div className="upload-panel rounded-lg p-10 text-center text-sm text-[hsl(var(--upload-muted))]">
                  Loading…
                </div>
              ) : filtered.length === 0 ? (
                <div className="upload-panel overflow-hidden rounded-lg">
                  <div className="relative h-[220px] bg-[hsl(var(--upload-soft))] sm:h-[260px]">
                    <img
                      src={assetUrl(emptyArt)}
                      alt=""
                      className="absolute inset-0 h-full w-full object-contain p-3 sm:p-4"
                      draggable={false}
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                  <div className="p-6 text-center sm:p-8">
                    <p className="font-serif text-lg font-semibold text-[hsl(var(--upload-ink))] sm:text-xl">
                      {hasFilters ? "Nothing matches." : "No arrangements yet."}
                    </p>
                    <p className="mt-1 text-sm text-[hsl(var(--upload-muted))]">
                      {hasFilters ? "Try clearing filters." : "Upload one to get started."}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-5 sm:space-y-6">
                  {groups.map(([month, list]) => (
                    <section key={month}>
                      <div className="mb-2 flex items-center gap-3 px-1">
                        <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[hsl(var(--upload-muted))]">{month}</h3>
                        <div className="h-px flex-1 bg-[hsl(var(--upload-border))]" />
                        <span className="text-[11px] tabular-nums text-[hsl(var(--upload-muted))]">{list.length}</span>
                      </div>
                      <ul className="upload-panel divide-y divide-[hsl(var(--upload-border))] overflow-hidden rounded-lg">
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
                    </section>
                  ))}
                </div>
              )}
            </div>

            {/* SIDEBAR */}
            <aside className="space-y-4 lg:sticky lg:top-4">
              {/* Mobile week strip */}
              <div className="upload-panel rounded-lg p-4 lg:hidden">
                <WeekStrip selectedDate={selectedDate} onSelect={setSelectedDate} daysWithItems={daysWithItems} />
              </div>

              {/* Desktop month calendar */}
              <div className="upload-panel hidden overflow-hidden rounded-lg lg:block">
                <div className="relative h-[160px] bg-[hsl(var(--upload-soft))]">
                  <img
                    src={assetUrl(calendarArt)}
                    alt=""
                    className="absolute inset-0 h-full w-full object-contain p-2"
                    draggable={false}
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <div className="p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="font-serif text-base font-semibold text-[hsl(var(--upload-ink))]">Calendar</h3>
                    {selectedDate && (
                      <button
                        onClick={() => setSelectedDate(undefined)}
                        className="text-xs font-semibold text-[hsl(var(--upload-accent))] hover:underline"
                      >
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
                    modifiers={{ hasItem: (d) => daysWithItems.has(format(d, "yyyy-MM-dd")) }}
                    modifiersClassNames={{
                      hasItem: "font-semibold relative after:content-[''] after:absolute after:bottom-0.5 after:left-1/2 after:-translate-x-1/2 after:h-1 after:w-1 after:rounded-full after:bg-[hsl(var(--upload-accent))]",
                    }}
                    className="w-full p-0"
                    classNames={{
                      months: "flex flex-col w-full",
                      month: "space-y-3 w-full",
                      table: "w-full border-collapse",
                      head_row: "grid grid-cols-7 w-full",
                      head_cell: "text-[hsl(var(--upload-muted))] font-semibold uppercase tracking-wider text-[0.65rem] text-center py-1",
                      row: "grid grid-cols-7 w-full mt-1",
                      cell: "relative p-0 text-center focus-within:relative focus-within:z-20 aspect-square",
                      day: "mx-auto h-9 w-9 rounded-md p-0 font-normal text-sm inline-flex items-center justify-center hover:bg-[hsl(var(--upload-soft))] aria-selected:opacity-100",
                      day_selected: "bg-[hsl(var(--upload-accent))] text-[hsl(var(--upload-on-dark))] hover:bg-[hsl(var(--upload-accent))] hover:text-[hsl(var(--upload-on-dark))]",
                      day_today: "ring-1 ring-[hsl(var(--upload-accent))]",
                      day_outside: "text-[hsl(var(--upload-muted))]/40",
                      day_disabled: "text-[hsl(var(--upload-muted))]/40",
                      day_hidden: "invisible",
                    }}
                  />
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

function Row({ it, onActive, onArchive, onDelete }: {
  it: Item; onActive: () => void; onArchive: () => void; onDelete: () => void;
}) {
  const statusStyles: Record<string, string> = {
    active: "bg-[hsl(var(--upload-accent))]",
    scheduled: "bg-amber-500",
    archived: "bg-[hsl(var(--upload-border-strong))]",
  };
  return (
    <li className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-[hsl(var(--upload-field))] sm:px-5">
      <span className={`h-2 w-2 shrink-0 rounded-full ${statusStyles[it.status] ?? "bg-[hsl(var(--upload-border-strong))]"}`} aria-hidden />
      <div className="min-w-0 flex-1">
        <h4 className="truncate font-serif text-[15px] font-semibold text-[hsl(var(--upload-ink))]">{it.title}</h4>
        <p className="mt-0.5 truncate text-xs text-[hsl(var(--upload-muted))]">
          {format(parseDateOnly(it.arrangement_date), "d MMM yyyy")}
          {it.uploaded_by_name && <> · {it.uploaded_by_name}</>}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
        <Button asChild variant="ghost" size="sm" className="h-8 rounded-md px-2 text-xs font-semibold text-[hsl(var(--upload-muted))] hover:text-[hsl(var(--upload-ink))]">
          <a href={it.file_url} target="_blank" rel="noopener noreferrer" download>Open</a>
        </Button>
        {it.status !== "active" ? (
          <Button variant="ghost" size="sm" className="h-8 rounded-md px-2 text-xs font-semibold text-[hsl(var(--upload-accent))] hover:bg-[hsl(var(--upload-soft))]" onClick={onActive}>
            Activate
          </Button>
        ) : (
          <Button variant="ghost" size="sm" className="h-8 rounded-md px-2 text-xs font-semibold text-[hsl(var(--upload-muted))] hover:text-[hsl(var(--upload-ink))]" onClick={onArchive}>
            Archive
          </Button>
        )}
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" size="sm" className="h-8 rounded-md px-2 text-xs font-semibold text-destructive hover:bg-destructive/10 hover:text-destructive">
              Delete
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this arrangement?</AlertDialogTitle>
              <AlertDialogDescription>
                "{it.title}" will be permanently removed. This cannot be undone.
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

function WeekStrip({
  selectedDate,
  onSelect,
  daysWithItems,
}: {
  selectedDate: Date | undefined;
  onSelect: (d: Date | undefined) => void;
  daysWithItems: Set<string>;
}) {
  const today = new Date();
  const anchor = selectedDate ?? today;
  const [weekStart, setWeekStart] = useState<Date>(startOfWeek(anchor, { weekStartsOn: 0 }));
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const monthLabel = format(weekStart, "MMMM yyyy");

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <button
          onClick={() => setWeekStart((w) => subWeeks(w, 1))}
          className="flex h-8 w-8 items-center justify-center rounded-md text-[hsl(var(--upload-muted))] hover:bg-[hsl(var(--upload-field))]"
          aria-label="Previous week"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <h3 className="font-serif text-sm font-semibold text-[hsl(var(--upload-ink))]">{monthLabel}</h3>
        <button
          onClick={() => setWeekStart((w) => addWeeks(w, 1))}
          className="flex h-8 w-8 items-center justify-center rounded-md text-[hsl(var(--upload-muted))] hover:bg-[hsl(var(--upload-field))]"
          aria-label="Next week"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {days.map((d) => {
          const isSelected = selectedDate ? isSameDay(d, selectedDate) : false;
          const isToday = isSameDay(d, today);
          const hasItem = daysWithItems.has(format(d, "yyyy-MM-dd"));
          return (
            <button
              key={d.toISOString()}
              onClick={() => onSelect(isSelected ? undefined : d)}
              className={`flex flex-col items-center justify-center gap-1 rounded-md py-2 transition-colors ${
                isSelected
                  ? "bg-[hsl(var(--upload-accent))] text-[hsl(var(--upload-on-dark))]"
                  : "bg-[hsl(var(--upload-field))] text-[hsl(var(--upload-ink))] hover:bg-[hsl(var(--upload-soft))]"
              }`}
            >
              <span className={`text-[9px] font-semibold uppercase tracking-wider ${isSelected ? "text-[hsl(var(--upload-on-dark))]/80" : "text-[hsl(var(--upload-muted))]"}`}>
                {format(d, "EEE")}
              </span>
              <span className={`text-sm font-semibold tabular-nums ${isToday && !isSelected ? "text-[hsl(var(--upload-accent))]" : ""}`}>
                {format(d, "d")}
              </span>
              <span className={`h-1 w-1 rounded-full ${hasItem ? (isSelected ? "bg-[hsl(var(--upload-on-dark))]" : "bg-[hsl(var(--upload-accent))]") : "bg-transparent"}`} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
