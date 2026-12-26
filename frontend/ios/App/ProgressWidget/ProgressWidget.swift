import AppIntents
import SwiftUI
import WidgetKit

// Home-screen widget: today's calories, protein and steps against their goals.
// The app writes the numbers to shared storage (App/WidgetBridgePlugin.swift);
// the widget only reads them and never talks to the server.

private let appGroup = "group.com.kavin.progresslog"
private let todayKey = "today"

struct Totals {
    let calories: Double
    let calorieGoal: Double
    let protein: Double
    let proteinGoal: Double
    let steps: Double
    let stepsGoal: Double

    static let zero = Totals(calories: 0, calorieGoal: 2000, protein: 0, proteinGoal: 150, steps: 0, stepsGoal: 10000)
    static let sample = Totals(calories: 1257, calorieGoal: 2000, protein: 102, proteinGoal: 180, steps: 6842, stepsGoal: 10000)
}

struct TodayEntry: TimelineEntry {
    let date: Date
    /// nil until the app has saved any numbers.
    let totals: Totals?
}

private let dayFormatter: DateFormatter = {
    let formatter = DateFormatter()
    formatter.calendar = Calendar(identifier: .gregorian)
    formatter.locale = Locale(identifier: "en_US_POSIX")
    formatter.timeZone = .current
    formatter.dateFormat = "yyyy-MM-dd"
    return formatter
}()

/// The day's totals: zeros against the last known goals when what's stored
/// belongs to another day, nil when nothing is.
func loadTotals(on day: Date) -> Totals? {
    guard let stored = UserDefaults(suiteName: appGroup)?.dictionary(forKey: todayKey) else { return nil }
    let isNewDay = stored["date"] as? String != dayFormatter.string(from: day)
    func number(_ key: String) -> Double { (stored[key] as? NSNumber)?.doubleValue ?? 0 }
    func logged(_ key: String) -> Double { isNewDay ? 0 : number(key) }
    return Totals(
        calories: logged("calories"), calorieGoal: number("calorieGoal"),
        protein: logged("protein"), proteinGoal: number("proteinGoal"),
        steps: logged("steps"), stepsGoal: number("stepsGoal"))
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> TodayEntry {
        TodayEntry(date: Date(), totals: .sample)
    }

    func getSnapshot(in context: Context, completion: @escaping (TodayEntry) -> Void) {
        let now = Date()
        completion(TodayEntry(date: now, totals: context.isPreview ? .sample : loadTotals(on: now)))
    }

    /// Shows today's numbers now and starts the new day at zero at midnight,
    /// so yesterday's totals never linger. The app reloads the widget whenever
    /// it saves new numbers.
    func getTimeline(in context: Context, completion: @escaping (Timeline<TodayEntry>) -> Void) {
        completion(todayTimeline { TodayEntry(date: $0, totals: $1) })
    }
}

/// Today's numbers now, then the new day's from midnight.
private func todayTimeline<Entry: TimelineEntry>(_ makeEntry: (Date, Totals?) -> Entry) -> Timeline<Entry> {
    let now = Date()
    let calendar = Calendar.current
    let midnight = calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: now)) ?? now
    let entries = [makeEntry(now, loadTotals(on: now)), makeEntry(midnight, loadTotals(on: midnight))]
    return Timeline(entries: entries, policy: .after(midnight))
}

private let caloriesColor = Color(red: 0xD4 / 255, green: 0x93 / 255, blue: 0x4E / 255)
private let proteinColor = Color(red: 0x4F / 255, green: 0xAA / 255, blue: 0x78 / 255)
private let stepsColor = Color(red: 0x8A / 255, green: 0x7E / 255, blue: 0xC8 / 255)

private func formatted(_ value: Double) -> String {
    let formatter = NumberFormatter()
    formatter.numberStyle = .decimal
    formatter.maximumFractionDigits = 0
    return formatter.string(from: NSNumber(value: value.rounded())) ?? "\(Int(value))"
}

