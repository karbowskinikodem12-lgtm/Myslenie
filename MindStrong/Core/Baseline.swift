import Foundation

// MARK: - Personal baseline

/// The user's personal resting reference. All adaptive behaviour is expressed relative to it.
struct BaselineProfile: Codable, Equatable {
    /// Typical resting heart rate while sitting still, in bpm.
    var restingBPM: Double
    /// Robust spread of the user's resting heart rate (≈ standard deviation), in bpm.
    var variability: Double
    var updatedAt: Date
    var sampleCount: Int
    /// `true` when estimated on the fly at the start of a session because the user
    /// has not calibrated yet. Provisional baselines are never saved.
    var isProvisional: Bool
    /// Number of calibrations merged into this profile.
    var calibrationCount: Int
    /// Small log of individual calibrations, newest last (for the Calibration screen).
    var history: [CalibrationEntry]

    init(restingBPM: Double,
         variability: Double,
         updatedAt: Date,
         sampleCount: Int,
         isProvisional: Bool = false,
         calibrationCount: Int = 1,
         history: [CalibrationEntry] = []) {
        self.restingBPM = restingBPM
        self.variability = variability
        self.updatedAt = updatedAt
        self.sampleCount = sampleCount
        self.isProvisional = isProvisional
        self.calibrationCount = calibrationCount
        self.history = history
    }

    /// The unit used to measure "how far above resting" someone is. It is the user's own
    /// variability, with a small relative floor so a very steady calibration does not make
    /// the engine hair-trigger.
    var elevationScale: Double {
        max(variability, restingBPM * 0.025, 1.5)
    }

    /// Heart rate above which a *sustained* reading counts as elevated.
    func elevatedThreshold(_ sensitivity: Sensitivity) -> Double {
        restingBPM + sensitivity.elevationUnits * elevationScale
    }

    /// Heart rate below which the user is considered back near their baseline (hysteresis).
    func recoveredThreshold(_ sensitivity: Sensitivity) -> Double {
        restingBPM + sensitivity.elevationUnits * 0.5 * elevationScale
    }

    /// Merge a new calibration into an existing profile. Recent calibrations weigh more,
    /// so the baseline follows slow changes (fitness, season, medication) without jumping.
    static func merging(previous: BaselineProfile?,
                        estimate: BaselineEstimate,
                        at date: Date) -> BaselineProfile {
        let entry = CalibrationEntry(date: date,
                                     restingBPM: estimate.restingBPM,
                                     variability: estimate.variability,
                                     sampleCount: estimate.sampleCount,
                                     quality: estimate.quality)
        guard let previous, !previous.isProvisional else {
            return BaselineProfile(restingBPM: estimate.restingBPM,
                                   variability: estimate.variability,
                                   updatedAt: date,
                                   sampleCount: estimate.sampleCount,
                                   calibrationCount: 1,
                                   history: [entry])
        }
        let ageDays = date.timeIntervalSince(previous.updatedAt) / 86_400
        // Old profiles fade: after ~60 days a new calibration almost fully replaces them.
        let previousWeight = ageDays > 60 ? 0.1 : 0.4
        let qualityWeight = estimate.quality == .low ? 0.5 : 1.0
        let newWeight = (1 - previousWeight) * qualityWeight
        let total = newWeight + previousWeight
        let resting = (estimate.restingBPM * newWeight + previous.restingBPM * previousWeight) / total
        let variability = (estimate.variability * newWeight + previous.variability * previousWeight) / total
        var history = previous.history + [entry]
        if history.count > 30 { history.removeFirst(history.count - 30) }
        return BaselineProfile(restingBPM: resting,
                               variability: variability,
                               updatedAt: date,
                               sampleCount: estimate.sampleCount,
                               calibrationCount: previous.calibrationCount + 1,
                               history: history)
    }

    /// Gentle long-term learning from relaxation sessions: if a session contained a long,
    /// still, well-measured settled period, nudge the resting value 10 % towards it.
    /// Large disagreements are ignored (they suggest a different context, not a new baseline).
    func nudged(towardSettledBPM settled: Double, at date: Date) -> BaselineProfile {
        guard !isProvisional else { return self }
        let relativeDifference = abs(settled - restingBPM) / restingBPM
        guard relativeDifference < 0.12 else { return self }
        var copy = self
        copy.restingBPM = restingBPM * 0.9 + settled * 0.1
        copy.updatedAt = date
        return copy
    }
}

struct CalibrationEntry: Codable, Equatable, Identifiable {
    var id: Date { date }
    var date: Date
    var restingBPM: Double
    var variability: Double
    var sampleCount: Int
    var quality: CalibrationQuality
}

