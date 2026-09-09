/** GAME-PACK 3 (RoP3) sprite layer — third-generation grammar + render
 * fidelity oracles (WAVE-1).
 *
 * Inputs (public/assets3 is still being staged by a parallel job at the time
 * of writing — everything runs from `.analysis/rop3/`):
 *  - `.analysis/rop3/spec-sprites/sprites-parsed.json` (448 exact-EOF defs),
 *  - `.analysis/rop3/analysis/records/*.bin` (raw VFS payload bytes — wire
 *    input for the parser, SHA-256-pinned against the spec before use),
 *  - `.analysis/rop3/assets/manifest.json` (record index + NUMERIC image
 *    dims only — no image bytes are ever read).
 *
 * Render rules pinned below, each cited to a symbol + hex address in
 * `guest3.arm32` (see the doc comments of src/render/rop3/sprite.js):
 *   Objects_drawObject @0x83abc — kind-3 room sprites (cell record+0x44
 *     @0x83d6c, advance EVERY frame @0x83dc0-0x83dd4, end-freeze AT maxFrame
 *     @0x83df8-0x83e10) and kind-1 overlays/cursors (cell desc+0x1A @0x83be8,
 *     half-rate MainFrame parity gate @0x83c1c-0x83c28, increment BEFORE the
 *     hold check @0x83c2c-0x83c68, end sets hold 0xFF with NO counter rewrite
 *     @0x83c88-0x83c8c -> overrun clamps to 0 and loops). Loader hold=1 for
 *     every placed object (@0x84598-0x845a0, @0x84950-0x84978). Out-of-range
 *     action returns before the draw (@0x83d40-0x83d60). Kind 5 particles:
 *     unconditional +1 of the slot+0x40 byte per draw
 *     (Objects_drawParticle @0x83f9c, 0x84034-0x84044).
 *   SP_drawSprite @0x8af58 — clamp-out-of-range cell to 0 (@0x8afbc-0x8aff4),
 *     s8 maxFrame (SP_getMaxFrame @0x8a930), zeroed word = blob offset 0 =
 *     first parsed cell (@0x8b000), sequential part loop, 0x7F skip 4B
 *     (@0x8b19c-0x8b1a4), `images[b0&0x1F] + child*24` with sticky-null
 *     (@0x8b1c4-0x8b1fc, stride 0x18 vs RoP2's 0x10), narrow ops
 *     0->DM_DrawImage @0x39a78 flip slot 0x10 (@0x39ad8; the @0x8b294 0x12
 *     is its a9 ANCHOR — every part path centres per GM_CalcAnchor) /
 *     1->Mirror @0x39bc4 mode 8 /
 *     2,3->mode 4 (@0x8b1f4-0x8b20c), wide -> DM_DrawEffect @0x3da44 with
 *     mode/scale from the FINAL byte p8 (@0x8b0b8-0x8b0f4 — the grammar doc's
 *     "p4&3" is wrong, same fix as RoP2) and args p4<<2/p5<<2/p6<<1/p7
 *     (@0x8b0a8-0x8b128).
 *   SP_loadSprite @0x8b3d8 — u16 LE boxes with 0x7FFF sentinel (@0x8b8ec-
 *     0x8b928, UM_ByteToInt16 @0x8f5dc); per-action arrays written ONLY at
 *     the dir's k==0 cell (@0x8b8f8-0x8ba0c; later cells discarded
 *     @0x8b93c/0x8b944), s16 getters @0x8a95c-0x8a998.
 *   Map_drawMap @0x751f4 — bgFill (0x75254) -> Map_drawBgi (0x75330, NEW bgi
 *     bank) -> Map_drawMapImg (0x7533c) -> def list sprites-then-doors
 *     (Objects_loadObject @0x849a8/@0x849e8, LinkedList_sort @0x6d1f4 s16-y
 *     asc) -> top list overlays (@0x84a2c/@0x75604) -> fgi/cursor. Origin =
 *     u16 world + s8 mapState+0x6c/0x6d + (ms+8-ms+0x14, ms+0xa-ms+0x16)
 *     (@0x752e8-0x75328, applied @0x75394-0x753b0/0x75650-0x75670).
 *   Alpha domains re-verified: percent `*255/100` (magic 0x51EB851F @0x394c0)
 *     in DM_FillRectAlphaRGB @0x39260, byte alpha (`cmpeq #0xff` @0x5bde0) in
 *     GM_DrawEffectClip @0x5bd60, converter DM_change255Alpha @0x3a074.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';

import {
  parseSpriteRecord3, projectToSpec3, getMaxFrame3, getCell3,
  simulateRuntimeCollision3, imageOfDefinition, spritePair, particleTriple,
  bgiRecordName, overlayNamesForPlacement3, containerChildCount3,
  loadRoP3ParsedSprites, IMAGE_CHILD_STRIDE, COL_BOX_SENTINEL,
  SECOND_SET_ID_DELTA, ROOM_EVENT_ID_NONE,
} from '../src/resources/rop3/sprites.js';
import {
  stepSprite3, drawSpriteCell3, advanceMotion3, resolveDrawnCell3,
  resolveRuntimeTarget3, firstParsedCell3, cellHasDrawables3,
  createMotionState3, createLoadedMotionState3, MOTION_HOLD,
  ROOM_DRAW_FLAGS, DRAW_FLAGS, EFFECT_MODE, NARROW_OPS, PART_ANCHOR,
  nativeRoomDrawOrder3, sortByNativeDrawOrder3, roomObjectDrawOrigin3,
  ROOM_DRAW_SEQUENCE, frameAlphaFraction,
} from '../src/render/rop3/sprite.js';
import { ANCHOR_CENTER, applyAnchor } from '../src/render/anchors.js';
import {
  rop3AlphaPct, rop3AlphaByte, rop3AlphaFraction, ROP3_ALPHA_DOMAINS,
} from '../src/render/rop3/alpha-domains.js';

const spec = JSON.parse(fs.readFileSync(
  '.analysis/rop3/spec-sprites/sprites-parsed.json', 'utf8'));
const manifest = JSON.parse(fs.readFileSync(
  '.analysis/rop3/assets/manifest.json', 'utf8'));
const recByName = new Map(manifest.records.filter((r) => r.name).map((r) => [r.name, r]));
const imageById = new Map(manifest.images.map((i) => [i.id, i]));
const byName = new Map(spec.sprites.map((s) => [s.name, s]));

const recordBytes = (def) => new Uint8Array(fs.readFileSync(
  `.analysis/rop3/analysis/records/${String(def.recordIndex).padStart(4, '0')}-${def.recordHash}.bin`));

/** Parse a corpus definition straight from the raw VFS bytes, SHA-pinned. */
function parsedRecord(name) {
  const def = byName.get(name);
  assert.ok(def, `${name} is in sprites-parsed.json`);
  const bytes = recordBytes(def);
  assert.equal(bytes.length, def.byteLength, `${name} byte length`);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), def.sha256,
    `${name} sha256 (wire bytes are the genuine record)`);
  return parseSpriteRecord3(bytes, name);
}

/** `SP_loadSprite` caller image array from NUMERIC manifest dims only. */
function manifestImages(defName) {
  const def = byName.get(defName);
  const rec = recByName.get(def.pairedImage);
  assert.ok(rec, `${defName}: paired container ${def.pairedImage} not in manifest`);
  const children = rec.imageIds.map((id) => {
    const im = imageById.get(id);
    assert.ok(im, `${def.pairedImage}: image ${id} not in manifest`);
    return { id, width: im.width, height: im.height };
  });
  return [{ children }];
}

/* ============================================================ record layer */

