#!/usr/bin/env bash
# Cut one beat out of the phone session recording into the 24 fps PNG frames a phone slot reads.
# Usage: [SRC=session_20261211_chat.mp4] import_ui.sh <name> <start_s> <dur_s> [speed]
# Source: assets/original/ui/session_20261211.mp4 (XRecorder, 720x1584, variable frame rate, read-only).
# Crop: 36 px off each side (removes XRecorder's floating button at the right edge) and the status bar.
# speed > 1 is a time-lapse of real UI (no frames invented); fps=24 resamples the VFR source to constant 24.
set -euo pipefail
cd "$(dirname "$0")/.."
name="$1"; ss="$2"; dur="$3"; sp="${4:-1}"
out="assets/derived/ui/$name"
rm -rf "$out"; mkdir -p "$out"
ffmpeg -nostdin -v error -y -ss "$ss" -t "$dur" -i "assets/original/ui/${SRC:-session_20261211.mp4}" \
  -vf "crop=648:1404:36:68,setpts=PTS/$sp,fps=24,scale=648:-2:flags=lanczos" "$out/%04d.png"
echo "$name $(ls "$out" | wc -l | tr -d ' ') frames"
