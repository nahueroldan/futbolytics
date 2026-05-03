#!/usr/bin/env bash
set -euo pipefail

# ── Resolve project root (parent of scripts/) ────────────────────────────────
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

# ── Colors ───────────────────────────────────────────────────────────────────
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

info()  { echo -e "${GREEN}[seed-docker]${NC} $*"; }
warn()  { echo -e "${YELLOW}[seed-docker]${NC} $*"; }
error() { echo -e "${RED}[seed-docker]${NC} $*" >&2; }

# ── 1. Check Docker ──────────────────────────────────────────────────────────
if ! command -v docker &>/dev/null; then
  error "Docker is not installed or not in PATH."
  error "Install Docker: https://docs.docker.com/get-docker/"
  exit 1
fi

info "Docker found: $(docker --version)"

# ── 2. Check .env.local ─────────────────────────────────────────────────────
ENV_FILE="$PROJECT_ROOT/.env.local"

if [ ! -f "$ENV_FILE" ]; then
  error ".env.local not found at project root: $ENV_FILE"
  error "Create it with SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and SUPABASE_ACCESS_TOKEN."
  exit 1
fi

# ── 3. Source env vars ───────────────────────────────────────────────────────
# shellcheck disable=SC1090
source "$ENV_FILE"

# ── 4. Validate required vars ────────────────────────────────────────────────
REQUIRED_VARS=(SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY SUPABASE_ACCESS_TOKEN DATABASE_URL)
MISSING=()

for var in "${REQUIRED_VARS[@]}"; do
  if [ -z "${!var:-}" ]; then
    MISSING+=("$var")
  fi
done

if [ ${#MISSING[@]} -gt 0 ]; then
  error "Missing required env vars in .env.local: ${MISSING[*]}"
  exit 1
fi

# ── 5. Build ─────────────────────────────────────────────────────────────────
info "Building Docker image (futbolytics-seed)..."

if ! docker build -f "$PROJECT_ROOT/Dockerfile.seed" -t futbolytics-seed "$PROJECT_ROOT"; then
  error "Docker build failed."
  exit 1
fi

info "Build complete."

# ── 6. Run ───────────────────────────────────────────────────────────────────
info "Running seed container..."

if ! docker run --rm \
  -e SUPABASE_URL="$SUPABASE_URL" \
  -e SUPABASE_SERVICE_ROLE_KEY="$SUPABASE_SERVICE_ROLE_KEY" \
  -e SUPABASE_ACCESS_TOKEN="$SUPABASE_ACCESS_TOKEN" \
  -e DATABASE_URL="$DATABASE_URL" \
  futbolytics-seed; then
  error "Container run failed."
  exit 1
fi

info "Seed completed successfully."
