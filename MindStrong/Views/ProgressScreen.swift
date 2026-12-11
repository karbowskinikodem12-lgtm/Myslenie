import SwiftUI
import Charts

struct ProgressScreen: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        NavigationStack {
            ScrollView(showsIndicators: false) {
                let summary = model.progress
                VStack(spacing: 18) {
                    ScreenHeader(eyebrow: "Progress", title: "Your practice",
                                 subtitle: "Trends from your own sessions. Small, steady practice beats long, rare sessions.")
                    overview(summary)
                    weekCard(summary)
                    if model.sessions.contains(where: { $0.settleDelta != nil }) { settleCard }
                    historyList
                }
                .screenPadding()
            }
            .background(AppBackground())
            .toolbar(.hidden, for: .navigationBar)
            .navigationDestination(for: UUID.self) { id in
                SessionDetailView(sessionID: id)
            }
        }
    }

    private func overview(_ summary: ProgressSummary) -> some View {
        Card {
            HStack {
                MetricTile(label: "Sessions", value: "\(summary.totalSessions)")
                MetricTile(label: "Minutes", value: "\(Int(summary.totalMinutes.rounded()))")
                MetricTile(label: "Streak", value: "\(summary.currentStreakDays)", unit: "d")
            }
            Divider().overlay(Theme.hairline)
            HStack(alignment: .top, spacing: 10) {
                Image(systemName: "sparkles").foregroundStyle(Theme.cyan)
                Text(summary.insight).font(.system(size: 13)).foregroundStyle(Theme.textSecondary)
            }
            if let recent = summary.recentRecoverySeconds {
                HStack {
                    MetricTile(label: "Avg. return to baseline", value: Format.duration(recent), unit: "recent")
                    if let earlier = summary.earlierRecoverySeconds {
                        MetricTile(label: "Before that", value: Format.duration(earlier))
                    }
                }
            }
        }
    }

    private func weekCard(_ summary: ProgressSummary) -> some View {
        Card {
            Eyebrow(text: "Last 7 days")
            Chart(summary.lastSevenDays) { day in
                BarMark(x: .value("Day", day.day, unit: .day), y: .value("Minutes", day.minutes))
                    .foregroundStyle(Theme.accentGradient)
                    .cornerRadius(5)
            }
            .chartXAxis {
                AxisMarks(values: .stride(by: .day)) { _ in
                    AxisValueLabel(format: .dateTime.weekday(.narrow)).foregroundStyle(Theme.textTertiary)
                }
            }
            .chartYAxis {
                AxisMarks(position: .leading, values: .automatic(desiredCount: 3)) { _ in
                    AxisGridLine().foregroundStyle(Color.white.opacity(0.06))
                    AxisValueLabel().foregroundStyle(Theme.textTertiary)
                }
            }
            .frame(height: 150)
        }
    }

    private var settleCard: some View {
        let measured = model.sessions.filter { $0.settleDelta != nil }.suffix(20)
        return Card {
            Eyebrow(text: "Start vs end heart rate")
            Chart {
                ForEach(Array(measured)) { record in
                    if let opening = record.openingBPM, let closing = record.closingBPM {
                        RuleMark(x: .value("Session", record.startedAt),
                                 yStart: .value("Start", opening),
                                 yEnd: .value("End", closing))
                            .foregroundStyle(Theme.electric.opacity(0.5))
                        PointMark(x: .value("Session", record.startedAt), y: .value("BPM", opening))
                            .foregroundStyle(Theme.textTertiary)
                            .symbolSize(30)
                        PointMark(x: .value("Session", record.startedAt), y: .value("BPM", closing))
                            .foregroundStyle(Theme.cyan)
                            .symbolSize(40)
                    }
                }
            }
            .chartYScale(domain: .automatic(includesZero: false))
            .frame(height: 160)
            .modifier(DarkChartStyle())
            HStack(spacing: 16) {
                Label("start", systemImage: "circle.fill").foregroundStyle(Theme.textTertiary)
                Label("end", systemImage: "circle.fill").foregroundStyle(Theme.cyan)
            }
            .font(.system(size: 11))
            Text("Sessions of 5+ minutes with good heart-rate coverage.")
                .font(.system(size: 11)).foregroundStyle(Theme.textTertiary)
        }
    }

    private var historyList: some View {
        VStack(alignment: .leading, spacing: 10) {
            Eyebrow(text: "History")
            if model.sessions.isEmpty {
                Card {
                    Text("No sessions yet. Press START on the Home screen to begin.")
                        .font(.system(size: 13)).foregroundStyle(Theme.textSecondary)
                }
            }
            ForEach(model.sessions.reversed()) { record in
                NavigationLink(value: record.id) {
                    SessionRow(record: record)
                }
                .buttonStyle(.plain)
            }
        }
    }
}

