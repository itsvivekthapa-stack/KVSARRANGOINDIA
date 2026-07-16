import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format, isSameDay } from "date-fns";
import { Search, Pencil } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { logActivity } from "@/lib/activity";
import { useAuth } from "@/lib/auth";
import { AdminLayout } from "@/components/AdminLayout";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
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
  run_id: string | null; edit_count: number; last_edited_by_name: string | null; last_edited_at: string | null;
}

type StatusFilter = "all" | "active" | "scheduled" | "archived";
const PAGE_SIZE = 6;

export default function Arrangements() {
  useDocumentTitle("Arrangements");
  const navigate = useNavigate();
  const { isSuperAdmin } = useAuth();
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [selectedDate, setSelectedDate] = useState<Date | undefined>();
  const [selectedMonth, setSelectedMonth] = useState("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    await publishDueArrangements();
    const { data } = await supabase
      .from("arrangements")
      .select("id,title,status,file_url,file_type,arrangement_date,uploaded_at,uploaded_by_name,scheduled_publish_at,run_id,edit_count,last_edited_by_name,last_edited_at")
      .order("arrangement_date", { ascending: false })
      .order("uploaded_at", { ascending: false });
    setItems((data ?? []) as Item[]);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);
  useArrangementsRealtime(load);
  useEffect(() => { setPage(1); }, [query, selectedDate, selectedMonth, statusFilter]);

  const setActive = async (item: Item) => {
    const { error } = await supabase.from("arrangements").update({ status: "active" }).eq("id", item.id);
    if (error) return toast({ title: "Failed", description: error.message, variant: "destructive" });
    await logActivity("Arrangement set active", item.title);
    toast({ title: "Now active", description: item.title });
    load();
  };

  const archive = async (item: Item) => {
    const { error } = await supabase.from("arrangements").update({ status: "archived" }).eq("id", item.id);
    if (error) return toast({ title: "Failed", description: error.message, variant: "destructive" });
    await logActivity("Arrangement archived", item.title);
    load();
  };

  const remove = async (item: Item) => {
    const { error } = await supabase.from("arrangements").delete().eq("id", item.id);
    if (error) return toast({ title: "Failed", description: error.message, variant: "destructive" });
    try {
      const path = item.file_url.split("/arrangements/")[1];
      if (path) await supabase.storage.from("arrangements").remove([path]);
    } catch {
      // The database row is already deleted; a missing storage file needs no further action.
    }
    await logActivity("Arrangement deleted", item.title);
    toast({ title: "Deleted", description: item.title });
    load();
  };

  const active = useMemo(() => items.find((item) => item.status === "active") ?? null, [items]);
  const months = useMemo(() => Array.from(new Set(items.map((item) => item.arrangement_date.slice(0, 7)))).sort().reverse(), [items]);
  const daysWithItems = useMemo(() => new Set(items.map((item) => item.arrangement_date)), [items]);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (selectedMonth !== "all" && !item.arrangement_date.startsWith(selectedMonth)) return false;
      if (selectedDate && !isSameDay(parseDateOnly(item.arrangement_date), selectedDate)) return false;
      return !needle || `${item.title} ${item.uploaded_by_name ?? ""}`.toLowerCase().includes(needle);
    });
  }, [items, query, selectedDate, selectedMonth, statusFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visibleItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const isFiltering = query.trim() !== "" || !!selectedDate || selectedMonth !== "all" || statusFilter !== "all";
  const selectDate = (date: Date | undefined) => {
    setSelectedDate(date);
    if (date) setSelectedMonth("all");
  };

  return (
    <AdminLayout fullWidth>
      <div className="upload-page relative -mx-4 -mt-4 min-h-full px-3 pb-10 pt-3 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6 lg:-mx-8 lg:-mt-8 lg:px-8 lg:pt-8">
        <div className="mx-auto w-full max-w-[1280px] space-y-4 sm:space-y-6">
          <section className="upload-hero relative h-[190px] overflow-hidden rounded-lg sm:h-[240px] lg:h-[270px]">
            <img
              src={assetUrl(heroArt)}
              alt=""
              className="absolute inset-0 h-full w-full object-cover object-[60%_54%] sm:object-center"
              draggable={false}
              loading="eager"
              decoding="async"
              // @ts-expect-error React 18 expects the browser-native lowercase attribute
              fetchpriority="high"
            />
            <div className="upload-hero-shade absolute inset-0" aria-hidden />
            <div className="relative z-10 flex h-full items-end justify-between gap-4 p-5 sm:p-8 lg:p-9">
              <h1 className="font-serif text-[32px] font-semibold leading-none text-[hsl(var(--upload-on-dark))] sm:text-[46px] lg:text-[52px]">Arrangements</h1>
              <span className="mb-1 font-serif text-2xl font-semibold tabular-nums text-[hsl(var(--upload-on-dark))] sm:text-3xl">{items.length}</span>
            </div>
          </section>

          {active && !isFiltering && (
            <section className="upload-panel relative min-h-[136px] overflow-hidden rounded-lg sm:min-h-[164px]">
              <div className="relative z-10 flex min-h-[136px] w-[62%] flex-col justify-center p-5 sm:min-h-[164px] sm:w-[66%] sm:p-7">
                <span className="mb-2 text-[10px] font-semibold uppercase text-[hsl(var(--upload-accent))]">Live</span>
                <h2 className="truncate font-serif text-xl font-semibold leading-tight text-[hsl(var(--upload-ink))] sm:text-2xl">{active.title}</h2>
                <div className="mt-3 flex items-center gap-4 text-xs font-semibold">
                  <span className="text-[hsl(var(--upload-muted))]">{format(parseDateOnly(active.arrangement_date), "d MMM yyyy")}</span>
                  <a href={active.file_url} target="_blank" rel="noopener noreferrer" className="text-[hsl(var(--upload-accent))] hover:underline">Open →</a>
                </div>
              </div>
              <div className="absolute inset-y-0 right-0 w-[44%] bg-[hsl(var(--upload-soft))] sm:w-[38%]">
                <img src={assetUrl(checklistArt)} alt="" className="h-full w-full object-contain p-2 sm:p-3" draggable={false} loading="eager" decoding="async" />
              </div>
            </section>
          )}

          <div className="grid gap-4 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
            <section className="upload-panel min-w-0 overflow-hidden rounded-lg">
              <div className="arrangement-toolbar grid gap-2 border-b border-[hsl(var(--upload-border))] p-3 sm:items-center sm:p-4">
                <label className="relative block min-w-0">
                  <span className="sr-only">Search arrangements</span>
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[hsl(var(--upload-muted))]" />
                  <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" className="h-10 rounded-md border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-field))] pl-9 text-sm text-[hsl(var(--upload-ink))] focus-visible:ring-[hsl(var(--upload-accent))]/30" />
                </label>

                <div className="arrangement-selects grid grid-cols-2 gap-2">
                  <select aria-label="Month" value={selectedMonth} onChange={(event) => { setSelectedMonth(event.target.value); setSelectedDate(undefined); }} className="h-10 min-w-0 rounded-md border border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-field))] px-3 text-xs font-semibold text-[hsl(var(--upload-ink))] outline-none focus:border-[hsl(var(--upload-accent))]">
                    <option value="all">All dates</option>
                    {months.map((month) => <option key={month} value={month}>{format(parseDateOnly(`${month}-01`), "MMM yyyy")}</option>)}
                  </select>
                  <select aria-label="Status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)} className="h-10 min-w-0 rounded-md border border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-field))] px-3 text-xs font-semibold capitalize text-[hsl(var(--upload-ink))] outline-none focus:border-[hsl(var(--upload-accent))]">
                    <option value="all">All status</option>
                    <option value="active">Active</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>

                <Popover>
                  <PopoverTrigger asChild>
                    <button className="hidden h-10 rounded-md border border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-field))] px-3 text-xs font-semibold text-[hsl(var(--upload-ink))] hover:bg-[hsl(var(--upload-soft))] sm:block xl:hidden">{selectedDate ? format(selectedDate, "d MMM") : "Calendar"}</button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-[320px] border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-panel))] p-3">
                    <ArrangementCalendar selectedDate={selectedDate} onSelect={selectDate} daysWithItems={daysWithItems} />
                  </PopoverContent>
                </Popover>
              </div>

              {selectedDate && <button onClick={() => setSelectedDate(undefined)} className="mx-3 mt-3 text-xs font-semibold text-[hsl(var(--upload-accent))] hover:underline sm:mx-4">{format(selectedDate, "d MMM yyyy")} ×</button>}

              {loading ? (
                <div className="flex h-[420px] items-center justify-center text-sm text-[hsl(var(--upload-muted))]">Loading…</div>
              ) : visibleItems.length === 0 ? (
                <div className="flex h-[420px] flex-col items-center justify-center p-6 text-center">
                  <img src={assetUrl(emptyArt)} alt="" className="h-[250px] w-full max-w-[360px] object-contain" draggable={false} loading="lazy" decoding="async" />
                  <h2 className="font-serif text-xl font-semibold text-[hsl(var(--upload-ink))]">No arrangements</h2>
                </div>
              ) : (
                <ul className="divide-y divide-[hsl(var(--upload-border))]">
                  {visibleItems.map((item) => <ArrangementRow key={item.id} item={item} isSuperAdmin={isSuperAdmin} onEdit={() => navigate(`/admin/arrangements/${item.id}/draft`)} onActive={() => setActive(item)} onArchive={() => archive(item)} onDelete={() => remove(item)} />)}
                </ul>
              )}

              {!loading && filtered.length > 0 && (
                <div className="flex h-14 items-center justify-between border-t border-[hsl(var(--upload-border))] px-4">
                  <span className="text-xs tabular-nums text-[hsl(var(--upload-muted))]">{filtered.length} total</span>
                  <div className="flex items-center gap-2">
                    <button aria-label="Previous page" disabled={page === 1} onClick={() => setPage((value) => value - 1)} className="h-8 w-8 rounded-md border border-[hsl(var(--upload-border))] text-sm text-[hsl(var(--upload-ink))] disabled:opacity-30">←</button>
                    <span className="min-w-[42px] text-center text-xs tabular-nums text-[hsl(var(--upload-muted))]">{page} / {pageCount}</span>
                    <button aria-label="Next page" disabled={page === pageCount} onClick={() => setPage((value) => value + 1)} className="h-8 w-8 rounded-md border border-[hsl(var(--upload-border))] text-sm text-[hsl(var(--upload-ink))] disabled:opacity-30">→</button>
                  </div>
                </div>
              )}
            </section>

            <aside className="hidden xl:block xl:sticky xl:top-6 xl:self-start">
              <div className="upload-panel overflow-hidden rounded-lg">
                <div className="relative h-[150px] bg-[hsl(var(--upload-soft))]">
                  <img src={assetUrl(calendarArt)} alt="" className="absolute inset-0 h-full w-full object-contain p-2" draggable={false} loading="lazy" decoding="async" />
                </div>
                <div className="border-t border-[hsl(var(--upload-border))] p-4">
                  <ArrangementCalendar selectedDate={selectedDate} onSelect={selectDate} daysWithItems={daysWithItems} />
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

