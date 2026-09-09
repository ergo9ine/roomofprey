/** GAME-PACK 2 (RoP2) sprite renderer model tests — parser reproduction of
 * `.analysis/rop2/spec-sprites/sprites-parsed.json`, frame/motion semantics
 * (SP_drawSprite @0x71fc4, Objects_drawObject @0x6d6b4) and the documented
 * quirks (cell-word spill, last-cell-wins colX, 9B-wide / 0x7F-skip parts).
 *
 * The original record .bin payloads are not in the worktree, so wire bytes
 * are re-synthesized from the byte-verified part dumps in parsed-raw.json
 * (every part carries its exact `hex`); synthesis is proven identical to the
 * shipped corpus by matching each record's `sha256`/`byteLength` BEFORE the
 * JS parser is run over it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  parseSpriteRecord, getMaxFrame, getCell, cellWordIndex,
  createMotionState, resolveDrawnCell, advanceMotion,
  drawSpriteCell, stepSprite, simulateRuntimeCollision,
  resolvePartImage, firstNonEmptyCell, cellHasDrawables,
  IMAGE_CHILD_STRIDE, EFFECT_MODE, DRAW_FLAGS, ROOM_DRAW_FLAGS,
} from '../src/render/rop2/sprite.js';
import {
  loadRoP2Sprites, loadRoP2ParsedSprites, imageChildAddress, imageOfDefinition,
} from '../src/resources/rop2/sprites.js';
import { applyAnchor } from '../src/render/anchors.js';

const specDir = fileURLToPath(new URL('../.analysis/rop2/spec-sprites/', import.meta.url));
const parsed = JSON.parse(fs.readFileSync(specDir + 'sprites-parsed.json', 'utf8'));
const rawDump = JSON.parse(fs.readFileSync(specDir + 'parsed-raw.json', 'utf8'));
const manifest = JSON.parse(fs.readFileSync(
  fileURLToPath(new URL('../.analysis/rop2/assets/manifest.json', import.meta.url)), 'utf8'));
const audit = JSON.parse(fs.readFileSync(
  fileURLToPath(new URL('../.analysis/rop2/assets/sprites.json', import.meta.url)), 'utf8'));

const byName = new Map(parsed.sprites.map((s) => [s.name, s]));
const byte = (v) => (v < 0 ? v + 256 : v);

/** Rebuild one definition's exact wire bytes from the byte-verified part dump. */
function synthesizeRecordBytes(def) {
  const raw = rawDump[def.name];
  assert.ok(raw, `parsed-raw.json has ${def.name}`);
  const out = [];
  out.push(def.header.flagsByte, ...def.header.table, def.header.actionCount);
  for (let g = 0; g < def.actions.length; g += 1) {
    const act = def.actions[g];
    out.push(byte(act.dirCount));
    if (act.empty) continue;
    const rawDirs = raw.actions[g];
    assert.equal(rawDirs.length, act.dirCount, `${def.name} action ${g} dir count`);
    for (let j = 0; j < act.dirs.length; j += 1) {
      const dir = act.dirs[j];
      out.push(dir.cellCount);
      const rawCells = rawDirs[j];
      assert.equal(rawCells.length, dir.cellCount, `${def.name} a${g}d${j} cell count`);
      for (let k = 0; k < dir.cells.length; k += 1) {
        const cell = dir.cells[k];
        out.push(byte(rawCells[k].F));
        assert.equal(rawCells[k].i, k);
        assert.equal(rawCells[k].parts.length, cell.parts.length, `${def.name} a${g}d${j}c${k}`);
        for (const part of rawCells[k].parts) {
          assert.match(part.hex, /^([0-9a-f]{2})+$/);
          for (let q = 0; q < part.hex.length / 2; q += 1) {
            out.push(parseInt(part.hex.slice(q * 2, q * 2 + 2), 16));
          }
        }
        if (def.header.hasCollision) {
          assert.ok(cell.box, `${def.name} a${g}d${j}c${k} missing box`);
          out.push(byte(cell.box.colX));
          if (cell.box.colX !== -1) out.push(byte(cell.box.colY), byte(cell.box.colW), byte(cell.box.colH));
        } else {
          assert.equal(cell.box, null);
        }
      }
    }
  }
  return Uint8Array.from(out);
}

/** Project a parsed part down to the fields sprites-parsed.json records. */
function projectPart(part) {
  if (part.skip) return { skip: true };
  const out = { type: part.type, child: part.child, x: part.x, y: part.y };
  if (part.wide) {
    out.wide = true;
    out.param = part.param;
    out.effectArgs = part.effectArgs;
  }
  return out;
}

function projectCell(cell) {
  return {
    index: cell.index,
    wordIndex: cell.wordIndex,
    blobOffset: cell.blobOffset,
    partCount: cell.partCount,
    parts: cell.parts.map(projectPart),
    box: cell.box,
  };
}

