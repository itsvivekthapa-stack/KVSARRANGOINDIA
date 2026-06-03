import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Download, CalendarDays, Calendar, Inbox } from "lucide-react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

interface Arrangement {
  id: string;
  title: string;
  file_url: string;
  file_type: string;
  status: string;
  notes: string | null;
  arrangement_date: string;
  uploaded_at: string;
  uploaded_by_name: string | null;
}

export default function Student() {
  const [active, setActive] = useState<Arrangement | null>(null);
  const [previous, setPrevious] = useState<Arrangement[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("arrangements")
        .select("*")
        .order("uploaded_at", { ascending: false })
        .limit(50);
      const list = (data ?? []) as Arrangement[];
      setActive(list.find((a) => a.status === "active") ?? null);
      setPrevious(list.filter((a) => a.status !== "active"));
      setLoading(false);
    })();
  }, []);

  return (
    <div className="min-h-dvh flex flex-col bg-background overflow-x-hidden">
      <SiteHeader variant="student" />

      <main className="flex-1 container py-6 sm:py-10 animate-fade-in">
        {/* Section heading — web-app style */}
        <div className="mb-6 sm:mb-8 flex items-end justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.2em] text-primary font-semibold mb-1.5">
              Arrangement
            </p>
            <h1 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-semibold leading-tight">
              {active
                ? format(new Date(active.arrangement_date), "EEEE, d MMMM yyyy")
                : "No arrangement today"}
            </h1>
          </div>
          {active && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success/10 text-success text-xs font-medium uppercase tracking-wider">
              <span className="h-1.5 w-1.5 rounded-full bg-success" />
              Live
            </span>
          )}
        </div>

        {loading ? (
          <Skeleton className="h-[420px] w-full rounded-md" />
        ) : active ? (
          <ActiveArrangementCard a={active} />
        ) : (
          <EmptyState />
        )}

        {/* Previous */}
        <div className="mt-16 sm:mt-20">
          <div className="flex items-end justify-between mb-6">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground font-medium mb-2">
                Archive
              </p>
              <h2 className="font-serif text-2xl sm:text-3xl font-semibold">
                Previous arrangements
              </h2>
            </div>
            <p className="text-sm text-muted-foreground hidden sm:block">
              {previous.length} {previous.length === 1 ? "record" : "records"}
            </p>
          </div>

          {previous.length === 0 ? (
            <p className="text-muted-foreground text-sm py-8">No previous arrangements yet.</p>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {previous.map((a) => (
                <PreviousCard key={a.id} a={a} />
              ))}
            </div>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function ActiveArrangementCard({ a }: { a: Arrangement }) {
  const isImage = a.file_type.startsWith("image/");
  return (
    <article className="institutional-card overflow-hidden">
      <div className="grid lg:grid-cols-5">
        {/* Preview */}
        <div className="lg:col-span-3 bg-muted/40 border-b lg:border-b-0 lg:border-r border-border flex items-center justify-center min-h-[320px] sm:min-h-[460px] p-4">
          {isImage ? (
            <img src={a.file_url} alt={a.title} className="max-h-[560px] w-auto object-contain rounded-sm shadow-institutional" />
          ) : (
            <iframe
              src={`${a.file_url}#view=FitH&toolbar=0`}
              title={a.title}
              className="w-full h-[460px] sm:h-[560px] rounded-sm bg-white shadow-institutional border border-border"
            />
          )}
        </div>
        {/* Meta */}
        <div className="lg:col-span-2 p-7 sm:p-9 flex flex-col">
          <span className="inline-flex items-center self-start gap-1.5 px-2.5 py-1 rounded-full bg-success/10 text-success text-xs font-medium uppercase tracking-wider mb-5">
            <span className="h-1.5 w-1.5 rounded-full bg-success" />
            Active
          </span>
          <h3 className="font-serif text-2xl sm:text-3xl font-semibold leading-tight mb-3">
            {a.title}
          </h3>
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-4">
            <Calendar className="h-4 w-4" />
            {format(new Date(a.arrangement_date), "EEEE, d MMMM yyyy")}
          </div>
          {a.notes && (
            <p className="text-sm text-foreground/80 leading-relaxed mb-6 border-l-2 border-accent pl-3">
              {a.notes}
            </p>
          )}
          <div className="mt-auto pt-6 border-t border-border">
            <Button asChild size="lg" className="w-full gap-2">
              <a href={a.file_url} target="_blank" rel="noopener noreferrer" download>
                <Download className="h-4 w-4" />
                Download arrangement
              </a>
            </Button>
            {a.uploaded_by_name && (
              <p className="text-xs text-muted-foreground mt-3 text-center">
                Issued by {a.uploaded_by_name}
              </p>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

function PreviousCard({ a }: { a: Arrangement }) {
  return (
    <a
      href={a.file_url}
      target="_blank"
      rel="noopener noreferrer"
      className="institutional-card p-5 hover:shadow-elevated transition-all hover:-translate-y-0.5 focus-ring block group"
    >
      <div className="flex items-start gap-4">
        <div className="h-11 w-11 rounded-md bg-primary-soft text-primary flex items-center justify-center shrink-0">
          <FileText className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="font-medium text-sm sm:text-base truncate group-hover:text-primary transition-colors">
            {a.title}
          </h4>
          <p className="text-xs text-muted-foreground mt-1">
            {format(new Date(a.arrangement_date), "d MMM yyyy")}
          </p>
        </div>
      </div>
    </a>
  );
}

function EmptyState() {
  return (
    <div className="institutional-card p-12 sm:p-16 text-center">
      <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center mx-auto mb-5">
        <Archive className="h-7 w-7 text-muted-foreground" />
      </div>
      <h3 className="font-serif text-xl font-semibold mb-2">No arrangement published yet</h3>
      <p className="text-muted-foreground text-sm">
        Today's arrangement will appear here once issued by the school office.
      </p>
    </div>
  );
}
