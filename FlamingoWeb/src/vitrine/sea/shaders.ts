/*
 * The sea of the page for clients. One ray per pixel meets the sky, the water or the sand; the
 * boat is then drawn on the same water, with the same camera and the same light.
 * Metres; x to the right, y up, z towards the open sea. The beach is near z = 0.
 */

export const SCREEN = `#version 300 es
in vec2 at;
void main() { gl_Position = vec4(at, 0., 1.); }`;

/** Shared by the water and the boat: the swell offshore. sea.ts computes the same one for the boat. */
const LIGHT = `
uniform float uTime, uEvening;
const vec3 SUN_DAY = vec3(1.0, .90, .70), SUN_EVE = vec3(1.0, .58, .28);
vec3 sunColor() { return mix(SUN_DAY, SUN_EVE, uEvening); }
/* The sky is a photograph: only what is brighter than white is bent. */
vec3 expose(vec3 c) { c = mix(c, .8 + .2 * (1. - exp(-(c - .8) / .2)), step(.8, c)); return pow(max(c, 0.), vec3(1. / 2.2)); }`;

export const SEA = `#version 300 es
precision highp float;
out vec4 color;
uniform vec2 uSize;
uniform vec4 uCamera;      // height, z, tangent of the pitch, tangent of half the vertical field
uniform float uSkyTurn, uSkyWide;
uniform vec3 uSun;
uniform vec4 uBoat;        // x, z, heading (x, z)
uniform float uWake, uSteps;
uniform sampler2D uSkyDay, uSkyEve, uSand, uGrain, uFoam, uRipple, uMirror, uChance;
${LIGHT}

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
/* One reading gives the four corners: see sea.ts. */
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  vec4 c = texelFetch(uChance, ivec2(i) & 255, 0);
  return mix(mix(c.r, c.g, f.x), mix(c.b, c.a, f.x), f.y);
}
vec3 linear(vec3 c) { return pow(c, vec3(2.2)); }

vec3 skyAt(vec3 d, float blur) {
  float turn = atan(d.x, d.z) + uSkyTurn;
  vec2 uv = vec2(.5 + turn / uSkyWide, clamp(asin(clamp(d.y, 0., 1.)) / .8727, .004, .996));
  uv.x = 1. - abs(1. - mod(uv.x, 2.)); // mirrored outside the photograph
  vec3 day = linear(textureLod(uSkyDay, uv, blur).rgb), eve = linear(textureLod(uSkyEve, uv, blur).rgb);
  return mix(day, eve * vec3(1.02, .93, .84), uEvening);
}

vec3 sky(vec3 d) { return skyAt(d, 0.); }

/* ---- waves ---- */
float shoreAt(float x) { return 8.2 + 1.9 * (noise(vec2(x * .045, 3.)) - .5) + .7 * (noise(vec2(x * .17, 9.)) - .5); }

/* Offshore: long and calm. The same three waves carry the boat. */
float roll(vec2 p) {
  return .085 * sin(dot(p, vec2(.10, .43)) + uTime * 1.25) + .055 * sin(dot(p, vec2(-.31, .52)) + uTime * 1.6 + 1.3) + .03 * sin(dot(p, vec2(.74, .61)) + uTime * 2.3 + 4.);
}
/* Waves counted from the shore: they come closer together where it is shallow. */
float cycles(float x, float s) {
  return s / 12.5 + .75 * (1. - exp(-max(s, 0.) / 7.)) + uTime / 6.4
    + .95 * noise(vec2(x * .035, uTime * .02)) + .30 * noise(vec2(x * .13, uTime * .05 + 7.)) + .012 * x;
}
/* No two waves are alike, nor the same from one end to the other. */
float strength(float x, float n) { return .22 + .95 * noise(vec2(x * .06 + n * 5.7, n * 2.13)) + .35 * noise(vec2(x * .21 + n * 3.1, n * 1.7)); }

struct Wave { float height, phase, number, power; };
Wave wave(float x, float s) {
  Wave w; float c = cycles(x, s); w.number = floor(c); w.phase = fract(c);
  w.power = strength(x, w.number);
  float near = 1. - smoothstep(9., 34., s);
  float steep = smoothstep(0., .17, w.phase) * pow(1. - smoothstep(.13, 1., w.phase), 1.7);
  float soft = .5 - .5 * cos(6.2832 * w.phase);
  float size = (.07 + .52 * exp(-pow((s - 6.5) / 7.5, 2.))) * smoothstep(-.3, 3.8, s) * near;
  w.height = size * w.power * mix(soft, steep, smoothstep(26., 8., s));
  return w;
}
float surface(vec2 p) {
  if (p.y > 44.) return roll(p);
  float s = p.y - shoreAt(p.x); return wave(p.x, s).height + roll(p) * smoothstep(3., 26., s); }

/* ---- the edge of the water on the sand ---- */
struct Edge { float reach, peak, before, phase; };
Edge edgeAt(float x) {
  Edge e; float c = cycles(x, 0.), n = floor(c); e.phase = fract(c);
  float jag = .5 * noise(vec2(x * .9, n)) + .22 * noise(vec2(x * 3.1, n + 4.)) + .09 * noise(vec2(x * 9., n));
  e.peak = .55 + 2.5 * strength(x, n) * .62 + jag;
  float up = smoothstep(.02, .38, e.phase), down = smoothstep(.38, 1., e.phase);
  e.reach = e.peak * up * (1. - down);
  e.before = .55 + 2.5 * strength(x, n - 1.) * .62 + .5 * noise(vec2(x * .9, n - 1.));
  return e;
}

float lace(vec2 p, float cover, float fine) {
  vec3 a = texture(uFoam, p * .155).rgb, b = texture(uFoam, p.yx * .41 + .37).rgb;
  float web = mix(a.r, b.g, fine) * .72 + b.r * .28;
  float patches = a.b * .6 + b.b * .4;
  return smoothstep(1. - cover, 1.32 - cover * .72, web * .62 + patches * .55);
}

/* Foam of the thin sheet of water that climbs the sand. in_: metres past its edge, negative under it. */
float swash(vec2 p, float in_, Edge e) {
  float fresh = 1. - smoothstep(.30, .95, e.phase), film = 1. - smoothstep(-.07, .015, in_);
  float lip = film * exp(in_ / mix(.16, .30, fresh)) * (.55 + .6 * fresh);
  float web = film * (.30 + .42 * fresh) * (1. - .35 * smoothstep(0., 3., -in_));
  return clamp(lace(p * 1.5 + vec2(0., e.reach * .5), clamp(lip + web, 0., 1.), .55) * step(.02, lip + web) + lip * .5 * lace(p * 3.1, .8, .8), 0., 1.);
}

vec3 sandAt(vec2 p, float wet, out vec3 normal, float dist) {
  vec3 c = linear(texture(uSand, p * .31).rgb), far = linear(texture(uSand, p.yx * .083 + .3).rgb);
  c = mix(c, far, .35);
  vec3 g = texture(uGrain, p * .31).rgb, g2 = texture(uGrain, p * .11 + .2).rgb;
  float calm = 1. / (1. + dist * .09);
  normal = normalize(vec3((g.r - .5) * 1.1 * calm, 1., (g.g - .5) * 1.1 * calm + (g2.b - .5) * 1.5 * calm * (1. - wet)));
  c = c * vec3(3.45, 3.25, 2.95) * (.86 + .28 * noise(p * .5)); // dry sand is pale
  return mix(c, c * vec3(.60, .56, .52), wet);
}

/* What is left of the sand seen through the water. */
vec3 through(vec3 bed, float depth, float s) {
  vec3 pass = exp(-vec3(1.05, .145, .118) * depth * 2.1);
  vec3 body = mix(vec3(.012, .335, .365), vec3(.006, .088, .200), smoothstep(14., 150., s));
  return bed * pass + body * mix(vec3(1.), vec3(.62, .42, .47), uEvening) * (1. - pass.g * .92);
}

vec3 lightOnSand(vec3 c, vec3 n) {
  vec3 ambient = mix(vec3(.60, .70, .86), vec3(.42, .42, .55), uEvening);
  return c * (ambient * (.62 + .38 * n.y) + sunColor() * mix(1.25, .7, uEvening) * max(dot(n, normalize(uSun + vec3(0., .35, 0.))), 0.));
}

void main() {
  vec2 screen = (gl_FragCoord.xy / uSize) * 2. - 1.;
  float pitch = atan(uCamera.z), cp = cos(pitch), sp = sin(pitch);
  vec3 r = vec3(screen.x * uCamera.w * uSize.x / uSize.y, screen.y * uCamera.w, 1.);
  vec3 d = normalize(vec3(r.x, r.y * cp - sp, r.y * sp + cp));
  vec3 eye = vec3(0., uCamera.x, uCamera.y);
  vec3 horizon = sky(normalize(vec3(d.x, .012, d.z)));

  if (d.y > -.0006) {
    vec3 c = sky(d);
    float glow = max(dot(d, uSun), 0.);
    c += sunColor() * (pow(glow, 900.) * 1.6 + pow(glow, 60.) * .16) * mix(1., .55, uEvening);
    color = vec4(expose(c) + (hash(gl_FragCoord.xy * .013) - .5) / 170., 1.); return;
  }

  /* The slope of the beach first: is this pixel dry land? */
  float slope = .075;
  float tLand = (eye.y - (8.2 - eye.z) * slope) / max(-d.y - slope * d.z, 1e-4);
  vec3 land = eye + d * tLand;
  bool onLand = -d.y > slope * d.z && land.z - shoreAt(land.x) < 0.;

  vec3 result; float dist;
  if (onLand) {
    dist = tLand; vec2 p = land.xz; float s = p.y - shoreAt(p.x);
    Edge e = edgeAt(p.x);
    float inland = -s, in_ = inland - e.reach;
    float highest = max(e.phase < .38 ? e.reach : e.peak, e.before * (1. - .30 * e.phase));
    float wet = 1. - smoothstep(-.10, .55 + .5 * e.phase, inland - highest);
    float shine = wet * (1. - smoothstep(-.3, .9, inland - mix(e.reach, highest, .55)));
    vec3 n; vec3 c = lightOnSand(sandAt(p, wet, n, dist), n);
    float film = 1. - smoothstep(-.07, .015, in_);
    float grazing = pow(1. - max(-d.y, 0.), 5.);
    vec2 rip = texture(uRipple, p * .35 + vec2(0., uTime * .05)).rg - .5;
    vec3 flat_ = normalize(vec3(rip.x * .16 * film + (n.x) * .07, 1., rip.y * .16 * film + n.z * .07));
    vec3 mirror = sky(normalize(vec3(reflect(d, flat_).x, abs(reflect(d, flat_).y) + .02, reflect(d, flat_).z)));
    c = mix(c, through(c, clamp(-in_ * .035, 0., .12), 0.), film);
    c = mix(c, mirror, clamp((.05 + .95 * grazing) * max(film, shine * .85), 0., 1.) * .8);
    float spark = pow(max(dot(reflect(d, flat_), uSun), 0.), 260.);
    c += sunColor() * spark * 1.6 * max(film, shine);
    /* Foam: a thick lip while the water climbs, then lace that thins out, then a line left on the sand. */
    float left = (1. - film) * exp(-pow((inland - e.peak + .06) / .07, 2.)) * smoothstep(.38, .46, e.phase) * (1. - smoothstep(.55, 1., e.phase)) * .55;
    float foam = max(swash(p, in_, e), lace(p * 1.5, left, .55) * step(.02, left));
    float shade = (1. - smoothstep(0., .09, in_)) * smoothstep(-.02, .02, in_) * .25;
    c *= 1. - shade;
    vec3 white = mix(vec3(.93, .95, .95), vec3(.74, .60, .52), uEvening) * (.80 + .2 * texture(uFoam, p * 1.9).g);
    result = mix(c, white, foam * .93);
  } else {
    /* The first point where the ray goes under the waves. */
    float top = (eye.y - .95) / -d.y, base = eye.y / -d.y;
    float t = base;
    if (base < 62.) {
      float a = max(top, 0.), b = base * 1.12 + .3, last = a, gap = 1.;
      for (float i = 1.; i <= 24.; i++) {
        if (i > uSteps) break;
        float k = mix(a, b, i / uSteps); vec3 q = eye + d * k; float g = q.y - surface(q.xz);
        if (g < 0.) { t = mix(last, k, gap / (gap - g)); break; }
        last = k; gap = g; t = k;
      }
    }
    dist = t; vec3 q = eye + d * t; vec2 p = q.xz;
    float s = p.y - shoreAt(p.x), fade = 1. / (1. + dist * .012);
    Wave w = wave(p.x, s);
    float e1 = .10 + dist * .004;
    vec2 slope_ = vec2(0.);
    if (dist < 220.) slope_ = vec2(surface(p + vec2(e1, 0.)) - surface(p - vec2(e1, 0.)), surface(p + vec2(0., e1)) - surface(p - vec2(0., e1))) / (2. * e1);
    vec2 r1 = texture(uRipple, p * .052 + vec2(.004, .021) * uTime).rg - .5;
    vec2 r2 = texture(uRipple, p.yx * .137 + vec2(.036, -.011) * uTime).gr - .5;
    vec2 r3 = texture(uRipple, p * .43 + vec2(-.03, .075) * uTime).rg - .5;
    vec2 r4 = texture(uRipple, p * .0091 + vec2(.0008, .004) * uTime).rg - .5; // gusts, seen far away
    float gust = .55 + .9 * noise(p * .021 + uTime * .02);
    vec2 small = (r1 * .30 + r2 * .24 + r3 * .22) * gust + r4 * .20;
    slope_ += small;

    /* The boat pushes the water aside. */
    vec2 off = p - uBoat.xy; float along = dot(off, uBoat.zw), side = dot(off, vec2(-uBoat.w, uBoat.z));
    float behind = -along - 2.6, arm = 0., churn = 0.;
    if (behind > 0. && behind < 110.) {
      float spread = behind * .185 + 1.05, width = .30 + behind * .034;
      arm = exp(-pow((abs(side) - spread) / width, 2.)) * exp(-behind / 34.);
      churn = exp(-pow(side / (.75 + behind * .022), 2.)) * exp(-behind / 24.);
      slope_ += (vec2(-uBoat.w, uBoat.z) * sign(side) * arm * .42 + uBoat.zw * sin(behind * 1.7 - uTime * 2.) * churn * .16) * uWake;
    }
    float bow = exp(-pow((along - 3.6) / 1.5, 2.) - pow((abs(side) - 1.0) / .42, 2.));

    vec3 n = normalize(vec3(-slope_.x, 1., -slope_.y));
    float facing = max(dot(n, -d), 0.);
    float fresnel = .02 + .98 * pow(1. - facing, 5.);
    fresnel *= mix(1., .60, smoothstep(15., 160., dist)); // far waves show their faces, not their mirror

    /* Light through the water: sand in the shallows, turquoise, then the deep. */
    Edge e = edgeAt(p.x);
    float depth = max(s * .105 + w.height * .55, 0.) + clamp(e.reach * .035, .004, .12) + smoothstep(28., 120., s) * 5.;
    vec2 bent = p + d.xz / max(-d.y, .16) * depth * .35 + slope_ * depth * .6;
    vec3 sn; vec3 bed = lightOnSand(sandAt(bent, 1., sn, dist), vec3(0., 1., 0.));
    float ray = texture(uFoam, bent * .19 + r2 * .10 + uTime * .010).r * texture(uFoam, bent.yx * .23 - r1 * .1 - uTime * .013).r;
    bed *= .86 + 1.5 * ray * exp(-depth * .8) * smoothstep(.05, .5, depth);
    vec3 c = through(bed, depth, s + 26. * (noise(p * .012) - .5) * smoothstep(5., 40., s));
    /* The sun shines through the thin top of a wave. */
    float crest = smoothstep(.16, .52, w.height) * (1. - smoothstep(.10, .30, w.phase));
    c += vec3(.02, .30, .26) * crest * mix(.75, .3, uEvening) * max(dot(normalize(vec3(d.x, 0., d.z)), normalize(vec3(uSun.x, 0., uSun.z))), 0.);
    c *= 1. - .30 * smoothstep(.05, .0, w.phase) * smoothstep(.10, .4, w.power * .3) * exp(-pow((s - 6.) / 7., 2.));

    vec3 up = reflect(d, n); up.y = abs(up.y) + .015;
    vec3 seen = skyAt(normalize(up), 4.6); // small ripples blur what they mirror
    vec4 twin = texture(uMirror, gl_FragCoord.xy / uSize + vec2(small.x * .10, small.y * .16) / (1. + dist * .02));
    seen = mix(seen, twin.rgb / max(twin.a, .001), clamp(twin.a, 0., 1.) * .92);
    fresnel = mix(fresnel, max(fresnel, .55), twin.a * .8);
    c = mix(c, seen, clamp(fresnel, 0., 1.));
    /* Its shadow, thrown towards us since the sun is in front. */
    vec2 low = off + normalize(uSun.xz) * 1.5; float a2 = dot(low, uBoat.zw) / 5.4, b2 = dot(low, vec2(-uBoat.w, uBoat.z)) / 2.5;
    c *= 1. - .48 * exp(-(a2 * a2 * a2 * a2 + b2 * b2 * 1.6));

    /* The sun on the water: a path of sparks up to the horizon. */
    vec3 mid = normalize(uSun - d);
    vec3 fast = normalize(vec3(-slope_.x * 1.15 - r3.x * .12, 1., -slope_.y * 1.15 - r3.y * .12));
    float tight = mix(520., 120., smoothstep(4., 90., dist));
    float glint = pow(max(dot(fast, mid), 0.), tight);
    vec2 cell = vec2(p.x, p.y) * mix(3.4, .55, smoothstep(5., 80., dist));
    float twinkle = smoothstep(.62, 1., noise(cell + r1 * 3. + uTime * vec2(.9, 1.6)) * .62 + noise(cell * 2.3 - uTime * vec2(1.7, .8)) * .52);
    c += sunColor() * glint * (.55 + 5. * twinkle) * mix(1., .75, uEvening) * smoothstep(0., .06, uSun.y);
    float road = exp(-pow((atan(d.x, d.z) - atan(uSun.x, uSun.z)) / mix(.16, .10, uEvening), 2.));
    c += sunColor() * road * twinkle * .34 * smoothstep(20., 120., dist);

    /* Foam where the waves break, and the lace they leave behind them. */
    float surf = smoothstep(-.6, .7, s) * (1. - smoothstep(6.5, 12.5, s));
    float ragged = noise(vec2(p.x * .55 + w.number * 7., s * .35 - uTime * .5)) - .5;
    float broken = smoothstep(.62, 1.05, w.power + ragged * .55 + (1. - smoothstep(1.5, 8., s)) * .55);
    float front = smoothstep(.0, .045, w.phase + ragged * .03) * (1. - smoothstep(.10, .27, w.phase + ragged * .10));
    float trail = smoothstep(.10, .24, w.phase) * pow(1. - smoothstep(.2, 1., w.phase), 1.3);
    vec2 drift = vec2(p.x + .25 * r1.x, s + uTime * .22 + .3 * r1.y);
    float cover = surf * broken * (front * .86 + trail * .56) + surf * .16 * (1. - smoothstep(0., 5., s));
    float foam = lace(drift * vec2(.9, 1.25), clamp(cover, 0., 1.), .35) * step(.015, cover);
    foam = max(foam, front * front * surf * broken * lace(drift * 2.2, .74, .7));
    foam = mix(swash(p, -s - e.reach, e), foam, smoothstep(.1, 2.2, s)); // the same sheet on both sides of the line
    float caps = smoothstep(.80, .95, noise(p * vec2(.10, .30) + uTime * vec2(.05, .16)) ) * smoothstep(35., 70., s) * (1. - smoothstep(130., 260., dist));
    foam = max(foam, caps * .35 * lace(p * .8, .55, .6));
    foam = max(foam, clamp(lace(p * .9 + uTime * .05, clamp((arm * .62 + churn * .95) * uWake, 0., 1.), .7) * step(.02, (arm + churn) * uWake) + bow * uWake * .85 * lace(p * 2., .85, .8), 0., 1.));
    vec3 white = mix(vec3(.93, .96, .97), vec3(.72, .58, .50), uEvening) * (.70 + .22 * texture(uFoam, p * .8).g + .16 * (1. - front));
    c = mix(c, white, foam * .92);
    /* The last centimetres melt into the wet sand. */
    result = c;
  }
  result = mix(result, horizon, (1. - exp(-pow(dist / 1500., 1.1))) * .93 + .0);
  color = vec4(expose(result), 1.);
}`;

