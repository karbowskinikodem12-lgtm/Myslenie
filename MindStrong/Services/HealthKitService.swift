import Foundation
import HealthKit
import Combine

// MARK: - HealthKit integration
//
// How live heart rate from AirPods Pro 3 reaches MINDSTRONG
// ---------------------------------------------------------
// AirPods Pro 3 do not expose a public Bluetooth heart-rate API. Instead, on iOS 26 an
// iPhone app can run an `HKWorkoutSession` with an `HKLiveWorkoutBuilder`; while that
// session runs, the system collects heart rate from supported sensors that are worn —
// AirPods Pro 3 (with the Heart Rate setting on), an Apple Watch, or a paired Bluetooth
// chest strap — and delivers it to the builder. MINDSTRONG runs its sessions as
// "Mind and Body" workouts for exactly this reason.
//
// The user must allow: read Heart Rate, and read + write Workouts. Whether a workout is
// actually *saved* to the Health app afterwards is the user's choice (Settings); by
// default MINDSTRONG discards it.
//
// MINDSTRONG never generates heart-rate values. If no sensor supplies data, the UI says so.

/// Receives HealthKit's background-queue callbacks and forwards plain values to the main actor.
final class WorkoutSessionBridge: NSObject, HKWorkoutSessionDelegate, HKLiveWorkoutBuilderDelegate {
    var onHeartRate: ((Double, Date) -> Void)?
    var onStateChange: ((HKWorkoutSessionState) -> Void)?
    var onError: ((String) -> Void)?

    private let heartRateType = HKQuantityType(.heartRate)
    private let bpmUnit = HKUnit.count().unitDivided(by: .minute())

    func workoutSession(_ workoutSession: HKWorkoutSession,
                        didChangeTo toState: HKWorkoutSessionState,
                        from fromState: HKWorkoutSessionState,
                        date: Date) {
        onStateChange?(toState)
    }

    func workoutSession(_ workoutSession: HKWorkoutSession, didFailWithError error: Error) {
        onError?(error.localizedDescription)
    }

    func workoutBuilderDidCollectEvent(_ workoutBuilder: HKLiveWorkoutBuilder) {}

    func workoutBuilder(_ workoutBuilder: HKLiveWorkoutBuilder, didCollectDataOf collectedTypes: Set<HKSampleType>) {
        guard collectedTypes.contains(heartRateType),
              let statistics = workoutBuilder.statistics(for: heartRateType),
              let quantity = statistics.mostRecentQuantity() else { return }
        let bpm = quantity.doubleValue(for: bpmUnit)
        let date = statistics.mostRecentQuantityDateInterval()?.end ?? Date()
        onHeartRate?(bpm, date)
    }
}

struct HeartRateBucket: Identifiable, Equatable {
    var id: Date { date }
    var date: Date
    var average: Double
    var minimum: Double
    var maximum: Double
}

enum HealthServiceError: LocalizedError {
    case unavailable
    case workoutsNotAllowed

    var errorDescription: String? {
        switch self {
        case .unavailable:
            return "Health data isn't available on this device."
        case .workoutsNotAllowed:
            return "MINDSTRONG needs permission to record Workouts in Health to receive live heart rate. You can allow it in Settings › Health › Data Access & Devices › MINDSTRONG."
        }
    }
}

@MainActor
final class HealthKitService: ObservableObject {
    enum AuthorizationState: Equatable {
        case unavailable
        case notRequested
        /// The permission sheet was shown. iOS deliberately hides whether *read* access was
        /// granted, so we can only find out by whether data arrives.
        case requested
        case unknown
    }

    enum LiveStatus: Equatable {
        case idle, starting, running
        case failed(String)
    }

    let store = HKHealthStore()
    let isHealthDataAvailable = HKHealthStore.isHealthDataAvailable()

    @Published private(set) var authorization: AuthorizationState = .unknown
    @Published private(set) var liveStatus: LiveStatus = .idle
    /// Most recent real sample received during a live session.
    @Published private(set) var latestLiveSample: HeartRateSample?
    /// Name of the device or app HealthKit attributes recent samples to.
    @Published private(set) var latestSourceName: String?

