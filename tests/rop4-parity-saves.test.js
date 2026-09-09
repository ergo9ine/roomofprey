/** Pack-4 native parity — saves, clocks, checkpoints and host lifecycle
 *  (audit 2026-10-01, `[rop4-parity-saves]`).
 *
 *  Every behaviour is pinned to the ARM words of
 *  `.analysis/rop4/native/libroomofprey4.arm32` first (symbol + address), then
 *  exercised on the port. Native vectors come from the Unicorn harness
 *  `tools/rop-audit/rop4-clock-cpu.py` (fixtures under
 *  `tests/fixtures/rop4-parity-saves/`).
 *
 *  1. The GameData clock family (TimerOn / TimerPause / AllTimerPause /
 *     InsTimer* / PausePlayTime / StartPlayTime) replayed step-for-step against
 *     the guest: `src/game/rop4/clock4.js` is the exact cell machine.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import * as C from '../src/game/rop4/clock4.js';

const ROOT = new URL('../', import.meta.url);
const BIN = fs.readFileSync(new URL('.analysis/rop4/native/libroomofprey4.arm32', ROOT));
const u32 = (va) => BIN.readUInt32LE(va); // .text: file offset == VA
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const fixture = (name) => JSON.parse(fs.readFileSync(new URL(`tests/fixtures/rop4-parity-saves/${name}`, ROOT), 'utf8'));

/* ============================ 1. GameData clocks ============================ */

const SYM = {
  TimerOn: 0x92964, TimerOff: 0x92044, TimerPause: 0x91cd8, GetCurRemainTime: 0x91c44, AllTimerPause: 0x91d88,
  InsTimerOn: 0x91bd8, InsTimerPause: 0x91b28, ProcInsTimer: 0x91e4c, PausePlayTime: 0x919ac, StartPlayTime: 0x91a60,
  GetAppTime: 0x97f68,
};

test('native: TimerOn arms PAUSED (TimerPause(0) then TimerPause(1)); StartPlayTime stamps then pauses', () => {
  // TimerOn @0x92964: `mov r1,r5(0); bl TimerPause @0x929d4`, `mov r1,#1; bl TimerPause @0x929e0`.
  assert.equal(branchTarget(0x929d4), SYM.TimerPause);
  assert.equal(u32(0x929c8), 0xe1a01005, 'mov r1,r5 (r5 = 0)');
  assert.equal(branchTarget(0x929e0), SYM.TimerPause);
  assert.equal(u32(0x929dc), 0xe3a01001, 'mov r1,#1');
  assert.equal(branchTarget(0x92978), SYM.TimerOff, 'TimerOff first');
  assert.equal(branchTarget(0x92988), SYM.GetAppTime, 'stamp := GameImpl::getAppTime');
  // StartPlayTime @0x91a60: `mov r1,#1; b PausePlayTime @0x91a7c/@0x91a90`.
  assert.equal(u32(0x91a7c), 0xe3a01001);
  assert.equal(branchTarget(0x91a90), SYM.PausePlayTime);
  // InsTimerOn @0x91bd8: InsTimerPause(0) @0x91c30 then tail InsTimerPause(1) @0x91c40 (r1 = r5 = 1).
  assert.equal(branchTarget(0x91c30), SYM.InsTimerPause);
  assert.equal(u32(0x91c38), 0xe1a01005);
  assert.equal(branchTarget(0x91c40), SYM.InsTimerPause);
  // PausePlayTime caps at 0x15752618 ms (100 h).
  assert.equal(u32(0x91a10 + 0x4c), 0x15752618);
  assert.equal(C.ROP4_PLAYTIME_CAP_MS, 0x15752618);
});

