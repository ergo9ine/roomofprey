// Consolidated unit suite (6 source files): tests/unit/platform/platform-shell-host.test.js
import { describe as __suiteDescribe } from 'node:test';
import { isChoiceSoftkeyPoint, isSkipSoftkeyPoint } from '../../../src/packs/rop1/domain/native-choice-state.js';
import { OpeningSession } from '../../../src/platform/classic/opening.js';
import { parseGameSelection, ROP3_PACK, SERIES_PACKS } from '../../../src/game/registry.js';
import { SERIES_LIST } from '../../../src/game/series-list.js';
import { CHECKPOINT_VERSION, GameSession } from '../../../src/packs/rop1/application/vm.js';
import { encodeItemSave, ITEM_SAVE_BYTES, ROP3_SAVED_LANES, RUN_SAVE_FIELDS } from '../../../src/packs/rop3/domain/saves.js';
import { RoP3GameSession } from '../../../src/packs/rop3/application/vm.js';
import { createRoP3HostAdapters } from '../../../src/packs/rop3/presentation/ui/index.js';
import { createRoP3SelectAdapter } from '../../../src/packs/rop3/presentation/ui/select.js';
import { loadRoP4Profile, ROP4_SAVED_LANES, saveRoP4Profile } from '../../../src/packs/rop4/application/save.js';
import { RoP4GameSession } from '../../../src/packs/rop4/application/vm.js';
import { layoutRoP4Dialogue } from '../../../src/packs/rop4/presentation/render/dialogue.js';
import { callSeam } from '../../../src/platform/shell/surface-contract.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { hitTestHudBottom } from '../../../src/platform/classic/native-hud.js';
import { bgmKeyForSnapshot, centerLaidOutPage, createGate, dialogueLayout, exactIconAdvances } from '../../../src/platform/classic/scene.js';
import { layoutText } from '../../../src/platform/classic/text.js';
import { viewportGeometry } from '../../../src/platform/classic/viewport.js';
import { FRAME_ASPECT, FRAME_STAGE_PADDING_PX, frameSizeForViewport, INSPECT_FRAME_MAX_WIDTH_PX } from '../../../src/ui/frame-shell.js';
import { comingSoonMessage, describeSeriesEntry, isCanonicalGameParam, LAST_GAME_KEY, mountComingSoon, mountSeriesSelector, nextFocusIndex, readLastGame, seriesIdFromKey, seriesRowHref, shouldShowFrontDoor, unmountSeriesSelector, writeLastGame } from '../../../src/ui/game-select.js';
import { createHostShell, eventLogicalPoint, isPlainEscapeKey } from '../../../src/platform/shell/host-shell.js';
import { navigateToPackSelector } from '../../../src/runtime/shell.js';
import { bootPack1 } from '../../../src/packs/rop1/index.js';
import { createAudioGuard, createAudioOwner, isAutoplayBlockError, mediaErrorOf } from '../../../src/packs/rop1/adapters/audio.js';
import { boundaryMessage } from '../../../src/packs/rop1/adapters/chrome-frame.js';
import { choiceTapRow } from '../../../src/packs/rop1/adapters/choice-terminal.js';
import { advanceRevealOnce, createPaintOwner, createPortraitTracker, flatPageItems, keywordSubject, showOriginFor, slicePageForReveal } from '../../../src/packs/rop1/adapters/dialogue-reveal.js';
import { backGestureDecision, GHOST_CLICK_SLOP_PX, GHOST_CLICK_WINDOW_MS, shouldSwallowGhostClick } from '../../../src/packs/rop1/adapters/input-router.js';
import { clampTouchToFrame, isLeftSoftkeyPoint, KEYWORD_HEADING, NATIVE_EFFECT_HANDLES } from '../../../src/packs/rop1/adapters/state.js';
import { eventLogicalPoint as rop1EventLogicalPoint, eventZoneTapDecision, shouldPauseTimerOnConfirm, skipEntryAllows } from '../../../src/packs/rop1/adapters/world-input.js';
import assert from 'node:assert/strict';
import fs, { existsSync, readFileSync } from 'node:fs';
import path, { dirname, join } from 'node:path';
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

// --- tests/app-boot.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("app-boot", async () => {
/** Actual app boot through title-ready startup (live boot failure guard).
 *
 * The other host unit tests import the Pack-1 host lanes with boot fetch
 * parked forever, so module-level ReferenceErrors inside boot() went unnoticed
 * (INITIAL_BG_RESOLUTION reached production). This test executes the
 * real boot with real asset files and lightweight DOM/canvas/fetch
 * stubs through title-ready: start button enabled with the title
 * status, all six boot JSON resources fetched. It fails on the current
 * host if boot throws anywhere (start stays disabled, status shows the
 * error) and passes after the fix — not a text-contains assertion.
 * The wait pumps the frame loop through the unconditional startup splash
 * (counter 0..51 at the nominal cadence) to the automatic title handoff.
 */

const root = fileURLToPath(new URL('../', __TESTS_URL));

class FakeContext {
  constructor() {
    this.calls = [];
    this.fillStyle = '';
    this.strokeStyle = '';
    this.globalAlpha = 1;
    this.lineWidth = 1;
    this.textAlign = '';
    this.font = '';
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
  getImageData(x, y, w, h) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }
  createImageData(w, h) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
  }
  setAttribute() {}
  append(...nodes) {
    for (const node of nodes) {
      if (node === null || node === undefined) continue;
      node.parentNode = this;
      this.children.push(node);
    }
  }
  removeChild(child) {
    const at = this.children.indexOf(child);
    if (at === -1) throw new Error('NotFoundError');
    this.children.splice(at, 1);
    child.parentNode = null;
    return child;
  }
  replaceChildren(...nodes) {
    for (const child of [...this.children]) this.removeChild(child);
    this.append(...nodes);
  }
  // Real DOM remove() semantics: removes THIS element, ignores arguments.
  remove(..._ignored) {
    if (this.parentNode) this.parentNode.removeChild(this);
  }
  addEventListener(kind, fn) { this.listeners.set(kind, fn); }
  click() { this.listeners.get('click')?.(); }
  get firstChild() { return this.children.length > 0 ? this.children[0] : null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 240;
    this.height = 400;
    this.context2d = new FakeContext();
  }
  getContext() { return this.context2d; }
}

function installBootStubs() {
  const elements = new Map();
  const canvas = new FakeCanvas();
  const doc = {
    getElementById: (id) => {
      if (id === 'game') return canvas;
      if (!elements.has(id)) elements.set(id, new FakeElement(id));
      return elements.get(id);
    },
    createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
    createTextNode: (text) => ({ text, parentNode: null }),
    addEventListener() {},
    hidden: false,
    exitFullscreen: () => Promise.resolve(),
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve() },
  };
  const store = new Map();
  const requested = [];
  const rafCallbacks = [];
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = doc;
  globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
  globalThis.fetch = async (url) => {
    const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
    requested.push(pathname);
    const local = path.join(root, 'public', pathname.replace(/^\/+/, ''));
    let data;
    try {
      data = fs.readFileSync(local);
    } catch {
      return { ok: false, status: 404 };
    }
    return {
      ok: true,
      status: 200,
      json: async () => JSON.parse(data.toString('utf-8')),
      arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    };
  };
  globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
  globalThis.Image = class {
    constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
    set src(_value) { queueMicrotask(() => this.onload?.()); }
  };
  globalThis.Audio = class {
    constructor() { this.loop = false; }
    pause() {}
    play() { return Promise.resolve(); }
  };
  return { canvas, elements, requested, rafCallbacks };
}

async function waitForBoot(elements, rafCallbacks, timeoutMs = 15000) {
  const startBtn = elements.get('btn-start');
  const statusEl = elements.get('status');
  const start = Date.now();
  // The unconditional startup splash owns the screen before the title:
  // pump the collected frame callbacks at the nominal 50ms cadence so the
  // splash counter (0..51) advances to its accepted handoff here, exactly
  // as the browser frame loop drives it in production.
  let now = 1000;
  for (;;) {
    const pending = rafCallbacks.splice(0, rafCallbacks.length);
    now += 50;
    for (const cb of pending) cb(now);
    await new Promise((done) => setTimeout(done, 0));
    if (startBtn && startBtn.disabled === false) return { statusEl };
    if (statusEl && typeof statusEl.textContent === 'string' && statusEl.textContent.startsWith('오류')) {
      throw new Error(`boot failed in app: ${statusEl.textContent}`);
    }
    if (Date.now() - start > timeoutMs) {
      throw new Error(`boot did not reach title-ready (status: ${statusEl?.textContent})`);
    }
  }
}

