# KVS Arrango — Timetable upload, teacher management, and Review & Edit upgrade

Three independent features built on top of the existing 2026 timetable system. Today `src/lib/timetable-data.json` is bundled at build time and `TEACHERS` is derived from it. To let teachers manage data without redeploying, we move the timetable + teacher list into the database and load it at runtime, with the bundled JSON as a one-time seed fallback.

---

## Feature 1 — Manual timetable upload (admin)

New admin page **Manage Timetable** (`/admin/timetable`) with:

- File picker (`.xlsx`, `.xls`), drag-and-drop, 10 MB cap.
- Parses the workbook in the browser using `xlsx` (SheetJS).
- Auto-detects sheets by **fuzzy name match** (case/space/underscore-insensitive), not hardcoded indices:
  - `CLASS TEACHERS AND CO-CLASS TEACHERS`
  - `CLASS DISTRIBUTION`
  - `TEACHERWISE` (primary source for periods)
  - `CLASSWISE`
  - `SUBJECT TEACHERS`
  - `LAB TT`
- Auto-detects **periods per day** from the TEACHERWISE header row (handles 6, 7, 8, or other counts — no hardcoding).
- Auto-detects days present (MON–SAT, or fewer).
- **Validation report** shown before commit:
  - Missing sheet → red error chip + "file is incomplete, may not work properly".
  - Missing days/periods, blank teacher rows, duplicate teacher names, CLASSWISE vs TEACHERWISE cross-check mismatches → yellow warnings with row numbers.
  - User can still **Publish anyway** (with a confirm dialog) or **Cancel**.
- **Preview** tab: shows parsed teacher count, period count, days, and a sample of the TEACHERWISE grid so the teacher sees what was read before publishing.
- On Publish:
  - Writes a new row into `timetable_versions` (label e.g. "2026", uploaded_by, uploaded_at, period_count, days, raw sheets JSON).
  - Replaces `teachers` rows for the active version.
  - Marks the new version `is_active = true` and deactivates the previous one.
  - Logs to `activity_logs`.
- Sidebar list of past uploads with **Activate** / **Delete** (super_admin only for delete).

The seed migration imports the existing `src/lib/timetable-data.json` as version "2026" so nothing breaks on first deploy.

---

## Feature 2 — Manage teachers (add / edit / remove)

New admin page **Manage Teachers** (`/admin/teachers`), and the same controls embedded in the timetable page.

- Table of all teachers in the active version: honorific, display name, designation/subject, period count for the week.
- **Add teacher** dialog: honorific (MR/MRS/MS/DR/SHRI/SMT), name, designation (subject — Math, Science, etc.), optional starting schedule (blank by default).
- **Edit teacher** dialog: rename, change honorific, change subject.
  - On rename, we update the `teachers` row only. Because all references in the app go through `teacherById(id)`/`TEACHERS`, downstream views (generator, schedule cells, arrangement history rendering) read the new name automatically — no need to rewrite history rows in `arrangements`.
  - The `teachers.id` stays stable so saved arrangements keep working.
- **Remove teacher** with confirm. Blocks removal if the teacher appears in any non-empty schedule cell as the *owner* (we offer "remove + clear their schedule" as the explicit second step). Substitute references in past arrangements are left intact (historical record).
- Inline search + fuzzy "did you mean" (reuse `src/lib/fuzzy.ts`).
- All actions write to `activity_logs`.

Permissions: any admin can add/edit; only super_admin can remove.

---

## Feature 3 — Review & Edit upgrades (Arrango Gen)

Keep the existing per-cell substitute `Select` exactly as-is. Add **on top of it**:

1. **Cell-level**
  - **Swap** button on each filled cell — pick another assigned cell in the same period to exchange substitutes (only offers swaps that stay conflict-free).
  - **Lock** toggle (pin icon) — marks the cell as manual so a re-generate won't overwrite it.
  - **Note** field (small popover) — short free-text remark printed under the sub name on the sheet (e.g. "until recess", "send work").
  - **Clear** action — sets back to SELF STUDY in one click.
2. **Row-level (per absent teacher)**
  - **Auto-fill row** — re-runs the picker only for empty/self-study cells in that row.
  - **Clear row** — reset all cells in the row to SELF STUDY.
  - **Change reason** dropdown — edit the displayed reason label (ABSENT/OD/LEAVE/etc.) without re-opening Attendance.
3. **Table-level toolbar above the grid**
  - **Re-balance loads** — redistribute substitutes so no teacher gets more than X covers (slider 1–4, default 2).
  - **Re-generate (keep locked)** — re-runs the algorithm but preserves cells marked locked or manually edited.
  - **Show only conflicts** filter — hides rows with no self-study.
  - **Sub load summary** chip row — top 5 teachers by today's substitution count, click to highlight their cells in the grid.
  - **Undo / Redo** for edits in this session (in-memory stack, no persistence).

Each addition is small and isolated; nothing removes existing behaviour.

---

## Technical notes

### Data model (Supabase migration)

