/** Menu + skip FAITHFULNESS vs the NATIVE (packs 2 and 4 only — complete deliverable).
 *
 * Packs 1/3 NOT fingerprinted here (their menu/skip stay ASSERTED-PRESENT-ONLY;
 * a sibling may claim them — do not port constants across packs).
 *
 * Every native word below was READ from the shipped guest binaries
 * (VA == file offset for the first LOAD segment):
 *   P2 .analysis/rop2/native/assets/guest/libroomofprey2.arm32
 *   P4 .analysis/rop4/native/libroomofprey4.arm32
 *
 * DEFECT pins are GREEN by design (documents wrong behaviour so it cannot be
 * re-discovered a third time). Any fix is a DIFF, not an edit (src/ closed).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP2_HUD_DESCRIPTOR, ROP2_HUD_EVENT_ZONES, ROP2_HUD_IDLE_ZONES,
  hitTestRoP2IdleBottom,
} from '../src/render/native-hud.js';
import {
  SCENE_BUTTONS_ROP4, MENU_GATE_ROP4, SKIP_BEHAVIOR_ROP4, SELECT_MENU_ROP4,
  hitIngameControl4, menuGateOpen4, skipRefusedWait4, skipDispatch4,
  MOVIE_SKIP_ARM_ROP4, menuPauseLatch4, SELECT_MENU_PAUSE_ROP4,
} from '../src/render/rop4/controls.js';
import { driveRoP2MovieSkip, ROP2_SKIP_STOP_WAITS, ROP2_SKIP_PACE_WAITS } from '../src/ui/rop2/host/skip.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (buf, va) => buf.readUInt32LE(va);
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

/* ============ PACK 2 native menu words ============ */

test('p2 native menu: GameFrame_checkTouchPoint prologue + right-zone synth keys', () => {
  assert.equal(u32(P2BIN, 0x42e5c), 0xe92d4ff0, 'stmfd @0x42e5c (GameFrame_checkTouchPoint entry)');
  assert.equal(u32(P2BIN, 0x42f3c), 0xe3a0002a, "mov r0,#0x2a @0x42f3c ('*' situ zone)");
  assert.equal(u32(P2BIN, 0x42f48), 0xe3e0000f, 'mvn r0,#0xf @0x42f48 (KeyPressed(-16) right softkey)');
});

test('p2 native menu: KeyProc pause arg + event-owner OK synth', () => {
  assert.equal(u32(P2BIN, 0x44ec4), 0xe3a00001, 'mov r0,#1 @0x44ec4 (TimerPause(1)/PlaytimePause(1) arg on the menu slot)');
  assert.equal(u32(P2BIN, 0x39b74), 0xe3e00004, 'mvn r0,#4 @0x39b74 (KeyPressed(-5) OK outside softkey zones)');
});

test('p2 port menu geometry agrees with the native zones', () => {
  assert.deepEqual(ROP2_HUD_EVENT_ZONES.right, { x0: 198, x1: 238, y0: 383, y1: 398 });
  assert.deepEqual(ROP2_HUD_EVENT_ZONES.left, { x0: 0, x1: 40, y0: 383, y1: 398 });
  // D4 (sweep-dialogue-select): those are the 240x400 INSTANCES of the
  // _lcdG-derived MainFrame_checkPointSoftKey zones (@0x5baa0-0x5babc); the
  // live derivation must follow the device. Move-back-means: deleting this
  // leg re-bakes the reference display for every phone (the 320x480 lane
  // would then swallow taps 40..80 px off the softkeys).
  assert.deepEqual(ROP2_HUD_DESCRIPTOR.eventZonesOf(240, 400), ROP2_HUD_EVENT_ZONES, 'the reference instance is exactly rop2HudEventZones(240,400)');
  assert.deepEqual(ROP2_HUD_DESCRIPTOR.eventZonesOf(320, 480), {
    right: { x0: 278, x1: 318, y0: 463, y1: 478 },
    left: { x0: 0, x1: 40, y0: 463, y1: 478 },
  }, 'lcdW-42..lcdW-2 x lcdH-17..lcdH-2 at the 320x480 device');
  assert.throws(() => ROP2_HUD_DESCRIPTOR.eventZonesOf(120.5, 400), RangeError, 'non-integer device words fail closed (never a silent bake)');
  const hit = hitTestRoP2IdleBottom(220, 390, ROP2_HUD_DESCRIPTOR);
  assert.deepEqual(hit, { key: 'CLR', action: 'notebook' }, 'idle right zone opens the notebook');
  assert.equal(ROP2_HUD_IDLE_ZONES.length, 7, 'seven idle zones (quick row + situ + right softkey)');
});

