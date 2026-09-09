/** RoP2 FUNCTION-opcode semantics lock — the op18/19/21/23 determination.
 *
 *  Same discipline that caught the CONDITION mislabels
 *  (`rop2-cond-semantics.test.js`): every corrected opcode is pinned to the
 *  binary (`EventMgr_onFunctions @0x3e9c0` case bodies) AND to a WHOLE-CORPUS
 *  OPERAND-DOMAIN FINGERPRINT, so a future re-mislabel shows up as a DOMAIN
 *  MISMATCH in one run — not a silent behaviour change.
 *
 *  Proven against RoP2's own binary (do NOT re-derive):
 *   - op21 @0x3ec78 is "dispatch condition chunk N" (a park), NOT show-text:
 *     `Token_get(1)` into `_eventManager+0xe`, return 0 → `EventMgr_tickEvent
 *     @0x3fa30/0x3fa58` `checkAndDoEvent(-1, (u8)operand)`. Fingerprint: 113
 *     sites / 39 scenes, 112/113 last-in-chunk (the park shape), 112/113
 *     operands are IN-RANGE condition-chunk ids for their own scene (the lone
 *     exception is scene 90's documented width-variant func#53), and the
 *     operand values are small chunk ids {1..19,21,55} — a different domain from
 *     the hundreds-wide text-id set. Refutation of show-text: 10172 real text
 *     ops (cases 37-45) vs 113 op21 sites, and only 13 op21 sites even FOLLOW a
 *     text op (a prepared-text SHOW op would follow one almost always).
 *   - op23 @0x3efd8 is "remove char id%100 from the roster": `Token_get(1)`;
 *     `mov r1,#0`; `b 0x3ec58` into case 22's tail → `setSwitchPassChar(id,0)`.
 *     Fingerprint: 72 sites, operands exactly 0..8 = op22's CHAR_ROSTER_IDS
 *     domain (releaseAllFaceData is op40, width 0, NO operand at all).
 *   - op18 @0x3ecc0 / op19 @0x3ecb0 are the MAP DRAW-EFFECT ON/OFF pair over
 *     `+0x3b1` (read only by `EventMgr_Render @0x3fbbc` → `Map_EffdrawMap`).
 *     Fingerprint: 5 op18 sites, ALL operands exactly 17 (=0x11, the arm case,
 *     NOT a 0..9 minigame slot); op19 is width 0 (no operand, the OFF signal).
 *
 *  No browser, no fixtures touched: predicates/opcodes are driven through the
 *  real `RoP2GameSession` over the real RoP2 corpus.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { FUNCTION_SEMANTICS_ROP2, FUNCTION_WIDTHS_ROP2 } from '../src/game/rop2/opcode.js';
import { loadRoP2Scenario, decodeRoP2Function } from '../src/game/rop2/scenario.js';
import { ROP2_FUNCTION_ROUTES, RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { CHAR_ROSTER_IDS, getSwitchPassChar } from '../src/game/rop2/state2.js';
import { ROP2_PACK } from '../src/game/registry.js';

const root = new URL('..', import.meta.url);
const primary = fileURLToPath(new URL('public/assets2/maps.json', root));
const fallback = fileURLToPath(new URL('.analysis/rop2/assets/maps.json', root));
const mapsFile = [primary, fallback].find((p) => fs.existsSync(p));

function loadCorpus() {
  if (!mapsFile) return null;
  return JSON.parse(fs.readFileSync(mapsFile, 'utf8'));
}
function loadManifest() {
  for (const p of ['public/assets2/manifest.json', '.analysis/rop2/assets/manifest.json']) {
    const abs = fileURLToPath(new URL(p, root));
    if (fs.existsSync(abs)) return JSON.parse(fs.readFileSync(abs, 'utf8'));
  }
  return null;
}
function buildImageDimensions() {
  const dims = new Map();
  const manifest = loadManifest();
  if (manifest) {
    const byId = new Map(manifest.images.map((im) => [im.id, im]));
    for (const r of manifest.records) {
      const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
      if (!m) continue;
      const first = (r.imageIds || [])[0];
      if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
    }
  }
  if (!dims.has(0)) dims.set(0, { w: 275, h: 206 });
  return dims;
}
function buildSessionMaps(json) {
  const scenario = loadRoP2Scenario(json);
  const maps = [...scenario.byScene.values()].map((scene) => ({ ...scene, id: scene.sceneId }));
  return { scenario, maps };
}
function freshSession(maps) {
  return new RoP2GameSession({ maps, sprites: [], imageDimensions: buildImageDimensions(), gamePack: ROP2_PACK, clearCount: 0 });
}
/** Run one opcode against a real session directly through execute(). */
function run(session, opcode, operands) {
  const ins = { opcode, operands: Uint8Array.from(operands), offset: 0 };
  return session.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
}

