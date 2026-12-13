#!/usr/bin/env bash
# Reproducible build of every deliverable. Run from film/:  bash src/render.sh [final]
# final = slow preset for the shot files (draft uses veryfast).
set -euo pipefail
cd "$(dirname "$0")/.."
PY=.venv/bin/python
export DYLD_FALLBACK_LIBRARY_PATH=/opt/homebrew/lib

$PY src/cutouts.py
$PY src/opening.py;          $PY src/opening.py --clean
$PY src/scenes.py;           $PY src/scenes.py --clean
$PY src/audio.py
$PY src/srt.py

# audio: +9 dB into a true-peak limiter, then EBU R128 normalisation to -16 LUFS / -1.5 dBTP
ffmpeg -v error -y -i audio/mix_raw.wav -af "volume=11dB,alimiter=limit=0.79:attack=3:release=60:level=disabled,loudnorm=I=-16:TP=-1.5:LRA=16,volume=0dB,alimiter=limit=0.84:attack=2:release=50:level=disabled" \
  -ar 48000 -c:a pcm_s16le audio/mix.wav

join() {  # $1 = suffix ("" or "_clean"), $2 = output
  : > renders/concat$1.txt
  for s in S01 S02 S03 S04 S05 S06 S07 S08 S09; do echo "file 'shots/$s$1.mp4'" >> renders/concat$1.txt; done
  ffmpeg -v error -y -f concat -safe 0 -i renders/concat$1.txt -c copy renders/video$1.mp4
  ffmpeg -v error -y -i renders/video$1.mp4 -i audio/mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -ar 48000 \
    -shortest -movflags +faststart "$2.part.mp4"
  mv "$2.part.mp4" "$2"
}
mkdir -p renders/deliver
join ""       renders/deliver/LookBack_film_lettered.mp4   # lines designed into the picture (for muted feeds)
join "_clean" renders/deliver/LookBack_film_clean.mp4      # no lines: for a recorded VO + captions.srt

cp reports/captions.srt renders/deliver/LookBack_film_captions.srt
ffmpeg -v error -y -ss 38.5 -i renders/deliver/LookBack_film_lettered.mp4 -frames:v 1 -q:v 2 renders/deliver/thumbnail.jpg
echo done
