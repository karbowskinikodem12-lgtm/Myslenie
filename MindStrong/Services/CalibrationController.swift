import Foundation
import Combine

/// Runs a quiet, still calibration to learn the user's personal resting baseline.
@MainActor
final class CalibrationController: ObservableObject {
    enum Phase: Equatable {
        case idle
        case starting
        case running
        case finished(CalibrationOutcome)
        case failed(String)
    }

    weak var model: AppModel?

    @Published private(set) var phase: Phase = .idle
    @Published private(set) var progress: Double = 0
    @Published private(set) var secondsRemaining: Int = 0
    @Published private(set) var inWarmup = true
    @Published private(set) var acceptedSamples = 0
    @Published private(set) var rejectedForMovement = 0
    @Published private(set) var latestBPM: Double?
    @Published private(set) var latestSampleDate: Date?

    private var calibrator: BaselineCalibrator?
    private var subscription: AnyCancellable?
    private var tickTask: Task<Void, Never>?
    let config = CalibrationConfig.standard

    var isRunning: Bool { phase == .starting || phase == .running }

    func start() async {
        guard !isRunning, let model, model.session.phase == .idle else { return }
        phase = .starting
        progress = 0
        acceptedSamples = 0
        rejectedForMovement = 0
        latestBPM = nil
        latestSampleDate = nil
        inWarmup = true

        subscription = model.health.samples.sink { [weak self] sample in
            self?.receive(sample)
        }
        do {
            try await model.health.startLiveHeartRate()
        } catch {
            subscription = nil
            phase = .failed(error.localizedDescription)
            return
        }
        // Cancelled while heart rate was connecting.
        guard phase == .starting else {
            subscription = nil
            await model.health.stopLiveHeartRate(save: false)
            return
        }
        model.headphones.startMotion(useHeadphones: model.settings.useHeadphoneMotion)
        calibrator = BaselineCalibrator(config: config, startDate: Date())
        phase = .running
        tickTask = Task { [weak self] in
            while !Task.isCancelled {
                self?.tick()
                try? await Task.sleep(nanoseconds: 500_000_000)
            }
        }
    }

    func cancel() async {
        guard isRunning else { return }
        await teardown()
        phase = .idle
    }

    func reset() {
        if !isRunning { phase = .idle }
    }

    private func receive(_ sample: HeartRateSample) {
        guard phase == .running, let calibrator else { return }
        latestBPM = sample.bpm
        latestSampleDate = sample.date
        calibrator.add(sample, movement: model?.headphones.movementLevel)
        acceptedSamples = calibrator.acceptedValues.count
        rejectedForMovement = calibrator.rejectedForMovement
    }

    private func tick() {
        guard phase == .running, let calibrator else { return }
        let now = Date()
        progress = calibrator.progress(at: now)
        inWarmup = calibrator.isInWarmup(at: now)
        secondsRemaining = Int((config.duration - calibrator.elapsed(at: now)).rounded(.up))
        if calibrator.isFinished(at: now) {
            let outcome = calibrator.outcome()
            self.calibrator = nil   // stop further ticks from finishing twice
            Task {
                await self.teardown()
                if case .success(let estimate) = outcome {
                    self.model?.applyCalibration(estimate)
                }
                self.phase = .finished(outcome)
            }
        }
    }

    private func teardown() async {
        tickTask?.cancel()
        tickTask = nil
        subscription = nil
        calibrator = nil
        model?.headphones.stopMotion()
        // Calibrations are never saved to Apple Health as workouts.
        await model?.health.stopLiveHeartRate(save: false)
    }
}
