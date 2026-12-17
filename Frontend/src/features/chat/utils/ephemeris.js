// Where the planets are on a given day.
//
// JPL's approximate Keplerian elements (J2000 ecliptic, valid 1800-2050):
// https://ssd.jpl.nasa.gov/planets/approx_pos.html
// Each entry is [value at J2000, change per century].
//   e: eccentricity, L: mean longitude (deg), w: longitude of perihelion (deg)
const ELEMENTS = [
  { e: [0.20563593, 0.00001906], L: [252.2503235, 149472.67411175], w: [77.45779628, 0.16047689] },
  { e: [0.00677672, -0.00004107], L: [181.9790995, 58517.81538729], w: [131.60246718, 0.00268329] },
  { e: [0.01671123, -0.00004392], L: [100.46457166, 35999.37244981], w: [102.93768193, 0.32327364] },
  { e: [0.0933941, 0.00007882], L: [-4.55343205, 19140.30268499], w: [-23.94362959, 0.44441088] },
  { e: [0.04838624, -0.00013253], L: [34.39644051, 3034.74612775], w: [14.72847983, 0.21252668] },
  { e: [0.05386179, -0.00050991], L: [49.95424423, 1222.49362201], w: [92.59887831, -0.41897216] },
  { e: [0.04725744, -0.00004397], L: [313.23810451, 428.48202785], w: [170.9542763, 0.40805281] },
  { e: [0.00859048, 0.00005105], L: [-55.12002969, 218.45945325], w: [44.96476227, -0.32241464] },
]

export const DAY_MS = 86400000
const J2000 = Date.UTC(2000, 0, 1, 12)
const RAD = Math.PI / 180

export const MIN_DATE = Date.UTC(1900, 0, 1)
export const MAX_DATE = Date.UTC(2050, 0, 1)

/**
 * Heliocentric ecliptic longitude (radians) of planet `i` (0 = Mercury) at `ms`.
 * Orbital inclination is ignored: every orbit is drawn in one plane.
 */
export function longitude(i, ms) {
  const T = (ms - J2000) / DAY_MS / 36525
  const el = ELEMENTS[i]
  const at = ([a, b]) => a + b * T
  const e = at(el.e)
  const peri = at(el.w) * RAD
  const M = (at(el.L) * RAD - peri) % (Math.PI * 2)
  // Kepler's equation, Newton's method
  let E = M + e * Math.sin(M)
  for (let k = 0; k < 4; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E))
  const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2))
  return nu + peri
}

/**
 * How far the moon has moved round from the sun, in radians: 0 new moon, PI/2 first
 * quarter, PI full, 3PI/2 last quarter. Keeps counting up from month to month.
 * Meeus, Astronomical Algorithms, ch. 48: good to well under a degree.
 */
export function moonElongation(ms) {
  const T = (ms - J2000) / DAY_MS / 36525
  const D = 297.8501921 + 445267.1114034 * T   // mean elongation
  const S = (357.5291092 + 35999.0502909 * T) * RAD // sun's mean anomaly
  const M = (134.9633964 + 477198.8675055 * T) * RAD // moon's mean anomaly
  const d = D * RAD
  return (D + 6.289 * Math.sin(M) - 2.1 * Math.sin(S) + 1.274 * Math.sin(2 * d - M)
    + 0.658 * Math.sin(2 * d) + 0.214 * Math.sin(2 * M) + 0.11 * Math.sin(d)) * RAD
}
