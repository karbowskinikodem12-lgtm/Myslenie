import SwiftUI

// MARK: - MINDSTRONG design system
// Dark navy canvas, electric-blue energy, quiet typography.

enum Theme {
    static let navyDeep = Color(red: 0.020, green: 0.031, blue: 0.082)     // #050814
    static let navy = Color(red: 0.035, green: 0.059, blue: 0.137)         // #090F23
    static let navyRaised = Color(red: 0.063, green: 0.094, blue: 0.200)   // #101833
    static let electric = Color(red: 0.180, green: 0.510, blue: 1.000)     // #2E82FF
    static let electricBright = Color(red: 0.310, green: 0.640, blue: 1.000)
    static let cyan = Color(red: 0.350, green: 0.880, blue: 1.000)         // #59E0FF
    static let violet = Color(red: 0.560, green: 0.470, blue: 1.000)       // #8F78FF
    static let amber = Color(red: 1.000, green: 0.740, blue: 0.380)
    static let coral = Color(red: 1.000, green: 0.450, blue: 0.470)
    static let mint = Color(red: 0.400, green: 0.930, blue: 0.760)

    static let textPrimary = Color.white
    static let textSecondary = Color.white.opacity(0.64)
    static let textTertiary = Color.white.opacity(0.40)
    static let hairline = Color.white.opacity(0.08)
    static let surface = Color.white.opacity(0.045)

    static let accentGradient = LinearGradient(colors: [electric, cyan],
                                               startPoint: .topLeading, endPoint: .bottomTrailing)
    static let calmGradient = LinearGradient(colors: [electric, violet],
                                             startPoint: .leading, endPoint: .trailing)

    static func display(_ size: CGFloat, weight: Font.Weight = .light) -> Font {
        .system(size: size, weight: weight, design: .rounded)
    }

    static let title = Font.system(size: 30, weight: .semibold, design: .default)
    static let headline = Font.system(size: 17, weight: .semibold)
    static let body = Font.system(size: 15, weight: .regular)
    static let caption = Font.system(size: 12, weight: .medium)
    static let eyebrow = Font.system(size: 11, weight: .semibold)
}

// MARK: - Background

struct AppBackground: View {
    var intensity: Double = 1

    var body: some View {
        ZStack {
            LinearGradient(colors: [Theme.navy, Theme.navyDeep], startPoint: .top, endPoint: .bottom)
            RadialGradient(colors: [Theme.electric.opacity(0.22 * intensity), .clear],
                           center: UnitPoint(x: 0.85, y: 0.0), startRadius: 0, endRadius: 420)
            RadialGradient(colors: [Theme.violet.opacity(0.12 * intensity), .clear],
                           center: UnitPoint(x: 0.0, y: 0.75), startRadius: 0, endRadius: 380)
        }
        .ignoresSafeArea()
    }
}

// MARK: - Cards & text

struct Card<Content: View>: View {
    var padding: CGFloat = 18
    @ViewBuilder var content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 12) { content }
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(
                RoundedRectangle(cornerRadius: 22, style: .continuous)
                    .fill(LinearGradient(colors: [Color.white.opacity(0.06), Color.white.opacity(0.025)],
                                         startPoint: .top, endPoint: .bottom))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 22, style: .continuous)
                    .strokeBorder(LinearGradient(colors: [Color.white.opacity(0.14), Color.white.opacity(0.03)],
                                                 startPoint: .top, endPoint: .bottom), lineWidth: 1)
            )
    }
}

struct Eyebrow: View {
    var text: String
    var color: Color = Theme.textTertiary

    var body: some View {
        Text(text.uppercased())
            .font(Theme.eyebrow)
            .tracking(1.6)
            .foregroundStyle(color)
    }
}

struct ScreenHeader: View {
    var eyebrow: String
    var title: String
    var subtitle: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Eyebrow(text: eyebrow, color: Theme.electricBright)
            Text(title)
                .font(Theme.title)
                .foregroundStyle(Theme.textPrimary)
            if let subtitle {
                Text(subtitle)
                    .font(Theme.body)
                    .foregroundStyle(Theme.textSecondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, 8)
    }
}

