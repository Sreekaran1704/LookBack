#!/usr/bin/env bash
# Record the phone screen and grab stills while you (or Claude, via adb input) drive LookBack.
# Usage: capture_android.sh <name> [seconds]
#   e.g. capture_android.sh write_note 25
# Output: assets/original/ui/<name>.mp4 and <name>_still_N.png (read-only)
# Privacy: sample entries only. Turn on Do Not Disturb first (see asset-capture.md).
set -euo pipefail
name="${1:?name required}"
secs="${2:-30}"
out="assets/original/ui"
mkdir -p "$out"
adb get-state >/dev/null   # fails fast if no device
remote="/sdcard/lb_${name}.mp4"
echo "Recording ${secs}s to ${remote}. Drive the app now."
adb shell screenrecord --time-limit "$secs" --bit-rate 12000000 "$remote" &
rec=$!
# stills every 3 s while recording
i=0
while kill -0 "$rec" 2>/dev/null; do
  sleep 3
  i=$((i+1))
  adb exec-out screencap -p > "$out/${name}_still_${i}.png" || true
done
wait "$rec" || true
sleep 1
adb pull "$remote" "$out/${name}.mp4"
adb shell rm "$remote"    # removes only the temp recording this script made
chmod a-w "$out/${name}.mp4" "$out/${name}"_still_*.png 2>/dev/null || true
shasum -a 256 "$out/${name}.mp4" | tee -a reports/source_hashes.txt
ffprobe -v error -show_entries stream=width,height,r_frame_rate,duration -of compact "$out/${name}.mp4"
