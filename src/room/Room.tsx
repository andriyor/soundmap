import { useMemo, useState } from 'react'
import { A_WEIGHT, BANDS, BG_SHAPE, FLOORS, HEARING_THRESHOLD, QUIET, ROOM_SOURCES, WALLS } from './data'
import { transmit, verdict, type RoomInput, type RoomResult } from './model'

const GROUPS = [...new Set(ROOM_SOURCES.map((s) => s.group))]

export function Room() {
  const [srcId, setSrcId] = useState('music')
  const [volume, setVolume] = useState(0)
  const [where, setWhere] = useState<'wall' | 'below'>('wall')
  const [wallId, setWallId] = useState('panel')
  const [floorId, setFloorId] = useState('slab')
  const [lining, setLining] = useState(false)
  const [leaks, setLeaks] = useState(false)
  const [areaM2, setArea] = useState(12)
  const [furnished, setFurnished] = useState(true)
  const [quietId, setQuietId] = useState('night')
  const [night, setNight] = useState(true)

  const src = ROOM_SOURCES.find((s) => s.id === srcId)!
  const partition = where === 'wall' ? WALLS.find((w) => w.id === wallId)! : FLOORS.find((f) => f.id === floorId)!
  const bg = QUIET.find((q) => q.id === quietId)!.dba
  const input: RoomInput = { src, volume, where, partition, lining, leaks, areaM2, neighbourM3: 40, furnished, bg, night }
  const r = useMemo(() => transmit(input), [JSON.stringify({ ...input, src: src.id, partition: partition.id })])
  const v = verdict(r)

  // What-ifs: each fix applied alone, ranked by how much it helps.
  const fixes = [
    !lining && { t: where === 'wall' ? 'Незалежна обшивка стіни (каркас + вата + гіпсокартон)' : 'Підвісна стеля з ватою у сусіда', i: { ...input, lining: true } },
    leaks && { t: 'Загерметизувати щілини, розетки наскрізь і отвори для труб', i: { ...input, leaks: false } },
    where === 'below' && floorId !== 'floating' && { t: 'Плаваюча стяжка на звукоізоляції', i: { ...input, partition: FLOORS.find((f) => f.id === 'floating')! } },
    where === 'below' && src.impact != null && floorId !== 'carpet' && floorId !== 'floating' && { t: 'Товстий килим', i: { ...input, partition: FLOORS.find((f) => f.id === 'carpet')! } },
    { t: 'Зробити тихіше на 6 дБ (гучність ×½ на слух — це −10 дБ)', i: { ...input, volume: volume - 6 } },
    where === 'wall' && { t: 'Відсунути колонки від спільної стіни', i: { ...input, volume: volume - 3 } },
  ].filter((x): x is { t: string; i: RoomInput } => !!x)
    .map((f) => ({ t: f.t, d: r.LA - transmit(f.i).LA }))
    .filter((f) => f.d > 0.5)
    .sort((a, b) => b.d - a.d)

  return (
    <div className="app room-page">
      <header className="topbar glass">
        <div className="logo">◉</div>
        <div>
          <h1>Звук у квартирі</h1>
          <p>Чи почує сусід і як це виправити</p>
        </div>
      </header>

      <aside className="panel glass">
        <section>
          <h2>1 · Що звучить у вас</h2>
          <select value={srcId} onChange={(e) => setSrcId(e.target.value)}>
            {GROUPS.map((g) => (
              <optgroup key={g} label={g}>
                {ROOM_SOURCES.filter((s) => s.group === g).map((s) => <option key={s.id} value={s.id}>{s.emoji} {s.name}</option>)}
              </optgroup>
            ))}
          </select>
          {src.note && <p className="hint">{src.note}</p>}
          <label className="row">
            <span>Гучність відносно типової <b>{volume > 0 ? '+' : ''}{volume} дБ</b></span>
            <input type="range" min={-20} max={15} value={volume} onChange={(e) => setVolume(+e.target.value)} />
          </label>
          <p className="hint">+10 дБ на слух звучить удвічі гучніше, а енергії в 10 разів більше.</p>
        </section>

        <section>
          <h2>2 · Де сусід</h2>
          <div className="seg">
            <button className={where === 'wall' ? 'on' : ''} onClick={() => setWhere('wall')}>За стіною</button>
            <button className={where === 'below' ? 'on' : ''} onClick={() => setWhere('below')}>Знизу</button>
          </div>
          {where === 'wall' ? (
            <select value={wallId} onChange={(e) => setWallId(e.target.value)}>
              {WALLS.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          ) : (
            <select value={floorId} onChange={(e) => setFloorId(e.target.value)}>
              {FLOORS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          )}
          <p className="hint">{partition.note}</p>
          <label className="check"><input type="checkbox" checked={lining} onChange={(e) => setLining(e.target.checked)} />
            {where === 'wall' ? 'Є незалежна обшивка (каркас + вата)' : 'У сусіда підвісна стеля з ватою'}</label>
          <label className="check"><input type="checkbox" checked={leaks} onChange={(e) => setLeaks(e.target.checked)} />
            Є щілини: розетки наскрізь, отвори для труб, вентиляція</label>
          <label className="row">
            <span>Площа спільної {where === 'wall' ? 'стіни' : 'стелі'} <b>{areaM2} м²</b></span>
            <input type="range" min={5} max={30} value={areaM2} onChange={(e) => setArea(+e.target.value)} />
          </label>
          <label className="check"><input type="checkbox" checked={furnished} onChange={(e) => setFurnished(e.target.checked)} />
            Кімната сусіда мебльована (менше луни)</label>
        </section>

        <section>
          <h2>3 · Коли й наскільки тихо в сусіда</h2>
          <div className="seg">
            <button className={!night ? 'on' : ''} onClick={() => setNight(false)}>День<small>08–22</small></button>
            <button className={night ? 'on' : ''} onClick={() => setNight(true)}>Ніч<small>22–08</small></button>
          </div>
          <div className="seg">
            {QUIET.map((q) => (
              <button key={q.id} className={quietId === q.id ? 'on' : ''} onClick={() => setQuietId(q.id)}>{q.name}<small>{q.dba} дБА</small></button>
            ))}
          </div>
          <p className="hint">Чи чути звук, залежить від того, наскільки він гучніший за тишу в кімнаті сусіда.</p>
        </section>
      </aside>

      <main className="room-main">
        <div className="glass room-scene">
          <Scene where={where} emoji={src.emoji} face={v.face} r={r} leaks={leaks} lining={lining} />
        </div>

        <div className={`glass listener room-verdict tone-${v.tone}`}>
          <div className="lhead">
            <div className="pin">{v.face}</div>
            <div>
              <div className="verdict">{v.text}</div>
              <div className="lkm">{where === 'wall' ? 'Сусід за стіною' : 'Сусід знизу'}</div>
            </div>
            <div className="big">{Math.round(r.LA)}<small>дБА у сусіда</small></div>
          </div>
          <table>
            <tbody>
              <tr><td>Тиша в кімнаті сусіда</td><td>{bg} дБА</td></tr>
              <tr><td>Ваш звук {r.margin >= 0 ? 'гучніший' : 'тихіший'} за неї на<small>Від 0 дБ уже можна розрізнити, від +10 дБ звук помітний.</small></td><td>{Math.abs(Math.round(r.margin))} дБ</td></tr>
              {r.words && <tr><td>Слова</td><td>{{ yes: 'розбірливі', muffled: 'бубніння', no: 'не чути' }[r.words]}</td></tr>}
              <tr><td>Найгучніше проходить<small>{BANDS[r.dominant] <= 125 ? 'Бас: важкі стіни гірше зупиняють низькі частоти.' : BANDS[r.dominant] >= 2000 ? 'Високі частоти: зазвичай через щілини.' : 'Середні частоти: голос і більшість музики.'}</small></td><td>{BANDS[r.dominant]} Гц</td></tr>
              <tr className={r.over ? '' : 'sum'}><td>Санітарна норма, {night ? 'ніч' : 'день'}<small>{src.impact != null ? 'Для ударів — максимальний рівень' : 'Еквівалентний рівень'} за наказом МОЗ № 463.</small></td>
                <td className={r.over ? 'over' : ''}>{src.impact != null ? r.normMax : r.normEq} дБА{r.over ? ' — перевищено' : ''}</td></tr>
            </tbody>
          </table>
          {fixes.length > 0 && (
            <>
              <h3 className="fixes-h">Що допоможе найбільше</h3>
              <ul className="fixes">
                {fixes.slice(0, 4).map((f) => <li key={f.t}><span>{f.t}</span><b>−{f.d.toFixed(0)} дБ</b></li>)}
              </ul>
            </>
          )}
        </div>

        <div className="glass room-chart">
          <h2>Спектр: що зупиняє {where === 'wall' ? 'стіна' : 'перекриття'}, а що проходить</h2>
          <Bands r={r} bg={bg} />
        </div>
      </main>
    </div>
  )
}

function Scene({ where, emoji, face, r, leaks, lining }: { where: 'wall' | 'below'; emoji: string; face: string; r: RoomResult; leaks: boolean; lining: boolean }) {
  const wall = where === 'wall'
  const strength = Math.max(0, Math.min(1, (r.margin + 10) / 30)) // how visible the waves are on the other side
  const W = 560, H = 260
  const mine = wall ? { x: 20, y: 30, w: 250, h: 200 } : { x: 130, y: 10, w: 300, h: 110 }
  const theirs = wall ? { x: 290, y: 30, w: 250, h: 200 } : { x: 130, y: 140, w: 300, h: 110 }
  const sx = mine.x + mine.w / 2, sy = mine.y + mine.h / 2
  const tx = theirs.x + theirs.w / 2, ty = theirs.y + theirs.h / 2
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="scene">
      <defs>
        <clipPath id="mine"><rect {...mine} /></clipPath>
        <clipPath id="theirs"><rect {...theirs} /></clipPath>
      </defs>
      <rect {...mine} rx={8} className="room-box" />
      <rect {...theirs} rx={8} className="room-box" />
      {wall
        ? <rect x={272} y={30} width={16} height={200} className="partition" />
        : <rect x={130} y={122} width={300} height={16} className="partition" />}
      {lining && (wall ? <rect x={292} y={30} width={5} height={200} className="lining" /> : <rect x={130} y={140} width={300} height={5} className="lining" />)}
      {leaks && (wall ? <rect x={272} y={176} width={16} height={4} className="leak" /> : <rect x={360} y={122} width={4} height={16} className="leak" />)}
      <g clipPath="url(#mine)">
        {[0, 1, 2, 3].map((i) => <circle key={i} cx={sx} cy={sy} r={10} className="wave" style={{ animationDelay: `${i * 0.6}s` }} />)}
      </g>
      <g clipPath="url(#theirs)" style={{ opacity: strength }}>
        {[0, 1, 2, 3].map((i) => <circle key={i} cx={wall ? 288 : tx} cy={wall ? ty : 138} r={10} className="wave thru" style={{ animationDelay: `${0.3 + i * 0.6}s` }} />)}
      </g>
      <text x={sx} y={sy + 9} className="emoji">{emoji}</text>
      <text x={tx + (wall ? 50 : 90)} y={ty + 9} className="emoji">{face}</text>
      <text x={mine.x + 10} y={mine.y + 18} className="label">Ви · {Number.isFinite(sumA(r.yours)) ? `${Math.round(sumA(r.yours))} дБА` : 'удари в підлогу'}</text>
      <text x={theirs.x + 10} y={theirs.y + 18} className="label">Сусід · {Math.round(r.LA)} дБА</text>
    </svg>
  )
}

const sumA = (s: number[]) => 10 * Math.log10(s.reduce((a, x, i) => a + 10 ** ((x + A_WEIGHT[i]) / 10), 0))

function Bands({ r, bg }: { r: RoomResult; bg: number }) {
  const W = 640, H = 200, pad = 36, top = 110, bottom = 0
  const y = (db: number) => pad / 2 + ((top - Math.max(bottom, Math.min(top, db))) / (top - bottom)) * (H - pad)
  const col = (W - pad) / BANDS.length
  const bgBands = BG_SHAPE.map((d) => bg + d)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="bands">
      {[0, 20, 40, 60, 80, 100].map((d) => (
        <g key={d}>
          <line x1={pad} x2={W} y1={y(d)} y2={y(d)} className="grid" />
          <text x={pad - 6} y={y(d) + 4} className="axis" textAnchor="end">{d}</text>
        </g>
      ))}
      {BANDS.map((f, i) => {
        const x = pad + i * col + col * 0.15, w = col * 0.7
        const yours = r.yours[i], theirs = r.theirs[i]
        return (
          <g key={f}>
            {Number.isFinite(yours) && <rect x={x} y={y(yours)} width={w} height={y(bottom) - y(yours)} className="bar-yours" />}
            {Number.isFinite(yours) && <rect x={x} y={y(yours)} width={w} height={Math.max(0, y(theirs) - y(yours))} className="bar-loss" />}
            <rect x={x} y={y(theirs)} width={w} height={y(bottom) - y(theirs)} className="bar-theirs" />
            {Number.isFinite(yours) && <text x={x + w / 2} y={y((yours + theirs) / 2) + 4} className="loss-t" textAnchor="middle">−{Math.round(yours - theirs)}</text>}
            <text x={x + w / 2} y={H - 2} className="axis" textAnchor="middle">{f < 1000 ? f : `${f / 1000}k`}</text>
          </g>
        )
      })}
      <polyline className="bg-line" points={bgBands.map((d, i) => `${pad + (i + 0.5) * col},${y(Math.max(d, HEARING_THRESHOLD[i]))}`).join(' ')} />
      <g className="legend" transform={`translate(${W - 300}, 14)`}>
        <rect width={10} height={10} className="bar-yours" /><text x={14} y={9}>у вас</text>
        <rect x={62} width={10} height={10} className="bar-theirs" /><text x={76} y={9}>у сусіда</text>
        <line x1={142} x2={160} y1={5} y2={5} className="bg-line" /><text x={164} y={9}>тиша / поріг слуху</text>
      </g>
    </svg>
  )
}

