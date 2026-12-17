import React, { useEffect, useRef, useState } from 'react'

/**
 * Black hole, rendered through an 8x8 ordered (Bayer) dither.
 * Plain WebGL 1, no dependencies. One orchestrated moment: the disk ignites
 * on load. Pauses when the tab is hidden; a single still frame for
 * prefers-reduced-motion; CSS fallback when WebGL is unavailable.
 */

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`

const FRAG = `
precision highp float;
uniform vec2  uRes;     // canvas size in device px
uniform vec2  uCenter;  // hole centre in device px
uniform float uScale;   // device px per unit
uniform float uTime;
uniform float uIntro;   // 0 -> 1 ignition
uniform float uCell;    // dither cell size in device px
uniform vec2  uMouse;   // pointer in device px (GL coords)
uniform float uHover;   // 0..1 pointer present on the page
uniform float uBoost;   // 0..1 pointer close to the hole
uniform float uCollapse; // 0..1 sign-in: everything spirals in, the horizon swallows the screen

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; }
  return v;
}

// ordered dither thresholds, built without bit ops (WebGL 1)
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }

// black-body-ish heat ramp: black -> ember -> orange -> gold -> white-hot
vec3 heat(float x) {
  vec3 c1 = vec3(0.38, 0.06, 0.01);   // ember   #610F03
  vec3 c2 = vec3(0.93, 0.33, 0.05);   // orange  #ED540D
  vec3 c3 = vec3(1.00, 0.70, 0.28);   // gold    #FFB347
  vec3 c4 = vec3(1.00, 0.95, 0.84);   // white-hot
  x = clamp(x, 0.0, 1.0) * 4.0;
  if (x < 1.0) return mix(vec3(0.0), c1, x);
  if (x < 2.0) return mix(c1, c2, x - 1.0);
  if (x < 3.0) return mix(c2, c3, x - 2.0);
  return mix(c3, c4, x - 3.0);
}

// ---- space background ------------------------------------------------------
vec3 starColor(float h) {
  if (h < 0.30) return vec3(0.62, 0.74, 1.00);   // blue
  if (h < 0.55) return vec3(0.95, 0.96, 1.00);   // white
  if (h < 0.70) return vec3(1.00, 0.88, 0.58);   // yellow
  if (h < 0.82) return vec3(1.00, 0.62, 0.36);   // orange
  if (h < 0.91) return vec3(1.00, 0.42, 0.40);   // red giant
  return vec3(0.80, 0.58, 1.00);                 // violet
}

// one layer of point stars on a jittered grid (cell size s, in hole units)
vec3 starLayer(vec2 bp, float s, float density, float size, float t) {
  vec2 g = bp / s;
  vec2 id = floor(g);
  float h = hash(id);
  if (h > density) return vec3(0.0);
  vec2 c = vec2(hash(id + 1.3), hash(id + 7.7)) * 0.7 + 0.15;
  float d = length(fract(g) - c);
  float tw = 0.65 + 0.35 * sin(t * (1.0 + 3.0 * hash(id + 2.1)) + h * 40.0);
  float glow = exp(-d * d / (size * size));
  return starColor(hash(id + 4.4)) * glow * tw * (0.5 + 0.8 * hash(id + 9.9));
}

// a small lit planet; light comes from the black hole at the origin
vec4 planet(vec2 p0, vec2 c, float rad, vec3 a, vec3 b, float ringed, float t) {
  vec2 lp = (p0 - c) / rad;
  float d = length(lp);
  vec3 col = vec3(0.0);
  float cov = 0.0;
  // ring behind the planet
  vec2 rq = vec2(lp.x, lp.y / 0.28);
  float rr = length(rq);
  float ring = ringed * smoothstep(1.35, 1.45, rr) * (1.0 - smoothstep(1.85, 2.0, rr));
  if (ring > 0.0 && !(lp.y < 0.0 && d < 1.0)) { col = vec3(0.85, 0.78, 0.62) * 0.55 * ring; cov = ring; }
  if (d < 1.0) {
    vec3 n = vec3(lp, sqrt(1.0 - d * d));
    vec3 l = normalize(vec3(-c, 0.7));
    float diff = max(dot(n, l), 0.0);
    float bands = noise(vec2(lp.y * 7.0, lp.x * 1.5 + t * 0.03));
    col = mix(a, b, bands) * (0.06 + 1.1 * diff) + vec3(0.25, 0.3, 0.45) * pow(1.0 - n.z, 3.0) * 0.4;
    cov = 1.0;
    // ring in front of the planet
    if (ring > 0.0 && lp.y < 0.0) col = mix(col, vec3(0.85, 0.78, 0.62) * 0.7, ring * 0.8);
  }
  return vec4(col, cov);
}

