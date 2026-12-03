// THE WORLD TODAY — 3 December 2026, front page in one image.
// Drawn entirely in code: a small raster canvas, a hand-made 5x7 bitmap
// font, a PNG encoder and a PNG decoder (for the hero illustration),
// all on the Node standard library. No network, no fonts on disk.
// Deterministic: the same input always produces the same bytes.
//
// Run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Writes: $MAKEFUN_OUTPUT_DIR/entry.png (1024x1024, under 1 MiB).

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, inflateSync } from "node:zlib";

// ---------------------------------------------------------------- colours
const PAPER = [247, 242, 231];
const INK = [24, 24, 24];
const NAVY = [20, 38, 74];
const NAVY2 = [28, 52, 96];
const GOLD = [196, 148, 52];
const RED = [168, 44, 34];
const TEAL = [18, 110, 108];
const SLATE = [90, 96, 104];
const WHITE = [255, 255, 255];
const CREAM = [232, 222, 196];
const TILE1 = [214, 226, 238];
const TILE2 = [238, 222, 204];
const TILE3 = [222, 232, 222];
const TILE4 = [238, 214, 214];
const TILE5 = [226, 214, 238];

// ---------------------------------------------------------------- canvas
const W = 1024;
const H = 1024;

class Canvas {
  buf: Uint8Array;
  constructor() {
    this.buf = new Uint8Array(W * H * 3);
    for (let i = 0; i < W * H; i++) {
      this.buf[i * 3] = PAPER[0];
      this.buf[i * 3 + 1] = PAPER[1];
      this.buf[i * 3 + 2] = PAPER[2];
    }
  }
  set(x: number, y: number, c: number[]) {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 3;
    this.buf[i] = c[0];
    this.buf[i + 1] = c[1];
    this.buf[i + 2] = c[2];
  }
  rect(x: number, y: number, w: number, h: number, c: number[]) {
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) this.set(xx, yy, c);
  }
  frame(x: number, y: number, w: number, h: number, c: number[], t = 1) {
    this.rect(x, y, w, t, c);
    this.rect(x, y + h - t, w, t, c);
    this.rect(x, y, t, h, c);
    this.rect(x + w - t, y, t, h, c);
  }
  hline(x: number, y: number, w: number, c: number[], t = 1) {
    this.rect(x, y, w, t, c);
  }
  vline(x: number, y: number, h: number, c: number[], t = 1) {
    this.rect(x, y, t, h, c);
  }
  line(x0: number, y0: number, x1: number, y1: number, c: number[]) {
    // Round first: Bresenham only terminates on integer endpoints.
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    let x = x0;
    let y = y0;
    for (;;) {
      this.set(x, y, c);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
      }
    }
  }
  disc(cx: number, cy: number, r: number, c: number[]) {
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++)
        if (x * x + y * y <= r * r) this.set(cx + x, cy + y, c);
  }
  ring(cx: number, cy: number, r: number, c: number[], t = 2) {
    for (let a = 0; a < 360; a += 1) {
      const rad = (a * Math.PI) / 180;
      for (let k = 0; k < t; k++) {
        this.set(
          Math.round(cx + (r - k) * Math.cos(rad)),
          Math.round(cy + (r - k) * Math.sin(rad)),
          c
        );
      }
    }
  }
  // Scanline-filled triangle.
  tri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: number[]) {
    const minY = Math.min(y0, y1, y2);
    const maxY = Math.max(y0, y1, y2);
    for (let y = minY; y <= maxY; y++) {
      const xs: number[] = [];
      const edges: [number, number, number, number][] = [
        [x0, y0, x1, y1],
        [x1, y1, x2, y2],
        [x2, y2, x0, y0],
      ];
      for (const [ax, ay, bx, by] of edges) {
        if ((ay <= y && by > y) || (by <= y && ay > y)) {
          xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
        }
      }
      if (xs.length >= 2) {
        const lo = Math.min(...xs);
        const hi = Math.max(...xs);
        for (let x = Math.ceil(lo); x <= Math.floor(hi); x++) this.set(x, y, c);
      }
    }
  }
}