private func fraction(_ value: Double, of goal: Double) -> Double {
    goal > 0 ? min(value / goal, 1) : 0
}

/// The metric's icon, or a check mark once its goal is reached.
private struct MetricIcon: View {
    let metric: Metric
    let totals: Totals

    var body: some View {
        Image(systemName: metric.progress(totals) >= 1 ? "checkmark" : metric.icon)
            .foregroundColor(metric.color)
    }
}

private struct BarRow: View {
    let metric: Metric
    let totals: Totals

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 4) {
                MetricIcon(metric: metric, totals: totals)
                    .font(.system(size: 11, weight: .semibold))
                    .frame(width: 16)
                Text(metric.name).font(.caption2).foregroundColor(.secondary)
                Spacer(minLength: 2)
                Text(metric.text(totals)).font(.subheadline.weight(.semibold))
                    .layoutPriority(1) // the name shortens first
            }
            .lineLimit(1)
            .minimumScaleFactor(0.7)
            GeometryReader { proxy in
                ZStack(alignment: .leading) {
                    Capsule().fill(Color.secondary.opacity(0.2))
                    Capsule().fill(metric.color).frame(width: proxy.size.width * metric.progress(totals))
                }
            }
            .frame(height: 7)
        }
        .metricAccessibility(metric, totals)
    }
}

private struct Ring: View {
    let metric: Metric
    let totals: Totals

    var body: some View {
        VStack(spacing: 3) {
            ZStack {
                Circle().stroke(Color.secondary.opacity(0.2), lineWidth: 7)
                Circle()
                    .trim(from: 0, to: metric.progress(totals))
                    .stroke(metric.color, style: StrokeStyle(lineWidth: 7, lineCap: .round))
                    .rotationEffect(.degrees(-90))
                MetricIcon(metric: metric, totals: totals)
                    .font(.system(size: 20, weight: .semibold))
            }
            .padding(3.5) // half the line, which is drawn on the circle's edge
            .aspectRatio(1, contentMode: .fit)
            .frame(maxHeight: 66)
            Text(metric.text(totals)).font(.subheadline.weight(.semibold))
                .foregroundColor(.primary) // not a link's blue
                .lineLimit(1).minimumScaleFactor(0.7)
            Text("of \(metric.goalText(totals))")
                .font(.caption2).foregroundColor(.secondary).lineLimit(1).minimumScaleFactor(0.7)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .contentShape(Rectangle())
        .metricAccessibility(metric, totals)
    }
}

/// Shown until the app has saved any numbers.
private struct OpenAppNote: View {
    var body: some View {
        Text("Open Progress Logger to update")
            .font(.caption2)
            .foregroundColor(.secondary)
            .lineLimit(1)
            .minimumScaleFactor(0.6)
    }
}

/// iOS gives this size one tap for the whole widget.
struct SmallView: View {
    let totals: Totals?

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Metric.allCases, id: \.self) { metric in
                BarRow(metric: metric, totals: totals ?? .zero)
                if metric != .steps { Spacer(minLength: 4) }
            }
            if totals == nil { OpenAppNote().padding(.top, 6) }
        }
        .widgetURL(totals == nil ? nil : Metric.calories.link)
    }
}

/// Each ring opens the sheet that logs it.
struct MediumView: View {
    let totals: Totals?

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 0) {
                ForEach(Metric.allCases, id: \.self) { metric in
                    if let totals, let link = metric.link {
                        Link(destination: link) { Ring(metric: metric, totals: totals) }
                    } else {
                        Ring(metric: metric, totals: .zero)
                    }
                }
            }
            if totals == nil { OpenAppNote() }
        }
    }
}

// MARK: Lock Screen (iOS 16+). iOS draws these in white and grey only.

/// Shorter numbers for tight spaces: 6842 -> "6.8k".
private func compact(_ value: Double) -> String {
    value >= 1000 ? String(format: "%.1fk", value / 1000) : formatted(value)
}

