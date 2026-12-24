import { expect, test } from 'vitest'
import { SOURCES, WEATHERS, KYIV, CHERKASY } from '../presets'
import { bearingDistance } from '../geo'
import { computeField, sample, binOf } from './field'
import { absorptionDbPerM, aWeight, overpressurePa, radiusForPa, temperatureK } from './physics'

const winter = WEATHERS.find((w) => w.id === 'winter-night')!.w
const calm = WEATHERS.find((w) => w.id === 'calm')!.w

test('reference values', () => {
  expect(absorptionDbPerM(1000, 20, 70) * 1000).toBeCloseTo(4.7, 0) // ISO 9613-1 table: ~4.7 dB/km
  expect(aWeight(1000)).toBeCloseTo(0, 1)
  expect(aWeight(100)).toBeCloseTo(-19.1, 0)
  expect(overpressurePa(1000, 1000, false) / 1000).toBeCloseTo(0.83, 1) // 1 t TNT at 1 km ≈ 0.8 kPa
  expect(radiusForPa(1000, overpressurePa(1000, 500, true), true)).toBeCloseTo(500, 0)
  expect(temperatureK(50_000, { ...calm, tempC: 15 })).toBeGreaterThan(temperatureK(20_000, { ...calm, tempC: 15 }))
  expect(binOf(0.05)).toBe(0)
  expect(binOf(10.5)).toBe(100)
})

test('Kh-22 blast in Kyiv: winter stratospheric wind opens a far audible zone to the SE, calm weather does not', () => {
  const src = SOURCES.find((s) => s.id === 'kh22-blast')!
  const { az, km } = bearingDistance(KYIV, CHERKASY)
  expect(km).toBeGreaterThan(140)
  const audibleKm = (w: typeof winter) => {
    const f = computeField(src, w)
    return [...Array(200)].map((_, i) => 100 + i).filter((r) => sample(f, az, r)!.level + aWeight(src.freq) > 25)
  }
  const t0 = performance.now()
  const far = audibleKm(winter)
  expect(performance.now() - t0).toBeLessThan(1500)
  expect(far.length).toBeGreaterThan(10)
  expect(audibleKm(calm).length).toBeLessThan(far.length / 2)
})

test('air keeps highs nearby and leaves only rumble far away', async () => {
  const { cutoffHz } = await import('../audio')
  expect(cutoffHz(100, 10, 70)).toBeGreaterThan(5000)
  const far = cutoffHz(157_000, -5, 85)
  expect(far).toBeLessThan(300)
  expect(far).toBeGreaterThan(20)
})

test('blast pulse lengthens with charge and distance', async () => {
  const { blastDuration } = await import('../audio')
  expect(blastDuration(1000, 100)).toBeGreaterThan(0.03)
  expect(blastDuration(1000, 157_000)).toBeGreaterThan(blastDuration(1000, 100))
  expect(blastDuration(50, 100)).toBeLessThan(blastDuration(1000, 100))
})
