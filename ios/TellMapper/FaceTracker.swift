import ARKit
import CoreImage
import ImageIO
import CoreMotion

/// Reads the TrueDepth (Face ID) sensor through ARKit and hands each frame to `onFrame`
/// as a small JSON string the web page understands:
///   { "t": ms, "tracked": bool, "b": [51 sliders], "m": [16 floats, head pose, translation in cm] }
final class FaceTracker: NSObject, ARSessionDelegate {
    /// Same order as BLEND_NAMES in web/analysis.js. Do not reorder.
    static let order: [ARFaceAnchor.BlendShapeLocation] = [
        .browDownLeft, .browDownRight, .browInnerUp, .browOuterUpLeft, .browOuterUpRight,
        .cheekPuff, .cheekSquintLeft, .cheekSquintRight,
        .eyeBlinkLeft, .eyeBlinkRight,
        .eyeLookDownLeft, .eyeLookDownRight, .eyeLookInLeft, .eyeLookInRight,
        .eyeLookOutLeft, .eyeLookOutRight, .eyeLookUpLeft, .eyeLookUpRight,
        .eyeSquintLeft, .eyeSquintRight, .eyeWideLeft, .eyeWideRight,
        .jawForward, .jawLeft, .jawOpen, .jawRight,
        .mouthClose, .mouthDimpleLeft, .mouthDimpleRight, .mouthFrownLeft, .mouthFrownRight,
        .mouthFunnel, .mouthLeft, .mouthLowerDownLeft, .mouthLowerDownRight,
        .mouthPressLeft, .mouthPressRight, .mouthPucker, .mouthRight,
        .mouthRollLower, .mouthRollUpper, .mouthShrugLower, .mouthShrugUpper,
        .mouthSmileLeft, .mouthSmileRight, .mouthStretchLeft, .mouthStretchRight,
        .mouthUpperUpLeft, .mouthUpperUpRight, .noseSneerLeft, .noseSneerRight,
    ]

    static var isSupported: Bool { ARFaceTrackingConfiguration.isSupported }

    var onFrame: ((String) -> Void)?
    var onError: ((String) -> Void)?
    /// (time in ms on the same clock as frames, base64 JPEG). Only fires while `recording` is on.
    var onSnap: ((String, String) -> Void)?

    /// The page turns this on while a face stage is on screen (live preview) and during hands (replay).
    var recording = false
    static let snapInterval: TimeInterval = 1.0 / 15   // ~15 pictures a second: live preview + replay
    static let snapWidth: CGFloat = 240           // small: they only live in memory for the replay
    /// The camera sensor is landscape. This turns it upright for a portrait phone, mirrored like a selfie.
    /// If the replay comes out sideways or upside down, this is the one line to change.
    static let snapOrientation: CGImagePropertyOrientation = .leftMirrored
    private let snapQueue = DispatchQueue(label: "tellmapper.snap", qos: .userInitiated)
    private let ciContext = CIContext()
    private var snapBusy = false
    // Frame-rate check for the game log: frames seen and face-tracked frames per 10 s.
    private var fpsWindowStart: TimeInterval = 0
    private var fpsFrames = 0
    private var fpsTracked = 0
    private var lastSnapTime: TimeInterval = 0

    private let session = ARSession()
    /// The phone's motion sensor: how fast the phone is twisting (hand fidget). No permission needed.
    private let motion = CMMotionManager()
    private var lastRot: Double?
    private(set) var running = false

    override init() {
        super.init()
        session.delegate = self
        session.delegateQueue = .main
    }

    func start() {
        guard FaceTracker.isSupported else {
            onError?("This iPhone has no Face ID sensor.")
            return
        }
        let config = ARFaceTrackingConfiguration()
        config.maximumNumberOfTrackedFaces = 1
        config.isLightEstimationEnabled = false
        // Prefer 60 fps if the device offers it.
        if let fast = ARFaceTrackingConfiguration.supportedVideoFormats
            .filter({ $0.framesPerSecond >= 60 })
            .min(by: { $0.imageResolution.width < $1.imageResolution.width }) {
            config.videoFormat = fast
        }
        session.run(config, options: [.resetTracking, .removeExistingAnchors])
        running = true
        if motion.isDeviceMotionAvailable && !motion.isDeviceMotionActive {
            motion.deviceMotionUpdateInterval = 1.0 / 60
            motion.startDeviceMotionUpdates(to: .main) { [weak self] m, _ in
                guard let r = m?.rotationRate else { return }
                self?.lastRot = (r.x * r.x + r.y * r.y + r.z * r.z).squareRoot()   // rad/s
            }
        }
        fpsWindowStart = 0; fpsFrames = 0; fpsTracked = 0
        GameLog.shared.native("tracker-start", ["fps": config.videoFormat.framesPerSecond])
    }

