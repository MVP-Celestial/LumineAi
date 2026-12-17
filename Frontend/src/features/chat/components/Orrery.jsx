import React, { useEffect, useImperativeHandle, useRef, useState } from 'react'
import { VERT, SKY_FRAG, LIGHT_FRAG, FRAG } from './orreryShader'
import { getPlanetTextures, TEX_W, TEX_H } from './planetTextures'
import { skyLook } from '../utils/daylight'
import { DAY_MS, MAX_DATE, MIN_DATE, longitude } from '../utils/ephemeris'

// at: place between the innermost (0) and outermost (1) orbit. Distances are
// compressed to fit a screen; the angles are the real ones.
// size: px radius on a large screen. axis: axial tilt in degrees. spin: turns / s.
const PLANETS = [
  { name: 'Mercury', tex: 'mercury', at: 0.00, size: 5.5, axis: 0, spin: 0.01, tint: [0.72, 0.70, 0.66], ask: 'Why isn’t Mercury the hottest planet?' },
  { name: 'Venus', tex: 'venus', at: 0.10, size: 9.5, axis: 3, spin: -0.008, tint: [0.95, 0.80, 0.55], ask: 'Why does Venus spin backwards?' },
  { name: 'Earth', tex: 'earth', at: 0.21, size: 10.5, axis: 23, spin: 0.03, tint: [0.42, 0.68, 1.00], ask: 'What’s happening on Earth today?' },
  { name: 'Mars', tex: 'mars', at: 0.32, size: 7.5, axis: 25, spin: 0.03, tint: [0.95, 0.48, 0.30], ask: 'When can we next launch to Mars?' },
  { name: 'Jupiter', tex: 'jupiter', at: 0.50, size: 27, axis: 3, spin: 0.05, tint: [0.90, 0.75, 0.58], ask: 'How old is Jupiter’s Great Red Spot?' },
  { name: 'Saturn', tex: 'saturn', at: 0.69, size: 21, axis: 27, spin: 0.045, tint: [0.95, 0.86, 0.62], ask: 'Are Saturn’s rings disappearing?' },
  { name: 'Uranus', tex: 'uranus', at: 0.85, size: 15, axis: 98, spin: -0.03, tint: [0.58, 0.88, 0.90], ask: 'Why is Uranus tipped on its side?' },
  { name: 'Neptune', tex: 'neptune', at: 1.00, size: 14.5, axis: 28, spin: 0.03, tint: [0.36, 0.50, 0.98], ask: 'How did maths find Neptune?' },
]

const INTRO_DAYS = 560      // the planets run through this many days to reach today
const INTRO_MS = 3400
const DAYS_PER_PX = 0.7     // dragging the sky
const SETTLE_MS = 1100
const CELL_PX = 2           // dither cell, CSS px
const SKY_CELL_PX = 3       // the same for the cloud sky

// The jump between the sky (0) and space (1), as one position along the way.
const JUMP_OUT_MS = 1700
const JUMP_HOME_MS = 1300
const PAGE_TURNS_DARK = 0.40  // the page changes colour here, hidden by the opening
const PAGE_TURNS_LIGHT = 0.42

const MIN_DAY = Math.ceil((MIN_DATE - Date.now()) / DAY_MS)
const MAX_DAY = Math.floor((MAX_DATE - Date.now()) / DAY_MS)

const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const easeOut = (x) => 1 - (1 - x) ** 4
const ramp01 = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const dateFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

function compile(gl, type, src) {
  const s = gl.createShader(type)
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader error')
  return s
}

function buildProgram(gl, frag) {
  const prog = gl.createProgram()
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT))
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, frag))
  gl.bindAttribLocation(prog, 0, 'aPos')
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link error')
  const uniforms = {}
  const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS)
  for (let i = 0; i < n; i++) {
    const name = gl.getActiveUniform(prog, i).name.replace('[0]', '')
    uniforms[name] = gl.getUniformLocation(prog, name)
  }
  return { prog, u: uniforms }
}

