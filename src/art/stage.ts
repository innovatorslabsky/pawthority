// Procedural scene art. Everything is drawn once into Phaser CanvasTextures with the
// Canvas2D API (no image files), then shown as plain images. Static art is baked
// because Graphics objects are re-tessellated every frame and would cost far more.
//
// Palette: cream paper, brown wood, navy ink, red / green stamp ink.

import Phaser from 'phaser';
import { mulberry32, type Rng } from '../rng';
import { H, W } from '../ui';

type C = CanvasRenderingContext2D;

/** Where a pet's feet meet the counter top (pet containers are bottom-anchored here). */
export const PET_BASE_Y = 612;
/** The counter layer is a 540 x COUNTER_H image placed at y = COUNTER_Y. */
export const COUNTER_Y = 580;
const COUNTER_H = 190;
/** Patience bar slot (recessed tray in the counter fascia). */
export const BAR = { x: 58, y: 669, w: 424, h: 28 } as const;

export const TEX_BG = 'stage-bg';
export const TEX_COUNTER = 'stage-counter';
export const TEX_DESK = 'desk-full';
export const TEX_CERT = 'cert-paper';
export const TEX_SHADOW = 'pet-shadow';
/** Warm multiply tint for pet sprites so they sit in the same late-afternoon light as the booth. */
export const PET_TINT = 0xfff0dc;
export const SHADOW_SIZE = { w: 292, h: 54 } as const;
/** Soft contact shadow sits on the counter top, just in front of where the pet stands. */
export const SHADOW_Y = PET_BASE_Y + 6;
export const CERT = { w: 460, h: 600, pad: 10 } as const;

// ------------------------------------------------------------------ helpers

function rp(c: C, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function lin(c: C, x0: number, y0: number, x1: number, y1: number, stops: Array<[number, string]>): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  for (const [o, col] of stops) g.addColorStop(o, col);
  return g;
}

function shadow(c: C, blur: number, dy: number, alpha = 0.35): void {
  c.shadowColor = `rgba(20,10,0,${alpha})`;
  c.shadowBlur = blur;
  c.shadowOffsetX = 0;
  c.shadowOffsetY = dy;
}

function noShadow(c: C): void {
  c.shadowColor = 'transparent';
  c.shadowBlur = 0;
  c.shadowOffsetX = 0;
  c.shadowOffsetY = 0;
}

/** Wavy thin lines clipped to a rectangle: reads as wood grain. */
function grain(c: C, rng: Rng, x: number, y: number, w: number, h: number, count: number, strength = 1): void {
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  for (let i = 0; i < count; i++) {
    const len = 50 + rng() * w * 0.7;
    const x0 = x - 20 + rng() * (w - len + 40);
    const y0 = y + rng() * h;
    const dark = rng() > 0.45;
    c.strokeStyle = dark ? `rgba(60,30,10,${(0.06 + rng() * 0.12) * strength})` : `rgba(255,235,200,${(0.05 + rng() * 0.1) * strength})`;
    c.lineWidth = 0.7 + rng() * 1.6;
    c.beginPath();
    c.moveTo(x0, y0);
    c.bezierCurveTo(x0 + len * 0.3, y0 + (rng() - 0.5) * 5, x0 + len * 0.65, y0 + (rng() - 0.5) * 5, x0 + len, y0 + (rng() - 0.5) * 3);
    c.stroke();
  }
  c.restore();
}

function ensureCanvas(scene: Phaser.Scene, key: string, w: number, h: number, paint: (c: C) => void): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) throw new Error(`could not create canvas texture ${key}`);
  paint(tex.context);
  tex.refresh();
}

// -------------------------------------------------------------- finish layer

/**
 * Late-afternoon colour grade + vignette, painted LAST onto every baked texture so it
 * costs nothing per frame (no overlay quad, no shader). `oy` is the canvas' top edge in
 * scene coordinates, so the gradients line up across the separate textures.
 * Centre stays clear (the pet stands there); edges and corners fall off warmly.
 */
