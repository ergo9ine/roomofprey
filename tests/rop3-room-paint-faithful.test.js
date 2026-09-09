/** GAME-PACK 3 (RoP3) ROOM PAINT FIDELITY AUDIT & TEST SUITE
 *
 * Ground truth from libroomofprey3.arm32 (guest3.arm32) under .analysis/rop3/native/.
 * READ-ONLY audit: no git commit, no src/ edits this round.
 * Never open/view images.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  drawSpriteCell3, stepSprite3, createMotionState3, createLoadedMotionState3,
  sortByNativeDrawOrder3, nativeRoomDrawOrder3,
  EFFECT_MODE, NARROW_OPS, PART_ANCHOR, ROOM_DRAW_FLAGS,
} from '../src/render/rop3/sprite.js';
import {
  planRoomSprites3, spriteResourceNames3, overlayResourceNames3,
} from '../src/render/rop3/room.js';
import { parseSpriteRecord3, getMaxFrame3, rop3IsSecondSetRoom, rop3RoomSpritePair } from '../src/resources/rop3/sprites.js';
import { ANCHOR_CENTER, applyAnchor } from '../src/render/anchors.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CENSUS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop3-room-paint-faithful', 'census.json'), 'utf8'));
const MAPS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'public', 'assets3', 'maps.json'), 'utf8'));
const SPRITES_JSON = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'public', 'assets3', 'sprites.json'), 'utf8'));
const GUEST_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');

const guestBytes = fs.existsSync(GUEST_PATH) ? fs.readFileSync(GUEST_PATH) : null;
const u32 = (buf, off) => buf.readUInt32LE(off);

// Map of definition name -> Uint8Array wire bytes from served pack
const defsMap = new Map();
for (const s of SPRITES_JSON.sprites || []) {
  if (s.kind === 'definition' && typeof s.payloadHex === 'string') {
    defsMap.set(s.name, Buffer.from(s.payloadHex, 'hex'));
  }
}

function parsedRecord(name) {
  const bytes = defsMap.get(name);
  if (!bytes) throw new Error(`missing definition bytes for ${name}`);
  return parseSpriteRecord3(bytes, name);
}

/* =========================================================================
 * 1. Native Ground Truth Pins (libroomofprey3.arm32 / guest3.arm32)
 * ========================================================================= */

