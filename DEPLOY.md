# Deploying KVS Arrangement to Firebase Hosting

The backend (database, storage, auth) lives on Lovable Cloud and is reached over HTTPS,
so it keeps working from any host — Firebase, localhost, the Lovable preview, or your own server.

## One-time setup

1. **Install Firebase CLI** (only needed once on your machine):
   ```bash
   npm install -g firebase-tools
   firebase login
   ```

2. **Initialise the project** (only the first time):
   ```bash
   firebase init hosting
   ```
   - Use existing project → pick your Firebase project.
   - Public directory: **dist**
   - Configure as a single-page app: **Yes** (the included `firebase.json` already does this).
   - Do NOT overwrite `index.html`.

## Every deploy

```bash
npm install
npm run build
firebase deploy --only hosting
```

After deploy, your app is live at `https://<your-project>.web.app`.

## Google Sign-In configuration

For Google login to work on your Firebase URL (and `http://localhost:5173` for development),
add these in **Google Cloud Console → APIs & Services → Credentials → your OAuth Client**:

- **Authorized JavaScript origins**
  - `https://<your-project>.web.app`
  - `https://<your-project>.firebaseapp.com`
  - `http://localhost:5173`
  - your Lovable preview URL (optional)
- **Authorized redirect URI**
  - `https://lwvjumzmbcrtrhpuogwu.supabase.co/auth/v1/callback`

That callback URL is your backend — it never changes regardless of where the frontend is hosted.

## Local development

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. Google sign-in works here too once `localhost:5173`
is whitelisted in Google Cloud Console (above).

## Notes

- Do NOT open `dist/index.html` by double-clicking (the `file://` protocol breaks OAuth and many APIs).
  Always use `firebase serve`, `npm run dev`, or deploy to hosting.
- The `.env` values are baked into the build at `npm run build` time.
- SPA deep links (e.g. `/admin/upload`) work after deploy thanks to the rewrite in `firebase.json`.

## Password reset on Firebase Hosting

The forgot-password flow uses the built-in mailer (free, no API keys, no domain setup). For the reset link to work after deploying to Firebase, add your hosting URLs to the backend's allowlist:

1. Open **Cloud → Auth → URL Configuration**
2. **Site URL**: `https://<your-app>.web.app`
3. **Redirect URLs** (add all):
   - `https://<your-app>.web.app/**`
   - `https://<your-app>.firebaseapp.com/**`
   - `http://localhost:5173/**` (for local dev)

Save. Reset emails will then redirect users to your live site.
