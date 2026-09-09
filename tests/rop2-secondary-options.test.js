/** Pack-2 secondary-menu surface fixes, group 3 (options):
 *  F-01 row 7 opens the NetManage leaf, F-02 speed drives frame cadence,
 *  F-03 vibration pulses only when enabling. Each behavior test FAILS on
 *  the pre-fix port.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';

import {
  createRoP2Options, cycleOption, optionIntents, synchOptions,
  OPTION_SPEED_FPS, OPTION_SPEED_PERIOD_MS,
} from '../src/game/rop2/options.js';
import {
  getRoP2FrameSliceMs, getRoP2DefaultFrameSliceMs, setRoP2FrameSliceMs,
  applyRoP2FrameRateIntent, stageRoP2FrameRateIntent, installRoP2DefaultFrameRate,
  installRoP2MenuFrameRate, installRoP2NetFrameRate,
} from '../src/game/rop2/cadence.js';
import {
  optMenuTapOutcome, optMenuKeyVerdict,
  secondaryCancelZoneAt, secondarySubtitleAt,
} from '../src/ui/rop2/secondary.js';
import {
  createRoP2NetManage, netManageKey, netManageTap, netManageFrame, netManageConnectingTick, ROP2_NETMANAGE_TOUCH,
} from '../src/ui/rop2/netmanage.js';
import { ROP2_NETMANAGE, describeRoP2NetManageDraw } from '../src/render/rop2/secondary.js';
import { describeRoP2MenuDraw, paintRoP2Menu } from '../src/render/rop2/menu.js';
import { createRoP2NativeMenu, resolveRoP2MenuAction } from '../src/ui/rop2/menu.js';
import { createRoP2SavesAdapter } from '../src/ui/rop2/host/saves.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';

const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8')));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', import.meta.url), 'utf8'));
const connEntry = spritesJson.sprites.find((s) => s.name === 's/SPR_CONN');
const connRec = parseSpriteRecord(Uint8Array.from(connEntry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), connEntry.name);
const connBank = (() => {
  const rec = manifest.records.find((r) => r.name === 'i/IMG_CONN');
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) };
  });
})();
const BIN = fs.readFileSync(new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', import.meta.url));
const u32 = (va) => BIN.readUInt32LE(va);
const texts = (bank) => content.textBanks[bank].entries;

/* ---------------- F-03: vibrate only when enabling ---------------- */

test('F-03 guest words: SM_Vibrator early-outs when the gate is 0', () => {
  assert.equal(u32(0x46b3c), 0xe3a00f7d, 'mov r0,#500 @0x46b3c');
  assert.equal(u32(0x7197c), 0xe5d23000, 'ldrb gate @0x7197c');
  assert.equal(u32(0x71980), 0xe3530000, 'cmp r3,#0 @0x71980');
  assert.equal(u32(0x71984), 0x012fff1e, 'bxeq lr @0x71984');
});

test('F-03 row-5 change vibrates 500ms only when the NEW value is on', () => {
  const on = createRoP2Options([1, 1, 1, 2, 0, 0, 0, 0]);
  const enable = cycleOption(on, 5, 'right');
  assert.equal(enable.state.values[5], 1);
  assert.deepEqual(enable.feedback.filter((f) => f.type === 'vibrate'), [{ type: 'vibrate', ms: 500 }]);
  const off = cycleOption(enable.state, 5, 'right');
  assert.equal(off.state.values[5], 0);
  assert.deepEqual(off.feedback.filter((f) => f.type === 'vibrate'), [], 'disabling pulses nothing');
  const wrap = cycleOption(createRoP2Options([1, 1, 1, 2, 0, 1, 0, 0]), 5, 'left');
  assert.equal(wrap.state.values[5], 0);
  assert.deepEqual(wrap.feedback.filter((f) => f.type === 'vibrate'), [], 'LEFT off pulses nothing');
});

/* ---------------- F-02: speed drives the frame slice ---------------- */

test('F-02 guest words: speed table + tail-branch into changeDefaultFps', () => {
  // VA 0x8d488 lives in .data (VA 0x8c848 -> file 0x8b848), so file offset 0x8c488.
  assert.deepEqual([...BIN.subarray(0x8c488, 0x8c48d)], [7, 10, 13, 16, 19]);
  assert.equal(u32(0x46808), 0xea0088bf, 'b MyTimer_changeDefaultFps @0x46808');
  assert.deepEqual([...OPTION_SPEED_FPS], [7, 10, 13, 16, 19]);
  assert.deepEqual([...OPTION_SPEED_PERIOD_MS], [142, 100, 76, 62, 52]);
});

test('F-02 row-3 intents carry fps + periodMs for every index', () => {
  const cases = [[0, 7, 142], [1, 10, 100], [2, 13, 76], [3, 16, 62], [4, 19, 52]];
  for (const [v, fps, periodMs] of cases) {
    assert.deepEqual(optionIntents(3, v), [{ type: 'frameRate', fps, periodMs }]);
  }
});

test('F-02 cadence store: 50ms default, frameRate intents apply, junk ignored', () => {
  assert.equal(getRoP2FrameSliceMs(), 50);
  try {
    assert.equal(applyRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 7, periodMs: 142 }), 142);
    assert.equal(getRoP2FrameSliceMs(), 50, 'active menu rate remains 50ms (MyTimer_setFrameRateMenu @0x68b4c)');
    assert.equal(getRoP2DefaultFrameSliceMs(), 142, 'default rate staged at 142ms (MyTimer_changeDefaultFps @0x68b0c)');
    assert.equal(applyRoP2FrameRateIntent({ type: 'bgmEnabled', enabled: true }), null);
    assert.equal(applyRoP2FrameRateIntent({ type: 'frameRate', periodMs: 0 }), null);
    assert.equal(applyRoP2FrameRateIntent({ type: 'frameRate', periodMs: -5 }), null);
    assert.equal(applyRoP2FrameRateIntent(null), null);
    assert.equal(getRoP2FrameSliceMs(), 50, 'junk never moves the quantum');
    assert.equal(setRoP2FrameSliceMs(52), 52);
    assert.throws(() => setRoP2FrameSliceMs(0), /period/);
  } finally {
    setRoP2FrameSliceMs(50);
  }
});

