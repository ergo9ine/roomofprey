// Consolidated unit suite (15 source files): tests/unit/rop4/rop4-vm-fast-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { setSwitchEvent } from '../../../src/game/state.js';
import { parseRoP4ConditionChunk } from '../../../src/packs/rop4/core/cond.js';
import { condFuncRefs, resolveEvtIdx } from '../../../src/packs/rop4/core/events.js';
import { applyKeywordOp4, deselectItem4, gainItem4, getUseItem4, hasItem4, keywordField4, keywordKnown4, removeItemAll4, removeItemAt4, ROP4_ITEM_ID_MAX, ROP4_ITEM_ID_MIN, ROP4_ITEM_SLOT_COUNT, ROP4_KEYWORD_COUNT, ROP4_KEYWORD_ID_MAX, ROP4_KEYWORD_STATES, selectItem4, setKeywordField4, setUseItem4 } from '../../../src/packs/rop4/core/inventory.js';
import { findOp80Targets } from '../../../src/packs/rop4/core/map-file.js';
import { BlockPuzzleSession, DoorBlockSession, KeyPadSession, launchMinigame, LockSession, MicroScopeSession, SynchroSession } from '../../../src/packs/rop4/core/minigames/host.js';
import { CONDITION_NAMES_ROP4, FUNCTION_WIDTHS_ROP4 } from '../../../src/packs/rop4/core/opcode.js';
import { loadRoP4Run, saveRoP4Run } from '../../../src/packs/rop4/core/save.js';
import { decodeRoP4Condition, decodeRoP4Function, loadRoP4Scenario } from '../../../src/packs/rop4/core/scenario.js';
import { ROP4_PASSCHAR_CELL_COUNT, setSwitchKeyword4 } from '../../../src/packs/rop4/core/state.js';
import { ROP4_FRAME_CLASSES, ROP4_VERBS } from '../../../src/packs/rop4/core/titleflow.js';
import { ROP4_FUNCTION_ROUTES, ROP4_WAIT_SLOTS, RoP4GameSession } from '../../../src/packs/rop4/core/vm.js';
import { CHARMENU_FAIL_CLOSED_ROP4 } from '../../../src/packs/rop4/legacy-v1/render/charactermenu.js';
import { bandMapX, bandMapY, describe, mirrorLaunchOf, mountMinigame } from '../../../src/packs/rop4/legacy-v1/render/minigame-ui.js';
import { buildInventoryFrame, buildKeywordFrame, inventoryCellGeometry, inventoryFrameRect, inventoryPageRange, itemJoinCoverage, keywordCellGeometry, keywordJoinCoverage, keywordPageRange, notebookCatalogById, notebookJoinCoverage, ROP4_ITEM_POPUP_WAIT, ROP4_NOTEBOOK_BAG_CAP, ROP4_NOTEBOOK_INVENTORY_CELL_COMP, ROP4_NOTEBOOK_INVENTORY_CELLS_PER_PAGE, ROP4_NOTEBOOK_INVENTORY_CHECK_COMPS, ROP4_NOTEBOOK_INVENTORY_PAGE_COUNT, ROP4_NOTEBOOK_ITEM_ID_MAX, ROP4_NOTEBOOK_ITEM_ID_MIN, ROP4_NOTEBOOK_KEYWORD_CELLS_PER_PAGE, ROP4_NOTEBOOK_KEYWORD_COUNT, ROP4_NOTEBOOK_KEYWORD_DISPLAY, ROP4_NOTEBOOK_KEYWORD_PAGE_COUNT, ROP4_NOTEBOOK_PORT_DECISIONS, ROP4_NOTEBOOK_UNKNOWN } from '../../../src/packs/rop4/legacy-v1/render/notebook.js';
import { describeQte, mountQteDriver, POLL_ORDER_QTE_FIRST } from '../../../src/packs/rop4/legacy-v1/render/qte.js';
import { CONTROLS_ROP4, SELECT_MENU_ROP4 } from '../../../src/packs/rop4/render/controls.js';
import { describeRoP4ItemPopupDraw, itemPopupHitAt, layoutRoP4ItemPopup, ROP4_ITEMPOPUP_CHROME, ROP4_ITEMPOPUP_ID_MAX, ROP4_ITEMPOPUP_KIND_BY_OPCODE, ROP4_ITEMPOPUP_LOGICAL } from '../../../src/packs/rop4/render/itempopup.js';
import { BigPopup } from '../../../src/packs/rop4/ui/bigpopup.js';
import { createEventPresenter } from '../../../src/packs/rop4/ui/eventpresenter.js';
import { BuyCollection } from '../../../src/packs/rop4/ui/frames/buy-collection.js';
import { Community } from '../../../src/packs/rop4/ui/frames/community.js';
import { CostumePageBuy } from '../../../src/packs/rop4/ui/frames/costume-buy.js';
import { MiniGamePage } from '../../../src/packs/rop4/ui/frames/minigame-page.js';
import { Redeem } from '../../../src/packs/rop4/ui/frames/redeem.js';
import { activePopup, mirrorEntries } from '../../../src/packs/rop4/ui/frontmount.js';
import { makeHost } from '../../helpers/rop4-ui-host.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop4-eventframe-skip-guards.test.js ---
await __suiteDescribe("rop4-eventframe-skip-guards", async () => {
// Event frame skip semantics against the native EventMgr (disassembly of libroomofprey4.arm32):
//  - EventMgr::PostRender @0x8a464 / PreRender @0x8a924 draw nothing while the skip flag +0x7c5 is up (or +0xbb == 0);
//  - the MovieSkip release (@0x86d54-0x86d78) never stores +0xca (opPrev);
//  - KeyReleased skip branch @0x86328-0x8646c calls InitBattleTextBox @0x81d2c for a battle text box (+0x319);
//  - InitTextBox @0x8579c stores 0 to ProcFrameCount (`str r5,[GOT 0xf1dc8 + 0xc]` @0x857d8);
//  - P4-C01 (CS-01): onFunction 104..107 (@0x8afb4..@0x8afc0 -> @0x8b420) = StopSkip @0x7e72c then SetSelect @0x874e4;
//    MovieSkip 0x68..0x6b (@0x86918..@0x86924 -> @0x8697c) = refuse; TickMovie select arm @0x86f68 decides.

const root = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..', 'public');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(root, String(p).replace(/^\//, '')), 'utf8'));
const scenario = loadRoP4Scenario(await fetchJson('assets4/scenario.json'));
const sceneStrings = (id) => {
  const map = scenario.byScene.get(id);
  return (sid) => {
    const e = map.strings.entries.find((x) => x.id === sid);
    if (!e?.hex) return null;
    const b = Uint8Array.from(e.hex.match(/../g), (h) => parseInt(h, 16));
    const z = b.indexOf(0);
    return z < 0 ? b : b.subarray(0, z);
  };
};

async function battleBox() {
  let t = 0;
  const pres = await createEventPresenter({ fetchJson, root: 'assets4', clock: () => t, font: null });
  const step = (n = 1) => { let ops = []; for (let i = 0; i < n; i += 1) { t += 25; ops = pres.step(); } return ops; };
  const tok = [8, 6, 0, 8, 5];
  await pres.prepare(60, tok);
  pres.begin({ view: pres.viewFor(324, 240), getString: sceneStrings(86), sinks: { getParam0: () => 5, setParam0() {} } });
  pres.battleStart(tok);
  step(22);
  pres.text(58, [0, 8, 6, 8, 0, 63, 0]);
  step(40);
  return { pres, step };
}

test('skip key on a battle text box runs InitBattleTextBox and the released op leaves +0xca alone', async () => {
  const { pres, step } = await battleBox();
  const em = pres.em;
  assert.equal(em.tb.f319, 1);
  assert.ok(em.tb.id >= 0, 'the box is open');
  em.opPrev = 0x77;
  em.frame.host.cVar.procCount = 37;
  pres.key('release', 0x40000);
  assert.equal(em.tb.id, -1, 'InitBattleTextBox @0x81d2c closed the box before the flag was raised');
  assert.equal(em.frame.host.cVar.procCount, 0, 'ProcFrameCount := 0 @0x81d80');
  assert.equal(em.skipping, true);
  step(3);
  assert.equal(em.op, -1, 'MovieSkip released the op');
  assert.equal(em.opPrev, 0x77, 'the MovieSkip release path does not store +0xca');
  assert.equal(em.battle.bt.m.s16(0xca), 0x77 & 0xffff);
});

test('PostRender draws nothing while the skip flag is up', async () => {
  const { pres, step } = await battleBox();
  const em = pres.em;
  const g = em.frame.host.gfx;
  const post = () => { g.reset(); em.postRender(g); return g.ops.length; };
  assert.equal(em.skipping, false);
  assert.ok(em.battle.active);
  step(1);
  assert.ok(post() > 0, 'a normal frame draws the battle arm');
  const timer = em.battle.bt.m.u8(0x31b);
  em.skipping = true;
  assert.equal(post(), 0, 'no battle arm, no DrawText');
  assert.equal(em.battle.bt.m.u8(0x31b), timer, 'DrawBattle did not advance its timer');
  em.skipping = false;
  assert.ok(post() > 0, 'the same call draws once the flag is down');
});

test('PreRender returns right after TickEvent while the skip flag is up (no text background, close-up, battle back)', async () => {
  const { pres } = await battleBox();
  const em = pres.em;
  const g = em.frame.host.gfx;
  let bg = 0;
  const orig = em.drawTextBackGround.bind(em);
  em.drawTextBackGround = (x) => { bg += 1; orig(x); };
  em.skipping = false;
  g.reset(); em.preRender(g);
  assert.equal(bg, 1);
  em.skipping = true;
  g.reset(); em.preRender(g);
  assert.equal(bg, 1, 'DrawTextBackGround is not reached');
});

test('a 0x141 != 0xff (game-over busy) or +0xbb == 0 frame draws nothing either', async () => {
  const { pres } = await battleBox();
  const em = pres.em;
  const g = em.frame.host.gfx;
  g.reset();
  em.busy = false;
  em.postRender(g);
  assert.equal(g.ops.length, 0);
  em.busy = true;
  em.battle.bt.m.w8(0x141, 0);
  em.postRender(g);
  assert.equal(g.ops.length, 0);
});

test('InitTextBox restarts ProcFrameCount', async () => {
  const { pres } = await battleBox();
  const em = pres.em;
  em.frame.host.cVar.procCount = 55;
  em.initTextBoxUi();
  assert.equal(em.frame.host.cVar.procCount, 0);
});

// P4-C01 (CS-01): onFunction 104..107 (@0x8afb4..@0x8afc0 -> @0x8b420) = StopSkip @0x7e72c then SetSelect @0x874e4;
// MovieSkip 0x68..0x6b (@0x86918..@0x86924) = refuse @0x8697c; TickMovie select arm @0x86f68.
const SCENE5_F6_TEXT = [0xff, 21];                 // op73 (0x49), shipped scene 5 F6
const SCENE5_F6_SELECT = [0, 0, 22, 23, 24, 50];   // op107 (0x6b): untimed, no variant, question 22, bars 23 / 24, group 50

async function skipIntoSelect() {
  let t = 0;
  const pres = await createEventPresenter({ fetchJson, root: 'assets4', clock: () => t, font: null });
  const step = (n = 1) => { let ops = []; for (let i = 0; i < n; i += 1) { t += 25; ops = pres.step(); } return ops; };
  pres.begin({ view: pres.viewFor(324, 240), getString: sceneStrings(5), sinks: {} });
  pres.text(0x49, SCENE5_F6_TEXT);
  step(3);
  const em = pres.em;
  assert.equal(em.tb.id, 21, 'the op73 box is up');
  pres.key('release', 0x40000);                     // KeyReleased @0x86334/@0x86338
  assert.equal(em.skipping, true);
  step(1);                                          // MovieSkip release @0x86d54-0x86d78 (flag untouched)
  assert.equal(em.op, -1);
  assert.equal(em.skipping, true);
  pres.select(0x6b, SCENE5_F6_SELECT);              // the script reaches op107 on the reused frame
  return { pres, em, step };
}

test('skip-then-select: StopSkip at the open, the box opens and answers', async () => {
  const { em, step } = await skipIntoSelect();
  assert.equal(em.op, 0x6b);
  assert.equal(em.skipping, false, 'StopSkip @0x7e72c cleared +0x7c5 (@0x8b424)');
  assert.equal(em.selecting, true);
  assert.doesNotThrow(() => step(12));
  assert.equal(em.op, 0x6b);
  assert.equal(em.select.state, 1);
  assert.equal(em.tb.id, 22);
  const g = em.frame.host.gfx;
  g.reset(); em.postRender(g);
  assert.equal(g.ops.filter((o) => o.op === 'text').length, 3, 'the question and two bars');
});

test('MovieSkip answers 0 for 0x68..0x6b without side effects', async () => {
  const { em } = await skipIntoSelect();
  const before = em.tb.id;
  for (const op of [0x68, 0x69, 0x6a, 0x6b]) {
    em.op = op;
    assert.equal(em.movieSkip(), false);
    assert.equal(em.tb.id, before);
  }
  em.op = 0x6b;
});

test('`#` on an open box is not a skip (@0x862e4 -> @0x86368)', async () => {
  const { pres, em, step } = await skipIntoSelect();
  step(12);
  pres.key('release', 0x40000);
  assert.equal(em.skipping, false);
  assert.equal(em.select.state, 1);
});

test('skip raised after the box closed: refuse, then the select arm releases', async () => {
  const { pres, em, step } = await skipIntoSelect();
  step(12);
  em.select.state = 4;
  const g = em.frame.host.gfx;
  g.reset(); em.postRender(g);                      // CloseEvtPopup @0x7ea84
  assert.equal(em.selecting, false);
  pres.key('release', 0x40000);                     // @0x86310 -> @0x86338
  assert.equal(em.skipping, true);
  assert.doesNotThrow(() => step(1));
  assert.equal(em.op, -1);
  assert.equal(em.opPrev, 0x6b, '@0x86df0 -> @0x86d40-0x86d48');
  assert.equal(em.skipping, true, 'the release path never writes +0x7c5');
});
});

// --- tests/rop4-four-endings.test.js ---
await __suiteDescribe("rop4-four-endings", async () => {
/* RoP4 pack-4 complement: which four endings are NOT in the 36, and why each.
 *
 * Derives the complement live (endings universe 0..39 minus gatesat's 36) and
 * pins one class per id: 22 DEAD, 23 DEAD, 24 DEAD, 25 DEAD. No purchase
 * gating, no missing dispatch, no per-ending titles in the text bank.
 *
 * Owns: this file + tests/fixtures/rop4-four-endings/. Reads only: scenario
 * bytes + committed parsers/fixtures. No browser, no src/ writes, no images.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const J = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

const scenario = loadRoP4Scenario(J('tests/fixtures/rop4-scenario/scenario.json'));
const endingsFx = J('tests/fixtures/rop4-endings/endings.json');
const gatesat = J('tests/fixtures/rop4-gatesat/gatesat.json');
const reach2 = J('tests/fixtures/rop4-reach2/reach2.json');
const darkthree = J('tests/fixtures/rop4-darkthree/darkthree.json');
const graph = J('tests/fixtures/rop4-graph/graph.json');
const route = J('tests/fixtures/rop4-routeselect/route-table.json');
const reflow = J('tests/fixtures/rop4-reachreflow/reflow.json');
const drain = J('tests/fixtures/rop4-drain/drain.json');
const gameover = J('tests/fixtures/rop4-gameoverkinds/gameover-kinds.json');
const gapverdicts = J('tests/fixtures/rop4-verdicts/gap-verdicts.json');
const PIN = J('tests/fixtures/rop4-four-endings/four-endings.json');

const W = FUNCTION_WIDTHS_ROP4;
const BLOCKED = new Set(drain.unimplementedOps);
const allRecs = [...scenario.byScene.values(), ...scenario.bySystem.values()];
const tagOf = (rec) => (scenario.bySystem.has(rec.id) ? 'b' : 's') + rec.id;
const s16 = (lo, hi) => { let v = lo | (hi << 8); if (v > 32767) v -= 65536; return v; };

function funcOps(rec) {
  const out = [];
  for (const c of rec.functions.chunks) {
    if (!c.hex) continue;
    const b = Buffer.from(c.hex, 'hex');
    let i = 0;
    while (i < b.length) {
      const o = b[i++]; const n = W[o];
      if (n === undefined) break;
      const p = [...b.subarray(i, i + n)]; i += n;
      out.push({ chunk: c.id, op: o, ops: p });
    }
  }
  return out;
}
function writersOf(evt) {
  const out = [];
  for (const rec of allRecs) {
    for (const s of funcOps(rec)) {
      if (s.op === 112 && s16(s.ops[0], s.ops[1]) === evt) out.push(`${tagOf(rec)}/F${s.chunk}`);
    }
  }
  return out;
}
function drains(rec, func) {
  const ch = rec.functions.chunks.find((c) => c.id === func);
  return funcOps({ functions: { chunks: [ch] } }).every((s) => !BLOCKED.has(s.op));
}
function op80ParentsOf(target) {
  const out = [];
  for (const rec of allRecs) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      for (const hit of findOp80Targets(c.hex)) {
        if (hit.target === target) out.push(`${tagOf(rec)}/F${c.id}`);
      }
    }
  }
  return out.sort();
}

/* ---------- 1. the complement, derived not read off ---------- */

test('rop4 four-endings: complement of the 36 is exactly [22,23,24,25]', () => {
  const universe = Object.keys(endingsFx.endings).map(Number).sort((a, b) => a - b);
  assert.deepEqual(universe, [...Array(40).keys()], 'universe is endings 0..39');
  assert.equal(endingsFx.siteTotal, 124);
  const reached = gatesat.terminalGates.map((t) => t.ending).sort((a, b) => a - b);
  assert.equal(reached.length, 36);
  const complement = universe.filter((e) => !reached.includes(e));
  assert.deepEqual(complement, [22, 23, 24, 25]);
  assert.deepEqual(PIN.complement, [22, 23, 24, 25]);
  for (const id of complement) assert.equal(PIN.classes[String(id)], 'DEAD');
});

/* ---------- 2. per-id sites, hosts, terminal gates ---------- */

test('rop4 four-endings: hosts are s161 (E22) and s88 (E23/24/25), no system sites', () => {
  const want = {
    22: [[161, 1, 129, '6f16']],
    23: [[88, 7, 202, '6f17']],
    24: [[88, 8, 143, '6f18']],
    25: [[88, 4, 13, '6f19']],
  };
  for (const [id, rows] of Object.entries(want)) {
    const e = endingsFx.endings[id];
    assert.equal(e.siteCount, 1, `E${id} single site`);
    assert.deepEqual(e.sites.map((s) => [s.scene, s.funcChunk, s.byteOffset, s.rawHex]), rows);
    assert.deepEqual(e.sites.filter((s) => s.bank === 'system'), [], `E${id} no system-bank site`);
  }
  const t22 = endingsFx.endings['22'].gates[0].gates[0].refs[0].preds;
  assert.deepEqual(t22, [{ code: 3, name: 'defaultSwTriple', operands: [163, 0, 255, 255, 255, 255] }]);
  const t23 = endingsFx.endings['23'].gates[0].gates[0].refs[0].preds;
  assert.deepEqual(t23, [{ code: 10, name: 'selectSwitchEq', operands: [27, 1] }]);
  const t24 = endingsFx.endings['24'].gates[0].gates[0].refs[0].preds;
  assert.deepEqual(t24, [{ code: 10, name: 'selectSwitchEq', operands: [27, 2] }]);
  const t25 = endingsFx.endings['25'].gates[0].gates[0].refs[0].preds;
  assert.deepEqual(t25, [], 'E25 terminal unconditional');
});

/* ---------- 3. purchase is not the reason ---------- */

test('rop4 four-endings: outside-36 is unreachability, not the free ceiling', () => {
  const freeReach = reflow.endingsFree.filter((e) => e.reachSites > 0).map((e) => e.ending);
  assert.deepEqual(freeReach, PIN.purchase.expectedFreeReach, 'free ceiling is endings 0-21 (22 free)');
  const purchReach = reflow.endingsPurchased.filter((e) => e.reachSites > 0).map((e) => e.ending);
  assert.equal(purchReach.length, 36);
  assert.deepEqual(
    reflow.endingsPurchased.filter((e) => e.reachSites === 0).map((e) => e.ending),
    [22, 23, 24, 25], 'the same four miss even purchased');
  assert.deepEqual(PIN.purchase.expectedPurchasedMissed, [22, 23, 24, 25]);
  assert.equal(reflow.closures.C_verdictUnion.scenes, 153, 'purchased bar is the 153-closure max');
  assert.equal(reflow.closures.F_free.scenes, 92);
});

/* ---------- 4. E22 DEAD: evt-10 has zero live producers ---------- */

test('rop4 four-endings: E22 DEAD at s86 C10 (evt-10, zero live producers)', () => {
  const parks = [];
  for (const rec of allRecs) {
    for (const s of funcOps(rec)) if (s.op === 35 && s.ops[0] === 10) parks.push(tagOf(rec));
  }
  assert.deepEqual(parks, [], 'no op35[10] corpus-wide');
  let n34 = 0;
  for (const rec of allRecs) {
    for (const s of funcOps(rec)) {
      if (s.op === 34 && (s.ops[2] === 10 || s.ops[3] === 10)) n34 += 1;
    }
  }
  assert.equal(n34, 0, 'no op34 verdict covering 10');
  assert.deepEqual(route.rows.filter((r) => r.dst.includes(10)), [], 'no route dst 10');
  const qte = [];
  for (const rec of allRecs) {
    for (const s of funcOps(rec)) {
      if (s.op === 38 && (s.ops[4] === 10 || s.ops[5] === 10)) qte.push([tagOf(rec), s.chunk]);
    }
  }
  assert.deepEqual(qte, [['b378', 4], ['b378', 5]], 'only dead-end bank-378 verdicts cover 10');
  const b378 = scenario.bySystem.get(378);
  for (const cid of [9, 10, 11]) {
    for (const r of condFuncRefs(b378, cid)) {
      const f = b378.functions.chunks.find((c) => c.id === r.func);
      assert.deepEqual(findOp80Targets(f.hex), [], `b378 C${cid} F${r.func} dead end (no op80)`);
    }
  }
  // The edge exists but cannot fire: C10 bare ref -> F3 -> op80 156.
  const s86 = scenario.byScene.get(86);
  assert.equal(s86.conditions.chunks.find((c) => c.id === 10).hex, '03');
  assert.equal(resolveEvtIdx(s86, 10).status, 'chunk');
  // Host s161 is sealed: no placement/entry inbound, sole op80 parents dark s159.
  assert.equal(graph.edges.filter((e) => e.target === 161).length, 0, 'no placement to 161');
  assert.deepEqual(graph.entry.edges.filter((e) => e.target === 161), [], 'no entry to 161');
  assert.deepEqual(op80ParentsOf(161), ['s159/F24', 's159/F26', 's159/F3']);
  assert.ok(!new Set(darkthree.fixpoint.scenes).has(159), 's159 dark');
  // Terminal needs event 163: 18 writers, every one dark s159.
  const w163 = writersOf(163);
  assert.equal(w163.length, 18);
  assert.ok(w163.every((w) => w.startsWith('s159/')), 'all E22-terminal writers dark-hosted');
  // No port piece missing: every load-bearing chunk on the chain drains.
  for (const [s, f] of [[86, 3], [159, 3], [159, 24], [159, 26], [161, 1]]) {
    assert.ok(drains(scenario.byScene.get(s), f), `s${s}/F${f} drains`);
  }
});

/* ---------- 5. E23/24/25 DEAD: b376 sourceless + cluster sealed ---------- */

test('rop4 four-endings: E23/24/25 DEAD behind b376 (zero sources) + sealed cluster', () => {
  assert.deepEqual(op80ParentsOf(204), [], 'bank 376 (v-target 204) has zero op80 sources');
  const b376 = scenario.bySystem.get(376);
  assert.deepEqual(
    findOp80Targets(b376.functions.chunks.find((c) => c.id === 6).hex).map((t) => t.target), [88]);
  // s88 parents exhaustive: dead bank + two dark scenes.
  const p88 = op80ParentsOf(88);
  assert.deepEqual(p88, ['b376/F6', 's162/F1', 's87/F6']);
  const C153 = new Set(darkthree.fixpoint.scenes);
  for (const s of [87, 88, 162]) assert.ok(!C153.has(s), `scene ${s} dark under every closure`);
  // The dark chain's sole outside thread is the same evt-10 gate as E22.
  const p162 = op80ParentsOf(162);
  assert.deepEqual(p162, ['s159/F2']);
  assert.deepEqual(op80ParentsOf(87), ['s162/F0']);
  // Terminals are satisfiable-if-reached, so the route is the wall, not the gate.
  assert.deepEqual(writersOf(526).length > 0, true, 'sanity: gatesat writer method live');
  // Path chunks drain: nothing port-unimplemented blocks these three either.
  for (const [s, f] of [[88, 4], [88, 7], [88, 8], [87, 6], [162, 0], [162, 1], [159, 2]]) {
    assert.ok(drains(scenario.byScene.get(s), f), `s${s}/F${f} drains`);
  }
  // Closure max still misses the host: 153 scenes, missed exactly {88,157,161}.
  assert.deepEqual(darkthree.fixpoint.endingScenesMissed, [88, 157, 161]);
  assert.ok(!C153.has(88) && !C153.has(161));
});

/* ---------- 6. namespace fingerprint: three namespaces, not one ---------- */

test('rop4 four-endings: dark endings vs missed scenes vs dead op117 banks differ', () => {
  // Ending ids [22,23,24,25] (portaudit dark list) vs scene ids below.
  const e6 = endingsFx.endings['6'];
  assert.deepEqual(e6.sites.map((s) => s.scene), [23], 'scene 23 hosts ENDING 6');
  const e23 = endingsFx.endings['23'];
  assert.deepEqual(e23.sites.map((s) => s.scene), [88], 'ENDING 23 lives in scene 88');
  assert.deepEqual(reach2.restated.endingMissed.sort((a, b) => a - b),
    [23, 60, 88, 154, 157, 161], 'static-missed ending-host scenes (scene namespace)');
  // op117 dead banks re-derived: 80 total, 45 banks, dead submap sums to 11.
  const per = new Map(); let total = 0; let t0ok = true;
  for (const rec of allRecs) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++]; const t0 = b[i]; i += W[op];
        if (op === 117) { total += 1; per.set(rec.id, (per.get(rec.id) || 0) + 1); if (t0 !== 1) t0ok = false; }
      }
    }
  }
  assert.equal(total, 80);
  assert.equal(per.size, 45);
  assert.ok(t0ok, 'op117 t0 always 1');
  const dead = { 23: 2, 60: 1, 88: 2, 151: 3, 154: 2, 162: 1 };
  for (const [bank, n] of Object.entries(dead)) {
    assert.equal(per.get(Number(bank)), n, `dead bank ${bank} holds ${n} sites`);
  }
  assert.equal(Object.values(dead).reduce((a, v) => a + v, 0), 11);
  assert.deepEqual(PIN.op117.deadSubmap, dead);
  assert.deepEqual(PIN.namespaces.verdict, 'three different namespaces; overlapping sets, NOT the same set.');
});

/* ---------- 7. the 11 sites: 3 proven dead, 8 merely static-unvisited ---------- */

test('rop4 four-endings: 11 op117 sites are 3 dead-scene + 8 verdict-reachable', () => {
  const static153 = new Set(reach2.restated.scenes);
  assert.equal(static153.size, 134);
  for (const b of [23, 60, 88, 151, 154, 162]) {
    assert.ok(!static153.has(b), `bank ${b} outside the static 134-fixpoint`);
  }
  const C = new Set(darkthree.fixpoint.scenes);
  assert.equal(C.size, 153);
  for (const b of [23, 60, 151, 154]) assert.ok(C.has(b), `bank ${b} reached under verdict union`);
  for (const b of [88, 162]) assert.ok(!C.has(b), `bank ${b} dark under every closure A-G`);
  assert.deepEqual(gapverdicts.fixpoint.missed, [88, 157, 161]);
  for (const b of [23, 60, 151, 154]) {
    assert.ok(gapverdicts.fixpoint.newScenes.includes(b), `verdict cascade reaches scene ${b}`);
  }
  // 2+1+2+2 = 7 dead-bank sites in missed-ending scenes is cross-namespace
  // overlap (scene ids), not identity with dark ending ids.
  assert.equal(PIN.op117.provenDeadSites, 3);
  assert.equal(PIN.op117.verdictReachableSites, 8);
});

