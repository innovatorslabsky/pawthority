// Headless gameplay check: serves dist/ with `vite preview`, drives the real game
// with real keyboard / mouse input in Chromium, and asserts on live game state.
// Run via `npm run verify` (which builds first). Exit code 0 = pass.
//
// Browser: uses Playwright's default Chromium; set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
// to point at an existing Chrome/Chromium instead.

import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const PORT = 4179;
const BASE = `http://localhost:${PORT}/`;
const W = 540;
const H = 960;
// Button centres in game coordinates (see ShiftScene.buildButtons).
const BTN = { deny: [142.5, 830], letIn: [397.5, 830] };

let failures = 0;
const check = (name, ok, extra = '') => {
  if (!ok) failures++;
  console.log(`${ok ? '[PASS]' : '[FAIL]'} ${name}${extra ? ` — ${extra}` : ''}`);
};

async function startServer() {
  const proc = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', 'localhost'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  proc.stdout.on('data', (d) => (log += d));
  proc.stderr.on('data', (d) => (log += d));
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(BASE);
      if (r.ok) return proc;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  proc.kill();
  throw new Error(`preview server did not start:\n${log}`);
}

async function launch() {
  const opts = { args: ['--no-sandbox'] };
  const exe = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  if (exe) opts.executablePath = exe;
  return chromium.launch(opts);
}