test('S06-16: OptMenu_setValue @0x46788 row 3 tail-calls MyTimer_changeDefaultFps @0x68b0c which stages default without changing live period until GameFrame_SetElementFunc @0x43304', () => {
  // MyTimer_changeDefaultFps @0x68b0c stores only to _mTimer+0x10 (0x68b1c: strd r0, r1, [r2, #0x10]):
  assert.equal(u32(0x68b1c), 0xe1c201f0, 'strd r0, r1, [r2, #0x10] in MyTimer_changeDefaultFps');
  // GameFrame_SetElementFunc @0x432f4 calls MyTimer_setFrameRateDefault @0x43304:
  assert.equal(u32(0x43304), 0xeb009608, 'bl MyTimer_setFrameRateDefault in GameFrame_SetElementFunc');

  // Verify staging vs install:
  setRoP2FrameSliceMs(52); // e.g. 19fps currently running
  try {
    assert.equal(stageRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 7, periodMs: 142 }), 142);
    assert.equal(getRoP2FrameSliceMs(), 52, 'live quantum must stay at previous 52ms while menu is open');
    assert.equal(getRoP2DefaultFrameSliceMs(), 142, 'default quantum staged at 142ms');

    // Menu exit (GameFrame_SetElementFunc) installs the default:
    assert.equal(installRoP2DefaultFrameRate(), 142);
    assert.equal(getRoP2FrameSliceMs(), 142, 'live quantum becomes staged default on GameFrame install');
  } finally {
    setRoP2FrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

test('S06-18: MainFrame_ShowNotify @0x5c048 forces 20fps (50ms) on resume via MyTimer_setTimer @0x68c04 while retaining selected default', () => {
  // MainFrame_ShowNotify @0x5c048 calls MyTimer_setTimer @0x5c078:
  assert.equal(u32(0x5c078), 0xeb0032e1, 'bl MyTimer_setTimer in MainFrame_ShowNotify');
  // MyTimer_setTimer @0x68c04 tail calls MyTimer_setFrameRateMenu @0x68b4c:
  assert.equal(u32(0x68c50), 0xeaffffbd, 'b MyTimer_setFrameRateMenu in MyTimer_setTimer');

  // Verify: selected 7fps (142ms) is staged in default, but resume forces 50ms:
  setRoP2FrameSliceMs(142);
  stageRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 7, periodMs: 142 });
  try {
    assert.equal(getRoP2FrameSliceMs(), 142);
    assert.equal(getRoP2DefaultFrameSliceMs(), 142);

    // On resume (MainFrame_ShowNotify): live period is forced to 50ms
    setRoP2FrameSliceMs(50);
    assert.equal(getRoP2FrameSliceMs(), 50, 'live period forced to 50ms (20fps) on resume');
    assert.equal(getRoP2DefaultFrameSliceMs(), 142, 'staged default preserved at 142ms');

    // Subsequent GameFrame install restores the staged default:
    assert.equal(installRoP2DefaultFrameRate(), 142);
    assert.equal(getRoP2FrameSliceMs(), 142, 're-entry to GameFrame restores selected 142ms');
  } finally {
    setRoP2FrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

test('S07-01: MyTimer_setTimer @0x68c04 tail-calls MyTimer_setFrameRateMenu @0x68b4c (50ms); net sets 200ms @0x68b58', () => {
  // MyTimer_setFrameRateMenu @0x68b4c sets r0=0x14 (20fps = 50ms):
  assert.equal(u32(0x68b4c), 0xe3a00014, 'mov r0, #0x14 in MyTimer_setFrameRateMenu');
  // MyTimer_setFrameRateNet @0x68b58 sets r0=5 (5fps = 200ms):
  assert.equal(u32(0x68b58), 0xe3a00005, 'mov r0, #5 in MyTimer_setFrameRateNet');

  try {
    // Menu frame rate installs 50ms:
    assert.equal(installRoP2MenuFrameRate(), 50);
    assert.equal(getRoP2FrameSliceMs(), 50);

    // Net frame rate installs 200ms:
    assert.equal(installRoP2NetFrameRate(), 200);
    assert.equal(getRoP2FrameSliceMs(), 200);

    // Staging / applying frameRate option while in menu only stages default, leaving menu at 50ms:
    installRoP2MenuFrameRate();
    assert.equal(applyRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 7, periodMs: 142 }), 142);
    assert.equal(getRoP2FrameSliceMs(), 50, 'active menu slice remains 50ms');
    assert.equal(getRoP2DefaultFrameSliceMs(), 142, 'default slice is staged at 142ms');
  } finally {
    setRoP2FrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

/* ---------------- F-01: row 7 opens NetManage ---------------- */

test('F-01 guest words: row-7 touch opens NetMenu state 4', () => {
  assert.equal(u32(0x47690), 0xe3a05001, 'mov r5,#1 (_iFromDsp) @0x47690');
  assert.equal(u32(0x476a8), 0xe3a01004, 'mov r1,#4 (state) @0x476a8');
  assert.equal(u32(0x476ac), 0xeb0094a0, 'bl NetMenu_OnStateMsgOpen @0x476ac');
});

test('F-01 guest words: state-4 select without KGData lands on state 6', () => {
  assert.equal(u32(0x6ca90), 0xe3500000, 'cmp r0,#0 (isExistKGData) @0x6ca90');
  assert.equal(u32(0x6ca94), 0x0a000056, 'beq state-6 arm @0x6ca94');
});

test('F-01 guest words: NetManage box/rows geometry', () => {
  assert.equal(u32(0x6abec), 0xe35700c8, 'cmp W,#200 (frame-w clamp) @0x6abec');
  assert.equal(u32(0x6abe0), 0xe2421028, 'frame y = y-0x28 @0x6abe0');
  assert.equal(u32(0x6ad9c), 0xe241103f, 'frame y = msgY-0x3f @0x6ad9c');
  assert.equal(u32(0x6ad00), 0xe2811059, 'rows y = CY+0x59 @0x6ad00');
  assert.equal(u32(0x6ad08), 0xe3a02042, 'rows w = 0x42 @0x6ad08');
  assert.equal(u32(0x6ad10), 0xe3a03010, 'rows h = 0x10 @0x6ad10');
  assert.equal(u32(0x6af38), 0x004c4c4c, 'unselected label #4c4c4c @0x6af38');
  assert.equal(u32(0x6cc80), 0xea000035, 'state-6 keys share the state-4 arm @0x6cc80');
});

test('F-01 row-7 activation reports net-manage on both surfaces', () => {
  assert.deepEqual(optMenuTapOutcome(120, 274, 7), { row: 7, action: 'net-manage' });
  assert.deepEqual(optMenuKeyVerdict(-5, 7), { action: 'net-manage' });
  assert.deepEqual(optMenuKeyVerdict(0x35, 7), { action: 'net-manage' });
  assert.deepEqual(optMenuKeyVerdict(-5, 0), { action: 'noop' });
  assert.deepEqual(optMenuTapOutcome(120, 274, 3), { row: 7, action: 'move-cursor' });
});

test('F-01 shared table carries the decoded NetManage geometry', () => {
  assert.deepEqual({ ...ROP2_NETMANAGE.box.frame }, { x: 0, y: 160, w: 240, h: 80, style: 1, alphaPct: 0x50 });
  assert.deepEqual({ ...ROP2_NETMANAGE.box.text }, { x: 120, y: 195, strWidth: 200, mode: 'center' });
  assert.deepEqual({ ...ROP2_NETMANAGE.ok.frame }, { x: 0, y: 137, w: 240, h: 126, style: 1, alphaPct: 0x50 });
  assert.deepEqual({ ...ROP2_NETMANAGE.okcancel }, {
    frame: { x: 0, y: 137, w: 240, h: 126, style: 1, alphaPct: 0x50 },
    frameY: 137, msgY: 170,
  });
  assert.deepEqual({ ...ROP2_NETMANAGE.rows }, {
    x0: 75, x1: 165, y: 289, w: 66, h: 16, anchor: 0x11, labelDy: 3,
    colorSelected: '#ffffff', colorUnselected: '#4c4c4c',
  });
});

test('F-01 NetManage machine: 4 -> 6 -> 20 -> 23 -> root', () => {
  let s = createRoP2NetManage();
  assert.deepEqual({ ...s }, { netState: 4, cursor: 1, connCell: 0, connStartedMs: null, paintConn: null });
  // State 4: OK -> 6 (browser has no KGData), CLR -> Options.
  s = netManageKey(s, 'OK').state;
  assert.equal(s.netState, 6);
  assert.equal(netManageKey(createRoP2NetManage(), 'CLR').effect, 'options');
  assert.equal(netManageKey(s, 'left').state.netState, 6, 'L/R ignored on boxes');
  // State 6: OK -> 20, CLR -> exit-to-root (MenuFrame_OnMsgOpen(1)).
  assert.equal(netManageKey(s, 'OK').state.netState, 20);
  assert.equal(netManageKey(s, 'CLR').effect, 'exit-root');
  // State 20: L/R toggle, CLR ignored, OK (both answers) -> state 24
  // (Network_SMS_Con_Agree @0x6a18c -> Network_Connect(0,0) @0x69fcc).
  // NetMenu_ChangeNetState @0x6a8f0 (0x6aaa8-0x6aab4) stores 0 to _isAskConn,
  // defaulting to No (cursor 0).
  let s20 = netManageKey(s, 'OK').state;
  assert.equal(s20.cursor, 0, 'SMS consent defaults to No (cursor 0)');
  assert.equal(netManageKey(s20, 'CLR').effect, 'none', 'no CLR arm on state 20');
  let s24 = netManageKey(s20, 'OK').state;
  assert.equal(s24.netState, 24, 'OK on default No submits the refusal request and enters the connecting state 24');
  // Network_CheckConnTime @0x6978c: elapsed > 60000 ms -> Network_Error -> 23.
  for (let i = 0; i < 1200; i += 1) s24 = netManageFrame(s24, 50).state;
  assert.equal(s24.netState, 24, 'still connecting at 60000 ms (strict > 60000)');
  s24 = netManageFrame(s24, 50).state;
  assert.equal(s24.netState, 23, 'offline failure lands on state 23 after 60000 ms');
  s20 = netManageKey(s20, 'left').state;
  assert.equal(s20.cursor, 1, 'left toggles to Yes (cursor 1)');
  s20 = netManageKey(s20, 'right').state;
  assert.equal(s20.cursor, 0, 'right toggles back to No (cursor 0)');
  s20 = netManageKey(s20, 'left').state;
  assert.equal(netManageKey(s20, 'OK').state.netState, 24, 'agree also connects through state 24');
  // State 23: OK -> exit-to-root (and increments the SMS counter), CLR ignored.
  const s23 = netManageKey(s20, 'OK').state;
  assert.equal(s23.netState, 24);
  const ack = netManageKey({ netState: 23, cursor: 1, smsAgreeCount: 2 }, 'OK');
  assert.equal(ack.effect, 'exit-root');
  assert.equal(ack.ack, true);
  assert.equal(ack.state.smsAgreeCount, 3);
  assert.equal(netManageKey({ netState: 23, cursor: 1 }, 'CLR').effect, 'none');
});

test('F-01 NetManage taps: rows two-tap, states 4/6/23 accept any tap point per NetMenu_checkTouchPoint @0x6a368', () => {
  const s20 = { netState: 20, cursor: 1 };
  assert.deepEqual(ROP2_NETMANAGE_TOUCH.okcancel.map((z) => ({ ...z })), [
    { x: 42, y: 289, w: 66, h: 16 }, { x: 132, y: 289, w: 66, h: 16 },
  ]);
  // Tap the unselected row -> selects; tap the selected row -> confirms.
  let r = netManageTap({ netState: 20, cursor: 0 }, 50, 295);
  assert.equal(r.state.cursor, 1);
  assert.equal(r.effect, 'none');
  r = netManageTap({ netState: 20, cursor: 1 }, 50, 295);
  assert.equal(r.state.netState, 24);
  assert.deepEqual({ ...ROP2_NETMANAGE_TOUCH.ok }, { x: 87, y: 289, w: 66, h: 16 });
  assert.equal(netManageTap({ netState: 23, cursor: 1 }, 120, 295).effect, 'exit-root');
  assert.equal(netManageTap(s20, 10, 10).effect, 'none', 'no cancel corner on state 20');

  // S06-24: NetMenu_checkTouchPoint @0x6a368 unconditionally routes states 4, 6, 23
  // to 0x6a654 (MainFrame_KeyPressed(-5)) for ANY point on screen.
  for (const pt of [[120, 200], [239, 399], [0, 0]]) {
    const tap4 = netManageTap({ netState: 4 }, pt[0], pt[1]);
    assert.equal(tap4.state.netState, 6, `state 4 tap at (${pt[0]},${pt[1]}) posts OK`);
    const tap6 = netManageTap({ netState: 6 }, pt[0], pt[1]);
    assert.equal(tap6.state.netState, 20, `state 6 tap at (${pt[0]},${pt[1]}) posts OK`);
    const tap23 = netManageTap({ netState: 23, cursor: 1 }, pt[0], pt[1]);
    assert.equal(tap23.effect, 'exit-root', `state 23 tap at (${pt[0]},${pt[1]}) posts OK`);
  }
});

test('S07-25: NetMenu_checkTouchPoint @0x6a368 states 4/6/23 advance on taps in subtitle band (0,106,240,16) without early-return', () => {
  // NetMenu_checkTouchPoint jump entries:
  // state 4 @0x6a3a0 branches to 0x6a654:
  assert.equal(u32(0x6a3a0), 0xea0000ab, 'state 4 branches to 0x6a654');
  // state 6 @0x6a3a8 branches to 0x6a654:
  assert.equal(u32(0x6a3a8), 0xea0000a9, 'state 6 branches to 0x6a654');
  // state 23 @0x6a3ec branches to 0x6a654:
  assert.equal(u32(0x6a3ec), 0xea000098, 'state 23 branches to 0x6a654');
  // 0x6a654: mvn r0,#4 (OK key -5) + bl KeyPressed
  assert.equal(u32(0x6a654), 0xe3e00004, 'mvn r0,#4 @0x6a654');
  assert.equal(u32(0x6a658), 0xebffc475, 'bl KeyPressed @0x6a658');

  // Verify (120, 114) is inside the secondary subtitle band:
  const subPt = [120, 114];
  assert.equal(secondarySubtitleAt(subPt[0], subPt[1]), true, 'point (120, 114) is in subtitle band');

  // netManageTap directly advances:
  const tap4 = netManageTap({ netState: 4 }, subPt[0], subPt[1]);
  assert.equal(tap4.state.netState, 6, 'state 4 tap in subtitle band advances to 6');
  const tap6 = netManageTap({ netState: 6 }, subPt[0], subPt[1]);
  assert.equal(tap6.state.netState, 20, 'state 6 tap in subtitle band advances to 20');
  const tap23 = netManageTap({ netState: 23, cursor: 1 }, subPt[0], subPt[1]);
  assert.equal(tap23.effect, 'exit-root', 'state 23 tap in subtitle band exits to root');

  // In app.js, rop2TitleOptionsTap must not return options:netmanage-ignore for NetManage subtitle touches:
  const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const hasSubtitleEarlyReturn = /if\s*\(\s*secondarySubtitleAt\(lx,\s*ly\)\s*\)\s*return\s*['"]options:netmanage-ignore['"]/.test(appSrc);
  assert.equal(hasSubtitleEarlyReturn, false, 'app.js must not early-return netmanage-ignore on subtitle touch');
});

test('F-01 title-dialect NetManage plan: box/okcancel/ok screens, no subtitle', () => {
  const bank = texts('t/T_SKT');
  const mainm = texts('t/T_MAINM');
  const labels = ['예', '아니오'];
  const box = describeRoP2NetManageDraw({ netState: 4, cursor: 1, bodyText: bank[0], labels });
  assert.equal(box.draws.filter((d) => d.kind === 'popup-frame').length, 1);
  assert.deepEqual([box.draws[0].x, box.draws[0].y, box.draws[0].w, box.draws[0].h], [0, 160, 240, 80]);
  assert.ok(box.draws.some((d) => d.kind === 'text' && d.text === bank[0] && d.x === 120 && d.y === 195));
  assert.equal(box.hasCancel, true);
  const s6 = describeRoP2NetManageDraw({ netState: 6, cursor: 1, bodyText: bank[2], labels: ['OK'] });
  assert.deepEqual([s6.draws[0].x, s6.draws[0].y, s6.draws[0].w, s6.draws[0].h], [0, 137, 240, 126]);
  assert.ok(s6.draws.some((d) => d.kind === 'text' && d.text === bank[2]));
  assert.equal(s6.draws.filter((d) => d.kind === 'sel-rect').length, 1);
  assert.equal(s6.hasCancel, true, 'state 6 draws cancel');
  const s20 = describeRoP2NetManageDraw({ netState: 20, cursor: 1, bodyText: mainm[32], labels });
  assert.deepEqual([s20.draws[0].x, s20.draws[0].y, s20.draws[0].w, s20.draws[0].h], [0, 137, 240, 126]);
  assert.equal(s20.draws.filter((d) => d.kind === 'sel-rect').length, 2);
  assert.equal(s20.hasCancel, false, 'drawOkCancel draws no cancel');
  const s23 = describeRoP2NetManageDraw({ netState: 23, cursor: 1, bodyText: mainm[35], labels: ['OK'] });
  assert.deepEqual([s23.draws[0].x, s23.draws[0].y, s23.draws[0].w, s23.draws[0].h], [0, 137, 240, 126]);
  assert.equal(s23.draws.filter((d) => d.kind === 'sel-rect').length, 1);
  assert.equal(s23.hasCancel, false);
  const s24 = describeRoP2NetManageDraw({ netState: 24, connCell: 2 });
  assert.deepEqual([s24.draws[0].x, s24.draws[0].y, s24.draws[0].w, s24.draws[0].h], [0, 137, 240, 106], 'SMS connecting band (0x6bcc0: CY-0x3f)');
  assert.deepEqual(s24.draws[1], { kind: 'sprite', sprite: 'CONN', action: 0, dir: 0, cell: 2, x: 120, y: 190, flags: 0x12 });
  for (const plan of [box, s6, s20, s23]) {
    assert.equal(plan.draws.some((d) => d.kind === 'sprite'), false, 'NetManage box states draw no subtitle');
  }
});

test('F-01 in-game: opt row 7 OK opens NetManage, leaf chrome suppressed', () => {
  const host = { onChange() {} };
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content, ...host });
  m.open(4);
  for (let i = 0; i < 7; i += 1) m.key('down');
  assert.equal(m.snapshot().sel, 7);
  m.beginRender();
  m.key('OK');
  const snap = m.snapshot();
  assert.equal(snap.netmanage.netState, 4);
  assert.equal(snap.netmanage.cursor, 1);
  const ops = describeRoP2MenuDraw(snap, { inventory: [] }, content);
  const kinds = ops.draws.map((d) => d.kind);
  assert.equal(kinds.filter((k) => k === 'up-pill').length, 0, 'NetMenu replaces the OptMenu element');
  assert.equal(kinds.filter((k) => k === 'up-tab-icon').length, 0);
  assert.equal(kinds.filter((k) => k === 'opt-row').length, 0, 'opt rows suppressed under NetManage');
  assert.equal(kinds.filter((k) => k === 'sub-title').length, 0, 'states 4/6/20/23 draw no subtitle');
  assert.ok(kinds.includes('popup-frame'));
  // CLR on state 4 returns to the Options leaf (row 7 kept).
  m.key('CLR');
  assert.equal(m.snapshot().netmanage, null);
  assert.equal(m.snapshot().sel, 7);
});

test('S18-17 in-game: both SMS rows enter state 24, the strip advances per paint, >60 s errors, hide cancels', () => {
  const cadence = [];
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content, networkCadence: (on) => cadence.push(on) });
  m.open(4);
  for (let i = 0; i < 7; i += 1) m.key('down');
  m.key('OK'); // 4
  m.key('OK'); // 6
  m.key('OK'); // 20 (S23-01: opens on No, cursor 0)
  assert.equal(m.snapshot().netmanage.cursor, 0);
  m.key('OK');
  const connecting = m.snapshot().netmanage;
  assert.equal(connecting.netState, 24, 'decline also enters the SMS connecting state (0x6a240)');
  assert.equal(cadence.at(-1), true, 'state 24 selects the 5 FPS net cadence');
  // NetMenu_Render state 24 draws the SPR_CONN cell then increments (@0x6bd48).
  const plan24 = describeRoP2MenuDraw(m.snapshot(), { inventory: [] }, content);
  const sprite = plan24.draws.find((d) => d.kind === 'sprite');
  assert.equal(sprite.sprite, 'CONN');
  assert.equal(sprite.cell, 0);
  assert.ok(plan24.draws.some((d) => d.kind === 'popup-frame' && d.y === 137 && d.w === 240 && d.h === 106), 'SMS connecting band');
  const painted = [];
  const ctx2 = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {},
    fillRect() {}, fillText() {}, drawImage: (...args) => painted.push(args),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }),
    putImageData() {},
  };
  const stub = () => ({ width: 1, height: 1, px: new Uint8ClampedArray(4) });
  const banks = { CMENU: [stub(), stub(), null, null, null, null, stub()] };
  const audit = paintRoP2Menu(ctx2, plan24, { sprites: { CONN: connRec }, spriteImages: { CONN: connBank }, banks });
  assert.equal(audit.sprites[0].sprite, 'CONN');
  assert.ok(painted.length > 0, 'the SPR_CONN cell paints');
  m.consumeNetManagePaint();
  assert.equal(m.snapshot().netmanage.connCell, 1, 'the painted cell advances');
  assert.equal(describeRoP2MenuDraw(m.snapshot(), { inventory: [] }, content).draws.find((d) => d.kind === 'sprite').cell, 1);
  // Network_CheckConnTime @0x6978c: strict > 60000 ms; the timeout render
  // still paints the pre-change cell, the next render paints state 23.
  const started = m.snapshot().netmanage.connStartedMs;
  assert.equal(m.advanceNetManage(started + 60000), 'none');
  assert.equal(m.snapshot().netmanage.netState, 24, 'exactly 60 s is still connecting');
  assert.equal(m.advanceNetManage(started + 60001), 'net-timeout');
  assert.equal(m.snapshot().netmanage.netState, 23);
  assert.equal(cadence.at(-1), false, 'Network_Error restores the menu cadence');
  const timeoutPlan = describeRoP2MenuDraw(m.snapshot(), { inventory: [] }, content);
  assert.ok(timeoutPlan.draws.some((d) => d.kind === 'sprite'), 'the timeout render still paints the strip');
  m.consumeNetManagePaint();
  assert.equal(m.snapshot().netmanage.netState, 23, 'the next render paints the failure');
  const nextPlan = describeRoP2MenuDraw(m.snapshot(), { inventory: [] }, content);
  assert.equal(nextPlan.draws.some((d) => d.kind === 'sprite'), false);
  // NetMenu_HideNotify @0x6aae8: an outstanding attempt errors immediately.
  const m2 = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content, networkCadence: (on) => cadence.push(on) });
  m2.open(4);
  for (let i = 0; i < 7; i += 1) m2.key('down');
  m2.key('OK'); m2.key('OK'); m2.key('OK'); m2.key('OK');
  assert.equal(m2.snapshot().netmanage.netState, 24);
  assert.equal(m2.networkHide(), true);
  assert.equal(m2.snapshot().netmanage.netState, 23);
  assert.equal(cadence.at(-1), false);
});

