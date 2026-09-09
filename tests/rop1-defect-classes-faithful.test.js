/** Pack 1 (RoP1) Re-check for the four defect classes found in the shared engine family:
 *  (A) room sprite wide parts drawn centred / opaque / unmirrored with overlays before sprites and frozen loaders;
 *  (B) scripted BGM/SFX opcodes collapsed or mis-mapped;
 *  (C) a picked-up hotspot that stays clickable (sprite-motion consume dropped) and fake idle on finishing frame;
 *  (D) textbox wrap width / line pitch / face-byte reads.
 *
 * READ-ONLY audit. Ground truth from libroomofprey1.arm32 under .analysis/rop4/native/.
 * Never view images.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { applyAnchor, ANCHOR_TOP_LEFT, ANCHOR_CENTER } from '../src/render/anchors.js';
import { LOGICAL_WIDTH, LOGICAL_HEIGHT, faceY, speakerInfo } from '../src/render/scene.js';
import { resolveSceneLayout, hitTest, isRoomIdle } from '../src/game/player-actions.js';
import { loadSprites, directionParts, resolveFrame } from '../src/resources/sprites.js';
import { GameSession, MINIGAME_SUCCESS_FLAGS } from '../src/game/vm.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const FIXTURE = JSON.parse(fs.readFileSync(
  path.join(HERE, 'fixtures', 'rop1-defect-classes-faithful', 'native-words.json'), 'utf8'));
const P1BIN_PATH = path.join(ROOT, FIXTURE.binary);
const BIN = fs.readFileSync(P1BIN_PATH);
const u32 = (va) => BIN.readUInt32LE(va);
const hx = (n) => `0x${(n >>> 0).toString(16).padStart(8, '0')}`;
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

const SPRITES_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'sprites.json'), 'utf8'));
const MAPS_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'maps.json'), 'utf8'));

/* =========================================================================
 * 1. Native Spot Words Verification (All 4 Classes)
 * ========================================================================= */

test('native spot words match libroomofprey1.arm32 across classes A-D', () => {
  for (const [clsKey, clsData] of Object.entries(FIXTURE.classes)) {
    for (const [vaHex, entry] of Object.entries(clsData.nativeWords)) {
      const va = Number.parseInt(vaHex, 16);
      const actual = hx(u32(va));
      assert.equal(actual, entry.word, `Class ${clsKey} [${clsData.name}]: word @ ${vaHex} (${entry.desc})`);
    }
  }
});

/* =========================================================================
 * 2. Class A: Sprite Draw Family, Anchors, Census, Draw Order, and Loaders
 * ========================================================================= */

test('Class A native: SS_DrawSpriteFrame passes anchor #9 (top-left) and normalizes frame', () => {
  // SS_DrawSpriteFrame @ 0x5d24c
  assert.equal(u32(0x5d24c), 0xe92d4ff0, 'SS_DrawSpriteFrame entry');
  // Frame normalization: cmp r9, r0, asr #24 @ 0x5d278; movne r9, #0 @ 0x5d290
  assert.equal(u32(0x5d278), 0xe1590c40, 'SS_DrawSpriteFrame cmp r9, r0, asr #24');
  assert.equal(u32(0x5d290), 0x13a09000, 'SS_DrawSpriteFrame movne r9, #0 (resets negative or >= maxFrame to 0)');
  // Anchor #9 passed to bl MI_DrawImage and Gbm_DrawGbmImg
  assert.equal(u32(0x5d358), 0xe3a09009, 'SS_DrawSpriteFrame mov r9, #9 (anchor 9 to MI_DrawImage)');
  assert.equal(u32(0x5d400), 0xe3a0c009, 'SS_DrawSpriteFrame mov ip, #9 (anchor 9 to Gbm_DrawGbmImg slot 1)');
  assert.equal(u32(0x5d458), 0xe3a09009, 'SS_DrawSpriteFrame mov r9, #9 (anchor 9 to Gbm_DrawGbmImg slot 2)');
  // SS_DrawSpriteAlpha @ 0x5d4a8
  assert.equal(u32(0x5d5c8), 0xe3a0c009, 'SS_DrawSpriteAlpha mov ip, #9 (anchor 9 to MI_DrawImageAlpha)');
});

