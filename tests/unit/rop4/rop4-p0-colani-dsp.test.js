/**
 * P4-G00 / P4-G09 pins.
 *
 * P4-G00 — the two-phase colAni-show initialisation:
 *  - Phase A `GameData::InitGameData @0x93810`: 0x38d (`colAni show`) starts 0x00
 *    (HIDDEN). `extendRoP4State` alone must keep this shape — the objset parity
 *    vectors (`tests/unit/rop4/rop4-parity.test.js`) replay it directly.
 *  - Phase B New Game `FS_InitDGameData @0x8f8e8`: `memset(gd + 0x38d, 0xff,
 *    0x1c3)` (`@0x8fa88-0x8faa0`) shows EVERY colAni record. `initNewGame4`
 *    models it with the compact `ROP4_COLANI_DEFAULT_ON_KEY` entry inside the
 *    existing `objSwitch4` Map (a ROP4_SAVED_LANES member), so a script hide
 *    (`op54` / `SetEvtObjectSetShow`) still wins and DGame/SlotEvent round-trips
 *    carry the state with zero `diffRoP4Checkpoint` drift.
 *
 * P4-G09 — the DSPMenu data-save connect flow (`Option -> 게임 데이터 관리 ->
 * 예`): strict-original (and hosts without an offline service) keep the native
 * 60,000 ms `checkConnectOver()` hold; `patched` + `host.network.offline` lands
 * DSPMenu's own connection-notice state (8 / 9, string 233, mode 1) at once.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { applyObjShow4, buildObjectTables4 } from '../../../src/packs/rop4/domain/object-state.js';
import { createRoP4PatchPolicy } from '../../../src/packs/rop4/domain/patches/policy.js';
import { diffRoP4Checkpoint } from '../../../src/packs/rop4/application/save.js';
import { loadRoP4Scenario } from '../../../src/packs/rop4/domain/scenario.js';
import {
  extendRoP4State,
  getObjSwitch4,
  setObjSwitch4,
  ROP4_COLANI_DEFAULT_ON_KEY,
} from '../../../src/packs/rop4/domain/state.js';
import { RoP4GameSession } from '../../../src/packs/rop4/application/vm.js';
import { FRAME } from '../../../src/packs/rop4/presentation/ui/frame-controller.js';
import { makeHost } from '../../helpers/rop4-ui-host.js';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');

/* ---------------- Scene 1 (소각로) from the staged assets ------------- */

const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(path.join(A4, 'scenario.json'), 'utf8')));
const mapsJson = JSON.parse(fs.readFileSync(path.join(A4, 'maps.json'), 'utf8'));
const mapByFile = new Map(mapsJson.maps.map((e) => [Number(/^df(\d+)_0$/.exec(e.name)[1]), e.map]));

function sceneMap(id) {
  const record = scenario.byScene.get(id);
  assert.ok(record, `staged scenario has scene ${id}`);
  return {
    id: record.id,
    imageId: 0,
    entry: record.header.entry,
    mapFile: record.header.mapFile,
    bg: record.header.bg,
    objects: buildObjectTables4(mapByFile.get(record.header.mapFile)),
    doors: [],
    functions: record.functions,
    conditions: record.conditions,
    strings: record.strings,
  };
}

const SCENE1 = sceneMap(1);

function scene1Session() {
  return new RoP4GameSession({
    maps: [SCENE1], sprites: [], imageDimensions: new Map(), gamePack: { id: 4 }, clearCount: 0,
  });
}

/** Run the entry script to idle (scene 1's entry parks a camera effect). */
function drainSession(session, limit = 500) {
  for (let i = 0; i < limit; i += 1) {
    if (session.wait === null || session.wait === undefined) {
      if ((session.funcQueue ?? []).length === 0) return;
      session.tick();
    } else if (session.wait === 'dialogue') session.advanceDialogue();
    else session.tick();
  }
  throw new Error(`scene 1 entry did not settle (wait=${session.wait})`);
}

/* ---------------------------- P4-G00 --------------------------------- */

test('Phase A: extendRoP4State alone keeps colAni show HIDDEN (InitGameData @0x93810 parity)', () => {
  const game = {};
  extendRoP4State(game);
  assert.equal(game.objSwitch4.size, 0, 'no New Game marker before initNewGame4');
  for (const bit of [0, 1, 6, 19, 20]) assert.equal(getObjSwitch4(game, 0x38d, bit), 0);
  // The four InitGameData 0xff lanes stay SHOWN/EXISTING (Phase A parity).
  for (const base of [0xc59, 0x10c0, 0x1131, 0x1598]) assert.equal(getObjSwitch4(game, base, 0), 1);
});