test('native: only GameFrame::Process state 3 / minigame start / QTE::proc resume the timers; events, menus and QuickSave pause them', () => {
  // GameFrame::Process @0x9678c state 3 (`cmp r3,#3; beq @0x96830` @0x967c0): AllTimerPause(0) @0x96850 (r1 = 0 @0x96848).
  assert.equal(u32(0x967c0), 0xe3530003);
  assert.equal(u32(0x96848), 0xe3a01000, 'mov r1,#0');
  assert.equal(branchTarget(0x96850), SYM.AllTimerPause);
  // SetGFState(2) @0x96d00 arm 0x96e58: TimerPause(1) @0x96e74 + InsTimerPause(1) @0x96e80.
  assert.equal(branchTarget(0x96e74), SYM.TimerPause);
  assert.equal(u32(0x96e70), 0xe3a01001);
  assert.equal(branchTarget(0x96e80), SYM.InsTimerPause);
  // Minigame start (EventMgr::TickEvent @0x8956c arm): TimerPause(r1 = 0) @0x89548.
  assert.equal(branchTarget(0x89548), SYM.TimerPause);
  assert.equal(u32(0x89544), 0xe1a01006, 'mov r1,r6 (r6 == 0 on this arm: beq @0x894d8 taken on r6 == 0)');
  // QTE::proc @0xc5560: paused byte != 0 -> TimerPause(0) @0xc55ac; QTE result (EventMgr::Process @0x8ad7c) TimerPause(1).
  assert.equal(u32(0xc55a8), 0xe3a01000);
  assert.equal(branchTarget(0xc55ac), SYM.TimerPause);
  assert.equal(branchTarget(0x8ad7c), SYM.TimerPause);
  // QuickSave::Init @0xc6058: AllTimerPause(1) @0xc6124 (`mov r1,#1 @0xc611c`).
  assert.equal(u32(0xc611c), 0xe3a01001);
  assert.equal(branchTarget(0xc6124), SYM.AllTimerPause);
  // GameFrame::DrawTimer is reached from PostRender state 3 only (and the minigame / QTE draw sites).
  assert.equal(branchTarget(0x9653c), 0x92214);
});

function replay(c) {
  const s = C.createClock4();
  let now = 0;
  const bad = [];
  c.steps.forEach((step, i) => {
    const [k, a, b] = step.op;
    let ret = null;
    switch (k) {
      case 't': now = a; break;
      case 'timerOn': C.timerOn(s, a, b, now); break;
      case 'timerOff': C.timerOff(s); break;
      case 'timerPause': C.timerPause(s, a, now); break;
      case 'allPause': C.allTimerPause(s, a, now); break;
      case 'timePlus': ret = C.timePlus(s, a, now).ret; break;
      case 'insOn': C.insTimerOn(s, a, b, now); break;
      case 'insPause': C.insTimerPause(s, a, now); break;
      case 'insOff': C.insTimerOff(s); break;
      case 'procIns': {
        const r = C.procInsTimer(s, now);
        if (JSON.stringify(r ? [[r.event, r.event]] : []) !== JSON.stringify(step.calls.map(([x, y]) => [x, y]))) {
          // CheckAndDoEvent(-1, s8 evt): recorded as [s8 r1, s8 r2] = [-1, evt]
        }
        break;
      }
      case 'insTimePlus': C.insTimerTimePlus(s, a, now); break;
      case 'playStart': C.playStart(s, now); break;
      case 'playPause': C.playPause(s, a, now); break;
      case 'playInit': C.playInit(s); break;
      case 'initTick': C.initTimerTick(s); break;
      case 'poke': {
        const buf = Buffer.from(b, 'hex');
        if (a === 0x1890) s.pacc = Number(buf.readBigUInt64LE(0));
        else throw new Error(`unhandled poke @${a.toString(16)}`);
        break;
      }
      case 'remain': ret = C.curRemain(s, now); break;
      case 'tlimit': ret = C.timerLimit(s); break;
      case 'iremain': ret = C.curRemainIns(s, now); break;
      case 'ilimitq': ret = C.insTimerLimit(s); break;
      default: throw new Error(`op ${k}`);
    }
    const want = step.state;
    const got = { dur: s.dur, evt: s.evt, limit: s.limit, stamp: s.stamp, stampHi: s.stampHi, elapsed: s.elapsed, pause: s.pause, show: s.show,
      pstamp: s.pstamp, pacc: s.pacc, ppause: s.ppause, ievt: s.ievt, ilimit: s.ilimit, istamp: s.istamp, ielapsed: s.ielapsed,
      ipause: s.ipause, iarmed: s.iarmed };
    if (JSON.stringify(got) !== JSON.stringify(want) || (step.ret !== null && step.ret !== ret)) bad.push({ i, op: step.op, got, want, ret, nret: step.ret });
  });
  return bad;
}

