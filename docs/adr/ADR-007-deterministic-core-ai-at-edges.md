---
Status: Accepted
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# ADR-007 — Deterministic arrangement core; AI only at the edges

**Date:** 2026-07  
**Deciders:** Vivek Bahadur Thapa (owner), Nikunj Kumar (product)

## Context

The arrangement engine makes decisions that affect real classrooms tomorrow morning. Rules (PGT-only for senior classes, Saturday CCA pool, Bharti Pandey ground-floor bias, weekly caps) must be testable, auditable, and reproducible. LLM outputs are none of those things. At the same time, real inputs from schools — messy timetable spreadsheets, ambiguous absence notes — are exactly the shape AI is good at.

## Decision

- The **arrangement engine core stays deterministic code** with unit tests covering every rule. Given the same inputs, it must produce the same output every time.
- **AI is used only at the edges**, in two roles:
  1. **Ingestion:** interpreting uploaded timetables, teacher lists, and free-text absence notes into structured records the deterministic core can consume.
  2. **Review / assistance:** explaining a generated arrangement, flagging anomalies, and suggesting edits for a human administrator to accept or reject.
- AI never writes to production arrangement tables directly. Every AI output is either (a) proposed structured data reviewed by a human before commit, or (b) advisory text with no write path.
- The AI provider is abstracted behind an interface so we are not locked to one vendor.

## Consequences

**Good**
- Arrangement correctness is testable and reproducible; a passing test suite means the engine behaves.
- AI failures degrade the ingestion or review experience but cannot corrupt a published arrangement.
- Provider independence protects us from pricing, availability, and policy changes at any single AI vendor.

**Bad / neutral**
- Two systems to maintain (deterministic engine + AI adapters).
- Ingestion still needs a human confirmation step for messy inputs; this is a feature, not a bug.

## Alternatives considered

- **AI-authored arrangements.** Rejected: not testable, not reproducible, unacceptable for a daily-critical workflow.
- **Single-provider AI lock-in.** Rejected: national-scale product cannot depend on one vendor's roadmap.
