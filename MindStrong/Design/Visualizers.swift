import SwiftUI
import UIKit

// MARK: - Sound orb
//
// A living, layered ring that reacts to the real audio output (RMS from the synth), the
// motion of the ambient bed (wave swell, wind gusts), the calm level (slower, smoother,
// more violet) and the breathing guide (the whole orb inhales and exhales).

struct SoundOrb: View {
    /// Pulled every frame; returns the synth's live meter.
    var meter: () -> SynthMeter
    /// Gentle motion when no audio is playing (e.g. on the Home screen).
    var idleEnergy: Double = 0.18

    var body: some View {
        TimelineView(.animation) { timeline in
            let t = timeline.date.timeIntervalSinceReferenceDate
            let m = meter()
            Canvas { context, size in
                SoundOrb.draw(in: &context, size: size, time: t, meter: m, idleEnergy: idleEnergy)
            }
        }
        .accessibilityHidden(true)
    }

    static func draw(in context: inout GraphicsContext, size: CGSize, time: Double,
                     meter m: SynthMeter, idleEnergy: Double) {
        let t = CGFloat(time.truncatingRemainder(dividingBy: 100_000))
        let center = CGPoint(x: size.width / 2, y: size.height / 2)
        let gate = CGFloat(m.gate)
        let calm = CGFloat(m.calm)
        let breath = CGFloat(m.breath)
        let energy: CGFloat = max(CGFloat(idleEnergy) * (1 - gate), min(1, CGFloat(m.rms) * 5.5) * gate)
        let motion: CGFloat = CGFloat(m.motion) * gate
        let baseRadius: CGFloat = min(size.width, size.height) * 0.30 * (1 + 0.22 * breath)
        let speed: CGFloat = 1 - 0.55 * calm

        // Glow
        let glowRadius: CGFloat = baseRadius * (1.25 + 0.25 * energy)
        let glowColor = blend(Theme.electric, Theme.violet, Double(calm))
        context.drawLayer { layer in
            layer.addFilter(.blur(radius: 36))
            let rect = CGRect(x: center.x - glowRadius, y: center.y - glowRadius,
                              width: glowRadius * 2, height: glowRadius * 2)
            layer.fill(Path(ellipseIn: rect),
                       with: .radialGradient(Gradient(colors: [glowColor.opacity(Double(0.55 + 0.25 * energy)), .clear]),
                                             center: center, startRadius: 0, endRadius: glowRadius))
        }

        // Core
        let coreRadius: CGFloat = baseRadius * 0.62
        context.fill(Path(ellipseIn: CGRect(x: center.x - coreRadius, y: center.y - coreRadius,
                                            width: coreRadius * 2, height: coreRadius * 2)),
                     with: .radialGradient(Gradient(colors: [Theme.navyRaised.opacity(0.9), Theme.navyDeep.opacity(0.6)]),
                                           center: center, startRadius: 0, endRadius: coreRadius))

        // Rings
        let ringCount = 7
        let startColor = blend(Theme.electricBright, Theme.violet, Double(calm))
        let endColor = blend(Theme.cyan, Theme.electric, Double(calm))
        let steps = 140
        for ring in 0..<ringCount {
            let r = CGFloat(ring)
            let radius: CGFloat = baseRadius * (0.66 + 0.085 * r)
            let amplitude: CGFloat = (0.018 + 0.075 * energy + 0.04 * motion) * (1 - 0.45 * calm) * (1 + 0.15 * r)
            var path = Path()
            for i in 0...steps {
                let theta = CGFloat(i) / CGFloat(steps) * 2 * .pi
                let w1: CGFloat = sin(3 * theta + t * 0.9 * speed + r * 0.8) * 0.5
                let w2: CGFloat = sin(5 * theta - t * 1.3 * speed + r * 1.7) * 0.3
                let w3: CGFloat = sin(2 * theta + t * 0.5 * speed - r) * 0.2
                let rr: CGFloat = radius * (1 + amplitude * (w1 + w2 + w3))
                let point = CGPoint(x: center.x + cos(theta) * rr, y: center.y + sin(theta) * rr)
                if i == 0 { path.move(to: point) } else { path.addLine(to: point) }
            }
            path.closeSubpath()
            let fade = Double(1 - r / CGFloat(ringCount + 1))
            context.stroke(path,
                           with: .linearGradient(Gradient(colors: [startColor.opacity(0.85 * fade), endColor.opacity(0.35 * fade)]),
                                                 startPoint: CGPoint(x: center.x - radius, y: center.y - radius),
                                                 endPoint: CGPoint(x: center.x + radius, y: center.y + radius)),
                           lineWidth: ring == 0 ? 2 : 1.1)
        }
    }