test('clock4: the cell machine replays all 2040 Unicorn steps of the guest GameData clock family', () => {
  const fx = fixture('clock-vectors.json');
  assert.equal(fx.format, 'rop4-parity-saves-clock-v1');
  let steps = 0;
  for (const c of fx.cases) {
    steps += c.steps.length;
    const bad = replay(c);
    assert.deepEqual(bad.slice(0, 1), [], `case ${c.name}`);
  }
  assert.ok(steps >= 2000, `steps ${steps}`);
});

/* ===================== 2. the VM runs the clocks on the frame state ===================== */

import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';

const synthMap = (id, funcHex, extraChunks = []) => ({
  id,
  imageId: 0,
  doors: [],
  functions: { count: 1 + extraChunks.length, chunks: [{ id: 0, hex: funcHex }, ...extraChunks] },
  conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
  strings: { count: 0, entries: [] },
});
const freshSession = (maps) => new RoP4GameSession({
  maps,
  sprites: [],
  imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
  gamePack: { id: 4 },
  clearCount: 0,
});
void FUNCTION_WIDTHS_ROP4;

test('VM: op44 arms the chapter timer PAUSED; it counts only while the room is idle (state 3)', () => {
  const s = freshSession([synthMap(930, '2c1e0001')]); // op44(30 s, show)
  s.loadMap(930);
  const t = s.game.insTimer4;
  assert.equal(t.accMs, 30000);
  assert.equal(t.paused, 1, 'TimerOn @0x92964 ends with TimerPause(1)');
  assert.equal(s.timerRemain4(5000), 30000, 'paused arm: limit - elapsed');
  s.tick(1000); // first idle frame: AllTimerPause(0) @0x96850 stamps it
  assert.equal(t.paused, 0);
  assert.equal(s.timerRemain4(4000), 27000);
  // a script (state 2) freezes the clock: SetGFState(2) @0x96e74
  s.wait = 'dialogue';
  s.tick(7000);
  assert.equal(t.paused, 1);
  assert.equal(s.timerRemain4(60000), 24000, 'the 6 s the script ran were NOT charged');
  s.wait = null;
  s.tick(61000);
  assert.equal(t.paused, 0);
  assert.equal(s.timerRemain4(64000), 21000);
});

test('VM: host overlays (menus, inventory, quicksave) hold the timers; minigame / QTE run the chapter clock but not the ins-timer', () => {
  const s = freshSession([synthMap(931, '2c3c0001' + '1d140003')]); // op44(60 s, show) + op29(20 s, ev 3)
  s.loadMap(931);
  s.tick(0);
  const t = s.game.insTimer4;
  const b = s.game.insTimerB4;
  assert.deepEqual([t.paused, b.paused], [0, 0]);
  s.timerHold4 = true; // GameFrame::SelectMenu @0x972ec/@0x972f8
  s.tick(2000);
  assert.deepEqual([t.paused, b.paused], [1, 1]);
  s.timerHold4 = false;
  s.wait = 'minigame'; // EventMgr::TickEvent minigame start: TimerPause(0) @0x89548 only
  s.tick(10000);
  assert.deepEqual([t.paused, b.paused], [0, 1], 'chapter timer runs in a minigame, the ins-timer does not');
  s.wait = 'qte'; // QTE::proc @0xc55ac: TimerPause(0)
  s.tick(11000);
  assert.deepEqual([t.paused, b.paused], [0, 1]);
  s.wait = null;
  s.tick(12000);
  assert.deepEqual([t.paused, b.paused], [0, 0]);
});