test('F-01 in-game NetManage keys route through the machine', () => {
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open(4);
  for (let i = 0; i < 7; i += 1) m.key('down');
  m.key('OK');
  m.key('OK');
  assert.equal(m.snapshot().netmanage.netState, 6);
  m.key('OK');
  assert.equal(m.snapshot().netmanage.netState, 20);
  assert.equal(m.snapshot().netmanage.cursor, 0, 'S06-25: SMS consent defaults to No (cursor 0)');
  m.key('OK');
  assert.equal(m.snapshot().netmanage.netState, 24, 'OK on default No submits the refusal request and enters state 24');
});

test('S06-23: Game-data management popup frames have native full width 240, correct Y coords, state 6 OK button, and cancel on 4/6 only per NetMenu_drawBox @0x6abb8 and NetMenu_drawOk @0x6ac60', () => {
  // State 4: NetMenu_drawBox @0x6abb8:
  // frame: (0, CY-40=160, W=240, 80)
  // cancel chrome is drawn
  const snap4 = { open: true, installed: 4, tab: 4, netmanage: { netState: 4, cursor: 1 } };
  const ops4 = describeRoP2MenuDraw(snap4, { inventory: [] }, content);
  const frame4 = ops4.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([frame4.x, frame4.y, frame4.w, frame4.h], [0, 160, 240, 80], 'state 4 frame is (0, 160, 240, 80)');
  assert.ok(ops4.draws.some((d) => d.kind === 'cancel-band'), 'state 4 draws cancel');

  // State 6: NetMenu_drawOk @0x6ac60:
  // frame: (0, CY-63=137, W=240, 126)
  // OK row at (120, 289, 66, 16) and label at (120, 292)
  // cancel chrome is drawn
  const snap6 = { open: true, installed: 4, tab: 4, netmanage: { netState: 6, cursor: 1 } };
  const ops6 = describeRoP2MenuDraw(snap6, { inventory: [] }, content);
  const frame6 = ops6.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([frame6.x, frame6.y, frame6.w, frame6.h], [0, 137, 240, 126], 'state 6 frame is (0, 137, 240, 126)');
  assert.ok(ops6.draws.some((d) => d.kind === 'opt-row' && d.x === 87 && d.y === 289), 'state 6 has selected OK button');
  assert.ok(ops6.draws.some((d) => d.kind === 'opt-label' && d.x === 120 && d.y === 292 && d.text === 'OK'), 'state 6 has OK label');
  assert.ok(ops6.draws.some((d) => d.kind === 'cancel-band'), 'state 6 draws cancel');

  // State 20: NetMenu_drawOkCancel @0x6ad74:
  // frame: (0, CY-63=137, W=240, 126)
  // cancel chrome is omitted
  const snap20 = { open: true, installed: 4, tab: 4, netmanage: { netState: 20, cursor: 1 } };
  const ops20 = describeRoP2MenuDraw(snap20, { inventory: [] }, content);
  const frame20 = ops20.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([frame20.x, frame20.y, frame20.w, frame20.h], [0, 137, 240, 126], 'state 20 frame is (0, 137, 240, 126)');
  assert.ok(!ops20.draws.some((d) => d.kind === 'cancel-band'), 'state 20 omits cancel');

  // State 23: NetMenu_drawOk @0x6ac60:
  // frame: (0, CY-63=137, W=240, 126)
  // cancel chrome is omitted
  const snap23 = { open: true, installed: 4, tab: 4, netmanage: { netState: 23, cursor: 1 } };
  const ops23 = describeRoP2MenuDraw(snap23, { inventory: [] }, content);
  const frame23 = ops23.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([frame23.x, frame23.y, frame23.w, frame23.h], [0, 137, 240, 126], 'state 23 frame is (0, 137, 240, 126)');
  assert.ok(!ops23.draws.some((d) => d.kind === 'cancel-band'), 'state 23 omits cancel');
});

