// Consolidated unit suite (24 source files): tests/unit/rop1/rop1-slices-s10-17-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { LOCK_ANSWERS, PUZ_SOLUTION_TRACE } from '../../../src/packs/rop1/domain/minigames/constants.js';
import { createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/controller.js';
import { slateLimitsFromAssets } from '../../../src/packs/rop1/presentation/minigames/index.js';
import { buildLockDrawList, LOCK_CONFIRM, lockArrowRects, lockDigitRect, lockHitFromPoint } from '../../../src/packs/rop1/domain/minigames/lock.js';
import { PUZZLE_CONFIRM, puzzleHitFromPoint } from '../../../src/packs/rop1/domain/minigames/puzzle.js';
import * as puzzle from '../../../src/packs/rop1/domain/minigames/puzzle.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { slateBoxRect, slateHitFromPoint } from '../../../src/packs/rop1/domain/minigames/slate.js';
import { buildSteamDrawList, createSteamVisual, steamHitFromPoint } from '../../../src/packs/rop1/domain/minigames/steam.js';
import { mountMiniGame } from '../../../src/packs/rop1/presentation/minigames/view.js';
import { buildWallDrawList, createWallVisual, wallHitFromPoint, wallVisualAdvanceAfterPaint, wallVisualOnHit } from '../../../src/packs/rop1/domain/minigames/wall.js';
import { native565SurfaceFor } from '../../../src/packs/rop1/presentation/render/native-presentation.js';
import { applyPngColorkey, bgmAudio, groupChildren, loadManifest } from '../../../src/resources/assets.js';
import { loadSprites } from '../../../src/resources/sprites.js';
import { createBusyFrame, installBusyFrameInput } from '../../../src/packs/rop1/presentation/ui/busy-frame.js';
import { createGestureGate, installHostGestureBoundary, observeHostLayout } from '../../../src/ui/gesture-gate.js';
import { isPhoneKeyEvent } from '../../../src/packs/rop1/presentation/ui/native-phone-keys.js';
import * as audit from '../../../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import { createRasterMiniEnvironment } from '../../../tools/rop-audit/rop1-ui-cpu-audit.mjs';
import { createRop1HostContext, settle } from '../../helpers/rop1-host-test-harness.js';
import { installRop1AudioLane } from '../../../src/packs/rop1/adapters/audio.js';
import { installRop1OptionsSavesLane } from '../../../src/packs/rop1/adapters/options-saves.js';
import { miniHost } from '../../helpers/s21-mini-host.js';
import assert from 'node:assert/strict';
import fs, { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import test, { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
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

// --- tests/rop1-s13-b329-steam-outside.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s13-b329-steam-outside", async () => {
// Approved ROP1-B329 (S13-01): a tap on the topmost drawn steam patch
// outside the 120x146 picture selects that patch's cell.
// Native: MiniGame_Render 0x553e4..0x55480 draws the steam sprite for cell i
// at (x+1+DRY_FIXED_X[i&1], y-16+DRY_FIXED_Y[i>>1]) = (153,146) for cell 1,
// so the stage-2 image i/_IMG_M_1_01[2] (sprite part dx=-26, dy=-20) is
// painted from (127,126) filtered by DRY_ALPHA=180. Its row 0 lies at
// y=126, one row above the picture (60,127) that
// MiniGame_checkTouchRegion 0x52cb4..0x52d98 accepts (py >= 127). The APK
// therefore paints a 42-pixel row (x 132..173, y 126) that no touch reaches.
// The port tests the topmost drawn patch before the picture gate, so a tap
// on any painted patch pixel also outside the picture selects that cell.

function decodePng(buf) {
  if (buf[0] !== 0x89) throw new Error('png sig');
  let off = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idats = [];
  let palette = null;
  let trns = null;
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') idats.push(data);
    else if (type === 'PLTE') palette = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (bitDepth !== 8) throw new Error(`png ${width}x${height} bd${bitDepth} ct${colorType}`);
  const raw = zlib.inflateSync(Buffer.concat(idats));
  if (colorType === 3) {
    if (!palette) throw new Error(`palette png ${width}x${height} missing PLTE`);
    const paletteCount = palette.length / 3;
    const out = Buffer.alloc(width * height * 4);
    let pos = 0;
    let prevRow = Buffer.alloc(width);
    for (let y = 0; y < height; y += 1) {
      const filt = raw[pos];
      pos += 1;
      const row = raw.subarray(pos, pos + width);
      const cur = Buffer.alloc(width);
      for (let x = 0; x < width; x += 1) {
        const a = x >= 1 ? cur[x - 1] : 0;
        const b = prevRow[x];
        const c = x >= 1 ? prevRow[x - 1] : 0;
        let v;
        if (filt === 0) v = row[x];
        else if (filt === 1) v = (row[x] + a) & 0xff;
        else if (filt === 2) v = (row[x] + b) & 0xff;
        else if (filt === 3) v = (row[x] + ((a + b) >> 1)) & 0xff;
        else if (filt === 4) {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          v = (row[x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
        } else throw new Error(`filt ${filt}`);
        cur[x] = v;
        if (v >= paletteCount) throw new Error(`palette index ${v}`);
        const o = (y * width + x) * 4;
        out[o] = palette[v * 3];
        out[o + 1] = palette[v * 3 + 1];
        out[o + 2] = palette[v * 3 + 2];
        out[o + 3] = trns && v < trns.length ? trns[v] : 255;
      }
      prevRow = cur;
      pos += width;
    }
    return { width, height, rgba: out };
  }
  if (colorType !== 6) throw new Error(`png ${width}x${height} bd${bitDepth} ct${colorType}`);
  const stride = width * 4;
  const out = Buffer.alloc(height * stride);
  let pos = 0;
  for (let y = 0; y < height; y += 1) {
    const filt = raw[pos];
    pos += 1;
    const row = raw.subarray(pos, pos + stride);
    const prev = y === 0 ? Buffer.alloc(stride) : out.subarray((y - 1) * stride, y * stride);
    const cur = out.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x += 1) {
      const a = x >= 4 ? cur[x - 4] : 0;
      const b = prev[x];
      const c = x >= 4 ? prev[x - 4] : 0;
      let v = row[x];
      if (filt === 0) cur[x] = v;
      else if (filt === 1) cur[x] = (v + a) & 0xff;
      else if (filt === 2) cur[x] = (v + b) & 0xff;
      else if (filt === 3) cur[x] = (v + ((a + b) >> 1)) & 0xff;
      else if (filt === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        cur[x] = (v + pr) & 0xff;
      } else throw new Error(`filt ${filt}`);
    }
    pos += stride;
  }
  return { width, height, rgba: out };
}

const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifestJson = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const byName = loadSprites(spritesJson);
const entries = [0, 1, 2, 3, 4, 5].map((i) => byName.get(`s/_SPR_M_1_0${i}`));
const toolEntry = byName.get('s/_SPR_M_1_06');
const imgById = new Map(manifestJson.images.map((im) => [im.id, im]));

function decodedGroup(recordName) {
  const rec = manifestJson.records.find((r) => r.name === recordName);
  assert.ok(rec, `manifest record ${recordName}`);
  return rec.imageIds.map((id) => {
    const im = imgById.get(id);
    const buf = fs.readFileSync(new URL(`../public${im.src}`, __TESTS_URL));
    const d = decodePng(buf);
    assert.equal(d.width, im.width, `manifest width for ${im.src}`);
    assert.equal(d.height, im.height, `manifest height for ${im.src}`);
    const data = new Uint8ClampedArray(d.rgba);
    applyPngColorkey(data, { preserveAlpha: true });
    return { w: d.width, h: d.height, data };
  });
}

const steamPixels = [0, 1, 2, 3, 4, 5].map((i) => decodedGroup(`i/_IMG_M_1_0${i}`));
steamPixels[6] = [decodedGroup('i/_IMG_M_1_06')[0]];

test('Approved ROP1-B329: painted row y=126 selects cell 1, undrawn pixels select nothing', () => {
  // Cell 1 dried (stage 2), everything else cold. Tool on cell 0.
  const dl = buildSteamDrawList({
    heat: [0, 2000, 0, 0, 0, 0], selected: 0, holding: false,
    visual: createSteamVisual(), steamEntries: entries, toolEntry,
  });
  // (150,126) is on cell 1's painted top row (x 132..173, y 126).
  assert.equal(steamHitFromPoint(150, 126, { drawList: dl, steamPixels }), 1);
  // One row above the patch is undrawn.
  assert.equal(steamHitFromPoint(150, 125, { drawList: dl, steamPixels }), null);
  // Left of the patched image, row 126 is undrawn.
  assert.equal(steamHitFromPoint(100, 126, { drawList: dl, steamPixels }), null);
  // Without a draw context the picture gate still applies.
  assert.equal(steamHitFromPoint(150, 126), null);
  // Inside the picture the drawn patch still wins as before.
  assert.equal(steamHitFromPoint(150, 151, { drawList: dl, steamPixels }), 1);
});

function clock() {
  let now = 100050;
  let next = 0;
  const pending = new Map();
  return {
    now: () => now,
    scheduler: {
      requestFrame(fn) { pending.set(++next, fn); return next; },
      cancelFrame(id) { pending.delete(id); },
    },
    frame(dt = 55) {
      now += dt;
      const due = [...pending.values()];
      pending.clear();
      for (const fn of due) fn(now);
    },
  };
}

test('mounted Approved ROP1-B329: tap on the painted row starts cell 1 heat', async () => {
  const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
  const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL))));
  const sprites = new Map(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL))).sprites.map((s) => [s.name, s]));
  const env = createRasterMiniEnvironment(ROOT);
  const time = clock();
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, {
    id: 1,
    nativeDryerInput: true,
    now: time.now,
    scheduler: time.scheduler,
    assets: {
      groupChildren(name) { return groupChildren(manifest, name).map((item) => ({ url: item.src, format: item.format })); },
      sprite(name) { return sprites.get(name); },
    },
  });
  const values = (s) => { const v = s.snapshot(); return { popup: v.popup, selected: v.selected, heat: [...v.heat], holding: v.holding ? v.holding.index : null }; };
  try {
    await env.raster.settle();
    time.frame(0);
    const canvas = handle.currentCanvas();
    assert.ok(canvas, 'frame canvas exists');
    const emit = (target, type, x, y, pointerId = 7) => target.dispatchEvent({
      type, pointerId, bubbles: true, clientX: x, clientY: y,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.bubbles = false; },
    });
    emit(canvas, 'pointerdown', 10, 10, 7);
    emit(canvas, 'pointerup', 10, 10, 7);
    time.frame();
    assert.equal(values(handle.session).popup, -1);
    // Dry cell 1 to stage 2 by holding its grid center.
    emit(canvas, 'pointerdown', 150, 151, 7);
    let staged = 0;
    while (values(handle.session).heat[1] < 1500 && staged < 80) { time.frame(); staged += 1; }
    emit(canvas, 'pointerup', 150, 151, 7);
    time.frame();
    assert.ok(values(handle.session).heat[1] >= 1500, 'cell 1 must reach stage 2');
    assert.equal(values(handle.session).selected, 1);
    // Tap the painted row above the picture: must select and heat cell 1.
    const heatBefore = values(handle.session).heat[1];
    emit(canvas, 'pointerdown', 150, 126, 7);
    assert.equal(values(handle.session).selected, 1, 'painted row must select cell 1');
    assert.equal(values(handle.session).holding, 1, 'painted row must start heating cell 1');
    emit(canvas, 'pointerup', 150, 126, 7);
    time.frame();
    const after = values(handle.session);
    assert.ok(after.heat[1] >= heatBefore, 'cell 1 heat must not drop on the painted-row tap');
  } finally {
    handle.destroy();
    env.restore();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s13-b330-timeout-win.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s13-b330-timeout-win", async () => {
/**
 * Approved ROP1-B330 (S13-04): winning in the frame the gas clock runs out
 * counts as a win. Native: MiniGame_Process 0x53c78 opens success popup 2
 * (SetPop), MiniGame_SetPop 0x53890..0x53894 pauses the clock banking
 * elapsed >= limit, MiniGame_Render 0x55014..0x55038 draws the popup then
 * GameFrame_drawTimer 0x3d60c..0x3d6cc expires even for a paused clock
 * (switch 110, game over 0). The port leaves the success result standing:
 * a zero timer readout while popup 2 is open is not a timeout.
 */

// The genuine modular Pack-1 stack supplies miniTimerPaintIsCurrent on the
// host context; this fixture only installs its session/owner/strip seams.
function makeHost(forId = 0) {
  const strip = { width: 107, height: 11 };
  const timerRun = { minutes: 1 };
  const miniSession = { id: forId };
  const fakeSession = {
    gamePack: { id: 1 },
    snapshot: () => ({ wait: 'minigame', pendingRequest: { type: 'minigame', id: forId } }),
  };
  const owner = {
    consumed: false, failed: false, sessionRef: fakeSession, token: 1,
    miniSession, id: forId, timer: timerRun, mounted: false,
  };
  const ctx = createRop1HostContext({
    halt: null, screen: 'game', session: fakeSession, request: 1,
    timerRun, mg: null,
  });
  // The boot lane publishes its own gate (token not 1); restore the fixture
  // gate, and publish the decoded strip identity the receipt check compares.
  ctx.gate = { isCurrent: (t) => t === 1, issue: () => 1 };
  ctx.state.minigame.mgTimerStripDecoded = strip;
  return { ctx, owner, miniSession, strip };
}

function receipt({ popup, expiryRemainingMs, strip, miniSession, id = 0 }) {
  return {
    session: miniSession,
    snapshot: { id, popup },
    stripReady: true,
    expiryRemainingMs,
    remainingMs: expiryRemainingMs,
    strip,
    canvas: null,
  };
}

test('Approved ROP1-B330: zero readout under success popup 2 is not a timeout', () => {
  const { ctx, owner, miniSession, strip } = makeHost();
  // Clock reaches zero in the frame the success popup opened: isCurrent is false.
  assert.equal(
    ctx.miniTimerPaintIsCurrent(owner, receipt({ popup: 2, expiryRemainingMs: 0, strip, miniSession })),
    false,
    'popup-2 zero readout must not qualify as a timeout',
  );
  // Same zero readout with no success popup open still times out.
  assert.equal(
    ctx.miniTimerPaintIsCurrent(owner, receipt({ popup: -1, expiryRemainingMs: 0, strip, miniSession })),
    true,
    'popup -1 zero readout still qualifies as a timeout',
  );
  // Positive remaining never times out, win or not.
  assert.equal(
    ctx.miniTimerPaintIsCurrent(owner, receipt({ popup: 2, expiryRemainingMs: 200, strip, miniSession })),
    false,
  );
  assert.equal(
    ctx.miniTimerPaintIsCurrent(owner, receipt({ popup: -1, expiryRemainingMs: 200, strip, miniSession })),
    false,
  );
});

test('Approved ROP1-B330: only gas-clock IDs 0/1/2 stand as wins', () => {
  // IDs 4/5/6 keep the timeout even under popup 2 (not the gas-clock surface of S13-04).
  for (const id of [4, 5, 6]) {
    const { ctx, owner, miniSession, strip } = makeHost(id);
    assert.equal(
      ctx.miniTimerPaintIsCurrent(owner, receipt({ popup: 2, expiryRemainingMs: 0, strip, miniSession, id })),
      true,
      `ID${id} popup-2 zero still qualifies as a timeout`,
    );
  }
  for (const id of [1, 2]) {
    const { ctx, owner, miniSession, strip } = makeHost(id);
    assert.equal(
      ctx.miniTimerPaintIsCurrent(owner, receipt({ popup: 2, expiryRemainingMs: 0, strip, miniSession, id })),
      false,
      `ID${id} popup-2 zero must not qualify as a timeout`,
    );
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s13-b392-hammer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s13-b392-hammer", async () => {
// Approved ROP1-B392 (S13-V01): mounted + pure production path — the hammer
// drawn LAST strikes its own selected cell on an opaque pixel.
// Native: MiniGame_checkTouchPoint 0x532a4..0x53348 maps Break[1]=row*2+col
// on a 60x48 grid and MiniGame_Render 0x55164..0x551a4 draws six walls in
// ORDER_DRAW [1,0,2,3,5,4], then 0x551b8..0x55228 draws the hammer LAST at
// (x0+DRY_FIXED_X[sel%2]-5, y0+DRY_FIXED_Y[sel/2]-5) via SS_DrawSprite
// (seq Break[8], frame Break+0x34). Port must test the hammer's opaque pixel
// first and strike its own selected cell, then fall back to the B290 wall test.

function decodePng(buf) {
  if (buf[0] !== 0x89) throw new Error('png sig');
  let off = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idats = [];
  let palette = null;
  let trns = null;
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') idats.push(data);
    else if (type === 'PLTE') palette = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (bitDepth !== 8) throw new Error(`png ${width}x${height} bd${bitDepth} ct${colorType}`);
  const raw = zlib.inflateSync(Buffer.concat(idats));
  if (colorType === 3) {
    if (!palette) throw new Error(`palette png ${width}x${height} missing PLTE`);
    const paletteCount = palette.length / 3;
    const out = Buffer.alloc(width * height * 4);
    let pos = 0;
    let prevRow = Buffer.alloc(width);
    for (let y = 0; y < height; y += 1) {
      const filt = raw[pos];
      pos += 1;
      const row = raw.subarray(pos, pos + width);
      const cur = Buffer.alloc(width);
      for (let x = 0; x < width; x += 1) {
        const a = x >= 1 ? cur[x - 1] : 0;
        const b = prevRow[x];
        const c = x >= 1 ? prevRow[x - 1] : 0;
        let v;
        if (filt === 0) v = row[x];
        else if (filt === 1) v = (row[x] + a) & 0xff;
        else if (filt === 2) v = (row[x] + b) & 0xff;
        else if (filt === 3) v = (row[x] + ((a + b) >> 1)) & 0xff;
        else if (filt === 4) {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          v = (row[x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
        } else throw new Error(`filt ${filt}`);
        cur[x] = v;
        if (v >= paletteCount) throw new Error(`palette index ${v}`);
        const o = (y * width + x) * 4;
        out[o] = palette[v * 3];
        out[o + 1] = palette[v * 3 + 1];
        out[o + 2] = palette[v * 3 + 2];
        out[o + 3] = trns && v < trns.length ? trns[v] : 255;
      }
      prevRow = cur;
      pos += width;
    }
    return { width, height, rgba: out };
  }
  if (colorType !== 6) throw new Error(`png ${width}x${height} bd${bitDepth} ct${colorType}`);
  const stride = width * 4;
  const out = Buffer.alloc(height * stride);
  let pos = 0;
  for (let y = 0; y < height; y += 1) {
    const filt = raw[pos];
    pos += 1;
    const row = raw.subarray(pos, pos + stride);
    const prev = y === 0 ? Buffer.alloc(stride) : out.subarray((y - 1) * stride, y * stride);
    const cur = out.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x += 1) {
      const a = x >= 4 ? cur[x - 4] : 0;
      const b = prev[x];
      const c = x >= 4 ? prev[x - 4] : 0;
      let v = row[x];
      if (filt === 0) cur[x] = v;
      else if (filt === 1) cur[x] = (v + a) & 0xff;
      else if (filt === 2) cur[x] = (v + b) & 0xff;
      else if (filt === 3) cur[x] = (v + ((a + b) >> 1)) & 0xff;
      else if (filt === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        cur[x] = (v + pr) & 0xff;
      } else throw new Error(`filt ${filt}`);
    }
    pos += stride;
  }
  return { width, height, rgba: out };
}

const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifestJson = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const byName = loadSprites(spritesJson);
const wallEntry = byName.get('s/_SPR_M_0_00');
const hammerEntry = byName.get('s/_SPR_M_0_01');
const imgById = new Map(manifestJson.images.map((im) => [im.id, im]));

function loadDecoded(recordName) {
  const rec = manifestJson.records.find((r) => r.name === recordName);
  assert.ok(rec, `manifest record ${recordName}`);
  return rec.imageIds.map((id) => {
    const im = imgById.get(id);
    const buf = fs.readFileSync(new URL(`../public${im.src}`, __TESTS_URL));
    const d = decodePng(buf);
    assert.equal(d.width, im.width, `manifest width for ${im.src}`);
    assert.equal(d.height, im.height, `manifest height for ${im.src}`);
    return { width: d.width, height: d.height, rgba: d.rgba };
  });
}

const wallDecoded = loadDecoded('i/_IMG_M_0_00');
const hamDecoded = loadDecoded('i/_IMG_M_0_01');

function drawList(selected, visual = createWallVisual(), counters = [0, 0, 0, 0, 0, 0]) {
  return buildWallDrawList({ counters, selected, visual, wallEntry, hammerEntry });
}

describe('Approved ROP1-B392 (S13-V01): hammer pixel drives its own cell', () => {
  it('cursor on wall 0, tap (96,172) strikes wall 0 (hammer covers wall 2 underneath)', () => {
    const dl = drawList(0);
    // Approved ROP1-B392 (S13-V01): APK MiniGame_Render 0x551b8..0x55228 draws the hammer LAST at (83+9,157-20)=(92,137) size 23x45; (96,172) is its opaque pixel (palette alpha 255) while walls 0 and 2 both cover it (topmost 2). Port must strike selected 0, not 2.
    const base = wallHitFromPoint(96, 172, { drawList: dl, images: wallDecoded });
    const withHammer = wallHitFromPoint(96, 172, { drawList: dl, images: wallDecoded, hammerImages: hamDecoded, selected: 0 });
    assert.equal(base, 2, 'base (without hammer test) strikes wall 2 under the hammer');
    assert.equal(withHammer, 0, 'with hammer test (96,172) strikes selected 0');
    // Derivation fallback without explicit selected also works via hammer origin.
    assert.equal(wallHitFromPoint(96, 172, { drawList: dl, images: wallDecoded, hammerImages: hamDecoded }), 0);
    // Without any draw context the grid also maps there to 0, but B290 alone gives 2.
    assert.equal(wallHitFromPoint(96, 172), 0, 'grid alone is 0; B290 alone is 2, hammer test restores 0');
  });

  it('cursor on wall 3, pinned point (160,214) strikes wall 3', () => {
    const dl = drawList(3);
    // Approved ROP1-B392 (S13-V01): the drawn hammer at selected 3 is seq0 image1 at (156,182); pinned pixel (160,214) lies in grid cell 3 while wall 5 is drawn under it.
    assert.equal(wallHitFromPoint(160, 214), 3, 'fixed grid returns 3');
    assert.equal(wallHitFromPoint(160, 214, { drawList: dl, images: wallDecoded }), 5, 'ROP1-B290 returns 5');
    assert.equal(wallHitFromPoint(160, 214, { drawList: dl, images: wallDecoded, hammerImages: hamDecoded, selected: 3 }), 3, 'ROP1-B392 returns 3');
  });

  it('a wall pixel outside the hammer still strikes the drawn wall (B290)', () => {
    const dl = drawList(0);
    // (119,213) is drawn by wall 5, outside the idle hammer rect (x 92-114,y137-181), so hammer test must not intercept it.
    assert.equal(wallHitFromPoint(119, 213, { drawList: dl, images: wallDecoded }), 5);
    assert.equal(wallHitFromPoint(119, 213, { drawList: dl, images: wallDecoded, hammerImages: hamDecoded, selected: 0 }), 5);
    assert.equal(wallHitFromPoint(79, 218, { drawList: dl, images: wallDecoded, hammerImages: hamDecoded, selected: 0 }), 4);
    // Gap fallback still grid when neither hammer nor wall covers.
    assert.equal(wallHitFromPoint(60, 127, { drawList: dl, images: wallDecoded, hammerImages: hamDecoded, selected: 0 }), 0);
  });

  it('swing-frame hammer pixels also strike the selected cell', () => {
    const v = { ...createWallVisual(), hammerSeq: 1, hammerFrame: 0 };
    const dl = drawList(0, v);
    const h = dl.hammer;
    assert.equal(h.parts[0].image, 0, 'seq1 frame0 uses image 0 (26x45 at origin+(-9,-18))');
    let checked = 0;
    for (const part of h.parts) {
      const img = hamDecoded[part.image];
      for (let dy = 0; dy < img.height; dy += 1) {
        for (let dx = 0; dx < img.width; dx += 1) {
          if (img.rgba[(dy * img.width + dx) * 4 + 3] === 0) continue;
          const px = h.x + part.x + dx;
          const py = h.y + part.y + dy;
          if (px < 60 || px >= 180 || py < 127 || py >= 273) continue;
          const b290 = wallHitFromPoint(px, py, { drawList: dl, images: wallDecoded });
          const fixed = wallHitFromPoint(px, py, { drawList: dl, images: wallDecoded, hammerImages: hamDecoded, selected: 0 });
          assert.equal(fixed, 0, `swing hammer pixel (${px},${py}) must strike 0 (B290 alone gave ${b290})`);
          checked += 1;
        }
      }
    }
    assert.ok(checked > 0, 'need swing hammer pixels inside the picture');
  });
});

// Mounted production path (view.js viewWallHitFromPoint -> controller).
// The approved port path supplies hammer alpha and the painted origin with its shake offsets.
const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL))));
const sprites = new Map(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL))).sprites.map((sprite) => [sprite.name, sprite]));

function clockForMounted() {
  let now = 100050;
  let next = 0;
  const pending = new Map();
  return {
    now: () => now,
    scheduler: {
      requestFrame(fn) { pending.set(++next, fn); return next; },
      cancelFrame(id) { pending.delete(id); },
    },
    frame(dt = 55) {
      now += dt;
      const due = [...pending.values()];
      pending.clear();
      for (const fn of due) fn(now);
    },
  };
}