test('actual boot reaches title-ready startup', async () => {
  const { elements, requested, rafCallbacks } = installBootStubs();
  const host = await bootPack1(); // boots the canonical Pack-1 host stack
  await waitForBoot(elements, rafCallbacks);
  const startBtn = elements.get('btn-start');
  assert.equal(startBtn.disabled, false); // boot completed: start enabled
  // S06-V02/S15-01/S17-01: the splash handoff writes no #status sentence
  // in pack 1 (HandsOnFrame_Finalize 0x49098 is silent); title-ready is
  // the enabled start button above, not a status line.
  // All six real boot JSON resources were fetched over the page base.
  for (const name of ['manifest.json', 'sprites.json', 'maps.json', 'font.json', 'catalogs.json', 'linked-text.json']) {
    assert.ok(
      requested.includes(`/assets/${name}`),
      `boot fetched /assets/${name} (requested: ${requested.filter((p) => p.endsWith('.json')).join(', ')})`,
    );
  }
  // Title frame loop was scheduled (frames driven by the host, not auto-run here).
  assert.ok(rafCallbacks.length >= 1);
  host.dispose();
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/app-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("app-host", async () => {
/** App-host disciplines: stale request cancellation, audio keys, page flow. */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const font = createBitmapFont(JSON.parse(fs.readFileSync(new URL('../public/assets/font.json', __TESTS_URL), 'utf8')));
const imageById = new Map(manifest.images.map((image) => [image.id, image]));
const rpt1 = manifest.records.find((r) => r.name === 'c/RPT1');
const iconWidths = exactIconAdvances(rpt1.imageIds.slice(0, 9).map((id) => imageById.get(id).width));
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const record = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (record) {
    const first = imageById.get(record.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}
const freshSession = (overrides = {}) => {
  const session = new OpeningSession({ mapsJson, spritesJson, imageDimensions, ...overrides });
  session.startNewGame();
  return session;
};

test('stale enterMap/status commits are rejected after title/game switches', async () => {
  const gate = createGate();
  const committed = [];
  const slowEnter = async (token, label, ms) => {
    await new Promise((done) => setTimeout(done, ms));
    if (!gate.isCurrent(token)) return 'dropped';
    committed.push(label);
    return 'committed';
  };
  const first = gate.issue(); // game enter starts loading
  const work = slowEnter(first, 'game-status', 20);
  gate.issue(); // user hits title before the game load resolves
  assert.equal(await work, 'dropped');
  assert.deepEqual(committed, []);
  const live = gate.issue();
  assert.equal(await slowEnter(live, 'title-status', 0), 'committed');
  assert.deepEqual(committed, ['title-status']);
});

test('same BGM key twice means no restart; stop key pauses', () => {
  const played = [];
  let playing = null;
  const ensureTrack = (key, muted) => {
    if (muted) return;
    if (key === playing) return; // no per-click restart
    playing = key;
    played.push(key);
  };
  const snap = { bgm: { id: 7, enabled: 1 } };
  ensureTrack(bgmKeyForSnapshot(snap), false);
  ensureTrack(bgmKeyForSnapshot(snap), false);
  ensureTrack(bgmKeyForSnapshot(snap), false);
  assert.deepEqual(played, ['bgm:7']);
  ensureTrack(bgmKeyForSnapshot({ bgm: { id: 7, enabled: 0 } }), false);
  assert.deepEqual(played, ['bgm:7', 'stop']);
  ensureTrack(bgmKeyForSnapshot(snap), true);
  assert.deepEqual(played, ['bgm:7', 'stop']); // muted: nothing requested
});

test('dialogue pages complete before advanceDialogue; nothing auto-advances', () => {
  const session = freshSession();
  let guard = 0;
  let dialogueCount = 0;
  while (session.snapshot().status === 'waiting' && guard < 5000) {
    guard += 1;
    const snap = session.snapshot();
    if (snap.mapId !== 105) break; // map-105 scope done: transition reached honestly
    if (snap.wait === 'dialogue') {
      dialogueCount += 1;
      const layout = dialogueLayout(snap, snap.effectSprite !== null);
      const laidOut = layoutText(snap.dialogue.rawText, {
        font, width: layout.wrapWidth, maxLines: layout.maxLines,
        lineHeight: layout.lineHeight, align: 'left', iconAdvance: iconWidths,
      });
      // Centered boxes shift via the scene-owned center adapter.
      const pages = layout.align === 'center'
        ? laidOut.pages.map((page) => centerLaidOutPage(page, layout.wrapWidth))
        : laidOut.pages;
      // Host turns every page BEFORE a single advanceDialogue call.
      assert.ok(pages.length >= 1);
      for (const page of pages) {
        assert.ok(page.lines.length >= 1 && page.lines.length <= layout.maxLines);
        assert.equal(session.snapshot().wait, 'dialogue'); // still waiting: no auto-advance
      }
      session.advanceDialogue();
    } else if (snap.wait === 'delay' || snap.wait === 'image' || snap.wait === 'scene'
      || snap.wait === 'camera' || snap.wait === 'switch') {
      session.tick();
    } else if (snap.wait === 'animation') {
      session.didRender();
      session.tick();
    } else if (snap.wait === 'fade' || snap.wait === 'popup') {
      break; // beyond map-105 scope for this host-flow test
    } else {
      break;
    }
  }
  assert.ok([105, 106].includes(session.snapshot().mapId)); // 105 played; 106 entered honestly
  assert.ok(dialogueCount >= 10); // function 1 holds 6x op37 + 4x op34
  // Genuine multi-page flow on a long real map-105 string (id 6, doubled).
  const longLayout = dialogueLayout({ dialogue: { mode: 0, profileId: 10 } }, false);
  const longText = mapsJson.maps.find((m) => m.id === 105).strings.entries.find((e) => e.id === 6).text;
  const longPages = layoutText(`${longText};${longText}`, {
    font, width: longLayout.wrapWidth, maxLines: longLayout.maxLines, iconAdvance: iconWidths,
  });
  assert.ok(longPages.pages.length > 1);
});

test('cancelled frames never advance the session animation', () => {
  const session = freshSession();
  const gate = createGate();
  const token = gate.issue();
  gate.issue(); // screen changed: the pending paint is cancelled
  const before = session.snapshot().effectSprite;
  // Host discipline: didRender only on painted + current frames.
  const painted = false;
  if (painted && gate.isCurrent(token)) session.didRender();
  assert.deepEqual(session.snapshot().effectSprite, before);
});

// ---- App-host helpers (the real Pack-1 host lanes; pure seams, no DOM). ----

const app = {
  advanceRevealOnce,
  boundaryMessage,
  createAudioGuard,
  createAudioOwner,
  createPaintOwner,
  createPortraitTracker,
  flatPageItems,
  isAutoplayBlockError,
  KEYWORD_HEADING,
  keywordSubject,
  mediaErrorOf,
  NATIVE_EFFECT_HANDLES,
  showOriginFor,
  slicePageForReveal,
};

test('boot token discipline: issued tokens are current, 0/unissued never are', () => {
  const gate = createGate();
  assert.equal(gate.isCurrent(0), false); // unissued boot token is never current
  assert.equal(gate.isCurrent(9999), false);
  const first = gate.issue(); // boot issues the first request
  assert.ok(first > 0);
  assert.equal(gate.isCurrent(first), true);
});

test('paint owner: old completion never clears a newer busy flag', async () => {
  const owner = app.createPaintOwner();
  assert.equal(owner.busy(), false);
  assert.equal(owner.begin(1), true);
  assert.equal(owner.busy(), true);
  assert.equal(owner.begin(2), false); // second paint/input-turn refused while busy
  assert.equal(owner.finish(1), true);
  assert.equal(owner.begin(2), true);
  assert.equal(owner.finish(1), false); // old generation completion rejected
  assert.equal(owner.isOwner(2), true); // newer generation still owns the flag
  assert.equal(owner.finish(2), true);
  assert.equal(owner.busy(), false);
});

test('typewriter reveals one printable per tick; spaces never cost a tick', () => {
  const items = [
    { kind: 'glyph', char: 'A' }, { kind: 'glyph', char: ' ' },
    { kind: 'glyph', char: ' ' }, { kind: 'glyph', char: 'B' },
    { kind: 'icon', iconIndex: 0 },
  ];
  assert.equal(app.advanceRevealOnce(items, 0), 1); // 'A'
  assert.equal(app.advanceRevealOnce(items, 1), 4); // spaces + 'B' in one tick
  assert.equal(app.advanceRevealOnce(items, 4), 5); // icon counts as printable
  assert.equal(app.advanceRevealOnce(items, 5), 5); // clamped at the end
  assert.equal(app.advanceRevealOnce(items, 99), 5);
});

test('revealed page prefixes keep finite x/y on every drawn glyph (real data)', () => {
  const session = freshSession();
  for (let i = 0; i < 11; i++) session.tick();
  const snap = session.snapshot();
  assert.equal(snap.wait, 'dialogue');
  const layout = dialogueLayout(snap, snap.effectSprite !== null);
  const laidOut = layoutText(snap.dialogue.rawText, {
    font, width: layout.wrapWidth, maxLines: layout.maxLines,
    lineHeight: layout.lineHeight, align: 'left', iconAdvance: iconWidths,
  });
  const page = laidOut.pages[0];
  const total = app.flatPageItems(page).length;
  assert.ok(total > 3); // a real multi-glyph page, worth slicing
  for (const shown of [0, 1, 2, total - 1, total, total + 10]) {
    const sliced = app.slicePageForReveal(page, shown);
    const kept = sliced.lines.flatMap((l) => l.items);
    assert.ok(kept.length <= Math.min(Math.max(shown, 0), total));
    for (const item of kept) {
      const px = item.drawX ?? item.x;
      assert.ok(Number.isFinite(item.x) && Number.isFinite(px) && Number.isFinite(item.y));
    }
  }
});

test('keyword popup subjects are verified labels; unknown ids stay null', () => {
  assert.equal(app.KEYWORD_HEADING, '키워드 입수');
  assert.equal(app.keywordSubject(0), '의문의 초대');
  assert.equal(app.keywordSubject(1), '각자의 사연');
  assert.equal(app.keywordSubject(2), '키워드 파일');
  assert.equal(app.keywordSubject(79), '퀵세이브');
  assert.equal(app.keywordSubject(3), null);
  assert.equal(app.keywordSubject(78), null);
});

test('show origin recovers the viewport origin (origin + camera)', async () => {
  const { viewportGeometry } = await import("../../../src/platform/classic/viewport.js");
  const geometry = viewportGeometry(275, 206, 17, 0);
  const show = app.showOriginFor(geometry, { x: 17, y: 0 });
  assert.deepEqual([show.x, show.y, show.w], [0, 97, 240]);
});

test('boundary classification reserves 미구현 for opening halt PackError', async () => {
  const { createOpeningHaltError } = await import("../../../src/platform/classic/opening.js");
  assert.equal(
    app.boundaryMessage(createOpeningHaltError({ message: 'unsupported opcode' })),
    '미구현 구간에서 멈췄습니다',
  );
  assert.equal(app.boundaryMessage(new Error('boom')), '오류가 발생했습니다');
  assert.equal(app.boundaryMessage('boom'), '오류가 발생했습니다');
});

test('full host drive: 38 dialogues + 4 popups, popup dismiss never advances dialogue', () => {
  const session = freshSession();
  let dialogues = 0;
  let popups = 0;
  let guard = 0;
  let threw = null;
  try {
    while (session.snapshot().status === 'waiting' && guard < 20000) {
      guard += 1;
      const snap = session.snapshot();
      if (snap.wait === 'dialogue') {
        dialogues += 1;
        const layout = dialogueLayout(snap, snap.effectSprite !== null);
        const laidOut = layoutText(snap.dialogue.rawText, {
          font, width: layout.wrapWidth, maxLines: layout.maxLines,
          lineHeight: layout.lineHeight, align: 'left', iconAdvance: iconWidths,
        });
        // Host turns every page: typewrite each page fully before advancing.
        for (const page of laidOut.pages) {
          const items = app.flatPageItems(page);
          let shown = 0;
          while (shown < items.length) shown = app.advanceRevealOnce(items, shown);
          assert.equal(shown, items.length);
        }
        session.advanceDialogue();
      } else if (snap.wait === 'popup') {
        popups += 1;
        assert.throws(() => session.advanceDialogue()); // never advances under a popup
        session.dismissPopup();
      } else if (snap.wait === 'animation') {
        session.didRender();
        session.tick();
      } else {
        session.tick();
      }
    }
  } catch (error) {
    threw = error; // the map-0 explicit boundary throws through the transition tick
  }
  assert.equal(dialogues, 38);
  assert.equal(popups, 4);
  const end = session.snapshot();
  assert.equal(end.mapId, 0);
  assert.equal(end.wait, 'blocked');
  assert.equal(end.error.opcode, 2); // map 0 condition code 2: explicit boundary
  assert.ok(threw === null || threw?.code === 'OPENING_HALT');
});

test('legacy portrait tracker: frame resets on new dialogue/reveal, never global modulo (real s/RCC5)', async () => {
  const { loadSprites, directionParts } = await import("../../../src/resources/sprites.js");
  const def = loadSprites(spritesJson).get('s/RCC5');
  const tracker = app.createPortraitTracker();
  const talking = '106:0:105:40:105:5:2'; // map:mode:profile:textId:a:faceId:motion
  // Talking (motion b = 2, seq 2 with 6 frames) starts at frame 0 and holds
  // without auto-advance: repeated builds never move it.
  assert.equal(tracker.frameFor(talking, 2, 6), 0);
  for (let f = 0; f < 30; f++) assert.equal(tracker.frameFor(talking, 2, 6), 0);
  tracker.step(); // native-cadence paint steps (MainFrame%3==1 after actual paint)
  tracker.step();
  assert.equal(tracker.frameFor(talking, 2, 6), 2);
  // Reveal-full flips to stopped motion b-1 = 1 (17 frames): frame resets.
  assert.equal(tracker.frameFor(talking, 1, 17), 0);
  assert.deepEqual(directionParts(def, 1, 0, 1), []);
  // Actual-host repro: the old floor(217/3)%17 derivation drew frame 4 here.
  assert.equal(Math.floor(217 / 3) % 17, 4);
  assert.deepEqual(directionParts(def, 1, 4, 1), [
    { index: 0, flags: 0, image: 2, x: 13, y: -79, hex: '00020db1' },
  ]);
  // A new dialogue on the same face/motion resets as well.
  assert.equal(tracker.frameFor('106:0:105:41:105:5:2', 2, 6), 0);
});

test('legacy portrait tracker: cadence steps wrap modulo seq frames; empty seq guards', () => {
  const tracker = app.createPortraitTracker();
  const key = '105:0:5:6:5:5:2';
  assert.equal(tracker.frameFor(key, 2, 6), 0);
  for (let i = 0; i < 5; i++) tracker.step();
  assert.equal(tracker.frameFor(key, 2, 6), 5);
  tracker.step();
  assert.equal(tracker.frameFor(key, 2, 6), 0); // wraps modulo frameCount
  assert.equal(tracker.frameFor(key, 2, 0), 0); // empty sequence guard
  tracker.reset();
  tracker.step();
  assert.equal(tracker.frameFor(key, 2, 6), 0); // reset clears key + frame
});

test('Pack1 portrait counters survive dialogue/face changes and resource retirement independently', () => {
  const tracker = app.createPortraitTracker({ nativePack1: true });
  const sequences = Array.from({ length: 9 }, () => ({ frameCount: 9 }));
  assert.deepEqual(tracker.expressionFor('a', 5, 2, false, sequences, 0), { seq: 2, frame: 0 });
  tracker.step(); tracker.step();
  assert.deepEqual(tracker.expressionFor('b', 5, 4, false, sequences, 0), { seq: 4, frame: 2 });
  assert.deepEqual(tracker.expressionFor('c', 3, 6, false, sequences, 0), { seq: 6, frame: 0 });
  tracker.step();
  tracker.reset(); // initTextBox/releaseFaceAll clears owners, not sprite+0xc.
  assert.deepEqual(tracker.expressionFor('d', 5, 8, false, sequences, 0), { seq: 8, frame: 2 });
  tracker.reset();
  assert.deepEqual(tracker.expressionFor('e', 3, 2, false, sequences, 0), { seq: 2, frame: 1 });
});

test('Pack1 portrait odd requested motion remains unchanged when the text completes', () => {
  const tracker = app.createPortraitTracker({ nativePack1: true });
  const sequences = Array.from({ length: 7 }, () => ({ frameCount: 7 }));
  tracker.expressionFor('odd', 5, 5, false, sequences, 0); tracker.step();
  assert.deepEqual(tracker.expressionFor('odd', 5, 5, true, sequences, 1), { seq: 5, frame: 1 });
  tracker.step();
  assert.deepEqual(tracker.expressionFor('odd', 5, 5, false, sequences, 2), { seq: 5, frame: 2 });
});

test('Pack1 portrait only talking/stopped transitions reset the active face counter', () => {
  const tracker = app.createPortraitTracker({ nativePack1: true });
  const sequences = Array.from({ length: 7 }, () => ({ frameCount: 7 }));
  tracker.expressionFor('even', 5, 4, false, sequences, 0); tracker.step(); tracker.step();
  assert.deepEqual(tracker.expressionFor('even', 5, 4, true, sequences, 1), { seq: 3, frame: 0 });
  tracker.step();
  assert.deepEqual(tracker.expressionFor('even', 5, 4, true, sequences, 2), { seq: 3, frame: 1 });
  assert.deepEqual(tracker.expressionFor('even', 5, 4, false, sequences, 3), { seq: 4, frame: 0 });
});

test('Pack1 portrait first render installs motion without a same-render tickMovie transition', () => {
  const tracker = app.createPortraitTracker({ nativePack1: true });
  const sequences = Array.from({ length: 5 }, () => ({ frameCount: 6 }));
  tracker.expressionFor('old', 5, 2, false, sequences, 0); tracker.step(); tracker.step();
  tracker.reset();
  assert.deepEqual(tracker.expressionFor('new', 5, 2, true, sequences, 0), { seq: 2, frame: 2 });
  assert.deepEqual(tracker.expressionFor('new', 5, 2, true, sequences, 0), { seq: 2, frame: 2 });
  assert.deepEqual(tracker.expressionFor('new', 5, 2, true, sequences, 1), { seq: 1, frame: 0 });
});

test('Pack1 portrait draw clamps inherited out-of-range frames to zero rather than modulo', () => {
  const tracker = app.createPortraitTracker({ nativePack1: true });
  const sequences = [{ frameCount: 0 }, { frameCount: 3 }, { frameCount: 9 }];
  tracker.expressionFor('long', 5, 2, false, sequences, 0);
  for (let i = 0; i < 7; i++) tracker.step();
  assert.deepEqual(tracker.expressionFor('short', 5, 1, false, sequences, 0), { seq: 1, frame: 0 });
  tracker.step();
  assert.deepEqual(tracker.expressionFor('short', 5, 1, false, sequences, 1), { seq: 1, frame: 1 });
  assert.deepEqual(tracker.expressionFor('empty', 5, 0, false, sequences, 0), { seq: 0, frame: 0 });
});

test('audio guard: late superseded rejection never clears the current track', async () => {
  const guard = app.createAudioGuard();
  const gate = createGate();
  const token = gate.issue();
  let currentEl = null;
  let playingKey = null;
  let playOk = false;
  const notices = [];
  // Faithful settle discipline of ensureTrack (gate + key + instance + id).
  const requestTrack = (key) => {
    if (key === playingKey && playOk) return null; // success same key: no restart
    playingKey = key;
    playOk = false;
    let settle;
    const pending = new Promise((resolve, reject) => { settle = { resolve, reject }; });
    const el = { key };
    currentEl = el;
    const id = guard.begin();
    pending.then(() => {
      if (el !== currentEl || !guard.isCurrent(id)) return;
      if (gate.isCurrent(token) && playingKey === key) playOk = true;
    }).catch(() => {
      if (el !== currentEl || !guard.isCurrent(id)) return;
      if (gate.isCurrent(token) && playingKey === key) playOk = false;
      if (gate.isCurrent(token)) notices.push('blocked');
    });
    return settle;
  };
  const tick = () => new Promise((done) => setTimeout(done, 0));
  // Same key race: requestA pending -> requestB replaces it -> B succeeds.
  const a = requestTrack('bgm:7');
  const b = requestTrack('bgm:7');
  assert.ok(a && b);
  b.resolve();
  await tick();
  await tick();
  assert.equal(playOk, true);
  assert.deepEqual(notices, []);
  // Paused A's late rejection must neither clear B nor nag.
  a.reject(new Error('play paused'));
  await tick();
  await tick();
  assert.equal(playOk, true);
  assert.deepEqual(notices, []);
  assert.equal(playingKey, 'bgm:7');
  // Failed-current play still retries on gesture; success never restarts.
  const c = requestTrack('bgm:8');
  c.reject(new Error('autoplay'));
  await tick();
  await tick();
  assert.equal(playOk, false);
  assert.deepEqual(notices, ['blocked']);
  const d = requestTrack('bgm:8');
  assert.ok(d);
  d.resolve();
  await tick();
  await tick();
  assert.equal(playOk, true);
  assert.equal(requestTrack('bgm:8'), null);
});

test('audio guard: mute/stop invalidation rejects pending settles', () => {
  const guard = app.createAudioGuard();
  const pending = guard.begin();
  guard.invalidate(); // mute/stop path: the kept element settles stale
  assert.equal(guard.isCurrent(pending), false);
  const fresh = guard.begin();
  assert.equal(guard.isCurrent(fresh), true);
  assert.equal(guard.isCurrent(pending), false);
});

// ---- Bounded audio ownership (P1 lifecycle fix + native effect-handle
// fidelity): fake players, real Pack-1 audio lane owner. Each fake records
// pause/src-release calls and exposes a deferred play() promise the test
// settles explicitly (delayed play, stale rejections, blocked retries). ----
function makeAudioHarness() {
  const notices = [];
  let seq = 0;
  const players = [];
  const owner = app.createAudioOwner({
    createPlayer: (src) => {
      let settle;
      const playPromise = new Promise((resolve, reject) => { settle = { resolve, reject }; });
      // Attach a noop catch immediately: the owner attaches its own
      // handlers a microtask later, and unhandled rejections between
      // reject() and handler attachment must never fail the run.
      playPromise.catch(() => {});
      const el = {
        src,
        loop: false,
        pauseCalls: 0,
        loadCalls: 0,
        srcReleased: false,
        onended: null,
        onerror: null,
        error: null, // native MediaError slot ({ code }), set by tests for late errors
        pause() { this.pauseCalls += 1; },
        load() { this.loadCalls += 1; },
        removeAttribute(name) {
          if (name === 'src') {
            this.srcReleased = true;
            this.src = '';
          }
        },
        play() { return playPromise; },
        resolve() { settle.resolve(); },
        reject(error) { settle.reject(error ?? new Error('play failed')); },
      };
      players.push(el);
      return el;
    },
    notify: (message) => {
      seq += 1;
      notices.push(message);
    },
    noticeSeqOf: () => seq,
  });
  // Host action feedback (quicksave checkpoint, transfer cancel): a newer
  // notice that async audio failures must never overwrite.
  const hostNotice = (message) => {
    seq += 1;
    notices.push(message);
  };
  return { owner, players, notices, hostNotice, seqOf: () => seq };
}
const audioTick = () => new Promise((done) => setTimeout(done, 0));
async function settleAudio(rounds = 4) {
  for (let i = 0; i < rounds; i += 1) await audioTick();
}
const autoplayBlock = () => {
  const error = new Error('play() failed because the user didn\'t interact with the document first');
  error.name = 'NotAllowedError';
  return error;
};

test('audio owner: rapid repeated ensure creates one player; delayed play settles ok', async () => {
  const { owner, players, notices } = makeAudioHarness();
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  // Rapid per-tick re-requests while the first play is still pending: all
  // coalesce, zero duplicate WebMediaPlayers.
  for (let i = 0; i < 50; i += 1) {
    assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'coalesced-pending');
  }
  assert.equal(players.length, 1);
  assert.deepEqual(notices, []);
  players[0].resolve(); // delayed play success
  await settleAudio();
  assert.deepEqual(owner.snapshot(), {
    bgmKey: 'bgm:7', ok: true, pending: false, blocked: false,
    liveSfx: 0, created: 1, muted: false, volume: 5,
  });
  // Success never restarts: further same-track requests coalesce silently.
  for (let i = 0; i < 5; i += 1) {
    assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'coalesced-playing');
  }
  assert.equal(players.length, 1);
  assert.deepEqual(notices, []);
});

test('audio owner: SFX interleaves without invalidating pending BGM', async () => {
  const { owner, players, notices } = makeAudioHarness();
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'pending');
  assert.equal(owner.playSfx('/audio/sfx1.ogg'), 'pending');
  assert.equal(players.length, 3);
  // SFX failure settles its own player only: BGM stays pending, silent.
  players[1].reject(autoplayBlock());
  await settleAudio();
  assert.equal(owner.snapshot().pending, true);
  assert.equal(owner.snapshot().bgmKey, 'bgm:7');
  assert.deepEqual(notices, ['소리 재생이 차단되었습니다. 화면을 한 번 더 터치해 주세요.']);
  // The BGM play still completes afterwards: SFX never invalidated it.
  players[0].resolve();
  await settleAudio();
  assert.equal(owner.snapshot().ok, true);
  assert.equal(owner.snapshot().blocked, false);
  // SFX players are released on failure; the BGM player is untouched.
  assert.ok(players[1].pauseCalls >= 1 && players[1].srcReleased);
  assert.equal(players[0].pauseCalls, 0);
});

test('audio owner: replaced track rejects stale with no notice and no state flip', async () => {
  const { owner, players, notices } = makeAudioHarness();
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  const old = players[0];
  assert.equal(owner.startBgm('bgm:8', '/audio/8.ogg'), 'pending');
  // Replaced player released immediately (slot freed, not leaked).
  assert.ok(old.pauseCalls >= 1 && old.srcReleased);
  assert.equal(players.length, 2);
  // Late rejection from the superseded track settles stale: silent, and
  // the current track is untouched (still pending, then ok).
  old.reject(new Error('play() request was interrupted by a call to pause()'));
  await settleAudio();
  assert.deepEqual(notices, []);
  assert.equal(owner.snapshot().bgmKey, 'bgm:8');
  players[1].resolve();
  await settleAudio();
  assert.equal(owner.snapshot().ok, true);
  // Late success from the superseded track is equally stale.
  old.resolve();
  await settleAudio();
  assert.deepEqual(notices, []);
  assert.deepEqual([owner.snapshot().bgmKey, owner.snapshot().ok], ['bgm:8', true]);
});

test('audio owner: stop and mute release players; pending settles stale', async () => {
  const { owner, players, notices } = makeAudioHarness();
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  const el = players[0];
  assert.equal(owner.stopBgm(), 'stopped');
  assert.ok(el.pauseCalls >= 1 && el.srcReleased);
  el.reject(autoplayBlock()); // pending play from the released element
  await settleAudio();
  assert.deepEqual(notices, []); // stale: never flips the stopped state
  assert.deepEqual([owner.snapshot().bgmKey, owner.snapshot().ok], ['stop', true]);
  // Mute path: request suppressed, live SFX released, later BGM failure silent.
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'pending');
  const sfx = players[players.length - 1];
  assert.equal(owner.setMuted(true), true);
  assert.ok(sfx.pauseCalls >= 1 && sfx.srcReleased);
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'muted');
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'muted');
  players[1].reject(autoplayBlock());
  await settleAudio();
  assert.deepEqual(notices, []);
  // Unmute re-requests the current track from scratch.
  assert.equal(owner.setMuted(false), false);
  assert.equal(owner.startBgm('bgm:1', '/audio/1.ogg'), 'pending');
  assert.equal(players.length, 4);
});