/* ============ PACK 2 skip words ============ */

test('p2 native skip: event-owner entry + skip-hold consume gate', () => {
  assert.equal(u32(P2BIN, 0x39b04), 0xe92d4010, 'stmfd @0x39b04 (EventMgr_checkTouchPoint entry)');
  assert.equal(u32(P2BIN, 0x5bb2c), 0xe92d4070, 'stmfd @0x5bb2c (MainFrame_checkPointSoftKey entry)');
  assert.equal(u32(P2BIN, 0x379ac), 0xe5dda058, 'ldrb @0x379ac (EventMgr_KeyPressed skip-entry predicate region)');
});

/* ============ PACK 4 native menu/skip words ============ */

test('p4 native buttons: scene gate + menu gate + skip synth', () => {
  assert.equal(u32(P4BIN, 0x86480), 0xe92d47f0, 'stmfd @0x86480 (EventMgr::onReleasedComponent entry)');
  assert.equal(u32(P4BIN, 0x864e4), 0xe3500801, 'cmp r0,#1 @0x864e4 (scene-1 gate)');
  assert.equal(u32(P4BIN, 0x864e8), 0x3a0201a, 'moveq r0,#0x1a @0x864e8 (scene-1 menu comp)');
  assert.equal(u32(P4BIN, 0x86504), 0xe3530002, 'cmp r3,#2 @0x86504 (scene-2 gate)');
  assert.equal(u32(P4BIN, 0x86528), 0xe5d437c4, 'ldrb r3,[r4,#0x7c4] @0x86528 (menu gate [evmgr+0x7c4]>0)');
  assert.equal(u32(P4BIN, 0x8669c), 0xe3a01701, 'mov r1,#0x40000-ish synth @0x8669c (skip KeyReleased bit)');
  assert.equal(u32(P4BIN, 0x866b0), 0xebffe75c, 'bl @0x866b0 (menu arm -> GotoCharacterMenu)');
  assert.equal(u32(P4BIN, 0x86338), 0xe5c437c5, 'strb r3,[r4,#0x7c5] @0x86338 (skip flag [evmgr+0x7c5]=1)');
});

test('p4 native skip engine + menu pause surface exist', () => {
  assert.equal(u32(P4BIN, 0x86758), 0xe59f3360, 'ldr @0x86758 (MovieSkip entry, table-driven per-op arms)');
  assert.equal(u32(P4BIN, 0x80428), 0xe59f3050, 'ldr @0x80428 (GotoCharacterMenu entry)');
  assert.equal(u32(P4BIN, 0x97458), 0xe59f5064, 'ldr @0x97458 (SelectMenu idx-6 tail: sound stop + AllTimerPause + SetGFState(4) — the STATE-4 ENTRY, not a dismiss-to-play; the pause contract below stands through it; move BACK means: re-calling it a dismiss re-shuts Save/Option/Help/Title out of play — ingame-menu.md §3.2 arm 6)');
});

test('p4 port button map agrees with the native comps and gates', () => {
  assert.deepEqual(SCENE_BUTTONS_ROP4.scene1, { skipComp: 0x0e, menuComp: 0x1a });
  assert.deepEqual(SCENE_BUTTONS_ROP4.scene2, { skipComp: 0x11, menuComp: 0x15 });
  assert.equal(MENU_GATE_ROP4.flagOffset, 0x7c4, 'menu gate cell [evmgr+0x7c4]');
  assert.equal(MENU_GATE_ROP4.gotoCharacterMenu, 0x80428, 'menu arm target');
  assert.equal(SKIP_BEHAVIOR_ROP4.flagOffset, 0x7c5, 'skip flag cell [evmgr+0x7c5]');
  assert.equal(hitIngameControl4(382, 204), 'menu', 'menu-only point hits menu');
  assert.equal(hitIngameControl4(361, 220), 'skip', 'skip-only sliver hits skip');
  assert.equal(hitIngameControl4(381, 220), 'skip', 'overlap resolves to skip');
  assert.equal(menuGateOpen4(null), true, 'port gate open at room idle');
  assert.equal(menuGateOpen4('dialogue'), false, 'port gate closed under dialogue');
  assert.equal(skipRefusedWait4('dialogue'), true, 'port refuses dialogue pulse (fail-closed, see defect pin)');
  assert.equal(skipDispatch4('idle'), 'skip:idle');
  assert.ok(Array.isArray(MOVIE_SKIP_ARM_ROP4.arms.release) && MOVIE_SKIP_ARM_ROP4.arms.release.includes(35),
    'op35 HOLD-forever release arm pinned');
  assert.equal(SELECT_MENU_ROP4[0].effect, 'sound-bank switch + pause timers', 'native menu idx0 pauses timers');
});

