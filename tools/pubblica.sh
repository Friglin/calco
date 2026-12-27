#!/bin/sh
# Mette online il sito: lo ricostruisce e lo carica sul ramo gh-pages, da cui GitHub Pages lo serve. Serve vendor/ (tools/fetch_ai.sh).
set -e
cd "$(dirname "$0")/.."; sh tools/build_site.sh; T=$(mktemp -d); V=$(git rev-parse --short HEAD); [ -z "$(git status --porcelain)" ] || { echo "Prima salva le modifiche con un commit."; exit 1; }
if git ls-remote --exit-code -q --heads origin gh-pages >/dev/null; then git fetch -q origin gh-pages; git worktree add -q --detach "$T/w" FETCH_HEAD; else git worktree add -q --detach "$T/w" HEAD; git -C "$T/w" checkout -q --orphan gh-pages-nuovo; fi
git -C "$T/w" rm -rqf --ignore-unmatch . ; cp -r dist/prova-tatuaggio/. "$T/w/"; rm "$T/w/_headers"; touch "$T/w/.nojekyll"
git -C "$T/w" add -A -f; if git -C "$T/w" diff --cached --quiet 2>/dev/null; then echo "Niente di nuovo."; else git -C "$T/w" commit -qm "Sito dalla versione $V${MSG:+

$MSG}"; git -C "$T/w" push -q origin HEAD:refs/heads/gh-pages; echo "Caricato $V."; fi
git worktree remove --force "$T/w"; git branch -qD gh-pages-nuovo 2>/dev/null || true; rm -rf "$T"
