import { expect, test } from 'vitest'
import { FLOORS, ROOM_SOURCES, WALLS } from './data'
import { transmit, type RoomInput } from './model'

const src = (id: string) => ROOM_SOURCES.find((s) => s.id === id)!
const wall = (id: string) => WALLS.find((w) => w.id === id)!
const floor = (id: string) => FLOORS.find((f) => f.id === id)!
const base: RoomInput = { src: src('talk'), volume: 0, where: 'wall', partition: wall('panel'), lining: false, leaks: false, areaM2: 12, neighbourM3: 40, furnished: true, bg: 25, night: true }

test('talk: inaudible through a panel wall, audible through single gypsum (Rw ~35)', () => {
  expect(transmit(base).margin).toBeLessThan(0)
  const thin = transmit({ ...base, partition: wall('gkl1') })
  expect(thin.margin).toBeGreaterThan(0)
  expect(thin.words).not.toBe('no')
})

test('bass gets through heavy walls: subwoofer dominant band is low', () => {
  const r = transmit({ ...base, src: src('sub'), partition: wall('mono200') })
  expect(r.dominant).toBeLessThanOrEqual(1)
  expect(r.margin).toBeGreaterThan(5)
})

test('leaks and flanking cap a heavy wall', () => {
  const sealed = transmit({ ...base, src: src('music'), partition: wall('mono200') })
  const leaky = transmit({ ...base, src: src('music'), partition: wall('mono200'), leaks: true })
  expect(leaky.LA - sealed.LA).toBeGreaterThan(5)
  expect(Math.max(...sealed.loss)).toBeLessThan(58) // flanking limit
})

test('heels below: loud on bare slab, floating screed fixes it', () => {
  const slab = transmit({ ...base, src: src('heels'), where: 'below', partition: floor('slab') })
  const floating = transmit({ ...base, src: src('heels'), where: 'below', partition: floor('floating') })
  expect(slab.over).toBe(true)
  expect(slab.LA - floating.LA).toBeGreaterThan(15)
})