test('rop3 room paint: native draw family addresses pinned in guest3.arm32', () => {
  assert.ok(guestBytes, 'guest3.arm32 binary must exist');

  // Ground truth addresses in guest3.arm32 (.symtab / disasm verified):
  const ADDRESSES = {
    SP_drawSprite: 0x08af58,
    SP_drawSpriteEff: 0x08a99c,
    SP_drawSpriteEffSimple: 0x08aef8,
    DM_DrawImage: 0x039a78,
    DM_DrawImageMirror: 0x039bc4,
    DM_DrawEffect: 0x03da44,
    DM_DrawEffectClip: 0x03dafc,
    GM_DrawEffect: 0x05bfd0,
    GM_DrawEffectClip: 0x05bd60,
    GM_CalcAnchor: 0x05ad74,
    GM_CalcAnchorR: 0x05add8,
    GM_DrawImageRotateClip: 0x05afcc,
    GM_DrawImageBlendingRotateClip: 0x05b27c,
    GM_DrawImageRotateExClip: 0x05b560,
    GM_DrawGrayRotateExClip: 0x05bb40,
    GM_DrawGammaRotateExClip: 0x05b85c,
    GM_DrawImageMirrorClip565: 0x062498,
    GM_DrawImageMirrorClip565R: 0x05fdc8,
    GM_DrawImageBlendingClip565: 0x0607b0,
    GM_DrawImageBlendingClip565R: 0x05e088,
    GM_DrawImageStretchClip565: 0x05db68,
    GM_DrawImageStretchClip565R: 0x05d640,
    GM_DrawGrayStretchClip565: 0x05caf8,
    GM_DrawGrayStretchClip565R: 0x05c784,
    GM_Initialize: 0x05a7d4,
    DM_SetBlendingTable565: 0x03b6c4,
    DM_ProcPixelBlending: 0x0386e4,
    Objects_drawObject: 0x083abc,
    Map_drawMap: 0x0751f4,
  };

  // Verify function entry instructions for key roots
  // SP_drawSprite @ 0x8af58: push {r4, r5, r6, r7, r8, sb, sl, fp, lr} (0xe92d4ff0)
  assert.equal(u32(guestBytes, ADDRESSES.SP_drawSprite), 0xe92d4ff0, 'SP_drawSprite entry');
  // SP_drawSpriteEff @ 0x8a99c: push {r4, r5, r6, r7, r8, sb, sl, fp, lr} (0xe92d4ff0)
  assert.equal(u32(guestBytes, ADDRESSES.SP_drawSpriteEff), 0xe92d4ff0, 'SP_drawSpriteEff entry');
  // DM_DrawEffect @ 0x3da44: sub sp, sp, #8 (0xe24dd008)
  assert.equal(u32(guestBytes, ADDRESSES.DM_DrawEffect), 0xe24dd008, 'DM_DrawEffect entry');
  // GM_DrawEffectClip @ 0x5bd60: push {r4, r5, r6, r7, r8, sb, sl, fp} (0xe92d0ff0)
  assert.equal(u32(guestBytes, ADDRESSES.GM_DrawEffectClip), 0xe92d0ff0, 'GM_DrawEffectClip entry');
  // GM_CalcAnchor @ 0x5ad74: str r4, [sp, #-4]! (0xe52d4004)
  assert.equal(u32(guestBytes, ADDRESSES.GM_CalcAnchor), 0xe52d4004, 'GM_CalcAnchor entry');
  // GM_CalcAnchorR @ 0x5add8: push {r4, r5} (0xe92d0030)
  assert.equal(u32(guestBytes, ADDRESSES.GM_CalcAnchorR), 0xe92d0030, 'GM_CalcAnchorR entry');
  // Objects_drawObject @ 0x83abc: push {r4, r5, r6, r7, r8, sb, sl, fp, lr} (0xe92d4ff0)
  assert.equal(u32(guestBytes, ADDRESSES.Objects_drawObject), 0xe92d4ff0, 'Objects_drawObject entry');
  // Map_drawMap @ 0x751f4: push {r4, r5, r6, r7, r8, sb, sl, fp, lr} (0xe92d4ff0)
  assert.equal(u32(guestBytes, ADDRESSES.Map_drawMap), 0xe92d4ff0, 'Map_drawMap entry');
});

test('rop3 room paint: anchor word 0x12, GM_CalcAnchorR no-op and GM_CalcAnchor centering', () => {
  assert.ok(guestBytes, 'guest3.arm32 binary must exist');

  // SP_drawSprite passes anchor 0x12 for narrow parts @ 0x8b294: mov r0, #0x12 (0xe3a00012)
  assert.equal(u32(guestBytes, 0x8b294), 0xe3a00012, 'SP_drawSprite narrow anchor 0x12');
  // SP_drawSprite passes anchor 0x12 for narrow mirrors @ 0x8b210: mov r1, #0x12 (0xe3a01012)
  assert.equal(u32(guestBytes, 0x8b210), 0xe3a01012, 'SP_drawSprite mirror anchor 0x12');
  // SP_drawSprite passes anchor 0x12 for wide parts @ 0x8b108: mov r0, #0x12 (0xe3a00012)
  assert.equal(u32(guestBytes, 0x8b108), 0xe3a00012, 'SP_drawSprite wide anchor 0x12');

  // GM_CalcAnchorR @ 0x5add8 tests only bits 8, 0x20, 1, 4 across all angles:
  // tst r4, #8 (0xe3140008), tst r4, #0x20 (0xe3140020), tst r4, #1 (0xe3140001), tst r4, #4 (0xe3140004)
  // Word 0x12 = bits 0x10 and 0x02. None match! -> NO-OP -> TOP-LEFT for 100% wide parts.
  const anchorRBytes = guestBytes.subarray(0x5add8, 0x5af28);
  assert.ok(anchorRBytes.includes(Buffer.from([0x08, 0x00, 0x14, 0xe3])), 'tst r4, #8 present in GM_CalcAnchorR');
  assert.ok(anchorRBytes.includes(Buffer.from([0x20, 0x00, 0x14, 0xe3])), 'tst r4, #0x20 present in GM_CalcAnchorR');
  assert.ok(anchorRBytes.includes(Buffer.from([0x01, 0x00, 0x14, 0xe3])), 'tst r4, #1 present in GM_CalcAnchorR');
  assert.ok(anchorRBytes.includes(Buffer.from([0x04, 0x00, 0x14, 0xe3])), 'tst r4, #4 present in GM_CalcAnchorR');

  // GM_CalcAnchor @ 0x5ad74 tests bits 0x10 and 2:
  // 0x5ad7c: tst ip, #0x10 (0xe31c0010) -> x -= w >> 1
  // 0x5ad88: tst ip, #2 (0xe31c0002) -> y -= h >> 1
  assert.equal(u32(guestBytes, 0x5ad7c), 0xe31c0010, 'GM_CalcAnchor tst ip, #0x10');
  assert.equal(u32(guestBytes, 0x5ad88), 0xe31c0002, 'GM_CalcAnchor tst ip, #2');
});

