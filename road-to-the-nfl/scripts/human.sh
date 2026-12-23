#!/bin/sh
# Careers for every kind of player on every difficulty, on four processes.
# Usage: scripts/human.sh [careers per cell, default 12]
N=$(( (${1:-12} + 3) / 4 ))
{ for i in 0 1 2 3; do npx vite-node scripts/humanprobe.ts -- careers $((1 + i * N)) $N & done; wait; } | node scripts/humansummary.mjs
