import Foundation

// MARK: - Real-time soundscape synthesiser
//
// Generates every sound in MINDSTRONG procedurally: four ambient beds (ocean, rain, wind,
// deep space), three calming textures (warm pad, singing bowls, soft hush) and the breathing
// guide. Because nothing is pre-recorded, the adaptive engine can morph the mix smoothly:
//
//   calm = 0  → the chosen ambient bed, bright and present
//   calm ↑    → the ambient bed is low-passed and lowered, the calming texture fades in
//   breathing → a soft tone and "air" swell follow the breathing pattern
//
// Threading: `render` runs on the real-time audio thread. It never allocates, locks or
// calls Objective-C. The main thread writes a few Float/Int32 controls into a
// pre-allocated struct; the audio thread reads them and smooths every change, so there
// are no clicks. 32-bit aligned stores are atomic on Apple silicon, which is the
// standard approach for parameter passing in Core Audio render callbacks.

struct SynthControls {
    var master: Float = 0.75
    var calm: Float = 0
    var mode: Int32 = 0
    var texture: Int32 = 0
    var breathGuide: Float = 0
    var breathEnvelope: Float = 0
    /// 1 = playing, 0 = fading out.
    var gate: Float = 0
}

struct SynthMeter {
    var rms: Float = 0
    var calm: Float = 0
    var breath: Float = 0
    /// 0…1 "motion" of the ambient bed (wave swell, gusts…), for visualisation.
    var motion: Float = 0
    var gate: Float = 0
}

// MARK: DSP building blocks

struct Xorshift {
    var state: UInt32
    @inline(__always) mutating func nextUInt() -> UInt32 {
        state ^= state << 13
        state ^= state >> 17
        state ^= state << 5
        return state
    }
    /// Uniform in -1…1.
    @inline(__always) mutating func white() -> Float {
        Float(nextUInt() >> 8) * (2.0 / 16_777_215.0) - 1.0
    }
    /// Uniform in 0…1.
    @inline(__always) mutating func unit() -> Float {
        Float(nextUInt() >> 8) * (1.0 / 16_777_215.0)
    }
}

/// Paul Kellet's economy pink-noise filter.
struct PinkFilter {
    var b0: Float = 0, b1: Float = 0, b2: Float = 0
    @inline(__always) mutating func process(_ white: Float) -> Float {
        b0 = 0.99765 * b0 + white * 0.0990460
        b1 = 0.96300 * b1 + white * 0.2965164
        b2 = 0.57000 * b2 + white * 1.0526913
        return (b0 + b1 + b2 + white * 0.1848) * 0.22
    }
}

/// Leaky integrator → brown(ish) noise.
struct BrownFilter {
    var y: Float = 0
    @inline(__always) mutating func process(_ white: Float) -> Float {
        y = (y + 0.02 * white) / 1.02
        return y * 3.5
    }
}

struct OnePole {
    var y: Float = 0
    @inline(__always) mutating func lowpass(_ x: Float, _ a: Float) -> Float {
        y += a * (x - y)
        return y
    }
    static func coefficient(cutoff: Float, sampleRate: Float) -> Float {
        1 - exp(-2 * Float.pi * min(cutoff, sampleRate * 0.45) / sampleRate)
    }
}

/// Topology-preserving state-variable filter (Simper / Zavalishin).
struct SVF {
    var ic1: Float = 0, ic2: Float = 0
    @inline(__always) mutating func process(_ v0: Float, g: Float, k: Float) -> (low: Float, band: Float) {
        let a1 = 1 / (1 + g * (g + k))
        let a2 = g * a1
        let a3 = g * a2
        let v3 = v0 - ic2
        let v1 = a1 * ic1 + a2 * v3
        let v2 = ic2 + a2 * ic1 + a3 * v3
        ic1 = 2 * v1 - ic1
        ic2 = 2 * v2 - ic2
        return (v2, v1)
    }
    static func g(cutoff: Float, sampleRate: Float) -> Float {
        tan(Float.pi * min(cutoff, sampleRate * 0.45) / sampleRate)
    }
}

struct Oscillator {
    var phase: Float = 0
    @inline(__always) mutating func next(_ increment: Float) -> Float {
        let value = sin(phase)
        phase += increment
        if phase >= 2 * Float.pi { phase -= 2 * Float.pi }
        return value
    }
}

