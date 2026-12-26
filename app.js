"use strict";
// Settings you may want to change
const MESSAGE = "Love You Shital";
const TYPING_SECONDS = 9;   // how long the first drawing takes
const LOOP_SECONDS = 16;    // length of one seamless loop
const FPS = 24;
const SWAY = 3.4;           // side-to-side movement, in dots
const HAIR = 4.2;           // hair movement, in dots

const TAU = Math.PI * 2;
const BG = [12, 12, 12];
const PINKS = [[95,0,95],[135,0,95],[175,0,95],[215,0,135],[255,0,135],[255,95,175],[255,135,215],[255,175,215]];
const BAYER = [[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]];
const HEARTS = [
  ["01010","11111","11111","01110","00100"],
  ["0110110","1111111","1111111","0111110","0011100","0001000"],
  ["011000110","111101111","111111111","111111111","011111110","001111100","000111000","000010000"],
];
const canvas = document.getElementById("scene");
const ctx = canvas.getContext("2d", { alpha: false });
const title = document.getElementById("message");
const still = matchMedia("(prefers-reduced-motion: reduce)");

// portrait.js stores one base64 character per value (0..63)
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const decode = s => Uint8Array.from(s, c => B64.indexOf(c));
const SIZE = 240, HSIZE = 60;
const picture = decode(PICTURE), hairMap = decode(HAIR_MAP);

// Area-average the square picture to n x n. Tones 0..1, -1 = empty.
function resize(n) {
  const out = new Float32Array(n * n), k = SIZE / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let total = 0, inside = 0, area = 0;
    for (let j = Math.floor(y * k); j < Math.min(SIZE, (y + 1) * k - 1e-9); j++) {
      const wy = Math.min((y + 1) * k, j + 1) - Math.max(y * k, j);
      for (let i = Math.floor(x * k); i < Math.min(SIZE, (x + 1) * k - 1e-9); i++) {
        const w = wy * (Math.min((x + 1) * k, i + 1) - Math.max(x * k, i));
        const v = picture[j * SIZE + i];
        area += w;
        if (v) { total += v * w; inside += w; }
      }
    }
    out[y * n + x] = inside * 2 > area ? total / inside / 63 : -1;
  }
  return out;
}

// Box blur that ignores empty dots
function blur(src, n, r) {
  const pass = (a, step, line) => {
    const out = new Float32Array(n * n);
    for (let l = 0; l < n; l++) for (let i = 0; i < n; i++) {
      const p = l * line + i * step;
      if (a[p] < 0) { out[p] = -1; continue; }
      let s = 0, c = 0;
      for (let q = Math.max(0, i - r); q <= Math.min(n - 1, i + r); q++) {
        const v = a[l * line + q * step];
        if (v >= 0) { s += v; c++; }
      }
      out[p] = s / c;
    }
    return out;
  };
  return pass(pass(src, 1, n), n, 1);
}