test('rop3 room paint: 18 identity blend modes and mirror fold table pinned in guest3', () => {
  assert.ok(guestBytes, 'guest3.arm32 binary must exist');

  // 18 identity blend modes at 0x9fbec
  const modes = Array.from(guestBytes.subarray(0x9fbec, 0x9fbec + 18));
  assert.deepEqual(modes, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
    '18 identity blend modes in guest3.arm32 @ 0x9fbec');

  // Mirror fold table at 0xa000c: [16, 8, 4, 12]
  const foldTable = Array.from(guestBytes.subarray(0xa000c, 0xa000c + 4));
  assert.deepEqual(foldTable, [0x10, 0x08, 0x04, 0x0c],
    'mirror fold table in guest3.arm32 @ 0xa000c');
});

test('rop3 room paint: loader hold=1 and overlay half-rate gate pinned in guest3', () => {
  assert.ok(guestBytes, 'guest3.arm32 binary must exist');

  // Objects_loadObject writes hold=1:
  // Overlays loop @ 0x84598-0x845a0: mov ip, #1 (0xe3a0c001), strb ip, [r2, #1] (0xe5c2c001)
  assert.equal(u32(guestBytes, 0x84598), 0xe3a0c001, 'Objects_loadObject overlay hold=1 mov');
  assert.equal(u32(guestBytes, 0x845a0), 0xe5c2c001, 'Objects_loadObject overlay hold=1 strb');
  // Sprites loop @ 0x84978: strb r7, [r2, #1] (0xe5c27001 where r7=1)
  assert.equal(u32(guestBytes, 0x84978), 0xe5c27001, 'Objects_loadObject sprite hold=1 strb');

  // Objects_drawObject kind-1 overlay gate @ 0x83c1c-0x83c28:
  // bl MainFrame_Get @ 0x84df8, ldr r3, [r0, #0x28], tst r3, #1 (counter & 1)
  assert.equal(u32(guestBytes, 0x83c24), 0xe3130001, 'Objects_drawObject tst r3, #1 (counter & 1 gate)');
});

/* =========================================================================
 * 2. Census Count Pins (All 448 Definitions & 50 Rooms)
 * ========================================================================= */

test('rop3 room paint census: exact definition and part counts pinned against fixture', () => {
  assert.equal(CENSUS.totalDefinitions, 448);
  assert.equal(CENSUS.totalParts, 79610);
  assert.equal(CENSUS.wideDefinitions, 168);
  assert.equal(CENSUS.wideParts, 16887);
  assert.equal(CENSUS.narrowMirrorDefinitions, 34);
  assert.equal(CENSUS.narrowMirrorParts, 25127);
  assert.equal(CENSUS.wideFlipDefinitions, 31);
  assert.equal(CENSUS.wideFlipParts, 3178);
  assert.equal(CENSUS.wideAngleDefinitions, 11);
  assert.equal(CENSUS.wideAngleParts, 201);
  assert.equal(CENSUS.non255AlphaDefinitions, 122);
  assert.equal(CENSUS.non255AlphaParts, 13047);
  assert.equal(CENSUS.nonzeroBlendDefinitions, 144);
  assert.equal(CENSUS.nonzeroBlendParts, 6090);
  assert.equal(CENSUS.blend16Parts, 0);

  // Families
  assert.equal(CENSUS.families.sao.wideDefs, 26);
  assert.equal(CENSUS.families.sao.wideParts, 1313);
  assert.equal(CENSUS.families.sao.nonzeroBlendDefs, 21);
  assert.equal(CENSUS.families.sao.non255AlphaDefs, 22);

  assert.equal(CENSUS.families.sno.wideDefs, 67);
  assert.equal(CENSUS.families.sno.wideParts, 1385);
  assert.equal(CENSUS.families.sno.narrowMirrorDefs, 20);

  assert.equal(CENSUS.families.s.wideDefs, 67);
  assert.equal(CENSUS.families.s.wideParts, 14099);
  assert.equal(CENSUS.families.s.narrowMirrorParts, 25098);

  // 50 rooms reachability
  assert.equal(CENSUS.rooms.withWide.length, 36, '36/50 rooms carry wide parts');
  assert.equal(CENSUS.rooms.withMirror.length, 19, '19/50 rooms carry mirrors');
  assert.equal(CENSUS.rooms.withAlpha.length, 30, '30/50 rooms carry non-255 alpha');
  assert.equal(CENSUS.rooms.withBlend.length, 31, '31/50 rooms carry non-zero blend');
});

