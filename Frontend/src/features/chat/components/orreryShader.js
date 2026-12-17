// Shaders for Orrery.jsx (WebGL 2): the cloud sky (light mode), the solar system
// (dark mode), and the jump between them.
//
// The sun and its light go through the same ordered (Bayer) dither and heat ramp
// as the black hole on the sign-in page; the planets are smooth, lit spheres.
// All lengths are CSS px, y pointing down, measured from the sun.

export const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`

// Pass 1: everything made of light, one texel per dither cell.
// r = quantised brightness, b = star (or star line) brightness,
// g = 1 inside the sun's disc, 0.5 where the moon covers it (eclipse).
export const LIGHT_FRAG = `#version 300 es
precision highp float;
out vec4 outColor;

uniform vec2  uRes;      // canvas size, CSS px
uniform vec2  uSun;      // sun centre, CSS px
uniform float uSunR;
uniform vec2  uTilt;     // sin, cos of the camera's elevation over the orbital plane
uniform float uDist;     // camera distance (perspective)
uniform float uTime;
uniform float uIgnite;   // 0..1 the sun lighting up on load
uniform float uOrbit[8];
uniform vec4  uBody[8];  // screen x, y, radius, orbit angle
uniform vec2  uPlane[8]; // position on the orbital plane
uniform float uCellPx;   // dither cell, CSS px
uniform float uRmax;     // outermost orbit
uniform float uEclipse;  // 0..1 the moon slides over the sun
uniform float uStreak;   // 0..1 stars drawn out into lines (the jump)
uniform float uFlow;     // how far those lines have run

const float TAU = 6.2831853;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// integer hash for the stars: no visible grid
float hashCell(ivec2 c) {
  uint h = uint(c.x) * 374761393u + uint(c.y) * 668265263u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  h = h ^ (h >> 16u);
  return float(h & 0xffffffu) / 16777215.0;
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; }
  return v;
}

float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }


float sunRadius() { return uSunR * (0.82 + 0.18 * uIgnite); }
// screen offset from the sun -> point on the orbital plane; false above the horizon
bool toPlane(vec2 s, out vec2 pl) {
  float den = uTilt.x * uDist + s.y * uTilt.y;
  if (den < uTilt.x * uDist * 0.12) return false;
  float z = s.y * uDist / den;
  pl = vec2(s.x * (uDist - z * uTilt.y) / uDist, z);
  return true;
}

// sunlight on the dust between the planets: falls off with distance
// and is blocked behind each planet
float dustLight(vec2 pl) {
  float r = length(pl);
  float x = r / uRmax;
  if (x > 1.35) return 0.0;                                   // too faint to see
  float L = 0.2025 * exp(-x * 3.3);
  L *= 0.72 + 0.56 * fbm(vec2(x * 9.0, 0.0) + pl / max(r, 1.0) * 1.7 + uTime * 0.015);
  for (int i = 0; i < 8; i++) {
    vec2 dir = uPlane[i] / uOrbit[i];
    float along = dot(pl, dir) - uOrbit[i];
    if (along < 0.0) continue;
    float w = uBody[i].z * 1.15;
    float across = abs(pl.x * dir.y - pl.y * dir.x);
    L *= 1.0 - 0.95 * smoothstep(w, w * 0.55, across) * exp(-along / (uRmax * 0.45));
  }
  return L;
}

// the tunnel: lanes of light running outward from the sun
float streaks(vec2 cs) {
  float r = length(cs), a = atan(cs.y, cs.x) / TAU + 0.5, sum = 0.0;
  for (int i = 0; i < 3; i++) {
    float lanes = 90.0 + 70.0 * float(i);
    float x = a * lanes, id = floor(x);
    float h = hashCell(ivec2(int(id), 91 + i)), h2 = hashCell(ivec2(int(id), 517 + i));
    if (h2 < 0.48) continue;
    float f = fract(log(r + 14.0) * (0.55 + 0.35 * h2) - uFlow * (0.7 + 0.9 * h) + h * 7.0);
    float len = 0.12 + 0.75 * uStreak;
    float body = smoothstep(1.0 - len, 1.0, f) * smoothstep(1.0, 0.975, f);
    float wide = fract(x) - 0.5;
    sum += body * smoothstep(0.5, 0.12, abs(wide)) * (0.45 + 0.75 * h);
  }
  return sum * smoothstep(0.0, 260.0, r + 60.0 * uStreak) * uStreak;
}