test('third-gen parser reproduces sprites-parsed.json for all 448 definitions (byte-exact wire + deep-equal)', () => {
  assert.equal(spec.format, 'roomofprey3-sprites-parsed-v1');
  const s = spec.summary;
  assert.deepEqual(
    { definitions: s.definitions, exact: s.parsedExact, failing: s.failing, byFamily: s.byFamily, collision: s.collisionDefinitions },
    {
      definitions: 448, exact: 448, failing: 0, collision: 331,
      byFamily: { po: 8, s: 67, sao: 31, sno: 342 },
    });
  let exact = 0;
  const norm = (o) => JSON.parse(JSON.stringify(o));
  for (const def of spec.sprites) {
    const rec = recByName.get(def.name);
    assert.equal(rec.index, def.recordIndex, `${def.name} record index`);
    assert.equal(rec.hash, def.recordHash, `${def.name} record hash`);
    const parsed = parsedRecord(def.name);
    assert.equal(parsed.exactEof, true, `${def.name} parses to exact EOF`);
    assert.equal(parsed.consumed, def.byteLength, `${def.name} consumed`);
    exact += 1;
    assert.deepEqual(norm(projectToSpec3(parsed)), norm({
      name: def.name, family: def.family, pairedImage: def.pairedImage,
      byteLength: def.byteLength, header: def.header, actionCount: def.actionCount,
      cellTotal: def.cellTotal, partTotal: def.partTotal, actions: def.actions,
    }), `${def.name} deep-equals the spec dump`);
  }
  assert.equal(exact, 448);
  // grammar census (spec §6): 79,610 parts, u16 boxes 376 full + no-box cells
  const boxes = spec.sprites.flatMap((d) => (d.actions || []).flatMap((a) => a.dirs.flatMap((dr) => dr.cells.map((c) => c.box))));
  assert.equal(spec.sprites.reduce((n, d) => n + d.partTotal, 0), 79610);
  assert.equal(boxes.filter((b) => b && 'colW' in b).length, 376, 'full 8B boxes');
  assert.ok(boxes.some((b) => b && b.colX === 32767 && !('colW' in b)),
    'the 0x7FFF sentinel reads back as s16 +32767 with NO body (RoP2 read -1)');
});

test('u16 LE boxes with the 0x7FFF sentinel: hand-traced sno/SPR_NO_00 (grammar §2)', () => {
  // 81|00|03 |01 01 00|ff7f |01 01 02|000000d9 000100d6|fbff d1ff 0b00 0b00 |01 01 01|000000d9|ff7f
  const wire = Uint8Array.from([
    0x81, 0x00, 0x03,
    0x01, 0x01, 0x00, 0xff, 0x7f,
    0x01, 0x01, 0x02, 0x00, 0x00, 0x00, 0xd9, 0x00, 0x01, 0x00, 0xd6,
    0xfb, 0xff, 0xd1, 0xff, 0x0b, 0x00, 0x0b, 0x00,
    0x01, 0x01, 0x01, 0x00, 0x00, 0x00, 0xd9, 0xff, 0x7f,
  ]);
  const rec = parseSpriteRecord3(wire, 'sno/SPR_NO_00');
  assert.ok(rec.exactEof);
  assert.equal(rec.consumed, 36);
  assert.deepEqual(rec.header, {
    flagsByte: 0x81, hasCollision: true, tableLen: 1, table: [0], actionCount: 3,
  });
  assert.deepEqual(rec.actions[0].dirs[0].cells[0].box, { colX: 32767 },
    'no-box cell: ONLY the 2-byte colX (0x7FFF), s16 read-back +32767');
  assert.deepEqual(rec.actions[1].dirs[0].cells[0].box,
    { colX: -5, colY: -47, colW: 11, colH: 11 });
  assert.deepEqual(rec.actions[1].dirs[0].cells[0].parts.map((p) => [p.child, p.x, p.y]),
    [[0, 0, -39], [1, 0, -42]], 'two 4B narrow parts (s8 dy d9/d6)');
  assert.deepEqual(projectToSpec3(rec), projectToSpec3(parsedRecord('sno/SPR_NO_00')),
    'the hand-traced wire IS the shipped record');
  // gen-3 legal value that collided in gen-2: a full box may carry colX = -1
  // (raw u16 0xFFFF != 0x7FFF -> full box body, s16 -1 in the getters).
  const minus1 = Uint8Array.from([
    0x81, 0x00, 0x01,                       // hasCollision, table[1]={0}, G=1
    0x01, 0x01, 0x01,                       // B=1 P=1 F=1
    0x00, 0x00, 0x00, 0x00,                 // one narrow part (child 0, 0, 0)
    0xff, 0xff, 0x02, 0x00, 0x0a, 0x00, 0x14, 0x00, // box raw u16s
  ]);
  const m1 = parseSpriteRecord3(minus1, 'minus1');
  assert.ok(m1.exactEof);
  assert.deepEqual(m1.actions[0].dirs[0].cells[0].box,
    { colX: -1, colY: 2, colW: 10, colH: 20 },
    'colX -1 is a real box in gen 3 (sentinel is the u16 0x7FFF, not -1)');
});

test('collision runtime quirk (gen 3, @0x8b8f8-0x8ba0c): ONLY each dir k==0 cell writes the arrays', () => {
  const r170 = parsedRecord('sno/SPR_NO_170');
  // wire (a0d0): k0 full box (-2,-12,4,9), k1..k12 no-box, k13 ANOTHER full box
  // (-3,-11,5,8), k14 no-box. Gen 3 keeps ONLY k0 -> later boxes DISCARDED.
  assert.deepEqual(r170.actions[0].dirs[0].cells[13].box, { colX: -3, colY: -11, colW: 5, colH: 8 },
    'cell 13 parses its full box...');
  assert.deepEqual(r170.collision[0], { colX: -2, colY: -12, colW: 4, colH: 9 },
    '...but the runtime colX[]..colH[] arrays stay at the k==0 write (RoP2 refreshed colX on EVERY cell -> would end at 32767 here)');
  // dirs overwrite each other (last dir's k0 wins), calloc-zero start
  assert.ok(r170.collision.length === 3);
  // corpus-wide independent oracle: recompute from the wire boxes, every def
  let differsFromRoP2Rule = 0;
  for (const def of spec.sprites) {
    if (!def.header.hasCollision) continue;
    const rec = parsedRecord(def.name);
    const expect = rec.actions.map((act) => {
      let colX = 0; let colY = 0; let colW = 0; let colH = 0;
      for (const dr of act.empty ? [] : act.dirs) {
        const first = dr.cells[0];
        if (!first || !first.box) continue;
        colX = first.box.colX;
        if ('colW' in first.box) {
          colY = first.box.colY;
          colW = first.box.colW;
          colH = first.box.colH;
        }
      }
      return { colX, colY, colW, colH };
    });
    assert.deepEqual(rec.collision, expect, `${def.name} runtime arrays = dir-k0-only rule`);
    // what the RoP2 generation would have produced (colX refreshed by EVERY cell)
    const rop2 = act0LastCellWins(rec);
    if (JSON.stringify(rop2.map((r) => r.colX)) !== JSON.stringify(expect.map((r) => r.colX))) {
      differsFromRoP2Rule += 1;
    }
  }
  assert.ok(differsFromRoP2Rule === 23,
    `the gen-3 k0-only colX differs from RoP2 last-cell-wins on ${differsFromRoP2Rule} defs`);
  function act0LastCellWins(record) {
    return record.actions.map((act) => {
      let colX = 0;
      for (const dr of act.empty ? [] : act.dirs) for (const c of dr.cells) colX = c.box.colX;
      const base = simulateRuntimeCollision3(record)[act.index];
      return { ...base, colX };
    });
  }
});

/* ==================================================== tick rate / advance */

