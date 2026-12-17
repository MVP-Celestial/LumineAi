// Shaders for the send button (SendOrb.jsx): a glass orb holding the colours of the sky
// by day, the moon at night. Both are drawn in a square whose orb has radius 1 and
// whose edges are at ±uHalf; the room around the orb is for its glow.

export const ORB_VERT = `#version 300 es
in vec2 aPos;
out vec2 vPos;
void main() { vPos = aPos; gl_Position = vec4(aPos, 0.0, 1.0); }`

const NOISE = `
float hash1(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
vec3 hash3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 e = vec2(0.0, 1.0);
  return mix(
    mix(mix(hash1(i), hash1(i + e.yxx), f.x), mix(hash1(i + e.xyx), hash1(i + e.yyx), f.x), f.y),
    mix(mix(hash1(i + e.xxy), hash1(i + e.yxy), f.x), mix(hash1(i + e.xyy), hash1(i + e.yyy), f.x), f.y), f.z);
}
float fbm(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }
`

// ---- day: a glass orb ------------------------------------------------------------
// You look into it: lights crowd together far away in the middle, and stretch into
// streaks as they come past. Highlights slide round the rim.
export const GLASS_FRAG = `#version 300 es
precision highp float;
in vec2 vPos;
out vec4 outColor;
uniform float uHalf, uTime, uFlow, uReady, uShow;
uniform vec3 uDeep, uBody, uHorizon, uLight, uWarm, uGlow;
${NOISE}
// one shell of lights in log-polar cells, so they are small in the middle and grow outward
float lights(float ang, float depth, float r, float around, float seed) {
  vec2 g = vec2(ang / 6.2831853 * around, depth * around / 6.2831853);
  vec2 id = floor(g), f = fract(g) - 0.5;
  vec3 h = hash3(vec3(mod(id.x, around), id.y, seed));
  if (h.z < 0.42) return 0.0;
  f -= (h.xy - 0.5) * vec2(0.5, 0.3);
  float stretch = mix(1.0, 0.26, smoothstep(0.12, 0.7, r));
  float d = length(f * vec2(1.0, stretch) * vec2(1.0 + 1.2 * smoothstep(0.2, 0.7, r), 1.0));
  float twinkle = 0.65 + 0.35 * sin(uTime * (1.0 + h.x * 2.0) + h.y * 40.0);
  return smoothstep(0.24 * h.z, 0.0, d) * twinkle * (0.35 + h.y);
}
vec3 over(vec3 c, vec3 light) { return 1.0 - (1.0 - min(c, 1.0)) * (1.0 - min(light, 1.0)); } // light adds up, it doesn't cover
void main() {
  vec2 p = vPos * uHalf;
  float r = length(p), px = fwidth(r);
  float disc = 1.0 - smoothstep(1.0 - px, 1.0 + px * 0.5, r);

  // coloured light thrown on the box around it, a little lower than the orb
  float out1 = max(length(p - vec2(0.0, -0.10)) - 0.94, 0.0);
  float halo = exp(-out1 * 4.6) * mix(0.42, 0.72, uReady) * (1.0 - smoothstep(uHalf * 0.82, uHalf, r));
  vec4 col = vec4(uGlow, 1.0) * halo;

  if (disc > 0.0) {
    float z = sqrt(max(1.0 - r * r, 0.0));
    vec2 dir = p / max(r, 1e-4);
    float ang = atan(p.y, p.x) + uTime * 0.05;
    vec2 turn = vec2(cos(ang), sin(ang));

    // the glass holds the sky: deep on top, the horizon at the bottom
    vec3 c = mix(uDeep, uBody, smoothstep(0.80, -0.25, p.y));
    c = mix(c, uHorizon, smoothstep(0.05, -0.92, p.y) * 0.85);
    vec3 here = c;
    float mist = fbm(vec3(turn * 1.3, r * 1.6 - uFlow * 0.25));
    c = mix(c, mix(uBody, uHorizon, 0.35) * 1.1, smoothstep(0.38, 0.75, mist) * 0.5);

    // broad petals of light
    float inside = smoothstep(0.1, 0.42, r) * (1.0 - smoothstep(0.82, 0.97, r));
    float petal = noise(vec3(turn * 1.75, r * 1.1 - uFlow * 0.30 + 3.0));
    float petal2 = noise(vec3(turn * 2.6 + 9.0, r * 1.3 - uFlow * 0.42));
    float p1 = smoothstep(0.58, 0.86, petal) * inside, p2 = smoothstep(0.6, 0.9, petal2) * inside;
    // tinted by the glass where they are faint, so they never go grey
    vec3 tinted = here / max(max(here.r, max(here.g, here.b)), 0.05);
    c = over(c, mix(tinted * tinted, uLight, p1) * p1);
    c = over(c, mix(tinted * uWarm, uWarm, p2) * p2 * 0.9);
    // fine rays between them
    float ray = noise(vec3(turn * 9.0, r * 1.8 - uFlow * 0.6));
    c += uLight * smoothstep(0.62, 0.95, ray) * inside * 0.55;

    // lights passing
    float depth = log(max(r, 0.015));
    float s = lights(ang, depth - uFlow * 0.22, r, 15.0, 1.0)
            + lights(ang + 0.2, depth - uFlow * 0.34 + 5.0, r, 23.0, 2.0) * 0.8;
    s *= smoothstep(0.02, 0.09, r) * (1.0 - smoothstep(0.80, 0.95, r));
    c += mix(uLight, vec3(1.0), 0.55) * s * 1.25;
    c += mix(uLight, vec3(1.0), 0.4) * exp(-r * r * 60.0) * 0.5;

    // a quiet place for the arrow
    c = mix(c, uDeep * 0.92, exp(-pow(r * 1.75, 4.0)) * 0.62 * uReady);

    // the wall of the ball: darker where you look along it, then a bright lip
    float edge = 1.0 - z;
    c = mix(c, uDeep * 0.8, smoothstep(0.35, 0.85, edge) * 0.55);
    float gloss = noise(vec3(dir * 1.5, uTime * 0.16));
    float gloss2 = noise(vec3(dir * 2.2 + 4.0, uTime * 0.22));
    float lip = smoothstep(0.86, 0.95, r) * (1.0 - smoothstep(0.965, 1.0, r));
    vec3 rim = mix(uLight, uHorizon, smoothstep(0.35, -0.75, p.y) * 0.75);
    c += rim * lip * (0.35 + 1.5 * smoothstep(0.45, 0.8, gloss));
    c += uWarm * smoothstep(0.78, 0.92, r) * (1.0 - smoothstep(0.92, 0.98, r)) * smoothstep(0.52, 0.85, gloss2) * 0.9;
    // light gathered at the bottom, and the window it came through at the top
    float low = length((p - vec2(0.08, -0.74)) * vec2(0.62, 1.7));
    c += uHorizon * exp(-low * low * 9.0) * 0.55;
    float w = length((p - vec2(-0.30, 0.70)) * mat2(0.90, 0.44, -0.44, 0.90) * vec2(1.15, 3.6));
    w = smoothstep(0.66, 0.12, w);
    c = over(c, mix(tinted, vec3(1.0), w) * w * 0.85);

    c = c / (1.0 + max(max(c.r, max(c.g, c.b)) - 1.0, 0.0) * 0.8); // keep the hue when bright
    col = mix(col, vec4(clamp(c, 0.0, 1.0), 1.0), disc);
  }
  outColor = col * uShow;
}`

