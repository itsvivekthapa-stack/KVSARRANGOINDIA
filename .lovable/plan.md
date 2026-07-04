
# Fix Timetable Upload — Deterministic Parser + AI Fallback

## Confirmation of understanding

Two sheet shapes exist in the workbook:

- **Block sheets** (TEACHERWISE, CLASSWISE, LAB TT): repeating blocks anchored by a `PD/DAY` row. Identity row is the row directly above. The six rows directly below are MON–SAT, one per day, with period columns matching the roman numerals in the PD/DAY row.
- **Flat sheets** (CLASS TEACHERS AND CO-CLASS TEACHERS, CLASS DISTRIBUTION, SUBJECT TEACHERS): a title row, then a real header row, then one record per row.

Every cell must be normalized (`\u00A0` → space, collapse whitespace, trim) before comparing, deduping, or storing. The teachers table is built from TEACHERWISE only; the other sheets are auxiliary.

The current bug — "492 teachers, WED appears 62 times" — comes from `parseTeacherwiseBlocks` already trying to detect `PD/DAY` but failing on rows where the cell is `PD/DAY\u00A0` or where the identity row is more than one row above. The existing code is close but not robust; it needs hardening, not a rewrite of the whole importer.

## Where the OpenAI key goes

You do NOT paste it anywhere yourself. Once you approve this plan, I'll trigger a secure prompt (`add_secret` for `OPENAI_API_KEY`) and you'll paste the value into that popup. It then becomes an env var available only inside the edge function — never in `.env`, never in frontend code, never echoed back in chat.

## Layer 1 — Deterministic parser (foundation)

File: `src/lib/timetableImport.ts`

1. **Add a `normCell(v)` helper** that does `String(v).replace(/\u00A0/g, " ").replace(/\s+/g, " ").trim()` and use it for every cell read (sheet names, header detection, day tokens, period labels, schedule values, teacher names).
2. **Rewrite `parseTeacherwiseBlocks`** to:
   - Scan every row for a cell whose normalized uppercase value is `PD/DAY`, `PD / DAY`, or `PD`.
   - Walk *up* up to 5 rows to find the identity row (first row with a non-empty col-0 string that is not a day token, not `PD`, not blank).
   - Parse period columns from the same PD/DAY row (roman I–X or digits) — dynamic count, no hardcoded 8.
   - Walk *down* up to 8 rows, reading any row whose col 0 normalizes to MON/TUE/WED/THU/FRI/SAT (case-insensitive) into `schedule[day][period]`. Stop at the next PD/DAY anchor.
   - Capture trailing MON-row stats (`Allotted`, `Free`, `No. of teaching period`) into an optional `stats` field on the teacher.
3. **Designation detection**: instead of assuming "NAME (DESIGNATION)" order, detect designation by regex `\b(PGT|TGT|PRT)\s+[A-Z ]+\b` anywhere in the identity string; the remainder (minus parens) is honorific + name. Honorific = leading `MR|MRS|MS|DR|SHRI|SMT`.
4. **Add flat-table parsers** for the three remaining sheets, each returning a typed array. Find the real header row by scanning for the first row that contains the expected header tokens (e.g. `CLASS TEACHER` + `DESIGNATION`), skipping the title row above.
5. **Replace validations**: drop the "duplicate name" warning for day tokens. Add real checks — missing sheet, block with <6 day rows, unknown designation pattern, period-count mismatch between TEACHERWISE and CLASSWISE, teacher count outside 30–120.
6. **Extend `ImportResult`** with `classTeachers`, `classDistribution`, `subjectTeachers`, `labTT` arrays (alongside existing `teachers`). The UI panel in `src/pages/admin/Timetable.tsx` displays the same warnings/errors lists — only the messages change.

Teacher ID stability: `replaceTeachers` matches by name when persisting to the `teachers` table version. Arrangement_runs already reference teachers by stable DB id, so renames inside a *new* version don't break old runs — confirmed unchanged.

## Layer 2 — OpenAI fallback edge function

1. **Secret**: `OPENAI_API_KEY` added via secure prompt (server-side only).
2. **Edge function**: `supabase/functions/parse-timetable-ai/index.ts`
   - Accepts `{ sheetName: string, grid: string[][], kind: "block" | "flat", expectedSchema: "teacherwise" | "classwise" | "labtt" | "classTeachers" | "classDistribution" | "subjectTeachers" }`.
   - Model: `gpt-4o-mini` with `response_format: { type: "json_schema", json_schema: {...strict...} }` — cheapest model with reliable structured output.
   - System prompt describes block-vs-flat rules, PD/DAY anchor, NBSP normalization, MON–SAT order, dynamic period count.
   - Returns `{ data, warnings[], errors[] }` per call.
   - CORS headers via `npm:@supabase/supabase-js@2/cors`.
3. **Client integration** in `timetableImport.ts`:
   - Run deterministic parser first. If teacher count ∈ [30,120] AND every block has 6 day rows AND no fatal errors → return immediately, no API call.
   - Otherwise (or when admin clicks a new **"AI second opinion"** button on the upload review screen): batch-call the edge function once per sheet (6 calls max per workbook), merge results, and append AI warnings/errors tagged `AI:` in the existing panel.
4. **Cost guard**: hard cap of 6 calls per upload, each sheet sent as compact JSON (strip empty trailing rows/cols first). Typical workbook ≈ 30–60 KB total.

## Upload "Failed to fetch" issue

The current upload happens client-side (XLSX parses in browser, then writes rows to Supabase via the JS client) — no edge function is invoked, so CORS isn't the cause. "Failed to fetch" almost certainly came from the `teachers` table insert payload (62 rows × full schedule JSON) hitting a single-request limit. I'll switch the version-write in `src/pages/admin/Timetable.tsx` to chunked inserts (20 rows at a time) and add retry-on-network-error, which also fixes the symptom for future larger workbooks.

## Scope reminders honored

- Manage Timetable and Manage Teachers stay as separate routes (re-enable in `src/App.tsx` after Layer 1 lands and parses real files cleanly).
- Review & Edit is untouched by this work.
- Teacher renames continue to propagate via stable DB id; arrangement_runs unaffected.

## Build order

1. Layer 1 parser rewrite + flat-table parsers + better validations.
2. Chunked teacher insert + retry in Timetable upload flow.
3. Re-enable `/admin/timetable` and `/admin/teachers` routes.
4. Trigger `add_secret` for `OPENAI_API_KEY` (you paste into the popup).
5. Edge function `parse-timetable-ai` + "AI second opinion" button.
6. Test by re-uploading your real workbook; expected: ~62 teachers, zero "WED is a teacher" warnings.

Approve and I'll start with step 1.
