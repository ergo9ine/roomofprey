// Consolidated unit suite (21 source files): tests/unit/rop2/rop2-slices-s01-12-p6.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { createRoP2Boot, rop2DialoguePageView } from '../../../src/packs/rop2/core/boot.js';
import { getRoP2FrameSliceMs, installRoP2DefaultFrameRate, installRoP2MenuFrameRate, setRoP2DefaultFrameSliceMs, setRoP2NetworkCadence } from '../../../src/packs/rop2/core/cadence.js';
import { setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/core/patches/policy.js';
import { decodeOptionSave, decodeRunSave, encodeItemSave, encodeRunSave, ITEM_SAVE_BYTES, RUN_SAVE_BYTES } from '../../../src/packs/rop2/core/saves.js';
import { rop2SkyIgnoresHash } from '../../../src/packs/rop2/core/sky.js';
import { RoP2GameSession } from '../../../src/packs/rop2/core/vm.js';
import { ROP2_COLLECTION_MAIN } from '../../../src/packs/rop2/render/collection.js';
import { describeRoP2MenuDraw, ROP2_DRAW_BACK } from '../../../src/packs/rop2/render/menu.js';
import { rop2ColorNumber, rop2Expand565, rop2Pack565 } from '../../../src/packs/rop2/render/prim565.js';
import { describeRoP2NetManageDraw, ROP2_HELPMENU, ROP2_OPTMENU } from '../../../src/packs/rop2/render/secondary.js';
import { rop2SelectGeometryFromTexts, rop2SelectTimerValue } from '../../../src/packs/rop2/render/select.js';
import { rop2GlyphInk, rop2HfGetWidth, rop2HfGetWidthCapped, rop2TextBoxWrapWidth, ROPE2_COLOR } from '../../../src/packs/rop2/render/text.js';
import { describeRoP2CashShopDraw, ROP2_CONFIRM_POPUP, ROP2_MAIN_MENU_ROWS, ROP2_NET_CONNECTING, ROP2_START_MENU, ROP2_SUBTITLE_PHASE } from '../../../src/packs/rop2/render/title.js';
import { loadRoP2Content } from '../../../src/packs/rop2/resources/catalogs.js';
import { createRoP2AcquisitionAdapter } from '../../../src/packs/rop2/ui/host/acquisition.js';
import { createRoP2SavesAdapter } from '../../../src/packs/rop2/ui/host/saves.js';
import { createRoP2SelectAdapter } from '../../../src/packs/rop2/ui/host/select.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/ui/host/title.js';
import { createRoP2KeyLatch, rop2SetTouchPoint, rop2TakeTouchPoint } from '../../../src/packs/rop2/ui/key-latch.js';
import { rop2BrowserKeyIntent, rop2KeyIntent, rop2NativeKeyForBrowserKey } from '../../../src/packs/rop2/ui/keys.js';
import { createRoP2NativeMenu } from '../../../src/packs/rop2/ui/menu.js';
import { createRoP2NetManage, netManageBodyPen, netManageFrame, netManageKey } from '../../../src/packs/rop2/ui/net-manage.js';
import { nativeNearestSurfaceFor } from '../../../src/render/native-presentation.js';
import { chromePath } from '../../helpers/chrome-path.mjs';
import { APP_SRC, buildHostHarness, extractFunction as __imp_0_extractFunction, extractSeamMethods } from '../../helpers/rop2-host-test-harness.js';
import { bootS08Host } from '../../helpers/rop2-s08-boot.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs, { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path, { dirname, extname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';

function withStrictOriginalRoP2(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    const res = fn();
    if (res && typeof res.then === 'function') {
      return res.finally(() => setActiveRoP2PatchPolicy(null));
    }
    setActiveRoP2PatchPolicy(null);
    return res;
  } catch (err) {
    setActiveRoP2PatchPolicy(null);
    throw err;
  }
}
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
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

// --- tests/rop2-s08-r2-menu-resource-phase-reset.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s08-r2-menu-resource-phase-reset", async () => {
/** Pack 2 S08-06 (round 2): the menu sprite animation phases restart at the
 *  native resource rebuild boundaries.
 *
 *  Native libroomofprey2.arm32:
 *   - MenuFrame_ReleaseRes @0x63a94 (its only caller LoadFrame_Process lw3
 *     @0x5b79c, i.e. entering a run) releases MAIN/M_SUB at 0x63ab8/0x63ac4;
 *     Gbm_ReleaseImage -> UM_knlFree @0x75f80..0x75f84 NULLs the image.
 *     MenuFrame_LoadMenuRes @0x63b38 reloads it (only a NULL image) through
 *     SP_loadSpResS @0x72a34 -> SP_loadSprite @0x72440, whose
 *     0x72a18-0x72a20 stores 0 to the frame byte (struct+0x40) that
 *     GameMenu_drawSubMenuTitle @0x46e88/@0x46eb0 uses.
 *   - GameMenu_ReleaseRes @0x4a0e4 (called from GameFrame_ReleaseRes
 *     @0x44c80) / GameMenu_LoadRes @0x4a17c (GameFrame_loadRes @0x44cfc ->
 *     SP_loadSpResS @0x4a1dc) do the same for the GM_T byte.
 *  Ordinary menu open/close and tab changes within one resource lifetime do
 *  NOT touch the loaded sprite, so the phase survives them.
 *
 *  Drives the real host (?game=2 src/app.js): title Options frames, then the
 *  production Start -> New Game -> 예 path, and the real menu element module.
 */


test('S08-06: resetResourcePhase zeroes the GM_T frame byte (SP_loadSprite @0x72a18-0x72a20)', () => {
  const menu = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => null });
  for (let i = 0; i < 9; i += 1) menu.stepAnim();
  assert.equal(menu.snapshot().anim, 9, 'nine drawn frames leave the GM_T cell at 9');
  menu.resetResourcePhase();
  assert.equal(menu.snapshot().anim, 0, 'GameMenu_LoadRes @0x4a17c reloads the sprite at cell 0');
});

