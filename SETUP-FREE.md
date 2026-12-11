# Install MINDSTRONG for free, without a Mac

There's no Apple Developer fee and no Mac. GitHub builds the app automatically, and **SideStore** (a free, open-source app installer) installs it on your iPhone. SideStore signs the app with your **normal, free Apple ID**.

## Be aware first (honest limits of free installs)

| | |
|---|---|
| **One-time computer** | The first SideStore setup needs **any computer for about 15 minutes**: Windows or Linux is fine, and a borrowed or friend's PC works. A Mac isn't required. After that, everything happens on the iPhone. |
| **Every 7 days** | Free signatures expire after 7 days. Open SideStore and tap **Refresh** (it can also refresh automatically). Your data stays as long as you don't delete the app. |
| **Heart rate is not guaranteed** | Live heart rate needs Apple's **HealthKit** permission. Apple doesn't promise that free Apple IDs can use it, and reports are mixed. If the full app won't install or never gets heart-rate access, install **MindStrong-Lite**. The soundscape, breathing, calibration UI and progress all work, but without live heart rate there's nothing to adapt to. The only guaranteed route is the paid TestFlight method ([SETUP-IPHONE-ONLY.md](SETUP-IPHONE-ONLY.md)). |
| **App limit** | A free Apple ID can have 3 sideloaded apps at once, and SideStore counts as one of them. |

---

## Step 1: Install SideStore (once, needs a computer)

Follow the official guide at **[docs.sidestore.io](https://docs.sidestore.io)**. The easiest tool is **[iloader](https://github.com/nab138/iloader)** (Windows, Linux or macOS), which installs SideStore and its pairing file in one go:

1. On the computer, download and open iloader. Connect your iPhone with a USB cable and tap **Trust** on the iPhone.
2. Sign in with your Apple ID. You can use a separate, free Apple ID just for this if you prefer.
3. Install **SideStore** and let iloader place the **pairing file**.
4. On the iPhone:
   * **Settings › Privacy & Security › Developer Mode** → On (the iPhone restarts).
   * **Settings › General › VPN & Device Management** → trust your Apple ID.
   * Install **LocalDevVPN** from the App Store. SideStore uses it to install and refresh apps on the phone by itself.

You won't need the computer again unless you erase the iPhone or a major iOS update breaks the pairing file.

## Step 2: Download MINDSTRONG (on the iPhone)

Open this link in **Safari** and tap **Download**:

**https://github.com/karbowskinikodem12-lgtm/Myslenie/releases/latest/download/MindStrong.ipa**

The file is saved in the Files app (Downloads).

## Step 3: Install it with SideStore

1. Turn on **LocalDevVPN**.
2. Open **SideStore** › **My Apps** › **+**, then pick `MindStrong.ipa` from Downloads.
3. Wait for it to finish, then open **MINDSTRONG**.

If this fails with an error about HealthKit or entitlements, install the Lite file instead:
**https://github.com/karbowskinikodem12-lgtm/Myslenie/releases/latest/download/MindStrong-Lite.ipa**

## Step 4: Set up heart rate (full version)

1. In MINDSTRONG's onboarding, tap **Connect Apple Health**. Allow **Heart Rate**, **Resting Heart Rate** and **Workouts**.
2. AirPods Pro 3:
   * iOS 26 or later, and AirPods firmware up to date.
   * **Settings › [your AirPods] › Heart Rate** → On.
   * Wear both earbuds.
3. Test it: **Heart tab › Live check with AirPods (60 s)**.
   * **A number appears:** everything works. Calibrate on the **Baseline** tab, then press **START**.
   * **"Missing entitlement" or similar:** your free Apple ID wasn't allowed HealthKit. The app tells you this honestly and never shows fake numbers.

## Updating

Every change pushed to this repository builds a new version automatically. Download the `.ipa` again from the same link and install it over the old one in SideStore. Your calibration and history are kept.

## Every 7 days

Open SideStore with LocalDevVPN on, and tap **Refresh All**.
