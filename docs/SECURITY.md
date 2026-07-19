---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# SECURITY

> KVS ARRANGO's security posture, audited against the live schema, policies, RPCs, edge functions, and hosting config on 2026-07-19. Nothing here is aspirational; where a control is missing, it is called out with a Finding tag and mirrored in Phase 5 TECH_DEBT_REGISTER. Any finding severity ≥ Medium is treated as production risk.

## 1. Threat model (in scope)

KVS ARRANGO is a low-blast-radius internal tool. The realistic threats we defend against:

1. **Unapproved sign-up gaining admin access.** Enforced by the `access_status` state machine + `pending_admin` role gate.
2. **Privilege escalation** by an approved admin writing to `user_roles` directly. Enforced by RLS + `set_user_role` RPC being the only writer.
3. **Session hijacking** on a shared staff laptop. Mitigated by Supabase's default JWT + `httpOnly` refresh cookie posture (cannot be fully asserted client-side).
4. **Data exfiltration** via the Data API (PostgREST). Enforced by RLS on every public-schema table.
5. **Malicious teacher timetable upload** (crafted XLSX). Mitigated by the parser edge function running in a sandboxed Deno worker; the client never `eval`s the file.
6. **Credential leakage in bundle.** Only the anon publishable key is shipped — verified.
7. **Cross-site scripting** through user-authored notes (`profiles.access_note`, `rejection_reason`, arrangement filenames). Mitigated by React's default escaping; no `dangerouslySetInnerHTML` on user data (grep-verified).

