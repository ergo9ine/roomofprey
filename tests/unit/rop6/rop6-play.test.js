// Consolidated unit suite (1 source file): tests/unit/rop6/rop6-play.test.js
import { BoundedAssetCache as __ROP6_BoundedAssetCache, packMemoryBudget as __ROP6_packMemoryBudget } from '../../../src/platform/adapters/resource-scope.js';
import { createRoP6Boot, createRoP6EpisodeWiring, createRoP6PlayLoop, createRoP6TitleHosts, parseRoP6MenuForms, ROP6_DESIGN_SIZE, ROP6_FIELD_HOLD_FRAMES, ROP6_FIELD_TAP_SLOP, ROP6_PLAY_CLEAR_COLOR, ROP6_PLAY_CROSS, ROP6_PLAY_CROSS_BUDGET, ROP6_PLAY_NET_WAITS, ROP6_PLAY_TAP_WAITS, ROP6_PLAY_VERDICT_WAITS } from '../../../src/packs/rop6/host/boot.js';
import { parseRoP6CostumeCatalog } from '../../../src/packs/rop6/render/costume.js';
import { parseRoP6SpriteSet } from '../../../src/packs/rop6/render/sprite.js';
import { ROP6_QTE_TIMING } from '../../../src/packs/rop6/core/minigames/qte.js';
import { paintRoP6CameraFocus, paintRoP6FlashLight, rop6CameraFocusPlan, rop6FlashLightPlan } from '../../../src/packs/rop6/render/effects.js';
import { paintRop6LiveSceneEffectsAfterTalk, paintRop6LiveSceneEffectsBeforeTalk, paintRop6ResetDialog, paintRop6ScenePortraits, rop6HandleConsoleHead, rop6HandleResetDialogTap, rop6MakeResetDialog, rop6ResetStorageKeys } from '../../../src/packs/rop6/render/play-overlay.js';
import { getActiveRoP6PatchPolicy, setActiveRoP6PatchPolicy, STRICT_ORIGINAL_ROP6_POLICY } from '../../../src/packs/rop6/core/patches/policy.js';
import { createRoP6GameSwitch, installRoP6Save, readRoP6Save, readRoP6SaveContinueEpis, removeEpisodeCheckpoint, ROP6_A_SLOTS, ROP6_SAVE_NS, rop6ASubSize, rop6B64ToBytes, rop6SaveSlotView, rop6SfAOffset, serializeRoP6Save } from '../../../src/packs/rop6/core/save.js';
import { parseRoP6ScriptFile } from '../../../src/packs/rop6/core/script.js';
import { ROP6_FRAME_PERIOD_MS } from '../../../src/packs/rop6/core/stepper.js';
import { getRoP6Text } from '../../../src/packs/rop6/core/tables.js';
import { createRoP6Session, ROP6_VM_SELECT_SFX, rop6ChunksFromDecode } from '../../../src/packs/rop6/core/vm.js';
import { ROP6_SELECT_THREE_FORM, ROP6_SELECT_TWO_FORM, roP6ChoiceForm, roP6ChoiceModel } from '../../../src/packs/rop6/ui/dialogue.js';
import { roP6EpisodeRowsModel } from '../../../src/packs/rop6/ui/screens.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/** P6-M play-loop proofs: the loop drives the FROZEN interpreter over REAL
 *  shipped scene blocks and publishes real Korean dialogue; a wait the player
 *  must answer (text / choice / popup) is released ONLY by a player verb —never
 *  by the loop (NO AUTO-WIN, trap #4); a verdict park (network / qte /
 *  minigame / clear / costume) STOPS the block BY NAME ([p6-AS step 5] H-BB3:
 *  talent parks are talk motion now, NOT verdicts); a caller-named entry is
 *  enforced (an invented/unshipped block refuses); the flag-store save persists
 *  under the pack-6 namespace.
 *
 *  Discipline mirrors tests/fixtures/rop6-vm/regen-reachability.mjs's answer
 *  protocol, with the player verbs supplied by the test (the loop itself never
 *  answers a tap wait).
 *
 *  ROUND 6 [p6-W] adds THE PLAYTHROUGH: the loop chases the engine's cross
 *  lanes (select answers, ChangeMap/ShowField), the same crosses the route
 *  census re-reports; NEW GAME now plays 2009 -> 2100 -> 2101 (a chapter), the
 *  3010 choice forks to 3011/3012 by row, the item-got lane is named (H8), and
 *  the QTE stop is reached through a real cross, not invented.
 */

 // [P6-C03]
 // [P6-C03]
 // [P6-C03]
 // [P6-C03]
 // [P6-C03]

const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const manifest = JSON.parse(fs.readFileSync(path.join(ASSETS6, 'manifest.json'), 'utf8'));
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };

async function boot() {
  return createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
}

/** [p6-QT] Tick a parked loop until its QTE model releases (the verdict script fired and the
 *  singleton was destroyed, Update @0x1ffa1c). A WIN is not instant on the device: the ring's
 *  SUCCESS animation (25 cuts of set 29 motion 2) runs first and the verdict is noticed
 *  25+1 frames after the press frame. Returns the frames ticked. */
function tickToRelease(loop, cap = 300) {
  for (let i = 0; i < cap; i += 1) {
    if (loop.verdictState().qte === null) return i;
    loop.tick();
  }
  throw new Error(`tickToRelease: the QTE model never released in ${cap} frames`);
}

/** [p6-QT] A tab ring takes touches only in its CURRENT state: the first 11 frames
 *  (sprite set 29, motion 0) are APPEAR and ignore every press (THEATER
 *  Base::__UpdateProc_Appear @0x1f7cd0 -> ChangeState(0) @0x1f7ce6). Tick the
 *  parked loop until the ring it publishes reports `stateName`, then hand back the
 *  ring (its x/y are DESIGN units; `state` names the device state). */
function tickToRing(loop, stateName = 'current', cap = 400) {
  for (let i = 0; i < cap; i += 1) {
    const q = loop.verdictState().qte;
    const ring = q && q.plan ? q.plan.find((o) => o.op === 'sprite') : null;
    if (ring && ring.state === stateName) return ring;
    loop.tick();
  }
  throw new Error(`tickToRing: no ${stateName} ring within ${cap} frames`);
}

// ---------------------------------------------------------------------------
// a dialogue scene plays to the end and publishes real Korean text
// ---------------------------------------------------------------------------

test('play: block 2009 (34 print lines) reaches done answering text only by tap', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  const started = loop.startBlock(2009);
  assert.equal(started.status, 'running');
  let taps = 0;
  let sawHangul = false;
  let published = null;
  let lastStatus = null;
  for (let i = 0; i < 6000; i += 1) {
    const r = loop.tick();
    lastStatus = r.status;
    const waits = r.waits || [];
    if (waits.includes('text')) {
      loop.advanceText(); // a PLAYER tap —the loop never calls this itself
      taps += 1;
      const p = loop.published.print;
      const hasHangul = p && [...p.text].some((ch) => ch.codePointAt(0) >= 0xac00 && ch.codePointAt(0) <= 0xd7a3);
      if (p && hasHangul) { sawHangul = true; published = p.text; }
    } else if (waits.includes('choice')) loop.answerChoice(0);
    else if (waits.includes('itempop')) loop.closePopup();
    else if (waits.includes('printpopup')) loop.resolvePrintPopup();
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  assert.equal(lastStatus, 'done', 'the block played to its outermost End');
  assert.ok(taps >= 20, `text answered by tap at least 20 times (${taps})`);
  assert.ok(sawHangul, 'a real Hangul dialogue line was published');
  assert.ok(published && published.length > 1);
});

test('play: NO AUTO-WIN —the loop never advances a text wait on its own', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.startBlock(2009);
  // tick many frames WITHOUT calling advanceText; the block must stay parked on
  // the first 'text' wait and never reach done.
  let reachedDone = false;
  let parkedOnText = false;
  for (let i = 0; i < 4000; i += 1) {
    const r = loop.tick();
    if ((r.waits || []).includes('text')) parkedOnText = true;
    if (r.status === 'done') reachedDone = true;
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  assert.ok(parkedOnText, 'the block parked on a text wait');
  assert.equal(reachedDone, false, 'without a player tap the block NEVER finishes (no auto-win)');
});

// ---------------------------------------------------------------------------
// a verdict park STOPS the block BY NAME (never resolved by the loop)
// ---------------------------------------------------------------------------

test('play: only player-earned verdicts stop the block by name', async () => {
  // [p6-AS step 5] H-BB3: 'talent' is NOT a verdict wait anymore (motion).
  assert.deepEqual([...ROP6_PLAY_VERDICT_WAITS].sort(), ['minigame', 'qte']);
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.startBlock(2006); // after the autosave releases, block 2006 reaches a real QTE gate
  let r = null;
  for (let i = 0; i < 4000; i += 1) {
    r = loop.tick();
    if ((r.waits || []).includes('text')) loop.advanceText();
    else if ((r.waits || []).includes('choice')) loop.answerChoice(0);
    else if ((r.waits || []).includes('itempop')) loop.closePopup();
    else if ((r.waits || []).includes('printpopup')) loop.resolvePrintPopup();
    if (r.status === 'seam' || r.status === 'done' || r.status === 'refused') break;
  }
  assert.equal(r.status, 'seam');
  assert.equal(r.refusal.kind, 'verdict');
  assert.equal(r.refusal.name, 'seam:wait:qte');
  assert.match(r.refusal.why, /never resolves it/);
});

// ---------------------------------------------------------------------------
// the entry is caller-named: invented / unshipped / non-game blocks refuse
// ---------------------------------------------------------------------------

test('play: an unnamed or non-game entry block refuses (never an invented id)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  assert.equal(loop.startBlock(null).status, 'refused');
  assert.equal(loop.startBlock(999).status, 'refused'); // a system (control-1) id is not a scene entry
  assert.match(loop.refusal.name, /entry-block-unnamed/);
  // 1001 is a >=1000 request so startBlock accepts it, but it does not ship: the
  // engine's SearchScriptNo miss is the SILENT stale-node advance (round 3), so it
  // reaches 'done' publishing NOTHING —the loop never invents a scene for it.
  const loop2 = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  assert.equal(loop2.startBlock(1001).status, 'running');
  let r;
  for (let i = 0; i < 200; i += 1) { r = loop2.tick(); if (r.status !== 'running') break; }
  assert.notEqual(r.status, 'seam', 'a deleted block does not park on a real scene');
  assert.equal(loop2.published.print, null, 'nothing is published for the unshipped block (no invented scene)');
});

test('play: ROP6_PLAY_TAP_WAITS matches the frozen seam kind roster', async () => {
  assert.deepEqual([...ROP6_PLAY_TAP_WAITS].sort(), ['choice', 'itempop', 'printpopup', 'text']);
});

// ---------------------------------------------------------------------------
// the published scene carries the engine clear colour + the dialogue line
// ---------------------------------------------------------------------------

test('play: sceneView publishes the ARGB-black clear and the clean dialogue bytes', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.startBlock(2009);
  let sceneTexts = 0;
  let sawHangulLead = false;
  for (let i = 0; i < 600; i += 1) {
    const r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    const sv = loop.sceneView();
    if (sv.texts.length) {
      assert.equal(sv.clear.argb >>> 0, ROP6_PLAY_CLEAR_COLOR >>> 0);
      sceneTexts += 1;
      if (sv.texts[0].bytes.some((bb) => bb >= 0xea && bb <= 0xed)) sawHangulLead = true;
    }
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  assert.ok(sceneTexts > 0, 'at least one frame published a paintable dialogue line');
  assert.ok(sawHangulLead, 'a painted line carried a Hangul-syllable UTF-8 lead byte (0xEA..0xED)');
});

// ---------------------------------------------------------------------------
// the flag store persists under the pack-6 namespace (offline playability key)
// ---------------------------------------------------------------------------

test('play: doSave writes the port position under the roomofprey6 namespace', async () => {
  const b = await boot();
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.startBlock(2009);
  const saved = loop.doSave({ chapter: 1 });
  assert.equal(saved.saved, true);
  assert.match(saved.key, /^roomofprey6\./);
  const rec = JSON.parse(store.get(saved.key));
  assert.equal(rec.block, 2009);
  assert.equal(rec.clear, ROP6_PLAY_CLEAR_COLOR);
  // no storage -> named refusal, never a crash
  const loop2 = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  assert.equal(loop2.doSave().saved, false);
  assert.match(loop2.doSave().refusal, /no-storage/);
});

// ---------------------------------------------------------------------------
// the op114 autosave (806 sites) is WIRED: it persists the flag store and the
// loop continues past the released network wait. The round-4 gate proved none of
// these waits is truly network-bound (GameScript::EndScript @0x1486c4 releases it
// locally), so advancing past the autosave is not a won player verdict.
// ---------------------------------------------------------------------------

async function driveLoop(loop, { max = 8000, until } = {}) {
  let r = null;
  for (let i = 0; i < max; i += 1) {
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    if (until && until(r)) break;
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  return r;
}

test('play: the op114 autosave persists the D+A flag store and the block reaches done', async () => {
  assert.deepEqual([...ROP6_PLAY_NET_WAITS].sort(), ['clear', 'costume', 'network']);
  const b = await boot();
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.startBlock(2012); // op195 set-switch-event(1004) + op114 autosave, census: done
  const r = await driveLoop(loop);
  assert.equal(r.status, 'done', 'the loop played past the released network wait to the outermost End');
  assert.ok(loop.lastSave && loop.lastSave.saved, 'the autosave fired and reported saved');
  assert.deepEqual(loop.lastSave.keys, ['roomofprey6.save'], 'written under the pack-6 save namespace');
  const env = JSON.parse(store.get('roomofprey6.save'));
  assert.equal(env.format, 'roomofprey6.save/2'); // [P6-C09] shared A + per-episode D files
  assert.ok(rop6SaveSlotView(env).d && rop6SaveSlotView(env).d.length > 0 && env.a && env.a.length > 0, 'both the D payload (event bits) and A file persisted');
});

test('play: a script-set event bit survives autosave -> reload byte-identically', async () => {
  const b = await boot();
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.startBlock(2012);
  await driveLoop(loop);
  const liveBit = loop.gameSwitch().getSwitchEvent(1004);
  assert.equal(liveBit, 1, 'op195 set event 1004 in the live flag store');
  const saved = readRoP6Save(storage);
  assert.equal(saved.gs.getSwitchEvent(1004), 1, 'the reloaded D payload carries event 1004 verbatim (SaveDData @0x153ad5 memcpy)');
  const pos = loop.readPosition();
  assert.equal(pos.restored, true, 'the port position blob round-trips');
  assert.equal(pos.block, 2012, 'the reload lands on the block that autosaved');
});

test('play: releasing the net park is not a win —a block with a real QTE still stops', async () => {
  const b = await boot();
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.startBlock(2006); // op114 autosave THEN a genuine QTE (census: seam:wait:qte)
  const r = await driveLoop(loop);
  assert.equal(r.status, 'seam', 'advancing past the autosave reaches the earned gate, not done');
  assert.equal(r.refusal.name, 'seam:wait:qte', 'the net release let it continue; the QTE stays parked (no auto-win)');
  assert.ok(loop.lastSave && loop.lastSave.saved, 'the autosave still persisted before stopping at the QTE');
});

// ===========================================================================
// [p6-W] ROUND 6 —THE PLAYTHROUGH. The block pass fires roots ALONE; these
// tests chase the joins BETWEEN blocks through the engine's own fire lanes
// (ROP6_PLAY_CROSS in boot.js, every byte pinned in tests/rop6-vm.test.js):
//   select answer -> fire branch + defOffset   (@0x16468c -> @0x17799c -> add @0x177990)
//   ChangeMap     -> at scene end fire the armed offset (@0x177ae6 -> @0x177a28)
// The route numbers below are the ones the ROUTE census reports for the same
// roots (tests/fixtures/rop6-vm/reachability.json `routes`), so browser, loop
// and census agree on the story, not just on the blocks.
// ===========================================================================

async function routeDrive(loop, { max = 6000 } = {}) {
  const seen = new Set();
  const prints = [];
  let taps = 0;
  let r = null;
  for (let i = 0; i < max; i += 1) {
    r = loop.tick();
    for (const e of loop.events()) if (e.k === 'print') prints.push(e);
    if (Number.isInteger(loop.block)) seen.add(loop.block);
    const w = r.waits || loop.waits();
    if (w.includes('text')) { loop.advanceText(); taps += 1; } // PLAYER tap —never the loop
    else if (w.includes('choice')) { loop.answerChoice(0); taps += 1; }
    else if (w.includes('itempop')) { loop.closePopup(); taps += 1; }
    else if (w.includes('printpopup')) { loop.resolvePrintPopup(); taps += 1; }
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  return { r, seen: [...seen], prints, taps };
}

test('play: NEW GAME plays a CHAPTER —2009 -> 2100 -> 2101 (3 blocks, 40 lines, 40 taps), then stops at the field tap', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  assert.equal(loop.startBlock(2009).status, 'running');
  const { r, seen, prints, taps } = await routeDrive(loop);
  assert.equal(r.status, 'done', 'the route drains to done (no stall, no unnamed stop)');
  assert.deepEqual(seen, [2009, 2100, 2101], 'the map crosses fired BOTH next scenes through the engine lane');
  assert.equal(prints.length, 40, 'the chapter published exactly 40 real print lines (34 + 3 + 3)');
  assert.ok(prints.every((p) => [...p.text].some((ch) => ch.codePointAt(0) >= 0xac00 && ch.codePointAt(0) <= 0xd7a3)),
    'every line carried Hangul (real dialogue, all lanes)');
  assert.equal(taps, 40, '40 PLAYER taps advanced 40 lines (the loop advanced nothing alone)');
  const cs = loop.crossState();
  assert.deepEqual(cs.path, ['show-field:2100', 'show-field:2101'], 'both crosses are op73/ShowField fires (RunMapFirstScript @0x177a28)');
  assert.equal(cs.crosses, 2);
  assert.equal(cs.pending, 0, 'no ChangeMap is left unconsumed');
  assert.equal(cs.defOffset.defOffset, 2000, 'the hub offset 2000 is ARMED for the next ShowField —the next fire is a FIELD TAP (@0x1aca80), which this loop does not model; the route stops there, named and drained');
  assert.ok(r.frame > 100 && r.frame < 600, `wall-clock frames for the chapter: ${r.frame}`);
});

test('play: a select answer crosses the story —3010 row 0 fires 3011 (branch 11 + offset 3000) and parks on a REAL QTE', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.startBlock(3010);
  const { r, seen } = await routeDrive(loop);
  assert.equal(r.status, 'seam', 'the route crossed INTO a verdict the census saw only block-locally as done');
  assert.equal(r.refusal.name, 'seam:wait:qte', 'the stop is the player-earned QTE, by name (no auto-win)');
  assert.deepEqual(seen.slice(-1), [3011], 'the chased block is 3011 = branch 11 + the def offset 3000 armed by op100-op102 inside 3010');
  assert.equal(loop.crossState().path.at(-1), 'select-answer:3011', 'the cross is the SelectAns lane @0x16468c');
  // The census/block-local view called this root `done` (it records the answer,
  // it does not chase it) —the route and the census DISAGREE exactly here:
  const fixture = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'rop6-vm', 'reachability.json'), 'utf8'));
  assert.equal(fixture.blocks.find((x) => x[1] === 3010)[2], 'done');
  assert.equal(fixture.routes.find((x) => x[1] === 3010)[2], 'seam:wait:qte+1@3011');
});

test('play: select row 1 forks the chapter —3010 answer 1 fires 3012, not 3011', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.startBlock(3010);
  let r = null;
  let answered = false;
  for (let i = 0; i < 6000; i += 1) {
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice') && !answered) {
      const opts = loop.published.choice;
      assert.ok(opts && opts.answers.length >= 2, 'a two-row choice is published (branches 11 and 12)');
      loop.answerChoice(1);
      answered = true;
    }
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  assert.ok(answered, 'the walk reached the choice');
  assert.equal(loop.crossState().path.at(-1), 'select-answer:3012', 'row 1 crossed to 3012 (branch 12 + 3000) —the FORK is real, both rows are legal presses');
  assert.ok(['done', 'seam', 'refused'].includes(r.status), 'the fork drains to a legal terminal state');
});