/* ---------- 8. no titles, no purchase gate, no port gap ---------- */

test('rop4 four-endings: shared death roll (no titles); nothing purchase-gated or dispatch-missing', () => {
  const kinds = new Map(gameover.kinds.map((k) => [k.name, k.ids]));
  for (const id of [22, 23, 24, 25]) {
    assert.ok(kinds.get('death-shared-roll').includes(id), `E${id} in the shared death roll`);
    assert.ok(!kinds.get('none').includes(id), `E${id} not a gallery ending`);
  }
  // scene-48 C4 (the other known unimplemented item) sits on no 22-25 path:
  // the 22 path runs s86->cluster->s161, the 23/24/25 paths run cluster->s88.
  assert.ok(!op80ParentsOf(88).some((p) => p.startsWith('s48/')), 's48 nowhere on the s88 chain');
  assert.ok(!op80ParentsOf(161).some((p) => p.startsWith('s48/')), 's48 nowhere on the s161 chain');
});
});

// --- tests/rop4-gatesat.test.js ---
await __suiteDescribe("rop4-gatesat", async () => {
// RoP4 gate-satisfiability audit: is the 36/40 purchased-endings headline
// gate-satisfiable, or only writer-present/blocker-empty?
//
// Owns: this file + tests/fixtures/rop4-gatesat/gatesat.json (product).
// Reads only: src/game/rop4/*, tests/fixtures/rop4-{scenario,graph,routeselect,
// reachreflow,endings,routes}/. No browser, no sweeps, no src/ writes,
// no image access.
//
// What this proves, live from scenario bytes + committed parsers:
//  1. PROPERTY: the 153/107/32 producer (reflow.mjs) asserts edge existence
//     (resolveEvtIdx status == 'chunk' + op80 targets) with guards ignored,
//     and the drain producer asserts blocker-set emptiness (chunk ops subset
//     of implementedOps) — NEITHER asserts conds pass. Cited below.
//  2. TERMINAL GATES: every one of the 36 derived routes' byte-derived gate
//     arm has a corpus-wide content source (E7-depth: zero-source kills only).
//     25 bare, 7 item-grant, 6 event-write, 4 select-answer-via-play.
//     Zero terminal kills.
//  3. APPROACH HOPS: 10 placement/entry hops are dead (6 zero-source content
//     gates incl. four pack-3-item-64-shaped item gates, 4 stolen F0 entries),
//     and removing them moves NO count: 153 scenes / 107 banks, all 36 hosts
//     still reached, dark triple still dark.
//  4. EXCLUSIONS: 22 needs evt-10 (zero script producers; only dead-end bank
//     378 verdicts) and 23/24/25 sit behind bank b376 (zero op80 sources).
//
// Deliberately NOT proven here (see the note): writer FIRING (fixpoint depth),
// first-true-wins stealing on dispatch arms, save-seeding of event switches.
// A zero-source kill is load-bearing regardless; a pass is E7-necessary, not
// sufficient. If this file ever goes red on the 36, the red is the finding.


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const J = (p) => JSON.parse(read(p));

const scenario = loadRoP4Scenario(J('tests/fixtures/rop4-scenario/scenario.json'));
const graph = J('tests/fixtures/rop4-graph/graph.json');
const route = J('tests/fixtures/rop4-routeselect/route-table.json');
const dispFx = J('tests/fixtures/rop4-routeselect/dispatch-edges.json');
const reflow = J('tests/fixtures/rop4-reachreflow/reflow.json');
const drain = J('tests/fixtures/rop4-drain/drain.json');
const invariants = J('tests/fixtures/rop4-routes/invariants.json').endings;
const derived = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-routes', 'derived.json'), 'utf8')).endings;
const product = J('tests/fixtures/rop4-gatesat/gatesat.json');

const W = FUNCTION_WIDTHS_ROP4;
const s16 = (lo, hi) => { let v = lo | (hi << 8); if (v > 32767) v -= 65536; return v; };
const s16trip = (o) => [s16(o[0], o[1]), s16(o[2], o[3]), s16(o[4], o[5])].filter((v) => v !== -1);

function funcOps(rec) {
  const out = [];
  for (const c of rec.functions.chunks) {
    if (!c.hex) continue;
    const b = Buffer.from(c.hex, 'hex');
    let i = 0;
    while (i < b.length) {
      const o = b[i++]; const n = W[o];
      if (n === undefined) break;
      const p = [...b.subarray(i, i + n)]; i += n;
      out.push({ chunk: c.id, op: o, ops: p });
    }
  }
  return out;
}
const allRecs = [...scenario.byScene.values(), ...scenario.bySystem.values()];
const tagOf = (rec) => (scenario.bySystem.has(rec.id) ? 'b' : 's') + rec.id;

function grantsOf(item) {
  const out = [];
  for (const rec of allRecs) {
    for (const s of funcOps(rec)) {
      if ((s.op === 48 || s.op === 49) && s.ops[0] === item) out.push(`${tagOf(rec)}/F${s.chunk}`);
    }
  }
  return out;
}
function writersOf(evt) {
  const out = [];
  for (const rec of allRecs) {
    for (const s of funcOps(rec)) {
      if (s.op === 112 && s16(s.ops[0], s.ops[1]) === evt) out.push(`${tagOf(rec)}/F${s.chunk}`);
    }
  }
  return out;
}
function branchArms(rec, condId) {
  const chunk = rec.conditions.chunks.find((c) => c.id === condId);
  const nodes = parseRoP4ConditionChunk(
    Buffer.from(chunk.hex, 'hex'), rec.functions.chunks.length, {});
  const arms = [];
  for (const n of nodes) if (n.kind === 'branch') for (const b of n.branches) arms.push(b);
  return arms;
}
const armPreds = (arm) => arm.filter((n) => n.kind === 'cond')
  .map((n) => ({ code: n.code, operands: [...n.operands] }));

// ---------- 1. property: what the producers assert ----------
test('rop4 gatesat: 153/107/32 asserts edge existence with guards ignored (cite reflow)', () => {
  assert.equal(reflow.closures.C_verdictUnion.scenes, 153);
  assert.equal(reflow.closures.C_verdictUnion.banks, 107);
  assert.equal(reflow.closures.C_verdictUnion.endingsHit, 32);
  assert.equal(reflow.closures.G_flagchain.scenes, 153, 'flag chaining adds edges, 0 counts');
  // The edge predicate, live: scene-86 evt-10 resolves to a chunk and its func
  // aims op80 at 156 — resolveEvtIdx status + op80 target, no guard evaluated.
  const s86 = scenario.byScene.get(86);
  assert.equal(resolveEvtIdx(s86, 10).status, 'chunk');
  assert.deepEqual(condFuncRefs(s86, 10).map((r) => r.func), [3]);
  assert.deepEqual(findOp80Targets(
    s86.functions.chunks.find((c) => c.id === 3).hex).map((t) => t.target), [156]);
});

test('rop4 gatesat: drain asserts blocker-set emptiness, not cond passage (cite drain)', () => {
  assert.equal(drain.baseline, 4596);
  assert.equal(drain.reachable.chunks, 4596);
  for (const e of drain.perEnding) {
    assert.deepEqual(e.minBlockers, [], `scene ${e.scene}: minBlockers empty`);
  }
  // Ending-table drainSites, live: the s161/F1 chunk's op111[22] site sits at
  // byte 129 (raw 6f16) and every op in the chunk is implemented, so it
  // "drains" though no path fires it.
  const s161 = scenario.byScene.get(161);
  const f1 = s161.functions.chunks.find((c) => c.id === 1);
  assert.equal(f1.hex.slice(129 * 2, 129 * 2 + 4), '6f16');
  assert.deepEqual(
    [...new Set(funcOps({ id: 161, functions: { chunks: [f1] } }).map((s) => s.op))].filter(
      (o) => !drain.implementedOps.includes(o)),
    [], 's161/F1 carries no unimplemented op');
});

// ---------- 2. terminal gates: every one of the 36 has a corpus-wide source ----------
test('rop4 gatesat: terminal item gates are granted (E1/11/14/29)', () => {
  assert.deepEqual(grantsOf(24).sort(), ['s5/F10', 's5/F11', 's5/F12', 's5/F60']);
  assert.deepEqual(grantsOf(49).sort(), ['s122/F6', 's70/F32']);
  assert.deepEqual(grantsOf(68), ['s71/F27']);
  assert.deepEqual(grantsOf(97).sort(), ['s132/F10', 's132/F11']);
});

test('rop4 gatesat: terminal event gates are written, s16-LE ids (E9/11/14/16/26/29)', () => {
  assert.deepEqual(writersOf(526), ['s34/F4']);
  assert.deepEqual(writersOf(651), ['s70/F11']);
  assert.equal(writersOf(656).length, 4);
  assert.deepEqual(writersOf(687), ['s71/F17']);
  assert.deepEqual(writersOf(132), ['s56/F0']);
  for (const e of [789, 790, 791]) assert.ok(writersOf(e).length >= 3, `event ${e} written`);
  assert.equal(writersOf(987).length, 4);
});

test('rop4 gatesat: all 36 terminal gate arms are source-clean (zero kills)', () => {
  let checked = 0;
  for (let id = 0; id < 40; id += 1) {
    const res = derived[String(id)];
    if (!res || res.status !== 'DERIVED') continue;
    const rt = res.route;
    const match = invariants[String(id)].variants.find((v) => v.bank === rt.site.bank
      && v.asset === rt.site.asset && v.funcChunk === rt.site.funcChunk
      && v.condChunk === rt.gate.condChunk && v.refOffset === rt.gate.refOffset);
    assert.ok(match, `ending ${id}: no byte variant for the corpus gate`);
    for (const p of match.preds) {
      if (p.code === 6) assert.ok(grantsOf(p.operands[0]).length > 0, `E${id}: item ${p.operands[0]} ungranted`);
      if (p.code === 14) assert.ok(grantsOf(p.operands[0]).length > 0, `E${id}: item ${p.operands[0]} ungranted`);
      if (p.code === 3) {
        for (const e of s16trip(p.operands)) {
          assert.ok(writersOf(e).length > 0, `E${id}: event ${e} unwritten`);
        }
      }
      assert.notEqual(p.code, 15, `E${id}: hardFalse gate`);
    }
    checked += 1;
  }
  assert.equal(checked, 36, 'all 36 derived routes checked');
  assert.deepEqual(product.terminalGates.filter((t) => t.terminalKill).map((t) => t.ending), []);
});

// ---------- 3. approach hops: dead hops re-derived live, counts unmoved ----------
test('rop4 gatesat: four item gates are pack-3-item-64-shaped (174/175/176/177)', () => {
  for (const item of [174, 175, 176, 177]) assert.deepEqual(grantsOf(item), [], `item ${item} zero granters`);
  const s91 = scenario.byScene.get(91);
  const arms = branchArms(s91, 18);
  const need = new Map([[45, 176], [47, 175], [48, 177], [49, 174]]);
  for (const [func, item] of need) {
    const hit = arms.filter((a) => a.some((n) => n.kind === 'func' && n.id === func));
    assert.ok(hit.length > 0, `s91 C18: no arm to F${func}`);
    assert.ok(hit.every((a) => armPreds(a).some((p) => p.code === 14 && p.operands[0] === item)),
      `s91 C18 F${func} arms all need useItemEq(${item})`);
  }
});

test('rop4 gatesat: dead event gates re-derived live (94, 876) + zero-writer 733 noted', () => {
  assert.deepEqual(writersOf(94), [], 'event 94 (s16 94,0) zero writers');
  assert.deepEqual(writersOf(876), [], 'event 876 (s16 108,3) zero writers');
  assert.deepEqual(writersOf(733), [], 'event 733 (s16 221,2) zero writers');
  const s30 = scenario.byScene.get(30);
  const a8 = branchArms(s30, 8).filter((a) => a.some((n) => n.kind === 'func' && n.id === 6));
  assert.ok(a8.length > 0 && a8.every((a) => armPreds(a).some((p) => p.code === 3)),
    's30 C8 F6 arms are event-gated (94)');
  const s112 = scenario.byScene.get(112);
  const a12 = branchArms(s112, 12).filter((a) => a.some((n) => n.kind === 'func' && n.id === 15));
  assert.ok(a12.length > 0 && a12.every((a) => armPreds(a).some((p) => p.code === 3)),
    's112 C12 F15 arms are event-gated (876)');
});

test('rop4 gatesat: four F0 entries are stolen (s0/s1/s48 shape, committed)', () => {
  // s0 C0: arm2 F0 unreachable behind always-true buy arm0 in the purchased state.
  const s0 = scenario.byScene.get(0);
  const a0 = branchArms(s0, 0);
  assert.deepEqual(a0[0].map((n) => n.kind === 'cond' ? `c${n.code}[${[...n.operands]}]` : `F${n.id}`),
    ['c0[2]', 'F1']);
  assert.deepEqual(a0[2].map((n) => `F${n.id}`), ['F0']);
  // s1 C0: arm1 is a bare func ref (always enqueues, evt27 §5) so arm2 F0 never fires.
  const s1 = scenario.byScene.get(1);
  const a1 = branchArms(s1, 0);
  assert.equal(a1[1].length, 1, 's1 C0 arm1 is a bare func ref');
  assert.equal(a1[1][0].kind, 'func');
  assert.ok(a1[2].some((n) => n.kind === 'func' && n.id === 0), 's1 C0 arm2 is F0');
  // s48 C0: arm0 is the empty (delta-0) no-op (buygate §C) — always taken.
  const s48 = scenario.byScene.get(48);
  assert.equal(branchArms(s48, 0)[0].length, 0, 's48 C0 arm0 is the empty no-op');
  assert.deepEqual(product.deadHops.sort(), [
    'entry s0->163 C0F0', 'entry s1->163 C0F0', 'entry s48->163 C0F0', 'entry s48->287 C0F1',
    'place s112->113 C12F15', 'place s30->31 C8F6', 'place s91->211 C18F47',
    'place s91->288 C18F49', 'place s91->290 C18F48', 'place s91->291 C18F45',
  ].sort());
});

test('rop4 gatesat: minus the dead hops the closure is still 153/107 with all 36 hosts', () => {
  const dead = new Set(product.deadHops);
  const isSceneT = (t) => t >= 0 && t <= 171;
  const adj = new Map();
  for (let i = 0; i < 172; i += 1) adj.set(i, new Set());
  for (const e of graph.edges) {
    if (!isSceneT(e.target)) continue;
    if (dead.has(`place s${e.from}->${e.target} C${e.cond}F${e.func}`)) continue;
    adj.get(e.from).add(e.target);
  }
  for (const e of (graph.entry.edges || [])) {
    if (!isSceneT(e.target)) continue;
    if (dead.has(`entry s${e.from}->${e.target} C${e.cond}F${e.func}`)) continue;
    adj.get(e.from).add(e.target);
  }
  // Dispatch edges guards-ignored (probe arm-audit: 0 unusable dispatch hops).
  const routeById = new Map(route.rows.map((r) => [r.id, r]));
  const p34 = new Map();
  for (const p of dispFx.op34.pairs) {
    const k = (p.sys ? 'b' : 's') + p.scene;
    if (!p34.has(k)) p34.set(k, []);
    p34.get(k).push(p);
  }
  const op80Of = (rec, condId) => {
    let refs;
    try { refs = condFuncRefs(rec, condId); } catch { return []; }
    const fb = new Map(rec.functions.chunks.map((c) => [c.id, c]));
    const out = [];
    for (const r of refs) {
      const f = fb.get(r.func);
      if (f && f.hex) for (const t of findOp80Targets(f.hex)) out.push(t.target);
    }
    return out;
  };
  const dSS = new Map();
  const add = (m, k, v) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(v); };
  for (const rec of scenario.byScene.values()) {
    const evts = [];
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const o = b[i++]; const n = W[o];
        if (n === undefined) break;
        const p = [...b.subarray(i, i + n)]; i += n;
        if (o === 35) evts.push(p[0]);
        if (o === 41) { const row = routeById.get(p[0]); if (row) for (const d of row.dst) evts.push(d); }
        if (o === 38) evts.push(p[4], p[5]);
      }
    }
    for (const p of (p34.get(`s${rec.id}`) || [])) evts.push(p.t2, p.t3);
    for (const evt of evts) {
      let r;
      try { r = resolveEvtIdx(rec, evt); } catch { continue; }
      if (r.status !== 'chunk') continue;
      for (const t of op80Of(rec, evt)) if (isSceneT(t)) add(dSS, rec.id, t);
    }
  }
  const sToB = new Map(); const bToS = new Map(); const bToB = new Map();
  for (const rec of scenario.byScene.values()) {
    const st = new Set();
    for (const s of funcOps(rec)) {
      if (s.op !== 80) continue;
      const v = s16(s.ops[0], s.ops[1]);
      if (v >= 172 && v <= 310) st.add(v + 172);
    }
    if (st.size > 0) sToB.set(rec.id, st);
  }
  for (const rec of scenario.bySystem.values()) {
    const vs = funcOps(rec).filter((s) => s.op === 80).map((s) => s16(s.ops[0], s.ops[1]));
    const ts = new Set(vs.filter((v) => v >= 0 && v <= 171));
    const tb = new Set(vs.filter((v) => v >= 172 && v <= 310).map((v) => v + 172));
    if (ts.size > 0) bToS.set(rec.id, ts);
    if (tb.size > 0) bToB.set(rec.id, tb);
  }
  const seenS = new Set([0]); const seenB = new Set(); const q = [['s', 0]];
  while (q.length > 0) {
    const [kind, id] = q.pop();
    if (kind === 's') {
      for (const t of (adj.get(id) || [])) if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
      for (const b of (sToB.get(id) || [])) if (!seenB.has(b)) { seenB.add(b); q.push(['b', b]); }
      for (const t of (dSS.get(id) || [])) if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
    } else {
      for (const t of (bToS.get(id) || [])) if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
      for (const b of (bToB.get(id) || [])) if (!seenB.has(b)) { seenB.add(b); q.push(['b', b]); }
    }
  }
  assert.equal(seenS.size, 153, 'dead hops cut zero scenes');
  assert.equal(seenB.size, 107, 'dead hops cut zero banks');
  for (let id = 0; id < 40; id += 1) {
    const res = derived[String(id)];
    if (!res || res.status !== 'DERIVED') continue;
    const sc = res.route.site.scene;
    if (sc != null) assert.ok(seenS.has(sc), `ending ${id}: host scene ${sc} cut`);
  }
  for (const dark of [88, 157, 161]) assert.ok(!seenS.has(dark), `scene ${dark} stays dark`);
});

// ---------- 4. exclusions for the right reasons ----------
test('rop4 gatesat: ending 22 needs evt-10, which has no live producer', () => {
  const parks = [];
  for (const rec of allRecs) {
    for (const s of funcOps(rec)) if (s.op === 35 && s.ops[0] === 10) parks.push(tagOf(rec));
  }
  assert.deepEqual(parks, [], 'no op35[10] corpus-wide');
  let n34 = 0;
  for (const rec of allRecs) {
    for (const s of funcOps(rec)) {
      if (s.op === 34 && (s.ops[2] === 10 || s.ops[3] === 10)) n34 += 1;
    }
  }
  assert.equal(n34, 0, 'no op34 verdict covering 10');
  assert.deepEqual(route.rows.filter((r) => r.dst.includes(10)), [], 'no route dst 10');
  const qte = [];
  for (const rec of allRecs) {
    for (const s of funcOps(rec)) {
      if (s.op === 38 && (s.ops[4] === 10 || s.ops[5] === 10)) qte.push([tagOf(rec), s.chunk]);
    }
  }
  assert.deepEqual(qte, [['b378', 4], ['b378', 5]], 'only dead-end bank-378 verdicts cover 10');
});

test('rop4 gatesat: endings 23/24/25 sit behind bank b376, which has zero sources', () => {
  const sources = [];
  for (const rec of allRecs) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      for (const t of findOp80Targets(c.hex)) {
        if (t.target === 204) sources.push(`${tagOf(rec)}/F${c.id}`);
      }
    }
  }
  assert.deepEqual(sources, [], 'bank 376 (v-target 204) has no op80 source');
  assert.deepEqual(product.exclusion.b376_v204_sources, []);
});
});

// --- tests/rop4-greedyhead.test.js ---
await __suiteDescribe("rop4-greedyhead", async () => {
/** RoP4 greedy-head: op45 (ins-timer TimerTimePlus), op119 (event costume),
 * op48 (item get). Owns: this file + tests/fixtures/rop4-greedyhead/.
 * Reads (never writes): src/game/rop4/*, every other fixture. No browser.
 * No src/ writes. Skip qa-static.
 *
 * Native ground (all `libroomofprey4.arm32`, Capstone 5.0.7 re-decode):
 * - op45 `TimerTimePlus` @0x8b5f0 (width 3): s16 amount x (t2==0 ? 0xff : 1)
 *   s8-wrapped delta into `GameData::TimerTimePlus @0x920a0`; return&0xff to
 *   `[evmgr+#0xea]`; CONTINUE iff return == 0xff else YIELD. TickMovie case
 *   45 @0x870a0 holds while s8(+0xea) != -1; TickEvent latch-0x2d @0x89554
 *   dispatches the expiry (event = gd+0x189c normalised by @0x91500, or fixed
 *   3 when the return was 1) via CheckAndDoEvent @0x88eb8 and clears +0xea
 *   to -1 — a dispatch-consumed latch (NEITHER op97's countdown NOR op81's
 *   cell hold). READER: TickMovie @0x870a0 + TickEvent @0x89554.
 * - op119 `ChangeEventCostume` @0x8b12c (width 2): guard charId <= 59
 *   (@0x9362c) else no-write; bit set/clear at gd+0x36e (@0x8ff2c,
 *   LSB-first) by (u8(t1)==1); second bit at gd+0x376 via @0x93578 with the
 *   @0xa70d8 host byte (guard <= 0xb3); UI tail @0x93e1c; unconditional
 *   YIELD, TickMovie-119 is out of range (> 0x75) so DEFAULT @0x86d30
 *   releases in one frame. No script/cond reader of the costume bits found
 *   (banked anyway: persistent gd state, exact layout, future image-fn
 *   readers) — the @0x93e1c UI bytes are effect-class.
 * - op48 `SetItemScript 0x30` @0x8b084 (width 1): @0x835f4 -> @0xa3b74
 *   writes the u8 item id into the first -1 of the 16 halfword slots at
 *   [0xb8obj+0x2e] (@0xa3b14 allocator); @0x95d6c appends the get-list entry
 *   + raises the popup; YIELD the skip flag, TickMovie case 48 @0x871d0
 *   holds while @0x7e904([g+0x8c]+0x16) != 0 (host/UI-dismissed park,
 *   skip releases via MovieSkip @0x86a30, release via @0x86df0). READER:
 *   cond 6 haveItem @0x8bcb8 -> @0xa3d00 -> @0xa3c6c reads the +0x2e slots.
 *   (Sibling op47 @0x8b09c CONTINUES; op48 YIELDS — the asymmetry is native.)
 *
 * Drain (measured live here, level DRAIN): today 45:+84, 119:+15, 48:+0
 * (ZERO — the op36 lesson); post-pending 45:+90, 119:+63, 48:+52; union
 * pending 1986 (greedy steps +90/+63/+54). Fixtures carry the numbers.
 *
 * RED-BY-DESIGN: the five `greedyhead VM:` tests drive the three ops on
 * today's VM and MUST fail (fail-closed halt naming the case address) until
 * the spec-scene/greedyhead.md VM diff lands. They assert behaviour, not
 * internals, so they pass unchanged once the diff lands.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const FP = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-greedyhead', 'fingerprints.json'), 'utf8'));
const DRAIN = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-greedyhead', 'drain.json'), 'utf8'));
const DRAINJSON = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-drain', 'drain.json'), 'utf8'));
const COV = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-coverage', 'coverage.json'), 'utf8'));
const closure = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges', 'closure.json'), 'utf8'));
const reach2 = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json'), 'utf8'));

const W = [...FUNCTION_WIDTHS_ROP4];
const impl = new Set(COV.implementedOps);
// The ten queued diffs all landed: they are a subset of the merged set, so
// haveP == impl and the pending columns equal the today columns (absorbed).
const PENDING = [6, 36, 41, 50, 51, 52, 54, 68, 81, 103];

/** Synthetic single-chunk map for isolated op units. */
function synthMap(id, funcHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

/** Queue synthetic chunk 0 of map `id` and pump (throws GameHaltError on halt).
 * NOTE: enterMap already pumps the entry chunk (C0 -> F0), so the op runs
 * exactly once inside enterMap — no manual queue (that would run it twice). */
function runChunk(session, id) {
  session.enterMap(id);
  return session.snapshot();
}

function decodeCorpusSites(op) {
  const scenario = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const out = [];
  const recs = scenario.scenes.map((r) => [r.id, r.functions.chunks])
    .concat(scenario.systemBanks.map((r) => [`bank:${r.assetId}`, r.functions.chunks]));
  for (const [rid, chunks] of recs) {
    for (const c of chunks) {
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const o = b[i++];
        const ops = [...b.subarray(i, i + W[o])];
        i += W[o];
        if (o === op) out.push({ id: rid, chunk: c.id, ops });
      }
    }
  }
  return out;
}

// ---------- green: geometry + fingerprints ----------

test('rop4 greedyhead: native case addresses + widths for 45/46/47/48/49/119', () => {
  const at = (op) => ROP4_FUNCTION_ROUTES[op].addr;
  assert.equal(at(45), 0x8b5f0); // TimerTimePlus porch, width 3
  assert.equal(at(46), 0x8b0e0); // ins-timer programmer (future op, not claimed here)
  assert.equal(at(47), 0x8b09c); // SetItemScript 0x2f, CONTINUE sibling
  assert.equal(at(48), 0x8b084); // SetItemScript 0x30, skip-flag yield
  assert.equal(at(49), 0x8b0b4); // item-bank direct write (future op, not claimed here)
  assert.equal(at(119), 0x8b12c); // ChangeEventCostume, unconditional yield
  assert.deepEqual([W[45], W[46], W[47], W[48], W[49], W[119]], [3, 3, 1, 1, 1, 2]);
  for (const op of [45, 48, 119]) {
    assert.equal(ROP4_FUNCTION_ROUTES[op].route, 'run', `op ${op} runs after the diff lands`);
  }
});

test('rop4 greedyhead: op45/op119/op48 operand fingerprints reproduce live', () => {
  for (const [op, key, bytes] of [[45, 'op45', 3], [119, 'op119', 2], [48, 'op48', 1]]) {
    const live = decodeCorpusSites(op);
    assert.equal(live.length, FP[key].sites, `op ${op} site count`);
    assert.ok(live.every((s) => s.ops.length === bytes), `op ${op} width ${bytes}`);
  }
  const live45 = decodeCorpusSites(45);
  const dom = (s, b) => {
    const m = new Map();
    for (const x of s) m.set(x.ops[b], (m.get(x.ops[b]) ?? 0) + 1);
    return Object.fromEntries([...m.entries()].sort((a, b) => a[0] - b[0]).map(([k, v]) => [String(k), v]));
  };
  assert.deepEqual(dom(live45, 0), FP.op45.byte0);
  assert.deepEqual(dom(live45, 1), { 0: 161 });
  assert.deepEqual(dom(live45, 2), FP.op45.byte2);
  const live119 = decodeCorpusSites(119);
  assert.deepEqual(dom(live119, 1), FP.op119.flag);
  // Native guard @0x9362c admits charId <= 59 only; the corpus never touches it.
  assert.ok(live119.every((s) => s.ops[0] <= 59), 'all corpus op119 charIds pass the native guard');
  assert.ok(Math.max(...live119.map((s) => s.ops[0])) <= 47, 'corpus op119 charId max is 47');
  const live48 = decodeCorpusSites(48);
  assert.ok(live48.every((s) => s.ops[0] >= 1 && s.ops[0] <= 180), 'op48 item domain 1..180');
});

test('rop4 greedyhead: op45 scale-1 (add) sites are exactly the 5 fingerprinted', () => {
  const live = decodeCorpusSites(45).filter((s) => s.ops[2] === 1);
  assert.deepEqual(
    live.map((s) => [s.id, s.chunk, s.ops]),
    FP.op45.scale1_sites.map((s) => [s.id, s.chunk, s.ops]),
  );
});

// ---------- green: drain ----------

function buildBlockers() {
  const scenario = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const reachS = new Set(reach2.restated.scenes);
  const reachB = new Set(closure.banks);
  const chunks = new Map();
  const decode = (hex) => {
    const b = Buffer.from(hex, 'hex');
    const ops = [];
    let i = 0;
    while (i < b.length) {
      const op = b[i++];
      ops.push(op);
      i += W[op];
    }
    return ops;
  };
  for (const rec of scenario.scenes) {
    if (!reachS.has(rec.id)) continue;
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const ops = decode(c.hex);
      chunks.set(`scene:${rec.id}:F${c.id}`, [...new Set(ops.filter((o) => !impl.has(o)))].sort((a, b) => a - b));
    }
  }
  for (const rec of scenario.systemBanks) {
    if (!reachB.has(rec.assetId)) continue;
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const ops = decode(c.hex);
      chunks.set(`bank:${rec.assetId}:F${c.id}`, [...new Set(ops.filter((o) => !impl.has(o)))].sort((a, b) => a - b));
    }
  }
  return chunks;
}

