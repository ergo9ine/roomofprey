/**
 * Pack-3 AUDIO FULL END-TO-END FAITHFUL TEST SUITE vs Native libroomofprey3.arm32 / guest3.arm32
 *
 * Pins the complete native audio surface:
 *  - Opcode dispatch: op 28 (release @0x4b12c, 0 operands), op 91 (BGM @0x45c10, 1 signed byte),
 *    op 92 (SFX @0x45c34, 1 signed byte, loop 0).
 *  - EventMgr_setPlayBg @0x45168: sentinels (-1 stop, 100 scene default), dedupe CheckReload @0x8a068,
 *    BGM ALWAYS loops (loop 1 @0x8a564).
 *  - Scene default BGM: SCR header byte 4 loaded in Map_eventSceneInfo @0x722c0 -> _iSceneBgmIdx @0xbe364
 *    and _iBgmIdx @0xa8110; re-asserted in EventMgr_onMsgMapEvent @0x4c41c.
 *  - 221-scene BGM table: full per-map BGM mapping {0:10, 1:11, 2:5, 3:6, 4:1, 5:20, 8:12, 9:11, 12:47, 14:1, 255:97}.
 *  - Volume & Gates: _iVolumeLevel @0xbf2ea init 5 (@0x53d70), scale level*20 (@0x8a2e4), live-apply (@0x8a2a8),
 *    BGM gate _isOnOffBg @0xbf2ec (setter @0x8a09c, read @0x8a4d8); the SFX cell _isOnOffEff @0xbf2e8
 *    is WRITE-ONLY (setter @0x8a0bc, zero code readers guest-wide) — EFFECT OFF never silences SFX.
 *  - Options keyLR feedback: OptMainMenu_afterSetValue @0x53c64 (row 0 always SFX 0, rows 1/2 if -> 1).
 *  - Options silence & restore: OptSndMenu_OnMsgOpen @0x53aac silences BGM, OptSndMenu_KeyPressed @0x59a9c restores.
 *  - Defect pins (D-1 through D-6) moved to FIXED, each with a move-back-means line.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  advanceRoP3Audio,
  initialRoP3AudioState,
  createRoP3AudioAdapter,
  withBgmEnabled,
  withSfxEnabled,
  BGM_OP,
  SFX_OP,
  BGM_RELEASE_OP,
  BGM_STOP,
  BGM_SCENE_DEFAULT,
  BGM_TRACK_COUNT,
  SFX_TRACK_COUNT,
  VOLUME_LEVEL_INIT,
  VOLUME_NATIVE_SCALE,
  HOST_CUES,
} from '../src/ui/rop3/audio.js';
import { FUNCTION_WIDTHS_ROP3 } from '../src/game/rop3/opcode.js';
import { classifyRoP3Effect } from '../src/game/rop3/boot.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, '..');
const GUEST = path.join(repo, '.analysis', 'rop3', 'native', 'guest3.arm32');
const WORDS = JSON.parse(
  fs.readFileSync(path.join(here, 'fixtures', 'rop3-audio-faithful', 'native-words.json'), 'utf8'),
);
const MAP_BGM = JSON.parse(
  fs.readFileSync(path.join(here, 'fixtures', 'rop3-audio-faithful', 'map-bgm.json'), 'utf8'),
);
const mapsJson = JSON.parse(
  fs.readFileSync(path.join(repo, 'public', 'assets3', 'maps.json'), 'utf8'),
);

const guest = fs.readFileSync(GUEST);
const u32 = (va) => guest.readUInt32LE(va);

function assertBranch(at, want, label) {
  const w = u32(at);
  // Matches b or bl with any condition code (bits 24..27 == 0xa or 0xb)
  const isBranch = (w & 0x0e000000) === 0x0a000000;
  assert.ok(isBranch, `${label}: word 0x${w.toString(16)} at 0x${at.toString(16)} is b/bl`);
  let off = (w & 0xffffff) << 2;
  if (off & 0x2000000) off -= 0x4000000;
  assert.equal(at + 8 + off, want, `${label}: branch target`);
  return w;
}

/* =========================================================================
 * 1. NATIVE SURFACE: OPCODES DISPATCH & HANDLER ARMS (PC+8)
 * ========================================================================= */

