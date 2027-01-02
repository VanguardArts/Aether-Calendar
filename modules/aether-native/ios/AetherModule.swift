import EventKit
import ExpoModulesCore
import UIKit
import UserNotifications
import WidgetKit

struct EventRecord: Record {
  @Field var title: String = ""
  @Field var notes: String?
  @Field var location: String?
  @Field var allDay: Bool = false
  @Field var start: Double = 0
  @Field var end: Double = 0
  @Field var timeZone: String = "UTC"
  @Field var rrule: String?
  @Field var reminders: [Int]?
}

final class EventMissingException: Exception, @unchecked Sendable {
  override var reason: String { "Event not found" }
}
final class CalendarMissingException: Exception, @unchecked Sendable {
  override var reason: String { "Calendar not found" }
}

public final class AetherModule: Module {
  private let store = EKEventStore()
  private var observer: NSObjectProtocol?
  private let notifications = ReminderCenter()

  public func definition() -> ModuleDefinition {
    Name("AetherNative")
    Events("onCalendarChange")

    OnCreate { UNUserNotificationCenter.current().delegate = self.notifications }

    AsyncFunction("getCalendarPermission") { () -> [String: Any] in self.permission() }
    AsyncFunction("requestCalendarPermission") { (promise: Promise) in
      let done: (Bool, Error?) -> Void = { _, _ in
        self.store.reset()
        promise.resolve(self.permission())
      }
      if #available(iOS 17.0, *) {
        self.store.requestFullAccessToEvents(completion: done)
      } else {
        self.store.requestAccess(to: .event, completion: done)
      }
    }

    AsyncFunction("getCalendars") { () -> [[String: Any]] in
      let main = self.store.defaultCalendarForNewEvents?.calendarIdentifier
      return self.store.calendars(for: .event).map { c in
        [
          "id": c.calendarIdentifier,
          "title": c.title,
          "color": Self.hex(c.cgColor),
          "writable": c.allowsContentModifications,
          "account": c.source?.title ?? "",
          "local": c.source?.sourceType == .local,
          "primary": c.calendarIdentifier == main,
        ]
      }
    }

    AsyncFunction("getInstances") { (from: Double, to: Double, text: String?) -> [[String: Any?]] in
      self.occurrences(from: from, to: to).filter { e in
        guard let q = text, !q.isEmpty else { return true }
        return [e.title, e.notes, e.location].contains { $0?.localizedCaseInsensitiveContains(q) ?? false }
      }.map { e in
        let instance = (e.occurrenceDate ?? e.startDate).timeIntervalSince1970 * 1000
        return [
          "id": e.calendarItemIdentifier,
          "begin": e.startDate.timeIntervalSince1970 * 1000,
          "end": Self.exclusiveEnd(e).timeIntervalSince1970 * 1000,
          "title": e.title,
          "notes": e.notes,
          "location": e.location,
          "allDay": e.isAllDay,
          "calendarId": e.calendar.calendarIdentifier,
          "rrule": e.recurrenceRules?.first.map(RecurrenceText.write),
          "repeats": e.hasRecurrenceRules || e.isDetached,
          "timeZone": e.timeZone?.identifier,
          "originalTime": instance,
          "writable": e.calendar.allowsContentModifications,
          "reminders": Self.reminders(e),
          "reply": Self.reply(e),
          "canReply": false, // EventKit cannot answer invitations
        ]
      }
    }

    AsyncFunction("getSeries") { (id: String) -> [String: Any?]? in
      guard let e = self.store.calendarItem(withIdentifier: id) as? EKEvent else { return nil }
      return [
        "start": e.startDate.timeIntervalSince1970 * 1000,
        "end": Self.exclusiveEnd(e).timeIntervalSince1970 * 1000,
        "allDay": e.isAllDay,
        "timeZone": e.timeZone?.identifier,
        "rrule": e.recurrenceRules?.first.map(RecurrenceText.write),
        "calendarId": e.calendar.calendarIdentifier,
        "reminders": Self.reminders(e),
        "guests": (e.attendees ?? []).map(Self.guest),
      ]
    }

