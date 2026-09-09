/** GAME-PACK 2 (RoP2) SPRITE / SCENE RENDER FIDELITY oracles.
 *
 * Pins the RENDER semantics (not the proven record grammar) against the
 * binary, each rule cited to a symbol + hex address in
 * `.analysis/rop2/native/assets/guest/libroomofprey2.arm32`:
 *
 *   Objects_drawObject @0x6d6b4  kind-3 room sprites (cell at record+0x44,
 *     0x6d7cc/0x6d7f4, advance EVERY frame 0x6d820-0x6d830, end-freeze
 *     0x6d84c-0x6d870) and kind-1 overlays/cursors (cell at desc+0x1A,
 *     0x6d948, advance GATED by MainFrame_Get()->counter bit0
 *     0x6d97c-0x6d9a8 -> once every 2nd frame; counter at 0x5bfa4-0x5bfb4,
 *     end sets hold WITHOUT counter rewrite 0x6d9e0-0x6d9ec -> loops).
 *   hold byte desc+0x19: 0 end-detect, 1 loader-loop (Objects_loadObject
 *     writes 1 for every placed object: 0x6de0c kind-1, 0x6e1cc kind-3),
 *     0xFF frozen (0x6d81c). Reset path Objects_setMotion @0x6d2b4
 *     (+0x17=action, +0x19=hold, +0x1A=0, record+0x44=0).
 *   Out-of-range action: Objects_drawObject returns BEFORE the draw and
 *   before the store/advance (0x6d7a0-0x6d7c0).
 *   SP_drawSprite @0x71fc4: clamp to cell 0 (0x72024-0x72058), s8
 *   maxFrame (SP_getMaxFrame @0x719b4 `ldrb/sub#1/lsl#0x18/asr#0x18`),
 *   calloc-zero cell word = blob offset 0 = the record's FIRST parsed cell
 *   (0x72050-0x720b0 + grammar §0), sequential part loop (0x72210-0x72304),
 *   0x7F skip consumes 4B emits nothing (0x7221c-0x72224),
 *   `images[b0&0x1F] + child*16` sticky (0x72244-0x72294), narrow ops
 *   0->DM_DrawImage flip 0x10 + anchor 0x12 / 1->Mirror 8 / 2,3->Mirror 4
 *   (0x72274-0x72284,
 *   0x72360), wide -> DM_DrawEffect mode {0:0x10,1:8,2/3:4} scale p8>>2
 *   args p4<<2/p5<<2/p6<<1/p7 (0x72114-0x721a0).
 *   Map_drawMap @0x5f0a8 order: bgFill (0x5f0d0) -> bgi (Map_drawMapImg
 *   0x5f1e0) -> def list = sprites+doors, s16-y ascending (walk 0x5f1f0,
 *   sort key node+2 0x5b194-0x5b1f0) -> top list = overlays (0x5f4b8) ->
 *   fgi (0x603f8) / mask+cursor (0x603ac/0x5f6e4) -> effects.
 *   Sprite origin = u16 world + s8 mapState+0x22/0x23 + (showX-camX,
 *   showY-camY): 0x5f190-0x5f198 + 0x5f338-0x5f354, Map_getShowX [ms+8]
 *   @0x5cfec, Map_getCameraX [ms+0x14] @0x5d0c4 (same in Cursor_drawCursor
 *   0x30ee8-0x30f78).
 *
 * All sprite geometry comes from NUMERIC dimensions in
 * `public/assets2/manifest.json` (imageIds -> width/height); no image bytes
 * are ever read. Wire bytes are re-synthesized from the byte-verified part
 * dumps (`parsed-raw.json`) and SHA-256-pinned against `sprites-parsed.json`
 * before use, so every test runs on genuine record bytes.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  parseSpriteRecord, getMaxFrame, getCell,
  createMotionState, createLoadedMotionState, advanceMotion, resolveDrawnCell,
  resolveRuntimeTarget, firstParsedCell, MOTION_HOLD,
  drawSpriteCell, stepSprite, ROOM_DRAW_FLAGS, IMAGE_CHILD_STRIDE, EFFECT_MODE,
  NARROW_OPS, PART_ANCHOR,
  nativeRoomDrawOrder, sortByNativeDrawOrder, roomObjectDrawOrigin, ROOM_DRAW_SEQUENCE,
} from '../src/render/rop2/sprite.js';
import { ANCHOR_CENTER, applyAnchor } from '../src/render/anchors.js';
import { overlayNamesForPlacement, imageOfDefinition } from '../src/resources/rop2/sprites.js';
import { rop2MapView, rop2WorldToScreen } from '../src/render/viewport.js';

const specDir = fileURLToPath(new URL('../.analysis/rop2/spec-sprites/', import.meta.url));
const parsed = JSON.parse(fs.readFileSync(specDir + 'sprites-parsed.json', 'utf8'));
const rawDump = JSON.parse(fs.readFileSync(specDir + 'parsed-raw.json', 'utf8'));
const maps = JSON.parse(fs.readFileSync(
  fileURLToPath(new URL('../.analysis/rop2/assets/maps.json', import.meta.url)), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(
  fileURLToPath(new URL('../public/assets2/manifest.json', import.meta.url)), 'utf8'));

const byName = new Map(parsed.sprites.map((s) => [s.name, s]));
const byte = (v) => (v < 0 ? v + 256 : v);

/** Rebuild one definition's exact wire bytes from the byte-verified dump. */
function synthesizeRecordBytes(def) {
  const raw = rawDump[def.name];
  assert.ok(raw, `parsed-raw.json has ${def.name}`);
  const out = [];
  out.push(def.header.flagsByte, ...def.header.table, def.header.actionCount);
  for (let g = 0; g < def.actions.length; g += 1) {
    const act = def.actions[g];
    out.push(byte(act.dirCount));
    if (act.empty) continue;
    for (let j = 0; j < act.dirs.length; j += 1) {
      const dir = act.dirs[j];
      out.push(dir.cellCount);
      for (let k = 0; k < dir.cells.length; k += 1) {
        const cell = dir.cells[k];
        out.push(byte(raw.actions[g][j][k].F));
        for (const part of raw.actions[g][j][k].parts) {
          for (let q = 0; q < part.hex.length / 2; q += 1) {
            out.push(parseInt(part.hex.slice(q * 2, q * 2 + 2), 16));
          }
        }
        if (def.header.hasCollision) {
          out.push(byte(cell.box.colX));
          if (cell.box.colX !== -1) out.push(byte(cell.box.colY), byte(cell.box.colW), byte(cell.box.colH));
        }
      }
    }
  }
  const bytes = Uint8Array.from(out);
  assert.equal(bytes.length, def.byteLength, `${def.name} byte length`);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), def.sha256,
    `${def.name} sha256 (wire bytes are the genuine record)`);
  return bytes;
}

