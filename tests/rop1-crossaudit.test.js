/** RoP1 cross-audit guards — pin the four RoP2/RoP3 defect classes as
 *  non-regressable facts.
 *
 * Settled read-only against libroomofprey1.arm32; full findings in
 * .analysis/rop1/crossaudit.md. This file adds NO source changes and asserts
 * only RoP1's current correct behaviour:
 *
 * 1. dispatch/widths  — every corpus condition/function chunk still decodes to
 *    exact EOF with the RoP1 width tables (an off-by-one dispatch numbering
 *    would desync the ground-truth-corpus decoder), and the native anchor
 *    constants used by the corrected EventMgr_onFunctions @0x388a0 /
 *    EventMgr_onConditions @0x38cc8 tables are pinned.
 * 2. domain fingerprint — across the WHOLE scenario corpus (public/assets/
 *    maps.json), each condition code / function opcode's operand domain stays
 *    inside its label's documented bounds; the canonical "small enum vs dense
 *    id" contradiction is asserted per code.
 * 3. per-part anchor — RoP1 native SS_DrawSpriteFrame @0x5d24c hardcodes anchor
 *    9 (top-left, NEVER 0x12), so drawSpriteParts must place each part at
 *    origin + (x, y) with no half-size subtraction.
 * 4. alpha domains — RoP1's DM layer is a 0..255 BYTE domain; no RoP1 render
 *    site may divide a globalAlpha by 100.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseConditionChunk, decodeFunctionChunk } from '../src/game/script.js';
import {
  FUNCTION_WIDTHS, CONDITION_WIDTHS, FUNCTION_OPCODE_MAX, CONDITION_CODE_MAX,
} from '../src/game/script.js';
import { Renderer } from '../src/render/renderer.js';
import { applyAnchor, ANCHOR_TOP_LEFT, ANCHOR_CENTER } from '../src/render/anchors.js';
import { HUD_BACKING_ALPHA } from '../src/render/native-hud.js';
import { NAMEBOX_FILL_ALPHA } from '../src/render/scene.js';
import { MINIMAP_DIMMER_ALPHA } from '../src/game/minimap.js';

const root = new URL('../', import.meta.url);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf-8'));
const hexToBytes = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (b) => parseInt(b, 16));

/** Decode the whole corpus once and return per-code operand domains. */
function fingerprintCorpus() {
  const condCounts = new Array(16).fill(0);
  const funcCounts = new Array(60).fill(0);
  const condSlots = Array.from({ length: 16 }, () => []);
  const funcSlots = Array.from({ length: 60 }, () => []);
  let condErrors = 0;
  let funcErrors = 0;
  for (const map of mapsJson.maps) {
    const functionCount = map.functions.chunks.length;
    for (const chunk of map.conditions.chunks) {
      if (chunk.length === 0) continue;
      let nodes;
      try {
        nodes = parseConditionChunk(hexToBytes(chunk.hex), functionCount, { mapId: map.id, chunkId: chunk.id });
      } catch { condErrors += 1; continue; }
      const walk = (list) => {
        for (const node of list) {
          if (node.kind === 'cond') {
            condCounts[node.code] += 1;
            Array.from(node.operands).forEach((v, i) => ((condSlots[node.code][i] ??= new Set()).add(v)));
          } else if (node.kind === 'branch') {
            for (const branch of node.branches) walk(branch);
          }
        }
      };
      walk(nodes);
    }
    for (const chunk of map.functions.chunks) {
      if (chunk.length === 0) continue;
      let instructions;
      try {
        instructions = decodeFunctionChunk(hexToBytes(chunk.hex), { mapId: map.id, chunkId: chunk.id });
      } catch { funcErrors += 1; continue; }
      for (const ins of instructions) {
        funcCounts[ins.opcode] += 1;
        Array.from(ins.operands).forEach((v, i) => ((funcSlots[ins.opcode][i] ??= new Set()).add(v)));
      }
    }
  }
  return { condCounts, funcCounts, condSlots, funcSlots, condErrors, funcErrors };
}

const fp = fingerprintCorpus();
const valuesOf = (slots, code, slot) => [...(slots[code][slot] ?? [])];

