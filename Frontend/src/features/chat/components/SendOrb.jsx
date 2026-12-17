import React, { useEffect, useRef, useState } from 'react'
import { ArrowUp, Square } from 'lucide-react'
import { CRATER_SIZES, GLASS_FRAG, MOON_CRATERS_FRAG, MOON_FRAG, MOON_MAP_FRAG, MOON_MARIA_FRAG, ORB_VERT } from './orbShader'
import { orbColors, southern } from '../utils/daylight'
import { moonElongation } from '../utils/ephemeris'

const BOX = 92        // canvas, CSS px: the orb with room for its glow
const ORB = 44        // the orb itself
const HALF = BOX / ORB // half the canvas in orb radii
const TAU = Math.PI * 2
const MOON_MAX = 4.5  // radians a second, so a fast trip through time never flickers
const MOON_WAIT = 2.6 // the same while an answer is on its way

// Compiling is started for all programs at once and only asked about when it is done:
// asking earlier freezes the page until the graphics driver has finished.
function startProgram(gl, frag) {
  const prog = gl.createProgram()
  for (const [type, src] of [[gl.VERTEX_SHADER, ORB_VERT], [gl.FRAGMENT_SHADER, frag]]) {
    const s = gl.createShader(type)
    gl.shaderSource(s, src)
    gl.compileShader(s)
    gl.attachShader(prog, s)
  }
  gl.bindAttribLocation(prog, 0, 'aPos')
  gl.linkProgram(prog)
  return prog
}

function finishProgram(gl, prog) {
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const logs = gl.getAttachedShaders(prog).map((s) => gl.getShaderInfoLog(s))
    throw new Error([gl.getProgramInfoLog(prog), ...logs].filter(Boolean).join('\n') || 'shader error')
  }
  const u = {}
  for (let i = 0; i < gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(prog, i)
    u[name] = gl.getUniformLocation(prog, name)
  }
  return { prog, u }
}

// the moon's surface, drawn once
function makeMoonMap(gl, maria, craters, map) {
  const size = 1024
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('no float textures')
  const fb = gl.createFramebuffer()
  const target = (unit, format, type) => {
    const tex = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, format, size, size, 0, gl.RGBA, type, null)
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR)
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    return tex
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
  gl.viewport(0, 0, size, size)
  gl.disable(gl.BLEND)

  const ground = target(1, gl.RGBA16F, gl.HALF_FLOAT)
  gl.useProgram(maria.prog)
  gl.drawArrays(gl.TRIANGLES, 0, 3)

  const heights = target(2, gl.RGBA16F, gl.HALF_FLOAT)
  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE)
  gl.useProgram(craters.prog)
  gl.uniform1i(craters.u.uGround, 1)
  for (const each of CRATER_SIZES) {
    gl.uniform3fv(craters.u.uSize, each)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  gl.disable(gl.BLEND)

  target(0, gl.RGBA8, gl.UNSIGNED_BYTE) // stays bound: it is the moon's uMap
  gl.useProgram(map.prog)
  gl.uniform1i(map.u.uGround, 1)
  gl.uniform1i(map.u.uCraters, 2)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic')
  if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8)

  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.deleteFramebuffer(fb)
  for (const tex of [ground, heights]) gl.deleteTexture(tex)
  for (const { prog } of [maria, craters, map]) gl.deleteProgram(prog)
}

/**
 * The send button. Light mode: a glass orb in the colours of the sky that is out.
 * Dark mode: the moon, in its phase on the date shown.
 *
 *  - ready:   there is something to send. The arrow appears and the orb lights up.
 *  - waiting: an answer is on its way and the button stops it. The lights in the glass
 *             rush past; the moon runs through its phases.
 *  - phase, gloom: the sky, as in utils/daylight.js.
 *  - dateRef: { current: ms } while the home screen shows another date; null for now.
 * Other props go to the <button>.
 */
