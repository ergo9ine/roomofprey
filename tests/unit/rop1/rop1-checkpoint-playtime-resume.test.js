// Consolidated unit suite (1 source file): tests/unit/rop1/rop1-checkpoint-playtime-resume.test.js
import { trackNativeNotebookColor } from '../../../src/game/native-notebook-color.js';
import { isRoomIdle } from '../../../src/game/player-actions.js';
import { GameSession } from '../../../src/game/vm.js';
import { fingerprintOf, loadGame, saveGame, slotKey } from '../../../src/storage/saves.js';
import { createNativeTitleMenu, mountNativeTitleMenu } from '../../../src/ui/native-title-menu.js';
import { decideCheckpointContinue, decideNoCheckpointContinue } from '../../../src/ui/native-title-transaction.js';
import { extractHostFunctions } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { installHostInputState } from '../../helpers/host-input-source.js';
import { parse } from 'espree';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// Actual loadFromSlot/frameLoop/gameStep with the established real-save/VM
// fixture. Storage and paint completion are controlled IO, not native pixels.
// Approved ROP1-B124 (S15-V01): LoadFrame_Process @0x4d79c calls PlaytimeStart
// @0x3da74; port unpauses playtime at load so warm Continue counts the C0 opening
// interval like cold Continue, while keeping gameover-nextcycle (ROP1-B63) paused.
// GameFrame_Process @0x3dd78..0x3dddc runs after the C0 EventMgr Render.

// Reuse only setup declarations from the existing Continue fixture. Its test
// registrations are not evaluated, and no extracted product function is edited.
const fixtureUrl = new URL("./unit/rop1/rop1-continue-loader-boundary.test.js", __TESTS_URL);
const fixtureText = fs.readFileSync(fixtureUrl, 'utf8');
const fixtureAst = parse(fixtureText, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const firstTest = fixtureAst.body.find(n => n.type === 'ExpressionStatement'
  && n.expression.type === 'CallExpression' && n.expression.callee.name === 'test');
assert.ok(firstTest, 'locate the existing fixture before any test registration');
let fixtureSetup = fixtureText.slice(0, firstTest.range[0]);
const fixtureEdits = fixtureAst.body.filter(n => n.type === 'ImportDeclaration')
  .map(n => ({ start: n.range[0], end: n.range[1], text: '' }));
function locateImportUrl(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'MemberExpression' && node.object?.type === 'MetaProperty'
    && node.object.meta.name === 'import' && node.object.property.name === 'meta' && node.property.name === 'url'
    && node.range[1] < firstTest.range[0]) {
    fixtureEdits.push({ start: node.range[0], end: node.range[1], text: JSON.stringify(fixtureUrl.href) });
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(locateImportUrl);
    else if (value?.type) locateImportUrl(value);
  }
}
locateImportUrl(fixtureAst);
for (const edit of fixtureEdits.sort((a, b) => b.start - a.start)) {
  fixtureSetup = fixtureSetup.slice(0, edit.start) + edit.text + fixtureSetup.slice(edit.end);
}
const makeFixture = new Function('assert', 'fs', 'vm', 'parse', 'GameSession', 'trackNativeNotebookColor', 'isRoomIdle',
  'saveGame', 'loadGame', 'fingerprintOf', 'slotKey', 'createNativeTitleMenu', 'mountNativeTitleMenu',
  'decideCheckpointContinue', 'decideNoCheckpointContinue', 'extractHostFunctions', 'installHostInputState', 'URL',
  `${fixtureSetup}\nreturn fixture;`)(assert, fs, vm, parse, GameSession, trackNativeNotebookColor, isRoomIdle,
  saveGame, loadGame, fingerprintOf, slotKey, createNativeTitleMenu, mountNativeTitleMenu,
  decideCheckpointContinue, decideNoCheckpointContinue, extractHostFunctions, installHostInputState, URL);
const app = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const SAVED = 7890, RESTORE = 100050, PERIOD = 55;

