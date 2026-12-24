import { useEffect, useMemo, useRef } from 'react'
import { ANGLES, traceAzimuth } from '../physics/field'
import { DZ, atmosphere, effectiveProfile, type Weather } from '../physics/physics'
import type { Source } from '../presets'

type Props = { src: Source; weather: Weather; az: number; km: number; playT: number | null }

/** Vertical slice from the source towards the listener: rays bending through the atmosphere. */
export function CrossSection({ src, weather, az, km, playT }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const maxX = Math.min(400, Math.max(30, km * 1.35))
  const zTop = Math.min(100, Math.max(8, maxX * 0.45))

  const { prof, rays } = useMemo(() => {
    const prof = effectiveProfile(atmosphere(weather), az)
    const rays = traceAzimuth(prof, Math.max(src.alt, 2), maxX * 1000, ANGLES.filter((_, i) => i % 2 === 0), true)
    return { prof, rays }
  }, [src.alt, weather, az, maxX])

  useEffect(() => {
    const cv = canvas.current!
    const draw = () => {
      const dpr = devicePixelRatio, W = cv.clientWidth, H = cv.clientHeight
      cv.width = W * dpr
      cv.height = H * dpr
      const g = cv.getContext('2d')!
      g.scale(dpr, dpr)
      const pad = { l: 34, r: 74, t: 10, b: 22 }
      const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b
      const X = (m: number) => pad.l + (m / 1000 / maxX) * pw
      const Y = (m: number) => pad.t + ph - (m / 1000 / zTop) * ph
      const c0 = prof[0]

      // Background: warm where sound is faster than at the ground (rays bend back down there), cool where slower.
      for (let py = 0; py < ph; py += 2) {
        const z = (1 - py / ph) * zTop * 1000
        const d = prof[Math.min(prof.length - 1, Math.round(z / DZ))] / c0 - 1
        g.fillStyle = d > 0 ? `rgba(251,146,60,${Math.min(0.55, d * 6)})` : `rgba(56,189,248,${Math.min(0.35, -d * 3)})`
        g.fillRect(pad.l, pad.t + py, pw, 2)
      }

      g.font = '11px system-ui'
      g.fillStyle = '#94a3b8'
      g.strokeStyle = 'rgba(148,163,184,0.15)'
      for (let i = 0; i <= 4; i++) {
        const z = (zTop * i) / 4
        g.fillText(`${Math.round(z)} км`, 2, Y(z * 1000) + 4)
        g.beginPath(); g.moveTo(pad.l, Y(z * 1000)); g.lineTo(pad.l + pw, Y(z * 1000)); g.stroke()
      }
      for (let i = 0; i <= 5; i++) g.fillText(`${Math.round((maxX * i) / 5)}`, X((maxX * i * 1000) / 5) - 8, H - 6)

      // Rays
      g.lineWidth = 1
      for (const r of rays) {
        g.strokeStyle = r.angle < 0 ? 'rgba(167,139,250,0.35)' : 'rgba(94,234,212,0.3)'
        g.beginPath()
        for (let i = 0; i < r.pts.length; i += 3) g[i ? 'lineTo' : 'moveTo'](X(r.pts[i]), Y(r.pts[i + 1]))
        g.stroke()
        g.fillStyle = '#fbbf24'
        for (const h of r.hits) if (h.x > 500) g.fillRect(X(h.x) - 1, Y(0) - 2, 2, 3)
      }

      // Wavefront particles
      if (playT !== null) {
        g.fillStyle = '#ecfeff'
        g.shadowColor = '#5eead4'
        g.shadowBlur = 8
        for (const r of rays) {
          const p = r.pts
          for (let i = 3; i < p.length; i += 3)
            if (p[i + 2] >= playT) {
              const f = (playT - p[i - 1]) / (p[i + 2] - p[i - 1] || 1)
              g.beginPath()
              g.arc(X(p[i - 3] + (p[i] - p[i - 3]) * f), Y(p[i - 2] + (p[i + 1] - p[i - 2]) * f), 2, 0, 7)
              g.fill()
              break
            }
        }
        g.shadowBlur = 0
      }

      // Source & listener
      g.fillStyle = '#f43f5e'
      g.beginPath(); g.arc(X(0), Y(Math.max(src.alt, 2)), 5, 0, 7); g.fill()
      g.strokeStyle = '#e2e8f0'
      g.setLineDash([4, 4])
      g.beginPath(); g.moveTo(X(km * 1000), pad.t); g.lineTo(X(km * 1000), Y(0)); g.stroke()
      g.setLineDash([])
      g.fillStyle = '#e2e8f0'
      g.fillText('ви', X(km * 1000) + 4, pad.t + 12)

      // Effective sound speed profile
      const px = (c: number) => W - pad.r + 8 + ((c - 260) / 120) * (pad.r - 14)
      g.strokeStyle = '#fbbf24'
      g.beginPath()
      for (let py = 0; py <= ph; py += 2) {
        const z = (1 - py / ph) * zTop * 1000
        const c = prof[Math.min(prof.length - 1, Math.round(z / DZ))]
        g[py ? 'lineTo' : 'moveTo'](px(c), pad.t + py)
      }
      g.stroke()
      g.strokeStyle = 'rgba(251,191,36,0.4)'
      g.setLineDash([2, 3])
      g.beginPath(); g.moveTo(px(c0), pad.t); g.lineTo(px(c0), Y(0)); g.stroke()
      g.setLineDash([])
      g.fillStyle = '#fbbf24'
      g.fillText('c, м/с', W - pad.r + 18, H - 6)
    }
    draw()
    const ro = new ResizeObserver(draw)
    ro.observe(cv)
    return () => ro.disconnect()
  }, [prof, rays, playT, km, maxX, zTop, src.alt])

  return <canvas ref={canvas} className="xsec" />
}
