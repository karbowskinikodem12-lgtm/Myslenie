import SwiftUI
import UIKit

struct SettingsView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var health: HealthKitService
    @EnvironmentObject private var headphones: HeadphoneMonitor
    @Environment(\.openURL) private var openURL
    @State private var confirmDelete = false
    @State private var healthMessage: String?

    private let sessionLengths = [5, 10, 15, 20, 30, 0]

    var body: some View {
        ScrollView(showsIndicators: false) {
            VStack(spacing: 18) {
                ScreenHeader(eyebrow: "Settings", title: "Permissions & privacy")
                permissionsCard
                preferencesCard
                privacyCard
                requirementsCard
                aboutCard
            }
            .screenPadding()
        }
        .confirmationDialog("Delete all MINDSTRONG data?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Delete everything", role: .destructive) { model.deleteAllData() }
        } message: {
            Text("Your baseline, session history and learned sound preferences will be erased from this iPhone. Workouts already saved to Apple Health are managed in the Health app.")
        }
    }

    // MARK: Permissions

    private var permissionsCard: some View {
        Card {
            Eyebrow(text: "Permissions")
            permissionRow(symbol: "heart.fill", tint: Theme.coral, title: "Apple Health",
                          status: healthStatus.text, level: healthStatus.level)
            if health.authorization == .notRequested {
                Button("Connect Apple Health") {
                    Task {
                        do { try await health.requestAuthorization() } catch { healthMessage = error.localizedDescription }
                    }
                }
                .buttonStyle(SecondaryButtonStyle(tint: Theme.coral))
            }
            if health.authorization == .requested && health.workoutSharingStatus != .sharingAuthorized {
                Text("Workout access is off. iOS only delivers live heart rate to apps during a workout session, so MINDSTRONG needs it. Turn on Workouts in Settings › Health › Data Access & Devices › MINDSTRONG.")
                    .font(.system(size: 12)).foregroundStyle(Theme.amber)
            }
            if let healthMessage {
                Text(healthMessage).font(.system(size: 12)).foregroundStyle(Theme.amber)
            }
            Divider().overlay(Theme.hairline)
            permissionRow(symbol: "figure.walk", tint: Theme.cyan, title: "Motion & Fitness",
                          status: motionStatus.text, level: motionStatus.level)
            Divider().overlay(Theme.hairline)
            permissionRow(symbol: "airpodspro", tint: Theme.electricBright, title: "Headphones",
                          status: routeText, level: headphones.route?.looksLikeAirPods == true ? .good : .warning)
            Button("Open iOS Settings") {
                if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
            }
            .buttonStyle(SecondaryButtonStyle())
        }
    }

    private func permissionRow(symbol: String, tint: Color, title: String, status: String, level: StatusLevel) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: symbol).foregroundStyle(tint).frame(width: 22)
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(.system(size: 15, weight: .semibold)).foregroundStyle(Theme.textPrimary)
                Text(status).font(.system(size: 12)).foregroundStyle(Theme.textSecondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Spacer()
            StatusDot(level: level).padding(.top, 6)
        }
    }

    private var healthStatus: (text: String, level: StatusLevel) {
        switch health.authorization {
        case .unavailable: return ("Not available on this device.", .off)
        case .notRequested: return ("Not connected.", .warning)
        case .unknown: return ("Checking…", .waiting)
        case .requested:
            let workouts = health.workoutSharingStatus == .sharingAuthorized ? "Workouts allowed." : "Workouts not allowed."
            return ("Requested. \(workouts) iOS hides whether heart-rate reading was allowed; data arriving is the only proof.",
                    health.workoutSharingStatus == .sharingAuthorized ? .good : .warning)
        }
    }

    private var motionStatus: (text: String, level: StatusLevel) {
        switch headphones.motionPermission {
        case .authorized: return ("Allowed. Used only to notice when you're moving.", .good)
        case .denied: return ("Denied. Adaptation can't tell movement from tension; enable it in iOS Settings.", .warning)
        case .notDetermined: return ("You'll be asked when your first session starts.", .waiting)
        case .unavailable: return ("Head tracking isn't available right now (connect supported AirPods).", .off)
        }
    }

    private var routeText: String {
        guard let route = headphones.route else { return "No audio output." }
        if !route.isHeadphones { return "Playing through \(route.name). Connect AirPods Pro 3 for heart rate." }
        return route.looksLikeAirPods
            ? "\(route.name) connected."
            : "\(route.name) connected — not AirPods, so no AirPods heart rate."
    }

    // MARK: Preferences

    private var preferencesCard: some View {
        Card {
            Eyebrow(text: "Session preferences")
            VStack(alignment: .leading, spacing: 8) {
                Text("Session length").font(.system(size: 14, weight: .medium)).foregroundStyle(Theme.textSecondary)
                Picker("Session length", selection: $model.settings.sessionMinutes) {
                    ForEach(sessionLengths, id: \.self) { minutes in
                        Text(minutes == 0 ? "Open" : "\(minutes)m").tag(minutes)
                    }
                }
                .pickerStyle(.segmented)
            }
            VStack(alignment: .leading, spacing: 8) {
                Text("Adaptation sensitivity").font(.system(size: 14, weight: .medium)).foregroundStyle(Theme.textSecondary)
                Picker("Sensitivity", selection: $model.settings.sensitivity) {
                    ForEach(Sensitivity.allCases) { Text($0.title).tag($0) }
                }
                .pickerStyle(.segmented)
            }
            settingToggle("Pause adaptation while moving", detail: "Uses AirPods head motion (and iPhone motion) so exercise isn't mistaken for tension.",
                          isOn: $model.settings.useHeadphoneMotion)
            settingToggle("Save sessions to Apple Health", detail: "As \"Mind and Body\" workouts. Off by default; calibrations are never saved.",
                          isOn: $model.settings.saveSessionsToHealth)
            settingToggle("Breathing haptics", detail: "A soft tap at each breath change.",
                          isOn: $model.settings.breathingHaptics)
        }
    }

    private func settingToggle(_ title: String, detail: String, isOn: Binding<Bool>) -> some View {
        Toggle(isOn: isOn) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.system(size: 15, weight: .medium)).foregroundStyle(Theme.textPrimary)
                Text(detail).font(.system(size: 12)).foregroundStyle(Theme.textSecondary)
            }
        }
    }

    // MARK: Privacy

    private var privacyCard: some View {
        Card {
            Eyebrow(text: "Privacy")
            InfoRow(symbol: "iphone", title: "On this iPhone only",
                    detail: "No account, no servers, no analytics, no ads. MINDSTRONG contains no networking code.")
            InfoRow(symbol: "lock.fill", title: "Encrypted at rest",
                    detail: "Your baseline and history use iOS Data Protection and are removed when you delete the app.")
            InfoRow(symbol: "heart.text.square", title: "Apple Health stays in control",
                    detail: "Health permissions can be changed or revoked at any time in the Health app.")
            Button("Delete all MINDSTRONG data") { confirmDelete = true }
                .buttonStyle(SecondaryButtonStyle(tint: Theme.coral))
        }
    }

    private var requirementsCard: some View {
        Card {
            Eyebrow(text: "For live heart rate you need")
            InfoRow(symbol: "airpodspro", title: "AirPods Pro 3", detail: "Worn in both ears, with Heart Rate on: Settings › [your AirPods] › Heart Rate. An Apple Watch also works as a source.")
            InfoRow(symbol: "iphone", title: "iOS 26 or later", detail: "Live workout heart rate on iPhone arrived with iOS 26.")
            InfoRow(symbol: "checkmark.shield", title: "Health permissions", detail: "Heart Rate (read) and Workouts (read & write).")
        }
    }

    private var aboutCard: some View {
        Card {
            Eyebrow(text: "About")
            Text("MINDSTRONG \(Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "")")
                .font(.system(size: 15, weight: .semibold)).foregroundStyle(Theme.textPrimary)
            Text("A relaxation and mental-training tool. Not a medical device; it does not diagnose, treat or monitor any condition. Heart rate reflects physical arousal — movement, caffeine, posture, temperature and more — not your thoughts or emotions. If you have concerns about your heart, talk to a clinician.")
                .font(.system(size: 12)).foregroundStyle(Theme.textSecondary)
        }
    }
}
