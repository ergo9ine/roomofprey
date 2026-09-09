/** [P3-S21-07] Frame-rate changes belong to GameFrame_SetElementFunc entries.
 *
 *  Native: GameFrame_SetElementFunc @0x503a8 is the ONLY caller of
 *  MyTimer_setFrameRateDefault @0x7e914 (@0x503b8); MyTimer_setTimer's tail
 *  @0x7ea38 forces MyTimer_setFrameRateMenu 20 fps (@0x7e934) on resume.
 *  EventMgr_onMsgMapLoaded @0x4c468 calls SetElementFunc (@0x4c480) only when
 *  the load had NO entry event; EventMgr_tickEvent calls it on every event
 *  completion (@0x4bf60/@0x4bfc8/@0x4bfd0). A run start is not an entry by
 *  itself: the opening event keeps 50 ms.
 *
 *  The VM publishes those entries as a monotone sequence; this test drives the
 *  real session transitions and the production host sync slice extracted from
 *  src/app.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { bootPack3 } from './helpers/rop3-boot-fixture.js';
import { scheduledHost } from './helpers/rop3-s21-host.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const source = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const names = new Set(['rop3SyncElementFrameRate', 'rop3SetElementFrameRate', 'rop3Pump']);
const found = new Map();
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && names.has(node.id?.name)) {
    found.set(node.id.name, source.slice(...node.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
})(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));

function session(scenes) {
  const maps = scenes.map(({ id, roomId = id, conds = ['00'], funcs = ['5c07'] }) => ({
    id, roomId, header: { room: roomId }, imageId: 0, doors: [],
    conditions: { count: conds.length, chunks: conds.map((hex, c) => ({ id: c, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, c) => ({ id: c, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 1, entries: [{ id: 0, text: 'text' }] },
  }));
  return new RoP3GameSession({ maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
}

test('native: an entry event keeps the 50 ms timer; its completion and an event-free load each publish a SetElementFunc entry', () => {
  // Scene 0 entry = op13[0] (one yield frame); scene 1 has no condition bank
  // (checkAndDoEvent(-1,0) returns 0 -> onMsgMapLoaded @0x4c480).
  const s = session([{ id: 0, conds: ['00'], funcs: ['0d00'] }, { id: 1, conds: [], funcs: [] }]);
  s.resetRoP3Run();
  s.enterMap(0);
  const atLoad = s.elementEnterSeq();
  assert.equal(atLoad, 0, 'an entry event owns the load frame: no GameFrame_SetElementFunc');
  s.tick(50);
  assert.equal(s.wait, null);
  assert.equal(s.elementEnterSeq(), 1, 'EventMgr_tickEvent completion @0x4bf60/@0x4bfc8/@0x4bfd0');
  // An already-idle re-drain ends no event (idleDrain): no new entry.
  s.tick(50);
  assert.equal(s.elementEnterSeq(), 1, 'idle tick is not a SetElementFunc entry');
  s.enterMap(1);
  assert.equal(s.elementEnterSeq(), 2, 'onMsgMapLoaded @0x4c480 with no entry event');
});

test('host sync: the configured default rate is applied once per new entry, never every frame', () => {
  assert.ok(found.has('rop3SyncElementFrameRate'), 'src/app.js carries rop3SyncElementFrameRate');
  let applied = 0;
  const ctx = {
    rop3GameStarted: true,
    rop3: { session: { elementEnterSeq: () => 3, _hostElementEnterSeen: 0 } },
    rop3SetElementFrameRate: () => { applied += 1; },
  };
  vm.runInContext(`${found.get('rop3SyncElementFrameRate')}\nglobalThis.sync = rop3SyncElementFrameRate;`,
    vm.createContext(ctx), { timeout: 10000 });
  ctx.sync();
  assert.equal(applied, 1, 'the first observed entry applies MyTimer_setFrameRateDefault @0x7e914');
  assert.equal(ctx.rop3.session._hostElementEnterSeen, 3);
  ctx.sync();
  assert.equal(applied, 1, 'later rAF frames do not reapply it');
  ctx.rop3GameStarted = false;
  ctx.rop3.session.elementEnterSeq = () => 4;
  ctx.sync();
  assert.equal(applied, 1, 'the title/menu phase never adopts the gameplay rate');
});

test('wiring: startRoP3Run no longer applies the gameplay rate; the pump syncs element entries', () => {
  const start = source.slice(source.indexOf('    async function startRoP3Run(mode) {'), source.indexOf('    // ------------------------------ ONE rAF pump'));
  assert.ok(!/rop3SetElementFrameRate\(\); \/\/ the GameFrame element takes the default rate/.test(start),
    'the unconditional run-start SetElementFunc is gone');
  assert.match(start, /_hostElementEnterSeen = rop3\.session\.elementEnterSeq\?\.\(\) \?\? 0;/,
    'the loader baselines the entry sequence before the run');
  assert.match(start, /rop3SyncElementFrameRate\(\);/,
    'only a load that actually entered GameFrame applies the default');
  const pump = source.slice(source.indexOf('    function rop3Pump(ts) {'), source.indexOf('    // ================= RO P3 WORLD INPUT'));
  assert.match(pump, /rop3SyncElementFrameRate\(\);/,
    'every timer callback re-checks the element entry sequence');
  // Resume keeps the S21-11 original bug's immediate 50 ms (marked separately).
  assert.match(source, /rop3FramePeriodMs = 50;/,
    'MainFrame_ShowNotify -> MyTimer_setTimer -> setFrameRateMenu stays');
});

test('production pump: event completion applies configured rate and arms next timer with updated period', async () => {
  // Native: 0x503b8 calls MyTimer_setFrameRateDefault. EventMgr_tickEvent invokes it
  // @0x4bf60/0x4bfc8/0x4bfd0 during MainFrame_Render. timerCB calls MainFrame_Render @0x7ea6c,
  // then tail-calls setTimerAfterPaint @0x7eaac which reads the UPDATED live period @0x7e974
  // and computes period minus elapsed @0x7e978.
  const { boot } = await bootPack3();
  const s = boot.session;
  s.resetRoP3Run();
  s.enterMap(1); // shipped scene 1
  for (let i = 0; i < 21; i += 1) s.tick(50);
  assert.equal(s.wait, 'title');
  assert.equal(s.elementEnterSeq(), 0);

  const deliveries = [];
  const ctx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: false,
    rop3PumpLastTs: 0, rop3FramePeriodMs: 50,
    ROP3_OPTION_SPEED: [7, 10, 13, 16, 19],
    rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 0], // speed 7 -> 1000/7 = 142ms
    canvas: { dataset: {} },
    rop3GameStarted: true,
    rop3: { session: s },
    rop3Mini: null, rop3RoomWallPendingMs: 0, rop3PlayWallPendingMs: 0,
    rop3PlaytimeSlice: () => {}, rop3GameMenuSlice: () => {}, rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {}, rop3MissionPopSlice: () => {}, rop3QuickSaveBandSlice: () => {},
    rop3Host: { saves: {} },
    rop3GameSlice: () => { s.tick(50); deliveries.push(ctx.rop3PumpLastTs); },
    rop3PaintFrame: () => {},
    requestAnimationFrame: () => {},
  };
  vm.runInContext([...found.values()].join('\n'), vm.createContext(ctx));

  // Set initial deadline to t=50
  ctx.rop3.session._hostPumpDeadline = 50;

  // Deliver at t=50: tick 22 runs, event completes, rop3SyncElementFrameRate updates to 142 ms,
  // and deadline is armed after the whole Process/Render callback for 50 + 142 = 192 ms.
  ctx.rop3Pump(50);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(deliveries, [50]);
  assert.equal(ctx.rop3FramePeriodMs, 142, 'updated to configured speed 7 (142 ms)');
  assert.equal(ctx.rop3.session._hostPumpDeadline, 192, 'next deadline armed with updated period from frameStart');

  // Poll at t=100 (50 ms later): must NOT deliver (100 + 10 = 110 <= 192)
  ctx.rop3Pump(100);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(deliveries, [50], 'poll at t=100 does not deliver early');

  // Poll at t=200: now due (200 + 10 = 210 > 192)
  ctx.rop3Pump(200);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(deliveries, [50, 200], 'next delivery occurs after the 142 ms period');
});

test('production pump: a later input rate change preserves the armed deadline', async () => {
  // MyTimer_setFrameRate @0x7e8bc only stores 1000/fps (@0x7e8e4).
  // GameFrame_SetElementFunc @0x503b8 calls it without starting a timer;
  // timerCB alone re-arms after Render (@0x7eaac -> 0x7e94c).
  const h = await scheduledHost();
  h.setSpeed(0); // game-menu return with the 7 fps option
  await h.pump(1000 + 1000 / 60);
  const armed = h.boot.session._hostPumpDeadline;
  assert.equal(armed, h.callbacks[0] + 142);
  await h.pump(1000 + 2000 / 60);
  h.setTime(1050);
  h.setSpeed(4); // later input returns to the GameFrame at 19 fps
  assert.equal(h.c.rop3FramePeriodMs, 52);
  assert.equal(h.boot.session._hostPumpDeadline, armed, 'the setter does not re-arm');
  for (let poll = 3; poll <= 9; poll += 1) await h.pump(1000 + poll * 1000 / 60);
  const expectedPoll = 1000 + 9 * 1000 / 60;
  assert.deepEqual(h.callbacks, [1000 + 1000 / 60, expectedPoll],
    'next delivery is the first poll with now+10 > the original 142 ms deadline');
  assert.equal(h.boot.session._hostPumpDeadline, expectedPoll + 52,
    'only the completing callback uses the newly selected period');
});