// ---- night: the moon -------------------------------------------------------------
// The surface is worked out once into a texture (slopes east and north, brightness,
// maria), with the maria and the rayed craters where they really are.
// Covers longitudes ±LON and all latitudes.
const LON = '1.9'
const MARIA = [ // longitude, latitude, radius, in degrees
  [-16, 33, 18], [18, 28, 11], [31, 8, 13], [24, 2, 8], [59, 17, 8], [51, -3, 9], [52, -12, 8], [34, -15, 6], [4, 13, 5],
  [-17, -20, 11], [-39, -24, 7], [-24, -10, 8], [-57, 18, 15], [-50, 2, 14], [-46, 36, 10], [-31, 7, 10],
  [-24, 57, 5], [-6, 57, 5], [10, 56, 5], [26, 55, 5], [87, 1, 6], [-9, 51, 2],
]
const RAYED = [ // longitude, latitude, crater radius, reach of the rays, brightness
  [-11, -43, 2.3, 62, 1], [-20, 9.6, 2.6, 17, 0.8], [-38, 8, 1.3, 11, 0.75], [-47, 24, 1.4, 8, 1],
  [47, 16, 1.2, 8, 0.7], [61, -9, 2.6, 9, 0.5], [54, -33, 1.6, 16, 0.7], [-68, -5, 1.4, 10, 0.5],
]
const list = (name, type, rows) => `const ${type} ${name}[${rows.length}] = ${type}[](${rows.map((row) => `${type}(${row.map((v) => v.toFixed(2)).join(',')})`).join(',')});`