    /// Stream of live samples for the session / calibration controllers.
    let samples = PassthroughSubject<HeartRateSample, Never>()

    private let heartRateType = HKQuantityType(.heartRate)
    private let restingType = HKQuantityType(.restingHeartRate)
    private let bpmUnit = HKUnit.count().unitDivided(by: .minute())

    private var readTypes: Set<HKObjectType> { [heartRateType, restingType, HKObjectType.workoutType()] }
    private var shareTypes: Set<HKSampleType> { [HKObjectType.workoutType()] }

    private var workoutSession: HKWorkoutSession?
    private var builder: HKLiveWorkoutBuilder?
    private let bridge = WorkoutSessionBridge()
    private var anchoredTask: Task<Void, Never>?
    private var lastEmittedDate: Date?

    init() {
        bridge.onHeartRate = { [weak self] bpm, date in
            Task { @MainActor in self?.emit(bpm: bpm, date: date, source: nil) }
        }
        bridge.onError = { [weak self] message in
            Task { @MainActor in self?.liveStatus = .failed(message) }
        }
        bridge.onStateChange = { [weak self] state in
            Task { @MainActor in
                guard let self else { return }
                if state == .running, self.liveStatus == .starting { self.liveStatus = .running }
            }
        }
    }

    var isLive: Bool { liveStatus == .running || liveStatus == .starting }

    /// Whether the user has allowed MINDSTRONG to write workouts (required for live sessions).
    var workoutSharingStatus: HKAuthorizationStatus {
        store.authorizationStatus(for: HKObjectType.workoutType())
    }

    // MARK: Authorization

    func refreshAuthorization() async {
        guard isHealthDataAvailable else {
            authorization = .unavailable
            return
        }
        do {
            let status = try await store.statusForAuthorizationRequest(toShare: shareTypes, read: readTypes)
            switch status {
            case .shouldRequest: authorization = .notRequested
            case .unnecessary: authorization = .requested
            default: authorization = .unknown
            }
        } catch {
            authorization = .unknown
        }
    }

    func requestAuthorization() async throws {
        guard isHealthDataAvailable else { throw HealthServiceError.unavailable }
        try await store.requestAuthorization(toShare: shareTypes, read: readTypes)
        await refreshAuthorization()
    }

    // MARK: Live heart rate (workout session)

    func startLiveHeartRate() async throws {
        guard isHealthDataAvailable else { throw HealthServiceError.unavailable }
        guard workoutSession == nil else { return }
        if authorization == .notRequested || authorization == .unknown {
            try await requestAuthorization()
        }
        guard workoutSharingStatus == .sharingAuthorized else {
            liveStatus = .failed(HealthServiceError.workoutsNotAllowed.localizedDescription)
            throw HealthServiceError.workoutsNotAllowed
        }

        liveStatus = .starting
        latestLiveSample = nil
        lastEmittedDate = nil

        let configuration = HKWorkoutConfiguration()
        configuration.activityType = .mindAndBody
        configuration.locationType = .indoor

        do {
            let session = try HKWorkoutSession(healthStore: store, configuration: configuration)
            let builder = session.associatedWorkoutBuilder()
            builder.dataSource = HKLiveWorkoutDataSource(healthStore: store, workoutConfiguration: configuration)
            session.delegate = bridge
            builder.delegate = bridge

            let start = Date()
            session.startActivity(with: start)
            try await builder.beginCollection(at: start)

            self.workoutSession = session
            self.builder = builder
            liveStatus = .running
            startSourceAttribution(from: start)
        } catch {
            liveStatus = .failed(error.localizedDescription)
            workoutSession = nil
            builder = nil
            throw error
        }
    }

