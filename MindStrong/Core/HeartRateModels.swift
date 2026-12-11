import Foundation

// MARK: - Core heart-rate models
//
// Everything in the `Core` folder is plain Foundation code. It is compiled into the
// iOS app *and* into the `MindStrongCore` Swift package so it can be unit-tested
// on any machine with `swift test` (see Package.swift).

/// A single heart-rate measurement that came from a real sensor via HealthKit.
/// MINDSTRONG never fabricates samples: if no sample exists, the value is `nil`.
struct HeartRateSample: Codable, Equatable, Hashable {
    var bpm: Double
    var date: Date
    /// Human-readable source (e.g. "AirPods Pro", "Apple Watch") when HealthKit provides one.
    var source: String?

    init(bpm: Double, date: Date, source: String? = nil) {
        self.bpm = bpm
        self.date = date
        self.source = source
    }

    /// Physiologically plausible range. Anything outside is treated as a sensor glitch.
    static let plausibleRange: ClosedRange<Double> = 25...230

    var isPlausible: Bool { Self.plausibleRange.contains(bpm) }
}

/// How sensitive the adaptive engine is to sustained changes. All thresholds are
/// multiples of the user's *own* variability — there are no universal bpm cut-offs.
enum Sensitivity: String, Codable, CaseIterable, Identifiable {
    case gentle, balanced, responsive

    var id: String { rawValue }

    var title: String {
        switch self {
        case .gentle: return "Gentle"
        case .balanced: return "Balanced"
        case .responsive: return "Responsive"
        }
    }

    var explanation: String {
        switch self {
        case .gentle: return "Reacts only to large, long-lasting changes."
        case .balanced: return "A middle ground for most people."
        case .responsive: return "Reacts to smaller, shorter changes."
        }
    }

    /// Number of personal "variability units" above resting before a change counts as elevated.
    var elevationUnits: Double {
        switch self {
        case .gentle: return 3.0
        case .balanced: return 2.2
        case .responsive: return 1.6
        }
    }

    /// Seconds an elevation must persist before calmer sounds begin fading in.
    var sustainSeconds: Double {
        switch self {
        case .gentle: return 40
        case .balanced: return 25
        case .responsive: return 15
        }
    }

    /// Seconds of continuous elevation before breathing guidance is *offered*.
    var breathingOfferSeconds: Double {
        switch self {
        case .gentle: return 150
        case .balanced: return 100
        case .responsive: return 70
        }
    }
}

/// A point of a time series relative to a session start (keeps stored data small).
struct SeriesPoint: Codable, Equatable, Hashable {
    /// Seconds since the start of the session.
    var t: Double
    var bpm: Double

    init(t: Double, bpm: Double) {
        self.t = t
        self.bpm = bpm
    }
}

// MARK: - Small statistics helpers

enum Stats {
    static func mean(_ values: [Double]) -> Double? {
        guard !values.isEmpty else { return nil }
        return values.reduce(0, +) / Double(values.count)
    }

    static func median(_ values: [Double]) -> Double? {
        guard !values.isEmpty else { return nil }
        let sorted = values.sorted()
        let mid = sorted.count / 2
        if sorted.count % 2 == 0 {
            return (sorted[mid - 1] + sorted[mid]) / 2
        }
        return sorted[mid]
    }

    /// Percentile with linear interpolation, `p` in 0...1.
    static func percentile(_ values: [Double], _ p: Double) -> Double? {
        guard !values.isEmpty else { return nil }
        let sorted = values.sorted()
        let clamped = min(max(p, 0), 1)
        let position = clamped * Double(sorted.count - 1)
        let lower = Int(position.rounded(.down))
        let upper = Int(position.rounded(.up))
        let fraction = position - Double(lower)
        return sorted[lower] + (sorted[upper] - sorted[lower]) * fraction
    }

    /// Median absolute deviation.
    static func mad(_ values: [Double]) -> Double? {
        guard let med = median(values) else { return nil }
        return median(values.map { abs($0 - med) })
    }

    static func standardDeviation(_ values: [Double]) -> Double? {
        guard values.count > 1, let m = mean(values) else { return nil }
        let variance = values.reduce(0) { $0 + ($1 - m) * ($1 - m) } / Double(values.count - 1)
        return variance.squareRoot()
    }

    /// Least-squares slope of y over x (units of y per unit of x).
    static func slope(x: [Double], y: [Double]) -> Double? {
        guard x.count == y.count, x.count >= 2,
              let mx = mean(x), let my = mean(y) else { return nil }
        var num = 0.0
        var den = 0.0
        for i in 0..<x.count {
            num += (x[i] - mx) * (y[i] - my)
            den += (x[i] - mx) * (x[i] - mx)
        }
        guard den > 0 else { return nil }
        return num / den
    }
}

extension Comparable {
    func clamped(to range: ClosedRange<Self>) -> Self {
        min(max(self, range.lowerBound), range.upperBound)
    }
}
