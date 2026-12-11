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
for b in cursor-pagination order-404 recent-orders; do
  git switch -q -c "agent/$b" main
  git apply "$here/files/branches/$b.patch"
  commit "Coding Agent" agent@example.com "agent/$b"
done
mkdir .pr
cp "$here/files/pr/"*.md .pr/
