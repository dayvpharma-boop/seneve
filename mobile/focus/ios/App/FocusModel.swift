import Foundation
import SwiftUI
import FamilyControls
import DeviceActivity
import ManagedSettings

@MainActor final class FocusModel: ObservableObject {
    @Published var selection = FocusConfig.selection()
    @Published var duration = 120
    @Published var startTime = Calendar.current.startOfDay(for: Date()).addingTimeInterval(5*3600)
    @Published var permission = false
    @Published var message: String?
    @Published var now = Date()
    @Published var dailyEnabled = false
    let center = DeviceActivityCenter()
    init() {
        if let p = FocusConfig.prefs {
            if [30,60,120,240].contains(p.integer(forKey: "dailyDuration")) { duration = p.integer(forKey: "dailyDuration") }
            if p.object(forKey: "dailyStart") != nil {
                let m = p.integer(forKey: "dailyStart")
                if let date = Calendar.current.date(bySettingHour: m/60, minute: m%60, second: 0, of: Date()) { startTime = date }
            }
        }
        refresh()
    }
    var validSelection: Bool {
        selection.categoryTokens.isEmpty && (!selection.applicationTokens.isEmpty || !selection.webDomainTokens.isEmpty)
    }
    var activeUntil: Date? {
        guard permission else { return nil }
        let manual = FocusConfig.manualEnd()
        let daily = FocusConfig.dailyEnd(now: now) ?? .distantPast
        let latest = max(manual, daily)
        return latest > now ? latest : nil
    }
    func authorize() async {
        do { try await AuthorizationCenter.shared.requestAuthorization(for: .individual); refresh() }
        catch { message = "Autorisation non accordée : \(error.localizedDescription)" }
    }
    func refresh() {
        now = Date()
        permission = AuthorizationCenter.shared.authorizationStatus == .approved
        dailyEnabled = FocusConfig.prefs?.bool(forKey: "dailyEnabled") ?? false
        // Fail open after permission revocation or session expiry.
        if !permission || now >= FocusConfig.manualEnd() { FocusConfig.store(FocusConfig.manual).clearAllSettings() }
        if !permission || FocusConfig.dailyEnd(now: now) == nil { FocusConfig.store(FocusConfig.daily).clearAllSettings() }
    }
    func saveSelection() {
        do {
            try FocusConfig.save(selection)
            refresh()
            if activeUntil != nil {
                if now < FocusConfig.manualEnd() { FocusConfig.apply(FocusConfig.manual) }
                if FocusConfig.dailyEnd(now: now) != nil { FocusConfig.apply(FocusConfig.daily) }
            }
        } catch { message = error.localizedDescription }
    }
    func start() {
        guard permission && validSelection && activeUntil == nil else { return }
        guard let p = FocusConfig.prefs else { message = FocusConfig.FocusError.group.localizedDescription; return }
        let start = Date()
        let end = start.addingTimeInterval(Double(duration)*60)
        let cal = Calendar.current
        let components: Set<Calendar.Component> = [.year,.month,.day,.hour,.minute,.second]
        let schedule = DeviceActivitySchedule(intervalStart: cal.dateComponents(components, from: start),
                                               intervalEnd: cal.dateComponents(components, from: end), repeats: false)
        do {
            try FocusConfig.save(selection)
            p.set(end.timeIntervalSince1970, forKey: "manualEnd")
            try center.startMonitoring(FocusConfig.manual, during: schedule)
            // Do not apply a shield if no reliable end interval was registered.
            guard let interval = schedule.nextInterval, abs(interval.end.timeIntervalSince(end)) < 2 else {
                throw FocusConfig.FocusError.schedule
            }
            FocusConfig.apply(FocusConfig.manual)
            refresh()
        } catch {
            p.removeObject(forKey: "manualEnd")
            center.stopMonitoring([FocusConfig.manual])
            FocusConfig.store(FocusConfig.manual).clearAllSettings()
            message = error.localizedDescription
        }
    }
    func scheduleDaily() {
        guard permission && validSelection else { return }
        guard let p = FocusConfig.prefs else { message = FocusConfig.FocusError.group.localizedDescription;return }
        let cal = Calendar.current
        let start = cal.component(.hour, from: startTime)*60 + cal.component(.minute, from: startTime)
        let end = (start+duration)%1440
        let schedule = DeviceActivitySchedule(intervalStart: DateComponents(hour: start/60, minute: start%60),
                                              intervalEnd: DateComponents(hour: end/60, minute: end%60), repeats: true)
        do {
            try FocusConfig.save(selection)
            // Remove old daily restrictions before registering a new schedule.
            disableDaily()
            p.set(start,forKey:"dailyStart");p.set(duration,forKey:"dailyDuration")
            p.set(true,forKey:"dailyEnabled");p.removeObject(forKey:"skipUntil")
            try center.startMonitoring(FocusConfig.daily,during:schedule)
            guard schedule.nextInterval != nil else { throw FocusConfig.FocusError.schedule }
            if FocusConfig.dailyEnd() != nil { FocusConfig.apply(FocusConfig.daily) }
            refresh()
        } catch {
            disableDaily()
            message = error.localizedDescription
        }
    }
    func stop() {
        // Pause the current daily interval only; tomorrow's scheduled session will run as usual.
        if let end = FocusConfig.dailyEnd() { FocusConfig.prefs?.set(end.timeIntervalSince1970,forKey:"skipUntil") }
        FocusConfig.prefs?.removeObject(forKey:"manualEnd")
        center.stopMonitoring([FocusConfig.manual])
        FocusConfig.store(FocusConfig.manual).clearAllSettings()
        FocusConfig.store(FocusConfig.daily).clearAllSettings()
        refresh()
    }
    func disableDaily() {
        FocusConfig.prefs?.set(false,forKey:"dailyEnabled")
        center.stopMonitoring([FocusConfig.daily])
        FocusConfig.store(FocusConfig.daily).clearAllSettings()
        refresh()
    }
}
