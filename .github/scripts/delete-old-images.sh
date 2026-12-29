#!/usr/bin/env bash
# Deletes old images from the registry; old-image-ids.jq says which. A deleted image can't be rolled back to.
# Usage: GH_TOKEN=… delete-old-images.sh <owner> <keep> <package>...
set -euo pipefail

owner=$1 keep=$2
shift 2
for package in "$@"; do
  versions="/users/$owner/packages/container/$package/versions"
  ids=$(gh api --paginate "$versions?per_page=100" | jq -s 'add // []' \
    | jq -r --argjson keep "$keep" -f "$(dirname "$0")/old-image-ids.jq")
  for id in $ids; do gh api --method DELETE "$versions/$id" >/dev/null; done
  echo "$package: deleted $(wc -w <<< "$ids")"
done
