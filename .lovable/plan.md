# KVS Arrango v1.0.5 — Eligibility rules + fair weekly cap

Two related changes to the arrangement generator. Nothing else in the app changes.

Use a hybrid role-based approach and make fairness the primary objective of the arrangement generation algorithm.

The goal is not simply to fill free periods. The goal is to distribute arrangement duties as fairly and evenly as possible across all eligible staff while respecting class eligibility rules and timetable constraints.

### Teacher Classification

- Starts with "PGT" → PGT
- Starts with "TGT" → TGT
- Everything else (PRT, Librarian, Counsellor, Sports Coach, Special Educator, etc.) → OTHER

### Coverage Rules

PGT:

- Can cover Classes VI–XII.

TGT:

- Can cover Classes VI–X only.
- Must never be assigned to Classes XI–XII.

OTHER:

- Can cover Classes VI–X only.
- Must never be assigned to Classes XI–XII.

The only hard restriction is:

**Only PGT staff may be assigned to Classes XI–XII.**

For Classes VI–X, all eligible staff may participate in arrangements if they are available.

### Weekly Arrangement Tracking

The 36-per-week limit should count only arrangement/substitution assignments, not regular timetable periods.

Example:

- If a teacher has 30 regular classes in their timetable, those do NOT count.
- Only arrangement duties assigned because another teacher is absent should count.

The 36-per-week limit is a hard maximum, not a target.

The system should aim to keep arrangement counts balanced across all eligible teachers so that most teachers remain well below the limit whenever possible.

### Weekly Count Source

Use "From saved arrangements".

Count all arrangement/substitution assignments already generated, saved, or published during the current Monday–Saturday week.

The counter must:

- Persist in the database.
- Continue across multiple generation runs.
- Reset automatically at the start of a new week.

### Fairness-First Allocation Strategy

When choosing between eligible teachers, rank them in this order:

1. Lowest weekly arrangement count.
2. Lowest daily arrangement count.
3. Fewest consecutive teaching/arrangement periods.
4. Subject match preference.
5. Random tie-breaker.

The generator should always try to balance arrangement counts across the entire staff.

Example:

Bad:

- Teacher A = 30
- Teacher B = 28
- Teacher C = 4
- Teacher D = 2

Good:

- Teacher A = 16
- Teacher B = 17
- Teacher C = 15
- Teacher D = 16

The second distribution is preferred because workload is shared fairly.

### Subject Preference (Soft Rule)

When multiple eligible teachers are available:

- Maths → Prefer Maths teacher.
- Science → Prefer Science teacher.
- English → Prefer English teacher.

This is only a preference, not a hard rule.

### Consecutive Period Protection

Avoid assigning arrangements to teachers who already have long consecutive teaching stretches if another eligible teacher is available.

Example:

If a teacher is already teaching Periods 1–4, avoid assigning them an arrangement in Period 5 when another suitable teacher is available.

### Arrangement Generation Priority

Priority 1:

- Follow all eligibility rules.
- Teacher must be free.
- Teacher must be eligible for that class.

Priority 2:

- Choose the eligible teacher with the lowest weekly arrangement count.

Priority 3:

- For Classes VI–X, use any eligible PGT, TGT, or OTHER staff according to the fairness rules.

Priority 4:

- If all eligible teachers have reached the 36-per-week limit, select the teacher with the lowest arrangement count above the limit and mark the assignment as "OVER CAP".

Priority 5:

- Use SELF STUDY only when absolutely no eligible teacher is available because of timetable conflicts or hard eligibility restrictions.

### Review & Edit Visibility

Show:

- Weekly arrangement count.
- Daily arrangement count.
- Teacher category (PGT/TGT/OTHER).
- OVER CAP status.

### Generator Summary

After generation, display:

- Total arrangements generated.
- Total SELF STUDY periods.
- Total OVER CAP assignments.
- Most-used teachers.
- Least-used teachers.
- Any rule violations or warnings.

### Audit Trail

Store:

- Generated date and time.
- User who generated the arrangement.
- Manual edits after generation.
- Original assignment before editing.

### Hard Rules That Must Never Be Broken

- Only PGT staff may be assigned to Classes XI–XII.
- TGT and OTHER staff must never be assigned to Classes XI–XII.
- A teacher cannot be assigned to two places during the same period.
- A teacher cannot be assigned if unavailable.
- Weekly counts must be tracked from saved database records, not only from the current generation session.

### Rule Priority Order

If any rules conflict, apply them in this order:

1. Class eligibility rules (PGT/TGT/OTHER restrictions).
2. No timetable conflicts.
3. Fair workload distribution.
4. Weekly cap.
5. Subject preference.
6. Random tie-breaker.

