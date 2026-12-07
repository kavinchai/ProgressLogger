import Capacitor
import UIKit

/// The app's web view controller. Registers plugins that live in this app
/// (rather than in an npm package) with the Capacitor bridge.
class MainViewController: CAPBridgeViewController {
    private var topStop: NSKeyValueObservation?

    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(HealthImportPlugin())
        bridge?.registerPluginInstance(WidgetBridgePlugin())
        bridge?.registerPluginInstance(AppleSignInPlugin())
        bridge?.registerPluginInstance(BiometricLockPlugin())
        guard let scrollView = webView?.scrollView else { return }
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