test('corpus fixtures are staged byte-verified (351 definitions, exact EOF)', () => {
  assert.equal(parsed.format, 'roomofprey2-sprites-parsed-v1');
  assert.equal(parsed.summary.definitions, 351);
  assert.equal(parsed.summary.parsedExact, 351);
  assert.deepEqual(parsed.summary.byFamily, { s: 58, sao: 51, sno: 242 });
  assert.equal(parsed.summary.collisionDefinitions, 242);
});

test('parser reproduces sprites-parsed.json for all 351 definitions (byte-exact wire + deep-equal)', () => {
  let reproduced = 0;
  for (const def of parsed.sprites) {
    const bytes = synthesizeRecordBytes(def);
    // synthesis is provably the shipped record: exact length and sha256
    assert.equal(bytes.length, def.byteLength, `${def.name} byte length`);
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), def.sha256, `${def.name} sha256`);
    assert.equal(def.status, 'parsed-exact-eof');

    const record = parseSpriteRecord(bytes, def.name);
    assert.ok(record.exactEof, `${def.name}: parser must consume to exact EOF`);
    assert.equal(record.consumed, def.byteLength);
    assert.deepEqual(record.header, def.header, `${def.name} header`);
    assert.equal(record.actions.length, def.actionCount, `${def.name} action count`);

    const cells = [];
    for (const act of record.actions) for (const dr of act.dirs) cells.push(...dr.cells.map(projectCell));
    const wantCells = [];
    for (const act of def.actions) for (const dr of act.dirs) wantCells.push(...dr.cells.map(projectCell));
    assert.deepEqual(record.actions.map((a) => ({ index: a.index, dirCount: a.dirCount, empty: a.empty })),
      def.actions.map((a) => ({ index: a.index, dirCount: a.dirCount, empty: a.empty })), `${def.name} action shapes`);
    for (let a = 0; a < def.actions.length; a += 1) {
      assert.deepEqual(record.actions[a].dirs.map((d) => ({ index: d.index, cellCount: d.cellCount })),
        def.actions[a].dirs.map((d) => ({ index: d.index, cellCount: d.cellCount })), `${def.name} action ${a} dirs`);
    }
    assert.deepEqual(cells, wantCells, `${def.name} cells/parts/boxes`);
    const cellTotal = cells.length;
    assert.equal(cellTotal, def.cellTotal, `${def.name} cellTotal`);
    assert.equal(cells.reduce((n, c) => n + c.parts.length, 0), def.partTotal, `${def.name} partTotal`);
    assert.equal(record.partStreamOrigin, rawDump[def.name].partStreamOrigin, `${def.name} part-stream origin`);
    reproduced += 1;
  }
  assert.equal(reproduced, 351, 'JS parser reproduces every definition');
});

test('part grammar census matches the spec (narrow/wide/skip totals, slot byte always 0)', () => {
  let narrow = 0;
  let wide = 0;
  let skip = 0;
  const slots = new Set();
  for (const def of parsed.sprites) {
    for (const act of def.actions) for (const dr of act.dirs) for (const cell of dr.cells) {
      for (const part of cell.parts) {
        if (part.skip) skip += 1;
        else if (part.wide) wide += 1;
        else narrow += 1;
      }
    }
  }
  for (const def of parsed.sprites) {
    const record = parseSpriteRecord(synthesizeRecordBytes(def), def.name);
    for (const act of record.actions) for (const dr of act.dirs) for (const cell of dr.cells) {
      for (const part of cell.parts) if (!part.skip) slots.add(part.image);
    }
  }
  assert.deepEqual([narrow, wide, skip], [18702, 8684, 283], 'spec §6 part census');
  assert.deepEqual([...slots], [0], 'image slot byte b0&0x1F is always 0 (single image block)');
});

