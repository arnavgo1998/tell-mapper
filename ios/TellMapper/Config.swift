import Foundation

enum Config {
    /// Where the game's web page comes from.
    ///
    /// nil  → use the copy of `web/` bundled inside the app (works offline; rebuild the app to update).
    /// URL  → load the live site, e.g. "https://your-project.vercel.app". Pushing to GitHub then
    ///        updates the game without reinstalling the app.
    static let remoteURL: String? = nil
}
