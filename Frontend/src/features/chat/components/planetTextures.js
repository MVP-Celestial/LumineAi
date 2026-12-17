// Procedural planet surfaces, rendered once into small offscreen canvases.
// Each texture is a horizontally seamless strip (2:1), sampled on a cylinder so
// it can scroll forever to make the planet spin.

const TW = 160 // texture width (one full turn)
const TH = 80

// ---- tiny 3D value noise ---------------------------------------------------------
const hash = (x, y, z) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return s - Math.floor(s)
}
const smooth = (t) => t * t * (3 - 2 * t)
const lerp = (a, b, t) => a + (b - a) * t
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  const xf = smooth(x - xi), yf = smooth(y - yi), zf = smooth(z - zi)
  const v = (dx, dy, dz) => hash(xi + dx, yi + dy, zi + dz)
  return lerp(
    lerp(lerp(v(0, 0, 0), v(1, 0, 0), xf), lerp(v(0, 1, 0), v(1, 1, 0), xf), yf),
    lerp(lerp(v(0, 0, 1), v(1, 0, 1), xf), lerp(v(0, 1, 1), v(1, 1, 1), xf), yf),
    zf
  )
}
function fbm(x, y, z, oct = 5) {
  let v = 0, a = 0.5
  for (let i = 0; i < oct; i++) { v += a * noise3(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5 }
  return v
}
const mix = (c1, c2, t) => c1.map((c, i) => c + (c2[i] - c) * Math.max(0, Math.min(1, t)))

// Build a texture: shade(u 0..1 around, v 0..1 top->bottom, p = point on a cylinder)
function makeTexture(shade, seed = 0) {
  const c = document.createElement('canvas')
  c.width = TW
  c.height = TH
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(TW, TH)
  for (let y = 0; y < TH; y++) {
    const v = y / (TH - 1)
    for (let x = 0; x < TW; x++) {
      const u = x / TW
      const ang = u * Math.PI * 2
      // cylinder coordinates -> seamless horizontally
      const p = [Math.cos(ang) + seed, Math.sin(ang) + seed * 0.7, v * 2.6]
      const [r, g, b, a = 255] = shade(u, v, p)
      const i = (y * TW + x) * 4
      img.data[i] = r
      img.data[i + 1] = g
      img.data[i + 2] = b
      img.data[i + 3] = a
    }
  }
  ctx.putImageData(img, 0, 0)
  return c
}

const SHADERS = {
  mercury: (u, v, [x, y, z]) => {
    let n = fbm(x * 3, y * 3, z * 3)
    // craters: dark pits with a bright rim
    const cr = noise3(x * 9, y * 9, z * 9)
    if (cr > 0.78) n -= (cr - 0.78) * 2.2
    else if (cr > 0.72) n += (cr - 0.72) * 1.5
    return mix([92, 88, 84], [196, 190, 180], n)
  },
  venus: (u, v, [x, y, z]) => {
    const swirl = fbm(x * 1.6 + fbm(x, y, z) * 2, y * 1.6, z * 4)
    return mix([196, 150, 88], [252, 226, 170], swirl * 1.2 - 0.1)
  },
  earth: (u, v, [x, y, z]) => {
    const lat = Math.abs(v - 0.5) * 2
    const n = fbm(x * 2.2, y * 2.2, z * 2.2)
    if (lat > 0.86 - n * 0.08) return [236, 244, 250] // ice caps
    if (n > 0.52) {
      const dry = fbm(x * 5, y * 5, z * 5)
      return lat < 0.3 && dry > 0.55 ? mix([176, 150, 96], [206, 180, 120], dry) : mix([46, 112, 52], [118, 140, 70], (n - 0.52) * 4)
    }
    return mix([12, 52, 128], [36, 110, 190], n * 1.6) // oceans, shallower near coasts
  },
  earthClouds: (u, v, [x, y, z]) => {
    const c = fbm(x * 3 + 4, y * 3, z * 3.5)
    const a = Math.max(0, (c - 0.5) * 3.2)
    return [255, 255, 255, Math.min(220, a * 255)]
  },
  mars: (u, v, [x, y, z]) => {
    const lat = Math.abs(v - 0.5) * 2
    if (lat > 0.9) return [240, 236, 230] // polar cap
    const n = fbm(x * 2.5, y * 2.5, z * 2.5)
    const dark = fbm(x * 1.3 + 7, y * 1.3, z * 1.3)
    let c = mix([150, 62, 32], [222, 120, 70], n)
    if (dark > 0.55) c = mix(c, [96, 44, 28], (dark - 0.55) * 3)
    return c
  },
  jupiter: (u, v, [x, y, z]) => {
    const turb = fbm(x * 2, y * 2, z * 6) * 0.35
    const band = Math.sin((v + turb * 0.12) * Math.PI * 14)
    let c = band > 0 ? mix([236, 216, 182], [214, 184, 140], band) : mix([186, 132, 88], [140, 92, 60], -band)
    // Great Red Spot
    const du = Math.min(Math.abs(u - 0.3), 1 - Math.abs(u - 0.3)) / 0.07
    const dv = (v - 0.64) / 0.05
    const d = du * du + dv * dv
    if (d < 1) c = mix(c, [196, 84, 52], (1 - d) * 1.2)
    return c
  },
  saturn: (u, v, [x, y, z]) => {
    const turb = fbm(x * 2, y * 2, z * 5) * 0.2
    const band = Math.sin((v + turb * 0.08) * Math.PI * 10)
    return mix([226, 196, 140], [246, 226, 180], band * 0.5 + 0.5)
  },
  uranus: (u, v, [x, y, z]) => {
    const band = Math.sin(v * Math.PI * 6 + fbm(x, y, z * 3) * 2) * 0.5 + 0.5
    return mix([128, 206, 214], [176, 232, 236], band * 0.6)
  },
  neptune: (u, v, [x, y, z]) => {
    const band = Math.sin(v * Math.PI * 8 + fbm(x * 1.5, y * 1.5, z * 4) * 3) * 0.5 + 0.5
    let c = mix([36, 66, 196], [84, 128, 232], band)
    const du = Math.min(Math.abs(u - 0.6), 1 - Math.abs(u - 0.6)) / 0.06
    const dv = (v - 0.4) / 0.05
    if (du * du + dv * dv < 1) c = mix(c, [20, 30, 110], 0.8) // Great Dark Spot
    return c
  },
}

let cache = null
export function getPlanetTextures() {
  if (cache) return cache
  cache = {}
  let seed = 1
  for (const [name, shade] of Object.entries(SHADERS)) cache[name] = makeTexture(shade, seed++ * 3.1)
  return cache
}

export const TEX_W = TW
export const TEX_H = TH
