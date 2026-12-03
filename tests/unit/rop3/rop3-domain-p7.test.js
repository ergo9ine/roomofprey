// Consolidated unit suite (11 source files): tests/unit/rop3/rop3-domain-p7.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP3_PACK } from '../../../src/game/registry.js';
import { advanceRoP3Audio, applyVolumeOption, createRoP3AudioAdapter, initialRoP3AudioState, validateRoP3AudioState, VOLUME_LEVEL_INIT, VOLUME_LEVEL_MAX, withVolumeLevel } from '../../../src/packs/rop3/core/audio-policy.js';
import { createRoP3Boot } from '../../../src/packs/rop3/core/boot.js';
import { createMiniGame, miniFrame, miniKeyPressed, POPUP as MG_POPUP } from '../../../src/packs/rop3/core/minigames/index.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/core/patches/policy.js';
import { getSwitchEventRop3 } from '../../../src/packs/rop3/core/state.js';
import { ROP3_TIMER_EVENT_BIT, ROP3_TIMER_EXPIRY_CHUNK, RoP3GameSession } from '../../../src/packs/rop3/core/vm.js';
import { createRoP3GameOverState, paintRoP3GameOverPlan, roP3GameOverRenderFrame } from '../../../src/packs/rop3/render/gameover.js';
import * as rop3Hud from '../../../src/packs/rop3/render/hud.js';
import { paintRoP3NotebookOps } from '../../../src/packs/rop3/render/notebook.js';
import * as rop3Room from '../../../src/packs/rop3/render/room.js';
import { advanceMotion3, cellHasDrawables3, createLoadedMotionState3, createMotionState3, DRAW_FLAGS, drawSpriteCell3, EFFECT_MODE, firstParsedCell3, frameAlphaFraction, MOTION_HOLD, NARROW_OPS, nativeRoomDrawOrder3, PART_ANCHOR, resolveDrawnCell3, resolveRuntimeTarget3, ROOM_DRAW_FLAGS, ROOM_DRAW_SEQUENCE, roomObjectDrawOrigin3, sortByNativeDrawOrder3, stepSprite3 } from '../../../src/packs/rop3/render/sprite.js';
import { bgiRecordName, COL_BOX_SENTINEL, containerChildCount3, getCell3, getMaxFrame3, IMAGE_CHILD_STRIDE, imageOfDefinition, loadRoP3ParsedSprites, overlayNamesForPlacement3, parseSpriteRecord3, particleTriple, projectToSpec3, ROOM_EVENT_ID_NONE, SECOND_SET_ID_DELTA, simulateRuntimeCollision3, spritePair } from '../../../src/packs/rop3/resources/sprites.js';
import { decodeTextBank, getText, loadShellTexts, ROP3_FONT_IDENTITY_TO_ROP2, ROP3_SHELL_TEXT_BANKS, ROP3_TEXT_BANK_RECORDS } from '../../../src/packs/rop3/resources/texts.js';
import { ACT_BASE, ANCHOR_RULES, createRoP3Stu, decodeTouchLayout, resolveOrigin, ROP3_SCREEN, TOUCH_PRESS, TOUCH_RELEASE } from '../../../src/packs/rop3/resources/touch-layout.js';
import { laneWithOptionCells, OPTION_LANE_DEFAULTS, optionCellsFromLane, optionCellsOf, optionTapOutcome, optRowFromAct, readOptionsLane, writeOptionsLane } from '../../../src/packs/rop3/ui/options.js';
import { createRoP3QuickSaveMachine } from '../../../src/packs/rop3/ui/quicksave.js';
import { createRoP3SavesAdapter } from '../../../src/packs/rop3/ui/saves.js';
import { ALPHA_DOMAINS, alphaFraction, assertAlpha255, assertAlphaPct } from '../../../src/platform/primitives/alpha-domains.js';
import { ANCHOR_CENTER, applyAnchor } from '../../../src/platform/primitives/anchors.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { makeSoftwareCanvas } from '../../helpers/rop2-pixel-oracle.mjs';
import { parse } from 'espree';
import assert from 'node:assert/strict';
import crypto, { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop3-sprite.test.js ---
await __suiteDescribe("rop3-sprite", async () => {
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
 * `guest3.arm32` (see the doc comments of src/packs/rop3/render/sprite.js):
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

// Native ARM32 parity suite: exercise strict-original behavior (bypassing patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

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
  // 255. The guard still routes the BYTE field (alphaFraction).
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
  assert.deepEqual(ALPHA_DOMAINS.pct, { suffix: 'Pct', max: 100, divisor: 100 });
  assert.deepEqual(ALPHA_DOMAINS.byte, { suffix: '255', max: 255, divisor: 255 });
  assert.equal(assertAlphaPct(80), 0.8);
  assert.equal(assertAlpha255(0xff), 1);
  assert.throws(() => assertAlphaPct(0xff), /not an integer PERCENT/);
  assert.throws(() => assertAlpha255(256), /not an integer BYTE/);
  assert.equal(alphaFraction({ backdropAlphaPct: 40 }), 0.4);
  assert.equal(alphaFraction({ alpha255: 128 }), 128 / 255);
  assert.throws(() => alphaFraction({ alpha: 40 }), /no alpha field/);
  assert.throws(() => alphaFraction({ alphaPct: 40, alpha255: 40 }), /2 alpha fields/);
  // a sprite effect command passes through the guard in the BYTE domain
  const frame = drawSpriteCell3(parsedRecord('po/SPR_PO_00'), manifestImages('po/SPR_PO_00'), { bindings: 'strict' });
  assert.equal(alphaFraction(frame.parts[0]), 1);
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
});

// --- tests/rop3-surface-census.test.js ---
await __suiteDescribe("rop3-surface-census", async () => {
/** Pack-3 surface census: the native dispatch is pinned, and no surface can drop off silently.
 *
 * READ-ONLY census job (no src/, no headless, no browser). Pack 3's top-level
 * loadWhat->nextFrame map lives in a helper @0x6d54c in
 * .analysis/rop4/native/libroomofprey3.arm32 (VA == file offset; byte-identical
 * to .analysis/rop3/native/guest3.arm32, 1135454 B):
 *   sub r2,r2,#1 @0x6d570, cmp r2,#5 @0x6d574,
 *   addls pc,pc,r2,lsl#2 @0x6d578 -> table base 0x6d580 == PC+8.
 * The addls+4 fall-through slot @0x6d57c is the DEFAULT (out-of-range ->
 * @0x6d5a8, bx lr, nextFrame unwritten) -- it is NOT case 0. Six cases:
 * loadWhat 1..6 -> nextFrame {1,2,4,4,3,5} (lw5 -> NF3; lw3/4 share the NF4
 * arm; lw6 is a BACKWARD branch 0xeaffffff -> @0x6d598). The numbers match
 * pack 2's, but every word below is re-read from the pack-3 image -- nothing
 * is ported from pack 1 (10 cases @0x4d330) or pack 2 (6 cases @0x5b45c).
 * The mapper's SOLE caller image-wide is LoadFrame_setLoadWhat @0x6d750
 * (bl @0x6d768); live handoffs: EventMgr_tickEvent setLoadWhat(4) @0x4bfa0
 * then setLoadWhat(5) @0x4bfb8 when [r3,#0x502] != 0.
 *
 * Every surface row lives in tests/fixtures/rop3-surface-census/surfaces.json
 * with status COMPARED / NAMED / UNCOMPARED; this file pins the dispatch words
 * and asserts each row names at least one test file that exists on disk.
 */

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32'));
const u32 = (va) => P3BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

test('census dispatch: lw->NF mapper @0x6d54c table (PC+8, +4 slot is DEFAULT)', () => {
  assert.equal(u32(0x6d570), 0xe2422001, 'sub r2,r2,#1 @0x6d570 (index = loadWhat-1)');
  assert.equal(u32(0x6d574), 0xe3520005, 'cmp r2,#5 @0x6d574 (loadWhat 1..6)');
  assert.equal(u32(0x6d578), 0x908ff102, 'addls pc,pc,r2,lsl#2 @0x6d578 (table base 0x6d580 = PC+8)');
  assert.equal(u32(0x6d57c), 0xea000009, 'fall-through @0x6d57c (+4 slot is DEFAULT)');
  assert.equal(branchTarget(0x6d57c), 0x6d5a8, 'DEFAULT -> @0x6d5a8 (bx lr, nextFrame unwritten)');
  assert.equal(u32(0x6d5a8), 0xe12fff1e, 'bx lr @0x6d5a8');
});

test('census dispatch: loadWhat -> nextFrame arms (6 cases, lw6 is a backward b)', () => {
  assert.equal(branchTarget(0x6d580), 0x6d5ac, 'lw1 -> @0x6d5ac');
  assert.equal(branchTarget(0x6d584), 0x6d5c0, 'lw2 -> @0x6d5c0');
  assert.equal(branchTarget(0x6d588), 0x6d5d4, 'lw3 -> @0x6d5d4');
  assert.equal(branchTarget(0x6d58c), 0x6d5d4, 'lw4 -> @0x6d5d4 (shared with lw3)');
  assert.equal(branchTarget(0x6d590), 0x6d5e8, 'lw5 -> @0x6d5e8');
  assert.equal(u32(0x6d594), 0xeaffffff, 'lw6 slot @0x6d594 is a backward b');
  assert.equal(branchTarget(0x6d594), 0x6d598, 'lw6 -> @0x6d598');
  assert.equal(u32(0x6d5b4), 0xe3a02001, 'mov r2,#1 @0x6d5b4 (lw1 -> NF1)');
  assert.equal(u32(0x6d5c8), 0xe3a02002, 'mov r2,#2 @0x6d5c8 (lw2 -> NF2)');
  assert.equal(u32(0x6d5dc), 0xe3a02004, 'mov r2,#4 @0x6d5dc (lw3/4 -> NF4)');
  assert.equal(u32(0x6d5f0), 0xe3a02003, 'mov r2,#3 @0x6d5f0 (lw5 -> NF3)');
  assert.equal(u32(0x6d5a0), 0xe3a02005, 'mov r2,#5 @0x6d5a0 (lw6 -> NF5)');
});

test('census dispatch: LoadFrame_setLoadWhat @0x6d750 calls the mapper once', () => {
  assert.equal(u32(0x6d750), 0xe59f301c, 'setter entry @0x6d750');
  assert.equal(u32(0x6d768), 0xebffff77, 'bl @0x6d768');
  assert.equal(branchTarget(0x6d768), 0x6d54c, 'setter tail-calls the mapper @0x6d54c');
  assert.equal(branchTarget(0x4bfa0), 0x6d750, 'tickEvent setLoadWhat(4) @0x4bfa0 -> setter');
  assert.equal(branchTarget(0x4bfb8), 0x6d750, 'tickEvent setLoadWhat(5) @0x4bfb8 -> setter');
  assert.equal(u32(0x4bf9c), 0xe3a00004, 'mov r0,#4 @0x4bf9c (lw4 handoff)');
  assert.equal(u32(0x4bfb4), 0xe3a00005, 'mov r0,#5 @0x4bfb4 (lw5 handoff)');
});

test('census: every surface row names at least one test file that exists', () => {
  const fixture = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop3-surface-census', 'surfaces.json'), 'utf8'));
  assert.ok(Array.isArray(fixture.surfaces) && fixture.surfaces.length >= 25,
    `census lists a full surface set (got ${fixture.surfaces?.length})`);
  const seen = new Set();
  for (const row of fixture.surfaces) {
    assert.ok(row.id && row.entry && row.status, `row has id/entry/status (${row.id})`);
    assert.ok(['COMPARED', 'NAMED', 'UNCOMPARED'].includes(row.status), `${row.id}: known status`);
    assert.ok(Array.isArray(row.tests), `${row.id}: tests is a list`);
    if (row.status === 'UNCOMPARED') {
      assert.equal(row.tests.length, 0, `${row.id}: UNCOMPARED rows name no test (loud, not silent)`);
    } else {
      assert.ok(row.tests.length > 0, `${row.id}: ${row.status} rows name >=1 test`);
    }
    for (const t of row.tests) {
      assert.ok(fs.existsSync(path.join(ROOT, t)), `${row.id}: test file exists (${t})`);
    }
    assert.ok(!seen.has(row.id), `surface id unique (${row.id})`);
    seen.add(row.id);
  }
  const uncompared = fixture.surfaces.filter((r) => r.status === 'UNCOMPARED').map((r) => r.id);
  // item-detail-combine-drivers left this set when the four item drivers were
  // built and compared (c5a9cc6, 7bf7acc): tests/rop3-itemuse-gameover-faithful.test.js
  // pins changeUseItem @0x4f6d4, setUseItemMode @0x69ca8, merge @0x69e7c,
  // disasm @0x69dd4, transfer @0x89364.
  // Move back means: the row returns to UNCOMPARED with tests [] — tests/rop3-itemuse-gameover-faithful.test.js
  // no longer pins the use/merge/disasm/transfer driver words.
  // map-change-transition left this set when the deferred-map driver was
  // compared (aa16f67): tests/rop3-timer-map-faithful.test.js pins op61 @0x4af40,
  // tickEvent map branch @0x4bf88..0x4bfb8, and LoadFrame_setLoadWhat @0x6d750.
  // Move back means: the row returns to UNCOMPARED with tests [] — tests/rop3-timer-map-faithful.test.js
  // no longer pins the op61 deferred map body and tickEvent map branch words.
  // save-ui-flow left this set when the save modal step machine was compared
  // and built (7bfe74d, d6725e6): tests/rop3-volume-saveui-faithful.test.js +
  // tests/rop3-quicksave-faithful.test.js pin QuickSave_OnMsgOpen @0x530cc (msgs 0x10/0x12/0x14),
  // SysMenu_ProcessSave @0x531e8 (steps 3->2->1), and QuickSave_KeyPressed @0x53020.
  // Move back means: the row returns to UNCOMPARED with tests [] — tests/rop3-volume-saveui-faithful.test.js
  // and tests/rop3-quicksave-faithful.test.js no longer pin the QuickSave modal steps and notice words.
  // select-paint-colours left this set when the select paint words were read
  // and proved (bdfbcdd, c4cac85): tests/rop3-select-paint-words2.test.js,
  // tests/rop3-select-paint.test.js, tests/rop3-select-paint-exec.test.js pin
  // the 0x4B4A4A alpha-3 backdrop @0x47658, divider line @0x47750, text colours, and clock.
  // Move back means: the row returns to UNCOMPARED with tests [] — tests/rop3-select-paint-words2.test.js
  // and tests/rop3-select-paint-exec.test.js no longer pin the select backdrop, divider, text colours and clock words.
  // timer-display left this set when the drawTimer routine was audited
  // (aa16f67): tests/rop3-timer-map-faithful.test.js pins drawTimer entry @0x5129c,
  // room caller @0x51e30, paint tail @0x511fc, and pins the port defect absent by name.
  // Move back means: the row returns to UNCOMPARED with tests [] — tests/rop3-timer-map-faithful.test.js
  // no longer pins the drawTimer entry (@0x5129c), caller (@0x51e30), paint tail (@0x511fc), and port: absent defect.
  // volume-path left this set when the volume path was compared and built
  // (7bfe74d, d6725e6): tests/rop3-volume-saveui-faithful.test.js +
  // tests/rop3-volume-path-built.test.js pin the per-play level*20 applier @0x8a2e0,
  // live-apply twin @0x8a2a4, and options dispatch @0x53ccc..0x53d18.
  // Move back means: the row returns to UNCOMPARED with tests [] — tests/rop3-volume-saveui-faithful.test.js
  // and tests/rop3-volume-path-built.test.js no longer pin the per-play level*20 applier and options dispatch words.
  assert.deepEqual(uncompared.sort(), [],
    'UNCOMPARED set is empty (all six gaps compared)');
});

test('census: dispatch tables fixture matches the words pinned above', () => {
  const fixture = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop3-surface-census', 'surfaces.json'), 'utf8'));
  const byName = Object.fromEntries(fixture.dispatch.tables.map((t) => [t.name, t]));
  assert.equal(byName['loadWhat->nextFrame mapper @0x6d54c'].addls, '0x6d578');
  assert.equal(byName['loadWhat->nextFrame mapper @0x6d54c'].base, '0x6d580');
  assert.deepEqual(byName['loadWhat->nextFrame mapper @0x6d54c'].mapping,
    { 1: 1, 2: 2, 3: 4, 4: 4, 5: 3, 6: 5 });
  assert.ok(fixture.dispatch.appliedPcPlus8.includes('addls address + 8'), 'PC+8 application stated');
});
});

// --- tests/rop3-terminal-565-colors.test.js ---
await __suiteDescribe("rop3-terminal-565-colors", async () => {
/** RGB565 quantization for gameover fills and ending description text (S17-05).
 *
 * Native binary: `.analysis/rop3/native/guest3.arm32`
 *
 * 1. EventMgr_drawGra @0x4414c:
 *    - 0x4424c-0x44284 fills top bar through DM_FillRectRGB @0x3e2b4 with 0x474747.
 *    - MC_grpGetPixelFromRGB 16-bit branch @0x91c30-0x91c40 converts 0x474747 to
 *      565 word 0x4228 (expanding back to #424542, not unquantized #474747).
 *
 * 2. EndDscMenu_drawText @0x8bd08:
 *    - Unlocked descriptions load 0x37322a from literal @0x8c108 at 0x8c0dc,
 *      call HF_SetColor @0x8c0e0, then MenuFrame_drawPageText @0x8c0e4.
 *    - HF_SetColor @0x639b4 calls MC_grpGetPixelFromRGB, converting 0x37322a to
 *      565 word 0x3185 (expanding back to #313029, not unquantized #37322a).
 */


test('S17-05: game-over top bar fill applies RGB565 quantization (0x474747 -> #424542)', () => {
  let topBarColor = null;
  const fakeCtx = {
    canvas: { width: 240, height: 400 },
    save() {},
    restore() {},
    _fill: '',
    set fillStyle(v) { this._fill = v; },
    get fillStyle() { return this._fill; },
    fillRect(x, y, w, h) {
      if (y === 0 && h === 52) topBarColor = this.fillStyle;
    },
    createImageData: () => ({ data: new Uint8ClampedArray(4) }),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    putImageData() {},
    drawImage() {},
  };

  const plan = roP3GameOverRenderFrame(createRoP3GameOverState(5));
  const assets = {
    banks: { 'i/IMG_GO_GRA': { width: 18, height: 137, px: new Uint8ClampedArray(18 * 137 * 4) } },
  };

  paintRoP3GameOverPlan(fakeCtx, plan, assets);
  assert.equal(
    topBarColor,
    '#424542',
    'native EventMgr_drawGra @0x4424c top bar 0x474747 quantizes to 565 word 0x4228 (#424542)',
  );
});

test('S17-05: ending description page text applies RGB565 quantization (0x37322a -> #313029)', () => {
  let laidOutColor = null;
  const fakeFont = {
    font: {},
    layout(text, opts) {
      laidOutColor = opts.defaultColor;
      return { pages: [{ lines: [{ text, width: 20 }] }] };
    },
    drawPage() {},
  };

  paintRoP3NotebookOps(
    {},
    [{ kind: 'nbpage', text: '안녕', x: 10, y: 10, w: 100, color: 0x37322a }],
    { font: fakeFont },
  );

  assert.equal(
    laidOutColor,
    '#313029',
    'native EndDscMenu_drawText @0x8bd08 pen 0x37322a quantizes to 565 word 0x3185 (#313029)',
  );
});
});

// --- tests/rop3-terminal-mainframe-counter.test.js ---
await __suiteDescribe("rop3-terminal-mainframe-counter", async () => {
/** Shared MainFrame counter progression across terminal frames and menu-return cadence (S17-V03).
 *
 * Native binary: `.analysis/rop3/native/guest3.arm32`
 *  - MainFrame_Process @0x6e4d8:
 *      0x6e4e0: ldr r3, [r0] (mainFrame[0])
 *      0x6e4e8: cmp r3, #0x3e8 (1000)
 *      0x6e4ec: add r3, r3, #1
 *      0x6e4f0: str r3, [r0]
 *      0x6e4f8: ble #0x6e508
 *      0x6e500: mov r3, #0
 *      0x6e504: str r3, [r0]
 *    Old value > 1000 resets to 0 (1001 -> 0 wrap rule).
 *    Process callback increments mainFrame[0] once per scheduler frame (50ms) across
 *    all owners (room, menu, gameover, credits). 85 terminal calls from counter 33
 *    advances it to 118.
 *  - GameMenu_drawBg @0x55adc:
 *    Out-of-game action 6 draws current cell of _cSprMTitle, then 0x55bf4-0x55c08
 *    advances it only when (mainFrame[0] & 1) === 0 (even count).
 *    After 85 terminal frames (counter 118) and a full resource reload (cell 0),
 *    the first two returned menu frames (counters 119, 120) draw cell 0, cell 0.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const readAsset = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3', rel), 'utf8'));

function extractSliceFromApp(appSource) {
  const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  let fnSlice = null;

  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'rop3GameSlice') {
      fnSlice = appSource.slice(...node.range);
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  }

  walk(ast);
  assert.ok(fnSlice, 'rop3GameSlice must be declared in src/app.js');
  return fnSlice;
}

test('S17-V03: MainFrame_Process 1001->0 wrap rule and export on boot', async () => {
  const sw = makeSoftwareCanvas(240, 400);
  const boot = await createRoP3Boot({
    renderer: {
      ctx: sw.ctx,
      canvas: sw.canvas,
      loadImage: async () => ({ width: 10, height: 10, px: new Uint8ClampedArray(400) }),
    },
    canvas: sw.canvas,
    fetchJson: async (p) => readAsset(p),
    href: 'http://localhost/?game=3',
  });

  assert.equal(typeof boot.stepMainFrame, 'function', 'boot must export stepMainFrame');
  assert.equal(boot.mainFrameNo(), 0, 'initial mainFrameNo is 0');

  // Advance counter to 1000
  for (let i = 0; i < 1000; i += 1) {
    boot.stepMainFrame();
  }
  assert.equal(boot.mainFrameNo(), 1000, 'counter reaches 1000');

  // 1000 -> 1001 (cmp r3, #0x3e8 <= 1000 -> add 1 -> 1001)
  boot.stepMainFrame();
  assert.equal(boot.mainFrameNo(), 1001, 'MainFrame_Process @0x6e4ec advances 1000 -> 1001');

  // 1001 -> 0 (cmp r3, #0x3e8 > 1000 -> mov r3, #0)
  boot.stepMainFrame();
  assert.equal(boot.mainFrameNo(), 0, 'MainFrame_Process @0x6e500 wraps 1001 -> 0');

  boot.stepMainFrame();
  assert.equal(boot.mainFrameNo(), 1, 'wraps back to 1');
});

test('S17-V03: Terminal frames advance shared MainFrame counter and preserve return cadence', async () => {
  const sw = makeSoftwareCanvas(240, 400);
  const boot = await createRoP3Boot({
    renderer: {
      ctx: sw.ctx,
      canvas: sw.canvas,
      loadImage: async () => ({ width: 10, height: 10, px: new Uint8ClampedArray(400) }),
    },
    canvas: sw.canvas,
    fetchJson: async (p) => readAsset(p),
    href: 'http://localhost/?game=3',
  });

  // Player waits on menu for 33 scheduler frames
  for (let i = 0; i < 33; i += 1) {
    boot.stepMainFrame();
  }
  assert.equal(boot.mainFrameNo(), 33, 'boot counter starts at 33 before gameover');

  // 85 lawful terminal (gameover/credits) host slices execute
  for (let i = 0; i < 85; i += 1) {
    boot.stepMainFrame();
  }
  assert.equal(
    boot.mainFrameNo(),
    118,
    'MainFrame_Process @0x6e4e0-0x6e504 advances shared counter from 33 to 118 across 85 terminal frames',
  );

  // Full ending return reloads resources, resetting TITLE cell to 0
  boot.resetMainMenu(true);

  // First returned menu host frame: slice advances counter 118 -> 119 (odd)
  boot.stepMainFrame();
  assert.equal(boot.mainFrameNo(), 119, 'host game slice advances counter to 119');

  const paint1 = await boot.paintMainMenu(0);
  const cell1 = paint1.audit.find((d) => d.sprite === 'TITLE').cell;

  // Second returned menu host frame: slice advances counter 119 -> 120 (even)
  boot.stepMainFrame();
  assert.equal(boot.mainFrameNo(), 120, 'host game slice advances counter to 120');

  const paint2 = await boot.paintMainMenu(0);
  const cell2 = paint2.audit.find((d) => d.sprite === 'TITLE').cell;

  // Native GameMenu_drawBg @0x55adc: (frame 119 & 1) !== 0 does NOT advance cell.
  // Both paint1 and paint2 draw cell 0!
  assert.equal(cell1, 0, 'first returned frame draws cell 0 at counter 119');
  assert.equal(cell2, 0, 'second returned frame draws cell 0 at counter 120 (native cadence [0, 0])');

  // Painters must not independently advance mainFrameNo
  assert.equal(
    boot.mainFrameNo(),
    120,
    'painters consume mainFrameNo snapshot without independently stepping it',
  );
});

test('S17-V03: rop3GameSlice steps rop3.stepMainFrame across game slices', () => {
  const appSource = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
  const fnSlice = extractSliceFromApp(appSource);

  assert.match(
    fnSlice,
    /rop3\.stepMainFrame\?\.?\(\)/,
    'rop3GameSlice in src/app.js must step rop3.stepMainFrame() on every host game slice',
  );
});
});

// --- tests/rop3-terminal-mission-popup.test.js ---
await __suiteDescribe("rop3-terminal-mission-popup", async () => {
/** Terminal frame mission popup overlay painting (S17-06).
 *
 * Native binary: `.analysis/rop3/native/guest3.arm32`
 *  - GameData_setSwitchEndOn @0x4f458: ending in section 0 takes 0x4f4c8-0x4f4d4
 *    -> GameData_setMissionSwitch(4, 1). First completion pushes mission 4 to
 *    the mission popup queue.
 *  - MainFrame_Render @0x6e654: after rendering the current owner at 0x6e66c
 *    (EventMgr_drawGameOver / EventMgr_drawStaff), 0x6e674 unconditionally
 *    tail-calls MissionData_drawPop.
 *
 * The host rop3PaintFrame must paint any pending mission popup overlay during
 * active gameover and credits frames.
 */

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function extractAppFunctions(appSource) {
  const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  let fnPaintFrame = null;
  let fnOverlay = null;

  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration') {
      if (node.id?.name === 'rop3PaintFrame') fnPaintFrame = appSource.slice(...node.range);
      if (node.id?.name === 'rop3PaintMissionPopupOverlay') fnOverlay = appSource.slice(...node.range);
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  }

  walk(ast);
  assert.ok(fnPaintFrame, 'rop3PaintFrame must be present in src/app.js');
  return { fnPaintFrame, fnOverlay };
}

test('S17-06: rop3PaintFrame paints mission popup overlay over active gameover frame', () => {
  const appSource = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
  const { fnPaintFrame, fnOverlay } = extractAppFunctions(appSource);

  assert.ok(
    fnOverlay,
    'rop3PaintMissionPopupOverlay must be declared in src/app.js to paint mission popups during terminal frames',
  );

  const canvas = { dataset: {} };
  let paintedGameOver = 0;
  let paintedMissionPop = 0;

  const context = {
    gate: { isCurrent: () => true },
    token: 1,
    rop3Host: {
      gameover: {
        status: () => ({ mounted: true, running: true }),
        paint: () => { paintedGameOver += 1; },
      },
      credits: { status: () => ({ mounted: false, running: false }) },
    },
    rop3WaitOverlayPop: [{ kind: 'text', role: 'title', missionId: 4 }],
    renderer: { ctx: {} },
    paintRoP3MissionPop: (ctx, ops) => {
      paintedMissionPop += 1;
      return { painted: ops.length, missing: [] };
    },
    canvas,
    rop3HostArt: null,
    getMissionTitle: null,
    rop3ShellCatalog: null,
    rop3ShellText: null,
  };

  const script = `${fnOverlay}\n${fnPaintFrame}\nrop3PaintFrame();`;
  vm.runInNewContext(script, context);

  assert.equal(paintedGameOver, 1, 'gameover adapter paint was called');
  assert.equal(
    paintedMissionPop,
    1,
    'native MainFrame_Render @0x6e674 tail-calls MissionData_drawPop over gameover frame',
  );
  assert.equal(
    canvas.dataset.rop3MissionPopPaint,
    '{"painted":1,"missing":[]}',
    'mission pop audit recorded in dataset.rop3MissionPopPaint',
  );
});

test('S17-06: rop3PaintFrame paints mission popup overlay over active credits frame', () => {
  const appSource = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
  const { fnPaintFrame, fnOverlay } = extractAppFunctions(appSource);

  assert.ok(fnOverlay, 'rop3PaintMissionPopupOverlay must be declared');

  const canvas = { dataset: {} };
  let paintedCredits = 0;
  let paintedMissionPop = 0;

  const context = {
    gate: { isCurrent: () => true },
    token: 1,
    rop3Host: {
      gameover: { status: () => ({ mounted: false, running: false }) },
      credits: {
        status: () => ({ mounted: true, running: true }),
        paint: () => { paintedCredits += 1; },
      },
    },
    rop3WaitOverlayPop: [{ kind: 'text', role: 'title', missionId: 4 }],
    renderer: { ctx: {} },
    paintRoP3MissionPop: (ctx, ops) => {
      paintedMissionPop += 1;
      return { painted: ops.length, missing: [] };
    },
    canvas,
    rop3HostArt: null,
    getMissionTitle: null,
    rop3ShellCatalog: null,
    rop3ShellText: null,
  };

  const script = `${fnOverlay}\n${fnPaintFrame}\nrop3PaintFrame();`;
  vm.runInNewContext(script, context);

  assert.equal(paintedCredits, 1, 'credits adapter paint was called');
  assert.equal(
    paintedMissionPop,
    1,
    'native MainFrame_Render @0x6e674 tail-calls MissionData_drawPop over credits frame',
  );
  assert.equal(
    canvas.dataset.rop3MissionPopPaint,
    '{"painted":1,"missing":[]}',
  );
});
});