test('audio owner: genuine autoplay block notifies once; ticks coalesce; gesture retries', async () => {
  const { owner, players, notices } = makeAudioHarness();
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  players[0].reject(autoplayBlock());
  await settleAudio();
  assert.deepEqual(notices, ['소리 재생이 차단되었습니다. 화면을 한 번 더 터치해 주세요.']);
  assert.equal(owner.snapshot().blocked, true);
  // Background ticks must not spin new players nor re-nag.
  for (let i = 0; i < 20; i += 1) {
    assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'coalesced-blocked');
  }
  assert.equal(players.length, 1);
  assert.equal(notices.length, 1);
  // Explicit user-gesture retry recreates exactly one player; it plays ok.
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg', { retry: true }), 'retried');
  assert.equal(players.length, 2);
  players[1].resolve();
  await settleAudio();
  assert.equal(owner.snapshot().ok, true);
  assert.equal(owner.snapshot().blocked, false);
  assert.equal(notices.length, 1);
});

test('audio owner: async failure never overwrites newer action feedback; genuine errors stay distinct', async () => {
  const { owner, players, notices, hostNotice } = makeAudioHarness();
  assert.equal(app.isAutoplayBlockError(autoplayBlock()), true);
  assert.equal(app.isAutoplayBlockError(new Error('The element has no supported sources.')), false);
  assert.equal(app.isAutoplayBlockError(null), false);
  // Quicksave checkpoint lands while the BGM play is still pending; the
  // later autoplay rejection must stay silent and keep the retry armed.
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  hostNotice('퀵세이브 완료.');
  players[0].reject(autoplayBlock());
  await settleAudio();
  assert.deepEqual(notices, ['퀵세이브 완료.']);
  assert.equal(owner.snapshot().blocked, true);
  // Transfer cancellation likewise survives an SFX failure.
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'pending');
  hostNotice('전달을 취소했습니다.');
  players[1].reject(autoplayBlock());
  await settleAudio();
  assert.deepEqual(notices, ['퀵세이브 완료.', '전달을 취소했습니다.']);
  // Genuine decode/network failures are surfaced distinctly (never the
  // autoplay hint) when no newer notice exists, without arming autoplay retry.
  const h2 = makeAudioHarness();
  assert.equal(h2.owner.startBgm('bgm:9', '/audio/9.ogg'), 'pending');
  const [fresh] = h2.players;
  const decodeError = new Error('Unable to decode audio data');
  decodeError.name = 'NotSupportedError';
  fresh.reject(decodeError);
  await settleAudio();
  assert.equal(h2.notices.length, 1);
  assert.ok(h2.notices[0].startsWith('소리 재생에 실패했습니다:'));
  assert.ok(!h2.notices[0].includes('한 번 더 터치'));
  assert.equal(h2.owner.snapshot().blocked, false);
});

test('audio owner: keyed effect handles — fifth distinct never stops first four, eleven bounded', async () => {
  // Native audit: 11 effect handles (LoadEffectSound0x5c790); PlayLoadedEffect
  // plays bank[id] without stopping BGM/other effects.
  assert.equal(app.NATIVE_EFFECT_HANDLES, 11);
  const { owner, players, notices } = makeAudioHarness();
  for (let i = 0; i < 5; i += 1) {
    assert.equal(owner.playSfx(`/audio/sfx${i}.ogg`), 'pending');
  }
  assert.equal(owner.snapshot().liveSfx, 5);
  for (let i = 0; i < 4; i += 1) {
    assert.equal(players[i].pauseCalls, 0); // first four keep playing
    assert.equal(players[i].srcReleased, false);
  }
  // Up to the native 11 distinct effects: all live, none evicted.
  for (let i = 5; i < 11; i += 1) {
    assert.equal(owner.playSfx(`/audio/sfx${i}.ogg`), 'pending');
  }
  assert.equal(owner.snapshot().liveSfx, 11);
  assert.equal(players.length, 11);
  assert.ok(players.every((el) => el.pauseCalls === 0 && !el.srcReleased));
  // Defensive overflow (unreachable with the 11 real assets): a 12th
  // distinct effect releases the oldest live handle first, live stays 11.
  assert.equal(owner.playSfx('/audio/sfx11.ogg'), 'pending-evicted');
  assert.equal(owner.snapshot().liveSfx, 11);
  assert.ok(players[0].pauseCalls >= 1 && players[0].srcReleased);
  assert.equal(players[11].pauseCalls, 0);
  // The evicted handle's late rejection settles stale: silent, and it must
  // not drop any live handle (identity-checked release).
  players[0].reject(autoplayBlock());
  await settleAudio();
  assert.deepEqual(notices, []);
  assert.equal(owner.snapshot().liveSfx, 11);
  // The evicted effect re-requests fresh (evicting the next-oldest), proving
  // eviction never wedges a slot.
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'pending-evicted');
  assert.equal(owner.snapshot().liveSfx, 11);
  assert.ok(players[1].pauseCalls >= 1 && players[1].srcReleased);
  // Ended SFX players are released and drop out of the live set.
  const live = players[players.length - 1];
  live.onended();
  assert.equal(owner.snapshot().liveSfx, 10);
  assert.ok(live.pauseCalls >= 1 && live.srcReleased);
  assert.deepEqual(notices, []);
});

test('audio owner: repeated same effect reuses one live handle, never allocates unbounded', async () => {
  const { owner, players, notices } = makeAudioHarness();
  assert.equal(owner.playSfx('/audio/sfx3.ogg'), 'pending');
  // move-back-means: native PlayLoadedEffect 0x5c64c tail-calls MC_mdaPlay unconditionally; re-triggering restarts playback from offset 0
  for (let i = 0; i < 30; i += 1) {
    assert.equal(owner.playSfx('/audio/sfx3.ogg'), 'retriggered');
  }
  assert.equal(players.length, 1);
  assert.equal(owner.snapshot().liveSfx, 1);
  players[0].resolve();
  await settleAudio();
  // move-back-means: native PlayLoadedEffect 0x5c64c tail-calls MC_mdaPlay unconditionally; re-triggering restarts playback from offset 0
  assert.equal(owner.playSfx('/audio/sfx3.ogg'), 'retriggered'); // still playing: retrigger
  assert.equal(players.length, 1);
  // After the handle ends it is released; the next request allocates exactly
  // one fresh handle (old released, live still 1).
  players[0].onended();
  assert.equal(owner.snapshot().liveSfx, 0);
  assert.ok(players[0].pauseCalls >= 1 && players[0].srcReleased);
  assert.equal(owner.playSfx('/audio/sfx3.ogg'), 'pending');
  assert.equal(players.length, 2);
  assert.equal(owner.snapshot().liveSfx, 1);
  assert.deepEqual(notices, []);
});

test('audio owner: full eleven-effect load leaves BGM untouched', async () => {
  const { owner, players, notices } = makeAudioHarness();
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  for (let i = 0; i < 11; i += 1) {
    assert.equal(owner.playSfx(`/audio/sfx${i}.ogg`), 'pending');
  }
  assert.equal(owner.snapshot().liveSfx, 11);
  // Pending BGM still completes ok despite eleven concurrent effects.
  players[0].resolve();
  await settleAudio();
  assert.deepEqual([owner.snapshot().bgmKey, owner.snapshot().ok], ['bgm:7', true]);
  assert.deepEqual(notices, []);
  // Failing effects settle their own handles only; BGM stays ok.
  players[5].reject(autoplayBlock());
  await settleAudio();
  assert.equal(owner.snapshot().liveSfx, 10);
  assert.equal(owner.snapshot().ok, true);
  assert.deepEqual(notices, ['소리 재생이 차단되었습니다. 화면을 한 번 더 터치해 주세요.']);
  // BGM replace releases only the BGM player; live effects are untouched.
  assert.equal(owner.startBgm('bgm:8', '/audio/8.ogg'), 'pending');
  assert.ok(players[0].pauseCalls >= 1 && players[0].srcReleased);
  assert.equal(owner.snapshot().liveSfx, 10);
  players[players.length - 1].resolve();
  await settleAudio();
  assert.equal(owner.snapshot().ok, true);
});

test('audio owner: late BGM media error after success releases, notifies once, gesture retries', async () => {
  assert.equal(app.mediaErrorOf({ error: { code: 3 } }).message, 'media load failed (code 3)');
  assert.equal(app.mediaErrorOf(null).message, 'media load failed');
  const { owner, players, notices } = makeAudioHarness();
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  players[0].resolve(); // playback starts: ok
  await settleAudio();
  assert.equal(owner.snapshot().ok, true);
  // Late decode failure after play() resolved: distinct terminal notice
  // (never the autoplay hint), player released, track not ok.
  players[0].error = { code: 3 };
  players[0].onerror();
  assert.deepEqual(notices, ['소리 재생에 실패했습니다: media load failed (code 3)']);
  assert.ok(players[0].pauseCalls >= 1 && players[0].srcReleased);
  assert.deepEqual(
    [owner.snapshot().ok, owner.snapshot().blocked, owner.snapshot().pending],
    [false, false, false],
  );
  // A second error event for the same attempt is a duplicate: silent.
  players[0].onerror();
  assert.equal(notices.length, 1);
  // Background ticks keep coalescing (no replacement spin); only an
  // explicit gesture recreates the player, and it plays ok.
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'coalesced-blocked');
  assert.equal(players.length, 1);
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg', { retry: true }), 'retried');
  assert.equal(players.length, 2);
  players[1].resolve();
  await settleAudio();
  assert.equal(owner.snapshot().ok, true);
  assert.equal(notices.length, 1);
});

test('audio owner: error event plus play rejection settles exactly once', async () => {
  const { owner, players, notices } = makeAudioHarness();
  // BGM: error event first, rejection second.
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  players[0].error = { code: 2 };
  players[0].onerror();
  assert.equal(notices.length, 1);
  assert.ok(notices[0].startsWith('소리 재생에 실패했습니다:'));
  const decodeError = new Error('Unable to decode audio data');
  decodeError.name = 'NotSupportedError';
  players[0].reject(decodeError);
  await settleAudio();
  assert.equal(notices.length, 1); // duplicate suppressed
  assert.ok(players[0].srcReleased); // terminal failure released
  // SFX: rejection first, error event second.
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'pending');
  const sfx = players[players.length - 1];
  sfx.reject(decodeError);
  await settleAudio();
  assert.equal(notices.length, 2);
  sfx.error = { code: 2 };
  sfx.onerror();
  assert.equal(notices.length, 2); // duplicate suppressed
  assert.ok(sfx.srcReleased);
  assert.equal(owner.snapshot().liveSfx, 0);
});

test('audio owner: late SFX error frees its slot; stale errors stay silent, feedback wins', async () => {
  const { owner, players, notices, hostNotice } = makeAudioHarness();
  // Late network error while playing: slot freed with a distinct notice.
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'pending');
  players[0].resolve();
  await settleAudio();
  assert.equal(owner.snapshot().liveSfx, 1);
  players[0].error = { code: 2 };
  players[0].onerror();
  assert.deepEqual(notices, ['소리 재생에 실패했습니다: media load failed (code 2)']);
  assert.equal(owner.snapshot().liveSfx, 0);
  assert.ok(players[0].pauseCalls >= 1 && players[0].srcReleased);
  // Newer action feedback suppresses a late error notice (release still happens).
  assert.equal(owner.playSfx('/audio/sfx1.ogg'), 'pending');
  players[1].resolve();
  await settleAudio();
  hostNotice('퀵세이브 완료.');
  players[1].error = { code: 3 };
  players[1].onerror();
  assert.deepEqual(notices, ['소리 재생에 실패했습니다: media load failed (code 2)', '퀵세이브 완료.']);
  assert.equal(owner.snapshot().liveSfx, 0);
  // Stale late errors (after mute/session reset) settle nothing.
  assert.equal(owner.playSfx('/audio/sfx2.ogg'), 'pending');
  const doomed = players[players.length - 1];
  assert.equal(owner.setMuted(true), true);
  doomed.error = { code: 2 };
  doomed.onerror();
  assert.equal(notices.length, 2);
  assert.equal(owner.setMuted(false), false);
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  const bgm = players[players.length - 1];
  assert.equal(owner.startBgm('bgm:8', '/audio/8.ogg'), 'pending'); // replace
  bgm.error = { code: 3 };
  bgm.onerror();
  assert.equal(notices.length, 2); // stale: replaced track stays silent
  assert.equal(owner.snapshot().bgmKey, 'bgm:8');
});

test('audio owner: stop/mute/session lifecycles keep keyed SFX intact', async () => {
  const { owner, players, notices } = makeAudioHarness();
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'pending');
  assert.equal(owner.playSfx('/audio/sfx1.ogg'), 'pending');
  // BGM stop releases only the BGM player (native StopEffectSound stops
  // that id; unrelated effects keep playing).
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  const bgm = players[players.length - 1];
  assert.equal(owner.stopBgm(), 'stopped');
  assert.ok(bgm.pauseCalls >= 1 && bgm.srcReleased);
  assert.equal(owner.snapshot().liveSfx, 2);
  assert.equal(players[0].pauseCalls, 0);
  // Mute releases every live effect handle; their late failures stay stale.
  assert.equal(owner.setMuted(true), true);
  assert.ok(players[0].pauseCalls >= 1 && players[0].srcReleased);
  assert.ok(players[1].pauseCalls >= 1 && players[1].srcReleased);
  assert.equal(owner.snapshot().liveSfx, 0);
  players[0].reject(autoplayBlock());
  players[1].reject(autoplayBlock());
  await settleAudio();
  assert.deepEqual(notices, []);
  // Session swap likewise clears keyed handles; re-requests start fresh.
  assert.equal(owner.setMuted(false), false);
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'pending');
  owner.resetSession();
  assert.equal(owner.snapshot().liveSfx, 0);
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'pending');
  assert.deepEqual(notices, []);
});