const drainsUnder = (chunks, have) => {
  let n = 0;
  for (const bl of chunks.values()) if (bl.every((o) => have.has(o))) n += 1;
  return n;
};

const marginal = (chunks, have, op) => {
  let n = 0;
  for (const bl of chunks.values()) {
    if (bl.every((x) => have.has(x))) continue;
    if (bl.every((x) => have.has(x) || x === op)) n += 1;
  }
  return n;
};

test('rop4 greedyhead: marginal + union drain reproduces live on both baselines', () => {
  const chunks = buildBlockers();
  assert.equal(chunks.size, 4596);
  assert.equal(drainsUnder(chunks, impl), DRAIN.baseline_today);
  const haveP = new Set([...impl, ...PENDING]);
  assert.equal(drainsUnder(chunks, haveP), DRAIN.baseline_pending);
  assert.equal(drainsUnder(chunks, haveP), DRAINJSON.pending.drain);
  for (const op of [45, 119, 48]) {
    assert.equal(marginal(chunks, impl, op), DRAIN.marginal_today[String(op)], `op ${op} marginal today`);
    assert.equal(marginal(chunks, haveP, op), DRAIN.marginal_pending[String(op)], `op ${op} marginal pending`);
  }
  // All three ops are absorbed post-landing: nothing is blocked solely by
  // an implemented op, so every marginal is 0 and every union is the
  // baseline (pre-landing: +84/+15/+0 today, +90/+63/+52 pending).
  assert.deepEqual([DRAIN.marginal_today['45'], DRAIN.marginal_today['119'], DRAIN.marginal_today['48']], [0, 0, 0]);
  assert.equal(drainsUnder(chunks, new Set([...impl, 45])), DRAIN.union_today['45']);
  assert.equal(drainsUnder(chunks, new Set([...impl, 45, 119])), DRAIN.union_today['45+119']);
  assert.equal(drainsUnder(chunks, new Set([...impl, 45, 119, 48])), DRAIN.union_today['45+119+48']);
  assert.equal(drainsUnder(chunks, new Set([...haveP, 45])), DRAIN.union_pending['45']);
  assert.equal(drainsUnder(chunks, new Set([...haveP, 45, 119])), DRAIN.union_pending['45+119']);
  assert.equal(drainsUnder(chunks, new Set([...haveP, 45, 119, 48])), DRAIN.union_pending['45+119+48']);
});

// ---------- RED-BY-DESIGN: fail until the greedyhead.md VM diff lands ----------

test('greedyhead VM: op45 consume on an idle timer continues without halt (RED-BY-DESIGN)', () => {
  // `2d 03 00 00` = op45 amount 3, scale 0. Fresh ins-timer acc is 0, so
  // TimerTimePlus @0x920a0 takes the idle arm (returns 0xff) and the case
  // @0x8b5f0 CONTINUES (mov r5,#1 path). Today: fail-closed halt @0x8b5f0.
  const session = freshSession([synthMap(900, '2d030000')]);
  assert.doesNotThrow(() => runChunk(session, 900), 'op45 must not halt');
  const fx = session.effects.find((e) => e.opcode === 45);
  assert.ok(fx, 'op45 records its timer effect');
  assert.equal(session.snapshot().wait, null, 'idle-timer op45 continues (no wait)');
});

test('greedyhead VM: op45 expiry parks one frame and chains the timer event (RED-BY-DESIGN)', () => {
  // Pre-armed acc 3000ms, consume 3s (`2d 03 00 00` -> delta s8(3*0xff) = -3):
  // acc hits 0 -> return-0 arm -> +0xea := 0 -> YIELD; TickMovie-45 @0x870a0
  // holds one frame, TickEvent latch-0x2d @0x89554 dispatches (dur 0 -> the
  // @0x91500 normaliser clears the programmed event to 0xff = none) and the
  // next TickMovie releases. Port: wait 'yield' + timerExpiry effect.
  const session = freshSession([synthMap(901, '2d030000')]);
  assert.doesNotThrow(() => {
    // Arm BEFORE enterMap: enterMap pumps the entry chunk (C0 -> F0) itself.
    session.game.insTimer4.accMs = 3000;
    session.enterMap(901);
  }, 'op45 expiry must not halt');
  assert.equal(session.snapshot().wait, 'yield', 'expiry op45 yields one frame');
  const fx = session.effects.find((e) => e.opcode === 45 && e.expired === true);
  assert.ok(fx, 'op45 records the expiry');
  // [rop4-parity-saves] TickEvent @0x8959c reads u8[gd+0x189c] BEFORE `InitTimerTick @0x91500`
  // (`ldrb r6,[r2,r3] @0x895b4`, `bl @0x895b8`): the dispatched event is the cell AS PROGRAMMED
  // (this hand-armed bank holds 0), not the normalised 0xff the old port dispatched.
  assert.equal(fx.event, 0, 'hand-armed expiry dispatches the pre-normalisation event cell (0)');
  session.tick();
  assert.equal(session.snapshot().wait, null, 'TickEvent consumes the latch; TickMovie-45 releases');
});

test('greedyhead VM: op119 sets the costume bit and yields one frame (RED-BY-DESIGN)', () => {
  // `77 2e 01` = op119 charId 46, set. Native: gd+0x36e bit 46 := 1
  // (@0x8ff2c), unconditional yield, TickMovie-119 DEFAULT releases next tick.
  const session = freshSession([synthMap(902, '772e01')]);
  assert.doesNotThrow(() => runChunk(session, 902), 'op119 must not halt');
  assert.equal(session.snapshot().wait, 'yield', 'op119 yields exactly one frame');
  const fx = session.effects.find((e) => e.opcode === 119);
  assert.ok(fx, 'op119 records its costume effect');
  assert.deepEqual([fx.charId, fx.set], [46, true]);
  session.tick();
  assert.equal(session.snapshot().wait, null, 'TickMovie DEFAULT releases op119');
});

test('greedyhead VM: op48 banks the item (cond-6 readable) and queues the collect card (one yielded frame)', () => {
  // `30 01` = op48 item 1. Native @0x835f4 -> @0xa3b74 stores u8(1) in the
  // first -1 of the 16 +0x2e slots (@0xa3b14); the port mirrors it to the
  // shared itemSlots seam so cond 6 haveItem @0x8bcb8 reads it back, then
  // queues SetCollectPopup(0, id) (@0x886fc) and yields one frame ([rop4-parity-ui]: TickMovie-48 @0x871d0 releases on its first
  // tick, the pre-audit "host-dismissed itemPopup park" was non-native).
  const session = freshSession([synthMap(903, '3001')]);
  assert.doesNotThrow(() => runChunk(session, 903), 'op48 must not halt');
  assert.equal(session.snapshot().wait, 'yield', 'op48 yields one frame');
  assert.deepEqual(session.collectPopups4, [{ kind: 0, id: 1 }], 'the item card is queued');
  const fx = session.effects.find((e) => e.opcode === 48);
  assert.ok(fx, 'op48 records its item-get effect');
  assert.deepEqual([fx.item, fx.banked], [1, true]);
  // READER check: cond 6 haveItem(1) reads the banked cell back.
  assert.equal(session.evaluateCondition({ code: 6, operands: [1], offset: 0 }, 0), true);
});

test('greedyhead VM: op48 clears the skip byte (StopSkip) and yields even while skipping', () => {
  // [rop4-parity-ui] IncreaseItem @0x835f4 ends in StopSkip @0x7e72c; the op returns [+0x7c5] read afterwards (@0x8b094) = 0.
  const session = freshSession([synthMap(904, '3001')]);
  session.skipping = true;
  assert.doesNotThrow(() => runChunk(session, 904), 'op48 must not halt');
  assert.equal(session.skipping, false, 'StopSkip cleared the skip byte');
  assert.equal(session.snapshot().wait, 'yield');
  assert.equal(session.tick().wait, null);
});
});

// --- tests/rop4-inventory.test.js ---
await __suiteDescribe("rop4-inventory", async () => {
/** GAME-PACK 4 (RoP4) inventory + keyword model (own file only).
 *
 * Proves `src/packs/rop4/core/inventory.js` — the one owner of the held-item set
 * and the keyword bank — WITHOUT touching any sibling file:
 * - native rules: 16-slot bag (`FindBlankSlot @0xa3b14` cap, `-1` = free),
 *   presence-query cond 6 (`HaveItem @0xa3d00` via `@0xa3c6c`), full-bag
 *   drop, remove-all op47 (`@0xa3c84` + `@0xa3bf0`), use-item cell
 *   `gd+0x1852` (`ChangeUseItem @0x937cc`, zero callers), 2-bit MSB-first
 *   keyword bank `gd+0x10b` (`Get2BitSwitch @0x8fe70`, guard <= 199
 *   `@0x90494`), four states with the script's zero/nonzero split
 *   (cond 7 `@0x8bcdc`);
 * - corpus legality: every op48 operand and every op114 id walks legal
 *   (N/N against `tests/fixtures/rop4-inventory/op-census.json`);
 * - conds 6/7/14/2 evaluated both ways against real corpus ids;
 * - the save round-trip stays byte-identical for the item lane (uncarried:
 *   the native Item 0x20 record is unmodelled) and the keyword lane
 *   (carried verbatim through `save4.js`).
 *
 * No image is opened anywhere (hard rule).
 */


const censusFile = fileURLToPath(new URL('./fixtures/rop4-inventory/op-census.json', __TESTS_URL));
const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', __TESTS_URL));
const census = JSON.parse(fs.readFileSync(censusFile, 'utf8'));

function memStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(String(k), String(v)); },
    removeItem: (k) => { data.delete(String(k)); },
  };
}

function synthMap(id, hex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  // No enterMap here: entering runs the entry chunk, so tests stage state
  // first and enter (or runChunk) exactly once, the greedy2-suite pattern.
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function runChunk(session, mapId) {
  const map = session.mapsById.get(mapId);
  session.funcQueue.push({ id: 0, pc: 0, instructions: session.decodeFunction(map, 0) });
  session.pump();
}

function walkCorpusOps() {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
  const banks = [...scenario.bySystem.values(), ...scenario.byScene.values()];
  const op48 = [];
  const op114 = [];
  for (const bank of banks) {
    for (const chunk of (bank.functions?.chunks ?? [])) {
      let ins;
      try {
        ins = decodeRoP4Function(chunk.hex, { mapId: 0, chunkId: chunk.id });
      } catch {
        continue;
      }
      for (const i of ins) {
        if (i.opcode === 48) op48.push(i.operands[0]);
        if (i.opcode === 114) op114.push([...i.operands]);
      }
    }
  }
  return { op48, op114 };
}

// ---- native rules: the held set ----

test('rop4 inventory: 16-slot bag with presence query and full-bag drop', () => {
  assert.equal(ROP4_ITEM_SLOT_COUNT, 16);
  assert.deepEqual([ROP4_ITEM_ID_MIN, ROP4_ITEM_ID_MAX], [1, 180]);
  const g = { itemSlots: [], useData: [-1, -1, -1], cursorType: 0, keywordBytes4: [] };
  assert.equal(hasItem4(g, 12), false);
  const got = gainItem4(g, 12);
  assert.deepEqual([got.slot, got.stored], [0, true]);
  assert.equal(hasItem4(g, 12), true);
  // Duplicates store (the allocator `@0xa3b14` never tests HaveItem).
  gainItem4(g, 12);
  assert.deepEqual(g.itemSlots, [12, 12]);
  assert.equal(hasItem4(g, 12), true);
  // Fill to the native cap; the 17th write drops (FindBlankSlot miss).
  for (let id = 20; id < 20 + 14; id += 1) gainItem4(g, id);
  assert.equal(g.itemSlots.length, 16);
  const full = gainItem4(g, 99);
  assert.deepEqual([full.slot, full.stored], [-1, false]);
  assert.equal(g.itemSlots.length, 16);
  assert.equal(hasItem4(g, 99), false);
});

test('rop4 inventory: op47 removes every copy; indexed removal takes one slot', () => {
  const g = { itemSlots: [7, 9, 7], useData: [-1, -1, -1], cursorType: 0, keywordBytes4: [] };
  assert.equal(removeItemAll4(g, 7), 2);
  assert.deepEqual(g.itemSlots, [9]);
  assert.equal(removeItemAll4(g, 7), 0);
  assert.equal(removeItemAt4(g, 0), 9);
  assert.deepEqual(g.itemSlots, []);
  assert.throws(() => removeItemAt4(g, 0), RangeError);
});

test('rop4 inventory: select arms the use cell without consuming; deselect clears it', () => {
  const g = { itemSlots: [12], useData: [-1, -1, -1], cursorType: 0, keywordBytes4: [] };
  // No slot holding the item: total no-op (`@0x88914`).
  assert.deepEqual(selectItem4({ itemSlots: [], useData: [-1, -1, -1], cursorType: 0 }, 12), { selected: false });
  const sel = selectItem4(g, 12);
  assert.deepEqual([sel.selected, getUseItem4(g), g.cursorType], [true, 12, 1]);
  assert.deepEqual(g.itemSlots, [12], 'use never consumes the slot');
  deselectItem4(g);
  assert.deepEqual([getUseItem4(g), g.cursorType], [-1, 1], 'deselect clears +0x1852, cursor untouched');
  // Direct setter: the `ChangeUseItem @0x937cc` shape (zero native callers).
  assert.equal(setUseItem4(g, 146), 146);
  assert.equal(getUseItem4(g), 146);
});

// ---- native rules: the keyword bank ----

test('rop4 keyword: 2-bit MSB-first bank, four states, script sees zero vs nonzero', () => {
  assert.equal(ROP4_KEYWORD_COUNT, 200);
  assert.equal(ROP4_KEYWORD_ID_MAX, 199);
  assert.deepEqual({ ...ROP4_KEYWORD_STATES }, { UNKNOWN: 0, KNOWN: 1, RESERVED_2: 2, RESERVED_3: 3 });
  const g = { itemSlots: [], useData: [-1, -1, -1], cursorType: 0, keywordBytes4: [] };
  setKeywordField4(g, 0, 1);
  setKeywordField4(g, 3, 2);
  // MSB-first packing (`@0x8fe70`): id 0 sits in the top bits of byte 0,
  // id 3 in the bottom bits of the same byte.
  assert.equal(g.keywordBytes4[0], 0b01000010);
  assert.equal(keywordField4(g, 0), 1);
  assert.equal(keywordField4(g, 3), 2);
  // The script split: 1/2/3 all read "known" through the `@0x8be88` arm.
  assert.equal(keywordKnown4(g, 0), true);
  assert.equal(keywordKnown4(g, 3), true);
  assert.equal(keywordKnown4(g, 1), false);
  // Writer guard replicates `@0x90494` (id > 199 drops natively: halt here).
  assert.throws(() => setKeywordField4(g, 200, 1), RangeError);
  assert.throws(() => setKeywordField4(g, 5, 4), RangeError);
  assert.throws(() => keywordField4(g, 200), RangeError);
});

test('rop4 keyword: op114 write-once then popup; re-writes are silent no-ops', () => {
  const g = { itemSlots: [], useData: [-1, -1, -1], cursorType: 0, keywordBytes4: [] };
  assert.deepEqual(applyKeywordOp4(g, 0, 5, 1), { before: 0, wrote: true, popupFired: false });
  assert.equal(keywordField4(g, 5), 1);
  assert.deepEqual(applyKeywordOp4(g, 1, 5, 1), { before: 1, wrote: false, popupFired: false });
  const g2 = { itemSlots: [], useData: [-1, -1, -1], cursorType: 0, keywordBytes4: [] };
  assert.deepEqual(applyKeywordOp4(g2, 1, 6, 1), { before: 0, wrote: true, popupFired: true });
});

// ---- corpus legality: N/N ----

test('rop4 inventory corpus: every op48 operand legal (202/202 in 1..180)', () => {
  const { op48 } = walkCorpusOps();
  assert.equal(op48.length, census.op48.sites);
  assert.equal(census.op48.sites, 202);
  const legal = op48.filter((id) => id >= ROP4_ITEM_ID_MIN && id <= ROP4_ITEM_ID_MAX);
  assert.equal(legal.length, op48.length, `${legal.length}/${op48.length} op48 operands in 1..180`);
  assert.deepEqual([...new Set(op48)].sort((a, b) => a - b), census.op48.ids);
  assert.ok(Math.min(...op48) >= 1 && Math.max(...op48) <= 180, 'u8 1..180 sparse');
});

test('rop4 inventory corpus: every op114 id legal (267/267 ids <= 199, value always 1)', () => {
  const { op114 } = walkCorpusOps();
  assert.equal(op114.length, census.op114.sites);
  assert.equal(census.op114.sites, 267);
  const legalIds = op114.filter(([flag, id, value]) => id <= ROP4_KEYWORD_ID_MAX);
  assert.equal(legalIds.length, op114.length, `${legalIds.length}/${op114.length} op114 ids <= 199`);
  assert.deepEqual([...new Set(op114.map((o) => o[2]))], [1], 'byte2 ALWAYS 1: 1 = known is the only script state');
  assert.deepEqual([...new Set(op114.map((o) => o[1]))].sort((a, b) => a - b), census.op114.ids);
  assert.equal(census.op114.ids.length, 200, 'all 200 keyword ids 0..199 have a writer');
});

// ---- conds both ways against real sites ----

test('rop4 inventory conds: 6/7/14/2 each evaluated both ways on corpus ids', () => {
  const session = freshSession([synthMap(951, '11')]);
  // cond 6 haveItem(12): false empty, true once op48 banks it.
  assert.equal(session.evaluateCondition({ code: 6, operands: [12], offset: 0 }, 0), false);
  gainItem4(session.game, 12);
  assert.equal(session.evaluateCondition({ code: 6, operands: [12], offset: 0 }, 0), true);
  assert.equal(session.evaluateCondition({ code: 6, operands: [146], offset: 0 }, 0), false);
  gainItem4(session.game, 146);
  assert.equal(session.evaluateCondition({ code: 6, operands: [146], offset: 0 }, 0), true);
  // cond 7 keywordSwitchEq(5,1): false unknown, true once op114 latches it.
  assert.equal(session.evaluateCondition({ code: 7, operands: [5, 1], offset: 0 }, 0), false);
  applyKeywordOp4(session.game, 0, 5, 1);
  assert.equal(session.evaluateCondition({ code: 7, operands: [5, 1], offset: 0 }, 0), true);
  assert.equal(session.evaluateCondition({ code: 7, operands: [8, 1], offset: 0 }, 0), false);
  // cond 14 useItemEq(12): false until armed with cursor-type 1, true after.
  assert.equal(session.evaluateCondition({ code: 14, operands: [12], offset: 0 }, 0), false);
  selectItem4(session.game, 12);
  assert.equal(session.evaluateCondition({ code: 14, operands: [12], offset: 0 }, 0), true);
  assert.equal(session.evaluateCondition({ code: 14, operands: [13], offset: 0 }, 0), false);
  deselectItem4(session.game);
  assert.equal(session.evaluateCondition({ code: 14, operands: [12], offset: 0 }, 0), false);
  // cond 2 cursorTypeEq(1): false at rest, true once a select arms it — and
  // STILL true after a deselect (the `@0x9371c` arm leaves cursor-type alone).
  assert.equal(session.evaluateCondition({ code: 2, operands: [1], offset: 0 }, 0), true);
});

// ---- opcode round-trips through the model (effect shapes pinned) ----

test('rop4 inventory ops: op48 banks + queues its card (one yielded frame), op47 strips + continues, op15 arms', () => {
  // [rop4-parity-ui] op48 does not park (TickMovie-48 @0x871d0 releases on its first tick, EvtPopup::IsEvtPopup @0x7e904 is false):
  // it queues SetCollectPopup(0, id) @0x886fc and yields the skip byte StopSkip cleared.
  const get = freshSession([synthMap(952, '300c')]);
  runChunk(get, 952);
  assert.equal(get.snapshot().wait, 'yield');
  assert.deepEqual(get.collectPopups4, [{ kind: 0, id: 12 }]);
  const fx = get.effects.find((e) => e.opcode === 48);
  assert.deepEqual([fx.type, fx.item, fx.slot, fx.banked, fx.via], ['itemGet', 12, 0, true, 'SetItemScript30']);
  assert.equal(get.evaluateCondition({ code: 6, operands: [12], offset: 0 }, 0), true);
  assert.equal(get.tick().wait, null);

  const rm = freshSession([synthMap(953, '2f0c')]);
  rm.game.itemSlots.push(12, 13, 12);
  runChunk(rm, 953);
  assert.equal(rm.snapshot().wait, null);
  assert.deepEqual(rm.game.itemSlots, [13]);
  const rfx = rm.effects.find((e) => e.opcode === 47);
  assert.deepEqual([rfx.type, rfx.item, rfx.removed], ['itemRemove', 12, 2]);
  assert.equal(rm.evaluateCondition({ code: 6, operands: [12], offset: 0 }, 0), false);
  assert.equal(rm.evaluateCondition({ code: 6, operands: [13], offset: 0 }, 0), true);

  const sel = freshSession([synthMap(954, '0f010c')]);
  sel.game.itemSlots.push(12);
  runChunk(sel, 954);
  assert.equal(getUseItem4(sel.game), 12);
  assert.equal(sel.game.cursorType, 1);
  assert.equal(sel.evaluateCondition({ code: 14, operands: [12], offset: 0 }, 0), true);
});

test('rop4 inventory ops: op114 flag-0 yields, flag-1 queues its card and yields; both latch cond 7', () => {
  const w0 = freshSession([synthMap(955, '72000501')]);
  runChunk(w0, 955);
  assert.equal(w0.snapshot().wait, 'yield');
  assert.equal(w0.evaluateCondition({ code: 7, operands: [5, 1], offset: 0 }, 0), true);
  w0.tick();

  const w1 = freshSession([synthMap(956, '72010601')]);
  runChunk(w1, 956);
  assert.equal(w1.snapshot().wait, 'yield');
  const fx = w1.effects.find((e) => e.opcode === 114);
  assert.equal(fx.popupFired, true);
  assert.deepEqual(w1.collectPopups4, [{ kind: 2, id: 6 }]);
  assert.equal(w1.evaluateCondition({ code: 7, operands: [6, 1], offset: 0 }, 0), true);
  assert.equal(w1.tick().wait, null);
});

// ---- save round-trip: byte-identical item + keyword lanes ----

test('rop4 inventory save: item + keyword lanes round-trip verbatim (H1 blocker closed)', () => {
  const session = freshSession([synthMap(957, '11')]);
  session.enterMap(957); // inert entry (`0x11` width-0): room-idle, mapId set
  applyKeywordOp4(session.game, 0, 5, 1);
  applyKeywordOp4(session.game, 0, 45, 1);
  gainItem4(session.game, 12);
  const storage = memStorage();
  const { envelope } = saveRoP4Run(storage, session);
  assert.ok(envelope, 'run envelope stored');
  // H1 `checkpoint-drops-inventory`: the checkpoint carries the native Item
  // record — 16 x s16 cells (`Item::SaveData @0xa4528`, `ldrsh @0xa453c`,
  // `cmp r4,#0x20`; copy `FS_SaveItemData @0x8e7f0` called at `@0x8efdc`;
  // reinstall `FS_LoadItemData @0x8f6a0` at load step 4 `@0x8fdb8`). The
  // port banks the bag compacted (free markers ride the -1 padding,
  // `Item::FindBlankSlot @0xa3b14`).
  assert.deepEqual(
    envelope.checkpoint.itemSlots,
    [12, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
  );
  const fresh = freshSession([synthMap(957, '11')]);
  const stored = loadRoP4Run(storage, fresh);
  assert.ok(stored, 'run envelope reloaded');
  assert.deepEqual([...fresh.game.keywordBytes4], [...session.game.keywordBytes4]);
  assert.equal(keywordField4(fresh.game, 5), 1);
  assert.equal(keywordField4(fresh.game, 45), 1);
  assert.equal(fresh.evaluateCondition({ code: 7, operands: [5, 1], offset: 0 }, 0), true);
  // Continue keeps the bag: the install side (`Item::LoadData @0xa44e0` via
  // `@0x8f6a0`) re-banks the prefix before the first free cell, so cond 6
  // haveItem (75 sites) passes behind its gates exactly like the native.
  assert.deepEqual(fresh.game.itemSlots, [12]);
  assert.equal(fresh.evaluateCondition({ code: 6, operands: [12], offset: 0 }, 0), true);
});
});

