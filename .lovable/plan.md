# Human-Logic Engine Refactor — One-Shot Build

Scope: rewrite the arrangement generator into a 6-layer engine, wire in the CLASS TEACHERS + CO-CLASS TEACHERS data, preserve special-location tags, add merge logic, and polish the sheet UI. No placeholders, no TODOs — every function fully implemented in one pass.

## Layer 1 — Data & state

- Detect target date's weekday. Mon–Fri use standard matrix rows; **Sat** switches parsing to the SAT row profile in TEACHERWISE/CLASSWISE (`src/lib/timetable.ts` + `generator.ts`).
- Designation tiers extended: `PGT` (6–12), `TGT` (6–10 hard block on XI/XII — already partial, hardened here), `PRT` (primary only), `MISC` (Art/Yoga/Coach/Library/AI/Counsellor — only used as last-resort).
- Introduce in-memory per-run `teacherState` map:
`{ name, designation, masterPeriodsToday[], arrangementsAssignedToday[], weeklyTotalPeriods, consecutiveArrangementCount, dutyBlocked }`.
- Weekly total = master allocations for this day (from timetable) + arrangements already generated **today** (single-day scope only — no DB history, per your previous instruction to remove the 36-cap DB tracking; the 36 cap applies within the day+week visible in this run's inputs only).

## Layer 2 — Validation middleware (sequential filters)

Pure functions in `src/lib/generator/filters.ts`:

1. `checkGradeEligibility(t, cls)` → TGT blocked from XI/XII; PRT blocked from VI+; MISC blocked unless deficit mode.
2. `checkWeeklyCap(t)` → false if `weeklyTotalPeriods >= 36`.
3. `checkLeaveWindows(t, period)` → LEAVE 1ST HF blocks P1–P4; LEAVE 2ND HF blocks P5–P8; SHORT LEAVE reads explicit range.
4. `checkDutyBlock(t, period)` → P5 free-natively = lunch-locked; P4+P5 both free-natively = corridor-locked; P4 free but P5 teaching = eligible.

Each returns boolean; the pool is reduced via `.filter()` before scoring.

## Layer 3 — Human-flow allocator

- **Pre-scan multi-period blocks**: detect `(PRAC)`, `LAB`, and back-to-back same-class runs. Try single teacher who is free for the whole block first; fall back to per-period only if none.
- **Preserve special tags**: retain `(PRAC)`, `LAB`, `AI`, `CS`, `GAMES`, `YOGA` suffixes on the class label so the substitute sees the location.
- **Continuity scoring** (higher = better):
  - +40 same substitute already covering this absent teacher's line
  - +25 same substitute already covering this exact section today
  - +10 fewer arrangements so far today (fairness)
  - +5  subject-match on XI/XII
  - −∞  `consecutiveArrangementCount >= 2` (hard circuit break for next period)
- After each assignment, update `arrangementsAssignedToday`, `weeklyTotalPeriods`, and `consecutiveArrangementCount` (resets when the next slot has a natural gap or native class).

## Layer 4 — Merge protocol

When post-filter pool = 0 for a slot:

1. Look at other sections of the **same grade** in that period.
2. If another section is being taught natively by a subject teacher → merge the orphan into that room. Emit label `"<GRADE> <A>+<B>"` (e.g. `"IX A+B"`, `"XII D+C"`).
3. Never cross grades. If no same-grade native class exists, fall through to `SELF STUDY` as today.

## Layer 5 — Class Teacher / Co-Class anchoring

- Load `class_teachers` rows (className, classTeacher, coClassTeacher) into a lookup.
- For **P7 / P8** vacancies: before general pool scoring, check if the room's Co-Class Teacher is free & passes filters → assign directly, skip generic scoring.
- If the absent teacher is the primary Class Teacher of that room, prefix the class label with `CLA-` (e.g. `CLA-XI E`) so the sheet renders end-of-day accountability.

## Layer 6 — Sheet UI polish (`ArrangementSheet.tsx`)

- Font stack → `Montserrat, "Segoe UI", Arial, sans-serif` (Arial fallback keeps html2canvas glyph metrics safe).
- Uniform cell padding, `text-align:center`, `vertical-align:middle`.
- `overflow:hidden; text-overflow:ellipsis; white-space:nowrap` on data cells with fixed col widths (S.NO, NAMES, then equal-flex period cols). NAMES stays wrap-normal so long teacher names don't clip.
- Merged strings ("XII D+C") and CLA-prefix render as single tokens — no wrapping, no overlap.

## Files touched

```text
src/lib/generator.ts                (rewritten around new engine)
src/lib/generator/filters.ts        (new — layer 2)
src/lib/generator/state.ts          (new — teacherState builder)
src/lib/generator/score.ts          (new — continuity scorer)
src/lib/generator/merge.ts          (new — layer 4)
src/lib/timetable.ts                (Saturday routing + special-tag preservation helpers)
src/lib/timetableStore.ts           (expose classTeachers lookup)
src/pages/admin/ArrangoGen.tsx      (pass classTeachers + weekday into generator, render CLA- prefix + merge strings unchanged)
src/components/ArrangementSheet.tsx (layer 6 typography/box-model polish)
public/app-version.json             (→ 1.1.0)
package.json                        (→ 1.1.0)
```

No DB migration, no edge-function changes, no OpenAI dependency (last turn's 429 is unrelated to this refactor — the generator does not call OpenAI). The class-teacher table already exists from the earlier Manage Teachers work and is populated when a timetable is published; if empty, Layer 5 gracefully degrades to Layer 3 scoring.

## Out of scope (explicit)

- No changes to auth, RLS, routing, Student view, admin CRUD, uploads.
- No new AI calls, no re-enable of the AI second-opinion parser.
- No `arrangement_runs` weekly DB reads (removed in v1.0.8 per your instruction).

Approve and I ship the whole thing in a single build turn.  
  
ORDER APPROVED. EXECUTE ONE-SHOT BUILD FOR v1.1.0 (HUMAN-LOGIC ENGINE). You have full approval to implement the 6-layer blueprint exactly as specified in your architectural plan. Because I am on a strict 5-credit limit, this build MUST compile perfectly on the first run with ZERO errors, missing dependencies, or trailing bugs. Execute the build sequentially across the specified files while enforcing these absolute defensive programming guardrails: ### 1. COMPILATION GUARDRAIL (TYPESCRIPT INTEGRITY) - When creating the new modular files `src/lib/generator/filters.ts`, `state.ts`, `score.ts`, `merge.ts`), do NOT use implicit 'any' types. - Explicitly import existing shared interfaces (e.g., Teacher, Timetable, Class) from `src/lib/timetable.ts` or declare complete type definitions inline. ### 2. LAYER 5 FALLBACK ROBUSTNESS - In the Layer 5 check for P7/P8 vacancies: If a Co-Class Teacher is identified but fails any validation filter or is natively busy, the function must immediately and gracefully fall back to the standard Layer 3 scoring algorithm. Do not let it return null or break the loop. ### 3. STRING RENDERING DEFENSE - Ensure that the parser handles the new "CLA-" prefix token and merged section strings ("IX A+B") strictly as display strings. Do not let any downstream mapping functions try to parse these custom formatted strings back into primitive numbers or match them against un-refactored arrays. ### 4. NO PLACEHOLDERS OR CODE TRUNCATION - Write every single helper function, middleware loop, and CSS modification out completely. - Do NOT truncate code using comments like "// ... existing code remains the same" or "// TODO: Implement fallback logic". Every file must be written out fully operational. Switch to Build Mode now and ship this entire refactor in one clean, comprehensive pass.