async function loadedFixture(inheritedPaused = true) {
  const f = await makeFixture(1, 19), c = f.c;
  // Warm QuitMenu->title retained the native pause bit; a cold process did
  // not. This is explicit fixture state, not a guess from session existence.
  c.retainedNativePlaytimePaused = inheritedPaused;
  c.pendingCheckpointPlaytimeResume = null;
  c.pendingAppTimerResume = null;
  // Unrelated title-return owner stays absent. Use actual timer resume, so a
  // proposed playtime fix cannot accidentally release the gas clock during C0.
  c.nativeTitleReturnOwnsInput = () => false;
  vm.runInContext(extractHostFunctions(app, ['shouldResumeTimer', 'resumeTimer']).source, c);
  for (const name of ['loadFromSlot', 'frameLoop', 'gameStep']) {
    assert.equal(c[name].toString(), extractHostFunctions(app, [name]).source.trim(),
      `${name} must be the exact current product function`);
  }
  const recordPaint = c.renderGame;
  c.renderGame = async (...args) => {
    const paintedSession = c.session;
    await recordPaint(...args);
    // The existing fixture records the paint. This explicit completion drives
    // the real VM's title counter, just as a successful production paint does.
    if (c.session === paintedSession && c.gate.isCurrent(args[0])) paintedSession.didRender();
  };
  await c.titleContinueFlow();
  await f.frame(RESTORE);
  assert.notEqual(c.session, f.original);
  assert.equal(c.session.snapshot().mapId, 19);
  assert.equal(c.session.snapshot().wait, 'fade');
  assert.equal(c.playtimeMs, SAVED);
  assert.equal(c.lastPlaytimeTick, RESTORE);
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.remainingMs, 123456);
  assert.deepEqual(f.storage(), f.rawBefore, 'Continue does not rewrite the checkpoint');
  return f;
}

test('cold Continue keeps the restored gas timer armed for minigame HUD and expiry', async () => {
  const f = await loadedFixture(false), c = f.c;
  assert.equal(c.timerRun.running, false, 'C0 keeps the restored countdown paused');
  assert.equal(c.timerRun.remainingMs, 123456, 'do not round or reset saved milliseconds');
  assert.ok(c.timerRun.minutes > 0,
    'the actual minigame asset, HUD, and expiry owners use this armed marker');
  assert.deepEqual(f.storage(), f.rawBefore, 'arming the host timer must not rewrite the save');
});

for (const remaining of [0, 1, 60000, 60001]) test(`loading ${remaining}ms preserves the exact countdown and its armed state`, async () => {
  const f = await makeFixture(1, 19), c = f.c;
  saveGame(c.localStorage, 'manual:0', f.original, {
    fingerprint: c.fingerprint, timerRemainingMs: remaining, playtimeMs: SAVED,
  });
  const saved = c.localStorage.getItem(slotKey('manual:0'));
  c.loadFromSlot('manual:0', { deferLoader: true });
  assert.equal(c.timerRun.remainingMs, remaining);
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.endsAt, 0);
  assert.equal(c.timerRun.minutes > 0, remaining > 0,
    'positive sub-minute saves stay armed; a saved zero stays off');
  assert.equal(c.localStorage.getItem(slotKey('manual:0')), saved);
});

test('the Pack1 restored-timer repair does not change the other host branch', async () => {
  const f = await makeFixture(2, 19), c = f.c;
  c.loadFromSlot('manual:0', { deferLoader: true });
  assert.equal(c.timerRun.remainingMs, 123456);
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.endsAt, 0);
  assert.equal(c.timerRun.minutes, 0, 'leave non-Pack1 host metadata unchanged');
  assert.deepEqual(f.storage(), f.rawBefore);
});