test('play: the item-got lane is NAMED (H8) —head 1012 emits item-got events, the pool bit rides the save (A challenge leg, GS+0x31b0e)', async () => {
  const b = await boot();
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.startBlock(1012); // shipped episode head: op93 sound, op109 inserts, op72 map (census: done)
  const got = [];
  for (let i = 0; i < 800; i += 1) {
    const r = loop.tick();
    for (const e of loop.events()) if (e.k === 'item-got') got.push(e);
    const w = r.waits || [];
    if (w.includes('itempop')) loop.closePopup();
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  assert.ok(got.length >= 1, 'the lane EMITS: op109 -> InsertItem @0x14dad2 -> item-got events (was a silent drop)');
  const idxs = [...new Set(got.map((e) => e.idx))];
  assert.ok(idxs.every((x) => x >= 0 && x < 1000), 'every idx is in the pool range (GetItemGotSwitch @0x150bdc cmp #0x3e8)');
  assert.ok(got.every((e) => e.first === true), 'fresh store: every insert is a FIRST got (@0x14dade it-lo leg read with its arms)');
  const pool = loop.gameSwitch().challenge.subarray(953, 953 + 126);
  for (const x of idxs) assert.equal((pool[x >> 3] >> (7 - (x & 7))) & 1, 1, `bit ${x} set MSB-first in the @GS+0x31b0e pool`);
  const saved = loop.doSave({ via: 'item-got-proof' });
  assert.equal(saved.saved, true);
  const re = readRoP6Save(storage);
  assert.deepEqual(Array.from(re.gs.challenge.subarray(953, 953 + 126)), Array.from(pool), 'the pool ROUND-TRIPS through the save (SaveChallengeData leg 5 @0x1504a0)');
});

test('play: the cross budget is exported and the loop names its stop', async () => {
  assert.ok(Number.isInteger(ROP6_PLAY_CROSS_BUDGET) && ROP6_PLAY_CROSS_BUDGET >= 100, 'budget is a real cap');
  assert.equal(ROP6_PLAY_CROSS.runEventScript, 0x17799c, 'the table cites the RunEventScript lane');
  // No throw at the edges: a refused entry keeps refusing, an unknown wait kind
  // on the loop never surfaces (the tick returns statuses, never exceptions).
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  for (const bad of [null, undefined, 999, 'x']) {
    const r = loop.startBlock(bad);
    assert.equal(r.status, 'refused', `entry ${String(bad)} refuses by name`);
    assert.match(r.refusal.name, /entry-block-unnamed/);
    assert.doesNotThrow(() => loop.tick());
  }
});

test('play: the costume screen ANSWER releases its park (releaseSeamPark -> EndScript @0x1486c4); a verdict kind refuses by name', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  // The door can NEVER win a player verdict (trap #4) or bypass a tap verb:
  for (const k of ['qte', 'talent', 'minigame', 'text', 'choice', 'nonsense']) {
    const r = loop.releaseSeamPark(k);
    assert.equal(r.released, false, `${k} does not release here`);
    assert.match(r.refusal, /^rop6-play-park-not-resumable/);
  }
  // Block 62002 (chunk 63) arms the park with a REAL op247 (GetCosBuyState
  // @0x152090 + StartScriptNetwork @0x1484f8): drive to the park and release it
  // through the screen verb —the same [eng+0x36d] write the device's popup-OK makes.
  loop.startBlock(62002);
  let sawCostume = false;
  let r = null;
  for (let i = 0; i < 400; i += 1) {
    r = loop.tick();
    if ((r.waits || []).includes('costume')) {
      sawCostume = true;
      const rel = loop.releaseSeamPark('costume');
      assert.equal(rel.released, true, 'the armed costume park releases via resolveNet @0x1486c4');
    }
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  assert.ok(sawCostume, 'op247 armed the costume park');
  assert.ok(['done', 'seam', 'refused', 'running'].includes(r.status), 'the loop continues past the released park (no stall, no throw)');
});

// ===========================================================================
// [p6-AC] THE PLAYER EARNS A VERDICT AND THE STORY GOES ON: the three verbs
// wired (vm.js resolveQte/resolveTalent/resolveMinigame —R §4 hunk (1)), the
// loop driving the 5754afe models from the REAL touch stream
// (qteTouch/talentPress/minigameInput —hunk (2)), the field lanes
// (loadFieldBytes/fieldTap/mapFirstScript = the collision fire @0x1aca80 and
// the map-first id-0 leg @0x177a70). Census invariants unchanged:
// driveBlock/driveRoute NEVER call the verdict verbs (fixture pins parked).
// ===========================================================================

// [p6-AC] synthetic boot for the ARMED-talent wiring test. The op BYTES are
// real (block 8360's shipped op145 operands panel 1/s2 9/361/362/363 and
// block 8351's shipped op142 operands), only the ORDERING is constructed —// the probe over all 39,618 blocks found ZERO shipping op145 before op142
// inside one walk, so the armed path has no shipped witness to ride (named in
// AC-play2.md). The chunk-map shape is tests/rop6-vm.test.js's proven synth.
const synthCmdP = (op, fwd, args) => {
  const h = new Uint8Array(8 + fwd);
  h[0] = op & 0xff; h[1] = (op >> 8) & 0xff; h[2] = fwd;
  for (let i = 0; i < args.length; i++) h[8 + i] = args[i] & 0xff;
  return h;
};
async function syntheticBoot(sceneCmds) {
  const parts = [];
  let prevFwd = 0;
  const push = (h) => { h[3] = prevFwd; prevFwd = h[2]; parts.push(h); };
  push(synthCmdP(1, 4, [1000 & 0xff, (1000 >> 8) & 0xff, 0, 0])); // block 1000
  for (const c of sceneCmds) push(c);
  const len = parts.reduce((a, p) => a + p.length, 0);
  const stream = new Uint8Array(len);
  let at = 0;
  for (const p of parts) { stream.set(p, at); at += p.length; }
  const ranges = new Uint8Array(8 + 12 * 2);
  const dv = new DataView(ranges.buffer);
  dv.setUint32(0, ranges.length, true);
  dv.setUint16(4, 12, true);
  dv.setUint16(6, 2, true);
  dv.setUint32(8, 0, true); dv.setInt32(12, 0, true); dv.setInt32(16, 999, true);
  dv.setUint32(20, 1, true); dv.setInt32(24, 1000, true); dv.setInt32(28, 1999, true);
  return {
    chunks: new Map([
      [1, { stream: ranges, bank: 0 }], // the range table only (no blocks)
      [2, { stream, bank: len }],
    ]),
    gameSwitch: createRoP6GameSwitch({}),
    entry: { note: 'synthetic p6-AC armed-talent wiring (real op bytes, constructed order)' },
    ctx2dOf: () => null,
  };
}
const armedTalentBytes = () => [
  synthCmdP(145, 16, [1, 0, 9, 0, 0x69, 0x01, 0, 0, 0x6a, 0x01, 0, 0, 0x6b, 0x01, 0, 0]), // 8360's SetSelect: true 361 / lie 362 / third 363
  synthCmdP(142, 16, [0xC0, 0x42, 0, 0, 1, 0, 1, 0, 0x62, 0x01, 0, 0, 0x68, 0x01, 0, 0]), // 8351's StartTalent(17088, beat 1, 1, 354, 360)
  synthCmdP(2, 0, []),
];

async function driveEarned(loop, { max = 20000 } = {}) {
  let taps = 0;
  let lines = 0;
  let frames = 0;
  let r = null;
  for (let i = 0; i < max; i += 1) {
    r = loop.tick();
    frames += 1;
    const waits = r.waits || [];
    if (waits.includes('text')) {
      taps += 1;
      const p = loop.published.print;
      if (p && [...p.text].some((ch) => ch.codePointAt(0) >= 0xac00 && ch.codePointAt(0) <= 0xd7a3)) lines += 1;
      loop.advanceText();
    } else if (waits.includes('choice')) { taps += 1; loop.answerChoice(0); }
    else if (waits.includes('itempop')) { taps += 1; loop.closePopup(); }
    else if (waits.includes('printpopup')) loop.resolvePrintPopup();
    if (r.status === 'done' || r.status === 'refused' || r.status === 'seam') break;
  }
  return { r, taps, lines, frames };
}

test('play: [p6-AC] THE EARNED FRONT STORY —1010 -> ShowField(map 1, record band 2000) -> hub 2000 -> 2006 -> the op141 QTE is EARNED (one press at the plan() widget) -> 2007 -> 2009 -> 2100 -> 2101 drains the chapter', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  // The record the engine's ShowField loads for map 1 (band u32@+0x20 = 2000
  // @0x177ad2; trigger scriptNos u32@+0x2c @0x1ad58d) —REAL staged bytes.
  const f1 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_1.bin')));
  assert.equal(loop.loadFieldBytes(f1, 1).loaded, true);
  assert.deepEqual(loop.fieldState().objects[0], { uid: 2, scriptNo: 20 }, 'field 1 child uid2 carries scriptNo 20 (@0x1ad58d, flags 0x9000 passes IsHasEvent @0x1ad579)');
  // [P6-C04] map 159 is resident before 2009's op73 crosses to it (the host's residency lane
  // lands it at the emit; on the device every record is resident from boot). The locked cross
  // then shows map 159 and fires the locked offset 2100 on its first tick (`cbnz` @0x1c90b6
  // skips the band arm), with no hold and no stale leg.
  assert.equal(loop.preloadFieldBytes(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_159.bin'))), 159).resident, true);
  // New Game's tutorial intro (block 1010: op195 SetSwitchEvent(1013,1) +
  // op72 ChangeMap(1,-1) @0x14a40c —the record/EpiGoal lane's payload stands
  // in by name: the slot writer @0x176424 reads a runtime goal table).
  loop.startBlock(1010);
  let d = await driveEarned(loop);
  assert.equal(d.r.status, 'seam', 'the walk reaches a verdict park');
  assert.equal(d.r.refusal.name, 'seam:wait:qte', JSON.stringify(d.r.refusal));
  assert.deepEqual(loop.crossState().path, ['map-first:2000'],
    'Map::ShowField -> RunMapFirstScript slot -1 -> RunEventScript(0,0) @0x177a74 fires the ARMED RECORD BAND 2000 —hub block 2000 has no op3 caller (probe over all 367 chunks), this is its only offline lane');
  // NO AUTO-WIN (trap #4) — P6-QT: the tab budget is a FRAME TIMEOUT (Base::__ResultCheck
  // @0x1f76b4 counts +0xc in the CURRENT state only, @0x1f8212-0x1f8224): idleness does not
  // hold the seam forever, it LOSES the tab at frame 11 + 50 + 22 (appear, window, fail
  // animation) and the retry script re-arms it — it never WINS. (Idle is checked on its own
  // loop so the walk below still meets the first, untouched quick-time.)
  {
    const idle = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
    idle.loadDefOffset(2000, false);
    idle.startBlock(2006);
    const di = await driveEarned(idle);
    assert.equal(di.r.refusal.name, 'seam:wait:qte');
    for (let i = 0; i < 120; i += 1) idle.tick();
    assert.equal(idle.verdictState().qte, null, 'the idle tab timed out and released (Update @0x1ffa1c fired the LOSE script)');
    assert.equal(idle.crossState().path.at(-1), 'verdict:qte:2008', 'idleness LOSES (8+2000=2008), it never wins (no verdict:qte:2007)');
    assert.ok(!idle.crossState().path.includes('verdict:qte:2007'));
    const di2 = await driveEarned(idle); // the retry text, then op3 2103 re-arms
    assert.equal(di2.r.refusal.name, 'seam:wait:qte', 'the retry script re-arms the quick-time: nothing was won');
  }
  const v = loop.verdictState();
  assert.ok(v.qte && v.qte.kind === 'tab', 'the op141 Play_Tab model is live (block 2103, reached through 2006, the FIRST quick-time a player must earn)');
  assert.equal(v.qte.spec.win, 7, '[QTE+4] win script u16@16 (@0x1a9dbc) —RELATIVE (RunEventScript(id,0) @0x1a9bd4 adds the band)');
  assert.equal(v.qte.spec.lose, 8, '[QTE+8] lose script u16@18 (@0x1a9dbe)');
  assert.equal(v.qte.spec.budget, 50, 'Play_Tab budget = u32@8 (THEATER @0x199b1e; Base::C1 +8 @0x1f8844): 50 FRAMES of the current window');
  assert.deepEqual([v.qte.spec.x, v.qte.spec.y], [50, 50], 'x%/y% = s16@12/s16@14 (@0x199b30-0x199b42): the ring sits at 50%,50% of the 1280x768 view = (640,384)');
  const widget = tickToRing(loop);
  assert.equal(widget.set, 29, 'the ring rides sprite set 29 (QTEElementTab::__GetBaseSpriteInfo @0x1f77bc) on the 80% dim (@0x1ff9de-@0x1ffa00)');
  assert.deepEqual([widget.x, widget.y, widget.radius], [640, 384, 75], 'centre trunc(x%*W/100), trunc(y%*H/100) @0x1f8c32-@0x1f8c52; radius 0x4b @0x1f8148');
  // THE EARNED PRESS: one real tap at the ring the model itself reports, after its
  // APPEAR animation — inside by (dx^2+dy^2)<=75^2 (__CollisionCheck @0x1f76cc); never invented.
  loop.qteTouch('press', widget.x, widget.y);
  assert.equal(tickToRelease(loop), 27, 'the press is judged on the 1st frame after it (BeenTouchDown is a per-frame flag @0x27b844); the Success phase then runs its 25 cuts and is noticed one frame later (Base::__UpdateProc_Success @0x1f7cf4, Draw advance @0x1f7c16) = 1 + 26 frames');
  d = await driveEarned(loop);
  assert.deepEqual(loop.crossState().path,
    ['map-first:2000', 'verdict:qte:2007', 'map-first:2100', 'map-first:2101'],
    'win fires 7+2000=2007; 2007 op3-calls 2009; 2009 op73 ChangeMap(159)+lock(2100) crosses (locked: ShowField skips the record arm @0x177ac4); 2100 op74(2000)+op73 ChangeMap(1) arms 2101; 2101 op74(2000)+op195(1)+autosave ends');
  assert.equal(d.r.status, 'done', 'THE CHAPTER CONTINUES PAST THE FIRST QUICK-TIME and drains to done');
  assert.equal(loop.block, 2101);
  assert.ok(d.taps >= 40, `the drive answered >=40 real dialogue taps (${d.taps})`);
  assert.ok(d.lines >= 40, `>=40 real Hangul lines published (${d.lines})`);
  // [P6-C04] 380 story frames: map 159 is resident, so the locked cross fires on its first tick (was: + the 600-frame hold and the stale leg).
  // [p6-VD] 220 -> 356 story frames (956 with the hold), by the waits this
  // drive crosses: 5 op121 waits of 1 s (operand = SECONDS, SetDelayT
  // @0x1b061c x1000) now take 31 polls of the 33 ms clock instead of 1
  // (+5 x 30 = +150), and 14 op120 waits release at their N-th poll, not
  // the N+1-th (ProcDelayFrm @0x1b0774: -14): 220 + 150 - 14 = 356.
  // [p6-FAN] gap 5: +24 = the 4 cover parks (blocks 2007 x2, 2100 x2) now hold
  // until the pre-step @0x19881a poll releases (28 cover-wait ticks over
  // segs 2/10 + 13/1 + 3/1 + 11/8) instead of releasing same-tick (4): 28-4.
  // [p6-INT6] merge: composed 356 + 24 = 380 (VD ticks + FAN cover holds; verified by run below).
  assert.equal(d.frames, 380, `the whole front story ran in ${d.frames} frames (no ShowField hold: every target record is resident)`);
  assert.equal(loop.crossState().staleFires, 0, 'no record-less fire: the locked 159 cross shows map 159 and fires 2100');
  assert.equal(b.gameSwitch.getSwitchEvent(1013), 1, 'the tutorial bit rode the walk');
  assert.equal(b.gameSwitch.getSwitchEvent(1), 1, '2101 set the arrival bit through the drive (op195 @0x150a08 -> the GS event table)');
  assert.equal(loop.verdictState().qte, null, 'the released model is gone (destroy-after-run @0x1a9bd8)');
  // THE FIELD TAPS PLAY ON (collision fire @0x1aca80: uid 2 -> 20 + band 2000):
  const t = loop.fieldTap({ objectId: 2 });
  assert.deepEqual({ fired: t.fired, scriptNo: t.scriptNo }, { fired: 2020, scriptNo: 20 });
  d = await driveEarned(loop);
  assert.equal(d.r.status, 'done', 'the 2020 scene plays out (2021 text -> bit 500 -> op3 2010 -> 2011/2012 autosave)');
  assert.equal(b.gameSwitch.getSwitchEvent(500), 1, 'the tapped scene wrote its event bit through the real op195 lane');
  // With BOTH bits set, the hub's If leg (checked first) now plays the ARRIVAL beat 2001:
  const mf = loop.mapFirstScript();
  assert.equal(mf.fired, 2000, 'the id-0 band leg again (@0x177a70 movs r1,#0)');
  d = await driveEarned(loop);
  assert.equal(d.r.status, 'done');
});

test('play: [p6-AC/QT] a press OUTSIDE the ring never wins and costs NOTHING; the op141 budget is a FRAME TIMEOUT (THEATER @0x1f76b4): the LOSE script fires 2008, 2103 RE-ARMS fresh, and the next INSIDE press wins', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadDefOffset(2000, false); // the band the hub arms (block 2101's op74 leg)
  loop.startBlock(2006); // the QTE scene itself (caller-named —the census drives it too: '2006: seam:wait:qte')
  let d = await driveEarned(loop);
  assert.equal(d.r.refusal.name, 'seam:wait:qte');
  const ring0 = tickToRing(loop);
  // Outside presses: 40 of them (fewer than the 50-frame window, so the ring is still CURRENT
  // after the last), one per frame, none near the ring ((9000)^2 > 75^2): the device has NO
  // miss counter (Tab::__ResultCheck @0x1f8118 returns 0 when the collision test fails) —
  // they change nothing but the model's own bookkeeping.
  for (let i = 0; i < 40; i += 1) {
    loop.qteTouch('press', ring0.x + 9000, ring0.y);
    assert.equal(loop.tick().status, 'seam', `miss ${i + 1}: an outside press never wins`);
  }
  assert.equal(loop.verdictState().qte.state.outside, 40, 'the model saw 40 judged presses outside every ring');
  assert.equal(loop.verdictState().qte.verdict, 0, 'and none of them lost or won anything');
  // The budget (50 frames in the CURRENT state) runs out by itself: Base::__ResultCheck
  // @0x1f76b4 returns 2 when budget <= counter; the Fail animation (21 cuts) then runs and
  // the LOSE verdict is noticed 21+1 frames later.
  let frames = 0;
  while (loop.verdictState().qte !== null && frames < 200) { loop.tick(); frames += 1; }
  assert.equal(loop.verdictState().qte, null, 'the budget burn-out LOSE released the model');
  assert.equal(frames, (50 - 41) + 1 + 22, 'counter 41 = 1 (the ChangeState(0) frame) + the 40 frames above; the frame whose check sees 50 enters FAIL (9 more frames + that one), and the 21-cut fail phase is noticed 22 frames after it (@0x1f7d18): the timeout is the guest clock, not the presses');
  d = await driveEarned(loop);
  assert.equal(loop.crossState().path.at(-1), 'verdict:qte:2008', 'LOSE fires 8+2000=2008');
  assert.equal(d.r.refusal.name, 'seam:wait:qte', '2008 op3-calls 2103 —the quick-time RE-ARMS (nothing was won; the retry is another earned gate)');
  assert.equal(loop.verdictState().qte.state.outside, 0, 'the new Play_Tab singleton is fresh (a fresh singleton per Play_* @0x1ffbca-0x1ffbd4)');
  const w = tickToRing(loop);
  loop.qteTouch('press', w.x, w.y); // the earned press
  tickToRelease(loop);
  d = await driveEarned(loop);
  assert.ok(loop.crossState().path.includes('verdict:qte:2007'), 'then the WIN path runs 2007 on');
  assert.equal(d.r.status, 'done', 'and drains the chapter');
});

test('play: [p6-QT/QX] the finger is the parser state: a tab TAP (down + lift) leaves no pressed point, so the release quick-time that follows (3111 -> tab 3102 -> 3016 -> release 3103) never fills by itself; a finger really held across both fills it', async () => {
  // [p6-QX] re-pinned: QT's version pressed without a lift and relied on the loop wiping the held point when the tab
  // resolved. The loop now keeps `held` = the real finger (every lift reaches qteTouch; cflInputEventTUp::UpdateMask
  // @0x27b5b4 is the only clear of the pressed bit, and no element owns it), so the player's TAP is down + lift.
  const reach = async () => {
    const b = await boot();
    const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
    loop.loadDefOffset(3000, false);
    loop.startBlock(3111);
    const d0 = await driveEarned(loop);
    assert.equal(d0.r.refusal.name, 'seam:wait:qte');
    assert.equal(loop.verdictState().qte.kind, 'tab', '3111 op3-calls 3102: the op141 tab (x 50%, y 60% = 640,460)');
    const ring = tickToRing(loop);
    assert.deepEqual([ring.x, ring.y], [640, 460]);
    return { loop, ring };
  };
  const toRelease = async (loop) => {
    const d = await driveEarned(loop); // the verdict chase, 3016's dialogue, then op3 3103 = op136 Play_Release
    assert.ok(loop.crossState().path.includes('verdict:qte:3016'), 'the WIN branch (op141 win operand 16) ran');
    assert.equal(d.r.refusal.name, 'seam:wait:qte');
    assert.equal(loop.verdictState().qte.kind, 'release');
    await loop.qteWidgets;
  };
  // (a) a TAP: down, then the lift — the ring reads the down edge; the lift clears the pressed bit.
  const tap = await reach();
  tap.loop.qteTouch('press', tap.ring.x, tap.ring.y);
  tap.loop.qteTouch('release', tap.ring.x, tap.ring.y);
  tickToRelease(tap.loop);
  await toRelease(tap.loop);
  // (640,460) is INSIDE the release circle (centre 640,384, r 144): were it still pressed, every frame would fill.
  for (let i = 0; i < 300 && tap.loop.verdictState().qte; i += 1) tap.loop.tick();
  assert.equal(tap.loop.verdictState().qte, null, 'the release resolved within 300 frames');
  await driveEarned(tap.loop); // the verdict chase (the band lane fires on the next tick)
  assert.ok(!tap.loop.crossState().path.includes('verdict:qte:3018'), 'no stale touch won the release (WIN 18 + band 3000)');
  assert.ok(tap.loop.crossState().path.includes('verdict:qte:3019'), 'left alone, the release TIMES OUT into its LOSE script 19 (THEATER Timer @0x1f7e68) — nothing won by itself (trap #4)');
  // (b) the SAME finger kept down from the ring into the release: IsTouchPressed is still true (the pressed bit
  // outlives every element), so the release fills under it — the player's real hold, judged per frame.
  const hold = await reach();
  hold.loop.qteTouch('press', hold.ring.x, hold.ring.y);
  tickToRelease(hold.loop);
  await toRelease(hold.loop);
  for (let i = 0; i < 300 && hold.loop.verdictState().qte; i += 1) hold.loop.tick();
  await driveEarned(hold.loop);
  assert.ok(hold.loop.crossState().path.includes('verdict:qte:3018'), 'the held finger won the release (WIN 18 + band 3000)');
});

test('play: [p6-AC/BA] a timing QTE judges from the surface-derived window (BA-settled @0x1a7b78 —the R-§1 refusal is retired): waiting is safe (no press -> no verdict, no timeout); an out-of-window press LOSES AT ONCE (@0x1a7892); host parameters still override and an in-window press wins', async () => {
  const b = await boot();
  // (a) [p6-AS step 5] H-BA1 (AV7 COMMIT-AFTER-FIXES): the VFP/int
  // normalization @0x1a7b78 is SETTLED —the model resolves bound/step/
  // start/span from the operands + the surface-derived scale (100 on the
  // 1280x768 5:3 surface), so the stage judges WITHOUT host parameters.
  // What survives of the old refusal: idleness alone never judges.
  const idle = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  idle.startBlock(5133); // chunk 6: op137 Play_Timing(30,300,400 -> win 19, lose 120, extra 293)
  let d = await driveEarned(idle);
  assert.equal(d.r.refusal.name, 'seam:wait:qte');
  for (let i = 0; i < 300; i += 1) idle.tick(); // idle: the marker oscillates, no press lands
  assert.equal(idle.tick().status, 'seam', 'waiting is safe (press-event==1 gate @0x1a787a —no press -> return 0; AV7: 3000 idle->no verdict)');
  assert.equal(idle.verdictState().qte.verdict, 0, 'idle judges nothing, and never crashes');
  // the FIRST press after 9-cut appear: the marker sits at pos 0, OUTSIDE the
  // surface-derived window — enters fail ResultCommon hold and releases after 30 frames.
  const fresh = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  fresh.startBlock(5133);
  d = await driveEarned(fresh);
  assert.equal(d.r.refusal.name, 'seam:wait:qte');
  assert.equal(fresh.verdictState().qte.state.appearCut, 1, 'PG6-30: initial appear park is at cut 1');
  fresh.qteTouch('press', 640, 384);
  assert.equal(fresh.verdictState().qte.state.appearCut, 1, 'PG6-30: press during appear is ignored without advancing appearCut');
  fresh.tick();
  assert.equal(fresh.verdictState().qte.state.appearCut, 2, 'PG6-30: regular tick advances appear to cut 2');
  while (fresh.verdictState().qte.state.phase === 0) fresh.tick();
  assert.equal(fresh.verdictState().qte.state.inWindow, false, 'pos 0 starts outside the surface-derived window');
  fresh.qteTouch('press', 640, 384);
  assert.equal(fresh.verdictState().qte.state.phase, 3, 'outside press enters 30f fail ResultCommon hold');
  for (let i = 0; i < ROP6_QTE_TIMING.resultHold; i += 1) fresh.tick();
  assert.equal(fresh.verdictState().qte, null, 'outside press releases after 30f ResultCommon hold');
  d = await driveEarned(fresh);
  assert.equal(fresh.crossState().path.at(-1), 'verdict:qte:120', 'the LOSE script (u32@20 = 120) fired through the band lane');
  // (b) HOST params (bounds/step/start/span numbers the device computes from
  // the refused VFP lane): the marker oscillates pos += dir*step (@0x1a77b6);
  // window [start, start+span] @0x1a77d0-@0x1a7820; ResultCheck runs FIRST
  // every frame (@0x1a7864) —press before the marker is in the window:
  const geom = { bound: 300, step: 30, start: 100, span: 40 };
  const loopB = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, qteGeomFor: (s) => (s.kind === 'timing' ? geom : {}) });
  loopB.startBlock(5133);
  await driveEarned(loopB);
  while (loopB.verdictState().qte.state.phase === 0) loopB.tick();
  loopB.qteTouch('press', 640, 384); // first Current frame: pos 0 < 100 —OUTSIDE
  for (let i = 0; i < ROP6_QTE_TIMING.resultHold; i += 1) loopB.tick();
  assert.equal(loopB.verdictState().qte, null, 'the outside press loses after 30f ResultCommon hold');
  d = await driveEarned(loopB);
  assert.equal(loopB.crossState().path.at(-1), 'verdict:qte:120', 'the LOSE script (u32@20 = 120) fired through the band lane');
  void d;
  const loopC = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, qteGeomFor: (s) => (s.kind === 'timing' ? geom : {}) });
  loopC.startBlock(5133);
  await driveEarned(loopC);
  for (let i = 0; i < 60 && !loopC.verdictState().qte.state.inWindow; i += 1) loopC.tick();
  assert.equal(loopC.verdictState().qte.state.inWindow, true, 'the marker reached [100,140] by its own oscillation');
  loopC.qteTouch('press', 640, 384);
  for (let i = 0; i < ROP6_QTE_TIMING.resultHold - 1; i += 1) loopC.tick();
  assert.equal(loopC.verdictState().qte.state.phase, 2, 'ResultCommon holds win for 30 frames');
  loopC.tick();
  assert.equal(loopC.verdictState().qte, null, 'the in-window press won after 30f ResultCommon hold');
  const evs = loopC.tick(); // chase lane
  void evs;
  assert.equal(loopC.crossState().path.at(-1), 'verdict:qte:19', 'WIN fires the u32@16 script 19 (@0x1a9c58 store shape)');
});

test('play: [p6-INT5] a timing-press edge from BEFORE the model is born is never judged: pressed on the birth tick itself (A) and pressed-then-idle (B) both leave verdict 0 through a 15-tick rest and a lift', async () => {
  // The browser case rop6-qx-timing-down-before-arm stages this with two
  // fingers; here it is deterministic (no wall-clock race): the press is fed
  // while verdictState().qte is null and the birth tick is the next tick.
  const b = await boot();
  const birthWith = async (pressEachTick) => {
    const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
    loop.startBlock(5133); // chunk 6: op137 Play_Timing(30,300,400 -> win 19, lose 120, extra 293)
    if (!pressEachTick) loop.qteTouch('press', 300, 600); // B: one early edge, then idle ticks consume it (or not)
    let first = null;
    for (let i = 0; i < 20000 && !first; i += 1) {
      if (pressEachTick) loop.qteTouch('press', 300, 600); // A: the last press is pending AT the birth tick
      const r = loop.tick();
      const waits = r.waits || [];
      if (waits.includes('text')) loop.advanceText();
      else if (waits.includes('choice')) loop.answerChoice(0);
      else if (waits.includes('itempop')) loop.closePopup();
      else if (waits.includes('printpopup')) loop.resolvePrintPopup();
      const q = loop.verdictState().qte;
      if (q) first = { kind: q.kind, verdict: q.verdict };
      if (r.status === 'done' || r.status === 'refused' || r.status === 'seam') break;
    }
    return { loop, first };
  };
  for (const pressEachTick of [true, false]) {
    const tag = pressEachTick ? 'A (pending at birth)' : 'B (early, then idle)';
    const { loop, first } = await birthWith(pressEachTick);
    assert.ok(first, `${tag}: the timing model was born (tail ${loop.crossState().path.at(-1)})`);
    assert.equal(first.kind, 'timing', `${tag}: born as timing`);
    assert.equal(first.verdict, 0, `${tag}: the pre-birth edge judged nothing`);
    for (let i = 0; i < 15; i += 1) loop.tick(); // the browser case rests ~15 guest ticks
    assert.equal(loop.verdictState().qte && loop.verdictState().qte.verdict, 0, `${tag}: a resting finger judges nothing`);
    loop.qteTouch('release', 0, 0); // its lift
    loop.tick();
    const q = loop.verdictState().qte;
    assert.ok(q && q.verdict === 0, `${tag}: the lift judges nothing (no THEATER quick-time reads BeenTouchUp)`);
  }
});

test('play: [p6-AS step 6] retract —8351 fresh STOPS as talent-fresh-hold (device-true deadlock); armed via 8360 it drains and the press fires modelessly', async () => {
  // block 8351 (chunk 9: op129/op95, op142 StartTalent(17088, beat 1, 1, 354,
  // 360), op3 8360): the step-5 rescue is DISPROVEN (AO-play4 step 6), so the
  // fresh op142 STOPS —the op3 never runs, the scene never drains (fresh belt
  // Q1 deadlocks ON DEVICE, BB §8). The stop is named, instant, press-proof.
  const b = await boot();
  const fresh = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  fresh.startBlock(8351);
  const df = await driveEarned(fresh);
  assert.equal(df.r.status, 'refused', '8351 fresh stops (no rescue: the device holds at op142)');
  assert.equal(df.r.refusal.kind, 'talent', 'named talent stop (loop shape, whichever mirror caught it)');
  assert.equal(df.r.refusal.name, 'talent-fresh-hold', 'the stop carries its name');
  assert.ok(df.frames < 50, `the stop lands at once (${df.frames} frames —a spin would exhaust the 20000 cap)`);
  assert.equal(fresh.talentShadow(), 0, 'no op145 ran: the shadow stays fresh-0 (StartTalent sets NO state)');
  const tf = fresh.verdictState().talent;
  assert.ok(tf, 'the machine exists (the op142 event routed before the gate)');
  assert.equal(tf.beat, 1, 'heartbeat level = the op142 a1 operand (SetHeartBeat @0x15cde0)');
  assert.equal(fresh.talentPress(0).status, 'ignored', 'a press with shadow <= 4 is IGNORED (@0x15b39e gate) —nothing releases the hold');
  // Armed via 8360 (the REAL op145 block: SetSelect 361/362/363 + shadow 7),
  // 8351's op142 releases (ProcessStart reads 7 > 4), the op3 reaches 8360,
  // the scene drains —and the press fires modelessly (BB §2).
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.startBlock(8360);
  const da = await driveEarned(loop);
  assert.equal(da.r.status, 'done', '8360 arms the triple + shadow 7 with NO press (SetSelect parks talk motion)');
  assert.equal(loop.talentShadow(), 7, 'op145 ran SetState(7) @0x15c7cc');
  loop.startBlock(8351);
  const d = await driveEarned(loop);
  assert.equal(d.r.status, 'done', '8351 drains on a stale panel with NO press and NO seam (the parks are talk motion now, not verdicts)');
  assert.equal(loop.talentShadow(), 7, 'the op3 re-ran 8360 op145 (SetState(7) again)');
  const t = loop.verdictState().talent;
  assert.ok(t, 'op142 armed the talent model');
  assert.equal(t.beat, 1, 'heartbeat level = the op142 a1 operand (SetHeartBeat @0x15cde0, cmp #4 @0x15a5a6)');
  assert.ok(t.plan.some((o) => o.op === 'sprite' && o.set === 155), 'the set-155 heartbeat rides the plan (@0x15a5b4-@0x15a5ca)');
  assert.deepEqual(loop.crossState().path, [], 'no script-relative cross fired (the op3 is an internal jump; nothing was pressed yet)');
  // the press fires MODELESSLY (BB §2: press -> sprite-end -> NetCB(0x31) ->
  // QuitSelectState -> triple[answer]) —it answers no park.
  const r = loop.talentPress(0); // TRUE/참 —_sgYesBut__OnAction -> SelectTrueLieBut(0) @0x15b45d
  assert.equal(r.status, 'answered', 'the panel-open press answers');
  assert.equal(r.scp, 361, 'TRUE fires the op145 REAL operand 361 (QuitSelectState runs triple[answer]; +0x38 slot)');
  assert.equal(loop.talentShadow(), 5, 'the fire moved the shadow to 5 (SetState(5) @0x15bcc6)');
  assert.equal(loop.talentPress(1).status, 'already-answered', 'the once-guard is per-question (this question already fired)');
  await driveEarned(loop); // the loop chases the modeless fire on its next ticks
  assert.equal(loop.crossState().path.at(-1), 'verdict:talent:361', 'the modeless fire chased through the band lane (RunEventScript(id,0) @0x15bcc0; 361 unships so the tail is exact)');
});

test('play: [p6-AS step 6] retract —synthetic armed order (op145-then-142): a stale shadow releases; op142 alone stops as talent-fresh-hold; panel-closed presses are ignored', async () => {
  // The armed path: op145 bytes are REAL (block 8360's shipped SetSelect:
  // panel 1, s2 9, true 361, lie 362, third 363); the ORDERING is synthetic —  // the probe over all 39,618 blocks found ZERO shipping 145-before-142 in
  // one block, so the loop wiring for a stale panel can only be pinned over a
  // constructed walk. The session's synthetic chunk map follows
  // tests/rop6-vm.test.js's proven synth shape.
  const b = await boot();
  const armed = createRoP6PlayLoop({ boot: await syntheticBoot(armedTalentBytes()), tables: b.tables, surface: SURFACE });
  armed.startBlock(1000);
  const d = await driveEarned(armed);
  assert.equal(d.r.status, 'done', 'the synthetic block drains with NO press and NO seam');
  assert.equal(armed.talentShadow(), 7, 'op145 ran SetState(7) @0x15c7cc (shadow 7 > 4: plain ProcessStart motion release, no rescue exists anymore)');
  const tA = armed.verdictState().talent;
  assert.ok(tA && tA.plan, 'model live with the armed machine (the pending op145 flushed at op142)');
  const rL = armed.talentPress(1); // LIE/거짓 -> GetSelectScpNum(1) = the +0x3c leg @0x15a5f8
  assert.equal(rL.status, 'answered', 'the panel-open press answers');
  assert.equal(rL.scp, 362, 'the lie script is the op145 REAL operand 362 (@0x15c796 store [form+0x3c])');
  await driveEarned(armed); // the loop chases the modeless fire on its next ticks
  assert.equal(armed.crossState().path.at(-1), 'verdict:talent:362', 'the modeless fire chased through the band lane (band 0 standalone; 362 unships so the tail is exact)');
  // op142 ALONE (no op145 yet) STOPS as talent-fresh-hold ([p6-AS step 6]
  // retract: the rescue is disproven —the lone StartTalent deadlocks on
  // device, BB §8). The stop is named, instant, and panel-CLOSED presses are
  // IGNORED (the @0x15b39e gate) —the press never reaches the machine.
  const sb2 = await syntheticBoot([armedTalentBytes()[1], synthCmdP(2, 0, [])]);
  const closed = createRoP6PlayLoop({ boot: sb2, tables: b.tables, surface: SURFACE });
  closed.startBlock(1000);
  const dc = await driveEarned(closed);
  assert.equal(dc.r.status, 'refused', 'op142 alone stops (no rescue)');
  assert.equal(dc.r.refusal.name, 'talent-fresh-hold', 'the stop carries its name');
  assert.ok(dc.frames < 50, `the stop lands at once (${dc.frames} frames)`);
  assert.equal(closed.talentShadow(), 0, 'no op145 ran: the shadow stays fresh-0 (StartTalent sets NO state)');
  assert.ok(closed.verdictState().talent !== null, 'the machine exists (the panel is just closed)');
  const ign = closed.talentPress(0);
  assert.equal(ign.status, 'ignored', 'a press with shadow <= 4 is IGNORED (timer-panel bit15 gate @0x15b39e-@0x15b3a0)');
  assert.equal(ign.shadow, 0, 'the ignored press moves nothing');
});

test('play: [p6-AS step 6] retract —the talent machine PERSISTS across startBlock (model + triple + shadow + finger; only op145 overwrites)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.startBlock(8360); // arm first: 8351 fresh STOPS now (retract), so the persistence walk opens on the REAL op145 block
  await driveEarned(loop);
  loop.startBlock(8351);
  await driveEarned(loop);
  loop.talentPress(0); // shadow 5, model resolved
  assert.equal(loop.talentShadow(), 5, 'precondition: the fire moved the shadow to 5');
  // a host-named scene must NOT drop the machine (device: EventTalent +
  // form are process-persistent; StartTalent clears nothing —BB §1).
  loop.startBlock(2009);
  assert.ok(loop.verdictState().talent !== null, 'the model survives the scene change');
  assert.equal(loop.verdictState().talent.shadow, 5, 'the shadow survives (additive verdictState field)');
  assert.equal(loop.talentShadow(), 5, 'the loop shadow getter agrees');
  assert.deepEqual(loop.talentFinger(), { talentStage: 7, talentPair: 1 }, 'the finger inputs persist with the machine (the step-3 scene clear is retired; 8360 op145[1,0,9,...] pair bit 1)');
  // the triple survives too —proven behaviorally: the resolved once-guard
  // holds (this question already fired), and a fresh op145 re-arms it.
  assert.equal(loop.talentPress(0).status, 'already-answered', 'the resolved guard persists with the model');
});

test('play: [p6-BB] H-BB3 —a stale-held op142 stops BY NAME (talent-stale-hold), never spins (defensive-only: unreachable in shipped walks)', async () => {
  // synthetic order, no shipped witness: op152 runs FIRST (fresh model via
  // ensureTalentModel + shadow 0), so the LATER op142 reads a stale shadow
  // (model exists, shadow 0 <= 4) —the device holds (ProcessStart @0x15a68c).
  const op142 = [0xC0, 0x42, 0, 0, 1, 0, 1, 0, 0x62, 0x01, 0, 0, 0x68, 0x01, 0, 0]; // 8351's StartTalent bytes (same as armedTalentBytes)
  const b = await boot();
  const sb = await syntheticBoot([synthCmdP(152, 0, []), synthCmdP(142, 16, op142), synthCmdP(2, 0, [])]);
  const loop = createRoP6PlayLoop({ boot: sb, tables: b.tables, surface: SURFACE });
  loop.startBlock(1000);
  const d = await driveEarned(loop);
  assert.equal(d.r.status, 'refused', 'the stale hold stops the block (never spins)');
  assert.equal(d.r.refusal.kind, 'talent', 'named talent stop');
  assert.equal(d.r.refusal.name, 'talent-stale-hold', 'the stop carries its name');
  assert.ok(d.frames < 50, `the stop lands at once (${d.frames} frames —a spin would exhaust the 20000 cap)`);
  // [p6-AS step 6] the session refuses first (same mirror); the loop backstop
  // agrees —either way the stop is named talent-stale-hold, never a spin.
});

test('play: [p6-BB] H-BB2 —the armed (Event+4, Event+8) pair persists across startEpisode (device-true: the writer set is closed)', async () => {
  // [p6-BB] H-BB2: (Event+4,Event+8) persist across startEpisode in strict-original (ROP6-B03).
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, patchPolicy: STRICT_ORIGINAL_ROP6_POLICY });
  // arm via 2100's REAL shipped op73 (@0x14a3f8: offset 2101, lock 1) —the
  // identical writer to the sketch's 68002 op73 (68002's belt loop would not
  // settle per BB §4b, and 2100's arm-behind-text is the proven pattern).
  // Its 2101 cross may chase first —the arm is what matters (2101's op74
  // unlock runs LATER, so the lock is observable at the cross tick).
  loop.startBlock(2100);
  let armed = false;
  for (let i = 0; i < 200; i += 1) {
    const st = loop.tick();
    const waits = st.waits || [];
    if (waits.includes('text')) loop.advanceText();
    else if (waits.includes('choice')) loop.answerChoice(0);
    const dd = loop.defOffsetState();
    if (dd.defLocked && dd.defOffset === 2101) { armed = true; break; }
    if (st.status !== 'running' && st.status !== 'cross') break;
  }
  assert.ok(armed, "2100's shipped op73 armed (2101, locked) —no hook armed it");
  const se = loop.startEpisode({ epiNum: 0, goalIdx: 0 });
  assert.ok(!se.refusal, `startEpisode arms (got ${se.refusal})`);
  const d2 = loop.defOffsetState();
  assert.equal(d2.defLocked, true, 'H-BB2: Event+8 (the lock bit) persists across startEpisode (device-true: writer set closed —SetScriptOffset only)');
  assert.equal(d2.defOffset, 2101, 'H-BB2: Event+4 (the armed offset) persists across startEpisode');
});

test('play: [p6-AJ/AW step b] the KEYPAD judges the REAL bank key (AB §3: 1087 -> "1189"): wrong ENTER LOSES after 71 ticks, the earned entry wins 25, cancel loses 26 —the refusal is retired, the census still parks', async () => {
  const b = await boot();
  // LOSE path first: a wrong ENTER now LOSES (compare loop @0x1ff1d8-@0x1ff1e8;
  // mismatch -> mode 2 -> LOSE script after 71 ticks @0x1ff216) — the round-9
  // "wrong digits hold" expectation is RETIRED (AW §9.9 hunk).
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadDefOffset(0, false);
  loop.startBlock(9400); // chunk 10: op228 Create keypad (u32@8 = 1087 -> stream[bank+1087] = "1189"; win 25, lose 26)
  let d = await driveEarned(loop);
  assert.equal(d.r.refusal.name, 'seam:wait:minigame', 'the minigame verdict stops the block by name');
  const m = loop.verdictState().minigame;
  assert.ok(m && m.game === 'keypad');
  assert.ok(!m.refused, '[p6-AJ] the model is no longer refused: the park event carries keyText from the VM (the @0x14b874 GetText leg)');
  for (let i = 0; i < 300; i += 1) assert.equal(loop.tick().status, 'seam', '300 idle frames win nothing');
  loop.minigameInput('tick');
  loop.minigameInput('tick'); // 2-tick keypad intro (mode 3 -> 0) before input is accepted
  loop.minigameInput('digit', 1);
  loop.minigameInput('digit', 0);
  loop.minigameInput('digit', 8);
  loop.minigameInput('digit', 7);
  loop.minigameInput('enter');
  for (let i = 0; i < 70; i += 1) loop.minigameInput('tick');
  assert.ok(loop.verdictState().minigame, '70 ticks in, the lose pause+outro has not fired yet (60 @0x1ff26a + 11 @0x1ff2c0)');
  loop.minigameInput('tick');
  assert.equal(loop.verdictState().minigame, null, 'the 71st tick fired the LOSE script (FireScript @0x1ff2b2, SetDead @0x1ff2ba)');
  d = await driveEarned(loop);
  assert.equal(loop.crossState().path.at(-1), 'verdict:minigame:26', 'the LOSE script 26 + band fired through the band lane');
  assert.ok(['done', 'refused'].includes(d.r.status), 'a missing target is the engine silent miss —named, never a hang');
  // Fresh loop: the earned entry wins. Nothing auto-ticks (AW §9.8), so the
  // test pumps the 2 intro ticks + all 71 ENTER-to-fire ticks through the player hand.
  const loop2 = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop2.loadDefOffset(0, false);
  loop2.startBlock(9400);
  await driveEarned(loop2, { max: 400 });
  assert.equal(loop2.verdictState().minigame.game, 'keypad');
  loop2.minigameInput('tick');
  loop2.minigameInput('tick');
  loop2.minigameInput('digit', 1);
  loop2.minigameInput('digit', 1);
  loop2.minigameInput('digit', 8);
  loop2.minigameInput('digit', 9);
  loop2.minigameInput('enter');
  for (let i = 0; i < 71; i += 1) loop2.minigameInput('tick');
  assert.equal(loop2.verdictState().minigame, null, 'the real key released the model after 71 ticks (panel OnDraw @0x1a9836 / T FireScript @0x1ff2b2)');
  const d2 = await driveEarned(loop2);
  assert.equal(loop2.crossState().path.at(-1), 'verdict:minigame:25', 'the WIN script 25 + band fired through the band lane');
  assert.ok(['done', 'refused', 'seam'].includes(d2.r.status), 'the win path continues or stops BY NAME');
  // Fresh loop: cancel still loses (the lane that never needed the key) —
  // after the 2-tick intro, cancel jumps straight to the 11-tick outro (@0x1ff170 -> mode 4).
  const loop3 = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop3.loadDefOffset(0, false);
  loop3.startBlock(9400);
  await driveEarned(loop3, { max: 400 });
  assert.equal(loop3.verdictState().minigame.game, 'keypad');
  loop3.minigameInput('tick');
  loop3.minigameInput('tick');
  loop3.minigameInput('cancel'); // m_sgCancelBtn__OnAction @0x1a9694 / T @0x1ff170: +0x1bc -> +0x1c0 pending
  for (let i = 0; i < 11; i += 1) loop3.minigameInput('tick');
  assert.equal(loop3.verdictState().minigame, null, 'cancel released the model after 11 outro ticks');
  const d3 = await driveEarned(loop3);
  assert.equal(loop3.crossState().path.at(-1), 'verdict:minigame:26', 'RunEventScript(26, 0) @0x1a9836 chased through the band lane (the panel OnDraw leg)');
  assert.ok(['done', 'refused'].includes(d3.r.status), 'a missing target is the engine silent miss —named, never a hang');
});