test('Phase B: initNewGame4 models FS_InitDGameData 0x38d = 0xff', () => {
  const s = scene1Session();
  s.initNewGame4(() => 0);
  assert.equal(s.game.objSwitch4.get(ROP4_COLANI_DEFAULT_ON_KEY), 1, 'the New Game lane marker is installed');
  for (let i = 0; i < 6; i += 1) assert.equal(getObjSwitch4(s.game, 0x38d, i), 1, `colAni bit ${i}`);
  // Every non-colAni lane keeps the InitGameData defaults.
  assert.equal(getObjSwitch4(s.game, 0x14b6, 0), 0, 'door state stays 0');
  assert.equal(getObjSwitch4(s.game, 0x1598, 0), 1, 'door exist stays 1');
});

test('Scene 1 (소각로): every staged colAni record loads with show = 1 on a New Game', () => {
  const s = scene1Session();
  assert.equal(s.mapsById.get(1).objects.colAni.length, 6, 'scene 1 carries colAni[0..5] on df0_0');
  s.initNewGame4(() => 0);
  s.loadMap(1);
  assert.deepEqual(s.objects4.col.map((r) => r.show), [1, 1, 1, 1, 1, 1],
    'ObjectAutoSet reads the FS_InitDGameData-shown 0x38d lane');
});

test('op54 (SetEvtObjectSetShow) hiding one colAni overrides the New Game default', () => {
  const s = scene1Session();
  s.initNewGame4(() => 0);
  s.loadMap(1);
  const tables = s.mapsById.get(1).objects;
  const evt = tables.colAni[0].evtIdx;
  assert.deepEqual(applyObjShow4(s.game, tables, s.objects4, 0, 1, evt, 0), [0]);
  assert.equal(getObjSwitch4(s.game, 0x38d, 0), 0, 'explicit script hide wins');
  assert.equal(getObjSwitch4(s.game, 0x38d, 1), 1, 'siblings keep the lane default');
  assert.deepEqual(s.objects4.col.map((r) => r.show), [0, 1, 1, 1, 1, 1], 'the live record hides too');
  // Re-showing the record writes an explicit 1 and stays 1 under the marker.
  applyObjShow4(s.game, tables, s.objects4, 0, 1, evt, 1);
  assert.equal(getObjSwitch4(s.game, 0x38d, 0), 1);
});

test('a later New Game rewrites the lane: earlier explicit colAni hides are cleared', () => {
  const s = scene1Session();
  s.initNewGame4(() => 0);
  s.loadMap(1);
  setObjSwitch4(s.game, 0x38d, 0, 0);
  setObjSwitch4(s.game, 0x38d, 1, 0);
  assert.deepEqual([0, 1, 2].map((i) => getObjSwitch4(s.game, 0x38d, i)), [0, 0, 1]);
  s.initNewGame4(() => 2);
  assert.deepEqual([0, 1, 2].map((i) => getObjSwitch4(s.game, 0x38d, i)), [1, 1, 1]);
  assert.deepEqual(s.objects4.col.map((r) => r.show), [1, 1, 1, 1, 1, 1], 'the live records are refreshed in place');
});

test('checkpoint round-trip preserves the default-on lane and script-hidden bits with zero drift', () => {
  const s = scene1Session();
  s.initNewGame4(() => 0);
  s.loadMap(1);
  drainSession(s);
  const tables = s.mapsById.get(1).objects;
  applyObjShow4(s.game, tables, s.objects4, 0, 1, tables.colAni[0].evtIdx, 0);
  const cp = s.exportRoP4Checkpoint();
  assert.ok(cp.objSwitch4.some(([k]) => k === ROP4_COLANI_DEFAULT_ON_KEY), 'marker is in the checkpoint lane');

  const t = scene1Session();
  t.importRoP4Checkpoint(JSON.parse(JSON.stringify(cp)));
  drainSession(t);
  assert.deepEqual(diffRoP4Checkpoint(cp, t.exportRoP4Checkpoint()), []);
  assert.equal(getObjSwitch4(t.game, 0x38d, 0), 0, 'the hidden record stayed hidden');
  assert.equal(getObjSwitch4(t.game, 0x38d, 1), 1, 'the lane default survived Continue');
});

test('slot-event round-trip preserves the default-on lane and script-hidden bits', () => {
  const s = scene1Session();
  s.initNewGame4(() => 0);
  s.loadMap(1);
  const tables = s.mapsById.get(1).objects;
  applyObjShow4(s.game, tables, s.objects4, 0, 1, tables.colAni[0].evtIdx, 0);
  const rec = s.exportRoP4SlotEvent();
  assert.ok(rec.objSwitch4.some(([k]) => k === ROP4_COLANI_DEFAULT_ON_KEY), 'marker is in the chapter record');

  const t = scene1Session();
  t.loadMap(1);
  t.importRoP4SlotEvent(JSON.parse(JSON.stringify(rec)));
  assert.deepEqual([...t.game.objSwitch4.entries()], [...s.game.objSwitch4.entries()]);
  assert.equal(getObjSwitch4(t.game, 0x38d, 0), 0);
  assert.equal(getObjSwitch4(t.game, 0x38d, 1), 1);
});

