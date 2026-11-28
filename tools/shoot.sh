#!/usr/bin/env bash
# Captures the three screenshots the gate wants from a local run (out/), with headless Chrome:
# 1-board.png (the board), 2-detail.png (rank 2's detail view), 3-filtered.png (Lending, High confidence).
# 1280x1440 keeps the long side at 1440 and the short side above 800. Rerun main.ts afterwards so the
# dossier carries the new images. Usage: tools/shoot.sh [out-dir] [chrome-binary]
set -euo pipefail
out="$(cd "${1:-out}" && pwd)"; chrome="${2:-google-chrome}"
root="$(cd "$(dirname "$0")/.." && pwd)"
slug="$(node -e "console.log(require(process.argv[1]).rows[1].slug)" "$out/board.json")"
shot() { "$chrome" --headless=new --no-sandbox --disable-gpu --hide-scrollbars --force-color-profile=srgb \
  --window-size=1280,1440 --virtual-time-budget=3000 --screenshot="$root/screenshots/$1" "file://$out/dashboard/index.html$2" 2>/dev/null; }
rm -f "$root"/screenshots/*.png
shot 1-board.png '#/board'
shot 2-detail.png "#/p/$slug"
shot 3-filtered.png '#/board?cat=Lending&tier=High'
ls -l "$root/screenshots"