test('S08-06: starting a run resets the shared M_SUB cell that title Options advanced', { timeout: 180000 }, async () => {
  const host = await bootS08Host();
  const { dataset, key, pump } = host;
  await host.toTitleMenu();
  await host.openTitleOptions();
  await pump(8); // OptMenu_Render steps the shared byte once per frame (@0x46eac)
  assert.ok(ROP2_SUBTITLE_PHASE.cell > 0, 'title Options advanced the shared M_SUB cell');

  key('Escape'); // OptMenu CLR -> close, same resource lifetime: the phase is kept
  await pump(2);
  assert.equal(dataset().rop2OptOverlay, 'closed');
  assert.ok(ROP2_SUBTITLE_PHASE.cell > 0, 'closing Options within the title keeps the shared cell');

  // Start -> New Game (no stored run: the load arm skips its confirm and
  // goes straight to setLoadWhat(3) -> startRoP2Run('new')).
  await host.openStartMenu();
  await host.subMenuTo('start', 0);
  key('Enter');
  await host.waitFor((d) => d.rop2Map === '0' && String(d.rop2State ?? '').startsWith('wait:'), 'run entry');

  assert.equal(ROP2_SUBTITLE_PHASE.cell, 0,
    'LoadFrame lw3 @0x5b79c -> MenuFrame_ReleaseRes @0x63a94 reload restarts the M_SUB byte at 0');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s08-r2-netmanage-text-centre.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s08-r2-netmanage-text-centre", async () => {
/** Pack 2 S08-09 (round 2, ORIGINAL_BUG reproduced): HF_DrawTextAnchorH2
 *  mode 1 centres a printed line from the CAPPED HF_GetWidth2 measurement,
 *  not from the glyphs it actually prints.
 *
 *  Native libroomofprey2.arm32:
 *   - NetMenu_drawOkCancel @0x6ad74 sends the state-5 body (shipped
 *     T_SKT[1]) to HF_DrawTextAnchorH2 @0x55188 at x 120, wrap width 200.
 *   - HF_GetWidth2 @0x523cc starts at pen 1 (@0x523fc), adds each glyph
 *     advance and returns the PREVIOUS pen when the next would pass the cap
 *     (@0x5242c..0x52440); the anchor origin is `x - (w >> 1)`
 *     (@0x55518-0x55520 / 0x55c40-0x55c48).
 *   - The printer's own wrap test fits the last glyph by its inclusive
 *     extent (pen+advance-1, @0x555a4..0x555d4), so that glyph is printed
 *     outside the measured width: the first four shipped lines are 11 px
 *     wider than their centre measure.
 *
 *  Both pack-2 NetManage painters must keep that original offset.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8'));
const BODY = content.textBanks['t/T_SKT'].entries[1];
const LINES = [
  '데이타 저장하기 기능은 번호변경/기기',
  '변경/부득이한 게임삭제후 재 다운로드',
  '시 지금까지 저장된 게임데이타(아이템',
  '/룸/게임설정)를 보호하기 위한 기능입',
  '니다.',
  '(통화료/정보료 무료)',
];

test('S08-09: the state-5 body centres each line from the capped HF_GetWidth2 measure', () => withStrictOriginalRoP2(() => {
  assert.deepEqual(LINES.map((l) => rop2HfGetWidth(l)), [201, 201, 201, 202, 29, 113],
    'full glyph advance (the port measure the original does NOT use here)');
  assert.deepEqual(LINES.map((l) => rop2HfGetWidthCapped(l, 200)), [190, 190, 190, 191, 29, 113],
    'HF_GetWidth2 @0x523cc cap-200 measure');
  assert.deepEqual(LINES.map((l) => 120 - (rop2HfGetWidthCapped(l, 200) >> 1)), [25, 25, 25, 25, 106, 64],
    'HF_DrawTextAnchorH2 @0x55188 mode-1 origin x - (w >> 1)');

  const plan = describeRoP2NetManageDraw({ netState: 5, cursor: 1, bodyText: BODY, labels: ['예', '아니오'] });
  const body = plan.draws.filter((d) => d.kind === 'text' && LINES.includes(d.text));
  assert.deepEqual(body.map((d) => d.centreWidth), [190, 190, 190, 191, 29, 113],
    'the plan centres from the capped measure while the printed line keeps every glyph');
  assert.deepEqual(body.map((d) => 120 - (d.centreWidth >> 1)), [25, 25, 25, 25, 106, 64]);
}));

test('S08-09: the in-game data-management painter keeps the same original offset', () => withStrictOriginalRoP2(() => {
  const ops = describeRoP2MenuDraw(
    { open: true, tab: 4, installed: 4, anim: 0, netmanage: { netState: 5, cursor: 1 } },
    { gameFrameCount: 0 },
    content,
    { inGame: true },
  );
  const body = (ops.draws ?? []).filter((d) => d.kind === 'opt-label' && LINES.includes(d.text));
  assert.deepEqual(body.map((d) => d.centreWidth), [190, 190, 190, 191, 29, 113]);
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s08-r2-netmanage-timeout-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s08-r2-netmanage-timeout-frame", async () => {
/** Pack 2 S08-07 (round 2): the SMS connecting frame that crosses the 60 s
 *  deadline still paints the connecting picture; the failure text appears on
 *  the NEXT Render.
 *
 *  Native libroomofprey2.arm32 NetMenu_Render @0x6b9e0 state-24 arm
 *  (@0x6bcc0): it calls Network_CheckConnTime @0x6978c (@0x69808..@0x69814
 *  strict elapsed > 0xEA60 ms -> Network_Error @0x693ec -> state 23 for the
 *  SMS type), then UNCONDITIONALLY draws the (0,137,240,106) popup @0x6bd00
 *  and the current SPR_CONN cell @0x6bd40, stores return+1 @0x6bd44-0x6bd48
 *  and jumps to the common tail @0x6bd4c. The arm never re-reads the state:
 *  the state-23 text (T_MAINM[35]) is drawn by the following Render at
 *  @0x6bd50.
 *
 *  Drives the real host (?game=2 src/app.js): title Options row 7 ->
 *  NetManage 4 -> 6 -> 20 -> 24 through the production key router.
 */


const texts = (paint) => (paint?.audit ?? []).filter((d) => d.kind === 'text').map((d) => d.text);
const settle = () => new Promise((done) => setTimeout(done, 20));

async function recordGlyphInksInBand(ctx2d, yMin, yMax, runFn) {
  const orig = ctx2d.fillRect;
  const inks = new Set();
  ctx2d.fillRect = function captureGlyphPixel(x, y, w, h) {
    if (w === 1 && h === 1 && y >= yMin && y <= yMax) inks.add(String(this.fillStyle));
    return orig.call(this, x, y, w, h);
  };
  try {
    await runFn();
  } finally {
    ctx2d.fillRect = orig;
  }
  return [...inks];
}

test('S08-07: netManageFrame keeps the connecting paint on the deadline-crossing frame', () => {
  const live = { netState: 24, cursor: 0, connCell: 2, connElapsedMs: 60000, connAccumMs: 0 };
  const r = netManageFrame(live, 200);
  assert.equal(r.failed, true);
  assert.equal(r.state.netState, 23, 'Network_CheckConnTime @0x6978c selects state 23');
  assert.deepEqual(r.state.paintConn, { cell: 2 },
    'this Render still draws the CURRENT SPR_CONN cell (@0x6bd40) — paintConn carries it to the paint');
  assert.equal(r.state.connCell, 3, 'the cell is incremented after the draw (@0x6bd44-@0x6bd48)');
});

test('S08-07: the title data-management timeout paints one more connecting frame', { timeout: 180000 }, () => withStrictOriginalRoP2(async () => {
  // Network_CheckConnTime @0x6978c samples MC_knlCurrentTime @0x79b6c (S23-05);
  // stepMs: 200 matches the 5 fps (200 ms) MyTimer_setFrameRateNet @0x68b58 period.
  const host = await bootS08Host({ stepMs: 200 });
  const { key, pump, overlayPaint } = host;
  await host.toTitleMenu();
  await host.openTitleOptions();
  await pump(3);
  for (let i = 0; i < 7; i += 1) { key('ArrowDown'); await pump(1); } // Options row 7 = 게임데이터관리
  key('Enter');
  await settle();
  await pump(2);
  assert.equal(overlayPaint()?.kind, 'rop2-net-manage', 'NetMenu state 4');
  key('Enter'); // state 4 -> 6
  await pump(2);
  key('Enter'); // state 6 -> 20 (SMS consent)
  await pump(2);
  key('Enter'); // state 20 -> 24 (connecting, 5 fps / 200 ms)
  await pump(2);
  assert.equal(overlayPaint()?.kind, 'rop2-net-sms-connecting');

  // One admitted pump = one 200 ms net render, so the strict > 60000 test
  // (@0x69808..@0x69814) fires on the 301st state-24 render; the state-24 arm
  // still draws that render and the state-23 body first appears on the next.
  const kinds = [];
  for (let i = 0; i < 320; i += 1) {
    await pump(1);
    kinds.push(overlayPaint()?.kind);
    if (kinds.at(-1) === 'rop2-net-manage') break;
  }
  const firstManage = kinds.indexOf('rop2-net-manage');
  assert.ok(firstManage > 0, `timeout render never drawn (${kinds.at(-1)})`);
  assert.equal(kinds[firstManage - 1], 'rop2-net-sms-connecting',
    'the Render that detects the timeout (@0x6bcc0 -> @0x6bd00/@0x6bd40) still presents the connecting picture');
  assert.equal(firstManage, 299,
    'exactly one 200 ms render after the strict-60 s crossing frame');
  assert.deepEqual(texts(overlayPaint()), ['네트워크 접속에 실패하였습니다.', 'OK'],
    'T_MAINM[35] body on the following Render (@0x6bd50)');

  // NetMenu_HideNotify @0x6aae8 -> Network_Error @0x693ec -> ChangeNetState(23)
  // + Network_Close @0x693a4: hiding during SMS connecting state 24 transitions
  // immediately without a Render, so the VERY FIRST resumed Render after
  // ShowNotify draws state-23 T_MAINM[35] (never a stale rop2-net-sms-connecting
  // frame from paintConn) and keeps the inherited #4c4c4c first-frame pen when
  // entered from 예.
  key('Enter'); // acknowledge state 23 -> back to root menu
  await host.waitFor((d) => d.rop2OptOverlay === 'closed' && d.rop2TitlePhase === 'menu', 'closed to menu');
  await host.openTitleOptions();
  await pump(2);
  for (let i = 0; i < 7; i += 1) { key('ArrowDown'); await pump(1); } // Options row 7 = 게임데이터관리
  key('Enter'); // state 4
  await pump(2);
  key('Enter'); // state 4 -> 6
  await pump(2);
  key('Enter'); // state 6 -> 20 (cursor 0 = 아니오)
  await pump(2);
  key('ArrowRight'); // cursor 0 -> 1 (예: leaves unselected 아니오 #4c4c4c pen)
  await pump(2);
  key('Enter'); // state 20 -> 24 (connecting, 200 ms net cadence)
  await pump(2);
  assert.equal(overlayPaint()?.kind, 'rop2-net-sms-connecting');
  assert.equal(getRoP2FrameSliceMs(), 200);

  for (const fn of host.docListeners.get('pagehide') ?? []) fn({ type: 'pagehide' });
  assert.equal(host.dataset().rop2Hidden, '1');
  const sliceAfterHide = getRoP2FrameSliceMs();
  for (const fn of host.docListeners.get('pageshow') ?? []) fn({ type: 'pageshow' });
  assert.equal(host.dataset().rop2Hidden, '0');
  delete host.dataset().rop2OptOverlayPaint;

  // MainFrame_ShowNotify @0x5c048 -> MyTimer_setTimer @0x68c04 arms the first
  // resumed callback at show + 10 ms (@0x68c34..0x68c44, S13-R2-02) without an
  // immediate paint inside ShowNotify; the first admitted pump is the first
  // resumed timerCB / NetMenu_Render.
  assert.equal(overlayPaint(), null, 'ShowNotify arms the 10 ms first timer without rendering synchronously');

  // P2L9-NAT-01: First resumed host frame executes ShowNotify (same-ms sample not admitted)
  await pump(1);

  const firstResumedInks = await recordGlyphInksInBand(host.canvas.context2d, 185, 197, () => pump(1));
  assert.equal(overlayPaint()?.kind, 'rop2-net-manage',
    'first Render after ShowNotify draws state-23 text directly (@0x6bd50), never a carried connecting frame');
  assert.equal(sliceAfterHide, 50, 'NetMenu_HideNotify -> Network_Close @0x693a4 restores 50 ms menu cadence on hide');
  assert.deepEqual(texts(overlayPaint()), ['네트워크 접속에 실패하였습니다.', 'OK']);
  assert.deepEqual(firstResumedInks, [rop2GlyphInk('#4c4c4c')],
    'first resumed state-23 body frame preserves inherited grey #4c4c4c pen');

  const secondResumedInks = await recordGlyphInksInBand(host.canvas.context2d, 185, 197, () => pump(1));
  assert.deepEqual(secondResumedInks, [rop2GlyphInk('#ffffff')],
    'second resumed state-23 body frame uses white pen left by OK label');
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s08-r2-resreq-point-latch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s08-r2-resreq-point-latch", async () => {
/** Pack 2 S08-03 (round 2): the restart-completed prompt latches the touch
 *  point; the game starts at that prompt's next Render tail, never at press
 *  time.
 *
 *  Native libroomofprey2.arm32:
 *   - ResReQ_OnMsgOpen @0x73000 zeroes the two state bytes and tail-calls
 *     MainFrame_ElementPointXY @0x5bec8 (@0x73064): BOTH states latch the
 *     point through MainFrame_setTouchPoint @0x5be18.
 *   - ResReQ_KeyPressed @0x752d4 state 0 예 (@0x75370..0x7537c) only runs
 *     GameData_LoadGame(0) and stores _iResReQState = 1; it installs no other
 *     point callback (MainFrame_ElementAnyPointOK @0x5b92c is never used).
 *   - ResReQ_Render @0x74a34 draws the state-1 prompt (T_MAINM[36] + OK) and
 *     only then tests MainFrame_isTouchState @0x5bf60 and tails to
 *     ResReQ_checkTouchPoint @0x72b74 (@0x74d6c..@0x74d80), whose state-1 arm
 *     posts -5 (@0x72bb0..@0x72bbc).
 *
 *  Drives the real host (?game=2 src/app.js) through its pointerdown router.
 */


const settle = () => new Promise((done) => setTimeout(done, 20));

const selRects = (plan) => (plan?.audit ?? [])
  .filter((d) => d.kind === 'sel-rect')
  .map((d) => `${d.x},${d.y}:${d.selected ? 'SEL' : '-'}`);

async function recordGlyphInksInBand(ctx2d, yMin, yMax, runFn) {
  const orig = ctx2d.fillRect;
  const inks = new Set();
  ctx2d.fillRect = function captureGlyphPixel(x, y, w, h) {
    if (w === 1 && h === 1 && y >= yMin && y <= yMax) inks.add(String(this.fillStyle));
    return orig.call(this, x, y, w, h);
  };
  try {
    await runFn();
  } finally {
    ctx2d.fillRect = orig;
  }
  return [...inks];
}

test('S08-03: a tap on the 저장했습니다 prompt only latches and starts the run on the next Render', { timeout: 120000 }, () => withStrictOriginalRoP2(async () => {
  const host = await bootS08Host({ seedRunSave: true });
  const { dataset, key, pump, tap, titlePaint } = host;
  await host.toTitleMenu();
  await host.openStartMenu();
  await host.subMenuTo('start', 2); // StartMenu row 2 = 다시하기 (Restart)
  key('Enter');
  await host.waitFor((d) => d.rop2TitlePhase === 'confirm', 'restart confirm');
  key('ArrowLeft'); // confirm cursor 1 (아니오) -> 0 (예)
  await pump(2);
  assert.equal(dataset().rop2TitleSel, 'confirm:0');
  key('Enter');
  await host.waitFor((d) => d.rop2TitlePhase === 'resreq', 'ResReQ ask');

  // ResReQ state 0: 예 is not the cursor yet; the tap only moves it and the
  // drawing frame still paints 아니오 selected (draw-then-consume).
  tap(75, 289);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2TitleSel, 'resreq:0,1');
  assert.deepEqual(selRects(titlePaint()), ['42,289:-', '132,289:SEL'],
    'ResReQ_Render @0x74a34 draws the current choice before its tail consume');
  await pump(1);

  // Second 예: ResReQ_Render @0x74a34 still draws state 0 (with drawCancel
  // @0x74c3c and unselected 아니오 leaving HF pen #4c4c4c @0x74bfc) BEFORE its
  // tail checkTouchPoint @0x72b74 runs ResReQ_KeyPressed @0x75370..0x7537c ->
  // state 1. The NEXT Render is the first state-1 frame: no drawCancel, body
  // T_MAINM[36] drawn at y=205 BEFORE white HF_SetColor @0x74d28 so it
  // inherits grey #4c4c4c on frame 1 and turns #ffffff from frame 2.
  tap(75, 289);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2TitleSel, 'resreq:1,1');
  assert.deepEqual(selRects(titlePaint()), ['42,289:SEL', '132,289:-'],
    'the tap-consuming Render still draws the state-0 Yes/No prompt');
  assert.notEqual(titlePaint()?.cancel, null,
    'ResReQ_Render state-0 arm calls GameMenu_drawCancel @0x74c3c on the tap-consuming frame');

  const firstState1Inks = await recordGlyphInksInBand(host.canvas.context2d, 205, 217, () => pump(1));
  assert.equal(titlePaint()?.cancel, null,
    'ResReQ_Render state-1 arm (@0x74c54..0x74d68) skips GameMenu_drawCancel');
  assert.deepEqual(firstState1Inks, [rop2GlyphInk('#4c4c4c')],
    'first state-1 Render (@0x74cb4..0x74cf8) draws 저장했습니다. with the inherited grey #4c4c4c pen');

  const secondState1Inks = await recordGlyphInksInBand(host.canvas.context2d, 205, 217, () => pump(1));
  assert.deepEqual(secondState1Inks, [rop2GlyphInk('#ffffff')],
    'second state-1 Render draws 저장했습니다. with the white pen left by the previous OK label (@0x74d28)');
  assert.equal(dataset().rop2TitlePhase, 'resreq');

  // State 1: ANY tap latches (PointXY @0x73064) and starts only when the
  // prompt's next Render consumes it (@0x74d6c..@0x74d80 -> -5 @0x72bb8).
  tap(12, 12);
  await settle();
  assert.equal(dataset().rop2TitlePhase, 'resreq', 'the press must not start the game');
  assert.equal(dataset().rop2TitleSel, 'resreq:1,1');
  assert.equal(dataset().rop2SoftkeyTap, '12,12:title:touch-pending');

  await pump(1);
  assert.equal(dataset().rop2SoftkeyTap, '12,12:title:confirm-yes', 'the next owner Render consumed the point');
  assert.notEqual(dataset().rop2TitlePhase, 'resreq', 'the loader handoff runs at the Render tail');
  assert.equal(dataset().rop2TitleEvent, 'resreq-start');
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s08-r2-title-confirm-cancel-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s08-r2-title-confirm-cancel-order", async () => {
/** Pack 2 S08-04 (round 2): NewGame_Render Yes/No resolve tap keeps its cancel
 *  corner on the tap-consuming frame and omits it only on the following
 *  delete-notice Render.
 *
 *  Native libroomofprey2.arm32:
 *   - NewGame_Render @0x75650 draws the Yes/No prompt and calls
 *     GameMenu_drawCancel @0x4738c at @0x759f0 BEFORE testing
 *     MainFrame_isTouchState @0x5bf60 and calling NewGame_checkTouchPoint
 *     @0x73ce8 at @0x759f4..@0x75a00.
 *   - NewGame_selectNewGame @0x753bc sets _isFileDelete = 1 (@0x7542c) inside
 *     that tail; the delete-notice arm @0x75a0c..@0x75a88 (which branches to
 *     @0x759f4 past GameMenu_drawCancel) therefore first runs on the NEXT
 *     timerCB.
 *
 *  Drives the real host (?game=2 src/app.js) through its pointerdown router.
 */


const settle = () => new Promise((done) => setTimeout(done, 20));

const selRects = (plan) => (plan?.audit ?? [])
  .filter((d) => d.kind === 'sel-rect')
  .map((d) => `${d.x},${d.y}:${d.selected ? 'SEL' : '-'}`);

test('S08-04: NewGame confirm 예 resolve tap paints drawCancel on the Yes/No frame and drops it on the delete notice', { timeout: 120000 }, async () => {
  const host = await bootS08Host({ seedRunSave: true });
  const { dataset, key, pump, tap, titlePaint } = host;
  await host.toTitleMenu();
  await host.openStartMenu();
  await host.subMenuTo('start', 0); // StartMenu row 0 = 새게임 (New Game)
  key('Enter');
  await host.waitFor((d) => d.rop2TitlePhase === 'confirm' && titlePaint()?.kind === 'rop2-confirm', 'NewGame confirm');

  const yesX = ROP2_CONFIRM_POPUP.rows.entry0x + 8;
  const yesY = ROP2_CONFIRM_POPUP.rows.y + 4;

  // Default cursor is 1 (아니오). First 예 tap moves cursor 1 -> 0 at the tail;
  // the tap-consuming frame still paints 아니오 selected with drawCancel.
  tap(yesX, yesY);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2TitleSel, 'confirm:0');
  assert.equal(selRects(titlePaint()).length, 2);
  assert.notEqual(titlePaint()?.cancel, null);
  await pump(1);

  // Second 예 tap resolves NewGame -> deleteNotice at the Render tail: THIS
  // frame still paints the two-button Yes/No prompt AND GameMenu_drawCancel
  // (@0x759f0); the single-OK delete notice without cancel first paints next.
  tap(yesX, yesY);
  await settle();
  await pump(1);
  assert.equal(selRects(titlePaint()).length, 2,
    'NewGame_Render @0x75650 draws the two-button Yes/No arm before NewGame_checkTouchPoint @0x73ce8');
  assert.notEqual(titlePaint()?.cancel, null,
    'NewGame_Render Yes/No arm calls GameMenu_drawCancel @0x759f0 on the tap-consuming frame');

  await pump(1);
  assert.equal(selRects(titlePaint()).length, 1,
    'the following Render draws the single-OK delete-notice arm (@0x75a0c..@0x75a88)');
  assert.equal(titlePaint()?.cancel, null,
    'NewGame_Render delete-notice arm rejoins at @0x759f4 past GameMenu_drawCancel');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s08-r2-title-options-subtitle-step.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s08-r2-title-options-subtitle-step", async () => {
/** Pack 2 S08-01 (round 2): the title Options overlay steps the shared M_SUB
 *  subtitle cell once per scheduled Render, never on a key press.
 *
 *  Native libroomofprey2.arm32:
 *   - GameMenu_drawSubMenuTitle @0x46e28 is the only writer of the M_SUB frame
 *     byte (@0x46e88 ldrsb [_cSprMSubTitle+0x40], @0x46ea8 SP_drawSprite,
 *     @0x46eac add #1, @0x46eb0 strb).
 *   - Its callers are Render functions only (OptMenu_Render+0x40 @0x49150, ...),
 *     and MainFrame_Render @0x5b80c has one caller, timerCB @0x68c84.
 *   - OptMenu_KeyPressed @0x47804 (Up/Down -> MenuFrame_keyUpDown, Left/Right ->
 *     OptMenu_keyLR @0x46970) makes no draw call.
 *
 *  Drives the production host (src/app.js) through its real keydown listener.
 */


test('S08-01: Options key presses do not step the M_SUB cell; the scheduled Render does', { timeout: 120000 }, async () => {
  const host = await bootS08Host();
  const { dataset, key, pump } = host;
  await host.toTitleMenu();
  await host.openTitleOptions();
  await pump(6); // settle: scheduled frames only

  const settled = ROP2_SUBTITLE_PHASE.cell;
  key('ArrowDown');
  key('ArrowDown');
  assert.equal(dataset().rop2OptOverlay, 'open');
  assert.equal(ROP2_SUBTITLE_PHASE.cell, settled,
    'two Down presses with no timer frame must leave the M_SUB cell untouched (drawSubMenuTitle @0x46eac runs only in Render)');
  key('ArrowRight');
  assert.equal(ROP2_SUBTITLE_PHASE.cell, settled, 'a value-cycle key does not step the cell either');

  await pump(1); // one admitted timerCB frame = one OptMenu_Render
  assert.equal(ROP2_SUBTITLE_PHASE.cell, (settled + 1) % 16, 'the scheduled Render steps the cell exactly once');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s08-r2-title-options-touch-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s08-r2-title-options-touch-order", async () => {
/** Pack 2 S08-04 (round 2): a title Options tap paints the pre-tap row.
 *
 *  Native libroomofprey2.arm32 OptMenu_Render @0x49110: the frame draws its
 *  rows/value reads first and only its tail tests MainFrame_isTouchState and
 *  tails to OptMenu_checkTouchPoint @0x474cc (@0x49574..0x4957c). The
 *  tap-consuming Render therefore paints the selection the player tapped
 *  FROM; the new cursor appears on the following Render.
 *
 *  Drives the real host (?game=2 src/app.js) through its pointerdown router.
 */


const settle = () => new Promise((done) => setTimeout(done, 20));

const rowRects = (paint) => (paint?.audit ?? [])
  .filter((d) => d.kind === 'sel-rect')
  .map((d) => `${d.x},${d.y}:${d.selected ? 'SEL' : '-'}`);

test('S08-04: title Options tap paints the current row and moves the cursor at the Render tail', { timeout: 180000 }, async () => {
  const host = await bootS08Host();
  const { dataset, key, pump, tap, overlayPaint, titlePaint } = host;
  await host.toTitleMenu();
  await host.openTitleOptions();
  await pump(4);
  assert.equal(overlayPaint()?.kind, 'rop2-opt-menu');
  assert.equal(rowRects(overlayPaint())[0], '43,134:SEL');

  tap(86, 154); // row 1 zone
  await settle();
  assert.equal(dataset().rop2OptOverlay, 'open');
  assert.match(dataset().rop2SoftkeyTap ?? '', /title:touch-pending$/, 'the press only latches the point');

  await pump(1);
  assert.deepEqual(rowRects(overlayPaint()).slice(0, 2), ['43,134:SEL', '50,154:-'],
    'OptMenu_Render @0x49110 draws the current row before OptMenu_checkTouchPoint @0x474cc');

  await pump(1);
  assert.deepEqual(rowRects(overlayPaint()).slice(0, 2), ['50,134:-', '43,154:SEL'],
    'the next Render paints the new cursor');

  // Close path 1: OptMenu Cancel corner (210, 385) -> OptMenu_Render @0x49110
  // draws Options first and closes at its tail (@0x49574..0x4957c ->
  // OptMenu_checkTouchPoint @0x474cc -> MenuFrame_OnMsgOpen(0) @0x63bb0);
  // MenuFrame_Render @0x63e24 first paints on the following timerCB.
  delete dataset().rop2TitlePaint;
  delete dataset().rop2OptOverlayPaint;
  tap(210, 385);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2OptOverlay, 'closed', 'close ran at the Render tail');
  assert.equal(overlayPaint()?.kind, 'rop2-opt-menu',
    'OptMenu_Render @0x49110 still paints the Options screen on the cancel-tap frame');
  assert.equal(titlePaint(), null,
    'MenuFrame_OnMsgOpen @0x63bb0 does not render; MenuFrame_Render waits for the next timerCB');
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu', 'root menu first renders on the next frame');

  // Close path 2: OptMenu subtitle band (120, 114) -> GameMenu_selectSubTitle @0x45d58.
  await host.openTitleOptions();
  await pump(2);
  delete dataset().rop2TitlePaint;
  delete dataset().rop2OptOverlayPaint;
  tap(120, 114);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2OptOverlay, 'closed');
  assert.equal(overlayPaint()?.kind, 'rop2-opt-menu',
    'OptMenu_Render @0x49110 paints Options before subtitle-close at the tail');
  assert.equal(titlePaint(), null);
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');

  // Close path 3: NetManage state-23 exit-root tap -> NetMenu_Render @0x6bd50
  // draws T_MAINM[35] first and closes at @0x6bca0 -> NetMenu_checkTouchPoint
  // @0x6a368 -> MenuFrame_OnMsgOpen(1) @0x6ce44.
  await host.openTitleOptions();
  await pump(2);
  for (let i = 0; i < 7; i += 1) { key('ArrowDown'); await pump(1); } // row 7 = 게임데이터관리
  key('Enter'); // open state 4
  await pump(2);
  key('Enter'); // state 4 -> 6
  await pump(2);
  key('Enter'); // state 6 -> 20
  await pump(2);
  key('Enter'); // state 20 -> 24
  await pump(2);
  await host.waitFor(() => overlayPaint()?.kind === 'rop2-net-manage', 'state 23 failure notice', 320);

  delete dataset().rop2TitlePaint;
  delete dataset().rop2OptOverlayPaint;
  tap(120, 295); // state 23 OK -> exit-root
  await settle();
  await pump(1);
  assert.equal(dataset().rop2OptOverlay, 'closed');
  assert.equal(overlayPaint()?.kind, 'rop2-net-manage',
    'NetMenu_Render @0x6bd50 paints state 23 on the exit-root tap frame');
  assert.equal(titlePaint(), null,
    'MenuFrame_Render does not run in the NetMenu exit-root tap frame');
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu', 'root menu first renders on the next frame');
  assert.equal(dataset().rop2TitleSel, 'menu:0', 'MenuFrame_OnMsgOpen(1) @0x6ce44 resets root cursor to 0');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s08-r2-title-touch-owner-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s08-r2-title-touch-owner-order", async () => {
/** Pack 2 S08-04 (round 2): a title-menu touch changes the displayed owner or
 *  selection only at the native Render boundary.
 *
 *  Native libroomofprey2.arm32:
 *   - MenuFrame_Render @0x63e24 consumes a stored point at its HEAD
 *     (@0x63e44 MainFrame_isTouchState -> @0x63fa4 MenuFrame_checkTouchPoint
 *     @0x63244), but the same call still runs MenuFrame_drawBack @0x639f8 and
 *     the six MAIN row sprites @0x63e60..@0x63f00: the activation frame still
 *     paints the root menu and the new owner (OptMenu / Help / QuitApp, opened
 *     via MenuFrame_selectMainMenu @0x6389c -> OptMenu_OnMsgOpen @0x46d60..
 *     @0x46e00, HelpMenu_OnMsgOpen @0x46148, QuitApp_OnMsgOpen @0x63350) first
 *     renders on the next timerCB.
 *   - QuitApp_Render @0x636c0 draws both choice rects/labels and GameMenu_
 *     drawCancel @0x4738c BEFORE it tests MainFrame_isTouchState @0x5bf60 and
 *     tails to QuitApp_checkTouchPoint @0x63138 (@0x63868..@0x63888), so the
 *     tap-consuming frame paints the OLD choice.
 *
 *  Drives the real host (?game=2 src/app.js) through its pointerdown router.
 */


const settle = () => new Promise((done) => setTimeout(done, 20));

const selRects = (plan) => (plan?.draws ?? plan?.audit ?? [])
  .filter((d) => d.kind === 'sel-rect')
  .map((d) => `${d.x},${d.y}:${d.selected ? 'SEL' : '-'}`);

/** MAIN row sprite actions in row order (the selected row starts a select-in
 *  motion: row0 = 0 when selected, 3 while unselected). */
const mainActions = (plan) => (plan?.draws ?? plan?.audit ?? [])
  .filter((d) => d.kind === 'sprite' && d.sprite === 'MAIN')
  .map((d) => d.action);

let sharedHost = null;
async function getSharedHost() {
  if (!sharedHost) sharedHost = await bootS08Host();
  return sharedHost;
}

test('S08-04: root MenuFrame keeps its six-row frame and QuitApp draws the pre-tap choice', { timeout: 120000 }, async () => {
  const host = await getSharedHost();
  const { dataset, key, pump, tap, titlePaint, overlayPaint } = host;
  await host.toTitleMenu();
  await host.menuTo(5); // title main-menu row 5 = Quit
  await pump(3);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');
  assert.deepEqual(mainActions(titlePaint()).slice(0, 1), [3], 'row 0 is unselected while row 5 is the cursor');

  // A root-menu MOVE is applied by MenuFrame_checkTouchPoint at the render
  // head, and the same call still draws the rows: the moved cursor is this
  // frame's picture (nothing is held back).
  const first = ROP2_MAIN_MENU_ROWS[0];
  tap(first.origin.x, first.origin.y);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2TitleSel, 'menu:0');
  assert.deepEqual(mainActions(titlePaint()).slice(0, 1), [0], 'the moved cursor is painted by the consuming frame');

  // Root Options row 1 (105, 164): MenuFrame_Render @0x63fa4 calls
  // MenuFrame_checkTouchPoint @0x63244 -> MenuFrame_selectMainMenu row 1
  // (@0x638e8..@0x638f8 -> OptMenu_OnMsgOpen(1,0) @0x46d60..@0x46e00, which
  // does not render), then branches at @0x63fa8 to @0x63e50, calls
  // MenuFrame_drawBack @0x63e60 and draws all six MAIN rows through @0x63f00.
  // OptMenu_Render @0x49110 first paints on the next scheduled timerCB.
  const optRow = ROP2_MAIN_MENU_ROWS[1];
  assert.deepEqual([optRow.origin.x, optRow.origin.y], [105, 164]);
  for (const pass of ['cold-art', 'warm-art']) {
    await host.menuTo(1);
    await pump(3);
    delete dataset().rop2TitlePaint;
    delete dataset().rop2OptOverlayPaint;

    tap(optRow.origin.x, optRow.origin.y);
    await settle();
    assert.notEqual(dataset().rop2OptOverlay, 'open', `${pass}: tap only latches at press time`);
    assert.equal(titlePaint(), null);
    assert.equal(overlayPaint(), null);
    assert.equal(dataset().rop2SoftkeyTap ?? '', '105,164:title:touch-pending');

    await pump(1);
    assert.equal(dataset().rop2OptOverlay, 'open',
      `${pass}: MenuFrame_selectMainMenu @0x638e8..@0x638f8 ran OptMenu_OnMsgOpen(1,0) @0x46d60`);
    assert.equal(titlePaint()?.kind, 'rop2-main-menu',
      `${pass}: MenuFrame_Render @0x63fa4->@0x63fa8->@0x63e50 still draws drawBack @0x63e60 + six MAIN rows @0x63ea8..@0x63f00`);
    assert.equal(mainActions(titlePaint()).length, 6);
    assert.equal(titlePaint()?.backdrop, null);
    assert.equal(titlePaint()?.cancel, null);
    assert.equal(overlayPaint(), null,
      `${pass}: OptMenu_OnMsgOpen @0x46d60..@0x46e00 does not render on the activation frame`);

    // Interleaved key between the activation frame and the first scheduled
    // Options Render: OptMenu_KeyPressed Down @0x479fc..@0x47a1c only calls
    // SM_StopSound @0x714f4 and tail-calls MenuFrame_keyUpDown @0x616e0
    // (MenuFrame_shiftRow @0x615d0 changes the row byte; no draw). The
    // overlay must stay unpainted until OptMenu_Render @0x49110 runs on the
    // next scheduled timerCB, and that first frame shows the moved cursor.
    delete dataset().rop2TitlePaint;
    delete dataset().rop2OptOverlayPaint;
    key('ArrowDown');
    await settle();
    assert.equal(overlayPaint(), null,
      `${pass}: OptMenu_KeyPressed Down draws nothing before the scheduled Render`);
    assert.equal(titlePaint(), null);

    await pump(1);
    assert.equal(overlayPaint()?.kind, 'rop2-opt-menu',
      `${pass}: OptMenu_Render @0x49110 first paints on the next scheduled timerCB`);
    assert.deepEqual(selRects(overlayPaint()), ['50,134:-', '43,154:SEL', '50,174:-', '50,194:-', '50,214:-', '50,234:-', '50,254:-', '50,274:-'],
      `${pass}: the first OptMenu_Render paints the row the interleaved Down selected`);
    assert.equal(titlePaint(), null);

    key('Escape');
    await host.waitFor((d) => d.rop2OptOverlay === 'closed' && d.rop2TitlePhase === 'menu', `${pass}: close Options`);
    await pump(1);
  }

  // Reviewer residual check: touch-activate Options, then Up+Enter before its
  // first scheduled Render (next frame is NetMenu state 4; OptMenu_Render has
  // still never run), then press CLR (NetMenu_clearKey @0x6c880 -> @0x6c8dc..
  // @0x6c8e4 -> OptMenu_OnMsgOpen(1,7) @0x46d60..@0x46e00). Zero drawImage
  // calls and null overlayPaint before the scheduled callback; the next
  // scheduled callback runs OptMenu_Render @0x49110 with row 7 (43,274:SEL).
  await host.menuTo(1);
  await pump(2);
  delete dataset().rop2TitlePaint;
  delete dataset().rop2OptOverlayPaint;
  tap(optRow.origin.x, optRow.origin.y);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2OptOverlay, 'open');
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');
  assert.equal(overlayPaint(), null);
  delete dataset().rop2TitlePaint;
  delete dataset().rop2OptOverlayPaint;
  key('ArrowUp');
  key('Enter');
  await settle();
  assert.equal(overlayPaint(), null, 'Up+Enter before first OptMenu_Render draws nothing');
  await pump(1);
  assert.equal(overlayPaint()?.kind, 'rop2-net-manage', 'scheduled NetMenu_Render @0x6b9e0 paints state 4');
  assert.notEqual(overlayPaint()?.cancel, null, 'state 4 paints GameMenu_drawCancel');
  delete dataset().rop2TitlePaint;
  delete dataset().rop2OptOverlayPaint;
  let clrDraws = 0;
  const origDraw = host.canvas.context2d.drawImage;
  host.canvas.context2d.drawImage = function countDraw(...args) {
    clrDraws += 1;
    return origDraw.apply(this, args);
  };
  try {
    key('Escape');
    await settle();
  } finally {
    host.canvas.context2d.drawImage = origDraw;
  }
  assert.equal(clrDraws, 0,
    'NetMenu_clearKey @0x6c880 -> OptMenu_OnMsgOpen(1,7) @0x46d60 emits zero drawImage calls before timerCB');
  assert.equal(overlayPaint(), null, 'beforeCallback.overlay stays null until scheduled OptMenu_Render');
  await pump(1);
  assert.equal(overlayPaint()?.kind, 'rop2-opt-menu', 'MainFrame_Render -> OptMenu_Render @0x49110 paints on timerCB');
  assert.deepEqual(selRects(overlayPaint()), [
    '50,134:-', '50,154:-', '50,174:-', '50,194:-',
    '50,214:-', '50,234:-', '50,254:-', '43,274:SEL',
  ], 'OptMenu_OnMsgOpen(1,7) selects row 7 (43,274,154,16)');
  key('Escape');
  await host.waitFor((d) => d.rop2OptOverlay === 'closed' && d.rop2TitlePhase === 'menu', 'close Options after NetMenu CLR');
  await pump(1);

  // Key-triggered OptMenu_OnMsgOpen(1,0) (@0x46d60..@0x46e00) also suppresses
  // immediate open/art-ready painting until the next scheduled callback.
  delete dataset().rop2OptOverlayPaint;
  key('Enter');
  await settle();
  assert.equal(dataset().rop2OptOverlay, 'open');
  assert.equal(overlayPaint(), null,
    'OptMenu_OnMsgOpen(1,0) @0x46d60..@0x46e00 does not paint before the next scheduled timerCB');
  await pump(1);
  assert.equal(overlayPaint()?.kind, 'rop2-opt-menu',
    'OptMenu_Render @0x49110 first paints on the next scheduled callback');
  key('Escape');
  await host.waitFor((d) => d.rop2OptOverlay === 'closed' && d.rop2TitlePhase === 'menu', 'close key-opened Options');
  await pump(1);

  await host.menuTo(5);
  await pump(3);

  const row = ROP2_MAIN_MENU_ROWS[5];
  tap(row.origin.x, row.origin.y);
  await settle();
  // The press only stored the point (MainFrame_setTouchPoint @0x5be18).
  assert.equal(dataset().rop2TitlePhase, 'menu', 'the tap does not open QuitApp at press time');
  assert.match(dataset().rop2SoftkeyTap ?? '', /title:touch-pending$/);

  await pump(1);
  assert.equal(dataset().rop2TitlePhase, 'quit', 'CheckTouchPoint ran on this frame');
  assert.equal(titlePaint()?.kind, 'rop2-main-menu',
    'MenuFrame_Render @0x63e24 still draws its six MAIN rows after the head consume (@0x63e60..@0x63f00)');

  await pump(2);
  assert.equal(titlePaint()?.kind, 'rop2-quit-app', 'the new owner first renders on the next frame');

  // QuitApp_OnMsgOpen seeds _isQuitGame = 0 (아니오). A tap on 예 only latches;
  // the drawing frame still shows 아니오 selected.
  tap(73, 251);
  await settle();
  assert.equal(dataset().rop2SoftkeyTap ?? '', '73,251:title:touch-pending');
  assert.equal(dataset().rop2TitleSel, 'quit:0', 'no state change before the owner Render');
  await pump(1);
  assert.deepEqual(selRects(titlePaint()), ['40,251:-', '134,251:SEL'],
    'QuitApp_Render draws the current choice before consuming the point at @0x63888');
  await pump(1);
  assert.deepEqual(selRects(titlePaint()), ['40,251:SEL', '134,251:-'],
    'the next Render paints the new choice');

  // Dismiss taps (QuitApp No @0x63138, QuitApp cancel @0x63160, StartMenu
  // cancel @0x73e7c) must paint the pre-dismiss sub-menu frame on the
  // tap-consuming Render — never a hybrid rop2-main-menu with sub-menu
  // backdrop/cancel — and first paint a clean rop2-main-menu on the next tick.
  tap(167, 251); // QuitApp 아니오: first tap moves cursor 1 -> 0
  await settle();
  await pump(1);
  assert.deepEqual(selRects(titlePaint()), ['40,251:SEL', '134,251:-'],
    'first No tap still draws 예 selected before tail consume');
  await pump(1);
  assert.deepEqual(selRects(titlePaint()), ['40,251:-', '134,251:SEL']);

  tap(167, 251); // QuitApp 아니오: second tap dismisses to MenuFrame
  await settle();
  await pump(1);
  assert.equal(dataset().rop2TitlePhase, 'menu', 'QuitApp_checkTouchPoint @0x63138 dismissed at the Render tail');
  assert.equal(titlePaint()?.kind, 'rop2-quit-app',
    'QuitApp_Render @0x636c0 still paints QuitApp on the dismiss tap frame (not hybrid rop2-main-menu)');
  assert.notEqual(titlePaint()?.backdrop, null);
  assert.notEqual(titlePaint()?.cancel, null, 'QuitApp_Render @0x63868 draws GameMenu_drawCancel');
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu', 'MenuFrame_Render @0x63e24 first paints on the next frame');
  assert.equal(titlePaint()?.backdrop, null, 'clean root menu has no sub-menu backdrop');
  assert.equal(titlePaint()?.cancel, null, 'clean root menu has no cancel corner');

  // Re-open QuitApp and dismiss via the cancel corner (190, 370).
  key('Enter');
  await host.waitFor((d) => d.rop2TitlePhase === 'quit' && titlePaint()?.kind === 'rop2-quit-app', 're-open QuitApp');
  tap(190, 370);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2TitlePhase, 'menu');
  assert.equal(titlePaint()?.kind, 'rop2-quit-app',
    'QuitApp cancel tap paints rop2-quit-app on the tap-consuming frame');
  assert.notEqual(titlePaint()?.cancel, null);
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');
  assert.equal(titlePaint()?.backdrop, null);
  assert.equal(titlePaint()?.cancel, null);

  // Open StartMenu and dismiss via the cancel corner (190, 370).
  await host.openStartMenu();
  await host.waitFor(() => titlePaint()?.kind === 'rop2-start-menu', 'StartMenu painted');
  tap(190, 370);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2TitlePhase, 'menu');
  assert.equal(titlePaint()?.kind, 'rop2-start-menu',
    'StartMenu_Render @0x73f68 paints rop2-start-menu before StartMenu_checkTouchPoint @0x73e54');
  assert.notEqual(titlePaint()?.backdrop, null);
  assert.notEqual(titlePaint()?.cancel, null, 'StartMenu_Render @0x74058 draws GameMenu_drawCancel');
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');
  assert.equal(titlePaint()?.backdrop, null);
  assert.equal(titlePaint()?.cancel, null);
});

test('S08-04: table-driven title owners defer every key, touch, CLR, and timer transition to scheduled Render before and after first Render', { timeout: 180000 }, async () => {
  const host = await getSharedHost();
  const { dataset, key, pump, tap, titlePaint, overlayPaint } = host;
  const collectionPaint = () => {
    try { return JSON.parse(dataset().rop2CollectionPaint ?? 'null'); } catch { return null; }
  };
  const auditTexts = (plan) => (plan?.audit ?? []).filter((d) => d.kind === 'text').map((d) => d.text);
  const selectedIndex = (plan) => (plan?.audit ?? []).filter((d) => d.kind === 'sel-rect').findIndex((d) => d.selected);
  const helpSelectedTab = (plan) => (plan?.audit ?? [])
    .filter((d) => d.kind === 'image' && d.bank === 'CMENU' && (d.child === 16 || d.child === 17))
    .findIndex((d) => d.child === 16);

  async function assertDeferredToScheduledRender(label, actionFn) {
    delete dataset().rop2TitlePaint;
    delete dataset().rop2OptOverlayPaint;
    delete dataset().rop2CollectionPaint;
    const ctx2d = host.canvas.context2d;
    const origDrawImage = ctx2d.drawImage;
    const origFillRect = ctx2d.fillRect;
    let drawImageCalls = 0;
    let fillRectCalls = 0;
    ctx2d.drawImage = function countDrawImage(...args) {
      drawImageCalls += 1;
      return origDrawImage.apply(this, args);
    };
    ctx2d.fillRect = function countFillRect(...args) {
      fillRectCalls += 1;
      return origFillRect.apply(this, args);
    };
    try {
      await actionFn();
      await settle();
    } finally {
      ctx2d.drawImage = origDrawImage;
      ctx2d.fillRect = origFillRect;
    }
    assert.equal(drawImageCalls, 0, `${label}: zero unscheduled drawImage calls before timerCB`);
    assert.equal(fillRectCalls, 0, `${label}: zero unscheduled fillRect calls before timerCB`);
    assert.equal(dataset().rop2TitlePaint ?? null, null, `${label}: rop2TitlePaint stays null until scheduled Render`);
    assert.equal(dataset().rop2OptOverlayPaint ?? null, null, `${label}: rop2OptOverlayPaint stays null until scheduled Render`);
    assert.equal(dataset().rop2CollectionPaint ?? null, null, `${label}: rop2CollectionPaint stays null until scheduled Render`);
  }

  /** Table of every title-side owner & host caller across keys, touch, CLR, and
   *  timer, exercised both BEFORE and AFTER the owner's first scheduled Render. */
  const CALLER_TABLE = [
    {
      id: 'optmenu-keys-cycle-clr',
      callers: [
        'openRoP2TitleOptions',
        'rop2TitleOptionsKey',
        'cycleRoP2TitleOption',
        'closeRoP2TitleOptions',
        'paintRoP2TitleOptions',
      ],
      nativeRef: 'OptMenu_OnMsgOpen @0x46d60, OptMenu_KeyPressed @0x47804, OptMenu_keyLR @0x46970, MenuFrame_OnMsgOpen @0x63bb0, OptMenu_Render @0x49110',
      async run() {
        for (const timing of ['before-first-render', 'after-first-render']) {
          await host.menuTo(1);
          await pump(1);
          await assertDeferredToScheduledRender(`${timing}: openRoP2TitleOptions key`, () => key('Enter'));
          if (timing === 'after-first-render') {
            await pump(1);
            assert.equal(overlayPaint()?.kind, 'rop2-opt-menu');
          }
          await assertDeferredToScheduledRender(`${timing}: rop2TitleOptionsKey ArrowDown`, () => key('ArrowDown'));
          await assertDeferredToScheduledRender(`${timing}: cycleRoP2TitleOption ArrowRight`, () => key('ArrowRight'));
          await pump(1);
          assert.equal(overlayPaint()?.kind, 'rop2-opt-menu');
          assert.equal(selRects(overlayPaint())[1], '43,154:SEL', `${timing}: row 1 painted on scheduled OptMenu_Render`);
          await assertDeferredToScheduledRender(`${timing}: closeRoP2TitleOptions CLR`, () => key('Escape'));
          await pump(1);
          assert.equal(titlePaint()?.kind, 'rop2-main-menu', `${timing}: MenuFrame_Render @0x63e24 paints on next timerCB`);
          assert.equal(overlayPaint(), null);
        }
      },
    },
    {
      id: 'optmenu-touch-move-cycle-open-net4-and-cancel',
      callers: [
        'rop2PreGameTouchFrameHead({ renderTail: true })',
        'rop2TitleOptionsTap',
        'cycleRoP2TitleOption',
        'closeRoP2TitleOptions',
      ],
      nativeRef: 'OptMenu_Render @0x49110 -> @0x4957c OptMenu_checkTouchPoint @0x474cc',
      async run() {
        await host.openTitleOptions();
        await pump(1);
        assert.equal(selRects(overlayPaint())[0], '43,134:SEL');

        // Row move tap: consuming OptMenu_Render draws pre-tap row 0, moves to row 2 at tail.
        const row2Y = ROP2_OPTMENU.y0 + 2 * ROP2_OPTMENU.step + 4;
        await assertDeferredToScheduledRender('OptMenu tap row 2', () => tap(120, row2Y));
        await pump(1);
        assert.equal(selRects(overlayPaint())[0], '43,134:SEL', 'consuming frame draws pre-tap row 0');
        await pump(1);
        assert.equal(selRects(overlayPaint())[2], '43,174:SEL', 'next Render draws row 2');

        // Move back to row 0, then tap right arrow to cycle sound toggle.
        await assertDeferredToScheduledRender('OptMenu tap row 0', () => tap(120, ROP2_OPTMENU.y0 + 4));
        await pump(2);
        assert.equal(selRects(overlayPaint())[0], '43,134:SEL');
        await assertDeferredToScheduledRender(
          'OptMenu tap right arrow (cycleRoP2TitleOption)',
          () => tap(ROP2_OPTMENU.zones.arrowRight.x + 4, ROP2_OPTMENU.y0 + 4),
        );
        await pump(2);
        assert.equal(overlayPaint()?.kind, 'rop2-opt-menu');

        // Two-tap row 7 -> NetMenu state 4 at OptMenu_Render tail.
        const row7Y = ROP2_OPTMENU.y0 + 7 * ROP2_OPTMENU.step + 4;
        await assertDeferredToScheduledRender('OptMenu first tap row 7', () => tap(120, row7Y));
        await pump(2);
        assert.equal(selRects(overlayPaint())[7], '43,274:SEL');
        await assertDeferredToScheduledRender('OptMenu second tap row 7 -> NetMenu state 4', () => tap(120, row7Y));
        await pump(1);
        assert.equal(overlayPaint()?.kind, 'rop2-opt-menu', 'activation tap still draws OptMenu_Render before tail consume');
        await pump(1);
        assert.equal(overlayPaint()?.kind, 'rop2-net-manage', 'NetMenu_Render state 4 paints on next timerCB');
        assert.notEqual(overlayPaint()?.cancel, null, 'state 4 paints cancel corner');

        // CLR after first OptMenu_Render returns to OptMenu row 7 without unscheduled paint.
        await assertDeferredToScheduledRender('NetMenu state 4 CLR after first Render', () => key('Escape'));
        await pump(1);
        assert.equal(overlayPaint()?.kind, 'rop2-opt-menu');
        assert.equal(selRects(overlayPaint())[7], '43,274:SEL');

        // Cancel corner tap on OptMenu closes at OptMenu_Render tail.
        await assertDeferredToScheduledRender('OptMenu cancel tap', () => tap(190, 370));
        await pump(1);
        assert.equal(overlayPaint()?.kind, 'rop2-opt-menu', 'cancel tap frame still draws OptMenu_Render');
        assert.equal(dataset().rop2OptOverlay, 'closed');
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
      },
    },
    {
      id: 'netmanage-states-4-6-20-24-23-before-and-after-first-render',
      callers: [
        'applyRoP2TitleNetManage',
        'rop2TitleOptionsKey',
        'rop2TitleOptionsTap',
        'netManageFrame',
      ],
      nativeRef: 'NetMenu_Render @0x6b9e0, NetMenu_clearKey @0x6c858, NetMenu_KeyPressed @0x6cc3c, Network_CheckConnTime @0x6978c',
      async run() {
        // Before first OptMenu_Render: touch-open Options -> Up+Enter+Enter (state 6) -> CLR exit-root.
        const optRow = ROP2_MAIN_MENU_ROWS[1];
        await host.menuTo(1);
        await pump(1);
        await assertDeferredToScheduledRender('MenuFrame touch Options', () => tap(optRow.origin.x, optRow.origin.y));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
        assert.equal(overlayPaint(), null);
        await assertDeferredToScheduledRender('Up+Enter+Enter -> NetMenu state 6 before first OptMenu_Render', () => {
          key('ArrowUp');
          key('Enter');
          key('Enter');
        });
        await pump(1);
        assert.equal(overlayPaint()?.kind, 'rop2-net-manage');
        assert.notEqual(overlayPaint()?.cancel, null, 'state 6 paints cancel corner');
        await assertDeferredToScheduledRender('NetMenu state 6 CLR exit-root', () => key('Escape'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
        assert.equal(dataset().rop2TitleSel, 'menu:0');

        // After first OptMenu_Render: touch through 4 -> 6 -> 20 -> 24 -> timer 23 -> tap OK exit-root.
        await host.openTitleOptions();
        await pump(1);
        await assertDeferredToScheduledRender('Up+Enter -> NetMenu state 4', () => {
          key('ArrowUp');
          key('Enter');
        });
        await pump(1);
        const state4Texts = auditTexts(overlayPaint());
        assert.ok(state4Texts.length > 0);
        assert.notEqual(overlayPaint()?.cancel, null);

        await assertDeferredToScheduledRender('NetMenu state 4 tap -> state 6', () => tap(120, 200));
        await pump(1);
        assert.deepEqual(auditTexts(overlayPaint()), state4Texts, 'NetMenu_Render draws state 4 before tail checkTouchPoint');
        await pump(1);
        const state6Texts = auditTexts(overlayPaint());
        assert.notDeepEqual(state6Texts, state4Texts, 'next Render draws state 6');

        await assertDeferredToScheduledRender('NetMenu state 6 tap -> state 20', () => tap(120, 200));
        await pump(1);
        assert.deepEqual(auditTexts(overlayPaint()), state6Texts, 'NetMenu_Render draws state 6 before tail consume');
        await pump(1);
        assert.equal(selRects(overlayPaint()).length, 2, 'next Render draws state 20 Yes/No');
        assert.equal(overlayPaint()?.cancel, null, 'state 20 omits cancel corner');

        // State 20 cursor defaults to 0 (아니오 at right zone 132..198, y 289..305).
        await assertDeferredToScheduledRender('NetMenu state 20 tap No -> state 24', () => tap(150, 295));
        await pump(1);
        assert.equal(selRects(overlayPaint()).length, 2, 'NetMenu_Render draws state 20 before tail consume');
        await pump(1);
        assert.equal(overlayPaint()?.kind, 'rop2-net-sms-connecting');

        for (let i = 0; i < 320 && overlayPaint()?.kind !== 'rop2-net-manage'; i += 1) {
          await pump(1);
        }
        assert.equal(overlayPaint()?.kind, 'rop2-net-manage');
        assert.deepEqual(auditTexts(overlayPaint()), ['네트워크 접속에 실패하였습니다.', 'OK']);

        await assertDeferredToScheduledRender('NetMenu state 23 tap OK -> exit-root', () => tap(120, 295));
        await pump(1);
        assert.deepEqual(auditTexts(overlayPaint()), ['네트워크 접속에 실패하였습니다.', 'OK'],
          'NetMenu_Render draws state 23 before tail exit-root');
        assert.equal(dataset().rop2OptOverlay, 'closed');
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
        assert.equal(dataset().rop2TitleSel, 'menu:0');
      },
    },
    {
      id: 'menuframe-root-key-touch-clr',
      callers: ['rop2Host.title.handleKey', 'rop2Host.title.handlePointer', 'rop2Host.title.paint'],
      nativeRef: 'MenuFrame_KeyPressed @0x63fd0, MenuFrame_Render @0x63e24',
      async run() {
        await host.menuTo(0);
        await pump(1);
        await assertDeferredToScheduledRender('MenuFrame ArrowDown', () => key('ArrowDown'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
        assert.equal(dataset().rop2TitleSel, 'menu:1');

        await assertDeferredToScheduledRender('MenuFrame CLR swallowed', () => key('Escape'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
        assert.equal(dataset().rop2TitleSel, 'menu:1');

        const helpRow = ROP2_MAIN_MENU_ROWS[2];
        await assertDeferredToScheduledRender('MenuFrame tap move row 2', () => tap(helpRow.origin.x, helpRow.origin.y));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
        assert.equal(dataset().rop2TitleSel, 'menu:2');
      },
    },
    {
      id: 'helpmenu-key-touch-clr-before-and-after-first-render',
      callers: ['rop2Host.title (phase=help)'],
      nativeRef: 'HelpMenu_OnMsgOpen @0x46148, HelpMenu_KeyPressed @0x46370, HelpMenu_Render @0x485d8 -> @0x4876c HelpMenu_checkTouchPoint @0x45fc4',
      async run() {
        await host.menuTo(2);
        await pump(1);
        await assertDeferredToScheduledRender('Help open+Right+CLR before first Render', () => {
          key('Enter');
          key('ArrowRight');
          key('Escape');
        });
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');

        await assertDeferredToScheduledRender('Help open key', () => key('Enter'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-title-help');
        assert.equal(helpSelectedTab(titlePaint()), 0);

        await assertDeferredToScheduledRender('Help ArrowRight after first Render', () => key('ArrowRight'));
        await pump(1);
        assert.equal(helpSelectedTab(titlePaint()), 1);

        const tab2X = ROP2_HELPMENU.tabs.x0 + 2 * ROP2_HELPMENU.tabs.step + 2;
        const tabY = ROP2_HELPMENU.tabs.y + 4;
        await assertDeferredToScheduledRender('Help tap tab 2', () => tap(tab2X, tabY));
        await pump(1);
        assert.equal(helpSelectedTab(titlePaint()), 1, 'HelpMenu_Render draws section 1 before tail checkTouchPoint');
        await pump(1);
        assert.equal(helpSelectedTab(titlePaint()), 2);

        await assertDeferredToScheduledRender('Help tap cancel', () => tap(190, 370));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-title-help', 'HelpMenu_Render draws before tail cancel');
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
      },
    },
    {
      id: 'netmenu-ranking-and-cash-key-touch-clr-before-and-after-first-render',
      callers: ['rop2Host.title (phase=net, phase=cash)'],
      nativeRef: 'NetMenu_KeyPressed @0x6ce54, NetMenu_Render @0x6b9e0 -> @0x6bca0 NetMenu_checkTouchPoint @0x6a368',
      async run() {
        // Ranking (MenuFrame row 3)
        await host.menuTo(3);
        await pump(1);
        await assertDeferredToScheduledRender('Net ranking open+Left+CLR before first Render', () => {
          key('Enter');
          key('ArrowLeft');
          key('Escape');
        });
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');

        await assertDeferredToScheduledRender('Net ranking open', () => key('Enter'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-net-popup');
        await assertDeferredToScheduledRender('Net ranking ArrowLeft', () => key('ArrowLeft'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-net-popup');
        await assertDeferredToScheduledRender('Net ranking tap cancel', () => tap(190, 370));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-net-popup', 'NetMenu_Render draws before tail cancel');
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');

        // Cash shop (MenuFrame row 4)
        await host.menuTo(4);
        await pump(1);
        await assertDeferredToScheduledRender('Cash shop open+Down+CLR before first Render', () => {
          key('Enter');
          key('ArrowDown');
          key('Escape');
        });
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');

        await assertDeferredToScheduledRender('Cash shop open', () => key('Enter'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-cash-shop');
        await assertDeferredToScheduledRender('Cash shop ArrowDown', () => key('ArrowDown'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-cash-shop');
        assert.equal(dataset().rop2TitleSel, 'cash:30,1');
        await assertDeferredToScheduledRender('Cash shop tap cancel', () => tap(190, 370));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-cash-shop', 'NetMenu_Render draws cash shop before tail cancel');
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
      },
    },
    {
      id: 'quitapp-key-touch-clr-before-and-after-first-render',
      callers: ['rop2Host.title (phase=quit)'],
      nativeRef: 'QuitApp_OnMsgOpen @0x63350, QuitApp_KeyPressed @0x63390, QuitApp_Render @0x636c0 -> @0x63888 QuitApp_checkTouchPoint @0x63138',
      async run() {
        await host.menuTo(5);
        await pump(1);
        await assertDeferredToScheduledRender('QuitApp open+Left+CLR before first Render', () => {
          key('Enter');
          key('ArrowLeft');
          key('Escape');
        });
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');

        await assertDeferredToScheduledRender('QuitApp open', () => key('Enter'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-quit-app');
        await assertDeferredToScheduledRender('QuitApp ArrowLeft', () => key('ArrowLeft'));
        await pump(1);
        assert.deepEqual(selRects(titlePaint()), ['40,251:SEL', '134,251:-']);
        await assertDeferredToScheduledRender('QuitApp CLR', () => key('Escape'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
      },
    },
    {
      id: 'saved-run-netmanage-5-7-startmenu-newgame-resreq',
      callers: [
        'applyRoP2TitleNetManage (states 5, 7)',
        'rop2Host.title (phase=start, confirm, resreq)',
      ],
      nativeRef: 'StartMenu_Render @0x73f68, NewGame_Render @0x75650, ResReQ_Render @0x74a34, NetMenu states 5/7 @0x6cfd8',
      async run() {
        host.store.set('roomofprey2.save.at', JSON.stringify({
          format: 'roomofprey2-native-save-v1',
          savedAtMs: 1,
          at: '00'.repeat(RUN_SAVE_BYTES),
          ia: '00'.repeat(ITEM_SAVE_BYTES),
        }));

        // Saved-run NetManage: state 4 -> 5 -> 7 -> No (4) -> double CLR (Options -> MenuFrame).
        await host.openTitleOptions();
        await pump(1);
        await assertDeferredToScheduledRender('NetManage 4 -> 5 with run save', () => {
          key('ArrowUp');
          key('Enter');
          key('Enter');
        });
        await pump(1);
        assert.deepEqual(selRects(overlayPaint()), ['42,289:SEL', '132,289:-'], 'state 5 opens with Yes selected');
        await assertDeferredToScheduledRender('NetManage 5 Yes -> 7', () => key('Enter'));
        await pump(1);
        assert.deepEqual(selRects(overlayPaint()), ['42,289:-', '132,289:SEL'], 'state 7 opens with No selected');
        await assertDeferredToScheduledRender('NetManage 7 No -> 4', () => key('Enter'));
        await pump(1);
        assert.notEqual(overlayPaint()?.cancel, null, 'state 4 paints cancel corner');
        await assertDeferredToScheduledRender('NetManage 4 CLR + OptMenu CLR back-to-back', () => {
          key('Escape');
          key('Escape');
        });
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
        assert.equal(overlayPaint(), null);

        // StartMenu before & after first Render
        await host.menuTo(0);
        await pump(1);
        await assertDeferredToScheduledRender('StartMenu open+Down+CLR before first Render', () => {
          key('Enter');
          key('ArrowDown');
          key('Escape');
        });
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');

        await assertDeferredToScheduledRender('StartMenu open', () => key('Enter'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-start-menu');
        assert.equal(dataset().rop2TitleSel, 'start:1', 'saved run defaults StartMenu to row 1');

        await assertDeferredToScheduledRender(
          'StartMenu tap row 0',
          () => tap(120, ROP2_START_MENU.rowYs[0] + 4),
        );
        await pump(1);
        assert.equal(selectedIndex(titlePaint()), 1, 'StartMenu_Render draws pre-tap row 1 before tail consume');
        await pump(1);
        assert.equal(selectedIndex(titlePaint()), 0);

        // NewGame confirm before & after first Render
        await assertDeferredToScheduledRender('NewGame confirm open+Left+CLR before first Render', () => {
          key('Enter');
          key('ArrowLeft');
          key('Escape');
        });
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-start-menu');

        await assertDeferredToScheduledRender('NewGame confirm open', () => key('Enter'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-confirm');
        await assertDeferredToScheduledRender(
          'NewGame confirm tap Yes move',
          () => tap(ROP2_CONFIRM_POPUP.rows.entry0x + 8, ROP2_CONFIRM_POPUP.rows.y + 4),
        );
        await pump(1);
        assert.equal(selectedIndex(titlePaint()), 1, 'NewGame_Render draws pre-tap choice before tail consume');
        await pump(1);
        assert.equal(selectedIndex(titlePaint()), 0);
        await assertDeferredToScheduledRender('NewGame confirm tap cancel', () => tap(190, 370));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-confirm', 'NewGame_Render draws before tail cancel');
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-start-menu');

        // ResReQ before & after first Render
        await host.subMenuTo('start', 2);
        await assertDeferredToScheduledRender('Restart confirm open', () => key('Enter'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-confirm');
        await assertDeferredToScheduledRender('Confirm Yes -> ResReQ + Left + CLR before first ResReQ_Render', () => {
          key('ArrowLeft');
          key('Enter');
          key('ArrowLeft');
          key('Escape');
        });
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-start-menu');

        await assertDeferredToScheduledRender('Re-open Restart -> ResReQ', () => {
          key('Enter');
          key('ArrowLeft');
          key('Enter');
        });
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-resreq');
        await assertDeferredToScheduledRender('ResReQ ArrowLeft', () => key('ArrowLeft'));
        await pump(1);
        assert.deepEqual(selRects(titlePaint()), ['42,289:SEL', '132,289:-']);
        await assertDeferredToScheduledRender('ResReQ tap cancel', () => tap(190, 370));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-resreq', 'ResReQ_Render draws before tail cancel');
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-start-menu');
      },
    },
    {
      id: 'collection-hub-touch-activation-and-render-tail',
      callers: [
        'rop2Host.title (StartMenu -> CollectionHub)',
        'rop2CollectionHub.handleKey',
        'rop2CollectionHub.handlePointer',
        'rop2CollectionHub.paint',
      ],
      nativeRef: 'StartMenu_Render @0x73f68 -> @0x74080 StartMenu_checkTouchPoint @0x73e54 -> Collection_OnMsgOpen @0x735b0, Collection_Render @0x744c0 -> @0x7472c Collection_checkTouchPoint @0x73ba4',
      async run() {
        await host.subMenuTo('start', 3);
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-start-menu');

        await assertDeferredToScheduledRender(
          'StartMenu tap row 3 (Collection)',
          () => tap(120, ROP2_START_MENU.rowYs[3] + 4),
        );
        await pump(1);
        assert.equal(dataset().rop2CollectionView, 'main', 'Collection_OnMsgOpen ran at StartMenu_Render tail');
        assert.equal(titlePaint()?.kind, 'rop2-start-menu',
          'StartMenu_Render @0x73f68 paints StartMenu on the activation frame');
        assert.equal(collectionPaint(), null,
          'Collection_OnMsgOpen @0x735b0 does not paint on the StartMenu activation frame');

        const collectionRowWidths = () => (collectionPaint()?.rects ?? [])
          .filter((r) => r.h === 16)
          .map((r) => r.w);

        // Interleaved key before first Collection_Render
        await assertDeferredToScheduledRender('Collection ArrowDown before first Render', () => key('ArrowDown'));
        await pump(1);
        assert.equal(collectionPaint()?.kind, 'rop2-collection');
        assert.equal(collectionPaint()?.view, 'main');
        assert.deepEqual(collectionRowWidths(), [132, 144, 132], 'first Collection_Render paints moved row 1 selected');

        // Touch move to row 0: consuming Collection_Render draws row 1, next draws row 0.
        const mainRow0Y = ROP2_COLLECTION_MAIN.rowYs[0] + 4;
        await assertDeferredToScheduledRender('Collection tap row 0 move', () => tap(120, mainRow0Y));
        await pump(1);
        assert.deepEqual(collectionRowWidths(), [132, 144, 132], 'Collection_Render draws pre-tap row 1 before tail consume');
        await pump(1);
        assert.deepEqual(collectionRowWidths(), [144, 132, 132], 'next Collection_Render draws row 0 selected');

        // Touch activate row 0 -> EndMenu: consuming frame draws main, next draws endmenu.
        await assertDeferredToScheduledRender('Collection tap row 0 activate EndMenu', () => tap(120, mainRow0Y));
        await pump(1);
        assert.equal(collectionPaint()?.view, 'main', 'Collection_Render draws main before tail activate');
        assert.equal(dataset().rop2CollectionView, 'endmenu');
        await pump(1);
        assert.match(dataset().rop2CollectionPaint ?? '', /"view":"endmenu"/);

        // CLR from EndMenu -> main without immediate paint.
        await assertDeferredToScheduledRender('EndMenu CLR -> Collection main', () => key('Escape'));
        await pump(1);
        assert.equal(collectionPaint()?.view, 'main');

        // Cancel tap from Collection main -> StartMenu: consuming frame draws Collection main, next draws StartMenu.
        await assertDeferredToScheduledRender('Collection main tap cancel -> StartMenu', () => tap(190, 370));
        await pump(1);
        assert.equal(collectionPaint()?.view, 'main', 'Collection_Render draws main before tail cancel');
        assert.equal(titlePaint(), null, 'StartMenu_OnMsgOpen does not paint on Collection cancel frame');
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-start-menu');

        await assertDeferredToScheduledRender('StartMenu CLR -> MenuFrame', () => key('Escape'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
      },
    },
    {
      id: 'ingame-quittomenu-and-netmanage-handoff-to-menuframe',
      callers: [
        'executeRoP2MenuIntent (quitToMenu)',
        'executeRoP2MenuIntent (netmanageHandoff)',
        'renderRoP2MenuFrame (!rop2GameStarted guard)',
      ],
      nativeRef: 'QuitGame_KeyPressed @0x46354 -> LoadFrame_setLoadWhat(5) @0x5b598, NetMenu_clearKey @0x6c8fc -> MenuFrame_OnMsgOpen(1) @0x63bb0',
      async run() {
        const seedVisitedRoom2 = () => {
          const rec = decodeRunSave(new Uint8Array(RUN_SAVE_BYTES));
          rec.mapId = 2;
          rec.eventBytes = new Uint8Array(rec.eventBytes.length).fill(0xff);
          const hex = Array.from(encodeRunSave(rec), (b) => b.toString(16).padStart(2, '0')).join('');
          host.store.set('roomofprey2.save.at', JSON.stringify({
            format: 'roomofprey2-native-save-v1',
            savedAtMs: 1,
            at: hex,
            ia: '00'.repeat(ITEM_SAVE_BYTES),
          }));
        };

        // 1. Continue into idle room 2 -> GameMenu -> SYS -> 게임종료 -> 예 (quitToMenu).
        seedVisitedRoom2();
        await host.openStartMenu();
        await host.subMenuTo('start', 1);
        key('Enter');
        await pump(1);
        key('Enter'); // confirm Continue (default 예)
        await host.waitFor((d) => d.rop2State === 'idle', 'continue room 2 idle');
        // S05-08: GameFrame_extern_init @0x42938/@0x429cc starts _iKeyCode at 0 (not -9999);
        // the first scheduled GameFrame_Process / KeyProc (@0x44d3c -> @0x44f3c) spends it.
        await pump(1);

        key('Escape'); // openRoP2NativeMenu
        await host.waitFor((d) => d.rop2Menu === 'open', 'in-game GameMenu open');
        key('ArrowLeft'); // overview cursor -> tab 5 (SYS)
        await pump(1);
        key('Enter'); // install SYS leaf
        await pump(1);
        key('ArrowDown');
        key('ArrowDown');
        key('ArrowDown'); // row 3 = 게임종료
        await pump(1);
        key('Enter'); // QuitGame Yes/No confirm (default 아니오)
        await pump(1);
        key('ArrowRight'); // toggle -> 예
        await pump(1);

        await assertDeferredToScheduledRender('in-game quitToMenu Yes', () => key('Enter'));
        assert.equal(dataset().rop2State, 'title');
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu', 'MenuFrame_Render @0x63e24 first paints on scheduled timerCB');

        // 2. Continue into idle room 2 -> GameMenu -> Options (tab 4) -> row 7 -> NetMenu state 4 -> state 6 -> CLR (netmanageHandoff).
        seedVisitedRoom2();
        await host.openStartMenu();
        await host.subMenuTo('start', 1);
        key('Enter');
        await pump(1);
        key('Enter');
        await host.waitFor((d) => d.rop2State === 'idle', 'continue room 2 idle (netmanageHandoff)');

        host.store.delete('roomofprey2.save.at'); // absent KG/run save so state 4 OK enters state 6
        key('Escape');
        await host.waitFor((d) => d.rop2Menu === 'open', 'in-game GameMenu open (Options)');
        key('ArrowLeft');
        key('ArrowLeft'); // overview cursor -> tab 4 (Options)
        await pump(1);
        key('Enter'); // install Options leaf
        await pump(1);
        key('ArrowUp'); // wrap to row 7 (게임데이터관리)
        await pump(1);
        key('Enter'); // NetMenu state 4
        await pump(1);
        key('Enter'); // NetMenu state 4 -> state 6
        await pump(1);

        await assertDeferredToScheduledRender('in-game netmanageHandoff state 6 CLR', () => key('Escape'));
        assert.equal(dataset().rop2State, 'title');
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu', 'MenuFrame_Render @0x63e24 first paints on scheduled timerCB');
        assert.equal(dataset().rop2TitleSel, 'menu:0');
      },
    },
  ];

  for (const entry of CALLER_TABLE) {
    await entry.run();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s08-r5-01-nosave-notice-clr-options.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s08-r5-01-nosave-notice-clr-options", async () => {
/**
 * Surface S08 Round 5 — S08-01 (original bug reproduced):
 *   Leaving the no-save game-data management notice (NetMenu state 6 CLR) exits
 *   straight to MenuFrame_OnMsgOpen(1) without calling OptMenu_ifChangeThenSave,
 *   keeping any edited option in live RAM only while "sob" retains the old value
 *   across application relaunch.
 *
 * Native ARM32 (libroomofprey2.arm32):
 *   - OptMenu_KeyPressed @0x47804:
 *       - In-game tab switch @0x4797c and ordinary CLR (-16) @0x4799c call
 *         OptMenu_ifChangeThenSave @0x46724.
 *       - Row-7 (게임데이터관리) OK @0x47a28..0x47a4c sets _bMenuSubOpen = 1,
 *         calls SM_ReleaseMenuSnd @0x71264, and tail-calls
 *         NetMenu_OnStateMsgOpen(1, 4) @0x6c934 without OptMenu_ifChangeThenSave.
 *   - NetMenu_select @0x6ca30:
 *       - State 4 @0x6ca8c..0x6ca94 calls GameData_isExistKGData @0x40cd0 and
 *         branches on r0 == 0 to @0x6cbf4 -> ChangeNetState(6) @0x6a8f0.
 *       - State 6 @0x6cac4..0x6caf0 calls DSP_Close(0, 1) @0x32560 and
 *         NetMenu_FreeRes @0x6c660; when signed _iDidAgreeSmsCnt > 2 it tail-calls
 *         MenuFrame_OnMsgOpen(1) @0x63bb0 at @0x6caf0 with no sob write.
 *   - NetMenu_clearKey @0x6c858:
 *       - State 6 jump entry @0x6c888 -> @0x6c900..0x6c918 runs DSP_Close(0, 1)
 *         @0x32560, NetMenu_FreeRes @0x6c660, and tail-calls
 *         MenuFrame_OnMsgOpen(1) @0x63bb0 without OptMenu_ifChangeThenSave or
 *         OptMenu_saveFile.
 *       - State 4 jump entry @0x6c880 -> @0x6c8dc..0x6c8ec reopens
 *         OptMenu_OnMsgOpen(1, 7) @0x46d60 (governed in port by Approved ROP2-B03).
 *   - NetMenu_KeyPressed @0x6cc3c:
 *       - State 23 OK @0x6ce3c..0x6ce54 -> @0x6d118..0x6d12c increments
 *         _iDidAgreeSmsCnt and calls OptMenu_saveFile @0x46690 at @0x6ce44 before
 *         MenuFrame_OnMsgOpen(1) @0x63bb0.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const APP_URL = pathToFileURL(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js')).href;
const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/content.json'), 'utf8'));
const skt = (id) => content.textBanks['t/T_SKT'].entries[id] ?? '';
const mainm = (id) => content.textBanks['t/T_MAINM'].entries[id] ?? '';
const sys = (id) => content.textBanks['t/T_SYS'].entries[id] ?? '';
const ON_TEXT = sys(10);
const OFF_TEXT = sys(11);

function paintedOptRowValue(paint, row) {
  const rowTexts = (paint?.audit ?? []).filter((op) => op.kind === 'text' && op.y === 138 + 20 * row);
  return rowTexts.at(-1)?.text ?? null;
}

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const branchTarget = (buf, va) => {
  let off = buf.readUInt32LE(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

function readSobRecord(store) {
  const raw = store.get(`${ROP2_PACK.storage.savePrefix}sob`);
  assert.ok(raw, 'roomofprey2.save.sob exists');
  const env = JSON.parse(raw);
  const bytes = Uint8Array.from(env.sob.match(/../g), (hh) => Number.parseInt(hh, 16));
  return { hex: env.sob, decoded: decodeOptionSave(bytes) };
}

function relaunchAndReadTitleOptions(seedEntries) {
  const script = `
    import fs from 'node:fs';
    import path from 'node:path';
    const root = ${JSON.stringify(ROOT)};
    const appUrl = ${JSON.stringify(APP_URL)};
    const seed = new Map(${JSON.stringify(seedEntries)});
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/assets2/manifest.json'), 'utf8'));
    const imageDims = new Map(manifest.images.map((img) => [img.src, [img.width, img.height]]));
    const dimsFor = (src) => {
      if (imageDims.has(src)) return imageDims.get(src);
      for (const [k, d] of imageDims) {
        if (String(src).endsWith(k) || String(k).endsWith(String(src))) return d;
      }
      return [8, 8];
    };
    class FakeContext {
      save() {} restore() {} beginPath() {} rect() {} clip() {} translate() {} scale() {} arc() {}
      fill() {} strokeRect() {} fillRect() {} drawImage() {} fillText() {} putImageData() {}
      getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
      createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
    }
    class FakeElement {
      constructor(id) {
        this.id = id; this.children = []; this.listeners = new Map(); this.hidden = false;
        this.disabled = false; this.textContent = ''; this.innerHTML = ''; this.parentNode = null; this.dataset = {};
      }
      setAttribute() {} getAttribute() { return null; }
      append(...nodes) { for (const n of nodes) { if (n != null) { n.parentNode = this; this.children.push(n); } } }
      addEventListener(kind, fn) {
        if (!this.listeners.has(kind)) this.listeners.set(kind, []);
        this.listeners.get(kind).push(fn);
      }
      getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
    }
    class FakeCanvas extends FakeElement {
      constructor() {
        super('game'); this.width = 240; this.height = 400;
        this.context2d = new FakeContext(); this.context2d.canvas = this;
      }
      getContext() { return this.context2d; }
    }
    const elements = new Map();
    const canvas = new FakeCanvas();
    const docListeners = new Map();
    const rafCallbacks = [];
    globalThis.location = { search: '?game=2', href: 'http://127.0.0.1/?game=2' };
    globalThis.document = {
      getElementById: (id) => {
        if (id === 'game') return canvas;
        if (!elements.has(id)) {
          const el = new FakeElement(id);
          el.hidden = id === 'rop2-notebook-panel';
          elements.set(id, el);
        }
        return elements.get(id);
      },
      createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
      createTextNode: (text) => ({ text, parentNode: null }),
      addEventListener: (kind, fn) => {
        if (!docListeners.has(kind)) docListeners.set(kind, []);
        docListeners.get(kind).push(fn);
      },
      hidden: false,
      querySelector: () => null,
      exitFullscreen: () => Promise.resolve(),
      fullscreenElement: null,
      documentElement: { requestFullscreen: () => Promise.resolve(), dataset: {}, setAttribute() {} },
    };
    globalThis.window = { addEventListener: () => {} };
    globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
    globalThis.localStorage = {
      getItem: (k) => (seed.has(k) ? seed.get(k) : null),
      setItem: (k, v) => { seed.set(k, String(v)); },
      removeItem: (k) => { seed.delete(k); },
    };
    globalThis.fetch = async (url) => {
      const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
      const local = path.join(root, 'public', pathname.replace(/^\\/+/, ''));
      let data;
      try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
      return {
        ok: true, status: 200,
        json: async () => JSON.parse(data.toString('utf-8')),
        arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
      };
    };
    globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
    globalThis.Image = class {
      constructor() { this.width = 0; this.height = 0; this.onload = null; }
      set src(v) { const [w, h] = dimsFor(v); this.width = w; this.height = h; queueMicrotask(() => this.onload?.()); }
    };
    globalThis.Audio = class { constructor() { this.loop = false; } pause() {} play() { return Promise.resolve(); } };

    const { bootPack2 } = await import(appUrl);
    await bootPack2();
    let now = 1000;
    let wall = Date.now();
    Date.now = () => wall;
    const pump = async (count = 1) => {
      for (let i = 0; i < count; i += 1) {
        const pending = rafCallbacks.splice(0, rafCallbacks.length);
        now += 250;
        wall += 250;
        for (const cb of pending) cb(now);
        await new Promise((done) => setTimeout(done, 0));
      }
    };
    const key = (name) => {
      const ev = { key: name, target: null, preventDefault() {}, stopPropagation() {} };
      for (const fn of docListeners.get('keydown') ?? []) fn(ev);
    };
    await pump(160);
    for (let i = 0; i < 8 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
      key('Enter');
      await pump(2);
    }
    for (let i = 0; i < 12 && canvas.dataset.rop2TitleSel !== 'menu:1'; i += 1) {
      key('ArrowDown');
      await pump(2);
    }
    key('Enter');
    await pump(4);
    const paint = JSON.parse(canvas.dataset.rop2OptOverlayPaint ?? 'null');
    const row0Texts = (paint?.audit ?? []).filter((op) => op.kind === 'text' && op.y === 138);
    process.stdout.write(JSON.stringify({
      optOverlay: canvas.dataset.rop2OptOverlay,
      row0Text: row0Texts.at(-1)?.text ?? null,
    }));
  `;
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 60000,
    windowsHide: true,
  });
  assert.equal(child.status, 0, `relaunch child failed: ${child.stderr}`);
  return JSON.parse(child.stdout);
}

test('S08-01 native ELF words: row-7 entry and state-6 CLR skip OptMenu_ifChangeThenSave; state-23 OK runs OptMenu_saveFile', (t) => {
  const elfPath = locatePack2Elf(ROOT);
  if (!fs.existsSync(elfPath)) return t.skip('Pack-2 ELF not available');
  const buf = fs.readFileSync(elfPath);

  // OptMenu_KeyPressed @0x47804: ordinary tab switch and CLR call OptMenu_ifChangeThenSave @0x46724
  assert.equal(branchTarget(buf, 0x4797c), 0x46724, '0x4797c: bl OptMenu_ifChangeThenSave (tab switch)');
  assert.equal(branchTarget(buf, 0x4799c), 0x46724, '0x4799c: bl OptMenu_ifChangeThenSave (ordinary CLR)');

  // Row-7 OK @0x47a28..0x47a4c: releases menu sound and tail-calls NetMenu_OnStateMsgOpen(1, 4) without saving
  assert.equal(branchTarget(buf, 0x47a38), 0x71264, '0x47a38: bl SM_ReleaseMenuSnd');
  assert.equal(buf.readUInt32LE(0x47a40), 0xe3a01004, '0x47a40: mov r1, #4');
  assert.equal(branchTarget(buf, 0x47a4c), 0x6c934, '0x47a4c: b NetMenu_OnStateMsgOpen');

  // NetMenu_select @0x6ca30 state 4: absent KGData ("at") chooses state 6
  assert.equal(branchTarget(buf, 0x6ca8c), 0x40cd0, '0x6ca8c: bl GameData_isExistKGData');
  assert.equal(branchTarget(buf, 0x6ca94), 0x6cbf4, '0x6ca94: beq 0x6cbf4 (state 6)');
  assert.equal(buf.readUInt32LE(0x6cbf4), 0xe3a00006, '0x6cbf4: mov r0, #6');
  assert.equal(branchTarget(buf, 0x6cbfc), 0x6a8f0, '0x6cbfc: b NetMenu_ChangeNetState');

  // NetMenu_clearKey @0x6c858 state 6 (@0x6c888 -> @0x6c900..0x6c918): DSP_Close, NetMenu_FreeRes, MenuFrame_OnMsgOpen(1)
  assert.equal(branchTarget(buf, 0x6c888), 0x6c900, '0x6c888: state 6 CLR -> 0x6c900');
  assert.equal(branchTarget(buf, 0x6c908), 0x32560, '0x6c908: bl DSP_Close');
  assert.equal(branchTarget(buf, 0x6c90c), 0x6c660, '0x6c90c: bl NetMenu_FreeRes');
  assert.equal(buf.readUInt32LE(0x6c910), 0xe3a00001, '0x6c910: mov r0, #1');
  assert.equal(branchTarget(buf, 0x6c918), 0x63bb0, '0x6c918: b MenuFrame_OnMsgOpen');

  // NetMenu_select @0x6cac4..0x6caf0 state 6 OK with _iDidAgreeSmsCnt > 2: exits to MenuFrame_OnMsgOpen(1) without saving
  assert.equal(buf.readUInt32LE(0x6cae0), 0xe3530002, '0x6cae0: cmp r3, #2');
  assert.equal(branchTarget(buf, 0x6caf0), 0x63bb0, '0x6caf0: b MenuFrame_OnMsgOpen');

  // NetMenu_KeyPressed @0x6ce3c..0x6ce54 -> @0x6d118..0x6d12c state 23 OK: increments byte and calls OptMenu_saveFile @0x46690
  assert.equal(branchTarget(buf, 0x6ce40), 0x6d118, '0x6ce40: beq 0x6d118 (state 23 increment)');
  assert.equal(branchTarget(buf, 0x6d12c), 0x6ce44, '0x6d12c: b 0x6ce44');
  assert.equal(branchTarget(buf, 0x6ce44), 0x46690, '0x6ce44: bl OptMenu_saveFile');
  assert.equal(branchTarget(buf, 0x6ce54), 0x63bb0, '0x6ce54: b MenuFrame_OnMsgOpen');
});

test('S08-01 production app.js: state-6 CLR keeps edited option in RAM only and restores old sob on relaunch; B03 and state-23 ack still save', { timeout: 180000 }, async (t) => {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  t.after(() => setActiveRoP2PatchPolicy(null));
  const host = await bootS08Host();
  const { store, dataset, key, pump, waitFor, overlayPaint, openTitleOptions } = host;

  const overlayHasText = (needle) => (overlayPaint()?.audit ?? []).some(
    (op) => op.kind === 'text' && String(op.text ?? '').includes(needle),
  );
  const openNetManageState4 = async () => {
    for (let i = 0; i < 7; i += 1) key('ArrowDown');
    await pump(2);
    key('Enter');
    await waitFor(
      () => overlayPaint()?.kind === 'rop2-net-manage' && overlayHasText(skt(0)),
      'netmanage state 4',
    );
  };

  await host.toTitleMenu();
  assert.equal(store.has(`${ROP2_PACK.storage.savePrefix}at`), false, 'pre-run profile has no "at" save');
  const initialSob = readSobRecord(store);
  assert.equal(initialSob.hex, '010101040001000000000000', 'OptMenu_setFirst @0x4681c writes default sob');
  assert.equal(initialSob.decoded.options[0], 1, 'initial persisted sound option is ON (1)');

  // 1. S08-01: edit row 0 (사운드 1 -> 0), enter row 7 -> state 4 -> state 6, then press CLR (Escape).
  await openTitleOptions();
  assert.equal(paintedOptRowValue(overlayPaint(), 0), ON_TEXT, 'title Options opens with sound ON (1)');
  key('ArrowRight'); // OptMenu_keyLR @0x46970 toggles row 0: 1 -> 0 in live RAM
  await pump(2);
  assert.equal(paintedOptRowValue(overlayPaint(), 0), OFF_TEXT, 'live RAM sound option toggled to OFF (0)');
  assert.equal(dataset().rop2OptOverlayValues?.startsWith('0,'), true, 'overlay values mirror sound=0');

  await openNetManageState4();
  key('Enter'); // NetMenu_select @0x6ca8c..0x6ca94 -> state 6 (no-save notice T_SKT[2])
  await waitFor(() => overlayHasText(skt(2)), 'netmanage state 6 no-save notice');

  key('Escape'); // NetMenu_clearKey @0x6c888 -> @0x6c900..0x6c918 -> MenuFrame_OnMsgOpen(1)
  await waitFor(
    (d) => d.rop2OptOverlay === 'closed' && d.rop2TitlePhase === 'menu' && d.rop2TitleSel === 'menu:0',
    'state 6 CLR exit to title menu root',
  );

  const afterNoticeClrSob = readSobRecord(store);
  assert.equal(
    afterNoticeClrSob.hex,
    '010101040001000000000000',
    'state-6 CLR must not call OptMenu_ifChangeThenSave: sob retains sound=1',
  );
  assert.equal(afterNoticeClrSob.decoded.options[0], 1, 'persisted sob sound byte stays 1');
  const afterNoticeClrProfile = JSON.parse(store.get(ROP2_PACK.storage.profileKey));
  assert.equal(afterNoticeClrProfile.options[0], 1, 'persisted profile envelope sound stays 1');

  // 2. Cold relaunch from the storage left after state-6 CLR restores the old setting (sound = 1).
  const relaunched = relaunchAndReadTitleOptions([...store.entries()]);
  assert.equal(relaunched.optOverlay, 'open');
  assert.equal(relaunched.row0Text, ON_TEXT, 'relaunch restores persisted sound=1 (ON) from sob');

  // 3. In the STILL-RUNNING session, live _iOptionSel[0] remains 0; reopening Options runs
  //    OptMenu_synch @0x45a38 (before := 0) so closing without a new edit still leaves sob untouched.
  await openTitleOptions();
  assert.equal(paintedOptRowValue(overlayPaint(), 0), OFF_TEXT, 'live session RAM still holds edited sound=0 (OFF)');
  key('Escape');
  await waitFor((d) => d.rop2OptOverlay === 'closed', 'close untouched Options');
  assert.equal(readSobRecord(store).decoded.options[0], 1, 'untouched reopen+CLR still leaves sob sound=1');

  // 4. Contrast A — Approved ROP2-B03 (state-4 CLR): returning to Options preserves the dirty
  //    snapshot so ordinary Options CLR saves the edit (plus live RAM sound=0).
  await openTitleOptions();
  key('ArrowDown'); // row 1 (배경음 1 -> 0)
  await pump(1);
  key('ArrowRight');
  await pump(2);
  assert.equal(paintedOptRowValue(overlayPaint(), 1), OFF_TEXT, 'row 1 toggled to OFF (0)');
  for (let i = 0; i < 6; i += 1) key('ArrowDown'); // row 1 -> row 7
  await pump(2);
  key('Enter'); // enter state 4
  await waitFor(() => overlayPaint()?.kind === 'rop2-net-manage' && overlayHasText(skt(0)), 'B03 state 4');
  key('Escape'); // state-4 CLR -> back to Options row 7 (ROP2-B03)
  await waitFor(() => overlayPaint()?.kind === 'rop2-opt-menu', 'B03 return to Options');
  key('Escape'); // ordinary Options CLR -> OptMenu_ifChangeThenSave persists
  await waitFor((d) => d.rop2OptOverlay === 'closed', 'B03 ordinary close');
  assert.equal(readSobRecord(store).decoded.options[1], 0, 'Approved ROP2-B03 persists row-1 edit after state-4 CLR + Options CLR');

  // 5. Contrast B — State-23 OK (@0x6ce44 OptMenu_saveFile @0x46690) saves live options + smsAgreeCount,
  //    and once smsAgreeCount reaches 3, state-6 OK (@0x6caf0) exits without saving new option edits.
  for (let visit = 0; visit < 3; visit += 1) {
    await openTitleOptions();
    if (visit === 0) {
      key('ArrowDown');
      key('ArrowDown'); // row 2 (효과음 1 -> 0)
      await pump(1);
      key('ArrowRight');
      await pump(2);
      assert.equal(paintedOptRowValue(overlayPaint(), 2), OFF_TEXT, 'row 2 toggled to OFF (0) before SMS timeout ack');
      for (let i = 0; i < 5; i += 1) key('ArrowDown'); // row 2 -> row 7
      await pump(2);
      key('Enter');
      await waitFor(() => overlayPaint()?.kind === 'rop2-net-manage' && overlayHasText(skt(0)), 'visit 0 state 4');
    } else {
      await openNetManageState4();
    }
    key('Enter'); // 4 -> 6
    await waitFor(() => overlayHasText(skt(2)), `visit ${visit} state 6`);
    key('Enter'); // 6 -> 20
    await waitFor(() => overlayHasText(mainm(32).slice(0, 12)), `visit ${visit} state 20`);
    key('Enter'); // 20 -> 24
    await waitFor(() => overlayPaint()?.kind === 'rop2-net-sms-connecting', `visit ${visit} state 24`);
    await pump(242); // > 60000 ms -> state 23
    await waitFor(() => overlayHasText(mainm(35)), `visit ${visit} state 23`);
    key('Enter'); // state-23 OK -> OptMenu_saveFile @0x46690 + MenuFrame_OnMsgOpen(1)
    await waitFor((d) => d.rop2OptOverlay === 'closed' && d.rop2TitleSel === 'menu:0', `visit ${visit} ack exit`);
    const afterAck = readSobRecord(store).decoded;
    assert.equal(afterAck.smsAgreeCount, visit + 1, `visit ${visit} incremented smsAgreeCount`);
    assert.equal(afterAck.options[2], 0, 'OptMenu_saveFile @0x46690 persisted live row-2 edit on state-23 ack');
  }

  // Visit 4 (smsAgreeCount == 3 > 2): toggle row 2 back 0 -> 1, enter state 6, press OK -> exits to root without saving
  await openTitleOptions();
  key('ArrowDown');
  key('ArrowDown'); // row 2 (0 -> 1)
  await pump(1);
  key('ArrowRight');
  await pump(2);
  assert.equal(paintedOptRowValue(overlayPaint(), 2), ON_TEXT, 'live row 2 toggled to ON (1) before count>2 state-6 OK');
  for (let i = 0; i < 5; i += 1) key('ArrowDown'); // row 2 -> row 7
  await pump(2);
  key('Enter'); // row 7 -> state 4
  await waitFor(() => overlayPaint()?.kind === 'rop2-net-manage' && overlayHasText(skt(0)), 'visit 4 state 4');
  key('Enter'); // 4 -> 6
  await waitFor(() => overlayHasText(skt(2)), 'visit 4 state 6');
  key('Enter'); // NetMenu_select @0x6cae0..0x6caf0 (3 > 2) -> MenuFrame_OnMsgOpen(1), no sob write
  await waitFor((d) => d.rop2OptOverlay === 'closed' && d.rop2TitleSel === 'menu:0', 'visit 4 state-6 OK exit');
  assert.equal(
    readSobRecord(store).decoded.options[2],
    0,
    'state-6 OK with _iDidAgreeSmsCnt > 2 (@0x6caf0) must not persist newly edited option to sob',
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s09-cash-cursor-defaults.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s09-cash-cursor-defaults", async () => {
/** S09-29 — RoP2 purchase dialogs reset their default selection.
 *
 *  Native NetMenu_ChangeNetState @0x6a8f0:
 *  - states 31/32/33 (table entries @0x6a990/0x6a994/0x6a998) branch to
 *    @0x6aabc, which writes `_isCashBuy = 1` (예 selected);
 *  - states 34/35 (entries @0x6a99c/0x6a9a0) branch to @0x6aa08, which
 *    writes `_isCashBuy = 0` (취소/아니오 selected).
 *  So the detail question always starts on 예, the first confirmation on 예,
 *  the final confirmation on 취소, and the offline retry question on 아니오,
 *  regardless of the previous dialog's cursor.
 *
 *  NetMenu_KeyPressed state 30 @0x6ce58 opens the detail with
 *  ChangeNetState(31+row); states 31-33 Yes advance via @0x6d17c/@0x6d188.
 *  All of these transitions are local and precede Network_Cash_Use.
 */


const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8')));
const ROW = (i) => ({ x: ROP2_MAIN_MENU_ROWS[i].origin.x, y: ROP2_MAIN_MENU_ROWS[i].origin.y });

function openCash() {
  const adapter = createRoP2TitleAdapter({
    gameTickMs: 50,
    content: () => content,
    publish: () => {},
    session: {
      titleActivate: () => {}, titleHasSave: () => false, titleOnPhase: () => {},
      titleCashOwned: () => ({ keywordKey: false, profileKey: false }),
    },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  const { x, y } = ROW(4);
  adapter.handlePointer(x, y);
  adapter.tick(50);
  assert.equal(adapter.handlePointer(x, y), 'activate-cash-shop');
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'cash');
  return adapter;
}

const cash = (a) => a.status().cash;

test('detail + confirmA always start on 예, confirmB/offline on 취소 (NetMenu_ChangeNetState 0x6aabc/0x6aa08)', () => {
  const a = openCash();
  assert.equal(cash(a).cashBuy, 1);
  assert.equal(a.handleKey('OK'), 'cash-detail');
  assert.equal(cash(a).screen, 'detail');
  assert.equal(cash(a).cashBuy, 1);

  // Choose 아니오 in the detail, then re-enter: native 31/32 re-enters via
  // ChangeNetState (1), not the retained 0.
  assert.equal(a.handleKey('left'), 'move');
  assert.equal(cash(a).cashBuy, 0);
  assert.equal(a.handleKey('OK'), 'cash-shop');
  assert.equal(cash(a).screen, 'shop');
  assert.equal(a.handleKey('OK'), 'cash-detail');
  assert.equal(cash(a).cashBuy, 1);

  // detail -> 33 keeps 예; 33 -> 34 resets to 취소.
  assert.equal(a.handleKey('OK'), 'cash-confirm-a');
  assert.equal(cash(a).cashBuy, 1);
  assert.equal(a.handleKey('OK'), 'cash-confirm-b');
  assert.equal(cash(a).cashBuy, 0);

  // The final confirmation's default is 취소: immediate OK returns to the shop.
  assert.equal(a.handleKey('OK'), 'cash-shop');
  assert.equal(cash(a).screen, 'shop');
});

test('offline retry question starts on 아니오 (ChangeNetState(35) @0x6a9a0 -> 0x6aa08)', () => {
  const a = openCash();
  a.handleKey('OK'); // detail (1)
  a.handleKey('OK'); // 33 (1)
  a.handleKey('OK'); // 34 (0)
  assert.equal(cash(a).cashBuy, 0);
  assert.equal(a.handleKey('right'), 'move');
  assert.equal(cash(a).cashBuy, 1);
  assert.equal(a.handleKey('OK'), 'cash-attempt');
  // S23-17: the final confirm parks in the state-2 pending frame; the APK
  // bridge resolves next frame (success) or Network_Error on hide.
  assert.equal(cash(a).screen, 'pending');
  a.hideNotify();
  assert.equal(cash(a).screen, 'offline');
  assert.equal(cash(a).cashBuy, 0);
  // Immediate OK on the retry question -> 아니오 -> back to the shop, not a
  // second purchase attempt.
  assert.equal(a.handleKey('OK'), 'cash-shop');
  assert.equal(cash(a).screen, 'shop');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s09-cash-shop-ownership.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s09-cash-shop-ownership", async () => {
/** S09-20 — RoP2 bonus-item shop ownership (NetMenu state 30).
 *
 *  Native rule:
 *  - NetMenu_OnStateMsgOpen @0x6c988-0x6ca1c seeds `_iCashItemSel` from
 *    Item_haveItem(0x82=130) / Item_haveItem(0x83=131):
 *      own 130 only -> cursor 1 (select the other key),
 *      own 131 only -> cursor 0,
 *      both         -> cursor 0xff (-1, no selection),
 *      neither      -> cursor 0.
 *  - NetMenu_OnStateMsgOpen @0x6c988 calls GameData_LoadItemData @0x40d64,
 *    loading the saved "ia" bag before checking Item_haveItem(130/131).
 *  - NetMenu_drawCash @0x6b448-0x6b4ac: an owned UNSELECTED row draws
 *    Text_getText(7,3) (보유, t/T_CASH[3]) at CX+0x2d with
 *    HF_SetColor(0x7b986b) instead of the price; its name uses the grey
 *    #565656 pen (@0x6b3fc/0x6b9cc). The selected row keeps #fdff9a +
 *    white price (@0x6b870/0x6b8c0).
 *  - NetMenu_drawCash 0x6b90c (`cmn r3,#1`) skips the description box/body
 *    when the cursor is -1.
 *  - NetMenu_KeyPressed @0x6d020-0x6d044 refuses moving cursor on up/down
 *    if either ownership byte is set.
 *  - NetMenu_checkTouchPoint @0x6a820-0x6a844 refuses moving the cursor on touch
 *    while either ownership byte is set, and 0x6a870-0x6a8b4 refuses activating
 *    an owned row.
 */


const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8')));
const CASH = content.textBanks['t/T_CASH'].entries;
const ROW = (i) => ({ x: ROP2_MAIN_MENU_ROWS[i].origin.x, y: ROP2_MAIN_MENU_ROWS[i].origin.y });

const textsOf = (plan) => plan.draws.filter((d) => d.kind === 'text');
const rectsOf = (plan) => plan.draws.filter((d) => d.kind === 'alpha-rect');
const textAt = (plan, y, x) => textsOf(plan).find((d) => d.y === y && d.x === x);

function openCash({ owned = { keywordKey: false, profileKey: false } } = {}) {
  const adapter = createRoP2TitleAdapter({
    gameTickMs: 50,
    content: () => content,
    publish: () => {},
    session: {
      titleActivate: () => {},
      titleHasSave: () => false,
      titleOnPhase: () => {},
      titleCashOwned: () => owned,
    },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');
  const { x, y } = ROW(4); // ROP2_MAIN_MENU_TARGETS[4] = 'cash-shop'
  assert.equal(adapter.handlePointer(x, y), 'move');
  adapter.tick(50);
  assert.equal(adapter.handlePointer(x, y), 'activate-cash-shop');
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'cash');
  return adapter;
}

function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

function harnessWithIa(itemSlots) {
  const storage = fakeStorage();
  const rawBytes = encodeItemSave({ itemSlots, collSwitch: 1 });
  const hex = Buffer.from(rawBytes).toString('hex');
  storage.setItem('roomofprey2.save.at', JSON.stringify({ format: 'roomofprey2-native-save-v1', ia: hex }));

  const liveGame = { itemSlots: [] };
  const saves = createRoP2SavesAdapter({
    storage,
    publish: () => {},
    session: { saveGameState: () => liveGame },
  });

  const adapter = createRoP2TitleAdapter({
    gameTickMs: 50,
    content: () => content,
    publish: () => {},
    session: {
      titleActivate: () => {},
      titleHasSave: () => saves.hasRunSave(),
      titleLoadItemData: () => saves.loadItemRecord(),
      saveItemState: () => ({ itemSlots: liveGame.itemSlots }),
      titleCashOwned: () => {
        const has = (id) => liveGame.itemSlots.some((s) => Number.isInteger(s) && (s & 0xff) === id);
        return { keywordKey: has(130), profileKey: has(131) };
      },
      titleOnPhase: () => {},
    },
  });

  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  const o = ROP2_MAIN_MENU_ROWS[4].origin;
  for (let k = 0; k < 3; k += 1) {
    adapter.handlePointer(o.x, o.y);
    if (adapter.status().phase !== 'menu') break;
    adapter.tick(50);
  }
  assert.equal(adapter.status().phase, 'cash');
  return { adapter, liveGame, saves };
}

test('shop cursor seeds from Item_haveItem 130/131 (NetMenu_OnStateMsgOpen @0x6c9a8/0x6c9c0)', () => {
  assert.equal(openCash().status().cash.shopSel, 0);
  assert.equal(openCash({ owned: { keywordKey: true, profileKey: false } }).status().cash.shopSel, 1);
  assert.equal(openCash({ owned: { keywordKey: false, profileKey: true } }).status().cash.shopSel, 0);
  assert.equal(openCash({ owned: { keywordKey: true, profileKey: true } }).status().cash.shopSel, -1);
});

test('owned unselected rows draw 보유 in 0x7b986b over the price column (@0x6b448-0x6b4ac)', () => {
  const cash = openCash({ owned: { keywordKey: true, profileKey: false } });
  const plan = cash.plan();
  assert.equal(plan.sel, 1); // own 130 -> cursor selects the other key
  const rows = rectsOf(plan);
  assert.equal(rows[0].rgb, '#333333'); // owned unselected body @0x6b9c8
  assert.equal(rows[1].rgb, '#7a7d6d'); // selected body @0x6b9d4
  const row0Y = 200 - 0x33 + 6;
  const priceX = 120 + 0x2d;
  const owned = textAt(plan, row0Y, priceX);
  assert.equal(owned.text, CASH[3]);
  assert.equal(owned.text, '보유');
  assert.equal(owned.color, '#7b986b'); // HF_SetColor 0x7b986b @0x6b464
  assert.equal(textAt(plan, row0Y, 120 - 7).color, '#565656'); // name grey @0x6b3fc/0x6b9cc
  assert.equal(textAt(plan, row0Y + 0x1c, priceX).text, CASH[2]); // unowned row still shows 500원
});

test('both keys owned: cursor -1, both rows say 보유 and the footer is not drawn (0x6b90c)', () => {
  const cash = openCash({ owned: { keywordKey: true, profileKey: true } });
  const plan = cash.plan();
  assert.equal(plan.sel, -1);
  assert.ok(!plan.draws.some((d) => d.kind === 'dsc-box'));
  const row0Y = 200 - 0x33 + 6;
  const priceX = 120 + 0x2d;
  assert.equal(textAt(plan, row0Y, priceX).text, '보유');
  assert.equal(textAt(plan, row0Y + 0x1c, priceX).text, '보유');
  for (const r of rectsOf(plan)) assert.equal(r.rgb, '#333333');
});

test('unowned fresh shop keeps the native price and grey unselected row', () => {
  const cash = openCash();
  const plan = cash.plan();
  assert.equal(plan.sel, 0);
  const row0Y = 200 - 0x33 + 6;
  const priceX = 120 + 0x2d;
  assert.equal(textAt(plan, row0Y, priceX).text, CASH[2]);
  assert.equal(textAt(plan, row0Y, priceX).color, '#ffffff'); // selected white price
  assert.equal(textAt(plan, row0Y + 0x1c, priceX).color, '#565656'); // unselected grey
  assert.ok(plan.draws.some((d) => d.kind === 'dsc-box'));
});

test('renderer rejects a cursor outside -1..1 and keeps -1 legal', () => {
  const base = { labels: [CASH[0], CASH[1]], price: CASH[2], descriptions: [CASH[4], CASH[5]], ownedLabel: CASH[3] };
  assert.throws(() => describeRoP2CashShopDraw({ ...base, sel: 2 }), /cash shop cursor/);
  assert.doesNotThrow(() => describeRoP2CashShopDraw({ ...base, sel: -1 }));
});

test('S09-20: cold launch loads saved ia; row 0 owned guards up/down and touch moves', () => {
  // Saved ia has item 130 (keywordKey)
  const { adapter } = harnessWithIa([130]);
  assert.equal(adapter.status().cash.screen, 'shop');
  assert.deepEqual(adapter.status().cash.owned, [true, false]);
  assert.equal(adapter.status().cash.shopSel, 1, 'cursor seeds to unowned row 1');

  // Up and down keys are ignored while either item is owned (@0x6d020-0x6d044)
  assert.equal(adapter.handleKey('up'), 'none', 'up key ignored');
  assert.equal(adapter.status().cash.shopSel, 1);
  assert.equal(adapter.handleKey('down'), 'none', 'down key ignored');
  assert.equal(adapter.status().cash.shopSel, 1);

  // Touch tap on owned row 0 (y=155) is rejected (@0x6a820-0x6a844 / 0x6a870-0x6a8b4)
  assert.equal(adapter.handlePointer(120, 155), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.shopSel, 1, 'cursor remains on row 1');

  // OK on unowned row 1 opens detail
  assert.equal(adapter.handleKey('OK'), 'cash-detail');
  assert.equal(adapter.status().cash.screen, 'detail');
});

test('S09-20: both items owned selects cursor -1 and refuses all movement and activation', () => {
  const { adapter } = harnessWithIa([130, 131]);
  assert.equal(adapter.status().cash.screen, 'shop');
  assert.deepEqual(adapter.status().cash.owned, [true, true]);
  assert.equal(adapter.status().cash.shopSel, -1, 'both owned seeds cursor -1');

  // Arrow keys ignored
  assert.equal(adapter.handleKey('up'), 'none');
  assert.equal(adapter.handleKey('down'), 'none');
  assert.equal(adapter.status().cash.shopSel, -1);

  // OK ignored
  assert.equal(adapter.handleKey('OK'), 'none');

  // Touch taps on both rows refused
  assert.equal(adapter.handlePointer(120, 155), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.shopSel, -1);
  assert.equal(adapter.status().cash.screen, 'shop');

  assert.equal(adapter.handlePointer(120, 187), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.shopSel, -1);
  assert.equal(adapter.status().cash.screen, 'shop');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s09-net-connect-timeout.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s09-net-connect-timeout", async () => {
/** S09-35 — the connecting notice waits the native 60000 ms, at 5 FPS.
 *
 *  Native Network_Connect applies MyTimer_setFrameRateNet @0x68b58
 *  (5 FPS -> 200 ms per rendered frame). Network_CheckConnTime @0x6978c
 *  subtracts the 64-bit _iNetConTime anchor from MC_knlCurrentTime
 *  (@0x697ac-0x697bc), compares against 0xea60=60000 and keeps waiting with
 *  BLS when equal (@0x69808-0x69814): only elapsed > 60000 reaches
 *  Network_Error. The first 200 ms frame after 60000 is 60200 ms.
 *
 *  NetMenu_Render state 2 @0x6c2a4 advances the SPR_CONN cell once per
 *  200 ms frame (@0x6c31c).
 */


const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8')));
const ROW = (i) => ({ x: ROP2_MAIN_MENU_ROWS[i].origin.x, y: ROP2_MAIN_MENU_ROWS[i].origin.y });

function openConnecting() {
  let wall = 1000;
  setRoP2NetworkCadence(false);
  const adapter = createRoP2TitleAdapter({
    gameTickMs: 50,
    content: () => content,
    publish: () => {},
    now: () => wall, // Network_CheckConnTime @0x6978c samples MC_knlCurrentTime
    networkCadence: (on) => setRoP2NetworkCadence(on),
    session: {
      titleActivate: () => {}, titleHasSave: () => false, titleOnPhase: () => {},
      titleCashOwned: () => ({ keywordKey: false, profileKey: false }),
    },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  const { x, y } = ROW(3); // 'network'
  adapter.handlePointer(x, y);
  adapter.tick(50);
  assert.equal(adapter.handlePointer(x, y), 'activate-net-menu');
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'net');
  assert.equal(adapter.status().net.askConn, 0);
  assert.equal(getRoP2FrameSliceMs(), 50); // consent popup runs at 50 ms menu rate
  assert.equal(adapter.handleKey('right'), 'move'); // consent cursor -> 예
  assert.equal(adapter.status().net.askConn, 1);
  assert.equal(adapter.handleKey('OK'), 'net-attempt');
  assert.equal(adapter.status().net.netState, 2);
  assert.equal(getRoP2FrameSliceMs(), 200); // state 2 switches to 200 ms net cadence
  return {
    advance: (ms) => { wall += ms; return adapter.tick(Math.min(ms, 200)); },
    advanceWall: (ms) => { wall += ms; },
    tick: (ms) => { wall += ms; return adapter.tick(ms); },
    handleKey: (...args) => adapter.handleKey(...args),
    handlePointer: (...args) => adapter.handlePointer(...args),
    status: () => adapter.status(),
  };
}

test('connecting frames and backdrop step every 200 ms, not every 50 ms menu frame', () => {
  const a = openConnecting();
  const f0 = a.status().frames;
  const back0 = ROP2_DRAW_BACK.sweepY;
  a.advance(50 * 3);
  assert.equal(a.status().frames, f0); // 150 ms: no native frame yet
  assert.equal(a.status().net.connCell, 0); // 150 ms: no connCell step
  assert.equal(ROP2_DRAW_BACK.sweepY, back0); // backdrop didn't step
  a.advance(50);
  assert.equal(a.status().frames, f0 + 1); // 200 ms: exactly one 5 FPS frame
  assert.equal(a.status().net.connCell, 1); // one connCell advance
  assert.notEqual(ROP2_DRAW_BACK.sweepY, back0); // backdrop stepped once
  const back1 = ROP2_DRAW_BACK.sweepY;
  a.advance(50 * 4);
  assert.equal(a.status().frames, f0 + 2); // 400 ms: the second 200 ms frame
  assert.equal(a.status().net.connCell, 2);
  assert.notEqual(ROP2_DRAW_BACK.sweepY, back1); // backdrop stepped a second time
  // Cancel restores menu cadence (50 ms)
  assert.equal(a.handleKey('CLR'), 'net-cancel');
  assert.equal(a.status().net.netState, 1);
  assert.equal(getRoP2FrameSliceMs(), 50);
});

test('timeout is strictly >60000 ms (Network_CheckConnTime @0x6978c), first at 60200', () => {
  const a = openConnecting();
  // Exactly 60000 ms of 50 ms host slices: still connecting.
  for (let i = 0; i < 1200; i += 1) a.advance(50);
  assert.equal(a.status().net.netState, 2);
  assert.equal(getRoP2FrameSliceMs(), 200);
  // S23 state 24 tracks the CONN cell/accumulator (no frame-count field).
  assert.equal(a.status().net.connCell, 300 % ROP2_NET_CONNECTING.cells);
  assert.equal(a.status().net.connAccumMs, 0);
  // The next 200 ms frame (60200) crosses the deadline.
  a.advance(50 * 4);
  assert.equal(a.status().net.netState, 1);
  assert.equal(getRoP2FrameSliceMs(), 50); // timeout restored menu cadence
});

test('timeout is pure wall time: one render after a 60 s wall jump times out', () => {
  const a = openConnecting();
  a.advanceWall(60001); // wall only: no frames were rendered meanwhile
  a.advance(200); // the next admitted 5 FPS render samples MC_knlCurrentTime
  assert.equal(a.status().net.netState, 1, 'elapsed 60001 ms > 60000 times out on the next render');
});

test('timeout wall time: 500 ms deliveries reach 60 s in 120 s, not ~150 s', () => {
  const a = openConnecting();
  for (let i = 0; i < 120; i += 1) a.advance(500); // 60000 ms exactly
  assert.equal(a.status().net.netState, 2, 'elapsed == 60000 is still connecting (strict >)');
  a.advance(500);
  assert.equal(a.status().net.netState, 1, 'the next render sees 60500 ms');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s09-net-failure-pen.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s09-net-failure-pen", async () => {
/** S09-37 (ORIGINAL-BUG) — the first SMS failure body inherits the pen.
 *
 *  NetMenu_drawOk @0x6acbc-0x6acf0 draws its body through H2 without calling
 *  HF_SetColor; only afterwards @0x6ad20-0x6ad24 does it set white for the
 *  OK label. NetMenu_drawOkCancel @0x6ae90-0x6af24 draws 예 then 아니오 and
 *  leaves the LAST label's pen active: grey 0x4c4c4c when 예 is selected,
 *  white when 아니오 is selected. On the ordinary 예 request failure the
 *  state-23 body is therefore grey on frame 1 and white from frame 2 (the
 *  previous frame's OK label set the pen).
 *
 *  The port reproduces this original carry-over through netManageBodyPen()
 *  (one call per rendered frame) and the painters' bodyPen. Since S23-R3-02
 *  the inherited pen is the one the last RENDERED frame left; merely moving
 *  the cursor or confirming never changes it. A fast 예 confirmation that is
 *  not painted before OK therefore leaves white, the state-20 initial
 *  아니오 frame's last label.
 */


const bodyTexts = (plan) => plan.draws.filter((d) => d.kind === 'text' && d.y === 185);

function toFailure({ yes, rendered = false }) {
  let m = createRoP2NetManage({ hasRunSave: false });
  m = netManageKey(m, 'OK').state; // 4 -> 6
  m = netManageKey(m, 'OK').state; // 6 -> 20 (cursor 0 = 아니오)
  assert.equal(m.netState, 20);
  assert.equal(m.cursor, 0);
  if (yes) m = netManageKey(m, 'right').state;
  assert.equal(m.cursor, yes ? 1 : 0);
  if (rendered) netManageBodyPen(m); // NetMenu_drawOkCancel @0x6ad74 leaves the last label
  m = netManageKey(m, 'OK').state; // consent -> SMS request state 24
  assert.equal(m.netState, 24);
  m = netManageFrame(m, 60001).state; // Network_CheckConnTime -> failure notice 23
  assert.equal(m.netState, 23);
  return m;
}

test('rendered 예 selection: first body frame is grey, second white (NetMenu_drawOk 0x6acbc)', () => {
  const m = toFailure({ yes: true, rendered: true });
  assert.equal(m.pen, '#4c4c4c'); // last drawOkCancel label (아니오, unselected)
  assert.equal(netManageBodyPen(m), '#4c4c4c');
  assert.equal(netManageBodyPen(m), '#ffffff');
  assert.equal(netManageBodyPen(m), '#ffffff');
});

test('rendered 아니오 selection leaves the last label white, so the first body is already white', () => {
  const m = toFailure({ yes: false, rendered: true });
  assert.equal(m.pen ?? '#ffffff', '#ffffff'); // 아니오 selected: last label white
  assert.equal(netManageBodyPen(m), '#ffffff');
});

test('S23-R3-02: 예 confirmed before any state-20 render keeps the white pen', () => {
  // NetMenu_KeyPressed only changes state; HF_SetColor runs in Render.
  const m = toFailure({ yes: true, rendered: false });
  assert.equal(m.pen ?? '#ffffff', '#ffffff');
  assert.equal(netManageBodyPen(m), '#ffffff');
});

test('the state-23 painter uses bodyPen instead of forcing white', () => withStrictOriginalRoP2(() => {
  const grey = describeRoP2NetManageDraw({ netState: 23, cursor: 1, bodyText: '본문', labels: ['OK'], bodyPen: '#4c4c4c' });
  assert.equal(bodyTexts(grey)[0].color, '#4c4c4c');
  const white = describeRoP2NetManageDraw({ netState: 23, cursor: 1, bodyText: '본문', labels: ['OK'], bodyPen: '#ffffff' });
  assert.equal(bodyTexts(white)[0].color, '#ffffff');
  // The OK label always resets the pen to white (@0x6ad20).
  const ok = white.draws.find((d) => d.kind === 'text' && d.y === 292);
  assert.equal(ok.color, '#ffffff');
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s09-r3-font-ink-presentation.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s09-r3-font-ink-presentation", async () => {
/**
 * S09-01 (Round 3): Pack-2 RGB565 font ink reaches the presented screen with
 * the native GL_RGB / GL_UNSIGNED_SHORT_5_6_5 texture conversion instead of
 * bit-replicated RGB888 channels, while keeping bit-replicated RGB565 working
 * raster pixels untouched for DM_* integer 565 compositing.
 *
 * Native ground truth (libroomofprey2.arm32 + libmidas_bridge.so):
 * - HF_SetColor @0x52c50 (@0x52c74..0x52c88, @0x52ca0) extracts R/G/B and calls
 *   MC_grpGetPixelFromRGB @0x77e68, storing the packed word in _fontColor.
 * - HF_GetColorBy @0x52a78 (@0x52b04..0x52b14) reads t/CTT RGB triples and
 *   tail-calls MC_grpGetPixelFromRGB @0x77e68.
 * - MC_grpGetPixelFromRGB @0x77e68 (16bpp arm @0x77eb8..0x77ecc) packs RGB with
 *   shifts 3/2/3: ((R >> 3) << 11) | ((G >> 2) << 5) | (B >> 3), yielding
 *   0x3186 for 0x333333, 0xc142 for '$' (0xc32811), 0xc4eb for '}' / hero name
 *   (0xc69f59), and 0x92f8 for "'" (0x955dc4).
 * - libmidas_bridge.so @0x1afd70..0x1afd80 resolves nativeInitDisplay and
 *   @0x1a9ed0 passes colourMode = 0; guest JNI @0x7d208 -> setWIPIDisplayInfo
 *   @0x80950 (@0x809f0..0x80a0c) selects 16bpp RGB565 (0xf800 / 0x7e0 / 0x1f).
 * - Texture2D::Texture2D @0x811e4 (@0x81488..0x814a8) selects GL_RGB (0x1907)
 *   and GL_UNSIGNED_SHORT_5_6_5 (0x8363); bindTextureFromDirect @0x81904
 *   (@0x81940..0x81968) and libmidas_bridge.so @0x1bc8ac..0x1bc8d0 upload the
 *   16-bit framebuffer unchanged; MIDASKernelManager::init2DScreen @0x8087c
 *   (@0x808fc..0x80900) disables GL_DITHER (0xbd0).
 * - Title_Render @0x3863c (motion-1 arm @0x38800..0x3894c) loads 0x333333
 *   (@0x3890c -> literal @0x38a08), calls HF_SetColor (@0x38910), sets y = 0x50
 *   (@0x38940), and calls HF_DrawTextAnchorH @0x55f00 (@0x3894c) for "v.1.0.1",
 *   presenting [49, 49, 49] rather than bit-replicated [49, 48, 49].
 * - Native words 0xc142, 0xc4eb, 0x92f8 similarly present as [197, 40, 16],
 *   [197, 158, 90], [148, 93, 197] rather than [198, 40, 16], [198, 158, 90],
 *   [148, 93, 198].
 */


const here = dirname(fileURLToPath(__TESTS_URL));
const ROOT = join(here, '..');
const PUB = join(ROOT, 'public');
const P2BIN_PATH = join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const P2BIN = existsSync(P2BIN_PATH) ? readFileSync(P2BIN_PATH) : null;
const u32 = (va) => P2BIN.readUInt32LE(va);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
};

function mapUrl(urlPath) {
  if (urlPath === '/' || urlPath === '/index.html') return join(PUB, 'index.html');
  if (urlPath === '/styles.css') return join(PUB, 'styles.css');
  if (urlPath.startsWith('/assets2/') || urlPath.startsWith('/assets/')
      || urlPath.startsWith('/icons/')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/src/') && urlPath.endsWith('.js')) return join(ROOT, urlPath.slice(1));
  return null;
}

async function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (urlPath === '/favicon.ico') { res.writeHead(204); res.end(); return; }
      const file = mapUrl(urlPath);
      if (!file) { res.writeHead(404); res.end('not found'); return; }
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404); res.end('not found');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

test('S09-01 native ELF words and packed RGB565 font-ink words (HF_SetColor @0x52c88, HF_GetColorBy @0x52b14, MC_grpGetPixelFromRGB @0x77eb8, Title_Render @0x3890c..0x3894c)', { skip: !P2BIN }, () => {
  // HF_SetColor @0x52c88 -> bl MC_grpGetPixelFromRGB (@0x77e68); HF_GetColorBy @0x52b14 -> b MC_grpGetPixelFromRGB.
  assert.equal(u32(0x52c88), 0xeb009476, 'HF_SetColor @0x52c88: bl 0x77e68 (MC_grpGetPixelFromRGB)');
  assert.equal(u32(0x52b14), 0xea0094d3, 'HF_GetColorBy @0x52b14: b 0x77e68 (MC_grpGetPixelFromRGB)');

  // MC_grpGetPixelFromRGB 16bpp arm @0x77e84..0x77ec8: shifts R>>3, G>>2, B>>3.
  assert.equal(u32(0x77e84), 0xe3530010, 'cmp r3, #0x10 (16bpp check)');
  assert.equal(u32(0x77eb8), 0xe1a04144, 'asr r4, r4, #2 (G >> 2)');
  assert.equal(u32(0x77ebc), 0xe1a051c5, 'asr r5, r5, #3 (B >> 3)');
  assert.equal(u32(0x77ec0), 0xe1a061c6, 'asr r6, r6, #3 (R >> 3)');
  assert.equal(u32(0x77ec4), 0xe1854284, 'orr r4, r5, r4, lsl #5');
  assert.equal(u32(0x77ec8), 0xe1840586, 'orr r0, r4, r6, lsl #11');

  // Title_Render @0x3890c..0x3894c: HF_SetColor(0x333333) then HF_DrawTextAnchorH at y = 0x50 (80).
  assert.equal(u32(0x3890c), 0xe59f00f4, 'ldr r0, [pc, #0xf4] -> 0x38a08');
  assert.equal(u32(0x38a08), 0x00333333, 'Title_Render version pen literal 0x333333');
  assert.equal(u32(0x38910), 0xeb0068ce, 'bl HF_SetColor (@0x52c50)');
  assert.equal(u32(0x38940), 0xe3a02050, 'mov r2, #0x50 (y = 80)');
  assert.equal(u32(0x3894c), 0xeb00756b, 'bl HF_DrawTextAnchorH (@0x55f00)');

  // setWIPIDisplayInfo @0x80950 / @0x809f0..0x80a0c: colourMode 0 -> RGB565 (0xf800/0x7e0/0x1f, 16bpp);
  // init2DScreen @0x808fc..0x80900: glDisable(GL_DITHER = 0xbd0).
  assert.equal(u32(0x80950), 0xe3530000, 'cmp r3, #0 (colourMode == 0)');
  assert.equal(u32(0x809f0), 0xe3a03b3e, 'mov r3, #0xf800');
  assert.equal(u32(0x809f8), 0xe3a03e7e, 'mov r3, #0x7e0');
  assert.equal(u32(0x809fc), 0xe3a0c010, 'mov ip, #0x10 (16bpp)');
  assert.equal(u32(0x80a04), 0xe3a0301f, 'mov r3, #0x1f');
  assert.equal(u32(0x808fc), 0xe3a00ebd, 'mov r0, #0xbd0 (GL_DITHER)');

  // Native RGB565 words for the four pens where normalized 5/6/5 differs from bit replication.
  assert.equal(rop2Pack565(0x333333), 0x3186, '0x333333 -> 0x3186');
  assert.equal(rop2Pack565(rop2ColorNumber(ROPE2_COLOR.$)), 0xc142, 'CTT $ (#c32811) -> 0xc142');
  assert.equal(rop2Pack565(rop2ColorNumber(ROPE2_COLOR['}'])), 0xc4eb, 'CTT } (#c69f59) -> 0xc4eb');
  assert.equal(rop2Pack565(rop2ColorNumber(ROPE2_COLOR["'"])), 0x92f8, "CTT ' (#955dc4) -> 0x92f8");

  // Working raster ink retains bit-replicated channels so integer 565 primitive blends stay exact.
  assert.deepEqual(rop2Expand565(0x3186), [49, 48, 49]);
  assert.equal(rop2GlyphInk('#333333'), '#313031');
  assert.equal(rop2GlyphInk(ROPE2_COLOR.$), '#c62810');
  assert.equal(rop2GlyphInk(ROPE2_COLOR['}']), '#c69e5a');
  assert.equal(rop2GlyphInk(ROPE2_COLOR["'"]), '#945dc6');
});

test('S09-01 font ink through drawRoP2Page and paintDialogue presents native normalized RGB565 colours (0x3186, 0xc142, 0xc4eb, 0x92f8)', { timeout: 240_000 }, async () => {
  const executablePath = chromePath();
  assert.ok(executablePath, 'real Chromium required (set QA_HEADLESS_CHROME_PATH or install Chrome)');
  const { chromium } = await import('playwright-core');
  const server = await startServer();
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 240, height: 400 } });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    const origin = `http://127.0.0.1:${server.address().port}`;
    await page.route(`${origin}/__s09_ink.html`, (route) => route.fulfill({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: `<!DOCTYPE html><html lang="ko" data-pack="2"><head><meta charset="utf-8"><link rel="stylesheet" href="/styles.css"></head>
<body style="margin:0;padding:0;background:#000"><main class="stage" style="padding:0"><div class="frame-wrap"><canvas id="game" width="240" height="400"></canvas></div></main></body></html>`,
    }));
    await page.goto(`${origin}/__s09_ink.html`, { waitUntil: 'domcontentloaded' });

    const out = await page.evaluate(async () => {
      const { createBitmapFont } = await import('/src/render/font.js');
      const { layoutRoP2Text, drawRoP2Page, ROPE2_COLOR: CTT } = await import('/src/packs/rop2/render/text.js');
      const { Renderer } = await import('/src/render/renderer.js');
      const { attachRop2Display } = await import('/src/render/rop1-display.js');
      const { nativeNearestSurfaceFor: makeSurface } = await import('/src/render/native-presentation.js');
      const { createRoP2Boot } = await import('/src/packs/rop2/core/boot.js');

      const canvas = globalThis.document.getElementById('game');
      const ctx = canvas.getContext('2d');
      const renderer = new Renderer(canvas, { nativeRgb565Presentation: false });
      const fetchJson = async (name) => {
        const url = String(name).startsWith('/') ? name : `/assets2/${name}`;
        const r = await globalThis.fetch(url);
        if (!r.ok) throw new Error(`fetch failed: ${url}`);
        return r.json();
      };
      const glyphsJson = await fetchJson('font-glyphs.json');
      const font = createBitmapFont(glyphsJson);
      const rop2 = await createRoP2Boot({
        renderer,
        fetchJson,
        href: `${globalThis.location.origin}/?game=2`,
      });
      const display = attachRop2Display(canvas);
      renderer.installPresentation(makeSurface(canvas, display));

      // 1. Draw the shipped Title_Render version line ('v.1.0.1' at (120, 80) in #333333 -> 0x3186)
      //    and all 8 CTT pens via layoutRoP2Text + drawRoP2Page on the top half, plus
      //    paintDialogue("$가}나'다") through createRoP2Boot on the dialogue layer below.
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, 240, 400);

      const verPage = layoutRoP2Text('v.1.0.1', {
        font, width: 1000, maxLines: 1, lineHeight: 16, defaultColor: '#333333',
      }).pages[0];
      // Title_Render @0x3894c HF_DrawTextAnchorH mode 1: x = 120 - (HF_GetWidth('v.1.0.1') >> 1) = 120 - (43 >> 1) = 99, y = 80.
      drawRoP2Page(ctx, font, verPage, 99, 80, { lineHeight: 16 });

      const cttLine = '&가|나$다{라}마\'바\\사"아';
      const cttPage = layoutRoP2Text(cttLine, {
        font, width: 1000, maxLines: 1, lineHeight: 16,
      }).pages[0];
      drawRoP2Page(ctx, font, cttPage, 10, 120, { lineHeight: 16 });

      const dlg = rop2.paintDialogue('$가}나\'다');
      const presentedOk = renderer.present();

      const working = ctx.getImageData(0, 0, 240, 400).data;
      const glCanvas = globalThis.document.querySelector('[data-rop2-presentation="nearest"]');
      const gl = glCanvas.getContext('webgl');
      const actual = new Uint8Array(240 * 400 * 4);
      gl.readPixels(0, 0, 240, 400, gl.RGBA, gl.UNSIGNED_BYTE, actual);

      // Reference WebGL GL_RGB / GL_UNSIGNED_SHORT_5_6_5 upload with GL_DITHER disabled.
      const words = new Uint16Array(240 * 400);
      for (let i = 0, p = 0; p < words.length; i += 4, p += 1) {
        words[p] = ((working[i] >> 3) << 11) | ((working[i + 1] >> 2) << 5) | (working[i + 2] >> 3);
      }
      const refCanvas = globalThis.document.createElement('canvas');
      refCanvas.width = 240;
      refCanvas.height = 400;
      const ref = refCanvas.getContext('webgl', { alpha: false, antialias: false });
      const compile = (type, src) => {
        const sh = ref.createShader(type);
        ref.shaderSource(sh, src);
        ref.compileShader(sh);
        return sh;
      };
      const prog = ref.createProgram();
      ref.attachShader(prog, compile(ref.VERTEX_SHADER,
        'attribute vec2 p;attribute vec2 t;varying highp vec2 uv;void main(){gl_Position=vec4(p,0.,1.);uv=t;}'));
      ref.attachShader(prog, compile(ref.FRAGMENT_SHADER,
        'precision highp float;varying highp vec2 uv;uniform sampler2D s;void main(){gl_FragColor=texture2D(s,uv);}'));
      ref.linkProgram(prog);
      ref.useProgram(prog);
      for (const [name, arr] of [
        ['p', [-1, -1, 1, -1, -1, 1, 1, 1]],
        ['t', [0, 400 / 512, 240 / 256, 400 / 512, 0, 0, 240 / 256, 0]],
      ]) {
        ref.bindBuffer(ref.ARRAY_BUFFER, ref.createBuffer());
        ref.bufferData(ref.ARRAY_BUFFER, new Float32Array(arr), ref.STATIC_DRAW);
        const loc = ref.getAttribLocation(prog, name);
        ref.enableVertexAttribArray(loc);
        ref.vertexAttribPointer(loc, 2, ref.FLOAT, false, 0, 0);
      }
      ref.bindTexture(ref.TEXTURE_2D, ref.createTexture());
      ref.texParameteri(ref.TEXTURE_2D, ref.TEXTURE_MIN_FILTER, ref.NEAREST);
      ref.texParameteri(ref.TEXTURE_2D, ref.TEXTURE_MAG_FILTER, ref.NEAREST);
      ref.texParameteri(ref.TEXTURE_2D, ref.TEXTURE_WRAP_S, ref.CLAMP_TO_EDGE);
      ref.texParameteri(ref.TEXTURE_2D, ref.TEXTURE_WRAP_T, ref.CLAMP_TO_EDGE);
      ref.pixelStorei(ref.UNPACK_ALIGNMENT, 2);
      ref.texImage2D(ref.TEXTURE_2D, 0, ref.RGB, 256, 512, 0, ref.RGB, ref.UNSIGNED_SHORT_5_6_5, null);
      ref.texSubImage2D(ref.TEXTURE_2D, 0, 0, 0, 240, 400, ref.RGB, ref.UNSIGNED_SHORT_5_6_5, words);
      const fbo = ref.createFramebuffer();
      ref.bindFramebuffer(ref.FRAMEBUFFER, fbo);
      const rbo = ref.createRenderbuffer();
      ref.bindRenderbuffer(ref.RENDERBUFFER, rbo);
      ref.renderbufferStorage(ref.RENDERBUFFER, ref.RGB565, 240, 400);
      ref.framebufferRenderbuffer(ref.FRAMEBUFFER, ref.COLOR_ATTACHMENT0, ref.RENDERBUFFER, rbo);
      ref.disable(ref.DITHER);
      ref.viewport(0, 0, 240, 400);
      ref.drawArrays(ref.TRIANGLE_STRIP, 0, 4);
      const expected = new Uint8Array(240 * 400 * 4);
      ref.readPixels(0, 0, 240, 400, ref.RGBA, ref.UNSIGNED_BYTE, expected);

      const workAt = (x, y) => {
        const o = (y * 240 + x) * 4;
        return [working[o], working[o + 1], working[o + 2], working[o + 3]];
      };
      const glAt = (buf, x, y) => {
        const o = ((399 - y) * 240 + x) * 4;
        return [buf[o], buf[o + 1], buf[o + 2], buf[o + 3]];
      };

      const sampleBox = (x0, y0, w, h) => {
        let count = 0;
        let firstWork = null;
        let firstPresented = null;
        let firstWord = null;
        for (let y = y0; y < y0 + h; y += 1) {
          for (let x = x0; x < x0 + w; x += 1) {
            const wk = workAt(x, y);
            // Skip black (#000000 -> 0x0000) and DSC sheet body (0x080808 @ 60% -> 0x0020 = [0,4,0]).
            if (wk[0] <= 8 && wk[1] <= 8 && wk[2] <= 8) continue;
            count += 1;
            if (!firstWork) {
              firstWork = wk;
              firstPresented = glAt(actual, x, y);
              firstWord = words[y * 240 + x];
            }
          }
        }
        return { count, word: firstWord, working: firstWork, presented: firstPresented };
      };

      // Sample dialogue glyph cells at dlg.origin (3 Korean glyphs: '$가', '}나', "'다", advance 11 each)
      // against non-DSC-body pixels (DSC body over black is [0,0,0] -> 0x080808*60% = 0x0000).
      const dlgSamples = [0, 1, 2].map((idx) => sampleBox(dlg.origin.x + idx * 11, dlg.origin.y, 11, 11));

      let glRefDiffs = 0;
      for (let y = 0; y < 400; y += 1) {
        for (let x = 0; x < 240; x += 1) {
          const a = glAt(actual, x, y);
          const e = glAt(expected, x, y);
          if (a[0] !== e[0] || a[1] !== e[1] || a[2] !== e[2] || a[3] !== e[3]) glRefDiffs += 1;
        }
      }

      return {
        presentedOk,
        glRefDiffs,
        cttCount: Object.keys(CTT).length,
        version: sampleBox(99, 80, 43, 13),
        cttRed: sampleBox(10 + 2 * 11, 120, 11, 11),
        cttGold: sampleBox(10 + 4 * 11, 120, 11, 11),
        cttViolet: sampleBox(10 + 5 * 11, 120, 11, 11),
        dlgRed: dlgSamples[0],
        dlgGold: dlgSamples[1],
        dlgViolet: dlgSamples[2],
      };
    });

    assert.equal(out.presentedOk, true);
    assert.equal(out.cttCount, 8);

    // Version 'v.1.0.1' pen 0x333333 -> 0x3186: working [49, 48, 49, 255], presented [49, 49, 49, 255]
    assert.equal(out.version.count, 54, 'HF_DrawTextAnchorH("v.1.0.1") paints 54 ink pixels');
    assert.equal(out.version.word, 0x3186);
    assert.deepEqual(out.version.working, [49, 48, 49, 255]);
    assert.deepEqual(out.version.presented, [49, 49, 49, 255]);

    // drawRoP2Page CTT pens: '$' (0xc142), '}' (0xc4eb), "'" (0x92f8)
    assert.equal(out.cttRed.word, 0xc142);
    assert.deepEqual(out.cttRed.working, [198, 40, 16, 255]);
    assert.deepEqual(out.cttRed.presented, [197, 40, 16, 255]);

    assert.equal(out.cttGold.word, 0xc4eb);
    assert.deepEqual(out.cttGold.working, [198, 158, 90, 255]);
    assert.deepEqual(out.cttGold.presented, [197, 158, 90, 255]);

    assert.equal(out.cttViolet.word, 0x92f8);
    assert.deepEqual(out.cttViolet.working, [148, 93, 198, 255]);
    assert.deepEqual(out.cttViolet.presented, [148, 93, 197, 255]);

    // createRoP2Boot.paintDialogue CTT pens: '$' (0xc142), '}' (0xc4eb), "'" (0x92f8)
    assert.ok(out.dlgRed.count > 0 && out.dlgGold.count > 0 && out.dlgViolet.count > 0);
    assert.equal(out.dlgRed.word, 0xc142);
    assert.deepEqual(out.dlgRed.working, [198, 40, 16, 255]);
    assert.deepEqual(out.dlgRed.presented, [197, 40, 16, 255]);

    assert.equal(out.dlgGold.word, 0xc4eb);
    assert.deepEqual(out.dlgGold.working, [198, 158, 90, 255]);
    assert.deepEqual(out.dlgGold.presented, [197, 158, 90, 255]);

    assert.equal(out.dlgViolet.word, 0x92f8);
    assert.deepEqual(out.dlgViolet.working, [148, 93, 198, 255]);
    assert.deepEqual(out.dlgViolet.presented, [148, 93, 197, 255]);

    assert.equal(out.glRefDiffs, 0, 'all 96,000 presented pixels match WebGL GL_RGB / UNSIGNED_SHORT_5_6_5 texture upload');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('S09-01 live ?game=2 Title_Render motion-1 presents "v.1.0.1" (0x3186) at (120, 80) as RGB(49, 49, 49)', { timeout: 240_000 }, async () => {
  const executablePath = chromePath();
  assert.ok(executablePath, 'real Chromium required (set QA_HEADLESS_CHROME_PATH or install Chrome)');
  const { chromium } = await import('playwright-core');
  const server = await startServer();
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 240, height: 400 } });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.addInitScript(() => {
      globalThis.__s09TitleCapture = null;
      const proto = globalThis.WebGLRenderingContext?.prototype;
      if (!proto) return;
      const origDraw = proto.drawArrays;
      proto.drawArrays = function (...args) {
        const res = origDraw.apply(this, args);
        const c = this.canvas;
        if (!globalThis.__s09TitleCapture && c?.dataset?.rop2Presentation === 'nearest') {
          const game = globalThis.document.getElementById('game');
          if (game?.dataset?.rop2TitlePhase === 'title' && game?.dataset?.rop2TitlePaint?.includes('"v.1.0.1"')) {
            const working = Uint8Array.from(game.getContext('2d').getImageData(0, 0, 240, 400).data);
            const presented = new Uint8Array(c.width * c.height * 4);
            this.readPixels(0, 0, c.width, c.height, this.RGBA, this.UNSIGNED_BYTE, presented);
            globalThis.__s09TitleCapture = { working, presented };
            globalThis.requestAnimationFrame = () => 0;
          }
        }
        return res;
      };
    });

    const origin = `http://127.0.0.1:${server.address().port}`;
    await page.goto(`${origin}/?game=2`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => globalThis.__s09TitleCapture !== null, null, { timeout: 60_000 });

    const check = await page.evaluate(() => {
      const { working, presented } = globalThis.__s09TitleCapture;
      let versionGlyphPixels = 0;
      let badPresented = 0;
      let sampleWorking = null;
      let samplePresented = null;
      // Title_Render @0x38940..0x3894c draws "v.1.0.1" in 0x333333 (0x3186 ->
      // working [49, 48, 49]) across x = 100..139, y = 82..88.
      for (let y = 82; y <= 88; y += 1) {
        for (let x = 100; x <= 139; x += 1) {
          const wi = (y * 240 + x) * 4;
          if (working[wi] === 49 && working[wi + 1] === 48 && working[wi + 2] === 49) {
            versionGlyphPixels += 1;
            const gi = ((399 - y) * 240 + x) * 4;
            const pr = [presented[gi], presented[gi + 1], presented[gi + 2], presented[gi + 3]];
            if (!sampleWorking) {
              sampleWorking = [working[wi], working[wi + 1], working[wi + 2], working[wi + 3]];
              samplePresented = pr;
            }
            if (pr[0] !== 49 || pr[1] !== 49 || pr[2] !== 49 || pr[3] !== 255) badPresented += 1;
          }
        }
      }
      return { versionGlyphPixels, badPresented, sampleWorking, samplePresented };
    });

    assert.equal(check.versionGlyphPixels, 54, 'live Title_Render motion 1 paints 54 "v.1.0.1" glyph pixels at x=100..139, y=82..88');
    assert.deepEqual(check.sampleWorking, [49, 48, 49, 255], 'working #game raster holds bit-replicated 0x3186');
    assert.deepEqual(check.samplePresented, [49, 49, 49, 255], 'presented WebGL screen normalizes 0x3186 to RGB(49, 49, 49)');
    assert.equal(check.badPresented, 0, 'every live "v.1.0.1" glyph pixel presents as RGB(49, 49, 49)');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('S09-01 pack-2 gating: nativeNearestSurfaceFor only reads/normalizes 2D canvas frames for tag === "rop2"', () => {
  let getContextCalls = 0;
  const fakeCanvas = {
    width: 240,
    height: 400,
    getContext() {
      getContextCalls += 1;
      throw new Error('non-rop2 tag must not acquire a 2D readback context in nativeNearestSurfaceFor');
    },
  };
  let presentedArg = null;
  const fakeLayout = {
    sampleDpr() {},
    presenter: {
      present(arg) {
        presentedArg = arg;
        return true;
      },
    },
  };
  const rop1Surface = nativeNearestSurfaceFor(fakeCanvas, fakeLayout, 'rop1');
  assert.ok(rop1Surface);
  assert.equal(rop1Surface.present(), true);
  assert.equal(getContextCalls, 0);
  assert.equal(presentedArg, fakeCanvas);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s09-sms-consent-limit.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s09-sms-consent-limit", async () => {
/** S09-38 — the SMS consent counter gates re-entry after three failures.
 *
 *  Native:
 *  - NetMenu_KeyPressed state-23 OK @0x6ce3c-0x6ce54 branches to
 *    @0x6d118-0x6d128 which increments _iDidAgreeSmsCnt (strb), then runs
 *    OptMenu_saveFile @0x46690 and MenuFrame_OnMsgOpen(1).
 *  - OptMenu_saveFile @0x466ec stores that byte at offset 11 of the 12-byte
 *    "sob" record; OptMenu_ReadFile @0x4693c-0x46948 restores it.
 *  - NetMenu_select @0x6cad4-0x6cae4 compares the SIGNED counter with 2
 *    after acknowledging the no-save state 6: <= 2 opens the consent
 *    question (state 20), 3+ returns to the root instead.
 */


function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

/** One normal no-save visit: state 4 -> 6 -> consent 20 -> failure 23 -> OK. */
function visit(smsCount) {
  let machine = createRoP2NetManage({ hasRunSave: false, smsCount });
  let r = netManageKey(machine, 'OK'); // state 4 -> 6
  assert.equal(r.state.netState, 6);
  machine = r.state;
  r = netManageKey(machine, 'OK'); // state 6 gate
  if (r.effect === 'exit-root') return { openedConsent: false, count: r.state.smsAgreeCount };
  assert.equal(r.state.netState, 20);
  machine = r.state;
  r = netManageKey(machine, 'OK'); // consent Yes -> SMS request state 24
  assert.equal(r.state.netState, 24);
  machine = netManageFrame(r.state, 60001).state; // timeout -> failure notice 23
  assert.equal(machine.netState, 23);
  r = netManageKey(machine, 'OK'); // acknowledge failure: increment + root
  assert.equal(r.effect, 'exit-root');
  return { openedConsent: true, count: r.state.smsAgreeCount };
}

test('first three no-save visits ask consent; the fourth returns to the root (@0x6cad4)', () => {
  let count = 0;
  const opened = [];
  for (let i = 0; i < 4; i += 1) {
    const v = visit(count);
    opened.push(v.openedConsent);
    count = v.count;
  }
  assert.deepEqual(opened, [true, true, true, false]);
  assert.equal(count, 3); // three acknowledgements increment once each
});

test('the counter rides the sob byte 11 through save/load and the VM profile', () => {
  const vm = new RoP2GameSession({ maps: [], sprites: [], gamePack: ROP2_PACK, clearCount: 0 });
  assert.equal(vm.getRoP2SmsAgreeCount(), 0);
  vm.setRoP2SmsAgreeCount(3);
  const exported = vm.exportProfile();
  assert.equal(exported.smsAgreeCount, 3);

  const storage = fakeStorage();
  const published = {};
  const saves = createRoP2SavesAdapter({ storage, publish: (k, v) => { published[k] = String(v); } });
  assert.equal(saves.saveProfile(exported), true, published.rop2SaveError);
  const env = JSON.parse(storage.map.get('roomofprey2.save.sob'));
  const bytes = Uint8Array.from(env.sob.match(/../g), (h) => Number.parseInt(h, 16));
  assert.equal(decodeOptionSave(bytes).smsAgreeCount, 3); // OptMenu_saveFile 0x466ec

  const loaded = saves.loadProfile();
  assert.equal(loaded.smsAgreeCount, 3); // OptMenu_ReadFile 0x4693c

  const next = new RoP2GameSession({ maps: [], sprites: [], gamePack: ROP2_PACK, clearCount: 0 });
  next.importRoP2Profile(loaded);
  assert.equal(next.getRoP2SmsAgreeCount(), 3);
  assert.equal(next.exportProfile().smsAgreeCount, 3);
  assert.throws(() => next.setRoP2SmsAgreeCount(256), /u8/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s09-sms-consent-persistence.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s09-sms-consent-persistence", async () => {
/** S09-38 — SMS consent count persistence before exit-root.
 *
 *  Native NetMenu_KeyPressed @0x6d118-0x6d128 increments _iDidAgreeSmsCnt
 *  and calls OptMenu_saveFile @0x46690 before returning to root.
 *  Native NetMenu_select @0x6cadc-0x6cae4 opens consent only when
 *  signed count <= 2 (so exactly 3 consent attempts occur).
 *
 *  Both title options host (applyRoP2TitleNetManage) and in-game menu host
 *  (applyNetManageResult) must propagate and persist count before handling
 *  exit-root effect.
 */


function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('S09-38 in-game menu host propagates and persists SMS count across visits', () => {
  const storage = fakeStorage();
  const saves = createRoP2SavesAdapter({ storage, publish: () => {} });
  let profileCount = 0;

  const host = {
    smsAgreeCount: () => saves.readSmsAgreeCount(),
    onSmsCount: (val) => { profileCount = val; },
    onSmsAck: (val) => saves.saveSmsAgreeCount(val),
    onChange: () => {},
  };

  const menu = createRoP2NativeMenu(host);

  function openNetManage() {
    menu.open(4);
    for (let i = 0; i < 7; i += 1) menu.key('down');
    menu.key('OK');
    assert.equal(menu.state.netmanage.netState, 4);
  }

  // Visit 1 (in-game default): state 6 OK hands off to title state 20
  openNetManage();
  menu.key('OK'); // 4 -> 6
  assert.equal(menu.state.netmanage.netState, 6);
  const handoff = menu.key('OK'); // S23-R6-01: in-game state 6 -> handoff to title state 20
  assert.deepEqual(handoff.intent, { type: 'netmanage-handoff', targetState: 20 });
  assert.equal(menu.state.netmanage, null, 'in-game state 6 handoff clears netmanage');

  // Handed-off out-of-game title flow: Visits 1-4 SMS persistence
  menu.syncExternal({ inGame: false });

  // Visit 1 (out-of-game): 4 -> 6 -> 20 -> 24
  openNetManage();
  menu.key('OK'); // 4 -> 6
  assert.equal(menu.state.netmanage.netState, 6);
  menu.key('OK'); // 6 -> 20 (count 0 <= 2)
  assert.equal(menu.state.netmanage.netState, 20);
  menu.key('OK'); // 20 -> 24
  assert.equal(menu.state.netmanage.netState, 24);
  // HideNotify / error lands on state 23
  menu.networkHide();
  assert.equal(menu.state.netmanage.netState, 23);
  let res = menu.key('OK'); // state 23 ack -> exit-root
  assert.equal(res.intent.type, 'exit-root');
  assert.equal(profileCount, 1, 'host.onSmsCount received count 1');
  assert.equal(saves.readSmsAgreeCount(), 1, 'sob byte 11 persisted count 1');

  // Visit 2
  openNetManage();
  assert.equal(menu.state.netmanage.smsAgreeCount, 1, 'second visit inherits count 1');
  menu.key('OK'); // 4 -> 6
  menu.key('OK'); // 6 -> 20 (count 1 <= 2)
  assert.equal(menu.state.netmanage.netState, 20);
  menu.key('OK'); // 20 -> 24
  menu.networkHide();
  assert.equal(menu.state.netmanage.netState, 23);
  res = menu.key('OK'); // state 23 ack
  assert.equal(profileCount, 2);
  assert.equal(saves.readSmsAgreeCount(), 2);

  // Visit 3
  openNetManage();
  assert.equal(menu.state.netmanage.smsAgreeCount, 2);
  menu.key('OK'); // 4 -> 6
  menu.key('OK'); // 6 -> 20 (count 2 <= 2)
  assert.equal(menu.state.netmanage.netState, 20);
  menu.key('OK'); // 20 -> 24
  menu.networkHide();
  res = menu.key('OK'); // state 23 ack
  assert.equal(profileCount, 3);
  assert.equal(saves.readSmsAgreeCount(), 3);

  // Visit 4: count is 3 (> 2), state 6 OK exits straight to root without consent
  openNetManage();
  assert.equal(menu.state.netmanage.smsAgreeCount, 3);
  menu.key('OK'); // 4 -> 6
  res = menu.key('OK'); // state 6 OK with count 3 exits to root
  assert.equal(res.intent.type, 'exit-root');
  assert.equal(menu.state.netmanage, null, 'bypassed consent state 20');
});

test('S09-38 netManageKey state 23 returns nextSmsCount and updated state', () => {
  const s = { ...createRoP2NetManage(), netState: 23, smsAgreeCount: 0 };
  const r = netManageKey(s, 'OK');
  assert.equal(r.nextSmsCount, 1);
  assert.equal(r.state.smsAgreeCount, 1);
  assert.equal(r.effect, 'exit-root');
  assert.equal(r.ack, true);
});

test('P2L3e-INT-01 R1-02: SMS count is not propagated or persisted on non-ack keys when smsAgreeCount >= 1', () => {
  // Native NetMenu_KeyPressed @0x6d118..0x6d128 saves only on state 23 acknowledgement (byte++ -> OptMenu_saveFile @0x46690).
  // Non-ack keys (navigation, selections before state 23) must never call host.onSmsCount or onSmsAck.
  const storage = fakeStorage();
  const saves = createRoP2SavesAdapter({ storage, publish: () => {} });
  let smsCountCalls = 0;
  let smsAckCalls = 0;

  const host = {
    smsAgreeCount: () => 1,
    onSmsCount: () => { smsCountCalls += 1; },
    onSmsAck: (val) => { smsAckCalls += 1; saves.saveSmsAgreeCount(val); },
    onChange: () => {},
  };

  const menu = createRoP2NativeMenu(host);
  menu.syncExternal({ inGame: false });
  menu.open(4);
  for (let i = 0; i < 7; i += 1) menu.key('down');
  menu.key('OK'); // opens netmanage state 4
  assert.equal(menu.state.netmanage.netState, 4);

  // Press intermediate keys before reaching state 23 ack
  menu.key('OK'); // state 4 -> 6
  assert.equal(menu.state.netmanage.netState, 6);
  menu.key('OK'); // state 6 -> 20 (consent popup)
  assert.equal(menu.state.netmanage.netState, 20);
  menu.key('left'); // toggle cursor in state 20
  menu.key('right'); // toggle cursor in state 20
  menu.key('OK'); // state 20 -> 24 (connecting)
  assert.equal(menu.state.netmanage.netState, 24);

  // No count propagation or persistence should have occurred on any of these keys
  assert.equal(smsCountCalls, 0, 'onSmsCount must not be called on intermediate keys');
  assert.equal(smsAckCalls, 0, 'onSmsAck must not be called on intermediate keys');

  // Trigger error/hide to enter state 23 (failure / retry ack)
  menu.networkHide();
  assert.equal(menu.state.netmanage.netState, 23);
  assert.equal(smsCountCalls, 0, 'onSmsCount still not called before state 23 ack');

  // State 23 OK (acknowledgement): exactly one count and ack call occurs
  const res = menu.key('OK');
  assert.equal(res.intent.type, 'exit-root');
  assert.equal(smsCountCalls, 1, 'onSmsCount called exactly once on state 23 ack');
  assert.equal(smsAckCalls, 1, 'onSmsAck called exactly once on state 23 ack');
  assert.equal(saves.readSmsAgreeCount(), 2, 'persisted count incremented to 2');
});

test('P2L3e-INT-01 R1-02: applyRoP2TitleNetManage in app.js only calls rop2SetSmsCount and saveSmsAgreeCount on state 23 ack', () => {
  // Native NetMenu_KeyPressed @0x6d118..0x6d128 saves only on state 23 acknowledgement (byte++ -> OptMenu_saveFile @0x46690).
  const appSrc = fs.readFileSync(new URL('../src/packs/rop2/index.js', __TESTS_URL), 'utf8');
  const ast = parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if ((node.type === 'FunctionDeclaration' || node.type === 'FunctionExpression') && node.id?.name === 'applyRoP2TitleNetManage') found = node;
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  assert.ok(found, 'applyRoP2TitleNetManage exists in app.js');
  const fnSrc = appSrc.slice(found.start, found.end);

  let setCountCalls = 0;
  let saveCountCalls = 0;
  let lastSmsCount = null;
  let lastSavedCount = null;

  const sandbox = {
    rop2SetSmsCount: (count) => {
      setCountCalls += 1;
      lastSmsCount = count;
    },
    rop2Host: {
      saves: {
        saveSmsAgreeCount: (count) => {
          saveCountCalls += 1;
          lastSavedCount = count;
        },
      },
    },
    rop2: { session: { exportProfile: () => ({}) } },
    rop2OptOverlay: { netmanage: null },
    paintRoP2TitleOptions: () => {},
    closeRoP2TitleOptions: () => {},
    rop2ApplyNetworkCadence: () => {},
    Number,
  };
  vm.runInNewContext(`${fnSrc}; this.apply = applyRoP2TitleNetManage;`, sandbox);

  // 1. Non-ack result with state.smsAgreeCount seeded: must NOT call rop2SetSmsCount or saveSmsAgreeCount
  const nonAckResult = {
    state: { netState: 6, smsAgreeCount: 1, smsCount: 1 },
    effect: 'none',
  };
  sandbox.apply(nonAckResult);
  assert.equal(setCountCalls, 0, 'rop2SetSmsCount must not be called on non-ack result');
  assert.equal(saveCountCalls, 0, 'saveSmsAgreeCount must not be called on non-ack result');

  // 2. State 23 ack result: calls rop2SetSmsCount and saveSmsAgreeCount
  const ackResult = {
    state: { netState: 23, smsAgreeCount: 2, smsCount: 2 },
    effect: 'exit-root',
    ack: true,
    nextSmsCount: 2,
  };
  sandbox.apply(ackResult);
  assert.equal(setCountCalls, 1, 'rop2SetSmsCount called exactly once on state 23 ack');
  assert.equal(lastSmsCount, 2, 'rop2SetSmsCount called with nextSmsCount');
  assert.equal(saveCountCalls, 1, 'saveSmsAgreeCount called exactly once on state 23 ack');
  assert.equal(lastSavedCount, 2, 'saveSmsAgreeCount called with nextSmsCount');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s10-r2-menu-touch-tail.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s10-r2-menu-touch-tail", async () => {
      const extractFunction = __imp_0_extractFunction;
/** Pack-2 S10-05 (round 2): a notebook tap changes the picture on the NEXT owner frame.
 *
 * Native ELF libroomofprey2.arm32:
 *  - GameMenu_SetElementFunc @0x45ce4 installs Process = GameMenu_Process @0x45988, which is a
 *    bare `bx lr`, and Render = GameMenu_Render @0x49918.
 *  - GameMenu_Render draws drawBack @0x4991c, drawTitleIcon @0x49920, drawCancel @0x49924 and only
 *    then tests MainFrame_isTouchState @0x49928 and tail-calls GameMenu_checkTouchPoint @0x4993c:
 *    a stored tap changes the selection AFTER that frame's picture was drawn.
 *  - CharMenu_Render @0x2fd0c (drawBg/drawCancel, then isTouchState @0x2fd60 / checkTouchPoint
 *    @0x2fd7c) and KeywordMenu_Render @0x5a830 (drawCancel @0x5a890, isTouchState @0x5a894,
 *    checkTouchPoint @0x5a8b0) have the same post-draw touch phase.
 *
 * The test drives the production host (routeRoP2LogicalTap, rop2GameSlice, rop2MenuTouchFrame,
 * rop2MenuRenderTailTouch) with the production notebook model and key latch; the scheduled paint
 * is a recorder that logs the selection the picture is drawn from.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('guest words: GameMenu_Process is bx lr; Render draws, then isTouchState / checkTouchPoint', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(BIN.readUInt32LE(0x45988), 0xe12fff1e, 'GameMenu_Process: bx lr');
  // GameMenu_Render @0x49918: three draws, then bl isTouchState @0x49928, tail b checkTouchPoint @0x4993c
  for (const addr of [0x4991c, 0x49920, 0x49924, 0x49928]) {
    assert.equal(BIN.readUInt32LE(addr) >>> 24 & 0x0f, 0x0b, `bl at ${addr.toString(16)}`);
  }
  assert.equal(BIN.readUInt32LE(0x4993c) >>> 24, 0xea, 'tail b GameMenu_checkTouchPoint @0x4993c');
});

function makeHost() {
  const dataset = {};
  const latch = createRoP2KeyLatch();
  const menu = createRoP2NativeMenu({ keyLatch: latch, onClearTouchPoint: () => rop2TakeTouchPoint(latch) });
  const painted = []; // the notebook tab each scheduled picture is drawn from
  const unscheduled = []; // immediate repaints (renderRoP2MenuFrame calls)
  let stepped = 0;
  const session = {
    gameFrameCount: 0,
    snapshot: () => ({ wait: null, queue: [] }),
    stepMainFrame() { stepped += 1; session.gameFrameCount += 1; },
  };
  const sandbox = {
    canvas: { dataset, width: 240, height: 400 },
    rop2KeyLatch: latch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2Menu: menu,
    rop2GameStarted: true,
    rop2SoftkeyStarted: true,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2WorldSaveModalInput: () => false,
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2OptOverlay: false,
    rop2CollectionHub: { status: () => ({ mounted: false }), tick() {} },
    rop2Host: {
      audio: { noteGesture() {}, handle() {} },
      title: { tick() {} },
      select: { tick() {} },
      acquisition: { tick() {} },
      gameover: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
      credits: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    },
    rop2Hud: { eventZonesOf: () => ({}) },
    hitTestRoP2IdleBottom: (x, y) => (x >= 200 && y >= 384 && y <= 400 ? { key: 'CLR', action: 'notebook' } : null),
    document: { getElementById: () => null },
    executeRoP2MenuIntent: async () => {},
    installRoP2DefaultFrameRate: () => {},
    renderRoP2MenuFrame: async () => { unscheduled.push(menu.snapshot().tab); },
    rop2MenuTouchBusy: false,
    rop2: { session, advanceRoomTick: () => false },
    rop2VmFn: (name) => session[name],
    getRoP2FrameSliceMs: () => 50,
    rop2AccrueInheritedMenuPlaytime: () => false,
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    rop2MenuAnimPending: false,
    rop2PublishWaitState: () => {},
    // The scheduled notebook paint draws from the model as it stands, like renderRoP2MenuFrame.
    rop2RepaintScheduled: async () => { painted.push(menu.snapshot().tab); },
    rop2EventTouchFrameHead: () => {},
    syncRoP2SurfaceTransitions: () => {},
    drainRoP2Audio: () => {},
    rop2PreGameTouchFrameHead: () => {},
    rop2SessionTickedThisSlice: false,
    ROP2_DRAW_BACK: {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => {},
  };
  const fns = ['routeRoP2LogicalTap', 'rop2MenuTouchFrame', 'rop2MenuRenderTailTouch', 'rop2GameSlice']
    .map((name) => extractFunction(APP_SRC, name));
  vm.runInNewContext(
    `${fns.join('\n\n')}
    this.routeRoP2LogicalTap = routeRoP2LogicalTap;
    this.rop2GameSlice = rop2GameSlice;`,
    sandbox,
  );
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  return {
    menu, latch, painted, unscheduled, dataset, session, sandbox, flush,
    stepped: () => stepped,
    tap: (x, y) => sandbox.routeRoP2LogicalTap(x, y),
    async slice() {
      sandbox.rop2GameSlice(50);
      await flush();
    },
  };
}

test('S10-05: the tap frame paints the OLD tab, the next frame the new one (root notebook over a choice)', async () => {
  const h = makeHost();
  h.menu.open(-1, { selectPopup: true }); // restricted root, default tab 1
  assert.equal(h.menu.snapshot().tab, 1);
  await h.tap(98, 200); // keyword icon, inside the tab-2 zone
  assert.deepEqual(h.latch.touch, { x: 98, y: 200 }, 'the press only parks the point');
  assert.equal(h.menu.snapshot().tab, 1, 'nothing changes at input time');

  await h.slice();
  assert.deepEqual(h.painted, [1], 'GameMenu_Render draws the old selection before its touch tail');
  assert.equal(h.menu.snapshot().tab, 2, 'the tail GameMenu_checkTouchPoint then applied the tap');
  assert.equal(h.latch.touch, null, 'the tap was consumed exactly once');
  assert.deepEqual(h.unscheduled, [], 'no immediate post-touch repaint exposes the new model early');

  await h.slice();
  assert.deepEqual(h.painted, [1, 2], 'the following owner frame paints the new selection');
});

test('S10-05: a tap on the cancel zone closes at the tail; the room repaint is the only extra paint', async () => {
  const h = makeHost();
  h.menu.open(-1);
  await h.tap(200, 372);
  await h.slice();
  assert.deepEqual(h.painted, [0], 'the closing frame still drew the notebook');
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.unscheduled.length, 1, 'a closed menu hands the canvas back to the room once');
});

test('S10-05: the notebook frame still counts MainFrame and a point parked under the previous owner dies on it', async () => {
  const h = makeHost();
  h.menu.open(-1);
  await h.tap(5, 5); // a miss: the tail still clears the stored point
  await h.slice();
  assert.equal(h.latch.touch, null);
  assert.equal(h.stepped(), 1, 'MainFrame_Process runs for the notebook frame');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s10-r2-notebook-close-over-choice.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s10-r2-notebook-close-over-choice", async () => {
/** Pack-2 S10-01 (round 2): a notebook closed over a pending choice keeps the live frame rate.
 *
 * Native ELF libroomofprey2.arm32:
 *  - GameMenu_Close @0x49940: `bl EventMgr_isSelectPopup` @0x49964, `bne 0x49980`
 *    @0x4996c. A nonzero result tails EventMgr_OnMsgEvent @0x39b9c (0x49984);
 *    only the zero arm reaches GameFrame_SetElementFunc @0x432f4 (`b` @0x4997c).
 *  - GameFrame_SetElementFunc @0x432f4: its `bl MyTimer_setFrameRateDefault`
 *    @0x43304 is the only caller of that setter, so a close over a pending
 *    choice never reinstalls the saved gameplay rate.
 *  - EventMgr_isSelectPopup @0x397d8: [em+0x16] == 4 and [em+0x18] == -1 / > 0.
 *  - MyTimer_setTimer @0x68c04 (via MainFrame_ShowNotify @0x5c078) leaves the
 *    live period at the 20 fps menu rate (MyTimer_setFrameRateMenu @0x68b4c).
 *
 * The test drives the production close sites of src/app.js (the keyboard
 * notebook listener and rop2MenuTouchFrame) with the real notebook model and
 * the real cadence module.
 */


const appSrc = fs.readFileSync(new URL('../src/packs/rop2/index.js', __TESTS_URL), 'utf8');

function extractFunction(src, name) {
  const asyncStart = src.indexOf(`async function ${name}(`);
  const start = asyncStart >= 0 ? asyncStart : src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name} not found in app.js`);
  let depth = 0;
  for (let i = src.indexOf('{', start); i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error(`${name} is not closed`);
}

/** The keydown listener of the open notebook (queues the key, drains the queue). */
function extractNotebookKeyListener(src) {
  const marker = 'rop2MenuKeyConsumed = true;';
  const at = src.indexOf(marker);
  assert.ok(at >= 0, 'notebook key listener not found');
  const addEvt = src.lastIndexOf("document.addEventListener('keydown'", at);
  const arrow = src.indexOf('(event) => {', addEvt);
  let depth = 0;
  for (let i = src.indexOf('{', arrow); i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(arrow, i + 1);
    }
  }
  throw new Error('notebook key listener is not closed');
}

function makeHost() {
  const audio = [];
  const menu = createRoP2NativeMenu({});
  const sandbox = {
    canvas: { dataset: {} },
    rop2Menu: menu,
    rop2GameStarted: true,
    rop2SoftkeyStarted: true,
    rop2MenuKeyConsumed: false,
    rop2MenuTouchBusy: false,
    rop2MenuTapDraining: false,
    rop2MenuTapQueue: [],
    rop2InputLive: () => true,
    rop2BrowserKeyIntent,
    executeRoP2MenuIntent: async () => {},
    renderRoP2MenuFrame: async () => {},
    installRoP2DefaultFrameRate,
    rop2Host: { audio: { noteGesture() {}, handle: (e) => audio.push(e) } },
    document: { addEventListener() {} },
  };
  vm.runInNewContext(
    `${extractFunction(appSrc, 'rop2MenuTouchFrame')}
    ${extractFunction(appSrc, 'drainRoP2MenuTapQueue')}
    this.rop2MenuTouchFrame = rop2MenuTouchFrame;
    this.keyListener = ${extractNotebookKeyListener(appSrc)};`,
    sandbox,
  );
  return {
    menu, audio, sandbox,
    async key(key) {
      sandbox.keyListener({ key, preventDefault() {} });
      while (sandbox.rop2MenuTapQueue.length || sandbox.rop2MenuTapDraining) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    },
    touch: (x, y) => sandbox.rop2MenuTouchFrame(x, y),
  };
}

/** The state after a hide/show: ShowNotify left the 20 fps menu rate; the saved speed is 7 fps. */
function stageStuckRate() {
  setRoP2NetworkCadence(false);
  setRoP2DefaultFrameSliceMs(142);
  installRoP2MenuFrameRate();
  assert.equal(getRoP2FrameSliceMs(), 50, 'ShowNotify -> MyTimer_setTimer leaves 50 ms');
}

function resetCadence() {
  setRoP2NetworkCadence(false);
  setRoP2DefaultFrameSliceMs(50);
  installRoP2DefaultFrameRate();
}

const CANCEL_TAP = [200, 372]; // GameMenu cancel zone: closes the root notebook
const gameFrameCalls = (h) => h.audio.filter((e) => e.type === 'gameFrameSetElement').length;

test('S10-01: keyboard close over a pending choice keeps the live 50 ms (GameMenu_Close @0x4996c)', async () => {
  try {
    const h = makeHost();
    stageStuckRate();
    h.menu.open(-1, { selectPopup: true });
    await h.key('Escape');
    assert.equal(h.menu.isOpen(), false, 'the notebook closed');
    assert.equal(getRoP2FrameSliceMs(), 50, 'EventMgr_isSelectPopup != 0 -> no GameFrame_SetElementFunc, period stays 50');
    assert.equal(gameFrameCalls(h), 0, 'GameFrame_SetElementFunc side effects are not run');
  } finally { resetCadence(); }
});

test('S10-01: touch close over a pending choice keeps the live 50 ms (GameMenu_Close @0x4996c)', async () => {
  try {
    const h = makeHost();
    stageStuckRate();
    h.menu.open(-1, { selectPopup: true });
    await h.touch(...CANCEL_TAP);
    assert.equal(h.menu.isOpen(), false, 'the notebook closed');
    assert.equal(getRoP2FrameSliceMs(), 50, 'the choice keeps running at the post-ShowNotify 50 ms');
    assert.equal(gameFrameCalls(h), 0);
  } finally { resetCadence(); }
});

test('S10-01: a close without a pending choice still reinstalls the saved rate (@0x4997c -> @0x43304)', async () => {
  try {
    const hk = makeHost();
    stageStuckRate();
    hk.menu.open(-1);
    await hk.key('Escape');
    assert.equal(hk.menu.isOpen(), false);
    assert.equal(getRoP2FrameSliceMs(), 142, 'keyboard close: GameFrame_SetElementFunc -> setFrameRateDefault');
    assert.equal(gameFrameCalls(hk), 1);

    const ht = makeHost();
    stageStuckRate();
    ht.menu.open(-1);
    await ht.touch(...CANCEL_TAP);
    assert.equal(ht.menu.isOpen(), false);
    assert.equal(getRoP2FrameSliceMs(), 142, 'touch close: same install');
    assert.equal(gameFrameCalls(ht), 1);
  } finally { resetCadence(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s10-r2-select-pause-wall.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s10-r2-select-pause-wall", async () => {
      const extractFunction = __imp_0_extractFunction;
/** Pack-2 S10-04 (round 2): opening the notebook over a timed choice keeps the countdown time
 * since the last rendered frame.
 *
 * Native ELF libroomofprey2.arm32:
 *  - EventMgr_KeyPressed @0x3d29c: CLR (0x3d44c-0x3d464) and '7'/'9'
 *    (0x3d330-0x3d348) call EventMgr_STimerPause(1) at the wall time of the delivered key,
 *    before the notebook opens.
 *  - EventMgr_STimerPause @0x3a25c: limit > 0 gate (0x3a270-0x3a278), same-flag no-op
 *    (0x3a280-0x3a288); the pause edge (0x3a2a8-0x3a2cc) stores
 *    accum := accum - anchor + MC_knlCurrentTime() (0x3a2b0), the resume edge
 *    (0x3a298-0x3a2a0) only rewrites the anchor.
 *  - EventMgr_drawSelect @0x3d8fc: the pause flag test (0x3da94-0x3daa4) branches to
 *    STimerPause(0) (0x3dc54) and then drawSTimer (0x3db2c) runs: the first resumed frame
 *    shows and expiry-tests the folded accum.
 *
 * The test drives the production host (rop2GameSlice, the app.js select seam selectBack, the
 * '7'/'9' openRoP2ShortMenu, rop2FoldSelectTimerWall) with the real select adapter and the
 * real RoP2GameSession select clock.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('guest words: STimerPause gates, pause edge and resume edge', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x3a278, 0xda000015, 'limit > 0 gate: ble'],
    [0x3a284, 0xe1530000, 'same-flag test: cmp [em+0x3b0], r0'],
    [0x3a290, 0xe5c403b0, 'strb flag -> [em+0x3b0]'],
    [0x3a298, 0xeb00fe33, 'resume edge: bl MC_knlCurrentTime'],
    [0x3a2b0, 0xeb00fe2d, 'pause edge: bl MC_knlCurrentTime'],
    [0x3a2bc, 0xe0562002, 'pause edge: subs accum - anchor'],
    [0x3a2c4, 0xe0922000, 'pause edge: adds + now'],
  ];
  for (const [addr, w, why] of pins) assert.equal(BIN.readUInt32LE(addr), w, `${addr.toString(16)}: ${why}`);
});

function bareTimedSelect(timerSec) {
  const s = new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP2_PACK, clearCount: 0 });
  s.funcQueue = [{ id: 0, pc: 0, instructions: [{ opcode: 65, operands: Uint8Array.from([timerSec, 0, 1, 2, 40, 41]), offset: 0 }] }];
  s.pump();
  assert.equal(s.wait, 'select');
  assert.equal(s.select.timerTotalSec, timerSec);
  return s;
}

/** The production select seam + pause fold + short-menu opener, extracted from app.js as text. */
function makeSeams(rop2, canvas, clock, sample) {
  const start = APP_SRC.indexOf('// ---- select (op64/65) seam ----');
  const end = APP_SRC.indexOf('// ---- acquisition popup seam ----', start);
  assert.ok(start >= 0 && end > start, 'select seam text found in app.js');
  const opened = [];
  const body = `
    const rop2VmFn = (name) => {
      const fn = rop2.session?.[name];
      if (typeof fn !== 'function') throw new Error('missing ' + name);
      return fn;
    };
    const Date = { now: () => clock.now };
    let rop2FrameLastSample = sample.at;
    const openRoP2SelectMenuOverSelect = async (...args) => { opened.push(args); };
    const openRoP2NativeMenu = async () => false;
    ${extractFunction(APP_SRC, 'rop2FoldSelectTimerWall')}
    ${extractFunction(APP_SRC, 'openRoP2ShortMenu')}
    const seam = {
      ${APP_SRC.slice(start, end)}
    };
    return { seam, openRoP2ShortMenu, setSample(v) { rop2FrameLastSample = v; } };`;
  const made = new Function('rop2', 'canvas', 'clock', 'sample', 'opened', body)(rop2, canvas, clock, sample, opened);
  return { ...made, opened };
}

function makeHost(session, clock) {
  const canvas = { dataset: {}, width: 240, height: 400 };
  const rop2 = { session, advanceRoomTick: () => false };
  const rop2Host = {
    title: { tick() {} },
    acquisition: { tick() {} },
    gameover: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    credits: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    audio: { noteGesture() {}, handle() {} },
  };
  const rop2Hud = { eventZones: {
    left: { x0: 0, x1: 40, y0: 383, y1: 398 },
    right: { x0: 198, x1: 238, y0: 383, y1: 398 },
  } };
  const host = buildHostHarness()(
    rop2, canvas, createRoP2KeyLatch(), rop2Host, rop2Hud,
    { isOpen: () => false }, { open: false }, 0, rop2SkyIgnoresHash, { isCurrent: () => true }, 1,
    rop2NativeKeyForBrowserKey, rop2KeyIntent,
  );
  const sample = { at: 0 };
  const seams = makeSeams(rop2, canvas, clock, sample);
  const adapter = createRoP2SelectAdapter({ canvas, publish: () => {}, session: seams.seam });
  adapter.mount();
  rop2Host.select = adapter;
  return { host, adapter, ...seams };
}

/** One admitted frame at wall time `at` that charges `ms` (rop2FrameOwnerOnce: sample = frame start). */
function frame(h, clock, at, ms) {
  clock.now = at;
  h.setSample(at);
  h.host.rop2GameSlice(ms);
}

test('S10-04: CLR keeps the 13 ms between the last frame (988 ms) and the key (1001 ms): 13 s shown', () => {
  const clock = { now: 0 };
  const s = bareTimedSelect(15);
  const h = makeHost(s, clock);
  frame(h, clock, 1000, 988);
  assert.equal(s.select.timerElapsedMs, 988, 'the last admitted frame charged 988 ms');
  clock.now = 1013; // CLR arrives 13 ms after that frame
  assert.equal(h.adapter.handleKey('CLR'), 'back');
  assert.equal(h.opened.length, 1, 'the notebook opens over the choice (production selectBack seam)');
  assert.equal(s.select.timerPaused, true);
  assert.equal(s.select.timerElapsedMs, 1001, 'STimerPause pause edge: accum includes the 13 ms before the key');
  // 60 s notebook dwell: no frame reaches the select; first resumed frame reanchors.
  frame(h, clock, 61013 + 16, 16);
  assert.equal(s.select.timerPaused, false, 'resumed');
  assert.equal(s.select.timerElapsedMs, 1001, 'the resumed frame and the dwell charge nothing');
  assert.equal(rop2SelectTimerValue(15, s.select.timerElapsedMs).displaySeconds, 13, 'the first resumed draw shows 13');
});

test('S10-04: a second pause while paused does not charge again (same-flag no-op @0x3a284)', () => {
  const clock = { now: 0 };
  const s = bareTimedSelect(15);
  const h = makeHost(s, clock);
  frame(h, clock, 1000, 988);
  clock.now = 1013;
  h.adapter.handleKey('CLR');
  clock.now = 1500;
  h.adapter.handleKey('CLR');
  assert.equal(s.select.timerElapsedMs, 1001);
});

test('S10-04: the 7 / 9 shortcuts charge the same partial interval (@0x3d330-0x3d348)', async () => {
  for (const key of ['7', '9']) {
    const clock = { now: 0 };
    const s = bareTimedSelect(15);
    const h = makeHost(s, clock);
    frame(h, clock, 1000, 988);
    clock.now = 1013;
    assert.equal(await h.openRoP2ShortMenu(key), `short-menu-${key === '7' ? 1 : 2}`);
    assert.equal(s.select.timerElapsedMs, 1001, `key ${key}`);
    assert.equal(s.select.timerPaused, true);
  }
});

test('S10-04: a pause that folds the countdown past its end commits on the first resumed frame (drawSTimer @0x3db2c)', () => {
  const clock = { now: 0 };
  const s = bareTimedSelect(15);
  const h = makeHost(s, clock);
  frame(h, clock, 1000, 13990);
  assert.equal(s.select.closePhase, 0, 'still open at 13990 ms (display 1 s)');
  clock.now = 1012;
  h.adapter.handleKey('CLR');
  assert.equal(s.select.timerElapsedMs, 14002);
  frame(h, clock, 9000, 50);
  assert.ok(s.select.closePhase >= 1, 'the resumed frame draws the timer and takes the expiry commit');
  assert.equal(s.select.confirmedIndex, 0);
});

test('S10-04: an untimed choice charges nothing at the pause edge (limit gate @0x3a278)', () => {
  const clock = { now: 0 };
  const s = bareTimedSelect(0);
  s.select.timerTotalSec = 0;
  const h = makeHost(s, clock);
  frame(h, clock, 1000, 50);
  clock.now = 1013;
  h.adapter.handleKey('CLR');
  assert.equal(s.select.timerElapsedMs ?? 0, 0, 'untimed: STimerPause limit gate @0x3a278');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s10-r2-touch-confirm-fade.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s10-r2-touch-confirm-fade", async () => {
/** Pack-2 S10-02 (round 2): a tap that confirms the choice closes its box on the tap frame.
 *
 * Native ELF libroomofprey2.arm32:
 *  - timerCB @0x68c60 runs MainFrame_Process @0x68c80 (MainFrame[0] += 1,
 *    @0x5bf9c) BEFORE MainFrame_Render @0x68c84.
 *  - EventMgr_Render @0x3fb08 services the stored touch at 0x3fcb8..0x3fcc4
 *    (MainFrame_isTouchState -> EventMgr_checkTouchPoint @0x39b04) before
 *    tickEvent (0x3fb5c) and drawSelect (0x3fc04). A tap on the current row is
 *    the OK key (EventMgr_checkTouchSelect @0x3999c -> @0x39ad4), whose confirm
 *    arm (0x3d3a0-0x3d3dc) tail-calls EventMgr_keyPressedInTextBox; on the typed
 *    last page that reaches EventMgr_initTextBox @0x3a3b8, `str #0,[MainFrame]`
 *    @0x3a410.
 *  - EventMgr_drawSelect @0x3d8fc steps its close phase at the tail
 *    (0x3dbf8-0x3dc20) only when MainFrame[0] & 1 == 0: the tap frame's word is
 *    already 0, so phase 1 -> 2 right on the tap frame. A key confirm lands
 *    between frames, the next Process makes the word 1: phases 1,1,2,2,...
 *    => key 15 frames incl. the closing one, tap 14.
 *
 * The test drives the production host (rop2GameSlice, routeRoP2LogicalTap, the
 * rop2EventTouchFrame head, the app.js select seam), the real select adapter and
 * the real boot/VM select commit.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ASSETS2 = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS2, 'maps.json')) && fs.existsSync(path.join(ASSETS2, 'manifest.json'));
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('guest words: Process before Render, touch before drawSelect, initTextBox zero, tail parity test', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x68c80, 0xebffccc5, 'timerCB: bl MainFrame_Process'],
    [0x68c84, 0xebffcae0, 'timerCB: bl MainFrame_Render (after Process)'],
    [0x3fcb8, 0xeb0070a8, 'EventMgr_Render: bl MainFrame_isTouchState'],
    [0x3fcc4, 0xebffe78e, 'EventMgr_Render: bl EventMgr_checkTouchPoint'],
    [0x3a410, 0xe5805000, 'initTextBox: str #0,[MainFrame]'],
    [0x3dc00, 0xe3130001, 'drawSelect tail: tst MainFrame[0],#1'],
  ];
  for (const [addr, w, why] of pins) assert.equal(BIN.readUInt32LE(addr), w, `${addr.toString(16)}: ${why}`);
});

function makeBootRenderer() {
  const base = new URL('../public/assets2/', __TESTS_URL);
  const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', base), 'utf8'));
  const dims = new Map(manifest.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {}, fillRect() {}, drawImage() {}, fillText() {},
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }; },
    putImageData() {},
  };
  const renderer = {
    ctx,
    async loadImage(src) {
      const dim = dims.get(src) ?? { width: 1, height: 1 };
      return { __id: src, width: dim.width, height: dim.height, px: new Uint8ClampedArray(dim.width * dim.height * 4) };
    },
  };
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(new URL(name, base), 'utf8'));
  return { renderer, fetchJson };
}

/** The production select seam (app.js rop2Session: selectState / selectConfirm / ...), extracted as text. */
function makeSelectSeam(rop2, canvas) {
  const start = APP_SRC.indexOf('// ---- select (op64/65) seam ----');
  const end = APP_SRC.indexOf('// ---- acquisition popup seam ----', start);
  assert.ok(start >= 0 && end > start, 'select seam text found in app.js');
  const body = `
    const rop2VmFn = (name) => {
      const fn = rop2.session?.[name];
      if (typeof fn !== 'function') throw new Error('missing ' + name);
      return fn;
    };
    return {
      ${APP_SRC.slice(start, end)}
    };`;
  return new Function('rop2', 'canvas', 'openRoP2SelectMenuOverSelect', body)(rop2, canvas, () => {});
}

/** The opening tutorial choice (op64/65) with the host wired like startRoP2. */
async function bootHostAtSelect({ typed }) {
  const { renderer, fetchJson } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const session = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  for (let n = 0; n < 5000 && session.wait !== 'select'; n += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
  }
  assert.equal(session.wait, 'select', 'the opening tutorial choice');
  boot.tickDialogueReveal(); // arm the body box
  if (typed) {
    for (let i = 0; i < 40 && !boot.dialogueRevealState().complete; i += 1) boot.tickDialogueReveal();
    assert.equal(boot.dialogueRevealState().complete, true, 'the question is fully typed');
  }

  const canvas = { dataset: {}, width: 240, height: 400 };
  const rop2KeyLatch = createRoP2KeyLatch();
  const rop2 = { session, advanceRoomTick: () => false };
  const rop2Host = {
    title: { tick() {} },
    acquisition: { tick() {} },
    gameover: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    credits: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    audio: { noteGesture() {}, handle() {} },
  };
  const rop2Hud = { eventZones: {
    left: { x0: 0, x1: 40, y0: 383, y1: 398 },
    right: { x0: 198, x1: 238, y0: 383, y1: 398 },
  } };
  const factory = buildHostHarness();
  const host = factory(
    rop2, canvas, rop2KeyLatch, rop2Host, rop2Hud,
    { isOpen: () => false }, { open: false }, 0, rop2SkyIgnoresHash, { isCurrent: () => true }, 1,
    rop2NativeKeyForBrowserKey, rop2KeyIntent,
  );
  // The production select adapter over the production app.js select seam.
  const seam = makeSelectSeam(rop2, canvas);
  const adapter = createRoP2SelectAdapter({ canvas, publish: () => {}, session: seam });
  adapter.mount();
  rop2Host.select = adapter;
  return { boot, session, host, rop2KeyLatch, adapter, seam };
}

function rowCenter(seam, row) {
  const sel = seam.selectState();
  const geometry = rop2SelectGeometryFromTexts(sel.options.map((o) => String(o.labelText ?? '')), {
    lcdW: 240, lcdH: 400, showY: seam.selectShowY(),
  });
  const r = geometry.rows[row];
  return { x: Math.floor(r.x + r.w / 2), y: Math.floor(r.y + r.h / 2) };
}

/** closePhase each slice leaves for the paint, until the choice closes. */
async function fadeFrames(session, host, { first = [] } = {}) {
  const seen = [...first];
  for (let f = 0; f < 24 && session.wait === 'select'; f += 1) {
    host.rop2GameSlice();
    await Promise.resolve();
    seen.push(session.wait === 'select' ? session.select.closePhase : 'closed');
    if (session.wait !== 'select') break;
  }
  return seen;
}

const SKIP = !HAVE_ASSETS2 && 'public/assets2 not staged';
const TOUCH_FADE = [1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 'closed'];
const KEY_FADE = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 'closed'];

test('S10-02: tapping the highlighted row of a fully typed question closes in 14 frames (EventMgr_Render @0x3fcb8)', { skip: SKIP }, async () => {
  const { session, host, rop2KeyLatch, seam } = await bootHostAtSelect({ typed: true });
  const p = rowCenter(seam, session.select.selected);
  await host.routeRoP2LogicalTap(p.x, p.y);
  assert.deepEqual(rop2KeyLatch.touch, { x: p.x, y: p.y }, 'the press only parks the point');
  assert.equal(session.select.closePhase, 0, 'nothing is committed at input time');
  assert.deepEqual(await fadeFrames(session, host), TOUCH_FADE);
});

test('S10-02: the tap frame itself ends on the reset word, so its drawSelect tail steps 1 -> 2 (@0x3dc00)', { skip: SKIP }, async () => {
  const { session, host, seam } = await bootHostAtSelect({ typed: true });
  const p = rowCenter(seam, session.select.selected);
  await host.routeRoP2LogicalTap(p.x, p.y);
  host.rop2GameSlice();
  await Promise.resolve();
  assert.equal(session.select.closePhase, 1, 'the tap frame draws phase 1');
  assert.equal(session.gameFrameCount, 0, 'MainFrame[0] is the initTextBox zero at the end of the tap frame (even)');
  host.rop2GameSlice();
  assert.equal(session.select.closePhase, 2, 'the tap frame tail stepped: the next frame draws phase 2');
  host.rop2GameSlice();
  assert.equal(session.select.closePhase, 2, 'odd word: no step');
});

test('S10-02: a keyboard confirm lands between frames and keeps 15 frames (unchanged)', { skip: SKIP }, async () => {
  const { session, host, adapter } = await bootHostAtSelect({ typed: true });
  assert.equal(adapter.handleKey('OK'), 'confirm');
  assert.equal(session.gameFrameCount, 0, 'initTextBox zero between frames');
  assert.deepEqual(await fadeFrames(session, host), KEY_FADE.slice(0, 15));
});

test('S10-02: a tap while the question still types does not touch MainFrame (no initTextBox)', { skip: SKIP }, async () => {
  const { session, host, seam } = await bootHostAtSelect({ typed: false });
  const word = session.gameFrameCount;
  const p = rowCenter(seam, session.select.selected);
  await host.routeRoP2LogicalTap(p.x, p.y);
  host.rop2GameSlice();
  await Promise.resolve();
  assert.equal(session.select.closePhase, 1);
  assert.equal(session.gameFrameCount, word + 1, 'only the frame head step: the typed-out box stays up');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s10-r3-01-choice-textbox-lifetime.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s10-r3-01-choice-textbox-lifetime", async () => {
      const extractFunction = __imp_0_extractFunction;
/** S10-01 — Choice retirement preserves the live question textbox until
 *  EventMgr_initTemp / initTextBox, and paints GameMenu_drawClrMenu on the
 *  phase-8 retirement render only.
 *
 * Native rules in libroomofprey2.arm32:
 *   - EventMgr_Render @0x3fb08:
 *     0x3fbec..0x3fbf4 queries EventMgr_isTalkState @0x39570 ([em+0x7e] != -1)
 *     and branches to 0x3fde0..0x3fe00 to draw the live question BEFORE
 *     0x3fbf8..0x3fc08 queries EventMgr_isSelectPopup @0x397d8 ([em+0x16] == 6),
 *     calls EventMgr_drawSelect @0x3d8fc, and calls GameMenu_drawClrMenu @0x47304.
 *   - EventMgr_drawSelect @0x3d8fc:
 *     at 0x3d918..0x3d920 (`cmp r3, #8; bge 0x3dc60`) -> 0x3dc68 calls
 *     EventMgr_closeEvtPopup @0x39780 without drawing backdrop, timer, or rows,
 *     then returns to EventMgr_Render @0x3fc08 which still draws CLR on that
 *     retirement frame.
 *   - EventMgr_closeEvtPopup @0x39780..0x397a8:
 *     invalidates only popup fields +0x16/+0x17/+0x18; textId +0x7e stays live
 *     when an early OK revealed rather than closed the question textbox.
 *   - EventMgr_tickEvent @0x3fa04:
 *     the frame after retirement (frame 16) resumes the script token and parks
 *     on op21, still drawing the retained question (with isSelectPopup == 0,
 *     so SKIP replaces the select-menu band and CLR is omitted); frame 17 runs
 *     EventMgr_initTemp @0x3fa4c -> @0x3bcbc (retiring the old textbox),
 *     dispatches the next condition chunk, and returns 0 at 0x3fa64 so
 *     EventMgr_Render @0x3fb64 exits before painting (retaining frame 16).
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'));
function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}
const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function extractSelectSeamMethods(src) {
  const start = src.indexOf('// ---- select (op64/65) seam ----');
  const end = src.indexOf('// ---- acquisition popup seam ----', start);
  assert.ok(start >= 0 && end > start, 'select popup seam methods found in src/app.js');
  return src.slice(start, end);
}

async function createChoiceLifetimeRig() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const contentJson = readJson(path.join(ASSETS, 'content.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const spies = {
    renderRoom: 0,
    paintDialogue: 0,
    lastDialoguePaint: null,
    selectPaint: 0,
    lastSelectAudit: null,
    ctxOps: 0,
  };
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    globalAlpha: 1,
    fillStyle: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    rect() {},
    fill() { spies.ctxOps += 1; },
    roundRect() {},
    fillText() { spies.ctxOps += 1; },
    fillRect() { spies.ctxOps += 1; },
    drawImage() { spies.ctxOps += 1; },
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() { spies.ctxOps += 1; },
  };
  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src) {
      const d = dims.get(src) ?? { width: 1, height: 1 };
      const p = Promise.resolve({ __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) });
      renderer.cache.set(src, p);
      return p;
    },
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(ASSETS, name)),
    href: 'http://localhost/?game=2',
  });

  const realRenderRoom = boot.renderRoom.bind(boot);
  const realPaintDialogue = boot.paintDialogue.bind(boot);
  boot.renderRoom = async (...args) => {
    spies.renderRoom += 1;
    return realRenderRoom(...args);
  };
  boot.paintDialogue = (...args) => {
    spies.paintDialogue += 1;
    const res = realPaintDialogue(...args);
    spies.lastDialoguePaint = res;
    return res;
  };

  const fakeBankImg = { width: 24, height: 24, px: new Uint8ClampedArray(24 * 24 * 4) };
  const guiBank = Array.from({ length: 20 }, () => fakeBankImg);
  const fakeFont = {
    ready: true,
    measure: (s) => String(s ?? '').length * 10,
    drawText: () => { spies.ctxOps += 1; },
    drawGlyph: () => { spies.ctxOps += 1; },
  };
  const fakeAssets = {
    banks: { 0: guiBank, 1: guiBank, 2: guiBank, 3: guiBank, GUI: guiBank },
    font: fakeFont,
  };

  const rop2Host = {
    title: { tick() {}, paint() {}, paintMenuFrameBack() {}, status: () => ({ mounted: false }) },
    select: null,
    acquisition: null,
    gameover: { tick() {}, stepFrame() {}, paint() {}, status: () => ({ mounted: false, running: false }) },
    credits: { tick() {}, stepFrame() {}, paint() {}, status: () => ({ mounted: false, running: false }) },
    audio: { noteGesture() {}, handle() {} },
  };

  const rop2KeyLatch = createRoP2KeyLatch();
  const code = `
let rop2SessionTickedThisSlice = false;
let rop2EventReturnFrame = false;
let rop2GameStarted = true;
let rop2OptOverlay = null;
let rop2Mini = null;
let rop2RouteBusy = false;
let rop2ScenePaintInFlight = false;
let rop2FirstDrawPending = false;
let rop2WorldOkDue = false;
let rop2CollSaveStep = 0;
let rop2WorldSaveStep = 0;
let rop2WorldNav = null;
let rop2WorldNavPublished = '';
let rop2PrevWait = null;
let rop2FrameDue = 0;
let rop2FrameLastSample = 0;
let rop2FrameBusy = false;
let rop2MenuAnimPending = false;
let rop2RepaintChain = Promise.resolve();
let rop2DialoguePaging = { key: null, pageIndex: 0, pageCount: 0, hasMore: false };
const rop2CollectionHub = { status: () => ({ mounted: false }), tick() {}, paint() {} };
const rop2Menu = { isOpen: () => false };
const rop2Qm = { open: false };
const gate = { isCurrent: () => true };
const token = 's10-01';

function getRoP2FrameSliceMs() { return 50; }
function installRoP2DefaultFrameRate() { return 50; }
function rop2EventTouchFrameHead() {}
function rop2PreGameTouchFrameHead() {}
function rop2WorldTouchFrameHead() {}
function rop2WorldNavStale() { return false; }
function rop2ResetWorldNav() {}
function rop2PublishNavCursor() {}
function rop2PublishRoomCursor() {}
function rop2WorldData() { return {}; }
function cursorHandoffRescanRoP2(c) { return { cursor: c, hover: null, edgeDir: -1 }; }
function rop2GameFrameKeyProcFrame() {}
function rop2ReplayLatchedWorldOk() {}
function rop2RunWorldOkDone() {}
function rop2PollRoomTimerAfterInput() { return false; }
function rop2DrawBackStep() {}
function drainRoP2Audio() {}
function rop2FinishWorldDispatchJournal() {}
function rop2WorldSaveAdvance() {}
function rop2CollectionSaveAdvance() {}
function rop2SaveTouchFrameHead() {}
function rop2ConsumeMenuHandoff() {}
function publishRoP2BandAudit() {}
function paintRoP2RoomTimerHud() {}
function paintRoP2WorldSavePopupHud() {}
function paintRoP2QuickMenuPanel() {}
async function renderRoP2MenuFrame() {}
async function openRoP2SelectMenuOverSelect() {}
function paintRoP2TitleOptions() {}
function paintRoP2MiniFrame() {}
function rop2FoldSelectTimerWall() {}

function rop2VmFn(name) {
  const fn = rop2.session?.[name];
  if (typeof fn !== 'function') throw new Error('missing ' + name);
  return fn;
}

const rop2Session = {
  ${extractSelectSeamMethods(APP_SRC)}
  ${extractSeamMethods(APP_SRC)}
};

${extractFunction(APP_SRC, 'rop2PublishWaitState')}
${extractFunction(APP_SRC, 'rop2DialogueKey')}
${extractFunction(APP_SRC, 'syncRoP2DialoguePaging')}
${extractFunction(APP_SRC, 'rop2RepaintAfterTap')}
${extractFunction(APP_SRC, 'rop2RepaintScheduled')}
${extractFunction(APP_SRC, 'rop2RepaintNow')}
${extractFunction(APP_SRC, 'paintRoP2Overlays')}
${extractFunction(APP_SRC, 'rop2PaintFrame')}
${extractFunction(APP_SRC, 'ensureRoP2GameOverMount')}
${extractFunction(APP_SRC, 'ensureRoP2CreditsMount')}
${extractFunction(APP_SRC, 'syncRoP2SurfaceTransitions')}
${extractFunction(APP_SRC, 'rop2GameSlice')}
${extractFunction(APP_SRC, 'rop2FrameOwnerOnce')}

return {
  rop2Session,
  rop2RepaintAfterTap,
  setPrevWait: (w) => { rop2PrevWait = w; },
  async stepFrame(nowMs) {
    rop2FrameDue = 0;
    const ran = await rop2FrameOwnerOnce(nowMs);
    await rop2RepaintChain;
    return ran;
  },
};
`;

  const host = new Function(
    'rop2', 'canvas', 'rop2Host', 'rop2KeyLatch',
    'rop2DialoguePageView', 'rop2TextBoxWrapWidth',
    code,
  )(boot, canvas, rop2Host, rop2KeyLatch, rop2DialoguePageView, rop2TextBoxWrapWidth);

  const realSelect = createRoP2SelectAdapter({
    canvas,
    ctx,
    publish: (k, v) => { canvas.dataset[k] = String(v); },
    session: host.rop2Session,
    assets: () => fakeAssets,
  });
  realSelect.mount();
  rop2Host.select = {
    ...realSelect,
    paint() {
      spies.selectPaint += 1;
      const res = realSelect.paint();
      spies.lastSelectAudit = res;
      return res;
    },
  };

  const realAcq = createRoP2AcquisitionAdapter({
    canvas,
    ctx,
    publish: (k, v) => { canvas.dataset[k] = String(v); },
    session: host.rop2Session,
    content: () => boot.content ?? contentJson,
    assets: () => fakeAssets,
  });
  realAcq.mount();
  rop2Host.acquisition = realAcq;

  // Reach shipped first-play SCR_M_00 F24+431 (untimed tutorial choice, body 118)
  // via normal opening progression without injecting any game flags.
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  for (let n = 0; n < 5000 && s.wait !== 'select'; n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.wait, 'select');
  assert.equal(s.mapId, 0);
  assert.equal(s.dialogue?.textId, 118);
  assert.deepEqual(s.select?.selectIds, [2, 3]);

  // Arm the freshly entered select textbox as the frame before first choice tick does.
  boot.advanceRoomTick();
  await host.rop2RepaintAfterTap();
  host.setPrevWait('select');

  const resetSpies = () => {
    spies.renderRoom = 0;
    spies.paintDialogue = 0;
    spies.lastDialoguePaint = null;
    spies.selectPaint = 0;
    spies.lastSelectAudit = null;
    spies.ctxOps = 0;
  };

  return { boot, session: s, canvas, host, rop2Host, spies, resetSpies };
}

test('S10-01: ELF pins EventMgr_Render talk->select->drawClrMenu order and closeEvtPopup preserving textId +0x7e', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // EventMgr_Render @0x3fbec..0x3fc08:
  assert.equal(blTarget(0x3fbec), 0x39570, '0x3fbec: bl EventMgr_isTalkState @0x39570');
  assert.equal(blTarget(0x3fbf8), 0x397d8, '0x3fbf8: bl EventMgr_isSelectPopup @0x397d8');
  assert.equal(blTarget(0x3fc04), 0x3d8fc, '0x3fc04: bl EventMgr_drawSelect @0x3d8fc');
  assert.equal(blTarget(0x3fc08), 0x47304, '0x3fc08: bl GameMenu_drawClrMenu @0x47304');

  // EventMgr_closeEvtPopup @0x39780..0x397a8 writes only +0x16/+0x17/+0x18 (mvn #0 / #0), never +0x7e.
  for (let va = 0x39780; va <= 0x397a8; va += 4) {
    const insn = u32(va);
    assert.notEqual(insn & 0x0fff, 0x007e, `closeEvtPopup @0x${va.toString(16)} must not touch textId +0x7e`);
  }
});

test('S10-01: early OK on fresh-play SCR_M_00 F24+431 draws question 118 + CLR on frame 15, question 118 without CLR on op21 frame 16, retains frame 16 on handoff frame 17, and first draws 119 on frame 18', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { boot, session: s, canvas, host, rop2Host, spies, resetSpies } = await createChoiceLifetimeRig();
  const question118 = s.dialogue.rawText;
  let nowMs = 1000;

  // Type two scheduled choice frames so question 118 is mid-typing, then confirm early with OK.
  await host.stepFrame(nowMs);
  nowMs += 50;
  await host.stepFrame(nowMs);
  const mid = boot.dialogueRevealState();
  assert.ok(mid.armed && mid.cursor > 0 && mid.cursor < mid.glyphs, 'question 118 is mid-typing before early OK');

  assert.equal(rop2Host.select.handleKey('OK'), 'confirm');
  assert.equal(boot.dialogueRevealState().lastKey, 'reveal', 'early OK reveals question 118 without initTextBox');
  assert.equal(boot.dialogueRevealState().complete, true);

  // Advance close-fade frames 1..14 (phases 1,1,2,2,...,7,7).
  for (let f = 1; f <= 14; f += 1) {
    resetSpies();
    nowMs += 50;
    await host.stepFrame(nowMs);
    assert.equal(s.wait, 'select', `fade frame ${f} stays in select wait`);
  }

  // Frame 15: phase-8 retirement render.
  // Draws question 118 (under select-menu chrome) and GameMenu_drawClrMenu, without choice rows/backdrop.
  resetSpies();
  nowMs += 50;
  await host.stepFrame(nowMs);
  assert.equal(s.wait, null, 'frame 15 retired the choice popup before pumping next opcode');
  assert.equal(s.select, null, 'frame 15 cleared select owner');
  assert.equal(s.dialogue?.textId, 118, 'frame 15 preserves live question 118 (+0x7e)');
  assert.equal(spies.renderRoom, 1, 'frame 15 renders the room once');
  assert.equal(spies.paintDialogue, 1, 'frame 15 paints retained question 118');
  assert.equal(spies.lastDialoguePaint?.drawn, mid.glyphs, 'frame 15 draws all glyphs of question 118');
  assert.equal(spies.lastDialoguePaint?.chrome?.owner, 'select-menu', 'frame 15 drawTextFrame still sees isSelectPopup == 1');
  assert.equal(spies.lastSelectAudit?.kind, 'rop2-select-clr', 'frame 15 paints GameMenu_drawClrMenu without choice rows/backdrop');
  assert.deepEqual(spies.lastSelectAudit?.audit?.map((d) => d.kind), ['rect', 'image'], 'frame 15 draws only the 9px CLR band and GUI[12] icon');
  assert.equal(spies.lastSelectAudit?.audit?.[1]?.child, 12, 'frame 15 draws GUI[12] CLR icon');
  assert.equal(s.selectRetiredThisFrame, true, 'frame 15 marks phase-8 retirement render');

  // Frame 16: script resumes and parks on op21; retained question 118 still draws, without CLR.
  resetSpies();
  nowMs += 50;
  await host.stepFrame(nowMs);
  assert.equal(s.wait, 'yield', 'frame 16 executed op21 and parked on yield');
  assert.equal(s.selectRetiredThisFrame, false, 'phase-8 retirement flag cleared after frame 15');
  assert.equal(s.dialogue?.textId, 118, 'frame 16 still preserves question 118 before op21 initTemp');
  assert.equal(s.dialogue?.rawText, question118);
  assert.equal(spies.renderRoom, 1, 'frame 16 renders the room once');
  assert.equal(spies.paintDialogue, 1, 'frame 16 paints retained question 118');
  assert.equal(spies.lastDialoguePaint?.drawn, mid.glyphs, 'frame 16 draws all glyphs of question 118');
  assert.equal(spies.lastDialoguePaint?.chrome?.owner, 'event-skip', 'frame 16 drawTextFrame sees isSelectPopup == 0 (SKIP label)');
  assert.equal(rop2Host.select.plan(), null, 'frame 16 has no CLR or select plan');
  assert.equal(spies.lastSelectAudit, null, 'frame 16 does not paint GameMenu_drawClrMenu');

  // Frame 17: op21 handoff frame runs initTemp (retiring 118) + dispatches 119, returning 0 before paint.
  resetSpies();
  nowMs += 50;
  await host.stepFrame(nowMs);
  assert.equal(s.op21HandoffFrame, true, 'frame 17 is the op21 handoff frame');
  assert.equal(s.wait, 'dialogue', 'frame 17 dispatched next condition chunk');
  assert.equal(s.dialogue?.textId, 119, 'initTemp retired 118 and installed question 119');
  assert.equal(spies.renderRoom, 0, 'frame 17 skips Map_drawMap (retaining frame 16 picture)');
  assert.equal(spies.paintDialogue, 0, 'frame 17 skips drawText (retaining frame 16 picture)');
  assert.equal(spies.ctxOps, 0, 'frame 17 performs zero canvas draws');

  // Frame 18: first frame that ticks and draws question 119.
  resetSpies();
  nowMs += 50;
  await host.stepFrame(nowMs);
  assert.equal(s.op21HandoffFrame, false);
  assert.equal(s.dialogue?.textId, 119);
  assert.equal(spies.renderRoom, 1, 'frame 18 renders room once');
  assert.equal(spies.paintDialogue, 1, 'frame 18 first paints question 119');
  assert.equal(canvas.dataset.rop2DialogueText, s.dialogue.rawText);
});

test('S10-01: typed-out question closes at commit OK, so frame 15 draws CLR only and frame 16 draws neither question nor CLR', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { boot, session: s, host, rop2Host, spies, resetSpies } = await createChoiceLifetimeRig();
  let nowMs = 1000;

  for (let i = 0; i < 40 && !boot.dialogueRevealState().complete; i += 1) {
    nowMs += 50;
    await host.stepFrame(nowMs);
  }
  assert.equal(boot.dialogueRevealState().complete, true, 'question 118 finished typing before OK');

  assert.equal(rop2Host.select.handleKey('OK'), 'confirm');
  assert.equal(boot.dialogueRevealState().lastKey, 'close', 'typed-out commit runs initTextBox immediately');

  for (let f = 1; f <= 14; f += 1) {
    nowMs += 50;
    await host.stepFrame(nowMs);
  }

  // Frame 15: closed textbox draws no question, but phase-8 retirement still draws CLR.
  resetSpies();
  nowMs += 50;
  await host.stepFrame(nowMs);
  assert.equal(s.wait, null);
  assert.equal(s.dialogue, null, 'already-closed textbox is not retained past retirement');
  assert.equal(spies.paintDialogue, 0, 'frame 15 skips drawText when +0x7e was closed at commit');
  assert.equal(spies.lastSelectAudit?.kind, 'rop2-select-clr', 'frame 15 still draws GameMenu_drawClrMenu');

  // Frame 16: neither question nor CLR.
  resetSpies();
  nowMs += 50;
  await host.stepFrame(nowMs);
  assert.equal(s.wait, 'yield');
  assert.equal(s.dialogue, null);
  assert.equal(spies.paintDialogue, 0);
  assert.equal(spies.lastSelectAudit, null);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
