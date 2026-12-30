import EventKit
import SwiftUI
import WidgetKit

/// The widgets read the iPhone's own calendars. Events from Aether's private
/// calendar are encrypted for the app alone, so they never appear here.
struct Item: Identifiable {
  let id: String
  let title: String
  let start: Date
  let end: Date
  let allDay: Bool
  let color: Color
}

struct Entry: TimelineEntry {
  let date: Date
  let items: [Item]
  let hidden: Bool
  let allowed: Bool
}

struct Provider: TimelineProvider {
  func placeholder(in context: Context) -> Entry { Entry(date: .now, items: [], hidden: false, allowed: true) }

  func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) { completion(load(.now)) }

  func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
    let now = Date.now
    let midnight = Calendar.current.nextDate(after: now, matching: DateComponents(hour: 0), matchingPolicy: .nextTime) ?? now.addingTimeInterval(3600)
    completion(Timeline(entries: [load(now)], policy: .after(min(midnight, now.addingTimeInterval(1800)))))
  }

  private func load(_ now: Date) -> Entry {
    let hidden = UserDefaults(suiteName: "group.com.aethercalendar.app")?.bool(forKey: "hideDetails") ?? false
    guard EKEventStore.authorizationStatus(for: .event) == .fullAccess else {
      return Entry(date: now, items: [], hidden: hidden, allowed: false)
    }
    let cal = Calendar.current
    let month = cal.dateInterval(of: .month, for: now) ?? DateInterval(start: now, duration: 86_400 * 31)
    let store = EKEventStore()
    let range = store.predicateForEvents(withStart: month.start.addingTimeInterval(-7 * 86_400), end: month.end.addingTimeInterval(14 * 86_400), calendars: nil)
    let items = store.events(matching: range).filter { $0.status != .canceled }.sorted { $0.startDate < $1.startDate }.map {
      Item(id: "\($0.calendarItemIdentifier)-\($0.startDate.timeIntervalSince1970)", title: $0.title ?? "", start: $0.startDate,
           end: $0.endDate, allDay: $0.isAllDay, color: Color(cgColor: $0.calendar.cgColor))
    }
    return Entry(date: now, items: items, hidden: hidden, allowed: true)
  }
}

private func link(_ day: Date) -> URL {
  let c = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: day)
  return URL(string: String(format: "aethercalendar:///?date=%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0))!
}

struct MonthView: View {
  let entry: Entry
  private var cal: Calendar { .current }

  private var days: [Date] {
    let first = cal.dateInterval(of: .month, for: entry.date)!.start
    let lead = (cal.component(.weekday, from: first) - cal.firstWeekday + 7) % 7
    let start = cal.date(byAdding: .day, value: -lead, to: first)!
    return (0..<42).map { cal.date(byAdding: .day, value: $0, to: start)! }
  }

  private var labels: [String] {
    let s = cal.veryShortStandaloneWeekdaySymbols
    return (0..<7).map { s[($0 + cal.firstWeekday - 1) % 7] }
  }

  private func dots(_ day: Date) -> [Color] {
    guard !entry.hidden else { return [] }
    let next = cal.date(byAdding: .day, value: 1, to: day)!
    return entry.items.filter { $0.start < next && $0.end > day }.prefix(3).map(\.color)
  }

  var body: some View {
    VStack(spacing: 4) {
      Text(entry.date, format: .dateTime.month(.wide).year()).font(.headline).frame(maxWidth: .infinity, alignment: .leading)
      LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 0), count: 7), spacing: 3) {
        ForEach(Array(labels.enumerated()), id: \.offset) { Text($0.element).font(.caption2).foregroundStyle(.secondary) }
        ForEach(days, id: \.self) { day in
          let today = cal.isDateInToday(day)
          Link(destination: link(day)) {
            VStack(spacing: 1) {
              Text("\(cal.component(.day, from: day))").font(.caption).fontWeight(today ? .bold : .regular)
                .foregroundStyle(today ? Color.white : Color.primary)
                .frame(width: 22, height: 22).background(today ? Color("$accent") : .clear, in: Circle())
              HStack(spacing: 2) {
                ForEach(Array(dots(day).enumerated()), id: \.offset) { Circle().fill($0.element).frame(width: 4, height: 4) }
              }.frame(height: 4)
            }
          }
          .opacity(cal.isDate(day, equalTo: entry.date, toGranularity: .month) ? 1 : 0.4)
          .accessibilityLabel(Text(day, format: .dateTime.day().month(.wide)))
        }
      }
    }
  }
}

struct AgendaView: View {
  let entry: Entry
  @Environment(\.widgetFamily) private var family

  var body: some View {
    let next = entry.items.filter { $0.end > entry.date }.prefix(family == .systemLarge ? 7 : 3)
    VStack(alignment: .leading, spacing: 6) {
      Text(entry.date, format: .dateTime.weekday(.wide).day().month()).font(.headline)
      if !entry.allowed {
        Text("Open Aether to allow calendar access").font(.caption).foregroundStyle(.secondary)
      } else if entry.hidden {
        Label("Hidden while the app lock is on", systemImage: "lock").font(.caption).foregroundStyle(.secondary)
      } else if next.isEmpty {
        Text("No upcoming events").font(.caption).foregroundStyle(.secondary)
      } else {
        ForEach(Array(next)) { item in
          Link(destination: link(item.start)) {
            HStack(spacing: 8) {
              RoundedRectangle(cornerRadius: 2).fill(item.color).frame(width: 4)
              VStack(alignment: .leading, spacing: 0) {
                Text(item.title).font(.subheadline).fontWeight(.semibold).lineLimit(1).privacySensitive()
                Group {
                  if item.allDay || !Calendar.current.isDateInToday(item.start) {
                    Text(item.start, format: item.allDay ? .dateTime.weekday().day().month() : .dateTime.weekday().hour().minute())
                  } else {
                    Text(item.start, style: .time)
                  }
                }.font(.caption2).foregroundStyle(.secondary)
              }
            }.fixedSize(horizontal: false, vertical: true)
          }
        }
      }
      Spacer(minLength: 0)
    }.frame(maxWidth: .infinity, alignment: .leading)
  }
}

struct MonthWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "AetherMonth", provider: Provider()) { entry in
      MonthView(entry: entry).containerBackground(Color("$widgetBackground"), for: .widget)
    }
    .configurationDisplayName("Month").description("Your month at a glance.").supportedFamilies([.systemLarge])
  }
}

struct AgendaWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "AetherAgenda", provider: Provider()) { entry in
      AgendaView(entry: entry).containerBackground(Color("$widgetBackground"), for: .widget)
    }
    .configurationDisplayName("Agenda").description("What comes next.").supportedFamilies([.systemMedium, .systemLarge])
  }
}

@main
struct AetherWidgets: WidgetBundle {
  var body: some Widget {
    MonthWidget()
    AgendaWidget()
  }
}