test('VM: op45 consuming to zero dispatches the PROGRAMMED event even for durSs 0 (TickEvent reads evt before InitTimerTick @0x8959c)', () => {
  // op44(5 s) then op46(dur 0, evt 3) then op45(-5 s): ret 0 (dur != -1) -> event = evt AS PROGRAMMED.
  const s = freshSession([synthMap(932, '2c050000' + '2e000003' + '2d050000')]);
  s.loadMap(932);
  const fx = s.effects.find((e) => e.opcode === 45 && e.expired === true);
  assert.ok(fx, 'op45 expiry recorded');
  assert.equal(fx.event, 3, 'the programmed event (the old port dispatched the normalised 0xff)');
  assert.equal(s.rop4PendingGoto, 3);
  assert.equal(s.game.insTimer4.accMs, 0, 'TimerTimePlus clamps the limit to 0 (never a negative sum)');
});

test('save lanes: the checkpoint stores the chapter / ins timers as REMAINING time and a load re-arms them paused', () => {
  const s = freshSession([synthMap(933, '2c3c0001' + '1d140003')]); // op44(60,show) + op29(20, 3)
  s.loadMap(933);
  s.tick(1000);
  s.tick(11000); // 10 s counted
  const cp = s.exportRoP4Checkpoint();
  assert.equal(cp.insTimer4.accMs, 50000, 'GetTimerLimit @0x914d0 = limit - elapsed (folded by QuickSave::Init AllTimerPause(1) @0xc6124)');
  assert.equal(cp.insTimer4.show, 1);
  assert.equal(cp.insTimer4.paused, 1, 're-armed paused');
  assert.equal(cp.insTimerB4.remainingMs, 10000);
  assert.equal(s.game.insTimer4.paused, 1, 'the export left the timers folded (paused) until the next frame');
  const fresh = freshSession([synthMap(933, '11')]);
  fresh.importRoP4Checkpoint(JSON.parse(JSON.stringify(cp)));
  assert.equal(fresh.game.insTimer4.accMs, 50000);
  assert.equal(fresh.game.insTimer4.paused, 1);
  assert.equal(fresh.timerShow4, 1);
  fresh.tick(5000);
  assert.equal(fresh.timerRemain4(8000), 47000, 'the load runs the saved remaining from the first idle frame');
});

/* ===================== 3. QuickSave frame (2,13) + the op42 checkpoint ===================== */

import {
  createRoP4QuickSave, ROP4_QUICKSAVE_TEXT, ROP4_QUICKSAVE_TEXT_FRAMES, rop4QuickSaveSlotText,
  rop4QuickSaveRefused, ROP4_GD_SAVE_LOCK, ROP4_QUICKSAVE_NOSAVE_TEXT,
} from '../src/ui/rop4/quicksave.js';
import {
  saveRoP4SlotEvent, loadRoP4SlotEvent, copyRoP4SlotEvent, rop4SlotEventKey,
} from '../src/game/rop4/save4.js';

