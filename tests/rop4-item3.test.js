/** GAME-PACK 4 (RoP4) item-3 chain: the walk must HOLD item 3 (rung 1) and SELECT
 * it (rung 2) before cond 14 `useItemEq(3)` on scene-1 C7 arm0 -> F9 can fire.
 *
 * Owns: this file + tests/fixtures/rop4-item3/**.
 * READS (never writes): src/game/rop4/*, tests/fixtures/rop4-scenario/,
 *   tests/fixtures/rop4-verdicts/verdict-map.mjs, .analysis/rop4/** (evidence).
 * No browser, no sweeps, no src/ writes, no VM diff. No image access.
 *
 * Headline: rung 1 is DEAD IN THE ORIGINAL CONTENT, not merely unbuilt.
 * C10 arm0 -> F26 needs `useItemEq(4)` (cursor 1 + [gd+0x1852] == 4), but item 4
 * has no grant (op48/op49) and no select (op15/op13) anywhere in the corpus.
 * Rung 2 (select item 3) is likewise absent corpus-wide; the only non-script
 * bridge is the unbuilt character-menu item-use surface (sibling lane).
 *
 * [p4-H8] SUPERSEDED CONCLUSION, script-token facts kept: the granter/selector
 * is NOT a script token by design — item 4 comes from the inventory MERGE
 * recipe (`Item::ProcessItemMerge @0xa4208`, recipe 0 = items 1+2 -> 4, served
 * in public/assets4/content.json) and the select is the frame's re-tap USE arm
 * (`Inventory::ChangeItemOccurEvt @0xa11c4` -> `Cursor::ChangeItem @0x5f4d8`
 * -> `GameData::ChangeUseItem @0x93790`). With the op47/op15 deselect cursor
 * unlock restored (`@0x9371c` -> `@0x5f0e4` -> `@0x5f164`), the full chain
 * walks by real input to F30 -> op80 1 -> 22 — see
 * `.analysis/rop4/audit/H8-reach.md`, `tests/rop4-audit-H8-reach.test.js` and
 * the playthrough lane. "Dead content" held only for the SCRIPT domain this
 * file scans; the menu domain is the other half of the shipped game.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadRoP4Scenario, decodeRoP4Function, decodeRoP4Condition } from '../src/game/rop4/scenario.js';
import { resolveEvtIdx, condFuncRefs } from '../src/game/rop4/events4.js';
import { decodeRoP4MapFile } from '../src/game/rop4/scene4.js';
import { colAniOf } from '../src/game/rop4/mapfile4.js';
import { gainItem4, hasItem4, selectItem4, getUseItem4 } from '../src/game/rop4/inventory4.js';
import { qteVerdictEvent } from './fixtures/rop4-verdicts/verdict-map.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '..');
const readText = (p) => fs.readFileSync(p, 'utf8');
const scenario = loadRoP4Scenario(JSON.parse(readText(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'))));
const own = JSON.parse(readText(
  path.join(__dirname, 'fixtures', 'rop4-item3', 'item3.json')));
const s1 = scenario.byScene.get(1);
const opsOf = (id) => decodeRoP4Function(
  s1.functions.chunks.find((c) => c.id === id).hex, { mapId: 1, chunkId: id });

/* ---------------- rung 1 trace, one address/chunk offset per step ---------------- */

test('rop4 item3: C10 arm0 -> F26 needs sw38 + useItemEq(4)', () => {
  const c10 = s1.conditions.chunks.find((c) => c.id === 10);
  assert.equal(c10.hex, own.rung1[1].hex);
  const arms = [];
  for (const n of decodeRoP4Condition(c10.hex, s1.functions.chunks.length, { mapId: 1, chunkId: 10 })) {
    if (n.kind === 'branch') for (const br of n.branches) arms.push(br);
  }
  const arm0 = arms[0].map((x) => [x.kind, x.code ?? x.id, JSON.stringify(x.operands ?? null), x.offset]);
  assert.deepEqual(arm0, [
    ['cond', 3, '{"0":38,"1":0,"2":255,"3":255,"4":255,"5":255}', 11],
    ['cond', 14, '{"0":4}', 18],
    ['func', 26, 'null', 20],
  ]);
});

