# ADR-017: AI Provider Adapter Contract & Fallback Policy

**Status:** Accepted
**Date:** 2026-07-20
**Deciders:** Architecture Review
**Related:** ADR-007 (Deterministic Core, AI at Edges), ADR-013 (Ingestion Contract), ADR-012 (Tenant Isolation)

---

## 1. Executive Summary

M4 introduces the first ingress point where external AI providers touch the system. ADR-013 froze the *domain contract* (`IngestionCandidate`, provenance, confidence, deterministic validation gate). ADR-017 freezes the *engineering boundary*: what an adapter must implement, how failures degrade, and how provider identity is recorded — so no provider becomes load-bearing and swapping providers is a configuration change, not a rewrite.

---

## 2. Problem Statement

Without ADR-017, M4 implementers face:

1. **Contract shape.** Per-provider surfaces would violate provider-independence (ADR-013).
2. **Fallback policy.** Silent degradation corrupts the pipeline; hard failure ties us to a vendor's uptime.
3. **Provenance & auditability.** ADR-013 requires per-candidate provenance; without a normalized envelope, provenance becomes provider-specific and non-comparable.

---

## 3. Decision

### 3.1 Adapter Contract (normalized envelope)

Every AI provider integration MUST implement a single TypeScript interface:

```ts
interface IngestionProvider {
  readonly identity: ProviderIdentity;
  parse(input: ParseRequest): Promise<ParseResult>;
}

interface ProviderIdentity {
  provider: string;         // upstream vendor, e.g. "google", "openai", "anthropic"
  gateway: string;          // routing layer, e.g. "lovable-ai-gateway"
  modelId: string;          // e.g. "gemini-2.5-flash"
  adapterVersion: string;   // semver of the adapter code, independent of model version
}

interface ParseRequest {
  correlationId: string;
  ingestionRequestId: string;   // immutable idempotency key (see §3.4)
  tenantId: string;
  artifactRef: string;          // storage pointer; never raw bytes beyond the adapter
  artifactKind: 'timetable' | 'roster' | 'leave_notice' | 'cca_roster';
  hints?: Record<string, string>; // non-authoritative
}

interface ParseResult {
  identity: ProviderIdentity;
  latencyMs: number;
  rawResponseRef: string;              // storage pointer to raw provider output (audit)
  candidates: NormalizedCandidate[];   // shape defined by ADR-013
  confidenceOverall: number;           // 0..1, informational only
  warnings: AdapterWarning[];
}
```

**Provider identity (Amendment 1)** distinguishes three independent concepts — provider, gateway, model — plus an adapter version. All four are recorded on every candidate and audit event; analytics and provider migration read the split fields directly.

### 3.2 Fallback Policy

Failure modes, in strict precedence:

| Failure | Behavior | Exposed error |
|---|---|---|
| Timeout (exceeds configured budget) | Return failure; no cross-provider retry | `INGESTION_PROVIDER_TIMEOUT` |
| Provider 5xx / network error | One retry with exponential backoff on same provider; then fail | `INGESTION_PROVIDER_UNAVAILABLE` |
| Rate limit (429) | Fail immediately; surface retry-after | `INGESTION_PROVIDER_RATE_LIMITED` |
| Malformed / unparseable output | Fail; retain `rawResponseRef` for forensics | `INGESTION_PROVIDER_MALFORMED` |
| Schema-valid but zero candidates | Success with empty candidates | `INGESTION_EMPTY` (informational) |

**No automatic cross-provider failover in M4.** A candidate's provenance always points to exactly one provider execution.

### 3.3 Provenance & Audit

Every ingestion attempt — success or failure — records `audit.record_event` with the full `ProviderIdentity`, `latencyMs`, `outcome`, `correlationId`, and `ingestionRequestId`. `rawResponseRef` is retained for the candidate's lifetime (candidates are temporary per ADR-013). No PII from raw responses is logged; only storage refs.

