import Foundation

// MARK: - Adaptive engine
//
// Turns a stream of *real* heart-rate samples (plus an optional movement level) into
// a calm level for the soundscape. Design principles:
//
//  • Personal: every threshold is derived from the user's own baseline and variability.
//  • Sustained, not reactive: brief spikes are ignored; only persistent changes matter.
//  • Movement-aware: when the user is moving, a higher heart rate is expected and is
//    not treated as a sign of tension, so the engine holds rather than escalates.
//  • Honest: with no fresh data the engine freezes and says so. It never invents data.
//  • Humble: heart rate reflects physiological arousal (exercise, caffeine, posture,
//    excitement, illness…). It does not reveal thoughts or emotions, and the copy in the
//    app never claims otherwise.

enum AdaptiveState: String, Codable, Equatable {
    /// No heart-rate sample has arrived yet in this session.
    case waitingForSignal
    /// Samples arrived earlier but none recently; the soundscape is held as it is.
    case signalLost
    /// Learning a provisional baseline (no calibration yet) or letting the body settle.
    case settling
    /// Heart rate near the user's personal baseline.
    case steady
    /// Sustained rise above the personal range; calmer sounds are fading in.
    case rising
    /// Elevation has persisted for a while; gentle breathing guidance is offered.
    case elevated
    /// Heart rate is returning towards baseline; the original soundscape returns slowly.
    case recovering
    /// Movement detected; changes in heart rate are probably physical, so we hold.
    case moving

    var title: String {
        switch self {
        case .waitingForSignal: return "Waiting for heart rate"
        case .signalLost: return "Signal paused"
        case .settling: return "Settling in"
        case .steady: return "Steady"
        case .rising: return "Softening the sound"
        case .elevated: return "Sustained elevation"
        case .recovering: return "Returning to baseline"
        case .moving: return "Movement detected"
        }
    }

    var detail: String {
        switch self {
        case .waitingForSignal:
            return "Sound is playing normally. Adaptation starts once real heart-rate data arrives."
        case .signalLost:
            return "No recent heart-rate data. The soundscape is held steady until data returns."
        case .settling:
            return "Getting a sense of your heart rate right now. Just breathe naturally."
        case .steady:
            return "Your heart rate is within your usual resting range."
        case .rising:
            return "Your heart rate has stayed above your usual range, so calmer layers are fading in."
        case .elevated:
            return "Your heart rate has been raised for a while. Slow breathing may help, if you'd like."
        case .recovering:
            return "Heart rate is easing back. The original soundscape is gradually returning."
        case .moving:
            return "You seem to be moving, which naturally raises heart rate. Adaptation is paused."
        }
    }
}

struct AdaptiveConfig: Equatable {
    /// Time constant of the heart-rate smoother, seconds.
    var smoothingTau: Double = 8
    /// Samples older than this are considered stale.
    var staleAfter: Double = 20
    /// Without a calibrated baseline, the first seconds are used to estimate one.
    var provisionalWindow: Double = 90
    var provisionalMinimumSamples: Int = 6
    /// Settling time at session start when a calibrated baseline exists.
    var settleSeconds: Double = 20
    /// Seconds for calm sounds to reach full strength after an elevation is confirmed.
    var calmRampSeconds: Double = 60
    /// Seconds below the recovered threshold before recovery starts.
    var recoveryConfirmSeconds: Double = 10
    /// Seconds over which the original soundscape returns after recovery.
    var restoreSeconds: Double = 90
    /// Movement (0…1) above which the user is considered moving.
    var movementThreshold: Double = 0.3
    /// Heart rate stays up for a while after moving; hold this long after movement stops.
    var movementGraceSeconds: Double = 45
    /// Maximum change of the output calm level per second (rise / fall).
    var calmRiseRate: Double = 0.03
    var calmFallRate: Double = 0.012
    /// After the user dismisses breathing guidance, do not offer it again for this long.
    var breathingCooldown: Double = 300

    static let standard = AdaptiveConfig()
}

struct AdaptiveOutput: Equatable {
    var state: AdaptiveState
    /// Smoothed heart rate, nil when there has never been data.
    var smoothedBPM: Double?
    /// Most recent raw sample value.
    var latestBPM: Double?
    /// Age of the most recent sample in seconds.
    var sampleAge: Double?
    /// 0 = original soundscape, 1 = fully calm soundscape.
    var calmLevel: Double
    /// `true` while gentle breathing guidance should be *offered* (never forced).
    var breathingSuggested: Bool
    /// How far above resting the smoothed heart rate is, in personal variability units.
    var elevationUnits: Double?
    var baseline: BaselineProfile?

    static let initial = AdaptiveOutput(state: .waitingForSignal, smoothedBPM: nil, latestBPM: nil,
                                        sampleAge: nil, calmLevel: 0, breathingSuggested: false,
                                        elevationUnits: nil, baseline: nil)
}

