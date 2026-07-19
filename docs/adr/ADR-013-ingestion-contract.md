---
Status: Proposed
Version: 0.1
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# ADR-013 — Ingestion contract between AI and the deterministic core

**Date:** 2026-07
**Deciders:** Vivek Bahadur Thapa (owner), Nikunj Kumar (product)
**Status:** Proposed — pending explicit approval before it becomes authoritative.

## Problem Statement

ADR-007 places AI "at the edges" — specifically at ingestion of messy real-world school inputs (timetables in odd Excel shapes, teacher lists, room lists) — while keeping the arrangement engine deterministic. It does not, however, define the boundary between the two. Gap **G4** in the Architecture Validation Report flags this as blocking: without a stated contract for what AI must output, what human confirmation looks like, and what happens on rejection, the core cannot be designed to consume it and the pilot's accuracy gate (ADR-009, Risk R3) has no measurable definition.

## Decision (proposed)

Establish an **Ingestion Contract** with four parts:

1. **Structured output shape.** AI ingestion produces a strictly typed `IngestionCandidate` document (versioned) whose shape matches the v2 aggregates from ADR-006 (School, AcademicSession, Teacher, Timetable, Room, ClassSection). The AI never writes directly into the aggregates; it produces a candidate that the core validates and materialises. Free-form text is not part of the contract.
2. **Confidence and provenance are mandatory per field.** Every extracted value carries a confidence score and a provenance pointer (source file, sheet, cell/region, or page). Fields without provenance are not admissible. This is what makes human confirmation meaningful and audits possible.
3. **Human confirmation is a first-class step, not an approval rubber-stamp.** A school administrator reviews the candidate in a diff-style UI: accept, edit, or reject per field. Only after explicit confirmation does the core materialise aggregates. No auto-publish, ever, regardless of confidence score. This is the concrete meaning of "AI at the edges."
4. **Rejection is a defined outcome, not an error.** A rejected candidate is retained (immutable, linked to the source input) for a defined retention window so pilot accuracy can be measured against actual rejections. A rejection does not silently discard the source input.

The contract is enforced at a single boundary function on the core side. AI implementations are swappable behind it (this is what "provider-independent" from ADR-007 concretely buys us).

## Alternatives Considered

- **Free-form JSON from AI, best-effort parsing in the core.** Rejected: makes provider swaps risky, makes accuracy unmeasurable, and moves ambiguity into the core — the exact thing ADR-007 forbids.
- **AI writes directly into aggregates with an "unpublished" flag.** Rejected: violates the deterministic-core boundary (the aggregates become AI-owned until flipped), and conflates "the AI thinks this" with "the school confirmed this."
- **Confidence-threshold auto-accept** (e.g. accept fields with confidence > 0.95). Rejected: creates a silent-error surface where confidently wrong extractions bypass humans. Confidence informs the reviewer; it does not replace them.
- **Per-provider ingestion contracts.** Rejected: negates provider independence.

## Trade-offs

**Good**
- Provider swaps become a boundary implementation change, not a core refactor.
- Pilot accuracy is measurable (accepted vs edited vs rejected per field, per provider).
- The core stays testable against fixture candidates without needing a real AI call.

**Bad / neutral**
- No "one-click ingestion" magic. Every school onboarding includes a real human review. This is the correct answer for a system teachers rely on daily.
- Contract versioning is now a real responsibility — changing the candidate shape is a coordinated change across AI prompts, the boundary function, and the review UI.

## Long-term Implications

- Makes the ingestion review UI a permanent, first-class surface (not throwaway onboarding tooling).
- Establishes the pattern that "AI-produced" ≠ "system state" — reusable if AI is later added to other edges (e.g. review suggestions), without eroding the deterministic core.
- Anchors the ADR-009 pilot success criteria in something measurable: accept rate, edit rate, reject rate per field, per school.

## Migration Impact

- No v1 impact. v1's `parse-timetable-ai` edge function is a v1 tool and is not bound by this contract.
- v2 ingestion cannot ship until the contract's structured shape and the review UI exist. This is a build-order constraint the pilot plan (ADR-009) already implicitly assumes.

## Why this ADR is required before schema design

The contract determines: (a) whether `IngestionCandidate` and its per-field confidence/provenance need first-class tables or live outside the aggregates, (b) how rejected candidates are retained, and (c) what the core boundary function's input type looks like — which in turn constrains the shape of the aggregates it materialises into. Designing aggregates without knowing what materialises into them risks a second migration when the contract is written.

## References

- ADR-006 (domain-first), ADR-007 (deterministic core, AI at edges), ADR-009 (pilot).
- Validation Report §3 G4, §7 R3.