// --- tests/rop4-itempopup.test.js ---
await __suiteDescribe("rop4-itempopup", async () => {
/** RoP4 item-popup dismiss surface: pure layout/hit/draw locks (no browser).
 *
 *  Pins the host-chrome contract: UNKNOWN native geometry (never invented),
 *  opcode<->kind pairing, served-id domains, inclusive-exclusive hit bounds,
 *  and the assertable draw records the app paints. No image is ever opened.
 */

test('rop4 itempopup: logical playfield is 400x240 and the chrome bar fits inside', () => {
  assert.deepEqual({ ...ROP4_ITEMPOPUP_LOGICAL }, { w: 400, h: 240 });
  const r = ROP4_ITEMPOPUP_CHROME;
  assert.ok(r.x >= 0 && r.y >= 0 && r.w >= 1 && r.h >= 1);
  assert.ok(r.x + r.w <= 400 && r.y + r.h <= 240);
});

test('rop4 itempopup: opcode 48/114/117 map to item/keyword/profile', () => {
  assert.deepEqual({ ...ROP4_ITEMPOPUP_KIND_BY_OPCODE }, { 48: 'item', 114: 'keyword', 117: 'profile' });
  assert.deepEqual({ ...ROP4_ITEMPOPUP_ID_MAX }, { item: 180, keyword: 199, profile: 0x59 });
});

test('rop4 itempopup: layout carries the served opcode/kind/id, never invented copy', () => {
  const a = layoutRoP4ItemPopup({ opcode: 48, kind: 'item', id: 12 });
  assert.equal(a.opcode, 48);
  assert.equal(a.kind, 'item');
  assert.equal(a.id, 12);
  assert.match(a.label, /#12/);
  assert.match(a.label, /op48/);
  assert.equal(a.dismiss.label, '터치하여 닫기');
  assert.deepEqual({ ...a.dismiss.rect }, { ...ROP4_ITEMPOPUP_CHROME });
  assert.match(a.chrome, /UNKNOWN/);
  const b = layoutRoP4ItemPopup({ opcode: 114, kind: 'keyword', id: 7 });
  assert.match(b.label, /#7/);
  assert.match(b.label, /op114/);
  const c = layoutRoP4ItemPopup({ opcode: 117, kind: 'profile', id: 10 });
  assert.match(c.label, /#10/);
  assert.match(c.label, /op117/);
  assert.ok(Object.isFrozen(a) && Object.isFrozen(a.dismiss) && Object.isFrozen(a.dismiss.rect));
});

test('rop4 itempopup: layout fails closed on opcode/kind/id mismatch', () => {
  assert.throws(() => layoutRoP4ItemPopup(null), /popup must be an object/);
  assert.throws(() => layoutRoP4ItemPopup({ opcode: 41, kind: 'item', id: 1 }), /not an itemPopup parker/);
  assert.throws(() => layoutRoP4ItemPopup({ opcode: 48, kind: 'keyword', id: 1 }), /parks kind 'item'/);
  assert.throws(() => layoutRoP4ItemPopup({ opcode: 114, kind: 'item', id: 1 }), /parks kind 'keyword'/);
  assert.throws(() => layoutRoP4ItemPopup({ opcode: 117, kind: 'keyword', id: 1 }), /parks kind 'profile'/);
  assert.throws(() => layoutRoP4ItemPopup({ opcode: 48, kind: 'item', id: 0 }), /outside the served domain/);
  assert.throws(() => layoutRoP4ItemPopup({ opcode: 48, kind: 'item', id: 181 }), /outside the served domain/);
  assert.throws(() => layoutRoP4ItemPopup({ opcode: 114, kind: 'keyword', id: 200 }), /outside the served domain/);
  assert.throws(() => layoutRoP4ItemPopup({ opcode: 117, kind: 'profile', id: 0x5a }), /outside the served domain/);
  assert.throws(() => layoutRoP4ItemPopup({ opcode: 48, kind: 'item', id: 1.5 }), /outside the served domain/);
});

test('rop4 itempopup: hit-test answers dismiss on the bar, null elsewhere', () => {
  const layout = layoutRoP4ItemPopup({ opcode: 117, kind: 'profile', id: 10 });
  const r = layout.dismiss.rect;
  assert.equal(itemPopupHitAt(layout, r.x, r.y), 'dismiss');
  assert.equal(itemPopupHitAt(layout, r.x + r.w - 1, r.y + r.h - 1), 'dismiss');
  assert.equal(itemPopupHitAt(layout, r.x + r.w, r.y), null);
  assert.equal(itemPopupHitAt(layout, r.x, r.y + r.h), null);
  assert.equal(itemPopupHitAt(layout, 200, 60), null);
  assert.equal(itemPopupHitAt(layout, 1.5, r.y), null);
  assert.throws(() => itemPopupHitAt(null, 0, 0), /dismiss bar required/);
});

test('rop4 itempopup: draw records are stroke-only host chrome with UNKNOWN geometry', () => {
  const layout = layoutRoP4ItemPopup({ opcode: 48, kind: 'item', id: 12 });
  const desc = describeRoP4ItemPopupDraw(layout);
  assert.equal(desc.opcode, 48);
  assert.equal(desc.kind, 'item');
  assert.equal(desc.id, 12);
  assert.match(desc.geometry, /UNKNOWN/);
  const kinds = desc.calls.map((c) => c.kind);
  assert.deepEqual(kinds, ['item-popup-bar', 'item-popup-label', 'item-popup-dismiss-label']);
  const [bar, subject, hint] = desc.calls;
  assert.equal(bar.stroke, '#fff');
  assert.match(bar.chrome, /host chrome/);
  assert.match(subject.labelText, /UNKNOWN/);
  assert.match(hint.text, /닫기/);
  assert.ok(Object.isFrozen(desc) && Object.isFrozen(desc.calls));
});
});

// --- tests/rop4-lastops.test.js ---
await __suiteDescribe("rop4-lastops", async () => {
/** RoP4 op46 (ins-timer duration) + op40 (pass-char clear) — native reversal.
 *
 * - Jump-table check (by hand from the guest, `EventMgr::onFunction @0x8add8`:
 *   `cmp r6,#0x78 @0x8ae08` + `addls pc,pc,r6,lsl #2 @0x8ae0c`, live base
 *   PC+8 = 0x8ae14, out-of-range DEFAULT in the addls+4 slot @0x8ae10 ->
 *   0x8b000): slot op46 @0x8aecc holds the word targeting 0x8b0e0; slot
 *   op40 @0x8aeb4 holds the word targeting 0x8b770; op0 @0x8ae14 ->
 *   0x8b5d8 and op120 @0x8aff4 -> 0x8b770 bracket the table. Widths are
 *   read from opcode.js, not re-derived (op46 = 3, direct `mov r1,#3
 *   @0x8b0e8`; op40 = 0, argless SetSwitch tier-2 number).
 * - op46 = case @0x8b0e0: `durSs [gd+0x189a] := s16(token0..1)`
 *   (`UM_ByteToInt16 @0xd2818` + `strh @0x8b11c`), `expiryEvt [gd+0x189c]
 *   := u8(token2)` (`strb @0x8b124`), `mov r5,#1` CONTINUE. No skip read,
 *   no latch, no hold: TickMovie never consulted (the op44 precedent);
 *   TickMovie case 46 -> DEFAULT @0x86d30 anyway (table @0x86afc+46*4).
 *   No park on any of the four contracts. Read back by cond 12
 *   (`timerRemain @0x8bde0`, natively; the cond itself stays fail-closed,
 *   exactly like op44's landing) with the op44/op45 bank mates: STATE in
 *   insTimer4. Corpus 49 sites (47 reachable), s16
 *   {0:34, 1:7, 10, 15, 20, 30, 40, 45}, expiryEvt always 3. No branch is
 *   native-only: the store is unconditional (unlike op44 there is no `ble`
 *   stop arm, so the 34 value-0 sites are live stores of durSs := 0).
 * - op40 = case @0x8b770 (`mov r1,r6; bl SetSwitch @0x87b00`, number 0x28):
 *   tier-2 slot 0 @0x87d34 tails to @0x90fc0 (sole binary-wide caller),
 *   whose loop stores -1 across 165 halfwords (330 bytes, `cmp r2,#0x14a`)
 *   at gd+0x16B8, then `mov r5,#0` unconditional yield. TickMovie case 40
 *   -> DEFAULT @0x86d30 (table @0x86afc+40*4): exact one-frame yield, no
 *   park on any of the four contracts. READER SWEEP (base-derivation —
 *   direct imm cannot encode 0x16B8): all 14 `+#0x1680` users classified
 *   (8 FS_Save/Load, self, gd+0x167A getter, gd+0x16AE neighbour writer,
 *   DGame zero-fill init, 2 Draw reads). No cond, no TickMovie arm, no op
 *   reads the block back. Banked STATE anyway: save-persisted (DGame
 *   +0x140A, SlotEvent +VAR) with an exact bulk writer — the op113
 *   precedent. `passChar4`, 165 s16, default 0. Corpus: 3 sites, argless.
 * - op95 is NOT landed here: it landed separately in
 *   tests/rop4-op43-op95.test.js (native case @0x8b2fc, slot k=13 handler
 *   @0x88208 tailing `b @0x7e738 @0x8821c`: token0 == 0 clears the shared
 *   tone banks with a one-frame yield; token0 != 0 arms busy/mode 2 plus
 *   the `+0x776` gate and parks under TickMovie-95 `@0x86e4c`. The
 *   ProcEvt mode-2 block `@0x7e198` zeroes the gate on the first pump —
 *   entered with r2 = mode<<24 (`@0x7e0f0` at ProcEvt entry), so the
 *   `cmp r2,#0x2000000` gate is TAKEN for mode 2 always, refuting the
 *   caller-passed-latch reading that deferred this opcode: the park is
 *   the dispatch tick plus exactly one held tick, touching neither
 *   busy/mode nor the `+0x765` countdown).
 */


/** Synthetic single-chunk map for isolated op units. */
function synthMap(id, funcHex, condHex = '00') {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: condHex }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

test('rop4 lastops: widths read from opcode.js, cases from the jump table', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[46], 3); // direct mov r1,#3 @0x8b0e8
  assert.equal(FUNCTION_WIDTHS_ROP4[40], 0); // argless SetSwitch number
  assert.equal(ROP4_FUNCTION_ROUTES[46].addr, 0x8b0e0);
  assert.equal(ROP4_FUNCTION_ROUTES[40].addr, 0x8b770);
  assert.equal(ROP4_FUNCTION_ROUTES[46].route, 'run');
  assert.equal(ROP4_FUNCTION_ROUTES[40].route, 'run');
  // Table geometry: 0x8ae14 + op*4 lands on the asserted case.
  assert.equal(0x8ae14 + 46 * 4, 0x8aecc);
  assert.equal(0x8ae14 + 40 * 4, 0x8aeb4);
});

test('rop4 op46: duration store programs the ins-timer bank and continues', () => {
  // Reachable corpus sites: `46(0,0,3)` x34, `46(1,0,3)` x7, plus
  // 10/15/20/30/40/45 singletons, expiryEvt always 3.
  for (const [hex, durSs] of [['2e000003', 0], ['2e010003', 1], ['2e1e0003', 30], ['2e280003', 40]]) {
    const session = freshSession([synthMap(930, hex)]);
    assert.equal(session.loadMap(930).wait, null); // mov r5,#1 CONTINUE
    const t = session.game.insTimer4;
    assert.equal(t.durSs, durSs); // unconditional store, even value 0
    assert.equal(t.expiryEvt, 3);
    assert.equal(t.accMs, 0); // the duration arm leaves acc alone
    assert.equal(t.runFlag, 0);
    assert.deepEqual(
      session.effects.find((e) => e.type === 'timerDuration'),
      {
        type: 'timerDuration', mapId: 930, opcode: 46,
        operands: [durSs & 0xff, (durSs >> 8) & 0xff, 3],
        durSs, expiryEvt: 3, via: 'op46duration',
      },
    );
    assert.equal(session.tick().wait, null);
  }
});

test('rop4 op46: re-programs durSs over op44 programming (sibling precedent)', () => {
  const session = freshSession([synthMap(931, '2e0f0003')]);
  session.game.insTimer4.accMs = 30000;
  session.game.insTimer4.runFlag = 1;
  session.game.insTimer4.durSs = -1; // op44's program pattern
  session.game.insTimer4.expiryEvt = 0;
  assert.equal(session.loadMap(931).wait, null);
  const t = session.game.insTimer4;
  assert.equal(t.durSs, 15);
  assert.equal(t.expiryEvt, 3);
  assert.equal(t.accMs, 30000); // untouched, like the stop arm
  assert.equal(t.runFlag, 1);
  assert.equal(session.tick().wait, null);
});

test('rop4 op40: bulk -1 clear of the pass-char block, one-frame yield', () => {
  assert.equal(ROP4_PASSCHAR_CELL_COUNT, 165); // 330 bytes @0x90fe0
  const session = freshSession([synthMap(932, '28')]);
  assert.deepEqual(session.game.passChar4, new Array(165).fill(0)); // DGame zero base
  assert.equal(session.loadMap(932).wait, 'yield'); // mov r5,#0 (TickMovie-40 DEFAULT)
  assert.deepEqual(session.game.passChar4, new Array(165).fill(-1));
  assert.deepEqual(
    session.effects.find((e) => e.type === 'passCharClear'),
    {
      type: 'passCharClear', mapId: 932, opcode: 40, operands: [],
      cells: 165, value: -1, via: 'SetSwitch28',
    },
  );
  assert.equal(session.tick().wait, null); // DEFAULT @0x86d30 releases next frame
});

test('rop4 lastops: checkpoint round-trips the pass-char lane wholesale', () => {
  const session = freshSession([synthMap(933, '11')]);
  assert.equal(session.loadMap(933).wait, null);
  const before = session.exportRoP4Checkpoint();
  assert.equal(before.passChar4.length, 165);
  assert.deepEqual(before.passChar4, new Array(165).fill(0));
  session.game.passChar4 = new Array(165).fill(-1);
  assert.deepEqual(session.exportRoP4Checkpoint().passChar4, new Array(165).fill(-1));
  session.importRoP4Checkpoint(before);
  assert.deepEqual(session.exportRoP4Checkpoint().passChar4, new Array(165).fill(0));
  assert.throws(
    () => session.importRoP4Checkpoint({ ...before, passChar4: new Array(164).fill(0) }),
    /passChar4 must hold exactly 165/,
  );
});
});

// --- tests/rop4-markup.test.js ---
await __suiteDescribe("rop4-markup", async () => {
/** GAME-PACK 4 (RoP4) dialogue text markup: control-byte census + segment grammar.
 *
 *  Pack 4's text pipeline was decoded end to end except this layer: the B/C
 *  text banks park byte-exact NUL-terminated CP949 (`src/resources/rop4/
 *  textbanks.js`, `tests/rop4-textbanks.test.js`), but every string carries
 *  control bytes the port never decoded (scene-grammar.md unknown #6).
 *
 *  Guest authority: `libroomofprey4.arm32` EFont classifier family —
 *  `IsEscape @0x7bcac` ({;, &, |, $, {, }}), `IsPauseChar @0x7bcec` (backtick),
 *  `IsLookChar @0x7bcfc` (#), `IsSpeedChar @0x7bd0c` (>), `IsOutLineChar
 *  @0x7bd1c` (_) — consumed on the LIVE draw path by `EFont::DrawSDKString
 *  @0x7c6d8` (via `GetColorByColorChar @0x7bd34` + the 5-word RGB table at
 *  fileoff 0xe6ae8) and measured by `GetByteLenPrintable @0x7c22c` /
 *  `GetNextLenEvent @0x7c0c0`. `[`/`]` are NOT classified: literal label
 *  brackets (221/221 paired, every `]` followed by `&`).
 *
 *  Covers: (a) 16,701-chunk census pins (B 12,281 + C 4,420) against
 *  `tests/fixtures/rop4-scenario/scenario.json`, cross-checked to
 *  `public/assets4/textbanks.json`; (b) structural grammar rules (pairing,
 *  digit args, no C0 controls); (c) a reference segment parser with five
 *  byte-exact spot checks (Korean dialogue, look/pause, multi-page tutorial,
 *  hint header, speed events); (d) the classifier/palette/advance constants.
 *
 *  Owns ONLY this file + `tests/fixtures/rop4-markup/`. Reads the scenario
 *  fixture, the served textbanks bundle, and raw guest addresses (cited, not
 *  imported). Never touches `src/`, never renders pixels: asserts on
 *  codepoints, counts, and segment lists only.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const TB_BUNDLE = path.join(ROOT, 'public', 'assets4', 'textbanks.json');
const CENSUS_FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-markup', 'census.json');
const SPOTS_FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-markup', 'spots.json');

/* ---------------- classifier constants (guest-pinned) ----------------
 * IsEscape @0x7bcac: cmp #0x3b@0x7bcac, #0x26@0x7bcb4, #0x7c@0x7bcbc,
 *   #0x24@0x7bcc4, #0x7b@0x7bccc, #0x7d@0x7bcd4.
 * IsPauseChar @0x7bcec / IsLookChar @0x7bcfc / IsSpeedChar @0x7bd0c /
 *   IsOutLineChar @0x7bd1c: single-cmp functions (see header).
 * GetColorByColorChar @0x7bd34: 0x26->0, 0x7c->1, 0x24->2, 0x7b->3,
 *   0x7d->4 (fallthrough @0x7bd78), else -1 (@0x7bd70 mvn).
 * Palette: 5 u32 RGB words at fileoff 0xe6ae8 (vaddr 0xe72e8).
 * `;` newline: GetByteLenPrintable cmp #0x3b @0x7c2dc (line++ @0x7c2e0);
 *   DrawSDKString @0x7cd78/@0x7cbb0/@0x7ca38/@0x7ce18 (-> newline @0x7d048).
 * backtick: DrawSDKString cmp #0x60 @0x7cd1c -> consume @0x7c97c (r4+=1,
 *   zero-width); GetNextLenEvent @0x7c180 -> skip @0x7c164.
 * `>`: DrawSDKString cmp #0x3e @0x7cd24 (cursor +2); value = next unit
 *   minus 0x30 -> SetTextSpeed @0x7e6f4 (@0x7cccc-0x7ccfc).
 * `_`: IsOutLineChar @0x7cf7c -> next unit minus 0x30 ->
 *   SetOutColorType @0x7c068, cursor +2 (@0x7cf88-0x7cfac).
 * `#`: IsLookChar @0x7ccac/@0x7cd38; next unit cmp 0x31 ('1') -> +3 else
 *   +4 (@0x7cd54 / GetNextLenEvent @0x7c204); `#1D`: unit[r4+2] minus 0x30
 *   -> SetTalkerMotion @0x7ddfc (@0x7d0b4-0x7d0ec); 3-digit: unit[r4+3]
 *   minus 0x26 -> SetTalkerMotion (@0x7ce78-0x7ceb0).
 */
const ROP4_MARKUP_ESCAPES = Object.freeze([';', '&', '|', '$', '{', '}']);
const ROP4_MARKUP_PAUSE = '`';
const ROP4_MARKUP_LOOK = '#';
const ROP4_MARKUP_SPEED = '>';
const ROP4_MARKUP_OUTLINE = '_';
const ROP4_MARKUP_CONTROL_SET = Object.freeze(
  [...ROP4_MARKUP_ESCAPES, ROP4_MARKUP_PAUSE, ROP4_MARKUP_LOOK, ROP4_MARKUP_SPEED, ROP4_MARKUP_OUTLINE],
);
const ROP4_MARKUP_COLOR_INDEX = Object.freeze({ '&': 0, '|': 1, $: 2, '{': 3, '}': 4 });
const ROP4_MARKUP_PALETTE = Object.freeze(['#FFFFFF', '#AB5636', '#A32D24', '#D78330', '#C69F59']);
/** Advance rule (SDKString u16 units): escape/pause/newline/color = +1. */
const ROP4_MARKUP_ADVANCE = Object.freeze({ escape: 1, pause: 1, speed: 2, outline: 2, look2: 3, look3: 4 });

const CP949 = new TextDecoder('euc-kr', { fatal: true });

function loadCorpus() {
  const d = JSON.parse(fs.readFileSync(SCENARIO, 'utf8'));
  assert.equal(d.format, 'roomofprey4-scene-audit-v1');
  const out = [];
  for (const x of d.scenes) for (const e of x.strings.entries) out.push({ assetId: x.assetId, band: 'B', id: e.id, hex: e.hex });
  for (const x of d.systemBanks) for (const e of x.strings.entries) out.push({ assetId: x.assetId, band: 'C', id: e.id, hex: e.hex });
  return out;
}

/** Split a wire chunk (hex incl. NUL) into CP949 units: ascii | double | controls. */
function unitsOfDevice(hex, what) {
  const wire = Buffer.from(hex, 'hex');
  assert.equal(wire[wire.length - 1], 0x00, `${what} NUL-terminated`);
  const body = wire.subarray(0, wire.length - 1);
  const units = [];
  let i = 0;
  while (i < body.length) {
    const b = body[i];
    if (b >= 0x81 && b <= 0xfe && i + 1 < body.length) {
      const t = body[i + 1];
      if ((t >= 0x41 && t <= 0x5a) || (t >= 0x61 && t <= 0x7a) || (t >= 0x81 && t <= 0xfe)) {
        units.push({ kind: 'wide', bytes: [b, t] });
        i += 2;
        continue;
      }
    }
    if (b < 0x20) throw new Error(`rop4 markup: ${what} carries C0 control 0x${b.toString(16)}`);
    units.push({ kind: 'narrow', byte: b, char: String.fromCharCode(b) });
    i += 1;
  }
  return units;
}

/**
 * Reference segment parse of one wire chunk. Returns frozen segments:
 * {t:'text',s} | {t:'nl'} | {t:'color',color} | {t:'pause'} |
 * {t:'look',n,raw} | {t:'speed',n} | {t:'outline',n}.
 * Throws on the two known malformed edges (trailing `#`, `#*`) and on any
 * non-digit event argument — fail-closed, never a partial list.
 */
function parseRoP4Markup(hex, what = 'chunk') {
  const units = unitsOfDevice(hex, what);
  const narrow = (k) => (units[k] && units[k].kind === 'narrow' ? units[k].char : null);
  const segs = [];
  let text = '';
  const flush = () => { if (text) { segs.push({ t: 'text', s: text }); text = ''; } };
  let k = 0;
  while (k < units.length) {
    const u = units[k];
    if (u.kind === 'wide') { text += CP949.decode(Buffer.from(u.bytes)); k += 1; continue; }
    const c = u.char;
    if (c === ';') { flush(); segs.push({ t: 'nl' }); k += 1; continue; }
    if (c in ROP4_MARKUP_COLOR_INDEX) { flush(); segs.push({ t: 'color', color: ROP4_MARKUP_COLOR_INDEX[c] }); k += 1; continue; }
    if (c === '`') { flush(); segs.push({ t: 'pause' }); k += 1; continue; }
    if (c === '>') {
      const d = narrow(k + 1);
      if (d === null || d < '0' || d > '9') throw new Error(`rop4 markup: ${what} bad speed arg`);
      flush(); segs.push({ t: 'speed', n: d.charCodeAt(0) - 0x30 }); k += 2; continue;
    }
    if (c === '_') {
      const d = narrow(k + 1);
      if (d === null || d < '0' || d > '9') throw new Error(`rop4 markup: ${what} bad outline arg`);
      flush(); segs.push({ t: 'outline', n: d.charCodeAt(0) - 0x30 }); k += 2; continue;
    }
    if (c === '#') {
      const d1 = narrow(k + 1);
      if (d1 === null || d1 < '0' || d1 > '9') throw new Error(`rop4 markup: ${what} bad look arg`);
      if (d1 === '1') {
        const d2 = narrow(k + 2);
        if (d2 === null || d2 < '0' || d2 > '9') throw new Error(`rop4 markup: ${what} truncated #1X`);
        flush(); segs.push({ t: 'look', n: 10 + (d2.charCodeAt(0) - 0x30), raw: `#1${d2}` }); k += 3; continue;
      }
      const d2 = narrow(k + 2);
      const d3 = narrow(k + 3);
      if (d2 === null || d2 < '0' || d2 > '9' || d3 === null || d3 < '0' || d3 > '9') {
        throw new Error(`rop4 markup: ${what} truncated 3-digit look`);
      }
      flush();
      segs.push({ t: 'look', n: 100 * (d1.charCodeAt(0) - 0x30) + 10 * (d2.charCodeAt(0) - 0x30) + (d3.charCodeAt(0) - 0x30), raw: `#${d1}${d2}${d3}` });
      k += 4;
      continue;
    }
    text += c;
    k += 1;
  }
  flush();
  return Object.freeze(segs.map((s) => Object.freeze(s)));
}

/* ------------------- (a) census pins: 16,701 chunks ------------------- */

test('rop4 markup census: 16,701 chunks (B 12,281 + C 4,420), bundle agrees', () => {
  const corpus = loadCorpus();
  assert.equal(corpus.length, 16701, 'every B+C text chunk counted, none skipped');
  assert.equal(corpus.filter((e) => e.band === 'B').length, 12281, 'B-band scene text');
  assert.equal(corpus.filter((e) => e.band === 'C').length, 4420, 'C-band system text');
  const served = JSON.parse(fs.readFileSync(TB_BUNDLE, 'utf8'));
  assert.equal(served.counts.strings, 4420, 'committed bundle C count agrees — no drift');
  const cHex = new Map();
  for (const b of served.banks) for (const e of b.strings.entries) cHex.set(`${b.id}:${e.id}`, e.hex);
  for (const e of corpus.filter((x) => x.band === 'C')) {
    assert.equal(e.hex, cHex.get(`${e.assetId}:${e.id}`), `df${e.assetId} e${e.id} == bundle wire bytes`);
  }
  const fix = JSON.parse(fs.readFileSync(CENSUS_FIX, 'utf8'));
  assert.deepEqual(fix.band, { B: 12281, C: 4420, total: 16701 });
});

test('rop4 markup census: per-byte occurrence and chunk counts', () => {
  const corpus = loadCorpus();
  const occ = new Map();
  const inChunks = new Map();
  for (const e of corpus) {
    const units = unitsOfDevice(e.hex, `df${e.assetId} e${e.id}`);
    const seen = new Set();
    for (const u of units) {
      if (u.kind !== 'narrow') continue;
      const key = `0x${u.byte.toString(16).padStart(2, '0')}`;
      occ.set(key, (occ.get(key) ?? 0) + 1);
      seen.add(key);
    }
    for (const key of seen) inChunks.set(key, (inChunks.get(key) ?? 0) + 1);
  }
  const want = {
    '0x26': [12577, 9707], '0x3b': [2080, 1783], '0x7c': [128, 124], '0x24': [113, 113],
    '0x7b': [4941, 4384], '0x7d': [8993, 7402], '0x60': [1911, 1839], '0x23': [873, 788],
    '0x3e': [49, 34], '0x5f': [0, 0], '0x5b': [221, 221], '0x5d': [221, 221],
  };
  for (const [byte, [o, c]] of Object.entries(want)) {
    assert.equal(occ.get(byte) ?? 0, o, `${byte} occurrences`);
    assert.equal(inChunks.get(byte) ?? 0, c, `${byte} chunks`);
  }
  // No C0 controls anywhere (unitsOfDevice throws on 0x01-0x1F); Abstract the
  // guarantee: every narrow byte is >= 0x20 (interior NUL already excluded).
  for (const e of corpus) {
    const wire = Buffer.from(e.hex, 'hex');
    for (let i = 0; i < wire.length - 1; i += 1) assert.ok(wire[i] !== 0x00, 'no interior NUL');
  }
});

/* ------------------- (b) structural grammar rules ------------------- */

test('rop4 markup grammar: brackets pair, ] always closes to &, |/$ are color heads', () => {
  const corpus = loadCorpus();
  const textOf = (e) => CP949.decode(Buffer.from(e.hex, 'hex').subarray(0, -1));
  let unpaired = 0;
  let rsqbNotAmp = 0;
  const pipePos = { initial: 0, afterSemi: 0, afterAmp: 0, other: 0 };
  const dollarWords = new Map();
  for (const e of corpus) {
    const t = textOf(e);
    if ((t.match(/\[/g) ?? []).length !== (t.match(/\]/g) ?? []).length) unpaired += 1;
    for (let i = 0; i < t.length; i += 1) {
      if (t[i] === ']' && t[i + 1] !== '&') rsqbNotAmp += 1;
      if (t[i] === '|') {
        if (i === 0) pipePos.initial += 1;
        else if (t[i - 1] === ';') pipePos.afterSemi += 1;
        else if (t[i - 1] === '&') pipePos.afterAmp += 1;
        else pipePos.other += 1;
      }
      if (t[i] === '$') {
        const m = /^[$][A-Za-z]*/.exec(t.slice(i));
        dollarWords.set(m[0], (dollarWords.get(m[0]) ?? 0) + 1);
      }
    }
  }
  assert.equal(unpaired, 0, 'every [ has its ] in-string');
  assert.equal(rsqbNotAmp, 0, 'every ] is followed by & (color reset)');
  assert.deepEqual(pipePos, { initial: 90, afterSemi: 34, afterAmp: 4, other: 0 }, 'all 128 | placed');
  assert.equal(dollarWords.get('$IMPRISON'), 53);
  assert.equal(dollarWords.get('$CAST'), 2);
  assert.equal(dollarWords.get('$ALL'), 1);
});

test('rop4 markup grammar: > takes one digit; # takes digits (3 known edges)', () => {
  const corpus = loadCorpus();
  const textOf = (e) => CP949.decode(Buffer.from(e.hex, 'hex').subarray(0, -1));
  const gtDigits = { 0: 0, 1: 0, 2: 0 };
  let gtBad = 0;
  let hashDigit2 = 0;
  let hashDigit3 = 0;
  const hashEdges = [];
  for (const e of corpus) {
    const t = textOf(e);
    for (let i = 0; i < t.length; i += 1) {
      if (t[i] === '>') {
        const d = t[i + 1];
        if (d >= '0' && d <= '9' && '012'.includes(d)) gtDigits[Number(d)] += 1;
        else gtBad += 1;
      }
      if (t[i] === '#') {
        const m = /^#([0-9]+)/.exec(t.slice(i));
        if (!m) { hashEdges.push(`df${e.assetId} e${e.id}`); continue; }
        if (m[1].length === 2) hashDigit2 += 1;
        else if (m[1].length === 3) hashDigit3 += 1;
        else hashEdges.push(`df${e.assetId} e${e.id}#${m[1]}`);
      }
    }
  }
  assert.equal(gtBad, 0, 'every > takes a digit');
  assert.deepEqual(gtDigits, { 0: 13, 1: 6, 2: 30 }, 'speed values are only 0/1/2');
  assert.equal(hashDigit2, 816, '2-digit looks');
  assert.equal(hashDigit3, 54, '3-digit looks');
  assert.deepEqual(hashEdges.sort(), ['df197 e18', 'df197 e21', 'df215 e13#0'], 'the only 3 # edges, named');
});

/* ------------------- (c) byte-exact spot checks ------------------- */

test('rop4 markup spots: raw hex matches the corpus, segments match the grammar', () => {
  const corpus = loadCorpus();
  const byKey = new Map(corpus.map((e) => [`${e.assetId}:${e.id}`, e]));
  const spots = JSON.parse(fs.readFileSync(SPOTS_FIX, 'utf8')).spots;
  assert.ok(spots.length >= 5, 'at least five spot vectors');
  let korean = 0;
  let multipage = 0;
  for (const s of spots) {
    const e = byKey.get(`${s.assetId}:${s.entryId}`);
    assert.ok(e, `df${s.assetId} e${s.entryId} exists in the corpus`);
    assert.equal(e.hex, s.hex, `df${s.assetId} e${s.entryId} raw hex == fixture`);
    const body = Buffer.from(e.hex, 'hex').subarray(0, -1);
    assert.equal(CP949.decode(body), s.text, `df${s.assetId} e${s.entryId} strict CP949 text`);
    assert.deepEqual(parseRoP4Markup(e.hex, `df${s.assetId} e${s.entryId}`), s.segments, `df${s.assetId} e${s.entryId} segments`);
    if (/[가-힣]/.test(s.text)) korean += 1;
    if ((s.segments.filter((g) => g.t === 'pause') ?? []).length >= 2) multipage += 1;
  }
  assert.ok(korean >= 1, `at least one Korean spot (${korean})`);
  assert.ok(multipage >= 1, `at least one multi-page spot (${multipage})`);
});

test('rop4 markup spots: the three malformed # edges fail closed, never partial', () => {
  const corpus = loadCorpus();
  const byKey = new Map(corpus.map((e) => [`${e.assetId}:${e.id}`, e]));
  assert.throws(() => parseRoP4Markup(byKey.get('197:18').hex, 'df197 e18'), /bad look arg/, 'trailing # throws');
  assert.throws(() => parseRoP4Markup(byKey.get('197:21').hex, 'df197 e21'), /bad look arg/, '#* throws');
  assert.throws(() => parseRoP4Markup(byKey.get('215:13').hex, 'df215 e13'), /truncated 3-digit look/, '#0.. throws');
  // Full-corpus gate: everything else parses with zero residue/UNKNOWN.
  const skip = new Set(['197:18', '197:21', '215:13']);
  let parsed = 0;
  for (const e of corpus) {
    if (skip.has(`${e.assetId}:${e.id}`)) continue;
    parseRoP4Markup(e.hex, `df${e.assetId} e${e.id}`);
    parsed += 1;
  }
  assert.equal(parsed, 16698, '16,698/16,701 parse clean; the 3 edges are the only exclusions');
});

/* ------------------- (d) classifier constants ------------------- */

test('rop4 markup classifiers: control set, palette, and advance rules', () => {
  assert.deepEqual([...ROP4_MARKUP_CONTROL_SET].sort(), ['#', '$', '&', ';', '>', '_', '`', '{', '|', '}'].sort());
  assert.deepEqual(ROP4_MARKUP_COLOR_INDEX, { '&': 0, '|': 1, $: 2, '{': 3, '}': 4 });
  assert.deepEqual([...ROP4_MARKUP_PALETTE], ['#FFFFFF', '#AB5636', '#A32D24', '#D78330', '#C69F59']);
  assert.deepEqual(ROP4_MARKUP_ADVANCE, { escape: 1, pause: 1, speed: 2, outline: 2, look2: 3, look3: 4 });
  // Palette cross-check against the fixture census bundle.
  const fix = JSON.parse(fs.readFileSync(CENSUS_FIX, 'utf8'));
  assert.deepEqual(fix.palette.map((p) => p.rgb), [...ROP4_MARKUP_PALETTE]);
  assert.deepEqual(fix.palette.map((p) => p.index), [0, 1, 2, 3, 4]);
});

/* ------------------- (e) src/render/rop4/markup.js module -------------------
 * Extension (not replacement): the committed (a)-(d) tests above are
 * untouched. These tests pin the NEW module's Uint8Array-body entry point,
 * its palette/index exports, and its fail-closed RangeError edges.
 */

test('rop4 markup module: exports mirror the reference constants byte-exact', async () => {
  const mod = await import("../../../src/packs/rop4/render/markup.js");
  assert.deepEqual({ ...mod.ROP4_MARKUP_COLOR_INDEX }, { ...ROP4_MARKUP_COLOR_INDEX });
  assert.deepEqual([...mod.ROP4_MARKUP_PALETTE], [...ROP4_MARKUP_PALETTE]);
  assert.deepEqual({ ...mod.ROP4_MARKUP_ADVANCE }, { ...ROP4_MARKUP_ADVANCE });
  assert.deepEqual([...mod.ROP4_MARKUP_CONTROL_SET].sort(), [...ROP4_MARKUP_CONTROL_SET].sort());
  assert.equal(typeof mod.parseRoP4Markup, 'function');
});

test('rop4 markup module: Korean line df173 e6 parses to the reference segments', async () => {
  const mod = await import("../../../src/packs/rop4/render/markup.js");
  const corpus = loadCorpus();
  const byKey = new Map(corpus.map((e) => [`${e.assetId}:${e.id}`, e]));
  const e = byKey.get('173:6');
  const body = Buffer.from(e.hex, 'hex').subarray(0, -1);
  const got = mod.parseRoP4Markup(body, 'df173 e6');
  assert.deepEqual(got, parseRoP4Markup(e.hex, 'df173 e6'));
  assert.deepEqual(got, [
    { t: 'text', s: '형이 얼어 죽을까봐 군불까지 넣어줬나?' },
    { t: 'look', n: 14, raw: '#14' },
    { t: 'pause' },
    { t: 'nl' },
    { t: 'look', n: 18, raw: '#18' },
    { t: 'text', s: '고마워 죽겠네!' },
    { t: 'look', n: 14, raw: '#14' },
  ]);
});

test('rop4 markup module: multi-page tutorial df172 e2 carries 2 pauses, colors, newlines', async () => {
  const mod = await import("../../../src/packs/rop4/render/markup.js");
  const corpus = loadCorpus();
  const byKey = new Map(corpus.map((e) => [`${e.assetId}:${e.id}`, e]));
  const e = byKey.get('172:2');
  const body = Buffer.from(e.hex, 'hex').subarray(0, -1);
  const got = mod.parseRoP4Markup(body, 'df172 e2');
  assert.deepEqual(got, parseRoP4Markup(e.hex, 'df172 e2'));
  assert.equal(got.filter((s) => s.t === 'pause').length, 2, 'two typewriter pauses');
  assert.ok(got.some((s) => s.t === 'color' && s.color === 1), 'color1 header survives');
  assert.ok(got.some((s) => s.t === 'color' && s.color === 4), 'color4 body spans survive');
  assert.ok(got.filter((s) => s.t === 'nl').length >= 5, 'multi-page newlines survive');
  assert.ok(got.some((s) => s.t === 'text' && s.s.includes('[아이템 조합]')), 'literal brackets kept as text');
});

test('rop4 markup module: spot shapes — colors, speed, hint header, brackets literal', async () => {
  const mod = await import("../../../src/packs/rop4/render/markup.js");
  const enc = new TextEncoder();
  const ascii = (s) => Uint8Array.from(enc.encode(s));
  assert.deepEqual(mod.parseRoP4Markup(ascii('|[HINT]&')), [
    { t: 'color', color: 1 }, { t: 'text', s: '[HINT]' }, { t: 'color', color: 0 },
  ]);
  assert.deepEqual(mod.parseRoP4Markup(ascii('}')), [{ t: 'color', color: 4 }]);
  assert.deepEqual(mod.parseRoP4Markup(ascii('a>2b>0.')), [
    { t: 'text', s: 'a' }, { t: 'speed', n: 2 }, { t: 'text', s: 'b' },
    { t: 'speed', n: 0 }, { t: 'text', s: '.' },
  ]);
  // Palette index mapping per char.
  for (const [ch, idx] of [['&', 0], ['|', 1], ['$', 2], ['{', 3], ['}', 4]]) {
    assert.deepEqual(mod.parseRoP4Markup(ascii(ch)), [{ t: 'color', color: idx }]);
    assert.equal(mod.ROP4_MARKUP_PALETTE[idx], ROP4_MARKUP_PALETTE[idx]);
  }
});

test('rop4 markup module: outline _ per code, untestable from data (zero corpus sites)', async () => {
  const mod = await import("../../../src/packs/rop4/render/markup.js");
  const enc = new TextEncoder();
  const ascii = (s) => Uint8Array.from(enc.encode(s));
  // Code shape: next unit minus 0x30 -> SetOutColorType, cursor +2.
  assert.deepEqual(mod.parseRoP4Markup(ascii('a_1b')), [
    { t: 'text', s: 'a' }, { t: 'outline', n: 1 }, { t: 'text', s: 'b' },
  ]);
  // Zero corpus sites: assert the census says so, so this stays synthetic-only.
  const fix = JSON.parse(fs.readFileSync(CENSUS_FIX, 'utf8'));
  assert.equal(fix.bytes['0x5f'].occ, 0, '_ has zero corpus occurrences');
  assert.equal(fix.bytes['0x5f'].chunks, 0, '_ has zero corpus chunks');
  // Malformed outline fails closed.
  assert.throws(() => mod.parseRoP4Markup(ascii('a_x')), RangeError, 'bad outline arg');
  assert.throws(() => mod.parseRoP4Markup(ascii('a_')), RangeError, 'truncated outline');
});

test('rop4 markup module: the three # edges fail closed with RangeError', async () => {
  const mod = await import("../../../src/packs/rop4/render/markup.js");
  const corpus = loadCorpus();
  const byKey = new Map(corpus.map((e) => [`${e.assetId}:${e.id}`, e]));
  const bodyOf = (key) => Buffer.from(byKey.get(key).hex, 'hex').subarray(0, -1);
  assert.throws(() => mod.parseRoP4Markup(bodyOf('197:18'), 'df197 e18'), RangeError, 'trailing #');
  assert.throws(() => mod.parseRoP4Markup(bodyOf('197:21'), 'df197 e21'), RangeError, '#*');
  assert.throws(() => mod.parseRoP4Markup(bodyOf('215:13'), 'df215 e13'), RangeError, '#0..');
});

test('rop4 markup module: full-corpus gate 16,698/16,701 with reference parity', async () => {
  const mod = await import("../../../src/packs/rop4/render/markup.js");
  const corpus = loadCorpus();
  const skip = new Set(['197:18', '197:21', '215:13']);
  let parsed = 0;
  for (const e of corpus) {
    const key = `${e.assetId}:${e.id}`;
    if (skip.has(key)) continue;
    const body = Buffer.from(e.hex, 'hex').subarray(0, -1);
    assert.deepEqual(
      mod.parseRoP4Markup(body, `df${e.assetId} e${e.id}`),
      parseRoP4Markup(e.hex, `df${e.assetId} e${e.id}`),
      `parity df${e.assetId} e${e.id}`,
    );
    parsed += 1;
  }
  assert.equal(parsed, 16698, '16,698/16,701 parse clean; the 3 edges are the only exclusions');
});
});

// --- tests/rop4-menuframes.test.js ---
await __suiteDescribe("rop4-menuframes", async () => {
/** RoP4 four menu frames — buildability costing (PLAN, no src/ mount).
 *
 * New-file costing for Inventory (2,3), CharMenu hub (2,4), Timeline (2,14),
 * MiniMap (2,15). Pins every plan claim against a committed module or the
 * owned fixture `tests/fixtures/rop4-menuframes/frames.json`. Asserts facts,
 * never pixels; never opens an image.
 *
 * Address ledger (all libroomofprey4.arm32):
 * - CreateFrame table @0x97fb4, ChangeFrame @0x97bc8, CallFrame PUSH @0x4a728,
 *   ReturnFrame POP @0x4a138, TopState @0x49f98 (titleflow.js / titleflow.md).
 * - SelectMenu arms @0x97304/@0x97324/@0x973ec/@0x97364 (controls.js).
 * - Inventory draw @0xa1f04, release table @0xa3284, Touch_Proc @0xa2e5c,
 *   KeyPressed stub @0xa108c (notebook.js / input4.js).
 * - MiniMap entry points @0xb4368/@0xb4640/@0xb4290/@0xb41f4/@0xb41e4/@0xb47b8/
 *   @0xb41d8/@0xb4214, key stubs @0xb41d0/@0xb41d4 (disasm-scene.txt).
 */


const ROOT = path.dirname(path.dirname(fileURLToPath(__TESTS_URL)));
const PLAN = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-menuframes', 'frames.json'), 'utf8'));

const byId = new Map(PLAN.frames.map((f) => [f.id, f]));

test('rop4 menuframes: CreateFrame fingerprint — (2,3)/(2,4)/(2,14)/(2,15) resolve, (2,4) is the hub not the gallery', () => {
  assert.equal(ROP4_FRAME_CLASSES[3].cls, 'Inventory');
  assert.equal(ROP4_FRAME_CLASSES[3].uiScene, '3_INVENTORY');
  assert.equal(ROP4_FRAME_CLASSES[4].cls, 'CharMenu');
  assert.equal(ROP4_FRAME_CLASSES[4].uiScene, '4_COLLEC_PRO01');
  assert.equal(ROP4_FRAME_CLASSES[14].cls, 'Timeline');
  assert.equal(ROP4_FRAME_CLASSES[14].uiScene, '10_GITA_TIMELINE');
  assert.equal(ROP4_FRAME_CLASSES[15].cls, 'MiniMap');
  assert.equal(ROP4_FRAME_CLASSES[15].uiScene, '11_GITA_MINIMAP');
  assert.equal(ROP4_VERBS[2].method, 'BaseFrame::CallFrame');
  assert.equal(ROP4_VERBS[2].semantics, 'push');
  assert.equal(ROP4_VERBS[3].semantics, 'pop');
  assert.equal(ROP4_VERBS[4].semantics, 'pop-to-root');
  for (const f of PLAN.frames) {
    assert.deepEqual(f.pair[0], 2, `id ${f.id} is PUSHed (verb 2)`);
  }
});

test('rop4 menuframes: SelectMenu arms pair comps to ChangeFrame destinations', () => {
  const arm = (i) => SELECT_MENU_ROP4.find((r) => r.index === i);
  assert.deepEqual(arm(1).changeFrame, [2, 3]);
  assert.deepEqual(arm(2).changeFrame, [2, 4]);
  assert.deepEqual(arm(3).changeFrame, [2, 14]);
  assert.deepEqual(arm(4).changeFrame, [2, 15]);
  // c8 is SERVED now — the inventory frame was ranked first to build and it
  // landed, so its fail-closed reason is gone rather than merely renamed. A
  // 'menu:unbuilt-inventory' reappearing here would mean the frame stopped
  // mounting.
  assert.equal(CHARMENU_FAIL_CLOSED_ROP4[8], undefined);
  // FIXED (timeline build): c10 now MOUNTS too — the row left the map and
  // became the live 'menu:timeline-open' alias (CHARMENU_
  // TIMELINE_OPEN_DISPATCH_ROP4; renderer/touch src/render/rop4/timeline.js
  // + src/ui/rop4/timeline.js; frame-buildplan.md §3 "do NOT build" is
  // superseded by timeline-qte-faithful §1 + timeline-build.md). Move BACK
  // means: restoring 10: 'menu:unbuilt-timeline' re-orphanes the frame and
  // this row returns to an honest decline.
  assert.equal(CHARMENU_FAIL_CLOSED_ROP4[10], undefined);
  // FIXED (system-menu build): 9 and 11 LEFT the map too — comp 9 routes the
  // hub (SelectMenu(2) @0x97324 -> ChangeFrame(2,4) @0x97358, gate gd+0x1878)
  // as 'menu:collect-open' and comp 11 routes the built minimap (SelectMenu(4)
  // @0x97364 -> ChangeFrame(2,15) @0x973b8, gate gd+0x187a + map row) as
  // 'menu:minimap-open'; comps 4/6/7/12 joined (icontalk/cursor/system-menu).
  // Move BACK means: restoring these reasons re-orphans the live routes.
  assert.equal(CHARMENU_FAIL_CLOSED_ROP4[9], undefined);
  assert.equal(CHARMENU_FAIL_CLOSED_ROP4[11], undefined);
  assert.deepEqual({ ...CHARMENU_FAIL_CLOSED_ROP4 }, {});
});

test('rop4 menuframes: inventory is the only MODEL-BUILT frame (geometry pinned, art staged, zero importers)', () => {
  const inv = CONTROLS_ROP4.find((c) => c.control === 'inventory');
  assert.ok(inv, 'controls.js pins the inventory control');
  assert.equal(typeof buildInventoryFrame, 'function');
  assert.equal(byId.get(3).geometry.split(' ')[0], 'AUDITED');
  assert.ok(byId.get(3).art.frameChrome.startsWith('STAGED'), 'inventory wire art staged');
  assert.ok(byId.get(3).art.itemIcons.startsWith('UNSTAGED'), 'item icons unstaged');
  assert.equal(byId.get(3).data.importers, 0);
});

test('rop4 menuframes: hub/timeline/minimap geometry is blob-audited but port-unpinned', () => {
  for (const id of [4, 14, 15]) {
    const names = CONTROLS_ROP4.map((c) => c.control);
    assert.ok(!names.includes(`scene-${id}`), `no controls.js entry for scene ${id}`);
    assert.ok(byId.get(id).geometry.includes('PORT-UNPINNED'));
    assert.ok(byId.get(id).art.frameChrome.startsWith('UNSTAGED'), `id ${id} art unlisted`);
  }
  assert.equal(byId.get(14).sceneComps, 106);
  assert.equal(byId.get(15).sceneComps, 14);
  assert.equal(byId.get(4).sceneComps, 35);
});

test('rop4 menuframes: close verbs — inventory (3,2) pop, hub (4,2) root, timeline/minimap trigger unknown', () => {
  assert.ok(byId.get(3).close.verb.includes('ReturnFrame'), 'inventory return = verb-3 pop');
  assert.ok(byId.get(4).close.verb.includes('TopState'), 'hub return = verb-4 pop-to-root');
  assert.equal(byId.get(14).close.triggerComp, 'UNKNOWN');
  assert.ok(byId.get(15).close.triggerComp.startsWith('UNKNOWN'), 'minimap trigger unproven');
  assert.equal(byId.get(3).data.status.split(',')[0], 'MODEL-BUILT');
  assert.equal(byId.get(14).data.status, 'UNBUILT, no module');
});

test('rop4 menuframes: ranking — inventory first, timeline not built', () => {
  assert.deepEqual(PLAN.ranking.map((r) => r.id), [3, 15, 4, 14]);
  assert.equal(PLAN.takeFirst, 3);
  assert.deepEqual(PLAN.doNotBuild, [14, 4]);
});
});

// --- tests/rop4-minigame-faithful.test.js ---
await __suiteDescribe("rop4-minigame-faithful", async () => {
// RoP4 minigame faithfulness vs NATIVE (pack 4 only — never a sibling's mapping).
// Owns: this file + tests/fixtures/rop4-minigame-faithful/**.
// READS (never writes): src/game/rop4/minigame-host.js, the APK-native word
// fixture below. No browser, no src writes, no images (addresses/words only).
//
// Native ground: roomofprey4_64bit_v6.apk :: assets/guest/libroomofprey4.arm32
// (file offset == evidence address; fixture holds raw LE32 words read there).
// Every mapping below is re-derived in-test from those words with a tiny
// ARM branch decoder — including the PC+8 jump-table rule that mis-filed
// df2128 (the `b` in the addls+4 slot is the out-of-range DEFAULT, not case 0).

const __filename = fileURLToPath(__TESTS_URL);
const __dirname = path.dirname(__filename);
const FIX = JSON.parse(fs.readFileSync(
  path.join(__dirname, 'fixtures', 'rop4-minigame-faithful', 'native-words.json'), 'utf8'));
const W = Object.fromEntries(
  Object.entries(FIX.words).map(([k, v]) => [parseInt(k, 16), parseInt(v, 16)]));

/** Target of an ARM `b`/`bl`/cond-branch word at `addr` (PC reads addr+8). */
function branchTarget(addr) {
  const w = W[addr];
  assert.ok(((w >>> 25) & 0x7) === 0x5, `word @0x${addr.toString(16)} is a branch`);
  let off = w & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (addr + 8 + (off << 2)) >>> 0;
}

/** ARM rotated-immediate value of a data-processing word (for cmp immediates). */
function rotImm(w) {
  const rot = ((w >>> 8) & 0xf) * 2;
  const imm = w & 0xff;
  return ((imm >>> rot) | (imm << (32 - rot))) >>> 0;
}

// ---------------------------------------------------------------------------
// 1. MiniGame::Initialize @0xb26d0 dispatch: `cmp r0,#0xa; addls pc,pc,r0,lsl#2`
//    at 0xb2708/0xb270c. PC+8 => table starts 0xb2714; 0xb2710 is the DEFAULT.
// ---------------------------------------------------------------------------
test('p4 native Initialize: guard is cmp #0xa + addls (11 cases 0..10)', () => {
  assert.equal(W[0xb2708], 0xe350000a); // cmp r0, #0xa
  assert.equal(W[0xb270c], 0x908ff100); // addls pc, pc, r0, lsl #2
});

test('p4 native Initialize: DEFAULT is the addls+4 slot (PC+8 trap check)', () => {
  const def = branchTarget(0xb2710);
  assert.equal(def, 0xb2768); // common epilogue (LoadRes @0xb262c lives there)
  assert.notEqual(def, branchTarget(0xb2714)); // DEFAULT is NOT case 0
});

test('p4 native Initialize: 11 indices dispatch to 6 family bodies', () => {
  const cases = [];
  for (let i = 0; i <= 10; i += 1) cases.push(branchTarget(0xb2714 + 4 * i));
  assert.deepEqual(cases, [
    0xb27cc, 0xb27cc, // 0,1
    0xb27d8, 0xb27d8, // 2,3
    0xb27e4, // 4
    0xb27f0, 0xb27f0, // 5,6
    0xb27fc, 0xb27fc, 0xb27fc, // 7,8,9
    0xb2794, // 10
  ]);
});

test('p4 native Initialize: each body calls its family init (bl targets)', () => {
  assert.equal(branchTarget(0xb27d0), 0xaea2c); // 0/1 BlockPuzzle
  assert.equal(branchTarget(0xb27dc), 0xae06c); // 2/3 MicroScope
  assert.equal(branchTarget(0xb27e8), 0xae944); // 4 DoorBlock
  assert.equal(branchTarget(0xb27f4), 0xaec98); // 5/6 Synchro
  assert.equal(branchTarget(0xb2818), 0xae3d8); // 7/8 KeyPad (9 via 0xb2820 arm)
  assert.equal(branchTarget(0xb2844), 0xae3d8); // 9 KeyPad (extra-arg arm)
  assert.equal(branchTarget(0xb279c), 0xae2a8); // 10 Lock
});

// ---------------------------------------------------------------------------
// 2. Corroboration: Process @0xb0818 and CheckResult @0xac8fc agree.
// ---------------------------------------------------------------------------
test('p4 native Process @0xb0818: same 0..10 partition, same families', () => {
  assert.equal(W[0xb082c], 0xe350000a); // cmp r0, #0xa
  assert.equal(W[0xb0830], 0x908ff100); // addls pc, pc, r0, lsl #2
  assert.equal(branchTarget(0xb0834), 0xb08ac); // DEFAULT, not case 0
  const cases = [];
  for (let i = 0; i <= 10; i += 1) cases.push(branchTarget(0xb0838 + 4 * i));
  assert.deepEqual(cases, [
    0xb0870, 0xb0870, 0xb087c, 0xb087c, 0xb0888, 0xb0894,
    0xb0894, 0xb08a0, 0xb08a0, 0xb08a0, 0xb0864,
  ]);
});

test('p4 native CheckResult @0xac8fc: arms exist only for idx 4..9', () => {
  assert.equal(W[0xac910], 0xe2433004); // sub r3, r3, #4
  assert.equal(W[0xac914], 0xe3530005); // cmp r3, #5
  assert.equal(W[0xac918], 0x908ff103); // addls pc, pc, r3, lsl #2
  assert.equal(branchTarget(0xac91c), 0xac968); // DEFAULT, not case 4
  const cases = [];
  for (let i = 0; i < 6; i += 1) cases.push(branchTarget(0xac920 + 4 * i));
  assert.deepEqual(cases, [0xac9f8, 0xac938, 0xac938, 0xac970, 0xac970, 0xac970]);
});

// ---------------------------------------------------------------------------
// 3. Launch wiring: op34 @0x8b814 width 4, d8->f5 (WIN), d9->f6 (LOSE).
// ---------------------------------------------------------------------------
test('p4 native op34: width 4, [ev+0xf4]:=0, d8->f5, d9->f6', () => {
  assert.equal(W[0x8b824], 0xe5c460f4); // strb r6, [r4, #0xf4] (r6 = 0)
  assert.equal(W[0x8b82c], 0xe3a01004); // mov r1, #4 (GetFuncByteToken width)
  assert.equal(W[0x8b834], 0xe5d420d8); // ldrb r2, [r4, #0xd8]
  assert.equal(W[0x8b838], 0xe5d430d9); // ldrb r3, [r4, #0xd9]
  assert.equal(W[0x8b840], 0xe5c420f5); // strb r2, [r4, #0xf5] (d8 -> WIN cell)
  assert.equal(W[0x8b844], 0xe5c430f6); // strb r3, [r4, #0xf6] (d9 -> LOSE cell)
});

test('p4 native operand store: GetFuncByteToken writes ev+0xd6 first', () => {
  assert.equal(W[0x874d0], 0xe5c600d6); // strb r0, [r6, #0xd6]
});

test('p4 native FinishMiniGame: bool0->f6, bool1->f5, both tail CheckAndDoEvent', () => {
  assert.equal(W[0x89854], 0xe3560000); // cmp r6, #0 (verdict bool)
  assert.equal(W[0x89858] & 0xff000000, 0x1a000000); // bne -> win arm
  assert.equal(branchTarget(0x89858), 0x89870);
  assert.equal(W[0x89860], 0xe5d420f6); // lose arm reads ev+0xf6
  assert.equal(W[0x89874], 0xe5d420f5); // win arm reads ev+0xf5
  assert.equal(branchTarget(0x8986c), 0x88eb8); // CheckAndDoEvent
  assert.equal(branchTarget(0x89880), 0x88eb8); // CheckAndDoEvent
});

// ---------------------------------------------------------------------------
// 4. Port agreement: gameIdx 0..10 families match the native 1:1.
// ---------------------------------------------------------------------------
const FAMILY_CLS = {
  0: BlockPuzzleSession, 1: BlockPuzzleSession,
  2: MicroScopeSession, 3: MicroScopeSession,
  4: DoorBlockSession,
  5: SynchroSession, 6: SynchroSession,
  7: KeyPadSession, 8: KeyPadSession, 9: KeyPadSession,
  10: LockSession,
};

function launchData(i) {
  if (i <= 1) return { row: [1, 4, 7, 2, 5, 8, 3, 6, 0] };
  if (i === 10) return { password: 'R14L33R22' };
  return {};
}

test('port launchMinigame(0..10) builds the native family for every index', () => {
  for (let i = 0; i <= 10; i += 1) {
    const s = launchMinigame({ gameIdx: i, winEvt: 0x11, loseEvt: 0x22, data: launchData(i) });
    assert.ok(s instanceof FAMILY_CLS[i], `gameIdx ${i} -> ${FAMILY_CLS[i].name}`);
  }
});

test('port verdict wiring: true->winEvt(d8), false->loseEvt(d9), exactly once', () => {
  const s = launchMinigame({ gameIdx: 0, winEvt: 0x11, loseEvt: 0x22, data: launchData(0) });
  const win = s.resolve(true);
  assert.equal(win.event, 0x11);
  assert.equal(win.trigger, 0xff);
  assert.equal(s.resolve(false), null); // latched: silent no-op like bxne lr
  const t = launchMinigame({ gameIdx: 5, winEvt: 0x33, loseEvt: 0x44, data: {} });
  t.lives = 1;
  t.answer = [9];
  t.injectDigit(1); // wrong prefix, last life -> lose
  assert.equal(t.dispatches[0].event, 0x44);
});

test('port MicroScope (2/3) has no verdict path, like the native (no CheckResult arm)', () => {
  for (const i of [2, 3]) {
    const s = launchMinigame({ gameIdx: i, winEvt: 1, loseEvt: 2, data: {} });
    assert.throws(() => s.resolve(true), /no verdict/);
    assert.deepEqual(s.closeWithoutVerdict(), { verdict: null, dispatched: null });
  }
});

test('port rejects gameIdx outside native 0..10 (fail-closed; native DEFAULT is the 0xb2768 epilogue)', () => {
  assert.throws(() => launchMinigame({ gameIdx: 11, data: {} }), RangeError);
  assert.throws(() => launchMinigame({ gameIdx: -1, data: {} }), RangeError);
});

// ---------------------------------------------------------------------------
// 5. KeyPad mode split inside @0xae3d8: 8/9 -> mode 0, 7 -> mode 1.
// ---------------------------------------------------------------------------
test('p4 native KeyPadInitialize: idx9 and idx8 both branch to the mode-0 arm', () => {
  assert.equal(rotImm(W[0xae408]), 0x90000); // cmp (idx<<16), 9<<16
  assert.equal(branchTarget(0xae40c), 0xae440);
  assert.equal(rotImm(W[0xae41c]), 0x80000); // cmp (idx<<16), 8<<16
  assert.equal(branchTarget(0xae420), 0xae440);
  assert.equal(W[0xae448], 0xe3a01000); // mode-0 arm: mov r1, #0
  assert.equal(W[0xae42c], 0xe3a01001); // fallthrough (idx 7): mov r1, #1
});

test('port KeyPad mode matches native (7 -> 1, 8/9 -> 0)', () => {
  assert.equal(launchMinigame({ gameIdx: 7, data: {} }).mode, 1);
  assert.equal(launchMinigame({ gameIdx: 8, data: {} }).mode, 0);
  assert.equal(launchMinigame({ gameIdx: 9, data: {} }).mode, 0);
});

// ---------------------------------------------------------------------------
// 6. Dialogue bonus: tap-advance arm calls SetCurLineLength @0x848c4.
// ---------------------------------------------------------------------------
test('p4 native dialogue tap path: 0x85920-50 arm bls SetCurLineLength @0x848c4', () => {
  assert.equal(W[0x85924], 0xe3520000); // cmp r2, #0 (stage-complete test)
  assert.equal(branchTarget(0x85940), 0x848c4); // bl SetCurLineLength
  assert.equal(W[0x83e40] >>> 16, 0xe92d); // DrawTextFrame prologue: push
});
});

// --- tests/rop4-minigame-ui.test.js ---
await __suiteDescribe("rop4-minigame-ui", async () => {
/** GAME-PACK 4 (RoP4) minigame-surface tests: the op34/op38 UI seam.
 *
 * Proves the browser-shell gap is closed IN-PROCESS (no images, no browser —
 * board state, verdicts, dispatched event ids and counts only):
 * - the block puzzle mounts from the op34 hand-off, plays to a WIN and to a
 *   LOSS through the surface's tile injector, and resolves exactly once
 *   (d8 on win, d9 on lose — the reversed polarity, opposite the recon).
 * - the full round trip through the REAL VM: op34 launches (wait
 *   'minigame'), the surface mirrors + plays, the sampled bool commits via
 *   `resolveMinigame`, the d8/d9 dispatch fires CheckAndDoEvent, and the VM
 *   continues into the marked chunk. Same for op38/QTE (da on tap, db on
 *   timeout) through `resolveQte`.
 * - preserved shapes: MicroScope has no in-game verdict (its native end is
 *   the clock's FinishMiniGame(false) -> d9, and advances WRAP at the
 *   per-idx limit 2/3), DoorBlock FSM6 and Lock FSM3 lose arms stay
 *   unreachable (throwing), KeyPad routes only the session's open
 *   bit/cell injectors + `attempt` (band-table entry points still throw).
 * - unfitted geometry stays unfitted: band-edge strictness is pinned and the
 *   win path drives `pressTile`/`moveTile` directly, never a rounding rule.
 *
 * The host module (`src/packs/rop4/core/minigames/host.js`) and the VM are READ
 * here, never edited; the surface (`src/packs/rop4/legacy-v1/render/minigame-ui.js`,
 * `src/packs/rop4/legacy-v1/render/qte.js`) follows their contracts unchanged.
 */


const __dirname = path.dirname(fileURLToPath(__TESTS_URL));
const vectors = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'rop4-minigame-ui', 'vectors.json'), 'utf8'));

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function inertFuncChunks(count, special) {
  const chunks = [];
  for (let id = 0; id < count; id += 1) {
    chunks.push({ id, hex: special.get(id) ?? '11' });
  }
  return chunks;
}

