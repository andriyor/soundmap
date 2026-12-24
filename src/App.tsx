import { useEffect, useMemo, useState } from 'react'
import { MapView, type Place } from './components/MapView'
import { CrossSection } from './components/CrossSection'
import { Learn } from './components/Learn'
import { MachCone, machGeometry } from './components/MachCone'
import { BACKGROUNDS, CHERKASY, KYIV, SOURCES, WEATHERS } from './presets'
import { useField } from './useField'
import { bearingDistance, circle, destination, type LngLat } from './geo'
import { play } from './audio'
import { RECORDINGS, type Recording } from './recordings'
import { DAMAGE, damageGeo, fieldGeo, fmtKm, fmtTime, hear, trackGeo, type Hearing, type Scene } from './hearing'
import { paToDb, radiusForPa, soundSpeed, type Weather } from './physics/physics'

const GROUPS = [...new Set(SOURCES.map((s) => s.group))]
const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }
const fmtDb = (x: number) => (Number.isFinite(x) ? `${x > 0 ? '' : '−'}${Math.abs(Math.round(x))}` : '—')

export default function App() {
  const [srcId, setSrcId] = useState('kh22-blast')
  const [pos, setPos] = useState<LngLat>(KYIV)
  const [listener, setListener] = useState<LngLat>(CHERKASY)
  const [weatherId, setWeatherId] = useState('winter-night')
  const [weather, setWeather] = useState<Weather>(WEATHERS[0].w)
  const [bg, setBg] = useState(BACKGROUNDS[3].dba)
  const [indoor, setIndoor] = useState(false)
  const [approach, setApproach] = useState(135)
  const [places, setPlaces] = useState<Place[]>([])
  const [playT, setPlayT] = useState<number | null>(null)
  const [learn, setLearn] = useState(false)

  const src = SOURCES.find((s) => s.id === srcId)!
  const { field, busy } = useField(src, weather)
  const scene: Scene = useMemo(() => ({ src, field, weather, pos, approach, bg, indoor }), [src, field, weather, pos, approach, bg, indoor])
  const geo = useMemo(() => ({ field: fieldGeo(scene), damage: damageGeo(scene), track: trackGeo(scene) }), [scene])
  const h = hear(scene, listener)
  const { az, km } = bearingDistance(pos, listener)
  const c0 = soundSpeed(weather.tempC + 273.15)

  const heard = useMemo(
    () => places.map((p) => ({ p, h: hear(scene, p.at)! })).filter((x) => x.h && x.h.tone !== 'none').sort((a, b) => b.h.LA - a.h.LA).slice(0, 40),
    [places, scene],
  )

  // Play the wave: real seconds × speed, tuned so it reaches the listener in ~6 s.
  useEffect(() => {
    if (playT === null) return
    const speed = Math.max(5, (h?.time ?? 300) / 6)
    const end = Math.max((h?.time ?? 0) * 1.3, 60)
    let raf = 0, last = performance.now()
    const tick = (now: number) => {
      setPlayT((t) => {
        if (t === null) return null
        const n = t + ((now - last) / 1000) * speed
        return n > end ? null : n
      })
      last = now
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playT === null])

  const wave = useMemo<GeoJSON.FeatureCollection>(
    () => (playT === null || src.kind === 'boom' ? EMPTY : { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: circle(pos, (c0 * playT) / 1000) } }] }),
    [playT, pos, c0, src.kind],
  )

  const setW = (patch: Partial<Weather>) => { setWeather((w) => ({ ...w, ...patch })); setWeatherId('') }
  const arrived = playT !== null && h?.time != null && playT >= h.time
  const [clipped, setClipped] = useState(0)
  const listen = (near: boolean) => {
    // "Near" = 100 m from the source towards you (for a boom: right under the track).
    const at = near ? (src.kind === 'boom' ? pos : destination(pos, az, 0.1)) : listener
    const x = hear(scene, at)
    if (!x) return
    setClipped(play({ src, LA: x.LA, bg, km: x.km, slantM: Math.hypot(x.km * 1000, src.alt), tempC: weather.tempC, humidity: weather.humidity, indoor }))
  }

  return (
    <div className="app">
      <MapView
        pos={pos} listener={listener} field={geo.field} damage={geo.damage} track={geo.track} wave={wave} playT={playT}
        onPos={setPos} onListener={setListener} onPlaces={setPlaces}
      />

      <header className="topbar glass">
        <div className="logo">◉</div>
        <div>
          <h1>Карта звуку</h1>
          <p>Як далеко чути вибух, ракету чи літак і чому</p>
        </div>
        <button className="accent" onClick={() => setLearn(true)}>Як працює звук?</button>
      </header>

      <aside className="panel glass">
        <section>
          <h2>1 · Джерело звуку</h2>
          <select value={srcId} onChange={(e) => setSrcId(e.target.value)}>
            {GROUPS.map((g) => (
              <optgroup key={g} label={g}>
                {SOURCES.filter((s) => s.group === g).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </optgroup>
            ))}
          </select>
          {src.note && <p className="note">{src.note}</p>}
          <div className="chips">
            {src.kind === 'explosion' && <span className="chip">≈ {src.tntKg! >= 1e6 ? `${(src.tntKg! / 1e6).toFixed(src.tntKg! >= 1e7 ? 0 : 1)} кт` : src.tntKg! >= 1000 ? `${src.tntKg! / 1000} т` : `${src.tntKg} кг`} тротилу</span>}
            {src.kind === 'continuous' && <span className="chip">{src.l1} дБ на 1 м</span>}
            {src.kind === 'boom' && <span className="chip">{src.boomPa} Па · {Math.round(paToDb(src.boomPa!))} дБ</span>}
            <span className="chip">{src.freq} Гц</span>
            <span className="chip">висота {fmtKm(src.alt / 1000)}</span>
          </div>
          {src.kind === 'boom' && (
            <label className="row">Прилітає з напрямку <b>{approach}°</b>
              <input type="range" min={0} max={359} value={approach} onChange={(e) => setApproach(+e.target.value)} />
            </label>
          )}
          <p className="hint">Перетягніть червону точку, щоб змінити місце. Клацніть на карті, щоб поставити слухача.</p>
        </section>

        <section>
          <h2>2 · Погода й атмосфера</h2>
          <div className="seg">
            {WEATHERS.map((w) => (
              <button key={w.id} className={w.id === weatherId ? 'on' : ''} onClick={() => { setWeather(w.w); setWeatherId(w.id) }}>{w.name}</button>
            ))}
          </div>
          {weatherId && <p className="note">{WEATHERS.find((w) => w.id === weatherId)!.note}</p>}
          <Slider label="Температура біля землі" unit="°C" min={-30} max={40} v={weather.tempC} on={(tempC) => setW({ tempC })} />
          <Slider label="Вологість" unit="%" min={5} max={100} v={weather.humidity} on={(humidity) => setW({ humidity })} />
          <Slider label="Інверсія (тепліше на 300 м)" unit="°C" min={-5} max={10} v={weather.inversionK} on={(inversionK) => setW({ inversionK })} />
          <Slider label="Вітер біля землі" unit="м/с" min={0} max={20} v={weather.windSpeed} on={(windSpeed) => setW({ windSpeed })} />
          <Slider label="… дме з" unit="°" min={0} max={359} v={weather.windFrom} on={(windFrom) => setW({ windFrom })} />
          <Slider label="Вітер у стратосфері (~55 км)" unit="м/с" min={0} max={90} v={weather.jetSpeed} on={(jetSpeed) => setW({ jetSpeed })} />
          <Slider label="… дме з" unit="°" min={0} max={359} v={weather.jetFrom} on={(jetFrom) => setW({ jetFrom })} />
        </section>

        <section>
          <h2>3 · Де ви слухаєте</h2>
          <p className="note">Звук помітний лише тоді, коли він гучніший за шум навколо. Тож у тихому селі вночі той самий вибух чути значно далі, ніж удень у місті. Позицію слухача задає бірюзова мітка на карті.</p>
          <div className="seg">
            {BACKGROUNDS.map((b) => <button key={b.id} className={b.dba === bg ? 'on' : ''} onClick={() => setBg(b.dba)}>{b.name}<small>{b.dba} дБА</small></button>)}
          </div>
          <label className="check"><input type="checkbox" checked={indoor} onChange={(e) => setIndoor(e.target.checked)} /> У приміщенні, вікна зачинені (−25 дБ)</label>
        </section>

        {src.kind === 'explosion' && (
          <section>
            <h2>Ударна хвиля біля епіцентру</h2>
            <ul className="damage">
              {DAMAGE.map((d) => (
                <li key={d.pa}><b>{fmtKm(radiusForPa(src.tntKg!, d.pa, src.alt < 50) / 1000)}</b> {d.label} <small>({d.pa / 1000} кПа)</small></li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h2>Хто почує {busy && <span className="spin" />}</h2>
          {heard.length === 0 && <p className="hint">Наблизьте або віддаліть карту: список будується з населених пунктів, які зараз видно.</p>}
          <ul className="places">
            {heard.map(({ p, h }) => (
              <li key={p.name} onClick={() => setListener(p.at)}>
                <i className={`dot ${h.tone}`} />
                <span className="pname">{p.name}</span>
                <span className="pkm">{fmtKm(h.km)}</span>
                <span className="pdb">{Math.round(h.LA)} дБА</span>
                {h.time != null && <span className="pt">{fmtTime(h.time)}</span>}
              </li>
            ))}
          </ul>
        </section>
      </aside>

      {h && <ListenerCard h={h} km={km} az={az} bg={bg} arrived={arrived} playing={playT !== null} clipped={clipped} onListen={listen} rec={RECORDINGS[src.id]} />}

      <div className="bottom glass">
        <div className="bottom-head">
          <div>
            <h2>{src.kind === 'boom' ? 'Конус Маха: вид збоку вздовж траєкторії' : `Розріз атмосфери: від джерела до вас (${fmtKm(km)}, азимут ${Math.round(az)}°)`}</h2>
            {src.kind === 'boom' ? <MachHint src={src} weather={weather} /> : <p className="hint">Лінії — промені звуку. Помаранчевий фон — де звук швидший, ніж біля землі: туди промені загинаються і повертаються вниз. Жовті крапки — де промені падають на землю.</p>}
          </div>
          {src.kind !== 'boom' && (
            <button className="accent play" onClick={() => setPlayT(playT === null ? 0 : null)}>
              {playT === null ? '▶ Пустити хвилю' : `■ ${fmtTime(playT)}`}
            </button>
          )}
        </div>
        {src.kind === 'boom' ? <MachCone src={src} weather={weather} /> : <CrossSection src={src} weather={weather} az={az} km={km} playT={playT} />}
      </div>

      <div className="legend glass">
        <span>{bg} дБА</span><div className="bar" /><span>130+</span>
      </div>

      {learn && <Learn onClose={() => setLearn(false)} />}
    </div>
  )
}

function MachHint({ src, weather }: { src: (typeof SOURCES)[number]; weather: Weather }) {
  const m = machGeometry(src, weather)
  return (
    <p className="hint">
      Сфери звуку від ракети складаються в конус з кутом <b>{Math.round((m.alpha * 180) / Math.PI)}°</b> (sin α = 1/M).
      Він торкається землі за <b>{Math.round(m.behindKm)} км</b> позаду ракети, тож «бах» приходить через <b>{Math.round(m.delayS)} с</b> після того, як вона пролетіла над вами.
    </p>
  )
}

function Slider({ label, unit, min, max, v, on }: { label: string; unit: string; min: number; max: number; v: number; on: (v: number) => void }) {
  return (
    <label className="row">
      <span>{label} <b>{v}{unit}</b></span>
      <input type="range" min={min} max={max} value={v} onChange={(e) => on(+e.target.value)} />
    </label>
  )
}

function ListenerCard({ h, km, az, bg, arrived, playing, clipped, onListen, rec }: { h: Hearing; km: number; az: number; bg: number; arrived: boolean; playing: boolean; clipped: number; onListen: (near: boolean) => void; rec?: Recording }) {
  return (
    <div className={`listener glass tone-${h.tone} ${arrived ? 'flash' : ''}`}>
      <div className="lhead">
        <span className="pin">📍</span>
        <div>
          <div className="lkm">{fmtKm(km)} від джерела · {Math.round(az)}°</div>
          <div className="verdict">{h.verdict}</div>
        </div>
        <div className="big">{Number.isFinite(h.LA) ? Math.round(h.LA) : '—'}<small>дБА</small></div>
      </div>
      <table>
        <tbody>
          {h.parts.map((p) => (
            <tr key={p.label} title={p.hint}>
              <td>{p.label}<small>{p.hint}</small></td>
              <td className={p.db < 0 ? 'neg' : ''}>{fmtDb(p.db)} дБ</td>
            </tr>
          ))}
          <tr className="sum"><td>Фон, на тлі якого слухаєте</td><td>{bg} дБА</td></tr>
        </tbody>
      </table>
      <div className="listen">
        <button onClick={() => onListen(true)}>🔊 Зблизька (100 м)</button>
        <button className="accent" onClick={() => onListen(false)}>🔊 Як звучить тут</button>
      </div>
      <p className="hint">{rec ? <>Запис: <a href={rec.url} target="_blank" rel="noreferrer">{rec.title}</a>, {rec.author}, {rec.license}. </> : 'Звук синтезований з фізичної форми хвилі. '}Фоновий шум звучить на своєму реальному рівні, а повітря й стіни відфільтровують частоти так само, як у розрахунку.{clipped > 0 && <b> Насправді на {Math.round(clipped)} дБ гучніше: обмежено, щоб берегти слух і динаміки.</b>}</p>
      <div className="lfoot">
        {h.pa > 0 && <span>Тиск: {h.pa >= 1000 ? `${(h.pa / 1000).toFixed(1)} кПа` : `${h.pa < 1 ? h.pa.toFixed(2) : h.pa.toFixed(0)} Па`}</span>}
        {h.L >= 110 && <span className="warn">Відчутно тілом, дрижать вікна</span>}
        {h.pa >= 1000 && <span className="warn">Можуть вилетіти шибки</span>}
        {h.time != null && <span>Дійде за {fmtTime(h.time)}{playing && !arrived ? '…' : ''}</span>}
      </div>
    </div>
  )
}