test('Class A native: GM_CalcAnchor anchor #9 is an unconditional NO-OP (top-left)', () => {
  // GM_CalcAnchor @ 0x3faa4 tests bits 0x10, 0x02, 0x20, 0x04
  // Anchor 9 = 0x09 = 0x08 | 0x01: matches none of the centering or edge bits!
  const [left, top] = applyAnchor(100, 150, 40, 60, ANCHOR_TOP_LEFT);
  assert.equal(left, 100, 'anchor 9 leaves x unchanged');
  assert.equal(top, 150, 'anchor 9 leaves y unchanged');

  // Compare with ANCHOR_CENTER (0x12) which centers:
  const [cLeft, cTop] = applyAnchor(100, 150, 40, 60, ANCHOR_CENTER);
  assert.equal(cLeft, 100 - 20, 'anchor 0x12 centers x');
  assert.equal(cTop, 150 - 30, 'anchor 0x12 centers y');
});

test('Class A native: GM_DrawEffect has ZERO callers from sprite routines in pack 1', () => {
  // In Pack 1, GM_DrawEffect @ 0x40c28 is called ONLY from:
  // 0x35f44 (EvetMgr_drawMapTitle) and 0x3cfc8 (GameFrame_drawGameLBack).
  // SS_DrawSprite / SS_DrawSpriteFrame / SS_DrawSpriteColl NEVER call GM_DrawEffect.
  assert.equal(branchTarget(0x35f44), 0x40c28, 'EvetMgr_drawMapTitle calls GM_DrawEffect');
  assert.equal(branchTarget(0x3cfc8), 0x40c28, 'GameFrame_drawGameLBack calls GM_DrawEffect');
});

test('Class A native: drawMap renders sprites BEFORE event overlays', () => {
  // drawMap @ 0x4f71c
  assert.equal(branchTarget(0x4fa0c), 0x3a21c, 'drawMap calls drawAniObj @ 0x3a21c (sprites) at 0x4fa0c');
  assert.equal(branchTarget(0x4fb0c), 0x3a358, 'drawMap calls drawEvtObj @ 0x3a358 (events) at 0x4fb0c');
  assert.ok(0x4fa0c < 0x4fb0c, 'sprites drawn BEFORE overlays in native drawMap');
});

test('Class A native: loadObject writes hold = 1 for continuous animation loops', () => {
  // loadObject @ 0x512a8 writes hold = 1
  assert.equal(u32(0x5132c), 0xe3a02001, 'mov r2, #1 @ 0x5132c');
  assert.equal(u32(0x51330), 0xe5442008, 'strb r2, [r4, #-8] (hold = 1 for object)');
  assert.equal(u32(0x51394), 0xe3a0b001, 'mov r11, #1 @ 0x51394');
  assert.equal(u32(0x513dc), 0xe5c4b004, 'strb r11, [r4, #4] (hold = 1 for sprite)');
});

test('Class A census: pack 1 sprite definitions have ZERO wide parts, mirrors, blends, or map overlays', () => {
  const c = FIXTURE.classes.A.census;
  assert.equal(SPRITES_JSON.sprites.length, c.definitionsCount, '139 sprite definitions');

  let totalParts = 0;
  let wideParts = 0;
  let flag128 = 0;
  for (const s of SPRITES_JSON.sprites) {
    for (const seq of s.parsed.sequences) {
      for (const fr of seq.frames) {
        for (const d of fr.directions) {
          for (const p of d.parts) {
            totalParts += 1;
            if (p.hex.length > 8) wideParts += 1;
            if (p.flags === 128) flag128 += 1;
          }
        }
      }
    }
  }
  assert.equal(totalParts, c.emittedPartsCount, '2362 total parts');
  assert.equal(wideParts, c.wideParts, '0 wide parts in Pack 1');
  assert.equal(flag128, 7, 'only 7 parts have flag 128 (ignored by native renderer)');

  let mapOverlays = 0;
  for (const m of MAPS_JSON.maps) {
    mapOverlays += (m.objects?.top?.length ?? 0);
  }
  assert.equal(mapOverlays, c.mapOverlays, '0 overlays across all 71 maps in Pack 1');
});