/* =========================================================================
 * 3. Defect Audits (Green With "fix means" Lines)
 * ========================================================================= */

test('defect 1 FIXED: drawSpriteCell3 places 100/100 non-grey wide parts CENTRED (guest3.arm32 leaf anchor 0x12 -> GM_CalcAnchor @0x5ad74)', () => {
  // sao/SPR_AO_00 (Room 0 overlay) cell 0 part 0: 100/100 scale, angle 0, blend 7, alpha 255.
  // guest3.arm32 verification: GM_DrawImageBlendingRotateClip @0x5b27c passes hardcoded anchor 0x12
  // (@0x5b3a4) to GM_DrawImageBlendingClip565 @0x607b0, which invokes GM_CalcAnchor @0x5ad74
  // (@0x60860), centring at (partX - w>>1, partY - h>>1) = (175, 125).
  const rec = parsedRecord('sao/SPR_AO_00');
  const images = [{ children: [{ width: 40, height: 40 }] }];
  const frame = drawSpriteCell3(rec, images, { action: 0, dir: 0, cell: 0, x: 202, y: 185 });
  const p0 = frame.parts[0];

  assert.equal(p0.op, 'drawEffect');
  assert.equal(p0.x, 202 - 7); // 195 (partX)
  assert.equal(p0.y, 185 - 40); // 145 (partY)

  assert.equal(p0.left, 175, 'FIXED: 100/100 non-grey wide part is centred');
  assert.equal(p0.top, 125, 'FIXED: 100/100 non-grey wide part is centred');
  assert.equal(p0.left, p0.x - (p0.boxW >> 1), 'left = partX - w>>1 (centred)');
  assert.equal(p0.top, p0.y - (p0.boxH >> 1), 'top = partY - h>>1 (centred)');
  assert.equal(p0.scale, 7, 'p8>>2 = 7 the blend slot');
});

test('defect 2 FIXED: drawSpriteCell3 wide part alpha is the p7 byte (never hardcoded 255)', () => {
  // sao/SPR_AO_01 has non-255 alpha parts (p7 < 255). FIXED: alpha255 = p7.
  const rec = parsedRecord('sao/SPR_AO_01');

  // Find a cell with p7 < 255
  let foundAlpha = null;
  for (const act of rec.actions) {
    for (const dr of act.dirs) {
      for (const c of dr.cells) {
        for (const p of c.parts) {
          if (p.wide && p.p7 < 255) {
            foundAlpha = { cell: c.index, p7: p.p7 };
            break;
          }
        }
        if (foundAlpha) break;
      }
      if (foundAlpha) break;
    }
    if (foundAlpha) break;
  }
  assert.ok(foundAlpha, 'sao/SPR_AO_01 carries p7 < 255');

  const images = [{ children: [{ width: 20, height: 20 }] }];
  const frame = drawSpriteCell3(rec, images, { action: 0, dir: 0, cell: foundAlpha.cell });
  const widePart = frame.parts.find((p) => p.op === 'drawEffect');
  assert.ok(widePart);

  assert.equal(widePart.alpha255, foundAlpha.p7, 'FIXED: alpha255 = p7 verbatim (@0x8b0b0/0x8b104)');
  assert.equal(widePart.alpha255, widePart.effectParams.arg7, 'alpha255 mirrors effectParams.arg7');
  assert.notEqual(widePart.alpha255, 255, 'p7 < 255 is not coerced opaque');
  // move back means: alpha255 === 255 unconditionally (13,047 corpus wide
  // parts render as harsh opaque blocks instead of their native alpha).
});

