# Tell Mapper: build guide for Claude on the Mac

The owner is not a developer. They know maths and tech concepts and prefer plain explanations with analogies. Do the technical work yourself. Ask them only for things that need their hands or their Apple account (clicking in Xcode, plugging in the phone, trusting the developer on the iPhone).

## What this is

- `web/` is the game: a static site, plain HTML/CSS/JS, no build step.
- `ios/TellMapper/` is a small SwiftUI app. It runs ARKit face tracking on the **TrueDepth (Face ID) sensor** and shows the game in a `WKWebView`.
  - `FaceTracker.swift`: an `ARSession` with `ARFaceTrackingConfiguration`. Each frame becomes JSON `{t, tracked, b:[51 blendshapes], m:[16 floats]}`. `m` is the face pose relative to the camera, column-major, translation in cm.
  - `WebContainer.swift`: the web view. Frames are pushed with `evaluateJavaScript("TellMapperNative.frame(...)")`. The page talks back through `window.webkit.messageHandlers.tellmapper.postMessage({cmd})` with `cmd` = `start`, `stop`, `haptic` or `share`.
  - `BundleSchemeHandler.swift`: serves the bundled `web/` folder at `tellmapper://app/`. Needed because WebKit won't load ES modules from `file://`.
  - `Config.swift`: `remoteURL = nil` uses the bundled copy. Set it to the Vercel URL to load the live site instead.
- The order of the blendshapes in `FaceTracker.order` must match `BLEND_NAMES` in `web/analysis.js`.

## Build and run on the owner's iPhone

1. Install the tools if they're missing: Xcode from the App Store (open it once to accept the licence), then XcodeGen:
   ```bash
   brew install xcodegen
   ```
2. Generate the Xcode project from the repo root:
   ```bash
   xcodegen generate
   ```
   This creates `TellMapper.xcodeproj`. It is git-ignored, so regenerate it after changing `project.yml` or adding files.
3. Create `ios/Signing.local.xcconfig` (git-ignored, so it never reaches GitHub) with the owner's Apple team ID and a unique bundle ID:
   ```
   DEVELOPMENT_TEAM = <team ID>
   PRODUCT_BUNDLE_IDENTIFIER = com.<name>.tellmapper
   ```
   Free Apple accounts need a unique ID. `ios/Signing.xcconfig` (committed) holds placeholders and includes the local file. Don't put personal signing values in `project.yml`. Then regenerate.
4. Open the project:
   ```bash
   open TellMapper.xcodeproj
   ```
   Have the owner:
   - Go to Xcode ▸ Settings ▸ Accounts and add their Apple ID (a free account is fine).
   - In the TellMapper target ▸ Signing & Capabilities, tick "Automatically manage signing" and pick their Team.
   - Plug in the iPhone, unlock it, and tap "Trust This Computer".
   - On the iPhone: Settings ▸ Privacy & Security ▸ **Developer Mode** ▸ On (the phone restarts).
5. Choose the iPhone as the run destination and press Run (⌘R). From the command line you can also use `xcodebuild -scheme TellMapper -destination 'platform=iOS,name=<phone name>' -allowProvisioningUpdates`.
6. The first launch may fail with "Untrusted Developer". On the iPhone: Settings ▸ General ▸ VPN & Device Management ▸ their Apple ID ▸ Trust.
7. With a free account the app expires after 7 days. Re-run from Xcode to reinstall.

The simulator can't do face tracking. Test on a real iPhone X or newer, not an SE.

## Debugging

- Safari on the Mac ▸ Develop ▸ (iPhone) ▸ Tell Mapper inspects the web view. `isInspectable` is enabled. `window.TellMapper.state` holds the live session.
- If Snoop's pupil follows the head the wrong way, flip `GAZE_FLIP` in `web/app.js`.
- To check the website without the phone:
  ```bash
  cd web && python3 -m http.server 8000
  ```
  Then open http://localhost:8000. It uses the camera fallback, and "Show me a busted demo player" works with no camera at all.