@available(iOSApplicationExtension 16.0, *)
struct InlineView: View {
    let totals: Totals?

    var body: some View {
        if let totals {
            ViewThatFits {
                Text("\(formatted(totals.calories)) kcal · \(formatted(totals.protein)) g · \(formatted(totals.steps)) steps")
                Text("\(formatted(totals.calories)) kcal · \(formatted(totals.protein)) g · \(compact(totals.steps))")
            }
        } else {
            Text("Open Progress Logger")
        }
    }
}

/// All three numbers, or the two picked for `rows`.
@available(iOSApplicationExtension 16.0, *)
struct RectangularView: View {
    let totals: Totals?
    var rows: [Metric] = Metric.allCases

    var body: some View {
        if let totals {
            Grid(alignment: .leading, horizontalSpacing: 6, verticalSpacing: 4) {
                // By position, since both rows can be set to the same number.
                ForEach(rows.indices, id: \.self) { index in
                    let metric = rows[index]
                    GridRow {
                        Text(metric.name).font(.caption2).foregroundColor(.secondary)
                        Bar(fraction: metric.progress(totals))
                        Text(metric.text(totals)).font(.caption2.weight(.semibold))
                            .gridColumnAlignment(.trailing)
                    }
                    .lineLimit(1)
                }
            }
        } else {
            VStack(alignment: .leading, spacing: 2) {
                Text("Today").font(.headline)
                Text("Open Progress Logger to update").font(.caption)
            }
        }
    }
}

private struct Bar: View {
    let fraction: Double

    var body: some View {
        GeometryReader { proxy in
            ZStack(alignment: .leading) {
                Capsule().fill(Color.primary.opacity(0.25))
                Capsule().fill(Color.primary).frame(width: proxy.size.width * fraction)
            }
        }
        .frame(height: 5)
    }
}

enum Metric: CaseIterable {
    case calories, protein, steps

    var name: String {
        switch self {
        case .calories: return "Calories"
        case .protein: return "Protein"
        case .steps: return "Steps"
        }
    }

    func value(_ totals: Totals) -> Double {
        switch self {
        case .calories: return totals.calories
        case .protein: return totals.protein
        case .steps: return totals.steps
        }
    }

    func goal(_ totals: Totals) -> Double {
        switch self {
        case .calories: return totals.calorieGoal
        case .protein: return totals.proteinGoal
        case .steps: return totals.stepsGoal
        }
    }

    func progress(_ totals: Totals) -> Double {
        fraction(value(totals), of: goal(totals))
    }

    func text(_ totals: Totals) -> String {
        self == .protein ? "\(formatted(value(totals))) g" : formatted(value(totals))
    }

    func goalText(_ totals: Totals) -> String {
        switch self {
        case .calories: return "\(formatted(goal(totals))) kcal"
        case .protein: return "\(formatted(goal(totals))) g"
        case .steps: return formatted(goal(totals))
        }
    }

    var icon: String {
        switch self {
        case .calories: return "flame.fill"
        case .protein:
            if #available(iOS 16.0, *) { return "fish.fill" }
            return "fork.knife"
        case .steps:
            if #available(iOS 16.0, *) { return "shoeprints.fill" }
            return "figure.walk"
        }
    }

    /// For the Home Screen; the Lock Screen has no colors.
    var color: Color {
        switch self {
        case .calories: return caloriesColor
        case .protein: return proteinColor
        case .steps: return stepsColor
        }
    }

    /// The sheet a tap opens in the app (App/WidgetBridgePlugin.swift).
    var link: URL? {
        URL(string: self == .steps ? "progresslogger://steps" : "progresslogger://meal")
    }
}

/// A ring with the exact number, and a check mark once the goal is reached.
@available(iOSApplicationExtension 16.0, *)
struct GaugeView: View {
    let metric: Metric
    let totals: Totals?