// swirling gas at polar position (rd, angle as a unit vector) — seam-free
float gas(float rd, vec2 dir, float t) {
  float w = 0.55 / (rd * rd + 0.08);                 // inner orbits spin faster
  float c = cos(t * w), s = sin(t * w);
  vec2 d = vec2(dir.x * c - dir.y * s, dir.x * s + dir.y * c);
  return fbm(d * (1.6 + rd * 2.4) + vec2(rd * 6.0, -rd * 3.0));
}

void main() {
  // sample once per dither cell -> chunky, crisp pixels
  vec2 cell = floor(gl_FragCoord.xy / uCell);
  vec2 fc = (cell + 0.5) * uCell;
  vec2 p = (fc - uCenter) / uScale;

  // sign-in collapse amount (0..1). Only the surrounding space is affected; the
  // hole itself never rotates, it only grows.
  float k = uCollapse;

  // the cursor is a small gravitational lens: dots near it are pulled outward
  vec2 m = (uMouse - uCenter) / uScale;
  vec2 dm = p - m;
  float d2 = dot(dm, dm);
  p += dm * (0.012 / (d2 + 0.012)) * uHover;
  float dmr = (sqrt(d2) - 0.075) / 0.012;
  float cursorRing = exp(-dmr * dmr) * 0.35 * uHover; // faint Einstein ring

  vec2 p0 = p; // screen-aligned hole coordinates (planets live here)

  // tilt the whole system so the disk rises to the right (~20 degrees)
  const float TILT = 0.35;
  p = vec2(cos(TILT) * p.x + sin(TILT) * p.y, -sin(TILT) * p.x + cos(TILT) * p.y);

  float t = uTime;
  float r = length(p);
  // event horizon radius; during the collapse it grows until it fills the screen
  float rh = 0.27 * (1.0 + 9.0 * k * k * k);
  float L = 0.0;

  // accretion disk: thin, steeply inclined, with dark lanes and a dark gap
  // between the photon ring and the disk's inner edge (like real renders)
  vec2 q = vec2(p.x, p.y / 0.22);
  float rd = length(q);
  vec2 dir = q / max(rd, 1e-4);
  float band = smoothstep(0.40, 0.50, rd) * (1.0 - smoothstep(0.62, 1.10, rd));
  float g = gas(rd, dir, t);
  // dark lanes: concentric gaps that drift with the flow
  float lanes = smoothstep(0.30, 0.62, fbm(vec2(rd * 16.0, 0.0) + dir * 1.5 + vec2(0.0, t * 0.05)));
  float doppler = 1.0 + 0.28 * dir.x;                // approaching side only a little brighter
  float disk = band * (0.08 + 0.95 * g * g) * (0.25 + 0.75 * lanes) * doppler * (0.62 / (rd + 0.22));
  // bright parts: hot clumps where the gas is densest, plus a glowing inner edge
  float clumps = smoothstep(0.58, 0.78, g) * lanes;
  float innerEdge = smoothstep(0.40, 0.47, rd) * (1.0 - smoothstep(0.47, 0.62, rd));
  disk += band * (clumps * 0.9 + innerEdge * 0.45) * doppler;
  // far half of the disk is hidden behind the horizon
  if (r < rh * 1.02 && p.y > 0.0) disk = 0.0;

  // lensed image of the far disk, bent all the way around the shadow
  // (brightest over the top, continuous at the sides, fainter underneath)
  vec2 lq = vec2(p.x, p.y * 1.05);
  float lr = length(lq);
  float da = (lr - rh * 1.42) / 0.06;
  float arc = exp(-da * da);
  float around = 0.3 + 0.7 * smoothstep(-0.30, 0.25, p.y);
  float lens = arc * around * (0.18 + 0.75 * gas(lr * 1.4, lq / max(lr, 1e-4), t * 0.8)) * (0.85 + 0.15 * lanes);

  // photon ring: a thin bright edge right at the horizon
  float dr = (r - rh * 1.06) / 0.010;
  float ring = exp(-dr * dr) * 0.9;

  // halo: very tight, so the rest of space stays black
  float halo = exp(-r * 5.0) * 0.08;

  // ---- background sky, gravitationally lensed: light passing close to the
  // hole is bent, so background stars crowd into a ring around it
  float rr2 = max(r * r, 1e-4);
  vec2 bp = p * (1.0 + (rh * rh * 1.1) / rr2);
  if (k > 0.0) {
    // frame dragging: space near the hole is swept around and drawn inward
    float drag = k * k * 2.2 / (r + 0.35);
    bp = vec2(cos(drag) * bp.x - sin(drag) * bp.y, sin(drag) * bp.x + cos(drag) * bp.y);
    bp *= 1.0 + 3.5 * k * k;
    p0 = vec2(cos(drag) * p0.x - sin(drag) * p0.y, sin(drag) * p0.x + cos(drag) * p0.y) * (1.0 + 3.5 * k * k);
  }
  vec3 sky = vec3(0.0);
  sky += starLayer(bp, 0.045, 0.55, 0.06, t) * 0.55;
  sky += starLayer(bp + 3.1, 0.09, 0.45, 0.07, t * 0.8) * 0.9;
  sky += starLayer(bp + 7.3, 0.20, 0.35, 0.06, t * 0.6) * 1.4;
  // planets (screen-aligned, so they sit where you'd expect)
  vec4 pa = planet(p0, vec2(1.08, 0.52), 0.085, vec3(0.20, 0.55, 0.75), vec3(0.65, 0.85, 0.95), 1.0, t);
  vec4 pb = planet(p0, vec2(-0.98, -0.62), 0.06, vec3(0.70, 0.30, 0.15), vec3(0.95, 0.60, 0.35), 0.0, t);
  vec4 pc = planet(p0, vec2(0.62, -0.88), 0.035, vec3(0.55, 0.50, 0.70), vec3(0.80, 0.78, 0.90), 0.0, t);
  sky = mix(sky, pa.rgb, pa.a);
  sky = mix(sky, pb.rgb, pb.a);
  sky = mix(sky, pc.rgb, pc.a);

  // ---- infall loop with gravity. 15 slots: 6 stars, 5 planets, 4 galaxies.
  //  - Kepler-like inspiral: orbital speed grows as r^-1.5, radius decays faster and faster
  //  - spaghettification: stretched toward the hole (radially), squeezed sideways
  //  - lensed: drawn in the same bent coordinates as the background sky
  //  - at the horizon they seem to slow, redden and fade (gravitational redshift)
  //  - each swallow briefly flares the ring at that angle
  vec3 fall = vec3(0.0);
  float flare = 0.0;
  vec2 fp = bp;                                       // lensed coordinates
  for (int i = 0; i < 15; i++) {
    float fi = float(i);
    float kind = fi < 6.0 ? 0.0 : (fi < 11.0 ? 1.0 : 2.0);
    float speed = (kind == 0.0 ? 0.045 : 0.032) + 0.028 * hash(vec2(fi, 1.7));
    float ph = t * speed + hash(vec2(fi, 5.3));
    float f = fract(ph);
    float seed = fi * 13.7 + floor(ph) * 7.31;
    float h = hash(vec2(seed, 6.0));
    float R0 = 1.15 + 0.6 * hash(vec2(seed, 2.0));
    float a0 = hash(vec2(seed, 3.0)) * 6.2832;

    // radius: slow drift at first, then a plunge, then an apparent freeze just
    // outside the horizon (distant observers never see anything cross it)
    float plunge = 1.0 - pow(1.0 - min(f / 0.88, 1.0), 2.2);
    float rad = mix(R0, rh * 1.08, plunge);
    float freeze = smoothstep(0.88, 1.0, f);
    rad = mix(rad, rh * 1.02, freeze);
    // Kepler: angle accumulates like r^-1.5, i.e. ~ (r^-0.5) between radii
    float ang = a0 - 0.55 * (1.0 / sqrt(rad) - 1.0 / sqrt(R0)) * 6.0;

    vec2 pos = vec2(cos(ang), sin(ang) * 0.5) * rad;
    vec2 radial = normalize(pos);                         // points away from the hole
    vec2 tang = vec2(-radial.y, radial.x);
    vec2 dv = fp - pos;
    float ar = dot(dv, radial);
    float at = dot(dv, tang);

    float tide = plunge * plunge;                         // tidal strength grows near the end
    float stretch = 1.0 + 5.0 * tide;                     // along the radial direction
    float squeeze = 1.0 / (1.0 + 1.2 * tide);             // across it
    float shrink = 1.0 - 0.5 * tide;
    // gravitational redshift + time dilation: dim and redden while "freezing"
    float redshift = freeze;
    float fade = smoothstep(0.0, 0.12, f) * (1.0 - 0.92 * redshift) * (1.0 - smoothstep(0.96, 1.0, f));
    if (pos.y > 0.0 && length(pos) < rh * 1.05) fade = 0.0;   // passing behind the hole
    vec3 redden = vec3(1.0, 0.35 + 0.65 * (1.0 - redshift), 0.2 + 0.8 * (1.0 - redshift));

    // swallow flare on the ring, at the object's angle
    vec2 dirP = p / max(r, 1e-4);
    float near = max(dot(dirP, radial), 0.0);
    flare += smoothstep(0.82, 0.95, f) * (1.0 - smoothstep(0.95, 1.0, f)) * pow(near, 24.0) * (kind == 0.0 ? 0.35 : 0.6);

    if (kind == 0.0) {
      float sz = 0.008 * shrink;
      float v = exp(-(ar * ar) / (sz * sz * stretch * stretch) - (at * at) / (sz * sz * squeeze * squeeze));
      fall += starColor(h) * redden * v * fade * 1.2;
    } else if (kind == 1.0) {
      float R = (0.02 + 0.016 * hash(vec2(seed, 8.0))) * shrink;
      vec2 lp = vec2(ar / (R * stretch), at / (R * squeeze));
      float d = length(lp);
      if (d < 1.0) {
        vec3 n = vec3(lp, sqrt(1.0 - d * d));
        vec3 l = normalize(vec3(-1.0, 0.0, 0.6));          // lit from the hole side
        float diff = max(dot(n, l), 0.0);
        vec3 base = h < 0.25 ? vec3(0.25, 0.60, 0.75)
                  : h < 0.50 ? vec3(0.80, 0.40, 0.20)
                  : h < 0.75 ? vec3(0.85, 0.70, 0.40)
                  :            vec3(0.45, 0.75, 0.45);
        float bands = 0.75 + 0.25 * noise(vec2(lp.y * 5.0 + seed, lp.x));
        fall += base * bands * redden * (0.06 + 1.05 * diff) * fade;
      }
    } else {
      float G = 0.05 * shrink;
      vec2 gq = vec2(ar / stretch, at / squeeze) / G;
      float ga = h * 6.2832 + t * 0.15;
      gq = vec2(cos(ga) * gq.x - sin(ga) * gq.y, sin(ga) * gq.x + cos(ga) * gq.y);
      gq.y /= 0.55;
      float rho = length(gq);
      float th = atan(gq.y, gq.x);
      float arms = 0.5 + 0.5 * cos(2.0 * th - 5.0 * log(rho + 0.08));
      float core = exp(-rho * rho * 10.0);
      float disc = arms * exp(-rho * 2.6) * (1.0 - smoothstep(0.7, 1.3, rho));
      vec3 armCol = h < 0.5 ? vec3(0.55, 0.70, 1.00) : vec3(0.95, 0.55, 0.85);
      fall += (vec3(1.0, 0.9, 0.72) * core * 1.1 + armCol * disc * 0.75) * redden * fade;
    }
  }

  vec3 bg = sky + fall;
  if (r < rh) bg = vec3(0.0); // nothing escapes the shadow

  float ignite = smoothstep(0.0, 1.0, uIntro);
  float energy = 1.0 + 0.4 * uBoost;                 // hover near the hole: hotter
  L = ((disk + lens * (1.0 + flare) + ring + flare * arc * 0.8) * energy + halo) * ignite + cursorRing;
  // the shadow stays black, except where the near side of the disk crosses in front of it
  if (r < rh) L = p.y < 0.0 ? disk * ignite * energy : 0.0;
  L *= 1.0 - smoothstep(0.35, 0.8, k);           // swallowed by the growing horizon
  // soft tone map (no flat white blow-out) and a small floor so empty space stays black
  L = 1.0 - exp(-max(L - 0.02, 0.0) * 1.35);
  L = clamp(L, 0.0, 1.0);

  // ordered dither: 5 heat levels for the hole, 4 levels per channel for the sky
  float th = bayer8(cell);
  float lv = floor(L * 4.0 + th) / 4.0;
  vec3 hot = heat(lv);
  vec3 sk = floor(clamp(bg, 0.0, 1.0) * 3.0 + th) / 3.0;
  gl_FragColor = vec4((max(hot, sk)) * (1.0 - smoothstep(0.82, 1.0, k)), 1.0);
}
`

function compile(gl, type, src) {
  const s = gl.createShader(type)
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader error')
  return s
}

// the disk ignites once per visit; switching Sign in <-> Create account doesn't replay it
let ignited = false

export default function BlackHole({ className = '', collapse = false }) {
  const canvasRef = useRef(null)
  const collapseRef = useRef(collapse)
  collapseRef.current = collapse
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    const gl = canvas?.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' })
    if (!gl) { setFailed(true); return }

    let prog
    try {
      prog = gl.createProgram()
      gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT))
      gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG))
      gl.linkProgram(prog)
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link error')
    } catch (e) {
      console.error('BlackHole shader failed:', e)
      setFailed(true)
      return
    }
    gl.useProgram(prog)

    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)
    const aPos = gl.getAttribLocation(prog, 'aPos')
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

    const u = Object.fromEntries(['uRes', 'uCenter', 'uScale', 'uTime', 'uIntro', 'uCell', 'uMouse', 'uHover', 'uBoost', 'uCollapse'].map((n) => [n, gl.getUniformLocation(prog, n)]))
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    // pointer state, eased every frame
    const ptr = { x: -1e4, y: -1e4, inside: false }
    const ease = { hover: 0, boost: 0, ox: 0, oy: 0 }
    const geo = { dpr: 1, cx: 0, cy: 0, h: 0, scale: 1 }

    const layout = () => {
      // Render one canvas pixel per 3-CSS-px dither cell and let CSS upscale it
      // with crisp pixels: same look, ~9x (36x on retina) less GPU work.
      const CELL_CSS_PX = 3
      const dpr = 1 / CELL_CSS_PX // canvas px per CSS px
      const w = canvas.clientWidth, h = canvas.clientHeight
      canvas.width = Math.max(1, Math.ceil(w * dpr))
      canvas.height = Math.max(1, Math.ceil(h * dpr))
      gl.viewport(0, 0, canvas.width, canvas.height)
      const wide = window.innerWidth >= 1024
      // desktop: hole sits right of the form; phone band: centred
      const cx = wide ? w * 0.66 : w * 0.5
      const cy = h * 0.5
      const scale = wide ? Math.min(h * 0.62, w * 0.36) : Math.min(h * 0.95, w * 0.62)
      Object.assign(geo, { dpr, cx, cy, h, scale })
      gl.uniform2f(u.uRes, canvas.width, canvas.height)
      gl.uniform2f(u.uCenter, cx * dpr, (h - cy) * dpr)
      gl.uniform1f(u.uScale, scale * dpr)
      gl.uniform1f(u.uCell, 1) // each canvas pixel is one dither cell
    }

    let collapseStart = 0
    let collapseK = 0
    const draw = (t, intro) => {
      gl.uniform1f(u.uCollapse, collapseK)
      const { dpr, cx, cy, h } = geo
      // the hole leans a little toward the cursor (parallax)
      gl.uniform2f(u.uCenter, (cx + ease.ox) * dpr, (h - cy - ease.oy) * dpr)
      gl.uniform2f(u.uMouse, ptr.x * dpr, (h - ptr.y) * dpr)
      gl.uniform1f(u.uHover, ease.hover)
      gl.uniform1f(u.uBoost, ease.boost)
      gl.uniform1f(u.uTime, t)
      gl.uniform1f(u.uIntro, intro)
      gl.drawArrays(gl.TRIANGLES, 0, 6)
    }

    // track the pointer over the whole page (the form sits on top of the canvas)
    const onMove = (e) => {
      const rect = canvas.getBoundingClientRect()
      ptr.x = e.clientX - rect.left
      ptr.y = e.clientY - rect.top
      ptr.inside = ptr.y >= 0 && ptr.y <= rect.height && ptr.x >= 0 && ptr.x <= rect.width
    }
    const onLeave = () => { ptr.inside = false }
    if (!reduce) {
      window.addEventListener('pointermove', onMove, { passive: true })
      document.documentElement.addEventListener('pointerleave', onLeave)
    }

    layout()
    const ro = new ResizeObserver(() => { layout(); if (reduce) draw(12, 1) })
    ro.observe(canvas)

    let raf = 0
    const start = performance.now()
    let last = start
    let simTime = 12
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      // ease pointer-driven values
      const dx = ptr.x - geo.cx, dy = ptr.y - geo.cy
      const near = ptr.inside ? Math.max(0, 1 - Math.hypot(dx, dy) / (geo.scale * 1.4)) : 0
      const k = 1 - Math.exp(-dt * 6)
      ease.hover += ((ptr.inside ? 1 : 0) - ease.hover) * k
      ease.boost += (near - ease.boost) * k
      ease.ox += ((ptr.inside ? dx * 0.025 : 0) - ease.ox) * k
      ease.oy += ((ptr.inside ? dy * 0.025 : 0) - ease.oy) * k
      // sign-in collapse: ~1.1s, accelerating
      if (collapseRef.current) {
        if (!collapseStart) collapseStart = now
        collapseK = Math.min(1, (now - collapseStart) / 1550) // matches the card's 1.5s infall
      }
      simTime += dt * (1 + 1.8 * ease.boost + 1.5 * collapseK) // spins faster when you get close / while collapsing
      const s = (now - start) / 1000
      const intro = ignited ? 1 : Math.min(1, s / 1.8) // 1.8s ignition
      if (intro >= 1) ignited = true
      draw(simTime, intro)
      raf = requestAnimationFrame(loop)
    }
    const onVisibility = () => {
      cancelAnimationFrame(raf)
      last = performance.now()
      if (!document.hidden && !reduce) raf = requestAnimationFrame(loop)
    }

    if (reduce) draw(12, 1)
    else raf = requestAnimationFrame(loop)
    document.addEventListener('visibilitychange', onVisibility)

    const onLost = (e) => { e.preventDefault(); cancelAnimationFrame(raf); setFailed(true) }
    canvas.addEventListener('webglcontextlost', onLost)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      window.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('webglcontextlost', onLost)
      gl.deleteBuffer(buf)
      gl.deleteProgram(prog)
    }
  }, [])

  if (failed) {
    return (
      <div
        aria-hidden="true"
        className={className}
        style={{ background: 'radial-gradient(circle at 66% 50%, #000 0 9%, rgba(255,179,71,.7) 10%, rgba(237,84,13,.18) 22%, #000 45%)' }}
      />
    )
  }
  return <canvas ref={canvasRef} aria-hidden="true" className={`block ${className}`} style={{ imageRendering: 'pixelated' }} />
}