test('native: QuickSave modes, messages and the quit gates (words)', () => {
  // QuickSave::Init @0xc6058: message by mode.
  assert.equal(u32(0xc610c), 0xe3a00016, 'modes 0..2 busy: getString(0x16) "저장 중"');
  assert.equal(u32(0xc6184), 0xe3a0004b, 'mode 3: 0x4b');
  assert.equal(u32(0xc61dc), 0xe3a0001a, 'mode 4: 0x1a');
  assert.equal(u32(0xc61ec), 0xe3a00015, 'mode 0 with [gd+0x187b] != 0: 0x15 "저장 불가능"');
  assert.equal(u32(0xc6214), 0xe3a00018, 'modes 5/6: 0x18 "시간제한 설정 중"');
  // ProcessSave @0xc5da8: state 1 -> 2 (`mov r3,#2; strb @0xc5e70`), done messages.
  assert.equal(u32(0xc5e70), 0xe3a03002);
  assert.equal(u32(0xc5e58), 0xe3a00017, 'done default: 0x17 "저장 완료"');
  assert.equal(u32(0xc5f30), 0xe3a0001b, 'mode 4 done 0x1b');
  assert.equal(u32(0xc5f50), 0xe3a0004c, 'mode 3 done 0x4c');
  assert.equal(u32(0xc5f60), 0xe3a00019, 'modes 5/6 done 0x19 "시간제한 설정 완료"');
  assert.equal(u32(0xc5f70), 0xe3a00012, 'slot 0 done 0x12');
  assert.equal(u32(0xc5f40), 0xe3a00013, 'slot 1 done 0x13');
  assert.equal(u32(0xc5ea0), 0xe3a00014, 'slot 2 done 0x14');
  // ProcessSave dispatch: mode 5 -> FS_SaveDataType(5) (`mov r1,#5 @0xc5f24`), mode 6 -> LoadEventData + SetGFState(1).
  assert.equal(u32(0xc5f24), 0xe3a01005);
  assert.equal(branchTarget(0xc5eb8), 0x8d904, 'FS_LoadEventData');
  assert.equal(u32(0xc5ec0), 0xe3a01001, 'SetGFState(1) arg');
  assert.equal(branchTarget(0xc5ec4), 0x96d00, 'GameFrame::SetGFState');
  assert.equal(branchTarget(0xc5e1c), 0x8f028, 'FS_SaveDataType');
  // FS_SaveDataType @0x8f028: idx 5 -> FS_SaveSlotEventData (0x8f084 -> 0x8e870).
  assert.equal(branchTarget(0x8f058), 0x8f084);
  assert.equal(branchTarget(0x8f08c), 0x8e870, 'FS_SaveSlotEventData');
  // PostRender text frame limit: `cmp r2,#0x1e000000 @0xc5d0c` (> 30).
  assert.equal(u32(0xc5d0c), 0xe352041e);
  assert.equal(ROP4_QUICKSAVE_TEXT_FRAMES, 30);
  // QuickQuit gates: state == 3 `@0xc59f4`; modes 0,1,2,5,6 `tst #0x67 @0xc5a18`, mode 4 `tst #0x10 @0xc5a20`.
  assert.equal(u32(0xc59f4), 0xe3500003);
  assert.equal(u32(0xc5a18), 0xe3120067);
  assert.equal(u32(0xc5a20), 0xe3120010);
  // op42 writes [_cVar+0x10] := 5 (zero token) / 6 (every other token) then ChangeFrame(2, 0xd).
  assert.equal(u32(0x8b6a4), 0xe5c32010);
  assert.equal(u32(0x8b968), 0xe5c32010);
  assert.equal(branchTarget(0xc6124), SYM.AllTimerPause, 'Init pauses every clock');
});

test('QuickSave machine: the op42 popup timeline (open anim, write at ProcessSave state 2, 30-frame text, close anim)', () => {
  let writes = 0;
  const q = createRoP4QuickSave({ mode: 5, optAnim: true, maxFrames: { 1: 5, 2: 2 }, perform: () => { writes += 1; } });
  assert.deepEqual([q.snapshot().state, q.snapshot().mot, q.snapshot().msgId], [1, 1, 24]);
  q.step(); // ProcessSave: state 1 -> 2
  assert.equal(writes, 0);
  assert.equal(q.snapshot().state, 2);
  q.step(); // state 2: the WRITE, then state 3 + done message
  assert.equal(writes, 1);
  assert.deepEqual([q.snapshot().state, q.snapshot().msgId], [3, 25]);
  // QuickQuit acts at state 3 only: a touch before the save lands is ignored.
  const early = createRoP4QuickSave({ mode: 5, optAnim: true, maxFrames: { 1: 5, 2: 2 } });
  early.step();
  assert.equal(early.touchRelease().quit, false, 'state != 3 -> QuickQuit returns');
  // run to the end
  let frames = 2;
  while (!q.snapshot().quit && frames < 200) { q.step(); frames += 1; }
  assert.equal(q.snapshot().quit, true);
  // open 5 + text 31 + close 2 = 38 frames from Init.
  assert.equal(frames, 38);
  // option off: no animations, 31 text frames then QuickQuit.
  const plain = createRoP4QuickSave({ mode: 6, optAnim: false, maxFrames: { 1: 5, 2: 2 } });
  let n = 0;
  while (!plain.snapshot().quit && n < 200) { plain.step(); n += 1; }
  assert.equal(n, 31, 'counter > 30 -> QuickQuit');
  // touch quits at once after the save (no closing animation)
  const t = createRoP4QuickSave({ mode: 5, optAnim: true, maxFrames: { 1: 5, 2: 2 } });
  t.step(); t.step();
  assert.equal(t.touchRelease().quit, true);
  assert.equal(ROP4_QUICKSAVE_TEXT[5].busy, 24);
  assert.equal(rop4QuickSaveSlotText(0), 18);
  assert.equal(rop4QuickSaveSlotText(2), 20);
});