test('audio owner: native volume 0..5 scales live and future players', () => {
  const { owner, players } = makeAudioHarness();
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'pending');
  assert.equal(owner.setVolume(2), 2);
  // Approved ROP1-B23 (S08-13): OptionMenu_SetValue 0x5afb0 and SetEffectVolume 0x5c4c4 scale twice; the port maps level 2 to 2/5.
  assert.equal(players[0].volume, 0.4);
  assert.equal(players[1].volume, 0.4);
  assert.equal(owner.snapshot().volume, 2);
  assert.equal(owner.setVolume(0), 0);
  assert.equal(players[0].volume, 0);
  assert.throws(() => owner.setVolume(6), RangeError);
  assert.throws(() => owner.setVolume(-1), RangeError);
  assert.equal(owner.snapshot().volume, 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/frame-shell-fit.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("frame-shell-fit", async () => {
/** PKG-G shell frame fit (R18/R19/R63) + standalone presentation (R20/R64).
 *
 * Behavioral tests over the side-effect-free production helper
 * (`src/ui/frame-shell.js`, the same implementation the Pack-1 frame lane
 * re-exports) plus static supplements for the CSS/HTML shell contract,
 * which has no other executable seam under Node.
 *
 * Native evidence: v4 classes.dex MainActivity$GameSurface.onSurfaceChanged
 * (code_off 248280): touchScale = min(w/240, h/400), centered margins;
 * immersive black FrameLayout; portrait screenOrientation=1; APK label
 * '검은방 밀실탈출' + launcher icon res/9T.png. V6 host fit awaits W3/W5.
 */

const here = dirname(fileURLToPath(__TESTS_URL));
const css = readFileSync(join(here, '..', 'public', 'styles.css'), 'utf8');
const html = readFileSync(join(here, '..', 'public', 'index.html'), 'utf8');

const approx = (actual, expected, eps = 0.75) => {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `expected ~${expected}, got ${actual}`,
  );
};

test('phone 412x915 fills the width and centers (native min(w/240,h/400))', () => {
  const fit = frameSizeForViewport(412, 915);
  assert.ok(fit, 'fits');
  approx(fit.width, 412);
  approx(fit.height, 412 / 0.6);
  approx(fit.width / fit.height, 0.6, 0.002);
  approx(fit.marginX, 0);
  approx(fit.marginY, (915 - fit.height) / 2);
  approx(fit.bottom, fit.marginY + fit.height);
  assert.ok(fit.bottom <= 915.75, `frame bottom ${fit.bottom} inside viewport`);
});

test('short viewport uses the small (svh) height: 375x667 with svh 553', () => {
  const fit = frameSizeForViewport(375, 667, 553);
  assert.ok(fit, 'fits');
  approx(fit.width, 553 * 0.6);
  approx(fit.height, 553);
  approx(fit.marginY, 0);
});

test('landscape 844x390 fits the height band', () => {
  const fit = frameSizeForViewport(844, 390);
  assert.ok(fit, 'fits');
  approx(fit.width, 390 * 0.6);
  approx(fit.height, 390);
});

test('visualViewport height wins when no explicit override is passed', () => {
  const scope = globalThis;
  const prev = scope.visualViewport;
  scope.visualViewport = { height: 553 };
  try {
    const fit = frameSizeForViewport(375, 667);
    approx(fit.width, 553 * 0.6);
    approx(fit.height, 553);
  } finally {
    if (prev === undefined) delete scope.visualViewport;
    else scope.visualViewport = prev;
  }
});

test('degenerate viewports refuse instead of inventing geometry', () => {
  assert.equal(frameSizeForViewport(0, 0), null);
  assert.equal(frameSizeForViewport(-10, 320), null);
  assert.equal(frameSizeForViewport(NaN, 320), null);
  assert.equal(FRAME_ASPECT, 0.6);
  assert.equal(typeof FRAME_STAGE_PADDING_PX, 'number');
});

test('CSS sizes the frame from the small/dynamic viewport (shell supplement)', () => {
  assert.ok(css.includes('min(100vw, calc(100svh * 0.6))'), 'svh fit present');
  assert.ok(css.includes('min(100vw, calc(100dvh * 0.6))'), 'dvh fit present');
  // The 360px cap lives ONLY in the ?inspect=1 diagnostic override now;
  // normal play keeps the native full-height fit.
  const normalCss = css.slice(0, css.indexOf('html[data-inspect="1"] .frame-wrap'));
  assert.ok(normalCss.length > 0, 'diagnostic override present');
  assert.ok(!normalCss.includes('max-width: 360px'), '360px cap removed from normal play');
  assert.ok(css.includes('justify-content: center'), 'frame centered');
  assert.ok(css.includes('aspect-ratio: 240 / 400'), '240:400 ratio kept');
  assert.ok(css.includes('image-rendering: pixelated'), 'pixelated kept');
  assert.ok(css.includes('env(safe-area-inset-bottom'), 'safe-area padding present');
});

test('diagnostic mode bounds the frame so panels stay reachable (?inspect=1)', () => {
  assert.equal(INSPECT_FRAME_MAX_WIDTH_PX, 360);
  // 1280x800 QA desktop: bounded 360x600 frame, top-aligned under the
  // 12px stage padding, leaving room for the minimap/panel stack below.
  const fit = frameSizeForViewport(1280, 800, undefined, { inspect: true });
  assert.ok(fit, 'fits');
  approx(fit.width, 360);
  approx(fit.height, 600);
  approx(fit.width / fit.height, 0.6, 0.002);
  assert.ok(fit.bottom <= 800, `diagnostic frame bottom ${fit.bottom} inside viewport`);
  assert.ok(fit.bottom <= 616, `close control band reachable (${fit.bottom})`);
  // Normal mode on the same viewport keeps the native full-height fit.
  const normal = frameSizeForViewport(1280, 800);
  approx(normal.width, 480);
  approx(normal.height, 800);
  // Diagnostic CSS override mirrors the helper math exactly.
  const override = css.slice(css.indexOf('html[data-inspect="1"] .frame-wrap'));
  assert.ok(override.includes('min(92vw, calc((100vh - 24px) * 0.6), 360px)'), 'bounded width restored');
  assert.ok(override.includes('max-width: 360px'), 'cap restored');
  assert.ok(override.includes('margin: 0'), 'top-aligned, not vertically centered');
});

test('CSS blocks pull-to-refresh, overscroll and tap feedback (shell supplement)', () => {
  assert.ok(css.includes('overscroll-behavior: none'), 'overscroll blocked');
  assert.ok(css.includes('touch-action: none'), 'press-only touch present');
  assert.ok(
    !/canvas#game\s*{[^}]*touch-action:\s*manipulation/.test(css),
    'canvas no longer allows pan',
  );
  assert.ok(css.includes('-webkit-tap-highlight-color: transparent'), 'no tap flash');
  assert.ok(css.includes('-webkit-touch-callout: none'), 'no callout');
});

test('standalone presentation metadata matches the original app', () => {
  assert.ok(html.includes('<title>검은방 밀실탈출</title>'), 'tab title is the APK label');
  assert.ok(html.includes('>검은방 밀실탈출</h1>'), 'h1 consistent with title');
  assert.ok(!html.includes('웹 포팅 (개발 중)'), 'dev caption gone');
  assert.ok(html.includes('rel="manifest"'), 'manifest linked');
  assert.ok(html.includes('rel="icon"'), 'icon linked');
  assert.ok(html.includes('name="theme-color"'), 'theme-color present');
  assert.ok(html.includes('apple-mobile-web-app-capable'), 'iOS standalone hint present');
  assert.ok(html.includes('user-scalable=no'), 'zoom hint present');
  const manifest = JSON.parse(
    readFileSync(join(here, '..', 'public', 'manifest.webmanifest'), 'utf8'),
  );
  assert.equal(manifest.name, '검은방 밀실탈출');
  assert.equal(manifest.display, 'fullscreen');
  assert.equal(manifest.orientation, 'portrait');
  assert.equal(String(manifest.background_color).toLowerCase(), '#000000');
  assert.equal(String(manifest.theme_color).toLowerCase(), '#000000');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0, 'icons listed');
  for (const icon of manifest.icons) {
    assert.ok(
      existsSync(join(here, '..', 'public', icon.src)),
      `manifest icon on disk: ${icon.src}`,
    );
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/game-select.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("game-select", async () => {
/** Series front door (src/entry.js + src/ui/game-select.js): pure helpers,
 * a DOM mount test over a minimal DOM shim, and the page-contract pins
 * (index.html entry, no game imports, sub-path safe relative hrefs).
 */


const ROOT = join(dirname(fileURLToPath(__TESTS_URL)), '..');

test('front door decision: bare / select / non-canonical game values show it; canonical game choices and bare inspect do not', () => {
  assert.equal(shouldShowFrontDoor(''), true);
  assert.equal(shouldShowFrontDoor('?'), true);
  assert.equal(shouldShowFrontDoor('?select=1'), true);
  assert.equal(shouldShowFrontDoor('?select=0'), true, 'any select parameter shows the chooser');
  assert.equal(shouldShowFrontDoor('?select'), true);
  assert.equal(shouldShowFrontDoor('?select=1&game=2'), true);
  assert.equal(shouldShowFrontDoor('?game='), true);
  // Canonical game choices (1..99) go to the game host; 7..99 reach its
  // coming-soon page when no pack is registered.
  for (const n of [1, 2, 3, 4, 5, 6, 7, 9, 10, 42, 99]) assert.equal(shouldShowFrontDoor(`?game=${n}`), false, `?game=${n}`);
  assert.equal(shouldShowFrontDoor('?game=2&inspect=1'), false);
  assert.equal(shouldShowFrontDoor('?inspect=1'), false, 'diagnostics kit keeps booting pack 1');
  assert.equal(shouldShowFrontDoor('?inspect'), false);
  // SUPERSEDES the first selector version, which pinned `?game=abc` -> false
  // ("the game host's default-1 path, unchanged") and so silently booted pack 1
  // for garbage, 0x3 -> pack 3, 05 -> pack 5 and 99999999999999999999 -> a
  // "검은방 100000000000000000000" coming-soon page. The chooser is now the
  // front door for EVERY non-canonical game value.
  for (const raw of ['abc', '0', '-1', '3.5', '3abc', '%20', '1e0', '0x3', '05', '00', '100', '+3', '1%202', '99999999999999999999', '%0A3']) {
    assert.equal(shouldShowFrontDoor(`?game=${raw}`), true, `?game=${raw} shows the chooser`);
  }
  assert.equal(shouldShowFrontDoor('?game=3\n'), true, 'a trailing newline is not canonical');
  assert.equal(shouldShowFrontDoor('?game=abc&inspect=1'), true, 'a bad game value is not rescued by inspect');
  assert.equal(shouldShowFrontDoor('?game=&inspect=1'), true);
  assert.equal(shouldShowFrontDoor('?game=2&game=abc'), false, 'first game value wins, like parseGameSelection');
  assert.equal(shouldShowFrontDoor(null), true);
  assert.equal(isCanonicalGameParam('1'), true);
  assert.equal(isCanonicalGameParam('99'), true);
  assert.equal(isCanonicalGameParam('100'), false);
  assert.equal(isCanonicalGameParam(null), false);
  // The engine-side parse is untouched: a missing parameter still resolves to pack 1.
  assert.deepEqual(parseGameSelection(''), { gameId: 1, selector: false });
  assert.deepEqual(parseGameSelection('?game=7'), { gameId: 7, selector: false });
});

test('seriesRowHref stays relative (GitHub Pages sub-path) and keeps inspect', () => {
  for (let n = 1; n <= 6; n += 1) assert.equal(seriesRowHref(n), `?game=${n}`);
  assert.equal(seriesRowHref(4, '?select=1&inspect=1'), '?game=4&inspect=1');
});

test('describeSeriesEntry: explicit numerals, product-name captions from pack data, landscape marks', () => {
  const rows = SERIES_PACKS.map(describeSeriesEntry);
  assert.deepEqual(rows.map((r) => r.label), ['검은방 1', '검은방 2', '검은방 3', '검은방 4', '검은방 5', '검은방 6']);
  assert.deepEqual(rows.map((r) => r.numeral), ['1', '2', '3', '4', '5', '6']);
  // Games 1-4 share the caption 밀실탈출 because the registry data (title
  // 검은방[ N], subtitle 밀실탈출) does not distinguish them; 5/6 show their
  // product-name title. Nothing is keyed on the numeral itself.
  assert.deepEqual(rows.map((r) => r.caption), ['밀실탈출', '밀실탈출', '밀실탈출', '밀실탈출', '회색도시', '회색도시 2']);
  assert.deepEqual(rows.map((r) => r.product), [false, false, false, false, true, true]);
  assert.deepEqual(rows.map((r) => r.landscape), [false, false, false, true, true, true]);
  assert.equal(rows[3].orientationLabel, '가로 화면');
  assert.equal(rows[4].ariaLabel, '검은방 5, 회색도시, 가로 화면');
  assert.ok(rows.every((r) => r.playable));
  // Data-driven, not id-driven: a pack with a product-name title at any id
  // gets it as its caption; a series-named one falls back to its subtitle.
  assert.equal(describeSeriesEntry({ id: 2, title: '다른 이름', subtitle: 'x', orientation: 'portrait' }).caption, '다른 이름');
  assert.equal(describeSeriesEntry({ id: 9, title: '검은방 9', subtitle: '준비 중' }).caption, '준비 중');
  assert.equal(describeSeriesEntry({ id: 9 }).caption, '');
  assert.equal(describeSeriesEntry({ id: 9 }).orientationLabel, '세로 화면');
  assert.equal(describeSeriesEntry({ id: 9 }).playable, false);
  // The remembered entry is part of its spoken name.
  assert.equal(describeSeriesEntry(SERIES_PACKS[4], { last: true }).ariaLabel, '검은방 5, 회색도시, 가로 화면, 최근 플레이');
  assert.equal(describeSeriesEntry(SERIES_PACKS[0], { last: true }).ariaLabel, '검은방 1, 밀실탈출, 세로 화면, 최근 플레이');
  assert.equal(describeSeriesEntry(SERIES_PACKS[0]).ariaLabel, '검은방 1, 밀실탈출, 세로 화면');
});

test('series list mirrors the registry packs (the chooser reads series-list.js, never registry.js)', () => {
  assert.equal(SERIES_LIST.length, SERIES_PACKS.length);
  for (const [i, entry] of SERIES_LIST.entries()) {
    const pack = SERIES_PACKS[i];
    for (const field of ['id', 'title', 'subtitle', 'orientation', 'playable']) {
      assert.equal(entry[field], pack[field], `series-list entry ${entry.id}: ${field} matches the registry pack (update src/game/series-list.js together with registry.js)`);
    }
  }
  assert.deepEqual(SERIES_LIST.map(describeSeriesEntry), SERIES_PACKS.map(describeSeriesEntry));
});

test('chooser import graph: entry.js + game-select.js + series-list.js only (no registry, no engine, no app host)', () => {
  const seen = new Set();
  const walk = (rel) => {
    if (seen.has(rel)) return;
    seen.add(rel);
    const text = readFileSync(join(ROOT, rel), 'utf8');
    // static imports only; entry.js's dynamic pack imports are the game branch.
    for (const m of text.matchAll(/^import[^'"]*from\s+'([^']+)'/gm)) {
      const target = join(dirname(rel), m[1]).split('\\').join('/');
      walk(target);
    }
  };
  walk('src/entry.js');
  assert.deepEqual([...seen].sort(), ['src/entry.js', 'src/game/series-list.js', 'src/ui/game-select.js']);
  const entry = readFileSync(join(ROOT, 'src', 'entry.js'), 'utf8');
  assert.ok(!/^import .*registry\.js/m.test(entry), 'entry.js does not pull registry.js (and so no engine module)');
});

test('coming-soon text is Korean only and not stale', () => {
  const message = comingSoonMessage({ title: '검은방 9' });
  assert.equal(message, '검은방 9: 준비 중인 시리즈입니다.');
  assert.ok(!/[A-Za-z]/.test(message), 'no English');
  assert.ok(!message.includes('지금 플레이'), 'no stale "game 1 is playable now" sentence');
  assert.equal(comingSoonMessage(null), '검은방: 준비 중인 시리즈입니다.');
});

test('digit keys 1-6 (no modifiers) map to entries; everything else does not', () => {
  for (let n = 1; n <= 6; n += 1) assert.equal(seriesIdFromKey({ key: String(n) }), n);
  for (const key of ['0', '7', '9', 'a', 'Enter']) assert.equal(seriesIdFromKey({ key }), null, key);
  assert.equal(seriesIdFromKey({ key: '2', ctrlKey: true }), null);
  assert.equal(seriesIdFromKey({ key: '2', metaKey: true }), null);
  assert.equal(seriesIdFromKey({ key: '2', altKey: true }), null);
  assert.equal(seriesIdFromKey({ key: '2', repeat: true }), null);
  assert.equal(seriesIdFromKey(null), null);
});

test('nextFocusIndex: roving focus over a 3-column and a 1-column grid', () => {
  const m = (index, key, columns) => nextFocusIndex({ index, count: 6, columns, key });
  assert.equal(m(0, 'ArrowRight', 3), 1);
  assert.equal(m(5, 'ArrowRight', 3), 5);
  assert.equal(m(0, 'ArrowLeft', 3), 0);
  assert.equal(m(1, 'ArrowDown', 3), 4);
  assert.equal(m(4, 'ArrowUp', 3), 1);
  assert.equal(m(4, 'ArrowDown', 3), 4);
  assert.equal(m(0, 'ArrowUp', 3), 0);
  assert.equal(m(2, 'ArrowDown', 1), 3);
  assert.equal(m(3, 'ArrowUp', 1), 2);
  assert.equal(m(3, 'Home', 3), 0);
  assert.equal(m(3, 'End', 3), 5);
  assert.equal(m(3, 'x', 3), null);
  assert.equal(nextFocusIndex({ index: 0, count: 0, columns: 1, key: 'End' }), null);
});

test('last-choice storage: validated, and every access guarded', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.equal(readLastGame(storage), null);
  assert.equal(writeLastGame(storage, 5), true);
  assert.equal(store.get(LAST_GAME_KEY), '5');
  assert.equal(readLastGame(storage), 5);
  store.set(LAST_GAME_KEY, '9');
  assert.equal(readLastGame(storage), null, 'out-of-range value ignored');
  store.set(LAST_GAME_KEY, 'x');
  assert.equal(readLastGame(storage), null);
  const throwing = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); },
  };
  assert.equal(readLastGame(throwing), null);
  assert.equal(writeLastGame(throwing, 2), false);
  assert.equal(readLastGame(null), null);
  assert.equal(writeLastGame(undefined, 2), false);
  assert.ok(!/^roomofprey\d*\.(profile|save)/.test(LAST_GAME_KEY), 'selector key never shadows a game namespace');
});

// ---- minimal DOM shim (just the surface the mounter touches) ----
class FakeEl {
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase();
    this.doc = doc;
    this.children = [];
    this.attrs = new Map();
    this.listeners = new Map();
    this.style = {};
    this.parent = null;
    this.textContent = '';
    this.id = '';
    this.className = '';
    this.focused = 0;
    this.clicked = 0;
    const classes = new Set();
    this.classList = {
      add: (c) => { classes.add(c); },
      remove: (c) => { classes.delete(c); this.className = this.className.split(/\s+/).filter((x) => x && x !== c).join(' '); },
      contains: (c) => classes.has(c) || this.className.split(/\s+/).includes(c),
    };
    this.rect = { top: 0 };
    this.focusOpts = null;
  }

  setAttribute(k, v) { this.attrs.set(k, String(v)); if (k === 'href') this.href = String(v); }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  removeAttribute(k) { this.attrs.delete(k); }
  append(...nodes) { for (const n of nodes) { n.parent = this; this.children.push(n); } }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; }
  addEventListener(t, fn) { this.listeners.set(t, [...(this.listeners.get(t) ?? []), fn]); }
  removeEventListener(t, fn) { this.listeners.set(t, (this.listeners.get(t) ?? []).filter((f) => f !== fn)); }
  focus(opts) { this.focused += 1; this.focusOpts = opts ?? null; this.doc.activeElement = this; }
  click() { this.clicked += 1; for (const fn of this.listeners.get('click') ?? []) fn({ target: this }); }
  getBoundingClientRect() { return this.rect; }
  walk(fn) { fn(this); for (const c of this.children) c.walk(fn); }
}

function makeDoc({ viewport = null } = {}) {
  const win = {
    innerHeight: 0,
    scrolled: [],
    listeners: new Map(),
    scrollBy(x, y) { win.scrolled.push([x, y]); },
    addEventListener(t, fn) { win.listeners.set(t, [...(win.listeners.get(t) ?? []), fn]); },
    removeEventListener(t, fn) { win.listeners.set(t, (win.listeners.get(t) ?? []).filter((f) => f !== fn)); },
    dispatch(t, ev) { for (const fn of win.listeners.get(t) ?? []) fn(ev); },
  };
  const meta = viewport === null ? null : new FakeEl('meta', null);
  if (meta) meta.setAttribute('content', viewport);
  const doc = {
    activeElement: null,
    defaultView: win,
    viewportMeta: meta,
    listeners: new Map(),
    createElement: (tag) => new FakeEl(tag, doc),
    getElementById: (id) => { let hit = null; doc.body.walk((n) => { if (n.id === id) hit = n; }); return hit; },
    querySelector: (sel) => (sel === 'meta[name="viewport"]' ? meta : null),
    addEventListener(t, fn) { doc.listeners.set(t, [...(doc.listeners.get(t) ?? []), fn]); },
    removeEventListener(t, fn) { doc.listeners.set(t, (doc.listeners.get(t) ?? []).filter((f) => f !== fn)); },
    dispatch(t, ev) { for (const fn of doc.listeners.get(t) ?? []) fn(ev); },
  };
  doc.body = new FakeEl('body', doc);
  doc.documentElement = new FakeEl('html', doc);
  return doc;
}

function withDoc(fn, opts) {
  const prev = globalThis.document;
  const doc = makeDoc(opts);
  globalThis.document = doc;
  try { return fn(doc); } finally { globalThis.document = prev; }
}

const cardsOf = (doc) => { const out = []; doc.body.walk((n) => { if (n.tagName === 'A') out.push(n); }); return out; };

test('mount: six real links in order, root flag set, first card focused, no storage needed', () => {
  withDoc((doc) => {
    const throwing = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
    const root = mountSeriesSelector({ packs: SERIES_PACKS, search: '', storage: throwing });
    assert.equal(root.id, 'series-select');
    assert.equal(doc.documentElement.getAttribute('data-series-select'), '1');
    const cards = cardsOf(doc);
    assert.deepEqual(cards.map((a) => a.getAttribute('href')), ['?game=1', '?game=2', '?game=3', '?game=4', '?game=5', '?game=6']);
    assert.deepEqual(cards.map((a) => a.getAttribute('aria-label')).map((t) => t.split(',')[0]),
      ['검은방 1', '검은방 2', '검은방 3', '검은방 4', '검은방 5', '검은방 6']);
    assert.equal(doc.activeElement, cards[0]);
    assert.deepEqual(cards[0].focusOpts, { preventScroll: true }, 'the initial focus never scrolls the page');
    assert.equal(cards.filter((a) => a.classList.contains('is-last')).length, 0);
    assert.ok(cards.every((a) => !a.getAttribute('aria-label').includes('최근 플레이')), 'nothing remembered -> no spoken marker');
    // a click with blocked storage must not throw
    cards[1].click();
  });
});

test('mount: remembered game is focused and highlighted; click/digit write it back', () => {
  withDoc((doc) => {
    const store = new Map([[LAST_GAME_KEY, '5']]);
    const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    mountSeriesSelector({ packs: SERIES_PACKS, search: '', storage });
    const cards = cardsOf(doc);
    assert.equal(doc.activeElement, cards[4]);
    assert.equal(cards[4].classList.contains('is-last'), true);
    assert.equal(cards[4].getAttribute('aria-label'), '검은방 5, 회색도시, 가로 화면, 최근 플레이',
      'screen readers hear the remembered marker that sighted users see');
    assert.ok(cards.filter((a) => a !== cards[4]).every((a) => !a.getAttribute('aria-label').includes('최근 플레이')));
    let visibleTags = 0;
    cards[4].walk((n) => { if (n.textContent === '최근 플레이' && n.className.includes('series-tag-last')) visibleTags += 1; });
    assert.equal(visibleTags, 1, 'one visible 최근 플레이 tag on the remembered card');
    // digit key "3" activates card 3 through its click handler (native nav)
    let prevented = false;
    doc.dispatch('keydown', { key: '3', preventDefault() { prevented = true; } });
    assert.equal(cards[2].clicked, 1);
    assert.equal(prevented, true);
    assert.equal(store.get(LAST_GAME_KEY), '3');
    // modifier digit is ignored (browser shortcuts stay intact)
    doc.dispatch('keydown', { key: '4', ctrlKey: true, preventDefault() {} });
    assert.equal(cards[3].clicked, 0);
  });
});

test('mount: arrows move focus (3 columns), Space activates, unmount leaves nothing behind', () => {
  withDoc((doc) => {
    const storage = { getItem: () => null, setItem() {} };
    const root = mountSeriesSelector({ packs: SERIES_PACKS, search: '?select=1', storage });
    const cards = cardsOf(doc);
    cards.forEach((a, i) => { a.rect = { top: i < 3 ? 0 : 100 }; });
    const press = (key) => doc.dispatch('keydown', { key, preventDefault() {} });
    press('ArrowRight');
    assert.equal(doc.activeElement, cards[1]);
    press('ArrowDown');
    assert.equal(doc.activeElement, cards[4]);
    press('Home');
    assert.equal(doc.activeElement, cards[0]);
    press('End');
    assert.equal(doc.activeElement, cards[5]);
    assert.equal(root.getAttribute('data-keyboard'), '1', 'the first key press marks a keyboard (reveals the hint on touch-first devices)');
    press(' ');
    assert.equal(cards[5].clicked, 1);
    // Held keys activate once, like the digit keys: Space repeat does nothing,
    // Enter repeat is swallowed (preventDefault stops native re-clicking).
    let enterPrevented = 0;
    doc.dispatch('keydown', { key: ' ', repeat: true, preventDefault() {} });
    doc.dispatch('keydown', { key: 'Enter', repeat: true, preventDefault() { enterPrevented += 1; } });
    assert.equal(cards[5].clicked, 1, 'auto-repeat never re-activates the card');
    assert.equal(enterPrevented, 1);
    doc.dispatch('keydown', { key: 'Enter', preventDefault() { enterPrevented += 1; } });
    assert.equal(enterPrevented, 1, 'a first Enter press keeps the browser\'s native link activation');
    unmountSeriesSelector(root);
    assert.equal(doc.getElementById('series-select'), null);
    assert.equal(doc.documentElement.getAttribute('data-series-select'), null);
    assert.equal((doc.listeners.get('keydown') ?? []).length, 0, 'no global listener left behind');
    unmountSeriesSelector(root); // idempotent
  });
});

test('mount: bfcache restore (pageshow persisted) refreshes the marker, the spoken name and the focus from storage', () => {
  withDoc((doc) => {
    const store = new Map([[LAST_GAME_KEY, '2']]);
    const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    const root = mountSeriesSelector({ packs: SERIES_PACKS, search: '', storage });
    const cards = cardsOf(doc);
    assert.equal(doc.activeElement, cards[1]);
    // The player picks 5 (click writes storage), the page goes into bfcache, then Back restores this DOM.
    cards[4].click();
    assert.equal(store.get(LAST_GAME_KEY), '5');
    doc.defaultView.dispatch('pageshow', { persisted: false });
    assert.equal(cards[1].classList.contains('is-last'), true, 'a non-persisted pageshow changes nothing');
    doc.defaultView.dispatch('pageshow', { persisted: true });
    assert.equal(cards[1].classList.contains('is-last'), false);
    assert.equal(cards[4].classList.contains('is-last'), true);
    assert.equal(cards[1].getAttribute('aria-label'), '검은방 2, 밀실탈출, 세로 화면');
    assert.equal(cards[4].getAttribute('aria-label'), '검은방 5, 회색도시, 가로 화면, 최근 플레이');
    assert.equal(doc.activeElement, cards[4]);
    let lastTags = 0;
    root.walk((n) => { if (n.className.includes('series-tag-last')) lastTags += 1; });
    assert.equal(lastTags, 1, 'exactly one marker after the refresh');
    unmountSeriesSelector(root);
    assert.equal((doc.defaultView.listeners.get('pageshow') ?? []).length, 0, 'pageshow listener removed on unmount');
  });
});

test('mount: the chooser allows pinch-zoom while mounted and unmount restores the game viewport', () => {
  const GAME_VIEWPORT = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
  withDoc((doc) => {
    const storage = { getItem: () => null, setItem() {} };
    const root = mountSeriesSelector({ packs: SERIES_PACKS, search: '', storage });
    const during = doc.viewportMeta.getAttribute('content');
    assert.ok(!/maximum-scale|user-scalable/.test(during), `zoom allowed while the chooser is up (got ${during})`);
    assert.match(during, /width=device-width/);
    unmountSeriesSelector(root);
    assert.equal(doc.viewportMeta.getAttribute('content'), GAME_VIEWPORT, 'unmount restores the original viewport');
  }, { viewport: GAME_VIEWPORT });
  // no meta in the document: a no-op, never a throw
  withDoc((doc) => { unmountSeriesSelector(mountSeriesSelector({ packs: SERIES_PACKS, search: '' , storage: null })); assert.equal(doc.viewportMeta, null); });
});

test('mount: remembered card is scrolled into view only when off-screen and never at the heading\'s expense', () => {
  // On-screen card: no scroll at all.
  withDoc((doc) => {
    doc.defaultView.innerHeight = 600;
    const store = new Map([[LAST_GAME_KEY, '6']]);
    const storage = { getItem: (k) => store.get(k) ?? null, setItem() {} };
    mountSeriesSelector({ packs: SERIES_PACKS, search: '', storage });
    assert.deepEqual(doc.defaultView.scrolled, []);
  });
  // Off-screen card with room above the heading: scroll just enough.
  const offscreen = (headingTop, cardBottom) => withDoc((doc) => {
    doc.defaultView.innerHeight = 600;
    const realCreate = doc.createElement;
    doc.createElement = (tag) => {
      const el = realCreate(tag);
      if (tag === 'h1') el.rect = { top: headingTop, bottom: headingTop + 30 };
      if (tag === 'a') el.rect = { top: cardBottom - 80, bottom: cardBottom };
      return el;
    };
    const store = new Map([[LAST_GAME_KEY, '6']]);
    const storage = { getItem: (k) => store.get(k) ?? null, setItem() {} };
    mountSeriesSelector({ packs: SERIES_PACKS, search: '', storage });
    return doc.defaultView.scrolled;
  });
  assert.deepEqual(offscreen(120, 650), [[0, 50]], 'scrolls by the missing 50px: the heading (top 120) stays on screen');
  assert.deepEqual(offscreen(20, 700), [], 'would push the heading off-screen (needs 100px, heading top 20): stays put');
});

test('coming-soon page: Korean only, centred chooser styling, one way back, unmountable', () => {
  const GAME_VIEWPORT = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
  withDoc((doc) => {
    const statusEl = { textContent: '' };
    const root = mountComingSoon({ statusEl, pack: { id: 9, title: '검은방 9' }, search: '?game=9' });
    assert.equal(root.id, 'series-select');
    assert.ok(root.className.includes('series-select') && root.className.includes('series-soon'));
    assert.equal(doc.documentElement.getAttribute('data-series-select'), '1', 'game shell hidden like behind the chooser');
    const texts = [];
    root.walk((n) => { if (n.textContent) texts.push(n.textContent); });
    assert.ok(texts.includes('검은방 9'));
    assert.ok(texts.includes('준비 중인 시리즈입니다'));
    assert.ok(texts.includes('← 시리즈 선택으로'));
    assert.ok(!texts.some((t) => /[A-Za-z]/.test(t)), `no English anywhere: ${JSON.stringify(texts)}`);
    assert.ok(!texts.some((t) => t.includes('지금 플레이') || t.includes('돌아가기')), 'no stale text / second link');
    const links = cardsOf(doc);
    assert.deepEqual(links.map((a) => a.getAttribute('href')), ['?select=1']);
    assert.equal(doc.activeElement, links[0], 'the way back is focused');
    assert.equal(statusEl.textContent, '검은방 9: 준비 중인 시리즈입니다.');
    assert.ok(!/maximum-scale|user-scalable/.test(doc.viewportMeta.getAttribute('content')));
    // a second mount replaces the first
    mountComingSoon({ statusEl, pack: { id: 10, title: '검은방 10' } });
    assert.equal(cardsOf(doc).length, 1);
    unmountSeriesSelector(doc.getElementById('series-select'));
    assert.equal(doc.getElementById('series-select'), null);
    assert.equal(doc.documentElement.getAttribute('data-series-select'), null);
    assert.equal(doc.viewportMeta.getAttribute('content'), GAME_VIEWPORT);
  }, { viewport: GAME_VIEWPORT });
});

test('glass specular: inert on the plain FakeEl shim, tracks the pointer when style/matchMedia exist, and detaches on unmount', () => {
  const storage = { getItem: () => null, setItem() {} };
  const listOf = (root) => { let hit = null; root.walk((n) => { if (n.className === 'series-list') hit = n; }); return hit; };
  const fire = (el, type, ev) => { for (const fn of el.listeners.get(type) ?? []) fn(ev); };
  const pointerListeners = (el, type) => (el.listeners.get(type) ?? []).length;
  // Plain shim: style is a bare {} and win.matchMedia is undefined.
  withDoc((doc) => {
    const root = mountSeriesSelector({ packs: SERIES_PACKS, search: '', storage });
    const list = listOf(root);
    const cards = cardsOf(doc);
    assert.equal(pointerListeners(list, 'pointermove'), 1, 'specular attaches without matchMedia');
    fire(list, 'pointermove', { target: cards[0], clientX: 10, clientY: 10, pointerType: 'mouse' });
    fire(list, 'pointerleave', {});
    unmountSeriesSelector(root);
    assert.equal(pointerListeners(list, 'pointermove'), 0, 'pointermove removed on unmount');
    assert.equal(pointerListeners(list, 'pointerleave'), 0, 'pointerleave removed on unmount');
  });
  // Full surface: pointer position publishes --mx/--my/--lg-spot and clears.
  withDoc((doc) => {
    doc.defaultView.matchMedia = () => ({ matches: false });
    const root = mountSeriesSelector({ packs: SERIES_PACKS, search: '', storage });
    const list = listOf(root);
    const cards = cardsOf(doc);
    const props = new Map();
    const cleared = [];
    for (const card of cards) {
      card.style.setProperty = (k, v) => { props.set(`${card.getAttribute('href')}:${k}`, v); };
      card.style.removeProperty = (k) => { cleared.push(`${card.getAttribute('href')}:${k}`); };
      card.rect = { top: 0, left: 0, width: 200, height: 100 };
    }
    fire(list, 'pointermove', { target: cards[2], clientX: 50, clientY: 25, pointerType: 'mouse' });
    assert.equal(props.get('?game=3:--mx'), '25.0%');
    assert.equal(props.get('?game=3:--my'), '25.0%');
    assert.equal(props.get('?game=3:--lg-spot'), '0.34');
    fire(list, 'pointermove', { target: cards[3], clientX: 200, clientY: 100, pointerType: 'mouse' });
    assert.ok(cleared.includes('?game=3:--lg-spot'), 'previous card specular cleared');
    assert.equal(props.get('?game=4:--mx'), '100.0%');
    fire(list, 'pointermove', { target: cards[0], clientX: 5, clientY: 5, pointerType: 'touch' });
    assert.equal(props.get('?game=1:--mx'), undefined, 'touch never writes specular');
    fire(list, 'pointerleave', {});
    assert.ok(cleared.includes('?game=4:--my'), 'pointerleave clears the active card');
    unmountSeriesSelector(root);
    assert.equal(pointerListeners(list, 'pointermove'), 0);
  });
  // Reduced motion / coarse pointer: never attaches.
  for (const query of ['(prefers-reduced-motion: reduce)', '(pointer: coarse)']) {
    withDoc((doc) => {
      doc.defaultView.matchMedia = (q) => ({ matches: q === query });
      const root = mountSeriesSelector({ packs: SERIES_PACKS, search: '', storage });
      assert.equal(pointerListeners(listOf(root), 'pointermove'), 0, `${query} skips the specular`);
      unmountSeriesSelector(root);
    });
  }
});

test('page contract: entry.js is the page script, imports no game host, tokens stay in the dark theme', () => {
  const html = readFileSync(join(ROOT, 'public', 'index.html'), 'utf8');
  assert.match(html, /<script type="module" src="src\/entry\.js"><\/script>/);
  assert.ok(!html.includes('src/packs/'), 'index.html never loads a pack entry directly');
  const entry = readFileSync(join(ROOT, 'src', 'entry.js'), 'utf8');
  assert.ok(!/^import .*packs\/rop[1-6]\/index\.js/m.test(entry), 'pack entries are only dynamically imported for a game URL');
  assert.match(entry, /import\('\.\/packs\/rop1\/index\.js'\)/);
  assert.match(entry, /bootPack1\(\{ search: location\.search, patchMode \}\)/);
  assert.match(entry, /shouldShowFrontDoor\(location\.search\)/);
  const css = readFileSync(join(ROOT, 'public', 'styles.css'), 'utf8');
  assert.match(css, /html\[data-series-select\] main\.stage \{\s*display: none;/);
  assert.match(css, /\.series-select \.series-card:focus-visible/);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\)/);
  const chooserCss = css.slice(css.indexOf('Series front door'));
  // Short landscape phones (568x320) get the 3-column grid, not one scrolling column.
  assert.match(chooserCss, /@media \(min-width: 640px\), \(orientation: landscape\) and \(min-width: 480px\) \{[\s\S]*?\.series-select \.series-list \{\s*grid-template-columns: repeat\(3, 1fr\)/);
  // The chooser is a text page: selection allowed (the shell's none is relaxed), hint shown for a fine pointer / first key.
  assert.match(chooserCss, /html\[data-series-select\] body \{\s*-webkit-user-select: auto;\s*user-select: auto;/);
  assert.match(chooserCss, /@media \(any-pointer: fine\) \{\s*\.series-select \.series-hint \{\s*display: flex;/);
  assert.match(chooserCss, /\.series-select\[data-keyboard\] \.series-hint \{\s*display: flex;/);
  assert.ok(!chooserCss.includes('(hover: none)'), 'the keyboard hint is not hidden on every touch-capable device');
  assert.ok(!chooserCss.includes('[data-game='), 'card styling is driven by data-derived classes, not hard-coded numerals');
  assert.match(chooserCss, /\.series-select \.series-soon-back:focus-visible/);
  // The game page itself keeps its no-zoom viewport; only the mounted chooser relaxes it.
  assert.match(html, /maximum-scale=1, user-scalable=no/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/room-touch-input.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("room-touch-input", async () => {
/** PKG-C room touch input: integer touch space, map-rect rejection, EventMgr
 * softkey zones, gas-timer pause predicate, BACK-gesture table, margin clamp.
 *
 * Native basis: GameFrame_checkTouchPoint 0x3c700 / EventMgr_checkTouchPoint
 * 0x35788 (softkey zones MainFrame_checkPointSoftKey1 0x4dbcc /
 * checkPointSoftKey2 0x4db78), Cursor_forTouchMoveX/Y 0x31b3c/0x3109c,
 * Cursor_doingOkKey 0x309e4 -> GameFrame_TimerPause(1) at 0x30a44,
 * MainActivity.toWipiKey KEYCODE_BACK -> CLR -16, GameSurface.onTouchEvent
 * clamp, MainFrame_isPointInLine 0x4db1c (inclusive integer hit tests).
 * Tests drive the REAL Pack-1 host seams (no source-string checks).
 */

/** The pure Pack-1 host seams the canvas/room-input route consumes. */
const appSeams = {
  backGestureDecision,
  choiceTapRow,
  clampTouchToFrame,
  eventZoneTapDecision,
  GHOST_CLICK_SLOP_PX,
  GHOST_CLICK_WINDOW_MS,
  isLeftSoftkeyPoint,
  shouldPauseTimerOnConfirm,
  shouldSwallowGhostClick,
  skipEntryAllows,
};

/**
 * A seam facade whose pointer projection samples `rect` as the #game canvas.
 * @param {{ left: number, top: number, width: number, height: number }} [rect]
 * @returns {any}
 */
function appForRect(rect = { left: 0, top: 0, width: 360, height: 600 }) {
  const source = {
    runtime: { gamePack: { id: 1 } },
    dom: { canvas: { getBoundingClientRect: () => ({ ...rect }) } },
  };
  return {
    ...appSeams,
    eventLogicalPoint: (event) => rop1EventLogicalPoint(event, source),
  };
}

// Fake snapshots shaped like GameSession.snapshot() for the pure decisions.
const idleSnap = () => ({ error: null, wait: null, queue: [], skipping: false, popup: null, select: null });
const eventSnap = (wait, extra = {}) => ({
  error: null, wait, queue: [{ id: 1, pc: 0, length: 1 }], skipping: false, popup: null, select: null, ...extra,
});

test('R37 integer touch space: logical points are floored, no seam gap', async () => {
  const app = appForRect();
  // 1.5x canvas: clientX 195.9 -> raw 130.6, 196.8 -> raw 131.2; y 585 -> 390.
  const left = app.eventLogicalPoint({ clientX: 195.9, clientY: 585 });
  const right = app.eventLogicalPoint({ clientX: 196.8, clientY: 585 });
  assert.equal(left.x, 130);
  assert.equal(left.y, 390);
  assert.equal(right.x, 131);
  assert.equal(right.y, 390);
  assert.ok(Number.isInteger(left.x) && Number.isInteger(left.y));
  assert.ok(Number.isInteger(right.x) && Number.isInteger(right.y));
  // Approved ROP1-B145 (S19-01): strict upper bounds give '7'/chars x110..129,
  // make x=130 the 1-px consumed gap between icons, and keep x=131 as '9'/keywords.
  assert.deepEqual(hitTestHudBottom(129, left.y), { key: '7', action: 'chars' });
  assert.deepEqual(hitTestHudBottom(left.x, left.y), { consumed: true });
  assert.deepEqual(hitTestHudBottom(right.x, right.y), { key: '9', action: 'keywords' });
});

for (const [name, rect] of [
  ['identity', { left: 0, top: 0, width: 240, height: 400 }],
  ['scaled-offset', { left: 37, top: 29, width: 480, height: 800 }],
]) {
  test(`P1 integer pixel (147,226) survives the ${name} canvas transform`, async () => {
    // A fresh facade binds this test's canvas instead of a cached earlier rect.
    const app = appForRect(rect);
    const eventAt = (x, y) => ({
      clientX: rect.left + x * rect.width / 240,
      clientY: rect.top + y * rect.height / 400,
    });
    assert.deepEqual(app.eventLogicalPoint(eventAt(147, 226)), { x: 147, y: 226 });
    assert.deepEqual(app.eventLogicalPoint(eventAt(147.75, 225.75)), { x: 147, y: 225 });
  });
}

test('R13 tap window: scrolled wide maps stay tappable, bands/letterbox are out', async () => {
  const { isWorldPointInDisplayedMap } = await import("../../../src/packs/rop1/application/vm.js");
  const { screenToWorld } = await import("../../../src/platform/classic/viewport.js");
  // Regression fc-49 (map 7, 350 wide, camera x=55): logical (207,249) ->
  // world (262,152) must be IN. Native window is camera..camera+displayed
  // (forTouchMoveX 0x31b6c..0x31b8c, showW = FULL map width via
  // Map_getShowW 0x4ece4; moveDirectX 0x31b14 takes the world point).
  const wide = viewportGeometry(350, 206, 55, 0);
  assert.equal(wide.originX, -55);
  const regWorld = screenToWorld(207, 249, wide);
  assert.deepEqual(regWorld, { x: 262, y: 152 });
  const wideSnap = {
    viewport: { dims: { w: 350, h: 206 }, displayed: { w: 240, h: 206 } },
    camera: { x: 55, y: 0 },
  };
  assert.equal(isWorldPointInDisplayedMap(wideSnap, regWorld.x, regWorld.y), true);
  assert.equal(isWorldPointInDisplayedMap(wideSnap, 262.5, 152.6), true);
  // Whole visible strip tappable: left edge (world 55) and right edge (295).
  assert.equal(isWorldPointInDisplayedMap(wideSnap, 55, 100), true);
  assert.equal(isWorldPointInDisplayedMap(wideSnap, 295, 100), true);
  assert.equal(isWorldPointInDisplayedMap(wideSnap, 54, 100), false);
  assert.equal(isWorldPointInDisplayedMap(wideSnap, 296, 100), false);
  // Small map (176x206, camera 0): letterbox + HUD bands are OUT.
  const smallSnap = {
    viewport: { dims: { w: 176, h: 206 }, displayed: { w: 176, h: 206 } },
    camera: { x: 0, y: 0 },
  };
  const small = viewportGeometry(176, 206, 0, 0);
  assert.deepEqual(screenToWorld(120, 360, small), { x: 88, y: 263 }); // lower band
  assert.equal(isWorldPointInDisplayedMap(smallSnap, 88, 263), false);
  const topBand = screenToWorld(120, 30, small);
  assert.equal(isWorldPointInDisplayedMap(smallSnap, topBand.x, topBand.y), false);
  const margin = screenToWorld(10, 200, small);
  assert.equal(isWorldPointInDisplayedMap(smallSnap, margin.x, margin.y), false);
  // On-map tap: inside; edges inclusive.
  const onMap = screenToWorld(120, 200, small);
  assert.equal(isWorldPointInDisplayedMap(smallSnap, onMap.x, onMap.y), true);
  assert.equal(isWorldPointInDisplayedMap(smallSnap, 0, 0), true);
  assert.equal(isWorldPointInDisplayedMap(smallSnap, 176, 206), true);
  assert.equal(isWorldPointInDisplayedMap(smallSnap, 177, 206), false);
  assert.equal(isWorldPointInDisplayedMap(null, 10, 10), false);
  assert.equal(isWorldPointInDisplayedMap(smallSnap, NaN, 10), false);
});

test('R06+R32 EventMgr zone branch: SKIP right, inert left, skip consumes all', async () => {
  const app = appForRect();
  // Right SKIP zone covers the drawn 57x15 button plus the APK's two extra
  // rows above it: x183..239/y383..399 per Approved ROP1-B259 (S06-01).
  assert.equal(isSkipSoftkeyPoint(183, 385), true);
  assert.equal(isSkipSoftkeyPoint(197, 390), true);
  assert.equal(isSkipSoftkeyPoint(198, 383), true);
  assert.equal(isSkipSoftkeyPoint(237, 397), true);
  assert.equal(isSkipSoftkeyPoint(238, 398), true);
  assert.equal(isSkipSoftkeyPoint(239, 399), true);
  assert.equal(isSkipSoftkeyPoint(182, 390), false);
  assert.equal(isSkipSoftkeyPoint(218, 382), false);
  // The phase-9 choice MENU zone is the same drawn button in Pack 1.
  assert.equal(isChoiceSoftkeyPoint(183, 390), true);
  assert.equal(isChoiceSoftkeyPoint(239, 399), true);
  assert.equal(isChoiceSoftkeyPoint(182, 390), false);
  // Left '*' zone mirror (MainFrame_checkPointSoftKey1 0x4dbcc: 0..39/383..397 per Approved ROP1-B145).
  assert.equal(app.isLeftSoftkeyPoint(0, 383), true);
  assert.equal(app.isLeftSoftkeyPoint(39, 397), true);
  assert.equal(app.isLeftSoftkeyPoint(40, 398), false);
  assert.equal(app.isLeftSoftkeyPoint(41, 390), false);
  assert.equal(app.isLeftSoftkeyPoint(20, 382), false);
  // S06-01 (round 25): the grown zone applies only while the framed SKIP
  // button is painted, so these snaps carry the framed (mode 0) dialogue.
  const dialogue = eventSnap('dialogue', { dialogue: { mode: 0, face: null } });
  const popup = eventSnap('popup', { popup: { type: 2, id: 7 }, dialogue: { mode: 0, face: null } });
  // Right SKIP zone during a non-select wait: popup dismisses, else skip.
  assert.equal(app.eventZoneTapDecision({ x: 200, y: 390 }, dialogue), 'start-skip');
  assert.equal(app.eventZoneTapDecision({ x: 200, y: 390 }, popup), 'dismiss-popup');
  // Approved ROP1-B259 (S06-01): every pixel of the drawn box (x183..239,
  // y385..399) plus the APK's rows 383/384 routes to the soft key.
  for (const [x, y] of [[183, 385], [183, 399], [239, 385], [238, 398], [239, 399]]) {
    assert.equal(app.eventZoneTapDecision({ x, y }, dialogue), 'start-skip', `(${x},${y}) starts SKIP`);
    assert.equal(app.eventZoneTapDecision({ x, y }, popup), 'dismiss-popup', `(${x},${y}) dismisses the popup`);
  }
  assert.equal(app.eventZoneTapDecision({ x: 182, y: 390 }, dialogue), null);
  assert.equal(app.eventZoneTapDecision({ x: 219, y: 382 }, dialogue), null);
  // S06-01 (round 25): without a painted button the pre-B259 B145 zone
  // (x198..237, y383..397) applies; the grown-only strip stays ordinary OK.
  assert.equal(app.eventZoneTapDecision({ x: 183, y: 385 }, eventSnap('dialogue')), null);
  assert.equal(app.eventZoneTapDecision({ x: 200, y: 390 }, eventSnap('dialogue')), 'start-skip');
  assert.equal(app.eventZoneTapDecision({ x: 238, y: 398 }, eventSnap('dialogue')), null);
  // Approved ROP1-B92 (S05-16): the left '*' zone falls through to the
  // ordinary OK path instead of swallowing the tap.
  assert.equal(app.eventZoneTapDecision({ x: 20, y: 390 }, dialogue), null);
  assert.equal(app.eventZoneTapDecision({ x: 20, y: 390 }, popup), null);
  // Outside both zones: fall through to the ordinary OK path.
  assert.equal(app.eventZoneTapDecision({ x: 120, y: 200 }, dialogue), null);
  assert.equal(app.eventZoneTapDecision({ x: 120, y: 200 }, popup), null);
  // While skipping every tap is consumed (0x37914..0x37920).
  assert.equal(app.eventZoneTapDecision({ x: 120, y: 200 }, eventSnap('dialogue', { skipping: true })), 'consume');
  assert.equal(app.eventZoneTapDecision({ x: 200, y: 390 }, eventSnap('dialogue', { skipping: true })), 'consume');
  // Room idle keeps the ordinary softkey-band owner; select keeps choice routing.
  assert.equal(app.eventZoneTapDecision({ x: 200, y: 390 }, idleSnap()), null);
  assert.equal(app.eventZoneTapDecision({ x: 20, y: 390 }, idleSnap()), null);
  assert.equal(app.eventZoneTapDecision({ x: 200, y: 390 }, eventSnap('select', { select: { id: 1 } })), null);
});

test('S01-01 SKIP soft key after OK closes an acquisition popup starts skip like # (Approved ROP1-B227 parity)', async () => {
  const app = appForRect();
  // Native rule: EventMgr_closeEvtPopup 0x354dc stores 0xff to descriptor
  // +0x1c..+0x1e, so EventMgr_isNtPopup 0x35518..0x35524 is false from the
  // OK on; the SKIP-strip point then posts 0x23 via MainFrame_checkPointSoftKey
  // 0x4dc1c -> EventMgr_KeyPressed 0x379ac..0x379c4 and sets _bSkipEvent.
  // The port must route the closed-descriptor SKIP tap to start-skip while
  // a live descriptor still dismisses.
  // Fixture carries a framed textbox (S06-01: the grown zone applies only
  // while the SKIP button is painted); the real held flow is covered with
  // production snapshots in rop1-s01-01-held-skip-drain.test.js.
  const closed = eventSnap('popup', { popup: null, select: null, dialogue: { mode: 0, face: null } });
  const live = eventSnap('popup', { popup: { type: 2, id: 2 }, dialogue: { mode: 0, face: null } });
  // Live descriptor: unchanged dismissal.
  assert.equal(app.eventZoneTapDecision({ x: 220, y: 390 }, live), 'dismiss-popup');
  // Closed descriptor: SKIP tap starts the B227 skip drain like '#'.
  assert.equal(app.skipEntryAllows(closed), true);
  assert.equal(app.skipEntryAllows(live), false);
  assert.equal(app.eventZoneTapDecision({ x: 220, y: 390 }, closed), 'start-skip');
  assert.equal(app.eventZoneTapDecision({ x: 183, y: 385 }, closed), 'start-skip');
  assert.equal(app.eventZoneTapDecision({ x: 239, y: 399 }, closed), 'start-skip');
  // Zone discipline is unchanged in the closed interval.
  assert.equal(app.eventZoneTapDecision({ x: 182, y: 390 }, closed), null);
  assert.equal(app.eventZoneTapDecision({ x: 120, y: 200 }, closed), null);
  // Held skip still consumes; packs 2-6 keep the old dismissal.
  assert.equal(app.eventZoneTapDecision({ x: 220, y: 390 }, eventSnap('popup', { popup: null, select: null, skipping: true })), 'consume');
  assert.equal(app.eventZoneTapDecision({ x: 220, y: 390 }, closed, 2), 'dismiss-popup');
});

test('R07 gas timer pauses only on a real hotspot/item-use dispatch', async () => {
  const app = appForRect();
  // inspectAt shape { hit, dispatched }: dispatched hotspot pauses.
  assert.equal(app.shouldPauseTimerOnConfirm({ hit: { eventId: 3 }, dispatched: true }, { eventId: 3 }), true);
  // No-hit (0x30a48): never pauses.
  assert.equal(app.shouldPauseTimerOnConfirm({ hit: null, dispatched: false }, null), false);
  // Undispatched with a hit: never pauses.
  assert.equal(app.shouldPauseTimerOnConfirm({ hit: { eventId: 3 }, dispatched: false }, { eventId: 3 }), false);
  // useTransferredItemOn shape { slot, type, eventId, dispatched } + hit: pauses.
  assert.equal(
    app.shouldPauseTimerOnConfirm({ slot: 0, type: 1, eventId: 5, dispatched: true }, { eventId: 5 }),
    true,
  );
  assert.equal(app.shouldPauseTimerOnConfirm(null, { eventId: 5 }), false);
  assert.equal(app.shouldPauseTimerOnConfirm({ hit: { eventId: 3 }, dispatched: true }, null), false);
});

test('ROP1 native target hits pause even without dispatch while legacy confirms keep their dispatch gate', async () => {
  const app = appForRect();
  const result = { hit: { eventId: 3 }, dispatched: false };
  assert.equal(app.shouldPauseTimerOnConfirm(result, result.hit, { nativeRop1: true }), true);
  assert.equal(app.shouldPauseTimerOnConfirm(result, result.hit), false);
  assert.equal(app.shouldPauseTimerOnConfirm(result, result.hit, { nativeRop1: false }), false);
  assert.equal(app.shouldPauseTimerOnConfirm({ dispatched: false }, null, { nativeRop1: true }), false);
  assert.equal(app.shouldPauseTimerOnConfirm({ edge: 2, dispatched: true }, undefined, { nativeRop1: true }), false);
  assert.equal(app.shouldPauseTimerOnConfirm(null, result.hit, { nativeRop1: true }), false);
});

test('R35 BACK gesture dispatch table (CLR -16 semantics, never exit)', async () => {
  const app = appForRect();
  // Never anything on splash/title, halted, paused, or minigame screens.
  assert.equal(app.backGestureDecision({ screen: 'splash' }), 'ignore');
  assert.equal(app.backGestureDecision({ screen: 'title' }), 'ignore');
  assert.equal(app.backGestureDecision({ screen: 'game', halted: true, idle: true }), 'ignore');
  assert.equal(app.backGestureDecision({ screen: 'game', pausedHost: true, idle: true }), 'ignore');
  assert.equal(app.backGestureDecision({ screen: 'game', minigameOpen: true, idle: true }), 'ignore');
  // Inert while an event wait owns input (non-select 0x37920 pop).
  assert.equal(app.backGestureDecision({ screen: 'game', wait: 'dialogue' }), 'ignore');
  assert.equal(app.backGestureDecision({ screen: 'game', wait: 'delay' }), 'ignore');
  assert.equal(app.backGestureDecision({ screen: 'game', wait: 'popup' }), 'ignore');
  assert.equal(app.backGestureDecision({ screen: 'game', wait: 'dialogue', skipping: true }), 'ignore');
  // Unconfirmed choice -> restricted tab-1 notebook; room idle -> tab-0.
  assert.equal(app.backGestureDecision({ screen: 'game', wait: 'select', choicePending: true }), 'choice-menu');
  assert.equal(app.backGestureDecision({ screen: 'game', wait: null, idle: true }), 'room-menu');
  // Notebook owners cancel; quicksave/minimap keep their own -16 rules.
  assert.equal(app.backGestureDecision({ screen: 'game', wait: null, idle: true, menuOpen: true }), 'menu-cancel');
  assert.equal(
    app.backGestureDecision({ screen: 'game', wait: null, idle: true, secondaryOpen: true }),
    'secondary-cancel',
  );
  assert.equal(app.backGestureDecision({ screen: 'game', wait: 'dialogue', minimapOpen: true }), 'minimap-close');
  assert.equal(app.backGestureDecision({ screen: 'game', wait: 'dialogue', quickSaveOpen: true }), 'quicksave');
  // Other event waits (animation/fade/camera): inert like native -16.
  assert.equal(app.backGestureDecision({ screen: 'game', wait: 'animation' }), 'ignore');
});

test('R36 margin clamp: bezel touches clamp into the 240x400 frame', async () => {
  const app = appForRect();
  assert.deepEqual(app.clampTouchToFrame(-5, 410), { x: 0, y: 399 });
  assert.deepEqual(app.clampTouchToFrame(250, -3), { x: 239, y: 0 });
  assert.deepEqual(app.clampTouchToFrame(120.6, 200.2), { x: 120, y: 200 });
  assert.deepEqual(app.clampTouchToFrame(0, 0), { x: 0, y: 0 });
  assert.equal(app.clampTouchToFrame(NaN, 100), null);
  assert.equal(app.clampTouchToFrame(100, Infinity), null);
});

test('R61 ghost compat-click predicate: same-gesture touch click only', async () => {
  const app = appForRect();
  // Native single dispatch (MainFrame/EventMgr onHandleEvent 0x56964,
  // press/release only): the filter swallows exactly the compatibility
  // click of the touch the routing handled -- same point (sloppy),
  // same gesture (timely), never anything else.
  const { GHOST_CLICK_WINDOW_MS, GHOST_CLICK_SLOP_PX, shouldSwallowGhostClick: sw } = app;
  assert.equal(GHOST_CLICK_WINDOW_MS, 500);
  assert.equal(GHOST_CLICK_SLOP_PX, 24);
  const rec = { x: 300, y: 500, t: 1000 };
  // Same point, immediately after: the ghost of this very tap.
  assert.equal(sw(rec, { x: 300, y: 500 }, 1016), true);
  // Inclusive bounds: window edge and slop edge still swallow.
  assert.equal(sw(rec, { x: 300, y: 500 }, 1000 + GHOST_CLICK_WINDOW_MS), true);
  assert.equal(sw(rec, { x: 300 + GHOST_CLICK_SLOP_PX, y: 500 }, 1100), true);
  assert.equal(sw(rec, { x: 300, y: 500 - GHOST_CLICK_SLOP_PX }, 1100), true);
  // Past the window / outside the radius: a DIFFERENT gesture (e.g. a
  // genuine tap on a freshly mounted overlay control) keeps its click.
  assert.equal(sw(rec, { x: 300, y: 500 }, 1000 + GHOST_CLICK_WINDOW_MS + 1), false);
  assert.equal(sw(rec, { x: 300 + GHOST_CLICK_SLOP_PX + 1, y: 500 }, 1100), false);
  assert.equal(sw(rec, { x: 300, y: 500 + GHOST_CLICK_SLOP_PX + 1 }, 1100), false);
  // Clock never runs backwards.
  assert.equal(sw(rec, { x: 300, y: 500 }, 999), false);
  // No armed touch (desktop mouse click, DOM-control taps): never swallow.
  assert.equal(sw(null, { x: 300, y: 500 }, 1100), false);
  assert.equal(sw(rec, null, 1100), false);
  // Garbage in any coordinate or stamp rejects (never a swallowed click).
  assert.equal(sw({ x: NaN, y: 500, t: 1000 }, { x: 300, y: 500 }, 1100), false);
  assert.equal(sw({ x: 300, y: 500, t: 1000 }, { x: 300, y: Infinity }, 1100), false);
  assert.equal(sw(rec, { x: 300, y: 500 }, NaN), false);
});

test('P1 canvas choice tap routes by row: same-row confirms once, gaps miss', async () => {
  const app = appForRect();
  const { createNativeChoice } = await import("../../../src/packs/rop1/presentation/ui/native-choice.js");
  const labels = ['이건 꿈이다', '아니, 현실이다'];
  const fresh = (id) => createNativeChoice({
    id, opcode: 51, labels, body: '...나는 생각했다.', quests: [1, 2], W: 240, H: 400,
  });
  const snap = fresh('select:0:21:63:7').snapshot();
  // M0F21 rows: 0:(32,149,176x20) 1:(32,176,176x20), 7px gap between.
  assert.equal(app.choiceTapRow(snap, 120, 155), 0);
  assert.equal(app.choiceTapRow(snap, 120, 186), 1);
  assert.equal(app.choiceTapRow(snap, 32, 149), 0); // inclusive edges
  assert.equal(app.choiceTapRow(snap, 32 + 176 - 1, 149 + 20 - 1), 0);
  assert.equal(app.choiceTapRow(snap, 32 + 176 - 1, 176 + 20 - 1), 1);
  // Approved ROP1-B28 (S10-08): unpainted fringe pixels miss
  assert.equal(app.choiceTapRow(snap, 32 + 176, 149 + 20), null);
  assert.equal(app.choiceTapRow(snap, 32 + 176, 176 + 20), null);
  assert.equal(app.choiceTapRow(snap, 31, 155), null);
  assert.equal(app.choiceTapRow(snap, 120, 170), null); // the 7px gap is inert
  assert.equal(app.choiceTapRow(snap, 10, 10), null); // margin miss
  assert.equal(app.choiceTapRow(null, 120, 155), null);
  assert.equal(app.choiceTapRow({}, 120, 155), null);
  assert.equal(app.choiceTapRow(snap, NaN, 155), null);
  assert.equal(app.choiceTapRow(snap, 120, Infinity), null);
  // Agreement with the controller's own loop across the whole band: with
  // selection 0, a row-1 hit selects, a row-0 hit confirms, a miss is none.
  for (let y = 140; y <= 205; y += 1) {
    for (const x of [31, 32, 120, 208, 209]) {
      const expect = app.choiceTapRow(snap, x, y);
      const res = fresh(`select:probe:${x}:${y}`).handleTap(x, y);
      if (expect === null) assert.equal(res.effect, 'none', `miss at ${x},${y}`);
      else if (expect === 0) assert.equal(res.effect, 'confirm', `row-0 hit confirms at ${x},${y}`);
      else assert.equal(res.effect, 'select', `row-1 hit selects at ${x},${y}`);
    }
  }
  // The single-confirm invariant the canvas branch relies on: once the
  // controller confirms (phase 8), a second confirm is ignored — so the
  // host must route a same-row tap to choiceConfirmRow BEFORE any
  // controller confirm, never after handleTap already confirmed (which
  // dropped the VM half and softlocked wait:select, P1-CHOICE-TOUCH).
  const once = fresh('select:once');
  assert.equal(once.handleTap(120, 155).effect, 'confirm');
  assert.equal(once.snapshot().phase, 8);
  assert.equal(once.handleKey('Enter').effect, 'ignored');
});

test('VF-02 canvas edge: exact right/bottom edge clamps into 0..239/0..399 like the bridge', async () => {
  // MainActivity$GameSurface.onTouchEvent clamps every touch to 0..239 /
  // 0..399 (const/16 #239/#399) before the game sees it. An
  // integer-aligned canvas rect with a tap exactly on the right/bottom
  // edge pixel must feed 239/399 to hit tests, never 240/400.
  const rect = { left: 0, top: 0, width: 240, height: 400 };
  const app = appForRect(rect);
  assert.deepEqual(app.eventLogicalPoint({ clientX: 240, clientY: 200 }), { x: 239, y: 200 });
  assert.deepEqual(app.eventLogicalPoint({ clientX: 120, clientY: 400 }), { x: 120, y: 399 });
  assert.deepEqual(app.eventLogicalPoint({ clientX: 240, clientY: 400 }), { x: 239, y: 399 });
  // In-frame points are unchanged by the clamp.
  assert.deepEqual(app.eventLogicalPoint({ clientX: 0, clientY: 0 }), { x: 0, y: 0 });
  assert.deepEqual(app.eventLogicalPoint({ clientX: 239, clientY: 399 }), { x: 239, y: 399 });
  assert.deepEqual(app.eventLogicalPoint({ clientX: 147, clientY: 226 }), { x: 147, y: 226 });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/seam-key-agreement.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("seam-key-agreement", async () => {
/** Seam key-agreement pins: producer-supplied keys vs consumer-read keys.
 *
 * A correct component plus a caller handing it the wrong object is invisible
 * to every test of that component (pack-3 save: byte-exact codec, all-zero
 * record; pack-3 dialogue paint: skipped here). So these tests assert the
 * SEAMS themselves: the keys one module hands another that reads named
 * fields off them. A future divergence fails loudly instead of defaulting
 * to zero/undefined.
 *
 * SCOPE (per job brief):
 * - SKIPPED (pinned elsewhere, queued): pack-3 save wiring
 *   (src/ui/rop3/saves.js:125 + the Pack-1 options/saves lane saveGameState
 *   profile half) and pack-3 dialogue paint (src/game/rop3/boot.js
 *   paintRawText + the Pack-1 dialogue-reveal lane advance verdict).
 *   tests/saves-faithful-13.test.js and
 *   tests/packs23-dialogue-faithful.test.js are the worked examples.
 * - SKIPPED (sibling-owned): the pack-2 save seam
 *   (src/game/rop2/saves.js + src/packs/rop2/adapters/ui/saves.js + the Pack-2
 *   session-bridge save and installRunSave methods).
 * - DEFECT-green below: assertions that document a live defect and stay
 *   green until the defect is fixed (they fail on any silent change).
 *
 * Full enumerated seam list (30 checked): .analysis/seam-audit.md.
 * No image is opened anywhere (hard rule). No browser run.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const src = (rel) => fs.readFileSync(path.join(ROOT, 'src', rel), 'utf8');
const TABLES = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'seam-key-agreement', 'key-tables.json'), 'utf8'),
);

/* ---------------- fixture integrity: tables match live contracts -------- */

test('fixture key tables match the live consumer contracts', () => {
  assert.deepEqual([...TABLES.rop3RunFields], RUN_SAVE_FIELDS.map((f) => f.name));
  assert.deepEqual([...TABLES.rop4SavedLanes], [...ROP4_SAVED_LANES]);
});

/* ---------------- pack-3 run projection: 30/30 keys agree --------------- */

function projectRoP3Block() {
  const host = src('packs/rop3/host/art-saves.js');
  const start = host.indexOf('function projectRoP3RunRecordImpl(c) {');
  const end = host.indexOf('function landRoP3RunBanks', start);
  assert.ok(start !== -1 && end > start, 'projection block found');
  return host.slice(start, end);
}

test('p3 run seam: projection supplies every RUN_SAVE_FIELDS key', () => {
  const block = projectRoP3Block();
  const supplied = [...block.matchAll(/^\s{4}([A-Za-z0-9_]+):/gm)].map((m) => m[1]);
  assert.deepEqual([...supplied].sort(), [...TABLES.rop3RunFields].sort());
});

test('p3 item seam: saveGameState supplies item.itemSlots; codec reads exactly that', () => {
  const host = src('packs/rop3/host/session-bridge.js');
  assert.ok(host.includes('item: { itemSlots: c.rop3.session.game.itemSlots }'), 'producer supplies item.itemSlots');
  const adapter = src('packs/rop3/ui/saves.js');
  assert.ok(adapter.includes('encodeItemSave(bundle.item ?? bundle.game)'), 'consumer encodes the item half');
  // The miss defaults silently (?? [] -> 16 empty-sentinel slots, 0xFF per
  // byte: the native empty mark, not zeros): documented here so a future
  // fallback to the itemSlots-less projection fails no test quietly.
  assert.deepEqual([...encodeItemSave({})], new Array(ITEM_SAVE_BYTES).fill(0xff));
});

/* ---------------- pack-1 checkpoint: reads ⊆ writes -------------------- */

test('p1 checkpoint seam: importCheckpoint reads exactly what exportCheckpoint writes', () => {
  const core = src('platform/event-vm/vm-core.js');
  const vm = src('packs/rop1/core/vm.js');
  const expStart = core.indexOf('function exportCheckpoint({ timerRemainingMs');
  const expEnd = core.indexOf('return { snapshot, serialize', expStart);
  assert.ok(expStart !== -1 && expEnd > expStart, 'vm-core exportCheckpoint located');
  const expRegion = core.slice(expStart, expEnd);
  const retStart = expRegion.indexOf('return {');
  const coreWritten = [...expRegion.slice(retStart).matchAll(/^ {6}([A-Za-z0-9_]+)\s*[:,]/gm)].map((m) => m[1]);
  const extraHookMatch = vm.match(/onExportCheckpointExtra:[\s\S]*?\?\s*\{\s*([A-Za-z0-9_]+)\s*:/);
  assert.ok(extraHookMatch, 'vm.js onExportCheckpointExtra located');
  const written = [...coreWritten, extraHookMatch[1]];

  const valStart = vm.indexOf('function validateCheckpointFields(data)');
  const valEnd = vm.indexOf('export class GameSession', valStart);
  const impStart = vm.indexOf('static importCheckpoint(');
  const impEnd = vm.indexOf('// ---- self-contained guard/idle methods', impStart);
  assert.ok(valStart !== -1 && valEnd > valStart && impStart !== -1 && impEnd > impStart);
  const impSource = `${vm.slice(valStart, valEnd)}\n${vm.slice(impStart, impEnd)}`;
  const read = [...new Set([...impSource.matchAll(/\bdata\??\.([A-Za-z0-9_]+)/g)].map((m) => m[1]))];
  assert.deepEqual([...read].sort(), [...written].sort());
});

/* ---- p1 checkpoint: optional FIFO field roundtrips empty and nonempty ---- */

const seamMap = (id) => ({
  id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
  conditions: { chunks: [{ id: 0, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2f0005' }] },
  strings: { entries: [] },
});
const SEAM_CTX = {
  mapsJson: { maps: [seamMap(19)] },
  spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 240, h: 206 } },
};

function idleSeamSession() {
  const session = new GameSession({ ...SEAM_CTX, clearCount: 0 });
  session.enterMap(19);
  for (let n = 0; session.wait !== null && n < 100; n += 1) session.tick();
  assert.equal(session.wait, null, 'seam map reaches room idle');
  return session;
}

function holdThroughProductionPath(session, packed) {
  session.funcQueue = [{
    id: 1,
    pc: 0,
    instructions: [{ opcode: 23, operands: Uint8Array.of(packed), offset: 0 }],
  }];
  session.tick();
  session.tick();
  assert.equal(session.wait, null);
}

test('p1 checkpoint FIFO: absent field roundtrips to an empty hold', () => {
  const source = idleSeamSession();
  const checkpoint = source.exportCheckpoint();
  assert.equal(Object.hasOwn(checkpoint, 'pendingAcquisitions'), false, 'idle export omits the empty FIFO');
  const restored = GameSession.importCheckpoint(checkpoint, SEAM_CTX);
  assert.deepEqual(restored.pendingAcquisitions, []);
});

test('p1 checkpoint FIFO: held acquisitions export and import in FIFO order', () => {
  const source = idleSeamSession();
  // Full bag: each opcode-23 acquisition is held (ROP1-B30) instead of lost.
  source.game.itemSlots = Array(15).fill(0);
  holdThroughProductionPath(source, 16);
  holdThroughProductionPath(source, 17);
  assert.deepEqual(source.pendingAcquisitions, [16, 17]);

  const checkpoint = source.exportCheckpoint();
  assert.deepEqual(checkpoint.pendingAcquisitions, [16, 17]);
  const restored = GameSession.importCheckpoint(checkpoint, SEAM_CTX);
  assert.deepEqual(restored.pendingAcquisitions, [16, 17]);
  assert.notEqual(restored.pendingAcquisitions, checkpoint.pendingAcquisitions, 'import copies the FIFO');
  // The destination entry starts a fade; once idle the full bag still keeps
  // the restored FIFO held, and a second export carries it unchanged.
  for (let n = 0; restored.wait !== null && n < 100; n += 1) restored.tick();
  assert.equal(restored.wait, null);
  assert.deepEqual(restored.pendingAcquisitions, [16, 17]);
  assert.deepEqual(restored.exportCheckpoint().pendingAcquisitions, [16, 17]);
});

test('p1 checkpoint edge: absent timerRemainingMs throws (fail-closed), not silent', () => {
  const data = {
    version: CHECKPOINT_VERSION,
    kind: 'room-checkpoint',
    route: 0,
    inventory: [],
    timer: { minutes: 0, running: false },
    // timerRemainingMs key ABSENT (undefined): the guard treats it as a
    // present-but-invalid value and throws before any session is built.
  };
  assert.throws(() => GameSession.importCheckpoint(data, {}), RangeError);
});

/* ---------------- pack-2 select/popup shapes agree ---------------------- */

test('p2 select seam: session projects the 7 keys the adapter reads', () => {
  const host = src('packs/rop2/host/session-bridge.js');
  const start = host.indexOf('selectState() {');
  const end = host.indexOf('selectMove(row)', start);
  assert.ok(start !== -1 && end > start, 'rop2 selectState block found');
  const body = host.slice(start, end);
  for (const key of TABLES.rop2SelectKeys) {
    assert.match(body, new RegExp(`\\b${key}\\s*:`), `producer supplies ${key}`);
  }
  const adapter = src('packs/rop2/ui/host/select.js');
  for (const key of TABLES.rop2SelectKeys) {
    assert.ok(adapter.includes(`sel.${key}`) || adapter.includes(`sel?.${key}`), `consumer reads ${key}`);
  }
});

test('p2 popup seam: creation sites set the keys the painter reads', () => {
  const reader = src('packs/rop2/render/acquisition.js');
  for (const key of ['type', 'itemId', 'characterRow', 'keywordId', 'profileId']) {
    assert.ok(reader.includes(key), `painter reads ${key}`);
  }
  const vmPaint = src('packs/rop2/core/vm.js');
  assert.ok(vmPaint.includes('{itemId}') || vmPaint.includes('itemId'), 'type-0 sets itemId');
  assert.ok(vmPaint.includes('characterRow'), 'type-1/3 set characterRow');
  assert.ok(vmPaint.includes('keywordId'), 'type-2 sets keywordId');
  assert.ok(vmPaint.includes('profileId'), 'type-3 sets profileId');
});

/* ---------------- callSeam silence contract ----------------------------- */

test('callSeam: a missing method returns null (the silent leg every seam inherits)', () => {
  assert.equal(callSeam(undefined, 'selectState'), null);
  assert.equal(callSeam({}, 'selectState'), null);
  assert.equal(callSeam({ selectState: 42 }, 'selectState'), null);
});

test('callSeam: a present method that throws propagates (loud leg)', () => {
  const boom = new Error('rop2 host seam MISSING: title action "options" has no wired surface');
  assert.throws(() => callSeam({ titleActivate() { throw boom; } }, 'titleActivate', 'options'), /no wired surface/);
});

/* ---------------- DEFECT (silent, latent): rop4 lane-name drift --------- */

function synthMap(id) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshRoP4() {
  const session = new RoP4GameSession({
    maps: [synthMap(7)],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  session.enterMap(7);
  return session;
}

test('FIXED p4 lanes: table and wire both say situBBytes', () => {
  // The ROP4_SAVED_LANES table (save4.js, the documented "VM seam contract")
  // names the situ-B lane 'situBBytes4', but exportRoP4Checkpoint emits it
  // as 'situBBytes' (and importRoP4Checkpoint reads 'situBBytes'). Any
  // generic lane-reader using the table name reads undefined SILENTLY
  // (no throw anywhere on this path). Latent today: the envelope carries
  // the checkpoint verbatim and diffRoP4Checkpoint tolerates both spellings.
  // Was a DEFECT pin: the table said situBBytes4 while the wire said
  // situBBytes, so a generic lane-reader would have read undefined SILENTLY.
  // Renamed in save4.js. A move back re-opens the silent drop.
  assert.ok(ROP4_SAVED_LANES.includes('situBBytes'), 'table spells situBBytes');
  assert.ok(!ROP4_SAVED_LANES.includes('situBBytes4'), 'the typo is gone');
  const checkpoint = freshRoP4().exportRoP4Checkpoint();
  assert.ok(Object.hasOwn(checkpoint, 'situBBytes'), 'wire key is situBBytes');
  assert.ok(!Object.hasOwn(checkpoint, 'situBBytes4'), 'wire never carries situBBytes4');
  assert.deepEqual([...TABLES.rop4WireKeys].sort(), Object.keys(checkpoint).filter((k) => k !== 'version' && k !== 'kind').sort());
});

/* ---------------- DEFECT (silent, latent): rop3 select unmounted -------- */

test('FIXED p3 lanes: ROP3_SAVED_LANES names equal the checkpoint wire keys', () => {
  // The pack-4 key-symmetry pattern applied to the pack-3 save lanes: the
  // table (saves3.js, derived from the codec) and the wire
  // (exportRoP3Checkpoint) must name the same 49 lanes, or a generic
  // lane-reader drops state SILENTLY (the p4 situBBytes-class defect).
  // Was uncovered: no ROP3_SAVED_LANES table and no checkpoint pair existed.
  const session = new RoP3GameSession({
    maps: [{
      id: 5, imageId: 0, doors: [],
      functions: { count: 0, chunks: [] },
      conditions: { count: 0, chunks: [] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK,
    clearCount: 0,
  });
  session.enterMap(5);
  const checkpoint = session.exportRoP3Checkpoint();
  const wire = Object.keys(checkpoint).filter((k) => k !== 'kind' && k !== 'version' && k !== 'unsourced');
  assert.deepEqual([...wire].sort(), ROP3_SAVED_LANES.map((l) => l.name).sort());
  assert.equal(ROP3_SAVED_LANES.length, 49);
});

test('FIXED p3 select: adapter wired in composition root and exercises live select seams', () => {
  // Commit aca4d95c2 intentionally wired createRoP3SelectAdapter into createRoP3HostAdapters.
  const adapters = createRoP3HostAdapters({}, { only: ['select'] });
  assert.ok(adapters.select, 'select adapter registered in composition root');
  assert.deepEqual(Object.keys(adapters), ['select']);

  // Missing seam methods default to silent closed (preserves missing-seam controls)
  const published = {};
  const unmounted = createRoP3HostAdapters({ session: {}, publish: (k, v) => { published[k] = v; } }, { only: ['select'] });
  const missingAdapter = unmounted.select;
  assert.equal(missingAdapter.mount(), true);
  assert.equal(missingAdapter.paint(), null, 'silent: no select painted, no throw');
  assert.equal(published.rop3Select, 'closed', 'silent: publishes closed');
  assert.equal(missingAdapter.handlePointer(10, 10), null, 'silent: taps swallowed');
  assert.equal(missingAdapter.handleKey('OK'), null, 'silent: keys swallowed');

  // Live select seams exercise the wired adapter
  const live = { id: 3, options: [{ labelText: 'first' }, { labelText: 'second' }], selected: 2, closePhase: 0 };
  const calls = [];
  const liveRoot = createRoP3HostAdapters({ session: {
    selectState: () => live,
    selectShift: delta => { calls.push(['shift', delta]); live.selected += delta; },
    selectConfirm: (row, id) => { calls.push(['confirm', row, id]); live.closePhase = 1; },
    selectBack: () => calls.push(['back']),
  } }, { only: ['select'], autoMount: true });
  assert.equal(liveRoot.select.handleKey('OK'), 'ignored');
  assert.equal(liveRoot.select.handleKey('down'), 'shift:first');
  assert.equal(liveRoot.select.handleKey('OK'), 'confirm');
  assert.equal(liveRoot.select.handleKey('CLR'), 'answered');
  assert.deepEqual(calls, [['shift', -2], ['confirm', 0, 3]]);
});

/* ---------------- DEFECT (silent, latent): stats.hasQuestion ------------ */

test('DEFECT p4 dialogue: documented stats.hasQuestion is never emitted', () => {
  // The layoutRoP4Dialogue docstring promises
  // stats {lineCount, pageCount, nonEmptyPages, pauseCount, hasQuestion}
  // but the emitted stats literal has no hasQuestion: any reader gets
  // undefined SILENTLY. Latent: no reader exists today.
  const doc = src('packs/rop4/render/dialogue.js');
  assert.ok(doc.includes('hasQuestion'), 'docstring promises hasQuestion');
  const laid = layoutRoP4Dialogue([{ t: 'text', s: 'hi' }], 'probe');
  assert.deepEqual(Object.keys(laid.stats).sort(), ['lineCount', 'nonEmptyPages', 'pageCount', 'pauseCount']);
  assert.equal(laid.stats.hasQuestion, undefined, 'silent undefined, no throw');
});

/* ---------------- throw-class pins (loud, self-correcting) -------------- */

test('p4 profile: loader output cannot feed the importer (throws, loud, latent)', () => {
  // boot saveOptionsProfile hands saveRoP4Profile a version-less
  // {endings, options} (accepted: the envelope adds its own version), but
  // loadRoP4Profile RETURNS a version-less {options, endings, via} while
  // importRoP4Profile demands PROFILE_VERSION. No caller feeds one into
  // the other today (boot applies stored options via
  // applyStoredOptionsToAudio), so a future mis-wire throws instead of
  // defaulting.
  const session = freshRoP4();
  assert.throws(() => session.importRoP4Profile({ endings: [], options: [] }), /unsupported profile version/);
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(String(k), String(v)); },
    removeItem: (k) => { store.delete(String(k)); },
  };
  assert.equal(saveRoP4Profile(storage, { endings: new Array(11).fill(0), options: [1] }), true);
  const loaded = loadRoP4Profile(storage);
  assert.ok(!('version' in loaded), 'loader output carries no version');
  assert.throws(() => session.importRoP4Profile(loaded), /unsupported profile version/);
});

test('p2 title: unwired menu targets throw out of the seam (loud)', () => {
  // activateMainMenuRow handles start/help/network/cash-shop/quit in the
  // adapter itself; options and any other unwired main-menu row (and the
  // start-menu collection arm) fall through to
  // callSeam(t.ctx.session, 'titleActivate',
  // target, row), and the app seam throws `MISSING` for unwired targets:
  // the tap dies LOUDLY (no silent default). Sibling-owned surfaces may
  // wire them later; until then the throw is the contract.
  const host = src('packs/rop2/host/session-bridge.js');
  assert.ok(host.includes('title action "${String(target)}" has no wired surface'), 'app seam throws for unwired targets');
  const title = src('packs/rop2/ui/host/title.js');
  assert.ok(title.includes("callSeam(t.ctx.session, 'titleActivate', target, row)"), 'adapter forwards raw (throw propagates)');
});

/* Move-back-means: this is the flip of the old "relies on boot defaults, no
 * silent caller override" pin. D3 of sweep-dialogue-select (host integration)
 * threaded the live dialogue.opcode + mode + the LIVE canvas width into
 * rop2DialoguePageView exactly so the page walk matches the painter's +0xa8
 * budget / +0xa0 wrap ladder — the boot default (unknown-op arms) is now the
 * documented FALLBACK, not the live agreement, and pinning the 2-arg call
 * shape back would resurrect the extra OK taps on 4+-line op37/41 boxes
 * (49 opening lines incl. text 88). */
test('rop2 dialogue paging threads the live opcode/mode/width from the VM wait (D3)', () => {
  const host = src('packs/rop2/host/input-router.js');
  assert.match(host, /rop2DialoguePageView\(snap\.dialogue\.rawText, c\.state\.dialogue\.pageIndex, \{/,
    'the one live caller passes the opts object (boot default is only the fallback)');
  assert.match(host, /op: snap\.dialogue\.opcode/, 'opcode rides the snapshot into the page budget');
  assert.match(host, /rop2TextBoxWrapWidth\(snap\.dialogue\.opcode, \{ mode: snap\.dialogue\.mode, lcdW: c\.canvas\.width \}\)/,
    'wrap width resolves through the ladder with the LIVE canvas width (never a bake)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

test('navigateToPackSelector preserves root and subpath pathnames and falls back safely', () => {
  assert.equal(navigateToPackSelector({ locationObj: null }), false);

  const rootCalls = [];
  const rootLocation = {
    pathname: '/',
    href: 'http://example.test/?game=1',
    assign(url) { rootCalls.push(url); },
  };
  assert.equal(navigateToPackSelector({ locationObj: rootLocation }), true);
  assert.deepEqual(rootCalls, ['/']);

  const subpathCalls = [];
  const subpathLocation = {
    pathname: '/roomofprey/',
    href: 'http://example.test/roomofprey/?game=4',
    assign(url) { subpathCalls.push(url); },
  };
  assert.equal(navigateToPackSelector({ locationObj: subpathLocation }), true);
  assert.deepEqual(subpathCalls, ['/roomofprey/']);

  const emptyPathCalls = [];
  assert.equal(
    navigateToPackSelector({ locationObj: { pathname: '', assign(url) { emptyPathCalls.push(url); } } }),
    true,
  );
  assert.deepEqual(emptyPathCalls, ['?select=1']);

  const hrefLocation = { pathname: '/roomofprey/', href: '/roomofprey/?game=2' };
  assert.equal(navigateToPackSelector({ locationObj: hrefLocation }), true);
  assert.equal(hrefLocation.href, '/roomofprey/');

  assert.equal(
    navigateToPackSelector({
      locationObj: {
        pathname: '/',
        assign() { throw new Error('blocked'); },
      },
    }),
    false,
  );
  assert.equal(navigateToPackSelector({ locationObj: { pathname: '/' } }), false);
});

test('isPlainEscapeKey ignores modified, repeat, non-Escape, and editable targets', () => {
  assert.equal(isPlainEscapeKey({ key: 'Escape' }, null), true);
  assert.equal(isPlainEscapeKey({ key: 'Enter' }, null), false);
  assert.equal(isPlainEscapeKey({ key: 'Escape', repeat: true }, null), false);
  assert.equal(isPlainEscapeKey({ key: 'Escape', ctrlKey: true }, null), false);
  assert.equal(isPlainEscapeKey({ key: 'Escape', altKey: true }, null), false);
  assert.equal(isPlainEscapeKey({ key: 'Escape', metaKey: true }, null), false);
  assert.equal(isPlainEscapeKey({ key: 'Escape', shiftKey: true }, null), false);
  assert.equal(isPlainEscapeKey({ key: 'Escape', target: { tagName: 'INPUT' } }, null), false);
  assert.equal(isPlainEscapeKey({ key: 'Escape', target: { isContentEditable: true } }, null), false);
  assert.equal(isPlainEscapeKey({ key: 'Escape' }, { activeElement: { tagName: 'TEXTAREA' } }), false);
});

test('CSS hides #rop4-shell, #rop5-shell, and #rop6-shell outside ?inspect=1', () => {
  const cssPath = join(dirname(fileURLToPath(__TESTS_URL)), '..', 'public', 'styles.css');
  const css = readFileSync(cssPath, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const hiddenSelectors = new Set();
  for (const [, selectorList, body] of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    if (!/\bdisplay\s*:\s*none\b/.test(body)) continue;
    for (const part of selectorList.split(',')) {
      hiddenSelectors.add(part.trim().replace(/\s+/g, ' '));
    }
  }

  for (const shellId of ['#rop4-shell', '#rop5-shell', '#rop6-shell']) {
    assert.equal(
      hiddenSelectors.has(`html:not([data-inspect="1"]) ${shellId}`),
      true,
      `${shellId} hidden under html:not([data-inspect="1"])`,
    );
    assert.equal(
      hiddenSelectors.has(`html[data-inspect="1"] ${shellId}`),
      false,
      `${shellId} remains visible in ?inspect=1`,
    );
  }
});

test('Pack 3 eventLogicalPoint and createHostShell clamp detached coordinates to [0..239, 0..399]', () => {
  const rect = { left: 0, top: 0, width: 240, height: 400 };
  const canvas = {
    width: 240,
    height: 400,
    getContext: () => null,
    getBoundingClientRect: () => ({ ...rect }),
    addEventListener() {},
  };
  assert.deepEqual(eventLogicalPoint({ clientX: -12, clientY: 500 }, 240, 400, { surface: canvas, packId: 3 }), { x: 0, y: 399 });
  assert.deepEqual(eventLogicalPoint({ clientX: 300, clientY: -8 }, 240, 400, { surface: canvas, packId: 3 }), { x: 239, y: 0 });

  const doc = {
    documentElement: { setAttribute() {}, removeAttribute() {}, getAttribute: () => null, dataset: {} },
    getElementById: (id) => (id === 'game' ? canvas : null),
    querySelector: () => null,
    addEventListener() {},
    removeEventListener() {},
    createElement: () => ({ style: {}, setAttribute() {}, removeAttribute() {}, append() {}, remove() {} }),
  };
  const win = { location: { search: '?inspect=1', pathname: '/' }, addEventListener() {}, removeEventListener() {} };
  const shell = createHostShell({ pack: ROP3_PACK, setDataPack: false, doc, win });
  try {
    assert.deepEqual(shell.eventLogicalPoint({ clientX: -12, clientY: 500 }), { x: 0, y: 399 });
    assert.deepEqual(shell.eventLogicalPoint({ clientX: 300, clientY: -8 }), { x: 239, y: 0 });
  } finally {
    shell.dispose();
  }
});

test('Pack 3 marginListener ignores non-primary pointer buttons and handles primary clicks', () => {
  const rect = { left: 0, top: 0, width: 240, height: 400 };
  const canvas = {
    width: 240,
    height: 400,
    getContext: () => null,
    getBoundingClientRect: () => ({ ...rect }),
    addEventListener() {},
  };
  const listeners = new Map();
  const doc = {
    documentElement: { setAttribute() {}, removeAttribute() {}, getAttribute: () => null, dataset: {} },
    getElementById: (id) => (id === 'game' ? canvas : null),
    querySelector: () => null,
    addEventListener: (kind, fn) => listeners.set(kind, fn),
    removeEventListener: (kind, fn) => {
      if (listeners.get(kind) === fn) listeners.delete(kind);
    },
    createElement: () => ({ style: {}, setAttribute() {}, removeAttribute() {}, append() {}, remove() {} }),
  };
  const win = { location: { search: '', pathname: '/' }, addEventListener() {}, removeEventListener() {} };
  const shell = createHostShell({ pack: ROP3_PACK, setDataPack: false, doc, win });
  const hits = [];
  shell.setMarginTapHandler((point) => hits.push(point));
  const stageTarget = { tagName: 'MAIN', isContentEditable: false, closest: () => null };
  try {
    const pointerdown = listeners.get('pointerdown');
    assert.equal(typeof pointerdown, 'function');
    pointerdown({ target: stageTarget, button: 2, clientX: 50, clientY: 60 });
    pointerdown({ target: stageTarget, button: 1, clientX: 50, clientY: 60 });
    assert.equal(hits.length, 0);
    pointerdown({ target: stageTarget, button: 0, clientX: 50, clientY: 60 });
    assert.deepEqual(hits, [{ x: 50, y: 60 }]);
  } finally {
    shell.dispose();
  }
});