test('motion model: getMaxFrame, draw-time clamp to cell 0, object freeze at last cell', () => {
  const record = parseSpriteRecord(synthesizeRecordBytes(byName.get('s/SPR_EVT_00')), 's/SPR_EVT_00');
  assert.equal(getMaxFrame(record, 2, 0), 75, 'cellCount 76 -> last cell 75 (SP_getMaxFrame @0x719b4)');
  assert.equal(getMaxFrame(record, 99, 0), -1, 'invalid action');
  assert.equal(getMaxFrame(record, 0, 1), -1, 'dir beyond dirCount');
  assert.equal(resolveDrawnCell(record, 2, 0, 200).drawnCell, 0, 'overrun cell draws 0 (0x72024-0x72058)');
  assert.equal(resolveDrawnCell(record, 2, 0, -1).drawnCell, 0, 'negative cell draws 0');

  // synthetic 3-cell anim exercises the Objects_drawObject kind-3 path
  const wire = Uint8Array.from([0x01, 0x00, 0x01, 0x01, 0x03,
    0x01, 0x00, 0x00, 0x01, 0x01, // cell0 part
    0x01, 0x00, 0x00, 0x01, 0x01, // cell1 part
    0x01, 0x00, 0x00, 0x01, 0x01]); // cell2 part
  const anim = parseSpriteRecord(wire, 'synth3');
  assert.equal(getMaxFrame(anim, 0, 0), 2);
  const state = createMotionState();
  const drawn = [];
  for (let t = 0; t < 8; t += 1) drawn.push(stepSprite(anim, state, [[{ width: 1, height: 1 }]], {}).drawnCell);
  assert.deepEqual(drawn, [0, 1, 2, 2, 2, 2, 2, 2], 'advance then clamp+hold-freeze at maxFrame (0x6d810-0x6d874)');
  assert.equal(state.hold, 0xff, 'hold byte set once the end is reached');
  assert.equal(state.cell, 2, 'object path clamps the counter to maxFrame');

  // animate=false freezes the walk (r8 parameter path, 0x6d7f8)
  const paused = createMotionState();
  advanceMotion(paused, anim, 0, 0, 0, { kind: 'object', animate: false });
  assert.deepEqual(paused, { cell: 0, hold: 0, drawnCell: 0 });
});

test('motion model: cursor path advances every other tick and loops on overrun (0x6d97c-0x6d9f0)', () => {
  const wire = Uint8Array.from([0x01, 0x00, 0x01, 0x01, 0x02,
    0x01, 0x00, 0x00, 0x01, 0x01, // cell0
    0x01, 0x00, 0x00, 0x01, 0x01]); // cell1
  const anim = parseSpriteRecord(wire, 'cursor2');
  const state = createMotionState();
  const drawn = [];
  // MainFrame flags bit0 set -> advance skipped (every-other-tick motion)
  drawn.push(stepSprite(anim, state, null, { kind: 'cursor', gateOpen: false }).drawnCell);
  drawn.push(stepSprite(anim, state, null, { kind: 'cursor', gateOpen: false }).drawnCell);
  assert.deepEqual(drawn, [0, 0], 'gate closed holds the frame');
  // open gate alternately: 0 -> 1 -> (overrun 2 clamps to 0) -> loops
  const seq = [];
  for (let t = 0; t < 6; t += 1) {
    seq.push(stepSprite(anim, state, null, { kind: 'cursor', gateOpen: t % 2 === 0 }).drawnCell);
  }
  assert.equal(state.hold, 0xff, 'hold byte set at the first overrun (no counter rewrite - quirk)');
  assert.ok(seq.slice(-4).every((v) => v === 0 || v === 1), 'cursor keeps cycling cells, never freezes');
});

test('quirk: cell word spill for cell >= 50 (wordIndex 50*dir+cell)', () => {
  let spill = 0;
  let maxCell = 0;
  for (const def of parsed.sprites) {
    for (const act of def.actions) {
      for (const dr of act.dirs) {
        for (const cell of dr.cells) {
          assert.equal(cell.wordIndex, cellWordIndex(dr.index, cell.index));
          if (cell.index >= 50) {
            spill += 1;
            // spill is harmless only while the NEXT dir is unused (native quirk)
            assert.ok(dr.index + 1 >= act.dirCount || act.dirs[dr.index + 1].cellCount === 0,
              `${def.name}: spill cell ${cell.index} of dir ${dr.index} with a live next dir`);
          }
          maxCell = Math.max(maxCell, cell.index + 1);
        }
      }
    }
  }
  assert.equal(spill, 117, 'spec §0: 117 spill cells in the corpus');
  assert.equal(maxCell, 76, 'max cellCount 76');
});

test('quirk: collision runtime arrays - last-cell-wins colX, first-cell-wins colY/W/H', () => {
  // wire: flags 0x81 (collision, table 1), G=2;
  // action0: 1 dir, 2 cells with DIFFERENT boxes; action1: 1 dir, 1 cell colX=-1.
  const part = [0x00, 0x00, 0x00, 0x00]; // narrow child0 (0x00,0x20,0x40 share layout)
  const wire = Uint8Array.from([
    0x81, 0x00, 0x02,        // hasCollision, table[0], G=2
    0x01, 0x02,              // action0: 1 dir, 2 cells
    0x01, ...part,           // cell0
    5, 6, 7, 8,              // box colX=5 != -1 -> refreshes X,Y,W,H
    0x01, ...part,           // cell1
    9, 10, 11, 12,           // box colX=9: refreshes colX only (k>0 never refreshes YWH)
    0x01, 0x01,              // action1: 1 dir, 1 cell
    0x01, ...part,           // its cell
    0xff,                    // box colX=-1 -> "no box" single byte
  ]);
  const record = parseSpriteRecord(wire, 'synthCol');
  assert.ok(record.exactEof);
  assert.deepEqual(record.actions[0].dirs[0].cells[0].box, { colX: 5, colY: 6, colW: 7, colH: 8 });
  assert.deepEqual(record.actions[0].dirs[0].cells[1].box, { colX: 9, colY: 10, colW: 11, colH: 12 });
  assert.deepEqual(record.collision[0], { colX: 9, colY: 6, colW: 7, colH: 8 },
    'colX last-cell-wins; colY/W/H refresh only at k==0 with colX != -1');
  assert.deepEqual(record.collision[1], { colX: -1, colY: 0, colW: 0, colH: 0 });
  assert.equal(simulateRuntimeCollision(record)[0].colX, 9);

  // cross-check the rule against real corpus records: recompute from the wire boxes
  let checked = 0;
  for (const def of parsed.sprites) {
    if (!def.header.hasCollision) continue;
    const rec = parseSpriteRecord(synthesizeRecordBytes(def), def.name);
    for (const act of def.actions) {
      assert.deepEqual(rec.collision[act.index], recordCollision(def, act.index),
        `${def.name} action ${act.index} runtime collision arrays`);
      checked += 1;
    }
  }
  assert.ok(checked > 500, `exercised the rule on ${checked} real actions`);
});