/* ============ DEFECT pins (GREEN: documents wrong behaviour) ============ */

test('FIXED p2 menu pauses the chapter clock (native pauses it)', () => {
  // Native: GameFrame_KeyProc slot @0x44ec4 TimerPause(1)+PlaytimePause(1) before
  // GameMenu_OnMsgOpen(-1) @0x45048. Port: openRoP2NativeMenu pauses via the
  // pauseGameTimer flag (the only live clock; playtime banks only in saves).
  // Removing the call below re-opens the defect: the timed chapter drains
  // through the notebook.
  const openFn = appSrc.slice(appSrc.indexOf('async function openRoP2NativeMenu'));
  const openBody = openFn.slice(0, openFn.indexOf('return true;'));
  assert.ok(/pauseGameTimer/.test(openBody) && /true/.test(openBody),
    'menu-open pauses the chapter clock (TimerPause(1) @0x44ec8 before OnMsgOpen @0x45048)');
  const overFn = appSrc.slice(appSrc.indexOf('async function openRoP2SelectMenuOverSelect'));
  const overBody = overFn.slice(0, overFn.indexOf('\n    }\n'));
  assert.ok(/pauseGameTimer/.test(overBody),
    'menu-over-select takes the same chapter-clock pause (same GameMenu owner)');
  // UNPAUSE: the native room-frame edge (GameFrame_Process @0x45948) is the
  // port's room-idle tick resume (vm-rop2 tick re-arms pauseGameTimer(false)
  // before accruing) — the first pump slice after close lifts the pause, so
  // it can never stick. Pinned here so a pause-without-resume fails loudly.
  const vm2Src = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop2', 'vm-rop2.js'), 'utf8');
  assert.ok(vm2Src.includes('this.pauseGameTimer(false); // GameFrame_Process resume edge'),
    'unpause lives on the room-idle tick (vm-rop2 GameFrame_Process @0x45948 edge)');
});

test('FIXED p2 skip fast-forwards pans, fades and other skippable waits (native movieSkip)', () => {
  // Native '#' entry covers delay/camera/fade/title/etc (movieSkip @0x37a5c
  // fast-forwards them all to the terminus). Port: the router arms skip
  // without ticking opcodes at input time (EventMgr_KeyPressed @0x3d378);
  // scheduled frames then advance each batch (EventMgr_Render @0x3fb5c).
  // Reverting to 'consume' strands players mid-pan/mid-fade.
  assert.ok(!appSrc.includes("verdict = 'consume'"),
    'no non-dialogue event skip tap is consumed anymore');
  assert.ok(appSrc.includes('session.setSkipEvent(true)'),
    'router arms skip for event waits without synchronous ticking');
});

/** Minimal session stub for the drive: scripted wait walk per tick. */
function stubSkipSession(script) {
  const st = { wait: script[0] ?? null, queue: 0, skipping: false, calls: [] };
  return {
    get skipping() { return st.skipping; },
    // Native busy: error, a wait, or a queued chunk (base vm.js getter).
    get busy() { return st.wait !== null && st.wait !== undefined; },
    setSkipEvent(f) { st.skipping = f === true; st.calls.push(['skip', st.skipping]); },
    tick() {
      st.calls.push(['tick', st.wait]);
      const next = script[st.calls.filter((c) => c[0] === 'tick').length] ?? null;
      // Tick outcomes mirror tickSkipping: fast-forward unless a stop/pace
      // wait owns the frame; terminus clears the flag (initTemp @0x37fbc).
      if (st.wait === 'select' || st.wait === 'popup') return;
      if (st.wait === 'fade' || st.wait === 'fade44') { st.wait = next ?? st.wait; return; }
      st.wait = next;
      if (st.wait === null) st.skipping = false;
    },
    snapshot() { return { wait: st.wait, skipping: st.skipping }; },
    calls: st.calls,
  };
}