test('rop4 item3: F26 carries op35[31]@13; C31 bare -> F49', () => {
  const f26 = s1.functions.chunks.find((c) => c.id === 26);
  assert.equal(f26.position, 1785);
  assert.equal(f26.hex, '033400b7000549ff7342010474231f');
  const op35 = [...opsOf(26)].filter((n) => n.opcode === 35);
  assert.deepEqual(op35.map((n) => [[...n.operands], n.offset]), [[[31], 13]]);
  assert.equal(s1.conditions.chunks.find((c) => c.id === 31).hex, '31');
  assert.deepEqual(condFuncRefs(s1, 31).map((r) => r.func), [49]);
});

test('rop4 item3: F49 is op38 [20,50,2,2,29,30]@0, pair (29,30)', () => {
  const f49 = s1.functions.chunks.find((c) => c.id === 49);
  assert.equal(f49.position, 2549);
  assert.equal(f49.hex, '26143202021d1e');
  const op38 = [...opsOf(49)].filter((n) => n.opcode === 38);
  assert.equal(op38.length, 1);
  assert.deepEqual([...op38[0].operands], [20, 50, 2, 2, 29, 30]);
  assert.equal(op38[0].offset, 0);
});

test('rop4 item3: WIN -> 29 derived from the audited sink (not assumed)', () => {
  // Same latch contract as the F44 audit: da -> [+0x5b], WIN selects da.
  assert.equal(qteVerdictEvent([20, 50, 2, 2, 29, 30], true), 29, 'WIN -> da = 29');
  assert.equal(qteVerdictEvent([20, 50, 2, 2, 29, 30], false), 30, 'LOSE -> db = 30');
  assert.ok(29 < s1.conditions.count, '29 inside the getToken count bound');
  assert.equal(s1.conditions.chunks.find((c) => c.id === 29).hex, '2f');
  assert.deepEqual(condFuncRefs(s1, 29).map((r) => r.func), [47], 'C29 bare -> F47');
  assert.equal(s1.conditions.chunks.find((c) => c.id === 30).hex, '30');
  assert.deepEqual(condFuncRefs(s1, 30).map((r) => r.func), [48], 'C30 bare -> F48 (lose arm)');
  const qte = readText(path.join(ROOT, '.analysis', 'rop4', 'spec-minigames', 'evidence', 'disasm-qte.txt'));
  assert.match(qte, /ldrbne\s+r0, \[r0, #0x5b\]/, 'WIN -> [+0x5b] (da) @0xc49d8');
  assert.match(qte, /ldrbeq\s+r0, \[r0, #0x5c\]/, 'LOSE -> [+0x5c] (db) @0xc49dc');
});

test('rop4 item3: F47 runs op47[4]@54 then op48[3]@63', () => {
  const f47 = s1.functions.chunks.find((c) => c.id === 47);
  assert.equal(f47.position, 2437);
  const got = [...opsOf(47)].filter((n) => n.opcode === 47 || n.opcode === 48);
  assert.deepEqual(got.map((n) => [n.opcode, [...n.operands], n.offset]), [
    [47, [4], 54],
    [48, [3], 63],
  ]);
});

/* ---------------- dispatcher: cond 10 NOT among the nine exhausted taps ---------------- */

test('rop4 item3: cond 10 dispatches from colAni#2 (151,194), outside the nine taps', () => {
  const man = JSON.parse(readText(path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json')));
  const rec = man.records.find((r) => r.name === 'df0_0');
  const raw = new Uint8Array(fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records',
    `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`)));
  const dec = decodeRoP4MapFile(raw, { name: 'df0_0' });
  const col = colAniOf(dec).map((p) => [p.imgIdx, p.x, p.y, p.evtIdx]);
  assert.ok(col.some((r) => r[0] === 2 && r[1] === 151 && r[2] === 194 && r[3] === 10),
    `colAni#2 evt10 present, got ${JSON.stringify(col)}`);
  assert.equal(resolveEvtIdx(s1, 10).status, 'chunk', 'evt10 resolves to C10');
  const nine = new Set(own.dispatcher.nineExhaustedTaps.map((t) => t.cond));
  assert.deepEqual([...nine].sort((a, b) => a - b), [6, 7, 11, 12, 13, 14, 15, 16, 17]);
  assert.ok(!nine.has(10), 'cond 10 is NOT among the nine exhausted hotspots');
});

/* ------- the script-domain dead half: item 4 has no op48/op49 grant, no op15
   select ([p4-H8]: the inventory MENU recipe + re-tap USE arm are the granters,
   kept out of this scan because they are not script tokens) ------- */

test('rop4 item3: item 4 is ungrantable and unselectable corpus-wide', () => {
  const gain = { 48: {}, 49: {} };
  const selects = [];
  let n15 = 0;
  for (const [, scn] of scenario.byScene) {
    for (const c of scn.functions.chunks) {
      let dec;
      try { dec = [...decodeRoP4Function(c.hex, { mapId: 0, chunkId: c.id })]; } catch { continue; }
      for (const n of dec) {
        if (n.opcode === 48 || n.opcode === 49) {
          const id = [...n.operands][0];
          (gain[n.opcode][id] = gain[n.opcode][id] || []).push(`${scn.id}/F${c.id}@${n.offset}`);
        }
        if (n.opcode === 15) {
          n15 += 1;
          const o = [...n.operands];
          if (!(o[0] === 0 && o[1] === 0)) selects.push(`${scn.id}/F${c.id}@${n.offset} [${o}]`);
        }
      }
    }
  }
  assert.equal(gain[48][4], undefined, 'no op48[4] site corpus-wide');
  assert.equal(gain[49][4], undefined, 'no op49[4] site corpus-wide');
  assert.deepEqual(gain[48][3].slice(0, 3), ['1/F47@63', '33/F39@63', '103/F14@22']);
  assert.ok(!selects.some((s) => s.endsWith('[1,3]') || s.endsWith('[0,3]')),
    `no op15 select of item 3, got ${JSON.stringify(selects)}`);
  assert.ok(!selects.some((s) => /\[1,4\]/.test(s)), 'no op15 select of item 4 either');
  assert.deepEqual(selects, ['3/F7@112 [1,12]', '44/F4@43 [1,146]', '151/F2@9 [1,112]']);
  assert.ok(n15 >= 86, `op15 census intact (${n15})`);
});

/* ---------------- effect vs state: op48 writes slots, cond 14 reads gd+0x1852 ---------------- */

test('rop4 item3: op48[3] gain alone never satisfies the cond-14 gate', () => {
  const g = { itemSlots: [], useData: [-1, -1, -1], cursorType: 0 };
  gainItem4(g, 3);
  assert.ok(hasItem4(g, 3), 'item 3 held (slots cell)');
  assert.equal(getUseItem4(g), -1, 'use-item cell gd+0x1852 untouched by the gain');
  assert.equal(g.cursorType, 0, 'cursor type untouched by the gain');
  const cond14 = (game, operand) => ((game.cursorType & 0xff) === 1) && ((operand & 0xff) === (game.useData[0] | 0));
  assert.equal(cond14(g, 3), false, 'C7 arm0 gate still closed after op48[3] alone');
  const { selected } = selectItem4(g, 3);
  assert.equal(selected, true, 'op15[1,3] bridge selects once held');
  assert.equal(getUseItem4(g), 3, 'bridge writes gd+0x1852');
  assert.equal(cond14(g, 3), true, 'gate opens only after gain + select');
});

test('rop4 item3: sw38 half of C10 arm0 is writable in-scene (only the item half is dead)', () => {
  const writers = [...opsOf(4)].filter((n) => n.opcode === 112).map((n) => [[...n.operands], n.offset]);
  assert.deepEqual(writers, [[[38, 0, 1], 81]], 's1/F4@81 op112[38,0,1]');
});