// all surfaces stacked in one texture, so the shader needs a single sampler
function uploadSurfaces(gl) {
  const t = getPlanetTextures()
  const rows = ['mercury', 'venus', 'earth', 'earthClouds', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']
  const c = document.createElement('canvas')
  c.width = TEX_W
  c.height = TEX_H * rows.length
  const ctx = c.getContext('2d')
  rows.forEach((name, i) => ctx.drawImage(t[name], 0, i * TEX_H))
  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  return tex
}

// random values for the clouds; green is red one slice further on (see noise() in SKY_FRAG)
function uploadNoise(gl) {
  const N = 256, rnd = new Uint8Array(N * N), px = new Uint8Array(N * N * 2)
  let seed = 20261
  for (let i = 0; i < rnd.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    rnd[i] = seed >>> 24
  }
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      px[(y * N + x) * 2] = rnd[y * N + x]
      px[(y * N + x) * 2 + 1] = rnd[((y + 239) % N) * N + ((x + 37) % N)]
    }
  }
  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, N, N, 0, gl.RG, gl.UNSIGNED_BYTE, px)
  for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR)
  for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.REPEAT)
  return tex
}

let introPlayed = false // once per page load; a new thread only gets the short version

/**
 * The home page sky. Light mode: clouds drifting over a blue sky. Dark mode: the
 * sun sits behind the question box and the planets go round it, at the angles
 * they really have on the date shown. Changing mode flies from one to the other.
 *
 *  - ref:        { travel(dark, onSwitch) } starts the flight and calls onSwitch at
 *                the moment the page should change colours. Returns false if it
 *                can't fly (no WebGL, reduced motion, not on the home screen).
 *  - anchorRef:  the composer. The sun stays centred on it, so when the composer
 *                docks for a thread the sun sets with it.
 *  - surfaceRef: the element that listens for drags (through time).
 *  - active:     true on the home screen, false once a thread is open.
 *  - phase:      time of day of the light-mode sky, from utils/daylight.js.
 *  - eclipsed:   the moon covers the sun; by day, the light goes flat (incognito).
 *  - shownDateRef: kept at the date shown, in ms.
 *  - signal:     changes with every keystroke; by day the clouds drift faster while you type.
 *                The sun stays calm: a light reacting to each key is hard on the eyes.
 */
