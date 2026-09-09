/** [p3-G3] JOB P3-G3 host fidelity proofs — the pack-3 host: the waits belong
 *  to the player again, the select surface mounts, the keyboard works,
 *  quicksave behaves.
 *
 * Two proof layers, no browser and no image ever opened:
 *  (1) BOOTED-HOST state proofs — the REAL `?game=3` app on the lightweight
 *      DOM/canvas/fetch stubs (the tests/app-rop3-host.test.js pattern): the
 *      pump holding a parked dialogue, the OK/'#' keyboard legs, the room
 *      keypad (Cursor_moveAndCheck/pressOkKey/digits), the native sys-row
 *      manual save with the TAP-released DONE popup, incSaveCnt riding the
 *      envelope, and the hide/show lifecycle freezing the pump + stopping the BGM.
 *  (2) PURE-CODE proofs over the exact modules this job wired: the saves
 *      adapter's saveType(0) trio vs saveType(3) kg_h-only writes, the
 *      QuickSave machine's live done width, GameData_incSaveCnt @0x4f0fc /
 *      setMissionSwitch @0x4eda4, the mounted select surface (factory ->
 *      back-zone-first + cursor-tap row rule + keys), the audio
 *      suspend/resume legs, and SOURCE-HOST wiring slices of src/app.js that
 *      fail closed when a pump/tap/keydown arm loses its native gate.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

import { walkRoP3WaitsByInput } from './helpers/rop3-wait-walk.js';

/* ------------------------------- DOM stubs ------------------------------- */

class FakeContext {
  constructor(canvas) {
    this.canvas = canvas;
    this.calls = [];
    this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1;
    this.lineWidth = 1; this.textAlign = ''; this.font = '';
    this.imageSmoothingEnabled = false;
  }
  _record(name, args) { this.calls.push([name, [...args]]); }
  save(...a) { this._record('save', a); }
  restore(...a) { this._record('restore', a); }
  beginPath(...a) { this._record('beginPath', a); }
  rect(...a) { this._record('rect', a); }
  clip(...a) { this._record('clip', a); }
  translate(...a) { this._record('translate', a); }
  scale(...a) { this._record('scale', a); }
  arc(...a) { this._record('arc', a); }
  fill(...a) { this._record('fill', a); }
  strokeRect(...a) { this._record('strokeRect', a); }
  fillRect(...a) { this._record('fillRect', a); }
  drawImage(...a) { this._record('drawImage', a); }
  fillText(...a) { this._record('fillText', a); }
  putImageData(...a) { this._record('putImageData', a); }
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.attrs = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
    this.style = {};
  }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  append(...nodes) {
    for (const node of nodes) {
      if (node === null || node === undefined) continue;
      node.parentNode = this;
      this.children.push(node);
      if (node.id && !ALL_ELEMENTS.includes(node)) ALL_ELEMENTS.push(node);
    }
  }
  appendChild(node) { this.append(node); return node; }
  removeChild(child) {
    const at = this.children.indexOf(child);
    if (at === -1) throw new Error('NotFoundError');
    this.children.splice(at, 1);
    child.parentNode = null;
    return child;
  }
  replaceChildren(...nodes) { for (const child of [...this.children]) this.removeChild(child); this.append(...nodes); }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
  removeEventListener(kind, fn) { const list = this.listeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); }
  dispatch(kind, event = {}) { for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event); }
  click() { this.dispatch('click', { preventDefault() {}, stopPropagation() {} }); }
  querySelectorAll() { return []; }
  contains() { return false; }
  get firstChild() { return this.children.length > 0 ? this.children[0] : null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}

const ALL_ELEMENTS = [];

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 240;
    this.height = 400;
    this.dataset = {};
    this.context2d = new FakeContext(this);
  }
  getContext() { return this.context2d; }
  fire(kind, x, y) {
    this.dispatch(kind, {
      clientX: x, clientY: y, pointerId: 1, button: 0, pointerType: 'touch',
      preventDefault() {}, stopPropagation() {}, target: null,
    });
  }
}

const RAF_QUEUE = [];
let rafNow = 0;
// [S18-02] The pack-3 main timer lives on the native integer wall clock
// (MIDASKernelManager::currentTime @0x9a78c), not on the rAF origin. Drive the
// wall sample with the same 50 ms cadence so this host harness observes the
// same frames the APK timerLoop would deliver.
let wallNow = 1_800_000_000_000;
Date.now = () => wallNow;
globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
globalThis.cancelAnimationFrame = () => {};

/* Audio elements are COUNTED and tagged: `loop === true` is set ONLY by
 * playBgm (the BGM lane), never by the one-shot SFX — the ShowNotify leg
 * (@0x50154 SM_PlayBg(1)) must build a FRESH looping element (restart from
 * the top), never re-play the paused one. */
const AUDIO_ELEMENTS = [];

const { canvas, store, doc } = (() => {
  const canvas = new FakeCanvas();
  const body = new FakeElement('body');
  const elements = new Map();
  const listeners = new Map();
  const doc = {
    addEventListener(kind, fn) { if (!listeners.has(kind)) listeners.set(kind, []); listeners.get(kind).push(fn); },
    removeEventListener(kind, fn) { const list = listeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); },
    dispatch(kind, event = {}) { for (const fn of [...(listeners.get(kind) ?? [])]) fn(event); },
    getElementById(id) {
      if (id === 'game') return canvas;
      if (id === 'body') return body;
      if (!elements.has(id)) {
        const hit = ALL_ELEMENTS.find((el) => el.id === id);
        if (hit) elements.set(id, hit);
        else { const created = new FakeElement(id); ALL_ELEMENTS.push(created); elements.set(id, created); }
      }
      return elements.get(id);
    },
    createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
    createTextNode: (text) => ({ text, parentNode: null }),
    hidden: false,
    body,
    exitFullscreen: () => Promise.resolve(),
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve() },
    activeElement: null,
  };
  const store = new Map();
  globalThis.location = { search: '?game=3', href: 'http://127.0.0.1/?game=3' };
  globalThis.document = doc;
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
  globalThis.fetch = async (url) => {
    const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
    const local = path.join(root, 'public', pathname.replace(/^\/+/, ''));
    let data;
    try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
    return {
      ok: true,
      status: 200,
      json: async () => JSON.parse(data.toString('utf-8')),
      arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    };
  };
  const imageDims = new Map();
  {
    const man = JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/manifest.json'), 'utf8'));
    for (const image of man.images) imageDims.set(image.src, { w: image.width, h: image.height });
  }
  globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
  globalThis.Image = class {
    constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
    set src(value) {
      const dims = imageDims.get(String(value));
      if (dims) { this.width = dims.w; this.height = dims.h; }
      queueMicrotask(() => this.onload?.());
    }
  };
  globalThis.Audio = class {
    constructor(src) {
      this.src = src ?? '';
      this.loop = false; this.volume = 1;
      this.plays = 0; this.pauses = 0;
      AUDIO_ELEMENTS.push(this);
    }
    pause() { this.pauses += 1; }
    play() { this.plays += 1; return Promise.resolve(); }
  };
  globalThis.AudioContext = class {
    constructor() { this.state = 'running'; this.destination = {}; }
    createGain() { return { connect() {}, gain: { value: 1 } }; }
    createBufferSource() { return { connect() {}, start() {}, stop() {}, buffer: null }; }
    decodeAudioData() { return Promise.resolve({ duration: 1, numberOfChannels: 1, sampleRate: 44100 }); }
    resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
  };
  globalThis.window = globalThis;
  return { canvas, store, doc };
})();

/* ------------------------------- boot drive ------------------------------ */

const settle = (ms = 0) => new Promise((done) => setTimeout(done, ms));

async function flushFrames(n) {
  for (let i = 0; i < n; i += 1) {
    rafNow += 50;
    wallNow += 50;
    const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
    for (const cb of queue) { try { cb(rafNow); } catch { /* a slice error is published in rop3HostError */ } }
    // [S18-01] wait for the serialized timerCB paint (S18-01)
    for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
    await settle(2);
  }
}

async function driveUntil(pred, maxFrames, label) {
  let frames = 0;
  while (!pred() && frames < maxFrames) { await flushFrames(50); frames += 50; }
  if (!pred()) throw new Error(`rop3 G3 host: ${label} not reached in ${maxFrames} frames`);
}

const key = (k) => doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
/** A full key PRESS (down + up): GameFrame_KeyReleased @0x511fc clears the
 *  _iKeyCode latch and _lMouseCTime, so a held direction does not repeat.
 *  Hold the key across one tick so KeyProc can process it before KeyReleased. */
const press = async (k) => {
  key(k);
  await flushFrames(1);
  doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
};
const ds = () => canvas.dataset;

/** Player-side drain of any held text wait (OK key legs; a title banner just
 *  rides the pump). Fails on a stuck wait — the waits are the product. */
async function clearWaits(label = 'waits', max = 60) {
  for (let guard = 0; guard < max; guard += 1) {
    const st = ds().rop3State;
    if (st === 'idle') return;
    if (st === 'wait:dialogue' || st === 'wait:select' || st === 'wait:popup') key('Enter');
    else if (st !== 'wait:title' && !String(st).startsWith('wait:')) throw new Error(`rop3 G3 host: ${label}: stuck at ${st}`);
    await flushFrames(4);
  }
  throw new Error(`rop3 G3 host: ${label}: waits never cleared (state=${ds().rop3State})`);
}

