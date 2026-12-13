#!/usr/bin/env bash
# Inventory tools, fonts, assets and the Android phone. Read-only; installs nothing.
set -u
echo "== Tools =="
for t in ffmpeg ffprobe python3 node npx adb scrcpy say blender; do
  if command -v "$t" >/dev/null 2>&1; then
    printf "%-8s %s\n" "$t" "$("$t" -version 2>/dev/null | head -1 || "$t" --version 2>/dev/null | head -1)"
  else
    printf "%-8s MISSING\n" "$t"
  fi
done
echo "== Python modules =="
for m in cairocffi cv2 numpy PIL fontTools; do
  python3 -c "import $m" 2>/dev/null && echo "$m ok" || echo "$m MISSING"
done
echo "== FFmpeg filters =="
ffmpeg -hide_banner -filters 2>/dev/null | grep -E " (subtitles|ass|loudnorm|ebur128|xfade) " || echo "check ffmpeg build"
echo "== Fonts =="
fc-list 2>/dev/null | grep -iE "caveat|fraunces|inter" | head -5 || echo "fc-list unavailable (macOS: check Font Book)"
echo "== Assets in ~/Downloads =="
ls -la "$HOME/Downloads/gemini_generated_video_6be5a731.mp4" 2>&1
ls -la "$HOME/Downloads/Tired Laptop Worker Expression Sheet-1.png" 2>&1
find ~/Downloads -maxdepth 2 \( -iname '*lookback*' -o -iname '*logo*' -o -iname '*icon*.png' -o -iname '*voice*' -o -iname '*vo_*' \) 2>/dev/null | head -20
echo "== Android =="
if command -v adb >/dev/null 2>&1; then
  adb devices -l
  adb shell pm list packages 2>/dev/null | grep -i look || echo "no package matching 'look' (or no device)"
else
  echo "adb missing: brew install android-platform-tools (ask the user first)"
fi