struct BowlVoice {
    var p1 = Oscillator(), p2 = Oscillator(), p3 = Oscillator(), pb = Oscillator()
    var e1: Float = 0, e2: Float = 0, e3: Float = 0
    var attack: Float = 1
    var frequency: Float = 220
    var pan: Float = 0.5
}

// MARK: Synth

final class SoundscapeSynth {
    let sampleRate: Float
    private let controls: UnsafeMutablePointer<SynthControls>
    private let meterStorage: UnsafeMutablePointer<SynthMeter>

    private static let blockSize = 32
    private static let twoPi = 2 * Float.pi

    // Smoothed control values (control rate)
    private var sMaster: Float = 0.75
    private var sCalm: Float = 0
    private var sBreathGuide: Float = 0
    private var sBreathEnv: Float = 0
    private var sGate: Float = 0
    private var modeGain: (Float, Float, Float, Float) = (1, 0, 0, 0)
    private var textureGain: (Float, Float, Float) = (1, 0, 0)

    private var time: Double = 0
    private var rngL = Xorshift(state: 0x9E37_79B9)
    private var rngR = Xorshift(state: 0x85EB_CA6B)
    private var rngC = Xorshift(state: 0xC2B2_AE35)

    // Ocean
    private var wavePhase: Float = 0
    private var wavePeriod: Float = 9
    private var swell: Float = 0
    private var oceanBrownL = BrownFilter(), oceanBrownR = BrownFilter()
    private var oceanLPL = OnePole(), oceanLPR = OnePole()
    private var oceanLP2L = OnePole(), oceanLP2R = OnePole()
    private var foamPinkL = PinkFilter(), foamPinkR = PinkFilter()
    private var foamLPL = OnePole(), foamLPR = OnePole()

    // Rain
    private var rainPinkL = PinkFilter(), rainPinkR = PinkFilter()
    private var rainSVFL = SVF(), rainSVFR = SVF()
    private var rainBodyL = OnePole(), rainBodyR = OnePole()
    private var dropEnvL: Float = 0, dropEnvR: Float = 0
    private var dropHPL = OnePole(), dropHPR = OnePole()

    // Wind
    private var gust: Float = 0.4
    private var gustTarget: Float = 0.4
    private var gustTimer: Float = 0
    private var windSVFL = SVF(), windSVFR = SVF()
    private var windBrownL = BrownFilter(), windBrownR = BrownFilter()
    private var windLPL = OnePole(), windLPR = OnePole()

    // Deep space
    private static let cosmosFrequencies: [Float] = [55.0, 82.41, 110.0, 164.81, 220.0, 329.63, 659.26]
    private static let cosmosAmplitudes: [Float] = [0.50, 0.34, 0.28, 0.17, 0.11, 0.06, 0.025]
    private static let cosmosRates: [Float] = [0.021, 0.034, 0.047, 0.029, 0.061, 0.083, 0.11]
    private var cosmosOscL = [Oscillator](repeating: Oscillator(), count: 7)
    private var cosmosOscR = [Oscillator](repeating: Oscillator(), count: 7)
    private var cosmosLevels = [Float](repeating: 0, count: 7)
    private var cosmosBrown = BrownFilter()
    private var cosmosLP = OnePole()

    // Warm pad
    private static let padFrequencies: [Float] = [65.41, 98.0, 130.81, 196.0, 261.63]
    private static let padAmplitudes: [Float] = [0.42, 0.33, 0.24, 0.14, 0.06]
    private var padOscL = [Oscillator](repeating: Oscillator(), count: 5)
    private var padOscR = [Oscillator](repeating: Oscillator(), count: 5)
    private var padBreath: Float = 1

    // Singing bowls
    private static let bowlFrequencies: [Float] = [196.0, 220.0, 261.63, 293.66, 329.63]
    private var bowls = [BowlVoice](repeating: BowlVoice(), count: 3)
    private var nextBowl = 0
    private var bowlTimer: Float = 1.5
    private var lastBowlFrequency = 2

    // Soft hush
    private var hushBrownL = BrownFilter(), hushBrownR = BrownFilter()
    private var hushLP1L = OnePole(), hushLP1R = OnePole(), hushLP2L = OnePole(), hushLP2R = OnePole()

