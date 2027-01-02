/** Shared fake-DOM boot harness for the pack-3 host tests.
 *
 * Boots the REAL src/app.js on lightweight DOM/canvas/fetch stubs (no
 * browser), exactly like tests/app-rop3-host.test.js, then drives the title
 * menu and a fresh New Game. Returns the real host handles so a test can feed
 * native input and read back the canvas datasets.
 *
 * Nothing here reads scratch/: the staged pack-3 assets come from public/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FakeAudio,
  FakeAudioContext,
  createFakeDocument,
  createFakeImageClass,
  createLocalFetch,
  createMemoryStorage,
} from './dom-canvas-stub.js';

const root = fileURLToPath(new URL('../../', import.meta.url));

/** Install the browser-shaped globals src/app.js expects and import it. */
export async function bootRoP3Host() {
  const RAF_QUEUE = [];
  let rafNow = 0;
  // [S18-02] Pack 3's timerLoop runs on the native integer wall clock.
  const realDateNow = Date.now.bind(Date);
  let wallNow = realDateNow();
  Date.now = () => Math.max(wallNow, realDateNow());
  globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
  globalThis.cancelAnimationFrame = () => {};

  const { doc, canvas } = createFakeDocument({ width: 240, height: 400 });
  const { store, localStorage } = createMemoryStorage();
  globalThis.location = { search: '?game=3', href: 'http://127.0.0.1/?game=3' };
  globalThis.document = doc;
  globalThis.localStorage = localStorage;
  globalThis.fetch = createLocalFetch(path.join(root, 'public'));
  const imageDims = new Map();
  {
    const man = JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/manifest.json'), 'utf8'));
    for (const image of man.images) imageDims.set(image.src, { w: image.width, h: image.height });
  }
  globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
  globalThis.Image = createFakeImageClass((src) => imageDims.get(src));
  globalThis.Audio = FakeAudio;
  globalThis.AudioContext = FakeAudioContext;
  globalThis.window = globalThis;

  const settle = (ms = 0) => new Promise((done) => setTimeout(done, ms));
  const ds = () => canvas.dataset;
  const frameLog = [];
  let frames = 0;
  async function flushFrames(n, { record = false } = {}) {
    for (let i = 0; i < n; i += 1) {
      rafNow += 50;
      wallNow += 50;
      const before = canvas.context2d.calls.length;
      const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
      for (const cb of queue) { try { cb(rafNow); } catch { /* published in rop3HostError */ } }
      // [S18-01] the serialized timerCB paint must finish before the frame is recorded
      for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
      await settle(2);
      frames += 1;
      if (record) {
        const names = {};
        for (const [name] of canvas.context2d.calls.slice(before)) names[name] = (names[name] ?? 0) + 1;
        frameLog.push({
          frame: frames,
          drawCalls: canvas.context2d.calls.length - before,
          names,
          state: canvas.dataset.rop3State,
          skip: canvas.dataset.rop3Skip ?? null,
          dialogue: canvas.dataset.rop3DialogueText ?? null,
          vmIdle: canvas.dataset.rop3VmIdle ?? null,
        });
      }
    }
  }
  /** One sample per finished timer callback. rop3Pump returns the rop3GameSlice promise
   *  (MainFrame_Process @0x6e4d8 then the owner's Render); this waits for that promise,
   *  then for any trailing microtasks. It does not use flushFrames' fixed 2 ms delay. */
  async function flushFramesFast(n = 1) {
    const turns = [];
    for (let i = 0; i < n; i += 1) {
      rafNow += 50;
      wallNow += 50;
      const before = canvas.context2d.calls.length;
      const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
      const pending = [];
      for (const cb of queue) {
        try {
          const ret = cb(rafNow);
          if (ret && typeof ret.then === 'function') pending.push(ret);
        } catch { /* published in rop3HostError */ }
      }
      if (pending.length > 0) await Promise.all(pending.map((p) => Promise.resolve(p).catch(() => {})));
      let quiet = 0;
      let seen = canvas.context2d.calls.length;
      for (let turn = 0; turn < 8 && quiet < 2; turn += 1) {
        await new Promise((done) => setImmediate(done));
        if (canvas.context2d.calls.length === seen) quiet += 1;
        else { quiet = 0; seen = canvas.context2d.calls.length; }
      }
      frames += 1;
      turns.push({ draws: canvas.context2d.calls.length - before, completed: pending.length > 0 });
    }
    return turns;
  }
  async function driveUntil(pred, maxFrames, label) {
    let budget = 0;
    while (!pred() && budget < maxFrames) { await flushFrames(50); budget += 50; }
    if (!pred()) throw new Error(`rop3 host: ${label} not reached in ${maxFrames} frames`);
  }
  const key = (k) => doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
  const press = (k) => { key(k); doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null }); };
  const tap = (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); };

  const { bootPack3 } = await import(`../../src/packs/rop3/index.js?__boot=${++globalThis.__ropBootSeq || (globalThis.__ropBootSeq = 1)}`);
  await bootPack3();
  return { canvas, doc, ds, flushFrames, flushFramesFast, driveUntil, key, press, tap, frameLog, store, root };
}

/** Drive the real title menu to a fresh New Game (MainMenu row 0 + start zone). */
export async function startRoP3NewGame(ctx) {
  const { canvas, ds, flushFrames, driveUntil, tap } = ctx;
  const { ROP3_MAINMENU_ROWS } = await import('../../src/packs/rop3/presentation/render/main-menu.js');
  const { ACT_BASE, loadTouchLayouts } = await import('../../src/packs/rop3/domain/data/touch-layout.js');
  await driveUntil(() => ds().rop3TitlePhase === 'title', 600, 'title mounted');
  const layouts = loadTouchLayouts(JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/shell-records.json'), 'utf8')));
  const page4 = layouts['td/T_D_MM'].pages[4];
  const startZone = page4.zones.find((z) => z.act === ACT_BASE + 1);
  for (let i = 0; i < 30 && ds().rop3TitlePhase !== 'menu'; i += 1) {
    tap(120, 200);
    await flushFrames(14);
  }
  const start = ROP3_MAINMENU_ROWS[0].rect;
  tap(Math.round(start.x + start.w / 2), Math.round(start.y + start.h / 2));
  await flushFrames(6);
  tap(Math.round((startZone.absX1 + startZone.absX2) / 2), Math.round((startZone.absY1 + startZone.absY2) / 2));
  await flushFrames(6);
  return { layouts, canvas, ds };
}