await import('../src/app.js');

const { ROP3_MAINMENU_ROWS } = await import('../src/render/rop3/mainmenu.js');
const { ACT_BASE, loadTouchLayouts } = await import('../src/resources/rop3/touch-layout.js');
const { loadRoP3Scenario, spriteName } = await import('../src/game/rop3/scenario.js');
const { RoP3GameSession } = await import('../src/game/rop3/vm-rop3.js');
const { ROP3_PACK } = await import('../src/game/registry.js');
const { spriteCollisionRectRoP3 } = await import('../src/game/rop3/cursor3.js');
const { parseSpriteRecord3 } = await import('../src/render/rop3/sprite.js');

/* The evt-15 sprite-object of scene 1, computed the way the browser lane
 * computes it (roP3WorldScene/roP3WorldTapPoint parity, the SAME staged data
 * the live host reads). */
function worldScene1() {
  const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/maps.json'), 'utf8')));
  const mf = JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/manifest.json'), 'utf8'));
  const imageById = new Map((mf.images ?? []).map((im) => [im.id, im]));
  const imageDimensions = new Map();
  for (const record of mf.records ?? []) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(record.name ?? '');
    if (!m) continue;
    const first = imageById.get((record.imageIds ?? [])[0]);
    if (first) imageDimensions.set(Number(m[1]), { w: first.width, h: first.height });
  }
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  const sprites = JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/sprites.json'), 'utf8')).sprites ?? [];
  const defs = new Map(sprites.filter((s) => s.kind === 'definition').map((s) => [s.name, s]));
  const session = new RoP3GameSession({
    maps, sprites: [], imageDimensions, gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
  session.loadMap(1);
  let guard = 0;
  for (;;) {
    if (guard++ > 8000) throw new Error('worldScene1: settle stall');
    if (session.wait === 'dialogue' && !((session.dialogue?.dwell ?? 0) > 0)) { session.advanceDialogue(); continue; } // counted boxes self-close (keyPressedInTextBox @0x48c28)
    if (session.wait === 'closeUp') { session.releaseCloseUp(); session.tick(); continue; }
    if (session.wait === 'select') { session.respondSelect(0); continue; }
    if (session.wait === 'popup') {
      // The notice OK clears the descriptor; the next EventMgr frame retires
      // the wait and resumes the script.
      if (session.popup !== null) session.dismissPopup(); else session.tick(50);
      continue;
    }
    if (session.wait === null && session.funcQueue.length === 0) break;
    session.tick(50);
  }
  const scene = scenario.byScene.get(1);
  const out = [];
  for (const [i, placed] of (scene.sprites ?? []).entries()) {
    const entry = defs.get(spriteName(placed.resourceId));
    if (!entry) continue;
    const rec = parseSpriteRecord3(
      Uint8Array.from(String(entry.payloadHex).match(/../g) ?? [], (h) => Number.parseInt(h, 16)), entry.name,
    );
    const col = spriteCollisionRectRoP3(rec?.collision, session.spriteMotion(i));
    if (!col || !(col.w > 0) || !(col.h > 0)) continue;
    out.push({ i, eventId: placed.eventId, x: placed.x + col.x, y: placed.y + col.y, w: col.w, h: col.h });
  }
  return out;
}

function tapPointFor(rect, view, cam) {
  const loX = Math.max(8, cam.camX + 1, rect.x - 8);
  const hiX = Math.min(view.mapW - 10, cam.camX + view.showW - 1, rect.x + rect.w + 8);
  const loY = Math.max(7, cam.camY + 1, rect.y - 7);
  const hiY = Math.min(view.mapH - 9, cam.camY + view.showH - 1, rect.y + rect.h + 7);
  if (loX > hiX || loY > hiY) return null;
  const wx = Math.min(Math.max(Math.round(rect.x + rect.w / 2), loX), hiX);
  const wy = Math.min(Math.max(Math.round(rect.y + rect.h / 2), loY), hiY);
  return { lx: wx - cam.camX + view.showX, ly: wy - cam.camY + view.showY };
}

let boot = null;
const T0 = '$본 게임의 내용은;실제의 인물, 사건, 단체와;무관합니다.&';
let opening = null;
{
  await driveUntil(() => canvas.dataset.rop3TitlePhase === 'title', 600, 'title mounted');
  const layouts = loadTouchLayouts(JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/shell-records.json'), 'utf8')));
  const mainStartRect = ROP3_MAINMENU_ROWS[0].rect;
  const page4 = layouts['td/T_D_MM'].pages[4];
  const startZone = page4.zones.find((z) => z.act === ACT_BASE + 1);
  const tap = async (x, y) => {
    canvas.fire('pointerdown', x, y);
    canvas.fire('pointerup', x, y);
    await flushFrames(6);
  };
  // Title_KeyPressed @0x3ff44 is motion-driven: a tap in the motion-0 intro
  // skips to idle (changeSprMot(1)), the next starts the exit animation
  // (changeSprMot(5)) whose overrun calls Title_goNextState -> main menu.
  for (let i = 0; i < 30 && canvas.dataset.rop3TitlePhase !== 'menu'; i += 1) {
    await tap(120, 200);
    await flushFrames(14);
  }
  await tap(Math.round(mainStartRect.x + mainStartRect.w / 2), Math.round(mainStartRect.y + mainStartRect.h / 2));
  await tap(Math.round((startZone.absX1 + startZone.absX2) / 2), Math.round((startZone.absY1 + startZone.absY2) / 2));
  // [P3-C20] Walk the opening by PLAYER input: the host answers NO wait, so
  // every tap box / the tutorial choice / each notice needs one real input.
  // Budget: ~2900 frames to idle once ops 66/67/77/80/83 hold the script
  // until their ramps finish (native tickMovie @0x4a008 waits on EventMgr+0x5b8).
  opening = { first: null, select: null, popup: null, tally: null };
  opening.tally = await walkRoP3WaitsByInput({
    ds, key, press, flushFrames,
    tap: (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); },
    choose: 0, maxFrames: 8000,
    onFirst: {
      dialogue: async (d) => {
        const map = d.rop3Map; const text = d.rop3DialogueText; const tapV = d.rop3SoftkeyTap;
        await flushFrames(40);
        opening.first = { map, text, after: ds().rop3State, textAfter: ds().rop3DialogueText, tapUnchanged: ds().rop3SoftkeyTap === tapV, reveal: ds().rop3DialogueReveal };
      },
      select: async () => {
        await flushFrames(2); const at = { map: ds().rop3Map, op: ds().rop3SelectOp, sel: ds().rop3SelectSel };
        await flushFrames(40); const held = ds().rop3State;
        key('Enter'); const okOnNone = ds().rop3SoftkeyTap; await flushFrames(2);
        opening.select = { ...at, held, okOnNone, after: ds().rop3State, selAfter: ds().rop3SelectSel };
      },
      popup: async () => { await flushFrames(40); opening.popup = { held: ds().rop3State, map: ds().rop3Map }; },
    },
  });
  await flushFrames(10);
  boot = { map: Number(ds().rop3Map), idle: ds().rop3VmIdle, anchor: JSON.parse(ds().rop3WorldCursor ?? 'null') };
}

/* ================= (1) pump-auto-dismisses: the wait holds for the player == */

test('[P3-C20] the new-game opening parks on the scene-0 tap box and only the player releases it', () => {
  assert.ok(opening.first, 'the walker observed the first held box');
  assert.equal(opening.first.map, '0', 'the opening box is on scene 0');
  assert.equal(opening.first.text, T0, 'the scene-0 disclaimer literal');
  assert.equal(opening.first.after, 'wait:dialogue', '40 idle frames and the box still owns the frame (tap box BUSY @0x49f94)');
  assert.equal(opening.first.textAfter, T0, 'the text did not advance without a key');
  assert.equal(opening.first.tapUnchanged, true, 'no pump-side softkey verdict fired');
  assert.match(String(opening.first.reveal), /^[1-9]\d*:full$/, `op54 first-tick drain types the whole page (measured ${opening.first.reveal})`);
});

test('[P3-C20] the tutorial choice parks untimed with no cursor; OK on none is ignored; the player\'s row commits', () => {
  assert.ok(opening.select, 'the walker observed the tutorial select');
  assert.equal(opening.select.map, '0');
  assert.equal(opening.select.op, '90', 'the opening choice is op90');
  assert.equal(opening.select.sel, '2', 'setSelect opens with cursor = none (@0x4328c/@0x43298)');
  assert.equal(opening.select.held, 'wait:select', 'drawSelect never expires an untimed select (@0x4939c)');
  assert.equal(opening.select.okOnNone, 'key:OK:select:ignored', 'OK on none commits nothing (@0x497b4/@0x497b8)');
  assert.equal(opening.select.after, 'wait:select', 'the select stays parked after the ignored OK');
  assert.equal(opening.select.selAfter, '2', 'the cursor did not move');
  assert.equal(opening.tally.selects.length, 1, 'exactly one select in the new-game opening');
  assert.equal(opening.tally.selectConfirm, 1, "the player's chosen row committed once");
});

test('[P3-C20] every opening wait was answered by the player: 112 tap boxes, 9 notices', () => {
  assert.equal(opening.tally.close, 112, 'row 0 (본다) adds 19 tutorial boxes to the 93 disclaimer boxes');
  assert.equal(opening.tally.popup, 9, 'the 9 opening notices waited for the player');
  assert.equal(opening.popup.held, 'wait:popup', 'the notice held for 40 idle frames');
  assert.equal(opening.popup.map, '0');
  assert.equal(boot.map, 1, 'the opening lands on map 1');
  assert.equal(ds().rop3Items, '[54,0]', 'the opening inventory is the native bag');
  assert.equal(ds().rop3HostError, undefined, 'no host error during the input-walked opening');
});

test('pump-auto-dismisses-dialogue-select-popup FIXED: a tap-parked dialogue survives the rAF slices and only the OK key releases it', async () => {
  assert.equal(boot.map, 1, `booted at scene ${boot.map} (the evt-15 object lives here)`);
  assert.equal(ds().rop3HostError, undefined, 'no host error during the boot drain');
  const objects = worldScene1();
  const evt15 = objects.find((o) => o.eventId === 15);
  assert.ok(evt15 && evt15.w > 0 && evt15.h > 0, 'the staged scene-1 data carries the real sprite-object hotspot 15');
  const view = boot.anchor; // the live published Map_initVar window
  const point = tapPointFor(evt15, view, { camX: view.camX, camY: view.camY });
  assert.ok(point, 'the hotspot is tappable under the live camera');
  canvas.fire('pointerdown', point.lx, point.ly);
  canvas.fire('pointerup', point.lx, point.ly);
  // [rop3-parity-room] the tap only PRESSES (Cursor_pressOkKey @0x35afc);
  // the press animation's last drawn frame dispatches (Cursor_drawCursor
  // @0x35fe8 -> Cursor_doingOkKey @0x35d5c) and the event runs next frame.
  await driveUntil(() => (JSON.parse(ds().rop3WorldDispatch ?? 'null')?.verb ?? null) === 'dispatchEvent(2,15)', 40, 'the OK press animation dispatched');
  const journal = JSON.parse(ds().rop3WorldDispatch ?? 'null');
  assert.equal(journal?.verb, 'dispatchEvent(2,15)', 'the chunk dispatched');
  assert.equal(journal?.waitAfter, 'dialogue', 'the chunk PARKED on the dialogue wait at the dispatch instant');
  // THE DEFECT THIS REPLACED: the pump used to call advanceDialogue() every
  // slice (the old rop3-cases note that the parked epoch lives "~one slice"
  // documented the BUG, not the product). Native EventMgr_KeyPressed @0x4964c
  // is key-gated end to end — every text release is the tail `b #0x48c0c`
  // behind isOkKey @0x773c8. Hold proof: 25 empty slices change nothing.
  await flushFrames(25);
  assert.equal(ds().rop3State, 'wait:dialogue', '25 slices with NO input and the dialogue wait still owns the frame');
  assert.equal(ds().rop3DialogueState, 'held');
  // The keyboard leg (keyboard-dead-in-dialogue-waits): Enter -> mapped OK.
  key('Enter');
  await flushFrames(4);
  assert.match(String(ds().rop3SoftkeyTap), /^key:OK:advance/, 'the OK key rode the dialogue leg and the verdict published');
  await clearWaits('evt15 chunk drained by player OK');
  const done = JSON.parse(ds().rop3WorldDispatch ?? 'null');
  assert.equal(done?.completed, true, 'the journal completes:true only once the PLAYER drained the parked wait');
});

test('keyboard-dead-in-dialogue-waits FIXED (skip arm): 0x23 arms the fast-forward the held wait never self-clears from', async () => {
  const objects = worldScene1();
  const evt15 = objects.find((o) => o.eventId === 15);
  const view = JSON.parse(ds().rop3WorldCursor);
  const point = tapPointFor(evt15, view, { camX: view.camX, camY: view.camY });
  canvas.fire('pointerdown', point.lx, point.ly);
  canvas.fire('pointerup', point.lx, point.ly);
  // [rop3-parity-room] the tap only presses (Cursor_pressOkKey @0x35afc, mot 1);
  // the dispatch waits for the press animation's last drawn frame
  // (Cursor_drawCursor @0x35fe8 -> Cursor_doingOkKey @0x35d5c), so the old
  // fixed 3-frame budget was a non-native same-slice dispatch.
  // (test 1 left the journal at completed:true; a fresh dispatch republishes
  // it without the completion flag.)
  await driveUntil(() => {
    const j = JSON.parse(ds().rop3WorldDispatch ?? 'null');
    return j?.verb === 'dispatchEvent(2,15)' && j?.completed !== true;
  }, 40, 'the OK press animation re-dispatched evt15');
  assert.equal(ds().rop3State, 'wait:dialogue', 'the re-dispatched chunk parked again (evt15 is repeatable — no switch gate)');
  // EventMgr_KeyPressed @0x49740-@0x49778: key 0x23 arms _bSkipEvent
  // (`strb 1,[em+#0x17]` @0x49774) — the port seam is setSkipEvent; '#' is the
  // browser twin of the phone hard key, the SAME verb the LEFT softkey zone
  // (SoftKey1 @0x6de58 -> checkEventSkipKey @0x6dec4) already drives by tap.
  key('#');
  await flushFrames(2);
  assert.match(String(ds().rop3Skip), /^skip:0x23:/, 'the # key armed the native fast-forward');
  await driveUntil(() => ds().rop3VmIdle === '1', 100, 'the skip tick drained the string (tickSkipping owns progress)');
});

/* =================== (2) room-idle-keyboard-inert ========================= */

test('room-idle-keyboard-inert FIXED: GameFrame_KeyProc @0x50ed8 answers the keypad on the idle room', async () => {
  const read = () => JSON.parse(ds().rop3WorldCursor ?? 'null');
  assert.ok(read(), 'the world anchor is published (Cursor_initValue at the map entry)');
  // The dataset rides ONLY the reset + the idle-key publishes (the tap
  // pipeline moves the cursor through resolveRoP3WorldInput WITHOUT
  // republishing), so the proof is a DELTA over consecutive steps — a stale
  // last publish is not a cursor truth.
  // [rop3-parity-room] GameFrame_KeyPressed @0x50594 stamps _lMouseCTime
  // BEFORE KeyProc runs, so a fresh press takes the <=500 ms arm: 6 px
  // (Cursor_moveY(6) @0x36fe8 / moveY(-6) @0x3703c / moveX(6) @0x37088).
  // The 5 px arms need _lMouseCTime == 0, which no real press reaches.
  const a1 = read();
  const pressFrame = async (k) => {
    // GameFrame_KeyPressed @0x50554 only latches; the movement is the frame's
    // KeyProc (@0x51eac/@0x51ed4). A down/up wholly between frames clears the
    // latch natively and moves nothing.
    const before = read();
    key(k);
    for (let n = 0; n < 8 && JSON.stringify(read()) === JSON.stringify(before); n += 1) await flushFrames(1);
    doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
    await flushFrames(2);
  };
  await pressFrame('2'); // host convention: browser 2 = DOWN (the flip lives at the browser boundary; internals stay native)
  const a2 = read();
  assert.ok(a2, 'the DOWN step published through the KeyProc leg');
  assert.equal(a2.cursorY, a1.cursorY + 6, `the DOWN key stepped +6 world px: ${a1.cursorY} -> ${a2.cursorY}`);
  await pressFrame('8'); // a DIFFERENT key: no 199 ms double-click jump (@0x50648)
  const a3 = read();
  assert.equal(a3.cursorY, a2.cursorY - 6, `the UP key stepped back -6: ${a2.cursorY} -> ${a3.cursorY}`);
  await pressFrame('6');
  const a4 = read();
  assert.equal(a4.cursorX, a3.cursorX + 6, `the RIGHT key moved +6 px x: ${a3.cursorX} -> ${a4.cursorX}`);
  assert.match(String(ds().rop3SoftkeyTap), /^key:right:world:step:right:/, 'the step verdict published through the KeyProc leg');
  // '1' @0x5112c: `bl GameData_initUseChar @0x4c52c` + `Cursor_changeCursor(0)
  // @0x34f24` — the host mirrors the cursor half (pack-2 987f39d shape).
  key('1');
  await flushFrames(2);
  assert.match(String(ds().rop3SoftkeyTap), /^key:1:hud:0x31$/, 'the HUD 0x31 key rode the same GameFrame latch/KeyProc seam');
  assert.match(String(ds().rop3MenuKey), /^hud:0x31:world:cursor-reset:/, "KeyProc '1' reset the cursor");
  // '3'/'7'/'9' ride the SAME hudKey seam the band taps drive (QuickMenu /
  // MissionMenu_OnMsgOpen(1) @0x510f4 / MiniMap_OnMsgOpen(1) @0x51148 arms).
  key('7');
  await flushFrames(1);
  assert.equal(ds().rop3HudVmKey, '55', "'7' reached the seam as key 0x37");
  assert.equal(ds().rop3Leaf, 'mission', 'the MissionMenu leaf opened from the keyboard');
  // MissionMenu_KeyPressed @0x86fb4 swallows every key while the paper
  // (0xf -> 0x11) still moves: let the sheet settle first.
  await flushFrames(20);
  assert.equal(ds().rop3HostError, undefined, 'the MissionMenu frames painted');
  assert.match(String(ds().rop3LeafPaint), /^mission:17:\d+$/, 'MissionMenu_Render ran to the settled sheet (paper 0x11)');
  key('7');
  await flushFrames(1);
  assert.equal(ds().rop3Leaf, 'closed', "'7' again toggles the leaf closed (the hudKey contract)");
  key('9');
  await flushFrames(2);
  assert.equal(ds().rop3Leaf, 'minimap', "'9' opened the MiniMap leaf (@0x51144 arm)");
  key('9');
  await flushFrames(1);
  assert.equal(ds().rop3Leaf, 'closed');
  key('3');
  await flushFrames(2);
  assert.equal(ds().rop3Leaf, 'item', "'3' opened the item QuickMenu leaf (@0x51104 arm)");
  key('3');
  await flushFrames(1);
  assert.equal(ds().rop3Leaf, 'closed');
  // CLR -> the -16 arm: `mov r0,#0; mov r1,#1; bl GameMenu_OnMsgOpen @0x511b8`
  // through the SAME gated seam the band softkey drives.
  key('Escape');
  await flushFrames(2);
  assert.equal(ds().rop3Menu, 'open', 'CLR opened the GameMenu (KeyProc -16 arm)');
  key('Escape');
  await flushFrames(1);
  // [rop3-parity-title-menu] native CANCEL @0x565a8 is changeGmUiState(2): the
  // 5-frame close (GM_UI_BUDGETS[2]) runs first and its last frame tails
  // GameMenu_Close (changeGmUiFrm @0x56894) — 'closing' then 'closed'.
  assert.equal(ds().rop3Menu, 'closing', 'CLR armed the native close transition (menuKey key:CLR — allowed outside the flip)');
  await driveUntil(() => ds().rop3Menu === 'closed', 12, 'the 5-frame close ran out into GameMenu_Close');
  // OK -> Cursor_pressOkKey @0x35afc at the CURRENT cursor (the tap pipeline
  // never sees a pointer here). Whatever latched under the stepped cursor,
  // player input owns the aftermath.
  key('5');
  await flushFrames(2);
  assert.match(String(ds().rop3SoftkeyTap), /^key:OK:world:/, 'the OK key rode the room leg (edge/latch/idle)');
  // [rop3-parity-room] the OK only PRESSED (mot 1): the dispatch lands on the
  // press animation's last drawn frame (Cursor_drawCursor @0x35fe8 ->
  // Cursor_doingOkKey @0x35d5c), so let the animation run out before draining.
  await flushFrames(40);
  await clearWaits('OK-key aftermath');
});

/* =================== (3) gamemenu-digit-aliases-and-cancel-guard =========== */

test('gamemenu-digit-aliases-and-cancel-guard: GameMenu_KeyPressed @0x563a8 touch build ignores 1/3 on main strip; left/right navigate tabs', async () => {
  key('Escape'); // open the GameMenu through the -16 arm
  await flushFrames(2);
  assert.equal(ds().rop3Menu, 'open');
  assert.equal(ds().rop3MenuTab, '0');
  key('3'); // 0x33: @0x563c0 `cmp r3,#0; bne` skips the remap; idx 0x43 @0x564f8 -> @0x5651c return
  await flushFrames(1);
  assert.equal(ds().rop3MenuTab, '0', "'3' ignored on main strip on touch phone");
  key('1'); // 0x31: idx 0x41 @0x564f0 -> @0x5651c return, also dropped
  await flushFrames(1);
  assert.equal(ds().rop3MenuTab, '0', "'1' ignored on main strip on touch phone");
  key('ArrowRight'); // left/right arrow navigates tabs
  await flushFrames(1);
  assert.equal(ds().rop3MenuTab, '1', 'ArrowRight tabbed RIGHT');
  assert.match(String(ds().rop3MenuKey), /tab:1/);
  key('ArrowLeft');
  await flushFrames(1);
  assert.equal(ds().rop3MenuTab, '0', 'ArrowLeft tabbed LEFT back');
  key('6'); // keypad 0x36 = RIGHT @0x77390 (MenuFrame_keyLeftRight) -> shiftCurSel3 +1
  await flushFrames(1);
  assert.equal(ds().rop3MenuTab, '1', "'6' tabbed RIGHT through the seam");
  key('4'); // keypad 0x34 = LEFT @0x77398
  await flushFrames(1);
  assert.equal(ds().rop3MenuTab, '0', "'4' tabbed LEFT back");
  key('Escape');
  await flushFrames(1);
  assert.equal(ds().rop3Menu, 'closing', 'CANCEL armed the 5-frame close (@0x565a8 changeGmUiState(2))');
  await driveUntil(() => ds().rop3Menu === 'closed', 12, 'the close ran out into GameMenu_Close');
});

test('notebook-leaf-tab-shortcuts FIXED: CharMenu @0x33e38, KeywordMenu @0x6d028, TimeLine @0x5a11c accept 1/3 tab shortcuts', async () => {
  key('Escape'); // open the GameMenu through the -16 arm
  await flushFrames(1);
  assert.equal(ds().rop3Menu, 'open');
  assert.equal(ds().rop3MenuTab, '0'); // tab 0 is Char
  key('Enter'); // open Char leaf
  await flushFrames(4);
  assert.equal(ds().rop3Leaf, 'char');

  // CharMenu_KeyPressed @0x33ed0: '3' switches tab to KeywordMenu (tab 1)
  key('3');
  await flushFrames(4);
  assert.equal(ds().rop3MenuTab, '1');
  assert.equal(ds().rop3Leaf, 'keyword');

  // KeywordMenu_KeyProc @0x6d03c: '3' switches tab to TimeLine (tab 2)
  key('3');
  await flushFrames(4);
  assert.equal(ds().rop3MenuTab, '2');
  assert.equal(ds().rop3Leaf, 'timeline');

  // TimeLine_KeyProc @0x5a15c: '1' switches tab to KeywordMenu (tab 1)
  key('1');
  await flushFrames(4);
  assert.equal(ds().rop3MenuTab, '1');
  assert.equal(ds().rop3Leaf, 'keyword');

  // KeywordMenu_KeyProc @0x6d03c: '1' switches tab to CharMenu (tab 0)
  key('1');
  await flushFrames(4);
  assert.equal(ds().rop3MenuTab, '0');
  assert.equal(ds().rop3Leaf, 'char');

  // Close leaf
  key('Escape');
  await flushFrames(4);
  assert.equal(ds().rop3Leaf, 'closed');

  // Close GameMenu
  key('Escape');
  await flushFrames(1);
  assert.equal(ds().rop3Menu, 'closing', 'CANCEL armed the 5-frame close');
  await driveUntil(() => ds().rop3Menu === 'closed', 20, 'the close ran out into GameMenu_Close');
  await flushFrames(2);
});

test('the flip refusal is modelled: gmUiState 2 exists as the close-transition and the menuKey arms gate on it', async () => {
  const { createGmUiMachine, GM_UI_TRANSITIONS } = await import('../src/render/rop3/menu.js');
  const ui = createGmUiMachine({});
  ui.changeGmUiState(2);
  assert.equal(ui.gmUiState, 2, 'state 2 = the closing paper transition (@0x565a8 changeGmUiState(2) arms it)');
  assert.equal(GM_UI_TRANSITIONS[2], 0, 'and it tails GameMenu_Close — the state @0x56510-@0x56518 refuses CANCEL and @0x56554 refuses the tabs');
});

/* ============ (4) quicksave: sys-row manual save, DONE popup tap, live width ========= */

test('[S15-V01] no browser key opens a manual save; the native sys row does, and the DONE popup releases on a TAP (@0x52444)', async () => {
  const before = ds().rop3Quicksave;
  key('0'); // native '0': KeyProc idx 64 @0x51044 -> shared default @0x51098 -> inert; Digi owns 0x30
  await flushFrames(3);
  assert.equal(ds().rop3Quicksave, before, "the browser '0' no longer opens the save machine");
  // [S15-V01] The APK has no save key: QuickSave_OnMsgOpen @0x530cc is only
  // called with r0 = 1 (@0x4452c / @0x450b8). The manual save is the GameMenu
  // sys row: -16 @0x511b8 opens the menu, tab 4, GameMenu_select -> SysMenu
  // leaf, row 1 -> SysMenu_select(1) @0x5674c -> 0x56774 (step 3 + popup 0x10).
  press('Escape'); await flushFrames(20);
  assert.equal(ds().rop3Menu, 'open');
  for (let n = 0; n < 6 && ds().rop3MenuTab !== '4'; n += 1) { press('ArrowRight'); await flushFrames(20); }
  assert.equal(ds().rop3MenuTab, '4');
  press('Enter'); await flushFrames(30);
  assert.equal(ds().rop3Leaf, 'sys');
  press('ArrowDown'); await flushFrames(8);
  key('Enter');
  await flushFrames(1);
  assert.equal(ds().rop3Quicksave, 'saving', 'SysMenu_select row 1 @0x56774 opened the busy machine');
  // SysMenu_ProcessSave @0x531e8: step 3 -> 2, then the WRITE -> 1 (done).
  await flushFrames(6);
  assert.equal(ds().rop3Quicksave, 'saved', 'the write ran through the pump ticks');
  assert.equal(ds().rop3MenuPopup, 'open', 'the done popup holds for the player');
  // THE TRAP THIS FIXES (quicksave-done-popup-tap-trap): the tap arm answered
  // 'quicksave:swallow' forever — a touch-only soft-lock. Native
  // QuickSave_checkTouchPoint @0x52444 is literally `mvn r0,#4 (= -5 OK); bl
  // MainFrame_KeyPressed @0x6da88; b MainFrame_initTouchPoint` — ANY tap is
  // the OK key, the only dismiss path on a touch phone.
  canvas.fire('pointerdown', 120, 150);
  canvas.fire('pointerup', 120, 150);
  await flushFrames(2);
  assert.match(String(ds().rop3SoftkeyTap), /:quicksave:ok-defer$/, 'the tap queued the DONE popup release deferred to render tail per S08-V01');
  assert.equal(ds().rop3MenuPopup, 'closed');
  for (let i = 0; i < 4 && ds().rop3Leaf !== 'closed'; i += 1) { press('Escape'); await flushFrames(20); }
  for (let i = 0; i < 4 && ds().rop3Menu === 'open'; i += 1) { press('Escape'); await flushFrames(20); }
  assert.equal(ds().rop3Menu, 'closed', 'the menu walk leaves the room idle for the next case');
});

test('[S15-01] a manual save notice leaves the native System key dispatch live (digit 3 switches tab)', async () => {
  press('Escape'); await flushFrames(20);
  for (let n = 0; n < 6 && ds().rop3MenuTab !== '4'; n += 1) { press('ArrowRight'); await flushFrames(20); }
  press('Enter'); await flushFrames(30);
  press('ArrowDown'); await flushFrames(8);
  press('Enter');
  await driveUntil(() => ds().rop3Quicksave === 'saved', 40, 'the sys-row save wrote');
  key('3'); await flushFrames(1);
  // ORIGINAL-BUG P3-S15-R2-01: SysMenu_KeyPressed @0x59730/@0x59738 hands
  // digits 1/3 to GameMenu_LeftRight @0x56318 even while the manual notice
  // stands; only the scripted QuickSave_KeyPressed @0x53020 owns every key.
  assert.equal(ds().rop3SoftkeyTap, 'key:3:leaf:sys:leaf:char', 'the System element owns the key during a manual notice');
  assert.notEqual(ds().rop3Leaf, 'item', "'3' never falls through to the bag under the notice");
  assert.equal(ds().rop3MenuPopup, 'open', 'the completed notice survives the tab switch');
  // CharMenu_KeyPressed @0x33ed0-@0x33ef0: once Character owns the element,
  // the next digit 3 (only _bInGame is tested) tail-calls GameMenu_LeftRight
  // @0x56318 and selects Keyword. _iSaveStep stays 1 under the parked notice.
  await flushFrames(30);
  key('3');
  await flushFrames(4);
  assert.equal(ds().rop3Leaf, 'keyword', 'CharMenu_KeyPressed @0x33ed0 forwards the next digit 3 to Keyword');
  assert.equal(ds().rop3MenuTab, '1');
  assert.equal(ds().rop3MenuPopup, 'open', 'the manual notice stays parked after the second tab change');
  // KeywordMenu_Render @0x6c878 draws and tails to KeywordMenu_checkTouchPoint
  // @0x6c60c; SysMenu_Render @0x5700c no longer runs, so the parked manual
  // notice keeps _iSaveStep 1 and must not answer this tab's tap.
  canvas.fire('pointerdown', 120, 150);
  canvas.fire('pointerup', 120, 150);
  await flushFrames(2);
  assert.equal(ds().rop3MenuPopup, 'open', 'the tap belongs to the active Keyword element, not the parked System notice');
  assert.doesNotMatch(String(ds().rop3SoftkeyTap), /quicksave:/, 'the System save word never consumes another tab touch');
  for (let i = 0; i < 4 && ds().rop3Leaf !== 'closed'; i += 1) { press('Escape'); await flushFrames(20); }
  for (let i = 0; i < 4 && ds().rop3Menu === 'open'; i += 1) { press('Escape'); await flushFrames(20); }
  assert.equal(ds().rop3Menu, 'closed');
});

test('quicksave-done-width-baked FIXED + scripted-quicksave-writes-full-trio FIXED + no-incsavecnt FIXED — on REAL envelope round-trips', async () => {
  const { createRoP3SavesAdapter, projectProfileSave } = await import('../src/ui/rop3/saves.js');
  const {
    encodeRunSave, encodeItemSave, encodeProfileSave, decodeRunSave, decodeProfileSave,
    defaultProfileSave, incSaveCntRoP3,
  } = await import('../src/game/rop3/saves3.js');
  const mem = new Map();
  const storage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(k, String(v)); },
    removeItem: (k) => { mem.delete(k); },
  };
  const game = {
    mapId: 41, tickTime: -1, tickEvtNum: -1, goalIdx: -1,
    saveCnt: 0, invenCnt: 0, timeLCnt: 0, clearCount: 0, compPercent: 0, rankFlag: 0,
    rankFrameTimeMs: 0, playTimeMs: 0, rankTimeMs: 0,
    swMissionBytes: [0, 0, 0], itemSlots: [3],
  };
  const profile = { endings: [0, 0, 0, 0] };
  const published = {};
  let incCalls = 0;
  const session = {
    saveGameState: () => ({ game, profile: projectProfileSave(game, profile), item: { itemSlots: game.itemSlots } }),
    saveProfileState: () => ({ endings: [...profile.endings], options: [] }),
    incSaveCnt: () => { incCalls += 1; return incSaveCntRoP3(game); },
  };
  const adapter = createRoP3SavesAdapter({
    storage, session, publish: (k, v) => { published[k] = String(v); }, canvas: { width: 320 },
  });
  adapter.mount();
  const hex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join('');
  const runKey = adapter.envelopeKeys.runKey;
  // A pre-existing trio checkpoint with mapId 77 — the dead scripted prompt
  // must NOT turn that into its own state.
  mem.set(runKey, JSON.stringify({
    format: 'roomofprey3-native-save-v1', savedAtMs: 1,
    kg_h: hex(encodeProfileSave(defaultProfileSave())),
    dg_u: hex(encodeRunSave({ mapId: 77, tickTime: -1, tickEvtNum: -1, goalIdx: -1 })),
    it_e: hex(encodeItemSave({ itemSlots: [] })),
  }));
  const unhex = (s) => Uint8Array.from(String(s).match(/../g) ?? [], (h) => Number.parseInt(h, 16));

  // SCRIPTED (mode 1 = the op95 collect prompt): the machine picks the
  // kg_h-only writer — QuickSave state 1 -> SysMenu_ProcessSave @0x5322c
  // `beq @0x532a4` `mov r0,#3; bl GameData_saveType`; the saveType idx-3 arm
  // @0x4f170-@0x4f174 is `pop; b GameData_saveKGameData @0x4e714` ONLY (no
  // dg_u, no it_e, NO incSaveCnt — the trio is the saveType(0) arm @0x4f180).
  assert.equal(adapter.requestQuickSave({ type: 'quicksavePrompt', msg: 0x12 }).ok, true);
  adapter.tick(50); // 3 -> 2
  adapter.tick(50); // 2 -> write -> 1
  assert.equal(adapter.quickSave.lastWriteKind, 'kg_h', 'mode 1 wrote GameData_saveKGameData ONLY (saveType(3))');
  assert.equal(incCalls, 0, 'the scripted arm never runs GameData_incSaveCnt');
  let env = JSON.parse(mem.get(runKey));
  assert.equal(decodeRunSave(unhex(env.dg_u)).mapId, 77,
    'the pre-existing dg_u STAYS OUT of the continue target (the trio write would have clobbered 77 with 41)');
  assert.equal(decodeProfileSave(unhex(env.kg_h)).saveCnt, 0, 'kg_h saveCnt unchanged by the scripted write');
  // The done popup width rides the LIVE display word (@0x53264
  // `ldrsh r2,[r3,#0x4c]`): this ctx is 320 wide — the baked 240 would fail.
  assert.equal(adapter.quickSave.popup.width, 320, 'the done popup width is the live lcdW word');
  assert.equal(published.rop3QuicksaveDoneWidth, '320');
  adapter.handleKey('OK'); // QuickSave_KeyPressed @0x53020 releases

  // MANUAL (mode 0 = the sys row): incSaveCnt FIRST, then the trio.
  adapter.requestQuickSave({ mode: 0 });
  adapter.tick(50); adapter.tick(50);
  assert.equal(adapter.quickSave.lastWriteKind, 'trio', 'mode 0 wrote saveType(0): K + D + item');
  assert.equal(incCalls, 1, 'GameData_incSaveCnt @0x4f0fc ran inside the manual write');
  env = JSON.parse(mem.get(runKey));
  assert.equal(decodeRunSave(unhex(env.dg_u)).mapId, 41, 'the manual save wrote the live dg_u');
  assert.equal(decodeProfileSave(unhex(env.kg_h)).saveCnt, 1, 'the incremented counter RODE this save (inc happens BEFORE the writes)');
  adapter.handleKey('OK');
  adapter.requestQuickSave({ mode: 0 });
  adapter.tick(50); adapter.tick(50);
  env = JSON.parse(mem.get(runKey));
  assert.equal(decodeProfileSave(unhex(env.kg_h)).saveCnt, 2, 'the counter climbs per manual save (30 saves = mission 6)');
});