struct SessionRow: View {
    var record: SessionRecord

    var body: some View {
        HStack(spacing: 14) {
            Image(systemName: record.soundMode.symbol)
                .font(.system(size: 18, weight: .light))
                .foregroundStyle(Theme.cyan)
                .frame(width: 40, height: 40)
                .background(Circle().fill(Theme.electric.opacity(0.14)))
            VStack(alignment: .leading, spacing: 3) {
                Text(record.startedAt.formatted(date: .abbreviated, time: .shortened))
                    .font(.system(size: 15, weight: .semibold)).foregroundStyle(Theme.textPrimary)
                Text("\(Format.minutes(record.duration)) · \(record.soundMode.title) · \(record.calmTexture.title)")
                    .font(.system(size: 12)).foregroundStyle(Theme.textSecondary)
            }
            Spacer()
            VStack(alignment: .trailing, spacing: 3) {
                if let average = record.averageBPM {
                    Text("\(Format.bpm(average)) bpm").font(.system(size: 13, weight: .medium)).monospacedDigit()
                        .foregroundStyle(Theme.textPrimary)
                } else {
                    Text("no HR data").font(.system(size: 11)).foregroundStyle(Theme.textTertiary)
                }
                if let rating = record.rating {
                    Image(systemName: rating.symbol).font(.system(size: 11)).foregroundStyle(Theme.textTertiary)
                }
            }
            Image(systemName: "chevron.right").font(.system(size: 12)).foregroundStyle(Theme.textTertiary)
        }
        .padding(14)
        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Theme.surface))
        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(Theme.hairline))
    }
}

struct SessionDetailView: View {
    var sessionID: UUID
    @EnvironmentObject private var model: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var confirmDelete = false

    var body: some View {
        ScrollView(showsIndicators: false) {
            if let record = model.sessions.first(where: { $0.id == sessionID }) {
                VStack(spacing: 18) {
                    ScreenHeader(eyebrow: record.startedAt.formatted(date: .complete, time: .omitted),
                                 title: "\(Format.minutes(record.duration)) · \(record.soundMode.title)",
                                 subtitle: "Calming layer: \(record.calmTexture.title)")
                    SessionStatsCard(record: record)
                    RatingCard(current: record.rating) { rating in
                        model.rate(sessionID: record.id, rating: rating)
                    }
                    Button("Delete session", role: .destructive) { confirmDelete = true }
                        .buttonStyle(SecondaryButtonStyle(tint: Theme.coral))
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 40)
            }
        }
        .background(AppBackground())
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.visible, for: .navigationBar)
        .toolbarBackground(.hidden, for: .navigationBar)
        .confirmationDialog("Delete this session?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Delete", role: .destructive) {
                model.deleteSession(id: sessionID)
                dismiss()
            }
        }
    }
}

/// Shared by the session summary and the history detail.
struct SessionStatsCard: View {
    var record: SessionRecord