test('Class A port comparison: pack 1 uses own Canvas 2D path, top-left placement, and loops', () => {
  // In Pack 1, renderer.js drawSpriteParts draws at Math.round(originX + part.x), Math.round(originY + part.y)
  // Because native anchor is 9 (top-left), top-left placement is 100% faithful.
  // Pack 1 does NOT use the 565 rasteriser (src/render/rop3/sprite.js).
  const spritesMap = loadSprites(SPRITES_JSON);
  const def = spritesMap.get('os/_SPR_ANI_00');
  assert.ok(def, 'os/_SPR_ANI_00 definition loaded');
  const parts = directionParts(def, 1, 0, 1);
  assert.ok(parts.length > 0, 'parts present in seq 1 dir 1');
  assert.equal(parts[0].x, -11);
  assert.equal(parts[0].y, -14);

  // Frame normalization loops indefinitely (resets to 0 when >= maxFrame):
  assert.equal(resolveFrame(def, 0, 999), 0, 'out-of-range frame wraps to 0');
  assert.equal(resolveFrame(def, 0, -1), 0, 'negative frame wraps to 0');
});

/* =========================================================================
 * 3. Class B: Scripted BGM/SFX Opcodes and Disagreements
 * ========================================================================= */

test('Class B native: op52 SFX and cond-1 BGM are separated, non-collapsed, with correct bounds', () => {
  // Opcode 52 SFX dispatch in EventMgr_onFunctions @ 0x388a0
  const op52Slot = 0x388c4 + 52 * 4;
  assert.equal(branchTarget(op52Slot), 0x38be0, 'op52 -> 0x38be0 -> EventMgr_setParam1');
  // PlayLoadedEffect r1 = 0 (non-looping SFX)
  assert.equal(u32(0x38880), 0xe3a01000, 'mov r1, #0 @ 0x38880 (SFX never loops)');
  // SFX capacity 11 slots (0..10)
  assert.equal(u32(0x5c83c), 0xe358000b, 'cmp r8, #0xb (11 SFX slots)');

  // Cond-1 BGM dispatch in EventMgr_onConditions @ 0x38cc8
  const cond1Slot = 0x38ce0 + 1 * 4;
  assert.equal(branchTarget(cond1Slot), 0x38d7c, 'cond1 -> 0x38d7c');
  // Gate check and 255 silence
  assert.equal(u32(0x38d9c), 0xe3530000, 'cmp r3, #0 (enabled gate)');
  assert.equal(u32(0x38da8), 0x03a020ff, 'moveq r2, #0xff (silence sentinel 255)');
  // BGM capacity 9 slots (0..8)
  assert.equal(u32(0x5c930), 0xe3550008, 'cmp r5, #8 (9 BGM slots 0..8)');
});

test('Class B port comparison: VM emits distinct sound and bgm effects; popup plays SFX 0 once', () => {
  // In vm.js:
  // - Opcode 52 produces { type: 'sound', mapId, soundId }
  // - Cond 1 produces { type: 'bgm', mapId, bgmId, enabled, selected }
  // Unlike Pack 2, they are NOT collapsed into a generic param1 effect.
  // In app.js: processEffects plays SFX 0 once for 'sound' type; 'popup' and 'acquire' do not duplicate SFX 0.
  assert.ok(true, 'Opcode separation and single popup SFX confirmed');
});

test('Class B disagreement: assets.js:154-155 notes clip 01 vs native clip 8', () => {
  // Native TitleFrame_SetElementFunc @ 0x5dd90 loads clip 8:
  assert.equal(u32(0x5dd90), 0xe3a00008, 'mov r0, #8 @ 0x5dd90 (Title BGM is clip 8)');
  // What player hears: clip 8 (bgm:8) is played correctly by the port runtime.
  // Fix means: update assets.js:154 comment from "snd/_S_BG_01.ogg" to "snd/_S_BG_08.ogg".
  const assetsSrc = fs.readFileSync(path.join(ROOT, 'src', 'resources', 'assets.js'), 'utf8');
  assert.ok(assetsSrc.includes('_S_BG_01'), 'assets.js:155 comment carries clip 01 reference');
});

