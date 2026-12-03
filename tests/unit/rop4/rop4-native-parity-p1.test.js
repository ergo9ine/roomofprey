// Consolidated unit suite (35 source files): tests/unit/rop4/rop4-native-parity-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { checkCollectBonus4, defaultCash4, getBuyItem4, insertBonusItems4, ROP4_BONUS_ITEMS, ROP4_CASH_RECORD_BYTES, setBuyItem4 } from '../../../src/packs/rop4/core/bonus.js';
import { createRoP4Boot } from '../../../src/packs/rop4/core/boot.js';
import { camera4FromBlock, camera4ToBlock, initCameraVar4, procCamera4, setEffCover4 } from '../../../src/packs/rop4/core/camera.js';
import * as C from '../../../src/packs/rop4/core/camera.js';
import { createCollectGame } from '../../../src/packs/rop4/core/collection.js';
import { decodeCommon4, emptyCommonLanes4, getBit4, ROP4_MINIMAP_GATING, set2Bit4 } from '../../../src/packs/rop4/core/common-record.js';
import * as K from '../../../src/packs/rop4/core/common-record.js';
import { createCsvRowsA } from '../../../src/packs/rop4/core/csv-rows.js';
import { cursorFrameCell4, drawCursor4, drawEffect4, pressOkKey4, procCursor4 } from '../../../src/packs/rop4/core/cursor-frame.js';
import { createCursorBlock4, cu8, CUR4, cw16, cw8, setCursorMot4 } from '../../../src/packs/rop4/core/cursor-move.js';
import * as E from '../../../src/packs/rop4/core/event-effects.js';
import { createInvTables4 } from '../../../src/packs/rop4/core/inventory-tables.js';
import { gainItem4, hasItem4, removeItemAll4, removeItemAt4, ROP4_ITEM_SLOT_COUNT } from '../../../src/packs/rop4/core/inventory.js';
import { arrayBag, Item4, itemSlotsBag } from '../../../src/packs/rop4/core/item-bag.js';
import { colAniOf, doorsOf, ncolAniOf, parOf, zonesOf } from '../../../src/packs/rop4/core/map-file.js';
import { MiniGame4 } from '../../../src/packs/rop4/core/minigames/core.js';
import { installNotebookA } from '../../../src/packs/rop4/core/notebook-data.js';
import { buildObjectTables4 } from '../../../src/packs/rop4/core/object-state.js';
import { FUNCTION_WIDTHS_ROP4 } from '../../../src/packs/rop4/core/opcode.js';
import { setActiveRoP4PatchPolicy, STRICT_ORIGINAL_ROP4_POLICY } from '../../../src/packs/rop4/core/patches/policy.js';
import * as PART from '../../../src/packs/rop4/core/particles.js';
import { Qte4, touchIsInRegion, umGetKeyValue } from '../../../src/packs/rop4/core/qte.js';
import { createUmRand } from '../../../src/packs/rop4/core/rng.js';
import { change255Alpha4 as __imp_10_change255Alpha4, parDrawn4 } from '../../../src/packs/rop4/core/room-particles.js';
import { diffRoP4Checkpoint, hasRoP4FirstSave, loadRoP4Cash, loadRoP4CashHave, loadRoP4Costume, loadRoP4KGame, loadRoP4Profile, markRoP4FirstSave, ROP4_OPTION_DEFAULTS, ROP4_SAVED_LANES, rop4KGameKey, rop4SlotEventKey, rop4SlotKey, saveRoP4Cash, saveRoP4Costume, saveRoP4KGame, saveRoP4Profile, saveRoP4Slot, wipeRoP4Common, wipeRoP4Data } from '../../../src/packs/rop4/core/save.js';
import { decodeRoP4Function, loadRoP4Scenario } from '../../../src/packs/rop4/core/scenario.js';
import { createRoP4CameraFx } from '../../../src/packs/rop4/core/state.js';
import { RoP4GameSession } from '../../../src/packs/rop4/core/vm.js';
import { achievementBarAnchor, buildAchievementBarSegments, calculateAchievementBudget, planAchievementBarForFrame } from '../../../src/packs/rop4/legacy-v1/render/achievement.js';
import { buildKeywordFrame } from '../../../src/packs/rop4/legacy-v1/render/notebook.js';
import { decodeChildToRgba, paletteKeyFlags, parseGbmChild } from '../../../src/packs/rop4/render/image-codec.js';
import { expandStagedChild, loadRestPixels, restPixelAssetUrl } from '../../../src/packs/rop4/render/images.js';
import { change255Alpha4 as __imp_11_change255Alpha4, drawMap4, drawTapeRects4, hexColorAlpha4, outOfFrameRects4, runMapOps4, spriteResFrame4, stagedChildToBlitImage4 } from '../../../src/packs/rop4/render/mapdraw.js';
import { createCp949Encoder, createMxFont } from '../../../src/packs/rop4/render/mxtext.js';
import { createObjects4, drawObjects4, makeObjectEnv4 } from '../../../src/packs/rop4/render/objectrt.js';
import { createParRaster4 } from '../../../src/packs/rop4/render/parpaint.js';
import { createSurface4 } from '../../../src/packs/rop4/render/prim565.js';
import * as P from '../../../src/packs/rop4/render/prim565.js';
import { mosaic4 } from '../../../src/packs/rop4/render/roomfx.js';
import { coverResource4, paintRoom4, roomSpriteRes4, ROP4_COVER_SPRITE } from '../../../src/packs/rop4/render/roompaint.js';
import { loadRoP4SpriteDef, parseRoP4SpriteDef, restSpriteDefUrl, spriteActionCount, spriteColRect, spriteMaxFrame } from '../../../src/packs/rop4/render/spritedef.js';
import { Fb565 } from '../../../src/packs/rop4/render/ui565.js';
import { spDrawEff, spMaxFrame, spriteResource } from '../../../src/packs/rop4/render/uisprite.js';
import { ROP4_BG_DIMS } from '../../../src/packs/rop4/resources/bg-dimensions.js';
import { ROP4_CSV_ASSET_BASE, ROP4_ROW_LAYOUTS, walkRoP4Row } from '../../../src/packs/rop4/resources/catalogs.js';
import { rop4CharGbmIdx, rop4CharSpriteDef } from '../../../src/packs/rop4/resources/character-sprites.js';
import { createRoP4AudioHost, createRoP4AudioPlayer, ROP4_AUDIO_BGM_BASE, ROP4_AUDIO_SFX_BASE } from '../../../src/packs/rop4/ui/audio-host.js';
import { createCollectServices } from '../../../src/packs/rop4/ui/collection-facade.js';
import { createRoP4Device } from '../../../src/packs/rop4/ui/device-facade.js';
import { EventMgrUi } from '../../../src/packs/rop4/ui/eventmgr.js';
import { createEventPresenter } from '../../../src/packs/rop4/ui/eventpresenter.js';
import { BaseFrame, createFrameHost } from '../../../src/packs/rop4/ui/framehost.js';
import { CASH_COSTUME } from '../../../src/packs/rop4/ui/frames/costume-buy.js';
import { QTE_KEYS } from '../../../src/packs/rop4/ui/qtehost.js';
import { changeHsb565 } from '../../../src/platform/primitives/rgb565.js';
import { crc as __imp_0_crc, loadBattleVectors, makeBattle, snapshot } from '../../helpers/rop4-battle-env.js';
import { makeInvHost, oracleTables, replayInventory } from '../../helpers/rop4-inv-host.js';
import { crc as __imp_4_crc, fullSnapshot, loadSeqs as __imp_2_loadSeqs, loadVectors, makeEnv as __imp_3_makeEnv, makeGfx } from '../../helpers/rop4-minigame-env.js';
import { contentBundle, fixturesA, replayA, reportBad as __imp_7_reportBad } from '../../helpers/rop4-notebook-a-host.js';
import { fixturesB, replayB, reportBad as __imp_5_reportBad } from '../../helpers/rop4-notebook-b-host.js';
import { fixturesC, replayC, reportBad as __imp_6_reportBad } from '../../helpers/rop4-notebook-c-host.js';
import { makeNbHost } from '../../helpers/rop4-notebook-host.js';
import { replayParticleCase, replayRoomCase } from '../../helpers/rop4-particle-replay.mjs';
import { crc as __imp_9_crc, loadQteVectors, loadSeqs as __imp_8_loadSeqs, makeQteEnv, makeQteGfx, qteSnapshot } from '../../helpers/rop4-qte-env.js';
import { nodeAssets, ROOT as __imp_1_ROOT } from '../../helpers/rop4-ui-assets.js';
import { replayScenario } from '../../helpers/rop4-ui-host.js';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto, { createHash } from 'node:crypto';
import fs, { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop4-parity-audio.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    setActiveRoP4PatchPolicy(STRICT_ORIGINAL_ROP4_POLICY);
    await __suiteDescribe("rop4-parity-audio", async () => {
/** Pack-4 native parity — audio (audit 2026-10-01, `[rop4-parity-audio]`).
 *
 *  Native vectors come from the Unicorn harness `tools/rop-audit/rop4-audio-cpu.py`
 *  (fixtures under `tests/fixtures/rop4-parity-audio/`): the REAL SoundMgr / EventMgr::SetPlayBg /
 *  GameFrame::PlayGameBgMusic instruction words run over randomised op / option / pause scripts, and the
 *  platform-layer call log (MC_mdaPlay / Stop / Pause / Resume / ClipFree / ClipSetVolume) is folded into
 *  AUDIBLE events. The port (audio-host.js descriptors -> createRoP4AudioPlayer over recording elements)
 *  must produce the identical event stream.
 *
 *  1. Word pins: the routing / gates / pause / resume / volume words of SoundMgr.
 *  2. The APK side of the volume path (AudioBridge.volume / outputGain, AUDIO_ON_GAIN_PERCENT = 100): the
 *     gain of any non-negative-clamped, non-zero level is 1.0 — the port plays at element volume 1 and a
 *     negative / zero signed option byte is silent.
 *  3. Replay of the 160 native scripts (4123 steps) through the port.
 */


const ROOT = new URL('../', __TESTS_URL);
const BIN = fs.readFileSync(new URL('.analysis/rop4/native/libroomofprey4.arm32', ROOT));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const fixture = JSON.parse(fs.readFileSync(new URL('tests/fixtures/rop4-parity-audio/audio-vectors.json', ROOT), 'utf8'));

/* ------------------------------------------------------------ 1. words */

test('native words: SoundMgr::PlaySound @0xc9574 routes BGM on r2 == -1 and effects on r2 == 1, behind the two option gates', () => {
  assert.equal(u32(0xc9594), 0xe1d331d3, 'ldrsb r3,[r3,#0x13] @0xc9594 (BGM option byte, signed)');
  assert.equal(u32(0xc95a4), 0xe1d331d4, 'ldrsb r3,[r3,#0x14] @0xc95a4 (SFX option byte, signed)');
  assert.equal(u32(0xc95cc), 0xe3780001, 'cmn r8,#1 @0xc95cc: BGM request');
  assert.equal(u32(0xc95d4), 0xe3580001, 'cmp r8,#1 @0xc95d4: effect request');
  assert.equal(branchTarget(0xc95b8), 0xc90e0, 'IsBGSound');
  assert.equal(branchTarget(0xc9604), 0xc90fc, 'IsEffSound');
  // BGM arm: StopBgm -> FreeBGM -> LoadBGM -> PlayBgm(id, 1) (tail)
  assert.equal(branchTarget(0xc9668), 0xc9544, 'SM_StopBgmSound');
  assert.equal(branchTarget(0xc9670), 0xc917c, 'SM_FreeBGMSound');
  assert.equal(branchTarget(0xc967c), 0xc91ac, 'SM_LoadBGMSound');
  assert.equal(u32(0xc9688), 0xe3a02001, 'mov r2,#1 @0xc9688: BGM always loops');
  assert.equal(branchTarget(0xc9690), 0xc949c, 'tail SM_PlayBgmSound');
  // effect arm: StopEffectSound([+0x108]) then PlayEffSound(index, 0) (tail); never touches the BGM
  assert.equal(branchTarget(0xc9638), 0xc9514, 'SM_StopEffectSound');
  assert.equal(u32(0xc9644), 0xe3a02000, 'mov r2,#0 @0xc9644: effects never loop');
  assert.equal(branchTarget(0xc964c), 0xc9444, 'tail SM_PlayEffSound');
  // bounds: `lsl #16; cmp #0x150000` (22 BGM ids) / `cmp #0x400000` (65 effect ids), unsigned
  assert.equal(u32(0xc90ec), 0xe3510815, 'IsBGSound cmp r1,#0x150000');
  assert.equal(u32(0xc90f0), 0x83a00000, 'movhi r0,#0 (unsigned higher)');
  assert.equal(u32(0xc9108), 0xe3510501, 'IsEffSound cmp r1,#0x400000');
  assert.equal(u32(0xc90e0), 0xe2411e63, 'sub r1,r1,#0x630 / #0xc = 0x63c base');
  assert.equal(u32(0xc90fc), 0xe2411e65, 'sub r1,r1,#0x650');
  assert.equal(u32(0xc9100), 0xe2411002, 'sub r1,r1,#2 = 0x652 base');
  assert.equal(ROP4_AUDIO_BGM_BASE, 0x63c);
  assert.equal(ROP4_AUDIO_SFX_BASE, 0x652);
});

test('native words: SM_Pause @0xc93fc pauses BGM + the last effect clip ungated; SM_Resume @0xc9380 is gated on both option bytes', () => {
  // SM_Pause: MC_mdaPause(bgm clip) then MC_mdaPause(clip[+0x108]) then [+0x10e] = 1
  assert.equal(branchTarget(0xc9410), 0xd92b4);
  assert.equal(branchTarget(0xc9434), 0xd92b4);
  assert.equal(u32(0xc943c), 0xe5c4310e, 'strb r3,[r4,#0x10e]');
  // SM_Resume: BGM byte == 0 skips EVERYTHING (beq @0xc93a0 -> return); SFX byte == 0 skips the effect resume
  // and leaves the pause flag set (beq @0xc93c0 -> return, the flag clear @0xc93ec is after the SFX gate)
  assert.equal(u32(0xc9398), 0xe1d331d3, 'ldrsb BGM byte @0xc9398');
  assert.equal(u32(0xc939c), 0xe3530000);
  assert.equal(u32(0xc93a0), 0x0a000012, 'beq @0xc93f0 (return)');
  assert.equal(branchTarget(0xc93b0), 0xd924c, 'MC_mdaResume(bgm)');
  assert.equal(u32(0xc93b8), 0xe1d331d4, 'ldrsb SFX byte @0xc93b8');
  assert.equal(u32(0xc93c0), 0x0a00000a, 'beq @0xc93f0 (return, flag NOT cleared)');
  assert.equal(branchTarget(0xc93e4), 0xd924c, 'MC_mdaResume(effect clip)');
  assert.equal(u32(0xc93ec), 0xe5c5310e, 'strb r3,[r5,#0x10e] (flag clear)');
});

test('native words: volume = 20 x signed option byte through MC_mdaClipSetVolume (BGM at every play, effects at every play)', () => {
  assert.equal(u32(0xc9374), 0xe3a03014, 'SM_SetBgmVolume mov r3,#0x14');
  assert.equal(u32(0xc9378), 0xe0010193, 'mul r1,r3,r1');
  assert.equal(branchTarget(0xc937c), 0xd90f0, 'tail MC_mdaClipSetVolume');
  assert.equal(u32(0xc935c), 0xe3a03014, 'SM_SetEffectVolume mov r3,#0x14');
  assert.equal(branchTarget(0xc94f0), 0xc9368, 'SM_PlayBgmSound calls SM_SetBgmVolume(signed byte) before mdaPlay');
  assert.equal(branchTarget(0xc9478), 0xc9350, 'SM_PlayEffSound calls SM_SetEffectVolume(signed byte) before mdaPlay');
  assert.equal(u32(0xc92d8), 0xe3a01064, 'the effect bank is preloaded at volume 100');
  // MC_mdaClipSetVolume dispatches on the clip type: 2 MEDIAPLAYER -> setMusicVolume, 3 SOUNDPOOL -> setSoundVolume
  assert.equal(branchTarget(0xd9148), 0xdcaa4, 'type 2 -> AndroidService::setMusicVolume');
  assert.equal(branchTarget(0xd9130), 0xdcae4, 'type 3 -> AndroidService::setSoundVolume');
});

test('native words: Map::LoadSceneInfo stores the scene default BGM and a 0xFF default stops the BGM (the harness `scene` op)', () => {
  assert.equal(u32(0xab468), 0xe5d13004, 'ldrb r3,[r1,#4] (scene record byte 4 = header.bgm)');
  assert.equal(u32(0xab474), 0xe35300ff, 'cmp r3,#0xff');
  assert.equal(u32(0xab47c), 0xe5c03002, 'strb r3,[r0,#2]: [[_cGVar+0x9c]+2] — the restore source of op108(100)');
  assert.equal(u32(0xab480), 0x0a000006, 'beq @0xab4a0 (the 0xFF sentinel)');
  assert.equal(branchTarget(0xab4a8), 0xc9570, 'SoundMgr::StopSound — a stop, not a restore, on the sentinel');
  // op108 / the options-close replay: SetPlayBg stores the RAW s8 before any range test; PlayGameBgMusic replays it
  assert.equal(u32(0x83570), 0xe5c01007, 'SetPlayBg strb r1,[r0,#7] (every operand, even out of range)');
  assert.equal(u32(0x83558 + 4), 0xe3510064, 'SetPlayBg cmp r1,#0x64 (restore)');
  assert.equal(u32(0x94604), 0xe1d010d7, 'PlayGameBgMusic ldrsb r1,[r0,#7]');
  assert.equal(branchTarget(0x9461c), 0xc9574, 'PlayGameBgMusic tails PlaySound(id + 0x63c, -1, 0) with no range special case');
});

/* ------------------------------------------------- 2. APK gain rule */

/** `AudioBridge.volume([J)I` + `outputGain(I)F` with the manifest percent (dex words in the fixture). */
function apkGain(level) {
  const apk = fixture.apk;
  assert.ok(apk.volume.some((l) => l.includes('Ljava/lang/Math;->min')), 'volume clamps with Math.min');
  assert.ok(apk.volume.some((l) => l.includes('Ljava/lang/Math;->max')), 'volume clamps with Math.max');
  assert.ok(apk.volume.some((l) => l.includes('const/16 v1, #100')), 'upper clamp 100');
  assert.ok(apk.outputGain.some((l) => l.includes('if-nez v2')), 'outputGain(0) -> 0f');
  assert.ok(apk.outputGain.some((l) => l.includes('div-float/2addr v2, v1')), 'divided by 100f');
  const v = Math.max(0, Math.min(100, level));
  if (v === 0) return 0;
  const percent = apk.manifestGainPercent.value;
  return (percent === 0 ? v : percent) / 100;
}

test('APK: the manifest pins AUDIO_ON_GAIN_PERCENT = 100, so every non-zero clamped level plays at gain 1.0 and 0 mutes', () => {
  assert.equal(fixture.apk.manifestGainPercent.value, 100);
  assert.equal(fixture.apk.manifestGainPercent.type, 16, 'int_dec');
  assert.equal(apkGain(20), 1, 'the on-byte 1 -> 20 -> full gain');
  assert.equal(apkGain(40), 1, 'the default-installed byte 2 -> 40 -> full gain');
  assert.equal(apkGain(0), 0);
  assert.equal(apkGain(-20), 0, 'a negative signed byte clamps to 0 = silent');
  assert.equal(apkGain(2540), 1, 'a corrupt 127 -> 2540 clamps to 100 = full gain');
  // the volume the bridge applies is read at every play (SoundPool.play(..., volume, volume, ...) / MediaPlayer.setVolume)
  assert.ok(fixture.apk.applyMusicVolume.some((l) => l.includes('MediaPlayer;->setVolume')));
  assert.ok(fixture.apk.playSound.some((l) => l.includes('SoundPool;->play')));
});

test('APK: the activity is landscape-locked (screenOrientation = 0) and the registry / host lock agree', async () => {
  assert.equal(fixture.apk.screenOrientation.value, 0, 'SCREEN_ORIENTATION_LANDSCAPE');
  const reg = await import("../../../src/game/registry.js");
  assert.equal(reg.ROP4_PACK.orientation, 'landscape');
  assert.equal(reg.getPackOrientation(reg.ROP4_PACK), 'landscape', 'the host locks from the registry, never a constant');
  const { rop4LogicalSize } = await import("../../../src/packs/rop4/core/boot.js");
  assert.deepEqual(rop4LogicalSize(), { width: 400, height: 240 }, 'the landscape logical frame');
});

/* ------------------------------------------------- 3. replay */

const s8 = (v) => ((v & 0xff) << 24) >> 24;

class RecEl {
  constructor(src, log) {
    this.src = src;
    this.log = log;
    this.loop = false;
    this.volume = 1;
    this.attrs = {};
    this.started = false;
    this.paused = false;
  }

  setAttribute(k, v) { this.attrs[k] = v; }

  removeAttribute(k) { if (k === 'src') this.log.push(['release', this]); }

  play() { this.log.push(['play', this]); return Promise.resolve(); }

  pause() { this.log.push(['pause', this]); }

  load() {}

  remove() {}
}

function foldPortLog(raw) {
  const out = [];
  for (let i = 0; i < raw.length; i += 1) {
    const [k, el] = raw[i];
    const kind = el.attrs['data-rop4'];
    const asset = Number(String(el.src).split(':')[1]);
    if (k === 'play') {
      if (!el.started) {
        el.started = true;
        el.paused = false;
        out.push(['play', kind, asset, kind === 'bgm' ? (el.loop ? 1 : 0) : (el.loop ? 1 : 0), el.volume]);
      } else if (el.paused) {
        el.paused = false;
        out.push(['resume', kind]);
      }
    } else if (k === 'pause') {
      const next = raw[i + 1];
      if (next && next[0] === 'release' && next[1] === el) {
        // release() = pause + release: one stop
        if (el.started) { el.started = false; out.push(['stop', kind, asset]); }
        i += 1;
      } else if (el.started && !el.paused) {
        el.paused = true;
        out.push(['pause', kind]);
      }
    } else if (k === 'release') {
      if (el.started) { el.started = false; out.push(['stop', kind, asset]); }
    }
  }
  return out;
}

function runPort(script) {
  const tracks = [];
  for (let id = 1596; id <= 1682; id += 1) tracks.push({ assetId: id, record: id, kind: id < 1618 ? 'bgm' : 'sfx', index: 0 });
  const host = createRoP4AudioHost({ tracks, srcFor: (t) => `asset:${t.assetId}` });
  host.setOptionBytes({ bgm: script.bgmOpt, sfx: script.sfxOpt });
  const raw = [];
  const player = createRoP4AudioPlayer({ createAudio: (src) => new RecEl(src, raw) });
  let bgmOpt = script.bgmOpt;
  let sfxOpt = script.sfxOpt;
  const results = [];
  const apply = (descriptors) => {
    for (const d of descriptors) {
      if (d.kind === 'bgm') player.playBgm(d);
      else if (d.kind === 'sfx') player.playSfx(d);
    }
  };
  for (const op of script.ops) {
    raw.length = 0;
    switch (op[0]) {
      case 'opt': bgmOpt = op[1]; sfxOpt = op[2]; host.setOptionBytes({ bgm: bgmOpt, sfx: sfxOpt }); break;
      case 'bgm': {
        const id = s8(op[1]);
        apply(host.consumeEffects([{ type: 'bgm', bgmId: id, mode: id === 100 ? 'restore' : id < 0 ? 'stop' : 'play' }]));
        break;
      }
      case 'sfx': apply(host.consumeEffects([{ type: 'sound', soundId: op[1] + 0x652 }])); break;
      case 'stop': apply(host.consumeEffects([{ type: 'soundStop' }])); break;
      case 'scene': host.setSceneDefaultBgm(op[1]); apply(host.consumeEffects([])); break;
      case 'lastReq': apply(host.consumeEffects([{ type: 'bgm', mode: 'lastRequested' }])); break;
      case 'pause': player.suspend(); break;
      case 'resume': player.resume({ bgm: s8(bgmOpt) !== 0, sfx: s8(sfxOpt) !== 0 }); break;
      default: throw new Error(op[0]);
    }
    results.push(foldPortLog(raw));
  }
  return results;
}

/** Native events with the `vol` entries folded into the following play (gain via the APK rule). */
function foldNative(events) {
  const out = [];
  let pendingVol = { music: null, sound: null };
  for (const e of events) {
    if (e[0] === 'vol') { pendingVol[e[1]] = e[2]; continue; }
    if (e[0] === 'play') {
      const type = e[1] === 'bgm' ? 'music' : 'sound';
      const gain = pendingVol[type] === null ? 1 : apkGain(pendingVol[type]);
      out.push(['play', e[1], e[2], e[3], gain]);
      pendingVol = { music: null, sound: null };
    } else out.push(e);
  }
  return out;
}

test('boot: the SoundMgr ctor preloads the 65-slot effect bank at volume 100 (SM_LoadEffectSound @0xc923c)', () => {
  for (const s of fixture.scripts) {
    assert.equal(s.boot.creates, 65);
    assert.equal(s.boot.vol100, 65);
  }
});

test('Unicorn replay: 160 randomised op / option / pause / scene / replay scripts give the identical audible event stream', () => {
  let steps = 0;
  fixture.scripts.forEach((script, si) => {
    const port = runPort(script);
    script.steps.forEach((st, i) => {
      steps += 1;
      assert.deepEqual(port[i], foldNative(st.events),
        `script ${si} step ${i} ${JSON.stringify(st.op)} (opts bgm=${script.bgmOpt} sfx=${script.sfxOpt})`);
    });
  });
  assert.ok(steps > 4000, `replayed ${steps} steps`);
});
    });
  } finally {
    setActiveRoP4PatchPolicy(null);
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-battle-presenter.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-battle-presenter", async () => {
// The battle lane (ops 58 / 59 / 60) and the QTE (op 38) on the native event frame: src/ui/rop4/eventpresenter.js over
// src/ui/rop4/eventmgr.js + battlehost.js / qtehost.js (the objects themselves are replayed against the shipped code under Unicorn by
// tests/rop4-parity-battle.test.js and tests/rop4-parity-qte.test.js). This file proves the frame wiring: the intro timeline, the op 58
// text box through the shipped text machine, BattleEnd, and the QTE window / verdicts - with the real staged art (every sprite def and
// image container is loaded from public/assets4).

const root = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..', 'public');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(root, String(p).replace(/^\//, '')), 'utf8'));
const scenario = loadRoP4Scenario(await fetchJson('assets4/scenario.json'));
const sceneStrings = (id) => {
  const map = scenario.byScene.get(id);
  return (sid) => {
    const e = map.strings.entries.find((x) => x.id === sid);
    if (!e?.hex) return null;
    const b = Uint8Array.from(e.hex.match(/../g), (h) => parseInt(h, 16));
    const z = b.indexOf(0);
    return z < 0 ? b : b.subarray(0, z);
  };
};

async function open(sinks = {}, strings = () => null) {
  let t = 0;
  const pres = await createEventPresenter({ fetchJson, root: 'assets4', clock: () => t, font: null });
  assert.deepEqual(pres.missing, [], 'every art of the TALK pages is staged');
  const step = (n = 1) => { let ops = []; for (let i = 0; i < n; i += 1) { t += 25; ops = pres.step(); } return ops; };
  return { pres, step, begin: () => pres.begin({ view: pres.viewFor(324, 240), getString: strings, sinks }) };
}

// [P4-C32] DrawTextBackGround's Block B as the original draws it on an op 58 frame (B-S12 design Appendix B: the shipped game under
// unicorn, scene 86 F0's tokens): fillRect(0, 202, 360, 38) + UI_DrawSingleComponent(4) = drawRegion(df1897_0 child 0, 400 x 42 at
// (218, 181), anchor 0x12, alpha 255, mode 3)
const BAR = { op: 'fill', x: 0, y: 202, w: 360, h: 38, rgb: 0 };
const COMP4 = { op: 'region', rec: 'df1897_0', child: 0, sx: 0, sy: 0, w: 400, h: 42, t: 0, x: 218, y: 181, anchor: 0x12, alpha: 255, mode: 3 };
const isBar = (o) => isDeepStrictEqual(o, BAR);
const isComp4 = (o) => isDeepStrictEqual(o, COMP4);

test('battle intro on the event frame: state 0 for 10 draws, state 1 for 10 (faces slide in), then the hold of op 60 releases', async () => {
  const { pres, step, begin } = await open({ getParam0: () => 5, setParam0() {} });
  const tok = [8, 6, 0, 8, 5]; // scene 86, op 60 F0
  await pres.prepare(60, tok);
  begin();
  pres.battleStart(tok);
  const bt = pres.battle;
  assert.equal(bt.active, true);
  assert.equal(bt.busy, 0);
  assert.equal(pres.em.op, 60);
  const states = [];
  for (let f = 0; f < 24; f += 1) { step(); states.push([bt.busy, bt.bt.m.s8(0x31b), pres.em.op]); }
  // DrawBattle @0x89604: timer 10 -> 9 .. 1 (state 0), the 10th draw arms state 1 / timer 10, again 10 draws -> state 2
  assert.deepEqual(states.slice(0, 9).map((s) => s[0]), new Array(9).fill(0));
  assert.deepEqual(states[8], [0, 1, 60]);
  assert.deepEqual(states[9], [1, 10, 60]);
  assert.deepEqual(states[18], [1, 1, 60]);
  assert.equal(states[19][0], 2);
  assert.equal(states[19][2], 60, 'the op 60 hold sees +0x320 > 1 on the next frame (TickMovie @0x86e2c)');
  assert.equal(states[20][2], -1, 'released');
  // the frame draws sprites for both faces once state 1 runs
  const ops = pres.step();
  assert.ok(ops.filter((o) => o.op === 'region' || o.op === 'region2').length > 30, 'faces + gauge + chrome');
});

test('a skip raised during the intro releases the op 60 hold (MovieSkip case 60 @0x86a64) and keeps the battle drawing', async () => {
  const { pres, step, begin } = await open({ getParam0: () => 5 });
  const tok = [8, 6, 0, 8, 5];
  await pres.prepare(60, tok);
  begin();
  pres.battleStart(tok);
  step(3);
  pres.key('release', 0x40000); // EventMgr::KeyReleased: the skip flag +0x7c5
  step(2);
  assert.equal(pres.em.op, -1, 'MovieSkip returned 1 (+0x320 <= 1)');
  assert.ok(pres.battle.busy <= 1, 'the intro itself keeps running');
  assert.equal(pres.battle.active, true);
});

test('op 58 BattleTwo: cells, the quarrel text box through the text machine, OK ends it with InitBattleTextBox; op 59 releases the battle', async () => {
  const { pres, step, begin } = await open({ getParam0: () => 5 }, sceneStrings(86));
  const tok = [8, 6, 0, 8, 5];
  await pres.prepare(60, tok);
  begin();
  pres.battleStart(tok);
  step(22);
  pres.text(58, [0, 8, 6, 8, 0, 63, 0]); // scene 86 F0 op 58
  const bt = pres.battle.bt;
  assert.equal(bt.m.s8(0x320), 3, '+0x320 := 3 @0x89e50');
  assert.equal(bt.m.u8(0x319), 1);
  assert.equal(pres.em.tb.mode, 10, 'SetTextBox(id, 0xa)');
  assert.equal(pres.em.tb.f319, 1, 'the text machine knows it is a battle box');
  assert.equal(pres.em.frame.UI_GetSceneIndex(), 2, 'TALK_QUARRAL');
  // [P4-C32] the line's frame: op 0x3a misses the bar table (b @0x84554) and reaches the tail @0x84688; a battle is up (+0x318) and no
  // quarrel select (+0x31a), so Block B draws the bar and comp 4 - first from PreRender (@0x8ab1c, the first draw of the event frame),
  // again from the PostRender battle arm after DrawBattleFace (@0x8a6c4), over the faces
  const f0 = step();
  const pairs = f0.map((o, i) => (isBar(o) && isComp4(f0[i + 1]) ? i : -1)).filter((i) => i >= 0);
  assert.equal(pairs.length, 2, 'Block B twice, as the original');
  assert.equal(pairs[0], 0, 'PreRender: under everything else of the frame');
  assert.ok(f0.slice(pairs[0] + 2, pairs[1]).filter((o) => o.op === 'region').length > 10, 'the faces between the two');
  step(40); // typed out
  assert.ok(pres.em.tb.cur >= pres.em.tb.plen, 'the line is complete');
  let released = false;
  for (let i = 0; i < 12 && !released; i += 1) {
    pres.key('press', 0x10);
    step();
    pres.key('release', 0x10);
    step(3);
    released = pres.em.op === -1;
  }
  assert.equal(released, true, 'KeyPressedInTextBox -> InitBattleTextBox @0x85964, TickMovie @0x86f20 releases');
  assert.equal(pres.em.tb.id, -1);
  const closed = step();
  assert.equal(closed.filter(isBar).length, 0, 'the box closed: IsTalkState @0x7e6c4 is 0 and op -1 is not 0x41 (return @0x8453c)');
  assert.equal(pres.battle.active, true, 'the faces and the gauge stay until BattleEnd');
  pres.battleEnd(1); // op 59 / the gauge win
  assert.equal(pres.battle.active, false);
  assert.equal(pres.battle.busy, -1, 'ReleaseBattle @0x80c88: +0x320 := 0xff');
  assert.equal(pres.battle.bt.m.s16(0x3b0), -1, 'the face slots are back to the template');
});

test('DrawTextBackGround @0x8450c: the battle tail (Block B @0x846a0-@0x84730) needs a battle (+0x318) and no quarrel select (+0x31a)', async () => {
  const { pres, step, begin } = await open({ getParam0: () => 5 }, sceneStrings(86));
  const tok = [8, 6, 0, 8, 5];
  await pres.prepare(60, tok);
  begin();
  pres.battleStart(tok);
  step(22);
  pres.text(58, [0, 8, 6, 8, 0, 63, 0]);
  step();
  const em = pres.em;
  const g = em.frame.host.gfx;
  const run = () => { g.reset(); em.drawTextBackGround(g); return JSON.parse(JSON.stringify(g.ops)); };
  assert.deepEqual(run(), [BAR, COMP4], 'op 0x3a, a box, a battle: the tail only');
  const select = em.select;
  em.select = { f31a: 1 };
  assert.deepEqual(run(), [], 'a quarrel select up: `bne` return @0x8469c');
  em.select = select;
  em.battle.bt.m.w8(0x318, 0);
  assert.deepEqual(run(), [], 'no battle: `beq` return @0x84690');
  em.battle.bt.m.w8(0x318, 1);
  const op = em.op;
  em.op = 0x42;
  assert.deepEqual(run(), [BAR, BAR, COMP4], 'a bar op: the bar @0x8460c falls into the tail');
  em.op = 0x4e;
  assert.deepEqual(run(), [{ op: 'fillBlend', x: 0, y: 0, w: 360, h: 240, mode: 3, argb: 0xff4b4a4a }, BAR, COMP4], 'op 0x4e: @0x84734, then the tail (@0x8477c)');
  const id = em.tb.id;
  em.tb.id = -1;
  em.op = 0x41;
  assert.deepEqual(run(), [BAR, BAR, COMP4], 'no box, op 0x41: the bar, then the tail');
  em.op = 0x3a;
  assert.deepEqual(run(), [], 'no box, any other op: return before the tail (@0x8453c)');
  em.tb.id = id;
  em.op = op;
  assert.deepEqual(run(), [BAR, COMP4]);
});

test('QTE (op 38) on the event frame: the window opens by the object frames, a press inside the view wins da, silence loses db', async () => {
  const verdicts = [];
  const mk = async () => {
    const o = await open({ rand: createUmRand(1234), timerPaused: () => false, timerPause() {}, qteVerdict: (v) => verdicts.push(v) });
    const tok = [50, 50, 0, 0, 5, 6]; // x 50 %, y 50 %, kind 0 (tap), aux 0, da 5, db 6
    await o.pres.prepare(38, tok);
    o.begin();
    o.pres.qteStart(tok);
    return o;
  };
  const a = await mk();
  assert.equal(a.pres.qte.active, true);
  const m = () => a.pres.qte.obj.m;
  assert.equal(m().s8(0x5d), 0, 'phase 0 (intro)');
  a.pres.pointer('press', 200, 120); // a press during the intro does nothing
  a.step(2);
  assert.equal(m().u8(0x6e), 0);
  let f = 0;
  while (m().s8(0x5d) !== 1 && f < 60) { a.step(); f += 1; }
  assert.equal(m().s8(0x5d), 1, 'the window');
  a.pres.pointer('press', 380, 120); // the 40 px strip right of the view: Touch_IsInRegion fails
  a.step(2);
  assert.equal(m().u8(0x6e), 0);
  assert.equal(verdicts.length, 0);
  a.pres.pointer('press', 200, 120);
  a.step(2);
  a.pres.pointer('release', 200, 120);
  a.step(30);
  assert.deepEqual(verdicts, [{ win: true, event: 5 }]);
  assert.equal(a.pres.qte.active, false, 'FreeQTE');

  const b = await mk();
  for (let i = 0; i < 400 && verdicts.length < 2; i += 1) b.step();
  assert.deepEqual(verdicts[1], { win: false, event: 6 }, 'the timeout loses: db');
});

test('QTE keys: the required key answers its translateCode mask (numeral / direction), the skip mask is ignored', async () => {
  const verdicts = [];
  const o = await open({ rand: createUmRand(99), timerPaused: () => false, timerPause() {}, qteVerdict: (v) => verdicts.push(v) });
  const tok = [50, 50, 0, 0, 5, 6];
  await o.pres.prepare(38, tok);
  o.begin();
  o.pres.qteStart(tok);
  const m = o.pres.qte.obj.m;
  const req = m.s8(0x5a);
  let f = 0;
  while (m.s8(0x5d) !== 1 && f < 60) { o.step(); f += 1; }
  o.pres.key('press', 0x40000); // '#': QTE::keyPressed returns at once
  o.step();
  assert.equal(m.u8(0x6e), 0);
  // touch mode (+0x72 != 0): the OK key / a tap (0x10) is always the right key; the wrong other key resolves the window as a loss
  const wrong = req > 9 ? 0x80 : 0x1;
  o.pres.key('press', wrong);
  o.step(30);
  assert.equal(verdicts.length, 1);
  assert.equal(verdicts[0].win, false, 'a wrong key in the window ends it with the lose event');
});

test('op 25 LoadEyePlay: the compare card draws on the event frame until its sprite ends (FreeEyePlay), then the hold of TickMovie 25 releases', async () => {
  const { pres, step, begin } = await open({});
  const tok = [8];
  await pres.prepare(25, tok);
  begin();
  pres.eyeStart(tok);
  const bt = pres.battle.bt;
  assert.equal(bt.m.u8(0xf7), 1, 'the latch');
  assert.equal(bt.m.u8(0x140), 0, '+0x3b0 == -1 never equals operand 8: the "no match" card');
  assert.equal(pres.em.op, 25);
  let frames = 0;
  let drew = 0;
  while (bt.m.u8(0xf7) !== 0 && frames < 200) {
    step();
    frames += 1;
    if (pres.step().some((o) => o.op === 'region' || o.op === 'region2')) drew += 1;
  }
  assert.equal(bt.m.u8(0xf7), 0, 'DrawEyePlay ended the card (frame > SP_GetMaxFrame)');
  assert.ok(drew > 4, 'the card painted while it lived');
  step(2);
  assert.equal(pres.em.op, -1, 'TickMovie 25 released');
  // a skip releases the op while the card keeps drawing (MovieSkip 25 @0x869ec returns +0xf7)
  const second = await open({});
  await second.pres.prepare(25, tok);
  second.begin();
  second.pres.eyeStart(tok);
  second.step(1);
  second.pres.key('release', 0x40000);
  second.step(2);
  assert.equal(second.pres.em.op, -1);
  assert.equal(second.pres.battle.eyeActive, true);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-battle.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-battle", async () => {
      const crc = __imp_0_crc;
// Pack-4 battle lane: the shipped EventMgr routines (libroomofprey4.arm32) replayed step by step under Unicorn
// (tools/rop-audit/rop4-battle-cpu.py -> tests/fixtures/rop4-parity-battle/vectors.json); the port
// (src/game/rop4/battle4.js) must reproduce the battle window of the EventMgr object and the leaf-call log after every step.

const V = loadBattleVectors();
const FULL = process.env.ROP4_BATTLE_FULL && existsSync(process.env.ROP4_BATTLE_FULL)
  ? JSON.parse(readFileSync(process.env.ROP4_BATTLE_FULL, 'utf8')) : null;
const only = process.env.ROP4_BATTLE_ONLY === undefined ? null : Number(process.env.ROP4_BATTLE_ONLY);

const hexBytes = (h) => Buffer.from(h, 'hex');

const COMPS = [0, 1, 2, 3, 4, 5, 6, 0xf, 0x10];

function applyEnv(t, st, sc) {
  const [x, y, w, h, s10, s14] = sc.view;
  t.view.w16(2, x); t.view.w16(4, y); t.view.w16(6, w); t.view.w16(8, h); t.view.w16(0xa, s10); t.view.w16(0xe, s14);
  t.st.cvar = st.cv >>> 0;
  t.st.scene = st.scene;
  t.st.comps = Object.fromEntries(COMPS.map((c, i) => [c, (st.comps >> i) & 1]));
  t.st.sel = st.sel;
  t.st.efont = st.efont;
  t.st.maxf = sc.maxf;
}

function runStep(t, st, sc) {
  applyEnv(t, st, sc);
  for (const [off, hex] of st.pokes ?? []) {
    if (off >= 0x10000) t.gd.copy(off - 0x10000, hexBytes(hex)); else t.b.m.copy(off, hexBytes(hex));
  }
  const a = st.a ?? [];
  switch (st.k) {
    case 'start': t.b.battleStart(...a); return null;
    case 'two': return t.b.setTextBoxBattleTwo(...a);
    case 'end': t.b.battleEnd(a[0]); return null;
    case 'calc': return t.b.calcBattleParam(a[0]);
    case 'gmot': t.b.setBattleGaugeMot(); return null;
    case 'inittb': t.b.initBattleTextBox(); return null;
    case 'rel': t.b.releaseBattle(); return null;
    case 'frame': t.b.postRender(); return null;
    case 'back': t.b.drawBattleBack(); return null;
    case 'check': t.b.loadEyePlay(a[0]); return null;
    case 'sprend': t.b.uiOnSpriteEndFrame(a[0], a[1]); return null;
    default: throw new Error(`unknown step ${st.k}`);
  }
}

V.scenarios.forEach((sc, si) => {
  if (only !== null && si !== only) return;
  test(`pack 4 battle scenario #${si}: ${sc.steps.length} steps match the native EventMgr`, () => {
    const log = [];
    const usesEyeCheck = sc.steps.some((st) => st.k === 'check');
    const t = makeBattle(log, { patchPolicy: STRICT_ORIGINAL_ROP4_POLICY });
    // the scene-start state the oracle boots (EventMgr::EventMgr + InitValue): see tools/rop-audit/rop4_battle_guest.py boot_em
    t.b.m.copy(0, Buffer.from(sc.boot ?? V.boot, 'hex'));
    sc.steps.forEach((st, i) => {
      log.length = 0;
      const ret = runStep(t, st, sc);
      const snap = snapshot(t.b, t.gd);
      const want = sc.recs[i];
      const where = `scenario #${si} step ${i} (${st.k} ${JSON.stringify(st.a ?? [])})`;
      if (crc(snap) !== want[0] && FULL) {
        const w = Buffer.from(FULL.scenarios[si][i].snap, 'hex');
        const d = [];
        for (let j = 0; j < w.length; j += 1) if (w[j] !== snap[j]) d.push(`+${j}: native ${w[j]} port ${snap[j]}`);
        assert.fail(`${where}: window differs: ${d.slice(0, 16).join('; ')}`);
      }
      assert.equal(crc(snap), want[0], `${where}: battle window crc`);
      const lg = Buffer.from(JSON.stringify(log));
      if (crc(lg) !== want[1] && FULL) {
        const wl = FULL.scenarios[si][i].log;
        const n = Math.max(wl.length, log.length);
        for (let j = 0; j < n; j += 1) {
          if (JSON.stringify(wl[j]) !== JSON.stringify(log[j])) assert.fail(`${where}: log[${j}] native ${JSON.stringify(wl[j])} port ${JSON.stringify(log[j])}`);
        }
      }
      assert.equal(crc(lg), want[1], `${where}: leaf-call log crc`);
      assert.equal(log.length, want[2], `${where}: leaf-call count`);
      if (want[3] !== null) assert.equal(ret, want[3] & 1 ? 1 : 0, `${where}: return value`);
    });
  });
});

// ---- native instruction words the port is pinned to (libroomofprey4.arm32, text file offset == address) ----

const ELF = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..', '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const PINS = [
  [0x83320, 0xe92d4ff0], // BattleStart entry
  [0x83330, 0xe5c0c318], // BattleStart: strb 1,[r0,#0x318]
  [0x83354, 0xebfff61b], // BattleStart: bl ReleaseAllFaceData
  [0x83400, 0xe5842394], // BattleStart: str r2,[r4,#0x394] (unconditional: both arms of the [0x3b0] == -1 test reach @0x833d4)
  [0x834b8, 0xe5c40320], // BattleStart: strb r0,[r4,#0x320]
  [0x898ac, 0xe5d037c5], // BattleEnd entry
  [0x898c8, 0x1a00000c], // BattleEnd: bne @0x89900 (skip flag: only the 4 / 5 stores are skipped)
  [0x898fc, 0xe5c03320], // BattleEnd: strb 4,[r0,#0x320]
  [0x89904, 0xebffebb7], // BattleEnd: bl StopScript
  [0x8990c, 0xebffdcdd], // BattleEnd: bl ReleaseBattle (unconditional: states 4 / 5 never reach DrawBattle)
  [0x80c90, 0xe5c05318], // ReleaseBattle: strb 0,[+0x318]
  [0x80ca0, 0xe5c43320], // ReleaseBattle: strb -1,[+0x320]
  [0x89604, 0xe92d47f0], // DrawBattle entry
  [0x8967c, 0x908ff103], // DrawBattle: state jump table
  [0x86be4, 0xea0000cd], // TickMovie[58]
  [0x86be8, 0xea0000ec], // TickMovie[59]
  [0x86bec, 0xea00008e], // TickMovie[60]
  [0x86860, 0xea000079], // MovieSkip[58] -> @0x86a4c
  [0x86864, 0xea000044], // MovieSkip[59] -> @0x8697c (stay)
  [0x86868, 0xea00007d], // MovieSkip[60] -> @0x86a64
  [0x86a64, 0xe5d00320], // MovieSkip case 60: ldrb r0,[r0,#0x320]
  [0x86a6c, 0x83a00000], // movhi r0,#0
  [0x86a70, 0x93a00001], // movls r0,#1  (+0x320 <= 1 -> the intro is skipped)
  [0x8a690, 0xe5d43320], // PostRender battle arm
  [0x89b44, 0xe59f3080], // CalcBattleParam entry
  [0x89bd4, 0xe92d4ff0], // SetTextBox_BattleTwo entry
  [0x7ec98, 0xe59f202c], // SetBattleGaugeMot
  [0x811ac, 0xe92d4ff0], // DrawBattleFace entry
  [0x802c4, 0xe92d41f0], // DrawBattleBack entry
  [0x7f318, 0xe59f303c], // DrawBattleGauge entry
  [0x7f200, 0xe92d41f0], // DrawBattleNameTag entry
  [0x7f28c, 0xe92d41f0], // DrawBattleComponent entry
  [0x8992c, 0xe92d47f0], // UI_OnSpriteEndFrame entry
  [0x89a28, 0xe35a000b], // UI_OnSpriteEndFrame battle arm: cmp sl,#0xb
  [0x89a5c, 0xeaffff92], // UI_OnSpriteEndFrame: b BattleEnd
  [0x80fbc, 0xe59f308c], // LoadEyePlay entry
  [0x81000, 0xe5c010f7], // LoadEyePlay: strb 1,[r0,#0xf7]
  [0x81010, 0xeb01281f], // LoadEyePlay: bl SP_LoadSpriteRes
  [0x81034, 0xe5c45140], // LoadEyePlay: strb r5,[r4,#0x140]
  [0x819e8, 0xe92d4ff0], // DrawEyePlay entry
  [0x81aa8, 0xeb01211f], // DrawEyePlay: bl SP_DrawSpriteEff
  [0x81b00, 0xeafffbba], // DrawEyePlay: b FreeEyePlay
  [0x809f0, 0xe59f3028], // FreeEyePlay entry
  [0x80a18, 0xe5c430f7], // FreeEyePlay: strb 0,[r4,#0xf7]
  [0x8a520, 0xe5d430f7], // PostRender: ldrb r3,[r4,#0xf7]
  [0x8a730, 0xebffdcac], // PostRender: bl DrawEyePlay
];

test('battle lane: the native instruction words the port is transliterated from', () => {
  const bin = readFileSync(ELF);
  for (const [addr, word] of PINS) {
    assert.equal(bin.readUInt32LE(addr), word, `0x${addr.toString(16)}`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-bonus.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    setActiveRoP4PatchPolicy(STRICT_ORIGINAL_ROP4_POLICY);
    await __suiteDescribe("rop4-parity-bonus", async () => {
/** Pack-4 native parity — the collection bonus and the Cash record (audit 2026-10-01, `[rop4-parity-saves]`).
 *
 *  Vectors: `tools/rop-audit/rop4-bonus-cpu.py` -> `tests/fixtures/rop4-parity-saves/bonus-vectors.json`
 *  (GameData::CheckCollectBonus @0x92b24, InsertBonusItemInInventory @0x91618, FS_SaveCashData @0x8e5e4,
 *  FS_LoadCashData @0x8e6c4, FS_LoadDataType @0x8fcf4 on a fresh device — the real instruction words).
 *
 *  1. CheckCollectBonus / InsertBonusItemInInventory replayed through src/game/rop4/bonus4.js.
 *  2. The Cash record: layout, the fresh-install default (bit 0 of gd+0x1847 is SET), and the port session
 *     installing it: scene 0 -> 48 on a fresh run, the chapter select after a cleared run.
 */


const ROOT = new URL('../', __TESTS_URL);
const BIN = fs.readFileSync(new URL('.analysis/rop4/native/libroomofprey4.arm32', ROOT));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const V = JSON.parse(fs.readFileSync(new URL('tests/fixtures/rop4-parity-saves/bonus-vectors.json', ROOT), 'utf8'));

test('native words: CheckCollectBonus awards missions 20 / 21 / 22 (+23) and stamps the bonus flags 0 / 1', () => {
  // SetMissionSwitch(0x14 / 0x15 / 0x16 / 0x17) and SetBuyItem(1, 0|1, 1)
  assert.equal(branchTarget(0x92dcc), 0x92a48, 'SetMissionSwitch(0x14) @0x92dcc');
  assert.equal(u32(0x92dc0), 0xe3a01014, 'mov r1,#0x14');
  assert.equal(branchTarget(0x92de0), 0x91388, 'SetBuyItem(1, 0, 1) @0x92de0');
  assert.equal(u32(0x92de4), 0xe3a05080, 'mov r5,#0x80 (profile award bit)');
  assert.equal(branchTarget(0x92d34), 0x92a48, 'SetMissionSwitch(0x15)');
  assert.equal(branchTarget(0x92d4c), 0x91388, 'SetBuyItem(1, 1, 1)');
  assert.equal(u32(0x92d48), 0xe3855040, 'orr r5,r5,#0x40 (keyword award bit)');
  assert.equal(u32(0x92d80), 0xe3855020, 'orr r5,r5,#0x20 (ending award bit)');
  assert.equal(u32(0x92dac), 0xe3855010, 'orr r5,r5,#0x10 (all-missions bit)');
  assert.equal(u32(0x92b40), 0xe3520605, 'cmp r2,#0x500000: 80 profile ids');
  // the caller: CharMenu::CM_CheckCollectBonus runs it only with the in-game flag clear
  assert.equal(branchTarget(0x4fffc), 0x92b24);
  assert.equal(u32(0x4ff64), 0xe5d8300a, 'ldrb r3,[r8,#0xa] (in-game flag)');
  assert.equal(u32(0x4ff68), 0xe3530000);
  assert.equal(u32(0x4ff6c), 0x0a000000, 'beq @0x4ff74 (run only when clear)');
});

test('Unicorn: CheckCollectBonus replays 260 random banks (return bits, mission bank, bonus flags, popups)', () => {
  const stats = { awarded: 0, zero: 0, ret: new Set() };
  V.collect.forEach((v, i) => {
    const s = {
      profile: [...v.pre.profile], keyword: [...v.pre.keyword], ending: [...v.pre.ending], mission: [...v.pre.mission],
      kwCount: v.pre.kwCount, endCount: v.pre.endCount, cash: [...v.pre.cash], inGame: v.inGame === 1, popups: [],
    };
    const ret = checkCollectBonus4(s);
    const at = `case ${i}`;
    assert.equal(ret, v.ret, `${at} return`);
    assert.deepEqual(s.mission, v.post.mission, `${at} mission bank`);
    assert.deepEqual(s.cash, v.post.cash, `${at} cash bytes`);
    assert.deepEqual(s.popups, v.popups, `${at} collect popups`);
    stats.ret.add(ret);
    if (ret === 0) stats.zero += 1; else stats.awarded += 1;
  });
  assert.ok(stats.awarded > 60 && stats.zero > 60, `both outcomes covered (${stats.awarded} / ${stats.zero})`);
  assert.ok(stats.ret.size >= 6, `distinct award sets: ${[...stats.ret].join(',')}`);
});

const fakeGame = (bag) => ({ itemSlots: bag.filter((v) => v >= 0) });

test('Unicorn: InsertBonusItemInInventory replays 160 random banks (bag, granted flags, cash saves)', () => {
  let inserted = 0;
  let saved = 0;
  V.insert.forEach((v, i) => {
    const game = fakeGame(v.bag);
    const cash = [...v.cash];
    const mission = [...v.mission];
    let saves = 0;
    const n = insertBonusItems4({ mission, cash, game, save: () => { saves += 1; } });
    const bag = Array.from({ length: 16 }, (_, k) => (k < game.itemSlots.length ? game.itemSlots[k] : -1));
    assert.deepEqual(bag, v.bagAfter, `case ${i} bag`);
    assert.deepEqual(cash, v.cashAfter, `case ${i} cash`);
    assert.equal(saves, v.saves.length, `case ${i} FS_SaveDataType(1) calls`);
    assert.equal(n, v.saves.length);
    if (v.bagAfter.filter((x) => x >= 0).length > v.bag.filter((x) => x >= 0).length) inserted += 1;
    saved += saves;
  });
  assert.ok(inserted > 30 && saved > 20, `inserted ${inserted}, saves ${saved}`);
  assert.deepEqual([...ROP4_BONUS_ITEMS], [174, 175, 176, 177]);
});

test('Unicorn: the Cash record (0x26 bytes: gd+0x1845, gd+0x1846, 0x23 pad from gd+0x1802, gd+0x1847)', () => {
  assert.equal(ROP4_CASH_RECORD_BYTES, 0x26);
  for (const c of V.cash.save) {
    // gd image starts at gd+0x1802: +0x43 = 0x1845, +0x44 = 0x1846, +0x45 = 0x1847
    assert.equal(c.record.length, 0x26);
    assert.equal(c.record[0], c.gd[0x43], 'rec[0] = gd+0x1845');
    assert.equal(c.record[1], c.gd[0x44], 'rec[1] = gd+0x1846');
    assert.deepEqual(c.record.slice(2, 0x25), c.gd.slice(0, 0x23), 'rec[2..0x24] = gd+0x1802..0x1824');
    assert.equal(c.record[0x25], c.gd[0x45], 'rec[0x25] = gd+0x1847');
  }
  for (const c of V.cash.load) {
    assert.equal(c.post[0x43], c.record[0]);
    assert.equal(c.post[0x44], c.record[1]);
    assert.deepEqual(c.post.slice(0, 0x23), c.record.slice(2, 0x25));
    assert.equal(c.post[0x45], c.record[0x25]);
  }
  // no cash file: zero install + SetBuyItem(2, 0, 1) + a save of exactly that
  const m = V.cash.missing;
  assert.deepEqual(m.post.slice(0x43, 0x46), [0, 0, 1], 'FS_LoadCashData default: bit 0 of gd+0x1847 set');
  assert.ok(m.post.slice(0, 0x23).every((b) => b === 0));
  assert.equal(m.saved[0x25], 1, 'the default is written back (FS_SaveCashData @0x8e7d8)');
  assert.deepEqual(V.fresh.cash, [0, 0, 1], 'FS_LoadDataType(0) on a fresh device installs the same default');
  assert.deepEqual(V.fresh.saved, ['c_g']);
  assert.equal(V.fresh.mapId, 0, 'FS_InitDGameData leaves map 0 (scene 0 = the funnel)');
  assert.deepEqual(defaultCash4(), [0, 0, 1]);
  // GetBuyItem / SetBuyItem rules
  const c = [0, 0, 0];
  setBuyItem4(c, 2, 2, 1); // idx past 1 for id 2: ignored
  setBuyItem4(c, 0, 3, 1); // idx past 2 for id 0: ignored
  setBuyItem4(c, 3, 0, 1); // unknown id
  assert.deepEqual(c, [0, 0, 0]);
  setBuyItem4(c, 0, 2, 1);
  setBuyItem4(c, 1, 1, 1);
  setBuyItem4(c, 2, 1, 1);
  assert.deepEqual(c, [4, 2, 2]);
  assert.equal(getBuyItem4(c, 7, 0), -1);
  assert.equal(getBuyItem4(c, 0, 2), 1);
});

const EP = JSON.parse(fs.readFileSync(new URL('tests/fixtures/rop4-parity-saves/epbuy-vectors.json', ROOT), 'utf8'));

test('native words: op22 is EventMgr::SetEpBuyPop; part 0 and a bought part run RunEpBuyEvent -> CheckAndDoEvent(-1, t1)', () => {
  assert.equal(u32(0x89274), 0xe3560000, 'cmp r6,#0 (part)');
  assert.equal(u32(0x89278), 0x0a000021, 'beq @0x89304: part 0 straight to RunEpBuyEvent(true)');
  assert.equal(branchTarget(0x892dc), 0x91404, 'GetBuyItem(2, part - 1): the cond-0 bit of gd+0x1847');
  assert.equal(branchTarget(0x89310), 0x88f1c, 'tail RunEpBuyEvent(true)');
  assert.equal(branchTarget(0x89320), 0x7fb24, 'unbought: ChangeEpBuyPopState(1), the retired purchase popup');
  assert.equal(branchTarget(0x88f70), 0x88eb8, 'RunEpBuyEvent tails CheckAndDoEvent(-1, [+0x7b6])');
  assert.equal(branchTarget(0x88f48), 0x847e8, 'StopScript first');
});

test('Unicorn: SetEpBuyPop(part, t1, t2) replays 240 vectors through op22 (parts 0..2 x the two modelled cash bits)', () => {
  let checked = 0;
  for (const v of EP) {
    if (v.mode < 0 || v.mode > 2 || v.cash > 3 || v.t1 > 5) continue; // the port models cash bits 0 / 1 and the corpus parts 0..2
    const hex = `16${[v.mode & 0xff, v.t1, v.t2].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
    const session = new RoP4GameSession({
      maps: [{
        id: 900, imageId: 0, doors: [],
        functions: { count: 1, chunks: [{ id: 0, hex }] },
        conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
        strings: { count: 0, entries: [] },
      }],
      sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: { id: 4 }, clearCount: 0,
    });
    session.game.buyItems = [v.cash & 1, (v.cash >> 1) & 1];
    session.loadMap(900);
    const fx = session.effects.find((e) => e.via === 'CameraWork22');
    const dispatched = v.log.some((e) => e[0] === 'checkAndDoEvent');
    assert.equal(fx.epBuy.bought, dispatched, `part ${v.mode} cash ${v.cash}: bought == native dispatch`);
    const goto = session.effects.find((e) => e.type === 'eventGoto' && e.via === 'RunEpBuyEvent');
    if (dispatched) {
      assert.equal(goto.eventId, v.log.find((e) => e[0] === 'checkAndDoEvent')[2], 'the event id is t1');
    } else {
      assert.equal(goto, undefined, 'the retired purchase popup never dispatches');
      assert.ok(v.log.some((e) => e[0] === 'popupState' && e[1] === 1));
    }
    checked += 1;
  }
  assert.ok(checked >= 70, `replayed ${checked}`);
});
    });
  } finally {
    setActiveRoP4PatchPolicy(null);
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-collection-fixes.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-collection-fixes", async () => {
/** Pack-4 collection seams (src/ui/rop4/collect-device.js) against the shipped GameData / FileSystem routines:
 *   - FS_SaveDataType(6) @0x8f068: FS_SaveCostumeData @0x8e0c0, then FS_SaveCommonDGameData @0x8e26c iff cGVar[0xa] == 0
 *     (Unicorn: inGame=0 -> [SaveCostumeData, SaveCommonDGameData]; inGame=1 -> [SaveCostumeData]);
 *   - GameData::SetMissionSwitch @0x92a48 / SetMiniMapSwitch @0x92dfc / SetSwitchEnd @0x92f7c queue GameFrame::SetCollectPopup(4, id) @0x95d6c
 *     when cGVar[0xa] != 0 (missions 6, 19, 22 reached through the notebook frames);
 *   - CharMenu::CM_PopupState @0x4fe48 reads Item::HaveItem @0xa3d00 of the bag FS_LoadDGameData(slot, 1) @0x8d90c loaded;
 *   - GameData::CheckCollectBonus @0x92d38-0x92de0 stamps SetBuyItem(1, 0 / 1, 1) @0x91388 into the live Cash bytes. */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
const content = JSON.parse(fs.readFileSync(path.join(A4, 'content.json'), 'utf8'));
const memStorage = () => {
  const mem = new Map();
  return { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), key: (i) => [...mem.keys()][i], get length() { return mem.size; } };
};

async function setup() {
  const storage = memStorage();
  const device = createRoP4Device({ storage, content, encode: (s) => Uint8Array.from(Buffer.from(s, 'latin1')) });
  const boot = await createRoP4Boot({ fetchJson, storage });
  const svc = createCollectServices({ device, content, resident: () => boot, storage: () => storage });
  const host = { cGVar: { f0a: 0 }, request() {} };
  svc.attach(host);
  return { storage, boot, svc, host, s: boot.session };
}
const storedCommon = (storage) => JSON.parse(storage.getItem('roomofprey4.profile')).common;

test('FS_SaveDataType(6): the menu also saves the Common record, a game does not', async () => {
  const { svc, storage, s } = await setup();
  svc.game.setMissionSwitch(6, 1);
  assert.equal(getBit4(s.game.missionBytes4, 6), 1);
  svc.fs.saveDataType(6);
  assert.equal(getBit4(decodeCommon4(storedCommon(storage)).mission, 6), 1, 'mission 6 persisted in the Common record');
  const c2 = await setup();
  c2.host.cGVar.f0a = 1;
  c2.svc.fs.saveDataType(6);
  assert.equal(c2.storage.getItem('roomofprey4.profile'), null, 'in a game only FS_SaveCostumeData runs');
});

test('in a game the notebook frames queue the mission-clear cards (missions 6, 19, 22)', async () => {
  const { svc, host, s } = await setup();
  // menu: no card
  svc.game.setMissionSwitch(6, 1);
  assert.deepEqual(s.collectPopups4 ?? [], []);
  host.cGVar.f0a = 1;
  svc.game.setMissionSwitch(7, 1);
  assert.deepEqual(s.collectPopups4, [{ kind: 4, id: 7 }]);
  s.collectPopups4.length = 0;
  for (const r of ROP4_MINIMAP_GATING.slice(0, -1)) svc.game.setMiniMapSwitch(r, 1);
  assert.deepEqual(s.collectPopups4, [], 'not every gating room yet');
  svc.game.setMiniMapSwitch(ROP4_MINIMAP_GATING.at(-1), 1);
  assert.deepEqual(s.collectPopups4, [{ kind: 4, id: 19 }]);
  s.collectPopups4.length = 0;
  for (let id = 0; id < 39; id += 1) svc.game.setSwitchEnd(id, 1);
  s.collectPopups4.length = 0;
  svc.game.setSwitchEnd(39, 1);
  assert.deepEqual(s.collectPopups4, [{ kind: 4, id: 22 }]);
});

test('CharMenu bonus text: haveItem reads the bag FS_LoadDGameData(slot, 1) loaded', async () => {
  const { svc, storage, s } = await setup();
  assert.equal(svc.game.haveItem(0xae), false);
  s.game.itemSlots = [0xae];
  assert.ok(saveRoP4Slot(storage, s, { slot: 0 }));
  s.game.itemSlots = [];
  assert.equal(svc.game.haveItem(0xae), false, 'the resident bag is empty before the slot loads');
  svc.fs.loadDGameData(0, true);
  assert.equal(svc.game.haveItem(0xae), true);
  assert.equal(svc.game.haveItem(0xaf), false);
});

test('CheckCollectBonus stamps the Cash buy flags the next FS_SaveDataType(1) writes', async () => {
  const { svc, storage, s } = await setup();
  for (let i = 0; i < 0x50; i += 1) set2Bit4(s.game.profileBytes4, i, 1);
  for (let i = 0; i < 200; i += 1) set2Bit4(s.game.keywordBytes4, i, 1);
  const bits = svc.game.checkCollectBonus() & 0xff;
  assert.equal(bits & 0xc0, 0xc0);
  assert.equal(s.game.buyBonus4 & 3, 3, 'SetBuyItem(1, 0 / 1, 1)');
  assert.equal(getBit4(s.game.missionBytes4, 0x14), 1);
  assert.deepEqual(s.collectPopups4 ?? [], [], 'the menu queues no card');
  svc.fs.saveDataType(1);
  assert.equal(loadRoP4Cash(storage)[1] & 3, 3);
});

test('catalog helpers filter the Keyword list type (row byte +1, GetKeywordType @0x904c0), not the owning character (byte +0)', async () => {
  const { keywordsByTab, enabledKeywordIds } = await import("../../../src/packs/rop4/resources/catalogs.js");
  const groups = keywordsByTab(content);
  assert.deepEqual([...groups.keys()].sort(), [0, 1, 2], 'the list types are 0..2');
  assert.equal([...groups.values()].reduce((n, g) => n + g.length, 0), content.keywords.length);
  for (const t of [0, 1, 2]) assert.deepEqual(enabledKeywordIds(content, t), content.keywords.filter((k) => k.flagA === t).map((k) => k.id));
  assert.equal(enabledKeywordIds(content, 3).length, content.keywords.length, 'type 3 = every row (GetCountAllKeywordType @0x905c4)');
  assert.ok(new Set(content.keywords.map((k) => k.tab)).has(4), 'byte +0 holds character ids, not list types');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-corpus.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-corpus", async () => {
// Invariants of scripts/build_rop4_extras.py (the generator of the gitignored
// pack-4 analysis corpus).
//
// Basis (2nd pass, 2026-10-22): the workspace .analysis/rop4 corpus is the
// ORIGINAL hand-written analysis (richer than the generator output: 20
// evidence listings, `size=` headers, `counts`/`schema` JSON spellings, a
// hand-written spec-minigames/README.md). The generator must never overwrite
// it, so this suite regenerates into a TEMP --out root (inputs still read
// from .analysis/rop4) and pins the generator contract there, then verifies
// the on-disk original corpus is byte-unchanged. Cross-checks performed when
// this basis was adopted: regen launch totals == original counts
// (149/125/31/5/11, 321 sites; only the `rec` counter differs, orig = regen+4
// on 4 sites), regen sprite id set == original 688 ids.
// Python: ROOMOFPREY_PYTHON, else the project .venv-audit (elftools /
// capstone / unicorn / itanium_demangler), else python3.

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ORIG = path.join(ROOT, '.analysis', 'rop4');
const read = (p) => fs.readFileSync(p, 'utf8');
const BIN = fs.readFileSync(path.join(ORIG, 'native', 'libroomofprey4.arm32'));
const w32 = (addr) => BIN.readUInt32LE(addr); // .text file offset == vaddr
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

function pickPython() {
  if (process.env.ROOMOFPREY_PYTHON) return process.env.ROOMOFPREY_PYTHON;
  for (const rel of [['.venv-audit', 'Scripts', 'python.exe'], ['.venv-audit', 'bin', 'python']]) {
    const p = path.join(ROOT, ...rel);
    if (fs.existsSync(p)) return p;
  }
  return 'python3';
}
const PYTHON = pickPython();

// The temp regen root: <tmp>/rop4 (outputs) + <tmp>/native-audit (pack-1 tables).
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rop4-corpus-'));
const A = path.join(TMP, 'rop4');
const GEN = path.join(ROOT, 'scripts', 'build_rop4_extras.py');
const runGen = (args) => spawnSync(PYTHON, [GEN, '--out', A, ...args], { cwd: ROOT, encoding: 'utf8' });

const ORIG_WATCH = [
  path.join(ORIG, 'spec-minigames', 'README.md'),
  path.join(ORIG, 'spec-minigames', 'evidence', 'launch-sites.json'),
  path.join(ORIG, 'spec-sprites', 'sprites-parsed.json'),
  path.join(ORIG, 'spec-minigames', 'evidence', 'disasm-launch-result.txt'),
];
let origHashes = null;
let buildResult = null;

before(() => {
  origHashes = ORIG_WATCH.map(sha);
  buildResult = runGen([]);
});

after(() => {
  fs.rmSync(TMP, { recursive: true, force: true });
});

function sections(file) {
  const out = [];
  let cur = null;
  for (const line of read(file).split('\n')) {
    const h = /^=== (.+?) @0x([0-9a-f]+)(?:-0x([0-9a-f]+))? /.exec(line);
    if (h) { cur = { name: h[1], addr: parseInt(h[2], 16), end: h[3] ? parseInt(h[3], 16) : null, ins: [] }; out.push(cur); continue; }
    const m = /^([0-9a-f]{8})  (\S+)\s*(.*)$/.exec(line);
    if (m && cur) cur.ins.push({ addr: parseInt(m[1], 16), mn: m[2], ops: m[3] });
  }
  return out;
}

const EV = path.join(A, 'spec-minigames', 'evidence');

test('corpus generator: temp --out build succeeds, --check is byte-identical, original corpus untouched', () => {
  assert.equal(buildResult.status, 0, `build failed:\n${buildResult.stderr}`);
  const r = runGen(['--check']);
  assert.equal(r.status, 0, `stale outputs:\n${r.stderr}`);
  assert.deepEqual(ORIG_WATCH.map(sha), origHashes, 'the hand-written .analysis/rop4 corpus must not be overwritten');
});

test('corpus generator: every listing is contiguous native text (address, size, words)', () => {
  const files = [
    ...fs.readdirSync(EV).filter((f) => f.startsWith('disasm-')).map((f) => path.join(EV, f)),
    path.join(A, 'native', 'disasm-open.txt'), path.join(A, 'native', 'disasm-interpreter.txt'),
    path.join(A, 'spec-endings', '_dis_doEvent.txt'), path.join(A, 'spec-sprites', 'disasm-objspr.txt'),
  ];
  assert.equal(files.length, 16);
  for (const f of files) {
    const secs = sections(f);
    assert.ok(secs.length > 0, `${f} has sections`);
    for (const s of secs) {
      const m = /\((\d+) bytes\)|-0x/.exec(read(f).split('\n').find((l) => l.includes(`@0x${s.addr.toString(16)}`)));
      assert.ok(m, `${s.name}: header carries a size/range`);
      const bytes = s.end !== null ? s.end - s.addr : Number(m[1]);
      assert.equal(s.ins.length * 4, bytes, `${path.basename(f)} ${s.name}: ${bytes} bytes of ARM words`);
      s.ins.forEach((i, k) => assert.equal(i.addr, s.addr + 4 * k, `${s.name} contiguous at ${k}`));
    }
  }
});

test('corpus generator: section order is the contract the family tests slice on', () => {
  const order = (f) => sections(path.join(EV, f)).map((s) => s.name.replace(/\(.*$/, '').replace(/^.*::/, ''));
  assert.deepEqual(order('disasm-launch-result.txt'), ['TickEvent', 'FinishMiniGame', 'FreeMiniGame', 'FreeQTE']);
  assert.deepEqual(order('disasm-shell.txt'), ['MiniGame_CheckResult', 'MiniGame_Process', 'MiniGame_Result']);
  assert.deepEqual(order('disasm-qte.txt'),
    ['init', 'proc', 'incFrm', 'incGauge', 'keyPressed', 'Touch_Proc', 'getProcEvtNum']);
  assert.deepEqual(order('disasm-keypad-lock.txt').slice(2, 6),
    ['MiniGame_KeyPadInputChar', 'MiniGame_KeyPadKeyProc', 'MiniGame_KeyPadProcess', 'MiniGame_KeyPadRender']);
});

test('corpus generator: op handler ranges come from EventMgr::onFunction jump table @0x8ae0c', () => {
  // cmp r6,#0x78 ; addls pc,pc,r6,lsl #2 @0x8ae08/@0x8ae0c: table of `b` words at 0x8ae14.
  assert.equal(w32(0x8ae08), 0xe3560078, 'cmp r6,#0x78');
  assert.equal(w32(0x8ae0c), 0x908ff106, 'addls pc,pc,r6,lsl #2');
  const ops = sections(path.join(EV, 'disasm-op-handlers.txt'));
  assert.deepEqual(ops.map((s) => [s.addr, s.end]), [[0x8b814, 0x8b84c], [0x8b6e4, 0x8b770]]);
  const target = (op) => {
    const wv = w32(0x8ae14 + 4 * op);
    const imm = (wv & 0x800000 ? (wv & 0xffffff) - 0x1000000 : wv & 0xffffff);
    return 0x8ae14 + 4 * op + 8 + imm * 4;
  };
  assert.equal(target(34), 0x8b814);
  assert.equal(target(38), 0x8b6e4);
  assert.equal(target(45), 0x8b5f0);
});

test('corpus generator: launch-sites.json equals the committed minigame census', () => {
  const launch = JSON.parse(read(path.join(EV, 'launch-sites.json')));
  assert.deepEqual(launch.totals,
    { reqOn: 149, qteInit: 125, minigameLaunch: 31, battleStart: 5, battleEnd: 11 });
  const census = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-minigames', 'census.json')));
  const key = (x) => JSON.stringify([x.scene, x.chunk, x.rec, x.args, x.asset, x.str, x.band]);
  for (const [slot, rows] of Object.entries(census.perSlot)) {
    const mine = launch.sites.filter((s) => s.op === 34 && s.args[0] === Number(slot));
    assert.deepEqual(mine.map(key).sort(), rows.map(key).sort(), `slot ${slot}`);
  }
  const kinds = {};
  for (const s of launch.sites.filter((x) => x.op === 38)) kinds[s.kind] = (kinds[s.kind] || 0) + 1;
  assert.deepEqual(kinds, census.qteKinds);
  // op34: trailing bytes are (d8, d9); op38: (da, db) - recon tag order kept.
  const f44 = launch.sites.find((s) => s.scene === 1 && s.op === 38 && s.chunk === 44);
  assert.deepEqual([f44.evtFail, f44.evtSucc], [27, 28]);
});

test('corpus generator: sprites-parsed.json is natively cross-checked and bound by the loaders', () => {
  const d = JSON.parse(read(path.join(A, 'spec-sprites', 'sprites-parsed.json')));
  assert.equal(d.format, 'roomofprey4-sprites-parsed-v1');
  assert.equal(d.summary.sprites + d.summary.rejected, d.summary.records);
  assert.equal(Object.keys(d.sprites).length, d.summary.sprites);
  assert.match(d.nativeCheck, /SP_LoadSprite @0xcaad0/);
  // LoadGameOver @0x80f6c: mov r2,#0x5f0 ; add r2,r2,#0xf ; mov r3,#0x5d0 ; add r3,r3,#0xb ; bl SP_LoadSpriteRes
  assert.equal(w32(0x80f84), 0xe3a02e5f);
  assert.equal(w32(0x80f90), 0xe282200f);
  assert.equal(w32(0x80f98), 0xe283300b);
  assert.equal(w32(0x80f9c) >>> 24, 0xeb, 'bl SP_LoadSpriteRes @0x80f9c');
  const gameover = d.bindings.find((b) => b.fn.startsWith('EventMgr::LoadGameOver'));
  assert.deepEqual([gameover.def, gameover.img, gameover.site, gameover.dynamic], [1535, 1499, 0x80f9c, false]);
  // Every bound single-image sprite pairs with a staged container large enough.
  for (const [id, s] of Object.entries(d.sprites)) {
    if (s.pairing) for (const p of s.pairing) assert.ok(p.ok, `sprite ${id} pairing ${JSON.stringify(p)}`);
  }
  // Lock sprites: constants 0x881/0x886/0x882/0x887 with imgBase 0x87c (LockInitialize).
  const lock = d.bindings.filter((b) => b.fn.startsWith('MiniGame::MiniGame_LockInitialize') && !b.dynamic);
  assert.deepEqual(lock.map((b) => b.def), [2177, 2182, 2178, 2183]);
  assert.ok(lock.every((b) => b.img === 2172));
  // The non-constant loaders are reported, not guessed.
  assert.ok(d.bindings.some((b) => b.dynamic && b.fn.startsWith('EventMgr::LoadEvtSpr')));
  assert.ok(d.bindings.some((b) => b.dynamic && b.fn.startsWith('Objects::LoadObject')));
});

test('corpus generator: notes name the binary facts they were asserted against', () => {
  const readme = read(path.join(A, 'spec-minigames', 'README.md'));
  assert.match(readme, /\[u8 winEvt @ev\+0xd8\]\[u8 loseEvt @ev\+0xd9\]/);
  assert.match(readme, /Regenerated by scripts\/build_rop4_extras\.py/);
  assert.match(read(path.join(A, 'spec-vm', 'op45.md')), /fixed event\s+`3`/);
  // disasm-onevent.txt layout: the op45 porch sits on lines 521-547 (tests/rop4-op45.test.js).
  const lines = read(path.join(A, 'native', 'disasm-onevent.txt')).split('\n');
  assert.match(lines[520], /^0008b5f0 /);
  assert.match(lines[546], /^0008b658 /);
  // pack-1 audit tables (regenerated next to the temp rop4 root)
  const ro = JSON.parse(read(path.join(TMP, 'native-audit', 'rodata-strings.json')));
  assert.equal(ro.filter((r) => /SPR_ANI|IMG_ANI/.test(r.value)).length, 223);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-dialogue.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    setActiveRoP4PatchPolicy(STRICT_ORIGINAL_ROP4_POLICY);
    await __suiteDescribe("rop4-parity-dialogue", async () => {
/** Pack-4 (RoP4) dialogue box (EventMgr text ops 0x3d..0x4e): the TALK page of the event frame replayed against
 *  vectors produced by running the shipped game under unicorn (tools/rop-audit/rop4-dialogue-cpu.py ->
 *  tests/fixtures/rop4-parity-dialogue/dialogue-vectors.json): real EventMgr::onFunction(op, token) on the first room's
 *  GameFrame, real GameImpl::update + SDKCanvas::paint frames, key / pointer events injected between frames.
 *  Guest: .analysis/rop4/native/libroomofprey4.arm32.  The room itself (letterbox fills, map) is the room frame's and is
 *  filtered from the native list; everything the event frame draws (black bar, UI scene sprites, text, default singles)
 *  is compared op by op, plus the text machine cells and the UI component state after every call.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-dialogue', 'dialogue-vectors.json'), 'utf8'));
const word = (a) => BIN.readUInt32LE(a);
const SCEN = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'scenario.json'), 'utf8'));
const STRINGS = new Map(SCEN.scenes.find((sc) => sc.id === 163).strings.entries.map((e) => {
  const b = Uint8Array.from(Buffer.from(e.hex, 'hex'));
  const z = b.indexOf(0);
  return [e.id, z < 0 ? b : b.subarray(0, z)];
}));
// Scene::InitVar @0xa7a04 view struct of the oracle's room (324x240 map on the 360x240 playfield)
const VIEW = { s2: 0, s4: 0, s6: 360, s8: 240, viewX: 18, viewY: 0, viewW: 324, viewH: 240 };
// the room frame's own fills (clear, letterbox) the guest draws under the event frame
const ROOM_FILLS = new Set(['0,0,400,240', '18,0,324,240', '0,0,18,240', '342,0,20,240', '360,0,40,240']);
const isRoomOp = (o) => (o.op === 'fillA' && o.x === 0 && o.y === 0 && o.w === 400 && o.h === 240)
  || (o.op === 'fill' && ROOM_FILLS.has(`${o.x},${o.y},${o.w},${o.h}`));

// the name sources of DrawNameBox @0x83c10: the character table (content.chars), SDKUtils::getString(id + 0x130) (t_ko.json) and
// the rodata string for ids above 99 ('???')
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const T_KO = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'data', 't_ko.json'), 'utf8'));
const cp949 = createCp949Encoder(createMxFont(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'font-mx.json'), 'utf8'))));
const ASSETS = nodeAssets();
const ENV = {
  lcd: { w: 400, h: 240 },
  def: (id) => ASSETS.def(id),
  container: (name, sub) => ASSETS.handle(name, sub),
  single: (id) => { const c = ASSETS.childData(`df${id}_0`, 0); return { rec: `df${id}_0`, child: null, w: c.w, h: c.h }; }, // GrpMgr::LoadGbm (one image, no merger)
  costume: () => 0, // GameData::GetCostume of a fresh game
  charSet: () => 1, // [G+0x16] == 1 (the booted option byte)
  hero: () => 1, // [GameData+0]: the oracle's hero (scene 163)
  charName: (id) => cp949(CONTENT.chars[id].name),
  npcName: (id) => cp949(T_KO.strings[0x130 + id]),
  unknownName: () => Uint8Array.from([0x3f, 0x3f, 0x3f]),
};

class DialogueFrame extends BaseFrame {
  constructor(host, id) {
    super(host, id);
    this.log = [];
    this.em = new EventMgrUi({
      frame: this, view: VIEW, now: () => host.now(), getString: (i) => STRINGS.get(i),
      sinks: { se: (i) => this.log.push(['se', i]) }, env: ENV,
    });
    const em = this.em;
    const orig = em.keyPressedInTextBox.bind(em);
    em.keyPressedInTextBox = () => { this.log.push(['qkey']); return orig(); };
  }

  open(op, bytes) { return this.em.onFunction(op, bytes); }
  touchProc() { this.em.touchProc(this.host); } // GameFrame::Touch_Proc state 2 -> EventMgr::Touch_Proc @0x89124
  onPressedComponent(i, j) { this.em.onPressedComponent(i, j); }
  onReleasedComponent(i, j) { this.em.onReleasedComponent(i, j); }
  uiOnSpriteEndFrame(i, a) { this.em.uiOnSpriteEndFrame(i, a); }
  keyReleased(code) { if (!this.em.keyReleased(code)) super.keyReleased(code); }
  preRender(g) { this.em.preRender(g); }
  // GameFrame::PostRender state 2 @0x96294: EventMgr::PostRender (@0x96494), then DrawDefSingle (@0x96338)
  postRender(g) { this.em.postRender(g); this.em.drawDefSingle(g); }
}

function makeHost() {
  const assets = nodeAssets();
  const host = createFrameHost({ data: assets.uiData, sprites: assets.sprites, images: assets, factories: { 2: (h, id) => new DialogueFrame(h, id) } });
  host.cVar.gfxReady = true;
  host.cVar.op = 1; host.cVar.idx = 2;
  host.framemgrProc();
  return host;
}

const compsOf = (frame) => frame.ui.comps.flatMap((c, i) => (c.activated || c.single ? [[i, c.activated ? 1 : 0, c.single ? 1 : 0]] : []));
// slot halfwords of an EMPTY slot (id -1) past the id are stack residue of ReleaseAllFaceData @0x80bc8 (11 halfwords copied from a
// template of which only 12 bytes are initialised): not compared
const maskSlots = (slots) => {
  const out = slots.slice();
  out[7] = null; out[8] = null; // spare halfwords: never read by any routine (they keep the same residue)
  if (out[0] === -1) for (let i = 1; i < 11; i += 1) out[i] = null;
  return out;
};
const cellsOf = (em, frame) => {
  const t = em.tb;
  const fm = em.fm;
  return {
    start: t.start, cur: t.cur, plen: t.plen, size: t.size, page: t.page, lock: t.lock, speed: t.speed & 0xff, full: t.full,
    pause: t.pauseState, pauseCount: t.pauseCount, op: em.op, scene: frame.UI_GetSceneIndex(), comps: compsOf(frame),
    talker: em.talker, lastTalker: em.lastTalker, owner: fm.owner, cx: fm.cx,
    slots: maskSlots([...fm.A, fm.B[0]]), bslots: fm.B[0] === -1 ? [-1] : 'present',
    res: fm.res.slice(0, 9).map((r) => [r.loaded ? 1 : 0, r.frame]), bright: fm.bright.slice(0, 9).map((v) => ((v & 0xff) << 24) >> 24),
  };
};
const KEYS = ['start', 'cur', 'plen', 'size', 'page', 'lock', 'speed', 'full', 'pause', 'pauseCount', 'op', 'scene', 'comps'];
const nativeCells = (c) => ({
  ...Object.fromEntries(KEYS.map((k) => [k, c[k]])),
  talker: c.face.talker, lastTalker: c.f32e, owner: c.face.owner, cx: c.face.cx,
  slots: maskSlots(c.face.slots), bslots: c.face.slots[11] === -1 ? [-1] : 'present',
  res: c.face.res, bright: c.face.bright,
});
const plain = (o) => JSON.parse(JSON.stringify(o));

let comparedFrames = 0;
function replay(sc) {
  const host = makeHost();
  const frame = host.frame;
  const bad = [];
  const cmp = (tag, got, want) => {
    if (JSON.stringify(got) === JSON.stringify(want) || bad.length >= 2) return;
    let detail = `\n  port   ${JSON.stringify(got).slice(0, 500)}\n  native ${JSON.stringify(want).slice(0, 500)}`;
    if (Array.isArray(got) && Array.isArray(want)) {
      let k = 0;
      while (k < Math.min(got.length, want.length) && JSON.stringify(got[k]) === JSON.stringify(want[k])) k += 1;
      detail = `\n  op ${k} of ${got.length} (native ${want.length}):\n  port   ${JSON.stringify(got[k])}\n  native ${JSON.stringify(want[k])}`;
    }
    bad.push(`${sc.name} ${tag}${detail}`);
  };
  // the oracle's EventMgr carries the residue of the first room's intro dialogue (face cells, frame bytes, brightness)
  const em0 = frame.em;
  const sd = sc.seed;
  em0.tb.plen = sd.plen;
  em0.talker = sd.face.talker; em0.lastTalker = sd.f32e; em0.fm.cx = sd.face.cx; em0.fm.owner = sd.face.owner;
  for (let i = 0; i < 11; i += 1) em0.fm.A[i] = sd.face.slots[i];
  em0.fm.B[0] = sd.face.slots[11];
  sd.face.res.forEach(([loaded, fr], k) => { em0.fm.res[k].frame = fr; if (loaded) em0.fm.loadFace(k); });
  sd.face.bright.forEach((v, k) => { em0.fm.bright[k] = v; });
  frame.open(sc.op, sc.bytes);
  const o = sc.open;
  cmp('open scene/comps', { scene: frame.UI_GetSceneIndex(), comps: compsOf(frame) }, { scene: o.scene, comps: o.comps.map((c) => c.slice(0, 3)) });
  { const nc = nativeCells(o); const pc = cellsOf(frame.em, frame); for (const k of ['talker', 'lastTalker', 'owner', 'cx', 'slots', 'bslots', 'res', 'bright']) cmp(`open ${k}`, pc[k], nc[k]); }
  frame.log.splice(0);
  for (const fr of sc.frames) {
    if (fr.next) { // the next op of the script starts when the previous one released (Interpreter::tick -> EventMgr::onFunction)
      frame.open(fr.next.op, fr.next.bytes);
      const nc = nativeCells(fr.next.cells); const pc = cellsOf(frame.em, frame);
      // (the last x / y of a slot filled by ReleaseAllFaceData's template are stack residue until the first draw)
      const noXY = (v) => (Array.isArray(v) && v.length === 12 ? v.map((x, i) => (i === 9 || i === 10 ? null : x)) : v);
      for (const k of ['op', 'comps', 'talker', 'lastTalker', 'owner', 'cx', 'slots', 'bslots', 'res', 'bright']) cmp(`f${fr.f} next ${k}`, noXY(pc[k]), noXY(nc[k]));
      frame.log.splice(0);
    }
    for (const pre of fr.pre) {
      const [kind, a, b] = pre.ev;
      if (kind === 'press' || kind === 'release' || kind === 'drag') host.pointer(kind, a, b);
      else if (kind === 'keyr') host.key('release', a);
      else if (kind === 'keyp') host.key('press', a);
      cmp(`f${fr.f} pre ${kind} cells`, cellsOf(frame.em, frame), nativeCells(pre.cells));
      cmp(`f${fr.f} pre ${kind} log`, frame.log.splice(0), pre.log.filter((l) => l[0] !== 'stopskip' && l[0] !== 'init'));
    }
    // the guest GameFrame leaves the event state when the script releases (UI scene 0 = map HUD): not the dialogue's
    if (![1, 2].includes(fr.cells.scene)) break;
    comparedFrames += 1;
    const ops = plain(host.step());
    const nat = fr.ops.filter((x) => !isRoomOp(x));
    cmp(`f${fr.f} cells`, cellsOf(frame.em, frame), nativeCells(fr.cells));
    cmp(`f${fr.f} log`, frame.log.splice(0), fr.log.filter((l) => l[0] !== 'init'));
    cmp(`f${fr.f} ops`, ops, nat);
    if (bad.length >= 2) break;
  }
  return bad;
}

test('D1: the dialogue box replays the guest frame by frame (text ops 61 / 71 / 72 / 73 / 78)', () => {
  // op 74 (SetTextPopup + EvtPopup::DrawEvtPopup, the acquisition popup) is not ported on the frame host yet
  const names = Object.keys(V.scenes).filter((n) => n !== 'op74-popup');
  assert.ok(names.length >= 10, `${names.length} scenarios`);
  const bad = [];
  for (const name of names) bad.push(...replay(V.scenes[name]));
  assert.deepEqual(bad.slice(0, 3), [], `${bad.length} mismatches`);
  assert.ok(comparedFrames >= 500, `${comparedFrames} frames compared`);
});

test('D3: the face brightness (EventMgr::SetBright -> GrpMgr::ChangeHSB) palettes equal the guest over every palette word', () => {
  const hv = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-dialogue', 'hsb-vectors.json'), 'utf8'));
  for (const [level, sha] of Object.entries(hv.levels)) {
    const out = Buffer.alloc(hv.count * 2);
    for (let w = 0; w < hv.count; w += 1) out.writeUInt16LE(changeHsb565(w, 0, 0, Number(level), hv.key), w * 2);
    assert.equal(crypto.createHash('sha256').update(out).digest('hex'), sha, `brightness ${level}`);
  }
});
    });
  } finally {
    setActiveRoP4PatchPolicy(null);
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-inventory-tables.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-inventory-tables", async () => {
      const ROOT = __imp_1_ROOT;
/** Pack-4 native-parity pins - the CSV tables behind the Item object (src/game/rop4/invtables4.js, built from the served catalog) against the
 *  tables the SHIPPED game loads ([_cGVar+0xa8] CSVData +0x24 item rows / +0x28 merge rows / +0x2c disassemble rows, dumped under Unicorn by
 *  tools/rop-audit/rop4-inventory-cpu.py -> tests/fixtures/rop4-parity-inventory/tables.json): every item row (merge recipe bytes, the
 *  disassemble row byte, the CP949 name and description bytes), every merge row, every disassemble row.  Also pins the Item routines
 *  (src/game/rop4/itemobj4.js) that the frame replays do not reach with the shipped data: the 3-output notice sequence, the full-bag drop. */


const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const enc = createCp949Encoder(createMxFont(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'font-mx.json'), 'utf8'))));
const tables = createInvTables4(content, enc);
const native = oracleTables();
const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-inventory', 'tables.json'), 'utf8'));

test('every item row of the catalog is the native row (merge recipe bytes, disassemble row, name / description bytes)', () => {
  for (let id = 0; id < raw.items.length; id += 1) {
    const a = tables.itemRow(id);
    const b = native.itemRow(id);
    assert.deepEqual(a.mix, b.mix, `item ${id} mix`);
    assert.equal(a.type, b.type, `item ${id} disassemble row`);
    assert.deepEqual(Array.from(a.name), Array.from(b.name), `item ${id} name`);
    assert.deepEqual(Array.from(a.desc), Array.from(b.desc), `item ${id} description`);
  }
});

test('every merge row and disassemble row of the catalog is the native row', () => {
  for (let i = 0; i < raw.merge.length; i += 1) assert.deepEqual(tables.mergeRow(i), native.mergeRow(i).slice(0, 4), `merge row ${i}`);
  for (let i = 0; i < raw.dis.length; i += 1) assert.deepEqual(tables.disRow(i), native.disRow(i), `disassemble row ${i}`);
});

const makeItem = (cells, patch = null, extra = {}) => {
  const bag = arrayBag(cells.concat(new Array(16 - cells.length).fill(-1)));
  const notices = [];
  const t = oracleTables(patch);
  const item = new Item4({
    bag, tables: t,
    ctx: {
      inv: () => ({ setInvenState() {}, mergeDisassembleSuc() {}, uiSetPopupSingle() {}, getSelectedItem: () => 0, getSelectedItemIdx: () => bag.get(0), getMergeCurItemSel: () => 1 }),
      evt: { setEvtPopup: (k, k2, id) => notices.push(id) }, cursor: { initItemCursor() {} }, playSound() {}, ...extra,
    },
  });
  return { item, bag, notices };
};

test('Item::CheckGetItemList @0xa4040 walks the remaining disassemble outputs (a 3-output row, one notice per result)', () => {
  const { item, notices } = makeItem([5], { dis: { 0: [6, 7, 9] } });
  item.temp[2] = 0; // SetInvenSelItemIdx stored the picked item's disassemble row
  item.setNotifyItem(3, 6); // ProcessItemDisassemble's first notice: 2 more follow
  assert.equal(item.b2c, 2);
  assert.equal(item.checkGetItemList(), 1);
  assert.equal(item.checkGetItemList(), 1);
  assert.equal(item.checkGetItemList(), 0, 'the list is exhausted');
  assert.deepEqual(notices, [6, 7, 9]);
});

test('Item::InsertItem @0xa3b74 drops the item of a full bag; RemoveItem @0xa3bf0 compacts (the VM view keeps the compact prefix)', () => {
  const full = makeItem(Array.from({ length: 16 }, (_, i) => i + 20));
  assert.equal(full.item.insertItem(5), 0);
  assert.equal(full.item.getCountAll(), 16);
  full.item.removeItem(3);
  assert.deepEqual(Array.from({ length: 16 }, (_, i) => full.bag.get(i)), [...Array.from({ length: 16 }, (_, i) => i + 20).filter((v) => v !== 23), -1]);
  const game = { itemSlots: [1, 2, 6] };
  const view = itemSlotsBag(game);
  const it = new Item4({ bag: view, tables: native, ctx: {} });
  assert.equal(it.insertItem(9), 1);
  it.removeItem(0);
  assert.deepEqual(game.itemSlots, [2, 6, 9]);
  assert.equal(it.getItemSlotNum(6), 1);
  assert.equal(it.getCountAll(), 3);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-inventory.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    setActiveRoP4PatchPolicy(STRICT_ORIGINAL_ROP4_POLICY);
    await __suiteDescribe("rop4-parity-inventory", async () => {
      const ROOT = __imp_1_ROOT;
/** Pack-4 native-parity pins - the in-game Inventory frame (frame 3, UI scene 3: the 16-slot bag, paging, selection, the two-tap take rule,
 *  disassemble / merge / pass-to-character, the item-get notice, the close animation).  Scripted sessions of the SHIPPED Inventory under
 *  Unicorn (tools/rop-audit/rop4-inventory-cpu.py -> tests/fixtures/rop4-parity-inventory/inv-<scenario>.json) replayed frame by frame against
 *  src/ui/rop4/frames/inventory.js + src/game/rop4/itemobj4.js: the full draw list, platform / GameData requests, Inventory cells, UI component
 *  table and the Item / Cursor / GameData / EvtPopup cells of every native frame. */


const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-inventory');
const report = (bad) => bad.map((b) => ({ step: b.step, what: b.what, got: JSON.stringify(b.got).slice(0, 900), want: JSON.stringify(b.want).slice(0, 400) }));
const NAMES = fs.readdirSync(FIX).filter((f) => f.startsWith('inv-') && f.endsWith('.json')).map((f) => f.slice(4, -5)).sort();

test('the oracle scenarios are present', () => {
  assert.ok(NAMES.length >= 8, NAMES.join(','));
});

for (const name of NAMES) {
  test(`inventory_${name}`, () => {
    const doc = JSON.parse(fs.readFileSync(path.join(FIX, `inv-${name}.json`), 'utf8'));
    const host = makeInvHost(doc.meta);
    const bad = replayInventory(doc, host);
    assert.deepEqual(report(bad), []);
  });
}
    });
  } finally {
    setActiveRoP4PatchPolicy(null);
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-items.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-items", async () => {
/** Pack-4 (RoP4) item bag parity: class Item (@0xa3aac-0xa45a4) replayed against vectors produced by running the
 *  shipped game's own routines under unicorn (tools/rop-audit/rop4-items-cpu.py ->
 *  tests/fixtures/rop4-parity-items/bag-vectors.json).  40 random sequences of 120 calls on a fresh 16-slot bag.
 *
 *  Native facts pinned (each cited to its instructions):
 *   - the bag is 16 s16 slots at Item+0x2e, -1 = free (CreateItemBag @0xa3ae4); InsertItem @0xa3b74 writes
 *     `id & 0xff` into the FIRST free slot (FindBlankSlot @0xa3b14) and returns 0 when the bag is full;
 *   - RemoveItem(slot) @0xa3bf0 shifts the tail down (compaction) and re-frees the last slot; RemoveItemIndex(id)
 *     @0xa3c84 removes EVERY slot holding the id (top down), HaveItem @0xa3d00 only looks at the counted slots.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-items', 'bag-vectors.json'), 'utf8'));
const word = (a) => BIN.readUInt32LE(a);

const padBag = (game) => {
  const out = game.itemSlots.slice();
  while (out.length < ROP4_ITEM_SLOT_COUNT) out.push(-1);
  return out;
};

test('the item bag helpers replay the native bag (insert / remove at / remove id / have)', () => {
  let checked = 0;
  for (const [ri, run] of V.runs.entries()) {
    const game = { itemSlots: [] };
    for (const [si, [op, native, bag]] of run.entries()) {
      const [name, a, b] = op;
      let got = null;
      if (name === 'insert') got = gainItem4(game, a & 0xff).stored ? 1 : 0; // InsertItem stores `id & 0xff` (@0xa3b90)
      else if (name === 'removeAt') { if (a < game.itemSlots.length) removeItemAt4(game, a); got = 0; }
      else if (name === 'removeId') { removeItemAll4(game, a & 0xff); got = 0; } // RemoveItemIndex masks the id: `and r7,r7,#0xff0000` @0xa3c8c
      else if (name === 'have') got = a >= 0 && a <= 255 && hasItem4(game, a) ? 1 : 0;
      else if (name === 'count') got = game.itemSlots.length;
      else if (name === 'get') got = a < game.itemSlots.length ? game.itemSlots[a] : -1;
      else if (name === 'slotNum') got = game.itemSlots.indexOf(a);
      else if (name === 'blank') { const n = game.itemSlots.length; got = a <= n && n < ROP4_ITEM_SLOT_COUNT ? Math.max(a, n) : -1; if (a > 15) got = -1; if (a > n && a <= 15) got = a; }
      else if (name === 'same') got = padBag(game)[b] === a ? 1 : 0; // IsSameTypeItem @0xa3c6c compares the raw s16 slot (free = -1)
      assert.equal(got, native, `run ${ri} step ${si} ${JSON.stringify(op)}`);
      assert.deepEqual(padBag(game), bag, `run ${ri} step ${si} ${JSON.stringify(op)} bag`);
      checked += 1;
    }
  }
  assert.ok(checked >= 4800);
});

test('guest words behind the bag (InsertItem / RemoveItem / RemoveItemIndex / HaveItem)', (t) => {
  if (!BIN) return t.skip('libroomofprey4.arm32 not present');
  const pins = [
    [0xa3b90, 0x520440ff, 'InsertItem: andpl r4,r4,#0xff (id stored as u8)'],
    [0xa3b98, 0x51c042be, 'InsertItem: strhpl r4,[r0,#0x2e] into the first blank slot'],
    [0xa3af4, 0xe3e02000, 'CreateItemBag: mvn r2,#0 (-1)'],
    [0xa3afc, 0xe1c022be, 'CreateItemBag: strh r2,[r0,#0x2e] (slots from +0x2e)'],
    [0xa3b14, 0xe351000f, 'FindBlankSlot: cmp r1,#0xf (16 slots)'],
    [0xa3bf0, 0xe351000e, 'RemoveItem: cmp r1,#0xe (compaction up to slot 14)'],
    [0xa3c60, 0xe1c034bc, 'RemoveItem: strh -1,[r0,#0x4c] re-frees slot 15'],
    [0xa3ca0, 0xe3a0400f, 'RemoveItemIndex: starts at slot 15 and walks down'],
    [0xa3d0c, 0xebffffa8, 'HaveItem: bl GetCountAll (only counted slots)'],
  ];
  for (const [a, w, why] of pins) assert.equal(word(a) >>> 0, w >>> 0, `${why} @0x${a.toString(16)}`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-minigames.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-minigames", async () => {
      const loadSeqs = __imp_2_loadSeqs;
      const makeEnv = __imp_3_makeEnv;
      const crc = __imp_4_crc;
      const nodePath = path;
// Pack-4 minigames: the shipped MiniGame object (libroomofprey4.arm32) replayed frame by frame under Unicorn
// (tools/rop-audit/rop4-minigame-cpu.py -> tests/fixtures/rop4-parity-minigames/vectors.json); the port
// (src/game/rop4/minigame4/*) must reproduce the whole 0x358-byte object and the leaf-call log every frame.

const V = loadVectors();
const SEQS = loadSeqs();
const FULL = process.env.ROP4_MINI_FULL && existsSync(process.env.ROP4_MINI_FULL)
  ? JSON.parse(readFileSync(process.env.ROP4_MINI_FULL, 'utf8')) : null;
const only = process.env.ROP4_MINI_IDX === undefined ? null : Number(process.env.ROP4_MINI_IDX);

const jsonLog = (log) => JSON.stringify(log);

function checkFrame(sc, si, fi, mg, env, log, want) {
  const snap = fullSnapshot(mg, env);
  const where = `idx ${sc.idx} scenario #${si} frame ${fi}`;
  const gotH = crc(snap);
  if (gotH !== want.h && FULL) {
    const w = Buffer.from(FULL.scenarios[si].frames[fi].snap, 'hex');
    const diffs = [];
    for (let i = 0; i < w.length; i += 1) if (w[i] !== snap[i]) diffs.push(`+0x${i.toString(16)}: native ${w[i]} port ${snap[i]}`);
    assert.fail(`${where}: object differs: ${diffs.slice(0, 12).join('; ')}`);
  }
  assert.equal(gotH, want.h, `${where}: object crc`);
  const gotL = crc(Buffer.from(jsonLog(log)));
  if (gotL !== want.l && FULL) {
    const wl = FULL.scenarios[si].frames[fi].log;
    const n = Math.max(wl.length, log.length);
    for (let i = 0; i < n; i += 1) {
      if (JSON.stringify(wl[i]) !== JSON.stringify(log[i])) assert.fail(`${where}: log[${i}] native ${JSON.stringify(wl[i])} port ${JSON.stringify(log[i])}`);
    }
  }
  assert.equal(gotL, want.l, `${where}: log crc`);
}

function replay(sc, si) {
  const log = [];
  const env = makeEnv(sc, V.gbm, SEQS, log, { patchPolicy: STRICT_ORIGINAL_ROP4_POLICY });
  const g = makeGfx(log);
  const mg = new MiniGame4(env);
  log.length = 0;
  const str = sc.str === null ? null : Buffer.from(sc.str, 'hex');
  mg.initialize(sc.idx, str);
  checkFrame(sc, si, 0, mg, env, log, sc.frames[0]);
  log.length = 0;
  for (let i = 0; i < sc.steps.length; i += 1) {
    const st = sc.steps[i];
    for (const pk of sc.pokes ?? []) if (pk.at === i) mg.m.copy(pk.off, Buffer.from(pk.hex, 'hex'));
    env.setClock((env.now() + st.dt) >>> 0);
    env.popupScript.auto = st.popup ? st.popup[0] : -1;
    env.popupScript.touch = st.popup ? st.popup[1] : -1;
    env.touchInitAll();
    env.touch.dragFlag = 0;
    if (st.back) { env.setMenuGate(st.back[1]); mg.onReleasedComponent(st.back[0]); }
    const t = st.touch;
    if (t) {
      if (t.press) env.touch.press = { x: t.press[0], y: t.press[1] };
      if (t.release) env.touch.release = { x: t.release[0], y: t.release[1] };
      if (t.drag) env.touch.drag = { x: t.drag[0], y: t.drag[1] };
      if (t.dragStart) env.touch.dragStart = { x: t.dragStart[0], y: t.dragStart[1] };
      env.touch.dragFlag = t.dragFlag ?? 0;
      mg.checkTouchPoint();
    }
    mg.process();
    mg.render(g);
    checkFrame(sc, si, i + 1, mg, env, log, sc.frames[i + 1]);
    log.length = 0;
  }
}

const bodies = ['block', 'microscope', 'doorblock', 'synchro', 'keypad', 'lock'];
const bodyOf = (idx) => bodies[[0, 0, 1, 1, 2, 3, 3, 4, 4, 4, 5][idx]];

V.scenarios.forEach((sc, si) => {
  if (only !== null && sc.idx !== only) return;
  test(`pack 4 minigame idx ${sc.idx} (${bodyOf(sc.idx)}) scenario #${si}: ${sc.steps.length} frames match the native object`, () => {
    replay(sc, si);
  });
});

// ---- native instruction words of the minigame hand-off (op 34 -> object -> verdict), libroomofprey4.arm32 (text file offset == address) ----

const PINS = [
  [0x89810, 0xe59020f0], // FinishMiniGame entry
  [0x89840, 0xeb002124], // FinishMiniGame: bl GameData::TimerPause(gd, 1) (the timer resumes)
  [0x89848, 0xebffec05], // FinishMiniGame: bl FreeMiniGame
  [0x89850, 0xebffebe4], // FinishMiniGame: bl StopScript
  [0x89854, 0xe3560000], // FinishMiniGame: cmp r6,#0 (the win argument)
  [0x89860, 0xe5d420f6], // FinishMiniGame: ldrb r2,[r4,#0xf6] (lose -> d9)
  [0x89874, 0xe5d420f5], // FinishMiniGame: ldrb r2,[r4,#0xf5] (win -> d8)
  [0xafbb8, 0xe59f3054], // MiniGame::onReleasedComponent entry
  [0xafbbc, 0xe3510013], // onReleasedComponent: cmp r1,#0x13 (the HUD back button)
  [0xafbdc, 0xe5d337c4], // onReleasedComponent: ldrb [ev+0x7c4] (the menu gate)
  [0xafc00, 0xeb00665b], // onReleasedComponent: bl SoundMgr::PlaySound(0x656)
  [0xafc10, 0xeaff66fe], // onReleasedComponent: b FinishMiniGame(false) (no Result latch)
  [0xafc1c, 0xe5d0c00e], // MiniGame_Result entry (latch +0xe)
  [0xafc48, 0xeaff66f0], // MiniGame_Result: b FinishMiniGame
  [0x84864, 0xe92d4070], // FreeMiniGame entry
  [0x8b838, 0xe5d430d9], // op34 case: ldrb r3,[r4,#0xd9]
  [0x8b840, 0xe5c420f5], // op34 case: strb r2,[r4,#0xf5] (d8)
  [0x8b844, 0xe5c430f6], // op34 case: strb r3,[r4,#0xf6] (d9)
  [0x894d8, 0xe3a00fd6], // TickEvent op 34: new MiniGame (0x358)
  [0x89518, 0xeb00a46c], // TickEvent op 34: bl MiniGame_Initialize
  [0x89548, 0xeb0021e2], // TickEvent op 34: bl GameData::TimerPause(gd, 0) (the timer pauses)
  [0x8716c, 0xe5d437c5], // TickMovie[34] arm @0x8716c
];

test('minigame hand-off: the native instruction words the host contract is pinned to', () => {
  const bin = readFileSync(nodePath.join(nodePath.dirname(fileURLToPath(__TESTS_URL)), '..', '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
  for (const [addr, word] of PINS) assert.equal(bin.readUInt32LE(addr), word, `0x${addr.toString(16)}`);
});

test('minigame hand-off: MiniGame::onReleasedComponent gives the game up through FinishMiniGame(false) only for comp 0x13 and a menu gate <= 0', () => {
  const log = [];
  const sc = V.scenarios.find((s) => s.idx === 2);
  const env = makeEnv(sc, V.gbm, SEQS, log);
  const mg = new MiniGame4(env);
  mg.initialize(sc.idx, null);
  log.length = 0;
  for (const [comp, gate, fires] of [[0x13, 0, true], [0x13, 0x7f, false], [0x13, 0x80, true], [0x13, 1, false], [0x16, 0, false], [0x12, 0, false]]) {
    log.length = 0;
    env.setMenuGate(gate);
    mg.onReleasedComponent(comp);
    assert.deepEqual(log.filter((e) => e[0] === 'V'), fires ? [['V', 0]] : [], `comp 0x${comp.toString(16)} gate 0x${gate.toString(16)}`);
    if (fires) assert.deepEqual(log.filter((e) => e[0] === 'S'), [['S', 0x656, 1, 0]]);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-notebook-colend.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    setActiveRoP4PatchPolicy(STRICT_ORIGINAL_ROP4_POLICY);
    await __suiteDescribe("rop4-parity-notebook-colend", async () => {
      const reportBad = __imp_5_reportBad;
/** Pack-4 native-parity pins - ColEnd (frame 8): scripted sessions of the SHIPPED frame under Unicorn
 *  (tools/rop-audit/rop4-notebook-b-cpu.py `ce_*` -> tests/fixtures/rop4-parity-notebook-b/frames-ce_*.json) replayed frame by frame against
 *  src/ui/rop4/frames/colend.js: draw list, requests (ChangeFrame / PlaySound) and UI component state. */


const docs = fixturesB('ce_');
assert.ok(docs.length > 0, 'no frames-ce_*.json fixtures: run tools/rop-audit/rop4-notebook-b-cpu.py "ce_*"');

for (const doc of docs) {
  test(`${doc.scenario}: native frames replayed frame by frame`, () => {
    assert.deepEqual(reportBad(replayB(doc)), []);
  });
}
    });
  } finally {
    setActiveRoP4PatchPolicy(null);
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-notebook-costume-game.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-notebook-costume-game", async () => {
      const ROOT = __imp_1_ROOT;
/** Pack-4 native-parity pins - the GameData costume readers / writers behind the costume frames and the sprite loaders
 *  (GetCostume @0x9110c incl. the b != 0 branches, GetHaveCostume @0x9136c, SetHaveCostume @0x912c4, ChangeEventCostume @0x91040):
 *  seeded GameData called directly under Unicorn (tools/rop-audit/rop4-notebook-c-cpu.py `gd-*` ->
 *  tests/fixtures/rop4-parity-notebook-c/gd-*.json) replayed against src/game/rop4/collect4.js. */


const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-notebook-c');
const load = (n) => JSON.parse(fs.readFileSync(path.join(FIX, n), 'utf8'));

test('GetCostume(b, c, k): every seeded vector (b 0 / 1, mode flags, event switch 107) equals the native result', () => {
  const doc = load('gd-getcostume.json');
  assert.ok(doc.vectors.length > 5000);
  let bad = 0;
  const first = [];
  for (const [b, c, k, flag, sw107, equip, event, want] of doc.vectors) {
    const g = createCollectGame();
    for (let i = 0; i < 4; i += 1) { g.gd.equip[c * 4 + i] = equip[i]; g.gd.eventCostume[c * 4 + i] = event[i]; }
    g.gd.eventCostumeFlag[c] = flag;
    g.gd.eventBits[107 >> 3] = sw107 ? 1 << (107 & 7) : 0;
    const got = g.getCostume(b, c, k);
    if (got !== want) { bad += 1; if (first.length < 4) first.push({ b, c, k, flag, sw107, equip, event, got, want }); }
  }
  assert.deepEqual(first, []);
  assert.equal(bad, 0);
});

test('GetHaveCostume bit addressing (c * 30 + set * 6 + part, LSB first) and SetHaveCostume bulk / single stores', () => {
  const doc = load('gd-have.json');
  for (const v of doc.gets) {
    const g = createCollectGame();
    v.have.forEach((x, i) => { g.gd.have[i] = x; });
    assert.equal(g.getHaveCostume(v.c, v.set, v.part), v.want, JSON.stringify([v.c, v.set, v.part]));
  }
  for (const v of doc.sets) {
    const g = createCollectGame();
    v.have.forEach((x, i) => { g.gd.have[i] = x; });
    g.setHaveCostume(v.c, v.set, v.part, v.v);
    assert.deepEqual(g.gd.have.slice(0, 35), v.after, JSON.stringify([v.c, v.set, v.part, v.v]));
  }
});

test('ChangeEventCostume: mode byte gd+0x187f+c and the event triple (d, b, a) -> parts 1..3; mode 1 copies the equipped parts', () => {
  const doc = load('gd-eventcostume.json');
  for (const v of doc.vectors) {
    const g = createCollectGame();
    v.equip.forEach((x, i) => { g.gd.equip[i] = x; });
    v.event.forEach((x, i) => { g.gd.eventCostume[i] = x; });
    v.flags.forEach((x, i) => { g.gd.eventCostumeFlag[i] = x; });
    g.changeEventCostume(v.c, v.mode, v.a, v.b, v.d);
    assert.deepEqual(g.gd.eventCostume.slice(0, 36), v.eventAfter, JSON.stringify([v.c, v.mode, v.a, v.b, v.d]));
    assert.deepEqual(g.gd.eventCostumeFlag.slice(0, 9), v.flagsAfter);
  }
});

test('the collect game over a VM session reads and writes the session banks (equip, event, mode bytes, unlock bits, event switch 107)', async () => {
  const { RoP4GameSession } = await import("../../../src/packs/rop4/core/vm.js");
  const session = new RoP4GameSession({
    maps: [{ id: 316, imageId: 0, doors: [], functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: '11' }] }, conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] }, strings: { count: 0, entries: [] } }],
    sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: { id: 4 }, clearCount: 0,
  });
  session.loadMap(316);
  const game = createCollectGame({ vm: () => session.game });
  game.setUserCostume(2, 1, 3);
  assert.equal(session.game.costumeEquip4[9], 3, 'the equip bank is the session lane');
  game.setHaveCostume(1, 2, 3, 1);
  assert.equal(game.getHaveCostume(1, 2, 3), 1);
  assert.equal(session.game.costumeHave4.some((b) => b !== 0), true);
  game.changeEventCostume(0, 2, 5, 5, 5);
  assert.equal(session.costume4(3, 0), 5, 'the event frame reads what the page-side writer banked');
  session.game.eventBytes = new Array(0xa3).fill(0);
  session.game.eventBytes[107 >> 3] |= 1 << (107 & 7);
  assert.equal(game.getSwitchEvent(107), 1, 'the event switch bank is the session lane');
  assert.equal(game.getCostume(true, 0, 3), session.costume4(3, 0));
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-notebook-costume-save.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-notebook-costume-save", async () => {
      const ROOT = __imp_1_ROOT;
/** Pack-4 native-parity pins - the costume banks in the VM and their save lanes (notebook agent C):
 *  - op24 `GameData::ChangeEventCostume @0x91040` banks the event bank gd+8 / the mode bytes gd+0x187f+c in the session (400 seeded
 *    native calls) and `RoP4GameSession.costume4` resolves `GetCostume(true, c, k) @0x9110c` through them (b = 1 vectors incl. the
 *    event switch 107 arm);
 *  - the event bank is a DGame record lane: `FS_SaveDGameData @0x8eb30` stores gd+8..0x2b at record +0x1559, `FS_LoadDGameData
 *    @0x8d90c` restores it verbatim and leaves the mode bytes alone (tools/rop-audit/rop4-notebook-c-cpu.py `gd-dgame-costume`);
 *  - the Cash record (`FS_SaveCashData @0x8e5e4`, 0x26 bytes) carries the 35 costume unlock bytes gd+0x1802 between its buy bytes, the
 *    Costume record (`FS_SaveCostumeData @0x8e0c0`) the 36 equip bytes gd+0x2c (`gd-cash-costume`).
 *  Fixtures: tests/fixtures/rop4-parity-notebook-c/gd-*.json. */


const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-notebook-c');
const load = (n) => JSON.parse(fs.readFileSync(path.join(FIX, n), 'utf8'));

const synthMap = (id, hex) => ({
  id, imageId: 0, doors: [],
  functions: { count: 2, chunks: [{ id: 0, hex }, { id: 1, hex: '11' }] },
  conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
  strings: { count: 0, entries: [] },
});
const fresh = (maps) => new RoP4GameSession({
  maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: { id: 4 }, clearCount: 0,
});
const hex2 = (n) => (n & 0xff).toString(16).padStart(2, '0');
const memStore = () => {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

test('op24 banks the event costume bank and the mode byte: 400 native ChangeEventCostume calls (operands c, mode, a, b, d = t0..t4)', () => {
  const doc = load('gd-eventcostume.json');
  assert.equal(doc.vectors.length, 400);
  for (const v of doc.vectors) {
    const s = fresh([synthMap(316, `18${[v.c, v.mode, v.a, v.b, v.d].map(hex2).join('')}`)]);
    const g = s.game;
    v.equip.forEach((x, i) => { g.costumeEquip4[i] = x; });
    v.event.forEach((x, i) => { g.eventCostume4[i] = x; });
    v.flags.forEach((x, i) => { g.eventCostumeMode4[i] = x; });
    s.loadMap(316);
    assert.deepEqual(g.eventCostume4, v.eventAfter, JSON.stringify([v.c, v.mode, v.a, v.b, v.d]));
    assert.deepEqual(g.eventCostumeMode4, v.flagsAfter);
    assert.equal(s.effects.filter((e) => e.type === 'costume').length, 1, 'the effect log keeps the call');
  }
});

test('the in-game reader costume4(k, c) = GetCostume(true, c, k): every b = 1 vector (mode 2, event switch 107, wraps by 5 / 6)', () => {
  const doc = load('gd-getcostume.json');
  let n = 0;
  for (const [b, c, k, flag, sw107, equip, event, want] of doc.vectors) {
    if (b !== 1) continue;
    const s = fresh([synthMap(316, '11')]);
    const g = s.game;
    for (let i = 0; i < 4; i += 1) { g.costumeEquip4[c * 4 + i] = equip[i]; g.eventCostume4[c * 4 + i] = event[i]; }
    g.eventCostumeMode4[c] = flag;
    g.eventBytes = new Array(0xa3).fill(0);
    if (sw107) g.eventBytes[107 >> 3] |= 1 << (107 & 7);
    assert.equal(s.costume4(k, c), want, JSON.stringify([c, k, flag, sw107, equip, event]));
    assert.equal(s.getCostume4(true, c, k), want);
    n += 1;
  }
  assert.ok(n > 2000);
});

test('Unicorn: the DGame record carries gd+8..0x2b at +0x1559 (raw) and leaves the mode bytes gd+0x187f alone; the checkpoint lane matches', () => {
  const doc = load('gd-dgame-costume.json');
  assert.equal(doc.recordOffset, 0x1559);
  assert.ok(ROP4_SAVED_LANES.includes('eventCostume4'));
  for (const v of doc.vectors) {
    assert.deepEqual(v.recordAt, v.event, 'native record bytes = gd+8..0x2b');
    assert.deepEqual(v.after, v.event, 'native load restores them');
    assert.deepEqual(v.flagsAfter, v.flagsBefore, 'the mode bytes are in no record');
    const s = fresh([synthMap(316, '11')]);
    s.loadMap(316);
    v.event.forEach((x, i) => { s.game.eventCostume4[i] = x; });
    s.game.eventCostumeMode4 = v.flagsBefore.slice();
    const cp = s.exportRoP4Checkpoint();
    assert.deepEqual(cp.eventCostume4, v.recordAt, 'the exported lane = the native record bytes');
    const other = fresh([synthMap(316, '11')]);
    other.loadMap(316);
    other.game.eventCostumeMode4 = v.flagsBefore.slice();
    other.importRoP4Checkpoint(JSON.parse(JSON.stringify(cp)));
    assert.deepEqual(other.game.eventCostume4, v.after);
    assert.deepEqual(other.game.eventCostumeMode4, v.flagsAfter, 'a Continue leaves the mode bytes');
    assert.deepEqual(diffRoP4Checkpoint(cp, other.exportRoP4Checkpoint()), []);
  }
  // a legacy checkpoint without the lane is the zero install
  const s = fresh([synthMap(316, '11')]);
  s.loadMap(316);
  s.game.eventCostume4[9] = 3;
  const legacy = s.exportRoP4Checkpoint();
  delete legacy.eventCostume4;
  s.importRoP4Checkpoint(legacy);
  assert.equal(s.game.eventCostume4.every((x) => x === 0), true);
});

test('Unicorn: the Cash record is [buy0, buy1, 35 unlock bytes, buy2] (0x26 B) and the Costume record the 36 equip bytes; a missing file installs the defaults', () => {
  const doc = load('gd-cash-costume.json');
  for (const v of doc.cash) {
    assert.deepEqual(v.record, [v.buy[0], v.buy[1], ...v.have, v.buy[2]], 'native record layout');
    assert.deepEqual(v.afterBuy, v.buy);
    assert.deepEqual(v.afterHave, v.have);
    const store = memStore();
    saveRoP4Cash(store, v.buy, { have: v.have });
    assert.deepEqual(loadRoP4Cash(store), v.buy);
    assert.deepEqual(loadRoP4CashHave(store), v.have);
    const s = fresh([synthMap(316, '11')]);
    s.installCash4(loadRoP4Cash(store), loadRoP4CashHave(store));
    assert.deepEqual(s.cashHave4(), v.afterHave, 'FS_LoadCashData brings the unlock bytes back');
    // the buy bytes the session keeps: flag cash, bonus, and the two cond-0 bits of gd+0x1847 (only bits 0 / 1 are modelled)
    assert.deepEqual(s.cashBytes4().slice(0, 2), v.afterBuy.slice(0, 2));
    assert.equal(s.cashBytes4()[2], v.afterBuy[2] & 3);
  }
  // a writer that has no unlock bytes keeps the stored ones (the bonus path re-saves its three bytes only)
  const store = memStore();
  const have = Array.from({ length: 35 }, (_, i) => (i * 7) & 0xff);
  saveRoP4Cash(store, [1, 2, 3], { have });
  saveRoP4Cash(store, [4, 5, 6]);
  assert.deepEqual(loadRoP4CashHave(store), have);
  // a record from before the lane has no unlock bytes (null: nothing unlocked)
  const old = memStore();
  old.setItem('roomofprey4.save.cash', JSON.stringify({ format: 'roomofprey4-cash-v1', savedAtMs: 1, record: [0, 0, 1] }));
  assert.equal(loadRoP4CashHave(old), null);
  // defaults of a missing file
  const d = fresh([synthMap(316, '11')]);
  d.game.costumeHave4[3] = 9;
  assert.equal(d.installCash4(null), true);
  assert.deepEqual(d.cashHave4(), doc.defaultCash.have, 'FS_InitCashData zeroes the unlock bytes');
  assert.deepEqual(d.cashBytes4().slice(0, 2), doc.defaultCash.buy.slice(0, 2));
  assert.equal(d.cashBytes4()[2], doc.defaultCash.buy[2] & 3);
  for (const v of doc.costume) {
    assert.deepEqual(v.record, v.equip, 'native record = the 36 equip bytes');
    assert.deepEqual(v.after, v.equip);
    const store2 = memStore();
    saveRoP4Costume(store2, v.equip);
    assert.deepEqual(loadRoP4Costume(store2), v.equip);
    const s = fresh([synthMap(316, '11')]);
    s.installCostume4(loadRoP4Costume(store2));
    assert.deepEqual(s.costumeBytes4(), v.after);
  }
  const z = fresh([synthMap(316, '11')]);
  z.game.costumeEquip4[5] = 7;
  z.installCostume4(null);
  assert.deepEqual(z.costumeBytes4(), doc.defaultCostume, 'FS_InitCostumeData zeroes the equip bank');
});

test('New Game: FS_InitDGameData @0x8f8e8 zeroes gd+2..0x2b (the event bank) and leaves the mode bytes gd+0x187f (Unicorn perturbation map)', () => {
  const s = fresh([synthMap(316, '11')]);
  s.loadMap(316);
  s.game.eventCostume4.fill(5);
  s.game.eventCostumeMode4.fill(2);
  s.game.costumeEquip4.fill(3);
  s.game.costumeHave4.fill(0xff);
  s.initNewGame4(() => 0);
  assert.equal(s.game.eventCostume4.every((x) => x === 0), true);
  assert.deepEqual(s.game.eventCostumeMode4, new Array(9).fill(2));
  assert.equal(s.game.costumeEquip4.every((x) => x === 3), true, 'the equip bank is the Costume file, not DGame');
  assert.equal(s.game.costumeHave4.every((x) => x === 0xff), true, 'the unlock bits are the Cash file, not DGame');
});

test('Unicorn perturbation map: which GameData bytes the Init functions write (gd-init)', () => {
  const doc = load('gd-init.json');
  const touched = (name) => new Set(doc.runs[name].flatMap(([a, n]) => Array.from({ length: n }, (_, i) => a + i)));
  const inRange = (set, lo, hi) => { for (let i = lo; i <= hi; i += 1) if (!set.has(i)) return false; return true; };
  const none = (set, lo, hi) => { for (let i = lo; i <= hi; i += 1) if (set.has(i)) return false; return true; };
  const d = touched('FS_InitDGameData');
  assert.ok(inRange(d, 0x2, 0x2b), 'a New Game zeroes the character switches and the event costume bank gd+8..0x2b');
  assert.ok(none(d, 0x2c, 0x4f), 'not the equip bank (the Costume file)');
  assert.ok(none(d, 0x1802, 0x1824) && none(d, 0x1845, 0x1847), 'not the Cash file lanes (unlock bits / buy bytes)');
  assert.ok(none(d, 0x187f, 0x1887), 'not the event mode bytes');
  assert.deepEqual(doc.runs.FS_InitCostumeData, [[0x2c, 0x24]]);
  const c = touched('FS_InitCashData');
  assert.ok(inRange(c, 0x1802, 0x1824) && inRange(c, 0x1845, 0x1847));
  assert.ok(none(touched('InitializeUseGD'), 0x187f, 0x1887));
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-notebook-costume-words.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-notebook-costume-words", async () => {
      const ROOT = __imp_1_ROOT;
/** Pack-4 native pins of the costume area (notebook agent C): the instruction words of `.analysis/rop4/native/libroomofprey4.arm32` the
 *  ports rest on - GameData::GetCostume / ChangeEventCostume / GetHaveCostume, the record copies of FS_SaveDGameData / FS_SaveCashData /
 *  FS_LoadCostumeData, the CostumePage* arms that carry the value protocol, BigPopup's label shift and the purchase page's price arms
 *  (the behaviour itself is replayed under Unicorn in tests/rop4-parity-notebook-costume*.test.js). */


const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => BIN.readUInt32LE(va); // .text: file offset == VA

const WORDS = [
  [0x91290, 0xe3a02001, 'GetCostume: mov r2,#1 (switch-107 arm; dead: part != 0 clears r2 again @0x9119c)'],
  [0x91298, 0xe3a08006, 'GetCostume: mov r8,#6 (character 0 part 3 with value 0 reads 6)'],
  [0x91278, 0xe3560003, 'GetCostume: cmp r6,#3 (part 3 of the 107 arm)'],
  [0x91194, 0xe1a023a2, 'GetCostume: lsr r2,r2,#7 (part 0: a non-negative value is dropped)'],
  [0x911c8, 0xe3530006, 'GetCostume: cmp r3,#6 (character 0 wraps by 6)'],
  [0x9120c, 0xe3530005, 'GetCostume: cmp r3,#5 (every other character wraps by 5)'],
  [0x91048, 0xe1dd82d0, 'ChangeEventCostume: ldrsb r8,[sp,#32] (argument b)'],
  [0x9104c, 0xe1dd72d4, 'ChangeEventCostume: ldrsb r7,[sp,#36] (argument d)'],
  [0x91068, 0xe5ce2007, 'ChangeEventCostume: strb r2,[lr,#7] (the mode byte gd + c + 0x187f)'],
  [0x91094, 0xe3a02001, 'ChangeEventCostume: mov r2,#1 (SetEventCostume part 1 <- d)'],
  [0x910ac, 0xe3a02002, 'ChangeEventCostume: mov r2,#2 (part 2 <- b)'],
  [0x910c4, 0xe3a02003, 'ChangeEventCostume: mov r2,#3 (part 3 <- a)'],
  [0x91008, 0xe5c23008, 'SetEventCostume: strb r3,[r2,#8] (gd + c * 4 + part + 8)'],
  [0x9136c, 0xe3a0c006, 'GetHaveCostume: mov r12,#6 (6 bits per set)'],
  [0x91374, 0xe3a0201e, 'GetHaveCostume: mov r2,#30 (30 bits per character)'],
  [0x8ee50, 0xe2831008, 'FS_SaveDGameData: add r1,r3,#8 (gd+8: the event bank)'],
  [0x8ee64, 0xe3a02024, 'FS_SaveDGameData: mov r2,#0x24 (36 bytes)'],
  [0x8e670, 0xe3a02023, 'FS_SaveCashData: mov r2,#0x23 (35 unlock bytes gd+0x1802)'],
  [0x8e690, 0xe3a01026, 'FS_SaveCashData: mov r1,#0x26 (record length)'],
  [0x8d43c, 0xe3a02024, 'FS_LoadCostumeData: mov r2,#0x24 (the equip bank)'],
  [0x5d1a0, 0xe3d320ff, 'CPL_ChangeCostume: bics r2,r3,#0xff (cells 0x755..0x757 non-zero)'],
  [0x5d258, 0xe3530006, 'CPL_ChangeCostume: cmp r3,#6 (character 0 part 3 sentinel)'],
  [0x5d2a4, 0xe5c32010, 'CPL_ChangeCostume: strb r2,[r3,#0x10] (QuickSave mode 4)'],
  [0x5d6d4, 0xe3a03004, 'List set button: mov r3,#4 (GetHaveCostume part 4)'],
  [0x5d8e4, 0xe5c43756, 'List set button: strb r3,[r4,#0x756]'],
  [0x5d8e8, 0xe5c43758, 'List set button: strb r3,[r4,#0x758]'],
  [0x5d8ec, 0xe5c43757, 'List set button: strb r3,[r4,#0x757]'],
  [0x5d934, 0xe3a02011, 'List set button: mov r2,#0x11 (cVar+8 for the purchase page)'],
  [0x5c7a4, 0xe5c32008, 'Individually: strb r2,[r3,#8] (cVar+8 = 0x12)'],
  [0x5c6b0, 0x05c30755, 'Individually: strbeq r0,[r3,#0x755] (default cell reset)'],
  [0x5c7e8, 0xe5c60755, 'Individually: strb r0,[r6,#0x755] (chosen cell)'],
  [0x4b1ec, 0xe2866004, 'BigPopup::DrawPopup: add r6,r6,#4 (type != 0 shifts the label)'],
  [0x59384, 0xe5d033ec, 'Buy SetBuyPopupState state 0: ldrb r3,[r0,#0x3ec]'],
  [0x59444, 0xe35a0f7d, 'Buy state 0: cmp sl,#0x1f4'],
  [0x59988, 0xe3a08f42, 'Buy state 0 (all three missing): mov r8,#0x108'],
  [0x5998c, 0xe2888001, 'Buy state 0: add r8,r8,#1 (text 0x109)'],
  [0xb8f14, 0xe3a01c75, 'Network_checkConnTime: mov r1,#0x7500'],
  [0xb8f18, 0xe2811030, 'Network_checkConnTime: add r1,r1,#0x30 (0x7530 ms = 30 s)'],
  [0xb8670, 0xe3a01003, 'Network_Error (type 3, frame 0x13): mov r1,#3'],
  [0xb867c, 0xeafe832e, 'Network_Error: b CostumePageBuy::SetBuyPopupState'],
  [0xb85d8, 0xe3530013, 'Network_Error: cmp r3,#0x13 (the Buy page)']];

test('native words: every pinned instruction of the costume area is what the ports were written from', () => {
  for (const [va, word, what] of WORDS) assert.equal(u32(va), word, `${what} @0x${va.toString(16)}`);
});

test('native data: CASH_COSTUME @0xf2f2c = the cash prices of part 0 (the set) / 1 / 2 / 3', () => {
  // the data segment is mapped at VA - 0x1000 in the file
  const prices = [0, 1, 2, 3].map((i) => BIN.readInt16LE(0xf2f2c - 0x1000 + 2 * i));
  assert.deepEqual(prices, [1000, 500, 200, 300]);
  assert.deepEqual([...CASH_COSTUME], prices);
});

test('native data: NetCashCheck @0xb4ae8 reads a zero table @0xe6d48 for the cash server types (Network_Pause is a no-op there)', () => {
  assert.equal(BIN.readUInt32LE(0xe6d48), 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-notebook-costume.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-notebook-costume", async () => {
      const reportBad = __imp_6_reportBad;
/** Pack-4 native-parity pins - the costume pages (CostumePageBase 16, CostumePageList 17, CostumePageIndividually 18): scripted
 *  sessions of the SHIPPED frames under Unicorn (tools/rop-audit/rop4-notebook-c-cpu.py -> tests/fixtures/rop4-parity-notebook-c/
 *  frames-*.json) replayed frame by frame against src/ui/rop4/frames/costume.js through the frame host: normalized draw list,
 *  platform requests and the UI component state of every frame. */


for (const prefix of ['cl_', 'ci_', 'cb_', 'cp_', 'cg_']) {
  for (const doc of fixturesC(prefix)) {
    test(`${doc.scenario}: native frames replayed frame by frame`, () => {
      if (doc.meta?.connTime) assert.equal(doc.frameMs, Math.trunc(1000 / 30), 'ms-driven traces use the native fresh-profile period');
      assert.deepEqual(reportBad(replayC(doc)), []);
    });
  }
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-notebook-detail.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    setActiveRoP4PatchPolicy(STRICT_ORIGINAL_ROP4_POLICY);
    await __suiteDescribe("rop4-parity-notebook-detail", async () => {
      const reportBad = __imp_7_reportBad;
/** Pack-4 native-parity pins - the CollectDetail frame (2,6) (keyword / profile / ending / mission callers): scripted sessions of the SHIPPED frames under Unicorn
 *  (tools/rop-audit/rop4-notebook-a-cpu.py -> tests/fixtures/rop4-parity-notebook-a/frames-cd_*.json) replayed frame by frame against
 *  src/ui/rop4/frames/collectdetail.js through the frame host: normalized draw list, platform / GameData requests and the UI component state. */


const docs = fixturesA('cd_');
assert.ok(docs.length > 0, 'no frames-cd_*.json fixtures: run tools/rop-audit/rop4-notebook-a-cpu.py');

for (const doc of docs) {
  test(`${doc.scenario}: native frames replayed frame by frame`, () => {
    const extra = (doc.scenario === 'cd_kw_all_page2' || doc.scenario === 'cd_kw_walk_locked')
      ? { patchPolicy: STRICT_ORIGINAL_ROP4_POLICY }
      : undefined;
    assert.deepEqual(reportBad(replayA(doc, extra)), []);
  });
}
    });
  } finally {
    setActiveRoP4PatchPolicy(null);
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-notebook-frames.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    setActiveRoP4PatchPolicy(STRICT_ORIGINAL_ROP4_POLICY);
    await __suiteDescribe("rop4-parity-notebook-frames", async () => {
      const ROOT = __imp_1_ROOT;
/** Pack-4 native-parity pins - the collection / notebook frames (CharMenu, ProfileBase, CollectDetail, Keyword, ColEnd, Mission,
 *  Timeline, MiniMap, the costume pages): scripted sessions of the SHIPPED frames under Unicorn (tools/rop-audit/rop4-notebook-cpu.py
 *  -> tests/fixtures/rop4-parity-notebook/frames-<scenario>.json) replayed frame by frame against src/ui/rop4/frames/*.js through the
 *  frame host: normalized draw list, platform requests (ChangeFrame / PlaySound / ...) and the UI component state of every frame. */


const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-notebook');
const report = (bad) => bad.map((b) => ({ step: b.step, what: b.what, got: JSON.stringify(b.got).slice(0, 700), want: JSON.stringify(b.want).slice(0, 300) }));

const names = fs.existsSync(FIX) ? fs.readdirSync(FIX).filter((f) => /^frames-.*\.json$/.test(f)).sort() : [];
assert.ok(names.length > 0, 'no frames-*.json fixtures: run tools/rop-audit/rop4-notebook-cpu.py');

for (const f of names) {
  const doc = JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8'));
  test(`${doc.scenario}: native frames replayed frame by frame`, () => {
    const bad = replayScenario(doc, makeNbHost(doc.meta), { checkUi: true });
    assert.deepEqual(report(bad), []);
  });
}
    });
  } finally {
    setActiveRoP4PatchPolicy(null);
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-notebook-game-a.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-notebook-game-a", async () => {
      const ROOT = __imp_1_ROOT;
/** Pack-4 native-parity pins - the GameData routines of the Keyword / ProfileBase / CollectDetail frames (src/game/rop4/notebook-a4.js): the shipped
 *  keyword list / count readers and the keyword / profile bank writers run under Unicorn on seeded banks in both modes
 *  (tools/rop-audit/rop4-notebook-a-game-cpu.py -> tests/fixtures/rop4-parity-notebook-a/game-vectors.json). */


const vec = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-notebook-a', 'game-vectors.json'), 'utf8'));
const unhex = (h) => Array.from(Buffer.from(h, 'hex'));
const rows = createCsvRowsA(contentBundle());

function makeGame(bankHex, mode) {
  const lanes = emptyCommonLanes4();
  if (bankHex) lanes.keyword = unhex(bankHex);
  const game = createCollectGame({ lanes, inGame: () => mode !== 0 });
  installNotebookA(game, { rows, inGame: () => mode !== 0 });
  return game;
}

const listOf = (game, n) => Array.from({ length: Math.max(n, 0) }, (_, i) => game.keywordIdAt(i));

test('keyword list / count readers equal the shipped ones (28 seeded banks x 2 modes x 6 tabs)', () => {
  assert.equal(vec.reads.length, 28);
  for (const [k, rec] of vec.reads.entries()) {
    const game = makeGame(rec.bank, rec.mode);
    for (const [tabKey, want] of Object.entries(rec.tabs)) {
      const tab = Number(tabKey);
      const where = `vector ${k} mode ${rec.mode} tab ${tab}`;
      game.gd.kwList.fill(0);
      const ne = game.countEnableKeywordType(tab);
      assert.deepEqual([ne, listOf(game, ne)], want.enable, `${where}: GetCountEnableKeywordType`);
      game.gd.kwList.fill(0);
      const na = game.countAllKeywordType(tab);
      assert.deepEqual([na, listOf(game, na)], want.all, `${where}: GetCountAllKeywordType`);
      assert.equal(game.countOpenKeywordType(tab), want.open, `${where}: GetCountOpenKeywordType`);
    }
    assert.equal(game.countAllOpenKeyword(), rec.allOpen, `vector ${k}: GetCountAllOpenKeyword`);
    for (const [[start, type, sw], n, list] of rec.kwType) {
      game.gd.kwList.fill(0);
      const got = game.getKeywordType(start, type, sw);
      assert.deepEqual([got, listOf(game, got)], [n, list], `vector ${k} mode ${rec.mode}: GetKeywordType(${start}, ${type}, ${sw})`);
    }
  }
});

test('SetSwitchKeyword / SetSwitchProfile write the shipped 2-bit cells (guards and unmasked values included)', () => {
  assert.equal(vec.writes.length, 3);
  for (const w of vec.writes) {
    const game = makeGame(null, 0);
    for (const [id, v] of w.ops) (w.kind === 'keyword' ? game.setSwitchKeyword(id, v) : game.setSwitchProfile(id, v));
    const lanes = game.lanes[w.kind === 'keyword' ? 'keyword' : 'profile'];
    const width = w.kind === 'keyword' ? 0x33 : 0x17;
    assert.equal(Buffer.from(Array.from({ length: width }, (_, i) => lanes[i] ?? 0)).toString('hex'), w.after, `${w.kind} writes ${JSON.stringify(w.ops)}`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-notebook-keyword.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    setActiveRoP4PatchPolicy(STRICT_ORIGINAL_ROP4_POLICY);
    await __suiteDescribe("rop4-parity-notebook-keyword", async () => {
      const reportBad = __imp_7_reportBad;
/** Pack-4 native-parity pins - the Keyword frame (5,7): scripted sessions of the SHIPPED frame under Unicorn
 *  (tools/rop-audit/rop4-notebook-a-cpu.py -> tests/fixtures/rop4-parity-notebook-a/frames-kw_*.json) replayed frame by frame against
 *  src/ui/rop4/frames/keyword.js through the frame host: normalized draw list, platform / GameData requests and the UI component state. */


const docs = fixturesA('kw_');
assert.ok(docs.length > 0, 'no frames-kw_*.json fixtures: run tools/rop-audit/rop4-notebook-a-cpu.py');

for (const doc of docs) {
  test(`${doc.scenario}: native frames replayed frame by frame`, () => {
    const extra = (doc.scenario === 'kw_cells' || doc.scenario === 'kw_cells_locked')
      ? { patchPolicy: STRICT_ORIGINAL_ROP4_POLICY }
      : undefined;
    assert.deepEqual(reportBad(replayA(doc, extra)), []);
  });
}
    });
  } finally {
    setActiveRoP4PatchPolicy(null);
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-notebook-minimap.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    setActiveRoP4PatchPolicy(STRICT_ORIGINAL_ROP4_POLICY);
    await __suiteDescribe("rop4-parity-notebook-minimap", async () => {
      const reportBad = __imp_5_reportBad;
/** Pack-4 native-parity pins - MiniMap (frame 15): scripted sessions of the SHIPPED frame under Unicorn
 *  (tools/rop-audit/rop4-notebook-b-cpu.py `mm_*` -> tests/fixtures/rop4-parity-notebook-b/frames-mm_*.json) replayed frame by frame against
 *  src/ui/rop4/frames/minimap.js: draw list, requests (ChangeFrame / PlaySound / SetMiniMapSwitch / SetMissionSwitch) and UI component state. */


const docs = fixturesB('mm_');
assert.ok(docs.length > 0, 'no frames-mm_*.json fixtures: run tools/rop-audit/rop4-notebook-b-cpu.py "mm_*"');

for (const doc of docs) {
  test(`${doc.scenario}: native frames replayed frame by frame`, () => {
    assert.deepEqual(reportBad(replayB(doc)), []);
  });
}
    });
  } finally {
    setActiveRoP4PatchPolicy(null);
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-notebook-mission.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    setActiveRoP4PatchPolicy(STRICT_ORIGINAL_ROP4_POLICY);
    await __suiteDescribe("rop4-parity-notebook-mission", async () => {
      const reportBad = __imp_5_reportBad;
/** Pack-4 native-parity pins - Mission (frame 9): scripted sessions of the SHIPPED frame under Unicorn
 *  (tools/rop-audit/rop4-notebook-b-cpu.py `ms_*` -> tests/fixtures/rop4-parity-notebook-b/frames-ms_*.json) replayed frame by frame against
 *  src/ui/rop4/frames/mission.js: draw list, requests (ChangeFrame / PlaySound) and UI component state. */


const docs = fixturesB('ms_');
assert.ok(docs.length > 0, 'no frames-ms_*.json fixtures: run tools/rop-audit/rop4-notebook-b-cpu.py "ms_*"');

for (const doc of docs) {
  test(`${doc.scenario}: native frames replayed frame by frame`, () => {
    assert.deepEqual(reportBad(replayB(doc)), []);
  });
}
    });
  } finally {
    setActiveRoP4PatchPolicy(null);
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-notebook-profile.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    setActiveRoP4PatchPolicy(STRICT_ORIGINAL_ROP4_POLICY);
    await __suiteDescribe("rop4-parity-notebook-profile", async () => {
      const reportBad = __imp_7_reportBad;
/** Pack-4 native-parity pins - the ProfileBase frame (2,5): scripted sessions of the SHIPPED frames under Unicorn
 *  (tools/rop-audit/rop4-notebook-a-cpu.py -> tests/fixtures/rop4-parity-notebook-a/frames-pf_*.json) replayed frame by frame against
 *  src/ui/rop4/frames/profilebase.js through the frame host: normalized draw list, platform / GameData requests and the UI component state. */


const docs = fixturesA('pf_');
assert.ok(docs.length > 0, 'no frames-pf_*.json fixtures: run tools/rop-audit/rop4-notebook-a-cpu.py');

for (const doc of docs) {
  test(`${doc.scenario}: native frames replayed frame by frame`, () => {
    assert.deepEqual(reportBad(replayA(doc)), []);
  });
}
    });
  } finally {
    setActiveRoP4PatchPolicy(null);
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-notebook-timeline.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    setActiveRoP4PatchPolicy(STRICT_ORIGINAL_ROP4_POLICY);
    await __suiteDescribe("rop4-parity-notebook-timeline", async () => {
      const reportBad = __imp_5_reportBad;
/** Pack-4 native-parity pins - Timeline (frame 14): scripted sessions of the SHIPPED frame under Unicorn
 *  (tools/rop-audit/rop4-notebook-b-cpu.py `tl_*` -> tests/fixtures/rop4-parity-notebook-b/frames-tl_*.json) replayed frame by frame against
 *  src/ui/rop4/frames/timeline.js: draw list, requests (ChangeFrame / PlaySound) and UI component state.
 *
 *  P4-C23 (NBMM-001 / F-T1): the first block replays the native frames with the standalone gd seed; the second block runs op120 for real
 *  on a pack-4 VM, binds collect4's live seam into the same oracle host, and asserts the frame reads the cell SetTimeLineData @0x90fa4
 *  wrote. The latch op120 stores is raw DGame order [gd+0x187c, gd+0x187d] (SetTimeLineSelect @0x90f8c); UI_OnSpriteEndFrame reads
 *  [gd+0x187d] as ROW @0xcb478 and [gd+0x187c] as COLUMN @0xcb47c. */


const docs = fixturesB('tl_');
assert.ok(docs.length > 0, 'no frames-tl_*.json fixtures: run tools/rop-audit/rop4-notebook-b-cpu.py "tl_*"');

for (const doc of docs) {
  test(`${doc.scenario}: native frames replayed frame by frame`, () => {
    assert.deepEqual(reportBad(replayB(doc)), []);
  });
}

const DIMS = new Map([[0, { w: 275, h: 206 }]]);
const synth = () => ({ id: 920, imageId: 0, doors: [], functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
  conditions: { count: 2, chunks: [{ id: 0, hex: '' }, { id: 1, hex: '00' }] }, strings: { count: 0, entries: [] } });

for (const doc of docs) {
  const [col, row] = doc.meta.gd['0x187c'];          // the oracle's raw bytes gd+0x187c, gd+0x187d
  const cell = 5 * row + col;
  if (cell >= 165) continue;                          // tl_open_sel_oob: op120 cannot write cell 204 (the VM halts fail-closed)
  test(`${doc.scenario}: op120 (SetTimeLineData @0x90fa4 -> SetTimeLineSelect @0x90f8c) -> live VM -> the same native sheet`, () => {
    const b = doc.meta.gd['0x16b8'];
    const words = Array.from({ length: 165 }, (_, i) => (((b[2 * i] | (b[2 * i + 1] << 8)) << 16) >> 16));
    const s = new RoP4GameSession({ maps: [synth()], sprites: [], imageDimensions: DIMS, gamePack: { id: 4 }, clearCount: 0 });
    s.loadMap(920);
    s.dispatchEvent(255, 1);
    s.game.passChar4 = words.slice();
    s.game.timeSwitches4 = [...doc.meta.gd['0x58']];
    const v = words[cell];                             // rewrite the oracle's own word: the VM image stays equal to the oracle's gd
    const ins = decodeRoP4Function(`78${[col, row, v & 0xff, (v >> 8) & 0xff].map((x) => x.toString(16).padStart(2, '0')).join('')}`, { mapId: 920, chunkId: 0 });
    const e = { id: 0, pc: 0, instructions: ins };
    s.funcQueue.push(e);
    s.execute(e, ins[0]);
    assert.deepEqual(s.game.timelineSel4, [col, row]);
    assert.deepEqual(s.game.passChar4, words);
    const live = createCollectGame({ vm: () => s.game });
    const game = { getTimeLineSelect: live.getTimeLineSelect, getTimeLineWord: live.getTimeLineWord, getSwitchTimeCharOn: live.getSwitchTimeCharOn };
    assert.deepEqual(reportBad(replayB(doc, { game })), []);
  });
}
    });
  } finally {
    setActiveRoP4PatchPolicy(null);
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-primitives.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-primitives", async () => {
/** Pack-4 (검은방 4) native-parity pins - the 2D FILL PRIMITIVES.
 *
 *  Native: .analysis/rop4/native/libroomofprey4.arm32 (SDKGraphics / GrpMgr,
 *  NOT the DM_* engine of packs 1-3). Golden vectors:
 *  tests/fixtures/rop4-parity-primitives/native-vectors.json, produced by
 *  tools/rop-audit/rop4-primitives-cpu.py - unicorn running pack 4's own
 *  SDKGraphics::init / setBlendingTable and each fill on a 400x240 RGB565
 *  framebuffer seeded with a xorshift32 stream. src/render/rop4/prim565.js
 *  must reproduce every resulting framebuffer byte for byte (sha256 of the 565
 *  words), the 18x1024 blend table, and MC_grpGetPixelFromRGB.
 *
 *  Also pinned: the CENSUS that decides which primitives are live (the rest -
 *  round rects, outlines, arcs, triangles, line wrappers - have no caller in
 *  the shipped binary, so porting them would be inventing behaviour).
 */

const ROOM = P;

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const ELF = fs.readFileSync(BIN);
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-primitives', 'native-vectors.json'), 'utf8'));
const u32 = (va) => ELF.readUInt32LE(va); // text segment: file offset == vaddr
const W = 400; const H = 240;

function seedWords(seed) {
  let s = (seed >>> 0) || 1;
  const out = new Uint16Array(W * H);
  for (let i = 0; i < W * H; i += 1) {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    out[i] = s >>> 16;
  }
  return out;
}
const sha = (words) => crypto.createHash('sha256').update(Buffer.from(words.buffer, words.byteOffset, words.byteLength)).digest('hex');

test('pack-4 vectors come from the shipped binary', () => {
  assert.equal(V.guestSha256, crypto.createHash('sha256').update(ELF).digest('hex'));
  assert.deepEqual(V.framebuffer.width, W);
  assert.deepEqual(V.framebuffer.height, H);
  assert.ok(V.cases.length >= 375);
});

test('native instruction words behind the clauses (symbol + address)', () => {
  // SDKGraphics::fillRect(x,y,w,h,argb) @0x68080: alpha = argb >> 24
  assert.equal(u32(0x68094), 0xe1b00c2c, 'lsrs r0, ip, #0x18 @0x68094');
  assert.equal(u32(0x680a0), 0x0a00004b, 'beq (alpha 0 -> return) @0x680a0');
  assert.equal(u32(0x680b0), 0xe35000ff, 'cmp r0, #0xff @0x680b0');
  assert.equal(u32(0x680cc), 0x0a000042, 'beq (alpha 0xff -> opaque MC_grpFillRect arm) @0x680cc');
  assert.equal(u32(0x681ec), 0xeb01ba61, 'bl MC_grpGetPixelFromRGB @0x681ec (opaque arm packs to 565)');
  // inner loop: ((inv*(g6<<2)) + a*G8) >> 5 & 0x7e0, R/B >> 11
  assert.equal(u32(0x68184), 0xe02a7a90, 'mla sl, r0, sl, r7 (green) @0x68184');
  assert.equal(u32(0x6819c), 0xe20aae7e, 'and sl, sl, #0x7e0 @0x6819c');
  assert.equal(u32(0x681a0), 0xe2011b3e, 'and r1, r1, #0xf800 @0x681a0');
  assert.equal(u32(0x681ac), 0xe1814da4, 'orr r4, r1, r4, lsr #27 (blue >> 11) @0x681ac');
  // GrpMgr::DrawFillRectBlendingAlphaRGB @0x9c970
  assert.equal(u32(0x9c984), 0xe1b00c27, 'lsrs r0, r7, #0x18 (alpha byte) @0x9c984');
  assert.equal(u32(0x9c998), 0x0a00007d, 'beq (alpha 0 -> return) @0x9c998');
  assert.equal(u32(0x9cb08), 0xe35b001e, 'cmp fp, #0x1e @0x9cb08');
  assert.equal(u32(0x9cb0c), 0x8a00000e, 'bhi (a5 > 30 -> no lerp) @0x9cb0c');
  assert.equal(u32(0x9cb00), 0xe1a00080, 'lsl r0, r0, #1 (green table value * 2) @0x9cb00');
});

function fbOf(seed) {
  const data = seedWords(seed);
  return { fb: P.rop4ArrayFb565(W, H, data), data };
}

const FN = {
  'SDKGraphics::fillRect(int, int, int, int, int)': (fb, a, c) => P.rop4FillRectAlpha(fb, a[0], a[1], a[2], a[3], a[4] >>> 0, c.translate ?? [0, 0]),
  'GrpMgr::DrawFillRectAlphaRGB(SDKGraphics*, int, int, int, int, int)': (fb, a) => P.rop4FillRectAlpha(fb, a[0], a[1], a[2], a[3], a[4] >>> 0),
  'GrpMgr::DrawFillRect(SDKGraphics*, int, int, int, int)': (fb, a, c) => P.rop4FillRect(fb, a[0], a[1], a[2], a[3], c.color),
  'GrpMgr::DrawFillRectBlendingAlphaRGB(SDKGraphics*, int, int, int, int, unsigned char, int)': (fb, a) => P.rop4FillRectBlendingAlpha(fb, a[0], a[1], a[2], a[3], a[4], a[5] >>> 0),
};

test('every fill case reproduces the native framebuffer', () => {
  let n = 0;
  const bad = [];
  for (const c of V.cases) {
    const f = FN[c.fn];
    assert.ok(f, `unmapped native routine ${c.fn}`);
    const { fb, data } = fbOf(c.seed);
    const before = Uint16Array.from(data);
    f(fb, c.args, c);
    let changed = 0;
    for (let i = 0; i < data.length; i += 1) if (data[i] !== before[i]) changed += 1;
    if (sha(data) !== c.sha256 || changed !== c.changed) bad.push({ fn: c.fn, args: c.args, extra: { translate: c.translate, clip: c.clip }, changed, native: c.changed });
    n += 1;
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length}/${n} cases differ`);
  assert.equal(n, V.cases.length);
});

test('the room-draw copy (src/render/rop4/prim565.js) matches the same native vectors', () => {
  const bad = [];
  for (const c of V.cases) {
    if (c.translate || c.clip) continue; // the room copy documents translate = 0 / full clip
    const data = seedWords(c.seed);
    const fb = { w: W, h: H, px: data };
    const a = c.args;
    if (c.fn.startsWith('SDKGraphics::fillRect(int, int, int, int, int)') || c.fn.startsWith('GrpMgr::DrawFillRectAlphaRGB')) ROOM.fillRectAlpha4(fb, a[0], a[1], a[2], a[3], a[4] >>> 0);
    else if (c.fn.startsWith('GrpMgr::DrawFillRect(')) ROOM.fillRectColor4(fb, a[0], a[1], a[2], a[3], c.color);
    else ROOM.fillRectBlend4(fb, a[0], a[1], a[2], a[3], a[4], a[5] >>> 0);
    if (sha(data) !== c.sha256) bad.push({ fn: c.fn, args: c.args });
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} room-copy cases differ from native`);
});

test('clip rectangle never constrains these leaves (screen bounds only)', () => {
  const clipped = V.cases.filter((c) => c.clip);
  assert.ok(clipped.length >= 2);
  for (const c of clipped) assert.ok(c.bbox, 'drew outside the clip rect, as native');
});

test('blend table equals SDKGraphics::setBlendingTable @0x63140 (pack-3 table, mode 5 over 31-s)', () => {
  const T = Buffer.from(V.blendTable, 'hex');
  assert.equal(T.length, 18 * 1024);
  for (let m = 0; m < 18; m += 1) {
    for (let s = 0; s < 32; s += 1) {
      for (let d = 0; d < 32; d += 1) {
        assert.equal(P.rop4BlendTableValue(m, s, d) & 0xff, T[m * 1024 + s * 32 + d], `mode ${m} s ${s} d ${d}`);
      }
    }
  }
});

test('MC_grpGetPixelFromRGB @0xd6b78 (depth 16) = 565 pack', () => {
  assert.ok(V.pack565.length > 100);
  for (const [rgb, word] of V.pack565) assert.equal(P.rop4Pack565(rgb), word, `0x${rgb.toString(16)}`);
});

// ---- census: which primitives are live (callers of each routine in .text) ----
function callers(target) {
  const out = [];
  const lo = 0x366f0; const hi = lo + 0xad204;
  for (let a = lo; a < hi; a += 4) {
    const w = u32(a);
    const cond = w >>> 28;
    const kind = (w >>> 24) & 0xf;
    if ((kind === 0xb || kind === 0xa) && cond !== 0xf) {
      let imm = (w & 0xffffff) << 2;
      if (imm & 0x2000000) imm -= 0x4000000;
      if (((a + 8 + imm) >>> 0) === target) out.push(a);
    }
  }
  return out;
}

test('census: live primitives have callers, the rest of the Graphics zoo has none', () => {
  const LIVE = { 0x9dc1c: 46, 0x9af3c: 18, 0x9c970: 19 };
  for (const [addr, n] of Object.entries(LIVE)) assert.equal(callers(Number(addr)).length, n, `callers of @0x${Number(addr).toString(16)}`);
  const DEAD = {
    0x9e2e0: 'GrpMgr::DrawRectAlphaRGB', 0x9e2e4: 'GrpMgr::DrawRect', 0x9cb9c: 'GrpMgr::DrawRectBlendingAlphaRGB',
    0x9dc18: 'GrpMgr::DrawRoundRect', 0x9db14: 'GrpMgr::DrawRoundFillRectRGB', 0x9db98: 'GrpMgr::DrawRoundRectRGB',
    0x9db94: 'GrpMgr::DrawRoundFillRect', 0x9db08: 'GrpMgr::DrawFillArc', 0x9da88: 'GrpMgr::DrawFillArcRGB',
    0x9db0c: 'GrpMgr::DrawArcAlphaRGB', 0x9db10: 'GrpMgr::DrawArc', 0x9da84: 'GrpMgr::DrawFillTriangle',
    0x9da80: 'GrpMgr::DrawFillTriangleAlphaRGB', 0x9e2e8: 'GrpMgr::DrawLineAlphaRGB', 0x9e2ec: 'GrpMgr::DrawLine',
  };
  for (const [addr, name] of Object.entries(DEAD)) assert.equal(callers(Number(addr)).length, 0, `${name} @0x${Number(addr).toString(16)} must stay dead`);
});

test('behaviour spot checks (the clauses, in plain numbers)', () => {
  const { fb, data } = fbOf(1);
  const keep = Uint16Array.from(data);
  assert.equal(P.rop4FillRectAlpha(fb, 10, 10, 20, 20, 0x00ff0000), 'none', 'alpha 0 draws nothing');
  assert.deepEqual([...data], [...keep]);
  P.rop4FillRectAlpha(fb, 10, 10, 2, 1, 0xffff0000);
  assert.equal(data[10 * W + 10], 0xf800, 'alpha 0xff is an opaque 565 pack');
  assert.equal(P.rop4FillRectBlendingAlpha(fb, 10, 10, 20, 20, 3, 0x0000ff00), 'none', 'blend alpha byte 0 draws nothing');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-qte.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    setActiveRoP4PatchPolicy(STRICT_ORIGINAL_ROP4_POLICY);
    await __suiteDescribe("rop4-parity-qte", async () => {
      const loadSeqs = __imp_8_loadSeqs;
      const crc = __imp_9_crc;
      const nodePath = path;
// Pack-4 QTE parity: every scenario of tests/fixtures/rop4-parity-qte/vectors.json was recorded by running the shipped
// QTE routines (libroomofprey4.arm32: QTE::QTE @0xc5788, QTE::init @0xc55cc, QTE::Touch_Proc @0xc5154, QTE::keyPressed
// @0xc5068, QTE::proc @0xc5560 -> incFrm @0xc5238, QTE::draw @0xc4a7c, getProcEvtNum @0xc49d0) under Unicorn
// (tools/rop-audit/rop4-qte-cpu.py); the port (src/game/rop4/qte4.js) replays the same per-frame inputs and must reproduce
// the object bytes, the leaf calls (sprite draws, UM_Rand arguments, TimerPause), the proc return and the verdict event.

const vec = loadQteVectors();
const seqs = loadSeqs();
const only = process.env.ROP4_QTE_IDX === undefined ? null : Number(process.env.ROP4_QTE_IDX);
const KINDS = ['tap', 'mash', 'hold', 'timing', 'tap+shake', 'mash+shake', 'hold+shake', 'timing+shake'];
const logHash = (log) => crc(Buffer.from(JSON.stringify(log)));

function replay(sc) {
  const log = [];
  const env = makeQteEnv(sc, seqs, log);
  const g = makeQteGfx();
  const q = new Qte4(env, ...sc.cam);
  log.length = 0;
  q.init(sc.a, sc.b, sc.kind, sc.x, sc.da, sc.db);
  const out = [];
  let steps = 0;
  const take = (ret = null, ev = null) => {
    const snap = qteSnapshot(q);
    const rec = [crc(snap), logHash(log), log.length, ret, ev];
    out.push({ rec, snap, log: log.slice() });
    log.length = 0;
  };
  q.draw(g);
  take();
  for (const st of sc.steps) {
    for (const pk of sc.pokes) if (pk.at === steps) q.m.copy(pk.off, Buffer.from(pk.hex, 'hex'));
    steps += 1;
    env.gameData.w8(0x18b8, st.gd);
    env.touchInitAll();
    if (st.key !== null && st.key !== undefined) q.keyPressed(st.key);
    if (st.touch) env.setTouch(st.touch);
    q.touchProc();
    const ret = ((q.proc() & 0xff) << 24) >> 24;
    if (ret !== -1) { take(ret, q.getProcEvtNum()); break; }
    q.draw(g);
    take(ret, null);
  }
  return out;
}

for (const [i, sc] of vec.scenarios.entries()) {
  if (only !== null && only !== i) continue;
  const label = `${sc.kind >= 0 && sc.kind <= 7 ? KINDS[sc.kind] : `odd kind ${sc.kind}`} / ${sc.strategy} scenario #${i}`;
  test(`pack 4 QTE ${label}: ${sc.frames.length} frames match the native object`, () => {
    const got = replay(sc);
    assert.equal(got.length, sc.frames.length, `frame count (verdict at frame ${sc.frames.length - 1} natively)`);
    for (let f = 0; f < sc.frames.length; f += 1) {
      assert.deepEqual(got[f].rec, sc.frames[f], `frame ${f}: [objectCrc, logCrc, logLen, procRet, evt]`);
    }
  });
}

test('pack 4 QTE: the scenario set exercises every kind and both verdicts', () => {
  const seen = new Map();
  for (const sc of vec.scenarios) {
    const last = sc.frames[sc.frames.length - 1];
    if (last[3] === null) continue;
    const k = `${sc.kind}:${last[3]}`;
    seen.set(k, (seen.get(k) ?? 0) + 1);
  }
  for (let kind = 0; kind <= 7; kind += 1) {
    assert.ok(seen.has(`${kind}:1`), `kind ${kind} wins in the vectors`);
    assert.ok(seen.has(`${kind}:0`), `kind ${kind} loses in the vectors`);
  }
});

test('QTE helpers: UM_getKeyValue @0xd28cc and Touch_IsInRegion @0x97e24', () => {
  assert.equal(umGetKeyValue(0), 0);
  assert.equal(umGetKeyValue(1), 0);
  assert.equal(umGetKeyValue(2), 1);
  assert.equal(umGetKeyValue(0x80), 7);
  assert.equal(umGetKeyValue(0x10000), 16);
  assert.equal(umGetKeyValue(-5), 0);
  assert.equal(touchIsInRegion(0, 0, 0, 0, 360, 240), true);
  assert.equal(touchIsInRegion(360, 240, 0, 0, 360, 240), true);
  assert.equal(touchIsInRegion(361, 240, 0, 0, 360, 240), false);
  assert.equal(touchIsInRegion(-1, 5, 0, 0, 360, 240), false);
  void createUmRand;
});

// ---- the key masks QTE::keyPressed receives: SDKCanvas::translateCode @0x61824 (table @0xe4bb4, index = wipi code + 16) ----

test('QTE keys: the browser key masks of the host are the entries of the shipped translateCode table (arrows UP 1 / DOWN 2 / LEFT 4 / RIGHT 8)', () => {
  const bin = readFileSync(nodePath.join(nodePath.dirname(fileURLToPath(__TESTS_URL)), '..', '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
  const entry = (code) => bin.readUInt32LE(0xe4bb4 + 4 * (code + 16));
  assert.equal(bin.readUInt32LE(0x61858), 0xe59f2010, 'translateCode: ldr r2,[pc,#0x10] (the table base literal)');
  assert.equal(entry(-1), QTE_KEYS.up, 'DPAD_UP -> -1 (MainActivity.toWipiKey) -> 0x1');
  assert.equal(entry(-2), QTE_KEYS.down);
  assert.equal(entry(-3), QTE_KEYS.left);
  assert.equal(entry(-4), QTE_KEYS.right);
  assert.equal(entry(-5), QTE_KEYS.ok);
  assert.equal(entry(35), QTE_KEYS.pound);
  assert.equal(entry(42), QTE_KEYS.star);
  for (let d = 0; d <= 9; d += 1) assert.equal(entry(48 + d), QTE_KEYS.digit(d), `digit ${d}`);
  // isPressRightKey @0xc49ec: the required key 10..13 answers the masks 8 / 2 / 4 / 1
  const q = new Qte4({ rand: () => 0, frameRect: () => ({ x: 0, y: 0, w: 1, h: 1 }), gameData: { u8: () => 0 } }, 0, 0, 1, 1);
  q.m.w8(0x72, 0);
  for (const [req, mask] of [[10, QTE_KEYS.right], [11, QTE_KEYS.down], [12, QTE_KEYS.left], [13, QTE_KEYS.up]]) {
    q.m.w8(0x5a, req);
    assert.equal(q.isPressRightKey(mask), 1, `required ${req} <- mask 0x${mask.toString(16)}`);
  }
});
    });
  } finally {
    setActiveRoP4PatchPolicy(null);
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-resources.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-resources", async () => {
      const change255Alpha4 = __imp_10_change255Alpha4;
/** RoP4 resource / content exactness vs the NATIVE library run under Unicorn.
 *
 * Vectors: tools/rop-audit/rop4-resources-cpu.py -> tests/fixtures/rop4-parity-resources/*-native.json
 * (the native loaders run over the real VFS of roomofprey4_64bit_v6.apk; the port is
 * never consulted when they are produced). Every test below compares a SERVED byte / a
 * port decoder to those vectors and pins the native instruction words (symbol + address)
 * the claim rests on.
 *
 * Classes: (7) VFS census + the native resource table, (1) every GBM child (gbm2native +
 * native drawRegion pixels, key rule), (2) sprite definitions (SP_LoadSprite), (3) script
 * banks / catalogs / UI string bank, (6) A-band map files + bank framing, (5) audio
 * namespace, plus the additive `public/assets4/rest/` staging that completes the served
 * resource set.
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const A4 = path.join(ROOT, 'public', 'assets4');
const FX = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-resources');
const REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const fx = (n) => JSON.parse(fs.readFileSync(path.join(FX, n), 'utf8'));
const sha = (b) => createHash('sha256').update(b).digest('hex');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

const MANIFEST = readJson(path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json'));
const BY_NAME = new Map(MANIFEST.records.filter((r) => r.name).map((r) => [r.name, r]));
const RECFILES = new Map(fs.readdirSync(REC).map((f) => [Number(f.slice(0, 4)), f]));
function raw(rid) {
  const rec = BY_NAME.get(`df${rid}_0`);
  const b = new Uint8Array(fs.readFileSync(path.join(REC, RECFILES.get(rec.index))));
  assert.equal(sha(b), rec.sha256, `df${rid}_0 dump == manifest sha`);
  return b;
}

/* ------------------------------------------------------------------ native words */
const word = (addr) => BIN.readUInt32LE(addr);
const WORDS = [
  // SDKImage::LoadSDKImage @0x6f34c: GBM images are transparent=1 with the 0xF81F key
  [0x6f3a4, 0xe3a01001], // mov r1,#1
  [0x6f3a8, 0xe3a03b3e], // mov r3,#0xf800
  [0x6f3ac, 0xe5c41030], // strb r1,[r4,#0x30] (isTransparent)
  [0x6f3b0, 0xe283301f], // add r3,r3,#0x1f  -> 0xF81F
  [0x6f3c0, 0xe584302c], // str r3,[r4,#0x2c] (key)
  // SDKImpl::gbm2native @0x719a8: ONLY the first 0xF81F palette word is rewritten with the key
  [0x71ab8, 0xe1d530b0], // ldrh r3,[r5]
  [0x71ac4, 0xe153000e], // cmp r3,lr (0xF81F)
  [0x71bd8, 0xe1d330b0], // ldrh r3,[r3] (caller key)
  [0x71bdc, 0xe1cc30b0], // strh r3,[ip] (first match only)
  [0x719ec, 0xe1a03220], // lsr r3,r0,#4 (type A flag)
  [0x719f4, 0xe200000f], // and r0,r0,#0xf (type A bpp)
  [0x71bf0, 0xe1a03320], // lsr r3,r0,#6 (type B flag)
  [0x71bf8, 0xe200003f], // and r0,r0,#0x3f (type B bpp)
  // SDKGraphics::drawRegion @0x682a4: the palette WORD of every pixel is compared with the key
  [0x69148, 0xe19270bc], // ldrh r7,[r2,ip]   (4bpp palette lookup)
  [0x69150, 0xe1570008], // cmp r7,r8         (key)
  [0x69154, 0x0a000036], // beq skip
  [0x697c4, 0xe19e20b2], // ldrh r2,[lr,r2]   (8bpp palette lookup)
  [0x697c8, 0xe1520008], // cmp r2,r8         (key)
  [0x697cc, 0x0afffff0], // beq skip
  [0x685d0, 0xe1530008], // cmp r3,r8         (16bpp direct)
  [0x685d4, 0x0afffff4], // beq skip
  // SpriteMgr::SP_LoadSprite @0xcaad0 (SP_LoadSpriteRes helper)
  [0xcaaec, 0xe20330f0], // and r3,r3,#0xf0
  [0xcaaf0, 0xe35300f0], // cmp r3,#0xf0 -> hi flag [slot+0x18]
  [0xcab04, 0xe203300f], // and r3,r3,#0xf
  [0xcab08, 0xe353000f], // cmp r3,#0xf  -> lo flag [slot+0x2c]
  [0xcab20, 0xe1a06c4a], // asr r6,sl,#0x18 (relImgCount is signed)
  [0xcad88, 0xe19420d6], // ldrsb r2,[r4,r6] (frame first byte)
  [0xcad94, 0xe3520000], // cmp r2,#0
  [0xcad98, 0xb286600b], // addlt r6,r6,#0xb (11-byte frame)
  [0xcad9c, 0xa2866006], // addge r6,r6,#6
  [0xcadac, 0xe5d53018], // ldrb r3,[r5,#0x18] (hi flag)
  [0xcadc8, 0xe1a01006], // mov r1,r6  -> UM_ByteToInt16 trailer word
  [0xcae58, 0xe1510843], // cmp r1,r3,asr #16 (0x7fff?)
  [0xcae5c, 0x0affffd5], // beq next sequence
  // SpriteMgr accessors
  [0xc996c, 0xe1d100d8], // SP_GetActionCnt: ldrsb r0,[r1,#8]
  [0xc9954, 0xe7d20003], // SP_GetMaxFrame: ldrb r0,[r2,r3]
  [0xc9958, 0xe2400001], // sub r0,r0,#1
  [0xc9974, 0xe591301c], // SP_GetColX: ldr r3,[r1,#0x1c]
  [0xc9994, 0xe5913020], // SP_GetColY: ldr r3,[r1,#0x20]
  [0xc99b4, 0xe5913024], // SP_GetColW: ldr r3,[r1,#0x24]
  [0xc99d4, 0xe5913028], // SP_GetColH: ldr r3,[r1,#0x28]
  [0xcae4c, 0x018130b0], // strheq r3,[r1,r0]: trailer v stored for q == 0 (last sub wins)
  [0x61500, 0xe3a01000], // IMem_Allocate: mov r1,#0 -> memset(.,0,n)
  // SP_GetCharSprIdx @0xc978c / SP_GetCharGbmIdx @0xc97d8
  [0xc9794, 0xe3520008], // cmp r2,#8 (c & 0xff)
  [0xc97a8, 0xe3a00e69], // mov r0,#0x690
  [0xc97b8, 0xe2800006], // add r0,r0,#6  -> 1686 (set A)
  [0xc97bc, 0xe1d331d6], // ldrsb r3,[r3,#0x16]
  [0xc97c0, 0xe3530001], // cmp r3,#1
  [0xc97e0, 0xe3510008], // cmp r1,#8 (character)
  [0xc981c, 0xe3510003], // cmp r1,#3 (variant & 0xff)
  // MIDAS name hash @0xdebcc (djb2 seed 5381, *33)
  [0xdebd4, 0x03a00c15],
  [0xdebd8, 0x02800005],
  [0xdebe8, 0xe0832280],
  // Objects setters @0xbb090/@0xbb184
  [0xbb090, 0xe1c11fc1], // bic r1,r1,r1,asr #31 (X clamp >= 0)
  [0xbb184, 0xe3510001], // cmp r1,#1 (zone W clamp >= 1)
  // CSVData::Set_Room @0x4e794 allocates 12-byte rows (mov r3,#0xc); Set_Goal @0x4e6bc 8-byte rows (lsl r0,r0,#3)
  [0x4e7b0, 0xe3a0300c],
  [0x4e6e0, 0xe1a00180],
  // CSVData::LoadCsvData @0x4f8bc
  [0x4f8dc, 0xe2810e62], // add r0,r1,#0x620
  [0x4f8e0, 0xe280000e], // add r0,r0,#0xe  -> asset 1582+i
  [0x4f8f8, 0xe354000c], // cmp r4,#0xc
  // SoundMgr::IsBGSound @0xc90e0 / IsEffSound @0xc90fc / IsMenuSound @0xc9118
  [0xc90e0, 0xe2411e63], // sub r1,r1,#0x630
  [0xc90e4, 0xe241100c], // sub r1,r1,#0xc  -> id - 1596
  [0xc90ec, 0xe3510815], // cmp r1,#0x150000 -> <= 21
  [0xc90fc, 0xe2411e65], // sub r1,r1,#0x650
  [0xc9100, 0xe2411002], // sub r1,r1,#2    -> id - 1618
  [0xc9108, 0xe3510501], // cmp r1,#0x400000 -> <= 64
  [0xc9118, 0xe3a00e69], // mov r0,#0x690
  // SoundMgr::SM_LoadEffectSound @0xc923c: 65 clips (r6 += 4 until 0x104) starting at 0x650+2 = 1618, volume 0x64
  [0xc9268, 0xe3a07e65], // mov r7,#0x650
  [0xc9278, 0xe2877002], // add r7,r7,#2
  [0xc92d8, 0xe3a01064], // mov r1,#0x64 (MC_mdaClipSetVolume)
  [0xc92e8, 0xe3560f41], // cmp r6,#0x104
  // EventMgr::onInitScene @0x7ddbc returns 4 (scene map record)
  [0x7ddbc, 0xe3a00004],
  // EFont::LoadFont @0x7dbc4: UM_LoadRes(0x690+3), UM_LoadRes(0x690+4); MXFont::load @0x61210: resid 0x690+5
  [0x7dbec, 0xe3a08e69], // mov r8,#0x690
  [0x7dbf8, 0xe2880003], // add r0,r8,#3 -> 1683
  [0x7dc04, 0xe2880004], // add r0,r8,#4 -> 1684
  [0x612ec, 0xe3a01e69], // mov r1,#0x690
  [0x612f0, 0xe2811005], // add r1,r1,#5 -> 1685
  // GameImpl::dynamic_ctor @0x98b50: UM_InitMultiText(1) (Korean), UM_LoadMultiTextChunk(2)
  [0x98b70, 0xe3a00001],
  [0x98b78, 0xe3a00002],
];
test('rop4 resources: the pinned native instruction words are present in libroomofprey4.arm32', () => {
  for (const [addr, w] of WORDS) assert.equal(word(addr), w, `0x${addr.toString(16)}`);
});

/* ------------------------------------------------------------------ (7) census */
test('rop4 resources: native VFS lookup + name hash agree with the manifest for all 2,205 named records', () => {
  const c = fx('census-native.json');
  const pub = readJson(path.join(A4, 'manifest.json'));
  assert.equal(c.records, 2206);
  assert.equal(pub.records.length, 2206);
  const pubByName = new Map(pub.records.filter((r) => r.name).map((r) => [r.name, r]));
  assert.equal(c.lookup.length, 2205);
  for (const [name, index, ret, offset] of c.lookup) {
    const r = pubByName.get(name);
    assert.ok(r, name);
    assert.equal(r.index, index, `${name} index`);
    assert.equal(ret, r.size, `${name}: getAssetSizeFromVFS size`);
    assert.equal(offset, r.payloadOffset, `${name}: getAssetSizeFromVFS payload offset`);
  }
  for (const [name, h] of c.hash) {
    assert.equal(h.toString(16).padStart(8, '0'), pubByName.get(name).hash, `${name}: native MIDAS hash`);
  }
  // Every staged record row is the APK VFS record (size + sha256 + header offset chain).
  let end = 0;
  for (const r of pub.records) {
    assert.equal(r.headerOffset, end);
    assert.equal(r.payloadOffset, end + 8);
    end = r.payloadOffset + r.size;
  }
  assert.equal(end, pub.source.vfsSize);
  assert.equal(c.vfsSha256, pub.source.vfsSha256);
  const names = new Set(pub.records.map((r) => r.name));
  assert.equal(pub.records.filter((r) => !r.name).length, 1, 'one record is not reachable by name');
  assert.equal(names.size, 2206);
});

test('rop4 resources: every manifest record (hash, size, header offset, sha256) is the APK VFS record (2,206/2,206)', () => {
  const v = fx('vfs-native.json');
  const pub = readJson(path.join(A4, 'manifest.json'));
  assert.equal(v.records.length, 2206);
  assert.equal(v.vfsSha256, pub.source.vfsSha256);
  assert.equal(v.vfsSize, pub.source.vfsSize);
  for (const [i, off, hash, size, shaHex] of v.records) {
    const r = pub.records[i];
    assert.deepEqual([r.index, r.headerOffset, r.hash, r.size, r.sha256], [i, off, hash, size, shaHex], `record ${i} ${r.name}`);
  }
});

test('rop4 resources: native /index resource table maps resid i -> df<i>_0, offset 0, length = record size (2,201 ids)', () => {
  const c = fx('census-native.json');
  assert.equal(c.resourceCount, 2201);
  assert.equal(c.resourceTable.length, 2201);
  for (let rid = 0; rid < 2201; rid += 1) {
    const [file, off, len] = c.resourceTable[rid];
    assert.equal(file, rid);
    assert.equal(off, 0);
    assert.equal(len, BY_NAME.get(`df${rid}_0`).size, `df${rid}_0 length`);
  }
  for (const row of c.resourceTableTail) assert.deepEqual(row.slice(1), [0, 0, 0], `resid ${row[0]} is not a resource`);
});

/* ------------------------------------------------------------------ (1) images */
function stagedDoc(name) {
  const a = path.join(A4, 'images', `${name}.json`);
  if (fs.existsSync(a)) return readJson(a);
  return readJson(path.join(A4, 'rest', 'images', `${name}.json`));
}
const b64 = (s) => new Uint8Array(Buffer.from(s, 'base64'));

test('rop4 resources: all 2,881 GBM children - served fields + palette + pixels == gbm2native output; drawRegion pixels == port expansion', () => {
  const v = fx('images-native.json');
  assert.equal(v.children.length, 2881);
  const docs = new Map();
  let multi = 0;
  const SENT = v.sentinel;
  for (const k of v.children) {
    const name = `df${k.rid}_0`;
    if (!docs.has(name)) docs.set(name, stagedDoc(name));
    const doc = docs.get(name);
    const c = doc.children[k.i];
    assert.ok(c, `${name}#${k.i}`);
    assert.deepEqual(
      [c.w, c.h, c.bpp, c.flag, c.paletteCount, c.stride],
      [k.w, k.h, k.bpp, k.flag, k.pc, k.stride],
      `${name}#${k.i} header`,
    );
    const pal = Buffer.alloc(2 * c.palette.length);
    c.palette.forEach((p, j) => pal.writeUInt16LE(p, 2 * j));
    assert.equal(sha(pal), k.palSha, `${name}#${k.i} palette`);
    assert.equal(sha(b64(c.pixelsB64)), k.pixSha, `${name}#${k.i} pixels`);
    // key semantics natively: transparent = palette word == 0xF81F, for EVERY entry
    assert.equal(k.key, 0xf81f);
    assert.equal(k.transp, 1);
    assert.equal(c.palette.filter((p) => p === 0xf81f).length, k.keyEntries, `${name}#${k.i} key entries`);
    if (k.keyEntries > 1) multi += 1;
    // the port's expansion, re-encoded as the native RGB565 surface with the sentinel
    const rgba = expandStagedChild(c);
    const out = Buffer.alloc(2 * c.w * c.h);
    for (let p = 0, o = 0; p < c.w * c.h; p += 1, o += 2) {
      const a = rgba[4 * p + 3];
      const px = a === 0 ? SENT : ((rgba[4 * p] >> 3) << 11) | ((rgba[4 * p + 1] >> 2) << 5) | (rgba[4 * p + 2] >> 3);
      out.writeUInt16LE(px, o);
    }
    assert.equal(sha(out), k.drawSha, `${name}#${k.i}: expandStagedChild == native drawRegion surface`);
  }
  assert.equal(multi, 16, '16 children hold several 0xF81F palette entries (2..209)');
  assert.equal(docs.size, 910);
});

test('rop4 resources: image-codec decodeChildToRgba keys every 0xF81F palette entry (the old first-index rule under-keyed)', () => {
  const v = fx('images-native.json');
  let checked = 0;
  const underKeyed = [];
  for (const k of v.children.filter((x) => x.keyEntries > 1)) {
    const name = `df${k.rid}_0`;
    const b = raw(k.rid);
    // locate the child bytes (container walk) and decode through the committed codec
    let kid = b;
    if (k.cls === 'c') {
      let pos = 4;
      for (let i = 0; i <= k.i; i += 1) {
        const len = Buffer.from(b).readUInt32LE(pos);
        if (i === k.i) kid = b.slice(pos + 4, pos + 4 + len);
        pos += 4 + len;
      }
    }
    const child = parseGbmChild(kid);
    const flags = paletteKeyFlags(child.palette);
    assert.equal(flags.reduce((n, f) => n + f, 0), k.keyEntries, name);
    const rgba = decodeChildToRgba(child);
    let alpha0 = 0;
    for (let p = 3; p < rgba.length; p += 4) if (rgba[p] === 0) alpha0 += 1;
    assert.equal(alpha0, k.transparentPx, `${name}#${k.i}: transparent pixel count == native drawRegion`);
    // the superseded rule (only the FIRST 0xF81F index transparent) draws opaque magenta on these four
    let firstOnly = 0;
    for (let y = 0; y < child.h; y += 1) {
      for (let x = 0; x < child.w; x += 1) {
        const idx = child.bpp === 8 ? child.pixelBytes[y * child.stride + x]
          : ((child.pixelBytes[y * child.stride + (x >> 1)] >> ((x & 1) === 0 ? 4 : 0)) & 15);
        if (idx === child.transparentIndex) firstOnly += 1;
      }
    }
    if (firstOnly !== k.transparentPx) underKeyed.push(`${name}#${k.i}`);
    checked += 1;
  }
  assert.equal(checked, 16);
  assert.deepEqual(underKeyed, ['df713_0#2', 'df1352_0#3', 'df1353_0#3', 'df1862_0#0'], 'the first-index rule was wrong on exactly these children (3 / 521 / 521 / 5 magenta pixels)');
});

test('rop4 resources: native key rewrite - a non-default caller key rewrites only the FIRST 0xF81F word', () => {
  const pal = [5, 0xf81f, 7, 0xf81f];
  assert.deepEqual([...paletteKeyFlags(pal)], [0, 1, 0, 1], 'default key 0xF81F: no rewrite, every entry keyed');
  // gbm2native @0x71bd8: ip = first 0xF81F slot; [ip] := key. drawRegion then compares the word with the key.
  assert.deepEqual([...paletteKeyFlags(pal, 0x1234)], [0, 1, 0, 0], 'key 0x1234: the first slot becomes the key, the second stays magenta and opaque');
  assert.deepEqual([...paletteKeyFlags([0x1234, 0xf81f], 0x1234)], [1, 1]);
});

test('rop4 resources: image files staged by other jobs (assets4/ui/images) are native gbm2native output too', () => {
  const dir = path.join(A4, 'ui', 'images');
  if (!fs.existsSync(dir)) return; // the UI staging is optional; nothing is served there to compare
  const v = fx('images-native.json');
  const byRid = new Map();
  for (const k of v.children) {
    if (!byRid.has(k.rid)) byRid.set(k.rid, []);
    byRid.get(k.rid)[k.i] = k;
  }
  for (const f of fs.readdirSync(dir).filter((n) => /^df\d+_0\.json$/.test(n))) {
    const doc = readJson(path.join(dir, f));
    const rid = Number(f.slice(2, -7));
    const nat = byRid.get(rid);
    assert.ok(nat, `${f} is a native image record`);
    assert.equal(doc.children.length, nat.length, `${f} child count`);
    doc.children.forEach((c, i) => {
      const pal = Buffer.alloc(2 * c.palette.length);
      c.palette.forEach((p, j) => pal.writeUInt16LE(p, 2 * j));
      assert.equal(sha(pal), nat[i].palSha, `${f}#${i} palette`);
      assert.equal(sha(b64(c.pixelsB64)), nat[i].pixSha, `${f}#${i} pixels`);
      assert.deepEqual([c.w, c.h, c.bpp, c.stride], [nat[i].w, nat[i].h, nat[i].bpp, nat[i].stride]);
    });
  }
});

test('rop4 resources: assets4/ui/sprites.json + uidata.json carry the VFS record bytes (sha) and the native definition walk', () => {
  const dir = path.join(A4, 'ui');
  if (!fs.existsSync(path.join(dir, 'sprites.json'))) return;
  const v = fx('defs-native.json');
  const nat = new Map(v.defs.map((d) => [d.rid, d]));
  const ui = readJson(path.join(dir, 'sprites.json'));
  for (const [id, payload] of Object.entries(ui.defs)) {
    const bytes = b64(typeof payload === 'string' ? payload : payload.payloadB64);
    const n = nat.get(Number(id));
    assert.ok(n, `df${id}_0 is a native sprite definition`);
    assert.equal(sha(bytes), n.sha256, `df${id}_0 bytes`);
    assert.equal(parseRoP4SpriteDef(bytes).consumed, n.consumed);
  }
  if (fs.existsSync(path.join(dir, 'uidata.json'))) {
    const u = readJson(path.join(dir, 'uidata.json'));
    assert.equal(sha(b64(u.payloadB64)), BY_NAME.get('df1882_0').sha256, 'UIData blob == df1882_0');
  }
});

/* ------------------------------------------------------------------ (2) sprite definitions */
function defBytes(rid) {
  const a = path.join(A4, 'defs', `df${rid}_0.json`);
  const p = fs.existsSync(a) ? a : path.join(A4, 'rest', 'defs', `df${rid}_0.json`);
  const d = readJson(p);
  assert.equal(d.format, 'roomofprey4-spritedef-asset-v1');
  const bytes = b64(d.payloadB64);
  assert.equal(sha(bytes), d.record.sha256, `df${rid}_0 payload sha`);
  assert.equal(d.record.sha256, BY_NAME.get(`df${rid}_0`).sha256);
  return bytes;
}

test('rop4 resources: parseRoP4SpriteDef == SP_LoadSprite on all 688 definitions (consumed, flags, tables, offsets, trailers)', () => {
  const v = fx('defs-native.json');
  assert.equal(v.defs.length, 688);
  let hiFlag = 0;
  for (const d of v.defs) {
    const bytes = defBytes(d.rid);
    assert.equal(bytes.length, d.size);
    const p = parseRoP4SpriteDef(bytes);
    assert.equal(p.exactEof, true, `df${d.rid}_0 exact EOF`);
    assert.equal(p.consumed, d.consumed, `df${d.rid}_0 native consumed`);
    assert.equal(p.flags.hiFlag ? 1 : 0, d.hi);
    assert.equal(p.flags.loFlag ? 1 : 0, d.lo);
    if (d.hi) hiFlag += 1;
    assert.deepEqual([...p.relImages], d.rel);
    assert.equal(p.actionCount, d.nact);
    assert.equal(spriteActionCount(p), d.acc.actionCnt, `df${d.rid}_0 SP_GetActionCnt`);
    p.actions.forEach((a, ai) => {
      assert.deepEqual([0, 1, 2, 3].map((sub) => spriteMaxFrame(p, ai, sub)), d.acc.maxFrame[ai], `df${d.rid}_0 a${ai} SP_GetMaxFrame`);
      if (d.hi && !d.lo) {
        const c = spriteColRect(p, ai);
        assert.deepEqual([c.x, c.y, c.w, c.h], d.acc.col[ai], `df${d.rid}_0 a${ai} SP_GetColX/Y/W/H`);
      } else assert.equal(spriteColRect(p, ai), null);
      assert.equal(a.subCount, d.actions[ai][0]);
      a.subs.forEach((s, si) => {
        const [qc, offs] = d.actions[ai][1][si];
        assert.equal(s.seqCount, qc);
        assert.deepEqual(s.seqs.map((q) => q.offset), offs, `df${d.rid}_0 a${ai} s${si} sequence offsets`);
      });
      if (d.hi && !d.lo) {
        // native keeps the LAST sub's first-sequence trailer per action
        const last = [...a.subs].reverse().find((s) => s.seqs.length > 0);
        if (last) assert.deepEqual([...last.seqs[0].trailer], d.trailer[ai], `df${d.rid}_0 a${ai} trailer`);
      }
    });
  }
  assert.equal(hiFlag, 329, '329 definitions carry the 0xf0 hi flag (324 are the colAni room-object defs df938..df1261)');
});

/* ------------------------------------------------------------------ (3) banks / catalogs / strings */
test('rop4 resources: all 311 script banks - native Scripts::init/Strings::init chunks == scenario.json', () => {
  const v = fx('banks-native.json');
  const sc = readJson(path.join(A4, 'scenario.json'));
  const banks = [...sc.scenes, ...sc.systemBanks];
  assert.equal(v.banks.length, banks.length);
  assert.equal(v.banks.length, 311);
  const hexSha = (hex) => sha(Buffer.from(hex, 'hex'));
  for (const [i, b] of banks.entries()) {
    const n = v.banks[i];
    assert.equal(n.asset, b.assetId);
    assert.equal(n.size, b.byteLength);
    assert.equal(n.consumed, n.size, `bank ${n.asset}: the native walk ends on the record boundary`);
    assert.deepEqual(n.widths, b.header.widths);
    assert.deepEqual(n.first.sha, b.conditions.chunks.map((c) => hexSha(c.hex)), `bank ${n.asset} first chunk table`);
    assert.deepEqual(n.second.sha, b.functions.chunks.map((c) => hexSha(c.hex)), `bank ${n.asset} second chunk table`);
    const entries = b.strings.entries.map((e) => Buffer.from(e.hex, 'hex'));
    assert.deepEqual(n.strings.lens, entries.map((e) => e.length), `bank ${n.asset} string wire lengths`);
    assert.deepEqual(
      n.strings.sha,
      entries.map((e) => sha(Buffer.concat([e, Buffer.alloc(1)]))),
      `bank ${n.asset} strings (+ the NUL the loader appends)`,
    );
  }
});

test('rop4 resources: CSVData::LoadCsvData reads exactly the bytes the port row walk consumes (13 groups)', () => {
  const v = fx('csv-native.json');
  assert.equal(v.groups.length, 13);
  for (const g of v.groups) {
    const bytes = raw(ROP4_CSV_ASSET_BASE + g.group);
    assert.equal(bytes.length, g.size);
    const rows = g.group === 1 ? 38 : g.header; // group 1: header 133 but 38 physical rows (shipped parser overreads)
    let off = 2;
    const covered = new Set([0, 1]);
    const s16 = [0];
    for (let r = 0; r < rows; r += 1) {
      const { fields, next } = walkRoP4Row(bytes, off, g.group, r);
      let o = off;
      for (const f of fields) {
        if (f[0] === 'b') { covered.add(o); o += 1; }
        else if (f[0] === 's') { covered.add(o); covered.add(o + 1); s16.push(o); o += 2; }
        else { for (let q = 0; q < 1 + f[2]; q += 1) covered.add(o + q); o += 1 + f[2]; }
      }
      assert.equal(o, next);
      off = next;
    }
    assert.equal(off, bytes.length, `group ${g.group} exact EOF`);
    assert.equal(sha(Buffer.from([...covered].sort((x, y) => x - y).join(','))), g.coveredSha, `group ${g.group}: native read set == port token walk`);
    const nat = g.group === 1 ? g.s16Offsets.filter((x) => x < bytes.length) : g.s16Offsets;
    assert.deepEqual(nat, s16, `group ${g.group}: s16 field offsets`);
    assert.equal(ROP4_ROW_LAYOUTS[g.group], g.layout);
  }
});

test('rop4 resources: native UI string bank (UM_InitMultiText(1) + getString) == data/t_ko.json (397/397)', () => {
  const v = fx('text-native.json');
  const staged = readJson(path.join(A4, 'data', 't_ko.json'));
  assert.equal(v.language, 1);
  assert.deepEqual(v.languageNames.map((n) => n.trim()), ['en', 'ko']);
  assert.equal(v.strings.length, 397);
  assert.equal(staged.strings.length, 397);
  assert.deepEqual(staged.strings, v.strings);
});

test('rop4 resources: assets4/data minimap tables are the df1591_0 / df1592_0 record bytes (catalog groups 9 and 10)', () => {
  for (const [name, pitch] of [['df1591_0', 12], ['df1592_0', 8]]) {
    const d = readJson(path.join(A4, 'data', `${name}.json`));
    assert.equal(sha(b64(d.payloadB64)), BY_NAME.get(name).sha256, `${name} bytes`);
    assert.equal(d.ramPitch, pitch, `${name} native row pitch (Set_Room 0xc / Set_Goal 8)`);
  }
});

/* ------------------------------------------------------------------ (6) maps */
test('rop4 resources: 172 map files - native Objects::LoadObject placements == port accessors; native read extent == file size', () => {
  const v = fx('maps-native.json');
  const maps = readJson(path.join(A4, 'maps.json')).maps;
  assert.equal(v.maps.length, 172);
  for (const m of v.maps) {
    const staged = maps.find((x) => x.assetId === m.rid);
    assert.equal(m.readExtent, m.size, `map ${m.rid}: native LoadObject reads exactly [0,size)`);
    assert.equal(staged.size, m.size);
    const d = staged.map;
    assert.deepEqual(m.n, [d.n0, d.n1, d.n2]);
    const port = {
      doors: doorsOf(d).map((e) => [e.x, e.y, e.w, e.h, e.evtIdx ?? -1]),
      zones: zonesOf(d).map((e) => [e.x, e.y, e.w, e.h, e.evtIdx ?? -1]),
      col: colAniOf(d).map((e) => [e.x, e.y, e.imgIdx, e.evtIdx ?? -1]),
      ncol: ncolAniOf(d).map((e) => [e.x, e.y, e.imgIdx]),
      par: parOf(d).map((e) => [e.x, e.y, e.imgIdx]),
    };
    for (const fam of ['doors', 'zones', 'col', 'ncol', 'par']) {
      assert.equal(m.counts[fam], port[fam].length, `map ${m.rid} ${fam} count`);
      assert.deepEqual(m.rec[fam], port[fam], `map ${m.rid} ${fam} placements`);
    }
  }
});

test('rop4 resources: native per-scene resource requests == the served scene (172/172) and bank (138/138) image manifests', () => {
  const v = fx('scenes-native.json');
  assert.equal(v.scenes.length, 310, 'scene ids 0..310 minus the df436 padding record');
  let scenes = 0;
  let banks = 0;
  for (const r of v.scenes) {
    const f = r.scene < 172
      ? path.join(A4, 'images', `scene_${r.scene}.json`)
      : path.join(A4, 'images', `bank_${r.bank}.json`);
    if (!fs.existsSync(f)) continue;
    const m = readJson(f);
    const port = [...m.assets, ...m.nonPixel].map((n) => Number(n.slice(2, -2))).sort((a, b) => a - b);
    assert.deepEqual(r.resources, port, `${path.basename(f)}: native resource requests`);
    assert.equal(m.mapFile, r.mapFile);
    assert.equal(m.bg, r.bg);
    if (r.scene < 172) scenes += 1; else banks += 1;
  }
  assert.equal(scenes, 172);
  assert.equal(banks, 138, '138 of the 139 banks are rooms (df436 is padding)');
});

/* ------------------------------------------------------------------ (5) audio */
test('rop4 resources: SoundMgr namespaces (22 BGM 1596.., 65 SFX 1618..) and df%04d_0 names == audio.json + served ogg bytes', () => {
  const v = fx('audio-native.json');
  const audio = readJson(path.join(A4, 'audio.json'));
  assert.deepEqual(v.bgm, [1596, 1617, 22]);
  assert.deepEqual(v.effect, [1618, 1682, 65]);
  assert.equal(v.menuFrom, 1682);
  assert.equal(v.nameFormat, 'df%04d_0');
  assert.equal(v.clipType, 'MEDIAPLAYER');
  assert.equal(audio.counts.bgm, 22);
  assert.equal(audio.counts.sfx, 65);
  assert.equal(audio.tracks.length, 87);
  for (const [rid, name, nativeHash, recHash, recSha] of v.names) {
    assert.equal(nativeHash, recHash, `${name}: native hash == record hash`);
    const t = audio.tracks.find((x) => x.assetId === rid);
    assert.equal(t.record, name);
    assert.equal(t.vfs.sha256, recSha);
    assert.equal(t.kind, rid < 1618 ? 'bgm' : 'sfx');
    const ogg = fs.readFileSync(path.join(A4, 'audio', `${recHash}.ogg`));
    assert.equal(sha(ogg), recSha, `${name}: served ogg is the VFS record byte for byte`);
  }
});

/* ------------------------------------------------------------------ rest staging */
test('rop4 resources: served + rest staging cover every native resource id (910 image records, 688 defs, 20 raw)', () => {
  const rest = readJson(path.join(A4, 'rest', 'manifest.json'));
  assert.equal(rest.counts.images, rest.images.length);
  assert.equal(rest.counts.defs, rest.defs.length);
  assert.equal(rest.counts.data, rest.data.length);
  assert.deepEqual(rest.data.map((r) => r.name).filter((n) => /^df168[345]_0$/.test(n)), ['df1683_0', 'df1684_0', 'df1685_0'], 'the EFont inputs are the resid-named records');
  assert.deepEqual(['df1683_0', 'df1684_0', 'df1685_0'].map((n) => BY_NAME.get(n).size), [1746, 9866, 4700]);
  const served = new Set(fs.readdirSync(path.join(A4, 'images')).filter((f) => /^df\d+_0\.json$/.test(f)).map((f) => f.slice(0, -5)));
  const servedDefs = new Set(fs.readdirSync(path.join(A4, 'defs')).filter((f) => /^df\d+_0\.json$/.test(f)).map((f) => f.slice(0, -5)));
  const restImg = new Set(rest.images.map((r) => r.name));
  const restDef = new Set(rest.defs.map((r) => r.name));
  for (const n of restImg) assert.ok(!served.has(n), `${n} is not double-staged`);
  for (const n of restDef) assert.ok(!servedDefs.has(n), `${n} is not double-staged`);
  assert.equal(served.size + restImg.size, 910);
  assert.equal(servedDefs.size + restDef.size, 688);
  for (const r of [...rest.images, ...rest.defs, ...rest.data]) {
    const rec = BY_NAME.get(r.name);
    assert.deepEqual([r.index, r.hash, r.size, r.sha256], [rec.index, rec.hash, rec.size, rec.sha256], r.name);
  }
  for (const r of rest.data) {
    const d = readJson(path.join(A4, 'rest', 'data', `${r.name}.json`));
    assert.equal(sha(b64(d.payloadB64)), r.sha256, `${r.name} raw payload`);
  }
  // the 172 character/costume sheets the SP_GetCharGbmIdx table reaches (1704..1875) are served
  for (const id of [1704, 1705, 1711, 1717, 1724, 1857, 1870, 1875]) assert.ok(restImg.has(`df${id}_0`) || served.has(`df${id}_0`), `df${id}_0 served`);
});

test('rop4 resources: the rest-staging loaders resolve /assets4/rest and decode a character sheet + a colAni definition', async () => {
  const fetchJson = async (url) => readJson(path.join(ROOT, 'public', url.replace(/^\//, '')));
  assert.equal(restPixelAssetUrl('df1704_0'), '/assets4/rest/images/df1704_0.json');
  assert.equal(restSpriteDefUrl('df939_0'), '/assets4/rest/defs/df939_0.json');
  const docs = await loadRestPixels(fetchJson, ['df1704_0', 'df2138_0']);
  assert.equal(docs.size, 2);
  for (const doc of docs.values()) {
    const rgba = expandStagedChild(doc.children[0]);
    assert.ok(rgba.some((v, i) => i % 4 === 3 && v === 255), `${doc.asset} paints opaque pixels`);
  }
  const { def, bytes } = await loadRoP4SpriteDef(fetchJson, 'df939_0', { rest: true });
  assert.equal(def.exactEof, true);
  assert.equal(bytes.length, BY_NAME.get('df939_0').size);
  assert.deepEqual(spriteColRect(def, 0), { x: -13, y: -15, w: 27, h: 30 }, 'colAni 939 action 0 collision cell (native SP_GetColX/Y/W/H)');
  assert.equal(spriteColRect(def, 1).x, 0x7fff, 'action 1 carries the 0x7fff "no cell" trailer');
  assert.throws(() => restPixelAssetUrl('x'), TypeError);
});

test('rop4 resources: every resource a UI frame requests under Unicorn (rop4-parity-ui/loaded-resources.json) is served somewhere', () => {
  const f = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui', 'loaded-resources.json');
  if (!fs.existsSync(f)) return;
  const names = readJson(f).names;
  assert.ok(names.length > 20);
  const dirs = ['images', 'rest/images', 'ui/images', 'defs', 'rest/defs', 'rest/data'];
  const uiSprites = fs.existsSync(path.join(A4, 'ui', 'sprites.json')) ? Object.keys(readJson(path.join(A4, 'ui', 'sprites.json')).defs).map((k) => `df${k}_0`) : [];
  const missing = names.filter((n) => !dirs.some((d) => fs.existsSync(path.join(A4, d, `${n}.json`))) && !uiSprites.includes(n));
  assert.deepEqual(missing, [], 'UI-requested resources with no served file');
});

test('rop4 resources: character sprite def / container ids == SP_GetCharSprIdx + SP_GetCharGbmIdx over the signed-char domain', () => {
  const v = fx('chars-native.json');
  for (const [flag, rows] of Object.entries(v.spr)) {
    const setA = Number(flag) === 1;
    const got = [];
    for (let c = -128; c < 128; c += 1) {
      const r = rop4CharSpriteDef(c, setA);
      if (r !== -1) got.push([c, r]);
    }
    assert.deepEqual(got, rows, `[G+0x16]=${flag}`);
  }
  const gbm = [];
  for (let c = -128; c < 128; c += 1) {
    for (let x = -128; x < 128; x += 1) {
      const r = rop4CharGbmIdx(c, x);
      if (r !== -1) gbm.push([c, x, r]);
    }
  }
  assert.deepEqual(gbm, v.gbm);
  assert.equal(v.gbm.length, 36);
  // each character definition draws the four containers base+0..3 (relImages [0,1,2,3])
  for (let c = 0; c < 9; c += 1) {
    for (const defId of [rop4CharSpriteDef(c, true), rop4CharSpriteDef(c, false)]) {
      assert.deepEqual([...parseRoP4SpriteDef(defBytes(defId)).relImages], [0, 1, 2, 3], `df${defId}_0 relImages`);
    }
  }
  const reach = new Set();
  for (let c = 0; c < 9; c += 1) for (let x = 0; x < 4; x += 1) for (let r = 0; r < 4; r += 1) reach.add(rop4CharGbmIdx(c, x) + r);
  assert.equal(reach.size, 117);
  for (const id of reach) assert.ok(fs.existsSync(path.join(A4, 'rest', 'images', `df${id}_0.json`)), `df${id}_0 sheet served`);
});

/* ------------------------------------------------------------------ particles (Particle.cpp) */

const PARTICLE_WORDS = [
  [0xc1768, 0xe92d47f0], // Particle::CreateFrom entry
  [0xc179c, 0xe154000c], // CreateFrom cmp r4,r12 (the ptb2 magic)
  [0xc17a8, 0x13a04000], // movne r4,#0 (null on a magic mismatch)
  [0xe7c80, 0x32627470], // .rodata "ptb2"
  [0xc17f0, 0xe5c4200d], // strb r2,[r4,#0xd] (+0xd := 1)
  [0xc17f4, 0xe3a02032], // mov r2,#50 (speed)
  [0xc1800, 0xe5842010], // str r2,[r4,#0x10]
  [0xc17dc, 0xe3a03e4d], // mov r3,#1232
  [0xc17e0, 0xe2833002], // add r3,r3,#2 (seed 1234)
  [0xc1804, 0xe5843014], // str r3,[r4,#0x14]
  [0xc1a40, 0xebfffeea], // bl ResetTarget at the end of CreateFrom
  [0xc3040, 0xe1530004], // Process: cmp (count-1), i
  [0xc3044, 0xda00000e], // Process: ble exit  (targets 1 .. count-2 only)
  [0xc305c, 0xe3530001], // Process: cmp type,#1
  [0xc3060, 0x9afffff3], // Process: bls skip
  [0xc3068, 0xe3530000], // Process: cmp prev.type,#0
  [0xc3078, 0xebfffa97], // Process: bl PlayAnimation
  [0xc00d4, 0xe3530000], // Paint: cmp live flag,#0
  [0xc00f4, 0xe5cab00d], // Paint: strb r11,[r10,#0xd] (+0xd := 1)
  [0xc01d0, 0xe59af004], // Paint: ldr pc,[r10,#4] (the callback)
  [0xc01d8, 0xe5ca900d], // Paint: strb r9,[r10,#0xd] (+0xd := 0)
  [0xc0148, 0xe5912048], // Paint: ldr r2,[r1,#0x48] (tick)
  [0xc0150, 0xba00002e], // Paint: blt (tick < 0 -> the predecessor test)
  [0xc15f0, 0xe5d0300d], // ResetTarget: ldrb [r0,#0xd]
  [0xc1620, 0xe5c6200c], // ResetTarget: strb r2,[r6,#0xc] (live)
  [0xc16b8, 0xebfffbc5], // ResetTarget: bl FxUtil::GetValue(lo, hi, -1)
  [0xc1754, 0xebfffcb7], // ResetTarget: bl PartBegin::Targeting
  [0xc0a38, 0xe92d4ff0], // PartBegin::Targeting entry
  [0xc0b04, 0xe59f3ad0], // Targeting: ldr r3,[pc] = 0x38e38e39 (shape / 9)
  [0xc11e8, 0xe2833c02], // Targeting: +0x200 (square spiral step)
  [0xc0d14, 0xe59f28c8], // Targeting: ldr r2,[pc] = 0x6487e (circle step)
  [0xc15e4, 0x0006487e], // the literal 0x6487e
  [0xc1adc, 0xe92d4ff0], // PartTarget::PlayAnimation entry
  [0xc1f40, 0xe1d533fc], // PlayAnimation: ldrSH r3,[r5,#0x3c] (signed stagger counter)
  [0xc1ddc, 0xe1d533bc], // PlayAnimation: ldrH r3,[r5,#0x3c] (unsigned at the spawn)
  [0xc1c88, 0xe1580001], // PlayAnimation: cmp r8,r1 (the sqrt of the constant r8 = 0)
  [0xc1d84, 0xe3a00bc9], // PlayAnimation: 0x3243f = 0x32400 ...
  [0xc1d88, 0xe280003f], // ... + 63
  [0xc0350, 0xe0010192], // PartAnimation::SetOpacity
  [0xc0378, 0xe590c014], // PartAnimation::SetTarget
  [0xc0394, 0xe5903014], // PartAnimation::PullTarget
  [0xc0410, 0xe3510001], // PartAnimation::ResetAnimation
  [0xc05d4, 0xe59f30b0], // FxUtil::GetValue entry
  [0xc0614, 0xe3a0cbd1], // GetValue: mov r12,#214016
  [0xc0618, 0xe24cc003], // GetValue: sub r12,r12,#3 (214013)
  [0xbbb98, 0xe1d331d7], // Objects::DrawObject kind 5: ldrsb _cVar[0x17] (particle option)
  [0xbbbb0, 0xebfffd55], // DrawObject kind 5: bl BaseObj::GetObjShow
  [0xbbbe4, 0xe5c5a024], // DrawObject kind 5: strb r10,[r5,#0x24] (current par index)
  [0xbbbf8, 0xeb001d04], // DrawObject kind 5: bl Particle::Process
  [0xbbc14, 0xea00112a], // DrawObject kind 5: b Particle::Paint
  [0xbbed8, 0xeb0015c4], // DrawObject kind 5: bl Particle::ResetTarget (+0xd set)
  [0xbd260, 0xe2800d17], // Objects::LoadObject: add r0,r0,#1472
  [0xbd264, 0xe2800009], // ... +9 -> df(1481 + id)
  [0xbd284, 0xeb001137], // LoadObject: bl Particle::CreateFrom
  [0xbdb4c, 0xeb00536a], // DrawParticleObject: bl UM_change255Alpha
  [0xbdb94, 0xeb00321a], // DrawParticleObject: bl SP_DrawSprite_Res
  [0xbdbb0, 0xe5c53044], // DrawParticleObject: strb [record+0x44] (shared frame counter)
  [0x80e30, 0xeb01024c], // EventMgr::LoadParEff: bl CreateFrom
  [0x808fc, 0xeb0109c3], // EventMgr::DrawParEff: bl Process
  [0x80920, 0xea00fde7], // EventMgr::DrawParEff: b Paint
  [0x80924, 0xeb010331], // EventMgr::DrawParEff: bl ResetTarget
];

test('rop4 particles: native words of the Particle routines + their DrawObject / LoadObject / DrawParEff callers', () => {
  const v = fx('particles-native.json');
  assert.equal(sha(BIN), v.source.sha256, 'vectors were produced from this binary');
  for (const [a, w] of PARTICLE_WORDS) assert.equal(word(a), w, `word @0x${a.toString(16)}`);
});

test('rop4 particles: Cos1024Table / Tan1024Table == .rodata (257 / 256 s32)', () => {
  for (let i = 0; i < 257; i += 1) assert.equal(PART.ROP4_COS1024[i], BIN.readInt32LE(0xe7878 + 4 * i), `cos[${i}]`);
  for (let i = 0; i < 256; i += 1) assert.equal(PART.ROP4_TAN1024[i], BIN.readInt32LE(0xe7478 + 4 * i), `tan[${i}]`);
  assert.equal(PART.ROP4_PART_MAGIC, BIN.readUInt32LE(0xe7c80));
});

test('rop4 particles: CreateFrom + ResetTarget + Process + Paint replay the guest frame for frame (11 shipped tables, 26 shape sweeps, 11 degenerate tables, 90 + 21 fuzz tables)', () => {
  const v = fx('particles-native.json');
  assert.equal(v.cases.length, 11 + 26 + 11 + 90 + 21);
  let drawn = 0;
  let frames = 0;
  for (const c of v.cases) {
    if (c.magic === false) {
      assert.equal(PART.createParticle(new Uint8Array(Buffer.from(c.res, 'hex')), () => {}), null, `${c.label}: not a ptb2 table -> NULL`);
      continue;
    }
    const r = replayParticleCase(c);
    assert.deepEqual(r.chain.links, c.chain.links, `${c.label}: per-10-frame chained digests of state + callbacks`);
    assert.equal(r.chain.final, c.chain.final, `${c.label}: final chained digest`);
    assert.equal(r.drawn, c.drawn, `${c.label}: callbacks`);
    if (c.full) {
      assert.deepEqual(r.full, c.full, `${c.label}: full state dumps`);
      assert.deepEqual(r.firstLogs, c.firstLogs, `${c.label}: first callback logs`);
    }
    drawn += r.drawn;
    frames += c.frames;
  }
  assert.ok(drawn > 900000, `compared ${drawn} Particle::Paint callbacks over ${frames} frames`);
});

test('rop4 particles: room par objects - Scene::LoadScene + Objects::DrawObjects kind 5 (option byte, show byte, ResetTarget, Process, Paint, DrawParticleObject) replay the guest for the 22 scenes with par placements', () => {
  const v = fx('particles-rooms-native.json');
  assert.equal(v.rooms.length, 22);
  const maps = readJson(path.join(A4, 'maps.json')).maps;
  let frames = 0;
  for (const room of v.rooms) {
    const staged = maps.find((x) => x.assetId === room.mapFile);
    assert.deepEqual(room.par, parOf(staged.map).map((e) => [e.x, e.y, e.imgIdx]), `scene ${room.scene}: native LoadObject par placements == the port decode`);
    const r = replayRoomCase(room, (id) => raw(1481 + id));
    assert.deepEqual(r.chain.links, room.chain.links, `scene ${room.scene}: chained per-frame digests`);
    assert.equal(r.chain.final, room.chain.final, `scene ${room.scene}: final digest`);
    frames += room.frames;
  }
  assert.ok(frames >= 3000);
});

test('rop4 particles: the kind-5 DrawObjects cull (box = own x, y, 3, 3) == the guest over random camera cells', () => {
  const v = fx('particles-rooms-native.json');
  let n = 0;
  let culled = 0;
  for (const scene of v.cull) {
    for (const [curX, curY, right, bottom, x, y, idx, called] of scene.calls) {
      const drawn = parDrawn4({ curX, curY }, right, bottom, x, y);
      assert.equal(drawn, called.includes(idx), `scene ${scene.scene}: cam (${curX},${curY}) right ${right} bottom ${bottom} par (${x},${y})`);
      n += 1;
      if (!drawn) culled += 1;
    }
  }
  assert.ok(n >= 1000 && culled > 50, `${n} cases, ${culled} culled`);
});

test('rop4 particles: UM_change255Alpha(pct) == pct * 255 / 100 & 0xff (DrawParticleObject opacity conversion)', () => {
  assert.deepEqual([0, 10, 100, 128, 255, 256, -5].map(change255Alpha4), [0, 25, 255, 70, 138, 140, ((-5 * 255 / 100) | 0) & 0xff]);
});

test('rop4 particles: DrawParticleObject -> SP_DrawSprite_Res on a 565 surface == the guest, pixel for pixel (10 par sprites x 16 random draws)', () => {
  const v = fx('particles-paint-native.json');
  const pixels = new Map();
  const defs = new Map();
  for (let id = 0; id < 10; id += 1) {
    pixels.set(`df${1460 + id}_0`, readJson(path.join(A4, 'images', `df${1460 + id}_0.json`)));
    const d = readJson(path.join(A4, 'rest', 'defs', `df${1470 + id}_0.json`));
    defs.set(id, parseRoP4SpriteDef(b64(d.payloadB64)));
  }
  const raster = createParRaster4(pixels, defs);
  let painted = 0;
  for (const c of v.cases) {
    const px = new Uint16Array(400 * 240);
    for (let i = 0; i < px.length; i += 1) px[i] = ((Math.imul(i, 2654435761 | 0) + Math.imul(c.seed, 40503)) >>> 8) & 0xffff;
    const before = Uint16Array.from(px);
    const item = { id: c.id, ctr: c.ctr };
    raster.paint({ w: 400, h: 240, px }, item, c.x, c.y, change255Alpha4(c.alpha));
    item.ctr = (item.ctr + 1) & 0xff; // DrawParticleObject: strb [record+0x44] after the call
    let changed = 0;
    for (let i = 0; i < px.length; i += 1) if (px[i] !== before[i]) changed += 1;
    const label = `id ${c.id} (${c.x},${c.y}) alpha ${c.alpha} ctr ${c.ctr}`;
    assert.equal(sha(Buffer.from(px.buffer)).slice(0, 16), c.sha, `${label}: surface`);
    assert.equal(changed, c.changed, `${label}: changed pixels`);
    assert.equal(item.ctr, c.ctrAfter, `${label}: frame byte after`);
    if (changed > 0) painted += 1;
  }
  assert.ok(painted >= 100, `${painted} draws touched the surface`);
});


/* ------------------------------------------------------------------ event particle effect + character sheets */

test('rop4 particles: the event screen particle effect (SetScreenEffect slot 14 = op 96 -> LoadParEff / FreeParEff) has ZERO scenario sites, so only the 28 room `par` placements are reachable', () => {
  // EventMgr::SetScreenEffect @0x87fec: `sub r6,r1,#0x52; cmp r6,#0x15` -> slot = op - 82; slot 14 (op 96)
  // is the jump-table arm @0x881ec: `ldrb r3,[r5,#0xd6]; cmp r3,#1; beq @0x8840c` -> tail-call
  // EventMgr::LoadParEff @0x80d9c (the @0x8840c arm reads the three s8 tokens +0xd7..+0xd9),
  // otherwise tail-call EventMgr::FreeParEff @0x80934. The only other callers of LoadParEff /
  // FreeParEff / DrawParEff are SetScreenEffect, ReleaseRes (@0x81cc8) and PostRender (@0x8a784).
  for (const [a, w] of [
    [0x8800c, 0xe3560015], // cmp r6,#0x15
    [0x881ec, 0xe5d530d6], // slot 14: ldrb r3,[r5,#0xd6]
    [0x881f4, 0x0a000084], // beq @0x8840c
    [0x88204, 0xeaffe1ca], // b FreeParEff @0x80934
    [0x8840c, 0xe1d51dd7], // ldrsb r1,[r5,#0xd7]
    [0x88424, 0xeaffe25c], // b LoadParEff @0x80d9c
    [0x8a784, 0xebffd854], // PostRender: bl DrawParEff @0x808dc
  ]) {
    assert.equal(word(a), w, `word @0x${a.toString(16)}`);
  }
  assert.equal(FUNCTION_WIDTHS_ROP4[96], 4, 'op 96 width 4 (flag + three s8 tokens)');
  const sc = readJson(path.join(A4, 'scenario.json'));
  let sites = 0;
  let banks = 0;
  for (const s of [...sc.scenes, ...sc.systemBanks]) {
    banks += 1;
    for (const c of s.functions.chunks) {
      const b = Buffer.from(c.hex, 'hex');
      for (let i = 0; i < b.length; i += 1 + FUNCTION_WIDTHS_ROP4[b[i]]) if (b[i] === 96) sites += 1;
    }
  }
  assert.equal(banks, 172 + 139);
  assert.equal(sites, 0, 'no shipped script runs op 96');
});

test('rop4 character sheets: native sheet id = SP_GetCharGbmIdx(c, slot) + the s8 costume value (CharMenu::LoadCharSpr @0x502a0 etc.), so the 55 sheets outside base+0..3 are costume-equip reachable and all 172 are served', () => {
  // CharMenu::LoadCharSpr: 4x `bl SP_GetCharGbmIdx` then `add rX, r0, rY` (@0x5034c ...) with rY the
  // GameData::GetCostume (@0x9110c) value of that slot; SP_ChangeCharEquip @0xcaa90 / SP_LoadCharSprite
  // @0xcb014 hand the four absolute ids to SP_LoadCharImage @0xcaa2c.
  for (const [a, w] of [
    [0x50338, 0xe59800b4], // ldr r0,[r8,#0xb4] (SpriteMgr)
    [0x5034c, 0xe0806006], // add r6,r0,r6 : GbmIdx(c,0) + equip[0]
  ]) assert.equal(word(a), w, `word @0x${a.toString(16)}`);
  let served = 0;
  for (let id = 1704; id <= 1875; id += 1) {
    if (fs.existsSync(path.join(A4, 'rest', 'images', `df${id}_0.json`))) served += 1;
  }
  assert.equal(served, 172);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-room-camera.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-room-camera", async () => {
/** RoP4 native Camera parity: Scene::InitVar's camera geometry, every Camera
 *  setter, Camera::ProcCamera / ProcMovingCamera / MoveGapXY, replayed against the
 *  ORIGINAL ARM routines run under Unicorn (tools/rop-audit/rop4-room-cpu.py
 *  camera -> tests/fixtures/rop4-parity-room/camera-vectors.json; host
 *  tools/rop-audit/rop4_world_env.py). The whole 0xf8-byte camera block and the
 *  platform-callee log (UM_Rand / Cursor::MoveCenter / EventMgr::CurScrCheck /
 *  SoundMgr::Vibrate / SP_FreeAll / SP_LoadSpriteRes) must match after every step.
 *
 *  Native symbols pinned (address, symbol): Scene::InitVar 0xa7a04,
 *  Camera::ProcCamera 0xa85d8, ProcMovingCamera 0xa84e0, MoveGapXY 0xa8428,
 *  MoveCameraX 0xa7200, MoveCameraY 0xa724c, SetEvtSmoothCamera 0xa8250,
 *  SetEvtDirectCamera 0xa811c, SetZoomIn 0xa8014, SetZoomOut 0xa7434,
 *  SetBlind 0xa749c, SetEffFlash 0xa7554, SetEffShakeMove 0xa75a8, SetEffShake
 *  0xa81f8, SetFadeInOut 0xa7608, SetToneAlpha 0xa76c8, SetMapDelete 0xa78d8.
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'camera-vectors.json'), 'utf8'));

const hex = (b) => Buffer.from(b).toString('hex');

function makeEnv(state, log) {
  return {
    get skip() { return state.skip; },
    rand(lo, hi) {
      state.rng = (Math.imul(state.rng, 0x41c64e6d) + 0x3039) >>> 0;
      // (s >> 16) % (hi - lo + 1), the unsigned modulo of UtilMgr::UM_Rand @0xd286c
      const v = lo + (Math.floor(state.rng / 65536) % (hi - lo + 1));
      log.push(['rand', lo, hi, v]);
      return v;
    },
    moveCenter(f) { log.push(['moveCenter', f]); },
    curScrCheck() { log.push(['curScrCheck']); },
    vibrate(ms) { log.push(['vibrate', ms]); },
    freeCoverSprite() { log.push(['spFreeAll', 0x28]); },
    loadCoverSprite() { log.push(['spLoad', 0x28, 0x5f8, 0x5d4]); },
  };
}

const OPS = {
  procCamera: (fx, env) => C.procCamera4(fx, env),
  procMovingCamera: (fx, env) => C.procMovingCamera4(fx, env),
  setSmoothCamera: (fx, env, [x, y]) => C.setSmoothCamera4(fx, x, y),
  setSmoothCameraPixel: (fx, env, [x, y]) => C.setSmoothCameraPixel4(fx, x, y),
  setDirectCamera: (fx, env, [x, y]) => C.setDirectCamera4(fx, x, y),
  setDirectCameraPixel: (fx, env, [x, y]) => C.setDirectCameraPixel4(fx, x, y),
  setEvtDirectCamera: (fx, env, [x, y]) => C.setEvtDirectCamera4(fx, env, x, y),
  setEvtSmoothCamera: (fx, env, [x, y, t, b]) => C.setEvtSmoothCamera4(fx, env, x, y, t, b),
  setZoomIn: (fx, env, [x, y, id]) => C.setZoomIn4(fx, env, x, y, id),
  setZoomOut: (fx, env, [id]) => C.setZoomOut4(fx, env, id),
  setBlind: (fx, env, [on, t]) => C.setBlind4(fx, env, on, t),
  setEffFlash: (fx, env, [c, m]) => C.setEffFlash4(fx, env, c, m),
  setEffShakeMove: (fx, env, [a, n]) => C.setEffShakeMove4(fx, env, a, n),
  setEffShake: (fx, env, [n]) => C.setEffShake4(fx, env, n),
  setFadeInOut: (fx, env, [d, c, dur, stop]) => C.setFadeInOut4(fx, env, d, c, dur, stop),
  setMapDelete: (fx, env, [f, c]) => C.setMapDelete4(fx, f, c),
  setMapReverse: (fx, env, [f]) => C.setMapReverse4(fx, f),
  setToneAlpha: (fx, env, [on, color, target, blend, dur]) => C.setToneAlpha4(fx, env, on, color, target, blend, dur),
  changeToneAlpha: (fx, env, [a, b, d]) => C.changeToneAlpha4(fx, env, a, b, d),
  setCircleOnOff: (fx, env, [on]) => C.setCircleOnOff4(fx, env, on),
  setFlashLight: (fx, env, [on]) => C.setFlashLight4(fx, on),
  setFlashLightZoom: (fx, env, [f, d]) => C.setFlashLightZoom4(fx, env, f, d),
  setFireEffect: (fx, env, [on]) => C.setFireEffect4(fx, on),
  // native SetEffCoverIn/Out(count, kind): r1 = count, r2 = kind
  setEffCoverIn: (fx, env, [count, kind]) => C.setEffCover4(fx, env, false, kind, count),
  setEffCoverOut: (fx, env, [count, kind]) => C.setEffCover4(fx, env, true, kind, count),
  moveGapXY: (fx, env, [x, y]) => C.moveGapXY4(fx, x, y),
  moveCameraX: (fx, env, [d]) => C.moveCameraX4(fx, d),
  moveCameraY: (fx, env, [d]) => C.moveCameraY4(fx, d),
};

function diffBlock(want, got) {
  const out = [];
  const names = new Map(C.CAM4_CELLS.map(([n, o, k]) => [o, n]));
  for (let i = 0; i < want.length; i += 1) {
    if (want[i] !== got[i]) {
      let owner = '?';
      for (const [o, n] of names) if (i >= o && i < o + 4 && o <= i) owner = n;
      out.push(`+0x${i.toString(16)}(${owner}) native=${want[i]} port=${got[i]}`);
    }
  }
  return out.slice(0, 12).join('; ');
}

test('rop4 parity room camera: Scene::InitVar @0xa7a04 geometry for every photo size', () => {
  for (const v of V.init) {
    const fx = createRoP4CameraFx();
    C.initCameraVar4(fx, { lcdW: v.lcdW, lcdH: v.lcdH, imgW: v.imgW, imgH: v.imgH });
    const native = Buffer.from(v.block, 'hex');
    const port = C.camera4ToBlock(fx);
    assert.equal(diffBlock(native, port), '', `InitVar ${v.imgW}x${v.imgH}`);
  }
});

test('rop4 parity room camera: setters + ProcCamera + moves, block and callee log after every step', () => {
  let steps = 0;
  for (const [ci, c] of V.cases.entries()) {
    const fx = createRoP4CameraFx();
    C.initCameraVar4(fx, { lcdW: 400, lcdH: 240, imgW: c.imgW, imgH: c.imgH });
    const state = { skip: 0, rng: c.seed >>> 0 };
    for (const [si, s] of c.steps.entries()) {
      const log = [];
      if (s.op === 'setSkip') state.skip = s.args[0];
      else if (s.op !== 'noop') OPS[s.op](fx, makeEnv(state, log), s.args);
      steps += 1;
      const native = Buffer.from(s.block, 'hex');
      const port = C.camera4ToBlock(fx);
      assert.equal(diffBlock(native, port), '', `case ${ci} step ${si} ${s.op}(${s.args}) skip=${s.skip} img=${c.imgW}x${c.imgH}`);
      assert.deepEqual(log, s.log, `case ${ci} step ${si} ${s.op} callee log`);
    }
  }
  assert.ok(steps > 3000, `replayed ${steps} steps`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-room-cursor.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    setActiveRoP4PatchPolicy(STRICT_ORIGINAL_ROP4_POLICY);
    await __suiteDescribe("rop4-parity-room-cursor", async () => {
/** RoP4 cursor frame parity: `Cursor::DrawCursor @0x5e7d8`, `DrawEffect @0x5e6a0`, `ProcCursor @0x5f418` (-> `DoingOkKey
 *  @0x5f38c`), `PressOkKey @0x5f178` replayed against the ORIGINAL ARM routines under Unicorn on a real cursor object
 *  (tools/rop-audit/rop4-cursor-cpu.py -> tests/fixtures/rop4-parity-room/cursor-frame-vectors.json): after every step the
 *  cursor cells, the callee log (OnEventMsgOkKey / OnMsgMoveEdge / SetMissionSwitch / CheckObject), the SP_DrawSprite
 *  calls and - for draws - the sha256 of the 400x240 RGB565 surface must match src/game/rop4/cursorframe4.js.
 *
 *  Native symbols pinned (address, symbol): Cursor::DrawCursor 0x5e7d8, Cursor::DrawEffect 0x5e6a0,
 *  Cursor::ProcCursor 0x5f418, Cursor::PressOkKey 0x5f178, Cursor::DoingOkKey 0x5f38c, Cursor::SetCursorMot 0x5e250,
 *  Cursor::LoadRes 0x60508 (def 0x757 / 0x758 / 0x759 = df1879 / df1880 / df1881, images 0x754.. = df1876 / 1877 / 1878).
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const A4 = path.join(ROOT, 'public', 'assets4');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'cursor-frame-vectors.json'), 'utf8'));

const SLOTS = [{ def: 1879, img: 1876 }, { def: 1880, img: 1877 }, { def: 1881, img: 1878 }];
const defs = SLOTS.map((s) => parseRoP4SpriteDef(new Uint8Array(Buffer.from(JSON.parse(fs.readFileSync(path.join(A4, 'defs', `df${s.def}_0.json`), 'utf8')).payloadB64, 'base64'))));
const sprites = SLOTS.map((s, i) => spriteResource(defs[i], s.img));
const imgCache = new Map();

function noise565(seed, px) {
  let st = (seed >>> 0) || 1;
  for (let i = 0; i < px.length; i += 1) {
    st ^= st << 13; st >>>= 0; st ^= st >>> 17; st ^= st << 5; st >>>= 0;
    px[i] = st >>> 16;
  }
}

const cellsHex = (c) => Buffer.concat([Buffer.from(c.subarray(0, 0x2c)), Buffer.from([c[0x6c], c[0xb4], c[0xfc]]), Buffer.from(c.subarray(0x104, 0x10c))]).toString('hex');

test('native words: the cursor routines and their sprite draw sites', () => {
  assert.equal(u32(0x5e7d8), 0xe92d4ff0, 'DrawCursor: push {r4-fp, lr}');
  assert.equal(u32(0x5e7f4) >>> 24, 0x0a, 'DrawCursor: beq (skip) on [+0x24] == 0');
  assert.equal(u32(0x5e870), 0xe1d401b4, 'DrawCursor: ldrh r0,[r4,#0x14] (type | sub << 8)');
  assert.equal(u32(0x5e874), 0xe3a03c01, 'DrawCursor: mov r3,#0x100');
  assert.equal(u32(0x5e878), 0xe2833002, 'DrawCursor: add r3,r3,#2 -> 0x102 = type 2, sub 1 (the foot cursor press animation)');
  assert.equal(u32(0x5e9f8) >>> 24, 0xeb, 'DrawCursor (foot cursor press path): bl SpriteMgr::SP_DrawSprite');
  assert.equal(u32(0x5e788) >>> 24, 0xeb, 'DrawEffect: bl SpriteMgr::SP_DrawSprite');
  assert.equal(u32(0x5f418), 0xe92d4070, 'ProcCursor: push {r4-r6, lr}');
  assert.equal(u32(0x5f4b8), 0xe1530c40, 'ProcCursor: cmp r3,r0,asr #24 (item cursor frame vs its last frame)');
  assert.equal(u32(0x5f178), 0xe5d02025, 'PressOkKey: ldrb r2,[r0,#0x25]');
  assert.equal(u32(0x5f38c), 0xe92d4070, 'DoingOkKey: push {r4-r6, lr}');
});

test('rop4 parity room cursor: DrawCursor / DrawEffect / ProcCursor / PressOkKey match the ARM code step by step', () => {
  let steps = 0; let draws = 0; let drawnParts = 0; let doKeys = 0;
  for (const [ci, cs] of V.cases.entries()) {
    const c = createCursorBlock4();
    const fx = createRoP4CameraFx();
    fx.shakeX = cs.cam.b8; fx.shakeY = cs.cam.b9; fx.viewX = cs.cam.vx; fx.viewY = cs.cam.vy; fx.curX = cs.cam.cx; fx.curY = cs.cam.cy;
    const mapCur = { x: cs.map[0], y: cs.map[1] };
    const i = cs.init;
    cw16(c, 0xc, i.x); cw16(c, 0xe, i.y);
    cw8(c, 0x14, i.type); cw8(c, 0x15, i.sub); cw8(c, 0x16, i.dir); cw8(c, 0x26, i.style); cw8(c, 0x28, i.c28); cw8(c, 0x24, i.draw);
    cw8(c, 0x22, i.gate); cw16(c, 0x20, i.evt); cw8(c, 0x25, i.latch); cw8(c, 0x6c, i.f6c); cw8(c, 0xb4, i.fb4); cw8(c, 0xfc, i.ffc);
    cw8(c, 0x104, i.pstyle); cw16(c, 0x106, i.px); cw16(c, 0x108, i.py); cw8(c, 0x1c, i.foot); cw8(c, 0x1d, i.bmot); cw8(c, 0x23, i.cx0x23);
    const counter = { v: i.gd192d };
    const sane = () => { // the vector generator's own constraint (valid sprite sub tables), mirrored
      if ((cu8(c, 0x14) === 2 && cu8(c, 0x15) === 1) || cs.eff) cw8(c, 0x16, 0);
    };
    sane();
    cs.steps.forEach((st, si) => {
      const log = [];
      const calls = [];
      const px = new Uint16Array(400 * 240);
      const fb = new Fb565(400, 240, px);
      const oenv = makeObjectEnv4({
        fb, defOf: () => null, imageCache: imgCache,
        docOf: (name) => JSON.parse(fs.readFileSync(path.join(A4, 'images', `${name}.json`), 'utf8')),
      });
      const env = {
        maxFrame: (slot, action, sub) => spMaxFrame(defs[slot], action, sub),
        drawSprite: ({ slot, action, dir, frame, x, y }) => {
          calls.push([0x2c + 0x48 * slot, -1, action, dir, cursorFrameCell4(slot), frame, x, y, 0x12]);
          const frameRef = { value: frame };
          const spr = sprites[slot];
          spDrawEff(oenv.gfx, defs[slot], (child, subIdx) => oenv.images.handle(spr.containers[child], subIdx), action, dir, frameRef, x, y, -1, -1, false);
          drawnParts += 1;
          return frameRef.value & 0xff;
        },
        onOkKey: (id) => { log.push(['okKey', id]); doKeys += 1; },
        onMoveEdge: (d) => { log.push(['moveEdge', d]); },
        checkObject: () => { log.push(['checkObject']); },
        okCounter: { get: () => counter.v, set: (v) => { counter.v = v; } },
        mission: (id, v) => { log.push(['mission', id, v]); },
      };
      sane();
      if (st.op === 'draw' || st.op === 'effect') {
        noise565(st.seed, px);
        oenv.gfx.reset();
        if (st.op === 'draw') drawCursor4(c, fx, env); else drawEffect4(c, fx, mapCur, env, true);
        const sha = crypto.createHash('sha256').update(Buffer.from(px.buffer, px.byteOffset, px.byteLength)).digest('hex');
        assert.equal(sha, st.sha, `case ${ci} step ${si} ${st.op} surface`);
        draws += 1;
      } else if (st.op === 'proc') procCursor4(c, env);
      else if (st.op === 'press') {
        pressOkKey4(c, env);
        assert.equal(counter.v, st.gd192d, `case ${ci} step ${si} press gd+0x192d`);
      } else if (st.op === 'setmot') setCursorMot4(c, ...st.args);
      else if (st.op === 'poke') for (const [off, v] of st.poke) cw8(c, off, v);
      sane();
      assert.equal(cellsHex(c), st.cells, `case ${ci} step ${si} ${st.op} cells`);
      assert.deepEqual(log, st.log, `case ${ci} step ${si} ${st.op} callee log`);
      assert.deepEqual(calls, st.calls.map((k) => [k[0], -1, k[2], k[3], k[4], k[5], k[6], k[7], k[8]]), `case ${ci} step ${si} ${st.op} SP_DrawSprite calls`);
      steps += 1;
    });
  }
  assert.ok(steps > 1500, `${steps} steps`);
  assert.ok(draws > 400 && drawnParts > 50 && doKeys > 5, `draws ${draws}, sprite draws ${drawnParts}, dispatches ${doKeys}`);
  void CUR4;
});
    });
  } finally {
    setActiveRoP4PatchPolicy(null);
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-room-drawmap.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    setActiveRoP4PatchPolicy(STRICT_ORIGINAL_ROP4_POLICY);
    await __suiteDescribe("rop4-parity-room-drawmap", async () => {
/** RoP4 Map::DrawMap @0xa9dfc op-stream parity: the whole native room frame plan
 *  (clear, DrawBgi, DrawMapImg, DrawObjects args, flash light, cursor, every
 *  camera-state effect arm, zoom spotlight, tone overlay, DrawTape bars) replayed
 *  against the ORIGINAL ARM routine under Unicorn with every graphics/sprite
 *  callee recorded (tools/rop-audit/rop4-room-cpu.py draw ->
 *  tests/fixtures/rop4-parity-room/drawmap-vectors.json). The camera cells after
 *  the call (the draw-side counters +0xbe/+0x68/+0xb0) must match too.
 *
 *  [P4-C28] The cover wipe's slot sprite against the original run with the REAL slot (SP_LoadSpriteRes(+0x28, df1528_0, df1492_0) as
 *  shipped code, B-S12 design Appendix A; `python tools/rop-audit/rop4-room-cpu.py cover` prints the table below): SpriteMgr::
 *  SP_DrawSprite_Res @0xca404 over noise (15 calls: the surface and the frame byte after the call) and nine op89 wipes frame by frame
 *  (Map::DrawMap + Camera::ProcCamera: the camera cells and the slot after every frame, the 400x240 surface on frames 0 and 2).
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'drawmap-vectors.json'), 'utf8'));

test('rop4 parity room drawmap: op stream + counters match Map::DrawMap for every sampled camera state', () => {
  let ops = 0;
  const seen = new Set();
  for (const [ci, c] of V.cases.entries()) {
    const fx = camera4FromBlock(createRoP4CameraFx(), Buffer.from(c.before, 'hex'));
    const got = drawMap4(fx, {
      lcdW: 400, lcdH: 240,
      frame: { x: 0, y: 0, w: 360, h: 240, cx: 180, cy: 120 },
      imageReady: true, drawCursor: c.drawCursor, cursor: { x: c.cursor[0], y: c.cursor[1] },
      coverWidth: c.coverWidth,
    });
    assert.deepEqual(got, c.ops, `case ${ci} state=${fx.state} img=${c.imgW}x${c.imgH}`);
    const after = Buffer.from(c.after, 'hex');
    assert.deepEqual(Array.from(camera4ToBlock(fx)), Array.from(after), `case ${ci} camera block after`);
    ops += got.length;
    seen.add(fx.state);
  }
  assert.ok(ops > 2000);
  assert.ok(seen.size >= 15, `states exercised: ${[...seen].sort((a, b) => a - b)}`);
});

// ------------------------------------------------------------------------------------------------------------------------ [P4-C28]
const A4 = path.join(ROOT, 'public', 'assets4');
const readPublic = async (url) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', String(url).replace(/^\//, '')), 'utf8'));
const COVER_DEF = (await loadRoP4SpriteDef(readPublic, `df${ROP4_COVER_SPRITE.def}_0`)).def;
const COVER_NAME = spriteResource(COVER_DEF, ROP4_COVER_SPRITE.img).containers[0];
const COVER = coverResource4(COVER_DEF, JSON.parse(fs.readFileSync(path.join(A4, 'images', `${COVER_NAME}.json`), 'utf8')));
const SCENARIO = JSON.parse(fs.readFileSync(path.join(A4, 'scenario.json'), 'utf8'));
const stagedBg = (bg) => JSON.parse(fs.readFileSync(path.join(A4, 'images', `df${0x1e4 + (bg < 128 ? bg : bg - 256)}_0.json`), 'utf8')).children[0];
const sha = (px) => crypto.createHash('sha256').update(Buffer.from(px.buffer, px.byteOffset, px.byteLength)).digest('hex');
const FRAME = { x: 0, y: 0, w: 360, h: 240, cx: 180, cy: 120 };

/** The generator's noise565 (tools/rop-audit/rop4-room-cpu.py): x = x * 1103515245 + 12345 (mod 2^31), pixel = (x >> 8) & 0xffff. */
function noise565(n, seed) {
  const out = new Uint16Array(n);
  let x = seed & 0x7fffffff;
  for (let i = 0; i < n; i += 1) {
    x = Number((BigInt(x) * 1103515245n + 12345n) & 0x7fffffffn);
    out[i] = (x >> 8) & 0xffff;
  }
  return out;
}

/** vm-rop4 cameraEnv4's slot model: SP_LoadSpriteRes @0xcb094 (a fresh load zeroes [cam+0x68], SP_LoadSprite @0xcad28) and
 *  ProcCamera's SP_FreeAll @0xa89b0 (the merger cleared, @0xca934). */
const slotEnv = (fx) => ({
  skip: false,
  loadCoverSprite() { if (fx.coverLoaded !== 1) { fx.coverLoaded = 1; fx.coverFrame = 0; } },
  freeCoverSprite() { fx.coverLoaded = 0; },
});

// [action, frame byte, x, y, frame byte after the call, sha256 of the surface] (Appendix A `sprite`)
const SPRITE_VECTORS = [
  [0, 0, 180, 120, 0, '887787ef75972f1633491870321a55b076022fe8896a9c92a7ad3d2b8345aa50'],
  [0, 1, 180, 120, 1, '7407e3002a9a2259d3d287b3905845de1c840d951b1420dfb780f35172e56951'],
  [1, 0, 180, 120, 0, 'fb0a7f0ba847df58fc037173ddca83f52614069df336569259113e108076feab'],
  [1, 1, 180, 120, 1, '3b9182b58396d7e276505838d8b8cbd4387e32772b3d3cafe41fd410c165b869'],
  [2, 0, 180, 120, 0, '53e12e5c1f93cf3b2a7f426869fffa70b52e479295824192978c5814ec90c945'],
  [2, 1, 180, 120, 1, '417e1c45b6ed0757a79f8cf966849d8fbb016b1c4f759263fe667e3bf6349788'],
  [3, 0, 180, 120, 0, '5a826e24dffd67d3bb42b3e9b54bd8820e12ba5336ab196b59c8770d618cb99c'],
  [3, 1, 180, 120, 1, 'da0b1a98f8209089199440aabf8307bd2753dd31ed7c393563f7f07db4dd4d8b'],
  [0, 1, 18, 0, 1, 'dcd99702b284ffd9ad96c464d0b7b15615f853cd66b8fbf44e6b7db797429ac9'],
  [1, 0, 342, 239, 0, '73a53cf852dcc55f92d1d77884f5c8aa7be74ef368f6578e9647bfafe94d9b00'],
  [2, 1, 0, 57, 1, '6ca8fe2fd0327e7c174e05169697ba01d7dad6cf92cc5c714b88dcd603177ebf'],
  [3, 0, 300, 200, 0, '62b2fcee832e2c59a36e1febbb20b9a9614b73dd4ef316910366a5b76aa8e371'],
  [2, 5, 100, 120, 0, '255d7aca50c36a99eb59b4d46f650cbe744f53a490e8c148a599dfe499145a49'],
  [3, 255, 250, 120, 0, 'ac20e9d5342b21a505b675f97e10c7334931041fd8c794f163f7c563718289c3'],
  [0, 2, 180, 30, 0, '9c67f3680ce1e867a1079d12a3ef1f5f55aec847a097cf04be4783c473a53a4e'],
];

// per frame: c = [state, +0xbe, +0xbc, +0x68, +0xc2] after Map::DrawMap, loaded = the slot after Camera::ProcCamera (absent on the
// last frame, which runs no ProcCamera), sha = the surface (frames 0 and 2 only) (Appendix A `seqs`)
const COVER_SEQS = [
  { sid: 1, out: 1, kind: 0, count: 5, frames: [
    { c: [5, 1, 5, 1, 0], loaded: 1, sha: 'f18bedb35127fb758da6a24f701a05e3a685a2f1682967a8fc9c3724f50d96cc' },
    { c: [5, 2, 4, 2, 0], loaded: 1 },
    { c: [5, 3, 3, 1, 0], loaded: 1, sha: '87e2c8a1d6de4cb9664d71bc366702c61d4cff8001e7f27a5d28229671b29850' },
    { c: [5, 4, 2, 2, 0], loaded: 1 },
    { c: [5, 5, 1, 1, 0], loaded: 1 },
    { c: [5, 6, 0, 2, 0], loaded: 0 },
    { c: [0, 6, 255, 2, 1] },
  ] },
  { sid: 1, out: 1, kind: 1, count: 5, frames: [
    { c: [5, 1, 5, 1, 0], loaded: 1, sha: 'f696a47664a6a68000b81100955c7683c215fe47505483c37ebc46b10e2ad197' },
    { c: [5, 2, 4, 2, 0], loaded: 1 },
    { c: [5, 3, 3, 1, 0], loaded: 1, sha: '55b3e56487bf296c36a8e7e4fcb113d1f9754f66e97191d9c7c1206964b6a623' },
    { c: [5, 4, 2, 2, 0], loaded: 1 },
    { c: [5, 5, 1, 1, 0], loaded: 1 },
    { c: [5, 6, 0, 2, 0], loaded: 0 },
    { c: [0, 6, 255, 2, 1] },
  ] },
  { sid: 1, out: 1, kind: 2, count: 5, frames: [
    { c: [5, 1, 5, 1, 0], loaded: 1, sha: 'f696a47664a6a68000b81100955c7683c215fe47505483c37ebc46b10e2ad197' },
    { c: [5, 2, 4, 2, 0], loaded: 1 },
    { c: [5, 3, 3, 1, 0], loaded: 1, sha: '735b8007bf7be1e4c8ede3ae3637b41161aeb74a69c6c802fe4865637244813e' },
    { c: [5, 4, 2, 2, 0], loaded: 1 },
    { c: [5, 5, 1, 1, 0], loaded: 1 },
    { c: [5, 6, 0, 2, 0], loaded: 0 },
    { c: [0, 6, 255, 2, 1] },
  ] },
  { sid: 1, out: 1, kind: 3, count: 5, frames: [
    { c: [5, 1, 5, 1, 0], loaded: 1, sha: 'f696a47664a6a68000b81100955c7683c215fe47505483c37ebc46b10e2ad197' },
    { c: [5, 2, 4, 2, 0], loaded: 1 },
    { c: [5, 3, 3, 1, 0], loaded: 1, sha: '6c3e11613ac3602b880e71aa0620e8efc745df0f060021dab45926e633cf72aa' },
    { c: [5, 4, 2, 2, 0], loaded: 1 },
    { c: [5, 5, 1, 1, 0], loaded: 1 },
    { c: [5, 6, 0, 2, 0], loaded: 0 },
    { c: [0, 6, 255, 2, 1] },
  ] },
  { sid: 1, out: 0, kind: 1, count: 5, frames: [
    { c: [6, 0, 5, 1, 0], loaded: 1, sha: '1795f531bc36c363b706bbc5a1e09e2d10235d3ca4f25726c1eddebfa6033762' },
    { c: [6, 0, 4, 2, 0], loaded: 1 },
    { c: [6, 0, 3, 1, 0], loaded: 1, sha: '5ebac6e2949b642aef18ee31c5cf3db88ee56f199f3b25648928ad8c30faf3a1' },
    { c: [6, 0, 2, 2, 0], loaded: 1 },
    { c: [6, 0, 1, 1, 0], loaded: 1 },
    { c: [6, 0, 0, 2, 0], loaded: 0 },
    { c: [0, 0, 255, 2, 0] },
  ] },
  { sid: 1, out: 0, kind: 2, count: 5, frames: [
    { c: [6, 0, 5, 1, 0], loaded: 1, sha: 'cd741594ca78872755f45674f21af9a053eb1f4e386fdbfb28190adef10567fa' },
    { c: [6, 0, 4, 2, 0], loaded: 1 },
    { c: [6, 0, 3, 1, 0], loaded: 1, sha: '6475dfc0a46fb67f35f2d0588b829315e8281d956590ac16f6258242bce28f2d' },
    { c: [6, 0, 2, 2, 0], loaded: 1 },
    { c: [6, 0, 1, 1, 0], loaded: 1 },
    { c: [6, 0, 0, 2, 0], loaded: 0 },
    { c: [0, 0, 255, 2, 0] },
  ] },
  { sid: 1, out: 0, kind: 3, count: 1, frames: [
    { c: [6, 0, 1, 1, 0], loaded: 1, sha: 'f2ce641ed39c5cd6066f7798f9737c9965d2cd31819007e6e3fa77945db43da4' },
    { c: [6, 0, 0, 2, 0], loaded: 0 },
    { c: [0, 0, 255, 2, 0], sha: 'f696a47664a6a68000b81100955c7683c215fe47505483c37ebc46b10e2ad197' },
  ] },
  { sid: 0, out: 1, kind: 2, count: 2, frames: [
    { c: [5, 1, 2, 1, 0], loaded: 1, sha: '9bd0e3693706106f20b40e2492c3d2f299151f220b6896d12b7b338a04282d87' },
    { c: [5, 2, 1, 2, 0], loaded: 1 },
    { c: [5, 3, 0, 1, 0], loaded: 0, sha: '9bd0e3693706106f20b40e2492c3d2f299151f220b6896d12b7b338a04282d87' },
    { c: [0, 3, 255, 1, 1] },
  ] },
  { sid: 0, out: 0, kind: 0, count: 5, frames: [
    { c: [6, 0, 5, 1, 0], loaded: 1, sha: '952da9144ef1ab39d5dd47056c2ec60ffec95f75c98c5b3467f88067e8e06382' },
    { c: [6, 0, 4, 2, 0], loaded: 1 },
    { c: [6, 0, 3, 1, 0], loaded: 1, sha: 'fe4911fe609312734dc2ff4f84bbd7ddffce86cdf2d0bd8169ded5d1281f434a' },
    { c: [6, 0, 2, 2, 0], loaded: 1 },
    { c: [6, 0, 1, 1, 0], loaded: 1 },
    { c: [6, 0, 0, 2, 0], loaded: 0 },
    { c: [0, 0, 255, 2, 0] },
  ] },
];

test('rop4 parity room drawmap [P4-C28]: the staged wipe slot is df1528_0 (4 actions of 2 sequences) over df1492_0 (one 58 x 120 child)', () => {
  assert.equal(COVER_NAME, 'df1492_0', 'one relative image: the container id is the image id itself (SP_LoadSpriteRes @0xcb0f4-@0xcb10c)');
  assert.deepEqual(COVER_DEF.actions.map((_, a) => spMaxFrame(COVER_DEF, a, 0)), [1, 1, 1, 1]);
  assert.deepEqual([COVER.children.length, COVER.children[0].w, COVER.children[0].h], [1, 58, 120]);
  assert.equal(roomSpriteRes4({ coverLoaded: 1 }, COVER).coverWidth, 58, 'DrawMap @0xaa458: u16 [getGbm([cam+0x6c], 0)] (unicorn: 58)');
  assert.equal(roomSpriteRes4({ coverLoaded: 0 }, COVER).coverWidth, 0, 'no slot, no width');
  assert.equal(roomSpriteRes4({ coverLoaded: 1 }, null).coverWidth, 0, 'art not fetched (yet)');
});

test('rop4 parity room drawmap [P4-C28]: SP_DrawSpriteEff stores an out-of-range frame byte back as 0 before DrawMap\'s ++ (@0xc9f8c-@0xc9fa0)', () => {
  const max = (slot) => (slot === 0x28 ? 1 : null);
  for (const [before, drawn] of [[0, 0], [1, 1], [2, 0], [5, 0], [0x7f, 0], [0x80, 0], [0xff, 0]]) {
    const fx = { coverFrame: before };
    assert.equal(spriteResFrame4(fx, 'coverFrame', { spriteMaxFrame: max }, 0x28, 2, 0), drawn, `byte ${before}`);
    assert.equal(fx.coverFrame, drawn, `byte ${before} stored back`);
  }
  const fx = { coverFrame: 5, spriteFrame2: 5 };
  assert.equal(spriteResFrame4(fx, 'coverFrame', {}, 0x28, 2, 0), null, 'no hook: the stubbed callee of the op-plan vectors');
  assert.equal(spriteResFrame4(fx, 'spriteFrame2', { spriteMaxFrame: max }, 0x70, 2, 0), null, 'an unloaded slot: the null-merger exit @0xc9f64');
  assert.equal(spriteResFrame4(fx, 'coverFrame', { spriteMaxFrame: max }, 0x28, 2, -1), null, 'dir < 0 (@0xc9f68)');
  assert.deepEqual([fx.coverFrame, fx.spriteFrame2], [5, 5]);
  // through the plan: state 5, kind 2, byte 5 -> the call draws 0, DrawMap's ++ leaves 1
  const cam = createRoP4CameraFx();
  initCameraVar4(cam, { lcdW: 400, lcdH: 240, imgW: 324, imgH: 240 });
  Object.assign(cam, { state: 5, kind: 2, step: 64, zoomPhase: 2, coverFrame: 5 });
  const frames = [];
  const ops = drawMap4(cam, {
    lcdW: 400, lcdH: 240, frame: FRAME, imageReady: true, drawCursor: false, cursor: { x: 0, y: 0 },
    coverWidth: 58, spriteMaxFrame: max, spriteFrames: frames,
  });
  assert.deepEqual(frames, [0]);
  assert.equal(cam.coverFrame, 1);
  assert.deepEqual(ops.find((o) => o[0] === 'spriteRes'), ['spriteRes', 0x28, 2, 0, 0x68, 70, 120, 0x12, -1, -1]);
  assert.deepEqual(ops.filter((o) => o[0] === 'fillRectA')[1], ['fillRectA', 18, 0, 70, 240, 0xff000000], 'prod 128 - width 58');
});

test('rop4 parity room drawmap [P4-C28]: SP_DrawSprite_Res @0xca404 of the loaded slot paints the original surface byte for byte (15 calls over noise)', () => {
  const bg = noise565(400 * 240, 4242);
  const fx = { coverLoaded: 1, coverFrame: 0 };
  const slot = roomSpriteRes4(fx, COVER);
  for (const [action, frame, x, y, after, want] of SPRITE_VECTORS) {
    fx.coverFrame = frame;
    const drawn = spriteResFrame4(fx, 'coverFrame', { spriteMaxFrame: slot.spriteMaxFrame }, 0x28, action, 0);
    assert.equal(fx.coverFrame, after, `action ${action} byte ${frame}: the byte after the call`);
    const fb = { w: 400, h: 240, px: Uint16Array.from(bg) };
    slot.spriteRes(fb, ['spriteRes', 0x28, action, 0, 0x68, x, y, 0x12, -1, -1], drawn);
    assert.equal(sha(fb.px), want, `action ${action} byte ${frame} at (${x}, ${y})`);
    assert.equal(slot.receipt().painted, true);
  }
});

test('rop4 parity room drawmap [P4-C28]: nine op89 wipes frame by frame equal the original (cells and slot every frame, the surface on frames 0 and 2)', () => {
  let surfaces = 0;
  for (const s of COVER_SEQS) {
    const bg = SCENARIO.scenes[s.sid].header.bg;
    const [w, h] = ROP4_BG_DIMS.get(bg & 0xff);
    const bgChild = stagedBg(bg);
    const fx = createRoP4CameraFx();
    initCameraVar4(fx, { lcdW: 400, lcdH: 240, imgW: w, imgH: h });
    fx.coverFrame = 7; // a stale byte: the fresh slot load zeroes it
    const env = slotEnv(fx);
    setEffCover4(fx, env, s.out === 1, s.kind, s.count);
    s.frames.forEach((want, i) => {
      const tag = `scene ${s.sid} cover-${s.out ? 'out' : 'in'} kind ${s.kind} count ${s.count} frame ${i}`;
      const slot = roomSpriteRes4(fx, COVER);
      const room = paintRoom4({ fx, bgChild, coverWidth: slot.coverWidth, spriteMaxFrame: slot.spriteMaxFrame, spriteRes: slot.spriteRes });
      assert.deepEqual([fx.state & 0xff, fx.zoomPhase, fx.count, fx.coverFrame, fx.covered], want.c, `${tag}: state / +0xbe / +0xbc / +0x68 / +0xc2`);
      if (want.sha) {
        assert.equal(sha(room.fb.px), want.sha, `${tag}: surface`);
        surfaces += 1;
      }
      if (want.loaded !== undefined) {
        procCamera4(fx, env);
        assert.equal(fx.coverLoaded, want.loaded, `${tag}: the slot after ProcCamera`);
      }
    });
  }
  assert.equal(surfaces, 18);
});

test('rop4 parity room drawmap [P4-C28]: Map::DrawTape @0xa9608 and GameFrame::PreRender @0x96664 rects', () => {
  assert.deepEqual(drawTapeRects4(FRAME, 324, 240), [[[0, 0, 18, 240], [342, 0, 20, 240]]]);
  assert.deepEqual(drawTapeRects4(FRAME, 360, 206), [[[0, 0, 360, 17], [0, 223, 360, 17]]]);
  assert.deepEqual(drawTapeRects4(FRAME, 360, 240), []);
  assert.deepEqual(outOfFrameRects4(FRAME, { w: 400, h: 240 }), [[360, 0, 40, 240]]);
  assert.deepEqual(outOfFrameRects4({ x: 0, y: 0, w: 360, h: 200 }, { w: 400, h: 240 }), [[360, 0, 40, 240], [0, 200, 400, 40]]);
});
    });
  } finally {
    setActiveRoP4PatchPolicy(null);
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-room-evtfx.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    setActiveRoP4PatchPolicy(STRICT_ORIGINAL_ROP4_POLICY);
    await __suiteDescribe("rop4-parity-room-evtfx", async () => {
      const change255Alpha4 = __imp_11_change255Alpha4;
/** RoP4 native-parity pins - the EventMgr screen tone / mosaic lane (map-effects area):
 *  EventMgr::SetPTone @0x7de60, ChangePTone @0x7df30, SetSTone @0x7df98, ChangeSTone @0x7e06c,
 *  SetMosaic @0x7e738 and the per-frame EventMgr::ProcEvt @0x7e0e0, plus the PostRender / PreRender draw
 *  sites (@0x8a55c pTone, @0x8a5e4 mosaic, @0x8a9fc sTone).
 *
 *  Golden vectors: tests/fixtures/rop4-parity-room/evtfx-vectors.json from
 *  tools/rop-audit/rop4-evtfx-cpu.py (Unicorn, 500 seeded sequences, nothing stubbed). After EVERY call the
 *  EventMgr cells +0x750..+0x77f must equal src/game/rop4/evtfx4.js.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const VEC = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'evtfx-vectors.json'), 'utf8'));
const hex = (b) => Buffer.from(b).toString('hex');

function replayEvtFxCase(c) {
  const fx = E.createEvtFx4();
  let skip = 0;
  const trace = [];
  for (const [name, ...a] of c.ops) {
    switch (name) {
      case 'skip': skip = a[0]; break;
      case 'poke': fx.w8(a[0], a[1]); break;
      case 'loop': for (let i = 0; i < a[0]; i += 1) E.evtProcEvt4(fx, skip !== 0); break;
      case 'EventMgr::SetPTone': E.evtSetPTone4(fx, skip !== 0, a[0], a[1] >>> 0, a[2], a[3], a[4]); break;
      case 'EventMgr::SetSTone': E.evtSetSTone4(fx, skip !== 0, a[0], a[1] >>> 0, a[2], a[3], a[4]); break;
      case 'EventMgr::ChangePTone': E.evtChangePTone4(fx, skip !== 0, a[0], a[1], a[2]); break;
      case 'EventMgr::ChangeSTone': E.evtChangeSTone4(fx, skip !== 0, a[0], a[1], a[2]); break;
      case 'EventMgr::SetMosaic': E.evtSetMosaic4(fx, skip !== 0, a[0], a[1]); break;
      default: throw new Error(`no JS twin for ${name}`);
    }
    trace.push([name, hex(fx.bytes)]);
  }
  return trace;
}

test('native words: the tone / mosaic routines and their draw sites', () => {
  assert.equal(crypto.createHash('sha256').update(BIN).digest('hex'), VEC.source.sha256);
  assert.equal(u32(0x7e0e0), 0xe5d03768, 'ProcEvt: ldrb r3,[r0,#0x768] (the state byte)');
  assert.equal(u32(0x7e738), 0xe5d037c5, 'SetMosaic: ldrb r3,[r0,#0x7c5] (the skip byte)');
  assert.equal(u32(0x86e68), 0xe5d437c5, 'TickMovie hold tail: ldrb r3,[r4,#0x7c5] (eats the skip byte BEFORE ProcEvt)');
  assert.equal(u32(0x86e7c), 0xebffdc97, 'TickMovie hold tail: bl EventMgr::ProcEvt');
  assert.equal(u32(0x86e58), 0xe5d43776, 'TickMovie case 95: ldrb r3,[r4,#0x776] (the frame gate)');
  assert.equal(u32(0x7e1a8), 0xe5d037c5, 'ProcEvt mosaic arm: ldrb r3,[r0,#0x7c5] (zeroes the gate ONLY when skipping)');
  assert.equal(u32(0x7e1b4), 0x15c03776, 'ProcEvt mosaic arm: strbne r3,[r0,#0x776]');
  assert.equal(u32(0x7e270), 0xe5d02767, 'ProcEvt sTone change: ldrb r2,[r0,#0x767] (the pTone step - native quirk)');
  assert.equal(u32(0x8a55c), 0xe5d4375c, 'PostRender: ldrb r3,[r4,#0x75c] (pTone over the UI)');
  assert.equal(u32(0x8a5e4), 0xe5d4c774, 'PostRender: ldrb ip,[r4,#0x774] (mosaic last)');
  assert.equal(u32(0x8a61c), 0xeb004c19, 'PostRender: bl GrpMgr::ProdLcdMosaic');
  assert.equal(u32(0x8a9fc), 0xe5d43769, 'PreRender: ldrb r3,[r4,#0x769] (sTone straight after Map::DrawMap)');
});

test('evtfx4 replays every native tone / mosaic vector exactly', () => {
  assert.ok(VEC.cases.length >= 500);
  let steps = 0;
  for (const c of VEC.cases) {
    const trace = replayEvtFxCase(c);
    const dig = crypto.createHash('sha256').update(JSON.stringify(trace)).digest('hex').slice(0, 16);
    if (dig !== c.digest) assert.fail(`${c.label}: trace differs from the ARM code (digest ${c.digest} vs ${dig})`);
    steps += trace.length;
  }
  assert.ok(steps > 10000, `exercised ${steps} native calls`);
});

// ---- GrpMgr::ProdLcdMosaic @0x9d688 (PostRender @0x8a61c) on a real 400x240 565 surface ----

const MOSAIC = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'mosaic-vectors.json'), 'utf8'));

function noise(seed, fb) {
  let s = (seed >>> 0) || 1;
  for (let i = 0; i < fb.px.length; i += 1) {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    fb.px[i] = s >>> 16;
  }
}

test('native words: ProdLcdMosaic (UM_Rand sx then sy; idivmod w % block; the rect clip)', () => {
  assert.equal(u32(0x9d688), 0xe92d4ff0, 'push {r4-fp, lr}');
  assert.equal(u32(0x9d6dc), 0xeb010cf5, 'bl __aeabi_idivmod (w % block)');
  assert.equal(u32(0x9d6ec), 0xeb010cf1, 'bl __aeabi_idivmod (h % block)');
  assert.equal(u32(0x9d704), 0xeb00d458, 'bl UtilMgr::UM_Rand (sx, 0..w%block-1)');
  assert.equal(u32(0x9d71c), 0xeb00d452, 'bl UtilMgr::UM_Rand (sy, 0..h%block-1)');
  assert.equal(u32(0x9da58), 0xe3a00000, 'remainder-free arm: UM_Rand(0, block >> 2) (@0x9da5c asr r1,r5,#2)');
  assert.equal(u32(0x9d904), 0xe5940008, 'ldr r0,[r4,#8]: the clip context, set only when a remainder exists');
});

test('mosaic4 replays GrpMgr::ProdLcdMosaic bit for bit (surface sha256 + the UM_Rand sequence)', () => {
  assert.ok(MOSAIC.cases.length >= 160);
  for (const [ci, c] of MOSAIC.cases.entries()) {
    const fb = createSurface4(400, 240);
    noise(c.seed, fb);
    let rng = c.rng >>> 0;
    const log = [];
    const rand = (lo, hi) => {
      rng = (Math.imul(rng, 0x41c64e6d) + 0x3039) >>> 0;
      const v = lo + ((rng >>> 16) % (hi - lo + 1));
      log.push([lo, hi, v]);
      return v;
    };
    const [x, y, w, h] = c.rect;
    mosaic4(fb, x, y, w, h, c.block, rand);
    assert.deepEqual(log, c.rands, `case ${ci} rand sequence`);
    const sha = crypto.createHash('sha256').update(Buffer.from(fb.px.buffer, fb.px.byteOffset, fb.px.byteLength)).digest('hex');
    assert.equal(sha, c.sha256, `case ${ci} rect ${c.rect} block ${c.block}`);
  }
});

// ---- EventMgr::PostRender @0x8a464 / PreRender @0x8a924: the planned tone / mosaic draw calls ----

const DRAW = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'evtfx-draw-vectors.json'), 'utf8'));

function planToCalls(ops) {
  return ops.map((o) => {
    if (o.op === 'fillAlpha') return ['fillA', o.x, o.y, o.w, o.h, hexColorAlpha4(change255Alpha4(o.alphaPct), o.color)];
    if (o.op === 'fillBlend') return ['fillB', o.x, o.y, o.w, o.h, o.mode, hexColorAlpha4(0xff, o.color)];
    if (o.op === 'fillBlendAlpha') return ['fillB', o.x, o.y, o.w, o.h, o.mode, hexColorAlpha4(change255Alpha4(o.alphaPct), o.color)];
    return ['mosaic', o.x, o.y, o.w, o.h, o.block];
  });
}

test('the tone / mosaic draw plans equal the calls the ARM PostRender / PreRender make (cells + camera view rect randomised)', () => {
  assert.ok(DRAW.cases.length >= 400);
  let calls = 0;
  for (const [ci, c] of DRAW.cases.entries()) {
    const fx = E.createEvtFx4();
    Buffer.from(c.cells, 'hex').forEach((v, i) => { fx.bytes[i] = v; });
    const view = { x: c.view[0], y: c.view[1], w: c.view[2], h: c.view[3] };
    // PostRender: pTone over the UI @0x8a55c, the mosaic last @0x8a5e4
    const post = planToCalls([...E.evtPToneOps4(fx, view), ...E.evtMosaicOps4(fx, view)]);
    assert.deepEqual(post, c.post, `case ${ci} PostRender`);
    // PreRender: the full-LCD black clear @0x8a9a8, then the sTone straight after Map::DrawMap @0x8a9fc
    const pre = [['fillA', 0, 0, 400, 240, 0xff000000], ...planToCalls(E.evtSToneOps4(fx, view))];
    assert.deepEqual(pre, c.pre, `case ${ci} PreRender`);
    calls += post.length + pre.length;
  }
  assert.ok(calls > 800);
});
    });
  } finally {
    setActiveRoP4PatchPolicy(null);
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-room-frames.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-room-frames", async () => {
/** RoP4 room frame parity: for every scene 0..171 the native `Scene::LoadScene` +
 *  `Map::DrawMap @0xa9dfc` (Unicorn, zeroed GameData, no object shown, no cursor)
 *  must produce the same camera block and the same 400x240 RGB565 surface as
 *  `initCameraVar4` + `drawMap4` + `runMapOps4` over the STAGED room photo
 *  (tools/rop-audit/rop4-room-cpu.py frames -> tests/fixtures/rop4-parity-room/
 *  frames-vectors.json). Also re-derives src/resources/rop4/bgdims.js from the
 *  native camera geometry and the staged images.
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const A4 = path.join(ROOT, 'public', 'assets4');
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'frames-vectors.json'), 'utf8'));
const scenario = JSON.parse(fs.readFileSync(path.join(A4, 'scenario.json'), 'utf8'));

const headerOf = (sid) => (sid < 172 ? scenario.scenes[sid] : scenario.systemBanks.find((b) => b.assetId === sid + 172)).header;

const stagedBg = (bg) => {
  const asset = 0x1e4 + (bg < 128 ? bg : bg - 256);
  const doc = JSON.parse(fs.readFileSync(path.join(A4, 'images', `df${asset}_0.json`), 'utf8'));
  return doc.children[0];
};

test('rop4 parity room frames: bgdims table = staged photo size = native camera geometry', () => {
  for (const [bg, [w, h]] of ROP4_BG_DIMS) {
    const c = stagedBg(bg);
    assert.deepEqual([c.w, c.h], [w, h], `bg ${bg}`);
  }
  for (const [sid, v] of Object.entries(V.scenes)) {
    if (v.error) continue;
    const bg = headerOf(Number(sid)).bg;
    const [w, h] = ROP4_BG_DIMS.get(bg & 0xff);
    const fx = createRoP4CameraFx();
    initCameraVar4(fx, { lcdW: 400, lcdH: 240, imgW: w, imgH: h });
    const native = Buffer.from(v.cam, 'hex');
    const port = Buffer.from(camera4ToBlock(fx));
    // geometry cells only (the effect cells are later per-frame state)
    for (const off of [0x06, 0x08, 0x0a, 0x0c, 0x0e, 0x10, 0x12, 0x14, 0x16, 0x18, 0x26, 0x27]) {
      assert.equal(port.readUInt16LE(off), native.readUInt16LE(off), `scene ${sid} cam+0x${off.toString(16)}`);
    }
  }
});

test('rop4 parity room frames: every scene with no object shown paints the native surface byte for byte', () => {
  let compared = 0; let withSprites = 0;
  for (const [sid, v] of Object.entries(V.scenes)) {
    if (v.error) continue;
    if (v.sprites > 0) { withSprites += 1; continue; }
    const bg = headerOf(Number(sid)).bg;
    const [w, h] = ROP4_BG_DIMS.get(bg & 0xff);
    const fx = createRoP4CameraFx();
    initCameraVar4(fx, { lcdW: 400, lcdH: 240, imgW: w, imgH: h });
    const map = { imgW: w, imgH: h, bgColor: 0 };
    const ops = drawMap4(fx, {
      lcdW: 400, lcdH: 240, frame: { x: 0, y: 0, w: 360, h: 240, cx: 180, cy: 120 },
      imageReady: true, drawCursor: false, cursor: { x: 0, y: 0 }, coverWidth: 0,
    });
    const fb = createSurface4(400, 240);
    fb.px.fill(0x1234);
    runMapOps4(fb, ops, fx, map, { bgImage: stagedChildToBlitImage4(stagedBg(bg)) });
    const sha = crypto.createHash('sha256').update(Buffer.from(fb.px.buffer, fb.px.byteOffset, fb.px.byteLength)).digest('hex');
    assert.equal(sha, v.sha256, `scene ${sid} frame`);
    compared += 1;
  }
  assert.ok(compared > 100, `compared ${compared} scenes (${withSprites} draw sprites natively)`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-room-objects.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-room-objects", async () => {
/** RoP4 room objects parity: for scenes that carry colAni / ncolAni objects, random
 *  GameData show + motion bits are loaded by `Scene::ObjectAutoSet @0xa7ba0` and
 *  `Objects::DrawObjects @0xbc4bc` runs 10 frames over noise (Unicorn,
 *  tools/rop-audit/rop4-room-cpu.py objects). The JS object runtime
 *  (src/render/rop4/objectrt.js) must produce the same 400x240 RGB565 surface
 *  (sha256 per frame) and the same record block (show / action / dir / stop / frame)
 *  after every frame.
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const A4 = path.join(ROOT, 'public', 'assets4');
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'objects-vectors.json'), 'utf8'));
const scenario = JSON.parse(fs.readFileSync(path.join(A4, 'scenario.json'), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(path.join(A4, 'maps.json'), 'utf8'));
const mapByFile = new Map(mapsJson.maps.map((e) => [Number(/^df(\d+)_0$/.exec(e.name)[1]), e.map]));

const defCache = new Map();
function loadDef(id) {
  if (defCache.has(id)) return defCache.get(id);
  let def = null;
  for (const dir of ['defs', path.join('rest', 'defs')]) {
    const f = path.join(A4, dir, `df${id}_0.json`);
    if (fs.existsSync(f)) {
      def = parseRoP4SpriteDef(new Uint8Array(Buffer.from(JSON.parse(fs.readFileSync(f, 'utf8')).payloadB64, 'base64')));
      break;
    }
  }
  defCache.set(id, def);
  return def;
}
const imgCache = new Map();
function noise565(n, seed) {
  const out = new Uint16Array(n);
  let x = seed & 0x7fffffff;
  for (let i = 0; i < n; i += 1) {
    x = Number((BigInt(x) * 1103515245n + 12345n) & 0x7fffffffn);
    out[i] = (x >> 8) & 0xffff;
  }
  return out;
}

const recFields = (hex, i) => {
  const b = Buffer.from(hex.slice(i * 56, i * 56 + 56), 'hex');
  return {
    x: b.readInt16LE(0), y: b.readInt16LE(2), imgIdx: b.readUInt16LE(4), type: b[6], show: b[0xa],
    action: b[0x16], dir: b[0x17], stop: b[0x18], frame: b[0x19],
  };
};

function check(rt, kindName, recs, hex, where) {
  recs.forEach((r, i) => {
    const n = recFields(hex, i);
    assert.deepEqual(
      { x: r.x, y: r.y, imgIdx: r.imgIdx, type: r.kind, show: r.show, action: r.action & 0xff, dir: r.dir & 0xff, stop: r.stop & 0xff, frame: r.frame & 0xff },
      n, `${where} ${kindName}[${i}]`,
    );
  });
  void rt;
}

test('rop4 parity room objects: ObjectAutoSet records and DrawObjects frames match the ARM code', () => {
  let frames = 0; let drawnFrames = 0; let variants = 0;
  for (const v of V.variants) {
    if (v.error) continue;
    const rec = scenario.scenes[v.scene];
    const mapFile = mapByFile.get(v.mapFile);
    const bg = rec.header.bg & 0xff;
    const [bw, bh] = ROP4_BG_DIMS.get(bg);
    const fx = createRoP4CameraFx();
    initCameraVar4(fx, { lcdW: 400, lcdH: 240, imgW: bw, imgH: bh });
    fx.curX = v.cur[0]; fx.curY = v.cur[1];
    const rt = createObjects4({
      colAni: colAniOf(mapFile), ncolAni: ncolAniOf(mapFile),
      counts: v.counts,
      bits: {
        showCol: (i) => v.bits.showCol[i], motCol: (i) => v.bits.motCol[i],
        showNc: (i) => v.bits.showNc[i], motNc: (i) => v.bits.motNc[i],
      },
    });
    const where = `scene ${v.scene}`;
    assert.deepEqual([...buildObjectTables4(mapFile).counts], v.counts, `${where} [map+0..4] counts`);
    check(rt, 'col', rt.col, v.init.col, `${where} init`);
    check(rt, 'ncol', rt.ncol, v.init.ncol, `${where} init`);
    const px = noise565(400 * 240, v.noiseSeed);
    const noiseCopy = Uint16Array.from(px);
    const fb = new Fb565(400, 240, px);
    const env = makeObjectEnv4({
      fb,
      defOf: (kind, imgIdx) => loadDef((kind === 1 ? 938 : 1361) + imgIdx),
      docOf: (name) => JSON.parse(fs.readFileSync(path.join(A4, 'images', `${name}.json`), 'utf8')),
      imageCache: imgCache,
    });
    const gfx = env.gfx;
    v.frames.forEach((f, fi) => {
      px.set(noiseCopy);
      gfx.reset();
      const n = drawObjects4(rt, fx, { offX: v.args[0], offY: v.args[1], right: v.args[2], bottom: v.args[3], kindArg: v.args[4], alpha: v.args[5] }, env);
      const sha = crypto.createHash('sha256').update(Buffer.from(px.buffer, px.byteOffset, px.byteLength)).digest('hex');
      assert.equal(sha, f.sha256, `${where} variant frame ${fi} surface`);
      check(rt, 'col', rt.col, f.col, `${where} frame ${fi}`);
      check(rt, 'ncol', rt.ncol, f.ncol, `${where} frame ${fi}`);
      frames += 1;
      if (n > 0) drawnFrames += 1;
    });
    variants += 1;
  }
  assert.ok(variants > 1, `${variants} variants`);
  assert.ok(drawnFrames > 5, `${drawnFrames}/${frames} frames drew sprite parts`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-saves-achievement.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-saves-achievement", async () => {
/** Pack-4 native parity — the three achievement bars (audit 2026-10-01, `[rop4-parity-saves]`).
 *
 *  Vectors: `tools/rop-audit/rop4-achievement-cpu.py` -> `tests/fixtures/rop4-parity-saves/achievement-vectors.json`: the
 *  SHIPPED ColEnd (5,8) / Keyword (5,7) / Mission (5,9) frames under Unicorn (GameImpl::update + SDKCanvas::paint, the real
 *  UI scene) over a spread of collection states; the bar's GrpMgr::DrawImage calls (record, x, y) and the cells it read.
 *
 *  Facts pinned:
 *   - segment 0 is the HEAD cap df2185_0, 1..budget-2 the df2186_0 fill, the last (i != 0) the df2187_0 tail; a budget of 1
 *     is the head alone — unreachable, the smallest budget is 2 (`cmp r3,#0 / bne` @0xd3724 / @0x52778 / @0xa6474, `cmp r5,sb` @0xd36c0) — the port tiled a fill at 0;
 *   - all three bars sit at (106 + 10 + i, 42 + 31): component 8's live position + 0xa / 0x1f;
 *   - budget = ((attain * 100) / total) * 216 / 100 (idiv then the 0x51eb851f magic; Mission total 24 via 0x2aaaaaab);
 *   - the Keyword bar's attainment is the OPEN count: ANY non-zero 2-bit field (GetCountAllOpenKeyword @0x90838 `tst r2,#3`),
 *     known AND read-marked — the port's `known` counted field 1 only.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/rop4-parity-saves/achievement-vectors.json'), 'utf8'));
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets4/content.json'), 'utf8'));

const asSegs = (bar) => bar.map(([rec, x, y]) => [rec, x, y]);
const portSegs = (layout) => layout.segments.map((s) => [s.asset, s.x, s.y]);

for (const [frame, key, total] of [['colend', 'colend', 40], ['keyword', 'keyword', 200], ['mission', 'mission', 24]]) {
  test(`Unicorn: the ${frame} bar replays ${V[key].length} states (budget, head / fill / tail assets, positions)`, () => {
    const anchor = achievementBarAnchor(frame);
    assert.deepEqual([anchor.x, anchor.y], [106, 42], 'component 8 live position');
    for (const v of V[key]) {
      assert.equal(v.cells.total, total, `${frame} n=${v.n} total cell`);
      const layout = buildAchievementBarSegments({ scalar: v.cells.attain, total, anchorX: anchor.x, anchorY: anchor.y, head: true });
      assert.equal(layout.budget, v.bar.length, `${frame} n=${v.n} budget`);
      assert.deepEqual(portSegs(layout), asSegs(v.bar), `${frame} n=${v.n} draw calls`);
      assert.equal(calculateAchievementBudget(v.cells.attain, total), v.bar.length);
    }
    // the smallest non-zero budget is 2 (one percent = 2 px): head + tail; a budget of 1 is unreachable natively
    assert.deepEqual(buildAchievementBarSegments({ scalar: 2, total: 200, head: true }).segments.map((s) => s.asset), ['df2185_0', 'df2187_0']);
    assert.equal(buildAchievementBarSegments({ scalar: 1, total: 40 }).segments[0].asset, 'df2186_0', 'the battle gauge strip keeps a fill at 0');
  });
}

test('the frame plans carry the head cap and the Mission frame\'s own count cell reaches 24 through the all-set chain', () => {
  const plan = planAchievementBarForFrame('colend', { unlocked: 17, total: 40 });
  assert.equal(plan.headAsset, 'df2185_0');
  assert.equal(plan.segments[0].asset, 'df2185_0');
  assert.equal(plan.segments.at(-1).asset, 'df2187_0');
  assert.equal(plan.headCount + plan.fillCount + plan.tailCount, plan.budget);
  const m23 = V.mission.find((v) => v.n === 23);
  assert.equal(m23.cells.attain, 24, '23 set missions chain to mission 23 (SetMissionSwitch @0x92a48): 24 cells, full bar');
  assert.equal(m23.bar.length, 216);
});

test('Unicorn: the Keyword bar counts ANY non-zero field (known + read-marked), not field 1 alone', () => {
  const keywords = CONTENT.keywords;
  for (const v of V.keyword) {
    // rebuild a bank with n entries carrying the recorded state mix
    const fields = new Array(200).fill(0);
    const mix = [];
    for (const [s, c] of Object.entries(v.states)) for (let i = 0; i < c; i += 1) mix.push(Number(s));
    mix.forEach((state, i) => { fields[i * Math.floor(200 / Math.max(1, mix.length))] = state; });
    const frame = buildKeywordFrame({ fieldOf: (id) => fields[id], keywords, page: 0 });
    assert.equal(frame.achievement.scalar, v.cells.attain, `n=${v.n}: bar scalar = open count`);
    assert.equal(frame.achievement.budget, v.bar.length, `n=${v.n}: bar length`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-saves-common.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-saves-common", async () => {
/** Pack-4 native parity — the COMMON (global collection) record, the mission / minimap / ending switch
 *  writers, the K record, New Game / Continue / delete-data semantics (audit 2026-10-01,
 *  `[rop4-parity-saves]`).
 *
 *  Every behaviour is pinned to the ARM words of `.analysis/rop4/native/libroomofprey4.arm32` (symbol +
 *  address) and, where the routine can run, to the Unicorn vectors of `tools/rop-audit/rop4-common-cpu.py`
 *  (`tests/fixtures/rop4-parity-saves/common-vectors.json`): the real FS_SaveCommonDGameData /
 *  FS_LoadCommonDGameData / FS_InitCommonDGameData, GameData::SetMissionSwitch / SetSwitchEnd /
 *  SetMiniMapSwitch and the three counter routines (Cursor::PressOkKey, GameFrame::SelectMenu,
 *  QuickSave::Init) execute under Unicorn.
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => BIN.readUInt32LE(va); // .text: file offset == VA
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const fx = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-saves', 'common-vectors.json'), 'utf8'));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));

const memStorage = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(String(k), String(v)); },
    removeItem: (k) => { m.delete(k); },
    keys: () => [...m.keys()],
  };
};
const synthMap = (id, funcHex) => ({
  id, imageId: 0, doors: [],
  functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
  conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
  strings: { count: 0, entries: [] },
});
const freshSession = (maps = [synthMap(950, '11')]) => new RoP4GameSession({
  maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: { id: 4 }, clearCount: 0,
});

/* ============================ 1. the record: words + vectors ============================ */

test('native: the Common record is 0x6a bytes with the pinned lane offsets (FS_SaveCommonDGameData @0x8e26c)', () => {
  // `mov r2,#0x6a @0x8d4d0` (read size) / `mov r2,#0x6a @0x8e378` (write size) / `mov r1,#0x6a @0x8e35c` (DES length).
  assert.equal(u32(0x8d4d0), 0xe3a0206a);
  assert.equal(u32(0x8e378), 0xe3a0206a);
  assert.equal(u32(0x8e35c), 0xe3a0106a);
  // the endings lane: `mov r2,#0xb @0x8e2ac`, source gd+0x100 (`add r1,r1,#0x100 @0x8e2b8`), dest rec+1.
  assert.equal(u32(0x8e2ac), 0xe3a0200b);
  assert.equal(u32(0x8e2b8), 0xe2811c01);
  assert.equal(u32(0x8e2c0), 0xe2840001, 'add r0,r4,#1');
  // profile 0x17 B @ rec+0x13 from gd+0x2ce; keyword 0x33 B @ rec+0x2a from gd+0x10b; minimap 0xa B @ rec+0x5d from gd+0x16ae.
  assert.equal(u32(0x8e2dc), 0xe2840013);
  assert.equal(u32(0x8e2e8), 0xe3a02017);
  assert.equal(u32(0x8e310), 0xe3a02033);
  assert.equal(u32(0x8e314), 0xe284002a);
  assert.equal(u32(0x8e328), 0xe3a0200a);
  assert.equal(u32(0x8e32c), 0xe284005d);
  // the three counters + the completion percent: strb [sp,#0x67/0x68/0x69] from gd+0x192b/c/d (0x1900+0x2b..0x2d).
  assert.equal(u32(0x8e354), 0xe5cd1067);
  assert.equal(u32(0x8e360), 0xe5cd2068);
  assert.equal(u32(0x8e368), 0xe5cd3069);
  for (const [name, spec] of Object.entries(K.ROP4_COMMON_LAYOUT)) {
    assert.ok(spec.off + spec.width <= K.ROP4_COMMON_RECORD_BYTES, name);
  }
  assert.equal(K.ROP4_COMMON_RECORD_BYTES, 0x6a);
});

test('Unicorn: encodeCommon4 / decodeCommon4 reproduce FS_SaveCommonDGameData / FS_LoadCommonDGameData byte for byte', () => {
  for (const c of fx.save) {
    const lanes = {
      compPercent: c.lanes.comp[0], endings: c.lanes.endings, mission: c.lanes.mission, charMirror: c.lanes.charMirror,
      profile: c.lanes.profile, keyword: c.lanes.keyword, miniMap: c.lanes.miniMap, counters: c.lanes.counters,
    };
    assert.deepEqual(K.encodeCommon4(lanes), c.record);
  }
  for (const c of fx.load) {
    if (c.record === null) {
      assert.deepEqual(c.post, c.pre, 'a missing file is the early return (beq @0x8d4f8): every lane untouched');
      continue;
    }
    const d = K.decodeCommon4(c.record);
    assert.deepEqual(d.endings, c.post.endings);
    assert.deepEqual(d.keyword, c.post.keyword);
    assert.deepEqual(d.profile, c.post.profile);
    assert.deepEqual(d.charMirror, c.post.charMirror);
    assert.deepEqual(d.mission, c.post.mission);
    assert.deepEqual(d.miniMap, c.post.miniMap);
    assert.deepEqual(d.counters, c.post.counters);
    assert.equal(d.compPercent, c.post.comp[0]);
    assert.deepEqual(c.post.allClear, c.pre.allClear, 'gd+0x192e is the KGame byte, not a Common lane');
  }
  for (const c of fx.init) {
    const z = K.emptyCommonLanes4();
    assert.deepEqual(c.post.endings, z.endings);
    assert.deepEqual(c.post.keyword, z.keyword);
    assert.deepEqual(c.post.profile, z.profile);
    assert.deepEqual(c.post.charMirror, z.charMirror);
    assert.deepEqual(c.post.mission, z.mission);
    assert.deepEqual(c.post.miniMap, z.miniMap);
    assert.deepEqual(c.post.counters, z.counters);
    assert.deepEqual(c.post.comp, [0]);
    assert.deepEqual(c.post.allClear, c.pre.allClear, 'FS_InitCommonDGameData leaves the KGame byte alone');
  }
});

test('Unicorn: SetMissionSwitch / SetSwitchEnd / SetMiniMapSwitch (bank, popups, the three all-set chains)', () => {
  for (const c of fx.mission) {
    const bank = [0, 0, 0, 0];
    for (const st of c.steps) {
      const popups = K.setMissionSwitch4(bank, st.op[0], st.op[1], { inGame: c.inGame === 1 });
      assert.deepEqual(bank, st.mission, JSON.stringify(st.op));
      assert.deepEqual(popups, st.popups, `popups ${JSON.stringify(st.op)}`);
    }
  }
  for (const c of fx.ending) {
    const endings = new Array(11).fill(0);
    const mission = [0, 0, 0, 0];
    let allClear = 0;
    for (const st of c.steps) {
      const out = K.setSwitchEnd4(endings, mission, st.op[0], st.op[1], { inGame: true });
      if (out.allClear) allClear = 1;
      assert.deepEqual(endings, st.endings, JSON.stringify(st.op));
      assert.deepEqual(mission, st.mission);
      assert.equal(allClear, st.allClear);
      assert.deepEqual(out.popups, st.popups);
    }
  }
  for (const c of fx.miniMap) {
    const miniMap = new Array(10).fill(0);
    const mission = [0, 0, 0, 0];
    for (const st of c.steps) {
      const out = K.setMiniMapSwitch4(miniMap, mission, st.op[0], st.op[1], { inGame: true });
      assert.deepEqual(miniMap, st.miniMap, JSON.stringify(st.op));
      assert.deepEqual(mission, st.mission);
      assert.deepEqual(out.popups, st.popups);
    }
  }
  // the vectors exercise every chain: all-0..22 -> 23, all-40 endings -> 22, the 33 gating rooms -> 19.
  assert.ok(fx.mission.some((c) => c.steps.some((s) => s.popups.some(([, id]) => id === 23))));
  assert.ok(fx.ending.some((c) => c.steps.some((s) => s.popups.some(([, id]) => id === 22))));
  assert.ok(fx.miniMap.some((c) => c.steps.some((s) => s.popups.some(([, id]) => id === 19))));
});

test('Unicorn: the three counter routines (menu 30 -> mission 7, saves 50 -> mission 8, OK presses 100 -> mission 9)', () => {
  const sess = freshSession();
  const spec = { menu: K.ROP4_COUNTER_MENU, save: K.ROP4_COUNTER_SAVE, ok: K.ROP4_COUNTER_OK };
  for (const c of fx.counters) {
    sess.game.counterBytes4 = [0, 0, 0];
    sess.game.missionBytes4 = [0, 0, 0, 0];
    sess.collectPopups4 = [];
    const sp = spec[c.kind];
    sess.game.counterBytes4[sp.index] = c.start;
    sess.bumpCounter4(sp);
    assert.equal(sess.game.counterBytes4[sp.index], c.counter, `${c.kind} from ${c.start}`);
    assert.deepEqual(sess.game.missionBytes4, c.mission, `${c.kind} from ${c.start}: mission bits`);
    assert.deepEqual(sess.collectPopups4.map((p) => [p.kind, p.id]), c.popups);
  }
  // native words: caps + mission ids (`cmp r1,#0x1d000000 @0x97430` / `#0x31000000 @0xc61b4` / `#0x63000000 @0x5f1b8`).
  assert.equal(u32(0x97430), 0xe350041d);
  assert.equal(u32(0xc61b4), 0xe3510431);
  assert.equal(u32(0x5f1b8), 0xe3510463);
  assert.equal(u32(0x974b0), 0xe3a01007, 'mov r1,#7 (mission 7)');
  assert.equal(u32(0xc61c8), 0xe3a01008, 'mov r1,#8 (mission 8)');
  assert.equal(u32(0x5f23c), 0xe3a01009, 'mov r1,#9 (mission 9)');
});

/* ============================ 2. who writes / reads the record ============================ */

test('native: Common writers and readers (SaveGameData, SaveDataType 3 / 6, FS_LoadDataType mode 1 only)', () => {
  const SAVE_COMMON = 0x8e26c;
  const LOAD_COMMON = 0x8d4a4;
  const INIT_COMMON = 0x8ced0;
  // FS_SaveGameData @0x8efc0: DGame, Item, K, Common, Costume.
  assert.equal(branchTarget(0x8efd0), 0x8eb30);
  assert.equal(branchTarget(0x8efe8), 0x8ef00);
  assert.equal(branchTarget(0x8eff0), SAVE_COMMON);
  // FS_SaveDataType @0x8f028: case 3 -> Common then K (`bl @0x8f090`, `b FS_SaveSGameData @0x8f0a0`).
  assert.equal(branchTarget(0x8f050), 0x8f090);
  assert.equal(branchTarget(0x8f090), SAVE_COMMON);
  assert.equal(branchTarget(0x8f0a0), 0x8ef00);
  // QuickSave::ProcessSave mode 2 = FS_SaveDataType(3): `mov r1,#3 @0xc5f1c` (jump slot @0xc5df8).
  assert.equal(branchTarget(0xc5df8), 0xc5f1c);
  assert.equal(u32(0xc5f1c), 0xe3a01003);
  // FS_LoadDataType @0x8fcf4: mode 1 loads Common (`bl @0x8fdc0`); mode 0 never does.
  assert.equal(branchTarget(0x8fdc0), LOAD_COMMON);
  for (let va = 0x8fd10; va < 0x8fd64; va += 4) {
    const w = u32(va);
    if ((w & 0x0f000000) === 0x0b000000) assert.notEqual(branchTarget(va), LOAD_COMMON, `mode 0 @${va.toString(16)}`);
  }
  // GameStart::Init loads it up front (`bl @0x9ab84`), MenuFrame::SelectMenu before the collection frames (`@0xac130`).
  assert.equal(branchTarget(0x9ab84), LOAD_COMMON);
  assert.equal(branchTarget(0xac130), LOAD_COMMON);
  // NewLoad::onReleasedComponent: the three-slot FS_isExistDGData probe then K + Common re-init.
  assert.equal(branchTarget(0xb9f84), 0x8d294, 'FS_isExistDGData');
  assert.equal(u32(0xb9f9c), 0xe3510403, 'cmp r1,#3<<24 (three slots)');
  assert.equal(branchTarget(0xb9fa8), 0x8f748, 'FS_InitKGameData');
  assert.equal(branchTarget(0xb9fb0), INIT_COMMON, 'FS_InitCommonDGameData');
  // the delete-data popup (GameStart comp 7): RemoveAllDFile, RemoveAllKFile, RemoveCommonDGameData — and NOTHING for the option file.
  assert.equal(branchTarget(0x99e80), 0x8fc58);
  assert.equal(branchTarget(0x99e88), 0x8f784);
  assert.equal(branchTarget(0x99e90), 0x8d044);
  assert.equal(branchTarget(0x8d094), INIT_COMMON, 'FS_RemoveCommonDGameData ends with FS_InitCommonDGameData');
  assert.equal(branchTarget(0x8d08c), 0xd2ad0, 'UM_FileDelete(cdg_h)');
});

test('native: op111 body = SetMissionSwitch(5,1), StopSkip, SetSwitchEndOn, then QuickSave mode 2 (SetSwitch @0x87e9c)', () => {
  assert.equal(u32(0x87ea4), 0xe3a01005, 'mov r1,#5');
  assert.equal(branchTarget(0x87eb0), 0x92a48, 'SetMissionSwitch');
  assert.equal(branchTarget(0x87eb8), 0x7e72c, 'StopSkip');
  assert.equal(branchTarget(0x87ec4), 0x93020, 'SetSwitchEndOn');
  assert.equal(branchTarget(0x93024), 0x92f7c, 'SetSwitchEndOn tail-calls SetSwitchEnd(id, 1)');
  assert.equal(u32(0x93020), 0xe3a02001, 'mov r2,#1');
  assert.equal(u32(0x87ecc), 0xe3a03002, 'mov r3,#2 -> [_cVar+0x10] (mode 2)');
  assert.equal(u32(0x87edc), 0xe5c23010);
  assert.equal(branchTarget(0x87ee4), 0x97bc8, 'ChangeFrame(2, 0xd)');
  // SetSwitchEnd writes the 2-bit field UNCONDITIONALLY (Set2BitSwitch @0x92fa8, no "already unlocked" early return).
  assert.equal(branchTarget(0x92fa8), 0x8fea8);
  // op23 hands the frame to the same mode.
  assert.equal(u32(0x8b19c), 0xe5c23010);
});

/* ============================ 3. the VM ============================ */

test('VM: op111 = mission 5, then the native overwrite (2 -> 1), id 36 all-clear, all-40 -> mission 22', () => {
  const s = freshSession([synthMap(951, '6f05' + '11')]);
  s.loadMap(951);
  assert.equal((s.game.missionBytes4[0] >> 5) & 1, 1, 'SetMissionSwitch(5,1) @0x87eb0');
  // a "seen" (2) ending re-latches to 1 on re-reach (Set2BitSwitch(value 1) unconditional)
  K.set2Bit4(s.profile.endings, 5, 2);
  const again = freshSession([synthMap(952, '6f05' + '11')]);
  K.set2Bit4(again.profile.endings, 5, 2);
  again.loadMap(952);
  assert.equal(K.get2Bit4(again.profile.endings, 5), 1);
  // id 36 stamps gd+0x192e; all forty -> mission 22 + a popup
  const last = freshSession([synthMap(953, '6f24' + '11')]);
  for (let i = 0; i < 40; i += 1) if (i !== 36) K.set2Bit4(last.profile.endings, i, 1);
  last.loadMap(953);
  assert.equal(last.game.kgame4.allClear192E, 1);
  assert.equal((last.game.missionBytes4[2] >> 6) & 1, 1, 'mission 22');
  assert.ok(last.collectPopups4.some((p) => p.kind === 4 && p.id === 22));
});

test('VM: op111 / op23 park on the QuickSave frame (mode 2) when the host owns it, and resume the chunk', () => {
  const s = freshSession([synthMap(954, '6f03' + '2401')]);
  s.hostQuickSave4 = true;
  s.loadMap(954);
  assert.equal(s.wait, 'quicksave');
  assert.deepEqual({ mode: s.quickSave4.mode, via: s.quickSave4.via, endingId: s.quickSave4.endingId }, { mode: 2, via: 'op111', endingId: 3 });
  assert.ok(s.funcQueue.length > 0, 'the tail of the chunk waits for QuickQuit');
  s.resolveQuickSave4();
  assert.equal(s.wait, null);
  const t = freshSession([synthMap(955, '17' + '11')]);
  t.hostQuickSave4 = true;
  t.loadMap(955);
  assert.equal(t.wait, 'quicksave');
  assert.equal(t.quickSave4.mode, 2);
  assert.equal(t.quickSave4.via, 'op23');
  // without a host frame the old one-frame yield stays (scripted harnesses)
  const u = freshSession([synthMap(956, '6f03' + '11')]);
  u.loadMap(956);
  assert.equal(u.wait, 'yield');
});

test('VM: ops 115 / battle gauge / param tail write the mission bank (guard id <= 23 @0x92b00)', () => {
  const s = freshSession([synthMap(957, '730a' + '7317' + '7318' + '11')]);
  s.loadMap(957);
  for (let i = 0; i < 6; i += 1) s.tick(); // each op115 yields one frame (`ldrb r5,[ev+#0x7c5]` skip-flag yield)
  assert.equal((s.game.missionBytes4[1] >> 2) & 1, 1, 'mission 10');
  assert.equal((s.game.missionBytes4[2] >> 7) & 1, 1, 'mission 23');
  assert.deepEqual(s.game.missionBytes4.slice(3), [0], 'id 24 is the pop-return drop');
  assert.equal(s.setMissionSwitch4(12, 1).length, 1);
  assert.equal(s.setMissionSwitch4(12, 1).length, 0, 'value 1 on a set bit returns before the popup');
});

test('VM: New Game latches exactly one of the event switches 0x320 / 0x321 / 0x322 (FS_InitDGameData tail @0x8fbac)', () => {
  // native words: UM_Rand(0, 2) then SetSwitchEvent(0x320 / 0x321 / 0x322, 1).
  assert.equal(u32(0x8fb70), 0xe1a00004, 'mov r0,r4 (0)');
  assert.equal(u32(0x8fb74), 0xe3a01002, 'mov r1,#2');
  assert.equal(branchTarget(0x8fbac), 0xd286c, 'UM_Rand');
  assert.equal(u32(0x8fc14), 0xe3a01e32, 'mov r1,#0x320');
  assert.equal(branchTarget(0x8fc1c), 0x90434, 'SetSwitchEvent');
  assert.equal(u32(0x8fc2c), 0xe2811002, 'add r1,r1,#2 -> 0x322');
  assert.equal(u32(0x8fc44), 0xe2811001, 'add r1,r1,#1 -> 0x321');
  for (const [roll, want] of [[0.0, 0x320], [0.34, 0x321], [0.67, 0x322], [0.9999, 0x322]]) {
    const s = freshSession();
    assert.equal(s.initNewGame4(() => roll), want - 0x320);
    const bits = [0x320, 0x321, 0x322].map((id) => ((s.game.eventBytes[id >> 3] ?? 0) >> (id & 7)) & 1);
    assert.deepEqual(bits, [0, 1, 2].map((i) => (i === want - 0x320 ? 1 : 0)));
  }
  // scene 43's cond 6 reads all three (the corpus consumer)
  const scenario = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const scene43 = scenario.scenes.find((r) => r.id === 43);
  assert.ok(scene43.conditions.chunks.some((c) => c.id === 6));
});

test('session: exportRoP4Common / installRoP4Common round-trip every Common lane; the profile envelope carries it', () => {
  const s = freshSession();
  s.profile.endings[3] = 0x41;
  s.game.keywordBytes4 = Array.from({ length: 0x33 }, (_, i) => (i * 7) & 0xff);
  s.game.profileBytes4 = Array.from({ length: 0x17 }, (_, i) => (i * 11) & 0xff);
  s.game.charMirrorBytes4 = [1, 2, 3];
  s.game.missionBytes4 = [9, 8, 7, 6];
  s.game.miniMapBytes4 = Array.from({ length: 10 }, (_, i) => i + 1);
  s.game.compPercent4 = 77;
  s.game.counterBytes4 = [4, 5, 6];
  const rec = s.exportRoP4Common();
  assert.equal(rec.length, 106);
  const t = freshSession();
  t.installRoP4Common(rec);
  assert.deepEqual(t.exportRoP4Common(), rec);
  assert.deepEqual(t.profile.endings, s.profile.endings);
  assert.deepEqual(t.game.missionBytes4, [9, 8, 7, 6]);
  assert.equal(t.game.compPercent4, 77);
  const st = memStorage();
  assert.equal(saveRoP4Profile(st, s), true);
  const back = loadRoP4Profile(st);
  assert.deepEqual(back.common, rec);
  assert.deepEqual(back.endings, rec.slice(1, 12));
  // FS_InitCommonDGameData: every lane zero, the ending bank included
  t.initRoP4Common();
  assert.deepEqual(t.exportRoP4Common(), new Array(106).fill(0));
  assert.deepEqual(t.profile.endings, new Array(11).fill(0));
});

/* ============================ 4. storage: options vs Common, K, delete ============================ */

test('save4: an option-row write keeps the stored Common record (o_c and cdg_h are separate files)', () => {
  const st = memStorage();
  const s = freshSession();
  s.profile.endings[2] = 0x55;
  s.game.missionBytes4 = [1, 2, 3, 0];
  saveRoP4Profile(st, { ...s.exportRoP4Profile(), options: [...ROP4_OPTION_DEFAULTS] });
  const before = loadRoP4Profile(st);
  const row = [...ROP4_OPTION_DEFAULTS];
  row[1] = 0; // BGM off
  assert.equal(saveRoP4Profile(st, { endings: before.endings, options: row }), true);
  const after = loadRoP4Profile(st);
  assert.deepEqual(after.options, row);
  assert.deepEqual(after.common, before.common, 'the option write never touches the collection');
  // a profile-less raw write patches only the stored record's ending bytes
  const e2 = [...before.endings];
  e2[0] = 0x99;
  saveRoP4Profile(st, { endings: e2, options: row });
  const patched = loadRoP4Profile(st);
  assert.equal(patched.common[1], 0x99);
  assert.deepEqual(patched.common.slice(2), before.common.slice(2));
});

test('save4: the ending save writes the live 11-byte option row, never the VM\'s RoP1-shaped vestige', async () => {
  const st = memStorage();
  const boot = await createRoP4Boot({ fetchJson, canvas: null, storage: st });
  boot.setOptions([...ROP4_OPTION_DEFAULTS].map((v, i) => (i === 2 ? 0 : v)));
  assert.equal(boot.saveProfile(st), true);
  const back = loadRoP4Profile(st);
  assert.equal(back.options.length, 11, 'the stored row keeps the native width (boot would drop a 5-value row)');
  assert.equal(back.options[2], 0);
  assert.deepEqual(back.options, boot.getOptions());
});

test('boot: the stored Common record is resident at boot (GameStart::Init @0x9ab84) and Continue re-applies it last', async () => {
  const st = memStorage();
  const src = freshSession();
  src.profile.endings[1] = 0x21;
  src.game.keywordBytes4 = Array.from({ length: 0x33 }, (_, i) => i);
  src.game.missionBytes4 = [3, 0, 0, 0];
  saveRoP4Profile(st, src);
  const boot = await createRoP4Boot({ fetchJson, canvas: null, storage: st });
  assert.equal(boot.session.profile.endings[1], 0x21, 'boot installed the endings lane');
  assert.deepEqual(boot.session.game.missionBytes4, [3, 0, 0, 0]);
  assert.equal(boot.session.game.keywordBytes4[5], 5);
  // a slot copy of the banks is overlaid by the global record (DGame first, Common last)
  boot.session.game.keywordBytes4 = new Array(0x33).fill(0xaa);
  assert.equal(boot.applyStoredCommon(st), true);
  assert.equal(boot.session.game.keywordBytes4[5], 5);
  // a profile written before the record existed (endings only) merges in
  const legacy = memStorage();
  legacy.setItem('roomofprey4.profile', JSON.stringify({ format: JSON.parse(st.getItem('roomofprey4.profile')).format, version: 1, options: [...ROP4_OPTION_DEFAULTS], endings: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0] }));
  const b2 = await createRoP4Boot({ fetchJson, canvas: null, storage: legacy });
  assert.equal(b2.session.profile.endings[9], 1);
});

test('save4: the K record is its own per-slot file (FS_SaveSGameData / FS_LoadKGameData @0x8ef00 / @0x8f820)', async () => {
  // native: 9 bytes (`mov r1,#9 @0x8ef88`), play time u64 + all-clear byte gd+0x192e.
  assert.equal(u32(0x8ef88), 0xe3a01009);
  assert.equal(u32(0x8f864), 0xe3a02009);
  assert.equal(rop4KGameKey(2), 'roomofprey4.save.kgame2');
  assert.throws(() => rop4KGameKey(3), /native trio/);
  const st = memStorage();
  assert.equal(loadRoP4KGame(st, { slot: 1 }), null, 'missing file = FS_InitKGameData zero install');
  assert.equal(saveRoP4KGame(st, { playTimeMs: 123456, allClear192E: 1 }, { slot: 1 }), true);
  assert.deepEqual(loadRoP4KGame(st, { slot: 1 }), { playTimeMs: 123456, allClear192E: 1 });
  assert.equal(loadRoP4KGame(st, { slot: 0 }), null);
  // New Game carries the slot's K record (FS_LoadDataType mode 0 calls FS_LoadKGameData @0x8fd3c)
  assert.equal(branchTarget(0x8fd3c), 0x8f820);
  const boot = await createRoP4Boot({ fetchJson, canvas: null, storage: st });
  assert.equal(boot.applyStoredKGame(st, 1), true);
  assert.equal(boot.session.game.kgame4.playTimeMs, 123456);
  assert.equal(boot.session.game.kgame4.allClear192E, 1);
  assert.equal(boot.applyStoredKGame(st, 2), false, 'no file: zero install');
  assert.equal(boot.session.game.kgame4.playTimeMs, 0);
  // Continue with a slot that predates the K file keeps the embedded lane
  boot.session.game.kgame4.playTimeMs = 777;
  assert.equal(boot.applyStoredKGame(st, 2, { keepEmbedded: true }), false);
  assert.equal(boot.session.game.kgame4.playTimeMs, 777);
});

test('save4: delete-data removes the slots, their K files and the Common record — never the option row or the checkpoints', () => {
  const st = memStorage();
  const s = freshSession();
  s.profile.endings[0] = 0x40;
  const row = [...ROP4_OPTION_DEFAULTS];
  row[1] = 0;
  saveRoP4Profile(st, { ...s.exportRoP4Profile(), options: row });
  saveRoP4Slot(st, s, { slot: 0 });
  saveRoP4KGame(st, { playTimeMs: 5, allClear192E: 0 }, { slot: 0 });
  st.setItem(rop4SlotEventKey(0), '{"format":"x"}');
  const out = wipeRoP4Data(st);
  assert.ok(out.wiped);
  assert.equal(st.getItem(rop4SlotKey(0)), null);
  assert.equal(st.getItem(rop4KGameKey(0)), null);
  const prof = loadRoP4Profile(st);
  assert.equal(prof.via, 'profile');
  assert.deepEqual(prof.options, row, 'o_c is not in the delete set (FS_RemoveCommonDGameData only deletes cdg_h)');
  assert.deepEqual(prof.endings, new Array(11).fill(0));
  assert.equal(prof.common, null);
  assert.equal(st.getItem(rop4SlotEventKey(0)), '{"format":"x"}', 'se_h files survive (FS_RemoveAllDFile deletes dg_o only)');
  // wipeRoP4Common alone
  saveRoP4Profile(st, s);
  assert.equal(wipeRoP4Common(st), true);
  assert.equal(loadRoP4Profile(st).common, null);
});

test('save4: the first-save marker (FS_SaveFirstSave @0x8ddd8) is created once and survives delete-data', () => {
  assert.equal(branchTarget(0xc5f98), 0x8ddd8, 'QuickSave::ProcessSave mode 1 creates it');
  assert.equal(branchTarget(0x8f0bc), 0x8ddd8, 'FS_SaveDataType(0) too');
  assert.equal(u32(0x8de10), 0xe3a02001, 'one byte');
  const st = memStorage();
  assert.equal(hasRoP4FirstSave(st), false);
  assert.equal(markRoP4FirstSave(st), true);
  assert.equal(markRoP4FirstSave(st), false, 'never rewritten');
  assert.equal(hasRoP4FirstSave(st), true);
  wipeRoP4Data(st);
  assert.equal(hasRoP4FirstSave(st), true, 'FS_RemoveAll* does not delete the marker');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