test('play: [p6-AC] the SCRATCH game completes only by earned rubbing: one stroke holds, 80% tile-average wins (raster @T 0x1f92d8, vcmpe 80.0f @T 0x1f98f2; P6-C24)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadDefOffset(0, false);
  loop.startBlock(178301); // chunk 149: op227 Create scratch (win 302, lose 303)
  let d = await driveEarned(loop);
  assert.equal(d.r.refusal.name, 'seam:wait:minigame');
  loop.minigameInput('scratchPress', 50, 50); // [p6-C24] one 200px stroke over tile 0: 22.8% avg, nowhere near 80%
  loop.minigameInput('scratchMove', 50, 250);
  assert.equal(loop.tick().status, 'seam', 'one brush stroke never completes the game');
  for (const x0 of [0, 448]) { // rub both FG tiles full: the tile AVERAGE crosses 80.0 (@T 0x1f98fa)
    for (let y = -10; y <= 310; y += 35) {
      loop.minigameInput('scratchPress', x0 - 20, y);
      loop.minigameInput('scratchMove', x0 + 120, y);
    }
  }
  assert.equal(loop.verdictState().minigame, null, 'the 80% completion released the model');
  d = await driveEarned(loop);
  assert.equal(loop.crossState().path.at(-1), 'verdict:minigame:302', 'the WIN script (u16@12 = 302) fired through the band lane');
});

test('play: [p6-AC] refusal surface: no models live, no field loaded -> named refusals, never a throw', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  assert.deepEqual(loop.qteTouch('press', 1, 1), { status: 'no-qte' });
  assert.deepEqual(loop.talentPress(1), { status: 'no-talent' });
  assert.deepEqual(loop.minigameInput('enter'), { status: 'no-minigame' });
  assert.match(loop.fieldTap({ objectId: 1 }).refusal, /^rop6-field-tap-no-field/);
  assert.match(loop.mapFirstScript().refusal, /^rop6-map-first-no-field/);
  assert.match(loop.fieldTap({ objectId: 'x' }).refusal, /^rop6-field-tap-bad-object/);
  assert.match(loop.loadFieldBytes(new Uint8Array([1, 2, 3, 4]), 1).refusal, /^rop6-field-record-invalid/, 'a malformed blob NAMES, never throws');
  assert.match(loop.loadFieldBytes('nope', 1).refusal, /^rop6-field-bytes-required/);
});

// ---------------------------------------------------------------------------
// [p6-AJ] THE SOUND ACTION, THE HUB GATE, THE EPIGOAL ARM, THE CHAPTER CLEAR
// ---------------------------------------------------------------------------

test('play: [p6-AJ] the sound band rides the loop as byte-built actions and the host onSound hears them IN ORDER (AA §6 hunks applied)', async () => {
  const b = await boot();
  const heard = [];
  const loop = createRoP6PlayLoop({
    boot: b, tables: b.tables, surface: SURFACE,
    audio: { onSound: (a) => { heard.push(a); return { ok: true }; } },
  });
  loop.startBlock(2009); // the chapter's first music is op93 @stream+1096 -> s472 (AA §3)
  for (let i = 0; i < 4000; i += 1) {
    const r = loop.tick();
    if (r.status === 'done' || r.status === 'refused' || r.status === 'seam') break;
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
  }
  const plays = heard.filter((a) => a && a.k === 'EvtPlaySound');
  assert.ok(plays.length >= 2, `the band emitted plays (${plays.length})`);
  assert.equal(plays[0].bus, 1);
  assert.equal(plays[0].id, 255, 'the first FX is s255 (AA §5: plays[0]=FX s255 one command before the BGM)');
  assert.equal(plays[1].bus, 0);
  assert.equal(plays[1].id, 472, 'THE FIRST CHAPTER MUSIC rides as op93 id 472 (s472.mp3 —AA §3)');
  assert.equal(plays[1].loop, 255, 'loop operand 255 = BGM loop');
  assert.equal(plays[1].target, 100, 'target volume u8@14 = 100 —read from the RAW bytes, NOT cmdArgsOut');
  assert.equal(heard.some((a) => a && a.k === 'EvtChangeVol'), true, 'the fade lane rides too (op94/96/98)');
  // with NO audio host the same emits ride uncaught —tick never throws.
  const loop2 = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop2.startBlock(2009);
  let frames = 0;
  for (let i = 0; i < 600; i += 1) { loop2.tick(); frames += 1; if ((loop2.waits() || []).includes('text')) loop2.advanceText(); }
  assert.equal(frames, 600, '600 frames, no audio host, no throw');
});

test('play: [p6-AJ] THE HUB GATE —ChangeMap arms the one-shot byte once per scene, and an ExitEvent arm VOIDS the field re-show (real closing block 30006, exitArm 4)', async () => {
  const b = await boot();
  // (a) the tutorial: op72 arms 1 (@0x15f30c), ONE fire is owed, and it is
  // consumed exactly once (@0x165102 strb 0) —after that the byte is 0.
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadDefOffset(0, false);
  loop.startBlock(1010);
  let r = null;
  for (let i = 0; i < 400; i += 1) { r = loop.tick(); if (r.status === 'done' || r.status === 'refused') break; }
  assert.equal(r.status, 'done');
  assert.deepEqual(loop.crossState().path, ['show-field:0'], 'exactly ONE ShowField fire (the armed offset 0 —the engine’ silent miss when nothing else is armed)');
  assert.equal(loop.ingameArm(), 0, 'the one-shot is consumed (@0x165102)');
  // (b) a real act-close: 30006 carries op189 staff + BOTH clears (op79 arms 4
  // @0x14a322, op197 arms nothing @0x14b352). The scene drains and the consumed
  // arm is 4 —SetIngameState(8), a scene-exit transition —the hub was NOT
  // re-shown (path empty).
  const loop2 = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop2.loadDefOffset(0, false);
  loop2.startBlock(30006);
  for (let i = 0; i < 6000; i += 1) {
    const s = loop2.tick();
    const w = s.waits || [];
    if (w.includes('text')) loop2.advanceText();
    else if (w.includes('choice')) loop2.answerChoice(0);
    if (['done', 'refused', 'seam'].includes(s.status)) { r = s; break; }
  }
  assert.equal(r.status, 'done', 'the closing block drains under the documented host verbs (staff/clear are motion, NOT verdicts)');
  assert.equal(loop2.crossState().exitArm, 4, 'op79’ ExitEvent(4) was the consumed arm —SetIngameState(8), never a field re-show');
  assert.equal(loop2.crossState().path.length, 0, 'ZERO crosses: the byte model plays the hub ZERO times here, exactly where the engine plays it zero');
  // (c) measured honesty (scratch/rop6-AJ/probe-old-vs-new.mjs): over ALL 39,618
  // route roots the byte model changed ZERO results —no shipped scene arms
  // ChangeMap twice inside one done-burst and none runs ChangeMap->ExitEvent in
  // one burst. The 162 hub-cycle stalls REMAIN: each cycle leg is a SEPARATE
  // scene with its own single arm —the FIELD TAP, not the byte, breaks them.
});

test('play: [p6-AJ] THE EPIGOAL TABLE —SET_16 row 0 arms Map+0x18 = 1010 and the slot leg fires it RAW (the @0x176424 lane replaces the caller-named entry)', async () => {
  const b = await boot();
  const f0 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_0.bin')));
  const f1 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_1.bin')));
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  // row geometry from the shipped sheet: 278 x 20B, word +8 = first-script.
  assert.equal(loop.epiGoalRow(0).firstScript, 1010, 'SET_16[0] word+8 = 1010 —the block the playthrough ENTERED by name is the TABLE’ value');
  assert.equal(loop.epiGoalRow(5).firstScript, 1015, 'rows 0..5 = 1010..1015 (the prologue beats)');
  assert.match(String(loop.epiGoalRow(0).text), /[\uAC00-\uD7A3]/, 'col0 is the Korean goal label (the row 0 label the game shows the player)');
  assert.match(loop.epiGoalRow(278).refusal, /SET_16 rows 0\.\.277/, 'out-of-table goalIdx refuses by name (the callee @0x176408 does NOT bound-check)');
  assert.match(loop.epiGoalRow(1.5).refusal, /rop6-epigoal-idx/, 'a non-integer goalIdx refuses');
  // the arm lane: epiNum 3 + goalIdx 0, then the ShowField moment.
  const se = loop.startEpisode({ epiNum: 3, goalIdx: 0 });
  assert.equal(se.epiNum, 3, '[GS+6] written by the @0x177842 -> @0x15079c leg');
  assert.equal(se.goal.firstScript, 1010);
  assert.match(loop.startEpisode({ epiNum: 200 }).refusal, /0xc7/, 'an epiNum beyond the guard refuses');
  assert.match(loop.mapFirstScript().refusal, /rop6-map-first-no-field/, 'without a shown field the fire refuses by name');
  assert.equal(loop.preloadFieldBytes(f0, 0).resident, true);
  assert.equal(loop.loadFieldBytes(f1, 1).loaded, true);
  const mf = loop.mapFirstScript();
  assert.equal(mf.fired, 1010, 'the slot >= 0 leg fires the armed id RAW (@0x177a42-44 RunEventScript(slot, 1)) —NOT 0+band');
  assert.equal(loop.fieldState().firstScript, -1, 'one-shot clear @0x177a4e');
  assert.match(loop.crossState().path[loop.crossState().path.length - 1], /^map-first-slot:1010$/, 'the loop chased the RAW fire through its own lane');
});

test('play: [p6-AJ] CHAPTER CLEAR writes the epi state and SAVES it (op79 -> [GS+6] -> SetEpiState(id,3,0) @0x1485b8-@0x1485bc -> Save @0x1485d2): a reload shows it cleared', async () => {
  const b = await boot();
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  // Fresh store: [GS+6] = -1 (@0x1507a0) —SetSwitchClear(-1) reads it; the
  // write refuses BY NAME (never a crash, never a corrupt bit).
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.loadDefOffset(0, false);
  loop.startBlock(30006);
  let r = null;
  for (let i = 0; i < 6000; i += 1) {
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    if (['done', 'refused', 'seam'].includes(r.status)) break;
  }
  assert.equal(r.status, 'done');
  assert.equal(loop.epiState(0), 0, 'no epi armed: the clear wrote NOTHING and refused by name (the ldrsheq [GS+6] = -1 leg)');
  // Arm the episode the way StartGame @0x177842 does, run the SAME close block:
  const loop2 = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop2.loadDefOffset(0, false);
  loop2.startEpisode({ epiNum: 0 });
  loop2.startBlock(30006);
  for (let i = 0; i < 6000; i += 1) {
    const s = loop2.tick();
    const w = s.waits || [];
    if (w.includes('text')) loop2.advanceText();
    else if (w.includes('choice')) loop2.answerChoice(0);
    if (['done', 'refused', 'seam'].includes(s.status)) { r = s; break; }
  }
  assert.equal(r.status, 'done');
  assert.equal(loop2.epiState(0), 3, 'the act-close blocks set epi 0 CLEARED through the real op79/197 lane (GetEpiState @0x152c88 reads 3)');
  // [p6-AS step 8] the clear now runs the device-true TWO-save sequence:
  // the chapter-clear autosave (SetSwitchClear's Save @0x1485d2) runs on
  // the emit, then the T34 door's Save(2,-1,-1) (@0x19a952) persists the
  // unlock — so the LATEST write is the door's, and epi 1 reads 2.
  assert.equal(loop2.lastSave.saved, true, 'SetSwitchClear calls GameUtilSave::Save ITSELF (@0x1485d2) —the loop autosaves the chapter-clear');
  assert.equal(loop2.lastSave.via, 'net-leg', 'the T34 chapter-door response Save(2,-1,-1) @0x19a952 is the latest write');
  assert.equal(loop2.epiState(1), 2, 'the T34 echo opened the next row: SetEpiState(1,2,0) @0x19a940');
  // THE RELOAD PROOF: the episode state survives the envelope.
  const { gs } = readRoP6Save(storage);
  assert.ok(gs, 'a save is on the key');
  assert.equal(gs.getEpiState(0), 3, 'a cleared chapter survives reload —the EpisodeMenu getter reads 3');
  assert.equal(gs.epiNum, 0);
  assert.equal(gs.getEpiState(1), 2, 'the opened next row survives reload too');
  assert.equal(gs.getEpiState(5), 0, 'the neighbours stay fresh');
  assert.equal(gs.getEpiState(-1), -1, 'the guard answers -1 (bhi @0x152c8c)');
  // [P6-C08] SetSwitchClear @0x198c64 then DeleteDFile(ldrsh [GS+0xa], false) @0x198cae + SetLastSaveEpiNumAndClear(0,-1,0,0) @0x198cd2
  const raw = JSON.parse(storage.getItem(`${ROP6_SAVE_NS}save`));
  assert.deepEqual(Object.keys(raw.dFiles), [], 'both clears deleted their file: d_-01 (loop, [GS+0xa] = -1) and d_000 (loop2)');
  assert.deepEqual(readRoP6SaveContinueEpis(storage), []);
  assert.deepEqual([loop.lastChapterClear.epi, loop.lastChapterClear.dName, loop.lastChapterClear.removed], [-1, 'd_-01', true]);
  assert.deepEqual([loop2.lastChapterClear.epi, loop2.lastChapterClear.dName, loop2.lastChapterClear.removed, loop2.lastChapterClear.saved], [0, 'd_000', true, true]);
  assert.equal(loop2.continueSave(), null, 'MainMenu::__Init hides Continue (beq.w @0x1e33ca on present 0)');
  assert.deepEqual(loop2.gameSwitch().getLastSaveEpiNumAndClear(), { present: 0, epi: -1, clear: 0, ts: 0 });
  const back = readRoP6Save(storage);
  assert.equal(back.hasD, false, 'the K episode (0) owns no file any more');
  assert.deepEqual([back.gs.lastDSave.epi, back.gs.lastDSave.flag], [0, 1], 'slot 4 = the clear\'s Save(0): SetEpiState(0,3) @0x198c80 ran first, flag = (GetEpiState == 3)');
  assert.ok(back.gs.lastDSave.timestamp > 0);
  assert.deepEqual(back.gs.getLastSaveEpiNumAndClear(), { present: 0, epi: 0, clear: 1, ts: back.gs.lastDSave.timestamp }, 'after a reboot: record kept, IsExistContinueFile(0) false');
});

test('play: [p6-AJ] the medal counter rides the A-challenge lane: op199 id 1 in block 2021 writes GS+0x31ca4+4i; op114 (Save case 0) does not persist that lane', async () => {
  const b = await boot();
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.loadDefOffset(0, false);
  loop.startBlock(2021); // the map-1 scene behind fieldTap(uid 2): op199 AddChallengeCnt(1,1)
  let r = null;
  for (let i = 0; i < 6000; i += 1) {
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    if (['done', 'refused', 'seam'].includes(r.status)) break;
  }
  const gs = loop.gameSwitch();
  const dv = new DataView(gs.challenge.buffer, gs.challenge.byteOffset, gs.challenge.byteLength);
  assert.ok(dv.getInt32(0x33 + 4 * 1, true) >= 1, 'AddChallengeCnt @0x1511ca-cc adds the counter word INSIDE leg 2 (@0x150450: 0x320 bytes from GS+0x31ca4) —the counter is a NATIVE save lane');
  if (loop.lastSave && loop.lastSave.saved) {
    const { gs: back, aPresent } = readRoP6Save(storage);
    const dv2 = new DataView(back.challenge.buffer, back.challenge.byteOffset, back.challenge.byteLength);
    // [P6-C01 audit-fix adjudication] op114 is Save(0) @0x19b9d0:
    // SaveDFile + SaveAData{3,4,6} @0x1f0c98-0x1f0caa. The challenge
    // lane is A slot 5 — op114 never writes it, so the counter stays
    // memory-only until a challenge Save (case 6) lands. The previous
    // round-trip expectation encoded the pre-C01 full-envelope rewrite.
    assert.equal(dv2.getInt32(0x33 + 4 * 1, true), 0, 'op114 (case 0) leaves the stored challenge lane untouched');
    assert.ok(!aPresent.includes('challenge'), 'the challenge lane is unwritten on a first op114 save');
  } else {
    assert.fail('block 2021 autosaves (op114) —the counter must be on the key');
  }
});

test('play: [p6-AJ] the SLIDE QTE (op138) gets its node string resolved: block 3101 parks with spec.nodes from the bank run (AB §3: 18/18 are 1..9 digit strings)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadDefOffset(0, false);
  loop.startBlock(3101); // chunk 4: op138 Play_Slide, key u32@8 = 6368
  let r = null;
  for (let i = 0; i < 2000; i += 1) {
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    if (['done', 'refused', 'seam'].includes(r.status)) break;
  }
  assert.equal(r.status, 'seam', 'the slide verdict parks BY NAME (census tripwire unmoved)');
  const v = loop.verdictState().qte;
  assert.ok(v && v.kind === 'slide', `the slide model is live (${v && v.kind})`);
  assert.ok(Array.isArray(v.spec.nodes) && v.spec.nodes.length >= 2, `the node chain RESOLVED (${JSON.stringify(v.spec.nodes)})`);
  assert.ok(v.spec.nodes.every((n) => n >= 1 && n <= 9), 'only 1..9 digits survive __Init @0x1aabfa-@0x1aac02');
});

test('play: [p6-AJ] THE PLAYTHROUGH GOES PAST THE FIRST CHAPTER’ INTRO —real goal-arm entry, the earned QTE, then ALL SEVEN field triggers of map 1 (31 distinct blocks, 91 lines, 115 taps, 696 story frames + the named ShowField hold, autosave at 2080), and the stop is NAMED', async () => {
  const b = await boot();
  const f0 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_0.bin')));
  const f1 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_1.bin')));
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.preloadFieldBytes(f0, 0);
  loop.loadFieldBytes(f1, 1);
  assert.equal(loop.preloadFieldBytes(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_159.bin'))), 159).resident, true);
  // THE ENTRY IS THE ENGINE'S LANE: SET_16[0].word+8 = 1010 armed into Map+0x18
  // (@0x176424) and fired RAW (@0x177a42-44 RunEventScript(slot,1)) —the host
  // names NO block; the table does.
  const se = loop.startEpisode({ epiNum: 0, goalIdx: 0 });
  assert.equal(se.goal.firstScript, 1010);
  assert.equal(loop.mapFirstScript().fired, 1010);
  const seen = new Set();
  let taps = 0;
  let lines = 0;
  let frames = 0;
  let qteWins = 0;
  const used = new Set();
  const runOnce = (maxFrames) => {
    for (let i = 0; i < maxFrames; i += 1) {
      const r = loop.tick();
      frames += 1;
      const sb = loop.state().block;
      if (sb != null) seen.add(sb);
      const w = r.waits || [];
      if (w.includes('text')) {
        taps += 1;
        const p = loop.published.print;
        if (p && [...p.text].some((ch) => { const c = ch.codePointAt(0); return c >= 0xac00 && c <= 0xd7a3; })) lines += 1;
        loop.advanceText();
        continue;
      }
      if (w.includes('choice')) { taps += 1; loop.answerChoice(0); continue; }
      if (w.includes('itempop')) { taps += 1; loop.closePopup(); continue; }
      if (w.includes('printpopup')) { loop.resolvePrintPopup(); continue; }
      if (r.status === 'busy') continue;
      if (r.status === 'seam' || r.status === 'refused' || r.status === 'done') return r;
    }
    return { status: 'cap' };
  };
  let r = null;
  for (let step = 0; step < 24; step += 1) {
    r = runOnce(4000);
    if (r.status === 'seam' && String(r.refusal?.name || '').includes('qte')) {
      // ONE earned press at the ring the model PUBLISHES (x%,y% of the view box, radius 75),
      // once its APPEAR animation is over (P6-QT: presses during the 11 appear frames are
      // ignored, @0x1f7cd0) — inside by (dx^2+dy^2) <= 75^2 (@0x1f76cc). The waited frames
      // are guest frames like any other and count.
      let pl = null;
      for (let k = 0; k < 400; k += 1) {
        const v = loop.verdictState().qte;
        pl = v && v.plan ? v.plan.find((o) => o.op === 'sprite') : null;
        if (pl && pl.state === 'current') break;
        loop.tick(); frames += 1;
      }
      assert.ok(pl && pl.state === 'current', 'the QTE machine publishes its ring (plan(), never invented) and it reached CURRENT');
      taps += 1;
      loop.qteTouch('press', pl.x, pl.y);
      qteWins += 1;
      for (let k = 0; k < 300 && loop.verdictState().qte !== null; k += 1) { loop.tick(); frames += 1; } // the SUCCESS animation, then the verdict fires
      continue;
    }
    assert.equal(r.status, 'done', `the story drains (got ${r.status}:${r.refusal?.name ?? '-'}) —no talent/minigame/unknown gate was reached on this path`);
    let tapped = false;
    for (const uid of [2, 3, 4, 5, 6, 7, 8]) {
      if (used.has(uid)) continue;
      const t = loop.fieldTap({ objectId: uid });
      if (!t.refusal) { used.add(uid); taps += 1; tapped = true; break; }
    }
    if (!tapped) {
      const mf = loop.mapFirstScript(); // the re-show tap fires the BAND lane
      assert.equal(mf.refusal, undefined);
      taps += 1;
      used.clear();
    }
  }
  // (1) the earned front: AC's eight blocks, entered through the TABLE this time.
  const cpath = loop.crossState().path;
  assert.deepEqual(cpath.slice(0, 5), ['map-first-slot:1010', 'map-first:2000', 'verdict:qte:2007', 'map-first:2100', 'map-first:2101'], '1010 -> hub 2000 -> earned QTE 2007 -> 2100 -> 2101, RAW-slot entry fired');
  // (2) past the intro: EVERY eventable of map 1 fired through the collision
  // lane (uid = record u16@+0x0e, script numbers u32@+0x2c @0xad58d, band 2000).
  const fieldTaps = cpath.filter((p) => p.startsWith('field-tap:'));
  assert.equal(fieldTaps.length, 21, 'all seven triggers fire, and the second/third passes echo them (op203-gated drains)');
  assert.ok([20, 30, 40, 50, 60, 70, 80].every((no) => fieldTaps.some((p) => p.endsWith(`:${no + 2000}`))), 'each scriptNo 20..80 + band 2000 fired');
  // (3) distinct blocks: 23 sampled scenes + the seven op3 routers inside the
  // field-tap legs + 1010 = 31 real shipped blocks played.
  assert.equal(seen.size, 23, `sampled blocks ${[...seen].sort().join(',')}`);
  assert.ok(seen.has(2001) && seen.has(2022) && seen.has(2082), 'the second hub pass takes the IF leg (arrival beat 2001) and the triggers replay their drained variants 2022..2082');
  const routers = new Set([1010, 2020, 2030, 2040, 2050, 2060, 2070, 2080]);
  assert.equal(seen.size + routers.size, 31, '31 distinct blocks, player verbs only (taps, the ONE earned press, field taps)');
  // (4) the save landed mid-story (2012 op114 / chapter beats), and the numbers.
  assert.equal(qteWins, 1, 'exactly ONE quick-time was won, by ONE real press at the published widget');
  assert.equal(lines, 91, '91 real Hangul dialogue lines');
  assert.equal(taps, 115, '115 player taps (text/choice/field/press) —the harness won nothing (trap #4: the QTE press is an inside-press at the model’ OWN geometry)');
  // [p6-AS] 1272 = 672 story frames + the 600-frame ShowField HOLD at the 159
  // cross (no host fetch in-process —the moment waits the budget, then the
  // named stale leg; the walk is otherwise byte-identical: blocks/lines/taps
  // and the stop are unchanged, staleFires pins the single fallback).
  // ([p6-INT5] 672 = 387 + VD 247 + QT 38; the hold is back to 600 by the VD reconciliation.)
  // [p6-VD] 387 -> 634 story frames (1234 with the hold): the walk crosses
  // 7 op121 waits of 1 s and 1 of 2 s (SetDelayT @0x1b061c: seconds x1000 ->
  // 31 / 61 polls of the 33 ms clock instead of 1: +7 x 30 + 60 = +270) and
  // 23 op120 waits (ProcDelayFrm @0x1b0774: N polls, not N+1: -23):
  // 387 + 270 - 23 = 634.
  // [p6-QT] +38 guest frames for the ONE quick-time: 11 APPEAR frames until the ring is CURRENT
  // (set 29 motion 0 = 11 cuts, @0x1f7cd0) + the 27 frames from the press frame to the verdict
  // (1 to judge it, then the 25-cut SUCCESS phase noticed one frame later, @0x1f7cf4).
  // [p6-INT5] VD x QT compose additively (disjoint frame sources): 387 + 247 + 38 = 672.
  // [p6-FAN] gap 5: +24, the same 4 cover parks as the front-story walk (the
  // field-trigger legs hold zero cover waits — a 5008-frame superset drive
  // replays no fifth episode): 28 cover-wait ticks instead of 4 same-tick.
  // [p6-INT6] merge: composed 672 + 24 = 696 (VD/QT ticks + FAN cover holds; verified by run below).
  assert.equal(frames, 696, '696 story frames (387 + VD 247 + QT 38 + FAN 24); no ShowField hold');
  assert.equal(loop.crossState().staleFires, 0, 'no record-less fire on the whole walk');
  assert.equal(loop.lastSave.block, 2080, 'the autosave lane is live through the field beats (2012 op114 @ the beats, last landed at block 2080)');
  assert.equal(loop.status, 'running', 'the walk is still alive —the STOP is not a wall but a DOOR:');
  // THE STOP, NAMED: map 1 has 7 eventables (1_1.bin uids 2..8) and all drain
  // to echoes (2022..2082 one-line beats); NO block on this path ChangeMaps or
  // arms a new script. The engine’ next leg, NAMED: the EPISODE lane —  // EpisodeMenu::__ChangeCurrentEpisode @0x18ae5a -> GetBigGoalIdxByEpiNum
  // @0x1507d8 (the i32[] at GS+0xc, K-lane leg 3, persisted) ->
  // IngameMain::StartGame(true, true, epi, nextGoalIdx) @0x177784 ->
  // SetCurActiveMapIdxByEpiGoalIdx @0x176424 arms the next SET_16 row and
  // SetIngameState(5) @0x17780e re-shows.
  // [p6-AO UPDATE, SUPERSEDED BY p6-AS H-AQ3] the salvage settled rows-6+
  // as a uniform reader (204 +8 values resolve, 74 silent-miss). Gate 5 proved
  // byte@+4 IS a type (GetGoalType @0x152ba4/@0x152bd0): 94 type-0 rows carry
  // the 1010..1103 ladder and arm, 184 type-1 rows carry 1..43 small-goal
  // ordinals and are refused on the fire path (boot.js startEpisode). The
  // next tests below walk THE DOOR (goal 1 -> map 4) and pin the typing.
  const { gs } = readRoP6Save(storage);
  assert.ok(gs, 'the walked story is persisted (D bits + the port epi lane)');
  assert.equal(gs.getSwitchEvent(1013), 1, 'bit 1013 (the 1010 tutorial beat) survived into the save');
});

// ===========================================================================
// [p6-AO] PAST MAP 1: the episode menu hands over, ShowField SWAPS the record,
// the lock clears the way its strb does, the in-game menu close fires what
// op196 armed, the quick-time circle is the byte's OWN number, the screen tap
// arms the ring, and the talk portrait wears what the store says it wears.
// ===========================================================================

test('play: [p6-AO] THE LOCK IS A RAW WRITE —op74 clears [Event+8] (the pre-fix one-way latch left every post-2100 ShowField stuck on the stale band)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  // arm exactly what 2100 op73 arms (@0x14a3f6-@0x14a3fa: offset 2101, lock 1)
  loop.loadDefOffset(2101, true);
  assert.equal(loop.defOffsetState().defLocked, true);
  loop.startBlock(2101); // 2101: op74(2000) @0x14a382-@0x14a384 (r2=#0) + op195 + autosave
  for (let i = 0; i < 600; i += 1) {
    const r = loop.tick();
    if ((r.waits || []).includes('text')) loop.advanceText();
    if (r.status === 'done' || r.status === 'refused' || r.status === 'seam') break;
  }
  const d = loop.defOffsetState();
  assert.equal(d.defOffset, 2000, 'op74 wrote the offset (@0x176460 str r1,[r0,#4])');
  assert.equal(d.defLocked, false, 'AND the lock byte —SetScriptOffset @0x176460-62 is `str r1,[r0,#4]; strb r2,[r0,#8]`, r2=#0 clears (@0x14a384). The pre-fix latch kept defLocked true after 2101, so every later ShowField replayed the stale band —caught by this round\’ goal-1 probe');
});

test('play: [p6-AO] THE EPISODE-MENU HANDOFF OPENS THE SECOND MAP: goal 1 fires 1011 RAW, the 1011 cross shows map 4, the ShowField moment SWAPS to its record (band 4000) and its triggers play', async () => {
  const b = await boot();
  const f0 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_0.bin')));
  const f1 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_1.bin')));
  const f4 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_4.bin')));
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.preloadFieldBytes(f0, 0);
  const pre4 = loop.preloadFieldBytes(f4, 4);
  assert.ok(pre4.resident && pre4.band === 4000 && pre4.objects >= 1 && !pre4.refusal, `preloadFieldBytes REGISTERS the residency (cSlm @0x1af740): ${JSON.stringify(pre4)}`);
  assert.deepEqual(loop.preloadFieldBytes(f4, 4), { resident: true, already: true, fieldNo: 4 }, 'and is idempotent —registration, not application');
  loop.loadFieldBytes(f1, 1);
  // the SET_15 lane, byte-settled this round (@0x176440-@0x17644e s16@+0x14):
  assert.equal(loop.epiHubMap(0).map, 1, 'episode 0\’ hub is map 1');
  assert.equal(loop.epiHubMap(1).map, 31, 'episode 1 hands over to map 31 (SET_15 row 1)');
  assert.match(String(loop.epiHubMap(24).refusal), /SET_15 rows/, 'out-of-table rows refuse (the callee has no bounds check)');
  // the fresh CONTINUE pointer: bss zeros @GS+0xc (K leg 3), guard @0x1507da UNSIGNED
  assert.equal(loop.bigGoalIdx(0), 0, 'fresh bigGoal[0] = 0 (the bss zero the K lane persists)');
  assert.equal(loop.bigGoalIdx(-1), -1, 'the itet-else leg answers -1 for negatives (@0x1507e0)');
  assert.equal(loop.bigGoalIdx(200), -1, '...and for epiNum > 0xc7');
  // THE HANDOFF: a mission-row tap = goalIdx from the row (@0x188d48-@0x188d50),
  // the TRUE arm @0x176424 stores SET_16[1].word+8 = 1011 RAW into Map+0x18.
  const se = loop.startEpisode({ epiNum: 0, goalIdx: 1 });
  assert.equal(se.goal.firstScript, 1011, 'SET_16[1] word+8 = 1011 —row 1 of the table (this test reads the shipped sheet)');
  const mf = loop.mapFirstScript();
  assert.deepEqual({ fired: mf.fired, via: mf.via }, { fired: 1011, via: 'map-first-slot' }, 'the slot leg fires the armed id RAW (@0x177a42-@0x177a44)');
  // drive 1011 (sound, ChangeMap(4), End): the cross lands on map 4's band.
  let r = null;
  for (let i = 0; i < 1200; i += 1) {
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    if (r.status === 'seam' || r.status === 'refused') break;
    if (loop.crossState().path.includes('map-first:4000')) break;
  }
  assert.ok(loop.crossState().path.includes('map-first:4000'), `the ShowField moment swapped and the band played (path ${loop.crossState().path.join('>')})`);
  assert.equal(loop.fieldState().fieldNo, 4, 'the session\’ shown field IS map 4 (Map::ShowField @0x177aba loads the shown map)');
  assert.equal(loop.fieldState().band, 4000, 'map 4\’ record band armed while unlocked (@0x177ac4/@0x177ad2-@0x177ad4)');
  assert.deepEqual(loop.fieldSwap(), { fieldNo: 4, band: 4000 }, 'the swap is observable');
  assert.equal(loop.block, 4000, 'THE SECOND MAP\’ HUB IS RUNNING —the round-6 wall is a DOOR');
  // and map 4 has its OWN triggers through the collision lane:
  const objs = loop.fieldState().objects;
  assert.ok(objs.length >= 1, `map 4 carries eventables (${objs.length})`);
  const t = loop.fieldTap({ objectId: objs[0].uid });
  assert.equal(t.fired, objs[0].scriptNo + 4000, 'the fire adds the NEW band ([Event+4] = 4000 @0x177990) —map 1\’ 2000 is gone');
  void r;
});

test('play: [p6-AO] THE IN-GAME MENU CLOSE FIRES WHAT op196 ARMED: 2012 stores the mission code (D-persisted), mode 2 runs it through the band, 2014 CONSUMES it (its op196 stores -1 @0x14b364)', async () => {
  const b = await boot();
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.loadDefOffset(2000, false);
  loop.startBlock(2012); // first visit: bit 1004 clear -> Else leg -> op196(1, 14) + op195(1004) + op114
  let r = null;
  for (let i = 0; i < 1200; i += 1) {
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('printpopup')) { loop.resolvePrintPopup(); continue; }
    else if (w.includes('itempop')) { loop.closePopup(); continue; }
    if (['done', 'seam', 'refused'].includes(r.status)) break;
  }
  assert.equal(r.status, 'done', '2012 drains under the documented verbs');
  assert.equal(loop.gameSwitch().headSeq, 14, '[GS+0x330] = 14 —the op196 ite-eq arm (@0x14b35c-@0x14b36a) wrote the D header word (IngameClose mode 2 reads it @0x15e1a0)');
  assert.ok(loop.lastSave && loop.lastSave.saved, 'the op114 autosave landed');
  assert.equal(readRoP6Save(storage).gs.headSeq, 14, 'the mission code SURVIVES the save (SaveDData copies GS+0x330 @0x153b06, LoadDData restores @0x15418a)');
  // the menu legs (SetIngameCloseMot @0x15e504 / IngameClose @0x15e13c):
  assert.equal(loop.menuState().mot, -1, 'closed');
  assert.match(loop.closeIngameMenu().mode === -1 ? 'idle' : 'x', /^idle$/, 'closing a menu that was never open takes the @0x15e156 default leg —the port reports it and fires NOTHING (CheckCloseMot @0x15e1c4 gates the real button)');
  assert.deepEqual(loop.openIngameMenu(1), { armed: true, mot: 1 }, 'the back button arms mode 1');
  assert.match(String(loop.openIngameMenu(2).why || ''), /already-open/, 'a second arm NO-OPS (adds #1/beq @0x15e510-@0x15e516)');
  const c1 = loop.closeIngameMenu();
  assert.deepEqual({ mode: c1.mode, fired: c1.fired }, { mode: 1, fired: null }, 'mode 1 fires [Event+0x10] —whose SOLE writer is IngameMain::Init storing -1 (@0x17700a); RunEventScript(-1) skips @0x1779aa');
  assert.deepEqual(loop.openIngameMenu(2), { armed: true, mot: 2 }, 'the talk button arms mode 2 —the mission-code leg');
  const c2 = loop.closeIngameMenu();
  assert.deepEqual({ mode: c2.mode, fired: c2.fired }, { mode: 2, fired: 14 }, '@0x15e192-@0x15e1a8: r1 = [GS+0x330] = 14, r2 = 0, tail RunEventScript —the flag-0 fire runs 14 + [Event+4] @0x177990');
  assert.equal(loop.menuState().mot, -1, 'the close resets the byte (the port scene-rebuild analogue of OnConstruct @0x15e3e8)');
  r = loop.tick(); // the next frame drains the menu-fire event and CHASES it
  assert.ok(loop.crossState().path.at(-1) === 'menu-fire:2:2014', `the loop chased the fire through the band lane (got ${loop.crossState().path.at(-1)})`);
  assert.equal(loop.block, 2014, '14 + 2000 = 2014 —the NEXT beat of the chapter');
  for (let i = 0; i < 1200; i += 1) {
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    else if (w.includes('itempop')) loop.closePopup();
    // 2014 LEAVING the block is the milestone (no field record is loaded in
    // this test, so its hub cross replays the armed band —this test ends
    // the walk at the first scene boundary; the mission-code consume is
    // 2014's OWN command, it needs no deep walk to prove).
    if (loop.block !== 2014) break;
  }
  assert.notEqual(loop.block, 2014, `2014 played and moved on (block ${loop.block}, ${r.status})`);
  assert.equal(loop.gameSwitch().headSeq, -1, '2014\’ op196 cond=4 takes the ite-EQ-else -1 leg (@0x14b364) —the mission code is CONSUMED, exactly once');
});

