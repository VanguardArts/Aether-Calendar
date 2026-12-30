#!/usr/bin/env bash
# Run the native tests on a connected Android device or emulator.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p results
(cd android && ./gradlew :aether-native:connectedDebugAndroidTest -PreactNativeArchitectures=x86_64 --no-daemon -q)
