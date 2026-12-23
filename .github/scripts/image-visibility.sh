#!/usr/bin/env bash
# Prints what a stranger can do with an image on ghcr.io: public, private or missing. Usage: image-visibility.sh <owner/name>
set -euo pipefail

token=$(curl -sS --retry 3 --max-time 20 "https://ghcr.io/token?scope=repository:$1:pull&service=ghcr.io" \
  | grep -oE '"token":"[^"]+"' | cut -d'"' -f4 || true)
status=$(curl -sS --retry 3 --max-time 20 -o /dev/null -w '%{http_code}' \
  -H "Authorization: Bearer ${token:-none}" "https://ghcr.io/v2/$1/tags/list" || true)
case "$status" in
  200) echo public ;;
  401 | 403) echo private ;;
  404) echo missing ;;
  *) echo "Could not find out who can see ghcr.io/$1 (status $status)" >&2 && exit 1 ;;
esac
