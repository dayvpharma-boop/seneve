import Foundation
import FamilyControls
import ManagedSettings
import DeviceActivity

enum FocusConfig {
    static let group = "group.com.seneve.focus"
    static let manual = DeviceActivityName("focus.manual")
    static let daily = DeviceActivityName("focus.daily")
    static var prefs: UserDefaults? { UserDefaults(suiteName: group) }
    static func store(_ name: DeviceActivityName) -> ManagedSettingsStore {
        ManagedSettingsStore(named: .init(name.rawValue))
    }
    static func selection() -> FamilyActivitySelection {
        guard let data = prefs?.data(forKey: "apps"),
              let parsed = try? JSONDecoder().decode(FamilyActivitySelection.self, from: data) else {
            return FamilyActivitySelection()
        }
        return parsed
    }
    static func save(_ selection: FamilyActivitySelection) throws {
        guard let p = prefs else { throw FocusError.group }
        guard selection.categoryTokens.isEmpty, !selection.applicationTokens.isEmpty ||
                !selection.webDomainTokens.isEmpty else { throw FocusError.selection }
        p.set(try JSONEncoder().encode(selection), forKey: "apps")
    }
    static func apply(_ name: DeviceActivityName) {
        let selected = selection()
        let s = store(name)
        guard selected.categoryTokens.isEmpty else { s.clearAllSettings(); return }
        s.shield.applications = selected.applicationTokens.isEmpty ? nil : selected.applicationTokens
        s.shield.webDomains = selected.webDomainTokens.isEmpty ? nil : selected.webDomainTokens
        // Never use whole categories; keep explicitly unselected messaging and emergency apps accessible.
    }
    static func manualEnd() -> Date {
        Date(timeIntervalSince1970: prefs?.double(forKey: "manualEnd") ?? 0)
    }
    static func dailyEnd(now: Date = Date()) -> Date? {
        guard let p = prefs, p.bool(forKey: "dailyEnabled") else { return nil }
        let cal = Calendar.current
        let startMinute = p.integer(forKey: "dailyStart")
        let duration = p.integer(forKey: "dailyDuration")
        guard (0..<1440).contains(startMinute), [30,60,120,240].contains(duration) else { return nil }
        let today = cal.startOfDay(for: now)
        for offset in [0, -1] {
            guard let day = cal.date(byAdding: .day, value: offset, to: today),
                  let start = cal.date(bySettingHour: startMinute/60, minute: startMinute%60, second: 0, of: day),
                  let end = cal.date(byAdding: .minute, value: duration, to: start) else { continue }
            if start <= now && now < end && p.double(forKey: "skipUntil") <= now.timeIntervalSince1970 { return end }
        }
        return nil
    }
    enum FocusError: LocalizedError {
        case group, selection, schedule
        var errorDescription: String? {
            switch self {
            case .group: return "Le groupe d’application n’est pas configuré."
            case .selection: return "Choisis au moins une application ou un site individuel, pas une catégorie entière."
            case .schedule: return "Impossible de confirmer le calendrier système. Aucun blocage n’a été activé."
            }
        }
    }
}
