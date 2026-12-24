import type { Source } from '../presets'
import { DZ, ZMAX, absorptionDbPerM, atmosphere, effectiveProfile, overpressurePa, paToDb, type Weather } from './physics'

export const MAX_KM = 400
export const AZ_STEP = 5

// Range bins in km: 100 m up to 10 km, then 1 km.
export const EDGES: number[] = [0]
for (let i = 1; i <= 100; i++) EDGES.push(i / 10)
for (let r = 11; r <= MAX_KM; r++) EDGES.push(r)
const NB = EDGES.length - 1

export function binOf(km: number): number {
  if (km < 0 || km >= MAX_KM) return -1
  let lo = 0, hi = NB - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (EDGES[mid] <= km) lo = mid
    else hi = mid - 1
  }
  return lo
}

// Launch elevation angles: dense near horizontal, where the interesting bending happens.
export const ANGLES: number[] = []
for (let a = -89; a < -10; a += 3) ANGLES.push(a)
for (let a = -10; a < 10; a += 0.5) ANGLES.push(a)
for (let a = 10; a <= 89; a += 1) ANGLES.push(a)

export type Hit = { x: number; s: number; t: number } // range m, path m, time s
export type Ray = { angle: number; hits: Hit[]; pts: number[] } // pts: flat x,z,t every ~1 km of path

/** 2D ray tracing in a stratified moving atmosphere (flat Earth). */
export function traceAzimuth(prof: Float64Array, z0: number, maxX: number, angles: number[], keep = false): Ray[] {
  const nz = prof.length - 1
  const lim = Math.PI / 2 - 1e-6
  return angles.map((angle) => {
    let th = (angle * Math.PI) / 180, x = 0, z = z0, s = 0, t = 0, next = 1000
    const hits: Hit[] = [], pts: number[] = keep ? [0, z0, 0] : []
    while (x < maxX && z < ZMAX) {
      const ds = Math.min(500, Math.max(5, 0.02 * s))
      const fi = z / DZ, i = Math.min(nz - 1, fi | 0)
      const c = prof[i] + (prof[i + 1] - prof[i]) * (fi - i)
      // Rays bend towards lower sound speed: dθ/ds = -(cosθ / c)·dc/dz
      th = Math.max(-lim, Math.min(lim, th - ((Math.cos(th) / c) * (prof[i + 1] - prof[i]) / DZ) * ds))
      x += Math.cos(th) * ds
      z += Math.sin(th) * ds
      s += ds
      t += ds / c
      if (z < 0) {
        z = -z
        th = -th
        hits.push({ x, s, t })
      }
      if (keep && s >= next) {
        pts.push(x, z, t)
        next += 1000
      }
    }
    if (keep) pts.push(x, z, t)
    return { angle, hits, pts }
  })
}

/** Unweighted peak/level (dB) at path length r from the source, spreading only. */
export function sourceLevel(src: Source, r: number): number {
  r = Math.max(r, 1)
  if (src.kind === 'explosion') return paToDb(overpressurePa(src.tntKg!, r, src.alt < 50))
  return src.l1! - 20 * Math.log10(r)
}

export type Field = { level: Float32Array[]; time: Float32Array[]; lit: Uint8Array[] }

const GROUND_LOSS = 2 // dB per ground bounce (soil absorption + leakage from shallow ducts)
// shortcut: shadow zones get a flat diffraction/turbulence penalty; real values depend on terrain and turbulence.
const shadowPenalty = (kmIntoShadow: number) => Math.min(60, 12 + 0.4 * kmIntoShadow)

