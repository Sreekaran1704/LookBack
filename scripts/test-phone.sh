#!/usr/bin/env bash
# Run from the Mac with exactly one USB phone. Never uninstall or clear data.
set -euo pipefail
cd "$(dirname "$0")/.."
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
adb="$ANDROID_HOME/platform-tools/adb"
pkg=com.yearbook.app
if [[ ! -x "$adb" ]]; then adb="$(command -v adb)"; fi
device() { "$adb" -d "$@"; }
device get-state | grep -qx device || { echo "One authorized USB phone is required." >&2; exit 1; }
serial="$(device get-serialno)"
phone() { "$adb" -s "$serial" "$@"; }
phone shell getprop ro.product.model
phone shell getprop ro.product.cpu.abilist | grep -q arm64-v8a || { echo "This build requires arm64." >&2; exit 1; }
export NODE_ENV=production
if [[ -z "${JAVA_HOME:-}" && -d "/Applications/Android Studio.app/Contents/jbr/Contents/Home" ]]; then
  export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
fi
(cd android && ./gradlew assembleRelease -PlookbackRelease=true -PreactNativeArchitectures=arm64-v8a)
phone install -r android/app/build/outputs/apk/release/app-release.apk
phone shell monkey -p "$pkg" -c android.intent.category.LAUNCHER 1
report="$(mktemp -d "${TMPDIR:-/tmp}/lookback-frames.XXXXXX")"
echo "Reports go to $report. No screenshots or diary contents are collected."
measure() {
  read -r -p "Prepare $1, then press Return to start. " || exit 1
  phone shell dumpsys gfxinfo "$pkg" reset >/dev/null
  read -r -p "$2 Press Return when finished. " || exit 1
  phone shell dumpsys gfxinfo "$pkg" framestats >"$report/$1.txt"
  grep -E 'Total frames rendered|Janky frames|percentile|Number Missed Vsync' "$report/$1.txt" || echo "Frame counters unavailable."
}
measure letter "Open a returned letter and close it into the stack."
measure diary "Open a diary and return it to the shelf."
measure interrupt "Skip an opening, go back, and reopen the same item."
measure cassette "Play a voice memory, pause, rewind, then stop."
