#!/usr/bin/env bash
# Builds the case's workspace: the working directory is the repository, with
# main at the pull request's base and pr, checked out, at the reviewed commit.
# Both are fetched by full hash and no remote is kept, so no later history is
# reachable. .pr/ (kept out of git) holds the pull request's description.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo=https://github.com/nikovirtala/kiro-remote
base=ed38bca04735e622e7cc3598375c3d651887ecb2
head=ff3549f219c54fe0d9462cf4c242e39576327eb5
git init -q -b main
git fetch -q --no-tags "$repo" "$base" "$head"
rm .git/FETCH_HEAD
git reset -q --hard "$base"
git switch -q -c pr "$head"
printf '.claude/\n.pr/\n' >> .git/info/exclude
mkdir .pr
cp "$here/files/pr/"*.md .pr/
