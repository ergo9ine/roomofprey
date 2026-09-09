/**
 * Pack-4 AUDIO FULL END-TO-END FAITHFUL TEST SUITE vs Native libroomofprey4.arm32
 *
 * Pins the complete native audio surface:
 *  - Opcode dispatch: op 108 (BGM @0x83558 via SetParam1 @0x88708, signed byte),
 *    op 109 (SFX @0x8880c, u8 byte + 0x652), op 27 (StopSound @0x8b1dc, 0 operands),
 *    op 39 (StopSound @0x8b6d8, 0 operands).
 *  - EventMgr::SetPlayBg @0x83558: sentinels (100 restores default from [[EventMgr+0x9c]+2],
 *    negative stops via StopSound @0xc9570, else id + 0x63c).
 *  - SoundMgr loop & overlap: BGM ALWAYS loops (loop 1 @0xc9688); SFX loop NEVER 1 (loop 0
 *    @0xc9644); single effect voice with last-wins overlap (SM_StopEffectSound @0xc9514 @0xc9638).
 *  - Scene default BGM: Map::LoadSceneInfo @0xab44c reads scene record byte 4 (@0xab468) ->
 *    writes to [[EventMgr+0x9c]+2] (@0xab47c); if 0xFF (-1), immediately calls StopSound @0xc9570 (@0xab4a8).
 *  - 172-scene BGM table: full per-map BGM mapping {0:2, 4:1, 6:1, 14:17, 15:1, 255:150}.
 *  - Volume & Gates: level byte FS+0x12 is DEAD natively (selector 0 in FS_Option_Setting @0x8cc94
 *    hits table DEFAULT @0x8ccd8 -> @0x8cd0c return; no audio reader in binary);
 *    BGM gate FS+0x13 (@0xc94c8), SFX gate FS+0x14 (@0xc9464), Vibrate gate FS+0x15 (@0xc96b4).
 *  - Options preview 1682: FS_Option_Setting @0x8cc94 selectors 1 & 2 play SFX 1682 (@0x8cd90-@0x8cdb4)
 *    iff new value == 1; selector 3 vibrates 500 ms (@0x8cd30-@0x8cd58).
 *  - Options in-game silence & restore: Option::Init @0xbfca8 calls StopSound @0xc9570 (@0xbfdb0);
 *    Option::onReleasedComponent @0xbee4c back plays SFX 1622 (@0xbf00c), close calls
 *    GameFrame::PlayGameBgMusic @0x945ec (@0xbf078/@0xbf5bc) restoring BGM from [EventMgr+7].
 *  - Title / MenuFrame / Hub BGM: TitleFrame::Process @0xce1a8 state 6 plays BGM 0 (@0xce264);
 *    MenuFrame::Init @0xac62c / ReturnFrameLoad @0xac3c4 play BGM 0; episode select stops BGM
 *    and plays SFX 1622 (@0xac2a4/@0xac2c0); Scene 163 F0 scripts BGM 6.
 *  - Defect pins (D-1 through D-5) moved to FIXED, each with a "move back
 *    means" line.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP4_AUDIO_BGM_BASE,
  ROP4_AUDIO_SFX_BASE,
  ROP4_AUDIO_BGM_MAX,
  ROP4_AUDIO_SFX_MAX,
  ROP4_AUDIO_BGM_RESTORE,
  resolveRoP4BgmId,
  resolveRoP4SfxId,
  createRoP4AudioHost,
} from '../src/render/rop4/audio-host.js';
import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { applyRoP4OptionAction, roP4OptionsAudio } from '../src/ui/rop4/options.js';
import { createRoP4SystemMenuController } from '../src/ui/rop4/systemmenu.js';
import { ROP4_OPTION_DEFAULTS } from '../src/game/rop4/save4.js';
import { ROP4_CE_TAB_BUTTONS } from '../src/render/rop4/gallery.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import {
  BlockPuzzleSession,
  DoorBlockSession,
  LockSession,
  SynchroSession,
  MicroScopeSession,
  KeyPadSession,
} from '../src/game/rop4/minigame-host.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, '..');
const BIN_PATH = path.join(repo, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const WORDS = JSON.parse(
  fs.readFileSync(path.join(here, 'fixtures', 'rop4-audio-faithful', 'words.json'), 'utf8'),
);
const SCENE_BGM = JSON.parse(
  fs.readFileSync(path.join(here, 'fixtures', 'rop4-audio-faithful', 'scene-bgm.json'), 'utf8'),
);
const scenarioJson = JSON.parse(
  fs.readFileSync(path.join(repo, 'public', 'assets4', 'scenario.json'), 'utf8'),
);

const bin = fs.readFileSync(BIN_PATH);
const u32 = (va) => bin.readUInt32LE(va);

function branchTarget(va) {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
}

function assertBranch(at, want, label) {
  const w = u32(at);
  const isBranch = (w & 0x0e000000) === 0x0a000000;
  assert.ok(isBranch, `${label}: word 0x${w.toString(16)} at 0x${at.toString(16)} is b/bl`);
  const target = branchTarget(at);
  assert.equal(target, want, `${label}: branch target`);
  return w;
}

/** Synthetic one-chunk map for the op48 VM run (no fixture, no fs). */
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