test('defect 3 FIXED: drawSpriteCell3 carries angle, transposed, boxW, boxH on wide parts', () => {
  // Wide parts with rotation (angle 90/180/270) need a transposed footprint and
  // the 180/270 mirror fold. FIXED: all geometry fields are emitted.
  const rec = parsedRecord('s/SPR_TITLE');
  const images = [{ children: Array(20).fill({ width: 30, height: 40 }) }];
  const frame = drawSpriteCell3(rec, images, { action: 0, dir: 0, cell: 0 });
  const widePart = frame.parts.find((p) => p.op === 'drawEffect');
  assert.ok(widePart);

  assert.equal(widePart.angle, widePart.effectParams.arg6, 'angle = p6<<1 (@0x8b0d4)');
  assert.equal(widePart.transposed, widePart.angle === 90 || widePart.angle === 270,
    'transposed iff 90/270');
  assert.equal(widePart.boxW, 30, 'post-transpose footprint width (100/100 = source)');
  assert.equal(widePart.boxH, 40, 'post-transpose footprint height');
  assert.equal(widePart.mode, EFFECT_MODE[widePart.effectParams.p8 & 3], 'mode = p8&3');
  assert.equal(widePart.scale, widePart.effectParams.p8 >> 2, 'scale = p8>>2 blend slot');
  // move back means: angle/transposed/boxW/boxH are undefined (rotated and
  // 180/270-mirrored wide parts paint upside-down/backwards untransposed).
});

test('defect 4 FIXED: planRoomSprites3 emits Y-sorted sprites before Y-sorted overlays', () => {
  // Room 0: 4 sprites (sno/SPR_NO_00..03), 1 top overlay (sao/SPR_AO_00).
  // Native order (Map_drawMap @0x75340 before @0x75604): def list (sprites,
  // s16-Y sorted) BEFORE top list (overlays, s16-Y sorted).
  const r0 = MAPS.maps.find((m) => m.id === 0);
  assert.ok(r0, 'Room 0 exists in maps.json');

  const deps = {
    parseDefinition: (name) => defsMap.get(name) || null,
    containerChildren: () => [{ width: 20, height: 20 }],
  };

  const roomPlans = planRoomSprites3(r0, deps);

  assert.equal(roomPlans.length, 5);
  const spritePlans = roomPlans.filter((p) => p.key.startsWith('sp:'));
  const overlayPlans = roomPlans.filter((p) => p.key.startsWith('ov:'));
  assert.equal(spritePlans.length, 4);
  assert.equal(overlayPlans.length, 1);
  assert.deepEqual(roomPlans.map((p) => (p.key.startsWith('sp:') ? 'sp' : 'ov')),
    ['sp', 'sp', 'sp', 'sp', 'ov'], 'FIXED: all sprites before all overlays');
  const s16 = (v) => (v >= 0x8000 ? v - 0x10000 : v);
  const spriteY = spritePlans.map((p) => s16(r0.sprites[Number(p.key.split(':')[1])].y));
  const sorted = (a) => a.every((v, i) => i === 0 || a[i - 1] <= v);
  assert.ok(sorted(spriteY), `FIXED: sprites Y-ascending (${spriteY.join(',')})`);
  // move back means: roomPlans[0].key starts 'ov:' (overlays first, unsorted) —
  // overlays render BEHIND sprites instead of in front.
});

test('defect 5 FIXED: planRoomSprites3 seeds placed objects with the loader hold=1 (looping)', () => {
  // Native Objects_loadObject writes hold=1 for every placed object
  // (@0x84598-0x845a0 overlays, @0x84950-0x84978 sprites). FIXED: the planner
  // seeds createLoadedMotionState3().
  assert.equal(createMotionState3().hold, 0, 'scripted reset value stays hold 0 (play-once)');
  assert.equal(createLoadedMotionState3().hold, 1, 'loader default hold = 1 (endless loop)');
  const r0 = MAPS.maps.find((m) => m.id === 0);
  const states = new Map();
  const plans = planRoomSprites3(r0, {
    parseDefinition: (name) => defsMap.get(name) || null,
    containerChildren: () => [{ width: 20, height: 20 }],
    motionStates: states,
  });
  assert.ok(plans.length > 0);
  assert.ok([...states.values()].every((st) => st.hold === 1),
    'FIXED: every seeded placement has hold=1');
  // move back means: createMotionState3() seeds hold 0 -> animations play once
  // and permanently freeze on the last cell.
});