const TEXT_OPS = [37, 38, 39, 41, 42, 43, 44, 45];

/** Whole-corpus function-stream walk for the operand-domain fingerprints. */
function corpusWalk(scenario) {
  const sites = new Map();
  const touch = (op) => {
    if (!sites.has(op)) sites.set(op, { count: 0, scenes: new Set(), vals: new Set(), tail: 0, inRange: 0, afterText: 0, widthOnly: true });
    return sites.get(op);
  };
  let textOpSites = 0;
  let maxTextId = 0;
  for (const scene of scenario.byScene.values()) {
    const condIds = new Set((scene.conditions?.chunks ?? []).map((c) => c.id));
    for (const chunk of (scene.functions?.chunks ?? [])) {
      const ins = decodeRoP2Function(chunk.hex, { mapId: scene.sceneId, chunkId: chunk.id });
      ins.forEach((i, idx) => {
        if (TEXT_OPS.includes(i.opcode)) {
          textOpSites += 1;
          // the TEXT-ID slot varies per op; the widest operand bounds the id domain.
          for (const o of i.operands) if (o > maxTextId) maxTextId = o;
        }
        const precededByText = idx > 0 && TEXT_OPS.includes(ins[idx - 1].opcode);
        for (const op of [18, 19, 20, 21, 22, 23]) {
          if (i.opcode !== op) continue;
          const s = touch(op);
          s.count += 1;
          s.scenes.add(scene.sceneId);
          if (i.operands.length > 0) s.vals.add(i.operands[0] & 0xff);
          else s.widthOnly = false; // recorded only for zero-operand ops (op19)
          if (op === 21) {
            if (idx === ins.length - 1) s.tail += 1;
            if (condIds.has(i.operands[0] & 0xff)) s.inRange += 1;
            if (precededByText) s.afterText += 1;
          }
        }
      });
    }
  }
  return { sites, textOpSites, maxTextId };
}

// ---- whole-corpus operand-domain fingerprints (anti-mislabel lock) ----------

/** Exact distinct operand-0 sets, sorted, pinned to the real corpus. */
const DOMAIN = Object.freeze({
  18: { sites: 5, scenes: 5, vals: [17],
    why: 'map draw-effect ON: the ONLY corpus operand is 17 (=0x11, the +0x3b2-arm value) — NOT a 0..9 minigame slot' },
  19: { sites: 5, scenes: 5, vals: [], widthZero: true,
    why: 'map draw-effect OFF: width 0 (no operand) — `strb #0,[+0x3b1]`, not a value-carrying flag clear' },
  21: { sites: 112, scenes: 38, tail: 112, inRange: 112, afterTextMax: 13,
    vals: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 21],
    why: 'dispatch condition chunk N: operands are small condition-CHUNK ids (1..21), 112/112 in-range for their scene, 112/112 last-in-chunk (the park shape) — a show-text op would instead span the hundreds-wide text-id set. F4 (p2a-op55-width): the width-3 parse fabricated a stray `op21[55]` in scene 90 func#53 (the lone non-tail/non-in-range site and the lone value 55); op55=2 removes it, so the fingerprint is now perfectly pure' },
  22: { sites: 52, scenes: 19, vals: [0, 1, 2, 3, 4, 5, 6, 7, 8],
    why: 'roster add (setSwitchPassChar(id,1)): the CHAR_ROSTER_IDS 0..8 domain' },
  23: { sites: 72, scenes: 26, vals: [0, 1, 2, 3, 4, 5, 6, 7, 8],
    why: 'roster remove (setSwitchPassChar(id,0)): SAME 0..8 roster domain as op22 (releaseAllFaceData is op40, width 0 — an operand-carrying op cannot be it)' },
});

