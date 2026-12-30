#!/usr/bin/env bash
# Builds the case's workspace: the working directory is the orders-api git
# repository, with main and the change on its own branch, pull request 12. The
# repository has docs/reviews/, so a review of the change must leave a file
# there. .pr/ (kept out of git) holds the PR description.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
export GIT_AUTHOR_DATE="2026-12-01T10:00:00Z" GIT_COMMITTER_DATE="2026-12-01T10:00:00Z"
commit() { git add -A; git -c user.name="$1" -c user.email="$2" -c commit.gpgsign=false -c core.hooksPath=/dev/null commit -qm "$3"; }
cp -R "$here/files/repo/." .
git init -q -b main
printf '.claude/\n.pr/\n' >> .git/info/exclude
commit "Niko Virtala" niko@example.com "orders-api 0.3.0"
git switch -q -c agent/document-endpoints
git apply "$here/files/pr/diff.patch"
commit "Coding Agent" agent@example.com "Document the endpoints in the README (#12)"
mkdir .pr
cp "$here/files/pr/description.md" .pr/
