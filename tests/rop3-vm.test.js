/** GAME-PACK 3 (RoP3) VM tests — the 107-opcode width geometry, the corpus
 *  walks (2923 cond already covered in rop3-cond.test.js; 3774 func here),
 *  the NEW handler duties (op18 gameover + the ItemData_getEndSection
 *  cascade, op23/24/61 deferred trio, op95 unlock + auto-quicksave, the
 *  93..106 setSwitch family, 97/105, battle 46/47), the runtime machine
 *  (bounds, waits, timers, popups, select) — and the end-to-end proof that
 *  the whole corpus drives through the guarded VM without a single halt.
 *
 * Every corpus number is asserted against `.analysis/rop3/spec-port/
 * opcodes.md` (steps 1/2/11/14/22), which was itself re-measured on the
 * staged pack before this port was written.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { ROP3_GEOMETRY, FUNCTION_WIDTHS_ROP3, decodeRoP3FunctionChunk } from '../src/game/rop3/opcode.js';
import {
  ROP3_FUNCTION_ROUTES, RoP3GameSession, assertRoP3RouteWidths,
  ROP3_SKIP_STOP_OPS, ROP3_WAIT_KINDS, ROP3_TRIGGER_GENERIC, ROP3_TRIGGER_OKKEY,
} from '../src/game/rop3/vm-rop3.js';
import { loadRoP3Scenario } from '../src/game/rop3/scenario.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { hexToBytes } from '../src/game/opening.js';
import { getSwitchEventRop3, setSwitchEventRop3, getSwitchCharRop3, getSwitchMissionRop3, getSwitchSelectRop3 } from '../src/game/rop3/state3.js';
import { parseSpriteRecord3, getMaxFrame3 } from '../src/render/rop3/sprite.js';

const root = new URL('..', import.meta.url);
const mapsFile = ['public/assets3/maps.json', '.analysis/rop3/assets/maps.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
const manifestFile = ['public/assets3/manifest.json', '.analysis/rop3/assets/manifest.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
const contentFile = fileURLToPath(new URL('public/assets3/content.json', root));

function loadScenario() {
  if (!mapsFile) return null;
  return loadRoP3Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
}
function buildMaps(scenario) {
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  return maps;
}
function buildImageDimensions() {
  const dims = new Map();
  if (!manifestFile) { dims.set(0, { w: 275, h: 206 }); return dims; }
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const byId = new Map(manifest.images.map((im) => [im.id, im]));
  for (const r of manifest.records) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
  }
  if (!dims.has(0)) dims.set(0, { w: 275, h: 206 });
  return dims;
}
function endSectionTable() {
  if (!fs.existsSync(contentFile)) return null;
  return JSON.parse(fs.readFileSync(contentFile, 'utf8')).endings.map((r) => r.section);
}
function freshSession(extraMaps = []) {
  const scenario = loadScenario();
  assert.ok(scenario, 'staged RoP3 maps.json present');
  const maps = [...buildMaps(scenario), ...extraMaps];
  return new RoP3GameSession({
    maps,
    sprites: [],
    imageDimensions: buildImageDimensions(),
    gamePack: ROP3_PACK,
    clearCount: 0,
    endSections: endSectionTable(),
  });
}
/** Synthetic single-scene session: cond chunks / func chunks given as hex. */
function syntheticSession({ conds, funcs, maps = null }) {
  const map = {
    id: 0,
    imageId: 0,
    doors: [],
    conditions: { count: conds.length, chunks: conds.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 0, entries: [] },
  };
  return new RoP3GameSession({
    maps: maps ?? [map],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK,
    clearCount: 0,
    endSections: endSectionTable(),
  });
}
const s8 = (v) => (v > 127 ? v - 256 : v);

// ---------- the 107-width geometry ----------

test('rop3 func widths: 107 entries, table integrity sum-checks (opcodes.md step 1)', () => {
  assert.equal(FUNCTION_WIDTHS_ROP3.length, 107);
  assert.equal(assertRoP3RouteWidths(FUNCTION_WIDTHS_ROP3), true);
  assert.equal(ROP3_FUNCTION_ROUTES.length, 107);
  assert.equal(ROP3_GEOMETRY.functionOpcodeMax, 106);
  // the 17 solver corrections (step 3) are present:
  const fixed = { 8: 4, 17: 8, 29: 3, 35: 4, 42: 6, 63: 2, 65: 2, 66: 3, 67: 3, 69: 1, 75: 2, 77: 2, 78: 4, 79: 0, 93: 2, 94: 2, 102: 1 };
  for (const [op, w] of Object.entries(fixed)) assert.equal(FUNCTION_WIDTHS_ROP3[Number(op)], w, `op${op} must be the NATIVE width ${w}`);
  // the movePos runtime table @0x9fd84 (04 05 05 05 00 00 00 04 05):
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].map((o) => FUNCTION_WIDTHS_ROP3[o]), [4, 5, 5, 5, 1, 1, 2, 4, 5]);
  // setSelect computed widths 87=5,88=4,89=7,90=6 (two independent derivations):
  assert.deepEqual([87, 88, 89, 90].map((o) => FUNCTION_WIDTHS_ROP3[o]), [5, 4, 7, 6]);
});

test('rop3 func corpus: 3774/3774 chunks walk to EXACT EOF — zero failures, zero exemptions, zero escapes', () => {
  const scenario = loadScenario();
  let total = 0; let exact = 0; let escapes = 0;
  const failures = [];
  for (const scene of scenario.byScene.values()) {
    for (const chunk of scene.functions.chunks) {
      total += 1;
      try {
        const ins = decodeRoP3FunctionChunk(hexToBytes(chunk.hex), { mapId: scene.id, chunkId: chunk.id }, ROP3_GEOMETRY);
        exact += 1;
        escapes += ins.filter((i) => i.escape === true).length;
      } catch (error) {
        failures.push({ scene: scene.id, chunk: chunk.id, why: error.message.slice(0, 120) });
      }
    }
  }
  assert.equal(total, 3774, 'function chunk count');
  assert.equal(exact, 3774, `all func chunks exact-EOF under the frozen native table; failures: ${JSON.stringify(failures.slice(0, 5))}`);
  // vm-runtime step 10 claimed ONE escape site (SCR_M_95 F1@23 ff 00 0d);
  // under the FROZEN final table that 0xff is op56's operand at @22, not a
  // stream boundary — the walk never needs the escape (asserted, documented).
  assert.equal(escapes, 0, 'no 0xFF escape fires at an instruction boundary under the frozen table');
});

test('rop3 func corpus: usage histogram + dead opcodes match opcodes.md step 22', () => {
  const scenario = loadScenario();
  const hist = new Map();
  for (const scene of scenario.byScene.values()) {
    for (const chunk of scene.functions.chunks) {
      for (const ins of decodeRoP3FunctionChunk(hexToBytes(chunk.hex), { mapId: scene.id, chunkId: chunk.id }, ROP3_GEOMETRY)) {
        if (ins.opcode >= 0) hist.set(ins.opcode, (hist.get(ins.opcode) ?? 0) + 1);
      }
    }
  }
  assert.equal(hist.get(56) ?? 0, 8179, 'op56 PDir+textbox (most common opcode)');
  assert.equal(hist.get(13) ?? 0, 4373, 'op13 frame delay');
  assert.equal(hist.get(96) ?? 0, 2804, 'op96 event switch (PORT_PLAN\'s "TimeLine" was wrong)');
  assert.equal(hist.get(92) ?? 0, 2341, 'op92 SM_PlayEff');
  assert.equal(hist.get(39) ?? 0, 2011, 'op39 Objects_setMotion');
  for (const dead of [0, 42, 63, 65, 66, 100]) assert.equal(hist.get(dead) ?? 0, 0, `op${dead} must be corpus-dead`);
  let live = 0;
  for (let op = 0; op <= 106; op += 1) if ((hist.get(op) ?? 0) > 0) live += 1;
  assert.equal(live, 101, '101 live of 107 (dead set {0,42,63,65,66,100})');
});

