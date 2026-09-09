/**
 * S19-01 regression: dialogue DSC-sheet / name-tag fade-in (+0xbe) decays once
 * per native EventMgr_Render frame, never on extra transition or input repaints.
 *
 * Native rules (libroomofprey2.arm32):
 * - EventMgr_setTextBoxWithFace @0x3e0a8 (empty slot A arm @0x3e1e0):
 *     0x3e1f0 mov r3, #2
 *     0x3e1f8 strb r3, [r5, #0xbe]   ; only writer setting _eventManager+0xbe = 2
 * - EventMgr_drawTextFrame @0x3c830 (called only from EventMgr_drawText @0x3cc6c,
 *   which EventMgr_Render @0x3fb08 invokes once per 50 ms frame at @0x3fdf4/@0x3fe00):
 *     0x3c858 ldrb r3, [sl, #0xbe]
 *     0x3c9d4..0x3c9e4 arg = (int8_t)(20 * r3) -> EventMgr_drawDscBox @0x39c18
 *       (0x39c48..0x39c64: sheet alpha = 60 - min(arg, 60) -> 20% -> 40% -> 60%)
 *     0x3ca28 -> EventMgr_drawNameBox @0x3b674
 *       (0x3b688..0x3b6cc: tag alpha = 80 - min(arg, 80) -> 40% -> 60% -> 80%)
 *     0x3c9ac..0x3c9c0 epilogue: ldrb/lsl/cmp/subgt/strbgt decrements +0xbe by 1
 *       once at the end of EventMgr_drawTextFrame.
 * - EventMgr_keyPressedInTextBox @0x3d1f8 / EventMgr_KeyPressed @0x3d29c:
 *     mutates cursor/page/pause/initTextBox state only; never renders and never
 *     touches _eventManager+0xbe.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { ROP2_HUD_DESCRIPTOR } from '../src/render/native-hud.js';
import { rop2NativeKeyForBrowserKey, rop2KeyIntent } from '../src/ui/rop2/keys.js';
import { createRoP2KeyLatch, rop2SetTouchPoint, rop2TakeTouchPoint } from '../src/ui/rop2/keylatch.js';
import {
  APP_SRC,
  extractFunction,
  extractRoP2KeydownListener,
  extractSeamMethods,
} from './helpers/rop2-host-test-harness.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const ASSETS2 = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS2, 'maps.json')) && fs.existsSync(path.join(ASSETS2, 'sprites.json'));

function lerpWhite565(rgb24, pct) {
  const a = Math.trunc((pct * 255) / 100);
  const inv = 255 - a;
  const sr = (rgb24 >>> 16) & 0xff;
  const sg = (rgb24 >>> 8) & 0xff;
  const sb = rgb24 & 0xff;
  const r5 = (inv * 0xf8 + a * sr) >> 11;
  const g6 = (inv * 0xfc + a * sg) >> 10;
  const b5 = (inv * 0xf8 + a * sb) >> 11;
  return [(r5 << 3) | (r5 >> 2), (g6 << 2) | (g6 >> 4), (b5 << 3) | (b5 >> 2)];
}

function makeRenderer() {
  const base = new URL('../public/assets2/', import.meta.url);
  const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', base), 'utf8'));
  const dims = new Map(manifest.images.map((img) => [img.src, { width: img.width, height: img.height }]));
  const puts = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    textBaseline: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    setTransform() {},
    beginPath() {},
    rect() {},
    fill() {},
    roundRect() {},
    fillRect() {},
    drawImage() {},
    fillText() {},
    getImageData(_x, _y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4).fill(0xff) };
    },
    putImageData(d, x, y) {
      puts.push({ x, y, w: d.width, h: d.height, rgb: [d.data[0], d.data[1], d.data[2]] });
    },
  };
  const renderer = {
    ctx,
    async loadImage(src) {
      const dim = dims.get(src) ?? { width: 1, height: 1 };
      return { __id: src, width: dim.width, height: dim.height, px: new Uint8ClampedArray(dim.width * dim.height * 4) };
    },
  };
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(new URL(name, base), 'utf8'));
  return { renderer, fetchJson, puts };
}

function createDialogueHost(boot, canvas, latch) {
  const code = `
let rop2SessionTickedThisSlice = false;
let rop2GameStarted = true;
let rop2SoftkeyStarted = true;
let rop2OptOverlay = false;
let rop2MenuKeyConsumed = false;
let rop2Mini = null;
let currentSliceMs = 50;
let rop2RouteBusy = false;
let rop2ScenePaintInFlight = false;
let rop2FirstDrawPending = false;
let rop2WorldOkDue = false;
let rop2CollSaveStep = 0;
let rop2WorldNav = null;
let rop2PrevWait = null;
let rop2RepaintChain = Promise.resolve();
let rop2DialoguePaging = { key: null, pageIndex: 0, pageCount: 0, hasMore: false };
let rop2CollectionHub = { status: () => ({ mounted: false }), tick: () => {} };
const document = { getElementById: () => null };

function getRoP2FrameSliceMs() { return currentSliceMs; }
function installRoP2DefaultFrameRate() { return currentSliceMs; }
function rop2InputLive() { return true; }
function isEditableKeyTarget() { return false; }
function rop2WorldSaveModalInput() { return false; }
function rop2QmClosedTapFrameHead() {}
function drainRoP2Audio() {}
function rop2PublishWaitState(snap) { canvas.dataset.rop2State = String(snap?.wait ?? 'idle'); }
function rop2PollRoomTimerAfterInput() { return false; }
function rop2SaveTouchFrameHead() {}
function rop2PreGameTouchFrameHead() {}
let rop2MenuTouchBusy = false;
async function rop2MenuTouchFrame() {}
function rop2AccrueInheritedMenuPlaytime() {}
function rop2StepMainFrameWord() { try { rop2VmFn('stepMainFrame').call(rop2.session); } catch {} }
function rop2ResetWorldNav() {}
function rop2RunWorldOkDone() {}
function rop2QuickMenuTap() { return false; }
function rop2QmPublish() {}
function hitTestRoP2IdleBottom() { return null; }
function worldInputEnabledRoP2() { return false; }
function rop2WorldCameraState() { return null; }
function rop2PublishWorldGate() {}
function rop2WorldNavStale() { return false; }
function rop2GameFrameKeyProcFrame() {}
function rop2ReplayLatchedWorldOk() {}
function rop2DrawBackStep() {}
function rop2FinishWorldDispatchJournal() {}
function rop2WorldSaveAdvance() {}
function rop2CollectionSaveAdvance() {}
function rop2ConsumeMenuHandoff() {}
function publishRoP2BandAudit() {}
function paintRoP2Overlays() {}
function rop2Status() {}
function syncRoP2DialoguePaging(snap) {
  const key = snap?.dialogue?.rawText ?? null;
  if (rop2DialoguePaging.key !== key) rop2DialoguePaging = { key, pageIndex: 0, pageCount: 1, hasMore: false };
  return rop2DialoguePaging;
}
function isPointInRoP2Zone(zone, x, y) {
  if (!zone) return false;
  return x >= zone.x0 && x <= zone.x1 && y >= zone.y0 && y <= zone.y1;
}
function clampTouchToFrame(x, y) {
  return { x: Math.max(0, Math.min(239, Math.round(x))), y: Math.max(0, Math.min(399, Math.round(y))) };
}
function rop2NativeActionForEvent(event) {
  if (event.key === '#') return '#';
  if (event.key === 'Enter') return 'OK';
  return null;
}
function rop2VmFn(name) {
  const fn = rop2.session?.[name];
  if (typeof fn !== 'function') throw new Error('missing ' + name);
  return fn;
}

const rop2Session = {
  ${extractSeamMethods(APP_SRC)}
  gameoverId() { return null; },
  gameoverPlayFrame() {},
  gameoverChapterFrame() {},
  creditsPlayFrame() {},
  creditsChapterFrame() {},
};

${extractFunction(APP_SRC, 'rop2RepaintAfterTap')}
${extractFunction(APP_SRC, 'rop2AdvanceDialogueTap')}
${extractFunction(APP_SRC, 'rop2RepaintNow')}
${extractFunction(APP_SRC, 'syncRoP2SurfaceTransitions')}
${extractFunction(APP_SRC, 'ensureRoP2GameOverMount')}
${extractFunction(APP_SRC, 'ensureRoP2CreditsMount')}
${extractFunction(APP_SRC, 'rop2GameFrameOwnsKeys')}
${extractFunction(APP_SRC, 'rop2EventOwnsTouch')}
${extractFunction(APP_SRC, 'rop2EventTouchFrame')}
${extractFunction(APP_SRC, 'rop2EventTouchFrameHead')}
${extractFunction(APP_SRC, 'routeRoP2LogicalTap')}
${extractFunction(APP_SRC, 'rop2MovieSkipArm')}
${extractFunction(APP_SRC, 'rop2GameSlice')}
const onKeydown = ${extractRoP2KeydownListener(APP_SRC)};

return {
  rop2GameSlice,
  routeRoP2LogicalTap,
  onKeydown,
  flushRepaints: () => rop2RepaintChain,
};
`;

  const rop2Host = {
    audio: { handle() {}, noteGesture() {} },
    title: { tick() {}, status: () => ({ mounted: false }), handleKey: () => null },
    select: { tick() {}, invalidate() {}, handleKey: () => null },
    acquisition: { tick() {}, handleKey: () => null },
    gameover: { status: () => ({ mounted: false, running: false }), stepFrame() {}, handleKey: () => null },
    credits: { status: () => ({ mounted: false, running: false }), stepFrame() {}, handleKey: () => null },
  };

  return new Function(
    'rop2', 'canvas', 'rop2KeyLatch', 'rop2Host', 'rop2Hud',
    'rop2Menu', 'rop2Qm', 'rop2WorldSaveStep', 'rop2SkyIgnoresHash', 'gate', 'token',
    'rop2NativeKeyForBrowserKey', 'rop2KeyIntent',
    'rop2SetTouchPoint', 'rop2TakeTouchPoint',
    code,
  )(
    boot, canvas, latch, rop2Host, ROP2_HUD_DESCRIPTOR,
    { isOpen: () => false }, { open: false }, 0, () => false, { isCurrent: () => true }, 1,
    rop2NativeKeyForBrowserKey, rop2KeyIntent,
    rop2SetTouchPoint, rop2TakeTouchPoint,
  );
}

async function driveToFirstFaceDialogue(mode) {
  const { renderer, fetchJson, puts } = makeRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const paints = [];
  let phase = 'opening';
  const origPaint = boot.paintDialogue.bind(boot);
  boot.paintDialogue = (rawText, opts) => {
    puts.length = 0;
    const res = origPaint(rawText, opts);
    if (boot.session.dialogue?.profileId === 102) {
      const sheetBody = puts.find((p) => p.x === 0 && p.y === 329 && p.w === 240 && p.h === 71);
      const nameBody = puts.find((p) => p.x === 183 && p.y === 315 && p.w === 57 && p.h === 11);
      paints.push({
        phase,
        dsc: res.dsc,
        sheetAlpha: 60 - Math.min(20 * Math.max(0, res.dsc), 60),
        nameAlpha: res.nameBox?.alphaPct ?? null,
        sheetRgb: sheetBody?.rgb ?? null,
        nameRgb: nameBody?.rgb ?? null,
        revealed: res.revealed,
      });
    }
    return res;
  };

  const canvas = { width: 240, height: 400, dataset: {} };
  const latch = createRoP2KeyLatch();
  const host = createDialogueHost(boot, canvas, latch);

  boot.enterScene(0);
  for (let guard = 0; guard < 2000 && boot.session.dialogue?.profileId !== 102; guard += 1) {
    phase = 'slice-0';
    host.rop2GameSlice(50);
    await host.flushRepaints();
    for (let w = 0; w < 5 && boot.dialogueInputBlocked?.(); w += 1) {
      await new Promise((r) => setTimeout(r, 0));
    }
    if (boot.session.wait === 'dialogue' && boot.session.dialogue && boot.session.dialogue.profileId !== 102) {
      phase = 'opening-ok';
      for (let k = 0; k < 4 && boot.session.wait === 'dialogue' && boot.session.dialogue && boot.session.dialogue.profileId !== 102; k += 1) {
        host.onKeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
        await host.flushRepaints();
      }
    }
  }

  assert.equal(boot.session.dialogue?.opcode, 39);
  assert.equal(boot.session.dialogue?.profileId, 102);
  assert.ok(boot.session.dialogue?.rawText.startsWith('전화도 지갑도 없어졌어..'));

  if (mode === 'key') {
    phase = 'after-slice-0-key';
    host.onKeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
    await host.flushRepaints();
  } else if (mode === 'tap') {
    await host.routeRoP2LogicalTap(120, 350);
  }

  for (let s = 1; s <= 3; s += 1) {
    phase = `slice-${s}`;
    host.rop2GameSlice(50);
    await host.flushRepaints();
    await new Promise((r) => setTimeout(r, 0));
    await host.flushRepaints();
  }

  return paints;
}

test('S19-01 native instruction pins: +0xbe := 2 in setTextBoxWithFace and per-frame decay in drawTextFrame', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const word = (addr) => BIN.readUInt32LE(addr);
  assert.equal(word(0x3e1f0), 0xe3a03002, 'EventMgr_setTextBoxWithFace @0x3e1f0: mov r3, #2');
  assert.equal(word(0x3e1f8), 0xe5c530be, 'EventMgr_setTextBoxWithFace @0x3e1f8: strb r3, [r5, #0xbe]');
  assert.equal(word(0x3c9cc), 0xe3a06014, 'EventMgr_drawTextFrame @0x3c9cc: mov r6, #0x14');
  assert.equal(word(0x3c9d0), 0xe0060693, 'EventMgr_drawTextFrame @0x3c9d0: mul r6, r3, r6 (20 * +0xbe)');
  assert.equal(word(0x3c9d8), 0xe1a06c06, 'EventMgr_drawTextFrame @0x3c9d8: lsl r6, r6, #0x18');
  assert.equal(word(0x3c9dc), 0xe1a06c46, 'EventMgr_drawTextFrame @0x3c9dc: asr r6, r6, #0x18 (int8_t)');
  assert.equal(word(0x3c9e4), 0xebfff48b, 'EventMgr_drawTextFrame @0x3c9e4: bl EventMgr_drawDscBox');
  assert.equal(word(0x3ca28), 0xebfffb11, 'EventMgr_drawTextFrame @0x3ca28: bl EventMgr_drawNameBox');
  assert.equal(word(0x3c9bc), 0xc2422001, 'EventMgr_drawTextFrame @0x3c9bc: subgt r2, r2, #1');
  assert.equal(word(0x3c9c0), 0xc5c320be, 'EventMgr_drawTextFrame @0x3c9c0: strbgt r2, [r3, #0xbe]');
  assert.equal(word(0x3fdf4), 0xebfff363, 'EventMgr_Render @0x3fdf4: bl EventMgr_drawText');
  assert.equal(word(0x3fe00), 0xebfff360, 'EventMgr_Render @0x3fe00: bl EventMgr_drawText (op38 arm)');
});

test('S19-01: SCR_M_00 first face dialogue fades DSC sheet 20%->40%->60% and name tag 40%->60%->80% over 3 frames without input', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const paints = await driveToFirstFaceDialogue('nokey');
  const slice0 = paints.filter((p) => p.phase === 'slice-0');
  // S03-01 (ea17f51b6): rop2.sliceRepainted suppresses the follow-up
  // syncRoP2SurfaceTransitions repaint when advanceRoomTick already queued
  // rop2RepaintAfterTap, matching native EventMgr_Render's single draw per slice.
  assert.equal(slice0.length, 1, 'creation slice repaints once (rop2.sliceRepainted skips duplicate transition repaint)');
  assert.deepEqual(
    [slice0[0].dsc, slice0[0].sheetAlpha, slice0[0].nameAlpha, slice0[0].sheetRgb, slice0[0].nameRgb],
    [2, 20, 40, lerpWhite565(0x080808, 20), lerpWhite565(0x5e5f5c, 40)],
    'creation slice 0 draws pre-decrement +0xbe = 2 (20% sheet, 40% name tag)',
  );
  const slice1 = paints.filter((p) => p.phase === 'slice-1');
  assert.equal(slice1.length, 1);
  assert.deepEqual(
    [slice1[0].dsc, slice1[0].sheetAlpha, slice1[0].nameAlpha, slice1[0].sheetRgb, slice1[0].nameRgb],
    [1, 40, 60, lerpWhite565(0x080808, 40), lerpWhite565(0x5e5f5c, 60)],
    'slice 1 draws +0xbe = 1 (40% sheet, 60% name tag)',
  );
  const slice2 = paints.filter((p) => p.phase === 'slice-2');
  assert.equal(slice2.length, 1);
  assert.deepEqual(
    [slice2[0].dsc, slice2[0].sheetAlpha, slice2[0].nameAlpha, slice2[0].sheetRgb, slice2[0].nameRgb],
    [0, 60, 80, lerpWhite565(0x080808, 60), lerpWhite565(0x5e5f5c, 80)],
    'slice 2 draws +0xbe = 0 (60% sheet, 80% name tag)',
  );
  const slice3 = paints.filter((p) => p.phase === 'slice-3');
  assert.equal(slice3[0].dsc, 0);
});

test('S19-01: keyboard OK and canvas tap repaints do not consume +0xbe between EventMgr_Render frames', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const keyPaints = await driveToFirstFaceDialogue('key');
  const keyRepaint = keyPaints.find((p) => p.phase === 'after-slice-0-key');
  assert.ok(keyRepaint, 'keyboard OK dispatches rop2RepaintAfterTap');
  assert.equal(keyRepaint.revealed, 14, 'OK reveals glyphs up to the pause marker');
  assert.deepEqual(
    [keyRepaint.dsc, keyRepaint.sheetAlpha, keyRepaint.nameAlpha],
    [2, 20, 40],
    'keyboard OK repaint between frames 0 and 1 keeps frame 0 +0xbe = 2',
  );
  assert.deepEqual(
    keyPaints.filter((p) => p.phase === 'slice-1').map((p) => [p.dsc, p.sheetAlpha, p.nameAlpha]),
    [[1, 40, 60]],
    'frame 1 after OK still draws +0xbe = 1',
  );
  assert.deepEqual(
    keyPaints.filter((p) => p.phase === 'slice-2').map((p) => [p.dsc, p.sheetAlpha, p.nameAlpha]),
    [[0, 60, 80]],
    'frame 2 after OK reaches +0xbe = 0',
  );

  const tapPaints = await driveToFirstFaceDialogue('tap');
  const tapSlice1 = tapPaints.filter((p) => p.phase === 'slice-1');
  assert.equal(tapSlice1.length, 2, 'frame-head touch repaint and frame 1 repaint both run on slice 1');
  for (const p of tapSlice1) {
    assert.deepEqual(
      [p.dsc, p.sheetAlpha, p.nameAlpha, p.revealed],
      [1, 40, 60, 14],
      'both repaints on slice 1 draw +0xbe = 1 without double-consuming the fade',
    );
  }
  assert.deepEqual(
    tapPaints.filter((p) => p.phase === 'slice-2').map((p) => [p.dsc, p.sheetAlpha, p.nameAlpha]),
    [[0, 60, 80]],
    'frame 2 after tap reaches +0xbe = 0',
  );
});