### 3.4 Idempotency (Amendment 3)

- Every `ParseRequest` carries an immutable `ingestionRequestId`, minted by the Ingestion service before adapter dispatch.
- The Ingestion service enforces uniqueness: repeated submission of the same `ingestionRequestId` MUST NOT create duplicate candidates. Retries return the original result.
- Adapters do not manage idempotency — they are stateless — but they MUST echo `ingestionRequestId` into audit records and raw-response metadata so retries are traceable.

### 3.5 Configuration & Startup Validation (Amendments 2 & 4)

- Provider selection, timeout budget, retry budget, and rate-limit posture are **platform configuration**, never code constants.
- Configuration is validated at Edge Function cold-start: missing or malformed provider config fails fast with a startup error, not on the first ingestion request.
- No `30s` (or any other timeout) appears as a magic number in adapter or service code.

### 3.6 Adapter Isolation (Amendment 5)

Adapters are pure translation layers. They MUST NOT:

- query or write the database
- emit audit events
- resolve authentication, authorization, or tenant configuration
- mutate candidate data after normalization

Their only responsibility is: `Input → Provider → Normalized ParseResult`. All persistence, authorization, audit, and idempotency reconciliation are owned by the Ingestion service.

### 3.7 Future Compatibility (Amendment 6)

The `IngestionProvider` interface is designed so a future orchestration layer can introduce provider chains, quorum evaluation, confidence comparison, or A/B testing **without changing the interface**. Specifically:

- `ProviderIdentity` already supports multiple concurrent adapters distinguished by any of its four fields.
- `ParseResult.identity` records exactly which execution produced which candidate, enabling quorum diffing later.
- `ingestionRequestId` provides a stable correlation key for fan-out.
- Any future orchestrator sits *above* `IngestionProvider`, consuming the same interface; adapters remain unaware.

---

## 4. Technical Reasoning

- Provider-independence is enforced by shape, not discipline.
- Fallback is explicit and observable; silent cross-provider retries would destroy provenance.
- Stateless adapters are trivially testable with recorded fixtures.
- Raw response retention is the forensic anchor when a candidate is disputed.
- Split identity fields make provider migration a reporting-first exercise.

---

## 5. Alternatives Considered

1. **Cross-provider automatic failover.** Rejected: destroys single-provider provenance and hides vendor outages.
2. **Provider SDKs used directly in Edge Functions.** Rejected: violates provider-independence.
3. **Streaming adapter contract.** Rejected for M4: complicates audit and idempotency.
4. **Confidence-based auto-accept.** Rejected: ADR-013 already ruled confidence informational.
5. **Overloaded `providerId` string.** Rejected per Amendment 1.

---

## 6. Trade-offs

Accepted: single-provider outages surface as user-visible errors; new providers require an adapter file. Rejected as unacceptable: losing per-candidate provenance for uptime, or allowing adapters to write the domain.

---

## 7. Implications

- M4 implements against a frozen interface.
- CI uses recorded fixtures; no live provider calls.
- Observability gains provider/gateway/model-level SLOs.
- Break-glass: primary Administrator may disable ingestion per tenant.

---

## 8. Migration Impact

None — greenfield.

---

## 9. Why Before M4

M4 defines the Edge Functions that call the provider. Without a frozen contract, provider choice leaks into the API layer, fallback becomes implementation-defined, and provenance recording diverges — breaking ADR-013.

---

## 10. Amendments Applied (2026-07-20)

1. Split provider identity into `provider` / `gateway` / `modelId` / `adapterVersion` (§3.1).
2. Provider configuration validated at startup, fail-fast (§3.5).
3. Immutable `ingestionRequestId` on every `ParseRequest`; idempotency owned by service (§3.4).
4. Timeout budgets are platform configuration; no hardcoded constants (§3.5).
5. Adapter isolation rules made explicit and exhaustive (§3.6).
6. Extension points for provider chains / quorum / A/B reserved without interface change (§3.7).
