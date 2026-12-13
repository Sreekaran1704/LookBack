#!/usr/bin/env bash
# Drives the sample chat with Sam (Developer panel seed) while the user's XRecorder records.
# Coordinates for the OnePlus CPH2707 (1272x2800), found in a dry run on 2026-12-11.
set -e
A=~/Library/Android/sdk/platform-tools/adb
t() { $A shell input tap "$1" "$2"; sleep "${3:-1}"; }
$A shell input keyevent 3; sleep 1.5
$A shell am start -a android.intent.action.VIEW -d "yearbook:///person/seed-friend-sam" com.yearbook.app >/dev/null; sleep 7
# look back up the thread (the pages you gave each other, the heart), then down again
$A shell input swipe 640 900 640 2100 900; sleep 2.5
$A shell input swipe 640 900 640 2100 900; sleep 3
$A shell input swipe 640 2100 640 700 700; sleep 0.6
$A shell input swipe 640 2100 640 700 700; sleep 2.5
# Memories: the chat turns to dust and your pages together fall in; then back to the chat
t 912 2613 5.0
t 912 2613 4.0
# long press "Same spot this weekend?" -> Add to today's memory -> pick two more -> Add 3
$A shell "input motionevent DOWN 404 1882; sleep 1.0; input motionevent UP 404 1882"; sleep 1.6
t 615 1213 1.6
t 740 2140 0.9
t 740 1630 1.4
t 912 2613 4.0
# the picture of the three bubbles -> Add to today's memory -> today's page opens with it
t 927 1882 5.5
echo "flow done"
