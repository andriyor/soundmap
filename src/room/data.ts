// Octave-band data for sound between rooms. Typical values from building-acoustics handbooks, rounded; for intuition only.

export const BANDS = [63, 125, 250, 500, 1000, 2000, 4000] as const
export type Spectrum = number[] // dB per band, same order as BANDS

export const A_WEIGHT: Spectrum = [-26.2, -16.1, -8.6, -3.2, 0, 1.2, 1.0]
export const HEARING_THRESHOLD: Spectrum = [37, 22, 12, 5, 2, -1, -4] // ISO 226, quiet room

export type RoomSource = {
  id: string
  name: string
  group: string
  emoji: string
  airborne?: Spectrum // level in your room, dB per band
  impact?: number // dB relative to the ISO tapping machine (Ln,w of the floor)
  speech?: boolean
  note?: string
}

export const ROOM_SOURCES: RoomSource[] = [
  { id: 'talk', group: 'Голос', emoji: '🗣️', name: 'Звичайна розмова', airborne: [40, 48, 55, 60, 57, 52, 45], speech: true },
  { id: 'shout', group: 'Голос', emoji: '😤', name: 'Сварка, крик', airborne: [50, 60, 68, 74, 72, 66, 58], speech: true },
  { id: 'baby', group: 'Голос', emoji: '👶', name: 'Плач дитини', airborne: [45, 55, 70, 82, 88, 85, 78] },
  { id: 'dog', group: 'Голос', emoji: '🐕', name: 'Гавкіт собаки', airborne: [55, 65, 75, 85, 88, 82, 75] },
  { id: 'tv', group: 'Техніка й музика', emoji: '📺', name: 'Телевізор, звичайна гучність', airborne: [50, 55, 58, 62, 60, 55, 48], speech: true },
  { id: 'music', group: 'Техніка й музика', emoji: '🎵', name: 'Музика голосно', airborne: [80, 85, 83, 82, 80, 76, 70] },
  { id: 'party', group: 'Техніка й музика', emoji: '🎉', name: 'Вечірка', airborne: [85, 90, 88, 88, 86, 82, 76], speech: true },
  { id: 'sub', group: 'Техніка й музика', emoji: '🔊', name: 'Сабвуфер, кіно або EDM', airborne: [95, 92, 85, 80, 75, 70, 62],
    note: 'Бас найважче зупинити: довгі хвилі розгойдують стіну цілком.' },
  { id: 'piano', group: 'Техніка й музика', emoji: '🎹', name: 'Піаніно', airborne: [65, 75, 80, 82, 80, 76, 70] },
  { id: 'drums', group: 'Техніка й музика', emoji: '🥁', name: 'Барабанна установка', airborne: [90, 98, 100, 102, 104, 102, 98] },
  { id: 'vacuum', group: 'Техніка й музика', emoji: '🧹', name: 'Пилосос', airborne: [55, 60, 65, 70, 72, 72, 68] },
  { id: 'heels', group: 'Удари (крізь підлогу)', emoji: '👠', name: 'Кроки на підборах', impact: -22 },
  { id: 'steps', group: 'Удари (крізь підлогу)', emoji: '🚶', name: 'Кроки босоніж', impact: -40 },
  { id: 'kids', group: 'Удари (крізь підлогу)', emoji: '🏃', name: 'Діти бігають', impact: -25 },
  { id: 'jump', group: 'Удари (крізь підлогу)', emoji: '🤸', name: 'Стрибки, фітнес', impact: -15 },
  { id: 'washer', group: 'Удари (крізь підлогу)', emoji: '🫧', name: 'Пральна машина на віджимі', impact: -35, note: 'Вібрація йде в підлогу через ніжки.' },
]

export type Partition = { id: string; name: string; R: Spectrum; Ln?: number; note: string }