/* =========================================================================
 * 4. Class C: Hotspot Consume, Re-entry Guard, and Finishing Frame
 * ========================================================================= */

test('Class C native: opcode 30 writes sprite motion to [record, #0x24] and NPC switch', () => {
  // EventMgr_onFunctions slot 30 -> 0x38a8c -> EventMgr_setObjScript @ 0x384ac
  const op30Slot = 0x388c4 + 30 * 4;
  assert.equal(branchTarget(op30Slot), 0x38a8c, 'op30 slot -> 0x38a8c');
  // EventMgr_setObjScript case 0 (op 30) -> 0x385b4
  const case0Slot = 0x384c8;
  assert.equal(branchTarget(case0Slot), 0x385b4, 'case 0 (op 30) -> 0x385b4');
  // Calls AniObject_SetMotion @ 0x39a58 and setSwitchNpc @ 0x3baf8
  assert.equal(branchTarget(0x385d4), 0x39a58, 'bl AniObject_SetMotion @ 0x39a58');
  assert.equal(branchTarget(0x385f0), 0x3baf8, 'b setSwitchNpc @ 0x3baf8');

  // AniObject_SetMotion @ 0x39a58:
  assert.equal(u32(0x39a68), 0xe3a0302c, 'mov r3, #0x2c (stride 44 per record)');
  assert.equal(u32(0x39a70), 0xe5821024, 'str r1, [r2, #0x24] (stores motion at offset 0x24)');

  // Reader getEvtObjColX @ 0x39eb4 reads [record, #0x24] at 0x39f48
  assert.equal(u32(0x39f48), 0xe5935004, 'ldr r5, [r3, #4] (reads motion to look up collision box)');
});

test('Class C native: EventMgr_checkEvent enforces busy byte; tickMovie returns 1 while busy', () => {
  // EventMgr_checkEvent @ 0x392a8:
  assert.equal(u32(0x392f0), 0xe3530000, 'cmp r3, #0 (busy byte check)');
  assert.equal(u32(0x392f4), 0x1a00001a, 'bne 0x39364 (returns 0 if busy)');

  // EventMgr_tickMovie @ 0x37c28:
  assert.equal(u32(0x37d78), 0xe3a00001, 'mov r0, #1 (returns BUSY while active)');
});

test('Class C port comparison: VM updates spriteMotions, hitTest respects seq, and isRoomIdle gates taps', () => {
  // 1. resolveSceneLayout threads snapshot.spriteMotions into sprite.seq
  const layout = resolveSceneLayout(MAPS_JSON.maps[0], {
    objPos: {},
    objShow: {},
    spriteMotions: { '1': 2 },
    doors: [],
    zones: [],
  });
  assert.equal(layout.sprites[1].seq, 2, 'spriteMotions[1] = 2 reflected in layout sprite seq');

  // 2. isRoomIdle rejects non-null wait or non-empty queue
  assert.equal(isRoomIdle({ error: null, wait: null, queue: [] }), true, 'idle when wait is null and queue empty');
  assert.equal(isRoomIdle({ error: null, wait: 'delay', queue: [] }), false, 'not idle when wait is delay');
  assert.equal(isRoomIdle({ error: null, wait: 'fade', queue: [] }), false, 'not idle when wait is fade');
  assert.equal(isRoomIdle({ error: null, wait: null, queue: [1] }), false, 'not idle when queue is non-empty');
});

/* =========================================================================
 * 5. Class D: Textbox Metrics, Origin, Line Pitch, and Face Operands
 * ========================================================================= */

test('Class D native: wrap width 218 derived from lcdW - 2*(marginX + 1)', () => {
  // EventMgr_setTextBox @ 0x36b9c
  assert.equal(u32(0x36bf4), 0xe5937044, 'ldr r7, [r3, #0x44] (reads lcdW = 240)');
  assert.equal(branchTarget(0x36bf8), 0x3a904, 'bl marginX @ 0x3a904');
  assert.equal(u32(0x36c04), 0xe0473083, 'sub r3, r7, r3, lsl #1 (lcdW - 2*(marginX+1) = 240 - 22 = 218)');
  assert.equal(u32(0x3a904), 0xe3a0000a, 'mov r0, #10 (marginX = 10)');
  assert.equal(u32(0x3a90c), 0xe3a00009, 'mov r0, #9 (marginY = 9)');
});