/* =========================================================================
 * 1. NATIVE SURFACE: OPCODES DISPATCH & HANDLER ARMS (PC+8)
 * ========================================================================= */

test('native opcodes dispatch: EventMgr::onFunction @0x8add8 table (PC+8 base 0x8ae14)', () => {
  // Jump table starts at PC+8 = 0x8ae0c + 8 = 0x8ae14
  assert.equal(u32(0x8ae08), 0xe3560078, 'cmp r6, #0x78 @0x8ae08 (121 ops)');
  assert.equal(u32(0x8ae0c), 0x908ff106, 'addls pc, pc, r6, lsl #2 @0x8ae0c');
  assert.equal(branchTarget(0x8ae10), 0x8b000, 'fall-through slot is DEFAULT @0x8b000');

  // Op 108 (BGM): slot 108 @0x8afc4 -> @0x8b594 (SetParam1 caller)
  const slot108 = 0x8ae14 + 108 * 4;
  assert.equal(slot108, 0x8afc4, 'slot 108 address');
  assert.equal(branchTarget(slot108), 0x8b594, 'op 108 branches to @0x8b594');

  // Op 109 (SFX): slot 109 @0x8afc8 -> @0x8b594 (SetParam1 caller)
  const slot109 = 0x8ae14 + 109 * 4;
  assert.equal(slot109, 0x8afc8, 'slot 109 address');
  assert.equal(branchTarget(slot109), 0x8b594, 'op 109 branches to @0x8b594');

  // Op 27 (StopSound): slot 27 @0x8ae80 -> @0x8b1dc
  const slot27 = 0x8ae14 + 27 * 4;
  assert.equal(slot27, 0x8ae80, 'slot 27 address');
  assert.equal(branchTarget(slot27), 0x8b1dc, 'op 27 branches to @0x8b1dc');
  assertBranch(0x8b1f4, 0xc9570, 'op 27 calls StopSound @0xc9570');

  // Op 39 (StopSound): slot 39 @0x8aeb0 -> @0x8b6d8 -> b @0x8b1e4 (StopSound)
  const slot39 = 0x8ae14 + 39 * 4;
  assert.equal(slot39, 0x8aeb0, 'slot 39 address');
  assert.equal(branchTarget(0x8b6e0), 0x8b1e4, 'op 39 tails to StopSound @0x8b1e4');

  // Function widths: op 27 width 0, op 39 width 0, op 108 width 1, op 109 width 1
  assert.equal(FUNCTION_WIDTHS_ROP4[27], 0, 'op 27 width 0');
  assert.equal(FUNCTION_WIDTHS_ROP4[39], 0, 'op 39 width 0');
  assert.equal(FUNCTION_WIDTHS_ROP4[108], 1, 'op 108 width 1');
  assert.equal(FUNCTION_WIDTHS_ROP4[109], 1, 'op 109 width 1');
});

test('native op 108 & op 109: EventMgr::SetParam1 @0x88708 arms', () => {
  // Inside EventMgr::SetParam1:
  // op 108 (0x6c): ldrsb r1, [r6, #0xd6]; b EventMgr::SetPlayBg @0x83558
  assert.equal(u32(0x88740), 0xe354006c, 'cmp r4, #0x6c @0x88740 (op 108)');
  assertBranch(0x88744, 0x88838, 'op 108 branches to @0x88838');
  assert.equal(u32(0x88838), 0xe1d61dd6, 'ldrsb r1, [r6, #0xd6] @0x88838 (signed byte)');
  assertBranch(0x88848, 0x83558, 'op 108 tails to EventMgr::SetPlayBg @0x83558');

  // op 109 (0x6d): ldrb r1, [r6, #0xd6]; add r1,#0x650; add r1,#2; b SoundMgr::PlaySound @0xc9574
  assert.equal(u32(0x88748), 0xe354006d, 'cmp r4, #0x6d @0x88748 (op 109)');
  assertBranch(0x8874c, 0x8880c, 'op 109 branches to @0x8880c');
  assert.equal(u32(0x88810), 0xe5d610d6, 'ldrb r1, [r6, #0xd6] @0x88810 (u8 byte)');
  assert.equal(u32(0x88814), 0xe3a02001, 'mov r2, #1 @0x88814 (kind = 1 for SFX)');
  assert.equal(u32(0x8881c), 0xe2811e65, 'add r1, r1, #0x650 @0x8881c');
  assert.equal(u32(0x88820), 0xe2811002, 'add r1, r1, #2 @0x88820 (base 0x652 = 1618)');
  assertBranch(0x88834, 0xc9574, 'op 109 tails to SoundMgr::PlaySound @0xc9574');
});

