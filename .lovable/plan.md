## Source-of-truth review

I checked the database. There are two tables involved and only one can ever be a real source of truth for per-teacher counts:

- **`arrangements`** — what Student View renders. Columns: `title`, `file_url`, `file_type`, `status`, `arrangement_date`, etc. It stores **uploaded PDFs/images**, not structured assignments. We literally cannot read "Tej Ram = 3 duties" out of a PDF, so this table can't drive fairness math.
- **`arrangement_runs`** — one row per `arrangement_date` with `assignments` JSON = `{teacherId: count}`. This is the only structured record of who was assigned what.

So `arrangement_runs` already is the right source of truth. The real question is whether it reflects the *final* sheet (post Review & Edit), not just the first Generate.

Good news: it already does. `handleCellEdit` in `src/pages/admin/ArrangoGen.tsx` (line 178) calls `saveArrangementRun(...)` after every edit, upserting on `arrangement_date`. So edits in Review & Edit are persisted to the same row the weekly reader pulls from.

Yesterday's row confirms it:
```
2026-06-19 FRI  assignments={t21:1, t33:1, t5:1, t7:1}
```
That is the final, edited state from Friday — and `loadWeeklySubCounts` will read it today for Saturday's run.

## What's actually missing

1. **Publish doesn't backstop the save.** If an admin generates, edits, then *only* publishes (no further cell edit), the run row is still correct — but if they generate-with-no-absentees and publish a manually-uploaded PDF, no `arrangement_runs` row reflects the real sheet. That's the only realistic "history hole."
2. **No visibility.** Admin has no way to see the Mon–Sat counts the engine is using, so it feels like the system "forgot."
3. **No daily count surfaced.** Fairness already uses today's load implicitly (`loadToday` inside one run) but doesn't read prior days' daily counts — only the weekly sum. That matches what you described as fine ("daily distribution" falls out of "one row per date").
4. **36-cap UX.** Cap is already enforced as a hard filter (`underCap = eligible.filter(weekly < 36)`); over-cap only fires when literally every eligible teacher is at 36. We'll add a clearer warning and a pre-generate preview.

## Plan (v1.0.7)

### A. Lock `arrangement_runs` as the canonical source

- Keep current behavior: Generate writes, every cell edit upserts.
- Add a `saveArrangementRun` call inside the Publish path so a published sheet always has a matching run row (even if it was edited and never re-saved due to a transient error).
- No schema changes. No new tables.

### B. Weekly Workload panel in ArrangoGen

Add a collapsible "This week's workload (Mon–Sat)" card above the Generate button:

- Live read from `arrangement_runs` for the current Mon–Sat window via the existing `loadWeeklySubCounts`.
- Show every teacher with weekly count > 0, sorted desc, with a small bar.
- Highlight anyone at 30+ in amber, 36 in red.
- Refresh on date change and after Generate/Edit/Publish.

This gives the admin direct proof that history is being tracked and lets them spot imbalance before generating.

### C. Reinforce the 36 cap end-to-end

- Keep the hard filter in `pickBest` (already in place).
- After generation, if `overCapCount > 0`, show a sticky banner: "X cells exceeded the 36/week cap because no under-cap teacher was free + eligible. Consider editing manually."
- In the cell substitute dropdown in Review & Edit, append `(at cap)` and disable selection of any teacher already at 36 unless the admin explicitly toggles "Allow over-cap override" for that cell. This prevents accidental cap breaches during manual edits.

### D. Fairness ordering already covers your example

Current scorer: `weekly*1000 + today*50 + adjacent*5 − continuity*8 − subjectMatch*6 − halfDayReturn*4`.

The `weekly*1000` term guarantees that a teacher 1 step behind is always preferred over a teacher 1 step ahead, regardless of any bonus — which is exactly the "18/17/16/15" balanced outcome you described, not "30/4/3/2."

No formula change in 1.0.7; the panel in B will make this visible.

### Files touched

- `src/pages/admin/ArrangoGen.tsx` — add Weekly Workload panel, over-cap banner, save-on-publish.
- `src/components/ArrangementSheet.tsx` — substitute dropdown: `(at cap)` label, disabled by default at 36.
- `src/lib/weeklyLoad.ts` — small helper `loadWeeklySubCountsLive(date)` (no exclusion) for the panel.
- `package.json` + `public/app-version.json` → `1.0.7`.

### Out of scope

- No migration to add a structured "finalized arrangements" table. `arrangement_runs` already serves that purpose and adding a parallel table would just create two sources of truth.
- No change to Student View or the uploaded-file pipeline.
- No change to TGT/PGT eligibility, timetable parsing, or the scoring weights.

### Verification

1. Open ArrangoGen on Saturday → Weekly Workload panel shows `{t21:1, t33:1, t5:1, t7:1}` from yesterday.
2. Generate Saturday with several absentees → those four teachers get a lower priority than zero-count peers, visibly.
3. Edit a cell to assign a teacher → panel updates within ~1s; re-open page, count persists.
4. Force a scenario where every eligible teacher is at 36 → over-cap banner appears, badge stays on the cell.
5. In Review & Edit dropdown, a 36-count teacher appears greyed with `(at cap)`.