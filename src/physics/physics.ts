// Core acoustics: atmosphere, absorption, blast, hearing.

export const DZ = 50 // m, altitude table step
export const ZMAX = 100_000 // m, rays above this are lost (thermosphere ignored)

export type Weather = {
  tempC: number // ground temperature
  humidity: number // %
  inversionK: number // temperature change over the lowest 300 m (+ = night inversion, - = sun-heated ground)
  windSpeed: number // m/s near ground
  windFrom: number // deg, where the wind blows from
  jetSpeed: number // m/s, stratospheric wind (~55 km)
  jetFrom: number // deg
}

// K/km lapse rates above the boundary layer, US Standard Atmosphere shape shifted to the ground temperature.
const LAYERS: [top: number, rate: number][] = [
  [11_000, -6.5], [20_000, 0], [32_000, 1], [47_000, 2.8], [51_000, 0], [71_000, -2.8], [86_000, -2], [ZMAX, 0],
]

export function temperatureK(z: number, w: Weather): number {
  const t0 = w.tempC + 273.15
  if (z <= 300) return t0 + (w.inversionK * z) / 300
  let t = t0 + w.inversionK
  let from = 300
  for (const [top, rate] of LAYERS) {
    t += (rate * (Math.min(z, top) - from)) / 1000
    if (z <= top) break
    from = top
  }
  return t
}

export const soundSpeed = (tK: number) => 20.05 * Math.sqrt(tK)

const rad = (d: number) => (d * Math.PI) / 180

/** Wind vector [east, north] m/s at altitude z. */
export function windAt(z: number, w: Weather): [number, number] {
  const surface = w.windSpeed * Math.min((Math.max(z, 2) / 10) ** 0.14, 2) * (z < 3000 ? 1 : Math.max(0, 1 - (z - 3000) / 5000))
  const jet = w.jetSpeed * Math.exp(-(((z - 55_000) / 15_000) ** 2))
  // "from" direction → vector points the opposite way
  return [
    -surface * Math.sin(rad(w.windFrom)) - jet * Math.sin(rad(w.jetFrom)),
    -surface * Math.cos(rad(w.windFrom)) - jet * Math.cos(rad(w.jetFrom)),
  ]
}

export type Atmosphere = { c: Float64Array; u: Float64Array; v: Float64Array }

export function atmosphere(w: Weather): Atmosphere {
  const n = ZMAX / DZ + 1
  const c = new Float64Array(n), u = new Float64Array(n), v = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    c[i] = soundSpeed(temperatureK(i * DZ, w))
    ;[u[i], v[i]] = windAt(i * DZ, w)
  }
  return { c, u, v }
}

/** Effective sound speed along a horizontal direction: c + wind component. This is what bends rays. */
export function effectiveProfile(a: Atmosphere, azDeg: number): Float64Array {
  const ex = Math.sin(rad(azDeg)), ny = Math.cos(rad(azDeg))
  const out = new Float64Array(a.c.length)
  for (let i = 0; i < out.length; i++) out[i] = a.c[i] + a.u[i] * ex + a.v[i] * ny
  return out
}

/** ISO 9613-1 atmospheric absorption, dB per metre. */
export function absorptionDbPerM(f: number, tempC: number, rh: number, pKpa = 101.325): number {
  const T = tempC + 273.15, T0 = 293.15, T01 = 273.16, pr = 101.325, pa = pKpa / pr
  const psat = 10 ** (-6.8346 * (T01 / T) ** 1.261 + 4.6151)
  const h = (rh * psat) / pa
  const frO = pa * (24 + (4.04e4 * h * (0.02 + h)) / (0.391 + h))
  const frN = pa * (T / T0) ** -0.5 * (9 + 280 * h * Math.exp(-4.17 * ((T / T0) ** (-1 / 3) - 1)))
  const f2 = f * f
  return (
    8.686 * f2 *
    (1.84e-11 / pa * Math.sqrt(T / T0) +
      (T / T0) ** -2.5 * ((0.01275 * Math.exp(-2239.1 / T)) / (frO + f2 / frO) + (0.1068 * Math.exp(-3352 / T)) / (frN + f2 / frN)))
  )
}

/** A-weighting: how much quieter the ear perceives a frequency (dB). */
export function aWeight(f: number): number {
  const f2 = f * f
  const ra = (12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2))
  return 20 * Math.log10(ra) + 2
}

/** Kinney–Graham peak overpressure (Pa) of a TNT charge at distance r (m). Ground burst reflects → ×1.8 charge. */
export function overpressurePa(tntKg: number, r: number, surface: boolean): number {
  const z = Math.max(r, 0.5) / Math.cbrt(tntKg * (surface ? 1.8 : 1))
  const ratio = (808 * (1 + (z / 4.5) ** 2)) / Math.sqrt((1 + (z / 0.048) ** 2) * (1 + (z / 0.32) ** 2) * (1 + (z / 1.35) ** 2))
  return ratio * 101_325
}

/** Distance (m) where overpressure falls to pa. */
export function radiusForPa(tntKg: number, pa: number, surface: boolean): number {
  let lo = 0.5, hi = 2e6
  for (let i = 0; i < 60; i++) {
    const mid = Math.sqrt(lo * hi)
    if (overpressurePa(tntKg, mid, surface) > pa) lo = mid
    else hi = mid
  }
  return lo
}

export const paToDb = (pa: number) => 20 * Math.log10(pa / 2e-5)
export const dbToPa = (db: number) => 2e-5 * 10 ** (db / 20)
