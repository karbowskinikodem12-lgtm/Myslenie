import Foundation

// MARK: - Session history

enum SessionRating: String, Codable, CaseIterable {
    case helped, neutral, notHelpful

    var title: String {
        switch self {
        case .helped: return "Helped"
        case .neutral: return "Not sure"
        case .notHelpful: return "Didn't help"
        }
    }

    var symbol: String {
        switch self {
        case .helped: return "hand.thumbsup"
        case .neutral: return "minus.circle"
        case .notHelpful: return "hand.thumbsdown"
        }
    }
}

struct SessionRecord: Codable, Identifiable, Equatable {
    var id: UUID
    var startedAt: Date
    var endedAt: Date
    var soundMode: SoundMode
    var calmTexture: CalmTexture
    var baselineBPM: Double?
    var baselineWasProvisional: Bool
    /// Downsampled real heart-rate readings (one point per ~5 s at most).
    var heartRateSeries: [SeriesPoint]
    /// Fraction of the session for which fresh heart-rate data was available.
    var signalCoverage: Double
    var secondsElevated: Double
    var secondsMoving: Double
    var calmEpisodes: Int
    var recoveryDurations: [Double]
    var breathingSeconds: Double
    var rating: SessionRating?

    var duration: TimeInterval { endedAt.timeIntervalSince(startedAt) }
    var hasHeartRateData: Bool { !heartRateSeries.isEmpty }

    var averageBPM: Double? { Stats.mean(heartRateSeries.map(\.bpm)) }
    var minimumBPM: Double? { heartRateSeries.map(\.bpm).min() }
    var maximumBPM: Double? { heartRateSeries.map(\.bpm).max() }

    /// Mean heart rate in the first two minutes.
    var openingBPM: Double? {
        Stats.mean(heartRateSeries.filter { $0.t <= 120 }.map(\.bpm))
    }

    /// Mean heart rate in the final two minutes.
    var closingBPM: Double? {
        let end = duration
        return Stats.mean(heartRateSeries.filter { $0.t >= end - 120 }.map(\.bpm))
    }

    /// Change from opening to closing heart rate (negative = settled lower).
    /// Only meaningful for sessions of at least five minutes with good coverage.
    var settleDelta: Double? {
        guard duration >= 300, signalCoverage >= 0.5,
              let opening = openingBPM, let closing = closingBPM else { return nil }
        return closing - opening
    }

    var averageRecoverySeconds: Double? { Stats.mean(recoveryDurations) }
}

/// Builds a `SessionRecord` while a session runs.
final class SessionRecorder {
    let id = UUID()
    let startedAt: Date
    private var series: [SeriesPoint] = []
    private var lastSampleDate: Date?
    private(set) var breathingSeconds: Double = 0
    private var settledCandidates: [Double] = []
    let minimumSpacing: Double

    init(startedAt: Date, minimumSpacing: Double = 5) {
        self.startedAt = startedAt
        self.minimumSpacing = minimumSpacing
    }

    func record(_ sample: HeartRateSample) {
        guard sample.isPlausible, sample.date >= startedAt else { return }
        if let last = lastSampleDate, sample.date.timeIntervalSince(last) < minimumSpacing { return }
        lastSampleDate = sample.date
        series.append(SeriesPoint(t: sample.date.timeIntervalSince(startedAt), bpm: sample.bpm))
    }

    /// Called every tick so the recorder knows about breathing time and still, steady periods.
    func tick(dt: Double, output: AdaptiveOutput, breathingActive: Bool) {
        if breathingActive { breathingSeconds += dt }
        if output.state == .steady, let bpm = output.smoothedBPM, (output.sampleAge ?? 99) < 10 {
            settledCandidates.append(bpm)
        }
    }

    var currentSeries: [SeriesPoint] { series }

    /// A representative "settled" heart rate (20th percentile of still, steady periods),
    /// used to gently refine the baseline. Requires at least ~3 minutes of such data.
    var settledBPM: Double? {
        guard settledCandidates.count >= 180 else { return nil }
        return Stats.percentile(settledCandidates, 0.2)
    }

