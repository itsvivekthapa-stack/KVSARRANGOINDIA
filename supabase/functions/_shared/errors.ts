// M1 — Shared error shape and code enum for all Phase-5 Edge Functions.
// Stable across API versions. See docs/v2/api/errors.md.

export const ERROR_CODES = {
  AUTH_MISSING: { http: 401, message: "Authentication required" },
  AUTH_EXPIRED: { http: 401, message: "Authentication expired" },
  AUTH_INVALID: { http: 401, message: "Authentication invalid" },
  CONTEXT_NO_IDENTITY: { http: 403, message: "No canonical identity for this user" },
  CONTEXT_DISABLED_USER: { http: 403, message: "User is not active" },
  CONTEXT_NO_ACTIVE_SESSION: { http: 409, message: "Tenant has no active academic session" },
  CONTEXT_AMBIGUOUS: { http: 409, message: "Caller context is ambiguous" },
  CAPABILITY_DENIED: { http: 403, message: "Capability denied" },
  METHOD_NOT_ALLOWED: { http: 405, message: "Method not allowed" },
  INVALID_INPUT: { http: 400, message: "Invalid input" },
  SESSION_NOT_FOUND: { http: 404, message: "Session not found" },
  SESSION_STATE_INVALID: { http: 409, message: "Session state does not permit this transition" },
  SESSION_HEALTH_FAILED: { http: 409, message: "Session health check failed" },
  INTERNAL: { http: 500, message: "Internal error" },
} as const;


export type ErrorCode = keyof typeof ERROR_CODES;

export interface ErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    details?: Record<string, unknown>;
    correlation_id: string;
  };
}

export class ContextError extends Error {
  constructor(
    public readonly code: ErrorCode,
    public readonly details?: Record<string, unknown>,
  ) {
    super(ERROR_CODES[code].message);
  }
}

export function errorResponse(
  code: ErrorCode,
  correlationId: string,
  details?: Record<string, unknown>,
  extraHeaders: Record<string, string> = {},
): Response {
  const spec = ERROR_CODES[code];
  const body: ErrorBody = {
    error: { code, message: spec.message, details, correlation_id: correlationId },
  };
  return new Response(JSON.stringify(body), {
    status: spec.http,
    headers: {
      "Content-Type": "application/json",
      "X-Correlation-Id": correlationId,
      ...extraHeaders,
    },
  });
}
