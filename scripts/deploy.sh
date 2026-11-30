#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Data Nexus Traffic — deploy / update on the server (Team Lead).
#
#   bash scripts/deploy.sh               (from anywhere; runs in the repo root)
#   SKIP_PULL=1 bash scripts/deploy.sh   (deploy what is on disk, e.g. a rollback:
#                                         git checkout <sha> && SKIP_PULL=1 bash scripts/deploy.sh)
#
# Works from a git checkout AND from an unpacked handoff zip (no .git: the pull is skipped).
# Steps: preflight → [git pull --ff-only] → docker compose up -d --build --remove-orphans
#        (migrate runs first; api starts only if it succeeded; on a failed `up` the api/web
#        containers are force-removed and `up` is retried once) → wait for health → smoke checks.
# Health goes through the ONE published port (edge nginx, NEXUS_PORT in .env — ADR 0004).
# Migrations are additive, so rolling back the code is safe.
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

DEFAULT_NEXUS_PORT=8080
WAIT_SECONDS=180

step() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }

# NEXUS_PORT from .env (quotes and CR removed), else the compose default.
nexus_port() {
  local line
  line="$(grep -E '^NEXUS_PORT=' .env 2>/dev/null | tail -n1 || true)"
  line="${line#*=}"; line="${line%$'\r'}"; line="${line//\"/}"; line="${line//\'/}"
  printf '%s' "${line:-$DEFAULT_NEXUS_PORT}"
}

# True when the URL answers 2xx. The body goes to the SHELL's /dev/null, never `curl -o /dev/null`:
# ci-deploy.sh sets MSYS_NO_PATHCONV=1, and on a Windows server Git's curl (a native program) then
# gets the literal path "/dev/null", cannot open it and exits 23 although the server answered 200.
probe() {
  curl -fsS --max-time 10 "$1" >/dev/null
}

# Poll a URL until it answers 2xx or the timeout passes.
wait_for() {
  local url="$1" deadline=$((SECONDS + WAIT_SECONDS))
  until probe "$url"; do
    if [ "$SECONDS" -ge "$deadline" ]; then
      echo "timed out after ${WAIT_SECONDS}s waiting for ${url}"
      return 1
    fi
    sleep 3
  done
  echo "ok  ${url}"
}

# Stateless app services: their containers hold no data (the database is external), so removing them
# is always safe. Never list postgres, migrate, pg-backup or edge here.
STATELESS_SERVICES=(api web)

# Force-removes every container of the stateless services, including the "<hash>_nexus-traffic-api-1"
# copy a failed recreate leaves behind (compose finds them by label, not by name).
# Why: 2026-11-30 on the Windows server, Docker failed to stop the old api container during the
# recreate ("Error while Stopping" → "container name … is already in use"); the deploy and the
# rollback both died on it and the api stayed down until the stuck container was removed.
remove_stateless_containers() {
  local ids
  ids="$(docker compose ps -a -q "${STATELESS_SERVICES[@]}" || true)"
  if [ -z "$ids" ]; then
    echo 'no api/web containers to remove'
    return 0
  fi
  echo "removing api/web containers: $(echo "$ids" | tr '\n' ' ')"
  # shellcheck disable=SC2086 # one id per word
  docker rm -f $ids
}

# `up`, and if it fails once, clear the stateless containers and try exactly once more.
compose_up() {
  if docker compose up -d --build --remove-orphans; then
    return 0
  fi
  step 'compose up failed — removing stuck api/web containers and retrying once'
  remove_stateless_containers
  docker compose up -d --build --remove-orphans
}

BASE_URL="http://127.0.0.1:$(nexus_port)/traffic"

step 'Preflight'
bash scripts/preflight.sh

if [ -d .git ]; then
  if [ "${SKIP_PULL:-0}" != '1' ]; then
    step 'git pull --ff-only'
    git pull --ff-only
  fi
  echo "deploying $(git rev-parse --short HEAD) — $(git log -1 --format=%s)"
else
  echo 'deploying the files on disk (no .git — handoff zip; nothing to pull)'
fi

step 'docker compose up -d --build --remove-orphans'
compose_up

step 'Migration result'
docker compose ps -a migrate
if [ "$(docker compose ps -a --format '{{.ExitCode}}' migrate | tail -n1)" != '0' ]; then
  echo 'migrate did not exit 0 — the api was NOT replaced. Logs:'
  docker compose logs --tail 50 migrate
  exit 1
fi

step "Health (through the edge on ${BASE_URL})"
wait_for "${BASE_URL}/api/health/ready"
probe "${BASE_URL}/api/docs/" && echo "ok  ${BASE_URL}/api/docs/"
wait_for "${BASE_URL}/healthz"

step 'Status'
docker compose ps

echo
echo 'Deployed. Public checks: https://nexus.libas.in/traffic/api/health and /traffic/api/docs/'