function parsedRecord(name) {
  return parseSpriteRecord(synthesizeRecordBytes(byName.get(name)), name);
}

/** `SP_loadSprite` caller image array from NUMERIC manifest dims only. */
function manifestImages(defName) {
  const containerName = imageOfDefinition(defName);
  const rec = manifest.records.find((r) => r.name === containerName);
  assert.ok(rec, `${defName}: paired container ${containerName} not in manifest`);
  const children = rec.imageIds.map((id) => {
    const img = manifest.images.find((i) => i.id === id);
    assert.ok(img, `${containerName}: image ${id} not in manifest`);
    return { id, width: img.width, height: img.height };
  });
  return { containerName, images: [{ children }] };
}

/* ===================================================== tick rate / advance */

test('kind-3 room sprite advances EVERY frame and loops at the loader hold (0x6d820-0x6d830, hold=1 @0x6e1cc)', () => {
  const record = parsedRecord('s/SPR_EVT_29');
  const { images } = manifestImages('s/SPR_EVT_29');
  assert.equal(getMaxFrame(record, 0, 0), 7, 'cellCount 8 -> s8 maxFrame 7 (SP_getMaxFrame 0x719b4)');
  const state = createLoadedMotionState();
  assert.deepEqual(state, { cell: 0, hold: MOTION_HOLD.LOADER }, 'loader default hold byte = 1');
  const cells = [];
  const effectArg6 = [];
  for (let t = 0; t < 18; t += 1) {
    const frame = stepSprite(record, state, images, { kind: 'object', x: 10, y: 20 });
    assert.equal(frame.skipped, false);
    cells.push(frame.drawnCell);
    assert.equal(frame.parts.length, 1, 'every EVT_29 cell is one wide part');
    // cells are distinguishable by p6 (0x1e,0x3c,...): effectArgs = p5,p6,p7,p8
    const [part] = frame.parts;
    // effectArgs is hex of p5,p6,p7,p8 — EVT_29 varies p7 per cell (0x1e,0x3c,...)
    const p7 = parseInt(record.actions[0].dirs[0].cells[frame.drawnCell].parts[0].effectArgs.slice(4, 6), 16);
    effectArg6.push([part.effectParams.arg7, p7]);
    assert.equal(part.x, 10, 'wide part dx 0 applied to the passed origin');
    assert.equal(part.y, 20 - 60, 'wide part dy s8(-60) applied');
  }
  assert.deepEqual(cells, [0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7, 0, 1],
    'full-rate advance; overrun clamps to 0 and the loop continues (never freezes)');
  assert.equal(state.hold, 1, 'loader hold stays 1: end detection never runs (0x6d834)');
  assert.ok(effectArg6.every(([a, b]) => a === b),
    'arg7 is p7 verbatim of the drawn cell in every tick (0x7214c)');
  assert.equal(new Set(cells.map((c) => JSON.stringify(effectArg6[c]))).size, 8);
});

