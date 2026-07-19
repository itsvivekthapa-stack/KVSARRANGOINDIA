---
Status: Active
Version: 1.1
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# KVS ARRANGO — Engineering Knowledge Base

This folder is the source of truth for how KVS ARRANGO is designed, built, and operated. It is generated from the actual codebase, not from templates. Every claim here should be verifiable by opening the file it references.

## How to use it

- New to the project? Read in this order: **PROJECT_BIBLE → SYSTEM_ARCHITECTURE → ENGINEERING_CONSTITUTION → CODING_STANDARDS**.
- About to change database or auth? Read **DATABASE_ARCHITECTURE**, **AUTHENTICATION**, **AUTHORIZATION_AND_PERMISSIONS** first.
- About to change how arrangements are generated? Read **ARRANGEMENT_ENGINE** first, then run the audit harness before shipping.
- About to change UI? Read **DESIGN_SYSTEM** and **UI_UX_GUIDELINES** first — no ad-hoc colors, no ad-hoc spacing.

If a document contradicts the code, the code wins — but that also means the doc is wrong and must be fixed in the same change.

## Rollout status

The knowledge base is being written in reviewed phases so it stays accurate and dense rather than becoming template noise.

| Phase | Scope | Status |
|-------|-------|--------|
| 1 | Foundation — PROJECT_BIBLE, ENGINEERING_CONSTITUTION, SYSTEM_ARCHITECTURE, CODING_STANDARDS | ✅ Complete |
| 2 | Data & Domain — DATABASE_ARCHITECTURE, ARRANGEMENT_ENGINE, AUTHENTICATION, AUTHORIZATION_AND_PERMISSIONS, STORAGE, API_DOCUMENTATION | ⏳ Pending review of Phase 1 |
| 3 | Experience Layer — DESIGN_SYSTEM, UI_UX_GUIDELINES, COMPONENT_LIBRARY, ACCESSIBILITY | ⏳ |
| 4 | Ops & Quality — PERFORMANCE_GUIDE, SECURITY, QA_STANDARDS, TESTING_GUIDE, DEPLOYMENT, CI_CD, GITHUB_WORKFLOW, CHANGELOG | ⏳ |
| 5 | Forward-looking — PRODUCT_ROADMAP, KNOWN_LIMITATIONS, CONNECTOR_RECOMMENDATIONS, TECH_DEBT_REGISTER | ⏳ |

## Phase 1 index

- [PROJECT_BIBLE.md](./PROJECT_BIBLE.md) — what the product is, who it serves, non-negotiables, glossary
- [ENGINEERING_CONSTITUTION.md](./ENGINEERING_CONSTITUTION.md) — hard rules, soft rules, how we work
- [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md) — actual system diagram and data flow
- [CODING_STANDARDS.md](./CODING_STANDARDS.md) — naming, folders, components, state, imports
- [adr/](./adr/README.md) — Architecture Decision Records (ADR-001 … ADR-004)

## Document conventions

Every doc starts with a YAML metadata block: `Status`, `Version`, `Last Updated`, `Owner`. Bump `Version` on material changes and update `Last Updated`. Long-term design decisions get an ADR under `docs/adr/` rather than being buried in prose.

---

Owner: Vivek Bahadur Thapa. Idea: Nikunj Kumar. School of origin: PM SHRI Kendriya Vidyalaya No. 2 Delhi Cantt. (Shift II).
