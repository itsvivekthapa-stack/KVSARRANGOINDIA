// Phase 6 · M9 — Administration: session, users, org tree, health.
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useV2 } from "@/v2/lib/context";
import { apiRead, PersonRow, OrgUnitRow, SessionHealthRow } from "@/v2/lib/apiRead";
import { V2Shell, PageHeader, Card, CardTitle } from "@/v2/components/V2Layout";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "@/v2/components/StateViews";
import { CheckCircle2, XCircle } from "lucide-react";
import { parseDateOnly } from "@/lib/utils";

export default function AdministrationPage() {
  useDocumentTitle("Administration · v2");
  return (
    <V2Shell title="Administration">
      <Inner />
    </V2Shell>
  );
}

function Inner() {
  const { session, me } = useV2();

  const usersQ = useQuery({
    queryKey: ["v2", "admin", "users"],
    queryFn: async () => {
      const { data, error } = await apiRead()
        .from("v_persons_directory").select("*").limit(500);
      if (error) throw error;
      return (data ?? []) as PersonRow[];
    },
  });

  const orgQ = useQuery({
    queryKey: ["v2", "admin", "org"],
    queryFn: async () => {
      const { data, error } = await apiRead()
        .from("v_orgunits_scoped").select("*").order("depth", { ascending: true });
      if (error) throw error;
      return (data ?? []) as OrgUnitRow[];
    },
  });

  const healthQ = useQuery({
    queryKey: ["v2", "admin", "health", session.session_id],
    queryFn: async () => {
      const { data, error } = await apiRead()
        .from("v_session_health").select("*").eq("session_id", session.session_id);
      if (error) throw error;
      return (data ?? []) as SessionHealthRow[];
    },
  });

  return (
    <>
      <PageHeader
        eyebrow="School configuration"
        title="Administration"
        description="Session metadata, org structure, users, and session-level health."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle>Active session</CardTitle>
          <dl className="space-y-2 text-sm">
            <Row k="Code" v={session.code} />
            <Row k="State" v={<span className="uppercase tracking-wider">{session.state}</span>} />
            {session.starts_on ? (
              <Row k="Starts" v={format(parseDateOnly(session.starts_on), "d MMM yyyy")} />
            ) : null}
            {session.ends_on ? (
              <Row k="Ends" v={format(parseDateOnly(session.ends_on), "d MMM yyyy")} />
            ) : null}
            {session.activated_at ? (
              <Row k="Activated" v={format(new Date(session.activated_at), "d MMM yyyy, HH:mm")} />
            ) : null}
            <Row k="Calendar" v={session.calendar_kind ?? "—"} />
          </dl>
        </Card>

        <Card>
          <CardTitle>Your access</CardTitle>
          <dl className="space-y-2 text-sm">
            <Row k="Person" v={me.person_id?.slice(0, 8) ?? "—"} />
            <Row k="Identity" v={me.identity_status ?? "—"} />
            <Row
              k="Roles"
              v={
                <div className="flex flex-wrap justify-end gap-1">
                  {(me.role_keys ?? []).map((r) => (
                    <span key={r} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">
                      {r}
                    </span>
                  ))}
                </div>
              }
            />
            <Row k="Orgunit scope" v={`${(me.orgunit_scope ?? []).length} unit(s)`} />
          </dl>
        </Card>
      </div>

      <Card className="mt-6">
        <CardTitle aside={<span className="text-xs text-muted-foreground">{orgQ.data?.length ?? 0} units</span>}>
          Organisation structure
        </CardTitle>
        {orgQ.isLoading ? <LoadingBlock /> : orgQ.error ? (
          <ErrorBlock error={orgQ.error as Error} onRetry={() => orgQ.refetch()} />
        ) : (orgQ.data ?? []).length === 0 ? (
          <EmptyBlock title="No organisational units" />
        ) : (
          <ul className="space-y-1">
            {orgQ.data!.map((o) => (
              <li key={o.orgunit_id} className="flex items-center gap-2 text-sm">
                <span className="font-mono text-xs text-muted-foreground" style={{ paddingLeft: `${o.depth * 12}px` }}>
                  {"└"}
                </span>
                <span className="font-semibold text-foreground">{o.name}</span>
                <span className="font-mono text-xs text-muted-foreground">({o.code})</span>
                <span className="ml-auto rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase">{o.status}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle aside={<span className="text-xs text-muted-foreground">{usersQ.data?.length ?? 0} people</span>}>
            Users
          </CardTitle>
          {usersQ.isLoading ? <LoadingBlock /> : usersQ.error ? (
            <ErrorBlock error={usersQ.error as Error} onRetry={() => usersQ.refetch()} />
          ) : (usersQ.data ?? []).length === 0 ? (
            <EmptyBlock title="Directory empty" />
          ) : (
            <ul className="max-h-96 divide-y divide-border overflow-auto rounded-md border border-border">
              {usersQ.data!.map((p) => (
                <li key={p.person_id} className="flex items-center justify-between px-3 py-2 text-sm">
                  <span className="truncate">{p.display_name}</span>
                  <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">
                    {p.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardTitle>Session health</CardTitle>
          {healthQ.isLoading ? <LoadingBlock /> : healthQ.error ? (
            <ErrorBlock error={healthQ.error as Error} onRetry={() => healthQ.refetch()} />
          ) : (healthQ.data ?? []).length === 0 ? (
            <EmptyBlock title="No health data" />
          ) : (
            <ul className="space-y-2">
              {healthQ.data!.map((h) => (
                <li key={h.check_name} className="flex items-start gap-2 rounded-md border border-border px-3 py-2 text-sm">
                  {h.passed ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600" />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 text-destructive" />
                  )}
                  <div>
                    <p className="font-medium">{h.check_name}</p>
                    {h.detail ? <p className="text-xs text-muted-foreground">{h.detail}</p> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-border/40 py-1.5">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="text-foreground">{v}</dd>
    </div>
  );
}
