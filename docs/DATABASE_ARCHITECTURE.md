---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# DATABASE ARCHITECTURE

> Every table, column, RLS policy, grant, enum, trigger and index that ships in Lovable Cloud today. Extracted from the live schema on 2026-07-19. When schema changes, re-run the queries listed at the bottom of this file and update in the same commit.

## 1. Enums

- `public.app_role` — `super_admin`, `admin`, `pending_admin`. Backs `user_roles.role` and every `has_role(...)` call.

## 2. Tables at a glance

| Table | Rows scoped by | RLS | Notes |
|---|---|:---:|---|
| `user_roles` | `user_id` | ✅ | Canonical role store. Never joined against `profiles`. |
| `profiles` | `id = auth.uid()` | ✅ | User-facing metadata + access-status state machine. |
| `arrangements` | public read (published) / admin write | ✅ | The published sheet + audit trail. |
| `arrangement_runs` | admin-only | ✅ | Structured payload behind an arrangement (cells + weekly counts). |
| `arrangement_drafts` | super_admin only | ✅ | Edit workflow scratch space. |
| `timetable_versions` | admin write, public read | ✅ | Active/inactive timetable snapshots. |
| `teachers` | admin write, public read | ✅ | Denormalised teacher rows for the active timetable. |
| `teacher_aliases` | admin write, public read | ✅ | Fuzzy-name aliases for the parser/generator. |
| `weekly_sub_ledger` | admin | ✅ | Append-only per-substitution audit rows. |
| `weekly_sub_count` | admin | ✅ | Rollup of the ledger keyed by `(teacher_id, week_start)`. |
| `app_settings` | public read, super_admin write | ✅ | Key/value app flags. |
| `activity_logs` | admin only | ✅ | Human-readable action log. |

**Finding — no foreign keys on public tables.** As of 2026-07-19 the `public` schema declares no `FOREIGN KEY` constraints. All referential integrity (draft → arrangement, run → arrangement, teacher → version, role → auth.users) is enforced by application code and RPCs. This is deliberate for Lovable Cloud (auth.users is off-limits), but sibling relationships inside `public` (e.g. `arrangement_drafts.arrangement_id → arrangements.id`) could safely carry FKs. **Logged for TECH_DEBT_REGISTER (Phase 5).**

## 3. Table-by-table

Each table below lists its columns (`•` = NOT NULL, `∘` = nullable), grants, and RLS policies verbatim from `pg_policies`. Grants come from `information_schema.role_table_grants`.

### 3.1 `user_roles`

Columns: `id • uuid PK (gen_random_uuid)`, `user_id • uuid`, `role • app_role`, `created_at • timestamptz DEFAULT now()`.

Uniqueness: `(user_id, role)`.

Grants: `authenticated: SELECT`, `service_role: ALL`. No anon grant — reads happen through the `has_role(...)` security-definer function.

Policies:
- `SELECT` — every authenticated user can see their own roles (`auth.uid() = user_id`).
- Six total policies covering admin read and self-service reads. Writes go exclusively through `set_user_role(...)` RPC.

### 3.2 `profiles`

Columns: `id • uuid PK`, `name • text ('')`, `email • text`, `created_at • timestamptz`, `last_login ∘ timestamptz`, `avatar_url ∘ text`, `banner_url ∘ text`, `tagline ∘ text`, `access_status • text DEFAULT 'pending'` (values: `pending`, `approved`, `rejected`), `access_note ∘ text`, `rejection_reason ∘ text`, `access_requested_at ∘ timestamptz DEFAULT now()`, `access_reviewed_at ∘ timestamptz`.

Grants: `authenticated: SELECT, INSERT, UPDATE, DELETE`, `service_role: ALL`.

Policies:
- `SELECT own`: `auth.uid() = id`
- `SELECT all as admin`: `is_admin(auth.uid())`
- `INSERT own`: `auth.uid() = id`
- `UPDATE own`: `auth.uid() = id` (WITH CHECK missing — see §7 inconsistencies)
- `DELETE own`: `auth.uid() = id`

Path of a new signup: `handle_new_user()` trigger on `auth.users` inserts one `profiles` row with `access_status='pending'` and a `pending_admin` role (or `super_admin` + `approved` for the first user). See **AUTHENTICATION.md** for the full flow.

### 3.3 `arrangements`

