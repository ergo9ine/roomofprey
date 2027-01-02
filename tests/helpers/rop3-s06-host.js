/** S06 host harness: boots the real ?game=3 app on the lightweight DOM/
 *  canvas/fetch stubs (the committed app-rop3-host.test.js pattern) and
 *  drives the native title -> main menu -> start -> opening to the first
 *  player-owned room. Nothing reads scratch/. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { walkRoP3WaitsByInput } from './rop3-wait-walk.js';
import {
  FakeAudio,
  FakeAudioContext,
  createFakeDocument,
  createFakeImageClass,
  createLocalFetch,
  createMemoryStorage,
} from './dom-canvas-stub.js';

const root = fileURLToPath(new URL('../../', import.meta.url));

/* ------------------------------- DOM stubs ------------------------------- */

const RAF_QUEUE = [];
let rafNow = 0;
// [S18-02] Pack 3's timerLoop runs on the native integer wall clock. Advance
// it with the 50 ms frame cadence while never falling behind real time (the
// waitFor timeout still measures real elapsed time).
const realDateNow = Date.now.bind(Date);
let wallNow = realDateNow();
Date.now = () => Math.max(wallNow, realDateNow());
globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
globalThis.cancelAnimationFrame = () => {};

const { canvas, doc } = (() => {
  const { doc, canvas } = createFakeDocument({ width: 240, height: 400 });
  const { localStorage } = createMemoryStorage();
  globalThis.location = { search: '?game=3', href: 'http://127.0.0.1/?game=3' };
  globalThis.document = doc;
  globalThis.localStorage = localStorage;
  globalThis.fetch = createLocalFetch(path.join(root, 'public'));
  // Image dims come from the STAGED manifest (never guessed): the native
  // background size is what cursor3/rop3MapViewRect consume.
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
  return { canvas, doc };
})();

/* ------------------------------- boot drive ------------------------------ */

const settle = (ms = 0) => new Promise((done) => setTimeout(done, ms));

const live = {
  hud1: null, worldCursorAfterHud1: null,
  map: null, idle: null, sprites: null, parts: null,
  hudPaint: null, hudNameGate: null, clockPaint: null, closeUp: null,
  doorBank: null, timelineBank: null, playTimeMs: null,
  switchBank: null, worldCursor: null, worldVerb: null,
  fadeVerdict: null,
  situTap: null, situTapVerdict: null, situPaint: null, situState: null, situStateAfter: null, // [P3-C23]
  situKeyTap: null, situKeyMenuKey: null,
  menuMoveSfx: null,
  frontComm: null, frontRank: null, netState0: null, netBoard: null, netRank: null, // [SB-19]
  frontError: null, frontBack: null, frontSurvey: null, netSurvey: null, frontSurveyBack: null,
};

let fadeTapArmed = false;
async function flushFrames(n) {
  for (let i = 0; i < n; i += 1) {
    rafNow += 50;
    wallNow += 50;
    const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
    for (const cb of queue) { try { cb(rafNow); } catch { /* a slice error is published in rop3HostError */ } }
    // [S18-01] wait for the serialized timerCB paint (S18-01)
    for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
    await settle(10); // let the serialized timerCB paint settle (S18-01)
    const state = canvas.dataset.rop3State;
    if (!fadeTapArmed && (state === 'wait:screenFx' || state === 'wait:delay' || state === 'wait:yield')) {
      fadeTapArmed = true;
      canvas.fire('pointerdown', 120, 200);
      canvas.fire('pointerup', 120, 200);
      await settle(20);
      live.fadeVerdict = canvas.dataset.rop3SoftkeyTap ?? null;
    }
  }
}

async function waitFor(pred, timeoutMs, label) {
  const started = Date.now();
  for (;;) {
    if (pred()) return;
    await settle(10);
    if (Date.now() - started > timeoutMs) throw new Error(`rop3 host: ${label} never became true`);
  }
}

async function driveUntil(pred, maxFrames, label) {
  let frames = 0;
  while (!pred() && frames < maxFrames) { await flushFrames(50); frames += 50; }
  if (!pred()) throw new Error(`rop3 host: ${label} not reached in ${maxFrames} frames`);
}

export { canvas, doc, flushFrames, driveUntil, waitFor, settle };

let booted = false;
export async function bootToRoom() {
  if (booted) return { canvas, doc, flushFrames };
  booted = true;
  const { bootPack3 } = await import(`../../src/packs/rop3/index.js?__boot=${++globalThis.__ropBootSeq || (globalThis.__ropBootSeq = 1)}`);
  await bootPack3();
  const { ROP3_MAINMENU_ROWS } = await import('../../src/packs/rop3/presentation/render/main-menu.js');
  const { ACT_BASE, loadTouchLayouts } = await import('../../src/packs/rop3/domain/data/touch-layout.js');
  await driveUntil(() => canvas.dataset.rop3TitlePhase === 'title', 600, 'title mounted');
  const layouts = loadTouchLayouts(JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/shell-records.json'), 'utf8')));
  const tap = async (x, y) => {
    canvas.fire('pointerdown', x, y);
    canvas.fire('pointerup', x, y);
    await flushFrames(6);
  };
  for (let i = 0; i < 30 && canvas.dataset.rop3TitlePhase !== 'menu'; i += 1) {
    await tap(120, 200);
    await flushFrames(14);
  }
  if (canvas.dataset.rop3TitlePhase !== 'menu') throw new Error('rop3 host: main menu not reached');
  const mainStartRect = ROP3_MAINMENU_ROWS[0].rect;
  const page4 = layouts['td/T_D_MM'].pages[4];
  const startZone = page4.zones.find((z) => z.act === ACT_BASE + 1);
  await tap(Math.round(mainStartRect.x + mainStartRect.w / 2), Math.round(mainStartRect.y + mainStartRect.h / 2));
  await tap(Math.round((startZone.absX1 + startZone.absX2) / 2), Math.round((startZone.absY1 + startZone.absY2) / 2));
  const key = (k) => doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
  const press = (k) => { key(k); doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null }); };
  // Every opening frame is sampled so a test can inspect the frames a scripted
  // op62 banner owned (rop3TitlePaint/rop3HudPaint/rop3ClockPaint).
  const samples = [];
  const record = () => samples.push({
    title: canvas.dataset.rop3TitlePaint ?? null,
    hud: canvas.dataset.rop3HudPaint ?? null,
    clock: canvas.dataset.rop3ClockPaint ?? null,
    menu: canvas.dataset.rop3Menu ?? null,
  });
  const flushRecorded = async (n) => { await flushFrames(n); record(); };
  await walkRoP3WaitsByInput({
    ds: () => canvas.dataset, key, press, flushFrames: flushRecorded,
    tap: (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); },
    choose: 0, maxFrames: 8000,
  });
  await flushFrames(10);
  record();
  return { canvas, doc, flushFrames, samples };
}
