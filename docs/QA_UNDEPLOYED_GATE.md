# QA Checklist — UndeployedGate "Send appeal"

Owner: Arrango Crew · Last verified: 2026-07-23

## Goals
1. "Send appeal" always opens a prefilled email (To, Subject, Body).
2. Works in every install surface: browser tab, installed PWA (Android/Windows/macOS/ChromeOS), iOS Add-to-Home-Screen, Android TWA.
3. When mailto has no handler → Gmail web compose opens in the **system browser** (not stuck inside the PWA window).
4. A sonner toast confirms the action every time.

## Manual matrix

| Surface | Expected |
| --- | --- |
| Desktop Chrome (browser tab) | mailto tries default client → falls back to Gmail tab within 600ms; toast: "Opening…" |
| Desktop Chrome PWA installed | Skips mailto; opens Gmail in **system browser window**; toast: "Opening Gmail compose…" |
| Desktop Safari | mailto opens Mail.app; toast shown |
| Android Chrome (browser) | mailto opens picker; if dismissed → Gmail tab; toast shown |
| Android installed PWA | Skips mailto; opens Gmail in Chrome Custom Tab / browser; toast shown |
| iOS Safari | mailto opens Mail.app; toast shown |
| iOS Add-to-Home-Screen | `navigator.standalone === true` → Gmail opens in Safari; toast shown |
| Windows PWA (Edge) | Skips mailto; Gmail opens in Edge; toast shown |
| macOS PWA (Chrome) | Skips mailto; Gmail opens in Chrome; toast shown |
| ChromeOS / school Chromebooks | No mail client → Gmail fallback fires; toast shown |
| Popup blocker enabled | Anchor click fallback fires; Gmail still opens |

## Fields to verify in Gmail compose
- To: `nikunjkumar9959@gmail.com`
- Subject: `Appeal to restore KVS Arrango`
- Body starts with `Dear Nikunj Kumar,`

## Contact team button
Same behavior; Subject: `KVS Arrango — Contact`; empty body.

## Regression triggers
- Changes to `src/components/UndeployedGate.tsx`
- Sonner Toaster removal from `src/App.tsx`
- PWA display-mode config in `public/manifest.webmanifest`

## Automated coverage
`src/components/__tests__/undeployedGate.e2e.spec.ts` — Playwright script driven via
`python3 /tmp/browser/undeployed/run.py` verifies:
- Mobile (390×844), Tablet (820×1180), Desktop (1440×900) all render the button.
- Click opens Gmail compose with correct `to`, `su`, and `body` params.
- Toast appears after click.
- Standalone display-mode emulation forces Gmail-first path.