function grade(c: C, w: number, h: number, oy: number): void {
  c.save();
  // Only tint pixels that are already painted: the counter texture has a transparent strip above
  // the counter top, and tinting it would lay a pale band across the pet's paws.
  c.globalCompositeOperation = 'source-atop';
  c.translate(0, -oy);
  // 1. Overall warm wash (late-afternoon sun, not flat white).
  c.fillStyle = 'rgba(255,146,60,0.13)';
  c.fillRect(0, oy, w, h);
  // 2. Golden glow pouring in from the window, falling off toward the right.
  const glow = c.createRadialGradient(110, 340, 20, 110, 340, 620);
  glow.addColorStop(0, 'rgba(255,208,120,0.30)');
  glow.addColorStop(0.5, 'rgba(255,190,100,0.12)');
  glow.addColorStop(1, 'rgba(255,190,100,0)');
  c.fillStyle = glow;
  c.fillRect(0, oy, w, h);
  // 3. Vignette: clear around the pet, warm dark brown toward the corners.
  const vig = c.createRadialGradient(W / 2, 470, 240, W / 2, 470, 610);
  vig.addColorStop(0, 'rgba(52,22,6,0)');
  vig.addColorStop(0.5, 'rgba(52,22,6,0.2)');
  vig.addColorStop(1, 'rgba(52,22,6,0.58)');
  c.fillStyle = vig;
  c.fillRect(0, oy, w, h);
  c.restore();
}

// --------------------------------------------------------------------- wall