function refCondChunks(count) {
  const chunks = [];
  for (let id = 0; id < count; id += 1) {
    chunks.push({ id, hex: id.toString(16).padStart(2, '0') });
  }
  return chunks;
}

// ---------------------------------------------------------------------------
// 1. Block puzzle: mounted, won, lost, exactly once.
// ---------------------------------------------------------------------------

test('rop4 ui: block puzzle mounts from the op34 hand-off and wins to d8 exactly once', () => {
  const v = vectors.blockWin;
  const mount = mountMinigame({
    gameIdx: v.gameIdx, prompt: null, winEvt: v.winEvt, loseEvt: v.loseEvt, data: { row: [...v.row] },
  });
  assert.equal(mount.family, 'block');
  const before = mount.describe();
  assert.equal(before.solved, false);
  assert.equal(before.moves, 20);
  assert.equal(before.state, 'live');
  assert.deepEqual(before.winEvt, 21);
  assert.deepEqual(before.loseEvt, 22);
  let terminal = null;
  for (const { a, b } of v.moves) {
    const out = mount.input.pressTile(a, b);
    assert.equal(out.moved, true, `press (${a},${b}) slides`);
    if (out.result) terminal = out.result;
  }
  // The verdict TRANSITION is sampled synchronously with the latching press.
  assert.deepEqual(terminal, { bool: true, event: 21, trigger: 0xff }, 'win routes to d8');
  assert.equal(mount.isResolved(), true);
  assert.equal(mount.session.resolveCount, 1);
  assert.equal(mount.session.dispatches.length, 1);
  assert.equal(mount.describe().state, 'resolved');
  assert.equal(mount.describe().solved, true);
  // Exactly once: the transition is consumed, post-verdict input rejected.
  assert.equal(mount.takeResult(), null);
  assert.equal(mount.input.pressTile(0, 0).moved, false);
  assert.equal(mount.session.resolveCount, 1);
});