    var body: some View {
        let progress = totals.map(metric.progress) ?? 0
        Gauge(value: progress) {
            Text(metric.name)
        } currentValueLabel: {
            VStack(spacing: 0) {
                Image(systemName: progress >= 1 ? "checkmark" : metric.icon)
                    .font(.system(size: 12, weight: .semibold))
                Text(totals.map(metric.text) ?? "–")
                    .font(.system(size: 15, weight: .semibold))
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
            }
        }
        .gaugeStyle(.accessoryCircularCapacity)
        .accessibilityElement()
        .accessibilityLabel(metric.name)
        .accessibilityValue(totals.map { "\(metric.text($0)) of \(formatted(metric.goal($0)))" } ?? "Open Progress Logger")
        .widgetURL(totals == nil ? nil : metric.link)
    }
}

struct ProgressWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: TodayEntry

    var body: some View {
        switch family {
        // Text grows with the phone's setting only as far as the numbers fit.
        case .systemSmall:
            SmallView(totals: entry.totals).dynamicTypeSize(...DynamicTypeSize.xLarge).widgetBackground()
        case .systemMedium:
            MediumView(totals: entry.totals).dynamicTypeSize(...DynamicTypeSize.xxxLarge).widgetBackground()
        default:
            if #available(iOSApplicationExtension 16.0, *) {
                Group {
                    if family == .accessoryInline {
                        InlineView(totals: entry.totals)
                    } else {
                        RectangularView(totals: entry.totals)
                    }
                }
                .widgetURL(entry.totals == nil ? nil : Metric.calories.link)
                .lockScreenBackground()
            }
        }
    }
}

private extension View {
    /// Read aloud as one item, since the icon alone doesn't name the number.
    func metricAccessibility(_ metric: Metric, _ totals: Totals) -> some View {
        accessibilityElement(children: .ignore)
            .accessibilityLabel(metric.name)
            .accessibilityValue("\(metric.text(totals)) of \(metric.goalText(totals))")
    }

    /// iOS 17+ draws widget backgrounds through containerBackground; older
    /// versions need explicit padding and a background.
    @ViewBuilder
    func widgetBackground() -> some View {
        if #available(iOSApplicationExtension 17.0, *) {
            containerBackground(Color(.systemBackground), for: .widget)
        } else {
            padding().background(Color(.systemBackground))
        }
    }

    /// Lock Screen widgets sit straight on the wallpaper.
    @ViewBuilder
    func lockScreenBackground() -> some View {
        if #available(iOSApplicationExtension 17.0, *) {
            containerBackground(Color.clear, for: .widget)
        } else {
            self
        }
    }
}

struct ProgressWidget: Widget {
    let kind = "ProgressWidget"

    private var families: [WidgetFamily] {
        // On iOS 17+ the rectangular Lock Screen widget is TodayRowsWidget,
        // which lets people choose its rows.
        if #available(iOSApplicationExtension 17.0, *) {
            return [.systemSmall, .systemMedium, .accessoryInline]
        }
        if #available(iOSApplicationExtension 16.0, *) {
            return [.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline]
        }
        return [.systemSmall, .systemMedium]
    }

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: Provider()) { entry in
            ProgressWidgetView(entry: entry)
        }
        .configurationDisplayName("Today")
        .description("Today's calories, protein and steps.")
        .supportedFamilies(families)
    }
}

/// One round Lock Screen gauge per number, so people can pick which ones to show.
@available(iOSApplicationExtension 16.0, *)
private func gaugeConfiguration(kind: String, metric: Metric, name: String) -> some WidgetConfiguration {
    // A plain String, not an interpolated literal: WidgetKit crashes on
    // formatted (interpolated) description text.
    let description = "Today's \(name.lowercased()) against your goal."
    return StaticConfiguration(kind: kind, provider: Provider()) { entry in
        GaugeView(metric: metric, totals: entry.totals).lockScreenBackground()
    }
    .configurationDisplayName(name)
    .description(description)
    .supportedFamilies([.accessoryCircular])
}

