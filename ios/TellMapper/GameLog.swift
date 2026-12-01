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

    /// Raw face data for analysis: one file per game in Documents/raw/, one JSON line per answer.
    /// Numbers only (face measurements and head pose), never pictures. Keeps the newest 40 games.
    func writeRaw(file: String, _ line: String) {
        let safe = file.filter { $0.isLetter || $0.isNumber || $0 == "-" }
        guard !safe.isEmpty else { return }
        queue.async {
            let fm = FileManager.default
            let docs = fm.urls(for: .documentDirectory, in: .userDomainMask)[0]
            let dir = docs.appendingPathComponent("raw", isDirectory: true)
            try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
            let url = dir.appendingPathComponent(safe + ".jsonl")
            if !fm.fileExists(atPath: url.path),
               let files = try? fm.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.contentModificationDateKey]),
               files.count >= 40 {
                let oldest = files.sorted {
                    let a = (try? $0.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
                    let b = (try? $1.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
                    return a < b
                }.first
                if let oldest { try? fm.removeItem(at: oldest) }
            }
            guard let data = (line + "\n").data(using: .utf8) else { return }
            if let h = try? FileHandle(forWritingTo: url) {
                h.seekToEndOfFile(); h.write(data); try? h.close()
            } else {
                try? data.write(to: url)
            }
        }
    }

    // MARK: player profiles (what the cop has learned about each player), Documents/profiles/<name>.json

    private func profileURL(_ name: String) -> URL? {
        let safe = name.filter { $0.isLetter || $0.isNumber || $0 == " " || $0 == "-" }.prefix(40)
        guard !safe.isEmpty else { return nil }
        let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("profiles", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent(String(safe) + ".json")
    }

    func saveProfile(name: String, json: String) {
        guard let url = profileURL(name) else { return }
        queue.async { try? json.data(using: .utf8)?.write(to: url, options: .atomic) }
    }

    /// The profile's JSON text, or nil if there isn't one.
    func loadProfile(name: String) -> String? {
        guard let url = profileURL(name) else { return nil }
        return queue.sync { try? String(contentsOf: url, encoding: .utf8) }
    }

    func profileNames() -> [String] {
        let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("profiles", isDirectory: true)
        let files = (try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil)) ?? []
        return files.filter { $0.pathExtension == "json" }.map { $0.deletingPathExtension().lastPathComponent }.sorted()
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