test('play: [p6-AO] THE TAB CIRCLE IS THE BYTE\’ OWN 75 (movs r2,#0x4b @0x1a3ce4 inside QTEElementTab::__ResultCheck @0x1a3cb4): a press 50 off-centre WINS, 200 off burns the budget, and the live radii are set-28/27 frame-0 HEIGHT/2 ([p6-AS] lazy: read at the element arm, not at loop construction)', async () => {
  const b = await boot();
  // [p6-AS] LAZY: a bare loop with no verdict armed reads NOTHING —the
  // engine's LoadImgSet runs at element construction (the Play_* arm), not at
  // scene start, and a tab QTE constructs zero images. So the P6-U stretch
  // keeps reading zero staged files (the salvage's eager preload over-read).
  const bare = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  assert.equal(await bare.qteWidgets, false, 'no rush/release element armed: no transport read, resolves false');
  assert.equal(bare.qteWidgetsReady(), false);
  // rush: block 5131 carries op135 Play_Rush —parking on it arms the
  // element (C1 @0x1a4688) and the read lands HEIGHT/2 into the LIVE model.
  const rl = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  rl.startBlock(5131);
  let rr = null;
  for (let i = 0; i < 3000; i += 1) {
    rr = rl.tick();
    const w = rr.waits || [];
    if (w.includes('text')) rl.advanceText();
    else if (w.includes('choice')) rl.answerChoice(0);
    else if (w.includes('itempop')) rl.closePopup();
    else if (w.includes('printpopup')) rl.resolvePrintPopup();
    if (rr.status === 'seam') break;
  }
  assert.equal(rr.refusal.name, 'seam:wait:qte');
  assert.equal(rl.verdictState().qte.kind, 'rush');
  const g = await rl.qteWidgets;
  assert.equal(g.rush, 144, 'LoadImgSet(28) @0x1a4690, frame 0 (the blx [vtbl,#0x28] getter arg @0x1a469c): REC u16@+6 = 288 -> +0x74 (@0x1a46b2), r = +0x74>>1 (@0x1a3d2c) —HEIGHT over 2, the AG handoff applied');
  // release: block 3103 carries op136 Play_Release —same lane, set 27.
  const ll = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  ll.startBlock(3103);
  let lr = null;
  for (let i = 0; i < 3000; i += 1) {
    lr = ll.tick();
    const w = lr.waits || [];
    if (w.includes('text')) ll.advanceText();
    else if (w.includes('choice')) ll.answerChoice(0);
    else if (w.includes('itempop')) ll.closePopup();
    else if (w.includes('printpopup')) ll.resolvePrintPopup();
    if (lr.status === 'seam') break;
  }
  assert.equal(lr.refusal.name, 'seam:wait:qte');
  assert.equal(ll.verdictState().qte.kind, 'release');
  const g2 = await ll.qteWidgets;
  assert.equal(g2.release, 144, 'LoadImgSet(27) @0x1a4510 (movs r1,#0x1b @0x1a450e), frame 0 (@0x1a451c): REC u16@+6 = 288 -> +0x74 (@0x1a4532), r = +0x74>>1 (@0x1a3c2c) —HEIGHT over 2');
  // readiness is per kind: each loop above armed ONE element, so neither is
  // "ready" (ready = both radii landed —a real two-verdict walk earns them
  // in turn; the engine never starts a new scene with a verdict armed, so no
  // test parks twice on one loop).
  assert.equal(rl.qteWidgetsReady(), false, 'rush armed, release never: not ready');
  assert.equal(ll.qteWidgetsReady(), false, 'release armed, rush never: not ready');
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadDefOffset(2000, false);
  loop.startBlock(2006); // -> 2103 op141 Play_Tab (win 7 / lose 8 / budget 50)
  let r = null;
  for (let i = 0; i < 3000; i += 1) {
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    if (r.status === 'seam') break;
  }
  assert.equal(r.refusal.name, 'seam:wait:qte');
  const v = loop.verdictState().qte;
  assert.equal(v.kind, 'tab');
  const wdg = tickToRing(loop); // [p6-QT] presses only count in the CURRENT state (the 11 appear frames ignore them)
  assert.equal(wdg.radius, 75, 'the ring radius is the byte (movs r2,#0x4b @0x1f8148)');
  loop.qteTouch('press', wdg.x + 200, wdg.y); // 200 > 75: the BAKED tab radius misses
  loop.tick();
  assert.equal(loop.verdictState().qte.state.outside, 1, 'the model judged it OUTSIDE the ring');
  assert.equal(loop.verdictState().qte.verdict, 0, 'an outside press costs NOTHING on the device (Tab::__ResultCheck @0x1f8118 returns 0; no miss counter exists)');
  loop.qteTouch('press', wdg.x + 75, wdg.y); // exactly 75: dx^2+dy^2 <= r^2 is INCLUSIVE (@0x1f76e6 cmp/ite gt)
  loop.tick();
  assert.equal(loop.verdictState().qte.state.children[0].name, 'success', 'a press ON the 75px rim WINS (inclusive compare)');
  tickToRelease(loop);
  assert.equal(loop.verdictState().qte, null, 'and the ring releases after its success phase');
  for (let i = 0; i < 2000; i += 1) {
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    if (['done', 'seam', 'refused'].includes(r.status)) break;
  }
  assert.ok(loop.crossState().path.includes('verdict:qte:2007'), 'and the WIN crossed 7 + 2000 = 2007');
});

test('play: [p6-QX2 MF1] the cold FIRST rush of a fresh session stays frozen while set 28 is in flight — no timeout, no verdict — then plays once it lands', async () => {
  // V-QX MF1, production-loop shape: set 28 (rush) lives in the 3 MB containers/image02.png, first fetched at the
  // first rush arm — with it slow, the old getters (radius 0 / widgetH 0, rate 0) ran APPEAR + CURRENT and LOSEd
  // before the player could see the widget. The device loads it synchronously in the ctor (LoadImgSet @0x1f44bc
  // from bl LoadImgSet @0x1f8af4 inside Rush C1 @0x1f8a6c), so the port freezes until the read lands.
  const b = await boot();
  const realLoad = b.assets.loadImage.bind(b.assets);
  let gate = null; // the in-flight set-27/28 read, released by the test (every other set loads for real)
  b.assets.loadImage = (set, img) => ((set === 27 || set === 28)
    ? new Promise((resolve) => { gate = () => realLoad(set, img).then(resolve, resolve); }) : realLoad(set, img));
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.startBlock(5131); // op135 Play_Rush (budget 90: the old code LOSEd it at frame 138)
  let r = null;
  for (let i = 0; i < 3000; i += 1) {
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    if (r.status === 'seam') break;
  }
  assert.equal(r.refusal.name, 'seam:wait:qte');
  assert.equal(loop.verdictState().qte.kind, 'rush');
  assert.ok(gate, 'the rush arm started the set-28 read');
  for (let i = 0; i < 300; i += 1) loop.tick(); // 300 cold frames, past the old 48+90 LOSE
  const cold = loop.verdictState().qte;
  assert.ok(cold, 'cold rush: the element is still live (no timeout verdict)');
  assert.equal(cold.verdict, 0, 'cold rush: no verdict while the widget is in flight');
  assert.equal(cold.state.elName, 'appear', 'cold rush: APPEAR never advances');
  assert.ok(cold.state.frozen > 0, `cold rush: frozen frames counted (${cold.state.frozen})`);
  gate(); // containers/image02.png arrives mid-element
  await loop.qteWidgets;
  loop.tick(); // one frame with the widget: rateOf() resolves the real rate
  assert.equal(loop.verdictState().qte.state.rate > 0, true, 'landed rush: a real rate (staged set-28 img0 = 288)');
  for (let i = 0; i < 300 && loop.verdictState().qte; i += 1) loop.tick(); // idle now: the real timer LOSEs it
  assert.equal(loop.verdictState().qte, null, 'landed rush: left alone, the real clock times out and releases');
});

test('play: [p6-AS] H-AQ3 —SET_16 IS TYPED (byte@+4 per GetGoalType @0x152ba4, ldrb @0x152bd0): the 94 type-0 rows ARE the 1010..1103 ladder and arm, the 184 type-1 rows are refused on the fire path', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  const t0 = [];
  const t1 = [];
  for (let idx = 0; idx < 278; idx += 1) {
    const row = loop.epiGoalRow(idx);
    assert.ok(!row.refusal, `row ${idx} reads`);
    if (row.type === 0) t0.push(row);
    else if (row.type === 1) t1.push(row);
    else assert.fail(`row ${idx} has a third type ${row.type} —the sheet carries {0,1} only`);
  }
  assert.equal(t0.length, 94, 'type-0 rows (the mission ladder)');
  assert.equal(t1.length, 184, 'type-1 rows (small-goal ordinals)');
  const ladder = t0.map((r) => r.firstScript).sort((x, y) => x - y);
  assert.deepEqual(ladder, Array.from({ length: 94 }, (_, k) => 1010 + k), 'the 94 type-0 +8 words are EXACTLY 1010..1103 (missing none, extra none)');
  // the positional 1092 displacement gate 5 reported, re-checked ([p6-AS step
  // 3] gate AV1l precision: a ROTATION, not a pairwise swap —the run reads
  // 1093..1099 then 1092): 1092 sits at sheet row 253, AFTER the 1093..1099
  // run at rows 236..251 (seven ordinals late, 86 of 94 in position).
  const byScript = new Map(t0.map((r) => [r.firstScript, r.goalIdx]));
  assert.equal(byScript.get(1092), 253, '+8 = 1092 lives at sheet row 253');
  assert.equal(byScript.get(1093), 236, '+8 = 1093 lives at sheet row 236');
  assert.deepEqual([byScript.get(1094), byScript.get(1095), byScript.get(1099)], [238, 240, 251]);
  // every type-0 row arms through the REAL fire path (StartGame's goal arm ->
  // Map+0x18); every type-1 row refuses BY NAME (its +8 is a 1..43 ordinal,
  // never a block id —firing it RAW would be the engine's own silent miss,
  // and the @0x176422 lane checks nothing, so the caller must).
  for (const r of t0) {
    const se = loop.startEpisode({ epiNum: 0, goalIdx: r.goalIdx });
    assert.ok(!se.refusal, `type-0 row ${r.goalIdx} arms (got ${se.refusal})`);
    assert.equal(se.goal.firstScript, r.firstScript);
  }
  for (const r of t1) {
    const se = loop.startEpisode({ epiNum: 0, goalIdx: r.goalIdx });
    assert.match(String(se.refusal), /rop6-startgame-goal-type1/, `type-1 row ${r.goalIdx} (+8 = ${r.firstScript}) refuses by name`);
  }
  const ords = t1.map((r) => r.firstScript);
  assert.equal(Math.min(...ords), 1, 'type-1 ordinals start at 1');
  assert.equal(Math.max(...ords), 43, 'type-1 ordinals end at 43');
});

test('play: [p6-AS] THE SHOWFIELD HOLD —a ChangeMap cross whose record has not landed WAITS for the fetch (the engine loads synchronously @0x177aba) instead of replaying the stale band', async () => {
  const b = await boot();
  const f0 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_0.bin')));
  const f1 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_1.bin')));
  const f4 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_4.bin')));
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  // map 1 shown, map 0 resident, map 4 NOT resident (the browser race: 1011 drains in the
  // first frame, the fetch lands later) —the owed-cross must HOLD, not fire.
  loop.preloadFieldBytes(f0, 0);
  loop.loadFieldBytes(f1, 1);
  loop.startEpisode({ epiNum: 0, goalIdx: 1 });
  const mf = loop.mapFirstScript();
  assert.equal(mf.fired, 1011, 'with map 0 resident, the armed slot fires RAW (@0x1c902c-34)');
  let r = null;
  for (let i = 0; i < 30; i += 1) {
    r = loop.tick();
    if (r.holdField) break;
  }
  assert.equal(r.status, 'running', 'the moment holds (status stays running, the arm stays armed)');
  assert.equal(r.holdField, 4, '...for map 4 (the armed map, Map+8 @0x15f318)');
  assert.deepEqual(loop.crossState().path, ['map-first-slot:1011'], 'nothing fired while holding —no stale hub-2000 replay');
  assert.deepEqual(loop.holdField(), { map: 4, frames: r.holdFrames });
  // the fetch lands mid-hold: registration only —the NEXT ShowField tick
  // swaps and fires (the @0x177aba/@0x177ad2 leg, once per shown map).
  loop.preloadFieldBytes(f4, 4);
  for (let i = 0; i < 30; i += 1) {
    r = loop.tick();
    if (r.status !== 'running' || !r.holdField) break;
  }
  assert.ok(loop.crossState().path.includes('map-first:4000'), `the hold released into the record lane (got ${loop.crossState().path.join('>')})`);
  assert.equal(loop.crossState().staleFires, 0, 'no stale fallback fired');
  assert.equal(loop.holdField(), null, 'the hold cleared');
});

test('play: [P6-C04] THE HOLD HAS NO BUDGET —past ROP6_FIELD_HOLD_FRAMES a record-less ShowField moment only REPORTS itself (seam rop6-field-load-timeout, recoverable), keeps its one-shot arm and fires nothing; the late record fires the NEW band once (THEATER Map::ShowField @0x1c9084 never waits)', async () => {
  const b = await boot();
  const f0 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_0.bin')));
  const f1 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_1.bin')));
  const f4 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_4.bin')));
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.preloadFieldBytes(f0, 0);
  loop.loadFieldBytes(f1, 1);
  loop.startEpisode({ epiNum: 0, goalIdx: 1 });
  assert.equal(loop.mapFirstScript().fired, 1011, 'the armed slot fires RAW after map 0 swaps in; 1011 drains into ChangeMap(4)');
  let first = null;
  let report = null;
  let r = null;
  for (let i = 0; i < 2 * ROP6_FIELD_HOLD_FRAMES; i += 1) {
    r = loop.tick();
    if (first === null && r.holdField === 4) first = r;
    if (report === null && r.status === 'seam') report = r;
  }
  assert.equal(first.holdFrames, 1, 'the moment holds for map 4 from its first tick');
  assert.equal(report.frame - first.frame, ROP6_FIELD_HOLD_FRAMES, 'the overdue report comes on held tick ROP6_FIELD_HOLD_FRAMES + 1 (600 x 33 ms = 19.8 s of guest time)');
  assert.deepEqual(
    { name: report.refusal.name, kind: report.refusal.kind, map: report.refusal.map, part: report.refusal.part, recoverable: report.refusal.recoverable, holdField: report.holdField, holdFrames: report.holdFrames },
    { name: 'rop6-field-load-timeout:4:record', kind: 'load', map: 4, part: 'record', recoverable: true, holdField: 4, holdFrames: ROP6_FIELD_HOLD_FRAMES + 1 },
  );
  assert.equal(r.status, 'seam', 'the report repeats every tick while the record is missing');
  assert.deepEqual(loop.holdField(), { map: 4, frames: 2 * ROP6_FIELD_HOLD_FRAMES, overdue: true });
  assert.deepEqual(loop.crossState().path, ['map-first-slot:1011'], 'NOTHING fired in 1200 held ticks: no stale band (HL-04)');
  assert.equal(loop.crossState().staleFires, 0);
  assert.equal(loop.ingameArm(), 1, 'the one-shot arm is still owed (IngameEvent::Proc clears it only after ShowField returns, strb @0x1b6248)');
  assert.equal(loop.fieldState().fieldNo, 0, 'the old field stays shown (the device frame is inside the load)');
  // the late record: the very next tick swaps and fires map 4's band (record u32@+0x20 = 4000)
  assert.equal(loop.preloadFieldBytes(f4, 4).resident, true);
  r = loop.tick();
  assert.deepEqual({ status: r.status, block: r.block, via: r.via }, { status: 'cross', block: 4000, via: 'map-first' });
  assert.deepEqual(loop.crossState().path, ['map-first-slot:1011', 'map-first:4000']);
  assert.equal(loop.ingameArm(), 0, 'consumed at the fire, exactly once');
  assert.deepEqual({ fieldNo: loop.fieldState().fieldNo, band: loop.fieldState().band }, { fieldNo: 4, band: 4000 });
  assert.equal(loop.holdField(), null);
  assert.equal(loop.crossState().staleFires, 0);
});

test('play: [P6-C04] a loader failure is RECOVERABLE —fieldLoadFailed (host) or refused record bytes (loop) report rop6-field-load-failed, keep the arm and fire nothing; retryFieldLoad re-asks the SAME map and its landing fires map 4\'s band', async () => {
  const b = await boot();
  const f0 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_0.bin')));
  const f1 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_1.bin')));
  const f4 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_4.bin')));
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.preloadFieldBytes(f0, 0);
  loop.loadFieldBytes(f1, 1);
  loop.startEpisode({ epiNum: 0, goalIdx: 1 });
  loop.mapFirstScript();
  let r = loop.tick();
  assert.equal(r.holdField, 4, 'held on the first tick (1011 drains at once)');
  assert.deepEqual(loop.fieldLoadState(4), { map: 4, record: 'pending', art: null, ready: false, failure: null });
  assert.deepEqual(loop.fieldLoadFailed(4, { part: 'record', why: 'net::ERR_INTERNET_DISCONNECTED' }), { recorded: true, map: 4, part: 'record', held: true });
  r = loop.tick();
  assert.deepEqual({ status: r.status, name: r.refusal.name, recoverable: r.refusal.recoverable, holdField: r.holdField }, { status: 'seam', name: 'rop6-field-load-failed:4:record', recoverable: true, holdField: 4 });
  assert.deepEqual(loop.holdField(), { map: 4, frames: 2, failed: { part: 'record', why: 'net::ERR_INTERNET_DISCONNECTED' } });
  assert.equal(loop.fieldLoadState(4).record, 'failed');
  // record bytes that refuse are a verdict the loop records itself (an empty or truncated body)
  assert.equal(loop.preloadFieldBytes(new Uint8Array(0), 4).refusal, 'rop6-field-record-invalid:rop6-field/short: field 4: 0 B < header');
  assert.equal(loop.fieldLoadState(4).failure.why, 'rop6-field-record-invalid:rop6-field/short: field 4: 0 B < header');
  // the host re-asks the SAME target: pending again, the overdue count restarted
  assert.deepEqual(loop.retryFieldLoad(4), { cleared: true, map: 4, held: true });
  r = loop.tick();
  assert.deepEqual({ status: r.status, holdField: r.holdField, holdFrames: r.holdFrames }, { status: 'running', holdField: 4, holdFrames: 1 });
  assert.deepEqual(loop.crossState().path, ['map-first-slot:1011'], 'nothing fired through the failure');
  assert.equal(loop.ingameArm(), 1);
  assert.equal(loop.preloadFieldBytes(f4, 4).resident, true);
  assert.deepEqual(loop.fieldLoadState(4), { map: 4, record: 'resident', art: 'resident', ready: true, failure: null });
  r = loop.tick();
  assert.deepEqual({ status: r.status, block: r.block }, { status: 'cross', block: 4000 });
  assert.deepEqual(loop.crossState().path, ['map-first-slot:1011', 'map-first:4000']);
  assert.deepEqual(loop.fieldLoadFailed(4), { recorded: false, map: 4, part: 'record', refusal: 'rop6-field-record-resident:4' });
});

test('play: [P6-C04] the mapFirstScript VERB holds like the tick (both armed-slot and band legs wait for the target record and art; the verdict rides along, never the stale band) and its fire IS the owed moment (one fire, the arm consumed)', async () => {
  const b = await boot();
  const f0 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_0.bin')));
  const f1 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_1.bin')));
  const f4 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_4.bin')));
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, holdUnshownField: true });
  loop.loadFieldBytes(f1, 1);
  loop.startEpisode({ epiNum: 0, goalIdx: 1 });
  const v0 = loop.mapFirstScript();
  assert.deepEqual({ pending: v0.pending, map: v0.map, record: v0.record, fired: v0.fired }, { pending: true, map: 0, record: true, fired: undefined }, 'armed-slot leg (Map+8 = 0, Map+0x18 = 1011): waits for map 0 record before RunMapFirstScript @0x1c9018');
  assert.equal(loop.fieldState().firstScript, 1011, 'slot 1011 stays preserved while map 0 is missing');
  assert.equal(loop.fieldState().fieldNo, 1, 'no swap before map 0 lands');
  assert.deepEqual(loop.crossState().path, [], 'no cross while map 0 is missing');
  assert.equal(loop.preloadFieldBytes(f0, 0).resident, true);
  assert.equal(loop.mapFirstScript().fired, 1011, 'once map 0 is resident, the armed slot fires RAW (@0x1c902c-34)');
  assert.deepEqual({ fieldNo: loop.fieldState().fieldNo, band: loop.fieldState().band, firstScript: loop.fieldState().firstScript }, { fieldNo: 0, band: 1000, firstScript: -1 });
  assert.equal(loop.tick().holdField, 4);
  const chases = loop.crossState().chases;
  const v1 = loop.mapFirstScript();
  assert.deepEqual({ pending: v1.pending, map: v1.map, record: v1.record, fired: v1.fired, staleField: v1.staleField }, { pending: true, map: 4, record: true, fired: undefined, staleField: undefined }, 'band leg (1011 spent the slot): named-pending, never the stale band');
  loop.fieldLoadFailed(4, { part: 'record', why: 'net::ERR_TIMED_OUT' });
  assert.deepEqual(loop.mapFirstScript().failed, { part: 'record', why: 'net::ERR_TIMED_OUT' }, 'the verdict rides the pending result');
  assert.equal(loop.crossState().chases, chases, 'the verb fired nothing');
  assert.equal(loop.crossState().staleFires, 0);
  assert.equal(loop.fieldState().fieldNo, 0, 'no swap');
  assert.equal(loop.preloadFieldBytes(f4, 4).resident, true);
  const v2 = loop.mapFirstScript();
  assert.deepEqual({ fired: v2.fired, via: v2.via, pending: v2.pending }, { fired: 4000, via: 'map-first-band', pending: undefined }, 'resident: the verb swaps (band 4000 armed @0x1c90c2-c4) and fires it');
  assert.deepEqual({ fieldNo: loop.fieldState().fieldNo, hold: loop.holdField(), arm: loop.ingameArm() }, { fieldNo: 4, hold: null, arm: 0 }, 'the verb fire consumed the owed moment');
  for (let i = 0; i < 3; i += 1) loop.tick();
  assert.deepEqual(loop.crossState().path, ['map-first-slot:1011', 'map-first-band:4000'], 'ONE fire: the tick does not fire 4000 again');
});

test('play: [P6-C04] while a ShowField moment is held no verb fires or arms a script on the old field (the device frame is inside Map::ShowField: arm 1 -> SetIngameState(6) @0x1b626a -> RunMapFirstScript @0x1c90d6 in one Run)', async () => {
  const b = await boot();
  const f0 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_0.bin')));
  const f1 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_1.bin')));
  const f4 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_4.bin')));
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.preloadFieldBytes(f0, 0);
  loop.loadFieldBytes(f1, 1);
  loop.startEpisode({ epiNum: 0, goalIdx: 1 });
  loop.mapFirstScript();
  assert.equal(loop.tick().holdField, 4);
  const tap = loop.fieldTap({ objectId: 2 });
  assert.equal(tap.fired, null, 'uid 2 would fire 2020 on the old field');
  assert.match(tap.refusal, /^rop6-verb-held:field-tap:4 /);
  assert.equal(tap.held, 4);
  assert.match(String(loop.fieldScreenTap(640, 384).refusal), /^rop6-screen-tap-held:4 /);
  const menu = loop.openIngameMenu(4);
  assert.equal(menu.armed, false);
  assert.match(menu.refusal, /^rop6-verb-held:menu:4 /);
  assert.deepEqual(loop.closeIngameMenu(), { mode: -1, fired: null, state: null }, 'nothing armed, nothing fires (the IngameClose default leg)');
  for (const [name, res] of [['inven-use', loop.invenUse(0, 5)], ['inven-pass', loop.invenPass(0, 5, 0)], ['inven-merge', loop.invenMerge(0, 1)], ['inven-merge-pop', loop.invenMergePopClose()]]) {
    assert.equal(res.fired, null, name);
    assert.match(res.refusal, new RegExp('^rop6-verb-held:' + name + ':4 '));
  }
  const r = loop.tick();
  assert.deepEqual({ status: r.status, holdField: r.holdField }, { status: 'running', holdField: 4 });
  assert.deepEqual(loop.crossState().path, ['map-first-slot:1011'], 'no other script ran during the hold');
  assert.deepEqual(loop.executedBlocks().slice(-1), [1011]);
  loop.preloadFieldBytes(f4, 4);
  assert.equal(loop.tick().block, 4000, 'the owed band fires first');
  assert.equal(loop.holdField(), null);
});

test('play: [P6-C04] a HUD close armed BEFORE the hold does not dispatch during it —refused BY NAME, side-effect free (the mot stays armed), the owed band fires first (the device cannot pend a HUD close into an event: the HUD form lives only in IngameMain state 0, MakeIngameForm @0x1c8c80, and the arm dispatches only in state 1, cmp r3,#1 @0x1c7756)', async () => {
  const b = await boot();
  const f0 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_0.bin')));
  const f1 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_1.bin')));
  const f4 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_4.bin')));
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.preloadFieldBytes(f0, 0);
  loop.loadFieldBytes(f1, 1);
  loop.startEpisode({ epiNum: 0, goalIdx: 1 });
  assert.equal(loop.mapFirstScript().fired, 1011);
  b.gameSwitch.headSeq = 4; // a mode-2 close now FIRES 4 + band (the op196(1,4) shape of H-AU2)
  assert.equal(loop.openIngameMenu(2).armed, true, 'armed before the hold (1011 has not run yet)');
  assert.equal(loop.tick().holdField, 4, '1011 drains into ChangeMap(4): the moment holds with the close still armed');
  const c = loop.closeIngameMenu();
  assert.deepEqual({ mode: c.mode, fired: c.fired, state: c.state, mot: c.mot, held: c.held }, { mode: null, fired: null, state: null, mot: 2, held: 4 });
  assert.match(c.refusal, /^rop6-verb-held:menu-close:4 /);
  assert.equal(loop.menuState().mot, 2, 'side-effect free: the close stays armed');
  assert.equal(loop.tick().holdField, 4);
  assert.deepEqual(loop.crossState().path, ['map-first-slot:1011'], 'nothing dispatched during the hold');
  loop.preloadFieldBytes(f4, 4);
  assert.equal(loop.tick().block, 4000, 'the owed band fires first');
  assert.deepEqual(loop.closeIngameMenu(), { mode: 2, fired: 4, state: null }, 'after the moment the armed close dispatches as before (IngameClose mode 2)');
});

test('play: [P6-C04] holdUnshownField (the host record lane): with NO field shown the moment waits for its record too; a walker without it keeps the immediate never-loaded leg (H-AV24-4)', async () => {
  const b = await boot();
  const f4 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_4.bin')));
  const walker = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  walker.loadDefOffset(2000, false);
  walker.startBlock(1011);
  let r = walker.tick();
  assert.deepEqual({ status: r.status, block: r.block, via: r.via, staleField: r.staleField }, { status: 'cross', block: 2000, via: 'show-field', staleField: 4 }, 'the walker default: fired at once, named and counted');
  assert.equal(walker.crossState().staleFires, 1);
  const host = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, holdUnshownField: true });
  host.loadDefOffset(2000, false);
  host.startBlock(1011);
  r = host.tick();
  assert.deepEqual({ status: r.status, holdField: r.holdField, holdFrames: r.holdFrames }, { status: 'running', holdField: 4, holdFrames: 1 });
  assert.equal(host.swapNeed(), 4);
  assert.deepEqual(host.crossState().path, []);
  const v = host.mapFirstScript();
  assert.deepEqual({ pending: v.pending, map: v.map, record: v.record }, { pending: true, map: 4, record: true });
  host.preloadFieldBytes(f4, 4);
  r = host.tick();
  assert.deepEqual({ status: r.status, block: r.block, via: r.via }, { status: 'cross', block: 4000, via: 'map-first' });
  assert.deepEqual({ loaded: host.fieldState().loaded, fieldNo: host.fieldState().fieldNo, band: host.fieldState().band }, { loaded: true, fieldNo: 4, band: 4000 });
  assert.equal(host.crossState().staleFires, 0);
});

