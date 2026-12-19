import UIKit
import WebKit

// ==========================================================================
// WeakScriptMessageHandler — Evita retain cycle entre WKWebView e Controller
// ==========================================================================
final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    private weak var delegate: WKScriptMessageHandler?

    init(_ delegate: WKScriptMessageHandler) {
        self.delegate = delegate
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        delegate?.userContentController(userContentController, didReceive: message)
    }
}

// ==========================================================================
// OfflineBundleSchemeHandler — Serve www/ 100% offline com CORS para ES Modules
// ==========================================================================
final class OfflineBundleSchemeHandler: NSObject, WKURLSchemeHandler {
    private let wwwRoot: URL

    init(wwwRoot: URL) {
        self.wwwRoot = wwwRoot.standardizedFileURL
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
        guard targetURL.path.hasPrefix(wwwRoot.path),
              let data = try? Data(contentsOf: targetURL) else {
            let notFound = HTTPURLResponse(
                url: url,
                statusCode: 404,
                httpVersion: "HTTP/1.1",
                headerFields: [
                    "Content-Type": "text/plain; charset=utf-8",
                    "Access-Control-Allow-Origin": "*"
                ]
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
                "Access-Control-Allow-Origin": "*",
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
// NativeStorage — Persistência atômica em Documents/ (nunca perdida pelo iOS)
// ==========================================================================
enum NativeStorage {
    private static let themeKey = "financasPro_native_theme"

    private static var dataFileURL: URL {
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        return docs.appendingPathComponent("financaspro_data.json")
    }

    static func loadDataJSON() -> String? {
        guard let data = try? Data(contentsOf: dataFileURL),
              let json = String(data: data, encoding: .utf8),
              json.trimmingCharacters(in: .whitespacesAndNewlines).hasPrefix("[") else {
            return nil
        }
        return json
    }

    static func saveDataJSON(_ json: String) {
        guard let data = json.data(using: .utf8) else { return }
        try? data.write(to: dataFileURL, options: [.atomic])
    }

    static func loadTheme() -> String {
        let saved = UserDefaults.standard.string(forKey: themeKey)
        return saved == "light" ? "light" : "dark"
    }

    static func saveTheme(_ theme: String) {
        let normalized = theme == "light" ? "light" : "dark"
        UserDefaults.standard.set(normalized, forKey: themeKey)
    }
}

// ==========================================================================
// MainViewController — WKWebView Offline + Ponte Nativa iOS
// ==========================================================================
final class MainViewController: UIViewController, WKScriptMessageHandler, WKUIDelegate, WKNavigationDelegate {
    private var webView: WKWebView!
    private var isDarkMode = true

    override var preferredStatusBarStyle: UIStatusBarStyle {
        isDarkMode ? .lightContent : .darkContent
    }

    override func viewDidLoad() {
        super.viewDidLoad()

        let savedTheme = NativeStorage.loadTheme()
        isDarkMode = savedTheme != "light"
        applyBackgroundColor(isDark: isDarkMode)

        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true

        if let wwwURL = Bundle.main.url(forResource: "www", withExtension: nil) {
            let handler = OfflineBundleSchemeHandler(wwwRoot: wwwURL)
            config.setURLSchemeHandler(handler, forURLScheme: "financaspro")
        }

        // Injeta dados salvos em Documents/ antes de o JS carregar (100% imune a limpeza de cache do WebView)
        var bootstrapLines = ["window.__IOS_INITIAL_THEME__ = \(savedTheme == "light" ? "'light'" : "'dark'");"]
        if let savedJSON = NativeStorage.loadDataJSON() {
            bootstrapLines.append("window.__IOS_INITIAL_DATA__ = \(savedJSON);")
        }
        let bootstrapScript = WKUserScript(
            source: bootstrapLines.joined(separator: "\n"),
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        config.userContentController.addUserScript(bootstrapScript)
        config.userContentController.add(WeakScriptMessageHandler(self), name: "iosBridge")

        webView = WKWebView(frame: .zero, configuration: config)
        webView.translatesAutoresizingMaskIntoConstraints = false
        webView.uiDelegate = self
        webView.navigationDelegate = self
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.bounces = false
        webView.scrollView.keyboardDismissMode = .interactive
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        if #available(iOS 16.4, *) {
            webView.isInspectable = true
        }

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

    deinit {
        webView?.configuration.userContentController.removeScriptMessageHandler(forName: "iosBridge")
    }

    private func applyBackgroundColor(isDark: Bool) {
        view.backgroundColor = isDark
            ? UIColor(red: 2/255, green: 6/255, blue: 23/255, alpha: 1)
            : UIColor(red: 248/255, green: 250/255, blue: 252/255, alpha: 1)
    }

    // Permite apenas o bundle local offline e about:blank
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = navigationAction.request.url
        if url?.scheme == "financaspro" || url?.absoluteString == "about:blank" {
            decisionHandler(.allow)
        } else {
            decisionHandler(.cancel)
        }
    }

    // Ponte JS -> iOS Nativo
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any],
              let action = body["action"] as? String else { return }

        switch action {
        case "saveData":
            if let payload = body["payload"] as? String {
                NativeStorage.saveDataJSON(payload)
            }
        case "saveTheme":
            if let theme = body["theme"] as? String {
                NativeStorage.saveTheme(theme)
            }
        case "setSystemTheme":
            if let dark = body["isDark"] as? Bool {
                isDarkMode = dark
                NativeStorage.saveTheme(dark ? "dark" : "light")
                applyBackgroundColor(isDark: dark)
                setNeedsStatusBarAppearanceUpdate()
            }
        case "exportCsv":
            if let filename = body["filename"] as? String,
               let content = body["content"] as? String {
                shareCSV(filename: filename, content: content)
            }
        default:
            break
        }
    }

    private func shareCSV(filename: String, content: String) {
        let safeName = filename.replacingOccurrences(of: "/", with: "_")
        let tempURL = FileManager.default.temporaryDirectory.appendingPathComponent(safeName)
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
