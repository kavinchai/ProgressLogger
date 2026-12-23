import Capacitor
import UIKit
import WebKit

/// The app's web view controller. Registers plugins that live in this app
/// (rather than in an npm package) with the Capacitor bridge.
class MainViewController: CAPBridgeViewController {
    private var topStop: NSKeyValueObservation?
    private var pageColor: NSKeyValueObservation?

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
        topStop = scrollView.observe(\.contentOffset) { scrollView, _ in
            let top = -scrollView.adjustedContentInset.top
            if scrollView.contentOffset.y < top {
                scrollView.contentOffset.y = top
            }
        }
    }
}
