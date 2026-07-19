---
Status: Accepted
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# ADR-003 — Draft-then-publish workflow for arrangement edits

**Date:** 2026-07  
**Deciders:** Vivek Bahadur Thapa (owner)

## Context

Once an arrangement is published, teachers rely on it within minutes. Directly overwriting a published arrangement risks (a) an in-progress edit going live half-finished, (b) losing the identity of the original author, and (c) making corrections indistinguishable from the original publish in audit terms.

At the same time, only the **Primary Administrator** should be able to correct a published arrangement — regular admins publish their own but cannot edit another admin's work.

## Decision

Introduce a **draft workflow** with three RPCs:

- `open_arrangement_draft(arr_id) → uuid` — creates or reuses an `open` draft. Primary Admin only.
- `publish_arrangement_draft(draft_id, ...)` — atomically replaces the file and updates the arrangement row. Sets `last_edited_by` / `last_edited_at` / increments `edit_count`. **Never touches `uploaded_by` or `uploaded_by_name`.**
- `discard_arrangement_draft(draft_id)` — cleans up without touching the live arrangement.

Drafts live in a separate `arrangement_drafts` table; the live `arrangements` row is only mutated at publish time.

## Consequences

**Good**
- The teacher who originally uploaded still shows as the author — matches how schools socially expect authorship to work.
- Edits are atomic; students never see a half-updated arrangement.
- Full audit trail: `edit_count`, `last_edited_by`, `last_edited_at` on every arrangement.
- Simple mental model: "open, edit, publish or discard".

**Bad / neutral**
- Two write paths (upload + publish-draft) both need to run `apply_weekly_sub_counts`. Enforced by convention today; a shared server-side helper is on the tech-debt list.
- Draft rows accumulate if admins never discard. Cleanup job deferred until it actually matters.

## Alternatives considered

- **Direct edit on the arrangements row** — simpler but breaks authorship and risks half-published states. Rejected.
- **Full version history table** — overkill for correcting typos and swaps; would slow the primary admin down without teacher-visible benefit. Deferred to a future ADR if needed.
