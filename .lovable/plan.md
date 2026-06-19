# v1.0.6 — Human-like substitution picks

Goal: close the gap between Arrango's generated sheet and the teacher's manual sheet for 19.06.2026, without breaking the rules we just built (TGT can't cover XI/XII, 36/week cap, fairness).

## What changes (behavior)

1. **Continuity bonus** — when picking a sub for an absent teacher's slot, give a small bonus to a teacher who already covered another period for *the same absent teacher today*. Result: SHAMSHER tends to repeat for Tirupati, JOHN MAJOR repeats for Swati's XI classes, etc. Fairness (weekly/daily) still dominates so no one blows past 36.

2. **Subject-aware PGT for XI/XII** — parse the subject token from the teacher's designation (`PGT MATHS`, `PGT PHYSICS`, `PGT ENG`, …) and from the raw class cell when one exists (e.g. `XI E MATHS`, `XII B PHY`). If the absent slot has a recognizable subject, prefer free PGTs of that subject. Falls back to any free PGT, then SELF STUDY — same as today.

3. **Half-day-returning preference** — a teacher whose attendance is `LEAVE 1ST HF` / `OD 1ST HF` (or 2ND HF) gets a small score bonus on the periods they are present. Reflects the human habit of giving the returning teacher a slot in their free half.

4. **Weekly memory kept** — Mon–Sat counts from `arrangement_runs` continue to drive the 36 cap and fairness ordering (already shipped in 1.0.5). No change to the DB.

## Scoring (lower is better)

```text
score = weekly * 1000
      + today  * 50
      + adjacent * 5         (back-to-back already-assigned period)
      - continuity * 8       (already covered this absent teacher today)
      - subjectMatch * 6     (PGT subject matches the cell's subject)
      - halfDayReturn * 4    (teacher is on a half-day leave, slot is in free half)
```

Weights are tuned so fairness still wins ties — a teacher 1 weekly-count ahead is never overtaken by continuity or subject bonuses.

## Files touched

- `src/lib/timetable.ts` — add `teacherSubject(t)` and `cellSubject(raw)` helpers. Small regex against the existing designation string and a token list (`MATHS`, `PHY`, `CHEM`, `BIO`, `ENG`, `HIN`, `SST`, `ECO`, `BST`, `ACC`, `CS`, `IP`, `PE`, `SKT`).
- `src/lib/generator.ts` — extend `Ctx` with `subjectOf` map and per-absent-teacher coverage memory; rewrite `scoreCandidate` with the new terms; pass through `availableSubstitutes` unchanged in signature so the UI keeps working.
- `package.json` + `public/app-version.json` → `1.0.6`.

## Out of scope (not touched)

- No DB migrations. No UI changes in Review & Edit (badges, dropdowns, Over-cap stay). Student view, Upload, Manage Arrangements, Dashboard, Teachers, Timetable — untouched. Manage Teachers / Manage Timetable remain Beta-disabled.
- Not auto-publishing or auto-saving differently — `handleGenerate` flow is the same.

## Verification

- Re-run with the same attendance (Nikhil LEAVE 1ST HF, Tirupati/Manisha/Preeti/Ruma/Swati ABSENT) and compare picks against the teacher's PDF — expect majority of cells to either match or be a same-subject equivalent.
- Confirm Over-cap badges and SELF STUDY fallback still appear when applicable.
- Quick sanity: no TGT lands on XI/XII; weekly counts in dropdown labels reflect prior Mon–Thu loads.
