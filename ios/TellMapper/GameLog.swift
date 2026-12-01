import Foundation
import UIKit

/// A plain diary the game writes to: one JSON line per event (answers, timings, errors,
/// frame rate). Numbers only, never pictures. Lives in the app's Documents folder, so a
/// developer can copy it off the phone with:
///   xcrun devicectl device copy from --device <id> --domain-type appDataContainer \
///     --domain-identifier <bundle id> --source Documents/tellmapper-log.jsonl --destination .
final class GameLog {
    static let shared = GameLog()
    private let queue = DispatchQueue(label: "tellmapper.log")
    private let url: URL
    private let maxBytes = 5_000_000

    private init() {
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        url = docs.appendingPathComponent("tellmapper-log.jsonl")
        NotificationCenter.default.addObserver(forName: ProcessInfo.thermalStateDidChangeNotification, object: nil, queue: nil) { [weak self] _ in
            self?.native("thermal", ["state": ProcessInfo.processInfo.thermalState.rawValue])
        }
        let d = UIDevice.current
        native("app-start", ["ios": d.systemVersion, "model": d.model])
    }

    /// Events from native code.
    func native(_ event: String, _ data: [String: Any] = [:]) {
        var obj = data
        obj["event"] = event
        obj["src"] = "native"
        obj["ts"] = Int(Date().timeIntervalSince1970 * 1000)
        guard let json = try? JSONSerialization.data(withJSONObject: obj),
              let line = String(data: json, encoding: .utf8) else { return }
        write(line)
    }

    /// A ready-made JSON line (from the page).
    func write(_ line: String) {
        print("[TellMapper]", line)
        queue.async { [url, maxBytes] in
            let fm = FileManager.default
            if let size = (try? fm.attributesOfItem(atPath: url.path)[.size]) as? Int, size > maxBytes {
                try? fm.removeItem(at: url) // start fresh rather than grow forever
            }
            guard let data = (line + "\n").data(using: .utf8) else { return }
            if let h = try? FileHandle(forWritingTo: url) {
                h.seekToEndOfFile()
                h.write(data)
                try? h.close()
            } else {
                try? data.write(to: url)
            }
        }
    }
}
