#!/bin/sh

# Vercel ignore-build command: exit 0 to skip, exit 1 to build.
set -eu

ref="${VERCEL_GIT_COMMIT_REF:-}"
sha="${VERCEL_GIT_COMMIT_SHA:-}"

case "$ref" in
  docs/stuwy-project-ledger)
    exit 0
    ;;
esac

# Do not spend a preview build on a commit that changes documentation only.
if [ -n "$sha" ] && git cat-file -e "$sha^" 2>/dev/null; then
  if git diff --quiet "$sha^" "$sha" -- . ':(exclude)docs/**' ':(exclude)**/*.md'; then
    exit 0
  fi
fi

exit 1