    var body: some View {
        Card {
            if record.hasHeartRateData {
                Chart {
                    ForEach(record.heartRateSeries, id: \.self) { point in
                        LineMark(x: .value("Minute", point.t / 60), y: .value("BPM", point.bpm))
                            .interpolationMethod(.catmullRom)
                            .foregroundStyle(Theme.accentGradient)
                    }
                    if let baseline = record.baselineBPM {
                        RuleMark(y: .value("Baseline", baseline))
                            .foregroundStyle(Theme.cyan.opacity(0.6))
                            .lineStyle(StrokeStyle(lineWidth: 1, dash: [4, 4]))
                    }
                }
                .chartYScale(domain: .automatic(includesZero: false))
                .chartXAxisLabel("minutes")
                .frame(height: 160)
                .modifier(DarkChartStyle())
                HStack {
                    MetricTile(label: "Average", value: Format.bpm(record.averageBPM), unit: "bpm")
                    MetricTile(label: "Lowest", value: Format.bpm(record.minimumBPM), unit: "bpm")
                    MetricTile(label: "Coverage", value: "\(Int(record.signalCoverage * 100))", unit: "%")
                }
                if let delta = record.settleDelta {
                    Text(delta < 0
                         ? "Your heart rate ended \(Format.bpm(-delta)) bpm lower than it started."
                         : "Your heart rate ended \(Format.bpm(delta)) bpm higher than it started — that happens, and it's useful to know.")
                        .font(.system(size: 13)).foregroundStyle(Theme.textSecondary)
                }
            } else {
                Label("No heart-rate data was received", systemImage: "heart.slash")
                    .font(Theme.headline).foregroundStyle(Theme.amber)
                Text("The soundscape played without adapting. Check that AirPods Pro 3 are worn with Heart Rate on, and that MINDSTRONG has Health access.")
                    .font(.system(size: 13)).foregroundStyle(Theme.textSecondary)
            }
            Divider().overlay(Theme.hairline)
            HStack {
                MetricTile(label: "Calm episodes", value: "\(record.calmEpisodes)")
                MetricTile(label: "Breathing", value: "\(Int((record.breathingSeconds / 60).rounded()))", unit: "min")
                MetricTile(label: "Moving", value: "\(Int((record.secondsMoving / 60).rounded()))", unit: "min")
            }
            if let recovery = record.averageRecoverySeconds {
                Text("After calming began, your heart rate returned near baseline in about \(Format.duration(recovery)) on average.")
                    .font(.system(size: 12)).foregroundStyle(Theme.textTertiary)
            }
            if record.baselineWasProvisional {
                Text("This session used a temporary baseline. Calibrate for more accurate adaptation.")
                    .font(.system(size: 12)).foregroundStyle(Theme.textTertiary)
            }
        }
    }
}

struct RatingCard: View {
    var current: SessionRating?
    var onRate: (SessionRating) -> Void

    var body: some View {
        Card {
            Eyebrow(text: "Did the calming sounds help?")
            HStack(spacing: 10) {
                ForEach(SessionRating.allCases, id: \.self) { rating in
                    Button {
                        onRate(rating)
                    } label: {
                        VStack(spacing: 6) {
                            Image(systemName: current == rating ? rating.symbol + ".fill" : rating.symbol)
                                .font(.system(size: 20))
                            Text(rating.title).font(.system(size: 12, weight: .medium))
                        }
                        .foregroundStyle(current == rating ? Theme.textPrimary : Theme.textSecondary)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 12)
                        .background(RoundedRectangle(cornerRadius: 14).fill(current == rating ? Theme.electric.opacity(0.3) : Theme.surface))
                        .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(current == rating ? Theme.electricBright : Theme.hairline))
                    }
                    .buttonStyle(.plain)
                }
            }
            Text("Your answer helps MINDSTRONG learn which calming sounds work for you.")
                .font(.system(size: 11)).foregroundStyle(Theme.textTertiary)
        }
    }
}
