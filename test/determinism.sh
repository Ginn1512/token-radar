#!/usr/bin/env bash
# Runs main.ts twice on the same snapshot into two fresh directories and fails unless every byte matches,
# as make.fun's two graded runs must. Usage: test/determinism.sh <snapshot.json>
set -euo pipefail
snap="${1:?usage: test/determinism.sh <snapshot.json>}"
root="$(cd "$(dirname "$0")/.." && pwd)"
a="$(mktemp -d)"; b="$(mktemp -d)"
trap 'rm -rf "$a" "$b"' EXIT
(cd "$root" && MAKEFUN_OUTPUT_DIR="$a" node main.ts --input "$snap" >/dev/null)
(cd "$root" && MAKEFUN_OUTPUT_DIR="$b" TZ=Pacific/Kiritimati LANG=C node main.ts --input "$snap" >/dev/null)
if diff -r "$a" "$b" >/dev/null; then
  echo "deterministic: $(find "$a" -type f | wc -l) files, $(du -sb "$a" | cut -f1) bytes, identical across two runs"
else
  echo "NOT deterministic:"; diff -rq "$a" "$b"; exit 1
fi
