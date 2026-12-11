import SwiftUI

/// First-launch introduction: what MINDSTRONG does, what it needs, and what it doesn't do.
struct OnboardingView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var health: HealthKitService
    @State private var page = 0
    @State private var requesting = false
    @State private var healthMessage: String?

    var body: some View {
        ZStack {
            AppBackground(intensity: 1.3)
            VStack(spacing: 0) {
                TabView(selection: $page) {
                    welcome.tag(0)
                    howItWorks.tag(1)
                    permissions.tag(2)
                }
                .tabViewStyle(.page(indexDisplayMode: .never))

                HStack(spacing: 8) {
                    ForEach(0..<3, id: \.self) { i in
                        Capsule()
                            .fill(i == page ? Theme.electricBright : Color.white.opacity(0.2))
                            .frame(width: i == page ? 22 : 7, height: 7)
                    }
                }
                .animation(.spring(response: 0.35), value: page)
                .padding(.bottom, 20)

                Button(page < 2 ? "Continue" : "Begin") {
                    if page < 2 {
                        withAnimation { page += 1 }
                    } else {
                        model.settings.hasCompletedOnboarding = true
                    }
                }
                .buttonStyle(PrimaryButtonStyle())
                .padding(.horizontal, 24)
                .padding(.bottom, 24)
            }
        }
    }

    private var welcome: some View {
        VStack(spacing: 28) {
            Spacer()
            SoundOrb(meter: { SynthMeter() }, idleEnergy: 0.35)
                .frame(width: 260, height: 260)
            VStack(spacing: 12) {
                Text("MINDSTRONG")
                    .font(.system(size: 30, weight: .semibold))
                    .tracking(8)
                    .foregroundStyle(Theme.textPrimary)
                Text("A soundscape that listens to your body and helps you practise calm.")
                    .font(.system(size: 17))
                    .multilineTextAlignment(.center)
                    .foregroundStyle(Theme.textSecondary)
                    .padding(.horizontal, 32)
            }
            Spacer()
        }
    }

    private var howItWorks: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                ScreenHeader(eyebrow: "How it works", title: "Sound that adapts to you")
                InfoRow(symbol: "airpodspro", title: "Wear AirPods Pro 3",
                        detail: "During a session, iOS can deliver heart rate from AirPods Pro 3 (or an Apple Watch) to MINDSTRONG through Apple Health.")
                InfoRow(symbol: "scope", title: "Learn your baseline",
                        detail: "A 3-minute still calibration learns your own resting heart rate. There are no one-size-fits-all thresholds.")
                InfoRow(symbol: "waveform", title: "Hear it respond",
                        detail: "If your heart rate stays above your usual range, calmer sounds fade in. When it settles, your original soundscape returns.")
                InfoRow(symbol: "wind", title: "Breathe, if you like",
                        detail: "After a longer elevation, MINDSTRONG offers slow breathing guidance. It's always optional.")
                Card {
                    Label("What heart rate can't tell", systemImage: "info.circle")
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(Theme.amber)
                    Text("Heart rate rises with movement, caffeine, posture, warmth, excitement and illness. It doesn't reveal your thoughts or emotions, and MINDSTRONG never claims to. It's a wellness tool, not a medical device.")
                        .font(.system(size: 13))
                        .foregroundStyle(Theme.textSecondary)
                }
            }
            .padding(24)
        }
    }

    private var permissions: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                ScreenHeader(eyebrow: "Your data", title: "Private by design",
                             subtitle: "MINDSTRONG has no account, no servers and no analytics. Everything stays on this iPhone.")
                InfoRow(symbol: "heart.fill", title: "Apple Health",
                        detail: "Read heart rate and resting heart rate. Read and write workouts — required by iOS to receive live heart rate during a session. Saving sessions to Health is off unless you turn it on.",
                        tint: Theme.coral)
                InfoRow(symbol: "figure.walk", title: "Motion & Fitness",
                        detail: "Head movement from AirPods and iPhone motion tell MINDSTRONG when you're moving, so exercise isn't mistaken for tension. Asked the first time you start a session.")
                InfoRow(symbol: "lock.fill", title: "Encrypted on device",
                        detail: "Your baseline and session history are stored with iOS Data Protection and are deleted with the app.")

                if health.isHealthDataAvailable {
                    Button {
                        requesting = true
                        Task {
                            do {
                                try await health.requestAuthorization()
                                healthMessage = "Thanks. You can change this any time in Settings › Health › Data Access & Devices."
                            } catch {
                                healthMessage = error.localizedDescription
                            }
                            requesting = false
                        }
                    } label: {
                        HStack {
                            if requesting { ProgressView().tint(.white) }
                            Text(health.authorization == .requested ? "Health access requested" : "Connect Apple Health")
                        }
                    }
                    .buttonStyle(SecondaryButtonStyle(tint: Theme.coral))
                    .disabled(requesting)
                } else {
                    Text("Apple Health isn't available on this device, so live heart rate can't be used. Sound sessions still work.")
                        .font(.system(size: 13))
                        .foregroundStyle(Theme.amber)
                }
                if let healthMessage {
                    Text(healthMessage).font(.system(size: 13)).foregroundStyle(Theme.textSecondary)
                }
            }
            .padding(24)
        }
    }
}
