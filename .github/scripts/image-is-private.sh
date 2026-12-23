#!/usr/bin/env bash
# Fails when anybody could pull one of these images. GitHub can't make a public package private again.
# Usage: image-is-private.sh <owner/name>...
set -euo pipefail

for image in "$@"; do
  token=$(curl -sS --retry 3 --max-time 20 "https://ghcr.io/token?scope=repository:$image:pull&service=ghcr.io" \
    | grep -oE '"token":"[^"]+"' | cut -d'"' -f4 || true)
  status=$(curl -sS --retry 3 --max-time 20 -o /dev/null -w '%{http_code}' \
    -H "Authorization: Bearer ${token:-none}" "https://ghcr.io/v2/$image/tags/list" || true)
  case "$status" in
    401 | 403 | 404) echo "ghcr.io/$image: a stranger gets $status" ;;
    200) echo "::error::ghcr.io/$image is public. Delete the package on GitHub and run this again: a new one starts private." && exit 1 ;;
    *) echo "::error::Could not find out whether ghcr.io/$image is private (status $status)" && exit 1 ;;
  esac
done
