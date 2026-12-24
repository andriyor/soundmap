// Synthesized audio preview: the source sound, filtered and scaled the way the path changes it.
import type { Sound } from './presets'
import { absorptionDbPerM } from './physics/physics'

export type Playback = {
  sound: Sound
  LA: number // dBA at the listener
  bg: number // background dBA
  km: number
  slantM: number
  tempC: number
  humidity: number
  indoor: boolean
}

// Calibration: full scale (gain 1) ≈ 89 dBA, so a 65 dBA city sits at −24 dBFS and quiet night is near silent.
const FULL_SCALE_DBA = 89
const MAX_GAIN = 0.9
const DUR = 6
const dbaGain = (dba: number) => 10 ** ((dba - FULL_SCALE_DBA) / 20)

let ctx: AudioContext | null = null

export function stop() {
  ctx?.close()
  ctx = null
}

/** Highest frequency that loses less than 10 dB to air absorption over the path. */
export function cutoffHz(slantM: number, tempC: number, rh: number): number {
  const lost = (f: number) => absorptionDbPerM(f, tempC, rh) * slantM
  if (lost(16_000) < 10) return 16_000
  let lo = 20, hi = 16_000
  for (let i = 0; i < 30; i++) {
    const mid = Math.sqrt(lo * hi)
    if (lost(mid) < 10) lo = mid
    else hi = mid
  }
  return lo
}

/** Plays the scene; returns how many dB were cut so the speakers don't hurt (0 if none). */
export function play(p: Playback): number {
  stop()
  const c = (ctx = new AudioContext())
  const t0 = c.currentTime + 0.05
  const comp = c.createDynamicsCompressor()
  comp.connect(c.destination)

  // Background: traffic/wind-like rumble at its real relative level.
  const bg = c.createGain()
  bg.gain.value = dbaGain(p.bg)
  lowpass(c, noise(c, t0, DUR), 700).connect(bg).connect(comp)

  const air = c.createBiquadFilter()
  air.type = 'lowpass'
  air.frequency.value = cutoffHz(p.slantM, p.tempC, p.humidity)
  let tail: AudioNode = air
  if (p.indoor) tail = air.connect(lowpassNode(c, 350))
  const want = Number.isFinite(p.LA) ? dbaGain(p.LA) : 0
  const g = c.createGain()
  g.gain.value = Math.min(MAX_GAIN, want)
  tail.connect(g).connect(comp)

  // Far away, echoes and multiple paths smear a bang into a long rumble.
  RECIPES[p.sound](c, air, t0 + 0.8, 1 + Math.min(p.km, 300) / 40)
  setTimeout(() => ctx === c && stop(), (DUR + 1) * 1000)
  return want > MAX_GAIN ? 20 * Math.log10(want / MAX_GAIN) : 0
}

// ---------- building blocks ----------

function noise(c: AudioContext, t: number, secs: number): AudioBufferSourceNode {
  const b = c.createBuffer(1, Math.ceil(c.sampleRate * secs), c.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const s = c.createBufferSource()
  s.buffer = b
  s.start(t)
  return s
}

const lowpassNode = (c: AudioContext, f: number, q = 0.7) => new BiquadFilterNode(c, { type: 'lowpass', frequency: f, Q: q })
const lowpass = (c: AudioContext, n: AudioNode, f: number) => n.connect(lowpassNode(c, f))
const bandpass = (c: AudioContext, n: AudioNode, f: number, q: number) => n.connect(new BiquadFilterNode(c, { type: 'bandpass', frequency: f, Q: q }))

/** Gain envelope: fast attack, hold, exponential decay. */
function env(c: AudioContext, n: AudioNode, out: AudioNode, t: number, peak: number, attack: number, hold: number, decay: number) {
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + attack)
  g.gain.setValueAtTime(peak, t + attack + hold)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + decay)
  n.connect(g).connect(out)
}

function osc(c: AudioContext, type: OscillatorType, f: number, t: number, secs: number): OscillatorNode {
  const o = new OscillatorNode(c, { type, frequency: f })
  o.start(t)
  o.stop(t + secs)
  return o
}

function thump(c: AudioContext, out: AudioNode, t: number, f: number, peak: number, decay: number) {
  const o = osc(c, 'sine', f * 2, t, decay + 0.1)
  o.frequency.exponentialRampToValueAtTime(f, t + 0.15)
  env(c, o, out, t, peak, 0.005, 0, decay)
}

const CONT = 4 // seconds of continuous sources