test('no-incsavecnt-on-save FIXED: GameData_incSaveCnt @0x4f0fc caps at 0x1D, fires setMissionSwitch(6,1) @0x4f138 at EXACTLY 30', async () => {
  const { incSaveCntRoP3, setMissionSwitchRoP3 } = await import('../src/game/rop3/saves3.js');
  const bit = (bank, id) => (bank[id >> 3] >>> (id & 7)) & 1;
  const game = { saveCnt: 0, swMissionBytes: [0, 0, 0] };
  let last = null;
  for (let i = 0; i < 34; i += 1) last = incSaveCntRoP3(game);
  assert.equal(game.saveCnt, 30, 'the counter stops at 30 (lsl 0x18; cmp #0x1d000000; bxgt — above 29 returns unchanged)');
  assert.equal(last.incremented, false, 'a 31st save does NOT re-increment');
  assert.equal(bit(game.swMissionBytes, 6), 1, 'exactly at 30 the tail `mov r0,#6; mov r1,#1; b #0x4eda4` completed mission 6');
  // The setMissionSwitch value==1 gate @0x4ee40: an already-set id is a NO-OP.
  game.swMissionBytes = [0, 0, 0];
  assert.equal(setMissionSwitchRoP3(game, 6, 1), true, 'first set writes');
  assert.equal(setMissionSwitchRoP3(game, 6, 1), false, 'already-set returns BEFORE the push and the all-19 scan');
  // The @0x4edec-@0x4ee10 AND-loop cascade: ids 0..0x12 all set -> mission 0x13.
  const cascade = { saveCnt: 29, swMissionBytes: [0, 0, 0] };
  for (let i = 0; i <= 0x12; i += 1) if (i !== 6) setMissionSwitchRoP3(cascade, i, 1);
  assert.equal(bit(cascade.swMissionBytes, 0x13), 0, 'mission 19 waits for ALL of 0..18');
  incSaveCntRoP3(cascade); // 29 -> 30 -> setMissionSwitch(6,1) completes the set
  assert.equal(bit(cascade.swMissionBytes, 6), 1);
  assert.equal(bit(cascade.swMissionBytes, 0x13), 1, 'the all-complete cascade tail lands @0x4ee30');
});

