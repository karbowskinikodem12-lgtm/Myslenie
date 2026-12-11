import SwiftUI
import Charts

struct HeartRateView: View {
    enum Range: String, CaseIterable, Identifiable {
        case hour = "1H", day = "24H", week = "7D"
        var id: String { rawValue }

        var start: Date {
            switch self {
            case .hour: return Date().addingTimeInterval(-3600)
            case .day: return Date().addingTimeInterval(-86_400)
            case .week: return Date().addingTimeInterval(-7 * 86_400)
            }
        }

        var bucket: DateComponents {
            switch self {
            case .hour: return DateComponents(minute: 2)
            case .day: return DateComponents(minute: 20)
            case .week: return DateComponents(hour: 3)
            }
        }
    }

    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var health: HealthKitService
    @EnvironmentObject private var session: SessionController
    @EnvironmentObject private var calibration: CalibrationController
    @EnvironmentObject private var headphones: HeadphoneMonitor

    @State private var range: Range = .day
    @State private var buckets: [HeartRateBucket] = []
    @State private var loading = false
    @State private var loadError: String?
    @State private var resting: HeartRateSample?
    @State private var latestStored: HeartRateSample?
    @State private var liveCheckRunning = false
    @State private var liveCheckError: String?

    var body: some View {
        ScrollView(showsIndicators: false) {
            VStack(spacing: 18) {
                ScreenHeader(eyebrow: "Heart rate", title: "Your signal",
                             subtitle: "Real measurements from Apple Health. MINDSTRONG never estimates or simulates heart rate.")
                liveCard
                if session.phase == .running, !session.liveSeries.isEmpty { sessionCard }
                historyCard
                availabilityCard
                meaningCard
            }
            .screenPadding()
        }
        .task(id: range) { await load() }
    }

    // MARK: Live

