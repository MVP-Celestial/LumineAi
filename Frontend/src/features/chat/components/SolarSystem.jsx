import React, { useEffect, useRef } from 'react'
import { getPlanetTextures, TEX_W, TEX_H } from './planetTextures'

// orbit radius (0..1 of the widest orbit), size (px), base colour, seconds per orbit
const PLANETS = [
  { tex: 'mercury', r: 0.17, size: 3.4, color: [185, 179, 169], period: 5, spin: 0.02, atmo: null },
  { tex: 'venus',   r: 0.25, size: 5.2, color: [235, 200, 143], period: 8, spin: 0.01, atmo: [255, 220, 160] },
  { tex: 'earth',   r: 0.33, size: 5.6, color: [90, 166, 240], period: 11, spin: 0.12, atmo: [120, 190, 255], clouds: true },
  { tex: 'mars',    r: 0.41, size: 4.3, color: [224, 109, 67], period: 15, spin: 0.11, atmo: [255, 160, 120] },
  { tex: 'jupiter', r: 0.55, size: 11,  color: [221, 183, 140], period: 24, spin: 0.25, atmo: [255, 225, 185] },
  { tex: 'saturn',  r: 0.68, size: 9.2, color: [233, 212, 155], period: 32, spin: 0.22, atmo: [255, 230, 180], ring: true },
  { tex: 'uranus',  r: 0.81, size: 6.4, color: [147, 221, 228], period: 44, spin: 0.15, atmo: [170, 240, 245] },
  { tex: 'neptune', r: 0.93, size: 6.2, color: [86, 117, 230], period: 56, spin: 0.16, atmo: [120, 150, 255] },
]

const HOLO = [120, 170, 255]   // hologram light
const TILT = 0.26              // orbit ellipse height / width (flat, horizontal plane)

// pull a colour toward the hologram's blue, so planets keep a hint of their own colour
const tint = ([r, g, b], k = 0.5, a = 1) =>
  `rgba(${Math.round(r + (HOLO[0] - r) * k)},${Math.round(g + (HOLO[1] - g) * k)},${Math.round(b + (HOLO[2] - b) * k)},${a})`

/**
 * Holographic solar system for the new-chat screen: an emitter platform at the
 * bottom projects a beam, and the solar system floats above it as a hologram
 * (blue tint, additive light, scanlines, slight flicker).
 * Canvas 2D; pauses when hidden/off screen; still frame with reduced motion.
 */