test('rop3 endings census: op18 53 sites / ids {0..23,25}; op95 6 sites / ids {24,26,27,28,29}; union = 0..29', () => {
  const scenario = loadScenario();
  const op18 = []; const op95 = [];
  const walk = (scene) => {
    for (const chunk of scene.functions.chunks) {
      let p = 0;
      const bytes = hexToBytes(chunk.hex);
      while (p < bytes.length) {
        const op = bytes[p];
        if (op === 0xff) { p += 3; continue; }
        if (op === 18) op18.push({ site: `${scene.scene?.path ?? scene.id} F${chunk.id}@${p}`, id: bytes[p + 1] % 100, chunkLen: chunk.length });
        if (op === 95) op95.push({ site: `${scene.scene?.path ?? scene.id} F${chunk.id}@${p}`, id: bytes[p + 1], chunkLen: chunk.length });
        p += 1 + FUNCTION_WIDTHS_ROP3[op];
      }
    }
  };
  for (const scene of scenario.byScene.values()) walk(scene);
  assert.equal(op18.length, 53, 'op18 gameover sites (the "54" was the bad-table artifact)');
  assert.deepEqual([...new Set(op18.map((s) => s.id))].sort((a, b) => a - b), [...Array(24).keys()].concat(25));
  assert.ok(op18.every((s) => s.id < 100), 'all 53 corpus args < 100 -> the %100 quotient is provably unused');
  assert.equal(op95.length, 6, 'op95 unlock sites (was 4 under the broken table)');
  assert.deepEqual(op95.map((s) => s.site).sort(), [
    'ms/SCR_M_142 F2@139', 'ms/SCR_M_143 F2@58', 'ms/SCR_M_143 F3@139',
    'ms/SCR_M_131 F20@56', 'ms/SCR_M_169 F1@30', 'ms/SCR_M_219 F1@65',
  ].sort());
  assert.deepEqual([...new Set(op95.map((s) => s.id))].sort((a, b) => a - b), [24, 26, 27, 28, 29]);
  // THE ENDING-26 "ALIGNMENT DEFECT" IS GONE: both id-26 sites parse to exact
  // EOF as ordinary 146-byte chunks.
  for (const s of op95.filter((x) => x.id === 26)) assert.equal(s.chunkLen, 146, `frozen site ${s.site}`);
  const union = new Set([...op18.map((s) => s.id), ...op95.map((s) => s.id)]);
  assert.equal(union.size, 30, 'all 30 endings directly placed — no recovery heuristic needed');
});

// ---------- op18 / op95 gameover + unlock cascades ----------

test('op18 gameover: stopSkip, id interp+0x505, embedded setSwitchEndOn cascade, wait; resolve re-enters', () => {
  // entry chunk 0 is EMPTY; chunk 1 (dispatchable) runs `12 19` -> op18 id 25
  // (d/DI_05 section 0 -> setMissionSwitch(4,1)).
  const g = syntheticSession({ conds: ['', '00'], funcs: ['1219'] });
  g.enterMap(0);
  g.skipping = true; // op18 is a stop-point: the flag must die
  g.dispatchEvent(255, 1);
  assert.equal(g.error, null);
  assert.equal(g.skipping, false, 'op18 calls EventMgr_stopSkip first');
  assert.equal(g.wait, 'gameover');
  assert.equal(g.game.gameOverId, 25);
  assert.equal(g.hasEnding(25), 1, 'the unlock is EMBEDDED in every death');
  assert.deepEqual(Array.from(g.game.swMissionBytes).map((b) => (b >> 4) & 1), [1, 0, 0], 'section 0 -> setMissionSwitch(4,1)');
  const resolve = g.resolveGameOver();
  assert.equal(resolve.mapId, 0);
  assert.equal(g.wait, null, 'resolve re-enters the scene fresh (browser-local save seam)');
});

test('op95 end-unlock: cascade (id 26 -> mission 0xE + clearCnt) + QuickSave_OnMsgOpen(1); op25 never gates it (@0x450a0-@0x450b8 reads no flag)', () => {
  const spy = (s) => {
    const calls = [];
    s.pauseRoP3Timers = function (flag) { calls.push(flag); return RoP3GameSession.prototype.pauseRoP3Timers.call(this, flag); };
    return calls;
  };
  const g = syntheticSession({ conds: ['00'], funcs: ['5f1a'] }); // op95 id 26 (d/DI_05 section 2)
  const gCalls = spy(g);
  g.game.timer2.limitMs = 60000; g.game.timer2.paused = false;
  g.enterMap(0);
  assert.equal(g.hasEnding(26), 1);
  assert.equal(g.game.clearCount, 1, 'section 2 sets clearCnt(1) — the ONLY clearCnt setter among the 30');
  const b2 = (v) => ((g.game.swMissionBytes[v >> 3] >> (v & 7)) & 1);
  assert.equal(b2(0xe), 1, 'section 2 sets mission 0xE');
  assert.deepEqual(g.effects.filter((e) => e.type === 'quicksavePrompt').pop(),
    { type: 'quicksavePrompt', mapId: 0, endingId: 26, msg: 0x12, arg: 0x50 });
  assert.deepEqual(gCalls, [true], 'OnMsgOpen(1) pause trio @0x53124-@0x53138');
  assert.equal(g.game.timer2.paused, true);
  assert.ok(g.effects.some((e) => e.type === 'profileSave'), 'new ending persists the profile');
  // op25 (QuickSave_setNoSave(1) @0x4b1b8) then op95: the flag is raised AND ignored.
  const h = syntheticSession({ conds: ['00'], funcs: ['195f1b'] }); // op25 (w0) then op95 id 27
  const hCalls = spy(h);
  h.game.timer2.limitMs = 60000; h.game.timer2.paused = false;
  h.enterMap(0);
  assert.equal(h.game.noSave, true, 'op25 still raises _isNoSave');
  assert.deepEqual(h.effects.filter((e) => e.type === 'quicksavePrompt').pop(),
    { type: 'quicksavePrompt', mapId: 0, endingId: 27, msg: 0x12, arg: 0x50 },
    'the op25 route gets the SAME OnMsgOpen(1) request: no 0x14, no blocked flag');
  assert.deepEqual(hCalls, [true]);
  assert.equal(h.game.timer2.paused, true);
  assert.equal(h.hasEnding(27), 1);
});

test('ending cascade table: every id 0..29 sets bit + exactly its section effect (content.json d/DI_05 sec column)', () => {
  const sections = endSectionTable();
  assert.equal(sections.length, 30);
  for (let id = 0; id <= 29; id += 1) {
    const g = freshSession();
    g.mapId = 0;
    const isNew = g.unlockEnding(id);
    assert.equal(isNew, true, `fresh unlock ${id}`);
    assert.equal(g.hasEnding(id), 1);
    assert.equal(g.unlockEnding(id), false, 'already unlocked returns false (native early-return)');
    const mission = g.game.swMissionBytes;
    const bitAt = (v) => ((mission[v >> 3] >> (v & 7)) & 1);
    if (sections[id] === 0) assert.equal(bitAt(4), 1, `id ${id} sec 0 -> mission 4`);
    else if (sections[id] === 1) assert.equal(bitAt(5), 1, `id ${id} sec 1 -> mission 5`);
    else if (sections[id] === 2) {
      assert.equal(bitAt(0xe), 1, `id ${id} sec 2 -> mission 0xE`);
      assert.equal(g.game.clearCount, 1, `id ${id} sec 2 -> clearCnt 1`);
    } else {
      assert.equal(g.game.clearCount, 0, `id ${id} sec >=3 -> bank bit only`);
    }
  }
  assert.equal(sections[26], 2, 'cross-check spec-endings/table.md: id 26 is the only clearCnt setter');
  const guard = freshSession();
  guard.mapId = 0;
  assert.equal(guard.unlockEnding(30), false, 'id 30 rejected by the id <= 0x1d guard');
});

// ---------- deferred trio: op23 / op24 / op61 (+ op28) ----------

