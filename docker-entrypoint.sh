#!/usr/bin/env sh
set -e

# ── Validate required env vars ───────────────────────────────────────────────
if [ -z "$DATABASE_URL_UNPOOLED" ] && [ -z "$DATABASE_URL" ]; then
  echo "Error: DATABASE_URL_UNPOOLED (or DATABASE_URL) must be set"
  exit 1
fi

# ── Seed data ────────────────────────────────────────────────────────────────
# Migrations are already applied to the Neon database (supabase/migrations).
echo ""
echo "═══════════════════════════════════════════"
echo "  Running seed script..."
echo "═══════════════════════════════════════════"
tsx scripts/seed.ts

echo ""
echo "Done."