/* ================== (5) no-hide-show-lifecycle-pack3 ====================== */

test('no-hide-show-lifecycle-pack3 FIXED: the pack-3 lifecycle owner freezes the pump and stops/replays the BGM', async () => {
  const bgmEls = () => AUDIO_ELEMENTS.filter((el) => el.loop === true); // ONLY playBgm sets loop=true
  const before = bgmEls().length;
  // Arm the actual machine while visible: v6 lambda188 drops hidden keys.
  // Keep the pump-freeze proof by hiding with real work already at step 3.
  press('Escape'); await flushFrames(20);
  for (let n = 0; n < 6 && ds().rop3MenuTab !== '4'; n += 1) { press('ArrowRight'); await flushFrames(20); }
  press('Enter'); await flushFrames(30);
  press('ArrowDown'); await flushFrames(8);
  key('Enter');
  await flushFrames(1);
  assert.equal(ds().rop3Quicksave, 'saving', 'the sys-row save armed step 3 before hide');
  doc.hidden = true;
  doc.dispatch('visibilitychange');
  assert.equal(ds().rop3Hidden, '1', 'the pack-3 lifecycle owner marked the hide');
  assert.equal(ds().rop3AudioSuspended, '1', 'GameFrame_HideNotify @0x50180 `bl SM_StopSound @0x8a438` leg paused the streams');
  const liveBgm = bgmEls()[bgmEls().length - 1];
  assert.ok(liveBgm && liveBgm.pauses >= 1, 'the looping BGM element was paused (id retained — ShowNotify replays the CURRENT index @0x50154)');
  // THE FREEZE PROOF: SysMenu_ProcessSave needs the 50 ms slice to walk the
  // quicksave step machine; a hidden app advances NOTHING (the pause trio +
  // the pack-2 987f39d pump-freeze shape — the hidden gap is never charged).

  await flushFrames(30);
  assert.equal(ds().rop3Quicksave, 'saving', '30 slices while hidden left the machine parked at step 3 — no write ran');
  doc.hidden = false;
  doc.dispatch('visibilitychange');
  assert.equal(ds().rop3Hidden, '0');
  await flushFrames(10);
  assert.equal(ds().rop3Quicksave, 'saved', 'showing resumed the slices and the write completed');
  assert.equal(ds().rop3AudioSuspended, '0', 'GameFrame_ShowNotify @0x50154 `mov r0,#1; bl SM_PlayBg @0x8a564` + unpause trio');
  assert.ok(bgmEls().length > before, 'SM_PlayBg(1) REPLAYED the track on a NEW element — from the top, never a mid-position resume of the paused one');
  canvas.fire('pointerdown', 120, 150);
  canvas.fire('pointerup', 120, 150);
  await flushFrames(2);
  assert.match(String(ds().rop3SoftkeyTap), /quicksave:ok-defer$/, 'release the DONE popup (tap deferred to render tail per S08-V01)');
  for (let i = 0; i < 4 && ds().rop3Leaf !== 'closed'; i += 1) { press('Escape'); await flushFrames(20); }
  for (let i = 0; i < 4 && ds().rop3Menu === 'open'; i += 1) { press('Escape'); await flushFrames(20); }
  assert.equal(ds().rop3Menu, 'closed');
});