The final result should feel like a human school coordinator trying to distribute work fairly, not a system that repeatedly chooses whoever happens to have a free period.  
  
1. TGT/PGT class eligibility (hard rule)

Classify every teacher once from `teacher.designation`:

- starts with `PGT` → **PGT** — may cover classes VI–XII
- starts with `TGT` → **TGT** — may cover classes VI–X only, **never XI or XII**
- anything else (PRT, LIBRARIAN, COUNSELLOR, SPORTS, SPECIAL EDUCATOR, …) → **OTHER** — same as TGT: VI–X only, never XI/XII

Grade is read from the existing `classKey()` helper (already returns `XI A`, `XII C`, etc.). For every candidate substitute we filter out anyone whose category is not allowed for that slot's grade *before* any fairness sorting.

If a class XI/XII slot has zero PGT candidates free, fall back to `SELF STUDY` (same as today's conflict behavior) — TGTs are never used as a last resort here.

## 2. Weekly 36-substitution cap with fairness

The cap counts **only substitution assignments** (not the teacher's regular timetable periods), summed across **Mon–Sat of the current week**, persisted in the database.

### How the weekly count is built

Before generating, the generator loads every saved arrangement (`arrangements` table, any status — draft / scheduled / active / archived) whose `arrangement_date` falls in the same Mon–Sat week as the date being generated, and sums each teacher's substitution cells. That gives `weeklyCountSoFar[teacherId]`. The arrangement currently being edited is excluded so re-generating the same day doesn't double-count.

### Selection order for each slot (after eligibility filter)

1. Drop anyone whose `weeklyCount + 1 > 36` (hard cap).
2. Sort remaining candidates by, in order:
  - lowest **weekly** substitution count (incl. picks made earlier in this run)
  - lowest **daily** substitution count
  - **avoid back-to-back** periods (penalize if candidate already covered period p−1 or p+1 today)
  - avoid long consecutive own-class stretches around this period
  - alphabetical for stable tie-break
3. Pick the top candidate; increment their daily + weekly counters.

This replaces the current "lowest today, then lowest total schedule load" sort and produces a balanced distribution across the whole staff for the whole week rather than just the day.

### Fallback when no one fits

For a given slot, in order:

1. Eligible + under cap + free → normal pick.
2. Eligible + free but everyone is at 36 → pick the eligible candidate with the lowest weekly count anyway and flag the cell as **"Over cap"** (visible in Review & Edit as a small amber chip on the cell). Conflict counter is not incremented.
3. No eligible free candidate at all → `SELF STUDY` (counts as conflict, same as today).

## 3. Where this lives in code

- `src/lib/timetable.ts` — add `teacherCategory(t): 'PGT' | 'TGT' | 'OTHER'` and `canCoverGrade(category, classCell): boolean` (uses existing `classKey` to extract `VI`–`XII`).
- `src/lib/generator.ts`:
  - `generateArrangement` and `availableSubstitutes` take an extra `weeklyCounts: Map<teacherId, number>` argument (optional, defaults to empty for backward compat).
  - `freeCandidates` filters by eligibility.
  - New scoring function replaces the current `cands.sort(...)`.
  - Picks update both `loadToday` and a local weekly tally.
  - Cell type gains an optional `overCap?: true` flag.
- `src/lib/weeklyLoad.ts` *(new)* — `loadWeeklySubCounts(supabase, dateISO)` queries `arrangements` for the Mon–Sat window and returns the map. Excludes the arrangement currently being edited by id.
- `src/pages/admin/ArrangoGen.tsx`:
  - On generate / re-generate / edit, fetch weekly counts first, pass them in.
  - Show a small amber "Over cap" badge on any cell flagged `overCap`.
  - The existing teacher dropdown also respects eligibility + cap (greys out and labels capped teachers as `NAME · 36/36`).
- `public/app-version.json` and `package.json` → `1.0.5`.

## 4. Out of scope

- No UI for editing the 36 number — it's a constant `WEEKLY_SUB_CAP = 36`.
- No changes to Student view, Upload, Manage Arrangements list, Dashboard, Teachers, or Timetable pages.
- No DB migration — uses the existing `arrangements` table and its stored cells.
- Manage Teachers and Manage Timetable remain disabled (Beta).

## 5. Verification

- Generate an arrangement for a date when several TGTs are free during a class XII slot → no TGT appears; either a PGT covers it or it becomes SELF STUDY.
- Simulate a week where one PGT was assigned 35 subs Mon–Fri → on Saturday they are excluded from normal picks; only used with an "Over cap" flag if literally no one else is eligible.
- Same teacher should not get period 3 and period 4 back-to-back when another equally-eligible teacher with lower weekly count is free.
- Footer chip shows `V1.0.5`.