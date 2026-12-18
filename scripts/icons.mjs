// Generate extension icons (compass on a dark rounded square) with no dependencies.
// Each size is rendered directly from signed-distance shapes with supersampling,
// then written as a PNG. Usage: node scripts/icons.mjs [outDir]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

const outDir = process.argv[2] || 'public/icons';
const SIZES = [16, 32, 48, 128];
const SS = 8; // supersamples per axis

const BG_TOP = [17, 24, 39];
const BG_BOTTOM = [5, 8, 14];
const RING = [45, 212, 191];
const NORTH = [94, 234, 212];
const SOUTH = [17, 94, 89];

// Signed distances (negative = inside), coordinates in [0,1]
const sdRoundRect = (x, y, r) => {
  const qx = Math.abs(x - 0.5) - (0.5 - r), qy = Math.abs(y - 0.5) - (0.5 - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};
const sdRing = (x, y, r, w) => Math.abs(Math.hypot(x - 0.5, y - 0.5) - r) - w / 2;
const sdCircle = (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) - r;
// Point inside triangle test, returned as -1 / 1
const inTri = (px, py, a, b, c) => {
  const s = (p1, p2) => (px - p2[0]) * (p1[1] - p2[1]) - (p1[0] - p2[0]) * (py - p2[1]);
  const d1 = s(a, b), d2 = s(b, c), d3 = s(c, a);
  const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
};

function shade(x, y, size) {
  const small = size <= 16;
  if (sdRoundRect(x, y, 0.22) > 0) return null;
  const t = y;
  let col = BG_TOP.map((c, i) => c + (BG_BOTTOM[i] - c) * t);
  const ringR = small ? 0.33 : 0.32, ringW = small ? 0.1 : size <= 32 ? 0.075 : 0.055;
  if (sdRing(x, y, ringR, ringW) < 0) col = RING;
  // Ticks at N/E/S/W on larger sizes
  if (size >= 48) {
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const ax = Math.abs((x - 0.5) * dy - (y - 0.5) * dx); // distance from tick axis
      const along = (x - 0.5) * dx + (y - 0.5) * dy;
      if (ax < 0.018 && along > 0.2 && along < 0.25) col = RING;
    }
  }
  // Needle pointing north-east
  const L = small ? 0.24 : 0.22, W = small ? 0.1 : 0.075;
  const ux = Math.SQRT1_2, uy = -Math.SQRT1_2, vx = -uy, vy = ux;
  const tip = [0.5 + ux * L, 0.5 + uy * L], tail = [0.5 - ux * L, 0.5 - uy * L];
  const l = [0.5 + vx * W, 0.5 + vy * W], r = [0.5 - vx * W, 0.5 - vy * W];
  const c = [0.5, 0.5];
  if (inTri(x, y, tip, l, c) || inTri(x, y, tip, r, c)) col = NORTH;
  else if (inTri(x, y, tail, l, c) || inTri(x, y, tail, r, c)) col = SOUTH;
  if (!small && sdCircle(x, y, 0.5, 0.5, 0.028) < 0) col = BG_TOP;
  return col;
}

// Chrome Web Store: the 128px icon is 96px artwork with 16px transparent padding
const PAD = { 128: 16 / 128 };

function render(size) {
  const pad = PAD[size] || 0, k = 1 / (1 - 2 * pad);
  const px = Buffer.alloc(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sj = 0; sj < SS; sj++) for (let si = 0; si < SS; si++) {
      const x = ((i + (si + 0.5) / SS) / size - pad) * k, y = ((j + (sj + 0.5) / SS) / size - pad) * k;
      const c = x < 0 || y < 0 || x > 1 || y > 1 ? null : shade(x, y, size * (1 - 2 * pad));
      if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
    }
    const o = (j * size + i) * 4, n = SS * SS;
    if (a) { px[o] = Math.round(r / a); px[o + 1] = Math.round(g / a); px[o + 2] = Math.round(b / a); }
    px[o + 3] = Math.round((a / n) * 255);
  }
  return png(size, px);
}

const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (buf) => { let c = -1; for (const x of buf) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
function png(size, rgba) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

mkdirSync(outDir, { recursive: true });
for (const s of [...SIZES, ...process.argv.slice(3).map(Number)]) writeFileSync(join(outDir, `${s}.png`), render(s));
console.log(`icons written to ${outDir}`);