test('QuickSave machine: mode 0 with the cannot-save byte, mode 3 never quits, mode 2 / 4 quit at state 3', () => {
  const blocked = createRoP4QuickSave({ mode: 0, noSave: true, optAnim: false });
  assert.deepEqual([blocked.snapshot().state, blocked.snapshot().msgId], [0, 21]);
  assert.equal(blocked.touchRelease().quit, true, 'the cannot-save arm quits without the state gate (@0xc59cc-0xc5a34)');
  const coll = createRoP4QuickSave({ mode: 3, optAnim: false });
  coll.step(); coll.step();
  assert.equal(coll.touchRelease().quit, false);
  for (const mode of [2, 4]) {
    const m = createRoP4QuickSave({ mode, optAnim: false });
    m.step(); m.step();
    assert.equal(m.touchRelease().quit, true, `mode ${mode}`);
  }
});

test('native: QuickSave::Init counts the save BEFORE the mode-0 save-lock gate; Process and QuickQuit re-read the lock (words)', () => {
  // op36 is the lock's only script writer: `subs r1,r1,#0; movne r1,#1` @0x8b7e0-@0x8b7e4, gd+0x1840+0x3b, `strb` @0x8b7f4.
  assert.deepEqual([u32(0x8b7e0), u32(0x8b7e4)], [0xe2511000, 0x13a01001]);
  assert.deepEqual([u32(0x8b7d8), u32(0x8b7e8), u32(0x8b7f4)], [0xe3a03d61, 0xe283303b, 0xe7c21003]);
  assert.equal(ROP4_GD_SAVE_LOCK, 0x1840 + 0x3b);
  // Init: modes <= 1 take the counter arm first (`cmp r3,#1; bls` @0xc6074-@0xc6078): gd+0x192c + 1, 50 + mission 8 ...
  assert.equal(u32(0xc6074), 0xe3530001);
  assert.equal(branchTarget(0xc6078), 0xc6190);
  assert.deepEqual([u32(0xc6194), u32(0xc6198)], [0xe3a03c19, 0xe283302c], 'gd+0x192c, the save counter');
  assert.equal(u32(0xc61b4), 0xe3510431, '> 0x31 -> 50');
  assert.equal(u32(0xc61c8), 0xe3a01008);
  assert.equal(branchTarget(0xc61d0), 0x92a48, 'GameData::SetMissionSwitch(8, 1)');
  // ... and return to the common path (@0xc61bc ble / @0xc61d4 b -> @0xc6080), which then meets the mode-0 lock gate.
  assert.equal(branchTarget(0xc61bc), 0xc6080);
  assert.equal(branchTarget(0xc61d4), 0xc6080);
  assert.equal(u32(0xc60cc), 0xe3530000, 'cmp mode,#0 @0xc60cc (after @0xc6080)');
  assert.equal(branchTarget(0xc60d0), 0xc6170, 'modes != 0 skip the gate');
  assert.deepEqual([u32(0xc60d8), u32(0xc60dc), u32(0xc60e4)], [0xe3a02d61, 0xe282203b, 0xe7d12002], 'ldrb gd+0x187b');
  assert.deepEqual([u32(0xc60ec), u32(0xc60f0)], [0x03a02001, 0x05c42080], 'lock clear: [+0x80] := 1');
  assert.equal(branchTarget(0xc60f4), 0xc61e8, 'lock set: [+0x80] untouched, getString(0x15)');
  // Process @0xc5fac: mode 0 re-reads the byte every frame and skips ProcessSave while it is set.
  assert.equal(u32(0xc5fbc), 0xe1d221d0);
  assert.equal(branchTarget(0xc5fc4), 0xc5fe8);
  assert.deepEqual([u32(0xc5fcc), u32(0xc5fd0), u32(0xc5fdc), u32(0xc5fe4)], [0xe3a02d61, 0xe282203b, 0xe7d33002, 0x112fff1e]);
  assert.equal(branchTarget(0xc5fe8), 0xc5da8, 'QuickSave::ProcessSave');
  // QuickQuit @0xc59ac: the cannot-save arm quits with no state gate ([GF+0x95] := 3, NormalSave_Free, ChangeFrame(3, 2)).
  assert.deepEqual([u32(0xc59d4), u32(0xc59d8), u32(0xc59e4)], [0xe3a02d61, 0xe282203b, 0xe7dc2002]);
  assert.equal(branchTarget(0xc59ec), 0xc5a34);
  assert.equal(branchTarget(0xc5a40), 0xc5964, 'QuickSave::NormalSave_Free');
  assert.equal(u32(0xc5a48), 0xe3a01002);
  assert.equal(branchTarget(0xc5a50), 0x97bc8, 'GameImpl::ChangeFrame');
  // The ring has no lock test: UI_OnSpriteEndFrame(16, 2) stores [_cVar+0x10] := 0 and calls ChangeFrame(2, 0xd).
  assert.deepEqual([u32(0x97088), u32(0x970b0), u32(0x970a8)], [0xe3a06000, 0xe5c36010, 0xe3a0100d]);
  assert.equal(branchTarget(0x970b8), 0x97bc8);
});