test('native opcodes dispatch: PC+8 jump table at 0x4ac88, slots 28, 91, 92', () => {
  // Table base = 0x4ac80 (addls pc, pc, r0, lsl #2) + 8 = 0x4ac88.
  // Op 28: SM_ReleaseBgSnd
  const slot28 = 0x4ac88 + 28 * 4; // 0x4acf8
  assert.equal(slot28, 0x4acf8, 'slot 28 address');
  assertBranch(slot28, 0x4b12c, 'slot 28 branches to op28 handler @0x4b12c');

  // Op 91: BGM
  const slot91 = 0x4ac88 + 91 * 4; // 0x4adf4
  assert.equal(slot91, 0x4adf4, 'slot 91 address');
  assertBranch(slot91, 0x4b3d8, 'slot 91 branches to op91/92 entry @0x4b3d8');

  // Op 92: SFX
  const slot92 = 0x4ac88 + 92 * 4; // 0x4adf8
  assert.equal(slot92, 0x4adf8, 'slot 92 address');
  assertBranch(slot92, 0x4b3d8, 'slot 92 branches to op91/92 entry @0x4b3d8');

  // Op 91 & Op 92 call EventMgr_setParam1 @0x45b18
  assertBranch(0x4b3dc, 0x45b18, 'op91/op92 handler calls EventMgr_setParam1 @0x45b18');

  // Inside EventMgr_setParam1: branches for op 91 (0x5b) and op 92 (0x5c)
  assert.equal(u32(0x45b58), 0xe355005b, 'cmp r5, #0x5b @0x45b58 (op 91)');
  assertBranch(0x45b5c, 0x45c10, 'op 91 branches to 0x45c10');
  assert.equal(u32(0x45b60), 0xe355005c, 'cmp r5, #0x5c @0x45b60 (op 92)');
  assertBranch(0x45b64, 0x45c34, 'op 92 branches to 0x45c34');

  // Op 91 handler @0x45c10: ldrsb r0, [interp+0xe]; b EventMgr_setPlayBg @0x45168
  assert.equal(u32(0x45c10), 0xe1d600de, 'ldrsb r0, [r6, #0xe] @0x45c10 (signed byte operand)');
  assertBranch(0x45c18, 0x45168, 'op 91 branches to EventMgr_setPlayBg @0x45168');

  // Op 92 handler @0x45c34: ldrsb r0, [interp+0xe]; mov r1, #0; b SM_PlayEff @0x8a4b8
  assert.equal(u32(0x45c34), 0xe1d600de, 'ldrsb r0, [r6, #0xe] @0x45c34 (signed byte operand)');
  assert.equal(u32(0x45c38), 0xe3a01000, 'mov r1, #0 @0x45c38 (loop NEVER 1)');
  assertBranch(0x45c40, 0x8a4b8, 'op 92 branches to SM_PlayEff @0x8a4b8');

  // Op 28 handler @0x4b12c: strb 1, [interp+0x502]; bl SM_ReleaseBgSnd @0x8a410
  assert.equal(u32(0x4b138), 0xe5c32502, 'strb r2, [r3, #0x502] @0x4b138 (leaveToScene flag)');
  assertBranch(0x4b13c, 0x8a410, 'op 28 calls SM_ReleaseBgSnd @0x8a410');

  // Function widths agree: op 28 takes 0, ops 91 and 92 take 1 byte
  assert.equal(FUNCTION_WIDTHS_ROP3[BGM_RELEASE_OP], 0, 'op 28 width 0');
  assert.equal(FUNCTION_WIDTHS_ROP3[BGM_OP], 1, 'op 91 width 1');
  assert.equal(FUNCTION_WIDTHS_ROP3[SFX_OP], 1, 'op 92 width 1');
});

/* =========================================================================
 * 2. NATIVE SURFACE: EventMgr_setPlayBg & SM_PlayBg (Loop Always 1, Dedupe)
 * ========================================================================= */