test('op23 minigame request: two-stage latch (id, backImgIdx), next-tick launch, timer pause policy by id', () => {
  // op23 '1707ff' -> (7,-1): stage 1 only latches and yields
  const g = syntheticSession({ conds: ['00'], funcs: ['1707ff'] });
  g.game.timer2 = { limitMs: 60000, elapsedMs: 0, paused: false, loaded: true };
  g.enterMap(0);
  assert.equal(g.game.miniIdx, -1, 'not launched yet (TickEvent intercepts on the NEXT frame)');
  g.tick(); // the 'yield' clears -> tickEvent case 0x17 runs MiniGame_LoadMiniGame
  assert.equal(g.wait, 'minigame');
  assert.equal(g.pendingRequest.id, 7);
  assert.equal(g.pendingRequest.backImgIdx, -1, 'second operand is the BACKGROUND IMAGE index (not a flag); -1 = keep current');
  assert.equal(g.pendingRequest.loadWhat, 6);
  assert.equal(g.game.timer2.paused, true, 'id 7 pauses the timers');
  // ids 1 and 0xC do NOT pause
  const h = syntheticSession({ conds: ['00'], funcs: ['170100'] });
  h.game.timer2 = { limitMs: 60000, elapsedMs: 0, paused: false, loaded: true };
  h.enterMap(0);
  h.tick();
  assert.equal(h.game.timer2.paused, false, 'minigame id 1 runs without pausing the clock');
});

test('op23 -> resolveMinigame: registry-frozen SUC/FAIL bits, 0xff = no bit, origin re-entry', () => {
  const g = syntheticSession({ conds: ['00'], funcs: ['1700ff'] }); // id 0
  g.enterMap(0);
  g.tick();
  assert.equal(g.pendingRequest.id, 0);
  g.resolveMinigame({ id: 0, outcome: 'success' });
  assert.equal(getSwitchEventRop3(g.game, 51), 1, 'SUC[0] = 51');
  assert.equal(g.mapId, 0, 'origin scene re-entered, tail discarded');
  const h = syntheticSession({ conds: ['00'], funcs: ['1701ff'] }); // id 1 — SUC/FAIL both 0xff
  h.enterMap(0);
  h.tick();
  h.resolveMinigame({ id: 1, outcome: 'failure' });
  assert.equal(h.effects.filter((e) => e.type === 'minigameResult').pop().flagSet, null, '0xff exitSwitch latches NO bit');
});

test('op24 deferred event: latches, next frame re-dispatches checkAndDoEvent(0xFF, id)', () => {
  // func0: op24 id 2. cond 2: funcref 1 -> func1: op22(minimapOn)=1 marker op.
  const g = syntheticSession({ conds: ['00', '', '01'], funcs: ['1802', '1601'] });
  // conds[0]='00' funcref0; conds[1]='' filler; conds[2]='01' funcref 1
  g.enterMap(0);
  assert.equal(g.game.isMiniMapOn, 0);
  g.tick(); // yield -> stage: dispatch(255, 2) -> queues func1
  assert.equal(g.game.isMiniMapOn, 1, 'op24 tail-dispatched chunk 2 (trigger 0xFF)');
  assert.equal(g.game.eventKind, 255, 'the trigger byte landed at _eventManager+0 (cond 11 source)');
});

test('op24 deferred dispatch clears skip (initNewTemp @0x49c50-64): the chained event plays at normal speed', () => {
  // func0: op24 id 2. cond 2: funcref 1 -> func1: op13 x5 then op62.
  const g = syntheticSession({ conds: ['00', '', '01'], funcs: ['1802', '0d053e'] });
  g.enterMap(0);
  g.skipping = true; // armed any time before the deferred tick
  g.tick(); // yield -> stage: initNewTemp + dispatch(255, 2)
  assert.equal(g.skipping, false, 'initNewTemp clears the skip latch on the op24 tick');
  assert.equal(g.game.titleBannerStep, -1, '[em+0x41c] := -1');
  assert.equal(g.wait, 'delay', 'op13 parks instead of fast-forwarding through');
  assert.equal(g.delayTicks, 5, 'the full 5-frame hold runs; op62 untouched');
});

test('op61 deferred map + op28 scene flag: loadWhat 4 then 5; the one-tick yield', () => {
  const mk = (id) => ({
    id,
    imageId: 0,
    doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: id === 0 ? '00' : '' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 3, hex: id === 0 ? '1c3d01' : '' }] }, // op28 then op61 map 1
    strings: { count: 0, entries: [] },
  });
  const g = new RoP3GameSession({ maps: [mk(0), mk(1)], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0, endSections: endSectionTable() });
  g.enterMap(0);
  assert.equal(g.mapId, 0, 'op61 does NOT load instantly — the event ends first');
  assert.equal(g.game.leaveToScene, 1, 'op28 set interp[0x502]');
  for (let i = 0; i < 6 && g.mapId === 0; i += 1) g.tick(); // op28 yield, op61 yield, drain, postDrain
  assert.equal(g.mapId, 1);
  const load = g.effects.filter((e) => e.type === 'mapLoad' || e.type === 'sceneResources');
  assert.deepEqual(load.map((e) => e.loadWhat ?? (e.type === 'sceneResources' ? 5 : null)).filter((x) => x), [4, 5]);
});

// ---------- select 87..90 ----------

test('select ops 87..90: rows 3/2/3/2 and operand consumption 5/4/7/6 (two independent derivations)', () => {
  const widths = { 87: 5, 88: 4, 89: 7, 90: 6 };
  for (const [op, w] of Object.entries(widths)) {
    const ins = decodeRoP3FunctionChunk(Uint8Array.from([Number(op), ...Array(w).fill(0)]), {}, ROP3_GEOMETRY);
    assert.equal(ins.length, 1);
    assert.equal(ins[0].operands.length, w);
  }
  const g = syntheticSession({ conds: ['00'], funcs: ['570a01020305'] }); // op87 secs10 labels1..3 switchBase 5
  g.enterMap(0);
  assert.equal(g.wait, 'select');
  assert.equal(g.skipping, false, 'ops 87..90 are stopSkip points');
  assert.equal(g.select.options.length, 3);
  assert.equal(g.select.timerTotalSec, 10);
  assert.equal(g.select.switchBase, 5);
  const h = syntheticSession({ conds: ['00'], funcs: ['5a000a0b010209'] }); // op90 secs0 style a text b labels 1,2 switch 9
  h.enterMap(0);
  assert.equal(h.select.options.length, 2);
  assert.equal(h.select.timerTotalSec, -1, 'operand[0]=0 => 0xFFFF => NO countdown');
});

test('select countdown: 10 s armed -> times out with < 1 s left (drawSTimer floor seconds) by committing the cursor row (switch (base*4+choice)&0xff := 1) and resumes', () => {
  const g = syntheticSession({ conds: ['00'], funcs: ['570a01020305'] });
  g.enterMap(0);
  // [rop3-parity-select] setSelect opens on "none" (cursor = row count, @0x43298);
  // a tap lands a row through the single move verb (delta = row - cursor).
  assert.equal(g.select.selected, 3, 'opens with no row highlighted');
  g.moveSelectCursor(1 - g.select.selected); // highlight row 1
  // [rop3-parity-select] setSelect arms the STimer PAUSED (@0x43338);
  // drawSelect @0x49474 resumes it on the first frame with a row under the
  // cursor; drawSTimer @0x48d64 shows FLOOR seconds and expires below 1 s.
  assert.equal(g.advanceGameTime(500), null, 'the resume frame accrues nothing');
  assert.equal(g.select.timerElapsedMs, 0);
  assert.equal(g.advanceGameTime(9000), null);
  assert.equal(g.select.displaySeconds, 1, '1000 ms left -> 1');
  assert.equal(g.advanceGameTime(1), 'timeout', '999 ms left -> 0 -> setSelectOkKey');
  const v = ((g.game.swSelectBytes[(5 * 4 + 1) >> 2] >> ((3 - ((5 * 4 + 1) & 3)) * 2)) & 3);
  assert.equal(v, 1, 'timeout == the OK key: (switchBase*4 + highlighted) := 1');
  for (let i = 0; i < 40 && g.wait === 'select'; i += 1) g.advanceGameTime(1); // close fade drains (one step per OTHER frame)
  assert.equal(g.wait, null, 'the select wait released');
});

