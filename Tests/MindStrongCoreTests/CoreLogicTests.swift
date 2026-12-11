import XCTest
@testable import MindStrongCore

final class CalibrationTests: XCTestCase {
    let t0 = Date(timeIntervalSince1970: 2_000_000)

    func testRobustEstimateIgnoresGlitches() {
        var values = (0..<40).map { 60 + Double($0 % 5) - 2 }   // 58…62
        values += [140, 25, 160]                                  // glitches
        let estimate = BaselineEstimate.estimate(from: values, minimumSamples: 12)
        XCTAssertNotNil(estimate)
        XCTAssertEqual(estimate!.restingBPM, 60, accuracy: 0.5)
        XCTAssertLessThan(estimate!.variability, 3)
        XCTAssertEqual(estimate!.rejectedAsOutliers, 3)
    }

    func testCalibratorSkipsWarmupAndMovement() {
        let calibrator = BaselineCalibrator(startDate: t0)
        for s in stride(from: 0, to: 180, by: 5) {
            let moving = (100..<130).contains(s)
            calibrator.add(HeartRateSample(bpm: s < 30 ? 90 : 64, date: t0.addingTimeInterval(Double(s))),
                           movement: moving ? 0.8 : 0.05)
        }
        XCTAssertEqual(calibrator.warmupSamples, 6)
        XCTAssertEqual(calibrator.rejectedForMovement, 6)
        guard case .success(let estimate) = calibrator.outcome() else { return XCTFail("expected success") }
        XCTAssertEqual(estimate.restingBPM, 64, accuracy: 0.01)
        XCTAssertTrue(calibrator.isFinished(at: t0.addingTimeInterval(180)))
    }

    func testCalibratorReportsInsufficientDataHonestly() {
        let calibrator = BaselineCalibrator(startDate: t0)
        for s in [40, 60, 80] {
            calibrator.add(HeartRateSample(bpm: 63, date: t0.addingTimeInterval(Double(s))), movement: nil)
        }
        XCTAssertEqual(calibrator.outcome(), .insufficientData(acceptedSamples: 3, needed: 12, rejectedForMovement: 0))
    }

    func testRecalibrationBlendsWithPreviousBaseline() {
        let first = BaselineProfile.merging(previous: nil,
                                            estimate: BaselineEstimate(restingBPM: 60, variability: 2, sampleCount: 30,
                                                                       rejectedForMovement: 0, rejectedAsOutliers: 0, quality: .high),
                                            at: t0)
        let second = BaselineProfile.merging(previous: first,
                                             estimate: BaselineEstimate(restingBPM: 70, variability: 4, sampleCount: 30,
                                                                        rejectedForMovement: 0, rejectedAsOutliers: 0, quality: .high),
                                             at: t0.addingTimeInterval(86_400))
        XCTAssertEqual(second.restingBPM, 66, accuracy: 0.01)
        XCTAssertEqual(second.calibrationCount, 2)
        XCTAssertEqual(second.history.count, 2)
        XCTAssertGreaterThan(second.elevatedThreshold(.gentle), second.elevatedThreshold(.responsive))
    }

    func testSessionNudgeIsSmallAndIgnoresOutliers() {
        let profile = BaselineProfile(restingBPM: 60, variability: 2, updatedAt: t0, sampleCount: 30)
        XCTAssertEqual(profile.nudged(towardSettledBPM: 58, at: t0).restingBPM, 59.8, accuracy: 0.001)
        XCTAssertEqual(profile.nudged(towardSettledBPM: 80, at: t0).restingBPM, 60)
    }
}

final class BreathingTests: XCTestCase {
    func testLongExhalePhases() {
        let p = BreathingPattern.longExhale
        XCTAssertEqual(p.cycleLength, 10)
        XCTAssertEqual(p.phase(atElapsed: 0).stage, .inhale)
        XCTAssertEqual(p.phase(atElapsed: 0).envelope, 0, accuracy: 1e-9)
        XCTAssertEqual(p.phase(atElapsed: 4).stage, .exhale)
        XCTAssertEqual(p.phase(atElapsed: 4).envelope, 1, accuracy: 1e-9)
        XCTAssertEqual(p.phase(atElapsed: 7).stage, .exhale)
        XCTAssertEqual(p.phase(atElapsed: 25).cycle, 2)
    }

    func testBoxHolds() {
        let p = BreathingPattern.box
        XCTAssertEqual(p.phase(atElapsed: 5).stage, .holdIn)
        XCTAssertEqual(p.phase(atElapsed: 13).stage, .holdOut)
        XCTAssertEqual(p.phase(atElapsed: 13).envelope, 0)
    }
}

final class PreferenceTests: XCTestCase {
    func session(_ texture: CalmTexture, recoveries: [Double]) -> SessionRecord {
        SessionRecord(id: UUID(), startedAt: Date(), endedAt: Date().addingTimeInterval(600), soundMode: .ocean,
                      calmTexture: texture, baselineBPM: 60, baselineWasProvisional: false, heartRateSeries: [],
                      signalCoverage: 1, secondsElevated: 0, secondsMoving: 0, calmEpisodes: recoveries.count,
                      recoveryDurations: recoveries, breathingSeconds: 0, rating: nil)
    }