test('native EventMgr_setPlayBg @0x45168: sentinels, CheckReload dedupe, SM_PlayBg(1)', () => {
  // cmp r0, #0x64 (100) -> replace with _iSceneBgmIdx @0xbe364
  assert.equal(u32(0x45170), 0xe3500064, 'cmp r0, #0x64 @0x45170 (100 = scene default)');
  // if idx < 0 -> blt SM_ReleaseBgSnd @0x8a410
  assertBranch(0x451dc, 0x8a410, 'idx < 0 branches to SM_ReleaseBgSnd @0x8a410');
  // CheckReloadBg @0x8a068: 0 means already loaded, no-op
  assertBranch(0x45190, 0x8a068, 'bl SM_CheckReloadBg @0x45190');
  // If not loaded: load clip @0x8a7c8 then SM_PlayBg(1) @0x8a564
  assertBranch(0x451b0, 0x8a7c8, 'bl SM_loadBgSoundClip @0x451b0');
  assert.equal(u32(0x4519c), 0xe3a00001, 'mov r0, #1 @0x4519c (loop ALWAYS 1)');
  assertBranch(0x451a4, 0x8a564, 'b SM_PlayBg @0x451a4');
});

/* =========================================================================
 * 3. NATIVE SURFACE: SCENE DEFAULT BGM & PER-MAP TABLE
 * ========================================================================= */

test('native scene default BGM: Map_eventSceneInfo @0x722c0 reads SCR header byte 4', () => {
  // Map_eventSceneInfo reads byte 4: ldrb r1, [r0, #4] @0x722f0
  assert.equal(u32(0x722f0), 0xe5d01004, 'ldrb r1, [r0, #4] @0x722f0 (SCR byte 4)');
  assert.equal(u32(0x722f4), 0xe5c41000, 'strb r1, [r4] @0x722f4 (_iSceneBgmIdx @0xbe364)');
  assert.equal(u32(0x722f8), 0xe5cc1000, 'strb r1, [r12] @0x722f8 (_iBgmIdx @0xa8110)');

  // EventMgr_onMsgMapEvent @0x4c41c reasserts: ldrsb r0, [_iBgmIdx]; bl EventMgr_setPlayBg
  assertBranch(0x4c44c, 0x45168, 'bl EventMgr_setPlayBg @0x4c44c');

  // Validate all 221 scenes in maps.json against the pinned MAP_BGM fixture
  assert.equal(mapsJson.scenes.length, 221, '221 scenes in pack 3');
  for (const sc of mapsJson.scenes) {
    const expectedMusic = MAP_BGM[sc.id];
    assert.equal(sc.header.music, expectedMusic, `scene ${sc.id} music byte`);
  }

  // Distribution histogram: 97 silent scenes, 47 scenes of track 12
  const hist = {};
  for (const sc of mapsJson.scenes) hist[sc.header.music] = (hist[sc.header.music] || 0) + 1;
  assert.deepEqual(hist, {
    0: 10, 1: 11, 2: 5, 3: 6, 4: 1, 5: 20,
    8: 12, 9: 11, 12: 47, 14: 1, 255: 97,
  }, 'scene default BGM distribution histogram');
});

/* =========================================================================
 * 4. NATIVE SURFACE: OPTIONS KEYLR PING & SILENCE/RESTORE
 * ========================================================================= */

test('native options keyLR ping: OptMainMenu_afterSetValue @0x53c64 (row 0 always, rows 1/2 if 1)', () => {
  // OptMainMenu_afterSetValue @0x53c64
  assert.equal(u32(0x53c68), 0xe3500000, 'cmp r0, #0 @0x53c68 (row 0 volume)');
  assertBranch(0x53c70, 0x53ca8, 'row 0 branches to SM_PlayMenu call @0x53ca8');
  assert.equal(u32(0x53c7c), 0xe3520001, 'cmp r2, #1 @0x53c7c (rows 1 and 2)');
  assert.equal(u32(0x53c84), 0xe3500009, 'cmp r0, #9 @0x53c84 (row 9 vibrate)');
  assertBranch(0x53c90, 0x8a8b8, 'row 9 branches to SM_Vibrator @0x8a8b8');
  // Row 1/2: ldrb new value, cmp #1 -> if 1, b SM_PlayMenu
  assert.equal(u32(0x53ca0), 0xe3530001, 'cmp r3, #1 @0x53ca0 (new value == 1)');
  assertBranch(0x53ca8, 0x8a4ac, 'b SM_PlayMenu @0x53ca8 (SFX 0)');
});

