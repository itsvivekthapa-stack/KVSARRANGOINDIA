// M1 — Context & Auth Middleware.
// The single authoritative entry pipeline for every Phase-5 Edge Function.
//
// Responsibilities:
//   1. Authenticate the caller (JWT → auth user).
//   2. Resolve canonical context via platform.resolve_request_context (SECURITY DEFINER).
//   3. Attach a correlation id and structured logger.
//   4. Fail closed on any missing/invalid/ambiguous context.
//   5. Provide defense-in-depth requireCapability() — never the sole gate.
//
// Design contract:
//   - ContextService is the ONLY component allowed to resolve tenant/session/orgunit/role.
//   - Client-supplied tenant/session/orgunit headers or body fields are IGNORED here.
//   - No shared mutable state; every call produces a fresh RequestContext.

import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { ContextError, errorResponse, ErrorCode } from "./errors.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

export const API_VERSION = "v1";
export const SCHEMA_VERSION = "1.0.0";

export interface RequestContext {
  correlationId: string;
  authUserId: string;
  personId: string;
  tenantId: string;
  sessionId: string | null;
  orgunitScope: string[]; // ltree paths as text
  roleKeys: string[];
  /** Per-request Supabase client bound to the caller's JWT (RLS-enforced). */
  db: SupabaseClient;
  /** Service-role client for narrowly-scoped audit/resolver work only. */
  admin: SupabaseClient;
  log: (event: string, extra?: Record<string, unknown>) => void;
}

function newCorrelationId(): string {
  // uuid v4 is sufficient for correlation; the audit backbone still assigns its own monotonic sequence.
  return crypto.randomUUID();
}

function makeLogger(correlationId: string, endpoint: string) {
  return (event: string, extra: Record<string, unknown> = {}) => {
    // Structured single-line JSON for downstream log ingestion.
    console.log(JSON.stringify({
      ts: new Date().toISOString(),
      correlation_id: correlationId,
      endpoint,
      event,
      ...extra,
    }));
  };
}

/**
 * Resolve canonical caller context. Throws ContextError on any failure.
 * Does NOT trust client-supplied tenant/session/orgunit.
 */
