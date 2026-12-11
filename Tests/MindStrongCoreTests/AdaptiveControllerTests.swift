import XCTest
@testable import MindStrongCore

/// Drives the adaptive engine with scripted (test-only) heart-rate sequences.
final class AdaptiveControllerTests: XCTestCase {
    let t0 = Date(timeIntervalSince1970: 1_000_000)

    func calibrated(resting: Double = 62, variability: Double = 2.5) -> BaselineProfile {
        BaselineProfile(restingBPM: resting, variability: variability, updatedAt: t0, sampleCount: 40)
    }

    /// Runs the engine for `seconds`, one tick per second, with a sample every `every` seconds.
    @discardableResult
    func run(_ engine: AdaptiveController,
             from start: Double,
             seconds: Int,
             every: Int = 5,
             bpm: (Double) -> Double?,
             movement: Double? = 0) -> [AdaptiveOutput] {
        var outputs: [AdaptiveOutput] = []
        for s in 0..<seconds {
            let t = start + Double(s)
            if s % every == 0, let value = bpm(t) {
                engine.ingest(HeartRateSample(bpm: value, date: t0.addingTimeInterval(t)))
            }
            outputs.append(engine.update(now: t0.addingTimeInterval(t), movement: movement))
        }
        return outputs
    }

    func testNoDataMeansWaitingAndNoAdaptation() {
        let engine = AdaptiveController(baseline: calibrated(), sensitivity: .balanced, startDate: t0)
        let out = run(engine, from: 0, seconds: 120, bpm: { _ in nil })
        XCTAssertEqual(out.last?.state, .waitingForSignal)
        XCTAssertEqual(out.last?.calmLevel, 0)
        XCTAssertNil(out.last?.smoothedBPM)
        XCTAssertNil(out.last?.latestBPM)
    }

    func testSteadyHeartRateKeepsOriginalSoundscape() {
        let engine = AdaptiveController(baseline: calibrated(), sensitivity: .balanced, startDate: t0)
        let out = run(engine, from: 0, seconds: 600, bpm: { t in 62 + sin(t / 7) * 2 })
        XCTAssertEqual(out.last?.state, .steady)
        XCTAssertEqual(out.map(\.calmLevel).max(), 0)
        XCTAssertFalse(out.contains { $0.breathingSuggested })
    }

    func testBriefSpikeIsIgnored() {
        let engine = AdaptiveController(baseline: calibrated(), sensitivity: .balanced, startDate: t0)
        run(engine, from: 0, seconds: 60, bpm: { _ in 62 })
        // A 10-second jump (a cough, a noise) must not trigger calming.
        let spike = run(engine, from: 60, seconds: 10, every: 2, bpm: { _ in 85 })
        let after = run(engine, from: 70, seconds: 120, bpm: { _ in 62 })
        XCTAssertEqual((spike + after).map(\.calmLevel).max(), 0)
        XCTAssertEqual(after.last?.state, .steady)
    }

    func testSustainedElevationFadesInCalmThenOffersBreathingThenRestores() {
        let engine = AdaptiveController(baseline: calibrated(), sensitivity: .balanced, startDate: t0)
        run(engine, from: 0, seconds: 60, bpm: { _ in 62 })

        let elevated = run(engine, from: 60, seconds: 200, bpm: { _ in 80 })
        XCTAssertTrue(elevated.contains { $0.state == .rising })
        XCTAssertEqual(elevated.last?.state, .elevated)
        XCTAssertGreaterThan(elevated.last!.calmLevel, 0.6)
        XCTAssertTrue(elevated.last!.breathingSuggested)
        // Calm level must rise gradually, never jump.
        let steps = zip(elevated.dropFirst(), elevated).map { $0.calmLevel - $1.calmLevel }
        XCTAssertLessThanOrEqual(steps.max() ?? 0, 0.031)

        let recovery = run(engine, from: 260, seconds: 240, bpm: { _ in 62 })
        XCTAssertTrue(recovery.contains { $0.state == .recovering })
        XCTAssertEqual(recovery.last?.state, .steady)
        XCTAssertEqual(recovery.last?.calmLevel ?? 1, 0, accuracy: 0.001)
        XCTAssertFalse(recovery.last!.breathingSuggested)
        let falls = zip(recovery.dropFirst(), recovery).map { $1.calmLevel - $0.calmLevel }
        XCTAssertLessThanOrEqual(falls.max() ?? 0, 0.0121)

        XCTAssertEqual(engine.totals.calmEpisodes, 1)
        XCTAssertEqual(engine.totals.recoveryDurations.count, 1)
        XCTAssertEqual(engine.totals.breathingOffers, 1)
    }

    func testLongElevationRecoversWithoutFlipFlopping() {
        // Regression: after a long elevation the engine used to bounce between
        // .rising and .recovering at baseline and never restore the soundscape.
        let engine = AdaptiveController(baseline: calibrated(), sensitivity: .balanced, startDate: t0)
        run(engine, from: 0, seconds: 60, bpm: { _ in 62 })
        run(engine, from: 60, seconds: 300, bpm: { _ in 82 })
        let recovery = run(engine, from: 360, seconds: 130, bpm: { _ in 62 })
        let firstRecovering = recovery.firstIndex { $0.state == .recovering }!
        let after = recovery[firstRecovering...]
        XCTAssertFalse(after.contains { $0.state == .rising || $0.state == .elevated })
        let levels = after.map(\.calmLevel)
        XCTAssertEqual(levels, levels.sorted(by: >), "calm must fall monotonically while recovering")
        XCTAssertEqual(recovery.last?.state, .steady)
        XCTAssertEqual(recovery.last?.calmLevel ?? 1, 0, accuracy: 0.001)
    }