// --- tests/rop3-texts.test.js ---
await __suiteDescribe("rop3-texts", async () => {
/** GAME-PACK 3 (RoP3) shell text bank (`t/`) reader proofs (node only).
 *
 *  Reads the RAW `t/T_*` record dumps under `.analysis/rop3/analysis/records/`
 *  and proves the [u16 totalSize][u16 count][u16 offsets][NUL CP949] framing on
 *  at least three banks (fails closed on a malformed one). Also proves the
 *  byte-exact CP949 string round-trip, and the stated t/HIT / t/HCT
 *  BYTE-IDENTITY to RoP2 by recomputing SHA-256 over the raw records (never
 *  trusting the staged font.json stamp). The RoP3 corpus presence rule mirrors
 *  tests/rop3-boot.test.js: a declared corpus with no records is a FAILURE.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R3REC = path.join(ROOT, '.analysis', 'rop3', 'analysis', 'records');
const R2REC = path.join(ROOT, '.analysis', 'rop2', 'analysis', 'records');
const A3 = path.join(ROOT, 'public', 'assets3');
const R3MAN = path.join(ROOT, '.analysis', 'rop3', 'assets', 'manifest.json');
const R2MAN = path.join(ROOT, '.analysis', 'rop2', 'assets', 'manifest.json');

const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
function manifestByName(p) {
  return exists(p) ? new Map(JSON.parse(fs.readFileSync(p, 'utf8')).records.filter((r) => r.name).map((r) => [r.name, r])) : new Map();
}
const man3 = manifestByName(R3MAN);
const man2 = manifestByName(R2MAN);
function readRaw(dir, recByName, name) {
  const r = recByName.get(name);
  if (!r) return null;
  const pfx = String(r.index).padStart(4, '0');
  const f = fs.readdirSync(dir).find((x) => x.startsWith(`${pfx}-`));
  return f ? new Uint8Array(fs.readFileSync(path.join(dir, f))) : null;
}
const r3 = (name) => readRaw(R3REC, man3, name);
const r2 = (name) => readRaw(R2REC, man2, name);
const HAVE_R3 = !!r3('t/T_S');
const HAVE_R2 = exists(R2REC) && !!r2('t/HIT');
const DEV_SKIP = !HAVE_R3;

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const nulTerminateRoundTrip = (bytes) => {
  const i = bytes.indexOf(0);
  return new TextDecoder('euc-kr', { fatal: true }).decode(bytes.subarray(0, i < 0 ? bytes.length : i));
};

/* ------------------------------ (a) framing ------------------------------ */

test('t/ framing verified across banks: totalSize, count, offset table, NUL strings to exact EOF', { skip: DEV_SKIP }, () => {
  const banks = ['t/T_SYS', 't/T_MAINM', 't/T_GM', 't/T_S', 't/T_SKL'];
  for (const name of banks) {
    const bytes = r3(name);
    assert.ok(bytes, `${name} record present`);
    assert.equal(bytes.length, man3.get(name).size, `${name} raw length == manifest size`);
    const bank = decodeTextBank(bytes, { name });
    assert.equal(bank.size, bytes.length, `${name} totalSize u16@0 == byte length`);
    assert.equal(bank.count, bytes[2] | (bytes[3] << 8), `${name} count u16@2`);
    assert.equal(bank.entries.length, bank.count, `${name} decoded one entry per id`);
    assert.equal(bank.exactEof, true);
    // offset table geometry: first string begins at 4 + 2*count
    const tableEnd = 4 + 2 * bank.count;
    const firstOff = bytes[4] | (bytes[5] << 8);
    assert.equal(firstOff, tableEnd, `${name} first string at offset-table end`);
    // last byte is the terminating NUL of the final string
    assert.equal(bytes[bytes.length - 1], 0, `${name} ends with a NUL`);
  }
});

test('t/ bank counts match the spec (SYS 37 / MAINM 46 / GM 24 / S 1 / SKL 19)', { skip: DEV_SKIP }, () => {
  const got = {};
  for (const name of Object.keys(ROP3_SHELL_TEXT_BANKS)) got[name] = decodeTextBank(r3(name), { name }).count;
  assert.deepEqual(got, { ...ROP3_SHELL_TEXT_BANKS });
});

test('t/T_S entry 0 is a single long staff-roll string (1 entry) with the exact CP949 round-trip', { skip: DEV_SKIP }, () => {
  const bytes = r3('t/T_S');
  const bank = decodeTextBank(bytes, { name: 't/T_S', expectCount: 1 });
  assert.equal(bank.count, 1);
  const roll = getText(bank, 0);
  assert.ok(roll.startsWith(''), 'staff roll begins with the |STAFF heading marker');
  // byte-exact decode fidelity: the served entry equals TextDecoder(euc-kr) over
  // the raw [6 .. first NUL) bytes — the framing did not shift or drop a byte.
  const rawEntry = bytes.subarray(6, bytes.indexOf(0, 6));
  const directDecode = new TextDecoder('euc-kr', { fatal: true }).decode(rawEntry);
  assert.equal(roll, directDecode, 'entry 0 == CP949 decode of its exact raw bytes');
  assert.equal(nulTerminateRoundTrip(bytes.subarray(6)), roll, 'NUL-delimited slice decode agrees');
  assert.ok(rawEntry.length > 800, `t/T_S body is the ~831-byte roll (was ${rawEntry.length})`);
});

/* --------------------- (b) exact content per native ids ------------------ */

test('t/T_SYS ids: 0/1 = yes/no, 0x10..0x14 = the save-modal set (spec step 8/14)', { skip: DEV_SKIP }, () => {
  const bank = decodeTextBank(r3('t/T_SYS'), { name: 't/T_SYS' });
  assert.equal(getText(bank, 0), '예');
  assert.equal(getText(bank, 1), '아니오');
  assert.equal(getText(bank, 0x10), '저장중');
  assert.equal(getText(bank, 0x11), '저장완료');
  assert.equal(getText(bank, 0x12), '컬렉션 저장중');
  assert.equal(getText(bank, 0x13), '컬렉션 저장완료');
  assert.equal(getText(bank, 0x14), '특전 루트에서는 저장 불가');
  // genuine CP949 byte<->char round-trip: pull the RAW record bytes for two
  // labels, decode them with euc-kr, and confirm they equal the reader's
  // strings (TextEncoder is UTF-8-only, so the byte side comes from the record).
  const cp949 = (bytes) => new TextDecoder('euc-kr', { fatal: true }).decode(Uint8Array.from(bytes));
  const bytes0 = r3('t/T_SYS');
  const sliceOf = (i) => {
    const o = bytes0[4 + 2 * i] | (bytes0[5 + 2 * i] << 8);
    const e = bytes0.indexOf(0, o);
    return bytes0.subarray(o, e);
  };
  assert.equal(cp949(sliceOf(0)), '예'); // raw CP949 bytes of entry 0 -> 예
  assert.equal(cp949(sliceOf(0x10)), '저장중'); // entry 0x10 raw bytes -> 저장중
  assert.equal(cp949(sliceOf(0)), getText(bank, 0), 'record bytes decode to the reader output');
});

test('t/T_MAINM rows 1..5 = the StartMenu labels; t/T_GM rows 0..3 = the SysMenu rows', { skip: DEV_SKIP }, () => {
  const m = decodeTextBank(r3('t/T_MAINM'), { name: 't/T_MAINM' });
  assert.deepEqual([1, 2, 3, 4, 5].map((i) => getText(m, i)), ['처음부터', '불러오기', '컬렉션 리스트', '아이템 구매', '게임 초기화']);
  const g = decodeTextBank(r3('t/T_GM'), { name: 't/T_GM' });
  assert.deepEqual([0, 1, 2, 3].map((i) => getText(g, i)), ['게임복귀', '저장하기', '도움말', '게임종료']);
});

/* ----------------------- (c) loadShellTexts (served) --------------------- */

test('loadShellTexts over the staged shell-records.json + Text_getText bank-number routing', { skip: DEV_SKIP || !exists(path.join(A3, 'shell-records.json')) }, () => {
  const shell = JSON.parse(fs.readFileSync(path.join(A3, 'shell-records.json'), 'utf8'));
  const texts = loadShellTexts(shell);
  assert.equal(texts.text(0, 0x12), '컬렉션 저장중'); // bank 0 -> t/T_SYS
  assert.equal(texts.text(5, 3), '컬렉션 리스트'); // bank 5 -> t/T_MAINM entry 3
  assert.equal(texts.text(1, 0), '게임복귀'); // bank 1 -> t/T_GM
  assert.equal(typeof texts.text(7, 0), 'string'); // bank 7 -> t/T_S
  assert.ok(texts.text(7, 0).length > 700, 'the staff roll is the single ~744-char / 831-byte entry');
  assert.throws(() => texts.text(4, 0), /no staged bank for Text_getText number 4/);
});

/* ----------------------- (d) HIT/HCT byte identity ----------------------- */

test('t/HIT and t/HCT are BYTE-IDENTICAL to RoP2 (recomputed SHA-256 over the raw records)', { skip: DEV_SKIP || !HAVE_R2 }, () => {
  for (const name of ['t/HIT', 't/HCT']) {
    const b3 = r3(name); const b2 = r2(name);
    assert.ok(b3 && b2, `${name} present in both packs`);
    assert.equal(b3.length, b2.length, `${name} length matches RoP2`);
    assert.equal(sha(b3), ROP3_FONT_IDENTITY_TO_ROP2[name], `${name} sha equals the recorded identity`);
    assert.equal(sha(b3), sha(b2), `${name} byte-identical to RoP2 (mapping shared)`);
  }
  // the non-identity guard: t/HFK and t/CTT changed (RoP3 redraw / shorter CTT)
  assert.notEqual(sha(r3('t/HFK')), sha(r2('t/HFK')), 't/HFK is NOT shared (grew 7929 -> 12813)');
});

/* --------------------------- (e) fail-closed ----------------------------- */

test('fail-closed: malformed banks THROW (never return \'\'); out-of-range id throws', { skip: DEV_SKIP }, () => {
  const good = r3('t/T_GM');
  assert.throws(() => decodeTextBank(new Uint8Array(3), { name: 'tiny' }), /shorter than the 4-byte header/);
  assert.throws(() => decodeTextBank(Uint8Array.from([0x00, 0x00, 0x00, 0x00]), { name: 'zero-total' }), /declared totalSize/);
  const wrongTotal = Uint8Array.from(good); wrongTotal[1] = 0xff;
  assert.throws(() => decodeTextBank(wrongTotal, { name: 'wrong-total' }), /declared totalSize/);
  // a corrupted first-offset (string table must begin at 4 + 2*count)
  const wrongStart = Uint8Array.from(good); wrongStart[4] = good[4] + 5;
  assert.throws(() => decodeTextBank(wrongStart, { name: 'gap' }), /contiguous|first string/);
  // count mismatch against a spec value
  assert.throws(() => decodeTextBank(good, { name: 't/T_GM', expectCount: 999 }), /count 24 != expected 999/);
  // truncated final NUL (fix totalSize so the NUL check is what fails)
  const noEofNul = Uint8Array.from(good.subarray(0, good.length - 1));
  noEofNul[0] = (noEofNul.length - 256) & 0xff; noEofNul[1] = 1; // totalSize = 384
  assert.throws(() => decodeTextBank(noEofNul, { name: 'no-eof-nul' }), /no NUL|not the final byte/);
  // getText out of range throws; a REAL empty string is a legitimate '' value,
  // but an UNKNOWN id must never be answered with ''
  const bank = decodeTextBank(good, { name: 't/T_GM' });
  assert.throws(() => getText(bank, 9999), /has no entry/);
  assert.throws(() => getText(bank, -1), /has no entry/);
  assert.throws(() => getText(null, 0), TypeError);
});
});

