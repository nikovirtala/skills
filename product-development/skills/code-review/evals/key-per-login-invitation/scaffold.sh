#!/usr/bin/env bash
# Builds the case's workspace: the working directory is the repository, with
# main at the pull request's base and pr, checked out, at the reviewed commit.
# Both are fetched by full hash and no remote is kept, so no later history is
# reachable. .pr/ (kept out of git) holds the pull request's description.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo=https://github.com/nikovirtala/kiro-remote
base=753b57d3df9f7ef427b5b711915591232f5c44c7
head=d0890ef0696810b633e9cb6fe4fdb111bc5970c0
git init -q -b main
git fetch -q --no-tags "$repo" "$base" "$head"
rm .git/FETCH_HEAD
git reset -q --hard "$base"
git switch -q -c pr "$head"
printf '.claude/\n.pr/\n' >> .git/info/exclude
mkdir .pr
cp "$here/files/pr/"*.md .pr/