test('S23-01/S23-10: NetMenu state 6 OK opens consent 20 in place and both answers enter state 24 (NetMenu_select @0x6cac4)', () => {
  // 1. Guest binary words:
  assert.equal(u32(0x6cae0), 0xe3530002, 'cmp r3, #2 @0x6cae0');
  assert.equal(u32(0x6cae4), 0xda00003c, 'ble #0x6cbdc @0x6cae4');
  assert.equal(u32(0x6cbe0), 0xebffdc4e, 'bl MenuFrame_Initialize @0x6cbe0');
  assert.equal(u32(0x6cbf0), 0xeaffff4f, 'b NetMenu_OnStateMsgOpen @0x6cbf0');
  assert.equal(u32(0x63b2c), 0xe5c21000, 'strb r1, [r2] (MenuFrame_LoadMenuRes clears _bInGame) @0x63b2c');

  // 2. In-game menu: CLR on state 6 still leaves the menu root.
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open(4);
  for (let i = 0; i < 7; i += 1) m.key('down');
  m.key('OK'); // state 4
  m.key('OK'); // state 6
  assert.equal(m.snapshot().netmanage.netState, 6);
  const clrRes = m.key('CLR');
  assert.deepEqual(clrRes.intent, { type: 'exit-root' });
  assert.deepEqual(resolveRoP2MenuAction(clrRes.intent), { op: 'facade', facade: 'netmanageHandoff' });

  // 3. S23-01/S23-10: state 6 OK with a fresh SMS count opens consent 20 in
  // place; both answers submit the request and enter the state-24 frame.
  const m20 = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m20.open(4);
  for (let i = 0; i < 7; i += 1) m20.key('down');
  m20.key('OK');
  m20.key('OK');
  assert.equal(m20.snapshot().netmanage.netState, 6);
  m20.key('OK');
  assert.equal(m20.snapshot().netmanage.netState, 20, 'consent 20 opens in place');
  assert.equal(m20.isOpen(), true, 'the in-game menu keeps the frame (no main-menu handoff)');
  assert.equal(m20.snapshot().netmanage.cursor, 0, 'consent opens on No (_isAskConn=0)');
  m20.key('OK');
  assert.equal(m20.snapshot().netmanage.netState, 24, 'No submits the refusal request -> state 24');
  assert.equal(m20.isOpen(), true);

  // 4. State 6 OK with SMS count > 2 exits directly to the root.
  const m3 = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getContent: () => content,
    smsAgreeCount: () => 3,
  });
  m3.open(4);
  for (let i = 0; i < 7; i += 1) m3.key('down');
  m3.key('OK');
  m3.key('OK');
  assert.equal(m3.snapshot().netmanage.netState, 6);
  const ok3Res = m3.key('OK');
  assert.deepEqual(ok3Res.intent, { type: 'exit-root' });
  assert.deepEqual(resolveRoP2MenuAction(ok3Res.intent), { op: 'facade', facade: 'netmanageHandoff' });
});

