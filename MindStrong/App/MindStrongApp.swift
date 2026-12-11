import SwiftUI

@main
struct MindStrongApp: App {
    @StateObject private var model = AppModel()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(model)
                .environmentObject(model.session)
                .environmentObject(model.calibration)
                .environmentObject(model.health)
                .environmentObject(model.headphones)
                .environmentObject(model.audio)
                .preferredColorScheme(.dark)
                .tint(Theme.electricBright)
                .task { await model.health.refreshAuthorization() }
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active {
                model.headphones.refreshRoute()
                model.headphones.refreshMotionPermission()
                Task { await model.health.refreshAuthorization() }
            }
        }
    }
}
