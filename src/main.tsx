import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import 'maplibre-gl/dist/maplibre-gl.css'
import './styles.css'
import App from './App'
import { Room } from './room/Room'

function Root() {
  const [tab, setTab] = useState<'map' | 'room'>(location.hash === '#room' ? 'room' : 'map')
  const go = (t: 'map' | 'room') => { setTab(t); history.replaceState(null, '', t === 'room' ? '#room' : '#') }
  return (
    <>
      {tab === 'map' ? <App /> : <Room />}
      <nav className="tabs glass">
        <button className={tab === 'map' ? 'on' : ''} onClick={() => go('map')}>🗺️ Карта</button>
        <button className={tab === 'room' ? 'on' : ''} onClick={() => go('room')}>🏠 Квартира</button>
      </nav>
    </>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><Root /></StrictMode>)
