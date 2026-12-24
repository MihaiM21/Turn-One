#!/usr/bin/env bash
# Pushes turnone-check-api and turnone-check-client to ghcr.io, only as private packages.
# A package made by a workflow gets the visibility of its repository, and a public one can't be made private again. So
# while the repository is public nothing is pushed to a package that isn't there yet: it is made by hand first.
# Usage: REPOSITORY_IS_PRIVATE=true|false push-images.sh <owner> <tag>...
set -euo pipefail
here=$(dirname "$0") owner=$1
shift

pushed=true
for name in turn-one-api turn-one-client; do
  seen=$("$here/image-visibility.sh" "$owner/$name")   # on its own line, so a check that fails stops here
  case "$seen" in
    public)
      echo "::error::ghcr.io/$owner/$name is public. Delete the package on GitHub; it can't be made private again." && exit 1 ;;
    missing)
      if [ "$REPOSITORY_IS_PRIVATE" != true ]; then
        echo "::warning::No images were pushed: ghcr.io/$owner/$name doesn't exist, and made from here it would be public."
        pushed=false
      fi ;;
  esac
done

if [ $pushed = true ]; then
  for name in api client; do
    for tag in "$@"; do
      docker tag "turnone-check-$name" "ghcr.io/$owner/turn-one-$name:$tag"
      docker push --quiet "ghcr.io/$owner/turn-one-$name:$tag"
    done
    seen=$("$here/image-visibility.sh" "$owner/turn-one-$name")
    if [ "$seen" != private ]; then
      echo "::error::ghcr.io/$owner/turn-one-$name is not private after the push. Delete the package on GitHub." && exit 1
    fi
  done
  echo "Images: \`$1\`" >> "$GITHUB_STEP_SUMMARY"
fi
echo "pushed=$pushed" >> "$GITHUB_OUTPUT"
