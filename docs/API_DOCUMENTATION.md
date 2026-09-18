---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# API DOCUMENTATION

> Every server-callable surface the client uses: security-definer RPCs and edge functions. Verified 2026-07-19 against the live function bodies and `supabase/functions/*`. For raw table access patterns (SELECT via PostgREST), see **DATABASE_ARCHITECTURE.md**.

## 1. RPC conventions

- All mutating functions are `SECURITY DEFINER` with `SET search_path = public`.
- All authorization checks use `has_role(auth.uid(), '<role>'::app_role)` or `is_admin(auth.uid())` — never a direct `user_roles` query.
- Failures raise Postgres exceptions with human-readable messages. Client surfaces the message verbatim in toast notifications.
- Call from the client with `supabase.rpc('<name>', { ...args })`. Argument names must exactly match the RPC signature (Postgres named-arg calling convention).

## 2. Role management

### `set_user_role(_target uuid, _new_role app_role) → void`
- **Auth:** super_admin only.
- **Behaviour:** deletes any existing rows in `user_roles` for `_target`, inserts one row with the new role. If the new role is `admin` or `super_admin`, also sets `profiles.access_status='approved'`, clears `rejection_reason`, and updates `access_reviewed_at`.
- **Errors:** `Only the primary administrator can change roles`.
- **Callers:** `Admins.tsx` approve/promote buttons.

### `reject_admin_access(_target uuid, _reason text) → void`
- **Auth:** super_admin only.
- **Behaviour:** sets `profiles.access_status='rejected'`, stores `_reason` (trimmed), updates `access_reviewed_at`. Does not touch `user_roles` — the user stays `pending_admin` so they can re-request.
- **Errors:** `Only the primary administrator can reject requests`.

### `request_admin_access(_note text) → void`
- **Auth:** any authenticated non-admin user.
- **Behaviour:** enforces a 2-minute cooldown from the greater of `access_requested_at` and `access_reviewed_at`. On success sets `access_status='pending'`, saves the trimmed note, clears rejection reason, updates `access_requested_at`, upserts the `pending_admin` role.
- **Errors:**
  - `Not authenticated`
  - `Already an admin`
  - `Profile not found`
  - `Please wait N seconds before sending another request`
- **Callers:** `PendingApproval.tsx` resubmit button.

### `has_role(_user_id uuid, _role app_role) → boolean`
- **Auth:** none (STABLE SECURITY DEFINER). Safe to call from any policy.
- **Behaviour:** returns true iff `user_roles` contains a row with the given user and role.

### `is_admin(_user_id uuid) → boolean`
- Same shape as `has_role`, returns true if the user has `admin` OR `super_admin`.

### `find_profile_for_recovery(_email text) → TABLE(id uuid, name text, email text, avatar_url text)`
- **Auth:** none.
- **Behaviour:** case-insensitive email lookup, returns at most one row. Used by `/forgot-password` to pre-fill UI. Returns zero rows if the email is not registered — do not surface "no such user" to the client (that would leak account existence).

## 3. Arrangement drafts

### `open_arrangement_draft(_arrangement_id uuid) → uuid`
- **Auth:** super_admin only.
- **Behaviour:** returns the id of an existing `open` draft for this arrangement if one exists; otherwise clones `arrangement_runs` into a new `arrangement_drafts` row and returns its id.
- **Errors:**
  - `Only the primary administrator can open drafts`
  - `This arrangement has no structured data and cannot be edited` (row lacks `run_id`)
  - `Structured data missing for this arrangement` (dangling `run_id`)

### `publish_arrangement_draft(_draft_id uuid, _new_file_url text, _new_file_type text, _new_payload jsonb, _diff jsonb) → uuid`
- **Auth:** super_admin only.
- **Behaviour:** atomic swap:
  1. Update `arrangement_runs.cells` and `arrangement_runs.assignments` from `_new_payload` (if the arrangement has a run).
  2. Update `arrangements.file_url`, `file_type`, `last_edited_by(+_name, +_at)`, increment `edit_count`. **`uploaded_by` / `uploaded_by_name` intentionally unchanged** — see ADR-003.
  3. Mark draft `status='published'`, store `_new_payload` and `_diff` for audit.
- **Returns:** the arrangement id.
- **Errors:** `Only the primary administrator can publish drafts`, `Draft not found`.
- **⚠️ Reminder:** the caller MUST also re-run `apply_weekly_sub_counts(date, entries)` if substitute assignments changed. This is not enforced by the RPC. Logged for TECH_DEBT — a wrapper RPC that does both would be safer.

### `discard_arrangement_draft(_draft_id uuid) → void`
- **Auth:** super_admin only.
- **Behaviour:** sets `status='discarded'`, updates `updated_at`. Does not delete — audit trail preserved.

## 4. Weekly load ledger

### `apply_weekly_sub_counts(_date date, _entries jsonb) → integer`
- **Auth:** super_admin only (function does not check — relies on the caller path being either Upload or publish-draft, both admin-gated by RLS). **Recommend adding an explicit `is_admin` check** for defence-in-depth; logged for TECH_DEBT/SECURITY.
- **Behaviour:**
  1. Delete existing `weekly_sub_ledger` rows for `_date` (idempotent re-publish).
  2. Insert one `weekly_sub_ledger(teacher_id, arrangement_date, period)` per entry in `_entries` (`ON CONFLICT DO NOTHING`).
  3. Rebuild `weekly_sub_count` for the Mon–Sat week containing `_date` from the ledger.
- **Payload shape:** `_entries` is a JSON array of `{ teacher_id: text, teacher_name: text, period: int }` objects.
- **Returns:** number of processed entries (not de-duped, so this is total ledger touches, not unique inserts).