test('the audio adapter suspend/resume pair is idempotent and stops the BGM on hide', async () => {
  const { createRoP3AudioAdapter } = await import('../src/ui/rop3/audio.js');
  const made = [];
  const published = {};
  const adapter = createRoP3AudioAdapter({
    publish: (k, v) => { published[k] = String(v); },
    createPlayer: (src) => {
      const el = {
        src, loop: false, volume: 1, plays: 0, pauses: 0,
        play() { this.plays += 1; return Promise.resolve(); },
        pause() { this.pauses += 1; },
      };
      made.push(el);
      return el;
    },
  });
  adapter.mount();
  made.length = 0; // S16-15: the mount-time S_EFF bank is not a play
  adapter.handle({ type: 'map', music: 3 });
  assert.equal(made.length, 1);
  assert.equal(adapter.suspend(), true);
  // MainFrame_HideNotify @0x6e5f4 -> SM_StopSound @0x8a438 -> StopBgmSound
  // @0x8a3c8: the player stops, _bBgmPlaying/_currentBgmClipIdx clear, but the
  // clip stays loaded (_pBgmClip is only freed by SM_ReleaseBgSnd).
  assert.equal(made[0].pauses, 1, 'the HideNotify SM_StopSound leg stopped the BGM');
  assert.equal(adapter.status().bgmId, null, 'the stopped player is no longer live');
  assert.equal(adapter.status().policy.playingBgmIdx, null);
  assert.equal(adapter.status().policy.clipLoaded, true, 'Stop keeps the loaded clip');
  assert.equal(adapter.status().policy.currentBgmIdx, -1);
  assert.equal(adapter.status().suspended, true);
  assert.equal(adapter.suspend(), false, 'double-suspend is inert');
  assert.equal(adapter.resume({ inGame: true }), true);
  assert.equal(made.length, 2, 'ShowNotify SM_PlayBg(1) restarts the clip on a FRESH element (from the top — never a seek/resume to the old position)');
  assert.equal(made[1].plays, 1);
  assert.equal(made[0].plays, 1, 'the superseded element is released, not replayed');
  assert.equal(made[0].src, '', 'release() cleared the superseded src');
  assert.equal(adapter.status().bgmId, 3);
  assert.equal(adapter.resume({ inGame: true }), false, 'double-resume is inert');
  assert.equal(published.rop3AudioSuspended, '0');
});