void main() {
  // everything made of light is sampled once per dither cell
  vec2 cell = floor(gl_FragCoord.xy);
  vec2 cs = (cell + 0.5) * uCellPx - uSun;
  float th = bayer8(cell);

  // ---- sun and corona
  float R = sunRadius();
  float d = length(cs) / R;
  vec2 dir = cs / max(length(cs), 1e-3);
  float L = 0.0;
  bool disc = d < 1.0;
  if (disc) {
    float z = sqrt(1.0 - d * d);
    vec2 q = cs / R / (1.25 + z) * 5.2;                       // wrap the noise round the sphere
    float g = fbm(q + vec2(uTime * 0.05, -uTime * 0.03) + fbm(q * 1.7 - uTime * 0.06) * 1.3);
    L = 0.42 + 0.46 * pow(z, 0.55) + (g - 0.48) * 0.95;
    L = clamp(L, 0.3, 1.0) * uIgnite;
  } else if (d < 8.0) {                                       // beyond that it adds nothing
    float ray = fbm(dir * 2.3 + vec2(uTime * 0.045, -uTime * 0.03));
    float fine = fbm(dir * 7.0 - uTime * 0.05);
    float reach = 3.1 * (1.55 - ray);
    L = exp(-(d - 1.0) * reach) * (0.34 + 0.42 * ray + 0.22 * fine) * 0.86;
  }
  vec2 pl;
  bool onPlane = !disc && toPlane(cs, pl);
  if (onPlane) L += dustLight(pl);
  if (!disc) L = (1.0 - exp(-max(L - 0.015, 0.0) * 1.5)) * uIgnite;
  // the moon comes in from the upper right and leaves a thin ring of sun
  vec2 moon = vec2(2.6, -0.9) * R * (1.0 - uEclipse);
  bool covered = uEclipse > 0.01 && length(cs - moon) < R * 0.965;
  if (covered) L = 0.0;
  float lv = floor(L * 5.0 + th) / 5.0;


  // single-cell stars
  float h = hashCell(ivec2(cell));
  float pick = hashCell(ivec2(cell) + 4096);
  float tw = 0.65 + 0.35 * sin(uTime * (0.4 + 1.8 * pick) + h * 6e4);
  float star = step(0.9989, h) * (0.16 + 0.84 * pick * pick) * tw;

  if (uStreak > 0.0) star = max(star * (1.0 - uStreak), floor(streaks(cs) * 4.0 + th) / 4.0) * (disc ? 0.0 : 1.0 - smoothstep(0.1, 0.7, lv)); // behind the sun

  outColor = vec4(lv, covered ? 0.5 : disc ? 1.0 : 0.0, covered && uStreak <= 0.0 ? 0.0 : star, 1.0);
}
`

// The sky from sunrise to sunset: clouds marched through in 3D, one ray per dither
// cell, then dithered down to a few colours that utils/daylight.js picks for the
// time of day. This is light mode's whole background.
export const SKY_FRAG = `#version 300 es
precision highp float;
out vec4 outColor;

uniform vec2  uGrid;     // size of this pass, in dither cells
uniform float uTime;
uniform float uDrift;    // how far the wind has carried the clouds
uniform float uFly;      // how far we have flown forward (the jump to space)
uniform vec3  uSky[6];   // sky colours, top to horizon
uniform vec3  uHigh[6];  // clouds high up, shadow to sunlit
uniform vec3  uLow[6];   // clouds near the horizon, shadow to sunlit
uniform vec3  uSunDir;
uniform vec2  uSpan;     // heights the sky colours stretch between
uniform float uDeck;     // how far the cloud floor has sunk
uniform float uLoose;    // how rare the high clouds are
uniform float uGlow;     // light round the low sun
uniform float uNight;    // 0..1 stars and moon
uniform vec2  uMoon;     // where the moon is, 0..1 from the top left
uniform vec2  uLook;     // pointer parallax
uniform sampler2D uNoise; // r = random, g = the same one slice further on