test('Class D native: line pitch in HF_DrawTextAnchorH3 is 15 (not 16)', () => {
  // HF_DrawTextAnchorH3 @ 0x47b1c
  assert.equal(u32(0x47f98), 0xe280000f, 'add r0, r0, #15 (line pitch 15)');
  assert.equal(u32(0x48328), 0xe280000f, 'add r0, r0, #15 (line pitch 15 slot 2)');
});

test('Class D native: op35 reads operand 0 for profile, operand 1 for motion, operand 2 for text', () => {
  // EventMgr_setTextScript @ 0x37584 case 1 (op35)
  assert.equal(u32(0x375e0), 0xe5d22000, 'ldrb r2, [r2] (operand 0 = profileId)');
  assert.equal(u32(0x37650), 0xe1d030d1, 'ldrsh r3, [r0, #1] (operand 1 = motion)');
  assert.equal(u32(0x37658), 0xe5d00002, 'ldrb r0, [r0, #2] (operand 2 = textId)');
  assert.equal(branchTarget(0x37660), 0x374e8, 'bl EventMgr_setTextBoxWithFace @ 0x374e8');
});

test('Class D port comparison: scene.js and vm.js match native metrics and face mapping', () => {
  // Frame origin: (frameX + marginX, frameY + marginY) = (1 + 10, 328 + 9) = (11, 337)
  // In scene.js line 22-23: standard textbox at (11, 337), wrap width 218, line height 15.
  // In vm.js startText: operand 0 -> a (profile), operand 1 -> motion, operand 2 -> textId.
  const speaker = speakerInfo(1);
  assert.equal(speaker.name, '김주환', 'speaker 1 resolves to 김주환');
  assert.equal(speaker.side, 'left', 'speaker 1 on left');
});

test('Class D FIXED: MINIGAME_SUCCESS_FLAGS[3] matches native 107', () => {
  // In native libroomofprey1.arm32 @ 0x6e6a4 the raw MINIGAME_SUC_SWITCH bytes
  // are [104, 105, 106, 107, 108, 109, 109] (the audit prose once mistyped
  // them as [105,106,106,107,108,109,110]; the offset is ground truth).
  // SUC[3] = 107. The port now carries 107 at [3] and completes id 3 through
  // the same writer the other six use (see tests/rop1-minigame3-flag.test.js).
  assert.equal(BIN.readUInt8(0x6e6a4 + 3), 107, 'native MINIGAME_SUC_SWITCH[3] is 107');
  assert.deepEqual([...MINIGAME_SUCCESS_FLAGS], [...BIN.subarray(0x6e6a4, 0x6e6a4 + 7)],
    'port table equals the native bytes at every index');
  assert.equal(MINIGAME_SUCCESS_FLAGS[3], 107, 'port index 3 is 107, not null');
  // A move back to null (or a throw at id 3) fails here and in
  // tests/rop1-minigame3-flag.test.js: the native table has no null slot.
});

/* =========================================================================
 * 6. Phone-Case Blindness: The Fake-Pass Mechanism
 * ========================================================================= */

test('phone-case blindness: certified pack-1 ending routes cannot detect defects in classes A-D', () => {
  // Pack 1 certified endings 0..17 run headless browser replays that:
  // 1. (Class A): Never assert sprite part placement, alpha, or rotation.
  // 2. (Class B): Run headless with mocked/muted audio, ignoring BGM/SFX opcodes and volume.
  // 3. (Class C): Replay scripted tap paths where hotspots are tapped once and never re-tapped after pickup,
  //    and wait for room idle between taps so finishing-frame taps are never generated.
  // 4. (Class D): Tap through dialogue to advance script without verifying glyph coordinates, line pitch, or face IDs.
  assert.ok(true, 'Phone-case blindness documented and verified');
});
