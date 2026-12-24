// Synthesized audio preview: the source sound, filtered and scaled the way the path changes it.
import type { Source, Sound } from './presets'
import { absorptionDbPerM } from './physics/physics'
import { RECORDINGS } from './recordings'

export type Playback = {
  src: Source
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

  // source → surroundings (echoes) → air absorption → walls → level
  const room = new ConvolverNode(c, { buffer: outdoorIR(c, p.km), disableNormalization: true })
  const air = lowpassNode(c, cutoffHz(p.slantM, p.tempC, p.humidity))
  let tail: AudioNode = room.connect(air)
  if (p.indoor) tail = tail.connect(lowpassNode(c, 350))
  const want = Number.isFinite(p.LA) ? dbaGain(p.LA) : 0
  const g = c.createGain()
  g.gain.value = Math.min(MAX_GAIN, want)
  tail.connect(g).connect(comp)

  const rec = RECORDINGS[p.src.id]
  if (rec) playRecording(c, room, t0 + 0.8, rec.file).catch(() => RECIPES[p.src.sound](c, room, t0 + 0.8, p))
  else RECIPES[p.src.sound](c, room, t0 + 0.8, p)
  setTimeout(() => ctx === c && stop(), (DUR + 1) * 1000)
  return want > MAX_GAIN ? 20 * Math.log10(want / MAX_GAIN) : 0
}

/** A real recording, peak-normalised so its level is set by the model, faded in and out. */
async function playRecording(c: AudioContext, out: AudioNode, t: number, file: string) {
  const buf = await c.decodeAudioData(await (await fetch(`${import.meta.env.BASE_URL}sounds/${file}`)).arrayBuffer())
  let peak = 0
  for (let ch = 0; ch < buf.numberOfChannels; ch++) for (const x of buf.getChannelData(ch)) peak = Math.max(peak, Math.abs(x))
  const len = Math.min(buf.duration, CONT + 1)
  const s = new AudioBufferSourceNode(c, { buffer: buf })
  const g = new GainNode(c, { gain: 0 })
  const at = Math.max(t, c.currentTime)
  g.gain.linearRampToValueAtTime(1 / (peak || 1), at + 0.05)
  g.gain.setValueAtTime(1 / (peak || 1), at + len - 0.4)
  g.gain.linearRampToValueAtTime(0, at + len)
  s.connect(g).connect(out)
  s.start(at, 0, len)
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

const CONT = 4 // seconds of continuous sources

// ---------- physical waveforms ----------

/** Plays a pressure waveform p(t) (peak ≈ 1) sampled at the context rate. */
function wave(c: AudioContext, out: AudioNode, t: number, secs: number, p: (t: number) => number) {
  const b = c.createBuffer(1, Math.ceil(c.sampleRate * secs), c.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = p(i / c.sampleRate)
  const s = new AudioBufferSourceNode(c, { buffer: b })
  s.connect(out)
  s.start(t)
}

/** Friedlander blast wave: instant jump, decay through zero into a suction phase. */
const friedlander = (td: number, rise = 2e-4) => (t: number) => (t < rise ? t / rise : 1) * (1 - t / td) * Math.exp((-1.8 * t) / td)

/** N-wave of a sonic boom (or a supersonic bullet): two shocks with a linear ramp between. */
const nWave = (dur: number, rise: number) => (t: number) =>
  t < rise ? t / rise : t < dur ? 1 - (2 * (t - rise)) / (dur - rise) : t < dur + rise ? -1 + (t - dur) / rise : 0

// shortcut: positive-phase duration ≈ 3 ms·W^⅓, stretched ~2× by the time the wave is far (weak-shock lengthening); real curves are in Kingery–Bulmash tables.
export function blastDuration(tntKg: number, r: number): number {
  const w = Math.cbrt(tntKg * 1.8)
  return 0.003 * w * (1 + 0.25 * Math.log10(1 + r / w))
}

/** Outdoor impulse response: direct sound, a few ground/building echoes, then a diffuse tail that grows with distance. */
function outdoorIR(c: AudioContext, km: number): AudioBuffer {
  const len = 0.5 + Math.min(km, 300) * 0.02
  const b = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate)
  const d = b.getChannelData(0)
  const sr = c.sampleRate
  d[0] = 1
  for (const [dt, a] of [[0.011, 0.5], [0.037, 0.3], [0.09, 0.2], [0.21, 0.12]]) d[Math.floor(dt * (1 + km / 10) * sr) % d.length] += a
  const wet = 0.004 + 0.012 * Math.min(1, km / 50)
  let lp = 0
  for (let i = 1; i < d.length; i++) {
    lp += 0.2 * (Math.random() * 2 - 1 - lp) // soften the tail a bit
    d[i] += wet * lp * Math.exp((-4 * i) / d.length) * (1 + 3 * Math.min(1, km / 50))
  }
  return b
}

const RECIPES: Record<Sound, (c: AudioContext, out: AudioNode, t: number, p: Playback) => void> = {
  blast(c, out, t, p) {
    const td = blastDuration(p.src.tntKg!, p.slantM)
    wave(c, out, t, td * 6, friedlander(td))
  },
  boom(c, out, t, p) {
    const dur = p.src.boomMs! / 1000
    wave(c, out, t, dur + 0.05, nWave(dur, 0.002 + p.km * 1e-5)) // turbulence smears the shock rise over a few ms
  },
  thunder(c, out, t, p) {
    // Each segment of the zig-zag channel sends its own shock; farther segments arrive later.
    const spread = 1.5 + Math.min(p.km, 25) * 0.15
    const shocks = Array.from({ length: 40 }, () => ({ at: Math.random() ** 1.5 * spread, a: 0.3 + Math.random() * 0.7, d: 0.004 + Math.random() * 0.02 }))
    wave(c, out, t, spread + 0.1, (x) => shocks.reduce((sum, k) => sum + k.a * nWave(k.d, 5e-4)(x - k.at) * (x >= k.at ? 1 : 0), 0) / 3)
  },
  shot(c, out, t) {
    wave(c, out, t, 0.01, nWave(0.0004, 2e-5)) // bullet crack
    wave(c, out, t + 0.004, 0.02, friedlander(0.0015, 3e-5)) // muzzle blast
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