float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }

float hashCell(ivec2 c) {
  uint h = uint(c.x) * 374761393u + uint(c.y) * 668265263u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  h = h ^ (h >> 16u);
  return float(h & 0xffffffu) / 16777215.0;
}

// 3D value noise out of one 2D texture fetch
float noise(vec3 x) {
  vec3 p = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  vec2 rg = textureLod(uNoise, (p.xy + vec2(37.0, 239.0) * p.z + f.xy + 0.5) / 256.0, 0.0).rg;
  return mix(rg.x, rg.y, f.z);
}

// A floor of heaped clouds whose towers reach past the horizon, and clear air above.
const float TOP = 3.7;
float density(vec3 p, int detail) {
  vec3 q = p + vec3(uDrift, 0.0, 0.0);
  float tower = noise(vec3(q.x * 0.21, 4.0, q.z * 0.21)) * 0.7 + noise(vec3(q.x * 0.47, 9.0, q.z * 0.47)) * 0.3;
  q = q * 1.15 - vec3(0.0, uTime * 0.03, 0.0);
  float f = 0.5 * noise(q); q = q * 2.02;
  f += 0.25 * noise(q); q = q * 2.03;
  f += 0.125 * noise(q); q = q * 2.01;
  f += 0.0625 * noise(q);
  if (detail > 0) { q = q * 2.02; f += 0.033 * noise(q); }
  float heap = (tower - 0.5) * 6.4 + (f - 0.48) * 4.4 - (p.y + 1.0 + uDeck) * 0.85;
  // a few loose ones higher up
  float loose = noise(vec3((p.x + uDrift) * 0.26 + 3.0, 17.0, p.z * 0.30));
  heap = max(heap, (loose - uLoose) * 8.0 + (f - 0.48) * 5.5 - abs(p.y - 2.75) * 1.7);
  return clamp(heap * 1.25, 0.0, 1.0);
}

// faint stars one cell wide, and a few brighter ones with short rays
float stars(ivec2 c) {
  float h = hashCell(c), k = hashCell(c + 4096);
  float v = step(0.9972, h) * (0.25 + 0.65 * k) * (0.7 + 0.3 * sin(uTime * (0.6 + 2.0 * k) + h * 6e4));
  const int BLOCK = 34;
  ivec2 b = c / BLOCK, at = c - b * BLOCK;
  float pick = hashCell(b + 913);
  if (pick > 0.52) {
    ivec2 o = abs(at - ivec2(4.0 + 26.0 * vec2(hashCell(b + 77), hashCell(b + 1301))));
    float tw = 0.75 + 0.25 * sin(uTime * (0.5 + pick) + pick * 90.0);
    if (o.x + o.y == 0) v = max(v, tw);
    else if (o.x + o.y == 1 && pick > 0.8) v = max(v, 0.55 * tw);
  }
  return v;
}