// ---------------------------------------------------------------- 5x7 font
// Each glyph: 7 rows of 5 cells, "#" = ink, "." = blank.
const GLYPHS: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "...#.", "..#..", "..#..", "..#.."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  ",": [".....", ".....", ".....", ".....", ".##..", ".##..", ".#..."],
  "'": ["..#..", "..#..", ".....", ".....", ".....", ".....", "....."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  ":": [".....", ".##..", ".##..", ".....", ".##..", ".##..", "....."],
  ";": [".....", ".##..", ".##..", ".....", ".##..", ".##..", ".#..."],
  "!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
  "?": [".###.", "#...#", "....#", "...#.", "..#..", ".....", "..#.."],
  "/": ["....#", "....#", "...#.", "...#.", "..#..", ".#...", "#...."],
  "(": ["...#.", "..#..", ".#...", ".#...", ".#...", "..#..", "...#."],
  ")": [".#...", "..#..", "...#.", "...#.", "...#.", "..#..", ".#..."],
  "%": ["#...#", "#..#.", "...#.", "..#..", ".#...", "#..##", "#...#"],
  $: ["..#..", ".####", "#.#.#", ".###.", "..#.#", "####.", "..#.."],
  "&": [".##..", "#..#.", "#..#.", ".#...", "#.#.#", "#..#.", ".##.#"],
  "+": [".....", "..#..", "..#..", "#####", "..#..", "..#..", "....."],
  "=": [".....", ".....", "#####", ".....", "#####", ".....", "....."],
  '"': [".#.#.", ".#.#.", ".....", ".....", ".....", ".....", "....."],
  "<": ["...#.", "..#..", ".#...", "#....", ".#...", "..#..", "...#."],
  ">": [".#...", "..#..", "...#.", "....#", "...#.", "..#..", ".#..."],
  _: [".....", ".....", ".....", ".....", ".....", ".....", "#####"],
  "@": [".###.", "#...#", "#.###", "#.#.#", "#.###", "#....", ".###."],
  "*": [".....", ".#.#.", "..#..", "#####", "..#..", ".#.#.", "....."],
  "#": [".#.#.", ".#.#.", "#####", ".#.#.", "#####", ".#.#.", ".#.#."],
};

function textWidth(s: string, scale: number): number {
  return s.length * 6 * scale - scale;
}

function drawText(cv: Canvas, x: number, y: number, s: string, scale: number, c: number[]) {
  const up = s.toUpperCase();
  let cx = x;
  for (const ch of up) {
    const g = GLYPHS[ch] || GLYPHS["?"];
    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 5; col++) {
        if (g[r][col] === "#") {
          cv.rect(cx + col * scale, y + r * scale, scale, scale, c);
        }
      }
    }
    cx += 6 * scale;
  }
}

function drawTextCentered(cv: Canvas, cx: number, y: number, s: string, scale: number, c: number[]) {
  drawText(cv, cx - Math.floor(textWidth(s, scale) / 2), y, s, scale, c);
}