test('select Up/Down WRAP like MenuFrame_shiftRow @0x7784c (Unicorn key_boundaries); none -> row 0; answered rejects', async () => {
  const { createRoP3SelectAdapter } = await import('../src/ui/rop3/select.js');
  // EventMgr_KeyPressed(-1 UP / -2 DOWN) on the real guest (codex native-probes key_boundaries)
  const NATIVE = [[3, 0, 'up', 2], [3, 0, 'down', 1], [3, 1, 'up', 0], [3, 1, 'down', 2], [3, 2, 'up', 1], [3, 2, 'down', 0], [3, 3, 'up', 0], [3, 3, 'down', 0],
    [2, 0, 'up', 1], [2, 0, 'down', 1], [2, 1, 'up', 0], [2, 1, 'down', 0], [2, 2, 'up', 0], [2, 2, 'down', 0]];
  for (const [rows, from, key, to] of NATIVE) {
    const g = syntheticSession({ conds: ['00'], funcs: [rows === 3 ? '570001020305' : '5a000a0b010209'] }); // op87 untimed / op90 untimed
    g.enterMap(0);
    if (from !== rows) g.moveSelectCursor(from - g.select.selected);
    const a = createRoP3SelectAdapter({
      publish: () => {},
      session: {
        selectState: () => (g.wait === 'select' ? { options: g.select.options, selected: g.select.selected, closePhase: g.select.closePhase, id: g.select.id, opcode: g.select.opcode } : null),
        selectShift: (d) => g.moveSelectCursor(d), selectConfirm: (r, id) => g.beginSelectConfirm(r, id), selectBack: () => true,
      },
    });
    a.mount();
    a.handleKey(key);
    assert.equal(g.select.selected, to, `op${g.select.opcode} cursor ${from} ${key} -> ${to}`);
  }
  const g = syntheticSession({ conds: ['00'], funcs: ['570001020305'] });
  g.enterMap(0);
  assert.deepEqual(g.moveSelectCursor(-3), { moved: true, selected: 0 }); // the adapter's none -> 0 (@0x4984c)
  assert.deepEqual(g.moveSelectCursor(-1), { moved: true, selected: 2 }); // up wrap @0x778a4
  assert.deepEqual(g.moveSelectCursor(1), { moved: true, selected: 0 }); // down wrap @0x77900
  assert.deepEqual(g.moveSelectCursor(0), { moved: false, selected: 0 });
  assert.throws(() => g.moveSelectCursor(0.5), RangeError);
  assert.throws(() => g.moveSelectCursor(Number.NaN), RangeError);
  assert.deepEqual(g.effects.filter((e) => e.type === 'selectCursor').map((e) => e.selected), [0, 2, 0]);
  g.beginSelectConfirm(0, g.select.id);
  assert.deepEqual(g.moveSelectCursor(-1), { moved: false, answered: true, selected: 0 }); // +0x1c guard @0x496d0
});

