/** Shared boot harness for the S12 notebook/collection host tests.
 *
 *  Boots the REAL `?game=3` app on the lightweight DOM/canvas/fetch stubs
 *  (the tests/rop3-audit-G3-host.test.js pattern) with an OPTIONAL native save
 *  envelope seeded into localStorage BEFORE the app module is imported. The
 *  envelope is built through the production codec (src/packs/rop3/domain/saves.js),
 *  never hand-typed bytes: the collection reads the `kg_h` banks the title
 *  entry lands (StartMenu_initVal @0x8eed8 -> GameData_loadKGameData).
 *
 *  Nothing here reads scratch/: the assets are the committed public/assets3
 *  records, exactly like the other browser-lane tests.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  encodeProfileSave, encodeRunSave, encodeItemSave, decodeRunSave, defaultProfileSave,
  RUN_SAVE_BYTES,
} from '../../src/packs/rop3/domain/saves.js';
import { ROP3_PACK } from '../../src/game/registry.js';
import { loadTouchLayouts } from '../../src/packs/rop3/domain/data/touch-layout.js';
import {
  FakeAudio,
  FakeAudioContext,
  createFakeDocument,
  createFakeImageClass,
  createLocalFetch,
  createMemoryStorage,
} from './dom-canvas-stub.js';

const root = fileURLToPath(new URL('../../', import.meta.url));

/** Build the native one-slot trio the title entry reads. `profile` is a
 *  defaultProfileSave()-shaped object; the run half is the native all-zero
 *  record (the tests never continue it — they restart/save-arm from it). */
export function rop3SaveEnvelope(profile) {
  const kg = encodeProfileSave(profile);
  const dg = encodeRunSave(decodeRunSave(new Uint8Array(RUN_SAVE_BYTES)));
  const it = encodeItemSave({ itemSlots: [] });
  const hex = (bytes) => Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join('');
  return {
    format: 'roomofprey3-native-save-v1', savedAtMs: 1,
    kg_h: hex(kg), dg_u: hex(dg), it_e: hex(it),
  };
}

/** 2-bit MSB-first bank write, the codec's own GameData_getSwitch layout. */
export function bits2(bank, id, value) {
  const index = id >> 2;
  const shift = (3 - (id & 3)) * 2;
  for (let i = bank.length; i <= index; i += 1) bank[i] = 0;
  bank[index] = ((bank[index] & ~(3 << shift)) | ((value & 3) << shift)) & 0xff;
  return bank;
}

/** A profile with `chars` registered in the out-of-game roster
 *  (_switchListUpChar, kg_h+0x15) and `keywords` earned (_switchKeyword,
 *  kg_h+0x7a) — the two banks the title collection reads. */
export function rop3Profile({ chars = [], profiles = [], keywords = [] } = {}) {
  const profile = defaultProfileSave();
  for (const id of chars) bits2(profile.listUpCharBytes, id, 1);
  profile.keywordSwitchBytes = new Array(53).fill(0);
  for (const id of keywords) bits2(profile.keywordSwitchBytes, id, 1);
  for (const id of profiles) bits2(profile.profileSwitchBytes, id, 1);
  return profile;
}

export async function bootRoP3({ save = null } = {}) {
  const { doc, canvas } = createFakeDocument({ width: 240, height: 400 });
  const { store, localStorage } = createMemoryStorage();
  globalThis.location = { search: '?game=3', href: 'http://127.0.0.1/?game=3' };
  globalThis.document = doc;
  globalThis.localStorage = localStorage;
  globalThis.fetch = createLocalFetch(path.join(root, 'public'));
  const imageDims = new Map();
  {
    const man = JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/manifest.json'), 'utf8'));
    for (const image of man.images) imageDims.set(image.src, { width: image.width, height: image.height });
  }
  globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
  globalThis.Image = createFakeImageClass((src) => imageDims.get(src));
  globalThis.Audio = FakeAudio;
  globalThis.AudioContext = FakeAudioContext;
  globalThis.window = globalThis;
  const RAF_QUEUE = [];
  let rafNow = 0;
  // [S18-02] Pack 3's timerLoop runs on the native integer wall clock
  // (MIDASKernelManager::currentTime @0x9a78c). Advance Date.now with the same
  // 50 ms frame cadence so the host pump delivers the frames the APK would.
  let wallNow = 1_800_000_000_000;
  Date.now = () => wallNow;
  globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
  globalThis.cancelAnimationFrame = () => {};

  if (save) store.set(`${ROP3_PACK.storage.savePrefix}run`, JSON.stringify(save));

  const { bootPack3 } = await import(`../../src/packs/rop3/index.js?__boot=${++globalThis.__ropBootSeq || (globalThis.__ropBootSeq = 1)}`);
  await bootPack3();

  const layouts = loadTouchLayouts(JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/shell-records.json'), 'utf8')));
  const settle = (ms = 0) => new Promise((done) => setTimeout(done, ms));
  const flushFrames = async (n) => {
    for (let i = 0; i < n; i += 1) {
      rafNow += 50;
      wallNow += 50;
      const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
      for (const cb of queue) { try { cb(rafNow); } catch { /* the app publishes the error */ } }
      // [S18-01] wait for the serialized timerCB paint (S18-01)
      for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
      await settle(2);
    }
  };
  const driveUntil = async (pred, maxFrames, label) => {
    let frames = 0;
    while (!pred() && frames < maxFrames) { await flushFrames(10); frames += 10; }
    if (!pred()) throw new Error(`rop3 S12 host: ${label} not reached in ${maxFrames} frames`);
  };
  const key = (k) => doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
  const keyup = (k) => doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
  const keyUp = keyup;
  const press = (k) => {
    key(k);
    keyup(k);
  };
  // TimeLine_KeyPressed / KeywordMenu_KeyPressed only latch the key; the
  // element's KeyProc consumes it on the next frame, and a KeyReleased before
  // that frame cancels the command (0x54180/0x59f6c, 0x6b958/0x6cdfc).
  const holdKey = async (k, frames = 1) => { key(k); await flushFrames(frames); keyup(k); };
  const fireTap = (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); };
  const tap = async (x, y, frames = 6) => { fireTap(x, y); await flushFrames(frames); };
  const ds = () => canvas.dataset;
  const zoneOf = (sheet, page, act) => {
    const zone = layouts[sheet]?.pages?.[page]?.zones?.find((z) => z.act === act);
    if (!zone) throw new Error(`rop3 S12 host: no act ${act} on ${sheet} page ${page}`);
    return {
      zone,
      x: Math.round((zone.absX1 + zone.absX2) / 2),
      y: Math.round((zone.absY1 + zone.absY2) / 2),
    };
  };
  const hit = (sheet, page, x, y) => layouts[sheet]?.pages?.[page]?.zones
    ?.find((z) => x >= z.absX1 && x < z.absX2 && y >= z.absY1 && y < z.absY2)?.act ?? -1;
  return { canvas, doc, store, layouts, flushFrames, driveUntil, key, keyUp, keyup, press, holdKey, fireTap, tap, ds, zoneOf, hit, root };
}