    // Breathing guide
    private var guideOsc1 = Oscillator(), guideOsc2 = Oscillator()
    private var guidePink = PinkFilter()
    private var guideSVF = SVF()
    private var guideLP = OnePole()

    // Global softening filter on the ambient bed
    private var softL1 = OnePole(), softL2 = OnePole(), softR1 = OnePole(), softR2 = OnePole()

    // Metering
    private var meterRMS: Float = 0

    init(sampleRate: Double) {
        self.sampleRate = Float(sampleRate)
        controls = UnsafeMutablePointer<SynthControls>.allocate(capacity: 1)
        controls.initialize(to: SynthControls())
        meterStorage = UnsafeMutablePointer<SynthMeter>.allocate(capacity: 1)
        meterStorage.initialize(to: SynthMeter())
        for i in 0..<7 {
            cosmosOscL[i].phase = Float(i) * 0.9
            cosmosOscR[i].phase = Float(i) * 1.7
            cosmosLevels[i] = 0.5
        }
    }

    deinit {
        controls.deinitialize(count: 1)
        controls.deallocate()
        meterStorage.deinitialize(count: 1)
        meterStorage.deallocate()
    }

    // MARK: Main-thread API

    var master: Float {
        get { controls.pointee.master }
        set { controls.pointee.master = newValue.clamped(to: 0...1) }
    }
    var calm: Float {
        get { controls.pointee.calm }
        set { controls.pointee.calm = newValue.clamped(to: 0...1) }
    }
    var mode: SoundMode {
        get { SoundMode.allCases.first { $0.synthIndex == controls.pointee.mode } ?? .ocean }
        set { controls.pointee.mode = newValue.synthIndex }
    }
    var texture: CalmTexture {
        get { CalmTexture.allCases.first { $0.synthIndex == controls.pointee.texture } ?? .warmPad }
        set { controls.pointee.texture = newValue.synthIndex }
    }
    var breathGuideEnabled: Bool {
        get { controls.pointee.breathGuide > 0.5 }
        set { controls.pointee.breathGuide = newValue ? 1 : 0 }
    }
    var breathEnvelope: Float {
        get { controls.pointee.breathEnvelope }
        set { controls.pointee.breathEnvelope = newValue.clamped(to: 0...1) }
    }
    /// Open (true) fades the whole output in; closed fades it out.
    var gateOpen: Bool {
        get { controls.pointee.gate > 0.5 }
        set { controls.pointee.gate = newValue ? 1 : 0 }
    }
    /// Latest meter values written by the audio thread.
    var meter: SynthMeter { meterStorage.pointee }

    // MARK: Render (audio thread)

    func render(left: UnsafeMutablePointer<Float>, right: UnsafeMutablePointer<Float>, frames: Int) {
        var offset = 0
        while offset < frames {
            let count = min(Self.blockSize, frames - offset)
            renderBlock(left: left + offset, right: right + offset, count: count)
            offset += count
        }
    }