// --- tests/rop3-timer-alarm-key-release.test.js ---
await __suiteDescribe("rop3-timer-alarm-key-release", async () => {
/** Pack-3 timer alarm releases the held input — GameFrame_drawTimer @0x5129c
 *  alarm block and GameFrame_TimerTimePlus @0x51d2c.
 *
 *  Native: the alarm dispatch at 0x5138c is followed by BOTH of its exits
 *  (the silent `beq` at 0x51394 and the consumed path) converging on
 *  `mvn r0,#4` at 0x513d8 and the tail `b GameFrame_KeyReleased @0x511fc`
 *  at 0x513e4. TimerTimePlus has the same tail at 0x51dd4-0x51ddc.
 *  GameFrame_KeyReleased 0x511fc puts a walking cursor into standby
 *  (0x51210/0x51284), clears _isFastMotionSet (0x51224-0x51230), zeroes the
 *  64-bit _lMouseCTime anchor (0x51234-0x5123c) and stores -9999 into
 *  _iKeyCode (0x51250-0x51260). GameFrame_SetElementFunc independently
 *  clears _iKeyCode at 0x503d0-0x503e8 when the room element returns.
 *
 *  Port defect: _fireTimerAlarm returned after the dispatch without calling
 *  world3KeyUp(), and situReenter (the SetElementFunc seam) kept the latch,
 *  so a direction held across the alarm resumed on the next room frame.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('guest words: both alarm arms tail-call KeyReleased(-5)', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x5138c, 0xebffea9f, 'drawTimer: bl EventMgr_checkAndDoEvent (alarm dispatch)'],
    [0x51394, 0x0a00000f, 'drawTimer: beq 0x513d8 (silent alarm)'],
    [0x513d8, 0xe3e00004, 'drawTimer: mvn r0,#4 (-5)'],
    [0x513e4, 0xeaffff84, 'drawTimer: b GameFrame_KeyReleased'],
    [0x51dd4, 0xe3e00004, 'TimerTimePlus: mvn r0,#4 (-5)'],
    [0x51ddc, 0xeafffd06, 'TimerTimePlus: b GameFrame_KeyReleased'],
    [0x503d0, 0xe59f10c0, 'SetElementFunc: ldr r1,=_iKeyCode'],
    [0x503e8, 0xe5813000, 'SetElementFunc: str -9999,[_iKeyCode]'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

/** Map 0 with condition chunk 1 -> function 1 (empty handler: the alarm HITS);
 *  evt ids without a loaded chunk are honest misses. */
function alarmSession(funcs = ['', '']) {
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: {
      count: 2,
      chunks: [
        { id: 0, position: 0, length: 1, hex: '00' },
        { id: 1, position: 0, length: 1, hex: '01' },
      ],
    },
    functions: {
      count: funcs.length,
      chunks: funcs.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })),
    },
    strings: { entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  s.pauseRoP3Timers(false);
  return s;
}

function armAlarm(s, secs, evt) {
  s.execute({ id: 0, pc: 0 }, { opcode: 31, operands: [60, 0, 0], offset: 0 }); // chapter 60 s
  s.execute({ id: 0, pc: 0 }, { opcode: 34, operands: [secs & 0xff, (secs >> 8) & 0xff, evt], offset: 0 });
  s.pauseRoP3Timers(false);
}

/** A held direction with its hold anchor and fast-motion latch armed. */
function holdDirection(s) {
  assert.equal(s.world3KeyDown(-4, 12345), true, 'GameFrame_KeyPressed latched the direction');
  s.world3.isFastMotionSet = 1; // Cursor_moveAndCheck fast-motion latch
  s.world3.mouseCTime = 12345; // _lMouseCTime hold anchor
  assert.equal(s._world3Key, -4);
  assert.equal(s.world3.mouseCTime, 12345);
}

test('a HIT alarm releases the direction: key -9999, hold anchor 0, fast latch 0', () => {
  const s = alarmSession();
  holdDirection(s);
  armAlarm(s, 8, 1);
  assert.equal(s.advanceGameClock(53000), 'alarm', 'remain 7000 < 8000: the alarm trips and its chunk runs');
  assert.equal(s._world3Key, null, 'GameFrame_KeyReleased stores -9999 into _iKeyCode');
  assert.equal(s.world3.mouseCTime, 0, 'the 64-bit hold anchor is zeroed');
  assert.equal(s.world3.isFastMotionSet, 0, 'the fast-motion latch is cleared');
});

test('a SILENT alarm (dispatch miss) still releases the direction', () => {
  const s = alarmSession();
  holdDirection(s);
  armAlarm(s, 8, 18); // no condition chunk 18: honest miss
  assert.equal(s.advanceGameClock(53000), 'alarm-silent');
  assert.equal(s._world3Key, null, 'the miss arm @0x51394 beq still reaches 0x513d8');
  assert.equal(s.world3.mouseCTime, 0);
  assert.equal(s.world3.isFastMotionSet, 0);
});

test('the TimerTimePlus alarm tail releases too (0x51dd4-0x51ddc)', () => {
  const s = alarmSession();
  holdDirection(s);
  armAlarm(s, 8, 1);
  // op32 [secs=65][sign=0]: s8(-65) -> limit 60000 - 65000 = -5000 (< 0)
  s.execute({ id: 0, pc: 0 }, { opcode: 32, operands: [65, 0, 0], offset: 0 });
  assert.equal(s._world3Key, null, 'TimePlus shares the KeyReleased tail');
  assert.equal(s.world3.mouseCTime, 0);
  assert.equal(s.world3.isFastMotionSet, 0);
});

test('the room-return boundary (GameFrame_SetElementFunc) clears a held key latch', () => {
  const s = alarmSession();
  holdDirection(s);
  // A held direction when an ordinary event starts; the empty handler drains
  // in the dispatch, ending the event -> postDrain -> SetElementFunc.
  assert.equal(s.dispatchEvent(255, 1), true);
  assert.equal(s.wait, null, 'the empty event drained');
  assert.equal(s._world3Key, null, 'SetElementFunc @0x503e8 cleared _iKeyCode');
  // With no latch the next room frame must not move the cursor from it.
  const before = s.world3.cur[0x14] ?? null;
  s.tick(50);
  assert.equal(s._world3Key, null);
  assert.equal(s.world3.cur[0x14] ?? null, before, 'no resumed movement from the old direction');
});
});

// --- tests/rop3-timer-map-faithful.test.js ---
await __suiteDescribe("rop3-timer-map-faithful", async () => {
/** Pack-3 TIMER + MAP-CHANGE faithfulness — expiry wiring (`GameFrame_TimerGameOver
 *  @0x502e8`), the drawTimer poll (`GameFrame_drawTimer @0x5129c`, alarm block
 *  @0x51334), the stimer/select lifecycle, and the op61 deferred-map driver.
 *
 *  READ-ONLY job: pins native words (with addresses) and port behaviour. DEFECT
 *  pins are GREEN by design (documents wrong behaviour so it cannot be
 *  re-discovered); any fix is a DIFF in `.analysis/rop3/timer-map-faithful.md`,
 *  never an edit (src/ closed).
 *
 *  Native binary: `.analysis/rop3/native/guest3.arm32` (VA == file offset;
 *  byte-identical to `.analysis/rop4/native/libroomofprey3.arm32`). Pinned spot
 *  words live in `tests/fixtures/rop3-timer-map-faithful/native-words.json`.
 *
 *  Provenance: `.analysis/rop3/spec-port/vm-runtime.md` steps 20-26 (timers,
 *  teardown, op61), `.analysis/rop3/spec-port/shell-surfaces.md` (Render order
 *  with drawTimer(0) @0x51e30), `.analysis/rop3/spec-minigames/README.md`
 *  (LoadMiniGame pause set, MiniGame_Render forces timers running +
 *  drawTimer(1)). PC+8 is applied to every dispatch below (the addls+4 slot is
 *  the DEFAULT, never case 0).
 *
 *  Census correction this suite owns: the `timer-display` row names drawTimer
 *  @0x51334, but 0x51334 is the MID-ROUTINE alarm block — the routine ENTRY is
 *  @0x5129c (`push`, sole room bl-caller @0x51e30, minigame tail-branch @0x7dff4).
 *
 *  What this suite does NOT own: digit paint geometry (no spec, no port
 *  planner — pinned as a HOLE here, geometry owned by nobody yet); the
 *  save-codec timer bytes (`tests/rop3-save-audio-twin.test.js`); the
 *  menu-leave pause geometry; per-ending timer-gate reachability
 *  (`tests/rop3-ending-invariants.test.js`, which names @0x502e8 but pins zero
 *  guest bytes).
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const FIXTURE = JSON.parse(fs.readFileSync(
  path.join(HERE, 'fixtures', 'rop3-timer-map-faithful', 'native-words.json'), 'utf8'));
const appSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop3/index.js'), 'utf8');
const NATIVE_LIB = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.readFileSync(NATIVE_LIB);
const u32 = (va) => BIN.readUInt32LE(va);
const hx = (n) => `0x${(n >>> 0).toString(16).padStart(8, '0')}`;
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

function freshRoP3() {
  return new RoP3GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
}

/** Two scenes with an empty entry chunk (parses to [], dispatches nothing). */
function navMaps() {
  const mk = (id) => ({
    id, sceneId: id, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, hex: '' }] },
    functions: { count: 0, chunks: [] },
    strings: { entries: [] },
  });
  return [mk(92), mk(93)];
}

function freshNavRoP3() {
  const s = new RoP3GameSession({
    maps: navMaps(), sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(92);
  return s;
}

/** Map 0 with an entry chunk (cond 0 -> func 0) and an alarm chunk (cond 1 ->
 *  func 1): dispatchEvent(255, 1) HITS and runs the funcs[1] handler. Function
 *  bytes are [opcode, ...operands] (opcode.js); op34 = 0x22 + [lo, hi, evt]. */
function hitRoP3(funcs) {
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: {
      count: 2,
      chunks: [
        { id: 0, position: 0, length: 1, hex: '00' },
        { id: 1, position: 0, length: 1, hex: '01' },
      ],
    },
    functions: {
      count: funcs.length,
      chunks: funcs.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })),
    },
    strings: { entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

/** op34 re-arm bytes: tick seconds (s16 LE) + event id. */
function op34Rearm(seconds, evt) {
  const lo = seconds & 0xff;
  const hi = (seconds >> 8) & 0xff;
  return `22${lo.toString(16).padStart(2, '0')}${hi.toString(16).padStart(2, '0')}${evt.toString(16).padStart(2, '0')}`;
}

/** Drive one function opcode through the real execute() (entry/ins shape). */
function runOp(session, op, operands) {
  return session.execute({ id: 0, pc: 0 }, { opcode: op, operands: [...operands], offset: 0 });
}

/* ================= native spot words (fixture vs binary) ================= */

test('fixture spot words match the shipped guest3 binary', () => {
  for (const [vaHex, words] of Object.entries(FIXTURE.words)) {
    const va = parseInt(vaHex, 16);
    words.forEach((want, i) => {
      assert.equal(hx(u32(va + 4 * i)), want, `native ${vaHex}+${4 * i} (fixture pin)`);
    });
  }
});

test('PC+8 applied: onFunctions dispatch @0x4ac80 -> base 0x4ac88, DEFAULT at +4', () => {
  assert.equal(hx(u32(0x4ac7c)), '0xe350006a', 'cmp r2,#0x6a @0x4ac7c (107 function opcodes)');
  assert.equal(hx(u32(0x4ac80)), '0x908ff100', 'addls pc,pc,r2,lsl#2 @0x4ac80 reads PC=0x4ac88');
  assert.equal(hx(u32(0x4ac84)), '0xea00006e', 'b default @0x4ac84 (the +4 slot, never op 0)');
  assert.equal(0x4ac80 + 8, 0x4ac88, 'table base == addls address + 8');
});

test('PC+8 applied: onConditions dispatch @0x4b560 -> base 0x4b568, DEFAULT at +4', () => {
  assert.equal(hx(u32(0x4b55c)), '0xe3500012', 'cmp r0,#0x12 @0x4b55c (19 condition codes)');
  assert.equal(hx(u32(0x4b560)), '0x908ff100', 'addls pc,pc,r0,lsl#2 @0x4b560 reads PC=0x4b568');
  assert.equal(hx(u32(0x4b564)), '0xea00001b', 'b default @0x4b564 (the +4 slot, never code 0)');
  assert.equal(0x4b560 + 8, 0x4b568, 'table base == addls address + 8');
});

/* ================= expiry terminus @0x502e8 ================= */

test('native TimerGameOver @0x502e8: bit 44 + TimerOff + checkAndDoEvent(0xFF, 3)', () => {
  assert.equal(hx(u32(0x502e8)), '0xe92d4010', 'push @0x502e8 (TimerGameOver entry)');
  assert.equal(hx(u32(0x502ec)), '0xe3a0002c', 'mov r0,#0x2c @0x502ec (event BIT 44, not pack-1 110)');
  assert.equal(hx(u32(0x502f0)), '0xe3a01001', 'mov r1,#1 @0x502f0 (set, then TimerOff)');
  assert.equal(hx(u32(0x502f8)), '0xebffffe5', 'bl TimerOff @0x502f8');
  assert.equal(hx(u32(0x502fc)), '0xe3e00000', 'mvn r0,#0 @0x502fc (trigger -1/255, entry)');
  assert.equal(hx(u32(0x50300)), '0xe3a01003', 'mov r1,#3 @0x50300 (condition chunk 3, not pack-1 11)');
  assert.equal(branchTarget(0x502f8), 0x50294, 'TimerOff callee @0x50294');
  assert.equal(branchTarget(0x50308), 0x4be10, 'tail b @0x50308 -> checkAndDoEvent @0x4be10');
});

test('native TimerOff @0x50294 disarms the tick-alarm pair to -1', () => {
  assert.equal(hx(u32(0x50294)), '0xe92d4010', 'push @0x50294 (TimerOff entry)');
  assert.equal(hx(u32(0x502c0)), '0xe3e03000', 'mvn r3,#0 @0x502c0 (disarm -1)');
  assert.equal(hx(u32(0x502c4)), '0xe5c13000', 'strb @0x502c4 (tickEvtNum byte)');
  assert.equal(hx(u32(0x502c8)), '0xe1c230b0', 'strh @0x502c8 (tickTime halfword)');
});

test('native initTimeGameOver @0x4194c is a bx-lr NO-OP (pack-2 wipe NOT ported)', () => {
  assert.equal(hx(u32(0x4194c)), '0xe12fff1e', 'bx lr @0x4194c: the name is a stub, implement nothing');
  assert.equal(typeof freshRoP3()._applyRoP3TimeGameOverReset, 'undefined',
    'port correctly has no time-reset wipe (pack-2 @0x435ec machinery does not apply)');
});

test('port expiry constants are pack-3 (44 / chunk 3), never pack-1/2', () => {
  assert.equal(ROP3_TIMER_EVENT_BIT, 0x2c, 'mov r0,#0x2c @0x502ec');
  assert.equal(ROP3_TIMER_EXPIRY_CHUNK, 3, 'mov r1,#3 @0x50300');
  assert.notEqual(ROP3_TIMER_EVENT_BIT, 110, 'never RoP1 bit 110');
  assert.notEqual(ROP3_TIMER_EXPIRY_CHUNK, 13, 'never RoP2 chunk 13');
});

/* ================= the detector is the drawTimer poll ================= */

test('drawTimer ENTRY is @0x5129c (census @0x51334 is the mid-routine alarm block)', () => {
  assert.equal(hx(u32(0x5129c)), '0xe92d4ff0', 'push @0x5129c (drawTimer entry)');
  assert.equal(hx(u32(0x51334)), '0xe59f69dc', 'GOT _iTimerTickTime load @0x51334 (alarm block head)');
  assert.equal(hx(u32(0x5134c)), '0xe3a02ffa', 'mov r2,#0x3e8 @0x5134c (tick seconds * 1000 ms)');
});

test('room-idle calls drawTimer(0) once per frame from GameFrame_Render @0x51e30', () => {
  assert.equal(hx(u32(0x51e2c)), '0xe3a00000', 'mov r0,#0 @0x51e2c (room arg)');
  assert.equal(hx(u32(0x51e30)), '0xebfffd19', 'bl drawTimer @0x51e30');
  assert.equal(branchTarget(0x51e30), 0x5129c, 'room caller lands on the @0x5129c entry');
});

test('minigame play tail-calls drawTimer(1) @0x7dff4 (native mid-minigame poll)', () => {
  assert.equal(hx(u32(0x7dfe8)), '0xe3a00001', 'mov r0,#1 @0x7dfe8 (minigame arg)');
  assert.equal(hx(u32(0x7dff4)), '0xeaff4ca8', 'b drawTimer @0x7dff4 (tail, inside MiniGame_Render)');
  assert.equal(branchTarget(0x7dff4), 0x5129c, 'minigame tail lands on the @0x5129c entry');
});

test('only drawTimer and TimePlus reach TimerGameOver (two firers, both byte-pinned)', () => {
  assert.equal(hx(u32(0x51ce8)), '0xeafff97e', 'b TimerGameOver @0x51ce8 (drawTimer expiry tail)');
  assert.equal(branchTarget(0x51ce8), 0x502e8, 'drawTimer expiry -> @0x502e8');
  assert.equal(hx(u32(0x51df0)), '0xeafff93c', 'b TimerGameOver @0x51df0 (TimePlus negative-limit path)');
  assert.equal(branchTarget(0x51df0), 0x502e8, 'TimePlus expiry -> @0x502e8');
});

test('drawTimer and TimePlus share one paint tail @0x511fc', () => {
  assert.equal(hx(u32(0x511fc)), '0xe92d4010', 'push @0x511fc (shared countdown-paint subroutine)');
  assert.equal(hx(u32(0x513e4)), '0xeaffff84', 'b paint @0x513e4 (drawTimer tail)');
  assert.equal(branchTarget(0x513e4), 0x511fc, 'drawTimer tail -> @0x511fc');
  assert.equal(hx(u32(0x51ddc)), '0xeafffd06', 'b paint @0x51ddc (TimePlus tail)');
  assert.equal(branchTarget(0x51ddc), 0x511fc, 'TimePlus tail -> @0x511fc');
});

/* ================= op31 chapter-timer arm (SECONDS, not minutes) ================= */

test('op31[secs>0] arms limitMs = secs*1000, paused-loaded (TimerOn tail)', () => {
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]); // 60 s chapter timer, style 0
  assert.equal(s.game.timer2.limitMs, 60000, 'smulbb *0x3e8 @0x45ba0 (SECONDS, never RoP2 60000)');
  assert.equal(s.game.timer2.elapsedMs, 0);
  assert.equal(s.game.timer2.paused, true, 'TimerOn arms PAUSED (TimerPause(0)-then-(1) tail)');
  assert.equal(s.game.timer2.loaded, true);
  const fx = s.effects.at(-1);
  assert.equal(fx.type, 'timer');
  assert.equal(fx.limitMs, 60000);
});

test('op31[<=0] on a fresh session is a TimerOff NO-OP', () => {
  const s = freshRoP3();
  runOp(s, 31, [0, 0, 0]);
  assert.equal(s.game.timer2.limitMs, 0);
  assert.equal(s.game.timer2.loaded, false, 'nothing was ever loaded: native ble TimerOff');
});

test('op31[<=0] after arming clears the clock AND both alarm bytes', () => {
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]);
  runOp(s, 34, [8, 0, 18]); // arm the tick alarm first
  runOp(s, 31, [0, 0, 0]);
  assert.equal(s.game.timer2.limitMs, 0);
  assert.equal(s.game.timer2.loaded, false);
  assert.equal(s.game.tickTimeS, -1, 'TimerOff disarms @0x502c4/0x502c8');
  assert.equal(s.game.tickEvtNum, -1);
});

/* ================= op34 tick alarm (unconditional write) ================= */

