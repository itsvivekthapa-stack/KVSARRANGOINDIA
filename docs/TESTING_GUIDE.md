---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# TESTING GUIDE

> How to actually write and run tests in KVS ARRANGO. Companion to [QA_STANDARDS.md](./QA_STANDARDS.md) — that one is policy, this one is mechanics. All examples work against the live setup on 2026-07-19.

## 1. Stack

- **Test runner:** `vitest ^3.2.4` with the SWC React plugin.
- **DOM:** `jsdom ^20.0.3`.
- **Component testing:** `@testing-library/react ^16` + `@testing-library/jest-dom ^6.6`.
- **Config:** `vitest.config.ts` — includes only `src/**/*.{test,spec}.{ts,tsx}`, alias `@ → src/`, setup at `src/test/setup.ts`.
- **Types:** `vitest/globals` added to `tsconfig.app.json` so `describe`/`it`/`expect` are implicit.
- **Setup file:** stubs `window.matchMedia` (jsdom omits it) — that's the only global stub, on purpose.

## 2. Running tests

```bash
npm test         # single run (CI-shaped)
npm run test:watch
```

There is currently no `npm run test:coverage` script. Add before Phase 5 if we want a coverage floor.

## 3. File layout

- Colocate tests with source: `foo.ts` → `foo.test.ts` in the same folder.
- Or a `__tests__/` subfolder if a file has many tests. Prefer colocation.
- Do **not** put tests under `src/test/` — that folder is reserved for setup + demonstration only.

## 4. What's there today

- `src/lib/generator.test.ts` — real assertions against the arrangement engine (Saturday CCA, XII A Harpreet + PGT gate). Read it as the reference for engine tests.
- `src/test/example.test.ts` — placeholder, keep as a smoke marker.
- `scripts_test-arr.ts` — an audit harness runnable via `bunx tsx scripts_test-arr.ts` or `npx tsx`, produces a full arrangement for a synthetic absence set. Not a vitest test — a diagnostic tool. Do not delete.

## 5. Writing engine tests (canonical pattern)

Engine tests are the highest-value tests in the repo. Any change to `generator.ts` or `timetable.ts` needs one.

```ts
import { describe, expect, it } from "vitest";
import { generateArrangement, type AttendanceEntry } from "./generator";
import { TEACHERS } from "./timetable";

function id(name: string) {
  const t = TEACHERS.find((x) => x.displayName === name);
  if (!t) throw new Error(`Missing test teacher: ${name}`);
  return t.id;
}

const absent = (...names: string[]): AttendanceEntry[] =>
  names.map((displayName) => ({ teacherId: id(displayName), status: "ABSENT" as const }));

describe("PGT gate", () => {
  it("never assigns a TGT to XI/XII", () => {
    const r = generateArrangement("2026-07-13", "MON", 8, absent("SOME PGT NAME"));
    for (const row of r.rows) {
      for (const cell of Object.values(row.cells)) {
        if (!cell?.substituteId) continue;
        if (/^(XI|XII)/.test(cell.classLabel)) {
          expect(teacherCategory(cell.substituteId)).toBe("PGT");
        }
      }
    }
  });
});
```

House rules for engine tests:
- Look teachers up by `displayName` via a helper — never hard-code IDs.
- Assert against invariants (PGT gate, weekly cap, no self-substitution), not exact output — the generator is allowed to pick different equally-valid substitutes across runs.
- If a change alters output on purpose, update the audit harness's expected snapshot in the same PR.

## 6. Writing component tests

Only test components with branching UI logic. Do not test shadcn primitives (they're already tested upstream).

```tsx
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PasswordInput } from "@/components/PasswordInput";

describe("PasswordInput", () => {
  it("toggles visibility on click", async () => {
    render(<PasswordInput defaultValue="hunter2" />);
    const input = screen.getByLabelText(/password/i) as HTMLInputElement;
    expect(input.type).toBe("password");
    await userEvent.click(screen.getByRole("button", { name: /show/i }));
    expect(input.type).toBe("text");
  });
});
```

`@testing-library/user-event` is not currently in `devDependencies`. Add it when we write the first component test that needs it.

## 7. Writing RPC / policy tests (Deno)

Not wired today. When we add them, follow the pattern from the `<edge-function-testing>` knowledge:

```ts
import "https://deno.land/std@0.224.0/dotenv/load.ts";

const URL = Deno.env.get("VITE_SUPABASE_URL")!;
const KEY = Deno.env.get("VITE_SUPABASE_PUBLISHABLE_KEY")!;

Deno.test("request_admin_access enforces cooldown", async () => {
  const res = await fetch(`${URL}/rest/v1/rpc/request_admin_access`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ _note: "test" }),
  });
  await res.text(); // consume body — Deno leaks otherwise
  // ...assert
});
```

Rules:
- Always `await res.text()` (Deno resource-leak trap).
- Never hardcode URLs; read from `.env`.
- Test with three tokens minimum: anon, authenticated non-admin, admin.

## 8. Playwright as the manual test surface

The assistant drives Playwright via shell for UI verification. This is not part of CI. Its rules live in the `<browser-use>` skill and the Engineering Constitution.

For humans reproducing locally: run `npm run dev`, then paste the Playwright script from the QA report into a `/tmp/verify.py` and run with `python3`.

## 9. Coverage targets (aspirational, no enforcement yet)

- `src/lib/generator.ts` + `src/lib/timetable.ts`: **80% branch coverage**. Non-negotiable eventually.
- `src/lib/**/*.ts` other utilities: 60%.
- `src/hooks/**`: 60% for hooks with logic (skip trivial wrappers).
- Components: no floor; test behaviour, not markup.

## 10. Test-flake policy

If a test flakes:
1. Do not re-run and merge.
2. Diagnose within 24 h — flakes compound.
3. If root cause is timing, fix the code (add proper awaiting) not the test (add `waitFor`).
4. Only add a `test.retry(1)` as a documented, dated last resort with a linked issue.

## 11. Roadmap (from QA_STANDARDS §9)

- **Q1 → Phase 5:** CI smoke test (Playwright, 3 pages) that blocks deploy.
- **Q2 → hygiene sprint:** first round of hook tests (`useAppBadgeWatcher`, `useArrangementsRealtime`).
- **Q3 → hygiene sprint:** first RPC contract tests for `request_admin_access`, `set_user_role`, `reject_admin_access`.

## 12. Cross-references

- Definition of done: [QA_STANDARDS.md](./QA_STANDARDS.md)
- Engine internals under test: [ARRANGEMENT_ENGINE.md](./ARRANGEMENT_ENGINE.md)
- RPC contracts to test: [API_DOCUMENTATION.md](./API_DOCUMENTATION.md)
