import Foundation

// Offline renderer used to *listen to* and verify the adaptive soundscape.
//
// It drives the real AdaptiveController and SoundscapeSynth from the app with a
// SCRIPTED test heart-rate sequence. This tool is never part of the iOS app, and the
// app itself never generates or simulates heart-rate data.
//
// Build & run (macOS or Linux):  ./Tools/render-demo.sh  → writes mindstrong-demo.wav

let sampleRate = 32_000.0
let duration = 300.0
let outputPath = CommandLine.arguments.dropFirst().first ?? "mindstrong-demo.wav"
let timelinePath = outputPath.replacingOccurrences(of: ".wav", with: "") + "-timeline.csv"
var timeline = "t,test_hr,smoothed_hr,calm,state,breathing\n"

/// Test script: resting → sustained rise → back to resting.
func scriptedHeartRate(at t: Double) -> Double {
    switch t {
    case ..<40: return 62 + sin(t / 5)
    case ..<60: return 62 + (t - 40)            // rising
    case ..<165: return 82 + sin(t / 4) * 1.5   // sustained elevation
    case ..<185: return 82 - (t - 165)          // easing
    default: return 62 + sin(t / 6)
    }
}

let start = Date(timeIntervalSince1970: 0)
let baseline = BaselineProfile(restingBPM: 62, variability: 2.5, updatedAt: start, sampleCount: 40)
let engine = AdaptiveController(baseline: baseline, sensitivity: .balanced, startDate: start)
let synth = SoundscapeSynth(sampleRate: sampleRate)
synth.mode = .ocean
synth.texture = .warmPad
synth.master = 0.8
synth.gateOpen = true

let block = 320 // 10 ms
let left = UnsafeMutablePointer<Float>.allocate(capacity: block)
let right = UnsafeMutablePointer<Float>.allocate(capacity: block)
var pcm = [Int16]()
pcm.reserveCapacity(Int(duration * sampleRate) * 2)

var nextTick = 0.0
var nextSample = 0.0
var breathingStart: Double?
var lastState: AdaptiveState?
var t = 0.0
while t < duration {
    if t >= nextSample {
        engine.ingest(HeartRateSample(bpm: scriptedHeartRate(at: t), date: start.addingTimeInterval(t)))
        nextSample += 5
    }
    if t >= nextTick {
        let out = engine.update(now: start.addingTimeInterval(t), movement: 0)
        synth.calm = Float(out.calmLevel)
        if out.breathingSuggested && breathingStart == nil {
            engine.acceptBreathingSuggestion()   // as if the user tapped "Breathe with me"
            breathingStart = t
            synth.breathGuideEnabled = true
        }
        if breathingStart != nil && (out.state == .recovering || out.state == .steady) && synth.breathGuideEnabled {
            synth.breathGuideEnabled = false
        }
        timeline += String(format: "%.0f,%.1f,%.2f,%.3f,", t, scriptedHeartRate(at: t), out.smoothedBPM ?? 0, out.calmLevel)
            + out.state.rawValue + (synth.breathGuideEnabled ? ",1\n" : ",0\n")
        if out.state != lastState {
            let name = out.state.rawValue.padding(toLength: 17, withPad: " ", startingAt: 0)
            print(String(format: "%6.1fs  ", t) + name + String(format: "hr %5.1f  calm %.2f", out.smoothedBPM ?? 0, out.calmLevel))
            lastState = out.state
        }
        nextTick += 1
    }
    if let b = breathingStart, synth.breathGuideEnabled {
        synth.breathEnvelope = Float(BreathingPattern.longExhale.phase(atElapsed: t - b).envelope)
    }
    if t > duration - 4 { synth.gateOpen = false }
    synth.render(left: left, right: right, frames: block)
    for i in 0..<block {
        pcm.append(Int16(max(-1, min(1, left[i])) * 32_000))
        pcm.append(Int16(max(-1, min(1, right[i])) * 32_000))
    }
    t += Double(block) / sampleRate
}

// Minimal 16-bit stereo WAV writer
var data = Data()
func append<T: FixedWidthInteger>(_ v: T) { var le = v.littleEndian; withUnsafeBytes(of: &le) { data.append(contentsOf: $0) } }
let byteCount = UInt32(pcm.count * 2)
data.append(contentsOf: Array("RIFF".utf8)); append(UInt32(36) + byteCount)
data.append(contentsOf: Array("WAVEfmt ".utf8)); append(UInt32(16)); append(UInt16(1)); append(UInt16(2))
append(UInt32(sampleRate)); append(UInt32(sampleRate) * 4); append(UInt16(4)); append(UInt16(16))
data.append(contentsOf: Array("data".utf8)); append(byteCount)
pcm.withUnsafeBufferPointer { data.append(UnsafeBufferPointer(start: UnsafeRawPointer($0.baseAddress!).assumingMemoryBound(to: UInt8.self), count: pcm.count * 2)) }
try data.write(to: URL(fileURLWithPath: outputPath))
try timeline.write(toFile: timelinePath, atomically: true, encoding: .utf8)
print("wrote \(outputPath) (\(Int(duration)) s) and \(timelinePath)")