    private var liveCard: some View {
        TimelineView(.periodic(from: .now, by: 1)) { context in
            let sample = health.latestLiveSample
            let age = sample.map { context.date.timeIntervalSince($0.date) }
            let fresh = (age ?? 999) < 20 && health.isLive
            Card {
                HStack {
                    Eyebrow(text: fresh ? "Live" : "Latest reading", color: fresh ? Theme.mint : Theme.textTertiary)
                    Spacer()
                    StatusDot(level: fresh ? .good : (health.isLive ? .waiting : .off))
                }
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(fresh ? Format.bpm(sample?.bpm) : Format.bpm(latestStored?.bpm))
                        .font(Theme.display(64, weight: .thin))
                        .monospacedDigit()
                        .foregroundStyle(Theme.textPrimary)
                        .contentTransition(.numericText())
                        .animation(.easeInOut, value: sample?.bpm)
                    Text("bpm").font(.system(size: 15, weight: .medium)).foregroundStyle(Theme.textTertiary)
                    Spacer()
                    Image(systemName: "heart.fill")
                        .font(.system(size: 28))
                        .foregroundStyle(Theme.coral)
                        .symbolEffect(.pulse, isActive: fresh)
                }
                Text(liveDescription(sample: sample, age: age, fresh: fresh))
                    .font(.system(size: 13))
                    .foregroundStyle(Theme.textSecondary)
                    .fixedSize(horizontal: false, vertical: true)

                if !health.isLive {
                    Button {
                        Task { await runLiveCheck() }
                    } label: {
                        Label("Live check with AirPods (60 s)", systemImage: "airpodspro")
                    }
                    .buttonStyle(SecondaryButtonStyle())
                    .disabled(liveCheckRunning || session.phase != .idle || calibration.isRunning || !health.isHealthDataAvailable)
                } else if liveCheckRunning {
                    Button("Stop live check") { Task { await health.stopLiveHeartRate(save: false) } }
                        .buttonStyle(SecondaryButtonStyle(tint: Theme.textSecondary))
                }
                if let liveCheckError {
                    Text(liveCheckError).font(.system(size: 12)).foregroundStyle(Theme.amber)
                }
            }
        }
    }

    private func liveDescription(sample: HeartRateSample?, age: TimeInterval?, fresh: Bool) -> String {
        if fresh, let sample {
            return "From \(sample.source ?? health.latestSourceName ?? "a connected sensor") · updated \(Format.ago(sample.date))."
        }
        if health.isLive {
            return "Listening for heart rate… Make sure AirPods Pro 3 are in both ears with Heart Rate turned on in Settings › [your AirPods]. It can take up to a minute for the first reading."
        }
        if let latestStored {
            return "Last stored in Apple Health \(Format.ago(latestStored.date)) from \(latestStored.source ?? "unknown source"). Live readings appear during sessions, calibration and live checks."
        }
        return "No heart-rate data yet. Live readings appear during sessions, calibration and live checks."
    }

    private func runLiveCheck() async {
        liveCheckError = nil
        liveCheckRunning = true
        do {
            try await health.startLiveHeartRate()
            try? await Task.sleep(nanoseconds: 60_000_000_000)
            if health.isLive && session.phase == .idle && !calibration.isRunning {
                await health.stopLiveHeartRate(save: false)
            }
        } catch {
            liveCheckError = error.localizedDescription
        }
        liveCheckRunning = false
        latestStored = await health.latestStoredHeartRate()
    }

    // MARK: Current session

    private var sessionCard: some View {
        Card {
            Eyebrow(text: "This session")
            Chart {
                ForEach(session.liveSeries, id: \.self) { point in
                    LineMark(x: .value("Minute", point.t / 60), y: .value("BPM", point.bpm))
                        .interpolationMethod(.catmullRom)
                        .foregroundStyle(Theme.accentGradient)
                }
                if let baseline = session.output.baseline {
                    RuleMark(y: .value("Baseline", baseline.restingBPM))
                        .foregroundStyle(Theme.cyan.opacity(0.6))
                        .lineStyle(StrokeStyle(lineWidth: 1, dash: [4, 4]))
                }
            }
            .chartXAxisLabel("minutes")
            .frame(height: 140)
            .modifier(DarkChartStyle())
        }
    }

    // MARK: History

    private var historyCard: some View {
        Card {
            HStack {
                Eyebrow(text: "Trend")
                Spacer()
                Picker("Range", selection: $range) {
                    ForEach(Range.allCases) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
                .frame(width: 170)
            }

            if loading && buckets.isEmpty {
                ProgressView().tint(Theme.electricBright).frame(maxWidth: .infinity, minHeight: 180)
            } else if buckets.isEmpty {
                VStack(spacing: 8) {
                    Image(systemName: "waveform.path.ecg").font(.system(size: 28)).foregroundStyle(Theme.textTertiary)
                    Text(loadError ?? "No heart-rate data in Apple Health for this period.")
                        .font(.system(size: 13))
                        .foregroundStyle(Theme.textSecondary)
                        .multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity, minHeight: 180)
            } else {
                trendChart
                HStack {
                    MetricTile(label: "Average", value: Format.bpm(Stats.mean(buckets.map(\.average))), unit: "bpm")
                    MetricTile(label: "Lowest", value: Format.bpm(buckets.map(\.minimum).min()), unit: "bpm")
                    MetricTile(label: "Highest", value: Format.bpm(buckets.map(\.maximum).max()), unit: "bpm")
                }
            }

            Divider().overlay(Theme.hairline)
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Your MINDSTRONG baseline").font(.system(size: 12)).foregroundStyle(Theme.textTertiary)
                    Text(model.baseline.map { "\(Format.bpm($0.restingBPM)) bpm" } ?? "Not calibrated")
                        .font(.system(size: 15, weight: .semibold)).foregroundStyle(Theme.cyan)
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 2) {
                    Text("Apple Health resting HR").font(.system(size: 12)).foregroundStyle(Theme.textTertiary)
                    Text(resting.map { "\(Format.bpm($0.bpm)) bpm" } ?? "Not available")
                        .font(.system(size: 15, weight: .semibold)).foregroundStyle(Theme.textPrimary)
                }
            }
        }
    }

    private var trendChart: some View {
        let lower = (buckets.map(\.minimum).min() ?? 50) - 5
        let upper = (buckets.map(\.maximum).max() ?? 100) + 5
        return Chart {
            ForEach(buckets) { bucket in
                AreaMark(x: .value("Time", bucket.date),
                         yStart: .value("Min", bucket.minimum),
                         yEnd: .value("Max", bucket.maximum))
                    .foregroundStyle(Theme.electric.opacity(0.18))
                    .interpolationMethod(.catmullRom)
                LineMark(x: .value("Time", bucket.date), y: .value("Average", bucket.average))
                    .foregroundStyle(Theme.electricBright)
                    .lineStyle(StrokeStyle(lineWidth: 2))
                    .interpolationMethod(.catmullRom)
            }
            if let baseline = model.baseline {
                RuleMark(y: .value("Baseline", baseline.restingBPM))
                    .foregroundStyle(Theme.cyan.opacity(0.7))
                    .lineStyle(StrokeStyle(lineWidth: 1, dash: [4, 4]))
                    .annotation(position: .top, alignment: .leading) {
                        Text("baseline").font(.system(size: 10)).foregroundStyle(Theme.cyan)
                    }
            }
        }
        .chartYScale(domain: lower...upper)
        .frame(height: 200)
        .modifier(DarkChartStyle())
    }

    private func load() async {
        loading = true
        loadError = nil
        do {
            buckets = try await health.heartRateHistory(since: range.start, bucket: range.bucket)
        } catch {
            buckets = []
            loadError = health.isHealthDataAvailable
                ? "Couldn't read heart-rate history. Check Health access in Settings."
                : "Apple Health isn't available on this device."
        }
        resting = await health.latestRestingHeartRate()
        latestStored = await health.latestStoredHeartRate()
        loading = false
    }

    // MARK: Availability

    private var availabilityCard: some View {
        Card {
            Eyebrow(text: "Data availability")
            InfoRow(symbol: "heart.text.square",
                    title: "Apple Health",
                    detail: healthStatusText,
                    tint: health.authorization == .notRequested ? Theme.amber : Theme.mint)
            InfoRow(symbol: "airpodspro",
                    title: "Headphones",
                    detail: headphoneText,
                    tint: headphones.route?.looksLikeAirPods == true ? Theme.mint : Theme.amber)
            InfoRow(symbol: "dot.radiowaves.left.and.right",
                    title: "Live source",
                    detail: health.latestSourceName.map { "Recent samples came from \($0)." }
                        ?? "Shown once a live sample arrives. HealthKit decides which sensor (AirPods Pro 3, Apple Watch, chest strap) supplies data.")
        }
    }

    private var healthStatusText: String {
        switch health.authorization {
        case .unavailable: return "Not available on this device."
        case .notRequested: return "Not connected yet. Tap a live check or start a session to grant access."
        case .requested: return "Access requested. iOS doesn't tell apps whether reading was allowed, so if no data appears, check Settings › Health › Data Access & Devices › MINDSTRONG."
        case .unknown: return "Status unknown."
        }
    }

    private var headphoneText: String {
        guard let route = headphones.route, route.isHeadphones else {
            return "No headphones connected. Heart rate from AirPods requires AirPods Pro 3 worn in both ears."
        }
        if route.looksLikeAirPods {
            return "\(route.name) connected. iOS doesn't report the model; heart-rate sensing needs AirPods Pro 3."
        }
        return "\(route.name) connected. These don't appear to be AirPods; live heart rate may come from another sensor, or not at all."
    }

    private var meaningCard: some View {
        Card {
            Label("Reading your heart rate wisely", systemImage: "info.circle")
                .font(.system(size: 14, weight: .semibold))
                .foregroundStyle(Theme.textPrimary)
            Text("Heart rate shifts with movement, posture, breathing, caffeine, temperature, excitement, illness and medication. A higher reading means your body is more activated, not that you are anxious or thinking about anything in particular. MINDSTRONG uses only sustained changes relative to your own baseline, and pauses when you're moving.")
                .font(.system(size: 13))
                .foregroundStyle(Theme.textSecondary)
        }
    }
}

struct DarkChartStyle: ViewModifier {
    func body(content: Content) -> some View {
        content
            .chartXAxis {
                AxisMarks(values: .automatic(desiredCount: 4)) { _ in
                    AxisGridLine().foregroundStyle(Color.white.opacity(0.06))
                    AxisValueLabel().foregroundStyle(Theme.textTertiary)
                }
            }
            .chartYAxis {
                AxisMarks(position: .leading, values: .automatic(desiredCount: 4)) { _ in
                    AxisGridLine().foregroundStyle(Color.white.opacity(0.06))
                    AxisValueLabel().foregroundStyle(Theme.textTertiary)
                }
            }
    }
}
