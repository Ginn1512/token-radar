#!/usr/bin/env bash
# Run, shoot the screenshots from that run's output, then run again so the dossier carries the new images.
set -euo pipefail
snap="${1:?usage: tools/build.sh <snapshot.json>}"
rm -rf out && mkdir out
MAKEFUN_OUTPUT_DIR=out node main.ts --input "$snap" --draft >/dev/null
rm -f screenshots/*
node tools/shoot.mjs out
rm -rf out && mkdir out
MAKEFUN_OUTPUT_DIR=out node main.ts --input "$snap"
ls -l screenshots
