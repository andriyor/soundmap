// Real recordings in public/sounds (7 s clips cut from Wikimedia Commons), keyed by source id.
// Sources without one fall back to the synth / physical waveform in audio.ts.
export type Recording = { file: string; title: string; author: string; license: string; url: string }

const HELI: Recording = { file: 'helicopter.mp3', title: 'Chinook helicopter flying over Greenwich', author: 'JoBrodie', license: 'CC0', url: 'https://commons.wikimedia.org/wiki/File:Chinook_helicopter_flying_over_Greenwich_in_London.ogg' }
const BELL: Recording = { file: 'bell.mp3', title: 'Churchbells', author: 'Natalie (pdsounds.org)', license: 'суспільне надбання', url: 'https://commons.wikimedia.org/wiki/File:Churchbells.ogg' }
const JET: Recording = { file: 'jet.mp3', title: 'Jet airliner overhead', author: 'Jud McCranie', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Jet_airliner_overhead.ogg' }
const SIREN: Recording = { file: 'siren.mp3', title: 'Rodzaje sygnałów alarmowych', author: 'MSWiA (Польща)', license: 'суспільне надбання', url: 'https://commons.wikimedia.org/wiki/File:01a_rodzaje_sygnalow_alarmowych.wav' }
const CAR: Recording = { file: 'car.mp3', title: 'Two Lane Road in Kelowna at Midnight', author: 'Extemporalist', license: 'CC0', url: 'https://commons.wikimedia.org/wiki/File:Two_Lane_Road_in_Kelowna_at_Midnight.flac' }

export const RECORDINGS: Record<string, Recording> = {
  heli: HELI,
  bell: BELL,
  'airliner-cruise': JET,
  'airliner-takeoff': JET,
  kh101: JET,
  fighter: JET,
  siren: SIREN,
  car: CAR,
  truck: CAR,
}