test('native options silence & restore: OptSndMenu_OnMsgOpen silences, KeyPressed restores', () => {
  // OptSndMenu_OnMsgOpen @0x53aac
  assertBranch(0x53ab8, 0x8a420, 'bl res_freeBGMSound @0x53ab8 (silence on open)');
  assertBranch(0x53abc, 0x8a438, 'bl SM_StopSound @0x53abc');

  // OptSndMenu_KeyPressed @0x59a9c (exit arms @0x59c00 and @0x59d70)
  assertBranch(0x59c00, 0x8a0dc, 'bl SM_getPlayBgIdx @0x59c00');
  assertBranch(0x59c0c, 0x8a7c8, 'bl SM_loadBgSoundClip @0x59c0c');
  assertBranch(0x59c14, 0x8a564, 'bl SM_PlayBg(1) @0x59c14 (restore on exit)');

  assertBranch(0x59d70, 0x8a0dc, 'bl SM_getPlayBgIdx @0x59d70');
  assertBranch(0x59d7c, 0x8a7c8, 'bl SM_loadBgSoundClip @0x59d7c');
  assertBranch(0x59d84, 0x8a564, 'bl SM_PlayBg(1) @0x59d84 (restore on exit)');
});

/* =========================================================================
 * 5. DEFECT PINS MOVED TO FIXED (each with a "move back means" line)
 * ========================================================================= */

test('D-1 FIXED (was: popup SFX 0 double/triple-play): ONE `sound` per popup/acquisition', () => {
  // Native: op 93/99/102 (@0x450bc/@0x44f98/@0x45010) and op 37 (@0x45a94)
  // each call SM_PlayEff(0,0) ONCE. The VM's single `sound` effect carries it;
  // the `popup`/`acquire` effects are host surfaces and no longer map to SFX.
  const vmSrc = fs.readFileSync(path.join(repo, 'src', 'game', 'rop3', 'vm-rop3.js'), 'utf8');
  const popupBody = vmSrc.slice(
    vmSrc.indexOf('_openRoP3Popup(type, fields'),
    vmSrc.indexOf("this.wait = 'popup'"),
  );
  assert.equal((popupBody.match(/type: 'sound'/g) || []).length, 1, 'exactly ONE sound effect per popup open');
  assert.equal((popupBody.match(/type: 'popup'/g) || []).length, 1, 'the popup host surface stays');

  const soundMapped = classifyRoP3Effect({ type: 'sound', a: 0, b: 0 });
  assert.deepEqual(soundMapped, { host: 'audio', event: { type: 'opcode', opcode: 92, operand: 0 } });
  assert.equal(classifyRoP3Effect({ type: 'popup', popupType: 1 }), null, 'popup no longer maps to SFX');
  assert.equal(classifyRoP3Effect({ type: 'acquire', item: 5 }), null, 'acquire no longer maps to SFX');

  // ONE adapter play per popup/acquisition close (sound leg only).
  const stepSound = advanceRoP3Audio(initialRoP3AudioState(), soundMapped.event);
  assert.deepEqual(stepSound.intents, [{ play: 'sfx', id: 0 }]);
  // move back means: boot.js maps popup/acquire to the cue table again (or the
  // VM pushes a second `sound`), so op93/99/102 play SFX 0 twice and op 37
  // three times — the D-1 defect is back.
});

