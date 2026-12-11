import SwiftUI

/// Full-screen live session: the soundscape visualiser, real heart rate, adaptive state,
/// optional breathing guidance, and controls. Shows the summary when the session ends.
struct SessionView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var session: SessionController
    @EnvironmentObject private var audio: AudioEngineController
    @EnvironmentObject private var health: HealthKitService
    @EnvironmentObject private var headphones: HeadphoneMonitor
    @State private var showControls = false
    @State private var confirmEnd = false

    var body: some View {
        ZStack {
            AppBackground(intensity: 0.8 + 0.6 * session.output.calmLevel)
                .animation(.easeInOut(duration: 2), value: session.output.calmLevel)
            if let record = session.completedRecord {
                SessionSummaryView(record: record)
                    .transition(.opacity.combined(with: .move(edge: .bottom)))
            } else {
                liveContent
                    .transition(.opacity)
            }
        }
        .animation(.easeInOut(duration: 0.5), value: session.completedRecord?.id)
        .preferredColorScheme(.dark)
    }

    // MARK: Live

    private var liveContent: some View {
        VStack(spacing: 0) {
            topBar
                .padding(.horizontal, 20)
                .padding(.top, 8)

            Spacer(minLength: 0)

            ZStack {
                SoundOrb(meter: { audio.meter })
                    .frame(maxWidth: .infinity)
                    .frame(height: 360)
                centerReadout
            }

            stateBlock
                .padding(.horizontal, 24)

            Spacer(minLength: 0)

            VStack(spacing: 14) {
                if session.output.breathingSuggested && !session.breathingActive {
                    breathingOffer
                        .transition(.move(edge: .bottom).combined(with: .opacity))
                }
                CalmMeter(level: session.output.calmLevel)
                signalRow
                controls
            }
            .padding(.horizontal, 20)
            .padding(.bottom, 12)
        }
        .animation(.spring(response: 0.5, dampingFraction: 0.85), value: session.output.breathingSuggested)
        .animation(.easeInOut(duration: 0.6), value: session.breathingActive)
        .sheet(isPresented: $showControls) {
            SessionControlsSheet()
                .environmentObject(model)
                .environmentObject(session)
                .presentationDetents([.medium])
                .presentationBackground(Theme.navyRaised)
        }
        .confirmationDialog("End this session?", isPresented: $confirmEnd, titleVisibility: .visible) {
            Button("End session") { Task { await session.finish() } }
        }
    }

    private var topBar: some View {
        HStack {
            Button {
                confirmEnd = true
            } label: {
                Image(systemName: "xmark")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(Theme.textSecondary)
                    .frame(width: 40, height: 40)
                    .background(Circle().fill(Theme.surface))
            }
            .accessibilityLabel("End session")
            Spacer()
            VStack(spacing: 2) {
                Text(timerText)
                    .font(.system(size: 17, weight: .medium, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(Theme.textPrimary)
                Text(session.remaining == nil ? "elapsed" : "remaining")
                    .font(.system(size: 10, weight: .semibold)).tracking(1.2)
                    .foregroundStyle(Theme.textTertiary)
            }
            Spacer()
            Button {
                showControls = true
            } label: {
                Image(systemName: "slider.horizontal.3")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(Theme.textSecondary)
                    .frame(width: 40, height: 40)
                    .background(Circle().fill(Theme.surface))
            }
            .accessibilityLabel("Sound controls")
        }
    }

    private var timerText: String {
        if let remaining = session.remaining { return Format.duration(remaining) }
        return Format.duration(session.elapsed)
    }

    @ViewBuilder
    private var centerReadout: some View {
        if session.breathingActive, let start = session.breathingStartedAt {
            BreathingGuide(pattern: model.settings.breathingPattern, startedAt: start)
        } else {
            VStack(spacing: 2) {
                Text(hasFreshSignal ? Format.bpm(session.output.latestBPM) : "—")
                    .font(Theme.display(64, weight: .thin))
                    .monospacedDigit()
                    .foregroundStyle(Theme.textPrimary)
                    .contentTransition(.numericText())
                    .animation(.easeInOut(duration: 0.4), value: session.output.latestBPM)
                Text(hasFreshSignal ? "bpm" : "no live heart rate")
                    .font(.system(size: 12, weight: .medium))
                    .foregroundStyle(Theme.textTertiary)
            }
            .accessibilityElement(children: .combine)
        }
    }

    private var hasFreshSignal: Bool {
        guard session.output.latestBPM != nil, let age = session.output.sampleAge else { return false }
        return age < 20
    }

    private var stateBlock: some View {
        VStack(spacing: 8) {
            Text(session.breathingActive ? "Breathing together" : session.output.state.title)
                .font(.system(size: 20, weight: .semibold))
                .foregroundStyle(Theme.textPrimary)
                .contentTransition(.opacity)
            Text(stateDetail)
                .font(.system(size: 14))
                .foregroundStyle(Theme.textSecondary)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
                .frame(minHeight: 40, alignment: .top)
        }
        .animation(.easeInOut(duration: 0.6), value: session.output.state)
    }

    private var stateDetail: String {
        if session.breathingActive {
            return "\(model.settings.breathingPattern.title): \(model.settings.breathingPattern.subtitle). Follow the sound and the circle."
        }
        if let issue = session.heartRateIssue, session.output.state == .waitingForSignal {
            return "Heart rate isn't available (\(issue)) The soundscape plays without adapting."
        }
        return session.output.state.detail
    }

    private var breathingOffer: some View {
        Card(padding: 16) {
            HStack(alignment: .top, spacing: 12) {
                Image(systemName: "wind").font(.system(size: 20)).foregroundStyle(Theme.cyan)
                VStack(alignment: .leading, spacing: 4) {
                    Text("Would you like to breathe slowly for a minute?")
                        .font(.system(size: 15, weight: .semibold)).foregroundStyle(Theme.textPrimary)
                    Text("Your heart rate has stayed above your usual range for a while. Slow, longer exhales can help many people settle.")
                        .font(.system(size: 12)).foregroundStyle(Theme.textSecondary)
                }
            }
            HStack(spacing: 10) {
                Button("Not now") { session.dismissBreathingSuggestion() }
                    .buttonStyle(SecondaryButtonStyle(tint: Theme.textSecondary))
                Button("Breathe with me") { session.startBreathing() }
                    .buttonStyle(SecondaryButtonStyle(tint: Theme.cyan))
            }
        }
    }

    private var signalRow: some View {
        TimelineView(.periodic(from: .now, by: 1)) { _ in
            HStack(spacing: 8) {
                StatusDot(level: signalLevel)
                Text(signalText)
                    .font(.system(size: 12))
                    .foregroundStyle(Theme.textSecondary)
                    .lineLimit(2)
                Spacer()
                if let movement = headphones.movementLevel, movement >= 0.3 {
                    Image(systemName: "figure.walk").font(.system(size: 12)).foregroundStyle(Theme.amber)
                }
            }
        }
    }

    private var signalLevel: StatusLevel {
        if hasFreshSignal { return .good }
        if session.heartRateIssue != nil { return .warning }
        return .waiting
    }

    private var signalText: String {
        if hasFreshSignal {
            let source = health.latestLiveSample?.source ?? health.latestSourceName ?? "live sensor"
            let age = Int(session.output.sampleAge ?? 0)
            return "\(source) · updated \(age < 5 ? "now" : "\(age)s ago")"
        }
        if session.heartRateIssue != nil { return "Live heart rate unavailable — sound is not adapting." }
        if session.output.state == .signalLost { return "Heart-rate signal paused — holding the soundscape steady." }
        return "Waiting for heart rate from AirPods Pro 3…"
    }

    private var controls: some View {
        HStack(spacing: 12) {
            Button {
                session.breathingActive ? session.stopBreathing() : session.startBreathing()
            } label: {
                Label(session.breathingActive ? "Stop breathing" : "Breathe", systemImage: "wind")
            }
            .buttonStyle(SecondaryButtonStyle(tint: Theme.cyan))

            Button {
                confirmEnd = true
            } label: {
                Label("End", systemImage: "stop.fill")
            }
            .buttonStyle(SecondaryButtonStyle(tint: Theme.textSecondary))
        }
    }
}

// MARK: - In-session controls

struct SessionControlsSheet: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var session: SessionController

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Eyebrow(text: "Soundscape")
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 10) {
                        ForEach(SoundMode.allCases) { mode in
                            Button {
                                session.changeMode(mode)
                            } label: {
                                Label(mode.title, systemImage: mode.symbol)
                                    .font(.system(size: 14, weight: .medium))
                                    .padding(.horizontal, 14).padding(.vertical, 10)
                                    .background(Capsule().fill(session.activeMode == mode ? Theme.electric.opacity(0.35) : Theme.surface))
                                    .overlay(Capsule().strokeBorder(session.activeMode == mode ? Theme.electricBright : Theme.hairline))
                                    .foregroundStyle(Theme.textPrimary)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
                Eyebrow(text: "Calming layer")
                HStack(spacing: 10) {
                    ForEach(CalmTexture.allCases) { texture in
                        Button {
                            session.changeTexture(texture)
                        } label: {
                            Text(texture.title)
                                .font(.system(size: 13, weight: .medium))
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 10)
                                .background(Capsule().fill(session.activeTexture == texture ? Theme.violet.opacity(0.35) : Theme.surface))
                                .overlay(Capsule().strokeBorder(session.activeTexture == texture ? Theme.violet : Theme.hairline))
                                .foregroundStyle(Theme.textPrimary)
                        }
                        .buttonStyle(.plain)
                    }
                }
                Eyebrow(text: "Volume")
                HStack {
                    Image(systemName: "speaker.fill").foregroundStyle(Theme.textTertiary)
                    Slider(value: Binding(get: { model.settings.volume },
                                          set: { session.setVolume($0) }), in: 0...1)
                    Image(systemName: "speaker.wave.3.fill").foregroundStyle(Theme.textTertiary)
                }
            }
            .padding(24)
        }
    }
}

// MARK: - Summary

struct SessionSummaryView: View {
    var record: SessionRecord
    @EnvironmentObject private var session: SessionController

    var body: some View {
        ScrollView(showsIndicators: false) {
            VStack(spacing: 18) {
                VStack(spacing: 10) {
                    Image(systemName: "checkmark.circle")
                        .font(.system(size: 44, weight: .ultraLight))
                        .foregroundStyle(Theme.cyan)
                    Text("Session complete")
                        .font(Theme.title)
                        .foregroundStyle(Theme.textPrimary)
                    Text("\(Format.minutes(record.duration)) of \(record.soundMode.title) with \(record.calmTexture.title)")
                        .font(.system(size: 14))
                        .foregroundStyle(Theme.textSecondary)
                }
                .padding(.top, 40)

                SessionStatsCard(record: record)
                RatingCard(current: session.completedRecord?.rating) { rating in
                    session.rateCompleted(rating)
                }
                Button("Done") { session.closeSummary() }
                    .buttonStyle(PrimaryButtonStyle())
            }
            .padding(.horizontal, 20)
            .padding(.bottom, 40)
        }
    }
}