/* =============== (6) the select surface mounts and answers ================= */

test('select-surface-never-mounted FIXED: the composition root builds the select surface and the cursor-tap rule replaces respondSelect(0)', async () => {
  const { createRoP3HostAdapters } = await import('../src/ui/rop3/index.js');
  const calls = [];
  const published = {};
  const sel = {
    // op 88 = 2 rows (EventMgr_select prep @0x430c8 table; ROP3_SELECT.ops)
    options: [{ labelText: '본다' }, { labelText: '보지 않는다' }],
    selected: 0, closePhase: 0, id: 'select:1:0:1', opcode: 88,
    timerTotalSec: -1, displaySeconds: -1,
  };
  const session = {
    selectState: () => sel,
    selectShift: (d) => { calls.push(['shift', d]); sel.selected = Math.max(0, Math.min(1, sel.selected + d)); return { moved: true }; },
    selectConfirm: (row, id) => { calls.push(['confirm', row, id]); sel.closePhase = 1; return {}; },
    selectBack: () => { calls.push(['back']); },
  };
  const adapters = createRoP3HostAdapters(
    {
      publish: (k, v) => { published[k] = String(v); },
      session,
      deviceSize: () => ({ W: 240, H: 400 }),
      deviceCenter: () => ({ CX: 120, CY: 200 }),
      selectRowHs: () => [26, 26],
      selectFrameNo: () => 3,
    },
    { only: ['select'], autoMount: true },
  );
  const select = adapters.select;
  assert.ok(select && select.surface === 'select', 'createRoP3HostAdapters now COMPOSES the select surface (it existed unmounted before this job)');
  // BACK ZONE FIRST (@0x498c4 precedes the row loop @0x4990c): the right
  // softkey corner [W-53..W-2]×[H-20..H-2] inclusive (@0x6dde8 + @0x6dd80)
  // injects -16 — select-right-softkey-opens-menu (the selectBack seam opens
  // the GameMenu OVER the parked select, EventMgr_KeyPressed @0x49804).
  assert.equal(select.handlePointer(216, 390), 'back');
  assert.deepEqual(calls.pop(), ['back']);
  // Cursor-tap rule (@0x41ef8-@0x41f24): a tap on a NON-cursor row MOVES the
  // cursor ONLY (`strhne` @0x41f10); a tap on the CURSOR row injects -5
  // (@0x41f20 `mvn r0,#4`). select-tap-commits-row-zero is gone.
  assert.equal(select.handlePointer(120, 320), 'move');
  assert.deepEqual(calls.pop(), ['shift', 1], 'tapped row 1 while the cursor sat on 0: the cursor moved, NOTHING committed');
  assert.equal(select.handlePointer(120, 320), 'confirm', 'the second tap is ON the cursor row now: -5');
  assert.deepEqual(calls.pop(), ['confirm', 1, 'select:1:0:1']);
  // EventMgr_KeyPressed @0x49804-@0x49814: after the commit the answered close
  // phase (+0x1c) is nonzero and every key is refused (including CLR).
  assert.equal(select.handleKey('up'), 'answered');
  assert.equal(select.handleKey('CLR'), 'answered');
  assert.equal(calls.length, 0, 'no VM verb fired during the close phase');
  sel.closePhase = 0; // re-open the input window for the key-table proof
  sel.selected = 0;
  // Keys (keyboard-dead-in-dialogue-waits): up/down move the cursor, OK
  // commits the CURSOR row, CLR backs — all through the VM own verbs.
  assert.equal(select.handleKey('up'), 'shift:-1');
  assert.deepEqual(calls.pop(), ['shift', -1]);
  assert.equal(select.handleKey('OK'), 'confirm');
  assert.deepEqual(calls.pop(), ['confirm', 0, 'select:1:0:1']);
  // The OK commit set closePhase=1: CLR is refused until the fade retires.
  assert.equal(select.handleKey('CLR'), 'answered');
  assert.equal(calls.length, 0, 'no back verb during the close phase');
  sel.closePhase = 0;
  assert.equal(select.handleKey('CLR'), 'back');
  assert.deepEqual(calls.pop(), ['back']);
});