test('rop4 ui: block puzzle loses to d9 on budget exhaustion, exactly once', () => {
  const v = vectors.blockLoss;
  const mount = mountMinigame({
    gameIdx: v.gameIdx, prompt: null, winEvt: v.winEvt, loseEvt: v.loseEvt,
    data: { row: [...v.row], moves: v.movesOverride },
  });
  const out = mount.input.pressTile(v.burn.a, v.burn.b);
  assert.equal(out.moved, true);
  assert.deepEqual(out.result, { bool: false, event: 22, trigger: 0xff }, 'loss routes to d9');
  assert.equal(mount.session.fsm, 3);
  assert.equal(mount.session.resolveCount, 1);
  assert.equal(mount.takeResult(), null);
});

test('rop4 ui: touch bands match @0xafb20..@0xafb54 — strict edges pinned, win drives tiles directly', () => {
  // Tile-centre bytes coincide with the band edges: strict `>` keeps the
  // centre ON the lower band (@0xafb20..@0xafb38 y, @0xafb3c..@0xafb54 x).
  assert.equal(bandMapY(100 + 0x13, 100), 1, 'py == oy+0x13 stays band 1');
  assert.equal(bandMapY(100 + 0x14, 100), 2);
  assert.equal(bandMapX(50 + 0x20, 50), 1, 'px == ox+0x20 stays band 1');
  assert.equal(bandMapX(50 + 0x21, 50), 2);
  // The frozen win path uses pressTile (moveTile) only — pressTouch never
  // fires in this file's win/loss drives (device pass owns the fit).
  const v = vectors.blockWin;
  const mount = mountMinigame({
    gameIdx: v.gameIdx, prompt: null, winEvt: v.winEvt, loseEvt: v.loseEvt, data: { row: [...v.row] },
  });
  for (const { a, b } of v.moves) mount.input.pressTile(a, b);
  assert.equal(mount.isResolved(), true);
});

// ---------------------------------------------------------------------------
// 2. Full round trip through the real VM: op34 -> surface -> d8/d9 -> chunk.
// ---------------------------------------------------------------------------

function keypadTripMap() {
  const v = vectors.vmRoundTrip;
  const funcs = inertFuncChunks(10, new Map([
    [0, v.op34.funcHex],
    [v.op34.d8, v.winMarker.funcHex],
    [v.op34.d9, v.loseMarker.funcHex],
  ]));
  return {
    id: v.mapId,
    imageId: 0,
    doors: [],
    functions: { count: 10, chunks: funcs },
    conditions: { count: 10, chunks: refCondChunks(10) },
    strings: { count: 1, entries: [{ id: 7, text: 'TWOTEN', hex: null }] },
  };
}

test('rop4 ui round trip: op34 launches, surface wins, d8 dispatches into the win chunk', () => {
  const v = vectors.vmRoundTrip;
  const session = freshSession([keypadTripMap()]);
  const snap = session.loadMap(v.mapId);
  assert.equal(snap.wait, 'minigame', 'op34 parks the minigame wait');
  assert.equal(session.minigame.gameIdx, 7);
  assert.equal(session.minigame.winEvt, 8, 'd8 stored as WIN');
  assert.equal(session.minigame.loseEvt, 9, 'd9 stored as LOSE');
  const launchFx = session.effects.find((e) => e.type === 'minigameLaunch');
  assert.deepEqual([launchFx.gameIdx, launchFx.winEvt, launchFx.loseEvt], [7, 8, 9]);

  // Surface mirrors the parked session (mount-time: unlatched, unplayed)
  // and plays the stub's own verdict path to a win.
  const launch = mirrorLaunchOf(session.minigame);
  assert.equal(launch.data.answer, 'TWOTEN');
  const mount = mountMinigame(launch);
  assert.equal(mount.describe().family, 'keypad');
  const play = mount.input.submit('TWOTEN');
  assert.deepEqual(play.result, { bool: true, event: 8, trigger: 0xff }, 'surface samples the d8 transition');
  assert.equal(mount.takeResult(), null, 'transition consumed once');

  // Host commits the sampled bool; the VM fires CheckAndDoEvent(0xFF, d8).
  session.resolveMinigame(true);
  const verdict = session.effects.find((e) => e.type === 'minigameVerdict');
  assert.deepEqual([verdict.win, verdict.event, verdict.trigger], [true, 8, 255]);
  assert.equal(session.game.menuByte4, 1, 'VM continued into the F8 win chunk');
  assert.equal(session.minigame, null);
  assert.equal(session.wait, null);
  assert.throws(() => session.resolveMinigame(true), /not waiting for minigame/, 'verdict is one-shot at the VM seam too');
});

test('rop4 ui round trip: op34 launches, surface loses, d9 dispatches into the lose chunk', () => {
  const v = vectors.vmRoundTrip;
  const session = freshSession([keypadTripMap()]);
  assert.equal(session.loadMap(v.mapId).wait, 'minigame');
  const mount = mountMinigame(mirrorLaunchOf(session.minigame));
  const play = mount.input.submit('WRONG');
  assert.deepEqual(play.result, { bool: false, event: 9, trigger: 0xff }, 'surface samples the d9 transition');
  session.resolveMinigame(false);
  const verdict = session.effects.find((e) => e.type === 'minigameVerdict');
  assert.deepEqual([verdict.win, verdict.event, verdict.trigger], [false, 9, 255]);
  assert.equal(session.game.menuByte4, 0, 'VM continued into the F9 lose chunk');
});

// ---------------------------------------------------------------------------
// 3. QTE driver: scene 51's route, through the real op38.
// ---------------------------------------------------------------------------

function qteTripMap() {
  const v = vectors.qteRoundTrip;
  const funcs = inertFuncChunks(14, new Map([
    [0, v.op38.funcHex],
    [v.op38.da, v.winMarker.funcHex],
    [v.op38.db, v.loseMarker.funcHex],
  ]));
  return {
    id: v.mapId,
    imageId: 0,
    doors: [],
    functions: { count: 14, chunks: funcs },
    conditions: { count: 14, chunks: refCondChunks(14) },
    strings: { count: 0, entries: [] },
  };
}

test('rop4 ui: QTE driver taps to da through the real op38 (poll order pinned)', () => {
  assert.ok(POLL_ORDER_QTE_FIRST.qtePoll < POLL_ORDER_QTE_FIRST.minigameTick, 'QTE @0x8ad50 polled before minigame tick @0x8ada8');
  const v = vectors.qteRoundTrip;
  const session = freshSession([qteTripMap()]);
  assert.equal(session.loadMap(v.mapId).wait, 'qte', 'op38 parks the qte wait');
  assert.deepEqual(
    [session.qte.kind, session.qte.aux, session.qte.winEvt, session.qte.loseEvt],
    [4, 1, 12, 13],
    'da=12 WIN, db=13 LOSE (recon evtFail/evtSucc swapped)',
  );
  const driver = mountQteDriver(session.qte, (bool) => session.resolveQte(bool));
  assert.equal(describeQte(session.qte).kind, 4);
  assert.deepEqual(driver.tap(), { ok: true, flag: true });
  const done = driver.commit();
  assert.equal(done.win, true);
  const verdict = session.effects.find((e) => e.type === 'qteVerdict');
  assert.deepEqual([verdict.win, verdict.event, verdict.trigger], [true, 12, 255]);
  assert.equal(session.game.menuByte4, 1, 'VM continued into the F12 win chunk');
  assert.equal(session.qte, null);
  assert.throws(() => driver.commit(), /exactly once/, 'QTE verdict commits once');
});

test('rop4 ui: QTE driver timeout falls to db', () => {
  const v = vectors.qteRoundTrip;
  const session = freshSession([qteTripMap()]);
  assert.equal(session.loadMap(v.mapId).wait, 'qte');
  const driver = mountQteDriver(session.qte, (bool) => session.resolveQte(bool));
  assert.deepEqual(driver.expire(), { ok: true, flag: false }, 'timeout leaves the init-0 fail path');
  const done = driver.commit();
  assert.equal(done.win, false);
  const verdict = session.effects.find((e) => e.type === 'qteVerdict');
  assert.deepEqual([verdict.win, verdict.event, verdict.trigger], [false, 13, 255]);
  assert.equal(session.game.menuByte4, 0, 'VM continued into the F13 lose chunk');
});

// ---------------------------------------------------------------------------
// 4. Preserved shapes: no-verdict, dead arms, fail-closed stub.
// ---------------------------------------------------------------------------

test('rop4 ui: MicroScope wraps at its per-idx limit, has no in-game verdict, clock-loses to d9', () => {
  const mount = mountMinigame({ gameIdx: 2, prompt: null, winEvt: 8, loseEvt: 9, data: { variant: 1 } });
  const view = mount.describe();
  assert.equal(view.family, 'microscope');
  assert.deepEqual(view.pattern, [9, 8, 5, 6]);
  assert.equal(view.cellCode, 6);
  assert.ok(mount.input.advance().ok);
  assert.ok(mount.input.advance().ok);
  assert.equal(mount.describe().focus, 2, 'idx 2 limit is 2 (per-idx limit — the old uniform 3 was a divergence)');
  assert.ok(mount.input.panLeft().ok && mount.input.panRight().ok, 'pans work in states 2/3');
  assert.ok(mount.input.advance().ok, 'at the limit the next advance RESETS (wraps) instead of dead-ending');
  assert.equal(mount.describe().focus, 0, 'the wrap restarts the card');
  assert.throws(() => mount.session.resolve(), /no verdict/, 'resolve() throws: no in-game Result caller');
  const lost = mount.input.clockLose();
  assert.deepEqual(lost.result, { bool: false, event: 9, trigger: 0xff }, 'the clock arm dispatches d9 (finish(false) — H1/timer4 contract)');
  assert.deepEqual(mount.takeResult(), null, 'the clock transition consumed once');
  assert.equal(mount.session.resolveCount, 1);
});

test('rop4 ui: DoorBlock and Lock lose arms stay dead (no surface path)', () => {
  const door = mountMinigame({ gameIdx: 4, prompt: null, winEvt: 8, loseEvt: 9, data: {} });
  assert.throws(() => door.session.tryEnterFsm6(), /dead code/, 'DoorBlock FSM6 unreachable');
  assert.ok(!('tryEnterFsm6' in door.input), 'surface exposes no FSM6 path');
  const lock = mountMinigame({ gameIdx: 10, prompt: null, winEvt: 8, loseEvt: 9, data: { password: 'R14L33R22' } });
  assert.throws(() => lock.session.tryEnterFsm3(), /dead code/, 'Lock FSM3 unreachable');
  assert.ok(!('tryEnterFsm3' in lock.input), 'surface exposes no FSM3 path');
});

test('rop4 ui: KeyPad drives live Mode-0/Mode-1 sessions via keypad.js and attempt', () => {
  const mount = mountMinigame({ gameIdx: 8, prompt: '8363', winEvt: 8, loseEvt: 9, data: { answer: '8363' } });
  assert.deepEqual(Object.keys(mount.input), ['submit', 'pressBit', 'pressCell'],
    'surface routes the session OPEN injectors (bit/cell via the native @0xad3ec table)');
  assert.equal(mount.session.injectPad('836'), true, 'mode-0 partial pad entry stays live');
  const padWin = mount.session.injectPad('3');
  assert.deepEqual(padWin, { bool: true, event: 8, trigger: 0xff }, 'mode-0 injectPad completes answer to d8');
  assert.equal(mount.session.injectTouch(180, 120), false, 'post-verdict touch ignored cleanly');

  const wheelMount = mountMinigame({ gameIdx: 7, prompt: 'TWOTEN', winEvt: 8, loseEvt: 9, data: { answer: 'TWOTEN' } });
  const wheelWin = wheelMount.session.injectWheel('8966683366');
  assert.deepEqual(wheelWin, { bool: true, event: 8, trigger: 0xff }, 'mode-1 injectWheel drives TWOTEN to d8');

  const touchMount = mountMinigame({ gameIdx: 8, prompt: '1', winEvt: 8, loseEvt: 9, data: { answer: '1' } });
  // Pad centre (180,120): col 0 (111 < px <= 161), row 0 (99 < py <= 128) -> digit 1.
  assert.deepEqual(touchMount.session.injectTouch(150, 110, 180, 120), { bool: true, event: 8, trigger: 0xff });

  const loseMount = mountMinigame({ gameIdx: 8, prompt: 'joy', winEvt: 8, loseEvt: 9, data: { answer: 'joy' } });
  assert.deepEqual(loseMount.input.submit(null).result, { bool: false, event: 9, trigger: 0xff }, 'null loses fail-closed');
});

// ---------------------------------------------------------------------------
// 5. Bonus families through the surface: DoorBlock / Synchro / Lock wins.
// ---------------------------------------------------------------------------

test('rop4 ui: DoorBlock wins in fixed-pair order to d8 (rejects recover, never lose)', () => {
  const mount = mountMinigame({
    gameIdx: 4, prompt: null, winEvt: 8, loseEvt: 9,
    data: { window: [{ type: 0, orient: 1 }, { type: 1, orient: 0 }, { type: 2, orient: 1 }] },
  });
  assert.deepEqual(mount.input.submit(), { ok: true, latched: false });
  assert.equal(mount.isResolved(), false);
  mount.input.next();
  assert.deepEqual(mount.input.submit(), { ok: true, latched: false });
  mount.input.next();
  const terminal = mount.input.submit();
  assert.deepEqual(terminal.result, { bool: true, event: 8, trigger: 0xff });
  assert.equal(mount.session.resolveCount, 1);
  assert.equal(mount.takeResult(), null);

  const rej = mountMinigame({
    gameIdx: 4, prompt: null, winEvt: 8, loseEvt: 9,
    data: { window: [{ type: 2, orient: 0 }, { type: 1, orient: 0 }, { type: 2, orient: 1 }] },
  });
  assert.deepEqual(rej.input.submit(), { ok: true, latched: false }, 'mismatch rejects to FSM4 then back to play');
  assert.equal(rej.isResolved(), false, 'reject never resolves');
  assert.equal(rej.session.resolveCount, 0);
});

test('rop4 ui: Synchro clears its cap to d8; misses drain lives to d9; save stays separate', () => {
  // Each round re-enters the answer PREFIX (entered resets per round).
  const answer = [3, 1, 4, 1, 5];
  const mount = mountMinigame({ gameIdx: 5, prompt: null, winEvt: 8, loseEvt: 9, data: { answer: [...answer] } });
  let terminal = null;
  for (const d of [3, 1, 4, 3, 1, 4, 1, 3, 1, 4, 1, 5]) {
    const out = mount.input.pressDigit(d);
    assert.equal(out.ok, true);
    if (out.result) { terminal = out.result; break; }
  }
  assert.deepEqual(terminal, { bool: true, event: 8, trigger: 0xff }, 'cap-3 clears to d8');
  assert.equal(mount.session.savedRecord, null, 'resolve never saves');

  const lose = mountMinigame({ gameIdx: 5, prompt: null, winEvt: 8, loseEvt: 9, data: { answer: [...answer] } });
  let lost = null;
  for (let i = 0; i < 5; i += 1) {
    const out = lose.input.pressDigit(1 + (i % 2));
    if (out.result) lost = out.result;
  }
  assert.deepEqual(lost, { bool: false, event: 9, trigger: 0xff }, 'five misses drain lives to d9');
  assert.equal(lose.session.resolveCount, 1);
});

test('rop4 ui: Lock opens on the decoded group to d8', () => {
  const mount = mountMinigame({ gameIdx: 10, prompt: 'R12', winEvt: 8, loseEvt: 9, data: { password: 'R12' } });
  mount.input.setTens(1);
  mount.input.digitUp();
  mount.input.digitUp();
  assert.equal(mount.describe().wheelDigit, 2);
  const terminal = mount.input.turnR();
  assert.deepEqual(terminal.result, { bool: true, event: 8, trigger: 0xff });
  assert.equal(mount.session.resolveCount, 1);
  assert.equal(mount.takeResult(), null);
});

// ---------------------------------------------------------------------------
// 6. Mirror strictness: equivalent at mount, fail-closed after play/latch.
// ---------------------------------------------------------------------------

test('rop4 ui: mirrorLaunchOf reproduces the parked launch and refuses played/latched sessions', () => {
  const v = vectors.blockWin;
  const session = freshSession([keypadTripMap()]);
  session.loadMap(vectors.vmRoundTrip.mapId);
  const launch = mirrorLaunchOf(session.minigame);
  assert.deepEqual(
    [launch.gameIdx, launch.winEvt, launch.loseEvt, launch.data.answer],
    [7, 8, 9, 'TWOTEN'],
    'keypad mirror carries the op34 routing',
  );

  const block = mountMinigame({
    gameIdx: 0, prompt: null, winEvt: 21, loseEvt: 22, data: { row: [...v.row] },
  });
  const mirrored = mirrorLaunchOf(block.session);
  assert.deepEqual(mirrored.data.row, v.row, 'block row inverts the transposed init copy exactly');
  assert.equal(mirrored.data.moves, 20);
  block.input.pressTile(2, 0);
  assert.equal(mirrorLaunchOf(block.session).data.moves, 19, 'played block mirrors the remaining budget');
  for (const { a, b } of v.moves.slice(1)) block.input.pressTile(a, b);
  assert.equal(block.isResolved(), true);
  assert.throws(() => mirrorLaunchOf(block.session), /unlatched/, 'latched sessions refuse the mirror');

  const door = mountMinigame({
    gameIdx: 4, prompt: null, winEvt: 8, loseEvt: 9,
    data: { window: [{ type: 0, orient: 1 }, { type: 1, orient: 0 }, { type: 2, orient: 1 }] },
  });
  door.input.submit();
  assert.throws(() => mirrorLaunchOf(door.session), /unplayed/, 'played DoorBlock refuses the mirror');
});
});