test('S06-26: SMS count increments on state 23 OK and 4th attempt takes >2 root branch per NetMenu_KeyPressed @0x6d124, OptMenu_saveFile @0x6ce44, and NetMenu_select @0x6cae0', () => {
  // Guest binary words:
  // 0x6d124: add r2, r2, #1 (increment SMS count)
  // 0x6d128: strb r2, [r3] (store incremented SMS count)
  // 0x6ce44: bl #0x46690 (OptMenu_saveFile to persist sob)
  assert.equal(u32(0x6d124), 0xe2822001, 'add r2, r2, #1 @0x6d124');
  assert.equal(u32(0x6d128), 0xe5c32000, 'strb r2, [r3] @0x6d128');
  assert.equal(u32(0x6ce44), 0xebff6611, 'bl OptMenu_saveFile @0x6ce44');

  // Set up real storage and saves adapter:
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const profileState = { options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0], didAgreeSmsCnt: 0 };
  const saves = createRoP2SavesAdapter({
    storage: mockStorage,
    session: {
      saveProfileState: () => ({ ...profileState, smsAgreeCount: profileState.didAgreeSmsCnt }),
    },
  });

  const getSms = () => {
    const p = saves.loadProfile();
    return p.smsAgreeCount ?? p.didAgreeSmsCnt ?? 0;
  };
  const setSms = (count) => {
    profileState.didAgreeSmsCnt = count;
    saves.saveProfile({ ...profileState, smsAgreeCount: count });
  };

  // Fresh state: SMS count starts at 0
  assert.equal(getSms(), 0);

  const smsHost = () => ({ getSnapshot: () => ({ inventory: [] }), getContent: () => content, smsAgreeCount: getSms, onSmsAck: setSms });

  // Cycle 1: count 0 -> 20 (consent) -> 24 (SMS request) -> 23 (error) -> ack 1
  {
    const m = createRoP2NativeMenu(smsHost());
    m.open(4);
    for (let i = 0; i < 7; i += 1) m.key('down');
    m.key('OK'); // state 4
    m.key('OK'); // state 6
    m.key('OK'); // <= 2: state 20
    assert.equal(m.snapshot().netmanage.netState, 20);
    m.key('OK'); // state 24 request
    assert.equal(m.snapshot().netmanage.netState, 24);
    const timedOut = netManageFrame(m.snapshot().netmanage, 60001);
    assert.equal(timedOut.state.netState, 23, 'Network_CheckConnTime > 60000 -> state 23');
    m.state.netmanage = timedOut.state;
    m.key('OK'); // ack state 23 -> increment + root
    assert.equal(m.snapshot().netmanage, null, 'state 23 OK exits to the root');
    assert.equal(getSms(), 1, 'persisted SMS count is 1 after cycle 1');
  }

  // Cycle 2: count 1 -> 20 -> 24 -> 23 -> ack 2
  {
    const m = createRoP2NativeMenu(smsHost());
    m.open(4);
    for (let i = 0; i < 7; i += 1) m.key('down');
    m.key('OK');
    m.key('OK');
    m.key('OK');
    assert.equal(m.snapshot().netmanage.netState, 20);
    m.key('OK');
    const timedOut = netManageFrame(m.snapshot().netmanage, 60001);
    assert.equal(timedOut.state.netState, 23);
    m.state.netmanage = timedOut.state;
    m.key('OK');
    assert.equal(m.snapshot().netmanage, null);
    assert.equal(getSms(), 2, 'persisted SMS count is 2 after cycle 2');
  }

  // Cycle 3: count 2 -> 20 -> 24 -> 23 -> ack 3
  {
    const m = createRoP2NativeMenu(smsHost());
    m.open(4);
    for (let i = 0; i < 7; i += 1) m.key('down');
    m.key('OK');
    m.key('OK');
    m.key('OK');
    assert.equal(m.snapshot().netmanage.netState, 20);
    m.key('OK');
    const timedOut = netManageFrame(m.snapshot().netmanage, 60001);
    assert.equal(timedOut.state.netState, 23);
    m.state.netmanage = timedOut.state;
    m.key('OK');
    assert.equal(m.snapshot().netmanage, null);
    assert.equal(getSms(), 3, 'persisted SMS count is 3 after cycle 3');
  }

  // Cycle 4: count 3 (> 2) -> state 6 OK takes the root exit branch directly,
  // does NOT open state 20.
  {
    const m = createRoP2NativeMenu(smsHost());
    m.open(4);
    for (let i = 0; i < 7; i += 1) m.key('down');
    m.key('OK'); // state 4
    m.key('OK'); // state 6
    const r6 = m.key('OK'); // 3 > 2: exit-root directly!
    assert.deepEqual(r6.intent, { type: 'exit-root' }, 'state 6 OK with SMS count > 2 exits directly to root');
    const act = resolveRoP2MenuAction(r6.intent);
    assert.deepEqual(act, { op: 'facade', facade: 'netmanageHandoff' }, 'does NOT open state 20');
  }
});

