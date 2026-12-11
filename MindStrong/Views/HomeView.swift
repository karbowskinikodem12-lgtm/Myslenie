import SwiftUI

struct HomeView: View {
    @Binding var tab: AppTab
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var session: SessionController
    @EnvironmentObject private var calibration: CalibrationController
    @EnvironmentObject private var health: HealthKitService
    @EnvironmentObject private var headphones: HeadphoneMonitor
    @State private var lastStoredSample: HeartRateSample?

    var body: some View {
        ScrollView(showsIndicators: false) {
            VStack(spacing: 22) {
                header
                hero
                statusGrid
                if model.baseline == nil { calibrationPrompt }
                todayCard
                Text("MINDSTRONG is a relaxation tool, not a medical device. Heart rate reflects physical arousal, not thoughts or feelings.")
                    .font(.system(size: 11))
                    .foregroundStyle(Theme.textTertiary)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 12)
            }
            .screenPadding()
        }
        .task { lastStoredSample = await health.latestStoredHeartRate() }
    }

    private var header: some View {
        HStack(alignment: .center) {
            VStack(alignment: .leading, spacing: 4) {
                Text("MINDSTRONG")
                    .font(.system(size: 15, weight: .semibold))
                    .tracking(5)
                    .foregroundStyle(Theme.textPrimary)
                Text(greeting)
                    .font(.system(size: 13))
                    .foregroundStyle(Theme.textSecondary)
            }
            Spacer()
            Button { tab = .settings } label: {
                Image(systemName: "person.crop.circle")
                    .font(.system(size: 22, weight: .light))
                    .foregroundStyle(Theme.textSecondary)
            }
            .accessibilityLabel("Settings")
        }
        .padding(.top, 8)
    }

    private var greeting: String {
        let hour = Calendar.current.component(.hour, from: Date())
        switch hour {
        case 5..<12: return "Good morning. Take a moment for yourself."
        case 12..<18: return "Good afternoon. A few slow minutes?"
        default: return "Good evening. Time to unwind."
        }
    }

    private var hero: some View {
        VStack(spacing: 18) {
            ZStack {
                SoundOrb(meter: { SynthMeter() }, idleEnergy: 0.22)
                    .frame(height: 300)
                VStack(spacing: 6) {
                    Image(systemName: model.settings.soundMode.symbol)
                        .font(.system(size: 22, weight: .light))
                        .foregroundStyle(Theme.cyan)
                    Text(model.settings.soundMode.title)
                        .font(Theme.display(22, weight: .regular))
                        .foregroundStyle(Theme.textPrimary)
                    Text(sessionLengthText)
                        .font(.system(size: 12, weight: .medium))
                        .foregroundStyle(Theme.textSecondary)
                }
            }

            Button {
                Task { await session.start() }
            } label: {
                HStack(spacing: 10) {
                    Image(systemName: "play.fill")
                    Text("START")
                }
            }
            .buttonStyle(PrimaryButtonStyle(large: true))
            .disabled(calibration.isRunning || session.phase != .idle)
            .accessibilityHint("Starts an adaptive relaxation session")

            if calibration.isRunning {
                Text("Calibration in progress — finish it before starting a session.")
                    .font(.system(size: 12))
                    .foregroundStyle(Theme.amber)
            }
        }
    }

    private var sessionLengthText: String {
        let minutes = model.settings.sessionMinutes
        let length = minutes > 0 ? "\(minutes) min" : "Open-ended"
        return "\(length) · calm layer: \(model.nextCalmTexture.title)"
    }

    private var statusGrid: some View {
        HStack(spacing: 10) {
            StatusTile(symbol: "airpodspro", title: "Audio", value: audioText, level: audioLevel)
            StatusTile(symbol: "heart.fill", title: "Heart rate", value: heartText, level: heartLevel)
            StatusTile(symbol: "scope", title: "Baseline", value: baselineText, level: model.baseline == nil ? .warning : .good)
        }
    }

    private var audioText: String {
        guard let route = headphones.route else { return "No output" }
        return route.isHeadphones ? route.name : "iPhone speaker"
    }

    private var audioLevel: StatusLevel {
        guard let route = headphones.route, route.isHeadphones else { return .warning }
        return route.looksLikeAirPods ? .good : .waiting
    }

    private var heartText: String {
        switch health.authorization {
        case .unavailable: return "Unavailable"
        case .notRequested: return "Not connected"
        default:
            if let sample = health.latestLiveSample, health.isLive { return "\(Format.bpm(sample.bpm)) bpm live" }
            if let lastStoredSample { return "Last \(Format.ago(lastStoredSample.date))" }
            return "Live in session"
        }
    }

    private var heartLevel: StatusLevel {
        switch health.authorization {
        case .unavailable: return .off
        case .notRequested: return .warning
        default: return health.isLive ? .good : .waiting
        }
    }

    private var baselineText: String {
        guard let baseline = model.baseline else { return "Not set" }
        return "\(Format.bpm(baseline.restingBPM)) bpm"
    }

    private var calibrationPrompt: some View {
        Card {
            HStack(alignment: .top, spacing: 14) {
                Image(systemName: "scope")
                    .font(.system(size: 22))
                    .foregroundStyle(Theme.cyan)
                VStack(alignment: .leading, spacing: 6) {
                    Text("Personalise MINDSTRONG")
                        .font(Theme.headline)
                        .foregroundStyle(Theme.textPrimary)
                    Text("A 3-minute still calibration learns your resting heart rate. Until then, each session estimates a temporary baseline from its first 90 seconds.")
                        .font(.system(size: 13))
                        .foregroundStyle(Theme.textSecondary)
                }
            }
            Button("Calibrate now") { tab = .calibrate }
                .buttonStyle(SecondaryButtonStyle())
        }
    }

    private var todayCard: some View {
        let summary = model.progress
        let todayMinutes = summary.lastSevenDays.last?.minutes ?? 0
        return Card {
            Eyebrow(text: "Your practice")
            HStack {
                MetricTile(label: "Today", value: "\(Int(todayMinutes.rounded()))", unit: "min")
                MetricTile(label: "Streak", value: "\(summary.currentStreakDays)", unit: summary.currentStreakDays == 1 ? "day" : "days")
                MetricTile(label: "Sessions", value: "\(summary.totalSessions)")
            }
            Text(summary.insight)
                .font(.system(size: 13))
                .foregroundStyle(Theme.textSecondary)
        }
        .onTapGesture { tab = .progress }
    }
}