test('class 1/2 — the whole RoP1 corpus decodes to exact EOF with the width tables', () => {
  assert.equal(FUNCTION_WIDTHS.length, FUNCTION_OPCODE_MAX + 1);
  assert.equal(CONDITION_WIDTHS.length, CONDITION_CODE_MAX + 1);
  assert.equal(FUNCTION_OPCODE_MAX, 59);
  assert.equal(CONDITION_CODE_MAX, 15);
  assert.equal(fp.condErrors, 0, 'condition chunks must decode cleanly');
  assert.equal(fp.funcErrors, 0, 'function chunks must decode cleanly');
  assert.ok(mapsJson.maps.length >= 70, 'corpus present');
});

test('class 2 — condition operand domains agree with their labels', () => {
  // cond 0 edge slot: natively a slot 0..3 (vm.js case 0 rejects slot > 3).
  for (const slot of valuesOf(fp.condSlots, 0, 0)) {
    assert.ok(slot <= 3, `cond 0 edge slot ${slot} exceeds 3`);
  }
  // cond 6 cursor-type equality: a two-value cursor enum, NOT an item/map id.
  assert.ok(fp.condCounts[6] > 0, 'cond 6 present in corpus');
  assert.deepEqual([...valuesOf(fp.condSlots, 6, 0)].sort(), [0, 1]);
  // cond 7 clear-count minimum is a single small threshold.
  assert.ok(fp.condCounts[7] > 0, 'cond 7 present in corpus');
  assert.deepEqual(valuesOf(fp.condSlots, 7, 0), [1]);
  // cond 11/12/13 event/under/trigger predicates are bytes (255 = ignore).
  for (const code of [11, 12, 13]) {
    for (let i = 0; i < fp.condSlots[code].length; i += 1) {
      for (const v of valuesOf(fp.condSlots, code, i)) {
        assert.ok(v <= 255, `cond ${code}[${i}] = ${v} is not a byte`);
      }
    }
  }
  // cond 12's ignored operands are always the 255 sentinel.
  assert.ok(fp.condCounts[12] > 0, 'cond 12 present in corpus');
  assert.deepEqual(valuesOf(fp.condSlots, 12, 1), [255]);
  assert.deepEqual(valuesOf(fp.condSlots, 12, 2), [255]);
});

test('class 2 — function operand domains agree with their labels', () => {
  // op 17 load u/RPE{id}: resource ids 0..12.
  assert.ok(fp.funcCounts[17] > 0, 'op 17 present in corpus');
  for (const v of valuesOf(fp.funcSlots, 17, 0)) assert.ok(v <= 12, `op 17 id ${v} > 12`);
  // op 18 game-over handoff: a small set of gameover screen ids.
  assert.ok(fp.funcCounts[18] > 0, 'op 18 present in corpus');
  for (const v of valuesOf(fp.funcSlots, 18, 0)) assert.ok(v <= 17, `op 18 gameover ${v} > 17`);
  // op 25 deferred map transition: map ids.
  assert.ok(fp.funcCounts[25] > 0, 'op 25 present in corpus');
  for (const v of valuesOf(fp.funcSlots, 25, 0)) assert.ok(v <= 255 && v >= 0);
  // op 35 portrait dialogue: a packed face/speaker, a small motion enum, a text id.
  assert.ok(fp.funcCounts[35] > 0, 'op 35 present in corpus');
  for (const v of valuesOf(fp.funcSlots, 35, 1)) assert.ok(v >= 1 && v <= 10, `op 35 motion ${v}`);
  // op 37 textbox+speaker: profile ids incl. the 255 "none" sentinel.
  assert.ok(fp.funcCounts[37] > 0, 'op 37 present in corpus');
  for (const v of valuesOf(fp.funcSlots, 37, 0)) {
    assert.ok(v === 255 || v <= 110, `op 37 profileId ${v} outside the labelled domain`);
  }
  // op 54 ending unlock: within the RoP1 ending bank (maxId 17).
  assert.ok(fp.funcCounts[54] > 0, 'op 54 present in corpus');
  for (const v of valuesOf(fp.funcSlots, 54, 0)) assert.ok(v <= 17, `op 54 ending ${v} > 17`);
  // Every function operand is a u8 read (session/kind/index domains all fit a byte).
  for (let op = 0; op < 60; op += 1) {
    for (let i = 0; i < fp.funcSlots[op].length; i += 1) {
      for (const v of valuesOf(fp.funcSlots, op, i)) {
        assert.ok(v >= 0 && v <= 255, `op ${op}[${i}] = ${v} is not a byte`);
      }
    }
  }
});

