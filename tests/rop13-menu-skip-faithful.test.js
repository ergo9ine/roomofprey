/** Menu + skip FAITHFULNESS vs the NATIVE, packs 1 and 3 (complete deliverable).
 *
 * Packs 2/4 live in tests/menu-skip-faithful.test.js (sibling-owned, do not
 * touch). Every native word below was READ from the shipped guest binaries
 * (VA == file offset for the first LOAD segment) with capstone, separately
 * per pack — no constant was ported from a sibling:
 *   P1 .analysis/rop4/native/libroomofprey1.arm32
 *   P3 .analysis/rop4/native/libroomofprey3.arm32
 * (P3 cross-checked against .analysis/rop3/native/guest3.arm32, identical md5.)
 *
 * DEFECT pins are GREEN by design (documents wrong behaviour so it cannot be
 * re-discovered). Any fix is a DIFF, not an edit (src/ closed).
 *
 * Result: pack 1 MATCHES on all four cells; pack 3 matches menu clocks, skip
 * scope and skip refusals, and its menu gate (once fail-open) is now
 * fail-closed idle-only, pinned FORWARD by refusal assertions below.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { CHOICE_SOFTKEY_ZONE, SKIP_SOFTKEY_ZONE } from '../src/game/native-choice-host.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { ROP3_SKIP_STOP_OPS } from '../src/game/rop3/vm-rop3.js';
import { rop3MenuEntryAllows } from '../src/ui/rop3/menu.js';
// NOTE: src/app.js is a browser module (top-level location/document), so its
// values are pinned via appSrc text below, never imported.

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P1BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32'));
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32'));
const u32 = (buf, va) => buf.readUInt32LE(va);
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const vmSrc = fs.readFileSync(path.join(ROOT, 'src', 'game', 'vm.js'), 'utf8');
const rop3VmSrc = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop3', 'vm-rop3.js'), 'utf8');

/* ============ PACK 1 native menu words (fingerprinted, not ported) ============ */