test('the mounted select keeps its fail-closed row contract (refused factor inputs answer NOTHING, the -16 corner still answers)', async () => {
  const { createRoP3HostAdapters } = await import('../src/ui/rop3/index.js');
  const answered = [];
  const session = {
    selectState: () => ({ options: [{ labelText: 'a' }, { labelText: 'b' }], selected: 0, closePhase: 0, id: 's', opcode: 90, timerTotalSec: -1, displaySeconds: -1 }),
    selectShift: () => { answered.push('shift'); },
    selectConfirm: () => { answered.push('confirm'); },
    selectBack: () => { answered.push('back'); },
  };
  const select = createRoP3HostAdapters(
    { publish: () => {}, session, deviceSize: () => ({ W: 240, H: 400 }), deviceCenter: () => ({ CX: 120, CY: 200 }) },
    { only: ['select'], autoMount: true },
  ).select;
  // The op-90 (boxY arm B) row tap refuses WITHOUT the live halfwords the
  // closed forms were refused for (M @0x72378 / contentH via @0x7745c — the
  // contract refuses to guess), and a refused tap answers NOTHING.
  assert.equal(select.handlePointer(120, 330), 'need-m');
  assert.deepEqual(answered, [], 'no VM verb fired on a refused layout');
  // The back zone needs only the live device halves — it still answers -16.
  assert.equal(select.handlePointer(216, 390), 'back');
  assert.equal(answered.pop(), 'back');
});

/* ===================== (7) SOURCE-HOST wiring proofs ======================= */

const appSrc = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
const slice = (start, end) => {
  const a = appSrc.indexOf(start);
  assert.ok(a >= 0, `app.js marker "${start.slice(0, 48)}" found`);
  const b = appSrc.indexOf(end, a);
  assert.ok(b > a, `app.js marker "${end.slice(0, 48)}" after it`);
  return appSrc.slice(a, b);
};

test('[P3-C20] wiring: no pump epoch answers a player wait; the select arm paints and ticks the native countdown; the close-up arm runs its frame', () => {
  const pump = slice('// ------------------------------ ONE rAF pump', 'function rop3PaintFrame(');
  assert.ok(!appSrc.includes('rop3PumpDrainWaits'), 'the scripted-drain flag is gone');
  for (const v of ['advanceDialogue', 'respondSelect', 'dismissPopup', 'releaseCloseUp']) {
    assert.ok(!new RegExp(`rop3\\.session\\.${v}\\(`).test(pump), `the pump never answers a wait via ${v}`);
  }
  assert.ok(!/if \(snap\.wait === 'select'\) rop3\.session\.respondSelect\(0\);/.test(pump), 'the old unconditional respondSelect(0) line is GONE');
  assert.ok(pump.includes('syncRoP3SelectMount'), 'the select surface mounts with the wait');
  // [P3-S21-18] The select paint carries THIS frame's draw instant:
  // EventMgr_drawSTimer @0x48ec0-0x48f18 samples the current clock before the
  // strip is drawn (bank + now - start), so paint and tick share sliceNow.
  assert.ok(pump.includes('rop3Host.select.paint(sliceWallMs, sliceNow)'), 'the select frame paints the mounted surface with the draw timestamp (EventMgr_drawSelect inside the EventMgr frame)');
  // The held select still TICKS (STimer countdown + answered close ride advanceGameTime through tick).
  // Native EventMgr_STimerPause/On/drawSTimer read MC_knlCurrentTime (bl 0x938e4 @0x428c8/0x428e4/0x42a1c/
  // 0x48ec0/0x48eec, pinned in rop3-parity-minigames P3-SELECT-PLAYTIME-WALL-CLOCK), so the tick carries the
  // slice's real whole ms (sliceWallMs; 50 only as the no-sample fallback) - never a baked 50.
  const selArm = pump.slice(pump.indexOf("snap.wait === 'select'"));
  assert.ok(selArm.includes('rop3.session.tick(sliceWallMs, sliceNow)'), 'the held select tick carries the draw timestamp (STimer bank + now - start @0x48ec0)');
  assert.ok(/tick\(sliceWallMs\)/.test(selArm), 'the held select ticks by the real ms (MC_knlCurrentTime)');
  assert.ok(!/tick\(50\)/.test(selArm), 'no baked 50 ms tick under the select');
  assert.ok(/const sliceWallMs = pendingMs === null \? 50 : Math\.floor\(pendingMs\)/.test(pump), 'integer real ms; 50 only before the first wall sample');
  assert.ok(pump.includes("snap.wait === 'dialogue'") && /rop3DialoguePaging\.pageIndex/.test(pump), 'the held dialogue repaints the CURRENT page, not a restart');
  assert.ok(/snap\.wait === 'closeUp'\) \{[\s\S]{0,700}?rop3\.session\.tick\(sliceWallMs\)/.test(pump), 'the close-up arm runs its frame (tickMovie @0x4a060 -> @0x4a070)');
  const openArm = slice('async function beginRoP3Opening()', 'async function applyRoP3RunLanding(');
  assert.ok(openArm.includes('drainOpening({ holdDialogue: true })'), 'the live opening holds on its first player-owned wait');
  assert.ok(!openArm.includes('staticCapture'), 'the live path never sets the oracle static capture');
  // [P3-C20] No live host path drains: the minigame return and the terminal
  // refresh sync + repaint only (the pump and the input legs own the waits).
  assert.ok(!appSrc.includes('rop3.runToIdle('), 'no live RoP3 path drains');
  const miniReturn = slice('async function resolveRoP3Minigame(', 'function paintRoP3MiniFrame()');
  assert.ok(!miniReturn.includes('runToIdle'), 'the minigame return never drains');
  const termRefresh = slice('async function refreshRoP3RoomAfterTerminal()', '// ---- minigame mount');
  assert.ok(!termRefresh.includes('runToIdle'), 'the terminal refresh never drains');
});

test('wiring: the tap arms inject OK into the quicksave modal and answer the select through the surface', () => {
  const tap = slice('async function routeRoP3LogicalTap(', 'let rop3SoftkeyTapBusy');
  // [S15-07 / S08-V01] The branch calls the saves machine's tap(tapX, tapY, act):
  // the manual save latches coordinates and act for the render tail (SysMenu_checkTouchPoint @0x55cf8).
  assert.ok(tap.includes('rop3Host.saves.tap('), 'the quicksave tap rides the saves machine');
  assert.ok(tap.includes("r?.closed === true ? 'ok-close'"), 'the DONE notice still closes on a tap');
  assert.ok(!tap.includes('quicksave:swallow'), "the 'quicksave:swallow' soft-lock is gone");
  assert.ok(tap.includes('rop3Host.select.handlePointer'), 'the select tap rides the mounted surface (back-zone-first + cursor-tap rule)');
  assert.ok(!/snap\.wait === 'select'\) \{\s*\n\s*rop3\.session\.respondSelect\(0\);/.test(tap), 'the blind respondSelect(0) tap arm is GONE');
});