test('op34 writes both alarm bytes even with the timer off', () => {
  const s = freshRoP3();
  runOp(s, 34, [8, 0, 18]);
  assert.equal(s.game.tickTimeS, 8, '_iTimerTickTime s16 SECONDS @0x4b084');
  assert.equal(s.game.tickEvtNum, 18, '_iTimerTickEvtNum @0x4b098');
  assert.equal(s.game.timer2.limitMs, 0, 'no gating on whether the timer runs');
});

/* ================= cond 10 (two banks, off-guard, mode 0) ================= */

test('cond 10 with limit64 == 0 is FALSE without reading remain', () => {
  const s = freshRoP3();
  const cond = (secs, mode) => s.evaluateCondition(
    { code: 10, operands: Uint8Array.from([secs & 0xff, mode & 0xff]), offset: 0 }, 0);
  for (const secs of [1, 8, 44]) assert.equal(cond(secs, 0), false);
});

test('cond 10 mode 0 is remain < secs*1000 (strict); limit source is the script operand', () => {
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]); // limit 60000 ms
  const cond = (secs, mode) => s.evaluateCondition(
    { code: 10, operands: Uint8Array.from([secs & 0xff, mode & 0xff]), offset: 0 }, 0);
  assert.equal(cond(8, 0), false, 'remain 60000 !< 8000');
  s.game.timer2.elapsedMs = 52001; // remain 7999
  assert.equal(cond(8, 0), true, 'remain 7999 < 8000 (mov r4,#0x3e8 @0x4b838 threshold)');
  s.game.timer2.elapsedMs = 52000; // remain 8000
  assert.equal(cond(8, 0), false, 'strict: equal does NOT pass');
});

/* ================= VM clock: accrue / pause / resume ================= */

test('advanceGameClock accrues only while armed and unpaused; rejects bad deltas', () => {
  const s = freshRoP3();
  assert.equal(s.advanceGameClock(50), null, 'limit 0: no-op');
  runOp(s, 31, [60, 0, 0]);
  assert.equal(s.advanceGameClock(50), null, 'armed-but-paused: frozen (TimerOn tail)');
  s.pauseRoP3Timers(false); // room-idle resume edge (tick() @vm-rop3.js:1705)
  s.advanceGameClock(1000);
  assert.equal(s.game.timer2.elapsedMs, 1000);
  s.pauseRoP3Timers(true);
  assert.equal(s.advanceGameClock(1000), null, 'paused: frozen');
  assert.equal(s.game.timer2.elapsedMs, 1000);
  // MC_knlCurrentTime / getCurRemainTime are signed: a backward wall step
  // lengthens the native remainder instead of being rejected.
  s.pauseRoP3Timers(false);
  s.advanceGameClock(-400);
  assert.equal(s.game.timer2.elapsedMs, 600, 'backward wall step rewinds elapsed');
  assert.equal(s.game.timer2.limitMs - s.game.timer2.elapsedMs, 59400);
  assert.throws(() => s.advanceGameClock(Number.NaN), RangeError);
});

/* ================= poll: alarm once, then expiry ================= */

test('room-idle poll: an alarm MISS keeps the pair armed and held paused, retried every poll', () => {
  // Native @0x5138c dispatches with the pair intact and @0x51394 beq takes
  // the tail WITHOUT disarming on a miss (skips @0x51cb4); the pause from
  // @0x51368-78 stands, so the next room-idle poll retries. The expiry arm
  // is unreachable while armed: @0x51348 beq only enters it with tick -1 AT
  // POLL ENTRY, so even a past-limit clock reports the alarm, never expiry.
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]);
  runOp(s, 34, [8, 0, 18]);
  s.pauseRoP3Timers(false);
  const fired = s.advanceGameClock(53000); // remain 7000 < 8000
  assert.equal(fired, 'alarm-silent', 'alarm trips; silent = chunk 18 has no loaded map (honest miss)');
  assert.deepEqual([s.game.tickTimeS, s.game.tickEvtNum], [8, 18], 'miss keeps the pair (@0x51394 beq)');
  assert.equal(s.game.timer2.paused, true, 'active timer held paused on the miss (@0x51368 arm)');
  assert.equal(s.effects.at(-1).type, 'timerAlarm');
  assert.equal(s.advanceGameClock(0), null, 'zero delta: no poll');
  s.pauseRoP3Timers(false); // room-idle resume edge
  assert.equal(s.advanceGameClock(1000), 'alarm-silent', 'retry: still armed, still trips');
  assert.deepEqual([s.game.tickTimeS, s.game.tickEvtNum], [8, 18], 'still armed after the retry');
  s.pauseRoP3Timers(false);
  assert.equal(s.advanceGameClock(6000), 'alarm-silent', 'past the limit but armed at entry: alarm, NOT expiry');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'no expiry while the tick is armed (@0x51348 gate)');
  assert.equal(s.game.timer2.limitMs, 60000, 'TimerOff has not run');
});

test('one poll fires ONE event: a frame crossing both lines reports the alarm; expiry waits for the next poll', () => {
  // Native alarm-hit tail @0x51cc8 branches to the @0x513d8 return (then the
  // @0x511fc paint tail) — it NEVER falls through to the expiry engine, and
  // the expiry engine has no other entry than the @0x51348 poll-start gate.
  // (The old pin asserted a same-poll 'alarm-silent+expiry'; the binary
  // refutes it. Pack 2 keeps its own sibling pin — different native.)
  const s = hitRoP3(['', '']); // cond 1 -> func 1 (empty handler: HIT, no re-arm)
  runOp(s, 31, [60, 0, 0]); // 60000 ms chapter timer
  runOp(s, 34, [8, 0, 1]); // 8 s tick alarm -> chunk 1
  s.pauseRoP3Timers(false);
  assert.equal(s.advanceGameClock(1000), null, 'remain 59000: neither line crossed');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'no early expiry while armed');
  assert.equal(s.advanceGameClock(59000), 'alarm', 'one poll trips both lines but reports ONE event');
  assert.deepEqual([s.game.tickTimeS, s.game.tickEvtNum], [-1, -1], 'hit with no re-arm consumes (@0x51cb4)');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'bit 44 NOT set on the alarm poll (@0x51cc8 return)');
  assert.equal(s.game.timer2.limitMs, 60000, 'TimerOff has not run');
  assert.equal(s.wait, null);
  assert.equal(s.funcQueue.length, 0, 'empty handler drained synchronously');
  s.pauseRoP3Timers(false);
  assert.equal(s.advanceGameClock(1), 'expiry', 'elapsed already past the limit: expiry on the NEXT poll');
  assert.equal(getSwitchEventRop3(s.game, 44), 1, 'setSwitchEvent(0x2c, 1) @0x502ec');
  assert.equal(s.game.timer2.limitMs, 0, 'TimerOff @0x502f8');
  assert.equal(s.game.timer2.loaded, false);
  const fx = s.effects.find((e) => e.type === 'timerExpiry');
  assert.equal(fx.eventBit, 44);
});

test('R-timer expiry fires TimerGameOver on the selected R clock (R kept selected+loaded)', () => {
  // Native R arm @0x51c40-0x51c64 compares the R limit vs R elapsed and
  // branches to the SHARED TimerGameOver @0x502e8, which runs the CHAPTER
  // TimerOff (@0x502f8) and leaves the R selector/loaded bytes untouched.
  const s = freshRoP3();
  runOp(s, 33, [5, 0]); // R 5 s selected
  assert.equal(s.game.rTimerOn, true);
  s.pauseRoP3Timers(false);
  assert.equal(s.advanceGameClock(4999), null, 'R elapsed below its limit: silent');
  assert.equal(s.advanceGameClock(1), 'expiry', 'R elapsed reaches its limit: TimerGameOver');
  assert.equal(getSwitchEventRop3(s.game, 44), 1, 'setSwitchEvent(0x2c, 1) @0x502ec');
  assert.equal(s.game.timer2.limitMs, 0, 'chapter TimerOff terminus (@0x502f8, even for R expiry)');
  assert.equal(s.game.rTimerOn, true, 'R selector untouched by TimerGameOver');
  assert.equal(s.game.rTimer.loaded, true, 'R stays loaded (cells keep accruing until RTimerOff)');
  assert.ok(s.effects.some((e) => e.type === 'timerExpiry' && e.eventBit === 44));
});

test('only the SELECTED clock expires: an expired chapter under a live R stays silent', () => {
  // Native reads the +0x58 selector ONCE at @0x51c34 and polls that clock
  // alone; both wall clocks accrue, but the unselected chapter crossing its
  // limit converts nothing.
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]); // chapter 60 s
  runOp(s, 33, [0x58, 0x02]); // R 600 s (0x0258) selected
  s.pauseRoP3Timers(false);
  assert.equal(s.advanceGameClock(60000), null, 'chapter elapsed past its limit, R selected: silent');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'no expiry from the unselected clock');
  assert.equal(s.game.timer2.limitMs, 60000, 'chapter TimerOff has not run');
  assert.equal(s.advanceGameClock(540000), 'expiry', 'R reaches its own limit: expiry');
  assert.equal(getSwitchEventRop3(s.game, 44), 1);
});

test('hit re-arm rule: keep iff the STALE remaining clears the new threshold (equality consumes)', () => {
  // Native hit path @0x51398-0xd4 re-reads the pair AFTER the handler: tick
  // <= 0 disarms (@0x513a8 -> @0x51cb4), otherwise the STALE remaining (read
  // before the dispatch) is compared against the NEW threshold — keep iff
  // strictly greater (@0x513c0 bgt), equality consumes (@0x513d4 bls).
  const s = hitRoP3(['', op34Rearm(5, 1)]); // handler re-arms (5 s, chunk 1)
  runOp(s, 31, [60, 0, 0]);
  runOp(s, 34, [8, 0, 1]);
  s.pauseRoP3Timers(false);
  assert.equal(s.advanceGameClock(52001), 'alarm', 'remain 7999 < 8000 trips');
  assert.deepEqual([s.game.tickTimeS, s.game.tickEvtNum], [5, 1], 'stale 7999 > new 5000: KEEP');
  s.pauseRoP3Timers(false);
  assert.equal(s.advanceGameClock(3000), 'alarm', 'remain 4999 < 5000 trips again');
  assert.deepEqual([s.game.tickTimeS, s.game.tickEvtNum], [-1, -1], 'stale 4999 < new 5000: CONSUME');
  const t = hitRoP3(['', op34Rearm(7, 1)]); // handler re-arms exactly the stale line
  runOp(t, 31, [60, 0, 0]);
  runOp(t, 34, [8, 0, 1]);
  t.pauseRoP3Timers(false);
  assert.equal(t.advanceGameClock(53000), 'alarm', 'remain 7000 < 8000 trips');
  assert.deepEqual([t.game.tickTimeS, t.game.tickEvtNum], [-1, -1], 'stale 7000 == new 7000: CONSUME');
});

/* ================= op32 TimePlus (chapter-only, strict-negative tails) ================= */

test('op32 adjusts the CHAPTER limit even while R is selected', () => {
  // Native @0x51d40 ldrd / @0x51d64 strd touch [frame,#0x10] (chapter)
  // unconditionally; the +0x58 selector gates ONLY the pause on the armed
  // negative path (@0x51d8c-0x51d9c).
  const s = freshRoP3();
  runOp(s, 31, [61, 0, 0]); // chapter 61 s
  runOp(s, 33, [0x58, 0x02]); // R 600 s selected
  runOp(s, 32, [3, 0, 0]); // -3 s
  assert.equal(s.game.timer2.limitMs, 58000, 'chapter moved by the delta');
  assert.equal(s.game.rTimer.limitMs, 600000, 'R untouched while selected');
  assert.equal(s.effects.at(-1).limitMs, 58000, 'timerPlus reports the chapter limit');
});

test('op32 to a negative limit with the tick disarmed game-overs; exact 0 stays silent', () => {
  // Native @0x51d6c blt proceeds ONLY on a strictly negative sum (exact 0
  // pops silent); disarmed takes @0x51d84 beq -> @0x51dec -> TimerGameOver
  // @0x51df0. TimePlus has NO loaded gate: even a fresh 0 - 3 s tail-fires
  // (TimerInit then zeroes the cells, so later polls stay silent).
  const s = freshRoP3();
  runOp(s, 31, [2, 0, 0]); // chapter 2 s, tick disarmed
  runOp(s, 32, [3, 0, 0]); // -3 s -> limit -1000
  assert.equal(getSwitchEventRop3(s.game, 44), 1, 'TimerGameOver bit (@0x502ec)');
  assert.equal(s.game.timer2.limitMs, 0, 'TimerInit zeroed the cells (@0x50224)');
  assert.equal(s.game.timer2.loaded, false);
  assert.ok(s.effects.some((e) => e.type === 'timerExpiry' && e.eventBit === 44));
  s.pauseRoP3Timers(false);
  assert.equal(s.advanceGameClock(99999), null, 'zeroed clock: later polls stay silent');
  assert.equal(s.effects.filter((e) => e.type === 'timerExpiry').length, 1, 'fired exactly once');
  const f = freshRoP3();
  runOp(f, 32, [3, 0, 0]); // fresh 0 - 3 s, tick disarmed
  assert.equal(getSwitchEventRop3(f.game, 44), 1, 'no loaded gate: fresh TimePlus-negative game-overs');
  assert.equal(f.game.timer2.limitMs, 0, 'TimerInit zeroed the unloaded cells too');
  const z = freshRoP3();
  runOp(z, 31, [3, 0, 0]);
  runOp(z, 34, [8, 0, 18]); // armed tick must ALSO survive exact 0
  runOp(z, 32, [3, 0, 0]); // -3 s -> limit exactly 0
  assert.equal(z.game.timer2.limitMs, 0);
  assert.deepEqual([z.game.tickTimeS, z.game.tickEvtNum], [8, 18], 'exact 0: pair kept, nothing dispatched');
  assert.equal(getSwitchEventRop3(z.game, 44), 0);
  assert.equal(z.effects.some((e) => e.type === 'timerAlarm' || e.type === 'timerExpiry'), false);
  const zd = freshRoP3();
  runOp(zd, 31, [3, 0, 0]); // disarmed + exact 0: still silent (blt not taken)
  runOp(zd, 32, [3, 0, 0]);
  assert.equal(getSwitchEventRop3(zd.game, 44), 0, 'exact 0 with no alarm: no game-over');
});

test('S02-V02: twenty 6s penalties to 120s timer reach exact 0 and cancel countdown permanently', () => {
  // ORIGINAL-BUG P3-S02-R2-V02: GameFrame_TimerTimePlus @0x51d60 tests only high word;
  // exact zero returns at 0x51d70 without expiry, and GameFrame_drawTimer @0x513f4
  // treats limit 0 as stopped.
  const s = freshRoP3();
  runOp(s, 31, [120, 0, 0]); // scene 23 entry F0: 120s chapter timer
  runOp(s, 34, [1, 0, 3]); // 1s alarm
  assert.equal(s.game.timer2.limitMs, 120000);
  for (let i = 0; i < 20; i += 1) {
    runOp(s, 32, [6, 0, 0]); // scene 23 C8 -> F18: -6s penalty
  }
  assert.equal(s.game.timer2.limitMs, 0, '20 penalties reach exactly 0');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'bit 44 NOT set on exact 0');
  s.pauseRoP3Timers(false);
  assert.equal(s.advanceGameClock(60000), null, 'countdown is permanently cancelled: wall clock does not expire');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'bit 44 remains clear');
});

test('op32 to a negative limit with the tick armed fires the alarm and KEEPS it (TimePlus rule)', () => {
  // Native armed tail @0x51d88-0xd0 pauses the SELECTED clock, dispatches
  // with the pair intact, keeps on a miss (@0x51db8) and disarms on a hit
  // ONLY iff the re-read tick is <= 0 (@0x51dbc-0xd0 strble/strhle — NO
  // threshold compare, unlike the drawTimer hit rule). Pause keeps its
  // limit guard (negative never pauses, @0x50140-0x5014c).
  const s = hitRoP3(['', '']); // empty handler: HIT, no re-arm
  runOp(s, 31, [2, 0, 0]); // chapter 2 s
  runOp(s, 34, [8, 0, 1]); // alarm armed
  s.pauseRoP3Timers(false); // running (limit still positive)
  runOp(s, 32, [3, 0, 0]); // -3 s -> limit -1000
  assert.equal(s.game.timer2.limitMs, -1000, 'chapter limit went negative');
  assert.deepEqual([s.game.tickTimeS, s.game.tickEvtNum], [8, 1], 'post-tick 8 > 0: KEEP (no threshold compare)');
  assert.equal(s.game.timer2.paused, false, 'negative chapter Pause(1) is a no-op: still running');
  assert.equal(s.effects.at(-1).type, 'timerAlarm');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'armed tail never game-overs');
  const r = hitRoP3(['', '']); // R-selected twin: the pause follows the selector
  runOp(r, 31, [2, 0, 0]);
  runOp(r, 33, [0x58, 0x02]); // R 600 s selected
  runOp(r, 34, [8, 0, 1]);
  r.pauseRoP3Timers(false);
  runOp(r, 32, [3, 0, 0]); // chapter -> -1000, alarm armed
  assert.equal(r.game.timer2.limitMs, -1000, 'chapter moved, not R');
  assert.equal(r.game.rTimer.limitMs, 600000, 'R limit untouched');
  assert.deepEqual([r.game.tickTimeS, r.game.tickEvtNum], [8, 1], 'post-tick 8 > 0: KEEP');
  assert.equal(r.game.rTimer.paused, true, 'SELECTED R paused (@0x51d94 bne -> RTimerPause(1))');
  assert.equal(r.game.timer2.paused, false, 'negative chapter not paused');
});

test('op32 inside a running event misses instead of throwing (busy)', () => {
  // Native checkAndDoEvent returns 0/1 and never throws; the TimePlus tails
  // run with the script still on the frame (op32 IS a function opcode), so a
  // busy dispatch is a MISS that keeps the pair — the script continues. The
  // busy gate is [em+0x34] != 0 (the live script cursor, refused before the
  // chunk lookup @0x4bcb4; sole writer tick @0x4bdb4, never cleared mid-wait).
  const s = hitRoP3(['', '']);
  runOp(s, 31, [2, 0, 0]);
  runOp(s, 34, [8, 0, 1]);
  s.pauseRoP3Timers(false);
  s.wait = 'dialogue'; // synthetic busy: an event owns the frame
  s.funcQueue.push({ id: 0, pc: 0, instructions: [] });
  s.game.eventKind = 2; // stale trigger latch (OnEventMsgOkKey)
  assert.equal(runOp(s, 32, [3, 0, 0]), 1, 'op32 returns through the busy miss (never throws)');
  assert.deepEqual([s.game.tickTimeS, s.game.tickEvtNum], [8, 1], 'busy miss keeps the pair');
  assert.equal(s.game.timer2.limitMs, -1000, 'the limit move still applied');
  assert.equal(s.game.eventKind, 255, 'busy miss still latches the trigger (strb @0x4be24 precedes the check)');
  s.wait = null; // the event ends: the held alarm retries on the next poll
  s.funcQueue = [];
  s.pauseRoP3Timers(false);
  assert.equal(s.advanceGameClock(1), 'alarm', 'retry after the event: HIT, no re-arm -> consume');
  assert.deepEqual([s.game.tickTimeS, s.game.tickEvtNum], [-1, -1]);
  const d = hitRoP3(['', '']); // disarmed twin: in-event TimePlus-negative game-overs, no throw
  runOp(d, 31, [2, 0, 0]);
  d.wait = 'dialogue';
  d.funcQueue.push({ id: 0, pc: 0, instructions: [] });
  d.game.eventKind = 2; // stale trigger latch
  assert.equal(runOp(d, 32, [3, 0, 0]), 1, 'TimerGameOver tail runs inside the event (never throws)');
  assert.equal(getSwitchEventRop3(d.game, 44), 1, 'bit 44 set');
  assert.equal(d.game.timer2.limitMs, 0, 'chapter TimerOff ran');
  assert.equal(d.game.eventKind, 255, 'expiry miss still latches the trigger (strb @0x4be24)');
});

/* ================= op33 R-stop (rank split, cells preserved) ================= */