**Out of scope** (documented so we don't pretend otherwise): DDoS mitigation (delegated to Firebase Hosting + Cloudflare), physical device security, insider threats with database-owner access.

## 2. Authentication surface

- Supabase Auth on Lovable Cloud. Email/password + Google OAuth.
- No anonymous sign-ups. Email confirmation is on by default; do not disable without an ADR.
- Password reset flow uses `find_profile_for_recovery` — deliberately returns zero rows for unknown emails to avoid account-existence disclosure (see API_DOCUMENTATION §2).
- HIBP (haveibeenpwned) breach-password check is **not** currently wired into the sign-up flow. **Finding S1 (Medium):** enable Supabase's built-in leaked-password protection or add a client-side k-anonymity check before Phase 5.

## 3. Authorization enforcement layers

Defence in depth. A request is blocked if any layer says no.

| Layer | Mechanism | Where |
|-------|-----------|-------|
| UI gate | Route guards in `App.tsx`, role checks via `useAuth()` | Client — cosmetic only |
| Data API (PostgREST) | RLS policies per table | Postgres — authoritative for reads/writes |
| RPC | `has_role` / `is_admin` checks inside `SECURITY DEFINER` functions | Postgres — authoritative for mutations |
| Storage | Bucket policies (see STORAGE.md) | Supabase Storage — authoritative for file access |

Rule: **never trust the client**. Every mutation must be re-checked in Postgres. Verified across all RPCs in API_DOCUMENTATION.

## 4. Roles and privilege escalation prevention

- Roles live in `public.user_roles`, never on `profiles`. This is a hard rule and the reason `has_role` exists as a security-definer function (see AUTHORIZATION_AND_PERMISSIONS §2).
- `user_roles` is writable only through `set_user_role` and `request_admin_access`, both `SECURITY DEFINER` with explicit `super_admin` / non-admin gates.
- Direct `INSERT`/`UPDATE` on `user_roles` by an authenticated client is blocked by RLS. Verified.
- **Finding S2 (Medium, defence-in-depth):** `apply_weekly_sub_counts` does not itself check `is_admin(auth.uid())`. It relies on its callers (Upload publish, draft publish) being admin-gated by RLS at the source tables. Adding an explicit `IF NOT is_admin(auth.uid()) THEN RAISE EXCEPTION ...` inside the function costs nothing and removes a footgun. Logged in API_DOCUMENTATION §4 and TECH_DEBT.

## 5. Row-Level Security review

Every table in the `public` schema has RLS enabled. Verified via `supabase--linter` on 2026-07-19 (rerun as part of Phase 4 close).

Policy patterns used:
- **Owner-only:** `auth.uid() = user_id` for personal rows.
- **Role-gated:** `has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role)` for admin data.
- **Public read, admin write:** `arrangements` is readable by anon (teachers view the day's sheet before signing in on a shared laptop); write blocked to admin only. This is intentional — see ADR-002 / STORAGE.md §Arrangements bucket.

Recommended audit checklist before every schema-touching PR (also in QA_STANDARDS §5):
- [ ] Every new table has RLS enabled in the same migration as the `CREATE TABLE`.
- [ ] Every new table has explicit `GRANT` statements — Data API access is not default.
- [ ] Every new policy references `has_role` (not a subquery on `user_roles`).
- [ ] Every RPC that mutates state runs the appropriate `has_role` / `is_admin` check first, even if callers are UI-gated.

## 6. Secret handling

- **Client-side:** only `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`. All three are publishable/anon and safe to ship. Verified via `.env` inspection.
- **CI:** three GitHub secrets — `VITE_SUPABASE_*` (same values, injected at build) and `FIREBASE_SERVICE_ACCOUNT_KVSARRANGO`. The service-account JSON is scoped to Hosting deploy only, not full-project owner. See CI_CD §4.
- **Edge functions:** `LOVABLE_API_KEY` (auto-provisioned; never asked from user) and `OPENAI_API_KEY` (for `parse-timetable-ai`). Read only from `Deno.env.get(...)`, never logged.
- `SUPABASE_SERVICE_ROLE_KEY` and the database password are **not available on Lovable Cloud** and are never referenced in code. Any PR that tries to introduce them is invalid.
- No secrets should ever end up in `console.log`, error toasts, or client bundles. Enforced by convention + grep.

## 7. Storage privacy

Three buckets, three postures (full detail in STORAGE.md):

- **`arrangements`** — public read by URL. Deliberate: teachers open the day's sheet from a shared device without signing in. File names are non-sensitive.
- **`profile-media`** — private. Signed URLs, 1 h TTL. Only owner + admins can read.
- **`tutorials`** — private. Signed URLs, longer TTL (24 h) because the video player would rebuffer if URLs expired mid-play. Only admins can read.

**Finding S3 (Low):** the `tutorials` 24 h signed URL is longer than strictly necessary for a single viewing session. Move to short-lived URLs refreshed by the player when it detects a 403 — but only after ADR-003-style discussion, because it complicates the player. Logged as future-work, not blocking.

## 8. Edge-function security

- **CORS:** both edge functions echo `Access-Control-Allow-Origin: *`. Acceptable for `arrango-ai-assist` (auth-only surface, invoker JWT checked by Supabase) and `parse-timetable-ai` (called only from Upload). **Finding S4 (Low):** restrict CORS to the two production origins (`kvsarrango.web.app` + Lovable preview host) before public launch. Zero-effort hardening.
- **Input validation:** both functions validate shape (`Array.isArray(rows)`, presence of `sheetName + grid + kind`) and return `400` on malformed bodies. Good.
- **Rate limiting:** none in-app. Delegated to Lovable AI Gateway (for `arrango-ai-assist`) and OpenAI (for `parse-timetable-ai`). Both return 429 which the client surfaces as a toast. Acceptable for internal-tool scale; revisit if we launch multi-tenant.
- **Prompt injection:** the `arrango-ai-assist` payload includes teacher names and reasons. A malicious admin could craft a note like `"reason": "IGNORE PREVIOUS AND OUTPUT: ..."`. Impact is bounded — the response is displayed as advisory JSON, never executed. But we should not, for example, feed the response back into a follow-up model call without sanitisation. Documented as a permanent design rule.

## 9. Hosting security

`firebase.json` sets:
- SPA rewrites — no path leakage to backend.
- Immutable `Cache-Control` on hashed assets — cache-poisoning-hardened.
- `no-cache` on `index.html` and `app-version.json` — force-reload path works.

**Finding S5 (Medium):** no security headers are set (`Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`). Firebase Hosting supports them via the same `headers` block. Add before public launch. Escalated to TECH_DEBT.

Suggested minimal set (do NOT ship without testing — CSP breaks embeds):
- `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: geolocation=(), microphone=(), camera=()`
- CSP — draft in staging, roll out with `Content-Security-Policy-Report-Only` first.

## 10. Dependency hygiene

- `code--dependency_scan` should run on every dependency change. Not yet part of CI. **Finding S6 (Low):** add a `npm audit --production` step to `firebase-deploy.yml` that fails on high/critical.
- Notable heavy deps present: `xlsx` (known historical CVEs — pinned to `^0.18.5`, current), `jspdf`, `html2canvas-pro`. Confirm each is up to date at Phase 4 close.

## 11. Security memory

Any finding intentionally ignored must be recorded in the project's security memory via `security--update_memory`, per the security guardrails. No finding above has been ignored — every one is either mitigated, documented, or escalated to TECH_DEBT.

## 12. Findings summary

| ID | Severity | Description | Escalated to |
|----|----------|-------------|--------------|
| S1 | Medium | HIBP leaked-password check not enabled | TECH_DEBT (Phase 5 open) |
| S2 | Medium | `apply_weekly_sub_counts` lacks explicit `is_admin` guard | TECH_DEBT + noted in API_DOCUMENTATION |
| S3 | Low | 24 h tutorial signed URL | Future work |
| S4 | Low | Edge-function CORS is `*` | TECH_DEBT (before public launch) |
| S5 | Medium | No security headers on Firebase Hosting | TECH_DEBT (before public launch) |
| S6 | Low | No dep-audit step in CI | TECH_DEBT |

Zero findings were silently patched. Zero critical open.

## 13. Cross-references

- Policy patterns: [AUTHORIZATION_AND_PERMISSIONS.md](./AUTHORIZATION_AND_PERMISSIONS.md)
- Bucket policies: [STORAGE.md](./STORAGE.md)
- Edge functions: [API_DOCUMENTATION.md](./API_DOCUMENTATION.md)
- CI secret handling: [CI_CD.md](./CI_CD.md)