let S; // everything that depends on the window size
function build() {
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.width = Math.round(innerWidth * dpr);
  const H = canvas.height = Math.round(innerHeight * dpr);
  const avail = Math.min(W, H * 0.84);
  const P = Math.max(2, Math.floor(avail / SIZE));              // pixels per dot
  const n = Math.max(40, Math.min(SIZE, Math.floor(avail / P / 4) * 4));
  const cols = Math.ceil(W / P / 2), rows = Math.ceil(H / P / 4); // braille cells, 2 x 4 dots
  const left = Math.floor((cols - n / 2) / 2) * 2;
  const top = Math.max(0, Math.floor((H * 0.86 / P - n) / 8)) * 4;

  const tone = resize(n), soft = blur(tone, n, 2), wide = blur(tone, n, 5);
  // Each dot is fixed to the picture once, so the face never shimmers.
  const grey = new Float32Array(n * n), lit = new Uint8Array(n * n), hair = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const p = y * n + x, v = tone[p];
    if (v < 0) grey[p] = -1;
    else {
      const s = Math.max(0, Math.min(1, v + 0.7 * (v - soft[p])));
      const t = (BAYER[y & 3][x & 3] + 0.5) / 16;
      grey[p] = s;
      lit[p] = s > wide[p] * (0.33 + 0.42 * t) && s > 0.30 * t ? 1 : 0;
    }
    const fy = Math.min(HSIZE - 1.001, Math.max(0, (y + .5) * HSIZE / n - .5));
    const fx = Math.min(HSIZE - 1.001, Math.max(0, (x + .5) * HSIZE / n - .5));
    const j = Math.floor(fy), i = Math.floor(fx), a = fy - j, b = fx - i, q = j * HSIZE + i;
    hair[p] = ((hairMap[q] * (1 - b) + hairMap[q + 1] * b) * (1 - a)
      + (hairMap[q + HSIZE] * (1 - b) + hairMap[q + HSIZE + 1] * b) * a) * HAIR * n / SIZE / 15;
  }

  // Closeness (0..1) of every cell to the outline, for the glow
  const glow = new Float32Array(cols * rows), nr = n / 4, radius = Math.max(3, nr / 7);
  const solid = (r, c) => r >= 0 && c >= 0 && r < nr && c < n / 2 &&
    Math.max(grey[(r * 4 + 1) * n + c * 2], grey[(r * 4 + 2) * n + c * 2 + 1]) > 0.06;
  for (let r = 0; r < nr; r++) for (let c = 0; c < n / 2; c++) {
    if (!solid(r, c) || (solid(r - 1, c) && solid(r + 1, c) && solid(r, c - 1) && solid(r, c + 1))) continue;
    for (let dr = -Math.floor(radius); dr <= radius; dr++)
      for (let dc = -Math.ceil(radius * 2); dc <= radius * 2; dc++) {
        const y = r + dr + top / 4, x = c + dc + left / 2;
        if (y < 0 || x < 0 || y >= rows || x >= cols) continue;
        const g = (1 - Math.hypot(dr, dc / 2) / radius) * Math.max(0, Math.min(1, 2.6 * (1 - (r + dr) / nr)));
        if (g > glow[y * cols + x]) glow[y * cols + x] = g;
      }
  }

  let seed = 14;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const count = Math.max(9, Math.min(34, Math.round(cols / 7)));
  const hearts = Array.from({ length: count }, (_, i) => ({
    x: (i + rnd()) / count * cols * 2, phase: rnd(), trips: rnd() < .67 ? 1 : 2,
    shape: HEARTS[Math.floor(rnd() * (n > 100 ? 3 : 2))], shade: 4 + Math.floor(rnd() * 4), wob: rnd() * TAU,
  }));

  // Soft-edged round dot, as a P x P coverage mask
  const dot = [], rad = P * 0.42;
  for (let y = 0; y < P; y++) for (let x = 0; x < P; x++)
    dot.push(P < 3 ? (x + y ? (x && y ? .15 : .5) : 1)
      : Math.max(0, Math.min(1, rad + .5 - Math.hypot(x + .5 - P / 2, y + .5 - P / 2))));

  // Message sits just under the portrait; hearts keep clear of it
  title.style.minHeight = "1.2em";
  title.style.width = MESSAGE.length + "ch";
  title.style.top = Math.min((top + n) * P / dpr + innerHeight * 0.03, innerHeight - title.offsetHeight - 12) + "px";
  const box = title.getBoundingClientRect(), unit = dpr / P;
  const quiet = [box.left * unit / 2 - 1, box.right * unit / 2 + 1, box.top * unit / 4 - 1, box.bottom * unit / 4];

  const cells = cols * rows;
  S = { quiet, W, H, P, n, cols, rows, left, top, grey, lit, hair, glow, hearts, dot,
    image: ctx.createImageData(W, H), bits: new Uint8Array(cells), body: new Uint8Array(cells),
    sum: new Float32Array(cells), heart: new Uint8Array(cells), shade: new Uint8Array(cells) };
}