// Four small programs rather than one: graphics drivers unroll every loop, and all of
// this in a single shader took them seven seconds to compile.
const MAP_HEAD = `#version 300 es
precision highp float;
in vec2 vPos;
out vec4 outColor;
${NOISE}
const float D = 0.01745329;
vec3 at(float lon, float lat) { return vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon)); }
vec3 here() { return at(vPos.x * ${LON}, vPos.y * 1.5707963); }
float crater(float x) { return x < 1.0 ? smoothstep(0.0, 1.0, x) * 1.35 - 1.0 : 0.35 * exp(-(x - 1.0) * 4.0); }
`

// 1. where the maria are (blue), and the hills (red)
export const MOON_MARIA_FRAG = `${MAP_HEAD}
${list('MARIA', 'vec3', MARIA)}
void main() {
  vec3 q = here();
  vec3 w = normalize(q + (vec3(fbm(q * 5.0), fbm(q * 5.0 + 11.0), fbm(q * 5.0 + 23.0)) - 0.48) * 0.26);
  float land = 1.0;
  for (int i = 0; i < ${MARIA.length}; i++) {
    float d = acos(clamp(dot(w, at(MARIA[i].x * D, MARIA[i].y * D)), -1.0, 1.0)) / (MARIA[i].z * D);
    land *= 1.0 - 0.92 * (1.0 - smoothstep(0.55, 1.5, d));
  }
  float m = smoothstep(0.30, 0.86, 1.0 - land + (fbm(q * 13.0) - 0.48) * 0.22);
  outColor = vec4((fbm(q * 9.0) - 0.5) * 0.05 * (1.0 - 0.8 * m), 0.0, m, 1.0);
}`

// 2. craters of one size, added to the height; drawn once for each size
export const CRATER_SIZES = [0, 1, 2, 3].map((k) => [5 * 1.9 ** k, 0.05 * 0.55 ** k, k])
export const MOON_CRATERS_FRAG = `${MAP_HEAD}
uniform sampler2D uGround;
uniform vec3 uSize; // how closely packed, how big, which
void main() {
  vec3 q = here(), c = floor(q * uSize.x);
  float m = texelFetch(uGround, ivec2(gl_FragCoord.xy), 0).b, h = 0.0;
  for (int n = 0; n < 27; n++) {
    vec3 id = c + vec3(n % 3, (n / 3) % 3, n / 9) - 1.0;
    vec3 rnd = hash3(id + uSize.z * 31.7);
    float keep = step(mix(0.35, 0.86, m), hash1(id.zxy + uSize.z * 17.3 + 5.0)); // the maria are younger: fewer craters
    float rad = uSize.y * (0.35 + 0.65 * rnd.x * rnd.y);
    float x = length(q - normalize((id + rnd) / uSize.x)) / rad;
    h += keep * step(x, 2.6) * crater(x) * rad * 0.34;
  }
  outColor = vec4(h, 0.0, 0.0, 0.0);
}`