/** Independent runtime-array recomputation from the JSON (test-side oracle). */
function recordCollision(def, actionIndex) {
  const act = def.actions[actionIndex];
  let colX = 0;
  let colY = 0;
  let colW = 0;
  let colH = 0;
  for (const dr of act.dirs) for (const cell of dr.cells) {
    colX = cell.box.colX;
    if (cell.index === 0 && cell.box.colX !== -1) {
      colY = cell.box.colY;
      colW = cell.box.colW;
      colH = cell.box.colH;
    }
  }
  return { colX, colY, colW, colH };
}

test('part encodings: 9B wide effect (mode from final byte, spec-deviation cited), 0x7F skip, narrow types', () => {
  const cctr = parseSpriteRecord(synthesizeRecordBytes(byName.get('s/SPR_CCTR')), 's/SPR_CCTR');
  const first = cctr.actions[0].dirs[0].cells[0].parts[0];
  assert.equal(first.wide, true);
  assert.equal(first.child, 0);
  assert.deepEqual({ x: first.x, y: first.y }, { x: -82, y: -107 });
  // raw hex c0 00 ae 95 1b 1b 5a ff 12: param 27, effectArgs 1b5aff12, tail 0x12
  assert.equal(first.param, 27);
  assert.equal(first.effectArgs, '1b5aff12');
  assert.equal(first.mode, EFFECT_MODE[0x12 & 3], 'wide mode = final byte & 3 (SP_drawSprite 0x72124 ldrb [r4,lr])');
  assert.equal(first.mode, 4);
  assert.equal(first.scale, 0x12 >> 2);
  assert.equal(first.type, 2);
  assert.deepEqual([first.p5, first.p6, first.p7, first.p8], [0x1b, 0x5a, 0xff, 0x12]);

  const c0 = parseSpriteRecord(synthesizeRecordBytes(byName.get('s/SPR_C_0')), 's/SPR_C_0');
  let sawSkip = false;
  let sawWide = false;
  for (const act of c0.actions) for (const dr of act.dirs) for (const cell of dr.cells) {
    for (const part of cell.parts) {
      if (part.skip) { sawSkip = true; assert.equal(part.child, undefined); }
      if (part.wide) sawWide = true;
    }
  }
  assert.ok(sawSkip, 's/SPR_C_0 contains 0x7F skip records');
  assert.ok(sawWide);

  // narrow type mapping: b0 0x00/0x20/0x40 -> type 0/1/2
  const narrowWire = Uint8Array.from([0x01, 0x00, 0x01, 0x01, 0x01,
    0x03,
    0x00, 0x0a, 0x02, 0xfd,
    0x20, 0x01, 0x05, 0x06,
    0x40, 0x02, 0x08, 0xf9]);
  const narrow = parseSpriteRecord(narrowWire, 'narrow3');
  assert.ok(narrow.exactEof);
  const parts = narrow.actions[0].dirs[0].cells[0].parts;
  assert.deepEqual(parts.map((p) => p.type), [0, 1, 2]);
  assert.deepEqual(parts.map((p) => [p.x, p.y]), [[2, -3], [5, 6], [8, -7]]);
});

