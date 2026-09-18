---
Status: Active
Version: 1.0
Last Updated: 2026-07-19
Owner: KVS ARRANGO Engineering
---

# CONNECTOR & EXTERNAL SERVICE RECOMMENDATIONS

> External services we have evaluated for KVS ARRANGO's roadmap. Each entry is a judgement on fit, timing, engineering trade-offs, operational cost, and alignment with the nationwide vision. **We do not recommend anything because it is popular.** Every "adopt" recommendation carries a stated cost we are willing to pay. Every "defer" or "avoid" carries the reason.

Legend: **Adopt now** · **Adopt later** · **Evaluate at v2** · **Avoid**.

---

## 1. Sentry (error tracking) — **Adopt now**

**Why it fits.** KVS ARRANGO is a daily-critical tool for teachers. Today we learn about frontend crashes from WhatsApp messages, and edge-function failures from Supabase logs nobody polls. Sentry gives us the one signal we don't have: unhandled errors, source-mapped, with user context.

**Why now.** Before v1 public launch is the right time. Retrofitting after a nationwide rollout means missing the first weeks of real user data — the most valuable weeks.

**Engineering trade-offs.**
- Adds one SDK to the frontend (~40KB gzipped, tree-shaken). Acceptable given our bundle budget.
- Requires PII scrubbing config — teachers' names show up in stack traces. Must configure `beforeSend` to redact.
- Edge-function integration via the Deno SDK is straightforward.

**Operational cost.** Free tier (5K errors/month) covers a single school comfortably. National scale needs the paid team plan (~$26/mo start). Small compared to the debugging time it saves on day one.

**Nationwide alignment.** Strong. Multi-school rollout without error visibility is negligent.

---

## 2. Playwright Cloud / self-hosted Playwright in CI — **Adopt now (self-hosted)**

**Why it fits.** `TESTING_GUIDE.md` and `QA_STANDARDS.md` name the gap: our vitest suite covers the arrangement engine but not the deployed bundle. A 60-second Playwright smoke test in GitHub Actions catches the class of bugs unit tests never will (route errors, CSP violations after our new headers, auth-shell regressions).

**Why now.** We just added CSP headers to Firebase Hosting. That is exactly the kind of change that silently breaks the app on real devices and passes every unit test. A smoke test is the natural pair.

**Engineering trade-offs.**
- Self-hosted in Actions is free but adds ~2 minutes per deploy. Acceptable.
- Playwright Cloud (paid) is unnecessary at our scale.

**Operational cost.** Zero (self-hosted).

**Nationwide alignment.** Strong.

---

## 3. Google Analytics 4 or Plausible (product analytics) — **Adopt later, prefer Plausible**

**Why it fits.** We need to know what teachers actually do: how often the student page opens, how many arrangements are published per week per school, what device mix we serve. This drives v2 prioritization.

**Why later, not now.** Analytics on a single-school pilot is noise. Add it in the first release after multi-tenancy so we can slice by school from day one.

**Engineering trade-offs.**
- **Plausible** — lightweight (< 1KB), no cookies, no consent banner needed under Indian data norms, self-hostable. Fits KVS ARRANGO's minimalist philosophy.
- **GA4** — free but heavy, cookie-consent liability, and event schema is a rabbit hole.

**Operational cost.** Plausible cloud is ~$9/mo. Self-hosted is free but adds ops surface — not worth it at our team size.

**Nationwide alignment.** Strong once multi-tenant.

---

## 4. Cloudflare (in front of Firebase Hosting) — **Evaluate at v2**

**Why it fits.** Nationwide rollout means latency to Delhi from Guwahati, Kochi, Port Blair. Firebase Hosting's CDN is fine but Cloudflare's Indian PoP density is better, and their free WAF blocks the boring 90% of noise.

**Why not now.** Adds a DNS layer, a caching layer, and a CSP source we'd have to add to our new headers. On one school, it's negative ROI. On 1,000 schools, it's essential.

**Engineering trade-offs.** SSL termination moves; cache-purge semantics change; the `app-version.json` cache-buster must be tested through the new proxy.

**Operational cost.** Free plan covers most needs. Pro is $20/mo if we want image optimization + faster analytics.

**Nationwide alignment.** Strong at scale, negative at pilot scale.

---

## 5. Resend / Postmark (transactional email) — **Adopt later**

**Why it fits.** Today auth emails (password reset, invite) go through Supabase's built-in mailer. Fine for one school. At scale we need branded, deliverable, monitored email.

**Why later.** Supabase's mailer works for the pilot and doesn't need domain setup. Switching now buys nothing.

**Engineering trade-offs.**
- **Resend** is the modern default: clean API, React Email templates. Aligns with our stack.
- **Postmark** is the deliverability leader — better if we start hitting spam folders at scale.

**Operational cost.** Resend free tier: 3K/mo. Paid: $20/mo for 50K. Both trivial.

**Nationwide alignment.** Strong.

---

## 6. `vidstack` (video player library) — **Evaluate at v2**

