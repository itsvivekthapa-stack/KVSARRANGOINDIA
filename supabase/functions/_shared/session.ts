// M3 — Session Lifecycle shared helpers.
// Body parsers + tenant-scoped session-id verifier. Defense in depth over RLS.

import { ContextError } from "./errors.ts";
import type { RequestContext } from "./context.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function assertUuid(value: unknown, field: string): string {
  if (typeof value !== "string" || !UUID_RE.test(value)) {
    throw new ContextError("INVALID_INPUT", { field, reason: "must be a uuid" });
  }
  return value;
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  if (req.method === "GET") return {};
  const text = await req.text();
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new ContextError("INVALID_INPUT", { reason: "body must be a JSON object" });
    }
    return parsed as Record<string, unknown>;
  } catch (e) {
    if (e instanceof ContextError) throw e;
    throw new ContextError("INVALID_INPUT", { reason: "invalid JSON body" });
  }
}

/**
 * Verify the given session id belongs to the caller's tenant and is visible
 * under RLS. Returns the row on success; throws SESSION_NOT_FOUND otherwise.
 */
export async function verifySessionInTenant(
  ctx: RequestContext,
  sessionId: string,
): Promise<{ id: string; tenant_id: string; orgunit_id: string; state: string; code: string; rollover_from_session_id: string | null; rollover_finalized_at: string | null }> {
  const { data, error } = await ctx.db
    .schema("academic")
    .from("sessions")
    .select("id, tenant_id, orgunit_id, state, code, rollover_from_session_id, rollover_finalized_at")
    .eq("id", sessionId)
    .maybeSingle();
  if (error) {
    throw new ContextError("INTERNAL", { where: "session_lookup", hint: error.message });
  }
  if (!data) throw new ContextError("SESSION_NOT_FOUND", { session_id: sessionId });
  if (data.tenant_id !== ctx.tenantId) {
    // Should be impossible under RLS, but belt-and-braces per ADR-012.
    throw new ContextError("SESSION_NOT_FOUND", { session_id: sessionId });
  }
  return data;
}

/**
 * Translate a Postgres error raised by academic.* SECURITY DEFINER RPCs
 * into the stable API error catalogue.
 */
export function mapRolloverError(err: { code?: string; message?: string } | null | undefined): never {
  const code = err?.code ?? "";
  const msg = (err?.message ?? "").toLowerCase();
  if (code === "42501") {
    throw new ContextError("CAPABILITY_DENIED", { hint: err?.message });
  }
  if (code === "P0002" || msg.includes("not found")) {
    throw new ContextError("SESSION_NOT_FOUND", { hint: err?.message });
  }
  if (msg.includes("health check failed")) {
    throw new ContextError("SESSION_HEALTH_FAILED", { hint: err?.message });
  }
  if (code === "22023") {
    throw new ContextError("SESSION_STATE_INVALID", { hint: err?.message });
  }
  throw new ContextError("INTERNAL", { hint: err?.message });
}