test('defect 6 FIXED: planRoomSprites3 wires the kind-1 overlay half-rate gate to frameCount', () => {
  // Native Objects_drawObject @0x83c1c-0x83c28 gates the kind-1 overlay
  // advance on `MainFrame_Get()->counter & 1` (advance when bit0 clear).
  // FIXED: planRoomSprites3 takes frameCount and derives
  // gateOpen = (frameCount & 1) === 0.
  const wire = Uint8Array.from([
    0x00, 0x01, 0x01, 0x03, // flags/table, 1 action, 1 dir, 3 cells
    0x01, 0x00, 0x00, 0x00, 0x00, // cell 0: one narrow part
    0x01, 0x00, 0x00, 0x00, 0x00, // cell 1
    0x01, 0x00, 0x00, 0x00, 0x00, // cell 2
  ]);
  const room = {
    imageResources: [0, 1],
    sprites: [],
    objects: { default: [], top: [{ offset: 0, resourceIndex: 1, x: 0, y: 0 }], bottom: [] },
  };
  const deps = (frameCount, motionStates) => ({
    parseDefinition: (name) => (name === 'sao/SPR_AO_00' ? wire : null),
    containerChildren: (name) => (name === 'iao/MGR_AO_00' ? [{ width: 10, height: 10 }] : []),
    motionStates, advance: true, frameCount,
  });
  const states = new Map();
  const cellAt = (frameCount) => planRoomSprites3(room, deps(frameCount, states))[0]?.drawnCell;
  assert.equal(cellAt(0), 0, 'even frame: gate open -> draws cell 0 then advances');
  assert.equal(cellAt(1), 1, 'odd frame: gate closed -> draws cell 1, no advance');
  assert.equal(cellAt(2), 1, 'even frame: still cell 1 (the odd frame did not advance)');
  assert.equal(cellAt(3), 2, 'even-frame advance landed on cell 2 for the next odd frame');
  // move back means: gateOpen defaults true always -> the sequence would be
  // 0,1,2,3 (overlays animate at 2x native speed).
});

test('defect 7 FIXED: planRoomSprites3 carries every wide-part field into plan.parts', () => {
  const r0 = MAPS.maps.find((m) => m.id === 0);
  const deps = {
    parseDefinition: (name) => defsMap.get(name) || null,
    containerChildren: () => [{ width: 40, height: 40 }],
  };
  const plans = planRoomSprites3(r0, deps);
  const overlayPlan = plans.find((p) => p.definition === 'sao/SPR_AO_00');
  assert.ok(overlayPlan);

  const part = overlayPlan.parts[0];
  assert.equal(part.op, 'drawEffect');
  assert.equal(part.scale, 7, 'FIXED: scale (blend slot p8>>2) carried');
  assert.equal(part.alpha255, 255, 'FIXED: alpha255 (p7) carried');
  assert.ok(part.effectParams, 'FIXED: effectParams carried');
  assert.equal(part.angle, 0, 'FIXED: angle carried');
  assert.equal(part.transposed, false, 'FIXED: transposed carried');
  assert.equal(part.boxW, 40, 'FIXED: boxW carried');
  assert.equal(part.boxH, 40, 'FIXED: boxH carried');
  assert.equal(part.left, 175, 'FIXED: native centred box carried (not stripped to x/y)');
  assert.equal(part.top, 125, 'FIXED: native centred box carried');
  // move back means: scale/alpha255/effectParams/angle/boxW/boxH are undefined,
  // so no downstream painter could rasterize a wide part natively.
});