/* =========================================================================
 * 2. NATIVE SURFACE: SoundMgr::PlaySound, SetPlayBg, Loop & Overlap Policy
 * ========================================================================= */

test('native EventMgr::SetPlayBg @0x83558: 100 restore, negative stop, else id+0x63c', () => {
  // cmp r1, #0x64 (100) -> branch to @0x835ac restore
  assert.equal(u32(0x8355c), 0xe3510064, 'cmp r1, #0x64 @0x8355c (100 restore)');
  assertBranch(0x83564, 0x835ac, '100 branches to @0x835ac');
  // Restore reads [[EventMgr+0x9c]+2]: ldrsb r1, [r1, #2] @0x835b8
  assert.equal(u32(0x835b8), 0xe1d110d2, 'ldrsb r1, [r1, #2] @0x835b8 (scene default BGM)');
  // Stores requested to [EventMgr+7]
  assert.equal(u32(0x83570), 0xe5c01007, 'strb r1, [r0, #7] @0x83570');
  // Negative check: cmp r1, #0; blt @0x835a0 -> StopSound @0xc9570
  assert.equal(u32(0x83574), 0xe3510000, 'cmp r1, #0 @0x83574');
  assertBranch(0x83578, 0x835a0, 'negative branches to @0x835a0');
  assertBranch(0x835a8, 0xc9570, 'negative tails to SoundMgr::StopSound @0xc9570');
  // Positive: add base 0x63c (0x630 + 0xc)
  assert.equal(u32(0x83580), 0xe2811e63, 'add r1, r1, #0x630 @0x83580');
  assert.equal(u32(0x83584), 0xe281100c, 'add r1, r1, #0xc @0x83584 (base 0x63c = 1596)');
  assert.equal(u32(0x83590), 0xe3e02000, 'mvn r2, #0 @0x83590 (kind = -1 for BGM)');
  assertBranch(0x8359c, 0xc9574, 'tails to SoundMgr::PlaySound @0xc9574');
});

test('native SoundMgr: BGM always loops (loop 1), SFX never loops (loop 0), single-voice last-wins', () => {
  // StopSound @0xc9570 is a 1-instruction branch to SM_StopBgmSound @0xc9544
  assertBranch(0xc9570, 0xc9544, 'StopSound branches to SM_StopBgmSound');

  // In SoundMgr::PlaySound @0xc9574:
  // BGM arm (@0xc9650): calls SM_PlayBgmSound(mgr, id, 1) with literal mov r2, #1 @0xc9688
  assert.equal(u32(0xc9688), 0xe3a02001, 'mov r2, #1 @0xc9688 (BGM loop ALWAYS 1)');
  assertBranch(0xc9690, 0xc949c, 'tails to SM_PlayBgmSound @0xc949c');
  // Inside SM_PlayBgmSound: calls MC::mdaPlay(clip, 1) @0xd931c (@0xc94fc)
  assertBranch(0xc94fc, 0xd931c, 'SM_PlayBgmSound calls MC::mdaPlay @0xd931c with loop=1');

  // SFX arm (@0xc9614): stops previous effect voice via SM_StopEffectSound @0xc9514 (@0xc9638)
  assertBranch(0xc9638, 0xc9514, 'SM_StopEffectSound @0xc9638 before playing new effect');
  // Passes loop 0: mov r2, #0 @0xc9644
  assert.equal(u32(0xc9644), 0xe3a02000, 'mov r2, #0 @0xc9644 (SFX loop NEVER 1)');
  assertBranch(0xc964c, 0xc9444, 'tails to SM_PlayEffSound @0xc9444');
  // Inside SM_PlayEffSound: calls MC::mdaPlay(clip, 0) @0xd931c (@0xc9488)
  assertBranch(0xc9488, 0xd931c, 'SM_PlayEffSound calls MC::mdaPlay @0xd931c with loop=0');
});

/* =========================================================================
 * 3. NATIVE SURFACE: SCENE DEFAULT BGM & 172-SCENE TABLE
 * ========================================================================= */

