// Validates the pet sprite set against src/assets/manifest.ts.
//   npm run sprites:check
// Exit 0 = every file present and valid; 1 = something missing / wrong.
//
// Checks per file: exists, PNG, exact pixel size, has an alpha channel and (for
// 8-bit RGBA) that the background is really transparent. Pixel checks read the
// decoded image, so an opaque white "fake transparent" background is caught.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { transformWithOxc } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'public', 'assets', 'pets');

// Load the manifest without duplicating its file list (types are stripped with Vite's
// oxc transform; the manifest's only import is type-only).
const src = fs.readFileSync(path.join(root, 'src/assets/manifest.ts'), 'utf8');
const { code: js } = await transformWithOxc(src, 'manifest.ts', {});
const manifest = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);

function readPng(file) {
  const buf = fs.readFileSync(file);
  if (buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47 || buf.readUInt32BE(4) !== 0x0d0a1a0a) return { error: 'not a PNG file' };
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  const bitDepth = buf[24];
  const colorType = buf[25];
  const interlace = buf[28];
  let pos = 8;
  const idat = [];
  let hasTrns = false;
  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    if (type === 'IDAT') idat.push(buf.subarray(pos + 8, pos + 8 + len));
    if (type === 'tRNS') hasTrns = true;
    pos += 12 + len;
  }
  return { w, h, bitDepth, colorType, interlace, hasTrns, idat: Buffer.concat(idat) };
}

/** Decodes 8-bit, non-interlaced RGBA to an alpha plane. Returns null if unsupported. */
function alphaPlane(p) {
  if (p.bitDepth !== 8 || p.colorType !== 6 || p.interlace !== 0) return null;
  const bpp = 4;
  const stride = p.w * bpp;
  const raw = zlib.inflateSync(p.idat);
  const out = Buffer.alloc(p.h * stride);
  for (let y = 0; y < p.h; y++) {
    const ft = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const cur = out.subarray(y * stride, (y + 1) * stride);
    const prev = y > 0 ? out.subarray((y - 1) * stride, y * stride) : null;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0;
      const b = prev ? prev[i] : 0;
      const c = prev && i >= bpp ? prev[i - bpp] : 0;
      let v = line[i];
      if (ft === 1) v += a;
      else if (ft === 2) v += b;
      else if (ft === 3) v += (a + b) >> 1;
      else if (ft === 4) {
        const pa = Math.abs(b - c);
        const pb = Math.abs(a - c);
        const pc = Math.abs(a + b - 2 * c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      cur[i] = v & 255;
    }
  }
  const alpha = new Uint8Array(p.w * p.h);
  for (let i = 0; i < alpha.length; i++) alpha[i] = out[i * 4 + 3];
  return alpha;
}

let bad = 0;
let missing = 0;
const files = manifest.spriteFiles();
for (const f of files) {
  const name = path.basename(f.url);
  const file = path.join(dir, name);
  const fail = (msg) => {
    bad++;
    console.log(`[FAIL] ${name} — ${msg}`);
  };
  if (!fs.existsSync(file)) {
    missing++;
    console.log(`[MISSING] ${name}  (${f.role}, ${f.w}x${f.h})`);
    continue;
  }
  const p = readPng(file);
  if (p.error) {
    fail(p.error);
    continue;
  }
  if (p.w !== f.w || p.h !== f.h) {
    fail(`size ${p.w}x${p.h}, expected ${f.w}x${f.h}`);
    continue;
  }
  const hasAlpha = p.colorType === 4 || p.colorType === 6 || (p.colorType === 3 && p.hasTrns);
  if (!hasAlpha) {
    fail('no alpha channel (needs a transparent-background PNG)');
    continue;
  }
  const a = alphaPlane(p);
  if (!a) {
    console.log(`[OK*]  ${name} — size + alpha channel OK (pixel check skipped: only 8-bit RGBA is inspected)`);
    continue;
  }
  const px = (x, y) => a[y * p.w + x];
  const corners = [px(0, 0), px(p.w - 1, 0), px(0, Math.floor(p.h / 2)), px(p.w - 1, Math.floor(p.h / 2))];
  if (corners.some((v) => v > 8)) {
    fail('background is not transparent (corner/edge pixels are opaque)');
    continue;
  }
  let opaque = 0;
  for (let i = 0; i < a.length; i++) if (a[i] > 16) opaque++;
  const cover = opaque / a.length;
  if (f.role === 'accessory' && cover > 0.6) {
    fail(`accessory layer covers ${(cover * 100).toFixed(0)}% of the canvas; it must contain only the accessory`);
    continue;
  }
  if (f.role !== 'accessory' && cover < 0.1) {
    fail(`only ${(cover * 100).toFixed(0)}% of the canvas is filled; the subject looks too small or missing`);
    continue;
  }
  if (f.role === 'base') {
    // The pet is cut off by the counter, so its bottom edge must be filled.
    let bottom = 0;
    for (let x = Math.floor(p.w * 0.35); x < Math.floor(p.w * 0.65); x++) if (px(x, p.h - 1) > 200) bottom++;
    if (bottom < p.w * 0.1) {
      fail('bottom edge is empty: the body must run to the bottom of the canvas (it stands behind the counter)');
      continue;
    }
  }
  console.log(`[OK]   ${name} (${f.role}, ${p.w}x${p.h}, fill ${(cover * 100).toFixed(0)}%)`);
}

const ok = files.length - bad - missing;
console.log(`\nsprites: ${ok}/${files.length} OK, ${missing} missing, ${bad} invalid`);
if (missing === 0 && bad === 0) {
  console.log(manifest.SPRITES_AVAILABLE ? 'SPRITES_AVAILABLE is true: the game uses these files.' : 'All good. Now set SPRITES_AVAILABLE = true in src/assets/manifest.ts.');
}
process.exit(missing === 0 && bad === 0 ? 0 : 1);