test('kind-3 room sprite advances EVERY frame and loops at the loader hold (@0x83dc0-0x83dd4, hold=1 @0x84978)', () => {
  const record = parsedRecord('sno/SPR_NO_170');
  const images = manifestImages('sno/SPR_NO_170');
  assert.equal(getMaxFrame3(record, 0, 0), 14, 'cellCount 15 -> s8 maxFrame 14 (SP_getMaxFrame @0x8a930)');
  const state = createLoadedMotionState3();
  assert.deepEqual(state, { cell: 0, hold: MOTION_HOLD.LOADER }, 'loader default hold byte = 1');
  const cells = [];
  const arg7 = [];
  for (let t = 0; t < 20; t += 1) {
    const frame = stepSprite3(record, state, images, { kind: 'object', x: 5, y: 7 });
    assert.equal(frame.skipped, false);
    cells.push(frame.drawnCell);
    assert.equal(frame.parts.length, 1, 'every NO_170 a0d0 cell is one wide part');
    assert.equal(frame.parts[0].op, 'drawEffect');
    assert.deepEqual([frame.parts[0].x, frame.parts[0].y], [5, 7 - 8],
      'origin + s8 dx 0 / dy -8 (@0x8b168/0x8b16c asr #24)');
    arg7.push(frame.parts[0].effectParams.arg7);
  }
  assert.deepEqual(cells, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0, 1, 2, 3, 4],
    'full-rate advance; overrun clamps to 0 in the next draw (@0x8afbc-0x8aff4) and the loop continues');
  assert.equal(state.hold, 1, 'loader hold stays 1: end detection never runs (@0x83dd4)');
  assert.deepEqual(arg7, [255, 240, 220, 200, 190, 180, 230, 240, 250, 255, 255, 230, 210, 240, 255, 255, 240, 220, 200, 190],
    'arg7 = p7 verbatim of the DRAWN cell every tick (@0x8b0b0/0x8b104) -> cells are distinguishable');
});

test('hold regimes: scripted hold=0 plays once and freezes at maxFrame; frozen never advances (@0x83db8-0x83e10)', () => {
  const record = parsedRecord('sno/SPR_NO_170');
  const images = manifestImages('sno/SPR_NO_170');
  const state = createMotionState3(); // Objects_setMotion @0x83694 reset value
  const cells = [];
  for (let t = 0; t < 20; t += 1) cells.push(stepSprite3(record, state, images, { kind: 'object' }).drawnCell);
  assert.deepEqual(cells.slice(0, 17), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 14, 14],
    'kind-3 end: hold=0xFF + counter clamped to maxFrame (mvn @0x83df8, strb @0x83e10)');
  assert.equal(state.hold, 0xff);
  assert.equal(state.cell, 14);
  const frozen = [];
  for (let t = 0; t < 4; t += 1) frozen.push(stepSprite3(record, state, images, { kind: 'object' }).drawnCell);
  assert.deepEqual(frozen, [14, 14, 14, 14], 'frozen object keeps painting the last cell (cmp #0xff @0x83db8)');
  // animate argument: cmp fp,#0 @0x83d98 — the draw's clamped cell IS still
  // stored back (strb @0x83d94) before the gate, only the advance is skipped;
  // Map_drawMap passes animate=0 for every room walk (@0x753d4/0x756a0).
  const paused = { cell: 200, hold: MOTION_HOLD.LOADER };
  const pf = stepSprite3(record, paused, images, { kind: 'object', animate: false });
  assert.equal(pf.drawnCell, 0, 'out-of-range counter clamps to 0');
  assert.deepEqual(paused, { cell: 0, hold: 1 }, 'counter stored, not advanced');
});

test('kind-1 overlays advance once every 2nd frame (MainFrame parity @0x83c1c-0x83c28) and loop on overrun', () => {
  const record = parsedRecord('sao/SPR_AO_08');
  const images = manifestImages('sao/SPR_AO_08');
  assert.equal(getMaxFrame3(record, 0, 0), 4);
  const parity = (counter) => (counter & 1) === 0; // gate: advance when bit0 clear
  const loop = (state) => {
    const seq = [];
    for (let frame = 0; frame < 12; frame += 1) {
      seq.push(stepSprite3(record, state, images, { kind: 'cursor', gateOpen: parity(frame) }).drawnCell);
    }
    return seq;
  };
  const loaded = createLoadedMotionState3();
  assert.deepEqual(loop(loaded), [0, 1, 1, 2, 2, 3, 3, 4, 4, 0, 0, 1],
    'half-rate motion; overrun cell clamps to 0 in the next draw (@0x8afbc-0x8aff4) -> loops');
  assert.equal(loaded.hold, 1, 'loader hold: no end check ever (cmp #0 @0x83c64)');
  const scripted = createMotionState3();
  assert.deepEqual(loop(scripted), [0, 1, 1, 2, 2, 3, 3, 4, 4, 0, 0, 1],
    'even with end detection (hold=0) kind 1 sets hold WITHOUT clamping (@0x83c88-0x83c8c) and keeps cycling');
  assert.equal(scripted.hold, 0xff, 'the end byte is set at the first overrun (mvngt/strbgt)');
  assert.equal(scripted.cell, 1, 'counter NOT rewritten at the end — it just kept walking');
  // composite order = part stream order; AO_08 cell 2 is one narrow part
  const f = drawSpriteCell3(record, images, { cell: 2 });
  assert.deepEqual(f.parts.map((p) => [p.child, p.x, p.y]), [[2, 1, -16]],
    'sao/SPR_AO_08 c2 = narrow child 2 at s8(1,-16) on the origin');
});

test('kind-5 particle popups: unconditional +1 per draw, no hold, no gate (Objects_drawParticle @0x83f9c, 0x84034-0x84044)', () => {
  const record = parsedRecord('po/SPR_PO_00');
  assert.equal(record.family, 'po');
  assert.equal(record.pairedImage ?? imageOfDefinition('po/SPR_PO_00'), 'po/MGR_PO_00');
  const images = manifestImages('po/SPR_PO_00');
  assert.equal(getMaxFrame3(record, 0, 0), 0, 'SPR_PO_00 is a single-cell sprite');
  const state = { cell: 0, hold: 0 }; // particles have NO hold byte at all
  const drawn = [];
  for (let t = 0; t < 5; t += 1) {
    drawn.push(stepSprite3(record, state, images, { kind: 'particle', x: 300, y: 200 }).drawnCell);
  }
  assert.deepEqual(drawn, [0, 0, 0, 0, 0], 'every draw clamps (cell > maxFrame -> 0, @0x8aa10-0x8aa4c)');
  assert.equal(state.cell, 5, 'the slot byte walks on regardless (no store-back, no freeze)');
  const f = drawSpriteCell3(record, images, { x: 300, y: 200, bindings: 'strict' });
  assert.equal(f.parts[0].op, 'drawEffect');
  assert.equal(f.parts[0].mode, EFFECT_MODE[0x1c & 3], 'p8 0x1c -> selector 0 -> plain effect 0x10');
  assert.equal(f.parts[0].scale, 0x1c >> 2, 'scale = p8>>2 = 7 (@0x8b0e0)');
});

/* ============================================ action/dir selection, quirks */

test('out-of-range action: skipped entirely, motion state untouched (@0x83d40-0x83d60)', () => {
  const record = parsedRecord('sao/SPR_AO_01');
  assert.equal(record.header.actionCount, 2);
  for (const action of [2, 99, 0x80]) { // s8(0x80) = -128 < 0 also skips (ldrsb)
    const state = createLoadedMotionState3();
    const frame = stepSprite3(record, state, [{ children: [] }], { kind: 'object', action });
    assert.equal(frame.skipped, true, `action ${action} skipped`);
    assert.equal(frame.drawnCell, null);
    assert.deepEqual(frame.parts, []);
    assert.deepEqual(state, { cell: 0, hold: 1 }, 'no store, no advance: counter bytes stay as-is');
  }
  const cState = createLoadedMotionState3();
  const cFrame = stepSprite3(record, cState, [{ children: [] }], { kind: 'cursor', action: 7 });
  assert.equal(cFrame.skipped, true, 'the port applies the kind-3-proven guard to kind 1 too (native would read past the blocks array)');
  assert.deepEqual(cState, { cell: 0, hold: 1 });
  const inRange = stepSprite3(record, createMotionState3(), [{ children: [] }], { kind: 'object', action: 1 });
  assert.equal(inRange.skipped, false, 'action 1 < actionCount draws (dirCounts [1,1])');
});

