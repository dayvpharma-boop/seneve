import Foundation
import DeviceActivity
import ManagedSettings
import FamilyControls

final class FocusMonitor: DeviceActivityMonitor {
    override func intervalDidStart(for activity: DeviceActivityName) {
        super.intervalDidStart(for: activity)
        guard AuthorizationCenter.shared.authorizationStatus == .approved else {
            FocusConfig.store(activity).clearAllSettings()
            return
        }
        if activity == FocusConfig.manual, Date() < FocusConfig.manualEnd() {
            FocusConfig.apply(activity)
        } else if activity == FocusConfig.daily, FocusConfig.dailyEnd() != nil {
            FocusConfig.apply(activity)
        } else {
            FocusConfig.store(activity).clearAllSettings()
        }
    }
    override func intervalDidEnd(for activity: DeviceActivityName) {
        super.intervalDidEnd(for: activity)
        // Clear only the expired session, preserving an independently scheduled one.
        FocusConfig.store(activity).clearAllSettings()
        if activity == FocusConfig.manual {
            FocusConfig.prefs?.removeObject(forKey: "manualEnd")
        }
    }
}
