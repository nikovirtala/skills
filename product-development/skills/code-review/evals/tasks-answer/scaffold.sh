#!/usr/bin/env bash
# Builds the case's workspace: the working directory is the repository, with
# main at the pull request's base and pr, checked out, at the reviewed commit.
# Both are fetched by full hash and no remote is kept, so no later history is
# reachable. .pr/ (kept out of git) holds the pull request's description.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo=https://github.com/nikovirtala/kiro-remote
base=d147ce454f7d17f1e73c554de1d45ebd40078e19
head=c7926cbb88fbd5883990dd992e4badcbf0e3c8bc
git init -q -b main
git fetch -q --no-tags "$repo" "$base" "$head"
rm .git/FETCH_HEAD
git reset -q --hard "$base"
git switch -q -c pr "$head"
printf '.claude/\n.pr/\n' >> .git/info/exclude
mkdir .pr
cp "$here/files/pr/"*.md .pr/