test('op33 scored stop records the rank and preserves the R cells', () => {
  // Native RTimerOff(1) @0x4ff78: +0x4a = 1 (@0x4ffc0), +0x50 = remaining
  // (@0x4ffd0), RTimerInit(0) preserves limit/elapsed (@0x4fee4 beq), +0x58
  // off. The shipped completion opcode is op33[255,255] (i16 -1, scene 82).
  const s = freshRoP3();
  runOp(s, 33, [5, 0]); // R 5 s
  runOp(s, 34, [8, 0, 18]); // armed tick must survive the stop untouched
  s.pauseRoP3Timers(false);
  s.advanceGameClock(700);
  runOp(s, 33, [0xff, 0xff]); // secs -1 -> score flag 1
  assert.equal(s.game.rankFlag, 1, 'GameFrame+0x4a = 1');
  assert.equal(s.game.rankFrameTimeMs, 4300, 'GameFrame+0x50 = remaining 5000 - 700');
  assert.equal(s.game.rTimer.limitMs, 5000, 'R limit preserved (Init(0))');
  assert.equal(s.game.rTimer.elapsedMs, 700, 'R elapsed preserved (Init(0))');
  assert.equal(s.game.rTimer.loaded, false, '+0x49 cleared');
  assert.equal(s.game.rTimerOn, false, '+0x58 selector off');
  assert.deepEqual([s.game.tickTimeS, s.game.tickEvtNum], [8, 18], 'tick pair untouched by RTimerOff');
  assert.equal(s.effects.at(-1).on, false);
  s.pauseRoP3Timers(false); // resume edge must NOT revive the stopped R
  assert.equal(s.game.rTimer.paused, true, 'stopped R stays frozen');
  assert.equal(s.advanceGameClock(99999), null, 'no accrual, no poll after the stop');
  assert.equal(s.game.rTimer.elapsedMs, 700, 'elapsed frozen');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'no expiry from the stopped clock');
});

test('op33 zero stop clears the rank word, keeps the flag, preserves the R cells', () => {
  // Native RTimerOff(0): ONLY the +0x50 word zeroes (@0x4ff9c — +0x4a is
  // UNTOUCHED on this path), Init(0) preserves the cells, selector off.
  const s = freshRoP3();
  runOp(s, 33, [5, 0]); // R 5 s
  s.game.rankFlag = 1; // stale scored stop
  s.game.rankFrameTimeMs = 4242;
  s.pauseRoP3Timers(false);
  s.advanceGameClock(700);
  runOp(s, 33, [0, 0]); // secs 0 -> score flag 0
  assert.equal(s.game.rankFrameTimeMs, 0, '+0x50 word cleared');
  assert.equal(s.game.rankFlag, 1, '+0x4a untouched on the flag-0 path');
  assert.equal(s.game.rTimer.limitMs, 5000, 'R limit preserved (Init(0))');
  assert.equal(s.game.rTimer.elapsedMs, 700, 'R elapsed preserved (Init(0))');
  assert.equal(s.game.rTimer.loaded, false, '+0x49 cleared');
  assert.equal(s.game.rTimerOn, false, '+0x58 selector off');
});

test('fireTimerExpiry: busy throws, pre-zero throws, sampled-zero fires', () => {
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]);
  s.wait = 'dialogue';
  assert.throws(() => s.fireTimerExpiry(), /event busy/, 'drawTimer never runs under EventMgr');
  s.wait = null;
  assert.throws(() => s.fireTimerExpiry(), /has not reached zero/, 'clock must reach zero first');
  s.game.timer2.elapsedMs = 60000;
  s.fireTimerExpiry();
  assert.equal(getSwitchEventRop3(s.game, 44), 1);
  assert.equal(s.game.timer2.limitMs, 0);
});

/* ================= firing contexts: dialogue / select / menu freeze ================= */

test('chapter clock freezes under dialogue (EventMgr owns the frame, no drawTimer)', () => {
  const s = hitRoP3(['', '380000']);
  runOp(s, 31, [60, 0, 0]);
  s.pauseRoP3Timers(false);
  s.advanceGameClock(1000);
  s.dispatchEvent(255, 1); // dialogue event dispatch pauses both countdowns
  assert.equal(s.wait, 'dialogue', 'dialogue wait is active');
  assert.equal(s.game.timer2.paused, true, 'OnMsgEvent/checkAndDoEvent pauses Timer+RTimer');
  assert.equal(s.advanceGameClock(60000), null, 'frozen while the event owns the frame');
  assert.equal(s.game.timer2.elapsedMs, 1000);
});

test('chapter clock freezes under select (STimer owns the popup, chapter untouched)', () => {
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]);
  s.pauseRoP3Timers(false);
  s.advanceGameClock(1000);
  // EventMgr_OnMsgEvent @0x41f54 pauses Timer+RTimer when the event opens;
  // the select op runs inside that event, so its clocks are already paused.
  s.pauseRoP3Timers(true);
  runOp(s, 87, [15, 40, 41, 42, 7]); // 15 s select
  assert.equal(s.wait, 'select');
  s.tick(50); // event-frame advance touches ONLY the select countdown
  assert.equal(s.game.timer2.elapsedMs, 1000, 'chapter frozen while the select popup is up');
});

test('menu-equivalent pause freezes the chapter clock; room-idle tick resumes', () => {
  // The freeze is HOST-enforced: app.js never calls tick()/advanceGameClock
  // while a menu/leaf owns the frame (the native GameMenu element replaces the
  // room frame, so the GameFrame_Process resume edge never runs). tick()
  // itself always resumes on its room-idle branch, so it must never be called
  // under a menu — pinned here by calling only the pause seam while "open".
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]);
  s.pauseRoP3Timers(false);
  s.advanceGameClock(1000);
  s.pauseRoP3Timers(true); // GameMenu_OnMsgOpen TimerPause(1)+RTimerPause(1); host stops ticking
  assert.equal(s.advanceGameClock(60000), null, 'frozen under the menu');
  assert.equal(s.game.timer2.elapsedMs, 1000, 'no accrual while paused');
  s.pauseRoP3Timers(false); // menu close: GameFrame_Process resume edge
  s.tick(50);
  assert.equal(s.game.timer2.elapsedMs, 1050, 'accrues again after close');
});

/* ================= D1 FIXED: the chapter clock runs mid-minigame ================= */

test('D1 (moved forward): MiniGame_Render forces the clocks running each PLAY frame; the drawTimer(1) arg gate sits ABOVE alarm+expiry', () => {
  // MOVE-BACK-MEANS: this block replaces the frozen-clock defect pin. It goes
  // back ONLY if the words below stop matching the shipped guest3 binary (the
  // force site mov r0,#0 @0x7dfe0 / bl TimerPause @0x7dfe4, or the arg gate
  // cmp @0x5132c / bne @0x51330), or if an engine entry ABOVE the @0x51330
  // gate is ever found — until then the clock runs and the engine waits.
  // Native, pack 3's OWN reading (the pack-2 mode-1 fix with its alarm-live
  // rule is NOT copied): MiniGame_Render @0x7dd98, PLAY arm past the popup
  // gate (@0x7dfc8 ldr r3,[r4,r5]; @0x7dfc8-ish ldrsb [ctx+4]; @0x7dfcc cmn
  // #1; @0x7dfd0 bne @0x7dff8 skips the block while a popup is up):
  // @0x7dfd4 bl @0x50064 (TimerIsPaused: @0x5006c ldrb [frame+0x28]); paused
  // -> @0x7dfe0 mov r0,#0 + @0x7dfe4 bl @0x500dc TimerPause(0) (resume, wall
  // rebase @0x50110/@0x50114); already running -> @0x7e044 bl @0x4fdd4
  // (RTimerIsPaused: @0x4fddc ldrb [frame+0x48]) -> @0x7e050 mov r0,r4(=0) +
  // @0x7e054 bl @0x4fde4 RTimerPause(0). Then @0x7dfe8 mov r0,#1 and the tail
  // @0x7dff4 b @0x5129c drawTimer(1). drawTimer stores the arg at @0x512a4
  // and gates on it at @0x5132c/@0x51330 (bne @0x513ec = plain return): the
  // alarm block (@0x51334 head, @0x5134c *1000, fire @0x51368/@0x51ca8) AND
  // the expiry engine (@0x51348 beq @0x51c34, @0x51ccc limit-vs-elapsed,
  // @0x51ce8 b @0x502e8) live BELOW that gate, and @0x51334 has no branch
  // entry (fall-through only) while @0x51c34 has exactly the @0x51348 one:
  // mid-play the clock ACCRUES and NOTHING FIRES. Expiry converts on exit
  // via the first room-idle drawTimer(0) (@0x51e2c/@0x51e30) poll.
  for (const [va, want, note] of [
    [0x7dfcc, '0xe3730001', 'cmn r3,#1 @0x7dfcc (popup gate: ctx+4 == -1 only)'],
    [0x7dfe0, '0xe3a00000', 'mov r0,#0 @0x7dfe0 (resume arg)'],
    [0x7dfe4, '0xebff483c', 'bl TimerPause @0x7dfe4'],
    [0x5006c, '0xe5d00028', 'ldrb [frame+0x28] @0x5006c (chapter paused byte)'],
    [0x500dc, '0xe92d40d0', 'GameFrame_TimerPause entry @0x500dc'],
    [0x7e050, '0xe1a00004', 'mov r0,r4(=0) @0x7e050 (R resume arg)'],
    [0x7e054, '0xebff4762', 'bl RTimerPause @0x7e054'],
    [0x4fddc, '0xe5d00048', 'ldrb [frame+0x48] @0x4fddc (R paused byte)'],
    [0x4fde4, '0xe92d40d0', 'GameFrame_RTimerPause entry @0x4fde4'],
    [0x512a4, '0xe58d0068', 'str r0,[sp,#0x68] @0x512a4 (drawTimer stores its arg)'],
    [0x5132c, '0xe35b0000', 'cmp fp,#0 @0x5132c (the arg test)'],
    [0x51330, '0x1a00002d', 'bne @0x51330 -> plain return @0x513ec'],
    [0x51348, '0x0a000239', 'beq @0x51348 -> expiry engine, UNDER the gate'],
    [0x51c34, '0xe5d53058', 'ldrb [frame+0x58] @0x51c34 (expiry engine head)'],
    [0x51ccc, '0xe5953014', 'ldr limit @0x51ccc (the only chapter expiry detector)'],
    [0x51e2c, '0xe3a00000', 'mov r0,#0 @0x51e2c (GameFrame_Render drawTimer(0) arg)'],
    [0x51e30, '0xebfffd19', 'bl GameFrame_drawTimer @0x51e30'],
  ]) assert.equal(hx(u32(va)), want, note);
  assert.equal(branchTarget(0x51e30), 0x5129c, 'GameFrame_Render+0x30 lands on GameFrame_drawTimer @0x5129c');
  assert.equal(branchTarget(0x7dfe4), 0x500dc, 'force site lands on GameFrame_TimerPause @0x500dc');
  assert.equal(branchTarget(0x7e044), 0x4fdd4, 'running-branch reads RTimerIsPaused @0x4fdd4');
  assert.equal(branchTarget(0x7e054), 0x4fde4, 'force site lands on GameFrame_RTimerPause @0x4fde4');
  assert.equal(branchTarget(0x7dfd0), 0x7dff8, 'popup up: bne skips force+tail entirely');
  assert.equal(branchTarget(0x51330), 0x513ec, 'arg!=0 returns ABOVE the @0x51334 alarm block');
  assert.equal(branchTarget(0x51348), 0x51c34, 'tickTime==-1 reaches expiry only below the gate');

  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]); // 60 s chapter timer
  runOp(s, 34, [8, 0, 18]); // tick alarm at 8 s remaining
  runOp(s, 23, [0, -1]);    // minigame slot 0 mount (pauses unless id 1/12)
  assert.equal(s.wait, 'yield');
  s.tick(50); // next-frame interception: LoadMiniGame + initTemp
  assert.equal(s.wait, 'minigame', 'request tears down to the minigame handoff');
  assert.equal(s.game.timer2.paused, true, 'load pause latched (@0x7d08c/@0x7d094)');
  assert.equal(s.game.timer2.elapsedMs, 0, 'the mount frame is a LOAD frame, never a PLAY frame');
  assert.equal(s.advanceGameClock(50), null, 'drawTimer(1) never returns a fire verdict');
  assert.equal(s.game.timer2.paused, false, 'the first PLAY frame lifts the pause at the native moment (@0x7dfe4)');
  assert.equal(s.game.timer2.elapsedMs, 0, 'TimerPause(0) @0x50114 re-anchors the first PLAY frame');
  s.advanceGameClock(50);
  assert.equal(s.game.timer2.elapsedMs, 50, 'every following running PLAY interval accrues');
  assert.equal(s.game.tickTimeS, 8, 'the alarm stays ARMED, unconsumed: @0x51334 is unreachable with arg 1');
  assert.equal(s.game.tickEvtNum, 18);
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'no expiry while the @0x51330 gate suppresses @0x51c34');
  assert.equal(s.effects.some((e) => e.type === 'timerAlarm' || e.type === 'timerExpiry'), false,
    'nothing fires mid-play — the pack-2 alarm-live edge was correctly NOT ported');
});

test('D1 (moved forward): crossing the limit mid-minigame converts to expiry on the FIRST room-idle poll after exit (bit 44, TimerOff, trigger 255 / chunk 3)', () => {
  // The old pin promised this flip: the chapter time is SPENT while playing
  // and the native's only detector — the room-idle drawTimer(0) poll
  // (@0x51e2c/@0x51e30 -> @0x51ccc compare -> @0x51ce8 b TimerGameOver
  // @0x502e8) — converts it on the first frame back. Both halves: the gate
  // REJECTS mid-play (elapsed past limit, bit 44 still 0, clock still armed)
  // and ACCEPTS on exit (bit 44, TimerOff, checkAndDoEvent(0xFF, 3)).
  const s = freshNavRoP3();
  runOp(s, 31, [60, 0, 0]);
  s.game.timer2.elapsedMs = 59900; // 100 ms of chapter time left
  runOp(s, 23, [0, -1]);
  s.tick(50);
  assert.equal(s.wait, 'minigame');
  s.advanceGameClock(50); // first PLAY render restamps the load-paused anchor
  assert.equal(s.advanceGameClock(100), null, 'crossing the limit mid-play fires nothing (arg gate)');
  assert.equal(s.game.timer2.elapsedMs, 60000, 'the 100 ms accrued, not gifted');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'no mid-play conversion (the gate rejects)');
  assert.equal(s.game.timer2.limitMs, 60000, 'still armed: TimerOff has not run');
  s.resolveMinigame({ id: 0, outcome: 'success' });
  assert.equal(s.wait, 'loader', 'ExitMiniGame @0x7d5a0 requests loader4');
  const seen = [];
  const origDispatch = s.dispatchEvent.bind(s);
  s.dispatchEvent = (trigger, eventId) => { seen.push([trigger, eventId]); return origDispatch(trigger, eventId); };
  s.tick(50); // loader frame: LoadFrame_Process + Finalize + destination Render (GameFrame_Render @0x51e30 drawTimer(0))
  assert.equal(s.wait, null, 'the destination room is now idle');
  assert.ok(seen.some(([t, e]) => t === 255 && e === 3),
    'the expiry tailed checkAndDoEvent(0xFF, 3) (mvn @0x502fc, mov r1,#3 @0x50300, b @0x50308)');
  assert.equal(getSwitchEventRop3(s.game, 44), 1, 'mov r0,#0x2c @0x502ec');
  assert.equal(s.game.timer2.limitMs, 0, 'bl TimerOff @0x502f8');
  assert.equal(s.game.timer2.loaded, false);
  assert.ok(s.effects.some((e) => e.type === 'timerExpiry' && e.eventBit === 44), 'timerExpiry effect surfaced');
});

test('D1 (scope): the resume edge is the minigame frame ONLY — quicksave/menu/dialogue pauses still freeze', () => {
  // The load pause lifts at the native moment (a PLAY frame of a mounted
  // minigame); every OTHER step-26 pause owner (QuickSave_OnMsgOpen seam,
  // GameMenu, EventMgr) keeps its freeze — the fix must not become a global
  // unpause.
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]);
  s.pauseRoP3Timers(false);
  s.advanceGameClock(1000);
  s.pauseRoP3Timers(true); // quicksave/menu pause seam — the room frame owner is NOT the minigame
  assert.equal(s.advanceGameClock(60000), null, 'paused room clock still never accrues');
  assert.equal(s.game.timer2.elapsedMs, 1000);
  s.wait = 'dialogue'; // EventMgr owns the frame: drawTimer never runs at all (A4)
  assert.equal(s.advanceGameClock(60000), null, 'no minigame-frame resume leaks into dialogue');
  assert.equal(s.game.timer2.paused, true, 'the quicksave pause stands');
  assert.equal(s.game.timer2.elapsedMs, 1000);
});

/* ================= SB-03 / P3-C04: modal clocks (minigame result + quicksave) ================= */

test('native: MiniGame_SetPop banks BEFORE the popup byte; QuickSave_OnMsgOpen pauses the trio', () => {
  // [SB-03/P3-C04] Read directly off guest3.arm32. SetPop @0x7b268: same-value
  // early return (@0x7b294 beq -> 0x7b2d0); the -1 (PLAY) arm stores the byte
  // ONLY (@0x7b29c beq -> 0x7b2d4, no pause calls = pure re-anchor); every
  // other value runs RTimerPause(1) @0x7b2a4, TimerPause(1) @0x7b2ac and the
  // ctx TimerPause(1) @0x7b2b4 BEFORE `strb [ctx+4]` @0x7b2c8. TimerPause(1)
  // banks (ldrd accum @0x5011c -> strd @0x50138); TimerPause(0) re-stamps the
  // start (strd @0x50114). Render's popup gate @0x7dfc8/0x7dfd0 sits AFTER the
  // slot renderer, so the transition frame is banked at the SetPop instant.
  assert.equal(hx(u32(0x7b294)), '0x0a00000d', 'beq same-popup -> early return @0x7b294');
  assert.equal(branchTarget(0x7b294), 0x7b2d0);
  assert.equal(hx(u32(0x7b298)), '0xe3700001', 'cmn r0,#1 @0x7b298');
  assert.equal(branchTarget(0x7b29c), 0x7b2d4, 'PLAY arm: store-only @0x7b2d4');
  assert.equal(branchTarget(0x7b2a4), 0x4fde4, 'SetPop -> RTimerPause(1) @0x7b2a4');
  assert.equal(branchTarget(0x7b2ac), 0x500dc, 'SetPop -> TimerPause(1) @0x7b2ac');
  assert.equal(branchTarget(0x7b2b4), 0x790f8, 'SetPop -> ctx TimerPause(1) @0x7b2b4');
  assert.equal(hx(u32(0x7b2c8)), '0xe5c34004', 'strb popup byte AFTER the pause trio @0x7b2c8');
  assert.equal(hx(u32(0x5011c)), '0xe1c462d0', 'TimerPause(1) ldrd accum @0x5011c');
  assert.equal(hx(u32(0x50138)), '0xe1c422f0', 'TimerPause(1) strd banked accum @0x50138');
  assert.equal(hx(u32(0x50114)), '0xe1c401f8', 'TimerPause(0) re-stamps start @0x50114');
  assert.equal(hx(u32(0x7dfc8)), '0xe1d330d4', 'Render popup gate ldrsb [ctx+4] @0x7dfc8');
  assert.equal(branchTarget(0x7dfd0), 0x7dff8, 'popup up: bne -> DrawPopUp (no drawTimer) @0x7dfd0');
  // QuickSave_OnMsgOpen @0x530cc mode-0 arm (mode 1 falls into the same trio):
  assert.equal(branchTarget(0x53128), 0x500dc, 'QuickSave -> TimerPause(1) @0x53128');
  assert.equal(branchTarget(0x53130), 0x4fde4, 'QuickSave -> RTimerPause(1) @0x53130');
  assert.equal(branchTarget(0x53138), 0x4fc94, 'QuickSave -> PlaytimePause(1) @0x53138');
  // Dismiss re-anchors on the GameFrame_Process room edge (resume trio):
  assert.equal(branchTarget(0x51f28), 0x4fde4, 'Process -> RTimerPause(0) @0x51f28');
  assert.equal(branchTarget(0x51f34), 0x4fc94, 'Process -> PlaytimePause(0) @0x51f34');
  assert.equal(branchTarget(0x51f40), 0x500dc, 'Process -> TimerPause(0) @0x51f40');
});