export default function Orrery({ ref, dark, active, phase = 1, eclipsed = false, anchorRef, surfaceRef, shownDateRef, signal, onAsk }) {
  const canvasRef = useRef(null)
  const labelRefs = useRef([])
  const sliderRef = useRef(null)
  const dateRef = useRef(null)
  const captionRef = useRef(null)
  const overlayRef = useRef(null)
  const apiRef = useRef(null)
  const propsRef = useRef(null)
  propsRef.current = { dark, active, phase, eclipsed }
  const [failed, setFailed] = useState(false)
  const [today, setToday] = useState(true)

  useEffect(() => {
    const canvas = canvasRef.current
    const gl = canvas?.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
    if (!gl) { setFailed(true); return }

    let skyPass, lightPass, mainPass, tex, noiseTex
    try {
      skyPass = buildProgram(gl, SKY_FRAG)
      lightPass = buildProgram(gl, LIGHT_FRAG)
      mainPass = buildProgram(gl, FRAG)
      tex = uploadSurfaces(gl)
      gl.activeTexture(gl.TEXTURE2)
      noiseTex = uploadNoise(gl)
    } catch (e) {
      console.error('Orrery shader failed:', e)
      setFailed(true)
      return
    }
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

    // the light is drawn small (one texel per dither cell), then scaled up crisply
    const target = (unit) => {
      const t = { unit, tex: gl.createTexture(), fbo: gl.createFramebuffer(), w: 1, h: 1 }
      gl.activeTexture(unit)
      gl.bindTexture(gl.TEXTURE_2D, t.tex)
      for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST)
      for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE)
      return t
    }
    const setSize = (t, w, h) => {
      t.w = w
      t.h = h
      gl.activeTexture(t.unit)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0)
    }
    const light = target(gl.TEXTURE1)
    const sky = target(gl.TEXTURE3)

    gl.useProgram(skyPass.prog)
    gl.uniform1i(skyPass.u.uNoise, 2)

    gl.useProgram(mainPass.prog)
    gl.uniform1i(mainPass.u.uTex, 0)
    gl.uniform1i(mainPass.u.uLight, 1)
    gl.uniform1i(mainPass.u.uSky, 3)
    gl.uniform3fv(mainPass.u.uTint, PLANETS.flatMap((p) => p.tint))
    gl.uniform1fv(mainPass.u.uAxis, PLANETS.map((p) => (p.axis * Math.PI) / 180))

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const now0 = Date.now()

    // ---- state, all eased in the frame loop
    const st = {
      day: 0, vel: 0, dragging: false, run: null, // run: { from, to, start, ms }
      scene: propsRef.current.active ? 1 : 0,
      space: propsRef.current.dark ? 1 : 0,       // where we are between the sky and space
      goal: propsRef.current.dark ? 1 : 0,
      onSwitch: null, flow: 0,
      phase: propsRef.current.phase,
      drift: 0, gust: 0, skyAt: 0,                // clouds
      ignite: reduce || introPlayed || !propsRef.current.dark ? 1 : 0,
      eclipse: propsRef.current.eclipsed ? 1 : 0,
      energy: 0, // rises while you type; moves the clouds
      px: 0, py: 0, tx: 0, ty: 0,                 // pointer, -1..1
      hover: PLANETS.map(() => 0), hovered: -1,
      time: 40, azimuth: 0, shownDay: null, shownToday: true,
      quality: Math.min(window.devicePixelRatio || 1, 2),
    }
    const geo = { W: 0, H: 0, left: 0, cell: 2, skyCell: 3, Rmin: 0, Rmax: 1, sunR: 1, tilt: 0.4, unit: 1 }
    const anchor = { x: 0, y: 0, w: 0, h: 0 }

    const readAnchor = () => {
      const a = anchorRef.current?.getBoundingClientRect()
      const c = canvas.getBoundingClientRect()
      if (!a || !a.width) return
      anchor.x = a.left - c.left + a.width / 2
      anchor.y = a.top - c.top + a.height / 2
      anchor.w = a.width
      anchor.h = a.height
    }

    // orbital plane -> screen offset from the sun, plus perspective scale
    const project = (X, Z, sinE, cosE) => {
      const k = (geo.Rmax * 3.1) / (geo.Rmax * 3.1 - Z * cosE)
      return [X * k, Z * sinE * k, k]
    }

    const resize = () => {
      geo.W = canvas.clientWidth
      geo.H = canvas.clientHeight
      const w = Math.max(1, Math.round(geo.W * st.quality)), h = Math.max(1, Math.round(geo.H * st.quality))
      if (canvas.width === w && canvas.height === h && light.w > 1) return
      canvas.width = w
      canvas.height = h
      // whole device pixels per cell, or the dither pattern beats against the screen
      geo.cell = Math.max(1, Math.round(CELL_PX * st.quality))
      geo.skyCell = Math.max(1, Math.round(SKY_CELL_PX * st.quality))
      setSize(light, Math.ceil(w / geo.cell), Math.ceil(h / geo.cell))
      setSize(sky, Math.ceil(w / geo.skyCell), Math.ceil(h / geo.skyCell))
      st.skyAt = 0 // the new texture is empty
    }

    const layout = (reframe = false) => {
      const before = `${geo.W}x${geo.H}`
      resize()
      readAnchor()
      if (!propsRef.current.active) return
      const { W, H } = geo
      // where the composer rests on the home screen: it may still be on its way there
      const c = canvas.getBoundingClientRect()
      const m = surfaceRef.current?.getBoundingClientRect()
      const restY = m ? m.top - c.top + m.height / 2 : anchor.y
      geo.left = m ? m.left - c.left : 0 // right edge of the sidebar
      const half = Math.min(anchor.x - geo.left, W - anchor.x)
      const portrait = W < 640 || half < H * 0.45
      geo.Rmax = portrait ? Math.max(half * 1.35, H * 0.4) : half * 0.95
      geo.Rmin = portrait ? geo.Rmax * 0.48 : Math.min(anchor.w / 2 + 34, geo.Rmax * 0.46)
      // the lowest camera that still keeps the near side of the widest orbit on screen
      const room = H - restY - 62
      let e = 0.88
      while (e > 0.2 && project(0, geo.Rmax, e, Math.sqrt(1 - e * e))[1] > room) e -= 0.01
      geo.tilt = e
      geo.unit = clamp(geo.Rmax / 880, 0.6, 1.2)
      geo.sunR = portrait ? Math.min(H * 0.17, anchor.w * 0.4) : Math.min(H * 0.195, anchor.w * 0.27, geo.Rmin * 0.8)
      // not when the box merely grows by a line: the sky would jump while you type
      if (reframe || before !== `${W}x${H}`) chooseAzimuth(restY)
    }

    // The direction we look from is ours to pick: take the one that leaves the
    // most of today's planets clear of the composer, the sun and each other.
    const chooseAzimuth = (restY) => {
      const e = geo.tilt, c = Math.sqrt(1 - e * e)
      let best = -Infinity
      for (let k = 0; k < 48; k++) {
        const az = (k / 48) * Math.PI * 2
        const pts = PLANETS.map((p, i) => {
          const a = longitude(i, now0) + az
          const r = geo.Rmin + (geo.Rmax - geo.Rmin) * p.at
          return project(Math.cos(a) * r, -Math.sin(a) * r, e, c)
        })
        let score = 0
        pts.forEach(([x, y], i) => {
          const s = PLANETS[i].size * geo.unit + 12
          const hidden = (Math.abs(x) < anchor.w / 2 + s && Math.abs(y) < anchor.h / 2 + s) || (y < 0 && Math.hypot(x, y) < geo.sunR + s)
          const off = Math.abs(x) > geo.W / 2 - 30 || restY + y < 60
          if (!hidden && !off) score += 10 + (y > 0 ? PLANETS[i].size * 0.16 : 0) // big planets look best up close
          for (let j = 0; j < i; j++) if (Math.hypot(x - pts[j][0], y - pts[j][1]) < 90) score -= 4
        })
        if (score > best) { best = score; st.azimuth = az }
      }
    }

    const orbits = new Float32Array(8), bodies = new Float32Array(32), planes = new Float32Array(16), spins = new Float32Array(8)

    const draw = () => {
      readAnchor()
      const scale = canvas.width / geo.W
      const at = st.space
      const pass = (p, t) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null)
        gl.viewport(0, 0, t ? t.w : canvas.width, t ? t.h : canvas.height)
        gl.useProgram(p.prog)
      }

      // the clouds are the costly part: 30 drawings a second are enough, even in
      // flight, where the pull toward the edges still moves on every frame
      const now = performance.now()
      if (at < 0.6 && (reduce || now - st.skyAt > 30)) {
        st.skyAt = now
        pass(skyPass, sky)
        gl.uniform2f(skyPass.u.uGrid, sky.w, sky.h)
        gl.uniform1f(skyPass.u.uTime, st.time)
        gl.uniform1f(skyPass.u.uDrift, st.drift)
        gl.uniform1f(skyPass.u.uFly, 9 * Math.min(1, at / 0.5) ** 2.6)
        const l = skyLook(st.phase, st.eclipse)
        gl.uniform3fv(skyPass.u.uSky, l.sky.flat())
        gl.uniform3fv(skyPass.u.uHigh, l.high.flat())
        gl.uniform3fv(skyPass.u.uLow, l.low.flat())
        gl.uniform3fv(skyPass.u.uSunDir, l.sun)
        gl.uniform2fv(skyPass.u.uSpan, l.span)
        gl.uniform1f(skyPass.u.uDeck, l.deck)
        gl.uniform1f(skyPass.u.uLoose, l.loose)
        gl.uniform1f(skyPass.u.uGlow, l.glow)
        gl.uniform1f(skyPass.u.uNight, l.night)
        gl.uniform2fv(skyPass.u.uMoon, geo.W < 640 ? [0.76, 0.21] : [0.7, 0.24])
        gl.uniform2f(skyPass.u.uLook, st.px, st.py)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
      canvas.style.opacity = st.scene.toFixed(3)
      if (overlayRef.current) overlayRef.current.dataset.travel = at < 0.9 ? 'yes' : 'no'
      if (at <= 0) {
        pass(mainPass)
        gl.uniform2f(mainPass.u.uRes, geo.W, geo.H)
        gl.uniform1f(mainPass.u.uScale, scale)
        gl.uniform1f(mainPass.u.uSkyCell, geo.skyCell)
        gl.uniform1f(mainPass.u.uSpace, 0)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        return
      }

      // coming out of the jump, the whole system grows from a point and brakes
      const zoom = at >= 1 ? 1 : 0.015 + 0.985 * easeOut(clamp((at - 0.46) / 0.54, 0, 1))
      const streak = ramp01(at, 0.12, 0.38) * (1 - ramp01(at, 0.6, 0.98))
      if (captionRef.current) captionRef.current.style.left = `${anchor.x.toFixed(1)}px`
      const leave = 1 - st.scene
      const sinE = clamp(geo.tilt + st.py * 0.025, 0.12, 0.95)
      const cosE = Math.sqrt(1 - sinE * sinE)
      const az = st.azimuth + st.px * 0.045
      const grow = 1 + leave * 0.9 // the planets drift outward as the sun sets
      const ms = now0 + st.day * DAY_MS
      if (shownDateRef) shownDateRef.current = ms

      const tags = []
      PLANETS.forEach((p, i) => {
        const a = longitude(i, ms) + az
        const r = (geo.Rmin + (geo.Rmax - geo.Rmin) * p.at) * grow
        const X = Math.cos(a) * r, Z = -Math.sin(a) * r
        const [x, y, k] = project(X, Z, sinE, cosE).map((v, j) => (j < 2 ? v * zoom : v))
        const size = p.size * geo.unit * k * k * (1 + 0.28 * st.hover[i]) * zoom
        orbits[i] = r * zoom
        bodies.set([anchor.x + x, anchor.y + y, size, a], i * 4)
        planes.set([X * zoom, Z * zoom], i * 2)
        spins[i] = (st.time * p.spin) % 1

        const el = labelRefs.current[i]
        if (el) {
          const pad = size + 4
          const hidden =
            (Math.abs(x) < anchor.w / 2 + pad && Math.abs(y) < anchor.h / 2 + pad) ||
            (Z < 0 && Math.hypot(x, y) < geo.sunR + pad) ||
            Math.abs(anchor.x + x - geo.W / 2) > geo.W / 2 - 8 || anchor.y + y < 8
          el.style.transform = `translate(${(anchor.x + x).toFixed(1)}px, ${(anchor.y + y).toFixed(1)}px)`
          el.style.setProperty('--r', `${(size * (p.name === 'Saturn' ? 1.7 : 1)).toFixed(1)}px`)
          // labels point away from the sun, unless that would run off the screen
          const room = x < 0 ? anchor.x + x - geo.left : geo.W - anchor.x - x
          const need = size * 1.7 + (i === st.hovered ? 290 : 70)
          const side = (x < 0) === (room > need) ? 'left' : 'right'
          if (!hidden) {
            const w = p.name.length * 7 + 8, gap = size * (p.name === 'Saturn' ? 1.7 : 1) + 7
            tags.push({ el, i, size: p.size, x0: anchor.x + x + (side === 'left' ? -gap - w : gap), w, y: anchor.y + y })
          }
          if (el.dataset.side !== side) el.dataset.side = side
          const vis = hidden ? 'hidden' : 'visible'
          if (el.style.visibility !== vis) el.style.visibility = vis
        }
      })

      // names that would overlap: the bigger planet keeps its name
      tags.sort((a, b) => b.size - a.size)
      tags.forEach((t, n) => {
        const clash = tags.slice(0, n).some((o) => !o.off && Math.abs(o.y - t.y) < 15 && t.x0 < o.x0 + o.w && o.x0 < t.x0 + t.w)
        t.off = clash
        const v = clash ? 'off' : 'on'
        if (t.el.dataset.name !== v) t.el.dataset.name = v
      })

      const shared = (u) => {
        gl.uniform2f(u.uRes, geo.W, geo.H)
        gl.uniform2f(u.uSun, anchor.x, anchor.y)
        gl.uniform1f(u.uSunR, geo.sunR * zoom * (1 - 0.35 * leave))
        gl.uniform2f(u.uTilt, sinE, cosE)
        gl.uniform1f(u.uDist, geo.Rmax * 3.1 * zoom)
        gl.uniform1f(u.uTime, st.time)
        gl.uniform1f(u.uIgnite, st.ignite)
        gl.uniform1fv(u.uOrbit, orbits)
        gl.uniform4fv(u.uBody, bodies)
        gl.uniform2fv(u.uPlane, planes)
      }

      pass(lightPass, light)
      shared(lightPass.u)
      gl.uniform1f(lightPass.u.uCellPx, geo.cell / scale)
      gl.uniform1f(lightPass.u.uRmax, geo.Rmax * zoom)
      gl.uniform1f(lightPass.u.uStreak, streak)
      gl.uniform1f(lightPass.u.uFlow, st.flow)
      gl.uniform1f(lightPass.u.uEclipse, st.eclipse)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      pass(mainPass)
      shared(mainPass.u)
      gl.uniform1f(mainPass.u.uScale, scale)
      gl.uniform1f(mainPass.u.uCell, geo.cell)
      gl.uniform1f(mainPass.u.uSkyCell, geo.skyCell)
      gl.uniform1f(mainPass.u.uSpace, at)
      gl.uniform1f(mainPass.u.uHole, at >= 0.6 ? 1e5 : 2.2 * Math.hypot(geo.W, geo.H) * clamp((at - 0.2) / 0.4, 0, 1) ** 2.2)
      gl.uniform1f(mainPass.u.uSmear, 16 * Math.min(1, at / 0.5) ** 2.4)
      gl.uniform1fv(mainPass.u.uSpin, spins)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      // date readout (written directly: it can change every frame)
      const dayNow = Math.round(st.day)
      if (dayNow !== st.shownDay) {
        st.shownDay = dayNow
        const text = dateFmt.format(now0 + dayNow * DAY_MS)
        if (dateRef.current) dateRef.current.textContent = text
        sliderRef.current?.setAttribute('aria-valuenow', String(dayNow))
        sliderRef.current?.setAttribute('aria-valuetext', text)
      }
      const isToday = dayNow === 0 || !!st.run?.intro
      if (isToday !== st.shownToday) { st.shownToday = isToday; setToday(isToday) }
    }

    const runTo = (to, ms, from = st.day, intro = false) => {
      st.vel = 0
      if (reduce) { st.day = to; st.run = null; draw(); return }
      st.day = from
      st.run = { from, to, start: performance.now(), ms, intro }
    }

    // the page changes colour at its point along the way (or right now, if the flight is cut short)
    const switchPage = () => { const fn = st.onSwitch; st.onSwitch = null; fn?.() }
    const fly = (dt) => {
      if (st.space === st.goal) return
      const out = st.goal === 1
      st.space = clamp(st.space + (out ? dt / JUMP_OUT_MS : -dt / JUMP_HOME_MS) * 1000, 0, 1)
      st.flow += (out ? 1 : -1) * dt * 2.4
      if (out ? st.space >= PAGE_TURNS_DARK : st.space <= PAGE_TURNS_LIGHT) switchPage()
    }

    // ---- frame loop
    let raf = 0, last = 0, slow = 0, frames = 0
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      const raw = now - last
      last = now
      st.time += dt
      const k = (rate) => 1 - Math.exp(-dt * rate)

      fly(dt)
      st.drift += dt * (0.05 + 0.5 * st.energy) + st.gust * dt
      if (!st.dragging) st.gust *= Math.exp(-dt * 2.2)
      st.ignite = Math.min(1, st.ignite + Math.min(raw, 250) / 1300)
      st.energy *= Math.exp(-dt * 0.9)
      st.eclipse += ((propsRef.current.eclipsed ? 1 : 0) - st.eclipse) * k(2.6)
      if (st.phase > 4.5 && propsRef.current.phase < 0.5) st.phase -= 5 // the two ends of the night are the same sky
      st.phase += (propsRef.current.phase - st.phase) * k(5)
      st.px += (st.tx - st.px) * k(4)
      st.py += (st.ty - st.py) * k(4)
      st.hover = st.hover.map((h, i) => h + ((i === st.hovered ? 1 : 0) - h) * k(12))

      if (st.run) {
        const x = clamp((now - st.run.start) / st.run.ms, 0, 1)
        st.day = st.run.from + (st.run.to - st.run.from) * easeOut(x)
        if (x >= 1) st.run = null
      } else if (!st.dragging && Math.abs(st.vel) > 0.5) {
        st.day = clamp(st.day + st.vel * dt, MIN_DAY, MAX_DAY)
        st.vel *= Math.exp(-dt * 3)
      }

      const target = propsRef.current.active ? 1 : 0
      st.scene += (target - st.scene) * k(target ? 5 : 4.2)
      if (Math.abs(target - st.scene) < 0.004) st.scene = target
      draw()

      // too slow for this GPU: render fewer pixels
      if (raw < 200 && st.quality > 0.75 && st.space === st.goal) {
        frames++
        slow += raw
        if (frames === 45) {
          if (slow / frames > 26) { st.quality = Math.max(0.75, st.quality * 0.75); resize() }
          frames = 0
          slow = 0
        }
      }
      // the sun has set: nothing to draw until the next new thread
      if (st.scene === 0 && !propsRef.current.active) { raf = 0; st.space = st.goal; return }
      raf = requestAnimationFrame(loop)
    }
    const start = () => {
      if (raf || document.hidden || reduce) return
      last = performance.now()
      frames = slow = 0
      raf = requestAnimationFrame(loop)
    }
    const stop = () => { cancelAnimationFrame(raf); raf = 0 }

    // ---- input
    const surface = surfaceRef.current
    let drag = null
    const onDown = (e) => {
      if (!propsRef.current.active || e.button !== 0 || e.target.closest('button, a, form, [role="slider"], [role="listbox"]')) return
      drag = { x: e.clientX, t: performance.now(), id: e.pointerId, moving: false }
    }
    const onMove = (e) => {
      st.tx = (e.clientX / window.innerWidth) * 2 - 1
      st.ty = (e.clientY / window.innerHeight) * 2 - 1
      if (!drag) return
      const now = performance.now()
      if (!drag.moving) {
        if (Math.abs(e.clientX - drag.x) < 5) return // a click with a shaky hand isn't a drag
        drag = { ...drag, x: e.clientX, t: now, moving: true }
        st.dragging = true
        st.run = null
        st.vel = 0
        surface.setPointerCapture(drag.id)
        surface.style.cursor = 'grabbing'
        return
      }
      const dt = Math.max(0.008, (now - drag.t) / 1000)
      if (!propsRef.current.dark) { // by day, a drag pushes the clouds
        const push = -(e.clientX - drag.x) * 0.004
        st.drift += push
        st.gust += (clamp(push / dt, -4, 4) - st.gust) * 0.35
        drag = { ...drag, x: e.clientX, t: now }
        if (reduce) draw()
        return
      }
      const days = (e.clientX - drag.x) * DAYS_PER_PX
      st.vel += (clamp(days / dt, -900, 900) - st.vel) * 0.35
      st.day = clamp(st.day + days, MIN_DAY, MAX_DAY)
      drag = { ...drag, x: e.clientX, t: now }
      if (reduce) draw()
    }
    const onUp = () => {
      if (!drag) return
      if (performance.now() - drag.t > 90 || reduce) st.vel = st.gust = 0 // held still before letting go
      drag = null
      st.dragging = false
      surface.style.cursor = ''
    }
    surface?.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)

    const onVis = () => (document.hidden ? stop() : start())
    document.addEventListener('visibilitychange', onVis)
    const onLost = (e) => { e.preventDefault(); stop(); switchPage(); apiRef.current = null; setFailed(true) }
    canvas.addEventListener('webglcontextlost', onLost)

    layout()
    const ro = new ResizeObserver(() => { layout(); draw() })
    ro.observe(canvas)
    if (anchorRef.current) ro.observe(anchorRef.current)
    if (surface) ro.observe(surface) // the sidebar opening narrows it

    apiRef.current = {
      travel: (toDark, onSwitch) => {
        const goal = toDark ? 1 : 0
        if (!raf || !propsRef.current.active) { st.space = st.goal = goal; return false }
        st.onSwitch = onSwitch || null
        if (goal !== st.goal && goal === 1 && st.space < 0.4) {
          const day = st.run ? st.run.to : st.day
          runTo(day, JUMP_OUT_MS + 900, day - 260, true) // the planets are still falling into place on arrival
        }
        st.goal = goal
        return true
      },
      pulse: () => {
        if (!reduce) st.energy = Math.min(1, st.energy + 0.15)
      },
      hover: (i) => { st.hovered = i; if (reduce) { st.hover = st.hover.map((_, j) => (j === i ? 1 : 0)); draw() } },
      step: (days) => runTo(clamp((st.run ? st.run.to : st.day) + days, MIN_DAY, MAX_DAY), 260),
      today: () => runTo(0, SETTLE_MS),
      activate: () => {
        layout(true)
        st.scene = reduce ? 1 : st.scene
        if (st.scene < 0.5) runTo(0, SETTLE_MS * 1.4, -90, true)
        reduce ? draw() : start()
      },
      deactivate: () => {
        st.hovered = -1
        switchPage()
        if (reduce) { st.scene = 0; draw() }
      },
      redraw: () => {
        if (raf) return
        st.eclipse = propsRef.current.eclipsed ? 1 : 0
        st.phase = propsRef.current.phase
        st.space = st.goal = propsRef.current.dark ? 1 : 0
        draw()
      },
    }

    if (!propsRef.current.active) canvas.style.opacity = '0'
    else {
      if (!introPlayed && !reduce && propsRef.current.dark) runTo(0, INTRO_MS, -INTRO_DAYS, true)
      introPlayed = true
      draw()
      start()
    }

    return () => {
      stop()
      switchPage()
      apiRef.current = null
      ro.disconnect()
      surface?.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      document.removeEventListener('visibilitychange', onVis)
      canvas.removeEventListener('webglcontextlost', onLost)
      gl.deleteBuffer(buf)
      gl.deleteTexture(tex)
      gl.deleteTexture(noiseTex)
      for (const t of [light, sky]) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo) }
      gl.deleteProgram(skyPass.prog)
      gl.deleteProgram(lightPass.prog)
      gl.deleteProgram(mainPass.prog)
    }
    // refs and the API object carry everything that changes later
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const firstRun = useRef(true)
  useEffect(() => {
    if (firstRun.current) { firstRun.current = false; return }
    active ? apiRef.current?.activate() : apiRef.current?.deactivate()
  }, [active])

  const lastSignal = useRef(signal)
  useEffect(() => {
    if (signal !== lastSignal.current && signal) apiRef.current?.pulse()
    lastSignal.current = signal
  }, [signal])

  // also covers changes that didn't come from a button here: the OS, another tab
  useEffect(() => { apiRef.current?.travel(dark) }, [dark])
  useEffect(() => { apiRef.current?.redraw() }, [dark, eclipsed, phase])

  useImperativeHandle(ref, () => ({ travel: (...args) => apiRef.current?.travel(...args) ?? false }), [])

  const onSliderKey = (e) => {
    const days = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -30, PageUp: 30 }[e.key]
    if (days) { e.preventDefault(); apiRef.current?.step(days) }
    if (e.key === 'Home') { e.preventDefault(); apiRef.current?.today() }
  }

  if (failed) return <div aria-hidden="true" className={`orrery-fallback ${active ? '' : 'opacity-0'}`} />

  return (
    <>
      <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 block h-full w-full" />
      <div ref={overlayRef} inert={!active || !dark} className={`orrery-overlay ${active && dark ? 'opacity-100' : 'opacity-0'}`}>
        {PLANETS.map((p, i) => (
          <button
            key={p.name}
            ref={(el) => { labelRefs.current[i] = el }}
            type="button"
            className="orrery-planet"
            aria-label={`${p.name}. Ask: ${p.ask}`}
            onClick={() => onAsk(p.ask)}
            onPointerEnter={() => apiRef.current?.hover(i)}
            onPointerLeave={() => apiRef.current?.hover(-1)}
            onFocus={() => apiRef.current?.hover(i)}
            onBlur={() => apiRef.current?.hover(-1)}
          >
            <span className="orrery-label">
              <span className="orrery-name">{p.name}</span>
              <span className="orrery-ask">{p.ask}</span>
            </span>
          </button>
        ))}
        <div ref={captionRef} className="orrery-date">
          <span
            ref={sliderRef}
            role="slider"
            tabIndex={0}
            aria-label="Date the planets are shown on, in days from today"
            aria-valuemin={MIN_DAY}
            aria-valuemax={MAX_DAY}
            aria-valuenow={0}
            onKeyDown={onSliderKey}
          >
            The planets on <span ref={dateRef} className="tabular-nums" />
          </span>
          {today
            ? <span className="orrery-hint">Drag the sky to change the date</span>
            : <button type="button" onClick={() => apiRef.current?.today()}>Back to today</button>}
        </div>
      </div>
    </>
  )
}
