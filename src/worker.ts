import { computeField } from './physics/field'

self.onmessage = (e: MessageEvent) => {
  const { id, src, weather } = e.data
  self.postMessage({ id, field: computeField(src, weather) })
}