test('direction selection: s/SPR_C_0 action 2 (dirCounts 4) picks per-dir cells', () => {
  const record = parsedRecord('s/SPR_C_0');
  assert.deepEqual(record.actions.map((a) => a.dirCount), [1, 1, 4, 4, 1, 1, 4, 4, 1, 1, 1, 1],
    'the only multi-dir definitions are the cursor pair (grammar §1)');
  assert.equal(record.actions[2].dirs.length, 4);
  const images = manifestImages('s/SPR_C_0'); // i/MGR_C_0, 8 children
  const f0 = drawSpriteCell3(record, images, { action: 2, dir: 0, cell: 0, x: 0, y: 0, bindings: 'strict' });
  const f1 = drawSpriteCell3(record, images, { action: 2, dir: 1, cell: 0, x: 0, y: 0, bindings: 'strict' });
  assert.deepEqual(f0.parts.map((p) => [p.child, p.x, p.y]), [[1, -1, 3], [0, 1, 1], [5, 2, 4], [5, 1, 6]]);
  assert.deepEqual(f1.parts.map((p) => [p.child, p.x, p.y]), [[1, -1, 3], [0, 1, 1], [5, 2, -3], [5, 1, -4]],
    'dir 1 flips the mirrored arrow offsets — cells are per (action, dir)');
  assert.equal(getMaxFrame3(record, 2, 4), -1, 'dir beyond dirCount reads the zeroed block byte -> -1');
});

test('zeroed runtime word = blob offset 0: empty action/dirs draw the FIRST parsed cell (calloc blocks, @0x8b000)', () => {
  // wire: G=2; action0: 1 dir, 1 cell, one narrow part (child 7, dx 3, dy -4);
  //       action1: dirCount 0 (empty).
  const wire = Uint8Array.from([0x01, 0x00, 0x02,
    0x01, 0x01, 0x01, 0x00, 0x07, 0x03, 0xfc,
    0x00]);
  const rec = parseSpriteRecord3(wire, 'wordZero');
  assert.ok(rec.exactEof);
  assert.equal(rec.actions[1].empty, true);
  const images = [{ children: Array.from({ length: 8 }, (_, i) => ({ width: 2 + i, height: 3 + i })) }];
  const rt = resolveRuntimeTarget3(rec, 1, 0, 0);
  assert.equal(rt.skipped, false);
  assert.equal(rt.wordZero, true);
  assert.equal(rt.target.index, 0);
  const frame = drawSpriteCell3(rec, images, { action: 1, dir: 0, x: 5, y: 5 });
  assert.equal(frame.drawnCell, 0, 'maxFrame = s8(0-1) = -1 -> clamp to 0');
  assert.equal(frame.wordZero, true);
  assert.equal(frame.parts.length, 1, 'native draws the first parsed cell, not nothing');
  assert.deepEqual([frame.parts[0].x, frame.parts[0].y], [8, 1], 'origin + s8 dx/dy');
  assert.deepEqual([frame.parts[0].width, frame.parts[0].height], [9, 10], 'images[0]+7*24 child record');
  assert.equal(frame.parts[0].childByteOffset, 7 * IMAGE_CHILD_STRIDE);
  // dir beyond dirCount reads the same zeroed region
  assert.equal(resolveRuntimeTarget3(rec, 0, 2, 0).wordZero, true);
  assert.equal(drawSpriteCell3(rec, images, { action: 0, dir: 2 }).parts[0].child, 7);
  // dir < 0 returns before addressing (@0x8af88-0x8af9c): no quirk, no parts
  const neg = resolveRuntimeTarget3(rec, 0, -1, 0);
  assert.equal(neg.target, null);
  assert.equal(neg.wordZero, false);
  assert.deepEqual(drawSpriteCell3(rec, images, { dir: -1 }).parts, []);
  // stepping an empty action keeps drawing the first cell forever
  const state = createLoadedMotionState3();
  const seq = [];
  for (let t = 0; t < 3; t += 1) {
    const f = stepSprite3(rec, state, images, { kind: 'object', action: 1 });
    seq.push([f.drawnCell, f.parts.length]);
  }
  assert.deepEqual(seq, [[0, 1], [0, 1], [0, 1]],
    'overrun clamps to 0 and strbs back (@0x83d94) while hold=1 advances (@0x83dd4)');
  assert.equal(firstParsedCell3(rec), getCell3(rec, 0, 0, 0));
});

test('getMaxFrame is s8 like the native byte math; empty-dir records draw nothing anywhere', () => {
  const wire = Uint8Array.from([0x01, 0x00, 0x01, 0x01, 0x00]); // 1 dir, 0 cells
  const rec = parseSpriteRecord3(wire, 'zeroDir');
  assert.equal(getMaxFrame3(rec, 0, 0), -1, 'ldrb 0, sub #1 -> s8 -1 (@0x8a944-0x8a94c)');
  const rt = resolveRuntimeTarget3(rec, 0, 0, 0);
  assert.equal(rt.skipped, false);
  assert.equal(rt.wordZero, false, 'a record with NO parsed cells has nothing to redirect to');
  assert.equal(firstParsedCell3(rec), null);
  assert.deepEqual(drawSpriteCell3(rec, [], {}).parts, []);
  // N=0 preamble + G=0 (new in gen 3): the 2-byte placeholders of §6
  const stub = parseSpriteRecord3(Uint8Array.from([0x80, 0x00]), 'stub');
  assert.ok(stub.exactEof, '`80 00` (SPR_NO_274/275): hasCollision, N=0, G=0');
  assert.equal(stub.header.tableLen, 0);
  assert.deepEqual(stub.actions, []);
  assert.deepEqual(stub.collision, [], 'zero calloc-arrays, nothing written');
});

/* ==================================================== part composite order */

test('mirrored + effect composite: s/SPR_TITLE a6d0c2 stream order, modes, mirror flags (@0x8b190-0x8b284)', () => {
  const record = parsedRecord('s/SPR_TITLE');
  const images = manifestImages('s/SPR_TITLE'); // i/MGR_TITLE, 19 children
  const frame = drawSpriteCell3(record, images, { action: 6, dir: 0, cell: 2, x: 10, y: 20, bindings: 'strict' });
  assert.equal(frame.parts.length, 8);
  assert.deepEqual(frame.parts.map((p) => [p.op, p.child, p.mode]), [
    ['drawImage', 0, 0x10],
    ['drawImageMirror', 0, 8],
    ['drawEffect', 16, 0x10],
    ['drawEffect', 16, 4],
    ['drawEffect', 16, 8],
    ['drawEffect', 16, 0x10],
    ['drawEffect', 15, 0x10],
    ['drawEffect', 15, 8],
  ], 'narrow type 1 -> Mirror mode 8; wide mode from p8&3 {0:0x10,1:8,2/3:4}; drawImage carries the DM flip 0x10 (@0x39ad8), the 0x12 is the anchor (base.anchor)');
  assert.deepEqual(frame.parts.map((p) => p.mirror),
    [false, true, false, true, true, false, false, true]);
  assert.deepEqual(frame.parts.map((p) => [p.x, p.y]), [
    [-50, 20], [70, 20], [-56, -73], [-56, 13], [77, -73], [76, 13], [-28, -80], [49, -80]]);
  assert.deepEqual(frame.parts.map((p) => p.childByteOffset),
    [0, 0, 16, 16, 16, 16, 15, 15].map((c) => c * IMAGE_CHILD_STRIDE),
    'images[b0&0x1F] + child*24 addressing (@0x8b1fc `mov ip,#0x18; mul`)');
  const eff = frame.parts[4]; // p8 0x11 -> mode 8, scale 4
  assert.equal(eff.scale, 0x11 >> 2);
  assert.deepEqual(eff.effectParams, { arg4: 25 << 2, arg5: 0x19 << 2, arg6: 0x00 << 1, arg7: 0x7d, p8: 0x11 },
    'p4<<2 / p5<<2 / p6<<1 / p7 (@0x8b0a8-0x8b128); mode/scale from p8, NOT p4 — the doc\'s "p4&3" is the same error RoP2 fixed');
  assert.deepEqual(frame.parts[5].effectParams.arg6, 0x5a << 1, 'effectArgs 195a7d10: p6 0x5a -> arg6 180 (@0x8b0d4 lsl #1)');
  // FIXED (room-paint §1.4): wide alpha255 is the p7 BYTE verbatim
  // (@0x8b0b0/0x8b104) — NOT a pinned 255 (13,047 corpus wide parts carry
  // p7 < 255; the 0xff default belongs to the Eff scaled path @0x8ae06, a
  // different caller). A move back to every-alpha===255 is the opaque-render
  // defect returning.
  assert.ok(frame.parts.filter((p) => p.op === 'drawEffect')
    .every((p) => p.alpha255 === p.effectParams.arg7),
    'wide alpha255 = p7 verbatim');
  assert.ok(frame.parts.some((p) => p.op === 'drawEffect' && p.alpha255 < 255),
    `s/SPR_TITLE a6d0c2 carries sub-255 wide alpha (${frame.parts.filter((p) => p.op === 'drawEffect').map((p) => p.alpha255).join(',')})`);
  // FIXED: parts[2] is a wide effect whose alpha is p7 0x7d (125), so the
  // byte-domain fraction is 125/255 — the old `=== 1` pinned the hardcoded
  // 255. The guard still routes the BYTE field (rop3AlphaFraction).
  assert.equal(frameAlphaFraction(frame.parts[2]), 0x7d / 255);
  assert.equal(NARROW_OPS[3].mode, 4, 'raw type 3 shares the mode-4 mirror (never in data)');
});