test('hold regimes: scripted hold=0 plays once and freezes at maxFrame; frozen never advances (0x6d84c-0x6d874)', () => {
  const record = parsedRecord('s/SPR_EVT_29');
  const { images } = manifestImages('s/SPR_EVT_29');
  const state = createMotionState(); // Objects_setMotion(..., hold=0) reset value
  const cells = [];
  for (let t = 0; t < 12; t += 1) {
    cells.push(stepSprite(record, state, images, { kind: 'object' }).drawnCell);
  }
  assert.deepEqual(cells, [0, 1, 2, 3, 4, 5, 6, 7, 7, 7, 7, 7],
    'kind-3 end: hold=0xFF + counter clamped to maxFrame (strb r0 @0x6d870)');
  assert.equal(state.hold, 0xff);
  assert.equal(state.cell, 7);
  const frozenCells = [];
  for (let t = 0; t < 4; t += 1) frozenCells.push(stepSprite(record, state, images, { kind: 'object' }).drawnCell);
  assert.deepEqual(frozenCells, [7, 7, 7, 7], 'frozen object keeps painting the last cell (0x6d81c skips advance)');
  // animate argument: Objects_drawObject returns before the advance when the
  // caller passes animate != 0 (0x6d7f8 cmp r8,#0); Map_drawMap always passes 0
  // (0x5f284/0x5f36c/0x5f550/0x5f694), so room animation is driver-controlled.
  const paused = createLoadedMotionState();
  stepSprite(record, paused, images, { kind: 'object', animate: false });
  assert.deepEqual(paused, { cell: 0, hold: 1, drawnCell: 0 });
});

test('kind-1 overlays advance once every 2nd frame (MainFrame parity 0x6d97c-0x6d9a8) and loop on overrun', () => {
  const record = parsedRecord('sao/SPR_AO_01');
  const { images } = manifestImages('sao/SPR_AO_01');
  assert.equal(getMaxFrame(record, 0, 0), 2);
  const parity = (counter) => (counter & 1) === 0; // gate: advance when bit0 clear
  const loop = (state) => {
    const seq = [];
    for (let frame = 0; frame < 12; frame += 1) {
      seq.push(stepSprite(record, state, images, { kind: 'cursor', gateOpen: parity(frame) }).drawnCell);
    }
    return seq;
  };
  const loaded = createLoadedMotionState();
  assert.deepEqual(loop(loaded), [0, 1, 1, 2, 2, 0, 0, 1, 1, 2, 2, 0],
    'half-rate motion; overrun cell clamps to 0 in the next draw (0x72024-0x72058) -> loops');
  assert.equal(loaded.hold, 1, 'loader hold: no end check ever (0x6d9c0)');
  const scripted = createMotionState();
  assert.deepEqual(loop(scripted), [0, 1, 1, 2, 2, 0, 0, 1, 1, 2, 2, 0],
    'even with end detection (hold=0) kind 1 sets hold WITHOUT clamping (0x6d9e8-0x6d9ec) and keeps cycling');
  assert.equal(scripted.hold, 0xff, 'the end byte is set at the first overrun (mvngt/strbgt)');
  // two parts per cell keep their stream order on every drawn cell
  const frame = drawSpriteCell(record, images, { cell: 2 });
  const c2 = record.actions[0].dirs[0].cells[2];
  assert.equal(frame.parts.length, c2.parts.length);
  assert.deepEqual(frame.parts.map((p) => [p.child, p.x, p.y]), c2.parts.map((p) => [p.child, p.x, p.y]),
    'composite order = part stream order (loop 0x72210-0x72304)');
});

/* ============================================== action gating / word-zero */

test('out-of-range action: skipped entirely, motion state untouched (0x6d7b4-0x6d7c0)', () => {
  const record = parsedRecord('sao/SPR_AO_01');
  const { images } = manifestImages('sao/SPR_AO_01');
  assert.equal(record.header.actionCount, 2);
  for (const action of [2, 99, 0x80]) { // s8(0x80) = -128 < 0 also skips (ldrsb)
    const state = createLoadedMotionState();
    const frame = stepSprite(record, state, images, { kind: 'object', action });
    assert.equal(frame.skipped, true, `action ${action} skipped`);
    assert.equal(frame.drawnCell, null);
    assert.deepEqual(frame.parts, []);
    assert.deepEqual(state, { cell: 0, hold: 1 }, 'no store, no advance: counter bytes stay as-is');
  }
  const inRange = stepSprite(record, createMotionState(), images, { action: 1, kind: 'object' });
  assert.equal(inRange.skipped, false, 'action 1 < actionCount draws (dirCounts [1,1])');
});