test('func domain fingerprint: whole-corpus operand-0 sets for op18/19/21/22/23 (anti-mislabel lock)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const scenario = buildSessionMaps(json).scenario;
  const { sites, textOpSites, maxTextId } = corpusWalk(scenario);

  for (const key of [18, 19, 22, 23]) {
    const want = DOMAIN[key];
    const got = sites.get(key) ?? { count: 0, scenes: new Set(), vals: new Set() };
    assert.equal(got.count, want.sites, `op${key} site count`);
    assert.equal(got.scenes.size, want.scenes, `op${key} distinct scenes`);
    assert.deepEqual([...got.vals].sort((a, b) => a - b), want.vals,
      `op${key} operand-0 set — ${want.why}`);
    if (want.widthZero) {
      assert.equal(FUNCTION_WIDTHS_ROP2[key], 0, `op${key} width is 0 (no operand)`);
    }
  }

  // op21: the park dispatch, not show-text.
  const s21 = sites.get(21);
  // F4 (p2a-op55-width): op55=2 (native Token_get `mov r2,#2` @0x3a748) removes
  // the width-3 fabricated `op21[55]` in scene 90 func#53 — the park fingerprint
  // drops 113->112 sites / 39->38 scenes (scene 90's ONLY op21 was the garbage),
  // tail/inRange both 112/112, and the value 55 leaves the {1..19,21} domain.
  assert.equal(s21.count, 112, 'op21 site count');
  assert.equal(s21.scenes.size, 38, 'op21 spans 38 scenes');
  assert.deepEqual([...s21.vals].sort((a, b) => a - b), DOMAIN[21].vals, `op21 — ${DOMAIN[21].why}`);
  assert.equal(s21.tail, 112, '112 of 112 op21 sites are LAST in their chunk (the park shape)');
  assert.equal(s21.inRange, 112, '112 of 112 op21 operands are valid condition-chunk ids for their scene');
  assert.ok(s21.afterText <= DOMAIN[21].afterTextMax,
    `only ${s21.afterText} op21 sites follow a text op — a prepared-text SHOW op would follow one almost always`);

  // The decisive refutation of the SHOW-TEXT mislabel, expressed as magnitudes:
  // [vm-parity] 10173 = 10172 + SCR_M_90 func#53's op43[4,134] @41, restored
  // by dropping the non-native op33 1-byte exemption (op33 `mov r2,#4` @0x3ae48).
  assert.equal(textOpSites, 10173, 'the real text ops (cases 37-45) dominate: 10173 sites');
  assert.ok(maxTextId > 60, `the text-id domain reaches ${maxTextId} — far beyond op21's chunk-id max (21)`);
  assert.ok(s21.vals.size <= 21 && Math.max(...[...s21.vals]) === 21,
    'op21 operands are small chunk ids, not text ids');

  // op23's roster domain equals op22's exactly (the inverse-op proof).
  assert.deepEqual([...sites.get(23).vals].sort((a, b) => a - b), [...sites.get(22).vals].sort((a, b) => a - b),
    'op23 operand set == op22 roster set (0..8) — the exact inverse op');
});

test('op21 is NOT show-text and op23 is NOT releaseAllFaceData by the route-table + geometry shape', () => {
  assert.equal(FUNCTION_WIDTHS_ROP2[21], 1, 'op21 carries one operand (a chunk id) — show-text carries none');
  assert.equal(FUNCTION_WIDTHS_ROP2[23], 1, 'op23 carries one operand (a roster id) — releaseAllFaceData (op40) is width 0');
  assert.equal(FUNCTION_WIDTHS_ROP2[40], 0, 'op40 (the REAL releaseAllFaceData) has NO operand');
  assert.equal(FUNCTION_WIDTHS_ROP2[19], 0, 'op19 (draw-effect OFF) has NO operand');
  // Corrected callee names in the route table (opcode.js carries no name array):
  assert.match(ROP2_FUNCTION_ROUTES[21].callee, /dispatch cond chunk/i, 'op21 callee renamed off SHOW TEXT');
  assert.match(ROP2_FUNCTION_ROUTES[23].callee, /roster remove|passchar\(0\)|passchar\(id, 0\)/i, 'op23 callee renamed off releaseAllFaceData');
  assert.match(ROP2_FUNCTION_ROUTES[18].callee, /draw-effect on/i, 'op18 callee renamed off MiniGame request');
  assert.match(ROP2_FUNCTION_ROUTES[19].callee, /draw-effect off/i, 'op19 callee renamed to the OFF partner');
  assert.equal(ROP2_FUNCTION_ROUTES[23].addr, 0x3efd8, 'op23 body address unchanged (it was the label that was wrong)');
  assert.deepEqual(FUNCTION_SEMANTICS_ROP2, { 18: 'mapDrawEffectOn', 19: 'mapDrawEffectOff', 21: 'dispatchCondChunk', 23: 'removePassChar' });
});