test('class 3 — RoP1 sprite parts use the native anchor 9 top-left, never 0x12', () => {
  // Native anchor facts: 9 subtracts nothing; 0x12 subtracts both half-sizes.
  assert.equal(ANCHOR_TOP_LEFT, 9);
  assert.equal(ANCHOR_CENTER, 0x12);
  assert.deepEqual(applyAnchor(100, 100, 10, 10, ANCHOR_TOP_LEFT), [100, 100]);
  assert.deepEqual(applyAnchor(100, 100, 10, 10, ANCHOR_CENTER), [95, 95]);

  const draws = [];
  const ctx = {
    globalAlpha: 1,
    drawImage: (source, x, y) => draws.push({ source, x, y }),
  };
  const renderer = new Renderer({ getContext: () => ctx });
  const images = [{ width: 10, height: 10 }, { width: 8, height: 6 }];
  const parts = [{ image: 0, x: 5, y: -3 }, { image: 1, x: -4, y: 2 }];
  renderer.drawSpriteParts(images, parts, 100, 100, 1);
  assert.deepEqual(draws, [
    { source: images[0], x: 105, y: 97 }, // 100+5, 100-3 — NOT 100 / 96.5
    { source: images[1], x: 96, y: 102 }, // 100-4, 100+2
  ]);
  // The part's own size must never shift it (that is the RoP2/RoP3 0x12 bug).
  assert.notEqual(draws[0].x, 100);
  assert.notEqual(draws[0].y, 98);
});

test('class 4 — RoP1 alpha constants are byte-scaled 0..1, not percents', () => {
  for (const [name, value] of [
    ['HUD_BACKING_ALPHA', HUD_BACKING_ALPHA],
    ['MINIMAP_DIMMER_ALPHA', MINIMAP_DIMMER_ALPHA],
    ['NAMEBOX_FILL_ALPHA', NAMEBOX_FILL_ALPHA],
  ]) {
    assert.ok(value >= 0 && value <= 1, `${name}=${value} must be a 0..1 canvas fraction`);
  }
  // 150/255 and 200/255 and 180/255 are byte fractions; 150/100 etc. would be > 1.
  assert.equal(HUD_BACKING_ALPHA, 150 / 255);
  assert.equal(MINIMAP_DIMMER_ALPHA, 200 / 255);
  assert.equal(NAMEBOX_FILL_ALPHA, 180 / 255);

  // No RoP1 render module may put a percent into a globalAlpha slot. RoP2/RoP3
  // modules legitimately use /100 (their DM_FillRectAlphaRGB is percent); the
  // RoP1 files must not.
  const rop1RenderFiles = [
    'src/render/renderer.js', 'src/render/scene.js', 'src/render/title.js',
    'src/render/native-hud.js', 'src/render/native-menu.js',
    'src/render/native-menu-overview.js', 'src/render/native-secondary-menu.js',
    'src/render/native-acquisition.js', 'src/render/native-credits.js',
    'src/render/native-gameover.js', 'src/render/native-choice.js',
    'src/render/native-title-menu.js', 'src/render/native-cursor.js',
    'src/render/native-common-notice.js', 'src/render/native-startup-splash.js',
  ];
  for (const file of rop1RenderFiles) {
    const text = readFileSync(new URL(file, root), 'utf-8');
    for (const [lineNo, line] of text.split('\n').entries()) {
      if (!line.includes('globalAlpha')) continue;
      assert.ok(!/\/\s*100\b/.test(line),
        `${file}:${lineNo + 1} divides globalAlpha by 100 (RoP1 is a byte domain): ${line.trim()}`);
    }
  }
});