export const WALLS: Partition[] = [
  { id: 'gkl1', name: 'Гіпсокартон, 1 шар, без вати', R: [12, 18, 26, 33, 40, 42, 38], note: 'Легка конструкція: чути навіть розмову.' },
  { id: 'gkl2', name: 'Гіпсокартон 2+2 шари з мінватою', R: [22, 32, 44, 52, 58, 60, 58], note: 'Схема «маса–пружина–маса» гасить середні частоти, але бас лишається.' },
  { id: 'gas100', name: 'Газоблок 100 мм', R: [25, 30, 33, 36, 42, 48, 50], note: 'Легкий і пористий, тож ізоляція слабка.' },
  { id: 'brick120', name: 'Цегла 120 мм, тинькована', R: [30, 35, 38, 42, 49, 55, 58], note: 'Пів цеглини: типова міжкімнатна стіна.' },
  { id: 'panel', name: 'Бетонна панель 140 мм («панелька»)', R: [34, 40, 42, 47, 55, 62, 65], note: 'Типова стіна між квартирами в панельному будинку.' },
  { id: 'brick250', name: 'Цегла 250 мм', R: [36, 41, 45, 51, 57, 62, 64], note: 'Ціла цеглина: стара міжквартирна стіна.' },
  { id: 'mono200', name: 'Моноліт 200 мм', R: [38, 44, 47, 53, 60, 66, 68], note: 'Важка стіна. Головна слабкість тут — бічні шляхи й щілини.' },
]

export const FLOORS: Partition[] = [
  { id: 'wood', name: 'Дерев’яне перекриття (старий фонд)', R: [20, 28, 34, 40, 45, 48, 50], Ln: 78, note: 'Легке й гнучке: чути і кроки, і розмову.' },
  { id: 'slab', name: 'Плита 140 мм + лінолеум', R: [34, 40, 42, 47, 55, 62, 65], Ln: 75, note: 'Кроки передаються прямо в бетон.' },
  { id: 'laminate', name: 'Плита + стяжка + ламінат на підкладці', R: [36, 42, 46, 52, 58, 63, 66], Ln: 63, note: 'Підкладка трохи пом’якшує удари.' },
  { id: 'floating', name: 'Плита + плаваюча стяжка на звукоізоляції', R: [38, 45, 50, 56, 62, 66, 68], Ln: 50, note: 'Стяжка не торкається плити і стін, тож удари гасяться.' },
  { id: 'carpet', name: 'Плита + товстий килим', R: [34, 40, 42, 47, 55, 62, 65], Ln: 55, note: 'Килим добре гасить кроки, але не голоси.' },
]

// Independent lining (studs off the wall + mineral wool + gypsum): extra R per band.
export const LINING: Spectrum = [2, 5, 9, 12, 14, 14, 12]

// Impact spectrum shape relative to the single-number Ln,w.
export const IMPACT_SHAPE: Spectrum = [0, 2, 2, 0, -3, -8, -14]

// Quiet-room noise shape (mostly low hum), normalized so its A-weighted sum is 0 dB.
const BG_RAW = [12, 9, 5, 0, -5, -10, -15]
const BG_A = 10 * Math.log10(BG_RAW.reduce((s, x, i) => s + 10 ** ((x + A_WEIGHT[i]) / 10), 0))
export const BG_SHAPE: Spectrum = BG_RAW.map((x) => x - BG_A)

export const QUIET = [
  { id: 'night-quiet', name: 'Дуже тиха ніч', dba: 18 },
  { id: 'night', name: 'Звичайна ніч', dba: 25 },
  { id: 'day', name: 'День, вдома тихо', dba: 32 },
  { id: 'day-busy', name: 'День, вікна на вулицю', dba: 42 },
]

// Ukrainian sanitary norms for living rooms (MOH order No. 463, 2019), as reported; equivalent / maximum dBA.
export const NORMS = { day: { eq: 40, max: 55 }, night: { eq: 30, max: 45 } }
