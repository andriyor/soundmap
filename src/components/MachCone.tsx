import { useEffect, useRef } from 'react'
import { soundSpeed, temperatureK, type Weather } from '../physics/physics'
import type { Source } from '../presets'

const LOOP_S = 10 // real seconds per pass

export function machGeometry(src: Source, w: Weather) {
  const c = soundSpeed(temperatureK(src.alt, w)) // cone angle is set by the speed of sound where the vehicle flies
  const v = src.mach! * c
  const alpha = Math.asin(1 / src.mach!)
  const behindKm = src.alt / 1000 / Math.tan(alpha) // where the cone meets the ground, behind the vehicle
  return { c, v, alpha, behindKm, delayS: (behindKm * 1000) / v }
}

/** Side view along the track: wavefronts piling up into a Mach cone that sweeps over the listener. */
export function MachCone({ src, weather }: { src: Source; weather: Weather }) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const cv = canvas.current!
    const { c, v, alpha, behindKm, delayS } = machGeometry(src, weather)
    const h = src.alt / 1000
    // shortcut: straight rays in a uniform atmosphere; real cone edges bend up near the ground (that is the carpet edge).
    const xMin = -behindKm * 0.5 - 25, xMax = behindKm * 1.5 + 25
    const simS = ((xMax - xMin) * 1000) / v
    let raf = 0
    const start = performance.now()

    const frame = (now: number) => {
      const dpr = devicePixelRatio, W = cv.clientWidth, H = cv.clientHeight
      if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr }
      const g = cv.getContext('2d')!
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.clearRect(0, 0, W, H)

      const t = (((now - start) / 1000) % LOOP_S) / LOOP_S * simS
      const k = Math.min((W - 20) / (xMax - xMin), (H - 40) / (h * 1.6)) // px per km, same both ways so angles are true
      const X = (km: number) => 10 + (km - xMin) * k
      const groundY = H - 24
      const Y = (km: number) => groundY - km * k
      const xm = xMin + (v * t) / 1000

      // sky gradient and ground
      const sky = g.createLinearGradient(0, 0, 0, groundY)
      sky.addColorStop(0, 'rgba(30,27,75,.5)')
      sky.addColorStop(1, 'rgba(8,47,73,.4)')
      g.fillStyle = sky
      g.fillRect(0, 0, W, groundY)
      g.fillStyle = '#1e293b'
      g.fillRect(0, groundY, W, H - groundY)

      // wavefronts emitted every few seconds, each expanding at c from where the vehicle was
      g.lineWidth = 1
      const step = simS / 24
      for (let te = 0; te < t; te += step) {
        const r = (c * (t - te)) / 1000
        const age = (t - te) / simS
        g.strokeStyle = `rgba(94,234,212,${0.55 * (1 - age)})`
        g.beginPath()
        g.arc(X(xMin + (v * te) / 1000), Y(h), r * k, 0, Math.PI * 2)
        g.stroke()
      }

      // the cone: envelope of all spheres
      const len = ((v * t) / 1000) * Math.cos(alpha) // tangent point of the oldest sphere
      g.strokeStyle = '#fb7185'
      g.lineWidth = 2.5
      g.shadowColor = '#fb7185'
      g.shadowBlur = 12
      g.beginPath()
      for (const s of [1, -1]) {
        g.moveTo(X(xm), Y(h))
        g.lineTo(X(xm - len * Math.cos(alpha)), Y(h + s * len * Math.sin(alpha)))
      }
      g.stroke()
      g.shadowBlur = 0

      // vehicle
      g.fillStyle = '#f8fafc'
      g.beginPath()
      g.moveTo(X(xm) + 9, Y(h))
      g.lineTo(X(xm) - 7, Y(h) - 4)
      g.lineTo(X(xm) - 7, Y(h) + 4)
      g.fill()

      // listener at x = 0
      const xg = xm - behindKm // cone footprint on the ground
      const sinceBoom = xg >= 0 ? (xg * 1000) / v : -1
      g.fillStyle = '#5eead4'
      g.beginPath()
      g.arc(X(0), groundY, 5, 0, Math.PI * 2)
      g.fill()
      g.font = '12px system-ui'
      g.fillStyle = '#e2e8f0'
      g.fillText('ви', X(0) - 6, groundY + 18)
      if (sinceBoom >= 0 && sinceBoom < 6) {
        const a = 1 - sinceBoom / 6
        g.strokeStyle = `rgba(251,113,133,${a})`
        g.lineWidth = 3
        g.beginPath()
        g.arc(X(0), groundY, 8 + sinceBoom * 12, Math.PI, 2 * Math.PI)
        g.stroke()
        g.fillStyle = `rgba(254,205,211,${a})`
        g.font = 'bold 18px system-ui'
        g.fillText('БАХ!', X(0) + 10, groundY - 14)
      }

      // status line
      const overhead = xm >= 0
      g.font = '12px system-ui'
      g.fillStyle = '#cbd5e1'
      const status = !overhead
        ? 'Ракета наближається. Звуку ще немає: вона обганяє власний звук.'
        : sinceBoom < 0
          ? `Ракета вже над вами, але тихо. Удар прийде через ${Math.ceil(delayS - (xm * 1000) / v)} с.`
          : 'Конус пройшов над вами: подвійний «бах-бах» (ніс і хвіст).'
      g.fillText(status, 12, 18)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [src, weather])

  return <canvas ref={canvas} className="xsec" />
}
