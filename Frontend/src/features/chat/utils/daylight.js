// When the sun rises and sets, and what the light-mode sky looks like in between.

const DAY_MS = 86400000
const RAD = Math.PI / 180
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t) }

// ---- where ---------------------------------------------------------------------
// Asking for the exact location would mean a permission prompt just for a
// background, so the time zone has to do. One zone can span a country: these are
// points near the middle of where its people live, not the city in its name.
const PLACES = {
  'Asia/Kolkata': [22, 78.5], 'Asia/Calcutta': [22, 78.5], 'Asia/Karachi': [29, 70], 'Asia/Dhaka': [24, 90],
  'Asia/Kathmandu': [28, 85], 'Asia/Katmandu': [28, 85], 'Asia/Colombo': [7, 80], 'Asia/Dubai': [25, 55], 'Asia/Riyadh': [24, 45],
  'Asia/Tehran': [34, 52], 'Asia/Jerusalem': [32, 35], 'Asia/Shanghai': [32, 114], 'Asia/Hong_Kong': [22, 114],
  'Asia/Taipei': [24, 121], 'Asia/Tokyo': [35.5, 138], 'Asia/Seoul': [37, 127], 'Asia/Singapore': [1, 104],
  'Asia/Kuala_Lumpur': [3, 102], 'Asia/Jakarta': [-7, 109], 'Asia/Manila': [14, 121], 'Asia/Bangkok': [14, 101],
  'Asia/Ho_Chi_Minh': [13, 107], 'Asia/Saigon': [13, 107], 'Asia/Yangon': [18, 96],
  'Europe/London': [52.5, -1.5], 'Europe/Dublin': [53, -7], 'Europe/Lisbon': [39.5, -8.5], 'Europe/Madrid': [40, -3.5],
  'Europe/Paris': [47.5, 2.5], 'Europe/Brussels': [51, 4.5], 'Europe/Amsterdam': [52, 5], 'Europe/Berlin': [51, 10],
  'Europe/Zurich': [47, 8], 'Europe/Rome': [43, 12], 'Europe/Vienna': [48, 15], 'Europe/Prague': [50, 15],
  'Europe/Warsaw': [52, 20], 'Europe/Budapest': [47, 19], 'Europe/Copenhagen': [56, 11], 'Europe/Oslo': [60, 10],
  'Europe/Stockholm': [59, 16], 'Europe/Helsinki': [61, 25], 'Europe/Athens': [38.5, 23], 'Europe/Bucharest': [45, 26],
  'Europe/Kiev': [49, 31], 'Europe/Kyiv': [49, 31], 'Europe/Istanbul': [40, 32], 'Europe/Moscow': [55, 39],
  'Africa/Cairo': [30, 31], 'Africa/Lagos': [8, 6], 'Africa/Nairobi': [-1, 37], 'Africa/Johannesburg': [-28, 28],
  'Africa/Casablanca': [33, -7], 'Africa/Accra': [6, -1], 'Africa/Addis_Ababa': [9, 39],
  'America/New_York': [39, -78], 'America/Toronto': [44, -78], 'America/Chicago': [36, -92], 'America/Denver': [39, -107],
  'America/Phoenix': [33, -112], 'America/Los_Angeles': [37, -119], 'America/Vancouver': [49, -123], 'America/Halifax': [45, -63],
  'America/Anchorage': [61, -150], 'Pacific/Honolulu': [21, -158], 'America/Mexico_City': [20, -100], 'America/Bogota': [5, -75],
  'America/Lima': [-11, -76], 'America/Santiago': [-34, -71], 'America/Sao_Paulo': [-22, -46],
  'America/Argentina/Buenos_Aires': [-34, -60], 'America/Buenos_Aires': [-34, -60], 'America/Caracas': [9, -67],
  'Australia/Sydney': [-33, 150], 'Australia/Melbourne': [-37.5, 145], 'Australia/Brisbane': [-26, 152], 'Australia/Perth': [-32, 116],
  'Australia/Adelaide': [-35, 139], 'Pacific/Auckland': [-39, 175],
}

function guessPlace(date) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''
  if (PLACES[zone]) return PLACES[zone]
  // unknown zone: standard time tells the longitude, the continent a rough latitude
  const y = date.getFullYear()
  const standard = Math.max(new Date(y, 0, 1).getTimezoneOffset(), new Date(y, 6, 1).getTimezoneOffset())
  const lat = { Europe: 49, America: 35, Asia: 28, Africa: 5, Australia: -33, Pacific: -12, Indian: -10 }[zone.split('/')[0]] ?? 30
  return [lat, -standard / 4]
}

