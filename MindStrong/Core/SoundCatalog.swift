import Foundation

// MARK: - Sound catalogue
//
// All audio in MINDSTRONG is synthesised in real time (see SoundscapeSynth), so the app
// ships no audio files and every layer can be shaped continuously by the adaptive engine.

/// The ambient bed that plays while the user is near baseline.
enum SoundMode: String, Codable, CaseIterable, Identifiable {
    case ocean, rain, wind, cosmos

    var id: String { rawValue }

    var title: String {
        switch self {
        case .ocean: return "Ocean"
        case .rain: return "Soft Rain"
        case .wind: return "High Wind"
        case .cosmos: return "Deep Space"
        }
    }

    var subtitle: String {
        switch self {
        case .ocean: return "Slow waves rolling in"
        case .rain: return "Rain on leaves, close and gentle"
        case .wind: return "Air moving across open land"
        case .cosmos: return "A wide, shimmering drone"
        }
    }

    /// SF Symbol name.
    var symbol: String {
        switch self {
        case .ocean: return "water.waves"
        case .rain: return "cloud.rain"
        case .wind: return "wind"
        case .cosmos: return "sparkles"
        }
    }

    var synthIndex: Int32 {
        switch self {
        case .ocean: return 0
        case .rain: return 1
        case .wind: return 2
        case .cosmos: return 3
        }
    }
}

/// The calming layer that fades in when heart rate stays above the personal range.
enum CalmTexture: String, Codable, CaseIterable, Identifiable {
    case warmPad, singingBowls, softHush

    var id: String { rawValue }

    var title: String {
        switch self {
        case .warmPad: return "Warm Pad"
        case .singingBowls: return "Singing Bowls"
        case .softHush: return "Soft Hush"
        }
    }

    var subtitle: String {
        switch self {
        case .warmPad: return "Low, warm chord that breathes slowly"
        case .singingBowls: return "Distant bowls with long, fading tones"
        case .softHush: return "Deep, muffled noise like far-off surf"
        }
    }

    var symbol: String {
        switch self {
        case .warmPad: return "waveform.path"
        case .singingBowls: return "bell"
        case .softHush: return "aqi.low"
        }
    }

    var synthIndex: Int32 {
        switch self {
        case .warmPad: return 0
        case .singingBowls: return 1
        case .softHush: return 2
        }
    }
}

// MARK: - Breathing guidance

enum BreathStage: String, Equatable {
    case inhale, holdIn, exhale, holdOut

    var instruction: String {
        switch self {
        case .inhale: return "Breathe in"
        case .holdIn: return "Hold"
        case .exhale: return "Breathe out"
        case .holdOut: return "Rest"
        }
    }
}

struct BreathPhase: Equatable {
    var stage: BreathStage
    /// Progress through the current stage, 0…1.
    var stageProgress: Double
    /// Seconds left in the current stage.
    var secondsRemaining: Double
    /// Lung "fullness" 0…1, eased; drives the visual circle and the audio guide tone.
    var envelope: Double
    /// Number of completed breaths.
    var cycle: Int
}

enum BreathingPattern: String, Codable, CaseIterable, Identifiable {
    case resonant, longExhale, box

    var id: String { rawValue }

    var title: String {
        switch self {
        case .resonant: return "Even 5.5"
        case .longExhale: return "Longer Exhale"
        case .box: return "Box"
        }
    }

    var subtitle: String {
        switch self {
        case .resonant: return "In 5.5 s · out 5.5 s — about 5–6 breaths per minute"
        case .longExhale: return "In 4 s · out 6 s — an unhurried, longer out-breath"
        case .box: return "In 4 · hold 4 · out 4 · hold 4"
        }
    }

    /// Durations of inhale, hold-in, exhale, hold-out in seconds.
    var durations: (inhale: Double, holdIn: Double, exhale: Double, holdOut: Double) {
        switch self {
        case .resonant: return (5.5, 0, 5.5, 0)
        case .longExhale: return (4, 0, 6, 0)
        case .box: return (4, 4, 4, 4)
        }
    }

    var cycleLength: Double {
        let d = durations
        return d.inhale + d.holdIn + d.exhale + d.holdOut
    }

    func phase(atElapsed elapsed: Double) -> BreathPhase {
        let d = durations
        let t = max(0, elapsed)
        let cycle = Int(t / cycleLength)
        var local = t.truncatingRemainder(dividingBy: cycleLength)

        func eased(_ x: Double) -> Double { 0.5 - 0.5 * cos(Double.pi * x.clamped(to: 0...1)) }

        if local < d.inhale {
            let p = local / d.inhale
            return BreathPhase(stage: .inhale, stageProgress: p, secondsRemaining: d.inhale - local,
                               envelope: eased(p), cycle: cycle)
        }
        local -= d.inhale
        if local < d.holdIn {
            return BreathPhase(stage: .holdIn, stageProgress: local / d.holdIn,
                               secondsRemaining: d.holdIn - local, envelope: 1, cycle: cycle)
        }
        local -= d.holdIn
        if local < d.exhale {
            let p = local / d.exhale
            return BreathPhase(stage: .exhale, stageProgress: p, secondsRemaining: d.exhale - local,
                               envelope: 1 - eased(p), cycle: cycle)
        }
        local -= d.exhale
        let holdOut = max(d.holdOut, 0.0001)
        return BreathPhase(stage: .holdOut, stageProgress: local / holdOut,
                           secondsRemaining: max(0, d.holdOut - local), envelope: 0, cycle: cycle)
    }
}
