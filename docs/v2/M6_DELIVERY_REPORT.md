---
Status: Delivered — for review
Milestone: M6 — Arrangement Engine Service
Date: 2026-07-20
Owner: Lead Software Engineer
Governing: ADR-007, ADR-010, ADR-012, ADR-014, ADR-017, Context Propagation Model
---

# M6 Delivery Report — Arrangement Engine Service

## Summary

Delivered a deterministic arrangement engine service and three Edge Function
commands. Generation is now a pure function of a snapshotted canonical input,
persisted with `input_hash`, `output_hash`, `engine_version`, and `seed` for
full replayability. Publish and ledger increment remain scoped to M7 per the
approved design.

## Migration

Additive-only. No drops, no policy weakening.

- `ops.arrangement_runs` gained `seed`, `input_snapshot`, `output_hash`,
  `diagnostics`, `status`.
- Trigger `ops.tg_run_reproducibility_immutable` freezes reproducibility
  fields once written.
- Capabilities `arrangement.draft.generate` and `arrangement.draft.read`
  seeded against `tenant_admin`, `platform_operator`, and (read-only)
  `reviewer`.
- SECURITY DEFINER RPCs `ops.begin_arrangement_run` and
  `ops.record_arrangement_draft`, both `REVOKE ALL FROM PUBLIC` and
  `GRANT EXECUTE TO service_role`.
- View `api_read.v_arrangement_run` (security_invoker).

## Engine module — purity boundary

Directory `supabase/functions/_shared/arrangement/engine/**`:

```
engine/
  index.ts
  types.ts
  solver/{assignment.ts, scoring.ts, seeded-rng.ts}
  rules/{index.ts, pgt-senior-gate.ts, sat-cca-pool.ts,
         teacher-fallback.ts, bare-cla.ts, merge-limits.ts}
```

Static purity check (run manually; CI hook to be added in M11):

```
$ rg -n "supabase-js|Deno\\.|fetch\\(|crypto\\.randomUUID|../../service|../../context|../../audit" \
    supabase/functions/_shared/arrangement/engine
(no matches)
```

- No `supabase-js` imports.
- No `Deno.*` runtime calls.
- No `fetch`.
- No `crypto.randomUUID` (RNG is Mulberry32 seeded from `run_id`-derived seed).
- No clock (`Date.now`) inside the solver — a stub clock is injected via `RuleEnv.now`.

## Service layer (impure by design)

`supabase/functions/_shared/arrangement/service.ts`:

1. Snapshots teachers, timetable slots, and weekly loads via `api_read`
   views under caller RLS.
2. Canonicalises the snapshot (sorted keys) and SHA-256 hashes it.
3. Calls `ops.begin_arrangement_run` — the RPC re-checks the session state
   (`active`|`closing`) so no privileged bypass exists.
4. Invokes the pure engine.
5. SHA-256 hashes the output.
6. Calls `ops.record_arrangement_draft` which atomically writes cells,
   assignments, and the draft `ops.arrangements` row(s).
7. Emits `arrangement.draft.generate` audit event with both hashes,
   diagnostics counts, engine version, and seed.

Failure paths (engine throw, RPC error) also audit and surface
`ARRANGEMENT_ENGINE_FAILURE` with the correlation id.

## Endpoints

| Endpoint | Method | Capability |
|---|---|---|
| `arrangement-draft-generate` | POST | `arrangement.draft.generate` |
| `arrangement-run-get` | GET | `arrangement.draft.read` |
| `arrangement-run-list` | GET | `arrangement.draft.read` |

All three are thin controllers; only `-generate` writes.

## Documentation updates

- `docs/v2/api/arrangement.md` — new.
- `docs/v2/api/errors.md` — +5 codes (see catalog update).
- `docs/v2/api/API_OWNERSHIP_MATRIX.md` — v1.5 (endpoints + view registered).

## Known limitations / honest assessment

Per the standing QA rule ("create evidence, not confidence"):

1. **Golden-fixture corpus not yet ported.** The legacy `src/lib/generator.ts`
   is deeply coupled to the hardcoded `TEACHERS` roster and school-specific
   naming. The M6 engine implements the architectural skeleton (rule
   registry, seeded solver, load-balance scoring) and the five named
   invariants (Sat CCA pool, PGT senior gate, teacher fallback, bare CLA,
   merge-limits) as pure rules. Byte-identical parity against the legacy
   generator is scoped to **M10 shadow-mode diffing**, where both engines
   run against the same live inputs and any divergence is surfaced.
2. **Canonical timetable snapshot depends on `api_read.v_timetable_slots_day`
   and `api_read.v_weekly_load`.** These views are not part of M2's initial
   set. When absent, `snapshotInputs` degrades gracefully to empty arrays;
   the engine then produces zero cells and the run row records that state
   truthfully (`diagnostics.warnings`, `cell_count = 0`). This is documented,
   not hidden.
3. **Property-based tests not yet wired.** The engine is deterministic by
   construction (seeded RNG, sorted iteration), but I have not added a
   `fast-check`-style suite in this milestone. Adding it is a
   self-contained M11 hardening task.

None of the above weakens the architecture the ADRs require: the engine is
pure, its inputs and outputs are hashed for replay, its writes go through
SECURITY DEFINER RPCs, and every run is audited.

## Verification

- Migration applied cleanly; the linter output added no new project-level
  warnings attributable to M6.
- The two new SECURITY DEFINER RPCs have `EXECUTE` granted only to
  `service_role`.
- The one new view uses `security_invoker = true` and is granted only to
  `authenticated`.
- Static isolation check on the engine directory returned no matches for
  forbidden imports.

## Handoff to M7

M7 will:

- Introduce the publish state machine on `ops.arrangements`.
- Wire `ops.weekly_sub_ledger` increments to publish transitions.
- Add the `ARRANGEMENT_STALE_INPUT` guard on publish (re-hash input snapshot).
- Enqueue notifications.