export const BOAT_VERTEX = `#version 300 es
in vec3 place; in vec3 normal; in vec4 paint;
uniform vec4 uCamera, uBoat; uniform vec2 uSize; uniform vec4 uFloat; // height, pitch, roll, mirror
out vec3 vNormal, vPlace; out vec4 vPaint;
void main() {
  float cp = cos(uFloat.y), sp = sin(uFloat.y), cr = cos(uFloat.z), sr = sin(uFloat.z);
  mat3 tilt = mat3(cp, sp, 0., -sp, cp, 0., 0., 0., 1.) * mat3(1., 0., 0., 0., cr, sr, 0., -sr, cr);
  vec3 p = tilt * place, n = tilt * normal;
  mat3 turn = mat3(uBoat.z, 0., uBoat.w, 0., 1., 0., -uBoat.w, 0., uBoat.z);
  p = turn * p; n = turn * n; p.y += uFloat.x;
  vPlace = vec3(uBoat.x + p.x, p.y, uBoat.y + p.z); vNormal = n; vPaint = paint;
  vec3 w = vPlace; w.y *= uFloat.w;
  float pitch = atan(uCamera.z), c = cos(pitch), s = sin(pitch);
  vec3 v = w - vec3(0., uCamera.x, uCamera.y);
  float y = v.y * c + v.z * s, z = -v.y * s + v.z * c;
  gl_Position = vec4(v.x / (uCamera.w * uSize.x / uSize.y), y / uCamera.w, (z * 1.002 - 2.), z);
}`;

