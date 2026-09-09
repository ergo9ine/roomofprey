// S18-V02: Notebook return resumes playtime with one clock sample in
// GameFrame_Process. Native GMenuFrame_Finalize 0x3b140 tail-calls
// GameFrame_SetElementFunc without sampling playtime. The next
// GameFrame_Process 0x3dd60: TimerPause(0) at 0x3dde8 resumes gas,
// then PlaytimePause(0) at 0x3dddc resumes playtime using ONE
// MC_knlCurrentTime sample at 0x3d708.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { parse } from 'acorn';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { hostContext } from './helpers/s07-host.js';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');

// Extract the two consecutive blocks from gameStep that handle
// menuReturnPending playtime and retainedNativePlaytimePaused.
function extractMenuReturnBlocks() {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  const gameStepNode = ast.body.find(n =>
    n.type === 'FunctionDeclaration' && n.id.name === 'gameStep');
  assert.ok(gameStepNode, 'gameStep function exists');
  const body = source.slice(gameStepNode.start, gameStepNode.end);

  const menuReturnIdx = body.indexOf('if (menuReturnPending && resumeOwner.playtime === true');
  assert.ok(menuReturnIdx >= 0, 'menuReturnPending block exists');

  const pausedBlockIdx = body.indexOf('if (retainedNativePlaytimePaused) {', menuReturnIdx);
  assert.ok(pausedBlockIdx >= 0, 'retainedNativePlaytimePaused block exists');

  const wrapperIdx = body.lastIndexOf('if (session.gamePack?.id === 1', pausedBlockIdx);
  assert.ok(wrapperIdx >= 0, 'wrapper block exists');

  let depth = 0, endIdx = wrapperIdx;
  for (let i = wrapperIdx; i < body.length; i++) {
    if (body[i] === '{') depth++;
    else if (body[i] === '}') { depth--; if (depth === 0) { endIdx = i + 1; break; } }
  }

  return body.slice(menuReturnIdx, endIdx);
}

const blocks = extractMenuReturnBlocks();

function fixture(packId = 1) {
  let wall = 1000;
  const clockLog = [];
  const context = vm.createContext({
    session: { gamePack: { id: packId },
      snapshot: () => ({ wait: null, mapId: 17 }) },
    menuReturnPending: true,
    resumeOwner: null,
    Date: {
      now: () => {
        clockLog.push(wall);
        return wall;
      },
    },
    // Approved ROP1-B70 (S18-08): the pack-1 playtime anchors sample the
    // monotonic clock; keep it in step with the fixture's wall clock.
    gameTouchClock: () => {
      clockLog.push(wall);
      return wall;
    },
    paused: false, halt: null, mg: null, secondary: null,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    isRoomIdle: snap => snap.wait === null,
    snap: { wait: null },
    retainedNativePlaytimePaused: true,
    retainedNativePlaytimeAnchor: 1000,
    lastPlaytimeTick: 1000,
    playtimeMs: 5000,
    pendingRoomTimerResume: null,
  });
  return {
    c: context,
    clockLog,
    setWall(v) { wall = v; },
    run() { vm.runInContext(blocks, context); },
  };
}

// When menuReturnPending is true and retainedNativePlaytimePaused is true,
// exactly ONE Date.now() call should set both retainedNativePlaytimeAnchor
// and lastPlaytimeTick to 7000. Base took two calls and set both to 7001.
test('S18-V02: notebook return uses exactly one playtime sample (anchor=7000)', () => {
  const { c, run } = fixture();
  c.resumeOwner = { playtime: true };
  c.pendingRoomTimerResume = c.resumeOwner;
  let callIdx = 0;
  let clockReads = 0;
  const samples = [7000, 7001, 7002];
  // Approved ROP1-B70 (S18-08): pack-1 playtime resume samples gameTouchClock.
  c.gameTouchClock = () => {
    clockReads++;
    return samples[Math.min(callIdx++, samples.length - 1)];
  };
  run();
  assert.equal(clockReads, 1, 'exactly one playtime read taken');
  assert.equal(c.retainedNativePlaytimePaused, false, 'playtime is resumed');
  assert.equal(c.retainedNativePlaytimeAnchor, 7000, 'anchor is 7000 (first sample)');
  assert.equal(c.lastPlaytimeTick, 7000, 'lastPlaytimeTick is 7000 (same sample)');
  assert.equal(c.pendingRoomTimerResume, null, 'receipt consumed');
});

test('S18-V02: no millisecond lost between menu return and playtime resume', () => {
  const { c, run } = fixture();
  c.resumeOwner = { playtime: true };
  c.pendingRoomTimerResume = c.resumeOwner;
  let callIdx = 0;
  let clockReads = 0;
  const samples = [7000, 7001];
  // Approved ROP1-B70 (S18-08): pack-1 playtime resume samples gameTouchClock.
  c.gameTouchClock = () => {
    clockReads++;
    return samples[Math.min(callIdx++, samples.length - 1)];
  };
  run();
  assert.equal(clockReads, 1, 'single sample taken, preventing 1ms gap');
  assert.equal(c.retainedNativePlaytimeAnchor, 7000, 'anchor is 7000');
  assert.equal(c.lastPlaytimeTick, 7000, 'lastPlaytimeTick is 7000');
  assert.equal(c.retainedNativePlaytimePaused, false);
});

