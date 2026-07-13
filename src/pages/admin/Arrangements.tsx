import { useEffect, useMemo, useState } from "react";
import { format, isSameDay, isWithinInterval, subDays, startOfDay } from "date-fns";
import { Search, ChevronDown } from "lucide-react";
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
import checklistArt from "@/assets/arrangements-checklist.png.asset.json";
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
  const [openMonths, setOpenMonths] = useState<Set<string>>(new Set());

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

  const searching = !!(query.trim() || selectedDate || statusFilter !== "all");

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

  // Split: recent (last 14 days) shown expanded; older grouped by month, collapsed.
  const { recent, olderGroups } = useMemo(() => {
    const today = startOfDay(new Date());
    const cutoff = subDays(today, 14);
    const recentList: Item[] = [];
    const olderMap = new Map<string, Item[]>();
    for (const it of filtered) {
      const d = parseDateOnly(it.arrangement_date);
      if (isWithinInterval(d, { start: cutoff, end: today }) || d > today) {
        recentList.push(it);
      } else {
        const key = format(d, "MMMM yyyy");
        if (!olderMap.has(key)) olderMap.set(key, []);
        olderMap.get(key)!.push(it);
      }
    }
    return { recent: recentList, olderGroups: Array.from(olderMap.entries()) };
  }, [filtered]);

  const toggleMonth = (m: string) => {
    setOpenMonths((prev) => {
      const n = new Set(prev);
      n.has(m) ? n.delete(m) : n.add(m);
      return n;
    });
  };

  return (
    <AdminLayout fullWidth>
      <div className="upload-page relative -mx-4 -mt-4 min-h-full px-3 pb-12 pt-3 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6 lg:-mx-8 lg:-mt-8 lg:px-8 lg:pt-8">
        <div className="mx-auto w-full max-w-[1240px]">

          {/* HERO — compact, with inline search */}
          <section className="upload-hero relative h-[180px] overflow-hidden rounded-lg sm:h-[220px] lg:h-[240px]">
            <img
              src={assetUrl(heroArt)}
              alt=""
              className="absolute inset-0 h-full w-full object-cover object-[60%_65%]"
              draggable={false}
              loading="eager"
              decoding="async"
              // @ts-expect-error fetchpriority is valid
              fetchpriority="high"
            />
            <div className="upload-hero-shade absolute inset-0" aria-hidden />
            <div className="relative z-10 flex h-full flex-col justify-between p-5 sm:p-7 lg:p-8">
              <div className="flex items-center justify-between gap-4">
                <span className="text-[10px] font-semibold uppercase tracking-[0.25em] text-[hsl(var(--upload-on-dark))]/75">
                  Archive
                </span>
                <span className="rounded-full bg-[hsl(var(--upload-on-dark))]/15 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[hsl(var(--upload-on-dark))] backdrop-blur">
                  {items.length}
                </span>
              </div>
              <h1 className="font-serif text-[30px] font-semibold leading-[0.98] text-[hsl(var(--upload-on-dark))] sm:text-[42px] lg:text-[48px]">
                Arrangements
              </h1>
            </div>
          </section>

          {/* SEARCH BAR — floats under hero */}
          <div className="relative z-10 -mt-6 mb-5 sm:-mt-7 sm:mb-6">
            <div className="upload-panel flex flex-wrap items-center gap-2 rounded-lg p-2 shadow-sm sm:gap-3 sm:p-2.5">
              <div className="relative min-w-[160px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[hsl(var(--upload-muted))]" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search arrangements"
                  className="h-10 rounded-md border-transparent bg-transparent pl-9 text-sm focus-visible:ring-0 focus-visible:border-transparent"
                />
              </div>
              <div className="flex items-center gap-0.5 overflow-x-auto rounded-md bg-[hsl(var(--upload-field))] p-1">
                {(["all", "active", "scheduled", "archived"] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setStatusFilter(s)}
                    className={`h-8 whitespace-nowrap rounded px-2.5 text-[11px] font-semibold capitalize transition-colors ${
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
            {(selectedDate || query) && (
              <div className="mt-2 flex flex-wrap items-center gap-2 px-1">
                {selectedDate && <Chip label={format(selectedDate, "d MMM yyyy")} onClear={() => setSelectedDate(undefined)} />}
                {query && <Chip label={`"${query}"`} onClear={() => setQuery("")} />}
                <span className="ml-auto text-[11px] tabular-nums text-[hsl(var(--upload-muted))]">
                  {filtered.length} {filtered.length === 1 ? "match" : "matches"}
                </span>
              </div>
            )}
          </div>

          <div className="grid gap-5 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
            {/* LEFT column */}
            <div className="min-w-0 space-y-6">

              {/* SPOTLIGHT — current active */}
              {!searching && active && (
                <section className="upload-panel relative overflow-hidden rounded-lg">
                  <div className="grid gap-0 sm:grid-cols-[1fr_180px]">
                    <div className="p-5 sm:p-6">
                      <div className="flex items-center gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-[hsl(var(--upload-accent))]" />
                        <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--upload-accent))]">
                          Currently live
                        </span>
                      </div>
                      <h2 className="mt-3 font-serif text-2xl font-semibold leading-tight text-[hsl(var(--upload-ink))] sm:text-[28px]">
                        {active.title}
                      </h2>
                      <p className="mt-2 text-xs text-[hsl(var(--upload-muted))]">
                        {format(parseDateOnly(active.arrangement_date), "EEEE, d MMMM yyyy")}
                        {active.uploaded_by_name && <> · {active.uploaded_by_name}</>}
                      </p>
                      <div className="mt-5 flex flex-wrap gap-2">
                        <a
                          href={active.file_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-9 items-center rounded-md bg-[hsl(var(--upload-ink))] px-4 text-xs font-semibold text-[hsl(var(--upload-on-dark))] hover:opacity-90"
                        >
                          Open
                        </a>
                        <button
                          onClick={() => archive(active)}
                          className="inline-flex h-9 items-center rounded-md border border-[hsl(var(--upload-border-strong))] bg-[hsl(var(--upload-panel))] px-4 text-xs font-semibold text-[hsl(var(--upload-ink))] hover:bg-[hsl(var(--upload-soft))]"
                        >
                          Archive
                        </button>
                      </div>
                    </div>
                    <div className="hidden bg-[hsl(var(--upload-soft))] sm:block">
                      <img src={assetUrl(checklistArt)} alt="" className="h-full w-full object-contain p-4" draggable={false} loading="lazy" decoding="async" />
                    </div>
                  </div>
                </section>
              )}

              {/* LIST */}
              {loading ? (
                <div className="upload-panel rounded-lg p-10 text-center text-sm text-[hsl(var(--upload-muted))]">Loading…</div>
              ) : filtered.length === 0 ? (
                <div className="upload-panel overflow-hidden rounded-lg">
                  <div className="relative h-[200px] overflow-hidden sm:h-[240px]">
                    <img src={assetUrl(emptyArt)} alt="" className="h-full w-full object-contain p-4" draggable={false} loading="lazy" decoding="async" />
                  </div>
                  <div className="border-t border-[hsl(var(--upload-border))] p-5 text-center sm:p-6">
                    <p className="font-serif text-lg font-semibold text-[hsl(var(--upload-ink))]">No matches</p>
                    <p className="mt-1 text-xs text-[hsl(var(--upload-muted))]">Try clearing filters or picking another date.</p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Recent */}
                  {recent.length > 0 && (
                    <section>
                      <div className="mb-2 flex items-center gap-3 px-1">
                        <h3 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--upload-muted))]">
                          {searching ? "Results" : "Recent"}
                        </h3>
                        <div className="h-px flex-1 bg-[hsl(var(--upload-border))]" />
                        <span className="text-[11px] tabular-nums text-[hsl(var(--upload-muted))]">{recent.length}</span>
                      </div>
                      <ul className="upload-panel divide-y divide-[hsl(var(--upload-border))] overflow-hidden rounded-lg">
                        {recent.map((it) => (
                          <Row key={it.id} it={it} onActive={() => setActive(it)} onArchive={() => archive(it)} onDelete={() => remove(it)} />
                        ))}
                      </ul>
                    </section>
                  )}

                  {/* Older — accordion by month, collapsed by default */}
                  {olderGroups.length > 0 && (
                    <section className="space-y-2">
                      {!searching && recent.length > 0 && (
                        <div className="mb-1 flex items-center gap-3 px-1">
                          <h3 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--upload-muted))]">
                            Archive
                          </h3>
                          <div className="h-px flex-1 bg-[hsl(var(--upload-border))]" />
                        </div>
                      )}
                      {olderGroups.map(([month, list]) => {
                        const open = openMonths.has(month) || searching;
                        return (
                          <div key={month} className="upload-panel overflow-hidden rounded-lg">
                            <button
                              onClick={() => toggleMonth(month)}
                              className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[hsl(var(--upload-field))] sm:px-5"
                            >
                              <span className="font-serif text-[15px] font-semibold text-[hsl(var(--upload-ink))]">{month}</span>
                              <span className="ml-auto text-[11px] tabular-nums text-[hsl(var(--upload-muted))]">{list.length}</span>
                              <ChevronDown className={`h-4 w-4 text-[hsl(var(--upload-muted))] transition-transform ${open ? "rotate-180" : ""}`} />
                            </button>
                            {open && (
                              <ul className="divide-y divide-[hsl(var(--upload-border))] border-t border-[hsl(var(--upload-border))]">
                                {list.map((it) => (
                                  <Row key={it.id} it={it} onActive={() => setActive(it)} onArchive={() => archive(it)} onDelete={() => remove(it)} />
                                ))}
                              </ul>
                            )}
                          </div>
                        );
                      })}
                    </section>
                  )}
                </>
              )}
            </div>

            {/* RIGHT sidebar — one panel */}
            <aside className="xl:sticky xl:top-6 xl:self-start">
              <div className="upload-panel overflow-hidden rounded-lg">
                <div className="flex items-center justify-between px-4 pt-4 sm:px-5 sm:pt-5">
                  <h2 className="font-serif text-base font-semibold text-[hsl(var(--upload-ink))]">Calendar</h2>
                  {selectedDate && (
                    <button
                      onClick={() => setSelectedDate(undefined)}
                      className="text-[11px] font-semibold text-[hsl(var(--upload-accent))] hover:underline"
                    >
                      reset
                    </button>
                  )}
                </div>
                <div className="p-3 sm:p-4">
                  <Calendar
                    mode="single"
                    selected={selectedDate}
                    onSelect={setSelectedDate}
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
                <div className="grid grid-cols-3 gap-px border-t border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-border))] text-center">
                  <Stat label="Total" value={items.length} />
                  <Stat label="Active" value={items.filter((i) => i.status === "active").length} />
                  <Stat label="Scheduled" value={items.filter((i) => i.status === "scheduled").length} />
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-[hsl(var(--upload-panel))] px-2 py-3">
      <div className="font-serif text-lg font-semibold tabular-nums text-[hsl(var(--upload-ink))]">{value}</div>
      <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-[hsl(var(--upload-muted))]">{label}</div>
    </div>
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

function DateBadge({ date }: { date: Date }) {
  return (
    <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-md bg-[hsl(var(--upload-soft))] leading-none">
      <span className="text-[9px] font-semibold uppercase tracking-wider text-[hsl(var(--upload-muted))]">
        {format(date, "MMM")}
      </span>
      <span className="mt-0.5 font-serif text-base font-semibold text-[hsl(var(--upload-ink))]">
        {format(date, "d")}
      </span>
    </div>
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
  const d = parseDateOnly(it.arrangement_date);
  return (
    <li className="group flex items-center gap-3 px-3 py-3 transition-colors hover:bg-[hsl(var(--upload-field))] sm:gap-4 sm:px-5 sm:py-3.5">
      <DateBadge date={d} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot[it.status] ?? "bg-[hsl(var(--upload-border-strong))]"}`} aria-hidden />
          <h4 className="truncate font-serif text-[14px] font-semibold text-[hsl(var(--upload-ink))] sm:text-[15px]">{it.title}</h4>
        </div>
        <p className="mt-0.5 truncate pl-3.5 text-[11px] text-[hsl(var(--upload-muted))]">
          {format(d, "EEE, d MMM")}
          {it.uploaded_by_name && <> · {it.uploaded_by_name}</>}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity xl:opacity-0 xl:focus-within:opacity-100 xl:group-hover:opacity-100">
        <a
          href={it.file_url}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-md px-2 py-1.5 text-[11px] font-semibold text-[hsl(var(--upload-muted))] hover:bg-[hsl(var(--upload-soft))] hover:text-[hsl(var(--upload-ink))]"
        >
          Open
        </a>
        {it.status !== "active" ? (
          <button
            onClick={onActive}
            className="hidden rounded-md px-2 py-1.5 text-[11px] font-semibold text-[hsl(var(--upload-accent))] hover:bg-[hsl(var(--upload-soft))] sm:inline"
          >
            Activate
          </button>
        ) : (
          <button
            onClick={onArchive}
            className="hidden rounded-md px-2 py-1.5 text-[11px] font-semibold text-[hsl(var(--upload-muted))] hover:bg-[hsl(var(--upload-soft))] hover:text-[hsl(var(--upload-ink))] sm:inline"
          >
            Archive
          </button>
        )}
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <button className="rounded-md px-2 py-1.5 text-[11px] font-semibold text-destructive hover:bg-destructive/10">Delete</button>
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
