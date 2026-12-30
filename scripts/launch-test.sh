#!/usr/bin/env bash
# Install a build on the connected emulator, start it, and fail if it crashes
# or shows nothing. Unit tests cannot see missing permissions or native errors.
#
#   scripts/launch-test.sh [app.apk]
set -euo pipefail
cd "$(dirname "$0")/.."
apk=${1:-android/app/build/outputs/apk/release/app-release.apk}
app=com.aethercalendar.app
adb install -r "$apk" >/dev/null
adb logcat -c
adb shell am start -W -n $app/.MainActivity >/dev/null
for _ in $(seq 30); do
  sleep 1
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || continue
  if adb shell cat /sdcard/ui.xml | grep -q 'text="AETHER"'; then
    echo "The app started."
    exit 0
  fi
done
echo "The app did not start:" >&2
adb logcat -d | grep -E "FATAL|AndroidRuntime: |ReactNativeJS" | head -30 >&2
exit 1
