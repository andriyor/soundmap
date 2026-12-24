import type { Source } from './presets'
import { AZ_STEP, EDGES, boomHalfWidthKm, boomPaAt, sample, sourceLevel, type Field } from './physics/field'
import { aWeight, absorptionDbPerM, overpressurePa, paToDb, radiusForPa, type Weather } from './physics/physics'
import { bearingDistance, circle, destination, distanceToTrack, type LngLat } from './geo'

export const INDOOR_DB = 25 // typical attenuation of a closed modern window
export const TRACK_KM = 400

export type Scene = {
  src: Source
  field: Field | null
  weather: Weather
  pos: LngLat
  approach: number // boom: bearing the missile comes from
  bg: number // background dBA
  indoor: boolean
}

export type Hearing = {
  km: number
  L: number // unweighted dB
  LA: number // what the ear gets, dBA
  pa: number
  time: number | null
  lit: boolean
  tone: 'none' | 'faint' | 'clear' | 'loud'
  verdict: string
  parts: { label: string; db: number; hint: string }[]
}

const earDb = (sc: Scene) => aWeight(sc.src.freq) - (sc.indoor ? INDOOR_DB : 0)

function judge(LA: number, bg: number): Pick<Hearing, 'tone' | 'verdict'> {
  const m = LA - bg
  if (!(m > 0)) return { tone: 'none', verdict: 'Не почуєте: тихіше за фоновий шум' }
  if (m < 10) return { tone: 'faint', verdict: 'Ледь чутно, якщо прислухатися' }
  if (m < 25) return { tone: 'clear', verdict: 'Чутно чітко' }
  return { tone: 'loud', verdict: 'Гучно, неможливо не помітити' }
}

export function hear(sc: Scene, p: LngLat): Hearing | null {
  const { src } = sc
  const ear = earDb(sc)
  const earParts = [
    { label: 'Чутливість вуха на цій частоті', db: aWeight(src.freq), hint: `${src.freq} Гц. Низькі частоти вухо чує гірше (A-зважування).` },
    ...(sc.indoor ? [{ label: 'Стіни й закриті вікна', db: -INDOOR_DB, hint: 'Низький гул проходить крізь вікна краще, ніж високі тони.' }] : []),
  ]

  if (src.kind === 'boom') {
    const d = distanceToTrack(sc.pos, sc.approach, TRACK_KM, p)
    const pa = boomPaAt(src, d)
    const L = pa > 0 ? paToDb(pa) : -Infinity
    const LA = L + ear
    return {
      km: d, L, LA, pa, time: null, lit: pa > 0, ...judge(LA, sc.bg),
      parts: [
        { label: 'Звуковий удар під траєкторією', db: paToDb(src.boomPa!), hint: `${src.boomPa} Па. Конус ударної хвилі тягнеться за ракетою.` },
        { label: `Віддаль від траси: ${d.toFixed(0)} км`, db: pa > 0 ? L - paToDb(src.boomPa!) : -Infinity, hint: `Смуга чутності ±${boomHalfWidthKm(src).toFixed(0)} км. Далі звук загинається вгору й не доходить до землі.` },
        ...earParts,
      ],
    }
  }

  if (!sc.field) return null
  const { az, km } = bearingDistance(sc.pos, p)
  const s = sample(sc.field, az, km)
  if (!s) return null
  const slant = Math.hypot(km * 1000, src.alt)
  const spread = sourceLevel(src, slant)
  const abs = absorptionDbPerM(src.freq, sc.weather.tempC, sc.weather.humidity) * slant
  const refr = s.level - (spread - abs)
  const LA = s.level + ear
  const pa = src.kind === 'explosion' ? overpressurePa(src.tntKg!, slant, src.alt < 50) : 2e-5 * 10 ** (s.level / 20)
  return {
    km, L: s.level, LA, pa, time: s.time, lit: s.lit, ...judge(LA, sc.bg),
    parts: [
      {
        label: src.kind === 'explosion' ? 'Сила вибуху й віддаль' : 'Гучність джерела й віддаль',
        db: spread,
        hint: src.kind === 'explosion' ? 'Ударна хвиля слабшає з відстанню (формула Кінні–Грехема).' : `${src.l1} дБ на 1 м, мінус 6 дБ на кожне подвоєння відстані.`,
      },
      { label: 'Поглинання повітрям', db: -abs, hint: 'Високі частоти повітря «з’їдає», низькі майже не чіпає.' },
      {
        label: s.lit ? (refr > -3 ? 'Рефракція: звук доходить променями' : 'Рефракція й відбиття від землі') : 'Акустична тінь',
        db: refr,
        hint: s.lit ? 'Промені загинаються атмосферою і падають тут (див. розріз).' : 'Прямі промені сюди не доходять, лише розсіяний звук.',
      },
      ...earParts,
    ],
  }
}