test('zeroed runtime word = blob offset 0: empty action/dirs draw the FIRST parsed cell (calloc blocks, 0x72050-0x720b0)', () => {
  // wire: G=2; action0: 1 dir, 1 cell, one narrow part (child 7, dx 3, dy -4);
  //       action1: dirCount 0 (empty).
  const wire = Uint8Array.from([0x01, 0x00, 0x02,
    0x01, 0x01, 0x01, 0x00, 0x07, 0x03, 0xfc,
    0x00]);
  const rec = parseSpriteRecord(wire, 'wordZero');
  assert.ok(rec.exactEof);
  assert.equal(rec.actions[1].empty, true);
  const images = [{ children: Array.from({ length: 8 }, (_, i) => ({ width: 2 + i, height: 3 + i })) }];

  const rt = resolveRuntimeTarget(rec, 1, 0, 0);
  assert.equal(rt.skipped, false);
  assert.equal(rt.wordZero, true);
  assert.equal(rt.target.index, 0);
  const frame = drawSpriteCell(rec, images, { action: 1, dir: 0, x: 5, y: 5 });
  assert.equal(frame.drawnCell, 0, 'maxFrame = s8(0-1) = -1 -> clamp to 0');
  assert.equal(frame.wordZero, true);
  assert.equal(frame.parts.length, 1, 'native draws the first parsed cell, not nothing');
  assert.deepEqual([frame.parts[0].x, frame.parts[0].y], [8, 1], 'origin + s8 dx/dy');
  assert.deepEqual([frame.parts[0].width, frame.parts[0].height], [9, 10], 'images[0]+7*16 child record');

  // dir beyond dirCount reads the same zeroed region
  assert.equal(resolveRuntimeTarget(rec, 0, 2, 0).wordZero, true);
  assert.equal(drawSpriteCell(rec, images, { action: 0, dir: 2 }).parts[0].child, 7);
  // dir < 0 returns before addressing (0x71ff4-0x72008): no quirk, no parts
  const neg = resolveRuntimeTarget(rec, 0, -1, 0);
  assert.equal(neg.target, null);
  assert.equal(neg.wordZero, false);
  assert.deepEqual(drawSpriteCell(rec, images, { dir: -1 }).parts, []);
  // the quirk does not redirect via the port firstFrame policy: drawnCell 0
  assert.equal(frame.parts[0].op, 'drawImage');

  // stepping an empty action keeps drawing the first cell forever: 1 -> clamp 0
  const state = createLoadedMotionState();
  const seq = [];
  for (let t = 0; t < 3; t += 1) {
    const f = stepSprite(rec, state, images, { kind: 'object', action: 1 });
    seq.push([f.drawnCell, f.parts.length]);
  }
  assert.deepEqual(seq, [[0, 1], [0, 1], [0, 1]],
    'counter overrun clamps to 0 and strbs back (0x6d7f4) while hold=1 advances (0x6d834)');
});

test('getMaxFrame is s8 like the native byte math; cellCount 0 dirs stay drawable-empty', () => {
  const wire = Uint8Array.from([0x01, 0x00, 0x01, 0x01, 0x00]); // 1 dir, 0 cells
  const rec = parseSpriteRecord(wire, 'zeroDir');
  assert.equal(getMaxFrame(rec, 0, 0), -1, 'ldrb 0, sub #1 -> s8 -1');
  const rt = resolveRuntimeTarget(rec, 0, 0, 0);
  assert.equal(rt.skipped, false);
  assert.equal(rt.wordZero, false, 'a record with NO parsed cells has nothing to redirect to');
  assert.deepEqual(drawSpriteCell(rec, [], {}).parts, []);
});

/* =================================================== part composite order */

