---
Status: Accepted
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# ADR-002 — Lovable Cloud as the sole backend

**Date:** 2026-07  
**Deciders:** Vivek Bahadur Thapa (owner), Nikunj Kumar (product)

## Context

We need Postgres, auth, storage, edge functions, and an AI gateway. The team is one owner plus product; nobody wants to be on-call for database maintenance. The product will likely grow from one school to many, so RLS and multi-tenancy shape must be right from day one.

## Decision

Use **Lovable Cloud** as the single backend for the entire product — database, auth, storage, edge functions, and the AI gateway. Never bypass it with a second backend service.

## Consequences

**Good**
- One system to reason about. All secrets, RLS, and functions live in one place.
- The AI assistant that builds features also owns the schema and RLS — reduces drift between code and DB.
- AI Gateway removes the need to hold OpenAI/Gemini API keys ourselves.
- Free tier supports our current usage; scale-up path is straightforward Postgres tuning, not a re-platform.

**Bad / neutral**
- Vendor concentration risk. Mitigated by (a) Postgres underneath so migration is standard SQL, (b) all business logic living in code we own, not in vendor-specific config.
- Cannot separate staging DB from production DB today — noted in `KNOWN_LIMITATIONS.md` (Phase 5).

## Alternatives considered

- **Standalone Supabase + self-managed infra** — same primitives, but forces us to manage projects, migrations, and secrets manually. Rejected for a solo owner.
- **Firebase (Firestore + Cloud Functions)** — great for realtime, weak for the relational shape our arrangement engine needs (teacher × class × period × week). Rejected.
- **Custom Node backend on Cloud Run** — full control, full ops burden. Rejected.