test('draw commands: cell parts resolve to the paired container child (images[slot]+child*16)', () => {
  const corpus = loadRoP2ParsedSprites(parsed, manifest);
  assert.equal(corpus.definitionCount, 351);
  assert.equal(corpus.parsedExact, 351);
  const def = byName.get('sno/SPR_NO_00');
  assert.equal(corpus.pairedImageOf('sno/SPR_NO_00'), 'ino/IMG_NO_00');
  assert.equal(corpus.containerChildCount('ino/IMG_NO_00'), 1);

  const record = parseSpriteRecord(synthesizeRecordBytes(def), def.name);
  const children = [{ pixels: 'a', width: 32, height: 8 }];
  const frame = drawSpriteCell(record, [{ children }], { action: 0, dir: 0, cell: 0, x: 100, y: 50 });
  assert.equal(frame.drawnCell, 0);
  assert.deepEqual(frame.box, { colX: -17, colY: -8, colW: 34, colH: 13 }, 'per-cell wire box travels with the frame');
  assert.equal(frame.parts.length, 1);
  const cmd = frame.parts[0];
  assert.equal(cmd.op, 'drawEffect');
  assert.equal(cmd.child, 0);
  assert.equal(cmd.childByteOffset, 0 * IMAGE_CHILD_STRIDE);
  assert.equal(imageChildAddress(5), 80);
  assert.equal(cmd.container.children[0].pixels, 'a');
  assert.equal(cmd.width, 32);
  assert.equal(cmd.height, 8);
  assert.equal(cmd.x, 100 - 1);
  assert.equal(cmd.y, 50 - 1);
  // wide part 8000ffff191900ff00: p4=25, p5=0x19, p6=0, p7=0xff, p8=0
  assert.deepEqual(cmd.effectParams, { arg4: 25 << 2, arg5: 0x19 << 2, arg6: 0, arg7: 0xff, p8: 0x00 });
  assert.equal(cmd.mode, 0x10, 'p8=0 -> effect mode 0x10');

  // cell with F=0 draws nothing but is still a valid clamped target
  const empty = drawSpriteCell(record, [{ children }], { action: 1, dir: 0, cell: 0 });
  assert.deepEqual(empty.parts, []);
  assert.equal(empty.drawnCell, 0);
  assert.equal(empty.box.colX, -1);

  // sticky resolution: null slot falls back to the previous part's container
  const res = resolvePartImage([null], { image: 0, child: 1 }, 'PREV');
  assert.equal(res.container, 'PREV');

  // child addressing beyond the container children is reported unresolved (bounds guard)
  assert.equal(resolvePartImage([[{ width: 2, height: 2 }]], { image: 0, child: 4 }).container !== null, true);
  assert.equal(resolvePartImage([[{ width: 2, height: 2 }]], { image: 0, child: 4 }).childRecord, null);
});