test('real cell s/SPR_C_0 a7d0 emits stream-order commands: N0, [skip->nothing], W2(p8=0x10 plain), N0', () => {
  const record = parsedRecord('s/SPR_C_0');
  const { images } = manifestImages('s/SPR_C_0'); // i/IMG_C_0, 8 children
  const cell = record.actions[7].dirs[0].cells[0];
  assert.equal(cell.parts.length, 4, 'parsed stream keeps the 0x7F skip record');
  assert.equal(cell.parts[1].skip, true);
  const frame = drawSpriteCell(record, images, { action: 7, dir: 0, cell: 0, x: 50, y: 60 });
  assert.equal(frame.parts.length, 3, 'skip consumes 4 bytes and emits nothing (0x7221c-0x72224)');
  assert.deepEqual(frame.parts.map((p) => p.op), ['drawImage', 'drawEffect', 'drawImage'],
    'composite follows the part stream order');
  assert.deepEqual(frame.parts.map((p) => p.child), [2, 5, 1]);
  assert.deepEqual(frame.parts.map((p) => p.childByteOffset), [2, 5, 1].map((c) => c * IMAGE_CHILD_STRIDE),
    'images[b0&0x1F] + child*16 addressing (0x72294 lsl r3,child,#4)');
  assert.deepEqual(frame.parts.map((p) => [p.x, p.y]), [[50, 60], [50, 60], [54, 60]]);
  assert.deepEqual(frame.parts.map((p) => p.mode), [0x10, 0x10, 0x10],
    'drawImage carries the DM_DrawImage flip slot 0x10 (the old 0x12 was the ANCHOR arg, now base.anchor = PART_ANCHOR)');
  assert.deepEqual(frame.parts.map((p) => p.mirror), [false, false, false],
    'hex 80050000191b00ff10: p8=0x10 -> selector 0 -> plain effect mode 0x10 (0x72148)');
  assert.deepEqual(frame.parts[1].effectParams, { arg4: 0x19 << 2, arg5: 0x1b << 2, arg6: 0, arg7: 0xff, p8: 0x10 });
  const c0 = manifest.records.find((r) => r.name === 'i/IMG_C_0');
  const dims = c0.imageIds.map((id) => {
    const im = manifest.images.find((i) => i.id === id);
    return [im.width, im.height];
  });
  assert.deepEqual(frame.parts.map((p) => [p.width, p.height]), [2, 5, 1].map((c) => dims[c]),
    'child record w/h come from the manifest numbers only (16-byte Gbm record)');
  // dir 2/3 start with the skip record: still 3 commands, same children
  for (const d of [2, 3]) {
    const f = drawSpriteCell(record, images, { action: 7, dir: d, x: 0, y: 0 });
    assert.deepEqual(f.parts.map((p) => p.child), [2, 5, 1], `dir ${d} skip-first cell`);
    assert.deepEqual(f.parts.map((p) => p.op), ['drawImage', 'drawEffect', 'drawImage']);
  }
});

test('mirrored parts: narrow type 1 -> DM_DrawImageMirror mode 8, type 2 -> mode 4 (0x72274-0x72284, bl 0x722f0)', () => {
  const record = parsedRecord('s/SPR_CH_00'); // i/IMG_CH_00 (15 children)
  const { images } = manifestImages('s/SPR_CH_00');
  const frame = drawSpriteCell(record, images, { action: 12, dir: 0, cell: 0, x: 100, y: 100 });
  assert.equal(frame.parts.length, 4);
  assert.ok(frame.parts.every((p) => p.op === 'drawImageMirror' && p.mode === 8 && p.mirror === true),
    's/SPR_CH_00 a12c0: four b0=0x20 narrow parts, type (b0>>5)&3 = 1 -> mode 8');
  assert.deepEqual(frame.parts.map((p) => p.child), [1, 0, 6, 13]);
  assert.deepEqual(frame.parts.map((p) => [p.x, p.y]), [[29, 147], [40, 57], [50, 65], [45, 81]],
    's8 part offsets (x: -71,-60,-50,-55; y: 47,-43,-35,-19) on the draw origin');
  const cctr = parsedRecord('s/SPR_CCTR');
  const wideParts = cctr.actions[0].dirs[0].cells[0].parts;
  const wide = drawSpriteCell(cctr, [{ children: Array.from({ length: 2 }, () => ({ width: 4, height: 4 })) }], { cell: 0 });
  assert.equal(wide.parts.length, wideParts.length);
  assert.deepEqual(wide.parts.map((p) => p.mode), wideParts.map((w) => EFFECT_MODE[w.p8 & 3]),
    'effect mode from the FINAL byte p8&3: {0:0x10 plain, 1:8, 2/3:4} (0x72124-0x72170)');
  assert.deepEqual(wide.parts.map((p) => p.mirror), wideParts.map((w) => (w.p8 & 3) !== 0));
  assert.ok(wide.parts.some((p) => p.mode === 4 && p.mirror === true), 'tails 0x12 -> selector 2 -> mode 4 flip');
});

/* ==================================================== real room scene plan */

function room2Plan() {
  const room = maps.maps.find((r) => r.id === 2);
  assert.ok(room, 'maps.json keeps room id 2');
  const overlays = [
    ...(room.objects.default || []),
    ...(room.objects.top || []),
    ...(room.objects.bottom || []),
  ];
  const ordered = nativeRoomDrawOrder({ sprites: room.sprites, doors: room.doors, overlays });
  return { room, overlays, ordered };
}