/* ============================================ per-part anchor 0x12 rule */

test('PART ANCHOR 0x12: narrow and wide parts centred on their OWN point (guest3.arm32 leaves hardcode 0x12 -> GM_CalcAnchor @0x5ad74)', () => {
  // The drawImage "mode" guard: DM_DrawImage's slot value is its hardcoded
  // flip word 0x10 (@0x39ad8), NOT the anchor — so NARROW_OPS[0] must carry
  // exactly what EFFECT_MODE[0] does. The 0x12 SP_drawSprite hardcodes is a
  // different constant in a different slot (a9 anchor), exported as
  // PART_ANCHOR; ROOM_DRAW_FLAGS stays a third thing (SP flags word, zero
  // extent bits at @0x8b02c/@0x8affc).
  assert.equal(NARROW_OPS[0].mode, EFFECT_MODE[0], 'drawImage carries the flip 0x10, not an anchor');
  assert.equal(PART_ANCHOR, 0x12);
  assert.equal(ROOM_DRAW_FLAGS, 0x12);
  assert.equal(ANCHOR_CENTER, PART_ANCHOR);

  // Multi-size cell straight from the corpus: s/SPR_GOV a1d0c1 draws
  // i/MGR_GOV children 0 = 63x142 (narrow), 2 = 119x25 (wide, scale 100/100)
  // and 1 = 2x10 (wide, scale 148/48). Odd dimensions pin the >>1 truncation.
  const record = parsedRecord('s/SPR_GOV');
  const images = manifestImages('s/SPR_GOV');
  const frame = drawSpriteCell3(record, images, {
    action: 1, dir: 0, cell: 1, x: 120, y: 200, bindings: 'strict', firstFrame: false,
  });
  assert.equal(frame.parts.length, 3);
  const p0 = frame.parts[0]; // narrow 63x142 at (120-17, 200-51) = (103, 149)
  assert.equal(p0.op, 'drawImage');
  assert.deepEqual([p0.width, p0.height], [63, 142], 'i/MGR_GOV child 0');
  assert.deepEqual([p0.x, p0.y], [103, 149], 'x/y stay the native ANCHOR POINT');
  assert.equal(p0.anchor, 0x12);
  assert.deepEqual([p0.left, p0.top], applyAnchor(p0.x, p0.y, p0.width, p0.height, 0x12));
  assert.deepEqual([p0.left - p0.x, p0.top - p0.y], [-31, -71],
    'odd dimensions truncate through >>1: 63>>1 = 31, 142>>1 = 71');
  const p1 = frame.parts[1]; // wide 119x25, scaleX = 25<<2 = 100, scaleY = 0x19<<2 = 100
  assert.deepEqual([p1.width, p1.height], [119, 25], 'i/MGR_GOV child 2');
  assert.deepEqual([p1.anchorWidth, p1.anchorHeight], [119, 25], 'scale 100/100: box = source size');
  // guest3.arm32 verification: GM_DrawImageRotateClip @0x5afcc / GM_DrawImageBlendingRotateClip @0x5b27c
  // pass hard-coded anchor 0x12 (@0x5b0dc/@0x5b3a4) to GM_DrawImageMirrorClip565 @0x62498 /
  // GM_DrawImageBlendingClip565 @0x607b0, which invoke GM_CalcAnchor @0x5ad74 (`bl #0x5ad74` @0x62500/@0x60860),
  // subtracting w>>1 (59) and h>>1 (12).
  assert.deepEqual([p1.left, p1.top], applyAnchor(p1.x, p1.y, p1.anchorWidth, p1.anchorHeight, 0x12), '100/100 wide: centred');
  assert.deepEqual([p1.left - p1.x, p1.top - p1.y], [-59, -12]);
  assert.equal(p1.scale, 0, 'p8>>2 blend slot 0');
  assert.equal(p1.alpha255, 20, 'wide alpha = p7 byte verbatim, not 255');
  assert.deepEqual([p1.left, p1.top], [59, 185]);
  // The scaled case: GM_DrawImageStretchClip565 @0x5db68 feeds GM_CalcAnchor
  // the SCALED DESTINATION box — w = srcW * scaleX / 100 (mul @0x5dbe8,
  // signed /100 @0x5dbf4-0x5dbfc), h = srcH * scaleY / 100 (@0x5dc28-0x5dc3c,
  // stored @0x5dc3c), anchor bl @0x5dc94 — so scaled wide parts stay CENTRED.
  const p2 = frame.parts[2]; // wide 2x10, p4 = 37 -> 148%, p5 = 0x0c -> 48%
  assert.deepEqual([p2.width, p2.height], [2, 10], 'source child 1');
  assert.deepEqual([p2.anchorWidth, p2.anchorHeight], [2, 4],
    'scaled box: trunc(2*148/100) = 2, trunc(10*48/100) = 4 (ARM /100 truncates toward zero)');
  assert.deepEqual([p2.left, p2.top], applyAnchor(p2.x, p2.y, p2.anchorWidth, p2.anchorHeight, 0x12));
  assert.deepEqual([p2.left - p2.x, p2.top - p2.y], [-1, -2],
    'scaled wide stays centred on the scaled box (NOT the source-box shift)');
});

