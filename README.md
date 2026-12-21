# MINDSTRONG

> This repository also contains **Swim Elite Pro**, a personal swimming-performance app (React), in [`swim/`](swim/README.md). Live: https://karbowskinikodem12-lgtm.github.io/Myslenie/swim/

A native iOS (Swift + SwiftUI) mental-training and relaxation app. Put in your **AirPods Pro 3**, press **START**, and a live-generated soundscape gently adapts to *sustained* changes in your real heart rate, relative to **your own** calibrated baseline.

![Adaptive engine test render](Docs/adaptive-demo.png)

*Above: an offline test render. A scripted test heart-rate curve drives the app's real adaptive engine and synthesiser. Listen to it in [`Docs/adaptive-soundscape-demo.m4a`](Docs/adaptive-soundscape-demo.m4a). The app itself never simulates heart rate.*

## 📱 Only an iPhone? Use the free web app

**Open on your iPhone in Safari: https://karbowskinikodem12-lgtm.github.io/Myslenie/**

Then tap **Share › Add to Home Screen**. It's free, needs no computer and no Apple Developer account, and works offline. Full guide: **[SETUP-WEB.md](SETUP-WEB.md)**.

The web version measures your **real pulse with the iPhone camera**: rest a fingertip over the rear camera and flash (photoplethysmography, the same optical principle as watch and earbud sensors). Apple does not let websites read AirPods or Apple Health heart rate, so the AirPods Pro 3 sensor is only usable from the native app below. Everything else works: the same adaptive engine, soundscape synthesiser, calibration, breathing guidance, progress and six screens.