test('real room 2 draw plan order: doors+sprites (def list, s16-y asc) strictly before overlays (top list)', () => {
  const { room, ordered } = room2Plan();
  // Independent oracle computed from the wire data with the cited rule:
  const y16 = (v) => (v >= 0x8000 ? v - 0x10000 : v);
  const objects = [...room.sprites, ...room.doors].sort((a, b) => y16(a.y) - y16(b.y)
    || (room.sprites.includes(a) ? 0 : 1) - (room.sprites.includes(b) ? 0 : 1)
    || room.sprites.indexOf(a) - room.sprites.indexOf(b));
  // (sprites were inserted before doors: 0x6e1f0 loop over [hdr+7] then 0x6e244
  //  loop over [hdr+6]; equal keys keep insertion order per 0x5b1ec-0x5b204.)
  const overlayWire = [...room.objects.default, ...room.objects.top, ...room.objects.bottom]
    .sort((a, b) => y16(a.y) - y16(b.y));
  const expectKinds = [
    ...objects.map((e) => (room.doors.includes(e) ? 2 : 3)),
    ...overlayWire.map(() => 1),
  ];
  assert.deepEqual(ordered.map((p) => p.kind), expectKinds,
    'Objects_drawObject kind per entry (2 = door: emitted, NEVER drawn, 0x6d6e0-0x6d6ec)');
  const firstOverlay = ordered.findIndex((p) => p.layer === 'overlays');
  assert.equal(firstOverlay, objects.length, 'def list walk (0x5f1f0) completes before top list walk (0x5f4b8)');
  assert.deepEqual(ordered.slice(0, firstOverlay).map((p) => y16(p.entry.y)),
    [61, 67, 80, 104, 115, 141, 158, 159, 160, 176], 's16-y ascending across the merged list');
  assert.deepEqual(ordered.slice(firstOverlay).map((p) => p.entry.resourceIndex),
    [45, 45, 45, 1, 1, 44], 'overlays y-sorted: (206,75) (41,76) (125,94) (160,128) (98,147) (122,219)');
});

test('full room 2 plan: which PART is emitted before which, end to end (strict bindings)', () => {
  const { room, ordered } = room2Plan();
  const actual = [];
  for (const plan of ordered) {
    assert.ok([1, 2, 3].includes(plan.kind), 'native kinds: 3 sprite, 2 door, 1 overlay');
    if (plan.kind === ROOM_DRAW_SEQUENCE.doorKind) continue; // kind 2 draws nothing (0x6d6e0-0x6d6ec)
    const defName = plan.kind === 3
      ? `sno/SPR_NO_${String(plan.entry.resourceId).padStart(2, '0')}`
      : overlayNamesForPlacement(plan.entry.resourceIndex, room.imageResources).definition;
    const { images } = manifestImages(defName);
    const frame = drawSpriteCell(parsedRecord(defName), images, {
      x: plan.entry.x, y: plan.entry.y, bindings: 'strict',
    });
    if (frame.parts.length === 0) actual.push([defName, 'NONE']);
    for (const part of frame.parts) {
      actual.push([defName, `${part.op === 'drawEffect' ? 'W' : 'N'}:${part.child}`,
        part.x, part.y, plan.entry.y]);
    }
  }
  assert.deepEqual(actual.map((a) => a.slice(0, 2)), [
    ['sno/SPR_NO_14', 'NONE'], ['sno/SPR_NO_13', 'N:0'], ['sno/SPR_NO_15', 'N:0'],
    ['sno/SPR_NO_12', 'NONE'], ['sno/SPR_NO_16', 'N:0'], ['sno/SPR_NO_17', 'N:0'],
    ['sno/SPR_NO_11', 'N:0'],
    ['sao/SPR_AO_44', 'W:0'], ['sao/SPR_AO_44', 'W:0'], ['sao/SPR_AO_44', 'W:0'],
    ['sao/SPR_AO_00', 'W:4'], ['sao/SPR_AO_00', 'W:4'], ['sao/SPR_AO_43', 'W:0'],
  ],
  'room emits in native list order: NO_14(blank) NO_13 NO_15 NO_12(blank) NO_16 NO_17 NO_11, then AO_44 x3, AO_00 x2, AO_43');
  // part positions carry the placement through to the composite (no camera here)
  const spriteEntries = actual.filter((a) => a.length === 5);
  assert.deepEqual(spriteEntries[0].slice(2, 4), [175, 115 - 14], 'NO_13 first part = placement (175,115) + s8(0,-14)');
});

/* ===================================================== camera / scroll pos */

