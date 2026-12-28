import { buildBoat } from './boat';
import { BOAT_FRAGMENT, BOAT_VERTEX, SCREEN, SEA } from './shaders';

const IMAGES = ['ciel-jour', 'ciel-soir', 'sable', 'sable-relief', 'ecume', 'eau'] as const;
const NAMES = ['uSkyDay', 'uSkyEve', 'uSand', 'uGrain', 'uFoam', 'uRipple'] as const;
const SKY_WIDE = (130 * Math.PI) / 180;
/** The sun in the two photographs: how far across, and how high (radians). */
const SUNS = [{ across: 0.64, high: 0.128 }, { across: 0.665, high: 0.072 }];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** A smooth line through points spread along 0..1. */
function follow(points: number[][], t: number, column: number) {
  let i = 0;
  while (i < points.length - 2 && t > points[i + 1][0]) i++;
  const [a, b] = [points[i], points[i + 1]], before = points[Math.max(0, i - 1)], after = points[Math.min(points.length - 1, i + 2)];
  const span = b[0] - a[0], u = Math.min(1, Math.max(0, (t - a[0]) / span));
  const inward = i === 0 ? (b[column] - a[column]) / span : (b[column] - before[column]) / (b[0] - before[0]);
  const outward = i === points.length - 2 ? (b[column] - a[column]) / span : (after[column] - a[column]) / (after[0] - a[0]);
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * a[column] + (u3 - 2 * u2 + u) * inward * span + (-2 * u3 + 3 * u2) * b[column] + (u3 - u2) * outward * span;
}

/* progress, across the view (-1 left edge, 1 right edge), distance in metres */
const COURSE = [[0, 0.14, 165], [0.1, -0.3, 135], [0.2, -0.66, 82], [0.28, -0.42, 56], [0.36, 0, 46], [0.44, 0.42, 50], [0.54, 0.7, 72], [0.64, 0.76, 115], [0.78, 0.55, 190], [0.9, 0.3, 330], [1, 0.42, 620]];
/* progress, camera height, camera z, slope down of the view */
const CAMERA = [[0, 2.6, -3.5, -0.045], [0.14, 3.2, 1, 0.03], [0.26, 4.4, 9, 0.085], [0.48, 4.4, 9, 0.085], [0.7, 3.4, 5, 0.06], [0.88, 2.7, 1.5, 0.05], [1, 2.6, 1, 0.045]];

/** The same three waves as roll() in the shader. */
const roll = (x: number, z: number, t: number) =>
  0.085 * Math.sin(x * 0.1 + z * 0.43 + t * 1.25) + 0.055 * Math.sin(-x * 0.31 + z * 0.52 + t * 1.6 + 1.3) + 0.03 * Math.sin(x * 0.74 + z * 0.61 + t * 2.3 + 4);

const load = (url: string) => new Promise<HTMLImageElement>((done, failed) => {
  const image = new Image();
  image.onload = () => done(image);
  image.onerror = () => failed(new Error(url));
  image.src = url;
});

export interface Sea {
  /** Draws one image. `time` in seconds; `progress`: 0 at the top of the page, 1 at the bottom. */
  draw(time: number, progress: number): void;
  resize(width: number, height: number): void;
  stop(): void;
}