test('defect 8 FIXED: boot.js renderRoom plans and paints sprites/overlays with DRAWN counts', () => {
  // Source inspection (the pixel proof lives in
  // tests/rop3-room-paint-built.test.js, which bootstraps the real renderRoom):
  // renderRoom now calls planRoomSprites3, blits wide parts through the shared
  // 565 rasterizer, mirrors narrow parts, and returns spritesDrawn/partsDrawn.
  const src = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop3', 'boot.js'), 'utf8');
  assert.match(src, /planRoomSprites3\(/, 'FIXED: renderRoom plans room sprites');
  assert.match(src, /paintWidePartOp\(ctx, \{ \.\.\.part, leaf565: ROP3_LEAF565 \}, surface, undefined, 'room'\)/,
    'FIXED: wide parts paint through the shared rasterizer with pack 3\'s blending leaf (GM_RevisionAlpha565)');
  // [P3-S21-08] the advance is gated by animateNow (the advanceToken replay
  // rule); a direct oracle call without a token still advances.
  assert.match(src, /if \(animateNow\) roomTick \+= 1/, 'FIXED: renderRoom animates on an explicit tick');
  assert.match(src, /spritesDrawn/, 'FIXED: renderRoom publishes the drawn sprite count');
  assert.match(src, /partsDrawn/, 'FIXED: renderRoom publishes the drawn part count');
  assert.match(src, /drawImageMirror/, 'FIXED: narrow mirror parts blit mirrored (mode 4 = V)');
  // move back means: renderRoom returns only background + raw placement counts
  // and paints ZERO sprites (empty rooms).
});

test('defect 9 FIXED: the room host publishes DRAWN counts so phone cases stop reading metadata', () => {
  // The headless cases rop3-first-room-sprites / rop3-boot-first-room read the
  // canvas dataset. boot.renderRoom now returns real painted counts, and the
  // app.js publish DIFF (recorded in .analysis/rop3/room-paint-build.md) routes
  // them to d.rop3Sprites / d.rop3Parts; the headless DIFF asserts them.
  const src = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop3', 'boot.js'), 'utf8');
  assert.match(src, /spritesDrawn,\n\s*partsDrawn,/,
    'FIXED: renderRoom returns the DRAWN counts (not metadata)');
  const buildDoc = fs.readFileSync(
    path.join(ROOT, '.analysis', 'rop3', 'room-paint-build.md'), 'utf8');
  assert.match(buildDoc, /d\.rop3Sprites = String\(room\.spritesDrawn/,
    'DIFF recorded: app.js publishes the drawn sprite count');
  assert.match(buildDoc, /d\.rop3Parts = String\(room\.partsDrawn/,
    'DIFF recorded: app.js publishes the drawn part count');
  assert.match(buildDoc, /headless DIFF/, 'headless DIFF recorded in the build analysis');
  // move back means: the host publishes raw placement metadata while the canvas
  // has zero sprites (the fake-pass mechanism).
});

test('[P3-C10] the po/ par sprite records parse and pair: SP_getMaxFrame (motion 0, dir 0) and the MGR_PO containers', () => {
  const MAN = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'manifest.json'), 'utf8'));
  const expect = { 'po/SPR_PO_00': 0, 'po/SPR_PO_01': 0, 'po/SPR_PO_02': 0, 'po/SPR_PO_03': 0, 'po/SPR_PO_04': 49, 'po/SPR_PO_05': 33, 'po/SPR_PO_06': 0, 'po/SPR_PO_07': 0 };
  for (const [name, mf] of Object.entries(expect)) {
    assert.equal(getMaxFrame3(parsedRecord(name), 0, 0), mf, `${name}: SP_getMaxFrame = count - 1`);
  }
  for (let i = 0; i < 8; i += 1) {
    const name = `po/MGR_PO_${String(i).padStart(2, '0')}`;
    const rec = MAN.records.find((r) => r.name === name);
    assert.ok(rec, `${name} is a VFS record`);
  }
  const mgr4 = (SPRITES_JSON.sprites || []).filter((s) => s.name === 'po/MGR_PO_04');
  assert.ok(mgr4.length >= 1, 'po/MGR_PO_04 is staged with image children');
});

/* =========================================================================
 * [P3-C09] second-set rooms (signed room byte 100..127) shift kind-3 sprites by +230
 * ========================================================================= */

test('[P3-C09] Map_isSecondSetFile @0x726a4 = s8(map+4) > 99; Objects_loadObject is its only caller (two +230 sites)', () => {
  assert.ok(guestBytes, 'guest3.arm32 binary must exist');
  const W = (a) => u32(guestBytes, a);
  assert.deepEqual([W(0x722c8), W(0x722e0)], [0xe5d01003, 0xe5c21004], 'Map_eventSceneInfo: SCR[3] -> map+4');
  assert.deepEqual([W(0x726b8), W(0x726bc), W(0x726c0), W(0x726c4)], [0xe1d300d4, 0xe3500063, 0xd3a00000, 0xc3a00001]);
  assert.deepEqual([W(0x84798), W(0x8479c), W(0x847a4), W(0x847c4)], [0xebffb7c1, 0xe3500000, 0x128440e6, 0x118340b6], 'pool: addne r4,#0xe6 + strhne');
  assert.deepEqual([W(0x848a4), W(0x848a8), W(0x848b8), W(0x848bc)], [0xebffb77e, 0xe3500000, 0x128330e6, 0x11c930b4], 'placements: addne r3,#0xe6 + strhne [desc,#4]');
  const callers = [];
  for (let a = 0; a + 4 <= 0xa57f0; a += 4) {
    const w = u32(guestBytes, a);
    if ((w & 0x0f000000) !== 0x0b000000 || (w >>> 28) === 0xf) continue; // ARM BL (cond != 0xf)
    if (a + 8 + (((w & 0xffffff) << 8) >> 6) === 0x726a4) callers.push(a);
  }
  assert.deepEqual(callers, [0x84798, 0x848a4]);
});