    func testRenewedSustainedRiseDuringRecoveryResumesCalming() {
        let engine = AdaptiveController(baseline: calibrated(), sensitivity: .balanced, startDate: t0)
        run(engine, from: 0, seconds: 60, bpm: { _ in 62 })
        run(engine, from: 60, seconds: 150, bpm: { _ in 82 })
        let partial = run(engine, from: 210, seconds: 40, bpm: { _ in 62 })
        XCTAssertEqual(partial.last?.state, .recovering)
        let again = run(engine, from: 250, seconds: 60, bpm: { _ in 84 })
        XCTAssertTrue(again.contains { $0.state == .rising })
        XCTAssertGreaterThan(again.last!.calmLevel, partial.last!.calmLevel)
    }

    func testMovementPausesEscalation() {
        let engine = AdaptiveController(baseline: calibrated(), sensitivity: .balanced, startDate: t0)
        run(engine, from: 0, seconds: 60, bpm: { _ in 62 })
        // Walking around: heart rate up, movement high → no calming, no breathing prompt.
        let walking = run(engine, from: 60, seconds: 240, bpm: { _ in 95 }, movement: 0.6)
        XCTAssertEqual(walking.last?.state, .moving)
        XCTAssertEqual(walking.map(\.calmLevel).max(), 0)
        XCTAssertFalse(walking.contains { $0.breathingSuggested })
    }

    func testStaleSignalFreezesInsteadOfGuessing() {
        let engine = AdaptiveController(baseline: calibrated(), sensitivity: .balanced, startDate: t0)
        run(engine, from: 0, seconds: 60, bpm: { _ in 62 })
        let rising = run(engine, from: 60, seconds: 90, bpm: { _ in 80 })
        let levelBeforeLoss = rising.last!.calmLevel
        XCTAssertGreaterThan(levelBeforeLoss, 0)
        let lost = run(engine, from: 150, seconds: 120, bpm: { _ in nil })
        XCTAssertEqual(lost.last?.state, .signalLost)
        // Held, not escalated and not dropped.
        let tail = lost.suffix(80).map(\.calmLevel)
        XCTAssertEqual(tail.max()!, tail.min()!, accuracy: 0.0001)
        XCTAssertLessThanOrEqual(tail.max()!, levelBeforeLoss + 0.6)
    }

    func testProvisionalBaselineIsLearnedWithoutCalibration() {
        let engine = AdaptiveController(baseline: nil, sensitivity: .balanced, startDate: t0)
        let first = run(engine, from: 0, seconds: 85, bpm: { _ in 70 })
        XCTAssertEqual(first.last?.state, .settling)
        let next = run(engine, from: 85, seconds: 30, bpm: { _ in 70 })
        XCTAssertEqual(next.last?.state, .steady)
        XCTAssertEqual(next.last?.baseline?.isProvisional, true)
        XCTAssertEqual(next.last?.baseline?.restingBPM ?? 0, 70, accuracy: 0.5)
    }

    func testThresholdsArePersonalNotUniversal() {
        // The same 78 bpm is "elevated" for someone resting at 58 but "steady" for someone at 74.
        let low = AdaptiveController(baseline: calibrated(resting: 58, variability: 2), sensitivity: .balanced, startDate: t0)
        let high = AdaptiveController(baseline: calibrated(resting: 74, variability: 3), sensitivity: .balanced, startDate: t0)
        let a = run(low, from: 0, seconds: 300, bpm: { _ in 78 })
        let b = run(high, from: 0, seconds: 300, bpm: { _ in 78 })
        XCTAssertGreaterThan(a.last!.calmLevel, 0.3)
        XCTAssertEqual(b.last!.calmLevel, 0)
    }

    func testDismissedBreathingIsNotRepeatedImmediately() {
        let engine = AdaptiveController(baseline: calibrated(), sensitivity: .responsive, startDate: t0)
        run(engine, from: 0, seconds: 30, bpm: { _ in 62 })
        let up = run(engine, from: 30, seconds: 150, bpm: { _ in 82 })
        XCTAssertTrue(up.last!.breathingSuggested)
        engine.dismissBreathingSuggestion(at: t0.addingTimeInterval(180))
        let stillUp = run(engine, from: 180, seconds: 120, bpm: { _ in 82 })
        XCTAssertFalse(stillUp.contains { $0.breathingSuggested })
    }

    func testImplausibleSamplesAreRejected() {
        let engine = AdaptiveController(baseline: calibrated(), sensitivity: .balanced, startDate: t0)
        engine.ingest(HeartRateSample(bpm: 0, date: t0))
        engine.ingest(HeartRateSample(bpm: 400, date: t0.addingTimeInterval(1)))
        let out = engine.update(now: t0.addingTimeInterval(2), movement: nil)
        XCTAssertEqual(out.state, .waitingForSignal)
    }
}