async function resolveContext(
  authToken: string,
  correlationId: string,
  endpoint: string,
): Promise<RequestContext> {
  // Per-request user client — Authorization header attaches the JWT so RLS uses auth.uid().
  const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${authToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Validate the JWT against the auth server (never trust getSession alone).
  const { data: userRes, error: userErr } = await db.auth.getUser(authToken);
  if (userErr || !userRes?.user) {
    // Distinguish expired vs invalid where possible.
    const msg = (userErr?.message ?? "").toLowerCase();
    const code: ErrorCode = msg.includes("expired")
      ? "AUTH_EXPIRED"
      : msg.includes("jwt") || msg.includes("token")
      ? "AUTH_INVALID"
      : "AUTH_MISSING";
    throw new ContextError(code, { hint: userErr?.message });
  }
  const authUserId = userRes.user.id;

  // Use service-role client purely to invoke the SECURITY DEFINER resolver.
  // The resolver itself is tenant-pinned by identity.identities.auth_user_id.
  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await admin.schema("platform")
    .rpc("resolve_request_context", { _auth_uid: authUserId });

  if (error) {
    throw new ContextError("INTERNAL", { where: "resolve_request_context", hint: error.message });
  }
  const rows = (data ?? []) as Array<{
    person_id: string;
    tenant_id: string;
    session_id: string | null;
    orgunit_scope: string[];
    role_keys: string[];
    identity_status: string;
  }>;

  if (rows.length === 0) throw new ContextError("CONTEXT_NO_IDENTITY");
  if (rows.length > 1) throw new ContextError("CONTEXT_AMBIGUOUS", { count: rows.length });

  const row = rows[0];
  if (row.identity_status !== "active") {
    throw new ContextError("CONTEXT_DISABLED_USER", { status: row.identity_status });
  }
  // session_id may be null only for endpoints that opt out (M3 admin bootstrap).
  // withContext enforces the default: session required.

  const log = makeLogger(correlationId, endpoint);

  return {
    correlationId,
    authUserId,
    personId: row.person_id,
    tenantId: row.tenant_id,
    sessionId: row.session_id,
    orgunitScope: row.orgunit_scope ?? [],
    roleKeys: row.role_keys ?? [],
    db,
    admin,
    log,
  };
}

export interface WithContextOptions {
  endpoint: string;
  /** Set true only for endpoints that legitimately operate without an active session (rare). */
  allowNoSession?: boolean;
  /** Optional required capability keys (defense in depth). */
  requireCapabilities?: string[];
  /** HTTP methods allowed. Defaults to GET + POST. */
  methods?: string[];
}

export type Handler = (ctx: RequestContext, req: Request) => Promise<Response>;

/**
 * Wrap every Edge Function handler with the canonical auth + context pipeline.
 * Any handler that skips withContext is a bug and must fail code review.
 */
export function withContext(opts: WithContextOptions, handler: Handler) {
  const allowedMethods = opts.methods ?? ["GET", "POST", "OPTIONS"];

  return async (req: Request): Promise<Response> => {
    const correlationId = req.headers.get("X-Correlation-Id") ?? newCorrelationId();
    const boot = makeLogger(correlationId, opts.endpoint);
    const startedAt = Date.now();

    // CORS preflight — no auth required.
    if (req.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders(correlationId),
      });
    }
    if (!allowedMethods.includes(req.method)) {
      return errorResponse("METHOD_NOT_ALLOWED", correlationId, { method: req.method }, corsHeaders(correlationId));
    }

    try {
      const authHeader = req.headers.get("Authorization") ?? "";
      const token = authHeader.startsWith("Bearer ") ? authHeader.slice("Bearer ".length) : "";
      if (!token) throw new ContextError("AUTH_MISSING");

      const ctx = await resolveContext(token, correlationId, opts.endpoint);

      if (!opts.allowNoSession && ctx.sessionId === null) {
        throw new ContextError("CONTEXT_NO_ACTIVE_SESSION", { tenant_id: ctx.tenantId });
      }

      if (opts.requireCapabilities?.length) {
        // Defense in depth: consult platform.role_capabilities for role→capability mapping.
        const { data: grants, error } = await ctx.admin.schema("platform")
          .from("role_capabilities")
          .select("capability_key")
          .in("role_key", ctx.roleKeys);
        if (error) throw new ContextError("INTERNAL", { where: "role_capabilities", hint: error.message });
        const held = new Set((grants ?? []).map((g: { capability_key: string }) => g.capability_key));
        const missing = opts.requireCapabilities.filter((c) => !held.has(c));
        if (missing.length > 0) {
          ctx.log("capability_denied", { missing });
          throw new ContextError("CAPABILITY_DENIED", { missing });
        }
      }


      ctx.log("request_start", {
        method: req.method,
        person_id: ctx.personId,
        tenant_id: ctx.tenantId,
        session_id: ctx.sessionId,
        role_count: ctx.roleKeys.length,
      });

      const res = await handler(ctx, req);
      const withHeaders = withStandardHeaders(res, correlationId);
      ctx.log("request_end", { status: withHeaders.status, duration_ms: Date.now() - startedAt });
      return withHeaders;
    } catch (err) {
      if (err instanceof ContextError) {
        boot("request_error", { code: err.code, details: err.details, duration_ms: Date.now() - startedAt });
        return errorResponse(err.code, correlationId, err.details, corsHeaders(correlationId));
      }
      boot("request_unhandled", {
        message: err instanceof Error ? err.message : String(err),
        duration_ms: Date.now() - startedAt,
      });
      return errorResponse("INTERNAL", correlationId, undefined, corsHeaders(correlationId));
    }
  };
}

export function corsHeaders(correlationId: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-correlation-id",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "X-Correlation-Id": correlationId,
    "X-API-Version": API_VERSION,
    "X-Schema-Version": SCHEMA_VERSION,
  };
}

function withStandardHeaders(res: Response, correlationId: string): Response {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(corsHeaders(correlationId))) headers.set(k, v);
  return new Response(res.body, { status: res.status, headers });
}

export function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
}
