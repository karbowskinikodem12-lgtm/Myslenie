import XCTest
@testable import MindStrongCore

final class SynthTests: XCTestCase {
    let sampleRate = 48_000.0

    struct Rendered { var rms: Float; var peak: Float; var finite: Bool }

    func render(_ synth: SoundscapeSynth, seconds: Double) -> Rendered {
        let frames = 512
        let left = UnsafeMutablePointer<Float>.allocate(capacity: frames)
        let right = UnsafeMutablePointer<Float>.allocate(capacity: frames)
        defer { left.deallocate(); right.deallocate() }
        var sum: Double = 0
        var count = 0
        var peak: Float = 0
        var finite = true
        let total = Int(seconds * sampleRate) / frames
        for _ in 0..<total {
            synth.render(left: left, right: right, frames: frames)
            for i in 0..<frames {
                let l = left[i], r = right[i]
                if !l.isFinite || !r.isFinite { finite = false }
                peak = max(peak, abs(l), abs(r))
                sum += Double(l * l + r * r) / 2
                count += 1
            }
        }
        return Rendered(rms: Float((sum / Double(max(count, 1))).squareRoot()), peak: peak, finite: finite)
    }

    func testGateClosedIsSilent() {
        let synth = SoundscapeSynth(sampleRate: sampleRate)
        let out = render(synth, seconds: 1)
        XCTAssertEqual(out.peak, 0, accuracy: 1e-6)
    }

    func testEveryModeProducesBoundedAudibleSound() {
        for mode in SoundMode.allCases {
            let synth = SoundscapeSynth(sampleRate: sampleRate)
            synth.mode = mode
            synth.gateOpen = true
            _ = render(synth, seconds: 4)          // let fades and filters settle
            let out = render(synth, seconds: 6)
            XCTAssertTrue(out.finite, "\(mode) produced NaN/inf")
            XCTAssertLessThanOrEqual(out.peak, 1.0, "\(mode) clips")
            XCTAssertGreaterThan(out.rms, 0.02, "\(mode) too quiet: \(out.rms)")
            XCTAssertLessThan(out.rms, 0.4, "\(mode) too loud: \(out.rms)")
            print("mode \(mode.rawValue): rms \(out.rms) peak \(out.peak)")
        }
    }

    func testEveryCalmTextureIsAudibleWhenCalm() {
        for texture in CalmTexture.allCases {
            let synth = SoundscapeSynth(sampleRate: sampleRate)
            synth.texture = texture
            synth.calm = 1
            synth.gateOpen = true
            _ = render(synth, seconds: 4)
            let out = render(synth, seconds: 14)   // long enough for at least one bowl strike
            XCTAssertTrue(out.finite)
            XCTAssertLessThanOrEqual(out.peak, 1.0)
            XCTAssertGreaterThan(out.rms, 0.02, "\(texture) too quiet")
            print("texture \(texture.rawValue) @calm=1: rms \(out.rms) peak \(out.peak)")
        }
    }

    func testCalmLevelChangesTheMix() {
        let synth = SoundscapeSynth(sampleRate: sampleRate)
        synth.mode = .rain
        synth.texture = .softHush
        synth.gateOpen = true
        _ = render(synth, seconds: 3)
        XCTAssertEqual(synth.meter.calm, 0, accuracy: 0.01)
        synth.calm = 1
        _ = render(synth, seconds: 5)
        XCTAssertEqual(synth.meter.calm, 1, accuracy: 0.02)
    }

    func testBreathingGuideFollowsEnvelope() {
        let synth = SoundscapeSynth(sampleRate: sampleRate)
        synth.master = 1
        synth.gateOpen = true
        synth.breathGuideEnabled = true
        synth.breathEnvelope = 1
        _ = render(synth, seconds: 4)
        XCTAssertGreaterThan(synth.meter.breath, 0.9)
        synth.breathEnvelope = 0
        _ = render(synth, seconds: 2)
        XCTAssertLessThan(synth.meter.breath, 0.05)
    }

    func testVolumeScalesOutput() {
        let loud = SoundscapeSynth(sampleRate: sampleRate)
        loud.master = 1; loud.gateOpen = true
        let quiet = SoundscapeSynth(sampleRate: sampleRate)
        quiet.master = 0.25; quiet.gateOpen = true
        _ = render(loud, seconds: 3); _ = render(quiet, seconds: 3)
        let a = render(loud, seconds: 3), b = render(quiet, seconds: 3)
        XCTAssertGreaterThan(a.rms, b.rms * 2.5)
    }
}