### `reset_weekly_sub_counts(_teacher_id text, _week_start date) → integer`
- **Auth:** admin or super_admin (`is_admin(auth.uid())`).
- **Behaviour:** deletes ledger rows for that teacher (or all teachers if `_teacher_id` is null/empty) within `[_week_start, _week_start+5]`, then rebuilds `weekly_sub_count` for the week from the remaining ledger rows.
- **Returns:** number of deleted ledger rows.

## 5. Scheduled publishing

### `publish_due_arrangements() → integer`
- **Auth:** super_admin only.
- **Behaviour:** promotes any `status='scheduled'` arrangement whose `scheduled_publish_at <= now()` to `status='active'`, archiving whichever row was previously active. Returns the count of promoted rows. Short-circuits (returns 0) if none are due.
- **Callers:** `src/lib/publishScheduled.ts` on a 20-second client-side throttle, invoked opportunistically from `Student.tsx` and `Arrangements.tsx`.
- **Failure mode:** returns 0 on any error (swallowed). Deliberate — the caller is a best-effort background poll.

## 6. Auth triggers (not client-callable)

### `handle_new_user() TRIGGER`
Fires on `INSERT INTO auth.users`. Creates the corresponding `profiles` row with `access_status='pending'` and either `pending_admin` role, or (first user only) `super_admin` role with `access_status='approved'`. See AUTHENTICATION.md §2.

### `archive_old_active() TRIGGER`
Fires on `INSERT/UPDATE` of `public.arrangements`. When `NEW.status='active'`, downgrades every other active row to `archived`.

### `set_updated_at() TRIGGER`
Generic `NEW.updated_at = now()` helper. Attached to tables that carry `updated_at` (`arrangement_drafts`, `arrangement_runs`, `teachers`, `weekly_sub_count`, `app_settings`).

## 7. Edge functions

Two Deno functions live in `supabase/functions/`. Both are POST-only, both handle CORS preflight, both return JSON.

### 7.1 `arrango-ai-assist`

**File:** `supabase/functions/arrango-ai-assist/index.ts`.
**Purpose:** AI review of a draft arrangement. Returns suggestions, warnings, and a summary.
**Provider:** Lovable AI Gateway (`https://ai.gateway.lovable.dev/v1/chat/completions`), model `google/gemini-2.5-flash`, `response_format=json_object`.
**Auth:** no server-side auth check — relies on Supabase's function invoker authentication. Reads `LOVABLE_API_KEY` from env.

**Request body:**
```json
{
  "date": "2026-07-17",
  "day": "FRI",
  "periodCount": 8,
  "rows": [ArrangementRow...],
  "weeklyCounts": { "<teacher>": 12, ... },
  "cap": 36
}
```

**Response:**
```json
{
  "summary": "...",
  "warnings": [{"level": "info|warn|error", "message": "..."}],
  "suggestions": [{"absent": "...", "period": 3, "action": "swap|assign|leave", "proposedSubstitute": "...", "reason": "..."}]
}
```

**⚠️ Known documentation bug in the system prompt.** The prompt currently says *"Periods 4 and 5 are lunch and should not have substitutes assigned."* This contradicts the actual generator (`generator.ts:212-215`), where lunch is **between P4 and P5** and both P4 and P5 are normal teaching periods. Consequence: Arrango will raise spurious warnings on any P4/P5 assignment. **Logged in DATABASE_ARCHITECTURE.md §7 and TECH_DEBT_REGISTER (Phase 5).** Fix in a Phase 2.1 doc-follow-up commit; do not change silently.

**Also flagged:** model pinned to `google/gemini-2.5-flash` — current Lovable AI default is `google/gemini-3-flash-preview`. Consider a review before Phase 3.

### 7.2 `parse-timetable-ai`

**File:** `supabase/functions/parse-timetable-ai/index.ts`.
**Purpose:** structured extraction of a single timetable sheet (2D grid) into typed JSON. Handles 6 sheet shapes: `teacherwise`, `classwise`, `labtt`, `classTeachers`, `classDistribution`, `subjectTeachers`.
**Provider:** OpenAI directly (`https://api.openai.com/v1/chat/completions`), model `gpt-4o-mini`, `response_format=json_schema` with strict per-kind schemas. **Not on Lovable AI Gateway** — intentional, because Gemini's strict JSON schema support was insufficient when this was written. Uses `OPENAI_API_KEY` secret.

**Request body:**
```json
{ "sheetName": "TT-2025-26", "grid": [["...", "..."], ...], "kind": "teacherwise" }
```

**Response:** shape depends on `kind`. Every response includes `warnings: string[]` and `errors: string[]`.

**Failure modes returned to caller:**
- `400 Invalid request body`
- `500 OPENAI_API_KEY not configured`
- `502 AI returned non-JSON content` (with raw content for debugging)
- pass-through of any `OpenAI <status>: <text>` error

## 8. Error-handling contract for callers

- Every RPC exception message is user-visible. Do not swallow — render in a toast.
- Every edge function returns `{ error: string }` on failure. Render in a toast, do not retry automatically.
- For `429` / `402` responses from `arrango-ai-assist`, surface a clear "AI temporarily unavailable" message and let the user retry manually. Do not silently downgrade to a mock.

## 9. Not APIs (deliberate)

- **No custom REST endpoints.** All reads use PostgREST via the Supabase client. All writes go through RLS-protected tables or the RPCs above.
- **No webhooks out.** The app is closed-loop. Adding one requires an ADR.
- **No public unauthenticated write endpoints.** Every mutation requires a session and passes an RLS/RPC gate.
