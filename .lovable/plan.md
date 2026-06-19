## KVS Arrango v1.0.4 — Review & Edit rework + disable beta tabs

### 1. Remove the recent Review & Edit upgrades

In `src/pages/admin/ArrangoGen.tsx` and `src/lib/generator.ts`, strip out everything added last turn:

- Remove the **Pin / Lock** toggle on every cell (the pin icon column in the screenshot).
- Remove the **Re-generate (keep locked)** button and the "Pin a cell to lock it…" helper text.
- Remove **Undo / Redo** buttons and the in-memory history stack (this is what's making the table feel slow — every edit was cloning state into a 50-deep stack).
- Remove the **Top covers today** chip row.
- Remove the per-row **Fill** and **Clear** buttons shown in the screenshot.
- Keep what was already working before: the absent/covered counters, the per-cell teacher `Select` dropdown, the PDF/PNG/Print export, and the live preview.

Result: Review & Edit goes back to the lean version — one dropdown per cell, nothing else above the table.

### 2. Add "Edit teacher display name" inside Review & Edit

New, lightweight feature that does **not** touch the database or the timetable:

- Next to each teacher dropdown, add a small pencil icon.
- Clicking it turns the cell into an inline text input pre-filled with the currently-selected teacher's display name.
- On save (Enter / blur), the arrangement cell stores the typed string as a **display override** for that single cell only. The underlying `teacher_id` selection is preserved, so generator logic, conflict detection, and saved arrangements stay intact.
- The override is what gets rendered in the preview, the PDF, the PNG, and the published student view.
- A tiny "reset" affordance (×) reverts the cell back to the teacher's real name.
- Overrides live only in the in-memory arrangement being edited and in the exported/published payload — the `teachers` table and timetable data are never mutated.

This gives the admin the "fix a typo / shorten a long name for today's sheet" capability the user is asking for, with zero data-integrity risk.

### 3. Disable Manage Teachers and Manage Timetable in the sidebar

In `src/components/AdminLayout.tsx`:

- Keep both entries visible in the sidebar but render them as non-clickable (no `NavLink`, just a `div` with reduced opacity and `cursor-not-allowed`).
- Add a small `Beta · Coming soon` badge next to each label.
- Guard the routes themselves in `src/App.tsx` so direct URL access (`/admin/timetable`, `/admin/teachers`) redirects back to `/admin` — nobody can reach them for now.
- The page files stay in the repo so we can re-enable them later without re-implementing.

### 4. Fix the broken timetable parser (so it's ready when we re-enable)

The screenshot shows the parser is treating the day-of-week headers (`MON`, `TUE`, `WED`, …) as teacher names, which is why you saw "492 teachers" and "Duplicate teacher name 'WED' appears 62 times". It is reading the wrong row as the teacher list. While the tab is disabled for users, fix `src/lib/timetableImport.ts` so:

- The TEACHERWISE sheet is parsed by locating the header row that contains the period labels (I, II, III…) and treating the column to its left as the teacher name — not by scanning every non-empty row.
- The `CLASS TEACHERS AND CO-CLASS TEACHERS` sheet name match is made case- and whitespace-insensitive (the user's file likely has it; the strict match is what's flagging "Missing sheet").
- Day-of-week tokens (`MON`, `TUE`, `WED`, `THU`, `FRI`, `SAT`, `SUN`, `PD`) are filtered out of the teacher list.
- Re-test against the uploaded `Time Table wef 01.05.2026-2.xlsx` and confirm the teacher count is realistic (~60, not 492) and no false "missing sheet" error.

Even though the tab is hidden, this means when we flip it back on it actually works.

### 5. Bump version to 1.0.4

- Update `public/app-version.json` to `1.0.4`.
- Update `package.json` version field to `1.0.4`.
- The footer chip ("KVS ARRANGO · V1.0.3") reads from this, so it'll show `V1.0.4` automatically.

### Out of scope (explicitly)

- No "Arrango AI" auto-detection of timetable structure — that's a larger project; we'll revisit after the parser fix above is verified.
- No changes to Student view, Dashboard, Upload, Manage Arrangements, or Manage Admins.
- No database migrations.

### Files touched

- `src/pages/admin/ArrangoGen.tsx` — remove upgrades, add inline name-edit
- `src/lib/generator.ts` — drop lock/pin plumbing
- `src/components/AdminLayout.tsx` — disable two nav entries + Beta badges
- `src/App.tsx` — redirect guards for `/admin/timetable` and `/admin/teachers`
- `src/lib/timetableImport.ts` — parser fixes
- `public/app-version.json`, `package.json` — version bump  
  

  Lovable bro, what the useless, uh, thing that you added in the review and edit section. Why there the pin lock or the, uh, regenerate keep logged not working, uh, uh, and undo/redo as well working but very slow and as well the pin lock system, I don't get it why it is there. The, uh, upgrades that you did in review and edit one, which is not that good. Uh, we need that in, uh, review and edit, we can actually edit teacher's name. It don't harm the data, but it just, uh, we can edit if there is a name. Okay? So this is the review and edit one. Uh, uh, the upgrades that you had done in the this version, I want to that remove, uh, those, remove those things, uh, the current upgrades that you did, but additionally, do something better one which actually needs. Don't do the unless and wasteless, uh, upgrades. Okay? So you must improve the review and edit one upgrades and remove the current one 'cause it is very bad and useless things. Now, the feature to the manage teacher is currently not working as well 'cause it require the manage timetable one. So what you can do the manage the teachers one, you can disable it in the tab and say beta feature, uh, and upcoming soon like something this. And as well as the... on the tab section, you can put a benchmark of beta or something upcoming soon. Just disable that so no one can click Manage Teachers. As well as, as well as manage timetable. Bro, the data currently you have, okay, Lovable, the data currently you have the Excel one. The same data I provided to the manage timetable. I, uh, uploaded the same Excel file, but it give me so many errors and the, the file that he had made it, it is not even the accurate as what the file that I given him. So you must work very hard or you can make our own Erango AI inside that so it can detect and without any missing files or anything it can go from it. Okay? So I will send you the current ti- uh, timetable as you already have the data, but still I will give and see the screenshots. There are so many errors. I don't want that. As well as, uh, try to fix the manage timetable as well and also disable it from tab and say beta feature and as well as upcoming soon one. So these all are the, uh, pro- uh, fixes you have to do and as well as, uh, upgrade the version, uh, KVS Erango version one point zero point four. and the data i have sgared you is the same data which i uplaoded in timetable but bro this much problem? why? fix each everythgin ewrosecase to each thign and yes disable the tab as well so for cureent no one can use improve the review and edi one with more good features!