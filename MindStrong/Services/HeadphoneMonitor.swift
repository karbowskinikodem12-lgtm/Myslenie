import Foundation
import AVFoundation
import CoreMotion

// MARK: - AirPods connection & movement
//
// • Audio route (AVAudioSession) tells us which headphones are playing sound. iOS exposes
//   the route's *name* (e.g. "Alex's AirPods Pro") but not the exact model, so MINDSTRONG
//   shows the name and never claims to know it is a Pro 3 specifically.
// • CMHeadphoneMotionManager streams head movement from supported AirPods. MINDSTRONG uses
//   it only to notice when the user is moving, because movement raises heart rate for
//   purely physical reasons. iPhone motion is used as a fallback.

final class HeadphoneMotionBridge: NSObject, CMHeadphoneMotionManagerDelegate {
    var onConnectionChange: ((Bool) -> Void)?

    func headphoneMotionManagerDidConnect(_ manager: CMHeadphoneMotionManager) {
        onConnectionChange?(true)
    }

    func headphoneMotionManagerDidDisconnect(_ manager: CMHeadphoneMotionManager) {
        onConnectionChange?(false)
    }
}

@MainActor
final class HeadphoneMonitor: ObservableObject {
    struct AudioRoute: Equatable {
        var name: String
        var isBluetooth: Bool
        var isHeadphones: Bool
        var looksLikeAirPods: Bool
    }

    enum MotionPermission: Equatable {
        case notDetermined, authorized, denied, unavailable
    }

    @Published private(set) var route: AudioRoute?
    /// True while supported AirPods are streaming head-motion data.
    @Published private(set) var headphoneMotionConnected = false
    @Published private(set) var motionPermission: MotionPermission = .notDetermined
    /// 0 (still) … 1 (clearly moving). `nil` when no motion data is available.
    @Published private(set) var movementLevel: Double?
    @Published private(set) var movementSource: String?

    private let headphoneMotion = CMHeadphoneMotionManager()
    private let phoneMotion = CMMotionManager()
    private let bridge = HeadphoneMotionBridge()
    private var headMovement: Double = 0
    private var phoneMovement: Double = 0
    private var lastHeadUpdate: Date?
    private var lastPhoneUpdate: Date?
    private var publishTask: Task<Void, Never>?
    private var observers: [NSObjectProtocol] = []

    init() {
        refreshRoute()
        refreshMotionPermission()
        bridge.onConnectionChange = { [weak self] connected in
            Task { @MainActor in self?.headphoneMotionConnected = connected }
        }
        headphoneMotion.delegate = bridge
        let center = NotificationCenter.default
        observers.append(center.addObserver(forName: AVAudioSession.routeChangeNotification,
                                            object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.refreshRoute() }
        })
    }

    var isHeadphoneMotionAvailable: Bool { headphoneMotion.isDeviceMotionAvailable }

    func refreshRoute() {
        guard let output = AVAudioSession.sharedInstance().currentRoute.outputs.first else {
            route = nil
            return
        }
        let bluetoothPorts: [AVAudioSession.Port] = [.bluetoothA2DP, .bluetoothHFP, .bluetoothLE]
        let isBluetooth = bluetoothPorts.contains(output.portType)
        route = AudioRoute(name: output.portName,
                           isBluetooth: isBluetooth,
                           isHeadphones: isBluetooth || output.portType == .headphones,
                           looksLikeAirPods: output.portName.localizedCaseInsensitiveContains("airpods"))
    }

    func refreshMotionPermission() {
        guard headphoneMotion.isDeviceMotionAvailable else {
            motionPermission = .unavailable
            return
        }
        switch CMHeadphoneMotionManager.authorizationStatus() {
        case .authorized: motionPermission = .authorized
        case .denied, .restricted: motionPermission = .denied
        case .notDetermined: motionPermission = .notDetermined
        @unknown default: motionPermission = .notDetermined
        }
    }

    // MARK: Movement tracking

    func startMotion(useHeadphones: Bool) {
        stopMotion()
        if useHeadphones, headphoneMotion.isDeviceMotionAvailable {
            // The first call shows the Motion & Fitness permission prompt.
            headphoneMotion.startDeviceMotionUpdates(to: .main) { [weak self] motion, _ in
                guard let motion else { return }
                let level = HeadphoneMonitor.movement(acceleration: motion.userAcceleration,
                                                      rotation: motion.rotationRate)
                Task { @MainActor in self?.receiveHead(level) }
            }
        }
        if phoneMotion.isDeviceMotionAvailable {
            phoneMotion.deviceMotionUpdateInterval = 0.1
            phoneMotion.startDeviceMotionUpdates(to: .main) { [weak self] motion, _ in
                guard let motion else { return }
                let level = HeadphoneMonitor.movement(acceleration: motion.userAcceleration,
                                                      rotation: motion.rotationRate)
                Task { @MainActor in self?.receivePhone(level) }
            }
        }
        publishTask = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 500_000_000)
                self?.publishMovement()
            }
        }
    }

    func stopMotion() {
        publishTask?.cancel()
        publishTask = nil
        if headphoneMotion.isDeviceMotionActive { headphoneMotion.stopDeviceMotionUpdates() }
        if phoneMotion.isDeviceMotionActive { phoneMotion.stopDeviceMotionUpdates() }
        movementLevel = nil
        movementSource = nil
        lastHeadUpdate = nil
        lastPhoneUpdate = nil
        refreshMotionPermission()
    }

    /// Instantaneous movement 0…1. Walking produces ~0.1–0.3 g of user acceleration;
    /// sitting still with small head movements stays well below 0.03 g.
    nonisolated static func movement(acceleration a: CMAcceleration, rotation r: CMRotationRate) -> Double {
        let acc = (a.x * a.x + a.y * a.y + a.z * a.z).squareRoot()
        let rot = (r.x * r.x + r.y * r.y + r.z * r.z).squareRoot()
        return min(1, max(acc / 0.08, rot / 3.0))
    }

    private func receiveHead(_ level: Double) {
        // Exponential smoothing at ~25 Hz with ~1.5 s time constant.
        headMovement += (level - headMovement) * 0.03
        lastHeadUpdate = Date()
        headphoneMotionConnected = true
    }

    private func receivePhone(_ level: Double) {
        phoneMovement += (level - phoneMovement) * 0.07
        lastPhoneUpdate = Date()
    }

    private func publishMovement() {
        let now = Date()
        let headFresh = lastHeadUpdate.map { now.timeIntervalSince($0) < 2 } ?? false
        let phoneFresh = lastPhoneUpdate.map { now.timeIntervalSince($0) < 2 } ?? false
        switch (headFresh, phoneFresh) {
        case (true, true):
            movementLevel = max(headMovement, phoneMovement)
            movementSource = "AirPods + iPhone"
        case (true, false):
            movementLevel = headMovement
            movementSource = "AirPods"
        case (false, true):
            movementLevel = phoneMovement
            movementSource = "iPhone"
        case (false, false):
            movementLevel = nil
            movementSource = nil
        }
        refreshMotionPermission()
    }
}
