/** Proof test: pack 1 title options UI fix.
 *
 * Verifies:
 * 1. Native ARM disassembly words from libroomofprey1.arm32:
 *    - OptionMenu_drawBg @0x5abec reads CX = W >> 1, CY = H >> 1
 *    - nogame: labelX = CX - 50, baseY = CY - 46, separatorX = CX + 20, barStartX = CX + 5, markerX = CX - 30
 *    - ingame: labelX = 67, baseY = CY - 80, separatorX = 137, barStartX = 122, markerX = 87
 *    - pitch = 24, markerY = rowY + 10, marker anchor = 0x11, child 3
 *    - volume row 0: subs r3, r3, #0; movne r3, #1 (any non-zero is ON/1, 0 is OFF/0)
 *    - GMenuFrame_drawNote: notebook s/RCNO at (CX, CY), heading p/RMMT[3] at (CX + 62, CY - 75) anchor 0x21
 *    - drawCancel: c/RPT1[9] at (W, H) anchor 0x24, zone (W - 52, H - 32, 50, 30)
 * 2. Exact geometry at 240x400 (faithful backward compatibility):
 *    - nogame: 70, 154, 140, 125, 90
 *    - ingame: 67, 120, 137, 122, 87
 * 3. Exact geometry at 320x480 (display-aware scaling without hardcoded coordinates):
 *    - nogame: 110, 194, 180, 165, 130
 *    - ingame: 67, 160, 137, 122, 87
 * 4. Volume robustness: optionSelectedLeft(0, v) and optionApplyIntents(0, v) for arbitrary values
 * 5. Full plan paint: verify ops and positions at both resolutions.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CANCEL_GLYPH,
  CANCEL_ZONE,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  OPTION_GEOMETRY,
  cancelGlyphOf,
  cancelZoneOf,
  createOptionsMenu,
  isCancelTouch,
  optionApplyIntents,
  optionGeometryOf,
  optionRowY,
  optionRowZone,
  optionSelectedLeft,
  optionsTouch,
} from '../src/ui/native-secondary-menu.js';
import {
  createRecordingAdapter,
  optionsPlan,
  paintPlan,
} from '../src/render/native-secondary-menu.js';
import {
  HEADING_CONFIRM,
  NOTEBOOK_CONFIRM,
  nogameNotebookOps,
} from '../src/render/native-title-menu.js';
import { loadSprites } from '../src/resources/sprites.js';
import { getRtcm } from '../src/resources/native-menu-text.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const nativeBinaryPath = path.join(here, '..', '.analysis', 'rop4', 'native', 'libroomofprey1.arm32');
const RTCM = Array.from({ length: 15 }, (_, i) => getRtcm(i));

const sprites = loadSprites(JSON.parse(
  fs.readFileSync(path.join(here, '..', 'public', 'assets', 'sprites.json'), 'utf8'),
));
const rcno = sprites.get('s/RCNO');

test('native words: libroomofprey1.arm32 OptionMenu_drawBg and related routines', () => {
  const buf = fs.readFileSync(nativeBinaryPath);

  // Helper to read 32-bit LE word at file offset
  const readWord = (addr) => buf.readUInt32LE(addr);

  // 1. OptionMenu_drawBg @0x5abec:
  // 0x5ac10: ldr r2, [r3, #0x50] -> CY
  assert.equal(readWord(0x5ac10), 0xe5932050, 'ldr r2, [r3, #0x50] (CY)');
  // 0x5ac1c: ldreq r8, [r3, #0x4c] -> CX
  assert.equal(readWord(0x5ac1c), 0x0593804c, 'ldreq r8, [r3, #0x4c] (CX)');
  // 0x5ac20: sub r5, r2, #0x50 -> CY - 80
  assert.equal(readWord(0x5ac20), 0xe2425050, 'sub r5, r2, #0x50 (CY - 80)');
  // 0x5ac24: movne sl, #0x8e -> 142
  assert.equal(readWord(0x5ac24), 0x13a0a08e, 'movne sl, #0x8e (142)');
  // 0x5ac28: addeq sl, r8, #0x19 -> CX + 25
  assert.equal(readWord(0x5ac28), 0x0288a019, 'addeq sl, r8, #0x19 (CX + 25)');
  // 0x5ac2c: movne r8, #0x43 -> 67
  assert.equal(readWord(0x5ac2c), 0x13a08043, 'movne r8, #0x43 (67)');
  // 0x5ac30: subeq r5, r2, #0x2e -> CY - 46
  assert.equal(readWord(0x5ac30), 0x0242502e, 'subeq r5, r2, #0x2e (CY - 46)');
  // 0x5ac34: subeq r8, r8, #0x32 -> CX - 50
  assert.equal(readWord(0x5ac34), 0x02488032, 'subeq r8, r8, #0x32 (CX - 50)');
  // 0x5ac50: add r0, r8, #0x14 -> markerX = labelX + 20
  assert.equal(readWord(0x5ac50), 0xe2880014, 'add r0, r8, #0x14 (markerX = labelX + 20)');
  // 0x5ac5c: sub ip, sl, #0x14 -> barStartX = sl - 20
  assert.equal(readWord(0x5ac5c), 0xe24ac014, 'sub ip, sl, #0x14 (barStartX = sl - 20)');
  // 0x5ac64: sub sl, sl, #5 -> separatorX = sl - 5
  assert.equal(readWord(0x5ac64), 0xe24aa005, 'sub sl, sl, #5 (separatorX = sl - 5)');
  // 0x5ad88: add r5, r5, #0x18 -> row pitch 24
  assert.equal(readWord(0x5ad88), 0xe2855018, 'add r5, r5, #0x18 (row pitch 24)');
  // 0x5aec0: add r3, r5, #0xa -> markerY = rowY + 10
  assert.equal(readWord(0x5aec0), 0xe285300a, 'add r3, r5, #0xa (markerY = rowY + 10)');
  // 0x5aeb4: mov ip, #0x11 -> anchor 0x11
  assert.equal(readWord(0x5aeb4), 0xe3a0c011, 'mov ip, #0x11 (anchor 0x11)');
  // 0x5aeb8: mov r1, #3 -> child 3
  assert.equal(readWord(0x5aeb8), 0xe3a01003, 'mov r1, #3 (child 3 of p/RMGM)');

  // 2. Volume check @0x5ae04: subs r3, r3, #0; movne r3, #1
  assert.equal(readWord(0x5ae04), 0xe2533000, 'subs r3, r3, #0');
  assert.equal(readWord(0x5ae08), 0x13a03001, 'movne r3, #1');

  // 3. drawCancel @0x3acc0:
  // 0x3acdc: mov lr, #0x24 (anchor 0x24)
  assert.equal(readWord(0x3acdc), 0xe3a0e024, 'mov lr, #0x24 (anchor 0x24)');
  // 0x3ace4: mov r1, #9 (child 9)
  assert.equal(readWord(0x3ace4), 0xe3a01009, 'mov r1, #9 (child 9)');
  // 0x3ace8: ldr r3, [r2, #0x48] (H)
  assert.equal(readWord(0x3ace8), 0xe5923048, 'ldr r3, [r2, #0x48] (H)');
  // 0x3acec: ldr r2, [r2, #0x44] (W)
  assert.equal(readWord(0x3acec), 0xe5922044, 'ldr r2, [r2, #0x44] (W)');

  // 4. GMenuFrame_drawNote @0x3af20 -> 0x3ad0c:
  // 0x3ae94: ldr r3, [r4, #0x4c] (CX)
  assert.equal(readWord(0x3ae94), 0xe594304c, 'ldr r3, [r4, #0x4c] (CX)');
  // 0x3aeb0: ldr r0, [r4, #0x4c] (CX)
  assert.equal(readWord(0x3aeb0), 0xe594004c, 'ldr r0, [r4, #0x4c] (CX)');
  // 0x3aec0: add r0, r0, #0x3e (CX + 62)
  assert.equal(readWord(0x3aec0), 0xe280003e, 'add r0, r0, #0x3e (CX + 62)');
  // 0x3aed0: mov ip, #0x21 (anchor 0x21)
  assert.equal(readWord(0x3aed0), 0xe3a0c021, 'mov ip, #0x21 (anchor 0x21)');
});

test('geometry at 240x400: exact faithful baseline match', () => {
  const nogame = optionGeometryOf('nogame', 240, 400);
  assert.equal(nogame.labelX, 70);
  assert.equal(nogame.baseY, 154);
  assert.equal(nogame.separatorX, 140);
  assert.equal(nogame.barStartX, 125);
  assert.equal(nogame.markerX, 90);

  const ingame = optionGeometryOf('ingame', 240, 400);
  assert.equal(ingame.labelX, 67);
  assert.equal(ingame.baseY, 120);
  assert.equal(ingame.separatorX, 137);
  assert.equal(ingame.barStartX, 122);
  assert.equal(ingame.markerX, 87);

  // OPTION_GEOMETRY frozen constants match exactly
  assert.deepEqual(OPTION_GEOMETRY.nogame, nogame);
  assert.deepEqual(OPTION_GEOMETRY.ingame, ingame);

  // Cancel glyph and zone
  assert.deepEqual(cancelGlyphOf(240, 400), { x: 240, y: 400, anchor: 0x24, image: 'c/RPT1', child: 9 });
  assert.deepEqual(cancelZoneOf(240, 400), { x: 188, y: 368, w: 50, h: 30 });
  assert.deepEqual(CANCEL_GLYPH, { x: 240, y: 400, anchor: 0x24, image: 'c/RPT1', child: 9 });
  assert.deepEqual(CANCEL_ZONE, { x: 188, y: 368, w: 50, h: 30 });

  // Notebook and heading
  const note = nogameNotebookOps(rcno, 3, 240, 400);
  assert.equal(note[0].x, 120);
  assert.equal(note[0].y, 200);
  assert.equal(note[1].x, 182);
  assert.equal(note[1].y, 125);
  assert.equal(note[1].anchor, 0x21);
  assert.equal(note[1].child, 3);
});

test('geometry at 320x480: display-aware native words (never bake 240/400)', () => {
  // CX = 160, CY = 240
  const nogame = optionGeometryOf('nogame', 320, 480);
  assert.equal(nogame.labelX, 160 - 50); // 110
  assert.equal(nogame.baseY, 240 - 46); // 194
  assert.equal(nogame.separatorX, 160 + 20); // 180
  assert.equal(nogame.barStartX, 160 + 5); // 165
  assert.equal(nogame.markerX, 110 + 20); // 130

  const ingame = optionGeometryOf('ingame', 320, 480);
  assert.equal(ingame.labelX, 67);
  assert.equal(ingame.baseY, 240 - 80); // 160
  assert.equal(ingame.separatorX, 137);
  assert.equal(ingame.barStartX, 122);
  assert.equal(ingame.markerX, 87);

  // Row Y positions
  for (let i = 0; i < 5; i++) {
    assert.equal(optionRowY('nogame', i, 320, 480), 194 + 24 * i);
    assert.equal(optionRowY('ingame', i, 320, 480), 160 + 24 * i);
  }

  // Row touch zones
  for (let i = 0; i < 5; i++) {
    // Approved ROP1-B220 (S05-T13): Pack 1 rows include the selected underline
    // (18 rows); packs 2-6 keep the native 15.
    const nz = optionRowZone('nogame', i, 320, 480, 1);
    assert.deepEqual(nz, { x: 110, y: 194 - 2 + 24 * i, w: 110, h: 18 });
    const iz = optionRowZone('ingame', i, 320, 480, 1);
    assert.deepEqual(iz, { x: 67, y: 160 - 2 + 24 * i, w: 110, h: 18 });
    assert.deepEqual(optionRowZone('nogame', i, 320, 480, 2), { x: 110, y: 194 - 2 + 24 * i, w: 110, h: 15 });
  }

  // Cancel glyph and zone at 320x480
  assert.deepEqual(cancelGlyphOf(320, 480), { x: 320, y: 480, anchor: 0x24, image: 'c/RPT1', child: 9 });
  assert.deepEqual(cancelZoneOf(320, 480), { x: 320 - 52, y: 480 - 32, w: 50, h: 30 });

  // Notebook and heading at 320x480
  const note = nogameNotebookOps(rcno, 3, 320, 480);
  assert.equal(note[0].x, 160);
  assert.equal(note[0].y, 240);
  assert.equal(note[1].x, 160 + 62); // 222
  assert.equal(note[1].y, 240 - 75); // 165
  assert.equal(note[1].anchor, 0x21);
});

test('volume robustness: optionSelectedLeft and optionApplyIntents accept arbitrary values', () => {
  // Native subs r3, r3, #0; movne r3, #1: 0 is false, any non-zero is true
  assert.equal(optionSelectedLeft(0, 0), false);
  assert.equal(optionSelectedLeft(0, 1), true);
  assert.equal(optionSelectedLeft(0, 2), true);
  assert.equal(optionSelectedLeft(0, 3), true);
  assert.equal(optionSelectedLeft(0, 4), true);
  assert.equal(optionSelectedLeft(0, 5), true);
  assert.equal(optionSelectedLeft(0, 100), true);

  // optionApplyIntents produces audio-volume = v * 20 without throwing
  for (const v of [0, 1, 2, 3, 4, 5]) {
    const intents = optionApplyIntents(0, v);
    assert.equal(intents[0].type, 'audio-volume');
    assert.equal(intents[0].value, v * 20);
  }
});

test('optionsPlan paints faithfully at 240x400 and 320x480 without blank canvas', () => {
  const state240 = createOptionsMenu({
    options: [5, 0, 0, 3, 0],
    endings: [0, 0, 0],
    phase: 'nogame',
    selectedRow: 0,
    lcdW: 240,
    lcdH: 400,
  });
  const plan240 = optionsPlan(state240, RTCM);
  const adapter240 = createRecordingAdapter();
  assert.equal(paintPlan(adapter240, plan240, 0), 'painted');
  assert.ok(adapter240.calls.length > 0, 'draw calls emitted at 240x400');

  // Verify marker at row 0 (nogame): x = 90, y = 154 + 10 = 164
  const marker240 = plan240.ops.find((op) => op.op === 'image' && op.art === 'p/RMGM');
  assert.deepEqual(marker240, { op: 'image', art: 'p/RMGM', child: 3, x: 90, y: 164, anchor: 0x11 });

  // Cancel glyph at (240, 400)
  const cancel240 = plan240.ops.find((op) => op.op === 'image' && op.art === 'c/RPT1');
  assert.deepEqual(cancel240, { op: 'image', art: 'c/RPT1', child: 9, x: 240, y: 400, anchor: 0x24 });

  // 320x480
  const state480 = createOptionsMenu({
    options: [5, 0, 0, 3, 0],
    endings: [0, 0, 0],
    phase: 'nogame',
    selectedRow: 0,
    lcdW: 320,
    lcdH: 480,
  });
  const plan480 = optionsPlan(state480, RTCM);
  const adapter480 = createRecordingAdapter();
  assert.equal(paintPlan(adapter480, plan480, 0), 'painted');
  assert.ok(adapter480.calls.length > 0, 'draw calls emitted at 320x480');

  // Verify marker at row 0 (nogame): x = 130, y = 194 + 10 = 204
  const marker480 = plan480.ops.find((op) => op.op === 'image' && op.art === 'p/RMGM');
  assert.deepEqual(marker480, { op: 'image', art: 'p/RMGM', child: 3, x: 130, y: 204, anchor: 0x11 });

  // Cancel glyph at (320, 480)
  const cancel480 = plan480.ops.find((op) => op.op === 'image' && op.art === 'c/RPT1');
  assert.deepEqual(cancel480, { op: 'image', art: 'c/RPT1', child: 9, x: 320, y: 480, anchor: 0x24 });
});