// Greedy word wrap. Returns the lines; caller draws them.
function wrap(s: string, maxWidth: number, scale: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const trial = cur === "" ? w : cur + " " + w;
    if (textWidth(trial, scale) <= maxWidth) {
      cur = trial;
    } else {
      if (cur !== "") lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

function drawPara(cv: Canvas, x: number, y: number, s: string, maxWidth: number, scale: number, c: number[], leading: number): number {
  const lines = wrap(s, maxWidth, scale);
  lines.forEach((ln, i) => drawText(cv, x, y + i * leading, ln, scale, c));
  return y + lines.length * leading;
}

// ---------------------------------------------------------------- PNG codec
const CRC_TABLE: number[] = (() => {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t.push(c >>> 0);
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

function encodePng(cv: Canvas): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    raw.set(cv.buf.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// Decode an 8-bit, non-interlaced RGB or RGBA PNG into {w,h,rgb}.
// Anything else is rejected with a clear error.
function decodePng(buf: Buffer): { w: number; h: number; rgb: Uint8Array } {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) if (buf[i] !== sig[i]) throw new Error("hero.png: bad PNG signature");
  let off = 8;
  let w = 0;
  let h = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idat: Buffer[] = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString("ascii", off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === "IDAT") {
      idat.push(Buffer.from(data));
    } else if (type === "IEND") {
      break;
    }
    off += 12 + len;
  }
  if (bitDepth !== 8) throw new Error(`hero.png: bit depth ${bitDepth}, need 8`);
  if (colorType !== 2 && colorType !== 6) throw new Error(`hero.png: colour type ${colorType}, need RGB(2) or RGBA(6)`);
  if (interlace !== 0) throw new Error("hero.png: interlaced PNG not supported");
  const bpp = colorType === 6 ? 4 : 3;
  const stride = w * bpp;
  const raw = inflateSync(Buffer.concat(idat));
  if (raw.length !== h * (stride + 1)) throw new Error("hero.png: unexpected inflated size");
  const rgb = new Uint8Array(w * h * 3);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    const row = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    const out = Buffer.alloc(stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[x - bpp] : 0;
      const b = prev[x];
      const c = x >= bpp ? prev[x - bpp] : 0;
      let v = row[x];
      if (f === 1) v = (v + a) & 0xff;
      else if (f === 2) v = (v + b) & 0xff;
      else if (f === 3) v = (v + ((a + b) >> 1)) & 0xff;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        v = (v + pr) & 0xff;
      } else if (f !== 0) throw new Error(`hero.png: unknown filter ${f}`);
      out[x] = v;
    }
    for (let x = 0; x < w; x++) {
      rgb[(y * w + x) * 3] = out[x * bpp];
      rgb[(y * w + x) * 3 + 1] = out[x * bpp + 1];
      rgb[(y * w + x) * 3 + 2] = out[x * bpp + 2];
    }
    prev = out;
  }
  return { w, h, rgb };
}

// Blit a decoded image into a box, centre-cropping to the box aspect.
function blitImage(cv: Canvas, img: { w: number; h: number; rgb: Uint8Array }, dx: number, dy: number, dw: number, dh: number) {
  const srcAspect = img.w / img.h;
  const dstAspect = dw / dh;
  let sw: number, sh: number, sx0: number, sy0: number;
  if (srcAspect > dstAspect) {
    sh = img.h;
    sw = Math.floor(img.h * dstAspect);
    sx0 = Math.floor((img.w - sw) / 2);
    sy0 = 0;
  } else {
    sw = img.w;
    sh = Math.floor(img.w / dstAspect);
    sx0 = 0;
    sy0 = Math.floor((img.h - sh) / 2);
  }
  for (let y = 0; y < dh; y++) {
    const sy = sy0 + Math.floor((y * sh) / dh);
    for (let x = 0; x < dw; x++) {
      const sx = sx0 + Math.floor((x * sw) / dw);
      const i = (sy * img.w + sx) * 3;
      cv.set(dx + x, dy + y, [img.rgb[i], img.rgb[i + 1], img.rgb[i + 2]]);
    }
  }
}

// ---------------------------------------------------------------- pictograms
function picCoin(cv: Canvas, x: number, y: number, s: number) {
  // A coin with a dollar mark, for the Buffett story.
  cv.disc(x + s / 2, y + s / 2, s / 2, GOLD);
  cv.ring(x + s / 2, y + s / 2, s / 2 - 3, [120, 88, 20], 2);
  const u = Math.max(1, Math.floor(s / 24));
  drawText(cv, x + Math.floor(s / 2) - 3 * u, y + Math.floor(s / 2) - 4 * u, "$", u, [120, 88, 20]);
}
function picReel(cv: Canvas, x: number, y: number, s: number) {
  // A film reel, for the Caine story.
  cv.disc(x + s / 2, y + s / 2, s / 2, SLATE);
  cv.disc(x + s / 2, y + s / 2, s / 6, PAPER);
  const r = s / 3;
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    cv.disc(x + s / 2 + (dx * r) / 2, y + s / 2 + (dy * r) / 2, s / 9, PAPER);
  }
}
function picGavel(cv: Canvas, x: number, y: number, s: number) {
  // A gavel on its block, for the Epstein-files story.
  const hx = x + Math.round(s * 0.15);
  const hy = y + Math.round(s * 0.2);
  cv.rect(hx, hy, Math.round(s * 0.55), Math.round(s * 0.2), [90, 60, 30]);
  cv.line(
    hx + Math.round(s * 0.3),
    hy + Math.round(s * 0.2),
    hx + Math.round(s * 0.55),
    hy + Math.round(s * 0.75),
    [60, 40, 20]
  );
  cv.rect(x + Math.round(s * 0.1), y + Math.round(s * 0.82), Math.round(s * 0.8), Math.round(s * 0.08), SLATE);
}
function picBlast(cv: Canvas, x: number, y: number, s: number) {
  // A building with a blast star, for the Kyiv story.
  cv.rect(x + Math.round(s * 0.2), y + Math.round(s * 0.35), Math.round(s * 0.32), Math.round(s * 0.55), NAVY2);
  cv.rect(x + Math.round(s * 0.55), y + Math.round(s * 0.5), Math.round(s * 0.24), Math.round(s * 0.4), NAVY2);
  const w = Math.max(2, Math.round(s * 0.07));
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 2; c++)
      cv.rect(x + Math.round(s * (0.26 + c * 0.13)), y + Math.round(s * (0.42 + r * 0.15)), w, w, GOLD);
  const cx = x + Math.round(s * 0.72);
  const cy = y + Math.round(s * 0.22);
  for (let a = 0; a < 8; a++) {
    const rad = (a * Math.PI) / 4;
    cv.line(cx, cy, Math.round(cx + s * 0.2 * Math.cos(rad)), Math.round(cy + s * 0.2 * Math.sin(rad)), RED);
  }
  cv.disc(cx, cy, Math.max(2, Math.round(s * 0.07)), RED);
}
function picDome(cv: Canvas, x: number, y: number, s: number) {
  // A parliament dome, for the India story.
  cv.rect(x + Math.round(s * 0.1), y + Math.round(s * 0.65), Math.round(s * 0.8), Math.round(s * 0.25), TEAL);
  cv.rect(x + Math.round(s * 0.2), y + Math.round(s * 0.5), Math.round(s * 0.6), Math.round(s * 0.15), TEAL);
  cv.disc(x + Math.round(s * 0.5), y + Math.round(s * 0.5), Math.round(s * 0.28), TEAL);
  cv.vline(x + Math.round(s * 0.5), y + Math.round(s * 0.12), Math.round(s * 0.14), GOLD, 2);
  cv.disc(x + Math.round(s * 0.5), y + Math.round(s * 0.12), Math.max(2, Math.round(s * 0.06)), GOLD);
}
function picTrain(cv: Canvas, x: number, y: number, s: number) {
  // A train on a bridge, for the Kim story (fallback if no hero image).
  const u = Math.max(1, Math.floor(s / 24));
  cv.rect(x + 2 * u, y + 9 * u, 20 * u, 7 * u, RED);
  cv.rect(x + 3 * u, y + 11 * u, 4 * u, 3 * u, PAPER);
  cv.rect(x + 9 * u, y + 11 * u, 4 * u, 3 * u, PAPER);
  cv.rect(x + 15 * u, y + 11 * u, 4 * u, 3 * u, PAPER);
  cv.disc(x + 6 * u, y + 17 * u, 2 * u, INK);
  cv.disc(x + 18 * u, y + 17 * u, 2 * u, INK);
  cv.hline(x + 2 * u, y + 20 * u, 20 * u, SLATE, 2);
}

