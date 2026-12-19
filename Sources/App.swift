import UIKit
import WebKit

// ==========================================================================
// OfflineBundleSchemeHandler — Serve www/ 100% offline com suporte a ES Modules
// ==========================================================================
final class OfflineBundleSchemeHandler: NSObject, WKURLSchemeHandler {
    private let wwwRoot: URL

    init(wwwRoot: URL) {
        self.wwwRoot = wwwRoot
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(URLError(.badURL))
            return
        }

        var path = url.path
        if path.isEmpty || path == "/" {
            path = "index.html"
        } else if path.hasPrefix("/") {
            path.removeFirst()
        }

        let targetURL = wwwRoot.appendingPathComponent(path).standardizedFileURL
        guard targetURL.path.hasPrefix(wwwRoot.standardizedFileURL.path),
              let data = try? Data(contentsOf: targetURL) else {
            let notFound = HTTPURLResponse(
                url: url,
                statusCode: 404,
                httpVersion: "HTTP/1.1",
                headerFields: ["Content-Type": "text/plain; charset=utf-8"]
            )!
            urlSchemeTask.didReceive(notFound)
            urlSchemeTask.didFinish()
            return
        }

        let mime = Self.mimeType(for: targetURL.pathExtension)
        let response = HTTPURLResponse(
            url: url,
            statusCode: 200,
            httpVersion: "HTTP/1.1",
            headerFields: [
                "Content-Type": mime,
                "Content-Length": "\(data.count)",
                "Access-Control-Allow-Origin": "financaspro://app",
                "Cache-Control": "no-cache"
            ]
        )!

        urlSchemeTask.didReceive(response)
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}

    private static func mimeType(for ext: String) -> String {
        switch ext.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "js", "mjs": return "application/javascript; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "json": return "application/json; charset=utf-8"
        case "webmanifest": return "application/manifest+json; charset=utf-8"
        default: return "application/octet-stream"
        }
    }
}

// ==========================================================================
// MainViewController — WKWebView Offline + Ponte Nativa iOS (CSV e Tema)
// ==========================================================================
final class MainViewController: UIViewController, WKScriptMessageHandler, WKUIDelegate, WKNavigationDelegate {
    private var webView: WKWebView!
    private var isDarkMode = true

    override var preferredStatusBarStyle: UIStatusBarStyle {
        isDarkMode ? .lightContent : .darkContent
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 2/255, green: 6/255, blue: 23/255, alpha: 1)

        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true

        if let wwwURL = Bundle.main.url(forResource: "www", withExtension: nil) {
            let handler = OfflineBundleSchemeHandler(wwwRoot: wwwURL)
            config.setURLSchemeHandler(handler, forURLScheme: "financaspro")
        }

        config.userContentController.add(self, name: "iosBridge")

        webView = WKWebView(frame: .zero, configuration: config)
        webView.translatesAutoresizingMaskIntoConstraints = false
        webView.uiDelegate = self
        webView.navigationDelegate = self
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never

        view.addSubview(webView)
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: view.topAnchor),
            webView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor)
        ])

        if let startURL = URL(string: "financaspro://app/index.html") {
            webView.load(URLRequest(url: startURL))
        }
    }

    // Bloqueia navegação para fora do bundle offline
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if navigationAction.request.url?.scheme == "financaspro" {
            decisionHandler(.allow)
        } else {
            decisionHandler(.cancel)
        }
    }

    // Ponte JS -> iOS Nativo (exportCsv e setSystemTheme)
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any],
              let action = body["action"] as? String else { return }

        if action == "setSystemTheme", let dark = body["isDark"] as? Bool {
            isDarkMode = dark
            view.backgroundColor = dark
                ? UIColor(red: 2/255, green: 6/255, blue: 23/255, alpha: 1)
                : UIColor(red: 248/255, green: 250/255, blue: 252/255, alpha: 1)
            setNeedsStatusBarAppearanceUpdate()
        } else if action == "exportCsv",
                  let filename = body["filename"] as? String,
                  let content = body["content"] as? String {
            shareCSV(filename: filename, content: content)
        }
    }

    private func shareCSV(filename: String, content: String) {
        let tempURL = FileManager.default.temporaryDirectory.appendingPathComponent(filename)
        do {
            try ("\u{FEFF}" + content).write(to: tempURL, atomically: true, encoding: .utf8)
            let sheet = UIActivityViewController(activityItems: [tempURL], applicationActivities: nil)
            if let popover = sheet.popoverPresentationController {
                popover.sourceView = view
                popover.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
            }
            present(sheet, animated: true)
        } catch {
            let alert = UIAlertController(title: "FinançasPro", message: "Não foi possível exportar o CSV.", preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "OK", style: .default))
            present(alert, animated: true)
        }
    }

    // Suporte nativo para window.confirm() e window.alert()
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: "FinançasPro", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancelar", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "Confirmar", style: .default) { _ in completionHandler(true) })
        present(alert, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = UIAlertController(title: "FinançasPro", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(alert, animated: true)
    }
}

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        let win = UIWindow(frame: UIScreen.main.bounds)
        win.rootViewController = MainViewController()
        win.makeKeyAndVisible()
        window = win
        return true
    }
}