struct InfoRow: View {
    var symbol: String
    var title: String
    var detail: String
    var tint: Color = Theme.electricBright

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: symbol)
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(tint)
                .frame(width: 22)
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(.system(size: 15, weight: .semibold)).foregroundStyle(Theme.textPrimary)
                Text(detail).font(.system(size: 13)).foregroundStyle(Theme.textSecondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

// MARK: - Status

enum StatusLevel {
    case good, waiting, warning, off

    var color: Color {
        switch self {
        case .good: return Theme.mint
        case .waiting: return Theme.cyan
        case .warning: return Theme.amber
        case .off: return Theme.textTertiary
        }
    }
}

struct StatusDot: View {
    var level: StatusLevel
    @State private var pulse = false

    var body: some View {
        Circle()
            .fill(level.color)
            .frame(width: 8, height: 8)
            .background(
                Circle()
                    .fill(level.color.opacity(0.35))
                    .scaleEffect(pulse ? 2.4 : 1)
                    .opacity(pulse ? 0 : 1)
            )
            .onAppear {
                guard level == .good || level == .waiting else { return }
                withAnimation(.easeOut(duration: 1.6).repeatForever(autoreverses: false)) { pulse = true }
            }
    }
}

struct StatusTile: View {
    var symbol: String
    var title: String
    var value: String
    var level: StatusLevel

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Image(systemName: symbol)
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(Theme.electricBright)
                Spacer()
                StatusDot(level: level)
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(title.uppercased())
                    .font(.system(size: 10, weight: .semibold))
                    .tracking(1.2)
                    .foregroundStyle(Theme.textTertiary)
                Text(value)
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(Theme.textPrimary)
                    .lineLimit(2)
                    .minimumScaleFactor(0.8)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, minHeight: 96, alignment: .topLeading)
        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Theme.surface))
        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(Theme.hairline))
    }
}

struct MetricTile: View {
    var label: String
    var value: String
    var unit: String? = nil
    var tint: Color = Theme.textPrimary

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label.uppercased())
                .font(.system(size: 10, weight: .semibold))
                .tracking(1.2)
                .foregroundStyle(Theme.textTertiary)
            HStack(alignment: .firstTextBaseline, spacing: 3) {
                Text(value)
                    .font(Theme.display(26, weight: .medium))
                    .monospacedDigit()
                    .foregroundStyle(tint)
                if let unit {
                    Text(unit).font(.system(size: 12, weight: .medium)).foregroundStyle(Theme.textTertiary)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - Buttons

struct PrimaryButtonStyle: ButtonStyle {
    var large = false

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: large ? 18 : 16, weight: .semibold))
            .tracking(large ? 3 : 0.5)
            .foregroundStyle(.white)
            .padding(.vertical, large ? 20 : 15)
            .padding(.horizontal, 28)
            .frame(maxWidth: .infinity)
            .background(
                Capsule().fill(Theme.accentGradient)
                    .shadow(color: Theme.electric.opacity(configuration.isPressed ? 0.3 : 0.55),
                            radius: configuration.isPressed ? 10 : 24, y: 8)
            )
            .overlay(Capsule().strokeBorder(Color.white.opacity(0.25), lineWidth: 1))
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.spring(response: 0.3, dampingFraction: 0.7), value: configuration.isPressed)
    }
}

struct SecondaryButtonStyle: ButtonStyle {
    var tint: Color = Theme.electricBright

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 15, weight: .semibold))
            .foregroundStyle(tint)
            .padding(.vertical, 13)
            .padding(.horizontal, 20)
            .frame(maxWidth: .infinity)
            .background(Capsule().fill(tint.opacity(configuration.isPressed ? 0.18 : 0.1)))
            .overlay(Capsule().strokeBorder(tint.opacity(0.3), lineWidth: 1))
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
    }
}

struct SelectableCard<Content: View>: View {
    var selected: Bool
    var action: () -> Void
    @ViewBuilder var content: Content

    var body: some View {
        Button(action: action) {
            content
                .padding(16)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(
                    RoundedRectangle(cornerRadius: 18, style: .continuous)
                        .fill(selected ? Theme.electric.opacity(0.16) : Theme.surface)
                )
                .overlay(
                    RoundedRectangle(cornerRadius: 18, style: .continuous)
                        .strokeBorder(selected ? Theme.electricBright.opacity(0.8) : Theme.hairline,
                                      lineWidth: selected ? 1.5 : 1)
                )
                .shadow(color: selected ? Theme.electric.opacity(0.25) : .clear, radius: 14)
        }
        .buttonStyle(.plain)
        .animation(.easeInOut(duration: 0.2), value: selected)
    }
}

// MARK: - Formatting

enum Format {
    static func bpm(_ value: Double?) -> String {
        guard let value else { return "—" }
        return String(Int(value.rounded()))
    }

    static func duration(_ seconds: TimeInterval) -> String {
        let total = max(0, Int(seconds.rounded()))
        return String(format: "%d:%02d", total / 60, total % 60)
    }

    static func minutes(_ seconds: TimeInterval) -> String {
        let minutes = Int((seconds / 60).rounded())
        return minutes < 1 ? "<1 min" : "\(minutes) min"
    }

    static func ago(_ date: Date, now: Date = Date()) -> String {
        let seconds = max(0, now.timeIntervalSince(date))
        if seconds < 10 { return "just now" }
        if seconds < 60 { return "\(Int(seconds)) s ago" }
        if seconds < 3600 { return "\(Int(seconds / 60)) min ago" }
        if seconds < 86_400 { return "\(Int(seconds / 3600)) h ago" }
        return date.formatted(date: .abbreviated, time: .shortened)
    }
}

extension View {
    /// Standard scrolling screen layout with room for the floating tab bar.
    func screenPadding() -> some View {
        self.padding(.horizontal, 20).padding(.bottom, 120)
    }
}
