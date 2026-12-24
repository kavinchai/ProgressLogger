import Capacitor
import UIKit
import WebKit

/// The app's web view controller. Registers plugins that live in this app
/// (rather than in an npm package) with the Capacitor bridge.
class MainViewController: CAPBridgeViewController {
    private var topStop: NSKeyValueObservation?
    private var pageColor: NSKeyValueObservation?
    /// Where the page is held while a sheet is open; nil lets it scroll.
    private var heldTop: CGFloat?

    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(HealthImportPlugin())
        bridge?.registerPluginInstance(WidgetBridgePlugin())
        bridge?.registerPluginInstance(AppleSignInPlugin())
        bridge?.registerPluginInstance(BiometricLockPlugin())
        bridge?.registerPluginInstance(PushPlugin())
        guard let webView = webView else { return }
        // The app and iOS versions, for crash reports (utils/crashReport.js).
        let info = Bundle.main.infoDictionary
        let version = info?["CFBundleShortVersionString"] as? String ?? "?"
        let build = info?["CFBundleVersion"] as? String ?? "?"
        webView.configuration.userContentController.addUserScript(
            WKUserScript(
                source: "window.appInfo = { version: '\(version) (\(build))', ios: '\(UIDevice.current.systemVersion)' };",
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true
            )
        )
        // Overscrolling shows the page's own background colour, never white:
        // the page puts its colour in <meta name="theme-color"> (useTheme.js)
        // and it's copied here whenever the theme changes.
        pageColor = webView.observe(\.themeColor, options: [.initial, .new]) { webView, _ in
            guard let color = webView.themeColor else { return }
            webView.underPageBackgroundColor = color
            webView.scrollView.backgroundColor = color
            webView.backgroundColor = color
        }
        let scrollView = webView.scrollView
        // The page's scroll bar never shows (CSS hides the ones inside the page).
        scrollView.showsVerticalScrollIndicator = false
        scrollView.showsHorizontalScrollIndicator = false
        // Scrolling past the bottom stretches and springs back like any iOS
        // list (Capacitor turns this off). The top stays put: pulling down
        // there is the page's own pull to refresh.
        scrollView.bounces = true
        scrollView.alwaysBounceHorizontal = false
        topStop = scrollView.observe(\.contentOffset) { [weak self] scrollView, _ in
            // iOS pushes the whole page up to fit the keyboard in. While a
            // sheet is open the page stays put and only the sheet moves.
            if let held = self?.heldTop {
                if scrollView.contentOffset.y != held {
                    scrollView.contentOffset.y = held
                }
                return
            }
            let top = -scrollView.adjustedContentInset.top
            if scrollView.contentOffset.y < top {
                scrollView.contentOffset.y = top
            }
        }
        webView.configuration.userContentController.add(self, name: "sheet")
        for name in [
            UIResponder.keyboardWillChangeFrameNotification,
            UIResponder.keyboardWillHideNotification,
        ] {
            NotificationCenter.default.addObserver(
                self, selector: #selector(keyboardWillChange), name: name, object: nil
            )
        }
    }

    /// Tells the page how much of it the keyboard covers (native/sheetKeyboard.js).
    @objc private func keyboardWillChange(_ note: Notification) {
        guard let webView = webView,
              let end = note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect
        else { return }
        let hiding = note.name == UIResponder.keyboardWillHideNotification
        let covered = webView.bounds.maxY - webView.convert(end, from: nil).minY
        let height = hiding ? 0 : max(covered, 0)
        webView.evaluateJavaScript("window.setKeyboardHeight?.(\(height))")
    }
}

/// native/sheetKeyboard.js says where to hold the page when a sheet opens, and
/// sends null when the last one closes.
extension MainViewController: WKScriptMessageHandler {
    func userContentController(
        _: WKUserContentController, didReceive message: WKScriptMessage
    ) {
        guard let scrollView = webView?.scrollView else { return }
        heldTop = (message.body as? NSNumber).map {
            CGFloat($0.doubleValue) - scrollView.adjustedContentInset.top
        }
    }
}