export default function SendOrb({ dark, phase, gloom = 0, ready, waiting, dateRef, ...props }) {
  const canvasRef = useRef(null)
  const [plain, setPlain] = useState(false) // no WebGL: a CSS ball instead
  const [pending, setPending] = useState(true) // the same ball, until the orb can be drawn
  const wakeRef = useRef(null)
  const propsRef = useRef(null)
  propsRef.current = { dark, phase, gloom, ready, waiting, dateRef }

  useEffect(() => {
    const canvas = canvasRef.current
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
    let gl, glass, moon, timer, raf = 0, last = 0, colors, colorsFor, gone = false

    const setup = () => {
      gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false })
      if (!gl) throw new Error('no WebGL')
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
      gl.enableVertexAttribArray(0)
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
      glass = moon = null
      const day = startProgram(gl, GLASS_FRAG)
      const night = [MOON_FRAG, MOON_MARIA_FRAG, MOON_CRATERS_FRAG, MOON_MAP_FRAG].map((frag) => startProgram(gl, frag))
      const parallel = gl.getExtension('KHR_parallel_shader_compile')
      const done = (prog) => !parallel || gl.getProgramParameter(prog, parallel.COMPLETION_STATUS_KHR)
      const check = () => {
        if (gone) return
        try {
          if (!glass && done(day)) glass = finishProgram(gl, day)
          if (!moon && night.every(done)) {
            const [ball, ...surface] = night.map((prog) => finishProgram(gl, prog))
            makeMoonMap(gl, ...surface)
            moon = ball
          }
        } catch (e) {
          console.error('Send orb shader failed:', e)
          setPlain(true)
          return
        }
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.ONE, gl.ONE) // the two only overlap while one fades into the other
        if (glass || moon) wake()
        if (!glass || !moon) timer = setTimeout(check, 50)
      }
      timer = setTimeout(check, 0)
    }

    const elongation = () => moonElongation(propsRef.current.dateRef?.current ?? Date.now())
    const st = { time: 20, flow: 8, speed: 1, night: propsRef.current.dark ? 1 : 0, ready: 0, elong: elongation(), wasWaiting: false }

    const draw = () => {
      // twice the screen's pixels: the browser scales it down, which smooths the fine lights
      const size = Math.round(BOX * Math.min(4, (window.devicePixelRatio || 1) * 2))
      if (canvas.width !== size) canvas.width = canvas.height = size
      gl.viewport(0, 0, size, size)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      const p = propsRef.current
      const begin = ({ prog, u }, show) => {
        gl.useProgram(prog)
        gl.uniform1f(u.uHalf, HALF)
        gl.uniform1f(u.uTime, st.time)
        gl.uniform1f(u.uReady, st.ready)
        gl.uniform1f(u.uShow, show)
        return u
      }
      if (st.night < 1 && glass) {
        const u = begin(glass, 1 - st.night)
        const key = `${p.phase}|${p.gloom}`
        if (key !== colorsFor) { colors = orbColors(p.phase, p.gloom); colorsFor = key }
        gl.uniform1f(u.uFlow, st.flow)
        gl.uniform3fv(u.uDeep, colors.deep)
        gl.uniform3fv(u.uBody, colors.body)
        gl.uniform3fv(u.uHorizon, colors.horizon)
        gl.uniform3fv(u.uLight, colors.light)
        gl.uniform3fv(u.uWarm, colors.warm)
        gl.uniform3fv(u.uGlow, colors.glow)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
      if (st.night > 0 && moon) {
        const u = begin(moon, st.night)
        gl.uniform1f(u.uElong, st.elong)
        gl.uniform1f(u.uFlip, southern() ? -1 : 1)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
    }

    const frame = (now) => {
      raf = 0
      const p = propsRef.current
      const still = calm.matches
      const night = p.dark ? (moon ? 1 : st.night) : (glass ? 0 : st.night) // stay with the one that can be drawn
      // sixty frames a second are plenty, and thirty for the moon, which hardly moves
      const busy = p.waiting || st.ready !== (p.ready || p.waiting ? 1 : 0) || st.night !== night
      if (!still && now - last < (p.dark && !busy && !st.moving ? 30 : 14)) { raf = requestAnimationFrame(frame); return }
      const dt = still ? 10 : Math.min(0.05, (now - last) / 1000)
      last = now
      const toward = (v, to, rate) => { const d = to - v; return Math.abs(d) <= rate * dt ? to : v + Math.sign(d) * rate * dt }

      st.night = toward(st.night, night, 2.2)
      st.ready = toward(st.ready, p.ready || p.waiting ? 1 : 0, 5)
      if (!still) {
        st.speed += ((p.waiting ? 5 : p.ready ? 1.5 : 1) - st.speed) * Math.min(1, dt * 4)
        st.time += dt
        st.flow += dt * st.speed * 0.8
      }

      const target = elongation()
      if (p.waiting && !still) {
        st.elong += MOON_WAIT * dt
        st.wasWaiting = true
      } else {
        // afterwards on to the right phase, not back
        if (st.wasWaiting) { st.elong -= Math.ceil((st.elong - target) / TAU) * TAU; st.wasWaiting = false }
        const left = (target - st.elong) % TAU // whole months are not worth showing
        const step = still ? left : left * (1 - Math.exp(-dt * 7))
        st.elong = target - left + Math.max(-MOON_MAX * dt, Math.min(MOON_MAX * dt, step))
        st.moving = Math.abs(left) > 0.002
      }
      draw()
      if (st.night > 0.5 ? moon : glass) setPending(false)
      if (!still) raf = requestAnimationFrame(frame)
    }
    const wake = () => { if (!raf && !gone && (glass || moon)) raf = requestAnimationFrame(frame) }

    const onLost = (e) => { e.preventDefault(); gone = true; clearTimeout(timer); cancelAnimationFrame(raf); raf = 0 }
    const onRestored = () => { gone = false; try { setup() } catch { setPlain(true) } }
    try { setup() } catch { setPlain(true); return }
    wakeRef.current = wake
    canvas.addEventListener('webglcontextlost', onLost)
    canvas.addEventListener('webglcontextrestored', onRestored)
    calm.addEventListener('change', wake)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(timer)
      gone = true
      wakeRef.current = null
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      calm.removeEventListener('change', wake)
    }
  }, [])

  // with reduced motion nothing runs by itself: draw once for each change
  useEffect(() => { wakeRef.current?.() }, [dark, phase, gloom, ready, waiting])

  return (
    <button {...props} data-lit={ready || waiting ? '' : undefined} data-plain={plain ? '' : undefined} data-pending={pending && !plain ? '' : undefined} className="send-orb">
      <canvas ref={canvasRef} aria-hidden="true" style={{ width: BOX, height: BOX }} />
      {waiting
        ? <Square size={13} strokeWidth={0} fill="currentColor" />
        : <ArrowUp size={20} strokeWidth={2.6} />}
    </button>
  )
}
