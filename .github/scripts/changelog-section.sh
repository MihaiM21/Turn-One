#!/usr/bin/env bash
# Prints what CHANGELOG.md says about one version. Usage: changelog-section.sh <version>
set -euo pipefail

section=$(awk -v heading="## [$1]" 'index($0, heading) == 1 { on = 1; next } on && /^## \[/ { exit } on' CHANGELOG.md)
echo "${section:-See CHANGELOG.md for the details.}"