test('camera/scroll origin: part abs pos = world + s8(mapState) + (show - camera) + s8(part dx/dy)', () => {
  const view = rop2MapView(300, 400, { camX: 12, camY: 40 });
  // native fields: showX=ms+8 (0x5cfec), camX=ms+0x14 (0x5d0c4)
  const at = roomObjectDrawOrigin(120, 176, view);
  assert.deepEqual(at, { x: 120 + (0 - 12), y: 176 + (50 - 40) },
    '0x5f190-0x5f198 rsb showX-camX / showY-camY, added at 0x5f338-0x5f354');
  assert.deepEqual(at, rop2WorldToScreen(120, 176, view), 'one shared world->screen transform');
  const withDrift = roomObjectDrawOrigin(120, 176, view, { x: -3, y: 5 });
  assert.deepEqual(withDrift, { x: 105, y: 191 }, 'mapState+0x22/0x23 s8 fine offsets (ldrsb @0x5f338/0x5f33c)');
  const record = parsedRecord('sno/SPR_NO_11');
  const { images } = manifestImages('sno/SPR_NO_11');
  const frame = drawSpriteCell(record, images, { x: at.x, y: at.y, bindings: 'strict' });
  assert.deepEqual([frame.parts[0].x, frame.parts[0].y], [at.x, at.y - 3],
    'the sprite cell draws at origin + s8 part offset (0x722b8/0x722c8 asr #24)');
  // scrolled fully left of the camera: s16 signed position survives
  const off = rop2MapView(300, 400, { camX: 60, camY: 100 });
  const atOff = roomObjectDrawOrigin(10, 5, off);
  assert.deepEqual(atOff, { x: 10 - 60, y: 5 + (50 - 100) });
});

/* ======================================================= fail-closed gates */

test('fail-closed: strict bindings THROW on malformed sprite bindings (never a silent no-draw)', () => {
  const record = parsedRecord('sno/SPR_NO_11');
  assert.throws(() => drawSpriteCell(record, [], { bindings: 'strict' }),
    /does not resolve/);
  assert.throws(() => drawSpriteCell(record, [{ children: [] }], { bindings: 'strict' }),
    /child 0/);
  const state = createLoadedMotionState();
  assert.throws(() => stepSprite(record, state, [{ children: [] }], { bindings: 'strict' }),
    /rop2 sprite/);
  assert.deepEqual(state, { cell: 0, hold: 1 }, 'the throw precedes any state mutation');
  // lenient (host-compatible default) still emits an unresolved command
  const lenient = drawSpriteCell(record, [{ children: [] }], { bindings: 'lenient' });
  assert.equal(lenient.parts.length, 1);
  assert.equal(lenient.parts[0].width, null);
  assert.equal(lenient.parts[0].left, null, 'unresolved box -> no blit coordinate (fail closed downstream)');
  assert.equal(lenient.parts[0].top, null);
  // skip records need no binding: an all-skip cell must NOT throw
  const skipWire = Uint8Array.from([0x01, 0x00, 0x01, 0x01, 0x01, 0x01, 0x7f, 0x00, 0x00, 0x00]);
  const skipRec = parseSpriteRecord(skipWire, 'allSkip');
  assert.ok(skipRec.exactEof);
  const sf = drawSpriteCell(skipRec, [], { bindings: 'strict' });
  assert.deepEqual(sf.parts, [], '0x7F emits nothing natively too (0x72224)');
});

test('port regressions stay cited: ROOM_DRAW_FLAGS passes no extent bits; clamped draws return their cell', () => {
  assert.equal(ROOM_DRAW_FLAGS, 0x12, 'Objects_drawObject mov ip,#0x12 (0x6d7dc/0x6d958)');
  const record = parsedRecord('s/SPR_EVT_29');
  assert.deepEqual(resolveDrawnCell(record, 0, 0, 200), { maxFrame: 7, drawnCell: 0, valid: false });
  assert.equal(resolveRuntimeTarget(record, 0, 0, 200).drawnCell, 0);
  const state = { cell: 200, hold: 1 };
  stepSprite(record, state, [], { kind: 'object' });
  assert.equal(state.cell, 1, 'clamped draw returns 0 (0x72058), strb back (0x6d7f4), +1 advance');
  const sorted = sortByNativeDrawOrder([{ y: 0x8001 }, { y: 3 }, { y: 0x8000 }]);
  assert.deepEqual(sorted.map((e) => e.y), [0x8000, 0x8001, 3], 'sort key is SIGNED s16 y (0x5b194 ldrsh)');
});

/* ============================================ per-part anchor 0x12 rule */

test('PART ANCHOR 0x12 (RoP2): NARROW parts centre on their OWN point — cross-module vs anchors.js (0x7228c/0x72290 -> GM_CalcAnchor; wide parts follow the per-case rule in the sweep below)', () => {
  // DM_DrawImage carries its hardcoded FLIP slot (0x10), never the anchor —
  // the mislabelled NARROW_OPS[0].mode 0x12 was the a9 anchor argument.
  assert.equal(NARROW_OPS[0].mode, EFFECT_MODE[0], 'drawImage carries the flip 0x10, not an anchor');
  assert.equal(PART_ANCHOR, 0x12);
  assert.equal(ANCHOR_CENTER, PART_ANCHOR);
  assert.equal(ROOM_DRAW_FLAGS, 0x12, 'different 0x12, different slot: the SP flags word stays');

  // Multi-size mirror cell: s/SPR_CH_00 a12d0 = four narrow type-1 parts on
  // children of DIFFERENT sizes (x/y stay the anchor points, 100-part pins
  // above). Every emitted box must satisfy the per-part rule, and the
  // shifts must NOT be one uniform translation.
  const record = parsedRecord('s/SPR_CH_00');
  const { images } = manifestImages('s/SPR_CH_00');
  const frame = drawSpriteCell(record, images, { action: 12, dir: 0, cell: 0, x: 100, y: 100 });
  assert.equal(frame.parts.length, 4);
  const shifts = new Set();
  for (const part of frame.parts) {
    assert.equal(part.anchor, 0x12);
    assert.ok(Number.isInteger(part.left) && Number.isInteger(part.top));
    assert.deepEqual([part.left, part.top],
      applyAnchor(part.x, part.y, part.width, part.height, 0x12),
      `child ${part.child} ${part.width}x${part.height}`);
    shifts.add(`${part.left - part.x},${part.top - part.y}`);
  }
  assert.ok(shifts.size > 1, 'parts of one cell shift by DIFFERENT amounts (per-part w>>1/h>>1)');
});