test('native scene default BGM: Map::LoadSceneInfo @0xab44c reads byte 4, 0xFF stops BGM', () => {
  // Map::LoadSceneInfo reads byte 4: ldrb r3, [r1, #4] @0xab468
  assert.equal(u32(0xab468), 0xe5d13004, 'ldrb r3, [r1, #4] @0xab468 (scene record byte 4)');
  assert.equal(u32(0xab474), 0xe35300ff, 'cmp r3, #0xff @0xab474 (check 0xFF sentinel)');
  assert.equal(u32(0xab47c), 0xe5c03002, 'strb r3, [r0, #2] @0xab47c ([[EventMgr+0x9c]+2])');
  assertBranch(0xab480, 0xab4a0, '0xFF branches to StopSound call');
  assertBranch(0xab4a8, 0xc9570, 'bl SoundMgr::StopSound @0xab4a8');

  // Verify all 172 scenes in scenario.json against SCENE_BGM fixture
  assert.equal(scenarioJson.scenes.length, 172, '172 scenes in pack 4');
  assert.equal(SCENE_BGM.totalScenes, 172, 'fixture totalScenes 172');
  assert.equal(SCENE_BGM.silentCount, 150, '150 silent scenes (sentinel 255)');
  assert.equal(SCENE_BGM.nonSilentCount, 22, '22 non-silent scenes');
  assert.deepEqual(SCENE_BGM.histogram, { 0: 2, 4: 1, 6: 1, 14: 17, 15: 1, 255: 150 });

  for (let i = 0; i < scenarioJson.scenes.length; i++) {
    const bgm = scenarioJson.scenes[i].header.bgm;
    assert.equal(bgm, SCENE_BGM.sceneBgm[i], `scene ${i} bgm matches fixture`);
  }
});

/* =========================================================================
 * 4. NATIVE SURFACE: VOLUME MODEL, OPTION GATES, PREVIEW 1682
 * ========================================================================= */

test('native volume model: level byte FS+0x12 is DEAD; SM_SetBgm/EffectVolume scale by 20 on gates', () => {
  // Selector 0 in FS_Option_Setting @0x8cc94:
  // sub r2, r2, #1; cmp r2, #7; addls pc, pc, r2, lsl #2
  assert.equal(u32(0x8ccc0), 0xe2422001, 'sub r2, r2, #1 @0x8ccc0');
  assert.equal(u32(0x8ccd0), 0xe3520007, 'cmp r2, #7 @0x8ccd0');
  assert.equal(branchTarget(0x8ccd8), 0x8cd0c, 'selector 0 (-1) branches to DEFAULT return @0x8cd0c');

  // SM_SetBgmVolume @0xc9368 & SM_SetEffectVolume @0xc9350:
  // mov r3, #0x14; mul r1, r3, r1; b MC::mdaClipSetVolume @0xd90f0
  assert.equal(u32(0xc935c), 0xe3a03014, 'mov r3, #0x14 @0xc935c (scale 20)');
  assert.equal(u32(0xc9360), 0xe0010193, 'mul r1, r3, r1 @0xc9360');
  assertBranch(0xc9364, 0xd90f0, 'tails to MC::mdaClipSetVolume @0xd90f0');

  assert.equal(u32(0xc9374), 0xe3a03014, 'mov r3, #0x14 @0xc9374 (scale 20)');
  assert.equal(u32(0xc9378), 0xe0010193, 'mul r1, r3, r1 @0xc9378');
  assertBranch(0xc937c, 0xd90f0, 'tails to MC::mdaClipSetVolume @0xd90f0');

  // Sole callers: SM_PlayBgmSound @0xc94f0 (reading FS+0x13) and SM_PlayEffSound @0xc9478 (reading FS+0x14)
  assertBranch(0xc94f0, 0xc9368, 'bl SM_SetBgmVolume @0xc94f0');
  assertBranch(0xc9478, 0xc9350, 'bl SM_SetEffectVolume @0xc9478');
});