**Why it fits.** `D-14` names `PremiumVideoPlayer` as bespoke and untested. `vidstack` gives us HLS support, accessibility primitives, and cross-browser scrubber correctness for free.

**Why not now.** The custom player works. Migrating means re-doing the Netflix-caliber visuals we deliberately chose. Only worth it if we add more video (multi-tutorial library, teacher training videos) — a v2 conversation.

**Engineering trade-offs.** Reduces our custom code surface materially; may lose some of the visual identity unless we invest in theming.

**Operational cost.** Free (MIT).

**Nationwide alignment.** Neutral.

---

## 7. Google OAuth (workspace SSO) — **Adopt at v2 nationwide**

**Why it fits.** KVs use Google Workspace accounts. SSO would eliminate the access-approval queue.

**Why not now.** Requires per-school OAuth configuration and a domain allowlist by school — a v2-schema concern. Also currently our Primary Administrator review is a *feature* (keeps out impersonators). SSO changes the trust model.

**Engineering trade-offs.** OAuth is well-supported by our backend; per-school domain restriction is where the design work lives.

**Operational cost.** Zero direct cost. Support-load reduction is significant at 1,000+ schools.

**Nationwide alignment.** Strong.

---

## 8. Meilisearch / Typesense (search) — **Avoid**

**Why the temptation.** Nice for teacher/arrangement search at scale.

**Why avoid.** Postgres full-text search covers our vocabulary (teacher names, class names, room codes) and is already there. Introducing a second data store is operational cost we don't need until search UX becomes a first-class product surface — and it isn't planned.

---

## 9. Redis / Upstash (cache) — **Avoid until measured**

**Why the temptation.** Arrangement generation is CPU-y; caching per-day results seems obvious.

**Why avoid.** Generation is client-side today (the engine runs in the browser) and the bottleneck at 1000 schools is *reads*, not *generates*. Postgres materialized views + Firebase Hosting's edge cache cover reads. Add Redis only if profiling in v2 says so.

---

## 10. Vercel / Netlify — **Avoid (would replace Firebase Hosting)**

**Why the temptation.** Better DX than Firebase.

**Why avoid.** See `ADR-001`. Migrating hosts is a whole-week project with real user-facing risk (SPA fallback edge cases, custom domain re-issue, cache-header behavior differences). We picked Firebase for a reason and it works. This is the definition of shiny-object risk.

---

## 11. LogRocket / FullStory (session replay) — **Avoid**

**Why avoid.** Privacy calculus is wrong for K-12. Teacher screens contain student data. The regulatory and cultural risk of session replay in a school setting outweighs the debugging value. Use Sentry with breadcrumbs instead.

---

## 12. Twilio / MSG91 (SMS notifications) — **Evaluate at v2**

**Why it fits.** In-school WhatsApp culture is real. If push notifications remain out-of-scope, SMS on daily arrangement publish would land.

**Why not now.** Per-message cost at nationwide scale is meaningful (~₹0.15 × N teachers × D days). Needs a real business case and a real budget.

**Nationwide alignment.** Depends on financial model.

---

## 13. Firebase Cloud Messaging (Web Push) — **Adopt at v2**

**Why it fits.** We're already on Firebase Hosting. FCM gives us free web push. The badge system we built is complementary — FCM would wake the browser to show the badge.

**Why not now.** Adds service-worker complexity, permission-prompt UX, and per-user token management. Right call at v2 when notifications become a first-class product surface.

**Operational cost.** Free.

---

## 14. Postgres extensions (pgvector, pgroonga) — **Not planned**

**Why not.** No AI-semantic-search feature planned. Would be premature.

---

## 15. AI providers beyond Lovable AI Gateway — **Not planned**

**Why not.** `arrango-ai-assist` and `parse-timetable-ai` run through Lovable AI Gateway. This gives us model portability without vendor lock. Adding a direct OpenAI/Anthropic key would fragment our AI surface for no benefit today.

---

## Summary table

| Service | Recommendation | Timing |
|---------|----------------|--------|
| Sentry | Adopt | Now |
| Playwright in CI | Adopt | Now |
| Plausible | Adopt | After multi-tenant |
| Cloudflare | Evaluate | v2 |
| Resend | Adopt | Later |
| vidstack | Evaluate | v2 |
| Google Workspace SSO | Adopt | v2 |
| Meilisearch | Avoid | — |
| Redis | Avoid until measured | — |
| Vercel/Netlify | Avoid | — |
| LogRocket | Avoid | — |
| Twilio/MSG91 | Evaluate | v2 |
| Firebase Cloud Messaging | Adopt | v2 |
| pgvector | Not planned | — |
| Direct AI provider keys | Not planned | — |

## Decision hygiene

- Any "Adopt now" not shipped in the next release cycle is re-evaluated here — silent slippage is a signal that the value was overstated.
- Any "Avoid" that gets requested again gets an ADR to preserve the reasoning.
- Any "Evaluate at v2" moves into the v2 architecture doc when v2 planning begins.