// ---------------------------------------------------------------- story data
type Story = { kicker: string; head: string; deck: string; pic: string; tile: number[] };

const LEAD: Story = {
  kicker: "BEIJING",
  head: "KIM'S RED CARPET IN BEIJING",
  deck: "Kim Jong Un wraps up the first state visit to China by a North Korean leader in 44 years. Xi Jinping gives him a 21-gun salute, a banquet and closer ties - no mention of denuclearisation.",
  pic: "train",
  tile: TILE1,
};

const SIDE: Story[] = [
  {
    kicker: "OMAHA",
    head: "ORACLE OF OMAHA DEAD AT 96",
    deck: "Warren Buffett, who built Berkshire into a $1.2 trillion company, dies peacefully in Omaha.",
    pic: "coin",
    tile: TILE2,
  },
  {
    kicker: "LONDON",
    head: "CAINE DEAD AT 93",
    deck: "Sir Michael Caine, two-time Oscar winner of Alfie and The Dark Knight, dies at home in London.",
    pic: "reel",
    tile: TILE3,
  },
];

const GRID: Story[] = [
  {
    kicker: "WASHINGTON",
    head: "HOUSE VOTES 419-4 ON EPSTEIN FILES",
    deck: "Congress forces the release of more Epstein records. Victims and states can now sue.",
    pic: "gavel",
    tile: TILE4,
  },
  {
    kicker: "KYIV",
    head: "DRONES HIT KYIV, EMBASSY DAMAGED",
    deck: "Russian drones strike central Kyiv, killing at least eight and damaging the German embassy.",
    pic: "blast",
    tile: TILE1,
  },
  {
    kicker: "NEW DELHI",
    head: "INDIA PASSES SEAT-SHAKEUP BILL",
    deck: "Lok Sabha passes the Delimitation Bill. Parliament grows to 850 seats.",
    pic: "dome",
    tile: TILE5,
  },
];