async function mountedWall() {
  const env = createRasterMiniEnvironment(ROOT);
  const time = clockForMounted();
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, {
    id: 0,
    nativeKeyRender: true,
    now: time.now,
    scheduler: time.scheduler,
    assets: {
      groupChildren(name) { return groupChildren(manifest, name).map((item) => ({ url: item.src, format: item.format })); },
      sprite(name) { return sprites.get(name); },
    },
  });
  await env.raster.settle();
  time.frame(0);
  const find = (predicate) => env.support.walk(parent, predicate);
  const canvas = find((e) => e.tagName === 'CANVAS' && (e.className ?? '').split(' ').includes('mg-wall'))[0];
  assert.ok(canvas, 'persistent wall canvas exists');
  const emit = (target, type, x, y) => target.dispatchEvent({
    type, pointerId: 7, bubbles: true, clientX: x, clientY: y,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.bubbles = false; },
  });
  return {
    ...handle,
    env,
    time,
    canvas,
    tap(x, y) { emit(canvas, 'pointerdown', x, y); emit(canvas, 'pointerup', x, y); },
    close() { handle.destroy(); env.restore(); },
  };
}

test('mounted: tap (96,172) on selected 0 strikes wall 0 through view/controller (Approved ROP1-B392)', async () => {
  const h = await mountedWall();
  try {
    assert.equal(h.session.snapshot().popup, 0);
    h.tap(10, 10);
    h.time.frame();
    assert.equal(h.session.snapshot().popup, -1);
    assert.equal(h.session.snapshot().selected, 0);
    // (96,172) is an opaque idle-hammer pixel at selected 0; B290 alone strikes wall 2 under it.
    h.tap(96, 172);
    h.time.frame();
    const snap = h.session.snapshot();
    assert.deepEqual({ selected: snap.selected, counters: snap.counters }, { selected: 0, counters: [1, 0, 0, 0, 0, 0] });
  } finally {
    h.close();
  }
});

test('mounted: wall pixel outside the hammer still strikes the drawn wall (Approved ROP1-B392 + B290)', async () => {
  const h = await mountedWall();
  try {
    h.tap(10, 10);
    h.time.frame();
    // (119,213) is outside the hammer and drawn by wall 5.
    h.tap(119, 213);
    h.time.frame();
    const snap = h.session.snapshot();
    assert.deepEqual({ selected: snap.selected, counters: snap.counters }, { selected: 5, counters: [0, 0, 0, 0, 0, 1] });
  } finally {
    h.close();
  }
});

async function mountedWall565() {
  const env = createRasterMiniEnvironment(ROOT);
  const time = clockForMounted();
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, {
    id: 0,
    nativeKeyRender: true,
    nativeRgb565Presentation: true,
    now: time.now,
    scheduler: time.scheduler,
    assets: {
      groupChildren(name) { return groupChildren(manifest, name).map((item) => ({ url: item.src, format: item.format })); },
      sprite(name) { return sprites.get(name); },
    },
  });
  await env.raster.settle();
  time.frame(0);
  const find = (predicate) => env.support.walk(parent, predicate);
  const canvas = find((e) => e.tagName === 'CANVAS' && (e.className ?? '').split(' ').includes('mg-wall'))[0];
  assert.ok(canvas, 'persistent wall canvas exists');
  const emit = (target, type, x, y) => target.dispatchEvent({
    type, pointerId: 7, bubbles: true, clientX: x, clientY: y,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.bubbles = false; },
  });
  return {
    ...handle,
    env,
    time,
    canvas,
    tap(x, y) { emit(canvas, 'pointerdown', x, y); emit(canvas, 'pointerup', x, y); },
    close() { handle.destroy(); env.restore(); },
  };
}