function ArrangementCalendar({ selectedDate, onSelect, daysWithItems }: { selectedDate: Date | undefined; onSelect: (date: Date | undefined) => void; daysWithItems: Set<string> }) {
  return (
    <Calendar
      mode="single"
      selected={selectedDate}
      onSelect={onSelect}
      modifiers={{ hasItem: (date) => daysWithItems.has(format(date, "yyyy-MM-dd")) }}
      modifiersClassNames={{ hasItem: "font-semibold underline decoration-[hsl(var(--upload-accent))] decoration-2 underline-offset-4" }}
      className="w-full p-0"
      classNames={{
        months: "flex flex-col w-full", month: "space-y-3 w-full", table: "w-full border-collapse", head_row: "grid grid-cols-7 w-full",
        head_cell: "text-[hsl(var(--upload-muted))] font-semibold uppercase text-[0.62rem] text-center py-1", row: "grid grid-cols-7 w-full mt-1",
        cell: "relative p-0 text-center aspect-square", day: "mx-auto h-9 w-9 rounded-md p-0 font-normal text-sm inline-flex items-center justify-center hover:bg-[hsl(var(--upload-soft))] aria-selected:opacity-100",
        day_selected: "bg-[hsl(var(--upload-accent))] text-[hsl(var(--upload-on-dark))] hover:bg-[hsl(var(--upload-accent))] hover:text-[hsl(var(--upload-on-dark))]",
        day_today: "ring-1 ring-[hsl(var(--upload-accent))]", day_outside: "text-[hsl(var(--upload-muted))]/40", day_disabled: "text-[hsl(var(--upload-muted))]/40", day_hidden: "invisible",
      }}
    />
  );
}