- To run the statistics tests:
  ```bash
  node tests/analysis.test.mjs
  node tests/interrogation.test.mjs
  node tests/learner.test.mjs
  ```
- The interrogation mode (the cop) lives in `web/interrogation.js` (logic, no DOM) and the "interrogation" section of `web/app.js` (screens). Its balance (8 questions, "LIAR!" at 60%, face veto 0.35) was chosen by replaying real games from the phone's game log (`Documents/tellmapper-log.jsonl`, copy it off with `xcrun devicectl device copy from …`); the simulated players in `tests/interrogation.test.mjs` are a safety check, not a prediction. Re-run them after changing the detector.
- Raw face data: every answer's full sensor stream (51 face values + head pose + phone twist, 60/s, from before the question to after the answer, with its truth label) is saved per game in `Documents/raw/game-<time>.jsonl` (newest 40 games). Frame = `[ms since question, 51 × value×1000, 6 × pose×100, twist×1000]`. Copy with `xcrun devicectl device copy from … --source Documents/raw/<file>`; list with `xcrun devicectl device info files … --domain-type appDataContainer`. Use it to look for real tells (validate across games, not within one).
- Personal lie model: `web/learner.js` (235 numbers per answer from the raw stream, regularised logistic regression trained on the phone, ~10 KB). Player profiles (labelled answers, per-game learning-curve scores, the cop's habits) are saved per player in `Documents/profiles/<name>.json` (browser: localStorage). At the end of each game the model trained on earlier games scores this game (`games[].heldOut`); it only gets a say in "LIAR!" calls once `MIN_GAMES` (3) games are scored well (`reliability()`). Tests: `node tests/learner.test.mjs`.
- Analysis of real recordings: `tools/raw_tells.py` (signals consistent across games) and `tools/learning_curve.mjs` (train on some games, test on others). Real data decides; the simulated players in the tests are only a safety check.
- The app sends small camera pictures (`TellMapperNative.snap`) while a face stage is on screen (`cmd: rec`). They feed the live preview and the replays, live only in memory, and are never exported.

## Art (for whoever polishes the graphics)

The game uses 12 fruits (it used to use playing cards).

All drawn art lives in `web/art.js` as functions returning SVG strings. The game only calls these, so they can be redrawn freely (hand-written SVG, or swap in image files) as long as the signatures and states stay the same:

- `fruitSVG(fruit)` — one of the 12 fruits on a card-shaped tile, viewBox 100×140, shown from ~85 px wide (pick grid) up to ~150 px, with its name underneath. `fruit` comes from `DECK` in `web/interrogation.js` (`{ id, name, colour, …features }`). The drawing must show what the questions ask about: the colour (red, yellow, green, orange, purple) and the one obvious feature (strawberry seeds on the outside, cherries as a pair, a long banana, a spiky pineapple, a striped watermelon, a fuzzy peach). Lemon and lime are the sour ones.
- Gradient/clip ids must be unique per call (use the `nid()` helper): the same art appears many times on one page.
- Style: the game is a chunky cartoon game show (cobalt background, ink outlines, hard offset shadows). Fonts: Bungee (display), Rubik (body).
- Preview everything at phone size by serving `web/` (`python3 -m http.server`) and opening a scratch page that imports `art.js`; check the 12-card pick grid at 430 px wide.

## Things to verify on the first device run (not testable in the cloud)

- [ ] The app builds cleanly. The Swift was written without a compiler, so fix any small errors.
- [ ] The camera permission prompt appears and face tracking starts. The sensor-face sketch on the setup screen should move with your face.
- [ ] The bundled page loads through `tellmapper://` (Google Fonts load from the internet; the system font is the fallback).
- [ ] The 60 fps video format is chosen. If the tracker struggles, remove the `videoFormat` block in `FaceTracker.swift`.
- [ ] Export the evidence opens the iOS share sheet.