// 3. the finished surface: slopes, brightness with the rays of the young craters, maria
export const MOON_MAP_FRAG = `${MAP_HEAD}
uniform sampler2D uGround, uCraters;
${list('RAYED', 'vec4', RAYED.map((r) => r.slice(0, 4)))}
const float LIGHT[${RAYED.length}] = float[](${RAYED.map((r) => r[4].toFixed(2)).join(',')});
float height(vec2 uv) { return texture(uGround, uv).r + texture(uCraters, uv).r; }
void main() {
  float lon = vPos.x * ${LON}, lat = vPos.y * 1.5707963;
  vec3 q = here(), east = vec3(cos(lon), 0.0, -sin(lon)), north = cross(q, east);
  vec2 uv = vPos * 0.5 + 0.5;
  float m = texture(uGround, uv).b, h = height(uv), e = 0.0035;
  vec2 slope = vec2(height(uv + vec2(e / max(cos(lat), 0.05) / ${LON} * 0.5, 0.0)) - h, height(uv + vec2(0.0, e / 3.1415927)) - h) / e;

  float light = mix(0.76 + (fbm(q * 7.0) - 0.48) * 0.36, 0.43 + (fbm(q * 6.0 + 3.0) - 0.48) * 0.34, m);
  light += (noise(q * 46.0) - 0.5) * 0.07;
  for (int i = 0; i < ${RAYED.length}; i++) {
    vec3 c = at(RAYED[i].x * D, RAYED[i].y * D);
    float size = RAYED[i].z * D, x = length(q - c) / size;
    if (x < 3.0) slope += vec2(crater(length(q + east * e - c) / size) - crater(x), crater(length(q + north * e - c) / size) - crater(x)) * size * 0.34 / e;
    float d = acos(clamp(dot(q, c), -1.0, 1.0)) / D, reach = RAYED[i].w;
    vec3 ce = normalize(vec3(c.z, 0.0, -c.x)), cn = cross(c, ce);
    vec2 way = normalize(vec2(dot(q, ce), dot(q, cn)) + 1e-5);
    float ray = smoothstep(0.52, 0.86, noise(vec3(way * 4.2, float(i) * 9.0))) * (0.6 + 0.4 * noise(vec3(way * 14.0, d * 0.2)));
    float near = exp(-d / (RAYED[i].z * 2.2));
    light += step(d, reach) * LIGHT[i] * (ray * 0.40 * pow(max(1.0 - d / reach, 0.0), 1.3) + near * 0.34);
  }
  outColor = vec4(clamp(slope * 0.5 + 0.5, 0.0, 1.0), clamp(light, 0.0, 1.0), m);
}`

