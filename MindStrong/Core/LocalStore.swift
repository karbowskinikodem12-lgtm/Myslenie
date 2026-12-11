import Foundation

// MARK: - Private on-device storage
//
// MINDSTRONG has no server, no analytics and no network code. Everything the app keeps
// (baseline, session history, sound preferences, settings) is written as JSON inside the
// app's own sandbox. On iOS each file uses `.completeFileProtectionUnlessOpen`: it is
// encrypted and cannot be opened while the device is locked, but a session that ends while
// the phone is locked (audio keeps playing) can still save its result. Deleting the app
// deletes all of it.

final class JSONFileStore<Value: Codable> {
    let url: URL

    init(filename: String, directory: URL? = nil) {
        let base = directory ?? JSONFileStore.defaultDirectory()
        self.url = base.appendingPathComponent(filename)
    }

    static func defaultDirectory() -> URL {
        let fm = FileManager.default
        let support = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? fm.temporaryDirectory
        let directory = support.appendingPathComponent("MindStrong", isDirectory: true)
        if !fm.fileExists(atPath: directory.path) {
            try? fm.createDirectory(at: directory, withIntermediateDirectories: true)
        }
        return directory
    }

    private var encoder: JSONEncoder {
        let e = JSONEncoder()
        e.dateEncodingStrategy = .iso8601
        return e
    }

    private var decoder: JSONDecoder {
        let d = JSONDecoder()
        d.dateDecodingStrategy = .iso8601
        return d
    }

    func load() -> Value? {
        guard let data = try? Data(contentsOf: url) else { return nil }
        return try? decoder.decode(Value.self, from: data)
    }

    func save(_ value: Value) throws {
        let data = try encoder.encode(value)
        #if os(iOS)
        try data.write(to: url, options: [.atomic, .completeFileProtectionUnlessOpen])
        #else
        try data.write(to: url, options: [.atomic])
        #endif
    }

    func delete() {
        try? FileManager.default.removeItem(at: url)
    }
}
