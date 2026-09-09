/** Pack-2 S18 round 3 — the Render-driven countdowns sample the native clock
 *  at the DRAW, not at the frame-head stamp.
 *
 *  Native ground truth (libroomofprey2.arm32; the committed test locates the
 *  binary through .analysis/rop2/native like the other pack-2 tests):
 *   - EventMgr_drawSTimer @0x3d484 running arm: 0x3d798 bl MC_knlCurrentTime
 *     (digits: remaining = limit + anchor - accum - now, @0x3d7a8-@0x3d7c4)
 *     and a second read at 0x3d7c8 for the expiry compare; the choice commits
 *     when the DISPLAYED seconds are 0 (@0x3d728-@0x3d770). EventMgr_Render
 *     reaches drawSelect/drawSTimer @0x3fc04 AFTER its Process work.
 *   - MiniGame_Balance_drawTimer @0x66944 running arm: 0x66f30 reads the
 *     clock for the remaining/digits, 0x66f58 independently for the elapsed
 *     verdict; the seconds==0 round verdict @0x66cb4/0x66e58 uses the Render
 *     read. Timing_drawTimer does the same at 0x660b8/0x660dc.
 *
 *  The production host (src/app.js rop2GameSlice) stamps the frame head, so a
 *  countdown that started at 1000 and is drawn at 15001 must see 14001 ms
 *  elapsed (999 ms left -> display "00" -> commit), not the 14000 of the
 *  frame-head stamp.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createRoP2KeyLatch } from '../src/ui/rop2/keylatch.js';
import { rop2NativeKeyForBrowserKey, rop2KeyIntent } from '../src/ui/rop2/keys.js';
import { createRoP2SelectAdapter } from '../src/ui/rop2/host/select.js';
import { rop2SelectTimerValue, ROP2_SELECT } from '../src/render/rop2/select.js';
import { rop2SkyIgnoresHash } from '../src/game/rop2/sky.js';
import { POPUP as ROP2_MG_POPUP, KEY as ROP2_MG_KEY } from '../src/game/rop2/minigames/index.js';
import { APP_SRC, buildHostHarness, extractFunction } from './helpers/rop2-host-test-harness.js';
import { createRealRoP2HostContext } from './helpers/rop2-mini-host.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const BIN = fs.readFileSync(locatePack2Elf(ROOT));

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    if (buf.readUInt32LE(off) !== 1) continue;
    const pOffset = buf.readUInt32LE(off + 4);
    const pVaddr = buf.readUInt32LE(off + 8);
    const pFilesz = buf.readUInt32LE(off + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) return pOffset + (va - pVaddr);
  }
  throw new Error(`VA 0x${va.toString(16)} not in any PT_LOAD segment`);
}

const u32 = (va) => BIN.readUInt32LE(vaOff(BIN, va));
const hx = (n) => `0x${n.toString(16).padStart(8, '0')}`;

test('S18-R3-02 native words: drawSTimer/Balance_drawTimer sample the clock inside the Render', () => {
  // EventMgr_drawSTimer @0x3d484: running arm first read @0x3d798, second @0x3d7c8
  assert.equal(hx(u32(0x3d798)), '0xeb00f0f3', 'bl MC_knlCurrentTime @0x3d798 (digits sample)');
  assert.equal(hx(u32(0x3d7c8)), '0xeb00f0e7', 'bl MC_knlCurrentTime @0x3d7c8 (expiry sample)');
  // MiniGame_Balance_drawTimer @0x66944: running arm reads @0x66f30 and @0x66f58
  assert.equal(hx(u32(0x66f30)), '0xeb004b0d', 'bl MC_knlCurrentTime @0x66f30 (remaining sample)');
  assert.equal(hx(u32(0x66f58)), '0xeb004b03', 'bl MC_knlCurrentTime @0x66f58 (elapsed/verdict sample)');
});

/* ------------------------------------------------------------- choice ---- */

