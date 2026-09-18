---
Status: Active
Version: 1.5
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
| 2 | Data & Domain — DATABASE_ARCHITECTURE, ARRANGEMENT_ENGINE, AUTHENTICATION, AUTHORIZATION_AND_PERMISSIONS, STORAGE, API_DOCUMENTATION | ✅ Complete |
| 3 | Experience Layer — DESIGN_SYSTEM, UI_UX_GUIDELINES, COMPONENT_LIBRARY, ACCESSIBILITY | ✅ Complete |
| 4 | Ops & Quality — PERFORMANCE_GUIDE, SECURITY, QA_STANDARDS, TESTING_GUIDE, DEPLOYMENT, CI_CD, GITHUB_WORKFLOW, CHANGELOG | ✅ Complete |
| 5 | Forward-looking — PRODUCT_ROADMAP, KNOWN_LIMITATIONS, CONNECTOR_RECOMMENDATIONS, TECH_DEBT_REGISTER, ENGINEERING_REVIEW_V1 | ✅ Complete |

## Phase 1 index

- [PROJECT_BIBLE.md](./PROJECT_BIBLE.md) — what the product is, who it serves, non-negotiables, glossary
- [ENGINEERING_CONSTITUTION.md](./ENGINEERING_CONSTITUTION.md) — hard rules, soft rules, how we work
- [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md) — actual system diagram and data flow
- [CODING_STANDARDS.md](./CODING_STANDARDS.md) — naming, folders, components, state, imports
- [adr/](./adr/README.md) — Architecture Decision Records (ADR-001 … ADR-004)

## Phase 2 index

- [DATABASE_ARCHITECTURE.md](./DATABASE_ARCHITECTURE.md) — every table, column, RLS policy, grant, enum, verified against the live schema
- [ARRANGEMENT_ENGINE.md](./ARRANGEMENT_ENGINE.md) — hard rules, scoring, Saturday CCA, XI C pair, accessibility, auto-merge, lunch duty
- [AUTHENTICATION.md](./AUTHENTICATION.md) — sign-up/sign-in flows, access-status state machine, password reset
- [AUTHORIZATION_AND_PERMISSIONS.md](./AUTHORIZATION_AND_PERMISSIONS.md) — role capability matrix, RLS + RPC enforcement layers
- [STORAGE.md](./STORAGE.md) — the three buckets, policies, signed URLs, upload flows
- [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) — every RPC, both edge functions, error contracts

## Phase 3 index

- [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) — colour, typography, radius, shadow, motion, documented exceptions
- [UI_UX_GUIDELINES.md](./UI_UX_GUIDELINES.md) — page shells, mobile rules, loading/empty/error states, copy voice
- [COMPONENT_LIBRARY.md](./COMPONENT_LIBRARY.md) — every application-owned component under `src/components/**`
- [ACCESSIBILITY.md](./ACCESSIBILITY.md) — WCAG posture, keyboard contracts, contrast audit, findings A1–A7

## Phase 4 index

- [PERFORMANCE_GUIDE.md](./PERFORMANCE_GUIDE.md) — budgets, caching, cache-buster, media/player patterns, measurement plan
- [SECURITY.md](./SECURITY.md) — threat model, RLS/RPC/storage review, findings S1–S6
- [QA_STANDARDS.md](./QA_STANDARDS.md) — definition of done, QA report contract, migration checklist
- [TESTING_GUIDE.md](./TESTING_GUIDE.md) — vitest setup, engine test patterns, RPC/component test playbooks
- [DEPLOYMENT.md](./DEPLOYMENT.md) — environments, deploy sequencing, rollback, custom domain path
- [CI_CD.md](./CI_CD.md) — the GitHub Actions workflow, secrets, cache-buster mechanics
- [GITHUB_WORKFLOW.md](./GITHUB_WORKFLOW.md) — Lovable ↔ GitHub sync, branching, hygiene
- [CHANGELOG.md](./CHANGELOG.md) — human-readable release history, seeded from git + chat

## Phase 5 index

- [PRODUCT_ROADMAP.md](./PRODUCT_ROADMAP.md) — v1 near-term, v2 national platform themes, non-goals
- [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md) — what the shipped system explicitly cannot do
- [TECH_DEBT_REGISTER.md](./TECH_DEBT_REGISTER.md) — prioritized ledger (D-01 … D-17), gating v1 launch and v2 start
- [CONNECTOR_RECOMMENDATIONS.md](./CONNECTOR_RECOMMENDATIONS.md) — external services evaluated, with adopt/defer/avoid rationale
- [ENGINEERING_REVIEW_V1.md](./ENGINEERING_REVIEW_V1.md) — final review, readiness assessment, next-milestone recommendations

## Document conventions

Every doc starts with a YAML metadata block: `Status`, `Version`, `Last Updated`, `Owner`. Bump `Version` on material changes and update `Last Updated`. Long-term design decisions get an ADR under `docs/adr/` rather than being buried in prose.

---

Owner: Vivek Bahadur Thapa. Idea: Nikunj Kumar. School of origin: PM SHRI Kendriya Vidyalaya No. 2 Delhi Cantt. (Shift II).