    func stop() {
        session.pause()
        motion.stopDeviceMotionUpdates()
        lastRot = nil
        running = false
        recording = false
    }

    // MARK: ARSessionDelegate

    func session(_ session: ARSession, didUpdate frame: ARFrame) {
        let t = String(format: "%.1f", frame.timestamp * 1000)
        snapIfDue(frame, t: t)
        countFps(frame)
        guard let face = frame.anchors.compactMap({ $0 as? ARFaceAnchor }).first, face.isTracked else {
            onFrame?("{\"t\":\(t),\"tracked\":false}")
            return
        }
        let shapes = face.blendShapes
        let b = FaceTracker.order
            .map { String(format: "%.4f", shapes[$0]?.floatValue ?? 0) }
            .joined(separator: ",")

        // Face pose relative to the phone's camera (so moving the phone doesn't count as moving your head).
        let rel = simd_mul(simd_inverse(frame.camera.transform), face.transform)
        let cols = [rel.columns.0, rel.columns.1, rel.columns.2, rel.columns.3]
        var m: [Float] = []
        for (i, c) in cols.enumerated() {
            let scale: Float = (i == 3) ? 100 : 1   // translation: metres → cm (matches MediaPipe units)
            m += [c.x * scale, c.y * scale, c.z * scale, c.w]
        }
        let ms = m.map { String(format: "%.5f", $0) }.joined(separator: ",")
        let rot = lastRot.map { String(format: ",\"r\":%.4f", $0) } ?? ""
        onFrame?("{\"t\":\(t),\"tracked\":true,\"b\":[\(b)],\"m\":[\(ms)]\(rot)}")
    }

    private func countFps(_ frame: ARFrame) {
        if fpsWindowStart == 0 { fpsWindowStart = frame.timestamp }
        fpsFrames += 1
        if frame.anchors.contains(where: { ($0 as? ARFaceAnchor)?.isTracked == true }) { fpsTracked += 1 }
        let span = frame.timestamp - fpsWindowStart
        if span >= 10 {
            GameLog.shared.native("fps", [
                "fps": (Double(fpsFrames) / span * 10).rounded() / 10,
                "trackedShare": (Double(fpsTracked) / Double(max(fpsFrames, 1)) * 100).rounded() / 100,
                "recording": recording,
            ])
            fpsWindowStart = frame.timestamp
            fpsFrames = 0
            fpsTracked = 0
        }
    }

    /// Grabs a small JPEG of the camera picture, at most one in flight so ARKit is never held up.
    private func snapIfDue(_ frame: ARFrame, t: String) {
        guard recording, onSnap != nil, !snapBusy,
              frame.timestamp - lastSnapTime >= FaceTracker.snapInterval else { return }
        snapBusy = true
        lastSnapTime = frame.timestamp
        let buffer = frame.capturedImage
        snapQueue.async { [weak self] in
            guard let self else { return }
            let jpeg = self.encode(buffer)
            DispatchQueue.main.async {
                self.snapBusy = false
                if let jpeg, self.recording { self.onSnap?(t, jpeg.base64EncodedString()) }
            }
        }
    }

    private func encode(_ buffer: CVPixelBuffer) -> Data? {
        var img = CIImage(cvPixelBuffer: buffer).oriented(FaceTracker.snapOrientation)
        let scale = FaceTracker.snapWidth / img.extent.width
        img = img.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
        let quality = CIImageRepresentationOption(rawValue: kCGImageDestinationLossyCompressionQuality as String)
        return ciContext.jpegRepresentation(of: img, colorSpace: CGColorSpaceCreateDeviceRGB(), options: [quality: 0.55])
    }

    func session(_ session: ARSession, didFailWithError error: Error) {
        GameLog.shared.native("ar-error", ["message": error.localizedDescription])
        onError?("Face tracking stopped: \(error.localizedDescription)")
    }

    func sessionWasInterrupted(_ session: ARSession) {
        GameLog.shared.native("ar-interrupted")
        onFrame?("{\"t\":0,\"tracked\":false}")
    }

    func sessionInterruptionEnded(_ session: ARSession) {
        if running { start() }
    }
}
