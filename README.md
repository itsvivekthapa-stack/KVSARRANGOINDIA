# SHUTDOWN PAGE FOR ARRANGO

Service shutdown and maintenance status portal for **KVS Arrango**.

## Features

- **Pristine Visual Presentation**: High-contrast, beautifully framed hero scene with optimized mobile framing and dark vignette contrast scrim for crisp readability.
- **Dedicated Mobile Hero Banner**: Clear, high-visibility status notification on mobile view with direct shortcuts to affected schools and support.
- **Search & Quick Access**: Instant link search and quick shortcuts across desktop and mobile.
- **Social Sharing & Open Graph Ready**: Custom 1200x630 OG image formatted for WhatsApp, Instagram, Telegram, Twitter, and Facebook previews.
- **Arrango Branding**: Custom trapezoid site icon (`site-icon.png`, `favicon.svg`, `favicon.ico`, `apple-touch-icon.png`) with all third-party template branding removed.
- **Affected Schools Roster**: Detailed notice roster covering PM SHRI Kendriya Vidyalaya and Maxfort schools.
- **Firebase Deployment Ready**: Built-in static prerendering and `firebase.json` configuration for Firebase Hosting.

## Deploying to Firebase

This project is configured to build and deploy to **Firebase Hosting** without any extra setup:

### 1. Build the project

```bash
npm run build
```

This runs `vite build` and executes `scripts/prerender.js` to create a static, pre-rendered `index.html` along with all assets in `.output/public/` (and mirrored to `dist/`).

### 2. Deploy with Firebase CLI

If you have the Firebase CLI installed:

```bash
firebase login
firebase init hosting # Select .output/public as public directory
firebase deploy --only hosting
```

Or simply run:

```bash
npm run deploy:firebase
```

## Development

```bash
npm run dev
```

Open `http://localhost:3000` in your browser.
