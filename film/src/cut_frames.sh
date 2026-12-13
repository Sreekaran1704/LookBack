#!/usr/bin/env bash
# Extract the frame before, at, and after every cut listed in the manifest (start_frame of each shot after the first).
# Usage: cut_frames.sh <video> [manifest.csv] [outdir]
set -euo pipefail
in="${1:?video required}"
man="${2:-reports/shot-manifest.csv}"
outdir="${3:-reports/cuts}"
fps=24
mkdir -p "$outdir"
tail -n +2 "$man" | cut -d, -f1,2 | while IFS=, read -r shot start; do
  [ "$start" = "0" ] && continue
  for off in -1 0 1; do
    f=$((start + off))
    ffmpeg -nostdin -v error -y -i "$in" -vf "select=eq(n\,$f),scale=640:-2" -frames:v 1 "$outdir/${shot}_f${f}.png"
  done
  # one strip per cut: before | at | after
  ffmpeg -nostdin -v error -y -i "$outdir/${shot}_f$((start-1)).png" -i "$outdir/${shot}_f${start}.png" -i "$outdir/${shot}_f$((start+1)).png" \
    -filter_complex hstack=3 "$outdir/${shot}_cut_strip.png"
done
ls -1 "$outdir"/*_cut_strip.png