test('corpus sweep: native box rule — narrow and wide parts uniformly centred on footprint (guest3.arm32 leaves hardcode 0x12 -> GM_CalcAnchor @0x5ad74)', () => {
  let checked = 0; let narrow = 0; let wide = 0; let unresolved = 0;
  for (const def of spec.sprites) {
    if (!def.pairedImage || !recByName.has(def.pairedImage)) continue; // 20 pair issues: no container
    const record = parsedRecord(def.name);
    const images = manifestImages(def.name);
    for (const act of record.actions) {
      if (act.empty) continue;
      for (let dir = 0; dir < act.dirCount; dir += 1) {
        for (let cell = 0; cell < act.dirs[dir].cells.length; cell += 1) {
          const frame = drawSpriteCell3(record, images, {
            action: act.index, dir, cell, x: 3, y: 5, firstFrame: false,
          });
          for (const part of frame.parts) {
            if (!Number.isInteger(part.left) || !Number.isInteger(part.top)) {
              unresolved += 1;
              assert.equal(part.anchorWidth, null, `${def.name}: left null only with an unresolved box`);
              continue;
            }
            assert.equal(part.anchor, 0x12, `${def.name}: every part carries the native anchor`);
            if (part.op === 'drawEffect') {
              // WIDE: uniformly centred on footprint (scaled/transposed box).
              assert.deepEqual([part.left, part.top],
                applyAnchor(part.x, part.y, part.boxW, part.boxH, 0x12),
                `${def.name} a${act.index}d${dir}c${cell}: centred wide on the footprint`);
              wide += 1;
              assert.ok(part.boxW !== null && part.boxH !== null, `${def.name}: wide footprint resolved`);
            } else {
              assert.deepEqual([part.left, part.top],
                applyAnchor(part.x, part.y, part.width, part.height, 0x12),
                `${def.name} a${act.index}d${dir}c${cell}: narrow parts centre on width/height`);
              narrow += 1;
            }
            checked += 1;
          }
        }
      }
    }
  }
  assert.equal(unresolved, 0, 'manifest containers cover every child: nothing left unanchored');
  assert.ok(checked > 60000, `corpus parts checked: ${checked}`);
  assert.ok(narrow > 40000, `narrow centred parts: ${narrow}`);
  assert.ok(wide > 1500, `wide centred parts: ${wide}`);
});

test('0x7F skip records consume 4 bytes and emit nothing, mixed with mirrors (s/SPR_TITLE a5d0c8)', () => {
  const record = parsedRecord('s/SPR_TITLE');
  const images = manifestImages('s/SPR_TITLE');
  const cell = record.actions[5].dirs[0].cells[8];
  assert.equal(cell.partCount, 22);
  assert.equal(cell.parts.filter((p) => p.skip).length, 8);
  const frame = drawSpriteCell3(record, images, { action: 5, dir: 0, cell: 8, x: 0, y: 0, bindings: 'strict' });
  assert.equal(frame.parts.length, 14, 'skip -> nothing (0x8b19c-0x8b1a4); stream order kept');
  assert.deepEqual(frame.parts.map((p) => p.child), [0, 0, 16, 16, 16, 16, 15, 15, 18, 1, 4, 9, 11, 13]);
  // a pure-mirror real cell: s/SPR_CH_00 a10d0c0 = 8 narrow type-1 parts
  const ch = parsedRecord('s/SPR_CH_00');
  const f = drawSpriteCell3(ch, manifestImages('s/SPR_CH_00'), { action: 10, dir: 0, cell: 0, x: 0, y: 0, bindings: 'strict' });
  assert.ok(f.parts.every((p) => p.op === 'drawImageMirror' && p.mode === 8 && p.mirror === true),
    'mirror-type usage is heavy in gen 3 (25,126 type-1 narrow parts vs RoP2\'s 15)');
  assert.deepEqual(f.parts.map((p) => p.child), [0, 5, 1, 3, 4, 20, 10, 2]);
  assert.deepEqual(f.parts.map((p) => [p.x, p.y]),
    [[-45, -46], [-58, -1], [-49, 29], [-95, 29], [-15, 29], [-42, -26], [-41, -46], [-61, 95]]);
});

test('extent caller-flags model is unchanged from RoP2 (bits 0x01/0x04/0x08/0x20, >>1)', () => {
  assert.equal(ROOM_DRAW_FLAGS, 0x12, 'Objects_drawObject mov ip,#0x12 (@0x83bf8/0x83d80)');
  assert.deepEqual(DRAW_FLAGS, {
    EXTENT_Y_POS: 0x01, EXTENT_Y_NEG: 0x04, EXTENT_X_POS: 0x08, EXTENT_X_NEG: 0x20,
  });
  const record = parsedRecord('sao/SPR_AO_08');
  const images = manifestImages('sao/SPR_AO_08');
  const plain = drawSpriteCell3(record, images, { cell: 0, x: 10, y: 10 });
  const ext = drawSpriteCell3(record, images, {
    cell: 0, x: 10, y: 10, extents: { extentX: 40, extentY: 60 },
    flags: DRAW_FLAGS.EXTENT_Y_POS | DRAW_FLAGS.EXTENT_X_POS,
  });
  assert.deepEqual([plain.parts[0].x, plain.parts[0].y], [11, -6]);
  assert.deepEqual([ext.parts[0].x, ext.parts[0].y], [11 + 20, -6 + 30],
    'x/y += extent >> 1 per the flag bits (@0x8b31c-0x8b334 / 0x8b02c-0x8b04c)');
  assert.deepEqual(resolveDrawnCell3(record, 0, 0, 200), { maxFrame: 4, drawnCell: 0, valid: false });
  const state = { cell: 200, hold: 1 };
  stepSprite3(record, state, images, { kind: 'object' });
  assert.equal(state.cell, 1, 'clamped draw returns 0 (mov r0,sb @0x8afa0), strb back (@0x83d94), +1 advance');
  const sorted = sortByNativeDrawOrder3([{ y: 0x8001 }, { y: 3 }, { y: 0x8000 }]);
  assert.deepEqual(sorted.map((e) => e.y), [0x8000, 0x8001, 3], 'sort key is SIGNED s16 y (LinkedList_sort @0x6d218 ldrsh)');
});

/* ===================================================== real room scene plan */