export function computeAzimuth(src: Source, prof: Float64Array, alpha: number) {
  const level = new Float32Array(NB).fill(-Infinity)
  const time = new Float32Array(NB).fill(Infinity)
  const lit = new Uint8Array(NB)
  const z0 = Math.max(src.alt, 2)
  const rays = traceAzimuth(prof, z0, MAX_KM * 1000, ANGLES)

  const put = (x: number, s: number, t: number, bounce: number) => {
    const i = binOf(x / 1000)
    if (i < 0) return
    const L = sourceLevel(src, s) - alpha * s - bounce * GROUND_LOSS
    if (L > level[i]) level[i] = L
    if (t < time[i]) time[i] = t
    lit[i] = 1
  }

  rays.forEach((ray, r) => {
    const nextRay = rays[r + 1]
    ray.hits.forEach((h, k) => {
      put(h.x, h.s, h.t, k + 1)
      const h2 = nextRay?.hits[k]
      // A "ray tube" between neighbouring rays covers the ground between their landing points.
      if (!h2 || Math.abs(h2.x - h.x) > 50_000) return
      const a = binOf(Math.min(h.x, h2.x) / 1000), b = binOf(Math.max(h.x, h2.x) / 1000)
      for (let j = Math.max(a, 0); j <= (b < 0 ? NB - 1 : b); j++) {
        const x = ((EDGES[j] + EDGES[j + 1]) / 2) * 1000
        const f = Math.min(1, Math.max(0, (x - h.x) / (h2.x - h.x || 1)))
        put(x, h.s + (h2.s - h.s) * f, h.t + (h2.t - h.t) * f, k + 1)
      }
    })
  })

  // Edge of the direct zone: end of the first lit stretch (gaps under 2 km are just ray spacing).
  let edge = 0
  for (let j = 0; j < NB; j++) {
    if (lit[j]) edge = EDGES[j + 1]
    else if (EDGES[j] > edge + 2) break
  }

  // Nothing lands here geometrically: diffracted sound from the direct zone, or scatter from lit bins within 3 km.
  const rayLevel = level.slice()
  const c0 = prof[0]
  for (let j = 0; j < NB; j++) {
    if (lit[j]) continue
    const rk = EDGES[j]
    const r = Math.hypot(((rk + EDGES[j + 1]) / 2) * 1000, z0)
    let L = sourceLevel(src, r) - alpha * r - shadowPenalty(Math.max(0, rk - edge))
    for (let k = binOf(Math.max(0, rk - 3)), hi = binOf(Math.min(MAX_KM - 1, rk + 3)); k <= hi; k++)
      if (lit[k]) L = Math.max(L, rayLevel[k] - 6)
    level[j] = L
    time[j] = r / c0
  }
  return { level, time, lit }
}

export function computeField(src: Source, w: Weather): Field {
  const atm = atmosphere(w)
  const alpha = absorptionDbPerM(src.freq, w.tempC, w.humidity)
  const f: Field = { level: [], time: [], lit: [] }
  for (let az = 0; az < 360; az += AZ_STEP) {
    const r = computeAzimuth(src, effectiveProfile(atm, az), alpha)
    f.level.push(r.level)
    f.time.push(r.time)
    f.lit.push(r.lit)
  }
  return f
}

export function sample(field: Field, azDeg: number, km: number) {
  const a = Math.round((((azDeg % 360) + 360) % 360) / AZ_STEP) % field.level.length
  const j = binOf(km)
  if (j < 0) return null
  return { level: field.level[a][j], time: field.time[a][j], lit: field.lit[a][j] === 1 }
}

// ---- Sonic boom ----
// shortcut: carpet width from a rule of thumb (≈2× altitude at Mach 2, zero at Mach 1.15 cutoff); a proper model ray-traces the Mach cone.
export const boomHalfWidthKm = (src: Source) => (src.alt / 1000) * 2.5 * Math.sqrt(Math.max(0, 1 - (1.15 / src.mach!) ** 2))
export function boomPaAt(src: Source, offTrackKm: number): number {
  const w = boomHalfWidthKm(src)
  return offTrackKm > w ? 0 : src.boomPa! * (1 - (0.6 * offTrackKm) / w)
}
