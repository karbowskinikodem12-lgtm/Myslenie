import Foundation
import SwiftUI

/// Owns the services and the user's private data, and persists it on-device.
@MainActor
final class AppModel: ObservableObject {
    @Published var settings: AppSettings {
        didSet {
            guard settings != oldValue else { return }
            try? settingsStore.save(settings)
        }
    }
    @Published private(set) var baseline: BaselineProfile?
    @Published private(set) var sessions: [SessionRecord]
    @Published private(set) var preferences: SoundPreferences

    let health = HealthKitService()
    let headphones = HeadphoneMonitor()
    let audio = AudioEngineController()
    let session = SessionController()
    let calibration = CalibrationController()

    private let settingsStore = JSONFileStore<AppSettings>(filename: "settings.json")
    private let baselineStore = JSONFileStore<BaselineProfile>(filename: "baseline.json")
    private let sessionsStore = JSONFileStore<[SessionRecord]>(filename: "sessions.json")
    private let preferencesStore = JSONFileStore<SoundPreferences>(filename: "preferences.json")

    init() {
        settings = settingsStore.load() ?? AppSettings()
        baseline = baselineStore.load()
        sessions = sessionsStore.load() ?? []
        preferences = preferencesStore.load() ?? SoundPreferences()
        session.model = self
        calibration.model = self
    }

    /// True while either a session or a calibration is using the live heart-rate stream.
    var isBusy: Bool { session.phase != .idle || calibration.isRunning }

    var progress: ProgressSummary { ProgressSummary.make(from: sessions, now: Date()) }

    /// The calming texture the next session will use.
    var nextCalmTexture: CalmTexture {
        settings.letAppChooseCalmTexture
            ? preferences.recommendedTexture(fallback: settings.calmTexture)
            : settings.calmTexture
    }

    // MARK: Baseline

    func applyCalibration(_ estimate: BaselineEstimate) {
        let updated = BaselineProfile.merging(previous: baseline, estimate: estimate, at: Date())
        baseline = updated
        try? baselineStore.save(updated)
    }

    func resetBaseline() {
        baseline = nil
        baselineStore.delete()
    }

    // MARK: Sessions

    func addSession(_ record: SessionRecord, settledBPM: Double?) {
        sessions.append(record)
        preferences.learn(from: record)
        if let settledBPM, let current = baseline {
            let nudged = current.nudged(towardSettledBPM: settledBPM, at: Date())
            if nudged != current {
                baseline = nudged
                try? baselineStore.save(nudged)
            }
        }
        persistSessions()
        try? preferencesStore.save(preferences)
    }

    func rate(sessionID: UUID, rating: SessionRating) {
        guard let index = sessions.firstIndex(where: { $0.id == sessionID }) else { return }
        let previous = sessions[index].rating
        guard previous != rating else { return }
        sessions[index].rating = rating
        preferences.applyRating(rating, previous: previous, texture: sessions[index].calmTexture)
        persistSessions()
        try? preferencesStore.save(preferences)
    }

    func deleteSession(id: UUID) {
        sessions.removeAll { $0.id == id }
        persistSessions()
    }

    /// Erases everything MINDSTRONG stored. Data in Apple Health is managed in the Health app.
    func deleteAllData() {
        sessions = []
        baseline = nil
        preferences = SoundPreferences()
        var fresh = AppSettings()
        fresh.hasCompletedOnboarding = true
        settings = fresh
        sessionsStore.delete()
        baselineStore.delete()
        preferencesStore.delete()
        try? settingsStore.save(settings)
    }

    private func persistSessions() {
        try? sessionsStore.save(sessions)
    }
}
