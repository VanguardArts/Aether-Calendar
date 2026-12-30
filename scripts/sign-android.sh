#!/usr/bin/env bash
# Sign the release build on this computer. The key and its password stay
# outside the repository, and neither is ever printed.
#
#   scripts/sign-android.sh [unsigned.apk]
#
# KEYS      folder with the keystore (default: ~/.android-keys)
# APKSIGNER, ZIPALIGN   tools, if they are not in $ANDROID_HOME/build-tools
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p "require('./app.json').expo.version")
apk=${1:-android/app/build/outputs/apk/release/app-release-unsigned.apk}
keys=${KEYS:-$HOME/.android-keys}
store=$keys/aether-calendar.keystore
pass=$keys/aether-calendar.password
tools=$(ls -d "${ANDROID_HOME:-/nonexistent}"/build-tools/* 2>/dev/null | sort -V | tail -1 || true)
apksigner=${APKSIGNER:-$tools/apksigner}
zipalign=${ZIPALIGN:-$tools/zipalign}

[ -f "$apk" ] || { echo "No build at $apk. See docs/RELEASING.md." >&2; exit 1; }
if [ ! -f "$store" ]; then
  if [ "${CREATE_KEY:-}" != 1 ]; then
    echo "No key at $store. Restore it from your backup." >&2
    echo "Only for the very first release: CREATE_KEY=1 $0" >&2
    exit 1
  fi
  umask 077
  mkdir -p "$keys"
  openssl rand -hex 24 > "$pass"
  keytool -genkeypair -keystore "$store" -storetype PKCS12 -alias aether -keyalg RSA -keysize 4096 -validity 20000 \
    -dname "O=Vanguard Arts SRL, CN=Aether Calendar" -storepass:file "$pass" 2>/dev/null
  echo "Created $store. Back up that folder now."
fi
mkdir -p release
out=release/aether-calendar-$version.apk
$zipalign -f -P 16 4 "$apk" "$out.aligned"
$apksigner sign --ks "$store" --ks-key-alias aether --ks-pass "file:$pass" --out "$out" "$out.aligned"
rm -f "$out.aligned" "$out.idsig"
$apksigner verify --print-certs "$out" | grep "SHA-256 digest"
(cd release && sha256sum "$(basename "$out")" > "$(basename "$out").sha256")
echo "Signed: $out"
