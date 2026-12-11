import SwiftUI

struct SoundView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var audio: AudioEngineController
    @EnvironmentObject private var session: SessionController
    @EnvironmentObject private var calibration: CalibrationController

    @State private var previewing = false
    @State private var previewCalm: Double = 0
    @State private var previewBreath = false
    @State private var breathPreviewTask: Task<Void, Never>?

    private let columns = [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)]

    var body: some View {
        ScrollView(showsIndicators: false) {
            VStack(spacing: 18) {
                ScreenHeader(eyebrow: "Adaptive sound", title: "Your soundscape",
                             subtitle: "Every sound is generated live on your iPhone, so it can shift smoothly with your heart rate.")
                previewCard
                modeSection
                textureSection
                breathingSection
                sensitivitySection
            }
            .screenPadding()
        }
        .onDisappear { stopPreview() }
    }

    // MARK: Preview

    private var previewCard: some View {
        Card {
            ZStack {
                SoundOrb(meter: { audio.meter }, idleEnergy: 0.12)
                    .frame(height: 200)
                Button {
                    previewing ? stopPreview() : startPreview()
                } label: {
                    Image(systemName: previewing ? "stop.fill" : "play.fill")
                        .font(.system(size: 24, weight: .semibold))
                        .foregroundStyle(.white)
                        .frame(width: 64, height: 64)
                        .background(Circle().fill(Theme.accentGradient))
                        .shadow(color: Theme.electric.opacity(0.6), radius: 16)
                }
                .disabled(session.phase != .idle || calibration.isRunning)
                .accessibilityLabel(previewing ? "Stop preview" : "Preview soundscape")
            }

            if session.phase != .idle {
                Text("A session is running — changes below apply to it live.")
                    .font(.system(size: 12)).foregroundStyle(Theme.cyan)
            }

            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text("Preview calm blend").font(.system(size: 13, weight: .medium)).foregroundStyle(Theme.textSecondary)
                    Spacer()
                    Text("\(Int(previewCalm * 100))%").font(.system(size: 13, weight: .medium)).monospacedDigit()
                        .foregroundStyle(Theme.textTertiary)
                }
                Slider(value: $previewCalm, in: 0...1)
                    .disabled(!previewing)
                    .onChange(of: previewCalm) { _, value in audio.setCalm(value) }
                Text("In a session this blend is set automatically from your heart rate. Here you can hear it yourself.")
                    .font(.system(size: 11)).foregroundStyle(Theme.textTertiary)
            }

            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Image(systemName: "speaker.wave.2").foregroundStyle(Theme.textSecondary)
                    Slider(value: Binding(get: { model.settings.volume },
                                          set: { value in
                                              model.settings.volume = value
                                              audio.setVolume(value)
                                          }), in: 0...1)
                }
            }

            Toggle(isOn: $previewBreath) {
                Text("Preview breathing guide").font(.system(size: 14)).foregroundStyle(Theme.textSecondary)
            }
            .disabled(!previewing)
            .onChange(of: previewBreath) { _, on in on ? startBreathPreview() : stopBreathPreview() }
        }
    }

    private func startPreview() {
        do {
            try audio.start(mode: model.settings.soundMode, texture: model.nextCalmTexture, volume: model.settings.volume)
            audio.setCalm(previewCalm)
            previewing = true
        } catch {
            previewing = false
        }
    }

    private func stopPreview() {
        guard previewing else { return }
        stopBreathPreview()
        previewBreath = false
        audio.stop()
        previewing = false
    }

    private func startBreathPreview() {
        audio.setBreathGuide(enabled: true)
        let pattern = model.settings.breathingPattern
        let start = Date()
        breathPreviewTask = Task {
            while !Task.isCancelled {
                audio.setBreathEnvelope(pattern.phase(atElapsed: Date().timeIntervalSince(start)).envelope)
                try? await Task.sleep(nanoseconds: 50_000_000)
            }
        }
    }

    private func stopBreathPreview() {
        breathPreviewTask?.cancel()
        breathPreviewTask = nil
        audio.setBreathGuide(enabled: false)
        audio.setBreathEnvelope(0)
    }

    // MARK: Modes

    private var modeSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            Eyebrow(text: "Ambient soundscape")
            LazyVGrid(columns: columns, spacing: 12) {
                ForEach(SoundMode.allCases) { mode in
                    SelectableCard(selected: currentMode == mode) {
                        select(mode)
                    } content: {
                        VStack(alignment: .leading, spacing: 10) {
                            Image(systemName: mode.symbol)
                                .font(.system(size: 22, weight: .light))
                                .foregroundStyle(currentMode == mode ? Theme.cyan : Theme.textSecondary)
                            Text(mode.title).font(Theme.headline).foregroundStyle(Theme.textPrimary)
                            Text(mode.subtitle).font(.system(size: 12)).foregroundStyle(Theme.textSecondary)
                                .lineLimit(2, reservesSpace: true)
                        }
                    }
                }
            }
        }
    }

    private var currentMode: SoundMode {
        session.phase == .running ? session.activeMode : model.settings.soundMode
    }

    private func select(_ mode: SoundMode) {
        model.settings.soundMode = mode
        if session.phase == .running {
            session.changeMode(mode)
        } else {
            audio.setMode(mode)
        }
    }

    // MARK: Calming textures

    private var textureSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            Eyebrow(text: "Calming layer")
            Toggle(isOn: $model.settings.letAppChooseCalmTexture) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Let MINDSTRONG choose").font(.system(size: 15, weight: .medium)).foregroundStyle(Theme.textPrimary)
                    Text("Learns from your ratings and how quickly your heart rate settles with each sound.")
                        .font(.system(size: 12)).foregroundStyle(Theme.textSecondary)
                }
            }
            .padding(.bottom, 4)

            let ranking = model.preferences.ranking()
            let recommended = model.preferences.recommendedTexture(fallback: model.settings.calmTexture)
            ForEach(CalmTexture.allCases) { texture in
                let score = ranking.first { $0.texture == texture }?.score ?? 0.5
                let stats = model.preferences.stats(for: texture)
                SelectableCard(selected: selectedTexture == texture) {
                    model.settings.calmTexture = texture
                    model.settings.letAppChooseCalmTexture = false
                    if session.phase == .running { session.changeTexture(texture) } else { audio.setTexture(texture) }
                } content: {
                    HStack(spacing: 14) {
                        Image(systemName: texture.symbol)
                            .font(.system(size: 20, weight: .light))
                            .foregroundStyle(Theme.violet)
                            .frame(width: 30)
                        VStack(alignment: .leading, spacing: 4) {
                            HStack(spacing: 8) {
                                Text(texture.title).font(Theme.headline).foregroundStyle(Theme.textPrimary)
                                if model.settings.letAppChooseCalmTexture && texture == recommended {
                                    Text("NEXT UP")
                                        .font(.system(size: 9, weight: .bold)).tracking(1)
                                        .padding(.horizontal, 6).padding(.vertical, 3)
                                        .background(Capsule().fill(Theme.electric.opacity(0.35)))
                                        .foregroundStyle(Theme.textPrimary)
                                }
                            }
                            Text(texture.subtitle).font(.system(size: 12)).foregroundStyle(Theme.textSecondary)
                            HStack(spacing: 8) {
                                GeometryReader { proxy in
                                    ZStack(alignment: .leading) {
                                        Capsule().fill(Color.white.opacity(0.08))
                                        Capsule().fill(Theme.calmGradient).frame(width: proxy.size.width * score)
                                    }
                                }
                                .frame(height: 4)
                                Text(stats.sessions == 0 ? "untried" : "\(stats.sessions) sessions")
                                    .font(.system(size: 10, weight: .medium))
                                    .foregroundStyle(Theme.textTertiary)
                                    .fixedSize()
                            }
                        }
                    }
                }
            }
        }
    }

    private var selectedTexture: CalmTexture {
        if session.phase == .running { return session.activeTexture }
        return model.nextCalmTexture
    }

    // MARK: Breathing

    private var breathingSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            Eyebrow(text: "Breathing guidance")
            ForEach(BreathingPattern.allCases) { pattern in
                SelectableCard(selected: model.settings.breathingPattern == pattern) {
                    model.settings.breathingPattern = pattern
                } content: {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(pattern.title).font(Theme.headline).foregroundStyle(Theme.textPrimary)
                        Text(pattern.subtitle).font(.system(size: 12)).foregroundStyle(Theme.textSecondary)
                    }
                }
            }
            Toggle(isOn: $model.settings.breathingHaptics) {
                Text("Gentle haptic at each breath change").font(.system(size: 14)).foregroundStyle(Theme.textSecondary)
            }
        }
    }

    // MARK: Sensitivity

    private var sensitivitySection: some View {
        Card {
            Eyebrow(text: "Adaptation sensitivity")
            Picker("Sensitivity", selection: $model.settings.sensitivity) {
                ForEach(Sensitivity.allCases) { Text($0.title).tag($0) }
            }
            .pickerStyle(.segmented)
            Text(sensitivityExplanation)
                .font(.system(size: 12))
                .foregroundStyle(Theme.textSecondary)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private var sensitivityExplanation: String {
        let s = model.settings.sensitivity
        var text = s.explanation + " Calming begins after about \(Int(s.sustainSeconds)) s of sustained elevation; breathing is offered after about \(Format.minutes(s.breathingOfferSeconds))."
        if let baseline = model.baseline {
            text += " For you, that's when your heart rate stays above ≈\(Format.bpm(baseline.elevatedThreshold(s))) bpm."
        }
        text += " Changes apply from your next session."
        return text
    }
}