enum CalibrationQuality: String, Codable {
    case high, good, low

    var title: String {
        switch self {
        case .high: return "Excellent"
        case .good: return "Good"
        case .low: return "Usable"
        }
    }
}

struct BaselineEstimate: Equatable {
    var restingBPM: Double
    var variability: Double
    var sampleCount: Int
    var rejectedForMovement: Int
    var rejectedAsOutliers: Int
    var quality: CalibrationQuality

    /// Robust estimate: median + scaled MAD, then the mean of inliers.
    /// Robust statistics stop a single sensor glitch or a cough from skewing the baseline.
    static func estimate(from values: [Double],
                         rejectedForMovement: Int = 0,
                         minimumSamples: Int) -> BaselineEstimate? {
        let plausible = values.filter { HeartRateSample.plausibleRange.contains($0) }
        guard plausible.count >= minimumSamples,
              let median = Stats.median(plausible),
              let mad = Stats.mad(plausible) else { return nil }
        let robustSD = max(1.4826 * mad, 1.0)
        let inliers = plausible.filter { abs($0 - median) <= 3 * robustSD }
        guard inliers.count >= minimumSamples, let mean = Stats.mean(inliers) else { return nil }
        let spread = max(Stats.standardDeviation(inliers) ?? robustSD, 1.0)
        let outliers = plausible.count - inliers.count + (values.count - plausible.count)

        let total = Double(values.count + rejectedForMovement)
        let usableFraction = total > 0 ? Double(inliers.count) / total : 0
        let quality: CalibrationQuality
        if inliers.count >= minimumSamples * 2 && usableFraction > 0.8 && spread < mean * 0.08 {
            quality = .high
        } else if usableFraction > 0.55 {
            quality = .good
        } else {
            quality = .low
        }
        return BaselineEstimate(restingBPM: mean,
                                variability: spread,
                                sampleCount: inliers.count,
                                rejectedForMovement: rejectedForMovement,
                                rejectedAsOutliers: outliers,
                                quality: quality)
    }
}

// MARK: - Calibration session logic

struct CalibrationConfig: Equatable {
    /// Total length of a calibration, including warm-up.
    var duration: TimeInterval = 180
    /// Initial seconds ignored while the heart rate settles after sitting down.
    var warmup: TimeInterval = 30
    /// Minimum number of accepted samples for a valid result.
    var minimumSamples: Int = 12
    /// Movement level (0…1) above which samples are discarded.
    var movementRejectThreshold: Double = 0.3

    static let standard = CalibrationConfig()
}

enum CalibrationOutcome: Equatable {
    case success(BaselineEstimate)
    case insufficientData(acceptedSamples: Int, needed: Int, rejectedForMovement: Int)
}

/// Collects real samples during a quiet sit and turns them into a personal baseline.
final class BaselineCalibrator {
    let config: CalibrationConfig
    let startDate: Date
    private(set) var acceptedValues: [Double] = []
    private(set) var rejectedForMovement = 0
    private(set) var warmupSamples = 0
    private var seenDates = Set<Date>()

    init(config: CalibrationConfig = .standard, startDate: Date) {
        self.config = config
        self.startDate = startDate
    }

    /// Feed a real sample. `movement` is nil when no motion data is available.
    func add(_ sample: HeartRateSample, movement: Double?) {
        guard sample.date >= startDate, sample.isPlausible, !seenDates.contains(sample.date) else { return }
        seenDates.insert(sample.date)
        if sample.date.timeIntervalSince(startDate) < config.warmup {
            warmupSamples += 1
            return
        }
        if let movement, movement > config.movementRejectThreshold {
            rejectedForMovement += 1
            return
        }
        acceptedValues.append(sample.bpm)
    }

    func elapsed(at now: Date) -> TimeInterval { max(0, now.timeIntervalSince(startDate)) }

    func progress(at now: Date) -> Double {
        (elapsed(at: now) / config.duration).clamped(to: 0...1)
    }

    func isInWarmup(at now: Date) -> Bool { elapsed(at: now) < config.warmup }

    func isFinished(at now: Date) -> Bool { elapsed(at: now) >= config.duration }

    func outcome() -> CalibrationOutcome {
        if let estimate = BaselineEstimate.estimate(from: acceptedValues,
                                                    rejectedForMovement: rejectedForMovement,
                                                    minimumSamples: config.minimumSamples) {
            return .success(estimate)
        }
        return .insufficientData(acceptedSamples: acceptedValues.count,
                                 needed: config.minimumSamples,
                                 rejectedForMovement: rejectedForMovement)
    }
}
