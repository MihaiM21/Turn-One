#!/usr/bin/env bash
# Asks Aethera to run one image tag and waits until it serves. A failed deploy leaves the old version running.
# Usage: AETHERA_URL=… AETHERA_TOKEN=… aethera-deploy.sh <application id> <image tag>
set -euo pipefail

app=$1 tag=$2 api="${AETHERA_URL%/}/api/v1"
call() { curl -sS --fail-with-body --max-time 30 -H "Authorization: Bearer $AETHERA_TOKEN" "$@"; }

answer=$(call -X POST "$api/applications/$app/deployments" -H 'Content-Type: application/json' \
  -d "{\"imageTag\":\"$tag\",\"reason\":\"github: ${GITHUB_SHA:-$tag}\"}") || { echo "::error::Aethera refused: $answer"; exit 1; }
deployment=$(jq -r .id <<< "$answer")
echo "deployment $deployment of $tag"

for _ in $(seq 1 "${ATTEMPTS:-120}"); do
  # Asking again covers an answer that didn't come, also while Aethera itself restarts.
  status=$(call "$api/deployments/$deployment" | jq -r .status || echo unknown)
  case "$status" in
    running) echo "$tag is live" && exit 0 ;;
    failed | cancelled) echo "::error::Aethera: the deployment $status. The previous version is still running." && exit 1 ;;
  esac
  sleep "${WAIT:-5}"
done
echo "::error::Aethera: the deployment is still $status" && exit 1