// Draws the moment u (0..1 of the loop); only the first `part` of the characters if part < 1.
function draw(u, part) {
  const { quiet, W, H, P, n, cols, rows, left, top, grey, lit, hair, glow, hearts, dot, image, bits, body, sum, heart, shade } = S;
  const turn = TAU * u, width = cols * 2, height = rows * 4;
  const shift = left + Math.round(SWAY * Math.min(1, n / 160) * Math.sin(turn * 2));
  bits.fill(0); body.fill(0); sum.fill(0); heart.fill(0);

  for (let y = 0; y < n; y++) {
    const wave = Math.sin(turn * 4 - y / n * 5) + 0.45 * Math.sin(turn * 7 - y / n * 9);
    const Y = y + top;
    if (Y >= height) break;
    for (let x = 0; x < n; x++) {
      const sx = x - Math.round(hair[y * n + x] * wave), px = x + shift;
      if (sx < 0 || sx >= n || px < 0 || px >= width) continue;
      const p = y * n + sx;
      if (grey[p] < 0) continue;
      const c = (Y >> 2) * cols + (px >> 1);
      body[c] = 1;
      if (lit[p]) { bits[c] |= 1 << ((Y & 3) * 2 + (px & 1)); sum[c] += grey[p]; }
    }
  }
  for (const h of hearts) {
    const p = (h.phase + h.trips * u) % 1;
    const y0 = Math.round(height + 6 - p * (height + 16)), x0 = Math.round(h.x + 4 * Math.sin(turn * 3 + h.wob));
    const tint = h.shade - (p > .88 ? 2 : p > .72 ? 1 : 0);
    h.shape.forEach((line, dy) => {
      for (let dx = 0; dx < line.length; dx++) {
        const y = y0 + dy, x = x0 + dx;
        if (line[dx] === "0" || y < 0 || y >= height || x < 0 || x >= width) continue;
        const cx = x >> 1, cy = y >> 2;
        if (cx >= quiet[0] && cx <= quiet[1] && cy >= quiet[2] && cy <= quiet[3]) continue;
        const c = cy * cols + cx;
        heart[c] |= 1 << ((y & 3) * 2 + (x & 1)); shade[c] = tint;
      }
    });
  }

  const buf = image.data;
  new Uint32Array(buf.buffer).fill(0xff000000 | BG[2] << 16 | BG[1] << 8 | BG[0]);
  const pulse = 0.68 + 0.32 * Math.sin(turn * 4);
  const endRow = top / 4 + n / 4, limit = part < 1 ? Math.floor(part * endRow * cols) : cols * rows;
  for (let c = 0; c < limit; c++) {
    let m = bits[c], R, G, B;
    const col = c % cols, row = (c - col) / cols;
    if (m) {
      let k = 0;
      for (let b = m; b; b &= b - 1) k++;
      R = G = B = 8 + 10 * Math.max(2, Math.min(23, Math.round(sum[c] / k * 25)));  // the terminal's grey ramp
    } else if (body[c]) continue;
    else if (heart[c]) { m = heart[c]; [R, G, B] = PINKS[shade[c]]; }
    else {
      const g = glow[c] * pulse;
      if (g <= 0.04) continue;
      for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++)
        if (g * 0.62 > (BAYER[y][(col * 2 + x) & 3] + .5) / 16) m |= 1 << (y * 2 + x);
      [R, G, B] = PINKS[Math.min(4, Math.floor(g * 5.5))];
    }
    for (let b = 0; b < 8; b++) {
      if (!(m >> b & 1)) continue;
      const X = (col * 2 + (b & 1)) * P, Y = (row * 4 + (b >> 1)) * P;
      for (let y = 0; y < P && Y + y < H; y++) for (let x = 0; x < P && X + x < W; x++) {
        const a = dot[y * P + x], q = ((Y + y) * W + X + x) * 4;
        buf[q] = BG[0] + (R - BG[0]) * a; buf[q + 1] = BG[1] + (G - BG[1]) * a; buf[q + 2] = BG[2] + (B - BG[2]) * a;
      }
    }
  }
  ctx.putImageData(image, 0, 0);
}

let start = null, last = -1;
function tick(now) {
  requestAnimationFrame(tick);
  if (start === null) start = now;
  const step = Math.floor(now / 1000 * FPS);
  if (step === last) return;
  last = step;
  const t = still.matches ? Infinity : (now - start) / 1000;
  const typed = Math.max(0, Math.min(MESSAGE.length, Math.floor((t - TYPING_SECONDS) / 0.11)));
  if (title.textContent.length !== typed) title.textContent = MESSAGE.slice(0, typed);
  const moving = t - TYPING_SECONDS - MESSAGE.length * 0.11 - 0.8;
  draw(moving > 0 && moving < Infinity ? moving / LOOP_SECONDS % 1 : 0, t / TYPING_SECONDS);
}
document.getElementById("again").addEventListener("click", () => { start = null; });
addEventListener("resize", () => { build(); last = -1; });
build();
requestAnimationFrame(tick);