test('draw commands: per-part mirror + wide effect transform fields (0x72274-0x72284, 0x72114-0x721a0)', () => {
  const children = [{ width: 8, height: 8 }, { width: 4, height: 4 }];
  const images = [{ children }];

  // narrow types 0/1/2 -> DM_DrawImage flip 0x10 / DM_DrawImageMirror 8 / 4
  // (the 0x12 SP_drawSprite hardcodes is the a9 ANCHOR, modelled as
  // NARROW_OPS-independent base.anchor = PART_ANCHOR)
  const narrowWire = Uint8Array.from([0x01, 0x00, 0x01, 0x01, 0x01,
    0x03,
    0x00, 0x0a, 0x02, 0xfd,
    0x20, 0x01, 0x05, 0x06,
    0x40, 0x02, 0x08, 0xf9]);
  const narrow = drawSpriteCell(parseSpriteRecord(narrowWire, 'narrow3'), images, { x: 40, y: 20 });
  assert.equal(narrow.parts.length, 3);
  assert.deepEqual(narrow.parts.map((p) => p.op), ['drawImage', 'drawImageMirror', 'drawImageMirror']);
  assert.deepEqual(narrow.parts.map((p) => p.mode), [0x10, 8, 4], 'NARROW_OPS flip-slot bytes (0x72280-0x72284, 0x72364; 0x12 was the anchor arg, now base.anchor)');
  assert.deepEqual(narrow.parts.map((p) => p.mirror), [false, true, true], 'per-part mirror flag');
  assert.deepEqual(narrow.parts.map((p) => p.image), [0, 0, 0], 'images[b0&0x1F] slot alias for drawSpriteParts');
  assert.deepEqual(narrow.parts.map((p) => [p.x, p.y]), [[42, 17], [45, 26], [48, 13]]);
  assert.deepEqual(narrow.parts.map((p) => p.childByteOffset), [10 * 16, 1 * 16, 2 * 16], 'images[slot]+child*16 binding kept');
  assert.deepEqual(narrow.parts.map((p) => p.child), [10, 1, 2]);
  assert.equal(narrow.parts.every((p) => p.container === images[0]), true, 'sticky container resolves for all parts (0x72258)');

  // wide parts: DM_DrawEffect transform fields from p4..p8 (0x72114-0x721a0).
  // s/SPR_CCTR cell0 is eight wide parts, tails 0x12/0x10/0x11 -> flip/plain/flip.
  const p2mode = (p) => ({ mode: p.mode, mirror: p.mirror });
  const cctr = parseSpriteRecord(synthesizeRecordBytes(byName.get('s/SPR_CCTR')), 's/SPR_CCTR');
  const wide = drawSpriteCell(cctr, images, { x: 0, y: 0 });
  assert.equal(wide.parts.length, 8);
  assert.equal(wide.parts.every((p) => p.op === 'drawEffect'), true);
  assert.deepEqual(wide.parts.map((p) => p.effectParams.p8), [0x12, 0x10, 0x10, 0x10, 0x11, 0x12, 0x10, 0x12]);
  const p0 = wide.parts[0];
  // MOVE (room-paint sweep): alpha is the p7 BYTE (alpha255), never pinned —
  // p0's p7 happens to be 0xff. Move back means: p7 stops reaching
  // GM_DrawEffectClip (0x72190).
  assert.deepEqual({ mode: p0.mode, scale: p0.scale, mirror: p0.mirror, alpha255: p0.alpha255 },
    { mode: 4, scale: 4, mirror: true, alpha255: 255 }, 'p8=0x12 -> selector 2 -> mode 4 (flip), scale p8>>2=4, p7 alpha byte');
  assert.equal(p0.angle, 180, 'p6<<1 rotation degrees (0x72150)');
  assert.equal(p0.transposed, false, '180 does not transpose');
  assert.deepEqual([p0.boxW, p0.boxH], [p0.anchorWidth, p0.anchorHeight], 'untransposed footprint == scaled box');
  assert.deepEqual([p0.left, p0.top], applyAnchor(p0.x, p0.y, p0.boxW, p0.boxH, 0x12),
    'scaled (108) wide parts are CENTRED (RotateEx leaf re-anchors 0x12 @0x4d698)');
  const p4 = wide.parts[4];
  assert.deepEqual({ mode: p4.mode, scale: p4.scale, mirror: p4.mirror }, { mode: 8, scale: 4, mirror: true },
    'p8=0x11 -> selector 1 -> mode 8 (0x72168)');
  assert.deepEqual(p2mode(wide.parts[1]), { mode: 0x10, mirror: false }, 'p8=0x10 -> selector 0 -> plain 0x10 (0x72148)');
  assert.deepEqual(p0.effectParams, { arg4: 27 << 2, arg5: 0x1b << 2, arg6: 0x5a << 1, arg7: 0xff, p8: 0x12 },
    'size/offset args p4<<2 / p5<<2 / p6<<1 / p7 verbatim (0x7213c/0x72140/0x7214c/0x72150)');
  assert.equal(p0.childByteOffset, 0);
  assert.equal(wide.parts[2].child, 1);
  assert.equal(wide.parts[2].childByteOffset, 16);
  assert.equal(wide.parts[6].child, 1, 'child binding images[slot]+child*16 preserved under effect transforms');
  assert.equal(wide.drawnCell, 0, 'cell 0 is already real content: no redirect');
});

