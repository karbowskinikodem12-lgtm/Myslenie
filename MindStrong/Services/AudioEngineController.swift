import Foundation
import AVFoundation

// MARK: - Audio engine
//
// AVAudioEngine graph:  SoundscapeSynth (AVAudioSourceNode) → hall reverb → main mixer → output
// The session uses the `.playback` category with the `audio` background mode, so the
// soundscape keeps playing (and adapting) with the screen locked.

@MainActor
final class AudioEngineController: ObservableObject {
    @Published private(set) var isRunning = false
    @Published private(set) var lastError: String?

    private let engine = AVAudioEngine()
    private let reverb = AVAudioUnitReverb()
    private(set) var synth: SoundscapeSynth?
    private var sourceNode: AVAudioSourceNode?
    private var observers: [NSObjectProtocol] = []
    private var stopTask: Task<Void, Never>?
    private var wantsToRun = false

    init() {
        let center = NotificationCenter.default
        observers.append(center.addObserver(forName: AVAudioSession.interruptionNotification,
                                            object: nil, queue: .main) { [weak self] note in
            let typeValue = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
            let optionsValue = note.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt
            Task { @MainActor in self?.handleInterruption(typeValue: typeValue, optionsValue: optionsValue) }
        })
        observers.append(center.addObserver(forName: .AVAudioEngineConfigurationChange,
                                            object: engine, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.restartIfNeeded() }
        })
    }

    /// Latest output levels for the visualiser (safe to read every frame).
    var meter: SynthMeter { synth?.meter ?? SynthMeter() }

    // MARK: Lifecycle

    func start(mode: SoundMode, texture: CalmTexture, volume: Double) throws {
        stopTask?.cancel()
        stopTask = nil
        wantsToRun = true
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .default, options: [])
            try session.setActive(true)
            if synth == nil { try buildGraph() }
            guard let synth else { return }
            synth.mode = mode
            synth.texture = texture
            synth.master = Float(volume)
            synth.calm = 0
            synth.breathGuideEnabled = false
            reverb.wetDryMix = 22
            if !engine.isRunning {
                engine.prepare()
                try engine.start()
            }
            synth.gateOpen = true
            isRunning = true
            lastError = nil
        } catch {
            wantsToRun = false
            lastError = "Audio couldn't start: \(error.localizedDescription)"
            throw error
        }
    }

    /// Fades out smoothly, then stops the engine and releases the audio session.
    func stop() {
        wantsToRun = false
        synth?.gateOpen = false
        synth?.breathGuideEnabled = false
        stopTask?.cancel()
        stopTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 2_500_000_000)
            guard let self, !Task.isCancelled, !self.wantsToRun else { return }
            self.engine.pause()
            try? AVAudioSession.sharedInstance().setActive(false, options: [.notifyOthersOnDeactivation])
            self.isRunning = false
        }
    }

    // MARK: Parameters

    func setCalm(_ value: Double) {
        synth?.calm = Float(value)
        // More space and softness as calm rises.
        reverb.wetDryMix = Float(22 + 23 * value)
    }

    func setMode(_ mode: SoundMode) { synth?.mode = mode }
    func setTexture(_ texture: CalmTexture) { synth?.texture = texture }
    func setVolume(_ volume: Double) { synth?.master = Float(volume) }
    func setBreathGuide(enabled: Bool) { synth?.breathGuideEnabled = enabled }
    func setBreathEnvelope(_ value: Double) { synth?.breathEnvelope = Float(value) }

    // MARK: Graph

    private func buildGraph() throws {
        let hardwareRate = engine.outputNode.outputFormat(forBus: 0).sampleRate
        let sampleRate = hardwareRate > 0 ? hardwareRate : 48_000
        guard let format = AVAudioFormat(standardFormatWithSampleRate: sampleRate, channels: 2) else {
            throw NSError(domain: "MindStrong.Audio", code: 1,
                          userInfo: [NSLocalizedDescriptionKey: "Unsupported audio format"])
        }
        let synth = SoundscapeSynth(sampleRate: sampleRate)
        let node = AudioEngineController.makeSourceNode(synth: synth, format: format)
        reverb.loadFactoryPreset(.largeHall)
        reverb.wetDryMix = 22
        engine.attach(node)
        engine.attach(reverb)
        engine.connect(node, to: reverb, format: format)
        engine.connect(reverb, to: engine.mainMixerNode, format: format)
        engine.mainMixerNode.outputVolume = 1
        self.synth = synth
        self.sourceNode = node
    }

    /// Built in a nonisolated context so the render block carries no main-actor isolation:
    /// it is called on Core Audio's real-time thread.
    nonisolated private static func makeSourceNode(synth: SoundscapeSynth, format: AVAudioFormat) -> AVAudioSourceNode {
        AVAudioSourceNode(format: format) { _, _, frameCount, audioBufferList -> OSStatus in
            let buffers = UnsafeMutableAudioBufferListPointer(audioBufferList)
            guard buffers.count > 0,
                  let left = buffers[0].mData?.assumingMemoryBound(to: Float.self) else { return noErr }
            let right = buffers.count > 1
                ? (buffers[1].mData?.assumingMemoryBound(to: Float.self) ?? left)
                : left
            synth.render(left: left, right: right, frames: Int(frameCount))
            return noErr
        }
    }

    // MARK: Interruptions & route changes

    private func handleInterruption(typeValue: UInt?, optionsValue: UInt?) {
        guard let typeValue, let type = AVAudioSession.InterruptionType(rawValue: typeValue) else { return }
        switch type {
        case .began:
            isRunning = false
        case .ended:
            let options = AVAudioSession.InterruptionOptions(rawValue: optionsValue ?? 0)
            if options.contains(.shouldResume) { restartIfNeeded() }
        @unknown default:
            break
        }
    }

    private func restartIfNeeded() {
        guard wantsToRun, !engine.isRunning else { return }
        do {
            try AVAudioSession.sharedInstance().setActive(true)
            engine.prepare()
            try engine.start()
            isRunning = true
        } catch {
            lastError = "Audio was interrupted and couldn't resume: \(error.localizedDescription)"
        }
    }
}