void main() {
  vec2 cell = floor(gl_FragCoord.xy);
  vec2 uv = (cell + 0.5) / uGrid;
  uv.y = 1.0 - uv.y;                                           // y up
  vec2 s = (uv - 0.5) * vec2(max(uGrid.x / uGrid.y, 0.9), 1.0) * 2.0;

  float pitch = -0.17 - uLook.y * 0.03, yaw = uLook.x * 0.05;
  vec3 rd = normalize(vec3(s.x, s.y, -2.1));
  rd.yz = mat2(cos(pitch), -sin(pitch), sin(pitch), cos(pitch)) * rd.yz;
  rd.xz = mat2(cos(yaw), sin(yaw), -sin(yaw), cos(yaw)) * rd.xz;
  vec3 ro = vec3(0.0, 0.35, -uFly);

  float sum = 0.0, alpha = 0.0;
  float t = 3.2 + 0.3 * bayer8(cell + 3.0);
  if (ro.y + rd.y * t > TOP && rd.y > 0.0) t = 1e3;
  for (int i = 0; i < 64; i++) {
    if (alpha > 0.97 || t > 30.0) break;
    vec3 p = ro + rd * t;
    if (p.y > TOP && rd.y > 0.0) break;
    float d = density(p, t < 14.0 ? 1 : 0);
    if (d > 0.01) {
      float lit = clamp((d - density(p + uSunDir * 0.45, 0)) * 0.80 + 0.36, 0.0, 1.0);
      lit += (1.0 - d) * 0.34 * uGlow;                         // thin edges let the low sun through
      float a = min(d * 0.9, 1.0) * (1.0 - alpha);
      sum += lit * a;
      alpha += a * exp(-0.0008 * t * t);                       // far ones fade into the haze
    }
    t += max(0.09, 0.028 * t) * (d > 0.01 ? 1.0 : 1.7);
  }

  // three choices per cell, each dithered: which sky colour, whether there is cloud
  // in front of it, and which cloud colour
  float th = bayer8(cell);
  float away = length((s - vec2(-0.75, -0.55)) * vec2(0.55, 1.0));
  float q = 1.0 - smoothstep(uSpan.x, uSpan.y, rd.y) + 0.22 * uGlow * exp(-away * away * 2.2);
  vec3 col = uSky[int(clamp(floor(q * 5.0 + th * 0.98), 0.0, 5.0))];

  if (uNight > 0.0) {
    col = mix(col, vec3(1.0, 0.97, 0.95), stars(ivec2(cell)) * uNight * smoothstep(0.02, 0.22, rd.y));
    // a thin crescent, lit from below where the sun went down
    vec2 m = cell - floor(uMoon * uGrid);
    float R = 12.0;
    float far = length(m);
    if (far < R && length(m + vec2(4.6, 3.4)) > R * 0.99) col = mix(col, vec3(1.0, 0.965, 0.90), smoothstep(0.1, 0.7, uNight));
    else if (exp(-far * far / 420.0) * 0.32 * uNight > th + 0.02) col = mix(col, vec3(1.0, 0.86, 0.90), 0.28);
  }

  if (alpha > bayer8(cell + vec2(3.0, 5.0)) * 0.94 + 0.03) {
    int i = int(clamp(floor(sum / max(alpha, 0.05) * 5.0 + th * 0.98), 0.0, 5.0));
    col = smoothstep(-0.10, 0.34, rd.y) > bayer8(cell + vec2(5.0, 2.0)) ? uHigh[i] : uLow[i];
  }
  outColor = vec4(col, 1.0);
}
`

// Pass 2: colour the light, then draw orbits and planets at full resolution.
export const FRAG = `#version 300 es
precision highp float;
out vec4 outColor;

uniform vec2  uRes;      // canvas size, CSS px
uniform vec2  uSun;      // sun centre, CSS px
uniform float uSunR;
uniform vec2  uTilt;     // sin, cos of the camera's elevation over the orbital plane
uniform float uDist;     // camera distance (perspective)
uniform float uTime;
uniform float uIgnite;   // 0..1 the sun lighting up on load
uniform float uOrbit[8];
uniform vec4  uBody[8];  // screen x, y, radius, orbit angle
uniform vec2  uPlane[8]; // position on the orbital plane
uniform float uScale;    // device px per CSS px
uniform float uCell;     // dither cell, device px
uniform float uSkyCell;  // dither cell of the sky, device px
uniform float uSpace;    // 0 = only sky, 1 = only space, between = the jump
uniform float uHole;     // radius of the opening into space, CSS px
uniform float uSmear;    // how far the sky is pulled out into lines
uniform vec3  uTint[8];  // orbit line colour
uniform float uAxis[8];  // axial tilt
uniform float uSpin[8];  // rotation, in turns
uniform sampler2D uLight; // the light pass
uniform sampler2D uSky;   // the sky pass
uniform sampler2D uTex;  // 9 stacked strips: 8 surfaces + Earth's clouds (index 3)

const float TAU = 6.2831853;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// integer hash for the stars: no visible grid
float hashCell(ivec2 c) {
  uint h = uint(c.x) * 374761393u + uint(c.y) * 668265263u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  h = h ^ (h >> 16u);
  return float(h & 0xffffffu) / 16777215.0;
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}