// Non-pack1 control: still uses the menuReturnPending path
test('S18-V02: non-pack1 control uses menuReturnPending path', () => {
  const { c, run } = fixture(2); // Pack 2
  c.retainedNativePlaytimePaused = true;
  c.resumeOwner = { playtime: true };
  c.pendingRoomTimerResume = c.resumeOwner;
  let callIdx = 0;
  let clockReads = 0;
  const samples = [7000, 7001];
  c.Date = {
    now: () => {
      clockReads++;
      return samples[Math.min(callIdx++, samples.length - 1)];
    },
  };
  run();
  assert.equal(clockReads, 1, 'non-pack1 takes exactly one sample');
  assert.equal(c.lastPlaytimeTick, 7000, 'non-pack1 updates lastPlaytimeTick');
  assert.equal(c.pendingRoomTimerResume, null, 'receipt consumed');
});

// Unpaused control: non-paused pack 1 still gets its anchor
test('S18-V02: unpaused control still gets its anchor', () => {
  const { c, run } = fixture();
  c.retainedNativePlaytimePaused = false;
  c.resumeOwner = { playtime: true };
  c.pendingRoomTimerResume = c.resumeOwner;
  let callIdx = 0;
  let clockReads = 0;
  const samples = [7000, 7001];
  // Approved ROP1-B70 (S18-08): pack-1 playtime resume samples gameTouchClock.
  c.gameTouchClock = () => {
    clockReads++;
    return samples[Math.min(callIdx++, samples.length - 1)];
  };
  run();
  assert.equal(clockReads, 1, 'unpaused playtime uses exactly one sample');
  assert.equal(c.lastPlaytimeTick, 7000, 'unpaused playtime uses the first sample');
  assert.equal(c.retainedNativePlaytimePaused, false);
});

// Whole Process sequence: GMenuFrame_Finalize 0x3b140 installs GameFrame without a playtime read.
// GameFrame_Process 0x3dd60: TimerPause(0) at 0x3dde8 resumes gas (sample 7000),
// then PlaytimePause(0) at 0x3dddc resumes playtime with ONE sample at 0x3d708 (sample 7001).
test('S18-V02: full gameStep executes gas resume at T+7000 then playtime resume at T+7001', () => {
  const clockLog = [];
  let callIdx = 0;
  const samples = [7000, 7001, 7002]; // 7002 must NOT be sampled!

  const session = {
    gamePack: { id: 1 },
    snapshot: () => ({ wait: null, mapId: 17 }),
    nativeDialogueServiceCount: 0,
    nativeCursorInput: null,
    tick() { throw new Error('stop_after_process'); },
  };
  // Approved ROP1-B70 (S18-08) / ROP1-B122 (S18-02, round 11): the gas resume
  // and the pack-1 playtime resume both sample gameTouchClock.
  const sample = () => {
    const v = samples[Math.min(callIdx++, samples.length - 1)];
    clockLog.push(v);
    return v;
  };

  const timerRun = { running: false, minutes: 1, remainingMs: 60000, endsAt: 0 };
  const c = hostContext(['resumeTimer', 'shouldResumeTimer', 'gameStep'], {
    GAME_PACK: { id: 1 }, screen: 'game', request: 1,
    session,
    lastSnap: session.snapshot(),
    paused: false, halt: null, mg: null, secondary: null,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    isRoomIdle: snap => snap.wait === null,
    Date: { now: sample },
    gameTouchClock: sample,
    timerRun,
    timerExpired: false,
    gameTickMs: 55, lastTick: 1000,
    retainedNativePlaytimePaused: true,
    retainedNativePlaytimeAnchor: 1000,
    lastPlaytimeTick: 1000,
    playtimeMs: 5000,
    pendingRoomTimerResume: { session, request: 1, timer: timerRun, playtime: true },
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingQuickSaveIsCurrent: () => false,
    pendingCheckpointPlaytimeResume: null,
    loaderBoundaries: [],
    effects: [],
    processNativeCursorInput() {},
    serviceNativeMapBgm() {},
    consumeNativeChoicePoint() {},
    pauseWithBoundary() {},
    gate: { isCurrent: t => t === 1 },
  });

  // Run gameStep: it resumes gas (resumeTimer at 0x3dde8), then resumes playtime (0x3dddc)
  try {
    c.gameStep(1);
  } catch (e) {
    if (e.message !== 'stop_after_process') throw e;
  }

  assert.equal(clockLog.length, 2, 'gameStep took exactly 2 clock reads (gas then playtime)');
  assert.equal(clockLog[0], 7000, 'gas resumed with sample 1 (T+7000)');
  assert.equal(clockLog[1], 7001, 'playtime resumed with sample 2 (T+7001)');
  assert.equal(c.timerRun.running, true, 'gas timer resumed');
  assert.equal(c.timerRun.endsAt, 7000 + 60000, 'gas endsAt is 7000 + 60000');
  assert.equal(c.retainedNativePlaytimePaused, false, 'playtime unpaused');
  assert.equal(c.retainedNativePlaytimeAnchor, 7001, 'playtime anchor is 7001');
  assert.equal(c.lastPlaytimeTick, 7001, 'lastPlaytimeTick is 7001');
  assert.equal(c.pendingRoomTimerResume, null, 'pendingRoomTimerResume consumed');
});