/* ---------------------------- P4-G09 --------------------------------- */

const PATCHED = createRoP4PatchPolicy('patched');
const STRICT = createRoP4PatchPolicy('strict-original');

function offlineService() {
  return {
    records: { record() {} },
    // No DSP server: a request never answers, exactly like the offline browser.
    request() { return new Promise(() => {}); },
  };
}

function optionHost({ patchPolicy = null, offline = false } = {}) {
  const host = makeHost({
    patchPolicy,
    services: offline ? { offlineService: offlineService() } : {},
  });
  host.step();
  host.step();
  host.options[10] = 0; // no slide-in: the page components are activated at init
  host.changeFrame(1, FRAME.OPTION);
  host.step();
  host.takeRequests();
  assert.equal(host.frame.constructor.name, 'Option');
  return host;
}

/** press on one frame, release on the next (the native touch path). */
function tap(host, x, y) {
  host.pointer('press', x, y);
  host.step();
  host.pointer('release', x, y);
  host.step();
  host.takeRequests();
}

/** Option -> 게임 데이터 관리 -> info OK -> confirm popup (state 0 -> 1). */
function openDspConfirm(host) {
  tap(host, 290, 135); // comp 6, the data-save button (frames-opt_dsp_ok_no)
  assert.equal(host.dsp.getPopup(), 1);
  assert.equal(host.dsp.state, 0);
  tap(host, 206, 166); // info popup OK (mode 1)
  assert.equal(host.dsp.state, 1);
}

test('DSPMenu offline (ROP4-D01): confirming 예 lands the 233 notice at once, 확인 closes cleanly', () => {
  const host = optionHost({ patchPolicy: PATCHED, offline: true });
  openDspConfirm(host);
  const d = host.dsp;
  tap(host, 170, 160); // confirm "예" (state 1 -> connecting 2 natively)
  assert.equal(d.state, 9, 'immediate connection-failure notice, never state 2 for 60 s');
  assert.equal(d.connectAt, null, 'no connecting deadline is armed');
  assert.equal(d.getPopup(), 1, 'the notice is visible');
  assert.equal(d.pop.mode, 1, 'one "확인" button');
  assert.equal(d.pop.msg.id, 233, 'the native "접속이 원활하지 않습니다..." string');
  assert.ok(d.pop.msg.n > 0);
  tap(host, 206, 166); // notice OK
  assert.equal(d.getPopup(), 0, '확인 dismisses the notice');
  assert.equal(d.state, 9);
  tap(host, 206, 166); // the frame keeps accepting taps afterwards
  assert.equal(d.getPopup(), 0, 'no 60 s trap remains');
});

test('DSPMenu offline: the connectType-1 arm (state 4) lands notice state 8 at once', () => {
  const host = optionHost({ patchPolicy: PATCHED, offline: true });
  const d = host.dsp;
  d.setPopup(true);
  d.changeState(4);
  assert.equal(d.state, 8);
  assert.equal(d.connectAt, null);
  assert.equal(d.pop.msg.id, 233);
  assert.equal(d.pop.mode, 1);
});

test('DSPMenu strict-original: the native 60,000 ms connecting hold is preserved', () => {
  const host = optionHost({ patchPolicy: STRICT, offline: true });
  openDspConfirm(host);
  const d = host.dsp;
  tap(host, 170, 160);
  assert.equal(d.state, 2, 'strict-original enters the native connecting state');
  assert.notEqual(d.connectAt, null, 'the 60,000 ms deadline is armed');
  assert.equal(d.getPopup(), 1);
  assert.equal(d.pop.msg.id, 222, 'the connecting popup');
  d.connectAt = host.now() - 60_000;
  assert.equal(d.checkConnectOver(), false, 'exactly 60,000 ms still holds (@0x60b4c <=)');
  d.connectAt = host.now() - 60_001;
  assert.equal(d.checkConnectOver(), true, 'past 60,000 ms the native timeout fires');
  assert.equal(d.state, 9, 'the timeout lands the 233 notice');
});

test('DSPMenu patched but no offline service: the native connecting hold stays', () => {
  const host = optionHost({ patchPolicy: PATCHED, offline: false });
  openDspConfirm(host);
  const d = host.dsp;
  tap(host, 170, 160);
  assert.equal(d.state, 2, 'a plain host keeps the no-reply contract');
  assert.notEqual(d.connectAt, null);
});
