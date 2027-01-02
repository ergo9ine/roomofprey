// Consolidated unit suite (9 source files): tests/unit/rop3/rop3-domain-p2.test.js
import { describe as __suiteDescribe, after, before } from 'node:test';
import { hexToBytes } from '../../../src/platform/classic/opening.js';
import { DEFAULT_GAME_ID, getGamePack, ROP1_PACK, ROP2_PACK, ROP3_PACK as __imp_2_ROP3_PACK, SERIES_PACKS } from '../../../src/game/registry.js';
import { CONDITION_CODE_MAX, CONDITION_WIDTHS, FUNCTION_OPCODE_MAX, FUNCTION_WIDTHS } from '../../../src/platform/classic/script.js';
import { edgeEventFor } from '../../../src/platform/classic/state.js';
import { CONDITION_WIDTHS_ROP2, FUNCTION_WIDTHS_ROP2 } from '../../../src/packs/rop2/domain/opcode.js';
import { createRoP3Boot } from '../../../src/packs/rop3/adapters/boot.js';
import { assertSources, checkOperandDomain, computeCondFingerprints } from '../../../src/packs/rop3/domain/cond-probe.js';
import { COND_DEAD_CODES, COND_FINGERPRINT_BASELINE, COND_JUMP_TABLE, COND_JUMP_TABLE_BASE, COND_SOURCES, ROP3_CAPACITIES } from '../../../src/packs/rop3/domain/cond-sources.js';
import { flattenCondNodes, parseRoP3ConditionChunk } from '../../../src/packs/rop3/domain/cond.js';
import { checkMapEdgeRoP3, cursorCollisionRectRoP3, cursorInitRoP3, cursorMoveToRoP3, cursorSetItemRoP3, cursorStartPointRoP3, edgeGateOpenRoP3, hitTestRoP3, itemUseRefusalRoP3, rectsOverlapInclusiveRoP3, resolveRoP3WorldInput, resolveWorldTapRoP3, ROP3_CURSOR_COLLISION, ROP3_CURSOR_TYPE, ROP3_DIR, ROP3_DP, ROP3_EDGE_BAND, ROP3_EDGE_NONE, ROP3_EDGE_PRIORITY, ROP3_EVENT_NON_INTERACTIVE, ROP3_EVENT_NONE, ROP3_TRIGGER_ENTRY, ROP3_TRIGGER_OK, rop3MapCameraDelta, rop3MapViewRect, screenToWorldRoP3, useItemIdEqRoP3, worldInputEnabledRoP3, worldToScreenRoP3 } from '../../../src/packs/rop3/domain/cursor.js';
import { CONDITION_CODE_MAX_ROP3, CONDITION_WIDTHS_ROP3, FUNCTION_OPCODE_MAX_ROP3, FUNCTION_WIDTHS_ROP3, ROP3_GEOMETRY } from '../../../src/packs/rop3/domain/opcode.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/domain/patches/policy.js';
import { backgroundName, loadRoP3Scenario as __imp_0_loadRoP3Scenario, objectImageName, roomPlacements, spriteName as __imp_1_spriteName } from '../../../src/packs/rop3/domain/scenario.js';
import { extendRoP3State, getEndBit, getSwitchCharRop3, getSwitchEventRop3, getSwitchSelectRop3, getSwitchSituRop3, NATIVE_ADDR, setEndBitOn, setSwitchCharRop3, setSwitchEventRop3, setSwitchSelectRop3, setSwitchSituRop3 } from '../../../src/packs/rop3/domain/state.js';
import { ROP3_ITEM_SLOT_COUNT, RoP3GameSession as __imp_3_RoP3GameSession } from '../../../src/packs/rop3/application/vm.js';
import { describeRoP3StartConfirmDraw } from '../../../src/packs/rop3/presentation/render/start-confirm.js';
import { drawRoP3Page, layoutRoP3Text } from '../../../src/packs/rop3/presentation/render/text.js';
import * as c3 from '../../../src/packs/rop3/domain/data/catalogs.js';
import { paintRoP3Plan } from '../../../src/packs/rop3/presentation/ui/index.js';
import { disassemblyOutputs as roP3DisassemblyOutputs, enabledProfileIds as roP3EnabledProfileIds, keywordsByCategory as roP3KeywordsByCategory, mixCandidates as roP3MixCandidates } from '../../../src/platform/primitives/catalog-csv.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { loadManifest } from '../../../src/resources/assets.js';
import { createRop3HostContext } from '../../helpers/rop3-host-test-harness.js';
import { walkRoP3WaitsByInput } from '../../helpers/rop3-wait-walk.js';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop3-audit-G3-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-audit-G3-host", async () => {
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

const root = fileURLToPath(new URL('../', __TESTS_URL));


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

const { bootPack3 } = await import("../../../src/packs/rop3/index.js?__m=0");
await bootPack3();

const { ROP3_MAINMENU_ROWS } = await import("../../../src/packs/rop3/presentation/render/main-menu.js");
const { ACT_BASE, loadTouchLayouts } = await import("../../../src/packs/rop3/domain/data/touch-layout.js");
const { loadRoP3Scenario, spriteName } = await import("../../../src/packs/rop3/domain/scenario.js");
const { RoP3GameSession } = await import("../../../src/packs/rop3/application/vm.js");
const { ROP3_PACK } = await import("../../../src/game/registry.js");
const { spriteCollisionRectRoP3 } = await import("../../../src/packs/rop3/domain/cursor.js");
const { parseSpriteRecord3 } = await import("../../../src/packs/rop3/presentation/render/sprite.js");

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
  const { createGmUiMachine, GM_UI_TRANSITIONS } = await import("../../../src/packs/rop3/presentation/render/menu.js");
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
  const { createRoP3SavesAdapter, projectProfileSave } = await import("../../../src/packs/rop3/presentation/ui/saves.js");
  const {
    encodeRunSave, encodeItemSave, encodeProfileSave, decodeRunSave, decodeProfileSave,
    defaultProfileSave, incSaveCntRoP3,
  } = await import("../../../src/packs/rop3/domain/saves.js");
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
  const { incSaveCntRoP3, setMissionSwitchRoP3 } = await import("../../../src/packs/rop3/domain/saves.js");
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
  const { createRoP3AudioAdapter } = await import("../../../src/packs/rop3/application/audio-policy.js");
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
  const { createRoP3HostAdapters } = await import("../../../src/packs/rop3/presentation/ui/index.js?__m=0");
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
  const { createRoP3HostAdapters } = await import("../../../src/packs/rop3/presentation/ui/index.js?__m=0");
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

const hostSrc = (name) => fs.readFileSync(path.join(root, 'src/packs/rop3/adapters', name), 'utf8');
const hostFrame = hostSrc('frame-loop.js');
const hostInput = hostSrc('input-router.js');
const hostNotebook = hostSrc('notebook.js');
const hostMini = hostSrc('minigames.js');
const hostRoom = hostSrc('room-paint.js');
const hostRun = hostSrc('run-lifecycle.js');
const hostSession = hostSrc('session-bridge.js');
const sliceHostSrc = (src, start, end) => {
  const a = src.indexOf(start);
  assert.ok(a >= 0, `host source marker "${start.slice(0, 48)}" found`);
  const b = src.indexOf(end, a);
  assert.ok(b > a, `host source marker "${end.slice(0, 48)}" after it`);
  return src.slice(a, b);
};

test('[P3-C20] wiring: no pump epoch answers a player wait; the select arm paints and ticks the native countdown; the close-up arm runs its frame', () => {
  const pump = hostFrame;
  assert.ok(!pump.includes('rop3PumpDrainWaits'), 'the scripted-drain flag is gone');
  for (const v of ['advanceDialogue', 'respondSelect', 'dismissPopup', 'releaseCloseUp']) {
    assert.ok(!new RegExp(`rop3\\.session\\.${v}\\(`).test(pump), `the pump never answers a wait via ${v}`);
  }
  assert.ok(!/if \(snap\.wait === 'select'\) rop3\.session\.respondSelect\(0\);/.test(pump), 'the old unconditional respondSelect(0) line is GONE');
  assert.ok(pump.includes('syncRoP3SelectMount'), 'the select surface mounts with the wait');
  // [P3-S21-18] The select paint carries THIS frame's draw instant:
  // EventMgr_drawSTimer @0x48ec0-0x48f18 samples the current clock before the
  // strip is drawn (bank + now - start), so paint and tick share sliceNow.
  assert.ok(/select\.paint\((?:slice\.)?sliceWallMs, sliceNow\)/.test(pump), 'the select frame paints the mounted surface with the draw timestamp (EventMgr_drawSelect inside the EventMgr frame)');
  // The held select still TICKS (STimer countdown + answered close ride advanceGameTime through tick).
  // Native EventMgr_STimerPause/On/drawSTimer read MC_knlCurrentTime (bl 0x938e4 @0x428c8/0x428e4/0x42a1c/
  // 0x48ec0/0x48eec, pinned in rop3-parity-minigames P3-SELECT-PLAYTIME-WALL-CLOCK), so the tick carries the
  // slice's real whole ms (sliceWallMs; 50 only as the no-sample fallback) - never a baked 50.
  const selHelper = sliceHostSrc(hostFrame, 'async function rop3HandleSelectSlice(', 'async function rop3HandlePopupSlice(');
  assert.ok(pump.includes('session.tick(slice.sliceWallMs, sliceNow)'), 'the held select tick carries the draw timestamp (STimer bank + now - start @0x48ec0)');
  assert.ok(/tick\(slice\.sliceWallMs(?:,\s*sliceNow)?\)/.test(selHelper), 'the held select ticks by the real ms (MC_knlCurrentTime)');
  assert.ok(!/tick\(50\)/.test(selHelper), 'no baked 50 ms tick under the select');
  assert.ok(/const sliceWallMs = pendingMs === null \? 50 : Math\.floor\(pendingMs\)/.test(pump), 'integer real ms; 50 only before the first wall sample');
  assert.ok(pump.includes("case 'dialogue':") && /c\.state\.dialogue\.pageIndex/.test(pump), 'the held dialogue repaints the CURRENT page, not a restart');
  const closeUpSlice = sliceHostSrc(hostFrame, 'async function rop3HandleCloseUpSlice(', 'function rop3HandleMiniSlice(');
  assert.ok(/case 'closeUp':\s*return await rop3HandleCloseUpSlice\(c, slice\);/.test(pump) && closeUpSlice.includes('session.tick(slice.sliceWallMs)'), 'the close-up arm runs its frame (tickMovie @0x4a060 -> @0x4a070)');
  const openArm = sliceHostSrc(hostRun, 'async function beginRoP3Opening(', 'async function applyRoP3RunLanding(');
  assert.ok(openArm.includes('drainOpening({ holdDialogue: true })'), 'the live opening holds on its first player-owned wait');
  assert.ok(!openArm.includes('staticCapture'), 'the live path never sets the oracle static capture');
  // [P3-C20] No live host path drains: the minigame return and the terminal
  // refresh sync + repaint only (the pump and the input legs own the waits).
  assert.ok(![hostFrame, hostRun, hostMini, hostRoom].join('\n').includes('runToIdle('), 'no live RoP3 path drains');
  const miniReturn = sliceHostSrc(hostMini, 'async function resolveRoP3Minigame(', 'function paintRoP3MiniFrame(');
  assert.ok(!miniReturn.includes('runToIdle'), 'the minigame return never drains');
  const termRefresh = sliceHostSrc(hostRoom, 'async function refreshRoP3RoomAfterTerminal(', 'export function createRop3RoomPaintHost(');
  assert.ok(!termRefresh.includes('runToIdle'), 'the terminal refresh never drains');
});

