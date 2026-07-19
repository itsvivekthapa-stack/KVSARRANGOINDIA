---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# CODING STANDARDS

> How code in this repo is written, named, and organized. Reflects what is already in `src/`, not what a generic style guide would prescribe.

## 1. Language & runtime

- **TypeScript strict.** `tsconfig.app.json` is the source of truth.
- **React 18 function components.** No class components. No `React.FC` type annotation — declare props inline.
- **ES modules only.** `import` / `export`. No `require`.
- **Node scripts** (rare) use `.mjs` or `.ts` executed via `tsx`. See `scripts_test-arr.ts`.

## 2. Folder layout

```
src/
├── App.tsx                # single route table + provider stack
├── main.tsx               # boot: version watcher, timetable preload, root render
├── index.css              # design tokens (semantic Tailwind variables + kvs-* animations)
├── assets/                # image + poster asset pointers (.asset.json)
├── components/            # shared UI. AdminLayout, SiteHeader, PageHeader, PremiumVideoPlayer, etc.
│   ├── auth/              # AuthShell + illustrations
│   └── ui/                # shadcn primitives (Radix wrappers) — do not fork
├── hooks/                 # React hooks. use-mobile, useAppBadgeWatcher, useArrangementsRealtime, ...
├── integrations/
│   ├── lovable/           # first-party helpers
│   └── supabase/          # auto-generated client + types (DO NOT EDIT)
├── lib/                   # framework-free logic. auth, generator, timetable, activity, ...
├── pages/                 # one file per route. Admin routes nested under pages/admin/.
├── test/                  # vitest setup
└── vite-env.d.ts
```

Rules:
- **Pages own routing shape.** They compose components; they don't declare shared UI.
- **Components are dumb by default.** State that outlives them belongs in `hooks/` or `lib/`.
- **`lib/` is framework-agnostic where possible** — the generator, timetable, and activity modules should be unit-testable without React.
- **`hooks/` is for React-coupled state.** If it doesn't use a React hook, it belongs in `lib/`.

## 3. File & symbol naming

| Kind | Convention | Example |
|------|-----------|---------|
| React component file | PascalCase `.tsx` | `PremiumVideoPlayer.tsx` |
| Page component file | PascalCase `.tsx` in `pages/` | `pages/admin/Dashboard.tsx` |
| Hook file | `use-*` or `useXxx.ts` | `useAppBadgeWatcher.ts`, `use-mobile.tsx` |
| Utility / lib | camelCase `.ts` | `timetableStore.ts`, `weeklyLoad.ts` |
| Test file | `<name>.test.ts` | `generator.test.ts` |
| Component symbol | PascalCase | `AdminLayout` |
| Hook symbol | camelCase, `use` prefix | `useAuth` |
| Function symbol | camelCase | `loadActiveTimetable` |
| Constant | SCREAMING_SNAKE for module-level immutable data | `DAYS`, `TEACHERS`, `SAT_CCA_PREFERRED_POOL` |
| Type / interface | PascalCase | `Teacher`, `AuthCtx` |
| Enum-ish string union | lowercase | `"super_admin" | "admin" | "pending_admin"` |

Do **not** invent new naming schemes for new files — match the neighbors.

## 4. Imports

- **Use the `@/` alias.** `import { supabase } from "@/integrations/supabase/client"` — never relative paths across module boundaries.
- **Group order:** external → `@/` internal → relative `./` → styles. One blank line between groups.
- **No default exports** for components. Named exports only, so IDE rename works cleanly. (Exception: `pages/*` may default-export because they are referenced by route table; existing convention.)
- **Never `import type` from `@/integrations/supabase/client`** — import from `@/integrations/supabase/types` instead.

## 5. React component conventions

- **Props are declared inline** with a `Props` type at the top of the file. No `React.FC`.
  ```tsx
  type Props = { title: string; onClose: () => void };
  export const Card = ({ title, onClose }: Props) => { ... };
  ```
- **Return `null` for "render nothing"**, not `false` or empty fragment.
- **Keep components under ~200 lines.** If you're past that, split by responsibility (header / body / footer / handlers).
- **No `useEffect` for derived state.** Derive during render or use `useMemo`.
- **Data fetching goes through TanStack Query** for anything cached across routes; direct `supabase.*` calls are fine for one-shot writes.
- **`useAuth()` is the only way to read auth state.** Do not call `supabase.auth.getSession()` from components.

## 6. State management

