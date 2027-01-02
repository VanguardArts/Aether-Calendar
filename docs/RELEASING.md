# Releasing

Release builds are signed on a trusted computer. The signing key is never
committed or uploaded to GitHub.

1. Set the version in `app.json` (`version`, and raise `android.versionCode` and
   `ios.buildNumber`) and in `package.json`, and add it to `CHANGELOG.md`.
2. Run `pnpm check` and `scripts/emulator-test.sh`, and try the app on a real
   phone with a calendar you can afford to lose.
3. Build the app. Expo signs it with a public debug key, which step 4 replaces:

   ```bash
   pnpm exec expo prebuild --platform android --clean
   cd android
   export CCC_OVERRIDE_OPTIONS="+-ffile-prefix-map=$HOME=/build"
   ./gradlew :app:assembleRelease
   ```

   The `export` keeps the path of your home folder, and so your user name, out of
   the compiled code. The signing script refuses a build that contains it.

   With an emulator running, `scripts/launch-test.sh` checks that it starts.

4. Sign it:

   ```bash
   scripts/sign-android.sh
   ```

   It reads the keystore from `~/Vanguard-Signing-Keys/aether-calendar/` and asks
   for its password.

5. Merge to `main` and create a **draft** release `vX.Y.Z` with the signed `.apk`
   and its `.sha256` file.

6. Search the files and history for private data, then publish the draft. That
   creates the tag, and the Release workflow builds the tagged code again and
   checks that the versions match. If you push a tag first, the workflow makes
   the draft for you.

The workflow keeps its own build as `unsigned-build` for comparison. Never attach
that file to a release: it has a public debug signature, and users could not
update from it.

**Back up the keystore and its password.** Android only installs an update that
is signed with the same key. If the key is lost, users have to uninstall the app
and lose their private calendar unless they made a backup.

Every official Android build carries this certificate (SHA-256):

```
1af6ed124297cf307086b6641ce6b920f4111139d21b8a037ae504dcbd9c7cf2
```

`apksigner verify --print-certs <file>.apk` shows it.

For iOS, open the generated project in Xcode, choose the company's team, and
archive. The app and its widget share the app group
`group.com.aethercalendar.app`, which must exist in the developer account.

## Before the first store release

- Google Play takes an app bundle (`./gradlew :app:bundleRelease`) signed with an
  upload key, rather than the `.apk`.
- Google Play asks why the app uses `USE_EXACT_ALARM`: it is a calendar app and
  uses it for event reminders.
- The store texts are in [STORE-LISTING.md](STORE-LISTING.md). The stores also
  need the address of a public copy of [PRIVACY.md](../PRIVACY.md).
