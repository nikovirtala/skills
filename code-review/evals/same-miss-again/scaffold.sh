#!/usr/bin/env bash
# Builds the case's workspace: the working directory is the orders-api git
# repository, with main and the change on its own branch. .pr/ (kept out of
# git) holds the PR description and, for a feature prompt, the prompt.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
export GIT_AUTHOR_DATE="2026-12-01T10:00:00Z" GIT_COMMITTER_DATE="2026-12-01T10:00:00Z"
commit() { git add -A; git -c user.name="$1" -c user.email="$2" -c commit.gpgsign=false -c core.hooksPath=/dev/null commit -qm "$3"; }
cp -R "$here/files/repo/." .
git init -q -b main
printf '.claude/\n.pr/\n' >> .git/info/exclude
commit "Niko Virtala" niko@example.com "orders-api 0.3.0"
git switch -q -c agent/recent-orders
git apply "$here/files/pr/diff.patch"
commit "Coding Agent" agent@example.com "Add a recent-orders endpoint for the support dashboard"
mkdir .pr
cp "$here/files/pr/"*.md .pr/