- **Local UI state** → `useState` / `useReducer` in the component.
- **Cross-route server state** → TanStack Query, key namespaced by feature (`["arrangements", "list"]`, etc.).
- **Auth / role / profile** → `AuthProvider` context via `useAuth()`.
- **Timetable data** → module-level singleton in `timetableStore.ts` + `subscribe` callbacks. This is a deliberate exception because the generator runs synchronously and cannot `await` a query.
- **No Redux, Zustand, or Jotai.** Do not introduce one without a written reason.

## 7. Styling

- **Tailwind first.** Utility classes on the element, ordered layout → spacing → typography → color → state.
- **Semantic tokens only** (see H5 in the Engineering Constitution). Consume via Tailwind theme (`bg-background`, `text-foreground`, `text-muted-foreground`).
- **Reusable motion + effects live in `index.css`** under `.kvs-*` classes (`kvs-shimmer`, `kvs-track`, `kvs-hueDrift`, etc.). Do not inline complex keyframes in components.
- **`cn()`** from `@/lib/utils` for conditional classes. Never string-concatenate class names by hand.
- **Mobile-first breakpoints** — write the base, then override upward: `p-4 md:p-6 lg:p-8`.

## 8. Accessibility conventions

- Icon-only buttons carry `aria-label`.
- Interactive `div`/`span` are converted to `button` or given `role` + keyboard handlers — but strongly prefer the semantic element.
- Focus indicators (`focus-visible:ring-2 focus-visible:ring-ring`) are kept on all interactive components. Do not remove them.
- One `<main>` per route. Landmarks (`<header>`, `<main>`, `<footer>`) are required on public pages.

## 9. Async & error handling

- **Await, don't `.then` chain.** Exception: fire-and-forget calls that are explicitly not awaited get an eslint-suppress + comment.
- **Always show the user something on failure.** Use `toast` from `@/hooks/use-toast` or Sonner for transient errors; use inline error surfaces for form failures.
- **Never swallow errors silently.** `console.error` at minimum; `toast` for anything the user might notice.
- **RPC calls that mutate** should re-fetch the affected query key or optimistically update, then reconcile.

## 10. Database & Supabase conventions

- **Snake case in Postgres, camelCase in TS.** Map at the boundary.
- **RPC names are verbs**: `request_admin_access`, `publish_arrangement_draft`.
- **RLS policies are named as sentences**: `"Users can view their own profile"`.
- **Migrations are declarative and idempotent-safe** — prefer `CREATE ... IF NOT EXISTS` and `ALTER TABLE ADD COLUMN IF NOT EXISTS` for additive changes.
- **Never `DROP` without a written reason** referenced in the migration description.

## 11. Testing conventions

- **Vitest** is the runner. Setup in `src/test/setup.ts`.
- **Every arrangement rule ships with a test in `generator.test.ts`.** No exceptions.
- **Snapshot tests are discouraged** — they hide behavioral changes. Prefer specific assertions.
- **Test names describe behavior, not implementation:** `"never assigns TGT to XII-A"` not `"filters PGT array"`.

## 12. Comments

- **Comment the *why*, not the *what*.** The code says what.
- **Comment weird workarounds and browser quirks.** The next reader will thank you.
- **JSDoc on exported `lib/` functions** — arguments, return, and a one-line behavior note.
- **No `TODO:` without an owner name and a date.** `// TODO(vivek 2026-08): revisit multi-tenant scoping`.

## 13. Dependencies

- **Adding a dependency requires a written reason** (in PR description or commit message). Prefer standard library or existing code.
- **Removing a dependency is always encouraged.**
- **Never pin to a private fork.** Everything must be publicly installable.

## 14. Commits (when working locally)

The Lovable ↔ GitHub sync auto-generates commit messages. When you commit by hand:
- Subject line: imperative, ≤ 72 chars. "Add Bharti ground-floor preference to generator."
- Body: what changed and why, wrapped at 80 cols.
- Reference the doc, table, or component touched.

## 15. Things we deliberately do *not* do

- **No Next.js, no Remix, no SSR.** Vite SPA is the platform.
- **No CSS-in-JS.** Tailwind + `index.css` only.
- **No barrel `index.ts` re-exports** in `components/` — they break tree-shaking and slow the type-checker.
- **No implicit `any` and no `as any` shortcuts.** If you need to escape the type system, isolate it in a named helper with a comment.
- **No `console.log` in shipped code.** `console.error` for real errors is fine.
