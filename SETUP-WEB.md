# MINDSTRONG on iPhone: free, no computer

The web version of MINDSTRONG runs in Safari and can be added to your Home Screen like an app.

**Link:** https://karbowskinikodem12-lgtm.github.io/Myslenie/

## Install (1 minute)

1. Open the link above in **Safari** on your iPhone (not inside another app's browser).
2. Tap the **Share** button (square with an arrow), then **Add to Home Screen**, then **Add**.
3. Open **MINDSTRONG** from the new icon. It runs full screen and works offline after the first visit.
4. The first time you start a measurement, allow **Camera**. If you turn on Motion awareness, also allow **Motion & Orientation**.

## How your pulse is measured

There's no AirPods heart rate on the web. Apple only gives that to native apps. Instead:

* Rest the pad of one fingertip **lightly** over the **main rear camera and the flash** next to it.
* The flash shines through your fingertip. With every heartbeat a little more blood flows in and absorbs a little more light. The camera sees that tiny rhythm (**photoplethysmography**, the same principle as Apple Watch and AirPods sensors).
* MINDSTRONG shows a number **only when the signal is clean**. Two independent methods must agree: the dominant rhythm in the last 10 seconds, and the timing between individual beats. The beats must also look alike and arrive regularly. Otherwise you see "—" and a hint, never a guess.
* Tested on thousands of seconds of pulse-free recordings without a single false reading (see `web-tests/`).

**Tips:** rest your hand and phone on something (lying down with the phone on your chest works well), keep still, don't press hard, and warm cold hands first. The flash gets warm after a few minutes. Lift your finger whenever you like. The sound just holds steady until you put it back.

## A session

1. **Calibrate** first (tab *Calibrate*, 3 minutes, sitting or lying still). This learns *your* resting pulse and natural variation. Without it, each session learns a temporary baseline in its first 90 seconds.
2. On **Home**, choose *With pulse (camera)* and tap **Start session**. Headphones (your AirPods) give the best sound.
3. While your pulse stays near your baseline, you hear the ambient sound. If it **stays** above your personal range, calmer layers fade in gradually. If it stays up for a while, gentle **breathing guidance** is offered (always optional). As you settle, the original sound slowly returns.
4. Moving the phone pauses adaptation, because movement raises heart rate for physical reasons.

## Limits (honestly)

| | Web app (this) | Native iOS app |
|---|---|---|
| Cost / computer needed | Free, iPhone only | Computer once (SideStore) or $99/yr (TestFlight) |
| Heart-rate source | iPhone camera + flash (fingertip) | AirPods Pro 3 / Apple Watch via HealthKit |
| Hands-free | No, a fingertip stays on the camera | Yes |
| Screen locked / app in background | Pauses (Safari stops the camera) | Keeps running |
| Silent switch | Sound plays on iOS 17+ (`audioSession`); on older versions turn the ring switch off | Plays |
| Data | Stored only in this browser. Export from Settings. | Stored on device |

Safari can delete website data if a site isn't opened for several weeks. Adding MINDSTRONG to your Home Screen protects it, and *Settings › Export* gives you a backup file.

MINDSTRONG is a relaxation aid, not a medical device.

## For developers

* Source: [`web/`](web/). Plain ES modules, no build step. The core (`web/js/core/`) is a line-by-line port of the Swift core in `MindStrong/Core/`, and its tests (`web-tests/core.test.mjs`) mirror the Swift tests.
* Pulse analysis: `web/js/sensors/ppg-dsp.js`. Synth: `web/js/audio/synth-worklet.js` (AudioWorklet port of `SoundscapeSynth.swift`).
* Tests: `node --test web-tests/*.test.mjs`
* Run locally: `cd web && python3 -m http.server 8000`, then open http://localhost:8000 (camera access needs `localhost` or HTTPS).
* Deployed by `.github/workflows/pages.yml` on every push to `main` that touches `web/`.