function drawWindow(c: C, rng: Rng): void {
  const x = 26;
  const y = 246;
  const w = 152;
  const h = 196;

  // Light spilling from the window across the wall (with a few dust motes floating in it).
  c.save();
  c.beginPath();
  c.rect(0, 0, W, 600);
  c.clip();
  const beam = lin(c, x + w, y, x + w + 260, y + 340, [
    [0, 'rgba(255,230,160,0.62)'],
    [1, 'rgba(255,220,140,0)'],
  ]);
  c.fillStyle = beam;
  c.beginPath();
  c.moveTo(x + w, y + 8);
  c.lineTo(x + w + 40, y + 8);
  c.lineTo(x + w + 330, y + 400);
  c.lineTo(x + w + 200, y + 430);
  c.lineTo(x + w, y + h - 10);
  c.closePath();
  c.fill();
  for (let i = 0; i < 26; i++) {
    const t = rng();
    c.fillStyle = `rgba(255,244,205,${0.25 + rng() * 0.35})`;
    c.beginPath();
    c.arc(x + w + 20 + t * 190 + rng() * 40, y + 20 + t * 260 + rng() * 60, 0.8 + rng() * 1.3, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();

  // Deep soft shadow the frame casts on the wall (gives the window real depth).
  shadow(c, 20, 9, 0.42);
  c.fillStyle = '#5e3418';
  rp(c, x - 10, y - 10, w + 20, h + 20, 13);
  c.fill();
  noShadow(c);
  // Mahogany frame with a bevel: light top/left, dark bottom/right.
  c.fillStyle = lin(c, x, y, x + w, y + h, [
    [0, '#a0602d'],
    [1, '#6a3a1a'],
  ]);
  rp(c, x - 10, y - 10, w + 20, h + 20, 13);
  c.fill();
  c.strokeStyle = 'rgba(255,214,150,0.55)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x - 8, y + h + 6);
  c.lineTo(x - 8, y - 6);
  c.lineTo(x + w + 6, y - 8);
  c.stroke();
  c.strokeStyle = 'rgba(30,12,2,0.6)';
  c.beginPath();
  c.moveTo(x + w + 8, y - 4);
  c.lineTo(x + w + 8, y + h + 8);
  c.lineTo(x - 4, y + h + 8);
  c.stroke();
  c.strokeStyle = '#3a1f0c';
  c.lineWidth = 2.5;
  rp(c, x - 10, y - 10, w + 20, h + 20, 13);
  c.stroke();

  // Glass: golden-hour sky, sun glow, warm clouds, layered rooftops.
  c.save();
  rp(c, x, y, w, h, 6);
  c.clip();
  c.fillStyle = lin(c, 0, y, 0, y + h, [
    [0, '#6fa6d6'],
    [0.38, '#b4d0e4'],
    [0.7, '#f7dca4'],
    [1, '#f2b184'],
  ]);
  c.fillRect(x, y, w, h);
  const sun = c.createRadialGradient(x + 38, y + h * 0.7, 4, x + 38, y + h * 0.7, 100);
  sun.addColorStop(0, 'rgba(255,248,205,0.95)');
  sun.addColorStop(0.35, 'rgba(255,226,150,0.5)');
  sun.addColorStop(1, 'rgba(255,210,130,0)');
  c.fillStyle = sun;
  c.fillRect(x, y, w, h);
  for (const [cx, cy, rx] of [
    [x + 40, y + 46, 22],
    [x + 62, y + 40, 28],
    [x + 100, y + 72, 24],
    [x + 122, y + 66, 18],
  ] as const) {
    c.fillStyle = 'rgba(255,238,214,0.92)';
    c.beginPath();
    c.ellipse(cx, cy, rx, rx * 0.5, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(244,184,150,0.55)'; // peach underside
    c.beginPath();
    c.ellipse(cx, cy + rx * 0.22, rx * 0.9, rx * 0.26, 0, 0, Math.PI * 2);
    c.fill();
  }
  // Two rows of rooftops: far (hazy) then near (darker, with lit windows).
  const rows: Array<{ colors: string[]; minH: number; varH: number; alpha: number }> = [
    { colors: ['#c7a3a8', '#b99aa6', '#c9aaa0'], minH: 38, varH: 34, alpha: 0.8 },
    { colors: ['#9a6f66', '#8a665f', '#a67b6c', '#7f6670'], minH: 24, varH: 36, alpha: 1 },
  ];
  rows.forEach((row, ri) => {
    let rx0 = x - 8;
    for (let i = 0; rx0 < x + w; i++) {
      const bw = 26 + rng() * 22;
      const bh = row.minH + rng() * row.varH;
      c.globalAlpha = row.alpha;
      c.fillStyle = row.colors[i % row.colors.length]!;
      c.fillRect(rx0, y + h - bh, bw, bh);
      c.globalAlpha = 1;
      if (ri === 1) {
        for (let wy = y + h - bh + 6; wy < y + h - 6; wy += 11) {
          for (let wx = rx0 + 5; wx < rx0 + bw - 6; wx += 9) {
            if (rng() > 0.55) {
              c.fillStyle = 'rgba(255,214,120,0.9)';
              c.fillRect(wx, wy, 4, 5);
            }
          }
        }
      }
      rx0 += bw + 2;
    }
  });
  // Inner shadow from the frame: the glass sits recessed.
  const top = lin(c, 0, y, 0, y + 30, [
    [0, 'rgba(40,16,2,0.5)'],
    [1, 'rgba(40,16,2,0)'],
  ]);
  c.fillStyle = top;
  c.fillRect(x, y, w, 30);
  const left = lin(c, x, 0, x + 24, 0, [
    [0, 'rgba(40,16,2,0.38)'],
    [1, 'rgba(40,16,2,0)'],
  ]);
  c.fillStyle = left;
  c.fillRect(x, y, 24, h);
  // Glare streaks.
  c.fillStyle = 'rgba(255,255,255,0.2)';
  c.beginPath();
  c.moveTo(x + 22, y);
  c.lineTo(x + 46, y);
  c.lineTo(x + 18, y + h);
  c.lineTo(x - 6, y + h);
  c.closePath();
  c.fill();
  c.restore();

  // Muntins (wood with a highlight edge).
  c.fillStyle = '#8a4f27';
  c.fillRect(x + w / 2 - 4, y, 8, h);
  c.fillRect(x, y + h * 0.46, w, 8);
  c.fillStyle = 'rgba(255,214,150,0.5)';
  c.fillRect(x + w / 2 - 4, y, 2, h);
  c.fillRect(x, y + h * 0.46, w, 2);

  // Curtains: terracotta panels with folds, tied back, hung from a brass rod.
  const curtain = (cx0: number, dir: 1 | -1): void => {
    const cw = 30;
    const left0 = dir === 1 ? cx0 : cx0 - cw;
    shadow(c, 8, 3, 0.35);
    c.fillStyle = '#b4503a';
    c.fillRect(left0, y - 14, cw, h + 24);
    noShadow(c);
    for (let i = 0; i < 5; i++) {
      c.fillStyle = i % 2 === 0 ? 'rgba(255,170,130,0.28)' : 'rgba(70,16,6,0.35)';
      c.fillRect(left0 + i * (cw / 5), y - 14, cw / 5 - 1, h + 24);
    }
    c.fillStyle = '#e9bf5c'; // tie-back
    c.fillRect(left0 - 1, y + h * 0.58, cw + 2, 6);
    c.fillStyle = 'rgba(30,12,2,0.4)';
    c.fillRect(left0 - 1, y + h * 0.58 + 5, cw + 2, 2);
  };
  curtain(x - 22, 1);
  curtain(x + w + 22, -1);
  // Brass rod + finials.
  c.fillStyle = lin(c, 0, y - 24, 0, y - 16, [
    [0, '#f4d27e'],
    [1, '#a8761f'],
  ]);
  c.fillRect(x - 36, y - 22, w + 72, 7);
  c.beginPath();
  c.arc(x - 38, y - 18, 6, 0, Math.PI * 2);
  c.arc(x + w + 38, y - 18, 6, 0, Math.PI * 2);
  c.fill();

  // Sill: thick, with a lit top edge.
  shadow(c, 10, 5, 0.4);
  c.fillStyle = lin(c, 0, y + h + 8, 0, y + h + 30, [
    [0, '#d9a066'],
    [1, '#8a5430'],
  ]);
  rp(c, x - 24, y + h + 8, w + 48, 22, 6);
  c.fill();
  noShadow(c);
  c.fillStyle = 'rgba(255,230,180,0.6)';
  c.fillRect(x - 22, y + h + 9, w + 44, 2.5);
  const px = x + 52;
  const py = y + h + 10;
  c.fillStyle = '#3f8a50';
  for (const a of [-0.9, -0.4, 0.05, 0.5, 0.95]) {
    c.save();
    c.translate(px, py - 18);
    c.rotate(a);
    c.beginPath();
    c.ellipse(0, -16, 7, 18, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  c.fillStyle = 'rgba(180,230,160,0.35)';
  c.beginPath();
  c.ellipse(px - 4, py - 44, 4, 12, -0.4, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#c4673e';
  c.beginPath();
  c.moveTo(px - 17, py - 26);
  c.lineTo(px + 17, py - 26);
  c.lineTo(px + 12, py);
  c.lineTo(px - 12, py);
  c.closePath();
  c.fill();
  c.fillStyle = '#a4522f';
  c.fillRect(px - 19, py - 30, 38, 6);
}

function drawNoticeBoard(c: C, rng: Rng): void {
  const x = 392;
  const y = 252;
  const w = 128;
  const h = 150;
  // Frame: thick mahogany, bevelled, with a deep drop shadow on the wall.
  shadow(c, 16, 8, 0.42);
  c.fillStyle = '#5a3118';
  rp(c, x - 9, y - 9, w + 18, h + 18, 10);
  c.fill();
  noShadow(c);
  c.fillStyle = lin(c, x, y, x + w, y + h, [
    [0, '#8e5428'],
    [1, '#5a3118'],
  ]);
  rp(c, x - 9, y - 9, w + 18, h + 18, 10);
  c.fill();
  c.strokeStyle = 'rgba(255,214,150,0.5)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x - 7, y + h + 5);
  c.lineTo(x - 7, y - 5);
  c.lineTo(x + w + 5, y - 7);
  c.stroke();
  // Cork: richer, with three tones of speckle.
  c.fillStyle = lin(c, x, y, x + w, y + h, [
    [0, '#d9a468'],
    [1, '#a8713d'],
  ]);
  rp(c, x, y, w, h, 5);
  c.fill();
  c.save();
  rp(c, x, y, w, h, 5);
  c.clip();
  for (let i = 0; i < 230; i++) {
    const r = rng();
    c.fillStyle = r > 0.66 ? 'rgba(90,50,20,0.28)' : r > 0.33 ? 'rgba(255,230,185,0.3)' : 'rgba(150,90,40,0.3)';
    c.fillRect(x + rng() * w, y + rng() * h, 1.5 + rng() * 1.5, 1.5 + rng() * 1.5);
  }
  // Cork sits recessed inside the frame.
  const itop = lin(c, 0, y, 0, y + 14, [
    [0, 'rgba(30,12,2,0.45)'],
    [1, 'rgba(30,12,2,0)'],
  ]);
  c.fillStyle = itop;
  c.fillRect(x, y, w, 14);
  const ileft = lin(c, x, 0, x + 12, 0, [
    [0, 'rgba(30,12,2,0.35)'],
    [1, 'rgba(30,12,2,0)'],
  ]);
  c.fillStyle = ileft;
  c.fillRect(x, y, 12, h);
  c.restore();

  const sheets: Array<[number, number, number, number, number, string]> = [
    [x + 10, y + 12, 50, 62, -0.07, '#fbf3dc'],
    [x + 68, y + 18, 48, 54, 0.05, '#dfeaf3'],
    [x + 26, y + 84, 62, 52, -0.03, '#f7e3dc'],
    [x + 84, y + 84, 34, 44, 0.08, '#f4ecb8'],
  ];
  // A sagging red string between two of the pins.
  c.strokeStyle = 'rgba(190,50,40,0.85)';
  c.lineWidth = 1.4;
  c.beginPath();
  c.moveTo(x + 36, y + 17);
  c.quadraticCurveTo(x + 76, y + 46, x + 92, y + 23);
  c.stroke();
  sheets.forEach(([sx, sy, sw, sh, rot, col], idx) => {
    c.save();
    c.translate(sx + sw / 2, sy + sh / 2);
    c.rotate(rot);
    shadow(c, 7, 4, 0.5);
    c.fillStyle = col;
    c.fillRect(-sw / 2, -sh / 2, sw, sh);
    noShadow(c);
    // Curled bottom-right corner.
    c.fillStyle = 'rgba(0,0,0,0.12)';
    c.beginPath();
    c.moveTo(sw / 2, sh / 2 - 9);
    c.lineTo(sw / 2, sh / 2);
    c.lineTo(sw / 2 - 9, sh / 2);
    c.closePath();
    c.fill();
    c.fillStyle = 'rgba(31,43,77,0.55)';
    if (idx === 0) {
      // Paw print.
      c.beginPath();
      c.ellipse(0, 8, 11, 9, 0, 0, Math.PI * 2);
      c.fill();
      for (const [dx, dy] of [
        [-13, -8],
        [-5, -16],
        [5, -16],
        [13, -8],
      ] as const) {
        c.beginPath();
        c.ellipse(dx, dy, 4, 5, 0, 0, Math.PI * 2);
        c.fill();
      }
    } else if (idx === 3) {
      c.fillStyle = 'rgba(180,60,40,0.75)'; // a little red "NO" stamp
      c.beginPath();
      c.arc(0, 2, 10, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(255,244,214,0.9)';
      c.fillRect(-6, 0, 12, 4);
    } else {
      for (let i = 0; i < 5; i++) c.fillRect(-sw / 2 + 7, -sh / 2 + 9 + i * 9, sw - 14 - (i % 2) * 12, 2.5);
    }
    // Pin with its own little cast shadow.
    c.fillStyle = 'rgba(0,0,0,0.3)';
    c.beginPath();
    c.ellipse(1.8, -sh / 2 + 7, 4.2, 3, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#d2453d';
    c.beginPath();
    c.arc(0, -sh / 2 + 5, 4.2, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.7)';
    c.beginPath();
    c.arc(-1.2, -sh / 2 + 3.8, 1.4, 0, Math.PI * 2);
    c.fill();
    c.restore();
  });
}

function drawDeskArea(c: C, rng: Rng, y0: number, y1: number): void {
  c.fillStyle = lin(c, 0, y0, 0, y1, [
    [0, '#6e4527'],
    [1, '#3a2213'],
  ]);
  c.fillRect(0, y0, W, y1 - y0);
  // Planks running left-right.
  for (let y = y0 + 6; y < y1; y += 44) {
    c.fillStyle = 'rgba(0,0,0,0.3)';
    c.fillRect(0, y, W, 2.5);
    c.fillStyle = 'rgba(255,225,180,0.07)';
    c.fillRect(0, y + 2.5, W, 1.5);
  }
  grain(c, rng, 0, y0, W, y1 - y0, 220, 1.3);
  // Brass trim along the front edge of the counter.
  c.fillStyle = lin(c, 0, y0 - 6, 0, y0 + 6, [
    [0, '#f0cd75'],
    [0.5, '#c89530'],
    [1, '#8f6516'],
  ]);
  c.fillRect(0, y0 - 6, W, 11);
}

function paintBackground(c: C): void {
  const rng = mulberry32(0x57a11);
  // Wall: golden plaster with soft stripes, a darker wainscot below a picture rail.
  c.fillStyle = lin(c, 0, 0, 0, 640, [
    [0, '#f2d79c'],
    [1, '#d8a45f'],
  ]);
  c.fillRect(0, 0, W, 700);
  for (let x = 0; x < W; x += 54) {
    c.fillStyle = 'rgba(120,70,20,0.09)';
    c.fillRect(x, 0, 26, 700);
    c.fillStyle = 'rgba(255,240,200,0.07)';
    c.fillRect(x + 26, 0, 2, 700);
  }
  // Wallpaper speckle.
  for (let i = 0; i < 320; i++) {
    c.fillStyle = 'rgba(110,70,30,0.08)';
    c.fillRect(rng() * W, rng() * 640, 2, 2);
  }
  // Wainscot: richer wood panels with a lit rail, behind the counter props and the pet's lower body.
  const WS = 536;
  c.fillStyle = lin(c, 0, WS, 0, 600, [
    [0, '#b2702f'],
    [1, '#8a5222'],
  ]);
  c.fillRect(0, WS, W, 600 - WS);
  for (let x = 0; x < W; x += 90) {
    c.fillStyle = 'rgba(40,16,4,0.45)';
    c.fillRect(x, WS, 2.5, 64);
    c.fillStyle = 'rgba(255,214,150,0.22)';
    c.fillRect(x + 2.5, WS, 1.5, 64);
    c.strokeStyle = 'rgba(40,16,4,0.3)';
    c.lineWidth = 1.5;
    c.strokeRect(x + 12, WS + 14, 66, 42);
  }
  grain(c, rng, 0, WS, W, 64, 60, 1);
  c.fillStyle = '#6a3b19'; // rail
  c.fillRect(0, WS - 7, W, 9);
  c.fillStyle = 'rgba(255,224,170,0.55)';
  c.fillRect(0, WS - 7, W, 2);
  const rail = lin(c, 0, WS + 2, 0, WS + 18, [
    [0, 'rgba(30,10,0,0.4)'],
    [1, 'rgba(30,10,0,0)'],
  ]);
  c.fillStyle = rail;
  c.fillRect(0, WS + 2, W, 16);
  drawWindow(c, rng);
  drawNoticeBoard(c, rng);
  // Player desk.
  drawDeskArea(c, rng, 746, H);
  const dv = c.createRadialGradient(W / 2, 860, 100, W / 2, 860, 420);
  dv.addColorStop(0, 'rgba(255,220,160,0.10)');
  dv.addColorStop(1, 'rgba(0,0,0,0.38)');
  c.fillStyle = dv;
  c.fillRect(0, 746, W, H - 746);
  grade(c, W, H, 0);
}

// ------------------------------------------------------------------ counter

function booklet(c: C, cx: number, baseY: number, rot: number, cover: string, coverDark: string): void {
  c.save();
  c.translate(cx, baseY);
  c.rotate(rot);
  shadow(c, 5, 3, 0.4);
  c.fillStyle = cover;
  rp(c, -19, -58, 38, 58, 4);
  c.fill();
  noShadow(c);
  c.fillStyle = coverDark;
  c.fillRect(-19, -58, 5, 58);
  c.fillStyle = '#f2e6c4';
  c.fillRect(15, -55, 4, 52);
  c.strokeStyle = '#e9bf5c';
  c.lineWidth = 1.6;
  rp(c, -11, -52, 25, 46, 3);
  c.stroke();
  c.beginPath();
  c.arc(2, -33, 8.5, 0, Math.PI * 2);
  c.stroke();
  c.fillStyle = '#e9bf5c';
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 5.5 : 2.4;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    c.lineTo(2 + Math.cos(a) * r, -33 + Math.sin(a) * r);
  }
  c.closePath();
  c.fill();
  c.fillRect(-6, -17, 16, 2);
  c.restore();
}

function paintCounter(c: C): void {
  const rng = mulberry32(0xc0de);
  const oy = COUNTER_Y;
  const Y = (y: number): number => y - oy; // absolute scene y -> canvas y

  // Counter top (a slab seen slightly from above).
  c.fillStyle = lin(c, 0, Y(596), 0, Y(642), [
    [0, '#f4bf74'],
    [1, '#c98943'],
  ]);
  c.fillRect(-4, Y(596), W + 8, 46);
  grain(c, rng, 0, Y(596), W, 46, 120, 1.25);
  // Soft reflection of the window light on the polished top.
  const sheen = lin(c, 0, 0, W, 0, [
    [0, 'rgba(255,236,190,0.38)'],
    [0.45, 'rgba(255,236,190,0.05)'],
    [1, 'rgba(255,236,190,0)'],
  ]);
  c.fillStyle = sheen;
  c.fillRect(0, Y(598), W, 20);
  c.fillStyle = 'rgba(255,250,235,0.55)';
  c.fillRect(0, Y(596), W, 3);
  // Front lip.
  c.fillStyle = '#8a5a34';
  c.fillRect(0, Y(642), W, 5);
  c.fillStyle = 'rgba(255,230,190,0.35)';
  c.fillRect(0, Y(642), W, 1.5);

  // Fascia with vertical boards.
  c.fillStyle = lin(c, 0, Y(647), 0, Y(748), [
    [0, '#a8622f'],
    [1, '#7a4421'],
  ]);
  c.fillRect(0, Y(647), W, 101);
  grain(c, rng, 0, Y(647), W, 101, 150, 1.3);
  for (let x = 34; x < W; x += 68) {
    c.fillStyle = 'rgba(40,22,10,0.55)';
    c.fillRect(x, Y(647), 2.5, 101);
    c.fillStyle = 'rgba(255,225,180,0.18)';
    c.fillRect(x + 2.5, Y(647), 1.5, 101);
  }
  // Raised panels on each board below the tray (lit top/left, dark bottom/right bevel).
  for (let x = 34; x < W; x += 68) {
    const px0 = x + 8;
    const pw = 52;
    const py0 = Y(712);
    const ph = 22;
    c.fillStyle = 'rgba(255,210,150,0.28)';
    c.fillRect(px0, py0, pw, 2);
    c.fillRect(px0, py0, 2, ph);
    c.fillStyle = 'rgba(30,12,2,0.5)';
    c.fillRect(px0, py0 + ph - 2, pw, 2);
    c.fillRect(px0 + pw - 2, py0, 2, ph);
    c.fillStyle = '#e9bf5c';
    c.beginPath();
    c.arc(px0 + 5, py0 + 5, 1.6, 0, Math.PI * 2);
    c.arc(px0 + pw - 5, py0 + 5, 1.6, 0, Math.PI * 2);
    c.fill();
  }
  // Lower trim + soft shadow thrown onto the desk.
  c.fillStyle = '#54301a';
  c.fillRect(0, Y(740), W, 8);
  const sh = lin(c, 0, Y(748), 0, Y(768), [
    [0, 'rgba(0,0,0,0.45)'],
    [1, 'rgba(0,0,0,0)'],
  ]);
  c.fillStyle = sh;
  c.fillRect(0, Y(748), W, 20);

  // Patience tray: brass rim around a dark recessed slot.
  shadow(c, 6, 3, 0.4);
  c.fillStyle = lin(c, 0, Y(659), 0, Y(707), [
    [0, '#f0cd75'],
    [1, '#a8761f'],
  ]);
  rp(c, 44, Y(659), 452, 48, 13);
  c.fill();
  noShadow(c);
  c.fillStyle = '#25160d';
  rp(c, 49, Y(664), 442, 38, 10);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.08)';
  rp(c, 52, Y(698), 436, 2, 1);
  c.fill();
  for (const rx of [56, 484]) {
    c.fillStyle = '#d8b25a';
    c.beginPath();
    c.arc(rx, Y(683), 2.2, 0, Math.PI * 2);
    c.fill();
  }

  // ---- Props on the counter top ----
  // Loose papers.
  c.save();
  shadow(c, 4, 2, 0.3);
  c.fillStyle = '#f6ebcf';
  rp(c, 20, Y(613), 96, 7, 2);
  c.fill();
  c.fillStyle = '#ead9ac';
  rp(c, 24, Y(618), 92, 5, 2);
  c.fill();
  c.restore();
  // Passports, fanned.
  booklet(c, 40, Y(617), -0.16, '#7a2430', '#561823');
  booklet(c, 66, Y(618), 0.04, '#27386b', '#1a2750');
  booklet(c, 92, Y(617), 0.2, '#1f5b46', '#144032');

  // Service bell.
  c.save();
  shadow(c, 5, 3, 0.4);
  c.fillStyle = '#a07318';
  c.beginPath();
  c.ellipse(146, Y(617), 24, 6, 0, 0, Math.PI * 2);
  c.fill();
  noShadow(c);
  const dome = lin(c, 128, Y(600), 164, Y(617), [
    [0, '#ffe08a'],
    [0.5, '#e0a93a'],
    [1, '#a9791c'],
  ]);
  c.fillStyle = dome;
  c.beginPath();
  c.moveTo(130, Y(615));
  c.bezierCurveTo(130, Y(588), 162, Y(588), 162, Y(615));
  c.closePath();
  c.fill();
  c.fillStyle = '#ffe9a8';
  c.beginPath();
  c.arc(146, Y(591), 4, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.55)';
  c.lineWidth = 2.2;
  c.beginPath();
  c.arc(146, Y(609), 12, Math.PI * 1.1, Math.PI * 1.45);
  c.stroke();
  c.restore();

  // Ink pot with a quill.
  c.save();
  shadow(c, 5, 3, 0.4);
  c.fillStyle = lin(c, 386, 0, 424, 0, [
    [0, '#3d5ca8'],
    [0.5, '#25397a'],
    [1, '#16224d'],
  ]);
  rp(c, 386, Y(590), 38, 29, 9);
  c.fill();
  noShadow(c);
  c.fillStyle = '#10183a';
  rp(c, 395, Y(582), 20, 11, 3);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.3)';
  rp(c, 391, Y(596), 4, 15, 2);
  c.fill();
  // Quill.
  c.strokeStyle = '#5a3b28';
  c.lineWidth = 2.5;
  c.beginPath();
  c.moveTo(408, Y(586));
  c.lineTo(436, Y(548));
  c.stroke();
  c.fillStyle = '#f6ebcf';
  c.beginPath();
  c.moveTo(436, Y(548));
  c.quadraticCurveTo(456, Y(540), 448, Y(566));
  c.quadraticCurveTo(440, Y(560), 428, Y(560));
  c.closePath();
  c.fill();
  c.restore();

  // Rubber stamp.
  c.save();
  shadow(c, 5, 3, 0.4);
  c.fillStyle = '#8f2b26';
  rp(c, 448, Y(606), 44, 12, 3);
  c.fill();
  noShadow(c);
  c.fillStyle = lin(c, 0, Y(597), 0, Y(607), [
    [0, '#e4e8ee'],
    [1, '#8e949e'],
  ]);
  c.fillRect(452, Y(597), 36, 10);
  c.fillStyle = lin(c, 459, 0, 481, 0, [
    [0, '#c28a55'],
    [1, '#8a5a34'],
  ]);
  rp(c, 459, Y(568), 22, 31, 8);
  c.fill();
  c.fillStyle = '#d3a26a';
  c.beginPath();
  c.arc(470, Y(565), 13, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.35)';
  c.beginPath();
  c.arc(465, Y(561), 4.5, 0, Math.PI * 2);
  c.fill();
  c.restore();
  grade(c, W, COUNTER_H, COUNTER_Y);
}

// ------------------------------------------------------------------- result

function paintDesk(c: C): void {
  const rng = mulberry32(0xde5c);
  drawDeskArea(c, rng, 0, H);
  // The brass trim strip is for the counter edge; cover it on the full desk.
  c.fillStyle = '#5f4029';
  c.fillRect(0, 0, W, 8);
  const v = c.createRadialGradient(W / 2, H * 0.4, 120, W / 2, H * 0.4, 640);
  v.addColorStop(0, 'rgba(255,225,170,0.14)');
  v.addColorStop(1, 'rgba(0,0,0,0.5)');
  c.fillStyle = v;
  c.fillRect(0, 0, W, H);
  grade(c, W, H, 0);
}

function paintCertificate(c: C): void {
  const rng = mulberry32(0xce87);
  const { w, h, pad } = CERT;
  shadow(c, 18, 8, 0.5);
  c.fillStyle = '#f6ebcf';
  c.fillRect(pad, pad, w - pad * 2, h - pad * 2);
  noShadow(c);
  c.fillStyle = lin(c, 0, pad, 0, h - pad, [
    [0, '#faf1d8'],
    [1, '#ecdcae'],
  ]);
  c.fillRect(pad, pad, w - pad * 2, h - pad * 2);
  for (let i = 0; i < 520; i++) {
    c.fillStyle = rng() > 0.5 ? 'rgba(140,100,40,0.10)' : 'rgba(255,255,255,0.35)';
    c.fillRect(pad + rng() * (w - pad * 2), pad + rng() * (h - pad * 2), 1.6, 1.6);
  }
  // Double border: heavy navy outside, thin ink inside, notched corners.
  c.strokeStyle = '#1f2b4d';
  c.lineWidth = 6;
  c.strokeRect(pad + 12, pad + 12, w - pad * 2 - 24, h - pad * 2 - 24);
  c.lineWidth = 1.8;
  c.strokeRect(pad + 24, pad + 24, w - pad * 2 - 48, h - pad * 2 - 48);
  const corners: Array<[number, number]> = [
    [pad + 24, pad + 24],
    [w - pad - 24, pad + 24],
    [pad + 24, h - pad - 24],
    [w - pad - 24, h - pad - 24],
  ];
  c.fillStyle = '#f6ebcf';
  c.strokeStyle = '#1f2b4d';
  c.lineWidth = 2;
  for (const [cx, cy] of corners) {
    c.beginPath();
    c.arc(cx, cy, 9, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#b98a00';
    c.beginPath();
    c.arc(cx, cy, 3, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#f6ebcf';
  }
}

function paintShadow(c: C): void {
  const { w, h } = SHADOW_SIZE;
  // A circular radial gradient squashed into an ellipse: soft, no hard edge.
  c.save();
  c.translate(w / 2, h / 2);
  c.scale(1, h / w);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, w / 2);
  g.addColorStop(0, 'rgba(38,16,4,0.50)');
  g.addColorStop(0.5, 'rgba(38,16,4,0.28)');
  g.addColorStop(1, 'rgba(38,16,4,0)');
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, w / 2, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

// --------------------------------------------------------------------- API

/** Bakes every static texture once; safe to call again on scene restart. */
export function ensureStageTextures(scene: Phaser.Scene): void {
  ensureCanvas(scene, TEX_BG, W, H, paintBackground);
  ensureCanvas(scene, TEX_COUNTER, W, COUNTER_H, paintCounter);
  ensureCanvas(scene, TEX_SHADOW, SHADOW_SIZE.w, SHADOW_SIZE.h, paintShadow);
}

export function ensureResultTextures(scene: Phaser.Scene): void {
  ensureCanvas(scene, TEX_DESK, W, H, paintDesk);
  ensureCanvas(scene, TEX_CERT, CERT.w, CERT.h, paintCertificate);
}