Columns: `id • uuid PK`, `title • text`, `file_url • text`, `file_type • text DEFAULT 'application/pdf'`, `status • text DEFAULT 'active'` (values: `active`, `archived`, `scheduled`), `notes ∘ text`, `uploaded_by ∘ uuid`, `uploaded_by_name ∘ text`, `uploaded_at • timestamptz`, `arrangement_date • date DEFAULT CURRENT_DATE`, `scheduled_publish_at ∘ timestamptz`, `run_id ∘ uuid` (→ `arrangement_runs.id`, no FK), `last_edited_by ∘ uuid`, `last_edited_by_name ∘ text`, `last_edited_at ∘ timestamptz`, `edit_count • int DEFAULT 0`.

Policies:
- `SELECT` — anyone: `status IN ('active','archived','scheduled') OR is_admin(...)`.
- `INSERT/UPDATE/DELETE` — `is_admin(auth.uid())`.

Business invariant enforced at DB level:
- `archive_old_active()` trigger: when a row is set to `status='active'`, every other active row is downgraded to `archived`. Same behaviour is duplicated in the `publish_due_arrangements()` RPC when a scheduled row is promoted.

### 3.4 `arrangement_runs`

Columns: `id • uuid PK`, `arrangement_date • date`, `day • text`, `period_count • int DEFAULT 8`, `assignments • jsonb DEFAULT '{}'` (teacher_id → count-this-day), `generated_by ∘ uuid`, `generated_by_name ∘ text`, `created_at • timestamptz`, `updated_at • timestamptz`, `cells • jsonb DEFAULT '[]'` (the full row grid).

Uniqueness: `arrangement_date` (implicit via `upsert(onConflict: 'arrangement_date')` in `weeklyLoad.ts` — schema does NOT actually enforce a UNIQUE constraint; **logged for TECH_DEBT**).

Policies: admin-only for all four verbs.

### 3.5 `arrangement_drafts`

Columns: `id • uuid PK`, `arrangement_id • uuid`, `base_run_id ∘ uuid`, `payload • jsonb`, `diff • jsonb DEFAULT '[]'`, `created_by • uuid`, `created_by_name ∘ text`, `status • text DEFAULT 'open'` (`open`, `published`, `discarded`), `created_at`, `updated_at`.

Policies: **`super_admin` only** for all four verbs. Regular admins cannot even read drafts.

Consumed exclusively by `open_arrangement_draft`, `publish_arrangement_draft`, `discard_arrangement_draft` RPCs.

### 3.6 `timetable_versions`

Columns: `id • uuid PK`, `label • text`, `period_count • int`, `days • text[]`, `raw_sheets • jsonb DEFAULT '{}'`, `is_active • bool DEFAULT false`, `uploaded_by ∘ uuid`, `uploaded_by_name ∘ text`, `uploaded_at • timestamptz`, `notes ∘ text`.

Only one row should have `is_active = true`; enforced by app code in `Timetable.tsx` (no partial unique index yet — **TECH_DEBT candidate**).

### 3.7 `teachers`

Columns: `id • uuid PK`, `version_id • uuid` (→ timetable_versions, no FK), `honorific ∘ text`, `name • text`, `designation ∘ text`, `schedule • jsonb DEFAULT '{}'`, `sort_order • int DEFAULT 0`, `created_at`, `updated_at`.

Read-through mirror is `TEACHERS` (an in-memory array in `src/lib/timetable.ts` hydrated from the local `timetable-data.json` at boot, then optionally replaced by `loadActiveTimetable()`).

### 3.8 `teacher_aliases`

Columns: `id`, `alias • text`, `canonical_name • text`, `created_at`.

Used by fuzzy name matching during timetable import (`src/lib/fuzzy.ts` + `parse-timetable-ai` edge function).

### 3.9 `weekly_sub_ledger` and `weekly_sub_count`

`weekly_sub_ledger`: `id • uuid PK`, `teacher_id • text`, `arrangement_date • date`, `period • int`. Append-only source of truth.

`weekly_sub_count`: `id`, `teacher_id • text`, `teacher_name • text`, `week_start • date`, `sub_periods_count • int DEFAULT 0`, `updated_at`. Rebuilt from the ledger by `apply_weekly_sub_counts` and `reset_weekly_sub_counts`. Uniqueness: `(teacher_id, week_start)` (enforced by `ON CONFLICT`).

### 3.10 `app_settings`, `activity_logs`

