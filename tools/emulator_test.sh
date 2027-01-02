#!/bin/bash
# Installs the APK on the running emulator, visits every screen and saves screenshots. Fails on any crash.
set -u
mkdir -p shots
adb shell wm size 1024x600
adb shell wm density 160
adb shell settings put secure immersive_mode_confirmations confirmed
adb install -r IGNIS-X.apk || exit 1
adb shell pm grant app.ignisx android.permission.ACCESS_FINE_LOCATION 2>/dev/null
adb logcat -c
shot() { adb exec-out screencap -p > "shots/$1.png"; }
adb shell am start -n app.ignisx/.MainActivity
sleep 2; shot 00-startup; sleep 5; shot 01-cockpit
for s in Music Navigate Vehicle Apps Weather Connect Style Settings About; do
  adb shell am force-stop app.ignisx
  adb shell am start -n app.ignisx/.MainActivity --es screen "$s"
  sleep 4; shot "screen-$s"
done
# GPS: switch it on through the interface, then feed fixes.
adb shell am force-stop app.ignisx
adb shell am start -n app.ignisx/.MainActivity --es screen Cockpit
sleep 3
adb shell uiautomator dump /sdcard/ui.xml && adb pull /sdcard/ui.xml .
tap() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null; adb pull /sdcard/ui.xml . >/dev/null
  xy=$(python3 - "$1" <<'PY'
import re,sys
for m in re.finditer(r'text="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', open('ui.xml').read()):
    if m.group(1).lower()==sys.argv[1].lower():
        a,b,c,d=map(int,m.groups()[1:]); print((a+c)//2,(b+d)//2); break
PY
)
  [ -n "$xy" ] && adb shell input tap $xy; sleep 2; }
tap "Turn on GPS"; tap "Continue"
for i in $(seq 1 15); do adb emu geo fix 139.76$i 35.681$i 20 8 30; sleep 1; done
shot 02-cockpit-gps
sleep 8; shot 03-cockpit-signal-lost
# Scripted taps miss on the API 22 emulator (rotated display), so this runs on newer ones.
if [ "$(adb shell getprop ro.build.version.sdk | tr -d '\r')" -ge 24 ]; then
# Launcher switch: turn it on, press Home, and check the component is enabled.
adb shell am force-stop app.ignisx
adb shell am start -n app.ignisx/.MainActivity --es screen Settings
sleep 4
tap "Use as home screen (launcher):  Off"; shot launcher-dialog
tap "Later"
adb shell dumpsys package app.ignisx | grep -A3 enabledComponents | tee shots/launcher.txt
grep -q "app.ignisx.Home" shots/launcher.txt || { echo "Launcher was not enabled"; exit 1; }
adb shell input keyevent KEYCODE_HOME; sleep 3; shot launcher-home
fi
# Lite version: same app without the notification listener.
adb install -r IGNIS-X-lite.apk || exit 1
for s in Cockpit Music Connect; do
  adb shell am force-stop app.ignisx
  adb shell am start -n app.ignisx/.MainActivity --es screen "$s"
  sleep 4; shot "lite-$s"
done
adb logcat -d > shots/logcat.txt
if grep -A20 "FATAL EXCEPTION" shots/logcat.txt; then echo "CRASH"; exit 1; fi
adb shell pidof app.ignisx || { echo "App is not running"; exit 1; }
echo "No crashes."