```sql
-- versions of the master timetable
create table public.timetable_versions (
  id uuid primary key default gen_random_uuid(),
  label text not null,                -- "2026"
  period_count int not null,
  days text[] not null,               -- e.g. {MON,TUE,WED,THU,FRI,SAT}
  raw_sheets jsonb not null,          -- normalised parse of every detected sheet
  is_active boolean not null default false,
  uploaded_by uuid,
  uploaded_by_name text,
  uploaded_at timestamptz not null default now()
);

-- teachers belong to a version
create table public.teachers (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.timetable_versions(id) on delete cascade,
  honorific text,                     -- MR / MRS / MS / DR / SHRI / SMT
  name text not null,                 -- "ABHIMANYU SINGH"
  designation text,                   -- "PGT MATHS"
  schedule jsonb not null default '{}'::jsonb,   -- { MON: { "1": "XII E", ... }, ... }
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
```

Both tables: `GRANT SELECT, INSERT, UPDATE, DELETE … TO authenticated; GRANT SELECT TO anon; GRANT ALL TO service_role;`, RLS enabled, policies:

- `SELECT` allowed to anon+authenticated (active version is needed by student view if ever surfaced, and by admins).
- `INSERT/UPDATE` allowed when `is_admin(auth.uid())`.
- `DELETE` allowed when `has_role(auth.uid(),'super_admin')`.

Add realtime on both tables so multiple admins stay in sync.

### Code changes

- `src/lib/timetableStore.ts` — new module, fetches active version + teachers from Supabase, caches in memory, exposes the same `TEACHERS`, `teacherById`, `DAYS`, `PERIODS` API the app already uses. Bundled JSON becomes the fallback only when the table is empty (first-run seed via migration).
- `src/lib/timetable.ts` — refactored to consume `timetableStore` instead of importing the JSON directly; existing helpers (`formatClassLabel`, `classKey`, `cleanSubName`, `isCoverableClass`, `dayFromDate`, `nthSaturdayOfMonth`, `splitTeachers`) stay unchanged.
- `src/lib/timetableImport.ts` — new SheetJS-based parser that returns `{ periodCount, days, teachers[], warnings[], errors[] }`.
- `src/pages/admin/Timetable.tsx` — new upload UI.
- `src/pages/admin/Teachers.tsx` — new teacher CRUD UI.
- `src/pages/admin/ArrangoGen.tsx` — wires up the new Review & Edit controls; algorithm changes live in `src/lib/generator.ts` (`autofillRow`, `swapCells`, `rebalance`, `regenerateKeepingLocked`).
- `src/components/AdminLayout.tsx` — add nav links for "Timetable" and "Teachers".
- `src/App.tsx` — register the two new routes.
- New dep: `xlsx` (SheetJS community build).

### Out of scope

- Auto-generation of timetable from constraints (explicitly deferred by you).
- Per-teacher personal timetable upload.
- Editing the *raw sheets* (CLASSWISE, LAB TT, etc.) cell-by-cell in the UI — for now those come only from the uploaded file. We can add cell editors later.

---

Reply with anything you want changed (different controls in Review & Edit, different permissions, only some sheets required, etc.) and I'll revise. Otherwise I'll start building once you approve.  
  
  


Separately: improve the existing Review and Edit section

Keep the current functionality as-is (selecting from the list of available teachers) — don't remove that. On top of it, please add more editing options in that same section, beyond just selecting. Think through what additional edits would make sense there and suggest options.  
  
Hello Lovable, hope you're doing well.

I want to add two more features to the KVS Arrango project, building on the 2026 timetable data I already gave you.

Feature 1: Manual timetable upload by teachers

Right now, only developers can update the timetable data because only they have access to Lovable. I want teachers to be able to upload the timetable directly from the KVS Arrango dashboard instead, so they don't have to depend on developers going into Lovable every time.

This is the main school timetable (PM Shree KVS No. 2, Shift 2), not individual personal timetables.

When a teacher uploads the Excel file, the system should auto-detect and read everything in it correctly, the same way it currently reads the sheets in the 2026 file: CLASS TEACHERS AND CO-CLASS TEACHERS, CLASS DISTRIBUTION, TEACHERWISE, CLASSWISE, SUBJECT TEACHERS, and LAB TT.

If the uploaded file is missing any of these required sheets/data, the system should warn the teacher that the file is incomplete and may not work properly, rather than failing silently or breaking.

The structure may change in future (for example, periods per day could change from 8 to 6, or stay the same), and in future years we'll upload a 2027 version, so the system should be able to handle these changes, not just be hardcoded to the 2026 format.

For now, this upload is manual. In the future we plan to add an automatic timetable generator, but that's not part of this request.

Feature 2: Add, edit, and remove teachers

Right now we have about 62 TGTs in the system. I want a way to manage them directly:

Add new teachers, along with their subject (Math, Science, etc.)

Edit existing teacher names (in case there's a typo or mistake in the current data)

Remove teachers (for example, when someone is transferred out)

If a teacher's name is edited, make sure that change updates correctly everywhere that teacher's name is referenced in the existing data, so it doesn't break the timetable or any other linked data.

In the Review and Edit section, right now we can only select from the existing list of teachers. I want more editing options here, not just selecting from a dropdown. Please think through what additional edits would make sense in that section and suggest options.

Everything should work seamlessly and handle errors properly. If something breaks or doesn't work as expected, please fix it before considering this done.  
  
  
  
Separately: improve the existing Review and Edit section

Keep the current functionality as-is (selecting from the list of available teachers) — don't remove that. On top of it, please add more editing options in that same section, beyond just selecting. Think through what additional edits would make sense there and suggest options.