export const MOON_FRAG = `#version 300 es
precision highp float;
in vec2 vPos;
out vec4 outColor;
uniform float uHalf, uTime, uReady, uShow;
uniform float uElong;   // 0 new moon, PI/2 first quarter, PI full
uniform float uFlip;    // -1 south of the equator, where the moon hangs upside down
uniform sampler2D uMap;
mat2 rot(float a) { float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }
void main() {
  vec2 p = vPos * uHalf * uFlip * rot(0.32); // the way it leans, going down in the west
  float r = length(p), px = fwidth(r);
  float disc = 1.0 - smoothstep(1.0 - px, 1.0 + px * 0.5, r);
  vec3 sun = vec3(sin(uElong), 0.0, -cos(uElong));
  float lit = 0.5 - 0.5 * cos(uElong);

  // moonlight in thin air: strongest along the lit edge
  float side = 0.5 + 0.5 * dot(p / max(r, 1e-4), vec2(sign(sun.x) * min(1.0, abs(sun.x) * 3.0), 0.0));
  side = mix(side * side, 1.0, smoothstep(0.75, 1.0, lit));
  float off = max(r - 0.985, 0.0);
  float halo = (exp(-off * 15.0) * 0.42 + exp(-off * 4.2) * 0.24) * (0.25 + 0.75 * side) * (0.40 + 0.60 * sqrt(lit));
  halo *= mix(0.8, 1.35, uReady) * (1.0 - smoothstep(uHalf * 0.8, uHalf, r));
  vec4 col = vec4(vec3(0.90, 0.93, 1.0) * halo, halo * 0.75);

  if (disc > 0.0) {
    vec2 s = p / max(1.0, r * 1.0005);
    vec3 n0 = vec3(s, sqrt(max(1.0 - dot(s, s), 0.0)));
    // libration: it always shows us the same face, but rocks a little
    float a = sin(uTime * 0.21) * 0.11, b = sin(uTime * 0.17 + 1.3) * 0.08;
    mat3 turn = mat3(cos(a), 0.0, -sin(a), 0.0, 1.0, 0.0, sin(a), 0.0, cos(a))
              * mat3(1.0, 0.0, 0.0, 0.0, cos(b), sin(b), 0.0, -sin(b), cos(b));
    vec3 q = turn * n0;
    vec2 uv = vec2(atan(q.x, q.z) / ${LON}, asin(clamp(q.y, -1.0, 1.0)) / 1.5707963) * 0.5 + 0.5;
    vec4 map = texture(uMap, uv, -0.6);
    vec3 east = normalize(vec3(q.z, 0.0, -q.x) + 1e-5), north = cross(q, east);
    vec2 slope = (map.xy - 0.5) * 2.0;
    vec3 n = normalize(q - (east * slope.x + north * slope.y) * 1.5) * turn;

    // The moon's dust throws light straight back, so a full moon is bright right up to
    // its edge (Lommel-Seeliger), and relief only shows near the line of sunrise.
    float flat0 = dot(n0, sun);
    float relief0 = min(1.0, abs(sun.x) * 1.15); // nothing casts a shadow when the sun is behind us
    float mu0 = max(mix(flat0, dot(n, sun), relief0), 0.0) * smoothstep(-0.05, 0.10, flat0 + 0.1 * (1.0 - relief0));
    float shade = 2.0 * (mu0 + 0.06 * (1.0 - relief0) * lit) / (mu0 + max(n0.z, 0.0) + 0.12);
    shade = min(shade, 1.35);
    float light = map.z;
    vec3 tint = mix(vec3(1.0, 0.972, 0.925), vec3(0.90, 0.94, 1.0), map.w * 0.8);
    vec3 c = tint * pow(light, 1.25) * shade * 1.12;
    // the dark side, in light from the Earth
    float relief = 0.75 + 0.5 * clamp(dot(n, normalize(vec3(-0.4, 0.5, 0.8))), 0.0, 1.0);
    c += vec3(0.42, 0.54, 0.78) * light * relief * mix(0.21, 0.05, lit) * (0.35 + 0.65 * n0.z);
    // a hairline of light keeps the ball whole even at new moon
    c += vec3(0.62, 0.72, 0.95) * pow(1.0 - n0.z, 4.0) * mix(0.42, 0.10, lit);
    // a quiet place for the arrow
    c *= mix(1.0, 0.34, exp(-pow(r * 1.6, 4.0)) * uReady);
    c = c / (1.0 + max(max(c.r, max(c.g, c.b)) - 0.92, 0.0) * 0.6);
    col = mix(col, vec4(pow(clamp(c, 0.0, 1.0), vec3(0.88)), 1.0), disc);
  }
  outColor = col * uShow;
}`