function ArrangementRow({ item, isSuperAdmin, onEdit, onActive, onArchive, onDelete }: { item: Item; isSuperAdmin: boolean; onEdit: () => void; onActive: () => void; onArchive: () => void; onDelete: () => void }) {
  const date = parseDateOnly(item.arrangement_date);
  const editable = isSuperAdmin && !!item.run_id;
  return (
    <li className="arrangement-row group grid min-h-[72px] items-center gap-3 px-3 py-2.5 transition-colors hover:bg-[hsl(var(--upload-field))] sm:min-h-[78px] sm:px-5">
      <div className="flex h-11 w-11 flex-col items-center justify-center rounded-md bg-[hsl(var(--upload-soft))] leading-none">
        <span className="text-[9px] font-semibold uppercase text-[hsl(var(--upload-muted))]">{format(date, "MMM")}</span>
        <span className="mt-1 font-serif text-base font-semibold text-[hsl(var(--upload-ink))]">{format(date, "d")}</span>
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <a href={item.file_url} target="_blank" rel="noopener noreferrer" className="block truncate font-serif text-[15px] font-semibold text-[hsl(var(--upload-ink))] hover:underline sm:text-base">{item.title}</a>
          {item.edit_count > 0 && (
            <TooltipProvider delayDuration={120}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-amber-700">Edited {item.edit_count}×</span>
                </TooltipTrigger>
                <TooltipContent side="top" className="text-[11px]">
                  Last edited by {item.last_edited_by_name ?? "—"}
                  {item.last_edited_at && ` · ${format(new Date(item.last_edited_at), "d MMM, HH:mm")}`}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>
        <span className="mt-1 block truncate text-[11px] capitalize text-[hsl(var(--upload-muted))]">
          {item.status}{item.uploaded_by_name && ` · Uploaded by ${item.uploaded_by_name}`}
        </span>
      </div>
      <span className="hidden text-xs text-[hsl(var(--upload-muted))] sm:block">{format(date, "EEE, d MMM")}</span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><button aria-label={`Actions for ${item.title}`} className="h-9 min-w-9 rounded-md px-2 text-base font-semibold text-[hsl(var(--upload-muted))] hover:bg-[hsl(var(--upload-soft))] hover:text-[hsl(var(--upload-ink))]">•••</button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-panel))] text-[hsl(var(--upload-ink))]">
          <DropdownMenuItem asChild><a href={item.file_url} target="_blank" rel="noopener noreferrer">Open</a></DropdownMenuItem>
          {isSuperAdmin && (
            <TooltipProvider delayDuration={120}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div>
                    <DropdownMenuItem
                      onSelect={(e) => { if (!editable) { e.preventDefault(); return; } onEdit(); }}
                      disabled={!editable}
                      className="gap-2"
                    >
                      <Pencil className="h-3.5 w-3.5" /> Edit as draft
                    </DropdownMenuItem>
                  </div>
                </TooltipTrigger>
                {!editable && (
                  <TooltipContent side="left" className="text-[11px] max-w-[220px]">
                    No structured data — this arrangement was uploaded manually or created before drafts were enabled.
                  </TooltipContent>
                )}
              </Tooltip>
            </TooltipProvider>
          )}
          {item.status === "active" ? <DropdownMenuItem onSelect={onArchive}>Archive</DropdownMenuItem> : <DropdownMenuItem onSelect={onActive}>Set active</DropdownMenuItem>}
          <AlertDialog>
            <AlertDialogTrigger asChild><DropdownMenuItem onSelect={(event) => event.preventDefault()} className="text-destructive focus:text-destructive">Delete</DropdownMenuItem></AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader><AlertDialogTitle>Delete arrangement?</AlertDialogTitle><AlertDialogDescription>This permanently removes “{item.title}”.</AlertDialogDescription></AlertDialogHeader>
              <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={onDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction></AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}