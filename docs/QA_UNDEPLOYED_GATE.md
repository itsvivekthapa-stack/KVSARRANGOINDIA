# QA Checklist — UndeployedGate "Send appeal"

Owner: Arrango Crew · Last verified: 2026-07-23

## Goals
1. "Send appeal" always opens a prefilled email (To, Subject, Body).
2. Works in every install surface: browser tab, installed PWA (Android/Windows/macOS/ChromeOS), iOS Add-to-Home-Screen, Android TWA.
3. Gmail web compose opens as a top-level external page in the **system browser**, never in an iframe or popup.
4. A sonner toast confirms the action every time.

## Manual matrix

| Surface | Expected |
| --- | --- |
| Desktop Chrome (browser tab) | Native external link opens Gmail in a new top-level tab; toast shown |
| Desktop Chrome PWA installed | Same-window, out-of-scope handoff opens Gmail in the system browser |
| Desktop Safari | Gmail opens in a new top-level tab; toast shown |
| Android Chrome (browser) | Gmail opens in a browser tab or the Gmail app; toast shown |
| Android installed PWA | Same-window, out-of-scope handoff opens Gmail in the default browser |
| iOS Safari | Gmail opens in a new top-level tab or the Gmail app; toast shown |
| iOS Add-to-Home-Screen | Out-of-scope Gmail URL opens externally; toast shown |
| Windows PWA (Edge) | Same-window, out-of-scope handoff opens Gmail in Edge |
| macOS PWA (Chrome) | Same-window, out-of-scope handoff opens Gmail in Chrome |
| ChromeOS / school Chromebooks | Gmail opens as a top-level browser page; toast shown |
| Popup blocker enabled | Native user-initiated link remains permitted |

## Fields to verify in Gmail compose
- To: `nikunjkumar9959@gmail.com`
- Subject: `Formal Appeal — Please Restore KVS Arrango for Our School`
- Body starts with `Dear Mr. Nikunj Kumar,`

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
- Browser mode opens a native external tab; installed mode performs a top-level navigation.
- Gmail compose receives the correct `to`, `su`, and `body` params.
- Toast appears after click.
- The Gmail URL is a native `target="_blank"` link and no iframe is created.
- Browser and standalone-PWA handoffs preserve all prefilled fields.
- A newly downloaded service worker activates immediately so installed devices receive fixes without remaining on a waiting worker.
