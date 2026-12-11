import SwiftUI
import Charts

struct CalibrationView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var calibration: CalibrationController
    @EnvironmentObject private var session: SessionController
    @EnvironmentObject private var headphones: HeadphoneMonitor
    @State private var confirmReset = false

    var body: some View {
        ScrollView(showsIndicators: false) {
            VStack(spacing: 18) {
                ScreenHeader(eyebrow: "Calibration", title: "Your personal baseline",
                             subtitle: "MINDSTRONG compares you only with yourself. Calibrate when you're rested and sitting comfortably.")
                switch calibration.phase {
                case .idle:
                    baselineCard
                    startCard
                case .starting, .running:
                    runningCard
                case .finished(let outcome):
                    resultCard(outcome)
                    baselineCard
                case .failed(let message):
                    failureCard(message)
                    baselineCard
                }
                if let baseline = model.baseline, baseline.history.count > 1 { historyCard(baseline) }
                howCard
            }
            .screenPadding()
        }
        .confirmationDialog("Reset your baseline?", isPresented: $confirmReset, titleVisibility: .visible) {
            Button("Reset baseline", role: .destructive) { model.resetBaseline() }
        } message: {
            Text("Sessions will use a temporary baseline from their first 90 seconds until you calibrate again.")
        }
    }

    // MARK: Current baseline

    private var baselineCard: some View {
        Card {
            if let baseline = model.baseline {
                HStack {
                    Eyebrow(text: "Current baseline")
                    Spacer()
                    Text("Updated \(baseline.updatedAt.formatted(date: .abbreviated, time: .omitted))")
                        .font(.system(size: 11)).foregroundStyle(Theme.textTertiary)
                }
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(Format.bpm(baseline.restingBPM))
                        .font(Theme.display(56, weight: .thin))
                        .foregroundStyle(Theme.textPrimary)
                    Text("bpm resting").font(.system(size: 14)).foregroundStyle(Theme.textTertiary)
                    Spacer()
                }
                HStack {
                    MetricTile(label: "Variability", value: "±\(String(format: "%.1f", baseline.variability))", unit: "bpm")
                    MetricTile(label: "Calibrations", value: "\(baseline.calibrationCount)")
                }
                Divider().overlay(Theme.hairline)
                Text("With \(model.settings.sensitivity.title.lowercased()) sensitivity, calmer layers begin when your heart rate stays above ≈\(Format.bpm(baseline.elevatedThreshold(model.settings.sensitivity))) bpm, and your original soundscape returns below ≈\(Format.bpm(baseline.recoveredThreshold(model.settings.sensitivity))) bpm. MINDSTRONG also refines this gently after long, still sessions.")
                    .font(.system(size: 12))
                    .foregroundStyle(Theme.textSecondary)
                    .fixedSize(horizontal: false, vertical: true)
                Button("Reset baseline") { confirmReset = true }
                    .font(.system(size: 13, weight: .medium))
                    .foregroundStyle(Theme.coral)
            } else {
                Eyebrow(text: "No baseline yet")
                Text("Without a calibration, each session spends its first 90 seconds estimating a temporary baseline. A calibration makes adaptation more accurate from the first minute.")
                    .font(.system(size: 13))
                    .foregroundStyle(Theme.textSecondary)
            }
        }
    }

    private var startCard: some View {
        Card {
            Eyebrow(text: model.baseline == nil ? "Calibrate" : "Recalibrate")
            InfoRow(symbol: "airpodspro", title: "Wear both AirPods Pro 3", detail: "Snug fit, Heart Rate turned on in AirPods settings.")
            InfoRow(symbol: "chair.lounge", title: "Sit still for 3 minutes", detail: "Breathe normally. The first 30 seconds are ignored while you settle.")
            InfoRow(symbol: "cup.and.saucer", title: "Pick a typical moment", detail: "Avoid calibrating right after exercise or coffee.")
            Button {
                Task { await calibration.start() }
            } label: {
                Label(model.baseline == nil ? "Start calibration" : "Recalibrate", systemImage: "scope")
            }
            .buttonStyle(PrimaryButtonStyle())
            .disabled(session.phase != .idle)
            if session.phase != .idle {
                Text("Finish your session first.").font(.system(size: 12)).foregroundStyle(Theme.amber)
            }
        }
    }

    // MARK: Running

    private var runningCard: some View {
        Card {
            HStack {
                Eyebrow(text: calibration.phase == .starting ? "Connecting" : (calibration.inWarmup ? "Settling in" : "Measuring"),
                        color: Theme.cyan)
                Spacer()
                Text(Format.duration(TimeInterval(calibration.secondsRemaining)))
                    .font(.system(size: 13, weight: .medium)).monospacedDigit()
                    .foregroundStyle(Theme.textSecondary)
            }
            ZStack {
                Circle().stroke(Color.white.opacity(0.08), lineWidth: 10)
                Circle()
                    .trim(from: 0, to: calibration.progress)
                    .stroke(Theme.accentGradient, style: StrokeStyle(lineWidth: 10, lineCap: .round))
                    .rotationEffect(.degrees(-90))
                    .shadow(color: Theme.electric.opacity(0.6), radius: 10)
                    .animation(.linear(duration: 0.5), value: calibration.progress)
                VStack(spacing: 4) {
                    Text(Format.bpm(calibration.latestBPM))
                        .font(Theme.display(48, weight: .thin))
                        .monospacedDigit()
                        .foregroundStyle(Theme.textPrimary)
                    Text(calibration.latestBPM == nil ? "waiting for heart rate" : "bpm")
                        .font(.system(size: 12)).foregroundStyle(Theme.textTertiary)
                }
            }
            .frame(width: 200, height: 200)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 8)

            HStack {
                MetricTile(label: "Accepted", value: "\(calibration.acceptedSamples)", unit: "/ \(calibration.config.minimumSamples)+")
                MetricTile(label: "Skipped (moving)", value: "\(calibration.rejectedForMovement)")
            }
            if let movement = headphones.movementLevel, movement > calibration.config.movementRejectThreshold {
                Label("Movement detected — try to stay still", systemImage: "figure.walk")
                    .font(.system(size: 13, weight: .medium)).foregroundStyle(Theme.amber)
            } else if calibration.latestBPM == nil {
                Text("No heart rate yet. Check that both AirPods are in and Heart Rate is enabled for them. If nothing arrives, the calibration will say so honestly at the end.")
                    .font(.system(size: 12)).foregroundStyle(Theme.textSecondary)
            } else {
                Text("Breathe normally and stay relaxed.")
                    .font(.system(size: 13)).foregroundStyle(Theme.textSecondary)
            }
            Button("Cancel") { Task { await calibration.cancel() } }
                .buttonStyle(SecondaryButtonStyle(tint: Theme.textSecondary))
        }
    }

    // MARK: Results

    @ViewBuilder
    private func resultCard(_ outcome: CalibrationOutcome) -> some View {
        Card {
            switch outcome {
            case .success(let estimate):
                Label("Calibration complete", systemImage: "checkmark.seal.fill")
                    .font(Theme.headline).foregroundStyle(Theme.mint)
                Text("Measured \(Format.bpm(estimate.restingBPM)) bpm (±\(String(format: "%.1f", estimate.variability))) from \(estimate.sampleCount) readings. Quality: \(estimate.quality.title.lowercased()).\(estimate.rejectedForMovement > 0 ? " \(estimate.rejectedForMovement) readings were skipped because you were moving." : "")")
                    .font(.system(size: 13)).foregroundStyle(Theme.textSecondary)
                if model.baseline?.calibrationCount ?? 0 > 1 {
                    Text("Blended with your earlier calibrations so your baseline changes gradually.")
                        .font(.system(size: 12)).foregroundStyle(Theme.textTertiary)
                }
            case .insufficientData(let accepted, let needed, let rejected):
                Label("Not enough heart-rate data", systemImage: "exclamationmark.triangle.fill")
                    .font(Theme.headline).foregroundStyle(Theme.amber)
                Text("Received \(accepted) usable readings; at least \(needed) are needed.\(rejected > 0 ? " \(rejected) were skipped due to movement." : "") Your baseline was not changed.")
                    .font(.system(size: 13)).foregroundStyle(Theme.textSecondary)
                Text("Check: AirPods Pro 3 in both ears · Heart Rate on in AirPods settings · Health access allowed for MINDSTRONG (Settings › Health › Data Access & Devices).")
                    .font(.system(size: 12)).foregroundStyle(Theme.textTertiary)
            }
            Button("Done") { calibration.reset() }
                .buttonStyle(SecondaryButtonStyle())
        }
    }

    private func failureCard(_ message: String) -> some View {
        Card {
            Label("Couldn't start live heart rate", systemImage: "heart.slash")
                .font(Theme.headline).foregroundStyle(Theme.amber)
            Text(message).font(.system(size: 13)).foregroundStyle(Theme.textSecondary)
            Button("OK") { calibration.reset() }
                .buttonStyle(SecondaryButtonStyle())
        }
    }

    private func historyCard(_ baseline: BaselineProfile) -> some View {
        Card {
            Eyebrow(text: "Calibration history")
            Chart(baseline.history) { entry in
                PointMark(x: .value("Date", entry.date), y: .value("Resting", entry.restingBPM))
                    .foregroundStyle(Theme.cyan)
                LineMark(x: .value("Date", entry.date), y: .value("Resting", entry.restingBPM))
                    .foregroundStyle(Theme.electric.opacity(0.6))
            }
            .chartYScale(domain: .automatic(includesZero: false))
            .frame(height: 140)
            .modifier(DarkChartStyle())
        }
    }

    private var howCard: some View {
        Card {
            Label("How your baseline is used", systemImage: "info.circle")
                .font(.system(size: 14, weight: .semibold)).foregroundStyle(Theme.textPrimary)
            Text("MINDSTRONG uses robust statistics (median and spread) so a cough or sensor glitch doesn't skew the result. Thresholds are multiples of your own variability, so two people with the same heart rate can get different responses — by design.")
                .font(.system(size: 13)).foregroundStyle(Theme.textSecondary)
        }
    }
}