    static func blend(_ a: Color, _ b: Color, _ amount: Double) -> Color {
        let x = min(max(amount, 0), 1)
        let ca = UIColor(a), cb = UIColor(b)
        var (r1, g1, b1, a1): (CGFloat, CGFloat, CGFloat, CGFloat) = (0, 0, 0, 0)
        var (r2, g2, b2, a2): (CGFloat, CGFloat, CGFloat, CGFloat) = (0, 0, 0, 0)
        ca.getRed(&r1, green: &g1, blue: &b1, alpha: &a1)
        cb.getRed(&r2, green: &g2, blue: &b2, alpha: &a2)
        return Color(red: r1 + (r2 - r1) * x, green: g1 + (g2 - g1) * x, blue: b1 + (b2 - b1) * x)
    }
}

// MARK: - Calm meter

struct CalmMeter: View {
    var level: Double

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("ORIGINAL").font(.system(size: 10, weight: .semibold)).tracking(1.2)
                Spacer()
                Text("CALM").font(.system(size: 10, weight: .semibold)).tracking(1.2)
            }
            .foregroundStyle(Theme.textTertiary)
            GeometryReader { proxy in
                ZStack(alignment: .leading) {
                    Capsule().fill(Color.white.opacity(0.07))
                    Capsule()
                        .fill(Theme.calmGradient)
                        .frame(width: max(6, proxy.size.width * level))
                        .shadow(color: Theme.violet.opacity(0.5), radius: 8)
                }
            }
            .frame(height: 6)
            .animation(.easeInOut(duration: 1), value: level)
        }
        .accessibilityElement()
        .accessibilityLabel("Calm blend")
        .accessibilityValue("\(Int(level * 100)) percent")
    }
}

// MARK: - Breathing guide

struct BreathingGuide: View {
    var pattern: BreathingPattern
    var startedAt: Date

    var body: some View {
        TimelineView(.animation) { timeline in
            let phase = pattern.phase(atElapsed: timeline.date.timeIntervalSince(startedAt))
            VStack(spacing: 6) {
                Text(phase.stage.instruction)
                    .font(Theme.display(28, weight: .regular))
                    .foregroundStyle(Theme.textPrimary)
                    .contentTransition(.opacity)
                    .animation(.easeInOut(duration: 0.4), value: phase.stage)
                Text("\(Int(phase.secondsRemaining.rounded(.up)))")
                    .font(Theme.display(15, weight: .medium))
                    .monospacedDigit()
                    .foregroundStyle(Theme.textSecondary)
            }
            .accessibilityElement(children: .combine)
        }
    }
}

// MARK: - Mini waveform (decorative)

struct WaveformGlyph: View {
    var active: Bool

    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 30, paused: !active)) { timeline in
            let t = timeline.date.timeIntervalSinceReferenceDate
            HStack(spacing: 3) {
                ForEach(0..<5, id: \.self) { i in
                    Capsule()
                        .fill(Theme.accentGradient)
                        .frame(width: 3, height: active ? 6 + 12 * abs(sin(t * 2.2 + Double(i) * 0.9)) : 6)
                }
            }
            .frame(height: 20)
        }
    }
}