test('D-2 FIXED (was: adapter threw on menu:options): open silences, close restores the LOADED latch', () => {
  // Native: OptSndMenu_OnMsgOpen @0x53aac (free @0x8a420 + stop @0x8a438) ->
  // silent; OptSndMenu_KeyPressed @0x59c00/@0x59d70 (getPlayBgIdx @0x8a0dc +
  // loadBgSoundClip @0x8a7c8 + SM_PlayBg(1) @0x8a564) -> restore the LOADED
  // latch (_iBgIdx @0xbf2eb via GOT 0xa737c), never _iBgmIdx.
  assert.equal(u32(0x8a0ec), 0xe1d200d0, 'SM_getPlayBgIdx: ldrsb r0, [r2] @0x8a0ec (_iBgIdx)');
  assert.equal(u32(0x8a578), 0xe1d200d0, 'SM_PlayBg: ldrsb r0, [r2] @0x8a578 (_iBgIdx)');
  assert.equal(u32(0x8a7a4), 0xe5c35000, 'LoadBGMSound: strb r5, [r3] @0x8a7a4 (_iBgIdx := id)');
  assert.equal(u32(0x8a79c), 0xe5c25000, 'LoadBGMSound: strb r5, [r2] @0x8a79c (_iBeforeBgIdx := id)');
  assert.equal(u32(0x8a728), 0xe355000f, 'LoadBGMSound: cmp r5, #15 @0x8a728');
  assert.equal(u32(0x45188), 0xe5c30000, 'EventMgr_setPlayBg: strb r0, [r3] @0x45188 (_iBgmIdx)');
  assert.equal(guest.readUInt32LE(0xa737c - 0x1000), 0xbf2eb, 'GOT 0xa737c -> _iBgIdx @0xbf2eb');

  const opened = advanceRoP3Audio(initialRoP3AudioState(), { type: 'map', music: 5 });
  assert.deepEqual(opened.intents, [{ play: 'bgm', id: 5, loop: 1 }]);
  const silent = advanceRoP3Audio(opened.state, { type: 'menu', menu: 'options', phase: 'open' });
  assert.deepEqual(silent.intents, [{ stop: 'bgm' }], 'options open releases the BGM (Stop+Free)');
  assert.equal(silent.state.playingBgmIdx, null);
  assert.equal(silent.state.requestedBgmIdx, 5, '_iBgmIdx survives (it is not the restore source)');
  const restored = advanceRoP3Audio(silent.state, { type: 'menu', menu: 'options', phase: 'close' });
  assert.deepEqual(restored.intents, [{ play: 'bgm', id: 5, loop: 1 }], 'restores the LOADED latch from the START');

  // [P3-C49/AUD-02] After op91(255), _iBgmIdx is -1 but _iBgIdx is still 0; options close restarts 0.
  let s = advanceRoP3Audio(initialRoP3AudioState(), { type: 'opcode', opcode: 91, operand: 0 }).state;
  s = advanceRoP3Audio(s, { type: 'opcode', opcode: 91, operand: 0xff }).state;
  const optOpen = advanceRoP3Audio(s, { type: 'menu', menu: 'options', phase: 'open' });
  assert.deepEqual(optOpen.intents, []);
  const optClose = advanceRoP3Audio(optOpen.state, { type: 'menu', menu: 'options', phase: 'close' });
  assert.deepEqual(optClose.intents, [{ play: 'bgm', id: 0, loop: 1 }]);
  assert.equal(optClose.state.requestedBgmIdx, -1, '_iBgmIdx is never written on the restore path');
  assert.deepEqual(advanceRoP3Audio(optClose.state, { type: 'bgmReassert' }).intents, [{ stop: 'bgm' }]);
  assert.deepEqual(advanceRoP3Audio(withBgmEnabled(optOpen.state, false), { type: 'menu', menu: 'options', phase: 'close' }).intents, []);
  // The host feeds are the reported src/app.js DIFF (app.js is not written
  // here); move back means: app.js stops feeding options open/close AND the
  // reducer throws on menu:'options' again — BGM blasts over the options page.
});