    AsyncFunction("insertEvent") { (calendarId: String, input: EventRecord) -> String in
      guard let calendar = self.store.calendar(withIdentifier: calendarId) else { throw CalendarMissingException() }
      let e = EKEvent(eventStore: self.store)
      e.calendar = calendar
      Self.apply(input, to: e, rule: true)
      try self.store.save(e, span: .thisEvent, commit: true)
      return e.calendarItemIdentifier
    }

    // `instance` is nil for the whole series, which starts at its first event.
    AsyncFunction("saveSpan") { (id: String, instance: Double?, following: Bool, calendarId: String, input: EventRecord) in
      let e = try self.find(id, instance)
      if e.calendar.calendarIdentifier != calendarId, let c = self.store.calendar(withIdentifier: calendarId) { e.calendar = c }
      Self.apply(input, to: e, rule: following)
      try self.store.save(e, span: following ? .futureEvents : .thisEvent, commit: true)
    }

    AsyncFunction("removeSpan") { (id: String, instance: Double?, following: Bool) in
      try self.store.remove(try self.find(id, instance), span: following ? .futureEvents : .thisEvent, commit: true)
    }

    AsyncFunction("notificationsAllowed") { (promise: Promise) in
      UNUserNotificationCenter.current().getNotificationSettings { promise.resolve($0.authorizationStatus == .authorized) }
    }
    AsyncFunction("requestNotifications") { (promise: Promise) in
      UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { ok, _ in promise.resolve(ok) }
    }
    AsyncFunction("setReminders") { (items: String, _: String, _: String) in self.notifications.replace(items) }

    AsyncFunction("updateWidgets") { (hideDetails: Bool) in
      UserDefaults(suiteName: "group.com.aethercalendar.app")?.set(hideDetails, forKey: "hideDetails")
      WidgetCenter.shared.reloadAllTimelines()
    }
    AsyncFunction("getTimeZones") { () -> [String] in TimeZone.knownTimeZoneIdentifiers }