/** Sunrise and sunset in local minutes after midnight. `place` is [lat, lon]. */
export function sunTimes(date, place = guessPlace(date)) {
  const [lat, lon] = place
  const n = Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 1)) / DAY_MS) + 1
  const g = ((2 * Math.PI) / 365) * (n - 0.5)
  // the usual NOAA approximations: good to a minute or two
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g))
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g)
  const cosH = Math.cos(90.833 * RAD) / (Math.cos(lat * RAD) * Math.cos(dec)) - Math.tan(lat * RAD) * Math.tan(dec)
  // near the poles the sun may not set at all: keep a day with a beginning and an end
  const half = clamp(Math.acos(clamp(cosH, -1, 1)) / RAD * 4, 150, 600)
  const noon = 720 - 4 * lon - eq - new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12).getTimezoneOffset()
  return { sunrise: Math.round(clamp(noon - half, 0, 1439)), sunset: Math.round(clamp(noon + half, 0, 1439)) }
}

// ---- what ----------------------------------------------------------------------

/**
 * Minutes after midnight -> phase: 0 sunrise, 1 day, 2 golden hour, 3 the sun going
 * down, 4 sunset. Light mode goes no further: the sunset sky stays all night, and
 * 4..5 is its way back to sunrise (5 is the same as 0).
 */
export function skyPhase(min, { sunrise, sunset }) {
  if (min >= sunset || min <= sunrise - 40) return 4
  if (min < sunrise) return 4 + smooth((min - sunrise + 40) / 40)
  const step = (from, to) => smooth((min - (sunset - from)) / (from - to))
  return Math.min(smooth((min - sunrise) / 70) + step(140, 70) + step(70, 26) + step(26, 0), 4)
}

/** Are the top and left of the sky dark enough to need light text? */
export const isEvening = (phase) => phase > 2.45 && phase < 4.5

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
const look = ({ sky, high, low, ...rest }) => ({ sky: sky.map(hex), high: high.map(hex), low: low.map(hex), ...rest })

// sky: from the top down to the horizon. high / low: clouds up there and near the
// horizon, from their shadows to their sunlit edges. sun: direction to the light.
// span: the heights the sky's colours stretch over. deck: how far the cloud floor
// has sunk. loose: how rare the high clouds are. glow: light round the low sun.
const DAWN = look({
  sky: ['#5c8fd8', '#8db0e6', '#bcc6ec', '#ecc9d6', '#ffd6bd', '#fff0d6'],
  high: ['#8f9fd0', '#b2b4dc', '#d8c6df', '#f3d7dc', '#ffe9df', '#fffaf3'],
  low: ['#a39bc8', '#cdaecb', '#eec3c6', '#ffd5bf', '#ffe7cd', '#fff7e6'],
  sun: [0.75, 0.22, -0.62], span: [-0.12, 0.5], deck: 0.15, loose: 0.7, glow: 0.35, night: 0,
})
const DAY = look({
  sky: ['#3a80dd', '#4a8de4', '#62a3ee', '#7ab2f1', '#93c3f6', '#c2defb'],
  high: ['#93c3f6', '#b4d6fa', '#d3e7fc', '#eaf4fe', '#ffffff', '#ffffff'],
  low: ['#93c3f6', '#b4d6fa', '#d3e7fc', '#eaf4fe', '#ffffff', '#ffffff'],
  sun: [0.56, 0.7, -0.44], span: [-0.05, 0.5], deck: 0, loose: 0.7, glow: 0, night: 0,
})
const GOLDEN = look({
  sky: ['#4a7ad0', '#7795dc', '#a9a9dd', '#dcb6c8', '#ffc79f', '#ffe4b4'],
  high: ['#7d86bf', '#a39cc9', '#d0b0c8', '#f4c8b6', '#ffe2c2', '#fff5e2'],
  low: ['#9680ae', '#c592a9', '#ecae9c', '#ffc896', '#ffe0ae', '#fff2d6'],
  sun: [-0.5, 0.3, -0.81], span: [-0.14, 0.5], deck: 0.25, loose: 0.68, glow: 0.7, night: 0,
})
const SUNSET = look({
  sky: ['#403fa0', '#6a55b8', '#a365bd', '#e2799f', '#ff9a78', '#ffd398'],
  high: ['#43397f', '#624a98', '#8d5ca8', '#c473ab', '#f2979d', '#ffc8b4'],
  low: ['#573275', '#884283', '#c25882', '#f37b72', '#ffa672', '#ffd79c'],
  sun: [-0.4, 0.1, -0.91], span: [-0.2, 0.5], deck: 0.55, loose: 0.66, glow: 1, night: 0.35,
})
const DUSK = look({
  sky: ['#2b2a6e', '#4b3d95', '#7852b0', '#b566ac', '#ee8789', '#ffc79c'],
  high: ['#1f1c50', '#2f2a68', '#473a84', '#6b4b9b', '#a661a2', '#e98cab'],
  low: ['#2b1d54', '#4a2866', '#793973', '#b84f75', '#ee7768', '#ffb07c'],
  sun: [-0.3, 0, -0.95], span: [-0.24, 0.5], deck: 0.8, loose: 0.64, glow: 0.85, night: 1,
})
const LOOKS = [DAWN, DAY, GOLDEN, SUNSET, DUSK, DAWN]

