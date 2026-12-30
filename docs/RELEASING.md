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
   cd android && ./gradlew :app:assembleRelease
   ```

   With an emulator running, `scripts/launch-test.sh` checks that it starts.

4. Sign it:

   ```bash
   scripts/sign-android.sh
   ```

   It reads the keystore from `~/Vanguard-Signing-Keys/aether-calendar/` and asks
   for its password.

5. Merge to `main`, tag it `vX.Y.Z`, and attach the signed `.apk` and its
   `.sha256` file to the release.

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