test('Approved ROP1-B124 (S15-V01): warm Continue playtime accrues through real C0 fade/title like cold Continue', async () => {
  const f = await loadedFixture(), c = f.c, rows = [];
  let now = RESTORE;
  // Bounded fixture observation, not an input-plan repair or a native replay.
  // Finish the real C0 first, then assert every recorded clock observation so
  // fixture errors cannot be hidden by the first expected playtime failure.
  for (let n = 0; n < 100 && !isRoomIdle(c.session.snapshot()); n += 1) {
    const before = c.session.snapshot();
    now += PERIOD;
    await f.frame(now);
    rows.push({ now, beforeWait: before.wait, idle: isRoomIdle(c.session.snapshot()),
      playtime: c.playtimeMs, timerRunning: c.timerRun.running, paintCount: f.paints.length });
  }
  assert.ok(rows.some(r => r.beforeWait === 'fade'), 'actual C0 fade was serviced');
  assert.ok(rows.some(r => r.beforeWait === 'title'), 'actual C0 title was serviced');
  assert.ok(rows.at(-1)?.idle, 'C0 must retire within the bounded fixture');
  assert.equal(rows.at(-1).paintCount, rows.at(-2).paintCount,
    'owner-installing EventMgr Render holds the preceding framebuffer');
  for (const row of rows) {
    assert.equal(row.timerRunning, false, `gas must stay paused at ${row.now}`);
    assert.equal(row.playtime, SAVED + row.now - RESTORE, `warm C0 ${row.beforeWait} must accrue playtime at ${row.now} (ROP1-B124)`);
  }
});

test('Approved ROP1-B124 (S15-V01): first actual room Process preserves already-running playtime anchor on warm Continue', async () => {
  const f = await loadedFixture(), c = f.c;
  let now = RESTORE, steps = 0;
  while (!isRoomIdle(c.session.snapshot()) && steps++ < 100) {
    now += PERIOD;
    await f.frame(now);
  }
  assert.ok(isRoomIdle(c.session.snapshot()));
  const retiredAt = now;
  now += PERIOD;
  await f.frame(now);
  const firstRoom = { playtime: c.playtimeMs, anchor: c.lastPlaytimeTick,
    running: c.timerRun.running, remaining: c.timerRun.remainingMs, deadline: c.timerRun.endsAt };
  now += PERIOD;
  await f.frame(now);
  assert.equal(firstRoom.playtime, SAVED + (retiredAt + PERIOD - RESTORE), 'first GameFrame Process preserves already-running playtime anchor');
  assert.equal(firstRoom.anchor, retiredAt + PERIOD);
  assert.equal(firstRoom.running, true);
  assert.equal(firstRoom.remaining, 123456);
  assert.equal(firstRoom.deadline, retiredAt + PERIOD + 123456);
  assert.equal(c.retainedNativePlaytimePaused, false, 'real room Process preserves the unpaused playtime flag');
  assert.equal(c.playtimeMs, SAVED + (retiredAt + 2 * PERIOD - RESTORE), 'next Process accrues continuous running playtime');
  assert.deepEqual(f.storage(), f.rawBefore);
});

test('cold unpaused Continue accrues throughout real C0 while the loaded gas timer stays paused', async () => {
  const f = await loadedFixture(false), c = f.c, rows = [];
  assert.equal(c.pendingCheckpointPlaytimeResume, null, 'cold paused0 cannot acquire a warm paused1 receipt');
  assert.equal(c.retainedNativePlaytimePaused, false);
  let now = RESTORE;
  for (let n = 0; n < 100 && !isRoomIdle(c.session.snapshot()); n += 1) {
    const before = c.session.snapshot();
    now += PERIOD;
    await f.frame(now);
    rows.push({ now, beforeWait: before.wait, idle: isRoomIdle(c.session.snapshot()),
      playtime: c.playtimeMs, timerRunning: c.timerRun.running, pauseBit: c.retainedNativePlaytimePaused });
  }
  assert.ok(rows.some(r => r.beforeWait === 'fade'));
  assert.ok(rows.some(r => r.beforeWait === 'title'));
  assert.ok(rows.at(-1)?.idle);
  for (const row of rows) {
    assert.equal(row.playtime, SAVED + row.now - RESTORE, `cold C0 elapsed time at ${row.now}`);
    assert.equal(row.pauseBit, false, 'C0 may not synthesize PlaytimePause(1)');
    assert.equal(row.timerRunning, false, 'playtime and gas are independent pause states');
  }
  const retiredAt = now;
  await f.frame(now += PERIOD);
  assert.equal(c.playtimeMs, SAVED + now - RESTORE, 'first room Process preserves the already-running playtime anchor');
  assert.equal(c.timerRun.running, true);
  assert.equal(c.timerRun.endsAt, retiredAt + PERIOD + 123456);
  await f.frame(now += PERIOD);
  assert.equal(c.playtimeMs, SAVED + now - RESTORE);
  assert.deepEqual(f.storage(), f.rawBefore, 'no save rewriting to repair elapsed time');
});