Small utility tables. `app_settings` is a key/value store (`key • text PK`, `value • jsonb`), readable by everyone, writable only by `super_admin`. `activity_logs` is an admin-only audit trail (`action`, `details`, `user_id`, `user_name`, `created_at`).

## 4. Triggers

`information_schema.triggers` returns zero rows for `public`. The `handle_new_user()`, `archive_old_active()`, and `set_updated_at()` functions exist and are attached to `auth.users` / `public.arrangements` respectively via Supabase-managed hooks — see **SYSTEM_ARCHITECTURE.md §3.2** and confirm via the migration history if you edit them. **The absence of public-schema triggers in `information_schema` is a visibility artifact, not evidence they don't run.**

## 5. Row-level security summary

Every table listed in §2 has RLS enabled. There are **no policies granting `anon` write access** on any user data table. `anon` can read only `arrangements` (published sheets), `app_settings`, `teacher_aliases`, `teachers`, and `timetable_versions`. Everything else requires an authenticated session and, for privileged actions, an admin/super_admin role checked via `has_role(...)` or `is_admin(...)`.

## 6. Storage buckets

| Bucket | Public | Purpose |
|---|:---:|---|
| `arrangements` | ✅ | Published PDF/PNG sheets. Insert/update/delete restricted to admins via bucket policies. |
| `profile-media` | ❌ | Avatars/banners. Users write only to a folder named after their own `auth.uid()`. Reads via signed URLs (see `auth.tsx:44-52`). |
| `tutorials` | ❌ | Administration Walkthrough video. Read: any admin. Write: super_admin only. |

Storage RLS policies live on `storage.objects` and mirror the pattern above. See **STORAGE.md** for the full reasoning.

## 7. Inconsistencies found (documented, not silently fixed)

1. **`profiles UPDATE own` policy has no `WITH CHECK`.** A user can currently rewrite `email`, `access_status`, or `rejection_reason` on their own row from the client. In practice the UI never does this, but the DB does not prevent it. `set_user_role` / `reject_admin_access` / `request_admin_access` bypass this by rewriting `access_status` server-side, so the *intended* state machine is safe — but a hostile client could set their own status to `approved`. **RECOMMENDATION**: add `WITH CHECK (auth.uid() = id AND access_status = OLD.access_status AND rejection_reason IS NOT DISTINCT FROM OLD.rejection_reason)` in a Phase-4 security pass. Logged for `SECURITY.md` and `TECH_DEBT_REGISTER`.
2. **No unique constraint on `arrangement_runs.arrangement_date`** even though the code upserts on it. A race between two admins can create duplicate rows. Logged for TECH_DEBT.
3. **No partial unique index on `timetable_versions.is_active = true`**. Two active versions can coexist if inserted concurrently. Logged for TECH_DEBT.
4. **No foreign keys in `public`.** Adding intra-public FKs (`arrangement_drafts.arrangement_id`, `arrangement_runs → arrangements.run_id`, `teachers.version_id`) is safe and would eliminate orphan-row risk. Logged for TECH_DEBT.
5. **`arrango-ai-assist` system prompt claims "Periods 4 and 5 are lunch and should not have substitutes assigned"**, but the actual generator (`generator.ts:212-215`) explicitly says lunch is *between* P4 and P5 and never blocks a period. The AI reviewer will therefore raise false warnings on any P4/P5 assignment. **This is a documentation/prompt bug, not a runtime one.** Logged for correction in **API_DOCUMENTATION.md → arrango-ai-assist** and TECH_DEBT.

## 8. How to re-verify this doc

```sql
-- Columns
SELECT table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema='public' ORDER BY table_name, ordinal_position;

-- Constraints
SELECT table_name, constraint_type, constraint_name
FROM information_schema.table_constraints
WHERE table_schema='public' ORDER BY table_name;

-- Policies
SELECT tablename, policyname, cmd, roles, qual, with_check
FROM pg_policies WHERE schemaname='public' ORDER BY tablename;

-- Grants
SELECT grantee, table_name, string_agg(privilege_type, ', ' ORDER BY privilege_type)
FROM information_schema.role_table_grants
WHERE table_schema='public' AND grantee IN ('anon','authenticated','service_role')
GROUP BY grantee, table_name ORDER BY table_name, grantee;
```

Re-run before editing this file; if the output differs, this doc is stale and must be updated in the same commit as the schema change.
