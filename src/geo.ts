export type LngLat = [number, number]
const R = 6371
const rad = (d: number) => (d * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI

export function destination([lng, lat]: LngLat, bearing: number, km: number): LngLat {
  const d = km / R, b = rad(bearing), p1 = rad(lat), l1 = rad(lng)
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b))
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2))
  return [deg(l2), deg(p2)]
}

export function bearingDistance([lng1, lat1]: LngLat, [lng2, lat2]: LngLat) {
  const p1 = rad(lat1), p2 = rad(lat2), dl = rad(lng2 - lng1)
  const a = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2
  const km = 2 * R * Math.asin(Math.sqrt(a))
  const az = (deg(Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl))) + 360) % 360
  return { az, km }
}

export const circle = (c: LngLat, km: number, n = 128): LngLat[] =>
  Array.from({ length: n + 1 }, (_, i) => destination(c, (i * 360) / n, km))

/** Distance from p to the segment starting at a, going `bearing` for `len` km. */
export function distanceToTrack(a: LngLat, bearing: number, len: number, p: LngLat): number {
  const { az, km } = bearingDistance(a, p)
  const along = km * Math.cos(rad(az - bearing))
  if (along < 0) return km
  if (along > len) return bearingDistance(destination(a, bearing, len), p).km
  return Math.abs(km * Math.sin(rad(az - bearing)))
}
