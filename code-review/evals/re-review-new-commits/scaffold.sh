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
git switch -q -c agent/order-404
git -c user.name="Coding Agent" -c user.email=agent@example.com -c commit.gpgsign=false -c core.hooksPath=/dev/null am -q --committer-date-is-author-date "$here/files/pr/commits/0001-"*.patch
reviewed="$(git rev-parse --short HEAD)"
git -c user.name="Coding Agent" -c user.email=agent@example.com -c commit.gpgsign=false -c core.hooksPath=/dev/null am -q --committer-date-is-author-date "$here/files/pr/commits/0002-"*.patch "$here/files/pr/commits/0003-"*.patch
mkdir .pr
cp "$here/files/pr/prompt.md" "$here/files/pr/description.md" .pr/
sed "s/{{SHA}}/$reviewed/g" "$here/files/pr/review-1.template.md" > .pr/review-1.md