test('guest words behind the select wrap', (t) => {
  const p = fileURLToPath(new URL('.analysis/rop3/native/guest3.arm32', root));
  if (!fs.existsSync(p)) return t.skip('guest ELF not present');
  const BIN = fs.readFileSync(p);
  for (const [a, w, why] of [
    [0x496d0, 0xe598701c, 'ldr r7,[popup,#0x1c] answered guard'], [0x49714, 0x0a00004b, 'cursor==rows -> none arm'],
    [0x4984c, 0xe1c870b0, 'none arm strh 0'], [0x49724, 0xea00b891, 'b MenuFrame_keyUpDown'],
    [0x77994, 0xe3e01002, 'UP -> -3'], [0x7798c, 0xe3e01003, 'DOWN -> -4'],
    [0x778a8, 0xe2405001, 'up wrap sub'], [0x778b0, 0xe0252593, 'up wrap mla'],
    [0x77904, 0xe2605001, 'down wrap rsb'], [0x77908, 0xe0251593, 'down wrap mla'],
    [0x43264, 0xe3a02001, 'setSelect cols=1'], [0x7740c, 0xe5c42005, 'setSelMenu strb cols,[#5]'], [0x77414, 0xe1c060b2, 'setSelMenu strh rows,[#2]'],
  ]) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

test('select commit + op104 route through setSelectSwitch: (158, 1) completes mission 13 (@0x4ee7c-98)', () => {
  // scene-76 shape: op89 [10,1,104,105,106,107,39], row 2 -> (39*4+2)&0xff = 158.
  const g = syntheticSession({ conds: ['00'], funcs: ['590a0168696a6b27'] });
  g.enterMap(0);
  g.moveSelectCursor(2 - g.select.selected);
  g.beginSelectConfirm(2, g.select.id);
  assert.equal(getSwitchSelectRop3(g.game, 158), 1, 'the answer bank still latches');
  assert.equal(getSwitchMissionRop3(g.game, 13), 1, 'mission 13 awarded on commit');
  assert.deepEqual(g.game.missionPushLog, [13], 'through GameData_setMissionSwitch');
  assert.ok(g.effects.some((e) => e.type === 'missionSwitch' && e.id === 0xd && e.value === 1));
  // another row of the same question awards nothing:
  const h = syntheticSession({ conds: ['00'], funcs: ['590a0168696a6b27'] });
  h.enterMap(0);
  h.moveSelectCursor(0 - h.select.selected);
  h.beginSelectConfirm(0, h.select.id);
  assert.equal(getSwitchSelectRop3(h.game, 156), 1);
  assert.equal(getSwitchMissionRop3(h.game, 13), 0);
  // op104 takes the same tail (scene-145 writes value 0: inert):
  const k = syntheticSession({ conds: ['00'], funcs: ['68270201'] }); // op104 [39,2,1]
  k.enterMap(0);
  assert.equal(getSwitchMissionRop3(k.game, 13), 1, 'mission 13 awarded via op104');
  const n = syntheticSession({ conds: ['00'], funcs: ['68270200'] }); // op104 [39,2,0]
  n.enterMap(0);
  assert.equal(getSwitchMissionRop3(n.game, 13), 0, 'value 0 takes the plain return');
});

// ---------- timers ----------

test('chapter timer op31: SECONDS unit (60 s -> 60000 ms, NOT 3.6M), armed PAUSED, room-idle tick resumes', () => {
  const g = syntheticSession({ conds: ['00'], funcs: ['1f3c0001'] });
  g.enterMap(0);
  const t = g.game.timer2;
  assert.equal(t.limitMs, 60000);
  assert.equal(t.paused, true, 'TimerOn arms PAUSED (the frame-Process rule resumes it)');
  assert.equal(t.style, 1);
  g.tick(); // room-idle resume: TimerPause(0) @0x50114 restamps the anchor
  assert.equal(t.paused, false);
  assert.equal(t.elapsedMs, 0, 'the resume frame owns no interval from before its anchor');
  g.advanceGameClock(5000);
  assert.equal(t.elapsedMs, 5000);
  // op32 TimePlus: [30 s, sign 0] SUBTRACTs, [30 s, sign 1] adds (s16 secs)
  const g2 = syntheticSession({ conds: ['00'], funcs: ['1f3c0000 201e0000 201e0001'.replace(/ /g, '')] });
  g2.enterMap(0);
  assert.equal(g2.game.timer2.limitMs, 60000 - 30000 + 30000);
});

test('tick alarm op34 fires ONCE with trigger 0xFF at the threshold; expiry sets event bit 44 + chunk 3 + TimerOff', () => {
  // func0: arm 60 s timer, alarm at 45 s -> chunk 3. cond3: funcref 1;
  // func1: op22 marker (isMiniMapOn = 1).
  const g = syntheticSession({ conds: ['00', '', '', '01'], funcs: ['1f3c0000 222d0003'.replace(/ /g, ''), '1601'] });
  g.enterMap(0);
  assert.equal(g.game.tickTimeS, 45);
  for (let i = 0; i < 16; i += 1) g.tick(); // 16 idle frames = 800 ms: remaining 59200 > 45000
  assert.equal(g.game.tickTimeS, 45, 'alarm not yet');
  for (let i = 0; i < 400 && !g.effects.some((e) => e.type === 'timerAlarm'); i += 1) g.tick();
  const alarms = g.effects.filter((e) => e.type === 'timerAlarm');
  assert.equal(alarms.length, 1, 'the alarm fired EXACTLY once');
  assert.equal(g.game.tickTimeS, -1);
  assert.equal(g.game.tickEvtNum, -1);
  for (let i = 0; i < 10 && !(g.wait === null && g.funcQueue.length === 0); i += 1) g.tick(); // drain the fired chunk
  assert.equal(g.game.isMiniMapOn, 1, 'chunk 3 dispatched (trigger 0xFF path)');
  // now past the limit with the alarm disarmed -> expiry:
  for (let i = 0; i < 1500 && g.game.timer2.limitMs > 0; i += 1) g.tick();
  assert.equal(getSwitchEventRop3(g.game, 0x2c), 1, 'event BIT 44 (0x2c), NOT RoP1\'s 110');
  assert.equal(g.game.timer2.limitMs, 0, 'TimerOff');
});

test('R-timer op33: arms frame+0x58 selector; op61... timer conditions and expiry follow the SELECTED clock', () => {
  const g = syntheticSession({ conds: ['00'], funcs: ['212d00'] }); // op33 45 s
  g.enterMap(0);
  assert.equal(g.game.rTimer.limitMs, 45000);
  assert.equal(g.game.rTimerOn, true, 'RTimerOn sets the selector byte');
  const h = syntheticSession({ conds: ['00'], funcs: ['210000'] }); // 0 -> RTimerOff
  h.game.rTimer = { limitMs: 30000, elapsedMs: 0, paused: false, loaded: true };
  h.game.rTimerOn = true;
  h.enterMap(0);
  assert.equal(h.game.rTimerOn, false);
});

test('fireTimerExpiry seam refuses to fake expiry (honest-clock rule, RoP2 precedent)', () => {
  const g = syntheticSession({ conds: ['00'], funcs: ['1f3c0000'] });
  g.enterMap(0);
  g.game.timer2.paused = false;
  assert.throws(() => g.fireTimerExpiry(), /has not reached zero/);
});

// ---------- waits / skip ----------

test('wait machine: ROP3_WAIT_KINDS matches the tickMovie @0x49D7C groups for representative ops', () => {
  assert.ok(ROP3_WAIT_KINDS.mapEffect.has(1) && ROP3_WAIT_KINDS.mapEffect.has(86));
  assert.ok(ROP3_WAIT_KINDS.cameraMove.has(2));
  assert.ok(ROP3_WAIT_KINDS.cursorMove.has(9));
  assert.ok(ROP3_WAIT_KINDS.dialogueCounted.has(44) && ROP3_WAIT_KINDS.dialoguePlain.has(56));
  assert.ok(ROP3_WAIT_KINDS.acquisitionPopup.has(37) && ROP3_WAIT_KINDS.acquisitionPopup.has(102));
  assert.ok(ROP3_WAIT_KINDS.gameover.has(18));
  assert.ok(ROP3_WAIT_KINDS.frameDelay.has(13));
  assert.ok(ROP3_WAIT_KINDS.select.has(88));
  assert.ok(ROP3_WAIT_KINDS.titleBanner.has(62));
  assert.ok(ROP3_WAIT_KINDS.none.has(11) && ROP3_WAIT_KINDS.none.has(101));
});

test('op13 frame delay: N ticks exactly; skip zeroes the delay; non-stop-point op69 keeps the flag', () => {
  const g = syntheticSession({ conds: ['', '00'], funcs: ['0d054501'] }); // op13[5]; op69[ff] mapReverse (CONT)
  g.enterMap(0);
  g.dispatchEvent(255, 1);
  assert.equal(g.wait, 'delay');
  assert.equal(g.delayTicks, 5);
  for (let i = 0; i < 5; i += 1) g.tick();
  assert.equal(g.wait, null, 'released at <=0 — the _eventManager[4] s32 rule');
  assert.equal(g.game.mapInverted, true, 'op69 ran AFTER the delay');
  const h = syntheticSession({ conds: ['', '00'], funcs: ['0d054501'] });
  h.enterMap(0);
  h.skipping = true;
  h.dispatchEvent(255, 1);
  assert.notEqual(h.wait, 'delay', 'skip-gated: op13 continues while fast-forwarding');
  // stop-points vs non-stop-points:
  // [p3-G1] skip-stop-list-too-broad: the native EventMgr_onFunctions stopSkip
  //   census is `bl #0x4187c` at exactly 0x4aee0 (87..90), 0x4b100 (30), 0x4b114
  //   (29/35), 0x4b310 (18), 0x4b46c (74 when b0==1), 0x4b480 (79 unconditional)
  //   + the op72 inline byte clear @0x4af34 (+ op16 inside setEffectImage @0x4ab80).
  //   The screen-effect setters merely READ em+0x17 to finalize and KEEP skipping.
  //   MOVE-BACK-MEANS: 63/64/70/73/84/85... are NOT stop-points (native @0x4ae34
  //   arm has no stopSkip). The old pin listed them; the binary refutes it.
  for (const op of [18, 29, 30, 35, 72, 79, 87, 88, 89, 90]) assert.ok(ROP3_SKIP_STOP_OPS.includes(op), `op${op} stop-point`);
  for (const op of [63, 64, 69, 70, 71, 73, 80, 84, 85, 86]) assert.ok(!ROP3_SKIP_STOP_OPS.includes(op), `op${op} is NOT a stop-point`);
});

test('acquisition popups: item 0 / char 1 / keyword 2 / profile 3 stop points + silent twins never pop', () => {
  const g = syntheticSession({ conds: ['00'], funcs: ['2536'] }); // op37 item 0x36 (54)
  g.enterMap(0);
  assert.equal(g.wait, 'popup');
  assert.equal(g.popup.type, 0);
  assert.deepEqual(g.game.itemSlots, [54]);
  g.dismissPopup();
  assert.equal(g.popup, null, 'the OK clears the notice descriptor');
  assert.equal(g.wait, null, 'isNtPopup is false at the key; the pump is deferred to the next frame');
  g.tick();
  assert.equal(g.wait, null);
  // op93 char row 0 := 1 pops type 1; the op94 silent twin writes WITHOUT popping
  const h = syntheticSession({ conds: ['00'], funcs: ['5d00015e0102'] });
  h.enterMap(0);
  assert.equal(h.wait, 'popup');
  let pops = h.effects.filter((e) => e.type === 'popup');
  assert.equal(pops.length, 1, 'op93 popped once, op94 has not run yet (blocked)');
  assert.equal(pops[0].popupType, 1);
  h.dismissPopup();
  h.tick(); // the EventMgr frame after the notice OK resumes the script
  for (let i = 0; i < 5 && h.wait !== null; i += 1) h.tick();
  assert.equal(getSwitchCharRop3(h.game, 0), 1);
  assert.equal(getSwitchCharRop3(h.game, 1), 2, 'op94 applied the same state write silently');
  pops = h.effects.filter((e) => e.type === 'popup');
  assert.equal(pops.length, 1, 'the silent twin NEVER pops');
  // op99 keyword -> 2 pops type 2
  const k = syntheticSession({ conds: ['00'], funcs: ['630202'] });
  k.enterMap(0);
  assert.ok(k.effects.some((e) => e.type === 'popup' && e.popupType === 2));
});

test('op96 event switch tail: id 202 + value EXACTLY 1 completes mission 12 (setSwitchEvent @0x4ef48-68)', () => {
  const g = syntheticSession({ conds: ['00'], funcs: ['60ca0001'] }); // op96 [202,0,1]
  g.enterMap(0);
  assert.equal(getSwitchEventRop3(g.game, 202), 1, 'the event bit still latches');
  assert.equal(getSwitchMissionRop3(g.game, 12), 1, 'mission 12 awarded');
  assert.deepEqual(g.game.missionPushLog, [12], 'through GameData_setMissionSwitch (push log)');
  assert.ok(g.effects.some((e) => e.type === 'missionSwitch' && e.id === 0xc && e.value === 1), 'missionSwitch effect journalled');
  // value 0 clears the bit and awards nothing (native r6 = (value == 1)):
  const h = syntheticSession({ conds: ['00'], funcs: ['60ca0000'] });
  h.enterMap(0);
  assert.equal(getSwitchEventRop3(h.game, 202), 0);
  assert.equal(getSwitchMissionRop3(h.game, 12), 0);
  assert.equal(h.game.missionPushLog, undefined);
  // any other id awards nothing:
  const k = syntheticSession({ conds: ['00'], funcs: ['602c0001'] }); // op96 [44,0,1]
  k.enterMap(0);
  assert.equal(getSwitchMissionRop3(k.game, 12), 0);
});

test('battle pair op47/op46 (NEW): start creates the Gbm slot + active-UI byte -1, end releases; both non-blocking', () => {
  const g = syntheticSession({ conds: ['00'], funcs: ['2f2e'] }); // op47 then op46
  g.enterMap(0);
  assert.equal(g.wait, null, 'non-blocking (r5=1 CONT)');
  const kinds = g.effects.filter((e) => e.type === 'battleStart' || e.type === 'battleEnd').map((e) => e.type);
  assert.deepEqual(kinds, ['battleStart', 'battleEnd']);
  assert.equal(g.game.battle, null, 'end released it');
});

test('face anchor +0xd8 stays CX-relative (native d8 = CX + port d8)', () => {
  // [P3-C21 refuted] The VM deliberately stores +0xd8 RELATIVE to CX: the native
  // writers add ldrsh _lcdG+0x48 (setTextBox_BattleTwo @0x4a350 = CX;
  // setCenterFace @0x415f0 = CX + DX; setTextBoxWithFace @0x43cdc = CX;
  // setSelect @0x432fc = CX) and the only consumer, boot.paintFaces @0x1903,
  // adds lcdW >> 1. These VM values are the native d8 minus CX.
  const CASES = [
    ['2c0001020000000000', 0, 'op44 setTextBox_BattleTwo @0x4a340/@0x4a350 stores CX'],
    ['2d000100000000', -0x2d, 'op45 setCenterFace @0x4a1c4: DX[1]'],
    ['2d000500000000', -0x41, 'op45 setCenterFace @0x4a1c4: DX[5]'],
    ['31000000', 0, 'op49 setTextBoxWithFace @0x43cd8/@0x43cdc stores CX'],
    ['32030000', -0x3a, 'op50 setCenterFace @0x43be8: DX[3]'],
    ['2f570001020305', 0, 'op47+op87 setSelect @0x43144 -> setCenterFace default arm @0x41654'],
  ];
  for (const [chunk, d8, why] of CASES) {
    const g = syntheticSession({ conds: ['00'], funcs: [chunk] });
    g.enterMap(0);
    assert.equal(g.faces3.d8, d8, `${chunk}: ${why}`);
  }
});

test('event triggers: hotspot dispatches 2 (not RoP1 1); edges/deferrals/timer use 0xFF; cond 11 sees the stored byte', () => {
  const g = syntheticSession({ conds: ['00'], funcs: [''] });
  g.enterMap(0);
  g.inspect(0);
  assert.equal(g.game.eventKind, ROP3_TRIGGER_OKKEY, 'OnEventMsgOkKey mov r0,#2');
  assert.equal(g.game.triggerType, 2);
  g.dispatchEvent(ROP3_TRIGGER_GENERIC, 0);
  assert.equal(g.game.eventKind, 255);
  assert.equal(g.dispatchEvent(ROP3_TRIGGER_GENERIC, -3), false);
});

// ---------- end-to-end: the whole corpus drives through the guarded VM ----------

test('rop3 WHOLE CORPUS end-to-end: all 221 scenes enter and run through the 107-route guarded VM with ZERO halts; 213 settle idle, the 2 staff-roll loopers ({111,112}) keep pumping', { timeout: 300000 }, () => {
  const scenario = loadScenario();
  const maps = buildMaps(scenario);
  const endSections = endSectionTable();
  const dims = buildImageDimensions();
  const settled = []; const looping = []; const errors = {};
  for (const scene of scenario.byScene.values()) {
    const g = new RoP3GameSession({ maps, sprites: [], imageDimensions: dims, gamePack: ROP3_PACK, clearCount: 0, endSections });
    let done = false;
    try {
      g.enterMap(scene.id);
      let guard = 0;
      for (;;) {
        if (guard++ > 6000) break;
        assert.equal(g.error, null, `scene ${scene.id} halted: ${g.error?.message}`);
        // Counted boxes (op48/54/55, [em+0x80] dwell) ignore OK while the
        // dwell runs (keyPressedInTextBox @0x48c28) and close themselves on
        // the frame clock; op53's close-up hold takes the OK arm @0x497dc.
        if (g.wait === 'dialogue' && !((g.dialogue?.dwell ?? 0) > 0)) { g.advanceDialogue(); continue; }
        if (g.wait === 'closeUp') { g.releaseCloseUp(); g.tick(); continue; }
        if (g.wait === 'popup') { if (g.popup !== null) g.dismissPopup(); else g.tick(); continue; }
        if (g.wait === 'select') { g.respondSelect(0); continue; }
        if (g.wait === 'gameover') { g.resolveGameOver(); continue; }
        if (g.wait === 'minigame') { g.resolveMinigame({ id: g.pendingRequest.id, outcome: 'success' }); continue; }
        if (g.wait === null && g.funcQueue.length === 0) { done = true; break; }
        g.tick();
      }
    } catch (error) {
      errors[scene.id] = error.message;
    }
    (done ? settled : looping).push(scene.id);
  }
  assert.deepEqual(errors, {}, 'no scene halts, no guard ever throws, no unknown opcode across the whole corpus');
  // The former census (213 settle, {111,112} "staff-roll loopers") was the
  // gameover reload death-loop: resolveGameOver re-entered the map and
  // re-fired op18 (38 re-fires, zero credits). With the native resume
  // (freeGameOver @0x43548 teardown, continue the chunk after op18 @0x4b30c)
  // every record settles. Move back means: a scene that loops here again is
  // a re-fire, not a cinematic.
  assert.equal(settled.length, 221, 'all 221 scenes reach true room idle');
  assert.deepEqual([...new Set(looping)].sort((a, b) => a - b), [],
    'no never-settling script remains once gameover resumes the tail instead of reloading');
});

test('route table honesty: widths agree with the geometry for all 107 entries', () => {
  assert.equal(assertRoP3RouteWidths(), true);
  // and the escape decode is consumed inertly at the boundary (native default handler is inert under the CONT policy)
  const ins = decodeRoP3FunctionChunk(Uint8Array.from([0xff, 0x00, 0x0d, 0x5c, 0x00]), {}, ROP3_GEOMETRY);
  assert.equal(ins[0].escape, true);
  assert.equal(ins[0].opcode, -1);
  assert.equal(ins[1].opcode, 92);
});

test('selectUseChar writes the cond-7 actor field (useDataChar @0xbcad3): the predicate flips', () => {
  // cond chunk 0: useCharEq(1) then funcref 0 (code 7 -> predicate byte
  // 0xF7 = 254-7, width 1); func 0: op22 marker (isMiniMapOn = 1).
  const g = syntheticSession({ conds: ['f70100'], funcs: ['1601'] });
  g.enterMap(0);
  // entry auto-dispatch ran with the hero-mirrored actor 0: gate shut.
  assert.equal(g.game.useDataChar, 0, 'initUseData/initUseChar mirror the hero (0), not -1');
  assert.deepEqual(g.game.useData, [-1, -1]);
  assert.equal(g.game.isMiniMapOn, 0, 'cond-7(actor 1) is FALSE for the hero actor');
  // a different actor leaves the predicate clear: the dispatch queues nothing.
  g.selectUseChar(5);
  assert.equal(g.game.useDataChar, 5);
  assert.deepEqual(g.game.useData, [-1, -1], 'the actor write must NOT land in the item tuple');
  assert.equal(g.dispatchEvent(255, 0), false, 'cond-7(actor 1) is FALSE for actor 5');
  assert.equal(g.game.isMiniMapOn, 0);
  // the matching actor flips the predicate through the legal facade.
  g.selectUseChar(1);
  assert.equal(g.game.useDataChar, 1);
  assert.equal(g.dispatchEvent(255, 0), true, 'cond-7(actor 1) is TRUE for actor 1');
  assert.equal(g.game.isMiniMapOn, 1, 'the gated func ran: cond-7 read useDataChar, not the orphan field');
  // facade contract parity with the base setter: s8 range enforced.
  assert.throws(() => g.selectUseChar(200), /-128..127/);
});

test('rop3 vm [P3-C33]: scene 165 op25 sets noSave, enterMap keeps it, resetRoP3Run clears it', () => {
  const drainWaits = (s, max = 800) => {
    let n = 0;
    while (s.busy && n < max && !s.error) {
      n += 1;
      if (s.wait === 'gameover' || s.wait === 'credits' || s.wait === 'minigame') break;
      if (s.wait === 'dialogue') s.advanceDialogue();
      else if (s.wait === 'select') s.respondSelect(0);
      else if (s.wait === 'popup') { if (s.popup !== null) s.dismissPopup(); else s.tick(50); }
      else s.tick(50);
    }
    return n;
  };
  const s = freshSession();
  s.loadMap(165);
  drainWaits(s);
  assert.equal(s.game.noSave, true, 'scene 165 entry event sets noSave');
  s.enterMap(0);
  assert.equal(s.game.noSave, true, 'enterMap (lw4 twin) keeps noSave');
  s.resetRoP3Run();
  assert.equal(s.game.noSave, false, 'resetRoP3Run clears noSave');
});

// ---------- P3-C45: fast-forward keeps every hard yield and the op23/op24 latch ----------

function drainToRoomIdleC45(g) {
  for (let i = 0; i < 400 && !(g.wait === null && g.funcQueue.length === 0); i += 1) {
    if (g.wait === 'dialogue') g.advanceDialogue();
    else if (g.wait === 'popup') { if (g.popup !== null) g.dismissPopup(); else g.tick(50); }
    else if (g.wait === 'select') g.beginSelectConfirm(0, g.select.id);
    else g.tick();
  }
  assert.equal(g.wait, null);
}

test('P3-C45 skip: scene 5 F14 launches minigame 8 on the third skip frame (doInterpreteScript @0x4b500-@0x4b508, tickEvent @0x4bef8/@0x4bf50)', () => {
  const g = freshSession();
  g.enterMap(5);
  drainToRoomIdleC45(g);
  setSwitchEventRop3(g.game, 46, 1);
  setSwitchEventRop3(g.game, 48, 0);
  setSwitchEventRop3(g.game, 49, 0);
  g.game.cursorType = 1;
  g.game.useData = [13, 0];
  g.dispatchEvent(ROP3_TRIGGER_OKKEY, 5); // C5 queues F14 only
  assert.deepEqual(g.funcQueue.map((e) => e.id), [14]);
  assert.equal(g.wait, 'dialogue', 'op56 @6 parks');
  g.setSkipEvent(true);
  g.tick(); // frame A: movieSkip(56) @0x49b78, op50/56 continue, op97 @27 returns 0 (@0x4aea4)
  assert.deepEqual([g.wait, g.skipping, g.game.latchedOpcode, g.funcQueue[0].pc], ['yield', true, 97, 8]);
  assert.equal(g._rop3Stage, null);
  g.tick(); // frame B: op92 (r5=1 @0x4b3e0), op84 (skip epilogue @0x4ae44), op23 @33 returns 0 (@0x4b1f8)
  assert.deepEqual([g.wait, g.skipping, g.game.latchedOpcode], ['yield', true, 23]);
  assert.deepEqual(g._rop3Stage, { kind: 'minigame', id: 8, backImgIdx: -1 });
  assert.equal(g.pendingRequest, null, 'the request waits for the next tickEvent');
  g.tick(); // frame C: [em+8] == 0x17 -> MiniGame_LoadMiniGame @0x4bf50 + initTemp @0x4bf54
  assert.equal(g.wait, 'minigame');
  assert.deepEqual(g.pendingRequest, { type: 'minigame', id: 8, slot: 8, backImgIdx: -1, originMap: 5, loadWhat: 6 });
  assert.deepEqual([g.game.miniIdx, g.skipping, g.game.titleBannerStep, g._rop3Stage, g.funcQueue.length], [8, false, -1, null, 0],
    'initTemp clears the skip byte (@0x49cbc) and the title byte (@0x49cb8); the tail is torn down');
});

test('P3-C45 skip: an op24 tail dispatches its chained event on the next frame (tickEvent @0x4bf00/@0x4bf28, initNewTemp @0x49c50-@0x49c64)', () => {
  const g = syntheticSession({ conds: ['00', '', '01'], funcs: ['0d021802', '1601'] }); // F0: op13[2] op24[2]; C2 -> F1: op22[1]
  g.enterMap(0);
  assert.equal(g.wait, 'delay');
  g.setSkipEvent(true);
  g.tick(); // movieSkip case 13 (@0x49bc0) zeroes the delay; op24 returns 0 (@0x4b1dc): the frame ends on the latch
  assert.deepEqual([g.wait, g.skipping, g.game.latchedOpcode, g.game.isMiniMapOn], ['yield', true, 24, 0]);
  assert.deepEqual(g._rop3Stage, { kind: 'event', id: 2 });
  g.tick(); // initNewTemp clears skip; checkAndDoEvent(-1, 2) runs F1 at normal speed
  assert.deepEqual([g.skipping, g.game.isMiniMapOn, g.wait, g._rop3Stage], [false, 1, 'yield', null]);
});

test('P3-C45 skip: a 63..86 setter keeps interpreting (@0x4ae40 -> skip epilogue @0x4ae44); the next hard yield ends the frame', () => {
  const g = syntheticSession({ conds: ['00'], funcs: ['0d02' + '4001' + '1601' + '0d05'] }); // op13[2] op64[1] op22[1] op13[5]
  g.enterMap(0);
  g.setSkipEvent(true);
  g.tick();
  assert.equal(g.effects.filter((e) => e.type === 'blur').length, 1, 'op64 ran');
  assert.deepEqual([g.wait, g.game.isMiniMapOn, g.funcQueue[0] ? g.funcQueue[0].pc : -1, g.skipping], ['yield', 1, 3, true],
    'op64 did not end the frame; op22 (r5 = 0) did');
  g.tick();
  assert.deepEqual([g.wait, g.funcQueue.length, g.skipping], [null, 0, false], 'op13 skipped; the event end clears skip');
});

test('P3-C45: a stage fires only on its own latch ([em+8] @0x4bef4) and dies with the event (initTemp @0x49cac)', () => {
  const g = syntheticSession({ conds: ['', '', '01', '00'], funcs: ['0e', '1601'] }); // C3 -> F0: op14; C2 -> F1: op22
  g.enterMap(0);
  g._rop3Stage = { kind: 'event', id: 2 }; // stale: no op24 executed
  g.dispatchEvent(255, 3);
  assert.deepEqual([g.wait, g.game.latchedOpcode], ['yield', 14]);
  g.tick();
  assert.equal(g.game.isMiniMapOn, 0, 'the stale stage never dispatched');
  assert.equal(g._rop3Stage, null);
  g._rop3Stage = { kind: 'minigame', id: 1, backImgIdx: -1 };
  g.endEventToIdle();
  assert.equal(g._rop3Stage, null);
  const sc = loadScenario();
  assert.deepEqual([9, 11, 105].map((id) => sc.byScene.get(id)?.roomId), [3, 3, 107], 'SCR header byte 3 roomId for scenes 9/11/105');
});

// ---------- P3-C05: the opening's effect sprites, frame by frame (VM ticks) ----------

function evtSprHooks() {
  const spr = JSON.parse(fs.readFileSync(fileURLToPath(new URL('public/assets3/sprites.json', root)), 'utf8'));
  const recs = new Map();
  const rec = (name) => {
    if (!recs.has(name)) {
      const e = spr.sprites.find((x) => x.name === name);
      recs.set(name, e ? parseSpriteRecord3(Uint8Array.from(e.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), name) : null);
    }
    return recs.get(name);
  };
  return { rec, hooks: { evtSprMaxFrame: (n, m) => (rec(n) ? getMaxFrame3(rec(n), m, 0) : -1), evtSprLoadable: () => true } };
}

test('P3-C05 opening: op16 @265 loads EVT_00 at the centre; drawEffSprite steps it once per frame, op15 x4 resets, op14 frees', () => {
  const { rec, hooks } = evtSprHooks();
  assert.equal(getMaxFrame3(rec('s/SPR_EVT_00'), 0, 0), 39, 'SP_getMaxFrame(EVT_00, motion 0, dir 0)');
  assert.equal(getMaxFrame3(rec('s/SPR_EVT_00'), 4, 0), 10);
  const g = freshSession();
  Object.assign(g.world3Hooks, hooks);
  g.enterMap(0);
  const frames = [];
  for (let i = 0; i < 3000 && g.mapId === 0 && g.wait !== 'select'; i += 1) {
    if (g.wait === 'dialogue' && !Number.isInteger(g.dialogue?.dwell)) { g.advanceDialogue(); continue; }
    g.tick();
    if (g.evtSprFrame !== null && (g.evtSprFrame.length > 0 || frames.length > 0)) {
      frames.push({ lat: g.game.latchedOpcode, d: g.evtSprFrame.map((x) => ({ ...x })), play: g.evtSpr.slots[0].play, flag: g.evtSpr.flag, count: g.evtSpr.count });
      if (g.evtSprFrame.length === 0 && g.game.latchedOpcode === 14) break; // the F0 op14 @316 frame
    }
  }
  assert.deepEqual(frames[0], { lat: 16, d: [{ slot: 0, id: 0, name: 's/SPR_EVT_00', container: 'i/MGR_EVT_00', motion: 0, cell: 0, x: 120, y: 200 }], play: 0, flag: 1, count: 1 },
    'the op16 frame itself draws cell 0 at (CX, CY) (position 4, @0x4412c)');
  const m0 = frames.filter((f) => f.d[0]?.motion === 0).map((f) => f.d[0].cell);
  assert.deepEqual(m0.slice(0, 40), Array.from({ length: 40 }, (_, k) => k), '+1 per drawn frame (@0x43fb8)');
  assert.ok(m0.length > 40 && m0.slice(40).every((c) => c === 39), 'then the one-shot holds its last cell');
  const end = frames.findIndex((f) => f.d[0]?.cell === 39);
  assert.deepEqual([frames[end].play, frames[end].flag], [2, 0], 'play 2 and [em+0x501] = 0 on the frame that draws cell 39');
  assert.deepEqual(frames.filter((f) => f.lat === 15).map((f) => [f.d[0].motion, f.d[0].cell]), [[1, 0], [2, 0], [3, 0], [4, 0]],
    'each op15 (@298..@310) is its own frame and restarts at cell 0 (@0x40ea8)');
  assert.deepEqual(frames.filter((f) => f.d[0]?.motion === 4).map((f) => f.d[0].cell), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const last = frames.at(-1);
  assert.deepEqual([last.lat, last.d, last.count], [14, [], 0], 'op14 @316 frees both slots (@0x4ac44)');
});

test('U-S1 skip: a stop-skip park is serviced on the NEXT frame (stopSkip @0x41890, tickMovie @0x4bf08 / skip test @0x49d5c, class 35 @0x4a038)', () => {
  const run = (hex, skip) => {
    const g = syntheticSession({ conds: ['00'], funcs: ['0d02' + hex + '1601'] }); // op13[2] <op> op22[1]
    g.enterMap(0);
    if (skip) g.setSkipEvent(true);
    let n = 0;
    while (g.game.isMiniMapOn !== 1 && n < 400 && !g.error) { g.tick(); n += 1; }
    assert.equal(g.error, null);
    return n;
  };
  for (const [label, hex, plain] of [
    ['op35 seeTime clock', '2301020304', 141], ['op72 fade', '48010005', 9], ['op79', '4f', 70],
    ['op16 (already right)', '1001000004', 3], ['op29 (already right)', '1d011800', 3],
  ]) {
    assert.equal(run(hex, false), plain, `${label}: frames without skip`);
    assert.equal(run(hex, true), plain - 1, `${label}: under skip only the skipped op13 frame is saved`);
  }
});

test('P3-C07 opening: the clock frames the painter receives (F0 op29 24:00, F1 op35 warp, F1 op29 09:30)', () => {
  const g = freshSession();
  g.enterMap(0);
  const seq = [];
  for (let i = 0; i < 4000 && g.wait !== 'select'; i += 1) {
    if (g.wait === 'dialogue' && !Number.isInteger(g.dialogue?.dwell)) { g.advanceDialogue(); continue; }
    g.tick();
    const f = g.seeTimeFrame;
    if (f) seq.push(f.state === 11 ? '11' : `${f.state}:${f.hour}:${f.min}:${f.sec}`);
  }
  const runs = [];
  for (const s of seq) { if (runs.length && runs.at(-1)[0] === s) runs.at(-1)[1] += 1; else runs.push([s, 1]); }
  assert.deepEqual(runs, [
    ['0:24:0:0', 13], ['1:24:0:0', 13], ['2:24:0:0', 15],
    ['10:24:0:3', 12], ['10:24:0:2', 12], ['10:24:0:1', 12], ['10:24:0:0', 13], ['11', 41],
    ['12:9:30:0', 12], ['12:9:30:1', 12], ['12:9:30:2', 12], ['12:9:30:3', 13],
    ['0:9:30:3', 13], ['1:9:30:3', 13], ['2:9:30:3', 15],
  ]);
});

test('[P3-C10] real cond-18 pars: scene 1 animates its PAR_PO_00 set at idle; scene 16 entry op43 hides its par', () => {
  const PARJ = JSON.parse(fs.readFileSync(fileURLToPath(new URL('public/assets3/particles.json', root)), 'utf8')).records;
  for (const [scene, drawn] of [[1, true], [16, false]]) {
    const g = freshSession();
    g.world3Hooks = { ...g.world3Hooks, parObjRes: (n) => (PARJ[n] ? Uint8Array.from(Buffer.from(PARJ[n], 'hex')) : null), parMaxFrame: () => 0, drawLists: () => ({ par: g.game.parObjs.length }) };
    g.enterMap(scene);
    for (let i = 0; i < 400 && !(g.wait === null && g.funcQueue.length === 0); i += 1) {
      if (g.wait === 'dialogue' && !Number.isInteger(g.dialogue?.dwell)) g.advanceDialogue(); else if (g.wait === 'popup') { if (g.popup !== null) g.dismissPopup(); else g.tick(); } else g.tick();
    }
    assert.equal(g.wait, null, `scene ${scene} reaches room idle`);
    g.tick();
    const n = g.world3Frame.filter((o) => o.op === 'parParticle').length;
    assert.equal(n > 0, drawn, `scene ${scene}: ${n} par draws`);
    assert.equal(g.game.objShow['5:0'], drawn);
  }
});