/// Running totals used for the session summary and preference learning.
struct AdaptiveTotals: Equatable {
    var secondsWithSignal: Double = 0
    var secondsWithoutSignal: Double = 0
    var secondsElevated: Double = 0
    var secondsMoving: Double = 0
    var calmEpisodes: Int = 0
    /// Seconds from the start of each calm episode until the heart rate was back near baseline.
    var recoveryDurations: [Double] = []
    var breathingOffers: Int = 0
}

final class AdaptiveController {
    let config: AdaptiveConfig
    var sensitivity: Sensitivity
    private(set) var baseline: BaselineProfile?
    private(set) var totals = AdaptiveTotals()

    private let startDate: Date
    private var lastTick: Date?
    private var lastSample: HeartRateSample?
    private var smoothed: Double?
    private var provisionalValues: [Double] = []

    private var phase: AdaptiveState = .waitingForSignal
    private var aboveSeconds: Double = 0
    private var belowSeconds: Double = 0
    private var calmTarget: Double = 0
    private var calmLevel: Double = 0
    private var recoveryStartLevel: Double = 0
    private var recoverySeconds: Double = 0
    private var episodeStart: Date?
    private var episodeRecovered = false
    private var lastMovementAt: Date?
    private var breathingSuggested = false
    private var breathingOfferedThisEpisode = false
    private var breathingDismissedAt: Date?

    init(baseline: BaselineProfile?,
         sensitivity: Sensitivity,
         config: AdaptiveConfig = .standard,
         startDate: Date) {
        self.baseline = baseline
        self.sensitivity = sensitivity
        self.config = config
        self.startDate = startDate
    }

    // MARK: Inputs

    /// Feed a real heart-rate sample. Older or duplicate samples are ignored.
    func ingest(_ sample: HeartRateSample) {
        guard sample.isPlausible else { return }
        if let last = lastSample, sample.date <= last.date { return }
        if let current = smoothed, let last = lastSample {
            let gap = max(0.5, sample.date.timeIntervalSince(last.date))
            let alpha = 1 - exp(-gap / config.smoothingTau)
            smoothed = current + alpha * (sample.bpm - current)
        } else {
            smoothed = sample.bpm
        }
        lastSample = sample
        if baseline == nil || baseline?.isProvisional == true,
           sample.date.timeIntervalSince(startDate) <= config.provisionalWindow * 2 {
            provisionalValues.append(sample.bpm)
        }
    }

    /// The user turned down the breathing offer.
    func dismissBreathingSuggestion(at date: Date) {
        breathingSuggested = false
        breathingDismissedAt = date
    }

    /// The user accepted the breathing offer (the session starts the guide).
    func acceptBreathingSuggestion() {
        breathingSuggested = false
    }

    // MARK: Tick

