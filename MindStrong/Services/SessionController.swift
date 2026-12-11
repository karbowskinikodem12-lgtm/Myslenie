import Foundation
import Combine
import UIKit

/// Runs a relaxation session: audio + live heart rate + movement → adaptive engine → audio.
@MainActor
final class SessionController: ObservableObject {
    enum Phase: Equatable { case idle, starting, running, finishing }

    weak var model: AppModel?

    @Published private(set) var phase: Phase = .idle
    /// Controls the full-screen session view (stays up to show the summary).
    @Published var isPresented = false
    @Published private(set) var output: AdaptiveOutput = .initial
    @Published private(set) var startedAt: Date?
    @Published private(set) var elapsed: TimeInterval = 0
    @Published private(set) var plannedDuration: TimeInterval?
    @Published private(set) var activeMode: SoundMode = .ocean
    @Published private(set) var activeTexture: CalmTexture = .warmPad
    @Published private(set) var breathingActive = false
    @Published private(set) var breathingStartedAt: Date?
    @Published private(set) var liveSeries: [SeriesPoint] = []
    /// Why live heart rate is unavailable in this session, if it is.
    @Published private(set) var heartRateIssue: String?
    @Published private(set) var audioIssue: String?
    /// The finished session, shown as a summary.
    @Published private(set) var completedRecord: SessionRecord?

    private var controller: AdaptiveController?
    private var recorder: SessionRecorder?
    private var sampleSubscription: AnyCancellable?
    private var tickTask: Task<Void, Never>?
    private var breathTask: Task<Void, Never>?
    private var lastTick: Date?
    private var lastBreathStage: BreathStage?
    private let haptics = UIImpactFeedbackGenerator(style: .soft)

    var remaining: TimeInterval? {
        plannedDuration.map { max(0, $0 - elapsed) }
    }

    // MARK: Start

    func start() async {
        guard phase == .idle, let model, !model.calibration.isRunning else { return }
        phase = .starting
        isPresented = true
        completedRecord = nil
        heartRateIssue = nil
        audioIssue = nil
        liveSeries = []
        output = .initial
        elapsed = 0

        let settings = model.settings
        activeMode = settings.soundMode
        activeTexture = model.nextCalmTexture
        plannedDuration = settings.sessionMinutes > 0 ? TimeInterval(settings.sessionMinutes * 60) : nil

        let now = Date()
        startedAt = now
        lastTick = now
        controller = AdaptiveController(baseline: model.baseline, sensitivity: settings.sensitivity, startDate: now)
        recorder = SessionRecorder(startedAt: now)

        // 1. Sound starts immediately — the experience works even without heart-rate data.
        do {
            try model.audio.start(mode: activeMode, texture: activeTexture, volume: settings.volume)
        } catch {
            audioIssue = model.audio.lastError
        }

        // 2. Live heart rate through a HealthKit workout session.
        sampleSubscription = model.health.samples.sink { [weak self] sample in
            self?.receive(sample)
        }
        do {
            try await model.health.startLiveHeartRate()
        } catch {
            heartRateIssue = error.localizedDescription
        }
        // The user may have ended the session while heart rate was connecting.
        guard phase == .starting else {
            if model.calibration.isRunning == false { await model.health.stopLiveHeartRate(save: false) }
            return
        }

        // 3. Movement awareness.
        model.headphones.startMotion(useHeadphones: settings.useHeadphoneMotion)

        phase = .running
        tickTask = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 1_000_000_000)
                self?.tick()
            }
        }
    }

    // MARK: Running

    private func receive(_ sample: HeartRateSample) {
        guard phase == .running || phase == .starting else { return }
        controller?.ingest(sample)
        recorder?.record(sample)
        if let series = recorder?.currentSeries, series.count != liveSeries.count {
            liveSeries = series
        }
    }

    private func tick() {
        guard phase == .running, let model, let controller, let startedAt else { return }
        let now = Date()
        let dt = lastTick.map { now.timeIntervalSince($0) } ?? 1
        lastTick = now
        let movement = model.headphones.movementLevel
        let newOutput = controller.update(now: now, movement: movement)
        output = newOutput
        recorder?.tick(dt: dt, output: newOutput, breathingActive: breathingActive)
        model.audio.setCalm(newOutput.calmLevel)
        elapsed = now.timeIntervalSince(startedAt)
        if let plannedDuration, elapsed >= plannedDuration {
            Task { await self.finish() }
        }
    }

    func changeMode(_ mode: SoundMode) {
        activeMode = mode
        model?.audio.setMode(mode)
        model?.settings.soundMode = mode
    }

    func changeTexture(_ texture: CalmTexture) {
        activeTexture = texture
        model?.audio.setTexture(texture)
    }

    func setVolume(_ volume: Double) {
        model?.audio.setVolume(volume)
        model?.settings.volume = volume
    }

    // MARK: Breathing guidance (always optional)

    func startBreathing() {
        guard phase == .running, !breathingActive, let model else { return }
        controller?.acceptBreathingSuggestion()
        breathingActive = true
        let start = Date()
        breathingStartedAt = start
        lastBreathStage = nil
        model.audio.setBreathGuide(enabled: true)
        haptics.prepare()
        breathTask = Task { [weak self] in
            while !Task.isCancelled {
                self?.updateBreath(start: start)
                try? await Task.sleep(nanoseconds: 50_000_000)
            }
        }
        output.breathingSuggested = false
    }

    func stopBreathing() {
        breathTask?.cancel()
        breathTask = nil
        breathingActive = false
        breathingStartedAt = nil
        model?.audio.setBreathGuide(enabled: false)
        model?.audio.setBreathEnvelope(0)
    }

    func dismissBreathingSuggestion() {
        controller?.dismissBreathingSuggestion(at: Date())
        output.breathingSuggested = false
    }

    private func updateBreath(start: Date) {
        guard let model else { return }
        let phase = model.settings.breathingPattern.phase(atElapsed: Date().timeIntervalSince(start))
        model.audio.setBreathEnvelope(phase.envelope)
        if phase.stage != lastBreathStage {
            if lastBreathStage != nil, model.settings.breathingHaptics {
                haptics.impactOccurred(intensity: phase.stage == .inhale ? 0.7 : 0.4)
            }
            lastBreathStage = phase.stage
        }
    }

    // MARK: Finish

    func finish() async {
        guard phase == .running || phase == .starting, let model else { return }
        phase = .finishing
        tickTask?.cancel()
        tickTask = nil
        stopBreathing()
        sampleSubscription = nil

        let end = Date()
        let record = recorder?.finish(at: end,
                                      mode: activeMode,
                                      texture: activeTexture,
                                      baseline: controller?.baseline,
                                      totals: controller?.totals ?? AdaptiveTotals())
        model.audio.stop()
        model.headphones.stopMotion()
        let longEnough = (record?.duration ?? 0) >= 30
        await model.health.stopLiveHeartRate(save: model.settings.saveSessionsToHealth && longEnough)

        if let record, longEnough {
            model.addSession(record, settledBPM: recorder?.settledBPM)
            completedRecord = record
        } else {
            isPresented = false
        }
        controller = nil
        recorder = nil
        phase = .idle
    }

    func rateCompleted(_ rating: SessionRating) {
        guard let record = completedRecord else { return }
        model?.rate(sessionID: record.id, rating: rating)
        completedRecord?.rating = rating
    }

    func closeSummary() {
        isPresented = false
        completedRecord = nil
    }
}
