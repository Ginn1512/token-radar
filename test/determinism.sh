#!/usr/bin/env bash
# Runs main.ts twice into fresh directories under different TZ/LANG and compares every byte.
set -euo pipefail
snap="${1:?usage: test/determinism.sh <snapshot.json>}"
a=$(mktemp -d); b=$(mktemp -d)
TZ=UTC LANG=C MAKEFUN_OUTPUT_DIR="$a" node main.ts --input "$snap" >/dev/null
TZ=Asia/Ho_Chi_Minh LANG=vi_VN.UTF-8 MAKEFUN_OUTPUT_DIR="$b" node main.ts --input "$snap" >/dev/null
diff -r "$a" "$b" && echo "determinism: identical ($(find "$a" -type f | wc -l) files, dossier $(wc -c <"$a/dossier.json") bytes)"
rm -rf "$a" "$b"
