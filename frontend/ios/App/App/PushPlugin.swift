import Capacitor
import UIKit
import UserNotifications

/// Push notifications (frontend/src/native/push.js): asks to allow them, gets
/// this phone's device token from Apple, and reports taps on them. The token
/// arrives through AppDelegate, which forwards it as a Capacitor notification.
@objc(PushPlugin)
public class PushPlugin: CAPPlugin, CAPBridgedPlugin, NotificationHandlerProtocol {
    public let identifier = "PushPlugin"
    public let jsName = "Push"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "permission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "register", returnType: CAPPluginReturnPromise),
    ]

    /// register() calls waiting for Apple's token (only touched on the main thread).
    private var waiting: [CAPPluginCall] = []

    override public func load() {
        bridge?.notificationRouter.pushNotificationHandler = self
        let center = NotificationCenter.default
        center.addObserver(
            self, selector: #selector(didRegister(_:)),
            name: .capacitorDidRegisterForRemoteNotifications, object: nil)
        center.addObserver(
            self, selector: #selector(didFailToRegister(_:)),
            name: .capacitorDidFailToRegisterForRemoteNotifications, object: nil)
    }

    /// "granted", "denied" or "prompt" (not asked yet). Never shows the prompt.
    @objc func permission(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            switch settings.authorizationStatus {
            case .authorized, .provisional, .ephemeral: call.resolve(["status": "granted"])
            case .denied: call.resolve(["status": "denied"])
            default: call.resolve(["status": "prompt"])
            }
        }
    }

    /// Asks to allow notifications (iOS only shows this once), then resolves
    /// with the device token. Rejects when they aren't allowed.
    @objc func register(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) {
            granted, _ in
            guard granted else {
                call.reject("Notifications aren't allowed")
                return
            }
            DispatchQueue.main.async {
                self.waiting.append(call)
                UIApplication.shared.registerForRemoteNotifications()
            }
        }
    }

    @objc private func didRegister(_ notification: Notification) {
        guard let data = notification.object as? Data else { return }
        let token = data.map { String(format: "%02x", $0) }.joined()
        // Xcode builds get tokens for Apple's test push server.
        #if DEBUG
            let sandbox = true
        #else
            let sandbox = false
        #endif
        waiting.forEach { $0.resolve(["token": token, "sandbox": sandbox]) }
        waiting.removeAll()
    }

    @objc private func didFailToRegister(_ notification: Notification) {
        let message = (notification.object as? Error)?.localizedDescription ?? "Couldn't register"
        waiting.forEach { $0.reject(message) }
        waiting.removeAll()
    }

    // MARK: NotificationHandlerProtocol

    /// While the app is open, notifications still show as a banner.
    public func willPresent(notification: UNNotification) -> UNNotificationPresentationOptions {
        return [.banner, .list, .sound]
    }

    /// A tap: tells the page where to open. Kept until the page is listening,
    /// for a tap that launched the app.
    public func didReceive(response: UNNotificationResponse) {
        let open = response.notification.request.content.userInfo["open"] as? String ?? ""
        notifyListeners("opened", data: ["open": open], retainUntilConsumed: true)
    }
}