    /// Ends the live session. The workout is saved to Health only if `save` is true.
    func stopLiveHeartRate(save: Bool) async {
        anchoredTask?.cancel()
        anchoredTask = nil
        guard let session = workoutSession, let builder else {
            liveStatus = .idle
            return
        }
        workoutSession = nil
        self.builder = nil
        session.end()
        do {
            try await builder.endCollection(at: Date())
            if save {
                _ = try await builder.finishWorkout()
            } else {
                builder.discardWorkout()
            }
        } catch {
            builder.discardWorkout()
        }
        liveStatus = .idle
    }

    /// Watches newly written heart-rate samples so the UI can show *which* device measured them.
    private func startSourceAttribution(from start: Date) {
        let predicate = HKQuery.predicateForSamples(withStart: start.addingTimeInterval(-30), end: nil)
        let descriptor = HKAnchoredObjectQueryDescriptor(
            predicates: [.quantitySample(type: heartRateType, predicate: predicate)],
            anchor: nil)
        let results = descriptor.results(for: store)
        anchoredTask = Task { [weak self] in
            do {
                for try await update in results {
                    guard !Task.isCancelled else { return }
                    for sample in update.addedSamples {
                        let bpm = sample.quantity.doubleValue(for: HKUnit.count().unitDivided(by: .minute()))
                        let source = sample.device?.name ?? sample.sourceRevision.source.name
                        self?.emit(bpm: bpm, date: sample.endDate, source: source)
                    }
                }
            } catch {
                // Attribution is a nicety; the builder still delivers heart rate.
            }
        }
    }

    private func emit(bpm: Double, date: Date, source: String?) {
        if let source { latestSourceName = source }
        let sample = HeartRateSample(bpm: bpm, date: date, source: source ?? latestSourceName)
        guard sample.isPlausible else { return }
        // Builder statistics and the anchored query can report the same reading; keep one.
        if let last = lastEmittedDate, date <= last.addingTimeInterval(1) { return }
        lastEmittedDate = date
        latestLiveSample = sample
        samples.send(sample)
    }

    // MARK: History (read-only queries)

    /// Average / min / max heart rate per bucket from everything in Apple Health.
    func heartRateHistory(since start: Date, bucket: DateComponents) async throws -> [HeartRateBucket] {
        guard isHealthDataAvailable else { throw HealthServiceError.unavailable }
        let predicate = HKQuery.predicateForSamples(withStart: start, end: Date())
        let descriptor = HKStatisticsCollectionQueryDescriptor(
            predicate: .quantitySample(type: heartRateType, predicate: predicate),
            options: [.discreteAverage, .discreteMin, .discreteMax],
            anchorDate: Calendar.current.startOfDay(for: start),
            intervalComponents: bucket)
        let collection = try await descriptor.result(for: store)
        return collection.statistics().compactMap { statistics in
            guard let average = statistics.averageQuantity()?.doubleValue(for: bpmUnit),
                  let minimum = statistics.minimumQuantity()?.doubleValue(for: bpmUnit),
                  let maximum = statistics.maximumQuantity()?.doubleValue(for: bpmUnit) else { return nil }
            return HeartRateBucket(date: statistics.startDate, average: average, minimum: minimum, maximum: maximum)
        }
    }

    /// The most recent heart-rate sample in Apple Health (from any source).
    func latestStoredHeartRate() async -> HeartRateSample? {
        await latestSample(of: heartRateType)
    }

    /// Apple Health's resting heart rate (typically computed from Apple Watch data).
    func latestRestingHeartRate() async -> HeartRateSample? {
        await latestSample(of: restingType)
    }

    private func latestSample(of type: HKQuantityType) async -> HeartRateSample? {
        guard isHealthDataAvailable else { return nil }
        let descriptor = HKSampleQueryDescriptor(
            predicates: [.quantitySample(type: type, predicate: nil)],
            sortDescriptors: [SortDescriptor(\.endDate, order: .reverse)],
            limit: 1)
        guard let sample = try? await descriptor.result(for: store).first else { return nil }
        return HeartRateSample(bpm: sample.quantity.doubleValue(for: bpmUnit),
                               date: sample.endDate,
                               source: sample.device?.name ?? sample.sourceRevision.source.name)
    }
}