const RECIPES: Record<Sound, (c: AudioContext, out: AudioNode, t: number, stretch: number) => void> = {
  blast(c, out, t, s) {
    env(c, lowpass(c, noise(c, t, 6), 1200), out, t, 1, 0.003, 0.05, 0.8 * s)
    thump(c, out, t, 35, 1, 1.2 * s)
  },
  boom(c, out, t) {
    for (const dt of [0, 0.18]) {
      env(c, lowpass(c, noise(c, t + dt, 0.5), 2500), out, t + dt, 1, 0.002, 0.01, 0.15)
      thump(c, out, t + dt, 30, 0.8, 0.4)
    }
    env(c, lowpass(c, noise(c, t, 3), 200), out, t + 0.2, 0.3, 0.05, 0, 1.5)
  },
  thunder(c, out, t, s) {
    env(c, lowpass(c, noise(c, t, 6), 3000), out, t, 0.6, 0.005, 0, 0.3)
    for (let i = 0; i < 5; i++) env(c, lowpass(c, noise(c, t, 6), 250), out, t + 0.2 + i * 0.5 * Math.random() * s, 0.7, 0.1, 0.2, 1 + Math.random() * s)
  },
  shot(c, out, t, s) {
    env(c, noise(c, t, 2), out, t, 1, 0.001, 0.004, 0.12 * s)
    env(c, lowpass(c, noise(c, t, 2), 600), out, t + 0.05, 0.25, 0.02, 0, 0.6 * s)
  },
  buzz(c, out, t) {
    // Two-stroke engine: harsh sawtooth, rough amplitude flutter.
    const o = osc(c, 'sawtooth', 105, t, CONT)
    const lfo = osc(c, 'square', 52, t, CONT)
    const am = new GainNode(c, { gain: 0.6 })
    const depth = new GainNode(c, { gain: 0.4 })
    lfo.connect(depth).connect(am.gain)
    env(c, bandpass(c, o.connect(am), 500, 0.6), out, t, 0.8, 0.8, CONT - 1.6, 0.8)
  },
  jet(c, out, t) {
    env(c, bandpass(c, noise(c, t, CONT), 700, 0.4), out, t, 0.9, 1.2, CONT - 2.4, 1.2)
    env(c, osc(c, 'sine', 3200, t, CONT), out, t, 0.05, 1.2, CONT - 2.4, 1.2)
  },
  rocket(c, out, t) {
    env(c, lowpass(c, noise(c, t, CONT), 350), out, t, 1, 0.6, CONT - 1.4, 0.8)
    env(c, bandpass(c, noise(c, t, CONT), 2000, 0.5), out, t, 0.25, 0.6, CONT - 1.4, 0.8)
  },
  chop(c, out, t) {
    const am = new GainNode(c, { gain: 0.5 })
    osc(c, 'square', 18, t, CONT).connect(new GainNode(c, { gain: 0.5 })).connect(am.gain)
    env(c, lowpass(c, noise(c, t, CONT), 400).connect(am), out, t, 1, 0.8, CONT - 1.6, 0.8)
  },
  engine(c, out, t) {
    env(c, lowpass(c, osc(c, 'sawtooth', 55, t, CONT), 400), out, t, 0.6, 0.8, CONT - 1.6, 0.8)
    env(c, lowpass(c, noise(c, t, CONT), 900), out, t, 0.5, 0.8, CONT - 1.6, 0.8)
  },
  siren(c, out, t) {
    const o = osc(c, 'triangle', 300, t, CONT)
    o.frequency.linearRampToValueAtTime(600, t + CONT / 2)
    o.frequency.linearRampToValueAtTime(300, t + CONT)
    env(c, o, out, t, 0.8, 0.3, CONT - 0.8, 0.5)
  },
  bell(c, out, t) {
    for (const [k, a] of [[0.5, 0.6], [1, 1], [1.19, 0.5], [1.5, 0.4], [2, 0.5], [2.5, 0.25], [3, 0.2]])
      env(c, osc(c, 'sine', 400 * k, t, 5), out, t, a * 0.4, 0.003, 0, 4 / k)
  },
  voice(c, out, t) {
    const o = osc(c, 'sawtooth', 190, t, 1.6)
    const vib = osc(c, 'sine', 5, t, 1.6)
    vib.connect(new GainNode(c, { gain: 4 })).connect(o.frequency)
    const mix = new GainNode(c)
    bandpass(c, o, 750, 6).connect(mix)
    bandpass(c, o, 1200, 6).connect(mix)
    env(c, mix, out, t, 1, 0.1, 1.1, 0.3)
  },
}