test('mounted RGB565 frame boundary: opaque painted swing (89,170) strikes selected 0 (Approved ROP1-B392)', async () => {
  const h = await mountedWall565();
  try {
    h.tap(10, 10);
    h.time.frame();
    h.tap(96, 172);
    h.time.frame();
    h.time.frame();
    assert.deepEqual(h.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    h.tap(89, 170);
    h.time.frame();
    const snap = h.session.snapshot();
    assert.deepEqual({ selected: snap.selected, counters: snap.counters }, { selected: 0, counters: [2, 0, 0, 0, 0, 0] });
  } finally {
    h.close();
  }
});

test('mounted RGB565 frame boundary: transparent painted swing (96,172) keeps B290 wall 2 (Approved ROP1-B392)', async () => {
  const h = await mountedWall565();
  try {
    h.tap(10, 10);
    h.time.frame();
    h.tap(96, 172);
    h.time.frame();
    h.time.frame();
    assert.deepEqual(h.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    h.tap(96, 172);
    h.time.frame();
    const snap = h.session.snapshot();
    assert.deepEqual({ selected: snap.selected, counters: snap.counters }, { selected: 2, counters: [1, 0, 1, 0, 0, 0] });
  } finally {
    h.close();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s13-dryer-unmapped-release.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s13-dryer-unmapped-release", async () => {
const key = (value, code = value) => ({ key: value, code });
const enter = key('Enter');

function harness({ intro = false, native = true } = {}) {
  let time = 100000;
  const session = new MiniGameSession({ id: 1 });
  if (!intro) session.dispatch({ type: 'confirm' });
  const controller = createMiniGameController(session, {
    nativeDryerInput: native, autoStart: false, now: () => time,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
  });
  return { session, controller, frame(at) { time = 100000 + at; controller.step(); } };
}

// S13-02: MainActivity.toWipiKey, DEX method249 code_item 0x3d634,
// returns 0 for Android keys outside 4, 7..23 and 66 (default pc0x0a).
// dispatchKeyEvent, method222 code_item 0x3d574 pc0x19 -> pc0x34,
// drops that 0 BEFORE getAction at pc0x20, so neither DOWN nor UP can
// reach MiniGame_KeyReleased 0x53f20 and clear the dryer hold/key latch.
// These tests use the production modules directly and need no APK/runtime.
const unmapped = [
  key('a', 'KeyA'), key('A', 'KeyA'), key('z', 'KeyZ'),
  key('Shift', 'ShiftLeft'), key('Control', 'ControlLeft'),
  key('Alt', 'AltLeft'), key('Meta', 'MetaLeft'), key('Tab'), key('F1'),
  key('Backspace'), key('+', 'NumpadAdd'), key('/', 'NumpadDivide'),
  key(''), null, undefined,
];

test('S13-02: unmapped UP preserves the dryer instruction OK until Render', () => {
  const h = harness({ intro: true });
  try {
    h.controller.routeKeyEvent(enter);
    const pending = h.controller._pendingNativeKey;
    const before = h.session.snapshot();
    for (const event of unmapped) {
      assert.equal(h.controller.routeKeyUp(event), false, JSON.stringify(event));
      assert.equal(h.controller._pendingNativeKey, pending);
      assert.deepEqual(h.session.snapshot(), before);
    }
    h.frame(50);
    assert.equal(h.session.popup, -1);
    assert.equal(h.session.holding, null);
  } finally { h.controller.destroy(); }
});

for (const ok of [enter, key(' ', 'Space'), key('5', 'Digit5')]) {
  test(`S13-02: ${JSON.stringify(ok)} steam hold keeps heating through unmapped DOWN/UP`, () => {
    const h = harness();
    try {
      h.controller.routeKeyEvent(ok);
      h.frame(1000);
      assert.equal(h.session.heat[0], 1000);
      const before = h.session.snapshot(), pending = h.controller._pendingNativeKey;
      for (const event of unmapped) {
        if (event) assert.equal(h.controller.routeKeyEvent(event).handled, false);
        assert.equal(h.controller.routeKeyUp(event), false, JSON.stringify(event));
        assert.equal(h.controller._pendingNativeKey, pending);
        assert.deepEqual(h.session.snapshot(), before);
      }
      h.frame(1100);
      assert.equal(h.session.heat[0], 1100, 'the original hold clock continues through the ignored UP');
      assert.equal(h.controller.routeKeyUp(ok), true);
      assert.equal(h.session.holding, null);
      assert.equal(h.controller._pendingNativeKey, null);
      assert.equal(h.session.releasedAt[0], 1100);
      assert.equal(h.session.decayDelay[0], 3000, 'the later real OK release still grants grace');
    } finally { h.controller.destroy(); }
  });
}

test('S13-02: unmapped UP also preserves a pointer-started dryer hold', () => {
  const h = harness();
  try {
    h.controller.press(3);
    h.frame(1000);
    const before = h.session.snapshot(), pending = h.controller._pendingNativeKey;
    assert.equal(h.controller.routeKeyUp(key('a', 'KeyA')), false);
    assert.equal(h.controller._pendingNativeKey, pending);
    assert.deepEqual(h.session.snapshot(), before);
    h.frame(1100);
    assert.equal(h.session.heat[3], 1100);
    h.controller.release();
    assert.equal(h.session.holding, null);
    assert.equal(h.session.releasedAt[3], 1100);
    assert.equal(h.session.decayDelay[3], 3000);
  } finally { h.controller.destroy(); }
});

test('S13-02: unmapped UP leaves a pending dryer direction available to Render', () => {
  const h = harness();
  try {
    h.controller.routeKeyEvent(key('ArrowRight'));
    const pending = h.controller._pendingNativeKey;
    assert.equal(h.controller.routeKeyUp(key('Tab')), false);
    assert.equal(h.controller._pendingNativeKey, pending);
    h.frame(50);
    assert.equal(h.session.selected, 1);
  } finally { h.controller.destroy(); }
});

// Approved ROP1-B97 (S13-02): MiniGame_KeyReleased 0x53f5c..0x53fd8 clears
// time/key for ANY delivered mapped UP before GameFrame_IsOkKey 0x3c47c
// (0x53f6c) gates the release stamp. MiniGame_KeyPressed 0x54010..0x5402c
// stores the raw code from MainFrame_KeyPressed 0x4d924: MainActivity.toWipiKey
// (DEX 0x3d634) maps Enter(66)/DPAD_CENTER(23) -> -5 (matching touch
// MainFrame_setTouchPointTime 0x4e200 / MainFrame_setTouchReleaseTime 0x4e124)
// and KEYCODE_5(12) -> 53, with no 53 -> -5 folding. The improved port ignores
// any release while a different native key owns _pendingNativeKey.
const nonOkMapped = [
  key('Escape'), ...['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].map(value => key(value)),
  ...[0, 1, 2, 3, 4, 6, 7, 8, 9].map(value => key(String(value), `Digit${value}`)),
  key('*'), key('#'), key('*', 'NumpadMultiply'), key('-', 'NumpadSubtract'),
  { ...key('ArrowLeft'), target: { tagName: 'INPUT' }, ctrlKey: true, altKey: true,
    metaKey: true, isComposing: true },
];

test('ROP1-B97 S13-02: a mapped non-OK UP leaves the latched OK hold heating', () => {
  for (const event of nonOkMapped) {
    const h = harness();
    try {
      h.controller.routeKeyEvent(enter);
      h.frame(1000);
      const pending = h.controller._pendingNativeKey;
      const holding = h.session.holding;
      assert.equal(h.controller.routeKeyUp(event), true, JSON.stringify(event));
      assert.equal(h.controller._pendingNativeKey, pending);
      assert.equal(h.session.holding, holding);
      assert.deepEqual(h.session.releasedAt, Array(6).fill(null));
      assert.deepEqual(h.session.decayDelay, Array(6).fill(0));
      h.frame(1100);
      assert.equal(h.session.heat[0], 1100, 'heating continues until the latched OK key itself goes up');
    } finally { h.controller.destroy(); }
  }
});

test('ROP1-B97 S13-02: same-code OK aliases release, while -5 (Enter/Space/touch) and 53 (phone 5) stay distinct', () => {
  const neg5Aliases = [enter, key(' ', 'Space')];
  const key53Aliases = [key('5', 'Digit5'), key('5', 'Numpad5')];

  for (const group of [neg5Aliases, key53Aliases]) {
    for (const down of group) {
      for (const up of group) {
        const h = harness();
        try {
          h.controller.routeKeyEvent(down);
          h.frame(1000);
          assert.equal(h.session.heat[0], 1000);
          assert.equal(h.controller.routeKeyUp(up), true, `${JSON.stringify(down)} / ${JSON.stringify(up)}`);
          assert.equal(h.controller._pendingNativeKey, null);
          assert.equal(h.session.holding, null);
          assert.equal(h.session.releasedAt[0], 1000);
          assert.equal(h.session.decayDelay[0], 3000);
          h.frame(1100);
          assert.equal(h.session.heat[0], 1000, 'the matching native OK release stops heating');
        } finally { h.controller.destroy(); }
      }
    }
  }

  for (const down of neg5Aliases) {
    for (const up of key53Aliases) {
      const h = harness();
      try {
        h.controller.routeKeyEvent(down);
        h.frame(1000);
        assert.equal(h.session.heat[0], 1000);
        const pending = h.controller._pendingNativeKey;
        const holding = h.session.holding;
        h.controller.routeKeyEvent(up);
        assert.equal(h.controller.routeKeyUp(up), true, `${JSON.stringify(down)} ignores ${JSON.stringify(up)}`);
        assert.equal(h.controller._pendingNativeKey, pending);
        assert.equal(h.session.holding, holding);
        assert.deepEqual(h.session.releasedAt, Array(6).fill(null));
        assert.deepEqual(h.session.decayDelay, Array(6).fill(0));
        h.frame(1100);
        assert.equal(h.session.heat[0], 1100, 'phone 5 UP does not end a latched -5 hold');
        assert.equal(h.controller.routeKeyUp(down), true);
        assert.equal(h.controller._pendingNativeKey, null);
        assert.equal(h.session.holding, null);
        assert.equal(h.session.releasedAt[0], 1100);
        assert.equal(h.session.decayDelay[0], 3000);
      } finally { h.controller.destroy(); }
    }
  }

  for (const down of key53Aliases) {
    for (const up of neg5Aliases) {
      const h = harness();
      try {
        h.controller.routeKeyEvent(down);
        h.frame(1000);
        assert.equal(h.session.heat[0], 1000);
        const pending = h.controller._pendingNativeKey;
        const holding = h.session.holding;
        h.controller.routeKeyEvent(up);
        assert.equal(h.controller.routeKeyUp(up), true, `${JSON.stringify(down)} ignores ${JSON.stringify(up)}`);
        assert.equal(h.controller._pendingNativeKey, pending);
        assert.equal(h.session.holding, holding);
        h.controller.deliverTouchUp(1);
        assert.equal(h.controller._pendingNativeKey, pending, 'touch UP (-5) does not end a latched phone 5 hold');
        assert.equal(h.session.holding, holding);
        assert.deepEqual(h.session.releasedAt, Array(6).fill(null));
        assert.deepEqual(h.session.decayDelay, Array(6).fill(0));
        h.frame(1100);
        assert.equal(h.session.heat[0], 1100, 'Enter/Space/touch UP does not end a latched 53 hold');
        assert.equal(h.controller.routeKeyUp(down), true);
        assert.equal(h.controller._pendingNativeKey, null);
        assert.equal(h.session.holding, null);
        assert.equal(h.session.releasedAt[0], 1100);
        assert.equal(h.session.decayDelay[0], 3000);
      } finally { h.controller.destroy(); }
    }
  }

  for (const [down, otherUp] of [[enter, key('5', 'Digit5')], [key('5', 'Digit5'), enter]]) {
    const h = harness({ intro: true });
    try {
      h.controller.routeKeyEvent(down);
      const pending = h.controller._pendingNativeKey;
      assert.equal(h.controller.routeKeyUp(otherUp), true);
      assert.equal(h.controller._pendingNativeKey, pending, 'mismatched OK UP preserves pending intro OK');
      h.frame(50);
      assert.equal(h.session.popup, -1);
    } finally { h.controller.destroy(); }
  }
});

test('ROP1-B97 S13-02 + ROP1-B113 S05-01: Hide releases a pre-Hide -5 hold, and post-Show phone 5 UP keeps a fresh press()-latched -5 hot hold until -5 UP', () => {
  // press(0) latches Enter/-5 (MainFrame_setTouchPointTime 0x4e200 ->
  // MiniGame_KeyPressed 0x5402c), while key('5') releases 53 (DEX 0x3d634).
  // Approved ROP1-B113 releases the pre-Hide hold at 1500ms so the hidden span
  // does not heat to 4000; a fresh post-Show press(0) backdates from 1500ms
  // and Approved ROP1-B97 keeps it active across phone 5 UP until Enter UP.
  const h = harness();
  try {
    h.controller.press(0);
    h.frame(1500);
    assert.equal(h.session.heat[0], 1500);
    assert.equal(h.session.stages[0], 2);
    h.controller.setActive(false, { appNotification: true });
    assert.equal(h.controller._pendingNativeKey, null);
    assert.equal(h.session.holding, null);
    assert.equal(h.session.releasedAt[0], 1500);
    assert.equal(h.session.decayDelay[0], 10000);
    assert.equal(h.controller.routeKeyUp(key('5', 'Digit5')), false);
    h.controller.setActive(true, { appNotification: true });
    h.frame(4855);
    assert.equal(h.session.heat[0], 1500);
    h.controller.press(0);
    const holding = h.session.holding;
    assert.deepEqual(holding, { index: 0, startMs: 3355 });
    assert.equal(h.controller.routeKeyUp(key('5', 'Digit5')), true);
    assert.deepEqual(h.controller._pendingNativeKey, { key: 'Enter', code: 'Enter' });
    assert.deepEqual(h.session.holding, holding, 'un-admitted 53 UP after Show leaves the -5 hold active');
    h.frame(5000);
    assert.equal(h.session.heat[0], 1645);
    assert.equal(h.controller.routeKeyUp(enter), true);
    assert.equal(h.controller._pendingNativeKey, null);
    assert.equal(h.session.holding, null);
    assert.equal(h.session.releasedAt[0], 5000);
    assert.equal(h.session.decayDelay[0], 10000);
  } finally { h.controller.destroy(); }
});

test('ROP1-B97 S13-02: an OK release does not clear a latched non-OK key', () => {
  const h = harness();
  try {
    h.controller.routeKeyEvent(key('ArrowRight'));
    assert.equal(h.controller.routeKeyUp(enter), true);
    assert.equal(h.controller._pendingNativeKey.key, 'ArrowRight');
    assert.equal(h.session.holding, null);
    assert.deepEqual(h.session.releasedAt, Array(6).fill(null));
    assert.deepEqual(h.session.decayDelay, Array(6).fill(0));
    h.frame(50);
    assert.equal(h.session.selected, 1, 'the latched direction still reaches the next Render');
    h.controller.routeKeyUp(key('ArrowRight'));
    assert.equal(h.controller._pendingNativeKey, null);
  } finally { h.controller.destroy(); }
});

test('S13-02: mapped OK UP still stamps grace after focus/modifier changes', () => {
  const h = harness();
  try {
    h.controller.routeKeyEvent(enter);
    h.frame(1000);
    assert.equal(h.controller.routeKeyUp({ ...enter, target: { tagName: 'INPUT' },
      ctrlKey: true, altKey: true, metaKey: true, isComposing: true }), true);
    assert.equal(h.controller._pendingNativeKey, null);
    assert.equal(h.session.holding, null);
    assert.equal(h.session.releasedAt[0], 1000);
    assert.equal(h.session.decayDelay[0], 3000);
  } finally { h.controller.destroy(); }
});

test('S13-02: legacy dryer UP behavior stays unchanged', () => {
  const h = harness({ native: false });
  try {
    h.controller.routeKeyEvent(enter);
    const before = h.session.snapshot();
    assert.equal(h.controller.routeKeyUp(key('a', 'KeyA')), false);
    assert.deepEqual(h.session.snapshot(), before);
    assert.equal(h.controller.routeKeyUp(enter), true);
    assert.equal(h.session.holding, null);
  } finally { h.controller.destroy(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s13-r22-b224-dry-active-move.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s13-r22-b224-dry-active-move", async () => {
/**
 * Approved ROP1-B224 (S13-01, round 22): an active Dry direction tap that is
 * pressed and released between two renders is lost by the APK but is kept by
 * the port for exactly one Render.
 *
 * Native rule (scratch/apk/assets/guest/libroomofprey1.arm32):
 * - MiniGame_KeyReleased 0x53f20 clears the single key latch to -9999 at
 *   0x53f54..0x53f60 before any per-ID work; an ID1 direction release returns
 *   at 0x53f74 without preserving the move.
 * - MiniGame_KeyProc 0x542ac returns at 0x542cc..0x542d4 when the latch is
 *   -9999, so the ID1 direction handlers 0x54a68 (up), 0x549ec (down),
 *   0x54a34 (left), 0x54a10 (right) never run for a tap released first.
 * - MiniGame_KeyPressed 0x54010..0x5402c latches the first key; its only
 *   per-ID callback side effect is the ID1 OK clock at 0x54040..0x54090, so
 *   active OK heat stays on the key callback clock (Approved ROP1-B45).
 *
 * The owner rule of 2026-11-07 improves this original bug: the unconsumed
 * active Dry move survives its key-up until one Render consumes it, like the
 * room sub-frame taps (ROP1-B90/B123) and the minigame popups (ROP1-B45).
 * Everything else (OK heat, popup taps, key ownership, blur/hide) is pinned
 * unchanged.
 */

const key = (value, code = value) => ({ key: value, code });
const enter = key('Enter');

function harness({ intro = false } = {}) {
  const session = new MiniGameSession({ id: 1 });
  if (!intro) session.dispatch({ type: 'confirm' });
  let time = 100105;
  const controller = createMiniGameController(session, {
    nativeDryerInput: true,
    autoStart: false,
    now: () => time,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
  });
  return {
    session,
    controller,
    frame(ms = 55) { time += ms; controller.step(); },
  };
}

test('Approved ROP1-B224 (S13-01): a Right tap released before Render moves once at that Render', () => {
  const h = harness();
  try {
    h.controller.routeKeyEvent(key('ArrowRight'));
    assert.equal(h.session.selected, 0, 'key callback alone does not move');
    h.controller.routeKeyUp(key('ArrowRight'));
    assert.equal(h.controller._pendingNativeKey?.key, 'ArrowRight', 'the unconsumed move survives its key-up');
    assert.equal(h.controller._pendingNativeKeyReleased, true);
    assert.equal(h.session.selected, 0, 'no move before Render');
    h.frame();
    assert.equal(h.session.selected, 1, 'the next Render applies the released move exactly once');
    assert.equal(h.controller._pendingNativeKey, null);
    h.frame();
    assert.equal(h.session.selected, 1, 'a second Render does not repeat it');
  } finally { h.controller.destroy(); }
});

test('Approved ROP1-B224 (S13-01): every active direction and its digit alias survives its key-up', () => {
  const moves = [
    ['ArrowRight', 0, 1], ['6', 0, 1], ['ArrowLeft', 1, 0], ['4', 1, 0],
    ['ArrowDown', 2, 4], ['2', 2, 4], ['ArrowUp', 2, 0], ['8', 2, 0],
  ];
  for (const [value, start, expected] of moves) {
    const h = harness();
    try {
      if (start !== 0) h.session.dispatch({ type: 'select', index: start });
      h.controller.routeKeyEvent(key(value, value.startsWith('Arrow') ? value : `Digit${value}`));
      h.controller.routeKeyUp(key(value, value.startsWith('Arrow') ? value : `Digit${value}`));
      h.frame();
      assert.equal(h.session.selected, expected, `${value} from ${start}`);
      h.frame();
      assert.equal(h.session.selected, expected, `${value} moves only once`);
    } finally { h.controller.destroy(); }
  }
});

test('Approved ROP1-B224 (S13-01): a clamped released move is consumed without effect', () => {
  const h = harness();
  try {
    h.session.dispatch({ type: 'select', index: 1 });
    h.controller.routeKeyEvent(key('ArrowRight'));
    h.controller.routeKeyUp(key('ArrowRight'));
    assert.equal(h.controller._pendingNativeKey?.key, 'ArrowRight');
    h.frame();
    assert.equal(h.session.selected, 1, 'the grid clamp keeps column 1');
    assert.equal(h.controller._pendingNativeKey, null, 'the clamped move still consumed the latch');
  } finally { h.controller.destroy(); }
});

test('Approved ROP1-B224 (S13-01): a held direction still moves once at Render and repeats only on a new down', () => {
  const h = harness();
  try {
    h.controller.routeKeyEvent(key('ArrowRight'));
    h.frame();
    assert.equal(h.session.selected, 1);
    h.frame();
    assert.equal(h.session.selected, 1, 'a held key does not repeat without a native repeat down');
    h.controller.routeKeyUp(key('ArrowRight'));
    h.frame();
    assert.equal(h.session.selected, 1, 'the matching key-up adds no move');
  } finally { h.controller.destroy(); }
});

test('Approved ROP1-B224 (S13-01): press+release+press+release inside one frame follows the existing queue rule', () => {
  const h = harness();
  try {
    h.controller.routeKeyEvent(key('ArrowRight'));
    h.controller.routeKeyUp(key('ArrowRight'));
    h.controller.routeKeyEvent(key('ArrowDown'));
    h.controller.routeKeyUp(key('ArrowDown'));
    assert.equal(h.controller._pendingNativeKey?.key, 'ArrowRight', 'first released tap keeps the latch');
    assert.equal(h.controller._queuedNativeKeys.length, 1, 'second tap waits behind the released latch (ROP1-B130 queue)');
    assert.equal(h.controller._queuedNativeKeys[0].event.key, 'ArrowDown');
    assert.equal(h.controller._queuedNativeKeys[0].released, true);
    h.frame();
    assert.equal(h.session.selected, 1, 'first Render applies only the first tap');
    assert.equal(h.controller._pendingNativeKey?.key, 'ArrowDown', 'the queued tap is promoted with its release');
    h.frame();
    assert.equal(h.session.selected, 3, 'the following Render applies the second tap');
    assert.equal(h.controller._pendingNativeKey, null);
    h.frame();
    assert.equal(h.session.selected, 3);
  } finally { h.controller.destroy(); }
});

test('Approved ROP1-B224 (S13-01): active OK tap and OK hold keep their callback-clock heat timing', () => {
  const tap = harness();
  try {
    tap.controller.routeKeyEvent(enter);
    assert.notEqual(tap.session.holding, null, 'OK down starts the hold at the callback clock');
    tap.controller.routeKeyUp(enter);
    assert.equal(tap.session.holding, null, 'OK up ends the hold immediately, even before Render');
    assert.equal(tap.session.releasedAt[0], tap.controller.nowMs);
    assert.equal(tap.session.decayDelay[0], 3000, 'OK up stamps the native grace');
    assert.equal(tap.controller._pendingNativeKey, null, 'no OK hold is retained');
    tap.frame(500);
    assert.equal(tap.session.heat[0], 0, 'the tap never heats through a Render');
  } finally { tap.controller.destroy(); }

  const hold = harness();
  try {
    hold.controller.routeKeyEvent(enter);
    hold.frame(500);
    assert.equal(hold.session.heat[0], 500, 'a held OK heats on the callback clock');
    assert.notEqual(hold.session.holding, null);
    hold.controller.routeKeyUp(enter);
    assert.equal(hold.session.holding, null);
    assert.equal(hold.session.releasedAt[0], hold.controller.nowMs);
    hold.frame(500);
    assert.equal(hold.session.heat[0], 500, 'the released OK stops heating');
  } finally { hold.controller.destroy(); }
});

test('Approved ROP1-B224 (S13-01): the ROP1-B45 popup tap retention is unchanged', () => {
  const h = harness({ intro: true });
  try {
    h.controller.routeKeyEvent(enter);
    h.controller.routeKeyUp(enter);
    assert.equal(h.controller._pendingNativeKey?.key, 'Enter', 'B45 keeps the popup tap');
    assert.equal(h.controller._pendingNativeKeyReleased, true);
    h.frame();
    assert.equal(h.session.popup, -1, 'the next Render acknowledges the instruction popup');
  } finally { h.controller.destroy(); }
});

test('Approved ROP1-B224 (S13-01): app Hide between the tap and Render drops the retained move', () => {
  const h = harness();
  try {
    h.controller.routeKeyEvent(key('ArrowRight'));
    h.controller.routeKeyUp(key('ArrowRight'));
    assert.equal(h.controller._pendingNativeKey?.key, 'ArrowRight');
    h.controller.setActive(false, { appNotification: true });
    assert.equal(h.controller._pendingNativeKey, null, 'Hide clears the released ID1 move');
    h.controller.setActive(true, { appNotification: true });
    h.frame();
    assert.equal(h.session.selected, 0, 'the resumed Render does not move');
  } finally { h.controller.destroy(); }
});

test('Approved ROP1-B224 (S13-01): app Hide still keeps a direction that is physically held', () => {
  const h = harness();
  try {
    h.controller.routeKeyEvent(key('ArrowRight'));
    h.controller.setActive(false, { appNotification: true });
    assert.equal(h.controller._pendingNativeKey?.key, 'ArrowRight', 'a hidden key-up never reaches the guest (B113)');
    h.controller.setActive(true, { appNotification: true });
    h.frame();
    assert.equal(h.session.selected, 1, 'the retained held direction applies after Show');
  } finally { h.controller.destroy(); }
});

function blurHost(controller) {
  return createRop1HostContext({
    GAME_PACK: { id: 1 },
    appHidden: false,
    paused: false,
    halt: null,
    screen: 'game',
    mg: { controller },
  });
}

test('Approved ROP1-B224 (S13-01): a visible window blur drops a released tap before its Render', () => {
  const h = harness();
  try {
    h.controller.routeKeyEvent(key('ArrowRight'));
    h.controller.routeKeyUp(key('ArrowRight'));
    assert.equal(h.controller._pendingNativeKey?.key, 'ArrowRight');
    const host = blurHost(h.controller);
    host.releasePack1KeysOnVisibleBlur({ type: 'blur' });
    assert.equal(h.controller._pendingNativeKey, null, 'the focus-loss cancel drops the retained move');
    h.frame();
    assert.equal(h.session.selected, 0);
  } finally { h.controller.destroy(); }
});

test('Approved ROP1-B224 (S13-01): a visible window blur still cancels a held direction', () => {
  const h = harness();
  try {
    h.controller.routeKeyEvent(key('ArrowRight'));
    const host = blurHost(h.controller);
    host.releasePack1KeysOnVisibleBlur({ type: 'blur' });
    assert.equal(h.controller._pendingNativeKey, null, 'the held direction is released and dropped');
    h.frame();
    assert.equal(h.session.selected, 0);
  } finally { h.controller.destroy(); }
});

test('Approved ROP1-B224 (S13-01): visible blur retires the queued Dry taps behind the canceled move', () => {
  // InputDispatcher cancels every physically held key on window-focus loss
  // (ACTION_UP | FLAG_CANCELED), and MiniGame_KeyReleased 0x53f54..0x53f60
  // clears the single latch. A second ROP1-B130 press waits behind the
  // retained first slot, so the focus-loss cancel must retire that queue as
  // well: KeyProc 0x542d0 returns while the latch is -9999, and KeyPressed
  // 0x54010..0x5402c only admits a new key once the latch is cleared.
  for (const tailReleased of [true, false]) {
    const h = harness();
    try {
      h.controller.routeKeyEvent(key('ArrowRight'));
      h.controller.routeKeyUp(key('ArrowRight'));
      h.controller.routeKeyEvent(key('ArrowDown'));
      if (tailReleased) h.controller.routeKeyUp(key('ArrowDown'));
      assert.equal(h.controller._queuedNativeKeys.length, 1,
        'the second Dry tap waits behind the retained first slot');
      const host = blurHost(h.controller);
      host.releasePack1KeysOnVisibleBlur({ type: 'blur' });
      assert.equal(h.controller._pendingNativeKey, null, 'the canceled move is dropped');
      assert.equal(h.controller._queuedNativeKeys.length, 0,
        `visible blur retires the queued tail (released=${tailReleased})`);
      h.frame();
      h.frame();
      assert.equal(h.session.selected, 0, 'nothing from before the blur applies');
      assert.equal(h.session.holding, null);
      h.controller.routeKeyEvent(key('ArrowRight'));
      h.frame();
      assert.equal(h.session.selected, 1, 'a fresh held Right works after focus returns');
      h.controller.routeKeyUp(key('ArrowRight'));
      h.frame();
      h.controller.routeKeyEvent(enter);
      assert.notEqual(h.session.holding, null, 'a fresh OK starts heating at key-down after focus returns');
    } finally { h.controller.destroy(); }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s13-r9-02-dry-cap-rollover.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s13-r9-02-dry-cap-rollover", async () => {
// Approved ROP1-B107 (S13-R9-02, round 9):
// Native evidence (libroomofprey1.arm32):
// - MiniGame_KeyProc (0x542ac): 0x543ac samples MC_knlCurrentTime for the >400ms
//   gate (0x54d18); 0x543dc samples again for the 4000ms cap check against
//   DRY_RELEASE_TIME[4] (0x6e620, 0x543f8..0x54404 / 0x54d4c); when <=4000,
//   0x54408 samples a third time and 0x54424 stores elapsed without clamping,
//   so a 4000->4001ms rollover stores 4001.
// - MiniGame_Process (0x53c10): 0x53d54 samples independently, 0x53ddc..0x53df4
//   expires the 10000ms hot grace without subtracting heat, and 0x53e40..0x53e70
//   subtracts cooling elapsed; MiniGame_Dry_getBackMotion (0x5288c) treats 1500ms
//   as stage 2 and 1499ms as stage 1.
// Approved improvement: keep the three native KeyProc samples, but clamp the
// resampled write at 0x54408..0x54424 to DRY_HEAT_CAP (4000).

const ALL_SPRITES = JSON.parse(
  readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'),
).sprites;

test('ROP1-B107 (S13-R9-02): production Dry clamps a 4000->4001ms KeyProc rollover to 4000ms and cools to stage 1 at 2501ms', async (t) => {
  const perfDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  let clock = 100000;
  const samples = [];
  Object.defineProperty(globalThis, 'performance', {
    configurable: true,
    value: { now: () => (samples.length > 0 ? samples.shift() : clock) },
  });
  t.after(() => {
    if (perfDescriptor) Object.defineProperty(globalThis, 'performance', perfDescriptor);
    else delete globalThis.performance;
  });

  const h = await miniHost(t, 1);
  // The lane's mount resolves sprite definitions from the assets bank
  // directly; seed the real sprite entries (with frames) into it, keeping
  // miniHost's fallback for names outside the steam set.
  for (const entry of ALL_SPRITES) h.c.state.assets.sprites.set(entry.name, entry);

  const loading = h.c.mountMinigame(1);
  await h.release();
  await loading;

  const ctl = h.c.mg.controller;
  const session = h.c.mg.session;
  const frameCanvas = h.c.mg.view.currentCanvas();
  const ctx = native565SurfaceFor(frameCanvas, { enabled: true })?.ctx ?? frameCanvas.getContext('2d');
  const steamDraws = [];
  const origPutImageData = ctx.putImageData.bind(ctx);
  ctx.putImageData = (img, x, y) => {
    if (x > 0) steamDraws.push({ x, y });
    return origPutImageData(img, x, y);
  };

  // Dismiss instruction popup.
  clock = 100020;
  ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
  clock = 100050;
  ctl.step();
  ctl.routeKeyUp({ key: 'Enter', code: 'Enter' });
  assert.equal(session.popup, -1);

  // Hold OK from 100100; feed frame bookkeeping (104100), gate (104100 -> 4000 > 400),
  // cap check (104100 -> 4000 <= 4000), resampled write rollover (104101 -> 4001),
  // and Process sample (104101).
  clock = 100100;
  ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
  samples.push(104100, 104100, 104100, 104101, 104101);
  ctl.step();
  assert.deepEqual(samples, [], 'all three KeyProc samples and the Process sample must still execute');
  assert.equal(session.heat[0], 4000, 'Approved ROP1-B107 must clamp the rollover write to 4000ms');
  assert.equal(session.stages[0], 2);

  // Release before the next Render at 104102 -> 10000ms hot grace.
  clock = 104102;
  ctl.routeKeyUp({ key: 'Enter', code: 'Enter' });
  assert.equal(session.decayDelay[0], 10000);

  // Expire the 10000ms hot-cell grace at 114102 without overshoot subtraction.
  clock = 114102;
  ctl.step();
  assert.equal(session.decayDelay[0], 0);
  assert.equal(session.heat[0], 4000);

  // Cool across continuous frames for 2501ms total (50 * 50ms + 1ms = 2501ms -> 116603).
  for (let i = 1; i <= 50; i += 1) {
    clock = 114102 + i * 50;
    ctl.step();
  }
  steamDraws.length = 0;
  clock = 116603;
  ctl.step();
  assert.equal(session.heat[0], 1499, 'true 4000ms cap leaves 1499ms after 2501ms of cooling');
  assert.equal(session.stages[0], 1, '1499ms draws stage 1 rather than stage 2');
  assert.deepEqual(steamDraws, [{ x: 71, y: 127 }], 'stage 1 steam sprite draws on this frame');
});

test('ROP1-B107 (S13-R9-02): non-cap KeyProc rollovers and cap short-circuit stay native', () => {
  const scheduler = { requestFrame: () => 1, cancelFrame() {} };
  let clock = 100100;
  let samples = [];
  const s = new MiniGameSession({ id: 1 });
  s.dispatch({ type: 'confirm' });
  const ctl = createMiniGameController(s, {
    nativeDryerInput: true,
    autoStart: false,
    now: () => (samples.length > 0 ? samples.shift() : clock),
    scheduler,
  });
  try {
    ctl.press(0);

    // 1499 -> 1500 rollover below cap remains native: stores 1500 and reaches stage 2.
    samples = [101599, 101599, 101599, 101600, 101600];
    ctl.step();
    assert.deepEqual(samples, []);
    assert.equal(s.heat[0], 1500);
    assert.equal(s.stages[0], 2);

    // 3999 -> 4005 rollover across the cap clamps to 4000.
    samples = [104099, 104099, 104099, 104105, 104105];
    ctl.step();
    assert.deepEqual(samples, []);
    assert.equal(s.heat[0], 4000);

    // Cap check > 4000 still short-circuits without taking a third KeyProc sample.
    samples = [104200, 104200, 104200, 104200];
    ctl.step();
    assert.deepEqual(samples, []);
    assert.equal(s.heat[0], 4000);
  } finally {
    ctl.destroy();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s13-s1302-queued-ok-hold.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s13-s1302-queued-ok-hold", async () => {
/**
 * S13-02: an OK hold whose key-down is queued behind a kept direction tap
 * (Approved ROP1-B224, same frame) must count heat from the key-down.
 * Native: MiniGame_KeyPressed 0x54020..0x5408c stamps _lMouseCTime
 * (MC_knlCurrentTime() - heat[cursor]) in the key-down callback itself;
 * MiniGame_KeyProc 0x543ac..0x54424 computes heat as render time minus
 * that stamp (0x54d18 gates at >400ms, caps at 4000ms). The port now
 * records the key-down clock in the queued entry and starts the promoted
 * hold from it.
 */

const key = (value, code = value) => ({ key: value, code });
const enter = key('Enter');

function harness() {
  const session = new MiniGameSession({ id: 1 });
  session.dispatch({ type: 'confirm' });
  let time = 100105;
  const controller = createMiniGameController(session, {
    nativeDryerInput: true,
    autoStart: false,
    now: () => time,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
  });
  return {
    session,
    controller,
    frame(ms = 55) { time += ms; controller.step(); },
  };
}

function stageOf(heat) {
  if (heat >= 1500) return 2;
  if (heat >= 1000) return 1;
  if (heat >= 500) return 0;
  return -1;
}

test('S13-02: queued OK hold counts from the key-down like a direct OK', () => {
  const direct = harness();
  const queued = harness();
  try {
    direct.controller.routeKeyEvent(enter);
    queued.controller.routeKeyEvent(key('ArrowRight'));
    queued.controller.routeKeyUp(key('ArrowRight'));
    queued.controller.routeKeyEvent(enter);
    assert.equal(queued.controller._queuedNativeKeys.length, 1, 'OK waits behind the kept tap');

    let directStage0 = null;
    let queuedStage0 = null;
    for (let i = 0; i < 40; i += 1) {
      direct.frame(55);
      queued.frame(55);
      const dHeat = direct.session.heat[direct.session.selected];
      const qHeat = queued.session.heat[queued.session.selected];
      assert.equal(qHeat, dHeat, `frame ${i + 1}: queued heat ${qHeat} must equal direct heat ${dHeat}`);
      if (directStage0 === null && stageOf(dHeat) >= 0) directStage0 = i + 1;
      if (queuedStage0 === null && stageOf(qHeat) >= 0) queuedStage0 = i + 1;
    }
    assert.ok(directStage0 !== null, 'direct hold reaches stage 0');
    assert.equal(queuedStage0, directStage0, 'queued hold reaches stage 0 on the same frame as direct');
    // Stage boundaries count from the key-down (55ms frames, 500/1000/1500).
    // Key-down at frame 0: stage 0 first at 10 frames (550ms), stage 2 at 28 frames.
    assert.equal(directStage0, 10, 'direct stage 0 at key-down + 550ms');
  } finally {
    direct.controller.destroy();
    queued.controller.destroy();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s13-s1303-burst-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s13-s1303-burst-frame", async () => {
/**
 * S13-03: a hit during a running Break chip burst moves only its anchor,
 * keeping the frame counter; every burst lasts exactly three Renders.
 * Native: MiniGame_KeyProc 0x549c0..0x549d8 sets Break[0]=1 only when
 * Break[0]==0 (and 0x54ce0..0x54d04 only when motion<=3); no KeyProc
 * instruction writes the burst frame field Break+0x18. MiniGame_Render
 * 0x55730..0x557dc draws frames 0,1,2 and clears Break[0]=0, Break+0x18=0
 * at frame>=3. A hit that fully breaks the wall (motion 4) starts no
 * burst and does not move a running one.
 */

const ROOT = join(dirname(fileURLToPath(__TESTS_URL)), '..');
const sprites = loadSprites(JSON.parse(readFileSync(join(ROOT, 'public', 'assets', 'sprites.json'), 'utf8')));
const wallEntry = sprites.get('s/_SPR_M_0_00');
const hammerEntry = sprites.get('s/_SPR_M_0_01');

function draw(visual, selected = 0) {
  return buildWallDrawList({
    counters: [1, 1, 0, 0, 0, 0], selected, visual, wallEntry, hammerEntry,
  });
}

test('S13-03: hit during a running burst moves anchor, keeps frame (3 frames total)', () => {
  let v = createWallVisual();
  // OK on wall 0: burst starts at frame 0.
  v = wallVisualOnHit(v, { newMotion: 1, cell: 0 });
  let dl = draw(v, 0);
  assert.equal(dl.debris?.frame, 0, 'first render draws frame 0');
  // BUILD: debris origin must be on cell 0.
  v = wallVisualAdvanceAfterPaint(v);
  assert.equal(v.debrisFrame, 1);
  assert.equal(v.debrisCell, 0);
  // Second render, no hit: frame 1 on wall 0.
  dl = draw(v, 0);
  assert.equal(dl.debris?.frame, 1, 'second render draws frame 1');
  v = wallVisualAdvanceAfterPaint(v);
  assert.equal(v.debrisFrame, 2);
  // OK on wall 1 (no hammer advance needed for debris count): frame 2 on wall 1.
  v = wallVisualOnHit(v, { newMotion: 1, cell: 1 });
  assert.equal(v.debrisFrame, 2, 'second hit must keep frame 2, not restart to 0');
  assert.equal(v.debrisCell, 1, 'burst moves to the struck wall');
  assert.equal(v.debrisActive, true);
  dl = draw(v, 1);
  assert.equal(dl.debris?.frame, 2, 'third render draws frame 2 on wall 1');
  v = wallVisualAdvanceAfterPaint(v);
  assert.equal(v.debrisActive, false, 'burst ends after frame 2');
  dl = draw(v, 1);
  assert.equal(dl.debris, null, 'no chips after the third frame');
});

test('S13-03: a breaking hit (motion 4) does not move a running burst', () => {
  let v = createWallVisual();
  v = wallVisualOnHit(v, { newMotion: 1, cell: 0 });
  v = wallVisualAdvanceAfterPaint(v);
  assert.equal(v.debrisCell, 0);
  v = wallVisualOnHit(v, { newMotion: 4, cell: 1 });
  assert.equal(v.debrisCell, 0, 'motion-4 hit keeps the burst on wall 0');
  assert.equal(v.debrisFrame, 1, 'motion-4 hit keeps the frame');
  assert.equal(v.debrisActive, true);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s13-v01-dryer-first-paint.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s13-v01-dryer-first-paint", async () => {
// MiniGame_LoadRes 0x561d0 ID1: SM_loadBgSoundClip clip 3 at 0x56438, then
// 0x56270 bl MiniGame_Initialize and 0x56278 bl SM_PlayBg 0x5c76c before
// LoadRes returns. PlayBgmSound 0x5c6c4 -> MC_mdaPlay 0x62b5c music branch
// 0x62b9c -> clipPlayMusic 0x65ef4 -> JNIEnv::CallStaticIntMethod 0x65920.
// AudioBridge.playMusic (classes.dex code_off 0x3bbd4) calls
// MediaPlayer.prepare at 0x3bc84 and start at 0x3bc8a before returning.
// The first Dry screen is the production mountMinigame/resourcesReady/
// firstPaint path, and it must stay unpublished while that prepare is open.

const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'),
), { base: '/' });

test('S13-V01: Dry first screen stays unpublished until BG03 prepare settles', async (t) => {
  const h = await miniHost(t, 1);
  const c = h.c;
  const plays = [];
  // miniHost stubbed ensureTrack/serviceNativeMapBgm for its inert-audio
  // shape; reinstall the real audio lane so LoadRes drives the real
  // ensureTrack -> owner prepare path, then re-stub the frame-tail checker.
  installRop1AudioLane(c);
  c.api.serviceNativeMapBgm = () => {};
  Object.assign(c, {
    GAME_PACK: { id: 1, audio: null },
    screen: 'game',
    muted: false,
    bgmEnabled: true,
    manifest,
    bgmAudio,
    playingBgmKey: null,
    bgmPlayOk: false,
    notify() {},
    nativeFrameLoad: null,
    nativeFramePrepareAtStart: null,
  });
  c.frameLoop.nativeTimer = { busy: true };
  c.audioOwner = c.createAudioOwner({
    notify() {},
    noticeSeqOf: () => 0,
    createPlayer(src) {
      return {
        src, originalSrc: src, currentTime: 0, paused: true, loop: false,
        play() {
          let release;
          const promise = new Promise((resolve) => { release = resolve; });
          plays.push({ src, release });
          return promise;
        },
        pause() {},
        removeAttribute() { this.src = ''; },
        load() {},
      };
    },
  });
  if (c.runtime) c.runtime.audioOwner = c.audioOwner;
  if (c.ports) c.ports.audioOwner = c.audioOwner;
  let presented = 0;
  // The real commitMinigamePresentation reveals the panel (hidden=false)
  // exactly once when the first composed frame presents; count that seam.
  const panel = c.panelMinigame;
  let panelHidden = panel.hidden;
  Object.defineProperty(panel, 'hidden', {
    configurable: true, enumerable: true,
    get: () => panelHidden,
    set: (value) => { panelHidden = value; if (value === false) presented += 1; },
  });
  const loading = c.mountMinigame(1);
  assert.equal(c.mg.controller.ready, false, 'art has not arrived');
  await h.release();
  assert.equal(plays.length, 1, 'LoadRes requests BG03 through the real ensureTrack');
  assert.equal(c.mg.controller.ready, false,
    'the first screen stays unpublished while MediaPlayer.prepare is open');
  assert.equal(presented, 0, 'commitPresentation waits for the prepared clip');
  assert.notEqual(c.panelMinigame.hidden, false, 'the mini panel stays hidden until prepare settles');
  plays[0].release();
  await settle();
  await loading;
  assert.equal(c.mg.controller.ready, true, 'setReady follows the settled prepare');
  assert.equal(presented, 1, 'commitPresentation follows the first composed frame');
  assert.equal(c.panelMinigame.hidden, false, 'the panel is revealed with the first frame');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s14-05-key-latch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s14-05-key-latch", async () => {
/**
 * Approved ROP1-B45 (S14-05).
 * GameFrame_IsDirectionKey 0x3c43c returns 1 for ASCII 0x32/0x34/0x36/0x38
 * ('2','4','6','8') as well as direction codes. ID3 KeyProc 0x54474 sends
 * those to Sla_Move, and 0x54b9c keeps moving while the key is held.
 * An ignored popup key whose key-up already happened is dropped at the
 * ignoring Render (MiniGame_KeyProc returns on the -9999 sentinel after
 * KeyReleased 0x53f5c). A key that is still down stays latched.
 */

const key = (value, code = /^\d$/.test(value) ? `Digit${value}` : value) => ({ key: value, code });

function harness(id) {
  let time = 1000, next = 0;
  const callbacks = new Map();
  const session = new MiniGameSession({ id });
  const controller = createMiniGameController(session, {
    nativeKeyRender: true, now: () => time,
    scheduler: {
      requestFrame(fn) { callbacks.set(++next, fn); return next; },
      cancelFrame(token) { callbacks.delete(token); },
    },
  });
  return {
    session, controller,
    frame(dt = 55) {
      time += dt;
      const due = [...callbacks.values()];
      callbacks.clear();
      for (const fn of due) fn();
    },
  };
}

test('S14-05: ID3 digit 4 keeps moving while held, including the 3-step after 500ms', () => {
  const h = harness(3);
  try {
    h.controller.routeKeyEvent(key('Enter'));
    h.frame();
    h.controller.routeKeyUp(key('Enter'));
    assert.equal(h.session.snapshot().popup, -1);
    assert.equal(h.session.snapshot().positions[0].x, 77);
    h.controller.routeKeyEvent(key('4'));
    for (let i = 0; i < 14; i += 1) h.frame();
    // Press, then 14 frames of 55ms: nine 1-steps, then five 3-steps (77-9-15).
    assert.equal(h.session.snapshot().positions[0].x, 53);
    assert.equal(h.controller._pendingNativeKey?.key, '4');
    assert.equal(h.controller._nativeSlateKeyHeld, true);
  } finally {
    h.controller.destroy();
  }
});

function dryerHarness() {
  let time = 1000;
  const exits = [];
  const session = new MiniGameSession({ id: 1 });
  const controller = createMiniGameController(session, {
    nativeDryerInput: true, autoStart: false, now: () => time,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
    onExit: (result) => exits.push(result),
  });
  return {
    session, controller, exits,
    frame(ms = 55) { time += ms; return controller.step(); },
  };
}

// MiniGame_KeyReleased 0x53f5c clears the shared latch and KeyProc 0x542d0
// returns before the popup. Approved ROP1-B45 keeps an unconsumed ID1
// instruction or result key for the next Render. Active heat still ends
// on the key-up callback and a popup ACK must not stamp a hold.
for (const ok of ['Enter', '5', ' ']) {
  test(`S14-05: ID1 instruction ${JSON.stringify(ok)} down/up before Render dismisses without a hold`, () => {
    const h = dryerHarness();
    const code = ok === '5' ? 'Digit5' : ok === ' ' ? 'Space' : 'Enter';
    try {
      h.controller.routeKeyEvent(key(ok, code));
      assert.equal(h.session.popup, 0);
      assert.equal(h.session.holding, null);
      assert.equal(h.controller.routeKeyUp(key(ok, code)), true);
      assert.equal(h.session.popup, 0, 'key-up does not acknowledge by itself');
      // Space is the OK alias and is stored as Enter (normalizedNativeKey).
      assert.equal(h.controller._pendingNativeKey?.key, ok === '5' ? '5' : 'Enter');
      assert.equal(h.controller._pendingNativeKeyReleased, true);
      h.frame();
      assert.equal(h.session.popup, -1);
      assert.equal(h.session.holding, null);
      assert.equal(h.controller._pendingNativeKey, null);
      assert.deepEqual(h.session.heat, [0, 0, 0, 0, 0, 0]);
      assert.deepEqual(h.session.releasedAt, [null, null, null, null, null, null]);
      assert.deepEqual(h.session.decayDelay, [0, 0, 0, 0, 0, 0]);
      assert.equal(h.session.peekResult(), null);
      h.frame();
      assert.equal(h.session.popup, -1);
      assert.equal(h.session.holding, null);
    } finally {
      h.controller.destroy();
    }
  });
}

test('S14-05: ID1 released ignored popup key does not swallow the next OK', () => {
  const h = dryerHarness();
  try {
    h.controller.routeKeyEvent(key('4', 'Digit4'));
    assert.equal(h.controller.routeKeyUp(key('4', 'Digit4')), true);
    h.frame();
    assert.equal(h.session.popup, 0);
    assert.equal(h.controller._pendingNativeKey, null);
    assert.deepEqual(h.session.decayDelay, [0, 0, 0, 0, 0, 0]);
    h.controller.routeKeyEvent(key('Enter'));
    h.controller.routeKeyUp(key('Enter'));
    h.frame();
    assert.equal(h.session.popup, -1);
    assert.equal(h.session.holding, null);
    assert.deepEqual(h.session.releasedAt, [null, null, null, null, null, null]);
  } finally {
    h.controller.destroy();
  }
});

test('S14-05: ID1 success popup Enter down/up before Render yields success without a new cooldown', () => {
  const h = dryerHarness();
  try {
    h.controller.routeKeyEvent(key('Enter'));
    h.frame();
    h.controller.routeKeyUp(key('Enter'));
    assert.equal(h.session.popup, -1);
    for (const index of [0, 1, 2, 5]) {
      h.controller.press(index);
      for (let i = 0; i < 29; i += 1) h.frame();
      if (h.session.popup !== 2) h.controller.release({ keyRelease: true });
    }
    assert.equal(h.session.popup, 2);
    assert.equal(h.session.holding, null);
    assert.equal(h.controller._pendingNativeKey, null);
    const released = h.session.releasedAt.slice();
    h.controller.routeKeyEvent(key('Enter'));
    assert.equal(h.session.holding, null, 'the success ACK does not start a hold');
    assert.equal(h.controller.routeKeyUp(key('Enter')), true);
    assert.equal(h.controller.finished, false, 'key-up waits for Render');
    assert.equal(h.session.popup, 2);
    h.frame();
    assert.equal(h.controller.finished, true);
    assert.equal(h.exits.length, 1);
    assert.equal(h.exits[0].outcome, 'success');
    assert.equal(h.exits[0].successFlag, 105);
    assert.equal(h.session.holding, null);
    assert.deepEqual(h.session.releasedAt, released);
  } finally {
    h.controller.destroy();
  }
});

test('S14-05: ID1 active OK still cools on key-up without waiting for Render', () => {
  const h = dryerHarness();
  try {
    h.controller.routeKeyEvent(key('Enter'));
    h.frame();
    h.controller.routeKeyUp(key('Enter'));
    h.controller.routeKeyEvent(key('5', 'Digit5'));
    assert.equal(h.session.holding?.index, 0);
    for (let i = 0; i < 12; i += 1) h.frame();
    const heat = h.session.heat[0];
    assert.ok(heat > 400);
    assert.equal(h.controller.routeKeyUp(key('5', 'Digit5')), true);
    assert.equal(h.session.holding, null);
    assert.equal(h.controller._pendingNativeKey, null);
    assert.equal(h.session.releasedAt[0], h.controller.nowMs);
    assert.equal(h.session.decayDelay[0], 3000);
    assert.equal(h.session.heat[0], heat);
  } finally {
    h.controller.destroy();
  }
});

for (const [id, ignored] of [[0, 'ArrowLeft'], [2, '3'], [3, 'ArrowLeft'], [4, 'ArrowLeft']]) {
  test(`S14-05: ID${id} released ignored popup ${ignored} does not swallow the next OK`, () => {
    const h = harness(id);
    try {
      h.controller.routeKeyEvent(key(ignored));
      assert.equal(h.controller.routeKeyUp(key(ignored)), true);
      h.frame();
      assert.equal(h.session.snapshot().popup, 0);
      assert.equal(h.controller._pendingNativeKey, null);
      h.controller.routeKeyEvent(key('Enter'));
      h.frame();
      assert.equal(h.session.snapshot().popup, -1);
    } finally {
      h.controller.destroy();
    }
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s14-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s14-clock", async () => {
function harness(id, pressedAt) {
  let time = pressedAt, next = 0;
  const frames = new Map();
  const session = new MiniGameSession({ id });
  session.dispatch({ type: 'confirm' });
  const controller = createMiniGameController(session, {
    nativeKeyRender: true, now: () => time,
    scheduler: { requestFrame(fn) { frames.set(++next, fn); return next; }, cancelFrame(n) { frames.delete(n); } },
    onNativeLockPoint: () => ({ kind: 'up', index: 0 }),
    onPaint: (_snap, { advance }) => { if (advance) controller.repeatNativeLockAfterPaint(); },
  });
  return { session, controller,
    frame(at) { time = at; const due = [...frames.values()]; frames.clear(); for (const fn of due) fn(); },
  };
}

// MC_knlCurrentTime 0x620bc -> currentTime 0x690b8 reads integer seconds
// and milliseconds (0x690c8..0x690e0). Sla_Move 0x52eac..0x52eb0 is >500.
test('S14-11: slate hold compares separately quantized absolute clock samples', () => {
  for (const [pressed, rendered, step] of [[2000.1, 2500.9, 1], [2000.9, 2501.1, 3]]) {
    const h = harness(3, pressed);
    h.controller.routeKeyEvent({ key: 'ArrowLeft', code: 'ArrowLeft' });
    h.frame(rendered);
    assert.equal(h.session.snapshot().positions[0].x, 77 - step, `${pressed} -> ${rendered}`);
    h.controller.destroy();
  }
});

// MiniGame_Render 0x54fa4..0x54fb4 subtracts integer timestamps;
// 0x557f8..0x557fc requires strictly more than 1000ms before repeating.
for (const id of [4, 5]) {
  test(`S14-11: ID${id} lock does not repeat at fractional elapsed 1000.8ms`, () => {
    const h = harness(id, 2000.1);
    h.controller.queueNativeLockPoint({ x: 100, y: 175 });
    h.frame(2000.1);
    assert.equal(h.session.snapshot().digits[0], 1);
    h.frame(3000.9);
    assert.equal(h.session.snapshot().digits[0], 1, 'integer elapsed is 1000ms');
    h.frame(3001);
    assert.equal(h.session.snapshot().digits[0], 2, 'first eligible repeat at 1001ms');
    h.controller.destroy();
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s14-f01-approved-puzzle-audit.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s14-f01-approved-puzzle-audit", async () => {
const ROOT = resolve(dirname(fileURLToPath(__TESTS_URL)), '..');
const NATIVE = resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32');

// Native MiniGame_checkTouchPoint ID2 branch 0x53220..0x532a0:
// 0x53240 add r2,r3,#0x4e -> touch x <= baseX+100 (160), inclusive;
// 0x53260 add ip,r2,#0x4e -> touch y <= baseY+99 (226), inclusive;
// 0x53284/0x5328c push (baseY+113, baseX+45, 33, 14) into
// MainFrame_isPointInZone 0x4db3c, which adds width/height (0x4db4c, 0x4db5c)
// and compares inclusively: native OK zone x 105..138, y 240..254.
// Approved ROP1-B179 ends the port cell zone at the drawn grid edge x=158 and
// tests the drawn OK frame (104,239,33,14) with strict upper bounds.
test('Approved ROP1-B179 declares the native OK zone and grid right edge once', () => {
  const declared = puzzle.PUZZLE_APPROVED_ROP1_B179;
  assert.equal(declared.id, 'ROP1-B179');
  assert.equal(declared.native_cell_right, 160);
  assert.equal(declared.port_cell_right, 158);
  assert.deepEqual({ ...declared.native_confirm }, { left: 105, top: 240, right: 138, bottom: 254 });
  assert.deepEqual({ ...declared.port_confirm }, { left: 104, top: 239, right: 136, bottom: 252 });
});

test('declared points are approved corrections and an undeclared null fails closed', () => {
  const declared = puzzle.PUZZLE_APPROVED_ROP1_B179;
  const classify = audit.classifyPuzzleTouchDivergence;
  // (160,174): the native cell gate still accepts cell 6; the port rejects the
  // 2px band right of the drawn tiles (x 159..160) under ROP1-B179.
  assert.deepEqual(audit.nativePuzzleCell(160, 174), { kind: 'cell', cell: 6 });
  assert.equal(puzzle.puzzleHitFromPoint(160, 174), null);
  assert.equal(classify({ x: 160, y: 174 }, { kind: 'cell', cell: 6 }, null, declared), 'ROP1-B179');
  // (104,239): the drawn OK frame corner is outside the native zone but the
  // port confirms there.
  assert.equal(audit.nativePuzzleCell(104, 239), null);
  assert.deepEqual(puzzle.puzzleHitFromPoint(104, 239), { kind: 'confirm' });
  assert.equal(classify({ x: 104, y: 239 }, null, { kind: 'confirm' }, declared), 'ROP1-B179');
  // (137,240): native OK zone pixel one column right of the drawn frame.
  assert.deepEqual(audit.nativePuzzleCell(137, 240), { kind: 'confirm' });
  assert.equal(puzzle.puzzleHitFromPoint(137, 240), null);
  assert.equal(classify({ x: 137, y: 240 }, { kind: 'confirm' }, null, declared), 'ROP1-B179');
  // Shared points are not declared differences: both sides agree, and a null
  // the port would return at such a point is a regression, not a correction.
  assert.deepEqual(audit.nativePuzzleCell(158, 174), { kind: 'cell', cell: 5 });
  assert.deepEqual(puzzle.puzzleHitFromPoint(158, 174), { kind: 'cell', cell: 5 });
  assert.equal(classify({ x: 158, y: 174 }, { kind: 'cell', cell: 5 }, { kind: 'cell', cell: 5 }, declared), null);
  assert.throws(
    () => classify({ x: 158, y: 174 }, { kind: 'cell', cell: 5 }, null, declared),
    /Undeclared native-accepted puzzle point \(158,174\)/,
  );
  assert.throws(
    () => classify({ x: 120, y: 245 }, { kind: 'confirm' }, null, declared),
    /Undeclared native-accepted puzzle point \(120,245\)/,
  );
});

test('finite-domain audit records Approved ROP1-B179 instead of crashing', {
  skip: !existsSync(NATIVE) && 'local reviewed ARM binary is not available',
}, async () => {
  // Production path: the same audit the landing check runs. At the base it
  // threw "Cannot read properties of null (reading 'cell')" at (160,174).
  const result = await audit.runFastAudit(ROOT, { measureSource: false });
  const approved = result.checks.find((row) => row.id === 'puzzle-approved-rop1-b179');
  assert.ok(approved, 'declared-correction row must exist');
  assert.equal(approved.mismatches, 0);
  // 130 cell-gate points in the x 159..160 band (native cells 0..8) plus 140
  // OK-zone points outside the drawn frame.
  assert.equal(approved.cases, 270);
  const shared = result.checks.find((row) => row.id === 'puzzle-shared-point-moves');
  assert.ok(shared, 'shared-point parity probe must exist');
  assert.equal(shared.cases, 2);
  assert.equal(shared.mismatches, 0);
  assert.equal(result.findings.some((finding) => finding.id === 'puzzle-right-edge-clamp'), false);
  assert.equal(result.findings.some((finding) => finding.id === 'puzzle-shared-point-move'), false);
  const correction = result.approved_corrections.find((entry) => entry.id === 'ROP1-B179');
  assert.ok(correction, 'the audit must record the declared correction');
  assert.deepEqual(correction.reproduction, {
    point: { x: 160, y: 174 },
    native: { kind: 'cell', cell: 6 },
    port: null,
    native_board_after: [6, 0, 5, 1, 4, 2, 3, 7, 99],
    port_board_after: null,
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s14-key-release.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s14-key-release", async () => {
const key = (value, code = value) => ({ key: value, code });

function harness(id) {
  let time = 2000, next = 0;
  const callbacks = new Map();
  const session = new MiniGameSession({ id });
  const controller = createMiniGameController(session, {
    nativeKeyRender: true, now: () => time,
    scheduler: {
      requestFrame(fn) { callbacks.set(++next, fn); return next; },
      cancelFrame(token) { callbacks.delete(token); },
    },
  });
  return {
    session, controller,
    frame(at) {
      time = 2000 + at;
      const due = [...callbacks.values()];
      callbacks.clear();
      for (const fn of due) fn();
    },
  };
}

// APK MainActivity.toWipiKey code_item 0x3d634 maps only Android4,
// 7..23 and66; its default at pc0x0a returns0. dispatchKeyEvent
// code_item 0x3d574 pc0x15..0x19 skips queueKey for that zero mapping,
// for both DOWN and UP. These web keys have no phone-key equivalent.
const unmapped = [
  key('a', 'KeyA'), key('A', 'KeyA'), key('z', 'KeyZ'),
  key('Shift', 'ShiftLeft'), key('Control', 'ControlLeft'),
  key('Alt', 'AltLeft'), key('Meta', 'MetaLeft'), key('Tab'), key('F1'),
  key('Backspace'), key('+', 'NumpadAdd'), key('/', 'NumpadDivide'),
  key(''), null, undefined,
];

for (const id of [2, 3, 4, 5, 6]) {
  test(`S14-08: ID${id} unmapped releases preserve an unconsumed instruction OK`, () => {
    const h = harness(id);
    try {
      h.frame(0);
      h.controller.routeKeyEvent(key('Enter'));
      for (const event of unmapped) {
        assert.equal(h.controller.routeKeyUp(event), false, JSON.stringify(event));
      }
      h.frame(50);
      assert.equal(h.session.snapshot().popup, -1, 'the pending supported key still reaches KeyProc');
    } finally {
      h.controller.destroy();
    }
  });
}

// MiniGame_KeyProc 0x54b9c..0x54c9c retains the ID3 direction latch
// while its timestamp is positive; each Render can call Sla_Move0x52df8.
// MiniGame_KeyReleased 0x53f5c..0x53f60 clears that latch only after the
// host has delivered an actual mapped key release.
for (const event of unmapped.filter(Boolean)) {
  test(`S14-08: slate Up continues through unrelated ${JSON.stringify(event)} release`, () => {
    const h = harness(3);
    try {
      h.controller.routeKeyEvent(key('Enter'));
      h.frame(0);
      h.controller.routeKeyUp(key('Enter'));
      assert.equal(h.session.snapshot().positions[0].y, 122);
      h.controller.routeKeyEvent(key('ArrowUp'));
      h.frame(50);
      assert.equal(h.session.snapshot().positions[0].y, 121);
      h.controller.routeKeyEvent(event);
      assert.equal(h.controller.routeKeyUp(event), false);
      h.frame(100);
      assert.equal(h.session.snapshot().positions[0].y, 120, 'held Up survives the unmapped UP');
      h.controller.routeKeyUp(key('ArrowUp'));
      h.frame(150);
      assert.equal(h.session.snapshot().positions[0].y, 120, 'mapped UP really releases the hold');
    } finally {
      h.controller.destroy();
    }
  });
}

// KeyReleased 0x53f5c..0x53f60 does not compare against the held key.
// Approved ROP1-B45 keeps an unconsumed key through any mapped release;
// Render applies it once. A consumed ID3 direction clears on that release.
// Focus/composition/modifier guards are key-DOWN guards; changing focus
// must not turn the physical release of a supported key into a lost UP.
const mapped = [
  key('Enter'), key(' '), key('Spacebar'), key('', 'Space'), key('', 'Enter'),
  key('Escape'), ...['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].map(value => key(value)),
  ...Array.from({ length: 10 }, (_, i) => key(String(i), `Digit${i}`)),
  key('', 'Numpad0'), key('', 'Numpad5'), key('', 'Numpad8'),
  key('*'), key('#'), key('', 'NumpadMultiply'), key('', 'NumpadSubtract'),
  { ...key('ArrowLeft'), target: { tagName: 'INPUT' }, ctrlKey: true, altKey: true,
    metaKey: true, isComposing: true },
];
for (const id of [2, 3, 4, 5, 6]) {
  test(`S14-05: ID${id} an unconsumed instruction OK survives every mapped release`, () => {
    for (const event of mapped) {
      const h = harness(id);
      try {
        h.controller.routeKeyEvent(key('Enter'));
        assert.equal(h.controller.routeKeyUp(event), true, JSON.stringify(event));
        assert.equal(h.controller._pendingNativeKey?.key, 'Enter');
        h.frame(50);
        assert.equal(h.session.snapshot().popup, -1);
      } finally {
        h.controller.destroy();
      }
    }
  });
}

test('S14-05: ID3 held ArrowLeft stays pending after Render until a mapped keyup', () => {
  const h = harness(3);
  try {
    h.controller.routeKeyEvent(key('Enter'));
    h.frame(0);
    h.controller.routeKeyUp(key('Enter'));
    assert.equal(h.session.snapshot().popup, -1);
    h.controller.routeKeyEvent(key('ArrowLeft'));
    h.frame(50);
    assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
    assert.equal(h.controller._nativeKeyConsumed, true);
    assert.equal(h.controller._nativeSlateKeyHeld, true);
    assert.equal(h.controller.routeKeyUp(key('ArrowRight')), true);
    // Approved ROP1-B130 (S14-01, round 14): an unrelated key release leaves the held slate direction intact.
    assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
    assert.equal(h.controller._nativeSlateKeyHeld, true);
    assert.equal(h.controller.routeKeyUp(key('ArrowLeft')), true);
    assert.equal(h.controller._pendingNativeKey, null);
    assert.equal(h.controller._nativeSlateKeyHeld, false);
  } finally {
    h.controller.destroy();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s14-original-bugs.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s14-original-bugs", async () => {
// MiniGame_Initialize 0x55f98/0x55fb8/0x55fd4 reads widths of children
// 3/5/7 for Y too in APK; Approved ROP1-B44 (S14-02) uses heights for Y.
test('Approved ROP1-B44 (S14-02): slate limits subtract piece height for vertical limit', () => {
  const session = new MiniGameSession({ id: 3 });
  const limits = [{ x: 77, y: 122 }, { x: 69, y: 97 }, { x: 23, y: 52 }];
  const dimensions = [[7, 7], [7, 7], [120, 146], [43, 24], [43, 24],
    [51, 49], [51, 49], [97, 94], [97, 94]].map(([w, h]) => ({ w, h }));
  assert.deepEqual(slateLimitsFromAssets(dimensions), limits);
  assert.deepEqual(session.snapshot().positions, limits);
  assert.deepEqual(session.snapshot().limits, limits);
  session.dispatch({ type: 'confirm' });
  for (let layer = 0; layer < 3; layer++) {
    session.dispatch({ type: 'slateMove', layer, dx: -1000, dy: -1000 });
    assert.deepEqual(session.snapshot().positions[layer], { x: 0, y: 0 });
    session.dispatch({ type: 'slateMove', layer, dx: 1000, dy: 1000 });
    assert.deepEqual(session.snapshot().positions[layer], limits[layer]);
  }
});

// MainFrame_setTouchPointTime 0x4e194..0x4e1a8 in APK omitted ID6 from the
// timestamp gate. Approved ROP1-B48 (S14-08) enables hold-repeat for ID6 too.
test('Approved ROP1-B48 (S14-08): ID6 repeats the held arrow like ID4/5', () => {
  for (const id of [4, 5, 6]) {
    let time = 2000, next = 0;
    const frames = new Map();
    const session = new MiniGameSession({ id });
    session.dispatch({ type: 'confirm' });
    const controller = createMiniGameController(session, {
      nativeKeyRender: true, now: () => time,
      scheduler: { requestFrame(fn) { frames.set(++next, fn); return next; }, cancelFrame(n) { frames.delete(n); } },
      onNativeLockPoint: () => ({ kind: 'up', index: 0 }),
      onPaint: (_snap, { advance }) => { if (advance) controller.repeatNativeLockAfterPaint(); },
    });
    const frame = ms => { time = ms; const due = [...frames.values()]; frames.clear(); for (const fn of due) fn(); };
    controller.queueNativeLockPoint({ x: 100, y: 175 });
    frame(2000);
    assert.equal(session.snapshot().digits[0], 1);
    for (let i = 0; i < 5; i++) frame(3101 + i);
    assert.equal(session.snapshot().digits[0], 3, `ID${id}`);
    controller.destroy();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s14-original-input.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s14-original-input", async () => {
const key = value => ({ key: value, code: value });

// MiniGame_Render 0x54ed8..0x54f04 uses LOCK_X 0x6e67c = [40,56,72].
// Approved ROP1-B47 (S14-07): aligns digit touch rect with LOCK_X,
// making the leftmost visible pixel (100,183) selectable.
for (const id of [4, 5, 6]) {
  test(`Approved ROP1-B47 (S14-07): ID${id} first digit's visible left pixel selects it`, () => {
    let h;
    h = harness(id, {
      onNativeLockPoint: point => lockHitFromPoint(point.x, point.y, h.session.snapshot().selectedDigit),
    });
    try {
      h.controller.routeKeyEvent(key('Enter'));
      h.frame(0);
      h.controller.routeKeyUp(key('Enter'));
      h.at(10);
      h.controller.routeKeyEvent(key('ArrowRight'));
      h.frame(50);
      h.controller.routeKeyUp(key('ArrowRight'));
      assert.equal(h.session.snapshot().selectedDigit, 1);
      const draw = buildLockDrawList(h.session.snapshot());
      assert.deepEqual(draw.glyphs.map(({ x, y, child }) => [x, y, child]),
        [[100, 178, 3], [116, 178, 3], [132, 178, 3]]);
      assert.deepEqual(lockHitFromPoint(100, 183, 1), { kind: 'digit', index: 0 });
      h.at(60);
      h.controller.queueNativeLockPoint({ x: 100, y: 183 });
      h.frame(100);
      assert.equal(h.session.snapshot().selectedDigit, 0, 'visible leftmost column selects the first digit');
    } finally {
      h.controller.destroy();
    }
  });
}

function harness(id, extra = {}) {
  let time = 2000, next = 0;
  const callbacks = new Map();
  const session = new MiniGameSession({ id });
  const controller = createMiniGameController(session, {
    nativeKeyRender: true,
    now: () => time,
    scheduler: {
      requestFrame(fn) { callbacks.set(++next, fn); return next; },
      cancelFrame(token) { callbacks.delete(token); },
    },
    ...extra,
  });
  return {
    session, controller,
    at(at) { time = 2000 + at; },
    frame(at) {
      time = 2000 + at;
      const due = [...callbacks.values()];
      callbacks.clear();
      for (const fn of due) fn();
    },
  };
}

// MiniGame_Lock_set_LockFrm 0x52c0c..0x52c10 initializes signed16 -1.
// Approved ROP1-B46 (S14-06): port cycles 0..99 so repeat interval is always 4 renders.
for (const id of [4, 5]) {
  test(`Approved ROP1-B46 (S14-06): ID${id} held lock arrow maintains regular 4-render repeat at counter wrap`, () => {
    let h;
    h = harness(id, {
      onNativeLockPoint: point => lockHitFromPoint(point.x, point.y, h.session.snapshot().selectedDigit),
      onPaint: (_snapshot, { advance }) => { if (advance) h.controller.repeatNativeLockAfterPaint(); },
    });
    try {
      h.controller.routeKeyEvent(key('Enter'));
      h.frame(0);
      h.controller.routeKeyUp(key('Enter'));
      h.at(50);
      h.controller.queueNativeLockPoint({ x: 107, y: 171 });
      h.frame(50);
      assert.deepEqual(h.session.snapshot().digits, [1, 0, 0]);
      h.frame(1050);
      assert.equal(h.session.snapshot().digits[0], 1, 'elapsed exactly 1000ms does not repeat');
      const updates = [];
      for (let index = 0; index <= 105; index++) {
        const before = h.session.snapshot().digits[0];
        h.frame(1100 + index * 50);
        if (h.session.snapshot().digits[0] !== before) updates.push(index);
      }
      assert.deepEqual(updates, Array.from({ length: 27 }, (_, i) => i * 4));
      assert.equal(updates.at(-2) - updates.at(-3), 4, 'repeat interval remains 4 renders at counter wrap');
      h.controller.releaseNativeLockPoint();
      const digits = h.session.snapshot().digits;
      h.frame(6450);
      assert.deepEqual(h.session.snapshot().digits, digits, 'release stops repeat');
    } finally {
      h.controller.destroy();
    }
  });
}

// MiniGame_KeyPressed 0x54010..0x5403c only latches; KeyReleased 0x53f5c..0x53f60
// in APK cleared time/key before render. Approved ROP1-B45 preserves unconsumed tap.
for (const id of [2, 3, 4, 5, 6]) {
  test(`Approved ROP1-B45 (S14-05): ID${id} preserves a supported OK tap between scheduled renders`, () => {
    const h = harness(id);
    try {
      h.frame(0);
      h.at(10);
      h.controller.routeKeyEvent(key('Enter'));
      assert.equal(h.session.snapshot().popup, 0, 'key-down does not process the popup');
      h.at(30);
      assert.equal(h.controller.routeKeyUp(key('Enter')), true);
      h.frame(50);
      assert.equal(h.session.snapshot().popup, -1, 'short tap is consumed by the next render');
    } finally {
      h.controller.destroy();
    }
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s14-r14-b130-key-latch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s14-r14-b130-key-latch", async () => {
/**
 * Approved ROP1-B130 (S14-01, round 14).
 * Native: MiniGame_KeyPressed 0x53ff0, MiniGame_KeyReleased 0x53f20, MiniGame_KeyProc 0x542ac.
 * APK:
 *   - MiniGame_KeyReleased 0x53f54..0x53f60 clears _iKeyCode=-9999 and _lMouseCTime=0
 *     for EVERY released key, regardless of which key was released.
 *   - MiniGame_KeyPressed 0x54010..0x54018 drops any key-down while _iKeyCode != -9999,
 *     so a latched ignored key swallows touch acknowledgement of popups (KeyPressed(-5) dropped).
 * Port improvement (Approved ROP1-B130):
 *   - A key release clears the latch only when the released key matches the latched key.
 *   - An unrelated key release does not cancel a held slate direction.
 *   - A latched key never swallows the touch acknowledgement of a popup.
 *   - A key press may take the latch when the latched key is no longer physically held.
 */

const key = (value, code = value) => ({ key: value, code });

function harness(id) {
  let time = 2000, next = 0;
  const callbacks = new Map();
  const session = new MiniGameSession({ id });
  const controller = createMiniGameController(session, {
    nativeKeyRender: true,
    now: () => time,
    scheduler: {
      requestFrame(fn) { callbacks.set(++next, fn); return next; },
      cancelFrame(token) { callbacks.delete(token); },
    },
  });
  return {
    session,
    controller,
    at(at) { time = 2000 + at; },
    frame(dt = 55) {
      time += dt;
      const due = [...callbacks.values()];
      callbacks.clear();
      for (const fn of due) fn();
    },
  };
}

test('Approved ROP1-B130 (S14-01): ID3 held slate direction continues through unrelated key release', () => {
  const h = harness(3);
  try {
    // Dismiss intro popup
    h.controller.routeKeyEvent(key('Enter'));
    h.frame();
    h.controller.routeKeyUp(key('Enter'));
    assert.equal(h.session.snapshot().popup, -1);

    const initialX = h.session.snapshot().positions[0].x; // 77
    assert.equal(initialX, 77);

    // Press and hold ArrowLeft
    h.controller.routeKeyEvent(key('ArrowLeft'));
    h.frame(); // moves left to 76
    h.frame(); // moves left to 75
    assert.equal(h.session.snapshot().positions[0].x, 75);

    // Tap and release an unrelated key ('*' or 'ArrowUp') while ArrowLeft is still held
    h.controller.routeKeyEvent(key('*', 'NumpadMultiply'));
    assert.equal(h.controller.routeKeyUp(key('*', 'NumpadMultiply')), true);

    // At base: releasing '*' clears the latch (_iKeyCode=-9999), stopping movement.
    // Under Approved ROP1-B130: releasing '*' does not clear the latch; held ArrowLeft continues moving.
    h.frame(); // moves to 74
    h.frame(); // moves to 73
    assert.equal(h.session.snapshot().positions[0].x, 73, 'slate continues moving after unrelated key release');

    // Only releasing the held ArrowLeft stops movement
    h.controller.routeKeyUp(key('ArrowLeft'));
    h.frame();
    assert.equal(h.session.snapshot().positions[0].x, 73, 'releasing the latched key stops movement');
  } finally {
    h.controller.destroy();
  }
});

for (const id of [0, 2, 3, 4, 5, 6]) {
  test(`Approved ROP1-B130 (S14-01): ID${id} latched ignored key does not swallow popup touch acknowledgement`, () => {
    const h = harness(id);
    try {
      assert.equal(h.session.snapshot().popup, 0, 'starts with intro popup');

      // Press an ignored key on the popup (ArrowLeft)
      h.controller.routeKeyEvent(key('ArrowLeft'));
      h.frame();
      assert.equal(h.session.snapshot().popup, 0, 'ArrowLeft does not acknowledge popup');
      assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft', 'ArrowLeft is latched');

      // Touch the screen to acknowledge the popup
      if (id === 0) h.controller.queueNativeWallPoint({ x: 120, y: 150 });
      else if (id === 2) h.controller.queueNativePuzzlePoint({ x: 120, y: 150 });
      else if (id === 3) h.controller.queueNativeSlatePoint({ x: 120, y: 150 });
      else h.controller.queueNativeLockPoint({ x: 120, y: 150 });

      h.frame();
      // At base: KeyPressed(-5) from touch is dropped because _iKeyCode is ArrowLeft (popup stays 0).
      // Under Approved ROP1-B130: popup touch acknowledgement is never swallowed (popup becomes -1).
      assert.equal(h.session.snapshot().popup, -1, 'popup acknowledged despite latched key');
    } finally {
      h.controller.destroy();
    }
  });
}

// MiniGame_KeyProc 0x542f8..0x54310 and MiniGame_checkTouchPoint 0x53064..0x53094:
// a latched key drops KeyPressed(-5). Approved ROP1-B130 lets the Dry touch
// acknowledgement through on popups 0, 2 and 3. queueNativeDryerPoint is the
// production ID1 path (view.js onNativeDryerPoint -> steamHitFromPoint).
test('Approved ROP1-B130 (S14-01): ID1 Dry latched key does not swallow popup touch acknowledgement', () => {
  for (const popup of [0, 2, 3]) {
    let time = 2000, next = 0;
    const callbacks = new Map();
    const exits = [];
    const session = new MiniGameSession({ id: 1 });
    if (popup !== 0) session.openPopup(popup);
    const controller = createMiniGameController(session, {
      nativeDryerInput: true,
      now: () => time,
      onNativeDryerPoint: (point) => steamHitFromPoint(point.x, point.y),
      onExit(result) { exits.push(result); },
      scheduler: {
        requestFrame(fn) { callbacks.set(++next, fn); return next; },
        cancelFrame(token) { callbacks.delete(token); },
      },
    });
    try {
      assert.equal(session.snapshot().popup, popup);
      controller.routeKeyEvent(key('ArrowLeft'));
      const frame = () => {
        time += 55;
        const due = [...callbacks.values()];
        callbacks.clear();
        for (const fn of due) fn();
      };
      frame();
      assert.equal(session.snapshot().popup, popup, `ArrowLeft does not acknowledge popup ${popup}`);
      assert.equal(controller._pendingNativeKey?.key, 'ArrowLeft');
      assert.equal(controller.queueNativeDryerPoint({ x: 120, y: 150 }), true);
      frame();
      if (popup === 0) {
        assert.equal(session.snapshot().popup, -1, 'intro touch acknowledgement is not swallowed');
        assert.equal(exits.length, 0);
      } else {
        assert.equal(exits.length, 1);
        assert.equal(exits[0].outcome, popup === 2 ? 'success' : 'failure');
      }
    } finally {
      controller.destroy();
    }
  }
});

// MiniGame_KeyPressed 0x54010..0x5401c drops a press while the latch is occupied.
// Approved ROP1-B130 lets a press replace a key that was released before Render.
test('Approved ROP1-B130 (S14-01): a key released before Render can be replaced', () => {
  const wall = harness(0);
  const dry = (() => {
    let time = 2000, next = 0;
    const callbacks = new Map();
    const session = new MiniGameSession({ id: 1 });
    const controller = createMiniGameController(session, {
      nativeDryerInput: true,
      now: () => time,
      onNativeDryerPoint: (point) => steamHitFromPoint(point.x, point.y),
      onNativeWallPoint: (point) => wallHitFromPoint(point.x, point.y),
      scheduler: {
        requestFrame(fn) { callbacks.set(++next, fn); return next; },
        cancelFrame(token) { callbacks.delete(token); },
      },
    });
    return {
      session,
      controller,
      frame(dt = 55) {
        time += dt;
        const due = [...callbacks.values()];
        callbacks.clear();
        for (const fn of due) fn();
      },
    };
  })();
  try {
    for (const h of [wall, dry]) {
      h.controller.routeKeyEvent(key('ArrowLeft'));
      assert.equal(h.controller.routeKeyUp(key('ArrowLeft')), true);
      assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
      assert.equal(h.controller._pendingNativeKeyReleased, true);
      h.controller.routeKeyEvent(key('Enter'));
      assert.equal(h.controller._pendingNativeKey?.key, 'Enter', 'released-before-Render Enter replaces ArrowLeft');
      h.frame();
      assert.equal(h.session.snapshot().popup, -1, `ID${h.session.id} replacement Enter acknowledges the intro`);
    }
  } finally {
    wall.controller.destroy();
    dry.controller.destroy();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s14-r14-b131-hit-boxes.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s14-r14-b131-hit-boxes", async () => {
/**
 * Approved ROP1-B131 (S14-02, round 14).
 * Native: MainFrame_isPointInZone 0x4db3c, MiniGame_checkTouchRegion 0x52c20.
 * APK:
 *   - MainFrame_isPointInZone compares with inclusive upper bounds (zx <= x <= zx+w, zy <= y <= zy+h),
 *     making every zone 1px wider and 1px taller than nominal size (w+1 x h+1 pixels).
 *   - MiniGame_checkTouchRegion 0x52cb4..0x52cf4 applies identical inclusive bounds to the picture.
 * Port improvement (Approved ROP1-B131):
 *   - Minigame hit tests match drawn art using strict upper bounds (x < zx+w, y < zy+h).
 *   - Zones already changed by Approved ROP1-B02/B05/B47/B101/B102 remain unchanged.
 */

test('Approved ROP1-B131 (S14-02): slate selector boxes match drawn 7x7 art with strict upper bounds', () => {
  const box1 = slateBoxRect(1); // { x: 71, y: 262, w: 7, h: 7 }
  // Right endpoint pixel (71 + 7 = 78):
  // At base (APK inclusive): 78, 262 selected layer 1.
  // Under Approved ROP1-B131: 78, 262 is outside the 7x7 box (71..77) and falls through to picture move.
  assert.deepEqual(slateHitFromPoint(box1.x + box1.w - 1, 262), { kind: 'select', layer: 1 }, '77,262 is inside box 1');
  assert.deepEqual(slateHitFromPoint(box1.x + box1.w, 262), { kind: 'move' }, '78,262 is outside box 1');
});

test('Approved ROP1-B131 (S14-02): slate picture and cancel zones match drawn art with strict upper bounds', () => {
  // Picture (60, 127, w: 120, h: 146): x < 180, y < 273
  // At base: x=180, y=200 was inside picture ({ kind: 'move' }).
  // Under Approved ROP1-B131: x=180, y=200 is outside picture (null).
  assert.deepEqual(slateHitFromPoint(179, 200), { kind: 'move' }, '179,200 is inside picture');
  assert.equal(slateHitFromPoint(180, 200), null, '180,200 is outside picture');

  // Cancel (188, 368, w: 50, h: 30): x < 238, y < 398
  // At base: x=238, y=380 was inside cancel ({ kind: 'cancel' }).
  // Under Approved ROP1-B131: x=238, y=380 is outside cancel (null).
  assert.deepEqual(slateHitFromPoint(237, 380), { kind: 'cancel' }, '237,380 is inside cancel');
  assert.equal(slateHitFromPoint(238, 380), null, '238,380 is outside cancel');
});

test('Approved ROP1-B131 (S14-02): lock digit columns and confirm zone match drawn art with strict upper bounds', () => {
  const digit0 = lockDigitRect(0); // { x: 100, y: 178, w: 12, h: 21 }
  // At base: x=112, y=183 was inside digit 0 ({ kind: 'digit', index: 0 }).
  // Under Approved ROP1-B131: x=112, y=183 is outside digit 0 (null).
  assert.deepEqual(lockHitFromPoint(digit0.x + digit0.w - 1, 183, 0), { kind: 'digit', index: 0 });
  assert.equal(lockHitFromPoint(digit0.x + digit0.w, 183, 0), null, '112,183 is outside digit 0');

  // Lock confirm (106, 243, w: 33, h: 14): x < 139, y < 257
  // At base: x=139, y=250 was inside confirm ({ kind: 'confirm' }).
  // Under Approved ROP1-B131: x=139, y=250 is outside confirm (null).
  assert.deepEqual(lockHitFromPoint(LOCK_CONFIRM.x + LOCK_CONFIRM.w - 1, 250, 0), { kind: 'confirm' });
  assert.equal(lockHitFromPoint(LOCK_CONFIRM.x + LOCK_CONFIRM.w, 250, 0), null, '139,250 is outside lock confirm');
});

test('Approved ROP1-B131 (S14-02): lock up/down arrow zones match drawn art with strict upper bounds', () => {
  const arrows = lockArrowRects(0);
  // At base: inclusive endpoints were accepted.
  // Under Approved ROP1-B131: endpoints are outside (null).
  assert.equal(lockHitFromPoint(arrows.up.x + arrows.up.w, arrows.up.y + arrows.up.h, 0), null);
  assert.equal(lockHitFromPoint(arrows.up.x + arrows.up.w, arrows.up.y, 0), null);
  assert.equal(lockHitFromPoint(arrows.down.x + arrows.down.w, arrows.down.y + arrows.down.h, 0), null);

  // Interior pixels 1px inside boundaries hit digit/up/down:
  assert.deepEqual(lockHitFromPoint(arrows.up.x + arrows.up.w - 1, arrows.up.y + arrows.up.h - 1, 0),
    { kind: 'digit', index: 0 });
  assert.deepEqual(lockHitFromPoint(arrows.up.x + arrows.up.w - 1, arrows.up.y, 0),
    { kind: 'up', index: 0, dir: 'up' });
  assert.deepEqual(lockHitFromPoint(arrows.down.x + arrows.down.w - 1, arrows.down.y + arrows.down.h - 1, 0),
    { kind: 'down', index: 0, dir: 'down' });
});

test('Approved ROP1-B131 (S14-02): puzzle confirm zone matches drawn art with strict upper bounds', () => {
  // Puzzle confirm is (104, 239, 33, 14) per Approved ROP1-B179 (drawn button; native zone 105,240): x < 137, y < 253.
  // At base: the inclusive corner was inside confirm ({ kind: 'confirm' }).
  // Under Approved ROP1-B131: that corner is outside confirm (null).
  assert.deepEqual(puzzleHitFromPoint(PUZZLE_CONFIRM.x + PUZZLE_CONFIRM.w - 1, PUZZLE_CONFIRM.y + PUZZLE_CONFIRM.h - 1), { kind: 'confirm' });
  assert.equal(puzzleHitFromPoint(PUZZLE_CONFIRM.x + PUZZLE_CONFIRM.w, PUZZLE_CONFIRM.y + 10), null, '137,249 is outside puzzle confirm');
});

// MiniGame_checkTouchRegion 0x52c68/0x52c6c branch ID0 and ID1 into the shared
// inclusive compares at 0x52cbc..0x52cf4. The 120x146 pictures (VFS PNG
// 120x146) therefore accept (180,200), (120,273) and (180,273). view.js
// onNativeWallPoint / onNativeDryerPoint call these production hit functions.
test('Approved ROP1-B131 (S14-02): ID0 wall picture uses the strict 120x146 gate', () => {
  assert.equal(wallHitFromPoint(179, 200), 3, '179,200 stays in region 3');
  assert.equal(wallHitFromPoint(180, 200), null, '180,200 is outside the picture');
  assert.equal(wallHitFromPoint(120, 272), 5, 'B01 still clamps the interior bottom pixel');
  assert.equal(wallHitFromPoint(120, 273), null, '120,273 is outside the picture');
  assert.equal(wallHitFromPoint(179, 272), 5, '179,272 stays in region 5');
  assert.equal(wallHitFromPoint(180, 273), null, '180,273 is outside the picture');
});

test('Approved ROP1-B131 (S14-02): ID1 Dry picture uses the strict 120x146 gate', () => {
  assert.equal(steamHitFromPoint(179, 200), 3, '179,200 stays in region 3');
  assert.equal(steamHitFromPoint(180, 200), null, '180,200 is outside the picture');
  assert.equal(steamHitFromPoint(120, 272), 5, 'B03 still clamps the interior bottom pixel');
  assert.equal(steamHitFromPoint(120, 273), null, '120,273 is outside the picture');
  assert.equal(steamHitFromPoint(179, 272), 5, '179,272 stays in region 5');
  assert.equal(steamHitFromPoint(180, 273), null, '180,273 is outside the picture');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s14-r15-02-physical-key-latch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s14-r15-02-physical-key-latch", async () => {
/**
 * S14-02 (round 15): Match Pack-1 minigame key-up against recorded physical KeyboardEvent.code.
 *
 * Native reference (libroomofprey1.arm32):
 *   - MiniGame_KeyReleased @ 0x53f20: 0x53f54..0x53f60 clears _lMouseCTime = 0 (0x53f5c) and
 *     _iKeyCode = -9999 (0x53f60) on key release, so no key latch survives a physical release.
 *   - MiniGame_KeyPressed @ 0x53ff0: 0x54010..0x5402c latches a key only when _iKeyCode == -9999.
 *   - MiniGame_KeyProc @ 0x542ac: non-acknowledge keys on popups 0/2/3 return at 0x5430c with the
 *     latch retained until release; ID3 Slate direction keys are retained while _lMouseCTime > 0
 *     (0x54b9c -> GameFrame_IsDirectionKey 0x3c43c -> 0x54c7c).
 *
 * Port rule (Approved ROP1-B130 + S14-02 fix):
 *   - Match key-up by the physical key identity recorded when the latch was taken
 *     (KeyboardEvent.code, or the normalized native key code it maps to), so releasing Shift
 *     before Digit8/Digit3 (or pressing Shift/NumLock/IME during a held key) never strands the
 *     latch, while unrelated key-ups still preserve an active latch under ROP1-B130 / ROP1-B97
 *     and S06-02 FIFO composition stays intact.
 */

function createHarness(id, { popup = 0 } = {}) {
  let time = 2000;
  let seq = 0;
  const callbacks = new Map();
  const exits = [];
  const session = new MiniGameSession({ id });
  if (popup !== 0) {
    if (popup === -1) session.dispatch({ type: 'confirm' });
    else session.openPopup(popup);
  }
  const controller = createMiniGameController(session, {
    nativeKeyRender: [0, 2, 3, 4, 5, 6].includes(id),
    nativeDryerInput: id === 1,
    now: () => time,
    onNativeDryerPoint: (pt) => steamHitFromPoint(pt.x, pt.y),
    onNativeWallPoint: (pt) => wallHitFromPoint(pt.x, pt.y),
    onExit: (res) => exits.push(res),
    scheduler: {
      requestFrame(fn) {
        const token = ++seq;
        callbacks.set(token, fn);
        return token;
      },
      cancelFrame(token) {
        callbacks.delete(token);
      },
    },
  });
  return {
    session,
    controller,
    exits,
    frame(dt = 55) {
      time += dt;
      const due = [...callbacks.values()];
      callbacks.clear();
      for (const fn of due) fn(time);
      return session.snapshot();
    },
  };
}

const SHIFT_CHORDS = [
  {
    label: 'Shift+8 (* -> 8)',
    down: { key: '*', code: 'Digit8', shiftKey: true },
    up: { key: '8', code: 'Digit8', shiftKey: false },
  },
  {
    label: 'Shift+3 (# -> 3)',
    down: { key: '#', code: 'Digit3', shiftKey: true },
    up: { key: '3', code: 'Digit3', shiftKey: false },
  },
];

for (const id of [0, 1, 2, 3, 4, 5, 6]) {
  test(`S14-02: ID${id} popups 0/2/3 release ${SHIFT_CHORDS.map((c) => c.label).join(' and ')} when Shift goes up first`, () => {
    for (const popup of [0, 2, 3]) {
      for (const chord of SHIFT_CHORDS) {
        for (const renderWhileHeld of [true, false]) {
          const h = createHarness(id, { popup });
          try {
            assert.equal(h.controller.routeKeyEvent({ key: 'Shift', code: 'ShiftLeft', shiftKey: true }).handled, false);
            assert.equal(h.controller.routeKeyEvent(chord.down).handled, true);
            if (renderWhileHeld) {
              h.frame();
              assert.equal(h.session.snapshot().popup, popup, `ID${id} popup ${popup}: ${chord.label} does not acknowledge`);
            }
            assert.equal(h.controller.routeKeyUp({ key: 'Shift', code: 'ShiftLeft', shiftKey: false }), false);
            assert.equal(h.controller.routeKeyUp(chord.up), true,
              `ID${id} popup ${popup}: physical release ${chord.up.code} must match ${chord.label}`);
            if (renderWhileHeld) {
              assert.equal(h.controller._pendingNativeKey, null);
            } else {
              assert.equal(h.controller._pendingNativeKeyReleased, true);
            }

            // Subsequent Enter must take the latch and acknowledge the popup.
            h.controller.routeKeyEvent({ key: 'Enter', code: 'Enter' });
            h.frame();
            if (popup === 0) {
              assert.equal(h.session.snapshot().popup, -1,
                `ID${id} intro popup dismissed after ${chord.label} (renderWhileHeld=${renderWhileHeld})`);
            } else {
              assert.equal(h.controller.finished, true);
              assert.equal(h.exits.length, 1);
              assert.equal(h.exits[0].outcome, popup === 2 ? 'success' : 'failure');
            }
          } finally {
            h.controller.destroy();
          }
        }
      }
    }
  });
}

test('S14-02: ID3 active slate stops moving and accepts Escape when held Digit8 is released with Shift down', () => {
  const h = createHarness(3, { popup: -1 });
  try {
    const startY = h.session.snapshot().positions[0].y;
    assert.equal(startY, 122);

    // Hold '8' (up), move for two renders, then press Shift and release Digit8 (keyup key '*').
    h.controller.routeKeyEvent({ key: '8', code: 'Digit8', shiftKey: false });
    h.frame();
    h.frame();
    const afterTwoMovesY = h.session.snapshot().positions[0].y;
    assert.equal(afterTwoMovesY, 120);

    assert.equal(h.controller.routeKeyEvent({ key: 'Shift', code: 'ShiftLeft', shiftKey: true }).handled, false);
    assert.equal(h.controller.routeKeyUp({ key: '*', code: 'Digit8', shiftKey: true }), true);
    assert.equal(h.controller._nativeSlateKeyHeld, false);
    assert.equal(h.controller._pendingNativeKey, null);

    for (let i = 0; i < 15; i += 1) h.frame();
    assert.equal(h.session.snapshot().positions[0].y, afterTwoMovesY, 'slate layer stops immediately after Digit8 release');

    h.controller.routeKeyEvent({ key: 'Escape', code: 'Escape' });
    h.frame();
    assert.equal(h.controller.finished, true);
    assert.equal(h.exits.length, 1);
    assert.equal(h.exits[0].outcome, 'return');
  } finally {
    h.controller.destroy();
  }
});

test('S14-02: physical KeyboardEvent.code releases across layout/NumLock/IME .key changes while keeping B130 own-key semantics', () => {
  // Layout symbol key whose unshifted .key is unmapped (e.g. JIS Shift+Quote '*' -> ':').
  const popupH = createHarness(2, { popup: 0 });
  try {
    popupH.controller.routeKeyEvent({ key: '*', code: 'Quote', shiftKey: true });
    popupH.frame();
    assert.equal(popupH.controller._pendingNativeKey?.key, '*');
    // Unrelated unmapped UP returns false; unrelated mapped UP keeps latch under B130.
    assert.equal(popupH.controller.routeKeyUp({ key: ';', code: 'Semicolon' }), false);
    assert.equal(popupH.controller.routeKeyUp({ key: 'ArrowLeft', code: 'ArrowLeft' }), true);
    assert.equal(popupH.controller._pendingNativeKey?.key, '*');
    // Releasing physical Quote with unshifted ':' clears the latch.
    assert.equal(popupH.controller.routeKeyUp({ key: ':', code: 'Quote', shiftKey: false }), true);
    assert.equal(popupH.controller._pendingNativeKey, null);
    popupH.controller.routeKeyEvent({ key: 'Enter', code: 'Enter' });
    popupH.frame();
    assert.equal(popupH.session.snapshot().popup, -1);
  } finally {
    popupH.controller.destroy();
  }

  // NumLock toggled while Numpad8 is held in ID3 Slate ('8' -> 'ArrowUp' on same physical Numpad8).
  const slateH = createHarness(3, { popup: -1 });
  try {
    slateH.controller.routeKeyEvent({ key: '8', code: 'Numpad8' });
    slateH.frame();
    const movedY = slateH.session.snapshot().positions[0].y;
    assert.equal(movedY, 121);
    assert.equal(slateH.controller.routeKeyUp({ key: 'ArrowUp', code: 'Numpad8' }), true);
    assert.equal(slateH.controller._pendingNativeKey, null);
    slateH.frame();
    assert.equal(slateH.session.snapshot().positions[0].y, movedY);
  } finally {
    slateH.controller.destroy();
  }

  // IME .key change on Space key-up (' ' -> 'Process', code 'Space') during ID1 active dryer hold grants grace.
  const dryH = createHarness(1, { popup: -1 });
  try {
    dryH.controller.routeKeyEvent({ key: ' ', code: 'Space' });
    dryH.frame(1000);
    assert.equal(dryH.session.heat[0], 1000);
    assert.equal(dryH.controller.routeKeyUp({ key: 'Process', code: 'Space', isComposing: true }), true);
    assert.equal(dryH.controller._pendingNativeKey, null);
    assert.equal(dryH.session.holding, null);
    assert.equal(dryH.session.releasedAt[0], 1000);
    assert.equal(dryH.session.decayDelay[0], 3000);
  } finally {
    dryH.controller.destroy();
  }
});

test('S14-02 + S06-02: queued Shift+3 tap released after Shift lift composes in FIFO order', () => {
  const h = createHarness(3, { popup: 0 });
  try {
    const startLayer2X = h.session.snapshot().positions[2].x;
    // Tap intro OK, then tap Shift+3 ('#', layer 2) releasing Shift before Digit3, then hold ArrowLeft.
    h.controller.routeKeyEvent({ key: 'Enter', code: 'Enter' });
    assert.equal(h.controller.routeKeyUp({ key: 'Enter', code: 'Enter' }), true);
    h.controller.routeKeyEvent({ key: '#', code: 'Digit3', shiftKey: true });
    assert.equal(h.controller.routeKeyUp({ key: 'Shift', code: 'ShiftLeft', shiftKey: false }), false);
    assert.equal(h.controller.routeKeyUp({ key: '3', code: 'Digit3', shiftKey: false }), true);
    h.controller.routeKeyEvent({ key: 'ArrowLeft', code: 'ArrowLeft' });

    const r1 = h.frame();
    assert.equal(r1.popup, -1, 'Render 1 dismisses intro popup');
    assert.equal(r1.selectedLayer, 0);

    const r2 = h.frame();
    assert.equal(r2.selectedLayer, 2, 'Render 2 applies queued Shift+3 layer selection');
    assert.equal(r2.positions[2].x, startLayer2X);

    const r3 = h.frame();
    assert.equal(r3.positions[2].x, startLayer2X - 1, 'Render 3 moves layer 2 via held ArrowLeft');
  } finally {
    h.controller.destroy();
  }
});

test('S14-02: mounted view DOM capture releases Shift+8 popup latch and Shift-modified Digit8 slate hold before cancel-zone touch', () => {
  class DomEl {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.nodeType = 1;
      this.className = '';
      this.textContent = '';
      this.style = {};
      this.children = [];
      this._parent = null;
      this._listeners = [];
      this._attrs = new Map();
      this.disabled = false;
      this.width = 240;
      this.height = 400;
    }

    get parentNode() { return this._parent; }
    set innerHTML(v) {
      this._html = String(v);
      for (const c of this.children) c._parent = null;
      this.children = [];
    }

    get innerHTML() { return this._html ?? ''; }
    append(...nodes) {
      for (const n of nodes) {
        n._parent = this;
        this.children.push(n);
      }
    }

    setAttribute(k, v) { this._attrs.set(k, String(v)); }
    getAttribute(k) { return this._attrs.get(k) ?? null; }
    getBoundingClientRect() { return { left: 0, top: 0, width: this.width, height: this.height }; }
    getContext(kind) {
      if (kind !== '2d') return null;
      return {
        drawImage() {},
        clearRect() {},
        fillRect() {},
        getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        putImageData() {},
      };
    }

    addEventListener(type, fn, opts = {}) {
      const rec = { type, fn };
      this._listeners.push(rec);
      const sig = opts?.signal;
      if (sig) {
        if (sig.aborted) this._listeners.splice(this._listeners.indexOf(rec), 1);
        else {
          sig.addEventListener('abort', () => {
            const idx = this._listeners.indexOf(rec);
            if (idx >= 0) this._listeners.splice(idx, 1);
          }, { once: true });
        }
      }
    }

    removeEventListener(type, fn) {
      this._listeners = this._listeners.filter((l) => !(l.type === type && l.fn === fn));
    }

    dispatchEvent(ev) {
      ev.target ??= this;
      ev.preventDefault ??= () => { ev.defaultPrevented = true; };
      ev.stopPropagation ??= () => { ev.stopped = true; };
      let cur = this;
      while (cur) {
        for (const l of [...cur._listeners]) {
          if (l.type === ev.type) l.fn.call(cur, ev);
        }
        if (!ev.bubbles || ev.stopped) break;
        cur = cur._parent;
      }
      return !ev.defaultPrevented;
    }
  }

  const findDescendant = (node, pred) => {
    if (pred(node)) return node;
    for (const child of node.children) {
      const hit = findDescendant(child, pred);
      if (hit) return hit;
    }
    return null;
  };

  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevImg = globalThis.Image;
  const doc = new DomEl('document');
  doc.hidden = false;
  doc.createElement = (tag) => new DomEl(tag);
  const win = new DomEl('window');
  class StubImage {
    set src(v) { this._src = v; }
    get src() { return this._src; }
  }
  globalThis.document = doc;
  globalThis.window = win;
  globalThis.Image = StubImage;

  try {
    for (const id of [2, 3, 4]) {
      let now = 100000;
      let seq = 0;
      const frames = new Map();
      const exits = [];
      const session = new MiniGameSession({ id });
      const parent = doc.createElement('div');
      const handle = mountMiniGame(parent, {
        session,
        nativeKeyRender: true,
        now: () => now,
        scheduler: {
          requestFrame(fn) {
            const token = ++seq;
            frames.set(token, fn);
            return token;
          },
          cancelFrame(token) {
            frames.delete(token);
          },
        },
        onExit(result) {
          exits.push(result);
        },
      });
      const stepFrame = (dt = 55) => {
        now += dt;
        const due = [...frames.values()];
        frames.clear();
        for (const fn of due) fn(now);
      };
      try {
        stepFrame(0);
        assert.equal(session.snapshot().popup, 0);

        // Physical Shift+8 down -> Render -> Shift up -> 8 up -> Enter down -> Render
        doc.dispatchEvent({ type: 'keydown', key: 'Shift', code: 'ShiftLeft', shiftKey: true, repeat: false });
        doc.dispatchEvent({ type: 'keydown', key: '*', code: 'Digit8', shiftKey: true, repeat: false });
        stepFrame();
        assert.equal(session.snapshot().popup, 0);
        doc.dispatchEvent({ type: 'keyup', key: 'Shift', code: 'ShiftLeft', shiftKey: false });
        doc.dispatchEvent({ type: 'keyup', key: '8', code: 'Digit8', shiftKey: false });
        doc.dispatchEvent({ type: 'keydown', key: 'Enter', code: 'Enter', repeat: false });
        stepFrame();
        doc.dispatchEvent({ type: 'keyup', key: 'Enter', code: 'Enter' });
        assert.equal(session.snapshot().popup, -1, `mounted ID${id}: Enter dismisses intro after Shift+8 release`);

        if (id === 3) {
          const slateCanvas = findDescendant(
            parent,
            (e) => e.tagName === 'CANVAS' && e.className.split(' ').includes('mg-slate'),
          );
          assert.ok(slateCanvas, 'expected mounted ID3 slate canvas');

          // Hold '8' (up), step one frame, press Shift, release Digit8 ('*'), verify 15 frames stay still, then tap cancel zone.
          doc.dispatchEvent({ type: 'keydown', key: '8', code: 'Digit8', shiftKey: false, repeat: false });
          stepFrame();
          const movedY = session.snapshot().positions[0].y;
          assert.equal(movedY, 121);
          doc.dispatchEvent({ type: 'keydown', key: 'Shift', code: 'ShiftLeft', shiftKey: true, repeat: false });
          doc.dispatchEvent({ type: 'keyup', key: '*', code: 'Digit8', shiftKey: true });
          for (let i = 0; i < 15; i += 1) stepFrame();
          assert.equal(session.snapshot().positions[0].y, movedY, 'mounted ID3 layer stops moving after Digit8 release');

          slateCanvas.dispatchEvent({
            type: 'pointerdown',
            pointerId: 7,
            isPrimary: true,
            bubbles: true,
            clientX: 200,
            clientY: 380,
          });
          slateCanvas.dispatchEvent({
            type: 'pointerup',
            pointerId: 7,
            isPrimary: true,
            bubbles: true,
            clientX: 200,
            clientY: 380,
          });
          stepFrame();
          assert.equal(handle.controller.finished, true, 'mounted ID3 cancel-zone touch exits after Shift-modified release');
          assert.equal(exits.length, 1);
          assert.equal(exits[0].outcome, 'return');
        }
      } finally {
        handle.destroy();
      }
    }
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.Image = prevImg;
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s14-r18-b158-lock-hold-wheel.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s14-r18-b158-lock-hold-wheel", async () => {
/**
 * Approved ROP1-B158 (S14-01): the APK hold repeat steps the wheel that is
 * selected at repeat time, not the wheel whose arrow is held, after a
 * keyboard LEFT/RIGHT selection change.
 *
 * MiniGame_Lock_ReleaseTouch 0x52b38 reads lock[6] (direction, 0x52b4c) and
 * writes the digit byte at lock[lock[0]+1]: up path 0x52bb0..0x52be4 does
 * (+1)%10, down path 0x52b70..0x52ba8 does (+9)%10; it never writes lock[0].
 * MiniGame_Render 0x54f74..0x54ffc calls it every 4th frame while the touch
 * is held >1000 ms (0x557f4 cmp #0x3e8). MiniGame_KeyProc 0x54b2c ('4'/LEFT)
 * and 0x54b50 ('6'/RIGHT) change only lock[0].
 *
 * The improvement keeps the wheel whose arrow started the hold, so the
 * repeat keeps stepping it while the keyboard moves the selection.
 */

const key = value => ({ key: value, code: value });

function harness(id) {
  let time = 2000, next = 0;
  const frames = new Map();
  const session = new MiniGameSession({ id });
  let controller;
  controller = createMiniGameController(session, {
    nativeKeyRender: true,
    now: () => time,
    scheduler: {
      requestFrame(fn) { frames.set(++next, fn); return next; },
      cancelFrame(n) { frames.delete(n); },
    },
    onNativeLockPoint: point => lockHitFromPoint(
      point.x, point.y, session.snapshot().selectedDigit,
    ),
    onPaint: (_snap, { advance }) => { if (advance) controller.repeatNativeLockAfterPaint(); },
  });
  return {
    session, controller,
    frame(at) { time = at; const due = [...frames.values()]; frames.clear(); for (const fn of due) fn(); },
  };
}

function startHold(h) {
  h.controller.routeKeyEvent(key('Enter'));
  h.frame(2000);
  h.controller.routeKeyUp(key('Enter'));
  h.frame(2010);
  assert.equal(h.session.snapshot().popup, -1, 'intro dismissed');
  h.controller.queueNativeLockPoint({ x: 107, y: 171 }); // UP arrow of wheel 0
  h.frame(2050);
  assert.deepEqual(h.session.snapshot().digits, [1, 0, 0]);
  assert.equal(h.session.snapshot().selectedDigit, 0);
}

for (const id of [4, 5, 6]) {
  for (const selector of [key('ArrowRight'), key('6')]) {
    test(`Approved ROP1-B158 (S14-01): ID${id} ${selector.key} keeps the held wheel repeating`, () => {
      const h = harness(id);
      try {
        startHold(h);
        // Keyboard selection change while the UP arrow is still held. The
        // caret moves to wheel 1; wheel 1 itself must not step.
        h.controller.routeKeyEvent(selector);
        h.frame(2100);
        h.controller.routeKeyUp(selector);
        assert.equal(h.session.snapshot().selectedDigit, 1);
        assert.deepEqual(h.session.snapshot().digits, [1, 0, 0]);

        // >1000 ms since the touch: repeats on the 2nd, 6th and 10th rendered
        // frame, still on wheel 0, with the selection left on wheel 1.
        const seen = [];
        for (let i = 1; i <= 12; i += 1) {
          h.frame(3000 + i * 10);
          seen.push([...h.session.snapshot().digits]);
        }
        assert.deepEqual(seen[1], [2, 0, 0], 'first repeat steps the held wheel');
        assert.deepEqual(seen[5], [3, 0, 0], 'every 4th frame keeps stepping the held wheel');
        assert.deepEqual(seen[9], [4, 0, 0], 'repeat does not move to the selected wheel');
        for (const digits of seen) assert.equal(digits[1], 0, 'wheel 1 never steps');
        assert.equal(h.session.snapshot().selectedDigit, 1, 'repeat does not re-select the held wheel');

        // Touch release closes the repeat gate.
        h.controller.releaseNativeLockPoint();
        const held = [...h.session.snapshot().digits];
        for (let i = 0; i < 8; i += 1) h.frame(4000 + i * 10);
        assert.deepEqual(h.session.snapshot().digits, held, 'release stops the repeat');
      } finally {
        h.controller.destroy();
      }
    });
  }
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s14-r21-b179-puzzle-art-zones.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s14-r21-b179-puzzle-art-zones", async () => {
/**
 * Approved ROP1-B179 (S14-F01, round 21) - Puzzle (ID2, map 20) on-picture OK
 * and cell zones follow the drawn art.
 *
 * Native:
 * - MiniGame_Initialize 0x55984 centers the 120x146 i/_IMG_M_2 picture:
 *   base = ((240-120)/2, (400-146)/2) = (60,127) (info+0/+2).
 * - MiniGame_checkTouchPoint ID2 branch 0x5326c..0x532a0 tests the OK zone
 *   (baseX+45, baseY+113, 33, 14) = (105,240,33,14) with
 *   MainFrame_isPointInZone 0x4db3c, whose compares are inclusive
 *   (x <= zx+w, y <= zy+h): the APK accepts x 105..138, y 240..254.
 * - The drawn OK button is the 1px RGB(138,138,138) frame of i/_IMG_M_2
 *   child 0 (VFS record 26, 120x146 PNG, local x 44..76, y 112..125), i.e.
 *   screen x 104..136, y 239..252. The APK zone is shifted one pixel right
 *   and down, so the button's left column and top row are dead and pixels
 *   outside its right/bottom edges confirm.
 * - MiniGame_Render 0x5529c draws the base at (baseX, baseY) and
 *   0x5532c..0x55344 draws 26x26 tiles at (baseX+PUZ_X[col],
 *   baseY-1+PUZ_X[row]) with PUZ_X at 0x6e660 = [21,47,73]; the drawn grid
 *   therefore spans x 81..158, y 147..224, while the APK cell gate
 *   0x53220..0x53268 reaches baseX+100 (x 159..160, the 2px band right of the
 *   drawn tiles).
 *
 * Port (this test): the OK zone is the drawn button rectangle (104,239,33,14)
 * with strict upper bounds (x 104..136, y 239..252), and the cell zone ends at
 * the drawn right edge x=158. Every assertion drives the production host path
 * (mountMiniGame + canvas pointerdown/pointerup through view.js and
 * controller.queueNativePuzzlePoint); taps outside the drawn button leave the
 * session in active play (popup -1) and an unsolved-board confirm opens popup 3.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8')));

function createClock() {
  let time = 100000;
  let next = 0;
  const pending = new Map();
  return {
    now: () => time,
    scheduler: {
      requestFrame(fn) {
        pending.set(++next, fn);
        return next;
      },
      cancelFrame(id) {
        pending.delete(id);
      },
    },
    frame(dt = 55) {
      time += dt;
      const due = [...pending.values()];
      pending.clear();
      for (const fn of due) fn(time);
    },
  };
}

async function mountNativeMini(id) {
  const env = createRasterMiniEnvironment(ROOT);
  const time = createClock();
  const session = new MiniGameSession({ id });
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, {
    session,
    nativeKeyRender: true,
    assets: {
      groupChildren(name) {
        return groupChildren(manifest, name).map(item => ({ url: item.src, format: item.format }));
      },
    },
    now: time.now,
    scheduler: time.scheduler,
    onExit() {},
  });
  const canvas = env.support.walk(parent, e => e.tagName === 'CANVAS')[0];
  assert.ok(canvas, 'expected mounted 240x400 minigame canvas');
  await env.raster.settle();
  time.frame(0);
  return {
    env,
    time,
    session,
    canvas,
    point(type, x, y) {
      canvas.dispatchEvent({
        type,
        pointerId: 1,
        bubbles: true,
        clientX: x,
        clientY: y,
        preventDefault() {},
        stopPropagation() {},
      });
    },
    tap(x, y) {
      this.point('pointerdown', x, y);
      this.point('pointerup', x, y);
    },
    keyDown(key, code = key) {
      canvas.dispatchEvent({
        type: 'keydown',
        bubbles: true,
        key,
        code,
        preventDefault() {},
        stopPropagation() {},
      });
    },
    close() {
      handle.destroy();
      env.restore();
    },
  };
}

/** Dismiss the instruction popup (popup 0) through a real popup touch. */
async function activePlay() {
  const h = await mountNativeMini(2);
  h.tap(120, 160);
  h.time.frame();
  assert.equal(h.session.snapshot().popup, -1, 'intro popup dismissed');
  return h;
}

test('Approved ROP1-B179 (S14-F01): the drawn OK button left column and top row confirm', async () => {
  for (const [x, y] of [[104, 245], [120, 239], [104, 239]]) {
    const h = await activePlay();
    try {
      h.tap(x, y);
      h.time.frame();
      assert.equal(h.session.snapshot().popup, 3,
        `(${x},${y}) is on the drawn button frame (104..136, 239..252) and must confirm`);
    } finally {
      h.close();
    }
  }
});

test('Approved ROP1-B179 (S14-F01): pixels right of and below the drawn button do not confirm', async () => {
  for (const [x, y] of [[137, 245], [120, 253], [137, 253], [103, 245], [120, 238]]) {
    const h = await activePlay();
    try {
      h.tap(x, y);
      h.time.frame();
      assert.equal(h.session.snapshot().popup, -1,
        `(${x},${y}) is outside the drawn button (104..136, 239..252) and must not confirm`);
    } finally {
      h.close();
    }
  }

  // Last drawn pixel (bottom-right of the frame) and the button interior.
  for (const [x, y] of [[136, 252], [120, 247]]) {
    const h = await activePlay();
    try {
      h.tap(x, y);
      h.time.frame();
      assert.equal(h.session.snapshot().popup, 3, `(${x},${y}) confirms`);
    } finally {
      h.close();
    }
  }
});

test('Approved ROP1-B179 (S14-F01): the cell grid ends at the drawn right edge x=158', async () => {
  const initial = [6, 0, 5, 1, 4, 2, 3, 7, 99];
  for (const x of [159, 160]) {
    const h = await activePlay();
    try {
      h.tap(x, 174); // row 1, right of the drawn tile grid
      h.time.frame();
      assert.deepEqual(h.session.snapshot().board, initial,
        `x=${x} is outside the drawn tile grid (ends at 158) and must not move a tile`);
    } finally {
      h.close();
    }
  }

  const h = await activePlay();
  try {
    h.tap(158, 174); // last drawn column, row 1 -> cell 5; tile 2 moves into blank cell 8
    h.time.frame();
    assert.deepEqual(h.session.snapshot().board, [6, 0, 5, 1, 4, 99, 3, 7, 2],
      'x=158 is the last drawn column (cell 5) and still moves tile 2');
  } finally {
    h.close();
  }
});

test('Approved ROP1-B179 (S14-F01): the keyboard confirm path is unchanged', async () => {
  const h = await mountNativeMini(2);
  try {
    h.keyDown('Enter', 'Enter');
    h.time.frame();
    assert.equal(h.session.snapshot().popup, -1, 'Enter dismisses the instruction popup');
    h.keyDown('Enter', 'Enter');
    h.time.frame();
    assert.equal(h.session.snapshot().popup, 3, 'Enter confirms the unsolved board');
  } finally {
    h.close();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s14-r21-v01-touch-held-queue.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s14-r21-v01-touch-held-queue", async () => {
/**
 * Round-21 S14-V01 (Pack 1): Puzzle, Slate and Lock touch buttons are
 * pointer-owned key presses, never fabricated held physical keys.
 *
 * Native reference (libroomofprey1.arm32):
 *   - MiniGame_Render 0x54d88 calls MainFrame_isTouchState (0x54d90) and, when
 *     a point exists, MiniGame_checkTouchPoint 0x53040 (0x5503c) BEFORE
 *     MiniGame_KeyProc 0x542ac (0x54dbc) in the same Render.
 *   - MiniGame_checkTouchPoint synthesizes nBASE_KeyPressed:
 *       active Puzzle confirm (x+0x2d,y+0x71,33x14)  -> -5  (0x5326c..0x532a0)
 *       active Slate cancel  (MainFrame_checkPointCancel) -> -16 (0x533f0..0x534f8)
 *       active Lock confirm  (x+0x2e,y+0x74,33x14)  -> -5  (0x537c4..0x53824)
 *   - MiniGame_KeyPressed 0x53ff0: 0x54010..0x54018 returns while _iKeyCode is
 *     occupied; 0x5402c otherwise latches the scalar for that Render. A touch
 *     press never creates a held physical-key queue entry.
 *
 * Port rule: route those three touch paths with the controller's pointer
 * marker. The touch then replaces a released latch (a key-up already freed
 * _iKeyCode) and is dropped while a genuinely held key owns the slot; it never
 * joins the B45/B130 keyboard queue and never leaves released:false behind.
 */

class DomEl {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.nodeType = 1;
    this.className = '';
    this.textContent = '';
    this.style = {};
    this.children = [];
    this._parent = null;
    this._listeners = [];
    this._attrs = new Map();
    this.disabled = false;
    this.width = 240;
    this.height = 400;
  }
  get parentNode() { return this._parent; }
  set innerHTML(v) {
    this._html = String(v);
    for (const child of this.children) child._parent = null;
    this.children = [];
  }
  get innerHTML() { return this._html ?? ''; }
  append(...nodes) {
    for (const node of nodes) {
      node._parent = this;
      this.children.push(node);
    }
  }
  setAttribute(k, v) { this._attrs.set(k, String(v)); }
  getAttribute(k) { return this._attrs.get(k) ?? null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
  getContext(kind) {
    if (kind !== '2d') return null;
    return {
      drawImage() {},
      clearRect() {},
      fillRect() {},
      getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData() {},
    };
  }
  addEventListener(type, fn, opts = {}) {
    const rec = { type, fn };
    this._listeners.push(rec);
    const sig = opts?.signal;
    if (sig) {
      if (sig.aborted) this._listeners.splice(this._listeners.indexOf(rec), 1);
      else {
        sig.addEventListener('abort', () => {
          const idx = this._listeners.indexOf(rec);
          if (idx >= 0) this._listeners.splice(idx, 1);
        }, { once: true });
      }
    }
  }
  removeEventListener(type, fn) {
    this._listeners = this._listeners.filter((l) => !(l.type === type && l.fn === fn));
  }
  dispatchEvent(ev) {
    ev.target ??= this;
    ev.preventDefault ??= () => { ev.defaultPrevented = true; };
    ev.stopPropagation ??= () => { ev.stopped = true; };
    for (const listener of [...this._listeners]) {
      if (listener.type === ev.type) listener.fn.call(this, ev);
    }
    return !ev.defaultPrevented;
  }
}

// Native button rects on the 240x400 minigame frame:
// Puzzle confirm (104,239,33,14) -> point (120,247);
// Slate cancel (188,368,50,30) -> point (213,383);
// Lock confirm (106,243,33,14) -> point (122,250).
const FAMILIES = [
  { id: 2, tap: { key: '8', code: 'Digit8' }, held: { key: '6', code: 'Digit6' }, later: { key: '6', code: 'Digit6' }, button: { x: 120, y: 247 } },
  { id: 3, tap: { key: '#', code: 'NumpadSubtract' }, held: { key: 'ArrowLeft', code: 'ArrowLeft' }, later: null, button: { x: 213, y: 383 } },
  { id: 4, tap: { key: 'ArrowUp', code: 'ArrowUp' }, held: { key: 'ArrowRight', code: 'ArrowRight' }, later: { key: 'Escape', code: 'Escape' }, button: { x: 122, y: 250 } },
  { id: 5, tap: { key: 'ArrowUp', code: 'ArrowUp' }, held: { key: 'ArrowRight', code: 'ArrowRight' }, later: { key: 'Escape', code: 'Escape' }, button: { x: 122, y: 250 } },
  { id: 6, tap: { key: 'ArrowUp', code: 'ArrowUp' }, held: { key: 'ArrowRight', code: 'ArrowRight' }, later: { key: 'Escape', code: 'Escape' }, button: { x: 122, y: 250 } },
];

function withMountedMiniGame(id, fn) {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevImg = globalThis.Image;
  const doc = new DomEl('document');
  doc.hidden = false;
  doc.createElement = (tag) => new DomEl(tag);
  const win = new DomEl('window');
  class StubImage {
    set src(value) { this._src = value; }
    get src() { return this._src; }
  }
  globalThis.document = doc;
  globalThis.window = win;
  globalThis.Image = StubImage;

  let now = 2000;
  let seq = 0;
  const frames = new Map();
  const exits = [];
  const parent = doc.createElement('div');
  const session = new MiniGameSession({ id });
  session.dispatch({ type: 'confirm' }); // intro popup 0 -> active play (-1)
  const handle = mountMiniGame(parent, {
    session,
    nativeKeyRender: true,
    now: () => now,
    onExit: (result) => exits.push(result),
    scheduler: {
      requestFrame(cb) {
        const token = ++seq;
        frames.set(token, cb);
        return token;
      },
      cancelFrame(token) {
        frames.delete(token);
      },
    },
  });
  handle.controller.setReady(true);

  const stepFrame = (dt = 55) => {
    now += dt;
    const due = [...frames.values()];
    frames.clear();
    for (const cb of due) cb(now);
    return session.snapshot();
  };
  // Production touch entry points used by the view's pointer listeners
  // (view.js: queueNativePuzzlePoint / queueNativeSlatePoint /
  // queueNativeLockPoint); the lock tap releases the repeat gate like a real
  // pointerup through ctl.pointerUp -> releaseNativeLockPoint.
  const touchButton = (point) => {
    if (id === 2) handle.controller.queueNativePuzzlePoint(point);
    else if (id === 3) handle.controller.queueNativeSlatePoint(point);
    else {
      handle.controller.queueNativeLockPoint(point);
      handle.controller.releaseNativeLockPoint();
    }
  };

  try {
    return fn({ session, ctl: handle.controller, exits, stepFrame, touchButton });
  } finally {
    handle.destroy();
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.Image = prevImg;
  }
}

for (const family of FAMILIES) {
  const { id } = family;

  test(`S14-V01: ID${id} touch confirm/cancel replaces a released short tap and runs on Render 1`, () => {
    withMountedMiniGame(id, ({ session, ctl, exits, stepFrame, touchButton }) => {
      const snap = session.snapshot();
      assert.equal(snap.popup, -1, 'starts in active play');

      // Short keyboard tap (down+up) before the Render; B45/B130 retains it.
      ctl.routeKeyEvent(family.tap);
      ctl.routeKeyUp(family.tap);
      assert.equal(ctl._pendingNativeKeyReleased, true);

      // Touch the native confirm/cancel button before that Render.
      touchButton(family.button);

      // Native Render checks the touch first and KeyProc consumes it in the
      // same frame (0x5503c -> 0x54dbc).
      const render1 = stepFrame();
      assert.equal(ctl._queuedNativeKeys.length, 0, 'touch must not leave a queued key entry');
      assert.equal(ctl._pendingNativeKey, null, 'touch must not fabricate a held key');
      if (id === 3) {
        assert.equal(ctl.finished, true, 'Slate cancel exits on the Render that consumed the touch');
        assert.equal(exits.length, 1);
        assert.equal(exits[0].outcome, 'return');
      } else {
        assert.equal(render1.popup, 3, 'Puzzle/Lock confirm opens the failure popup on Render 1');
        assert.equal(ctl.finished, false);
        // The next real keydown is accepted (the native slot is free).
        ctl.routeKeyEvent(family.later);
        assert.equal(ctl._pendingNativeKey?.key, family.later.key,
          'a real keydown after the touch takes the free native slot');
      }
    });
  });

  test(`S14-V01: ID${id} touch button is dropped while a genuinely held key owns the slot`, () => {
    withMountedMiniGame(id, ({ session, ctl, stepFrame, touchButton }) => {
      assert.equal(session.snapshot().popup, -1);

      // Released short tap, then a still-held gameplay key before Render.
      ctl.routeKeyEvent(family.tap);
      ctl.routeKeyUp(family.tap);
      ctl.routeKeyEvent(family.held);
      assert.equal(ctl._queuedNativeKeys.length, 1);
      assert.equal(ctl._queuedNativeKeys[0].released, false);

      touchButton(family.button);
      const render1 = stepFrame();

      // KeyPressed 0x54010..0x54018 returns while the held key owns the
      // slot; the held key's own action runs on this Render.
      assert.equal(ctl._queuedNativeKeys.length, 0);
      if (id === 2) {
        assert.deepEqual(render1.board, [6, 0, 5, 1, 4, 99, 3, 7, 2],
          'held Digit6 moves the blank; the touch creates no second key');
        assert.equal(render1.popup, -1);
      } else if (id === 3) {
        assert.equal(render1.selectedLayer, 0, 'held ArrowLeft owns the slot; the dropped tap does not select layer 2');
        assert.equal(render1.positions[0].x, 76);
        assert.equal(ctl._nativeSlateKeyHeld, true, 'held slate direction keeps its native latch');
        assert.equal(ctl._pendingNativeKey?.key, 'ArrowLeft');
      } else {
        assert.equal(render1.selectedDigit, 1, 'held ArrowRight selects the second wheel');
        assert.deepEqual(render1.digits, [0, 0, 0]);
        assert.equal(render1.popup, -1);
      }
    });
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s14-r21-v02-hide-queued-hold.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s14-r21-v02-hide-queued-hold", async () => {
/**
 * Round-21 S14-V02 (Pack 1): a held key queued behind a retained short submit
 * tap must not survive an app Hide as a held key and block the result popup.
 *
 * Native reference (libroomofprey1.arm32):
 *   - MiniGame_Render 0x54d88 -> MiniGame_KeyProc 0x542ac. In active play the
 *     first resumed KeyProc clears the single _iKeyCode slot (0x54440).
 *   - MiniGame_KeyPressed 0x53ff0 / 0x54010..0x54018 has only one scalar slot;
 *     MiniGame_KeyReleased 0x53f20 clears it to -9999 (0x53f54..0x53f60).
 *   - MiniGame_HideNotify 0x53b50 resets only sound/lock direction. Android's
 *     v6 queueKey lambda (classes.dex code_item 0x3cea8) drops key events
 *     while the activity is paused, so a held key's hidden key-up is lost.
 *     Once the retained submit opens popup 2/3, the guest's active-play clear
 *     is what lets the popup accept its normal acknowledgement keys.
 *
 * Port rule: on the real appNotification Hide, retire the still-held entries
 * of the B45/B130 queue (their physical key-up can never arrive); released
 * one-shot taps keep their admitted action. The retained submit tap still
 * opens its popup, and the first Enter/Space/5/Escape press after Show
 * acknowledges it.
 */

class DomEl {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.nodeType = 1;
    this.className = '';
    this.textContent = '';
    this.style = {};
    this.children = [];
    this._parent = null;
    this._listeners = [];
    this._attrs = new Map();
    this.disabled = false;
    this.width = 240;
    this.height = 400;
  }
  get parentNode() { return this._parent; }
  set innerHTML(v) {
    this._html = String(v);
    for (const child of this.children) child._parent = null;
    this.children = [];
  }
  get innerHTML() { return this._html ?? ''; }
  append(...nodes) {
    for (const node of nodes) {
      node._parent = this;
      this.children.push(node);
    }
  }
  setAttribute(k, v) { this._attrs.set(k, String(v)); }
  getAttribute(k) { return this._attrs.get(k) ?? null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
  getContext(kind) {
    if (kind !== '2d') return null;
    return {
      drawImage() {},
      clearRect() {},
      fillRect() {},
      getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData() {},
    };
  }
  addEventListener(type, fn, opts = {}) {
    const rec = { type, fn };
    this._listeners.push(rec);
    const sig = opts?.signal;
    if (sig) {
      if (sig.aborted) this._listeners.splice(this._listeners.indexOf(rec), 1);
      else {
        sig.addEventListener('abort', () => {
          const idx = this._listeners.indexOf(rec);
          if (idx >= 0) this._listeners.splice(idx, 1);
        }, { once: true });
      }
    }
  }
  removeEventListener(type, fn) {
    this._listeners = this._listeners.filter((l) => !(l.type === type && l.fn === fn));
  }
  dispatchEvent(ev) {
    ev.target ??= this;
    ev.preventDefault ??= () => { ev.defaultPrevented = true; };
    ev.stopPropagation ??= () => { ev.stopped = true; };
    for (const listener of [...this._listeners]) {
      if (listener.type === ev.type) listener.fn.call(this, ev);
    }
    return !ev.defaultPrevented;
  }
}

const key = (value, code = /^\d$/.test(value) ? `Digit${value}` : value) => ({ key: value, code });

function createHarness(id) {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevImg = globalThis.Image;
  const doc = new DomEl('document');
  doc.hidden = false;
  doc.visibilityState = 'visible';
  doc.createElement = (tag) => new DomEl(tag);
  const win = new DomEl('window');
  class StubImage {
    set src(value) { this._src = value; }
    get src() { return this._src; }
  }
  globalThis.document = doc;
  globalThis.window = win;
  globalThis.Image = StubImage;

  let now = 5000;
  let seq = 0;
  const frames = new Map();
  const exits = [];
  const parent = doc.createElement('div');
  const session = new MiniGameSession({ id });
  const handle = mountMiniGame(parent, {
    session,
    nativeKeyRender: true,
    now: () => now,
    onExit: (result) => exits.push(result),
    scheduler: {
      requestFrame(cb) {
        const token = ++seq;
        frames.set(token, cb);
        return token;
      },
      cancelFrame(token) {
        frames.delete(token);
      },
    },
  });
  handle.controller.setReady(true);

  const harness = {
    doc,
    session,
    ctl: handle.controller,
    exits,
    stepFrame(dt = 55) {
      now += dt;
      const due = [...frames.values()];
      frames.clear();
      for (const cb of due) cb(now);
      return session.snapshot();
    },
    tap(keys) {
      harness.ctl.routeKeyEvent(keys);
      harness.stepFrame();
      harness.ctl.routeKeyUp(keys);
    },
    close() {
      handle.destroy();
      globalThis.document = prevDoc;
      globalThis.window = prevWin;
      globalThis.Image = prevImg;
    },
  };
  return harness;
}

// Walk the legal in-game moves that make popup 2 reachable (no state rewrite).
function solveResultState(h, id) {
  if (id === 2) {
    // S24-06: each cell is addressed by its PC-numpad-position digit.
    for (const cell of PUZ_SOLUTION_TRACE) {
      h.tap(key(String(((2 - Math.floor(cell / 3)) * 3 + (cell % 3)) + 1)));
    }
    return;
  }
  const answer = LOCK_ANSWERS[id];
  for (let col = 0; col < 3; col += 1) {
    if (col > 0) h.tap(key('ArrowRight'));
    for (let step = 0; step < answer[col]; step += 1) h.tap(key('ArrowUp'));
  }
}

// Active play -> short submit tap -> still-held gameplay key -> app Hide ->
// hidden key-up -> Show. The retained submit opens popup 2/3 and the queued
// hold is retired, so the first acknowledgement press works.
function runHiddenHoldScenario(id, resultPopup, ackKey) {
  const h = createHarness(id);
  try {
    h.tap(key('Enter')); // intro popup 0 -> active play
    assert.equal(h.session.snapshot().popup, -1, `ID${id}: active play`);

    if (resultPopup === 2) solveResultState(h, id);

    const held = id === 2 ? key('1') : key('ArrowUp');
    // Short submit tap: B45/B130 retains it for the first resumed Render.
    h.ctl.routeKeyEvent(key('Enter'));
    h.ctl.routeKeyUp(key('Enter'));
    // A gameplay key pressed before that Render waits behind the tap.
    h.ctl.routeKeyEvent(held);
    assert.equal(h.ctl._queuedNativeKeys.length, 1, `ID${id}: held key queued behind the tap`);
    assert.equal(h.ctl._queuedNativeKeys[0].released, false, `ID${id}: queued key is held`);

    // Real app Hide: visibilitychange/pagehide -> onAppHidden ->
    // setActive(false, { appNotification: true }).
    h.doc.hidden = true;
    h.doc.visibilityState = 'hidden';
    h.ctl.setActive(false, { appNotification: true });
    assert.equal(h.ctl.active, false, `ID${id}: controller hidden`);

    // Android drops the hidden key-up.
    assert.equal(h.ctl.routeKeyUp(held), false, `ID${id}: hidden key-up is dropped`);
    const queuedReleasedAfterHide = h.ctl._queuedNativeKeys[0].released;

    // Show + first resumed Render: the retained tap opens popup 2/3.
    h.doc.hidden = false;
    h.doc.visibilityState = 'visible';
    h.ctl.setActive(true, { appNotification: true });
    h.stepFrame();
    assert.equal(h.session.snapshot().popup, resultPopup,
      `ID${id}: retained submit opens popup ${resultPopup} after Show`);
    assert.equal(h.ctl._pendingNativeKey?.key, held.key, `ID${id}: the queued hold was promoted`);
    const promotedReleasedAfterRender1 = h.ctl._pendingNativeKeyReleased;

    // First acknowledgement press must be accepted.
    h.ctl.routeKeyEvent(ackKey);
    h.stepFrame();
    assert.equal(h.ctl.finished, true,
      `ID${id} popup${resultPopup}: ${ackKey.key} acknowledges on the first press after Show`);
    assert.equal(h.exits.length, 1);
    assert.equal(h.exits[0].outcome, resultPopup === 2 ? 'success' : 'failure');
    // The hidden physical hold was retired at Hide, so it cannot come back as
    // a held key after the retained submit opened its popup.
    assert.equal(queuedReleasedAfterHide, true,
      `ID${id}: the hidden hold is retired in the B45/B130 queue`);
    assert.equal(promotedReleasedAfterRender1, true,
      `ID${id}: the promoted hold is already released`);
  } finally {
    h.close();
  }
}

for (const id of [2, 4, 5, 6]) {
  for (const resultPopup of [2, 3]) {
    test(`S14-V02: ID${id} popup${resultPopup} Enter acknowledges after Hide retires the queued hold`, () => {
      runHiddenHoldScenario(id, resultPopup, key('Enter'));
    });
  }
}

for (const id of [2, 4, 5, 6]) {
  for (const ackKey of [key(' ', 'Space'), key('5'), key('Escape')]) {
    test(`S14-V02: ID${id} popup3 ${JSON.stringify(ackKey.key)} acknowledges after Hide retires the queued hold`, () => {
      runHiddenHoldScenario(id, 3, ackKey);
    });
  }
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s14-r9-approved.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s14-r9-approved", async () => {
/**
 * Round-9 Surface S14 approved original-bug improvements (Pack 1).
 *
 * - ROP1-B101 (S14-01): MiniGame_Render 0x54f10..0x54f70 paints Lock up/down
 *   arrows (i/_IMG_M_4 children 1/2, 11x8) at (baseX + LOCK_X[sel], baseY + 40)
 *   and (baseX + LOCK_X[sel], baseY + 76) with LOCK_X at 0x6e67c = [40, 56, 72],
 *   whereas MiniGame_checkTouchPoint 0x535d4..0x53610 and 0x5375c..0x5378c
 *   checks baseX + 41 + 15*sel and down y = baseY + 77. The port aligns arrow
 *   touch rects with LOCK_X and painted down y = baseY + 76 while retaining
 *   inclusive 12x15 padding and digit-before-arrow priority (0x53150/0x53470/0x53520).
 * - ROP1-B102 (S14-02): MiniGame_Render 0x55284..0x55358 draws 26x26 puzzle tiles
 *   at (60 + PUZ_X[col], 126 + PUZ_X[row]) with PUZ_X at 0x6e660 = [21, 47, 73]
 *   (grid origin (81, 147)), whereas MiniGame_checkTouchPoint 0x53220..0x53268
 *   and 0x53598..0x535cc divides offsets from (82, 148). The port aligns the
 *   touch grid origin to (81, 147). Approved ROP1-B179 later ends the cell zone
 *   at the drawn right edge x=158 (the APK's x=159..160 is its shadow band).
 * - ROP1-B103 (S14-03): MiniGame_HideNotify 0x53b50..0x53b8c clears only Lock
 *   direction +6 while DEX GameSurface.lambda$queueKey$2 0x3ceb8..0x3ceea drops
 *   hidden key-up, leaving a held ID3 Slate direction moving via Sla_Move 0x52e40
 *   and leaving ignored S14 popup keys in _iKeyCode blocking touch/OK confirmation
 *   (MiniGame_KeyProc 0x542f0..0x5438c, KeyPressed 0x54010..0x54020). The port
 *   clears a held ID3 Slate direction and ignored S14 popup keys on Hide while
 *   retaining admitted selector/CLR/ACK inputs, B45 short-press taps, and pending touches.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8')));

function createClock() {
  let time = 100000;
  let next = 0;
  const pending = new Map();
  return {
    now: () => time,
    advance(ms) {
      time += ms;
    },
    scheduler: {
      requestFrame(fn) {
        pending.set(++next, fn);
        return next;
      },
      cancelFrame(id) {
        pending.delete(id);
      },
    },
    frame(dt = 55) {
      time += dt;
      const due = [...pending.values()];
      pending.clear();
      for (const fn of due) fn(time);
    },
  };
}

async function mountNativeMini(id) {
  const env = createRasterMiniEnvironment(ROOT);
  const time = createClock();
  const session = new MiniGameSession({ id });
  const parent = env.dom.document.createElement('div');
  const exits = [];
  const handle = mountMiniGame(parent, {
    session,
    nativeKeyRender: true,
    assets: {
      groupChildren(name) {
        return groupChildren(manifest, name).map(item => ({ url: item.src, format: item.format }));
      },
    },
    now: time.now,
    scheduler: time.scheduler,
    onExit(result, receipt) {
      exits.push({ result, receipt });
    },
  });
  const canvas = env.support.walk(parent, e => e.tagName === 'CANVAS')[0];
  assert.ok(canvas, 'expected mounted 240x400 minigame canvas');
  await env.raster.settle();
  time.frame(0);
  return {
    env,
    parent,
    time,
    session,
    controller: handle.controller,
    canvas,
    exits,
    point(type, x, y) {
      canvas.dispatchEvent({
        type,
        pointerId: 1,
        bubbles: true,
        clientX: x,
        clientY: y,
        preventDefault() {},
        stopPropagation() {},
      });
    },
    tap(x, y) {
      this.point('pointerdown', x, y);
      this.point('pointerup', x, y);
    },
    keyDown(key, code = /^\d$/.test(key) ? `Digit${key}` : key) {
      canvas.dispatchEvent({
        type: 'keydown',
        bubbles: true,
        key,
        code,
        preventDefault() {},
        stopPropagation() {},
      });
    },
    keyUp(key, code = /^\d$/.test(key) ? `Digit${key}` : key) {
      canvas.dispatchEvent({
        type: 'keyup',
        bubbles: true,
        key,
        code,
        preventDefault() {},
        stopPropagation() {},
      });
    },
    hideApp() {
      env.dom.document.hidden = true;
      handle.controller.setActive(false, { appNotification: true });
    },
    showApp() {
      env.dom.document.hidden = false;
      handle.controller.setActive(true, { appNotification: true });
    },
    close() {
      handle.destroy();
      env.restore();
    },
  };
}

for (const id of [4, 5, 6]) {
  test(`Approved ROP1-B101 (S14-01): ID${id} Lock painted arrow edge pixels accept touch while retaining digit priority`, async () => {
    const h = await mountNativeMini(id);
    try {
      // Dismiss intro popup via real canvas tap + Render.
      h.tap(120, 200);
      h.time.frame();
      assert.equal(h.session.snapshot().popup, -1);
      assert.deepEqual(h.session.snapshot().digits, [0, 0, 0]);

      // Selection 0: painted down top row y=203 (x=105 and leftmost x=100) and leftmost up x=100 accept input.
      h.tap(105, 203);
      h.time.frame();
      assert.deepEqual(h.session.snapshot().digits, [9, 0, 0], 'painted down row y=203 decrements selection 0');

      h.tap(100, 170);
      h.time.frame();
      assert.deepEqual(h.session.snapshot().digits, [0, 0, 0], 'leftmost painted up pixel x=100 increments selection 0');

      h.tap(100, 203);
      h.time.frame();
      assert.deepEqual(h.session.snapshot().digits, [9, 0, 0], 'leftmost painted down corner (100,203) decrements selection 0');

      // Inclusive overlap y=178..182 still prioritizes digit selection over up arrow.
      assert.deepEqual(lockHitFromPoint(100, 178, 0), { kind: 'digit', index: 0 });
      h.tap(100, 178);
      h.time.frame();
      assert.deepEqual(h.session.snapshot().digits, [9, 0, 0], 'digit overlap at y=178 selects digit 0 without stepping');

      // Selection 1: painted down row y=203 at x=121 accepts input.
      h.tap(116, 185);
      h.time.frame();
      assert.equal(h.session.snapshot().selectedDigit, 1);
      h.tap(121, 203);
      h.time.frame();
      assert.deepEqual(h.session.snapshot().digits, [9, 9, 0], 'painted down row y=203 decrements selection 1');

      // Selection 2: unpainted x=131 misses, while painted x=132 accepts up/down input.
      h.tap(132, 185);
      h.time.frame();
      assert.equal(h.session.snapshot().selectedDigit, 2);
      h.tap(131, 170);
      h.time.frame();
      assert.deepEqual(h.session.snapshot().digits, [9, 9, 0], 'unpainted x=131 outside LOCK_X[2]=132 misses');
      h.tap(132, 170);
      h.time.frame();
      assert.deepEqual(h.session.snapshot().digits, [9, 9, 1], 'painted x=132 increments selection 2');
      h.tap(132, 203);
      h.time.frame();
      assert.deepEqual(h.session.snapshot().digits, [9, 9, 0], 'painted (132,203) decrements selection 2');
    } finally {
      h.close();
    }
  });
}

test('Approved ROP1-B102 (S14-02): ID2 Puzzle painted tile edges select their drawn cells while keeping ROP1-B02 and ROP1-B05', async () => {
  const h = await mountNativeMini(2);
  try {
    // Dismiss intro popup via real canvas tap + Render.
    h.tap(120, 160);
    h.time.frame();
    assert.equal(h.session.snapshot().popup, -1);
    assert.deepEqual(h.session.snapshot().board, [6, 0, 5, 1, 4, 2, 3, 7, 99]);

    // Drawn cell 7 starts at (107, 199): tapping painted left edge (107, 210) selects cell 7 (not cell 6) and moves tile 7 into cell 8.
    h.tap(107, 210);
    h.time.frame();
    assert.deepEqual(h.session.snapshot().board, [6, 0, 5, 1, 4, 2, 3, 99, 7], 'painted cell 7 left edge (107,210) moves tile 7 into cell 8');

    // Drawn cell 4 starts at (107, 173): tapping painted top-left corner (107, 173) moves tile 4 down into cell 7.
    h.tap(107, 173);
    h.time.frame();
    assert.deepEqual(h.session.snapshot().board, [6, 0, 5, 1, 99, 2, 3, 4, 7], 'painted cell 4 corner (107,173) moves tile 4 into cell 7');

    // Drawn cell 1 starts at (107, 147): tapping painted top edge (107, 147) moves tile 0 down into cell 4.
    h.tap(107, 147);
    h.time.frame();
    assert.deepEqual(h.session.snapshot().board, [6, 99, 5, 1, 0, 2, 3, 4, 7], 'painted cell 1 top edge (107,147) moves tile 0 into cell 4');

    // Drawn cell 0 starts at (81, 147): tapping painted top-left board corner (81, 147) moves tile 6 right into cell 1.
    h.tap(81, 147);
    h.time.frame();
    assert.deepEqual(h.session.snapshot().board, [99, 6, 5, 1, 0, 2, 3, 4, 7], 'painted top-left board corner (81,147) moves tile 6 into cell 1');

    // Unpainted (80, 147) and (81, 146) remain outside the grid.
    assert.equal(puzzleHitFromPoint(80, 147), null);
    assert.equal(puzzleHitFromPoint(81, 146), null);

    // Approved ROP1-B179 (S14-F01): the drawn grid ends at x=158; x=159..160
    // (the APK's shadow band) are outside the cell zone. ROP1-B05 (y=226
    // out-of-board row ignored) remains intact:
    // Move blank to cell 2 so we can test the right edge on row 1 (cell 5).
    h.tap(107, 147);
    h.time.frame();
    h.tap(133, 147);
    h.time.frame();
    assert.deepEqual(h.session.snapshot().board, [6, 5, 99, 1, 0, 2, 3, 4, 7]);
    // Tap y=226 out-of-board -> ignored per ROP1-B05.
    h.tap(158, 226);
    h.time.frame();
    assert.deepEqual(h.session.snapshot().board, [6, 5, 99, 1, 0, 2, 3, 4, 7], 'y=226 remains ignored per ROP1-B05');
    // Tap x=159 and x=160 on row 1 (y=174) -> outside the drawn grid (ROP1-B179).
    h.tap(159, 174);
    h.time.frame();
    h.tap(160, 174);
    h.time.frame();
    assert.deepEqual(h.session.snapshot().board, [6, 5, 99, 1, 0, 2, 3, 4, 7], 'x=159..160 are outside the drawn grid per ROP1-B179');
    // Tap the last drawn column x=158 on row 1 (y=174) -> cell 5 moves tile 2 up into cell 2.
    h.tap(158, 174);
    h.time.frame();
    assert.deepEqual(h.session.snapshot().board, [6, 5, 2, 1, 0, 99, 3, 4, 7], 'x=158 selects cell 5 (last drawn column)');
  } finally {
    h.close();
  }
});

test('Approved ROP1-B103 (S14-03): ID3 Slate clears a held direction on Hide while preserving B45 short-press taps and selector/CLR keys', async () => {
  const h = await mountNativeMini(3);
  try {
    h.tap(120, 200);
    h.time.frame();
    assert.equal(h.session.snapshot().popup, -1);
    assert.equal(h.session.snapshot().positions[0].x, 77);

    // Hold Left, render once (x=76), hide, release Left while hidden, return after >2s: must stay at x=76 (not 73, 70).
    h.keyDown('ArrowLeft');
    h.time.frame();
    assert.equal(h.session.snapshot().positions[0].x, 76);
    h.hideApp();
    h.keyUp('ArrowLeft');
    h.time.advance(2500);
    h.showApp();
    h.time.frame();
    h.time.frame();
    assert.equal(h.session.snapshot().positions[0].x, 76, 'held direction released on Hide does not keep moving after Show');

    // ROP1-B45 short-press latch: tap+release Left BEFORE Hide moves 1px once on resumed Render even after >2s hidden.
    h.keyDown('ArrowLeft');
    h.keyUp('ArrowLeft');
    h.hideApp();
    h.time.advance(2500);
    h.showApp();
    h.time.frame();
    assert.equal(h.session.snapshot().positions[0].x, 75, 'B45 short-press direction tap moves 1px once on resume');
    h.time.frame();
    assert.equal(h.session.snapshot().positions[0].x, 75, 'B45 short-press tap does not repeat');

    // Selector ('0' -> layer 1) and CLR ('Escape' -> return) remain preserved across Hide.
    h.keyDown('0');
    h.hideApp();
    h.time.advance(1000);
    h.showApp();
    h.time.frame();
    assert.equal(h.session.snapshot().selectedLayer, 1);

    h.keyDown('Escape');
    h.hideApp();
    h.time.advance(1000);
    h.showApp();
    h.time.frame();
    assert.equal(h.exits.length, 1);
    assert.equal(h.exits[0].result.outcome, 'return');
  } finally {
    h.close();
  }
});

async function reachS14Popup(id, popup) {
  const h = await mountNativeMini(id);
  if (popup === 0) return h;
  h.tap(120, 200);
  h.time.frame();
  assert.equal(h.session.snapshot().popup, -1);
  if (id === 2 && popup === 2) {
    // S24-06: each cell is addressed by its PC-numpad-position digit.
    for (const cell of PUZ_SOLUTION_TRACE) {
      const digit = String(((2 - Math.floor(cell / 3)) * 3 + (cell % 3)) + 1);
      h.keyDown(digit);
      h.time.frame();
      h.keyUp(digit);
    }
  } else if (id >= 4 && popup === 2) {
    const answer = LOCK_ANSWERS[id];
    for (let col = 0; col < 3; col += 1) {
      if (col > 0) {
        h.keyDown('ArrowRight');
        h.time.frame();
        h.keyUp('ArrowRight');
      }
      for (let step = 0; step < answer[col]; step += 1) {
        h.keyDown('ArrowUp');
        h.time.frame();
        h.keyUp('ArrowUp');
      }
    }
  }
  h.keyDown('Enter');
  h.time.frame();
  h.keyUp('Enter');
  assert.equal(h.session.snapshot().popup, popup);
  return h;
}

test('Approved ROP1-B103 (S14-03): all 13 reachable S14 popup states clear ignored held keys on Hide so post-Show touch and OK confirm immediately', async () => {
  const states = [
    [2, 0], [3, 0], [4, 0], [5, 0], [6, 0],
    [2, 2], [4, 2], [5, 2], [6, 2],
    [2, 3], [4, 3], [5, 3], [6, 3],
  ];
  assert.equal(states.length, 13);

  for (const [id, popup] of states) {
    // 1) Touch confirmation after Hide + hidden key release.
    const hTouch = await reachS14Popup(id, popup);
    try {
      hTouch.keyDown('ArrowLeft');
      hTouch.time.frame();
      assert.equal(hTouch.session.snapshot().popup, popup);
      hTouch.hideApp();
      hTouch.keyUp('ArrowLeft');
      hTouch.time.advance(1500);
      hTouch.showApp();
      hTouch.tap(120, 200);
      hTouch.time.frame();
      if (popup === 0) {
        assert.equal(hTouch.session.snapshot().popup, -1, `ID${id} popup0 touch confirms after Hide`);
      } else {
        assert.equal(hTouch.exits.length, 1, `ID${id} popup${popup} touch exits after Hide`);
        assert.equal(hTouch.exits[0].result.outcome, popup === 2 ? 'success' : 'failure');
      }
    } finally {
      hTouch.close();
    }

    // 2) OK keydown confirmation after Hide + hidden key release.
    const hKey = await reachS14Popup(id, popup);
    try {
      hKey.keyDown('ArrowLeft');
      hKey.time.frame();
      assert.equal(hKey.session.snapshot().popup, popup);
      hKey.hideApp();
      hKey.keyUp('ArrowLeft');
      hKey.time.advance(1500);
      hKey.showApp();
      hKey.keyDown('Enter');
      hKey.time.frame();
      if (popup === 0) {
        assert.equal(hKey.session.snapshot().popup, -1, `ID${id} popup0 Enter confirms after Hide`);
      } else {
        assert.equal(hKey.exits.length, 1, `ID${id} popup${popup} Enter exits after Hide`);
        assert.equal(hKey.exits[0].result.outcome, popup === 2 ? 'success' : 'failure');
      }
    } finally {
      hKey.close();
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s14-show-bgm-hold.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s14-show-bgm-hold", async () => {
// S14-V01: Show is one synchronous guest callback. MainFrame_ShowNotify
// 0x4e25c..0x4e260 invokes the installed frame's ShowNotify and only after it
// returns runs MyTimer_setTimer 0x4e264 (MC_knlSetTimer 0x62104 -> now + 30,
// period 50) and ResumeSound 0x4e280. While a minigame is mounted,
// MiniGame_ShowNotify 0x53b08 (0x53b1c..0x53b44) selects IDs 1/3/4/5/6, sets
// r0=1 at 0x53b40 and tail-calls SM_PlayBg 0x5c76c -> PlayBgmSound 0x5c6c4
// (0x5c714 -> MC_mdaPlay 0x62b5c, music branch 0x62b9c -> clipPlayMusic
// 0x65ef4) -> AudioBridge.playMusic (classes.dex 0x3bbd4). Because Hide ran
// AudioBridge.stopMusic (classes.dex 0x3bf1c -> releaseMusicPlayer), Show
// enters playMusic's new-player branch: prepare at 0x3bc84 and start at
// 0x3bc8a inside the JNI call. GameSurface.onDrawFrame (classes.dex 0x3cf40)
// calls resumeGuestOnGlThreadIfNeeded (0x3cfac -> 0x3d254 -> NativeBridge.resume
// 0x3d29a) before NativeBridge.frame (0x3cfb2), so queued GL key/touch
// runnables cannot execute or render during that preparation. A key DOWN and
// key UP both received while the clip prepares wait in FIFO order until after
// Show completes and clear each other via MiniGame_KeyReleased 0x53f20
// (0x53f5c) before the next +30ms MiniGame_Render.

const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'),
), { base: '/' });

// The genuine modular Pack-1 stack supplies the audio/input/frame-loop
// seams and both production visibilitychange listeners (chrome Hide/Show
// owners registered on the miniHost document); this harness only installs
// its clock/busy-frame/session seams on that real context.
class SyntheticKeyEvent extends Event {
  constructor(type, init = {}) {
    super(type, {
      bubbles: init.bubbles ?? true,
      cancelable: init.cancelable ?? true,
      composed: init.composed ?? true,
    });
    this.key = init.key ?? '';
    this.code = init.code ?? this.key;
    this.repeat = init.repeat ?? false;
    this.location = init.location ?? 0;
    this.ctrlKey = init.ctrlKey ?? false;
    this.altKey = init.altKey ?? false;
    this.metaKey = init.metaKey ?? false;
    this.shiftKey = init.shiftKey ?? false;
    this.isComposing = init.isComposing ?? false;
  }
}

async function createMiniResumeHarness(t, id, { packId = 1, gasArmed = false } = {}) {
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCaf = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  t.after(() => {
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCaf;
  });
  const h = await miniHost(t, id);
  const { c } = h;
  const doc = globalThis.document;
  doc.defaultView = { KeyboardEvent: SyntheticKeyEvent, Event };

  let clock = 1000;
  const pendingPlays = [];
  const players = [];
  const expiryChecks = [];
  const errors = [];
  const gesture = createGestureGate();
  const frame = packId === 1
    ? createBusyFrame({ ready: () => c.screen !== 'loading' && !c.halt })
    : undefined;

  Object.assign(c, {
    GAME_PACK: { id: packId, audio: null },
    manifest,
    bgmAudio,
    isPhoneKeyEvent,
    installHostGestureBoundary,
    observeHostLayout,
    screen: 'game',
    request: 1,
    session: {
      gamePack: { id: packId },
      wait: 'minigame',
      nativeRandom: null,
      snapshot: () => ({ wait: 'minigame', mapId: 22 }),
    },
    lastSnap: { wait: 'minigame', mapId: 22 },
    paused: false,
    halt: null,
    appHidden: false,
    muted: false,
    bgmEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: false,
    pack1Gesture: gesture,
    pack1FrameDelivery: frame,
    pack1HostBoundary: null,
    rankingOverlay: null,
    terminalCredits: null,
    titleMenu: null,
    secondary: null,
    charSelOwnsPoint: () => false,
    isOptionsAudioHeld: () => false,
    desiredTrackKey: () => 'bgm:2',
    shouldSkipVisibleBlurForFocusLoss: () => false,
    menuPaintIdentity: { seq: 0 },
    eventLogicalPoint: e => ({ x: e.clientX ?? 0, y: e.clientY ?? 0 }),
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    paintOwner: { busy: () => false },
    quickSaveState: null,
    processNativeTitleReturn: () => false,
    isRoomIdle: snap => snap?.wait === null,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 1000,
    lastPlaytimeTick: 1000,
    playtimeMs: 0,
    lastTick: 1000,
    lastMenuTick: 0,
    lastQuickRetry: 0,
    gameTickMs: 55,
    TITLE_CADENCE_MS: 50,
    timerExpired: false,
    timerRun: gasArmed
      ? { running: true, minutes: 5, endsAt: 301000, remainingMs: 300000, bankedElapsedMs: 0 }
      : { running: false, minutes: 0, endsAt: 0, remainingMs: 0, bankedElapsedMs: 0 },
    Date: { now: () => clock },
    gameTouchClock: () => clock,
    requestAnimationFrame() {},
    notify() {},
    reportError: err => errors.push(err),
    checkMiniRoomExpiry: () => expiryChecks.push(clock),
    INSPECT: false,
    window: globalThis.window,
  });

  // Lanes resolve the delivery/gesture gates runtime -> ports -> api; sync
  // the fixture frame/gesture into every slot (miniHost/boot published its
  // own there), and reinstall the real options-saves lane (miniHost stubbed
  // pauseTimer/resumeTimer, so the armed gas clock never paused at mount
  // popup 0) and the real audio lane (miniHost stubbed ensureTrack), with
  // the frame-tail BGM checker kept inert as in miniHost.
  if (c.runtime) { c.runtime.pack1FrameDelivery = frame; c.runtime.pack1Gesture = gesture; }
  if (c.ports) { c.ports.pack1FrameDelivery = frame; c.ports.pack1Gesture = gesture; }
  c.api.pack1FrameDelivery = frame;
  c.api.pack1Gesture = gesture;
  installRop1OptionsSavesLane(c);
  installRop1AudioLane(c);
  // The lanes overwrite these fixture seams; re-apply them after both
  // installs. pauseTimer/resumeTimer stay the real lane functions and
  // timerRun (set above via the state alias) keeps its gasArmed state.
  c.api.serviceNativeMapBgm = () => {};
  c.desiredTrackKey = () => 'bgm:2';
  c.api.desiredTrackKey = () => 'bgm:2';
  c.checkMiniRoomExpiry = () => expiryChecks.push(clock);
  c.reportError = err => errors.push(err);
  c.isOptionsAudioHeld = () => false;
  c.quickSaveOwnsInput = () => false;
  c.api.pack1FrameDelivery = frame;
  c.api.pack1Gesture = gesture;
  c.audioOwner = c.createAudioOwner({
    nativeSoundPool: packId === 1,
    noticeSeqOf: () => 0,
    notify() {},
    createPlayer(src) {
      const player = {
        src,
        currentTime: 0,
        paused: true,
        loop: false,
        volume: 1,
        play() {
          this.paused = false;
          return new Promise((resolve, reject) => {
            pendingPlays.push({ src, resolve, reject });
          });
        },
        pause() { this.paused = true; },
        removeAttribute() { this.src = ''; },
        load() {},
      };
      players.push(player);
      return player;
    },
  });
  if (c.runtime) c.runtime.audioOwner = c.audioOwner;
  if (c.ports) c.ports.audioOwner = c.audioOwner;

  // The armed-gas mount joins the decoded i/_IMG_TN strip (107x11) to its
  // first paint; the default stub renderer image is 1x1 and would strand
  // that join. Serve the strip at its native size, delegate everything else.
  if (c.renderer && typeof c.renderer === 'object' && typeof c.renderer.loadImage === 'function') {
    const stubLoadImage = c.renderer.loadImage.bind(c.renderer);
    const stripRecord = c.state.assets.manifest?.recordByName?.get?.('i/_IMG_TN');
    const stripSrc = stripRecord?.imageIds?.length === 1
      ? c.state.assets.manifest.imageById.get(stripRecord.imageIds[0])?.src
      : null;
    c.renderer.loadImage = async (url, format) => (String(url).includes('_IMG_TN') || (stripSrc && url === stripSrc)
      ? { url, format, width: 107, height: 11 }
      : stubLoadImage(url, format));
  }

  c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };

  if (packId === 1) {
    installBusyFrameInput({
      owner: doc,
      frame,
      isGuestKey: () => true,
      pointerTarget: () => c.mg?.view?.currentCanvas?.() ?? h.container,
      gesture,
    });
    c.pack1HostBoundary = c.bindPackHostInput(
      gesture,
      () => c.pack1InputLive(),
      e => ({ x: e.clientX ?? 0, y: e.clientY ?? 0 }),
      entry => c.mg?.controller?.deliverTouchUp(entry.id),
    );
  }

  // Both production visibilitychange listeners (R17 + J2) are the chrome
  // lane's Hide/Show owners, already registered on the miniHost document
  // during createRop1HostContext.

  const loading = Promise.resolve(c.mountMinigame(id));
  await h.release();
  // The real mount joins the BGM prepare (queueNativeBgmPrepare), so settle
  // the mount clip's play() here; the former extracted mount had no prepare
  // seam in its vm context and left this play pending for the caller.
  // Drain plays as they appear until the mount itself settles.
  let loadingDone = false;
  loading.then(() => { loadingDone = true; }, () => { loadingDone = true; });
  for (let n = 0; n < 500 && !loadingDone; n += 1) {
    c.frameLoop?.miniFrame?.();
    await settle();
    while (pendingPlays.length > 0) {
      pendingPlays.shift().resolve();
      await settle();
    }
  }
  await loading;
  await settle();

  return {
    c,
    doc,
    frame,
    players,
    pendingPlays,
    expiryChecks,
    errors,
    get session() { return c.mg?.session; },
    get controller() { return c.mg?.controller; },
    setNow(ms) { clock = ms; },
    pump(ms) {
      clock = ms;
      c.frameLoop(ms);
    },
    visibility(hidden) {
      doc.hidden = hidden;
      doc.dispatchEvent(new Event('visibilitychange'));
    },
    keyDown(key, code = key) {
      doc.dispatchEvent(new SyntheticKeyEvent('keydown', { key, code }));
    },
    keyUp(key, code = key) {
      doc.dispatchEvent(new SyntheticKeyEvent('keyup', { key, code }));
    },
  };
}

async function enterActiveMiniWithLiveBgm(h, trackKey = 'bgm:2') {
  if (trackKey) {
    // The mount clip may already be live (settled in the harness) or still
    // pending (coalesced onto the mount attempt); either way exactly one
    // play settlement must leave the BGM live before hiding.
    if (h.pendingPlays.length === 0 && h.c.audioOwner.snapshot().ok !== true) {
      h.c.ensureTrack(trackKey, h.c.request, {});
      assert.equal(h.pendingPlays.length, 1, 'initial BGM play started');
    }
    if (h.pendingPlays.length > 0) {
      h.pendingPlays.shift().resolve();
      await settle();
    }
    assert.equal(h.c.audioOwner.snapshot().ok, true, 'BGM live before hiding');
  }
  // Dismiss instruction popup (popup 0 -> -1) via real document key + frameLoop.
  // An armed gas timer consumes the first resumed frame with its timer
  // paint, so pump a second tick for the latched Enter to ack the popup.
  h.keyDown('Enter');
  h.pump(1060);
  h.pump(1110);
  h.keyUp('Enter');
  assert.equal(h.session.snapshot().popup, -1, 'minigame interaction active');
}

test('S14-V01: Lock4 visibility Show holds activation, frames and queued ArrowUp DOWN+UP until BGM2 prepare settles', async t => {
  const h = await createMiniResumeHarness(t, 4);
  await enterActiveMiniWithLiveBgm(h, 'bgm:2');
  assert.deepEqual(h.session.snapshot().digits, [0, 0, 0]);
  h.players[0].currentTime = 6.25;

  // Leave app at t=1500: both R17 and J2 hide callbacks run.
  const preHideDeadline = h.c.frameLoop.nativeTimer.deadline;
  h.setNow(1500);
  h.visibility(true);
  assert.equal(h.controller.active, false, 'HideNotify deactivates Lock4 controller');
  assert.equal(h.c.appHidden, true, 'host marks appHidden');
  assert.equal(h.frame.guestPaused, true, 'GL guest paused');

  // Return to app at t=2000; first rAF retries Show delivery.
  h.setNow(2000);
  h.visibility(false);
  assert.equal(h.frame.guestPaused, true, 'Show waits for onDrawFrame retry');
  h.pump(2000);

  // Approved ROP1-B95 (S16-02): Hide hold-paused the live BGM2 element at its
  // position, and MiniGame_ShowNotify 0x53b08 -> SM_PlayBg(1) resumes that same
  // element whose play() settlement still holds the Show barrier for 220ms.
  assert.equal(h.players.length, 1, 'Approved ROP1-B95 (S16-02) resumes the held BGM2 player in place');
  assert.equal(h.players[0].currentTime, 6.25, 'Approved ROP1-B95 (S16-02) preserves BGM2 position across Hide/Show');
  assert.equal(h.pendingPlays.length, 1, 'resumed BGM2 play is pending');
  assert.equal(h.controller.active, false, 'Lock4 stays inactive while BGM2 prepares');
  assert.equal(h.frame.busy, true, 'Show callback holds the busy-frame barrier');
  assert.equal(h.c.appHidden, true, 'remaining Show step stays held until prepare settles');
  assert.equal(h.c.frameLoop.nativeTimer.deadline, preHideDeadline, 'MyTimer_setTimer 0x4e264 has not run yet');

  // During the 220ms pending BGM2 prepare, a real ArrowUp tap (DOWN at 2020,
  // rAF at 2050, UP at 2080, later rAFs at 2120 and 2200) arrives.
  const routedKeys = [];
  const origDown = h.controller.routeKeyEvent.bind(h.controller);
  const origUp = h.controller.routeKeyUp.bind(h.controller);
  h.controller.routeKeyEvent = event => {
    const res = origDown(event);
    routedKeys.push(['down', event.key, res.handled]);
    return res;
  };
  h.controller.routeKeyUp = (event, opts) => {
    const res = origUp(event, opts);
    routedKeys.push(['up', event.key, res]);
    return res;
  };

  h.setNow(2020);
  h.keyDown('ArrowUp');
  h.pump(2050);
  h.setNow(2080);
  h.keyUp('ArrowUp');
  h.pump(2120);
  h.pump(2200);

  assert.deepEqual(routedKeys, [],
    'queued GL key events do not reach the controller while Show prepares BGM2');
  assert.deepEqual(h.session.snapshot().digits, [0, 0, 0],
    'no scheduled frame consumes ArrowUp while BGM2 prepare is still pending');
  assert.equal(h.controller.active, false);
  assert.equal(h.frame.busy, true);

  // At t=2220 Audio.play() settles: Show finishes, MyTimer_setTimer arms 2220+30=2250,
  // both Show listeners complete, and queued DOWN+UP drain in FIFO order.
  h.setNow(2220);
  h.pendingPlays.shift().resolve();
  await settle();

  assert.equal(h.c.audioOwner.snapshot().ok, true);
  assert.equal(h.controller.active, true, 'Lock4 activates once BGM2 starts');
  assert.equal(h.c.appHidden, false, 'both Show listeners completed before input drain');
  assert.equal(h.frame.busy, false, 'Show callback barrier released');
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 2250,
    'MyTimer_setTimer 0x4e264 samples now+30 after ShowNotify returns');
  assert.deepEqual(routedKeys, [
    ['down', 'ArrowUp', true],
    ['up', 'ArrowUp', true],
  ], 'queued ArrowUp DOWN and UP deliver in FIFO order after Show completes');
  // Approved ROP1-B45 (S14-05): an unconsumed tap whose UP arrived before
  // Render stays latched for one scheduled Render instead of being dropped.
  assert.deepEqual(h.controller._pendingNativeKey, { key: 'ArrowUp', code: 'ArrowUp' },
    'Approved ROP1-B45 (S14-05) retains the unconsumed queued ArrowUp tap for one Render');
  assert.equal(h.controller._pendingNativeKeyReleased, true);
  assert.deepEqual(h.session.snapshot().digits, [0, 0, 0],
    'post-Show FIFO drain does not mutate Lock4 before the +30ms Render');

  // timerLoop 0x6913c waits at equality (2240 + 10 <= 2250), then renders at 2241.
  h.pump(2240);
  assert.deepEqual(h.session.snapshot().digits, [0, 0, 0]);
  h.pump(2241);
  assert.deepEqual(h.session.snapshot().digits, [1, 0, 0],
    'Lock4 consumes the ROP1-B45-retained ArrowUp tap once on the resumed MiniGame_Render');
  assert.equal(h.controller._pendingNativeKey, null);
  h.pump(2300);
  assert.deepEqual(h.session.snapshot().digits, [1, 0, 0],
    'released ArrowUp tap does not repeat on a later Render');
  assert.deepEqual(h.errors, []);
});

test('S14-V01: Slate visibility Show blocks mid-prepare moves on DOWN+UP and delivers a held key after both Show listeners finish', async t => {
  const h = await createMiniResumeHarness(t, 3);
  await enterActiveMiniWithLiveBgm(h, 'bgm:2');
  const initialPositions = structuredClone(h.session.snapshot().positions);

  // 1) DOWN + rAF + UP during Slate's 220ms BGM2 prepare leaves positions unmoved
  // throughout preparation, then acts once on the post-Show +30ms Render (ROP1-B45).
  h.setNow(1500);
  h.visibility(true);
  h.setNow(2000);
  h.visibility(false);
  h.pump(2000);
  assert.equal(h.controller.active, false);
  assert.equal(h.frame.busy, true);

  h.setNow(2020);
  h.keyDown('ArrowLeft');
  h.pump(2050);
  h.setNow(2080);
  h.keyUp('ArrowLeft');
  h.pump(2150);
  assert.deepEqual(h.session.snapshot().positions, initialPositions,
    'Slate does not render or move during BGM2 preparation');

  h.setNow(2220);
  h.pendingPlays.shift().resolve();
  await settle();
  assert.deepEqual(h.session.snapshot().positions, initialPositions,
    'post-Show FIFO drain does not move Slate before the +30ms Render');
  h.pump(2240);
  assert.deepEqual(h.session.snapshot().positions, initialPositions);
  h.pump(2250);
  // Approved ROP1-B45 (S14-05): the unconsumed queued ArrowLeft tap acts once on Render.
  const afterTapPositions = structuredClone(h.session.snapshot().positions);
  assert.equal(afterTapPositions[0].x, initialPositions[0].x - 1,
    'resumed Slate Render consumes the ROP1-B45-retained ArrowLeft tap once');
  h.pump(2310);
  assert.deepEqual(h.session.snapshot().positions, afterTapPositions,
    'released ArrowLeft tap does not repeat on later Renders');

  // 2) A key pressed during BGM2 prepare and STILL HELD across resume is not
  // swallowed by appHidden: it drains after both Show listeners finish and
  // moves Slate on the first +30ms resumed Render.
  h.setNow(3000);
  h.visibility(true);
  h.setNow(3500);
  h.visibility(false);
  h.pump(3500);
  assert.equal(h.frame.busy, true);

  h.setNow(3530);
  h.keyDown('ArrowLeft');
  h.pump(3600);
  assert.deepEqual(h.session.snapshot().positions, afterTapPositions,
    'held ArrowLeft still waits while BGM2 prepares');

  h.setNow(3720);
  h.pendingPlays.shift().resolve();
  await settle();
  assert.equal(h.c.appHidden, false);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 3750);
  assert.deepEqual(h.session.snapshot().positions, afterTapPositions,
    'delivery latches MiniGame_KeyPressed without running an immediate Render');

  // Before the +30ms reservation (3740 + 10 <= 3750), no Render runs.
  h.pump(3740);
  assert.deepEqual(h.session.snapshot().positions, afterTapPositions);

  // At 3741 (3741 + 10 > 3750), the resumed MiniGame_Render consumes the held key.
  h.pump(3741);
  assert.notDeepEqual(h.session.snapshot().positions, afterTapPositions,
    'first resumed MiniGame_Render consumes the held ArrowLeft');
  h.keyUp('ArrowLeft');
  assert.deepEqual(h.errors, []);
});

test('S14-V01: armed gas clock stays paused across Hide/Show prepare and stale session replacement ignores late prepare', async t => {
  const h = await createMiniResumeHarness(t, 4, { gasArmed: true });
  await enterActiveMiniWithLiveBgm(h, 'bgm:2');

  // Approved ROP1-B84 (S21-27): minigame Hide pauses the armed gas clock, and
  // Show keeps it paused while BGM2 prepare holds finishShow().
  h.setNow(1500);
  h.visibility(true);
  assert.equal(h.c.timerRun.running, false, 'Approved ROP1-B84 pauses armed gas clock across minigame Hide');
  const pausedRemainingMs = h.c.timerRun.remainingMs;
  assert.equal(pausedRemainingMs, 299560, 'gas remainingMs banked at Hide (440ms active after popup 0 dismissed at 1060)');

  h.setNow(2000);
  h.visibility(false);
  h.pump(2000);
  assert.equal(h.frame.busy, true);
  h.expiryChecks.length = 0;

  // Scheduled rAFs while Show is blocked in BGM2 prepare cannot run frameLoop's
  // checkMiniRoomExpiry() or resume the gas clock ahead of finishShow().
  h.pump(2050);
  h.pump(2100);
  assert.deepEqual(h.expiryChecks, [], 'no minigame expiry poll while Show callback is busy');
  assert.equal(h.c.timerRun.running, false, 'gas stays paused while Show BGM2 prepare is pending');
  assert.equal(h.c.timerRun.remainingMs, pausedRemainingMs);

  // Replace the gameplay request/session while Show's BGM2 prepare is still in flight.
  const oldController = h.controller;
  oldController.destroy();
  h.c.mg = null;
  h.c.request = 2;
  h.c.session = {
    gamePack: { id: 1 },
    wait: null,
    snapshot: () => ({ wait: null, mapId: 1 }),
  };
  h.c.frameLoop.nativeTimer = { period: 55, deadline: 9000, busy: false, epoch: 7 };

  h.setNow(2220);
  h.pendingPlays.shift().resolve();
  await settle();

  assert.equal(oldController.active, false, 'destroyed/replaced controller stays inactive');
  assert.equal(h.c.appHidden, false, 'host visibility still unlatches for the new session');
  assert.equal(h.frame.busy, false, 'busy-frame Show barrier releases cleanly');
  assert.deepEqual(h.errors, []);
});

test('S14-V01: ID 2 Puzzle Show resumes synchronously without BGM2 prepare and Pack 5 stays synchronous', async t => {
  // MiniGame_ShowNotify 0x53b1c..0x53b3c returns early for ID 2 (Puzzle): no SM_PlayBg.
  const puz = await createMiniResumeHarness(t, 2);
  await enterActiveMiniWithLiveBgm(puz, null);
  puz.setNow(1500);
  puz.visibility(true);
  assert.equal(puz.controller.active, false);

  puz.setNow(2000);
  puz.visibility(false);
  puz.pump(2000);
  assert.equal(puz.players.length, 0, 'Puzzle Show starts no BGM player');
  assert.equal(puz.frame.busy, false, 'no asynchronous Show barrier when no clip prepares');
  assert.equal(puz.controller.active, true, 'Puzzle activates synchronously on Show');
  assert.equal(puz.c.appHidden, false);
  assert.equal(puz.c.frameLoop.nativeTimer.deadline, 2030);

  // Non-Pack-1 (Pack 5) keeps synchronous minigame Show activation even if BGM play is pending.
  const pack5 = await createMiniResumeHarness(t, 4, { packId: 5 });
  pack5.c.ensureTrack('bgm:2', pack5.c.request, {});
  pack5.pendingPlays.shift()?.resolve();
  await settle();
  pack5.setNow(1500);
  pack5.visibility(true);
  assert.equal(pack5.controller.active, false);

  pack5.setNow(2000);
  pack5.visibility(false);
  assert.equal(pack5.pendingPlays.length, 1, 'Pack 5 started replacement BGM asynchronously');
  assert.equal(pack5.controller.active, true, 'Pack 5 controller resumes synchronously');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
