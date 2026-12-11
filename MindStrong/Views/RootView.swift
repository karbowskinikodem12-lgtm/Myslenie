import SwiftUI

enum AppTab: String, CaseIterable, Identifiable {
    case home, heart, sound, calibrate, progress, settings

    var id: String { rawValue }

    var title: String {
        switch self {
        case .home: return "Home"
        case .heart: return "Heart"
        case .sound: return "Sound"
        case .calibrate: return "Baseline"
        case .progress: return "Progress"
        case .settings: return "Settings"
        }
    }

    var symbol: String {
        switch self {
        case .home: return "circle.hexagongrid"
        case .heart: return "heart.text.square"
        case .sound: return "waveform"
        case .calibrate: return "scope"
        case .progress: return "chart.line.uptrend.xyaxis"
        case .settings: return "slider.horizontal.3"
        }
    }
}

struct RootView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var session: SessionController
    @State private var tab: AppTab = .home

    var body: some View {
        ZStack(alignment: .bottom) {
            AppBackground()

            Group {
                switch tab {
                case .home: HomeView(tab: $tab)
                case .heart: HeartRateView()
                case .sound: SoundView()
                case .calibrate: CalibrationView()
                case .progress: ProgressScreen()
                case .settings: SettingsView()
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .transition(.opacity)

            FloatingTabBar(selection: $tab)
                .padding(.horizontal, 14)
                .padding(.bottom, 6)

            if !model.settings.hasCompletedOnboarding {
                OnboardingView()
                    .transition(.opacity.combined(with: .scale(scale: 1.02)))
                    .zIndex(10)
            }
        }
        .animation(.easeInOut(duration: 0.25), value: tab)
        .animation(.easeInOut(duration: 0.4), value: model.settings.hasCompletedOnboarding)
        .fullScreenCover(isPresented: $session.isPresented) {
            SessionView()
                .environmentObject(model)
                .environmentObject(model.session)
                .environmentObject(model.calibration)
                .environmentObject(model.health)
                .environmentObject(model.headphones)
                .environmentObject(model.audio)
        }
    }
}

struct FloatingTabBar: View {
    @Binding var selection: AppTab
    @Namespace private var highlight

    var body: some View {
        HStack(spacing: 0) {
            ForEach(AppTab.allCases) { tab in
                Button {
                    selection = tab
                } label: {
                    VStack(spacing: 4) {
                        Image(systemName: tab.symbol)
                            .font(.system(size: 17, weight: selection == tab ? .semibold : .regular))
                        Text(tab.title)
                            .font(.system(size: 9.5, weight: .semibold))
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                    }
                    .foregroundStyle(selection == tab ? Theme.textPrimary : Theme.textTertiary)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 10)
                    .background {
                        if selection == tab {
                            Capsule()
                                .fill(Theme.electric.opacity(0.22))
                                .overlay(Capsule().strokeBorder(Theme.electricBright.opacity(0.35), lineWidth: 1))
                                .matchedGeometryEffect(id: "tab", in: highlight)
                        }
                    }
                }
                .buttonStyle(.plain)
                .accessibilityLabel(tab.title)
                .accessibilityAddTraits(selection == tab ? .isSelected : [])
            }
        }
        .padding(6)
        .background(
            Capsule()
                .fill(Theme.navyRaised.opacity(0.92))
                .shadow(color: .black.opacity(0.45), radius: 20, y: 8)
        )
        .overlay(Capsule().strokeBorder(Theme.hairline, lineWidth: 1))
        .animation(.spring(response: 0.35, dampingFraction: 0.8), value: selection)
    }
}