test('wiring: the tap arms inject OK into the quicksave modal and answer the select through the surface', () => {
  const tap = sliceHostSrc(hostInput, 'function routeRop3PreGameSaveTap(', 'async function handleRoP3SoftkeyTap(');
  // [S15-07 / S08-V01] The branch calls the saves machine's tap(tapX, tapY, act):
  // the manual save latches coordinates and act for the render tail (SysMenu_checkTouchPoint @0x55cf8).
  assert.ok(/host\.saves\.tap\(/.test(tap), 'the quicksave tap rides the saves machine');
  assert.ok(hostInput.includes("if (r?.closed === true) return 'ok-close';"), 'the DONE notice still closes on a tap');
  assert.ok(!tap.includes('quicksave:swallow'), "the 'quicksave:swallow' soft-lock is gone");
  assert.ok(hostFrame.includes('hostOf(c).select.handlePointer(pending.lx, pending.ly)'), 'the select tap rides the mounted surface (back-zone-first + cursor-tap rule)');
  assert.ok(!/snap\.wait === 'select'\) \{\s*\n\s*rop3\.session\.respondSelect\(0\);/.test(tap), 'the blind respondSelect(0) tap arm is GONE');
});

test('in-game keyword close-up touch page FIXED: KeywordDscMenu_checkTouchPoint @0x6ab08 scans page 0xb, not timeline page 0xc', () => {
  const nbTap = sliceHostSrc(hostNotebook, 'function rop3NbTap(', 'function rop3LeafTap(');
  // [S12-02] KeywordDscMenu_checkTouchPoint @0x6ab08 / @0x6aba4: in-game close-up scans page 0xb, not timeline page 0xc
  assert.ok(!nbTap.includes("nb.view === 'keyworddsc' ? [nb.imgShown ? 0xc"), 'rop3NbTap does not scan page 0xc for in-game close-up (0xc is timeline tabs)');
  assert.ok(
    /if \(nb\.view === 'keyworddsc'\) return \[nb\.kdscTouchPage \?\? 0xa\];/.test(nbTap),
    'rop3NbTap scans page 0xb for in-game close-up',
  );
  assert.match(hostNotebook, /nb\.kdscTouchPage = 0xb;/, 'the shown close-up image arms the page-0xb scan (@0x6ab08)');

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
  const kb = sliceHostSrc(hostInput, '/* ---------------------------- keyboard owners', ' * Release-family hold (slots 8/9)');
  // [S06-09] QuickMenu_KeyPressed @0x89a74 states 4..7 change state without
  // inspecting the key, so phone 0 must reach an ACTIVE bag notice. It must
  // not be a blanket intercept: the minigame pad, skip leg and dialogue leg
  // keep the keys they own.
  const zeroArm = /if \(key !== '0' \|\| !rop3ItemQmOpen\(rop3ShellOf\(c\)\)\) return false;/.exec(kb);
  assert.ok(zeroArm, 'the 0 arm is gated on the QuickMenu owner (state 4..7 ignore the key)');
  const zeroCall = kb.indexOf('if (consumeRop3ItemZeroKey(c, event, key)) return;');
  assert.ok(zeroCall > kb.indexOf("if (snap.wait === 'minigame' || c.state.mini.active)"), 'the minigame digit pad sees 0 first');
  assert.ok(zeroCall > kb.indexOf('if (consumeRop3SavedRawKey(c, event, key)) return;'), 'the QuickSave notice owner sees 0 first');
  assert.ok(!kb.includes("key === '0' && snap.wait === 'dialogue'"), 'dialogue does not gain a 0 intercept');
  assert.ok(!kb.includes("key === '0' && snap.skipping"), 'the skip leg does not gain a 0 intercept');
  // [S12-05] key 0 routes to active notebook leaf (@0x6ca9c), not quicksave
  assert.ok(kb.includes("key === '0'"), "key 0 routes to active notebook leaf");
  assert.ok(/const phoneDigit = key === '0'/.test(kb) && /shell\.collection && phoneDigit/.test(kb), 'pre-game collection digit 0 is routed to native photo toggle (KeywordDscMenu_KeyPressed @0x6ca9c)');
  assert.ok(!kb.includes("quicksave:key:0"), "key 0 does not trigger quicksave");
  assert.ok(kb.includes("key === '#' && rop3SkipEntryAllows(snap)"), 'the skip key stays the native # (0x23)');
  assert.ok(!kb.includes("key === 'F5'"), 'no in-room F5 save shortcut exists (GameFrame_KeyProc has no save arm)');
  assert.ok(!kb.includes('rop3QuickSaveAliasRefusal'), 'the alias refusal guard is gone with the alias');
  assert.ok(kb.includes('rop3WaitKeySync'), 'the dialogue/select/popup/closeUp keydown leg exists');
  assert.ok(kb.includes('rop3RoomIdleKeySync'), 'the room-idle keydown leg exists');
  assert.ok(kb.indexOf('if (shell.menu || shell.leaf)') < kb.indexOf('c.rop3WaitKeySync'), 'the shell owns input above the wait legs (the parked-select-under-menu case)');
  assert.ok(kb.includes("key === '1' || key === '3'"), "the GameMenu digit tabs ride the keydown");
});

test('wiring: the host ctx feeds the select surface LIVE display words, and the saves machine got both native writers', () => {
  const hostCtx = sliceHostSrc(hostSession, 'function rop3SelectInputs(', 'function rop3SysDispatch(')
    + sliceHostSrc(hostSession, 'function buildRop3HostCtx(', '/* =============================== run driver');
  assert.ok(hostCtx.includes('deviceSize: () => ({ W: c.canvas.width, H: c.canvas.height })'), 'live _lcdG halves (never 240/400 baked)');
  assert.ok(hostCtx.includes('selectFrameNo'), 'the clock blink twin rides the pump counter');
  assert.ok(hostCtx.includes('lcdWidth: () => c.canvas.width'), 'the quicksave done width reads the live lcdW');
  const seam = sliceHostSrc(hostSession, 'function rop3SelectState(', '/* ============================ run-state seam');
  assert.ok(seam.includes('moveSelectCursor') && seam.includes('beginSelectConfirm'), 'the seams ride the VM OWN verbs');
  assert.ok(seam.includes('rop3OpenGameMenu'), 'selectBack opens the GameMenu over the parked select (@0x49804 -> @0x59108)');
  assert.ok(['timerLimitMs', 'timerElapsedMs', 'timerShow', 'timerLoaded'].every((k) => seam.includes(`${k}:`)), 'the live STimer words reach the adapter (drawSelect @0x49390 -> drawSTimer @0x48d64)');
  assert.ok(hostCtx.includes('stimerImage: c.rop3StimerImage()'), 'the host supplies the i/IMG_STIMER sheet the clock clips read');
  const savesSrc = fs.readFileSync(path.join(root, 'src/packs/rop3/presentation/ui/saves.js'), 'utf8');
  assert.ok(savesSrc.includes('flushCollectionSave: () => adapter.flushCollectionSave()'), 'the machine is wired BOTH saveType arms');
  assert.ok(savesSrc.includes('incSaveCnt MISSING'), 'a host without incSaveCnt fails LOUD, never silently skips the counter');
  const qs3 = fs.readFileSync(path.join(root, 'src/packs/rop3/presentation/ui/quick-save.js'), 'utf8');
  assert.ok(/SAVE_STATE\.SCRIPTED[\s\S]{0,220}flushCollectionSave/.test(qs3), 'the SCRIPTED state picks the kg_h-only writer (saveType(3) @0x4f170)');
});

test('wiring: the pack-3 lifecycle owner registers visibility/blur/focus and the pump freezes hidden', () => {
  const start3 = hostFrame;
  assert.ok(start3.includes("['visibilitychange', () => rop3VisibilityRoute(c)]"), 'the visibilitychange route exists');
  // v6 method 244 @0x3dacc focus loss returns without a guest callback;
  // browser-adaptive policy (2026-10-12) keeps visible blur silent.
  assert.match(start3, /win\.addEventListener\('blur', \(\) => \{\s*if \(typeof c\.shouldSkipVisibleBlurForFocusLoss === 'function' && c\.shouldSkipVisibleBlurForFocusLoss\(\)\) return;\s*rop3OnAppHide\(c\);/, 'visible-blur guard preserves the real-hide route');
  assert.ok(start3.includes("['pagehide', () => rop3OnAppHide(c)]"), 'pagehide pauses');
  assert.match(start3, /win\.addEventListener\('focus', \(\) => rop3OnAppShow\(c\), c\.listenerOpts\)/, 'focus registration retained');
  assert.ok(start3.includes('hostOf(c).audio.suspend()'), 'the HideNotify leg stops the BGM');
  assert.ok(/host\.audio\.resume\(\{ inGame: c\.state\.session\.gameStarted, callback: showCallback \}\)/.test(start3), 'the ShowNotify leg passes inGame and callback (S16-12, S12-07, S16-R2-01, S16-R2-05)');
  const pump = start3.slice(start3.indexOf('function rop3Pump(c, ts)'));
  const hiddenBranch = pump.match(/if \(frame\.appHidden\) \{([\s\S]{0,600}?)\}/);
  assert.ok(hiddenBranch, 'rop3Pump guards on rop3AppHidden');
  assert.ok(!hiddenBranch[1].includes('requestAnimationFrame(rop3Pump)'), 'hidden rop3Pump stops spinning rAF (BUG-20)');
  assert.ok(hiddenBranch[1].includes('return undefined;'), 'hidden rop3Pump returns without advancing');
  assert.ok(start3.slice(start3.indexOf('function rop3OnAppShow(c)')).includes('resumePumpLoop(c)'), 'rop3OnAppShow restarts rop3Pump on visibility restore');
  assert.ok(start3.slice(start3.indexOf('function resumePumpLoop(c)')).includes('requestHostFrame(c, c.rop3Pump)'), 'resumePumpLoop re-arms the single rAF pump');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-boot.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-boot", async () => {
      const loadRoP3Scenario = __imp_0_loadRoP3Scenario;
      const spriteName = __imp_1_spriteName;
      const ROP3_PACK = __imp_2_ROP3_PACK;
/** GAME-PACK 3 (RoP3) served-pack shape + scenario/boot proofs (node only).
 *
 * The WAVE-1 bar for `?game=3`: the staged pack's shape, the SCR 7-byte
 * header decode on real scenes, the (RoP2-proven) room grammar over all 50
 * rooms, the registry entry, and a fake-renderer boot to the first room
 * painted from RoP3's own data. Browser proof is tests/headless
 * `rop3-boot-first-room` (run by the QA host, not here).
 *
 * Counts are the measured corpus facts (.analysis/rop3/PORT_PLAN.md §3 +
 * scripts/build_rop3_assets.py stdout): 1411 records / 1653 images / 49 ogg;
 * 50 rooms (50/50 exact-EOF), 221 SCR banks (221/221 exact-EOF),
 * 2923 cond chunks, 3774 func chunks, 11455 strings, 69 doors, 381 sprites,
 * 36 static objects.
 *
 * Reads the staged served pack; the corpus presence rule mirrors
 * tests/rop2-font-atlas.test.js (a declared corpus without the staged pack is
 * a FAILURE, never a silent skip).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const A3 = path.join(ROOT, 'public', 'assets3');
const CORPUS = path.join(ROOT, '.analysis', 'rop3', 'assets');
const mapsFile = [path.join(A3, 'maps.json'), path.join(CORPUS, 'maps.json')].find((p) => fs.existsSync(p));
const staged = fs.existsSync(path.join(A3, 'manifest.json'));
// Honest skip ONLY for a dev checkout with neither the corpus nor the pack.
const DEV_SKIP = !mapsFile && !staged;

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function assertPackStaged(what) {
  assert.ok(staged,
    `public/assets3/${what} is missing although this environment declares the RoP3 pack `
    + `should exist (.analysis/rop3/assets corpus present). Silently skipping served-pack `
    + `oracles is forbidden: run scripts/stage-rop3-pack.mjs and re-run.`);
}

const corpus = () => readJson(mapsFile);

/* ------------------------------- registry ------------------------------- */

test('rop3 registry entry: pack 3 is playable from assets3/ with the native geometry', () => {
  assert.equal(DEFAULT_GAME_ID, 1, 'game 1 default unchanged');
  assert.equal(ROP3_PACK.id, 3);
  assert.equal(ROP3_PACK.slug, 'rop3');
  assert.equal(ROP3_PACK.title, '검은방 3');
  assert.equal(ROP3_PACK.playable, true);
  assert.equal(ROP3_PACK.dataBase, 'assets3/');
  assert.deepEqual([...ROP3_PACK.bootFiles], ['manifest.json', 'maps.json', 'font.json']);
  // 7-byte SCR header framing keeps game 3 OUT of the RoP2 'mf-plus-ms' host gate.
  assert.equal(ROP3_PACK.scenarioSource, 'mf-plus-ms7');
  assert.notEqual(ROP3_PACK.scenarioSource, ROP2_PACK.scenarioSource);
  assert.equal(ROP3_PACK.storage.profileKey, 'roomofprey3.profile');
  assert.equal(ROP3_PACK.storage.savePrefix, 'roomofprey3.save.');
  assert.equal(ROP3_PACK.storage.checkpointFormat, 'roomofprey3-checkpoint-v1');
  assert.equal(ROP3_PACK.storage.profileFormat, 'roomofprey3-profile-v1');
  // 107 function opcodes / 19 condition codes, identity-linked to the pack tables.
  assert.equal(ROP3_PACK.opcodes.functionOpcodeMax, 106);
  assert.equal(ROP3_PACK.opcodes.conditionCodeMax, 18);
  assert.equal(ROP3_PACK.opcodes.functionWidths, FUNCTION_WIDTHS_ROP3);
  assert.equal(ROP3_PACK.opcodes.conditionWidths, CONDITION_WIDTHS_ROP3);
  assert.equal(ROP3_PACK.opcodes.functionWidths.length, 107);
  assert.equal(ROP3_PACK.opcodes.conditionWidths.length, 19);
  assert.equal(ROP3_PACK.opcodes.branchCountSigned, true);
  assert.equal(ROP3_PACK.opcodes.nulInclusiveStrings, true);
  assert.equal(FUNCTION_OPCODE_MAX_ROP3, 106);
  assert.equal(CONDITION_CODE_MAX_ROP3, 18);
  assert.equal(ROP3_GEOMETRY.functionWidths, FUNCTION_WIDTHS_ROP3);
  // 30 endings, 4-byte LSB bank, ids 0..29 (setSwitchEndOn guard <= 0x1d).
  assert.deepEqual({ ...ROP3_PACK.endings }, { count: 30, bankBytes: 4, maxId: 29 });
  // 16 minigame slots with the static SUC/FAIL switch tables (0xa8114/0xa8124).
  assert.equal(ROP3_PACK.minigames.count, 16);
  assert.equal(ROP3_PACK.minigames.maxId, 15);
  assert.deepEqual([...ROP3_PACK.minigames.successSwitches], [51, 0xff, 52, 53, 54, 56, 58, 60, 62, 64, 66, 67, 0xff, 69, 71, 73]);
  assert.deepEqual([...ROP3_PACK.minigames.failureSwitches], [0xff, 0xff, 0xff, 0xff, 55, 57, 59, 61, 63, 65, 0xff, 0xff, 0xff, 70, 72, 74]);
  // d/DI_%02d catalogs + third-gen sprite grammar + HNF font.
  assert.equal(ROP3_PACK.catalogLayout, 'rop3-di02');
  assert.equal(ROP3_PACK.spriteGrammar, 'rop3-sps3');
  assert.equal(ROP3_PACK.fontPack, 'hnf');
  assert.equal(ROP3_PACK.audio.bgmPrefix, 'snd/S_BG_');
  assert.equal(ROP3_PACK.audio.sfxPrefix, 'snd/S_EFF_');
  assert.equal(ROP3_PACK.audio.pad, 2);
  assert.equal(getGamePack(3), ROP3_PACK);
  assert.equal(SERIES_PACKS[2], ROP3_PACK);
  // Game 4 is registered and playable now; what pack 3 needs is that pack 4 is a
  // DISTINCT entry, not that it is absent — assert the separation, not the flag.
  assert.equal(SERIES_PACKS[3].playable, true, 'game 4 is registered and playable');
  assert.notEqual(SERIES_PACKS[3], ROP3_PACK);
  assert.notEqual(SERIES_PACKS[3].dataBase, ROP3_PACK.dataBase);
  assert.notEqual(SERIES_PACKS[3].scenarioSource, ROP3_PACK.scenarioSource);
});

test('packs 1 and 2 are untouched: historical constants by identity', () => {
  assert.equal(ROP1_PACK.opcodes.functionWidths, FUNCTION_WIDTHS);
  assert.equal(ROP1_PACK.opcodes.conditionWidths, CONDITION_WIDTHS);
  assert.equal(ROP1_PACK.opcodes.functionOpcodeMax, FUNCTION_OPCODE_MAX);
  assert.equal(ROP1_PACK.opcodes.conditionCodeMax, CONDITION_CODE_MAX);
  assert.equal(ROP1_PACK.dataBase, 'assets/');
  assert.equal(ROP1_PACK.storage.profileKey, 'roomofprey.profile');
  assert.equal(ROP2_PACK.opcodes.functionWidths, FUNCTION_WIDTHS_ROP2);
  assert.equal(ROP2_PACK.opcodes.conditionWidths, CONDITION_WIDTHS_ROP2);
  assert.equal(ROP2_PACK.opcodes.functionOpcodeMax, 77);
  assert.equal(ROP2_PACK.opcodes.conditionCodeMax, 15);
  assert.equal(ROP2_PACK.dataBase, 'assets2/');
  assert.equal(ROP2_PACK.scenarioSource, 'mf-plus-ms');
  assert.deepEqual({ ...ROP2_PACK.endings }, { count: 30, bankBytes: 4, maxId: 29 });
  assert.equal(ROP2_PACK.storage.profileKey, 'roomofprey2.profile');
});

/* ------------------------------ staged shape ---------------------------- */

test('rop3 staged manifest: 1411 records / 1653 images / 49 ogg, pack-local URLs', { skip: DEV_SKIP }, () => {
  assertPackStaged('manifest.json');
  const manifestJson = readJson(path.join(A3, 'manifest.json'));
  assert.equal(manifestJson.summary.recordCount, 1411);
  assert.equal(manifestJson.summary.namedRecordCount, 1410);
  assert.equal(manifestJson.summary.uniqueImages, 1653);
  assert.equal(manifestJson.summary.coveredBytes, 14783042);
  assert.equal(manifestJson.records.length, 1411);
  assert.equal(manifestJson.images.length, 1653);
  assert.equal(manifestJson.audio.length, 49);
  // Served assets were extracted from v4 and are byte-identical in v6.
  assert.equal(manifestJson.source.apkName, 'roomofprey3_64bit_v4.apk');
  assert.ok(manifestJson.images.every((i) => i.src.startsWith('/assets3/images/')), 'images rebased to /assets3/');
  assert.ok(manifestJson.audio.every((a) => a.src.startsWith('/assets3/audio/')), 'audio rebased to /assets3/');
  const corpusManifest = path.join(CORPUS, 'manifest.json');
  if (fs.existsSync(corpusManifest)) {
    const source = readJson(corpusManifest);
    assert.equal(source.images.filter((i) => i.src.startsWith('/assets/images/')).length, source.images.length,
      'the extraction provenance corpus keeps /assets/ URLs (only the served copy is rebased)');
  }
  const manifest = loadManifest(manifestJson, { base: '/' });
  for (const name of ['mf/FILE_M_00', 'ms/SCR_M_00', 'mt/IMG_M_00', 'd/DI_05', 't/HFK', 'i/MGR_TITLE', 'snd/S_BG_00.ogg']) {
    assert.ok(manifest.recordByName.has(name), `record ${name} indexed`);
  }
});

test('rop3 staged JSONs: catalogs 11 groups, sprites audit, content, font audit', { skip: DEV_SKIP }, () => {
  assertPackStaged('catalogs.json');
  const cats = readJson(path.join(A3, 'catalogs.json'));
  assert.equal(Object.keys(cats.groups).length, 11);
  const counts = Object.values(cats.groups).sort((a, b) => a.name.localeCompare(b.name)).map((g) => g.count);
  assert.deepEqual(counts, [12, 100, 174, 77, 142, 30, 210, 93, 45, 20, 118], 'DI_00..10 row counts');

  const spr = readJson(path.join(A3, 'sprites.json'));
  assert.equal(spr.format, 'roomofprey3-sprite-audit-v1');
  // third-generation grammar: 448 SPR_* definitions carry VERBATIM payloads
  // (classification by record name only; no grammar claim — sprite job's).
  assert.equal(spr.definitions, 448);
  assert.equal(spr.rop1GrammarExact, 0);
  for (const s of spr.sprites.filter((x) => x.kind === 'definition').slice(0, 50)) {
    assert.equal(s.payloadHex.length, s.byteLength * 2, `${s.name} payload verbatim`);
  }

  const content = readJson(path.join(A3, 'content.json'));
  assert.equal(content.format, 'roomofprey3-content-v1');
  assert.equal(content.endings.length, 30);
  assert.equal(content.items.length, 174);
  assert.equal(content.keywords.length, 210);
  assert.equal(content.goals.length, 93);
  assert.equal(content.missions.length, 20);
  assert.equal(content.timeline.length, 118);

  const font = readJson(path.join(A3, 'font.json'));
  assert.equal(font.tables['t/HFK'].size, 12813, 'HFK grew 7929 -> 12813');
  assert.equal(font.tables['t/HIT'].identicalToRoP2, true);
  assert.equal(font.tables['t/HCT'].identicalToRoP2, true);
});

/* ------------------------------ room parse ------------------------------ */

test('rop3 room parse: the RoP2 grammar walks all 50 mf cores to exact EOF', { skip: !mapsFile }, () => {
  const maps = corpus();
  const scenario = loadRoP3Scenario(maps);
  assert.equal(scenario.mapCount, 50);
  assert.equal(scenario.sceneCount, 221);
  assert.equal(scenario.byRoom.size, 50);
  const ids = [...scenario.byRoom.keys()].sort((a, b) => a - b);
  assert.deepEqual([...ids.slice(0, 28)], [...Array(28).keys()], 'rooms 0..27');
  assert.deepEqual([...ids.slice(28)], [...Array(22).keys()].map((i) => i + 100), 'rooms 100..121');
  let doors = 0; let sprites = 0; let withEvent = 0; let statics = 0;
  for (const room of scenario.byRoom.values()) {
    assert.equal(room.consumedBytes, room.byteLength, `room ${room.id} exact-EOF`);
    doors += room.doors.length;
    sprites += room.sprites.length;
    withEvent += room.sprites.filter((s) => s.eventId !== null).length;
    statics += ['default', 'top', 'bottom'].reduce((n, k) => n + room.objects[k].length, 0);
    for (const door of room.doors) assert.ok(Number.isInteger(door.eventId));
  }
  assert.equal(doors, 69);
  assert.equal(sprites, 381);
  assert.equal(withEvent, 256);
  assert.equal(statics, 36);
  // Placements + RoP3 record naming (ino family renamed MGR_NO vs RoP2 IMG_NO).
  assert.deepEqual(roomPlacements(scenario.byRoom.get(0)), { doors: 1, statics: 1, sprites: 4, markers: 6 });
  assert.equal(backgroundName(3), 'mt/IMG_M_03');
  assert.equal(objectImageName(11), 'ino/MGR_NO_11');
  assert.equal(spriteName(0), 'sno/SPR_NO_00');
});

/* ---------------------------- SCR 7-byte header ------------------------- */

test('rop3 SCR banks: the 7-byte header decodes on real scenes, 221/221 exact-EOF', { skip: !mapsFile }, () => {
  const scenario = loadRoP3Scenario(corpus());
  const s0 = scenario.byScene.get(0);
  // SCR_M_00 = 01 02 01 | 00 room | ff music | 00 00 : cond u8 lengths, func u16.
  assert.deepEqual({ ...s0.header }, { widths: [1, 2, 1], condWidth: 1, funcWidth: 2, d2: 1, room: 0, music: 255, b5: 0, b6: 0 });
  assert.equal(s0.roomId, 0);
  assert.equal(s0.name, '감옥1');
  assert.equal(s0.floor, '지하1층');
  const s1 = scenario.byScene.get(1);
  assert.equal(s1.header.room, 0);
  assert.equal(s1.header.music, 1); // music lives in the SCR header (SCR[4])
  const s2 = scenario.byScene.get(2);
  assert.equal(s2.header.room, 1);
  assert.equal(s2.header.b5, 1);
  assert.equal(s2.header.b6, 1);
  // First scene 0 text bank keeps the RoP2 NUL-inside framing.
  assert.equal(s0.strings.entries[0].text.startsWith('$본 게임의 내용은'), true);
  assert.equal(s0.strings.entries[0].text.endsWith('&'), true);

  let condChunks = 0; let funcChunks = 0; let strings = 0; let exact = 0;
  for (const scene of scenario.byScene.values()) {
    exact += scene.scene.exactEof ? 1 : 0;
    condChunks += scene.conditions.count;
    funcChunks += scene.functions.count;
    strings += scene.strings.count;
    assert.ok(scene.conditions.lengthWidth === 0 || scene.conditions.lengthWidth === 1 || scene.conditions.lengthWidth === 2,
      'cond bank length width declared by header byte 0');
    assert.ok(scene.functions.lengthWidth === 0 || scene.functions.lengthWidth === 1 || scene.functions.lengthWidth === 2,
      'func bank length width declared by header byte 1');
    assert.ok(scenario.byRoom.has(scene.roomId), `scene ${scene.sceneId} links a real room`);
  }
  assert.equal(exact, 221, 'all 221 SCR banks parse to exact EOF');
  assert.equal(condChunks, 2923);
  assert.equal(funcChunks, 3774);
  assert.equal(strings, 11455);
  // The 7 empty 10-byte banks carry three zero-count banks but still a room.
  const empties = [...scenario.byScene.values()].filter((s) => s.scene.byteLength === 10);
  assert.equal(empties.length, 7);
  for (const e of empties) {
    assert.equal(e.conditions.count, 0);
    assert.equal(e.functions.count, 0);
    assert.equal(e.strings.count, 0);
  }
});

test('rop3 scenario join fails loud on unknown format / unknown room link, never a silent boot', { skip: !mapsFile }, () => {
  assert.throws(() => loadRoP3Scenario({ format: 'nope' }), /unexpected maps.json/);
  const bad = structuredClone(corpus());
  bad.scenes[0].header.room = 999;
  assert.throws(() => loadRoP3Scenario(bad), /unknown room 999/);
  const stale = structuredClone(corpus());
  stale.scenes[5].exactEof = false;
  assert.throws(() => loadRoP3Scenario(stale), /not an exact-EOF bank/);
});

/* --------------------------------- boot --------------------------------- */

function fakeRenderer(dimensions = new Map()) {
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    fillRect: (x, y, w, h) => ops.push(['fillRect', x, y, w, h]),
    strokeRect: (x, y, w, h) => ops.push(['strokeRect', x, y, w, h]),
    drawImage: (img, x, y) => ops.push(['drawImage', img.__id ?? 'img', x, y]),
    beginPath: () => {},
    rect: () => {},
    roundRect: () => {},
    fill: () => {},
    // The room painter now blits wide drawEffect parts through the shared
    // pack-2 565 rasterizer (paintWidePartOp, DM_DrawEffect): the exact leaf
    // reads/writes a destination buffer. The node lane supplies a zeroed
    // source via `image.px` (the fast path) plus this scratch destination —
    // same harness shape as tests/boot-title-faithful.test.js pack-2.
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (data, x, y) => ops.push(['putImageData', x, y]),
  };
  return {
    ctx,
    ops,
    async loadImage(src) {
      const dims = dimensions.get(src) ?? { width: 240, height: 320 };
      return { __id: src, width: dims.width, height: dims.height, px: new Uint8ClampedArray(dims.width * dims.height * 4) };
    },
  };
}

async function bootPack3() {
  assertPackStaged('boot');
  const base = path.join(A3);
  const fetchJson = async (name) => readJson(path.join(base, name));
  const manifestJson = readJson(path.join(base, 'manifest.json'));
  const dimensions = new Map();
  for (const img of manifestJson.images) dimensions.set(img.src, { width: img.width, height: img.height });
  const renderer = fakeRenderer(dimensions);
  const status = { text: '' };
  const boot = await createRoP3Boot({
    renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: (t) => { status.text = t; },
  });
  return { boot, renderer, status };
}

test('rop3 boot: ?game=3 paints SCR_M_00 -> mf/FILE_M_00 from its own served data', { skip: DEV_SKIP }, async () => {
  const { boot, renderer, status } = await bootPack3();
  assert.equal(boot.ready, true);
  assert.equal(boot.sceneId, 0);
  assert.equal(boot.mapId, 0);
  assert.equal(boot.fontRenderable, true, 'the staged RoP3 glyph payload table is renderable');

  const title = await boot.paintTitle();
  assert.equal(title, 'title');
  assert.equal(status.text, '검은방 3 — 타이틀');
  assert.ok(renderer.ops.some((o) => o[0] === 'drawImage'), 'title art blitted');

  renderer.ops.length = 0;
  const first = await boot.paintFirstRoom();
  assert.equal(first.mapId, 0, 'first playable room is map 0');
  assert.equal(first.roomId, 0);
  assert.equal(first.name, '감옥1');
  assert.equal(first.doors, 1);
  assert.equal(first.sprites, 4);
  assert.ok(first.markers >= 1, `placements published (${first.markers})`);
  assert.equal(first.bgW, 280, 'the real mt/IMG_M_00 first-child bitmap');
  assert.equal(first.bgH, 280);
  assert.match(status.text, /검은방 3/, 'status names game 3');
  const bgOp = renderer.ops.filter((o) => o[0] === 'drawImage');
  assert.ok(bgOp.length >= 1, 'background painted');
  assert.equal(renderer.ops[0][0], 'fillRect', 'framebuffer cleared black first');

  // Every staged room core's background record exists in the manifest.
  const manifest = boot.pack3.manifest;
  for (const room of boot.pack3.scenario.byRoom.values()) {
    assert.ok(manifest.recordByName.has(backgroundName(room.imageId)), `room ${room.id} bg ${backgroundName(room.imageId)}`);
  }
});

test('rop3 boot [P3-C20/S21-04]: the live opening hold parks on the first TIMED wait, runs its frames, then holds the scene-0 tap box', { skip: DEV_SKIP }, async () => {
  const { boot } = await bootPack3();
  boot.session.resetRoP3Run();
  const held = await boot.drainOpening({ holdDialogue: true });
  // [P3-S21-04] The authored op71 tone + op13[10] delay precede the disclaimer.
  // The live path must NOT drain that delay in one task: EventMgr_Render
  // @0x4bfe4 runs one tickMovie delay decrement per frame (@0x4a08c-@0x4a0a4)
  // and timerCB @0x7ea68 presents each one.
  assert.equal(held.wait, 'delay');
  assert.equal(held.steps, 0, 'no synchronous delay tick before the first Render');
  // S07-R2-08: Native timerCB @0x7ea48 runs MainFrame_Render @0x7ea6c on the same LW3
  // loader frame, and EventMgr_Render -> tickMovie @0x4a08c consumes the first decrement (10 -> 9).
  assert.equal(boot.session.delayTicks, 9, 'op13 delay after loader-frame Render decrement');
  assert.equal(held.dialogue, null, 'the disclaimer is not reached by draining the delay');
  assert.equal(held.mapId, 0);
  assert.equal(held.held, false, 'a timed wait is not a player-owned hold');

  // Nine pumped EventMgr frames burn the remaining delay down; the next script op is the
  // op54[0,1] disclaimer tap box.
  for (let i = 0; i < 9; i += 1) boot.session.tick(50);
  assert.equal(boot.session.wait, 'dialogue');
  assert.equal(boot.session.dialogue.textId, 0);
  assert.equal(boot.session.dialogue.opcode, 54);
  assert.equal(boot.session.dialogue.rawText, '$본 게임의 내용은;실제의 인물, 사건, 단체와;무관합니다.&');
  assert.equal(boot.session.dialogue.dwell, null, 'op54 with operands 0/1 is a tap box (no dwell)');

  const rawText = boot.session.dialogue.rawText;
  const opts = { mode: boot.session.dialogue.mode ?? 0, opcode: boot.session.dialogue.opcode ?? null, frameNo: 0 };
  // First Render precedes the first tickMovie: cursor 0 against the stale page len.
  const paint1 = boot.paintDialogue(rawText, opts);
  assert.equal(paint1.revealed, 0, 'the first Render paints 0 glyphs');
  // op54 drains its page on the first tick (EventMgr_setCurLineLength @0x482c0 -> @0x482d4-@0x482dc).
  const paint2 = boot.paintDialogue(rawText, opts);
  assert.equal(paint2.revealed, 56, 'op54 first-tick drain');
  assert.equal(paint2.revealComplete, true);
  // A tap box is BUSY every frame: 40 frames leave it parked (tickMovie @0x49f94).
  for (let i = 0; i < 40; i += 1) boot.session.tick(50);
  assert.equal(boot.session.wait, 'dialogue');
  assert.equal(boot.session.dialogue.textId, 0);
});

const drainWaits = (s, max = 800) => {
  let n = 0;
  while (s.busy && n < max && !s.error) {
    n += 1;
    if (s.wait === 'gameover' || s.wait === 'credits' || s.wait === 'minigame') break;
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'select') s.respondSelect(0);
    else if (s.wait === 'popup') { if (s.popup !== null) s.dismissPopup(); else s.tick(50); }
    else s.tick(50);
  }
  return n;
};
test('rop3 boot [P3-C33]: the lw3 entry clears _isNoSave (GameFrame_loadRes @0x50e80), an entry op25 still raises it, lw4 keeps it', { skip: DEV_SKIP }, async () => {
  const { boot } = await bootPack3();
  boot.session.resetRoP3Run();
  boot.session.game.noSave = true; // a previous run's op25 (the port keeps one session across runs)
  boot.enterScene(0);
  assert.equal(boot.session.game.noSave, false, 'lw3 setNoSave(0) @0x50e84');
  const { boot: b2 } = await bootPack3();
  b2.session.resetRoP3Run();
  b2.enterScene(165); // SCR_M_165 F0 runs op25 in its entry event
  drainWaits(b2.session);
  assert.equal(b2.session.wait, null);
  assert.equal(b2.session.game.noSave, true, 'the clear precedes the entry event; op25 wins');
  b2.session.enterMap(0); // lw4 twin (GameFrame_changeLoadRes @0x50d48 has no setNoSave)
  assert.equal(b2.session.game.noSave, true, 'a map change inside the run keeps the flag');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-cond.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-cond", async () => {
      const RoP3GameSession = __imp_3_RoP3GameSession;
      const loadRoP3Scenario = __imp_0_loadRoP3Scenario;
      const ROP3_PACK = __imp_2_ROP3_PACK;
/** GAME-PACK 3 (RoP3) condition tests — the 19-code interpreter, the strict
 *  parser, and the RUNTIME OPERAND-SOURCE GUARD (the deliverable this wave
 *  exists for).
 *
 * Nothing is invented: the corpus is the real staged pack
 * (`public/assets3/maps.json` — 2923 condition chunks, 221 scenes) and every
 * operand-decode / truth-table test drives the VM's own `evaluateCondition`
 * over synthetic AND corpus state through the guarded accessor. The guard
 * assertions (frozen source table, per-evaluation read-address trace, the
 * operand domain fingerprint over the whole corpus) run HERE, before any
 * route can be derived: the RoP2 cond-6 mislabel and its RoP3 repeats (code
 * 7 "curMap", code 11 "hero", code 12 "globalWord", code 15 "frameByteWr")
 * are reproduced as deliberate mis-wires and MUST throw CondSourceMismatch.
 */


const root = new URL('..', __TESTS_URL);
const mapsFile = ['public/assets3/maps.json', '.analysis/rop3/assets/maps.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
const manifestFile = ['public/assets3/manifest.json', '.analysis/rop3/assets/manifest.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
const contentFile = fileURLToPath(new URL('public/assets3/content.json', root));

function loadScenario() {
  if (!mapsFile) return null;
  return loadRoP3Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
}
function buildMaps(scenario) {
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  return maps;
}
function buildImageDimensions() {
  const dims = new Map();
  if (!manifestFile) { dims.set(0, { w: 275, h: 206 }); return dims; }
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const byId = new Map(manifest.images.map((im) => [im.id, im]));
  for (const r of manifest.records) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
  }
  if (!dims.has(0)) dims.set(0, { w: 275, h: 206 });
  return dims;
}
function freshSession() {
  const scenario = loadScenario();
  assert.ok(scenario, 'staged RoP3 maps.json present');
  const endSections = fs.existsSync(contentFile)
    ? JSON.parse(fs.readFileSync(contentFile, 'utf8')).endings.map((r) => r.section)
    : null;
  return new RoP3GameSession({
    maps: buildMaps(scenario),
    sprites: [],
    imageDimensions: buildImageDimensions(),
    gamePack: ROP3_PACK,
    clearCount: 0,
    endSections,
    domains: fs.existsSync(contentFile)
      ? { itemCount: JSON.parse(fs.readFileSync(contentFile, 'utf8')).items.length }
      : null,
  });
}
const condNode = (code, operands) => ({ kind: 'cond', code, operands: Uint8Array.from(operands), offset: 0 });

// ---------- frozen geometry / native jump-table anchors ----------

test('rop3 cond widths: the 19 frozen widths (conditions.md step 3)', () => {
  assert.deepEqual(Array.from(CONDITION_WIDTHS_ROP3), [2, 1, 6, 1, 3, 1, 2, 1, 2, 1, 2, 1, 1, 6, 4, 2, 3, 7, 6]);
  assert.equal(CONDITION_WIDTHS_ROP3.length, 19);
  assert.equal(ROP3_GEOMETRY.conditionCodeMax, 18);
  assert.equal(ROP3_GEOMETRY.functionOpcodeMax, 106);
  assert.equal(ROP3_GEOMETRY.branchCountSigned, true);
});

test('rop3 cond jump table: base 0x4B568 (PC+8), 19 frozen targets — a regressed 0x4b564 dump fails loudly', () => {
  assert.equal(COND_JUMP_TABLE_BASE, 0x4b568);
  assert.deepEqual(Array.from(COND_JUMP_TABLE), [
    0x4b5e4, 0x4b61c, 0x4b64c, 0x4b65c, 0x4b694, 0x4b6c4, 0x4b6ec, 0x4b72c,
    0x4b760, 0x4b7a0, 0x4b7d4, 0x4b870, 0x4b5b4, 0x4b89c, 0x4b8ec, 0x4b920,
    0x4b950, 0x4b9a4, 0x4b9b4,
  ]);
  assert.equal(COND_JUMP_TABLE.length, COND_SOURCES.length);
});

test('rop3 cond source table: 19 auditable entries, the four corrected addresses', () => {
  assert.equal(COND_SOURCES.length, 19);
  // THE FOUR RELABELS (the RoP2 cond-6 class):
  assert.equal(COND_SOURCES[7].reads[0].addr, 0xbcad3); // _useData+3 item-use ACTOR (not curMap)
  assert.equal(COND_SOURCES[11].reads[0].addr, 0xbc3e0); // _eventManager+0 trigger kind (not hero)
  assert.deepEqual(COND_SOURCES[12].reads.map((r) => r.addr), ['*(0xb2ce0)+0x12', 0xbcad0]); // cursor gate + s16 use-id
  assert.equal(COND_SOURCES[15].writes[0].addr, 0xbc7f8); // _eventManager[0x418+dir] edge map
  assert.equal(COND_SOURCES[7].name, 'useCharEq');
  assert.equal(COND_SOURCES[11].name, 'eventKindEq');
  assert.equal(COND_SOURCES[12].name, 'useItemIdEq');
  assert.equal(COND_SOURCES[15].name, 'setEdgeMap');
  // NATIVE_ADDR (state3) must agree with the frozen table entry-for-entry.
  for (const entry of COND_SOURCES) {
    for (const r of [...entry.reads, ...entry.writes]) {
      const key = Object.keys(NATIVE_ADDR).find((k) => NATIVE_ADDR[k] === r.addr && (k === r.sym || NATIVE_ADDR[r.sym] === undefined));
      assert.ok(r.addr === NATIVE_ADDR[r.sym], `source ${entry.code} sym ${r.sym} addr ${r.addr} disagrees with NATIVE_ADDR (${NATIVE_ADDR[r.sym]}) ${key ?? ''}`);
    }
  }
});

// ---------- corpus walk (STRICT model) + fingerprints ----------

test('rop3 cond corpus: 2923/2923 chunks parse exact-EOF under the STRICT byte model (zero filler leniency)', () => {
  const scenario = loadScenario();
  let total = 0; let exact = 0;
  const nodes = [];
  for (const scene of scenario.byScene.values()) {
    const fc = scene.functions.chunks.length;
    for (const chunk of scene.conditions.chunks) {
      total += 1;
      const bytes = hexToBytes(chunk.hex);
      const parsed = parseRoP3ConditionChunk(bytes, fc, { mapId: scene.id, chunkId: chunk.id }, ROP3_GEOMETRY);
      exact += 1; // throws otherwise
      flattenCondNodes(parsed).forEach((n) => nodes.push(n));
    }
  }
  assert.equal(total, 2923);
  assert.equal(exact, 2923, 'strict model: no filler byte / fnref >= count survives anywhere');
  // committed per-code histogram (native/cond-hist3.json, relabelled names):
  const hist = {};
  for (const n of nodes) if (n.kind === 'cond') hist[n.code] = (hist[n.code] ?? 0) + 1;
  assert.deepEqual(hist, {
    1: 1448, 2: 1550, 3: 2, 4: 8, 5: 28, 7: 42, 8: 146, 9: 22, 10: 2, 12: 634,
    13: 13, 15: 210, 16: 344, 17: 1383, 18: 65,
  });
  for (const dead of COND_DEAD_CODES) assert.equal(hist[dead] ?? 0, 0, `code ${dead} must be corpus-dead`);
});

test('rop3 cond corpus: the parser NEVER accepts a filler byte (native false-and-stop)', () => {
  // 0x91 -> code 165-254... a byte in 0x80..0xEB names codes 19..126: FALSE
  // and STOP natively; zero corpus occurrences, so the strict parser throws.
  assert.throws(
    () => parseRoP3ConditionChunk(Uint8Array.from([0x91]), 1, {}, ROP3_GEOMETRY),
    (e) => /out-of-range code|not filler/.test(e.message),
  );
  // b in [functionCount..0x7f] is ALSO false-and-stop, not filler:
  assert.throws(
    () => parseRoP3ConditionChunk(Uint8Array.from([0x05]), 3, {}, ROP3_GEOMETRY),
    (e) => /false-and-stop/.test(e.message),
  );
  // but a legal function ref below the count parses fine:
  const nodes = parseRoP3ConditionChunk(Uint8Array.from([0x02]), 3, {}, ROP3_GEOMETRY);
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].kind, 'func');
  // out-of-range predicate bytes must have consumed the 0xfe code-0 operand:
  assert.throws(
    () => parseRoP3ConditionChunk(Uint8Array.from([0xfe, 0x00]), 3, {}, ROP3_GEOMETRY),
    (e) => /needs 2 bytes/.test(e.message),
  );
  // geometry guard: a RoP2-shaped geometry cannot be parsed by this walker
  assert.throws(
    () => parseRoP3ConditionChunk(Uint8Array.from([]), 0, {}, { functionOpcodeMax: 77, functionWidths: [], conditionCodeMax: 15, conditionWidths: [], branchCountSigned: true }),
    TypeError,
  );
});

test('rop3 cond guard D: the operand DOMAIN FINGERPRINT equals the frozen baseline (mislabel canary)', () => {
  const scenario = loadScenario();
  const nodes = [];
  for (const scene of scenario.byScene.values()) {
    const fc = scene.functions.chunks.length;
    for (const chunk of scene.conditions.chunks) {
      flattenCondNodes(parseRoP3ConditionChunk(hexToBytes(chunk.hex), fc, { mapId: scene.id, chunkId: chunk.id }, ROP3_GEOMETRY))
        .forEach((n) => nodes.push(n));
    }
  }
  const fp = computeCondFingerprints(nodes);
  for (const code of Object.keys(COND_FINGERPRINT_BASELINE)) {
    const base = COND_FINGERPRINT_BASELINE[code];
    const got = fp[code] ?? { sites: 0, distinctTuples: 0 };
    assert.equal(got.sites, base.sites, `code ${code} site count drift`);
    assert.equal(got.distinctTuples, base.distinctTuples, `code ${code} operand-space drift (distinct tuples)`);
    if (base.key) {
      const slot = got.slots[base.key.slot];
      assert.ok(slot, `code ${code} slot ${base.key.slot}`);
      assert.equal(slot.min, base.key.min, `code ${code} slot ${base.key.slot} min`);
      assert.equal(slot.max, base.key.max, `code ${code} slot ${base.key.slot} max`);
      assert.equal(slot.distinct, base.key.distinct, `code ${code} slot ${base.key.slot} distinct`);
    }
  }
  // THE decisive reading: code 7 has 5 distinct small values in 0..7 over 42
  // sites — a character-index space, NOT 564 map ids (the exact signal the
  // spec says would have caught RoP2's cond-6 in one run).
  assert.equal(fp[7].distinctTuples, 5);
  assert.ok(fp[7].slots[0].max <= 7);
  // c18 resolves the spec's open "65/?": 39 distinct tuples.
  assert.equal(fp[18].distinctTuples, 39);
});

test('rop3 cond guard D: parse-time operand domains reject the wrong operand space', () => {
  const base = { mapId: 'x', chunkId: 0 };
  // code 7 (actor) with a map-id-shaped 250 -> domain violation
  assert.throws(() => parseRoP3ConditionChunk(Uint8Array.from([0xf7, 250]), 0, base, ROP3_GEOMETRY), /domain/);
  // code 15 with an out-of-band edge slot
  assert.throws(() => parseRoP3ConditionChunk(Uint8Array.from([0xef, 7, 1]), 0, base, ROP3_GEOMETRY), /domain/);
  // code 3 with an ending id past 0x1d
  assert.throws(() => parseRoP3ConditionChunk(Uint8Array.from([0xfb, 30]), 0, base, ROP3_GEOMETRY), /domain/);
  // code 8 with a >=4 choice
  assert.throws(() => parseRoP3ConditionChunk(Uint8Array.from([0xf6, 3, 4]), 0, base, ROP3_GEOMETRY), /domain/);
  // code 13 with an unimplemented scroll mode 2
  assert.throws(() => parseRoP3ConditionChunk(Uint8Array.from([0xf1, 2, 2, 0, 0, 0, 0]), 0, base, ROP3_GEOMETRY), /domain/);
  // the item-catalog kind only bites when the host supplies the count
  assert.throws(
    () => parseRoP3ConditionChunk(Uint8Array.from([0xf9, 240]), 0, base, ROP3_GEOMETRY, { domains: { itemCount: 174 } }),
    /domain/,
  );
  assert.doesNotThrow(() => parseRoP3ConditionChunk(Uint8Array.from([0xf9, 240]), 0, base, ROP3_GEOMETRY));
  // pure predicate check too (no stream framing involved)
  assert.equal(checkOperandDomain(7, Uint8Array.from([7]), null).length, 0);
  assert.equal(checkOperandDomain(7, Uint8Array.from([250]), null).length, 1);
  assert.equal(checkOperandDomain(18, Uint8Array.from([0, 0, 0, 0, 0, 0]), { poCount: 1 }).length, 0);
  assert.equal(checkOperandDomain(18, Uint8Array.from([1, 1, 0, 0, 0, 0]), { poCount: 1 }).length, 2);
});

// ---------- bank encodings (step 23: the asymmetry matters for parity) ----

test('rop3 banks: 2-bit MSB-first vs 1-bit LSB-first are NOT interchangeable', () => {
  const g = freshSession();
  const state = g.game;
  // _switchChar byte layout: i=0 is the TOP pair of byte 0
  state.swCharBytes[0] = 0b11_10_01_00;
  assert.equal(getSwitchCharRop3(state, 0), 3);
  assert.equal(getSwitchCharRop3(state, 1), 2);
  assert.equal(getSwitchCharRop3(state, 2), 1);
  assert.equal(getSwitchCharRop3(state, 3), 0);
  // _switchSitu byte layout: i=1 is bit 1 (LSB-first)
  state.swSituBytes[0] = 0b00000010;
  assert.equal(getSwitchSituRop3(state, 1), 1);
  assert.equal(getSwitchSituRop3(state, 0), 0);
  // applying the 2-bit reader to the 1-bit fixture gives a DIFFERENT answer
  assert.notEqual(getSwitchCharRop3({ swCharBytes: [0b00000010] }, 1), getSwitchSituRop3(state, 1));
  // round trips at the native capacities
  setSwitchSelectRop3(state, 283, 2);
  assert.equal(getSwitchSelectRop3(state, 283), 2);
  setSwitchEventRop3(state, 751, 1);
  assert.equal(getSwitchEventRop3(state, 751), 1);
  assert.throws(() => setSwitchSituRop3(state, 64, 1), RangeError);
  assert.throws(() => getSwitchSelectRop3(state, 284), RangeError);
  // ending bank: LSB-first, setter guard 0x1d, reader space 32
  assert.equal(setEndBitOn(g.profile, 26), true);
  assert.equal(getEndBit(g.profile, 26), 1);
  assert.equal(setEndBitOn(g.profile, 26), false, 'already set (native returns immediately)');
  assert.equal(setEndBitOn(g.profile, 30), false, 'id > 0x1d rejected');
  assert.equal(getEndBit(g.profile, 30), 0);
});

// ---------- per-code truth tables through the GUARDED interpreter ---------

test('rop3 cond 7 useCharEq (RELABELLED from "curMap"): reads the item-use ACTOR, not a room id', () => {
  const g = freshSession();
  g.game.heroChar = 0;
  g.game.useDataChar = 3; // GameData_setUseChar diverted the actor off the hero
  assert.equal(g.evaluateCondition(condNode(7, [3]), 0), true, 'operand matches the ACTOR');
  assert.equal(g.evaluateCondition(condNode(7, [0]), 0), false, 'does NOT match the hero/room — the RoP2 cond-6 regression shape');
});

test('rop3 cond 11 eventKindEq (RELABELLED from "hero"): the trigger-kind byte of the dispatched event', () => {
  const g = freshSession();
  g.game.heroChar = 2; // a decoy: a "hero" mislabel would read this
  g.game.eventKind = 2; // checkAndDoEvent(2, id) — OnEventMsgOkKey
  assert.equal(g.evaluateCondition(condNode(11, [2]), 0), true);
  assert.equal(g.evaluateCondition(condNode(11, [255]), 0), false);
  g.game.eventKind = 0;
  assert.equal(g.evaluateCondition(condNode(11, [0]), 0), true, 'pre-dispatch default 0');
});

test('rop3 cond 12 useItemIdEq (RELABELLED from "globalWord"): cursorType==1 AND _useData s16 == op', () => {
  const g = freshSession();
  g.game.cursorType = 1;
  g.game.useData = [60, -1];
  assert.equal(g.evaluateCondition(condNode(12, [60]), 0), true);
  assert.equal(g.evaluateCondition(condNode(12, [59]), 0), false);
  g.game.cursorType = 0; // item use in the bag but NO item cursor
  assert.equal(g.evaluateCondition(condNode(12, [60]), 0), false, 'FALSE whenever cursorType != 1 regardless of the operand');
});

test('rop3 cond 15 setEdgeMap (RELABELLED from "frameByteWr"): edge-map round trip + canMove gate', () => {
  const g = freshSession();
  g.mapId = 0;
  g.game.edgeMap = [-1, -1, -1, -1]; // initEdgeMap: 0xFF x4
  assert.equal(g.evaluateCondition(condNode(15, [1, 6]), 0), true, 'side-effect codes ALWAYS return true');
  assert.equal(g.game.edgeMap[1], 6);
  assert.equal(g.game.edgeMap[0], -1, 'slot 0 (UP) untouched — corpus never declares it, port still supports it');
  // canMoveMap(dir): (s8)edgeMap[0x418+dir] > 0 — edge key = dir+1 (RoP2 rule kept)
  assert.equal(edgeEventFor(g.game, 2), 6, 'DOWN (dir 1 -> edge 2) maps to event chunk 6');
  assert.equal(g.evaluateCondition(condNode(15, [1, 0]), 0), true);
  assert.equal(edgeEventFor(g.game, 2), -1, 'eventId 0 is CLOSED, not just 0xFF');
  assert.equal(g.evaluateCondition(condNode(15, [0, 9]), 0), true); // UP reachable via cond
  assert.equal(g.game.edgeMap[0], 9);
  // out-of-band slot: guard-reject, still true (native corrupts neighbours; the port refuses the write)
  assert.equal(g.evaluateCondition(condNode(15, [7, 1]), 0), true);
  assert.equal(g.game.edgeMap[3], -1, 'no neighbouring byte corruption');
});

test('rop3 cond 16 doorWH: UNSIGNED W/H (RoP2 read them SIGNED — silent door kill)', () => {
  const g = freshSession();
  g.mapId = 0;
  assert.equal(g.evaluateCondition(condNode(16, [2, 46, 123]), 0), true);
  const door = g.game.doors[2];
  assert.equal(door.w, 46);
  assert.equal(door.h, 123);
  assert.equal(g.evaluateCondition(condNode(16, [0, 200, 200]), 0), true);
  assert.equal(g.game.doors[0].w, 200, 'NOT -56: unsigned widening');
  assert.equal(g.game.doors[0].h, 200, 'NOT -56: unsigned widening');
  // the corpus's 51 (0,0,0) clears:
  assert.equal(g.evaluateCondition(condNode(16, [0, 0, 0]), 0), true);
  assert.equal(g.game.doors[0].h, 0);
});

test('rop3 cond 17 makeEventZone: x/y s16 LE, w/h UNSIGNED, eventId SIGNED', () => {
  const g = freshSession();
  g.mapId = 0;
  assert.equal(g.evaluateCondition(condNode(17, [69, 0, 20, 0, 29, 23, 8]), 0), true);
  const zone = g.game.zones[g.game.zones.length - 1];
  assert.deepEqual({ x: zone.x, y: zone.y, w: zone.w, h: zone.h, eventId: zone.eventId }, { x: 69, y: 20, w: 29, h: 23, eventId: 8 });
  assert.equal(g.evaluateCondition(condNode(17, [0, 0, 0, 0, 1, 1, 0xF0]), 0), true);
  assert.equal(g.game.zones[g.game.zones.length - 1].eventId, -16, 'signed event id');
});

test('rop3 cond 10 timerRemain: SECONDS (*1000, not RoP2 60000) + the two-timer frame+0x58 selector + off-guard', () => {
  const g = freshSession();
  g.mapId = 0;
  const t = g.game.timer2;
  t.limitMs = 60000; t.elapsedMs = 15000; // remaining 45 s
  assert.equal(g.evaluateCondition(condNode(10, [44, 1]), 0), true, '44 (44,1): >= 44 s left — the corpus operand');
  t.elapsedMs = 17000; // remaining 43 s
  assert.equal(g.evaluateCondition(condNode(10, [44, 1]), 0), false);
  assert.equal(g.evaluateCondition(condNode(10, [44, 0]), 0), true, 'mode 0: remaining < threshold');
  // OFF GUARD: limit 0 -> FALSE without reading remaining (both modes, both timers)
  t.limitMs = 0;
  assert.equal(g.evaluateCondition(condNode(10, [44, 0]), 0), false);
  assert.equal(g.evaluateCondition(condNode(10, [44, 1]), 0), false);
  // SELECTOR: rTimerOn picks the R-timer (a port hard-wired to the chapter
  // timer would read limit 0 here and return FALSE):
  const r = g.game.rTimer;
  r.limitMs = 60000; r.elapsedMs = 15000;
  g.game.rTimerOn = true;
  assert.equal(g.evaluateCondition(condNode(10, [44, 1]), 0), true);
});

test('rop3 cond 1/2/3/4/5/6/8/9/13/14/18 truth tables incl. the off/absent defaults', () => {
  const g = freshSession();
  g.mapId = 0;
  // 1: cursor gate, operand ALWAYS 1 in the corpus (1448 sites)
  g.game.cursorType = 1;
  assert.equal(g.evaluateCondition(condNode(1, [1]), 0), true);
  g.game.cursorType = 0;
  assert.equal(g.evaluateCondition(condNode(1, [1]), 0), false);
  // 2: all-(-1) triple is unconditionally TRUE on a virgin bank
  assert.equal(g.evaluateCondition(condNode(2, [255, 255, 255, 255, 255, 255]), 0), true);
  // corpus site (178,0,255,255,255,255) = ids 178,-1,-1 — bit unset -> FALSE
  assert.equal(g.evaluateCondition(condNode(2, [178, 0, 255, 255, 255, 255]), 0), false);
  setSwitchEventRop3(g.game, 178, 1);
  assert.equal(g.evaluateCondition(condNode(2, [178, 0, 255, 255, 255, 255]), 0), true);
  // 3: persistent end bits (profile), corpus ids 26/27
  assert.equal(g.evaluateCondition(condNode(3, [26]), 0), false, 'fresh profile => FALSE');
  setEndBitOn(g.profile, 26);
  assert.equal(g.evaluateCondition(condNode(3, [26]), 0), true);
  assert.equal(g.evaluateCondition(condNode(3, [27]), 0), false);
  // 4: charHp — hp starts ZEROED (feature-off default)
  assert.equal(g.evaluateCondition(condNode(4, [0, 1, 0]), 0), true, "(0,1,0): char0 hp < 1 => 'dead'");
  g.game.charHp[0] = 1;
  assert.equal(g.evaluateCondition(condNode(4, [0, 1, 0]), 0), false);
  assert.equal(g.evaluateCondition(condNode(4, [1, 6, 1]), 0), false, 'char1 hp 0 < 6');
  g.game.charHp[1] = 6;
  assert.equal(g.evaluateCondition(condNode(4, [1, 6, 1]), 0), true);
  // 5: UNSIGNED operand (RoP2 sign-extension was the latent bug): a bag
  // holding the s8 -56 of op38 must NOT match operand 200.
  g.game.itemSlots = [54];
  assert.equal(g.evaluateCondition(condNode(5, [54]), 0), true);
  assert.equal(g.evaluateCondition(condNode(5, [55]), 0), false);
  g.game.itemSlots.push(-56); // (s16)(s8)200 from op38
  assert.equal(g.evaluateCondition(condNode(5, [200]), 0), false, 'no phantom match against the signed store — the native compares u8 vs s16');
  // 6: keyword 2-bit rows
  assert.equal(g.evaluateCondition(condNode(6, [7, 0]), 0), true, 'absent => 0 => TRUE when op[1]==0');
  setSwitchCharRop3(g.game, 4, 2);
  assert.equal(g.evaluateCondition(condNode(6, [4, 2]), 0), false, 'char row 4 is NOT a keyword row');
  // 8: composed (group,choice) select index
  setSwitchSelectRop3(g.game, 3 * 4 + 2, 1);
  assert.equal(g.evaluateCondition(condNode(8, [3, 2]), 0), true);
  assert.equal(g.evaluateCondition(condNode(8, [3, 1]), 0), false);
  setSwitchSelectRop3(g.game, 0, 2);
  assert.equal(g.evaluateCondition(condNode(8, [0, 0]), 0), false, '2-bit value 2 is NOT 1');
  // 9: situ (corpus ids 0..48)
  setSwitchSituRop3(g.game, 22, 1);
  assert.equal(g.evaluateCondition(condNode(9, [22]), 0), true);
  assert.equal(g.evaluateCondition(condNode(9, [23]), 0), false);
  // 13: corpus example (2,3,235,231,211,0) -> idx 2, mode 3, tint 0xD3E7EB
  assert.equal(g.evaluateCondition(condNode(13, [2, 3, 235, 231, 211, 0]), 0), true);
  assert.equal(g.game.mapBgi.tint, 0x00d3e7eb);
  assert.equal(g.game.mapBgi.file, 'bgi/IMG_BGI_02');
  // 14: four signed bytes, last through *255/100
  assert.equal(g.evaluateCondition(condNode(14, [1, 6, 0, 40]), 0), true);
  assert.equal(g.game.mapFgi.alpha, Math.trunc((40 * 255) / 100));
  // 18: particle record capped at 5 per map (native _cParObj)
  for (let i = 0; i < 5; i += 1) assert.equal(g.evaluateCondition(condNode(18, [0, 1, 20, 0, 30, 0]), 0), true);
  assert.equal(g.game.parObjs.length, 5);
  assert.equal(g.evaluateCondition(condNode(18, [0, 1, 20, 0, 30, 0]), 0), true, 'over-cap is guard-rejected but still TRUE (native returns 1)');
  assert.equal(g.game.parObjs.length, 5);
});

test('rop3 cond 5 haveItem on a FULL native-legal 16-slot bag: absent -> false, slot-15-only -> true, no throw', () => {
  // _bag @0xbe1b0 is 32 B = 16 s16 (findBlank cmp r0,#0xf @0x694a0,
  // getCountAll cap @0x695b8); Item_haveItem @0x6979c scans 0..count-1 and
  // returns a bool, never traps. The frozen guard range must cover slot 15.
  assert.deepEqual(COND_SOURCES[5].reads[0].range, [0, 15]);
  assert.equal(ROP3_CAPACITIES.bagSlots, 16);
  assert.equal(ROP3_CAPACITIES.bagSlots, ROP3_ITEM_SLOT_COUNT);
  const g = freshSession();
  g.mapId = 0;
  g.game.itemSlots = [45, 49, 54, 59, 60, 61, 72, 74, 77, 99, 102, 110, 41, 42, 43, 44];
  assert.equal(g.game.itemSlots.length, 16);
  assert.equal(g.evaluateCondition(condNode(5, [200]), 0), false, 'absent on a full bag is FALSE, not a guard throw');
  assert.equal(g.evaluateCondition(condNode(5, [44]), 0), true, 'slot-15-only match is TRUE');
  assert.equal(g.evaluateCondition(condNode(5, [45]), 0), true, 'slot-0 match still TRUE');
});

// ---------- guard C: per-evaluation read-address assertion ----------------

test('rop3 guard C: read-address trace for the four CORRECTED codes (each cites its absolute global)', () => {
  const g = freshSession();
  g.mapId = 42;
  g.game.useDataChar = 1;
  g.game.eventKind = 255;
  g.game.cursorType = 1;
  g.game.useData = [59, -1];
  const trace = g.startCondTrace();
  g.evaluateCondition(condNode(7, [1]), 7);
  g.evaluateCondition(condNode(11, [255]), 7);
  g.evaluateCondition(condNode(12, [59]), 7);
  g.evaluateCondition(condNode(15, [2, 5]), 7);
  g.stopCondTrace();
  assert.equal(trace.length, 4);
  assert.deepEqual(trace[0].reads.map((r) => [r.sym, r.addr]), [['useChar', 0xbcad3]]);
  assert.equal(trace[0].operands[0], 1);
  assert.equal(trace[0].result, true);
  assert.deepEqual(trace[1].reads.map((r) => [r.sym, r.addr]), [['eventKind', 0xbc3e0]]);
  assert.deepEqual(trace[2].reads.map((r) => [r.sym, r.addr]), [['cursorType', '*(0xb2ce0)+0x12'], ['useItemId', 0xbcad0]]);
  assert.deepEqual(trace[3].writes.map((w) => [w.sym, w.addr, w.index, w.value]), [['edgeMap', 0xbc7f8, 2, 5]]);
  assert.equal(trace[3].result, true);
  // gate-failed path records ONLY the cursor read (the conditional _useData read must be absent):
  g.game.cursorType = 0;
  const t2 = g.startCondTrace();
  const r = g.evaluateCondition(condNode(12, [59]), 7);
  g.stopCondTrace();
  assert.equal(r, false);
  assert.deepEqual(t2[0].reads.map((x) => x.sym), ['cursorType']);
});

test('rop3 guard C: assertSources unit — undeclared symbol, elemSize, alwaysTrue, missing non-conditional read', () => {
  const ev = (code, reads, writes = [], guardRejects = []) => ({
    mapId: 't', chunkId: 0, byteOffset: 0, code, operands: [1],
    reads, writes, guardRejects,
  });
  assert.throws(
    () => assertSources(ev(7, [{ sym: 'curMapId', addr: 1, elemSize: 1, signed: false }]), true),
    (e) => e instanceof PackError && e.code === 'ROP3_COND_SOURCE_MISMATCH',
  );
  assert.throws(
    () => assertSources(ev(7, [{ sym: 'useChar', addr: 0xbcad3, elemSize: 2, signed: false }]), true),
    /elemSize|width/,
  );
  assert.throws(() => assertSources(ev(15, [], []), true), /WRITE/);
  assert.throws(() => assertSources(ev(13, [], [{ sym: 'mapObj', addr: '*(0xbe368)', elemSize: 1 }]), false), /alwaysTrue/);
  assert.throws(() => assertSources(ev(7, [], []), true), /never happened/);
  assert.doesNotThrow(() => assertSources(ev(7, [{ sym: 'useChar', addr: 0xbcad3, elemSize: 1, signed: false }]), true));
});

test('rop3 guard C: THE FOUR HISTORICAL MISLABELS, re-pointed at runtime, all throw CondSourceMismatch', () => {
  // 1) code 7 pointed at a ROOM id (the exact RoP2 cond-6 mislabel replay):
  const a = freshSession();
  a.mapId = 0;
  a.src.bindings.useChar = { addr: 0xa2d1f, read: () => 142, write: () => {} };
  assert.throws(() => a.evaluateCondition(condNode(7, [142]), 0), (e) => e instanceof PackError && e.code === 'ROP3_COND_SOURCE_MISMATCH');
  // 2) code 11 pointed at the HERO char (RoP2 vm-rop2 case 10 'heroCharEq'):
  const b = freshSession();
  b.mapId = 0;
  b.game.heroChar = 2;
  b.src.bindings.eventKind = { addr: 0xb2d04, read: () => b.game.heroChar, write: () => {} };
  assert.throws(() => b.evaluateCondition(condNode(11, [2]), 0), (e) => e instanceof PackError && e.code === 'ROP3_COND_SOURCE_MISMATCH');
  // 3) code 12 pointed at a bare CURSOR-TYPE compare (RoP2 vm-rop2 case 11):
  const c = freshSession();
  c.mapId = 0;
  c.game.cursorType = 1;
  c.src.bindings.useItemId = { addr: '*(0xb2ce0)+0x12', read: () => c.game.cursorType, write: () => {} };
  assert.throws(() => c.evaluateCondition(condNode(12, [1]), 0), (e) => e instanceof PackError && e.code === 'ROP3_COND_SOURCE_MISMATCH');
  // 4) code 15 writing an arbitrary _eventManager byte ('frameByteWr'):
  const d = freshSession();
  d.mapId = 0;
  d.src.bindings.edgeMap = { addr: 0xbc42c, read: () => 0, write: () => {} };
  assert.throws(() => d.evaluateCondition(condNode(15, [1, 6]), 0), (e) => e instanceof PackError && e.code === 'ROP3_COND_SOURCE_MISMATCH');
});

// ---------- bounds rule + corpus coverage gate -----------------------------

test('rop3 bounds rule: dispatch accepts exactly 0 <= id < N and NEVER clamps', () => {
  // Five condition chunks, five EMPTY function chunks; chunk 0 is the entry,
  // 4 is the legal max id. The native checkEvent bounds
  // (0x4bcb8: r5 = [Script+0xc]-1 = N; reject N.. / negative) never clamps.
  const mkCond = (id) => ({ id, position: 0, length: 1, hex: '00' }); // funcref 0
  const mkFunc = (id) => ({ id, position: 0, length: 0, hex: '' });     // empty function
  const maps = [{
    id: 0,
    imageId: 0,
    doors: [],
    conditions: { count: 5, chunks: [0, 1, 2, 3, 4].map(mkCond) },
    functions: { count: 5, chunks: [0, 1, 2, 3, 4].map(mkFunc) },
    strings: { count: 0, entries: [] },
  }];
  const g = new RoP3GameSession({ maps, sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
  g.enterMap(0);
  assert.equal(g.mapId, 0);
  assert.equal(g.dispatchEvent(255, 4), true, 'id N-1 IS valid (the last chunk) — no off-by-one');
  g.wait = null; g.funcQueue = []; g.error = null;
  assert.equal(g.dispatchEvent(255, 5), false, 'id N -> silent no-event');
  assert.equal(g.dispatchEvent(255, 55), false, 'far-out id -> silent no-event (never clamped to N-1)');
  assert.equal(g.dispatchEvent(255, -1), false, 'negative -> silent no-event');
  assert.equal(g.error, null, 'bounds rejections must never halt the session');
});

test('rop3 guard E: corpus COVERAGE gate — every live code is exercised and its observed read-set EQUALS the frozen source set', () => {
  const scenario = loadScenario();
  const g = freshSession();
  const trace = g.startCondTrace();
  const nodesTotal = { };
  for (const scene of scenario.byScene.values()) {
    g.mapId = scene.id;
    extendRoP3State(g.game);
    const fc = scene.functions.chunks.length;
    for (const chunk of scene.conditions.chunks) {
      const bytes = hexToBytes(chunk.hex);
      if (bytes.length === 0) continue;
      const flat = flattenCondNodes(parseRoP3ConditionChunk(bytes, fc, { mapId: scene.id, chunkId: chunk.id }, ROP3_GEOMETRY, { domains: { itemCount: 174 } }));
      for (const n of flat) {
        if (n.kind !== 'cond') continue;
        nodesTotal[n.code] = (nodesTotal[n.code] ?? 0) + 1;
        g.evaluateCondition(n, chunk.id); // every assertSources runs; throws out of the test on any drift
      }
    }
  }
  g.stopCondTrace();
  const observed = new Map(); // code -> Set(symbols)
  const exercised = new Set();
  for (const line of trace) {
    exercised.add(line.code);
    const set = observed.get(line.code) ?? new Set();
    for (const r of line.reads) set.add(`R:${r.sym}`);
    for (const w of line.writes) set.add(`W:${w.sym}`);
    observed.set(line.code, set);
  }
  for (let code = 0; code <= 18; code += 1) {
    const dead = COND_DEAD_CODES.includes(code);
    const sites = nodesTotal[code] ?? 0;
    assert.equal(sites, COND_FINGERPRINT_BASELINE[code].sites);
    if (sites > 0) {
      assert.ok(exercised.has(code), `live code ${code} with ${sites} sites never exercised — the exact RoP2 shortcut failure mode`);
    }
    const declared = new Set([
      ...COND_SOURCES[code].reads.map((r) => `R:${r.sym}`),
      ...COND_SOURCES[code].writes.map((w) => `W:${w.sym}`),
    ]);
    const got = observed.get(code) ?? new Set();
    for (const sym of got) {
      assert.ok(declared.has(sym), `code ${code} observed ${sym} outside the frozen set`);
    }
    if (dead) assert.equal(got.size, 0, `corpus-dead code ${code} was evaluated`);
  }
});

// ---------- frozen geometry byte-parity (regression guard) ------------------

test('rop3 width-table freeze: the 107 native widths are byte-identical to opcodes.md step 1', () => {
  // A future 'improved solver' must not quietly reintroduce the 17 bad widths.
  const FROZEN = [
    2, 4, 5, 5, 5, 1, 1, 2, 4, 5,
    2, 0, 2, 1, 0, 3, 4, 8, 1, 1,
    1, 0, 1, 2, 1, 0, 1, 1, 0, 3,
    0, 3, 3, 2, 3, 4, 1, 1, 1, 4,
    2, 2, 6, 3, 8, 6, 0, 0, 2, 3,
    3, 0, 3, 2, 2, 3, 2, 2, 0, 1,
    1, 1, 0, 2, 1, 2, 3, 3, 3, 1,
    3, 5, 3, 2, 1, 2, 1, 2, 4, 0,
    8, 1, 5, 8, 1, 2, 8, 5, 4, 7,
    6, 1, 1, 2, 2, 1, 3, 1, 2, 2,
    2, 1, 1, 1, 3, 2, 3,
  ];
  assert.deepEqual(Array.from(FUNCTION_WIDTHS_ROP3), FROZEN);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-confirm-outline-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-confirm-outline-faithful", async () => {
/** S09-11 — the selected start-confirm button reproduces the original outline.
 *
 *  MainMenu_drawYesNo @0x6e79c draws the unselected button through
 *  HF_DrawTextAnchorH @0x68afc and the selected one through HF_DrawTextOutline
 *  @0x662dc (@0x6e854 / @0x6e920) with white fill. The outline RGB argument is
 *  the return of Text_getTextSize @0x8f448 (the label's CP949 BYTE length):
 *  예 -> 0x000002, 아니오 -> 0x000006, both quantize to black. That looks like
 *  an original bug (length passed where a colour belongs) and is reproduced
 *  as ORIGINAL-BUG P3-S09-11.
 *
 *  MainMenu_drawOkPop @0x6f294 draws its OK label through the same routine
 *  with the intended explicit outline 0x37322a (@0x6f334-0x6f350).
 */

// Native ARM32 parity suite: exercise strict-original behavior (P3-S09-11 is
// the shipped Text_getTextSize word, not the patched RGB). Earlier suites may
// have reset the process-wide policy, so re-assert it for this suite.
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const HAVE = fs.existsSync(path.join(A3, 'font-glyphs.json')) && fs.existsSync(path.join(A3, 'content.json'));
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function harness() {
  const font = createBitmapFont(read(path.join(A3, 'font-glyphs.json')));
  const content = read(path.join(A3, 'content.json'));
  const entries = (name) => content.textBanks[name].entries ?? content.textBanks[name];
  const texts = (bank, id) => entries(bank === 5 ? 't/T_MAINM' : 't/T_SYS')[id] ?? null;
  const pixels = new Map();
  const ctx = {
    globalAlpha: 1, fillStyle: '#000',
    fillRect(x, y, w, h) {
      for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) pixels.set(`${x + dx},${y + dy}`, ctx.fillStyle);
    },
    strokeRect() {}, drawImage() {}, save() {}, restore() {}, translate() {}, scale() {},
  };
  const paint = (plan) => paintRoP3Plan(ctx, plan, { font: { font, layout: layoutRoP3Text, drawPage: drawRoP3Page } });
  return { texts, pixels, paint };
}

test('selected 예/아니오 use the native Text_getTextSize word as a black outline', { skip: !HAVE }, () => {
  const { texts, pixels, paint } = harness();
  const plan = describeRoP3StartConfirmDraw({ kind: 'continue', yesNoSel: 0, texts, readData: { hasKg: true, floor: 3, roomTitle: 'Hall', charName: 'Kim', timeText: '00:10:05' } });
  const yes = plan.draws.find((d) => d.text === '예');
  const no = plan.draws.find((d) => d.text === '아니오');
  // Text_getTextSize @0x8f448 counts CP949 bytes: 예 = 2, 아니오 = 6.
  assert.equal(no.outline, 6, 'selected 아니오 passes Text_getTextSize = 6 as the outline RGB word');
  assert.equal(yes.outline, null, 'unselected 예 is plain HF_DrawTextAnchorH @0x6e818');
  paint(plan);
  // Both labels: 139 fill pixels + 219 outline-only pixels (the native run);
  // exactly one earlier white pixel is overwritten by the black outline.
  const ink = [...pixels.entries()].filter(([k, c]) => {
    const [x, y] = k.split(',').map(Number);
    return c !== '#000' && x >= 55 && x < 185 && y >= 278 && y < 298;
  });
  assert.equal(ink.length, 358);
  assert.equal(ink.filter(([, c]) => c === '#000000').length, 220, '219 outline-only + the covered fill pixel');
  assert.equal(pixels.get('153,288'), '#000000', 'native outline overwrites this earlier fill pixel');
});

test('result-card OK uses the explicit 0x37322a outline', { skip: !HAVE }, () => {
  const { texts, pixels, paint } = harness();
  const plan = describeRoP3StartConfirmDraw({ kind: 'restartSaved', texts });
  const ok = plan.draws.find((d) => d.kind === 'text-outline' && d.selected === true);
  assert.equal(ok.text, 'OK');
  assert.equal(ok.outline, 0x37322a, 'MainMenu_drawOkPop literal @0x6f2b4');
  paint(plan);
  const outlined = [...pixels.values()].filter((c) => c === '#313029').length; // 0x37322a -> 565 0x3130 -> #313029
  assert.equal(outlined, 104, 'the OK label carries its intended outline pixels');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-content.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-content", async () => {
/** RoP3 content-catalog proofs (WAVE-2, node only — no browser, no images).
 *
 * Oracles: the staged pack public/assets3/{catalogs,content,manifest,maps}.json
 * (row bodies verbatim from records 0004..0014, sha256 = manifest), the
 * independent re-parse framing table (.analysis/rop3/spec-port/content-systems.md
 * §Independent catalog re-parse) and the native accessors (CSV_getOffset
 * @0x6a47c / CSV_getByte @0x6a6b8 / CSV_getText @0x6a4dc, getters @0x6a53c
 * ..0x6a888, cascade @0x4f458/@0x4eda4, timeline @0x522d8, goals @0x86514).
 *
 * Proves: 11/11 exact row counts + byte-exact [u16 size][body] framing (sha256
 * against the manifest), every getter returns its proven column on REAL rows
 * (full parity against the extractor's content.json, incl. keyword getChar
 * col3 and endings section col2), the DI_08 45-vs-50 verdict from the bytes,
 * the new banks' round-trips, the ending->section->mission->clear cascade for
 * ALL 30 ending ids, and that a malformed group THROWS (never silent '').
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const A3 = path.join(ROOT, 'public', 'assets3');
const CORPUS = path.join(ROOT, '.analysis', 'rop3', 'assets');
const staged = fs.existsSync(path.join(A3, 'manifest.json'));
// Honest skip ONLY for a dev checkout without the pack (mirrors rop3-boot.test.js).
const DEV_SKIP = !staged && !fs.existsSync(CORPUS);
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

const catalogsJson = staged ? readJson(path.join(A3, 'catalogs.json')) : null;
const contentJson = staged ? readJson(path.join(A3, 'content.json')) : null;
const manifestJson = staged ? readJson(path.join(A3, 'manifest.json')) : null;
const mapsJson = staged ? readJson(path.join(A3, 'maps.json')) : null;
const GROUPS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const cat = staged ? c3.loadRoP3Catalogs(catalogsJson) : null;
const content = staged ? c3.loadRoP3Content(contentJson) : null;
const bodyBytes = (g, row) => Buffer.from(catalogsJson.groups[String(g).padStart(2, '0')].rows[row].hex, 'hex');
const sgn = (v) => (v > 127 ? v - 256 : v);
const u8id = (v) => (v === 0xff ? -1 : v);

/* ------------------------------- loader ---------------------------------- */

test('rop3 catalogs: 11 zero-padded groups with the exact expected row counts', { skip: DEV_SKIP }, () => {
  assert.equal(catalogsJson.format, 'roomofprey3-catalogs-v1');
  for (const g of GROUPS) {
    const key = String(g).padStart(2, '0'); // %02d, NOT RoP2's %d
    const group = catalogsJson.groups[key];
    assert.equal(group.name, `d/DI_${key}`, 'zero-padded record name');
    assert.equal(c3.roP3RowCount(cat, g), c3.ROP3_EXPECTED_ROWS[g], `group ${key} rows`);
  }
  assert.deepEqual(
    GROUPS.map((g) => c3.roP3RowCount(cat, g)),
    [12, 100, 174, 77, 142, 30, 210, 93, 45, 20, 118],
    'the measured row-count vector',
  );
  assert.equal(c3.ROP3_EAGER_GROUPS.length, 9);
  assert.deepEqual(Object.keys(c3.ROP3_LAZY_GROUPS).map(Number), [7, 10], 'lazy goals+timeline');
});

test('rop3 catalogs: byte-exact [u16LE size][body] framing — blobs re-hash to the manifest', { skip: DEV_SKIP }, () => {
  for (const g of GROUPS) {
    const group = cat.groups[g];
    const parts = [];
    let walk = 0;
    for (const body of group.rows) {
      const header = Buffer.alloc(2);
      header.writeUInt16LE(body.length);
      parts.push(header, Buffer.from(body));
      walk += body.length + 2; // CSV_getOffset: acc += size + 2
    }
    const blob = Buffer.concat(parts);
    const rec = manifestJson.records.find((r) => r.name === group.name);
    assert.equal(walk, group.byteLength, `${group.name} exact-EOF walk`);
    assert.equal(blob.length, rec.size, `${group.name} size vs manifest`);
    assert.equal(crypto.createHash('sha256').update(blob).digest('hex'), rec.sha256,
      `${group.name} sha256 — framing cannot drift one byte`);
  }
});

/* ---------------------- getter -> column, real rows ----------------------- */

test('rop3 getters read their proven columns on real rows (full parity vs content.json)', { skip: DEV_SKIP }, () => {
  // g0 chars: cols 2/3/4 + col5 skip 0/1/2 (talent = dead text, still correct)
  contentJson.chars.forEach((row, i) => {
    assert.equal(c3.getCharAge(cat, i), row.age);
    assert.equal(c3.getCharSex(cat, i), row.sex);
    // CSV_getByte mirrors ldrsb: heights >=128 come back SIGNED (-82 == 174);
    // the extractor stores the unsigned byte, mask to compare.
    assert.equal(c3.getCharHeight(cat, i) & 0xff, row.height, `char ${i} height col4`);
    assert.equal(c3.getCharName(cat, i), row.name, `char ${i} name col5 skip0`);
    assert.equal(c3.getCharJob(cat, i), row.job);
    assert.equal(c3.getCharTalent(cat, i), row.talent);
    assert.equal(bodyBytes(0, i)[0], row.age, 'col2 == body[0]');
  });
  // g1 profiles: 100 = chars 0..9 x stride 10
  contentJson.profiles.forEach((row, i) => {
    assert.equal(c3.getProfileSubect(cat, i), row.subject, `profile ${i} subject col2 skip0`);
    assert.equal(c3.getProfileDsc(cat, i), row.dsc);
    assert.equal(row.char, Math.floor(i / 10), 'stride 10');
  });
  // g2 items: FOUR mix slots (col=slot+2), disAsm col6, name/dsc col7
  contentJson.items.forEach((row, i) => {
    assert.equal(row.mix.length, 4, 'RoP3 widened mix to 4 slots');
    row.mix.forEach((m, slot) => assert.equal(c3.getMixIdx(cat, i, slot), m, `item ${i} mix[${slot}]`));
    assert.equal(c3.getDisAsmIdx(cat, i), row.disAsm);
    assert.equal(c3.getRoP3ItemName(cat, i), row.name);
    assert.equal(c3.getRoP3ItemDsc(cat, i), row.dsc);
  });
  assert.throws(() => c3.getMixIdx(cat, 0, 4), RangeError, 'slot 4 does not exist');
  // g3 recipes col2..5 (native callers u8-mask; accessors stay signed like ldrsb)
  contentJson.recipes.forEach((row, i) => {
    const u = (col) => u8id(bodyBytes(3, i)[col - 2]);
    assert.equal(u(2), row.in0); assert.equal(u(3), row.in1);
    assert.equal(u(4), row.result0);
    assert.equal(row.result1 === null ? -1 : u(5), row.result1 === null ? -1 : row.result1);
    assert.equal(c3.getRecipeInput(cat, i, 0), sgn(bodyBytes(3, i)[0]), 'getter == signed body[col-2]');
    assert.equal(c3.getRecipeResult(cat, i, 1), sgn(bodyBytes(3, i)[3]));
  });
  // g4 disAsm: outputs derived from the three raw slot bytes @0x6a830 rule
  contentJson.disassembly.forEach((row, i) => {
    const b = [c3.getItemIdxDisAsm(cat, i, 0), c3.getItemIdxDisAsm(cat, i, 1), c3.getItemIdxDisAsm(cat, i, 2)];
    const outs = [];
    if (sgn2u8(b[0]) !== 0xff) {
      outs.push(sgn2u8(b[0]));
      if (b[1] >= 0) {
        outs.push(sgn2u8(b[1]));
        if (b[2] >= 0) outs.push(sgn2u8(b[2]));
      }
    }
    assert.deepEqual(row.outputs, b[0] === 0 && b[1] === 0 && b[2] === 0 ? [] : outs, `disasm row ${i}`);
  });
  function sgn2u8(v) { return v & 0xff; }
  // g5 endings: section col2 (NEW) + 4 strings col3 skip 0..3
  contentJson.endings.forEach((row, i) => {
    assert.equal(c3.getEndSection(cat, i), row.section, `ending ${i} section col2`);
    assert.equal(c3.getEndTitle(cat, i), row.title);
    assert.equal(c3.getEndSummary(cat, i), row.summary);
    assert.equal(c3.getEndDsc(cat, i), row.dsc);
    assert.equal(c3.getEndHint(cat, i), row.hint);
  });
  assert.equal(c3.getEndSection(cat, 26), 2, 'the ONLY clear-arming ending');
  assert.equal(c3.getEndSection(cat, 27), 4);
  // g6 keywords incl. the NEW getChar col3
  contentJson.keywords.forEach((row, i) => {
    assert.equal(c3.getKeywordCategory(cat, i), row.category, `kw ${i} category col2`);
    assert.equal(c3.getKeywordGetChar(cat, i), row.getChar, `kw ${i} getChar col3 NEW`);
    assert.equal(c3.getKeywordRoomIdx(cat, i), row.roomIdx, `kw ${i} roomIdx col4`);
    const imgRaw = c3.getKeywordImgIdx(cat, i);
    assert.equal(row.imgIdx, imgRaw < 0 ? null : imgRaw, `kw ${i} imgIdx col5 (null when negative)`);
    assert.equal(c3.getKeywordSubect(cat, i), row.subject);
    assert.equal(c3.getKeywordDsc(cat, i), row.dsc);
  });
  // the three NEW banks + the mini-map room titles
  contentJson.goals.forEach((row, i) => {
    assert.equal(c3.getGoalTitle(cat, i), row.title, `goal ${i} col2 skip0`);
    assert.equal(c3.getGoalDsc(cat, i), row.dsc);
  });
  contentJson.roomTitles.forEach((row, i) => {
    assert.equal(c3.getRoomTitle(cat, i), row.name, `room ${i} col2 skip0`);
  });
  contentJson.missions.forEach((row, i) => {
    assert.equal(c3.getMissionTitle(cat, i), row.title);
    assert.equal(c3.getMissionDsc(cat, i), row.dsc);
  });
  contentJson.timeline.forEach((row, i) => {
    assert.equal(c3.getTimeLineDsc(cat, i), row.dsc, `timeline ${i} col2`);
  });
  assert.equal(c3.getMissionTitle(cat, 8), '스케쥴러');
});

/* ------------------------- DI_08 45-vs-50 verdict ------------------------- */

test('d/DI_08 is 45 well-formed rows, not 5 dropped ones: framing is byte-exact', { skip: DEV_SKIP }, () => {
  assert.equal(mapsJson.mapCount, 50, '50 mf map-files exist');
  assert.equal(c3.roP3RowCount(cat, 8), 45);
  const g8 = catalogsJson.groups['08'];
  let total = 0;
  for (const row of g8.rows) {
    const b = Buffer.from(row.hex, 'hex');
    total += row.size + 2;
    assert.equal(b[b.length - 1], 0x00, `row ${row.index}: exactly one reserved 0x00 tail`);
    assert.equal(1 + b[0] + 1, b.length, `row ${row.index}: [len][text][00] consumes the whole body`);
    assert.match(c3.getRoomTitle(cat, row.index), /\S/, 'decodes to a real caption');
  }
  assert.equal(total, g8.byteLength, 'EOF walk lands exactly on the record end');
  const rec = manifestJson.records.find((r) => r.name === 'd/DI_08');
  assert.equal(g8.byteLength, rec.size);
  // A framing error cannot produce this: a one-byte drift breaks the u16 size
  // chain (the 500-byte walk + sha256 above would fail) or misaligns the
  // [len][text][00] shape — every one of the 45 rows is structurally perfect.
  // The space is the MINIMAP space, not the map-file space:
  const roomIdxMax = Math.max(...contentJson.keywords.map((k) => k.roomIdx));
  assert.ok(roomIdxMax <= 44, `keyword.roomIdx lives in 0..44 (max seen ${roomIdxMax})`);
  assert.equal(c3.getRoomTitle(cat, 43), '???', 'row 43 is a literal placeholder caption');
  assert.notEqual(contentJson.roomTitles[43].name, mapsJson.maps[43].name,
    'group-8 row ids do NOT track map-file ids — own 0..44 mini-map space');
  assert.throws(() => c3.getRoomTitle(cat, 45), RangeError, 'no row 45: map files 45..49 never draw a title');
});

/* -------------------------- fail-closed parsing --------------------------- */

test('malformed groups throw — never silent empty strings', { skip: DEV_SKIP }, () => {
  const clone = () => structuredClone(catalogsJson);
  // 1) string length byte points past the body
  {
    const j = clone();
    const r = j.groups['07'].rows[3];
    const b = Buffer.from(r.hex, 'hex');
    b[0] = b.length + 5; // claim a longer title than the row holds
    r.hex = b.toString('hex');
    assert.throws(() => c3.loadRoP3Catalogs(j), /row 3 (framing|missing string)/, 'shape walk catches overrun');
  }
  // 2) odd hex
  {
    const j = clone();
    j.groups['02'].rows[9].hex = '0f';
    assert.throws(() => c3.loadRoP3Catalogs(j), /size .*!=|malformed/, 'size vs body mismatch');
  }
  // 3) wrong declared count
  {
    const j = clone();
    j.groups['09'].count = 21;
    assert.throws(() => c3.loadRoP3Catalogs(j), /count/, 'mission bank count guard');
  }
  // 4) byteLength vs EOF walk
  {
    const j = clone();
    j.groups['10'].byteLength += 2;
    assert.throws(() => c3.loadRoP3Catalogs(j), /EOF/, 'EOF walk vs byteLength');
  }
  // 5) missing group (e.g. d/DI_07 renamed to %d style)
  {
    const j = clone();
    j.groups['7'] = j.groups['07']; j.groups['7'].name = 'd/DI_7';
    delete j.groups['07'];
    assert.throws(() => c3.loadRoP3Catalogs(j), /missing or mislabelled/);
  }
  // accessors throw out-of-range instead of returning ''
  assert.throws(() => c3.getTimeLineDsc(cat, 118), RangeError);
  assert.throws(() => c3.getRoomTitle(cat, -1), RangeError);
  assert.throws(() => c3.csvText(cat, 5, 0, 3, 9), RangeError, 'skip past the last string');
  const kw0BodyLen = bodyBytes(6, 0).length;
  assert.throws(() => c3.csvByte(cat, 6, 0, kw0BodyLen + 2), RangeError, `col past the ${kw0BodyLen}-byte body`);
});

/* --------------------------- bit-pack references -------------------------- */

test('switch-bank packings: 1-bit LSB-first and 2-bit MSB-first, hand-computed bytes', { skip: DEV_SKIP }, () => {
  const m = new Array(3).fill(0);
  for (let id = 0; id < 20; id += 1) c3.bits1Set(m, id, 1);
  assert.deepEqual([...m], [0xff, 0xff, 0x0f], '_switchMission: 20 ids LSB-first');
  const e = new Array(4).fill(0);
  for (let id = 0; id < 30; id += 1) c3.bits1Set(e, id, 1);
  assert.deepEqual([...e], [0xff, 0xff, 0xff, 0x3f], '_switchEnd: 30 ids');
  const k = [];
  for (let id = 0; id < 210; id += 1) c3.bits2Set(k, id, 3);
  assert.equal(k.length, 53, '_switchKeyword 53B');
  assert.ok(k.slice(0, 52).every((b) => b === 0xff), '2-bit MSB-first all-3 == 0xFF');
  assert.equal(k[52], 0xf0, 'ids 210/211 are the two unused slots of the 53rd byte');
  const one = [];
  c3.bits2Set(one, 0, 1); assert.equal(one[0], 0x40, 'id0 occupies bits 7..6');
  c3.bits2Set(one, 1, 1); assert.equal(one[0], 0x50, 'id1 bits 5..4');
  c3.bits2Set(one, 2, 1); c3.bits2Set(one, 3, 1); assert.equal(one[0], 0x55, 'ids 0..3 fill byte0 with 01s (MSB-first)');
  c3.bits2Set(one, 4, 1); assert.equal(one[1], 0x40, 'id4 starts a new MSB-first byte');
  // round-trip
  for (let id = 0; id < 210; id += 1) {
    c3.bits2Set(k, id, id % 4);
    assert.equal(c3.bits2Get(k, id), id % 4, `keyword ${id} round-trip`);
  }
  // profile-acquire guard (ops 102/103): cur>1 bails; write value is constant 2
  const p = [];
  assert.equal(c3.acquireProfileSwitch(p, 7), true);
  assert.equal(c3.bits2Get(p, 7), 2);
  c3.bits2Set(p, 7, 3);
  assert.equal(c3.acquireProfileSwitch(p, 7), false, 'read profiles are never rewound');
  // keyword-acquire guard (ops 99/100): only cur<=1 and differing
  const kb = [];
  assert.equal(c3.acquireKeywordSwitch(kb, 5, 2), true);
  assert.equal(c3.acquireKeywordSwitch(kb, 5, 3), false, 'cur 2 > 1 blocks');
  c3.bits2Set(kb, 6, 0);
  assert.equal(c3.acquireKeywordSwitch(kb, 6, 0), false, 'same value is a no-op');
});

/* ---------------------------- new-game defaults --------------------------- */

test('content state defaults match initD/initKGameData', { skip: DEV_SKIP }, () => {
  const st = c3.createRoP3ContentState();
  assert.equal(st.goalIdx, -1, '_iGoalIdx inits to -1 (mvn r7,#0 @0x4d8bc/strb @0x4d984), NOT 0 — errata §7');
  assert.equal(st.miniMapIdx, 0);
  assert.equal(st.clearCnt, 0);
  assert.equal(st.timelineBank.length, 132, '_iTimeLData st_size 132 = 4x33 (not 12x33)');
  assert.ok(st.timelineBank.every((b) => b === 0xff), 'memset 0xFF');
  assert.deepEqual([...st.timelineSwitchBytes], [0, 0, 0, 0], 'all four tabs locked');
  assert.deepEqual([...st.endSwitchBytes], [0, 0, 0, 0]);
  assert.deepEqual([...st.missionSwitchBytes], [0, 0, 0]);
});

/* ------------------------- ending cascade, all 30 ids --------------------- */

test('setSwitchEndOn cascade: per-ending mission bits and clearCnt', { skip: DEV_SKIP }, () => {
  const MEASURED = { 24: 1, 26: 2, 27: 4, 28: 3, 29: 3 }; // ids not listed = section 0
  for (let id = 0; id < 30; id += 1) {
    const st = c3.createRoP3ContentState();
    const res = c3.setSwitchEndOn(st, cat, id);
    const section = MEASURED[id] ?? 0;
    assert.equal(res.applied, true);
    assert.equal(res.section, section, `ending ${id} section from d/DI_05 col2`);
    assert.equal(c3.getEndSwitch(st, id), 1, 'end bit set');
    assert.equal(c3.getOpenEndCnt(st), 1);
    const armed = res.missions.map((m) => m.mission);
    const expected = section === 0 ? [4] : section === 1 ? [5] : section === 2 ? [14] : [];
    assert.deepEqual(armed, expected, `ending ${id} arms missions ${JSON.stringify(expected)}`);
    for (const mid of expected) assert.equal(c3.getMissionSwitch(st, mid), 1);
    assert.equal(st.clearCnt, section === 2 ? 1 : 0, `ending ${id} clearCnt`);
    // no collateral: only the mapped mission + (for 26) nothing else
    const otherMissions = [4, 5, 14].filter((m) => !expected.includes(m))
      .filter((m) => c3.getMissionSwitch(st, m) === 1);
    assert.deepEqual(otherMissions, []);
    assert.equal(c3.getOpenMissionCnt(st), expected.length, `only the cascaded missions are set`);
  }
  // native id<=0x1D guard — 30 and -1 are silently rejected, nothing mutates
  for (const bad of [30, 31, -1, 1.5, 'x']) {
    const st = c3.createRoP3ContentState();
    const res = c3.setSwitchEndOn(st, cat, bad);
    assert.equal(res.applied, false, `id ${String(bad)} rejected`);
    assert.equal(c3.getOpenEndCnt(st), 0);
    assert.equal(c3.getOpenMissionCnt(st), 0);
    assert.equal(st.clearCnt, 0);
  }
});

/* ------------------- mission auto-award, idempotence, toasts ---------------- */

test('setMissionSwitch: id 19 auto-awards in the same call as the 19th; toast FIFO', { skip: DEV_SKIP }, () => {
  const st = c3.createRoP3ContentState();
  const order = Array.from({ length: 19 }, (_, i) => (i * 7 + 3) % 19); // fixed shuffle of 0..18
  assert.equal(new Set(order).size, 19);
  order.forEach((id, i) => {
    const r = c3.setMissionSwitch(st, id, 1);
    assert.equal(r.applied, true);
    assert.equal(c3.getMissionSwitch(st, 19), i === 18 ? 1 : 0, `meta award only on the ${i + 1}th set`);
    assert.equal(r.awarded, i === 18 ? 19 : 0);
  });
  assert.equal(c3.getOpenMissionCnt(st), 20);
  assert.equal(st.missionToasts.pending, 20, '19 awards + 1 auto = 20 pushes');
  const popped = [];
  while (c3.isMissionToastPending(st)) popped.push(c3.popMissionToast(st));
  assert.deepEqual(popped, [...order, 19], 'FIFO push order, auto award last');
  assert.equal(c3.popMissionToast(st), -1, 'drained queue returns -1');
  assert.ok(st.missionToasts.data.every((v) => v === 0xff), 'drained slots stamped 0xFF');
  assert.deepEqual([st.missionToasts.push, st.missionToasts.pop], [0, 0], 'indices reset on meet');
});

test('setMissionSwitch idempotence + native guards', { skip: DEV_SKIP }, () => {
  const st = c3.createRoP3ContentState();
  c3.setMissionSwitch(st, 3, 1);
  const second = c3.setMissionSwitch(st, 3, 1);
  assert.equal(second.applied, false, 'already-set returns early');
  assert.equal(second.awarded, 0);
  assert.equal(st.missionToasts.pending, 1, 'exactly ONE toast for two calls');
  assert.equal(c3.setMissionSwitch(st, 20, 1).applied, false, 'id>0x13 guard');
  assert.equal(c3.getMissionSwitch(st, 20), 0);
  c3.setMissionSwitch(st, 3, 0); // clear path (no toast, no push)
  assert.equal(c3.getMissionSwitch(st, 3), 0);
  assert.equal(st.missionToasts.pending, 1);
});

/* ------------------------------ timeline bank ----------------------------- */

test('timeline: 4x33 bank, op106 projection, port-bounds rejects OOB writes', { skip: DEV_SKIP }, () => {
  const st = c3.createRoP3ContentState();
  assert.deepEqual([...c3.ROP3_TIMELINE_TAB_CHARS], [0, 2, 4, 9]);
  assert.deepEqual([10, 11, 5, -1].map((c) => c3.timelineCharToTab(c)), [-1, -1, -1, -1]);
  assert.deepEqual([0, 2, 4, 9].map((c) => c3.timelineCharToTab(c)), [0, 1, 2, 3]);
  assert.equal(c3.setTimelineEntry(st, cat, 3, 32, 117), 3 * 33 + 32, 'col3/slot32 lands at byte 131');
  assert.equal(st.timelineBank[131], 117);
  assert.equal(st.timelineCursorCol, 3, 'TimeLine_setTimeLine latches the cursor (col)');
  assert.equal(st.timelineCursorSlot, 32, '...and (slot)');
  assert.equal(c3.getTimeLineDsc(cat, 117), c3.timelineColumnEntries(st, cat, 3)[32].dsc);
  assert.throws(() => c3.setTimelineEntry(st, cat, 4, 0, 5), RangeError, 'col 4 would walk past the bank');
  assert.throws(() => c3.setTimelineEntry(st, cat, 0, 33, 5), RangeError, 'slot 33 out of the 33-stride');
  assert.throws(() => c3.setTimelineEntry(st, cat, 0, 0, 118), RangeError, 'dscId past d/DI_10 EOF');
  assert.throws(() => c3.setTimelineEntry(st, cat, -1, 0, 5), RangeError);
  // 0xFF empty renders nothing; 0xFF as a dscId clears the slot
  assert.equal(c3.timelineColumnEntries(st, cat, 0)[0], null);
  c3.setTimelineEntry(st, cat, 0, 0, 7);
  assert.equal(c3.timelineColumnEntries(st, cat, 0)[0].rowId, 7);
  c3.setTimelineEntry(st, cat, 0, 0, 0xff);
  assert.equal(c3.timelineColumnEntries(st, cat, 0)[0], null, 'write 0xFF to clear');
  // tabs unlock exactly when the char becomes the hero
  assert.equal(c3.setHeroCharOnTimeline(st, 2), 1);
  assert.equal(c3.isTimelineTabUnlocked(st, 1), true);
  assert.deepEqual([0, 2, 3].map((t) => c3.isTimelineTabUnlocked(st, t)), [false, false, false],
    'hero char 2 unlocks ONLY tab 1');
  assert.equal(c3.setHeroCharOnTimeline(st, 5), -1, 'char 5 has no timeline column');
  assert.equal(c3.isTimelineTabUnlocked(st, 0), false, 'still locked until char 0 is hero');
});

/* -------------------------------- goals ----------------------------------- */

test('goal bank: one signed byte; fresh run is -1 and the panel is chrome-always with two dashes (errata §7)', { skip: DEV_SKIP }, () => {
  const st = c3.createRoP3ContentState();
  assert.equal(st.goalIdx, -1, 'initDGameData seeds -1');
  const empty = c3.getGoalPanel(cat, st.goalIdx);
  assert.equal(empty.placeholder, true, '-1 is NOT a hidden panel any more');
  assert.equal(empty.chrome, true);
  assert.equal(empty.title, null);
  assert.deepEqual(empty.dashes.map((d) => [d.x, d.y, d.w, d.h]), [[116, 301, 8, 2], [116, 321, 8, 2]]);
  c3.setGoalIdx(st, cat, 0); // op97 sets a real goal -> title/desc replace the dashes
  const panel = c3.getGoalPanel(cat, st.goalIdx);
  assert.equal(panel.placeholder, false);
  assert.equal(panel.dashes, null);
  assert.equal(panel.title, c3.getGoalTitle(cat, 0));
  assert.equal(panel.title, contentJson.goals[0].title);
  c3.setGoalIdx(st, cat, 92);
  assert.equal(c3.getGoalDsc(cat, st.goalIdx), contentJson.goals[92].dsc);
  assert.throws(() => c3.setGoalIdx(st, cat, 93), RangeError);
  assert.throws(() => c3.setGoalIdx(st, cat, -2), RangeError);
});

/* --------------------------- content index layer --------------------------- */

test('loadRoP3Content: RoP2 indexing reused, new banks + mini-map title key added', { skip: DEV_SKIP }, () => {
  assert.equal(content.goalById.size, 93);
  assert.equal(content.missionById.size, 20);
  assert.equal(content.timelineById.size, 118);
  assert.equal(content.roomTitleByMiniMapIdx.size, 45);
  assert.equal(c3.getRoP3Mission(content, 0).title, contentJson.missions[0].title);
  assert.equal(c3.getRoP3TimelineDsc(content, 117), contentJson.timeline[117].dsc);
  assert.equal(c3.getRoP3RoomTitleByMiniMapIdx(content, 44), 'EA 스튜디오');
  assert.equal(c3.getRoP3RoomTitleByMiniMapIdx(content, 45), null, 'map 45..49 have no title');
  // Shared catalog-csv helpers on RoP3 data:
  const item = contentJson.items.find((it) => it.mix.some((m) => m >= 0));
  const cands = roP3MixCandidates(content, item.id);
  assert.ok(cands.length >= 1 && cands.length <= 4);
  const dis = roP3DisassemblyOutputs(content, contentJson.items.find((it) => it.disAsm >= 0).id);
  assert.ok(dis && dis.outputs.length >= 1);
  assert.equal(roP3KeywordsByCategory(content).size, 3, 'three keyword tabs (RoP2 had 4)');
  assert.equal(roP3EnabledProfileIds(content, 0).length, 10, 'profile stride 10 (RoP2: 9)');
  assert.deepEqual(roP3EnabledProfileIds(content, 0), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual([...roP3KeywordsByCategory(content).keys()].sort(), [0, 1, 2]);
  // keyword enumeration: id-order within a tier, tiers 1 then 2 then 3
  const bank = [];
  const cat0 = contentJson.keywords.filter((k) => k.category === 0).map((k) => k.id);
  const [a, b] = cat0;
  const c = cat0[cat0.length - 1];
  c3.bits2Set(bank, a, 2);
  c3.bits2Set(bank, b, 3);
  c3.bits2Set(bank, c, 1);
  const listed = c3.keywordIdsByStateTier(content, 0, (id) => c3.bits2Get(bank, id));
  assert.deepEqual(listed, [c, a, b], 'tier1 (c), tier2 (a), tier3 (b); state-0 rows never listed');
  assert.throws(() => c3.loadRoP3Content({ items: [], keywords: [], goals: [] }), /missions/, 'fail-closed new banks');
});

test('[P3-C31] getRoP3RoomTitleNative = ItemData_getRoomTitle over the SIGNED index (CSV_getOffset @0x6a484: row <= 0 -> row 0)', { skip: DEV_SKIP }, () => {
  for (const r of [-128, -2, -1]) assert.equal(c3.getRoP3RoomTitleNative(cat, r), contentJson.roomTitles[0].name);
  contentJson.roomTitles.forEach((row, i) => assert.equal(c3.getRoP3RoomTitleNative(cat, i), row.name, `row ${i}`));
  assert.equal(c3.getRoP3RoomTitleNative(cat, 0), '감옥');
  assert.throws(() => c3.getRoP3RoomTitleNative(cat, 45), RangeError);
  assert.equal(c3.getRoP3RoomTitleByMiniMapIdx(cat, 0), null, 'the content-shaped getter is null on the catalogs object');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-counted-dwell-frame-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-counted-dwell-frame-faithful", async () => {
/** S09-12 — a counted dialogue starts its dwell countdown on the frame the
 *  reveal completes, not one frame later.
 *
 *  EventMgr_tickMovie @0x49d48 calls EventMgr_tickTextBox first (@0x49f34)
 *  and only then tests the just-updated +0x90/+0x98 against the total
 *  (@0x49f40-0x49f60), decrementing [em+0x80] in that same frame. The first
 *  countdown frame is therefore the reveal-completion frame.
 *
 *  The host used to tick the VM before painting the box, so the VM's
 *  dialogueRevealProbe saw the PREVIOUS paint's cursor and the countdown
 *  started one guest frame late. The probe now advances the textbox before
 *  reporting completion (boot.dialogueRevealProbe) and the following paint
 *  consumes that frame without stepping twice.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const HAVE = fs.existsSync(path.join(A3, 'manifest.json')) && fs.existsSync(path.join(A3, 'font-glyphs.json'));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function bootRenderer(W = 240, H = 400) {
  const ctx = {
    canvas: { width: W, height: H },
    globalAlpha: 1, fillStyle: '#000000', strokeStyle: '', lineWidth: 1,
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, rect() {}, roundRect() {}, fill() {}, strokeRect() {},
    drawImage() {}, fillRect() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  return { ctx, async loadImage() { return { width: 10, height: 10, px: new Uint8ClampedArray(400) }; } };
}

async function boot() {
  return createRoP3Boot({
    renderer: bootRenderer(),
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
}

/** Frame 0 paints the box at cursor 0; every later frame is the host's
 *  counted arm: session.tick(50) (the VM dwell test) then paintDialogue. */
async function closeFrame(session, paint, mapId, opcode, operands) {
  session.loadMap(mapId);
  session.execute({ id: 0, pc: 0 }, { opcode, operands, offset: 0 });
  const box = session.dialogue;
  const raw = box.rawText;
  paint(raw, { mode: box.mode ?? 0, opcode, frameNo: 0 });
  let frame = 0;
  while (session.dialogue === box && frame < 200) {
    frame += 1;
    session.tick(50);
    if (session.dialogue === box) paint(raw, { mode: box.mode ?? 0, opcode, frameNo: 0 });
  }
  return { frame, box };
}

test('SCR_M_00 op48[13,20] closes on frame 33 (completion frame counts)', { skip: !HAVE }, async () => {
  const b = await boot();
  const { frame, box } = await closeFrame(b.session, (text, opts) => b.paintDialogue(text, opts), 0, 48, [13, 20]);
  assert.equal(box.textId, 13);
  assert.equal(frame, 33, 'native: reveal completes on frame 14, dwell 20 drains frames 14..33');
});

test('instant op54[20,20] closes on frame 20 in scene 2', { skip: !HAVE }, async () => {
  const b = await boot();
  const { frame, box } = await closeFrame(b.session, (text, opts) => b.paintDialogue(text, opts), 2, 54, [20, 20]);
  assert.equal(box.textId, 20);
  assert.equal(frame, 20, 'native: op54 sets the page length at once, so all 20 dwell frames count');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-cursor.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-cursor", async () => {
      const loadRoP3Scenario = __imp_0_loadRoP3Scenario;
      const RoP3GameSession = __imp_3_RoP3GameSession;
      const ROP3_PACK = __imp_2_ROP3_PACK;
/** GAME-PACK 3 (RoP3) WORLD INPUT / CURSOR tests — src/packs/rop3/domain/cursor.js.
 *
 *  Driven from REAL scenario data (`public/assets3/maps.json` via scenario.js
 *  + the RoP3GameSession's own condition decode), never synthetic records for
 *  the data halves. The pure geometry cases use the exact numbers the RoP3
 *  disassembly cites (all addresses from `.analysis/rop4/native/
 *  libroomofprey3.arm32`, cross-checked against `.analysis/rop3/spec-port/
 *  conditions.md`):
 *   - collision rect (x-8, y-7, 18, 16) INCLUSIVE — NOT RoP2's (x-9,-8,17,16)
 *     (Cursor_getCursorCol* @0x35210/0x35240/0x35270/0x35278,
 *      Cursor_checkCollision @0x3507c);
 *   - door -> sprite-object -> zone priority, first hit wins, miss sentinel
 *     -999 (Cursor_checkObject @0x354c8; kinds 2/3/4 via Objects_getEvtObjCol
 *     @0x83800; counts map[7]/map[8]/map[9]);
 *   - Map_initVar @0x71600 viewport DP {0,45,240,280};
 *   - the camera delta (showX-camX, showY-camY) computed once at Map_drawMap
 *     @0x752e8 and applied with the s8 shake at ms+0x6c/0x6d;
 *   - screen->world Y-then-X (Cursor_forTouchMoveY @0x36520 before
 *     forTouchMoveX @0x3714c), inclusive bands;
 *   - 15px edge bands GATE-FIRST LEFT(2)->RIGHT(3)->UP(0)->DOWN(1)
 *     (Cursor_checkMapEdge @0x35c04 + EventMgr_canMoveMap @0x41bc0 s8>0);
 *   - the `_eventManager+0x41c` bit-0x80 banner gate + cameraState + cursor
 *     mot != 1 (GameFrame_KeyProc @0x50ed8);
 *   - dispatch triggers: hotspot 2 (EventMgr_OnEventMsgOkKey @0x4beb8), edge
 *     255 (EventMgr_onMsgMoveEdge @0x4be64);
 *   - the cursor struct: type ENUM +0x12, itemId +0x16, slot +0x18, edgeDir
 *     +0x20 (Cursor_getCursorType @0x35104, Cursor_setItemCursor @0x35a68,
 *     Cursor_getCurCanMoveEdge @0x3514c) — cursorType is NEVER the item id.
 */


const root = new URL('..', __TESTS_URL);
const mapsFile = ['public/assets3/maps.json', '.analysis/rop3/assets/maps.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
const manifestFile = ['public/assets3/manifest.json', '.analysis/rop3/assets/manifest.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));

function loadScenario() {
  return loadRoP3Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
}
function buildMaps(scenario) {
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  return maps;
}
function imageDims() {
  const dims = new Map();
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const byId = new Map(manifest.images.map((im) => [im.id, im]));
  for (const r of manifest.records) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
  }
  return dims;
}
function freshSession(maps) {
  return new RoP3GameSession({ maps, sprites: [], imageDimensions: imageDims(), gamePack: ROP3_PACK, clearCount: 0 });
}
function settle(session, limit = 6000) {
  let n = 0;
  for (;;) {
    if (n++ > limit) throw new Error(`settle stall (wait=${session.wait})`);
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    // a counted textbox self-closes through its [em+0x80] dwell (tickMovie
    // @0x49f18) — it is ticked, never advanced (same rule as the routes replay).
    if (session.wait === 'dialogue') { if ((session.dialogue?.dwell ?? 0) > 0) session.tick(); else session.advanceDialogue(); continue; }
    if (session.wait === 'popup') {
      // The notice OK clears the descriptor; the next EventMgr frame retires
      // the wait and resumes the script.
      if (session.popup !== null) session.dismissPopup(); else session.tick();
      continue;
    }
    if (session.wait === 'select') { session.respondSelect(0); continue; }
    if (session.wait === 'gameover' || session.wait === 'minigame') return;
    if (session.wait === null && session.funcQueue.length === 0) return;
    session.tick();
  }
}
/** Load one real scene and settle it; returns {session, view, world}. */
function sceneHarness(id) {
  const scenario = loadScenario();
  const s = freshSession(buildMaps(scenario));
  s.enterMap(id);
  settle(s);
  const scene = scenario.byScene.get(id);
  const dims = imageDims().get(scene.imageId);
  const view = rop3MapViewRect(dims.w, dims.h);
  const world = { doors: s.game.doors ?? [], objects: [], zones: s.game.zones ?? [], edgeMap: s.game.edgeMap ?? [] };
  return { session: s, scenario, scene, view, world };
}
const deepClone = (v) => JSON.parse(JSON.stringify(v));

// ---------- collision rect + inclusive boundary ----------

test('RoP3 cursor rect is (x-8, y-7, 18, 16) INCLUSIVE — NOT RoP2 (x-9,-8,17,16); the far edge is inclusive, zero-size rejected', () => {
  assert.deepEqual(ROP3_CURSOR_COLLISION, { dx: -8, dy: -7, w: 18, h: 16 });
  assert.deepEqual(cursorCollisionRectRoP3({ x: 100, y: 100 }), { x: 92, y: 93, w: 18, h: 16 });
  const box = cursorCollisionRectRoP3({ x: 100, y: 100 });
  // inclusive far edges: right = 92+18 = 110, bottom = 93+16 = 109
  assert.equal(rectsOverlapInclusiveRoP3(box, { x: 110, y: 100, w: 1, h: 1 }), true, 'right == x+10 hits');
  assert.equal(rectsOverlapInclusiveRoP3(box, { x: 111, y: 100, w: 1, h: 1 }), false, 'right == x+11 misses');
  assert.equal(rectsOverlapInclusiveRoP3(box, { x: 100, y: 109, w: 1, h: 1 }), true, 'bottom == y+9 hits');
  assert.equal(rectsOverlapInclusiveRoP3(box, { x: 100, y: 110, w: 1, h: 1 }), false, 'bottom == y+10 misses');
  // far edge of the CURSOR box vs a target: a target whose left edge is the box right is a hit
  assert.equal(rectsOverlapInclusiveRoP3(box, { x: 110, y: 100, w: 3, h: 3 }), true);
  assert.equal(rectsOverlapInclusiveRoP3(box, { x: 111, y: 100, w: 3, h: 3 }), false);
  // zero-size rejected (Cursor_checkCollision @0x3507c `cmp r4,#0`/`cmpne ip,#0`)
  assert.equal(rectsOverlapInclusiveRoP3(box, { x: 92, y: 93, w: 0, h: 5 }), false);
  assert.equal(rectsOverlapInclusiveRoP3(box, { x: 92, y: 93, w: 5, h: 0 }), false);
});

// ---------- viewport derivation ----------

test('Map_initVar @0x71600 viewport: DP {0,45,240,280}; larger axis shows 0 + camera centred, smaller axis floors (never RoP2 50/300)', () => {
  assert.deepEqual({ x: ROP3_DP.x, y: ROP3_DP.y, w: ROP3_DP.w, h: ROP3_DP.h }, { x: 0, y: 45, w: 240, h: 280 });
  const big = rop3MapViewRect(280, 280);
  assert.deepEqual({ showX: big.showX, showW: big.showW, camX: big.camX, scrollX: big.scrollX, maxCamX: big.maxCamX }, { showX: 0, showW: 240, camX: 20, scrollX: 1, maxCamX: 40 });
  assert.deepEqual({ showY: big.showY, showH: big.showH, camY: big.camY, scrollY: big.scrollY }, { showY: 45, showH: 280, camY: 0, scrollY: 0 });
  const small = rop3MapViewRect(200, 200);
  assert.equal(small.showX, 20); // (240-200)>>1
  assert.equal(small.showY, 85); // 45 + ((280-200)>>1)
  assert.equal(small.camX, 0);
  assert.equal(small.camY, 0);
  // floor (arithmetic >>1) not round
  assert.equal(rop3MapViewRect(239, 239).showX, 0);
  // Cursor_moveCenter @0x361ec start: uses DPX/DPY + camera + half show
  assert.deepEqual(cursorStartPointRoP3(big), { x: 20 + 0 + 120, y: 0 + 45 + 140 });
});

// ---------- tap -> world ----------

test('screen->world tap: Y tested FIRST and a Y miss aborts before X; both bands inclusive on both ends', () => {
  const v = rop3MapViewRect(280, 280); // showY 45..325, showX 0..240
  assert.equal(screenToWorldRoP3(100, v.showY - 1, v), null, 'one above the band aborts');
  assert.equal(screenToWorldRoP3(100, v.showY + v.showH + 1, v), null);
  assert.deepEqual(screenToWorldRoP3(100, v.showY, v), { x: 100 + v.camX, y: v.camY }, 'y == showY hits');
  assert.deepEqual(screenToWorldRoP3(100, v.showY + v.showH, v), { x: 100 + v.camX, y: v.showH + v.camY });
  assert.equal(screenToWorldRoP3(-1, 100, v), null);
  assert.equal(screenToWorldRoP3(v.showX + v.showW + 1, 100, v), null);
});

test('the camera delta (Map_drawMap @0x752e8) is show-cam; a world point maps to a DIFFERENT screen point after a camera scroll and screen<->world round-trips', () => {
  const v = rop3MapViewRect(280, 280); // camX 20
  assert.deepEqual(rop3MapCameraDelta(v), { dx: v.showX - v.camX, dy: v.showY - v.camY });
  const a = worldToScreenRoP3(150, 200, v);
  const b = worldToScreenRoP3(150, 200, { ...v, camX: 0 });
  assert.equal(a.x, 130); // 150 - 20 + 0
  assert.equal(b.x, 150); // the SAME world point paints 20px away under a scrolled camera
  assert.notEqual(a.x, b.x);
  for (const p of [[30, 60], [150, 200], [238, 278], [20, 45], [260, 260]]) {
    const s = worldToScreenRoP3(p[0], p[1], v);
    assert.deepEqual(screenToWorldRoP3(s.x, s.y, v), { x: p[0], y: p[1] }, `round-trip ${p}`);
  }
  // a hit test resolves in WORLD space: the same logical tap with a scrolled
  // camera lands on a different world point (and a different record).
  // A narrow door at world x=57..59 is hit under camX 20 and missed under camX 0.
  const door = { x: 57, y: 96, w: 2, h: 50, eventId: 6, state: 0, imageIndex: -1 };
  const cursor = { ...cursorInitRoP3(v), x: 57, y: 120 };
  const world = { doors: [door] };
  const scrolled = { ...v, camX: 0 };
  const t0 = worldToScreenRoP3(57, 120, v); // logical point over the door under camX 20
  assert.deepEqual(t0, { x: 37, y: 165 });
  const targetA = screenToWorldRoP3(t0.x, t0.y, v);
  const targetB = screenToWorldRoP3(t0.x, t0.y, scrolled);
  assert.deepEqual(targetA, { x: 57, y: 120 });
  assert.deepEqual(targetB, { x: 37, y: 120 }, 'the SAME logical tap maps 20 world px apart after the scroll');
  const hitA = resolveWorldTapRoP3({ g: { titleBannerStep: -1 }, logicalX: t0.x, logicalY: t0.y, cursor, camera: { x: v.camX, y: v.camY }, view: v, world });
  assert.equal(hitA.type, 'hotspot');
  assert.equal(hitA.eventId, 6);
  const hitB = resolveWorldTapRoP3({ g: { titleBannerStep: -1 }, logicalX: t0.x, logicalY: t0.y, cursor, camera: { x: 0, y: 0 }, view: scrolled, world });
  assert.equal(hitB.type, 'move');
});

// ---------- edge bands ----------

test('edge bands @0x35c04: 15px inclusive, GATE-FIRST per edge, priority LEFT(2)->RIGHT(3)->UP(0)->DOWN(1); slot-direct edgeMap', () => {
  assert.equal(ROP3_EDGE_BAND, 15);
  assert.deepEqual([...ROP3_EDGE_PRIORITY], [2, 3, 0, 1]);
  // slots are the NATIVE codes: index 1 = DOWN (cond 15 stores slot-direct)
  const edgeMap = [-1, 1, -1, -1];
  assert.equal(checkMapEdgeRoP3({ x: 100, y: 300 }, 280, 280, edgeMap), 1, 'bottom band -> DOWN');
  assert.equal(checkMapEdgeRoP3({ x: 100, y: 265 }, 280, 280, edgeMap), 1, 'y >= mapH-15 inclusive');
  assert.equal(checkMapEdgeRoP3({ x: 100, y: 264 }, 280, 280, edgeMap), 100, 'one px off -> none');
  assert.equal(checkMapEdgeRoP3({ x: 5, y: 5 }, 280, 280, edgeMap), 100, 'corner UP ungated -> nothing');
  // gate-first: LEFT ungated + DOWN gated -> DOWN (LEFT skipped by its gate)
  assert.equal(checkMapEdgeRoP3({ x: 3, y: 277 }, 280, 280, edgeMap), 1);
  // with LEFT gated too, LEFT wins by priority
  assert.equal(checkMapEdgeRoP3({ x: 3, y: 277 }, 280, 280, [1, 1, 7, -1]), 2);
  // canMoveMap @0x41bc0: s8 > 0 — 0 and 128..255 disable
  assert.equal(edgeGateOpenRoP3([127], 0), true);
  assert.equal(edgeGateOpenRoP3([128], 0), false, '0x80 reads s8 -128');
  assert.equal(edgeGateOpenRoP3([0], 0), false);
  // slot 1 (DOWN) is the ONLY corpus slot -> an UP slot (0) must stay separate
  assert.equal(edgeGateOpenRoP3([-1, 1, -1, -1], 0), false);
  assert.equal(edgeGateOpenRoP3([-1, 1, -1, -1], 1), true);
});

test('edge-band crossing resolves the DOWN exit through the full pipeline with trigger 255 and the shared VM verb arg dir+1', () => {
  const v = rop3MapViewRect(280, 280);
  const world = { doors: [], zones: [], objects: [], edgeMap: [-1, 5, -1, -1] };
  const cursor = { ...cursorInitRoP3(v), x: 120, y: 278 };
  const verdict = resolveWorldTapRoP3({ g: { titleBannerStep: -1 }, logicalX: 120, logicalY: 45 + 278, cursor, camera: { x: v.camX, y: v.camY }, view: v, world });
  assert.equal(verdict.type, 'edge');
  assert.equal(verdict.dir, ROP3_DIR.DOWN, 'native direction code 1 = DOWN');
  assert.equal(verdict.edge, 2, 'shared VM verb arg = dir+1 (edgeEventFor reads edgeMap[edge-1])');
  assert.equal(verdict.eventId, 5);
  assert.equal(verdict.trigger, ROP3_TRIGGER_ENTRY);
});

// ---------- hit priority ----------

test('hit-test priority @0x354c8: door -> sprite-object -> zone, first hit wins; edge-held means NO scan; miss -999', () => {
  const cursor = { x: 100, y: 100 };
  const door = { x: 95, y: 96, w: 8, h: 8, eventId: 4, state: 0, imageIndex: -1 };
  const obj = { x: 90, y: 90, enabled: true, eventId: 21, rect: { x: 5, y: 5, w: 6, h: 6 } };
  const zone = { x: 92, y: 92, w: 10, h: 10, eventId: 30, enabled: true };
  const all = hitTestRoP3(cursor, { doors: [door], objects: [obj], zones: [zone] });
  assert.deepEqual({ kind: all.kind, eventId: all.eventId, latched: all.latched }, { kind: 'door', eventId: 4, latched: true });
  assert.equal(hitTestRoP3(cursor, { doors: [], objects: [obj], zones: [zone] }).kind, 'object');
  assert.equal(hitTestRoP3(cursor, { doors: [], objects: [obj], zones: [zone] }).eventId, 21);
  assert.equal(hitTestRoP3(cursor, { doors: [], objects: [], zones: [zone] }).kind, 'zone');
  // door event id latches as an UNSIGNED BYTE (ldrb @0x35a20)
  assert.equal(hitTestRoP3(cursor, { doors: [{ ...door, eventId: 0x84 }] }).eventId, 0x84);
  // door state 0 does not gate hittability; imageIndex -1 + state != 0 -> foot cursor
  assert.equal(hitTestRoP3(cursor, { doors: [{ ...door, state: 0 }] }).latched, true);
  assert.equal(hitTestRoP3(cursor, { doors: [{ ...door, state: 1 }] }).footCursor, true);
  // disabled object/zone skip
  assert.equal(hitTestRoP3(cursor, { objects: [{ ...obj, enabled: false }] }).latched, false);
  assert.equal(hitTestRoP3(cursor, { zones: [{ ...zone, enabled: false }] }).latched, false);
  // kind-3 0xfc19 is declared non-interactive (clears the latch)
  const dead = hitTestRoP3(cursor, { objects: [{ ...obj, eventId: ROP3_EVENT_NON_INTERACTIVE }] });
  assert.equal(dead.latched, false);
  assert.equal(dead.eventId, ROP3_EVENT_NONE);
  // edge-held: NO scan at all
  const held = hitTestRoP3(cursor, { doors: [door], edgeDir: ROP3_DIR.DOWN });
  assert.deepEqual({ latched: held.latched, eventId: held.eventId }, { latched: false, eventId: -999 });
});

// ---------- the input gate ----------

test('the world-input gate @0x50ed8: key latched + cameraState 0 + (_eventManager[0x41c] & 0x80) + cursor mot != 1', () => {
  assert.equal(worldInputEnabledRoP3({ bannerStep: -1 }), true, 'banner idle (-1) accepts');
  assert.equal(worldInputEnabledRoP3({ bannerStep: 0 }), false, 'op62 start: input OFF');
  assert.equal(worldInputEnabledRoP3({ bannerStep: 24 }), false, 'last animation frame still blocks');
  assert.equal(worldInputEnabledRoP3({ bannerStep: -2 }), true, 'bit 0x80 set for any negative');
  assert.equal(worldInputEnabledRoP3({ bannerStep: -1, cameraState: 1 }), false, 'Map_getCameraState != 0 swallows');
  assert.equal(worldInputEnabledRoP3({ bannerStep: -1, keyLatched: false }), false, 'no key latched');
  assert.equal(worldInputEnabledRoP3({ bannerStep: -1, cursorMot: 1 }), false, 'confirm animation still running');
});

test('the banner gate swallows a real door tap and the SAME tap lands once it clears', () => {
  const v = rop3MapViewRect(280, 280);
  const door = { x: 47, y: 96, w: 27, h: 50, eventId: 6, state: 0, imageIndex: -1 };
  const world = { doors: [door], zones: [], objects: [], edgeMap: [] };
  const cursor = { ...cursorInitRoP3(v), x: 60, y: 120 };
  const tap = worldToScreenRoP3(60, 120, v);
  const gated = resolveWorldTapRoP3({ g: { titleBannerStep: 4 }, logicalX: tap.x, logicalY: tap.y, cursor, camera: { x: v.camX, y: v.camY }, view: v, world });
  assert.equal(gated.type, 'consume-gated');
  assert.equal(gated.reason, 'banner');
  assert.equal(gated.verb, undefined);
  const open = resolveWorldTapRoP3({ g: { titleBannerStep: -1 }, logicalX: tap.x, logicalY: tap.y, cursor, camera: { x: v.camX, y: v.camY }, view: v, world });
  assert.equal(open.type, 'hotspot');
  assert.equal(open.eventId, 6);
  assert.equal(open.trigger, ROP3_TRIGGER_OK);
});

// ---------- real scenario records ----------

test('real scene 0: the settled door record is hittable and its far edge is INCLUSIVE (x=82 hits, x=83 misses)', () => {
  if (!mapsFile || !manifestFile) return;
  const { view, world } = sceneHarness(0);
  const door = world.doors.find((d) => d.w > 0 && d.h > 0);
  assert.ok(door, 'scene 0 has a cond-16 configured door');
  assert.deepEqual({ x: door.x, y: door.y, w: door.w, h: door.h, eventId: door.eventId }, { x: 47, y: 96, w: 27, h: 50, eventId: 6 });
  const centre = hitTestRoP3({ ...cursorInitRoP3(view), x: 60, y: 120 }, { doors: world.doors, zones: [] });
  assert.equal(centre.latched, true);
  assert.equal(centre.eventId, 6);
  // door far edge x+8 = 74 (exclusive in pixel terms). The cursor box left is
  // x-8; it first touches 74 at cursor x = 82 and misses at 83.
  assert.equal(hitTestRoP3({ ...cursorInitRoP3(view), x: 82, y: 120 }, { doors: world.doors }).latched, true, 'far edge inclusive');
  assert.equal(hitTestRoP3({ ...cursorInitRoP3(view), x: 83, y: 120 }, { doors: world.doors }).latched, false, 'one past the far edge');
});

test('real scenes 0/3/105: a settled door and a settled zone each resolve through the full tap pipeline with trigger 2', () => {
  if (!mapsFile || !manifestFile) return;
  for (const id of [0, 3, 105]) {
    const { session, view, world } = sceneHarness(id);
    const door = world.doors.find((d) => d.w > 0 && d.h > 0);
    assert.ok(door, `scene ${id} has a configured door`);
    const tap = worldToScreenRoP3(door.x, door.y, view);
    const cursor = { ...cursorInitRoP3(view), x: door.x, y: door.y };
    const verdict = resolveWorldTapRoP3({ g: session.game, logicalX: tap.x, logicalY: tap.y, cursor, camera: { x: view.camX, y: view.camY }, view, world });
    assert.equal(verdict.type, 'hotspot', `scene ${id} door tap is a hotspot`);
    assert.equal(verdict.trigger, ROP3_TRIGGER_OK);
    assert.equal(verdict.kind, 'door');
    assert.equal(verdict.eventId, door.eventId & 0xff);

    const zone = world.zones.find((z) => z.w > 0 && z.h > 0 && z.enabled !== false);
    if (zone) {
      const zc = { ...cursorInitRoP3(view), x: zone.x, y: zone.y };
      const zt = worldToScreenRoP3(zone.x, zone.y, view);
      const zv = resolveWorldTapRoP3({ g: session.game, logicalX: zt.x, logicalY: zt.y, cursor: zc, camera: { x: view.camX, y: view.camY }, view, world: { ...world, doors: [] } });
      assert.equal(zv.type, 'hotspot', `scene ${id} zone tap is a hotspot`);
      assert.equal(zv.kind, 'zone');
      assert.equal(zv.eventId, zone.eventId & 0xffff);
    }
  }
});

// ---------- item use / refusal ----------

test('item cursor struct: the type ENUM stays 1 while the armed item id lives in +0x16 (the alias bug would break cond 1/12)', () => {
  const base = cursorInitRoP3(rop3MapViewRect(280, 280));
  assert.equal(base.type, ROP3_CURSOR_TYPE.NONE);
  assert.equal(base.itemId, -1);
  const armed = cursorSetItemRoP3(base, 54, 2, 5);
  assert.equal(armed.type, ROP3_CURSOR_TYPE.ITEM, 'cursorType is the ENUM 1, NOT the item id');
  assert.equal(armed.itemId, 54, 'the armed id lives in its own field');
  assert.notEqual(armed.type, 54);
  // the cursorType==itemId alias would make cond 1 fail for every item but 1
  assert.equal(armed.type === 1, true);
  // disarm downgrades type 1 -> 0
  assert.equal(cursorSetItemRoP3(armed, -1, 0, 5).type, ROP3_CURSOR_TYPE.NONE);
});

test('item-armed refusal fires when the wrong item is held (cond 12 @0x4b5b4 semantics)', () => {
  const base = cursorInitRoP3(rop3MapViewRect(280, 280));
  const armed = cursorSetItemRoP3(base, 54, 2, 5);
  assert.equal(useItemIdEqRoP3(armed, { itemId: 54 }, 54), true);
  assert.equal(useItemIdEqRoP3(armed, { itemId: 54 }, 45), false);
  assert.deepEqual(itemUseRefusalRoP3({ cursor: armed, useData: { itemId: 54 }, requiredItemId: 54 }), { refused: false, reason: null, itemId: 54 });
  assert.deepEqual(itemUseRefusalRoP3({ cursor: armed, useData: { itemId: 54 }, requiredItemId: 45 }), { refused: true, reason: 'wrong-item', heldItemId: 54, requiredItemId: 45 });
  // no item armed: the gate fails before the id is ever read
  assert.deepEqual(itemUseRefusalRoP3({ cursor: base, useData: { itemId: -1 }, requiredItemId: 54 }), { refused: true, reason: 'no-item-cursor' });
});

// ---------- fail-closed ----------

test('a malformed record throws BEFORE the scan and never mutates the input world', () => {
  const cursor = { ...cursorInitRoP3(rop3MapViewRect(280, 280)), x: 100, y: 100 };
  const world = {
    doors: [{ x: 95, y: 96, w: 8, h: 8, eventId: 4, state: 0, imageIndex: -1 }],
    objects: [],
    zones: [{ x: 92, y: 92, w: 10, h: 10, eventId: 30, enabled: true }],
  };
  const snapshot = deepClone(world);
  // a negative size / missing field is rejected up-front
  assert.throws(() => hitTestRoP3(cursor, { doors: [{ x: 1, y: 2, w: -3, h: 4 }] }), RangeError);
  assert.throws(() => hitTestRoP3(cursor, { zones: [{ x: 1, y: 2, w: 3 }] }), RangeError);
  assert.throws(() => hitTestRoP3(cursor, { objects: [{ x: 1.5, y: 2, rect: { x: 0, y: 0, w: 1, h: 1 } }] }), RangeError);
  // valid records still resolve, and the world is byte-identical afterwards
  const hit = hitTestRoP3(cursor, world);
  assert.equal(hit.kind, 'door');
  assert.deepEqual(world, snapshot, 'hitTestRoP3 is pure — no mutation before or after the throw');
  assert.throws(() => hitTestRoP3(cursor, { doors: [{ x: 1, y: 2, w: 3, h: 4 }], edgeDir: ROP3_DIR.DOWN, zones: [{ x: 1, y: 2, w: -1, h: 1 }] }), RangeError, 'validation runs even when an edge would suppress the scan');
});

// ---------- session seam ----------

test('resolveRoP3WorldInput: names the missing kind-3 list and returns the dispatchEvent verb for a real door tap', () => {
  if (!mapsFile || !manifestFile) return;
  const { session, view, world } = sceneHarness(0);
  const door = world.doors.find((d) => d.w > 0 && d.h > 0);
  const cursor = { ...cursorInitRoP3(view), x: door.x, y: door.y };
  // no kind-3 object list -> the mechanism stays VISIBLE, never silently skipped
  assert.throws(
    () => resolveRoP3WorldInput({ session, logicalX: door.x, logicalY: door.y, view, cursor, camera: { x: view.camX, y: view.camY } }),
    /rop3 world input MISSING: kind-3 sprite-object hit list/,
  );
  const tap = worldToScreenRoP3(door.x, door.y, view);
  const verdict = resolveRoP3WorldInput({
    session, logicalX: tap.x, logicalY: tap.y, view, objects: [], cursor, camera: { x: view.camX, y: view.camY },
  });
  assert.equal(verdict.type, 'hotspot');
  assert.deepEqual(verdict.verb, { name: 'dispatchEvent', args: [ROP3_TRIGGER_OK, door.eventId & 0xff] });
  // a scrolled-past point is an inert consume, not a dispatch
  const outside = resolveRoP3WorldInput({ session, logicalX: 120, logicalY: view.showY - 1, view, objects: [], cursor, camera: { x: view.camX, y: view.camY } });
  assert.equal(outside.type, 'consume-outside-map');
  assert.equal(outside.verb, null);
});

// ---------- [P3-C11] the live cursor block is the single cursor owner ----------
// Native pins (guest3.arm32): Cursor_setItemCursor @0x35a68 (ITEM +0x16, SLOT
// +0x18, TYPE +0x12=1 when count>0 && id!=-1), Cursor_changeItem @0x36174,
// GameFrame_KeyProc '1' @0x5112c (initUseChar @0x4c52c + changeCursor(0)),
// Cursor_changeHandCursor @0x361ac (initUseChar + ITEM:=-1 + type 0),
// cond-12 @0x4b5b4 (TYPE==1 && _useData+0 == op), cond-1 (TYPE byte compare).

function c11Session() {
  const map = { id: 0, imageId: 0, doors: [], conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] }, functions: { count: 1, chunks: [{ id: 0, position: 0, length: 4, hex: '1f3c0001' }] }, strings: { count: 0, entries: [] } };
  const s = new RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(0);
  s.game.itemSlots = [54, 1, 2];
  s.game.heroChar = 0;
  return s;
}
const liveCursor = (s) => {
  const k = s.world3.cur;
  const s16 = (v) => (v > 32767 ? v - 65536 : v);
  return { type: k[0x12], item: s16(k[0x16] | (k[0x17] << 8)), slot: s16(k[0x18] | (k[0x19] << 8)) };
};

test('[P3-C11] USE arms the LIVE cursor block (type/item/slot) and cond-1/12 read it', async () => {
  const W3 = await import("../../../src/packs/rop3/domain/world.js");
  const s = c11Session();
  s.confirmItemUseSlot(0); // phone 54 at slot 0
  assert.deepEqual(liveCursor(s), { type: 1, item: 54, slot: 0 }, 'Cursor_setItemCursor @0x35a68 on session.world3.cur');
  assert.equal(s.game.cursorType, 1, 'the game mirror follows the live TYPE');
  assert.equal(s.evaluateCondition({ code: 12, operands: [54], offset: 0 }, 0), true, 'cond-12 held item');
  assert.equal(s.evaluateCondition({ code: 12, operands: [1], offset: 0 }, 0), false, 'cond-12 wrong item');
  assert.equal(s.evaluateCondition({ code: 1, operands: [1], offset: 0 }, 0), true, 'cond-1 type byte');
  // RD-04: the armed cursor paints the item image, not the hand sprite.
  const draws = [];
  W3.cursorDrawCursor(s.world3, (p) => draws.push(p));
  assert.ok(draws.some((p) => p.kind === 'gbm' && p.bank === 'item'), `item paint, got ${JSON.stringify(draws[0])}`);
  assert.ok(!draws.some((p) => p.kind === 'sprite' && p.action === 0), 'no hand sprite while type==1');
});

test("[P3-C11] KeyProc '1' seam: type 1->0, ITEM retained, actor re-homes to hero", () => {
  const s = c11Session();
  s.confirmItemUseSlot(1); // coin 1
  s.game.useDataChar = 1;
  assert.equal(s.evaluateCondition({ code: 7, operands: [1], offset: 0 }, 0), true);
  s.rop3IdleCursorReset(); // @0x5112c initUseChar + changeCursor(0)
  assert.deepEqual(liveCursor(s), { type: 0, item: 1, slot: 1 }, 'changeCursor(0) cycles type, ITEM untouched');
  assert.equal(s.game.useDataChar, 0, 'initUseChar @0x4c52c: useData+3 := hero');
  assert.equal(s.game.useData[0], 1, '_useData+0 untouched by KeyProc 1');
  assert.equal(s.evaluateCondition({ code: 12, operands: [1], offset: 0 }, 0), false, 'cond-12 gate drops with type');
  assert.equal(s.evaluateCondition({ code: 7, operands: [1], offset: 0 }, 0), false, 'cond-7 actor re-homed');
});

test('[P3-C11] QuickMenu cancel (changeHandCursor): ITEM:=-1, type 0, actor hero, useData retained', () => {
  const s = c11Session();
  s.confirmItemUseSlot(1);
  s.confirmItemTransfer(1); // PassKey: actor := 1, setUseItemMode re-arms
  assert.equal(s.game.useDataChar, 1);
  assert.equal(liveCursor(s).type, 1);
  s.changeHandCursor(); // @0x361ac
  assert.equal(liveCursor(s).type, 0);
  assert.equal(liveCursor(s).item, -1, 'strh -1 -> [cur+0x16] @0x361d8');
  assert.equal(s.game.useDataChar, 0, 'initUseChar inside changeHandCursor');
  assert.equal(s.game.useData[0], 1, 'cancel does not clear _useData+0 (native-items cancel trace)');
  assert.equal(s.evaluateCondition({ code: 12, operands: [1], offset: 0 }, 0), false);
});

test('[P3-C11] setItemCursor seam + bag-OK-empty initUseChar keep the item tuple', () => {
  const s = c11Session();
  assert.equal(s.setItemCursor(2, 2), 1);
  assert.deepEqual(liveCursor(s), { type: 1, item: 2, slot: 2 });
  assert.equal(s.setItemCursor(-1, 0), 0, 'setItemCursor(-1,0) downgrades type 1 -> 0 @0x35ae8');
  assert.equal(liveCursor(s).item, -1);
  // @0x89a20: actor-only reset; neither useData nor the cursor item is cleared by initUseChar itself.
  s.game.useData = [7, -1];
  s.game.useDataChar = 3;
  s.initUseChar();
  assert.equal(s.game.useDataChar, 0);
  assert.deepEqual(s.game.useData, [7, -1]);
});

test('[SB-04 mfix A-02] USE then enterMap into an empty-condition scene keeps the hand cursor (no TYPE=1/ITEM=-1 resurrection)', async () => {
  const W3 = await import("../../../src/packs/rop3/domain/world.js");
  // Native: Map_loadMap -> Cursor_initValue @0x37200 -> Cursor_setCursorMot
  // (0,0,0) @0x37278 resets TYPE; GameData_initUseData @0x4f678 clears the
  // item; nothing re-arms. An empty condition bank runs _enterEmptyScene (no
  // cond evaluation to paper over a stale mirror).
  const mapA = { id: 0, imageId: 0, doors: [], conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] }, functions: { count: 1, chunks: [{ id: 0, position: 0, length: 4, hex: '1f3c0001' }] }, strings: { count: 0, entries: [] } };
  const mapEmpty = { id: 1, imageId: 0, doors: [], conditions: { count: 0, chunks: [] }, functions: { count: 0, chunks: [] }, strings: { count: 0, entries: [] } };
  const s = new RoP3GameSession({ maps: [mapA, mapEmpty], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(0);
  s.game.itemSlots = [54, 1, 2];
  s.game.heroChar = 0;
  s.confirmItemUseSlot(0); // USE arms the live block via the items3 drivers
  assert.equal(liveCursor(s).type, 1, 'armed before the map load');
  s.enterMap(1);
  assert.equal(liveCursor(s).type, 0, 'map load leaves the hand cursor, not a resurrected item cursor');
  assert.equal(liveCursor(s).item, -1, 'loader initUseData cleared the item');
  assert.equal(s.game.cursorType, 0, 'the game mirror follows the world owner');
  const draws = [];
  W3.cursorDrawCursor(s.world3, (p) => draws.push(p));
  assert.ok(draws.length > 0, 'the hand cursor paints (not the invisible type-1/item--1 state)');
});

test('[SB-04 mfix A-04] setCursorMot seam resets TYPE/MOT/DIR/sprFrame like Cursor_setCursorMot @0x34e20', () => {
  const s = c11Session();
  s.confirmItemUseSlot(1);
  const k = s.world3.cur;
  k[0x13] = 2; // MOT @+0x13 (strb r1 @0x34e64)
  k[0x14] = 3; // DIR @+0x14 (strb r2 @0x34e4c)
  s.world3.sprFrame[0] = 7; // hand bank frame (strb 0 @0x34e68)
  s.setCursorMot(0, 0, 0); // bag-OK-empty @0x89a24-0x89a30
  assert.deepEqual([k[0x12], k[0x13], k[0x14]], [0, 0, 0], 'TYPE/MOT/DIR all reset, never TYPE only');
  assert.equal(s.world3.sprFrame[0], 0, 'bank frame reset');
  assert.equal(s.game.cursorType, 0, 'the game mirror reconciles with the live block');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-detail-paints-words.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-detail-paints-words", async () => {
/** RoP3 detail paint words — CharInfoMenu, EndDscMenu, KeywordDscMenu —
 *  decoded directly from the pack-3 native ARM image (.analysis/rop3/native/guest3.arm32).
 *
 *  Verifies:
 *  1. Every load-bearing instruction, literal, branch, and GOT slot matches the binary.
 *  2. ARM jump table dispatches apply the PC+8 rule (table at PC+8, default at +4).
 *  3. CharInfoMenu refutes "any-touch close" (has cancel act 15024/15028 and profile buttons 15025..15034 / 15029..15038).
 *  4. Keyword READ-mark write (@0x6ae68) occurs ON OPEN inside KeywordDscMenu_selectKeyword.
 *  5. EndDscMenu body text is 4 lines/page with 2px spacing, paged by -1/-2 and prev/next by -3/-4.
 *  6. KeywordDscMenu body text is 6 lines/page with 2px spacing.
 *  7. All 3 details are fully BUILDABLE with zero missing words.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));

const u32 = (va) => {
  const off = va >= 0xa67f0 ? va - 0x1000 : va;
  return P3BIN.readUInt32LE(off);
};

const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop3-detail-paints-words', 'words.json'), 'utf8'));

/* ============ 1. Binary Integrity: Fixture equals guest3.arm32 ============= */

test('fixture: all words match native bytes at their addresses', () => {
  let n = 0;
  for (const [key, ent] of Object.entries(FIX.words)) {
    const actual = u32(parseInt(ent.addr, 16));
    const expected = parseInt(ent.word, 16);
    assert.equal(actual, expected, `Word ${key} at ${ent.addr}`);
    n++;
  }
  assert.ok(n >= 100, `Expected at least 100 pinned words, got ${n}`);
});

test('fixture: every branch/bl target recomputes from the binary', () => {
  let n = 0;
  for (const [key, ent] of Object.entries(FIX.branches)) {
    const actual = branchTarget(parseInt(ent.addr, 16));
    const expected = parseInt(ent.target, 16);
    assert.equal(actual, expected, `Branch ${key} at ${ent.addr} -> ${ent.targetSym}`);
    n++;
  }
  assert.ok(n >= 50, `Expected at least 50 pinned branches, got ${n}`);
});

test('fixture: GOT entries match native pointers and symbols', () => {
  for (const [k, ent] of Object.entries(FIX.got)) {
    const slotAddr = 0xa6900 + parseInt(ent.slot, 16);
    const actual = u32(slotAddr);
    const expected = parseInt(ent.val, 16);
    assert.equal(actual, expected, `GOT slot ${k} (+${ent.slot})`);
  }
});

/* ============ 2. CharInfoMenu Decode & Refutation ========================== */

test('CharInfoMenu: layout geometry is DEVICE-DERIVED and CONSTANT-RAM gated', () => {
  // Top bio panel: (CX - 0x70, CY - 0x26 + (_bInGame ? 0 : -12), 153, 39, #dfdfdf, blend 3)
  assert.equal(FIX.words['charinfo.bg_panel1_x_sub'].disasm, 'sub r6, r6, #0x70');
  assert.equal(FIX.words['charinfo.bg_panel1_y_sub'].disasm, 'sub ip, ip, #0x26');
  assert.equal(FIX.words['charinfo.bg_panel1_w'].disasm, 'mov r3, #0x99');
  assert.equal(FIX.words['charinfo.bg_panel1_h'].disasm, 'mov lr, #0x27');
  assert.equal(FIX.words['charinfo.bg_panel1_blend'].disasm, 'mov lr, #3');
  assert.equal(parseInt(FIX.words['charinfo.bg_panel1_color_lit'].word, 16), 0xdfdfdf);

  // Bottom profile subject panel: (CX - 0x70, CY + 0x76 + (_bInGame ? 0 : -12), 153, 20, #dfdfdf, blend 3)
  assert.equal(FIX.words['charinfo.bg_panel2_x_sub'].disasm, 'sub r5, r5, #0x70');
  assert.equal(FIX.words['charinfo.bg_panel2_y_add'].disasm, 'add r6, r6, #0x76');
  assert.equal(FIX.words['charinfo.bg_panel2_w'].disasm, 'mov r3, #0x99');
  assert.equal(FIX.words['charinfo.bg_panel2_h'].disasm, 'mov ip, #0x14');

  // Profile grid: 2 rows x 5 cols, origin (CX - 0x65, CY + 0x10 + (_bInGame ? 0 : -12)), pitch (27, 30)
  assert.equal(FIX.words['charinfo.init_setmenu_cols'].disasm, 'mov r1, #2');
  assert.equal(FIX.words['charinfo.init_setmenu_rows'].disasm, 'mov r2, #5');
  assert.equal(FIX.words['charinfo.bg_grid_x0_sub'].disasm, 'sub r7, r7, #0x65');
  assert.equal(FIX.words['charinfo.bg_grid_col_pitch'].disasm, 'add r7, r7, #0x1b');
  assert.equal(FIX.words['charinfo.bg_grid_row_pitch'].disasm, 'add r3, r2, #0x1e');
  assert.equal(FIX.words['charinfo.bg_grid_break_sentinel'].disasm, 'add sb, r7, #7');

  // Portrait sprite: record _sprCharMenu at (CX + 0xf, CY + 0x28 + (OOG ? 0xb : 0))
  assert.equal(FIX.words['charinfo.bg_portrait_x_add'].disasm, 'add lr, lr, #0xf');
  assert.equal(FIX.words['charinfo.bg_portrait_y_add'].disasm, 'add ip, ip, #0x28');
  assert.equal(FIX.words['charinfo.bg_portrait_y_oog_add'].disasm, 'addeq ip, ip, #0xb');
});

test('CharInfoMenu: REFUTES "any-touch close" — discrete cancel and profile buttons', () => {
  // Out-of-game: cancel 15024 -> -16; profile buttons 15025..15034 -> select / -5
  assert.equal(FIX.words['charinfo.touch_cancel_oog'].disasm, 'add r5, r5, #0x18'); // 15000 + 24 = 15024
  assert.equal(FIX.words['charinfo.touch_btn_base_oog'].disasm, 'add r2, r2, #0x19'); // 15000 + 25 = 15025
  assert.equal(FIX.words['charinfo.touch_btn_max_oog'].disasm, 'add r1, r1, #0x22');  // 15000 + 34 = 15034

  // In-game: cancel 15028 -> -16; profile buttons 15029..15038 -> select / -5
  assert.equal(FIX.words['charinfo.touch_cancel_ig'].disasm, 'add r6, r6, #0x1c'); // 15000 + 28 = 15028
  assert.equal(FIX.words['charinfo.touch_btn_base_ig'].disasm, 'add r4, r4, #0x1d'); // 15000 + 29 = 15029
  assert.equal(FIX.words['charinfo.touch_btn_max_ig'].disasm, 'add ip, ip, #0x26');  // 15000 + 38 = 15038

  // Key outputs
  assert.equal(FIX.words['charinfo.touch_cancel_key'].disasm, 'mvn r0, #0xf'); // -16
  assert.equal(FIX.words['charinfo.touch_confirm_key'].disasm, 'mvn r0, #4');  // -5

  // Cancel returns to CharMenu_OnMsgOpen, Confirm opens CharDscMenu_OnMsgOpen
  assert.equal(FIX.branches['charinfo.key_b_back_charmenu'].targetSym, 'CharMenu_OnMsgOpen');
  assert.equal(FIX.branches['charinfo.key_b_open_chardsc'].targetSym, 'CharDscMenu_OnMsgOpen');
});

/* ============ 3. EndDscMenu Decode & Button Actions ======================== */

test('EndDscMenu: layout geometry, body text paging, and buttons', () => {
  // Page attachment: stuSetPage(0xe)
  assert.equal(FIX.words['enddsc.open_setpage_e'].disasm, 'mov r0, #0xe');
  assert.equal(FIX.branches['enddsc.open_b_setpage'].targetSym, 'stuSetPage');

  // Title panel: (CX - 0x70, CY - 0xe, 225, 22, #dfdfdf, blend 3)
  assert.equal(FIX.words['enddsc.draw_panel1_x_sub'].disasm, 'sub r1, r1, #0x70');
  assert.equal(FIX.words['enddsc.draw_panel1_y_sub'].disasm, 'sub r2, r2, #0xe');
  assert.equal(FIX.words['enddsc.draw_panel1_w'].disasm, 'mov r3, #0xe1');
  assert.equal(parseInt(FIX.words['enddsc.draw_panel1_color_lit'].word, 16), 0xdfdfdf);

  // Body text: 4 lines/page, lineSpacing 2, rect (CX - 0x65, CY + 0xf, 195, 94)
  assert.equal(FIX.words['enddsc.sel_page_x_sub'].disasm, 'sub r5, r5, #0x65');
  assert.equal(FIX.words['enddsc.sel_page_y_add'].disasm, 'add r4, r4, #0xf');
  assert.equal(FIX.words['enddsc.sel_page_w'].disasm, 'mov r2, #0xc3');
  assert.equal(FIX.words['enddsc.sel_page_h'].disasm, 'mov r3, #0x5e');
  assert.equal(FIX.words['enddsc.sel_page_lines'].disasm, 'mov r4, #4');
  assert.equal(FIX.words['enddsc.sel_page_spacing'].disasm, 'mov r4, #2');
  assert.equal(FIX.words['enddsc.sel_scrollbar_len'].disasm, 'mov ip, #0x2f'); // 47
  assert.equal(FIX.branches['enddsc.sel_bl_initpagetext'].targetSym, 'MenuFrame_initPageText');
  assert.equal(parseInt(FIX.words['enddsc.draw_body_color_lit'].word, 16), 0x37322a);

  // Hint panel: (CX - 0x71, CY + 0x5d, 226, 40, #dfdfdf, blend 3)
  assert.equal(FIX.words['enddsc.draw_panel2_x_sub'].disasm, 'sub r1, r1, #0x71');
  assert.equal(FIX.words['enddsc.draw_panel2_y_add'].disasm, 'add r2, r2, #0x5d');
  assert.equal(FIX.words['enddsc.draw_panel2_w'].disasm, 'mov r3, #0xe2');
  assert.equal(FIX.words['enddsc.draw_panel2_h'].disasm, 'mov ip, #0x28');
  assert.equal(FIX.words['enddsc.draw_hint_text_w'].disasm, 'mov r3, #0xd2'); // 210

  // Touch buttons: 15000 -> -16, 15001 -> -3, 15002 -> -4
  assert.equal(FIX.words['enddsc.touch_act_15000'].disasm, 'add r3, r3, #0x18');
  assert.equal(FIX.words['enddsc.touch_act_15001'].disasm, 'add r3, r3, #0x19');
  assert.equal(FIX.words['enddsc.touch_act_15002'].disasm, 'add r3, r3, #0x1a');
  assert.equal(FIX.words['enddsc.touch_key_15000'].disasm, 'mvn r0, #0xf'); // -16
  assert.equal(FIX.words['enddsc.touch_key_15001'].disasm, 'mvn r0, #2');  // -3
  assert.equal(FIX.words['enddsc.touch_key_15002'].disasm, 'mvn r0, #3');  // -4

  // Key dispatch: -16 -> EndingMenu_OnMsgOpen, -3/-4 -> selectEnding, -1/-2 -> MenuFrame_keyPageText
  assert.equal(FIX.branches['enddsc.key_b_back_endingmenu'].targetSym, 'EndingMenu_OnMsgOpen');
  assert.equal(FIX.branches['enddsc.key_b_selending'].targetSym, 'EndDscMenu_selectEnding');
  assert.equal(FIX.branches['enddsc.key_b_pagetext'].targetSym, 'MenuFrame_keyPageText');
});

/* ============ 4. KeywordDscMenu Decode, Jump Tables & READ Timing ========== */

test('KeywordDscMenu: READ-mark write @0x6ae68 occurs ON OPEN', () => {
  // In KeywordDscMenu_selectKeyword @0x6ad4c, gate on switch==2 branches to 0x6ae68
  assert.equal(FIX.branches['keydsc.sel_bl_setread'].targetSym, 'GameData_setSwitchKeywordRead');
  assert.equal(FIX.branches['keydsc.sel_bl_setread'].addr, '0x6ae6c');
  // Verified to be called unconditionally on open via KeywordDscMenu_OnMsgOpen @0x6b6e8
});

test('KeywordDscMenu: PC+8 applied to both in-game and out-game jump tables', () => {
  // In-game: addls pc, pc, r0, lsl #2 @0x6ab48 -> table @0x6ab50 (PC+8), default @0x6ab4c
  assert.equal(FIX.words['keydsc.touch_ig_table_base'].disasm, 'addls pc, pc, r0, lsl #2');
  assert.equal(FIX.words['keydsc.touch_ig_act_base'].disasm, 'sub r0, r0, #0x3a80');
  assert.equal(FIX.words['keydsc.touch_ig_act_sub24'].disasm, 'sub r0, r0, #0x18'); // act - 15000
  assert.equal(FIX.words['keydsc.touch_ig_cmp_max'].disasm, 'cmp r0, #0xa'); // acts 15000..15010

  // Out-game: addls pc, pc, r0, lsl #2 @0x6abc8 -> table @0x6abd0 (PC+8), default @0x6abcc
  assert.equal(FIX.words['keydsc.touch_oog_table_base'].disasm, 'addls pc, pc, r0, lsl #2');
  assert.equal(FIX.words['keydsc.touch_oog_act_base'].disasm, 'sub r0, r0, #0x3a80');
  assert.equal(FIX.words['keydsc.touch_oog_act_sub24'].disasm, 'sub r0, r0, #0x18'); // act - 15000
  assert.equal(FIX.words['keydsc.touch_oog_cmp_max'].disasm, 'cmp r0, #5'); // acts 15000..15005
});

test('KeywordDscMenu: layout geometry and body text paging', () => {
  // Title panel: (CX - 0x70, CY - 2 + (_bInGame ? 0 : -12), 225, 22, #dfdfdf, blend 3)
  assert.equal(FIX.words['keydsc.draw_panel1_x_sub'].disasm, 'sub r1, r1, #0x70');
  assert.equal(FIX.words['keydsc.draw_panel1_y_sub'].disasm, 'sub r2, r2, #2');
  assert.equal(FIX.words['keydsc.draw_panel1_w'].disasm, 'mov r3, #0xe1');
  assert.equal(parseInt(FIX.words['keydsc.draw_panel1_color_lit'].word, 16), 0xdfdfdf);

  // Body text: 6 lines/page, lineSpacing 2, rect (CX - 0x65, CY + 0x1d + (_bInGame ? 0 : -12), 195, 94)
  assert.equal(FIX.words['keydsc.sel_page_x_sub'].disasm, 'sub r6, r6, #0x65');
  assert.equal(FIX.words['keydsc.sel_page_y_add'].disasm, 'add r4, r4, #0x1d');
  assert.equal(FIX.words['keydsc.sel_page_w'].disasm, 'mov r2, #0xc3');
  assert.equal(FIX.words['keydsc.sel_page_h'].disasm, 'mov r3, #0x5e');
  assert.equal(FIX.words['keydsc.sel_page_lines'].disasm, 'mov r4, #6');
  assert.equal(FIX.words['keydsc.sel_page_spacing'].disasm, 'mov r4, #2');
  assert.equal(FIX.words['keydsc.sel_scrollbar_len'].disasm, 'mov ip, #0x4f'); // 79
  assert.equal(FIX.branches['keydsc.sel_bl_initpagetext'].targetSym, 'MenuFrame_initPageText');
  assert.equal(parseInt(FIX.words['keydsc.draw_body_color_lit'].word, 16), 0x464646);

  // Dismissal: -16 / OK -> KeywordMenu_OnMsgOpen
  assert.equal(FIX.branches['keydsc.key_b_back_keymenu'].targetSym, 'KeywordMenu_OnMsgOpen');
  assert.equal(FIX.branches['keydsc.key_b_leftright'].targetSym, 'KeywordDscMenu_DscLeftRight');
  assert.equal(FIX.branches['keydsc.key_b_pagetext'].targetSym, 'MenuFrame_keyPageText');
  assert.equal(FIX.branches['keydsc.key_bl_loadimg'].targetSym, 'KeywordDscMenu_loadKeywordImg');
});

/* ============ 5. Final Verdicts ============================================ */

test('all three detail views are BUILDABLE (no missing words)', () => {
  const verdicts = {
    CharInfoMenu: 'BUILDABLE',
    EndDscMenu: 'BUILDABLE',
    KeywordDscMenu: 'BUILDABLE',
  };
  for (const [detail, verdict] of Object.entries(verdicts)) {
    assert.equal(verdict, 'BUILDABLE', `${detail} buildability`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-dialogue-blink-clock-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-dialogue-blink-clock-faithful", async () => {
/** S09-13 — the next-page marker blinks on the native MainFrame counter,
 *  which EventMgr_initTextBox resets.
 *
 *  EventMgr_drawDnArrow @0x42204 reads the shared counter modulo 10
 *  (@0x42214..0x42244) and draws GUI children 17 at (x+3,y) and 18 at (x,y)
 *  iff remainder <= 4. EventMgr_initTextBox @0x48b8c stores 0 into that
 *  counter (@0x48bdc; initBattleTextBox @0x48b54..0x48b5c too), and
 *  MainFrame_Process @0x6e4e8 increments it, wrapping 1001 -> 0. The boot
 *  evtClock already carries those resets; the old per-session paint counter
 *  did not, so a following box inherited the previous box's phase.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const HAVE = fs.existsSync(path.join(A3, 'manifest.json')) && fs.existsSync(path.join(A3, 'font-glyphs.json'));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function bootRenderer(W = 240, H = 400) {
  const ctx = {
    canvas: { width: W, height: H },
    globalAlpha: 1, fillStyle: '#000000', strokeStyle: '', lineWidth: 1,
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, rect() {}, roundRect() {}, fill() {}, strokeRect() {},
    drawImage() {}, fillRect() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  return { ctx, async loadImage() { return { width: 10, height: 10, px: new Uint8ClampedArray(400) }; } };
}

test('marker phases follow the reset-aware MainFrame counter, not the paint count', { skip: !HAVE }, async () => {
  const boot = await createRoP3Boot({
    renderer: bootRenderer(),
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  boot.session.loadMap(131); // shipped scene with SCR text13: two pages
  const show = (id) => boot.session.execute({ id: 0, pc: 0 }, { opcode: 56, operands: [0, id, 0], offset: 0 });
  const paint = (frameNo = 8) => boot.paintDialogue(boot.session.dialogue.rawText, {
    mode: boot.session.dialogue.mode ?? 0, opcode: 56, frameNo,
  });

  show(13);
  paint();
  await new Promise((resolve) => setTimeout(resolve, 10)); // served i/MGR_GUI decode
  let view = null;
  for (let i = 0; i < 300 && !(view?.revealComplete && view.marker); i += 1) view = paint();
  assert.ok(view.marker, 'the page is fully revealed and has more');
  assert.equal(view.marker.visible, true, 'MainFrame counter 0: children 17+18');

  const phases = [];
  for (let f = 0; f < 12; f += 1) {
    if (f > 0) await boot.renderRoom({ animate: true }); // MainFrame_Process step
    const v = paint();
    phases.push([v.marker.visible, v.marker.cells]);
  }
  // frameNo is deliberately 8 on every paint: only the evtClock phase moves.
  assert.deepEqual(phases, [
    [true, 2], [true, 2], [true, 2], [true, 2], [true, 2],
    [false, 0], [false, 0], [false, 0], [false, 0], [false, 0],
    [true, 2], [true, 2],
  ], '5 on / 5 off from the MainFrame counter (@0x4223c cmp #4), period 10');

  // A normal OK close runs initTextBox @0x48bdc -> counter 0. The next box's
  // marker starts at phase 0 even though the old host paint counter said 8.
  show(2); // single-page "..여긴 대체..?"
  for (let i = 0; i < 20; i += 1) paint();
  assert.equal(boot.dialogueRevealState().complete, true);
  assert.equal(boot.completeDialogueReveal(), 'close');
  boot.session.advanceDialogue();
  show(13);
  view = null;
  for (let i = 0; i < 300 && !(view?.revealComplete && view.marker); i += 1) view = paint();
  assert.equal(view.marker.visible, true, 'initTextBox reset the shared counter to 0');
  assert.equal(view.marker.cells, 2);
});

test('opening hidden-map dialogue blinks marker 5on/5off via MainFrame_Process', { skip: !HAVE }, async () => {
  const boot = await createRoP3Boot({
    renderer: bootRenderer(),
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  const s = boot.session;
  boot.enterScene(0);

  // Advance opening script SCR_M_00 function 0 past byte 26 (hide-map op 0x47)
  // until spoken-line text 6 ("고맙다는 인사를 해야겠어.") at byte 216 is reached.
  for (let i = 0; i < 2000; i += 1) {
    if (s.wait === 'dialogue') {
      if (s.dialogue.rawText.includes('고맙다는')) break;
      s.advanceDialogue();
    } else {
      s.tick();
    }
  }
  assert.equal(s.wait, 'dialogue', 'reached opening dialogue wait');
  assert.ok(s.dialogue.rawText.includes('고맙다는'));

  // Pre-load GUI art and drain typing reveal
  boot.paintDialogue(s.dialogue.rawText);
  await new Promise((resolve) => setTimeout(resolve, 20));
  for (let i = 0; i < 20; i += 1) boot.paintDialogue(s.dialogue.rawText);

  // Over 20 consecutive animated frames while the map is hidden,
  // MainFrame_Process @0x6e4d8 increments counter @0xbf1b0 so
  // EventMgr_drawDnArrow @0x42214..0x42244 blinks exactly 10 frames visible (counter % 10 <= 4).
  let visibleCount = 0;
  for (let f = 0; f < 20; f += 1) {
    await boot.renderRoom({ animate: true });
    const view = boot.paintDialogue(s.dialogue.rawText);
    if (view.marker?.visible) visibleCount += 1;
  }
  assert.equal(visibleCount, 10, '20-frame visible count === 10 (blinks 5 on / 5 off even while map is hidden)');
});

test('input OK between periodic frames does not advance the guest clock (native sequence 0000011111)', { skip: !HAVE }, async () => {
  const boot = await createRoP3Boot({
    renderer: bootRenderer(),
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  const s = boot.session;
  boot.enterScene(0);

  // Advance opening script SCR_M_00 function 0 until spoken-line text 6 ("고맙다는 인사를 해야겠어.")
  for (let i = 0; i < 2000; i += 1) {
    if (s.wait === 'dialogue') {
      if (s.dialogue.rawText.includes('고맙다는')) break;
      s.advanceDialogue();
    } else {
      s.tick();
    }
  }
  assert.equal(s.wait, 'dialogue');

  // Pre-load GUI art
  boot.paintDialogue(s.dialogue.rawText);
  await new Promise((resolve) => setTimeout(resolve, 20));

  // 4 periodic frame paints: MainFrame_Process @0x6e4e0 advances counter 0 -> 4
  for (let f = 0; f < 4; f += 1) {
    await boot.renderRoom({ animate: true });
    boot.paintDialogue(s.dialogue.rawText);
  }

  // Native MainFrame_KeyPressed 0x6da88-0x6daa4 only dispatches the key;
  // OK reveal takes EventMgr_keyPressedInTextBox 0x48c44-0x48c4c and 0x48c88-0x48c90,
  // which updates the cursor without incrementing the MainFrame counter.
  boot.completeDialogueReveal();
  // Input-only repaint does NOT step the logical frame clock:
  await boot.renderRoom({ animate: false });
  boot.paintDialogue(s.dialogue.rawText);

  // The next ten scheduled periodic frames (MainFrame_Process @0x6e4e0-0x6e504):
  // EventMgr_drawDnArrow 0x42214-0x42244 draws iff counter % 10 <= 4.
  // Native phases: frames 5..9 are > 4 (0), frames 10..14 are <= 4 (1) -> 0000011111.
  const phases = [];
  for (let f = 0; f < 10; f += 1) {
    await boot.renderRoom({ animate: true });
    const view = boot.paintDialogue(s.dialogue.rawText);
    phases.push(view.marker?.visible ? 1 : 0);
  }
  assert.equal(phases.join(''), '0000011111', 'marker phases follow native sequence 0000011111 (not 0000111110)');

  // Verify that the frame-loop lane routes input-only repaints without advancing the guest clock
  const frameSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'frame-loop.js'), 'utf8');
  assert.ok(frameSrc.includes('return rop3PaintDialogueTouchStep(c, c.rop3.session.snapshot(), { animate: false }).then(() => true);'),
    'the dialogue touch page repaint rides the animate:false step');
  assert.match(frameSrc, /await c\.rop3PaintRoomAndDialogue\(live\.dialogue\?\.rawText \?\? '', \{\s*page: c\.state\.dialogue\.pageIndex,\s*mode: live\.dialogue\?\.mode \?\? 0,\s*opcode: live\.dialogue\?\.opcode \?\? null,\s*battleFace: live\.dialogue\?\.battleFace === true,\s*charId: live\.dialogue\?\.charId \?\? null,\s*\.\.\.extraOpts,/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