test('S06-28: SMS consent paragraph renders as 4 centered lines with 200px wrapping and 16px pitch per NetMenu_drawOkCancel @0x6ad74 and HF_DrawTextAnchorH2 @0x55188', () => {
  // NetMenu_drawOkCancel @0x6ad74:
  // 0x6adc8: movgt r6, #0xc8 (wrap width = 200)
  // 0x6ade0: ldr sb, [r4] (T_MAINM[32])
  // 0x6ae14: bl HF_DrawTextAnchorH2 @0x55188
  assert.equal(u32(0x6adc8) >>> 0, 0xc3a060c8, 'movgt r6, #0xc8 (200px wrap width) @0x6adc8');
  assert.equal((u32(0x6ae14) & 0xff000000) >>> 0, 0xeb000000, 'bl HF_DrawTextAnchorH2 @0x6ae14');

  const mainm = texts('t/T_MAINM');
  const labels = ['예', '아니오'];

  // Test secondary draw plan (title-side options):
  const plan = describeRoP2NetManageDraw({ netState: 20, cursor: 0, bodyText: mainm[32], labels });
  const textDraws = plan.draws.filter((d) => d.kind === 'text' && d.y < 230);
  assert.equal(textDraws.length, 4, 'body wraps to exactly 4 lines');
  assert.deepEqual(textDraws.map((d) => d.y), [170, 186, 202, 218], '16px line pitch starting at y=170');
  for (const d of textDraws) {
    assert.equal(d.mode, 'center');
    assert.equal(d.x, 120);
  }

  // Test menu draw plan (in-game notebook):
  const snap = { open: true, installed: 4, tab: 4, netmanage: { netState: 20, cursor: 0 } };
  const menuPlan = describeRoP2MenuDraw(snap, { inventory: [] }, content);
  const menuLabels = menuPlan.draws.filter((d) => d.kind === 'opt-label' && d.y < 230);
  assert.equal(menuLabels.length, 4, 'in-game menu wraps to exactly 4 lines');
  assert.deepEqual(menuLabels.map((d) => d.y), [170, 186, 202, 218], '16px line pitch starting at y=170');
  assert.ok(menuLabels[0].text.startsWith('SMS 수신동의를'));
  assert.ok(menuLabels[1].text.startsWith('용한 정보를'));
  assert.equal(menuLabels[2].text, '를 받으시겠습니까?');
  assert.equal(menuLabels[3].text, '(선택시 약간의 통화료가 부과됩니다)');
});