    OnStartObserving {
      self.observer = NotificationCenter.default.addObserver(forName: .EKEventStoreChanged, object: self.store, queue: .main) { [weak self] _ in
        self?.sendEvent("onCalendarChange", [:])
      }
    }
    OnStopObserving {
      if let o = self.observer { NotificationCenter.default.removeObserver(o) }
      self.observer = nil
    }
  }

  private func permission() -> [String: Any] {
    let status = EKEventStore.authorizationStatus(for: .event)
    var granted = status == .authorized
    if #available(iOS 17.0, *) { granted = status == .fullAccess }
    return ["granted": granted, "status": granted ? "granted" : status == .notDetermined ? "undetermined" : "denied", "canAskAgain": status == .notDetermined]
  }

  /// EventKit silently shortens a search to four years, so ask in pieces.
  private func occurrences(from: Double, to: Double) -> [EKEvent] {
    let year: Double = 365 * 86_400_000
    var out: [EKEvent] = []
    var seen = Set<String>()
    var a = from
    while a < to {
      let b = min(a + 3 * year, to)
      let p = store.predicateForEvents(withStart: Date(timeIntervalSince1970: a / 1000), end: Date(timeIntervalSince1970: b / 1000), calendars: nil)
      for e in store.events(matching: p) where e.status != .canceled {
        if seen.insert("\(e.calendarItemIdentifier)@\(e.startDate.timeIntervalSince1970)").inserted { out.append(e) }
      }
      a = b
    }
    return out
  }

  private func find(_ id: String, _ instance: Double?) throws -> EKEvent {
    guard let first = store.calendarItem(withIdentifier: id) as? EKEvent else { throw EventMissingException() }
    guard let ms = instance else { return first }
    let when = Date(timeIntervalSince1970: ms / 1000)
    let matches: (EKEvent) -> Bool = { abs(($0.occurrenceDate ?? $0.startDate).timeIntervalSince(when)) < 1 }
    // A changed occurrence may have been moved far from its original date.
    for days in [2.0, 60.0, 700.0] {
      let p = store.predicateForEvents(withStart: when.addingTimeInterval(-days * 86_400), end: when.addingTimeInterval(days * 86_400), calendars: [first.calendar])
      if let e = store.events(matching: p).first(where: { $0.calendarItemIdentifier == id && matches($0) }) { return e }
    }
    if matches(first) { return first }
    throw EventMissingException()
  }

  private static func apply(_ i: EventRecord, to e: EKEvent, rule: Bool) {
    e.title = i.title
    e.notes = i.notes
    e.location = i.location
    e.isAllDay = i.allDay
    e.timeZone = i.allDay ? nil : TimeZone(identifier: i.timeZone)
    e.startDate = Date(timeIntervalSince1970: i.start / 1000)
    // EventKit's all-day end is the last day itself, not the day after.
    e.endDate = Date(timeIntervalSince1970: i.end / 1000 - (i.allDay ? 1 : 0))
    if rule {
      let current = e.recurrenceRules?.first.map(RecurrenceText.write)
      if current != i.rrule { e.recurrenceRules = i.rrule.flatMap(RecurrenceText.read).map { [$0] } }
    }
    if let minutes = i.reminders {
      e.alarms = minutes.map { EKAlarm(relativeOffset: -Double($0) * 60) }
    }
  }

  private static func exclusiveEnd(_ e: EKEvent) -> Date {
    guard e.isAllDay else { return e.endDate }
    let cal = Calendar.current
    let last = cal.startOfDay(for: max(e.startDate, e.endDate.addingTimeInterval(-1)))
    return cal.date(byAdding: .day, value: 1, to: last) ?? e.endDate
  }

  private static func reminders(_ e: EKEvent) -> [Int] {
    (e.alarms ?? []).filter { $0.absoluteDate == nil && $0.structuredLocation == nil }.map { Int(-$0.relativeOffset / 60) }
  }

  private static func status(_ p: EKParticipant) -> String {
    switch p.participantStatus {
    case .accepted: return "accepted"
    case .declined: return "declined"
    case .tentative: return "tentative"
    default: return "pending"
    }
  }

  /** Your own answer, if somebody else organizes the event. */
  private static func reply(_ e: EKEvent) -> String? {
    guard let organizer = e.organizer, !organizer.isCurrentUser else { return nil }
    return e.attendees?.first { $0.isCurrentUser }.map(status)
  }

  private static func guest(_ p: EKParticipant) -> [String: Any] {
    return [
      "email": p.url.absoluteString.replacingOccurrences(of: "mailto:", with: "", options: .caseInsensitive),
      "name": p.name ?? "", "status": status(p), "organizer": p.participantRole == .chair,
    ]
  }

  private static func hex(_ color: CGColor?) -> String {
    guard let color else { return "#8B7CF6" }
    var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
    UIColor(cgColor: color).getRed(&r, green: &g, blue: &b, alpha: &a)
    let v = [r, g, b].map { Int((min(max($0, 0), 1) * 255).rounded()) }
    return String(format: "#%02X%02X%02X", v[0], v[1], v[2])
  }
}

final class ReminderCenter: NSObject, UNUserNotificationCenterDelegate {
  private struct Item: Decodable {
    let id: String
    let at: Double
    let title: String
    let body: String
    let url: String
  }

  func replace(_ json: String) {
    let center = UNUserNotificationCenter.current()
    center.removeAllPendingNotificationRequests()
    guard let items = try? JSONDecoder().decode([Item].self, from: Data(json.utf8)) else { return }
    for item in items {
      let content = UNMutableNotificationContent()
      content.title = item.title
      content.body = item.body
      content.sound = .default
      content.userInfo = ["url": item.url]
      let date = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: Date(timeIntervalSince1970: item.at / 1000))
      center.add(UNNotificationRequest(identifier: item.id, content: content, trigger: UNCalendarNotificationTrigger(dateMatching: date, repeats: false)))
    }
  }

  func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                              withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
    done([.banner, .list, .sound])
  }

  func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                              withCompletionHandler done: @escaping () -> Void) {
    if let s = response.notification.request.content.userInfo["url"] as? String, let url = URL(string: s) {
      DispatchQueue.main.async { UIApplication.shared.open(url) }
    }
    done()
  }
}