// ---------- GeoJSON for the map ----------

type FC = GeoJSON.FeatureCollection
const fc = (features: GeoJSON.Feature[]): FC => ({ type: 'FeatureCollection', features })
const round5 = (x: number) => Math.round(x / 5) * 5

function sector(c: LngLat, az0: number, az1: number, r0: number, r1: number): GeoJSON.Polygon {
  const arc = (r: number, from: number, to: number) => [0, 0.5, 1].map((t) => destination(c, from + (to - from) * t, r))
  const ring = [...(r0 > 0 ? arc(r0, az0, az1) : [c]), ...arc(r1, az1, az0)]
  ring.push(ring[0])
  return { type: 'Polygon', coordinates: [ring] }
}

/** Audible area, coloured by dBA, one feature per run of equal 5 dB class in each azimuth sector. */
export function fieldGeo(sc: Scene): FC {
  const out: GeoJSON.Feature[] = []
  const ear = earDb(sc)
  if (sc.src.kind === 'boom') {
    const w = boomHalfWidthKm(sc.src)
    const n = 8
    for (const side of [-1, 1])
      for (let i = 0; i < n; i++) {
        const d0 = (w * i) / n, d1 = (w * (i + 1)) / n
        const la = round5(paToDb(boomPaAt(sc.src, (d0 + d1) / 2)) + ear)
        if (la < sc.bg) continue
        const line = (d: number) => Array.from({ length: 41 }, (_, k) => destination(destination(sc.pos, sc.approach, (TRACK_KM * k) / 40), sc.approach + 90 * side, d))
        const ring = [...line(d0), ...line(d1).reverse()]
        ring.push(ring[0])
        out.push({ type: 'Feature', properties: { la, t: 0 }, geometry: { type: 'Polygon', coordinates: [ring] } })
      }
    return fc(out)
  }
  if (!sc.field) return fc(out)
  sc.field.level.forEach((levels, a) => {
    const az = a * AZ_STEP
    for (let j = 0; j < levels.length; j++) {
      const la = round5(levels[j] + ear)
      if (la < sc.bg) continue
      let k = j, t = sc.field!.time[a][j]
      while (k + 1 < levels.length && round5(levels[k + 1] + ear) === la) t = Math.min(t, sc.field!.time[a][++k])
      out.push({ type: 'Feature', properties: { la, t }, geometry: sector(sc.pos, az - AZ_STEP / 2, az + AZ_STEP / 2, EDGES[j], EDGES[k + 1]) })
      j = k
    }
  })
  return fc(out)
}

export const DAMAGE = [
  { pa: 100_000, label: 'руйнування, смертельно' },
  { pa: 35_000, label: 'серйозні пошкодження будівель' },
  { pa: 7_000, label: 'вибиті майже всі вікна' },
  { pa: 1_000, label: 'тріскаються окремі шибки' },
]

export function damageGeo(sc: Scene): FC {
  if (sc.src.kind !== 'explosion') return fc([])
  return fc(
    DAMAGE.map((d) => {
      const km = radiusForPa(sc.src.tntKg!, d.pa, sc.src.alt < 50) / 1000
      return { type: 'Feature', properties: { label: `${d.label} · ${fmtKm(km)}` }, geometry: { type: 'LineString', coordinates: circle(sc.pos, km) } }
    }),
  )
}

export const trackGeo = (sc: Scene): FC =>
  fc(sc.src.kind === 'boom' ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [sc.pos, destination(sc.pos, sc.approach, TRACK_KM)] } }] : [])

export const fmtKm = (km: number) => (km < 1 ? `${Math.round(km * 1000)} м` : `${km < 10 ? km.toFixed(1) : Math.round(km)} км`)
export const fmtTime = (s: number) => (s < 60 ? `${s.toFixed(0)} с` : `${Math.floor(s / 60)} хв ${Math.round(s % 60)} с`)