test('corpus sweep (RoP2): every drawable part of all 351 defs satisfies the native placement rule (uniformly centred on footprint)', () => {
  // libroomofprey2.arm32 verification:
  // SP_drawSprite @0x71fc4 pushes anchor 0x12 @0x72184/@0x72194 -> DM_DrawEffect
  // @0x3662c -> GM_DrawEffectClip @0x4bcc0 -> leaves GM_DrawImageMirrorClip565 @0x51a9c
  // (plain) and GM_DrawImageBlendingClip565 @0x4ff78 (blend) receive HARD-CODED anchor
  // 0x12 (@0x4b0bc/@0x4b368) -> GM_CalcAnchor @0x4ad64 centres on w>>1 and h>>1.
  // Rotated leaves (0x4f590/0x4da54) and Stretch leaves (0x4d578/0x4d08c/0x4c2bc)
  // also invoke GM_CalcAnchor. Uniform rule: all wide parts centre on footprint.
  let checked = 0; let scaled = 0; let wide = 0; let transposed = 0; let gray = 0;
  for (const def of parsed.sprites) {
    let images;
    try {
      images = manifestImages(def.name).images;
    } catch {
      continue; // defs without a paired container in the manifest
    }
    const record = parsedRecord(def.name);
    for (const act of record.actions) {
      if (act.empty) continue;
      for (let dir = 0; dir < act.dirCount; dir += 1) {
        for (let cell = 0; cell < act.dirs[dir].cells.length; cell += 1) {
          const frame = drawSpriteCell(record, images, {
            action: act.index, dir, cell, x: 3, y: 5, firstFrame: false,
          });
          for (const part of frame.parts) {
            if (!Number.isInteger(part.left) || !Number.isInteger(part.top)) {
              assert.equal(part.anchorWidth, null, `${def.name}: left null only with an unresolved box`);
              continue;
            }
            assert.equal(part.anchor, 0x12);
            const where = `${def.name} a${act.index}d${dir}c${cell}`;
            if (part.op === 'drawEffect') {
              const p = part.effectParams;
              const isScaled = p.arg4 !== 100 || p.arg5 !== 100;
              const isGray = part.scale === 16;
              assert.equal(part.transposed, p.arg6 === 90 || p.arg6 === 270, `${where}: transpose iff 90/270`);
              assert.deepEqual([part.boxW, part.boxH],
                part.transposed ? [part.anchorHeight, part.anchorWidth] : [part.anchorWidth, part.anchorHeight],
                `${where}: footprint is the (transposed) scaled box`);
              assert.equal(part.alpha255, p.arg7, `${where}: alpha is the p7 byte, never pinned`);
              assert.deepEqual([part.left, part.top],
                applyAnchor(part.x, part.y, part.boxW, part.boxH, 0x12),
                `${where}: wide parts are CENTRED on the footprint (libroomofprey2.arm32 leaf anchor 0x12 -> GM_CalcAnchor @0x4ad64)`);
              if (isScaled) scaled += 1;
              if (isGray) gray += 1;
              if (part.transposed) transposed += 1;
              wide += 1;
            } else {
              assert.deepEqual([part.left, part.top],
                applyAnchor(part.x, part.y, part.anchorWidth, part.anchorHeight, 0x12), where);
              assert.equal(part.anchorWidth, part.width, `${where}: narrow box == source`);
              assert.equal(part.anchorHeight, part.height, `${where}: narrow box == source`);
            }
            checked += 1;
          }
        }
      }
    }
  }
  assert.ok(checked > 25000, `corpus parts checked: ${checked}`);
  assert.ok(wide > 0, `wide parts swept: ${wide}`);
  assert.ok(scaled > 0, `scaled/gray wide parts swept: ${scaled}`);
  assert.ok(transposed > 0, `transposed (90/270) wide parts swept: ${transposed}`);
  assert.ok(gray > 0, `gray (blend-16) wide parts swept: ${gray}`);
});