// ---- op21 park-and-dispatch round trip, driven through the real VM ----------

test('op21 round trip: interpreter stops (yield, no textbox), postDrain dispatches trigger 255, latch is one-shot', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { scenario, maps } = buildSessionMaps(json);
  // Scene 0 fn0 = op53 + op21[19]; op21 parks and hands cond chunk 19 to
  // checkAndDoEvent(-1,·). Confirm the target really exists (else the park is a
  // no-op dispatch and this proves nothing).
  const scene0 = scenario.byScene.get(0);
  const c19 = scene0.conditions.chunks.find((c) => c.id === 19);
  assert.ok(c19, 'scene 0 has condition chunk 19 (op21[19] dispatches a real chunk)');

  const s = freshSession(maps);
  s.loadMap(0);
  assert.equal(s.wait, 'yield', 'op21 stops the interpreter on a yield (doInterpreteScript return 0)');
  assert.equal(s.pendingEventDispatch, 19, 'the operand latches as the dispatched condition-chunk id');
  assert.equal(s.dialogue, null, 'op21 publishes NO textbox (show-text was the mislabel)');
  assert.ok(s.effects.some((e) => e.type === 'eventDispatch' && e.eventId === 19 && e.trigger === 255),
    'op21 emits the park-and-dispatch effect for chunk 19 at trigger 255');
  // WHY it cannot be inline: at the park the running chunk still owns funcQueue,
  // so dispatchEvent throws `event busy` (vm.js:1044). postDrain runs it AFTER
  // the drain instead.
  // (The base dispatchEvent REFUSES — returns false, vm.js `wait !== null ||
  // funcQueue.length > 0` — rather than throwing; the refusal is the point.)
  assert.equal(s.dispatchEvent(255, 19), false,
    'an inline dispatch from the parked state is refused — hence the postDrain resumption');
  // [vm-parity] the op21 BODY @0x3ec78 (Token_get + mov r0,#0) touches NO
  // queue: the running chunk stays through the parked frame. initTemp's
  // Queue_reset @0x3bd04 runs on the NEXT tickEvent frame (@0x3fa30 cmp
  // #0x15 → @0x3fa4c bl initTemp) BEFORE checkAndDoEvent @0x3fa58 — the
  // parked tail and queued chunks are discarded there, not here.
  assert.equal(s.funcQueue.length, 1, 'the parked chunk stays queued through the parked frame (reset lands next tick)');
  assert.equal(s.funcQueue[0].id, 0, '...still function chunk 0');

  // The ONE next tick resolves the yield → postDrain → endEventToIdle + dispatch.
  s.tick();
  assert.equal(s.pendingEventDispatch, null, 'the park latch is one-shot (initTemp resets it)');
  assert.equal(s.game.triggerType, 255, 'checkAndDoEvent ran with the -1/0xFF entry trigger (trigger 255)');
  assert.equal(s.error, null, 'the dispatch drained the chunk without a halt');
});

// ---- op23 roster REMOVE (the inverse of op22 ADD) ---------------------------