const NUMBERS: [string, string][] = [
  ["96", "BUFFETT'S AGE"],
  ["93", "CAINE'S AGE"],
  ["419-4", "HOUSE VOTE"],
  ["44", "YEARS SINCE LAST VISIT"],
  ["850", "SEATS IN PARLIAMENT"],
  ["8", "KILLED IN KYIV STRIKES"],
];

const TICKER =
  "UN REPORT SAYS ISRAEL COMMITTED WAR CRIMES IN LEBANON - LA BRACES FOR LIFE-THREATENING FLASH FLOODS - BRENT CRUDE ABOVE $96 - SENSEX FALLS 852 POINTS TO 83,630 - INDIA GDP GROWS 7.9% - INDIA-NZ TEST ENDS IN A DRAW - MESSI'S MIAMI KNOCKED OUT OF MLS PLAYOFFS - 'SLOPAGANDA' IS OXFORD'S WORD OF THE YEAR";

// ---------------------------------------------------------------- page layout
function drawPic(cv: Canvas, kind: string, x: number, y: number, s: number) {
  if (kind === "coin") picCoin(cv, x, y, s);
  else if (kind === "reel") picReel(cv, x, y, s);
  else if (kind === "gavel") picGavel(cv, x, y, s);
  else if (kind === "blast") picBlast(cv, x, y, s);
  else if (kind === "dome") picDome(cv, x, y, s);
  else picTrain(cv, x, y, s);
}