export default function SolarSystem({ className = '', dark = true }) {
  const canvasRef = useRef(null)
  const darkRef = useRef(dark)
  darkRef.current = dark

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!ctx) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const phase = PLANETS.map(() => Math.random() * Math.PI * 2)
    const textures = getPlanetTextures()
    const motes = Array.from({ length: 30 }, () => ({ x: Math.random() * 2 - 1, y: Math.random(), v: 0.15 + Math.random() * 0.25, h: Math.random() * 360 }))
    let W = 0, H = 0, dpr = 1

    const resize = () => {
      dpr = Math.min((window.devicePixelRatio || 1) * 1.5, 3) // supersampled: smooth, non-jagged edges
      W = canvas.clientWidth
      H = canvas.clientHeight
      canvas.width = Math.round(W * dpr)
      canvas.height = Math.round(H * dpr)
    }

    const draw = (t) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.globalCompositeOperation = 'source-over'
      ctx.clearRect(0, 0, W, H)

      const cx = W / 2
      const holoY = H * 0.36          // hologram centre
      const RX = W * 0.42             // widest orbit
      const baseY = H * 0.84          // emitter top surface
      const ERX = W * 0.2, ERY = ERX * 0.26, THICK = Math.max(8, H * 0.045)
      const light = !darkRef.current
      // additive light vanishes on a white page: in light mode blend normally and push saturation
      const GLOW = light ? 'source-over' : 'lighter'
      const L = light ? 48 : 55                       // HSL lightness of the RGB colours
      const flicker = 0.92 + 0.08 * Math.sin(t * 23) * Math.sin(t * 7.3)

      // ---- beam: a cone of light from the emitter up to the hologram
      ctx.globalCompositeOperation = GLOW
      // iridescent beam: a slowly drifting spectrum across, fading upward
      const hue0 = (t * 20) % 360
      const beam = ctx.createLinearGradient(cx - RX, 0, cx + RX, 0)
      for (let k = 0; k <= 6; k++) beam.addColorStop(k / 6, `hsla(${(hue0 + k * 60) % 360},100%,${L}%,${light ? 0.34 : 0.2})`)
      ctx.fillStyle = beam
      ctx.beginPath()
      ctx.moveTo(cx - ERX * 0.92, baseY)
      ctx.lineTo(cx - RX * 0.9, holoY - RX * TILT * 0.4)
      ctx.lineTo(cx + RX * 0.9, holoY - RX * TILT * 0.4)
      ctx.lineTo(cx + ERX * 0.92, baseY)
      ctx.closePath()
      ctx.save()
      ctx.clip()
      ctx.fillRect(0, 0, W, H)
      // fade the spectrum out toward the hologram
      const fade = ctx.createLinearGradient(0, baseY, 0, holoY - RX * TILT * 0.4)
      fade.addColorStop(0, 'rgba(0,0,0,0)')
      fade.addColorStop(1, 'rgba(0,0,0,1)')
      ctx.globalCompositeOperation = 'destination-out'
      ctx.fillStyle = fade
      ctx.fillRect(0, 0, W, H)
      ctx.restore()
      ctx.globalCompositeOperation = GLOW
      // brighter core streaks
      for (const [n, k] of [-0.55, 0, 0.55].entries()) {
        const g = ctx.createLinearGradient(0, baseY, 0, holoY)
        g.addColorStop(0, `hsla(${(hue0 + n * 120) % 360},100%,${L}%,${light ? 0.45 : 0.25})`)
        g.addColorStop(1, `hsla(${(hue0 + n * 120) % 360},100%,${L}%,0)`)
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.moveTo(cx + ERX * k - 2, baseY)
        ctx.lineTo(cx + RX * k * 0.8 - 6, holoY)
        ctx.lineTo(cx + RX * k * 0.8 + 6, holoY)
        ctx.lineTo(cx + ERX * k + 2, baseY)
        ctx.fill()
      }
      // rising light motes
      for (const m of motes) {
        const y = (m.y - t * m.v) % 1
        const yy = ((y + 1) % 1)
        const py = baseY - yy * (baseY - holoY)
        const spread = ERX + (RX * 0.85 - ERX) * yy
        const px = cx + m.x * spread * 0.9
        ctx.fillStyle = `hsla(${m.h},100%,${light ? 45 : 70}%,${((light ? 0.9 : 0.6) * (1 - yy)).toFixed(3)})`
        ctx.fillRect(px, py, 1.5, 1.5)
      }

      // ---- the hologram
      ctx.save()
      ctx.globalAlpha = flicker
      ctx.translate(cx, holoY)

      // orbits (flat, horizontal)
      for (const p of PLANETS) {
        ctx.beginPath()
        ctx.ellipse(0, 0, p.r * RX, p.r * RX * TILT, 0, 0, Math.PI * 2)
        ctx.strokeStyle = tint(p.color, 0.1, light ? 0.6 : 0.3)
        ctx.lineWidth = 1
        ctx.stroke()
      }

      const bodies = PLANETS.map((p, i) => {
        const a = phase[i] + (t / p.period) * Math.PI * 2
        const depth = Math.sin(a)
        return { p, x: Math.cos(a) * p.r * RX, y: depth * p.r * RX * TILT, depth }
      })

      // Saturn's ring: several bands with the Cassini gap; back half / front half
      const drawRing = (x, y, s, from, to, vis) => {
        const bands = [[1.45, 0.5], [1.62, 0.75], [1.78, 0.9], [1.9, 0.0], [2.02, 0.65], [2.2, 0.35]] // [radius, opacity]; 1.9 = gap
        for (const [rr, op] of bands) {
          if (!op) continue
          ctx.beginPath()
          ctx.ellipse(x, y, s * rr, s * rr * 0.28, -0.08, from, to)
          ctx.strokeStyle = `rgba(232,208,160,${(op * vis).toFixed(3)})`
          ctx.lineWidth = Math.max(0.8, s * 0.14)
          ctx.stroke()
        }
      }

      const drawPlanet = ({ p, x, y, depth }, t) => {
        const s = p.size * (0.86 + 0.24 * (depth + 1) / 2)
        const vis = 0.7 + 0.3 * (depth + 1) / 2
        if (p.ring) drawRing(x, y, s, Math.PI, Math.PI * 2, vis)

        // light comes from the sun at the origin
        const len = Math.hypot(x, y) || 1
        const lx = -x / len, ly = -y / len

        ctx.save()
        ctx.globalAlpha = vis
        ctx.beginPath()
        ctx.arc(x, y, s, 0, Math.PI * 2)
        ctx.clip()

        // surface: a window of the texture scrolls past -> the planet spins
        const tex = textures[p.tex]
        const win = TEX_W / 2
        const off = (((t * p.spin * TEX_W) % TEX_W) + TEX_W) % TEX_W
        const drawStrip = (img, o) => {
          const first = Math.min(win, TEX_W - o)
          ctx.drawImage(img, o, 0, first, TEX_H, x - s, y - s, (first / win) * 2 * s, 2 * s)
          if (first < win) ctx.drawImage(img, 0, 0, win - first, TEX_H, x - s + (first / win) * 2 * s, y - s, ((win - first) / win) * 2 * s, 2 * s)
        }
        drawStrip(tex, off)
        if (p.clouds) drawStrip(textures.earthClouds, (off * 1.35 + 37) % TEX_W)

        // round it: darker toward the limb
        const limb = ctx.createRadialGradient(x, y, s * 0.35, x, y, s)
        limb.addColorStop(0, 'rgba(0,0,0,0)')
        limb.addColorStop(1, 'rgba(0,0,0,0.55)')
        ctx.fillStyle = limb
        ctx.fillRect(x - s, y - s, 2 * s, 2 * s)

        // day / night terminator
        const term = ctx.createLinearGradient(x + lx * s, y + ly * s, x - lx * s, y - ly * s)
        term.addColorStop(0, 'rgba(0,0,0,0)')
        term.addColorStop(0.5, 'rgba(0,0,0,0.12)')
        term.addColorStop(0.72, 'rgba(0,0,0,0.6)')
        term.addColorStop(1, 'rgba(0,0,0,0.85)')
        ctx.fillStyle = term
        ctx.fillRect(x - s, y - s, 2 * s, 2 * s)

        // soft specular highlight on the lit side
        const hx = x + lx * s * 0.45, hy = y + ly * s * 0.45
        const spec = ctx.createRadialGradient(hx, hy, 0, hx, hy, s * 0.6)
        spec.addColorStop(0, 'rgba(255,255,255,0.28)')
        spec.addColorStop(1, 'rgba(255,255,255,0)')
        ctx.fillStyle = spec
        ctx.fillRect(x - s, y - s, 2 * s, 2 * s)
        ctx.restore()

        // atmosphere: a thin glowing rim, brightest on the lit side
        if (p.atmo) {
          const a = ctx.createLinearGradient(x + lx * s, y + ly * s, x - lx * s, y - ly * s)
          a.addColorStop(0, `rgba(${p.atmo},${(0.85 * vis).toFixed(2)})`)
          a.addColorStop(1, `rgba(${p.atmo},${(0.15 * vis).toFixed(2)})`)
          ctx.beginPath()
          ctx.arc(x, y, s + 0.6, 0, Math.PI * 2)
          ctx.strokeStyle = a
          ctx.lineWidth = Math.max(0.8, s * 0.16)
          ctx.stroke()
        }

        if (p.ring) drawRing(x, y, s, 0, Math.PI, vis)
      }

      const sorted = [...bodies].sort((a, b) => a.depth - b.depth)
      sorted.filter((b) => b.depth < 0).forEach((b) => drawPlanet(b, t))

      // sun: bright hologram core with a warm heart
      const SR = Math.max(9, W * 0.03)
      const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, SR * 4)
      halo.addColorStop(0, 'rgba(255,190,90,0.5)')
      halo.addColorStop(0.5, 'rgba(255,120,60,0.15)')
      halo.addColorStop(1, 'rgba(255,120,60,0)')
      ctx.fillStyle = halo
      ctx.beginPath()
      ctx.arc(0, 0, SR * 4, 0, Math.PI * 2)
      ctx.fill()
      const sg = ctx.createRadialGradient(-SR * 0.3, -SR * 0.3, SR * 0.1, 0, 0, SR)
      sg.addColorStop(0, 'rgba(255,250,235,1)')
      sg.addColorStop(0.5, 'rgba(255,205,110,1)')
      sg.addColorStop(1, 'rgba(255,130,40,0.85)')
      ctx.beginPath()
      ctx.arc(0, 0, SR, 0, Math.PI * 2)
      ctx.fillStyle = sg
      ctx.fill()

      sorted.filter((b) => b.depth >= 0).forEach((b) => drawPlanet(b, t))
      ctx.restore()

      // scanlines over the hologram (slowly scrolling)
      ctx.globalCompositeOperation = 'destination-out'
      const top = holoY - RX * TILT - 18, bot = holoY + RX * TILT + 18
      const off = (t * 12) % 3
      ctx.fillStyle = 'rgba(0,0,0,0.35)'
      for (let y = top + off; y < bot; y += 3) ctx.fillRect(cx - RX - 10, y, RX * 2 + 20, 1)

      // ---- emitter platform (drawn last, solid, so the beam starts from it)
      ctx.globalCompositeOperation = 'source-over'
      // body
      ctx.beginPath()
      ctx.ellipse(cx, baseY + THICK, ERX, ERY, 0, 0, Math.PI)
      ctx.lineTo(cx - ERX, baseY)
      ctx.ellipse(cx, baseY, ERX, ERY, 0, Math.PI, 0, true)
      ctx.closePath()
      ctx.fillStyle = light ? '#8E929B' : '#0B0C12'
      ctx.fill()
      const side = ctx.createLinearGradient(cx - ERX, 0, cx + ERX, 0)
      side.addColorStop(0, light ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.02)')
      side.addColorStop(0.5, light ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.10)')
      side.addColorStop(1, light ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.02)')
      ctx.fillStyle = side
      ctx.fill()
      ctx.strokeStyle = light ? 'rgba(70,74,82,0.55)' : 'rgba(255,255,255,0.06)'  // clean silhouette
      ctx.lineWidth = 0.75
      ctx.stroke()
      // top surface
      ctx.beginPath()
      ctx.ellipse(cx, baseY, ERX, ERY, 0, 0, Math.PI * 2)
      ctx.fillStyle = light ? '#3A3D46' : '#12141E'
      ctx.fill()
      // rainbow rim
      const rim = ctx.createLinearGradient(cx - ERX, 0, cx + ERX, 0)
      for (let k = 0; k <= 6; k++) rim.addColorStop(k / 6, `hsla(${(hue0 + k * 60) % 360},100%,${L}%,${light ? 0.9 : 0.6})`)
      ctx.strokeStyle = rim
      ctx.lineWidth = 1
      ctx.stroke()
      // grid of light dots: a rotating colour wheel that pulses outward
      ctx.globalCompositeOperation = GLOW
      const step = Math.max(6, ERX / 7)
      for (let i = -8; i <= 8; i++) {
        for (let j = -8; j <= 8; j++) {
          const x = i * step, y = j * step * 0.26
          const d = (x / ERX) ** 2 + (y / ERY) ** 2
          if (d > 0.82) continue
          const pulse = 0.65 + 0.35 * Math.sin(t * 3 - Math.sqrt(d) * 7)
          const a = (0.15 + 0.85 * Math.exp(-d * 2.6)) * pulse
          const hue = (hue0 + Math.atan2(y / ERY, x / ERX) * 57.3 + Math.sqrt(d) * 90) % 360
          ctx.fillStyle = `hsla(${hue},100%,${light ? 60 : 68}%,${a.toFixed(3)})`
          ctx.beginPath()
          ctx.arc(cx + x, baseY + y, 1.3, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.globalCompositeOperation = 'source-over'
    }

    resize()
    const ro = new ResizeObserver(() => { resize(); if (reduce) draw(0) })
    ro.observe(canvas)

    let raf = 0, visible = true, sim = 0, last = performance.now(), speed = 1, target = 1
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      speed += (target - speed) * (1 - Math.exp(-dt * 4))
      sim += dt * speed
      draw(sim)
      raf = requestAnimationFrame(loop)
    }
    const start = () => { if (!raf && visible && !document.hidden && !reduce) { last = performance.now(); raf = requestAnimationFrame(loop) } }
    const stop = () => { cancelAnimationFrame(raf); raf = 0 }

    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? start() : stop() })
    io.observe(canvas)
    const onVis = () => (document.hidden ? stop() : start())
    document.addEventListener('visibilitychange', onVis)
    const onEnter = () => { target = 3 }
    const onLeave = () => { target = 1 }
    canvas.addEventListener('pointerenter', onEnter)
    canvas.addEventListener('pointerleave', onLeave)

    if (reduce) draw(0)
    else start()

    return () => {
      stop()
      ro.disconnect()
      io.disconnect()
      document.removeEventListener('visibilitychange', onVis)
      canvas.removeEventListener('pointerenter', onEnter)
      canvas.removeEventListener('pointerleave', onLeave)
    }
  }, [])

  return <canvas ref={canvasRef} aria-hidden="true" className={`block ${className}`} />
}