test('p2 skip drive: advances one event batch per scheduled frame', () => {
  const s = stubSkipSession(['delay', 'camera', null]);
  const out = driveRoP2MovieSkip(s);
  assert.equal(out.steps, 1, 'the press drives one native event batch');
  assert.equal(out.wait, 'camera', 'stops at intermediate wait without synchronous drain');
  assert.equal(out.skipping, true, 'skip flag stands for subsequent frame ticks');
  const out2 = driveRoP2MovieSkip(s);
  assert.equal(out2.idle, true, 'subsequent frame reaches the terminus');
  assert.equal(out2.skipping, false, 'terminus clears the flag (initTemp @0x37fbc)');
});

test('p2 skip drive: select/popup stop it WITHOUT over-skipping (stopSkip @0x35570)', () => {
  const s = stubSkipSession(['delay', 'select']);
  const out = driveRoP2MovieSkip(s);
  assert.equal(out.wait, 'select', 'stops AT the select (host answers via the genuine owner)');
  assert.equal(out.skipping, false, 'stopSkip clears the flag at the stop');
  assert.equal(out.idle, false, 'never drains past an interactive stop (no lost content)');
  const p = stubSkipSession(['popup']);
  const pout = driveRoP2MovieSkip(p);
  assert.equal(pout.wait, 'popup', 'popup stops the drive too');
  assert.equal(pout.skipping, false, 'flag cleared at the popup stop');
  assert.deepEqual([...ROP2_SKIP_STOP_WAITS], ['select', 'popup'], 'stop set is exactly the native boundary');
  assert.deepEqual([...ROP2_SKIP_PACE_WAITS], ['fade', 'fade44'], 'pace set keeps native fade timing');
});

test('p2 skip drive: fade keeps native pace with the flag held', () => {
  const s = stubSkipSession(['fade', 'fade']);
  const out = driveRoP2MovieSkip(s);
  assert.equal(out.steps, 1, 'one press steps a running fade once (0x352dc pace, not fast-finished)');
  assert.equal(out.wait, 'fade', 'still fading');
  assert.equal(out.skipping, true, 'flag stands for the pump (keys ignored @0x37914 while held)');
});

test('p2 skip drive: never arms on a room-idle session', () => {
  const s = stubSkipSession([null]);
  const out = driveRoP2MovieSkip(s);
  assert.deepEqual([out.steps, out.skipping, out.idle], [0, false, true], 'idle rooms never take the flag');
});

test('FIXED p4 menu pauses timers (native SelectMenu pauses)', () => {
  // Native: SelectMenu idx0 'sound-bank switch + pause timers' (@0x972d8:
  // TimerPause(1) @0x91cd8 + InsTimerPause(1) @0x91b28), idx6 tail @0x97458
  // (sound stop + AllTimerPause(1) @0x91d88 + SetGFState(4) @0x97488 — the
  // state-4 entry; the host back-to-play keeps the pause the same way).
  // Port: the menu-open latch site
  // publishes the timer pause, dismiss keeps it, and the first room-idle tap
  // tail lifts it (neither native arm unpauses — resume is the room loop).
  // Dropping the open-site pause re-opens the defect: timers run under chrome.
  // [rop4-parity-ui] the state-4 menu is the GameFrame HUD frame (src/ui/rop4/frames/gamehud.js): the page publishes its open edge in
  // rop4HudPublish (`d.rop4SystemMenu = 'open'` with the idx0 pause latch) and the close edge (SetGFState(3): Process runs AllTimerPause(0)).
  const at = appSrc.indexOf("d.rop4SystemMenu = 'open'");
  assert.ok(at > 0, 'the HUD publish site exists');
  const seg = appSrc.slice(at - 2000, at + 1200);
  assert.ok(/menuPauseLatch4\('open'\)/.test(seg),
    'menu-open publishes the idx0 timer pause (TimerPause(1) @0x91cd8 + InsTimerPause(1) @0x91b28)');
  assert.ok(/AllTimerPause/.test(seg),
    'menu-open site cites the idx6 arm (AllTimerPause(1) @0x91d88 @0x97458 — state-4 entry tail)');
  // [rop4-parity-ui] The old "dismiss keeps the pause until the first room-idle tap" was non-native: the Back row is SetGFState(3)
  // @0x97190 and GameFrame::Process state 3 runs AllTimerPause(0) EVERY room frame (bl @0x96850, mov r1,#0 @0x96848), so the timers
  // run again on the next frame; the HUD publish deletes the pause latch at the same edge.
  const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
  assert.equal(P4BIN.readUInt32LE(0x96848), 0xe3a01000, 'Process state 3 @0x96848: mov r1,#0');
  assert.equal(P4BIN.readUInt32LE(0x96850), 0xebffed4c, 'Process state 3 @0x96850: bl GameData::AllTimerPause(false) @0x91d88');
  assert.ok(/delete d\.rop4MenuPause;[^\n]*AllTimerPause\(0\)/.test(appSrc),
    'UNPAUSE: the HUD close edge lifts the pause latch (SetGFState(3): Process runs AllTimerPause(0) every room frame)');
  assert.equal(menuPauseLatch4('open'), 'paused:timers', 'open latch word');
  assert.equal(menuPauseLatch4('dismiss'), 'dismissed:all-timers', 'dismiss latch word');
  assert.equal(menuPauseLatch4('x'), null, 'anything else clears');
  assert.equal(SELECT_MENU_PAUSE_ROP4.open.addrs.timerPause, 0x91cd8, 'idx0 TimerPause arm');
  assert.equal(SELECT_MENU_PAUSE_ROP4.open.addrs.insTimerPause, 0x91b28, 'idx0 InsTimerPause arm');
  assert.equal(SELECT_MENU_PAUSE_ROP4.dismiss.addrs.allTimerPause, 0x91d88, 'idx6 AllTimerPause arm');
});