test('play: [P6-C04] host H1+H2 record lane (src/packs/rop6/host/): a rejected fetch or a fulfilled-but-refused record reports rop6-field-load-failed and never fires; the per-frame hold re-ask behind rop6RecordInflight + RB gate evicts refused bytes, re-fetches, and fires the target band once', async () => {
  const b = await boot();
  const { createRoP6SlmResolver } = await import("../../../src/packs/rop6/render/field.js");
  const { createRoP6FetchGate } = await import("../../../src/packs/rop6/core/session-resilience.js");
  const playSessionSrc = fs.readFileSync(path.join(HERE, '..', 'src', 'packs', 'rop6', 'host', 'play-session.js'), 'utf8');
  const frameSrc = fs.readFileSync(path.join(HERE, '..', 'src', 'packs', 'rop6', 'host', 'frame-input.js'), 'utf8');
  const assetsSrc = fs.readFileSync(path.join(HERE, '..', 'src', 'packs', 'rop6', 'host', 'assets-prefetch.js'), 'utf8');
  assert.match(playSessionSrc, /createRoP6PlayLoop\(\{[^}]*holdUnshownField:\s*true\s*,?\s*\}\)/, 'H1: createRoP6PlayLoop opts in to holdUnshownField');
  assert.match(frameSrc, /if \(hf6 && !hf6\.art\) rop6PreloadRecord\(hf6\.map\);/, 'H2: the play tick re-asks the record during a record hold');
  const slmChunk = assetsSrc.slice(assetsSrc.indexOf('let rop6SlmIndexP ='), assetsSrc.indexOf('let field1Bytes = null;'));
  const preloadChunk = assetsSrc.slice(assetsSrc.indexOf('const rop6PreloadRecord = (m) => {'), assetsSrc.indexOf('const rop6PreloadFrontier = () => {'));
  assert.ok(slmChunk.length > 200 && preloadChunk.length > 200, 'host record chunks found');
  const idx0 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '0.bin')));
  const f0 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_0.bin')));
  const f1 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_1.bin')));
  const f4 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_4.bin')));
  const f5 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_5.bin')));
  for (const kind of ['fetchReject', 'decodeRefused']) {
    let nowMs = 0;
    const gate = createRoP6FetchGate({ now: () => nowMs });
    let map4Fixed = false;
    let map4Requests = 0;
    const fetchBytes6 = (rel) => gate.run(rel, async () => {
      if (rel === 'blobs/slm.png/0.bin') return idx0;
      if (rel === 'blobs/slm.png/1_4.bin') {
        map4Requests += 1;
        if (!map4Fixed && kind === 'fetchReject') throw new TypeError('Failed to fetch');
        if (!map4Fixed && kind === 'decodeRefused') return f5;
        return f4;
      }
      throw new Error(`unexpected:${rel}`);
    });
    const play = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, holdUnshownField: true });
    play.preloadFieldBytes(f0, 0);
    play.loadFieldBytes(f1, 1);
    const canvas = { dataset: {} };
    const rop6Resident = new Set([0, 1]);
    const rop6RecordInflight = new Set();
    const rop6CeFieldBytes = new Map([[0, f0], [1, f1]]);
    const refusalOf = (e) => String(e && e.message ? e.message : e);
    const rop6PreloadRecord = new Function(
      'fetchBytes6', 'createRoP6SlmResolver', 'play', 'canvas', 'rop6Resident', 'rop6RecordInflight', 'rop6CeFieldBytes', 'refusalOf', 'BoundedAssetCache', 'ROP6_MEM_BUDGET', 'rop6FieldBytesMap', 'getPlay',
      `${slmChunk}\nconst h = { rop6SlmRecord, rop6SlmRecords, rop6CeFieldBytes: rop6FieldBytesMap };\n${preloadChunk}\nreturn rop6PreloadRecord;`,
    )(fetchBytes6, createRoP6SlmResolver, play, canvas, rop6Resident, rop6RecordInflight, rop6CeFieldBytes, refusalOf, __ROP6_BoundedAssetCache, __ROP6_packMemoryBudget(6), rop6CeFieldBytes, () => play);
    play.startEpisode({ epiNum: 0, goalIdx: 1 });
    assert.equal(play.mapFirstScript().fired, 1011, `${kind}: armed slot fires after map 0 swaps in`);
    let r = play.tick();
    assert.deepEqual({ status: r.status, holdField: r.holdField, holdFrames: r.holdFrames }, { status: 'running', holdField: 4, holdFrames: 1 });
    // Frame 1: k:'map' emit + hold re-ask; rop6RecordInflight dedupes the second call in the same frame.
    for (const e6 of play.events()) if (e6.k === 'map' && Number.isInteger(e6.args?.[0])) rop6PreloadRecord(e6.args[0]);
    const hf1 = play.holdField();
    if (hf1 && !hf1.art) rop6PreloadRecord(hf1.map);
    assert.equal(rop6RecordInflight.has(4), true, `${kind}: deduped while the ask is in flight`);
    await new Promise((res) => setTimeout(res, 0));
    assert.equal(map4Requests, 1, `${kind}: one network request fired for the two synchronous asks`);
    assert.equal(rop6RecordInflight.has(4), false, `${kind}: in-flight cleared`);
    assert.equal(play.fieldLoadState(4).record, 'failed', `${kind}: loop load state records failure`);
    // Frame 2 (while failed): play.tick() reports rop6-field-load-failed and never fires a band.
    r = play.tick();
    assert.equal(r.status, 'seam');
    assert.equal(r.holdField, 4);
    assert.equal(r.refusal.name, 'rop6-field-load-failed:4:record');
    assert.match(r.refusal.why, kind === 'fetchReject' ? /Failed to fetch/ : /rop6-field-record-uid-mismatch/);
    assert.deepEqual(play.crossState().path, ['map-first-slot:1011'], `${kind}: no fire while failed`);
    assert.equal(play.crossState().staleFires, 0);
    assert.equal(play.ingameArm(), 1);
    if (kind === 'fetchReject') assert.equal(gate.notice(), 'offline', 'RB notice strip is live');
    // Recovery: source repaired / link comes back, and the hold re-asks rop6PreloadRecord(4).
    map4Fixed = true;
    gate.reset();
    const hf2 = play.holdField();
    assert.ok(hf2 && !hf2.art);
    rop6PreloadRecord(hf2.map);
    await new Promise((res) => setTimeout(res, 0));
    assert.equal(map4Requests, 2, `${kind}: re-asked once after recovery`);
    assert.equal(rop6Resident.has(4), true, `${kind}: marked resident on landing`);
    assert.equal(canvas.dataset.rop6Resident, 'x4+4:4000', `${kind}: failed ask then valid landing`);
    assert.equal(play.fieldLoadState(4).record, 'resident');
    assert.equal(play.fieldLoadState(4).failure, null);
    r = play.tick();
    assert.deepEqual({ status: r.status, block: r.block, via: r.via }, { status: 'cross', block: 4000, via: 'map-first' }, `${kind}: one fire after the landing`);
    assert.deepEqual(play.crossState().path, ['map-first-slot:1011', 'map-first:4000']);
    assert.equal(play.crossState().staleFires, 0);
    assert.equal(play.holdField(), null);
  }
});

test('play: [p6-AO] fieldScreenTap: one screen coordinate runs the WHOLE engine leg —HitTest @0x1aaf58, the ring arm @0x1ac96c/@0x1aca94, the fire @0x1aca80 —and the ring DIES after its set-135 cuts', async () => {
  const b = await boot();
  const { parseRoP6SpriteSet } = await import("../../../src/packs/rop6/render/sprite.js");
  const f135 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'sprite.png', '1_135.bin')));
  const sprites = new Map([[0x87, parseRoP6SpriteSet(f135, 0x87)]]);
  const f1 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_1.bin')));
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, sprites });
  const naked = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  assert.match(naked.fieldScreenTap(10, 10).refusal, /^rop6-screen-tap-no-field/, 'without a shown field the verb names (never throws)');
  loop.loadFieldBytes(f1, 1);
  const v = loop.fieldView();
  assert.ok(v && Array.isArray(v.objects) && v.objects.length > 0, 'the loop built the field view (live real rects, @0x1ad368 fold)');
  const o = v.objects.find((c) => c.uid === 2);
  assert.ok(o, 'the uid-2 child is on the view');
  const t = loop.fieldScreenTap(o.real.x + 5, o.real.y + 5);
  assert.equal(t.fired, 2020, 'the same fire the object-id lane answers (record u32@+0x2c + band @0x177990)');
  assert.equal(t.ring.kind, 0, '__SetTouchEffectParam @0x1ac920 arms the Object ring (motion 0 into set 135 @0x1ac976)');
  // a point outside the field's own bounds: the first-hit walk can never reach
  // it (record x/y are field-space, the table clamps inside the field header).
  const mp = { x: (v.header.w | 0) + 10000, y: (v.header.h | 0) + 10000 };
  const m = loop.fieldScreenTap(mp.x, mp.y);
  assert.equal(m.fired, null, 'a non-eventable child never fires (@0x1aca70 cmp #0/blt —GetScriptNumber<0 or no event flag)');
  assert.ok(m.noEvent || /tap-miss/.test(String(m.refusal || '')), `the miss is NAMED (${JSON.stringify(m.refusal)})`);
  assert.equal(m.ring.kind, 1, '...and STILL arms the Miss ring (@0x1aca9a/@0x1acabc)');
  // the ring LIFE: 12 cuts of kind 1 (set 135 data[1].cutCount = 12), stepped per DRAW.
  const counts = sprites.get(0x87).spriteDatas.map((d) => d.cutCount);
  assert.deepEqual(counts, [12, 12, 24], 'the shipped set-135 cut counts 12/12/24 (AH)');
  let ringOp = null;
  for (let i = 0; i < 12; i += 1) {
    const sv = loop.sceneView();
    ringOp = sv.ringOp;
    assert.ok(ringOp && ringOp.set === 0x87, `draw ${i}: the ring paints as a set-135 sprite op`);
  }
  assert.equal(loop.sceneView().ringOp, null, 'DrawTouchEffect @0x1ab704-@0x1ab716: after the last cut the release leg clears it');
});

test('play: [p6-AO] THE TALK PORTRAIT WEARS WHAT THE STORE WEARS —SetTalkCharCos @0x16149c from the SET_13 word, GetCosData @0x151eb9 with the buy->wear fallback, matched-set layers', async () => {
  const { parseRoP6CostumeCatalog, roP6CostumeLayerSet } = await import("../../../src/packs/rop6/render/costume.js");
  const gs = createRoP6GameSwitch({ charCount: 3 });
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE, gameSwitch: gs });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  // no catalogue attached: the lane refuses BY NAME, never throws
  loop.startBlock(2014);
  let nameId = null;
  for (let i = 0; i < 120; i += 1) {
    const r = loop.tick();
    if ((r.waits || []).includes('text')) {
      const p = loop.published.print;
      if (p && Number.isInteger(p.nameId) && p.nameId >= 0) { nameId = p.nameId; break; }
      loop.advanceText();
    }
  }
  assert.ok(nameId !== null, 'a real speaker is published (op64 s16@8 —2014 opens on chars 0 and 6)');
  let tp = loop.talkPortrait();
  assert.match(String(tp.refusal), /rop6-portrait-no-catalog/, 'without the parsed catalogue the plan refuses by name');
  const info = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'costume.png', '0.bin')));
  const records = [];
  for (let k = 0; k < 28; k += 1) records.push(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'costume.png', `1_${k}.bin`))));
  const cat = parseRoP6CostumeCatalog({ info, records });
  assert.deepEqual(loop.setCostumeCatalog(cat), { attached: true });
  tp = loop.talkPortrait();
  assert.ok(tp.portrait, `the plan resolved (${tp.refusal})`);
  assert.equal(tp.portrait.charId, nameId);
  // the model word: SET_13 row s16@+6 (@0x1614dc add lsl#4 stride 16, @0x1614e0 -> InitCostumeModel @0x145c54)
  const s13 = b.tables.sheets.SET_13;
  const dv13 = new DataView(s13.rows.buffer, s13.rows.byteOffset + nameId * s13.stride, s13.stride);
  assert.equal(tp.portrait.modelIdx, dv13.getInt16(6, true), 'the model index is the CHAR TABLE word, read the way the method reads it');
  assert.ok(tp.portrait.layers.length >= 1, `static layers: ${tp.portrait.layers.length}`);
  for (const l of tp.portrait.layers) {
    assert.ok(Number.isInteger(l.baseSet) && Number.isInteger(l.set), 'each layer carries its base set (rec+8 @0x1451de) and the matched set (GetLayerMatchedImageSetIndex @0x143349; -1 = the KILL leg @0x1452a6, honest)');
  }
  // the equipped value: GetCosData(i, a, what=1) @0x151eb9 = buy[a+2i] with the
  // -1 fallback to wear (@0x151ef2-@0x151efa); fresh store: buy is -1
  // (@0x151e72), wear is 0 (@0x151e6a) —the plan answers with the WEAR words,
  // and the layer set is the matched-set leg (GetLayerMatchedImageSetIndex
  // @0x143349, -1 = the kill @0x1452a6). Equip through the store (SetCosData
  // mode 1 @0x1520f2-@0x1520fe): the plan moves.
  const model = cat.models.find((m) => m.index === tp.portrait.modelIdx);
  assert.ok(model, 'the SET_13 word names a catalogued model');
  for (const l of tp.portrait.layers) {
    assert.ok(l.partLink >= 0 && l.partLink < 2, `partLink is one of the two SetTalkCharCos slots (@0x1614f8/@0x161514) —got ${l.partLink}`);
    assert.equal(l.costumeIdx, gs.costume.wear[l.partLink + 2 * nameId], 'fresh store: the buy -1 falls back to the wear word');
    assert.equal(l.set, roP6CostumeLayerSet(cat, model, l.partLink, l.costumeIdx, l.layer), 'the layer set is the module answer, not an invention');
  }
  for (const l of tp.portrait.layers) gs.costume.buy[l.partLink + 2 * nameId] = 1;
  const tp2 = loop.talkPortrait();
  for (const l of tp2.portrait.layers) {
    assert.equal(l.costumeIdx, 1, 'equipping lands in the plan through the SAME store the save lane encodes');
    assert.equal(l.set, roP6CostumeLayerSet(cat, model, l.partLink, 1, l.layer));
  }
});

// ---------------------------------------------------------------------------
// [p6-AS] H-AX2/H-AU2: op220/op223 played for real —the clear pool, the
// big-goal array, and the hub-31 prologue completions {101, 102, 120}
// ---------------------------------------------------------------------------

test('play: [p6-AS] the chapter drain ARMS rows 0+7 —op220(0)/op220(7)@2101 latch the clear pool by type', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  assert.equal(loop.getClearGoalState(0), 0, 'fresh: row 0 unlisted');
  assert.equal(loop.startBlock(2009).status, 'running');
  const { r, seen, taps } = await routeDrive(loop);
  assert.equal(r.status, 'done');
  assert.deepEqual(seen, [2009, 2100, 2101]);
  assert.equal(taps, 40);
  // block 2101 carries op220(0) then op220(7): row 0 is type-0 (firstScript
  // 1010), row 7 type-1 (ordinal 1) —BOTH latch clear 1 through the joined
  // tail (@0x152d72-94), each through its own type leg.
  assert.equal(loop.getClearGoalState(0), 1, 'op220(0)@2101 armed the type-0 row');
  assert.equal(loop.getClearGoalState(7), 1, 'op220(7)@2101 armed the type-1 row');
  assert.equal(b.gameSwitch.getGoalState(0), 1, 'the @0x31374 bit rode along (@0x152d3c)');
  assert.equal(b.gameSwitch.getGoalState(7), 1);
  // [GS+6] is fresh -1 (startBlock never arms an episode), so op220(0)'s str
  // @0x152e26 REFUSED the footgun —the pointer array is untouched while the
  // latches (which need no episode) still landed.
  assert.ok(b.gameSwitch.bigGoal.every((w) => w === 0), 'no big-goal write without an episode');
  assert.equal(b.gameSwitch.tailSlot, 0, 'strh 0 over fresh -1 (slot!=idx, so Init ran first @0x152e0c)');
});

test('play: [p6-AS] op220\u2019s positive str is REAL —startEpisode(epi 0) + block 4002 writes bigGoal[0]=1, slot=1, clear 1+8', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  assert.equal(loop.startEpisode({ epiNum: 0, goalIdx: -1 }).hubMap, 1, 'the FALSE arm sets [GS+6]=0 (hub 1)');
  assert.equal(loop.startBlock(4002).status, 'running');
  const d = await driveEarned(loop);
  assert.equal(d.r.status, 'done');
  assert.equal(d.taps, 3, '4002 is three dialogue taps + the two goal ops');
  // block 4002: op220(1) (type-0, firstScript 1011) then op220(8) (type-1).
  assert.equal(loop.getClearGoalState(1), 1);
  assert.equal(loop.getClearGoalState(8), 1);
  assert.equal(loop.bigGoalIdx(0), 1, 'str idx @0x152e26 —THE positive writer, through real play');
  assert.equal(b.gameSwitch.tailSlot, 1, 'strh @0x152e1c');
  assert.equal(b.gameSwitch.bigGoal[1], 0, 'only the current episode word moved');
});

// the hub-31 FALSE-arm walk: spine taps + the two ingame-menu mode-2 closes.
// op196(1,4)@34002/@35002 arms headSeq=4 ([GS+0x330] @0x14b356); each close
// fires 4+band (IngameClose @0x15e1a0 -> RunEventScript @0x15e1a8) —34004
// then 35004 —and the dones ride op73/select lanes. No verdicts anywhere.
// [P6-C04] the walk's ChangeMap targets outside 31..35 (32004 -> 26, 34004 -> 155, 35005 -> 36)
// are resident like every record on the device; 35005's ChangeMap(36) (unlocked, offset 35000)
// now fires map 36's band head 36000 (`ldr r1,[r3,#0x20]` @0x1c90c2), whose 36002 arms rows 41
// and 56 (op220). The old walk's final 35000 was HL-04 itself: the stale replay of map 35's
// band after the 600-tick hold.
async function walkHub31() {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  for (const n of [26, 31, 32, 33, 34, 35, 36, 155]) {
    const f = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', `1_${n}.bin`)));
    if (n === 31) loop.loadFieldBytes(f, n);
    else loop.preloadFieldBytes(f, n);
  }
  const seen = [];
  const note = () => { if (loop.block !== seen[seen.length - 1]) seen.push(loop.block); };
  assert.equal(loop.startEpisode({ epiNum: 1, goalIdx: -1 }).hubMap, 31);
  loop.mapFirstScript();
  let taps = 0;
  const leg = async () => {
    let r = null;
    for (let i = 0; i < 20000; i += 1) {
      r = loop.tick();
      note();
      const waits = r.waits || [];
      if (waits.includes('text')) { taps += 1; loop.advanceText(); }
      else if (waits.includes('choice')) { taps += 1; loop.answerChoice(0); }
      else if (waits.includes('itempop')) { taps += 1; loop.closePopup(); }
      else if (waits.includes('printpopup')) loop.resolvePrintPopup();
      if (r.status === 'done' || r.status === 'refused' || r.status === 'seam') break;
    }
    assert.equal(r.status, 'done', 'every leg drains on taps alone (a stall here is a verdict/seam leak)');
    return r;
  };
  note();
  await leg(); // 31000 -> ... -> 34000 (120 done, 101 armed)
  assert.equal(b.gameSwitch.headSeq, 4, '34002 op196(1,4) armed the menu return ([GS+0x330] @0x14b356)');
  const menu = () => {
    assert.equal(loop.openIngameMenu(2).armed, true);
    assert.deepEqual(loop.closeIngameMenu(), { mode: 2, fired: 4, state: null });
  };
  menu(); // 4 + 34000 = 34004 -> op73 -> 34005 (101 done) -> map 35
  await leg();
  assert.equal(b.gameSwitch.headSeq, 4, '34004 op196(0,4) consumed the return, 35002 op196(1,4) re-armed it (one-shot)');
  menu(); // 4 + 35000 = 35004 -> select row 0 -> 35005 (102 done)
  await leg();
  assert.equal(b.gameSwitch.headSeq, -1, '35004 op196(0,4) consumed the return —the menu fires once per arming');
  return { b, loop, seen, taps };
}

test('play: [p6-AS] H-AU2 —the hub-31 prologue completes rows {101,102,120} (spine + two menu closes, no verdicts)', async () => {
  const { b, loop, seen, taps } = await walkHub31();
  assert.deepEqual(seen, [31000, 32000, 32004, 32007, 32008, 33000, 33003, 34000, 34004, 34005, 35000, 35004, 35005, 36000],
    'the spine: op73 dispatch (32008), menu-fire dispatch (34004/35004), select row 0 (35005)');
  assert.ok(taps > 200, `${taps} player taps drove the walk (the loop earned nothing alone)`);
  const path = loop.crossState().path;
  assert.ok(path.includes('menu-fire:2:34004'), 'the mode-2 close fired 4+34000 (headSeq from op196(1,4)@34002)');
  assert.ok(path.includes('menu-fire:2:35004'), 'the mode-2 close fired 4+35000 (headSeq from op196(1,4)@35002)');
  assert.ok(path.includes('select-answer:35005'), '35004 row 0 branch 5 + band');
  assert.equal(loop.getClearGoalState(101), 2, 'op223(101)@34005');
  assert.equal(loop.getClearGoalState(102), 2, 'op223(102)@35005');
  assert.equal(loop.getClearGoalState(120), 2, 'op223(120)@32008');
  assert.equal(loop.getClearGoalState(41), 1, 'op220(41)@36002 arms the next mission (map 36 band head 36000 -> 36002)');
  assert.equal(loop.getClearGoalState(56), 1, 'op220(56)@36002 arms its small goal');
  for (let g = 0; g < 278; g += 1) {
    if (g === 41 || g === 56 || g === 101 || g === 102 || g === 120) continue;
    assert.equal(b.gameSwitch.getClearGoalState(g), 0, `row ${g} untouched —the walk wrote exactly five rows`);
  }
  assert.equal(loop.bigGoalIdx(1), 41, 'op220(41)@36002 stores the big-goal pointer (THEATER GameSwitch::SetGoalState @0x1a3b00: str.w r4,[r5,r3,lsl #2] @0x1a3c22, r3 = ldrsh [GS+0xa] @0x1a3c1c + 4)');
  assert.equal(b.gameSwitch.tailSlot, 41, 'op220(41)@36002 stores the tail slot (THEATER strh r4,[r5,r3] @0x1a3c1a, r3 = 0x31b02)');
});

test('play: [p6-AS] the menu listing input grows as the story is played —epi-1 missions go {} -> {101,102,120}, then survive save/load', async () => {
  const b = await boot();
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  const s15 = b.tables.sheets.SET_15;
  const s16 = b.tables.sheets.SET_16;
  const modelOf = (cont) => roP6EpisodeRowsModel({
    records: s15.rows, count: s15.count, textAt: (o) => getRoP6Text(b.tables, o),
    goalRecords: s16.rows, goalCount: s16.count,
    clearStateOf: (g) => loop.getClearGoalState(g),
    bigGoalIdxOf: (e) => loop.bigGoalIdx(e),
    continueOf: () => cont,
    epiStateOf: (i) => loop.epiState(i), // [p6-AS step 11] §13: the struct gate reads EpiState live
  });
  assert.deepEqual(modelOf(false).rows[1].listedMissions, [], 'fresh: nothing listed (clear 0 everywhere)');
  // [p6-AS step 11] the §13 STRUCT gate: rows list only inside an OPENED
  // episode (tbh @0x18bd04 case 0 frees state-0 structs @0x18bf80), and
  // goal rows bind by STRUCT POSITION (ldr [vec+g*4] @0x18bda6, gated g <
  // struct-count @0x18bd9e) — so the test opens the PREFIX {0,1} in
  // order (the offline unlock order; opening 1 alone would bind epi 0's
  // rows to epi 1's tab). The opener is the shipped free purchase
  // (task 22, price 0 = the offline design — SetEpiState @0x199e76);
  // then the walk's op220/223 arms drive the listing growth below.
  for (const epi of [0, 1]) {
    const buy = loop.net.purchase({ epiIdx: epi });
    assert.equal(buy.result, 0);
  }
  assert.equal(loop.epiState(1), 2, 'the purchase opened episode 1 (state 2 -> struct appends)');
  // replay the hub-31 walk on THIS loop (same legs as walkHub31, staged so
  // the mid-walk current-marker is observable).
  for (const n of [26, 31, 32, 33, 34, 35, 36, 155]) {
    const f = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', `1_${n}.bin`)));
    if (n === 31) loop.loadFieldBytes(f, n);
    else loop.preloadFieldBytes(f, n);
  }
  loop.startEpisode({ epiNum: 1, goalIdx: -1 });
  loop.mapFirstScript();
  let d = await driveEarned(loop);
  assert.equal(d.r.status, 'done');
  // mid-walk: 120 done, 101 armed-and-current (bigGoal[1]==101), 102 unlisted.
  assert.deepEqual(modelOf(false).rows[1].listedMissions.map((m) => m.goalIdx).sort((x, y) => x - y), [101, 120]);
  assert.equal(loop.bigGoalIdx(1), 101, '34002 op220(101) str-ed the pointer');
  const marked = modelOf(true).rows[1].listedMissions;
  assert.equal(marked.find((m) => m.goalIdx === 101).itemState, 2, 'the current row marks (big==101)');
  assert.equal(marked.find((m) => m.goalIdx === 120).itemState, 1, 'the done row does not');
  // [p6-AS step 3] H-AX6: the same byte 2 through the WIRING (continueOf rides
  // createRoP6EpisodeWiring —the current marker shows, not byte 1 everywhere).
  const wireMid = createRoP6EpisodeWiring({ tables: b.tables, loop, continueEpi: 1 });
  assert.equal(wireMid.model.rows[1].listedMissions.find((m) => m.goalIdx === 101).itemState, 2, 'wired continueOf(1): row 101 marks byte 2 mid-walk');
  // a REAL save here carries the envelope epi the continue gate reads.
  assert.equal(loop.doSave({ chapter: 1 }).saved, true);
  const savedEpi = JSON.parse(store.get(`${ROP6_SAVE_NS}save`)).epi.n;
  assert.equal(savedEpi, 1, 'the envelope epi is the played episode (H-AX3 continueEpi input)');
  // finish the walk through the two menu closes.
  for (let i = 0; i < 2; i += 1) {
    loop.openIngameMenu(2);
    loop.closeIngameMenu();
    d = await driveEarned(loop);
    assert.equal(d.r.status, 'done');
  }
  assert.deepEqual(modelOf(false).rows[1].listedMissions.map((m) => m.goalIdx).sort((x, y) => x - y), [41, 101, 102, 120]);
  // and the earned states survive a save -> load round trip (cg + D slot + bg).
  const env = serializeRoP6Save(b.gameSwitch, new Uint8Array([1]), 1);
  const back = installRoP6Save(JSON.stringify(env)).gs;
  assert.equal(back.getClearGoalState(101), 2);
  assert.equal(back.getClearGoalState(102), 2);
  assert.equal(back.getClearGoalState(120), 2);
  assert.equal(back.getClearGoalState(41), 1);
  assert.equal(back.getBigGoalIdxByEpiNum(1), 41);
  assert.equal(back.tailSlot, 41, 'the D slot rode the D payload');
  assert.equal(back.getGoalState(101), 2, 'the @0x31374 pool rides the D 0x2ef leg (SaveDData @0x153be2 —gate AV1l DEFECT 1, not session-only)');
});

test('play: [p6-AS] H-AX3 —the episode wiring routes live intents: fresh gate, chapter growth, row-0 Start fires 1010', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  const menuForms = parseRoP6MenuForms({
    infoBytes: new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'gameui.png', '0.bin'))),
    formBytes28: new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'gameui.png', '1_27.bin'))),
    formBytes25: new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'gameui.png', '1_24.bin'))),
  });
  assert.equal(menuForms.form28.formId, 28, 'the staged blob parses to form 28 (fail-closed on mismatch)');
  assert.equal(menuForms.form25.formId, 25);
  const wire = (epi) => createRoP6EpisodeWiring({ tables: b.tables, loop, continueEpi: epi, menuForms });
  // fresh: the clear-gate lists nothing; the row tap + continue entry refuse.
  let w = wire(-1);
  assert.deepEqual(w.model.rows[0].listedMissions, []);
  assert.equal(w.tapMissionRow(150, 260).refusal, 'rop6-ui-episode-row-unlisted');
  assert.equal(w.tapEpisodeEntry('continue').refusal, 'rop6-ui-episode-entry-no-continue-file');
  assert.equal(w.tapEpisodeEntry('new').startResult.fired.hubMap, 1, 'new = the FALSE arm (hub 1, slot -1)');
  const ccr = w.mainmenu.continueCell.rect; // the shipped form-25 touch cell (no static rects)
  assert.equal(w.tapMainMenuContinue(ccr.x + (ccr.w >> 1), ccr.y + (ccr.h >> 1)).refusal, 'rop6-ui-continue-no-save', 'fresh [GS+6] = -1: nothing to resume');
  // [p6-AS step 11] the §13 STRUCT gate: open epi 0 the shipped free
  // way (task-22 purchase -> SetEpiState(0,2) @0x199e76) so the walked
  // arms list; the fresh gate above still pins the unopened world.
  const buy0 = loop.net.purchase({ epiIdx: 0 });
  assert.equal(buy0.result, 0);
  assert.equal(loop.epiState(0), 2);
  // play the chapter: row 0 (type-0) lists; row 7 (type-1) does NOT (the
  // mains vector pushes type-0 only @0x18bdaa —sides are another surface).
  loop.startBlock(2009);
  const d = await driveEarned(loop);
  assert.equal(d.r.status, 'done');
  w = wire(-1);
  assert.deepEqual(w.model.rows[0].listedMissions.map((m) => m.goalIdx), [0]);
  const rows = w.missionRows();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].goalIdx, 0);
  assert.equal(rows[0].itemState, 1, 'no continue file -> the current marker stays off');
  // the Start twin routes to play.startEpisode (TRUE arm) and the armed
  // slot fires 1010 through mapFirstScript.
  const tap = w.tapMissionRow(rows[0].startTwin.x + 2, rows[0].startTwin.y + 2);
  assert.equal(tap.started, true);
  assert.equal(tap.twin, 'start');
  assert.equal(tap.startResult.fired.goal.firstScript, 1010, 'SET_16[0] word+8');
  const f0 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_0.bin')));
  const f1 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_1.bin')));
  assert.equal(loop.loadFieldBytes(f0, 0).loaded, true);
  assert.equal(loop.loadFieldBytes(f1, 1).loaded, true);
  const mf = loop.mapFirstScript();
  assert.equal(mf.fired, 1010);
  assert.equal(mf.via, 'map-first-slot');
});

// [p6-AS step 3] H-AY2/H-AY3/H-AZ1/H-AZ2: talk placement + the talent finger
// inputs, played for real. driveToTalk drains a block answering tap waits and
// stops at the first frame whose events satisfy pred (event-driven: no tap
// counts, no script-position guessing).
async function driveToTalk(loop, pred) {
  for (let i = 0; i < 20000; i += 1) {
    const r = loop.tick();
    const evs = loop.events();
    if (pred(evs, r)) return { r, evs };
    const waits = r.waits || [];
    if (waits.includes('text')) loop.advanceText();
    else if (waits.includes('choice')) loop.answerChoice(0);
    else if (waits.includes('itempop')) loop.closePopup();
    else if (waits.includes('printpopup')) loop.resolvePrintPopup();
    if (r.status === 'done' || r.status === 'refused' || r.status === 'seam') return { r, evs };
  }
  assert.fail('driveToTalk cap hit (20000 frames)');
}

test('play: [p6-AS step 3] H-AY2 —block 2009 places char 0 (slot/motion/flag = sxtb(cmd+9/+11/+10)), op131 re-motions 7->2, op130 leaves to the {2,2,2} default', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  assert.deepEqual(loop.talkPlacement(0), { slot: 2, motion: 2, flag: 2, y: 0 }, 'fresh: the {2,2,2} default, charPosY 0');
  loop.startBlock(2009);
  // the second op129[0,2,2,7]: motion 7 lands (differs from the default).
  let d = await driveToTalk(loop, (evs) => evs.some((e) => e.k === 'talk-char' && e.op === 129 && e.talk.char === 0 && e.talk.motion === 7));
  const e129 = d.evs.find((e) => e.k === 'talk-char' && e.op === 129 && e.talk.motion === 7);
  assert.deepEqual(e129.talk, { char: 0, slot: 2, flag: 2, motion: 7 }, 'the vm resolves sxtb(cmd+8..11) in slot/motion/flag order (@0x14afe4)');
  assert.deepEqual(loop.talkPlacement(0), { slot: 2, motion: 7, flag: 2, y: 0 }, 'op129[0,2,2,7] placed');
  // op131[0,2,2,0]: flag 2, motion 2 —the re-motion lands on the placed char.
  d = await driveToTalk(loop, (evs) => evs.some((e) => e.k === 'talk-char' && e.op === 131 && e.talk.char === 0));
  const e131 = d.evs.find((e) => e.k === 'talk-char' && e.op === 131);
  assert.deepEqual(e131.talk, { char: 0, flag: 2, motion: 2 }, 'op131 resolves char/flag/motion (@0x14af68)');
  assert.deepEqual(loop.talkPlacement(0), { slot: 2, motion: 2, flag: 2, y: 0 }, 'op131 re-motioned 7->2 (slot kept)');
  // op130[0]: char 0 leaves —back to the default by deletion, not by values.
  d = await driveToTalk(loop, (evs) => evs.some((e) => e.k === 'talk-char' && e.op === 130 && e.talk.char === 0));
  assert.deepEqual(d.evs.find((e) => e.k === 'talk-char' && e.op === 130).talk, { char: 0 }, 'op130 resolves the leaving char (@0x14af82)');
  assert.deepEqual(loop.talkPlacement(0), { slot: 2, motion: 2, flag: 2, y: 0 }, 'op130 left char 0');
  // drain to done: every later place/leave cycle resolves, nothing sticks.
  d = await driveToTalk(loop, (evs, r) => r.status === 'done');
  assert.equal(d.r.status, 'done');
  assert.deepEqual(loop.talkPlacement(0), { slot: 2, motion: 2, flag: 2, y: 0 }, '2009 ends with char 0 off-stage (last op is op130)');
  assert.deepEqual(loop.talkPlacement(99), { slot: 2, motion: 2, flag: 2, y: 0 }, 'unknown chars default, never throw');
});

