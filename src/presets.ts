import type { Weather } from './physics/physics'

export type Sound = 'blast' | 'boom' | 'buzz' | 'jet' | 'chop' | 'rocket' | 'engine' | 'siren' | 'bell' | 'shot' | 'voice' | 'thunder'

export type Source = {
  id: string
  name: string
  group: string
  kind: 'continuous' | 'explosion' | 'boom'
  sound: Sound // synth recipe for the audio preview
  freq: number // Hz, dominant audible frequency
  alt: number // m
  l1?: number // dB at 1 m (continuous)
  tntKg?: number // explosion, TNT equivalent
  boomPa?: number // sonic boom overpressure under the track
  boomMs?: number // N-wave duration, grows with vehicle length
  mach?: number
  note: string
}

// Numbers are order-of-magnitude estimates from public sources; good for intuition, not for engineering.
export const SOURCES: Source[] = [
  { id: 'kh22-blast', sound: 'blast', group: 'Вибухи', name: 'Х-22: вибух БЧ (~950 кг)', kind: 'explosion', tntKg: 1000, freq: 40, alt: 0,
    note: 'Бойова частина ~950 кг — приблизно 1 т тротилу. Найгучніша частина спектра — низькі частоти, які повітря майже не поглинає.' },
  { id: 'iskander', sound: 'blast', group: 'Вибухи', name: 'Іскандер-М: БЧ ~480 кг', kind: 'explosion', tntKg: 500, freq: 45, alt: 0,
    note: 'Балістична ракета. Сама ракета падає згори майже без звуку — спершу чути вибух.' },
  { id: 'fab500', sound: 'blast', group: 'Вибухи', name: 'КАБ/ФАБ-500', kind: 'explosion', tntKg: 220, freq: 50, alt: 0,
    note: '~200–250 кг вибухової речовини.' },
  { id: 'shahed-blast', sound: 'blast', group: 'Вибухи', name: 'Шахед-136: вибух БЧ ~50 кг', kind: 'explosion', tntKg: 50, freq: 70, alt: 0,
    note: 'У 20 разів менший заряд за Х-22 — але це лише ~10 дБ різниці на тій самій відстані.' },
  { id: 'artillery', sound: 'blast', group: 'Вибухи', name: 'Артснаряд 152 мм', kind: 'explosion', tntKg: 7, freq: 100, alt: 0,
    note: 'Канонаду з фронту часто чути за 20–40 км, а вночі — далі.' },
  { id: 'beirut', sound: 'blast', group: 'Вибухи', name: 'Бейрут, 2020 (~0,7 кт)', kind: 'explosion', tntKg: 700_000, freq: 15, alt: 0,
    note: 'Вибух аміачної селітри. Його чули на Кіпрі — за ~240 км через море.' },
  { id: 'chelyabinsk', sound: 'blast', group: 'Вибухи', name: 'Челябінський метеорит (~470 кт, 30 км)', kind: 'explosion', tntKg: 470_000_000, freq: 8, alt: 30_000,
    note: 'Вибух на висоті ~30 км. Ударна хвиля прийшла через 1,5–3 хв після спалаху і вибила вікна в тисячах будинків.' },
  { id: 'thunder', sound: 'thunder', group: 'Природа', name: 'Грім (блискавка на 2 км)', kind: 'continuous', l1: 170, freq: 100, alt: 2000,
    note: 'Грім рідко чути далі 15–25 км: удень тепле повітря біля землі загинає звук угору.' },

  { id: 'kh22-boom', sound: 'boom', boomMs: 60, group: 'Звуковий удар', name: 'Х-22 у польоті (Mach 3.5, 22 км)', kind: 'boom', boomPa: 30, mach: 3.5, alt: 22_000, freq: 30,
    note: 'Надзвукова ракета тягне за собою конус ударної хвилі. На землі вздовж усього маршруту чути «бах-бах», навіть за сотні км від цілі.' },
  { id: 'concorde', sound: 'boom', boomMs: 300, group: 'Звуковий удар', name: 'Concorde (Mach 2, 17 км)', kind: 'boom', boomPa: 95, mach: 2, alt: 17_000, freq: 30,
    note: 'Через звуковий удар Concorde заборонили літати надзвуком над суходолом.' },
  { id: 'sr71', sound: 'boom', boomMs: 200, group: 'Звуковий удар', name: 'SR-71 (Mach 3.2, 24 км)', kind: 'boom', boomPa: 45, mach: 3.2, alt: 24_000, freq: 30,
    note: 'Що вищий політ, то слабший удар і ширша смуга, де його чути.' },
  { id: 'fighter-boom', sound: 'boom', boomMs: 110, group: 'Звуковий удар', name: 'Винищувач (Mach 1.4, 10 км)', kind: 'boom', boomPa: 80, mach: 1.4, alt: 10_000, freq: 40,
    note: 'Близько Mach 1.15 удар до землі не доходить (Mach cutoff): звук загинається вгору.' },

  { id: 'shahed', sound: 'buzz', group: 'Літаки й ракети', name: 'Шахед-136 у польоті (мотор)', kind: 'continuous', l1: 118, freq: 150, alt: 500,
    note: 'Двотактний мотор, звук як у мопеда. Уночі в тиші його чути за 3–5 км.' },
  { id: 'kh101', sound: 'jet', group: 'Літаки й ракети', name: 'Крилата ракета Х-101 (100 м)', kind: 'continuous', l1: 135, freq: 250, alt: 100,
    note: 'Летить низько, звук як у невеликого реактивного літака. Рельєф і будинки сильно його глушать.' },
  { id: 'airliner-cruise', sound: 'jet', group: 'Літаки й ракети', name: 'Авіалайнер на ешелоні (10,5 км)', kind: 'continuous', l1: 150, freq: 125, alt: 10_500,
    note: 'Тихий гул згори: на землі ~40–50 дБА.' },
  { id: 'airliner-takeoff', sound: 'jet', group: 'Літаки й ракети', name: 'Авіалайнер на зльоті (300 м)', kind: 'continuous', l1: 155, freq: 250, alt: 300, note: '' },
  { id: 'fighter', sound: 'jet', group: 'Літаки й ракети', name: 'Винищувач на форсажі (500 м)', kind: 'continuous', l1: 165, freq: 160, alt: 500, note: '' },
  { id: 'heli', sound: 'chop', group: 'Літаки й ракети', name: 'Гелікоптер (200 м)', kind: 'continuous', l1: 130, freq: 80, alt: 200,
    note: 'Низькочастотне «лопотіння» лопатей далеко чути.' },
  { id: 'falcon9', sound: 'rocket', group: 'Літаки й ракети', name: 'Старт Falcon 9', kind: 'continuous', l1: 180, freq: 40, alt: 0,
    note: 'Один з найгучніших рукотворних звуків, хоч і не вибух.' },

  { id: 'car', sound: 'engine', group: 'На землі', name: 'Легкове авто', kind: 'continuous', l1: 92, freq: 600, alt: 0.5, note: '' },
  { id: 'truck', sound: 'engine', group: 'На землі', name: 'Вантажівка', kind: 'continuous', l1: 102, freq: 300, alt: 1, note: '' },
  { id: 'moto', sound: 'buzz', group: 'На землі', name: 'Мотоцикл з прямотоком', kind: 'continuous', l1: 107, freq: 400, alt: 0.8, note: '' },
  { id: 'train', sound: 'engine', group: 'На землі', name: 'Вантажний потяг', kind: 'continuous', l1: 118, freq: 250, alt: 1, note: '' },
  { id: 'siren', sound: 'siren', group: 'На землі', name: 'Сирена повітряної тривоги', kind: 'continuous', l1: 150, freq: 450, alt: 15,
    note: 'Сирени ставлять на дахи: так менше перешкод і менше втрат від землі.' },
  { id: 'bell', sound: 'bell', group: 'На землі', name: 'Великий церковний дзвін', kind: 'continuous', l1: 130, freq: 400, alt: 30, note: '' },
  { id: 'rifle', sound: 'shot', group: 'На землі', name: 'Постріл з гвинтівки', kind: 'continuous', l1: 158, freq: 1000, alt: 1.5, note: '' },
  { id: 'shout', sound: 'voice', group: 'На землі', name: 'Крик людини', kind: 'continuous', l1: 88, freq: 1000, alt: 1.6, note: '' },
]