const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => mix(v, b[i], t)) : a + (b - a) * t)

/** Everything the sky shader needs at a phase. `gloom` 0..1 takes the sunshine out (incognito). */
export function skyLook(phase, gloom = 0) {
  const i = clamp(Math.floor(phase), 0, 4)
  const out = {}
  for (const key of Object.keys(DAY)) out[key] = mix(LOOKS[i][key], LOOKS[i + 1][key], clamp(phase - i, 0, 1))
  if (gloom > 0.001) {
    for (const key of ['sky', 'high', 'low']) {
      out[key] = out[key].map(([r, g, b]) => {
        const l = 0.3 * r + 0.55 * g + 0.15 * b
        return mix([r, g, b], [l * 0.9 + 0.02, l * 0.92 + 0.03, l * 0.96 + 0.08], 0.72 * gloom)
      })
    }
  }
  return out
}

/**
 * Saves the colours of today's sky for the loading screen in index.html, which is up
 * before any of this code has loaded: sky and cloud colours for every 20 minutes.
 * `fixed` is the one phase to use all day when the person has picked a time.
 */
export function saveBootSky(sun, fixed = null) {
  let out = ''
  for (let min = 10; min < 1440; min += 20) {
    const { sky, high } = skyLook(fixed ?? skyPhase(min, sun))
    out += [...sky, ...high].map((c) => toHex(c).slice(1)).join('')
  }
  try { localStorage.setItem('bootSky', out) } catch { /* it has colours of its own */ }
}

// ---- the voice animation in the question box ---------------------------------
// `colors`: the glow, centre first, then pairs outward. `band`: the line along its top.
// By day it is drawn on frosted white in the colours of the sky; at night it takes the
// sun's corona.
const CORONA = {
  colors: ['#ffe2a0', '#ffc061', '#ff9a3c', '#f2702a', '#ffb347', '#c9441a', '#8f2d14'],
  band: { core: '#fff3d6', above: '#f2702a', mid: '#ffb347', below: '#ff9a3c' },
}
const toHex = (rgb) => `#${rgb.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('')}`

/** Colours for a phase of the light sky, or for dark mode when `phase` is null. */
export function voiceColors(phase) {
  if (phase === null) return CORONA
  const { sky, low } = skyLook(phase)
  // the palest colours would vanish on white: keep the hue, hold the lightness down
  const ink = (c) => {
    const light = 0.3 * c[0] + 0.55 * c[1] + 0.15 * c[2]
    return toHex(light > 0.62 ? c.map((v) => (v * 0.62) / light) : c)
  }
  return {
    colors: [sky[0], sky[2], sky[3], sky[4], low[2], sky[1], low[1]].map(ink),
    band: { core: ink(sky[2]), above: ink(sky[4]), mid: ink(sky[3]), below: ink(sky[1]) },
  }
}

// ---- the send button -------------------------------------------------------------

/** Does the moon hang upside down here? */
export const southern = () => guessPlace(new Date())[0] < 0

/** The glass orb's colours: the sky that is out, deepened so it stands on frosted white. */
export function orbColors(phase, gloom = 0) {
  const { sky, high, low } = skyLook(phase, gloom)
  // pull a colour away from its own grey, then scale its brightness
  const rich = (c, sat, gain) => {
    const l = 0.3 * c[0] + 0.55 * c[1] + 0.15 * c[2]
    return c.map((v) => clamp((l + (v - l) * sat) * gain, 0, 1))
  }
  const vivid = 1.3 - 0.3 * gloom
  const pale = Math.max(0, 0.55 * sky[4][1] + 0.3 * sky[4][0] + 0.15 * sky[4][2] - 0.75) // dawn and golden hour
  return {
    deep: rich(sky[0], vivid * 1.1, 0.56),
    body: rich(mix(sky[1], sky[2], 0.5), vivid * 1.1, 0.9),
    horizon: rich(sky[4], vivid * (1.45 + 4 * pale), 0.95 - 0.6 * pale),
    light: mix(sky[5], high[5], 0.45),
    // by day the sky is all blue and white: a little sunshine keeps it from being cold
    warm: mix(rich(low[3], 1.25, 1), hex('#ffe9b8'), 0.75 * (1 - gloom) * Math.max(0, 1 - Math.abs(phase - 1))),
    glow: rich(sky[2], vivid, 0.95),
  }
}
