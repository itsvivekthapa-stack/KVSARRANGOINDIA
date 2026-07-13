import { useEffect, useMemo, useState } from "react";
import { format, isSameDay, addDays, startOfWeek, addWeeks, subWeeks } from "date-fns";
import { Search, ChevronLeft, ChevronRight } from "lucide-react";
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
import checklistArt from "@/assets/arrangements-checklist.png.asset.json";
import emptyArt from "@/assets/arrangements-empty.png.asset.json";

interface Item {
  id: string; title: string; status: string; file_url: string; file_type: string;
  arrangement_date: string; uploaded_at: string; uploaded_by_name: string | null;
  scheduled_publish_at: string | null;
}

type StatusFilter = "all" | "active" | "scheduled" | "archived";
const PAGE = 40;

export default function Arrangements() {
  useDocumentTitle("Arrangements");
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [selectedDate, setSelectedDate] = useState<Date | undefined>();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [calendarMonth, setCalendarMonth] = useState<Date>(new Date());
  const [visible, setVisible] = useState(PAGE);

  const load = async () => {
    await publishDueArrangements();
    const { data } = await supabase
      .from("arrangements")
      .select("id,title,status,file_url,file_type,arrangement_date,uploaded_at,uploaded_by_name,scheduled_publish_at")
      .order("arrangement_date", { ascending: false })
      .order("uploaded_at", { ascending: false });
    setItems((data ?? []) as Item[]);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);
  useArrangementsRealtime(() => { load(); });
  useEffect(() => { setVisible(PAGE); }, [query, selectedDate, statusFilter]);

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

  const active = useMemo(() => items.find((i) => i.status === "active") ?? null, [items]);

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

  const shown = filtered.slice(0, visible);
  const groups = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const it of shown) {
      const d = parseDateOnly(it.arrangement_date);
      const key = format(d, "MMMM yyyy");
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(it);
    }
    return Array.from(map.entries());
  }, [shown]);

  return (
    <AdminLayout fullWidth>
      <div className="upload-page relative -mx-4 -mt-4 min-h-full px-3 pb-10 pt-3 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6 lg:-mx-8 lg:-mt-8 lg:px-8 lg:pt-8">
        <div className="mx-auto w-full max-w-[1280px]">

          {/* HERO — image-cover, matches Upload */}
          <section className="upload-hero relative h-[210px] overflow-hidden rounded-lg sm:h-[280px] lg:h-[330px]">
            <img
              src={assetUrl(heroArt)}
              alt=""
              className="absolute inset-0 h-full w-full object-cover object-[60%_70%]"
              draggable={false}
              loading="eager"
              decoding="async"
              // @ts-expect-error fetchpriority is valid
              fetchpriority="high"
            />
            <div className="upload-hero-shade absolute inset-0" aria-hidden />
            <div className="relative z-10 flex h-full items-end p-5 sm:p-8 lg:p-10">
              <h1 className="max-w-[12ch] font-serif text-[32px] font-semibold leading-[0.98] text-[hsl(var(--upload-on-dark))] sm:text-[48px] lg:text-[56px]">
                Arrangements
              </h1>
            </div>
          </section>

          <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
            {/* LEFT — controls + list */}
            <div className="min-w-0 space-y-4 sm:space-y-5">
              {/* CONTROLS */}
              <div className="upload-panel rounded-lg p-3 sm:p-4">
                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                  <div className="relative min-w-[180px] flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[hsl(var(--upload-muted))]" />
                    <Input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search"
                      className="h-11 rounded-lg border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-field))] pl-9 text-sm focus-visible:ring-[hsl(var(--upload-accent))]/30"
                    />
                  </div>
                  <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[hsl(var(--upload-field))] p-1">
                    {(["all", "active", "scheduled", "archived"] as const).map((s) => (
                      <button
                        key={s}
                        onClick={() => setStatusFilter(s)}
                        className={`h-9 whitespace-nowrap rounded-md px-3 text-xs font-semibold capitalize transition-colors ${
                          statusFilter === s
                            ? "bg-[hsl(var(--upload-ink))] text-[hsl(var(--upload-on-dark))]"
                            : "text-[hsl(var(--upload-muted))] hover:text-[hsl(var(--upload-ink))]"
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
                {(query || selectedDate) && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[hsl(var(--upload-border))] pt-3">
                    {selectedDate && (
                      <Chip label={format(selectedDate, "d MMM yyyy")} onClear={() => setSelectedDate(undefined)} />
                    )}
                    {query && <Chip label={`"${query}"`} onClear={() => setQuery("")} />}
                    <span className="ml-auto text-xs tabular-nums text-[hsl(var(--upload-muted))]">
                      {filtered.length} {filtered.length === 1 ? "result" : "results"}
                    </span>
                  </div>
                )}
              </div>

              {/* LIST */}
              {loading ? (
                <div className="upload-panel rounded-lg p-10 text-center text-sm text-[hsl(var(--upload-muted))]">Loading…</div>
              ) : filtered.length === 0 ? (
                <div className="upload-panel overflow-hidden rounded-lg">
                  <div className="upload-checklist-visual relative h-[220px] overflow-hidden sm:h-[260px]">
                    <img src={assetUrl(emptyArt)} alt="" className="h-full w-full object-contain p-4" draggable={false} loading="lazy" decoding="async" />
                  </div>
                  <div className="p-5 text-center sm:p-6">
                    <p className="font-serif text-lg font-semibold text-[hsl(var(--upload-ink))] sm:text-xl">Nothing here yet</p>
                  </div>
                </div>
              ) : (
                <>
                  {groups.map(([month, list]) => (
                    <section key={month}>
                      <div className="mb-2 flex items-center gap-3 px-1">
                        <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[hsl(var(--upload-muted))]">{month}</h3>
                        <div className="h-px flex-1 bg-[hsl(var(--upload-border))]" />
                        <span className="text-[11px] tabular-nums text-[hsl(var(--upload-muted))]">{list.length}</span>
                      </div>
                      <ul className="upload-panel divide-y divide-[hsl(var(--upload-border))] overflow-hidden rounded-lg">
                        {list.map((it) => (
                          <Row key={it.id} it={it} onActive={() => setActive(it)} onArchive={() => archive(it)} onDelete={() => remove(it)} />
                        ))}
                      </ul>
                    </section>
                  ))}
                  {visible < filtered.length && (
                    <div className="flex items-center justify-center pt-2">
                      <Button
                        variant="outline"
                        onClick={() => setVisible((v) => v + PAGE)}
                        className="h-11 rounded-lg border-[hsl(var(--upload-border-strong))] bg-[hsl(var(--upload-panel))] px-6 text-sm font-semibold text-[hsl(var(--upload-ink))] hover:bg-[hsl(var(--upload-soft))]"
                      >
                        Show {Math.min(PAGE, filtered.length - visible)} more
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* RIGHT — sidebar */}
            <aside className="space-y-4 sm:space-y-6 xl:sticky xl:top-6 xl:self-start">
              {/* Today / Active */}
              <div className="upload-panel overflow-hidden rounded-lg">
                <div className="upload-checklist-visual relative h-[170px] overflow-hidden sm:h-[190px]">
                  <img src={assetUrl(checklistArt)} alt="" className="h-full w-full object-contain p-3" draggable={false} loading="lazy" decoding="async" />
                </div>
                <div className="p-5 sm:p-6">
                  <h2 className="font-serif text-xl font-semibold text-[hsl(var(--upload-ink))]">Today</h2>
                  <div className="mt-3">
                    {active ? (
                      <>
                        <p className="truncate font-serif text-base font-semibold text-[hsl(var(--upload-ink))]">{active.title}</p>
                        <p className="mt-1 text-xs text-[hsl(var(--upload-muted))]">
                          {format(parseDateOnly(active.arrangement_date), "EEEE, d MMM yyyy")}
                        </p>
                      </>
                    ) : (
                      <p className="text-sm text-[hsl(var(--upload-muted))]">Nothing active.</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Mobile: week strip. Desktop: month calendar */}
              <div className="upload-panel overflow-hidden rounded-lg xl:hidden">
                <div className="p-4 sm:p-5">
                  <WeekStrip selectedDate={selectedDate} onSelect={setSelectedDate} daysWithItems={daysWithItems} />
                </div>
              </div>

              <div className="upload-panel hidden overflow-hidden rounded-lg xl:block">
                <div className="upload-checklist-visual relative h-[160px] overflow-hidden">
                  <img src={assetUrl(calendarArt)} alt="" className="h-full w-full object-contain p-2" draggable={false} loading="lazy" decoding="async" />
                </div>
                <div className="p-4 sm:p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="font-serif text-lg font-semibold text-[hsl(var(--upload-ink))]">Calendar</h2>
                    {selectedDate && (
                      <button onClick={() => setSelectedDate(undefined)} className="text-xs font-semibold text-[hsl(var(--upload-accent))] hover:underline">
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

function Chip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <button
      onClick={onClear}
      className="inline-flex items-center gap-1.5 rounded-full bg-[hsl(var(--upload-soft))] px-3 py-1 text-xs font-semibold text-[hsl(var(--upload-ink))] hover:bg-[hsl(var(--upload-soft-strong))]"
    >
      {label}
      <span className="text-[hsl(var(--upload-muted))]">×</span>
    </button>
  );
}

function Row({ it, onActive, onArchive, onDelete }: {
  it: Item; onActive: () => void; onArchive: () => void; onDelete: () => void;
}) {
  const dot: Record<string, string> = {
    active: "bg-[hsl(var(--upload-accent))]",
    scheduled: "bg-amber-500",
    archived: "bg-[hsl(var(--upload-border-strong))]",
  };
  return (
    <li className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-[hsl(var(--upload-field))] sm:px-5 sm:py-4">
      <span className={`h-2 w-2 shrink-0 rounded-full ${dot[it.status] ?? "bg-[hsl(var(--upload-border-strong))]"}`} aria-hidden />
      <div className="min-w-0 flex-1">
        <h4 className="truncate font-serif text-[15px] font-semibold text-[hsl(var(--upload-ink))] sm:text-base">{it.title}</h4>
        <p className="mt-0.5 truncate text-xs text-[hsl(var(--upload-muted))]">
          {format(parseDateOnly(it.arrangement_date), "d MMM yyyy")}
          {it.uploaded_by_name && <> · {it.uploaded_by_name}</>}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
        <a
          href={it.file_url}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-md px-2 py-1.5 text-xs font-semibold text-[hsl(var(--upload-muted))] hover:bg-[hsl(var(--upload-soft))] hover:text-[hsl(var(--upload-ink))]"
        >
          Open
        </a>
        {it.status !== "active" ? (
          <button
            onClick={onActive}
            className="rounded-md px-2 py-1.5 text-xs font-semibold text-[hsl(var(--upload-accent))] hover:bg-[hsl(var(--upload-soft))]"
          >
            Activate
          </button>
        ) : (
          <button
            onClick={onArchive}
            className="rounded-md px-2 py-1.5 text-xs font-semibold text-[hsl(var(--upload-muted))] hover:bg-[hsl(var(--upload-soft))] hover:text-[hsl(var(--upload-ink))]"
          >
            Archive
          </button>
        )}
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <button className="rounded-md px-2 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/10">Delete</button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this arrangement?</AlertDialogTitle>
              <AlertDialogDescription>"{it.title}" will be permanently removed.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={onDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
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
