/** A Mediterranean passenger boat, white with a blue band and a cloth roof, built from its lines. Metres; bow towards +x. */

type Color = [number, number, number];
const WHITE: Color = [0.95, 0.94, 0.9], BLUE: Color = [0.1, 0.33, 0.55], DEEP: Color = [0.09, 0.2, 0.32], WOOD: Color = [0.62, 0.42, 0.25],
  PALE: Color = [0.76, 0.6, 0.42], CLOTH: Color = [0.96, 0.92, 0.84], METAL: Color = [0.7, 0.72, 0.74], DARK: Color = [0.13, 0.14, 0.16];

const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function buildBoat() {
  const place: number[] = [], normal: number[] = [], paint: number[] = [], index: number[] = [];

  /** A smooth surface from a grid of points. */
  const grid = (across: number, down: number, at: (u: number, v: number) => number[], colour: (u: number, v: number) => Color, cloth = 0) => {
    const first = place.length / 3, points: number[][] = [];
    for (let i = 0; i <= across; i++) for (let j = 0; j <= down; j++) points.push(at(i / across, j / down));
    const get = (i: number, j: number) => points[Math.min(across, Math.max(0, i)) * (down + 1) + Math.min(down, Math.max(0, j))];
    for (let i = 0; i <= across; i++) for (let j = 0; j <= down; j++) {
      const a = get(i + 1, j), b = get(i - 1, j), c = get(i, j + 1), d = get(i, j - 1);
      const x = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], y = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
      const n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], size = Math.hypot(...n) || 1;
      place.push(...get(i, j)); normal.push(n[0] / size, n[1] / size, n[2] / size); paint.push(...colour(i / across, j / down), cloth);
    }
    for (let i = 0; i < across; i++) for (let j = 0; j < down; j++) {
      const k = first + i * (down + 1) + j;
      index.push(k, k + 1, k + down + 1, k + 1, k + down + 2, k + down + 1);
    }
  };
  const box = (c: number[], s: number[], colour: Color) => {
    for (const [a, b, n] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) for (const side of [-1, 1]) {
      grid(1, 1, (u, v) => { const p = [0, 0, 0]; p[a] = c[a] + (u - 0.5) * s[a]; p[b] = c[b] + (v - 0.5) * s[b]; p[n] = c[n] + (side * s[n]) / 2; return p; }, () => colour);
    }
  };
  const tube = (from: number[], to: number[], radius: number, colour: Color) => {
    const d = to.map((x, i) => x - from[i]), size = Math.hypot(...d), z = d.map((x) => x / size);
    const x = Math.abs(z[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let a = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]; const l = Math.hypot(...a); a = a.map((q) => q / l);
    const b = [z[1] * a[2] - z[2] * a[1], z[2] * a[0] - z[0] * a[2], z[0] * a[1] - z[1] * a[0]];
    grid(8, 1, (u, v) => { const t = u * Math.PI * 2; return from.map((p, i) => p + d[i] * v + (a[i] * Math.cos(t) + b[i] * Math.sin(t)) * radius); }, () => colour);
  };
  const ball = (c: number[], s: number[], colour: Color) =>
    grid(10, 7, (u, v) => { const a = u * Math.PI * 2, b = v * Math.PI; return [c[0] + Math.sin(b) * Math.cos(a) * s[0], c[1] + Math.cos(b) * s[1], c[2] + Math.sin(b) * Math.sin(a) * s[2]]; }, () => colour);

  /* Hull: half width, top and keel along the length. */
  const LONG = 9.6;
  const half = (u: number) => 1.5 * (1 - Math.pow(Math.max(0, (u - 0.42) / 0.58), 2.5)) * (0.74 + 0.26 * step(0, 0.38, u));
  const top = (u: number) => 0.78 + 0.62 * Math.pow(u, 2.4) + 0.14 * Math.pow(1 - u, 2);
  const keel = (u: number) => -0.42 + 0.75 * Math.pow(step(0.78, 1, u), 1.6);
  const along = (u: number, v: number) => (u - 0.5) * LONG + v * 1.0 * step(0.72, 1, u) - v * 0.12 * step(0.1, 0, u);
  const wide = (u: number, v: number) => half(u) * Math.pow(v, 0.34 + 0.55 * u * u);
  const side = (sign: number, inset: number) => (u: number, v: number) => {
    const b = Math.max(0, wide(u, v) - inset);
    return [along(u, v) - (inset ? 0.05 : 0), keel(u) + (top(u) - keel(u)) * v, sign * b];
  };
  const hull = (_: number, v: number): Color => (v < 0.36 ? DEEP : v > 0.8 && v < 0.93 ? BLUE : v >= 0.95 ? WOOD : WHITE);
  for (const sign of [-1, 1]) {
    grid(40, 26, side(sign, 0), hull);
    grid(40, 8, (u, v) => side(sign, 0.12)(u, 0.62 + v * 0.38), () => PALE);
    // The rail
    grid(40, 3, (u, v) => { const p = side(sign, 0)(u, 1), t = v * Math.PI; return [p[0], p[1] + 0.05 * Math.sin(t) + 0.01, p[2] - sign * (0.09 * v * (half(u) > 0.1 ? 1 : 0)) + sign * 0.03 * Math.sin(t)]; }, () => WOOD);
    // A line of rubber under the band
    grid(40, 2, (u, v) => { const p = side(sign, 0)(u, 0.76 + v * 0.03); return [p[0], p[1], p[2] + sign * 0.035 * Math.sin(v * Math.PI)]; }, () => DARK);
  }
  grid(8, 14, (u, v) => { const b = wide(0, v); return [along(0, v), keel(0) + (top(0) - keel(0)) * v, (u * 2 - 1) * b]; }, (_, v) => hull(0, v)); // stern
  grid(26, 4, (u, v) => { const t = 0.03 + u * 0.84, b = Math.max(0, wide(t, 0.55) - 0.12); return [along(t, 0.55), 0.16 + 0.1 * u, (v * 2 - 1) * b]; }, () => WOOD); // floor
  grid(12, 4, (u, v) => { const t = 0.74 + u * 0.25, b = Math.max(0, wide(t, 0.96) - 0.04); return [along(t, 0.96), top(t) - 0.05 + 0.05 * (1 - Math.pow(v * 2 - 1, 2)), (v * 2 - 1) * b]; }, () => PALE); // fore deck

  /* Benches along the sides, wheel stand, engine. */
  for (const sign of [-1, 1]) { box([-1.2, 0.5, sign * 0.9], [4, 0.09, 0.34], PALE); box([-1.2, 0.33, sign * 0.76], [3.9, 0.3, 0.05], WHITE); }
  box([1.75, 0.72, 0], [0.5, 0.95, 0.85], WHITE); box([1.82, 1.24, 0], [0.3, 0.08, 0.9], WOOD);
  grid(6, 3, (u, v) => [2.02 - v * 0.12, 1.26 + v * 0.42, (u - 0.5) * 0.95], () => [0.55, 0.72, 0.78]);
  box([-4.72, 0.98, 0], [0.42, 0.55, 0.36], DARK); box([-4.78, 0.35, 0], [0.18, 0.9, 0.14], METAL);

  /* Cloth roof on its poles. */
  const roof = { from: -3.9, to: 1.5, half: 1.28, height: 2.36 };
  for (const x of [roof.from + 0.15, -1.2, roof.to - 0.12]) for (const sign of [-1, 1]) tube([x, 0.75, sign * 1.27], [x, roof.height, sign * 1.2], 0.028, METAL);
  const arch = (u: number, v: number, lift: number) => {
    const z = v * 2 - 1, wave = 0.018 * Math.sin(u * 19) * Math.sin(v * 9);
    return [roof.from + (roof.to - roof.from) * u, roof.height + lift + 0.24 * (1 - z * z) - 0.035 * Math.sin(u * Math.PI * 2) ** 2 + wave, z * roof.half];
  };
  grid(26, 14, (u, v) => arch(u, v, 0.02), () => CLOTH, 1);
  for (const sign of [-1, 1]) grid(30, 2, (u, v) => { const p = arch(u, sign < 0 ? 0 : 1, 0.02); return [p[0], p[1] - v * (0.17 + 0.025 * Math.sin(u * 60)), p[2] + sign * 0.02 * v]; }, (_, v) => (v > 0.6 ? BLUE : CLOTH), 1);
  tube([-4.3, 0.95, 0.75], [-4.75, 2.1, 0.8], 0.018, METAL);

  /* People under the roof, small and simple: they are seen from far away. */
  const SKIN: Color = [0.62, 0.42, 0.31];
  const people: [number, number, Color, Color][] = [
    [-3.1, 0.9, [0.86, 0.36, 0.33], [0.16, 0.1, 0.08]], [-2.3, 0.9, [0.93, 0.92, 0.88], [0.09, 0.07, 0.06]], [-1.0, 0.9, [0.24, 0.42, 0.58], [0.3, 0.19, 0.11]],
    [-2.7, -0.9, [0.95, 0.83, 0.55], [0.1, 0.08, 0.07]], [-1.4, -0.9, [0.35, 0.55, 0.5], [0.85, 0.79, 0.64]], [-0.4, -0.9, [0.92, 0.9, 0.87], [0.12, 0.09, 0.08]],
  ];
  for (const [x, z, shirt, hair] of people) {
    ball([x, 0.86, z], [0.19, 0.34, 0.21], shirt); ball([x, 1.34, z], [0.105, 0.135, 0.105], SKIN); ball([x - 0.02, 1.4, z], [0.118, 0.115, 0.118], hair);
    ball([x, 0.6, z * 0.74], [0.15, 0.1, 0.3], [0.32, 0.36, 0.42]);
  }
  ball([1.18, 1.2, 0], [0.2, 0.42, 0.24], [0.94, 0.93, 0.9]); ball([1.2, 1.78, 0], [0.11, 0.14, 0.11], SKIN); ball([1.19, 1.86, 0], [0.13, 0.08, 0.13], CLOTH); box([1.18, 0.6, 0], [0.22, 0.8, 0.3], DEEP);

  return { place: new Float32Array(place), normal: new Float32Array(normal), paint: new Float32Array(paint), index: new Uint16Array(index) };
}