const server = await startServer();
let browser;
try {
  browser = await launch();
  const ctx = await browser.newContext({
    viewport: { width: 540, height: 960 },
    permissions: ['clipboard-read', 'clipboard-write'],
  });

  const allErrors = [];
  async function open(query) {
    const page = await ctx.newPage();
    const errors = allErrors;
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
    page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()}`));
    page.on('response', (r) => r.status() >= 400 && errors.push(`http ${r.status()}: ${r.url()}`));
    await page.goto(`${BASE}${query}`);
    await page.waitForFunction(() => window.__PHASER_GAME__?.scene.isActive('Shift'), null, { timeout: 15000 });
    return page;
  }

  const shift = (page, expr) =>
    page.evaluate(`(() => { const s = window.__PHASER_GAME__.scene.getScene('Shift'); return ${expr}; })()`);
  const S_SHIFT = "window.__PHASER_GAME__.scene.getScene('Shift')";
  const resultData = (page) =>
    page.evaluate(() => window.__PHASER_GAME__.scene.getScene('Result').data0);

  // Screen position of a game-space point (canvas is FIT-scaled and centred).
  async function toScreen(page, gx, gy) {
    const r = await page.evaluate(() => {
      const b = document.querySelector('canvas').getBoundingClientRect();
      return { x: b.x, y: b.y, w: b.width, h: b.height };
    });
    return { x: r.x + (gx / W) * r.w, y: r.y + (gy / H) * r.h };
  }
  const click = async (page, [gx, gy]) => {
    const p = await toScreen(page, gx, gy);
    await page.mouse.click(p.x, p.y);
  };

  const waitInput = (page) =>
    page.waitForFunction(
      () => {
        const g = window.__PHASER_GAME__;
        const s = g.scene.getScene('Shift');
        return g.scene.isActive('Result') || s.state === 'waiting';
      },
      null,
      { timeout: 8000 },
    );

  /** Plays the whole shift. `choose(pet, i, rightAnswer)` returns 'in' | 'deny' and the input method. */
  async function play(page, choose) {
    for (let i = 0; i < 12; i++) {
      await waitInput(page);
      if (await page.evaluate(() => window.__PHASER_GAME__.scene.isActive('Result'))) return;
      const right = await shift(page, 's.rule.allows(s.pets[s.index]) ? "in" : "deny"');
      const idx = await shift(page, 's.index');
      const [decision, how] = choose(i, right);
      if (how === 'click') await click(page, decision === 'in' ? BTN.letIn : BTN.deny);
      else await page.keyboard.press(how);
      // Wait for the next pet or the result screen.
      await page.waitForFunction(
        (prev) => {
          const g = window.__PHASER_GAME__;
          return g.scene.isActive('Result') || g.scene.getScene('Shift').index !== prev;
        },
        idx,
        { timeout: 5000 },
      );
    }
    await page.waitForFunction(() => window.__PHASER_GAME__.scene.isActive('Result'), null, { timeout: 5000 });
  }

  // ---------- A. boot goes straight to the shift, seeded + deterministic ----------
  const a1 = await open('?debug=1&seed=42');
  check('page title is Pawthority', (await a1.title()) === 'Pawthority', await a1.title());
  check('boot goes straight into Shift (no menu)', await shift(a1, 'true'));
  check('Boot scene is not left running', await a1.evaluate(() => !window.__PHASER_GAME__.scene.isActive('Boot')));
  check(
    'self-hosted Fredoka font is loaded',
    await a1.evaluate(() => document.fonts.check('700 20px Fredoka') && document.fonts.check('500 20px Fredoka')),
  );
  check(
    'stage art textures are baked',
    await a1.evaluate(() => ['stage-bg', 'stage-counter', 'pet-shadow'].every((k) => window.__PHASER_GAME__.textures.exists(k))),
  );
  await waitInput(a1);
  check(
    'soft shadow sits on the counter under the pet and follows it',
    await shift(a1, 's.shadow && s.shadow.x === s.petRoot.x && s.shadow.y > 596 && s.shadow.y < 642 && s.shadow.depth > 20'),
  );
  const seq1 = await shift(a1, 's.pets.map(p => p.species).join(",")');
  const n = await shift(a1, 's.pets.length');
  check('shift has 12 pets', n === 12, String(n));
  const mix = await shift(a1, 's.pets.filter(p => s.rule.allows(p)).length');
  check('shift mixes allowed and denied pets', mix >= 3 && mix <= 9, `${mix} cats`);
  const a2 = await open('?debug=1&seed=42');
  const seq2 = await shift(a2, 's.pets.map(p => p.species).join(",")');
  check('same ?seed gives the same pets', seq1 === seq2, seq1);
  const a3 = await open('?debug=1&seed=43');
  const seq3 = await shift(a3, 's.pets.map(p => p.species).join(",")');
  check('different ?seed gives different pets', seq1 !== seq3);
  // Default seed is today's date (YYYYMMDD); read it back from the DBG panel text.
  const a4 = await open('?debug=1');
  const d = new Date();
  const today = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  await click(a4, [30, 930]);
  await a4.waitForTimeout(250);
  const panelText = await a4.evaluate(() => window.__PHASER_GAME__.scene.getScene('Debug').body.text);
  check('default seed is today (YYYYMMDD)', panelText.includes(`seed          ${today}`), today);
  await a4.close();
  await a2.close();
  await a3.close();

  // ---------- B. perfect play with keyboard (alternating D/ArrowRight, A/ArrowLeft) ----------
  const keyFor = (i, right) => (right === 'in' ? (i % 2 ? 'ArrowRight' : 'd') : i % 2 ? 'ArrowLeft' : 'a');
  await play(a1, (i, right) => [right, keyFor(i, right)]);
  let r = await resultData(a1);
  check('perfect play: 3 stars', r.stars === 3, JSON.stringify(r));
  check('perfect play: score 120, 0 strikes, streak 12', r.score === 120 && r.strikes === 0 && r.bestStreak === 12);
  check('Result scene is active', await a1.evaluate(() => window.__PHASER_GAME__.scene.isActive('Result')));

  // Next Shift is a placeholder: tapping it must not leave the Result scene.
  await click(a1, [270, 850]);
  await a1.waitForTimeout(300);
  check(
    'Next Shift placeholder does nothing',
    await a1.evaluate(() => window.__PHASER_GAME__.scene.isActive('Result')),
  );

  // Replay via Enter returns to a fresh shift.
  await a1.keyboard.press('Enter');
  await a1.waitForFunction(() => window.__PHASER_GAME__.scene.isActive('Shift'), null, { timeout: 5000 });
  check('Replay (Enter) restarts the shift', (await shift(a1, 's.index === 0 || s.index === -1')) && (await shift(a1, 's.score === 0')));

  // ---------- C. wrong answers by mouse click: strikes, streak reset, fail at 3 ----------
  await waitInput(a1);
  // First: one right answer to build a streak...
  const right0 = await shift(a1, 's.rule.allows(s.pets[s.index]) ? "in" : "deny"');
  await click(a1, right0 === 'in' ? BTN.letIn : BTN.deny);
  await a1.waitForFunction(() => window.__PHASER_GAME__.scene.getScene('Shift').index === 1, null, { timeout: 5000 });
  check('click: correct answer scores +10 and streak 1', (await shift(a1, 's.score === 10 && s.streak === 1')));
  // ...then wrong answers.
  for (let k = 1; k <= 3; k++) {
    await waitInput(a1);
    const right = await shift(a1, 's.rule.allows(s.pets[s.index]) ? "in" : "deny"');
    await click(a1, right === 'in' ? BTN.deny : BTN.letIn);
    if (k < 3) {
      await a1.waitForFunction((n) => window.__PHASER_GAME__.scene.getScene('Shift').strikes === n, k, { timeout: 3000 });
      check(`wrong answer #${k}: strikes=${k}, streak reset`, await shift(a1, `s.strikes === ${k} && s.streak === 0`));
      await a1.waitForFunction((n) => window.__PHASER_GAME__.scene.getScene('Shift').index === n + 1, k, { timeout: 3000 });
    }
  }
  await a1.waitForFunction(() => window.__PHASER_GAME__.scene.isActive('Result'), null, { timeout: 5000 });
  r = await resultData(a1);
  check('3 strikes end the shift early (failed, 0 stars)', r.failed === true && r.strikes === 3 && r.stars === 0, JSON.stringify(r));
  check('best streak kept after reset', r.bestStreak === 1);

  // ---------- D. patience timeout counts as a wrong decision ----------
  await a1.keyboard.press('r');
  await a1.waitForFunction(() => window.__PHASER_GAME__.scene.isActive('Shift'), null, { timeout: 5000 });
  const t0 = Date.now();
  await a1.waitForFunction(() => window.__PHASER_GAME__.scene.getScene('Shift').strikes === 1, null, { timeout: 8000 });
  const dt = Date.now() - t0;
  check('timeout after ~4s = strike', dt > 3600 && dt < 5500, `${dt} ms`);
  check('timeout resets streak', await shift(a1, 's.streak === 0'));

  // ---------- E. 2 stars / 1 star rules via a clean run with strikes ----------
  // One wrong answer then perfect = 2 stars (<=1 strike).
  await a1.keyboard.press('r').catch(() => undefined);
  await a1.close();
  const e = await open('?debug=1&seed=7');
  await play(e, (i, right) => (i === 3 ? [right === 'in' ? 'deny' : 'in', 'click'] : [right, 'click']));
  r = await resultData(e);
  check('1 strike, finished: 2 stars', r.stars === 2 && r.strikes === 1 && !r.failed, JSON.stringify(r));
  await e.close();
  const f = await open('?debug=1&seed=7');
  await play(f, (i, right) => (i === 2 || i === 6 ? [right === 'in' ? 'deny' : 'in', 'click'] : [right, 'click']));
  r = await resultData(f);
  check('2 strikes, finished: 1 star', r.stars === 1 && r.strikes === 2 && !r.failed, JSON.stringify(r));

  // ---------- F. debug panel + copy report ----------
  await f.keyboard.press('Enter'); // replay -> increments replays
  await f.waitForFunction(() => window.__PHASER_GAME__.scene.isActive('Shift'), null, { timeout: 5000 });
  await click(f, [30, 930]); // DBG button
  await f.waitForTimeout(200);
  check('DBG panel opens', await f.evaluate(() => window.__PHASER_GAME__.scene.getScene('Debug').open === true));
  const sheetTop = await f.evaluate(() => {
    const d = window.__PHASER_GAME__.scene.getScene('Debug');
    return d.sheet.list[0].getBounds().top;
  });
  check('DBG panel leaves banner, HUD and pet uncovered (sheet starts below y=690)', sheetTop >= 690, `top=${sheetTop}`);
  await click(f, [424, 809]); // Copy report button (inside the sheet)
  await f.waitForTimeout(400);
  const clip = await f.evaluate(() => navigator.clipboard.readText());
  let rep = null;
  try {
    rep = JSON.parse(clip);
  } catch {
    /* handled below */
  }
  check('Copy report puts JSON on the clipboard', rep !== null, rep ? '' : clip.slice(0, 80));
  check(
    'report has the P0 metrics',
    rep && ['msToFirstDecision', 'correct', 'wrong', 'strikes', 'shiftDurationMs', 'replays'].every((k) => k in rep),
    rep ? Object.keys(rep).join(',') : '',
  );
  check('report: replays counted (>=1) and seed recorded', rep && rep.replays >= 1 && rep.seed === '7', rep ? `replays=${rep.replays} seed=${rep.seed}` : '');
  check('tapping inside the panel keeps it open', await f.evaluate(() => window.__PHASER_GAME__.scene.getScene('Debug').open === true));
  const idxBefore = await shift(f, 's.index');
  await click(f, [270, 300]); // outside the sheet
  await f.waitForTimeout(200);
  check('tapping outside the panel closes it', await f.evaluate(() => window.__PHASER_GAME__.scene.getScene('Debug').open === false));
  check('closing tap does not trigger a decision', (await shift(f, 's.index')) === idxBefore && (await shift(f, 's.strikes')) === 0);
  await click(f, [30, 930]);
  await f.waitForTimeout(150);
  check('DBG button reopens the panel', await f.evaluate(() => window.__PHASER_GAME__.scene.getScene('Debug').open === true));
  await f.close();

  // First-decision time is recorded once the player acts.
  const g = await open('?debug=1&seed=9');
  await waitInput(g);
  await g.waitForTimeout(350);
  await g.keyboard.press('d');
  await g.waitForTimeout(100);
  await click(g, [30, 930]);
  await g.waitForTimeout(250);
  const gText = await g.evaluate(() => window.__PHASER_GAME__.scene.getScene('Debug').body.text);
  const m = /1st decision\s+(\d+) ms/.exec(gText);
  check('ms to first decision recorded', !!m && Number(m[1]) >= 300 && Number(m[1]) < 3000, m ? `${m[1]} ms` : gText);
  await g.close();

  // ---------- P2: pet presentation, impact effects, music + mute ----------
  const au = await open('?debug=1&seed=11');
  await au.waitForFunction(() => window.__PAWTHORITY_AUDIO__, null, { timeout: 10000 });
  await waitInput(au);
  check(
    'pet has a soft wall shadow behind it (lit sprites)',
    await shift(au, "s.petView.wallShadowKey !== null && s.petRoot.list[0].texture.key.startsWith('wallshadow-') && s.petRoot.list[0].alpha > 0.2"),
  );
  check(
    'stamp + impact effects are built once and reused',
    await shift(au, 's.stamps.approved && s.stamps.denied && s.ring && s.dots.length === 8'),
  );
  const audioStats = () => au.evaluate(() => window.__PAWTHORITY_AUDIO__.music.stats());
  await au.keyboard.press('d'); // first user input: unlocks audio and makes a decision
  await au.waitForFunction(() => window.__PAWTHORITY_AUDIO__.music.stats().playing, null, { timeout: 5000 }).catch(() => undefined);
  let st = await audioStats();
  check('music starts after the first input', st.playing === true && st.ctxState === 'running', JSON.stringify(st));
  const steps0 = st.stepsScheduled;
  await au.waitForTimeout(1200);
  st = await audioStats();
  check('music keeps scheduling notes (loop is running)', st.stepsScheduled > steps0 + 2, `${steps0} -> ${st.stepsScheduled} steps`);
  await au.waitForFunction(`${S_SHIFT}.state === 'waiting'`, null, { timeout: 9000 });
  const before = await shift(au, 's.index + ":" + s.strikes + ":" + s.score');
  await click(au, [510, 930]); // mute button, bottom-right
  await au.waitForTimeout(250);
  st = await audioStats();
  check('mute button silences everything (music paused, master muted)', st.muted === true && st.playing === false, JSON.stringify(st));
  check('tapping mute does not count as a decision', (await shift(au, 's.index + ":" + s.strikes + ":" + s.score')) === before);
  await au.keyboard.press('m');
  await au.waitForTimeout(300);
  st = await audioStats();
  check('M key un-mutes and the music resumes', st.muted === false && st.playing === true, JSON.stringify(st));
  await au.close();

  // ---------- G. debug OFF renders nothing ----------
  const off = await ctx.newPage();
  await off.goto(BASE);
  await off.waitForSelector('canvas');
  await off.waitForTimeout(800);
  check('debug off: game not exposed on window', await off.evaluate(() => window.__PHASER_GAME__ === undefined));
  check('debug off: no localStorage written', await off.evaluate(() => localStorage.length === 0));
  await off.close();

  // ---------- H. no runtime errors anywhere ----------
  check('no console/page errors, no failed requests', allErrors.length === 0, [...new Set(allErrors)].slice(0, 6).join(' | '));
} catch (e) {
  failures++;
  console.log(`[FAIL] harness error — ${e.stack || e}`);
} finally {
  await browser?.close();
  server.kill();
}

console.log(failures === 0 ? '\nverify: all checks passed' : `\nverify: ${failures} check(s) FAILED`);
process.exit(failures === 0 ? 0 : 1);