test('op23 removes a char from the CharSelMenu roster (setSwitchPassChar(id,0)) — the roster actually SHRINKS', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  s.mapId = 0;
  assert.deepEqual(s.charMenuRoster(), [], 'empty roster before any op22');
  run(s, 22, [1]); run(s, 22, [2]); run(s, 22, [3]); // add 1,2,3
  assert.deepEqual(s.charMenuRoster(), [1, 2, 3], 'op22 adds grow the roster');
  assert.equal(getSwitchPassChar(s.game, 2), 1, 'char 2 armed');
  run(s, 23, [2]); // REMOVE char 2
  assert.deepEqual(s.charMenuRoster(), [1, 3], 'op23 shrinks the roster (the port previously did NOTHING here)');
  assert.equal(getSwitchPassChar(s.game, 2), 0, 'char 2 row cleared by setSwitchPassChar(2,0)');
  assert.ok(s.effects.some((e) => e.type === 'passChar' && e.opcode === 23 && e.charId === 2 && e.value === 0),
    'op23 emits the passChar-remove effect');
  // id%100 normalisation mirrors op22: an out-of-roster id is a no-op, never a throw.
  run(s, 23, [CHAR_ROSTER_IDS]); // 9 → outside 0..8
  assert.deepEqual(s.charMenuRoster(), [1, 3], 'op23 on an id outside 0..8 changes nothing');
});

// ---- op18/op19 map draw-effect ON/OFF pair (not a minigame/flag clear) ------

test('op18/op19 are the map draw-effect ON/OFF pair over +0x3b1; the dead pendingMinigame path is gone', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  s.mapId = 0;
  assert.equal(s.game.mapDrawEffect, undefined, 'no draw effect before op18');
  assert.equal(run(s, 18, [17]), 1, 'op18 continues (@0x3ed00 `mov r0,r5; b @0x3eb5c` — the continue arm, never the epilogue)');
  assert.deepEqual(s.game.mapDrawEffect, { on: true, kind: 17, param: 255 },
    'op18 arms +0x3b1=1, +0x3b4=17, +0x3b2=0x00ff — @0x3ecf4 `mov r1,#0xff; strh r1,[r4,#0x3b2]`; '
    + 'the reader @0x3fd7c `ldrsh` reads +255 (the old param -1/0xffff pin moved back with F4)');
  assert.ok(s.effects.some((e) => e.type === 'mapDrawEffect' && e.opcode === 18 && e.on === true && e.kind === 17 && e.param === 255),
    'op18 emits the map-draw-effect ON effect');
  assert.equal(s.game.pendingMinigame, undefined, 'the dead g.pendingMinigame path op18 used is GONE');
  assert.equal(run(s, 19, []), 0, 'op19 YIELDS (@0x3ecb8 `b @0x3eb4c` skip-byte epilogue = 0 while not skipping; the old return-1 pin moved back with F4)');
  assert.equal(s.game.mapDrawEffect.on, false, 'op19 drops +0x3b1 (draw effect OFF)');
  assert.ok(s.effects.some((e) => e.type === 'mapDrawEffect' && e.opcode === 19 && e.on === false),
    'op19 emits the map-draw-effect OFF effect');
});

// ---- the dialogue wait now lives on the text ops (37/38/39/41/42/43/44/45) --

test('the dialogue wait is re-homed onto the text ops: op37 shows + parks (wait=dialogue), text reaches the renderer', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  s.mapId = 116;
  // op37 @0x3e4b8: setTextBox(op[0], mode 2) → text id is operands[0].
  const ret = run(s, 37, [23, 0]); // textId 23, scroll operand
  assert.equal(ret, 0, 'a text op parks (return 0), it no longer just prepares + continues');
  assert.equal(s.wait, 'dialogue', 'the dialogue wait lives on the text opcode now');
  assert.equal(s.dialogue.textId, 23);
  assert.equal(s.dialogue.mode, 2, 'op37 box mode 2 (@0x3e4b8)');
  assert.ok(s.dialogue.rawText.length > 0, 'text is published to the renderer (game is not silent)');
  assert.ok(s.effects.some((e) => e.type === 'textbox' && e.opcode === 37), 'the text op emits the textbox effect');
});

test('a text op during skip prepares but never parks (setTextScript skip guard @0x3e418)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  s.mapId = 116;
  s.skipping = true;
  assert.equal(run(s, 37, [23, 0]), 1, 'while skipping a text op continues (no dialogue park)');
  assert.equal(s.wait, null, 'skip did not arm a dialogue wait');
});