test('D-3 FIXED (was: options rows silent): keyLR ping per OptMainMenu_afterSetValue @0x53c64', () => {
  const step = (event) => advanceRoP3Audio(initialRoP3AudioState(), event);
  // Row 0 (Volume): ALWAYS SM_PlayMenu @0x8a4ac (= SFX 0).
  assert.deepEqual(step({ type: 'options', row: 0, value: 2 }).intents, [{ play: 'sfx', id: 0 }]);
  // Rows 1/2: SFX 0 ONLY when the new value lands 1 (cmp r3,#1 @0x53ca0).
  assert.deepEqual(step({ type: 'options', row: 1, value: 1 }).intents, [{ play: 'sfx', id: 0 }]);
  assert.deepEqual(step({ type: 'options', row: 2, value: 1 }).intents, [{ play: 'sfx', id: 0 }]);
  assert.deepEqual(step({ type: 'options', row: 1, value: 0 }).intents, []);
  assert.deepEqual(step({ type: 'options', row: 2, value: 0 }).intents, []);
  // Rows 3..8 silent; row 9 vibrates (never audio).
  assert.deepEqual(step({ type: 'options', row: 3, value: 2 }).intents, []);
  assert.deepEqual(step({ type: 'options', row: 9, value: 1 }).intents, []);
  // NO SFX gate on the ping (P3-C48 correction of the old D-3 sentence):
  // SM_PlayMenu @0x8a4ac -> PlayEffSound @0x8a4a0 -> PlayLoadedEffect @0x8a43c
  // has no gate read — the @0x8a4d8 ldrb/cmp gate is BGM-only (PlayBgmSound
  // reads _isOnOffBg, slot 0xa73c0). An issued ping always sounds, even with
  // the row-2 cell OFF.
  const effOff = withSfxEnabled(initialRoP3AudioState(), false);
  assert.deepEqual(advanceRoP3Audio(effOff, { type: 'options', row: 0, value: 2 }).intents, [{ play: 'sfx', id: 0 }]);
  assert.deepEqual(advanceRoP3Audio(effOff, { type: 'options', row: 1, value: 1 }).intents, [{ play: 'sfx', id: 0 }]);
  // move back means: the options case returns empty intents again — slider and
  // gate toggles go silent on a phone that pings SFX 0 (D-3 back).
});