test('first-frame selection: animation starting at cell>0 shows its first real cell', () => {
  // synthetic: 3 cells, cell0 F=0 (empty), cells 1-2 drawable
  const wire = Uint8Array.from([0x01, 0x00, 0x01, 0x01, 0x03,
    0x00,                            // cell0: F=0 empty
    0x01, 0x00, 0x05, 0x01, 0x02,   // cell1: narrow child 5
    0x01, 0x00, 0x06, 0x00, 0x00]); // cell2: narrow child 6
  const rec = parseSpriteRecord(wire, 'leadEmpty');
  assert.equal(getMaxFrame(rec, 0, 0), 2);
  assert.equal(firstNonEmptyCell(rec, 0, 0), 1, 'first real frame at cell 1');
  assert.equal(cellHasDrawables(rec.actions[0].dirs[0].cells[0]), false);

  const images = [{ children: Array.from({ length: 8 }, () => ({ width: 2, height: 2 })) }];
  const frame = drawSpriteCell(rec, images, { cell: 0 });
  assert.equal(frame.drawnCell, 1, 'clamped 0-target redirects to the first real cell');
  assert.equal(frame.parts.length, 1);
  assert.equal(frame.parts[0].child, 5);

  // out-of-range requests keep the native clamp base, then the same selection
  assert.equal(resolveDrawnCell(rec, 0, 0, 200).drawnCell, 0, 'resolveDrawnCell itself stays the raw 0x72024 clamp');
  assert.equal(drawSpriteCell(rec, images, { cell: 200 }).drawnCell, 1, 'overrun + empty cell0 -> first real cell');

  // raw native cell-0 behaviour is still reachable
  const raw = drawSpriteCell(rec, images, { cell: 0, firstFrame: false });
  assert.equal(raw.drawnCell, 0);
  assert.deepEqual(raw.parts, []);

  // motion state syncs with the selected frame: stepSprite continues from it
  const state = createMotionState();
  const stepped = stepSprite(rec, state, images, {});
  assert.equal(stepped.drawnCell, 1);
  assert.equal(state.cell, 2, 'animation advances from the first real cell');

  // all-empty direction stays blank (no redirect target exists)
  assert.equal(firstNonEmptyCell(rec, 0, 1), -1);
  const none = drawSpriteCell(rec, images, { dir: 1 });
  assert.equal(none.drawnCell, 0);
  assert.deepEqual(none.parts, []);

  // corpus: exactly the 11 (action,dir) pairs with leading empty cells
  const expected = [
    ['s/SPR_EVT_05', 0, 18], ['s/SPR_EVT_07', 0, 18], ['s/SPR_EVT_09', 0, 18],
    ['s/SPR_EVT_11', 0, 18], ['s/SPR_EVT_13', 0, 18], ['s/SPR_EVT_15', 0, 18], ['s/SPR_EVT_17', 0, 18],
    ['sao/SPR_AO_00', 2, 1], ['sao/SPR_AO_00', 5, 5],
    ['sao/SPR_AO_28', 1, 16], ['sao/SPR_AO_28', 2, 3],
  ];
  let found = 0;
  for (const def of parsed.sprites) {
    for (const act of def.actions) {
      if (act.empty) continue;
      for (const dr of act.dirs) {
        const first = dr.cells.findIndex((c) => c.partCount > 0 && c.parts.some((p) => p.skip !== true));
        if (first > 0) {
          found += 1;
          assert.ok(expected.some(([n, g, j]) => n === def.name && g === act.index && j === first),
            `${def.name} a${act.index}d${dr.index}: unexpected leading-empty dir (first=${first})`);
        }
      }
    }
  }
  assert.equal(found, expected.length, 'corpus leading-empty census matches the expected sample records');
  const wideImages = [{ children: Array.from({ length: 16 }, () => ({ width: 2, height: 2 })) }];
  for (const [name, action, firstCell] of expected) {
    const record = parseSpriteRecord(synthesizeRecordBytes(byName.get(name)), name);
    assert.equal(firstNonEmptyCell(record, action, 0), firstCell, `${name} action ${action}`);
    const drawn = drawSpriteCell(record, wideImages, { action, dir: 0, cell: 0 });
    assert.equal(drawn.drawnCell, firstCell, `${name} a${action}: first frame surfaces cell ${firstCell}`);
    assert.ok(drawn.parts.length > 0, `${name} a${action}: first real frame draws parts`);
    assert.ok(drawn.drawnCell <= getMaxFrame(record, action, 0), `${name} a${action}: selection stays in range`);
  }
  // the wide-effect transform fields travel with the surfaced first frame
  const ao = parseSpriteRecord(synthesizeRecordBytes(byName.get('sao/SPR_AO_00')), 'sao/SPR_AO_00');
  const aoFrame = drawSpriteCell(ao, wideImages, { action: 2, dir: 0, x: 300, y: 200 });
  assert.deepEqual(aoFrame.parts.map((p) => p.op), ['drawEffect']);
  assert.deepEqual({ ...aoFrame.parts[0].effectParams }, { arg4: 25 << 2, arg5: 0x19 << 2, arg6: 0, arg7: 0x20, p8: 0 },
    'sao/SPR_AO_00 a2c1 wide part effect args (p4=25 p5=0x19 p6=0 p7=0x20 p8=0)');
  assert.deepEqual({ mode: aoFrame.parts[0].mode, scale: aoFrame.parts[0].scale, mirror: aoFrame.parts[0].mirror },
    { mode: 0x10, scale: 0, mirror: false }, 'p8=0 -> plain effect mode 0x10');
  assert.deepEqual([aoFrame.parts[0].x, aoFrame.parts[0].y], [300 + 2, 200 - 40], 'part offsets apply with the transform');
  const no00 = parseSpriteRecord(synthesizeRecordBytes(byName.get('sno/SPR_NO_00')), 'sno/SPR_NO_00');
  assert.equal(firstNonEmptyCell(no00, 1, 0), -1, 'sno/SPR_NO_00 action 1 is wholly empty -> stays blank at cell 0');
});