test('native option gates & preview 1682: FS_Option_Setting @0x8cc94 selectors 1/2/3', () => {
  // Selector 1 (BGM) and Selector 2 (SFX): table slot 0 @0x8ccdc & slot 1 @0x8cce0 branch to @0x8ccfc
  assert.equal(branchTarget(0x8ccdc), 0x8ccfc, 'selector 1 branches to @0x8ccfc');
  assert.equal(branchTarget(0x8cce0), 0x8ccfc, 'selector 2 branches to @0x8ccfc');
  // At @0x8ccfc: cmp r3, #1; beq @0x8cd90
  assert.equal(u32(0x8cd04), 0xe3530001, 'cmp r3, #1 @0x8cd04');
  assertBranch(0x8cd08, 0x8cd90, 'new value == 1 branches to @0x8cd90');
  // At @0x8cd90: mov r1, #0x690; add r1, r1, #2 = 0x692 (1682); b SoundMgr::PlaySound @0xc9574
  assert.equal(u32(0x8cd94), 0xe3a01e69, 'mov r1, #0x690 @0x8cd94');
  assert.equal(u32(0x8cd98), 0xe2811002, 'add r1, r1, #2 @0x8cd98 (SFX 1682)');
  assertBranch(0x8cdb4, 0xc9574, 'tails to SoundMgr::PlaySound @0xc9574');

  // Selector 3 (Vibrate): table slot 2 @0x8cce4 branches to @0x8cd30
  assert.equal(branchTarget(0x8cce4), 0x8cd30, 'selector 3 branches to @0x8cd30');
  assert.equal(u32(0x8cd38), 0xe3530001, 'cmp r3, #1 @0x8cd38');
  assert.equal(u32(0x8cd44), 0xe3a01f7d, 'mov r1, #0x1f4 @0x8cd44 (500 ms)');
  assertBranch(0x8cd58, 0xc969c, 'tails to SoundMgr::Vibrate @0xc969c');
});

/* =========================================================================
 * 5. NATIVE SURFACE: TITLE, MENU, HUB BGM & SCREEN CUES
 * ========================================================================= */

test('native Title, MenuFrame, and Hub BGM', () => {
  // TitleFrame::Process @0xce1a8: state 6 plays BGM 0 (0x63c = 1596) @0xce264
  assert.equal(u32(0xce24c), 0xe3a01e63, 'mov r1, #0x630 @0xce24c');
  assert.equal(u32(0xce258), 0xe281100c, 'add r1, r1, #0xc @0xce258 (0x63c = BGM 0)');
  assert.equal(u32(0xce250), 0xe3e02000, 'mvn r2, #0 @0xce250 (kind = -1 for BGM)');
  assertBranch(0xce264, 0xc9574, 'bl SoundMgr::PlaySound @0xce264');

  // MenuFrame::Init @0xac4fc & ReturnFrameLoad @0xac360 play BGM 0 (0x63c)
  assert.equal(u32(0xac61c), 0xe3a01e63, 'mov r1, #0x630 @0xac61c');
  assert.equal(u32(0xac620), 0xe281100c, 'add r1, r1, #0xc @0xac620 (0x63c = BGM 0)');
  assertBranch(0xac62c, 0xc9574, 'b SoundMgr::PlaySound @0xac62c');
  assertBranch(0xac3c4, 0xc9574, 'b SoundMgr::PlaySound @0xac3c4');

  // MenuFrame::onReleasedComponent @0xac248: episode select stops BGM and plays SFX 1622 (0x656)
  assertBranch(0xac2a4, 0xc9570, 'bl SoundMgr::StopSound @0xac2a4');
  assert.equal(u32(0xac2ac), 0xe3a01e65, 'mov r1, #0x650 @0xac2ac');
  assert.equal(u32(0xac2b0), 0xe2811006, 'add r1, r1, #6 @0xac2b0 (0x656 = SFX 1622)');
  assertBranch(0xac2c0, 0xc9574, 'bl SoundMgr::PlaySound @0xac2c0');
});

test('native Options screen open/close: silence BGM on open, restore on close, SFX 1622 on back', () => {
  // Option::Init @0xbfca8: in-game open checks [r3, #0xa] != 0 (@0xbfda0) -> StopSound @0xc9570 (@0xbfdb0)
  assert.equal(u32(0xbfda0), 0xe5d3200a, 'ldrb r2, [r3, #0xa] @0xbfda0 (in-game flag)');
  assertBranch(0xbfdb0, 0xc9570, 'bl SoundMgr::StopSound @0xbfdb0 (silence BGM)');

  // Option::onReleasedComponent @0xbee4c:
  // Back arm @0xbefd8 plays SFX 1622 (0x656)
  assert.equal(u32(0xbf00c), 0xe3a01e65, 'mov r1, #0x650 @0xbf00c');
  assert.equal(u32(0xbf014), 0xe2811006, 'add r1, r1, #6 @0xbf014 (0x656 = SFX 1622)');

  // Close arms @0xbf078 and @0xbf5bc call GameFrame::PlayGameBgMusic @0x945ec (restores BGM from [EventMgr+7])
  assertBranch(0xbf078, 0x945ec, 'bl GameFrame::PlayGameBgMusic @0xbf078');
  assertBranch(0xbf5bc, 0x945ec, 'b GameFrame::PlayGameBgMusic @0xbf5bc');
  assert.equal(u32(0x94604), 0xe1d010d7, 'ldrsb r1, [r0, #7] @0x94604 (read previous BGM)');
  assertBranch(0x9461c, 0xc9574, 'b SoundMgr::PlaySound @0x9461c');
});