[![Web app](https://github.com/karbowskinikodem12-lgtm/Myslenie/actions/workflows/pages.yml/badge.svg)](https://github.com/karbowskinikodem12-lgtm/Myslenie/actions/workflows/pages.yml)

> **Native iOS app (AirPods Pro 3 heart rate)**: GitHub's Mac servers build it automatically on every change, but installing it on an iPhone needs either
> * **a computer once** (free): install the ready-made `.ipa` with SideStore and your normal Apple ID. See **[SETUP-FREE.md](SETUP-FREE.md)**, or
> * **the $99/yr Apple Developer Program** (no computer): install through TestFlight. See **[SETUP-IPHONE-ONLY.md](SETUP-IPHONE-ONLY.md)**.
>
> [![Build & test](https://github.com/karbowskinikodem12-lgtm/Myslenie/actions/workflows/build.yml/badge.svg)](https://github.com/karbowskinikodem12-lgtm/Myslenie/actions/workflows/build.yml)

---

## What it does

| Situation (sustained, relative to *your* baseline) | What you hear |
|---|---|
| Heart rate near your baseline | Your chosen ambient bed (Ocean, Soft Rain, High Wind or Deep Space), bright and present |
| Rises above your personal range and **stays** there | Over about a minute, the ambient bed softens (low-pass filter, lower level, more reverb) and a calming layer fades in (Warm Pad, Singing Bowls or Soft Hush) |
| Stays raised for longer | A card **offers** slow breathing guidance (soft tone + "air" swell + visual circle + optional haptics). It's always optional and never repeated straight after "Not now". |
| Returns toward baseline | The original soundscape returns gradually over about 90 s |
| You're moving (AirPods head motion / iPhone motion) | Adaptation pauses. Movement raises heart rate, and that isn't tension. |
| No fresh heart-rate data | The soundscape is held steady, and the screen says so. Nothing is guessed. |

Brief spikes (a cough, a noise) are ignored. Heart rate reflects physical arousal. It doesn't reveal thoughts or emotions, and the app never claims it does.

### Screens
1. **Home**: dashboard, live status tiles (audio route, heart rate, baseline), START.
2. **Heart Rate**: live bpm with source and age, a 60-second "live check", 1H/24H/7D trends from Apple Health, Health's resting HR, and data-availability explanations.
3. **Adaptive Sound**: preview player with a manual calm-blend slider, 4 ambient modes, 3 calming layers with learned scores, breathing patterns, sensitivity.
4. **Calibration** (tab "Baseline"): 3-minute still calibration with warm-up, movement rejection, quality rating, blending with earlier calibrations, history, reset.
5. **Progress**: sessions, minutes, streak, last-7-days chart, start-vs-end heart-rate trend, recovery-time trend, session history with detail and rating.
6. **Settings**: permissions status (Health, Motion, headphones), preferences, privacy, "delete all data", requirements and disclaimers.

Plus the full-screen **live session** (visualiser, bpm, state, calm meter, breathing offer, in-session sound controls) and the **session summary** (stats and "did it help?" rating).

---

## How AirPods Pro 3 heart rate gets into the app

AirPods Pro 3 don't offer a public Bluetooth heart-rate API. On **iOS 26**, an iPhone app can run an `HKWorkoutSession` with an `HKLiveWorkoutBuilder` + `HKLiveWorkoutDataSource`. While it runs, iOS collects heart rate from supported worn sensors (AirPods Pro 3, Apple Watch, Bluetooth chest straps) and delivers it to the app. Apple says AirPods Pro 3 heart rate is available to third-party workout apps that have permission to **read heart rate and read/write workouts**.

So MINDSTRONG runs each session (and calibration) as a **Mind and Body** workout:

* `Services/HealthKitService.swift` starts and stops the workout session and receives `didCollectDataOf` heart-rate statistics. An `HKAnchoredObjectQuery` reports which device measured the samples (shown in the UI as the "source").
* Workouts are **discarded** by default. Turn on *Settings › Save sessions to Apple Health* to keep them. Calibrations are never saved.
* `Services/HeadphoneMonitor.swift` shows the current audio route (iOS reports the AirPods' *name*, not the model, so the app never claims to know it's a Pro 3). It also reads head movement via `CMHeadphoneMotionManager`.

---

## What you need

| Need | Why |
|---|---|
| **A Mac with Xcode 26 or newer** | iOS apps can only be built and signed with Xcode. |
| **iPhone running iOS 26+** (iPhone 11 or newer) | Live workout heart rate on iPhone arrived in iOS 26. The deployment target is iOS 26.0. |
| **AirPods Pro 3**, up-to-date firmware, **Heart Rate turned on** (iPhone Settings › [your AirPods] › Heart Rate), worn in both ears | The heart-rate sensor. An Apple Watch also works as a source. |
| **An Apple ID signed into Xcode** (Settings › Accounts) | Needed to sign the app for your own iPhone. A free *Personal Team* is usually enough for personal on-device testing (free builds expire after 7 days). If Xcode says the **HealthKit** capability isn't available for your team, join the **Apple Developer Program** ($99/year). You also need the paid programme to use TestFlight or the App Store. |
| A physical iPhone | The iOS Simulator has no AirPods or heart-rate sensor. The app runs there (UI and sound work) but will honestly report "no live heart rate". |

## Run it

1. Open `MindStrong.xcodeproj` in Xcode 26+.
2. Select the **MindStrong** target › **Signing & Capabilities**:
   * choose your **Team**
   * change the bundle identifier from `com.example.mindstrong` to something unique, e.g. `com.yourname.mindstrong`
   * check that the **HealthKit** capability appears (it comes from `Config/MindStrong.entitlements`)
3. Connect your iPhone, enable **Developer Mode** (Settings › Privacy & Security), select it as the run destination, and press **⌘R**.
4. On first launch, go through onboarding and tap **Connect Apple Health**. Allow **Heart Rate**, **Resting Heart Rate** and **Workouts** (read and write).
5. Put in your AirPods Pro 3, go to **Baseline**, run a 3-minute calibration, then press **START** on Home.

If no heart rate appears, check the following:
* Both AirPods are in, and Heart Rate is enabled for them.
* *Settings › Health › Data Access & Devices › MINDSTRONG* has Heart Rate (read) and Workouts (read and write) switched on. iOS never tells apps whether *read* access was granted, so the app can only tell you whether data is arriving.
* Try the **Heart Rate › Live check** button. It runs a 60-second live measurement on its own.

---

## Tests

The platform-independent core (adaptive engine, calibration statistics, preference learning, progress analytics, storage, breathing patterns, synthesiser) is plain Foundation code. It's shared by the app and a Swift package, so it can be tested anywhere:

```bash
swift test                 # 31 unit tests (macOS or Linux)
./Tools/render-demo.sh     # renders mindstrong-demo.wav + timeline CSV with a scripted test curve
```

The tests cover the following:
* No data: the engine waits and never adapts.
* Steady heart rate: no calming.
* Brief spikes: ignored.
* Sustained rise: gradual fade-in (rate-limited), a breathing offer, then restoration.
* A renewed rise during recovery: calming resumes from the current level.
* A long elevation: no rising/recovering flip-flop (a regression the audio demo caught).
* Movement: adaptation pauses.
* Stale signal: the soundscape is frozen, not guessed.
* Without calibration: a temporary baseline is learned.
* Personal thresholds: the same bpm gets different responses for different people.
* Breathing-offer cooldown, and implausible samples rejected.
* Robust calibration with glitches, warm-up and movement, plus honest "insufficient data".
* Recalibration blending, and preference learning and exploration.
* Streaks and trends, and the JSON store round trip.
* The synthesiser: every mode and texture is audible, bounded with no clipping and NaN-free, the calm, breath and volume controls work, and a closed gate is silent.

To build the app from the command line on a Mac:
```bash
xcodebuild -project MindStrong.xcodeproj -scheme MindStrong -destination 'generic/platform=iOS Simulator' build
```

---

## Architecture

```
(repository root)
├── .github/workflows/        build.yml (tests + compile on every push), testflight.yml (sign + upload)
├── ci/asc.py                 App Store Connect API helper (bundle ID, HealthKit, certificate, profile)
├── MindStrong.xcodeproj         Xcode project (folder-synchronised, Xcode 16+ format)
├── Config/                      Info.plist (usage strings, background modes), entitlements
├── MindStrong/
│   ├── App/                     MindStrongApp (entry), AppModel (state + on-device persistence)
│   ├── Core/                    Pure Swift, unit-tested:
│   │   ├── AdaptiveController   heart rate + movement → state + calm level + breathing offer
│   │   ├── Baseline             robust calibration, personal thresholds, gradual learning
│   │   ├── SoundscapeSynth      real-time DSP: 4 ambient beds, 3 calming layers, breathing guide
│   │   ├── SoundCatalog         sound modes, calming textures, breathing patterns
│   │   ├── SoundPreferences     learns preferred calming sounds; AppSettings
│   │   ├── SessionRecord        session history, recorder, progress analytics
│   │   └── LocalStore           protected JSON files in the app sandbox
│   ├── Services/                HealthKit (live workout HR, history), headphones and motion,
│   │                            AVAudioEngine, session and calibration controllers
│   ├── Design/                  Theme (navy and electric blue), components, sound visualiser
│   ├── Views/                   the six screens, onboarding, live session and summary
│   ├── Assets.xcassets          app icon, accent colour, launch colour
│   └── PrivacyInfo.xcprivacy    privacy manifest: no tracking, no collected data
├── Tests/MindStrongCoreTests/   XCTest suite for Core
├── Tools/                       offline soundscape renderer
└── Package.swift                test-only package over MindStrong/Core
```

**Audio:** `AVAudioEngine` → `AVAudioSourceNode` (`SoundscapeSynth.render`, allocation-free and lock-free on the real-time thread) → hall reverb (wetter as calm rises) → output. It uses the `.playback` session with the `audio` background mode, so the session keeps adapting with the screen locked. All sounds are synthesised: there are no audio files, so every layer can morph continuously.

**Personal calibration:** a median/MAD robust estimate. The first 30 s are ignored, and samples taken while moving are rejected. New calibrations blend with older ones. Long, still, steady sessions nudge the baseline by at most 10 %. Thresholds are your resting rate plus *k* × your own variability, where *k* depends on the sensitivity setting. There are no universal bpm cut-offs.

**Preferred sounds:** each calming layer is scored from your after-session ratings (with a Beta prior) and from how fast your heart rate returned near baseline while it played. Every layer is tried at least twice before the scores take over.

## Privacy

* No account, no servers, no analytics and no networking code.
* Baseline, history, preferences and settings are JSON files in the app sandbox with iOS Data Protection (`completeUnlessOpen`). "Delete all data" in Settings erases them, and so does deleting the app.
* HealthKit permissions stay under your control in the Health app. Nothing is written to Health unless you opt in.

## Honest status

**Verified automatically on every push** (GitHub Actions, macOS, Xcode 26.6 / iOS SDK 26.5):
* All 31 core unit tests pass.
* The full app compiles for the iOS Simulator and for iPhone with no errors or warnings.
* An installable `.ipa` is published on the Releases page.

**Verified offline:** the synthesiser was rendered and measured. Loudness stays even while brightness falls from about 3.4 kHz to about 1 kHz at full calm, with no clipping.

**Not yet verified:**
* Running on a real iPhone with AirPods Pro 3 heart rate arriving through the iOS 26 workout session. This follows Apple's documented route for third-party apps but needs real hardware to confirm.
* Whether a **free** Apple ID (SideStore) is allowed the HealthKit entitlement. If it isn't, use the Lite build (no live heart rate) or the paid TestFlight route.
* Sessions keep running with the screen locked through the `audio` background mode.

MINDSTRONG is a relaxation tool, not a medical device. It does not diagnose, treat or monitor any condition.
