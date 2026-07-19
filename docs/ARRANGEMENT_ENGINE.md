---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# ARRANGEMENT ENGINE

> The complete behavioural spec of `src/lib/generator.ts` and `src/lib/timetable.ts`, verified against code on 2026-07-19. If this doc and the code disagree, the code wins and this doc is bugged — fix the doc in the same commit.

## 1. What the engine does

Given a `date`, the school `day`, the number of `periods`, and an `AttendanceEntry[]` (who is absent and how), the engine returns an `ArrangementResult` with:

- `rows` — one row per absent teacher, one cell per period, each cell holding either a substitute pick, `SELF STUDY`, `VACANT`, or a merged-section label.
- `lunchDuty` — a small roster of teachers picked for the lunch-break duty (see §7).
- Weekly load snapshots before/after (`weeklyCountsBefore`, `weeklyCountsAfter`) and today's per-teacher totals (`todayAssignments`).
- `conflicts` (VACANT/self-study count) and `overCapCount` (assignments made past the weekly cap under override).

Consumers: `Upload.tsx` (initial generation), `ArrangementDraft.tsx` (edits via `applyEdit` / `availableSubstitutes`), `arrango-ai-assist` (AI review).

## 2. Domain vocabulary

| Term | Definition |
|---|---|
| **Day** | One of `MON`, `TUE`, `WED`, `THU`, `FRI`, `SAT`. Sunday is not a school day. |
| **Period** | Integer 1..`periodCount`. Default 8. Lunch break sits **between P4 and P5** — P4/P5 themselves are normal teaching periods. |
| **Teacher category** | Derived from designation: `PGT` (senior gate), `TGT`, or `OTHER`. See `teacherCategory()`. |
| **Senior grade** | `XI` or `XII`. Only PGTs may cover these. |
| **Coverable cell** | A non-empty schedule cell that is either a real class, `CLA-<class>` (a specific CCA duty), or a Saturday P7/P8 bare `CLA` (the teacher's own CCA duty). Anything else — subject-code-only cells, bare admin duty on other days — is skipped. |
| **PRAC / LAB / FULL** | Cell tags that force group-scoping: a run of consecutive matching PRAC cells for the same absent teacher is treated as one block and assigned to the same substitute across the block. |
| **CLA** | Class Assembly / CCA duty. `CLA` alone on Sat P7/P8 is coverable (see §6.1). Anywhere else, bare `CLA` is generic admin duty and never needs a substitute. |

## 3. Absence semantics

`AttendanceEntry.status` values map to absent periods as follows (`generator.ts:54-70`):

| Status | Absent periods |
|---|---|
| `PRESENT` | none |
| `ABSENT` / `OD` / `LEAVE` | all |
| `1ST HALF OD` / `LEAVE 1ST HALF` | P1..P4 |
| `2ND HALF OD` / `LEAVE 2ND HALF` | P5..P8 |
| `SHORT LEAVE` / `PARTIAL` | `entry.customPeriods` |

Half-day statuses also tag the teacher as `halfDayLeave` — the scoring function gives them a small boost when picking substitutes for the half they are actually free.

## 4. Hard rules (never violated)

Every candidate teacher for a given slot must satisfy **all** of these (`freeCandidates`, `generator.ts:221-238`):

1. Not the absent teacher themselves.
2. Not absent in that period.
3. Their own schedule cell in that period must be free (not a coverable class and not a Sat P7/P8 CCA bare `CLA`).
4. Not already assigned to another substitution in the same period.
5. **PGT-only senior gate** — if the class involves XI or XII (parsed from `classKey`, or matched against a raw `\b(XII|XI)\b` regex on the cell text with `CLA-` stripped), only PGT teachers pass (`canCoverCell`, `timetable.ts:137-149`).
6. **Weekly cap** — a teacher already at 36 substitutions this Mon–Sat week is excluded, unless `opts.overCapOverride === true`.

The senior-grade regex fallback (rule 5) is deliberate: it prevents accidental gate-bypass when the cell text is malformed (`XI-AI`, `XII-COMP`, etc.) and `classKey()` returns null.

## 5. Scoring (fairness + preferences)

Once the eligible pool exists, each candidate gets a numeric score; **lower is better** (`scoreCandidate`, `generator.ts:279-316`).

```
weekly * 100                    ← primary fairness: spread across the week
+ today * 40                    ← spread today's load
+ nearCap * 500                 ← strongly avoid pushing anyone toward the cap
+ adjacent * 5                  ← small penalty for adjacent periods (anti-burnout)
- continuity * 40               ← prefer same sub for the same absent teacher
- subjectMatch * 60             ← prefer subject match (especially senior)
- halfDayReturn * 20            ← prefer a half-day returner for their free half
- satCcaPref * 250              ← Sat P7/P8 CCA: prefer teacher-feedback pool
+ accessibilityPenalty * 400    ← Bharti Pandey: avoid upper floors when possible
```

- `nearCap` triggers at `weekly >= WEEKLY_CAP - 3` (`= 33`).
- `subjectMatch` compares canonicalised subject tokens from the teacher's designation vs. the raw cell (see `SUBJECT_TOKENS`/`SUBJECT_CANON` in `timetable.ts:268-300`).
- `continuity` = 1 iff this candidate has already covered this same absent teacher earlier today.
- Ties are broken by `displayName` alphabetically for determinism.

## 6. Domain-specific rules (school-provided)

### 6.1 Saturday P7 / P8 CCA (`isSaturdayCcaSlot`, `isBareCcaSlot`)

- On Saturdays only, P7 and P8 are CCA slots that appear either as `CLA-<class>` (specific class teacher) or a bare `CLA` (no class attached — treated as that teacher's own home-class CCA).
- Bare `CLA` on Sat P7/P8 IS coverable. `labelForSlot()` (`generator.ts:12-20`) resolves the label to `"<home class> (CCA)"` using `teacherHomeClass()`.
- `teacherHomeClass()` first consults the authoritative map `SAT_CCA_HOME_CLASS_BY_TEACHER` (`timetable.ts:233-236`):
  - `ANIL KUMAR MEENA → X A`
  - `MUKESH JOSHI → X B`
  Only if a teacher has no explicit mapping does it fall back to inferring the class the teacher teaches most often across the week.
- **Preferred substitute pool for Sat CCA** — the following teachers get a strong soft preference (score bias −250) whenever they are eligible for a Sat P7/P8 CCA slot:
  `EKTA KAPOOR, SHUBHA, RUMA DAS, PREETI SHARMA, SHAMSHEER, KRITIKA THAKUR, ABHISHEK SHARMA, ANSHUL SHARMA, HARISH`
  (`SAT_CCA_PREFERRED_POOL`, `timetable.ts:158-168`). This is a bias, **not a hard filter** — the PGT senior gate and the weekly cap still apply, and if no pool member is available anyone eligible can be picked.

### 6.2 XI C Practical pair rule (Vijay ↔ Anjali) — Saturday P7 / P8 only

- Applies exclusively to Saturday P7/P8 cells with `rawClass === "XI C (PR)"` (`isXICSatPracSlot`, `generator.ts:256-261`).
- If the absent teacher and a **present** teacher share that exact same cell in that exact period, the present teacher is surfaced as the substitute on the sheet without incrementing their weekly load — they are already teaching that practical (`generator.ts:454-478`).
- Does **not** apply anywhere else. There is no generic co-teaching shortcut.

### 6.3 Accessibility — MS. BHARTI PANDEY (TGT SCIENCE)

- Leg disability. Whenever she is a valid candidate, the scoring engine adds a **+400 penalty** for any non-ground-floor cell.
- Ground-floor class keys (`GROUND_FLOOR_CLASS_KEYS`, `timetable.ts:187-193`): `VII A, VII B, VIII B, VIII C, VIII D, VIII E, VIII F, IX B, XI A, XI B, XI C, XI D, XI F, XII A, XII B, XII C, XII D, XII E, XII F`.
- **G13 is intentionally excluded** — the room maps to different classes at different times.
- Soft bias only. If no ground-floor slot is available she can still cover upper floors rather than leaving a period vacant. All hard rules still apply first.
- Applies to her only, matched by `displayName` containing `BHARTI PANDEY` (`isAccessibilityTeacher`).

### 6.4 Section auto-merge

- After the main pass, any VACANT cell in a period can absorb an adjacent same-grade covered cell in the **same** period (e.g. IX A + IX B become a merged classroom under one substitute).
- Enabled by default (`opts.autoMerge = true`); disable per-run when the caller wants strict per-section assignment.
- Guardrail: **one substitute may absorb at most one sibling section per period.** A cell that has already merged with another is not eligible to absorb a third (`alreadyMerged` set, `generator.ts:529-552`).

### 6.5 Co-taught slot dedupe

If multiple absent teachers share the exact same specific class in the same period, only ONE substitute is needed. The generator picks a deterministic owner by `formalName` alpha order (`generator.ts:399-420`). Bare Sat CCA slots are exempt from this dedupe because each teacher's `CLA` represents their own home class.

### 6.6 PRAC / FULL group scoping

Consecutive PRAC/FULL cells for the same absent teacher and the same class text are grouped and assigned to a single substitute across the whole run (`buildSlotGroups`, `generator.ts:333-361`). Groups are then processed hardest-first (by candidate count) so tight constraints don't get stranded.

## 7. Lunch duty

Lunch is a **break between P4 and P5**, not a period. `LUNCH_DUTY_COUNT = 5` teachers are picked as duty officers (`generator.ts:576-591`):

- Must be present through both P4 and P5.
- Must have their own P4 and P5 free.
- Must not already be assigned as a substitute in P4 or P5.
- Sorted by lowest weekly substitution load, then alpha by `displayName`. Top 5 taken.

## 8. Weekly load tracking

Two-layer system (see also **DATABASE_ARCHITECTURE.md §3.9**):

1. **In-memory during generation.** `ctx.weekly` starts from the `weeklyCounts` passed in by the caller (via `loadWeeklySubCounts()` in `weeklyLoad.ts`, which excludes today so re-generating today doesn't double-count). Every `commitAssignment` increments it.
2. **Persistent ledger.** On publish (`Upload.tsx` and `publish_arrangement_draft` RPC), `apply_weekly_sub_counts(date, entries)` rewrites `weekly_sub_ledger` for that date and rebuilds `weekly_sub_count` from the ledger for that Mon–Sat week. The ledger is the source of truth; the count table is a rollup.

`reset_weekly_sub_counts(teacher, week_start)` lets the Primary Administrator wipe a week's substitutions for one teacher (or the entire week if teacher is null) and rebuild. See **API_DOCUMENTATION.md**.

The `WEEKLY_CAP = 36` constant lives in `generator.ts:33`. Both `generator.ts` and `timetable.ts` re-export it (`WEEKLY_SUB_CAP`) — kept in sync manually. **Logged for TECH_DEBT** (single-source-of-truth).

## 9. Edit-time helpers

After initial generation, the UI can:

- `availableSubstitutes(result, teacherId, period, ...)` — recomputes the eligible pool for one cell taking into account already-assigned substitutes elsewhere.
- `applyEdit(result, teacherId, period, newSubId)` — swaps a substitute (or clears to VACANT), recomputes `conflicts` and `todayAssignments`, marks the cell `manual: true`. Does **not** re-run the weekly cap check — manual overrides trust the editor.
- `renameCellSubstitute(...)` — sets a free-text substitute name (e.g. an outside teacher not in `TEACHERS`).

## 10. Monthly Test overlay (opt-in)

`monthlyTestEnabled` is a per-run flag with unlimited entries. Entries are metadata only — they don't affect scoring or eligibility, they just render on the exported sheet. Helpers: `setMonthlyTestEnabled`, `addMonthlyTestEntry`, `updateMonthlyTestEntry`, `removeMonthlyTestEntry`, `clearMonthlyTests`, `setMonthlyTest`.

## 11. Determinism & testability

Every tie-break falls back to `displayName` alpha. Group ordering is by candidate count (hardest first) then period. Same inputs → same output. `src/lib/generator.test.ts` covers the PGT gate, Sat CCA rules, and accessibility penalty; `scripts_test-arr.ts` runs an end-to-end audit harness against `timetable-data.json`.

## 12. Rule locations quick-index

| Rule | File / lines |
|---|---|
| Weekly cap constant | `generator.ts:33` |
| Lunch is between P4 & P5 | `generator.ts:212-215` |
| PGT senior gate | `timetable.ts:132-149` |
| Sat CCA slot detection | `timetable.ts:215-228` |
| Sat CCA preferred pool | `timetable.ts:158-168` |
| Sat CCA home-class map | `timetable.ts:233-236` |
| Accessibility rule | `timetable.ts:170-204`; scoring at `generator.ts:301-315` |
| XI C practical pair rule | `generator.ts:252-276`, applied `454-478` |
| Section auto-merge | `generator.ts:514-556` |
| Lunch duty selection | `generator.ts:576-591` |
| Scoring formula | `generator.ts:279-316` |