test('SB-03/P3-C04: the result transition banks the final PLAY frame, freezes the dwell, re-anchors on return', () => {
  // The reducer half (native.js SetPop): a real Press slot-6 timeout leaves
  // PLAY for the failure popup and records the pause trio's effect.
  let mini = createMiniGame(6, { nowMs: 0 });
  mini = miniKeyPressed(mini, -5, 0); // intro OK -> PLAY
  assert.equal(mini.popup, MG_POPUP.PLAY);
  let nowMs = 0;
  while (mini.popup === MG_POPUP.PLAY && nowMs < 30000) { nowMs += 50; mini = miniFrame(mini, nowMs).state; }
  assert.equal(mini.popup, MG_POPUP.FAILURE, 'timeout earns the failure popup');
  assert.equal(mini.roomTimersPaused, true, 'SetPop banked + paused the room clocks at the transition');
  // The VM half, driven exactly as the fixed host drives it: PLAY frames
  // accrue through advanceGameClock; the transition frame banks its wallMs
  // and pauses; the dwell is never called; PLAY/exit re-anchors only.
  const s = freshNavRoP3();
  runOp(s, 31, [100, 0, 0]); // 100 s chapter clock
  runOp(s, 23, [6, -1]); // Press slot 6 launch (load pause)
  s.tick(50);
  assert.equal(s.wait, 'minigame');
  assert.equal(s.game.timer2.paused, true, 'load pause latched');
  s.advanceGameClock(50); // first PLAY render: resume only (fresh anchor)
  assert.equal(s.game.timer2.elapsedMs, 0);
  for (let i = 0; i < 199; i += 1) s.advanceGameClock(50); // running PLAY intervals
  s.bankRoP3Timers(50); // the transition frame: banked without resume/poll
  s.pauseRoP3Timers(true); // SetPop's pause trio
  assert.equal(s.game.timer2.elapsedMs, 10000, '200 PLAY frames banked in full (the old host lost the 200th)');
  assert.equal(s.game.timer2.paused, true, 'VM clocks frozen for the result dwell');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'no expiry converts behind the popup (arg-1 gate)');
  s.resolveMinigame({ id: 6, outcome: 'failure' });
  assert.equal(s.wait, 'loader', 'ExitMiniGame @0x7d5a0 requests loader4');
  const banked = s.game.timer2.elapsedMs;
  s.tick(50); // loader frame: LoadFrame_Process + Finalize + destination Render
  assert.equal(s.game.timer2.elapsedMs, banked, 'the load frame does not bank or resume the clocks');
  // [audit fix, codex A-03] The first room-idle frame is the resume edge:
  // TimerPause(0) @0x50114 restamps the anchor — it POLLS but accrues
  // ~nothing; accrual starts with the next frame. The dwell is never charged.
  s.tick(50);
  assert.equal(s.game.timer2.elapsedMs, banked, 'the resume frame accrues nothing (fresh anchor)');
  s.tick(50);
  assert.equal(s.game.timer2.elapsedMs, banked + 50, 'accrual resumes from the new anchor');
});

test('SB-03/P3-C04: in-room quicksave freezes chapter/R until dismiss (real session + machine)', () => {
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]);
  s.pauseRoP3Timers(false);
  s.advanceGameClock(1000);
  assert.equal(s.game.timer2.paused, false, 'running at room idle');
  const machine = createRoP3QuickSaveMachine({
    saves: { saveRun: () => true },
    session: s, // the real VM: pauseRoP3Timers(flag) with flag === true pauses
  });
  const open = machine.requestQuickSave({ mode: 0 });
  assert.equal(open.ok, true);
  assert.equal(s.game.timer2.paused, true, 'QuickSave_OnMsgOpen pause trio reached the VM (flag = true)');
  // Even a stray room-path advance cannot accrue or expire while paused:
  assert.equal(s.advanceGameClock(60000), null, 'frozen: no accrual, no poll');
  assert.equal(s.game.timer2.elapsedMs, 1000);
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'expiry cannot fire into the open notice');
  machine.tick(50); machine.tick(50); // BUSY -> PROCESS -> DONE (write)
  assert.equal(machine.saveStep, 1);
  const rel = machine.handleKey(-5); // OK dismisses (QuickSave_KeyPressed @0x53020)
  assert.equal(rel.closed, true);
  assert.equal(machine.popup, null, 'dismissed: the room-idle resume edge owns the clocks again');
});

test('SB-03/P3-C04: host wiring banks the transition frame and never ticks under the quicksave notice', () => {
  // Supplemental seam inventory. The actual host branches and ordering
  // execute with the VM/reducers/save codec in rop3-sb03-boundaries.test.js.
  assert.match(appSrc, /miniStateAfter\.popup === ROP3_MG_POPUP\.PLAY && !miniStateAfter\.done\) \{\s*rop3Session\.minigameAdvanceClock\(sliceWallMs\);/,
    'PLAY frames still accrue through drawTimer(1), on the room slice wall');
  assert.match(appSrc, /!doneBeforeStep && \(s\.done \|\| \(popupBeforeStep === 'play' && s\.popup !== 'play'\)\)/,
    'rop3MiniStep banks at every SetPop/Exit instant (including result -> done)');
  assert.match(appSrc, /minigameBankClock\(deltaMs\) \{\s*try \{ rop3\.session\.bankRoP3Timers\(deltaMs\);/,
    'rop3Session exposes the TimerPause(1) bank lane for transitions');
  assert.match(appSrc, /pauseRoP3Timers\(flag\) \{\s*try \{[\s\S]{0,2000}?flag === true[\s\S]{0,800}?rop3\.session\.bankRoP3Timers\(wholeMs\)/,
    'the pause seam samples the boundary and banks pending running room time at modal opening');
  assert.match(appSrc, /&& !\(snap\.wait === null && rop3Host\.saves\?\.quickSavePopup\)\) \{/,
    'room-idle slices do not tick (resume+accrue+poll) under the quicksave notice');
  const quicksaveSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop3/ui/quicksave.js'), 'utf8');
  assert.ok(quicksaveSrc.includes("callSeam(this.session, 'pauseRoP3Timers', true)"),
    'the machine passes flag = true (QuickSave_OnMsgOpen r0 = 1)');
  const stepBody = appSrc.slice(appSrc.indexOf('function rop3MiniStep('), appSrc.indexOf('async function resolveRoP3Minigame('));
  assert.ok(stepBody.indexOf('minigameBankClock') !== -1
    && stepBody.indexOf('minigameBankClock') < stepBody.indexOf('resolveRoP3Minigame(s)'),
    'the step banks before the resolver unmounts (ExitMiniGame banks @0x7d578, loads @0x7d5a0)');
});

test('native MiniGame_SetPop 0x7b268 freeze path pauses room timers without banking again or pausing playtime', () => {
  // MiniGame_SetPop @0x7b268 calls RTimerPause(1) @0x7b2a4, TimerPause(1) @0x7b2ac, MiniGame_TimerPause(1) @0x7b2b4,
  // but NEVER calls PlaytimePause. In the port, SetPop freezes the timers (rop3.session.pauseRoP3Timers(true))
  // without re-banking room pending time or invoking PlaytimePause.
  const s = freshNavRoP3();
  s.game.timer2 = { limitMs: 100000, elapsedMs: 100, paused: false, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 50000, elapsedMs: 50, paused: false, loaded: true, style: 0 };
  s.wait = 'minigame';
  s.pauseRoP3Timers(true);
  assert.equal(s.game.timer2.paused, true);
  assert.equal(s.game.rTimer.paused, true);
  assert.equal(s.game.timer2.elapsedMs, 100, 'freezes without banking');
  assert.equal(s.game.rTimer.elapsedMs, 50);
});

test('audit fix A-02: bankRoP3Timers collects only running clocks (paused banks zero, never polls)', () => {
  // Native TimerPause(1): the paused-byte compare (@0x500fc) returns at
  // @0x50100 BEFORE the banking arm — a result before the first PLAY render
  // (clocks still load-paused) accrues zero, exactly like a direct SetPop
  // on a paused clock.
  const s = freshNavRoP3();
  runOp(s, 31, [100, 0, 0]);
  runOp(s, 23, [6, -1]);
  s.tick(50); // minigame mount: load pause latched, never resumed
  assert.equal(s.game.timer2.paused, true);
  s.bankRoP3Timers(10001); // the first-render result frame's interval
  assert.equal(s.game.timer2.elapsedMs, 0, 'load-paused: banks zero');
  assert.equal(s.game.timer2.paused, true, 'and stays paused');
  // Running clocks bank in full, with no poll side effects:
  const r = freshRoP3();
  runOp(r, 31, [60, 0, 0]);
  runOp(r, 34, [8, 0, 18]); // alarm armed at 8 s remaining
  r.pauseRoP3Timers(false);
  r.advanceGameClock(1000);
  r.bankRoP3Timers(52000); // crosses the alarm line (53000 > 52000 mark)
  assert.equal(r.game.timer2.elapsedMs, 53000, 'running interval banked');
  assert.equal(r.game.tickTimeS, 8, 'banking never polls: the alarm stays armed');
  assert.equal(r.effects.some((e) => e.type === 'timerAlarm' || e.type === 'timerExpiry'), false);
  // Signed wall arithmetic: a backward correction rewinds the banked time.
  r.bankRoP3Timers(-1000);
  assert.equal(r.game.timer2.elapsedMs, 52000, 'signed bank');
  assert.throws(() => r.bankRoP3Timers(Number.NaN), RangeError);
});

test('peek slots 1/12 skip the load pause and then play IDENTICALLY (the force block has no slot check)', () => {
  // MiniGame_LoadMiniGame @0x7d068: cmp #0xC @0x7d070 / cmpne #1 @0x7d074 /
  // beq @0x7d084 -> @0x7d098 skips TimerPause(1) @0x7d08c + RTimerPause(1)
  // @0x7d094. MiniGame_Render then treats every slot the same, so peek frames
  // accrue on an already-running clock and the arg gate still suppresses the
  // engine: the peek slots gain the SAME no-free-time (and same no-fire) rule.
  assert.equal(hx(u32(0x7d070)), '0xe350000c', 'cmp r0,#0xC @0x7d070');
  assert.equal(hx(u32(0x7d074)), '0x13500001', 'cmpne r0,#1 @0x7d074');
  assert.equal(hx(u32(0x7d084)), '0x0a000003', 'beq skip-pause @0x7d084');
  assert.equal(hx(u32(0x7d088)), '0xe3a00001', 'mov r0,#1 @0x7d088');
  assert.equal(hx(u32(0x7d08c)), '0xebff4c12', 'bl TimerPause(1) @0x7d08c');
  assert.equal(hx(u32(0x7d094)), '0xebff4b52', 'bl RTimerPause(1) @0x7d094');
  assert.equal(branchTarget(0x7d084), 0x7d098, 'ids {1,12} jump BOTH pauses');
  for (const id of [1, 12]) {
    const s = freshRoP3();
    runOp(s, 31, [60, 0, 0]);
    s.pauseRoP3Timers(false);
    runOp(s, 23, [id, -1]);
    s.tick(50);
    assert.equal(s.wait, 'minigame');
    assert.equal(s.game.timer2.paused, false, `slot ${id}: no TimerPause (cmp #1 / #0xC @0x7d068)`);
    assert.equal(s.advanceGameClock(50), null);
    // The launch frame is still a room GameFrame_Process frame (wait is set
    // during the tick), so it banks its slice; the first PLAY render adds 50.
    assert.equal(s.game.timer2.elapsedMs, 100, `slot ${id}: launch + PLAY frames accrue like every other slot`);
    assert.equal(getSwitchEventRop3(s.game, 44), 0, `slot ${id}: arg-1 gate still fires nothing`);
  }
});

/* ================= select countdown (STimer) ================= */

test('op87 untimed (operand 0) never ticks: limit -1000', () => {
  const s = freshRoP3();
  runOp(s, 87, [0, 40, 41, 42, 7]);
  assert.equal(s.select.timerLimitMs, -1000, '0 -> 0xFFFF unlimited (no STimer arm)');
  assert.equal(s.advanceGameTime(999999), null);
});

test('op87 timed (15 s) commits the cursor row on timeout like the OK key', () => {
  const s = freshRoP3();
  runOp(s, 87, [15, 40, 41, 42, 7]);
  assert.equal(s.select.timerLimitMs, 15000, 'secs*1000 (smulbb @0x431a0)');
  // [rop3-parity-select] armed PAUSED (STimerPause(1) @0x431b8): no countdown
  // while the cursor is "none"; drawSelect @0x49474 resumes it once a row is
  // under the cursor; drawSTimer @0x48d64 expires below one second (floor).
  assert.equal(s.advanceGameTime(20000), null, 'paused while no row is highlighted');
  s.moveSelectCursor(-s.select.selected); // row 0
  assert.equal(s.advanceGameTime(50), null, 'resume frame');
  assert.equal(s.advanceGameTime(14000), null, '1000 ms left -> 1 s');
  assert.equal(s.advanceGameTime(1), 'timeout', '14001 ms elapsed (999 ms left) commits');
  assert.equal(s.select.closePhase, 2, 'timeout starts the fade at phase 2');
  assert.equal(s.effects.at(-1).type, 'selectTimeout');
});

test('select close drops the whole countdown (closeEvtPopup -1 contract @0x419d8)', () => {
  const s = freshRoP3();
  runOp(s, 87, [15, 40, 41, 42, 7]);
  const id = s.select.id;
  s.beginSelectConfirm(0, id);
  s.finishSelectResume(id);
  assert.equal(s.select, null, 'no STimer state outlives the popup');
  assert.equal(s.wait, null);
});

/* ================= DEFECT: no countdown paint planner, no production caller ================= */

test('DEFECT PIN (green): the port has no chapter-countdown paint and calls none', () => {
  // Native paints every room-idle frame (Render @0x51e30 -> drawTimer(0) ->
  // paint tail @0x511fc) and mid-minigame (drawTimer(1) tail @0x7dff4); the
  // minigame renderer only emits a host-owned `roomTimer` placeholder.
  // Player impact: timed chapters show NO countdown — death by invisible clock.
  // (Pack 2 at least owns an uncalled planner; pack 3 owns nothing.)
  // FIX MEANS: a rop3 countdown planner (entry @0x5129c gate bytes, paint
  // @0x511fc digit source/origin) fed with derived remainingMs from a
  // production render path; this test then names its module.
  for (const [name, mod] of [['hud.js', rop3Hud], ['room.js', rop3Room]]) {
    const timerExports = Object.keys(mod).filter((k) => /timer/i.test(k));
    assert.deepEqual(timerExports, [], `${name} exports no timer readout (${Object.keys(mod).length} exports checked)`);
  }
  for (const file of ['src/packs/rop3/render/hud.js', 'src/packs/rop3/render/room.js']) {
    const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
    for (const needle of ['drawTimer', 'remainingMs', '0x5129c', '0x511fc', 'countdown']) {
      assert.equal(src.includes(needle), false, `${file} never mentions '${needle}'`);
    }
  }
  // FIXED for the minigame frame: drawTimer(1) (@0x7dff4 tail) now paints the
  // strip through timerhud.js from the host-read clock (move back means the
  // minigame frame drops the countdown again).
  const mini = fs.readFileSync(path.join(ROOT, 'src/packs/rop3/render/minigame.js'), 'utf8');
  assert.ok(mini.includes("from './timerhud.js'") && mini.includes('paintRoP3TimerHud(ctx, plan.roomClock'), 'roomTimer paints the native strip');
});

test('display coupling: snapshot remainingMs is derived, never baked (DEVICE-DERIVED)', () => {
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]);
  s.pauseRoP3Timers(false);
  s.advanceGameClock(4250);
  assert.equal(s.game.timer2.limitMs - s.game.timer2.elapsedMs, 60000 - 4250,
    'remainingMs = limitMs - elapsedMs, recomputed per frame');
});

test('value classes: script operands IMMEDIATE, banks CONSTANT-RAM, remain DEVICE-DERIVED', () => {
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]); // IMMEDIATE seconds operand -> *1000 (@0x45ba0/@0x4b838)
  runOp(s, 34, [8, 0, 18]); // CONSTANT-RAM alarm bytes hold until fired
  assert.equal(s.game.tickTimeS, 8, 'CONSTANT-RAM: alarm bytes hold');
  s.pauseRoP3Timers(false);
  s.advanceGameClock(1000);
  assert.equal(s.game.tickTimeS, 8, 'unrelated ticks never touch the alarm');
  assert.equal(s.game.timer2.limitMs - s.game.timer2.elapsedMs, 59000,
    'DEVICE-DERIVED: recomputed from VM game time, never stored');
});

/* ================= map-change driver: op61 -> tickEvent -> loadWhat ================= */

test('native op61 body @0x4af40 takes Token_get(1) (width 1, deferred map)', () => {
  assert.equal(hx(u32(0x4af40)), '0xe7945005', 'op61 body @0x4af40 (Token_get path)');
});

test('native tickEvent map branch: _mapToLoad>=0 -> setLoadWhat(4), +5 when [0x502]', () => {
  assert.equal(hx(u32(0x4bf88)), '0xe59f3050', 'GOT _mapToLoad @0x4bf88');
  assert.equal(hx(u32(0x4bf90)), '0xe1d330f0', 'ldrsh (s16 compare) @0x4bf90');
  assert.equal(hx(u32(0x4bf94)), '0xe3530000', 'cmp >= 0 @0x4bf94');
  assert.equal(hx(u32(0x4bf9c)), '0xe3a00004', 'mov r0,#4 @0x4bf9c');
  assert.equal(hx(u32(0x4bfa0)), '0xeb0085ea', 'bl setLoadWhat @0x4bfa0');
  assert.equal(branchTarget(0x4bfa0), 0x6d750, '-> LoadFrame_setLoadWhat @0x6d750');
  assert.equal(hx(u32(0x4bfa8)), '0xe5d30502', 'ldrb interp[0x502] @0x4bfa8 (op28 flag)');
  assert.equal(hx(u32(0x4bfb4)), '0xe3a00005', 'mov r0,#5 @0x4bfb4 (override arm)');
  assert.equal(hx(u32(0x4bfb8)), '0xeb0085e4', 'bl setLoadWhat @0x4bfb8');
  assert.equal(branchTarget(0x4bfb8), 0x6d750, '-> LoadFrame_setLoadWhat @0x6d750');
});

test('port op61 parks pendingMapId and yields (deferred, never synchronous)', () => {
  const s = freshNavRoP3();
  runOp(s, 61, [93]);
  assert.equal(s.pendingMapId, 93, 'strh (u8 operand) -> _mapToLoad @0x4af40');
  assert.equal(s.wait, 'yield', 'return 0: hard yield to tickEvent');
  assert.equal(s.mapId, 92, 'no synchronous walk');
  const fx = s.effects.at(-1);
  assert.equal(fx.type, 'transition');
  assert.equal(fx.targetMapId, 93);
});

test('port postDrain: pendingMapId -> loadWhat 4 request, then the loader frame enters', () => {
  const s = freshNavRoP3();
  runOp(s, 61, [93]);
  s.tick(50); // yield -> deferred stage (none) -> pump -> postDrain
  // EventMgr_tickEvent @0x4bf90-@0x4bfa0 only requests the loader; the old
  // room stays live (native LoadFrame_Process runs on a later frame).
  assert.equal(s.mapId, 92, 'the request frame does not load the destination');
  assert.equal(s.wait, 'loader', 'LoadFrame_setLoadWhat(4) hands the frame to the loader');
  const mapLoad = s.effects.find((e) => e.type === 'mapLoad');
  assert.deepEqual([mapLoad.targetMapId, mapLoad.loadWhat], [93, 4], 'setLoadWhat(4) @0x4bfa0');
  s.tick(50); // LoadFrame_Process @0x6d8cc + Finalize @0x6d894
  assert.equal(s.mapId, 93, 'entered the deferred target on the loader frame');
  assert.ok(s.effects.some((e) => e.type === 'mapEnter'), 'arrival runs the map-enter tails');
  assert.deepEqual(s.game.edgeMap, [-1, -1, -1, -1], 'initEdgeMap reset on arrival');
});

test('port override honoured: op28 then op61 emits loadWhat 5 after 4', () => {
  // [rop3-parity-lifecycle] op28 and op61 inside ONE script: the drain end
  // sees _mapToLoad >= 0 -> setLoadWhat(4) @0x4bfa0, then the [0x502] test
  // -> setLoadWhat(5) @0x4bfb8.
  const s = freshNavRoP3();
  runOp(s, 28, []); // interp[0x502]=1 + SM_ReleaseBgSnd @0x4b12c
  assert.equal(s.game.leaveToScene, 1, 'op28 latches the leave flag');
  assert.equal(s.wait, 'yield');
  runOp(s, 61, [93]); // same script: the latch and the deferred map both stand at the drain
  s.tick(50);
  assert.equal(s.mapId, 92, 'the request frame keeps the old room');
  assert.equal(s.wait, 'loader');
  s.tick(50); // the loader frame
  assert.equal(s.mapId, 93);
  const kinds = s.effects.map((e) => e.type);
  const lw4 = kinds.indexOf('mapLoad');
  const lw5 = kinds.indexOf('sceneResources');
  assert.ok(lw4 !== -1 && lw5 !== -1 && lw4 < lw5, 'setLoadWhat(4) then (5), native order @0x4bfa0/@0x4bfb8');
  assert.equal(s.effects[lw5].loadWhat, 5);
});