float sunRadius() { return uSunR * (0.82 + 0.18 * uIgnite); }

// black -> ember -> orange -> gold -> white-hot (same ramp as BlackHole.jsx)
vec3 heat(float x) {
  vec3 c1 = vec3(0.38, 0.06, 0.01), c2 = vec3(0.93, 0.33, 0.05), c3 = vec3(1.00, 0.70, 0.28), c4 = vec3(1.00, 0.95, 0.84);
  x = clamp(x, 0.0, 1.0) * 4.0;
  if (x < 1.0) return mix(vec3(0.0), c1, x);
  if (x < 2.0) return mix(c1, c2, x - 1.0);
  if (x < 3.0) return mix(c2, c3, x - 2.0);
  return mix(c3, c4, x - 3.0);
}

// screen offset from the sun -> point on the orbital plane; false above the horizon
bool toPlane(vec2 s, out vec2 pl) {
  float den = uTilt.x * uDist + s.y * uTilt.y;
  if (den < uTilt.x * uDist * 0.12) return false;
  float z = s.y * uDist / den;
  pl = vec2(s.x * (uDist - z * uTilt.y) / uDist, z);
  return true;
}

vec4 strip(float row, vec2 uv) {
  return texture(uTex, vec2(uv.x, (row + clamp(uv.y, 0.012, 0.988)) / 9.0));
}

// the sky, pulled toward the edges of the screen as we accelerate
vec3 skyAt(vec2 px) {
  vec2 v = px - uSun;
  float lane = hashCell(ivec2(int(floor((atan(v.y, v.x) / TAU + 0.5) * 420.0)), 7));
  vec2 from = uSun + v / (1.0 + uSmear * (0.35 + lane));
  return texelFetch(uSky, ivec2(clamp(from, vec2(0.0), uRes - 1.0) * uScale / uSkyCell), 0).rgb;
}
// star lines: deep blue -> cyan -> white
vec3 warpColor(float x) {
  return x < 0.5 ? mix(vec3(0.0), vec3(0.16, 0.42, 0.95), x * 2.0) : mix(vec3(0.16, 0.42, 0.95), vec3(0.90, 0.97, 1.0), x * 2.0 - 1.0);
}