test('S06-24: NetMenu states 4, 6, 23 post OK on screen corners and subtitles in both in-game and title hosts per NetMenu_checkTouchPoint @0x6a368', () => {
  // 1. In-game menu owner:
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open(4);
  m.state.sel = 7;
  m.key('OK'); // opens NetManage state 4
  assert.equal(m.snapshot().netmanage.netState, 4);

  // State 4: tap bottom-right corner (secondaryCancelZone 1: 239, 399) posts OK -> advances to state 6
  m.touch(239, 399);
  assert.equal(m.snapshot().netmanage.netState, 6, 'in-game state 4 corner tap posts OK to advance to state 6');

  // S23-01: state 6: tap subtitle zone (120, 110) posts OK -> consent state 20
  // in place (the S23 machine no longer hands the frame to the main menu).
  m.touch(120, 110);
  assert.equal(m.snapshot().netmanage.netState, 20, 'state 6 subtitle tap opens consent 20 in place');
  assert.equal(m.isOpen(), true);

  // 2. Title Options host:
  // NetMenu_checkTouchPoint @0x6a368 branches directly to 0x6a654 (MainFrame_KeyPressed(-5))
  // for states 4, 6, 23 without coordinate or _bInGame checks.
  const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const ast = parse(app, { ecmaVersion: 'latest', sourceType: 'module' });
  let tapNode = null;
  let applyNode = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration') {
      if (node.id?.name === 'rop2TitleOptionsTap') tapNode = node;
      if (node.id?.name === 'applyRoP2TitleNetManage') applyNode = node;
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  walk(ast);
  assert.ok(tapNode && applyNode, 'rop2TitleOptionsTap and applyRoP2TitleNetManage found');
  const code = app.slice(applyNode.start, applyNode.end) + '\n' + app.slice(tapNode.start, tapNode.end);

  let optOverlay = { sel: 7, netmanage: { netState: 4, cursor: 1 } };
  let closeCalled = false;
  const sandbox = {
    get rop2OptOverlay() { return optOverlay; },
    set rop2OptOverlay(v) { optOverlay = v; },
    rop2Host: { audio: { noteGesture() {} } },
    closeRoP2TitleOptions() { closeCalled = true; optOverlay = null; },
    paintRoP2TitleOptions() {},
    secondaryCancelZoneAt,
    secondarySubtitleAt,
    optMenuTapOutcome,
    netManageTap,
    createRoP2NetManage,
    rop2GetSmsCount: () => 0,
    rop2SetSmsCount() {},
    cycleRoP2TitleOption() {},
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(code, context);

  // State 4: corner tap (239, 399) must advance to state 6 (at base, it returned 'options:netmanage-back' and cleared netmanage)
  const titleRes4 = vm.runInContext('rop2TitleOptionsTap(239, 399)', context);
  assert.equal(titleRes4, 'options:netmanage');
  assert.equal(optOverlay?.netmanage?.netState, 6, 'title state 4 corner tap advances to state 6');

  // State 6: subtitle tap (120, 110) must advance to state 20 (at base, it returned 'options:netmanage-ignore')
  const titleRes6 = vm.runInContext('rop2TitleOptionsTap(120, 110)', context);
  assert.equal(titleRes6, 'options:netmanage');
  assert.equal(optOverlay?.netmanage?.netState, 20, 'title state 6 subtitle tap advances to state 20');

  // State 23: corner tap (239, 399) must return 'options:netmanage-root' and close overlay
  optOverlay.netmanage = { netState: 23, cursor: 1 };
  closeCalled = false;
  const titleRes23 = vm.runInContext('rop2TitleOptionsTap(239, 399)', context);
  assert.equal(titleRes23, 'options:netmanage-root');
  assert.equal(closeCalled, true, 'title state 23 corner tap closes title options overlay');
});