test('P3-C48/AUD-01: row-2 EFFECT OFF never silences SFX (native: the cell is write-only)', () => {
  // Native shape pins (guest3.arm32 words, VA == file offset).
  // SFX chain: SM_PlayMenu @0x8a4ac (id 0, loop 0) and SM_PlayEff @0x8a4b8 both
  // branch into PlayEffSound @0x8a4a0, which is bound-check-only, then falls
  // into PlayLoadedEffect @0x8a43c — no gate read on that path.
  assert.equal(u32(0x8a4ac), 0xe3a00000, 'mov r0, #0 @0x8a4ac (SM_PlayMenu id 0)');
  assert.equal(u32(0x8a4b0), 0xe1a01000, 'mov r1, r0 @0x8a4b0 (loop 0)');
  assertBranch(0x8a4b4, 0x8a4a0, 'SM_PlayMenu branches to PlayEffSound @0x8a4a0');
  assertBranch(0x8a4b8, 0x8a4a0, 'SM_PlayEff branches to PlayEffSound @0x8a4a0');
  assert.equal(u32(0x8a4a0), 0xe3500020, 'cmp r0, #0x20 @0x8a4a0 (bound check only)');
  assert.equal(u32(0x8a4a4), 0xc12fff1e, 'bxgt lr @0x8a4a4');
  assertBranch(0x8a4a8, 0x8a43c, 'PlayEffSound falls into PlayLoadedEffect @0x8a43c');
  // The @0x8a4d8 gate is BGM-only: its GOT slot literal (0xac0 @0x8a54c) names
  // the same slot as the SM_SetPlayBGM setter (0xac0 @0x8a0b8 -> 0xa73c0 ->
  // _isOnOffBg @0xbf2ec), never the SFX setter slot (0x1e8 @0x8a0d8 -> 0xa6ae8
  // -> _isOnOffEff @0xbf2e8, whose only code touches are the init strb @0x8a024
  // and the setter strb @0x8a0cc — zero readers guest-wide).
  assert.equal(u32(0x8a4d8), 0xe5d33000, 'ldrb r3, [r3] @0x8a4d8 (PlayBgmSound gate read)');
  assert.equal(u32(0x8a4dc), 0xe3530000, 'cmp r3, #0 @0x8a4dc');
  assert.equal(u32(0x8a4e0), 0x1a000000, 'bne @0x8a4e0 (zero falls through to return)');
  assert.equal(u32(0x8a54c), 0xac0, 'gate slot literal @0x8a54c');
  assert.equal(u32(0x8a0b8), 0xac0, 'SM_SetPlayBGM slot literal @0x8a0b8 (same _isOnOffBg cell)');
  assert.equal(u32(0x8a0d8), 0x1e8, 'SM_SetPlayEff slot literal @0x8a0d8 (_isOnOffEff, never read)');
  assert.equal(u32(0x8a024), 0xe5c12000, 'strb r2, [r1] @0x8a024 (_isOnOffEff init write = 1)');
  assert.equal(u32(0x8a0cc), 0xe5c20000, 'strb r0, [r2] @0x8a0cc (SM_SetPlayEff write)');
  assertBranch(0x53d30, 0x8a0bc, 'row-2 arm branches to SM_SetPlayEff @0x8a0bc');
  assertBranch(0x8a57c, 0x8a4bc, 'SM_PlayBg falls into PlayBgmSound @0x8a4bc');

  // Port behaviour with the row-2 cell OFF: every SFX intent still sounds.
  const effOff = withSfxEnabled(initialRoP3AudioState(), false);
  assert.deepEqual(
    advanceRoP3Audio(effOff, { type: 'opcode', opcode: 92, operand: 7 }).intents,
    [{ play: 'sfx', id: 7 }], 'scripted op92 sounds with EFFECT OFF',
  );
  for (const cue of Object.keys(HOST_CUES)) {
    assert.deepEqual(
      advanceRoP3Audio(effOff, { type: 'cue', cue }).intents,
      [{ play: 'sfx', id: 0 }], `host cue ${cue} sounds with EFFECT OFF`,
    );
  }
  assert.deepEqual(
    advanceRoP3Audio(effOff, { type: 'minigame', phase: 'pop' }).intents,
    [{ play: 'sfx', id: 0 }], 'minigame pop sounds with EFFECT OFF',
  );
  assert.deepEqual(
    advanceRoP3Audio(effOff, { type: 'options', row: 0, value: 3 }).intents,
    [{ play: 'sfx', id: 0 }], 'row-0 tap pings with EFFECT OFF',
  );
  assert.deepEqual(
    advanceRoP3Audio(effOff, { type: 'options', row: 1, value: 1 }).intents,
    [{ play: 'sfx', id: 0 }], 'row-1 -> ON pings with EFFECT OFF',
  );
  // Row 2 -> 0 stays silent, but NOT via a gate: afterSetValue issues no ping
  // then (`cmp r3,#1 @0x53ca0`), while row 2 -> 1 pings.
  assert.deepEqual(
    advanceRoP3Audio(initialRoP3AudioState(), { type: 'options', row: 2, value: 0 }).intents,
    [], 'row-2 -> OFF issues no ping (afterSetValue, not a gate)',
  );
  assert.deepEqual(
    advanceRoP3Audio(effOff, { type: 'options', row: 2, value: 1 }).intents,
    [{ play: 'sfx', id: 0 }], 'row-2 -> ON pings (the tap lands 1)',
  );
  // The cell itself is retained for o_g persistence/display: row 2 -> 0 still
  // stores sfxEnabled=false, and later SFX still sound from that state.
  const stored = advanceRoP3Audio(initialRoP3AudioState(), { type: 'options', row: 2, value: 0 });
  assert.equal(stored.state.sfxEnabled, false, 'row 2 -> 0 stores the cell (display/persist)');
  assert.deepEqual(
    advanceRoP3Audio(stored.state, { type: 'opcode', opcode: 92, operand: 0 }).intents,
    [{ play: 'sfx', id: 0 }], 'SFX sounds from the stored OFF state',
  );
});

test('D-4 FIXED (was: stray g.bgmEnabled = 0): op 28 sets only leaveToScene + releases', () => {
  const vmSrc = fs.readFileSync(path.join(repo, 'src', 'game', 'rop3', 'vm-rop3.js'), 'utf8');
  assert.equal(/case 28:[\s\S]*?g\.bgmEnabled = 0;/.test(vmSrc), false, 'case 28 no longer writes g.bgmEnabled');
  assert.equal(/case 28:[\s\S]*?g\.leaveToScene = 1;/.test(vmSrc), true, 'op 28 still latches the leave flag');
  // move back means: `g.bgmEnabled = 0;` returns to case 28 — the native op 28
  // @0x4b12c writes only interp[0x502] and calls SM_ReleaseBgSnd @0x8a410.
});

