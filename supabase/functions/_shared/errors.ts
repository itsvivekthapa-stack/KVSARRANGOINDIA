// Shared error shape and code enum for all Phase-5 Edge Functions.
// Stable across API versions. See docs/v2/api/errors.md.

export const ERROR_CODES = {
  // M1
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
  INTERNAL: { http: 500, message: "Internal error" },
  // M3
  SESSION_NOT_FOUND: { http: 404, message: "Session not found" },
  SESSION_STATE_INVALID: { http: 409, message: "Session state does not permit this transition" },
  SESSION_HEALTH_FAILED: { http: 409, message: "Session health check failed" },
  // M4
  INGESTION_REQUEST_INVALID: { http: 400, message: "Ingestion request invalid" },
  INGESTION_ARTIFACT_MISSING: { http: 400, message: "Artifact reference missing or unreadable" },
  INGESTION_DUPLICATE_IN_FLIGHT: { http: 202, message: "Ingestion request already in flight" },
  INGESTION_PROVIDER_TIMEOUT: { http: 504, message: "AI provider timed out" },
  INGESTION_PROVIDER_UNAVAILABLE: { http: 502, message: "AI provider unavailable" },
  INGESTION_PROVIDER_RATE_LIMITED: { http: 429, message: "AI provider rate limited" },
  INGESTION_PROVIDER_MALFORMED: { http: 502, message: "AI provider returned malformed response" },
  INGESTION_CANDIDATE_NOT_FOUND: { http: 404, message: "Candidate not found" },
  INGESTION_BATCH_NOT_CANCELLABLE: { http: 409, message: "Batch is not in a cancellable state" },
  INGESTION_CONFIG_INVALID: { http: 500, message: "Ingestion provider configuration invalid" },
  // M5
  INGESTION_BATCH_NOT_FOUND: { http: 404, message: "Ingestion batch not found" },
  INGESTION_BATCH_NOT_VALIDATABLE: { http: 409, message: "Batch has no candidates awaiting validation" },
  INGESTION_CANDIDATE_NOT_REVIEWABLE: { http: 409, message: "Candidate is not in a reviewable state" },
  INGESTION_CANDIDATE_HAS_ERRORS: { http: 409, message: "Candidate has unresolved error findings" },
  INGESTION_ALREADY_REVIEWED: { http: 409, message: "Candidate already has a review action" },
  INGESTION_ALREADY_PROMOTED: { http: 200, message: "Candidate already promoted" },
  INGESTION_PROMOTION_UNSUPPORTED: { http: 400, message: "Promotion not supported for this candidate type" },
  INGESTION_SESSION_NOT_MUTABLE: { http: 409, message: "Session is not in a mutable state" },
  INGESTION_CORRECTION_REQUIRED: { http: 400, message: "Correction payload required for corrected action" },
  INGESTION_CANDIDATE_NOT_ACCEPTED: { http: 409, message: "Candidate has not been accepted" },
  // M6
  ARRANGEMENT_SESSION_NOT_MUTABLE: { http: 409, message: "Session is not in a mutable state for arrangement generation" },
  ARRANGEMENT_INPUT_INVALID: { http: 400, message: "Arrangement input invalid" },
  ARRANGEMENT_NO_CANDIDATE_TEACHERS: { http: 409, message: "Engine produced zero assignments" },
  ARRANGEMENT_ENGINE_FAILURE: { http: 500, message: "Arrangement engine failure" },
  ARRANGEMENT_RUN_NOT_FOUND: { http: 404, message: "Arrangement run not found" },
  // M7
  ARRANGEMENT_RUN_NOT_PUBLISHABLE: { http: 409, message: "Run has no draft rows to publish" },
  ARRANGEMENT_STALE_INPUT: { http: 409, message: "Canonical inputs changed since generation" },
  ARRANGEMENT_CAP_EXCEEDED: { http: 409, message: "Weekly substitution cap exceeded" },
  ARRANGEMENT_SCHEDULE_IN_PAST: { http: 400, message: "Scheduled publish time must be in the future" },
  ARRANGEMENT_NOT_SCHEDULABLE: { http: 409, message: "Arrangement cannot be scheduled" },
  // M9
  EXPORT_RUN_NOT_PUBLISHED: { http: 409, message: "Run must be published before export" },
  EXPORT_RENDER_FAILURE: { http: 500, message: "PDF renderer failed" },
  EXPORT_STORAGE_FAILURE: { http: 502, message: "Export storage upload failed" },
  EXPORT_NOT_FOUND: { http: 404, message: "Export not found" },
  NOTIFICATION_NOT_FOUND: { http: 404, message: "Notification not found" },
  // M10
  SHADOW_RUN_INVALID: { http: 400, message: "Shadow run input invalid" },
  SHADOW_DIVERGENCE_NOT_FOUND: { http: 404, message: "Shadow divergence not found" },
  READINESS_ITEM_INVALID: { http: 400, message: "Readiness item invalid" },
  CUTOVER_GATES_FAILED: { http: 409, message: "Cutover gates failed" },
  CUTOVER_ALREADY_RECORDED: { http: 409, message: "Cutover already recorded for this session" },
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
