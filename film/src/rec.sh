#!/usr/bin/env bash
# rec.sh <name> <secs> '<adb actions>' : screenrecord while running actions, pull into assets/original/ui (read-only)
set -u
A=~/Library/Android/sdk/platform-tools/adb
name=$1; secs=$2; acts=$3
R=/data/local/tmp/lb_$name.mp4
$A shell screenrecord --time-limit "$secs" --bit-rate 16000000 "$R" & p=$!
sleep 1
eval "$acts"
wait $p; sleep 1
$A pull -q "$R" "assets/original/ui/$name.mp4" && $A shell rm "$R"
chmod a-w "assets/original/ui/$name.mp4"
shasum -a 256 "assets/original/ui/$name.mp4" >> reports/source_hashes.txt
ffprobe -v error -show_entries stream=width,height:format=duration -of compact "assets/original/ui/$name.mp4"
