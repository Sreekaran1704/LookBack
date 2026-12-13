#!/usr/bin/env bash
# Drives LookBack (sample data only) while the user's own screen recorder runs. Taps are for a 1272x2800 screen.
A=~/Library/Android/sdk/platform-tools/adb
t(){ $A shell input tap "$1" "$2"; }
link(){ $A shell am start -a android.intent.action.VIEW -d "$1" com.yearbook.app >/dev/null 2>&1; }
$A shell input keyevent KEYCODE_BACK; sleep 1.5
# 1. photo memory: the page lands, the polaroid turns over and back
link "yearbook:///memory/seed-2025-12-11"; sleep 4.5
t 415 2650; sleep 3.5
t 415 2650; sleep 2.5
# 2. voice memory: play the cassette
t 809 2037; sleep 6.5
# 3. a letter to future you, typed slowly, then sealed for a year
$A shell input keyevent KEYCODE_BACK; sleep 1.5
link "yearbook:///capsule/new"; sleep 3.5
for w in Applied to 4 more jobs today. Ate maggi at 2am. Still here. Hope you are okay.; do
  $A shell input text "$w"; $A shell input keyevent KEYCODE_SPACE; sleep 0.25
done
sleep 1.5
t 1048 1586; sleep 3
t 917 2550; sleep 7
echo flow done