    /// Advance the engine. Call about once per second.
    @discardableResult
    func update(now: Date, movement: Double?) -> AdaptiveOutput {
        let dt = lastTick.map { now.timeIntervalSince($0).clamped(to: 0...5) } ?? 0
        lastTick = now

        // 1. Movement
        if let movement, movement >= config.movementThreshold {
            lastMovementAt = now
        }
        let isMoving = lastMovementAt.map { now.timeIntervalSince($0) < config.movementGraceSeconds } ?? false

        // 2. Signal freshness
        guard let sample = lastSample, let smoothedBPM = smoothed else {
            totals.secondsWithoutSignal += dt
            phase = .waitingForSignal
            return makeOutput(now: now, moving: isMoving)
        }
        let age = now.timeIntervalSince(sample.date)
        if age > config.staleAfter {
            // Freeze: hold the current soundscape, do not accumulate evidence.
            totals.secondsWithoutSignal += dt
            phase = .signalLost
            return makeOutput(now: now, moving: isMoving)
        }
        totals.secondsWithSignal += dt
        if isMoving { totals.secondsMoving += dt }

        // 3. Baseline (calibrated or provisional)
        let elapsed = now.timeIntervalSince(startDate)
        if baseline == nil || baseline?.isProvisional == true {
            if baseline == nil {
                if elapsed >= config.provisionalWindow,
                   let estimate = BaselineEstimate.estimate(from: provisionalValues,
                                                            minimumSamples: config.provisionalMinimumSamples) {
                    baseline = BaselineProfile(restingBPM: estimate.restingBPM,
                                               variability: estimate.variability,
                                               updatedAt: now,
                                               sampleCount: estimate.sampleCount,
                                               isProvisional: true,
                                               calibrationCount: 0)
                } else {
                    phase = .settling
                    return makeOutput(now: now, moving: isMoving)
                }
            }
        } else if elapsed < config.settleSeconds {
            phase = .settling
            return makeOutput(now: now, moving: isMoving)
        }
        guard let baseline else { return makeOutput(now: now, moving: isMoving) }

        let elevatedThreshold = baseline.elevatedThreshold(sensitivity)
        let recoveredThreshold = baseline.recoveredThreshold(sensitivity)
        let isAbove = smoothedBPM > elevatedThreshold
        let isBelowRecovered = smoothedBPM < recoveredThreshold
        if isAbove { totals.secondsElevated += dt }

        // 4. Movement holds the engine: never escalate because of exercise.
        // The calm level is held exactly where it is; evidence collection pauses.
        if isMoving {
            phase = .moving
            aboveSeconds = max(0, aboveSeconds - dt)
            breathingSuggested = false
            return makeOutput(now: now, moving: true)
        }
        if phase == .moving || phase == .settling || phase == .waitingForSignal || phase == .signalLost {
            phase = calmLevel > 0.01 ? .recovering : .steady
            if phase == .recovering {
                recoveryStartLevel = calmLevel
                recoverySeconds = 0
                aboveSeconds = 0
            }
        }

        // 5. Evidence accumulation with hysteresis
        if isAbove {
            aboveSeconds += dt
            belowSeconds = 0
        } else if isBelowRecovered {
            belowSeconds += dt
            aboveSeconds = max(0, aboveSeconds - dt * 2)
        } else {
            // In-between band: slowly forget, but do not count as recovered.
            aboveSeconds = max(0, aboveSeconds - dt * 0.5)
            belowSeconds = max(0, belowSeconds - dt)
        }

        let excessUnits = (smoothedBPM - elevatedThreshold) / baseline.elevationScale
        let intensity = 0.5 + 0.5 * (excessUnits / 3).clamped(to: 0...1)

        // 6. Phase machine
        switch phase {
        case .steady:
            if aboveSeconds >= sensitivity.sustainSeconds {
                phase = .rising
                startEpisode(now: now)
            }
        case .rising, .elevated:
            let ramp = ((aboveSeconds - sensitivity.sustainSeconds) / config.calmRampSeconds).clamped(to: 0...1)
            calmTarget = max(calmTarget, min(1, max(ramp, 0.15) * intensity))
            if phase == .rising && aboveSeconds >= sensitivity.breathingOfferSeconds {
                phase = .elevated
                offerBreathingIfAllowed(now: now)
            }
            if belowSeconds >= config.recoveryConfirmSeconds {
                markRecovered(now: now)
                phase = .recovering
                recoveryStartLevel = max(calmLevel, calmTarget)
                recoverySeconds = 0
                breathingSuggested = false
                // The elevation evidence has been "used up": a new rise must be sustained
                // again before calming resumes (prevents rising/recovering flip-flops).
                aboveSeconds = 0
            }
        case .recovering:
            recoverySeconds += dt
            if aboveSeconds >= sensitivity.sustainSeconds / 2 {
                // Rose again before fully restoring: pick the calming back up, continuing
                // the ramp from the current level instead of starting from zero.
                phase = .rising
                calmTarget = calmLevel
                aboveSeconds = sensitivity.sustainSeconds + calmLevel * config.calmRampSeconds
                if episodeStart == nil { startEpisode(now: now) }
            } else {
                let fraction = (recoverySeconds / config.restoreSeconds).clamped(to: 0...1)
                calmTarget = recoveryStartLevel * (1 - fraction)
                if fraction >= 1 && calmLevel < 0.01 {
                    phase = .steady
                    episodeStart = nil
                    breathingOfferedThisEpisode = false
                }
            }
        default:
            break
        }

        // 7. Slew-limited output level for smooth audio transitions
        if calmTarget > calmLevel {
            calmLevel = min(calmTarget, calmLevel + config.calmRiseRate * dt)
        } else {
            calmLevel = max(calmTarget, calmLevel - config.calmFallRate * dt)
        }

        return makeOutput(now: now, moving: false)
    }

    // MARK: Helpers

    private func startEpisode(now: Date) {
        episodeStart = now
        episodeRecovered = false
        breathingOfferedThisEpisode = false
        totals.calmEpisodes += 1
    }

    private func markRecovered(now: Date) {
        if let start = episodeStart, !episodeRecovered {
            totals.recoveryDurations.append(now.timeIntervalSince(start))
            episodeRecovered = true
        }
    }

    private func offerBreathingIfAllowed(now: Date) {
        guard !breathingOfferedThisEpisode else { return }
        if let dismissed = breathingDismissedAt, now.timeIntervalSince(dismissed) < config.breathingCooldown {
            return
        }
        breathingOfferedThisEpisode = true
        breathingSuggested = true
        totals.breathingOffers += 1
    }

    private func makeOutput(now: Date, moving: Bool) -> AdaptiveOutput {
        let units: Double?
        if let smoothed, let baseline {
            units = (smoothed - baseline.restingBPM) / baseline.elevationScale
        } else {
            units = nil
        }
        return AdaptiveOutput(state: phase,
                              smoothedBPM: smoothed,
                              latestBPM: lastSample?.bpm,
                              sampleAge: lastSample.map { now.timeIntervalSince($0.date) },
                              calmLevel: calmLevel,
                              breathingSuggested: breathingSuggested,
                              elevationUnits: units,
                              baseline: baseline)
    }
}