test('Approved ROP1-B124 (S15-V01): warm and cold Continue both clear inherited pause bit and create no pending checkpoint resume receipt', async () => {
  const warm = await loadedFixture(true), cold = await loadedFixture(false);
  assert.ok(warm.original && cold.original, 'the shared fixture intentionally supplies a prior session in both cases');
  assert.equal(warm.c.pendingCheckpointPlaytimeResume, null, 'Approved ROP1-B124: warm Continue unpauses at load');
  assert.equal(cold.c.pendingCheckpointPlaytimeResume, null, 'cold Continue unpauses at load');
  assert.equal(warm.c.retainedNativePlaytimePaused, false, 'Approved ROP1-B124: warm Continue clears pause byte');
  assert.equal(cold.c.retainedNativePlaytimePaused, false, 'cold Continue starts with pause byte 0');
});

test('actual Hide/Show during warm C0 pauses and resumes running playtime (ROP1-B124)', async () => {
  const f = await loadedFixture(true), c = f.c;
  assert.equal(c.pendingCheckpointPlaytimeResume, null);
  assert.equal(c.retainedNativePlaytimePaused, false);
  vm.runInContext(extractHostFunctions(app, ['pauseTimer', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow']).source, c);
  // Preserve the real host callback bodies. Only audio output is controlled IO.
  c.bgmHiddenLive = false;
  c.audioOwner.pauseBgm = () => {};
  const callbacks = new Map();
  function find(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'VariableDeclarator' && ['onAppHidden', 'onAppVisible'].includes(node.id.name)) {
      assert.equal(callbacks.has(node.id.name), false, 'unique production lifecycle callback');
      callbacks.set(node.id.name, app.slice(...node.init.range));
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(find);
      else if (value?.type) find(value);
    }
  }
  find(parse(app, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  assert.equal(callbacks.size, 2);
  const hidden = vm.runInContext(`(${callbacks.get('onAppHidden')})`, c);
  const visible = vm.runInContext(`(${callbacks.get('onAppVisible')})`, c);
  c.onAppHidden = hidden;
  c.onAppVisible = visible;
  hidden();
  assert.equal(c.retainedNativePlaytimePaused, true);
  visible();
  assert.equal(c.retainedNativePlaytimePaused, false);
  assert.equal(c.lastPlaytimeTick, RESTORE, 'Show establishes the new anchor');
  await f.frame(RESTORE + PERIOD);
  assert.equal(c.playtimeMs, SAVED + PERIOD, 'first visible RAF accrues from the Show anchor');
  await f.frame(RESTORE + 2 * PERIOD);
  assert.equal(c.session.snapshot().wait, 'fade', 'test remains inside actual C0, before room Process');
  assert.equal(c.playtimeMs, SAVED + 2 * PERIOD, 'ShowNotify resumes during C0');
  assert.equal(c.pendingCheckpointPlaytimeResume, null);
  assert.deepEqual(f.storage(), f.rawBefore);
});

for (const stale of ['session', 'request']) test(`checkpoint pause cannot freeze replacement ${stale} ownership`, async () => {
  const f = await loadedFixture(), c = f.c;
  const retiredSession = c.session;
  if (stale === 'session') {
    // Replace only the session to prove identity is checked independently of
    // the request token. The old fixture session is a genuine idle map19 VM.
    f.original.drainEffects(); // discard the fixture setup's already-serviced effects
    c.session = f.original;
    c.lastSnap = c.session.snapshot();
  } else {
    c.request = c.gate.issue();
  }
  c.playtimeMs = 9000;
  c.lastPlaytimeTick = RESTORE;
  await f.frame(RESTORE + PERIOD);
  assert.equal(c.playtimeMs, 9000 + PERIOD, 'stale receipt cannot suppress the replacement owner clock');
  assert.equal(c.lastPlaytimeTick, RESTORE + PERIOD);
  assert.equal(c.session, stale === 'session' ? f.original : retiredSession);
  assert.deepEqual(f.storage(), f.rawBefore);
});