@available(iOSApplicationExtension 16.0, *)
struct CaloriesGaugeWidget: Widget {
    var body: some WidgetConfiguration {
        gaugeConfiguration(kind: "CaloriesGauge", metric: .calories, name: "Calories")
    }
}

@available(iOSApplicationExtension 16.0, *)
struct ProteinGaugeWidget: Widget {
    var body: some WidgetConfiguration {
        gaugeConfiguration(kind: "ProteinGauge", metric: .protein, name: "Protein")
    }
}

@available(iOSApplicationExtension 16.0, *)
struct StepsGaugeWidget: Widget {
    var body: some WidgetConfiguration {
        gaugeConfiguration(kind: "StepsGauge", metric: .steps, name: "Steps")
    }
}

// MARK: Rectangular Lock Screen widget with a choice of rows (iOS 17+)

@available(iOS 17.0, *)
enum RowChoice: String, AppEnum {
    case calories, protein, steps

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Number"
    static let caseDisplayRepresentations: [RowChoice: DisplayRepresentation] = [
        .calories: "Calories",
        .protein: "Protein",
        .steps: "Steps",
    ]

    var metric: Metric {
        switch self {
        case .calories: return .calories
        case .protein: return .protein
        case .steps: return .steps
        }
    }
}

@available(iOS 17.0, *)
struct TodayRowsIntent: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "Today"
    static let description = IntentDescription("Show all three of today's numbers, or two you choose.")

    @Parameter(title: "Show All Three", default: true)
    var showsAll: Bool

    @Parameter(title: "First row", default: .calories)
    var first: RowChoice

    @Parameter(title: "Second row", default: .protein)
    var second: RowChoice

    static var parameterSummary: some ParameterSummary {
        When(\TodayRowsIntent.$showsAll, .equalTo, false) {
            Summary {
                \.$showsAll
                \.$first
                \.$second
            }
        } otherwise: {
            Summary {
                \.$showsAll
            }
        }
    }

    var rows: [Metric] {
        showsAll ? Metric.allCases : [first.metric, second.metric]
    }
}

struct RowsEntry: TimelineEntry {
    let date: Date
    let totals: Totals?
    let rows: [Metric]
}

@available(iOS 17.0, *)
struct RowsProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> RowsEntry {
        RowsEntry(date: Date(), totals: .sample, rows: Metric.allCases)
    }

    func snapshot(for configuration: TodayRowsIntent, in context: Context) async -> RowsEntry {
        let now = Date()
        return RowsEntry(date: now, totals: context.isPreview ? .sample : loadTotals(on: now),
                         rows: configuration.rows)
    }

    func timeline(for configuration: TodayRowsIntent, in context: Context) async -> Timeline<RowsEntry> {
        todayTimeline {
            RowsEntry(date: $0, totals: $1, rows: configuration.rows)
        }
    }
}

@available(iOS 17.0, *)
struct TodayRowsWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "TodayRows", intent: TodayRowsIntent.self, provider: RowsProvider()) { entry in
            RectangularView(totals: entry.totals, rows: entry.rows)
                .widgetURL(entry.totals == nil ? nil : entry.rows.first?.link)
                .lockScreenBackground()
        }
        .configurationDisplayName("Today")
        .description("Today's calories, protein and steps.")
        .supportedFamilies([.accessoryRectangular])
    }
}

@main
struct ProgressWidgets: WidgetBundle {
    var body: some Widget {
        ProgressWidget()
        // Must be 16.1 or later: with an older version SwiftUI picks an
        // overload that calls fatalError and the whole extension crashes.
        if #available(iOS 16.1, *) {
            CaloriesGaugeWidget()
            ProteinGaugeWidget()
            StepsGaugeWidget()
        }
        if #available(iOS 17.0, *) {
            TodayRowsWidget()
        }
    }
}