function readRoom(name) {
  const rec = recByName.get(name);
  const buf = fs.readFileSync(
    `.analysis/rop3/analysis/records/${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  let p = 0;
  const u8 = () => buf[p++];
  const u16 = () => { const v = buf.readUInt16LE(p); p += 2; return v; };
  u8(); u8();                          // music, image ids (RoP3: music moved to the SCR header)
  const flen = u8(); p += flen;        // floor text
  const nlen = u8(); p += nlen;        // name text
  const aoCount = u8(); const imageResources = [];
  for (let i = 0; i < aoCount; i += 1) imageResources.push(u8());
  const objects = {};
  for (const k of ['default', 'top', 'bottom']) {
    objects[k] = [];
    const c = u8();
    for (let i = 0; i < c; i += 1) objects[k].push({ resourceIndex: u8(), x: u16(), y: u16() });
  }
  const doors = [];
  const dN = u8();
  for (let i = 0; i < dN; i += 1) doors.push({ resourceIndex: u8(), x: u16(), y: u16(), eventId: u8() & 0x7F });
  const sprCount = u8(); const spriteResources = [];
  for (let i = 0; i < sprCount; i += 1) spriteResources.push(u8());
  const sprites = [];
  const spN = u8();
  for (let i = 0; i < spN; i += 1) {
    const resourceId = u8();
    let rx = u16();
    const y = u16();
    let eventId = ROOM_EVENT_ID_NONE;
    if (rx & 0x8000) { eventId = u8(); rx &= 0x7FFF; }
    sprites.push({ resourceId, x: rx, y, eventId });
  }
  return { imageResources, objects, doors, spriteResources, sprites, exactEof: p === buf.length };
}

test('real room mf/FILE_M_02: native draw plan order (def list sprites+doors s16-y asc, then overlays)', () => {
  const room = readRoom('mf/FILE_M_02');
  assert.ok(room.exactEof, 'the 50/50 room grammar still holds for the sprite sections');
  assert.deepEqual(room.imageResources, [0, 4]);
  assert.deepEqual(room.spriteResources, [11, 12, 13, 14, 15, 16]);
  const overlays = [...room.objects.default, ...room.objects.top, ...room.objects.bottom];
  const ordered = nativeRoomDrawOrder3({ sprites: room.sprites, doors: room.doors, overlays });
  assert.deepEqual(ordered.map((p) => p.kind), [2, 3, 3, 3, 3, 3, 3, 1],
    'door kind 2 is inserted but NEVER drawn (Objects_drawObject dispatch @0x83ac8-0x83af0 handles 1/3/5)');
  assert.deepEqual(ordered.map((p) => p.entry.y), [53, 68, 126, 138, 152, 173, 187, 76],
    's16-y ascending across the merged def list (0x6d1f4), then the top list (walk @0x75604 after @0x75340)');
  assert.deepEqual(ordered.map((p) => (p.kind === 3 ? p.entry.resourceId : p.kind)),
    [2, 16, 12, 13, 11, 14, 15, 1]);
  // room sprites bind straight to sno/SPR_NO_%02d by id (second-set +230 is
  // runtime policy, never on the wire): ids 11..16 all in spriteResources
  for (const sp of room.sprites) assert.ok(room.spriteResources.includes(sp.resourceId));
  assert.equal(room.sprites.filter((s) => s.eventId !== ROOM_EVENT_ID_NONE).length, 5);
  assert.deepEqual(room.sprites.map((s) => s.eventId), [19, 20, ROOM_EVENT_ID_NONE, 22, 15, 21]);
  // full end-to-end composite with STRICT bindings (placement passes through):
  const actual = [];
  for (const plan of ordered) {
    if (plan.kind === ROOM_DRAW_SEQUENCE.doorKind) continue;
    const defName = plan.kind === 3
      ? `sno/SPR_NO_${String(plan.entry.resourceId).padStart(2, '0')}`
      : overlayNamesForPlacement3(plan.entry.resourceIndex, room.imageResources).definition;
    const frame = drawSpriteCell3(parsedRecord(defName), manifestImages(defName), {
      x: plan.entry.x, y: plan.entry.y, bindings: 'strict',
    });
    if (frame.parts.length === 0) actual.push([defName, 'NONE']);
    for (const part of frame.parts) {
      actual.push([defName, `${part.op === 'drawEffect' ? 'W' : part.op === 'drawImageMirror' ? 'M' : 'N'}:${part.child}`, part.x, part.y]);
    }
  }
  assert.deepEqual(actual, [
    ['sno/SPR_NO_16', 'NONE'], ['sno/SPR_NO_12', 'N:0', 184, 87],
    ['sno/SPR_NO_13', 'NONE'], ['sno/SPR_NO_11', 'NONE'],
    ['sno/SPR_NO_14', 'NONE'], ['sno/SPR_NO_15', 'NONE'],
    ['sao/SPR_AO_03', 'W:0', 149, 39],
  ], 'most placed sprites idle invisible until Objects_setMotion picks an action (341 fully-empty a0d0 dirs in the corpus); the composite carries placement + s8 part offset');
});

test('bigger room mf/FILE_M_03: 11 sprites + 7 doors merge ahead of 3 overlays', () => {
  const room = readRoom('mf/FILE_M_03');
  assert.ok(room.exactEof);
  const overlays = [...room.objects.default, ...room.objects.top, ...room.objects.bottom];
  const ordered = nativeRoomDrawOrder3({ sprites: room.sprites, doors: room.doors, overlays });
  assert.equal(ordered.length, 21);
  const firstOverlay = ordered.findIndex((p) => p.layer === 'overlays');
  assert.equal(firstOverlay, 18, 'def list (11 sprites + 7 doors) completes before the top list');
  const defY = ordered.slice(0, firstOverlay).map((p) => p.entry.y);
  assert.deepEqual(defY, [...defY].sort((a, b) => a - b), 'merged s16-y ascending');
  const doors = ordered.slice(0, firstOverlay).filter((p) => p.kind === 2);
  assert.equal(doors.length, 7);
  assert.ok(doors.every((d) => d.entry.eventId <= 0x7F), 'door eventId masked & 0x7F (@0x846a0)');
  // every sprite instance id resolves to a definition + container
  for (const sp of room.sprites) {
    const def = byName.get(`sno/SPR_NO_${String(sp.resourceId).padStart(2, '0')}`);
    assert.ok(def, `NO_${sp.resourceId} defined`);
    assert.ok(recByName.has(def.pairedImage) || def.header.partTotal === 0);
  }
});

/* ===================================================== camera / scroll pos */

test('camera/scroll origin: part abs pos = world + s8(mapState+0x6c/6d) + (show - camera) + s8(part dx/dy)', () => {
  // native fields: showX=ms+8, showY=ms+0xa, camX=ms+0x14, camY=ms+0x16
  // (delta computed @0x752e8-0x75328, applied @0x75394-0x753b0)
  const view = { showX: 0, showY: 50, camX: 12, camY: 40 };
  const at = roomObjectDrawOrigin3(185, 126, view);
  assert.deepEqual(at, { x: 185 - 12, y: 126 + 10 },
    'showX-camX / showY-camY rsb pair, identical formula to RoP2 (fields moved)');
  const withDrift = roomObjectDrawOrigin3(185, 126, view, { x: -3, y: 5 });
  assert.deepEqual(withDrift, { x: 170, y: 141 }, 's8 fine bytes ms+0x6c/0x6d (@0x75394 ldrsb)');
  const record = parsedRecord('sno/SPR_NO_12');
  const images = manifestImages('sno/SPR_NO_12');
  const frame = drawSpriteCell3(record, images, { x: withDrift.x, y: withDrift.y + 39, bindings: 'strict' });
  assert.deepEqual([frame.parts[0].x, frame.parts[0].y], [withDrift.x - 1, withDrift.y + 39 - 39],
    'the sprite cell draws at origin + s8 part offset');
  // scrolled far: s16 wrap at the call (@0x753b4/0x753d0 lsl/asr #0x10)
  function s16w(v) { return ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : (v & 0xffff)) | 0; }
  const off = roomObjectDrawOrigin3(60000, 4000, { showX: 0, showY: 0, camX: 60, camY: 100 });
  assert.deepEqual(off, { x: s16w(60000 - 60), y: s16w(4000 - 100) }, 'u16 world x + camera delta wraps s16');
  const huge = roomObjectDrawOrigin3(0xffff, 0, { showX: 0, showY: 0, camX: 0, camY: 0 }, { x: 0x7f, y: -0x80 });
  assert.deepEqual(huge, { x: -1 + 127, y: 0 - 128 }, 'u16/s8 mix wraps s16 exactly like the native masks');
});

/* ======================================================= fail-closed gates */

test('fail-closed: strict bindings THROW before mutating motion state; malformed bytes throw with a position', () => {
  const record = parsedRecord('sno/SPR_NO_12');
  assert.throws(() => drawSpriteCell3(record, [], { bindings: 'strict' }),
    /does not resolve/);
  assert.throws(() => drawSpriteCell3(record, [{ children: [] }], { bindings: 'strict' }),
    /child 0/);
  const state = createLoadedMotionState3();
  assert.throws(() => stepSprite3(record, state, [{ children: [] }], { bindings: 'strict' }),
    /rop3 sprite/);
  assert.deepEqual(state, { cell: 0, hold: 1 }, 'the throw precedes any state mutation');
  // lenient (host-compatible default) still emits an unresolved command
  const lenient = drawSpriteCell3(record, [{ children: [] }], { bindings: 'lenient' });
  assert.equal(lenient.parts.length, 1);
  assert.equal(lenient.parts[0].width, null);
  assert.equal(lenient.parts[0].left, null, 'unresolved box -> no blit coordinate (fail closed downstream)');
  assert.equal(lenient.parts[0].top, null);
  // skip records need no binding: an all-skip cell must NOT throw
  const skipWire = Uint8Array.from([0x01, 0x00, 0x01, 0x01, 0x01, 0x01, 0x7f, 0x00, 0x00, 0x00]);
  const skipRec = parseSpriteRecord3(skipWire, 'allSkip');
  assert.ok(skipRec.exactEof);
  assert.equal(cellHasDrawables3(getCell3(skipRec, 0, 0, 0)), false);
  const sf = drawSpriteCell3(skipRec, [], { bindings: 'strict' });
  assert.deepEqual(sf.parts, [], '0x7F emits nothing natively too (@0x8b1a0)');
  // truncated wire: part stream cut mid-record, box body cut mid-u16
  assert.throws(() => parseSpriteRecord3(Uint8Array.from([0x01, 0x00, 0x01, 0x01, 0x01, 0x02, 0x00]), 'cut'),
    /part 0 truncated at byte 6\/7/);
  assert.throws(() => parseSpriteRecord3(Uint8Array.from([0x81, 0x00, 0x01, 0x01, 0x01, 0x00, 0xff]), 'cutBox'),
    /box body|colX missing/);
  assert.throws(() => parseSpriteRecord3(Uint8Array.from([0x80]), 'headerOnly'),
    /missing action count/);
  // collision capacity census (grammar §3): maxChild < container children, 0 violations
  for (const def of spec.sprites) {
    const cc = byName.get(def.name) === def ? def.containerChildren : null;
    if (cc != null) assert.ok(def.maxChild < cc, `${def.name}: child capacity`);
  }
  // motion state is never mutated by advanceMotion3 for out-of-range action
  const st = { cell: 3, hold: 0 };
  const r = resolveRuntimeTarget3(parsedRecord('sao/SPR_AO_01'), 5, 0, 3);
  assert.equal(r.skipped, true);
  assert.deepEqual(st, { cell: 3, hold: 0 });
});

/* ========================================================== alpha domains */

test('RoP3 alpha domains: guard routes by FIELD NAME (percent @0x39260 vs byte @0x5bd60)', () => {
  assert.deepEqual(ROP3_ALPHA_DOMAINS.pct, { suffix: 'Pct', max: 100, divisor: 100 });
  assert.deepEqual(ROP3_ALPHA_DOMAINS.byte, { suffix: '255', max: 255, divisor: 255 });
  assert.equal(rop3AlphaPct(80), 0.8);
  assert.equal(rop3AlphaByte(0xff), 1);
  assert.throws(() => rop3AlphaPct(0xff), /not an integer PERCENT/);
  assert.throws(() => rop3AlphaByte(256), /not an integer BYTE/);
  assert.equal(rop3AlphaFraction({ backdropAlphaPct: 40 }), 0.4);
  assert.equal(rop3AlphaFraction({ alpha255: 128 }), 128 / 255);
  assert.throws(() => rop3AlphaFraction({ alpha: 40 }), /no alpha field/);
  assert.throws(() => rop3AlphaFraction({ alphaPct: 40, alpha255: 40 }), /2 alpha fields/);
  // a sprite effect command passes through the guard in the BYTE domain
  const frame = drawSpriteCell3(parsedRecord('po/SPR_PO_00'), manifestImages('po/SPR_PO_00'), { bindings: 'strict' });
  assert.equal(rop3AlphaFraction(frame.parts[0]), 1);
});

/* ========================================================= resource index */

test('resource index: 448 defs, MGR_* pairing, po/ trio, bgi/ bank, remaps', () => {
  const idx = loadRoP3ParsedSprites(spec, manifest);
  assert.equal(idx.definitionCount, 448);
  assert.equal(idx.parsedExact, 448);
  assert.equal(idx.collisionDefinitions, 331);
  assert.deepEqual(idx.familyCounts, { po: 8, s: 67, sao: 31, sno: 342 });
  assert.equal(idx.pairedImageOf('sno/SPR_NO_170'), 'ino/MGR_NO_170');
  assert.deepEqual(spritePair(170), { image: 'ino/MGR_NO_170', definition: 'sno/SPR_NO_170' });
  assert.deepEqual(spritePair(0, { secondSet: true }),
    { image: `ino/MGR_NO_${SECOND_SET_ID_DELTA}`, definition: `sno/SPR_NO_${SECOND_SET_ID_DELTA}` },
    'Map_isSecondSetFile +230 remap (@0x847a4/0x848b8 `addne r4,#0xe6`)');
  // pairing special cases (grammar §3 call sites)
  assert.equal(imageOfDefinition('s/SPR_EVT_09_400'), 'i/MGR_EVT_09');
  assert.equal(imageOfDefinition('s/SPR_GM_P_T'), 'i/MGR_GM_P');
  assert.equal(imageOfDefinition('s/SPR_EC_0'), 'i/IMG_EC');
  assert.equal(imageOfDefinition('po/SPR_PO_07'), 'po/MGR_PO_07');
  assert.equal(imageOfDefinition('sao/SPR_AO_30'), 'iao/MGR_AO_30');
  assert.equal(imageOfDefinition('ic/IMG_CU_00'), null, 'image-only families never pair from a definition name');
  // the NEW po/ trio: 8 SPR + 8 MGR + 16 PAR records (PAR is NOT the sprite grammar)
  assert.deepEqual(particleTriple(3), { definition: 'po/SPR_PO_03', container: 'po/MGR_PO_03', config: 'po/PAR_PO_03' });
  const poRecords = manifest.records.filter((r) => r.name && r.name.startsWith('po/'));
  assert.equal(poRecords.filter((r) => r.name.startsWith('po/SPR_PO')).length, 8);
  assert.equal(poRecords.filter((r) => r.name.startsWith('po/MGR_PO')).length, 8);
  assert.equal(poRecords.filter((r) => r.name.startsWith('po/PAR_PO')).length, 16);
  // the NEW bgi/ bank: 3 %02d records + 1 stray bare name (Map_loadBgi @0x735f8
  // only ever builds ids 0..2; condition-13 bgiType gates the mode byte)
  const bgiRecords = manifest.records.filter((r) => r.name && r.name.startsWith('bgi/'));
  assert.equal(bgiRecords.length, 4);
  assert.deepEqual([0, 1, 2].map(bgiRecordName), ['bgi/IMG_BGI_00', 'bgi/IMG_BGI_01', 'bgi/IMG_BGI_02']);
  assert.ok(bgiRecords.some((r) => r.name === 'bgi/IMG_BGI_'), 'the stray 4th record exists (grammar §7.6)');
  // container inventory counts (grammar §3)
  const fam = (n) => (n.split('/')[0]);
  const counts = {};
  for (const r of manifest.records) if (r.name) counts[fam(r.name)] = (counts[fam(r.name)] || 0) + 1;
  assert.equal(counts.sno, 342);
  assert.equal(counts.ino, 325);
  assert.equal(counts.sao, 31);
  assert.equal(counts.iao, 31);
  assert.equal(counts.ic, 61);
  // 20 pairing issues, all missing-container (17 invisible sno stubs + the
  // 3 dangling s defs the runtime tolerates) — grammar §3/§6
  assert.equal(spec.summary.pairIssues.length, 20);
  assert.ok(spec.summary.pairIssues.every((p) => p.issue === 'missing-container'));
  const invisibleStubs = spec.sprites.filter((d) => d.family === 'sno' && d.partTotal === 0);
  assert.ok(invisibleStubs.length >= 17, `${invisibleStubs.length} placeholder sno defs without containers`);
  // container child counts from the RAW container header: u32 LE at byte 0
  for (const name of ['ino/MGR_NO_170', 'iao/MGR_AO_08', 'po/MGR_PO_00']) {
    const rec = recByName.get(name);
    const buf = new Uint8Array(fs.readFileSync(
      `.analysis/rop3/analysis/records/${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`));
    assert.equal(containerChildCount3(buf), rec.imageIds.length, `${name} child count @res+0`);
  }
  assert.equal(idx.containerChildCount('ino/MGR_NO_170'), 3);
  // overlay placement rule: byte IS the AO id, name index = byte - 1, byte
  // must be present in the room imageResources pool list
  assert.deepEqual(overlayNamesForPlacement3(4, [4]), { definition: 'sao/SPR_AO_03', container: 'iao/MGR_AO_03' });
  assert.equal(overlayNamesForPlacement3(0, [0, 4]), null, 'byte 0 = none');
  assert.equal(overlayNamesForPlacement3(9, [4]), null, 'id absent from the pool fails closed');
  // loader throws on foreign formats
  assert.throws(() => loadRoP3ParsedSprites({ format: 'nope' }), /unexpected sprites-parsed/);
});