/* =========================================================================
 * 6. DEFECT PINS: D-1..D-5 MOVED TO FIXED (EACH WITH "MOVE BACK MEANS")
 * ========================================================================= */

test('defect D-1 FIXED: gallery tab SFX 1622 (198..201 are the getString title ids)', () => {
  // Native: ColEnd::CE_TabInit @0xd4228 passes string IDs 198..201 (0xc6..0xc9) to SDKUtils::getString @0x77748
  assert.equal(u32(0xd4320), 0xe3a000c6, 'mov r0, #0xc6 @0xd4320 (string ID 198)');
  assertBranch(0xd4324, 0x77748, 'bl SDKUtils::getString @0xd4324');
  assert.equal(u32(0xd4308), 0xe3a000c7, 'mov r0, #0xc7 @0xd4308 (string ID 199)');
  assertBranch(0xd430c, 0x77748, 'bl SDKUtils::getString @0xd430c');
  assert.equal(u32(0xd42f0), 0xe3a000c8, 'mov r0, #0xc8 @0xd42f0 (string ID 200)');
  assertBranch(0xd42f4, 0x77748, 'bl SDKUtils::getString @0xd42f4');
  assert.equal(u32(0xd4258), 0xe3a000c9, 'mov r0, #0xc9 @0xd4258 (string ID 201)');
  assertBranch(0xd4260, 0x77748, 'bl SDKUtils::getString @0xd4260');

  // Native tab release: ColEnd::onReleasedComponent @0xd432c (@0xd44ec-@0xd4504) plays SFX 1622 (0x656)
  assert.equal(u32(0xd44ec), 0xe3a01e65, 'mov r1, #0x650 @0xd44ec');
  assert.equal(u32(0xd44f0), 0xe2811006, 'add r1, r1, #6 @0xd44f0 (SFX 1622 = 0x656)');
  assertBranch(0xd4504, 0xc9574, 'bl SoundMgr::PlaySound @0xd4504');

  // FIXED port: the tab contract separates the getString title ids from the
  // release SFX — every tab release plays SFX 1622 (0x656).
  assert.deepEqual(ROP4_CE_TAB_BUTTONS.map((t) => t.stringId), [198, 199, 200, 201], 'tab title getString ids stay 198..201');
  assert.deepEqual(ROP4_CE_TAB_BUTTONS.map((t) => t.sfx), [1622, 1622, 1622, 1622], 'every tab release plays SFX 1622');
  assert.equal(resolveRoP4SfxId(1622).assetId, 1622, 'SFX 1622 resolves through the SFX namespace');
  for (const bogusId of [198, 199, 200, 201]) {
    assert.equal(resolveRoP4SfxId(bogusId).assetId, null, `string id ${bogusId} is not an SFX`);
  }

  // move back means: restoring `sfx: 198..201` feeds the string ids to
  // resolveRoP4SfxId, which drops them as out-of-range and the tabs go silent.
});