    private func renderBlock(left: UnsafeMutablePointer<Float>, right: UnsafeMutablePointer<Float>, count: Int) {
        let c = controls.pointee
        let sr = sampleRate
        let dt = Float(count) / sr
        time += Double(dt)

        // ---- Control-rate smoothing
        func smooth(_ value: inout Float, _ target: Float, _ tau: Float) {
            value += (target - value) * (1 - exp(-dt / tau))
        }
        smooth(&sMaster, c.master, 0.08)
        smooth(&sCalm, c.calm, 0.6)
        smooth(&sBreathGuide, c.breathGuide, 0.8)
        smooth(&sBreathEnv, c.breathEnvelope, 0.12)
        smooth(&sGate, c.gate, c.gate > 0.5 ? 1.2 : 0.7)
        smooth(&modeGain.0, c.mode == 0 ? 1 : 0, 2.0)
        smooth(&modeGain.1, c.mode == 1 ? 1 : 0, 2.0)
        smooth(&modeGain.2, c.mode == 2 ? 1 : 0, 2.0)
        smooth(&modeGain.3, c.mode == 3 ? 1 : 0, 2.0)
        smooth(&textureGain.0, c.texture == 0 ? 1 : 0, 2.0)
        smooth(&textureGain.1, c.texture == 1 ? 1 : 0, 2.0)
        smooth(&textureGain.2, c.texture == 2 ? 1 : 0, 2.0)

        // ---- Ocean wave cycle: slow build, break, long wash
        wavePhase += dt / wavePeriod
        if wavePhase >= 1 {
            wavePhase -= 1
            wavePeriod = 7 + 4 * rngC.unit()
        }
        let waveShape: Float = wavePhase < 0.55
            ? pow(wavePhase / 0.55, 2)
            : exp(-(wavePhase - 0.55) * 5.5)
        smooth(&swell, waveShape, 0.35)

        // ---- Wind gusts: random targets, smoothly approached
        gustTimer -= dt
        if gustTimer <= 0 {
            gustTimer = 2 + 4 * rngC.unit()
            gustTarget = 0.15 + 0.85 * rngC.unit()
        }
        smooth(&gust, gustTarget, 2.2)

        // ---- Bowl strikes
        let bowlsActive = textureGain.1 > 0.001 && sCalm > 0.002
        if bowlsActive {
            bowlTimer -= dt
            if bowlTimer <= 0 {
                bowlTimer = 8 + 5 * rngC.unit()
                strikeBowl()
            }
        }

        // ---- Coefficients for this block
        let t = Float(time.truncatingRemainder(dividingBy: 10_000))
        let oceanA = OnePole.coefficient(cutoff: 180 + 1500 * swell, sampleRate: sr)
        let foamA = OnePole.coefficient(cutoff: 1800, sampleRate: sr)
        let rainG = SVF.g(cutoff: 2600, sampleRate: sr)
        let rainBodyA = OnePole.coefficient(cutoff: 700, sampleRate: sr)
        let dropHPA = OnePole.coefficient(cutoff: 2500, sampleRate: sr)
        let dropDecay = exp(-1 / (0.006 * sr))
        let dropProbability = (28 + 10 * sin(t * 0.21)) / sr
        let windCutoff = 260 + 900 * gust
        let windGL = SVF.g(cutoff: windCutoff, sampleRate: sr)
        let windGR = SVF.g(cutoff: windCutoff * 1.08, sampleRate: sr)
        let windLPA = OnePole.coefficient(cutoff: 160, sampleRate: sr)
        let cosmosLPA = OnePole.coefficient(cutoff: 260, sampleRate: sr)
        let hushA = OnePole.coefficient(cutoff: 320, sampleRate: sr)
        let hushSwell = 0.65 + 0.35 * sin(Self.twoPi * t / 14)
        padBreath = 0.78 + 0.22 * sin(Self.twoPi * t / 12)
        let softCutoff = 14_000 * pow(0.1, sCalm)
        let softA = OnePole.coefficient(cutoff: softCutoff, sampleRate: sr)
        let guideG = SVF.g(cutoff: 260 + 650 * sBreathEnv, sampleRate: sr)
        let guideLPA = OnePole.coefficient(cutoff: 900, sampleRate: sr)
        let bowlDecay1 = exp(-6.9 / (10 * sr))
        let bowlDecay2 = exp(-6.9 / (5 * sr))
        let bowlDecay3 = exp(-6.9 / (2.2 * sr))
        let bowlAttackStep = 1 / (0.04 * sr)
        for i in 0..<7 {
            cosmosLevels[i] = 0.55 + 0.45 * sin(Self.twoPi * Self.cosmosRates[i] * t + Float(i) * 1.3)
        }

        let g0 = modeGain.0, g1 = modeGain.1, g2 = modeGain.2, g3 = modeGain.3
        let tg0 = textureGain.0, tg1 = textureGain.1, tg2 = textureGain.2
        let ambientGain = 1 - 0.55 * sCalm
        let calmGain = pow(max(sCalm, 0), 0.8) * 0.95
        let guideLevel = sBreathGuide
        let breathShape = pow(max(sBreathEnv, 0), 1.5)
        let incPerHz = Self.twoPi / sr
        var energy: Float = 0

        for n in 0..<count {
            var ambL: Float = 0
            var ambR: Float = 0

            // Ocean
            if g0 > 0.0005 {
                let bl = oceanBrownL.process(rngL.white())
                let br = oceanBrownR.process(rngR.white())
                let lpl = oceanLP2L.lowpass(oceanLPL.lowpass(bl, oceanA), oceanA)
                let lpr = oceanLP2R.lowpass(oceanLPR.lowpass(br, oceanA), oceanA)
                let amplitude = 0.22 + 0.78 * swell
                let pl = foamPinkL.process(rngL.white())
                let pr = foamPinkR.process(rngR.white())
                let foamL = (pl - foamLPL.lowpass(pl, foamA)) * swell * swell * swell * 0.5
                let foamR = (pr - foamLPR.lowpass(pr, foamA)) * swell * swell * swell * 0.5
                ambL += g0 * (lpl * amplitude * 0.9 + foamL)
                ambR += g0 * (lpr * amplitude * 0.9 + foamR)
            }

            // Rain
            if g1 > 0.0005 {
                let pl = rainPinkL.process(rngL.white())
                let pr = rainPinkR.process(rngR.white())
                let bandL = rainSVFL.process(pl, g: rainG, k: 1.4).band
                let bandR = rainSVFR.process(pr, g: rainG, k: 1.4).band
                let bodyL = rainBodyL.lowpass(pl, rainBodyA)
                let bodyR = rainBodyR.lowpass(pr, rainBodyA)
                if rngC.unit() < dropProbability { dropEnvL = max(dropEnvL, 0.15 + 0.85 * rngC.unit()) }
                if rngC.unit() < dropProbability { dropEnvR = max(dropEnvR, 0.15 + 0.85 * rngC.unit()) }
                let wl = rngL.white() * dropEnvL
                let wr = rngR.white() * dropEnvR
                let dropL = wl - dropHPL.lowpass(wl, dropHPA)
                let dropR = wr - dropHPR.lowpass(wr, dropHPA)
                dropEnvL *= dropDecay
                dropEnvR *= dropDecay
                ambL += g1 * (bandL * 0.4 + bodyL * 0.36 + dropL * 0.3)
                ambR += g1 * (bandR * 0.4 + bodyR * 0.36 + dropR * 0.3)
            }

            // Wind
            if g2 > 0.0005 {
                let wl = rngL.white()
                let wr = rngR.white()
                let bandL = windSVFL.process(wl, g: windGL, k: 0.35).band
                let bandR = windSVFR.process(wr, g: windGR, k: 0.35).band
                let rumbleL = windLPL.lowpass(windBrownL.process(wl), windLPA)
                let rumbleR = windLPR.lowpass(windBrownR.process(wr), windLPA)
                let amplitude = 0.25 + 0.75 * gust
                ambL += g2 * (bandL * 0.21 * amplitude + rumbleL * 0.65)
                ambR += g2 * (bandR * 0.21 * amplitude + rumbleR * 0.65)
            }

            // Deep space
            if g3 > 0.0005 {
                var sl: Float = 0
                var sr2: Float = 0
                for i in 0..<7 {
                    let f = Self.cosmosFrequencies[i]
                    let a = Self.cosmosAmplitudes[i] * cosmosLevels[i]
                    sl += a * cosmosOscL[i].next(f * incPerHz)
                    sr2 += a * cosmosOscR[i].next((f + 0.13 + Float(i) * 0.04) * incPerHz)
                }
                let bed = cosmosLP.lowpass(cosmosBrown.process(rngC.white()), cosmosLPA)
                ambL += g3 * (sl * 0.32 + bed * 0.35)
                ambR += g3 * (sr2 * 0.32 + bed * 0.35)
            }

            // Softening filter (closes as calm rises)
            ambL = softL2.lowpass(softL1.lowpass(ambL, softA), softA) * ambientGain
            ambR = softR2.lowpass(softR1.lowpass(ambR, softA), softA) * ambientGain

            // Calming textures
            var calmL: Float = 0
            var calmR: Float = 0
            if calmGain > 0.0005 {
                if tg0 > 0.0005 {
                    var pl: Float = 0
                    var pr: Float = 0
                    for i in 0..<5 {
                        let f = Self.padFrequencies[i]
                        let a = Self.padAmplitudes[i]
                        let vl = padOscL[i].next(f * incPerHz)
                        let vr = padOscR[i].next((f + 0.22) * incPerHz)
                        pl += a * (vl + 0.18 * vl * vl * vl)
                        pr += a * (vr + 0.18 * vr * vr * vr)
                    }
                    calmL += tg0 * pl * padBreath * 0.2
                    calmR += tg0 * pr * padBreath * 0.2
                }
                if tg1 > 0.0005 {
                    var bl: Float = 0
                    var br: Float = 0
                    for v in 0..<3 where bowls[v].e1 > 0.0001 {
                        let f = bowls[v].frequency
                        bowls[v].attack = min(1, bowls[v].attack + bowlAttackStep)
                        let s = bowls[v].e1 * (bowls[v].p1.next(f * incPerHz) + 0.6 * bowls[v].pb.next((f + 0.7) * incPerHz))
                            + bowls[v].e2 * bowls[v].p2.next(f * 2.71 * incPerHz)
                            + bowls[v].e3 * bowls[v].p3.next(f * 5.15 * incPerHz)
                        let value = s * bowls[v].attack
                        bl += value * (1 - bowls[v].pan)
                        br += value * bowls[v].pan
                        bowls[v].e1 *= bowlDecay1
                        bowls[v].e2 *= bowlDecay2
                        bowls[v].e3 *= bowlDecay3
                    }
                    calmL += tg1 * bl * 0.26
                    calmR += tg1 * br * 0.26
                }
                if tg2 > 0.0005 {
                    let hl = hushLP2L.lowpass(hushLP1L.lowpass(hushBrownL.process(rngL.white()), hushA), hushA)
                    let hr = hushLP2R.lowpass(hushLP1R.lowpass(hushBrownR.process(rngR.white()), hushA), hushA)
                    calmL += tg2 * hl * hushSwell * 0.55
                    calmR += tg2 * hr * hushSwell * 0.55
                }
                calmL *= calmGain
                calmR *= calmGain
            }

            // Breathing guide
            var guide: Float = 0
            if guideLevel > 0.0005 {
                let tone = guideOsc1.next(174.61 * incPerHz) + 0.35 * guideOsc2.next(261.63 * incPerHz)
                let air = guideLP.lowpass(guideSVF.process(guidePink.process(rngC.white()), g: guideG, k: 0.8).band, guideLPA)
                guide = guideLevel * (tone * breathShape * 0.11 + air * sBreathEnv * 0.3)
            }

            let gain = sMaster * sGate
            let outL = Self.softClip((ambL + calmL + guide) * 1.4) * gain
            let outR = Self.softClip((ambR + calmR + guide) * 1.4) * gain
            left[n] = outL
            right[n] = outR
            energy += 0.5 * (outL * outL + outR * outR)
        }

        // ---- Meter
        let blockRMS = (energy / Float(max(count, 1))).squareRoot()
        meterRMS += (blockRMS - meterRMS) * (1 - exp(-dt / 0.12))
        let motion = g0 * swell + g2 * gust + g1 * 0.45 + g3 * (0.4 + 0.2 * cosmosLevels[0])
        meterStorage.pointee = SynthMeter(rms: meterRMS, calm: sCalm, breath: sBreathEnv * sBreathGuide,
                                          motion: min(1, motion), gate: sGate)
    }

    private func strikeBowl() {
        var index = Int(rngC.unit() * Float(Self.bowlFrequencies.count)) % Self.bowlFrequencies.count
        if index == lastBowlFrequency { index = (index + 2) % Self.bowlFrequencies.count }
        lastBowlFrequency = index
        let v = nextBowl
        nextBowl = (nextBowl + 1) % bowls.count
        let velocity = 0.6 + 0.4 * rngC.unit()
        bowls[v].frequency = Self.bowlFrequencies[index]
        bowls[v].e1 = velocity
        bowls[v].e2 = velocity * 0.32
        bowls[v].e3 = velocity * 0.12
        bowls[v].attack = 0
        bowls[v].pan = 0.25 + 0.5 * rngC.unit()
    }

    /// Smooth saturation (rational tanh approximation), never exceeds ±1.
    @inline(__always) static func softClip(_ x: Float) -> Float {
        let c = min(max(x, -3), 3)
        return c * (27 + c * c) / (27 + 9 * c * c)
    }
}