function bareTimedSelect(timerSec) {
  const s = new RoP2GameSession({
    maps: [{ id: 0, strings: { entries: [{ id: 0, text: 'Q' }, { id: 1, text: 'Choice 1' }, { id: 2, text: 'Choice 2' }] } }],
    sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  s.mapId = 0;
  s.funcQueue = [{
    id: 0,
    pc: 0,
    instructions: [{ opcode: 65, operands: Uint8Array.from([timerSec, 0, 1, 2, 40, 41]), offset: 0 }],
  }];
  s.pump();
  assert.equal(s.wait, 'select');
  assert.equal(s.select.timerTotalSec, timerSec);
  return s;
}

/** The production select seam + pause fold, extracted from app.js as text. */
function makeSeams(rop2, canvas, clock) {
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
    let rop2FrameLastSample = 0;
    const openRoP2SelectMenuOverSelect = async (...args) => { opened.push(args); };
    const openRoP2NativeMenu = async () => false;
    ${extractFunction(APP_SRC, 'rop2FoldSelectTimerWall')}
    ${extractFunction(APP_SRC, 'openRoP2ShortMenu')}
    const seam = {
      ${APP_SRC.slice(start, end)}
    };
    return { seam, openRoP2ShortMenu, setSample(v) { rop2FrameLastSample = v; } };`;
  const made = new Function('rop2', 'canvas', 'clock', 'opened', body)(rop2, canvas, clock, opened);
  return { ...made, opened };
}

function makeHost(session, clock, rop2) {
  const canvas = { dataset: {}, width: 240, height: 400 };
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
  const seams = makeSeams(rop2, canvas, clock);
  const adapter = createRoP2SelectAdapter({ canvas, publish: () => {}, session: seams.seam });
  adapter.mount();
  rop2Host.select = adapter;
  return { host, adapter, rop2, ...seams };
}

/** One production host frame: frame head at `at`, the Render work at `at + work`. */
function frame(h, clock, at, ms, work = 0) {
  const previousNow = Date.now;
  try {
    clock.now = at + work;
    h.rop2.frameSampleAt = at;
    h.host.rop2GameSlice(ms);
  } finally {
    Date.now = previousNow;
  }
}

test('S18-R3-02 choice: a 15 s choice drawn at 15001 has 999 ms left and commits (drawSTimer @0x3d798)', () => {
  const clock = { now: 1000 };
  const s = bareTimedSelect(15);
  const rop2 = { session: s, advanceRoomTick: () => false, frameSampleAt: 0, selectClockSampleAt: 0 };
  const h = makeHost(s, clock, rop2);
  const previousNow = Date.now;
  Date.now = () => clock.now;
  try {
    // Frame head 1000 is the arm frame (elapsed 0): 280 later 50 ms frames
    // reach frame head 15000 with one millisecond of Process work.
    for (let i = 1; i <= 279; i += 1) frame(h, clock, 1000 + i * 50, 50, 1);
    assert.equal(s.select.closePhase, 0, 'still open at frame head 14950 / render 14951 (display 1)');
    assert.equal(rop2SelectTimerValue(15, s.select.timerElapsedMs).displaySeconds, 1);
    // 280th frame: frame head 15000, draw at 15001 -> elapsed 14001, display 0.
    frame(h, clock, 1000 + 280 * 50, 50, 1);
    assert.equal(s.select.timerElapsedMs, 14001, 'drawSTimer samples the Render clock (@0x3d798), not the frame head');
    assert.ok(s.select.closePhase >= 1, 'displayed seconds 0 commits the choice (@0x3d728-@0x3d770)');
    assert.equal(s.select.confirmedIndex, 0);
  } finally {
    Date.now = previousNow;
  }
});

test('S18-R3-02 choice: clock advance after entering tick is observed by drawSTimer inside EventMgr_Render', () => {
  const clock = { now: 1000 };
  const s = bareTimedSelect(15);
  const rop2 = { session: s, advanceRoomTick: () => false, frameSampleAt: 0, selectClockSampleAt: 0 };
  const h = makeHost(s, clock, rop2);
  const previousNow = Date.now;
  const chapterWork = s.accrueChapterTime;
  Date.now = () => clock.now;
  try {
    for (let i = 1; i <= 279; i += 1) frame(h, clock, 1000 + i * 50, 50, 0);
    assert.equal(s.select.closePhase, 0);

    // Frame head 15000: clock is 15000 when entering tick, but advances 1 ms
    // during Process / chapter accrual before EventMgr_Render reaches drawSTimer.
    s.accrueChapterTime = function (...args) {
      clock.now += 1;
      return chapterWork.apply(this, args);
    };

    frame(h, clock, 15000, 50, 0);
    assert.equal(s.select.timerElapsedMs, 14001, 'drawSTimer observed the 1 ms advance inside tick');
    assert.ok(s.select.closePhase >= 1, 'choice commits at 14001 ms');
    assert.equal(rop2.selectClockSampleAt, 15001, 'host ledger records the live draw sample');
  } finally {
    Date.now = previousNow;
    s.accrueChapterTime = chapterWork;
  }
});

test('P2L6e-REV-01 choice: independent clock reads at 15000/15001 stay open with display 1; 15001/15001 commits (EventMgr_drawSTimer @0x3d798/@0x3d7c8)', () => {
  // EventMgr_drawSTimer @0x3d484:
  // First read at @0x3d798 computes remaining in r6:r7 = limit - elapsed1.
  // Second read at @0x3d7c8 computes elapsed in r2:r3 = elapsed2.
  // Only elapsed2 >= limitMs forces display seconds to zero (0x3d500..0x3d520 / 0x3d7ec).
  // Otherwise 0x3d800..0x3d884 derives seconds from first-read remaining;
  // 0x3d728..0x3d760 commits only when those seconds <= 0.
  const runChoice = (reads) => {
    const s = bareTimedSelect(15);
    for (let i = 1; i <= 279; i += 1) {
      s.tick(50, null, { deferPoll: true, frameHeadAt: 1000 + i * 50, now: () => 1000 + i * 50 });
    }
    let n = 0;
    s.tick(50, null, { deferPoll: true, frameHeadAt: 15000, now: () => reads[Math.min(n++, reads.length - 1)] });

    const canvas = { width: 240, height: 400, dataset: {} };
    const seams = makeSeams({ session: s }, canvas, { now: 15000 });
    const adapter = createRoP2SelectAdapter({ canvas, session: seams.seam });
    adapter.mount();
    const plan = adapter.plan();
    const digitSrc = plan.draws.filter((d) => d.bank === 'STIMER').map((d) => d.srcX);
    const tens = digitSrc[0] / ROP2_SELECT.timer.frameWidth;
    const ones = digitSrc[1] / ROP2_SELECT.timer.frameWidth;
    const renderedSeconds = tens * 10 + ones;
    const barFill = plan.draws.find((d) => d.kind === 'rect' && d.color === ROP2_SELECT.timer.bar.fill);
    const publishedTimer = JSON.parse(canvas.dataset.rop2SelectTimer);

    return {
      consumed: n,
      elapsed: s.select.timerElapsedMs,
      displaySeconds: s.select.displaySeconds,
      closePhase: s.select.closePhase,
      confirmed: s.select.confirmed,
      renderAnchor: s.lastClockAnchors().selectRenderAt,
      renderedSeconds,
      barFillW: barFill?.w ?? 0,
      publishedTimer,
      publishedExpired: canvas.dataset.rop2SelectExpired,
    };
  };

  // Case 1: reads 15000/15001 -> displaySeconds 1, elapsed 14001 (< 15000 limit) -> stays OPEN
  const crossing = runChoice([15000, 15001]);
  assert.equal(crossing.consumed, 2);
  assert.equal(crossing.elapsed, 14001);
  assert.equal(crossing.displaySeconds, 1, 'first read at 15000 yields displayed seconds 1');
  assert.equal(crossing.closePhase, 0, 'second read 14001 < 15000 limit does not force zero, choice remains open');
  assert.equal(crossing.confirmed, false);
  assert.equal(crossing.renderAnchor, 15001);
  assert.equal(crossing.renderedSeconds, 1, 'EventMgr_drawSTimer @0x3d798/@0x3d800..0x3d884 paints 01 digits from first read');
  assert.equal(crossing.barFillW, 4, 'EventMgr_drawSTimer @0x3d6f8/@0x3d8c4 paints nonzero bar fill (fillW = 1*65/15 = 4)');
  assert.equal(crossing.publishedTimer.displaySeconds, 1);
  assert.equal(crossing.publishedTimer.expired, false);
  assert.equal(crossing.publishedExpired, '0');

  // Case 2: reads 15001/15001 -> displaySeconds 0 -> COMMITS
  const expired = runChoice([15001, 15001]);
  assert.equal(expired.consumed, 2);
  assert.equal(expired.elapsed, 14001);
  assert.equal(expired.displaySeconds, 0, 'first read at 15001 yields displayed seconds 0');
  assert.ok(expired.closePhase >= 1, 'displayed seconds <= 0 commits timeout');
  assert.equal(expired.confirmed, true);
  assert.equal(expired.renderAnchor, 15001);
  assert.equal(expired.renderedSeconds, 0, 'EventMgr_drawSTimer @0x3d520 paints 00 digits on expiry');
  assert.equal(expired.barFillW, 0, 'bar fill is empty on expiry');
  assert.equal(expired.publishedTimer.displaySeconds, 0);
  assert.equal(expired.publishedTimer.expired, true);
  assert.equal(expired.publishedExpired, '1');
});

test('P2L6e-REV-01 choice resume: unpause samples anchor before draw samples, including resume-to-draw time (EventMgr_drawSelect @0x3dc54 -> STimerPause @0x3a298 -> drawSTimer @0x3db2c)', () => {
  // Resume calls STimerPause(0) at @0x3dc58, which samples anchor at @0x3a298;
  // draw then runs at @0x3db2c and independently samples twice (@0x3d798, @0x3d7c8).
  // With bank 13999, resume 100000, and draw reads 100002/100002, 2 ms elapse from resume to draw:
  // total elapsed 14001 ms -> displayed seconds 0, closePhase >= 1, timeout commits.
  const planFor = (s, now) => {
    const canvas = { width: 240, height: 400, dataset: {} };
    const seams = makeSeams({ session: s }, canvas, { now });
    const adapter = createRoP2SelectAdapter({ canvas, session: seams.seam });
    adapter.mount();
    const plan = adapter.plan();
    const digitSrc = plan.draws.filter((d) => d.bank === 'STIMER').map((d) => d.srcX);
    const tens = digitSrc[0] / ROP2_SELECT.timer.frameWidth;
    const ones = digitSrc[1] / ROP2_SELECT.timer.frameWidth;
    const barFill = plan.draws.find((d) => d.kind === 'rect' && d.color === ROP2_SELECT.timer.bar.fill);
    return {
      renderedSeconds: tens * 10 + ones,
      barFillW: barFill?.w ?? 0,
      publishedTimer: JSON.parse(canvas.dataset.rop2SelectTimer),
      publishedExpired: canvas.dataset.rop2SelectExpired,
    };
  };

  const s = bareTimedSelect(15);
  s.tick(13999, null, { deferPoll: true, frameHeadAt: 14999, now: () => 14999 });
  assert.equal(s.select.timerElapsedMs, 13999);
  s.setSelectTimerPaused(true);

  let n = 0;
  const reads = [100000, 100002, 100002];
  s.tick(50, null, { deferPoll: true, frameHeadAt: 99950, now: () => reads[Math.min(n++, reads.length - 1)] });

  assert.equal(n, 3, 'consumed resume anchor sample + 2 drawSTimer samples');
  assert.equal(s.select.timerElapsedMs, 14001, 'banked 13999 + 2 ms elapsed from resume to draw');
  assert.equal(s.select.displaySeconds, 0, '14001 ms elapsed reaches 0 displayed seconds');
  assert.ok(s.select.closePhase >= 1, 'choice commits at 0 displayed seconds');
  assert.equal(s.select.confirmed, true);
  const anchors = s.lastClockAnchors();
  assert.equal(anchors.selectAt, 100000, 'selectAt recorded resume anchor sample');
  assert.equal(anchors.selectRenderAt, 100002, 'selectRenderAt recorded draw sample');
  const committedPlan = planFor(s, 100002);
  assert.equal(committedPlan.renderedSeconds, 0);
  assert.equal(committedPlan.barFillW, 0);
  assert.equal(committedPlan.publishedTimer.expired, true);
  assert.equal(committedPlan.publishedExpired, '1');

  // Resume path that remains open: 1 ms at first read (14000 ms elapsed -> display 1), 2 ms at second read (14001 ms elapsed < limit)
  const sOpen = bareTimedSelect(15);
  sOpen.tick(13999, null, { deferPoll: true, frameHeadAt: 14999, now: () => 14999 });
  sOpen.setSelectTimerPaused(true);
  let nOpen = 0;
  const readsOpen = [100000, 100001, 100002];
  sOpen.tick(50, null, { deferPoll: true, frameHeadAt: 99950, now: () => readsOpen[Math.min(nOpen++, readsOpen.length - 1)] });
  assert.equal(sOpen.select.timerElapsedMs, 14001);
  assert.equal(sOpen.select.displaySeconds, 1);
  assert.equal(sOpen.select.closePhase, 0);
  assert.equal(sOpen.select.confirmed, false);
  const openPlan = planFor(sOpen, 100002);
  assert.equal(openPlan.renderedSeconds, 1, 'EventMgr_drawSTimer @0x3d798/@0x3d800..0x3d884 paints 01 digits from first read after resume');
  assert.equal(openPlan.barFillW, 4, 'EventMgr_drawSTimer paints nonzero bar fill after resume');
  assert.equal(openPlan.publishedTimer.expired, false);
  assert.equal(openPlan.publishedExpired, '0');
});

/* ------------------------------------------------------------ balance ---- */

test('S18-R3-02 balance: the slot-6 round is judged on the Render sample at 10001 (Balance_drawTimer @0x66f30)', async () => {
  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  s.pendingRequest = { type: 'minigame', slot: 6, backImgIdx: 0, mapBackImgIdx: 0 };
  s.wait = 'minigame';
  const h = createRealRoP2HostContext({ src: APP_SRC, session: s });
  await h.mount();
  assert.equal(h.getMini().state.popup, ROP2_MG_POPUP.INTRO);
  // Intro gate key on the first minigame frame; no Process work, so TimerPause(0)
  // (@0x68130) resumes the ctx timer at the frame-head clock 50.
  h.key(ROP2_MG_KEY.OK);
  h.setNow(1050);
  h.context.rop2.frameSampleAt = 1050;
  h.context.rop2GameSlice(50);
  h.paint(); // Balance_Render samples its clock during actual canvas painting.
  h.context.rop2.frameSampleAt = 0;
  assert.equal(h.getMini().state.popup, ROP2_MG_POPUP.PLAY);
  const timer = h.getMini().state.timer;
  assert.equal(timer.startMs, 50, 'the intro-gate TimerPause(0) stamps the KeyProc clock');
  assert.equal(h.getMini().clockMs, 50, 'rop2Mini.clockMs is the frame-head stamp');

  // Frame heads 100..9050 (clockMs 50..9050). Every frame's Render is at
  // frameHead + 1 ms; on clockMs 9050 the head elapsed is exactly 9000 ms
  // (remaining 1000 -> display 1) but the drawSTimer-equivalent Render sample
  // is 9001 ms (remaining 999 -> display 0 -> verdict).
  let head = 100;
  let judgedAt = null;
  for (let i = 0; i < 220; i += 1) {
    head += 50;
    h.setNow(head + 1);
    h.context.rop2.frameSampleAt = head;
    h.context.rop2GameSlice(50);
    h.paint();
    h.context.rop2.frameSampleAt = 0;
    if (h.getMini().state.popup !== ROP2_MG_POPUP.PLAY) { judgedAt = h.getMini().clockMs; break; }
  }
  assert.equal(judgedAt, 9050, 'judged on the frame whose Render sample reaches 9001 ms of the 10 s countdown');
  assert.ok([ROP2_MG_POPUP.SUCCESS, ROP2_MG_POPUP.FAILURE].includes(h.getMini().state.popup));
});
