// Phase 6 · M1 — thin Edge Function invoker.
// All v2 writes and non-view reads go through Supabase Edge Functions per the
// frozen Phase 5 architecture. This wrapper standardises correlation ids,
// auth propagation, and error normalisation so screens never talk to fetch
// directly.
import { supabase } from "@/integrations/supabase/client";

export interface EdgeError extends Error {
  code: string;
  status: number;
  correlationId?: string;
  details?: unknown;
}

function makeError(code: string, message: string, status: number, extras?: Partial<EdgeError>): EdgeError {
  const err = new Error(message) as EdgeError;
  err.code = code;
  err.status = status;
  Object.assign(err, extras);
  return err;
}

/**
 * Invoke a v2 Edge Function. Throws EdgeError on non-2xx or transport failure.
 * The correlation id is generated per call and attached so we can trace a
 * single user action across audit.events without depending on browser storage.
 */
export async function invokeEdge<T = unknown>(
  name: string,
  body?: Record<string, unknown> | undefined,
  init?: { method?: "GET" | "POST"; signal?: AbortSignal },
): Promise<T> {
  const correlationId = crypto.randomUUID();
  try {
    const { data, error } = await supabase.functions.invoke(name, {
      body,
      method: init?.method ?? "POST",
      headers: { "x-correlation-id": correlationId },
    });
    if (error) {
      // supabase-js wraps HTTP errors; try to extract structured body.
      const anyErr = error as unknown as { context?: Response; message?: string };
      let payload: any = null;
      try {
        payload = await anyErr.context?.clone().json();
      } catch { /* non-JSON body */ }
      throw makeError(
        payload?.code ?? "EDGE_ERROR",
        payload?.message ?? anyErr.message ?? "Edge function failed",
        anyErr.context?.status ?? 500,
        { correlationId, details: payload },
      );
    }
    return data as T;
  } catch (e) {
    if ((e as EdgeError).code) throw e;
    throw makeError("NETWORK_ERROR", (e as Error).message ?? "Network failure", 0, { correlationId });
  }
}
