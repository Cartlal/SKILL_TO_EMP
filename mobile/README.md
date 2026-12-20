# Udyog Setu: learner phone app (Flutter)

The learner side of Udyog Setu on Android (and iOS). It talks to the deployed backend at
`https://udyogsetu.nivasetu.info/api`. It is the same API the website uses, and nothing on the server changed for it.

## Screens

| Tab | What it shows | API |
| --- | --- | --- |
| Home | Readiness for the target role, skills proven against what the role needs, next step, credential | `GET /learners/me/dashboard` |
| Learn | Learning areas, topics, search, lesson videos. The player pauses at each question's time. | `/learning/categories`, `/learning/topics`, `/learning/topics/:slug/videos`, `POST /learning/topics/:slug/open`, `POST /learning/video-questions/:id/answer` |
| Jobs | Open jobs from verified employers ranked by fit, a skill-by-skill view, apply with consent, my applications, withdraw | `/jobs`, `POST /jobs/:id/apply`, `/applications/me`, `POST /applications/:id/withdraw` |
| Invites | Employer invites with what would be shared. Accept or decline. | `/invites/me`, `POST /invites/:id/respond` |
| Me | Credential with QR code, share link and verify page, learning progress, sign out | `/credentials/me`, `/credentials/:id/qr.png`, `/learning/progress/me` |

Challenges, projects, sign-up and the profile builder stay on the website. The app links to them.

## How sign-in works

The server keeps the session in an httpOnly cookie. A browser stores that cookie by itself. The app reads it
from the `POST /auth/login` reply, keeps it in the phone's secure storage (Android Keystore, iOS Keychain), and sends
it back on every request (`lib/api.dart`). A 401 clears the cookie and returns to the sign-in screen. Only the
learner role can sign in.

## Video questions

These work the same way as the web player (`lib/screens/player.dart`):
- The app checks the playback time every 0.5 s and pauses when it reaches a question's time.
- Only the first answer counts. After you answer, the right option and the explanation are shown.
- If you seek past a question (a jump of more than 6 s), it is not forced on you. It shows as "Answer" in the list.
- Only questions an admin has approved appear, because model-written ones wait in Content review.

## Run and build

```powershell
cd mobile
flutter pub get
flutter run                     # on a connected phone or emulator
flutter build apk --release     # build\app\outputs\flutter-apk\app-release.apk
```

To use a local server instead of the deployed one, pass the base URL. From the Android emulator, the PC is `10.0.2.2`:

```powershell
flutter run --dart-define=API_BASE=http://10.0.2.2:5000/api
```

Android 7.0 (API 24) or newer is needed because the YouTube player uses the system WebView.

## Before publishing to the Play Store

- The release APK is signed with the debug key, as `flutter create` sets it up. Create an upload key and set
  `signingConfigs` in `android/app/build.gradle.kts` before uploading it.
- The app id is `info.nivasetu.udyog_setu`. Change it before the first upload if you want a different one.
- The app is in English only. The API already returns Kannada and Hindi skill names (`loc()` in `lib/api.dart`).