export const WEATHERS: { id: string; name: string; w: Weather; note: string }[] = [
  { id: 'winter-night', name: 'Зимова ніч', w: { tempC: -5, humidity: 85, inversionK: 4, windSpeed: 3, windFrom: 270, jetSpeed: 50, jetFrom: 270 },
    note: 'Біля землі холодніше, ніж вище (інверсія), а в стратосфері дме сильний західний вітер. Звук летить далеко, особливо на схід.' },
  { id: 'summer-day', name: 'Літній день', w: { tempC: 28, humidity: 45, inversionK: -3, windSpeed: 4, windFrom: 180, jetSpeed: 35, jetFrom: 90 },
    note: 'Земля нагріта, звук загинається вгору, і за кілька км настає «акустична тінь». Влітку стратосферний вітер дме зі сходу, тож далекі зони утворюються на заході.' },
  { id: 'summer-night', name: 'Літня ніч', w: { tempC: 18, humidity: 75, inversionK: 3, windSpeed: 1, windFrom: 90, jetSpeed: 35, jetFrom: 90 },
    note: 'Вночі земля остигає, з’являється інверсія, і віддалені звуки стають чутнішими.' },
  { id: 'calm', name: 'Весна/осінь', w: { tempC: 10, humidity: 75, inversionK: 0, windSpeed: 2, windFrom: 270, jetSpeed: 5, jetFrom: 270 },
    note: 'Стратосферний вітер змінює напрям і майже стихає. Далеких зон чутності майже немає.' },
]

export const BACKGROUNDS = [
  { id: 'city-day', name: 'Велике місто, день', dba: 65 },
  { id: 'city-night', name: 'Місто, ніч', dba: 45 },
  { id: 'village-day', name: 'Село, день', dba: 40 },
  { id: 'village-night', name: 'Село, тиха ніч', dba: 25 },
]

export const KYIV: [number, number] = [30.5234, 50.4501]
export const CHERKASY: [number, number] = [32.0598, 49.4444]