test('p1 native menu: GameFrame_KeyProc entry + jump table + case0 (-16)', () => {
  assert.equal(u32(P1BIN, 0x3d784), 0xe92d4070, 'push @0x3d784 (GameFrame_KeyProc entry)');
  assert.equal(u32(P1BIN, 0x3d7bc), 0xe2803010, 'add r3,r0,#0x10 @0x3d7bc (key+16 index)');
  assert.equal(u32(P1BIN, 0x3d7c4), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x3d7c4 (table; +4 slot is DEFAULT)');
  assert.equal(u32(P1BIN, 0x3d7cc), 0xea000048, 'b @0x3d7cc (case0 -16 -> 0x3d8f4)');
});

test('p1 native menu: idle slot pauses TWO clocks then opens the notebook', () => {
  assert.equal(u32(P1BIN, 0x3d8f4), 0xe3a00001, 'mov r0,#1 @0x3d8f4 (pause arg)');
  assert.equal(u32(P1BIN, 0x3d8f8), 0xebfffdf3, 'bl @0x3d8f8 -> GameFrame_TimerPause @0x3d0cc');
  assert.equal(u32(P1BIN, 0x3d900), 0xebffff74, 'bl @0x3d900 -> pause2 @0x3d6d8 (byte [struct+#0x30])');
  assert.equal(u32(P1BIN, 0x3d924), 0xebfff663, 'bl @0x3d924 -> GMenuFrame_OnMsgGameMenu @0x3b2b8');
});

test('p1 native menu: in-event right-zone branch opens with NO pause pair', () => {
  // EventMgr_checkTouchPoint @0x35788 [ev+#0x1e]==9 arm: zone hit at
  // MainFrame_checkPointSoftKey2 @0x4db78 opens the menu with r0=1 and no
  // TimerPause/pause2 call anywhere on the path (vs the idle slot above).
  assert.equal(u32(P1BIN, 0x35788), 0xe92d4010, 'push @0x35788 (EventMgr_checkTouchPoint entry)');
  assert.equal(u32(P1BIN, 0x3581c), 0xe3a00001, 'mov r0,#1 @0x3581c (menu arg, not a pause arg)');
  assert.equal(u32(P1BIN, 0x35820), 0xeb0016a4, 'bl @0x35820 -> OnMsgGameMenu @0x3b2b8 (no pause pair above it)');
});

test('p1 native menu: resume helper zeroes both pauses', () => {
  assert.equal(u32(P1BIN, 0x3d748), 0xe92d4010, 'push @0x3d748 (resume helper: Pause2(0) then tail TimerPause(0))');
});

test('p1 port menu matches: idle-only open, full freeze, clean resume', () => {
  // Open gated to room idle (never mid-event like the native [0x1e]==9 arm
  // is): the only in-event menu is the select-back-zone owner chain.
  assert.ok(appSrc.includes("if (screen === 'game' && idle && !selecting) { unlockAudio(); openNativeMenu(0, { keyboard: true }, event); }"),
    'port opens the notebook only at room idle');
  // Freeze: the frame loop early-returns while the notebook owns input (no
  // timer, playtime, or session progress) and re-anchors both clocks so
  // resume never bursts catch-up ticks.
  assert.ok(appSrc.includes('if (paused || minimapController.isOpen() || nativeMenu.isOpen() || quickSaveOwnsInput() || frameErrorOwnsGameplay())'),
    'port freezes ticks while the notebook owns input');
  assert.ok(appSrc.includes('lastTick = now; // re-anchor so resume never bursts catchup ticks'),
    'port re-anchors the game clock on resume');
  // Pin moved 2026-09-20 (audit J2): the host 일시정지 button is a browser
  // control with no native arm - GameFrame_KeyProcess @0x3d784 (table
  // 0x3d7cc) never calls TimerPause(1); only the menu / minimap / quicksave
  // arms @0x3d8f4 / @0x3da00 / @0x3da18 do - so `paused` left the gas gate
  // while the notebook gate stayed. Moving `paused ||` back in means the
  // browser pause button freezes a clock the original keeps running.
  assert.ok(appSrc.includes('if (!timerRun.running || nativeMenu.isOpen()'),
    'port tickTimer gated while the notebook is open');
});

/* ============ PACK 1 native skip words (fingerprinted, not ported) ============ */

test('p1 native skip: softkey dispatcher sends # (right) and * (left)', () => {
  assert.equal(u32(P1BIN, 0x4dc1c), 0xe92d4070, 'push @0x4dc1c (softkey dispatcher entry)');
  assert.equal(u32(P1BIN, 0x4dc74), 0xe3a00023, "mov r0,#0x23 @0x4dc74 ('#' right-zone SKIP)");
  assert.equal(u32(P1BIN, 0x4dc58), 0xe3a0002a, "mov r0,#0x2a @0x4dc58 ('*' left zone, consumed below)");
});

test("p1 native skip: '#' entry sets [ev+#0]=1; '*' falls through to return", () => {
  assert.equal(u32(P1BIN, 0x37914), 0xe5d43000, 'ldrb @0x37914 (skip-held check; nonzero -> return @0x37920)');
  assert.equal(u32(P1BIN, 0x379ac), 0xe3560023, "cmp r6,#0x23 @0x379ac ('#' entry)");
  assert.equal(u32(P1BIN, 0x379b0), 0x1affffda, 'bne @0x379b0 -> return (incl. 0x2a: left zone inert)');
  assert.equal(u32(P1BIN, 0x379b4), 0xebfff6d3, 'bl @0x379b4 -> gate @0x35508 ([ev+#0x1c]==2 refuses)');
  assert.equal(u32(P1BIN, 0x379bc), 0x03a03001, 'moveq r3,#1 @0x379bc (skip-set arg)');
  assert.equal(u32(P1BIN, 0x379c0), 0x05c43000, 'strbeq @0x379c0 ([ev+#0]=1, the _bSkipEvent cell)');
  assert.equal(u32(P1BIN, 0x379c4), 0x0affffd5, 'beq @0x379c4 -> return (flag set, key consumed)');
});

test('p1 native skip: movieSkip table + stopSkip clear', () => {
  assert.equal(u32(P1BIN, 0x37a5c), 0xe59f31b0, 'ldr @0x37a5c (movieSkip entry)');
  assert.equal(u32(P1BIN, 0x37a78), 0x908ff102, 'addls @0x37a78 (per-parked-op table; +4 slot is DEFAULT)');
  assert.equal(u32(P1BIN, 0x35570), 0xe59f3014, 'ldr @0x35570 (stopSkip entry: clears [evmgr+#0])');
});

test('p1 port skip matches: geometry, entry, whole-chain drain, stops', () => {
  // Native softkeys are (W-42/H-17, 40x15) on 240x400; Approved ROP1-B259
  // (S06-01) grows the Pack-1 SKIP and choice-MENU zones to the drawn 57x15
  // button plus the APK's two extra rows: x183..239, y383..399.
  assert.deepEqual({ ...SKIP_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });
  assert.deepEqual({ ...CHOICE_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });
  assert.ok(appSrc.includes("if (verdict === 'start-skip')"),
    'port starts skip on the right-zone tap during a non-popup event wait (no p2-style consume)');
  // Approved ROP1-B92 (S05-16): the left '*' zone is no longer consumed; the
  // tap falls through to the ordinary OK path.
  assert.ok(!appSrc.includes("if (isLeftSoftkeyPoint(logical.x, logical.y)) return 'consume'"),
    'port no longer consumes the left * zone');
  assert.ok(appSrc.includes('export function isLeftSoftkeyPoint(x, y)'),
    'the native left-zone rect stays available');
  const entryAt = appSrc.indexOf('export function skipEntryAllows(');
  assert.ok(entryAt > 0, 'port skip entry predicate found');
  const entryBody = appSrc.slice(entryAt, appSrc.indexOf('\n}', entryAt) + 2);
  for (const w of ['select', 'popup', 'minigame', 'gameover', 'credits', 'blocked']) {
    assert.ok(entryBody.includes(`case '${w}':`), `port skip entry handles ${w}`);
  }
  // EventMgr_isSelectPopup 0x35554..0x35560: phase0 is not active;
  // EventMgr_KeyPressed 0x379ac..0x379c0 can therefore arm skip there.
  const entry = vm.runInNewContext(`(${entryBody.replace(/^export /, '')})`, { isRoomIdle });
  const select = { error: null, wait: 'select', skipping: false, select: { id: 'choice' } };
  const finalPhase = { id: 'choice', phase: 0, closed: false, detached: false };
  assert.equal(entry(select), false, 'an unknown select phase cannot authorize skip');
  assert.equal(entry(select, { ...finalPhase, phase: 1 }), false, 'an active select still refuses skip');
  assert.equal(entry(select, finalPhase), true, 'the matching final phase accepts skip');
  // Whole-chain drain: dialogue/delay/camera/mapEffect/focus/shake/cursor/
  // title fast-finish in the same tick; popup/select STOP it (flag held);
  // minigame/gameover/credits end the movie (flag cleared, never carried).
  for (const label of ["case 'dialogue':", "case 'delay':", "case 'camera':", "case 'popup':", "case 'minigame':"]) {
    assert.ok(vmSrc.includes(label), `port tickSkipping services ${label}`);
  }
});

/* ============ PACK 3 native menu words (fingerprinted, not ported) ============ */

test('p3 native menu: GameFrame_KeyProc case0 (-16) -> OnMsgOpen(0,1)', () => {
  assert.equal(u32(P3BIN, 0x50ed8), 0xe92d4070, 'push @0x50ed8 (GameFrame_KeyProc entry)');
  assert.equal(u32(P3BIN, 0x50f3c), 0x908ff103, 'addls @0x50f3c (key+16 table; +4 slot is DEFAULT)');
  assert.equal(u32(P3BIN, 0x50f44), 0xea00009b, 'b @0x50f44 (case0 -16 -> 0x511b8)');
  assert.equal(u32(P3BIN, 0x511bc), 0xe3a01001, 'mov r1,#1 @0x511bc (open-with-pause arg)');
  assert.equal(u32(P3BIN, 0x511c0), 0xeb001fd0, 'bl @0x511c0 -> GameMenu_OnMsgOpen @0x59108');
});

test('p3 native menu: OnMsgOpen pauses Timer+RTimer+Playtime', () => {
  assert.equal(u32(P3BIN, 0x5918c), 0xebffdbd2, 'bl @0x5918c -> GameFrame_TimerPause(1) @0x500dc');
  assert.equal(u32(P3BIN, 0x59194), 0xebffdb12, 'bl @0x59194 -> GameFrame_RTimerPause(1) @0x4fde4');
  assert.equal(u32(P3BIN, 0x5919c), 0xebffdabc, 'bl @0x5919c -> GameFrame_PlaytimePause(1) @0x4fc94');
});

test('p3 native menu: event-owner -16 pauses STimer+Timer+RTimer first', () => {
  assert.equal(u32(P3BIN, 0x496a8), 0xe3760010, 'cmn r6,#0x10 @0x496a8 (-16 key test in EventMgr_KeyPressed)');
  assert.equal(u32(P3BIN, 0x4981c), 0xebffe41a, 'bl @0x4981c -> STimerPause(1) @0x4288c');
  assert.equal(u32(P3BIN, 0x49824), 0xeb001a2c, 'bl @0x49824 -> TimerPause(1) @0x500dc');
  assert.equal(u32(P3BIN, 0x4982c), 0xeb00196c, 'bl @0x4982c -> RTimerPause(1) @0x4fde4');
  assert.equal(u32(P3BIN, 0x4983c), 0xea003e31, 'b @0x4983c -> tail OnMsgOpen(0,1) @0x59108 (adds Playtime)');
  // Touch zones of EventMgr_checkTouchPoint @0x49878: menu key, not skip.
  assert.equal(u32(P3BIN, 0x498d0), 0xe3e0000f, 'mvn r0,#0xf @0x498d0 (KeyPressed(-16) MENU zone)');
  assert.equal(u32(P3BIN, 0x49900), 0xe3e00004, 'mvn r0,#4 @0x49900 (KeyPressed(-5) OK zone)');
});

test('p3 native menu: triple-0 resume helpers exist', () => {
  assert.equal(u32(P3BIN, 0x42924), 0xe92d4010, 'push @0x42924 (resume: Playtime(0)+Timer(0)+RTimer(0)+STimer(0))');
  assert.equal(u32(P3BIN, 0x42934), 0xeb0034d6, 'bl @0x42934 -> PlaytimePause(0) @0x4fc94');
  assert.equal(u32(P3BIN, 0x4293c), 0xeb0035e6, 'bl @0x4293c -> TimerPause(0) @0x500dc');
  assert.equal(u32(P3BIN, 0x42944), 0xeb003526, 'bl @0x42944 -> RTimerPause(0) @0x4fde4');
});

test('p3 port menu clocks match: tick held under menu/leaf, resumed on close', () => {
  // The VM holds its wait while a menu/leaf owns the frame, and the chapter
  // clock accrues ONLY inside tick(), so Timer/RTimer hold; idle ticks call
  // pauseRoP3Timers(false) on resume.
  assert.ok(appSrc.includes('else if (rop3Shell.menu !== null || rop3Shell.leaf !== null) {'),
    'port holds the VM tick while a menu/leaf owns the frame');
  assert.ok(rop3VmSrc.includes('this.pauseRoP3Timers(false); // room-idle resume'),
    'port resumes timers from room-idle ticks');
  assert.ok(rop3VmSrc.includes('if (which === \'r\' ? !t.loaded : t.limitMs === 0) continue;'),
    'port chapter/R accrual gates (chapter: limit != 0 @0x513f4; R: +0x49 loaded @0x512c4)');
  assert.ok(rop3VmSrc.includes('if (t.paused) continue;'),
    'port chapter/rTimer accrue only when unpaused');
});

/* ============ GATE FIX pin (was DEFECT: fail-open; now idle-only) ============ */

test('FIXED p3 menu gate is fail-closed: hudKey(-16) validates before opening', () => {
  // Native: KeyProc entry gates (@0x50ef0-0x50f2c) plus [ev+#0x1c]==0 on the
  // event-owner -16 path (@0x4980c), [ev+#0x5c9]==0 popup-owner check
  // (@0x49680, else the key stays inside the popup owner @0x41858); the
  // minigame owns its own frame (MiniGame_checkTouchPoint @0x7d0f0). Port
  // hudKey(-16) now routes the OPEN path through rop3MenuEntryAllows and
  // publishes hud:-16:refused on refusal. Removing that call (moving back to
  // the unconditional rop3OpenGameMenu()) re-opens the fail-open defect: the
  // notebook over dialogue/select/popup/minigame, minigame clock running
  // underneath.
  const at = appSrc.indexOf('if (k === -16) { // right softkey GameMenu_OnMsgOpen(0,1) @0x511bc');
  assert.ok(at > 0, 'port -16 seam found');
  const seg = appSrc.slice(at, at + 1400);
  assert.ok(seg.includes('rop3MenuEntryAllows(menuSnap'),
    'port -16 open path validates state (moving this call back out re-opens the fail-open defect)');
  assert.ok(seg.includes('hud:-16:refused'),
    'port -16 refusal is observable (a gate nobody has seen reject is not known to be a gate)');
  assert.ok(seg.includes('rop3OpenGameMenu();'),
    'port still opens the menu on the allowed (idle) path');
  // Toggle-close of an already-open menu: GameMenu_KeyPressed @0x563a8 slot 0
  // (-16, @0x563ec -> 0x56508) skips when gmUiState==2 (@0x56514) else
  // changeGmUiState(2) @0x565a8/0x565ac — the closing ANIMATION, not an
  // instant teardown. The port routes it through rop3FadeCloseGameMenu.
  assert.ok(seg.includes("rop3FadeCloseGameMenu('hud:-16:toggle')"),
    'port toggle-close of an already-open menu runs the native close animation (changeGmUiState(2) @0x565ac)');
  assert.ok(!seg.includes("rop3CloseGameMenu('hud:-16:toggle')"),
    'port toggle-close never tears the menu down instantly (native has no direct close on -16)');
});

const idleSnap = () => ({ error: null, wait: null, queue: [], skipping: false, popup: null, select: null });

test('p3 menu gate REFUSES from dialogue (seen to reject)', () => {
  assert.equal(rop3MenuEntryAllows({ ...idleSnap(), wait: 'dialogue' }), false, 'menu over dialogue refused');
});

test('p3 menu gate REFUSES from select (seen to reject)', () => {
  assert.equal(rop3MenuEntryAllows({ ...idleSnap(), wait: 'select', select: { id: 's' } }), false, 'menu over select refused');
});

test('p3 menu gate REFUSES from popup (seen to reject)', () => {
  assert.equal(rop3MenuEntryAllows({ ...idleSnap(), wait: 'popup', popup: {} }), false, 'menu over popup refused');
});

test('p3 menu gate REFUSES from minigame (seen to reject)', () => {
  assert.equal(rop3MenuEntryAllows({ ...idleSnap(), wait: 'minigame' }), false, 'menu over minigame wait refused');
  assert.equal(rop3MenuEntryAllows(idleSnap(), { miniMounted: true }), false, 'menu over mounted minigame refused');
});

test('p3 menu gate ALLOWS from proven idle and fails closed on ambiguity', () => {
  assert.equal(rop3MenuEntryAllows(idleSnap()), true, 'menu from room idle allowed');
  assert.equal(rop3MenuEntryAllows(null), false, 'unreadable snapshot refuses');
  assert.equal(rop3MenuEntryAllows({ ...idleSnap(), queue: undefined }), false, 'missing queue refuses');
  assert.equal(rop3MenuEntryAllows({ ...idleSnap(), queue: [{ id: 1, pc: 0, length: 1 }] }), false, 'queued event refuses');
  assert.equal(rop3MenuEntryAllows({ ...idleSnap(), skipping: true }), false, 'held skip refuses');
  assert.equal(rop3MenuEntryAllows({ ...idleSnap(), wait: 'delay' }), false, 'non-player waits refuse too');
  assert.equal(rop3MenuEntryAllows({ ...idleSnap(), wait: 'gameover' }), false, 'terminal waits refuse');
  assert.equal(rop3MenuEntryAllows({ ...idleSnap(), wait: 'credits' }), false, 'terminal waits refuse');
  assert.equal(rop3MenuEntryAllows(idleSnap(), { popupOpen: true }), false, 'quicksave popup refuses');
  assert.equal(rop3MenuEntryAllows(idleSnap(), { collectionOpen: true }), false, 'collection open refuses');
});

/* ============ PACK 3 native skip words (fingerprinted, not ported) ============ */

test('p3 native skip: left-zone touch -> checkEventSkipKey -> KeyPressed(0x23)', () => {
  assert.equal(u32(P3BIN, 0x6dec4), 0xe92d4010, 'push @0x6dec4 (checkEventSkipKey entry)');
  assert.equal(u32(P3BIN, 0x6defc), 0xe3a00023, 'mov r0,#0x23 @0x6defc (SKIP key synth on zone hit)');
});

test("p3 native skip: '#' sets [ev+#0x17]=1 behind three gates", () => {
  assert.equal(u32(P3BIN, 0x4964c), 0xe92d47f0, 'push @0x4964c (EventMgr_KeyPressed entry)');
  assert.equal(u32(P3BIN, 0x49664), 0xe5d73017, 'ldrb @0x49664 (skip-held [0x17] check; held -> return)');
  assert.equal(u32(P3BIN, 0x49740), 0xe3560023, "cmp r6,#0x23 @0x49740 ('#' entry)");
  assert.equal(u32(P3BIN, 0x49774), 0xe5c32017, 'strb @0x49774 ([ev+#0x17]=1; gates: [0x503]==0xff, 0x41a04==0)');
});

test('p3 native skip: tickMovie loops per-op arms until a stop arm', () => {
  assert.equal(u32(P3BIN, 0x49d48), 0xe92d4070, 'push @0x49d48 (tickMovie entry)');
  assert.equal(u32(P3BIN, 0x49d74), 0x908ff103, 'addls @0x49d74 (per-parked-op table; +4 slot is DEFAULT)');
  assert.equal(u32(P3BIN, 0x49f9c), 0xebfffe70, 'bl @0x49f9c -> per-op skip-step @0x49964 (0=re-dispatch, 1=stop)');
});

test('p3 port skip matches: zone, entry, whole-chain drain, stops', () => {
  assert.ok(appSrc.includes('export function rop3SkipZone(lcdW = LOGICAL_WIDTH, lcdH = LOGICAL_HEIGHT) {'),
    'port left SKIP zone is a function of the live LCD (never a baked 380..398)');
  assert.ok(appSrc.includes('return Object.freeze({ x0: 0, x1: 51, y0: lcdH - 20, y1: lcdH - 2 });'),
    'port left SKIP zone derives [0..51]x[lcdH-20..lcdH-2] from the native SoftKey1 rect (@0x6de84/@0x6de98/@0x6de9c)');
  // Entry refuses exactly the waits the native routes elsewhere (select/
  // popup owner, minigame/gameover/credits handoffs, terminal/idle). The
  // movie/title banner is NOT one of them: EventMgr_KeyPressed's 0x23 arm
  // (@0x49740-@0x49778) tests only the skip byte, [em+0x503]==0xff and the
  // battle byte [em+0x74]; an op62 banner passes all three and
  // EventMgr_movieSkip case 0x3e (@0x49ba8) frees it.
  const r3At = appSrc.indexOf('export function rop3SkipEntryAllows(snap) {');
  assert.ok(r3At > 0, 'port rop3 skip entry predicate found');
  const r3Body = appSrc.slice(r3At, r3At + 950);
  for (const w of ['select', 'popup', 'minigame', 'gameover', 'credits', 'blocked']) {
    assert.ok(r3Body.includes(`case '${w}':`), `port rop3 skip entry refuses ${w}`);
  }
  assert.ok(!r3Body.includes("case 'title':"), 'port rop3 skip entry admits the op62 banner (native 0x23 arm has no movie guard)');
  // Drain stops where the native stop arms stop. [p3-G1] skip-stop-list-too-
  // broad: the native EventMgr_onFunctions stopSkip census is `bl #0x4187c` at
  // 0x4aee0 (87..90), 0x4b100 (30), 0x4b114 (29/35), 0x4b310 (18), 0x4b46c (74
  // when b0==1), 0x4b480 (79 unconditional) + the op72 inline byte clear @0x4af34
  // (+ op16 inside setEffectImage @0x4ab80). The screen-effect setters merely
  // READ em+0x17 to finalize and KEEP skipping — 11 stop ops, not 30. The old
  // pin listed 63..86; the binary refutes it (move-back-means: op63/70/80 have
  // NO `bl 0x4187c` in their @0x4ae34 arm).
  assert.equal(ROP3_SKIP_STOP_OPS.length, 11, 'port stop-op table has 11 entries (native census)');
  for (const op of [16, 18, 29, 30, 35, 72, 79, 87, 88, 89, 90]) {
    assert.ok(ROP3_SKIP_STOP_OPS.includes(op), `port stop table holds op${op}`);
  }
  for (const op of [63, 70, 73, 80, 84, 85, 86]) {
    assert.ok(!ROP3_SKIP_STOP_OPS.includes(op), `effect op${op} keeps skipping (native has no stopSkip there)`);
  }
  // Native EventMgr_onFunctions @0x4aef8: op74 checks operand byte [r6+#0xe] (b0).
  // b0 == 1 branches to @0x4b46c (bl EventMgr_stopSkip @0x4187c; bl EventMgr_loadFocusLine @0x43a48).
  // b0 != 1 calls EventMgr_freeFocusLine @0x435d4 (@0x4af18) without stopSkip.
  assert.ok(/if \(u8\(o\[0\]\) === 1\) \{?\s*this\.skipping = false;/.test(rop3VmSrc),
    'port op74 stops skip only when operand==1');
  assert.ok(rop3VmSrc.includes('this.skipping = false; // EventMgr_stopSkip'),
    'port clears the skip flag at stop ops');
});

/* ============ Phone cases would NOT catch the gate defect ============ */

test('phone cases cannot catch the p3 menu-gate defect (never open mid-wait)', () => {
  const rop3Cases = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop3-cases.mjs'), 'utf8');
  const cases = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
  assert.ok(rop3Cases.includes('no GameMenu owns the frame before the MENU tap'),
    'rop3 twin opens the menu from idle only');
  assert.ok(!/TimerPause|PlaytimePause|RTimerPause/.test(rop3Cases),
    'rop3 twin never asserts a timer pause');
  // The case's ONLY menu tap ('rop3-menu-softkey') fires after the opening
  // has drained to idle (waitRoP3Idle …:idle at line ~721, tap at ~753), so a
  // menu that opens over a live wait is never exercised.
  const idleAt = rop3Cases.lastIndexOf('rop3-mobile-softkey-menu-skip:idle');
  const tapAt = rop3Cases.indexOf("'rop3-menu-softkey'");
  assert.ok(idleAt > 0 && tapAt > idleAt,
    'rop3 twin taps MENU only after the opening drained to idle (gate defect invisible)');
  assert.ok(cases.includes("'wait:delay'") && cases.includes("'wait:fade'"),
    'pack1 phone case waits OUT delay/fade instead of skipping them (presence, not scope)');
});
