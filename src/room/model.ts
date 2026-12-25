import { A_WEIGHT, BANDS, BG_SHAPE, IMPACT_SHAPE, LINING, NORMS, type Partition, type RoomSource, type Spectrum } from './data'

export type RoomInput = {
  src: RoomSource
  volume: number // dB above/below the preset
  where: 'wall' | 'below'
  partition: Partition
  lining: boolean
  leaks: boolean // through-sockets, gaps around pipes, an unsealed door
  areaM2: number // shared wall or floor area
  neighbourM3: number
  furnished: boolean
  bg: number // neighbour background dBA
  night: boolean
}

export type RoomResult = {
  yours: Spectrum // level in your room per band (airborne only)
  loss: Spectrum // effective insulation per band
  theirs: Spectrum // level at the neighbour per band (airborne + impact)
  LA: number
  dominant: number // index of the loudest band at the neighbour (A-weighted)
  margin: number // LA − background
  words: 'yes' | 'muffled' | 'no' | null
  normEq: number
  normMax: number
  over: boolean
}

const FLANK_R = 57 // dB: sound going around through the floor, ceiling and side walls
const LEAK_TAU = 1e-4 // open area ratio of typical gaps: caps the wall at ~40 dB
const sumDb = (xs: number[]) => 10 * Math.log10(xs.reduce((s, x) => s + 10 ** (x / 10), 0))

export function transmit(p: RoomInput): RoomResult {
  const T = p.furnished ? 0.5 : 1.0
  const A = (0.16 * p.neighbourM3) / T // Sabine absorption of the neighbour's room
  const geom = 10 * Math.log10(p.areaM2 / A) // big shared surface + echoey room = louder

  const loss = BANDS.map((_, i) => {
    const R = p.partition.R[i] + (p.lining ? LINING[i] : 0)
    const tau = 10 ** (-R / 10) + (p.leaks ? LEAK_TAU : 0) + 10 ** (-FLANK_R / 10)
    return -10 * Math.log10(tau)
  })
  const yours = BANDS.map((_, i) => (p.src.airborne ? p.src.airborne[i] + p.volume : -Infinity))
  const theirs = BANDS.map((_, i) => {
    const parts = [yours[i] - loss[i] + geom]
    if (p.src.impact != null) {
      // Impacts travel through the structure; a neighbour beside you gets ~10 dB less than the one below.
      const ln = (p.partition.Ln ?? 75) + IMPACT_SHAPE[i] + p.src.impact + p.volume - (p.where === 'wall' ? 10 : 0)
      parts.push(ln)
    }
    return sumDb(parts.filter(Number.isFinite))
  })

  const weighted = theirs.map((x, i) => x + A_WEIGHT[i])
  const LA = sumDb(weighted)
  const dominant = weighted.indexOf(Math.max(...weighted))
  // 500 Hz–2 kHz carry intelligibility: compare speech to the room noise in those same bands.
  const snr = sumDb(weighted.slice(3, 6)) - sumDb(BG_SHAPE.slice(3, 6).map((x, i) => x + p.bg + A_WEIGHT[i + 3]))
  const words = !p.src.speech ? null : snr > 10 ? 'yes' : snr > 0 ? 'muffled' : 'no'
  const norm = p.night ? NORMS.night : NORMS.day
  const impulsive = p.src.impact != null
  return {
    yours, loss, theirs, LA, dominant, margin: LA - p.bg, words,
    normEq: norm.eq, normMax: norm.max,
    over: LA > (impulsive ? norm.max : norm.eq),
  }
}

export function verdict(r: RoomResult): { text: string; face: string; tone: 'none' | 'faint' | 'clear' | 'loud' } {
  if (r.margin < -5) return { text: 'Сусід, найімовірніше, не почує', face: '😴', tone: 'none' }
  if (r.margin < 5) return { text: 'Ледь чутно, і то лише в тиші', face: '🙂', tone: 'faint' }
  if (r.margin < 15) return { text: 'Сусід чує', face: '😐', tone: 'clear' }
  return { text: 'Сусіду заважає', face: '😠', tone: 'loud' }
}
