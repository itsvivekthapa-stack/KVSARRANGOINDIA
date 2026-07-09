# KVS Arrango v1.0.7 — Advanced Editing & UX Overhaul

Big-picture: move from a generic form-shaped Review & Edit into a real workspace, make Monthly Test opt-in and unlimited, hide auto-merge behind the engine, and make Save & Count impossible to forget. All data continues to be read/written live from the Lovable Cloud backend (Supabase) — no mocks.

## 1. Monthly Test — opt-in + unlimited entries

- Add a single header toggle "Monthly Test today" (default OFF, persisted in `arrangement_runs` metadata so it survives reload). When OFF: no MT column, no MT UI anywhere. When ON: MT column renders permanently after Period VIII.
- Redesign MT data model in `generator.ts`: replace the per-row single `monthlyTest` with an array `monthlyTests: { id, className, invigilatorId, invigilatorName, note? }[]` at the result level (not per-row). Any number of entries. This matches the reality (MT is informational, not a substitution).
- New "Monthly Test panel" in Review & Edit (dedicated card, not stuffed into rows):
  - Add-row button, remove per row.
  - Class/Section: searchable combobox (cmdk) over the full class list from `timetable.ts`, with grade grouping.
  - Invigilator: searchable combobox over `TEACHERS` with formal name + category.
  - Optional note field.
  - Bulk actions: "Clear all", "Duplicate last".
- `ArrangementSheet.tsx` render: when MT enabled, show the column and merge all entries into a compact multi-line cell (or show a badge count with the list below the sheet).

## 2. Review & Edit — advanced workspace, kid-simple UI

Replace the wide dropdown-per-cell layout with a proper editing surface:

- Sticky left column (Teacher • Reason) and sticky header row.
- Every substitute cell becomes a click-to-open Command menu (cmdk): searchable by name / subject / category with keyboard nav, showing category + today's load + weekly load inline. Same component reused for MT invigilator.
- Row toolbar (hover-reveal on the teacher name):
  - "Fill row" → auto-pick subs for every empty cell in that row using the current generator scoring.
  - "Clear row" → set all cells to VACANT.
- Cell actions (right-click / kebab): Mark VACANT, Rename displayed name (keeps existing `renameCellSubstitute`), Reset to auto pick.
- Multi-select: shift-click across cells → bulk "assign same teacher" (great for PRAC blocks the engine didn't group).
- Filter bar: "Show only rows with conflicts", quick search.
- All actions still call the existing `applyEdit` / `renameCellSubstitute` helpers so the state model stays intact.

## 3. Auto section-merge — silent

- Remove the "auto-merge" toggle from the UI entirely. Engine always runs merge (`autoMerge: true`) — same behavior we already ship.

## 4. Attendance — advanced teacher search

- Replace the plain input with a cmdk-based multi-select: search by name, formal name, category, or subject. Shows a status pill next to each teacher; changing status is a single click. Keyboard-first.

## 5. Save & Count — impossible to forget

- Turn "Save & Count" into a prominent primary action; move Generate / Save&Count / Export cluster into a dedicated sticky action bar at the top-right of the sheet (currently they sit awkwardly in the middle).
- Add a dirty-state watcher: if the arrangement changed since the last successful `apply_weekly_sub_counts`, show a persistent amber banner "Not saved to weekly ledger yet" and a pulsing dot on the Save & Count button.
- Downloads (PDF/PNG/Print) stay unrestricted, but if unsaved: show a one-time non-blocking confirm-style toast: "Downloaded. Don't forget Save & Count to update the 36/week ledger." with a Save now action.
- After a successful Save & Count: toast + green check on the button + banner clears.

## 6. Weekly workload panel

- Keep the bar-chart panel (it works). Additions:
  - Per-teacher kebab → "Reset this teacher's week" (deletes their rows from `weekly_sub_ledger` for the current week and refreshes `weekly_sub_count`). Confirms with a small modal.
  - Admin-only "Reset entire week" button under the panel with a stronger confirm.
- Both reset actions go through a new SECURITY DEFINER RPC (`reset_weekly_sub_counts(_teacher_id text|null, _week_start date)`) so RLS stays intact.

## 7. Lunch Duty roster

- Bump default `LUNCH_DUTY_COUNT` from 3 to 5.
- Redesign card: 5 chips with formal name + category, sortable, and let admin swap any pick via the same cmdk combobox (writes into the run metadata so it persists).

## 8. Admin Dashboard — Google/Apple-grade polish

- Replace the three flat stat cards with a hero-style summary strip: large numeric with a trend sparkline (last 7 arrangements), soft gradient tokens (using semantic tokens only — no hardcoded colors).
- Add a "Today at a glance" panel: active arrangement date, published-at, teacher count, VACANT count, unsaved-ledger warning.
- Add a "Recent activity" list (reads from `activity_logs`, already exists) with icons + relative time.
- Tighten spacing/typography per current design system; no new fonts.

## 9. Version bump

- `public/app-version.json` → `1.0.7` with matching release notes. The version watcher auto-picks it up on deploy.

## 10. Live-server discipline

- No client-only mock state introduced in this pass. Every new persisted field (MT toggle state, lunch-duty swaps, MT entries) is written back to `arrangement_runs.payload` (JSONB we already store) so a reload rebuilds the exact same view.

---

## Technical notes (for the codebase)

- `src/lib/generator.ts`: swap per-row `monthlyTest` → `result.monthlyTests[]`; add `LUNCH_DUTY_COUNT = 5`. Keep back-compat `setMonthlyTest` as a thin shim that pushes into the array.
- `src/pages/admin/ArrangoGen.tsx`: extract three subcomponents to keep the file sane — `ReviewEditGrid.tsx`, `MonthlyTestPanel.tsx`, `AttendanceEditor.tsx`. Sticky action bar lives in `ArrangoGen` itself.
- `src/components/ui/*`: reuse existing `command`, `popover`, `dialog`, `toast` primitives (all already installed via shadcn — no new deps).
- `src/components/ArrangementSheet.tsx`: MT column render swaps to array-driven; unchanged for CLA/merge.
- `src/pages/admin/Dashboard.tsx`: restructure into hero-stat + today panel + recent activity. Uses existing `activity_logs` reads.
- New RPC via migration: `reset_weekly_sub_counts` (SECURITY DEFINER, admin-gated).
- Types will regen after the migration; UI wiring lands after.

## Out of scope this turn

- Rewriting the export/PDF renderer visuals (only repositioning the buttons).
- New auth flows or role changes.
- Any change to student-facing view.  
  