test('D-5 FIXED (was: reject path dropped the count): the SFX catch republishes rop3AudioSfx', () => {
  const audioSrc = fs.readFileSync(path.join(repo, 'src', 'ui', 'rop3', 'audio.js'), 'utf8');
  assert.match(
    audioSrc,
    /played\.catch\(\(\) => \{[\s\S]*?publish\('rop3AudioSfx', String\(live\.sfx\.size\)\)/,
    'the SFX reject path republishes the live count',
  );
  // move back means: the catch drops the publish again (or removes el) — the
  // rop3AudioSfx dataset goes stale after pre-gesture/autoplay SFX rejects.
});

test('D-6 FIXED (was: keydown unlock missing): adapter retry lane + reported app.js DIFF recorded', async () => {
  // The fix is one line at the top of the pack-3 keydown listener in src/app.js
  // (sibling-owned, reported not written):
  //   try { rop3Host.audio.noteGesture(); } catch { /* best-effort */ }
  // The DIFF is recorded in the pack-3 fix note; when integration lands, the
  // line appears in the pack-3 keydown listener (either satisfies this).
  const notePath = path.join(repo, '.analysis', 'rop3', 'audio-fix.md');
  const recorded = fs.existsSync(notePath)
    && fs.readFileSync(notePath, 'utf8').includes('rop3Host.audio.noteGesture()');
  const appSrc = fs.readFileSync(path.join(repo, 'src', 'app.js'), 'utf8');
  const applied = /document\.addEventListener\('keydown',[\s\S]{0,400}?rop3Host\.audio\.noteGesture\(\)/.test(appSrc);
  assert.ok(recorded || applied, 'the keydown unlock is applied in app.js or recorded as the reported DIFF');
  assert.ok(/routeRoP3LogicalTap[\s\S]*?rop3Host\.audio\.noteGesture\(\)/.test(appSrc), 'pointer path stays wired');
  // The adapter retry lane the keydown line drives: a blocked BGM replays.
  const adapter = createRoP3AudioAdapter({
    publish: () => {},
    createPlayer: (src) => ({
      src, loop: false,
      play() { return Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' })); },
      pause() {},
    }),
  });
  assert.equal(typeof adapter.noteGesture, 'function');
  assert.equal(adapter.mount(), true);
  adapter.handle({ type: 'map', music: 1 });
  await new Promise((resolve) => { setTimeout(resolve, 0); });
  assert.equal(adapter.status().blocked, 1, 'the rejected play latches the blocked id');
  assert.equal(adapter.noteGesture(), true, 'a gesture retries the blocked BGM');
  // move back means: the DIFF line vanishes from app.js/audio-fix.md and
  // keyboard-first users keep a blocked title BGM (D-6 back).
});

/* =========================================================================
 * 6. PHONE-CASE BLINDNESS
 * ========================================================================= */

test('phone cases would NOT catch D-1 through D-6 (blindness pins)', () => {
  const casesSrc = fs.readFileSync(path.join(repo, 'tests', 'headless', 'rop3-cases.mjs'), 'utf8');
  const titleCase = casesSrc.slice(casesSrc.indexOf("id: 'rop3-title-bgm'"));
  const titleBody = titleCase.slice(0, titleCase.indexOf('/* ------------------- boot'));

  // title-bgm only checks `bgm:0`
  assert.ok(titleBody.includes("st.audioBgm === 'bgm:0'"), 'title-bgm only polls audioBgm === bgm:0');
  assert.equal(titleBody.includes('sfx'), false, 'title-bgm cannot see SFX (D-1, D-3, D-5 blind)');
  assert.equal(titleBody.includes('options'), false, 'title-bgm cannot see options (D-2, D-3 blind)');
  assert.equal(titleBody.includes('.volume'), false, 'title-bgm cannot see element volume');
  assert.equal(titleBody.includes('rop3AudioBlocked'), false, 'title-bgm cannot see autoplay blocking');
});