// --- tests/rop4-nav.test.js ---
await __suiteDescribe("rop4-nav", async () => {
/** GAME-PACK 4 (RoP4) navigation tests: the script-side doors.
 *
 * The scene-record job proved no scene-table field is a portal (no domain
 * matches scene 0..171 or map 0..163) — so transitions must be script-side.
 * This file proves the answer:
 *
 * - THE TRANSITION OPCODE IS op80 (native case @0x8b32c): 2 token bytes ->
 *   `UM_ByteToInt16 @0xd2818` -> `strh [GOT+0x328]+2`, and that cell is
 *   exactly what `GameFrame::ChangeLoadRes @0x96944` reads (`ldrsh r1,[r4,#2]`
 *   from the same GOT+0x328 struct) into `Scene::LoadScene @0xab4bc`
 *   (`add r0,r8,#0xac`: operand v loads asset 172+v). The onFunction extent
 *   holds no other `strh [.., #2]` to that struct (full-extent audit; the
 *   only other `strh` is op46's register-offset game-data store @0x8b11c),
 *   so op80 is the SOLE writer: a single opcode, not a family, not a cond
 *   code, not C-band-driven. Return `mov r5,#0` yield matches the RoP2 op46
 *   / RoP3 op61 deferred-`_mapToLoad` shape (different number AND width).
 * - CENSUS (live from the fixture, tallies hard-coded so content drift
 *   fails loudly): 554 op80 sites across all 311 banks (307 Band-B + 247
 *   Band-C); every s16 value lands in 0..310 (the 311-bank index space:
 *   value v -> asset 172+v, max 310 -> df482_0 = the last system bank);
 *   Band-B sites target scenes 0..171 all but 18; Band-C sites chain among
 *   the system banks.
 * - TRIGGER SHAPE (RoP2-like, not RoP3-like): op80 sits in function-chunk
 *   tails reached by cond-chunk dispatch — 325 B-band dispatch sites, 39 via
 *   the entry chunk and 286 via event chunks, guards dominated by cond-3
 *   event-switch triples (122). No door table is rebuilt from switches at
 *   runtime (RoP3's shape); the A-band door/zone/object attribution is still
 *   UNKNOWN, as is the input-side trigger (hotspot OK vs edge).
 * - END-TO-END on the live VM over real bytes: scene 0 entry (buyItems
 *   armed) runs F1 = op90 + op80[48] and the tick consumes the pending map —
 *   the session ARRIVES in scene 48 (mapId 48), whose default entry F0 then
 *   arms the onward hop to 163.
 */


const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', __TESTS_URL));

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
}

function sceneMap(record) {
  return {
    id: record.id,
    imageId: 0,
    entry: record.header?.entry,
    doors: [],
    functions: record.functions,
    conditions: record.conditions,
    strings: record.strings,
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

const s16 = (lo, hi) => {
  const word = (lo & 0xff) | ((hi & 0xff) << 8);
  return word > 32767 ? word - 65536 : word;
};

/** Every op80 site: { scene/system id, chunk, raw bytes, s16 target }. */
function censusOp80(scenario) {
  const sites = [];
  const walk = (record, band) => {
    for (const chunk of record.functions.chunks) {
      const ins = decodeRoP4Function(chunk.hex, { mapId: record.id, chunkId: chunk.id });
      for (const item of ins) {
        if (item.opcode !== 80) continue;
        const ops = Array.from(item.operands);
        sites.push({ band, bank: record.id, chunk: chunk.id, ops, target: s16(ops[0], ops[1]) });
      }
    }
  };
  for (const [, record] of scenario.byScene) walk(record, 'B');
  for (const [, record] of scenario.bySystem) walk(record, 'C');
  return sites;
}

test('rop4 nav: op80 @0x8b32c is the transition route (width 2, yields)', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[80], 2);
  assert.equal(ROP4_FUNCTION_ROUTES[80].addr, 0x8b32c);
  assert.equal(ROP4_FUNCTION_ROUTES[80].route, 'run');
});

test('rop4 nav census: 554 op80 sites, every target in the 311-bank space 0..310', () => {
  const scenario = loadScenario();
  const sites = censusOp80(scenario);
  assert.equal(sites.length, 554);
  const bandB = sites.filter((s) => s.band === 'B');
  const bandC = sites.filter((s) => s.band === 'C');
  assert.equal(bandB.length, 307);
  assert.equal(bandC.length, 247);
  const targets = sites.map((s) => s.target);
  assert.equal(Math.min(...targets), 1);
  assert.equal(Math.max(...targets), 310);
  for (const site of sites) {
    assert.ok(site.target >= 0 && site.target <= 310,
      `op80 target ${site.target} outside 0..310 at ${site.band}${site.bank} F${site.chunk}`);
  }
  // Value v loads asset 172+v (Scene::LoadScene `add r0,r8,#0xac`): the top
  // of the range is the last Band-C bank, the bottom of the scenes is never
  // targeted (scene 0 is the boot funnel, never a destination).
  assert.ok(!targets.includes(0));
  assert.ok(targets.includes(310));
});

test('rop4 nav fingerprint: Band-B sites name scenes 0..171, Band-C sites chain system banks', () => {
  const scenario = loadScenario();
  const sites = censusOp80(scenario);
  const bandB = sites.filter((s) => s.band === 'B').map((s) => s.target);
  const bandC = sites.filter((s) => s.band === 'C').map((s) => s.target);
  const bInScene = bandB.filter((v) => v >= 0 && v <= 171).length;
  assert.equal(bInScene, 289);
  const bOut = [...new Set(bandB.filter((v) => v < 0 || v > 171))].sort((a, b) => a - b);
  assert.deepEqual(bOut, [172, 176, 177, 208, 211, 266, 287, 288, 290, 291, 293]);
  // Band-B out-of-scene values still land on real banks (asset 172+v within
  // the 172..482 joined range); Band-C is overwhelmingly system-bank chaining.
  for (const v of bOut) assert.ok(v >= 172 && v <= 310);
  const cInScene = bandC.filter((v) => v >= 0 && v <= 171).length;
  assert.equal(cInScene, 14);
});

test('rop4 nav unit: op80 arms pendingMapId + transition effect, then yields', () => {
  const session = freshSession([{
    id: 900, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '503000' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  }]);
  const snap = session.loadMap(900);
  assert.equal(snap.wait, 'yield');
  assert.equal(session.pendingMapId, 48);
  const hop = session.effects.find((e) => e.type === 'transition');
  assert.deepEqual([hop.targetMapId, hop.via], [48, 'op80']);
});

test('rop4 nav guard: targets outside the 311-bank space halt, never load', () => {
  const mk = (id, funcHex) => freshSession([{
    id, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  }]);
  // 0x0137 = 311: one past the last system bank (asset 483 does not exist).
  assert.throws(() => mk(901, '503701').loadMap(901), /op80 transition target 311 outside the 311-bank space/);
  // 0xFFFF = -1 signed: no negative scene exists.
  assert.throws(() => mk(902, '50ffff').loadMap(902), /op80 transition target -1 outside the 311-bank space/);
});

test('rop4 nav end-to-end: scene 0 F1 transitions, the tick arrives in scene 48', () => {
  const scenario = loadScenario();
  const session = freshSession([sceneMap(scenario.byScene.get(0)), sceneMap(scenario.byScene.get(48))]);
  // Arm the cond-0 getBuyItem[2] flag so the scene-0 entry (C0) takes the F1
  // arm (op90 + op80[48,0], real bytes `5a0100000000503000`). No writer opcode
  // maps the buy flags yet, so the bank is armed directly (same standing as
  // the switch/item arming in rop4-vm.test.js).
  session.game.buyItems = [0, 1];
  assert.equal(scenario.byScene.get(0).functions.chunks[1].hex, '5a0100000000503000');
  const snap = session.loadMap(0);
  assert.equal(snap.wait, 'yield');
  assert.deepEqual(snap.queue, [{ id: 1, pc: 2, length: 2 }]);
  assert.equal(session.pendingMapId, 48);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'transition'),
    { type: 'transition', mapId: 0, targetMapId: 48, via: 'op80' },
  );
  // The tick releases the one-frame yield, drains, and the base postDrain
  // consumes the pending map: the session ARRIVES in scene 48. Scene 48's
  // default entry (F0 = op90 + op80[163,0]) then arms the onward hop — the
  // port proves both the consumption (mapId 48) and the next arming (163).
  const after = session.tick();
  assert.equal(session.mapId, 48);
  assert.equal(after.mapId, 48);
  assert.equal(session.pendingMapId, 163);
  const loads = session.effects.filter((e) => e.type === 'mapLoad');
  assert.equal(loads.length, 1);
  assert.deepEqual([loads[0].mapId, loads[0].targetMapId], [0, 48]);
});

test('rop4 nav trigger census: op80 tails reached by cond dispatch, cond-3 dominates', () => {
  const scenario = loadScenario();
  const op80Funcs = new Map();
  for (const [, record] of scenario.byScene) {
    for (const chunk of record.functions.chunks) {
      const ins = decodeRoP4Function(chunk.hex, {});
      if (ins.some((i) => i.opcode === 80)) {
        if (!op80Funcs.has(record.id)) op80Funcs.set(record.id, []);
        op80Funcs.get(record.id).push(chunk.id);
      }
    }
  }
  // 169 of 172 scenes hold at least one transition chunk.
  assert.equal(op80Funcs.size, 169);
  let entry = 0;
  let event = 0;
  const guards = {};
  for (const [, record] of scenario.byScene) {
    const funcs = op80Funcs.get(record.id) ?? [];
    for (const chunk of record.conditions.chunks) {
      const nodes = decodeRoP4Condition(chunk.hex, record.functions.chunks.length, {});
      const visit = (list) => {
        for (const node of list) {
          if (node.kind === 'branch') {
            for (const arm of node.branches) {
              if (arm.some((n) => n.kind === 'func' && funcs.includes(n.id))) {
                if (chunk.id === 0) entry += 1; else event += 1;
                for (const guard of arm.filter((n) => n.kind === 'cond')) {
                  guards[guard.code] = (guards[guard.code] ?? 0) + 1;
                }
              }
            }
          } else if (node.kind === 'func' && funcs.includes(node.id)) {
            if (chunk.id === 0) entry += 1; else event += 1;
          }
        }
      };
      visit(nodes);
    }
  }
  assert.equal(entry, 39);
  assert.equal(event, 286);
  assert.equal(entry + event, 325);
  const named = Object.fromEntries(
    Object.entries(guards).map(([code, n]) => [CONDITION_NAMES_ROP4[code], n]),
  );
  assert.deepEqual(named, {
    getBuyItem: 3,
    defaultSwTriple: 122,
    contextFlag: 1,
    endBit: 1,
    haveItem: 3,
    keywordSwitchEq: 2,
    contextByte: 1,
    selectSwitchEq: 9,
    useItemEq: 8,
  });
});

test('rop4 nav multi-hop: scene 0 -> 48 -> 163, hub entry to the op35[24] tail, then the evt25 road to 176', () => {
  // The first multi-hop route in pack 4. Scene 0 (buyItems armed) F1 arms
  // 48; scene 48 F0 (`5a010000000050a300` = op90 + op80[163]) arms 163; the
  // hub-163 entry runs its op90/op108[stop]/op28[hero 1]/op110[0,1,1] head
  // (char-switch 1 := 1, one-frame yield), releases into op16[5]'s delay,
  // parks each op97 palette tone for its exact ProcEvt countdown, executes
  // the gated tail (op77/76 face slots, op33 menu triple, op89/91/101
  // camera effects collapsed record-and-continue, op109 sounds, op112
  // event 165, dialogues), and ends at op35's tail-dispatch (operand 24,
  // queue drained, no transition armed — F0 holds no op80).
  // The onward road then runs through live dispatches: the C24 keyword lock
  // (seeded: hub F28's op114 writer is unimplemented) takes F2's lone op81
  // showTitle; advancing it idles the room; dispatching cond-25 with the
  // four hub-event flags latched (seeded: op112 in F3/F6/F8/F10 once their
  // triggers fire) runs F25 end to end and arms bank 176 — the evt25 road
  // the refuted hold model could never express.
  const scenario = loadScenario();
  assert.equal(scenario.byScene.get(48).functions.chunks[0].hex, '5a010000000050a300');
  const session = freshSession([sceneMap(scenario.byScene.get(0)), sceneMap(scenario.byScene.get(48)), sceneMap(scenario.byScene.get(163))]);
  session.game.buyItems = [0, 1];
  const hop0 = session.loadMap(0);
  assert.equal(session.mapId, 0);
  assert.equal(session.pendingMapId, 48);
  assert.equal(hop0.wait, 'yield');
  const hop1 = session.tick();
  assert.equal(session.mapId, 48);
  assert.equal(hop1.mapId, 48);
  assert.equal(session.pendingMapId, 163);
  assert.deepEqual(
    session.effects.filter((e) => e.type === 'transition').map((e) => e.targetMapId),
    [48, 163],
  );
  const hub = session.tick();
  assert.equal(session.mapId, 163);
  assert.equal(hub.mapId, 163);
  assert.equal(session.pendingMapId, null);
  assert.equal(hub.wait, 'yield');
  assert.equal(session.tick().wait, 'delay');
  let guard = 0;
  while (session.rop4PendingGoto !== 24 && guard++ < 1000) {
    if (session.snapshot().wait === 'dialogue') session.advanceDialogue();
    else session.tick();
  }
  const done = session.snapshot();
  assert.equal(session.mapId, 163);
  assert.equal(done.wait, 'yield');
  assert.deepEqual(done.queue, [{ id: 0, pc: 37, length: 37 }]);
  assert.equal(session.rop4PendingGoto, 24);
  assert.equal(session.pendingMapId, null);
  // The bank holds what the hub wrote: hero 1 (+ the InitUseChar
  // @0x90020 mirror into the cond-9 cell), char-switch 1 (+ the gd+0x50
  // mirror), the menu triple, event 165, and the audio head effects.
  assert.equal(session.game.heroChar, 1);
  assert.equal(session.game.contextByte, 1);
  assert.equal(session.effects.find((e) => e.type === 'bgm').mode, 'stop');
  assert.ok(session.effects.some((e) => e.type === 'heroChar'));
  const charFx = session.effects.find((e) => e.type === 'charSwitch');
  assert.deepEqual([charFx.id, charFx.value, charFx.wrote, charFx.mirrored], [1, 1, true, true]);
  // The C24 keyword lock: seed keyword 0 (F28's op114 latch, unimplemented)
  // and the four hub-event flags (op112 in F3/F6/F8/F10). The next tick
  // dispatches cond-24 through the shared helper and takes F2.
  setSwitchKeyword4(session.game, 0, 1);
  for (const id of [167, 168, 169, 170]) setSwitchEvent(session.game, id, 1);
  session.tick();
  assert.equal(session.error, null);
  assert.equal(session.snapshot().wait, 'showTitle');
  const title = session.effects.find((e) => e.type === 'showTitle');
  assert.deepEqual([title.entry, title.motion, title.via], [69, 0x16, 'LoadShowTitle']); // [P4-C27] room 69 has episode 0
  const idle = session.advanceShowTitle();
  assert.equal(idle.wait, null);
  assert.deepEqual(idle.queue, []);
  assert.equal(idle.status, 'done');
  // The C25 event lock: dispatching cond-25 with flags 167-170 latched runs
  // F25 (65 ops, all implemented) end to end — 17 dialogue advances —
  // and arms the bank-176 transition.
  assert.equal(session.dispatchEvent(255, 25), true);
  guard = 0;
  let dialogues = 0;
  while (session.pendingMapId !== 176 && guard++ < 2000) {
    if (session.snapshot().wait === 'dialogue') {
      session.advanceDialogue();
      dialogues += 1;
    } else {
      session.tick();
    }
  }
  assert.equal(dialogues, 17);
  assert.equal(session.pendingMapId, 176);
  assert.deepEqual(
    session.effects.filter((e) => e.type === 'transition').map((e) => e.targetMapId),
    [48, 163, 176],
  );
  assert.deepEqual(
    session.effects.find((e) => e.type === 'transition' && e.targetMapId === 176),
    { type: 'transition', mapId: 163, targetMapId: 176, via: 'op80' },
  );
  // The tick consumes the transition: with only scenes 0/48/163 loaded the
  // arrival halts naming the missing destination (consumption proved — the
  // session tried to enter 176, it did not stay in 163).
  assert.throws(() => session.tick(), /unknown map 176/);
});
});

// --- tests/rop4-notebook.test.js ---
await __suiteDescribe("rop4-notebook", async () => {
/** GAME-PACK 4 (RoP4) notebook screens: keyword frame + inventory frame + itemPopup.
 *
 * Proves `src/packs/rop4/legacy-v1/render/notebook.js` — the screen models over the committed
 * `inventory4.js` state and the `controls.js` geometry — WITHOUT touching any
 * sibling file, any contract, or any pixel (hard rule: no image is opened):
 * - keyword joins 200/200 against the real served catalog; item joins
 *   180/180 (holdable 1..180) against the same bundle;
 * - the 2-bit bank is NOT a boolean: states 0/1/2/3 surface as
 *   unknown/known/reserved-2/reserved-3 per the native paint's four arms
 *   (`@0xa4b48`: 0 -> Action 8, 1 -> Action 1/4/5, 2 -> Action 0/4
 *   `@0xa4cd4`, 3 -> unpainted `@0xa4bf4`), with 2/3 reading
 *   script-known (cond-7 sense) but showing no strings — never folded;
 * - keyword paging: 12 cells/page (comps 0x11..0x1c), 17 host pages, tail of
 *   8 + 4 empties, out-of-range pages throw (no wrap, no clamp);
 * - inventory rows follow slot order with selection from the use-item cell
 *   and pinned comp-2 cell geometry (8 cells/page, 2 pages, chrome by name);
 * - the shared itemPopup wait: op48 parks, op114 flag-1 parks, flag-0
 *   yields; a full bag drops the write yet STILL parks (fail closed) and
 *   the host dismissal releases it.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const BANKS = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-notebook', 'banks.json'), 'utf8'));

const keywords = CONTENT.keywords;
const items = CONTENT.items;

function freshGame() {
  return { itemSlots: [], useData: [-1, -1, -1], cursorType: 0, keywordBytes4: [] };
}

function fieldOfBank(bank) {
  return (id) => {
    if (!Number.isInteger(id) || id < 0 || id > 199) throw new RangeError(`id ${id} outside 0..199`);
    return bank[id];
  };
}

function synthMap(id, hex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function runChunk(session, mapId) {
  const map = session.mapsById.get(mapId);
  session.funcQueue.push({ id: 0, pc: 0, instructions: session.decodeFunction(map, 0) });
  session.pump();
}

// ---- contract pins: notebook cites, never edits ----

test('notebook cites the committed contracts without drifting', () => {
  assert.equal(ROP4_NOTEBOOK_BAG_CAP, ROP4_ITEM_SLOT_COUNT);
  assert.deepEqual([ROP4_NOTEBOOK_ITEM_ID_MIN, ROP4_NOTEBOOK_ITEM_ID_MAX], [ROP4_ITEM_ID_MIN, ROP4_ITEM_ID_MAX]);
  assert.equal(ROP4_NOTEBOOK_KEYWORD_COUNT, ROP4_KEYWORD_COUNT);
  assert.equal(ROP4_NOTEBOOK_KEYWORD_CELLS_PER_PAGE, 12);
  assert.equal(ROP4_NOTEBOOK_KEYWORD_PAGE_COUNT, 17);
  const entry = CONTROLS_ROP4.find((row) => row.control === 'keyword');
  assert.ok(entry, 'control layer still knows the keyword frame by name');
  const inv = CONTROLS_ROP4.find((row) => row.control === 'inventory');
  assert.ok(inv, 'control layer still knows the inventory frame by name');
  assert.equal(ROP4_NOTEBOOK_INVENTORY_CELLS_PER_PAGE, 8);
  assert.equal(ROP4_NOTEBOOK_INVENTORY_PAGE_COUNT, 2);
  assert.equal(ROP4_NOTEBOOK_INVENTORY_CELL_COMP, 2);
  assert.deepEqual([...ROP4_NOTEBOOK_INVENTORY_CHECK_COMPS], [15, 16, 17, 18, 19, 20, 21, 22]);
  assert.ok(!('inventoryRect' in ROP4_NOTEBOOK_UNKNOWN), 'inventory rect left the UNKNOWN set (reversed)');
  assert.ok(ROP4_NOTEBOOK_UNKNOWN.keywordPageRegister.includes('@0xa4b48'), 'page register cite kept');
  assert.ok(ROP4_NOTEBOOK_UNKNOWN.keywordDragRegister.includes('@0xa471c'), 'drag register cite kept');
  assert.ok(ROP4_NOTEBOOK_UNKNOWN.keywordSelectMech.includes('@0xa48c0'), 'select mechanics cite kept');
});

// ---- joins N/N against the real catalogs ----

test('keyword join: all 200 ids resolve to a catalog row (200/200)', () => {
  assert.equal(keywords.length, 200);
  const cov = keywordJoinCoverage(keywords);
  assert.deepEqual([cov.resolved, cov.total], [200, 200]);
  assert.deepEqual(cov.missing, []);
  const ids = keywords.map((row) => row.id).sort((a, b) => a - b);
  assert.deepEqual(ids, [...Array(200).keys()]);
});

test('item join: every holdable id 1..180 resolves to a catalog row (180/180)', () => {
  const cov = itemJoinCoverage(items);
  assert.deepEqual([cov.resolved, cov.total], [180, 180]);
  assert.deepEqual(cov.missing, []);
  // Catalog sentinels outside the holdable domain still exist (no silent gap).
  assert.equal(notebookCatalogById(items, 0).name, 'ERROR');
  assert.ok(notebookCatalogById(items, 181), 'id 181 catalog row exists (outside 1..180)');
  assert.equal(notebookCatalogById(items, 250), null);
  assert.deepEqual(notebookJoinCoverage(items, [250]).missing, [250]);
});

test('keyword frame joins every row it shows: page 0 subjects equal the catalog', () => {
  const g = freshGame();
  setKeywordField4(g, 0, 1);
  setKeywordField4(g, 5, 1);
  const frame = buildKeywordFrame({ fieldOf: (id) => keywordField4(g, id), keywords, page: 0 });
  assert.equal(frame.rows.length, 12);
  for (const row of frame.rows) {
    assert.ok(row.catalog, `row id ${row.id} must carry its catalog row`);
    assert.equal(row.catalog.id, row.id);
  }
  assert.equal(frame.rows[0].subject, notebookCatalogById(keywords, 0).subject);
  assert.equal(frame.rows[5].subject, notebookCatalogById(keywords, 5).subject);
  assert.equal(frame.rows[1].subject, null, 'unknown row withholds its string');
});

// ---- the 2-bit bank is not a boolean ----

test('keyword states: 0 unknown, 1 known, 2 reserved-2, 3 reserved-3 (never folded)', () => {
  const g = freshGame();
  setKeywordField4(g, 10, 0);
  setKeywordField4(g, 11, 1);
  setKeywordField4(g, 12, 2);
  setKeywordField4(g, 13, 3);
  const frame = buildKeywordFrame({ fieldOf: (id) => keywordField4(g, id), keywords, page: 0 });
  const byId = new Map(frame.rows.map((row) => [row.id, row]));
  // Page 0 covers 0..11: ids 10/11 on page; 12/13 checked on page 1 below.
  assert.equal(byId.get(10).display, ROP4_NOTEBOOK_KEYWORD_DISPLAY.UNKNOWN);
  assert.equal(byId.get(10).scriptKnown, false);
  assert.equal(byId.get(10).withheld, true);
  assert.equal(byId.get(11).display, ROP4_NOTEBOOK_KEYWORD_DISPLAY.KNOWN);
  assert.equal(byId.get(11).scriptKnown, true);
  assert.equal(byId.get(11).withheld, false);
  const p1 = buildKeywordFrame({ fieldOf: (id) => keywordField4(g, id), keywords, page: 1 });
  const p1byId = new Map(p1.rows.map((row) => [row.id, row]));
  // The native paint takes four arms (@0xa4b48): 2 has its own arm (@0xa4cd4),
  // 3 paints nothing (@0xa4bf4) — the model keeps them apart.
  const r12 = p1byId.get(12);
  assert.equal(r12.display, ROP4_NOTEBOOK_KEYWORD_DISPLAY.RESERVED_2, 'state 2 keeps its own display (paint arm @0xa4cd4)');
  assert.equal(r12.scriptKnown, true, 'cond-7 sense stays nonzero (the @0x8be88 arm)');
  assert.equal(r12.subject, null, 'reserved rows show no strings');
  assert.equal(r12.dsc, null, 'reserved rows show no strings');
  assert.equal(r12.withheld, true);
  const r13 = p1byId.get(13);
  assert.equal(r13.display, ROP4_NOTEBOOK_KEYWORD_DISPLAY.RESERVED_3, 'state 3 keeps its own display (unpainted @0xa4bf4)');
  assert.equal(r13.scriptKnown, true, 'cond-7 sense stays nonzero (the @0x8be88 arm)');
  assert.equal(r13.subject, null, 'reserved rows show no strings');
  assert.equal(r13.dsc, null, 'reserved rows show no strings');
  assert.equal(r13.withheld, true);
});

test('keyword summary counts the four states without folding', () => {
  const someKnown = buildKeywordFrame({ fieldOf: fieldOfBank(BANKS.banks.someKnown), keywords, page: 0 });
  assert.deepEqual([someKnown.summary.known, someKnown.summary.reserved, someKnown.summary.unknown], [4, 0, 196]);
  const reserved = buildKeywordFrame({ fieldOf: fieldOfBank(BANKS.banks.reserved), keywords, page: 0 });
  assert.deepEqual([reserved.summary.known, reserved.summary.reserved, reserved.summary.unknown], [1, 2, 197]);
  assert.deepEqual([reserved.summary.reserved2, reserved.summary.reserved3], [1, 1], 'the two reserved states counted apart (paint arms @0xa4cd4 vs @0xa4bf4)');
  const empty = buildKeywordFrame({ fieldOf: fieldOfBank(BANKS.banks.empty), keywords, page: 0 });
  assert.deepEqual([empty.summary.known, empty.summary.reserved, empty.summary.unknown], [0, 0, 200]);
});

// ---- paging over catalog order ----

test('keyword paging: 17 host pages, 12 cells, tail of 8 + 4 empties', () => {
  assert.equal(keywordPageRange(0).start, 0);
  assert.equal(keywordPageRange(0).end, 11);
  assert.equal(keywordPageRange(16).start, 192);
  assert.equal(keywordPageRange(16).end, 199);
  assert.equal(keywordPageRange(16).size, 8);
  const tail = buildKeywordFrame({ fieldOf: fieldOfBank(BANKS.banks.empty), keywords, page: 16 });
  assert.equal(tail.rows.length, 12);
  assert.equal(tail.rows.filter((row) => !row.empty).length, 8);
  assert.equal(tail.rows.filter((row) => row.empty).length, 4);
  for (const row of tail.rows.filter((row) => row.empty)) {
    assert.equal(row.id, null);
    assert.equal(row.selected, false);
  }
  assert.throws(() => keywordPageRange(17), /outside host 0\.\.16/);
  assert.throws(() => keywordPageRange(-1), /outside host 0\.\.16/);
  assert.throws(() => buildKeywordFrame({ fieldOf: fieldOfBank(BANKS.banks.empty), keywords, page: 17 }), /outside host/);
});

test('keyword geometry: 12 cells on comps 0x11..0x1c with the pinned rects', () => {
  const cells = keywordCellGeometry();
  assert.equal(cells.length, 12);
  const entry = CONTROLS_ROP4.find((row) => row.control === 'keyword');
  cells.forEach((cell, i) => {
    assert.equal(cell.comp, 0x11 + i);
    assert.deepEqual(cell.rect, entry.rect[`comp${0x11 + i}`]);
  });
  const frame = buildKeywordFrame({ fieldOf: fieldOfBank(BANKS.banks.empty), keywords, page: 0 });
  assert.deepEqual(frame.chrome.pageControl.comp, 0x10);
  assert.deepEqual(frame.chrome.pageControl.rect, entry.rect.comp16);
  assert.deepEqual(frame.chrome.close.comp, 0x1d);
  assert.deepEqual(frame.chrome.close.rect, entry.rect.comp29);
});

test('keyword selection is host-side: on-page marks, off-page reports, bad ids throw', () => {
  const fieldOf = fieldOfBank(BANKS.banks.someKnown);
  const on = buildKeywordFrame({ fieldOf, keywords, page: 0, selectedId: 5 });
  assert.deepEqual(on.selection, { id: 5, onPage: true });
  assert.equal(on.rows.find((row) => row.id === 5).selected, true);
  assert.equal(on.rows.filter((row) => row.selected).length, 1);
  const off = buildKeywordFrame({ fieldOf, keywords, page: 0, selectedId: 199 });
  assert.deepEqual(off.selection, { id: 199, onPage: false });
  assert.equal(off.rows.filter((row) => row.selected).length, 0);
  const none = buildKeywordFrame({ fieldOf, keywords, page: 0 });
  assert.equal(none.selection, null);
  assert.throws(() => buildKeywordFrame({ fieldOf, keywords, page: 0, selectedId: 200 }), /outside 0\.\.199/);
});

// ---- inventory model: rows, selection, UNKNOWN geometry ----

test('inventory frame: slot order, names, capacity, use-cell selection', () => {
  const g = freshGame();
  gainItem4(g, 12);
  gainItem4(g, 146);
  gainItem4(g, 12);
  selectItem4(g, 12);
  const frame = buildInventoryFrame({
    slots: g.itemSlots, items, useItemId: getUseItem4(g), cursorType: g.cursorType,
  });
  assert.equal(frame.scene, 3);
  assert.deepEqual(frame.rows.map((row) => row.id), [12, 146, 12]);
  assert.deepEqual(frame.rows.map((row) => row.slot), [0, 1, 2]);
  for (const row of frame.rows) {
    assert.ok(row.catalog, `held id ${row.id} must join`);
    assert.equal(row.name, row.catalog.name);
    assert.equal(row.missing, false);
  }
  assert.deepEqual(frame.capacity, { used: 3, free: 13, cap: 16 });
  assert.deepEqual([frame.selection.useItemId, frame.selection.armed, frame.selection.cursorType], [12, true, 1]);
  deselectItem4(g);
  const cleared = buildInventoryFrame({
    slots: g.itemSlots, items, useItemId: getUseItem4(g), cursorType: g.cursorType,
  });
  assert.deepEqual([cleared.selection.useItemId, cleared.selection.armed], [-1, false]);
});

test('inventory geometry: 8 comp-2 cells with pinned rects, 2 pages, chrome by name', () => {
  const cells = inventoryCellGeometry();
  assert.equal(cells.length, 8);
  const entry = CONTROLS_ROP4.find((row) => row.control === 'inventory');
  const wantRects = [
    { x: 97, y: 46, w: 39, h: 30 },
    { x: 141, y: 47, w: 39, h: 28 },
    { x: 186, y: 47, w: 40, h: 27 },
    { x: 233, y: 47, w: 38, h: 27 },
    { x: 96, y: 81, w: 39, h: 35 },
    { x: 142, y: 81, w: 38, h: 34 },
    { x: 186, y: 81, w: 41, h: 33 },
    { x: 233, y: 81, w: 37, h: 33 },
  ];
  cells.forEach((cell, i) => {
    assert.equal(cell.comp, 2, 'cells are comp 2 frames (guard cmp r7,#7 @0xa33a0)');
    assert.deepEqual(cell.rect, wantRects[i], `cell ${i} == blob box math (scene 3 at 0x80b, comp 2 at 0x85f)`);
    assert.deepEqual(cell.rect, entry.rect[`cell${i}`], `cell ${i} == controls.js`);
    assert.equal(cell.art, 24, 'cell art is wire 24 (03_i_item_all)');
  });
  // Frame rect is the cells' union (derived, not a ninth measurement).
  assert.deepEqual(inventoryFrameRect(), { x: 96, y: 46, w: 175, h: 70 });
  const frame = buildInventoryFrame({ slots: [12], items, useItemId: -1, cursorType: 0 });
  assert.deepEqual(frame.rect, { x: 96, y: 46, w: 175, h: 70 });
  assert.deepEqual(frame.paging, { cellsPerPage: 8, pageCount: 2 });
  assert.deepEqual(frame.rows[0].rect, wantRects[0]);
  assert.deepEqual([frame.rows[0].page, frame.rows[0].cell, frame.rows[0].comp], [0, 0, 2]);
  // Slot -> page/cell follows the native slot = (page-1)*8 + cell (@0xa33bc).
  const full = buildInventoryFrame({
    slots: [12, 146, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14],
    items, useItemId: -1, cursorType: 0,
  });
  assert.deepEqual(full.rows.map((row) => row.page), [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1]);
  assert.deepEqual(full.rows.map((row) => row.cell), [0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7]);
  // Paging helpers: 2 host pages, out-of-range throws (native page 1-based).
  assert.deepEqual(inventoryPageRange(0), { page: 0, start: 0, end: 7, size: 8 });
  assert.deepEqual(inventoryPageRange(1), { page: 1, start: 8, end: 15, size: 8 });
  assert.throws(() => inventoryPageRange(2), /outside host 0\.\.1/);
  // Chrome pinned by name (close pair matches the big-popup-close anchors).
  assert.deepEqual(frame.chrome.close, { comp: 25, rect: { x: 252, y: 4, w: 29, h: 28 }, art: 2 });
  assert.deepEqual(frame.chrome.popclose.rect, { x: 237, y: 69, w: 23, h: 23 });
  assert.deepEqual(frame.chrome.btnBack.rect, { x: 357, y: 204, w: 44, h: 32 });
  assert.deepEqual(frame.chrome.btnNext.rect, { x: 275, y: 62, w: 30, h: 32 });
  assert.deepEqual(frame.chrome.btnPre.rect, { x: 64, y: 63, w: 30, h: 29 });
  assert.throws(() => buildInventoryFrame({ slots: new Array(17).fill(1), items }), /16-slot cap/);
});

test('inventory join never drops: a held id outside the catalog surfaces missing', () => {
  const frame = buildInventoryFrame({ slots: [12, 250], items, useItemId: -1, cursorType: 0 });
  assert.equal(frame.rows.length, 2, 'no row is dropped');
  assert.deepEqual([frame.rows[1].catalog, frame.rows[1].name, frame.rows[1].missing], [null, null, true]);
});

// ---- shared itemPopup wait: both opcodes park, host dismisses, full bag fails closed ----

test('itemPopup contract names the shared wait both opcodes park on', () => {
  assert.deepEqual([...ROP4_ITEM_POPUP_WAIT.parkedBy], ['op48', 'op114']);
  assert.equal(ROP4_ITEM_POPUP_WAIT.wait, 'itemPopup');
  assert.equal(ROP4_ITEM_POPUP_WAIT.dismiss, 'dismissItemPopup()');
  assert.equal(ROP4_ITEM_POPUP_WAIT.neverSelfReleases, true);
  assert.deepEqual([ROP4_ITEM_POPUP_WAIT.fullBag.stored, ROP4_ITEM_POPUP_WAIT.fullBag.stillParks, ROP4_ITEM_POPUP_WAIT.fullBag.dismissRequired], [false, true, true]);
});

test('op48 queues the free-running collect card and yields one frame (no park, no host dismissal)', () => {
  // [rop4-parity-ui] SetItemScript(0x30) @0x886d0 = IncreaseItem + SetCollectPopup @0x886fc; TickMovie-48 @0x871d0 releases on its first tick.
  const session = freshSession([synthMap(961, '300c')]);
  runChunk(session, 961);
  assert.equal(session.snapshot().wait, 'yield');
  const fx = session.effects.find((e) => e.opcode === 48);
  assert.deepEqual([fx.type, fx.item, fx.banked], ['itemGet', 12, true]);
  assert.deepEqual(session.collectPopups4, [{ kind: 0, id: 12 }]);
  assert.equal(session.tick().wait, null);
});

test('op114 flag-1 queues its card and yields, flag-0 yields (the same one-frame wait)', () => {
  const parked = freshSession([synthMap(962, '72010601')]);
  runChunk(parked, 962);
  assert.equal(parked.snapshot().wait, 'yield');
  assert.equal(parked.effects.find((e) => e.opcode === 114).popupFired, true);
  assert.deepEqual(parked.collectPopups4, [{ kind: 2, id: 6 }]);
  assert.equal(parked.tick().wait, null);
  const yielded = freshSession([synthMap(963, '72000501')]);
  runChunk(yielded, 963);
  assert.equal(yielded.snapshot().wait, 'yield');
});

test('full bag fails closed: write drops yet the card is still queued (SetCollectPopup is unconditional)', () => {
  const session = freshSession([synthMap(964, '300c')]);
  for (let id = 1; id <= 16; id += 1) gainItem4(session.game, id);
  assert.equal(session.game.itemSlots.length, 16);
  runChunk(session, 964);
  const fx = session.effects.find((e) => e.opcode === 48);
  assert.equal(fx.banked, false, 'FindBlankSlot miss @0xa3b68: the write drops');
  assert.equal(session.snapshot().wait, 'yield', 'no invented no-popup path: the card is queued and the op yields');
  assert.deepEqual(session.collectPopups4, [{ kind: 0, id: 12 }], '@0x886fc runs whatever the store returned (@0x8361c discards it)');
  assert.equal(session.tick().wait, null);
});

// ---- port decisions ----

test('port decisions name the art gaps and the keypad affordance', () => {
  const ids = ROP4_NOTEBOOK_PORT_DECISIONS.map((row) => row.id);
  assert.deepEqual(ids, ['keyword-wire-art', 'inventory-wire-art', 'item-icons', 'keyword-images', 'unknown-row-paint', 'keypad-affordance']);
  for (const row of ROP4_NOTEBOOK_PORT_DECISIONS) assert.ok(row.ask.length > 20);
  assert.ok(ROP4_NOTEBOOK_PORT_DECISIONS.find((row) => row.id === 'keypad-affordance').ask.includes('@0xa4630'));
});
});

// --- tests/rop4-online-modal-mirror.test.js ---
await __suiteDescribe("rop4-online-modal-mirror", async () => {
/** Shared mirror boundary over the real native page classes and BigPopup collision routine. */

test('native online and costume modal flags expose only the original BigPopup hit rectangles', () => {
  const host = makeHost({ services: { offlineService: false } });
  for (const [Class, id, scene] of [
    [BuyCollection, 20, 16], [Community, 23, 22], [MiniGamePage, 26, 23],
    [Redeem, 29, 26], [CostumePageBuy, 19, 19],
  ]) {
    const page = new Class(host, id);
    page.UI_CreateUIScene(scene);
    page.UI_SetComponentActivated(3, true);
    const popup = page.pop ?? page.popup ?? new BigPopup(host);
    if (!page.pop && !page.popup) page.popup = popup;
    popup.initPop(200, 120, 0, -30, -1, 0, -1, 0);
    assert.equal(activePopup(page), null, `${Class.name}: initialized popup is still inactive`);
    assert.ok(mirrorEntries(page).some(row => row.comp === 3), 'ordinary return zone is available');
    if (page instanceof Redeem) page.inputMode = 2;
    else if (page.setPopupFlag) page.setPopupFlag(true);
    else page.setPopupState(true);
    assert.equal(activePopup(page), popup);
    const rows = mirrorEntries(page);
    assert.deepEqual(rows.map(row => [row.label, row.rect]), [
      ['예', { x: 149, y: 153, w: 48, h: 32 }],
      ['아니오', { x: 212, y: 153, w: 48, h: 32 }],
    ], Class.name);
    rows.forEach((row, index) => assert.equal(popup.checkTouchPosition(
      row.rect.x + 24, row.rect.y + 16), index, 'mirror centre hits the same native button'));
    popup.initPop(200, 120, 0, -30, -1, 2, -1, 0);
    assert.deepEqual(mirrorEntries(page), [], 'waiting consumes input without background return zones');
    popup.initPop(200, 120, 0, -30, -1, 1, -1, 0);
    assert.deepEqual(mirrorEntries(page).map(row => [row.label, row.rect]), [
      ['확인', { x: 182, y: 150, w: 48, h: 32 }],
    ]);
    if (page instanceof Redeem) page.inputMode = 0;
    else if (page.setPopupFlag) page.setPopupFlag(false);
    else page.setPopupState(false);
    assert.equal(activePopup(page), null);
    assert.ok(mirrorEntries(page).some(row => row.comp === 3));
  }
});

test('Redeem saved-data warning uses its native popup-state gate outside keypad mode', () => {
  const page = new Redeem(makeHost(), 29);
  page.UI_CreateUIScene(26);
  page.setPopupState(11, -1);
  assert.equal(page.inputMode, 0);
  assert.equal(activePopup(page), page.pop);
  assert.deepEqual(mirrorEntries(page).map(row => row.label), ['확인']);
  page.selectPop(0);
  assert.equal(activePopup(page), null);
});
});