test('FIXED p4 skip applies during dialogue (native held-0x40000 fast-forwards text)', () => {
  // Native: held 0x40000 fast-forwards inside DrawTextFrame @0x83e40
  // (@0x83f40/@0x8402c) — dialogue was wrong in the never-applies list.
  // Port, two halves:
  // (a) the VM is still never PULSED during dialogue (skipRefusedWait4 keeps
  // it: the shared tickSkipping dialogue arm would discard the whole string
  // = over-release). Removing it from the list would break the no-pulse
  // guard the controls suite pins — the refusal is the mechanism, not the
  // button.
  assert.equal(skipRefusedWait4('dialogue'), true, 'no VM pulse during dialogue (over-release guard)');
  // (b) the SKIP BUTTON now fast-forwards: skip-region taps route to the
  // dialogue-advance path (one press = one page turn, whole-string advance
  // on the last page) and publish skip:released-dialogue instead of the
  // dead skip:refused-dialogue. Reverting (b) strands readers paging by tap.
  const dlgBranch = appSrc.slice(appSrc.indexOf("if (rop4Boot.session.wait === 'dialogue')"));
  assert.ok(/hitIngameControl4\(x, y\) === 'skip'/.test(dlgBranch.slice(0, 2000)),
    'dialogue branch detects skip-region taps (held-0x40000 @0x83e40 equivalent)');
  assert.ok(/skip-dialogue-page/.test(dlgBranch) && /skip-dialogue-advance/.test(dlgBranch),
    'skip-region dialogue taps advance (page + whole-string arms)');
  assert.equal(skipDispatch4('released', 'dialogue'), 'skip:released-dialogue', 'skip dispatch word');
  // The refusal set is NOT widened: every other entry still refuses.
  for (const w of ['route', 'gameover', 'select', 'qte', 'minigame', 'itemPopup']) {
    assert.equal(skipRefusedWait4(w), true, `still refused: ${w}`);
  }
});

/* ============ Phone cases would NOT catch these ============ */

test('phone cases cannot catch the timer/skip-scope defects (they never assert them)', () => {
  const casesSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
  const c4Src = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop4-controls.mjs'), 'utf8');
  const m4Src = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop4-mobile.mjs'), 'utf8');
  for (const [name, raw] of [['cases.mjs', casesSrc], ['rop4-controls.mjs', c4Src], ['rop4-mobile.mjs', m4Src]]) {
    const src = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''); // a case's docstring may CITE the native pause; only code asserts
    assert.ok(!/pauseGameTimer|TimerPause|PlaytimePause|advanceGameClock/.test(src),
      `${name}: no phone case asserts a timer pause under the menu`);
  }
  assert.ok(casesSrc.includes("'wait:delay'") && casesSrc.includes("'wait:fade'"),
    'rop2 phone skip case explicitly waits OUT delay/fade instead of skipping them (PUMP_WAITS)');
  assert.ok(c4Src.includes('skip:refused') || /refus/.test(c4Src),
    'rop4 controls case knows the refusal set (presence, not faithfulness)');
});