function drawPage(hero: { w: number; h: number; rgb: Uint8Array } | null): Canvas {
  const cv = new Canvas();
  const M = 32; // margin
  const R = W - M; // right edge

  // ---- masthead
  cv.rect(M, 28, R - M, 96, NAVY);
  cv.rect(M, 28, R - M, 4, GOLD);
  cv.rect(M, 120, R - M, 4, GOLD);
  drawTextCentered(cv, W / 2, 42, "THE WORLD TODAY", 8, WHITE);
  drawTextCentered(cv, W / 2, 106, "THURSDAY 3 DECEMBER 2026", 2, GOLD);
  drawText(cv, M + 12, 106, "EST. 2026", 2, CREAM);
  const noW = textWidth("NO. 337", 2);
  drawText(cv, R - 12 - noW, 106, "NO. 337", 2, CREAM);
  cv.hline(M, 132, R - M, INK, 2);

  // ---- lead story (left, with hero image)
  const LX = M;
  const LW = 588;
  const LY = 148;
  drawText(cv, LX, LY, LEAD.kicker + "  -  LEAD STORY", 2, RED);
  let y = drawPara(cv, LX, LY + 26, LEAD.head, LW, 4, INK, 40);
  const imgY = y + 8;
  const imgH = 150;
  if (hero) {
    blitImage(cv, hero, LX, imgY, LW, imgH);
    cv.frame(LX, imgY, LW, imgH, INK, 2);
  } else {
    cv.rect(LX, imgY, LW, imgH, LEAD.tile);
    drawPic(cv, LEAD.pic, LX + LW / 2 - 48, imgY + imgH / 2 - 48, 96);
    cv.frame(LX, imgY, LW, imgH, INK, 2);
  }
  drawPara(cv, LX, imgY + imgH + 10, LEAD.deck, LW, 2, INK, 17);

  // ---- side stories (right column); deck starts below the headline,
  // wherever the headline ends, so nothing ever overlaps.
  const SX = 652;
  const SW = R - SX;
  let sy = LY;
  for (const st of SIDE) {
    cv.rect(SX, sy, SW, 169, st.tile);
    cv.frame(SX, sy, SW, 169, INK, 1);
    drawText(cv, SX + 12, sy + 10, st.kicker, 2, RED);
    drawPic(cv, st.pic, SX + SW - 60, sy + 8, 48);
    const headEnd = drawPara(cv, SX + 12, sy + 34, st.head, SW - 76, 3, INK, 24);
    drawPara(cv, SX + 12, headEnd + 6, st.deck, SW - 24, 2, SLATE, 15);
    sy += 169 + 14;
  }

  // ---- divider
  cv.hline(M, 512, R - M, INK, 2);

  // ---- three-column grid
  const GW = Math.floor((R - M - 2 * 16) / 3);
  GRID.forEach((st, i) => {
    const gx = M + i * (GW + 16);
    const gy = 530;
    cv.rect(gx, gy, GW, 182, st.tile);
    cv.frame(gx, gy, GW, 182, INK, 1);
    drawText(cv, gx + 10, gy + 10, st.kicker, 2, RED);
    drawPic(cv, st.pic, gx + GW - 62, gy + 8, 52);
    const headEnd = drawPara(cv, gx + 10, gy + 34, st.head, GW - 72, 3, INK, 24);
    drawPara(cv, gx + 10, headEnd + 6, st.deck, GW - 20, 2, SLATE, 15);
  });

  // ---- by the numbers (number stacked above its label)
  const NY = 728;
  cv.rect(M, NY, R - M, 116, NAVY);
  drawText(cv, M + 12, NY + 10, "BY THE NUMBERS", 2, GOLD);
  const colW = Math.floor((R - M - 24) / 3);
  NUMBERS.forEach(([num, label], i) => {
    const cx = M + 12 + (i % 3) * colW;
    const cy = NY + 36 + Math.floor(i / 3) * 40;
    drawText(cv, cx, cy, num, 3, WHITE);
    drawText(cv, cx, cy + 20, label, 2, CREAM);
  });

  // ---- wire ticker
  const TY = 860;
  cv.rect(M, TY, R - M, 58, INK);
  drawText(cv, M + 10, TY + 8, "THE WIRE", 2, GOLD);
  drawPara(cv, M + 10, TY + 30, TICKER, R - M - 20, 1, WHITE, 13);

  // ---- footer
  cv.hline(M, 934, R - M, INK, 2);
  drawTextCentered(cv, W / 2, 948, "DRAWN ENTIRELY IN CODE - NO PHOTOS, NO FONTS, NO NETWORK", 2, SLATE);
  drawTextCentered(
    cv,
    W / 2,
    970,
    "SOURCES: AP, BBC, CNN, REUTERS, BERKSHIRE HATHAWAY - THURSDAY 3 DECEMBER 2026",
    2,
    SLATE
  );
  return cv;
}

// ---------------------------------------------------------------- main
function main() {
  const here = dirname(fileURLToPath(import.meta.url));
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || join(here, "out");
  mkdirSync(outDir, { recursive: true });

  let hero: { w: number; h: number; rgb: Uint8Array } | null = null;
  const heroPath = join(here, "assets", "hero.png");
  if (existsSync(heroPath)) {
    try {
      hero = decodePng(readFileSync(heroPath));
      console.log(`hero: ${hero.w}x${hero.h} decoded OK`);
    } catch (e) {
      console.log(`hero decode failed (${(e as Error).message}); falling back to pictograms`);
      hero = null;
    }
  } else {
    console.log("hero.png not found; falling back to pictograms");
  }

  const page = drawPage(hero);
  const png = encodePng(page);
  const outPath = join(outDir, "entry.png");
  writeFileSync(outPath, png);
  console.log(`wrote ${outPath} (${png.length} bytes)`);
}

main();