void main() {
  vec2 dev = vec2(gl_FragCoord.x, uRes.y * uScale - gl_FragCoord.y);
  vec2 px = dev / uScale;
  if (uSpace <= 0.0) { outColor = vec4(texelFetch(uSky, ivec2(dev / uSkyCell), 0).rgb, 1.0); return; }

  // still inside the sky, outside the opening
  float rimGlow = 0.0;
  if (uSpace < 1.0) {
    vec2 c = (floor(dev / uSkyCell) + 0.5) * uSkyCell / uScale;
    vec2 v = c - uSun;
    float lane = hashCell(ivec2(int(floor((atan(v.y, v.x) / TAU + 0.5) * 420.0)), 31));
    float out_ = length(v) - uHole * (0.55 + 0.9 * lane);
    if (out_ > 0.0) {
      vec3 sky = skyAt(c);
      float hot = exp(-out_ / (40.0 + uHole * 0.35)) * smoothstep(0.0, 60.0, uHole);
      outColor = vec4(mix(sky, vec3(1.0), hot * 0.85), 1.0);
      return;
    }
    rimGlow = exp(out_ / (30.0 + uHole * 0.12));
  }

  vec2 s = px - uSun;
  float R = sunRadius();

  vec4 light = texelFetch(uLight, ivec2(dev / uCell), 0);
  float lv = light.r;
  vec3 col = heat(lv);
  if (uSpace < 1.0) col = max(col, max(warpColor(light.b), vec3(0.10, 0.30, 0.85) * rimGlow));
  else col = max(col, vec3(0.82, 0.88, 1.0) * light.b);

  // ---- orbits: each line is brightest where the planet has just been
  vec2 fp = vec2(0.0);
  bool above = toPlane(s, fp);
  float r = length(fp);
  float aa = clamp(fwidth(r), 1e-3, 40.0);                   // outside the branch, or it is undefined at the sun's edge
  if (above && length(s) > R) {
    float ang = atan(-fp.y, fp.x);
    for (int i = 0; i < 8; i++) {
      float line = 1.0 - smoothstep(0.35, 1.25, abs(r - uOrbit[i]) / aa);
      if (line <= 0.0) continue;
      float behind = mod(uBody[i].w - ang, TAU) / TAU;
      float a = line * (0.13 + 0.62 * exp(-behind * 5.0)) * uIgnite;
      col += uTint[i] * a;
    }
  }

  // ---- planets
  for (int i = 0; i < 8; i++) {
    float rad = uBody[i].z;
    vec2 q = (px - uBody[i].xy) / rad;
    q.y = -q.y;                                              // y up from here on
    float ext = i == 5 ? 2.45 : 1.15;
    if (abs(q.x) > ext || abs(q.y) > ext) continue;
    if (uPlane[i].y < 0.0 && length(s) < R) continue;        // behind the sun

    // sunlight direction in view space, nudged toward us so near planets aren't pure silhouettes
    vec2 P = uPlane[i] / uOrbit[i];
    vec3 l = normalize(vec3(-P.x, P.y * uTilt.x, -P.y * uTilt.y + 0.42));

    // planet axis in view space
    float ca = cos(uAxis[i]), sa = sin(uAxis[i]);
    vec3 ax = vec3(sa, ca * uTilt.y, ca * uTilt.x);
    vec3 ex = normalize(cross(ax, vec3(0.0, -uTilt.x, uTilt.y)));
    vec3 ez = cross(ex, ax);

    float rr = length(q);
    float edge = 1.0 / rad / uScale;
    float cov = 1.0 - smoothstep(1.0 - edge, 1.0 + edge, rr);

    // Saturn's rings
    float ringA = 0.0, ringFront = 0.0;
    vec3 ringC = vec3(0.0);
    if (i == 5) {
      float z = -(ax.x * q.x + ax.y * q.y) / ax.z;
      vec3 rp = vec3(q, z);
      float rho = length(rp);
      float body = smoothstep(1.24, 1.30, rho) * (1.0 - smoothstep(2.22, 2.30, rho));
      float cassini = 1.0 - 0.9 * smoothstep(1.92, 1.96, rho) * (1.0 - smoothstep(2.00, 2.05, rho));
      float grain = 0.62 + 0.38 * noise(vec2(rho * 22.0, 3.0));
      ringA = body * cassini * grain * (rho < 1.52 ? 0.5 : 0.92);
      float back = dot(rp, l);
      float shade = back < 0.0 && length(rp - l * back) < 1.0 ? 0.1 : 1.0;
      ringC = vec3(0.93, 0.82, 0.62) * shade;
      ringFront = z > 0.0 ? 1.0 : 0.0;
      if (ringFront < 0.5) col = mix(col, ringC, ringA * uIgnite);
    }

    if (cov > 0.0) {
      vec3 n = vec3(q, sqrt(max(1.0 - rr * rr, 0.0)));
      vec3 o = vec3(dot(n, ex), dot(n, ax), dot(n, ez));
      vec2 uv = vec2(atan(o.x, o.z) / TAU + uSpin[i], 0.5 - asin(clamp(o.y, -1.0, 1.0)) / 3.14159);
      float row = i < 3 ? float(i) : float(i + 1);
      vec3 surf = strip(row, uv).rgb;
      if (i == 2) { vec4 c = strip(3.0, uv + vec2(uTime * 0.004, 0.0)); surf = mix(surf, vec3(1.0), c.a); }
      surf = pow(surf, vec3(1.25)) * 1.25;

      float nl = dot(n, l);
      float lit = smoothstep(-0.10, 0.75, nl);
      float rim = pow(1.0 - n.z, 2.6);
      vec3 pc = surf * (0.045 + 1.12 * lit) * vec3(1.0, 0.965, 0.91);
      pc += uTint[i] * rim * (0.08 + 0.75 * smoothstep(-0.2, 0.6, nl));
      col = mix(col, pc, cov * uIgnite);
    }
    if (ringFront > 0.5) col = mix(col, ringC, ringA * uIgnite);
  }

  outColor = vec4(col, 1.0);
}
`