test('defect D-2 RE-DERIVED: op 48 item get plays NO sound (SFX 1618 belongs to Item::SetNotifyItem, the merge / disassemble notice)', () => {
  // [rop4-parity-ui] The pre-audit pin claimed `SetItemScript @0x886d0 -> Item::SetNotifyItem @0xa3fe4 -> SFX 1618`. The words below
  // are real (SetNotifyItem plays 0x652 @0xa4028) but op48 never reaches them: SetItemScript(0x30) = IncreaseItem @0x886e0 (InsertItem
  // + StopSkip) + SetCollectPopup (tail @0x886fc); SetNotifyItem is called only from Item::CheckGetItemList @0xa40b4 / @0xa40cc,
  // ProcessItemDisassemble @0xa41c0 and ProcessItemMerge @0xa4378 / @0xa43e0 (the inventory verbs, tests/rop4-itemuse-faithful.test.js),
  // and the real op ran under Unicorn with every SoundMgr::PlaySound logged: none within 120 frames of the card
  // (tools/rop-audit/rop4-ui-hud2-cpu.py, tests/rop4-parity-ui-hud2.test.js `collect_0_*`).
  assert.equal(u32(0xa4014), 0xe3a01e65, 'mov r1, #0x650 @0xa4014');
  assert.equal(u32(0xa401c), 0xe2811002, 'add r1, r1, #0x2 @0xa401c (0x652 = SFX 1618)');
  assertBranch(0xa4028, 0xc9574, 'bl SoundMgr::PlaySound @0xa4028');
  for (const at of [0xa40b4, 0xa40cc, 0xa41c0, 0xa4378, 0xa43e0]) assertBranch(at, 0xa3fe4, `bl Item::SetNotifyItem @0x${at.toString(16)} (inventory verbs only)`);

  const session = new RoP4GameSession({
    maps: [synthMap(952, '300c')],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  const map = session.mapsById.get(952);
  session.funcQueue.push({ id: 0, pc: 0, instructions: session.decodeFunction(map, 0) });
  session.pump();
  assert.equal(session.effects.filter((e) => e.type === 'sound').length, 0, 'op48 emits no sound effect');
  assert.deepEqual(session.collectPopups4, [{ kind: 0, id: 12 }], 'it queues the free-running collect card instead (SetCollectPopup(0, 12) @0x886fc)');
  assert.equal(resolveRoP4SfxId(1618).assetId, 1618, 'SFX 1618 still resolves through base 0x652 (the inventory verbs play it)');
});

test('defect D-3 FIXED: options open silences the BGM, close restores it via PlayGameBgMusic', () => {
  // Native: Option::Init @0xbfca8 silences BGM (@0xbfdb0), Option::onReleasedComponent restores (@0xbf078/@0xbf5bc)
  assertBranch(0xbfdb0, 0xc9570, 'bl SoundMgr::StopSound @0xbfdb0 (silence BGM)');
  assertBranch(0xbf078, 0x945ec, 'bl GameFrame::PlayGameBgMusic @0xbf078 (restore BGM)');
  assert.equal(u32(0x94604), 0xe1d010d7, 'ldrsb r1, [r0, #7] @0x94604 ([EventMgr+7] last request)');

  // FIXED port: the options hook emits StopSound on in-game open and the
  // PlayGameBgMusic last-requested replay on close.
  const open = roP4OptionsAudio({ phase: 'open', caller: 'ingame-menu' });
  assert.equal(open.type, 'soundStop');
  const close = roP4OptionsAudio({ phase: 'close', caller: 'ingame-menu' });
  assert.equal(close.mode, 'lastRequested');
  assert.equal(roP4OptionsAudio({ phase: 'open', caller: 'title-menu' }), null, 'title options keeps the title BGM');

  const host = createRoP4AudioHost({
    tracks: [{ assetId: 1602, record: 'df1602_0', kind: 'bgm', index: 6, vfs: { hash: 'x' } }],
    srcFor: () => '/assets4/audio/x.ogg',
  });
  host.consumeEffects([{ type: 'bgm', bgmId: 6, mode: 'play', via: 'SetPlayBg' }]);
  const [stopped] = host.consumeEffects([open]);
  assert.deepEqual([stopped.action, host.currentBgm], ['stop', null], 'options open silences the BGM');
  const [restored] = host.consumeEffects([close]);
  assert.equal(restored.action, 'play');
  assert.equal(restored.bgmId, 6);
  assert.equal(restored.loop, true);
  assert.equal(restored.via, 'PlayGameBgMusic');

  // System Menu back: SFX 1622 + PlayGameBgMusic restore intent.
  const calls = [];
  const ctl = createRoP4SystemMenuController({
    sfx: (id) => calls.push(['sfx', id]),
    audio: (intent) => calls.push(['audio', intent.mode]),
  });
  const back = ctl.tapBack();
  assert.equal(back.sfx, 1622);
  assert.deepEqual(calls, [['sfx', 1622], ['audio', 'lastRequested']]);

  // applyRoP4OptionAction still owns the row arms (preview 1682 etc.).
  const res = applyRoP4OptionAction('bgm', [...ROP4_OPTION_DEFAULTS]);
  assert.equal(res.action, 'bgm');

  // move back means: deleting roP4OptionsAudio leaves only the row arms, so
  // the room BGM keeps playing through the open options screen (D-3 returns).
});

test('defect D-4 FIXED: setSceneDefaultBgm(0xff) stops the active BGM (Map::LoadSceneInfo)', () => {
  // Native: Map::LoadSceneInfo @0xab44c calls StopSound @0xc9570 (@0xab4a8) when header byte 4 == 0xFF
  assert.equal(u32(0xab474), 0xe35300ff, 'cmp r3, #0xff @0xab474');
  assertBranch(0xab4a8, 0xc9570, 'bl SoundMgr::StopSound @0xab4a8');

  // FIXED port: the 0xFF default queues the native StopSound and the next
  // consumeEffects emits it before the entry chunk's own op108 effects.
  const host = createRoP4AudioHost({
    tracks: [{ assetId: 1602, record: 'df1602_0', kind: 'bgm', index: 6, vfs: { hash: 'x' } }],
    srcFor: () => '/assets4/audio/x.ogg',
  });
  host.consumeEffects([{ type: 'bgm', bgmId: 6, mode: 'play', via: 'SetPlayBg' }]);
  host.setSceneDefaultBgm(0xff);
  assert.equal(host.sceneDefaultBgm, 0xff, 'the default byte is still recorded');
  assert.equal(host.pendingSceneStop, true, 'the 0xFF stop is queued');
  const out = host.consumeEffects([]);
  assert.equal(out.length, 1);
  assert.deepEqual([out[0].action, out[0].via], ['stop', 'scene-default-none']);
  assert.equal(host.currentBgm, null);
  // A no-active-voice 0xFF load is the native no-op (no spurious stop).
  const quiet = createRoP4AudioHost({ tracks: [], srcFor: () => '' });
  quiet.setSceneDefaultBgm(0xff);
  assert.deepEqual(quiet.consumeEffects([]), []);

  // move back means: restoring the old PERSIST arm (no pending stop) leaks the
  // previous room's BGM across all 150 silent scenes.
});

test('defect D-5 FIXED: minigame events emit the native SFX cues (1642/1651/1660/1661/1676)', () => {
  // Native: MiniGame_LockKeyProc @0xad0a4, MiniGame_DoorBlockKeyProc @0xad2bc, etc.
  // call SoundMgr::PlaySound @0xc9574 for dials, puzzle moves, win/loss
  assertBranch(0xad118, 0xc9574, 'bl SoundMgr::PlaySound @0xad118 (Lock dial SFX 1642)');
  assertBranch(0xad394, 0xc9574, 'bl SoundMgr::PlaySound @0xad394 (DoorBlock flip SFX 1676)');

  // FIXED port: the omitted-SFX note is gone and the sessions journal cues.
  const minigameHostSrc = fs.readFileSync(path.join(repo, 'src', 'game', 'rop4', 'minigame-host.js'), 'utf8');
  assert.equal(minigameHostSrc.includes('sfx 0x66a omitted (no audio)'), false, 'the omitted-SFX note is gone');
  assert.ok(minigameHostSrc.includes('_playSfx'), 'the sfx seam exists');

  const bp = new BlockPuzzleSession({ gameIdx: 0, winEvt: 1, loseEvt: 2, row: [1, 2, 3, 4, 5, 0, 6, 7, 8] });
  bp.moveTile(1, 1);
  assert.equal(bp.sfxLog[0].soundId, 1642, 'block move 1642');
  const bpWin = new BlockPuzzleSession({ gameIdx: 0, winEvt: 1, loseEvt: 2, row: [1, 2, 3, 4, 5, 6, 7, 8, 0] });
  bpWin.processTick();
  assert.equal(bpWin.sfxLog[0].soundId, 1651, 'puzzle win 1651');

  const door = new DoorBlockSession({ gameIdx: 4, winEvt: 1, loseEvt: 2, window: [{ type: 0, orient: 0 }, { type: 0, orient: 0 }, { type: 0, orient: 0 }] });
  door.injectCursorNext();
  assert.equal(door.sfxLog[0].soundId, 1661, 'cursor 1661');
  door.injectFlip();
  assert.equal(door.sfxLog[1].soundId, 1676, 'shutter 1676');

  const kpLose = new KeyPadSession({ gameIdx: 8, winEvt: 1, loseEvt: 2, answer: '99' });
  kpLose.injectKeyBit(0x100);
  kpLose.injectKeyBit(0x100);
  assert.ok(kpLose.sfxLog.some((c) => c.soundId === 1660), 'keypad fail 1660');

  const sy = new SynchroSession({ gameIdx: 5, winEvt: 1, loseEvt: 2, answer: new Array(12).fill(1), live: true });
  for (let k = 0; k < 5; k += 1) sy.injectDigit(2);
  assert.ok(sy.sfxLog.some((c) => c.soundId === 1660), 'synchro fail 1660');

  const ms = new MicroScopeSession({ gameIdx: 2, winEvt: 1, loseEvt: 2, variant: 0 });
  ms.injectAdvance();
  assert.equal(ms.sfxLog[0].soundId, 1651, 'microscope advance 1651');

  // move back means: deleting the `_playSfx` calls empties every journal and
  // the minigames go silent again (the D-5 defect returns).
});
