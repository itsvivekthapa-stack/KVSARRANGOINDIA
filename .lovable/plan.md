I’ll fix this as a reliability pass, not as small cosmetic tweaks.

## What I found

1. **Scheduling is broken because the database policy was changed back to exposing all `scheduled` rows publicly**, and the app relies on client-side filtering. That means scheduled visibility/countdown/publish behavior is not reliable.
2. **Scheduled rows are never actually promoted to active automatically.** The current app only inserts `status = scheduled`; there is no reliable publish step.
3. **Sidebar logo is dark because `mix-blend-mode: multiply` is applied to the KVS logo.** On a maroon background this makes the logo look black.
4. **Search only uses basic substring + Levenshtein distance**, so names like initials, partial words, reordered names, or bad spellings do not rank well.
5. **Generator has no suspended-class model**, so teachers assigned to suspended classes are not treated as free and suspended class periods can still create coverage needs.
6. **Arrangement sheet is fixed-size and row density is not close enough to the human-made examples.** It needs more compact, uniform row sizing and better handling of long/multiple class labels.

## Implementation plan

### 1. Rebuild scheduling end-to-end

- Add a database function that publishes due scheduled arrangements safely:
  - rows with `status = scheduled` and `scheduled_publish_at <= now()` become `active`
  - previously active arrangements become `archived`
- Add a lightweight backend function endpoint the app can call before loading student/admin arrangement lists, so due schedules publish even without a paid cron feature.
- Fix the public visibility policy:
  - public/student can see only `active`, `archived`, and due scheduled rows
  - admins can see all scheduled rows
- Update `Upload` validation and timezone handling:
  - store scheduled publish time as UTC ISO
  - show local time clearly in UI
  - prevent past schedules
- Update `Student`:
  - refresh/publish due schedules before loading
  - countdown updates live
  - when countdown reaches zero, reload and show the arrangement as active
- Update `Arrangements`:
  - show scheduled badges and publish time consistently
  - run due-publish refresh before list load
  - manual “Set active” remains available

### 2. Fix sidebar and header branding

- Remove `mix-blend-mode` from the KVS logo.
- Use a clean logo container that preserves the official logo colors without a harsh white boundary.
- Keep the text exactly as:
  ```text
  PM SHRI KVS No. 2
  Delhi Cantt
  Shift II
  ```
- Tune spacing, line-height, logo size, and mobile header sizing so it does not crop or wrap badly.

### 3. Improve teacher search intelligence

- Move fuzzy search into a reusable utility.
- Add stronger matching:
  - normalized tokens
  - honorific-insensitive matching
  - initials matching
  - partial-token matching
  - subsequence matching
  - typo distance scoring
  - ranking by best token and full-name confidence
- Show useful suggestions even for badly typed names, while keeping it fast for the current teacher list.

### 4. Add suspended class / partial holiday support

- Add a “Suspended classes” section in Arrango Gen.
- Admin can select class-section chips such as `VI A`, `XI D`, `XII F`, etc.
- Generator changes:
  - if an absent teacher’s class is suspended, that class does not need coverage
  - if a present teacher is assigned to a suspended class in a period, that period counts as free
  - those freed teachers can be used as substitutes
- Display suspended-class summary near the generator and include the effect in generated results.

### 5. Make arrangement sheet match real school style better

- Compact the exported arrangement sheet with stable row heights and tighter padding.
- Use a human-table style closer to the examples:
  - uniform columns
  - compact two-line rows
  - stronger borders
  - uppercase names
  - better fitting for class labels like `XI A (PRAC)` and combined teacher names
- Improve class label normalization so timetable data like glued sections, practical/library labels, and slash-separated teacher names render more correctly.

### 6. Verification before completion

- Check scheduling by creating/simulating a near-future scheduled arrangement and confirming it becomes visible/active after due time.
- Verify student visibility does not reveal future scheduled files publicly.
- Verify admin scheduled badges/listing.
- Verify sidebar logo/title on desktop and mobile.
- Verify search with examples like `sashi`, misspellings, partial first/last names.
- Verify suspended classes change substitute availability and output.
- Verify generated table preview/export looks compact and professional.

## Files likely to change

- `src/pages/admin/Upload.tsx`
- `src/pages/admin/Arrangements.tsx`
- `src/pages/admin/ArrangoGen.tsx`
- `src/pages/Student.tsx`
- `src/components/AdminLayout.tsx`
- `src/components/SiteHeader.tsx`
- `src/components/ArrangementSheet.tsx`
- `src/index.css`
- `src/lib/generator.ts`
- `src/lib/timetable.ts`
- new utility files for scheduling/search if needed
- one migration for scheduling policy/function fixes  
   
  
Additional requirements before implementation:
  1. Please rename "Suspended Classes" to a more school-friendly term such as:
    - Suspended Classes
    - Class Holiday
    - Unavailable Classes
  Choose whichever fits best with the existing UI and school workflow.
  2. Before marking this complete, verify that all timetable data exactly matches the official timetable source files. This includes:
    - Teacher names
    - Combined teacher records (e.g. Teacher A / Teacher B)
    - Practical periods (PRAC)
    - Library periods
    - ATL periods
    - Any special timetable labels or merged class assignments
  The system should not lose, incorrectly normalize, or omit valid timetable information.
  3. Arrangement generation must be tested under realistic school conditions with approximately:
    - 5 absent teachers
    - 10 absent teachers
    - 15 absent teachers
    - 20 absent teachers
    - 25 absent teachers
  Verify that generated arrangements remain correct, balanced, readable, and professional.
  4. The exported arrangement sheet should move closer to the real school-generated examples:
    - Uniform row heights
    - Consistent column sizing
    - Compact layout
    - Clear borders
    - Proper handling of practical, library, and combined-class labels
    - Proper handling of long or combined teacher names
    - No oversized rows, clipping, overlapping text, or uneven spacing
  5. Before marking the task complete, perform a final QA review of:
    - Scheduling and automatic publishing
    - Student visibility rules
    - Logo rendering
    - Search quality
    - Holiday/Class-Off handling
    - Arrangement generation
    - Exported PDF/PNG quality
  The goal is for the system to feel reliable, professional, and ready for daily real-world school usage without requiring additional fixes after deployment.