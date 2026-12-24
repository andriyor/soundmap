import { useEffect, useRef, useState } from 'react'
import type { Field } from './physics/field'
import type { Weather } from './physics/physics'
import type { Source } from './presets'

/** Ray-traces the sound field in a worker so sliders stay smooth. */
export function useField(src: Source, weather: Weather) {
  const [state, setState] = useState<{ field: Field | null; busy: boolean }>({ field: null, busy: false })
  const worker = useRef<Worker>(null)
  const last = useRef(0)

  useEffect(() => {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e) => e.data.id === last.current && setState({ field: e.data.field, busy: false })
    worker.current = w
    return () => w.terminate()
  }, [])

  useEffect(() => {
    if (src.kind === 'boom') return setState({ field: null, busy: false })
    setState((s) => ({ ...s, busy: true }))
    const t = setTimeout(() => worker.current?.postMessage({ id: ++last.current, src, weather }), 120)
    return () => clearTimeout(t)
  }, [src, weather])

  return state
}
