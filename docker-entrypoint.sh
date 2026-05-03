#!/usr/bin/env sh
set -e

# ── Validate required env vars ───────────────────────────────────────────────
if [ -z "$SUPABASE_ACCESS_TOKEN" ]; then
  echo "Error: SUPABASE_ACCESS_TOKEN is required for supabase db push"
  exit 1
fi

if [ -z "$SUPABASE_URL" ] || [ -z "$SUPABASE_SERVICE_ROLE_KEY" ]; then
  echo "Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set"
  exit 1
fi

export SUPABASE_ACCESS_TOKEN

# ── Step 1: Apply migrations ─────────────────────────────────────────────────
echo ""
echo "═══════════════════════════════════════════"
echo "  Applying migrations..."
echo "═══════════════════════════════════════════"
supabase db push

# ── Step 2: Seed data ────────────────────────────────────────────────────────
echo ""
echo "═══════════════════════════════════════════"
echo "  Running seed script..."
echo "═══════════════════════════════════════════"
tsx scripts/seed.ts

echo ""
echo "Done."
