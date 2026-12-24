import { useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import type { LngLat } from '../geo'

maplibregl.setWorkerUrl(workerUrl)

export type Place = { name: string; cls: string; at: LngLat }

type Props = {
  pos: LngLat
  listener: LngLat
  field: GeoJSON.FeatureCollection
  damage: GeoJSON.FeatureCollection
  track: GeoJSON.FeatureCollection
  wave: GeoJSON.FeatureCollection
  playT: number | null // seconds; while playing only areas the sound has reached are shown
  onPos: (p: LngLat) => void
  onListener: (p: LngLat) => void
  onPlaces: (p: Place[]) => void
}

const SOURCES = ['field', 'damage', 'track', 'wave'] as const

export function MapView(props: Props) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map>(null)
  const ready = useRef(false)
  const markers = useRef<{ src: maplibregl.Marker; lis: maplibregl.Marker }>(null)
  const cb = useRef(props)
  cb.current = props

  useEffect(() => {
    const m = new maplibregl.Map({
      container: el.current!,
      style: 'https://tiles.openfreemap.org/styles/dark',
      center: [31.3, 49.95],
      zoom: 6.3,
      attributionControl: { compact: true },
    })
    map.current = m
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right')

    const mk = (cls: string, at: LngLat, on: (p: LngLat) => void) => {
      const e = document.createElement('div')
      e.className = cls
      e.appendChild(document.createElement('i'))
      const marker = new maplibregl.Marker({ element: e, draggable: true }).setLngLat(at).addTo(m)
      marker.on('dragend', () => on(marker.getLngLat().toArray() as LngLat))
      return marker
    }
    markers.current = {
      src: mk('marker-src', cb.current.pos, (p) => cb.current.onPos(p)),
      lis: mk('marker-lis', cb.current.listener, (p) => cb.current.onListener(p)),
    }

    m.on('load', () => {
      const firstSymbol = m.getStyle().layers.find((l) => l.type === 'symbol')?.id
      for (const id of SOURCES) m.addSource(id, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      m.addLayer({
        id: 'field', type: 'fill', source: 'field',
        paint: {
          'fill-antialias': false,
          'fill-opacity': 0.55,
          'fill-color': ['interpolate', ['linear'], ['get', 'la'],
            20, '#3b0f70', 35, '#641a80', 50, '#8c2981', 65, '#de4968', 80, '#fe9f6d', 100, '#fecf92', 130, '#fcfdbf'],
        },
      }, firstSymbol)
      m.addLayer({ id: 'track', type: 'line', source: 'track', paint: { 'line-color': '#ff6b6b', 'line-width': 2, 'line-dasharray': [2, 2] } })
      m.addLayer({ id: 'damage', type: 'line', source: 'damage', paint: { 'line-color': '#ff4d4d', 'line-width': 1.5, 'line-opacity': 0.9 } })
      m.addLayer({
        id: 'damage-label', type: 'symbol', source: 'damage',
        layout: { 'symbol-placement': 'line', 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Regular'], 'text-size': 11 },
        paint: { 'text-color': '#ffb3b3', 'text-halo-color': '#000', 'text-halo-width': 1.5 },
      })
      m.addLayer({ id: 'wave-glow', type: 'line', source: 'wave', paint: { 'line-color': '#5eead4', 'line-width': 14, 'line-blur': 10, 'line-opacity': 0.5 } })
      m.addLayer({ id: 'wave', type: 'line', source: 'wave', paint: { 'line-color': '#ccfbf1', 'line-width': 2 } })
      ready.current = true
      sync()
    })

    m.on('click', (e) => {
      const p = e.lngLat.toArray() as LngLat
      markers.current!.lis.setLngLat(p)
      cb.current.onListener(p)
    })

    const reportPlaces = () => {
      const seen = new Set<string>()
      const places: Place[] = []
      for (const f of m.querySourceFeatures('openmaptiles', { sourceLayer: 'place' })) {
        const cls = f.properties.class as string
        if (!['city', 'town', 'village'].includes(cls) || f.geometry.type !== 'Point') continue
        const name = (f.properties['name:uk'] ?? f.properties.name) as string
        if (!name || seen.has(name)) continue
        seen.add(name)
        places.push({ name, cls, at: f.geometry.coordinates as LngLat })
      }
      cb.current.onPlaces(places)
    }
    m.on('idle', reportPlaces)
    return () => m.remove()
  }, [])

  const sync = () => {
    const m = map.current
    if (!m || !ready.current) return
    for (const id of SOURCES) (m.getSource(id) as GeoJSONSource).setData(cb.current[id])
  }

  useEffect(sync, [props.field, props.damage, props.track, props.wave])
  useEffect(() => {
    if (ready.current) map.current!.setFilter('field', props.playT === null ? null : ['<=', ['get', 't'], props.playT])
  }, [props.playT])
  useEffect(() => { markers.current?.src.setLngLat(props.pos) }, [props.pos])
  useEffect(() => { markers.current?.lis.setLngLat(props.listener) }, [props.listener])

  return <div ref={el} className="map" />
}