test('caller flag extent anchors (0x72060-0x72358); room objects (0x12) ignore extents', () => {
  const record = parseSpriteRecord(synthesizeRecordBytes(byName.get('sno/SPR_NO_00')), 'sno/SPR_NO_00');
  const images = [[{ width: 4, height: 4 }]];
  const extents = { extentX: 11, extentY: 5 };
  const base = drawSpriteCell(record, images, { action: 0, cell: 0, x: 0, y: 0 }).parts[0];
  assert.deepEqual([base.x, base.y], [-1, -1], 'ROOM_DRAW_FLAGS applies no extent');
  const cases = [
    [DRAW_FLAGS.EXTENT_Y_POS, [-1, -1 + (5 >> 1)]],
    [DRAW_FLAGS.EXTENT_Y_NEG, [-1, -1 - (5 >> 1)]],
    [DRAW_FLAGS.EXTENT_X_POS, [-1 + (11 >> 1), -1]],
    [DRAW_FLAGS.EXTENT_X_NEG, [-1 - (11 >> 1), -1]],
  ];
  for (const [flags, [x, y]] of cases) {
    const cmd = drawSpriteCell(record, images, { action: 0, cell: 0, x: 0, y: 0, flags, extents }).parts[0];
    assert.deepEqual([cmd.x, cmd.y], [x, y], `flags 0x${flags.toString(16)}`);
  }
  assert.equal(ROOM_DRAW_FLAGS & (DRAW_FLAGS.EXTENT_Y_POS | DRAW_FLAGS.EXTENT_Y_NEG
    | DRAW_FLAGS.EXTENT_X_POS | DRAW_FLAGS.EXTENT_X_NEG), 0, '0x12 passes no extent bits');
});

test('resource pairing table (spec §3): every definition has its image container; ic is cursor-only', () => {
  const manifestNames = new Set(manifest.records.filter((r) => r.name).map((r) => r.name));
  assert.ok(manifestNames.size > 1000);
  const families = { sno: 0, sao: 0, s: 0 };
  for (const def of parsed.sprites) {
    families[def.family] += 1;
    assert.equal(imageOfDefinition(def.name), def.pairedImage);
    assert.ok(manifestNames.has(def.pairedImage), `${def.name}: ${def.pairedImage} missing from manifest`);
    // child indices must fit the paired container's children
    const childCount = manifest.records.find((r) => r.name === def.pairedImage).imageIds.length;
    for (const act of def.actions) for (const dr of act.dirs) for (const cell of dr.cells) {
      for (const part of cell.parts) {
        if (!part.skip) assert.ok(part.child < childCount, `${def.name}: child ${part.child} >= ${childCount}`);
      }
    }
  }
  assert.deepEqual(families, { sno: 242, sao: 51, s: 58 });
  const icOnly = parsed.containers.filter((c) => c.name.startsWith('ic/'));
  assert.equal(icOnly.length, 58, 'ic = image-only cursor containers, no sprite definition');
  assert.ok(icOnly.every((c) => c.pairedDefinition === null));
});

test('frame/motion spot checks match the hand-verified spec samples', () => {
  const sizes = { 'sno/SPR_NO_157': 11, 'sao/SPR_AO_03': 15, 's/SPR_EVT_18': 78 };
  for (const [name, size] of Object.entries(sizes)) {
    assert.equal(byName.get(name).byteLength, size, `${name} exact-EOF sample size (spec §1 hand-check)`);
    const record = parseSpriteRecord(synthesizeRecordBytes(byName.get(name)), name);
    assert.ok(record.exactEof);
  }
  assert.deepEqual(byName.get('s/SPR_C_0').actions.map((a) => a.dirCount), [1, 1, 4, 4, 1, 1, 4, 4, 1],
    'cursor sprite keeps 4-direction actions (spec §6)');
  assert.equal(byName.get('s/SPR_MAIN').actions.length, 40);
  assert.ok(byName.get('s/SPR_MAIN').actions.every((a) => a.dirCount === 3), 'SPR_MAIN = 40 actions x 3 dirs');
  assert.ok(byName.get('s/SPR_MAIN').actions.some((a) => a.dirs.some((d) => d.cells.some((c) => c.parts.some((p) => p.child === 118)))),
    's-family child indices reach 118 (i/IMG_MAIN has 119 children)');
  // table[N] preamble quirks: N=2 records carried verbatim
  assert.deepEqual(byName.get('s/SPR_CONN').header.table, [0, 0]);
  assert.deepEqual(byName.get('sao/SPR_AO_01').header.table, [5, 5]);
  const ao24 = parseSpriteRecord(synthesizeRecordBytes(byName.get('sao/SPR_AO_24')), 'sao/SPR_AO_24');
  assert.equal(ao24.header.tableLen, 2, 'N=2 preamble parses');
});

test('resource index keeps P1 exports intact and the parser loader guards its format', () => {
  const p1 = loadRoP2Sprites(audit);
  assert.equal(p1.definitionCount, 351);
  assert.equal(p1.containerCount, 109);
  assert.throws(() => loadRoP2ParsedSprites({ format: 'nope' }), /unexpected sprites-parsed/);
  assert.throws(() => loadRoP2ParsedSprites({
    format: 'roomofprey2-sprites-parsed-v1',
    sprites: [{ name: 'sno/SPR_NO_00', pairedImage: 'i/WRONG' }],
  }), /pairing mismatch/);
  assert.throws(() => loadRoP2Sprites({ format: 'x' }), /unexpected sprites.json/);
  const corpus = loadRoP2ParsedSprites(parsed, manifest);
  assert.equal(corpus.raw.summary.failing, 0);
});