    func finish(at end: Date,
                mode: SoundMode,
                texture: CalmTexture,
                baseline: BaselineProfile?,
                totals: AdaptiveTotals) -> SessionRecord {
        let duration = max(1, end.timeIntervalSince(startedAt))
        return SessionRecord(id: id,
                             startedAt: startedAt,
                             endedAt: end,
                             soundMode: mode,
                             calmTexture: texture,
                             baselineBPM: baseline?.restingBPM,
                             baselineWasProvisional: baseline?.isProvisional ?? true,
                             heartRateSeries: series,
                             signalCoverage: (totals.secondsWithSignal / duration).clamped(to: 0...1),
                             secondsElevated: totals.secondsElevated,
                             secondsMoving: totals.secondsMoving,
                             calmEpisodes: totals.calmEpisodes,
                             recoveryDurations: totals.recoveryDurations,
                             breathingSeconds: breathingSeconds,
                             rating: nil)
    }
}

// MARK: - Progress analytics

struct ProgressSummary: Equatable {
    var totalSessions: Int
    var totalMinutes: Double
    var currentStreakDays: Int
    /// Minutes practised on each of the last 7 days, oldest first.
    var lastSevenDays: [DayMinutes]
    /// Average settle delta of the most recent five measured sessions.
    var recentSettleDelta: Double?
    /// Average settle delta of the five measured sessions before those.
    var earlierSettleDelta: Double?
    var recentRecoverySeconds: Double?
    var earlierRecoverySeconds: Double?

    struct DayMinutes: Equatable, Identifiable {
        var id: Date { day }
        var day: Date
        var minutes: Double
    }

    /// Plain-language reading of the trend. Never overclaims.
    var insight: String {
        if totalSessions == 0 {
            return "Your first session will appear here."
        }
        if let recent = recentRecoverySeconds, let earlier = earlierRecoverySeconds, earlier > 0 {
            let change = (recent - earlier) / earlier
            if change < -0.15 {
                return "Recently your heart rate has been returning to your baseline faster during sessions."
            }
            if change > 0.15 {
                return "Recent sessions took longer to settle. Sleep, caffeine and activity all play a part."
            }
        }
        if let recent = recentSettleDelta, recent < -2 {
            return "On average your heart rate ends recent sessions lower than it starts."
        }
        if totalSessions < 3 {
            return "A few more sessions will reveal your personal trends."
        }
        return "Consistency matters more than any single session. Keep going at your own pace."
    }

    static func make(from sessions: [SessionRecord], now: Date, calendar: Calendar = .current) -> ProgressSummary {
        let sorted = sessions.sorted { $0.startedAt < $1.startedAt }
        let totalMinutes = sorted.reduce(0) { $0 + $1.duration / 60 }

        // Last seven days
        let today = calendar.startOfDay(for: now)
        var days: [DayMinutes] = []
        for offset in (0..<7).reversed() {
            guard let day = calendar.date(byAdding: .day, value: -offset, to: today) else { continue }
            let minutes = sorted
                .filter { calendar.isDate($0.startedAt, inSameDayAs: day) }
                .reduce(0) { $0 + $1.duration / 60 }
            days.append(DayMinutes(day: day, minutes: minutes))
        }

        // Streak: consecutive days with a session, ending today or yesterday.
        let sessionDays = Set(sorted.map { calendar.startOfDay(for: $0.startedAt) })
        var streak = 0
        var cursor = today
        if !sessionDays.contains(cursor), let yesterday = calendar.date(byAdding: .day, value: -1, to: today) {
            cursor = yesterday
        }
        while sessionDays.contains(cursor) {
            streak += 1
            guard let previous = calendar.date(byAdding: .day, value: -1, to: cursor) else { break }
            cursor = previous
        }

        let settles = sorted.compactMap(\.settleDelta)
        let recoveries = sorted.compactMap(\.averageRecoverySeconds)

        func split(_ values: [Double]) -> (recent: Double?, earlier: Double?) {
            let recent = Array(values.suffix(5))
            let earlier = Array(values.dropLast(5).suffix(5))
            return (Stats.mean(recent), earlier.count >= 2 ? Stats.mean(earlier) : nil)
        }
        let settleSplit = split(settles)
        let recoverySplit = split(recoveries)

        return ProgressSummary(totalSessions: sorted.count,
                               totalMinutes: totalMinutes,
                               currentStreakDays: streak,
                               lastSevenDays: days,
                               recentSettleDelta: settleSplit.recent,
                               earlierSettleDelta: settleSplit.earlier,
                               recentRecoverySeconds: recoverySplit.recent,
                               earlierRecoverySeconds: recoverySplit.earlier)
    }
}