test('play: [p6-AS step 3] H-AY2 —block 17111 places chars 1 + 17, then op133 clears ALL; block 114009 runs op132 (shake) without touching placement', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.startBlock(17111);
  let d = await driveToTalk(loop, (evs) => evs.some((e) => e.k === 'talk-char' && e.op === 129 && e.talk.char === 17));
  assert.deepEqual(loop.talkPlacement(1), { slot: 2, motion: 10, flag: 1, y: 0 }, 'op129[1,2,1,10] placed char 1');
  assert.deepEqual(loop.talkPlacement(17), { slot: 4, motion: 0, flag: 2, y: 0 }, 'op129[17,4,2,0] placed char 17');
  d = await driveToTalk(loop, (evs) => evs.some((e) => e.k === 'talk-char' && e.op === 133));
  assert.deepEqual(d.evs.find((e) => e.k === 'talk-char' && e.op === 133).talk, {}, 'op133 carries the empty clear-all (@0x161960)');
  assert.deepEqual(loop.talkPlacement(1), { slot: 2, motion: 2, flag: 2, y: 0 }, 'op133 cleared char 1');
  assert.deepEqual(loop.talkPlacement(17), { slot: 2, motion: 2, flag: 2, y: 0 }, 'op133 cleared char 17');
  d = await driveToTalk(loop, (evs, r) => r.status === 'done');
  assert.equal(d.r.status, 'done');
  // op132 (SetTalkCharShake @0x161938): runtime jitter —the emit carries
  // no talk operands, and on both shared ticks the ONLY placement effects
  // are the neighboring op129/op131's (129[8,2,2,7]+132, then 132+131[8,2,6]).
  const loop2 = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop2.startBlock(114009);
  let d132 = await driveToTalk(loop2, (evs) => evs.some((e) => e.k === 'talk-char' && e.op === 132));
  assert.equal(d132.evs.find((e) => e.op === 132).talk, undefined, 'the op132 emit resolves no placement operands');
  assert.deepEqual(loop2.talkPlacement(8), { slot: 2, motion: 7, flag: 2, y: 0 }, 'tick 1: the op129[8,2,2,7] alone placed char 8');
  d132 = await driveToTalk(loop2, (evs) => evs.some((e) => e.k === 'talk-char' && e.op === 131 && e.talk.char === 8));
  assert.deepEqual(loop2.talkPlacement(8), { slot: 2, motion: 6, flag: 2, y: 0 }, 'tick 2: the op131[8,2,6] alone re-motioned 7->6');
  d132 = await driveToTalk(loop2, (evs, r) => r.status === 'done');
  assert.equal(d132.r.status, 'done');
});

test('play: [p6-AS step 3] H-AZ1/H-AZ2 —op145 publishes the pair bit + the known-7 stage: block 8360 fingers {7,1} (But1), block 8370 {7,0} (But0)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  assert.deepEqual(loop.talentFinger(), { talentStage: null, talentPair: null }, 'fresh: unknown stage, no pair');
  loop.startBlock(8360);
  const d = await driveToTalk(loop, (evs) => evs.some((e) => e.k === 'talk-lane' && e.op === 145));
  const e145 = d.evs.find((e) => e.k === 'talk-lane' && e.op === 145);
  assert.equal(e145.talentPair, 1, 'the vm publishes u16@+8 low byte (op145[1,0,...] @0x1499c8)');
  assert.deepEqual(loop.talentFinger(), { talentStage: 7, talentPair: 1 }, 'SetState(7) @0x15c7cc + pair 1 (But1 per cbz @0x15b4b8)');
  assert.deepEqual(loop.talkPlacement(5), { slot: 2, motion: 0, flag: 1, y: 0 }, 'the same block placed char 5 (op129[5,2,1,0])');
  const d2 = await driveToTalk(loop, (evs, r) => r.status === 'done');
  assert.equal(d2.r.status, 'done');
  assert.deepEqual(loop.talentFinger(), { talentStage: 7, talentPair: 1 }, 'the known-7 window holds to the scene end (no closer ran)');
  const loop2 = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop2.startBlock(8370);
  const d3 = await driveToTalk(loop2, (evs, r) => r.status === 'done');
  assert.equal(d3.r.status, 'done');
  assert.deepEqual(loop2.talentFinger(), { talentStage: 7, talentPair: 0 }, 'op145[0,0,...]: pair 0 (But0)');
  // [p6-AS step 5] H-BB3: a host-named scene does NOT reset the
  // machine-scoped inputs (the machine persists; the step-3 clear is retired).
  loop2.startBlock(2009);
  assert.deepEqual(loop2.talentFinger(), { talentStage: 7, talentPair: 0 }, 'startBlock keeps the finger inputs (machine persistence)');
});

test('play: [p6-AS step 3] H-AY3 —charPosY rides talkPlacement when the save carries it (fresh = 0)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  assert.equal(b.gameSwitch.charPositions.length, b.tables.sheets.SET_13.count, 'fresh boots size chars by GetCharCnt = SET_13 rows (59 shipped)');
  assert.equal(loop.talkPlacement(1).y, 0, 'fresh = 0 (op134 ships 0 commands)');
  // save-carried: a store with chars round-trips charPositions through the D
  // lane, and a loop over the restored store reads y (GetCharPosition @0x151d84).
  const gs2 = createRoP6GameSwitch({ charCount: 8 });
  gs2.charPositions[1] = -50;
  const back = installRoP6Save(JSON.stringify(serializeRoP6Save(gs2, new Uint8Array(0), 1))).gs;
  assert.equal(back.charPositions[1], -50, 'the D SaveCharPosition lane carries Y (LoadCharPosition @0x151d1d)');
  const b2 = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE, gameSwitch: back });
  const loop2 = createRoP6PlayLoop({ boot: b2, tables: b2.tables, surface: SURFACE });
  assert.equal(loop2.talkPlacement(1).y, -50, 'the restored Y rides talkPlacement.y');
});

// ---------------------------------------------------------------------------
// [p6-AS step 6] the surface-wave loop paths on real blocks (H-CA2/H-CB1/
// H-CC2/H-CD2/H-CE2/H-CF1) —every block below ships the op it names
// ---------------------------------------------------------------------------

async function driveLoopCollect(loop, id, { cap = 6000, verbs = null } = {}) {
  loop.startBlock(id);
  const seen = [];
  let last = null;
  for (let i = 0; i < cap; i += 1) {
    const r = loop.tick();
    last = r;
    seen.push(...loop.events());
    const waits = r.waits || [];
    if (verbs && verbs(waits, r) === 'stop') break;
    if (waits.includes('text')) loop.advanceText();
    else if (waits.includes('choice')) loop.answerChoice(0);
    else if (waits.includes('itempop')) loop.closePopup();
    else if (waits.includes('printpopup')) loop.resolvePrintPopup();
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  return { seen, last };
}

test('play: [p6-AS step 6] H-CA2: block 45005 opens the G1 popup and resumes on the close pair', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.startBlock(45005);
  const seen = [];
  let parked = false;
  for (let i = 0; i < 8000; i += 1) {
    const r = loop.tick();
    seen.push(...loop.events());
    const waits = r.waits || [];
    if (waits.includes('printpopup')) { parked = true; break; }
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
    if (waits.includes('text')) loop.advanceText();
    else if (waits.includes('choice')) loop.answerChoice(0);
  }
  assert.ok(parked, 'block 45005 suspends on the printpopup TAP wait');
  const pop = seen.find((e) => e.k === 'print-popup');
  assert.ok(pop, 'the print-popup emit fired');
  assert.deepEqual(pop.popup, { kind: 'only', title: null, short: 0, hideCancel: false }, 'the H-CA2 show opts');
  loop.resolvePrintPopup(true, 1); // the player tapped the X: confirm=1, pressed=1 (@0x18ead8 legs)
  const r2 = loop.tick(); // the loop drains the session queue into its events
  const closes = loop.events().filter((e) => e.k === 'popup-close');
  assert.equal(closes.length, 1);
  assert.equal(closes[0].confirm, true);
  assert.equal(closes[0].pressed, 1);
  assert.ok(!(r2.waits || []).includes('printpopup'), 'the close pair resumed the script');
});

test('play: [p6-AS step 6] H-CB1: a real op200 unlocks + raises the ceiling from the SET_18 row', async () => {
  const b = await boot();
  // Block 2101 op200(1): row 1 epi 0 —the bit lands, the ceiling stays 0.
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  const { seen } = await driveLoopCollect(loop, 2101);
  assert.ok(seen.some((e) => e.k === 'switch-summary'), 'op200 emits switch-summary');
  assert.equal(loop.gameSwitch().getSwitchSummary(1), 1, 'summary bit 1 set');
  assert.equal(loop.gameSwitch().summaryMaxEpi, 0, 'row 1 epi is 0 (shipped sheet), so the ceiling stays 0');
  // Block 32004 op200(21): row 21 epi 1, so the ceiling raises to 1.
  const loop2 = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop2.startBlock(32004); // op200(21) in straight-line code (no conditional before it)
  let saw = false;
  for (let i = 0; i < 8000; i += 1) {
    const r = loop2.tick();
    if (loop2.events().some((e) => e.k === 'switch-summary')) { saw = true; break; }
    const waits = r.waits || [];
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
    if (waits.includes('text')) loop2.advanceText();
    else if (waits.includes('choice')) loop2.answerChoice(0);
    else if (waits.includes('itempop')) loop2.closePopup();
    else if (waits.includes('printpopup')) loop2.resolvePrintPopup();
  }
  assert.ok(saw, 'block 32004 emits switch-summary');
  assert.equal(loop2.gameSwitch().getSwitchSummary(21), 1);
  assert.equal(loop2.gameSwitch().summaryMaxEpi, 1, 'row 21 epi 1 raises the ceiling (SetMaxEpisodeIdxForSummary @0x1507b4)');
});

test('play: [p6-AS step 6] H-CC2 (+[p6-HUB] G2: the value is constant 1): real unlock ops land in the Extra pools', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  await driveLoopCollect(loop, 5004); // op198(0): kind-0 id 0 value 1 (@0x14b2f2)
  assert.equal(loop.gameSwitch().getSwitchExtra(0, 0), 1, 'block 5004 unlocks kind 0 id 0');
  const loop2 = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  await driveLoopCollect(loop2, 383005); // op112(28, flag 1): kind-2 id 28 (@0x14abb6)
  assert.equal(loop2.gameSwitch().getSwitchExtra(2, 28), 1, 'block 383005 unlocks kind 2 id 28');
  const loop3 = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  await driveLoopCollect(loop3, 2100); // op111(1, flag 0): STILL writes 1 — the value is r3-const @0x19ba54/@0x14abbc, the flag is the stack tail
  assert.equal(loop3.gameSwitch().getSwitchExtra(1, 1), 1, 'block 2100 op111 writes 1 (shipped shape, value const)');
  // The fresh-boot InitChallenge seed: 25 ones from the REAL SET_19 s8 +0x14.
  const { rop6Challenge2BitRead } = await import("../../../src/packs/rop6/core/save.js");
  let ones = 0;
  for (let r = 0; r < 99; r += 1) if (rop6Challenge2BitRead(b.gameSwitch.challenge, 0x386, r) === 1) ones += 1;
  assert.equal(ones, 25, 'the boot seeds 25 newread ones (H-CC2 anchor c, real sheet)');
});

test('play: [p6-AS step 6] H-CD2: the mission getters read the live session over real type-1 legs', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  // Block 2101 op220(7): SET_16 row 7 is type 1, state 1 -> AddSmallGoal(7)
  // + AddHint(7) with the REAL SET_17 (no row links goal 7, so no hints).
  await driveLoopCollect(loop, 2101);
  assert.equal(loop.getGoalState(7), 1, 'GetGoalState @0x1523e0 over the live @0x31374 pool');
  assert.equal(loop.smallGoalSlots()[0], 7, 'small slot 0 = 7 (@0x152928 append)');
  assert.equal(loop.smallGoalSlots().length, 7);
  assert.equal(loop.hintSlots().length, 100);
  assert.equal(loop.hintSlots().every((v) => v === -1), true, 'no SET_17 row links goal 7 (shipped sheet) —no hints list');
  assert.equal(loop.getHintStateByGetIdx(0), -1, 'past the (empty) list refuses');
  assert.equal(loop.epiNum(), -1, 'fresh [GS+6] is -1');
  // The REAL SET_17 adapter feeds AddHint: goal 9 links rows 0,1,2,3.
  const s17 = b.tables.sheets.SET_17;
  const xls17 = {
    count: s17.count,
    linkAt: (r) => new DataView(s17.rows.buffer, s17.rows.byteOffset + r * s17.stride, s17.stride).getInt16(2, true),
  };
  assert.deepEqual(loop.gameSwitch().addHint(9, xls17), [0, 1, 2, 3], 'goal 9 lists rows 0-3 (@0x1529d0, real sheet)');
  assert.equal(loop.getHintStateByGetIdx(0), 1);
  assert.equal(loop.getHintNewByGetIdx(2), 0);
  // Block 2014 op223(7): type 1, state 2 -> clear latch {1->2} (SetHintClear
  // matches nothing —still no rows link 7).
  await driveLoopCollect(loop, 2014);
  assert.equal(loop.getGoalState(7), 2);
  assert.equal(loop.getClearGoalState(7), 2, 'the clear latch followed 1 -> 2');
});

test('play: [p6-AS step 6] H-CE2: saveOpt writes the 9 option bytes and persists them', async () => {
  const b = await boot();
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  const bytes = [0, 1, 1, 0, 40, 50, 60, 0, 0];
  const r = loop.saveOpt(bytes);
  assert.equal(r.saved, true, 'the Opt persist lands (the device Save(3,-1,-1) @0x19c838 on close)');
  assert.deepEqual([...loop.gameSwitch().option], bytes, 'the 9 bytes ride gs.option (SaveOption @0x152f1d order)');
  const back = readRoP6Save(storage).gs;
  assert.deepEqual([...back.option], bytes, 'a reload restores the option bytes');
  assert.equal(loop.saveOpt([1, 2, 3]).saved, false, 'a short payload refuses, never a partial write');
  assert.equal(loop.saveOpt('012345678').saved, false, 'a non-byte payload refuses');
});

test('play: [p6-AS step 6] H-CF1: block 2006 shows the mono window (motion-cosmetic)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  const { seen } = await driveLoopCollect(loop, 2006);
  const mono = seen.find((e) => e.k === 'mono-show');
  assert.ok(mono, 'op70 emits mono-show');
  assert.equal(mono.win, 1, 'op70 r1=1 @0x14a474');
  assert.deepEqual(mono.params, [0x0a, 0x1e, 0x0a], 'params past the text offset');
  assert.ok(!(loop.waits().includes('mono')), 'the loop released the mono park host-side (motion, not a player verb)');
});

test('play: [p6-AS step 6] H-CD2/H-CF2: block 4041 shows hints (fresh: none) + the form-15 item popup', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  const { seen, last } = await driveLoopCollect(loop, 4041);
  const hint = seen.find((e) => e.k === 'hint-show');
  assert.ok(hint, 'op224 emits hint-show');
  assert.deepEqual(hint.shown, [], 'fresh store: no slots list hint 0 yet (device-true)');
  assert.ok(seen.some((e) => e.k === 'item' && e.popup === true), 'op108 emits the item popup leg');
  assert.equal(last.status, 'done', 'closePopup (the player verb) drained the itempop park to done');
});

test('play: [p6-AS step 6] H-CF1b/H-CF2: the loop surfaces the talk-cell verbs', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  for (const v of ['setSkip', 'changeAutoMode', 'openBacklog', 'setStaffWord', 'setStaff', 'resolveMono']) {
    assert.equal(typeof loop[v], 'function', `loop.${v} exists for the router`);
  }
  loop.setSkip(1);
  assert.equal(loop.published.print, null, 'no scene running —the verb is a harmless no-op, never a throw');
  const r = loop.changeAutoMode(0);
  assert.equal(r.auto, true, 'the toggle rides back (ALWAYS toggles, eor @0x15f5a0)');
  assert.equal(loop.setStaff(10).word, 10, 'the setStaff alias stores 10 (press @0x16352c)');
});

// ---------------------------------------------------------------------------
// [p6-AS step 7] H-CH1/H-CH2/H-CH3: the HUD inputs + the inventory loop verbs
// ---------------------------------------------------------------------------

test('play: [p6-AS step 7] hudInputs reads the LIVE item state (talk wired, back refused)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  assert.deepEqual(loop.hudInputs(), {
    gotCount: 0, useArmed: false, armedSlot: -1, armedItem: -1, talkScript: -1, backFlag: -1, passChar: -1, passName: null,
  }, 'fresh: empty slots, [GS+0x330] headSeq -1 (@0x15356a), [Event+0x10] fresh -1 (@0x17700a; op127-live), PG6-14 passChar -1');
  loop.startBlock(1015); // the op109 seeder (one real insert)
  for (let i = 0; i < 400; i++) { const r = loop.tick(); if (r.status !== 'running' && r.status !== 'busy') break; }
  const after = loop.hudInputs();
  assert.equal(after.gotCount, 1, 'GetItemGotCnt @0x14de54 over live slots');
  loop.setItemUseFlag(0); // TogOff -> [Item+0x29] = 0^1 (ChangeItemToggleBut @0x15e44c)
  assert.equal(loop.hudInputs().useArmed, true, 'the toggle rides the HUD input');
  loop.setItemUseFlag(1);
  assert.equal(loop.hudInputs().useArmed, false);
});

test('play: [p6-AS step 7] invenUse chases a REAL staged use script (SET_11 row 22 +8 = 10)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.startBlock(1015);
  for (let i = 0; i < 400; i++) { const r = loop.tick(); if (r.status !== 'running' && r.status !== 'busy') break; }
  assert.equal(loop.itemState().slots.length, 1);
  // Item 22's staged use script (u32 SET_11[22]+8 — shipped block 10).
  const s11 = b.tables.sheets.SET_11;
  const script = new DataView(s11.rows.buffer, s11.rows.byteOffset, s11.rows.byteLength).getUint32(22 * s11.stride + 8, true);
  assert.equal(script, 10);
  const r = loop.invenUse(0, script);
  assert.equal(r.armed, true, 'slot 0 filled -> armed (@0x1596e2-ea)');
  assert.equal(r.fired, 10, 'band-added fire (fresh defOffset 0)');
  assert.equal(r.block, 10, 'the loop chased it (RunEventScript(id,0) @0x17799c lane)');
  assert.equal(loop.block, 10);
  const p = loop.invenPass(0, -1);
  assert.deepEqual([p.armed, p.fired], [true, null], 'pass with script -1 arms, skips the fire');
});

test('play: [p6-AS step 7] invenMerge over REAL recipe 0 + the ItemPop-close fire (SetState(5) @0x159426)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  const drive = (id) => {
    loop.startBlock(id);
    for (let i = 0; i < 3000; i++) {
      const r = loop.tick();
      const waits = r.waits || [];
      if (waits.includes('text')) loop.advanceText();
      else if (waits.includes('choice')) loop.answerChoice(0);
      else if (waits.includes('itempop')) loop.closePopup();
      else if (waits.includes('printpopup')) loop.resolvePrintPopup();
      if (r.status !== 'running' && r.status !== 'busy') break;
    }
  };
  drive(7051);
  drive(7101);
  assert.deepEqual(loop.itemState().slots, [12, 13]);
  const r = loop.invenMerge(0, 1);
  assert.equal(r.rc, 1, 'recipe 0 merges (13+12 -> 11)');
  assert.deepEqual(r.popup, { itempop: true }, 'rc>0: the merge showed ItemPop itself (SetState(4) @0x14dc8c-90)');
  assert.equal(r.mergeScript, 15, 'the [0x4b4] script rides the leg');
  assert.equal(r.fired, null, 'nothing fires until the ItemPop closes');
  const c = loop.invenMergePopClose();
  assert.equal(c.fired, 15, 'the SetState(5) leg fires [0x4b4] (@0x159426-36 — the retired inven-merge-fire-caller)');
  assert.equal(c.block, 15, 'chased through the band lane');
  const c2 = loop.invenMergePopClose();
  assert.equal(c2.fired, 15, 'STICKY like the device (a second SetState(5) re-fires)');
  assert.deepEqual(loop.invenMerge(0, 0), { rc: null, silent: true }, 'from==to stays silent on the loop too');
  assert.deepEqual(loop.invenClose(), { closed: true });
  assert.equal(loop.itemState().cursor.useFlag, 0, 'GoGame close clears [0x29] (@0x159408)');
});

// ---------------------------------------------------------------------------
// [p6-AS step 7] H-CG1: the save/load legs (verifier/host verbs, never player)
// ---------------------------------------------------------------------------

function memStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    keys: () => [...m.keys()],
  };
}

test('play: [p6-AS step 7] saveManual runs the SaveNetCB @0x178884 legs (commit/popup/lock)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: memStorage(), patchPolicy: STRICT_ORIGINAL_ROP6_POLICY });
  loop.startBlock(2009);
  for (let i = 0; i < 60; i++) { const r = loop.tick(); if ((r.waits || []).includes('text')) break; }
  const err = loop.saveManual({ netOk: false });
  assert.deepEqual([err.saved, err.popup.row, err.popup.short], [false, 185, 0], 'r2!=0: row 185 ONLY, short 0 (@0x178898-aa; r1=r2=r3=[sp]=[sp+4]=0) — the leg the device ALWAYS takes offline');
  const ok = loop.saveManual({ netOk: true });
  assert.deepEqual([ok.saved, ok.popup.row, ok.popup.short], [true, 184, 0], 'commit + row 184 short 0 (@0x1788e0-86; the port writes anyway — recorded decision)');
  assert.ok(loop.lastSave && loop.lastSave.saved, 'the autosave-shaped payload landed (D(11,epi)+A{3,4,6} case 0 @0x19c89a)');
  loop.setSaveLock(1);
  const locked = loop.saveManual({ netOk: true });
  assert.deepEqual([locked.saved, locked.popup.row], [false, 184], 'the +0x36 lock suppresses the write while row 184 shows (the device false-OK @0x19c83e, ROP6-B08 strict-original)');
  assert.match(locked.note, /rop6-save-locked/);
  assert.equal(loop.saveLockState(), 1);
  loop.setSaveLock(0);
  const bare = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, patchPolicy: STRICT_ORIGINAL_ROP6_POLICY });
  const ns = bare.saveManual({ netOk: true });
  assert.deepEqual([ns.saved, ns.popup.row, ns.refusal], [false, 184, 'rop6-save-no-storage'], 'no storage: popup intent still returns, write named (ROP6-B08 strict-original)');
});

test('play: [p6-AS step 7] the +0x36 lock suppresses the op114 autosave SILENTLY (no popup on that path)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: memStorage() });
  loop.setSaveLock(1);
  loop.startBlock(2080); // the AJ autosave block (op114 -> Save @0x19c838)
  for (let i = 0; i < 1200; i++) {
    const r = loop.tick();
    const waits = r.waits || [];
    if (waits.includes('text')) loop.advanceText();
    else if (waits.includes('choice')) loop.answerChoice(0);
    else if (waits.includes('itempop')) loop.closePopup();
    else if (waits.includes('printpopup')) loop.resolvePrintPopup();
    if (r.status !== 'running' && r.status !== 'busy') break;
  }
  assert.ok(loop.lastSave && !loop.lastSave.saved, 'locked: the op114 write skipped');
  assert.match(loop.lastSave.refusal, /rop6-save-locked:\+0x36/, 'named, never thrown; the block continues');
});

test('play: [p6-AS step 7] loadManual runs Load case 1 (A{k}+D, absent resumes, state 6 sans ctor)', async () => {
  const b = await boot();
  const storage = memStorage();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.startBlock(2009);
  for (let i = 0; i < 60; i++) { const r = loop.tick(); if ((r.waits || []).includes('text')) break; }
  loop.gameSwitch().setSwitchEvent(300, 1);
  loop.gameSwitch().addChallengeCnt(7, 9);
  loop.gameSwitch().tailSlot = 6;
  assert.ok(loop.saveManual({ netOk: true }).saved, 'a save lands first');
  const savedTail = loop.gameSwitch().tailSlot;
  // Play on: clear the event, grow the counter, move the slot, arm the item cursor + lock.
  loop.gameSwitch().setSwitchEvent(300, 0);
  loop.gameSwitch().addChallengeCnt(7, 1);
  loop.gameSwitch().tailSlot = 4;
  loop.setItemUseFlag(0);
  loop.setSaveLock(1);
  assert.equal(loop.saveLockState(), 1);
  const declined = loop.loadManual({ confirm: false });
  assert.equal(declined.loaded, false, 'confirm=false: the cbnz fallthrough (@0x17880a) loads nothing');
  assert.equal(loop.saveLockState(), 1, '... and clears nothing');
  const r = loop.loadManual({ confirm: true });
  assert.equal(r.loaded, true, 'PopupCB_LoadSelect yes-leg @0x178808');
  assert.equal(r.installed, true, 'the envelope installed into the LIVE store');
  assert.equal(loop.gameSwitch().getSwitchEvent(300), 1, 'D(11,epi) restores the event bit');
  assert.equal(loop.gameSwitch().tailSlot, savedTail, 'the saved tailSlot restores (the D install overwrites the -1 pre-arm)');
  assert.equal(loop.gameSwitch().getChallengeCounter(7), 10, 'challenge stays LIVE (A{5} skipped — the @0x19c9ce-ee asymmetry)');
  assert.equal(loop.itemState().cursor.useFlag, 0, 'state 6 runs InitCursorValue (@0x14d9d4 @0x177654)');
  assert.equal(loop.itemState().cursor.armedSlot, 0xff);
  assert.equal(loop.saveLockState(), 0, 'InitNonSaveGameData clears +0x36 (@0x1535fa)');
  assert.equal(loop.verdictState().talent, null, 'state 6 WITHOUT the SmallGoalManager ctor @0x176db0 (no talent machinery arms)');
  // An ABSENT file still resumes (the NULL guards @0x19c21a/@0x19c22a fall through to state 6).
  const bare = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: memStorage() });
  const ar = bare.loadManual({ confirm: true });
  assert.deepEqual([ar.loaded, ar.installed], [true, false], 'absent file: still resumes, nothing installed, never throws');
});

test('play: [p6-AS step 7] the talent shadow survives loadManual (process-persistent, no ctor reset)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: memStorage() });
  loop.startBlock(8351); // ops 1,129,95,142,3,2 — op142 arms the talent machine
  for (let i = 0; i < 200; i++) {
    const r = loop.tick();
    const waits = r.waits || [];
    if (waits.includes('text')) loop.advanceText();
    else if (waits.includes('choice')) loop.answerChoice(0);
    else if (waits.includes('itempop')) loop.closePopup();
    else if (waits.includes('printpopup')) loop.resolvePrintPopup();
    if (loop.verdictState().talent) break;
  }
  const before = loop.verdictState().talent;
  assert.ok(before, 'op142 armed the talent model (shadow visible)');
  const shadowBefore = before.shadow;
  loop.saveManual({ netOk: true });
  const r = loop.loadManual({ confirm: true });
  assert.equal(r.loaded, true);
  const after = loop.verdictState().talent;
  assert.ok(after, 'the talent model survives the load (process-persistent)');
  assert.equal(after.shadow, shadowBefore, 'the +0x274 shadow is untouched — state 6 runs NO SmallGoalManager ctor');
});

test('play: [p6-AS step 7] menuCreateArg gates mode 0 on the save-lock byte (LoadIngameState @0x1776e2)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  assert.equal(loop.menuCreateArg(), 0, 'unlocked scene entry: mode 0 available (@0x178cc0-@0x178cce)');
  loop.setSaveLock(1);
  assert.equal(loop.menuCreateArg(), 1, 'locked: mode 0 unavailable (the [0x1bc] byte)');
  loop.setSaveLock(0);
});

// ---------------------------------------------------------------------------
// [p6-AS step 7] H-AX8/H-CI3/H-CI4: the router + hub loop-dep surface
// ---------------------------------------------------------------------------

test('play: [p6-AS step 7] surfaceDeps carries the router contract (pool/sw/mission/option9/costume/arg)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  const d = loop.surfaceDeps();
  for (const k of ['tables', 'createArg', 'pool', 'maxEpi', 'sw', 'mission', 'option9', 'costume']) {
    assert.ok(d[k] !== undefined && d[k] !== null, `deps.${k} present`);
  }
  assert.equal(d.pool.length, 63, 'the H-CB1 summary pool (GS+0x32966)');
  assert.equal(d.maxEpi, 0, 'fresh max-episode word (s16[GS+8])');
  assert.deepEqual(Array.from(d.option9), [1, 1, 0, 1, 50, 60, 100, 0, 0], 'the H-CE4 fresh 9 (SetOptDefVal(-1) + @0x153284-8c)');
  assert.equal(d.sw.getExtra(0, 0), 0, 'sw.getExtra honests zero fresh (@0x150ad8)');
  assert.equal(d.sw.getGrade(0), 0, 'sw.getGrade fresh (@0x150d3c)');
  assert.equal(d.sw.getCounter(7), 0, 'sw.getCounter fresh (@0x150d80)');
  assert.equal(d.createArg, 0, 'the scene createArg (unlocked)');
  assert.ok(Array.isArray(d.costume.wear) && Array.isArray(d.costume.buy), 'costume wear/buy ride for the UI store');
  assert.ok(d.mission.smallSlots && d.mission.hintSlots, 'the H-CD2 pools ride the mission adapter input');
  assert.equal(d.mission.locationText, null, 'location stays null (no source mapped — `host:locationText`)');
  // The writers persist: release a collection row through the bundle.
  d.sw.setExtra(0, 0, 2);
  assert.equal(loop.gameSwitch().getSwitchExtra(0, 0), 2, 'sw.setExtra writes the live pool (@0x1513e0)');
});

test('play: [p6-AS step 7] mainmenuFeeds matches the AX H-CC4 census + the validity/new legs', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  const totals = [];
  for (let e = 0; e < 6; e += 1) totals.push(loop.mainmenuFeeds(e).rate.total);
  assert.deepEqual(totals, [98, 61, 107, 115, 168, 211], 'rate totals = the AX census per episode (760 shipped rows)');
  const f0 = loop.mainmenuFeeds(0);
  assert.equal(f0.rate.owned, 0, 'fresh: nothing owned');
  assert.equal(f0.summaryValid, false, 'SummaryMenu::IsExistVaildItem @0x1565e8 fresh-false');
  assert.equal(f0.collectionValid, false, 'CollectionMenu::IsExistValidItem @0x16714c fresh-false');
  assert.equal(f0.characterValid, false, 'CharacterMenu::IsExistValidItem @0x1d302d fresh-false (theater; [p6-HUB] G2 derives the rule)');
  assert.equal('characterRefused' in f0, false, '[p6-HUB] G2: the hub character rule is derived (no refusal)');
  assert.equal(f0.charNew, 0, 'CharacterMenu::GetNewItemCount @0x1d2fcd fresh-0 (theater)');
  assert.equal('charNewRefused' in f0, false, '[p6-HUB] G2: the char-new rule is derived (no refusal)');
  assert.equal(f0.collNew, 25, 'CollectionMenu::GetNewItemCount @0x16704c = 25 fresh (InitChallenge @0x151032 seeds newread = SET_19 s8+0x14 — 25 ones shipped)');
  assert.equal(f0.rate.charOwnedRefused, undefined, 'PG6-26: charOwnedRefused retired');
  assert.equal(f0.rate.charOwned, 0);
  assert.equal(f0.rate.charTotal, 61);
  // Unlock one real row: the first SET_20 row's episode + id.
  const s20 = b.tables.sheets.SET_20;
  const dv = new DataView(s20.rows.buffer, s20.rows.byteOffset, s20.rows.byteLength);
  const epi0 = dv.getInt16(0 * s20.stride + 16, true);
  loop.gameSwitch().setSwitchExtra(0, 0, 1);
  const f1 = loop.mainmenuFeeds(epi0);
  assert.equal(f1.rate.owned, f1.rate.collOwned + f1.rate.charOwned, 'PG6-26: rate.owned combines collOwned + charOwned');
  assert.equal(f1.rate.collOwned, 1, 'one kind-0 unlock = one collOwned');
  assert.equal(f1.collNew, 26, 'extra==1 joins the 25-seed badge (@0x16707a leg family)');
  loop.gameSwitch().setSwitchExtra(2, 0, 1);
  assert.equal(loop.mainmenuFeeds(0).collectionValid, true, 'any kind-2 extra validates the collection (@0x167178)');
  assert.equal(loop.mainmenuFeeds(0).collNew, 27, 'kind-2 ==1 joins too (@0x1670e0 loop)');
  let unseeded = -1;
  for (let i = 0; i < 99; i += 1) if (loop.gameSwitch().getChallengeNewread(i) === 0) { unseeded = i; break; }
  assert.ok(unseeded >= 0, 'an unseeded newread id exists (25 of 99 seeded)');
  loop.gameSwitch().setChallengeNewread(unseeded, 1);
  assert.equal(loop.mainmenuFeeds(0).collNew, 28, 'newread 0->1 joins the badge (GetChallengeNewRead @0x150f48 @0x16707a)');
  // [p6-HUB] G2: the hub character twin + badge (theater HUB1 §2) — one
  // char bit validates (any GetSwitchChar @0x1a29a4 != 0 over
  // GetXlsCount(13)); one ==1 profile joins the badge (GetSwitchCharProfile
  // @0x1a27c4 over GetXlsCount(14)). The pair mirrors one op106 write
  // (profile + the SET_14-link char bit @0x1a285c).
  loop.gameSwitch().setSwitchCharProfile(5, 1);
  assert.equal(loop.mainmenuFeeds(0).charNew, 1, 'profile ==1 joins the char badge (@0x1d2fcd loop)');
  assert.equal(loop.mainmenuFeeds(0).characterValid, false, 'a profile alone does NOT validate (the twin reads charBits, not profiles)');
  loop.gameSwitch().setSwitchChar(3, 1);
  assert.equal(loop.mainmenuFeeds(0).characterValid, true, 'any char bit validates the character (@0x1d302d loop)');
});

