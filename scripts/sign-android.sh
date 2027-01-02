#!/usr/bin/env bash
# Sign the release build on this computer, replacing Expo's debug signature.
# The key and its password stay outside the repository and are never printed.
#
#   scripts/sign-android.sh [app-release.apk]
#
# KEYS      folder with the keystore (default: ~/Vanguard-Signing-Keys/aether-calendar)
# PASS_FILE file with the password; without it, you are asked to type it
#           (default: ~/.config/aether-calendar/keystore-password)
# APKSIGNER, ZIPALIGN   tools, if they are not in $ANDROID_HOME/build-tools
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p "require('./app.json').expo.version")
apk=${1:-android/app/build/outputs/apk/release/app-release.apk}
keys=${KEYS:-$HOME/Vanguard-Signing-Keys/aether-calendar}
store=$keys/aether-calendar.keystore
pass=${PASS_FILE:-$HOME/.config/aether-calendar/keystore-password}
tools=$(ls -d "${ANDROID_HOME:-/nonexistent}"/build-tools/* 2>/dev/null | sort -V | tail -1 || true)
apksigner=${APKSIGNER:-$tools/apksigner}
zipalign=${ZIPALIGN:-$tools/zipalign}

[ -f "$apk" ] || { echo "No build at $apk. See docs/RELEASING.md." >&2; exit 1; }
# Compiled code can contain the folder it was built in, and so your user name.
unzipped=$(mktemp -d "${apk%/*}/check.XXXXXX")
trap 'rm -rf "$unzipped"' EXIT
unzip -q "$apk" -d "$unzipped"
if grep -rlaF "$HOME/" "$unzipped" >&2; then
  echo "These files contain the path of your home folder. See docs/RELEASING.md." >&2
  exit 1
fi
rm -rf "$unzipped"

if [ ! -f "$store" ]; then
  if [ "${CREATE_KEY:-}" != 1 ]; then
    echo "No key at $store. Restore it from your backup." >&2
    echo "Only for the very first release: CREATE_KEY=1 $0" >&2
    exit 1
  fi
  umask 077
  mkdir -p "$keys" "$(dirname "$pass")"
  [ ! -e "$pass" ] || { echo "$pass already exists but there is no key. Check before going on." >&2; exit 1; }
  openssl rand -hex 24 > "$pass"
  keytool -genkeypair -keystore "$store" -storetype PKCS12 -alias aether -keyalg RSA -keysize 4096 -validity 20000 \
    -dname "O=Vanguard Arts SRL, CN=Aether Calendar" -storepass:file "$pass" 2>/dev/null
  chmod 600 "$store" "$pass"
  echo "Created $store."
  echo "Back it up, and move the password from $pass to your password manager."
fi
if [ -f "$pass" ]; then from=file:$pass; else from=stdin; fi
mkdir -p release
out=release/aether-calendar-$version.apk
"$zipalign" -f -P 16 4 "$apk" "$out.aligned"
"$apksigner" sign --ks "$store" --ks-key-alias aether --ks-pass "$from" --out "$out" "$out.aligned"
rm -f "$out.aligned" "$out.idsig"
"$apksigner" verify --print-certs "$out" | grep "SHA-256 digest"
(cd release && sha256sum "$(basename "$out")" > "$(basename "$out").sha256")
echo "Signed: $out"
