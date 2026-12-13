#!/usr/bin/env bash
# Probe, full decode, loudness, and a contact sheet at 0.5 s intervals.
# Usage: qc_sheet.sh <video> [outdir]
set -euo pipefail
in="${1:?video required}"
outdir="${2:-reports/qc}"
mkdir -p "$outdir"
base="$(basename "${in%.*}")"
echo "== ffprobe =="
ffprobe -v error -count_frames -show_entries stream=codec_type,codec_name,width,height,pix_fmt,r_frame_rate,nb_read_frames,duration,sample_rate,channels -show_entries format=duration -of compact "$in" | tee "$outdir/${base}_probe.txt"
echo "== full decode (errors only) =="
ffmpeg -v error -i "$in" -f null - 2>&1 | tee "$outdir/${base}_decode_errors.txt"
[ -s "$outdir/${base}_decode_errors.txt" ] && echo "DECODE ERRORS FOUND" || echo "decode clean"
echo "== loudness =="
ffmpeg -hide_banner -nostats -i "$in" -af ebur128=peak=true -f null - 2>&1 | sed -n '/Summary/,$p' | tee "$outdir/${base}_loudness.txt" || echo "no audio"
echo "== contact sheet (0.5 s, timestamped) =="
ffmpeg -v error -y -i "$in" -vf "fps=2,scale=384:-2,tile=6x8:padding=4" -fps_mode vfr "$outdir/${base}_sheet_%02d.png"
echo "== black tail / first-last frames =="
ffmpeg -v error -y -sseof -1 -i "$in" -update 1 -q:v 2 "$outdir/${base}_last.png"
ffmpeg -v error -y -i "$in" -frames:v 1 "$outdir/${base}_first.png"
ffmpeg -hide_banner -nostats -i "$in" -vf blackdetect=d=0.3:pix_th=0.05 -an -f null - 2>&1 | grep black_start || echo "no black segments >= 0.3 s"
ls -1 "$outdir" | grep "$base"