test('in-game keyword close-up touch page FIXED: KeywordDscMenu_checkTouchPoint @0x6ab08 scans page 0xb, not timeline page 0xc', () => {
  const nbTap = slice('function rop3NbTap(', 'function rop3LeafTap(');
  // [S12-02] KeywordDscMenu_checkTouchPoint @0x6ab08 / @0x6aba4: in-game close-up scans page 0xb, not timeline page 0xc
  assert.ok(!nbTap.includes("nb.view === 'keyworddsc' ? [nb.imgShown ? 0xc"), 'rop3NbTap does not scan page 0xc for in-game close-up (0xc is timeline tabs)');
  assert.ok(
    /nb\.view === 'keyworddsc'\s*\?\s*\[nb\.(?:imgShown\s*\?\s*0x0?b|kdscTouchPage)/.test(nbTap),
    'rop3NbTap scans page 0xb for in-game close-up',
  );

  // Cross-check against td/T_D_GM touch layouts:
  const layouts = loadTouchLayouts(JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/shell-records.json'), 'utf8')));
  const gm = layouts['td/T_D_GM'];
  const hit = (p, x, y) => p.zones.find((z) => x >= z.absX1 && x < z.absX2 && y >= z.absY1 && y < z.absY2)?.act ?? -1;

  // On native page 0xb, all 4 outside-image centers hit dismissal act 15000:
  assert.equal(hit(gm.pages[0xb], 26, 204), 15000, 'left outside-image tap hits act 15000 on page 0xb');
  assert.equal(hit(gm.pages[0xb], 120, 341), 15000, 'bottom outside-image tap hits act 15000 on page 0xb');
  assert.equal(hit(gm.pages[0xb], 213, 204), 15000, 'right outside-image tap hits act 15000 on page 0xb');
  assert.equal(hit(gm.pages[0xb], 120, 64), 15000, 'top outside-image tap hits act 15000 on page 0xb');
  // Central image area is dead space:
  assert.equal(hit(gm.pages[0xb], 120, 200), -1, 'central image area is excluded (not dismissable)');

  // On timeline tab strip page 0xc (the bug), outside points missed:
  assert.equal(hit(gm.pages[0xc], 26, 204), -1, 'timeline page 0xc misses left outside tap');
  assert.equal(hit(gm.pages[0xc], 120, 341), -1, 'timeline page 0xc misses bottom outside tap');
});

test('wiring: the keydown carries the wait legs + room keypad legs; the only 0 owner is the QuickMenu notice; no in-room save key', () => {
  const kb = slice('// ------------------- keyboard routing (native keypad aliases)', '// Release-family hold');
  // [S06-09] QuickMenu_KeyPressed @0x89a74 states 4..7 change state without
  // inspecting the key, so phone 0 must reach an ACTIVE bag notice. It must
  // not be a blanket intercept: the minigame pad, skip leg and dialogue leg
  // keep the keys they own.
  const zeroArm = /if \(key === '0' && rop3Shell\.leaf\?\.kind === 'item' && rop3Shell\.leaf\.qm\)/.exec(kb);
  assert.ok(zeroArm, 'the 0 arm is gated on the QuickMenu owner (state 4..7 ignore the key)');
  assert.ok(zeroArm.index > kb.indexOf('snap.wait === \'minigame\' || rop3Mini'), 'the minigame digit pad sees 0 first');
  assert.ok(zeroArm.index > kb.indexOf('rop3Host.saves?.quickSavePopup'), 'the QuickSave notice owner sees 0 first');
  assert.ok(!kb.includes("key === '0' && snap.wait === 'dialogue'"), 'dialogue does not gain a 0 intercept');
  assert.ok(!kb.includes("key === '0' && snap.skipping"), 'the skip leg does not gain a 0 intercept');
  // [S12-05] key 0 routes to active notebook leaf (@0x6ca9c), not quicksave
  assert.ok(kb.includes("key === '0'"), "key 0 routes to active notebook leaf");
  assert.ok(/rop3Shell\.collection && \(key === '0'/.test(kb), 'pre-game collection digit 0 is routed to native photo toggle (KeywordDscMenu_KeyPressed @0x6ca9c)');
  assert.ok(!kb.includes("quicksave:key:0"), "key 0 does not trigger quicksave");
  assert.ok(kb.includes("key === '#' && rop3SkipEntryAllows(snap)"), 'the skip key stays the native # (0x23)');
  assert.ok(!kb.includes("key === 'F5'"), 'no in-room F5 save shortcut exists (GameFrame_KeyProc has no save arm)');
  assert.ok(!kb.includes('rop3QuickSaveAliasRefusal'), 'the alias refusal guard is gone with the alias');
  assert.ok(kb.includes('rop3WaitKeySync'), 'the dialogue/select/popup/closeUp keydown leg exists');
  assert.ok(kb.includes('rop3RoomIdleKeySync'), 'the room-idle keydown leg exists');
  assert.ok(kb.indexOf('rop3Shell.menu || rop3Shell.leaf') < kb.indexOf('rop3WaitKeySync'), 'the shell owns input above the wait legs (the parked-select-under-menu case)');
  assert.ok(kb.includes("key === '1' || key === '3'"), "the GameMenu digit tabs ride the keydown");
});

test('wiring: the host ctx feeds the select surface LIVE display words, and the saves machine got both native writers', () => {
  const hostCtx = slice('const hostCtx = {', 'rop3Host = createRoP3HostAdapters(hostCtx)');
  assert.ok(hostCtx.includes('deviceSize: () => ({ W: canvas.width, H: canvas.height })'), 'live _lcdG halves (never 240/400 baked)');
  assert.ok(hostCtx.includes('selectFrameNo'), 'the clock blink twin rides the pump counter');
  assert.ok(hostCtx.includes('lcdWidth: () => canvas.width'), 'the quicksave done width reads the live lcdW');
  const seam = slice('// ---- [p3-G3] select surface seam', '// ---- [p3-G3] no-incsavecnt-on-save');
  assert.ok(seam.includes('moveSelectCursor') && seam.includes('beginSelectConfirm'), 'the seams ride the VM OWN verbs');
  assert.ok(seam.includes('rop3OpenGameMenu'), 'selectBack opens the GameMenu over the parked select (@0x49804 -> @0x59108)');
  assert.ok(['timerLimitMs', 'timerElapsedMs', 'timerShow', 'timerLoaded'].every((k) => seam.includes(`${k}:`)), 'the live STimer words reach the adapter (drawSelect @0x49390 -> drawSTimer @0x48d64)');
  assert.ok(hostCtx.includes('stimerImage: rop3StimerImage()'), 'the host supplies the i/IMG_STIMER sheet the clock clips read');
  const savesSrc = fs.readFileSync(path.join(root, 'src/ui/rop3/saves.js'), 'utf8');
  assert.ok(savesSrc.includes('flushCollectionSave: () => adapter.flushCollectionSave()'), 'the machine is wired BOTH saveType arms');
  assert.ok(savesSrc.includes('incSaveCnt MISSING'), 'a host without incSaveCnt fails LOUD, never silently skips the counter');
  const qs3 = fs.readFileSync(path.join(root, 'src/ui/rop3/quicksave3.js'), 'utf8');
  assert.ok(/SAVE_STATE\.SCRIPTED[\s\S]{0,220}flushCollectionSave/.test(qs3), 'the SCRIPTED state picks the kg_h-only writer (saveType(3) @0x4f170)');
});

test('wiring: the pack-3 lifecycle owner registers visibility/blur/focus and the pump freezes hidden', () => {
  const start3 = slice('async function startRoP3() {', 'async function startRoP4() {');
  assert.ok(start3.includes("['visibilitychange', rop3VisibilityRoute]"), 'the visibilitychange route exists');
  // v6 method 244 @0x3dacc focus loss returns without a guest callback;
  // browser-adaptive policy (2026-10-12) keeps visible blur silent.
  assert.match(start3, /window\.addEventListener\('blur', \(\) => \{\s*if \(shouldSkipVisibleBlurForFocusLoss\(\)\) return;\s*rop3OnAppHide\(\);/, 'visible-blur guard preserves the real-hide route');
  assert.ok(start3.includes("['pagehide', rop3OnAppHide]"), 'pagehide pauses');
  assert.ok(start3.includes("window.addEventListener('focus', rop3OnAppShow)"), 'focus registration retained');
  assert.ok(start3.includes('rop3Host.audio.suspend()'), 'the HideNotify leg stops the BGM');
  assert.ok(start3.includes('rop3Host.audio.resume({ inGame: rop3GameStarted, callback: showCallback })'), 'the ShowNotify leg passes inGame and callback (S16-12, S12-07, S16-R2-01, S16-R2-05)');
  const pump = start3.slice(start3.indexOf('function rop3Pump(ts)'));
  assert.ok(/if \(rop3AppHidden\) \{[\s\S]{0,500}requestAnimationFrame\(rop3Pump\);\s*\n\s*return;/.test(pump), 'the pump advances NOTHING while hidden and never charges the gap');
});
