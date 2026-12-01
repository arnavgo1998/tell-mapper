import ARKit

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

    private let session = ARSession()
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
    }

    func stop() {
        session.pause()
        running = false
    }

    // MARK: ARSessionDelegate

    func session(_ session: ARSession, didUpdate frame: ARFrame) {
        let t = String(format: "%.1f", frame.timestamp * 1000)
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
        onFrame?("{\"t\":\(t),\"tracked\":true,\"b\":[\(b)],\"m\":[\(ms)]}")
    }

    func session(_ session: ARSession, didFailWithError error: Error) {
        onError?("Face tracking stopped: \(error.localizedDescription)")
    }

    func sessionWasInterrupted(_ session: ARSession) {
        onFrame?("{\"t\":0,\"tracked\":false}")
    }

    func sessionInterruptionEnded(_ session: ARSession) {
        if running { start() }
    }
}