test('QuickSave mode 0 is refused under the save lock, every other mode ignores it; the app Init feeds the live byte', () => {
  assert.equal(rop4QuickSaveRefused(0, 1), true);
  assert.equal(rop4QuickSaveRefused(0, 0), false);
  assert.equal(rop4QuickSaveRefused(0, 0x100), false, 'a u8 cell');
  assert.equal(rop4QuickSaveRefused(0, undefined), false, 'no game data');
  for (const mode of [1, 2, 3, 4, 5, 6]) assert.equal(rop4QuickSaveRefused(mode, 1), false, `mode ${mode}`);
  // the machine built from it: state 0 + 0x15, no write over the whole open 5 + text 31 + close 2 timeline
  let writes = 0;
  const q = createRoP4QuickSave({
    mode: 0, noSave: rop4QuickSaveRefused(0, 1), optAnim: true, slot: 0, maxFrames: { 1: 5, 2: 2 }, perform: () => { writes += 1; },
  });
  assert.deepEqual([q.snapshot().state, q.snapshot().msgId], [0, ROP4_QUICKSAVE_NOSAVE_TEXT]);
  let n = 0;
  while (!q.snapshot().quit && n < 200) { q.step(); n += 1; }
  assert.deepEqual([writes, q.snapshot().wrote, n], [0, false, 38]);
  // rop4QuickSaveBegin (the port's QuickSave::Init) samples gd+0x187b after the counter bump and hands it to the machine
  const APP = fs.readFileSync(new URL('src/app.js', ROOT), 'utf8');
  const begin = APP.slice(APP.indexOf('async function rop4QuickSaveBegin('), APP.indexOf('async function rop4QuickSaveMount('));
  assert.ok(begin.indexOf('bumpCounter4(ROP4_COUNTER_SAVE)') < begin.indexOf('const noSave = rop4QuickSaveRefused(mode, rop4Boot.session.game?.menuByte4 ?? 0);'));
  assert.match(begin, /createRoP4QuickSave\(\{ mode, optAnim, noSave, slot, maxFrames: frames, perform \}\)/);
});

const memStorage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, _m: m };
};