test('play: [p6-AS step 7] continueSave reports the hub save line (epi + stamp)', async () => {
  const b = await boot();
  const storage = memStorage();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  assert.equal(loop.continueSave(), null, 'no save -> no continue line (continue hidden @0x191894-8a)');
  loop.startBlock(2009);
  for (let i = 0; i < 60; i++) { const r = loop.tick(); if ((r.waits || []).includes('text')) break; }
  loop.saveManual({ netOk: true });
  const c = loop.continueSave();
  assert.ok(c && Number.isInteger(c.epi), 'epi rides (the GS+0x34250 word)');
  assert.match(c.stamp, /^\d{2}\.\d{2}\.\d{2} (AM|PM) \d{2}:\d{2}$/, 'stamp = rop6ContinueStamp(savedAtMs) (H-CI3; [p6-AO round 10 step b] %s = AM/PM @0x7b23e8/@0x7b23ec in the device format @0x7b23f8, no weekday)');
  const bBare = await boot(); // [P6-C08] a FRESH boot: MainMenu reads the LIVE GS+0x34258 record (GetLastSaveEpiNumAndClear @0x1a4274), so a loop sharing b's store would see the saveManual record above; the no-storage leg needs its own store (record absent)
  const bare = createRoP6PlayLoop({ boot: bBare, tables: bBare.tables, surface: SURFACE });
  assert.equal(bare.continueSave(), null, 'no storage -> null, never throws');
});

test('play: [p6-AO round 10 step b] AX handoff — startEpisode skips SetCurEpisodeIdx for type-1 (side) episodes', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  const main = loop.startEpisode({ epiNum: 0, goalIdx: -1 });
  assert.equal(main.epiType1Skip, false, 'epi 0 is SET_15 type 0 (main)');
  assert.equal(loop.gameSwitch().epiNum, 0, '[GS+6] stored for main (@0x15079c)');
  const side = loop.startEpisode({ epiNum: 6, goalIdx: -1 });
  assert.equal(side.epiType1Skip, true, 'epi 6 is SET_15 type 1 (side; epis 6-23 measured)');
  assert.equal(loop.gameSwitch().epiNum, 0, '[GS+6] keeps its old value (beq @0x177838 past the call)');
  assert.equal(side.epiNum, 6, 'the entry is still named (lastStart + tripwire unchanged)');
  assert.ok(Number.isInteger(side.hubMap), 'the false arm still resolves the hub map');
});

// ---------------------------------------------------------------------------
// [p6-AS step 8] H-AV24-4: hub-322's else visits show map 393 under 322004
// ---------------------------------------------------------------------------

test('play: [p6-AS step 8] H-AV24-4 — hub 322 with grade(22)=0 runs the else leg: 322003 op73(map 393) shows map 393 under 322004, then op72(323)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  // Map 393's record ships in 1_392.bin (uid 393 @0x0e; the id table is
  // NOT identity past 312 — 1_393.bin carries uid 394).
  const f393 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_392.bin')));
  const pre = loop.preloadFieldBytes(f393, 393);
  assert.ok(pre.resident && !pre.refusal, `map 393 preloads: ${JSON.stringify(pre)}`);
  // Map 323's record ships in 1_322.bin (uid 323 @0x0e; same +1 pattern as
  // 393 in this range) — the op72(323) moment owes it a field-swap too.
  const f323 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_322.bin')));
  const pre323 = loop.preloadFieldBytes(f323, 323);
  assert.ok(pre323.resident && !pre323.refusal, `map 323 preloads: ${JSON.stringify(pre323)}`);
  assert.equal(loop.gameSwitch().getChallengeGrade(22), 0, 'fresh grade(22) = 0 — the else leg is taken (the if needs >= 1)');
  loop.loadDefOffset(0, false);
  loop.startBlock(322000);
  const visits = [];
  const fields = new Set();
  let saw393At322004 = false;
  let r = null;
  for (let i = 0; i < 6000; i += 1) {
    r = loop.tick();
    if (loop.block !== visits[visits.length - 1]) visits.push(loop.block);
    const fs = loop.fieldState();
    if (fs && fs.loaded) fields.add(fs.fieldNo);
    if (loop.block === 322004 && fs && fs.loaded && fs.fieldNo === 393) saw393At322004 = true;
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    if (['done', 'refused', 'seam'].includes(r.status)) break;
  }
  assert.equal(visits[0], 322000);
  assert.ok(visits.includes(322004), `the else leg reaches 322004 (visits: ${JSON.stringify(visits.slice(0, 8))})`);
  assert.ok(saw393At322004, `map 393's field shows under 322004 (ChangeMap(393) with the LOCKED offset @0x177ac4-6; fields seen: ${JSON.stringify([...fields])})`);
  assert.ok(fields.has(323) || visits.includes(323), `op72(323) fires after 322004 (fields: ${JSON.stringify([...fields])}, status ${r.status})`);
});

test('play: [p6-AS step 8] H-AV24-4 — without map-393 bytes the else leg names its fallback (staleField:393, never invented art)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadDefOffset(0, false);
  loop.startBlock(322000);
  const visits = [];
  let stale = null;
  let r = null;
  for (let i = 0; i < 6000; i += 1) {
    r = loop.tick();
    if (loop.block !== visits[visits.length - 1]) visits.push(loop.block);
    if (r.staleField === 393 && !stale) stale = { block: loop.block };
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    if (['done', 'refused', 'seam'].includes(r.status)) break;
  }
  assert.equal(visits[0], 322000);
  assert.ok(visits.includes(322004), `the else path is map-independent (got ${JSON.stringify(visits.slice(0, 5))})`);
  assert.ok(stale, 'the missing map-393 record fires the NAMED stale leg (staleField:393), never invented art');
});

test('play: [p6-AO round 10 step g] backlogLines feeds the live BackLog store to the PP lane', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  assert.deepEqual(loop.backlogLines(), [], 'fresh: the log is empty (FireScript ClearLog @0x15d11c)');
  loop.startBlock(2009);
  let taps = 0;
  for (let i = 0; i < 2000 && taps < 5; i += 1) {
    const r = loop.tick();
    if ((r.waits || []).includes('text')) { loop.advanceText(); taps += 1; }
    if (r.status !== 'running') break;
  }
  assert.equal(taps, 5, 'five player taps landed mid-scene (before any cross can reset the log)');
  const lines = loop.backlogLines();
  assert.equal(lines.length, 5, 'five op64 prints = five log rows (AddLog @0x15d160)');
  // [p6-TXT] + the name colour PrintTextStart stores at AddLog time (theater
  // @0x1b4e86-c4: CheckSameCharacter(speaker, s16 [GameSwitch+0x330] = the
  // headSlot) ? 0xff94b8c0 : 0xff627fa2) - backlog.js reads it (e.color).
  assert.deepEqual(Object.keys(lines[0]), ['speaker', 'voice', 'text', 'color'], 'the exact row shape backlog.js reads');
  const lead = loop.gameSwitch().headSlot | 0;
  for (const row of lines) {
    const same = row.speaker !== -1 && lead !== -1 && row.speaker % 100 === lead % 100;
    assert.equal(row.color >>> 0, same ? 0xff94b8c0 : 0xff627fa2, `row colour follows the AddLog rule (speaker ${row.speaker}, lead ${lead})`);
  }
  assert.match(lines[0].text, /[가-힣]/, 'row 0 carries real dialogue');
});

test('play: [p6-AO round 11] H-LX1 — the 4000 wall walks: arm item1 -> 4035, item2 -> 4036..4039 (earned release win), plain -> 4034 -> map 5', async () => {
  const b = await boot();
  const storage = memStorage();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  const f4 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_4.bin')));
  assert.equal(loop.loadFieldBytes(f4, 4).loaded, true);
  // the facade arm rules (Item::UseSpecificItem @0x19e6d9): unheld -> a
  // silent no-op, -1 -> disarm. Neither throws, neither invents an arm.
  assert.deepEqual(loop.useSpecificItem(99), { armed: false });
  assert.deepEqual(loop.useSpecificItem(-1), { armed: false });
  assert.deepEqual(loop.itemState().cursor, { a28: 0xff, useFlag: 0, armedSlot: 0xff, b2b: 0 });
  // 4000 -> 4002 (bit2), then the plain exchange: 4021 (bit3), 4031 (bit4).
  loop.startBlock(4000);
  let d = await driveEarned(loop);
  assert.equal(d.r.status, 'done');
  assert.equal(loop.gameSwitch().getSwitchEvent(2), 1, '4002 ran (first-visit leg)');
  loop.fieldTap({ objectId: 3 }); d = await driveEarned(loop);
  assert.equal(d.r.status, 'done');
  assert.equal(loop.gameSwitch().getSwitchEvent(3), 1, 'plain tap 1: 4030 else -> 4021 (bit3)');
  loop.fieldTap({ objectId: 3 }); d = await driveEarned(loop);
  assert.equal(d.r.status, 'done');
  assert.equal(loop.gameSwitch().getSwitchEvent(4), 1, 'plain tap 2: v0=bit3 -> 4031 (bit4)');
  // pick up both items (sole writers: item1<-4041, item2<-4121).
  loop.fieldTap({ objectId: 4 }); d = await driveEarned(loop);
  assert.deepEqual(loop.itemState().slots, [1], '4041 InsertItem(1)');
  loop.fieldTap({ objectId: 12 }); d = await driveEarned(loop);
  assert.deepEqual(loop.itemState().slots, [1, 2], '4121 InsertItem(2)');
  // arm item 1 -> tap uid3 -> 4035 (bit507, item consumed, removal-disarm).
  assert.deepEqual(loop.useSpecificItem(1), { armed: true, slot: 0 });
  assert.equal(loop.hudInputs().armedItem, 1, 'the HUD reads the armed id live');
  loop.fieldTap({ objectId: 3 }); d = await driveEarned(loop);
  assert.equal(d.r.status, 'done');
  assert.equal(loop.gameSwitch().getSwitchEvent(507), 1, '4035 ran (CheckCursor(1)=1 @0x198ab1; sole writer of bit507)');
  assert.deepEqual(loop.itemState().slots, [2], '4035 op110 consumed item 1');
  assert.deepEqual(loop.itemState().cursor, { a28: 0xff, useFlag: 1, armedSlot: 0xff, b2b: 0 }, 'RemoveSlotIdx disarms [0x2a] ONLY (@0x19e1f2-4 — useFlag untouched)');
  assert.ok(!loop.executedBlocks().includes(10), 'op211 matched — no block-10 mismatch fire');
  // arm item 2 -> tap uid3 -> 4036 -> 4037 release-QTE seam.
  assert.deepEqual(loop.useSpecificItem(2), { armed: true, slot: 0 });
  loop.fieldTap({ objectId: 3 }); d = await driveEarned(loop);
  assert.equal(d.r.status, 'seam');
  assert.equal(d.r.refusal.name, 'seam:wait:qte');
  assert.equal(loop.verdictState().qte.kind, 'release', '4036 elif-507 -> op3 4037 (op136)');
  assert.equal(loop.verdictState().qte.spec.win, 39, 'win scp 39 (s16@4 @0x27/arg)');
  // the EARNED win: one press inside the plan() circle, held till the bar
  // crosses 99 (no timeout on device) — a player press, never resolveQte.
  await loop.qteWidgets;
  const spr = loop.verdictState().qte.plan.find((o) => o.op === 'sprite');
  loop.qteTouch('press', spr.x, spr.y);
  let held = 0;
  for (let i = 0; i < 2000 && loop.verdictState().qte !== null; i += 1) { loop.tick(); held += 1; }
  assert.equal(loop.verdictState().qte, null, `the hold won after ${held} frames`);
  d = await driveEarned(loop);
  assert.equal(d.r.status, 'done');
  assert.equal(loop.crossState().path.at(-1), 'verdict:qte:4039', 'WIN fires 39+4000 through the band lane');
  assert.equal(loop.gameSwitch().getSwitchEvent(508), 1, '4039 ran (sole writer of bit508)');
  assert.deepEqual(loop.itemState().cursor, { a28: 0xff, useFlag: 0, armedSlot: 0xff, b2b: 0 }, "4039's op234(-1) disarmed fully (@0x19e704-10)");
  // plain tap -> 4030 v3=bit508 -> 4034 -> op72(5) -> map 5. The map-5
  // record is unstaged, so the owed-cross HOLDS for it, by name.
  loop.fieldTap({ objectId: 3 });
  let r = null;
  for (let i = 0; i < 2000; i += 1) {
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    if (r.holdField || r.status !== 'running') break;
  }
  assert.equal(r.holdField, 5, '4034 ChangeMap(5,-1) — the exit holds for the map-5 record');
  assert.deepEqual(loop.executedBlocks().slice(-2), [4030, 4034]);
});

test('play: [p6-AO round 12] wrong-item denial shows once and the tap resolves (never the 700-tap freeze)', async () => {
  const b = await boot();
  const storage = memStorage();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.startBlock(1018);
  let d = await driveEarned(loop);
  assert.equal(d.r.status, 'done');
  assert.deepEqual(loop.itemState().slots, [19, 20, 75, 21]);
  assert.deepEqual(loop.useSpecificItem(20), { armed: true, slot: 1 });
  loop.startBlock(5030); // wants (3); armed 20 -> mismatch -> exec block 10 -> leg 40 -> past op211 -> 5031
  d = await driveEarned(loop);
  assert.equal(d.r.status, 'done', 'denial once -> 5031 -> done (the bug replays the denial forever and never finishes)');
  assert.deepEqual(loop.executedBlocks(), [1018, 5030, 10, 40, 5031], '10+40 executed EXACTLY ONCE, in order (push-past resume, ExecScript @0x193445)');
  assert.equal(d.taps, 6, "5031's six lines took six taps; the denial took none (execMode publishes without parking)");
  assert.equal(loop.gameSwitch().getSwitchEvent(516), 1, '5031 ran (the plain continuation after the denial)');
});

// ---------------------------------------------------------------------------
// [p6-AO round 13] the field-camera drag-pan (T __InputProc_Drag @0x201a01 ->
// __ScrollProc @0x2018a1; the verb IS MoveField(dx,dy) @0x2017b1, clamp window
// @0x2017e8-00 == clampRoP6Cam): map 7 is 1536x768 on the 1280x768 surface, so
// cam.x spans [0,256] and cam.y is pinned at 0 — the pan reveals the cutter
// shell (uid5/19) and the door (uid15), and the whole rope exit walks by
// screen taps to ChangeMap(8) (LX2-map7-wall §4, uid-direct there).
// ---------------------------------------------------------------------------

test('play: [p6-AO round 13] fieldPan moves the shown-field camera with the MoveField clamp, and refuses by name', async () => {
  assert.equal(ROP6_FIELD_TAP_SLOP, 20, 'dist^2 past the 400.0 pool float @0x201b24 is a drag (vcmpe/bpl @0x201ab6-c2)');
  const b = await boot();
  const naked = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  assert.match(naked.fieldPan(10, 0).refusal, /^rop6-pan-no-field/, 'no shown field — the verb names (never throws)');
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  const f7 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_7.bin')));
  assert.equal(loop.loadFieldBytes(f7, 7).loaded, true);
  assert.deepEqual(loop.fieldView().cam, { x: 0, y: 0 }, 'cam starts at (0,0) (field.js ctor)');
  assert.deepEqual(loop.fieldPan(256, 0), { cam: { x: 256, y: 0 } }, 'the view moves +256 in field coords (port cam += d)');
  assert.deepEqual(loop.fieldPan(10000, 10000), { cam: { x: 256, y: 0 } }, 'clamped to [0,field-view] = [0,256]x[0,0] (MoveField @0x2017e8-00)');
  assert.deepEqual(loop.fieldPan(-10000, -10000), { cam: { x: 0, y: 0 } }, 'and back to the origin corner');
  assert.deepEqual(loop.fieldPan(0, 100), { cam: { x: 0, y: 0 } }, 'Y is pinned: field 768 == view 768, extra forced 0');
  assert.match(loop.fieldPan(NaN, 0).refusal, /^rop6-pan-bad-delta/, 'a non-finite delta names (never throws)');
});

test('play: [p6-AO round 13] the hit test follows the camera: screen (1202,183) is the window at cam 0, the door at cam 256', async () => {
  const b = await boot();
  const f7 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_7.bin')));
  const mk = () => {
    const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
    loop.loadFieldBytes(f7, 7);
    return loop;
  };
  const at0 = mk().fieldScreenTap(1202, 183);
  assert.equal(at0.objectId, 6, 'cam 0: the point lands on the window trigger (1067,19,221,216)');
  assert.equal(at0.fired, 7060, '... and fires its dispatch');
  const panned = mk();
  panned.fieldPan(256, 0);
  const at256 = panned.fieldScreenTap(1202, 183);
  assert.equal(at256.objectId, 15, 'cam 256: the SAME screen point lands on the door trigger (1387,36,143,294)');
  assert.equal(at256.fired, 7150, 'the door dispatch fires — the wall object is tappable');
  const shell = panned.fieldScreenTap(1400 - 256, 400);
  assert.equal(shell.objectId, 5, 'the shell-exclusive point (uid19 overlaps only its corner) resolves uid5');
  assert.equal(shell.fired, 7050, 'the cutter-shell dispatch fires');
});

test('play: [p6-AO round 13] THE MAP-7 EXIT BY TOUCH — pan reveals the shell + door and the LX2 rope chain walks by screen taps to ChangeMap(8), map-first:8000', async () => {
  const b = await boot();
  const { parseRoP6SpriteSet } = await import("../../../src/packs/rop6/render/sprite.js");
  // The tapped sprites' live rects (Sprite::HitTest @0x1adfd4 tests cut-0
  // areas, never the table box): sets 129/130 (wires) + 133 (shell sprite —
  // table-first over the uid5 trigger exactly as on device).
  const sprites = new Map();
  for (const setNo of [129, 130, 133]) {
    const sb = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'sprite.png', `1_${setNo}.bin`)));
    sprites.set(setNo, parseRoP6SpriteSet(sb, setNo));
  }
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, sprites });
  const f7 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_7.bin')));
  const f8 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_8.bin')));
  assert.equal(loop.loadFieldBytes(f7, 7).loaded, true);
  const s11 = b.tables.sheets.SET_11;
  const s11dv = new DataView(s11.rows.buffer, s11.rows.byteOffset, s11.rows.byteLength);
  const useScript = (item) => s11dv.getInt32(item * s11.stride + 8, true);
  assert.deepEqual([useScript(5), useScript(10), useScript(11)], [-1, -1, -1], 'staged SET_11 use scripts are -1: USE arms, never fires');
  const scr = (fx, fy) => {
    const cam = loop.fieldView().cam;
    return [fx - cam.x, fy - cam.y];
  };
  const tap = async (uid, fx, fy, wantFire) => {
    const [x, y] = scr(fx, fy);
    const t = loop.fieldScreenTap(x, y);
    assert.equal(t.objectId, uid, `screen (${x | 0},${y | 0}) resolves uid${uid}`);
    assert.equal(t.fired, wantFire, `uid${uid} fires its dispatch ${wantFire}`);
    assert.equal((await driveLoop(loop)).status, 'done', `${wantFire} drains to done`);
    return t;
  };
  const arm = (slot, item) => {
    const u = loop.invenUse(slot, useScript(item));
    assert.equal(u.armed, true, `USE item ${item} arms slot ${slot}`);
    assert.equal(u.fired, null, '... and fires nothing (staged -1)');
  };
  const merge = async (from, to, row, script, wantSlots) => {
    const m = loop.invenMerge(from, to);
    assert.equal(m.row, row, `slots (${from},${to}) match SET_12 row ${row}`);
    assert.equal(m.mergeScript, script, `row ${row} carries merge script ${script}`);
    const c = loop.invenMergePopClose();
    assert.equal(c.fired, 7000 + script, 'the SetState(5) leg fires band-relative (vm.js:3400)');
    assert.equal((await driveLoop(loop)).status, 'done');
    assert.deepEqual(loop.itemState().slots, wantSlots, `hands after merge ${script}`);
  };
  assert.equal(loop.mapFirstScript().fired, 7000, 'the id-0 band leg (@0x177a70)');
  assert.equal((await driveLoop(loop)).status, 'done', 'the 7000 entry drains (7002 intro: sw25+sw30, var20=0)');
  loop.startBlock(6053);
  assert.equal((await driveLoop(loop)).status, 'done', 'the map-6 hammer seed drains');
  assert.deepEqual(loop.itemState().slots, [5], 'hands [5] (6053[16] the sole in-flow grant)');
  await tap(10, 465, 571, 7100); // the dispatch; 7101 inside grants blade 13 + sw37, at cam 0
  assert.deepEqual(loop.itemState().slots, [5, 13]);
  assert.deepEqual(loop.fieldPan(256, 0), { cam: { x: 256, y: 0 } }, 'one drag-left reveals the right band (door + shell + uid7)');
  await tap(19, 1474, 673, 7050); // the dispatch; 7051 inside grants cutter shell 12 + sw38 (uid19 is table-first over uid5)
  assert.deepEqual(loop.itemState().slots, [5, 13, 12]);
  await merge(1, 2, 0, 15, [5, 11]); // 13+12 -> cutter 11 (7015)
  arm(1, 11);
  await tap(2, 1097, 450, 7020); // the dispatch; 7023 inside grants wire 6, var20=1
  assert.deepEqual(loop.itemState().slots, [5, 11, 6]);
  arm(1, 11);
  await tap(3, 388, 400, 7030); // the dispatch; 7033 inside grants wire 6, var20=2 (uid3's live rect wins over uid9's pad: table order)
  assert.deepEqual(loop.itemState().slots, [5, 11, 6, 6]);
  arm(1, 11);
  await tap(7, 1330, 222, 7070); // the dispatch; 7074 inside grants curtain 7, var20=3 -> 7010 -> 7014 breaks the cutter, takes 11
  assert.deepEqual(loop.itemState().slots, [5, 6, 6, 7]);
  await merge(1, 3, 4, 12, [5, 6, 9]); // 6+7 -> joined rope 9 (7012)
  await merge(1, 2, 5, 13, [5, 10]); // 6+9 -> long rope 10 (7013, leftovers removed)
  arm(0, 5);
  await tap(6, 1177, 126, 7060); // USE-5 breaks the window (7065: sw31, disarm)
  assert.equal(loop.gameSwitch().getSwitchEvent(31), 1, '7065 set sw31');
  arm(1, 10);
  await tap(15, 1458, 183, 7150); // USE-10 at the door -> 7154 TRUE ties the rope (sw41, consumes 10)
  assert.equal(loop.gameSwitch().getSwitchEvent(41), 1, '7154 TRUE set sw41');
  assert.deepEqual(loop.itemState().slots, [5], '7154[23] removed item 10 (sole remove corpus-wide)');
  assert.equal(loop.preloadFieldBytes(f8, 8).resident, true); // [P6-C04] the host lands map 8's record before 7064's ChangeMap(8)
  await tap(6, 1177, 126, 7060); // 7060 sees sw41 -> 7064, the ONLY ChangeMap(8) in the band (LX2 §1)
  assert.equal(loop.fieldState().fieldNo, 8, 'map 8 is shown (6 objects)');
  assert.equal(loop.fieldState().band, 8000);
  assert.deepEqual(loop.crossState().path, [
    'field-tap:10:7100', 'field-tap:19:7050', 'inven-merge-pop:7015',
    'field-tap:2:7020', 'field-tap:3:7030', 'field-tap:7:7070',
    'inven-merge-pop:7012', 'inven-merge-pop:7013',
    'field-tap:6:7060', 'field-tap:15:7150', 'field-tap:6:7060',
    'map-first:8000',
  ], 'all 12 crosses in order (map-first:8000 = 7064\'s ChangeMap(8) firing map 8\'s band head with its record resident; the old show-field:7000 was the stale replay of map 7\'s band)');
  assert.equal(loop.crossState().staleFires, 0, 'no record-less fire');
});

test('play: [p6-AO round 13 step b] the field viewport is the design size on ANY live surface: a 390x844 phone still clamps map 7 to 256', async () => {
  assert.deepEqual({ ...ROP6_DESIGN_SIZE }, { w: 1280, h: 768 }, 'the design space is the shipped blob frame (form headers 1280x768)');
  const phone = { width: 390, height: 844 };
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: phone });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: phone });
  const f7 = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_7.bin')));
  assert.equal(loop.loadFieldBytes(f7, 7).loaded, true);
  const v = loop.fieldView();
  assert.deepEqual({ w: v.viewW, h: v.viewH }, { w: 1280, h: 768 }, 'makeFieldView sizes from design, never the 390 px surface');
  assert.deepEqual(loop.fieldPan(10000, 0), { cam: { x: 256, y: 0 } }, 'MoveField clamp vs the 1280 viewBox (1536-1280), not 1536-390=1146');
  const t = loop.fieldScreenTap(1202, 183);
  assert.equal(t.objectId, 15, 'design-px taps resolve on a phone surface too (cam 256: the door)');
  assert.equal(t.fired, 7150);
});

// ---------------------------------------------------------------------------
// [p6-HT] the HUD Talk / Back closes and the inventory-fired USE / PASS
// scripts, walked through the real loop over the shipped field records
// (THEATER-settled: op194 fills the pass slots, op208 gates on the pass char,
// the Back tap arms IngameClose mode 1).
// ---------------------------------------------------------------------------
async function htLoop(maps) {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  const rec = (n) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', `1_${n}.bin`)));
  loop.loadFieldBytes(rec(1), 1);
  for (const n of [0, ...maps]) loop.preloadFieldBytes(rec(n), n);
  const s11 = b.tables.sheets.SET_11;
  const dv = new DataView(s11.rows.buffer, s11.rows.byteOffset, s11.rows.byteLength);
  const script = (item, off) => dv.getInt32(item * s11.stride + off, true); // +8 USE, +0xc PASS
  const drain = (rows = []) => {
    let r = null;
    let asked = 0;
    for (let i = 0; i < 20000; i += 1) {
      r = loop.tick();
      const w = r.waits || [];
      if (w.includes('text')) loop.advanceText();
      else if (w.includes('choice')) { loop.answerChoice(rows[asked] ?? 0); asked += 1; }
      else if (w.includes('itempop')) loop.closePopup();
      else if (w.includes('printpopup')) loop.resolvePrintPopup();
      assert.ok(!w.includes('qte') && !w.includes('minigame'), `no verdict park on this path (block ${loop.block})`);
      if (['done', 'seam', 'refused'].includes(r.status) && !w.length) break;
    }
    assert.equal(r.status, 'done', `the leg drains on player verbs alone (block ${loop.block}, ${r.status})`);
    return r;
  };
  const slot = (item) => loop.itemState().slots.indexOf(item);
  return { b, loop, drain, slot, script };
}

test('play: [p6-HT] row 24 -> map 20: USE item 20 fires its own script 20014 (arm kept), the armed uid7 taps run 20023 twice -> map 22, and the Talk close (mode 2) fires op196 script 10 -> 22010 -> map 23', async () => {
  const { loop, drain, slot, script } = await htLoop([20, 22, 23]);
  loop.startEpisode({ epiNum: 0, goalIdx: 24 });
  assert.equal(loop.mapFirstScript().fired, 1020, 'row 24 first script');
  drain();
  assert.equal(loop.fieldState().fieldNo, 20);
  assert.deepEqual(loop.itemState().slots, [19, 20, 75]);
  assert.deepEqual(loop.itemState().pass, { count: 2, chars: [8, 17] }, 'op194 x2 @1020 filled the pass slots');
  const u = loop.invenUse(slot(20), script(20, 8));
  assert.deepEqual([u.armed, u.fired], [true, 20014], 'USE fires u32 SET_11[20]+8 = 14 + band 20000');
  drain();
  assert.deepEqual(loop.hudInputs().armedItem, 20, 'the USE arm survives its fired script');
  assert.equal(loop.fieldTap({ objectId: 7 }).fired, 20020);
  drain();
  assert.equal(loop.fieldState().fieldNo, 20, 'first 20023: the flashback leg (flag 113) stays on map 20');
  assert.equal(loop.fieldTap({ objectId: 7 }).fired, 20020);
  drain();
  assert.equal(loop.fieldState().fieldNo, 22, 'second 20023: ChangeMap(22)');
  assert.deepEqual(loop.itemState().pass, { count: 0, chars: [-1, -1] }, '20023 op194(0,8/17,0) deleted both pass chars');
  assert.equal(loop.hudInputs().talkScript, 10, '22002 op196(1,10) armed the Talk button');
  assert.equal(loop.hudInputs().backFlag, -1, '22000 op127(0) keeps Back hidden');
  assert.deepEqual(loop.openIngameMenu(2), { armed: true, mot: 2 });
  assert.deepEqual(loop.closeIngameMenu(), { mode: 2, fired: 10, state: null });
  drain();
  assert.equal(loop.fieldState().fieldNo, 23, '22010 -> 22011 -> ChangeMap(23)');
  const path6 = loop.crossState().path;
  for (const want of ['inven-use:1:20014', 'field-tap:7:20020', 'map-first:22000', 'menu-fire:2:22010', 'map-first:23000']) {
    assert.ok(path6.includes(want), `${want} on the route (${path6.join(' > ')})`);
  }
});

test('play: [p6-HT] row 27 -> map 25: the report puzzle by USE / PASS / result-less merges (+ the deduction rows) hands item 30 to char 1 -> 25028 -> 25004 -> map 26', async () => {
  const { loop, drain, slot, script } = await htLoop([25, 26]);
  loop.startEpisode({ epiNum: 0, goalIdx: 27 });
  assert.equal(loop.mapFirstScript().fired, 1022, 'row 27 first script');
  drain();
  assert.deepEqual(loop.itemState().slots, [22, 25]);
  assert.deepEqual(loop.itemState().pass, { count: 2, chars: [1, 17] }, '25002 op194(1,1,1,1)/(1,17,1,1)');
  const use = (item) => { const r = loop.invenUse(slot(item), script(item, 8)); drain(); return r.fired; };
  const pass = (item) => { const r = loop.invenPass(slot(item), script(item, 0xc), 0); drain(); return r.fired; };
  const merge = (a, bb, row) => { const r = loop.invenMerge(slot(a), slot(bb)); assert.equal(r.rc, 0, `${a}+${bb} is result-less`); drain([row]); return r.fired; };
  assert.equal(use(22), 25010);
  assert.equal(use(25), 25013);
  assert.ok(slot(23) >= 0, '25005 (flags 147+148) granted item 23');
  assert.equal(merge(22, 23, 0), 25030);
  assert.ok(slot(27) >= 0, 'row 0 -> 25300 granted item 27');
  assert.equal(pass(27), 25025);
  assert.ok(slot(24) >= 0 && slot(26) >= 0, "25025's char-1 leg (op208 CheckPassChar(1)) granted 24 + 26");
  assert.equal(merge(26, 25, 1), 25031);
  assert.equal(merge(27, 24, 0), 25032);
  assert.equal(merge(29, 28, 0), 25033);
  assert.deepEqual(loop.itemState().slots, [30]);
  assert.equal(pass(30), 25028);
  assert.equal(loop.fieldState().fieldNo, 26, "25028's char-1 leg -> 25004 -> ChangeMap(26)");
  assert.ok(loop.crossState().path.includes('map-first:26000'));
});

test('play: [p6-HT] 178035 -> map 169: the Back close (IngameClose mode 1) fires the op127 script 5 -> 169005 -> map 178', async () => {
  const { loop, drain } = await htLoop([169, 178]);
  assert.equal(loop.startBlock(178035).status, 'running');
  drain();
  assert.equal(loop.fieldState().fieldNo, 169);
  assert.equal(loop.hudInputs().backFlag, 5, '169000 op127(1,5) armed the Back button');
  assert.deepEqual(loop.openIngameMenu(1), { armed: true, mot: 1 });
  assert.deepEqual(loop.closeIngameMenu(), { mode: 1, fired: 5, state: null });
  drain();
  assert.equal(loop.fieldState().fieldNo, 178, '169005 op127(0) + ChangeMap(178)');
  assert.ok(loop.crossState().path.includes('menu-fire:1:169005'));
  assert.equal(loop.hudInputs().backFlag, -1, '169005 disarmed the Back button');
});

// ---------------------------------------------------------------------------
// [P6-C03] EventSelect (THEATER): the op100 record, the Sel2 cap, the release lane
// ---------------------------------------------------------------------------
let c03Chunks = null;
function c03Choice(block) {
  if (!c03Chunks) {
    const bytes = fs.readFileSync(path.join(ASSETS6, 'blobs', 'script000.png', 'container.bin'));
    c03Chunks = rop6ChunksFromDecode(parseRoP6ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) }));
  }
  const sess = createRoP6Session({ chunks: c03Chunks });
  sess.fireBlock(block);
  const evs = [];
  for (let i = 0; i < 2000; i += 1) {
    const st = sess.tick(1000 + i * ROP6_FRAME_PERIOD_MS);
    evs.push(...sess.takeEvents());
    if (st.waits.includes('choice')) return { sess, evs, next: 1000 + (i + 1) * ROP6_FRAME_PERIOD_MS };
    assert.ok(!['done', 'refused', 'seam'].includes(st.status), `block ${block} stopped (${st.status}) before its choice`);
    if (st.waits.includes('text')) sess.advanceText();
    for (const v of ['resolveTalk', 'resolveField', 'resolveCamera', 'resolveObj', 'resolveFade', 'resolveEffect', 'resolveCover', 'resolveEffWait', 'resolveStaff', 'resolveCutIn', 'resolveGoal', 'resolveMono', 'resolveFlashLight']) sess[v]();
    sess.stepFades();
  }
  throw new Error(`block ${block} never parked on its choice`);
}
const c03Rec = (c) => ({ formFlag: c.formFlag, rowCount: c.rowCount, seconds: c.seconds, defaultBranch: c.defaultBranch, highlighted: c.highlighted, confirmLocked: c.confirmLocked, open: c.open, branches: c.answers.map((a) => a.branch) });

