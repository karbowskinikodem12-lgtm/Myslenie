# Install MINDSTRONG with only an iPhone (no Mac)

GitHub's Mac computers build and sign the app, and Apple's **TestFlight** app installs it on your iPhone. You can do every step below in Safari on the iPhone.

> **Cost:** you need the **Apple Developer Program** ($99 / year, or the local equivalent). Without a Mac, this is the only supported way to install your own app that uses HealthKit (heart rate). The GitHub part is free because this repository is public.

---

## 1. Join the Apple Developer Program (once)
1. Install the **Apple Developer** app from the App Store.
2. Open it › **Account** › **Enroll now**, and sign in with your Apple ID.
3. Pay and wait for confirmation by email. This can take from a few minutes to about 2 days.

## 2. Find your Team ID
Open the Apple Developer app › **Account** › **Membership details**. Copy the **Team ID** (10 characters, for example `AB12CD34EF`).

## 3. Create an App Store Connect API key
In Safari, open **appstoreconnect.apple.com**. Tip: tap **ᴀA › Request Desktop Website**.
1. Go to **Users and Access** › **Integrations** › **App Store Connect API** › **Team Keys** › **+**.
2. Name: `GitHub`. Access: **Admin** (needed to create certificates and profiles).
3. Tap **Generate**, then copy the **Issuer ID** (shown above the list) and the **Key ID**.
4. Tap **Download** to get `AuthKey_XXXXXXXXXX.p8`. **You can only download it once.** Open it in the Files app and copy all of its text, including the `-----BEGIN PRIVATE KEY-----` and `-----END PRIVATE KEY-----` lines.

## 4. Choose your bundle ID
This is a unique reverse-domain name, for example `com.yourname.mindstrong`. Use only letters, digits, dots and hyphens.

## 5. Add the secrets to GitHub
In Safari, open **github.com/karbowskinikodem12-lgtm/Myslenie** › **Settings** › **Secrets and variables** › **Actions**.

On the **Secrets** tab, add each of these with **New repository secret**:

| Name | Value |
|---|---|
| `ASC_KEY_ID` | Key ID from step 3 |
| `ASC_ISSUER_ID` | Issuer ID from step 3 |
| `ASC_KEY_P8` | Full text of the `.p8` file |
| `APPLE_TEAM_ID` | Team ID from step 2 |

On the **Variables** tab, add a **New repository variable**:

| Name | Value |
|---|---|
| `BUNDLE_ID` | Your bundle ID from step 4 |

Secrets are encrypted. They are never shown in logs or to visitors of this public repository.

## 6. First run: registers your bundle ID
**Actions** › **Deliver to TestFlight** › **Run workflow**.

The first run registers your bundle ID with HealthKit enabled. It then stops with *"no app uses it yet"*. That is expected.

## 7. Create the app record in App Store Connect
In App Store Connect › **Apps** › **+** › **New App**, fill in:
* Platform: **iOS**
* Name: `MINDSTRONG` (if the name is taken, add something, for example `MINDSTRONG Karbowski`)
* Primary language: your choice
* Bundle ID: pick the one from step 4
* SKU: `mindstrong`

## 8. Build and deliver
Run **Deliver to TestFlight** again. It takes about 10–20 minutes. Apple then processes the build, which usually takes 5–30 minutes. You get an email when it's ready.

## 9. Install on your iPhone
1. In App Store Connect › your app › **TestFlight** › **Internal Testing**, tap **+** to create a group, then add yourself.
2. Install **TestFlight** from the App Store, open the invitation, and tap **Install**.
3. Open MINDSTRONG and allow **Health**. Put in your AirPods Pro 3, then calibrate on the **Baseline** tab and press **START**.

TestFlight builds work for 90 days. To update the app, run the workflow again; the build number increases automatically.

---

## AirPods Pro 3 checklist
* iPhone on **iOS 26** or later, and AirPods firmware up to date.
* **Settings › [your AirPods] › Heart Rate** is on.
* Both AirPods are in your ears with a good fit.
* **Settings › Health › Data Access & Devices › MINDSTRONG**: Heart Rate (read) and Workouts (read and write) are on.

## If something fails
* Open the failed run in **Actions** and read the red step. The messages say which value is missing or wrong.
* **"Creating distribution certificate failed"**: check that the API key has **Admin** access.
* Each TestFlight run creates a fresh signing certificate and revokes older ones from previous runs. This is so certificates never need to be stored. It does not affect builds already in TestFlight. Apple may email you each time a certificate is created or revoked.
