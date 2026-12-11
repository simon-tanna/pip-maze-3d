#!/bin/bash
# Run `pnpm test:e2e "$@"` in the current checkout, holding a machine-wide lock so only one
# e2e suite (SwiftShader is CPU-heavy) runs at a time across all M2 agents.
# Usage (from your worktree): DEV_PORT=52NN /path/to/e2e-locked.sh [playwright args]
# The lock lives outside the repo so it never dirties a checkout.
LOCK="${E2E_LOCK:-/tmp/doom-maze-3d-e2e.lock}"
waited=0
until mkdir "$LOCK" 2>/dev/null; do
  # Break a stale lock whose owner is gone.
  owner=$(cat "$LOCK/pid" 2>/dev/null)
  if [ -n "$owner" ] && ! kill -0 "$owner" 2>/dev/null; then rm -rf "$LOCK"; continue; fi
  [ $((waited % 60)) -eq 0 ] && echo "e2e-locked: waiting for lock held by pid ${owner:-?} ($(cat "$LOCK/who" 2>/dev/null))"
  sleep 5; waited=$((waited + 5))
done
echo $$ > "$LOCK/pid"; pwd > "$LOCK/who"
trap 'rm -rf "$LOCK"' EXIT INT TERM
pnpm test:e2e "$@"