    func testExploresUntriedTexturesFirst() {
        var prefs = SoundPreferences()
        XCTAssertEqual(prefs.recommendedTexture(fallback: .warmPad), .warmPad)
        prefs.learn(from: session(.warmPad, recoveries: [60]))
        prefs.learn(from: session(.warmPad, recoveries: [60]))
        XCTAssertNotEqual(prefs.recommendedTexture(fallback: .warmPad), .warmPad)
    }

    func testRatingsAndRecoveryDriveRecommendation() {
        var prefs = SoundPreferences()
        for texture in CalmTexture.allCases {
            prefs.learn(from: session(texture, recoveries: [150, 160]))
            prefs.learn(from: session(texture, recoveries: [150, 160]))
        }
        prefs.learn(from: session(.singingBowls, recoveries: [40, 50, 45]))
        prefs.applyRating(.helped, previous: nil, texture: .singingBowls)
        prefs.applyRating(.helped, previous: nil, texture: .singingBowls)
        prefs.applyRating(.notHelpful, previous: nil, texture: .softHush)
        XCTAssertEqual(prefs.recommendedTexture(fallback: .warmPad), .singingBowls)
        XCTAssertEqual(prefs.ranking().last?.texture, .softHush)

        // Changing a rating replaces the earlier vote rather than adding to it.
        prefs.applyRating(.helped, previous: .notHelpful, texture: .softHush)
        XCTAssertEqual(prefs.stats(for: .softHush).notHelpfulVotes, 0)
        XCTAssertEqual(prefs.stats(for: .softHush).helpedVotes, 1)
    }
}

final class ProgressTests: XCTestCase {
    func testStreakAndWeek() {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "UTC")!
        let now = Date(timeIntervalSince1970: 1_765_400_000) // a fixed day
        func session(daysAgo: Int, minutes: Double) -> SessionRecord {
            let start = calendar.date(byAdding: .day, value: -daysAgo, to: now)!
            return SessionRecord(id: UUID(), startedAt: start, endedAt: start.addingTimeInterval(minutes * 60),
                                 soundMode: .rain, calmTexture: .warmPad, baselineBPM: nil, baselineWasProvisional: true,
                                 heartRateSeries: [], signalCoverage: 0, secondsElevated: 0, secondsMoving: 0,
                                 calmEpisodes: 0, recoveryDurations: [], breathingSeconds: 0, rating: nil)
        }
        let summary = ProgressSummary.make(from: [session(daysAgo: 0, minutes: 10),
                                                  session(daysAgo: 1, minutes: 5),
                                                  session(daysAgo: 2, minutes: 8),
                                                  session(daysAgo: 5, minutes: 12)],
                                           now: now, calendar: calendar)
        XCTAssertEqual(summary.totalSessions, 4)
        XCTAssertEqual(summary.totalMinutes, 35, accuracy: 0.001)
        XCTAssertEqual(summary.currentStreakDays, 3)
        XCTAssertEqual(summary.lastSevenDays.count, 7)
        XCTAssertEqual(summary.lastSevenDays.last?.minutes ?? 0, 10, accuracy: 0.001)
    }

    func testSettleDeltaRequiresEnoughData() {
        let start = Date()
        let series = stride(from: 0.0, through: 600, by: 5).map { SeriesPoint(t: $0, bpm: 72 - $0 / 60) }
        var record = SessionRecord(id: UUID(), startedAt: start, endedAt: start.addingTimeInterval(600), soundMode: .ocean,
                                   calmTexture: .warmPad, baselineBPM: 62, baselineWasProvisional: false,
                                   heartRateSeries: series, signalCoverage: 0.95, secondsElevated: 0, secondsMoving: 0,
                                   calmEpisodes: 0, recoveryDurations: [], breathingSeconds: 0, rating: nil)
        XCTAssertNotNil(record.settleDelta)
        XCTAssertLessThan(record.settleDelta!, -7)
        record.signalCoverage = 0.2
        XCTAssertNil(record.settleDelta)
    }

    func testRecorderDownsamplesRealSamplesOnly() {
        let start = Date(timeIntervalSince1970: 3_000_000)
        let recorder = SessionRecorder(startedAt: start)
        for s in 0..<60 {
            recorder.record(HeartRateSample(bpm: 65, date: start.addingTimeInterval(Double(s))))
        }
        recorder.record(HeartRateSample(bpm: 300, date: start.addingTimeInterval(100)))
        XCTAssertEqual(recorder.currentSeries.count, 12)
        let record = recorder.finish(at: start.addingTimeInterval(120), mode: .wind, texture: .softHush,
                                     baseline: nil, totals: AdaptiveTotals(secondsWithSignal: 60))
        XCTAssertEqual(record.signalCoverage, 0.5, accuracy: 0.001)
        XCTAssertTrue(record.baselineWasProvisional)
    }
}

final class StoreTests: XCTestCase {
    func testRoundTrip() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: dir) }
        let store = JSONFileStore<AppSettings>(filename: "settings.json", directory: dir)
        XCTAssertNil(store.load())
        var settings = AppSettings()
        settings.sensitivity = .gentle
        settings.soundMode = .cosmos
        try store.save(settings)
        XCTAssertEqual(store.load(), settings)
        store.delete()
        XCTAssertNil(store.load())
    }
}