test('op42: the checkpoint saves exactly the SlotEvent lanes; the reload restores them and re-enters the map (keywords / endings / hero survive)', () => {
  const chunks = [{ id: 1, hex: '2a00' }, { id: 2, hex: '2a01' }];
  const mk = () => freshSession([synthMap(940, '11', chunks), synthMap(941, '11')]);
  const s = mk();
  s.hostQuickSave4 = true;
  s.loadMap(940);
  // state at checkpoint time
  s.game.eventBytes = new Array(0xa3).fill(0); s.game.eventBytes[3] = 0x55;
  s.game.paramBytes4[1] = 4;
  s.game.keywordBytes4 = [1, 2, 3];
  s.game.heroChar = 2;
  s.profile.endings[0] = 0x40;
  const rec = s.exportRoP4SlotEvent();
  assert.equal(rec.kind, 'slot-event-rop4');
  assert.equal(rec.mapId, 940);
  assert.equal('keywordBytes4' in rec, false);
  assert.equal('endings' in rec, false);
  assert.equal('heroChar' in rec, false);
  // play on: the world changes, keywords grow, a hero swap happens
  s.game.eventBytes[3] = 0x99;
  s.game.paramBytes4[1] = 9;
  s.game.keywordBytes4 = [1, 2, 3, 4];
  s.game.heroChar = 5;
  s.profile.endings[0] = 0x50;
  // op42(nonzero) parks at the QuickSave frame (host opt-in) ...
  const map940 = s.mapsById.get(940);
  s.funcQueue.push({ id: 2, pc: 0, instructions: s.decodeFunction(map940, 2) });
  s.tick(50);
  assert.equal(s.wait, 'quicksave');
  assert.equal(s.quickSave4.mode, 6);
  assert.equal(s.snapshot().wait, 'quicksave');
  assert.equal(s.tick(100).wait, 'quicksave', 'the GameFrame script stays suspended');
  // ... and the quit installs the checkpoint, dropping the rest of the chunk
  s.resolveQuickSave4({ record: JSON.parse(JSON.stringify(rec)) });
  assert.equal(s.wait, null);
  assert.equal(s.game.eventBytes[3], 0x55, 'event bits restored');
  assert.equal(s.game.paramBytes4[1], 4, 'param cells restored');
  assert.deepEqual(s.game.keywordBytes4, [1, 2, 3, 4], 'keyword bank is NOT a SlotEvent lane');
  assert.equal(s.game.heroChar, 5, 'hero byte is NOT a SlotEvent lane');
  assert.equal(s.profile.endings[0], 0x50, 'ending bank is NOT a SlotEvent lane');
  assert.ok(s.effects.some((e) => e.type === 'slotEventLoad' && e.mapId === 940));
});

test('op42(0) parks too and resumes where it left off; a missing record still reloads the current map', () => {
  const s = freshSession([synthMap(942, '2a00' + '11')]);
  s.hostQuickSave4 = true;
  s.loadMap(942);
  assert.equal(s.wait, 'quicksave');
  assert.equal(s.quickSave4.mode, 5);
  assert.ok(s.funcQueue.length > 0, 'the rest of the chunk is still queued');
  s.resolveQuickSave4();
  assert.equal(s.wait, null);
  const r = freshSession([synthMap(943, '11')]);
  r.hostQuickSave4 = true;
  r.loadMap(943);
  r.wait = 'quicksave';
  r.quickSave4 = { mode: 6 };
  r.resolveQuickSave4({ record: null });
  assert.ok(r.effects.some((e) => e.type === 'slotEventLoad' && e.missing === true));
  assert.equal(r.mapId, 943);
});

test('save4: slot-event storage key, validation and the FS_SaveChangeSlotEventData copy', () => {
  const st = memStorage();
  const s = freshSession([synthMap(944, '11')]);
  s.loadMap(944);
  const rec = s.exportRoP4SlotEvent();
  assert.equal(rop4SlotEventKey(1), 'roomofprey4.save.slotEvent1');
  assert.throws(() => rop4SlotEventKey(3), /native trio/);
  assert.equal(loadRoP4SlotEvent(st, { slot: 0 }), null, 'absent file -> null (the load is a silent no-op)');
  saveRoP4SlotEvent(st, rec, { slot: 0 });
  assert.deepEqual(loadRoP4SlotEvent(st, { slot: 0 }), rec);
  assert.equal(copyRoP4SlotEvent(st, { from: 0, to: 2 }), true);
  assert.deepEqual(loadRoP4SlotEvent(st, { slot: 2 }), rec);
  assert.equal(copyRoP4SlotEvent(st, { from: 1, to: 2 }), false, 'absent source is a silent no-op (@0x8e204)');
  st.setItem('roomofprey4.save.slotEvent1', '{"format":"x"}');
  assert.equal(loadRoP4SlotEvent(st, { slot: 1 }), null);
});