test('play: [P6-C03] op100 stores the SetSelectStart record (T @0x1b4dc0)', () => {
  assert.deepEqual(c03Rec(c03Choice(3010).sess.vmChoiceState()),
    { formFlag: 0, rowCount: 2, seconds: 0, defaultBranch: -1, highlighted: -1, confirmLocked: false, open: true, branches: [11, 12] },
    '3010: untimed Sel2, no pre-highlight');
  assert.deepEqual(c03Rec(c03Choice(39004).sess.vmChoiceState()),
    { formFlag: 0, rowCount: 2, seconds: 10, defaultBranch: 5, highlighted: 0, confirmLocked: false, open: true, branches: [6, 7] },
    '39004: timed Sel2 pre-highlights row 0');
  assert.deepEqual(c03Rec(c03Choice(35004).sess.vmChoiceState()),
    { formFlag: 1, rowCount: 3, seconds: 10, defaultBranch: 7, highlighted: 0, confirmLocked: false, open: true, branches: [5, 6, 7] },
    '35004: timed Sel3');
  assert.deepEqual(c03Rec(c03Choice(45034).sess.vmChoiceState()),
    { formFlag: 1, rowCount: 3, seconds: 0, defaultBranch: 0, highlighted: -1, confirmLocked: false, open: true, branches: [36, 37, 35] },
    '45034: untimed Sel3');
});

test('play: [P6-C03] SetSelectA drops the third Sel2 answer (T @0x1b3e3c-44); 48204 is data-only (entry-dead)', () => {
  for (const [block, kept] of [[25033, [330, 331]], [48204, [321, 322]]]) {
    const { sess, evs } = c03Choice(block);
    const rec = c03Rec(sess.vmChoiceState());
    assert.deepEqual([rec.formFlag, rec.rowCount, rec.branches], [0, 2, kept], `block ${block}: Sel2 keeps only 2 answers`);
    const aEvents = evs.filter((e) => e.k === 'select-a');
    assert.equal(aEvents.length, 3, `block ${block}: three op102 in the data`);
    assert.deepEqual(aEvents.map((e) => e.dropped === true), [false, false, true], 'the third op102 is dropped by name');
    const show = evs.find((e) => e.k === 'select-show');
    assert.ok(show && show.options.length === 2, 'ShowSelect mounts the 2-row form');
    const before = c03Rec(sess.vmChoiceState());
    assert.equal(sess.answerChoice(2), 'bad-choice:2:of2', 'row 2 is out of range (native drops it)');
    assert.deepEqual(c03Rec(sess.vmChoiceState()), before, 'a refused row changes nothing');
    assert.deepEqual(sess.takeEvents().filter((e) => /^select-(highlight|confirm|answer|timeout)$/.test(e.k)), [], 'no lane event follows a refused row');
  }
  // 48204's only entry is SET_12 row 33 merge(86,87); item 86 <- 48300 <- 48202 <- merge(79,80), but item 79
  // is granted nowhere (full-corpus op107/108/109 scan) — the chain is circular, so 48204 is unreachable.
  // The block still reproduces the SAME cap defect when fired directly; the regression is data-only.
});

test('play: [P6-C03] the form follows the op100 flag, never answers.length (ShowSelect T @0x1b565a-62)', () => {
  const m25033 = roP6ChoiceModel(c03Choice(25033).sess.vmChoiceState());
  assert.deepEqual([m25033.formFlag, m25033.rowCount, m25033.count, m25033.expectedForm, m25033.highlighted, m25033.confirmLocked], [0, 2, 2, 4, -1, false], '25033 reads as Sel2');
  const m35004 = roP6ChoiceModel(c03Choice(35004).sess.vmChoiceState());
  assert.deepEqual([m35004.formFlag, m35004.rowCount, m35004.count, m35004.expectedForm, m35004.highlighted], [1, 3, 3, 5, 0], '35004 reads as Sel3');
  const hand = roP6ChoiceModel({ formFlag: 0, rowCount: 2, answers: [{ text: 'a', branch: 1 }, { text: 'b', branch: 2 }, { text: 'c', branch: 3 }] });
  assert.deepEqual([hand.expectedForm, hand.count, hand.answers.map((a) => a.branch)], [ROP6_SELECT_TWO_FORM, 2, [1, 2]], 'a flag-0 select ignores the 3rd answer');
  const noFlag = roP6ChoiceModel({ open: true, answers: [{ text: 'a', branch: 1 }] });
  assert.equal(noFlag.expectedForm, null, 'no flag -> no form');
  assert.match(noFlag.refusal, /^rop6-choice-form-flag:missing/);
  assert.equal(roP6ChoiceForm({ formFlag: 2 }), null, 'flag 2 mounts no form (@0x1b5664)');
  assert.equal(roP6ChoiceForm({ formFlag: 0 }), ROP6_SELECT_TWO_FORM);
  assert.equal(roP6ChoiceForm({ formFlag: 1 }), ROP6_SELECT_THREE_FORM);
  assert.throws(() => roP6ChoiceModel({ formFlag: 0, rowCount: 2, answers: [1, 2, 3, 4] }), (e) => e.code === 'rop6-ui-choice-too-many');
});

test('play: [P6-C03] 25033 via the real merge(29,28) lane is a Sel2 — the 3rd op102 (332) is dropped, row 2 refuses, row 0 crosses to 25330', async () => {
  const { loop, drain, slot, script } = await htLoop([25, 26]);
  loop.startEpisode({ epiNum: 0, goalIdx: 27 });
  assert.equal(loop.mapFirstScript().fired, 1022);
  drain();
  const use = (item) => { const r = loop.invenUse(slot(item), script(item, 8)); drain(); return r.fired; };
  const pass = (item) => { const r = loop.invenPass(slot(item), script(item, 0xc), 0); drain(); return r.fired; };
  const merge = (a, bb, row) => { const r = loop.invenMerge(slot(a), slot(bb)); assert.equal(r.rc, 0); drain([row]); return r.fired; };
  assert.deepEqual([use(22), use(25), merge(22, 23, 0), pass(27), merge(26, 25, 1), merge(27, 24, 0)], [25010, 25013, 25030, 25025, 25031, 25032]);
  const m = loop.invenMerge(slot(29), slot(28));
  assert.deepEqual([m.rc, m.row, m.fired], [0, 18, 25033], 'SET_12 row 18 = merge(29,28) -> script 33 + band 25000');
  let ch = null;
  for (let i = 0; i < 2000 && !ch; i += 1) {
    const w = loop.tick().waits || [];
    if (w.includes('choice')) ch = loop.published.choice;
    else if (w.includes('text')) loop.advanceText();
  }
  assert.ok(ch, '25033 parks on its select');
  assert.deepEqual([ch.formFlag, ch.rowCount, ch.seconds, ch.highlighted, ch.confirmLocked, ch.answers.map((a) => a.branch)], [0, 2, 0, -1, false, [330, 331]], 'the third answer (332) is dropped');
  assert.equal(roP6ChoiceForm(ch), ROP6_SELECT_TWO_FORM);
  const bad = loop.answerChoice(2);
  assert.equal(bad.verb, 'bad-choice:2:of2');
  assert.deepEqual(bad.waits, ['choice']);
  loop.tick();
  assert.ok(loop.waits().includes('choice') && loop.published.choice, 'the refused row leaves the select open');
  assert.equal(loop.answerChoice(0).verb, 'choice:0');
  drain();
  const p = loop.crossState().path;
  assert.ok(p.includes('select-answer:25330') && !p.includes('select-answer:25332'), 'row 0 crosses to 25330, never 25332');
  assert.deepEqual(loop.itemState().slots, [30]);
});

// [P6-C03] the release lane (THEATER ChangeAnsMot @0x1b57b0 -> TalkBack_SpriteEnd @0x1b5954)
const c03Lane = (evs) => evs.filter((e) => /^select-(highlight|confirm|answer|timeout)$/.test(e.k))
  .map((e) => `${e.k}:${e.index}:${e.branch}`);
const c03LaneSfx = (evs) => evs.filter((e) => /^select-(highlight|confirm|answer|timeout)$/.test(e.k))
  .map((e) => [e.k, e.index, e.branch, e.sfx ?? null]);

test('play: [P6-C03] untimed 3010: first release highlights, second confirms, the fire waits for TalkBack (ChangeAnsMot T @0x1b57b0, TalkBack_SpriteEnd T @0x1b5954)', () => {
  assert.deepEqual(ROP6_VM_SELECT_SFX, { highlight: 'select_first_select', confirm: 'select_second_select' });
  // First release on row 1 only highlights.
  const a = c03Choice(3010);
  assert.equal(a.sess.releaseChoiceRow(1), null);
  assert.deepEqual(c03LaneSfx(a.sess.takeEvents()), [['select-highlight', 1, 12, 'select_first_select']], 'no fire: ChangeAnsMot highlight leg');
  assert.deepEqual([a.sess.vmChoiceState().highlighted, a.sess.vmChoiceState().open, a.sess.vmChoiceState().confirmLocked], [1, true, false]);
  for (let k = 0; k < 30; k += 1) a.sess.tick(a.next + k * ROP6_FRAME_PERIOD_MS);
  assert.deepEqual(a.sess.waits(), ['choice'], 'the select stays parked after a highlight');
  assert.deepEqual(c03Lane(a.sess.takeEvents()), [], '30 highlight frames fire nothing');
  assert.equal(a.sess.choiceTalkBackEnd(), 'choice-not-confirmed', 'no confirm -> no TalkBack fire');
  // Two releases on row 0: highlight then confirm.
  const b = c03Choice(3010);
  assert.equal(b.sess.releaseChoiceRow(0), null);
  assert.equal(b.sess.releaseChoiceRow(0), null);
  assert.deepEqual(c03LaneSfx(b.sess.takeEvents()),
    [['select-highlight', 0, 11, 'select_first_select'], ['select-confirm', 0, 11, 'select_second_select']],
    'second release on the same row = confirm leg');
  assert.deepEqual([b.sess.vmChoiceState().highlighted, b.sess.vmChoiceState().open, b.sess.vmChoiceState().confirmLocked, b.sess.vmChoiceState().answer], [0, true, true, null]);
  b.sess.tick(b.next); // one more frame: the form is closing, still parked until TalkBack
  assert.deepEqual(b.sess.waits(), ['choice']);
  // While locked, further releases refuse by name.
  assert.equal(b.sess.releaseChoiceRow(1), 'choice-confirm-locked');
  assert.equal(b.sess.answerChoice(1), 'choice-confirm-locked');
  assert.equal(b.sess.vmChoiceState().highlighted, 0, 'the highlight is pinned through the close');
  // TalkBack motion-2 end fires the branch.
  assert.equal(b.sess.choiceTalkBackEnd(), null);
  assert.deepEqual(c03Lane(b.sess.takeEvents()), ['select-answer:0:11'], 'the branch fires at TalkBack end only');
  assert.deepEqual(b.sess.vmChoiceState().answer, { index: 0, branch: 11 });
  assert.deepEqual([b.sess.vmChoiceState().open, b.sess.vmChoiceState().highlighted], [false, -1], 'InitSelect @0x1b5738/@0x1b573e');
  // Closed: both verbs refuse, and the next tick no longer waits on choice.
  assert.equal(b.sess.choiceTalkBackEnd(), 'choice-not-open');
  assert.equal(b.sess.releaseChoiceRow(0), 'choice-not-open');
  b.sess.tick(b.next + 1000);
  assert.ok(!b.sess.waits().includes('choice'), 'the fire released the park');
});

test('play: [P6-C03] timed choices start on row 0 (SetSelectStart @0x1b4e32)', () => {
  const a = c03Choice(39004);
  assert.equal(a.sess.releaseChoiceRow(0), null);
  assert.deepEqual(c03Lane(a.sess.takeEvents()), ['select-confirm:0:6'], 'row 0 is pre-highlighted: one release confirms, no highlight');
  assert.equal(a.sess.choiceTalkBackEnd(), null);
  assert.deepEqual(c03Lane(a.sess.takeEvents()), ['select-answer:0:6']);
  const b = c03Choice(39004);
  assert.equal(b.sess.releaseChoiceRow(1), null);
  assert.deepEqual(c03Lane(b.sess.takeEvents()), ['select-highlight:1:7']);
  assert.equal(b.sess.releaseChoiceRow(1), null);
  assert.equal(b.sess.choiceTalkBackEnd(), null);
  assert.deepEqual(c03Lane(b.sess.takeEvents()), ['select-confirm:1:7', 'select-answer:1:7']);
  const c = c03Choice(35004);
  assert.equal(c.sess.releaseChoiceRow(1), null);
  assert.equal(c.sess.releaseChoiceRow(1), null);
  assert.equal(c.sess.choiceTalkBackEnd(), null);
  assert.deepEqual(c03Lane(c.sess.takeEvents()), ['select-highlight:1:6', 'select-confirm:1:6', 'select-answer:1:6'], 'Sel3 row 1');
});

test('play: [P6-C03] an expiry wins at any phase; bad rows change nothing (SelectAns(-1) @0x1b5ce0)', () => {
  const prevPolicy = getActiveRoP6PatchPolicy();
  setActiveRoP6PatchPolicy(STRICT_ORIGINAL_ROP6_POLICY);
  try {
    const a = c03Choice(39004);
    assert.equal(a.sess.releaseChoiceRow(1), null);
    assert.equal(a.sess.releaseChoiceRow(1), null);
    a.sess.takeEvents();
    assert.equal(a.sess.timeoutChoice(), null);
    assert.deepEqual(c03Lane(a.sess.takeEvents()), ['select-timeout:-1:5'], 'the slot-0 expiry fires the default branch (ROP6-B12 strict-original)');
    assert.deepEqual(a.sess.vmChoiceState().answer, { index: -1, branch: 5 });
    const b = c03Choice(39004);
    assert.equal(b.sess.releaseChoiceRow(0), null);
    b.sess.takeEvents();
    assert.equal(b.sess.timeoutChoice(), null);
    assert.deepEqual(c03Lane(b.sess.takeEvents()), ['select-timeout:-1:5'], 'no [+0x33] check: the expiry wins mid-confirm (ROP6-B12 strict-original)');
    assert.equal(b.sess.choiceTalkBackEnd(), 'choice-not-open', 'the late TalkBack fires nothing');
    assert.deepEqual(c03Lane(b.sess.takeEvents()), []);
    const c = c03Choice(3010);
    for (const bad of [null, undefined, -1, 1.5, 2, '0']) {
      assert.match(c.sess.releaseChoiceRow(bad), /^bad-choice:/, `releaseChoiceRow(${String(bad)}) refuses`);
    }
    assert.equal(c.sess.vmChoiceState().highlighted, -1, 'a bad row never highlights');
    assert.deepEqual(c03Lane(c.sess.takeEvents()), []);
    const d = c03Choice(25033);
    assert.equal(d.sess.releaseChoiceRow(2), 'bad-choice:2:of2', 'the dropped Sel2 row is unreachable');
    const e = c03Choice(45034);
    assert.equal(e.sess.releaseChoiceRow(2), null, 'Sel3 keeps row 2');
    assert.equal(e.sess.vmChoiceState().highlighted, 2);
  } finally {
    setActiveRoP6PatchPolicy(prevPolicy);
  }
});

test('play: [P6-C03] answerChoice is the collapsed native sequence (driver composite)', () => {
  const a = c03Choice(3010);
  assert.equal(a.sess.answerChoice(1), null);
  assert.deepEqual(c03Lane(a.sess.takeEvents()), ['select-highlight:1:12', 'select-confirm:1:12', 'select-answer:1:12']);
  assert.deepEqual(a.sess.vmChoiceState().answer, { index: 1, branch: 12 });
  const b = c03Choice(39004);
  assert.equal(b.sess.answerChoice(0), null);
  assert.deepEqual(c03Lane(b.sess.takeEvents()), ['select-confirm:0:6', 'select-answer:0:6'], 'timed row 0 skips the highlight');
  const c = c03Choice(3010);
  assert.equal(c.sess.releaseChoiceRow(0), null);
  c.sess.takeEvents();
  assert.equal(c.sess.answerChoice(0), null);
  assert.deepEqual(c03Lane(c.sess.takeEvents()), ['select-confirm:0:11', 'select-answer:0:11'], 'an already-highlighted row confirms then fires');
});

// ---------------------------------------------------------------------------
// [P6-C10] op198 saves A{3,6} right after its unlock (THEATER case @0x19b54c:
// SetSwitchExtra @0x19b570 -> Save(2,-1,-1) @0x19b584 -> StartScriptNetwork(36) @0x19b58c).
// 45005 is the one shipped op198 site with no later op114/op116 (its tail is op77, op2).
// ---------------------------------------------------------------------------

const C10_KEY = `${ROP6_SAVE_NS}save`;
function c10Storage() {
  const store = new Map();
  const s = { writes: 0 };
  s.setItem = (k, v) => { s.writes += 1; store.set(k, v); };
  s.getItem = (k) => (store.has(k) ? store.get(k) : null);
  return s;
}
/** Play 45005 to its End by player verbs. Returns the save/run emits in order and, at the
 *  unlock tick, what a reload would read right then. */
function c10Play45005(loop, storage) {
  const lane = [];
  let atUnlock = null;
  let r = null;
  const w0 = storage.writes;
  loop.startBlock(45005);
  for (let i = 0; i < 6000; i += 1) {
    r = loop.tick();
    const ev = loop.events();
    for (const e of ev) if (e.k === 'save' || e.k === 'run') lane.push(`${e.k}|op=${e.op}|at=${e.at}|case=${e.saveCase ?? ''}|task=${e.netTask ?? ''}`);
    if (ev.some((e) => e.k === 'run')) {
      atUnlock = { writes: storage.writes - w0, ext17: storage.getItem(C10_KEY) === null ? null : readRoP6Save(storage).gs.getSwitchExtra(0, 17) };
    }
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    if (['done', 'refused', 'seam'].includes(r.status)) break;
  }
  return { r, lane, atUnlock, writes: storage.writes - w0 };
}

test('play: [P6-C10] op198 writes A{3,6} in its own tick, after the unlock and before T36: 45005 keeps ending 17 across a reload and a Continue; the D file, slot 4 and the last-save record stay', async () => {
  const b = await boot();
  const storage = c10Storage();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.startEpisode({ epiNum: 1 });
  assert.equal(loop.saveManual({ netOk: true }).saved, true, 'the Continue checkpoint d_001 (SaveNetCB Save case 0)');
  const before = JSON.parse(storage.getItem(C10_KEY));
  const record = loop.gameSwitch().getLastSaveEpiNumAndClear();
  const t36 = () => loop.net.exchanges.filter((x) => x.task === 36).length;
  const t36Before = t36();
  const { r, lane, atUnlock, writes } = c10Play45005(loop, storage);
  assert.equal(r.status, 'done', `45005 drains by player verbs (${JSON.stringify(r.refusal ?? null)})`);
  assert.deepEqual(lane, ['save|op=116|at=2360|case=2|task=36', 'save|op=198|at=2388|case=2|task=', 'run|op=198|at=2388|case=|task=36'],
    'op116 (Save(2) + T36), then op198: its Save(2) emit precedes the run emit that carries the one T36');
  assert.deepEqual(atUnlock, { writes: 2, ext17: 1 }, 'the op198 write landed in the unlock tick itself: a reload right after it reads ending 17');
  assert.equal(writes, 2, 'one write per Save; the op77 exit writes nothing');
  assert.equal(t36() - t36Before, 2, 'still one T36 per op116/op198 (the save adds no exchange)');
  const after = JSON.parse(storage.getItem(C10_KEY));
  assert.equal(JSON.stringify(after.dFiles), JSON.stringify(before.dFiles), 'd_001 byte-identical: payload, position, map/vars/inv tails, savedAtMs');
  const gs = loop.gameSwitch();
  const slotHex = (env, name) => {
    const a = rop6B64ToBytes(env.a);
    const o = rop6SfAOffset(gs, ROP6_A_SLOTS.indexOf(name));
    return Buffer.from(a.subarray(o, o + 1 + rop6ASubSize(gs, name))).toString('hex');
  };
  assert.equal(slotHex(after, 'lastDSaveInfo'), slotHex(before, 'lastDSaveInfo'), 'slot 4 (SaveLastDSaveInfo) is not written by case 2');
  assert.deepEqual(gs.getLastSaveEpiNumAndClear(), record, 'the runtime last-save record is untouched');
  assert.equal(rop6B64ToBytes(after.ext[0])[4], 0x10, 'the K lane carries the kind-0 pool: id 17 = byte 4, 0x10');
  const back = readRoP6Save(storage);
  assert.equal(back.gs.getSwitchExtra(0, 17), 1, 'reload: ending 17 stays unlocked (0 before P6-C10)');
  assert.deepEqual([back.hasD, back.epi], [true, 1], 'the episode-1 Continue file is still there');
  assert.deepEqual(readRoP6SaveContinueEpis(storage), [1]);
  // The hub Continue without a reload is Load case 1: InitNonSaveGameData(0), then LoadAData(3) @0x1f0de6 ->
  // LoadKData memcpy(GS+0x31c0e, K, 0x99) @0x1a2718-0x1a2726 replaces the live pools with the stored K.
  const lc = loop.loadCheckpoint();
  assert.deepEqual([lc.loaded, lc.installed, lc.init, lc.dName], [true, true, false, 'd_001'], 'the Continue installs d_001');
  assert.equal(loop.gameSwitch().getSwitchExtra(0, 17), 1, 'the Continue keeps ending 17 (0 before P6-C10: the K that op116 @2360 wrote predates the unlock)');
});

test('play: [P6-C10] the op198 save on a fresh store creates no Continue file, never revives a deleted one, and the +0x36 lock skips it silently while T36 still runs', async () => {
  // (a) no stored envelope: op116 then op198 write A-only envelopes; no d_%03d appears
  const b1 = await boot();
  const s1 = c10Storage();
  const l1 = createRoP6PlayLoop({ boot: b1, tables: b1.tables, surface: SURFACE, storage: s1 });
  l1.startEpisode({ epiNum: 1 });
  const p1 = c10Play45005(l1, s1);
  assert.equal(p1.r.status, 'done');
  assert.equal(p1.writes, 2);
  assert.deepEqual(JSON.parse(s1.getItem(C10_KEY)).dFiles, {}, 'no D file is invented');
  assert.deepEqual(readRoP6SaveContinueEpis(s1), []);
  const r1 = readRoP6Save(s1);
  assert.deepEqual([r1.hasD, r1.gs.getSwitchExtra(0, 17)], [false, 1], 'IsExistContinueFile false; the K lane still persists the unlock');
  // (b) an act clear deleted d_001 (DeleteDFile(1, false), P6-C08): the A-only write keeps it deleted
  const b2 = await boot();
  const s2 = c10Storage();
  const l2 = createRoP6PlayLoop({ boot: b2, tables: b2.tables, surface: SURFACE, storage: s2 });
  l2.startEpisode({ epiNum: 1 });
  assert.equal(l2.saveManual({ netOk: true }).saved, true);
  assert.equal(removeEpisodeCheckpoint(s2, 1).removed, true);
  const p2 = c10Play45005(l2, s2);
  assert.equal(p2.r.status, 'done');
  assert.deepEqual(Object.keys(JSON.parse(s2.getItem(C10_KEY)).dFiles), [], 'd_001 stays deleted');
  assert.equal(readRoP6Save(s2).gs.getSwitchExtra(0, 17), 1);
  // (c) Save returns at [this+0x36] (ldrb @0x1f0c26, pop @0x1f0c32): nothing is written, the block
  // goes on, and StartScriptNetwork(36) (outside Save) still runs for op116 and op198
  const b3 = await boot();
  const s3 = c10Storage();
  const l3 = createRoP6PlayLoop({ boot: b3, tables: b3.tables, surface: SURFACE, storage: s3 });
  l3.startEpisode({ epiNum: 1 });
  l3.setSaveLock(1);
  const p3 = c10Play45005(l3, s3);
  assert.equal(p3.r.status, 'done', 'the locked save never stops the block');
  assert.equal(p3.writes, 0, 'locked: neither op116 nor op198 writes');
  assert.equal(s3.getItem(C10_KEY), null);
  assert.match(l3.lastSave.refusal, /rop6-save-locked:\+0x36/);
  assert.equal(l3.net.exchanges.filter((x) => x.task === 36).length, 2, 'both T36 sends still run');
  assert.equal(l3.gameSwitch().getSwitchExtra(0, 17), 1, 'the live unlock stands (memory only, as on the device)');
});

test('PG6-19 PlayVib sync: GS.option[0] controls onVib suppression on boot, saveOpt, and setVibOption', async () => {
  const b = await boot();
  const vibCalls = [];
  const offHosts = await createRoP6TitleHosts({
    fetchBytes,
    fetchJson,
    tables: b.tables,
    surface: SURFACE,
    manifest,
    session: { gameSwitch: { option: Uint8Array.from([0, 100, 100, 0]) } },
  });
  offHosts.audio.setVibHost((ms) => { vibCalls.push(ms); return true; });
  assert.equal(offHosts.audio.getVibOption(), false);
  assert.deepEqual(offHosts.audio.onVib({ on: true, a: 150 }), { suppressed: true, on: true });
  assert.deepEqual(vibCalls, []);
  offHosts.audio.setVibOption(true);
  assert.equal(offHosts.audio.onVib({ on: true, a: 150 }), true);
  assert.deepEqual(vibCalls, [150]);

  const liveHosts = await createRoP6TitleHosts({
    fetchBytes,
    fetchJson,
    tables: b.tables,
    surface: SURFACE,
    manifest,
  });
  liveHosts.audio.setVibHost((ms) => { vibCalls.push(ms); return true; });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, audio: liveHosts.audio });
  loop.saveOpt([0, 1, 0, 1, 50, 60, 100, 0, 0]);
  assert.equal(liveHosts.audio.getVibOption(), false, 'saveOpt(opt[0]=0) syncs audio.vibEnabled=false');
  assert.equal(liveHosts.audio.onVib({ on: true, a: 80 }).suppressed, true);
  loop.saveOpt([1, 1, 0, 1, 50, 60, 100, 0, 0]);
  assert.equal(liveHosts.audio.getVibOption(), true, 'saveOpt(opt[0]=1) syncs audio.vibEnabled=true');
  assert.equal(liveHosts.audio.onVib({ on: true, a: 80 }), true);
});

test('PG6-02 & PG6-16 play-overlay.js helpers: RESET, FlashLight, CameraFocus, and multi-slot portraits/effects', async () => {
  const b = await boot();

  // 1. PG6-02 RESET dispatch, dialog paint/tap, and storage key wipe.
  let opened = null;
  assert.equal(rop6HandleConsoleHead({ head: 'RESET' }, { openReset: (d) => { opened = d; return 'reset'; } }), 'reset');
  assert.equal(opened.head, 'RESET');
  const dlg = rop6MakeResetDialog();
  assert.equal(dlg.kind, 'confirm');
  const draws = [];
  const mk2d = () => ({
    globalAlpha: 1,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save() { draws.push('save'); },
    restore() { draws.push('restore'); },
    setTransform() {},
    translate() {},
    scale() {},
    rotate() {},
    beginPath() {},
    roundRect() { draws.push('roundRect'); },
    rect() { draws.push('rect'); },
    fill() {},
    stroke() {},
    fillRect(x, y, w, h) { draws.push(['fillRect', x, y, w, h]); },
    strokeRect(x, y, w, h) { draws.push(['strokeRect', x, y, w, h]); },
    fillText(t) { draws.push(['fillText', t]); },
    drawImage() { draws.push('drawImage'); },
    createRadialGradient() {
      return { addColorStop(o, c) { draws.push(['stop', o, c]); } };
    },
  });
  const ctx2d = mk2d();
  assert.equal('text' in ctx2d, false);
  const hits = paintRop6ResetDialog(dlg, ctx2d, { width: 1280, height: 768 });
  assert.ok(hits.some((h) => h.id === 'confirm-positive') && hits.some((h) => h.id === 'confirm-negative'));
  assert.ok(draws.some((d) => Array.isArray(d) && d[0] === 'fillText' && d[1] === dlg.title));
  assert.ok(draws.some((d) => Array.isArray(d) && d[0] === 'fillText' && d[1] === dlg.positive));
  assert.ok(draws.some((d) => Array.isArray(d) && d[0] === 'fillText' && d[1] === dlg.negative));
  assert.ok(draws.filter((d) => Array.isArray(d) && d[0] === 'fillRect').length >= 4);
  const okHit = hits.find((h) => h.id === 'confirm-positive');
  const cancelHit = hits.find((h) => h.id === 'confirm-negative');
  let resetEv = null;
  rop6HandleResetDialogTap(dlg, hits, okHit.x + 2, okHit.y + 2, { onConfirm: () => { resetEv = 'yes'; }, onCancel: () => { resetEv = 'no'; } });
  assert.equal(resetEv, 'yes');
  rop6HandleResetDialogTap(dlg, hits, cancelHit.x + 2, cancelHit.y + 2, { onConfirm: () => { resetEv = 'yes'; }, onCancel: () => { resetEv = 'no'; } });
  assert.equal(resetEv, 'no');

  const backing = new Map([
    ['roomofprey6.port.json', '1'],
    ['rop6.custom', '2'],
    ['unrelated.key', 'keep'],
  ]);
  const fakeStore = {
    get length() { return backing.size; },
    key: (i) => [...backing.keys()][i] ?? null,
    removeItem: (k) => backing.delete(k),
  };
  rop6ResetStorageKeys(fakeStore);
  assert.deepEqual([...backing.keys()], ['unrelated.key']);

  // 2. PG6-16 FlashLight & CameraFocus planners/painters.
  assert.equal(rop6FlashLightPlan({ state: -1 }), null);
  const fl = rop6FlashLightPlan({ active: true, size: 100, cx: 640, cy: 384 });
  assert.equal(fl.tileSize, 256);
  assert.equal(fl.cutout.innerRadius, 80);
  assert.equal(fl.cutout.outerRadius, 99);
  assert.ok(fl.sideTiles.length > 0);
  assert.equal(paintRoP6FlashLight(ctx2d, fl), fl.sideTiles.length + 1);

  assert.equal(rop6CameraFocusPlan({ state: 0 }), null);
  const cf = rop6CameraFocusPlan({ state: 1, big: true, cx: 400, cy: 300, alpha: 80, color: 0x102030 });
  assert.deepEqual([cf.minRadius, cf.maxRadius, cf.rgb], [230, 550, [0x10, 0x20, 0x30]]);
  assert.equal(paintRoP6CameraFocus(ctx2d, cf), 1);

  // 3. PG6-16 Multi-slot portraits & live effects before/after talk.
  const cinfo = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'costume.png', '0.bin')));
  const crecords = Array.from({ length: 28 }, (_, k) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'costume.png', `1_${k}.bin`))));
  const catalog = parseRoP6CostumeCatalog({ info: cinfo, records: crecords });
  const m0 = catalog.modelForUid(0);
  const layer0 = m0.layers[0];
  const baseSpr = parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'sprite.png', `1_${layer0.baseSet}.bin`))), layer0.baseSet);
  const sprites = new Map([[layer0.baseSet, baseSpr]]);
  const dsMap = new Map();
  const fakeImg = { width: 8, height: 8, w: 8, h: 8, rgba: new Uint8Array(8 * 8 * 4).fill(255) };
  const sv = {
    portraits: [
      { charId: 0, slot: 1, motion: 0, flag: 2, cutIdx: 0, portrait: { charId: 0, modelIdx: m0.index, layers: [{ baseSet: layer0.baseSet, partLink: layer0.partLink, costumeIdx: 0 }] } },
      { charId: 1, slot: 3, motion: 0, flag: 2, cutIdx: 0, portrait: { charId: 1, modelIdx: m0.index, layers: [{ baseSet: layer0.baseSet, partLink: layer0.partLink, costumeIdx: 0 }] } },
    ],
    eff0: [{ op: 'cover', rgb: [1, 2, 3], alpha: 50 }],
    eff1: [{ op: 'flashback', alpha01: 0.4 }],
    flashlight: fl,
    cameraFocus: cf,
    staffroll: { active: true, scrollY: 100, lines: ['CREDIT'] },
    fadeOps: [{ alpha: 40, rgb: [0, 0, 0] }, { alpha: 60, rgb: [10, 20, 30] }],
  };
  const drawn = paintRop6ScenePortraits(sv, {
    catalog,
    tables: b.tables,
    paintCtx: () => ctx2d,
    ensureBaseSet: () => {},
    ensureImage: () => {},
    getBaseSet: (setNo) => sprites.get(setNo) ?? null,
    getImage: () => fakeImg,
    dsSet: (k, v) => dsMap.set(k, v),
  });
  assert.ok(drawn >= 2, `multi-slot portraits drew ${drawn} parts across 2 slots`);
  assert.ok(dsMap.get('rop6PortraitPaint')?.startsWith(`${drawn}/`));

  const drawsBefore = draws.length;
  paintRop6LiveSceneEffectsBeforeTalk(sv, { ctx2d, canvas: { width: 1280, height: 768 }, paintCtx: () => ctx2d, ensureSpriteSet: () => {}, getSpriteSet: () => null, ensureImage: () => {}, getImage: () => null });
  paintRop6LiveSceneEffectsAfterTalk(sv, { ctx2d, canvas: { width: 1280, height: 768 } });
  assert.ok(draws.slice(drawsBefore).some((d) => Array.isArray(d) && d[0] === 'fillText' && d[1] === 'CREDIT'));
  assert.ok(draws.slice(drawsBefore).some((d) => Array.isArray(d) && d[0] === 'fillRect' && d[3] === 1280 && d[4] === 768));
});
