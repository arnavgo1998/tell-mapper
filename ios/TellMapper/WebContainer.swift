import SwiftUI
import WebKit
import UIKit

/// Full-screen web view that shows the game and feeds it Face ID sensor frames.
struct WebContainer: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let c = context.coordinator
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.setURLSchemeHandler(BundleSchemeHandler(), forURLScheme: BundleSchemeHandler.scheme)

        let content = WKUserContentController()
        // Tell the page it is running inside the app, before any page script runs.
        let info = "window.TELLMAPPER_NATIVE = { sensor: 'TrueDepth', supported: \(FaceTracker.isSupported) };"
        content.addUserScript(WKUserScript(source: info, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        content.add(WeakHandler(c), name: "tellmapper")
        config.userContentController = content

        let web = WKWebView(frame: .zero, configuration: config)
        web.isOpaque = false
        web.backgroundColor = UIColor(red: 0.043, green: 0.165, blue: 0.129, alpha: 1)
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        if #available(iOS 16.4, *) { web.isInspectable = true }  // Safari ▸ Develop menu on the Mac
        c.web = web

        let url: URL
        if let remote = Config.remoteURL, let u = URL(string: remote) {
            url = u
        } else {
            url = URL(string: "\(BundleSchemeHandler.scheme)://app/index.html")!
        }
        web.load(URLRequest(url: url))
        return web
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKScriptMessageHandler {
        weak var web: WKWebView?
        let tracker = FaceTracker()

        override init() {
            super.init()
            tracker.onFrame = { [weak self] json in
                self?.web?.evaluateJavaScript("window.TellMapperNative && TellMapperNative.frame(\(json))", completionHandler: nil)
            }
            tracker.onSnap = { [weak self] t, b64 in
                // base64 is only A–Z, a–z, 0–9, + / =, so it is safe inside the quotes.
                self?.web?.evaluateJavaScript("window.TellMapperNative && TellMapperNative.snap && TellMapperNative.snap(\(t),'data:image/jpeg;base64,\(b64)')", completionHandler: nil)
            }
            tracker.onError = { [weak self] msg in
                let safe = msg.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "'", with: "\\'")
                self?.web?.evaluateJavaScript("window.TellMapperNative && TellMapperNative.error('\(safe)')", completionHandler: nil)
            }
        }

        func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let body = message.body as? [String: Any], let cmd = body["cmd"] as? String else { return }
            switch cmd {
            case "start":
                tracker.start()
                UIApplication.shared.isIdleTimerDisabled = true
            case "stop":
                tracker.stop()
                UIApplication.shared.isIdleTimerDisabled = false
            case "log":
                GameLog.shared.write((body["text"] as? String) ?? "")
            case "profile-save":
                GameLog.shared.saveProfile(name: (body["name"] as? String) ?? "", json: (body["json"] as? String) ?? "")
            case "profile-load":
                let name = (body["name"] as? String) ?? ""
                // Profile files are JSON, which is valid JavaScript, so they can be passed straight in.
                let json = GameLog.shared.loadProfile(name: name) ?? "null"
                web?.evaluateJavaScript("window.TellMapperNative && TellMapperNative.profile && TellMapperNative.profile(\(json))", completionHandler: nil)
            case "profile-list":
                let names = GameLog.shared.profileNames()
                let data = (try? JSONSerialization.data(withJSONObject: names)) ?? Data("[]".utf8)
                let list = String(data: data, encoding: .utf8) ?? "[]"
                web?.evaluateJavaScript("window.TellMapperNative && TellMapperNative.profiles && TellMapperNative.profiles(\(list))", completionHandler: nil)
            case "raw":
                GameLog.shared.writeRaw(file: (body["file"] as? String) ?? "", (body["text"] as? String) ?? "")
            case "rec":
                tracker.recording = (body["on"] as? Bool) ?? false
            case "haptic":
                UIImpactFeedbackGenerator(style: .light).impactOccurred()
            case "share":
                let name = (body["name"] as? String) ?? "tell-mapper.csv"
                let text = (body["text"] as? String) ?? ""
                share(name: name, text: text)
            default:
                break
            }
        }

        /// Opens the iOS share sheet (AirDrop, Files, Mail…) for exported data.
        private func share(name: String, text: String) {
            let safeName = name.replacingOccurrences(of: "/", with: "-")
            let url = FileManager.default.temporaryDirectory.appendingPathComponent(safeName)
            do { try text.write(to: url, atomically: true, encoding: .utf8) } catch { return }
            guard let root = web?.window?.rootViewController else { return }
            let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
            sheet.popoverPresentationController?.sourceView = web
            root.present(sheet, animated: true)
        }
    }
}

/// Avoids a retain cycle between WKUserContentController and the coordinator.
final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ target: WKScriptMessageHandler) { self.target = target }
    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(ucc, didReceive: message)
    }
}
