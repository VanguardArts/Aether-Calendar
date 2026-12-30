import EventKit

/// Converts between EventKit rules and RRULE text.
enum RecurrenceText {
  private static let days = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"]

  private static func stampFormatter() -> DateFormatter {
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_US_POSIX")
    f.timeZone = TimeZone(identifier: "UTC")
    f.dateFormat = "yyyyMMdd'T'HHmmss'Z'"
    return f
  }

  static func write(_ r: EKRecurrenceRule) -> String {
    let freq: String
    switch r.frequency {
    case .daily: freq = "DAILY"
    case .weekly: freq = "WEEKLY"
    case .monthly: freq = "MONTHLY"
    case .yearly: freq = "YEARLY"
    @unknown default: freq = "DAILY"
    }
    var parts = ["FREQ=\(freq)"]
    if r.interval > 1 { parts.append("INTERVAL=\(r.interval)") }
    if let d = r.daysOfTheWeek, !d.isEmpty {
      parts.append("BYDAY=" + d.map { ($0.weekNumber == 0 ? "" : String($0.weekNumber)) + days[$0.dayOfTheWeek.rawValue - 1] }.joined(separator: ","))
    }
    func list(_ name: String, _ values: [NSNumber]?) {
      if let v = values, !v.isEmpty { parts.append("\(name)=" + v.map { $0.stringValue }.joined(separator: ",")) }
    }
    list("BYMONTHDAY", r.daysOfTheMonth)
    list("BYMONTH", r.monthsOfTheYear)
    list("BYWEEKNO", r.weeksOfTheYear)
    list("BYYEARDAY", r.daysOfTheYear)
    list("BYSETPOS", r.setPositions)
    if let end = r.recurrenceEnd {
      if let date = end.endDate {
        parts.append("UNTIL=" + stampFormatter().string(from: date))
      } else if end.occurrenceCount > 0 {
        parts.append("COUNT=\(end.occurrenceCount)")
      }
    }
    return parts.joined(separator: ";")
  }

  static func read(_ text: String) -> EKRecurrenceRule? {
    var p: [String: String] = [:]
    for part in text.split(separator: ";") {
      let kv = part.split(separator: "=", maxSplits: 1)
      if kv.count == 2 { p[String(kv[0])] = String(kv[1]) }
    }
    let freq: EKRecurrenceFrequency
    switch p["FREQ"] {
    case "DAILY": freq = .daily
    case "WEEKLY": freq = .weekly
    case "MONTHLY": freq = .monthly
    case "YEARLY": freq = .yearly
    default: return nil
    }
    func numbers(_ key: String) -> [NSNumber]? {
      p[key]?.split(separator: ",").compactMap { Int($0).map { NSNumber(value: $0) } }
    }
    let byDay = p["BYDAY"]?.split(separator: ",").compactMap { item -> EKRecurrenceDayOfWeek? in
      guard let i = days.firstIndex(of: String(item.suffix(2))), let day = EKWeekday(rawValue: i + 1) else { return nil }
      return EKRecurrenceDayOfWeek(day, weekNumber: Int(item.dropLast(2)) ?? 0)
    }
    var end: EKRecurrenceEnd?
    if let u = p["UNTIL"] {
      let full = u.count == 8 ? u + "T235959Z" : (u.hasSuffix("Z") ? u : u + "Z")
      end = stampFormatter().date(from: full).map { EKRecurrenceEnd(end: $0) }
    } else if let c = p["COUNT"].flatMap({ Int($0) }), c > 0 {
      end = EKRecurrenceEnd(occurrenceCount: c)
    }
    return EKRecurrenceRule(
      recurrenceWith: freq, interval: max(1, Int(p["INTERVAL"] ?? "1") ?? 1), daysOfTheWeek: byDay,
      daysOfTheMonth: numbers("BYMONTHDAY"), monthsOfTheYear: numbers("BYMONTH"), weeksOfTheYear: numbers("BYWEEKNO"),
      daysOfTheYear: numbers("BYYEARDAY"), setPositions: numbers("BYSETPOS"), end: end)
  }
}