/** Throws when this device cannot draw it: the photograph then stays. */
export async function openSea(canvas: HTMLCanvasElement, { small }: { small: boolean }): Promise<Sea> {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !new URLSearchParams(window.location.search).has('mer') });
  if (!gl) throw new Error('webgl2');
  const images = await Promise.all(IMAGES.map((name) => load(`/vitrine/${name}${small && name.startsWith('ciel') ? '-m' : ''}.webp`)));

  /* Both are prepared at once, beside the page when the browser can: scrolling must not wait for them. */
  const beside = gl.getExtension('KHR_parallel_shader_compile');
  const program = async (vertex: string, fragment: string) => {
    const made = gl.createProgram(), parts: WebGLShader[] = [];
    for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error('shader');
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(made, shader);
      parts.push(shader);
    }
    gl.linkProgram(made);
    while (beside && !gl.isContextLost() && !gl.getProgramParameter(made, beside.COMPLETION_STATUS_KHR)) await new Promise((next) => setTimeout(next, 40));
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(parts.map((part) => gl.getShaderInfoLog(part)).join('\n') || (gl.getProgramInfoLog(made) ?? 'program'));
    const places = new Map<string, WebGLUniformLocation | null>();
    return { made, at: (name: string) => { if (!places.has(name)) places.set(name, gl.getUniformLocation(made, name)); return places.get(name) ?? null; } };
  };
  const [water, hull] = await Promise.all([program(SCREEN, SEA), program(BOAT_VERTEX, BOAT_FRAGMENT)]);

  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  images.forEach((image, i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    const isSky = i < 2;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, isSky ? gl.CLAMP_TO_EDGE : gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, isSky ? gl.CLAMP_TO_EDGE : gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (!isSky && sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, small ? 4 : 8);
  });
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

  /* Chance, always the same: each point holds its own value and those of its three neighbours. */
  const dice = new Uint8Array(65536), corners = new Uint8Array(65536 * 4);
  let seed = 7;
  for (let i = 0; i < 65536; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; dice[i] = seed >>> 24; }
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const right = (x + 1) & 255, up = ((y + 1) & 255) * 256;
    corners.set([dice[y * 256 + x], dice[y * 256 + right], dice[up + x], dice[up + right]], (y * 256 + x) * 4);
  }
  gl.activeTexture(gl.TEXTURE7);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, corners);
  for (const side of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, side, gl.NEAREST);

  /* The boat upside down, seen in the water. */
  const mirror = gl.createTexture(), mirrorDepth = gl.createRenderbuffer(), mirrorFrame = gl.createFramebuffer();
  let mirrorSize = [0, 0];
  const sizeMirror = () => {
    mirrorSize = [Math.max(2, canvas.width >> 1), Math.max(2, canvas.height >> 1)];
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, mirror);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, mirrorSize[0], mirrorSize[1], 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.bindRenderbuffer(gl.RENDERBUFFER, mirrorDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, mirrorSize[0], mirrorSize[1]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, mirrorFrame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, mirror, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, mirrorDepth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };

  const screen = gl.createVertexArray();
  gl.bindVertexArray(screen);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(water.made, 'at'));
  gl.vertexAttribPointer(gl.getAttribLocation(water.made, 'at'), 2, gl.FLOAT, false, 0, 0);

  const boat = buildBoat(), boatShape = gl.createVertexArray();
  gl.bindVertexArray(boatShape);
  for (const [name, data, size] of [['place', boat.place, 3], ['normal', boat.normal, 3], ['paint', boat.paint, 4]] as const) {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const at = gl.getAttribLocation(hull.made, name);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, boat.index, gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  let wake = 0, lastProgress = -1, lastTime = 0;
  let heading = [0, 1];

  const draw = (time: number, progress: number) => {
    const { width, height } = canvas, shape = width / height, tall = shape < 0.8;
    const field = tall ? 0.52 : 0.385;
    const camera = [follow(CAMERA, progress, 1), follow(CAMERA, progress, 2), follow(CAMERA, progress, 3) + (tall ? 0.03 : 0), field];
    const evening = ease(0.6, 0.88, progress);
    const sunAcross = mix(SUNS[0].across, SUNS[1].across, evening), sunHigh = mix(SUNS[0].high, SUNS[1].high, evening);
    // On a narrow screen the sky turns so that the sun stays in sight.
    const reach = Math.atan(field * shape), wanted = Math.min((sunAcross - 0.5) * SKY_WIDE, reach * mix(0.62, 0.3, evening));
    const skyTurn = (sunAcross - 0.5) * SKY_WIDE - wanted;
    const sun = [Math.sin(wanted) * Math.cos(sunHigh), Math.sin(sunHigh), Math.cos(wanted) * Math.cos(sunHigh)];

    /* The boat on its course. */
    const spot = (p: number) => {
      const away = follow(COURSE, p, 2) * (tall ? 0.8 : 1);
      return [Math.tan(Math.atan(field * shape)) * follow(COURSE, p, 1) * away, away];
    };
    const [x, z] = spot(progress), ahead = spot(Math.min(1, progress + 0.012)), back = spot(Math.max(0, progress - 0.012));
    const way = [ahead[0] - back[0], ahead[1] - back[1]], size = Math.hypot(way[0], way[1]) || 1;
    const passed = Math.min(0.1, Math.max(0.001, time - lastTime));
    if (lastProgress < 0) heading = [way[0] / size, way[1] / size];
    const turn = 1 - Math.exp(-passed * 5);
    heading = [mix(heading[0], way[0] / size, turn), mix(heading[1], way[1] / size, turn)];
    const long = Math.hypot(heading[0], heading[1]) || 1, hx = heading[0] / long, hz = heading[1] / long;
    // It makes waves when it moves forward; at rest it only idles.
    const speed = lastProgress < 0 ? 0 : Math.max(0, progress - lastProgress) * size * 45 / passed;
    wake = mix(wake, 0.42 + 0.58 * Math.min(1, speed / 9), 1 - Math.exp(-passed * (speed > 1 ? 3 : 0.8)));
    lastProgress = progress;
    lastTime = time;
    const level = roll(x, z, time), front = roll(x + hx * 3.6, z + hz * 3.6, time), stern = roll(x - hx * 3.6, z - hz * 3.6, time);
    const left = roll(x - hz * 1.3, z + hx * 1.3, time), right = roll(x + hz * 1.3, z - hx * 1.3, time);
    const pitch = Math.atan2(front - stern, 7.2) * 1.3 + wake * 0.022, lean = Math.atan2(right - left, 2.6) * 0.9 + 0.018 * Math.sin(time * 0.9);
    const lift = (front + stern + level) / 3 + 0.02;

    const boatValues = (upsideDown: boolean) => {
      gl.useProgram(hull.made);
      gl.uniform4f(hull.at('uCamera'), camera[0], camera[1], camera[2], camera[3]);
      gl.uniform4f(hull.at('uBoat'), x, z, hx, hz);
      gl.uniform2f(hull.at('uSize'), width, height);
      gl.uniform4f(hull.at('uFloat'), lift, pitch, lean, upsideDown ? -1 : 1);
      gl.uniform3f(hull.at('uSun'), sun[0], sun[1], sun[2]);
      gl.uniform3f(hull.at('uHaze'), mix(0.72, 0.68, evening), mix(0.76, 0.5, evening), mix(0.7, 0.36, evening));
      gl.uniform1f(hull.at('uWater'), upsideDown ? -0.05 : level - 0.02);
      gl.uniform1f(hull.at('uTime'), time);
      gl.uniform1f(hull.at('uEvening'), evening);
      gl.bindVertexArray(boatShape);
      gl.drawElements(gl.TRIANGLES, boat.index.length, gl.UNSIGNED_SHORT, 0);
    };

    gl.enable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, mirrorFrame);
    gl.viewport(0, 0, mirrorSize[0], mirrorSize[1]);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    boatValues(true);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(water.made);
    NAMES.forEach((name, i) => gl.uniform1i(water.at(name), i));
    gl.uniform1i(water.at('uMirror'), 6);
    gl.uniform1i(water.at('uChance'), 7);
    gl.uniform2f(water.at('uSize'), width, height);
    gl.uniform4f(water.at('uCamera'), camera[0], camera[1], camera[2], camera[3]);
    gl.uniform1f(water.at('uSkyTurn'), skyTurn);
    gl.uniform1f(water.at('uSkyWide'), SKY_WIDE);
    gl.uniform3f(water.at('uSun'), sun[0], sun[1], sun[2]);
    gl.uniform4f(water.at('uBoat'), x, z, hx, hz);
    gl.uniform1f(water.at('uWake'), wake);
    gl.uniform1f(water.at('uSteps'), small ? 14 : 24);
    gl.uniform1f(water.at('uTime'), time);
    gl.uniform1f(water.at('uEvening'), evening);
    gl.bindVertexArray(screen);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    boatValues(false);
  };

  return {
    draw,
    resize(width, height) {
      if (canvas.width === width && canvas.height === height) return;
      canvas.width = width;
      canvas.height = height;
      sizeMirror();
    },
    stop() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