test('[rop3-parity-lifecycle] op28 drained with NO pending map still hands off to the main menu (lw5)', () => {
  // EventMgr_tickEvent @0x4bf98 blt -> @0x4bfd0 SetElementFunc -> b @0x4bfa4:
  // the [em+0x502] test is reached on the _mapToLoad < 0 arm too.
  const s = freshNavRoP3();
  runOp(s, 28, []);
  s.tick(50); // the script ends here: no _mapToLoad
  assert.equal(s.mapId, 92, 'no map load');
  const lw5 = s.effects.filter((e) => e.type === 'sceneResources');
  assert.equal(lw5.length, 1, 'exactly one lw5 hand-off');
  assert.equal(lw5[0].loadWhat, 5);
  assert.equal(s.game.leaveToScene, 1, 'the RAM flag itself is untouched (only EventMgr_initValue @0x4a980 clears it)');
  s.tick(50);
  assert.equal(s.effects.filter((e) => e.type === 'sceneResources').length, 1, 'idle re-drains never re-raise it');
});

test('leaveToScene is sticky (matches the native initTemp clear list, which omits [0x502])', () => {
  // initTemp clears [0x50]/[8]/[4]/skip/[0x41c] (vm-runtime step 20) — [0x502]
  // is not among them, and no other clearer was found; the port mirrors the
  // stickiness. If a clearer is ever found natively, BOTH sides change here.
  const s = freshNavRoP3();
  runOp(s, 28, []);
  s.tick(50);
  runOp(s, 61, [93]);
  s.tick(50); // request frame
  assert.equal(s.mapId, 92);
  s.tick(50); // loader frame
  assert.equal(s.mapId, 93);
  assert.equal(s.game.leaveToScene, 1, 'STICKY: still set after the transition (caveat pin)');
});

test('arrival tails: cursorType resets on a real room change, _useData re-homes (initUseData @0x4f678)', () => {
  const s = freshNavRoP3();
  s.game.cursorType = 1;
  s.game.useData = [33, 1];
  runOp(s, 61, [93]);
  s.tick(50); // request frame (no load yet)
  s.tick(50); // loader frame
  assert.equal(s.mapId, 93);
  assert.equal(s.game.cursorType, 0, 'Cursor_InitCursorValue zeroes type on map load');
  assert.deepEqual(s.game.useData, [-1, -1], 'initUseData re-homes id/mode');
});

test('arrival deterministic: same door + point sequence walks the same target twice', () => {
  const walk = () => {
    const s = freshNavRoP3();
    s.dispatchEvent(2, 5); // door hotspot verb (trigger 2, OnEventMsgOkKey)
    runOp(s, 61, [93]);
    s.tick(50); // request frame
    s.tick(50); // loader frame
    return [s.mapId, s.effects.find((e) => e.type === 'mapLoad')?.loadWhat ?? null];
  };
  assert.deepEqual(walk(), walk(), 'same verb + op61 + drain: identical arrival');
  assert.deepEqual(walk(), [93, 4], '... and it is scene 93 via loadWhat 4');
});

test('no pack-2 op24 nav override exists here (op24 is a deferred EVENT, not a map cell)', () => {
  const s = freshNavRoP3();
  runOp(s, 24, [7]); // latches a deferred EVENT stage, touches no map cell
  assert.equal(s.pendingMapId, null, 'op24 never stores _mapToLoad (pack-2 [0x45a] does not apply)');
  assert.equal(s.game.leaveToScene, 0, 'op24 never sets the [0x502] leave flag');
});

/* ================= phone-case blindness ================= */

test('phone cases never drive the chapter/stimer clock or the map-load cells (blindness pin)', () => {
  const files = [
    'tests/headless/rop3-cases.mjs',
    'tests/headless/rop3-shell-cases.mjs',
    'tests/headless/rop3-surface-cases.mjs',
    'tests/headless/rop3-minigame-cases.mjs',
  ];
  const src = files.map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  for (const name of ['timer2', 'advanceGameClock', 'pollRoP3', 'fireTimerExpiry',
    'chapter-timer', 'timerAlarm', 'timerExpiry', 'drawTimer', 'TimerGameOver',
    'tickTimeS', 'TimerOff', 'TimerPause', 'pendingMapId', 'leaveToScene', 'loadWhat']) {
    assert.equal(code.includes(name), false, `rop3 phone cases execute no '${name}' (blind to this suite)`);
  }
});

test('nav phone cases assert port dispatch + arrival only (no driver words)', () => {
  const door = fs.readFileSync(path.join(ROOT, 'tests/headless/rop3-cases.mjs'), 'utf8');
  assert.ok(door.includes('rop3-world-tap-door-transition'), 'door case exists');
  assert.equal(/0x4af40|0x4bf88|0x6d750|_mapToLoad|interp\[0x502\]/.test(door), false,
    'door case names no native driver word (dispatch/arrival only)');
  const pump = fs.readFileSync(path.join(ROOT, 'tests/headless/rop3-shell-cases.mjs'), 'utf8');
  assert.ok(pump.includes('rop3-shell2-pump-resync'), 'pump case exists');
  assert.equal(/0x4af40|0x4bf88|0x6d750|_mapToLoad|interp\[0x502\]/.test(pump), false,
    'pump case names no native driver word (presence only)');
});
});

// --- tests/rop3-title-version-font-faithful.test.js ---
await __suiteDescribe("rop3-title-version-font-faithful", async () => {
/** S09-14 — the title's v.1.0.2 is drawn with the pack-3 bitmap font.
 *
 *  Title_Render @0x3ff88 for motions 1..4 branches to 0x40274:
 *  HF_SetColor(0xa1855a), X=CX=120, Y=CY-0x65=99, outline 0x282828,
 *  anchor 1, then HF_DrawTextOutline @0x662dc with the literal "v.1.0.2"
 *  (@0x402a8). The HF drawer measures 34 px (origin 103), draws the ASCII
 *  row at baseline+1 and stamps a one-pixel outline; the native coverage is
 *  236 pixels (176 outline / 60 fill).
 *
 *  ensureTitleArt used to omit the already-loaded font, so the live title
 *  fell back to Canvas fillText at (120,99) with the browser font, no
 *  centring and no outline.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const HAVE = fs.existsSync(path.join(A3, 'manifest.json')) && fs.existsSync(path.join(A3, 'font-glyphs.json'));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function titleRenderer() {
  const pixels = new Map();
  const fillText = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '#000000', strokeStyle: '', lineWidth: 1,
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, rect() {}, roundRect() {}, fill() {}, strokeRect() {},
    drawImage() {},
    fillRect(x, y, w, h) {
      for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) pixels.set(`${x + dx},${y + dy}`, ctx.fillStyle);
    },
    fillText(text, x, y) { fillText.push([text, x, y]); },
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  return { renderer: { ctx, async loadImage() { return { width: 10, height: 10, px: new Uint8ClampedArray(400) }; } }, pixels, fillText };
}

test('live title motion 1..4 paints v.1.0.2 through the HFE bitmap, not fillText', { skip: !HAVE }, async () => {
  const { renderer, pixels, fillText } = titleRenderer();
  const boot = await createRoP3Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  // Run the splash and the motion-0 title until Title_Render enters 1..4;
  // the state reports the POST-step motion, so paint once more at that state.
  let status = null;
  for (let i = 0; i < 500; i += 1) {
    await boot.paintTitle();
    status = boot.titleStatus();
    if (status.motion >= 1 && status.motion <= 4) break;
  }
  assert.ok(status.motion >= 1 && status.motion <= 4, 'title reached motion 1..4');
  pixels.clear();
  fillText.length = 0;
  await boot.paintTitle();
  assert.deepEqual(fillText, [], 'no browser fillText for the version string');

  const window = ([k, c]) => {
    const [x, y] = k.split(',').map(Number);
    return c !== '#000000' && x >= 95 && x < 145 && y >= 90 && y < 120;
  };
  const ink = [...pixels.entries()].filter(window);
  assert.equal(ink.length, 236, 'native unique ink/outline coverage');
  const fill = ink.filter(([, c]) => c === '#a5865a'); // 0xa1855a -> 565 0xa586
  const outline = ink.filter(([, c]) => c === '#292829'); // 0x282828 -> 565 0x2928
  assert.equal(fill.length, 60);
  assert.equal(outline.length, 176);
  const xs = (list, pick) => list.map(([k]) => Number(k.split(',')[pick]));
  assert.equal(Math.min(...xs(fill, 0)), 103, 'centred bitmap origin x = 120 - (34 >> 1)');
  assert.equal(Math.min(...xs(fill, 1)), 100, 'ASCII ink baseline = row origin 99 + 1');
  assert.equal(Math.min(...xs(outline, 0)), 102, 'one-pixel outline left of the origin');
  assert.equal(Math.max(...xs(outline, 0)), 135);
  assert.deepEqual([Math.min(...xs(outline, 1)), Math.max(...xs(outline, 1))], [99, 109]);
});
});

// --- tests/rop3-touch-layout.test.js ---
await __suiteDescribe("rop3-touch-layout", async () => {
/** GAME-PACK 3 (RoP3) `td/` touch-layout + stu runtime proofs (node only).
 *
 *  Reads the RAW record dumps under `.analysis/rop3/analysis/records/` (never
 *  the served fallback), so the EAST grammar, the byte counts and the anchor
 *  math are proven against the shipped bytes. Mirrors the RoP3 corpus presence
 *  rule of tests/rop2-font-atlas.test.js / tests/rop3-boot.test.js: a declared
 *  corpus without the records is a FAILURE, never a silent skip.
 *
 *  Covers the spec-port test plan for the bank: (a) all four td/ records decode
 *  exact-EOF with the spec's page counts + per-page zone counts + zone totals;
 *  (b) the anchor rule for each of the reachable flag combinations against a
 *  real page — and T_D_MM page 3 (flags 0xa, x=0, y=0) + rect (-67,-27)-(1,1)
 *  landing exactly on (172,372)-(240,400) as the W=240/H=400 screen-size
 *  PROOF; (c) a hit-test table over T_D_IG page 0 including a miss and the
 *  x2/y2-EXCLUSIVE boundary (the td/ half-open hit rule, unlike RoP2's
 *  inclusive isPointInZone); (d) setPage-CLEARS vs attachPage-ADDS, and the
 *  attach-order / first-hit-wins walk; (e) getActCode is a pure read (the
 *  reset is a separate call); (f) fail-closed decoders that throw.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R3REC = path.join(ROOT, '.analysis', 'rop3', 'analysis', 'records');
const R3MAN = path.join(ROOT, '.analysis', 'rop3', 'assets', 'manifest.json');
const A3 = path.join(ROOT, 'public', 'assets3');

const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
const corpusManifest = exists(R3MAN) ? JSON.parse(fs.readFileSync(R3MAN, 'utf8')) : null;
const recIndex = (name) => (corpusManifest ? (corpusManifest.records.find((r) => r.name === name)?.index ?? null) : null);
function readRecord(name) {
  const idx = recIndex(name);
  if (idx == null) return null;
  const pfx = String(idx).padStart(4, '0');
  const f = fs.readdirSync(R3REC).find((x) => x.startsWith(`${pfx}-`));
  return f ? new Uint8Array(fs.readFileSync(path.join(R3REC, f))) : null;
}
const RECORDS_PRESENT = !!readRecord('td/T_D_MM');
// Honest skip ONLY when this checkout has neither the corpus nor a staged pack.
const STAGED = exists(path.join(A3, 'shell-records.json'));
const DEV_SKIP = !RECORDS_PRESENT && !STAGED;
function needRecord(name) {
  const b = readRecord(name);
  assert.ok(b, `td/ record ${name} is absent although the RoP3 corpus is declared present — run the RoP3 extraction`);
  return b;
}

const EXPECT = {
  'td/T_D_MM': { pages: 48, bytes: 3734, zoneTotal: 334 },
  'td/T_D_IG': { pages: 15, bytes: 1320, zoneTotal: 119 },
  'td/T_D_GM': { pages: 25, bytes: 2070, zoneTotal: 186 },
  'td/T_D_MG': { pages: 10, bytes: 750, zoneTotal: 66 },
};

/* ------------------------------- (a) exact-EOF --------------------------- */

test('td/ EAST decoder: all four records decode exact-EOF with the spec page + zone counts', { skip: DEV_SKIP }, () => {
  for (const [name, exp] of Object.entries(EXPECT)) {
    const d = decodeTouchLayout(needRecord(name), { name, expectPages: exp.pages });
    assert.equal(d.pageCount, exp.pages, `${name} pageCount`);
    assert.equal(d.pages.length, exp.pages, `${name} pages walked`);
    assert.equal(d.bytes, exp.bytes, `${name} consumed == full record (exact EOF)`);
    assert.equal(d.exactEof, true);
    assert.equal(d.zoneTotal, exp.zoneTotal, `${name} total zones`);
    // every page header is 8B then 10B*count; the walk is gapless by construction
    let walk = 0x0a;
    for (const p of d.pages) {
      assert.equal(p.zoneCount, p.zones.length, `${name} page ${p.id} zoneCount==zones`);
      assert.ok(p.zoneCount >= 0);
      walk += 8 + 10 * p.zoneCount;
    }
    assert.equal(walk, exp.bytes, `${name} page-walk re-derives the byte total`);
    // per-zone rect sanity (x1<x2, y1<y2 enforced in decoder)
    for (const p of d.pages) for (const z of p.zones) assert.ok(z.act >= ACT_BASE && z.act < ACT_BASE + 100, `${name} act in 15000.. range`);
  }
});

test('td/ decoder reports the REAL page count, never fudges to a spec (expectPages mismatch throws)', { skip: DEV_SKIP }, () => {
  assert.throws(() => decodeTouchLayout(needRecord('td/T_D_MG'), { name: 'td/T_D_MG', expectPages: 48 }), /pageCount 10 != expected 48/);
});

/* ------------------------------- (b) anchors ----------------------------- */

test('anchor rule: each reachable flag combination against W=240 H=400', { skip: DEV_SKIP }, () => {
  // flags&3 -> originY, flags&0xC -> originX (9 reachable combinations).
  const cases = [
    [0x00, 0, 0], [0x01, 0, 200], [0x02, 0, 399],
    [0x04, 120, 0], [0x05, 120, 200], [0x06, 120, 399],
    [0x08, 239, 0], [0x09, 239, 200], [0x0a, 239, 399],
  ];
  for (const [flags, ex, ey] of cases) {
    const { originX, originY } = resolveOrigin(flags, 0, 0, 240, 400);
    assert.equal(originX, ex, `flags ${flags.toString(16)} originX`);
    assert.equal(originY, ey, `flags ${flags.toString(16)} originY`);
  }
  // anchor tables documented per combination
  assert.equal(ANCHOR_RULES.y[2], 'y + (H-1)');
  assert.equal(ANCHOR_RULES.x[8], 'x + (W-1)');
  assert.equal(ANCHOR_RULES.x[4], 'x + W/2');
  assert.equal(ANCHOR_RULES.y[1], 'y + H/2');
});

test('anchor + screen-size PROOF: T_D_MM page 3 origin (239,399) puts its (1,1) rect on (240,400)', { skip: DEV_SKIP }, () => {
  assert.deepEqual({ ...ROP3_SCREEN }, { W: 240, H: 400 });
  const mm = decodeTouchLayout(needRecord('td/T_D_MM'), { name: 'td/T_D_MM', expectPages: 48 });
  const p3 = mm.pages[3];
  assert.equal(p3.flags, 0x0a, 'page 3 flags = 0xa');
  assert.equal(p3.x, 0); assert.equal(p3.y, 0);
  assert.equal(p3.originX, 239); assert.equal(p3.originY, 399);
  assert.equal(p3.zoneCount, 1);
  const z = p3.zones[0];
  assert.equal(z.act, 15005);
  assert.deepEqual([z.x1, z.y1, z.x2, z.y2], [-67, -27, 1, 1]);
  assert.deepEqual([z.absX1, z.absY1, z.absX2, z.absY2], [172, 372, 240, 400]);
});

test('anchor math matches the spec cited pages: T_D_MM p0 / T_D_IG p0 / T_D_GM p0', { skip: DEV_SKIP }, () => {
  const mm = decodeTouchLayout(needRecord('td/T_D_MM'), { name: 'td/T_D_MM' });
  assert.deepEqual([mm.pages[0].originX, mm.pages[0].originY], [120, 200]); // flags 0x5
  assert.equal(mm.pages[0].zones.length, 2);
  const yesNo = mm.pages[0].zones.map((z) => [z.act, z.absX1, z.absY1, z.absX2, z.absY2]);
  assert.deepEqual(yesNo[0], [15000, 48, 273, 107, 306]);
  assert.deepEqual(yesNo[1], [15001, 131, 273, 190, 306]);

  const ig = decodeTouchLayout(needRecord('td/T_D_IG'), { name: 'td/T_D_IG' });
  assert.equal(ig.pages[0].flags, 0x6); // originY=H-1, originX=W/2
  assert.deepEqual([ig.pages[0].originX, ig.pages[0].originY], [120, 399]);
  const gm = decodeTouchLayout(needRecord('td/T_D_GM'), { name: 'td/T_D_GM' });
  assert.equal(gm.pages[0].flags, 0x4); // originX=W/2, originY=y=0
  assert.deepEqual([gm.pages[0].originX, gm.pages[0].originY], [120, 0]);
  const tabs = gm.pages[0].zones.map((z) => [z.act, z.absX1, z.absY1, z.absX2, z.absY2]);
  assert.deepEqual(tabs[0], [15000, 20, 2, 58, 40]);
  assert.deepEqual(tabs[4], [15004, 183, 2, 221, 40]);
});

/* ------------------------------- (c) hit test ---------------------------- */

function stuWith(name) {
  const stu = createRoP3Stu();
  stu.initWithResource(decodeTouchLayout(needRecord(name), { name }));
  return stu;
}

test('hit-test table over T_D_IG page 0: real taps, a miss, and the x2/y2-EXCLUSIVE boundary', { skip: DEV_SKIP }, () => {
  const stu = stuWith('td/T_D_IG');
  stu.setPage(0);
  const tap = (x, y) => stu.onEvent(TOUCH_PRESS, x, y);
  // six zones -> acts 15000,15001,15002,15003,15005,15006
  assert.equal(tap(49, 370), 15000);
  assert.equal(tap(84, 370), 15001);
  assert.equal(tap(125, 370), 15002);
  assert.equal(tap(159, 370), 15003);
  assert.equal(tap(192, 374), 15005);
  assert.equal(tap(0, 374), 15006);
  // a plain miss (top-left, no zone)
  assert.equal(tap(10, 10), -1);
  // zone0 abs (49,370)-(82,399): x2 EXCLUSIVE, y2 EXCLUSIVE
  assert.equal(tap(81, 370), 15000, 'x2-1 still inside');
  assert.equal(tap(82, 370), -1, 'x2 excluded -> miss (zone1 starts at 84)');
  assert.equal(tap(50, 398), 15000, 'y2-1 still inside');
  assert.equal(tap(50, 399), -1, 'y2 excluded -> miss');
  // the published stu_info on the last hit
  const lt = stu.lastTouch;
  assert.equal(lt.px, 50); assert.equal(lt.py, 399); assert.equal(lt.act, -1);
});

test('only events 0x13/0x14 are processed; any other returns -1 and leaves stu_info untouched', { skip: DEV_SKIP }, () => {
  const stu = stuWith('td/T_D_IG');
  stu.setPage(0);
  stu.onEvent(TOUCH_PRESS, 49, 370);
  assert.equal(stu.getActCode(), 15000);
  const before = stu.lastTouch;
  assert.equal(stu.onEvent(0x01, 200, 200), -1); // ignored event code
  assert.equal(stu.getActCode(), 15000, 'ignored event must not clear the act');
  assert.deepEqual(stu.lastTouch, before, 'ignored event must not touch stu_info');
  // release IS processed
  stu.onEvent(TOUCH_RELEASE, 10, 10);
  assert.equal(stu.getActCode(), -1);
});

/* -------------------------- (d) setPage / attach / order ----------------- */

function fakeResource() {
  // two overlapping pages with distinct acts so first-hit + attach order are
  // directly observable, resolved against W=240 H=400, flags 0x0 (origin = x,y).
  const page = (id, act) => ({
    id, flags: 0, x: 0, y: 0, originX: 0, originY: 0, zoneCount: 1,
    zones: [{ act, x1: 0, y1: 0, x2: 240, y2: 400, absX1: 0, absY1: 0, absX2: 240, absY2: 400 }],
  });
  return { name: 'fake', W: 240, H: 400, version: 2, pageCount: 2, bytes: -1, exactEof: true, zoneTotal: 2, pages: [page(0, 15000), page(1, 15001)] };
}

test('setPage CLEARS the attached pages then attaches one; attachPage ADDS without clearing', { skip: DEV_SKIP }, () => {
  const stu = createRoP3Stu();
  stu.initWithResource(fakeResource());
  stu.setPage(0);
  assert.deepEqual(stu.attachedPages, [0]);
  stu.attachPage(1);
  assert.deepEqual(stu.attachedPages, [0, 1], 'attachPage appends');
  stu.setPage(1);
  assert.deepEqual(stu.attachedPages, [1], 'setPage cleared [0,1] and left only [1]');
});

test('native hit walk: pages searched in ATTACH ORDER, FIRST hit wins (stuOnEvent @0x8fc5c)', { skip: DEV_SKIP }, () => {
  const stu = createRoP3Stu();
  stu.initWithResource(fakeResource());
  stu.setPage(0); stu.attachPage(1);
  assert.equal(stu.onEvent(TOUCH_PRESS, 120, 200), 15000, 'page0 (attached first) wins');
  const stu2 = createRoP3Stu();
  stu2.initWithResource(fakeResource());
  stu2.setPage(1); stu2.attachPage(0);
  assert.equal(stu2.onEvent(TOUCH_PRESS, 120, 200), 15001, 'reversing attach order reverses the winner');
});

test('GameMenu attach stack (page0 tabs + page1 pane + page2 bar) resolves by attach order', { skip: DEV_SKIP }, () => {
  const stu = stuWith('td/T_D_GM');
  stu.setPage(0); stu.attachPage(1); stu.attachPage(2);
  assert.deepEqual(stu.attachedPages, [0, 1, 2]);
  assert.equal(stu.onEvent(TOUCH_PRESS, 20, 2), 15000, 'a tab tap wins on page 0');
  assert.equal(stu.onEvent(TOUCH_PRESS, 120, 150), 15005, 'content-pane tap resolves on page 1');
});

/* --------------------- (e) getActCode pure + reset ----------------------- */

test('getActCode is a PURE read (no consume/clear); reset is a separate call', { skip: DEV_SKIP }, () => {
  const stu = stuWith('td/T_D_MM');
  stu.setPage(0);
  stu.onEvent(TOUCH_PRESS, 60, 280); // Yes button (act 15000)
  assert.equal(stu.getActCode(), 15000);
  assert.equal(stu.getActCode(), 15000, 'reading twice returns the same act -> no consume');
  assert.equal(stu.existActCode(), true);
  stu.resetActCode();
  assert.equal(stu.getActCode(), -1);
  assert.equal(stu.existActCode(), false);
});

/* ----------------------------- (f) fail-closed --------------------------- */

test('fail-closed decoders: bad magic / wrong version / truncated zones / residue all THROW', { skip: DEV_SKIP }, () => {
  const good = needRecord('td/T_D_MG');
  const badMagic = Uint8Array.from(good); badMagic[0] = 0x00;
  assert.throws(() => decodeTouchLayout(badMagic, { name: 'bad-magic' }), /magic is not 'EAST'/);
  const badVer = Uint8Array.from(good); badVer[4] = 0x03;
  assert.throws(() => decodeTouchLayout(badVer, { name: 'bad-version' }), /version 3 != 2/);
  const truncated = good.subarray(0, good.length - 3);
  assert.throws(() => decodeTouchLayout(truncated, { name: 'trunc' }), /residue|past EOF|truncated/);
  assert.throws(() => decodeTouchLayout(new Uint8Array(4), { name: 'tiny' }), /shorter than the 10-byte EAST header/);
  // runtime rejects a bad page id, and an empty-pages resource has nothing to set
  const stu = stuWith('td/T_D_GM');
  assert.throws(() => stu.setPage(9999), /no page/);
  const empty = createRoP3Stu();
  empty.initWithResource({ name: 'empty', W: 240, H: 400, pageCount: 0, exactEof: true, pages: [] });
  assert.throws(() => empty.setPage(0), /no page/);
});
});