test('[P3-C09] rop3IsSecondSetRoom / rop3RoomSpritePair: +230 exactly once for signed room bytes 100..127', () => {
  for (const [room, want] of [[0, false], [99, false], [100, true], [121, true], [127, true], [128, false], [255, false], [-1, false], [undefined, false]]) {
    assert.equal(rop3IsSecondSetRoom(room), want, `room ${room}`);
  }
  assert.deepEqual(rop3RoomSpritePair(0, 100), { image: 'ino/MGR_NO_230', definition: 'sno/SPR_NO_230' });
  assert.deepEqual(rop3RoomSpritePair(0, 99), { image: 'ino/MGR_NO_00', definition: 'sno/SPR_NO_00' });
  assert.deepEqual(rop3RoomSpritePair(129, 121), { image: 'ino/MGR_NO_359', definition: 'sno/SPR_NO_359' });
  assert.deepEqual(spriteResourceNames3(8, 100), { definition: 'sno/SPR_NO_238', container: 'ino/MGR_NO_238' });
  assert.deepEqual(spriteResourceNames3(8), { definition: 'sno/SPR_NO_08', container: 'ino/MGR_NO_08' });
});

test('[P3-C09] planRoomSprites3 names the +230 twins in rooms 100/101 (Unicorn Objects_loadObject: MGR_NO_230..238 / 239..243)', () => {
  const deps = { parseDefinition: (n) => defsMap.get(n) || null, containerChildren: () => [{ width: 20, height: 20 }] };
  const plans = (id) => planRoomSprites3(MAPS.maps.find((m) => m.id === id), deps).filter((p) => p.key.startsWith('sp:'));
  assert.deepEqual(plans(100).map((p) => [p.key, p.definition]), [
    ['sp:0:0', 'sno/SPR_NO_230'], ['sp:5:5', 'sno/SPR_NO_235'], ['sp:6:6', 'sno/SPR_NO_236'], ['sp:4:4', 'sno/SPR_NO_234'],
    ['sp:1:1', 'sno/SPR_NO_231'], ['sp:7:7', 'sno/SPR_NO_237'], ['sp:2:2', 'sno/SPR_NO_232'], ['sp:8:8', 'sno/SPR_NO_238'],
    ['sp:3:3', 'sno/SPR_NO_233']]);
  assert.deepEqual(plans(101).map((p) => [p.key, p.definition]), [
    ['sp:5:12', 'sno/SPR_NO_242'], ['sp:4:13', 'sno/SPR_NO_243'], ['sp:2:11', 'sno/SPR_NO_241'],
    ['sp:1:10', 'sno/SPR_NO_240'], ['sp:0:9', 'sno/SPR_NO_239'], ['sp:3:12', 'sno/SPR_NO_242']]);
  for (const p of [...plans(100), ...plans(101)]) assert.equal(p.container, p.definition.replace('sno/SPR_', 'ino/MGR_'));
  assert.deepEqual(plans(0).map((p) => p.definition).sort(), ['sno/SPR_NO_00', 'sno/SPR_NO_01', 'sno/SPR_NO_02', 'sno/SPR_NO_03'], 'first set unchanged');
  let n = 0;
  const rooms = new Set();
  for (const room of MAPS.maps.filter((m) => m.id > 99)) {
    for (const p of planRoomSprites3(room, deps).filter((q) => q.key.startsWith('sp:'))) {
      n += 1;
      rooms.add(room.id);
      assert.ok(Number(p.definition.slice(11)) >= 230, `room ${room.id} ${p.key}: ${p.definition}`);
    }
  }
  assert.deepEqual([n, rooms.size], [143, 17], 'every second-set placement plans a staged +230 twin');
});
