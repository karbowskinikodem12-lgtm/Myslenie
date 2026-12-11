import Foundation

// MARK: - Learning preferred calming sounds
//
// Two kinds of evidence, both from the user's own sessions:
//  1. Explicit: the after-session rating ("Helped" / "Not sure" / "Didn't help").
//  2. Physiological: how quickly heart rate returned near baseline after a calm episode
//     started while that texture was playing.
// Scores use a Bayesian prior so a single session can't dominate, and textures that have
// barely been tried get an "exploration" nudge so the app doesn't lock in too early.

struct TextureStats: Codable, Equatable {
    var sessions: Int = 0
    var helpedVotes: Double = 0
    var notHelpfulVotes: Double = 0
    var recoveryDurations: [Double] = []
}

struct SoundPreferences: Codable, Equatable {
    var stats: [String: TextureStats] = [:]
    var modeUsage: [String: Int] = [:]

    func stats(for texture: CalmTexture) -> TextureStats {
        stats[texture.rawValue] ?? TextureStats()
    }

    mutating func learn(from session: SessionRecord) {
        var s = stats(for: session.calmTexture)
        s.sessions += 1
        s.recoveryDurations.append(contentsOf: session.recoveryDurations)
        if s.recoveryDurations.count > 50 {
            s.recoveryDurations.removeFirst(s.recoveryDurations.count - 50)
        }
        stats[session.calmTexture.rawValue] = s
        modeUsage[session.soundMode.rawValue, default: 0] += 1
    }

    mutating func applyRating(_ rating: SessionRating, previous: SessionRating?, texture: CalmTexture) {
        var s = stats(for: texture)
        func adjust(_ r: SessionRating, by delta: Double) {
            switch r {
            case .helped: s.helpedVotes = max(0, s.helpedVotes + delta)
            case .notHelpful: s.notHelpfulVotes = max(0, s.notHelpfulVotes + delta)
            case .neutral:
                s.helpedVotes = max(0, s.helpedVotes + delta * 0.5)
                s.notHelpfulVotes = max(0, s.notHelpfulVotes + delta * 0.5)
            }
        }
        if let previous { adjust(previous, by: -1) }
        adjust(rating, by: 1)
        stats[texture.rawValue] = s
    }

    /// 0…1 score; 0.5 means "no evidence either way".
    func score(for texture: CalmTexture) -> Double {
        let s = stats(for: texture)
        // Beta(2,2) prior on "helps".
        let ratingScore = (s.helpedVotes + 2) / (s.helpedVotes + s.notHelpfulVotes + 4)
        // Faster recovery → higher score. 120 s maps to 0.5.
        let recoveryScore: Double
        if let mean = Stats.mean(s.recoveryDurations) {
            let raw = 1 / (1 + mean / 120)
            let confidence = min(1, Double(s.recoveryDurations.count) / 5)
            recoveryScore = 0.5 * (1 - confidence) + raw * confidence
        } else {
            recoveryScore = 0.5
        }
        return 0.65 * ratingScore + 0.35 * recoveryScore
    }

    /// Textures ranked best first.
    func ranking() -> [(texture: CalmTexture, score: Double)] {
        CalmTexture.allCases
            .map { ($0, score(for: $0)) }
            .sorted { lhs, rhs in
                if lhs.1 == rhs.1 { return lhs.0.rawValue < rhs.0.rawValue }
                return lhs.1 > rhs.1
            }
    }

    /// The texture MINDSTRONG would pick. Every texture gets tried at least twice before
    /// learned scores take over, so early impressions are not over-trusted.
    func recommendedTexture(fallback: CalmTexture) -> CalmTexture {
        let untried = CalmTexture.allCases.filter { stats(for: $0).sessions < 2 }
        if !untried.isEmpty {
            if untried.contains(fallback) { return fallback }
            return untried.min { stats(for: $0).sessions < stats(for: $1).sessions } ?? fallback
        }
        return ranking().first?.texture ?? fallback
    }

    var hasLearnedAnything: Bool {
        stats.values.contains { $0.sessions > 0 }
    }
}

// MARK: - App settings (not health data, but stored with the same protection)

struct AppSettings: Codable, Equatable {
    var hasCompletedOnboarding = false
    var sensitivity: Sensitivity = .balanced
    var soundMode: SoundMode = .ocean
    var calmTexture: CalmTexture = .warmPad
    var letAppChooseCalmTexture = true
    var breathingPattern: BreathingPattern = .longExhale
    /// Session length in minutes; 0 = open-ended.
    var sessionMinutes: Int = 10
    var volume: Double = 0.75
    var breathingHaptics = true
    /// Save sessions to Apple Health as "Mind and Body" workouts.
    var saveSessionsToHealth = false
    /// Use head movement from supported AirPods to pause adaptation while moving.
    var useHeadphoneMotion = true
}