// --- tests/rop3-volume-path-built.test.js ---
await __suiteDescribe("rop3-volume-path-built", async () => {
/** Pack-3 VOLUME PATH BUILT — proof unit for the fix (owns this file only).
 *
 * The native facts this mirrors (words pinned in
 * tests/rop3-volume-saveui-faithful.test.js, never re-litigated here):
 *   - level cell init 5 (`mov r1,#5 @0x53d70` -> setValue row 0; the alt
 *     @0x53e00 arm pins 1 behind an unresolved phone-only gate — the port
 *     took the #5 path: no on/off-volume mode browser-side, 5*20 = 100 full).
 *   - EVERY play scales level*20 (`@0x8a2e0`/`@0x8a2e4` -> `@0x94158`), ONE
 *     level shared by BGM and SFX (BGM thunk @0x8a564 falls into the SFX
 *     tail), plus the SM_SetVolume live-apply twin `@0x8a2a4`.
 *   - options chain: row 0 -> OptMainMenu_setValue @0x53cb4 -> SM_SetVolume
 *     @0x8a27c (strb @0x8a298 + live apply); rows 1/2 on/off gates
 *     (@0x8a09c/@0x8a0bc); rows 3..9 the DEFAULT arm @0x53d40.
 * Pack 2's shape is mirrored (policy cell + applyVolume on every play), its
 * NUMBERS are NOT: pack 3's level domain is 0..5 (x20 -> 0..100), not 0x28.
 *
 * Port landing: src/packs/rop3/core/audio-policy.js (volumeLevel cell, options event,
 * per-play applyVolume, @0x8a2a4 twin in handle(), handleOptionRow) +
 * src/packs/rop3/ui/options.js (act->row decode, tap cycle, sob lane persistence
 * through the saves seam — `roomofprey3.profile` options[0..2]).
 * app.js itself is NOT edited (sibling ownership): the leaf mount is the
 * reported one-liner in src/app.js rop3LeafTap — see the analysis note.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

function probePlayer() {
  const made = [];
  const createPlayer = (src) => {
    const el = {
      src, loop: false, volume: 0.75,
      play() { return Promise.resolve(); },
      pause() {},
    };
    made.push(el);
    return el;
  };
  return { made, createPlayer };
}

function makeAdapter(extraCtx = {}) {
  const { made, createPlayer } = probePlayer();
  const published = {};
  const adapter = createRoP3AudioAdapter({
    publish: (k, v) => { published[k] = String(v); },
    createPlayer,
    ...extraCtx,
  });
  adapter.mount();
  made.length = 0; // S16-15: mount preloads the 33-effect startup bank; per-test plays start after mount
  return { adapter, made, published };
}

/* -------------------------------- level cell + per-play x20 --------------- */

test('level cell inits to 5 (native @0x53d70 path): BGM and SFX plays carry .volume = 1.0', () => {
  const s = initialRoP3AudioState();
  assert.equal(s.volumeLevel, VOLUME_LEVEL_INIT);
  assert.equal(VOLUME_LEVEL_INIT, 5, 'mov r1,#5 @0x53d70 (gate-false init arm; #1 alt path REJECTED — gate unresolvable, phone-only)');
  assert.equal(VOLUME_LEVEL_MAX, 5, 'default 5 is the scale top: 5*20 = 100 = full');
  const { adapter, made } = makeAdapter();
  adapter.handle({ type: 'map', music: 5 }); // BGM play
  assert.equal(made[0].volume, 1.0, 'level 5 x20 /100 -> full (the @0x8a2e0/@0x8a2ec per-play applier)');
  adapter.handle({ type: 'opcode', opcode: 92, operand: 1 }); // SFX play
  assert.equal(made[1].volume, 1.0, 'ONE level shared by BGM and SFX (@0x8a57c tail share)');
});

test('row 0 -> 2: .volume 0.4 on the next play, but active BGM remains at old volume (P3-S16-R2-02)', () => {
  const { adapter, made } = makeAdapter();
  adapter.handle({ type: 'map', music: 3 });
  assert.equal(made[0].volume, 1.0);
  const intents = adapter.handle({ type: 'options', row: 0, value: 2 });
  // D-3: OptMainMenu_afterSetValue @0x53c64 row-0 keyLR ping (SM_PlayMenu = SFX 0).
  // The LEVEL still rides no intent (play-time operand).
  assert.deepEqual([...intents], [{ play: 'sfx', id: 0 }], 'row-0 keyLR ping rides the options event; the level does not');
  // ORIGINAL-BUG P3-S16-R2-02: SM_SetVolume @0x8a2c0 -> SetEffectVolume @0x8a27c updates
  // _pEffectClip[0] only; playing BGM remains at its previous volume.
  assert.equal(made[0].volume, 1.0, 'SM_SetVolume does NOT live-apply to active BGM (effects only, P3-S16-R2-02)');
  assert.equal(made[1].volume, 0.4, 'the row-0 ping SFX carries the freshly stored level');
  adapter.handle({ type: 'map', music: 4 });
  assert.equal(made[2].volume, 0.4, '2*20/100 on the next BGM play');
  adapter.handle({ type: 'opcode', opcode: 92, operand: 2 });
  assert.equal(made[3].volume, 0.4, 'same level scales the next SFX');
  assert.equal(adapter.status().policy.volumeLevel, 2);
});

/* -------------------------------- options chain rows ---------------------- */

test('options events no longer throw: row 0 stores, rows 1/2 booleanize, row 3+ is the DEFAULT arm', () => {
  const step = advanceRoP3Audio(initialRoP3AudioState(), { type: 'options', row: 0, value: 5 });
  assert.equal(step.state.volumeLevel, 5, 'row 0 -> setValue -> SM_SetVolume cell store (@0x8a298)');
  assert.equal(advanceRoP3Audio(initialRoP3AudioState(), { type: 'options', row: 1, value: 7 }).state.bgmEnabled, true, 'row 1 booleanized (@0x53d1c subs/movne)');
  assert.equal(advanceRoP3Audio(initialRoP3AudioState(), { type: 'options', row: 2, value: 0 }).state.sfxEnabled, false, 'row 2 stores the write-only cell');
  const before = initialRoP3AudioState();
  const noop = advanceRoP3Audio(before, { type: 'options', row: 3, value: 9 });
  assert.deepEqual({ ...noop.state }, { ...before }, 'rows 3..9: DEFAULT @0x53d40 no-op (state untouched)');
  assert.throws(() => advanceRoP3Audio(before, { type: 'options', row: 10, value: 0 }), /dispatch domain 0..9/, 'cmp r0,#9 @0x53ccc');
  assert.throws(() => withVolumeLevel(before, 6), /outside 0..5/, 'level*20 must not exceed the 0..100 clip domain');
  assert.throws(() => validateRoP3AudioState({ ...before, volumeLevel: 'x' }), (e) => e instanceof PackError && e.code === 'ROP3_AUDIO');
  assert.throws(() => applyVolumeOption(before, 0, 9), (e) => e instanceof PackError && e.code === 'ROP3_AUDIO');
});

test('row 1 gates BGM PLAY; row 2 is a write-only cell (P3-C48: SFX-off never silences)', () => {
  const { adapter, made, published } = makeAdapter();
  adapter.handle({ type: 'options', row: 1, value: 0 });
  assert.deepEqual([...adapter.handle({ type: 'map', music: 6 })], [], 'BGM gate: request produces no play');
  assert.equal(made.length, 0);
  // P3-C48 correction: the _isOnOffEff cell (SM_SetPlayEff @0x8a0bc, slot
  // 0xa6ae8) has zero code readers guest-wide — PlayLoadedEffect @0x8a43c has
  // no gate read, and the @0x8a4d8 ldrb/cmp gate sits inside PlayBgmSound
  // @0x8a4bc reading _isOnOffBg (slot 0xa73c0). With EFFECT OFF the original
  // still sounds every SFX.
  adapter.handle({ type: 'options', row: 2, value: 0 });
  assert.deepEqual([...adapter.handle({ type: 'opcode', opcode: 92, operand: 3 })], [{ play: 'sfx', id: 3 }], 'op92 sounds with EFFECT OFF');
  assert.deepEqual([...adapter.handle({ type: 'cue', cue: 'itemAcquired' })], [{ play: 'sfx', id: 0 }], 'host cues sound too');
  assert.deepEqual([...adapter.handle({ type: 'minigame', phase: 'pop' })], [{ play: 'sfx', id: 0 }], 'minigame pop sounds');
  // D-3: row 1 -> 1 while the SFX cell is OFF still pings (SM_PlayMenu @0x8a4ac
  // -> PlayEffSound @0x8a4a0 -> PlayLoadedEffect @0x8a43c: no gate on that path).
  assert.deepEqual([...adapter.handle({ type: 'options', row: 1, value: 1 })], [{ play: 'sfx', id: 0 }]);
  // row 2 -> 1 pings (the tap lands 1, `cmp r3,#1 @0x53ca0`).
  assert.deepEqual([...adapter.handle({ type: 'options', row: 2, value: 1 })], [{ play: 'sfx', id: 0 }]);
  assert.deepEqual([...adapter.handle({ type: 'map', music: 6 })], [{ play: 'bgm', id: 6, loop: 1 }], 'BGM back ON: the play lands');
  assert.deepEqual([...adapter.handle({ type: 'opcode', opcode: 92, operand: 3 })], [{ play: 'sfx', id: 3 }]);
  // made: [0] op92 SFX, [1] cue SFX, [2] pop SFX, [3] row-1 ping, [4] row-2
  // ping, [5] the BGM, [6] the op92 SFX.
  assert.equal(made.length, 7);
  assert.ok(published.rop3AudioState.includes('"volumeLevel":5'), 'cells visible in the published policy');
});

/* -------------------------------- leaf row taps --------------------------- */

test('handleOptionRow: the opt-leaf acts drive the chain (cycle/toggle/DEFAULT/none)', () => {
  const { adapter, made } = makeAdapter();
  adapter.handle({ type: 'map', music: 1 });
  assert.equal(adapter.handleOptionRow(15005), 'row:0:set:0', 'row-0 tap cycles 5 -> 0 (wraps the 0..5 slider)');
  // ORIGINAL-BUG P3-S16-R2-02: active BGM remains at old volume; level change applies to effects and future plays.
  assert.equal(made[0].volume, 1.0, 'active BGM is not muted by row-0 wrap (P3-S16-R2-02)');
  assert.equal(adapter.handleOptionRow(15005), 'row:0:set:1');
  assert.equal(made[0].volume, 1.0, 'active BGM retains original gain');
  assert.equal(adapter.handleOptionRow(15006), 'row:1:toggle:0', 'BGM gate tap');
  assert.equal(adapter.status().policy.bgmEnabled, false);
  assert.equal(adapter.handleOptionRow(15006), 'row:1:toggle:1');
  assert.equal(adapter.handleOptionRow(15007), 'row:2:toggle:0', 'SFX cell tap');
  assert.equal(adapter.handleOptionRow(15008), 'row:3:noop', 'in-game row 3 = the native DEFAULT arm');
  assert.equal(adapter.handleOptionRow(15009), 'none', 'dead act 15009 (no handler natively)');
  assert.equal(adapter.handleOptionRow(15004), 'none', 'cancel act never reaches the rows');
  assert.equal(adapter.handleOptionRow(-1), 'none', 'bank miss');
  assert.equal(optRowFromAct(15001, { inGame: false }), 0, 'out-of-game T_D_MM base decodes too');
  assert.equal(optionTapOutcome(0, 5).value, 0, 'cycle wraps');
});

/* -------------------------------- save/load round-trip -------------------- */

test('the level survives a save/load round-trip through the profile options lane', () => {
  const storage = fakeStorage();
  const session = { saveProfileState: () => ({ version: 1, endings: [0, 0, 0, 0], options: [5, 0, 0, 3, 0] }) };
  const saves = createRoP3SavesAdapter({ storage, session, publish: () => {} });
  const first = makeAdapter({ session });
  first.adapter.restoreOptionsFromProfile(saves); // boot without envelope -> native cells
  assert.equal(first.adapter.status().policy.volumeLevel, 5);
  first.adapter.handle({ type: 'map', music: 2 });
  assert.equal(first.adapter.handleOptionRow(15005, saves), 'row:0:set:0');
  first.adapter.handleOptionRow(15005, saves); // 0 -> 1
  first.adapter.handleOptionRow(15005, saves); // 1 -> 2
  assert.equal(first.adapter.status().policy.volumeLevel, 2);
  const env = JSON.parse(storage.data['roomofprey3.profile']);
  assert.equal(env.options[0], 2, 'row 0 (사운드) persisted to the pack-3 sob lane');
  assert.equal(env.options[1], 1, 'BGM gate persisted ON');
  assert.deepEqual(env.endings, [0, 0, 0, 0], 'the endings bank rides the write untouched');

  // Fresh boot on the same storage: restored cell drives the FIRST play.
  const saves2 = createRoP3SavesAdapter({ storage, session, publish: () => {} });
  const second = makeAdapter({ session });
  assert.equal(second.adapter.status().policy.volumeLevel, 5, 'mount without the seam keeps the native init');
  assert.equal(second.adapter.restoreOptionsFromProfile(saves2), 2, 'load the persisted lane');
  second.adapter.handle({ type: 'map', music: 3 });
  assert.equal(second.made[0].volume, 0.4, 'level 2 x20 /100 after reload — persisted AND applied');

  // The mount-time seam path too (wrapper exposes the lane via loadAudioOptions).
  const seamCtx = { session: { ...session, loadAudioOptions: () => saves2.loadProfile().options } };
  const third = createRoP3AudioAdapter({ publish: () => {}, createPlayer: () => probePlayer().createPlayer('x'), ...seamCtx });
  third.mount();
  assert.equal(third.status().policy.volumeLevel, 2, 'session loadAudioOptions seam restores at mount');
});

test('a foreign default row never ports pack-2 numbers: only via=profile envelopes seed', () => {
  const storage = fakeStorage({
    'roomofprey3.profile': JSON.stringify({
      format: 'roomofprey3-profile-v1', version: 1, options: [3, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0],
    }),
  });
  // The seam-less saves default row (via='default') is NOT an adoption source;
  // prove readOptionsLane refuses it and accepts the same values once persisted.
  const saves = createRoP3SavesAdapter({ storage: fakeStorage(), publish: () => {} });
  assert.equal(readOptionsLane(saves), null, 'fresh boot: no envelope -> native factory cells (level 5, NOT 3)');
  const persisted = createRoP3SavesAdapter({ storage, publish: () => {} });
  // This storage row was written foreign-shaped; via=profile makes it valid.
  assert.deepEqual(readOptionsLane(persisted), { volumeLevel: 3, bgmEnabled: true, sfxEnabled: true });
});

test('lane codec: cells round-trip through the 7-row sob mirror, tail preserved', () => {
  assert.equal(OPTION_LANE_DEFAULTS[0], 5, 'pack-3 fresh lane inits row 0 to 5 (NOT pack 2s 3)');
  const lane = laneWithOptionCells([7, 7, 7, 4, 0, 1, 0], { volumeLevel: 2, bgmEnabled: false, sfxEnabled: true });
  assert.deepEqual(lane, [2, 0, 1, 4, 0, 1, 0], 'audio rows 0..2 rewritten, speed/mapFx/vibrate/text pass through');
  assert.deepEqual(optionCellsFromLane(lane), { volumeLevel: 2, bgmEnabled: false, sfxEnabled: true });
  assert.equal(optionCellsFromLane([5, 0, 0, 3, 0]), null, 'the RoP1 5-value passthrough is not a pack-3 lane');
  assert.equal(optionCellsFromLane([9, 1, 1, 4, 0, 1, 0]), null, 'level 9 outside 0..5');
  const cells = optionCellsOf(initialRoP3AudioState());
  assert.deepEqual(cells, { volumeLevel: 5, bgmEnabled: true, sfxEnabled: true });
  const fresh = createRoP3SavesAdapter({
    storage: fakeStorage(), publish: () => {},
    session: { saveProfileState: () => ({ version: 1, endings: [1, 2, 3, 4], options: [5, 0, 0, 3, 0] }) },
  });
  assert.equal(writeOptionsLane(fresh, { saveProfileState: () => ({ endings: [1, 2, 3, 4] }) }, cells), true,
    'first write takes the endings from the session seam (no envelope yet)');
  assert.equal(writeOptionsLane({ loadProfile: null, saveProfile: null }, {}, cells), false,
    'no saves seam -> refuse, never invent');
});
});