export const BOAT_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vNormal, vPlace; in vec4 vPaint; out vec4 color;
uniform vec3 uSun, uHaze; uniform vec4 uCamera, uFloat; uniform float uWater;
${LIGHT}
void main() {
  if (vPlace.y < uWater) discard;
  vec3 eye = vec3(0., uCamera.x, uCamera.y), look = normalize(vPlace - eye), n = normalize(vNormal);
  if (dot(n, look) > 0.) n = -n;
  vec3 paint = pow(vPaint.rgb, vec3(2.2));
  vec3 above = mix(vec3(.50, .64, .86), vec3(.42, .42, .54), uEvening), below = mix(vec3(.16, .34, .36), vec3(.24, .20, .20), uEvening);
  vec3 light = mix(below, above, n.y * .5 + .5) * .95;
  vec3 sun = normalize(uSun + vec3(0., .25, 0.));
  float lit = max(dot(n, sun), 0.);
  /* Cloth lets some light through. */
  lit = max(lit, vPaint.a * .55 * max(-dot(n, sun), 0.));
  light += sunColor() * lit * mix(1.5, 1.05, uEvening);
  /* Light thrown up by the water. */
  light += vec3(.10, .17, .16) * (1. - uEvening * .5) * max(.35 - n.y, 0.) * (.7 + .5 * sin(vPlace.x * 5. + uTime * 3.) * sin(vPlace.y * 7. - uTime * 2.));
  vec3 c = paint * light;
  float shine = pow(max(dot(reflect(look, n), uSun), 0.), 40.);
  c += sunColor() * shine * .35;
  c *= mix(.55, 1., smoothstep(uWater, uWater + .22, vPlace.y)); // the wet line of the hull
  float dist = length(vPlace - eye);
  c = mix(c, uHaze, (1. - exp(-pow(dist / 1500., 1.1))) * .93);
  color = uFloat.w < 0. ? vec4(c, 1.) : vec4(expose(c), 1.);
}`;
