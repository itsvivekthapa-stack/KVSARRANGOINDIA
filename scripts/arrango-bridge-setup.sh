#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Arrango Bridge — one-command backend takeover
#
# Stands up the ENTIRE KVS ARRANGO backend (database, auth, RLS, all edge
# functions) on a database project the school owns, so the app no longer
# depends on the managed builder backend.
#
# Prerequisites (done once, by a human):
#   1. A database project created at supabase.com  -> note the project ref,
#      database password, anon (publishable) key.
#   2. Supabase CLI installed and logged in:  npm i -g supabase && supabase login
#
# Usage:
#   ARRANGO_PROJECT_REF=abcdefghijklmnop \
#   ARRANGO_DB_PASSWORD='...' \
#   ARRANGO_ANON_KEY='eyJ...' \
#   bash scripts/arrango-bridge-setup.sh
#
# Optional (AI features, own provider instead of the platform gateway):
#   AI_BASE_URL, AI_API_KEY, AI_MODEL, TIMETABLE_AI_MODEL
#
# The script is idempotent: re-running it is safe.
# ---------------------------------------------------------------------------
set -euo pipefail

step() { printf '\n\033[1;34m▶ %s\033[0m\n' "$1"; }
fail() { printf '\n\033[1;31m✖ %s\033[0m\n' "$1"; exit 1; }
ok()   { printf '\033[1;32m✓ %s\033[0m\n' "$1"; }

: "${ARRANGO_PROJECT_REF:?set ARRANGO_PROJECT_REF (your project ref)}"
: "${ARRANGO_DB_PASSWORD:?set ARRANGO_DB_PASSWORD (your database password)}"
: "${ARRANGO_ANON_KEY:?set ARRANGO_ANON_KEY (your anon/publishable key)}"

command -v supabase >/dev/null || fail "Supabase CLI not found. Run: npm i -g supabase && supabase login"
command -v npm >/dev/null || fail "npm not found."

PROJECT_URL="https://${ARRANGO_PROJECT_REF}.supabase.co"

step "1/8 Linking the repo to your project (${ARRANGO_PROJECT_REF})"
SUPABASE_DB_PASSWORD="$ARRANGO_DB_PASSWORD" \
  supabase link --project-ref "$ARRANGO_PROJECT_REF"
ok "linked"

step "2/8 Enabling required Postgres extensions"
cat > /tmp/arrango-extensions.sql <<'SQL'
create extension if not exists ltree;
create extension if not exists pg_trgm;
create extension if not exists btree_gist;
create extension if not exists pgcrypto;
create extension if not exists pg_cron;
SQL
SUPABASE_DB_PASSWORD="$ARRANGO_DB_PASSWORD" \
  supabase db execute --file /tmp/arrango-extensions.sql \
  || printf '\033[1;33m! pg_cron may need enabling from the dashboard (Database → Extensions). Continuing.\033[0m\n'
ok "extensions requested"

step "3/8 Rebuilding the full schema from supabase/migrations (append-only, in order)"
SUPABASE_DB_PASSWORD="$ARRANGO_DB_PASSWORD" supabase db push
ok "schema applied"

step "4/8 Deploying all edge functions"
supabase functions deploy
ok "functions deployed"

step "5/8 Setting backend secrets (only the ones you provided)"
SECRET_ARGS=()
[[ -n "${AI_BASE_URL:-}" ]]          && SECRET_ARGS+=("AI_BASE_URL=$AI_BASE_URL")
[[ -n "${AI_API_KEY:-}" ]]           && SECRET_ARGS+=("AI_API_KEY=$AI_API_KEY")
[[ -n "${AI_MODEL:-}" ]]             && SECRET_ARGS+=("AI_MODEL=$AI_MODEL")
[[ -n "${TIMETABLE_AI_MODEL:-}" ]]   && SECRET_ARGS+=("TIMETABLE_AI_MODEL=$TIMETABLE_AI_MODEL")
if [[ ${#SECRET_ARGS[@]} -gt 0 ]]; then
  supabase secrets set "${SECRET_ARGS[@]}"
  ok "secrets set"
else
  ok "no AI secrets provided — functions keep their existing provider fallback"
fi

step "6/8 Writing the frontend build override (.env.production.local)"
cat > .env.production.local <<EOF
# Arrango Bridge — school-owned backend. Overrides builder values at build time.
VITE_SUPABASE_PROJECT_ID="${ARRANGO_PROJECT_REF}"
VITE_SUPABASE_URL="${PROJECT_URL}"
VITE_SUPABASE_PUBLISHABLE_KEY="${ARRANGO_ANON_KEY}"
EOF
ok ".env.production.local written (git-ignored; mirror the 3 values into GitHub Actions secrets)"

step "7/8 Health check against your backend"
HEALTH="$(curl -s -o /dev/null -w '%{http_code}' \
  -H "apikey: ${ARRANGO_ANON_KEY}" \
  "${PROJECT_URL}/functions/v1/healthz" || true)"
if [[ "$HEALTH" == "200" ]]; then ok "healthz 200"; else
  printf '\033[1;33m! healthz returned %s — check function logs in your dashboard.\033[0m\n' "$HEALTH"
fi

step "8/8 Type-check, tests, production build"
npx tsc -p tsconfig.app.json --noEmit
npm test -- --run
npm run build
ok "build green against the school-owned backend"

cat <<EOF

────────────────────────────────────────────────────────────
Arrango Bridge is up. Remaining human steps:

 1. Add these three GitHub Actions secrets (Settings → Secrets → Actions)
    so the kvsarrango.web.app deploy builds against YOUR backend:
      VITE_SUPABASE_PROJECT_ID      = ${ARRANGO_PROJECT_REF}
      VITE_SUPABASE_URL             = ${PROJECT_URL}
      VITE_SUPABASE_PUBLISHABLE_KEY = <your anon key>

 2. Sign in to the app once, then grant yourself the top role in the SQL editor:
      insert into public.user_roles (user_id, role)
      values ('<your-auth-user-id>', 'super_admin');

 3. Enable Email and Google sign-in under Authentication → Providers,
    and add https://kvsarrango.web.app to the allowed redirect URLs.

 4. Push to main — Actions type-checks, tests, builds, deploys to Firebase.

 5. Walk the 10-point verification list in docs/MIGRATION_CHECKLIST.md §9.
────────────────────────────────────────────────────────────
EOF