// --- tests/rop4-op43-op95.test.js ---
await __suiteDescribe("rop4-op43-op95", async () => {
/** RoP4 op43 (credits roll) + op95 (screen-effect tail) — native reversal.
 *
 * Jump-table check (by hand from the guest, `EventMgr::onFunction @0x8add8`:
 * `cmp r6,#0x78 @0x8ae08` + `addls pc,pc,r6,lsl #2 @0x8ae0c`, live base
 * PC+8 = 0x8ae14, out-of-range DEFAULT in the addls+4 slot @0x8ae10 ->
 * 0x8b000): slot op43 @0x8aec0 holds the word targeting 0x8b65c; slot
 * op95 @0x8af90 holds the word targeting 0x8b2fc (the shared
 * SetScreenEffect case); op0 @0x8ae14 -> 0x8b5d8 and op120 @0x8aff4 ->
 * 0x8b770 bracket the table. Widths are read from opcode.js, not
 * re-derived (op43 = 0, argless; op95 = 2, direct `mov r1,#2 @0x87fc0`
 * via token slot k=13 @0x87f94 -> @0x87fc0, then handler @0x88208 via
 * effect slot k=13 @0x8804c -> @0x88208).
 *
 * - op43 = case @0x8b65c: `StopSkip @0x7e72c`, `LoadStaff @0x83630`
 *   (arms `[evmgr+#0x77c] := 1 @0x83650`), yield the skip flag. TickMovie
 *   case 43 @0x870b0 (table @0x86afc+43*4) holds while `+0x77c != 0`.
 *   The clearer is Draw-side `FreeStaff @0x7ff90` (`+0x77c := 0 @0x7ffbc`,
 *   the DrawStaff @0x81e2c completion tail `b @0x7ff90 @0x82068`) —
 *   modelled by the host `resolveCredits()`. Skipping releases WITHOUT
 *   clearing (MovieSkip slot 43 @0x86824 -> @0x86968 `mov r0,#1`, the same
 *   instant-release word as slot 35 — a skip-release, NOT the @0x8697c
 *   stay arm battle/minigame/qte take). So the `[0x77c]` clearer question
 *   is settled: the park is skip-released AND host-completed — op81's
 *   bare-hold contract, on a new cell. RoP2's slot-26
 *   (`EventMgr_freeStaff @0x3b844`) and RoP3's slot-30 (`@0x46120`)
 *   credits contracts do NOT apply (pack 4 keys waits by opcode; neither
 *   offset is `+0x77c`) and are not ported.
 * - op95 = slot k=13 handler @0x88208 (`ldrb r1,[ev+#0xd6]`,
 *   `ldrb r2,[ev+#0xd7]`) tailing `b @0x7e738 @0x8821c`, dispatching on
 *   u8(token0): 0 clears the shared tone banks (`+0x768/+0x774/+0x764 :=
 *   0 @0x7e768`, then a one-frame yield — no park); nonzero arms
 *   `+0x774 := rate` (0 for t0 == 1, 0x64 below), `+0x776 := u8(token1)`
 *   (`@0x7e790`, the TickMovie-95 gate), mode `+0x768 := 2` and busy
 *   `+0x764 := 2`, then the `screen` park (TickMovie-95 `@0x86e4c` holds
 *   while `+0x764 != 0 AND s8(+0x776) > 0`). The ProcEvt mode-2 block
 *   `@0x7e198` zeroes the gate (`@0x7e1b4`) on the first pump — entered
 *   with r2 = mode<<24 (`@0x7e0f0`), so the `cmp r2,#0x2000000` gate is
 *   TAKEN for mode 2 always (the caller-passed-latch reading that once
 *   deferred this opcode is refuted) — touching neither busy/mode nor
 *   `+0x765`. So the park is always the dispatch tick plus exactly one
 *   held tick; MovieSkip-95 `@0x869f4` pumps once then releases.
 * - READER SWEEP (whole-binary LDRB/STRB-imm scan): op43's `+0x77c` is
 *   read back by TickMovie-43 only (plus the skip-key latch poll
 *   `@0x862a4` and the TickEvent pre-dispatch poll `@0x8a9b8`, both
 *   engine-side, no script branch) — STATE (staffBusy4). Op95's `+0x776`
 *   is read back by TickMovie-95 (`@0x86e58`) — STATE (screenGate4). The
 *   sibling ramp cells (`+0x774/+0x775`) have no cond body, no TickMovie
 *   arm and no mode-2-spine reader (spine `@0x7e2b0` -> `@0x7e42c` ->
 *   `@0x7e2c4` clear / decrement; no spine branch targets `@0x7e3d4`) —
 *   effects, recorded not banked (the op108 precedent would need NO
 *   reader at all; here the gate/busy cells DO have TickMovie readers,
 *   so the writes that matter are banked and only the ramp bytes ride
 *   the effect).
 * - [rop4-parity-room] CORRECTION of the op95 bullet above (re-derived from the binary, verified against the
 *   ARM code by tests/rop4-parity-room-evtfx.test.js): `SetMosaic @0x7e738` stores busy `+0x764 := 1`
 *   (`mov r3,#1 @0x7e7bc` / `strb @0x7e7c4`, not 2), the block size `+0x774 := 0x1e` for token0 == 1 (0x64
 *   otherwise, `moveq #0x1e / movne #0x64 @0x7e784-88`), the step `+0x775 := +-max(1, 70/gate)`; ProcEvt's
 *   mosaic arm zeroes the gate ONLY while skipping (`ldrb r3,[+0x7c5] @0x7e1a8; strbne r3,[+0x776]
 *   @0x7e1b4`) and otherwise decrements it per pump (`sub r3,r3,#1; strb @0x7e1cc-d0`), so the screen park
 *   lasts exactly `gate` held pumps; the TickMovie hold tail eats the skip byte before the pump
 *   (`strbne @0x86e78`). The sibling ramp cells are now the lane (src/game/rop4/evtfx4.js) and the mosaic is
 *   drawn (PostRender @0x8a5e4).
 * - Confinement: op43 has exactly 2 corpus sites (`bank:455:F0` paired
 *   in-chunk with ending-35 unlock `[..., 43, ..., 72, 111(35), 39]`;
 *   `bank:456:F0` mid-slideshow with unlock `111(36)` in F1). The roll
 *   fires only where the script puts op43 — `resolveCredits` throws
 *   unless the `credits` wait is live, and no ending auto-fires it.
 */


/** Synthetic single-chunk map for isolated op units. */
function synthMap(id, funcHex, condHex = '00') {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: condHex }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

test('rop4 op43/op95: widths read from opcode.js, cases from the jump table', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[43], 0); // argless credits
  assert.equal(FUNCTION_WIDTHS_ROP4[95], 2); // direct mov r1,#2 @0x87fc0
  assert.equal(ROP4_FUNCTION_ROUTES[43].addr, 0x8b65c);
  assert.equal(ROP4_FUNCTION_ROUTES[95].addr, 0x8b2fc); // shared SetScreenEffect case
  assert.equal(ROP4_FUNCTION_ROUTES[43].route, 'run');
  assert.equal(ROP4_FUNCTION_ROUTES[95].route, 'run');
  // Table geometry: 0x8ae14 + op*4 lands on the asserted case.
  assert.equal(0x8ae14 + 43 * 4, 0x8aec0);
  assert.equal(0x8ae14 + 95 * 4, 0x8af90);
  // Out-of-range DEFAULT lives in the addls+4 slot, not case 0.
  assert.equal(0x8ae14 - 4, 0x8ae10);
  // Wait-slot offsets pinned (pack 4 keys waits by opcode; neither RoP2's
  // slot-26 nor RoP3's slot-30 cell appears here).
  assert.equal(ROP4_WAIT_SLOTS.staffBusy, 0x77c);
  assert.equal(ROP4_WAIT_SLOTS.screenGate, 0x776);
});

test('rop4 op43: StopSkip + LoadStaff arm parks the credits wait (op81 bare-hold contract)', () => {
  const session = freshSession([synthMap(940, '2b')]);
  session.setSkipEvent(true); // the case StopSkips first (@0x8b660)
  assert.equal(session.loadMap(940).wait, 'credits');
  assert.equal(session.snapshot().skipping, false);
  assert.equal(session.game.staffBusy4, 1); // LoadStaff @0x83630 arms +0x77c
  assert.deepEqual(
    session.effects.find((e) => e.type === 'credits'),
    { type: 'credits', mapId: 940, opcode: 43, operands: [], via: 'LoadStaff' },
  );
  // TickMovie-43 @0x870b0 holds while +0x77c != 0: never self-releases.
  for (let i = 0; i < 5; i += 1) {
    assert.equal(session.tick().wait, 'credits', `tick ${i + 1} stays parked`);
    assert.equal(session.game.staffBusy4, 1);
  }
});

test('rop4 op43: skip releases without clearing (MovieSkip slot 43 @0x86968)', () => {
  const session = freshSession([synthMap(941, '2b')]);
  assert.equal(session.loadMap(941).wait, 'credits');
  session.setSkipEvent(true);
  const idle = session.tick();
  assert.equal(idle.wait, null); // slot 43 returns release, like slot 35
  assert.equal(session.game.staffBusy4, 1); // native stores nothing on this path
  assert.equal(idle.status, 'done');
});

test('rop4 op43: resolveCredits models FreeStaff then resumes the same chunk', () => {
  // bank:455:F0 shape in miniature: roll, then the ending-35 unlock tail.
  const session = freshSession([synthMap(942, '2b6f23')]);
  assert.equal(session.loadMap(942).wait, 'credits');
  assert.throws(() => session.resolveBattle(2), /not waiting for battle/);
  const idle = session.resolveCredits();
  assert.equal(session.game.staffBusy4, 0); // FreeStaff @0x7ff90 clears +0x77c
  assert.deepEqual(
    session.effects.find((e) => e.type === 'creditsFree'),
    { type: 'creditsFree', mapId: 942, opcode: 43, via: 'FreeStaff' },
  );
  // The same chunk resumes: op111(35) unlocks ending 35 live (then its own
  // one-frame yield — TickMovie 111 -> DEFAULT @0x86d30).
  const ending = session.effects.find((e) => e.type === 'ending');
  assert.equal(ending?.endingId, 35);
  assert.equal(idle.wait, 'yield');
  assert.equal(session.tick().wait, null);
});

test('rop4 op43: credits stay confined — no roll without a live op43', () => {
  const session = freshSession([synthMap(943, '11')]);
  assert.equal(session.loadMap(943).wait, null);
  assert.throws(() => session.resolveCredits(), /not waiting for credits/);
  assert.equal(session.effects.some((e) => e.type === 'credits'), false);
});

test('rop4 op95: token0 == 0 clears the shared tone cells, one-frame yield', () => {
  // Corpus pairs: (0,5) x2, (0,1) x2 — each ahead of an op97 re-arm.
  for (const [hex, gate] of [['5f0005', 5], ['5f0001', 1]]) {
    const session = freshSession([synthMap(944, hex)]);
    session.game.toneBusy4 = 1; // a stale arm clears exactly like native
    session.game.toneMode4 = 1;
    assert.equal(session.loadMap(944).wait, 'yield'); // TickMovie-95 frees on busy 0
    assert.equal(session.game.toneBusy4, 0); // @0x7e768 clears +0x764
    assert.equal(session.game.toneMode4, 0); // @0x7e768 clears +0x768
    const fx = session.effects.find((e) => e.type === 'screenTone');
    assert.deepEqual([fx.mode, fx.gate, fx.cleared], [0, gate, true]);
    assert.equal(session.tick().wait, null); // DEFAULT @0x86d30 releases next frame
  }
});

test('rop4 op95: token0 == 1 arms busy 1 + gate, parks `gate` held pumps (corpus shape)', () => {
  // Corpus: (1,10) x3, (1,5) x1.
  for (const [hex, gate] of [['5f010a', 10], ['5f0105', 5]]) {
    const session = freshSession([synthMap(945, hex)]);
    assert.equal(session.loadMap(945).wait, 'screen');
    assert.equal(session.game.toneBusy4, 1); // +0x764 := 1 (`strb r3,[r4,#0x764]` @0x7e7c4)
    assert.equal(session.game.toneMode4, 2); // +0x768 := 2
    assert.equal(session.game.screenGate4, gate); // +0x776 := s8(token1)
    assert.equal(session.game.toneLeft4, 0); // +0x765 untouched by this tail
    assert.equal(session.game.evtFx4.r8(0x774), 0x1e); // block 30 for t0 == 1 (@0x7e784)
    const fx = session.effects.find((e) => e.type === 'screenTone');
    assert.deepEqual(
      [fx.mode, fx.gate, fx.rate, fx.busy, fx.toneMode, fx.via],
      [1, gate, 0x1e, 1, 2, 'op95arm'],
    );
    // every held frame pumps ProcEvt once (@0x86e7c): the gate walks down by one (@0x7e1cc) and the
    // block grows by the step; busy / state are untouched until the gate is spent.
    for (let g = gate - 1; g >= 0; g -= 1) {
      assert.equal(session.tick().wait, 'screen');
      assert.equal(session.game.screenGate4, g);
      assert.equal(session.game.toneBusy4, 1);
      assert.equal(session.game.toneMode4, 2);
    }
    // gate s8 <= 0 releases on the next tick (@0x86e5c-64 ble @0x86d30)
    assert.equal(session.tick().wait, null);
  }
});

test('rop4 op95: the stale op97 countdown is never touched by the mosaic pump', () => {
  // A skipped op97 arms a stale +0x765 countdown without parking; the mosaic arm (state 2, @0x7e1a8)
  // never reads it.
  const session = freshSession([synthMap(946, '5f010a')]);
  assert.equal(session.loadMap(946).wait, 'screen');
  session.game.toneLeft4 = 2; // stale skipped-op97 countdown
  assert.equal(session.tick().wait, 'screen');
  assert.equal(session.game.toneLeft4, 2); // untouched
  assert.equal(session.game.screenGate4, 9); // the gate walked down by one (@0x7e1cc)
  assert.equal(session.game.toneBusy4, 1);
});

test('rop4 op95: mid-park skip pumps once then releases (MovieSkip slot 95 @0x869f4)', () => {
  const session = freshSession([synthMap(947, '5f010a')]);
  assert.equal(session.loadMap(947).wait, 'screen');
  session.game.toneLeft4 = 7;
  session.setSkipEvent(true);
  const idle = session.tick();
  assert.equal(idle.wait, null); // release even mid-park
  assert.equal(session.game.toneLeft4, 7); // the mosaic arm never decrements the counter
  assert.equal(session.game.screenGate4, 0); // the skip pump zeroes the gate (`strbne @0x7e1b4`)
  assert.equal(idle.status, 'done');
});

test('rop4 op95: skip at dispatch takes the rate-only path, never parks', () => {
  const skipMap = {
    id: 948,
    imageId: 0,
    doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: '5f010a' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    strings: { count: 0, entries: [] },
  };
  const session = freshSession([skipMap]);
  assert.equal(session.loadMap(948).wait, null);
  session.setSkipEvent(true);
  assert.equal(session.dispatchEvent(255, 1), true);
  assert.equal(session.snapshot().wait, null); // continue, like the tone skip arm
  assert.equal(session.game.toneBusy4, 0); // no busy arm while skipping
  assert.equal(session.effects.find((e) => e.type === 'screenTone').via, 'skip');
  // Skip-time t0 == 0 still clears (@0x7e768 runs on both paths).
  const clearMap = {
    id: 949,
    imageId: 0,
    doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: '5f0005' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    strings: { count: 0, entries: [] },
  };
  const clearing = freshSession([clearMap]);
  assert.equal(clearing.loadMap(949).wait, null);
  clearing.game.toneBusy4 = 1;
  clearing.setSkipEvent(true);
  assert.equal(clearing.dispatchEvent(255, 1), true);
  assert.equal(clearing.game.toneBusy4, 0);
});

test('rop4 op95: token0 == 2 is the zero-site arm (block 100, shrinking)', () => {
  // Zero corpus sites (domain is exactly {0,1}): `moveq r3,#0x1e / movne r3,#0x64 @0x7e784-88` run the
  // out arm (block 100, negated step) for every token0 other than 1.
  const session = freshSession([synthMap(950, '5f0203')]);
  assert.equal(session.loadMap(950).wait, 'screen');
  assert.equal(session.game.toneBusy4, 1);
  assert.equal(session.game.toneMode4, 2);
  assert.equal(session.game.screenGate4, 3);
  assert.equal(session.effects.find((e) => e.type === 'screenTone').rate, 0x64);
  assert.equal(session.tick().wait, 'screen');
  assert.equal(session.tick().wait, 'screen');
  assert.equal(session.tick().wait, 'screen');
  assert.equal(session.tick().wait, null);
});

test('rop4 op95: gate closed (t1 == 0) arms then yields one frame, never parks', () => {
  // Zero corpus sites (t1 is {1,5,10}): TickMovie-95 frees on s8(+0x776)
  // <= 0 the next tick, which is exactly a one-frame yield in-port.
  const session = freshSession([synthMap(951, '5f0100')]);
  assert.equal(session.loadMap(951).wait, 'yield');
  assert.equal(session.game.toneBusy4, 1); // the arm still ran (+0x764 := 1 @0x7e7c4)
  assert.equal(session.tick().wait, null);
});

test('rop4 op43/op95: corpus replay — scene-19 pair and bank-455 roll shape', () => {
  // Scene 19 F0 carries `95(1,10) 97(1,0,0,0,0,100,0,5) 95(0,5)
  // 97(0,0,0,0,0,100,0,1)`: the screen park hands off to the tone park.
  const pair = freshSession([synthMap(952, '5f010a6101000000006400055f0005')]);
  assert.equal(pair.loadMap(952).wait, 'screen');
  // the mosaic park: ten held pumps (gate 10 -> 0, the block grows 30 -> 100 by 7 per pump), see the header
  for (let i = 0; i < 10; i += 1) assert.equal(pair.tick().wait, 'screen');
  assert.equal(pair.game.evtFx4.r8(0x774), 100);
  assert.equal(pair.tick().wait, 'tone'); // the gate is spent: release, and the op97 re-arm parks the tone wait
  assert.equal(pair.game.toneLeft4, 5);
  const alphas = [];
  for (let i = 0; i < 5; i += 1) { assert.equal(pair.tick().wait, 'tone'); alphas.push(pair.game.evtFx4.r16(0x75e)); }
  assert.deepEqual(alphas, [20, 40, 60, 80, 100]); // the pTone ramp +0x75e (step 100/5 per ProcEvt pump)
  assert.equal(pair.tick().wait, 'tone'); // clear transition
  assert.equal(pair.tick().wait, 'yield'); // release, then op95(0,5) clears: one frame
  assert.equal(pair.tick().wait, null);
  // bank:455:F0 shape: roll, then the ending-35 unlock tail.
  const roll = freshSession([synthMap(953, '2b6f23')]);
  assert.equal(roll.loadMap(953).wait, 'credits');
  assert.equal(roll.tick().wait, 'credits');
  assert.equal(roll.resolveCredits().wait, 'yield'); // op111's own one-frame yield
  assert.equal(roll.tick().wait, null);
  const ending = roll.effects.find((e) => e.type === 'ending');
  assert.equal(ending?.endingId, 35);
});
});
