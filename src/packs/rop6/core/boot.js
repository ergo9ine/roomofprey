/** GAME-PACK 6 (RoP6, 회색도시 2 / Gray City 2) boot: census -> tables -> script
 *  -> title form -> interpreter play loop -> frame + input. Pack-scoped; no
 *  RoP1..5 path reads this.
 *
 *  THIS IS A RE-DERIVATION. Pack 5 (src/game/rop5/boot.js) is the SHAPE that
 *  survived fourteen rounds of correction; every constant and address below is
 *  re-anchored on the pack-6 guest binary
 *  `.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32` (THUMB;
 *  SYM = value, CODE = value-1) and on the staged pack-6 bytes
 *  `public/assets6/` (manifest sha-pinned by scripts/rop6-stage.mjs). Where a
 *  pack-5 line is INHERITED it is cited as such; where pack 6 differs it is
 *  re-derived and the difference named. Provenance: `.analysis/rop6/audit/M-boot.md`.
 *
 *  Load order mirrors `cGameManager::InitOnStartUp` CODE 0x13f040 (pack 6, re-read
 *  in I-vm.md/F-dispatch.md): xlsx SOUND/SOUND_FILE IsLoaded/LoadXlsxData ->
 *  SetSoundInfos @0x13d028 (@0x13f040 lane) -> script000 via
 *  cResourceManager::LoadScript @0x1b7c5d -> gameui via
 *  cflUiDataManager::LoadInfo @0x1b4d42 -> the UI/sprite form tree
 *  (cflUi::CreateForm<T> indexes set = formId-1 @0x15c976). The boot loads the
 *  census (manifest/image-index), the tables (xlsx), the script (script000) and
 *  the flag store (GameSwitch), then mounts the title (form 33) and the loop.
 *
 *  WHAT PACK 6 PROVED DIFFERENT (rounds 1..3, re-cited here so the boot never
 *  inherits them silently):
 *  - THE BOOT ENTRY IS NOT PACK 5'S. Pack 5's boot fired block 1, whose op3
 *    CallBlock targeted scene 1001. Pack 6's block 1 ships and STILL calls 1001
 *    (op3 u32@8 = 0x3e9, script000 chunk 1 at bank+36), but block 1001 DOES NOT
 *    SHIP (1000 and 1002 ship in chunk 2; measured census parity6b over the
 *    whole corpus: the 1000..1046 band ships 40/47 in chunk 2 — missing are
 *    1001 and 1004..1009, and no other chunk carries them either).
 *    ScriptAutoBranch @0x200a59 leaves the node stale and
 *    advances past op3 on a miss (round 3), so firing block 1 offline reaches NO
 *    scene. `rop6BootEntryProof` DERIVES this from the loaded chunks; the play
 *    loop therefore takes a CALLER-NAMED, corpus-proven scene block and refuses
 *    any block it was not handed — never an invented id.
 *  - THE SAVE BIT ORDER IS REVERSED (save.js @0x1501da: `1 << (7-(id&7))`,
 *    MSB-first). The boot owns a `createRoP6GameSwitch` store; it is what makes
 *    the game playable offline (SetSwitchEvent @0x150a09 -> SaveDData @0x153ad5
 *    memcpy of the 0x4e3 event table at GS+0x3206c).
 *  - 1 design unit = 1 surface pixel and NO resize still holds (J-ui.md §4:
 *    flGetUx==Phy, NotifyDisplayChanged is a stub) — INHERITED shape, re-checked.
 *  - The `cflUi` factory is SHUFFLED vs pack 5 (forms.js @0x1bdb56): the title's
 *    art controls are kind 4 `SpriteGroup` (a class pack 5 lacks), NOT pack 5's
 *    kind 3 Sprite — a naive inherit would have mis-typed them.
 *  - SpriteGroup leaf-tail STATE->slot mapping is pinned from
 *    `cflUiSpriteGroup::Construct` @T 0x247020 and `ChangeState` @T 0x246c68
 *    (@O 0x1bc430): record+0x14 maps to `[this+0x50..+0x63]` (slots 0..4 for
 *    states 0..4, state 5 -> slot 3, state -1 -> clear; `ROP6_SPRITEGROUP_STATE_SLOT`).
 *
 *  Sibling seams (P6-N render / P6-O ui): the frozen `render/rop6/{assets,sprite,
 *  draw,text}.js` and `ui/rop6/{forms,input}.js` are CONSUMED by import only,
 *  never changed. A missing half throws a named `rop6-<seam>-unavailable`
 *  (never a silent stub, never a guessed frame).
 *
 *  Browser-safe AND Node-safe: no DOM/window/document/global access except
 *  through the injected `canvas`/`createDrawable`/`createAudioElement`; the only
 *  globals touched are `globalThis.TextDecoder`/`TextEncoder` (guarded).
 */

import { parseRoP6Tables, getRoP6SoundFileName, getRoP6Text, getRoP6Cell } from './tables.js'; // [p6-TL] getRoP6Cell: the SOUND length for talent lines
import { parseRoP6ScriptFile, parseRoP6Script, countRoP6Script } from './script.js';
import { BoundedAssetCache, packMemoryBudget, releaseDrawable } from '../../../platform/adapters/resource-scope.js';
import { isPackError } from '../../../platform/primitives/errors.js';
import { ROP6_FRAME_PERIOD_MS } from './stepper.js'; // [p6-VD] the 33 ms guest frame period (the loop's default clock)
// The LZMA-ALONE stream decoder: pack 6's `LzmaDecode` @0x1fb565 is
// BYTE-IDENTICAL to pack 5's (round 2), so the shared decoder is reused
// (round-2 result: "that code is reused"), not re-written here.
import { decompressLzmaAlone } from '../../../platform/primitives/lzma.js';
import { rop6Ph2ProfileOf } from '../resources/asset-transport.js'; // [p6-PH2] the host's transport profile (title first, the rest in the background)
import { rop6Ph2XlsxPayloads, rop6Ph2ScriptPayloads, rop6Ph2Predecompress } from '../resources/boot-predecompress.js'; // [p6-PH2] boot LZMA in the decode worker, replayed into the unchanged parsers
import { rop6FetchManifest, rop6Ph3EffectiveMs, rop6AudioHasFromManifest } from '../resources/slim-manifest.js'; // [p6-PH3] the title's own manifest part (dist bundle only) + the size-normalized deferral probe + PG6-18 audio predicate
import {
  createRoP6Session,
  rop6ChunksFromDecode,
  rop6MakeLcg,
  ROP6_VM_SEAM_KINDS,
  ROP6_VM_NET_PARK_KINDS,
  ROP6_VM_SELECT_SFX,
} from './vm.js';
// [p6-AC] the committed verdict-model API (5754afe) — IMPORT ONLY: the models'
// internals are P6-AB's (numeric-lane work in flight); the loop consumes the
// record and never edits it. qte.js/talent.js/minigame.js decode the raw fwd
// bytes the vm verdict emits now carry (R §1 OP DECODE offsets).
import { roP6QteSpec, createRoP6QteModel, roP6QteFrameWidth, roP6QteScaleFromWidth } from './minigames/qte.js';
import { createRoP6TalentModel } from './minigames/talent.js';
import { createRoP6TalentUi, ROP6_TALENT_NO_FORM_SITES, ROP6_TALENT_TUTORIAL_SPECS } from '../ui/talent-screen.js'; // [p6-TL] the Talent form clock (opt-in: createRoP6PlayLoop({talentUi:true})) + the no-form device sites
import { roP6MinigameSpec, createRoP6Minigame } from './minigames/minigame.js';
// [p6-AC] the field record reducer (P6-AD's, committed API — import only): the
// children walk reuses its table discipline; the band (+0x20) and scriptNo
// (+0x2c) words are read HERE because field.js does not parse them yet
// (Y-endings.md §7 handoff; @0x177ad2 / @0x1ad58d cited in rop6FieldRecord).
import { parseRoP6Field, createRoP6FieldView, roP6FieldSceneOps, roP6FieldStepTouchEffect, roP6FieldTapResolve, roP6FieldCameraFocus, roP6FieldLiveObject, roP6FieldSpriteAreas, roP6FieldSetPanList, roP6FieldStepPan, roP6FieldSetShake, roP6FieldDrawOffset, roP6FieldSetZoom } from '../render/field.js'; // [p6-FA] + the live object and its areas (MF4) + pan/shake/zoom (PG6-16)
import { roP6FadeRecord, beginRoP6Fade, stepRoP6Fade, roP6FadeLayerOp } from '../render/fade.js';
import { createRoP6EffectManager, roP6EffectFromOp, createRoP6EffSprTable, roP6EffSprRealIdx, describeRoP6LoadEffSpr, roP6FadeStageOps, rop6FlashLightPlan, rop6CameraFocusPlan } from '../render/effects.js';
import { roP6PortraitOrigin, roP6PortraitSlotTick, roP6CostumeCutTick, roP6PortraitCut } from '../render/paint.js';
import { planRoP6Scene } from '../render/scene.js';
import { ROP6_OPCODES } from './opcodes.js';
import { ROP6_TYPING_PAUSE_FORM, ROP6_TYPING_TALK_LINES, ROP6_TYPING_MONO_LINES, createRoP6TypingFont, roP6KeyProcPrint } from './text-print.js';
import { roP6CostumeLayerSet } from '../render/costume.js';
import { createRoP6CoverLane } from '../render/cover.js'; // [p6-FA] the GameEffectObj_Cover lane (THEATER)
import { freshRoP6Fan, fanSetAction, stepRoP6FanCut, fanFadeRate, beginRoP6SpriteFade, stepRoP6FadeHide, stepRoP6FadeShow, stepRoP6FadeChange } from '../render/field-animation.js'; // [p6-FAN] the cut/fade animator (guest ticks)
import { resolveRoP6PatchPolicy, applyRoP6Patch } from './patches/policy.js';
import {
  createRoP6GameSwitch,
  ROP6_SAVE_NS,
  writeRoP6Save,
  readRoP6Save,
  installRoP6Save,
  rop6ContinueStamp,
  readRoP6SaveMapTail, // [p6-RS] the stored D-tail Map leg (carried forward by unarmed writes)
  readRoP6SaveVarsTail, // [p6-SF2] the stored script bank (carried forward by op116 writes)
  readRoP6SaveInvTail, // [p6-KINV] the stored D Item span (carried forward by A-lane writes)
  loadRoP6DData, // [P6-C09] the Continue's D file -> GameSwitch::LoadDData (loadSavedD)
  rop6DFileName, // [P6-C09] GetNewFileName(1, epi) = d_%03d (the lifecycle write's own record)
  rop6NormalizeSaveEnvelope, // [P6-C09] the stored envelope as v2 (the snapshot's prior: the other episodes' D files)
  removeEpisodeCheckpoint, // [P6-C08] DeleteDFile(epi, false) @0x198cae
  rop6DeleteDFileName, // [P6-C08] the s16 name DeleteDFile removes
  rop6NoteLastDSave, // [P6-C08] SaveLastDSaveInfo's tail after a landed slot-4 write
} from './save.js';
import { serializeRoP6Save } from './save.js'; // [p6-RB] PH-14: the block-start snapshot (lifecycleSave)
import { createRoP6AudioController } from './audio.js';
import { createRoP6Net } from './net.js';
import { createRoP6EventTimer, roP6TimerVerbOf, roP6SelectTimerVerbOf, roP6TutorialRow, ROP6_TIMER_SLOT, ROP6_TIMER_TUTORIAL, ROP6_TIMER_TUTORIAL_SPEC } from './timer.js'; // [p6-CT] the countdown timers
import { ROP6_SCREENRATE_VIEWPORT_CALLEE } from '../ui/screen-rate.js';
import { parseRoP6Form } from '../ui/forms.js';
import { rop6AdjustFormTree } from '../ui/summary.js'; // [p6-VPF] F4: title art paints ANCHORED
// [p6-AS step 7] H-CG1: the save/load legs (import only — the CG module owns
// the dialog; the loop runs the SAME commits through one path, not both).
import { roP6SaveLeg, roP6LoadLeg, roP6SaveLoadCreateArg } from '../ui/save-load.js';
import { roP6EpisodeRowsModel, mountRoP6EpisodeScreen, mountRoP6MainMenuScreen, ROP6_EPISODE_FORM, ROP6_MAINMENU_FORM } from '../ui/screens.js';
import { ROP6_OPTION_BYTE_INDEX } from '../ui/options.js'; // [p6-AS step 11] H-AX11: the Opt byte map (CE owns; no imports there, cycle-safe)
import { createUiSession, dispatchKeypress, touchType, ROP6_TOUCH_RELEASE } from '../ui/input.js';
import { isAreaInner } from '../ui/hittest.js';
import { createRop6AssetLoader } from '../resources/assets.js';
import { parseRoP6SpriteSet, describeRoP6Cut, describeRoP6Frame, applyRoP6LinkFx } from '../render/sprite.js';
import { roP6CutAtTick } from '../render/spritestate.js'; // [p6-VPF] VPF3: title loops step per NextCut
import { layoutRoP6Text, paintRoP6Text, ROP6_FONT_FAMILY, ROP6_FONT_SLOTS } from '../render/text.js'; // [p6-TXT] slots
import { rop6TalkNameTag, stripRoP6TagBytes } from '../ui/dialogue.js'; // [p6-TXT] F03 name tag + typing plain text
import { paintCflBlit as paintRoP6Blit, describeCflBlit as describeRoP6Blit } from '../../../platform/primitives/cfl-draw.js';

/** Boot descriptor format tag. */
export const ROP6_BOOT_FORMAT = 'roomofprey6-boot-v1';

/** Served data base for pack 6 (mirrors ROP5_DATA_BASE 'assets5/'). */
export const ROP6_DATA_BASE = 'assets6/';

/** Staged census kinds (scripts/rop6-stage.mjs). */
export const ROP6_MANIFEST_KIND = 'rop6.manifest';
export const ROP6_IMAGE_INDEX_KIND = 'rop6.imageIndex';

/** Pack facts pinned by the staged manifest (`public/assets6/manifest.json`). */
export const ROP6_FTT_CONTAINERS = 199;
export const ROP6_IMAGE_SETS = 1940;
export const ROP6_MP3_COUNT = 12982;
export const ROP6_XLSX_SET_COUNT = 34; // 34 sheets, zero slack (G-tables.md)
export const ROP6_SOUND_ROWS = 13455; // SOUND 13,455 rows (SetSoundInfos @0x13d028)

/** script000 census facts (I-vm.md corpus, 0 failures over all 367 chunks). */
export const ROP6_SCRIPT_CHUNKS = 367;
export const ROP6_SCRIPT_BLOCKS = 39618;
export const ROP6_SCRIPT_COMMANDS = 303665;

/** The boot block and its deleted scene target (M-boot §1, byte-derived). */
export const ROP6_BOOT_BLOCK = 1; // chunk 1, op1 marker; no in-corpus caller
export const ROP6_STALE_ENTRY_TARGET = 1001; // op3 @0x200a58 CallBlock u32@8 (0x3e9)

/**
 * The title form: `cBaseFormTitle` / driver `TitleMenu::Create` @0x17e82d <-
 * `TitleMenuState::Initialize` @0x17e85c (forms.js FORM_REGISTRY id 33).
 * `CreateForm<T>` indexes the gameui set with `sl = formId-1` @0x15c976, so the
 * staged blob is `blobs/gameui.png/1_32.bin` and its header rect is the design
 * box 1280x768 (@0x1bb390 pre-sizes to the viewBox; SetFormPos centers on show).
 */
export const ROP6_TITLE_FORM_ID = 33;
export const ROP6_TITLE_FORM_INDEX = 32;
export const ROP6_GAMEUI_FORM_COUNT = 56; // blobs/gameui.png/0.bin u32@0 (@0x1b4d40)
export const ROP6_TITLE_SPRITE_SET = 0x018a; // 394 — the set every title SpriteGroup references (empirical)
export const ROP6_TITLE_SPRITE_SET_BLOB = `blobs/sprite.png/1_${ROP6_TITLE_SPRITE_SET}.bin`;
// [p6-DP] PH-18 / RC2-01: the STAGED face is fonts/NanumBarunGothic.ttf
// (manifest entry 2,326,316 B, sfnt flavor CFF/OTTO); the old 'NanumGothic.ttf'
// name was a pack-5 leftover that no file answers. The host registers this
// face (FontFace) before the first dialogue paint (src/app.js [p6-DP]).
export const ROP6_TITLE_FONTS = Object.freeze([
  Object.freeze({ family: 'RoP6NanumGothic', file: 'fonts/NanumBarunGothic.ttf', role: 'ui' }),
]);

/**
 * Derived boot chain, CODE addresses (THUMB; SYM = CODE+1). Pinned by
 * `tests/rop6-boot.test.js` (an edit that drops an address fails loudly).
 */
export const ROP6_BOOT_CHAIN = Object.freeze({
  // game manager / load order
  initOnStartUp: 0x13f040, // xlsx -> SetSoundInfos lane (I-vm.md)
  setSoundInfos: 0x13d028, // SOUND* rows -> cSoundEngineController (L-audio.md)
  loadScript: 0x1b7c5d, // cResourceManager::LoadScript -> script000 framing
  // script VM
  forwardCommand: 0x2000d1, // cursor(+4) += 8 + u8[cmd+2]
  runRunningGame: 0x14ba41, // game-band dispatcher @0x14ba41 (stage1 tbh @0x148bca)
  fireScript: 0x142d01, // ScriptEngine::FireScript (name-parity, wrapper not re-read)
  scriptAutoBranch: 0x200a59, // op3 CallBlock (miss -> stale node, advance past)
  // save / flag store
  gameSwitchInstance: 0x9537e0, // Singleton<GameSwitch>::_pInstance
  setSwitchEvent: 0x150a09, // op195 writer -> event bits @GS+0x3206c
  saveDData: 0x153ad5, // memcpy event table verbatim (offline-playability key)
  // UI / forms
  createForm: 0x15c976, // cflUi::CreateForm<T>: sl = formId-1
  gameuiLoadInfo: 0x1b4d42, // cflUiDataManager::LoadInfo: count=u32@0
  formChildTable: 0x1bb33a, // form child table @+0x1c (u16[2])
  uiFactoryTbb: 0x1bdb56, // 19-way kind factory (SpriteGroup kind 4 is NEW)
  spriteGroupCtor: 0x1bc348, // cflUiSpriteGroup::cflUiSpriteGroup (alloc 0x88)
  titleCreate: 0x17e82d, // TitleMenu::Create <- TitleMenuState::Initialize @0x17e85c
  touchType3Gate: 0x17dd54, // TitleMenu::m_pnlTouch_AllOver__OnKeypress cmp r0,#3; beq
  // display
  flGetPhyWidth: 0x1b0ff8,
  flGetPhyHeight: 0x1b0ffc,
  flGetUxWidth: 0x1b1000,
  flGetUxHeight: 0x1b1004,
});

function fail(what) {
  throw new Error(`rop6 boot: ${what}`);
}

function asU8(bytes, what) {
  if (bytes instanceof Uint8Array) return bytes;
  if (bytes instanceof ArrayBuffer) return new Uint8Array(bytes);
  if (ArrayBuffer.isView(bytes)) {
    return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  fail(`${what}: fetchBytes must resolve bytes (got ${typeof bytes})`);
  return null;
}

/**
 * Resolve the framebuffer size. INHERITED from pack 5's discipline, re-checked:
 * Ux == Phy (`flGetPhyWidth` 0x1b0ff8 == `flGetUxWidth` 0x1b1000), and
 * `NotifyDisplayChanged` is a stub, so the port sizes ONCE from the live surface
 * (never a baked LCD). A non-positive/unreadable surface throws the named
 * `rop6-surface-size-unknown`. Returns `{ width, height, via }`.
 */
export function rop6SurfaceSize({ surface = null, canvas = null } = {}) {
  const take = (w, h, via) => {
    if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) {
      fail(`rop6-surface-size-unknown (via ${via}: got ${String(w)}x${String(h)}; `
        + 'the port sizes from the live surface, never a baked LCD)');
    }
    return { width: w, height: h, via };
  };
  if (surface !== null && surface !== undefined) return take(surface.width, surface.height, 'explicit');
  if (canvas) {
    let rect = null;
    try {
      rect = typeof canvas.getBoundingClientRect === 'function' ? canvas.getBoundingClientRect() : null;
    } catch { rect = null; }
    if (rect && Number.isFinite(rect.width) && Number.isFinite(rect.height)) {
      return take(Math.floor(rect.width), Math.floor(rect.height), 'canvas-rect');
    }
    if (Number.isFinite(canvas.clientWidth) && Number.isFinite(canvas.clientHeight)) {
      return take(Math.floor(canvas.clientWidth), Math.floor(canvas.clientHeight), 'canvas-client');
    }
  }
  return take(0, 0, 'none');
}

function checkManifest(manifest) {
  if (!manifest || manifest.kind !== ROP6_MANIFEST_KIND) {
    fail(`manifest kind '${manifest?.kind}' (want '${ROP6_MANIFEST_KIND}')`);
  }
  const c = manifest.counts;
  if (c?.fttContainers !== ROP6_FTT_CONTAINERS) fail(`manifest fttContainers ${c?.fttContainers} (want ${ROP6_FTT_CONTAINERS})`);
  if (c?.imageSets !== ROP6_IMAGE_SETS) fail(`manifest imageSets ${c?.imageSets} (want ${ROP6_IMAGE_SETS})`);
  if (c?.nonPng?.mp3 !== ROP6_MP3_COUNT) fail(`manifest mp3 count ${c?.nonPng?.mp3} (want ${ROP6_MP3_COUNT})`);
  if (!manifest.delivery || !Array.isArray(manifest.delivery.hotSets)) {
    fail('manifest.delivery{hotSets} missing (stage with scripts/rop6-stage.mjs first)');
  }
  return manifest;
}

function checkImageIndex(imageIndex, manifest) {
  if (!imageIndex || imageIndex.kind !== ROP6_IMAGE_INDEX_KIND) {
    fail(`image-index kind '${imageIndex?.kind}' (want '${ROP6_IMAGE_INDEX_KIND}')`);
  }
  if (imageIndex.setCount !== manifest.counts.imageSets) {
    fail(`image-index setCount ${imageIndex.setCount} != manifest imageSets ${manifest.counts.imageSets}`);
  }
  return imageIndex;
}

function checkTables(tables) {
  if (tables.setCount !== ROP6_XLSX_SET_COUNT) fail(`xlsx setCount ${tables.setCount} (want ${ROP6_XLSX_SET_COUNT})`);
  const sound = tables.sheets?.SET_01;
  if (!sound || sound.count !== ROP6_SOUND_ROWS) fail(`SOUND rows ${sound?.count} (want ${ROP6_SOUND_ROWS})`);
  return tables;
}

/**
 * Full-file script decode that KEEPS the decompressed streams (the exact
 * `createRoP6Session` chunk-store input, vm.js `rop6ChunksFromDecode`) and
 * returns the census counts by WALKING every command chunk once (not a sample).
 * Chunk 0 is the 4-byte info chunk; chunks >= 1 carry commands at [0, hdrA-8)
 * with the strict text bank from hdrA-8 (script.js header; the /1/37 +4
 * over-claim is already settled in the container reader).
 */
export function rop6DecodeScript(bytes, { decompress } = {}) {
  const file = parseRoP6ScriptFile(bytes, { decompress });
  const chunks = rop6ChunksFromDecode(file); // Map<idx,{stream,bank}>
  let blocks = 0;
  let commands = 0;
  for (const c of file.chunks) {
    if (c.index === 0 || !c.stream) continue;
    // PERF-18: validate & count every chunk via zero-allocation header stride
    // scan instead of allocating and discarding 39,618 blocks / 303,665 cmds.
    const counts = countRoP6Script(c.stream, { bank: c.hdrA - 8, count: c.hdrB, chunkIndex: c.index });
    blocks += counts.blocks;
    commands += counts.commands;
  }
  const decoded = { file: { magic: file.magic, version: file.version, total: file.total, count: file.count }, chunks: file.chunks };
  return { decoded, chunks, blocks, commands };
}

function checkScript(decoded, counts) {
  if (decoded.file.count !== ROP6_SCRIPT_CHUNKS) fail(`script chunks ${decoded.file.count} (want ${ROP6_SCRIPT_CHUNKS})`);
  if (counts.blocks !== ROP6_SCRIPT_BLOCKS || counts.commands !== ROP6_SCRIPT_COMMANDS) {
    fail(`script decoded ${counts.blocks} blocks / ${counts.commands} commands `
      + `(want ${ROP6_SCRIPT_BLOCKS} / ${ROP6_SCRIPT_COMMANDS})`);
  }
  return counts;
}

/**
 * DERIVE the boot-entry verdict from the loaded chunk map (M-boot §1): read the
 * boot block's op3 CallBlock target (ScriptAutoBranch @0x200a58, u32@+8) and
 * prove whether that scene block ships. Never assumes; if a block 1 or its op3
 * is absent the proof reports it (a refusal, not a crash).
 * @returns {{bootBlock, target, targetShips, bootReachesScene, note}}
 */
export function rop6BootEntryProof(chunks) {
  const one = chunks.get(1);
  if (!one) fail('rop6-entry-proof: chunk 1 (boot blocks) missing');
  const { blocks } = parseRoP6Script(one.stream, {
    bank: one.bank,
    count: countMarkers(one),
    chunkIndex: 1,
  });
  const boot = blocks.find((b) => b.id === ROP6_BOOT_BLOCK);
  if (!boot) return { bootBlock: ROP6_BOOT_BLOCK, target: null, targetShips: false, bootReachesScene: false, note: 'boot block 1 not found' };
  let target = null;
  for (const cmd of boot.commands) {
    if (cmd.op === 3) { // CallBlock / ScriptAutoBranch @0x200a58
      const dv = new DataView(one.stream.buffer, one.stream.byteOffset, one.stream.length);
      target = dv.getUint32(cmd.at + 8, true);
      break;
    }
  }
  const targetShips = target !== null && shippedBlockIds(chunks).has(target);
  return {
    bootBlock: ROP6_BOOT_BLOCK,
    target,
    targetShips,
    bootReachesScene: targetShips, // block 1 only forwards to `target`
    note: targetShips
      ? 'boot block reaches its scene'
      : `op3 CallBlock -> ${target} which DOES NOT SHIP (the unique gap of the 1000..1046 chunk-2 band); the offline entry must be caller-named`,
  };
}

function countMarkers(raw) {
  const s = raw.stream;
  let n = 0;
  let at = 0;
  while (at < raw.bank) {
    if ((s[at] | (s[at + 1] << 8)) === 1) n += 1;
    at += 8 + s[at + 2];
  }
  return n;
}

function shippedBlockIds(chunks) {
  const ids = new Set();
  for (const [idx, raw] of chunks) {
    if (idx === 0) continue;
    const { blocks } = parseRoP6Script(raw.stream, { bank: raw.bank, count: countMarkers(raw), chunkIndex: idx });
    for (const b of blocks) if (b.id != null) ids.add(b.id);
  }
  return ids;
}

/** Pinned `cflUiSpriteGroup::ChangeState` state -> tail slot mapping
 *  (@T 0x246c68 / @O 0x1bc430 `tbb`; `Construct` @T 0x247020 copies record+0x14
 *  into `[this+0x50..+0x63]` and invokes `ChangeState(0)` -> fallback `1`). */
export const ROP6_SPRITEGROUP_STATE_SLOT = Object.freeze({
  [-1]: null, // clear/destroy sprite (@T 0x246caa)
  0: 0, // appear / initial (@T 0x246c86 -> +0x50)
  1: 1, // idle / normal (@T 0x246d0e -> +0x54)
  2: 2, // disappear (@T 0x246d36 -> +0x58)
  3: 3, // pressed / focus (@T 0x246d50 -> +0x5c)
  4: 4, // disabled (@T 0x246d6a -> +0x60)
  5: 3, // action / click (@T 0x246cd0 -> +0x5c + PlayUISoundFx @T 0x246d06)
});

/**
 * Read one kind-4 `cflUiSpriteGroup` leaf tail (`Construct` @T 0x247020:
 * `tail.raw` at record+0x14 -> `[this+0x50..+0x63]` as s16 `(set, data)` pairs;
 * a `(-1,-1)` pair ends the roster). Validated against the parsed set's dataCount.
 * @returns {[{set, data}]}
 */
export function rop6SpriteGroupSlots(control) {
  const raw = control?.tail?.raw;
  if (!raw || raw.length < 8) return [];
  const slots = [];
  for (let i = 0; i + 4 <= raw.length; i += 4) {
    const set = raw[i] | (raw[i + 1] << 8);
    const data = raw[i + 2] | (raw[i + 3] << 8);
    if (set === 0xffff && data === 0xffff) break; // (s16)-1 pad
    slots.push({ set, data });
  }
  return slots;
}

/** Resolve the `(set, data)` slot for a `cflUiSpriteGroup` state (`@T 0x246c68`). */
export function rop6SpriteGroupSlotForState(controlOrSlots, state = 0) {
  const idx = Object.prototype.hasOwnProperty.call(ROP6_SPRITEGROUP_STATE_SLOT, state)
    ? ROP6_SPRITEGROUP_STATE_SLOT[state]
    : null;
  if (idx === null) return null;
  const slots = Array.isArray(controlOrSlots) ? controlOrSlots : rop6SpriteGroupSlots(controlOrSlots);
  return idx < slots.length ? slots[idx] : null;
}

// ---------------------------------------------------------------------------
// the boot controller
// ---------------------------------------------------------------------------

/**
 * Build the game-6 controller. `fetchJson(path)` / `fetchBytes(path)` read
 * against the game-6 data base (`assets6/`); `canvas` is the host canvas (1:1
 * to the live surface); `surface` is the explicit live size {width,height}
 * (wins over the canvas rect); `setStatus` writes the visible status.
 */
export async function createRoP6Boot({
  fetchJson, fetchBytes, canvas = null, surface = null, gameSwitch = null, setStatus = () => {}, patchPolicy = null, patchMode = null,
} = {}) {
  if (typeof fetchJson !== 'function') fail('fetchJson required');
  if (typeof fetchBytes !== 'function') fail('fetchBytes required');
  const policy = resolveRoP6PatchPolicy({ patchPolicy, patchMode });

  const ph2T0 = Date.now(); // [p6-PH2] the manifest's own fetch time is the link probe for the deferral below
  const manifest = checkManifest(await rop6FetchManifest(fetchJson)); // [p6-PH3] the slim part in the dist bundle, manifest.json everywhere else
  // [p6-PH2] PH-03/PH-05 (PH2-boot-reality.md §3-4): with the host's transport profile the
  // LZMA runs in the decode worker; a DEFERRING profile (production) on a SLOW link (the 1.75 MB
  // manifest took >= deferAfterMs) loads the image index and the script after the title (the
  // scheduler's background lane) instead of before it; on a fast link they cost about a second and
  // the first title tap is never held. The checks and their order are the old inline sequence
  // (`loadLate`); no profile = as before.
  const ph2 = rop6Ph2ProfileOf(fetchBytes);
  const ph2ManifestMs = Date.now() - ph2T0;
  const ph2Defer = !!(ph2 && ph2.defer && rop6Ph3EffectiveMs(ph2ManifestMs, manifest) >= ph2.deferAfterMs); // [p6-PH3] size-normalized probe (full records: factor 1 = PH2's predicate exactly)
  if (ph2 && ph2.defer) ph2.deferState = `${ph2Defer ? 'on' : 'fast'}:${ph2ManifestMs}ms`;
  const late = { imageIndex: null, script: null, counts: null, chunks: null, entry: null, ready: false, error: null, stats: { manifestMs: ph2ManifestMs } };
  // BR-08: when not deferring behind title, fetch image-index, xlsx, and script000 concurrently
  // and unwrap in exact native order so error precedence is preserved with zero unhandled rejections.
  let prefetchedScriptRes = null;
  let xlsxBytes;
  if (!ph2Defer) {
    const [imageIndexRes, xlsxRes, scriptRes] = await Promise.allSettled([
      Promise.resolve().then(() => fetchJson('image-index.json')),
      Promise.resolve().then(() => fetchBytes('blobs/xlsx.png/container.bin')),
      Promise.resolve().then(() => fetchBytes('blobs/script000.png/container.bin')),
    ]);
    if (imageIndexRes.status === 'rejected') throw imageIndexRes.reason;
    late.imageIndex = checkImageIndex(imageIndexRes.value, manifest);
    setStatus('회색도시 2 자료를 읽는 중…');
    if (xlsxRes.status === 'rejected') throw xlsxRes.reason;
    xlsxBytes = asU8(xlsxRes.value, 'xlsx');
    prefetchedScriptRes = scriptRes;
  } else {
    setStatus('회색도시 2 자료를 읽는 중…');
    xlsxBytes = asU8(await fetchBytes('blobs/xlsx.png/container.bin'), 'xlsx');
  }
  const xlsxPre = ph2 ? await rop6Ph2Predecompress(ph2.decoder, rop6Ph2XlsxPayloads(xlsxBytes)) : null; // [p6-PH2]
  const tables = checkTables(xlsxPre ? parseRoP6Tables(xlsxBytes, { decompress: xlsxPre.decompress }) : parseRoP6Tables(xlsxBytes));
  late.stats.xlsx = xlsxPre ? xlsxPre.stats : null;
  setStatus('회색도시 2 대본을 읽는 중…');

  const loadLate = async () => { // [p6-PH2] the old inline sequence (index when deferred, script, its checks)
    let scriptBytes;
    if (prefetchedScriptRes) {
      const res = prefetchedScriptRes;
      prefetchedScriptRes = null;
      if (res.status === 'rejected') {
        const err = res.reason;
        throw new Error(
          'rop6-script-bytes-unstaged (expected the staged script000 container at '
          + "'blobs/script000.png/container.bin'; the pack holds it under script000.png: "
          + `${err?.message ?? err})`,
          { cause: err },
        );
      }
      scriptBytes = asU8(res.value, 'script000');
    } else {
      const [indexRes, scriptRes] = await Promise.allSettled([
        late.imageIndex ? Promise.resolve(late.imageIndex) : Promise.resolve().then(() => fetchJson('image-index.json')),
        Promise.resolve().then(() => fetchBytes('blobs/script000.png/container.bin')),
      ]);
      if (!late.imageIndex) {
        if (indexRes.status === 'rejected') throw indexRes.reason;
        late.imageIndex = checkImageIndex(indexRes.value, manifest);
      }
      if (scriptRes.status === 'rejected') {
        const err = scriptRes.reason;
        throw new Error(
          'rop6-script-bytes-unstaged (expected the staged script000 container at '
          + "'blobs/script000.png/container.bin'; the pack holds it under script000.png: "
          + `${err?.message ?? err})`,
          { cause: err },
        );
      }
      scriptBytes = asU8(scriptRes.value, 'script000');
    }
    const scriptPre = ph2 ? await rop6Ph2Predecompress(ph2.decoder, rop6Ph2ScriptPayloads(scriptBytes)) : null; // [p6-PH2]
    const decodedScript = rop6DecodeScript(scriptBytes, { decompress: scriptPre ? scriptPre.decompress : (p) => decompressLzmaAlone(p) });
    const script = checkScript(decodedScript.decoded, decodedScript);
    const entry = rop6BootEntryProof(decodedScript.chunks);
    if (entry.bootReachesScene) {
      // Never assume pack 5: this build's boot block forwards to a DELETED scene.
      fail(`unexpected: boot entry ${entry.bootBlock} reaches a shipped scene (${entry.target}); M-boot §1 expects 1001 absent`);
    }
    late.counts = script;
    late.script = { ...script, chunks: decodedScript.chunks };
    late.chunks = decodedScript.chunks;
    late.entry = entry;
    late.stats.script = scriptPre ? scriptPre.stats : null;
    late.ready = true;
  };
  let lateP;
  let queueLate = null; // [p6-PH2]
  let fallbackTitleTimer = null;
  if (ph2Defer) {
    // [p6-PH2] a transient fetch failure is retried (1 s, 3 s); the title milestone opens the
    // background lane (createRoP6TitleHosts), and a title that never reports opens it after 45 s.
    // A refused attempt is queued again by the next boot.ready() (the player's next title tap).
    queueLate = () => {
      late.error = null;
      const p = ph2.scheduler.bg(async () => {
        let lastErr = null;
        for (const waitMs of [0, 1000, 3000]) {
          if (waitMs) await new Promise((r) => { setTimeout(r, waitMs); });
          try { await loadLate(); return true; } catch (err) { lastErr = err; }
        }
        throw lastErr;
      }, { prio: 0, label: 'boot-script' });
      p.catch((err) => { late.error = err; });
      return p;
    };
    lateP = queueLate();
    fallbackTitleTimer = setTimeout(() => {
      fallbackTitleTimer = null;
      ph2.milestone('title');
    }, 45000);
    if (fallbackTitleTimer && typeof fallbackTitleTimer.unref === 'function') fallbackTitleTimer.unref();
    // LK-05: clear the 45 s fallback timer as soon as the title milestone fires.
    ph2.scheduler.when('title').then(() => {
      if (fallbackTitleTimer !== null) {
        clearTimeout(fallbackTitleTimer);
        fallbackTitleTimer = null;
      }
    });
  } else {
    await loadLate();
    lateP = Promise.resolve(true);
  }

  const resolved = rop6SurfaceSize({ surface, canvas });
  if (canvas) {
    canvas.width = resolved.width;
    canvas.height = resolved.height;
  }
  let ctx2d = null;
  if (canvas && typeof canvas.getContext === 'function') {
    try { ctx2d = canvas.getContext('2d'); } catch { ctx2d = null; }
  }

  // [p6-AS step 3] H-AY1: a FRESH store sizes its char arrays (charPositions,
  // costume wear/buy) by GetCharCnt @0x151618 = GetXlsCount(0xd) = the live
  // SET_13 row count (59 shipped) — NOT 0, or GetCosData answers -1 for every
  // char (empty arrays) and no portrait layer ever matches. A RESUMED store
  // keeps its save bytes (the D/A decodes size from the payload headers).
  // [p6-AO round 10] profileCount = GetCharProfileCnt @0x151644 =
  // GetXlsCount(0xe) = the live SET_14 row count (597 shipped) — sizes the
  // charProfile pool + guards op106 (a RESUMED store adopts from `cp`).
  const gs = gameSwitch ?? createRoP6GameSwitch({ charCount: tables?.sheets?.SET_13?.count ?? 0, profileCount: tables?.sheets?.SET_14?.count ?? 0, patchPolicy: policy });
  // [P6-C01 audit-fix, codex A-01] a PROVIDED store installed from an
  // A-only envelope (the app's readRoP6Save -> gameSwitch shape) never
  // ran the GameSwitch-init equivalents: install creates an unsized
  // store, while the device sizes its char arrays at GS init
  // (InitCharPosition @0x1a29f4 = GetCharCnt words; InitCosWearData
  // @0x151e34) BEFORE any load, and LoadAData runs an unwritten
  // challenge lane in init mode (@0x1f07c8 -> InitChallengeData
  // @0x1a1da4). Adopt the fresh table-sized arrays for every lane the
  // install left unsized, and seed below when the A load recorded the
  // challenge slot unwritten (gs.aSlotsPresent, save.js).
  const cc13 = tables?.sheets?.SET_13?.count ?? 0;
  const pc14 = tables?.sheets?.SET_14?.count ?? 0;
  if (gameSwitch != null && ((gs.charCount === 0 && cc13 > 0) || (gs.profileCount === 0 && pc14 > 0))) {
    const freshDims = createRoP6GameSwitch({ charCount: cc13, profileCount: pc14, patchPolicy: policy });
    if (gs.charCount === 0 && cc13 > 0) {
      gs.charCount = cc13;
      if (gs.charPositions.length === 0) gs.charPositions = freshDims.charPositions;
      if (gs.costume.wear.length === 0) gs.costume = freshDims.costume;
      if (gs.cosBuy.length === 0) gs.cosBuy = freshDims.cosBuy;
      if (gs.charBits.length <= 1) gs.charBits = freshDims.charBits;
    }
    if (gs.profileCount === 0 && pc14 > 0) {
      gs.profileCount = pc14;
      if (gs.charProfile.length <= 1) gs.charProfile = freshDims.charProfile;
    }
  }
  const challengeUnwritten = Array.isArray(gs.aSlotsPresent) && !gs.aSlotsPresent.includes('challenge');
  // [p6-AS step 6] H-CC2 anchor (c): the InitChallenge @0x151032 newread
  // seed runs ONCE on a fresh store (never on resume — a resumed store
  // keeps its save bytes) with the REAL SET_19 s8 row+0x14 (25 ones
  // shipped; the record pins the shape, the sheet carries the rows).
  // [audit-fix] an A-only resume whose challenge lane was never written
  // takes the same seed: that is LoadAData's init-mode leg, not a resume.
  if (gameSwitch == null || challengeUnwritten) {
    const s19 = tables?.sheets?.SET_19;
    if (s19 && Number.isInteger(s19.count)) {
      gs.seedChallengeNewread({
        count: s19.count,
        s8at: (r) => new DataView(s19.rows.buffer, s19.rows.byteOffset + r * s19.stride, s19.stride).getInt8(0x14),
      });
    }
  }
  const assets = createRop6AssetLoader({ fetchBytes, fetchJson, manifest });

  let suspended = false;
  const inputQueue = [];
  let inputSeq = 0;
  function enqueue(evt) {
    inputSeq += 1;
    const record = Object.freeze({ seq: inputSeq, ...evt });
    inputQueue.push(record);
    return record;
  }
  const checkU16 = (n, what) => {
    if (!Number.isInteger(n) || n < 0 || n > 0xffff) fail(`${what} ${String(n)} outside u16 device px (native uxth; the port refuses)`);
    return n;
  };
  const touchPress = (x, y) => enqueue({ kind: 'touch', phase: 'press', x: checkU16(x, 'x'), y: checkU16(y, 'y') });
  const touchMoved = (x, y) => enqueue({ kind: 'touch', phase: 'moved', x: checkU16(x, 'x'), y: checkU16(y, 'y') });
  const touchRelease = (x, y) => enqueue({ kind: 'touch', phase: 'release', x: checkU16(x, 'x'), y: checkU16(y, 'y') });

  function status() {
    return Object.freeze({
      format: ROP6_BOOT_FORMAT,
      phase: 'boot',
      suspended,
      queued: inputQueue.length,
      surface: Object.freeze({ ...resolved }),
      census: Object.freeze({
        fttContainers: manifest.counts.fttContainers,
        imageSets: manifest.counts.imageSets,
        mp3: manifest.counts.nonPng.mp3,
        hotSets: manifest.delivery.hotSets.length,
      }),
      tables: Object.freeze({ sets: tables.setCount, soundRows: ROP6_SOUND_ROWS }),
      // [p6-PH2] a deferred script answers `pending` until it landed (boot.ready())
      script: late.ready
        ? Object.freeze({ chunks: late.counts.decoded.file.count, blocks: late.counts.blocks, commands: late.counts.commands })
        : Object.freeze({ chunks: null, blocks: null, commands: null, pending: true }),
      entry: late.ready
        ? Object.freeze({ ...late.entry })
        : Object.freeze({ bootBlock: ROP6_BOOT_BLOCK, target: null, targetShips: null, bootReachesScene: null, pending: true, note: 'rop6-ph2-script-pending' }),
      ctx2d: Boolean(ctx2d),
    });
  }

  return {
    format: ROP6_BOOT_FORMAT,
    manifest,
    get imageIndex() { return late.imageIndex; }, // [p6-PH2] (late fields: null until boot.ready() when deferred)
    tables,
    get script() { return late.script; },
    get chunks() { return late.chunks; },
    get entry() { return late.entry; },
    /** [p6-PH2] resolves once the script (+ index) landed; rejects with the named refusal (a later call retries). */
    ready: () => { if (queueLate && late.error && !late.ready) lateP = queueLate(); return lateP; },
    lateReady: () => late.ready,
    ph2Stats: () => ({ defer: ph2Defer, ready: late.ready, error: late.error ? String(late.error.message || late.error) : null, ...late.stats }),
    gameSwitch: gs,
    patchPolicy: policy,
    assets,
    surface: { ...resolved },
    dispose() {
      if (fallbackTitleTimer !== null) {
        clearTimeout(fallbackTitleTimer);
        fallbackTitleTimer = null;
      }
      try { assets?.clearCache?.(); } catch { /* best-effort */ }
    },
    canvas,
    ctx2dOf: () => ctx2d,
    inputQueue,
    touchPress,
    touchMoved,
    touchRelease,
    suspend: () => { suspended = true; return Object.freeze({ suspended: true }); },
    resume: () => { suspended = false; return Object.freeze({ suspended: false }); },
    suspendedOf: () => suspended,
    status,
  };
}

// ---------------------------------------------------------------------------
// the title host: real form 33, real sprite art, real tap
// ---------------------------------------------------------------------------

function freezeTitle(value) {
  if (value && typeof value === 'object' && Object.isFrozen(value)) return value;
  if (Array.isArray(value)) return Object.freeze(value.map(freezeTitle));
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) value[key] = freezeTitle(value[key]);
    return Object.freeze(value);
  }
  return value;
}

/**
 * The title's interactive controls. The engine activates on release-inside
 * (touch type 3) at `TitleMenu::m_pnlTouch_AllOver__OnKeypress` @0x17dd54; the
 * button visuals are `SpriteGroup` controls (kind 4). The formal TOUCHABLE id-word
 * mask `isTouchable` (@0x10f2f5: `(id&0x1c000)==0x4000`) matches ZERO shipped
 * title controls this round (recorded in M-boot §3) — a strict-gate wiring would
 * fire nothing, so the boot wires the visible, non-degenerate SpriteGroup/Panel
 * controls by hit rect (which is what `createUiSession`/`formHitAt` actually
 * resolves to fire a keypress). The handler NAMES are boot-local slots (the
 * per-control `cBaseFormTitle::__<el>__OnKeypress` thunk bodies are the P6-O
 * lane's, unre-derived offline and named as such); FIRING them on a real tap
 * proves the button answers, and New Game routes to the interpreter only when the
 * host hands BOTH a session AND a block id.
 */
function titleWiring(form) {
  const wiring = new Map();
  const registryIndex = new Map();
  form.regOrder.forEach((control, i) => {
    registryIndex.set(control, i);
    const visible = (control.idWord & 0x00008000) === 0; // bit15 hidden (Show(1) clears @0x1ba4a0)
    const interactive = (control.kind === 4 || control.kind === 9) && control.runtimeW > 0 && control.runtimeH > 0;
    if (visible && interactive) {
      wiring.set(control, { handler: `TitleMenu#${control.id16}#reg${i}`, panel: control, event: 1 });
    }
  });
  return { wiring, registryIndex };
}

/**
 * Build the real title hosts over staged bytes: form 33 tree + SpriteGroup art
 * (set 394 -> image set 463 through the real container loader) + a UI session
 * that answers a real tap + a painter that blits the frames and reports pixel
 * counts. `session` (optional) is the interpreter — a New Game tap routes here.
 */
const ROP6_TITLE_BG_OFFSET = 92; // m_pnlBGImageArea (form 33, anchored 0,0,1280,768)
const ROP6_TITLE_BG_IMAGE_SET = 463;
const ROP6_TITLE_BG_IMAGE_INDEX = 0;

function rop6FindTitleBgPanel(nodes) {
  for (const node of nodes || []) {
    if (node.offset === ROP6_TITLE_BG_OFFSET) return node;
    const found = rop6FindTitleBgPanel(node.children);
    if (found) return found;
  }
  return null;
}

function rop6BuildTitleBgCall(bgControl, titleAdj, imageCache) {
  if (!bgControl) return null;
  const key = `${ROP6_TITLE_BG_IMAGE_SET}/${ROP6_TITLE_BG_IMAGE_INDEX}`;
  const im = imageCache.get(key);
  if (!im) return null;
  const box = (titleAdj && titleAdj.get(bgControl.offset)) || { x: 0, y: 0, w: 1280, h: 768 };
  const x = box.x + Math.trunc((box.w - im.w) / 2);
  const y = box.y + Math.trunc((box.h - im.h) / 2);
  return {
    kind: 'panel-bg',
    reg: bgControl.id16,
    live: false,
    parts: [{ image: key, x, y, flip: 0, fx: null }],
  };
}

function rop6BuildTitleControlCall(control, bgControl, bgCall, plans, liveSet, tick) {
  if (control === bgControl && bgCall) return bgCall;
  const plan = plans.find((p) => p.control === control);
  if (!plan) return null;
  const live = liveSet.has(control.offset);
  const cutIdx = live ? roP6CutAtTick(plan.cuts, tick) : 0;
  const parts = plan.cutFrames[cutIdx] || plan.cutFrames[0];
  return { kind: 'sprite', parts, reg: control.id16, live };
}

function rop6SeedTitleBgImage(form, needTitleImages) {
  const bgControl = rop6FindTitleBgPanel(form.children);
  needTitleImages.set(
    `${ROP6_TITLE_BG_IMAGE_SET}/${ROP6_TITLE_BG_IMAGE_INDEX}`,
    { set: ROP6_TITLE_BG_IMAGE_SET, img: ROP6_TITLE_BG_IMAGE_INDEX },
  );
  return bgControl;
}

async function rop6LoadTitleImages(assets, needTitleImages, imageCache, stats) {
  const imageReqs = [...needTitleImages.entries()];
  const loadedTitleImages = await Promise.all(imageReqs.map(([, { set, img }]) => assets.loadImage(set, img)));
  for (let i = 0; i < imageReqs.length; i += 1) {
    imageCache.set(imageReqs[i][0], loadedTitleImages[i]);
    stats.imageKeys += 1;
  }
}

export async function createRoP6TitleHosts({
  fetchBytes,
  fetchJson,
  tables,
  surface,
  manifest = null,
  session = null,
  newGameBlock = null,
  createDrawable = null,
  createAudioElement = null,
  audioLogCap = 0, // [p6-RB] PH-09: the live host caps the controller's call log (0 = unbounded, the test default)
  patchPolicy = null,
  patchMode = null,
} = {}) {
  if (typeof fetchBytes !== 'function') fail('title hosts: fetchBytes required');
  if (!tables?.sheets?.SET_01) fail('title hosts: parsed xlsx tables required');
  if (!surface || !Number.isInteger(surface.width) || !Number.isInteger(surface.height)
    || surface.width <= 0 || surface.height <= 0) {
    fail('title hosts: live surface {width,height} required (never a baked size)');
  }
  const policy = resolveRoP6PatchPolicy({ patchPolicy, patchMode });

  // BR-08: fetch gameui info + title form blob concurrently.
  const [infoRes, titleRes] = await Promise.allSettled([
    Promise.resolve().then(() => fetchBytes('blobs/gameui.png/0.bin')),
    Promise.resolve().then(() => fetchBytes(`blobs/gameui.png/1_${ROP6_TITLE_FORM_INDEX}.bin`)),
  ]);
  if (infoRes.status === 'rejected') throw infoRes.reason;
  const infoBytes = asU8(infoRes.value, 'gameui info');
  if (infoBytes.length < 12) fail(`gameui info ${infoBytes.length} < 12`);
  const formCount = new DataView(infoBytes.buffer, infoBytes.byteOffset, infoBytes.byteLength).getUint32(0, true);
  if (formCount !== ROP6_GAMEUI_FORM_COUNT) fail(`gameui info count ${formCount} (want ${ROP6_GAMEUI_FORM_COUNT})`);

  if (titleRes.status === 'rejected') throw titleRes.reason;
  const titleBytes = asU8(titleRes.value, 'title form');
  const form = parseRoP6Form(titleBytes, { formIndex: ROP6_TITLE_FORM_INDEX });
  if (form.formId !== ROP6_TITLE_FORM_ID) fail(`title hosts: form id ${form.formId} (want ${ROP6_TITLE_FORM_ID})`);
  // [p6-VPF] F4: the OnResize cascade (the host painted authored (0,0) while
  // the device anchors: touch 525,503 / credit 494,733 / logo 205,147).
  let titleAdj = null;
  try {
    titleAdj = rop6AdjustFormTree(form, titleBytes);
  } catch {
    titleAdj = null;
  }

  // SpriteGroup art: collect every kind-4 control's slot-0 (set, data) reference
  // and validate it against the real set/blob + image loader (empirical tail).
  const groups = [];
  const visit = (c) => {
    if (c.kind === 4) groups.push(c);
    for (const child of c.children) visit(child);
  };
  for (const top of form.children) visit(top);

  const assets = createRop6AssetLoader({ fetchBytes, fetchJson, manifest });
  const spriteSets = new Map(); // setId -> parsed
  const imageCache = new Map(); // `${imageSet}/${img}` -> {w,h,rgba}
  const plans = []; // {control, parts:[{image,...}], set, data}
  const stats = { groups: groups.length, setsLoaded: 0, imageKeys: 0, refusedGroups: [] };
  const validGroups = [];
  const needSetIds = new Set();
  for (const control of groups) {
    const slots = rop6SpriteGroupSlots(control);
    // [p6-VPF] VPF3: steady = SLOT 1 (ProcessTick @0x246e7a auto-advances
    // the slot-0 appear without taps; slot 1 sits inside the 4-pair tail).
    if (slots.length < 2 || slots[1].set !== ROP6_TITLE_SPRITE_SET) {
      stats.refusedGroups.push({ reg: control.id16, why: 'sprite group slot-1 set not the proven title set 394 (tail unvalidated)' });
      continue;
    }
    const { set, data } = slots[1];
    needSetIds.add(set);
    validGroups.push({ control, set, data });
  }
  const sortedSetIds = [...needSetIds].sort((a, b) => a - b);
  const loadedSetBytes = await Promise.all(
    sortedSetIds.map((set) => fetchBytes(`blobs/sprite.png/1_${set}.bin`)),
  );
  for (let i = 0; i < sortedSetIds.length; i += 1) {
    const set = sortedSetIds[i];
    spriteSets.set(set, parseRoP6SpriteSet(asU8(loadedSetBytes[i], `sprite set ${set}`), set));
    stats.setsLoaded += 1;
  }
  // Collect every referenced image key across valid groups and load concurrently (BR-08).
  const needTitleImages = new Map();
  const bgControl = rop6SeedTitleBgImage(form, needTitleImages);
  const readyGroups = [];
  for (const g of validGroups) {
    const parsed = spriteSets.get(g.set);
    if (g.data >= parsed.spriteDatas.length) {
      stats.refusedGroups.push({ reg: g.control.id16, why: `data ${g.data} past set ${g.set} count ${parsed.spriteDatas.length}` });
      continue;
    }
    const rec = parsed.spriteDatas[g.data];
    for (const cut of rec.cuts) {
      const rawFrame = parsed.frames[cut.frame];
      if (!rawFrame) continue;
      for (const part of rawFrame.parts) {
        const key = `${parsed.header.imageSetNo}/${part.image}`;
        if (!needTitleImages.has(key)) needTitleImages.set(key, { set: parsed.header.imageSetNo, img: part.image });
      }
    }
    readyGroups.push({ ...g, parsed, rec });
  }
  await rop6LoadTitleImages(assets, needTitleImages, imageCache, stats);
  const bgCall = rop6BuildTitleBgCall(bgControl, titleAdj, imageCache);
  for (const { control, set, data, parsed, rec } of readyGroups) {
    // [p6-VPF] F4: plan at the cascade origin (authored fallback only when
    // the cascade refused — production always anchors).
    const ao = titleAdj ? titleAdj.get(control.offset) : null;
    const origin = ao ? { x: ao.x, y: ao.y } : { x: control.runtimeX, y: control.runtimeY };
    const dims = {
      get: (i) => {
        const found = imageCache.get(`${parsed.header.imageSetNo}/${i}`);
        return found ? { w: found.w, h: found.h } : null;
      },
    };
    // Precompute every cut's parts (the stepper selects per drawList tick;
    // part-link fx applies the proven fillFx legs — DrawFrameImplFx honors
    // part+8 @0x24d114-22; the bit4 selector case stays inert inside
    // applyRoP6LinkFx, recorded OPEN).
    const cutFrames = [];
    for (const cut of rec.cuts) {
      const planned = describeRoP6Cut(parsed, origin, cut, { set });
      if (!planned) { cutFrames.push(null); continue; }
      const framed = describeRoP6Frame(parsed, planned.frameIdx, {
        pt: planned.origin, extra: planned.cutExtra, fx: planned.fx, images: dims,
      });
      for (const p of framed.parts) {
        if (p.link) {
          const link = parsed.links[p.link];
          if (link) applyRoP6LinkFx(p.fx, link, {});
        }
      }
      cutFrames.push(framed.parts.map((p) => ({ ...p, image: `${parsed.header.imageSetNo}/${p.image}` })));
    }
    if (!cutFrames[0]) { stats.refusedGroups.push({ reg: control.id16, why: 'cut-null' }); continue; }
    plans.push({ control, set, data, cuts: rec.cuts, cutFrames });
  }

  const drawables = new Map();
  if (createDrawable) {
    const entries = [...imageCache.entries()];
    const created = await Promise.all(
      entries.map(([key, im]) => createDrawable({ key, w: im.w, h: im.h, rgba: im.rgba })),
    );
    for (let i = 0; i < entries.length; i += 1) {
      drawables.set(entries[i][0], created[i]);
    }
  }
  const ph2 = rop6Ph2ProfileOf(fetchBytes); // [p6-PH2] the title's art is resident: the background lane (the deferred script, prefetches) may start
  if (ph2) ph2.milestone('title');

  // UI session + tap handling. The pack-6 title form has ZERO controls passing
  // the `isTouchable` gate (@0x10f2f5: `(id&0x1c000)==0x4000`), so every tap is a
  // FORM self-hit that the engine answers through `TitleMenu::
  // m_pnlTouch_AllOver__OnKeypress` @0x17dd54, which fires on RELEASE-INSIDE
  // (touch type 3). The per-button screen rects that split AllOver into New Game
  // / Continue are the P6-O lane's (unresolved offline), so the boot models the
  // PROVEN form-level tap: press inside the form rect captures, release inside
  // fires AllOver(type 3). New Game routes to the interpreter ONLY when the host
  // hands BOTH a session and a caller-named block (never an invented entry).
  const { wiring, registryIndex } = titleWiring(form);
  const handlers = new Map();
  for (const [control, entry] of wiring) {
    handlers.set(entry.handler, (f, e) => freezeTitle({ fired: entry.handler, reg: registryIndex.get(control), id16: control.id16, touchType: e.touchType }));
  }
  const formRect = { runtimeX: 0, runtimeY: 0, runtimeW: surface.width, runtimeH: surface.height, idWord: 0, x: 0, y: 0, w: surface.width, h: surface.height };
  function newGameLeg() {
    if (session && Number.isInteger(newGameBlock)) return { status: 'fire-script', block: newGameBlock };
    return { status: 'refused', why: 'rop6-newgame-block-unnamed (play loop is caller-named; never an invented entry)' };
  }
  let ui = null;
  let entered = false;
  let pressInside = false;
  function enterForm(id = ROP6_TITLE_FORM_ID) {
    if (id !== ROP6_TITLE_FORM_ID) throw new Error(`rop6-form-unavailable (title hosts mount form ${ROP6_TITLE_FORM_ID} only; got ${id})`);
    ui = createUiSession(form, { originX: 0, originY: 0, runtimeW: surface.width, runtimeH: surface.height, wiring, registryIndex, patchPolicy: policy });
    pressInside = false;
    entered = true;
    return freezeTitle({ formId: ROP6_TITLE_FORM_ID, registered: form.regOrder.length, groups: groups.length, touchable: wiring.size });
  }
  function handleInput(evt) {
    if (!entered) throw new Error('rop6 title: enterForm required before handleInput');
    if (!evt || evt.kind !== 'touch') return freezeTitle({ status: 'ignored', reason: 'rop6-key-path-unknown', seq: evt?.seq ?? null });
    const inside = isAreaInner(formRect, evt.x, evt.y, null);
    const phase = evt.phase === 'press' ? 'press' : evt.phase === 'moved' ? 'move' : evt.phase === 'release' ? 'release' : null;
    if (!phase) throw new Error(`rop6 title: unknown touch phase '${String(evt.phase)}'`);
    const out = ui[phase](evt.x, evt.y);
    if (out.status === 'fire') {
      const fired = dispatchKeypress(form, out, handlers);
      return freezeTitle({ ...fired, seq: evt.seq });
    }
    if (phase === 'press') { pressInside = inside; return freezeTitle({ status: 'press-captured', inside, seq: evt.seq }); }
    if (phase === 'release') {
      const tt = touchType(ROP6_TOUCH_RELEASE, inside && pressInside);
      pressInside = false;
      if (tt === 3) { // release-inside -> m_pnlTouch_AllOver @0x17dd54 fires
        return freezeTitle({ status: 'fire', handlerId: 'TitleMenu::m_pnlTouch_AllOver', touchType: 3, newGame: newGameLeg(), seq: evt.seq });
      }
      return freezeTitle({ status: 'release-outside', touchType: tt, seq: evt.seq });
    }
    return freezeTitle({ ...out, seq: evt.seq });
  }
  // [p6-VPF] VPF3: the title loops that paint LIVE (stepped per drawList
  // tick): touch @496 (394:9, 30-cut blink) + logo @612 (394:19, 38-cut
  // shine). They ride tree order over the DP memo raster (neither overlaps
  // a later-tree control: touch (525,503,223,47) and logo (205,147,980,373)
  // vs 433/account/rating — disjoint). The vignette @160 stays PINNED at
  // cut 0 (fullscreen underlay: z-order + the DP memo forbid live paint).
  const ROP6_TITLE_LIVE_OFFS = new Set([496, 612]);
  function drawList(tick = 0) {
    if (!entered) throw new Error('rop6 title: enterForm required before drawList');
    const t = Number.isInteger(tick) && tick >= 0 ? tick : 0;
    let skippedHidden = 0;
    const calls = [];
    const visitDraw = (control) => {
      if ((control.idWord & 0x00008000) !== 0) { skippedHidden += 1; return; } // bit15 skip subtree @0x19d074 (p5 shape, re-checked)
      const call = rop6BuildTitleControlCall(control, bgControl, bgCall, plans, ROP6_TITLE_LIVE_OFFS, t);
      if (call) calls.push(call);
      for (const child of control.children) visitDraw(child);
    };
    for (const top of form.children) visitDraw(top);
    return freezeTitle({ formId: ROP6_TITLE_FORM_ID, calls, stats: { spriteCalls: calls.length, skippedHidden, imageKeys: stats.imageKeys } });
  }
  const formHost = { enterForm, handleInput, drawList };

  // Painter: blit every sprite frame part through the REAL blit path and report
  // the per-frame source-pixel total (a count is not proof — the boot test's
  // software raster reads back non-transparent DST pixels).
  let paintedPixels = 0;
  const painters = {
    paint(ctx2d, list) {
      if (!ctx2d || typeof ctx2d.drawImage !== 'function') throw new Error('rop6 paint: ctx2d with drawImage required (structure probes must not call paint)');
      if (!list || list.formId !== ROP6_TITLE_FORM_ID) throw new Error(`rop6 paint: drawList form ${String(list?.formId)} (want ${ROP6_TITLE_FORM_ID})`);
      let parts = 0;
      let framePixels = 0;
      for (const call of list.calls) {
        for (const part of call.parts) {
          const drawable = drawables.get(part.image);
          if (!drawable) continue;
          const im = imageCache.get(part.image);
          const p = describeRoP6Blit({
            imgW: im.w, imgH: im.h, sx: 0, sy: 0, sw: im.w, sh: im.h, dx: part.x, dy: part.y, flip: part.flip, fx: part.fx,
          });
          if (p.draw) { paintRoP6Blit(ctx2d, p, drawable); parts += 1; framePixels += opaqueOf(im.rgba); } // [p6-DP] PH-07: per-image memo
        }
      }
      paintedPixels = framePixels; // per-frame source-pixel total (not cumulative)
      return freezeTitle({ painted: parts, pixels: framePixels });
    },
    pixels: () => paintedPixels,
  };

  // Audio: SOUND-sheet id -> file (controller resolveSound refuses unplayable /
  // download-lane ids by name); executor sounds on injected elements.
  const soundRows = tables.sheets.SET_01.count;
  // [p6-AJ] AA §6 hunk (2b): the EXECUTOR now drives the injected elements too
  // (the controller keeps its own bus:slot element lane, bgm / 1:0 / 2:1 — the
  // same factory the playBgmBySheetId leg uses, keyed by the controller's own
  // domId). onSound replays one interpreter-derived action in engine order.
  const controller = createRoP6AudioController({
    tables,
    soundExists: rop6AudioHasFromManifest(manifest),
    vibEnabled: rop6OptionVib(session),
    createAudioElement: createAudioElement ? ({ key, bus, slot }) => createAudioElement({ domId: `rop6-snd-${key}`, key, bus, slot }) : null,
    callLogCap: audioLogCap, // [p6-RB] PH-09
    patchPolicy: policy,
  });
  const audio = {
    playBgmBySheetId(id) {
      if (!Number.isInteger(id) || id < 0 || id >= soundRows) throw new Error(`rop6 title: BGM id ${String(id)} outside SOUND rows 0..${soundRows - 1}`);
      const s = controller.resolveSound(id); // throws named on the unplayable/download lanes
      if (!createAudioElement) throw new Error('rop6 audio: createAudioElement required to sound');
      // [p6-AU] TitleMenu::__Init T @0x1cf1b0-0x1cf1f2 / MainMenuState::__CreateNextMenu T @0x1e3cc6-0x1e3cf6:
      // ChSetVol(0, s8 GS[0x329e2] BGM opt byte, 0) (@T 0x1cf1c6-0x1cf1de / @T 0x1e3cc8-0x1e3ce2) then ChPlaySound(0, id,
      // 0, -1, 0) (@T 0x1cf1e2-0x1cf1f2 / @T 0x1e3ce6-0x1e3cf6) on THE ONE BGM channel (the element op93 uses); stored
      // vol := opt, so the live mix is mix(opt, opt) exactly like the device.
      controller.chSetVol(0, 0, controller.getBusOption(0));
      controller.chPlaySound(0, 0, id, -1);
      return freezeTitle({ id, file: s.name });
    },
    resolveSound: (id) => controller.resolveSound(id),
    // [p6-AU] host verbs for the loop and the host: the per-guest-tick ProcSound step, ChStopAll, the dialogue voice,
    // vibration, the voice gate, the media-end report, the boot seeding.
    tick: () => controller.tick(),
    stopAll: () => controller.stopAll(),
    isPlayingVoice: () => controller.isPlayingVoice(),
    setVoicePlayable: (fn) => controller.setVoicePlayable(fn),
    setVibHost: (fn) => controller.setVibHost(fn),
    channelEnded: (bus, slot) => controller.channelEnded(bus, slot),
    initFirstVolValue: (vols) => controller.initFirstVolValue(vols), // [p6-AUA] InitFirstVolValue @T 0x18e914
    chPlaySound: (bus, slot, id, loop) => controller.chPlaySound(bus, slot, id, loop), // [p6-AUA] the backlog replay's ChPlaySound(2,id,0,1) @T 0x1ae8c8
    // PrintTalk::PrintTextStart T @0x1b4e60 -> bl ChPlaySound @0x1b4f48: ChPlaySound(2, voice, 0, 1, 0) (ChPlaySound
    // itself stops a slot-0 voice still playing, @T 0x18e360-0x18e3ae); skipped while [IngameEvent+5] (skip) is set
    // (@0x1b4f2a-0x1b4f2e); voice == -1 is ChPlaySound's silent id<0 return (@T 0x18e31c).
    onDialogueVoice(voice, { skip = false } = {}) {
      if (skip || !Number.isInteger(voice) || voice < 0) return null;
      return controller.chPlaySound(2, 0, voice, 1);
    },
    setVibOption: (on) => controller.setVibOption(on),
    getVibOption: () => controller.getVibOption(),
    onVib: (e, opts) => rop6RunVib(controller, e, opts),
    // [p6-AJ] AA §6 hunk (2b) verbatim semantics: a refused play (unplayable /
    // download lane / FX-slot-2 @0x13dfe1) RECORDS NOTHING and never throws
    // into the loop; a good action executes through the controller's ordered
    // engine-order lane (volume-before-start @0x13dfb8, voice duck @0x13dd8d).
    onSound(action) {
      if (!action) return null;
      try { return controller.execute(action); }
      catch (err) {
        if (isPackError(err, 'ROP6_AUDIO')) return { refused: err.kind, id: err.id ?? null };
        throw err;
      }
    },
    // the ordered play/stop/volume/duck log the executor produced (browser
    // proofs read the CONTROLLER's calls, never a real speaker).
    calls: () => controller.callsOf(),
    // [p6-AO round 10 step b] H-CC5 (CC handoff): the collection sound-mode
    // verbs, forwarded with the controller as receiver (stopPreview reads
    // `this`; the guest @0x169ce6-ec legs are modelled in audio.js).
    enterSoundMode: () => controller.enterSoundMode(),
    previewSound: (id) => controller.previewSound(id),
    stopPreview: () => controller.stopPreview(),
    leaveSoundMode: () => controller.leaveSoundMode(),
    // [p6-CE round 10] the UI-sound verbs the option screen + hub voice leg
    // call (H-CE1/H-CE2): tab PlayUISoundFx @0x17b00c, the SndVol trio via
    // setRoP6Volumes, the row sample PlayUISoundFxForOption @0x13e188, the
    // QA call log, and the voice stop/execute pair. CROSS-OWNED FIX (the
    // facade is AX/AO's): without these every sound-tab/row tap threw "<verb>
    // is not a function" into the fatal overlay — see HANDOFFS in the CE record.
    playUISound: (name) => controller.playUISound(name),
    playOptionSample: (bus, name) => controller.playOptionSample(bus, name),
    setVolumes: (vols, opts) => controller.setVolumes(vols, opts),
    stopChannel: (bus, slot) => controller.stopChannel(bus, slot),
    execute: (action) => controller.execute(action),
    callsOf: () => controller.callsOf(),
    // [p6-RB] PH-09: O(1) reads for the per-frame oracle (no log copy):
    // the all-time call count and { count, first } of the 'play' calls.
    callCount: () => controller.callCount(),
    playStats: () => controller.playStats(),
    markSoundBase: () => controller.markSoundBase(),
    soundStatsSinceMark: () => controller.soundStatsSinceMark(),
  };

  function releaseDrawables() {
    for (const d of drawables.values()) releaseDrawable(d);
    drawables.clear();
    imageCache.clear();
    spriteSets.clear();
  }

  return Object.freeze({
    formHost,
    painters,
    audio,
    assets,
    form,
    releaseDrawables,
    dispose() {
      releaseDrawables();
      try { controller.stopAll(); } catch { /* best-effort */ }
    },
    stats: freezeTitle({
      formId: ROP6_TITLE_FORM_ID,
      registered: form.regOrder.length,
      wired: wiring.size,
      strictTouchable: form.regOrder.filter((c) => (((c.idWord >>> 0) & 0x1c000) === 0x4000)).length,
      groups: groups.length,
      groupsPaintable: plans.length,
      spriteSets: stats.setsLoaded,
      imageKeys: stats.imageKeys,
      refusedGroups: stats.refusedGroups.length,
    }),
  });
}

function countOpaque(rgba) {
  let n = 0;
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] > 0) n += 1;
  return n;
}

// [p6-DP] PH-07 (PH1 §5.1/§9.7): the title painter's per-frame source-pixel
// diagnostic re-scanned every decoded title image's alpha plane on EVERY frame
// (1.61 Mpx / 6.5 MB of RGBA per frame: 96-98% of a 4x-6x phone main thread).
// A decoded image's bytes never change after decode, so its opaque count is a
// per-image constant: memoised per RGBA buffer (WeakMap — released with the
// image). The published `rop6Paint` value is unchanged.
const opaqueMemo = new WeakMap();
export function opaqueOf(rgba) {
  let n = opaqueMemo.get(rgba);
  if (n === undefined) {
    n = countOpaque(rgba);
    opaqueMemo.set(rgba, n);
  }
  return n;
}

// ---------------------------------------------------------------------------
// the play loop: interpreter -> published scene -> player-verb waits
// ---------------------------------------------------------------------------

/**
 * Play-clear colour: `IngameMain::Draw` @0x176340 fills `-0x1000000` (ARGB
 * opaque black) when the state byte is 0 (scene.js clear op); fresh scene with
 * no set-colour op is opaque black BY THE ENGINE'S FORMULA.
 */
export const ROP6_PLAY_CLEAR_COLOR = 0xff000000;

/** [p6-AS step 10] H-CF2b: the full-view / letterbox present geometry for a
 *  host surface `w`x`h` and a stored type byte (`SetFullView(type)`
 *  @0x152fd8: `strb [GS+0x329dc]`, manager mode 2 for type 0 / 1 otherwise
 *  — `ite eq @0x152ffa-0x152ffe` — via gp_TarGraphics vtbl+0x18c @0x153002).
 *  Re-derived this step, own disassembly + scans:
 *  - the CONTENT frame is ALWAYS the 5:3 frame: W = 5k / H = 3k with
 *    k = min(floor(w/5), floor(h/3)) (`SetFrameBufferSizeByPercent
 *    @0x13ed24`: magics @0x13ed26-66, min @0x13ed6e-72, W @0x13ed74,
 *    H @0x13ed78, stores @0x13ed80-82). Runtime resize is EXCLUDED:
 *    own xref = sole caller `bl CreateGraphics @0x13edf0`, and the
 *    gIFBSizeW/H slots (0x93d010/14) have no other code users.
 *  - the UI zoom NEVER changes at runtime either: own xref =
 *    `ChangeUIZoomRate` sole caller `bl @0x13f0c6` (InitOnStartUp);
 *    gm8 = RN(100·W/1280) @0x141d08-2c, stage2 +0x9c @0x1b4c1a-26.
 *  - the ONLY runtime channel is the manager mode (the present):
 *    letterbox presents the 5:3 frame 1:1 centred (CF notice0 row 102
 *    "5:3 original ratio"; centring = the engine's own aspect-fit idiom,
 *    CF G11.3 `min(w/W,h/H)` centred @0x177e6c-84); fullview stretches
 *    it to the device screen (CF notice1 row 103 "fit to device
 *    screen"). The vtbl+0x18c callee is pinned: `cflOpenglGraphics::flChangeViewport`
 *    (@T 0x27dea4 / @O 0x1e1c54, `ROP6_FULLVIEW_CALLEE`); every
 *    NUMBER below is byte-derived.
 *  Returns `{ mode, mgr, x, y, w, h, fw, fh, zoom }`: (x,y,w,h) = the
 *  present rect in surface px, (fw,fh) = the 5:3 content frame,
 *  zoom = the frozen UI-zoom rate, mgr = the manager mode. Null unless
 *  both dims are finite non-negative numbers (the qte.js convention).
 *  1280x768 -> identical modes (100); 1280x720 mode 0 -> 40,0,1200,720
 *  zoom 94; 1920x1080 mode 0 -> 60,0,1800,1080 zoom 142. */
export const ROP6_FULLVIEW_CALLEE = ROP6_SCREENRATE_VIEWPORT_CALLEE;
export function roP6FullViewFrame(w, h, fullview) {
  if (typeof w !== 'number' || !Number.isFinite(w) || w < 0) return null;
  if (typeof h !== 'number' || !Number.isFinite(h) || h < 0) return null;
  const fw = roP6QteFrameWidth(w, h);
  if (fw === null) return null;
  const fh = 3 * (fw / 5); // H = 3k @0x13ed78
  const zoom = roP6QteScaleFromWidth(fw); // boot-frozen: identical both modes
  const W = Math.trunc(w);
  const H = Math.trunc(h);
  if (fullview) return { mode: 1, mgr: 1, x: 0, y: 0, w: W, h: H, fw, fh, zoom };
  return { mode: 0, mgr: 2, x: Math.floor((W - fw) / 2), y: Math.floor((H - fh) / 2), w: fw, h: fh, fw, fh, zoom };
}

/** Play print font: [p6-TXT] RC2-04 font SLOT 0 (PrintTalk::DrawText sets
 *  SetNOLFontColor(0, white) @0x1b1b0c-12): 38 px, height 45, letter space 1
 *  at the 1280 frame (`ROP6_FONT_SLOTS[0]`, CreateGraphics @0x18f45c); the
 *  flSetSize default 14 is never an effective device size. */
export const ROP6_PLAY_FONT = Object.freeze({
  family: ROP6_FONT_FAMILY,
  size: ROP6_FONT_SLOTS[0].size,
  height: ROP6_FONT_SLOTS[0].height,
  letterSpace: ROP6_FONT_SLOTS[0].letterSpace,
  slot: 0,
});

/** The loop can DRIVE to completion: motion (host-complete) + delay (clock). */
export const ROP6_PLAY_MOTION_VERBS = Object.freeze({
  mono: 'resolveMono',
  field: 'resolveField', fieldzoom: 'resolveField', flashlightcam: 'resolveField',
  camera: 'resolveCamera', camera2: 'resolveCamera', obj: 'resolveObj',
  fadestate: 'resolveFade', effect: 'resolveEffect', cover: 'resolveCover',
  effwait: 'resolveEffWait', staff: 'resolveStaff', cutin: 'resolveCutIn',
  talk: 'resolveTalk', goal: 'resolveGoal', flashlight: 'resolveFlashLight',
  // net-family parks: the round-4 gate proved [eng+0x36d] releases locally through
  // GameScript::EndScript @0x1486c4 (not a server reply), so the loop drives them
  // with the same host verb the census uses — never a won player verdict.
  network: 'resolveNet', clear: 'resolveNet', costume: 'resolveNet',
});
/** The net-family wait kinds the loop releases host-side (not verdicts). */
export const ROP6_PLAY_NET_WAITS = Object.freeze([...ROP6_VM_NET_PARK_KINDS]);
/** The loop may ONLY answer from a real player tap: these waits STOP the block
 *  until `advanceText()` / `answerChoice(i)` / `closePopup()` are called. */
export const ROP6_PLAY_TAP_WAITS = Object.freeze(ROP6_VM_SEAM_KINDS.tap);
/** The loop NEVER resolves a verdict on its own (the PLAYER must earn it —
 *  stops the block BY NAME, no-auto-win, trap #4). [p6-AC] the loop DOES drive
 *  the 5754afe verdict models from the real touch stream (qteTouch/
 *  minigameInput, R §4 hunk (2)): when a MODEL reports the earned verdict the
 *  loop calls the §1 verb with the model's script id and chases the resulting
 *  verdict-fire through the band lane — the machine never answers, the hands do.
 *  [p6-AS step 5] H-BB3: talentPress is NOT a verdict hand anymore — it fires
 *  the talent answer MODELESSLY (no park waits on it); the talent machine's
 *  script parks are 'talk' motion the loop drives host-side. */
export const ROP6_PLAY_VERDICT_WAITS = Object.freeze(ROP6_VM_SEAM_KINDS.verdict);

/**
 * THE CROSS LANES — the joins between scene blocks, re-derived THIS round from
 * the pack-6 bytes (round 5's census recorded these fires; the playthrough now
 * CHASES them, which is what makes it a story route and not a block-local
 * upper bound). All CODE addresses (THUMB; SYM = value).
 *  select answer   EventSelect::SelectAns(char) @0x16465c: row i reads the
 *                  branch slot `[this,#0x24 + 4i]` (@0x164684-88); the -1 leg
 *                  (timeout) reads the DEFAULT branch [this,#0x12] @0x1646a0
 *                  (op100's s16@14, stored @0x163cfc); BOTH then
 *                  `bl RunEventScript(id, arg2=0)` @0x16468c.
 *  saved fire      Event::RunEventScript(int,bool) @0x17799c: `adds r3,r5,#1;
 *                  beq` @0x1779aa-ea — id == -1 fires NOTHING; else saves
 *                  [ev+0xc]=id, [ev+9]=1, [ev+0xa]=arg2 and drains through
 *                  Event::RunSavedScriptNum @0x177964: `cbz r2` @0x177978 on the
 *                  stored arg2 — arg2==0 ADDS the def offset
 *                  (`ldr r3,[r4,#4]; adds r1,r1,r3` @0x177990-92, PACK 6 HAS NO
 *                  LOCK-Byte GATE at the add — pack 5's `locked ? 0 : offset`
 *                  does NOT transfer) — then `bl cGameManager::FireScript`
 *                  @0x13f5b0 ([gm+0x38]=1 + vtable+0x14 fire).
 *  map cross      op72 @0x14a40c / op73 @0x14a3d0 both call ChangeMap @0x15f2f8
 *                  with scriptnum -1 (@0x14a400 `mov.w r2,#-1` / @0x14a42c), so
 *                  the map's pending-script slot is -1; when the map shows,
 *                  Map::ShowField @0x177a94 tail-branches (b.w @0x177ae6) to
 *                  Event::RunMapFirstScript @0x177a28: slot -1 (@0x177a40) ->
 *                  `RunEventScript(0, arg2=0)` @0x177a74 — fires the CURRENT
 *                  def offset as the next scene's absolute block id. The port's
 *                  ShowField moment is the scene draining to done.
 * So: a branch fires `branch + defOffset`; a ChangeMap cross fires
 * `defOffset` once at the scene end. Neither is a won verdict — they are the
 * engine's own fire lanes, driven with the operands the shipped bytes carry.
 */
export const ROP6_PLAY_CROSS = Object.freeze({
  selectAns: 0x16465c, // EventSelect::SelectAns(char) — fires the branch
  selectAnsBranchRead: 0x164684, // ldr [this,#0x24 + 4*sel]
  selectAnsDefaultRead: 0x1646a0, // ldrsh [this,#0x12] (the -1 leg)
  selectAnsBl: 0x16468c, // bl RunEventScript(id, 0)
  runEventScript: 0x17799c, // Event::RunEventScript(int,bool)
  runEventScriptMinusOneGuard: 0x1779aa, // adds #1 / beq -> -1 fires nothing
  runSavedScriptNum: 0x177964, // Event::RunSavedScriptNum()
  defOffsetAdd: 0x177990, // ldr [ev,#4]; adds (ONLY the arg2==0 leg — no lock gate)
  fireScript: 0x13f5b0, // cGameManager::FireScript(int)
  changeMap: 0x15f2f8, // both script legs pass scriptnum -1
  showFieldTail: 0x177ae6, // Map::ShowField -> b.w RunMapFirstScript
  runMapFirstScript: 0x177a28, // slot -1 -> RunEventScript(0, 0) fires the offset
});

/** Per-playthrough chase budget (a branch band that self-references must stop
 *  BY NAME, never spin the host forever). 400 is 10x the deepest chain the
 *  route census reports; a stop here is a NAMED refusal, not a silent hang. */
export const ROP6_PLAY_CROSS_BUDGET = 400;
/** [p6-RB] PH-01: the budget counts only UNATTENDED fires — consecutive
 *  chases with no player verb between them (crossState().unattended). It is a
 *  harness guard (a self-referencing band stops BY NAME, never spins the
 *  host), not a device rule: the old per-scene count stopped the LIVE host
 *  after ~13 min of honest play (PH1 §9.1: the scripted walk fires ~31/min;
 *  only a hub entry or a merge close reset it). Every name below is a PLAYER
 *  verb of the loop facade and ends the unattended chain when called (the
 *  facade wraps them; internal calls — tick's op115 loadManual, loadManual's
 *  own mapFirstScript — do not). minigameInput resets only for a player
 *  action: a string other than the host's per-frame 'tick' pump (a function
 *  is the host's read-only snapshot). crossState().chases KEEPS its per-scene
 *  meaning (reset only by startBlock/startEpisode): the route verifier's belt
 *  and report read it (scripts/rop6-route-verify.mjs:1193, :1227). A new
 *  player verb must be listed here or it counts as unattended. */
export const ROP6_PLAY_PLAYER_VERBS = Object.freeze([
  'advanceText', 'answerChoice', 'closePopup', 'resolvePrintPopup', 'releaseSeamPark',
  'setSkip', 'changeAutoMode', 'openBacklog', 'setStaffWord', 'setStaff', 'resolveMono',
  'qteTouch', 'talentPress', 'talentRetry', 'talentSwipe', 'minigameInput', // [p6-INT3] TL x RB: talentSwipe is the player's talk-stop swipe (TL1)
  'fieldTap', 'fieldScreenTap', 'fieldPan', 'mapFirstScript', 'startEpisode',
  'openIngameMenu', 'closeIngameMenu',
  'invenUse', 'invenPass', 'invenMerge', 'invenMergePopClose', 'invenClose', 'setItemUseFlag', 'useSpecificItem',
  'saveManual', 'loadManual', 'saveOpt', 'setHintReadByGetIdx', 'netPopupChoice',
]);
/** [P6-C03] EventSelect's sprite motions in guest ticks. ProcessTick (T @0x246e14) calls NextCut (T @0x24dc44)
 *  once per UI pass; a cut of duration d holds d+1 ticks (`adds r2,r0,#1` @0x24dc9c, `cmp r6,r1; bge`
 *  @0x24dcae-b0) and the wrap reports the end in the SAME pass (@0x246e3a-6c). Slots are identical in form 4
 *  and form 5 (gameui 1_3.bin / 1_4.bin, rec+20 = data<<16|set; verified against the shipped bytes):
 *   ANS_OUT      _sgAns{n}   state 2 = set 9 data 2 (11 cuts): the unconfirmed rows' close — the first end
 *                runs SetCloseMot (SgAns_OnSpriteEnd @0x1b404e)
 *   SANS_IN      _sgSAns{n}  state 0 = set 9 data 4 (10 cuts): Show(1) on a hidden group plays its appear
 *   SANS_OUT     _sgSAns{n}  state 2 = set 9 data 5 (17 cuts): the confirmed row's close
 *   TALKBACK_OUT _sgTalkBack state 2 = set 4 data 2 (9 cuts): its end is TalkBack_SpriteEnd @0x1b5954 ->
 *                SelectAns([+0x31]) @0x1b5978 — THE FIRE
 *   CONFIRM_FADE SetSelectState(3) stores [+8] = 10 (@0x1b3c10-1a); cusBef_OnProcess counts it down per pass
 *                (@0x1b3f06-14); DrawSelectAns paints the answers at alpha [+8]*10 (@0x1b3cce-f6). */
export const ROP6_SELECT_MOTION_TICKS = Object.freeze({ ANS_OUT: 15, SANS_IN: 10, SANS_OUT: 18, TALKBACK_OUT: 9, CONFIRM_FADE: 10 });
/** [P6-C03] What each select row shows this frame — pure; app.rop6PpChoicePaint executes it.
 *  rowCount = the form's rows; highlighted = [+0x31]; close = loop.choiceClose(); epoch = the host's highlight
 *  history { sansRow, sansAt, ansAt: {row: frame} } (loop frames of the highlight verbs); frame = loop.frame;
 *  ctick = the choice-local steady tick. Returns [{ row, sprite: 'ans'|'sans'|null, state, tick, alpha, ink }].
 *  - Close (ChangeAnsMot confirm leg @0x1b5870-8a): row k = close.row plays _sgSAns state 2, every other row
 *    _sgAns state 2, from the verb (tick j = frame - verbFrame); each hides at its end (ProcessTick state-2
 *    end: ChangeState(-1) + hide @0x246e88-9c; _pnlAns{n} hides with it, SgAns_OnSpriteEnd @0x1b4052-5e).
 *    Answer alpha = max(0, CONFIRM_FADE - j) * 10 (DrawSelectAns @0x1b3cce-f6).
 *  - Highlight leg (@0x1b57e4-0x1b5856): the highlighted row shows _sgSAns — a highlight verb Show(1)s a hidden
 *    group, which plays state 0 (SANS_IN ticks) then state 1; the row it moved away from re-shows _sgAns
 *    (Show(1) + ChangeState(1): a fresh state-1 loop from that verb); untouched rows keep the steady clock.
 *  - Ink: 'selected' (white 0xffffffff, @0x1b3cb4-c0) for row == [+0x31], 'selectedBefore' (0xff77888b) when
 *    previously chosen (`GetSwitchSelectBef`), else 'normal' (0xffd5e1e3). */
export function roP6SelectRowArt({ rowCount, highlighted = -1, close = null, epoch = null, frame = 0, ctick = 0 } = {}) {
  return rop6PlanSelectRows(rowCount, { highlighted, close, epoch, frame, ctick, ...(arguments[0] || {}) });
}

/** Build `SET_13` pass-character adapter table (`IsAddablePassChar @0x1a15a8`) outside `createRoP6PlayLoop`. */
function rop6BuildPassCharTable(tables) {
  const s13 = tables?.sheets?.SET_13;
  if (!s13 || !Number.isInteger(s13.count) || s13.stride < 10) return null;
  return {
    count: s13.count,
    row8: (c) => new DataView(s13.rows.buffer, s13.rows.byteOffset + c * s13.stride, s13.stride).getInt16(8, true),
  };
}

/** Resolve dialogue form id (2 = Talk, 16 = Narration mono win 0, null = none). */
function rop6DialogueFormId(mono, publishedPrint) {
  if (mono) return mono.win === 0 ? 16 : 2;
  return publishedPrint?.text ? 2 : null;
}

/** Measure line pixel widths for `createRoP6TypingFont.setTyping` using `layoutRoP6Text`. */
function rop6MeasureTalkWidths(text, measureBytes, maxWidth, patchPolicy = null) {
  const raw = stripRoP6TagBytes(String(text ?? ''), { patchPolicy });
  if (!raw) return [];
  const bytes = new globalThis.TextEncoder().encode(raw);
  if (typeof measureBytes !== 'function') return [bytes.length * 14];
  try {
    const font = { height: ROP6_PLAY_FONT.height, lineHeight: 0, letterSpace: ROP6_PLAY_FONT.letterSpace };
    return layoutRoP6Text(bytes, 0, 0, 0, font, measureBytes, maxWidth, undefined, { allowTags: true, patchPolicy }).lines.map((l) => l.w);
  } catch {
    return [bytes.length * 14];
  }
}

/** Read initial vibration enable bit from a session's `GameSwitch.option[0]` (`@T GS+0x329de`). */
function rop6OptionVib(session) {
  const opt = session?.gameSwitch?.option;
  return opt ? opt[0] !== 0 : true;
}

/** Sync an audio controller's vibration enable flag to `GameSwitch.option[0]` (`GS+0x329de`). */
function rop6SyncAudioVib(audio, sw) {
  const on = !!(sw?.option && sw.option[0] !== 0);
  if (typeof audio?.setVibOption === 'function') audio.setVibOption(on);
  return on;
}

/** PlayVib (`@T 0x18d970`): start(1) is swallowed when disabled (`GS+0x329de`); stop(0) always runs. */
function rop6RunVib(controller, e, opts) {
  const on = Boolean(e?.on);
  const ms = e?.a ?? 0;
  const live = controller.getVibOption();
  const enabled = opts && typeof opts.enabled === 'boolean' ? opts.enabled : live;
  if (on && !enabled) return { suppressed: true, on: true };
  if (opts && typeof opts.enabled === 'boolean' && opts.enabled !== live) {
    controller.setVibOption(opts.enabled);
    try { return controller.vib(on, ms); } finally { controller.setVibOption(live); }
  }
  return controller.vib(on, ms);
}

/** Dispatch one VM `'vib'` event through the live option state (with legacy mock fallback). */
function rop6DispatchVibEvent(audio, sw, e) {
  if (!audio?.onVib) return null;
  if (typeof audio.setVibOption === 'function') {
    rop6SyncAudioVib(audio, sw);
    return audio.onVib(e);
  }
  return audio.onVib(e, { enabled: !!(sw?.option && sw.option[0] !== 0) });
}

/** Resolve pass character display name from `SET_13` row `charIdx` col 0 (`@T 0x1a1561`). */
function rop6PassCharName(tables, charIdx) {
  const s13 = tables?.sheets?.SET_13;
  if (!s13 || !Number.isInteger(charIdx) || charIdx < 0 || charIdx >= s13.count) return null;
  try {
    const id = getRoP6Cell(tables, 13, charIdx, 0);
    return Number.isInteger(id) ? (getRoP6Text(tables, id) ?? null) : null;
  } catch {
    return null;
  }
}

/** Build live HUD state `{ gotCount, useArmed, armedSlot, armedItem, talkScript, backFlag, passChar, passName }`. */
function rop6BuildHudInputs(session, tables) {
  const st = session.itemState();
  const armed = st.cursor.armedSlot;
  const rawPass = st.cursor.a28 ?? 0xff;
  const passChar = rawPass === 0xff ? -1 : ((rawPass << 24) >> 24);
  return {
    gotCount: st.slots.length, // GetItemGotCnt @0x14de54
    useArmed: st.cursor.useFlag !== 0, // [Item+0x29]
    armedSlot: armed === 0xff ? -1 : armed, // [Item+0x2a] (0xff = none)
    armedItem: armed >= 0 && armed < st.slots.length ? st.slots[armed] : -1,
    talkScript: session.gameSwitch.headSeq | 0, // [GS+0x330] (fresh -1 @0x15356a)
    backFlag: session.backScript() | 0, // [Event+0x10] (fresh -1 @0x17700a; op127's word)
    passChar, // [Item+0x28] (@0x1af200 / @0x15e266)
    passName: passChar >= 0 ? rop6PassCharName(tables, passChar) : null, // GetPassCharName @0x1a1561
  };
}

/** Count owned & total character profile rows in `SET_14` (`GetCharInfoCount_byEpsoide @0x1d3071`). */
function rop6CharMenuCounts(tables, sw, epi) {
  const s14 = tables?.sheets?.SET_14;
  if (!s14 || s14.count <= 0) return { charOwned: 0, charTotal: 0 };
  const dv = new DataView(s14.rows.buffer, s14.rows.byteOffset, s14.rows.byteLength);
  const byEpi = Number.isInteger(epi) && epi >= 0 && epi <= 5;
  let charOwned = 0;
  let charTotal = 0;
  for (let i = 0; i < s14.count; i += 1) {
    const rowEpi = dv.getInt16(i * s14.stride + 2, true);
    if (byEpi ? rowEpi !== epi : rowEpi < 0) continue;
    charTotal += 1;
    if (sw && typeof sw.getSwitchCharProfile === 'function' && sw.getSwitchCharProfile(i) !== 0) charOwned += 1;
  }
  return { charOwned, charTotal };
}

/** Reconstruct little-endian operand payload bytes from `cmdArgsOut` using `ROP6_OPCODES[op].av`. */
function rop6PackEventBytes(op, args) {
  const av = ROP6_OPCODES[op]?.av;
  if (!av || !Array.isArray(args)) return [];
  const out = [];
  for (let i = 0; i < av.length && i < args.length; i += 1) {
    const kind = av[i][0];
    const v = args[i] | 0;
    if (kind === 'u8' || kind === 'i8') out.push(v & 0xff);
    else if (kind === 'u16' || kind === 'i16') out.push(v & 0xff, (v >> 8) & 0xff);
    else out.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff);
  }
  return out;
}

/** Build `published.print` preserving base `{text,nameId,voice}` plus typing reveal/pause metadata. */
function rop6BuildPublishedPrint(p, sceneFx, backlogOpen) {
  if (!p || !p.text) return null;
  const open = Boolean(backlogOpen);
  return {
    text: p.text,
    nameId: p.nameId,
    prevNameId: p.prevNameId ?? -1,
    voice: p.voice,
    align: p.align | 0,
    typing: Boolean(p.typing),
    ack: Boolean(p.ack),
    inputMode: p.inputMode | 0,
    autoTimer: p.autoTimer | 0,
    backlogOpen: open,
    typingPaused: Boolean(open || sceneFx?.manualTypingPause),
    pauseForm: open ? ROP6_TYPING_PAUSE_FORM : 0,
  };
}

/** Snapshot dialogue typing reveal & Form 2/16/29 pause metadata for the play loop and `sceneView()`. */
function rop6BuildTypingState(sceneFx, session, publishedPrint) {
  const p = session.vmPrintState();
  const backlogOpen = Boolean(p.backlogOpen);
  const mono = sceneFx.mono;
  const active = Boolean(publishedPrint?.text || mono?.text);
  const formId = rop6DialogueFormId(mono, publishedPrint);
  return {
    font: sceneFx.typingFont.snapshot(),
    active,
    text: publishedPrint?.text ?? mono?.text ?? null,
    nameId: publishedPrint?.nameId ?? -1,
    prevNameId: p.prevNameId ?? -1,
    align: p.align | 0,
    typing: Boolean(p.typing),
    ack: Boolean(p.ack),
    inputMode: p.inputMode | 0,
    autoTimer: p.autoTimer | 0,
    skip: Boolean(p.skip),
    auto: Boolean(p.auto),
    backlogOpen,
    typingPaused: Boolean(backlogOpen || sceneFx.manualTypingPause),
    pauseForm: backlogOpen ? ROP6_TYPING_PAUSE_FORM : 0,
    mono,
    formId,
    linesPerPage: mono ? ROP6_TYPING_MONO_LINES : ROP6_TYPING_TALK_LINES,
  };
}

function rop6InitLoopFx(surface, audio, sw, patchPolicy = null) {
  rop6SyncAudioVib(audio, sw);
  return rop6CreateSceneFxState(surface, patchPolicy);
}

/** Allocate per-loop live rendering/effect/tutorial controller state. */
function rop6CreateSceneFxState(surface, patchPolicy = null) {
  const cx = surface.width >> 1;
  const cy = surface.height >> 1;
  return {
    surface,
    patchPolicy,
    fades: [null, null],
    effMgr: createRoP6EffectManager(),
    effSpr: createRoP6EffSprTable(),
    cutIns: [null, null],
    cutInSharedAlpha: 0,
    cutInFreedImgSets: [],
    staffroll: null,
    staffSpeed: 5,
    flashlight: { active: false, state: -1, size: 100, cx, cy },
    cameraFocus: { active: false, state: 0, big: false, cx, cy, alpha: 100, color: 0 },
    fieldShake: { on: false, x: 0, y: 0 },
    fieldZoom: { fieldView: null, pct: 100 },
    lastPanStep: { x: 0, y: 0 },
    portraitAnim: new Map(),
    typingFont: createRoP6TypingFont({ patchPolicy }),
    manualTypingPause: false,
    mono: null,
    op240Tutorial: null,
    op240Paused: false,
  };
}

/** Clear volatile scene effects on fresh D-data / checkpoint reset (`ClearEffectList @0x1a6290`). */
function rop6ResetSceneFx(sceneFx) {
  const cx = sceneFx.surface.width >> 1;
  const cy = sceneFx.surface.height >> 1;
  sceneFx.fades = [null, null];
  sceneFx.effMgr.lists[0].length = 0;
  sceneFx.effMgr.lists[1].length = 0;
  sceneFx.effSpr.slots.clear();
  sceneFx.cutIns = [null, null];
  sceneFx.cutInSharedAlpha = 0;
  sceneFx.staffroll = null;
  sceneFx.staffSpeed = 5;
  sceneFx.flashlight = { active: false, state: -1, size: 100, cx, cy };
  sceneFx.cameraFocus = { active: false, state: 0, big: false, cx, cy, alpha: 100, color: 0 };
  sceneFx.fieldShake = { on: false, x: 0, y: 0 };
  sceneFx.fieldZoom = { fieldView: null, pct: 100 };
  sceneFx.lastPanStep = { x: 0, y: 0 };
  sceneFx.portraitAnim.clear();
  sceneFx.manualTypingPause = false;
  sceneFx.mono = null;
  sceneFx.op240Tutorial = null;
  sceneFx.op240Paused = false;
}

function rop6ResolveCutInImgSet(tables, slot, imgIdx) {
  if (!tables?.sheets || !Number.isInteger(imgIdx) || imgIdx < 0) return -1;
  if (slot === 0) {
    const s10 = tables.sheets.SET_10;
    if (!s10 || imgIdx >= s10.count) return -1;
    try { return getRoP6Cell(tables, 10, imgIdx, 0); } catch { return -1; }
  }
  const s11 = tables.sheets.SET_11;
  if (!s11 || imgIdx >= s11.count || s11.stride < 20) return -1;
  const dv = new DataView(s11.rows.buffer, s11.rows.byteOffset, s11.rows.byteLength);
  return dv.getInt16(imgIdx * s11.stride + 18, true); // @T 0x1b0c20: +0x12
}

const ROP6_EFFECT_OP_BY_NAME = Object.freeze({
  PlayEffect_QuickScrollLine: 163,
  PlayEffect_FocusLine: 164,
  PlayEffect_CoverIn: 167,
  PlayEffect_CoverOut: 168,
  PlayEffect_FlashBack: 169,
  PlayEffect_Frame: 171,
  PlayEffect_Blur: 172,
  PlayEffect_Negative: 173,
  PlayEffect_Gray: 174,
  PlayEffect_Blending: 175,
  PlayEffect_DisableBlending: 176,
  PlayEffect_DisableFocusLine: 181,
});

function rop6ResolveEffectOp(e) {
  if (Number.isInteger(e.op)) return e.op;
  if (e.name === 'PlayEffect_FocusLineHorizone') return e.args && e.args.length <= 2 ? 166 : 165;
  return ROP6_EFFECT_OP_BY_NAME[e.name] ?? 0;
}

function rop6CutInTrackFree(sceneFx, imgSet) {
  if (Number.isInteger(imgSet) && imgSet >= 0) sceneFx.cutInFreedImgSets.push(imgSet);
}

function rop6ApplyCutInEvent(sceneFx, tables, e) {
  const args = e.args || [];
  const slot = Number.isInteger(e.op) ? (e.op === 191 ? 1 : 0) : (args.length >= 3 ? 1 : 0);
  const show = (args[0] | 0) !== 0;
  const rawPctX = slot === 0 ? 50 : (args[1] ?? 50); // @T 0x19b666 / @0x19a6da
  const imgIdx = (slot === 0 ? args[1] : args[2]) | 0;
  const patched = applyRoP6Patch(sceneFx.patchPolicy, 'ROP6-B17', 'boot.rop6ApplyCutInEvent', { slot, show, rawPctX });
  const prev = sceneFx.cutIns[slot];
  if (!show) {
    if (prev) sceneFx.cutIns[slot] = { ...prev, show: false, action: 2 };
    return;
  }
  const imgSet = rop6ResolveCutInImgSet(tables, slot, imgIdx);
  if (imgSet < 0) {
    if (patched && prev) rop6CutInTrackFree(sceneFx, prev.imgSet);
    sceneFx.cutIns[slot] = null;
    return;
  }
  if (patched) {
    const freedPrior = prev && Number.isInteger(prev.imgSet) && prev.imgSet >= 0 && prev.imgSet !== imgSet ? prev.imgSet : null;
    if (freedPrior !== null) rop6CutInTrackFree(sceneFx, freedPrior);
    sceneFx.cutIns[slot] = {
      slot, show: true, pctX: rawPctX, imgIdx, imgSet, spriteSet: slot === 0 ? 306 : 293, action: 0, alpha: 0,
      ...(freedPrior !== null ? { freedPriorImgSet: freedPrior } : {}),
    };
    return;
  }
  // strict-original: shared scalar alpha reset & centered HW (pctX = 50), prior imgSet leaked on replace.
  sceneFx.cutInSharedAlpha = 0;
  for (let i = 0; i < 2; i += 1) {
    if (sceneFx.cutIns[i]) sceneFx.cutIns[i] = { ...sceneFx.cutIns[i], alpha: 0 };
  }
  sceneFx.cutIns[slot] = { slot, show: true, pctX: 50, rawPctX, imgIdx, imgSet, spriteSet: slot === 0 ? 306 : 293, action: 0, alpha: 0 };
}

function rop6EffectPhaseForOp(op) {
  return (op === 163 || op === 175) ? 0 : 1;
}

function rop6RemoveEffectKinds(effMgr, kinds) {
  effMgr.lists[0] = effMgr.lists[0].filter((o) => !kinds.includes(o.kind));
  effMgr.lists[1] = effMgr.lists[1].filter((o) => !kinds.includes(o.kind));
}

function rop6EffectIsDisable(op, e, obj) {
  if (obj.kind === 'gray') return !obj.enabled;
  if (op === 169 || op === 171 || op === 172 || op === 173) {
    if (Array.isArray(e.args)) return (e.args[0] | 0) === 0;
    if (typeof e.enabled === 'boolean') return !e.enabled;
  }
  return false;
}

function rop6ApplyEffectEvent(sceneFx, e, ctx = null) {
  const op = rop6ResolveEffectOp(e);
  if (!op) return;
  if (op === 167 || op === 168) {
    ctx?.coverLane?.push?.(op, e.args?.[0], e.args?.[1]);
    return;
  }
  if (op === 176) { rop6RemoveEffectKinds(sceneFx.effMgr, ['blending']); return; }
  if (op === 181) { rop6RemoveEffectKinds(sceneFx.effMgr, ['focusline', 'focusline-horizone', 'quickscrollline']); return; }
  const phase = rop6EffectPhaseForOp(op);
  const bytes = e.args ? rop6PackEventBytes(op, e.args) : [e.enabled ? 1 : 0, 0];
  const obj = roP6EffectFromOp(op, bytes, phase) ?? (op === 171 ? { kind: 'frame', enabled: (e.args?.[0] ?? (e.enabled ? 1 : 0)) !== 0, phase } : null);
  if (!obj) return;
  if (obj.kind === 'focusline-disable') {
    rop6RemoveEffectKinds(sceneFx.effMgr, ['focusline', 'focusline-horizone', 'quickscrollline']);
    return;
  }
  if (rop6EffectIsDisable(op, e, obj)) {
    rop6RemoveEffectKinds(sceneFx.effMgr, [obj.kind]);
    return;
  }
  rop6RemoveEffectKinds(sceneFx.effMgr, [obj.kind]);
  sceneFx.effMgr.add(phase, obj);
}

function rop6ApplyStaffStart(sceneFx, tables, e) {
  const [rawLo = 0, rawHi = 0] = e.rowSet || [];
  const s4 = tables?.sheets?.SET_04;
  if (!s4 || s4.count <= 0) return;
  const lo = Math.max(0, rawLo | 0);
  const hi = Math.min(s4.count - 1, rawHi | 0);
  if (lo > hi) return;
  const lines = [];
  for (let r = lo; r <= hi; r += 1) {
    try { lines.push(getRoP6Text(tables, getRoP6Cell(tables, 4, r, 0)) ?? ''); } catch { lines.push(''); }
  }
  sceneFx.staffroll = { active: lines.length > 0, lo, hi, lines, scrollY: sceneFx.surface.height, alpha: 100 };
}

function rop6BuildPanPoints(view, tx, ty, n) {
  const steps = Math.max(1, n | 0);
  const sx = view.cam.x + view.viewW / 2;
  const sy = view.cam.y + view.viewH / 2;
  const totalX = tx - sx;
  const totalY = ty - sy;
  const pts = [];
  let prevX = 0;
  let prevY = 0;
  for (let i = 1; i <= steps; i += 1) {
    const curX = Math.round((totalX * i) / steps);
    const curY = Math.round((totalY * i) / steps);
    pts.push([curX - prevX, curY - prevY]);
    prevX = curX;
    prevY = curY;
  }
  return pts;
}

/** Enqueue owed net tasks from tick emits outside `tick#2` (`@0x1485da` / `op 114/116/198/246/247`). */
function rop6PumpNetIntake(e, net, lastStart, netDue) {
  if (e.netTask === 35 && e.k === 'goal') {
    net.reportMission(Number.isInteger(e.goalIdx) ? e.goalIdx : -1);
    return;
  }
  if (!Number.isInteger(e.netTask)) return;
  const due = { op: 114, task: e.netTask, args: {} };
  if (e.k === 'chapter-clear') {
    due.op = 79; // 79/197 share task 34 (same site @0x1485da)
    due.args = { t_ep_i: e.id >= 0 ? e.id + 1 : -1, c_ep_i: e.id, c_ms_i: Number.isInteger(lastStart.goalIdx) ? lastStart.goalIdx : -1 };
  } else if (e.k === 'costume-buy') {
    due.op = e.op === 246 ? 246 : 247;
    due.args = { op: due.op, char: e.char, h: e.h, b: e.b };
  } else if (e.k === 'run') due.op = 198;
  else if (e.k === 'save') due.op = e.auto !== false ? 114 : 116;
  netDue.push(due);
}

const ROP6_FIELD_OP_BY_NAME = Object.freeze({
  SetEvent_FieldMove_byObjBase: 80,
  SetEvent_FieldMove_byCoord: 81,
  SetEvent_FieldPosition_byObjBase: 84,
  SetEvent_FieldZoom: 85,
  SetEvent_CameraFocus_On: 86,
  SetEvent_CameraFocus_Off: 87,
  SetEvent_FieldPosition_CenterScreen: 88,
  SetEvent_FlashLightMove: 90,
  SetEvent_CameraFocus_ComboIn: 91,
  SetEvent_CameraFocus_ComboOut: 92,
});

const ROP6_TALK_OP_BY_NAME = Object.freeze({
  SetTalkChar: 129,
  SetTalkCharLeave: 130,
  SetTalkCharMotionByCharIndex: 131,
  SetTalkCharShake: 132,
  SetTalkCharAllLeave: 133,
});

function rop6ResolveEffSprSlot(effSpr, key) {
  const k = key | 0;
  if (effSpr.slots.has(k)) return k;
  const real = roP6EffSprRealIdx(k);
  for (const s of effSpr.slots.values()) {
    if (s.set === real || s.set === k) return s.slot;
  }
  return k;
}

function rop6S16(v) {
  return ((v | 0) << 16) >> 16;
}

function rop6FieldObjCenter(fieldView, uid) {
  if (!fieldView || !Array.isArray(fieldView.objects)) return null;
  const target = rop6S16(uid);
  const obj = fieldView.objects.find((o) => o && (o.uid | 0) === target);
  if (!obj) {
    // @T SetEvent_Move_byObjBase 0x2022fe / SetPosition_byObjBase 0x201c4a:
    // fallback to last touch-effect position scaled by field zoom (e.g. uid=-1).
    const te = fieldView.touchEffect;
    if (!te) return null;
    const z = fieldView.zoom > 0 ? fieldView.zoom : 100;
    return { x: Math.trunc(((te.px | 0) * z) / 100), y: Math.trunc(((te.py | 0) * z) / 100) };
  }
  if (obj.real && Number.isFinite(obj.real.x) && Number.isFinite(obj.real.y)) {
    return {
      x: Math.round(obj.real.x + (Number.isFinite(obj.real.w) ? obj.real.w / 2 : 0)),
      y: Math.round(obj.real.y + (Number.isFinite(obj.real.h) ? obj.real.h / 2 : 0)),
    };
  }
  return {
    x: Math.round((obj.x ?? 0) + ((obj.w ?? 0) / 2)),
    y: Math.round((obj.y ?? 0) + ((obj.h ?? 0) / 2)),
  };
}

function rop6ApplyFieldZoom(sceneFx, fieldView, rawUid, rawZoom) {
  if (!fieldView) return;
  const curPct = sceneFx.fieldZoom.fieldView === fieldView ? sceneFx.fieldZoom.pct : 100;
  const targetPct = rawZoom > 0 ? Math.max(100, rawZoom) : curPct;
  // @T cSlmObj_Field::SetEvent_Zoom 0x201d5a..0x201dcc: early no-op when already at target zoom.
  if (Math.abs(targetPct - curPct) <= 0.0001) return;
  sceneFx.fieldZoom = { fieldView, pct: targetPct };
  if (rawZoom > 0) roP6FieldSetZoom(fieldView, rawZoom);
  const pt = rop6FieldObjCenter(fieldView, rawUid);
  if (pt) roP6FieldCameraFocus(fieldView, pt.x, pt.y);
}

function rop6ObjScreenPoint(fieldView, pt) {
  if (!fieldView || !pt) return null;
  return { x: Math.round(pt.x - fieldView.cam.x), y: Math.round(pt.y - fieldView.cam.y) };
}

function rop6ApplyCamFocusEvent(sceneFx, op, args, fieldView) {
  if (op === 86) {
    const sc = rop6ObjScreenPoint(fieldView, rop6FieldObjCenter(fieldView, args[0]));
    sceneFx.cameraFocus = {
      ...sceneFx.cameraFocus,
      active: true,
      state: 1,
      big: (args[1] | 0) !== 0,
      ...(sc ? { cx: sc.x, cy: sc.y } : {}),
    };
    return true;
  }
  if (op === 87 || op === 92) {
    sceneFx.cameraFocus = { ...sceneFx.cameraFocus, active: false, state: 0 };
    if (op === 92) rop6ApplyFieldZoom(sceneFx, fieldView, args[0], 100);
    return true;
  }
  if (op === 91) {
    const pt = rop6FieldObjCenter(fieldView, args[0]);
    if (fieldView && pt) roP6FieldCameraFocus(fieldView, pt.x, pt.y);
    rop6ApplyFieldZoom(sceneFx, fieldView, args[0], 130);
    const sc = rop6ObjScreenPoint(fieldView, rop6FieldObjCenter(fieldView, args[0]) ?? pt);
    sceneFx.cameraFocus = {
      ...sceneFx.cameraFocus,
      active: true,
      state: 2,
      big: (args[1] | 0) !== 0,
      cx: sc ? sc.x : (sceneFx.surface.width >> 1),
      cy: sc ? sc.y : (sceneFx.surface.height >> 1),
    };
    return true;
  }
  if (op === 90) {
    const sc = rop6ObjScreenPoint(fieldView, rop6FieldObjCenter(fieldView, args[0]));
    sceneFx.flashlight = {
      ...sceneFx.flashlight,
      cx: sc ? sc.x : rop6S16(args[0]),
      cy: sc ? sc.y : rop6S16(args[1]),
    };
    return true;
  }
  return false;
}

function rop6ApplyFieldOrCamEvent(sceneFx, e, fieldView) {
  const args = e.args || [];
  if (e.k === 'field-shake') {
    const on = (args[0] | 0) !== 0;
    const amp = on ? ((args[1] | 0) || 4) : 0;
    sceneFx.fieldShake = { on, x: amp, y: amp };
    if (fieldView) roP6FieldSetShake(fieldView, on, amp, amp);
    return;
  }
  const op = Number.isInteger(e.op) ? e.op : (ROP6_FIELD_OP_BY_NAME[e.name] ?? 0);
  if (rop6ApplyCamFocusEvent(sceneFx, op, args, fieldView)) return;
  if (!fieldView) return;
  if (op === 80 || op === 82) {
    const pt = rop6FieldObjCenter(fieldView, args[0]);
    if (!pt) return;
    const n = Math.max(1, args[1] | 0);
    roP6FieldSetPanList(fieldView, rop6BuildPanPoints(fieldView, pt.x, pt.y, n), n);
  } else if (op === 81 || op === 83) {
    const n = Math.max(1, args[2] | 0);
    roP6FieldSetPanList(fieldView, rop6BuildPanPoints(fieldView, rop6S16(args[0]), rop6S16(args[1]), n), n);
  } else if (op === 84) {
    const pt = rop6FieldObjCenter(fieldView, args[0]);
    if (pt) roP6FieldCameraFocus(fieldView, pt.x, pt.y);
  } else if (op === 85) {
    rop6ApplyFieldZoom(sceneFx, fieldView, args[0], rop6S16(args[1]));
  } else if (op === 88) {
    roP6FieldCameraFocus(fieldView, fieldView.header.w >> 1, fieldView.header.h >> 1);
  }
}

function rop6ApplyTalkAnimEvent(sceneFx, e) {
  const op = Number.isInteger(e.op) ? e.op : (ROP6_TALK_OP_BY_NAME[e.name] ?? 0);
  if (op === 133) {
    for (const [id, st] of sceneFx.portraitAnim) sceneFx.portraitAnim.set(id, { ...st, mode: 2, d: 0 });
    return;
  }
  const t = op === 132 ? e.shake : e.talk;
  if (!t) return;
  const charId = t.char | 0;
  const prev = sceneFx.portraitAnim.get(charId);
  if (op === 130) {
    if (prev) sceneFx.portraitAnim.set(charId, { ...prev, mode: 2, d: 0 });
    return;
  }
  if (op === 132) {
    if (!prev) return;
    sceneFx.portraitAnim.set(charId, { ...prev, jitter: { armed: (t.flag | 0) === 1, rangeX: Math.abs(t.a | 0), rangeY: Math.abs(t.b | 0) } });
    return;
  }
  if (op === 131 && prev) {
    sceneFx.portraitAnim.set(charId, { ...prev, motion: t.motion | 0, flag: t.flag | 0, cutIdx: 0, tick: 0 });
    return;
  }
  if (op === 129) {
    const slot = t.slot | 0;
    if ((slot < 0 || slot >= 5) && applyRoP6Patch(sceneFx.patchPolicy, 'ROP6-B04', 'boot.rop6ApplyTalkAnimEvent:slot-bounds', { charId, slot })) {
      return;
    }
    sceneFx.portraitAnim.set(charId, {
      charId, slot, motion: t.motion | 0, flag: t.flag | 0,
      mode: 0, d: 0, cutIdx: 0, tick: 0, slide: { dx: 0, dy: 0 },
      jitter: prev?.jitter ?? null, jitterDrawn: { x: 0, y: 0 },
    });
  }
}

function rop6ApplyTutorialEvent(sceneFx, tables, sw, frame, e) {
  const id = e.args?.[0] | 0;
  const row = roP6TutorialRow(tables, id);
  if (!row || row.switchId < 0 || row.switchId > 199) return;
  const prev = sw && typeof sw.getSwitchTutorial === 'function' ? sw.getSwitchTutorial(row.switchId) : 0;
  if (prev === 2) return;
  sceneFx.op240Tutorial = { source: 'op240', id: row.id, formId: row.formId, switchId: row.switchId, steps: row.steps, state: prev, shown: true, completed: false, frame };
  sceneFx.op240Paused = true;
}

const ROP6_SCENE_EVENT_DISPATCH = Object.freeze({
  fadestate(sceneFx, e, ctx) {
    const rec = roP6FadeRecord(e.op, rop6PackEventBytes(e.op, e.args));
    if (!rec) return;
    const layer = rec.layer & 1;
    sceneFx.fades[layer] = beginRoP6Fade(rec, sceneFx.fades[layer], ctx.skip);
  },
  effect(sceneFx, e, ctx) { rop6ApplyEffectEvent(sceneFx, e, ctx); },
  effsprite(sceneFx, e, ctx) {
    let op = Number.isInteger(e.op) ? e.op : 0;
    if (!op) op = e.name === 'LoadEffSpr' ? 182 : e.name === 'ChangeEffSprMot' ? 183 : 0;
    if (op === 182) {
      const desc = describeRoP6LoadEffSpr(rop6PackEventBytes(182, e.args), sceneFx.surface.width, sceneFx.surface.height, null);
      const layer = Number.isInteger(desc.layer) ? desc.layer : (Number.isInteger(e.layer) ? e.layer : 0);
      sceneFx.effSpr.install(desc, { layer });
      sceneFx.effSpr.changeMotion(desc.slot, desc.data ?? 0);
      if (desc.skipCall && typeof ctx?.session?.setSkip === 'function') ctx.session.setSkip(0);
    } else if (op === 183) {
      const slot = rop6ResolveEffSprSlot(sceneFx.effSpr, e.args?.[0]);
      sceneFx.effSpr.changeMotion(slot, ((e.args?.[1] ?? 0) << 24) >> 24);
    }
  },
  'effsprite-del'(sceneFx, e) { sceneFx.effSpr.del(rop6ResolveEffSprSlot(sceneFx.effSpr, e.args?.[0])); },
  cutin(sceneFx, e, ctx) { rop6ApplyCutInEvent(sceneFx, ctx.tables, e); },
  'staff-start'(sceneFx, e, ctx) { rop6ApplyStaffStart(sceneFx, ctx.tables, e); },
  flashlight(sceneFx, e) {
    const raw = (e.args?.[0] ?? 0) | 0;
    const on = (raw >= 128 ? raw - 256 : raw) !== 0;
    sceneFx.flashlight = { ...sceneFx.flashlight, active: on, state: on ? 0 : -1 };
  },
  'talk-char'(sceneFx, e) { rop6ApplyTalkAnimEvent(sceneFx, e); },
  field(sceneFx, e, ctx) { rop6ApplyFieldOrCamEvent(sceneFx, e, ctx.fieldView); },
  'field-shake'(sceneFx, e, ctx) { rop6ApplyFieldOrCamEvent(sceneFx, e, ctx.fieldView); },
  park(sceneFx, e, ctx) { rop6ApplyFieldOrCamEvent(sceneFx, e, ctx.fieldView); },
  'mono-show'(sceneFx, e, ctx) {
    const win = e.win | 0;
    const text = e.text ?? '';
    sceneFx.mono = { win, text, params: e.params || [], typing: win === 0, linesPerPage: ROP6_TYPING_MONO_LINES };
    if (win === 0 && text) {
      const maxW = sceneFx.surface.width - 80;
      sceneFx.typingFont.setTyping({ widths: rop6MeasureTalkWidths(text, ctx.measureBytes, maxW, sceneFx.patchPolicy), linesPerPage: ROP6_TYPING_MONO_LINES, width: maxW });
    }
  },
  print(sceneFx, e, ctx) {
    const maxW = sceneFx.surface.width - 80;
    sceneFx.typingFont.setTyping({ widths: rop6MeasureTalkWidths(e.text, ctx.measureBytes, maxW, sceneFx.patchPolicy), linesPerPage: ROP6_TYPING_TALK_LINES, width: maxW });
    if (e.skip) sceneFx.typingFont.setInputTypingSkip(true);
  },
  'tutorial-run'(sceneFx, e, ctx) { rop6ApplyTutorialEvent(sceneFx, ctx.tables, ctx.sw, ctx.frame, e); },
});

function rop6DispatchSceneEvents(sceneFx, evs, ctx) {
  for (const e of evs) {
    const fn = ROP6_SCENE_EVENT_DISPATCH[e.k];
    if (fn) fn(sceneFx, e, ctx);
  }
}

function rop6StepCutInSlot(c, sceneFx = null) {
  if (!c) return null;
  if (c.action === 0) return { ...c, action: 1, alpha: Math.min(100, c.alpha + 10) };
  if (c.action === 1) return c.alpha < 100 ? { ...c, alpha: Math.min(100, c.alpha + 10) } : c;
  const nextAlpha = c.alpha - 10;
  if (nextAlpha <= 0) {
    if (sceneFx) rop6CutInTrackFree(sceneFx, c.imgSet);
    return null;
  }
  return { ...c, alpha: nextAlpha };
}

function rop6StepCutIns(sceneFx) {
  const policy = sceneFx.patchPolicy;
  const patched = policy ? policy.isEnabled('ROP6-B17') : true;
  if (patched) {
    sceneFx.cutIns[0] = rop6StepCutInSlot(sceneFx.cutIns[0], sceneFx);
    sceneFx.cutIns[1] = rop6StepCutInSlot(sceneFx.cutIns[1], sceneFx);
    return;
  }
  const active = sceneFx.cutIns.filter(Boolean);
  if (!active.length) return;
  const fadingOut = active.some((c) => c.action === 2);
  sceneFx.cutInSharedAlpha = fadingOut
    ? Math.max(0, sceneFx.cutInSharedAlpha - 10)
    : Math.min(100, sceneFx.cutInSharedAlpha + 10);
  for (let i = 0; i < 2; i += 1) {
    const c = sceneFx.cutIns[i];
    if (!c) continue;
    if (c.action === 2 && sceneFx.cutInSharedAlpha <= 0) sceneFx.cutIns[i] = null;
    else sceneFx.cutIns[i] = { ...c, action: c.action === 0 ? 1 : c.action, alpha: sceneFx.cutInSharedAlpha };
  }
}

const ROP6_PORTRAIT_FALLBACK_CUTS = Object.freeze({ cuts: Object.freeze([Object.freeze({ duration: 4 })]) });

function rop6PortraitAnimDataFor(charId, motion, ctx) {
  const { costumeCatalog, sprites, tables } = ctx;
  const s13 = tables?.sheets?.SET_13;
  if (!costumeCatalog || !sprites || !s13 || charId < 0 || charId >= s13.count) return ROP6_PORTRAIT_FALLBACK_CUTS;
  const dv = new DataView(s13.rows.buffer, s13.rows.byteOffset + charId * s13.stride, s13.stride);
  const modelIdx = dv.getInt16(6, true);
  const model = costumeCatalog.models?.find((m) => m.index === modelIdx);
  if (!model || !Array.isArray(model.layers)) return ROP6_PORTRAIT_FALLBACK_CUTS;
  for (const layer of model.layers) {
    const info = roP6PortraitCut(costumeCatalog, sprites, modelIdx, motion, layer.index, 0);
    if (!info || info.refusal) continue;
    const parsed = typeof sprites.get === 'function' ? sprites.get(info.set) : null;
    const sd = parsed?.spriteDatas?.[info.dataIdx];
    if (sd && Array.isArray(sd.cuts) && sd.cuts.length > 0) return sd;
  }
  return ROP6_PORTRAIT_FALLBACK_CUTS;
}

function rop6StepSceneFx(sceneFx, ctx) {
  sceneFx.fades[0] = sceneFx.fades[0] ? stepRoP6Fade(sceneFx.fades[0]) : null;
  sceneFx.fades[1] = sceneFx.fades[1] ? stepRoP6Fade(sceneFx.fades[1]) : null;
  rop6StepCutIns(sceneFx);
  if (sceneFx.staffroll?.active) {
    const speed = sceneFx.staffSpeed === 10 ? 10 : 5;
    const nextY = sceneFx.staffroll.scrollY - speed;
    const endY = -(sceneFx.staffroll.lines.length * 36);
    sceneFx.staffroll = nextY < endY ? null : { ...sceneFx.staffroll, scrollY: nextY };
  }
  for (const [charId, st] of sceneFx.portraitAnim) {
    const animData = rop6PortraitAnimDataFor(charId, st.motion, ctx);
    const r = roP6PortraitSlotTick(st, animData, { paused: ctx.pausedFrame, showTalkMotion: ctx.speaking });
    if (r.freed) { sceneFx.portraitAnim.delete(charId); continue; }
    sceneFx.portraitAnim.set(charId, { ...st, mode: r.mode, d: r.d, motion: r.motion, cutIdx: r.cut.cutIdx, tick: r.cut.tick, slide: r.slide, jitterDrawn: r.jitterDrawn });
  }
  if (ctx.typingActive) sceneFx.typingFont.draw({ pause: Boolean(ctx.backlogOpen || sceneFx.manualTypingPause) });
  if (ctx.fieldView) {
    const step = roP6FieldStepPan(ctx.fieldView);
    sceneFx.lastPanStep = step;
    if (step.x || step.y) roP6FieldCameraFocus(ctx.fieldView, ctx.fieldView.cam.x + ctx.fieldView.viewW / 2 + step.x, ctx.fieldView.cam.y + ctx.fieldView.viewH / 2 + step.y);
  }
  if (sceneFx.mono && !ctx.waits.includes('mono')) sceneFx.mono = null;
}

function rop6TickScene(sceneFx, evs, ctx) {
  const { fieldView, tables, session, frame, measureBytes, pausedFrame, published, audio, coverLane = null, costumeCatalog = null, sprites = null } = ctx;
  const sw = session.gameSwitch;
  const ps = session.vmPrintState();
  rop6SyncAudioVib(audio, sw);
  rop6DispatchSceneEvents(sceneFx, evs, { fieldView, tables, sw, frame, measureBytes, skip: Boolean(ps.skip), session, coverLane });
  const typingActive = Boolean(published.print?.typing || sceneFx.mono?.typing);
  rop6StepSceneFx(sceneFx, { fieldView, tables, costumeCatalog, sprites, pausedFrame, speaking: Boolean(ps.typing), typingActive, backlogOpen: Boolean(ps.backlogOpen), waits: session.waits() });
}

/** Collect all active multi-slot portrait states `0..4` stepped via `roP6PortraitSlotTick` / `roP6CostumeCutTick`. */
function rop6PlacedPortraits(sceneFx, talkPlacementByChar, yOfChar, surface, portraitForChar) {
  const byChar = new Map();
  for (const [charId, p] of talkPlacementByChar) byChar.set(charId, { charId, slot: p.slot, motion: p.motion, flag: p.flag });
  for (const [charId, st] of sceneFx.portraitAnim) {
    if (!byChar.has(charId)) byChar.set(charId, { charId, slot: st.slot, motion: st.motion, flag: st.flag });
  }
  const out = [];
  for (const [charId, base] of byChar) {
    if (base.slot < 0 || base.slot >= 5) continue; // unplaced/OOB slot never paints (@0x161b26; slot 8 on block 372063)
    const anim = sceneFx.portraitAnim.get(charId);
    const planRes = typeof portraitForChar === 'function' ? portraitForChar(charId, anim ? anim.cutIdx : 0) : null;
    const y = typeof yOfChar === 'function' ? yOfChar(charId) : 0;
    out.push({
      charId,
      slot: base.slot,
      motion: anim ? anim.motion : base.motion,
      flag: anim ? anim.flag : base.flag,
      y,
      mode: anim ? anim.mode : 1,
      d: anim ? anim.d : 0,
      cutIdx: anim ? anim.cutIdx : 0,
      tick: anim ? anim.tick : 0,
      slide: anim ? anim.slide : { dx: 0, dy: 0 },
      jitterDrawn: anim ? anim.jitterDrawn : { x: 0, y: 0 },
      origin: roP6PortraitOrigin(base.slot, surface.width, surface.height, { charPosY: y }),
      portrait: planRes?.portrait ?? null,
    });
  }
  return out.sort((a, b) => a.slot - b.slot || a.charId - b.charId);
}

function rop6ActiveTalentTutorial(talentUi) {
  if (!talentUi) return null;
  const st = talentUi.state();
  if (st.tutorial == null) return null;
  const spec = ROP6_TALENT_TUTORIAL_SPECS[st.tutorial];
  return spec ? { source: 'talent', id: st.tutorial, formId: spec.formId, switchId: spec.switchId, steps: spec.steps, shown: true } : { source: 'talent', id: st.tutorial, shown: true };
}

function rop6TutorialState(sceneFx, talentUi, timerTutorial, talentTutorialPause = false) {
  const talent = rop6ActiveTalentTutorial(talentUi);
  const op240 = sceneFx.op240Tutorial;
  const active = op240?.shown ? op240 : (timerTutorial?.shown ? { source: 'timer', ...timerTutorial } : talent);
  const paused = Boolean(op240?.shown || timerTutorial?.shown || (talent && talentTutorialPause));
  return {
    active: active ?? null,
    source: active?.source ?? null,
    id: active?.id ?? null,
    formId: active?.formId ?? null,
    switchId: active?.switchId ?? null,
    steps: active?.steps ?? null,
    shown: Boolean(active),
    paused,
    op240Paused: sceneFx.op240Paused,
    op240,
    timer: timerTutorial,
    talent,
  };
}

function rop6DismissTutorial(sceneFx, talentUi, completeTimerTutorial, timerTutorial, sw) {
  if (sceneFx.op240Tutorial?.shown) {
    const id = sceneFx.op240Tutorial.id;
    const switchId = sceneFx.op240Tutorial.switchId;
    const written = sw && typeof sw.setSwitchTutorial === 'function' ? sw.setSwitchTutorial(switchId, ROP6_TIMER_TUTORIAL_SPEC.doneState) : false;
    sceneFx.op240Tutorial = { ...sceneFx.op240Tutorial, shown: false, completed: true, state: ROP6_TIMER_TUTORIAL_SPEC.doneState };
    sceneFx.op240Paused = false;
    return { dismissed: true, source: 'op240', id, switchId, written };
  }
  if (timerTutorial?.shown) {
    const r = completeTimerTutorial();
    return { dismissed: Boolean(r.completed), source: 'timer', id: timerTutorial.id, ...r };
  }
  if (talentUi) {
    const r = talentUi.dismissTutorial();
    const written = r.dismissed && Number.isInteger(r.switchId) && sw && typeof sw.setSwitchTutorial === 'function'
      ? sw.setSwitchTutorial(r.switchId, ROP6_TIMER_TUTORIAL_SPEC.doneState)
      : false;
    return { source: 'talent', ...r, written };
  }
  return { dismissed: false };
}

/** Build `sceneView()` combining legacy keys with full PG6-16/17/31 scene rendering state. */
function rop6BuildSceneView(sceneFx, deps) {
  const { published, surface, tables, session, measureBytes, fieldView, sprites, liveOf, talkPortrait, placedPortraits, talentUi, timerTutorial, opts = null } = deps;
  const talentTutorialPause = opts?.tutorialPause === true;
  const texts = [];
  let nameTag = null;
  if (published.print?.text) {
    texts.push({
      kind: 'talk', slot: 0, alignType: published.print.align | 0, maxLines: 2,
      bytes: new globalThis.TextEncoder().encode(published.print.text),
      x: 40, y: Math.max(0, surface.height - 90), align: 0,
      font: { height: ROP6_PLAY_FONT.height, lineHeight: 0, letterSpace: ROP6_PLAY_FONT.letterSpace }, style: { family: ROP6_PLAY_FONT.family, size: ROP6_PLAY_FONT.size, fill: 'rgba(255,255,255,1)' },
      measure: measureBytes, maxWidth: surface.width - 80, opts: { allowTags: true },
    });
    try { nameTag = { speaker: published.print.nameId, ...rop6TalkNameTag(tables, published.print.nameId, session.gameSwitch?.headSlot ?? -1) }; }
    catch (err) { nameTag = { speaker: published.print.nameId, text: null, color: null, refusal: `rop6-nametag-${err?.message ?? err}` }; }
  }
  const fieldOff = fieldView ? roP6FieldDrawOffset(fieldView, sceneFx.lastPanStep) : { x: 0, y: 0 };
  const relPan = fieldView ? { x: fieldOff.x - fieldView.cam.x, y: fieldOff.y - fieldView.cam.y } : { x: 0, y: 0 };
  const ringOp = fieldView ? roP6FieldStepTouchEffect(fieldView) : null;
  const fieldOps = fieldView ? roP6FieldSceneOps(fieldView, { sprites: sprites || undefined, live: liveOf, pan: relPan }).filter((o) => !o.ring) : null;
  const portrait = published.print?.text ? talkPortrait() : { portrait: null };
  return {
    clear: { argb: published.clear }, texts, nameTag, fieldOps, ringOp,
    portrait: portrait.portrait ?? null, portraitRefusal: portrait.refusal ?? null,
    portraits: placedPortraits(),
    fades: roP6FadeStageOps(sceneFx.fades), fadeOps: [roP6FadeLayerOp(sceneFx.fades[0]), roP6FadeLayerOp(sceneFx.fades[1])],
    eff0: sceneFx.effMgr.plan(0), eff1: sceneFx.effMgr.plan(1), effSpr: sceneFx.effSpr.plan(surface.width, surface.height),
    cutins: sceneFx.cutIns.filter(Boolean), staffroll: sceneFx.staffroll,
    flashlight: rop6FlashLightPlan(sceneFx.flashlight, surface.width, surface.height),
    cameraFocus: rop6CameraFocusPlan(sceneFx.cameraFocus, surface.width, surface.height),
    fieldOffset: fieldOff, shake: fieldView ? { ...fieldView.shake } : { ...sceneFx.fieldShake },
    typing: rop6BuildTypingState(sceneFx, session, published.print), mono: sceneFx.mono,
    tutorial: rop6TutorialState(sceneFx, talentUi, timerTutorial, talentTutorialPause),
  };
}

/** Attach Wave 3B PG6-16/17/31 scene/dialogue/tutorial APIs onto `rbFacade` outside `createRoP6PlayLoop`. */
function rop6AttachPlayFacade(facade, ctx) {
  const { sceneFx, session, surface, talentUi, opts: loopOpts = null, completeTimerTutorial, getTimerTutorial, getFieldView, placedPortraits, sceneView, publishedOf } = ctx;
  const talentTutorialPause = loopOpts?.tutorialPause === true;
  Object.assign(facade, {
    choiceState: () => session.vmChoiceState(),
    typingState: () => rop6BuildTypingState(sceneFx, session, publishedOf().print),
    setTypingPaused: (paused) => { sceneFx.manualTypingPause = Boolean(paused); return rop6BuildTypingState(sceneFx, session, publishedOf().print); },
    typingFont: sceneFx.typingFont,
    stepTypingFrame: ({ pause } = {}) => sceneFx.typingFont.draw({ pause: pause ?? (Boolean(session.vmPrintState().backlogOpen) || sceneFx.manualTypingPause) }),
    keyProcPrint: () => roP6KeyProcPrint({ ...session.vmPrintState(), active: Boolean(publishedOf().print) }, sceneFx.typingFont),
    placedPortraits,
    stepCutTick: (data, st, opts) => roP6CostumeCutTick(data, st, opts),
    fadeState: () => [sceneFx.fades[0], sceneFx.fades[1]],
    effectState: () => ({ eff0: sceneFx.effMgr.plan(0), eff1: sceneFx.effMgr.plan(1), effSpr: sceneFx.effSpr.plan(surface.width, surface.height) }),
    cutInState: () => sceneFx.cutIns.filter(Boolean),
    staffrollState: () => sceneFx.staffroll,
    flashlightState: () => rop6FlashLightPlan(sceneFx.flashlight, surface.width, surface.height),
    cameraFocusState: () => rop6CameraFocusPlan(sceneFx.cameraFocus, surface.width, surface.height),
    setCameraFocus: (next) => { if (next && typeof next === 'object') Object.assign(sceneFx.cameraFocus, next); return rop6CameraFocusPlan(sceneFx.cameraFocus, surface.width, surface.height); },
    setFieldPanList: (pts, n) => (getFieldView() ? roP6FieldSetPanList(getFieldView(), pts, n) : false),
    stepFieldPan: () => (getFieldView() ? roP6FieldStepPan(getFieldView()) : { x: 0, y: 0 }),
    setFieldShake: (on, x = 0, y = 0) => { sceneFx.fieldShake = { on: !!on, x: x | 0, y: y | 0 }; const fv = getFieldView(); if (fv) roP6FieldSetShake(fv, on, x, y); },
    scenePlan: (extra = {}) => {
      const sv = sceneView();
      return planRoP6Scene({ ...sv, fades: sceneFx.fades, ...extra });
    },
    tutorialState: () => rop6TutorialState(sceneFx, talentUi, getTimerTutorial(), talentTutorialPause),
    dismissTutorial: () => rop6DismissTutorial(sceneFx, talentUi, completeTimerTutorial, getTimerTutorial(), session.gameSwitch),
  });
  Object.defineProperty(facade, 'op240Paused', { enumerable: true, get: () => sceneFx.op240Paused });
  return facade;
}

function roP6SelectInk(i, highlighted, selectedBefore) {
  if (i === highlighted) return 'selected';
  return Array.isArray(selectedBefore) && selectedBefore[i] ? 'selectedBefore' : 'normal';
}

function rop6PlanSelectRow(i, { highlighted = -1, close = null, epoch = null, frame = 0, ctick = 0, selectedBefore = null, isFirstAnsSel = false } = {}) {
  const T = ROP6_SELECT_MOTION_TICKS;
  const ink = roP6SelectInk(i, highlighted, selectedBefore);
  if (close) {
    const j = Math.max(0, frame - close.verbFrame);
    const sans = i === close.row;
    if (j >= (sans ? T.SANS_OUT : T.ANS_OUT)) return { row: i, sprite: null, state: null, tick: null, alpha: 0, ink: null };
    const alpha = Math.max(0, Math.min(100, (T.CONFIRM_FADE - j) * 10));
    return { row: i, sprite: sans ? 'sans' : 'ans', state: 2, tick: j, alpha, ink: sans ? 'selected' : ink };
  }
  if (i === highlighted) {
    if (epoch && epoch.sansRow === i) {
      const t = Math.max(0, frame - epoch.sansAt);
      const state = t < T.SANS_IN ? 0 : 1;
      return { row: i, sprite: 'sans', state, tick: state === 0 ? t : t - T.SANS_IN, alpha: 100, ink: 'selected' };
    }
    const opening = isFirstAnsSel && ctick < T.SANS_IN;
    return { row: i, sprite: 'sans', state: opening ? 0 : 1, tick: ctick, alpha: 100, ink: 'selected' };
  }
  const at = epoch && epoch.ansAt && Number.isInteger(epoch.ansAt[i]) ? epoch.ansAt[i] : null;
  return { row: i, sprite: 'ans', state: 1, tick: at === null ? ctick : Math.max(0, frame - at), alpha: 100, ink };
}

function rop6PlanSelectRows(rowCount, opts) {
  const out = [];
  for (let i = 0; i < rowCount; i += 1) out.push(rop6PlanSelectRow(i, opts));
  return out;
}
/** [P6-C04] The ShowField OVERDUE threshold (guest ticks). A held ShowField
 *  moment (its record or its art not resident) that has waited more than this
 *  many ticks is REPORTED on the refusal surface (status 'seam', refusal
 *  `rop6-field-load-timeout:<map>:<record|art>`, recoverable) and KEEPS holding:
 *  no wait ever ends in a fire (HL-04). The cover lane's art allowance
 *  (coverArtWait, tick) still uses the same value. ([p6-AS] was: the budget
 *  after which the round-6 stale leg fired BY NAME.)
 *  [p6-RS] TK F4, decided from the bytes: the device has NO such wait — its
 *  ShowField load is synchronous (cSlm::ShowField @0x2049d4 -> CreateField
 *  @0x204a0e; every record resident from boot) — so the threshold is a port-only
 *  report point, and its unit is the GUEST tick: one cGameManager::Run
 *  per frame at SetGameFps(this, 30, 1) (THEATER bl @0x1923c8, r1 = #0x1e
 *  @0x19237c/@0x192386, r2 = 1 @0x19237e) = 33 ms.
 *  [p6-VD] reconciled from the device (VD1): 600 ticks x the 33 ms guest
 *  period = 19.8 s of wall time (the old "~10 s at 60 fps" was a 60 Hz rAF
 *  reading). THEATER Map::ShowField @0x1c9084 calls cSlm::ShowField @0x2049d4
 *  synchronously (`bl` @0x1c90aa), arms the shown record's band
 *  (`ldr r1,[r3,#0x20]` @0x1c90c2, `bl` @0x1c90c4) and tail-calls
 *  Event::RunMapFirstScript @0x1c9018 (`b.w` @0x1c90d6) in the same frame;
 *  every record is resident (cSLM_DataManager::LoadResourceData @0x205610
 *  queues all count children, loop @0x20569a-@0x2056aa, each landing through
 *  SetReadData -> LoadFieldData @0x2057b0; ID1-map-record-index.md §2). Only
 *  the port's async host fetch can be late.
 *  WALL TIME: a tick is 33 ms ONLY because the host runs the loop on the
 *  [p6-TK] fixed-step stepper (src/game/rop6/stepper.js ROP6_FRAME_PERIOD_MS
 *  = 33 = cNixSystem::SetFps' 1000/30 idiv, `mov.w r0,#0x3e8` @0x297a56 +
 *  `blx` @0x297a5c; app.js frame() runs rop6TkTickBody once per granted tick).
 *  So the overdue report comes 600 x 33 ms = 19.8 s after the first held tick at
 *  ANY display refresh (tests/rop6-resume.test.js at 30/60/120/144 Hz; the
 *  browser case rop6-rs-hold-wall-time). [p6-INT5] RS's comment said "RS keeps
 *  300 until VD reconciles": this merge IS the reconciliation (value 600). */
export const ROP6_FIELD_HOLD_FRAMES = 600;
/** [p6-AO round 13] The field tap-vs-drag slop in design px (design == device
 *  px, the 1:1 surface rule): T `__InputProc_Drag` returns nonzero (drag —
 *  `InputProc` @0x20297c-82 then SKIPS `__InputProc_Collision`) once the
 *  squared finger travel past the anchor exceeds the 400.0 pool float @0x201b24
 *  (`vldr s13` @0x201aee, `vcmpe`/`bpl` @0x201ab6-c2), i.e. past 20 px. Hosts
 *  (PP) classify the trail against this before calling fieldPan/fieldScreenTap. */
export const ROP6_FIELD_TAP_SLOP = 20;
/** [p6-AO round 13 step b] The port's field viewport = the game's DESIGN space
 *  (NOT the live surface): shipped form-blob headers are 1280x768 (round 3;
 *  the design box @0x1bb390 pre-sizes to the viewBox), field records, taps and
 *  scene ops are all design-px, and app.js maps canvas<->design through its own
 *  ROP6_DESIGN. MoveField clamps against this viewBox (@0x2017e8-00); sizing it
 *  from a 390 px phone surface widened map 7 to maxCam 1146 (PP) instead of the
 *  device's 1536-1280 = 256. This is the blob coordinate system, never a
 *  physical LCD size. */
export const ROP6_DESIGN_SIZE = Object.freeze({ w: 1280, h: 768 });

function playFail(what) {
  throw new Error(`rop6 play: ${what}`);
}

/**
 * [p6-AC] Parse a shipped `slm.png/1_<index>.bin` field record for the SESSION's
 * field lanes ([p6-ID] `fieldNo` is the MAP ID; the index comes from
 * field.js createRoP6SlmResolver — they differ from id 313 on). The child walk comes from the committed field.js reducer
 * (variable-stride children at the u16 byte-offset table @0x30,
 * `InitChildSlmObject @0x1ab19a` / `__GetChildResourceData @0x1ab598`) plus the
 * fire-band/script-number fields P6-AD landed in it (header.fireBand @0x20,
 * child.scriptNum @0x2c — the Y §7 handoff): no second raw read here.
 *  - root u32@+0x20 = the script def-offset BAND — Map::ShowField @0x177ad2
 *    (`ldr r1,[r3,#0x20]`), armed through SetScriptOffset(band, 0) @0x177ad4
 *    ONLY while the Event+8 lock byte is clear (@0x177ac4 cbnz);
 *  - type-4 (Trigger — factory `cmp #4` leg @0x1acdba) children: u32@+0x2c =
 *    the script number — cSlmObj_EventableBase::GetScriptNumber @0x1ad58d
 *    (`ldr r3,[obj,#4]; ldr r0,[r3,#0x2c]`), gated by IsHasEvent @0x1ad579
 *    (record flags & 0x1000 @0x1ad57c-@0x1ad580 AND value >= 0 through the
 *    mvns/lsrs @0x1ad584-@0x1ad586 — trap #1 read with its arms);
 *  - uid = u16@+0x0e — the addressing key HitTest @0x1ad6c4-@0x1ad6c6 returns
 *    and FindChildObject @0x1ab7b1 indexes by.
 * Returns { fieldNo, band, objects: [{uid, scriptNo}] } — throws
 * RoP6FieldError (field.js, fail-closed) on a malformed blob, never lies.
 */
export function rop6FieldRecord(bytes, fieldNo) {
  // One read through the committed reducer (P6-AD landed the Y handoff:
  // header.fireBand u32@+0x20 @0x177ad2, child scriptNum s32@+0x2c
  // @0x1ad58d, eventFlag = flags & 0x1000 @0x1ad57c) — the gate kept here
  // is the fire leg's own: the EventableBase factories (trigger type 4
  // @0x1acdba AND sprite type 3 @0x1acdf8 — H-BC1, shared vtbl words
  // 25/26) AND the signed `>= 0` test of @0x1aca70-@0x1aca72 (field.js's
  // hasEvent uses !== -1; the engine compares the SIGN — kept
  // byte-faithful here), MINUS the 44 never-hit sprites
  // (ROP6_SPRITE_NEVER_HIT — no cut-0 area, device-untappable).
  const parsed = parseRoP6Field(bytes, fieldNo);
  if (parsed.header.uid !== fieldNo) {
    // the id table is NOT identity past 312 (N-field §1); every record's own
    // uid (@0x0e) equals its table value 542/542 — a disagreement is a wrong file.
    // [p6-ID] the file for a map id comes from field.js createRoP6SlmResolver
    // (index i carries ids[i]); the message names the id, never a guessed file.
    playFail(`rop6-field-record-uid-mismatch (read as map ${fieldNo}, the record carries uid ${parsed.header.uid}; resolve the file with createRoP6SlmResolver)`);
  }
  const band = parsed.header.fireBand | 0;
  const objects = [];
  for (const c of parsed.children) {
    if ((c.type !== 4 && c.type !== 3) || c.scriptNum === null) continue; // EventableBase lane: Trigger @0x1acdba AND Sprite @0x1acdf8 (shared IsHasEvent @0x1ad579 / GetScriptNumber @0x1ad58d — vtbl words 25/26 identical @0x933b58/@0x933be0, re-read this round; Base stub -1 @0x1acf54, sub/clip recurse — kinds 0/1/2 never listed)
    if ((c.flags & 0x1000) !== 0 && c.scriptNum >= 0 && (c.type !== 3 || !ROP6_SPRITE_PERM_NEVER_HIT_SET.has(`${fieldNo}:${c.uid}`))) objects.push({ uid: c.uid, scriptNo: c.scriptNum });
  }
  return { fieldNo, band, objects };
}

/** [p6-AS step 5] H-BC1: the 44 firing sprites with NO cut-0 area —
 *  `fieldNo:uid`, sorted. The device's Sprite::HitTest @0x1adfd4 finds no
 *  box for these and returns -1 for every tap: device-untappable, so the
 *  session never lists them (a uid-direct tap refuses unknown-object, the
 *  same as a trigger that never shipped). Derived this round from the
 *  shipped SLM + sprite bytes (own census: 279 firing = 195 exact + 40
 *  runtime-frame + 44 never-hit; frameDraw 0, set-missing 0 — reproduces
 *  BC-sprite-taps §3 and the AV6 gate §1.5 exactly, via the reducer +
 *  AH's roP6FieldSpriteAreas, no BC-owned code). The committed
 *  sprite-tap test re-derives this list from bytes and deep-equals it —
 *  the pin rots loudly if the frozen data ever changes. */
export const ROP6_SPRITE_NEVER_HIT = Object.freeze([
  '6:14', '7:18', '8:3', '53:23', '57:23', '63:23', '64:9', '71:15',
  '71:17', '93:11', '94:19', '95:12', '177:5', '177:9', '179:11',
  '205:6', '232:13', '232:14', '232:15', '232:16', '235:6', '235:7',
  '241:12', '250:13', '250:14', '250:15', '250:16', '260:6', '260:7',
  '260:20', '262:6', '262:7', '262:20', '264:6', '264:7', '264:20',
  '284:17', '285:12', '292:17', '357:11', '364:9', '373:13', '373:15',
  '501:20',
]);
// 13 of the 44 cut-0 area-less sprites are dynamically activated via op122/op124
// in shipped scripts; only the remaining 31 are permanently area-less.
const ROP6_SPRITE_DYNAMIC_HIT_SET = new Set([
  '6:14', '7:18', '71:15', '71:17', '93:11', '94:19', '95:12',
  '232:16', '241:12', '250:16', '260:6', '260:7', '285:12',
]);
const ROP6_SPRITE_PERM_NEVER_HIT_SET = new Set(
  ROP6_SPRITE_NEVER_HIT.filter((k) => !ROP6_SPRITE_DYNAMIC_HIT_SET.has(k)),
);

/**
 * [p6-AS] H-AX3: parse the menu forms (28 episode, 25 mainmenu) from the
 * staged gameui blobs (info `0.bin` + per-form `1_<id-1>.bin` — the title
 * hosts' own layout, never the FTT container). Returns { form28, form25,
 * formBytes28, formBytes25, infoBytes } for createRoP6EpisodeWiring; throws
 * fail-closed on a form-id mismatch (wrong file, never a wrong mount).
 */
export function parseRoP6MenuForms({ infoBytes, formBytes28, formBytes25 } = {}) {
  const info = asU8(infoBytes, 'gameui info');
  const b28 = asU8(formBytes28, 'episode form 28');
  const b25 = asU8(formBytes25, 'mainmenu form 25');
  const form28 = parseRoP6Form(b28, { formIndex: ROP6_EPISODE_FORM - 1 });
  if (form28.formId !== ROP6_EPISODE_FORM) fail(`menu forms: form id ${form28.formId} (want ${ROP6_EPISODE_FORM})`);
  const form25 = parseRoP6Form(b25, { formIndex: ROP6_MAINMENU_FORM - 1 });
  if (form25.formId !== ROP6_MAINMENU_FORM) fail(`menu forms: form id ${form25.formId} (want ${ROP6_MAINMENU_FORM})`);
  return { form28, form25, formBytes28: b28, formBytes25: b25, infoBytes: info };
}

/**
 * [p6-AS] H-AX3: the episode screen + MainMenu continue wiring — the live
 * loop session behind AX's screens. `loop` supplies startEpisode (the intent
 * verb), getClearGoalState (H-AX1 — the listing gate input) and bigGoalIdx
 * (the current-row marker input); `continueEpi` is the save envelope's
 * episode field (-1 = no save); `continueEpis` [P6-C09] lists the episodes
 * that own a D (Continue) file. `menuForms` (parseRoP6MenuForms) mounts the
 * REAL form-28/form-25 screens; without it the model still lists but the tap
 * verbs refuse by name. `selected` defaults to the continue episode (else 0).
 * The model is a SNAPSHOT (listedMissions freeze at build — the port rebuilds
 * per verb, so the listing always reflects played rows); selectEpisode(i)
 * rebuilds with a new selected row. No static rects anywhere: mission rows
 * resolve against GetDrawItemIndex-exact runtime rects, and the entry buttons
 * are app-placed verbs (AX §2 — form 28 carries no entry cells).
 */
function rop6EpisodeContinueMeta(continueEpi, continueEpis) {
  const epi = Number.isInteger(continueEpi) ? continueEpi : -1;
  const contSet = Array.isArray(continueEpis) ? new Set(continueEpis.filter(Number.isInteger)) : null;
  const continueOf = (i) => (contSet ? contSet.has(i) : (epi >= 0 && i === epi));
  const continueList = contSet ? [...contSet].sort((x, y) => x - y) : (epi >= 0 ? [epi] : []);
  return { epi, continueOf, continueList };
}

function rop6MountEpisodeWiringForms(menuForms, model, sel, policy) {
  if (menuForms?.form28 && menuForms?.form25 && menuForms?.infoBytes) {
    return {
      episode: mountRoP6EpisodeScreen(menuForms.form28, model, { formBytes: menuForms.formBytes28, infoBytes: menuForms.infoBytes, selected: sel, patchPolicy: policy }),
      mainmenu: mountRoP6MainMenuScreen(menuForms.form25, { formBytes: menuForms.formBytes25, infoBytes: menuForms.infoBytes, patchPolicy: policy }),
      formsNote: null,
    };
  }
  return {
    episode: null,
    mainmenu: null,
    formsNote: 'rop6-episode-forms-absent (mounts need the staged gameui blobs; the model still lists)',
  };
}

export function createRoP6EpisodeWiring({ tables, loop, continueEpi = -1, continueEpis = null, menuForms = null, selected = null, patchPolicy = null } = {}) {
  if (!tables?.sheets?.SET_15?.rows || !tables?.sheets?.SET_16?.rows) fail('episode wiring: parsed xlsx tables (SET_15 + SET_16) required');
  if (!loop || typeof loop.startEpisode !== 'function' || typeof loop.getClearGoalState !== 'function' || typeof loop.bigGoalIdx !== 'function') {
    fail('episode wiring: a live play loop (startEpisode + getClearGoalState + bigGoalIdx) required');
  }
  const policy = resolveRoP6PatchPolicy({ patchPolicy: patchPolicy ?? loop.patchPolicy ?? null });
  const { epi, continueOf, continueList } = rop6EpisodeContinueMeta(continueEpi, continueEpis);
  const clearStateOf = (g) => loop.getClearGoalState(g);
  const bigGoalIdxOf = (e) => loop.bigGoalIdx(e);
  const epiStateOf = typeof loop.epiState === 'function' ? ((i) => loop.epiState(i)) : undefined;
  const s15 = tables.sheets.SET_15;
  const s16 = tables.sheets.SET_16;
  const model = roP6EpisodeRowsModel({
    records: s15.rows, count: s15.count, textAt: (o) => getRoP6Text(tables, o),
    goalRecords: s16.rows, goalCount: s16.count, clearStateOf, bigGoalIdxOf, continueOf,
    ...(epiStateOf ? { epiStateOf } : {}),
  });
  const sel = Number.isInteger(selected) ? selected : Math.max(0, epi);
  const { episode, mainmenu, formsNote } = rop6MountEpisodeWiringForms(menuForms, model, sel, policy);
  const need = (m) => (m ? null : { started: false, refusal: formsNote });
  return {
    model, episode, mainmenu, continueEpi: epi, continueEpis: continueList, clearStateOf, bigGoalIdxOf, continueOf, selected: sel, formsNote, epiStateOf: epiStateOf ?? (() => 0),
    missionRows: () => (episode ? episode.missionRows() : []),
    tapMissionRow: (x, y) => need(episode) ?? episode.tapMissionRow(x, y, { session: loop }),
    tapEpisodeEntry: (kind, hasContinueFile) => need(episode) ?? episode.tapEpisodeEntry(kind, {
      session: loop, hasContinueFile: hasContinueFile ?? continueOf(sel),
    }),
    tapMainMenuContinue: (x, y) => need(mainmenu) ?? mainmenu.tapContinue(x, y, { session: loop, continueEpi: epi >= 0 ? epi : null }),
    selectEpisode: (i) => createRoP6EpisodeWiring({ tables, loop, continueEpi: epi, continueEpis, menuForms, selected: i, patchPolicy: policy }),
  };
}

/** Build the timer tutorial record on first HUD timer draw (IngameGame::TutorialRun(0x16)
 *  @0x1af77e / @0x1af6b0 -> Tutorial::Run(0x16,0,0,false) @0x1a56ec). */
function rop6BuildTimerTutorial(tables, sw, tutorialId, frame) {
  const row = roP6TutorialRow(tables, tutorialId) ?? {
    id: tutorialId,
    formId: ROP6_TIMER_TUTORIAL_SPEC.formId,
    switchId: ROP6_TIMER_TUTORIAL_SPEC.switchId,
    steps: [...ROP6_TIMER_TUTORIAL_SPEC.steps],
  };
  const prevState = sw && typeof sw.getSwitchTutorial === 'function' ? sw.getSwitchTutorial(row.switchId) : 0;
  return {
    id: row.id,
    formId: row.formId,
    switchId: row.switchId,
    steps: row.steps,
    frame,
    shown: prevState !== ROP6_TIMER_TUTORIAL_SPEC.doneState,
    prevState,
  };
}

/** [p6-TL] Build the optional Talent form clock (ProcessStart @0x1ab4f0 /
 *  ProcessSpecifyState @0x1ab534; SOUND row u32@+0x14 @0x1ad662-@0x1ad678). */
function rop6CanShowTalentTutorial(opts, sw) {
  if (typeof opts.canShowTutorial === 'function') return opts.canShowTutorial;
  if (!sw || typeof sw.getSwitchTutorial !== 'function') return undefined;
  return (tutId) => {
    const spec = ROP6_TALENT_TUTORIAL_SPECS[tutId];
    return spec ? sw.getSwitchTutorial(spec.switchId) !== 2 : true;
  };
}

function rop6CreateTalentUiForTables(opts, tables, sw = null, patchPolicy = null) {
  if (opts.talentUi !== true) return null;
  const canShowTutorial = rop6CanShowTalentTutorial(opts, sw);
  return createRoP6TalentUi({
    tutorialPause: opts.tutorialPause === true,
    patchPolicy,
    ...(canShowTutorial ? { canShowTutorial } : {}),
    voiceMs: (v) => {
      try { const c = getRoP6Cell(tables, 1, v, 5); return Number.isFinite(c) ? c : null; } catch { return null; }
    },
  });
}

function rop6SaveManualPopup(leg) {
  return { row: leg.row, short: leg.short, bool: 0, cite: leg.cite };
}

function rop6SaveManualFailPopup(okLeg, netOk, reason, patchPolicy) {
  if (applyRoP6Patch(patchPolicy, 'ROP6-B08', `boot.saveManual:${reason}`, { netOk, reason })) {
    return rop6SaveManualPopup(roP6SaveLeg({ netOk, saveOk: false, patchPolicy }));
  }
  return rop6SaveManualPopup(okLeg);
}

function rop6ResetDefOffsetLockIfPatched(session, patchPolicy) {
  const curDef = session.defOffsetState();
  if (curDef?.defLocked && applyRoP6Patch(patchPolicy, 'ROP6-B03', 'boot.startEpisode:reset-defOffsetLock', { defOffset: curDef.defOffset })) {
    session.loadDefOffset(curDef.defOffset, false);
  }
}

function rop6ApplySpriteHideFade(fan, a, patchPolicy, objMotionsByUid, key, prev) {
  const hideFade = beginRoP6SpriteFade(0, a, { curAlpha: fan.alpha, patchPolicy });
  fan.second = null;
  if (hideFade.out > 0) {
    fan.fade = hideFade;
    const curObj = objMotionsByUid.get(key);
    if (curObj) curObj.visible = prev ? prev.visible : true;
    return;
  }
  fan.alpha = 0;
  fan.fade = null;
}

function rop6StepFanFade(fan, m, patchPolicy) {
  const f = fan.fade;
  if (!f) return;
  if (f.kind === 0) {
    const r = stepRoP6FadeHide(f, { patchPolicy });
    fan.alpha = r.alpha;
    if (r.done) {
      fan.fade = null;
      if (m) m.visible = false;
    }
    return;
  }
  if (f.kind === 1) {
    const r = stepRoP6FadeShow(f);
    fan.alpha = r.alpha;
    if (r.done) fan.fade = null;
    return;
  }
  const r = stepRoP6FadeChange(f);
  fan.alpha = r.alpha;
  if (fan.second) fan.second.alpha = r.alpha2;
  if (r.done) {
    if (fan.second) {
      fan.motion = fan.second.motion;
      fan.cut = fan.second.cut;
      fan.tick = fan.second.tick;
      fan.end = fan.second.end;
      fan.loop = fan.second.loop;
    }
    fan.alpha = 100;
    fan.second = null;
    fan.fade = null;
  }
}

function rop6StaffSpeedOf(v) {
  if (v === true) return 10;
  if (v === false) return 5;
  return (v | 0) > 5 ? 10 : 5;
}

function rop6NormalizedSpeaker(nameId) {
  return Number.isInteger(nameId) && nameId >= 100 ? nameId % 100 : nameId;
}

/**
 * Build the play loop over a booted `boot` (needs `boot.chunks`) and the frozen
 * session (`createRoP6Session`). The loop OWNS the schedule, the events, the
 * surfaces, the taps and the save; the session owns the VM arithmetic.
 *
 * @param {object} opts `boot`, `tables`, `audio` (title-host audio or null),
 *   `surface` ({width,height} live px), `storage` (localStorage-like), `now`
 *   (ms clock), `rng` (LCG-or-null; a pinned constant is replaced by an LCG in
 *   vm.js — trap #5), `measure` (bytes->px for layout), `onState` (publish hook).
 */
export function createRoP6PlayLoop(opts = {}) {
  const { boot, tables, audio = null, surface, storage = null, rng = null, measure = null, onState = () => {}, qteGeomFor = null, sprites = null } = opts;
  const patchPolicy = resolveRoP6PatchPolicy({ patchPolicy: opts.patchPolicy ?? boot?.patchPolicy ?? null, patchMode: opts.patchMode });
  const talentUi = rop6CreateTalentUiForTables(opts, tables, opts.gameSwitch ?? boot?.gameSwitch, patchPolicy);
  let talentUiStop = null; // [p6-TL] { op, name, block, at } — a talent op with no visible form stopped the loop BY NAME (routeTalentUi)
  let talentSceneOpened = false; // [p6-TL] an op142 opened a Talent form since the host started this scene (startBlock/startEpisode)
  const talentGhost = { count: 0, first: null, last: null }; // [p6-TL] no-form talent ops the port's unwind returned into after a session ended (rop6-talent-ghost-tail — named + counted, H-TL5/H-TL8)
  // [p6-FA] the host's art residency predicate (MF3): artReady({kind:'field', map, bytes})
  // / artReady({kind:'cover'}) -> true when that art is resident (null = no art gate:
  // headless walks have no art to wait for). ([p6-INT6] merge: TL block above + fa block here; HEAD's VD clock line below wins over fa's stale 16 ms line.)
  const artReady = typeof opts.artReady === 'function' ? opts.artReady : null;
  // [P6-C04] the host streams the field records (app.js residency lane): a ShowField moment
  // with NO field shown yet also waits for its target (on the device the record is always
  // resident: cSlm::CreateField @0x2048a8 never misses a shipped map). Walkers with no record
  // lane keep the immediate never-loaded leg (H-AV24-4). Default off; app.js passes true (design §8 H1).
  const holdUnshownField = opts.holdUnshownField === true;
  const artIsReady = (req) => { // a throwing host predicate never freezes the guest
    if (!artReady) return true;
    try { return artReady(req) !== false; } catch { return true; }
  };
  // Clock: a MONOTONIC default (one guest frame per tick). A pinned constant would freeze the
  // delay waiters forever — pack 5's trap #5 (a fixed RNG/clock masquerading as
  // determinism); an advancing clock is what makes `delay` resolve. A host may
  // pass `now` (must be monotonic); a constant `now` is replaced by the default.
  // [p6-VD] the default advances ROP6_FRAME_PERIOD_MS = 33 ms per tick (was
  // 16 ms, a 60 Hz rAF): the op121 waiter compares GetMsec64 ms (gettimeofday,
  // cNixSystem::GetMsec64 @0x297b48) and the device runs one tick per 33 ms
  // (cNixSystem::SetFps @0x297a4c), so a headless walk counts the same ticks
  // per second as the browser's guest clock (createRoP6TickClock, +33/tick).
  let clockMs = 1000;
  let now = opts.now;
  if (typeof now === 'function') {
    const a = now(); const b2 = now();
    if (a === b2) now = null; // pinned constant -> use the monotonic default
  }
  if (typeof now !== 'function') now = () => { clockMs += ROP6_FRAME_PERIOD_MS; return clockMs; };
  if (!boot?.chunks) playFail('boot.chunks required (rop6DecodeScript keeps the decompressed streams for the session)');
  if (!boot.chunks.get(1)) playFail('script chunk 1 (range table + boot blocks) missing');
  if (!tables?.sheets?.SET_01) playFail('parsed xlsx tables required (SOUND rows bind every played id)');
  if (!surface || !Number.isInteger(surface.width) || !Number.isInteger(surface.height) || surface.width <= 0 || surface.height <= 0) {
    playFail('live surface {width,height} required');
  }
  // [p6-AS] H-AX2: ops 220/223 resolve GetGoalType(idx) through the host's
  // SET_16 (byte@+4 @0x152bd0 — 0 is the block-id leg, nonzero the small-goal
  // leg per the native `cbnz`; null past the sheet edge, where the VM runs
  // the joined tail only).
  const goalTypeOf = (idx) => {
    const row = epiGoalRow(idx);
    if (row.refusal || !Number.isInteger(row.type)) return null;
    return row.type === 0 ? 0 : 1;
  };
  // [p6-AS step 5] H-BE2: op199/AddChallengeCnt reads the id's medal
  // thresholds row-live from the staged CHALLENGE sheet (SET_19, 99 x 24B;
  // s16 +8/+0xc/+0x10 = t0/t1/t2 — the voda row GetChallengeCount @0x1922c0
  // reads via GameUtilXls, enum row {set 19, field 0x48} tables.js:88).
  // -1 = no threshold at that grade; null past the sheet edge (counter-only).
  const challengeTiers = (id) => {
    const s19 = tables?.sheets?.SET_19;
    if (!s19 || !Number.isInteger(id) || id < 0 || id >= s19.count) return null;
    const dv = new DataView(s19.rows.buffer, s19.rows.byteOffset + id * s19.stride, 24);
    return [dv.getInt16(8, true), dv.getInt16(12, true), dv.getInt16(16, true)];
  };
  // [p6-AS step 6] H-CB1/H-CC2/H-CD1: the host sheet adapters the save legs
  // read through (null without tables = synthetic sessions keep the joined
  // behavior). SET_18 rides whole ({count, rows} — setSwitchSummary guards
  // + raises maxEpi); extraCounts = per-kind GetXlsCount(kind+20) =
  // SET_20/21/22 counts (GetAllExtraCount @0x150ac4); goalXls17 = the SET_17
  // link adapter (s16 row+2 = the goal row idx, stride 8 — lsl#3 @0x1529b0).
  const s18 = tables?.sheets?.SET_18 ?? null;
  const summarySet18 = s18 ? { count: s18.count, rows: s18.rows } : null;
  const extraCounts = [tables?.sheets?.SET_20, tables?.sheets?.SET_21, tables?.sheets?.SET_22]
    .map((s) => (s && Number.isInteger(s.count) ? s.count : null));
  const s17 = tables?.sheets?.SET_17 ?? null;
  const goalXls17 = s17 ? {
    count: s17.count,
    linkAt: (r) => new DataView(s17.rows.buffer, s17.rows.byteOffset + r * s17.stride, s17.stride).getInt16(2, true),
  } : null;
  // [p6-AS step 7] H-CH2: the merge recipe sheets (SET_11 282x28 item rows
  // for the s8 +0x10 mergeable leg @0x14db88/@0x14dba4 + SET_12 78x16
  // recipes for the scan @0x14dbc4/@0x14dc86-8a). Null without tables =
  // merges refuse by name (a synthetic session has no recipes).
  const s11 = tables?.sheets?.SET_11 ?? null;
  const s12 = tables?.sheets?.SET_12 ?? null;
  const mergeTables = (s11 && s12)
    ? {
      s11: { count: s11.count, stride: s11.stride, rows: s11.rows },
      s12: { count: s12.count, stride: s12.stride, rows: s12.rows },
    }
    : null;
  // [p6-AO round 10] op106's char leg reads s16 SET_14 row+0 (stride-12
  // rows @0x151af6-506); null without tables = the link skips (synthetic
  // sessions guard OOB anyway — the profile write still lands).
  const s14 = tables?.sheets?.SET_14 ?? null;
  const charLink = s14 ? { count: s14.count, stride: s14.stride, rows: s14.rows } : null;
  // [p6-HT] op194's IsAddablePassChar @0x1a15a8 reads SET_13: the count
  // (GetXlsCount(0xd) @0x1a15c6) and s16 row+8 at stride 16 (`ldr [xls,
  // #0x30]` + `add r4,r3,r4,lsl #4` + ldrsh #8 @0x1a15fe-@0x1a1604). Null
  // without tables = every op194 refuses closed (the slots stay fresh).
  const passCharTable = rop6BuildPassCharTable(tables);
  const session = createRoP6Session({ chunks: boot.chunks, rng, gs: boot.gameSwitch, patchPolicy, gameState: { goalTypeOf, challengeTiers, summarySet18, extraCounts, goalXls17, mergeTables, charLink, passCharTable, talentUi: talentUi !== null, patchPolicy } }); // [p6-TL] talentUi: the host runs the Talent form
  const sceneFx = rop6InitLoopFx(surface, audio, session.gameSwitch, patchPolicy);
  // [p6-AS step 8] the guest's GameUtilNetwork bound to the offline server
  // (net.js): every net-park emit carries its script task, and the pump in
  // tick() runs the exact exchange (URL + params -> server -> OnHttpSuccess
  // legs -> GameScript_NetCB) before releasing. persist = the T34/T42/T37/
  // T17/T14 Save legs' port shape (sync the srv snapshot, then write the
  // envelope). A carried `srv` installs at construction (createRoP6Net
  // reads gs.netServer — installRoP6Save restored it).
  const net = createRoP6Net({
    gs: boot.gameSwitch,
    tables,
    patchPolicy,
    // The T34/T42/T37/T17/T14/T15-16 Save legs persist through the loop's
    // own autosave (lock- and storage-respecting, like every Save call).
    // [P6-C01] each leg passes its native Save case (or, for T37's
    // Save(7)+Save(6)+Save(9) trio, its A-slot list) so the write stays A-only.
    persist: (save) => {
      if (Array.isArray(save)) autosave({ auto: false, via: 'net-leg', saveASlots: save });
      else autosave({ auto: false, via: 'net-leg', ...(Number.isInteger(save) ? { saveCase: save } : {}) });
    },
  });
  // [p6-AS step 8] the last ladder-row entry (startEpisode's {epiNum,
  // goalIdx}) — T34's c_ms_i (the cleared goal; the guest source is
  // unmapped NetData i64s, so the port convention fills it, -1 without).
  let lastStart = { epiNum: null, goalIdx: null };
  // [p6-AS step 8] this frame's owed script exchanges ({op, task, args}),
  // collected from netTask emits; the busy branch pumps them before the
  // motion verbs release any net-family park.
  let netDue = [];
  // [p6-AS step 8] an unreleased net pump's hold ({released:false, popup})
  // — the busy branch stops BY NAME on it (see below).
  let netParkHold = null;
  /** [p6-AS step 8] run this frame's owed script exchanges through the
   *  offline server (net.startScriptTask: the exchange + GameScript_NetCB,
   *  34 chaining 31 inside). An OWED popup (unanswered) short-circuits to
   *  unreleased (the host must choose first); empty netDue + no popup =
   *  released (nothing owed — the motion verb releases, as before).
   *  Returns {released, ran, popup?}. Never throws. */
  function pumpNetParks() {
    if (net.sd.popup) return { released: false, ran: 0, popup: net.sd.popup };
    if (!netDue.length) return { released: true, ran: 0 };
    const due = netDue;
    netDue = [];
    let released = true;
    for (const d of due) {
      const r = net.startScriptTask(d.op, { args: d.args });
      if (!r.released) released = false;
    }
    if (!released) return { released: false, ran: due.length, popup: net.sd.popup };
    return { released: true, ran: due.length };
  }
  const ctx2d = typeof boot.ctx2dOf === 'function' ? boot.ctx2dOf() : null;
  const measureBytes = measure ?? ((bytes, pos, len) => {
    if (!ctx2d || typeof ctx2d.measureText !== 'function') playFail('dialogue layout needs a measure callback or a 2d context');
    ctx2d.font = `${ROP6_PLAY_FONT.height}px ${ROP6_PLAY_FONT.family}`;
    const dec = typeof globalThis.TextDecoder === 'function' ? new globalThis.TextDecoder('utf-8') : null;
    return dec ? Math.floor(ctx2d.measureText(dec.decode(bytes.subarray(pos, pos + len))).width) : len * ROP6_PLAY_FONT.size;
  });

  let block = null;
  let frame = 0;
  let refusal = null;
  let status = 'idle'; // idle | running | cross | tap | seam | done | refused
  let lastEvents = [];
  let lastSave = null; // {saved, keys|refusal, block, frame, auto} from the last op114/explicit save
  let published = { print: null, choice: null, clear: ROP6_PLAY_CLEAR_COLOR };
  // [p6-W] THE STORY ROUTE STATE (the cross lanes, ROP6_PLAY_CROSS):
  // a ChangeMap (op72/73) owes ONE RunMapFirstScript @0x177a28 fire of the def
  // offset at the scene end (the port's ShowField moment). [p6-AJ] THE DEBT IS
  // NO LONGER A LOOP-SIDE COUNTER: it is the engine's own one-shot state byte
  // at IngameEvent+4 (Singleton<IngameEvent> @0x9537e4, armed by ChangeMap
  // @0x15f30c / ExitEvent @0x15f324, consumed-and-cleared by the per-frame
  // Proc @0x1650e4/@0x165102 — vm.js models the whole lane). The loop consumes
  // it exactly where Proc would, at the scene end while the stored state is 1
  // (IngameMain::Run @0x1761de; every scripted fire restores 1 @0x177984):
  // arm 1 -> the field re-show / map-first fire (state 6 -> LoadIngameState
  // @0x177638 -> Map::ShowField); arms 2/3/4 (exit-event legs) -> transition
  // lanes that NEVER re-show the field, so the owed fire is VOID — the hub
  // plays once where the engine plays it once, and two ChangeMaps in one scene
  // COALESCE into one show (it is a byte, not a counter). crossLog is the
  // ordered story path; chases bounds the budget.
  let chases = 0;
  let crosses = 0;
  const crossLog = [];
  // [p6-RB] PH-01: consecutive chases with no player verb between them — the
  // tripwire's count (`chases` keeps its per-scene meaning for the verifier).
  let unattended = 0;
  // [p6-RB] PH-01: the live host's cross-path cap (opt-in opts.crossLogCap;
  // 0 = unbounded, the verifier/test default — drainCrosses indexes the full
  // path). Kept: the newest cap..2cap entries; crossDropped counts the rest.
  const rbCrossCap = Number.isInteger(opts.crossLogCap) && opts.crossLogCap > 0 ? opts.crossLogCap : 0;
  let crossDropped = 0;
  // [p6-RB] PH-14: the BLOCK-START snapshot (lifecycleSave), the save sequence
  // that says whether it is newer than the last landed save, and the save-key
  // value this loop last saw/wrote (a save another writer landed is never
  // overwritten).
  let rbStartSnap = null; // { env, dName, block, frame, seq }
  let rbSeq = 0;
  let rbSavedSeq = 0;
  let rbKnownSave; // undefined until the first snapshot reads the stored value
  let rbSnapTail = { raw: undefined, epi: undefined, tail: null }; // [p6-INT3] RB x RS: the stored Map leg of rbKnownSave, parsed once per (change, episode) (rbSnapMapLeg)
  let rbSnapPrior = { raw: undefined, env: null }; // [P6-C09] rbKnownSave normalised to v2 once per change (rbPriorEnv)
  // [p6-AC] THE VERDICT MODELS (the 5754afe committed API, driven by the REAL
  // touch stream) + the FIELD lanes (loadField/fieldTap/mapFirstScript through
  // the session; R §4 hunk (2) wired here, R §4 hunk (1)'s verbs in vm.js).
  // The engine keeps ONE live owner per kind (MiniGame_QTE singleton
  // @0x1a9b34 gate; the talent form; one minigame at a time) — so one model.
  const verdicts = { qte: null, talent: null, minigame: null };
  // [p6-SF2] XS-G8: the ExtraPop challenge-toast queue, port side
  // (ShowChallPop @0x1a1bad -> ExtraPopManager::AddExtraPop @0x1e1a04:
  // an uncapped deque of {kind 1, id, ...} the draw leg shows
  // non-blocking). pops = exact tier hits for the host toast; posts =
  // the task-0x29 server markers, dead offline (BE §0), refused by name.
  // Drained per frame by the host (challengeQueue); never a wait.
  let challengePending = { pops: [], posts: [] };
  // cflInput parity (R §1 INPUT): slot23 +0x5c is the PRESS EVENT (consumed by
  // rush/tab/timing — one press per tap, one frame @0x1a3d1e/@0x1a3cd8/@0x1a7876);
  // slot22 +0x58 is the HELD/last point (release's per-frame hold @0x1a3bba);
  // slot24 +0x60 is the LIFT event (slide's commit @0x1aa01e-@0x1aa022).
  let held = null; // {x,y} while a finger is down (release-fill frames feed the point)
  // [p6-AUA] MF1: PrintTalk's line voice [PrintTalk+0x24] (PrintTextStart stores the op64 voice operand there,
  // `str.w r8,[r5,#0x24]` @T 0x1b4f34, unless the skip gate @T 0x1b4f2a-0x1b4f2e holds; StopVoice clears it to -1
  // @T 0x1b1c1a-0x1b1c1e). The play loop is the PrintTalk owner: the print dispatch below stores it, advanceText
  // consumes it (ProcPrint @T 0x1b1d74-0x1b1d88 -> StopVoice @T 0x1b1c00).
  let lineVoice = -1;
  // [p6-AUA] O-11: the live minigame's terminal scp pair (game, win, lose) for the state sounds — the win/lose
  // verdict IS the device's success/fail __ChangeState (dial bl @T 0x1faf06/0x1faf40, pass bl @T 0x1fcd28/0x1fcd6c,
  // lockpick success bl @T 0x1f6b7a, keypad bl @T 0x1ff0de/0x1ff12e, roll/scratch/jigsaw success bl
  // @T 0x1fe11e/0x1f9762/0x1f54a0); stored at mount (k:'minigame' dispatch), consumed at the terminal harvest.
  // `quiet` (M2): set by a cancel that changed the machine while no judgment state (mode 1/2) was entered —
  // the device plays no success/fail on cancel (dial leg 4 @T 0x1fae80) — and cleared by a later judgment
  // transition into mode 1/2 (keypad/pass re-ENTER re-judges with no input gate) or by a refused release
  // (AUA4 hardening); ticks never clear it
  // (no shipped tick leg enters 1/2 — keypad/dial/pass ticks only leave them toward the outro).
  let mgEnd = null;
  // [p6-AUA] M2: the machine's ChangeState mirror — a direct state.mode on keypad/pass, the read() mirror
  // on dial/lockpick (closure-private there), undefined on the modeless games (roll/scratch: sync verdicts,
  // no mid-judgment states). Read-only (the MG snapshot already calls read() every frame).
  const mgModeOf = (st) => {
    if (!st) return undefined;
    if (typeof st.mode === 'number') return st.mode;
    if (typeof st.read === 'function') {
      try {
        const r = st.read();
        if (r && typeof r.mode === 'number') return r.mode;
      } catch { /* a read refusal leaves the mode unknown (modeless treatment) */ }
    }
    return undefined;
  };
  let lastMap = null; // the map id the last k:'map' ChangeMap armed (Map+8 @0x15f318)
  let lastExitArm = 0; // [p6-AJ] the [IE+4] byte the last consume saw
  const shownMaps = new Set(); // maps whose record the session has (loadField applied)
  // ---- [p6-AO] AG handoff APPLIED: the quick-time circle's REAL radius ----
  // Per-kind, from the element ctors' OWN constants (round 6's
  // "radius refused" is retired where the bytes name it):
  //   rush   — QTEElementRush::C1 `LoadImgSet(…,28,…)` @0x1a468e-@0x1a4690
  //            (r1=#0x1c), frame 0 via `movs r1,#0; blx [vtbl,#0x28]`
  //            @0x1a469c-@0x1a46a0; REC u16@+6 -> +0x74 @0x1a46b0-@0x1a46b2;
  //            collision r = +0x74>>1 @0x1a3d24-@0x1a3d2c (dist^2 <= r^2
  //            @0x1a3276-@0x1a328c __CollisionCheck).
  //   release— QTEElementRelease::C1 `movs r1,#0x1b` @0x1a450e (= set 27)
  //            + `bl LoadImgSet` @0x1a4510, getter frame 0 @0x1a451c-@0x1a4520,
  //            +0x74 @0x1a4530-@0x1a4532, r = +0x74>>1 @0x1a3c24-@0x1a3c2c.
  //   tab    — `movs r2,#0x4b` @0x1a3ce4: the 75-pixel circle is a BAKED
  //            CONSTANT in QTEElementTab's collision call (no image read).
  // timing/slide carry no circle call (marker/drag lanes) — radius stays 0.
  // [p6-AS] the heights ride the LIVE staged bytes via boot.assets.loadImage,
  // fetched LAZILY at the element-construction moment (buildQteModel — the
  // port's Play_Rush @0x1a9de8 / Play_Release @0x1a9e60 arm, whose C1 runs the
  // LoadImgSet above). The salvage fetched both sets at LOOP CONSTRUCTION,
  // which over-read the transport on scenes with no rush/release verdict at
  // all (a tab QTE constructs zero images — the P6-U first stretch reads ZERO
  // staged files, and must keep reading zero). The model reads geom.radius
  // per inside() call, so the value lands the moment the promise resolves —
  // a press before that behaves as round 6 did, never a crash.
  // `await loop.qteWidgets` after parking on the kind, for tests.
  const QTE_WIDGET_IMG = Object.freeze({ rush: { set: 28, frame: 0 }, release: { set: 27, frame: 0 } });
  const QTE_BAKED_RADIUS = Object.freeze({ tab: 0x4b }); // @0x1a3ce4
  const qteRadiusByKind = { tab: QTE_BAKED_RADIUS.tab };
  const qteWidgetLoads = new Map(); // kind -> Promise (started at most once)
  function ensureQteWidget(kind) {
    // The LoadImgSet moment for kind (rush/release only — tab is baked, the
    // rest carry no circle). Starts the transport read once; the live getter
    // on the model's geom picks the height-half up when it lands.
    const img = QTE_WIDGET_IMG[kind];
    if (!img || qteWidgetLoads.has(kind)) return qteWidgetLoads.get(kind) ?? null;
    if (typeof boot?.assets?.loadImage !== 'function') return null;
    const p = boot.assets.loadImage(img.set, img.frame).then((got) => {
      // +0x74>>1 @0x1a3d2c (rush) / @0x1a3c2c (release) — HEIGHT half, not width.
      qteRadiusByKind[kind] = got.h >> 1;
      return qteRadiusByKind[kind];
    }).catch(() => false);
    qteWidgetLoads.set(kind, p);
    return p;
  }
  // ---- [p6-AO] AH handoff APPLIED: the field view (ring per draw) ----
  let fieldView = null; // createRoP6FieldView over the SAME record bytes
  let lastSwap = null; // [p6-AO] {fieldNo, band} of the last ShowField-moment record application
  // ---- [p6-AO] AM handoff APPLIED: the talk portrait ----
  let costumeCatalog = opts.costumeCatalog || null; // parseRoP6CostumeCatalog (render/rop6/costume.js)

  /** Chase an engine fire lane to its target block. `via` names the lane
   *  ('select-answer' | 'select-timeout' | 'show-field'); a missing target is
   *  the engine's own silent miss (FireScript -> SearchScriptNo fail), which the
   *  port records and lets drain. Never throws. */
  function chaseCross(target, via) {
    timerOnFire(); // [p6-CT] Event::RunEventScript pauses the game timers @0x1c8fa8; the fire ends IngameMain state 0 (SetIngameState(1) @0x1c8f74)
    chases += 1;
    unattended += 1; // [p6-RB] PH-01: a player verb resets this, nothing else but a scene start
    firedFrame = true; // a fire THIS frame outranks the pre-chase status snapshot
    block = target;
    refusal = null;
    status = 'running';
    crosses += 1;
    crossLog.push(`${via}:${target}`);
    if (rbCrossCap && crossLog.length > 2 * rbCrossCap) { crossDropped += crossLog.length - rbCrossCap; crossLog.splice(0, crossLog.length - rbCrossCap); } // [p6-RB] PH-01: the live host keeps the newest cap..2cap
    rbSnapBlockStart(); // [p6-RB] PH-14: the fired block's START state (no op of it has run yet)
    session.fireBlock(target);
    return { status: 'cross', via, block: target, frame };
  }
  let firedFrame = false;
  // [P6-C03] the confirmed select's close (ChangeAnsMot confirm leg -> rows' state-2 motions -> SetCloseMot
  // -> _sgTalkBack state 2 -> SelectAns): { row, start (the op100 record's identity), verbFrame, closeMotAt,
  // fireAt } while it runs; lastSelectClose = the last close's outcome (fired / timeout / closed / superseded).
  let selectClose = null;
  let lastSelectClose = null;

  // ---- [p6-CT] THE EVENT TIMER (src/game/rop6/timer.js; CT1-timers.md) ----
  // One EventTimer per loop (the device builds it with IngameEvent on every
  // in-game entry: ctor @0x1b3814 -> InitTimer(-1) @0x1b38e2). Its clock is
  // the loop's own tick counter `frame` (one tick = one 33 ms guest frame).
  // PAUSE legs: every fire (chaseCross above = Event::RunEventScript ->
  // PauseAllGameTimer(1) @0x1c8fa8; op211's fire @0x19b164 rides the same
  // call) and every HUD close (SetIngameCloseMot -> PauseAllTimer(1)
  // @0x1af398, openIngameMenu below). RESUME legs: the HUD's first draw
  // after it is (re)built (IngameGame::_cusBefore__OnDraw @0x1af750, latch
  // +0x100 armed by OnConstruct @0x1af268 -> PauseAllGameTimer(0) @0x1af7a2
  // unless a Tutorial lives @0x1af75e-@0x1af764) — the HOST calls
  // timerHudDraw() where it draws the field HUD — and the QTE/minigame ops
  // (PauseAllGameTimer(0) in ops 135-139 and 225-233: 13 sites, all `movs
  // r1,#0`). CHECK: the previous frame's IngameMain::Draw pass
  // (DrawTimer(1,false) @0x1c7916, DrawTimer(2,true) @0x1c7920) and the
  // select form's DrawTimer(0,1) (@0x1b5e12/@0x1b5e2e) run at the top of the
  // next tick, before its Run.
  const timer = createRoP6EventTimer({ patchPolicy });
  let timerHud = false; // IngameMain state 0 with the IngameGame form built (timerHudDraw ran since the last fire/close)
  let timerHudLatch = false; // [IngameGame+0x100] (OnConstruct @0x1af268; cleared @0x1af7a6)
  let timerTutorialLatch = false; // [IngameGame+0x101] (OnConstruct @0x1af264; cleared @0x1af784)
  let timerFired = null; // the last expiry { idx, script, frame, via }
  let timerTutorial = null; // the last TutorialRun(0x16) the port has no lane for (named)
  const TIMER_RESUME_OPS = new Set([135, 136, 137, 138, 139, 225, 226, 227, 228, 229, 230, 231, 232, 233]);
  function timerOnFire() { timer.pauseGame(true, frame); timerHud = false; }
  function timerOn(idx) {
    // IsTimerOnState @0x1b3540: slot 0 = armed (its only drawer is the select
    // form while the rows show); slots 1/2 = state 0 OR QTE::IsActivated OR a
    // live MiniGame_* (IsMiniGameActive @0x1b34fc).
    if (idx === ROP6_TIMER_SLOT.select) return !!session.vmChoiceState().open && !(selectClose !== null && frame >= selectClose.closeMotAt);
    return (timerHud && status === 'done') || !!verdicts.qte || !!verdicts.minigame;
  }
  function timerEvent(e) {
    const v = roP6TimerVerbOf(e) || roP6SelectTimerVerbOf(e);
    if (v && v.verb === 'start') timer.start(v.idx, v.sec, v.script, v.show, frame);
    else if (v && v.verb === 'init') timer.init(v.idx);
    else if ((e.k === 'qte' || e.k === 'minigame') && TIMER_RESUME_OPS.has(e.op)) timer.pauseGame(false, frame);
    else if (e.k === 'fire-script') timer.pauseGame(true, frame); // op211 -> RunEventScript(10,1) @0x19b164 -> @0x1c8fa8
  }
  function timerExpire({ idx, script }, now) {
    timerFired = { idx, script, frame: now, via: null };
    if (idx === ROP6_TIMER_SLOT.select) {
      const t = session.timeoutChoice(); // SelectAns(-1) @0x1b5ce0: the default branch rides 'select-timeout' through the band lane
      timerFired.via = t === null ? 'select-timeout' : `select-refused:${t}`;
      // [P6-C03] SelectAns(-1) has no [+0x33] check (@0x1b5768-6e): an expiry before SetCloseMot wins over a
      // confirmed close; InitSelect closed the select, so the close in flight is over.
      if (selectClose) { lastSelectClose = { ...choiceClose(), end: t === null ? 'timeout' : `timeout-refused:${t}`, frame }; selectClose = null; }
    } else {
      if (verdicts.qte) { session.forceExitVerdict('qte'); verdicts.qte = null; verdicts.qteSpec = null; } // ExitForced @0x1b5dcc
      if (verdicts.minigame) { session.forceExitVerdict('minigame'); verdicts.minigame = null; } // CloseMiniGame @0x1b5dc6
      if (script + 1 !== 0) { chaseCross(script, `timer:${idx}`); timerFired.via = 'raw'; } // RunEventScript(script,1) @0x1b5d94 — RAW (no band add @0x1c8f68)
    }
    timer.init(idx); // InitTimer(i) @0x1b5ce8
  }
  function timerPass(now) {
    // [P6-C03] slot 0's ONLY drawer is the select form's _cusTimer (DrawTimer(0,1) @0x1b5e12/@0x1b5e2e — xref
    // DrawTimer = 4 callers, IngameMain::Draw draws slots 1/2 only @0x1c7916/@0x1c7920). SetCloseMot hides it
    // (Show(0) @0x1b3fb8-c0) in the UI pass at the top of tick closeMotAt, before that frame's Draw — from then
    // on no expiry can fire (a hidden element is not drawn, DrawContainerImpl bit15 @0x2434b2-b8).
    const selTimerHidden = selectClose !== null && frame >= selectClose.closeMotAt;
    for (const [idx, draw] of [[1, false], [2, true], [0, true]]) {
      if (idx === ROP6_TIMER_SLOT.select && selTimerHidden) continue;
      if (idx === ROP6_TIMER_SLOT.select && session.vmChoiceState().open) timer.pause(idx, false, now); // DrawSelectAns @0x1b3cdc-@0x1b3ce4 (rows drawn -> PauseTimer(0,0))
      const r = timer.step(idx, now, { on: timerOn(idx), draw });
      if (r.expired) timerExpire(r.expired, now);
    }
  }
  /** [p6-CT] IngameGame::_cusBefore__OnDraw @0x1af750 — the HOST calls this on
   *  every frame it draws the field HUD. Only the loop's frontier ('done') has
   *  a HUD (state 0 builds it: LoadIngameState(0) -> MakeIngameForm
   *  @0x1c8d4e); anything else is refused by name, never a throw. */
  function timerHudDraw() {
    if (status !== 'done') return { drawn: false, refusal: `rop6-timer-hud-not-field:${status}` };
    if (!timerHud) { timerHud = true; timerHudLatch = true; timerTutorialLatch = true; } // OnConstruct @0x1af264/@0x1af268
    let tutorial = null;
    if (timerTutorialLatch && timer.isShow(ROP6_TIMER_SLOT.hud, true)) { // IsShowTimer(2) @0x1af772
      timerTutorialLatch = false; // @0x1af784
      tutorial = ROP6_TIMER_TUTORIAL; // TutorialRun(0x16) @0x1af77e / @0x1af6b0 -> Tutorial::Run(0x16,0,0,false) @0x1a56ec
      timerTutorial = rop6BuildTimerTutorial(tables, session.gameSwitch, tutorial, frame);
    }
    let resumed = false;
    if (timerHudLatch) { timer.pauseGame(false, frame); timerHudLatch = false; resumed = true; } // @0x1af7a2 / @0x1af7a6
    return { drawn: true, resumed, tutorial };
  }
  /** Mark a shown timer tutorial complete (`SetSwitchTutorial(switchId, 2)` @T 0x1a3604). */
  function completeTimerTutorial() {
    if (!timerTutorial) return { completed: false };
    const sw = session.gameSwitch;
    const written = sw && typeof sw.setSwitchTutorial === 'function'
      ? sw.setSwitchTutorial(timerTutorial.switchId, ROP6_TIMER_TUTORIAL_SPEC.doneState)
      : false;
    timerTutorial = { ...timerTutorial, shown: false, completed: true, state: ROP6_TIMER_TUTORIAL_SPEC.doneState };
    return { completed: true, switchId: timerTutorial.switchId, written };
  }
  /** [p6-CT] the three slots at `frame` (painters + the oracle). */
  function timerState() {
    const selTimerHidden = selectClose !== null && frame >= selectClose.closeMotAt;
    return {
      frame, hud: timerHud && status === 'done', fired: timerFired, tutorial: timerTutorial,
      slots: [0, 1, 2].map((i) => {
        const v = timer.view(i, frame, { on: timerOn(i) });
        if (v && i === ROP6_TIMER_SLOT.select && selTimerHidden) return { ...v, show: false, on: false };
        return v;
      }),
    };
  }
  /** [p6-CT] EventTimer::LoadTimerData @0x1b3a90 over the position blob's
   *  `timer` carry (positionBytes). The continue lane (IngameMain ctor ->
   *  InitTimer(-1) @0x1b38e2, then GameUtilSave::Load -> LoadDData @0x1f0378)
   *  and loadManual: every armed slot restarts PAUSED with its whole seconds
   *  (StartTimer @0x1b3bc4) and the HUD's first draw resumes it; null/absent
   *  = every slot clear; a malformed carry refuses by name (slots clear). */
  function loadTimerCarry(payload) {
    timerHud = false;
    return timer.loadData(payload ?? null, frame);
  }

  // ---- [p6-AC] verdict models (R §4 hunk (2): build from the emitted park
  // events, drive with the REAL touch stream, release with the §1 verbs) ----
  /** The press/hold/lift event a single model.tick() sees THIS frame
   *  (cflInput parity above). null = an idle frame — the release-fill leg
   *  drains the fraction (vmls @0x1a3bc6) and timing just oscillates. */
  function frameTouch(input) {
    if (input) {
      // [p6-QX] a touch event is a cflInputSingleTouchParser EDGE between frames (TDown @0x27b590 / TMove @0x27b5e0 /
      // TUp @0x27b5b4): the model queues it for its NEXT frame and never runs a frame for it (QX1 §2). `held` moves
      // in qteTouch, whether or not a quick-time is live. An unknown phase is nothing (no frame).
      if (input.phase === 'press') return { press: true, x: input.x, y: input.y };
      if (input.phase === 'moved') return { move: true, x: input.x, y: input.y };
      if (input.phase === 'release') return { lift: true, x: input.x, y: input.y };
      return null;
    }
    return held ? { x: held.x, y: held.y } : null; // [p6-QX] the frame: IsTouchPressed @0x27b824 polled once per guest tick
  }
  function buildQteModel(e) {
    // [p6-AJ] AB §6 hunk (2): op138 Play_Slide's node string arrives resolved on
    // the park event (vm keyTextOf); without it the committed model keeps its
    // named nodesWhy refusal — the slide never wins on a guessed chain.
    const spec = roP6QteSpec(e.op, e.bytes, { keyText: e.keyText });
    if (!spec) return null; // unknown op — the vm would not have parked on it
    if (spec.kind === 'tabRushNode') { // op140: append to the LIVE TabRush
      if (verdicts.qte && verdicts.qte.kind() === 'tabRush') verdicts.qte.addNode(spec);
      return null; // @0x1a9b0c guard: with no TabRush live the engine no-ops
    }
    // Play_* — the fresh singleton (Play_* news one; the previous is gone with
    // its verdict — the release below nulls the slot on every resolve).
    // Geometry: the port-centre default the committed model itself documents
    // (widget % anchors refused @0x1a7b78); a host may supply the refused
    // numbers (timing normalization, fill rate) through opts.qteGeomFor(spec).
    // The port-centre anchor: the engine places the widget at the VIEWBOX
    // halves (GetViewBoxHW @0x19fa84 / HHEv @0x19faac — the same pair the
    // heartbeat lane uses @0x15a73e); the exact per-percentage anchors are
    // REFUSED (@0x1a7b78), so the live surface centre is the geometry, never
    // a fixed pixel.
    const geom = { cx: surface.width / 2, cy: surface.height / 2, ...(typeof qteGeomFor === 'function' ? (qteGeomFor(spec) || {}) : {}) };
    // [p6-AO] AG hunk applied ([p6-AS] lazy): when the host did not pin the
    // radius, the loop resolves it per kind from the bytes above — a LIVE
    // getter so the async widget read lands into the ALREADY-LIVE model (the
    // model reads geom.radius inside every inside() call). The read STARTS
    // here, at the element-construction moment (the Play_* arm), never at
    // loop construction — a tab verdict reads nothing at all.
    ensureQteWidget(spec.kind);
    if (geom.radius === undefined && (QTE_WIDGET_IMG[spec.kind] || QTE_BAKED_RADIUS[spec.kind])) {
      // [p6-QX2 MF1] undefined until the staged read lands (was `?? 0`): a 0 radius/rate is undrawable and
      // unhittable, and the device never runs a frame of the element with one — LoadImgSet @0x1f44bc runs
      // synchronously (bl LoadImgSet @0x1f8af4/@0x1f8974) inside Rush C1 @0x1f8a6c / Release C1 @0x1f88e8, before APPEAR is entered @0x1ffcae.
      // The model freezes on the unresolved widget (createTimerFamilyModel) instead of timing out the
      // cold first rush/release of a session while containers/image02.png is still in flight.
      Object.defineProperty(geom, 'radius', {
        enumerable: true,
        configurable: true,
        get: () => qteRadiusByKind[spec.kind],
      });
    }
    // [p6-AS step 5] H-BA1 (AV7-confirmed well-formed, adapted to the
    // committed spec+geom shape): the geometry the model resolves
    // scale/rate/window from. surfaceW/surfaceH ride the live surface
    // (the engine reads the letterboxed 5:3 frame; equal on 5:3 incl. the
    // port 1280x768 — AV7 D3, no shipped impact; the model needs BOTH —
    // roP6QteFrameWidth nulls unless both dims resolve, so surfaceW alone
    // would leave the stage inert). widgetH is a LIVE getter mirroring
    // the effective radius (2 * radius: rush/release 2*144 when the
    // widget lands, tab 2*75 = 150 by fiat per BA §7, timing/slide 0 —
    // no circle lane) — a live NUMBER getter like radius itself, not the
    // hunk's { value } object (the committed model takes typeof number
    // only — roP6QteFillRate nulls otherwise). No new reads: everything
    // rides values the loop already holds (a host qteGeomFor override
    // still wins).
    if (geom.surfaceW === undefined) geom.surfaceW = surface.width;
    if (geom.surfaceH === undefined) geom.surfaceH = surface.height;
    if (geom.widgetH === undefined) {
      // [p6-QX2 MF1] undefined until the radius lands (was `2 * (radius ?? 0)`): keeps roP6QteFillRate null
      // (not 0) while the widget is in flight, so the element freezes instead of running APPEAR/CURRENT.
      Object.defineProperty(geom, 'widgetH', {
        enumerable: true,
        configurable: true,
        get: () => (Number.isFinite(geom.radius) ? 2 * geom.radius : undefined),
      });
    }
    if (geom.patchPolicy === undefined) geom.patchPolicy = patchPolicy;
    const model = createRoP6QteModel(spec, geom);
    verdicts.qte = model;
    verdicts.qteSpec = spec;
    return model;
  }
  /** Advance + harvest: when a model reports a verdict/done, call the §1 verb
   *  with its script id; the verb emits verdict-fire, the NEXT tick chases it
   *  through the band lane (one mechanism for every cross). */
  function advanceVerdictModels(input) {
    const out = [];
    if (verdicts.qte) {
      const m = verdicts.qte;
      const t = frameTouch(input);
      if (!input || t) m.tick(t); // [p6-QX] null input = the guest tick's frame; an event = a queued edge (no frame)
      const v = m.verdict();
      if (v === 1 || v === 2) {
        const scp = (v === 1 ? verdicts.qteSpec.win : verdicts.qteSpec.lose) | 0;
        const r = session.resolveQte(v, scp);
        out.push({ kind: 'qte', verdict: v, scp, refusal: r.refusal ?? null });
        // destroy-after-run @0x1a9bd8. [p6-QX] supersedes [p6-QT]'s `held = null` here: `held` is now the real finger
        // (every lift reaches qteTouch), and the parser's pressed bit outlives any element on the device — a finger
        // still down when one quick-time ends is still pressed for the next one.
        if (!r.refusal) { verdicts.qte = null; verdicts.qteSpec = null; }
      }
    }
    if (verdicts.minigame && verdicts.minigame.state.done) {
      const scp = verdicts.minigame.state.verdictScp;
      // [p6-AUA] O-11: the terminal state sounds (the earned verdict selects the __ChangeState leg: dial
      // minigame_diallock_success/fail (bl @T 0x1faf06/0x1faf40), pass minigame_passdecoder_success/fail
      // (bl @T 0x1fcd28/0x1fcd6c), lockpick minigame_lockpick_success (bl @T 0x1f6b7a), keypad
      // minigame_keypad_success/fail (bl @T 0x1ff0de/0x1ff12e); rollNumber/scratch/jigsaw play their
      // success only (bl @T 0x1fe11e/0x1f9762/0x1f54a0 — no _fail string exists in the binary for any
      // of the three). A cancel-quieted terminal (mgEnd.quiet, M2) plays nothing — the router's linked
      // *_close_btn was the cancel's only sound; the scp below still fires (verdict, not audio).
      if (mgEnd && mgEnd.game && Number.isInteger(scp)) {
        const endName = mgEnd.game === 'dialLock'
          ? (scp === mgEnd.win ? 'minigame_diallock_success' : scp === mgEnd.lose ? 'minigame_diallock_fail' : null)
          : mgEnd.game === 'passDecode'
            ? (scp === mgEnd.win ? 'minigame_passdecoder_success' : scp === mgEnd.lose ? 'minigame_passdecoder_fail' : null)
            : mgEnd.game === 'keypad'
              ? (scp === mgEnd.win ? 'minigame_keypad_success' : scp === mgEnd.lose ? 'minigame_keypad_fail' : null)
              : mgEnd.game === 'lockpick' && scp === mgEnd.win ? 'minigame_lockpick_success'
                : mgEnd.game === 'rollNumber' && scp === mgEnd.win ? 'minigame_rolllock_success'
                  : mgEnd.game === 'scratch' && scp === mgEnd.win ? 'minigame_scratch_success'
                    : mgEnd.game === 'jigsaw' && scp === mgEnd.win ? 'minigame_jigsaw_success' : null;
        if (endName && !mgEnd.quiet) { try { audio?.playUISound?.(endName); } catch { /* best-effort */ } }
      }
      const r = session.resolveMinigame(scp);
      out.push({ kind: 'minigame', scp, refusal: r.refusal ?? null });
      if (!r.refusal) { verdicts.minigame = null; mgEnd = null; } // the panel ran OnDraw and closed
      else if (mgEnd) { mgEnd.quiet = false; } // [p6-AUA] AUA4 hardening: a refused release must not leave a cancel-quiet set past the terminal
    }
    return out;
  }
  /** THE PLAYER'S QTE TOUCH (one PRESS per tap; the held point per frame for
   *  the release game; {phase:'release'} = the lift the slide commits on). */
  function qteTouch(phase, x, y) {
    // [p6-QX] THE FINGER IS THE PARSER STATE, quick-time or not (QX1 §2): a down sets the pressed bit at its point
    // (cflInputEventTDown::UpdateMask @0x27b590 `orr #0x42`), a move moves it (TMove @0x27b5e0), a lift clears it
    // (TUp @0x27b5b4 `bic #2`) — so `held` is the real finger, which the frame pump hands the model once per guest
    // tick (IsTouchPressed @0x27b824, polled by QTEElementRelease::__UpdateProc_Current @0x1f800e-@0x1f801e), never
    // a replayed gesture. This also retires the stale-hold defect (TQ1 H-TQ1 / TX1 F6): every lift clears it.
    if (phase === 'press') held = { x, y };
    else if (phase === 'moved') { if (held) held = { x, y }; }
    else if (phase === 'release') held = null;
    if (!verdicts.qte) return { status: 'no-qte' }; // nothing armed (Update @0x1a9bc2 returns 1 — byte-faithful no-op)
    const resolved = advanceVerdictModels({ phase, x, y });
    return { status: 'fed', verdicts: resolved };
  }
  /** THE PLAYER'S TALENT PRESS (0 = TRUE/정답, 1 = LIE/거짓 — the four
   *  _sgYesBut/_sgNoBut thunks @0x15b438-@0x15b45c route to
   *  SelectTrueLieBut(a) @0x15b394; the fire is QuitSelectState @0x15bc9c:
   *  GetSelectScpNum(answer) @0x15a5f8 -> RunEventScript @0x15bcc0).
   *  [p6-AS step 5] H-BB3: the press fires MODELESSLY (BB §2: press ->
   *  sprite-end -> SendPingPong(0x31) -> NetCB(0x31) -> QuitSelectState ->
   *  triple[answer]) — it answers no park (the script parks are 'talk'
   *  motion now). Presses BEFORE the panel opens (shadow <= 4, no op145
   *  yet) are IGNORED (the timer-panel bit15 gate @0x15b39e-@0x15b3a0);
   *  a fire moves the shadow to 5 (SetState(5) @0x15bcc6). The model's
   *  once-guard is per-question: every op145 re-arms it (routeTalentEvent).
   */
  function talentPress(which) {
    // [p6-TL] with the form clock the press is SelectTrueLieBut @0x1ac1f8:
    // accepted only while the timer panel shows (after the pair's 9-tick
    // intro), then the pair's outro -> QuitSelectState fires the leg on a
    // later tick (applyTalentUiFire) — never an instant fire.
    if (talentUi) {
      const r = talentUi.press(which);
      return { status: r.status, which, why: r.why ?? null, shadow: talentUi.state().state };
    }
    const m = verdicts.talent;
    if (!m) return { status: 'no-talent' };
    if (talentShadow <= 4) return { status: 'ignored', which, shadow: talentShadow }; // panel closed — the press never reaches SelectTrueLieBut (@0x15b39e gate)
    if (m.state.resolved) return { status: 'already-answered' };
    // [p6-AUA] O-11: the press reaches SelectTrueLieBut -> PlayUISoundFx talent_press_select_btn @T 0x1ac246
    // (row 168, id 456). No port tap surface yet — the verb sounds for the future surface.
    try { audio?.playUISound?.('talent_press_select_btn'); } catch { /* best-effort */ }
    // With the triple armed (op145 @0x15c78a-@0x15c79a) QuitSelectState runs
    // GetSelectScpNum(answer) @0x15a5f8; UNARMED it is the -1 sentinel leg —
    // NO script runs (@0x15bcb0 beq skips the fire) but the shadow still
    // advances to 5 (the SetState(5) tail @0x15bcc6 is unconditional).
    const scp = m.state.scripts ? m.answer(which, { armed: true }) : null;
    talentShadow = 5; // QuitSelectState @0x15bcc6 (BB §2; BB-sourced address)
    talentRetryHold = null; // [p6-AO round 10] shadow 5 releases the kind incl. any op151 park
    const r = session.resolveTalent(scp === null || scp === undefined ? -1 : scp);
    return { status: r.refusal ? 'refused' : 'answered', which, scp: scp === null || scp === undefined ? -1 : scp, shadow: talentShadow, refusal: r.refusal ?? null };
  }
  /** [p6-AO round 10] THE PLAYER'S RETRY PRESS after a talent bad end: the
   *  port's QuitGameStart @0x15bc54. Fires ONLY behind an armed op151 hold
   *  (else `rop6-talent-retry-unarmed` — the device has no retry press with
   *  no form); reads the retry id from the talent model's [form+0x2ec]
   *  mirror, runs the session's guarded fire + SetState(5) + kind release
   *  (session.talentRetryFire), then the one-shot `str -1,[r4,#0x2ec]`
   *  @0x15bc78-7c (model.setRetry(-1)) and clears the loop hold. A -1 retry
   *  (armed-then-fired) still advances the shadow to 5 and releases, firing
   *  nothing — exactly the beq @0x15bc66-68 leg. The UI choreography
   *  between the press and QuitGameStart (_sgRestart motion ends ->
   *  SetState(2/3/4) @0x15be10/3a/5c -> the state-4 bpl leg @0x15b7ce -> the
   *  QuitGameStart tail @0x15b8ca) collapses into this one verb: the
   *  intermediate shadows (2/3/4) all hold the ProcessStart poll (<= 4),
   *  so only the fire + SetState(5) are script-visible. NEVER auto-called.
   */
  function talentRetry() {
    // [p6-TL] with the form clock the retry is AUTOMATIC (the restart card ->
    // QuitGameStart @0x1acab8 fires [form+0x2ec]); there is no player press.
    if (talentUi) return { status: 'refused', why: 'rop6-talent-retry-automatic (the restart card fires the retry by itself: ChangeGauge @0x1ac2cc -> EndTitleGaugeChange @0x1acbcc -> QuitGameStart @0x1acab8)' };
    const m = verdicts.talent;
    if (!m || !talentRetryHold) return { status: 'refused', why: 'rop6-talent-retry-unarmed (QuitGameStart @0x15bc54 runs only behind an armed op151 retry — no hold, no fire, no state change)' };
    const scp = m.state.retryScp;
    if (scp === null || scp === undefined) return { status: 'refused', why: 'rop6-talent-retry-unarmed (the [form+0x2ec] mirror was never armed — no fire, no state change)' };
    const r = session.talentRetryFire(scp | 0);
    if (r.refusal) return { status: 'refused', why: r.refusal };
    m.setRetry(-1); // the one-shot clear (str -1,[r4,#0x2ec] @0x15bc78-7c; idempotent on the -1 leg)
    talentShadow = 5; // SetState(5,-1) @0x15bc54-5e (mirrors the session's move)
    talentRetryHold = null;
    return { status: r.fired === null || r.fired === undefined ? 'released' : 'fired', scp: scp | 0, fired: r.fired ?? null, shadow: talentShadow };
  }
  /** THE PLAYER'S MINIGAME HANDS: route one action to the live machine
   *  (keypad digit/back/enter, roll(i,delta), dial rotate/nextDigit, scratch,
   *  lockpick setPins/check, cancel) and harvest a terminal state — the panel
   *  OnDraw leg then runs the pending slot (resolveMinigame). */
  function minigameInput(action, ...args) {
    const m = verdicts.minigame;
    if (!m) return { status: 'no-minigame' };
    const st = m.state;
    // `cancel` lives on the model's API (m_sgCancelBtn__OnAction thunks
    // @0x1a9694/@0x1a88fc — the lose-pending leg), the per-game hands on state.
    const fn = typeof action === 'function' ? action : (action === 'cancel' ? m.cancel : st[action]);
    if (typeof fn !== 'function') return { status: 'refused', why: `rop6-minigame-no-action:${String(action)} (${st.game})` };
    // [p6-AUA] M2: arm/clear the cancel quiet (see the mgEnd note). A cancel that changed a not-done machine
    // outside a judgment state quiets the terminal the cancel itself produces — including the ticked outros
    // (keypad/pass 11 ticks, dial 10), which complete on LATER 'tick' feeds, long after a call-scoped hold
    // would have restored; a no-op cancel (lockpick's non-action, an already-done machine) and a cancel
    // inside a judgment pause (the success/fail already sounded on entry) leave the terminal sounding.
    const quietWatch = typeof action === 'string' && mgEnd && (action === 'cancel' || mgEnd.quiet);
    const doneBefore = quietWatch ? st.done : false;
    const modeBefore = quietWatch ? mgModeOf(st) : undefined;
    const out = fn.call(action === 'cancel' ? m : st, ...args);
    if (quietWatch) {
      if (action === 'cancel') {
        const changed = st.done !== doneBefore || mgModeOf(st) !== modeBefore;
        mgEnd.quiet = changed && !doneBefore && modeBefore !== 1 && modeBefore !== 2;
      } else if (action !== 'tick') {
        const modeAfter = mgModeOf(st);
        if ((modeAfter === 1 || modeAfter === 2) && modeAfter !== modeBefore) mgEnd.quiet = false;
      }
    }
    // [p6-AUA] AUA4 MF1: the dial commit leg (wheels remain) plays minigame_diallock_dial_match — tail b.w
    // @T 0x1fb0fa <- blt @T 0x1fb02a <- commit (sb!=0, r1=1 @T 0x1fb158). enter() returns
    // {committed:true, matched:null} exactly on this leg (minigame.js:749); the final-wheel commit
    // (matched:true/false) sounds only via the success/fail harvest. Best-effort like the harvest.
    if (typeof action === 'string' && action === 'enter' && st.game === 'dialLock' && out && out.committed === true && out.matched === null) {
      try { audio?.playUISound?.('minigame_diallock_dial_match'); } catch { /* best-effort */ }
    }
    const resolved = advanceVerdictModels(null);
    // [p6-AUA] O-11: surface the model's own feed result (dial enter's {committed, ...}, ...) to the caller.
    // [AUA3 M3, narrowed AUA4: the dial roll/match ROTATION tails (b.w @T 0x1fb09a/0x1fb0be) stay refused
    // (R21): the match edge needs the frame-consumed [0x1d7] latch + per-move-event granularity, i.e. model state
    // this surface cannot carry. Handoff to the model lane (record AUA3-5).]
    return { status: 'input', resolved, out: out === undefined ? null : out };
  }
  /** Route the k:'talent'/'talk-lane'(op145) events to the model.
   *  [p6-AS step 5] H-BB3 (BB §1-2, own re-derivation): the machine
   *  (panel + triple + shadow +0x274) PERSISTS across op142/blocks/chapters
   *  (StartTalent @0x15cdb0 clears NO triple/state/retry — own dis
   *  @0x15cdb0-@0x15ce2c; only op145 overwrites the triple). op142 opens
   *  (heartbeat level = u16@12 via SetHeartBeat @0x15cde0, 5 stages
   *  @0x15cdd4); op145 stores the verdict triple (EventTalent::SetSelect
   *  @0x15c784 — it may arrive BEFORE op142: the pending store is kept for
   *  a FRESH process only) + shadow 7; op151 arms the retry (RestartTalent
   *  @0x15c568 -> [form+0x2ec] @0x15c5a0, own dis) + shadow 0; ops152/153/
   *  154 are the closer verbs (SuccessTalent @0x15c50c, SetTalentSetDead
   *  @0x15c668, SetTalentOnlyUIClose @0x15c62c) — they only move the shadow
   *  (0/17/15; the form is NEVER destroyed, the triple NEVER cleared) and
   *  their 'talk' parks self-release (motion, no press, no model drop).
   *  SHADOW (the Talent-form +0x274 mirror; the vm session keeps the same
   *  mirror — same transition table, both persist across blocks; the model's
   *  reserved field is the render lane's, never written here): fresh 0
   *  (OnConstruct->SetState(0)); op145->7; answer-fire->5; op151/152->0;
   *  op153->17; op154->15 (BB-sourced 15-or-16: either is > 4, and op154
   *  polls its own leg anyway). An op142 'talk' park releases iff the
   *  shadow > 4 (ProcessStart @0x15a68c, own full-body dis); the closers'
   *  parks self-release on deterministic UI-side SetState completions (only
   *  op142 is gated here — the step-5 "142/151/152" phrasing described the
   *  shared poll entry, not the release events). [p6-AS step 6] RETRACT:
   *  the `talent-show-rescue` (color-back -> QuitGameStart -> SetState(5);
   *  BB-refused) is DISPROVEN from the bytes (AO-play4 step 6: s0 starts NO
   *  sprite motion at all — SetStartPnl(true)'s true legs are all Show(1)
   *  @0x15a89c-8c4 — so no sprite-end can fire the @0x15bc92 rescue or the
   *  _sgStart SetState(19) legs @0x15be22-28) — a FRESH hold (shadow 0 at
   *  op142, model just created) stops BY NAME as talent-fresh-hold, like
   *  the STALE hold (shadow <= 4 with prior talent; talent-stale-hold).
   *  Fresh belt Q1 deadlocks ON DEVICE (device bug, BB §8); the port
   *  surfaces the stop, never spins.
   *  NOT modelled (out of hunk scope, reported): the op151 retry fire
   *  (QuitGameStart runs [form+0x2ec] @0x15bc54 — the port arms the retry
   *  but never fires it, so fail-path retries stall where the device
   *  restarts; the verifier's forced keys never fail, so no shipped walk
   *  needs it yet) and the op154 15-vs-16 bit. */
  let pendingTalentSelect = null;
  let talentShadow = 0; // the +0x274 mirror (fresh 0; see above)
  let talentMotionHold = null; // { op, block, shadow, fresh } — a fresh/stale-hold park the tick() busy branch must NOT motion-release (named stop instead; backstop — the session refuses first with the same mirror)
  // [p6-AO round 10] { block, retry } — an op151 park the busy branch must
  // NOT motion-release (QuitGameStart-only release via talentRetry(); the
  // session holds the same mirror — this is the loop-side backstop).
  let talentRetryHold = null;
  // [p6-AS step 3] H-AZ1/H-AZ2: the finger inputs the ui reads through
  // talentFinger() — the pair bit is live from every op145, the stage is the
  // known-7 window (SetState(7) @0x15c7cc) or null (unmodelled/closed).
  let talentPairBit = null;
  let talentStageKnown = null;
  /** [p6-AS step 3] H-AZ1/H-AZ2: the talent finger inputs — { talentStage,
   *  talentPair } (ints, null when unknown). The ui's finger() treats a
   *  non-integer stage as unstaged and a non-integer pair as either-pair. */
  function talentFinger() {
    if (talentUi) { const v = talentUi.state(); return { talentStage: v.alive ? v.state : null, talentPair: talentPairBit }; } // [p6-TL] the live +0x274
    return { talentStage: talentStageKnown, talentPair: talentPairBit };
  }
  function ensureTalentModel() {
    if (!verdicts.talent) verdicts.talent = createRoP6TalentModel({ beat: 0 });
    return verdicts.talent;
  }
  function routeTalentEvent(e) {
    const bytes = e.bytes;
    const u16at = (o) => (bytes && bytes.length > o + 1 ? bytes[o] | (bytes[o + 1] << 8) : 0);
    const u32at = (o) => (bytes && bytes.length > o + 3 ? ((bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24)) | 0) : 0);
    const op = e.op;
    if (op === 142) {
      // [p6-BB] H-BB3: StartTalent @0x15cdb0 clears NO triple/state/retry — the model
      // (panel + triple + shadow +0x274) PERSISTS across op142/blocks/chapters. Fresh
      // machine: shadow 0 (OnConstruct->SetState(0)); motion park releases
      // iff shadow > 4, else the named hold below ([p6-AS step 6]: the
      // `talent-show-rescue` is disproven — BB §8 + the header).
      const fresh = !verdicts.talent;
      const m = ensureTalentModel();
      m.state.beat = Math.min(4, Math.max(0, u16at(4) | 0)); // SetHeartBeat(a1) EVERY op142 (@0x15cde0; clamp = the model's ctor clamp — no render/ edit)
      if (pendingTalentSelect) { m.setSelect(pendingTalentSelect); pendingTalentSelect = null; }
      if (talentShadow > 4) { talentRetryHold = null; return { armed: true, shadow: talentShadow }; } // stale panel: ProcessStart releases (motion) — the kind incl. any op151 park
      // [p6-AS step 6] RETRACT of the step-5 `talent-show-rescue` assumption
      // (DISPROVEN from the bytes — see the header + AO-play4 step 6): fresh
      // AND stale holds stop BY NAME (the session refuses first with the same
      // mirror; this hold is the backstop if the mirrors ever drift — stop,
      // never spin).
      talentMotionHold = { op, block, shadow: talentShadow, fresh };
      return { armed: true, shadow: talentShadow, hold: fresh ? 'talent-fresh-hold' : 'talent-stale-hold' };
    }
    if (op === 145) { // arrives on the k:'talk-lane' emit (SetSelect parks 'talk' — motion)
      if (verdicts.talent) {
        verdicts.talent.setSelect(bytes); // +0x38/3c/40 @0x15c78a-9a + shadow 7 (@0x15c7cc)
        // a new question re-arms the answer: the model's once-guard is
        // per-question (native +0x275 has no clear — every press overwrites
        // and fires; the port allows exactly one fire per op145, documented).
        verdicts.talent.state.resolved = false;
        verdicts.talent.state.answer = null;
        verdicts.talent.state.resolvedScp = null;
      } else pendingTalentSelect = bytes;
      talentShadow = 7; // SetState(7) @0x15c7cc — unconditional (even the lookup-miss leg falls through to it)
      talentRetryHold = null; // [p6-AO round 10] shadow 7 releases the kind incl. any op151 park
      // [p6-AS step 3] H-AZ2/H-AZ1: the pair bit is live from THIS op (u16@+8
      // low byte, vm-resolved); the stage is KNOWN 7 from here until the
      // machine closes — the rest of the native 0..19 SetState machine
      // (@0x15b5c4) stays unmodelled (null) in the finger (the full shadow
      // above is the loop-internal mirror — the finger contract is unchanged).
      talentPairBit = Number.isInteger(e.talentPair) ? e.talentPair & 0xff : (bytes && bytes.length > 0 ? bytes[0] & 0xff : null);
      talentStageKnown = 7;
      return { selectArmed: true };
    }
    const m = ensureTalentModel();
    // [p6-AO round 10] op151 RestartTalent @0x15c568: [form+0x2ec] @0x15c5a0 +
    // SetState(0) @0x15c5aa (+ the +5!=0 guard @0x15c56e-70, unmodelled — no
    // shipped walk spends stages). The park holds for the player's retry
    // press (talentRetry mirrors QuitGameStart @0x15bc54); it NEVER
    // self-releases (trap #4).
    if (op === 151) {
      m.setRetry(u32at(0));
      talentShadow = 0;
      talentRetryHold = { block, retry: u32at(0) };
      // [p6-AUA] O-11: RestartTalent -> PlayUISoundFx talent_start_restart @T 0x1ad422 (row 166, id 449).
      try { audio?.playUISound?.('talent_start_restart'); } catch { /* best-effort */ }
      return { retryArmed: true };
    }
    if (op === 152 || op === 153 || op === 154) {
      // [p6-BB] H-BB3: closers only move the shadow (op152->0 @0x15c53c, op153->17
      // @0x15c690, op154->15/16 @0x15c648; form NEVER destroyed, triple NEVER cleared).
      // Motion parks self-release; no press required, no model drop.
      // [p6-AO round 10] the closer completion clears the op151 retry hold
      // (the kind releases) and op154's shadow is operand-driven: b =
      // (s16@8==1) @0x14b4f4-500, b!=0 -> 15 / b==0 -> 16 (ite ne
      // @0x15c654-5a — BB's 15-vs-16 SETTLED; all 21 shipped sites carry 1).
      talentRetryHold = null;
      talentShadow = op === 152 ? 0 : op === 153 ? 17 : ((((u16at(0) << 16) >> 16) === 1) ? 15 : 16);
      talentPairBit = null;
      talentStageKnown = null; // clear known-7 window across all three talent closers (op152/153/154)
      // [p6-AUA] O-11: SuccessTalent -> PlayUISoundFx talent_start_success @T 0x1ad3ba (row 167, id 200).
      if (op === 152) { try { audio?.playUISound?.('talent_start_success'); } catch { /* best-effort */ } }
      return { closed: op === 152 ? 'success' : op === 153 ? 'dead' : 'ui-close' };
    }
    return { ignored: op };
  }
  // [p6-TL] THE TALENT FORM CLOCK (opt-in). Each talent op drives the form
  // mirror (talent-ui.js) with its decoded operands; the loop releases the
  // op's 'talk' park only when the device poll is satisfied (pollDone), and
  // applies the form's fires: an answer/timeout leg through resolveTalent
  // (QuitSelectState @0x1acb00 -> RunEventScript(scp,0) @0x1acb24), a retry
  // or the no-stage op142 a4 script through talentRetryFire (QuitGameStart
  // @0x1acad8 / RestartTalent @0x1ad434). Operands (fwd bytes from +8):
  // op142 u32@16 = a4 -> ET+0xc; op145 u16@8 pair / u16@10 timer (-> +0x2c,
  // SetTimerTime) / u32@12,16,20 triple; op146/147 u32@8 char, u32@12 voice,
  // u16@20 a4, i16@22 flag with the case's `rsbs;it lo` remap @0x19a260-6c
  // (close = flag==0); op149 i16@12 pos; op150 u16@8 pos; op151 u32@8
  // retry; op154 b = (s16@8==1).
  function applyTalentUiFire(f) {
    if (!f || !Number.isInteger(f.fire)) return null;
    if (f.why === 'retry' || f.why === 'stages-out') return session.talentRetryFire(f.fire);
    if (f.why === 'talk-stop') return session.resolveTalent(f.fire); // QuitTalkStopState(1): RunEventScript([ET+0x34],0) @0x1aca08 — no question answered
    const m = verdicts.talent;
    if (m) { m.state.resolved = true; m.state.answer = f.answer ?? null; m.state.resolvedScp = f.fire === -1 ? null : f.fire; }
    return session.resolveTalent(f.fire);
  }
  // [p6-TL] fix round: a talent op the clock refuses — no visible Talent form.
  // Every EventTalent op handler calls Talent::SetState on the NULL form it
  // found (talent-ui ROP6_TALENT_NO_FORM_SITES), so the device has no defined
  // continuation. Two port situations reach it:
  //  (R) no op142 opened a form since the host started this scene — a resume
  //      inside a talent session (the save carries no form; Continue of the
  //      wrong path's autosave = block 8398). The loop STOPS BY NAME
  //      (`rop6-talent-no-form`); the park is never released (the old leg let
  //      pollDone's no-form `true` release it: a silent `done`, no retry).
  //      Sticky until the host starts another scene (startBlock/startEpisode).
  //  (U) a form opened in this scene and is gone: the op sits in a frame the
  //      port's call-with-return fire model (engineFireScript -> scriptCall,
  //      the bit-2 writer unread — H-TL5) returns into AFTER the session
  //      ended (a talk-stop parked mid-block, e.g. 26440 after 26004's op77
  //      ExitEvent; the device runs IngameEvent::Proc on the exit arm every
  //      frame, the port only at drain — H-TL8). Stopping there would block
  //      the story past every won talk-stop belt, so the release stays, but
  //      NAMED and COUNTED (`rop6-talent-ghost-tail`, talentGhost()) — never
  //      silent. The states are declared beside the clock (top of the loop).
  function routeTalentUi(e) {
    const r = routeTalentUiOp(e);
    if (e.op === 142 && r && !r.refused) talentSceneOpened = true;
    if (r && r.refused) {
      const at = { op: e.op, name: r.refused, block: Number.isInteger(e.block) ? e.block : block, at: Number.isInteger(e.at) ? e.at : -1 };
      if (!talentSceneOpened) { if (!talentUiStop) talentUiStop = at; } else {
        talentGhost.count += 1;
        talentGhost.last = { ...at, name: 'rop6-talent-ghost-tail' };
        if (!talentGhost.first) talentGhost.first = talentGhost.last;
      }
    }
    return r;
  }
  function talentUiStopped() {
    const ts = talentUiStop;
    status = 'refused';
    refusal = {
      kind: 'talent', name: ts.name, op: ts.op, block: ts.block,
      why: `op${ts.op} at block ${ts.block} finds no visible Talent form — ${ROP6_TALENT_NO_FORM_SITES[ts.op] ?? 'EventTalent handler'}; SetState reads [this+0x274] @0x1ac42c with no null test, so the device has no defined continuation: the port stops BY NAME and never releases the park (a resume inside a talent session never re-opens the form — handoff H-TL7)`,
    };
    publishPrint();
    return { status, block, frame, refusal };
  }
  function routeTalentUiOp(e) {
    const b = e.bytes;
    const u16at = (o) => (b && b.length > o + 1 ? b[o] | (b[o + 1] << 8) : 0);
    const i32at = (o) => (b && b.length > o + 3 ? ((b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) | 0) : 0);
    const s16 = (v) => ((v & 0xffff) << 16) >> 16;
    switch (e.op) {
      // [p6-TL] entry = the op142's block + the scene offset it runs under (port bookkeeping for H-TL7)
      case 142: return talentUi.start({ label: e.keyText ?? null, beat: u16at(4), a4: i32at(8), entry: { block: e.block, defOffset: session.defOffsetState().defOffset } });
      case 145: return talentUi.select({ pair: u16at(0) & 0xff, timer: s16(u16at(2)), T: i32at(4), L: i32at(8), X: i32at(12) });
      case 146: return talentUi.talk({ op: 146, char: s16(i32at(0)), voice: i32at(4), text: e.text ?? '', a4: s16(u16at(12)), close: s16(u16at(14)) === 0 });
      // op147 case @0x19a27e -> SetTalkStop @0x19a32a: dur u16@20, window
      // u16@22..s16(u32@24), stop u32@28, flag = (u32@32 == 0) (the same
      // `rsbs;it lo` remap @0x19a2fc-@0x19a312)
      case 147: return talentUi.talk({ op: 147, char: s16(i32at(0)), voice: i32at(4), text: e.text ?? '', a4: s16(u16at(12)), win0: s16(u16at(14)), win1: s16(i32at(16)), stop: i32at(20), close: i32at(24) === 0 });
      case 148: return talentUi.attack();
      case 149: return talentUi.mono(s16(u16at(4)) & 3, e.text ?? '');
      case 150: return talentUi.monoClose(s16(u16at(0)) & 3);
      case 151: { const r = talentUi.restart(i32at(0)); if (r && Number.isInteger(r.fire)) applyTalentUiFire(r); return r; }
      case 152: return talentUi.success(e.keyText ?? null);
      case 153: return talentUi.setDead();
      case 154: return talentUi.uiClose(s16(u16at(0)) === 1 ? 1 : 0);
      case 157: return talentUi.talkClose();
      default: return null;
    }
  }
  /** [p6-TL] the parked talent op (the one 'talk' park the waiter holds). */
  function parkedTalentOp() {
    const ops = session.state().threadOps || [];
    for (const op of ops) if (op >= 142 && op <= 157) return op;
    return null;
  }

  /** [p6-AS step 3] H-AY2: per-char talk placement (the EventChar 5 slots).
   *  op129 places, op130 leaves one char, op131 re-motions a placed char,
   *  op133 clears all; NO other leg clears (the native slots persist across
   *  blocks — startBlock/startEpisode are port verbs with no proven clear). */
  const talkPlacementByChar = new Map(); // charId -> { slot, motion, flag, shake?: { flag, a, b } }
  // [p6-AO round 10] the shake LCG: DrawTalkChar jitters by (RandN(a),
  // RandN(b)) (RandN(n)=n?rand()%n:0 @0x1e8b28 via cflMath::GetInstance
  // @0x1ed458; X @0x161bc2-cc, Y @0x161bd2-e2) with the device rand() the
  // port cannot reproduce (Srand caller unproven), so the loop draws from
  // its own deterministic LCG — port-deterministic, never the device
  // sequence, never a pinned constant (trap #5). Draw order: X then Y.
  const shakeLcg = rop6MakeLcg(0x1adcf0);
  const shakeRandN = (n) => { // RandN @0x1e8b28: 0-leg @0x1e8b2c, mod @0x1e8b38 (s8 used as u32)
    const u = (n | 0) >>> 0;
    if (u === 0) return 0;
    return (shakeLcg() % u) | 0;
  };
  function costumeModelOf(charId) {
    const s13 = tables?.sheets?.SET_13;
    if (!costumeCatalog || !s13 || !Number.isInteger(charId) || charId < 0 || charId >= s13.count) return null;
    const dv = new DataView(s13.rows.buffer, s13.rows.byteOffset + charId * s13.stride, s13.stride);
    return costumeCatalog.models.find((m) => m.index === dv.getInt16(6, true)) ?? null; // @0x1614dc
  }
  function boundTalkMotion(charId, motion, prevMotion) {
    // SetCurrentAnimationIndex @0x1457f0 IGNORES an OOR motion (blt/bhs to the
    // @0x14583a return — the drawn index keeps its old value), so the port
    // keeps the previous placement's motion (default 2 on a fresh char). The
    // bound needs the char's model: without a catalog the named value rides
    // raw and the paint refuses OOR by name. (0/6744 shipped op129 are OOR.)
    const model = costumeModelOf(charId);
    const n = model && Array.isArray(model.anims) ? model.anims.length : 0;
    if (n > 0 && (!Number.isInteger(motion) || motion < 0 || motion >= n)) return prevMotion ?? 2;
    return motion;
  }
  function routeTalkCharEvent(e) {
    // [p6-AO round 10] op132 reads the emit's `shake` field (its `talk` is
    // undefined by the H-AY2 contract — jitter, not placement).
    const t = e.op === 132 ? e.shake : e.talk;
    if (!t) return { ignored: e.op };
    if (e.op === 133) { // SetTalkCharAllLeave @0x161960
      talkPlacementByChar.clear();
      return { cleared: true };
    }
    const charId = t.char;
    if (!Number.isInteger(charId)) return { ignored: e.op };
    // [p6-AO round 10] op132 SetTalkCharShake @0x161938: slot =
    // GetCharPosition(char) @0x16146c (-1 = unplaced -> the skip gate
    // (adds @0x161944 + itttt @0x161946, AV48 C4) SKIPS the @0x16194a-58
    // stores, so an unplaced char is ignored here); else
    // [this+slot+0x27]=flag, +0x2c=a, +0x31=b (@0x16194e-58) ride the
    // placement for the paint (talkShakeOffset publishes the per-frame
    // deterministic offset). Nothing clears a shake but a later op132
    // with flag 0 (sole writer @0x161938 — stage-2 @0x14af3e is its only
    // caller shape; op133's clear-all drops placements whole).
    if (e.op === 132) {
      const prev = talkPlacementByChar.get(charId);
      if (!prev) return { ignored: e.op };
      talkPlacementByChar.set(charId, { slot: prev.slot, motion: prev.motion, flag: prev.flag, shake: { flag: t.flag | 0, a: t.a | 0, b: t.b | 0 } });
      return { shake: charId };
    }
    if (e.op === 130) { // SetTalkCharLeave(char) @0x161874
      talkPlacementByChar.delete(charId);
      return { left: charId };
    }
    if (e.op === 131) { // SetTalkCharMotionByCharIndex @0x1618e8: slot -1 no-ops @0x1618fc
      const prev = talkPlacementByChar.get(charId);
      if (!prev) return { ignored: e.op };
      talkPlacementByChar.set(charId, { slot: prev.slot, motion: boundTalkMotion(charId, t.motion, prev.motion), flag: t.flag, ...(prev.shake ? { shake: prev.shake } : {}) });
      return { motion: charId };
    }
    // op129 SetTalkChar @0x161808 (char/slot/flag/motion = sxtb(cmd+8..11)).
    // [p6-AO round 10] a re-place does NOT clear a shake (no writer but
    // op132) — the stored shake rides on. NAMED RISK: the device keys shake
    // by SLOT (fp=this+slot @0x161a1a) while the port keys by char, so a
    // re-place to another slot may diverge until op132 re-arms (named;
    // the 8 shipped sites are censused in AO-play4 — none re-places).
    const slot = t.slot | 0;
    if ((slot < 0 || slot >= 5) && applyRoP6Patch(patchPolicy, 'ROP6-B04', 'boot.routeTalkCharEvent:slot-bounds', { charId, slot })) {
      return { ignored: e.op, reason: 'slot-oob', slot };
    }
    const prev = talkPlacementByChar.get(charId);
    talkPlacementByChar.set(charId, { slot, motion: boundTalkMotion(charId, t.motion, prev?.motion), flag: t.flag, ...(prev?.shake ? { shake: prev.shake } : {}) });
    return { placed: charId };
  }
  /** [p6-AS step 3] H-AY2/H-AY3: the char's talk placement for the paint —
   *  { slot, motion, flag, y }. Unknown chars default {2,2,2} (centre slot,
   *  motion 2, unflipped); y is the save-carried charPosY (GetCharPosition
   *  @0x151d84 — fresh/OP134-absent = 0). Never throws. */
  function talkPlacement(charId) {
    const p = talkPlacementByChar.get(charId);
    const cps = session.gameSwitch.charPositions;
    const y = Number.isInteger(charId) && charId >= 0 && charId < cps.length ? cps[charId] | 0 : 0;
    // [p6-AO round 10] the stored shake does NOT ride this return (the H-AY2
    // contract pins exactly { slot, motion, flag, y } — the paint reads the
    // live jitter via talkShakeOffset, which draws from the stored shake).
    return { slot: p?.slot ?? 2, motion: p?.motion ?? 2, flag: p?.flag ?? 2, y };
  }
  /** [p6-AO round 10] the talk portrait's per-frame shake offset (the AY
   *  paint lane consumes this): { dx, dy } with dx = RandN(a), dy = RandN(b)
   *  (DrawTalkChar @0x161bc2-e2; the flag gate @0x161a50-52 returns {0,0}
   *  when flag == 0 or the char is unplaced). Each call draws TWICE (X then
   *  Y) from the loop's deterministic LCG — port-deterministic, never the
   *  device's runtime-seeded rand() sequence (Srand caller unproven).
   *  Amplitudes are the s8 op132 operands (8 shipped sites: (7,5) in
   *  114009, (6,2) x3 in 115004 — 4 flag-1 arms, 4 flag-0 clears).
   */
  function talkShakeOffset(charId) {
    const p = Number.isInteger(charId) ? talkPlacementByChar.get(charId) : undefined;
    const sh = p?.shake;
    if (!sh || (sh.flag | 0) === 0) return { dx: 0, dy: 0 };
    return { dx: shakeRandN(sh.a), dy: shakeRandN(sh.b) };
  }
  // [p6-AO round 10] the LIVE field-sprite retargets (uid -> {motion,a,b,
  // flag,op}): op122 SetEvent_ChangeObjectMotion @0x14b0ee/@0x1ae578 (1,765
  // shipped) retargets a live sprite's motion via vtbl+0x48 ChangeMotion
  // @0x1adcf0 (motion idx 2, a=s16@10, b=s16@12, flag=(sb==0)?1:0). The
  // uid lookup NULL-skips (cbz @0x1ae586 — an unknown uid is a silent
  // miss, so the paint ignores unknown uids, never throws). Latest write
  // wins per uid (the device overwrites the motion state in place).
  const objMotionsByUid = new Map();
  // [p6-FA] the retarget END STATE per (shown field, uid) — cSlmObj_Sprite::ChangeMotion
  // @0x203b70 (vtbl+0x48 @0x20441c via cSlm::SetEvent_ChangeObjectMotion @0x2043f8):
  //  a <= 1 (`cmp r6,#1; ble` @0x203b8c): kind != 0 -> Show(1) (vtbl+0x28 =
  //  cSlmObj_Base::Show @0x200d00, `strb r1,[r0,#0x10]`) + SetSpriteAction(b) ->
  //  SetActionIndex @0x24db94 (@0x203bfa-0x203c0a); kind 0 -> Show(0) (@0x203bf0).
  //  a > 1 (timed, rate 100/a @0x203baa-0x203bb6): kind 2 cross-fades to SetSprite(set,
  //  b) (@0x203c4c; swap @0x203498-0x2034ae), kind 1 SetSpriteAction(b) + alpha 0->100
  //  (@0x203c82, @0x2037ac), kind 0 alpha 100->0 then Show(0) (@0x203798-0x2037a0);
  //  the timed legs leave Show alone. Motion b out of range draws NOTHING (ChangeAction
  //  @0x1f4206-0x1f4212 refuses -> the fresh sprite keeps -1, Draw @0x24de20; SetActionIndex
  //  keeps b and GetCutCount @0x24ddf0-f2 answers 0 -> Draw @0x24de28 returns).
  //  The live object is the SHOWN field's (GetSLMObject @0x204402), so the key carries
  //  the field number (uids repeat across maps). [p6-FAN] the fade ramp IS
  //  modelled now (fanByUid below, stepped in guest ticks); taps AND paint read
  //  the live object, closing rop6-fa-hit-fade-timing.
  const objKey = (uid) => {
    const fs = session.fieldState();
    return `${fs && fs.loaded && Number.isInteger(fs.fieldNo) ? fs.fieldNo : -1}:${uid}`;
  };
  // [p6-FAN] the per-(field,uid) live sprite state (render/rop6/fan.js): the cut
  // clock, the [0x50]/[0x51] alphas, the in-flight kind-2 second sprite and the
  // fade Proc state. Fresh keys per map = fresh objects per ShowField (the
  // record seeds motion/visibility; the animator owns the rest). fanSkip =
  // key -> {main, second}: the arming-tick hold per sprite (routeObjEvent sets
  // it exactly where the device's Draw would NOT advance: a SetActionIndex
  // RESET (main) or a fresh kind-2 second sprite (second); every other arm
  // leaves its sprite advancing, like the device's draw-then-advance).
  const fanByUid = new Map();
  const fanSkip = new Map();
  const fanOf = (uid, motion) => {
    const k = objKey(uid);
    let f = fanByUid.get(k);
    if (!f) {
      f = freshRoP6Fan(Number.isInteger(motion) ? motion : 0);
      fanByUid.set(k, f);
    }
    return f;
  };
  // [p6-KFAN21] fresh clocks per ShowField (THEATER, from the blob bytes:
  // ShowField @0x177a94 creates the objects, then the frame's Draw paints cut
  // [spr+6] and NextCut advances — advance = 1 @0x203d66/@0x203da2, NextCut iff
  // advance != 0 @0x24de50, hold iff duration >= ++tick @0x24dcae-@0x24dcb0 —
  // so the first window holds durs[0]+1 like every window, 31 for map-21 uid
  // 17, never 32: no leg exempts the first Draw). The port's fanTick runs
  // BEFORE the mid-tick swap, so without seeding the swap tick paints the
  // record default (cut 0) and the next tick's fresh fan paints (0,0) AGAIN
  // (32 = 1 record + 31 fan: the swap tick's Draw-NextCut is lost). Seeding
  // makes the swap tick's paint the fresh clock's first Draw: `painted` (the
  // owed-cross moment, before this tick's paint) seeds prevShow=true so the
  // next fanTick performs this Draw's deferred NextCut; the between-ticks
  // path (mapFirstScript verb / loadFieldBytes) seeds false — the next
  // fanTick precedes the first paint and must not advance. Keys that already
  // have a clock are kept (a revisit continues its clock AND its retarget —
  // the pinned objMotion contract, rop6-fa.test.js 'keeps its retarget').
  function seedFansForSwap(fieldNo, painted) {
    if (!fieldView || !Array.isArray(fieldView.objects) || !Number.isInteger(fieldNo)) return;
    for (const o of fieldView.objects) {
      if (!o || o.kind !== 'sprite' || !Number.isInteger(o.uid)) continue;
      const k = `${fieldNo}:${o.uid}`;
      if (fanByUid.has(k)) continue;
      const f = freshRoP6Fan(Number.isInteger(o.motion) ? o.motion : 0);
      f.prevShow = painted === true;
      fanByUid.set(k, f);
    }
  }
  function routeObjEvent(e) {
    if ((e.op !== 122 && e.op !== 123 && e.op !== 124) || !Number.isInteger(e.uid)) return { ignored: e.op ?? 'obj' };
    const kind = e.op === 122 ? 2 : e.op === 124 ? 1 : 0; // [p6-FA] @0x19b85e / @0x19b7ce / @0x19b80c
    const a = e.a | 0;
    const prev = objMotionsByUid.get(objKey(e.uid));
    const visible = a <= 1 ? kind !== 0 : (kind === 0 ? false : (prev ? prev.visible : null));
    objMotionsByUid.set(objKey(e.uid), {
      kind, motion: kind === 0 ? (prev ? prev.motion : null) : (e.b | 0), a, b: e.b | 0, flag: e.flag | 0, op: e.op, visible,
    });
    // [p6-FAN] ChangeMotion @0x203b70 on the live sprite. Frame-draw objects
    // (record bit8 — 0 shipped children) ignore it (@0x203b82-@0x203b8a).
    const rec = fieldView && Array.isArray(fieldView.objects)
      ? fieldView.objects.find((x) => x.kind === 'sprite' && x.uid === e.uid)
      : null;
    const fan = fanOf(e.uid, rec ? rec.motion : (prev && Number.isInteger(prev.motion) ? prev.motion : 0));
    if (!rec || !rec.frameDraw) {
      // SetActionIndex resets cut/tick/end for a NEW index only (same/negative
      // preserves @0x24dbba): only the reset holds the main advance this tick.
      const resets = (e.b | 0) >= 0 && fan.motion !== (e.b | 0);
      if (a <= 1) {
        // the immediate leg @0x203be8 (Show + SetSpriteAction, no fade state);
        // an in-flight fade is dropped (latest-wins, port-defined: the device
        // parks until fade end, so re-arm is unreachable there — FAN1 §4).
        if (kind !== 0) {
          if (resets) fanSkip.set(objKey(e.uid), { main: true, second: false });
          fanSetAction(fan, e.b | 0);
          fan.loop = (e.flag | 0) & 0xff; // strb @0x203b68
        }
        fan.second = null;
        fan.fade = null;
      } else if (kind === 0) {
        rop6ApplySpriteHideFade(fan, a, patchPolicy, objMotionsByUid, objKey(e.uid), prev);
      } else if (kind === 1) {
        fan.alpha = 0; // [0x50] := 0 @0x203c76
        if (resets) fanSkip.set(objKey(e.uid), { main: true, second: false });
        fanSetAction(fan, e.b | 0); // SetSpriteAction(b, flag) @0x203c82
        fan.loop = (e.flag | 0) & 0xff;
        fan.second = null;
        fan.fade = { kind: 1, rate: fanFadeRate(a), out: 0, inn: 0 }; // [st+4] := 0.0 @0x203c80
      } else {
        fan.second = { motion: e.b | 0, cut: 0, tick: 0, end: 0, alpha: 0, loop: (e.flag | 0) & 0xff }; // SetSprite @0x203c4c + [0x51] := 0 + [0x53] := flag
        fanSkip.set(objKey(e.uid), { main: false, second: true }); // the fresh second's first draw is pre-advance; the main is untouched and advances
        fan.fade = { kind: 2, rate: fanFadeRate(a), out: fan.alpha, inn: 0 }; // [st+4] := current alpha @0x203c22
      }
    }
    return { motion: e.uid };
  }
  // [p6-FAN] the sprite clocks (guest ticks; paint only reads). Per tick, AFTER
  // the script events arm and BEFORE the frame paints: (1) the deferred
  // post-draw cut advance (the device's Draw paints the entering cut, then
  // NextCut — the port advances the previous frame's draw now) for objects
  // visible last tick AND this tick, minus the arming-tick hold (fanSkip: a
  // SetActionIndex reset holds the main, a fresh kind-2 second holds itself —
  // every other arm advances, like the device); (2) one Proc call per active
  // fade (ProcEvent_ChangeObjMotion @0x204ec8, which the wait leg @0x198932
  // runs — Proc #1 lands in the arming tick, same as the device's arm-then-
  // poll call @0x1989fc-@0x198a06). Without resident sets the clock holds
  // (durations are data; named: rop6-fan-clock-without-art).
  function fanTick() {
    if (!fieldView || !Array.isArray(fieldView.objects)) {
      fanSkip.clear();
      return;
    }
    const setOf = (setNo) => (sprites && typeof sprites.get === 'function' ? sprites.get(setNo) : null);
    for (const o0 of fieldView.objects) {
      if (o0.kind !== 'sprite' || !Number.isInteger(o0.uid)) continue;
      const key = objKey(o0.uid);
      const m = objMotionsByUid.get(key);
      const visible = m && m.visible !== null && m.visible !== undefined ? !!m.visible : !!o0.visible;
      let fan = fanByUid.get(key);
      if (!fan) {
        fan = freshRoP6Fan(m && Number.isInteger(m.motion) ? m.motion : o0.motion);
        fanByUid.set(key, fan);
      }
      if (fan.prevShow === true && visible === true) {
        const set = setOf(o0.setNo);
        const datas = set && Array.isArray(set.spriteDatas) ? set.spriteDatas : null;
        const data = datas ? datas[fan.motion] : null;
        const data2 = datas && fan.second ? datas[fan.second.motion] : null;
        stepRoP6FanCut(fan, data && Array.isArray(data.cuts) ? data : null, data2 && Array.isArray(data2.cuts) ? data2 : null, fanSkip.get(key) || null);
      }
      fan.prevShow = visible === true;
      rop6StepFanFade(fan, m, patchPolicy);
    }
    fanSkip.clear();
  }
  /** [p6-AO round 10] the live retarget for one field uid (or null): the AY
   *  render hunk applies {motion,a,b,flag} to the sprite (ChangeMotion
   *  @0x1adcf0: the flag byte lands [r4,#0x53] @0x1adde0 + rides the
   *  sub-calls @0x1add82/@0x1addfc; the rate = 1.0/b float-div — b<=1
   *  takes the @0x1add68 leg instead). [p6-FA] CORRECTED (THEATER
   *  ChangeMotion @0x203b70): `a` (s16@10) is the fade length — a <= 1 takes the
   *  immediate leg (`cmp r6,#1; ble` @0x203b8c), a > 1 the timed one (rate 100/a
   *  @0x203baa-@0x203bb6) — and b is the motion; the entry carries {kind, motion,
   *  a, b, flag, op, visible} for the SHOWN field (see routeObjEvent). */
  function objMotion(uid) {
    const m = Number.isInteger(uid) ? objMotionsByUid.get(objKey(uid)) : undefined; // [p6-FA] the shown field's object
    return m ? { ...m } : null;
  }
  // [p6-FA] the cover wipes (op167/168): GameEffectManager's kind-1 slot, stepped ONE
  // device frame per tick (script apply behind the @0x19881a poll, Draw(0) @0x1c78d0,
  // Update @0x1c78f0); the host paints coverView().ops above the field.
  const coverLane = createRoP6CoverLane();
  // [p6-FA] MF3 art-gate counters (named, never silent): ticks the ShowField moment / the
  // cover lane waited for the host's art, and how often a hold budget passed without it.
  let coverArtWait = 0;
  // [p6-FAN] gap 3: Update_N's MoveField nudge ({dx, dy, view}), applied at the
  // TOP of tick N+1 — the device frame N shows the pre-Update field (Draw_N
  // runs before Update_N @0x1c78d0/@0x1c78f0), so the nudge is visible from
  // frame N+1. The view tag drops a nudge whose field re-showed (a fresh
  // object sits at the record origin, like the device).
  let coverNudgePending = null;
  let shownVia = null; // how the shown field came up: 'moment' (a held ShowField) | 'direct' (loadFieldBytes)
  const artHolds = { field: 0, cover: 0 };
  const artLate = { field: 0, cover: 0 };
  // [p6-FA] MF4: the runtime object (field.js roP6FieldLiveObject) = the live
  // object for the SHOWN field: Show(0/1) -> visible, the PAINT motion ([p6-FAN]
  // fan.motion: pre-swap during a kind-2 fade — HitTest reads [obj+0x48]
  // @0x203e54, closing rop6-fa-hit-fade-timing), the live cut/alpha, and the
  // in-flight second layer. Draw and HitTest @0x203e54 read it, never the record.
  const liveOf = (o) => {
    if (!o || o.kind !== 'sprite' || !Number.isInteger(o.uid)) return null;
    const m = objMotionsByUid.get(objKey(o.uid));
    const fan = fanByUid.get(objKey(o.uid));
    if (!m && !fan) return null;
    const out = { visible: m ? m.visible : undefined, motion: fan ? fan.motion : m.motion };
    if (fan) {
      out.cut = fan.cut;
      out.alpha = fan.alpha;
      if (fan.second) out.fade2 = { motion: fan.second.motion, cut: fan.second.cut, alpha: fan.second.alpha };
    }
    return out;
  };
  /** [p6-FA] MF4: the shown field's eventable objects as the device resolves them NOW, in
   *  table order (ContainerBase::HitTest walks the vector; the FIRST uid match wins like
   *  FindChildObject). Triggers keep the record rule. A firing SPRITE (bit12 + script >= 0)
   *  is listed iff its live object is visible ([obj+0x10], HitTest @0x203e5a) and the live
   *  action's LIVE cut has an area ([p6-FAN] GetAreaData reads [spr+6] @0x24de60) — so
   *  4121's retarget drops map 4 uid 12 and 6054's adds map 6 uid 14 (a record-state
   *  never-hit sprite). A sprite whose set the host has not resolved keeps its
   *  record-state membership (rop6FieldRecord's ROP6_SPRITE_NEVER_HIT census) unless it
   *  is live-hidden. null = no field view. */
  function liveEventables() {
    if (!fieldView || !Array.isArray(fieldView.objects)) return null;
    const fs = session.fieldState();
    if (!fs.loaded || !fieldView.header || fieldView.header.uid !== fs.fieldNo) return null; // the view must be the shown field's
    const out = [];
    for (const o0 of fieldView.objects) {
      if ((o0.kind !== 'sprite' && o0.kind !== 'trigger') || o0.scriptNum === null || o0.scriptNum === undefined) continue;
      if (!o0.eventFlag || (o0.scriptNum | 0) < 0) continue;
      if (o0.kind === 'sprite') {
        const o = roP6FieldLiveObject(o0, liveOf);
        if (!o.visible) continue;
        const set = sprites && typeof sprites.get === 'function' ? sprites.get(o.setNo) : null;
        if (set && Array.isArray(set.spriteDatas)) {
          if (roP6FieldSpriteAreas(o, sprites, fieldView.zoom).rects.length === 0) continue;
        } else if (ROP6_SPRITE_PERM_NEVER_HIT_SET.has(`${fs.fieldNo}:${o0.uid}`)) continue;
      }
      out.push({ uid: o0.uid, scriptNo: o0.scriptNum | 0 });
    }
    return out;
  }
  /** [p6-AS step 3] H-AY3: op134 SetCharPosition(char, value) @0x151d64 —
   *  the 0<=char<GetCharCnt guard (@0x151d6e-76) then the store (@0x151d7c).
   *  Ships 0 sites, so live values arrive from saves only; the route keeps
   *  the model honest for synthetic sessions. */
  function routeCharPosEvent(e) {
    const pos = e.pos;
    const cps = session.gameSwitch.charPositions;
    if (!pos || !Number.isInteger(pos.char) || pos.char < 0 || pos.char >= cps.length) return { ignored: 'char-pos' };
    cps[pos.char] = pos.value | 0;
    return { charPos: pos.char };
  }

  /** The park a verdict kind is waiting on may only free through the player's
   *  models; the QTE machine ticks every frame (hold-to-fill, oscillation).
   *  Returns the frame's earned releases so tick() can drop the seam. */
  function pumpVerdictModels() {
    return verdicts.qte ? advanceVerdictModels(null) : [];
  }

  function publishPrint() {
    const p = session.vmPrintState();
    const c = session.vmChoiceState();
    published = {
      ...published,
      print: rop6BuildPublishedPrint(p, sceneFx, p.backlogOpen),
      choice: c.open ? c : null,
    };
    onState({ ...published, status, block, frame });
  }

  function startBlock(id) {
    if (!Number.isInteger(id) || id < 1000) {
      // The offline entry is caller-named; refuse an invented/unproven block.
      refusal = { name: `rop6-entry-block-unnamed:${String(id)}`, why: boot.entry.note };
      status = 'refused';
      return { status, refusal };
    }
    block = id;
    refusal = null;
    status = 'running';
    session.consumeIngameArm(); // [p6-AJ] a host-named scene starts clean (IngameEvent::Init @0x16175c zeroes [IE+4])
    session.resetMenu(); // [p6-AJ/AO] the scene rebuild re-creates IngameGame (OnConstruct @0x15e3e8 re-stores +0x114)
    timer.pauseGame(true, frame); timerHud = false; // [p6-CT] a host-named scene is a script start (the merge-pop close's RunEventScript([0x4b4],0) @0x1aa29a pauses the game timers @0x1c8fa8) in state 1 (the HUD is gone); the slots stay (a merge-pop startBlock is mid-game)
    fieldHold = null; // [p6-AS] a host-named scene is a new ShowField moment, never the last one's wait
    selectClose = null; // [P6-C03] a host-named scene drops any close in flight (choiceClose() honesty)
    coverLane.reset(); // [p6-FA] a host-named scene starts with no cover object
    coverNudgePending = null; // [p6-FAN] gap 3: no staged nudge survives the scene (fresh field, record origin)
    lastExitArm = 0;
    chases = 0;
    unattended = 0; // [p6-RB] PH-01: a host-named scene starts a fresh chain
    crosses = 0;
    crossLog.length = 0;
    crossDropped = 0; // [p6-RB] PH-01
    // [p6-AC] a fresh scene starts with no live verdict machines (the engine's
    // owners are per-scene singletons; CloseMiniGame @0x162578 force-kills the
    // minigame lanes on the state change too) and no finger down.
    verdicts.qte = null;
    verdicts.qteSpec = null;
    verdicts.minigame = null;
    // [p6-BB] H-BB3: DO NOT clear pendingTalentSelect / verdicts.talent / shadow on
    // startBlock/startEpisode (device: EventTalent + form are process-persistent; only
    // op145 overwrites the triple). The pending store survives for an op145 that
    // arrives before any op142 in a FRESH process; the finger inputs are
    // machine-scoped (they persist with the machine — the step-3 scene clear is
    // retired by the same persistence). The per-BLOCK stale-hold stop resets.
    talentMotionHold = null;
    talentUiStop = null; // [p6-TL] a host-named scene clears the no-form stop (the form itself is process-persistent — untouched)
    talentSceneOpened = false; // [p6-TL] …and the scene's opened-form mark
    held = null;
    rbSnapBlockStart(); // [p6-RB] PH-14: the host-named block's START state
    session.fireBlock(id);
    return { status, block };
  }

  /**
   * One frame. Motion waits advance via the host (they complete without player
   * skill, INCLUDING the net-family parks — the round-4 gate proved the engine
   * releases them locally via EndScript @0x1486c4, so they are not verdicts);
   * delay waits run on the clock; tap waits HOLD the block until a real player
   * verb; verdict parks (qte/minigame) STOP the block BY NAME — the loop
   * never answers them (no auto-win). ([p6-AS step 5] H-BB3 + [step 6]
   * retract: talent parks are 'talk' motion — releasable ones auto-release;
   * a held op142 stops BY NAME as talent-fresh-hold/talent-stale-hold
   * instead.) An op114 autosave persists the
   * flag store.
   * [p6-W] CROSS CHASE (ROP6_PLAY_CROSS): a select answer/timeout event fires
   * `branch + defOffset` through the engine lane (SelectAns @0x16468c ->
   * RunEventScript(id,0) @0x17799c -> the arg2==0 add @0x177990 -> FireScript
   * @0x13f5b0); a ChangeMap (op72/73) owes a RunMapFirstScript @0x177a28 fire of
   * the def offset AT THE SCENE END (the port's ShowField moment). A fired id of
   * -1 fires NOTHING (@0x1779aa); a missing target is the engine's silent miss.
   */
  function tick(opts) {
    // [P6-C05] opts.eventPaused = GameUtilUtil::IsInGameEventPause @0x1e6038 for this frame (the host's predicate:
    // a visible CommonPop form 3 / InGameMenu form 0x11, or a live Tutorial). Absent = false (every existing caller).
    const eventPaused = !!(opts && opts.eventPaused === true);
    frame += 1;
    firedFrame = false;
    if (!talentUiStop) selectClosePass(); // [P6-C03] the UI pass of the previous device frame (cflUi::Process @0x23dc30 runs before its Draw = timerPass)
    if (!talentUiStop) timerPass(frame - 1); // [p6-CT] the previous frame's DrawTimer pass; its fire is chased BEFORE this frame's Run, [p6-INT3] TL x CT: never while TL's no-form stop holds (nothing ticks)
    firedFrame = false; // [p6-CT] so the status snapshot below is fresh (not a mid-frame chase)
    // [p6-FAN] gap 3: last tick's wipe nudge lands now (device frame N+1 shows
    // post-Update_N; MoveField(dx,dy) @0x2017b0 in port sign through the same
    // clamped writer the drag verb uses — one cam, like the device's one
    // position; a null field skips @0x19d7f6-@0x19d808, a re-showed one drops).
    // [p6-INT6] merge: kept with HEAD's CT/RB lines (fan's `chases` predates RB PH-01 `unattended`).
    if (coverNudgePending) {
      const pd = coverNudgePending;
      coverNudgePending = null;
      if (fieldView && fieldView === pd.view) {
        roP6FieldCameraFocus(fieldView, fieldView.cam.x + fieldView.viewW / 2 + pd.dx, fieldView.cam.y + fieldView.viewH / 2 + pd.dy);
      }
    }
    if (unattended > ROP6_PLAY_CROSS_BUDGET) { // [p6-RB] PH-01: CONSECUTIVE fires with no player verb (was: every fire since the scene start)
      // Terminal BY NAME: a self-referencing branch band must never spin the host.
      // (Held until the next player verb ends the chain — ROP6_PLAY_PLAYER_VERBS.)
      status = 'refused';
      refusal = {
        kind: 'cross', name: 'rop6-play-cross-budget',
        why: `${unattended} consecutive cross chases with no player verb between them exceed the ${ROP6_PLAY_CROSS_BUDGET}-fire budget — a branching band is self-referencing; stopped BY NAME, never spun`,
      };
      return { status, block, frame, refusal };
    }
    if (talentUiStop) { lastEvents = []; return talentUiStopped(); } // [p6-TL] the no-form stop holds (nothing ticks, nothing releases)
    const nowMs = Math.trunc(Number(now()));
    // [p6-TL] one guest tick of the Talent form BEFORE the script poll (the
    // form's OnProcess/ProcessTick run in the UI pass); its fires queue as
    // verdict-fire events the chase below takes this frame.
    if (talentUi) for (const f of talentUi.tick({ eventPaused })) applyTalentUiFire(f);
    // [P6-C05] ScriptPlay::RunOneTickImpl @0x198418 asks IsInGameEventPause first (bl @0x19842e) and returns 0 while
    // it holds (cbz r6 @0x198436 not taken -> pop @0x198438): no op runs, no park is polled (the talent
    // ProcessStart/ProcessSpecifyState polls sit behind it, tbh @0x19849e), no fired script starts.
    if (eventPaused) return pausedFrame();
    const st = session.tick(nowMs);
    lastEvents = session.takeEvents(); // this frame's ops: op114/116/198 emit {k:'save'}
    netDue = []; // [p6-AS step 8] this frame's owed script exchanges (rebuilt below)
    let owedCrossFire = false;
    // [p6-AS] a HELD moment persists across ticks: the session reports done
    // only on the drain tick (later ticks idle), so the hold — not the
    // tick-local flag — carries the owed fire. Cleared at the fire, the
    // stale fallback, startBlock and startEpisode.
    if (fieldHold) owedCrossFire = true;
    for (const e of lastEvents) {
      timerEvent(e); // [p6-CT] ops 213/217/218/219 + op100's select slot + the QTE/minigame resume + op211's pause
      // [p6-AS step 8] the net pump's intake: every netTask emit becomes an
      // owed exchange (op, task, args). op223's T35 runs AT EMIT (stage-2
      // order — the send precedes the form-6 park and the response has no
      // guest effect); the net-family parks pump in the busy branch below.
      rop6PumpNetIntake(e, net, lastStart, netDue);
      if (e.k === 'save') {
        autosave({ auto: e.auto !== false, ...(Number.isInteger(e.saveCase) ? { saveCase: e.saveCase } : {}) }); // [P6-C01] op114 Save(0) / op116 Save(2), emitted by the vm; [P6-C10] op198 Save(2) @0x19b584 (no netTask: its T36 rides the 'run' emit)
      } else if (e.k === 'load') {
        // [p6-AS step 7] H-CG1: op115 IS Load(save,1,-1,-1) @0x14ab4c
        // (menu-only, 0 shipped commands) — the unconditional confirm leg.
        loadManual({ confirm: true });
      } else if (e.k === 'sound' && audio?.onSound) {
        // [p6-AJ] AA §6 hunk (2a): the sound-band emit carries the byte-built
        // action (vm.js @0x14ad1a-@0x14ada2 cases); the host's onSound executes
        // it in engine order. Refusals record nothing and never throw.
        audio.onSound(e.action);
      } else if (e.k === 'print' && audio?.onDialogueVoice) {
        audio.onDialogueVoice(e.voice, { skip: e.skip === true }); // [p6-AU] PrintTalk::PrintTextStart T @0x1b4f48
        // [p6-AUA] MF1: the unconditional [PrintTalk+0x24] store (`str.w r8,[r5,#0x24]` @T 0x1b4f34 — voice -1 included,
        // ChPlaySound's id<0 silent return @T 0x1b4f48/@T 0x18e31c still stores it), skipped only under skip.
        if (e.skip !== true && Number.isInteger(e.voice)) lineVoice = e.voice;
      } else if (e.k === 'vib' && audio?.onVib) {
        rop6DispatchVibEvent(audio, session.gameSwitch, e); // [p6-AU] PlayVib T @0x18d970
      } else if (e.k === 'chapter-clear') {
        chapterClear(e); // [P6-C08] SetSwitchClear @0x198c64: Save(0) -> (T34 via netDue) -> DeleteDFile -> SetLastSaveEpiNumAndClear(0,-1,0,0)
      } else if (e.k === 'map') {
        // op72/73 ChangeMap(map, -1): the ONE-SHOT arm is the session's
        // [IE+4] byte (vm.js @0x15f30c) — no loop-side counter any more.
        lastMap = Number.isInteger(e.args?.[0]) ? e.args[0] : lastMap; // Map+8 @0x15f318
      } else if (e.k === 'select-answer' || e.k === 'select-timeout') {
        // SelectAns leg: branch == -1 fires NOTHING (@0x1779aa adds/beq); else the
        // engine fires branch + defOffset (the arg2==0 add @0x177990 — NO lock gate
        // in pack 6: pack 5's `locked ? 0 : offset` does not transfer).
        if (e.branch + 1 !== 0) chaseCross(e.branch + session.defOffsetState().defOffset, e.k);
      } else if (e.k === 'verdict-fire') {
        // [p6-AC] a verdict/modeless fire's script: RunEventScript(scp, FALSE) —
        // the band add @0x177990 like every other event-relative fire (QTE Update
        // @0x1a9bd4, QuitSelectState @0x15bcc0, the minigame OnDraw legs @0x1a9836...).
        // ([p6-AS step 5] H-BB3: the talent fire is modeless now — no park waits
        // on it; the chase lane is unchanged.)
        if (e.id + 1 !== 0) chaseCross(e.id + session.defOffsetState().defOffset, `verdict:${e.kind}`);
      } else if (e.k === 'menu-fire') {
        // [p6-AO] IngameClose mode-2's RunEventScript([GS+0x330], 0) @0x15e1a8
        // ([p6-AO round 10] + mode-1's RunEventScript([Event+0x10],0)
        // @0x15e180 — the same chase shape, `menu-fire:${mode}`) — a flag-0
        // fire, so the mission code runs (id + [Event+4]) through the same
        // band lane as every verdict (@0x177990); -1 never reaches here
        // (the @0x1779aa skip is modelled in the vm dispatch).
        if (e.id + 1 !== 0) chaseCross(e.id + session.defOffsetState().defOffset, `menu-fire:${e.mode}`);
      } else if (e.k === 'qte') {
        buildQteModel(e);
      } else if (e.k === 'minigame') {
        // [p6-AJ] AB §6 hunk (2): the resolved keypad key rides the park event.
        const spec = roP6MinigameSpec(e.op, e.bytes, { keyText: e.keyText, patchPolicy });
        verdicts.minigame = spec ? createRoP6Minigame(spec, { patchPolicy }) : null;
        // [p6-AUA] O-11: stash the terminal pair for the state sounds (see the harvest above).
        mgEnd = spec ? { game: spec.game ?? null, win: spec.win ?? null, lose: spec.lose ?? null } : null;
      } else if (e.k === 'talent') {
        routeTalentEvent(e);
        if (talentUi) routeTalentUi(e); // [p6-TL]
      } else if (e.k === 'talk-lane' && e.op === 145) {
        routeTalentEvent(e); // EventTalent::SetSelect arms the triple @0x15c784 (pending if op142 has not opened the machine yet)
        if (talentUi) routeTalentUi(e); // [p6-TL]
      } else if (e.k === 'talk-lane' && (e.op === 147 || e.op === 148)) {
        // [p6-AUA] O-11: op147 SetTalkStop -> PlayUISoundFx talent_start_talkstop @T 0x1ad5c8 (row 169);
        // op148 SetTalkAttack -> PlayUISoundFx talent_start_talkattack @T 0x1ad53a (row 171). Sound-only legs
        // (the ops are otherwise ignored here); op149/150 SetTalkMono play nothing found.
        try { audio?.playUISound?.(e.op === 147 ? 'talent_start_talkstop' : 'talent_start_talkattack'); } catch { /* best-effort */ }
        if (talentUi) routeTalentUi(e); // [p6-INT6] merge: HEAD's generic leg also routed 147/148 to the form states — kept with aua's sound legs
      } else if (e.k === 'talk-lane' && talentUi) {
        routeTalentUi(e); // [p6-TL] 146-150/157 drive the form states 6/8/10/11/12/9
      } else if (e.k === 'heartbeat' && talentUi) {
        talentUi.heartbeat(Array.isArray(e.args) ? e.args[0] : 0); // [p6-TL] op143 SetHeartBeat level
      } else if (e.k === 'talk-char') {
        routeTalkCharEvent(e); // [p6-AS step 3] H-AY2: op129/130/131/133 keep per-char placement
      } else if (e.k === 'char-pos') {
        routeCharPosEvent(e); // [p6-AS step 3] H-AY3: op134 SetCharPosition @0x151d64
      } else if (e.k === 'subfield') {
        session.armSubfieldBand(); // [p6-AS step 4] op235/236 re-arm the record band while unlocked (@0x1764ae-@0x1764c6)
      } else if (e.k === 'obj') {
        routeObjEvent(e); // [p6-AO round 10] op122's field-verb retarget (ChangeMotion @0x1adcf0) for the AY render hunk
      } else if (e.k === 'cover') {
        coverLane.push(e.op, e.args?.[0], e.args?.[1]); // [p6-FA] a = s16@8, speed = s16@10 (@0x19b458/@0x19b45c)
      } else if (e.k === 'challenge-pop') {
        // [p6-SF2] XS-G8: the exact tier hit queues a host toast
        // (ShowChallPop @0x1a1bad fires iff the new count EQUALS a stage
        // threshold @0x1a1bfe-10; AddExtraPop @0x1e1a04 queues kind 1).
        // Non-blocking: the script never waits on it. (The `challenge-cnt`
        // marker needs no consumer: the counter write is inline via
        // gs.addChallengeCnt — same as the `switch-summary` markers.)
        if (Number.isInteger(e.id)) challengePending.pops.push({ id: e.id });
      } else if (e.k === 'challenge-server-post') {
        // [p6-SF2] XS-G8: the task-0x29 post is dead offline (BE §0: no
        // bridge route answers it — queued-never-sent), refused by name.
        if (Number.isInteger(e.id)) challengePending.posts.push({ id: e.id, posted: false, refusal: 'rop6-challenge-post-offline (task 0x29 has no offline bridge route — StartNetwork kind 0x29 @0x1a1fcc queued-never-sent, BE §0)' });
        // [p6-INT6] merge: HEAD fa cover leg + sf2 challenge legs (disjoint on e.k, all kept)
      }
    }
    if (talentUiStop) return talentUiStopped(); // [p6-TL] a no-form talent op this frame: stop BY NAME before any release
    rop6TickScene(sceneFx, lastEvents, { fieldView, tables, session, frame, measureBytes, pausedFrame: false, published, audio, coverLane, costumeCatalog, sprites });
    // [p6-INT6] merge: TL early-return above (unchanged), fa cover-art block below.
    const coverPreStepReleased = frameClocks(); // [P6-C05] fan/cover/ProcSound, shared with pausedFrame
    refusal = st.refusal ?? null;
    if (st.status === 'done' && !firedFrame) {
      // [p6-AJ] THE HUB GATE: consume the engine's one-shot byte exactly where
      // IngameEvent::Proc @0x1650e4 would. Only the ChangeMap arm (1) re-shows
      // the field (state 6 -> LoadIngameState @0x177638 -> Map::ShowField
      // @0x17764a); the exit-event arms (2/3/4 -> states 7/9/8 ([p6-AS] H-AQ1:
      // arm 2 -> SetIngameState(7) @0x165112/@0x165116, arm 3 ->
      // SetIngameState(9) @0x165106/@0x16510a — AJ had them transposed),
      // cGameState:: Push tails @0x1776f2/@0x177686/@0x177700) VOID the owed
      // fire — that is what stops a drained scene from replaying its hub on
      // every return.
      // [p6-AS] the arm is PEEKED here and consumed at the fire below: a
      // ShowField moment whose record has not landed HOLDS (the hold leg),
      // and the hold must not eat the one-shot (Proc runs once per frame
      // @0x1761de — the port's retry next frame is that next frame).
      const armPeek = session.ingameArm();
      if (armPeek === 1) {
        // ShowField moment @0x177a94 -> RunMapFirstScript @0x177a28: with the
        // shown map's record loaded the session runs the REAL leg
        // (record-band arm while unlocked @0x177ac4-@0x177ad4, then the slot/-1
        // fire @0x177a3c-@0x177a74, one-shot clear @0x177a4e). Without a loaded
        // record the moment HOLDS for the fetch (below), then falls back to
        // the round-6 model BY NAME: fire the def offset as the absolute id
        // (the engine's own slot -1 leg, offset unchanged).
        owedCrossFire = true;
      } else {
        const arm = session.consumeIngameArm();
        status = 'done';
        lastExitArm = arm; // [p6-AJ] observable: 0 idle-done, 2/3/4 scene-exit
        publishPrint();
        return { status: 'done', block: session.state().finishedBlock ?? block, frame, crosses, pending: arm };
      }
    }
    if (st.status === 'refused') {
      status = 'refused';
      // [p6-AS step 6] the session's talent-hold refusal wears the loop's
      // talent-stop shape (one contract no matter which mirror caught it).
      if (st.refusal && (st.refusal.name === 'talent-fresh-hold' || st.refusal.name === 'talent-stale-hold')) {
        refusal = { kind: 'talent', name: st.refusal.name, why: `${st.refusal.why} [${st.refusal.where}]` };
      }
      publishPrint(); return { status: 'refused', block, frame, refusal };
    }
    if (st.status === 'seam' && st.refusal) { status = 'seam'; publishPrint(); return { status: 'seam', block, frame, refusal: st.refusal }; }
    if (st.status === 'busy') {
      let verdictSeam = null;
      let talentHoldStop = null;
      let talentRetryStop = null;
      let tapWait = false;
      for (const w of st.waits) {
        if (ROP6_PLAY_VERDICT_WAITS.includes(w)) { verdictSeam = w; break; }
        // [p6-TL] with the Talent form clock the 'talk' park releases exactly
        // when the device poll does (ProcessStart / ProcessSpecifyState on the
        // mirrored +0x274) — never a named stop, never an instant release.
        if (w === 'talk' && talentUi) {
          if (talentUi.pollDone(parkedTalentOp())) session.resolveTalk();
          continue;
        }
        // [p6-AS step 5] H-BB3 + [step 6] retract: a held talent 'talk' park
        // (fresh or stale) is NOT motion-released (the device holds:
        // ProcessStart reads shadow <= 4) — the block stops BY NAME below
        // (never spins; backstop — the session refuses first with the same
        // mirror, so this fires only on mirror drift).
        if (w === 'talk' && talentMotionHold) { talentHoldStop = w; continue; }
        // [p6-AO round 10] an op151 retry park is NOT motion-released
        // either (QuitGameStart-only release @0x15bc54 — the player's retry
        // press runs talentRetry()). The session parks it as plain 'talk'
        // motion (its mirror gates the regen via talentRetryHeld); the LOOP
        // is what stops it BY NAME here.
        if (w === 'talk' && talentRetryHold) { talentRetryStop = w; continue; }
        if (ROP6_PLAY_TAP_WAITS.includes(w)) { tapWait = true; continue; } // hold: only a player verb releases
        if (w === 'delay') continue; // clock-driven
        // [p6-AS step 8] net-family parks pump the offline server BEFORE
        // any release: the owed exchanges run (URL + params -> response
        // legs -> GameScript_NetCB) and the park releases iff every NetCB
        // releases. An unreleased park (an error result + its popup, r3=-1
        // releases nothing) stops BY NAME below — the host answers via
        // netPopupChoice, like a verdict seam. On shipped bytes every
        // script exchange returns 0, so walks release exactly as before.
        if (w === 'network' || w === 'clear' || w === 'costume') {
          const pumped = pumpNetParks();
          if (!pumped.released) netParkHold = pumped;
          else session.resolveNet();
          continue;
        }
        // [p6-FAN] gap 5: the cover park holds until the pre-step poll releases
        // (op167/168 wait leg @0x19881a: no active cover, or subtype 20 at rest).
        if (w === 'cover' && !coverPreStepReleased) continue;
        const verb = ROP6_PLAY_MOTION_VERBS[w];
        if (verb) session[verb](); // motion completes host-side (not a player verdict)
      }
      if (netParkHold) {
        const held = netParkHold;
        netParkHold = null;
        status = 'seam';
        refusal = {
          kind: 'net',
          name: `rop6-net-popup:${held.popup ? `${held.popup.kind}:task${held.popup.task}:result${held.popup.result}` : 'parked'}`,
          why: 'a script exchange failed (nonzero result_code) and its popup awaits a host choice — the loop never answers it (netPopupChoice), never auto-releases (r3=-1 releases nothing @0x148584)',
        };
        publishPrint();
        return { status: 'seam', block, frame, refusal, netPopup: held.popup ?? null };
      }
      if (talentHoldStop && !verdictSeam) {
        status = 'refused';
        refusal = talentMotionHold.fresh
          ? { kind: 'talent', name: 'talent-fresh-hold', why: `op${talentMotionHold.op} parks on a fresh shadow 0 (no prior talent in this process) at block ${talentMotionHold.block} — the device holds (ProcessStart @0x15a68c; the rescue is disproven, step-6 proof), so the port stops BY NAME, never spins (BB-belts.md §1+§8)` }
          : { kind: 'talent', name: 'talent-stale-hold', why: `op${talentMotionHold.op} parks on a stale shadow ${talentMotionHold.shadow} (<= 4, prior talent in this process) at block ${talentMotionHold.block} — the device holds (ProcessStart @0x15a68c), so the port stops BY NAME, never spins (BB-belts.md §1)` };
        publishPrint();
        return { status: 'refused', block, frame, refusal };
      }
      // [p6-AO round 10] the op151 retry hold stops BY NAME (the player
      // answers via talentRetry() — the ONLY release besides a kind-level
      // shadow>4 transition / closer completion, which clears the hold).
      if (talentRetryStop && !verdictSeam) {
        status = 'refused';
        refusal = { kind: 'talent', name: 'talent-retry-hold', why: `op151 parks at block ${talentRetryHold.block} with retry ${talentRetryHold.retry} armed ([form+0x2ec] @0x15c5a0 + SetState(0) @0x15c5aa) — the device holds it for the player's retry press (QuitGameStart @0x15bc54 fires the retry + SetState(5)), so the port stops BY NAME, never spins and never auto-fires` };
        publishPrint();
        return { status: 'refused', block, frame, refusal };
      }
      if (verdictSeam) {
        // NO AUTO-WIN: the loop never answers a verdict park (trap #4). The
        // round-4 gate retired the "server must answer" half of this wording —
        // nothing here needs a server (H5); what it needs is the PLAYER.
        // [p6-AC] the player's touch stream runs the MODELS (R §4 hunk (2)):
        // the QTE machine ticks every frame (press/hold/lift parity) and a
        // verdict inside one calls the §1 verb — an EARNS-relase, visible as a
        // `verdict:` chase, never a loop-side answer.
        const resolved = pumpVerdictModels();
        if (resolved.some((r) => !r.refusal)) {
          status = 'running';
          refusal = null;
          publishPrint();
          return { status: 'running', block, frame, waits: st.waits, verdicts: resolved };
        }
        status = 'seam';
        refusal = { kind: 'verdict', name: `seam:wait:${verdictSeam}`, why: 'the player must earn this verdict — the loop never resolves it' };
        publishPrint();
        return { status: 'seam', block, frame, refusal };
      }
      // Running/parked (tap hold or motion in flight): stays live; the block
      // advances only when the player answers a tap wait or the waiter releases.
      void tapWait; // a tap hold and a motion in flight are the SAME live state here
      status = 'running';
    }
    if (owedCrossFire) {
      // [p6-AC] with the shown map's RECORD loaded, run the engine's own legs:
      // loadField arms the record band while unlocked (@0x177ac4/@0x177ad2-@0x177ad4/
      // @0x177adc), mapFirstScript fires slot-or-band (@0x177a3c/@0x177a42/@0x177a70).
      // [p6-AO] Map::ShowField RE-LOADS the shown map (@0x177a98-@0x177aba: the
      // itte leg picks (Map+8,-1) or (Map+0xc,Map+8), bl 0x1aeaf4), then arms
      // the FRESH record's band (@0x177aca reads manager+0x54 = the NEW shown
      // field) — so a ChangeMap to a whose-record-is-resident map swaps the
      // session's field lanes BEFORE the map-first fire. Without the swap the
      // old map's band replays on the new map (round 6's single-record model
      // did exactly that).
      // [P6-C04] THE HOLD HAS NO FALLBACK (HL-04). THEATER Map::ShowField @0x1c9084 runs
      // cSlm::ShowField (`bl` @0x1c90aa: DestroyField + CreateField @0x204a0e over the record
      // tree, the sprite children's synchronous set load AddItemForLoading/LoadItems
      // @0x203aaa/@0x203ab4) to completion, THEN reads the NEW field's band (`ldr r1,[r3,#0x20]`
      // @0x1c90c2 off cSlm+0x54/+0x50 @0x1c90ba/@0x1c90da; skipped while locked, `cbnz`
      // @0x1c90b6) and tail-calls RunMapFirstScript (`b.w` @0x1c90d6), all inside the one
      // IngameMain::Run whose IngameEvent::Proc saw arm 1 (SetIngameState(6) @0x1b626a ->
      // LoadIngameState @0x1c8e3a -> @0x1c8cfe); the arm is cleared after it (`strb` @0x1b6248).
      // The device never waits, so no wait may end in a fire: the moment holds (arm peeked,
      // never consumed; the old field stays shown) until the record AND its art are resident
      // (fieldLoadState), then fires the NEW band exactly once. A loader failure, or a hold
      // past ROP6_FIELD_HOLD_FRAMES ticks, is REPORTED on the refusal surface
      // (holdShowFieldMoment); the hold goes on.
      const need = showFieldNeededMap();
      if (need !== null) {
        const ld = fieldLoadState(need);
        if (!ld.ready) return holdShowFieldMoment(need, ld);
      }
      fieldHold = null;
      session.consumeIngameArm(); // the owed moment fires (the peek above was 1)
      showFieldSwap(true); // [p6-KFAN21] mid-tick: this tick's paint is the fresh clocks' first Draw
      // [p6-AS step 8] H-AV24-4: the never-loaded case fires IMMEDIATELY
      // (no stale band to replay — nothing is loaded — so no hold), but
      // the fallback is NAMED (staleField + the staleFires count), never
      // silent: the device NEVER fires record-less (cSlm resident @0x1af740),
      // so a record-less fire is always a port-side gap worth counting.
      // [P6-C04] a host loop created with holdUnshownField waits here too (showFieldNeededMap).
      const recordLessNeed = lastMap !== null && !fieldRecords.has(lastMap) ? lastMap : null;
      if (recordLessNeed !== null) staleFires += 1;
      const fs = session.fieldState();
      // RunMapFirstScript reads Map+0x18 FIRST (@0x177a3c): an armed slot fires
      // RAW (@0x177a42-@0x177a44) whether or not the shown record is on hand;
      // only the slot==-1 leg needs a band (@0x177a70-@0x177a74 = the CURRENT
      // [Event+4] — by now the record is resident and the band is armed; the
      // only record-less fire left is the walker's never-loaded leg above (no
      // field shown, holdUnshownField off), named and counted).
      const armedSlot = fs.loaded && fs.firstScript >= 0;
      const via = fs.loaded && (lastMap === null || fs.fieldNo === lastMap) ? 'map-first' : (armedSlot ? 'map-first-slot' : 'show-field');
      const target = via === 'show-field' ? session.defOffsetState().defOffset : session.mapFirstScript().fired;
      const r = chaseCross(target, via);
      publishPrint();
      if (recordLessNeed !== null) return { ...r, from: st.block, staleField: recordLessNeed };
      return { ...r, from: st.block };
    }
    publishPrint();
    return { status, block, frame, waits: st.waits };
  }
  /** [P6-C05] the frame's non-script clocks, moved verbatim from tick(): the fan sprite clocks, the cover lane step
   *  with its art hold, and ProcSound. One call per loop tick, paused or not (tests/rop6-audio-mobile pins ProcSound
   *  once per tick). Returns the cover poll's pre-step snapshot for the busy branch. */
  function frameClocks() {
    // [p6-FA] MF3: the device never draws a wipe without its sprite — the cover's Init
    // loads the set synchronously (GameUtilDraw::SetSprite @0x1f4220: AddItemForLoading /
    // LoadItems @0x1f428c-@0x1f42ac) and the first GetImage loads the pixels in the same
    // frame (cGameImageSet::GetImage @0x24badc -> ReqImageLoadToSmartLoader @0x2427f0 =
    // AddItemForLoading(1) @0x242804 + LoadItems(1) @0x24280c, re-checked @0x24bb1e). The
    // port streams the art, so the lane waits (the device frame is blocked in that load)
    // until the host reports it resident; past the hold budget it runs, counted by name.
    fanTick(); // [p6-FAN] the sprite clocks (guest ticks; paint only reads)
    // [p6-FAN] gap 5: snapshot the cover poll BEFORE the step (the device poll
    // @0x19881a sees the pre-Update state; the 'cover' park below gates on this).
    const coverPreStepReleased = coverLane.released();
    const coverArt = !coverLane.busy() || artIsReady({ kind: 'cover' });
    coverArtWait = coverArt ? 0 : coverArtWait + 1;
    if (coverArt || coverArtWait > ROP6_FIELD_HOLD_FRAMES) {
      if (coverArtWait === ROP6_FIELD_HOLD_FRAMES + 1) artLate.cover += 1;
      const coverStep = coverLane.step(); // [p6-FA] one device frame of the cover object
      // [p6-FAN] gap 3: this step's wipe nudge stages for the TOP of next tick
      // (Draw_N shows pre-Update; latest wins — one step per tick anyway).
      if (coverStep && coverStep.nudge && fieldView) {
        coverNudgePending = { dx: coverStep.nudge.dx, dy: coverStep.nudge.dy, view: fieldView };
      }
    } else artHolds.cover += 1;
    // [p6-AU] ProcSound() @T 0x18e56c: ONE retrigger/volume-ramp step per guest frame, AFTER this frame's script
    // sound commands ran (IngameMain::Run calls it last, @T 0x1c776e) — the loop tick is the stepped 30 fps guest tick.
    audio?.tick?.(); // [p6-INT6] merge: aua's ProcSound step runs last, after the TL/fa blocks above
    return coverPreStepReleased;
  }
  /** [P6-C05] a frame under IsInGameEventPause. The Talent clock already ticked (paused). The script does not
   *  (RunOneTickImpl @0x198418 returns 0 at its head), so no op, no event, no park poll, no owed exchange, no
   *  ShowField moment and no verdict-model pump runs. A fire the paused clock produced (a pair outro, a restart-card
   *  colour-back end: sprite-group motions run on) stays queued in the session and is chased on the first unpaused
   *  frame, after session.tick, exactly where an unpaused frame chases it. */
  function pausedFrame() {
    lastEvents = [];
    netDue = [];
    frameClocks();
    publishPrint();
    return { status, block, frame, waits: session.waits(), paused: 'event' };
  }
  /** [P6-C05] the player's Cancel on the live Talent form (Talent::ActionCancelBut @0x1ad750), its
   *  PauseTextAndVoice(1) leg: gClEFont+0x3b = 1 and StopVoice = ChStopSound(2,0) @0x1abb8e (the channel-2 stop runs
   *  HERE, once) + [ET+0x24] = -1. The host then opens the restart CommonPop (form 3) and reports it through
   *  tick({eventPaused:true}) until the popup's close motion ends. Not in ROP6_PLAY_PLAYER_VERBS: it fires nothing. */
  function talentPauseTextAndVoice() {
    if (!talentUi) return { status: 'refused', why: 'no-talent-ui' };
    const r = talentUi.pauseTextAndVoice();
    if (r.refused) return { status: 'refused', why: r.refused };
    try { audio?.stopChannel?.(2, 0); } catch { /* best-effort */ }
    return { status: 'paused', stopVoice: true };
  }
  /** [P6-C05] Talent::PopCloseCB @0x1ab094: the host calls it when the restart popup's close motion ends
   *  (CommonPop::_sgPopBack__OnSpriteEnd m2 @0x1e0250: callbacks @0x1e0278/@0x1e0288, SetDead @0x1e029c), on the
   *  same host step that stops reporting eventPaused. Clears +0x3b only. */
  function talentPopClose() {
    if (!talentUi) return { status: 'refused', why: 'no-talent-ui' };
    talentUi.popCloseCB();
    return { status: 'resumed' };
  }

  // ---- player verbs (the ONLY things that release a tap wait) ----
  // [p6-AUA] MF1: PrintTalk::ProcPrint reads the [+0x11] advance flag (`ldrb r6,[r0,#0x11]` @T 0x1b1d74,
  // `cbnz r6` @T 0x1b1d76 — set by KeyProcPrint @T 0x1b1c5e-0x1b1c60 from the talk-panel release
  // EventTalk::_pnlTTalk__OnKeypress -> UIKeyPress @T 0x1b1c7c, and from auto mode @T 0x1b1d30) and calls
  // PrintTalk::StopVoice @T 0x1b1c00 (@T 0x1b1d88), which runs ChStopSound(2,0) @T 0x1b1c16 when the line's
  // voice [PrintTalk+0x24] != -1 (the `adds r3,#1; beq` @T 0x1b1c06-0x1b1c08) and always clears it
  // (`mov.w r3,#-1; str r3,[r4,#0x24]` @T 0x1b1c1a-0x1b1c1e); the VOICE tail (@T 0x18e1c4) releases the
  // duck. BEFORE the ack: the advance may print the next line, which re-stores [PrintTalk+0x24].
  function advanceText() {
    if (lineVoice >= 0) { try { audio?.stopChannel?.(2, 0); } catch { /* best-effort */ } }
    lineVoice = -1;
    session.advanceText(); status = 'running'; return publishAfterVerb('text');
  }
  function answerChoice(index) {
    const r = session.answerChoice(index);
    return publishAfterVerb(r === null ? `choice:${index}` : r);
  }
  /** [P6-C03] THE PLAYER'S select lane — one release-inside on answer row `row` (the host hit-tests the
   *  anchored _pnlTAns rows; a release over no row never reaches here: cflUi::ProcessInputEvent_Touch
   *  @0x23df7c -> @0x23dfde-e4 captures nothing). EventSelect::ChangeAnsMot (T @0x1b57b0) via the vm:
   *  an unhighlighted row only HIGHLIGHTS ("select_first_select", tail @0x1b5838); the highlighted row
   *  CONFIRMS ("select_second_select", tail @0x1b58b2) and starts the close — the branch fires in
   *  selectClosePass at verbFrame + ANS_OUT + TALKBACK_OUT. The host plays `sfx` (the device's
   *  PlayUISoundFx). A player touch ends the unattended chain itself (PH-01): it is deliberately NOT in
   *  ROP6_PLAY_PLAYER_VERBS, whose exhaustive ARGS table lives in tests/rop6-robust.test.js. */
  function releaseChoiceRow(row) {
    unattended = 0;
    const before = session.vmChoiceState();
    const r = session.releaseChoiceRow(row);
    let leg = null;
    if (r === null) {
      const after = session.vmChoiceState();
      leg = after.confirmLocked ? 'confirm' : 'highlight'; // the vm refuses a locked select, so a lock NOW is this release's confirm leg
      if (leg === 'confirm') {
        const T = ROP6_SELECT_MOTION_TICKS;
        // The release is input of the UI pass at the top of tick frame+1 (u1); the rows' ProcessTick #j runs
        // at the top of tick frame+j. Ans state 2 ends at #15 -> SetCloseMot (tick frame+15); _sgTalkBack is
        // ticked before the rows (cflUiContainer::ProcessTick @0x243450, child order) so its state-2 #1 is
        // frame+16 and its end (#9) frame+24 -> SelectAns(+0x31) @0x1b5978.
        selectClose = { row, start: after.start, verbFrame: frame, closeMotAt: frame + T.ANS_OUT, fireAt: frame + T.ANS_OUT + T.TALKBACK_OUT };
      }
    }
    const out = publishAfterVerb(r === null ? `choice-${leg}:${row}` : r);
    return { ...out, leg, sfx: leg ? ROP6_VM_SELECT_SFX[leg] : null, highlighted: session.vmChoiceState().highlighted, prevHighlighted: before.highlighted };
  }
  /** [P6-C03] the close in flight for painters/oracles: { row, verbFrame, closeMotAt, fireAt } | null. */
  function choiceClose() {
    return selectClose ? { row: selectClose.row, verbFrame: selectClose.verbFrame, closeMotAt: selectClose.closeMotAt, fireAt: selectClose.fireAt } : null;
  }
  /** [P6-C03] one UI pass of the close, at the top of tick() before timerPass (§1.1). A select that is no
   *  longer this close's (InitSelect ran — an expiry won — or a new op100 replaced the record) drops it;
   *  otherwise at fireAt the TalkBack motion-2 end fires: TalkBack_SpriteEnd @0x1b5954 -> SelectAns
   *  (ldrsb [+0x31]) @0x1b5970-78 = session.choiceTalkBackEnd(). Its select-answer event is chased after
   *  this tick's session.tick (the timer lane's shape). */
  function selectClosePass() {
    if (!selectClose) return;
    const c = session.vmChoiceState();
    if (!c.open || c.start !== selectClose.start || !c.confirmLocked || c.highlighted !== selectClose.row) {
      lastSelectClose = { ...choiceClose(), end: c.open ? 'superseded' : 'closed', frame };
      selectClose = null;
      return;
    }
    if (frame < selectClose.fireAt) return;
    const view = choiceClose();
    selectClose = null;
    const r = session.choiceTalkBackEnd();
    lastSelectClose = { ...view, end: r === null ? 'fired' : `refused:${r}`, frame };
  }
  function closePopup() { session.closePopup(); return publishAfterVerb('popup'); }
  // [p6-AS step 6] H-CA2: the pair rides through (confirm = [0x1f1] bool,
  // pressed = [0x1f0] s8 — the [0x220]/[0x224] close pair @0x18e7ce-7ec);
  // argless = the legacy tap release.
  function resolvePrintPopup(confirm = null, pressed = null) { session.resolvePrintPopup(confirm, pressed); return publishAfterVerb('printpopup'); }
  // [p6-AS step 6] H-CF1b/H-CF2: the talk-cell verbs the router's form-2/7/40
  // cells call (loop targets — the session owns the bytes). changeAutoMode
  // ALWAYS toggles (eor @0x15f5a0); openBacklog toggles auto AND opens the
  // backlog UI (StartBacklog @0x15f624); setStaffWord stores the PressStaff
  // speed (press 10 / release 5 @0x16352c); setStaff is the router's alias
  // (screens.js mountRoP6OnlySkipSurface calls loop.setStaff).
  // [p6-AU] SetSkip(1) cuts the voice first: ChStopSound(2,0) (O @0x15f38a-94, talkextras.js:259-267) — the release of the duck rides the stop
  // [p6-AUA] THEATER IngameEvent::SetSkip @T 0x1b0294: v != 0 -> ChStopSound(2,0) @T 0x1b02a8 then PlayUISoundFx(
  // "event_press_skip_btn") @T 0x1b02b2 (SET_03 id -1: silent, but its ChStopSound(1,2)/ChSetVol(1,vol,2) legs run on
  // the REAL FX slot 2), then [this+5] = v @T 0x1b02b6.
  function setSkip(v) { if (v) { try { audio?.stopChannel?.(2, 0); audio?.playUISound?.('event_press_skip_btn'); } catch { /* expected: headless audio host optional */ } sceneFx.typingFont.setInputTypingSkip(true); } session.setSkip(v); return publishAfterVerb('skip'); }
  function changeAutoMode(v) { const auto = session.changeAutoMode(v); return { ...publishAfterVerb('auto'), auto }; }
  function openBacklog() { session.openBacklog(); return publishAfterVerb('backlog-open'); }
  function closeBacklog() { unattended = 0; session.closeBacklog?.(); return publishAfterVerb('backlog-close'); }
  function setStaffWord(v) { sceneFx.staffSpeed = rop6StaffSpeedOf(v); const word = session.setStaffWord(v); return { ...publishAfterVerb('staff'), word }; }
  function setStaff(v) { return setStaffWord(v); }
  function resolveMono() { session.resolveMono(); return publishAfterVerb('mono'); }
  /**
   * [p6-W] SCREEN-LANE seam-park release (the costume screen's wire): the
   * engine releases an op246/247 (and 114/116/198/79/197) park through
   * GameScript::EndScript @0x1486bc — `strb.w 1,[r0,#0x36d]` @0x1486c4, the
   * same write NotifyResume @0x17794a / popup-OK make. A costume-screen answer
   * IS that resume, so the screen lane gets this explicit named verb: the park
   * its opcodes armed is released HERE, not silently. Only the net-family kinds
   * take it; a VERDICT kind (qte/talent/minigame) refuses BY NAME — this door
   * can never win a player verdict (trap #4).
   */
  function releaseSeamPark(kind = 'costume') {
    if (!ROP6_PLAY_NET_WAITS.includes(kind)) {
      return { released: false, refusal: `rop6-play-park-not-resumable:${String(kind)}` };
    }
    // [p6-AS step 8] the screen's resume runs the owed exchanges first
    // (usually none — the tick's busy branch already pumped them); an
    // owed popup refuses BY NAME until netPopupChoice answers it.
    const pumped = pumpNetParks();
    if (!pumped.released) {
      return { released: false, kind, frame, popup: pumped.popup ?? null, refusal: `rop6-net-popup-owed:${pumped.popup ? `${pumped.popup.kind}:task${pumped.popup.task}` : 'parked'}` };
    }
    session.resolveNet(); // @0x1486c4: [eng+0x36d] = 1 + drop armed net-family parks
    return { released: true, kind, frame };
  }
  function publishAfterVerb(v) {
    publishPrint();
    return { verb: v, status, block, frame, waits: session.waits() };
  }

  // ---- [p6-AC] the FIELD verbs (screen-tap -> object is the field lane's;
  // everything from the object id inward is here, over the session lanes) ----
  // [p6-AO] the loop remembers shown map records bounded by Pack 6's memory budget (MEM-09):
  // Map::ShowField loads the SHOWN map (@0x177a98-@0x177aba) and arms ITS band
  // (@0x177aca/@0x177ad2), so a ChangeMap cross swaps to resident records via LRU.
  const fieldRecords = new BoundedAssetCache({
    maxBytes: Math.floor(packMemoryBudget(6) * 0.12),
    maxEntries: 128,
    sizeOf: (entry) => (entry?.bytes?.byteLength ?? 0) + 4096,
  }); // map id -> { bytes, rec }
  // [p6-AS] the ShowField HOLD state (the map4 race fix — see the owed-cross leg).
  // [P6-C04] {map, frames[, art: true][, failed: {part, why}][, overdue: true]} | null:
  // `frames` counts this phase's held ticks (the record phase, then the art phase);
  // `failed` / `overdue` are present only while the hold is reported on the refusal
  // surface. staleFires counts record-less fires: since P6-C04 only the walker's
  // never-loaded leg (no field shown, holdUnshownField off) still produces one.
  let fieldHold = null;
  let staleFires = 0;
  /** The map id a ShowField moment must have resident before it fires: the
   *  armed map (lastMap, Map+8 @0x15f318 / @0x176428 / @0x17644e) when it is
   *  not the shown field — else null (nothing to await). With NO field shown
   *  at all there is no ShowField transition to await (a pre-field walk has
   *  no host fetch by construction — the browser always shows field 1 before
   *  any cross), so the round-6 stale leg fires immediately, exactly as before.
   *  [P6-C04] with opts.holdUnshownField (the host's record lane) the no-field
   *  case also names lastMap, so that first show holds for record and art like
   *  every other. */
  function showFieldNeededMap() {
    if (lastMap === null) return null;
    const fs = session.fieldState();
    if (!fs.loaded) return holdUnshownField ? lastMap : null; // [P6-C04] the host lane holds the first show too
    if (fs.fieldNo === lastMap) return null;
    return lastMap;
  }
  // [P6-C04] the host loader's verdicts per map id ({ part: 'record'|'art', why, frame }):
  // reported by the host (fieldLoadFailed) or seen here (record bytes that refuse). A
  // verdict never consumes the arm and never fires; it clears when the asset lands
  // (preloadFieldBytes / loadFieldBytes / the art predicate) or when the host retries.
  const fieldLoadFailures = new Map();
  function noteRecordRefused(map, why) {
    if (Number.isInteger(map) && map >= 0 && !fieldRecords.has(map)) fieldLoadFailures.set(map, { part: 'record', why: String(why).slice(0, 160), frame });
  }
  function clearRecordFailure(map) {
    const f = fieldLoadFailures.get(map);
    if (f && f.part === 'record') fieldLoadFailures.delete(map);
  }
  /** [P6-C04] THE LOAD-READY POLICY: one predicate for the tick's owed moment, the
   *  mapFirstScript verb and the host's entry pump. A ShowField moment for `map` may
   *  fire only when its record is resident (fieldRecords; cSlm::CreateField @0x2048a8
   *  returns NULL for a map absent from the record tree, @0x20494a) AND the host reports
   *  its art resident (artIsReady; the device loads the sets inside the same call,
   *  @0x203aaa/@0x203ab4, and the pixels at the first GetImage @0x24badc).
   *  Returns { map, record, art, ready, failure }: record 'resident'|'pending'|'failed';
   *  art 'resident'|'pending'|'failed', null while the record is not resident; failure
   *  { part, why, frame } | null. Asking about the art runs the host predicate (which is
   *  the host's own re-request lane). */
  function fieldLoadState(map) {
    if (!Number.isInteger(map) || map < 0) return { map, record: 'pending', art: null, ready: false, failure: null, refusal: `rop6-field-no-invalid:${String(map)}` };
    const fail = fieldLoadFailures.get(map) ?? null;
    const entry = fieldRecords.get(map);
    if (!entry) {
      const f = fail && fail.part === 'record' ? { ...fail } : null;
      return { map, record: f ? 'failed' : 'pending', art: null, ready: false, failure: f };
    }
    if (artIsReady({ kind: 'field', map, bytes: entry.bytes })) {
      if (fail) fieldLoadFailures.delete(map); // the art landed: its verdict is over
      return { map, record: 'resident', art: 'resident', ready: true, failure: null };
    }
    const f = fail && fail.part === 'art' ? { ...fail } : null;
    return { map, record: 'resident', art: f ? 'failed' : 'pending', ready: false, failure: f };
  }
  /** [P6-C04] One held tick of the owed ShowField moment (the tick's only hold leg):
   *  nothing fires and the arm stays armed (peeked, never consumed). A recorded loader
   *  failure, or a hold past ROP6_FIELD_HOLD_FRAMES ticks, is REPORTED on the refusal
   *  surface (status 'seam', refusal { kind: 'load', name, map, part, recoverable: true });
   *  the hold goes on, and the tick the record and the art are both resident fires the
   *  SAME target's band (the target is Map+8 = lastMap; no caller can name another). */
  function holdShowFieldMoment(need, ld) {
    const art = ld.record === 'resident';
    const part = art ? 'art' : 'record';
    if (!(fieldHold && fieldHold.map === need && !!fieldHold.art === art)) fieldHold = art ? { map: need, frames: 0, art: true } : { map: need, frames: 0 };
    fieldHold.frames += 1;
    if (art) artHolds.field += 1;
    delete fieldHold.failed;
    delete fieldHold.overdue;
    const out = { block, frame, holdField: need, holdFrames: fieldHold.frames, ...(art ? { holdArt: true } : {}) };
    if (ld.failure || fieldHold.frames > ROP6_FIELD_HOLD_FRAMES) {
      if (ld.failure) fieldHold.failed = { part: ld.failure.part, why: ld.failure.why };
      else fieldHold.overdue = true;
      status = 'seam';
      refusal = ld.failure
        ? { kind: 'load', name: `rop6-field-load-failed:${need}:${part}`, map: need, part, recoverable: true, why: `the host could not load map ${need}'s ${part}${ld.failure.why ? ` (${ld.failure.why})` : ''}; the ShowField moment stays owed (arm armed, nothing fired) and fires map ${need}'s band once the ${part} is resident; retryFieldLoad(${need}) re-asks the same target` }
        : { kind: 'load', name: `rop6-field-load-timeout:${need}:${part}`, map: need, part, recoverable: true, why: `map ${need}'s ${part} is still not resident after ${fieldHold.frames - 1} held guest ticks; the device never waits (Map::ShowField @0x1c9084 loads synchronously), so the port keeps holding and fires nothing until it lands` };
      publishPrint();
      return { status: 'seam', ...out, refusal };
    }
    publishPrint();
    status = 'running';
    return { status: 'running', ...out };
  }
  /** [P6-C04] The host's loader verdict for map `map`: its record (part 'record') or its
   *  art (part 'art') failed to fetch or decode. Recoverable by design: a held moment for
   *  that map reports it (rop6-field-load-failed) and keeps its arm; the asset landing,
   *  or retryFieldLoad(map), clears it. A record verdict for a resident record is refused.
   *  DELIBERATE DEVIATION for 'art' (the plan's recoverable-failure rule, design §0.3 item 8):
   *  the device draws the field without a sprite whose set failed (`cbnz r0` @0x203ab8) or a
   *  part whose image failed (GetImage NULL @0x24bb20-26) and still fires the band; the port
   *  holds instead and fires the same target once the art lands. */
  function fieldLoadFailed(map, { part = 'record', why = '' } = {}) {
    if (!Number.isInteger(map) || map < 0) return { recorded: false, refusal: `rop6-field-no-invalid:${String(map)}` };
    if (part !== 'record' && part !== 'art') return { recorded: false, refusal: `rop6-field-load-part-invalid:${String(part)}` };
    if (part === 'record' && fieldRecords.has(map)) return { recorded: false, map, part, refusal: `rop6-field-record-resident:${map}` };
    fieldLoadFailures.set(map, { part, why: String(why ?? '').slice(0, 160), frame });
    return { recorded: true, map, part, held: !!(fieldHold && fieldHold.map === map) };
  }
  /** [P6-C04] The host re-asks the SAME target after a failure or an overdue report: the
   *  verdict clears and the hold restarts its overdue count. The moment can still only fire
   *  Map+8's band (lastMap); the caller names no target. */
  function retryFieldLoad(map = fieldHold ? fieldHold.map : null) {
    if (!Number.isInteger(map) || map < 0) return { cleared: false, refusal: `rop6-field-no-invalid:${String(map)}` };
    const cleared = fieldLoadFailures.delete(map);
    const held = !!(fieldHold && fieldHold.map === map);
    if (held) { fieldHold.frames = 0; delete fieldHold.failed; delete fieldHold.overdue; }
    return { cleared, map, held };
  }
  /** [P6-C04] While a ShowField moment is held the device frame is blocked inside the load:
   *  IngameEvent::Proc's arm 1 -> SetIngameState(6) @0x1b626a -> LoadIngameState @0x1c8e3a ->
   *  Map::ShowField @0x1c8cfe -> RunMapFirstScript @0x1c90d6 is ONE synchronous chain, so no
   *  input pass runs between the drain and the band fire. No verb may fire or arm another
   *  script on the old field meanwhile: it would run before the owed band, and the band
   *  would then cut it short (fieldScreenTap's [p6-FA] MF3 rule, extended to every firing verb). */
  function heldVerbRefusal(verb) {
    if (!fieldHold) return null;
    return { refusal: `rop6-verb-held:${verb}:${fieldHold.map} (the ShowField load blocks the frame: Map::ShowField @0x1c9084 runs to RunMapFirstScript @0x1c90d6 inside one IngameMain::Run)`, held: fieldHold.map };
  }
  function makeFieldView(entry) {
    // AH handoff: the render/field.js view over the SAME record bytes; the
    // host's `sprites` map (setNo -> parsed set, incl. set 135 for the ring's
    // life) rides through. A malformed view leaves the SESSION lanes intact —
    // the bytes already passed the session reducer. [p6-AO round 13 step b]
    // the viewport is the DESIGN size (PP: a 390 px live surface widened map 7
    // to maxCam 1146; MoveField @0x2017e8-00 clamps against the 1280 viewBox).
    try { return createRoP6FieldView(entry.bytes, { fieldNo: entry.rec.fieldNo, viewW: ROP6_DESIGN_SIZE.w, viewH: ROP6_DESIGN_SIZE.h, sprites }); } catch { return null; }
  }
  /** Apply a shipped `slm.png/1_<index>.bin` record to the session as map
   *  `fieldNo` (arms the band like Map::ShowField @0x177ac4-@0x177ad4 — ONLY
   *  while unlocked). [p6-ID] index = createRoP6SlmResolver(0.bin).fileOf(id). */
  function loadFieldBytes(bytes, fieldNo) {
    if (!(bytes instanceof Uint8Array)) return { refusal: 'rop6-field-bytes-required (pass the Uint8Array of the record createRoP6SlmResolver names for this map id)' }; // [p6-ID]
    if (!Number.isInteger(fieldNo) || fieldNo < 0) return { refusal: `rop6-field-no-invalid:${String(fieldNo)}` };
    let rec;
    try {
      rec = rop6FieldRecord(bytes, fieldNo); // field.js fails CLOSED (RoP6FieldError); the loop names it, never throws
    } catch (err) {
      const refusal = `rop6-field-record-invalid:${err?.message ?? err}`;
      noteRecordRefused(fieldNo, refusal); // [P6-C04] a held moment for this map reports it (recoverable)
      return { refusal };
    }
    const r = session.loadField(rec);
    if (!r.refusal) {
      clearRecordFailure(fieldNo); // [P6-C04] resident now: a record verdict is over
      shownMaps.add(fieldNo);
      fieldRecords.set(fieldNo, { bytes, rec });
      lastSwap = { fieldNo, band: rec.band };
      // [p6-AO] AH handoff applied: the loop keeps the field.js VIEW over the
      // same record (live real rects via the pinned parent fold, hit bands,
      // the ring lane). The host's set map rides `opts.sprites`; without set
      // 135 the ring stays life-null (field.js names it) — never a crash.
      fieldView = makeFieldView({ bytes, rec });
      shownVia = 'direct'; // [p6-FA] MF3: no ShowField moment held this field's art (the host's paint waits instead)
      seedFansForSwap(fieldNo, false); // [p6-KFAN21] fresh clocks (between ticks: the next fanTick precedes the first paint)
    }
    return r;
  }
  /** [p6-AO] Register a shipped record WITHOUT showing it. The engine's
   *  `cSlm::LoadResourceData @0x1af740` loads the whole field table at boot —
   *  all `ROP6_SLM_FIELD_COUNT` 542 records live in the manager (`0.bin u32@0`
   *  — [p6-AS step 3] the old "names at +0x880 @0x1af78e" cite was wrong per
   *  gate AV1l: @0x1af78e is `ldr r3,[r6]`, no 0x880 immediate in that
   *  function) — so a ChangeMap cross can only ever show a RESIDENT record.
   *  This verb is that residency; the session lanes stay untouched until the
   *  ShowField moment swaps them (the owed-crossFire leg).
   *  [P6-C04] a refused record (bad bytes for this map id) is recorded as a
   *  recoverable verdict for the held moment; a valid one clears it. */
  function preloadFieldBytes(bytes, fieldNo) {
    if (!(bytes instanceof Uint8Array)) return { refusal: 'rop6-field-bytes-required (pass the Uint8Array of the record createRoP6SlmResolver names for this map id)' }; // [p6-ID]
    if (!Number.isInteger(fieldNo) || fieldNo < 0) return { refusal: `rop6-field-no-invalid:${String(fieldNo)}` };
    if (fieldRecords.has(fieldNo)) return { resident: true, already: true, fieldNo };
    let rec;
    try {
      rec = rop6FieldRecord(bytes, fieldNo); // fail-closed, named
    } catch (err) {
      const refusal = `rop6-field-record-invalid:${err?.message ?? err}`;
      noteRecordRefused(fieldNo, refusal); // [P6-C04] a held moment for this map reports it (recoverable)
      return { refusal };
    }
    fieldRecords.set(fieldNo, { bytes, rec });
    clearRecordFailure(fieldNo); // [P6-C04] resident now: a record verdict is over
    return { resident: true, fieldNo, band: rec.band, objects: rec.objects.length };
  }
  /** [p6-AO] The one ShowField record-swap leg, shared by tick's owed-cross
   *  moment and the mapFirstScript verb (both are only reachable BEHIND
   *  Map::ShowField @0x177ae6 in the engine): if an armed map (lastMap, the
   *  Map+8 @0x15f318 store the k:'map' event carries — or the EpiGoal arm's
   *  Map+8 @0x176428/@0x17644e) is NOT the session's current field and its
   *  record is resident, apply it: arms the record band while unlocked
   *  (@0x177ac4 cbnz; @0x177ad2 ldr [r3,#0x20]; @0x177ad4 SetScriptOffset),
   *  and follows the live field view. true = swapped. */
  function showFieldSwap(fromTick = false) {
    if (lastMap === null) return false;
    const fs = session.fieldState();
    if (fs.loaded && fs.fieldNo === lastMap) return false;
    const pend = fieldRecords.get(lastMap);
    if (!pend) return false;
    const sw = session.loadField(pend.rec);
    if (sw.refusal) return false;
    shownMaps.add(lastMap);
    fieldView = makeFieldView(pend);
    shownVia = 'moment'; // [p6-FA] MF3: the moment held until the host reported this field's art resident
    lastSwap = { fieldNo: lastMap, band: pend.rec.band };
    seedFansForSwap(lastMap, fromTick === true); // [p6-KFAN21] fresh clocks (mid-tick: this tick paints them)
    return true;
  }
  /** The collision tap from the object id inward: uid -> GetScriptNumber
   *  (record u32@+0x2c @0x1ad58d, gated @0x1ad579) -> RunEventScript(no, 0)
   *  @0x1aca80 fires no + [Event+4]; the loop chases the fired id. */
  function fieldTap(opts = {}) {
    const holdStop = heldVerbRefusal('field-tap'); // [P6-C04]
    if (holdStop) return { fired: null, ...holdStop };
    const r = session.fieldTap({ ...opts, objects: liveEventables() }); // [p6-FA] MF4: the live object list (null = record list)
    if (r.refusal) return r;
    chaseCross(r.fired, `field-tap:${opts.objectId}`);
    return { ...r, block: r.fired, frame };
  }
  /** [p6-AO] A SCREEN-COORDINATE field tap — the FULL engine leg:
   *  `roP6FieldTapResolve` runs ContainerBase::HitTest @0x1aaf58 (table-order
   *  first hit, the leaf band @0x1ad69e/@0x1ad6aa, sprite live rects
   *  @0x1adfd4) AND arms the touch-effect ring exactly where
   *  `__InputProc_Collision` @0x1aca6c/@0x1aca94/@0x1aca9a/@0x1acaa8/@0x1acabc
   *  arms it; the resolved record uid then feeds the fire lane of
   *  fieldTap above (the fire operand is the RECORD's u32@+0x2c via
   *  GetScriptNumber @0x1ad58d — the AK-gate4 reading of [obj,#0x14] as
   *  PRESS COORDINATE, not script number, is what this leg encodes).
   *  Pan/shake never route into the camera here (AH rule: the camera moves
   *  only through roP6FieldCameraFocus). */
  function fieldScreenTap(x, y) {
    if (!fieldView) return { refusal: 'rop6-screen-tap-no-field (loadFieldBytes first — cSlmObj_Field::__InputProc_Collision runs on the SHOWN field)' };
    if (!Number.isFinite(x) || !Number.isFinite(y)) return { refusal: `rop6-screen-tap-bad-point:${String(x)},${String(y)}` };
    // [p6-FA] MF3: during a ShowField hold the device frame is blocked inside the load —
    // no InputProc runs on the OLD field (the touch reaches the next frame's field). The
    // port drops it BY NAME instead of deferring it (rop6-fa-hold-tap-dropped).
    if (fieldHold) return { fired: null, objectId: null, ring: null, refusal: `rop6-screen-tap-held:${fieldHold.map} (the ShowField load blocks the frame)` };
    // [p6-FA] MF4: HitTest @0x203e54 tests the LIVE object (visible byte + live action areas)
    const r = roP6FieldTapResolve(fieldView, { x: x | 0, y: y | 0 }, { sprites: sprites || undefined, live: liveOf });
    const ring = fieldView.touchEffect ? { kind: fieldView.touchEffect.kind, life: fieldView.touchEffect.life } : null;
    if (!r.resolved) return { fired: null, objectId: null, ring, refusal: r.refusal ?? 'rop6-screen-tap-miss' };
    const hit = r.resolved;
    if (!hit.fires) return { fired: null, objectId: hit.uid, ring, refusal: null, noEvent: true };
    const t = session.fieldTap({ objectId: hit.uid, objects: liveEventables() }); // [p6-FA] MF4
    if (t.refusal) return { fired: null, objectId: hit.uid, ring, refusal: t.refusal };
    chaseCross(t.fired, `field-tap:${hit.uid}`);
    return { ...t, objectId: hit.uid, ring, block: t.fired, frame };
  }
  /** [p6-AO round 13] The field-camera drag-pan — T
   *  `cSlmObj_Field::__InputProc_Drag` @0x201a01 → `__ScrollProc` @0x2018a1.
   *  (dx,dy) is the VIEW displacement in design px and the verb IS
   *  `MoveField(dx,dy)` @0x2017b1 (cam -= d in device sign == port cam += d):
   *  the finger vector negated (content follows the finger — the Y follow is
   *  inline `sb += curY-lastY` @0x201986-90, the X follow sign is the @0x2019f2
   *  fallback `[sp+4]=curX-lastX` added @0x2019cc, the X edge zones push
   *  +/-(200-anchor)/10 @0x2018d0-f6/@0x201958-72 revealing the finger's side).
   *  The clamp window is MoveField's @0x2017e8-00 ([view-field,0] in device
   *  sign == [0,field-view] port-side, 0 when the field is smaller — modelled
   *  by clampRoP6Cam, the single writer below per the AH rule). Scroll-lock
   *  needs no model: `SetFieldScrollLockState` @0x2044d4 and
   *  `IsEnabledScrollLock` @0x201890 have zero T xrefs (dead). Returns the
   *  clamped `{cam:{x,y}}`. */
  function fieldPan(dx, dy) {
    if (!fieldView) return { refusal: 'rop6-pan-no-field (loadFieldBytes first — __ScrollProc runs on the SHOWN field)' };
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return { refusal: `rop6-pan-bad-delta:${String(dx)},${String(dy)}` };
    const cam = roP6FieldCameraFocus(fieldView,
      fieldView.cam.x + fieldView.viewW / 2 + dx,
      fieldView.cam.y + fieldView.viewH / 2 + dy);
    return { cam: { ...cam } };
  }
  /** RunMapFirstScript @0x177a28 (the ShowField tail): slot -1 fires the armed
   *  offset as the absolute id (@0x177a70-@0x177a74 — the leg that carries the
   *  hub blocks, which have no op3 caller); an armed slot fires raw and clears.
   *  [p6-AO] Every real reach of RunMapFirstScript is BEHIND Map::ShowField
   *  (@0x177ae6 tail), and ShowField loads the SHOWN map first (@0x177aba) and
   *  arms its record band while unlocked (@0x177ac4-@0x177adc) — so the verb
   *  applies the record swap for the armed map before it reads the slot.
   *  [P6-C04] the verb holds exactly like the owed tick (fieldLoadState): with the armed
   *  map's record or art missing (on either the armed-slot leg or the band leg), it returns
   *  named-pending ({pending, map, record|art: true[, failed]}) and changes nothing; the host
   *  re-runs it when the asset lands. A fire while the tick holds the moment consumes that
   *  moment. ([p6-AS] was: it fired at once, and a record-less band fire was the stale fire.) */
  function mapFirstScript() {
    const need = showFieldNeededMap();
    // [P6-C04] THE VERB HOLDS LIKE THE TICK (one load-ready policy, fieldLoadState). The
    // device's ShowField finishes the record and art load before RunMapFirstScript
    // (cSlm::ShowField `bl` @0x1c90aa, the band read @0x1c90c2, the tail @0x1c90d6), so the
    // verb neither swaps nor fires while either is missing: named-pending and side-effect-free
    // ({pending, map, record|art: true[, failed: {part, why}]}; the arm stays armed, no counter
    // moves). The host re-runs the SAME verb once the asset lands ([p6-FA8B] owed entry pump).
    // Both the armed-slot leg (Map+0x18 >= 0 fires RAW @0x1c902c-34) and the band leg
    // (Map+0x18 < 0 @0x1c9060-64) sit inside RunMapFirstScript @0x1c9018, downstream of
    // cSlm::ShowField @0x1c90aa, so both wait for the target record and art.
    if (need !== null) {
      const ld = fieldLoadState(need);
      if (!ld.ready) {
        const part = ld.record === 'resident' ? 'art' : 'record';
        return { pending: true, map: need, [part]: true, ...(ld.failure ? { failed: { part: ld.failure.part, why: ld.failure.why } } : {}), block, frame };
      }
    }
    lastExitArm = 0; // [p6-SF2] XS-G10: a Continue/load re-entry resets the one-shot (the startBlock rule — a stale arm must never exit the new scene)
    showFieldSwap(); // the @0x177a94/@0x177aba/@0x177ad2 leg, once per shown map
    const r = session.mapFirstScript();
    if (r.refusal) return r;
    chaseCross(r.fired, r.via);
    // [P6-C04] the verb's fire IS the owed ShowField moment (one Map::ShowField, one
    // RunMapFirstScript, the arm cleared after it, `strb` @0x1b6248): a moment the tick was
    // holding is consumed here, or the next tick would fire the band a second time.
    if (fieldHold) { fieldHold = null; session.consumeIngameArm(); }
    return { ...r, block: r.fired, frame };
  }
  /** The live verdict surface for the painter/host: kind, phase, plan ops
   *  (dim + set-225/155/145 sprites), and the verdict byte. */
  function verdictState() {
    return {
      qte: verdicts.qte ? { kind: verdicts.qte.kind(), verdict: verdicts.qte.verdict(), plan: verdicts.qte.plan(), spec: verdicts.qteSpec ?? null, state: verdicts.qte.state } : null,
      talent: verdicts.talent ? { beat: verdicts.talent.state.beat, stages: verdicts.talent.state.stages, resolved: verdicts.talent.state.resolved, plan: verdicts.talent.plan(), shadow: talentShadow } : null, // [p6-AS step 5] H-BB3: shadow = the +0x274 mirror (additive field; the machine persists across blocks now)
      minigame: verdicts.minigame ? { game: verdicts.minigame.state.game, done: verdicts.minigame.state.done, refused: verdicts.minigame.state.refused ?? null } : null,
    };
  }

  // ---- offline save: the flag store is the whole point of the port ----
  // GameSwitch::SaveDData @0x153ad5 memcpy's the event-bit table verbatim (round 2
  // proved a script-set bit survives a save/reload byte-identically), so persisting
  // boot.gameSwitch through `writeRoP6Save` is the autosave op114 is for. The engine
  // persists no script PC, so the port stores its own position blob (block/frame)
  // alongside — save.js treats that blob as opaque and only round-trips it.
  function positionBytes(extra = {}) {
    // [p6-CT] the countdown rides the position blob (EventTimer::SaveTimerData
    // @0x1b3918 is inside GameUtilSave::SaveDData @0x1eff68, every D write):
    // `timer` = {initialMs, remainingMs, show, script} x3, absent when no slot
    // is armed (the device's all -1 payload). pauseFirst:false — timer.js.
    // [p6-FAN] gap 4: the device's save[0] cover level (GetEffectSaveData
    // @0x1a64b8: busy ? level : 0xff) + the exact lane state as a PORT extension
    // (the port's same-tick release routinely saves mid-wipe, unreachable on
    // the device; Coverd-alone would strand the player behind black — FAN1 §2.4).
    // [p6-INT6] merge: both carries ride the blob (CT timer + FAN cover).
    const t = timer.saveData(frame, { pauseFirst: false });
    return new globalThis.TextEncoder().encode(JSON.stringify({
      block, frame, clear: ROP6_PLAY_CLEAR_COLOR, ...(t ? { timer: t } : {}), cover: coverLane.saveLevel(), coverSnap: coverLane.snapshot(), ...extra,
    }));
  }
  /** [p6-FAN] gap 4: Continue inside a cover (SetEffect_bySaveData @0x1a6ba4):
   *  an exact snapshot restores exactly (rest AND mid-wipe); a bare level >= 0
   *  coverds (PlayEffect_Coverd @0x1a68dc: instant sub-20 rest); -1/absent =
   *  idle. Never throws (a corrupt carry restores nothing). Exported for the
   *  app's resume hunk (browser Continue reads the save itself). */
  function restoreCoverSnap(pos) {
    try {
      if (!pos || typeof pos !== 'object') return false;
      // A Continue re-shows a FRESH field at the record origin (the device's
      // ShowField makes a fresh object too): no staged nudge survives, and the
      // drift the wipe had banked is gone — device-true for fresh objects.
      coverNudgePending = null;
      if (pos.coverSnap) return coverLane.restore(pos.coverSnap);
      if (pos.cover !== undefined && pos.cover !== null && (pos.cover | 0) >= 0) return coverLane.coverd(pos.cover | 0);
    } catch { /* a corrupt carry restores nothing — never fail the boot over a save */ }
    return false;
  }
  // [p6-AS step 8] the server snapshot rides the envelope's `srv` field:
  // every store write syncs gs.netServer first (serialize() is a pure
  // JSON stringify — never throws on the module's own state).
  function syncNetServer() {
    session.gameSwitch.netServer = net.serialize();
  }
  // [p6-INT4] INT4b: the session refusal the safe storage latched (null on a
  // persisting store; 'storage-denied'/'storage-full' on a memory session).
  // A raw store (unit tests, pre-RB callers) has no such property: persisting.
  function storageSessionRefusal() {
    try {
      const r = storage ? storage.rop6MemoryRefusal : null;
      return typeof r === 'string' && r ? r : null;
    } catch { return null; }
  }
  // [p6-INT4] INT4b: every LANDED save says whether it persists. A memory
  // session lands the write AND names the session refusal (saved:true,
  // persistent:false, refusal set) — the loop never stays silent either way.
  function withSessionPersistence(result) {
    const mem = storageSessionRefusal();
    result.persistent = mem === null;
    if (mem !== null) result.refusal = mem;
    return result;
  }
  function persistStore(extra) {
    syncNetServer();
    // [P6-C01] the native Save case (GameUtilSave::Save @0x1f0c20 tbb
    // @0x1f0c48) rides every write explicitly: an explicit saveCase wins;
    // the option write is Save(3) (OptionMenu::__SaveOptionData
    // @0x1cb9e6), the op116 shape (auto:false, no via) is Save(2)
    // @0x19b994 (the op198 Save(2) @0x19b584 rides the same shape, P6-C10),
    // a chapter clear is Save(0) @0x198c8e, and a net leg
    // without a named case falls back to Save(2) (net.js passes the real
    // case per leg). A-only cases merge only their A slots into the
    // stored envelope and leave its D checkpoint untouched (save.js).
    const { saveCase: caseArg, saveASlots: slotsArg, ...rest } = extra ?? {};
    const saveCase = Number.isInteger(caseArg) ? caseArg
      : Array.isArray(slotsArg) ? undefined
        : rest?.via === 'opt' ? 3
          : rest?.via === 'chapter-clear' ? 0
            : (rest?.auto === false && (rest?.via === null || rest?.via === undefined)) ? 2
              : rest?.via === 'net-leg' ? 2
                : undefined;
    // [p6-AO round 10] the live inventory rides `inv` (27 bytes,
    // Item::SaveInven @0x14def0's shape; null when fresh-empty keeps the
    // key absent — the device persists it in the D per-slot span
    // (SaveDData @0x19be78, after the 2xi32 @0x19be50-6e, before the name
    // prep @0x19b884/@0x155684 + 0x80 memcpy @0x19be98); the port's D does
    // NOT mirror the full native D layout, so the envelope carries it.
    // [p6-KINV] ...except on an A-lane write, which must not touch the D Item
    // span (OptionMenu case 3 @0x1cb9f2, op116 case 2 @0x1f0cb0, and the T37
    // net leg's Save(7)+Save(6)+Save(9) @0x1ee360-0x1ee37c all write A only: the D file
    // keeps its span, so the envelope carries the STORED span forward
    // verbatim; a D write — op114 autosave / explicit / manual, cases
    // 0/1 — carries the LIVE span, the map/vars precedent below).
    const inv = ((rest?.auto === false && rest?.via == null) || rest?.via === 'opt' || rest?.via === 'net-leg')
      ? (storage ? readRoP6SaveInvTail(storage, session.gameSwitch.epiNum) : null) // [P6-C09] the live episode's D file (per-episode record)
      : session.inventorySave();
    // [p6-TLC] F1: op116 is A-only on device (Save case 2 @0x1f0cb0 =
    // SaveAData(3)+SaveAData(6), no D write — op116 case @0x19b990-9c) so it
    // must not arm or invent the D tail's Map leg: carry the STORED leg
    // forward instead of the live Map+8 (op116 <=> auto:false with no via —
    // autosave's script-save shape; op114/manual/explicit keep RS's rule).
    // In band 267 the live leg is {243,-1} (dead 243000 stub) while the stored
    // leg is the last op114's (map 267 → 267000 → session replay, the device).
    const map = (rest?.auto === false && rest?.via == null)
      ? (storage ? readRoP6SaveMapTail(storage, session.gameSwitch.epiNum) : null) // [P6-C09] per-episode record
      : mapLegForWrite(); // [p6-RS] the D tail's Map leg (SaveDData @0x1eff7c/@0x1eff8e)
    const vars = varsLegForWrite(rest); // [p6-SF2] the D span's script bank (SaveScpVariable @0x18ec85)
    // [p6-INT6] merge: TLC map discriminator (HEAD) + SF2 vars leg (same discriminator shape, disjoint keys — V-SF2 claim 9: no conflict)
    // [P6-C01] the resolved Save case (or a multi-Save leg's A-slot list)
    // dispatches the write in save.js; A-only cases ignore the
    // position/tails computed above and carry the stored ones forward.
    const keys = writeRoP6Save(storage, session.gameSwitch, positionBytes(rest), Date.now(), { ...(inv ? { inv } : {}), ...(map ? { map } : {}), ...(vars ? { vars } : {}), ...(saveCase !== undefined ? { saveCase } : {}), ...(Array.isArray(slotsArg) ? { saveASlots: slotsArg } : {}) });
    rbNoteSaved(); // [p6-RB] PH-14: a landed save outranks the current block-start snapshot
    return withSessionPersistence({ saved: true, keys, block, frame, map, ...rest }); // [p6-INT4] INT4b
  }
  // [p6-RS] THE MAP SINGLETON'S WORDS, port side. lastMap IS Map+8 (the
  // k:'map' ChangeMap store @0x1b022c, the StartGame arm @0x1c79da, and the
  // continue restore below = LoadDData @0x1f0398); unarmed it is -1 (Map::Init
  // @0x1c780e). Map+0xc is -1 on every shipped path: ChangeMap's three
  // THEATER callers pass r2 = -1 (@0x19ab92, @0x19abbe, @0x19b93e), the
  // StartGame arm stores -1 (@0x1c79e2), and the only other writer —
  // ShowSubField's SetMapInfo (@0x1c7a4c/@0x1c7a8e) — runs only from T
  // op238/op239 (GameScript cases @0x19a890/@0x19a8ae), which ship ZERO
  // commands (census, RS1 §2).
  function mapTail() {
    return { id: lastMap !== null ? lastMap : -1, sub: -1 };
  }
  /** [p6-RS] The Map leg a store write carries. GameUtilSave::Save @0x1f0c20
   *  writes the D file (and its Map words) only in case 0 (SaveDFile(11,epi)
   *  + A{3,4,6} @0x1f0c82-@0x1f0caa) and case 1 (SaveDFile(slot) @0x1f0c56-
   *  @0x1f0c6a); of its 35 callers only FOUR pass those cases, all IN-SCENE:
   *  GameScript::SetSwitchClear @0x198c96 (r1 = #0 @0x198c8e), the two
   *  SetThreadFunc save ops @0x19b9de (#0 @0x19b9d0) / @0x19b97e (#1
   *  @0x19b964), and InGameMenu::SaveNetCB @0x1c9eb8 (r1 = r2 = 0 on its
   *  success leg); the other 31 (OptionMenu @0x1cb9f2, the ScreenRate exit
   *  @0x1cf6d8, the network legs, the menus) pass A-lane cases 2-9 and leave
   *  the D file untouched. The port rewrites the whole envelope on every
   *  write, so: an armed Map+8 is written; with none armed in this process
   *  the STORED words are carried forward verbatim (the D file the device
   *  would not have rewritten); a pre-RS envelope has none and stays legacy
   *  (never an invented map). */
  function mapLegForWrite() {
    if (lastMap !== null) return { id: lastMap, sub: -1 };
    return storage ? readRoP6SaveMapTail(storage, session.gameSwitch.epiNum) : null; // [P6-C09] the file this write rewrites
  }
  /** [p6-SF2] The script bank a store write carries. SaveDData @0x1eff58
   *  calls SaveScpVariable on EVERY D write, so op114 / explicit / net-leg
   *  / chapter-clear writes carry the LIVE bank. op116 is A-only (TLC-F1:
   *  no D span is rewritten), so an op116-shape write (extra.auto === false
   *  with no via — autosave's script-save shape) carries the STORED bank
   *  forward verbatim (TLC's op116 rule, applied to vars; a pre-SF2
   *  envelope has none and the key stays absent, never an invented bank).
   *  [p6-KINV] the options write is A-only too (OptionMenu case 3 @0x1cb9f2,
   *  SaveAData only — the D file keeps its bank), so via 'opt' carries the
   *  STORED bank forward as well (a hub ScreenRate/options write over a
   *  reloaded save must not wipe the bank the next Continue restores). The
   *  T37 net leg's Save(7)+Save(6)+Save(9) @0x1ee360-0x1ee37c is A-only too, so via
   *  'net-leg' carries the STORED bank forward as well (a boot-login exchange
   *  over a progress file must not wipe the bank either). */
  function varsLegForWrite(extra = {}) {
    if (extra && ((extra.auto === false && (extra.via === null || extra.via === undefined)) || extra.via === 'opt' || extra.via === 'net-leg')) {
      return storage ? readRoP6SaveVarsTail(storage, session.gameSwitch.epiNum) : null; // [P6-C09] per-episode record
    }
    return session.scriptVarsSave();
  }
  /** [p6-RS] THE DEVICE CONTINUE (record RS1-resume.md). Both Continue legs
   *  call StartGame with newGame 0 — EpisodeMenu mode 5 (@0x1db170 /
   *  @0x1da70a) -> `bl StartGame` @0x1d9a10 (r1 = #0 @0x1d9a0c), MainMenu
   *  @0x1e2d4e (r1 = #0 @0x1e2d3a) — so StartGame SKIPS the map arm (`cmp
   *  r7,#0; bne` @0x1c8ea0-a2), runs Load(save, 1, ...) @0x1c8ed4 -> case 1
   *  @0x1f0dd2 -> LoadDFile @0x1f0e08 -> LoadDData restores Map+8/+0xc
   *  (@0x1f0398/@0x1f03b2), then SetIngameState(5) @0x1c8ee0 ->
   *  LoadIngameState case 5 @0x1c8cec: Map::ShowField @0x1c8cfe +
   *  Item::InitCursorValue @0x1c8d08. ShowField @0x1c9084 shows Map+8 (its
   *  itte @0x1c9096 picks (Map+8, -1) while Map+0xc == -1; cSlm::ShowField
   *  @0x1c90aa — the camera comes from the field object's own position,
   *  GetPosition @0x204a26 + vtbl+0x2c @0x204a34: NO camera is saved), arms
   *  the shown record's band (+0x20) while [Event+8] is clear (cbnz
   *  @0x1c90b6, SetScriptOffset @0x1c90c4, strb 0 @0x1c90cc), and tail-calls
   *  RunMapFirstScript(0) @0x1c90d6: slot [Map+0x18] == -1 -> RunEventScript
   *  (0, 0) @0x1c9064 -> RunSavedScriptNum adds [Event+4] (@0x1c8f80-82) =
   *  the BAND script; an armed slot fires raw (@0x1c9034). `restoreOnly`
   *  stops after the Map+8 restore (the episode entry's own fireStart then
   *  runs the same ShowField moment through mapFirstScript). A tail the
   *  port cannot show refuses BY NAME (the host then resumes the legacy
   *  way): an inner field (Map+0xc != -1: cSlm::ShowField(Map+0xc, Map+8,
   *  [Map+0x10], [Map+0x14]) shows a parent + inner pair the port has no
   *  view for), or a negative map. A record not yet resident returns
   *  { pending } so the host can land the fetch first (the device's records
   *  are resident from boot; the port fetches). */
  function continueSaved(tail, { restoreOnly = false, inv } = {}) {
    if (!tail || !Number.isInteger(tail.id) || !Number.isInteger(tail.sub)) return { refusal: 'rop6-continue-no-map-tail' };
    if (tail.sub !== -1) return { refusal: `rop6-continue-inner-field-unmodelled:${tail.id}/${tail.sub} (Map+0xc != -1: ShowField @0x1c9096 would show parent ${tail.sub} + inner ${tail.id}; no shipped command arms an inner field)` };
    if (tail.id < 0) return { refusal: `rop6-continue-map-negative:${tail.id} (Map+8 never armed — Map::Init @0x1c780e stores -1)` };
    lastMap = tail.id; // LoadDData `str r0,[r7,#8]` @0x1f0398
    fieldHold = null; // a menu entry is a new scene (the startEpisode precedent)
    selectClose = null; // [P6-C03] a menu entry drops any close in flight
    // [p6-KINV] LoadDData's Item leg (Item::LoadInven THEATER @0x19e75c, called
    // from LoadDData @0x1f03b8 after the Map words): [P6-C02] the host Continue
    // restores the Item leg in `loadCheckpoint` (Load case 1) and passes no
    // `inv`; an `inv` passed here restores it (the kinv contract). A corrupt
    // carry refuses with the session untouched (installRoP6Save already
    // fail-closes corrupt to null, so a non-null carry is always 27 valid bytes).
    if (inv !== undefined && inv !== null) restoreInventory(inv);
    // The new scene starts at restore time on BOTH legs (the episode leg's
    // fireStart only fires the ShowField moment): the per-scene counters, the
    // TL no-form stop, and the item cursor.
    chases = 0; // StartGame's SetIngameState(5) begins a NEW scene (the per-scene tripwire, startEpisode's precedent)
    unattended = 0; // [p6-INT3] RB x RS: a scene start begins a fresh unattended chain (startBlock's rule, PH-01)
    talentUiStop = null; // [p6-INT3] TL x RS: the new scene clears TL's no-form stop (startBlock/startEpisode's rule) ...
    talentSceneOpened = false; // [p6-INT3] ... and its opened-form mark, so a no-form talent op of THIS scene stops BY NAME
    session.initItemCursor(); // LoadIngameState case 5 @0x1c8d08 (Item::InitCursorValue THEATER @0x19e1fc)
    const fs = session.fieldState();
    const resident = fieldRecords.has(tail.id) || (fs.loaded && fs.fieldNo === tail.id);
    if (restoreOnly) return { restored: true, map: tail.id, resident };
    if (!resident) return { pending: true, map: tail.id };
    const r = mapFirstScript(); // ShowField @0x1c9084 -> record swap + band arm -> RunMapFirstScript @0x1c90d6
    const shown = session.fieldState();
    return { ...r, map: tail.id, fieldNo: shown.fieldNo, band: shown.band };
  }
  /** [P6-C09] THE CONTINUE'S D FILE. Load case 1 @0x1f0dd2 ends in LoadDFile(11, ldrsb [GS+0xa])
   *  @0x1f0dfe-0x1f0e08 -> GameUtilSave::LoadDData @0x1f0260 -> GameSwitch::LoadDData (bl @0x1f035c
   *  -> 0x1a4f58): the selected episode's GameSwitch payload (the event bits etc.) replaces the live
   *  store's. The episode word is what Load case 1 leaves: LoadKData's [GS+0xa] (@0x1a26c8) on the hub
   *  leg (Load(1,-1)), SetCurEpisodeIdx(epi) (@0x1f0df4) on the row leg (Load(1,row)). Nothing else
   *  here: InitNonSaveGameData, the K install, the init-mode leg and the vars/inv rules are Load
   *  case 1's other legs (RS/SF2/KINV keep theirs). `bytes` = the record's decoded D payload
   *  (readRoP6Save().dBytes). A corrupt payload refuses by name with the live store untouched.
   *  [P6-C02] the host legs use `loadCheckpoint`; this GameSwitch-payload-only seam stays for the C09 tests R2/R4. */
  function loadSavedD(bytes, { epi = null } = {}) {
    if (!(bytes instanceof Uint8Array) || bytes.length === 0) return { loaded: false, skip: 'rop6-continue-no-d-file' };
    try {
      loadRoP6DData(createRoP6GameSwitch({ patchPolicy }), bytes); // dry run: never a half-written live store
    } catch (err) {
      return { loaded: false, refusal: `rop6-continue-d-corrupt:${String(err?.message ?? err).slice(0, 80)}` };
    }
    loadRoP6DData(session.gameSwitch, bytes);
    if (Number.isInteger(epi)) session.setCurEpisodeIdx(epi);
    return { loaded: true, bytes: bytes.length, epi: Number.isInteger(epi) ? epi : null };
  }
  /** [P6-C02] GameUtilSave::InitDData @0x1efe10: the LoadDData init leg (@0x1f0274-0x1f0276 -> @0x1f03e4) and the
   *  Load case 0 tail (b.w @0x1f0d94). InitSaveDGameData @0x1efe1a, InitScpVariable @0x1efe24, InitTimer(-1)
   *  @0x1efe34, Item::Init @0x1efe40 (InitCursorValue + InitInven), ClearEffectList @0x1efe50. */
  function initDData() {
    const r = session.gameSwitch.initSaveDGameData();
    session.scriptVarsLoad(null); // 32 globals = 0 (@0x18ec34)
    timer.init(-1); timerHud = false; // InitTimer(-1) @0x1b36e4
    session.inventoryLoad(null); // InitInven @0x19e184: 9 x (-1, 0)
    session.initItemCursor(); // InitCursorValue @0x19e1fc
    coverLane.reset(); coverNudgePending = null; // ClearEffectList @0x1a6290 (the port's one effect object; P6-C74 owns the rest)
    rop6ResetSceneFx(sceneFx);
    rop6SyncAudioVib(audio, session.gameSwitch);
    return r;
  }
  /** [P6-C02] U1: GameUtilSave::Load case 0 @0x1f0d7e, the load every StartGame(new=1) runs (Load(sxtb(new^1))
   *  @0x1c8eba-0x1c8ed4; EpisodeMenu's one new=1 site @0x1d99b0 = NewStart, mission row and side row Start):
   *  InitNonSaveGameData(1) @0x1f0d88, then InitDData (tail b.w @0x1f0d94). [GS+0xa] is already the new episode
   *  (StartGame's SetCurEpisodeIdx @0x1c8f2e runs before the Load), so InitCurBigGoal(1) clears ITS bigGoal word. */
  function newGameLoad() {
    saveLocked = 0; // strb 0,[GameUtilSave+0x36] @0x1a43fe
    session.gameSwitch.initNonSaveGameData(true); // r1 = 1 @0x1f0d80: + ReturnScriptCosData per char @0x1a441c-0x1a4432
    return initDData();
  }
  /** [P6-C02] THE CHECKPOINT INSTALL: GameUtilSave::Load case 1 @0x1f0dd2, the one path every Continue
   *  (EpisodeMenu Load(1,row) @0x1d9a10, MainMenu Load(1,-1) @0x1e2d4e) and the in-game Load (Load(1,-1,-1)
   *  @0x1c9e0e) takes:
   *   1. InitNonSaveGameData(0) @0x1f0dde;
   *   2. LoadAData(3) @0x1f0de6 -> LoadKData @0x1a2688 (every K span; [GS+0xa] = K header #2 @0x1a26c8);
   *   3. epi != -1 -> SetCurEpisodeIdx(epi) @0x1f0df4;
   *   4. LoadDFile(11, ldrsb [GS+0xa]) @0x1f0dfe-0x1f0e08: no file -> zeroed buffer @0x1f04d0-0x1f04ec -> slot bit
   *      clear (GetBitSwitch @0x1f049e) -> InitDData @0x1f03e4; else LoadDData: GameSwitch::LoadDData @0x1f035c,
   *      LoadScpVariable @0x1f036a, LoadTimerData @0x1f0378, Map+8/+0xc @0x1f0398/@0x1f03b2 (returned: the host's
   *      continueSaved / loadManual writes Map+8 before the ShowField), Item::LoadInven @0x1f03b8, SetEffect_bySaveData
   *      @0x1f03da (the position's cover rides back; P6-C74 owns that restore).
   *  A record without `legacy` is what the current writer wrote: an absent `vars` is the all-zero bank and an absent
   *  `inv` the empty inventory (both are omitted only when empty). A migrated v1 record (`legacy: 1`) keeps the
   *  pre-C02 rule for absent tails ('keep' = live; loadManual passes 'reset'). The lanes no Load reads stay live:
   *  episode states (GS+0x32554), GS+8 and the bridge server snapshot. A refused read changes NOTHING. */
  function loadCheckpoint({ epi = null, legacyTails = 'keep' } = {}) {
    let raw = null;
    let rd = null;
    try {
      raw = storage ? storage.getItem(`${ROP6_SAVE_NS}save`) : null;
      // dry run: parse + foreign check + decode into a FRESH store (throws on a corrupt A or D payload)
      if (raw !== null && raw !== undefined) rd = readRoP6Save(storage, Number.isInteger(epi) ? { epi } : {});
    } catch (err) {
      return { loaded: false, refusal: `rop6-load-read-failed:${String(err?.message ?? err).slice(0, 80)}` };
    }
    const g = session.gameSwitch;
    // 1. InitNonSaveGameData(0) @0x1f0dde (movs r1,#0 @0x1f0dd4)
    saveLocked = 0; // strb 0,[GameUtilSave+0x36] @0x1a43fe
    g.initNonSaveGameData(false);
    // 2. LoadAData(3) @0x1f0de6: the K install (+ the record's GameSwitch payload when it has one; disjoint lanes)
    let srv = null;
    if (rd) {
      const keep = { states: Uint8Array.from(g.epiStates), maxEpi: g.summaryMaxEpi, srv: g.netServer };
      g.netServer = null;
      installRoP6Save(JSON.parse(raw), { into: g, aSlots: ['k'], epi: rd.epi });
      srv = typeof g.netServer === 'string' && g.netServer.length ? g.netServer : null;
      g.epiStates.set(keep.states); g.summaryMaxEpi = keep.maxEpi; g.netServer = keep.srv;
    }
    // 3. epi != -1 -> SetCurEpisodeIdx(epi) @0x1f0df4 (the EpisodeMenu leg)
    if (Number.isInteger(epi)) session.setCurEpisodeIdx(epi);
    const epiNow = g.epiNum | 0;
    // 4. LoadDFile(11, ldrsb [GS+0xa]): no file for the episode -> InitDData
    if (!rd || (!rd.hasD && !rd.dLegacy)) {
      initDData();
      return { loaded: true, installed: Boolean(rd), init: true, legacy: false, epi: epiNow, dName: rop6DFileName(epiNow), bytes: 0,
        map: null, position: null, vars: 'init', inv: 'init', timer: null, timerCarried: false, srv };
    }
    const explicit = !rd.dLegacy || legacyTails === 'reset';
    let vars = 'kept'; // LoadScpVariable @0x1f036a (32 words, str [r6,#4]! @0x18ec74)
    if (rd.vars) { session.scriptVarsLoad(rd.vars); vars = 'loaded'; } else if (explicit) { session.scriptVarsLoad(null); vars = 'zero'; }
    let position = null; // the port position blob (block/frame/timer/cover)
    if (rd.vm && rd.vm.length) {
      try { position = JSON.parse(new globalThis.TextDecoder('utf-8').decode(rd.vm)); } catch { position = null; }
      if (!position || typeof position !== 'object') position = null;
    }
    const timerCarried = Boolean(position && position.timer);
    const timerLeg = loadTimerCarry(timerCarried ? position.timer : null); // LoadTimerData @0x1f0378 (absent = all -1)
    let inv = 'kept'; // Item::LoadInven @0x1f03b8 (9 slots, cmp r5,#0x24 @0x19e796)
    if (rd.inv) { restoreInventory(rd.inv); inv = 'loaded'; } else if (explicit) { restoreInventory(null); inv = 'empty'; }
    return { loaded: true, installed: true, init: false, legacy: rd.dLegacy, epi: epiNow, dName: rd.dName, bytes: rd.dBytes ? rd.dBytes.length : 0,
      map: rd.map, position, vars, inv, timer: timerLeg, timerCarried, srv };
  }
  // ---- [p6-RB] PH-14: THE LIFECYCLE SAVE. A browser discards a hidden tab
  // without warning; the device's suspend lane saves NOTHING
  // (cGfMain::HandleAppSuspend @0x149398 -> cGameManager::NotifySuspend
  // @0x18faec: cSoundEngineController::NotifySuspend @0x18d588 + each state's
  // NotifySuspend; IngameMain::NotifySuspend @0x1c7728 only pauses IngameEvent
  // @0x1b2f9c and sets [+0x17] — no Save call in the lane). So the port adds a
  // save on hide, and writes ONLY a state the device itself could have written:
  // the store as it stood when the CURRENT block was fired — exactly what an
  // op114 opening that block writes (303 of the 806 shipped op114 sites are the
  // first command after the block's op1 marker). Never a mid-block store: a
  // reload restarts the block (the engine persists no PC), so a mid-block
  // store would replay the block's first half on top of its own effects (block
  // 4040's item pickup would run twice). Written only when that snapshot is
  // newer than the last landed save, and never over a save another writer
  // landed (a transfer import, a second tab). ----
  function rbReadStored() {
    try { return storage ? storage.getItem(`${ROP6_SAVE_NS}save`) : null; } catch { return null; }
  }
  function rbNoteSaved() {
    rbSeq += 1;
    rbSavedSeq = rbSeq;
    rbKnownSave = rbReadStored();
  }
  // [p6-INT3] RB x RS: the lifecycle leg writes "exactly what an op114 opening that block
  // writes" — and every op114 write now carries RS's D-tail Map leg (SaveDData
  // @0x1eff7c/@0x1eff8e). Same rule as mapLegForWrite: an armed Map+8 (lastMap) is
  // written; with none armed in this process the STORED words are carried forward. The
  // stored envelope is the one this session knows (rbKnownSave: the lifecycle write
  // refuses whenever storage no longer equals it), parsed once per change. Without
  // the leg a hide-time save would turn the next Continue into the named legacy lane.
  function rbSnapMapLeg() {
    if (lastMap !== null) return { id: lastMap, sub: -1 };
    const raw = rbKnownSave ?? null;
    const epi = session.gameSwitch.epiNum; // [P6-C09] the record of the file this write rewrites
    if (rbSnapTail.raw !== raw || rbSnapTail.epi !== epi) rbSnapTail = { raw, epi, tail: raw === null ? null : readRoP6SaveMapTail({ getItem: () => raw }, epi) };
    return rbSnapTail.tail;
  }
  /** [P6-C09] The stored envelope this session knows (rbKnownSave) as a v2 object, parsed once per
   *  change: the snapshot's `prior`, so the lifecycle write replaces ONLY the live episode's D file
   *  and keeps every other episode's. A foreign/corrupt value is no prior (as writeRoP6Save). */
  function rbPriorEnv() {
    const raw = rbKnownSave ?? null;
    if (rbSnapPrior.raw !== raw) {
      let env = null;
      if (raw !== null) {
        try { env = rop6NormalizeSaveEnvelope(raw); } catch { env = null; }
      }
      rbSnapPrior = { raw, env };
    }
    return rbSnapPrior.env;
  }
  function rbSnapBlockStart() {
    if (!storage) { rbStartSnap = null; return; }
    try {
      if (rbKnownSave === undefined) rbKnownSave = rbReadStored();
      const inv = session.inventorySave();
      const map = rbSnapMapLeg(); // [p6-INT3] RB x RS: the block-START write carries the D-tail Map leg like op114's
      const vars = session.scriptVarsSave(); // [p6-SF2] RB x SF2: the block-START bank (captured at the snapshot, like the store — never the mid-block bank)
      const env = serializeRoP6Save(session.gameSwitch, positionBytes({ via: 'lifecycle', auto: true }), Date.now(), { ...(inv ? { inv } : {}), ...(map ? { map } : {}), ...(vars ? { vars } : {}), prior: rbPriorEnv() });
      // the srv lane exactly as syncNetServer + writeRoP6Save would carry it,
      // without touching gs.netServer (a snapshot must not change the store)
      const srv = net.serialize();
      if (typeof srv === 'string' && srv.length) env.srv = srv;
      else delete env.srv;
      rbSeq += 1;
      rbStartSnap = { env, dName: rop6DFileName(session.gameSwitch.epiNum), lastD: { ...session.gameSwitch.lastDSave }, block, frame, seq: rbSeq };
    } catch (err) {
      // a snapshot never breaks the fire, and is never silently lost: the
      // lifecycle save of THIS block names the failure (never an older block's state)
      rbSeq += 1;
      rbStartSnap = { failed: `rop6-life-snapshot-failed:${String(err?.message ?? err).slice(0, 120)}`, block, frame, seq: rbSeq };
    }
  }
  /** Persist the current block's START state (see above). Returns
   *  { saved:true, keys, block, frame, via } | { saved:false, skip|refusal }. */
  function lifecycleSave({ via = 'lifecycle' } = {}) {
    if (!storage) return { saved: false, refusal: 'rop6-save-no-storage' };
    // [p6-TLC] F2: a live talent form means the session is mid-interrogation —
    // the device suspend lane saves nothing (HandleAppSuspend @0x149398 calls
    // NotifySuspend @0x18faec with no Save bl; IngameMain::NotifySuspend
    // @0x1c7728 only sets [+0x17] and pauses IngameEvent), and any mid-session
    // write invents D-state (Map leg and/or in-session flags) no device op114
    // could hold — in band 267 it writes {243,-1} and Continue strands on the
    // dead 243000 stub. Skip: the next Continue replays the last real save's
    // band, exactly the device's cost (replay what the device replays).
    if (talentUi?.state()?.alive) return { saved: false, skip: 'rop6-life-talent-live (a talent interrogation is open — the device suspend lane saves nothing; the stored save stays the newest state)', block: rbStartSnap?.block ?? block };
    if (!rbStartSnap) return { saved: false, skip: 'rop6-life-no-block (no block started this session — the stored save is already the newest state)' };
    if (rbStartSnap.seq <= rbSavedSeq) return { saved: false, skip: 'rop6-life-up-to-date (a save landed after the current block started)', block: rbStartSnap.block };
    if (rbStartSnap.failed) return { saved: false, refusal: rbStartSnap.failed, block: rbStartSnap.block };
    if (saveLocked) return { saved: false, refusal: 'rop6-save-locked:+0x36 (THEATER GameUtilSave::Save @0x1f0c20: ldrb [+0x36] @0x1f0c26, nonzero -> return @0x1f0c32 — the lifecycle write is skipped too)' }; // [p6-RB] verify:RB mustFix 2 (was the ORIGINAL blob's @0x19c83e)
    if (rbReadStored() !== (rbKnownSave ?? null)) return { saved: false, skip: 'rop6-life-foreign-save (the stored save changed under this session — never overwritten)', block: rbStartSnap.block };
    const key = `${ROP6_SAVE_NS}save`;
    let written;
    try {
      // [P6-C09] the write instant stamps the record of the file this snapshot rewrites (the former top-level savedAtMs)
      const snapEnv = rbStartSnap.env;
      const snapRec = snapEnv.dFiles ? snapEnv.dFiles[rbStartSnap.dName] : null;
      written = snapRec ? { ...snapEnv, dFiles: { ...snapEnv.dFiles, [rbStartSnap.dName]: { ...snapRec, savedAtMs: Date.now() } } } : snapEnv;
      storage.setItem(key, JSON.stringify(written));
    } catch (err) {
      lastSave = { saved: false, refusal: `rop6-save-write-failed:${err?.message ?? err}`, auto: true, via };
      return lastSave;
    }
    rbNoteSaved();
    // [P6-C08] the snapshot's A carries the slot-4 body its serialise assembled (SaveLastDSaveInfo @0x1f0628):
    // the runtime record follows the landed write (SetLastSaveEpiNumAndClear(1, ...) @0x1f06c2)
    if (rbStartSnap.lastD) rop6NoteLastDSave(session.gameSwitch, written, rbStartSnap.lastD);
    lastSave = withSessionPersistence({ saved: true, keys: [key], block: rbStartSnap.block, frame: rbStartSnap.frame, auto: true, via }); // [p6-INT4] INT4b
    return lastSave;
  }
  /** [p6-AO round 10] restore the carried inventory into the live session
   *  (Item::LoadInven @0x14df34: ids verbatim, flags (b==1)?1:0). Called by
   *  the load leg AND the app's resume hunk (both pass installRoP6Save's
   *  `inv`, null when the envelope predates it); a corrupt payload refuses
   *  BY NAME with the session untouched. Exported for the resume path. */
  function restoreInventory(inv) {
    return session.inventoryLoad(inv ?? null);
  }
  /** [p6-SF2] restore the carried script bank into the live session
   *  (cflScript::LoadScpVariable @0x18ec4d: 32 x i32 verbatim). Called by
   *  the app's resume hunk (which passes installRoP6Save's `vars`, null
   *  when the envelope predates it). [P6-C02] A carried bank overwrites
   *  (the device stores all 32 words unconditionally); null keeps live for
   *  callers without tail information (the Continue legs use `loadCheckpoint`).
   *  A corrupt payload refuses BY NAME with the session untouched.
   *  Exported for the resume path. */
  function restoreScriptVars(vars) {
    if (vars === null || vars === undefined) return { restored: false, fresh: true };
    return session.scriptVarsLoad(vars); // LoadScpVariable @0x18ec4c stores all 32 words (str [r6,#4]! @0x18ec74)
  }
  // [p6-AS step 7] H-CG1: the [GameUtilSave+0x36] lock byte (THEATER Save @0x1f0c26-32
  // no-ops while nonzero; InitNonSaveGameData clears it @0x1a43fe). The port
  // arms it only through setSaveLock (its own file writes are synchronous,
  // so no transient arming exists — the gate is modelled, the moments noted).
  let saveLocked = 0;
  function setSaveLock(v) {
    saveLocked = v ? 1 : 0;
    return { saveLocked };
  }
  /** op114 autosave: persist the flag store + the port position. Best-effort — no
   *  storage is a named refusal, never a throw (the block continues regardless).
   *  [p6-AS step 7] H-CG1: the +0x36 lock suppresses the write SILENTLY (Save
   *  @0x1f0c20 returns void @0x1f0c26-32 — the row-184 false-OK belongs to
   *  the SaveNetCB path only, and op114 shows no popup). */
  function autosave(info = {}) {
    if (saveLocked) { lastSave = { saved: false, refusal: 'rop6-save-locked:+0x36 (THEATER GameUtilSave::Save @0x1f0c20: ldrb [+0x36] @0x1f0c26, nonzero -> return @0x1f0c32 — the op114 write is skipped, the block continues)', auto: true }; return lastSave; }
    if (!storage) { lastSave = { saved: false, refusal: 'rop6-save-no-storage', auto: true }; return lastSave; }
    try {
      lastSave = persistStore({ auto: info.auto !== false, ...info });
    } catch (err) {
      lastSave = { saved: false, refusal: `rop6-save-write-failed:${err?.message ?? err}`, auto: true };
    }
    return lastSave;
  }

  // [P6-C08] the last chapter clear's port record (tests / diagnostics; not a player verb)
  let lastChapterClear = null;
  /** [P6-C08] GameScript::SetSwitchClear @0x198c64 after its SetEpiState(ldrsh [GS+0xa],3,0) @0x198c78-0x198c80
   *  (vm.js op79 site @0x19aad4 / op197 site @0x19b5a8, both r1 = -1):
   *   1. Save(0, ldrsb [GS+0xa], -1) @0x198c8e-0x198c96 = case 0 (SaveDFile(11,epi) + SaveAData(3,4,6)); the
   *      +0x36 lock skips it inside Save (@0x1f0c26-0x1f0c32), SetSwitchClear does not test it;
   *   2. StartScriptNetwork(0x22) @0x198c9c-0x198c9e — the net pump owns it (netDue, above);
   *   3. DeleteDFile(ldrsh [GS+0xa], false) @0x198ca6-0x198cae — not lock-gated;
   *   4. SetLastSaveEpiNumAndClear(0, -1, 0, int64 0) @0x198cc8-0x198cd2 — the runtime record goes absent; no A
   *      write follows, so A slot 4 on disk keeps {epi, 1, now} and a reboot re-reads present = 0
   *      (LoadLastDSaveInfo's IsExistContinueFile). */
  function chapterClear(e) {
    const g = session.gameSwitch;
    const epi = Number.isInteger(e?.id) ? e.id : (g.epiNum | 0); // the vm captured [GS+0xa] at the op (@0x198c78)
    const save = autosave({ auto: false, via: 'chapter-clear', block: session.state().block }); // 1.
    const del = storage
      ? removeEpisodeCheckpoint(storage, epi) // 3.
      : { removed: false, dName: rop6DeleteDFileName(epi), refusal: 'rop6-save-no-storage' };
    // the store changed under the current block-start snapshot (taken BEFORE the clear, holding this episode's
    // file): mark it superseded and re-sync rbKnownSave, so the lifecycle leg never resurrects the deleted file
    if (storage) rbNoteSaved();
    g.setLastSaveEpiNumAndClear(0, -1, 0, 0); // 4.
    lastChapterClear = {
      epi, dName: del.dName, removed: del.removed === true,
      ...(del.skip ? { skip: del.skip } : {}), ...(del.refusal ? { refusal: del.refusal } : {}),
      saved: save?.saved === true, record: g.getLastSaveEpiNumAndClear(),
    };
    return lastChapterClear;
  }

  /** Save the flag store (the offline-playability key) to `storage` under the
   *  pack-6 namespace. Returns a named refusal when no storage is provided. */
  function doSave(info = {}) {
    if (!storage) return { saved: false, refusal: 'rop6-save-no-storage' };
    try {
      const key = `${ROP6_SAVE_NS}pos`;
      if (info.saveCase !== 3) {
        storage.setItem(key, JSON.stringify({ block, frame, clear: ROP6_PLAY_CLEAR_COLOR, ...info }));
      }
      persistStore({ via: 'explicit', ...info }); // the full offline store (D bits + A + position)
      return withSessionPersistence({ saved: true, key }); // [p6-INT4] INT4b
    } catch (err) {
      return { saved: false, refusal: `rop6-save-write-failed:${err?.message ?? err}` };
    }
  }

  /** Read the port position a prior save wrote (no session change). Returns
   *  { restored:false, missing } when nothing is stored. */
  function readPosition() {
    if (!storage) return { restored: false, refusal: 'rop6-save-no-storage' };
    try {
      const { gs, vm, missing } = readRoP6Save(storage);
      if (gs === null) return { restored: false, missing };
      const pos = vm && vm.length ? JSON.parse(new globalThis.TextDecoder('utf-8').decode(vm)) : null;
      return { restored: true, missing: null, block: pos?.block ?? null, frame: pos?.frame ?? null };
    } catch (err) {
      return { restored: false, refusal: `rop6-save-read-failed:${err?.message ?? err}` };
    }
  }
  // ---- [p6-AS step 7] H-CG1: the save / load legs (the device's Save/Load
  // BUTTONS are dead — the gate proved it through seven gates — so these are
  // verifier/host verbs, NEVER a player path. The payloads are the device's:
  // manual save writes EXACTLY the autosave payload (SaveNetCB r2==0 calls
  // Save(save,0,[GS+6],-1) @0x1788c8 = op114's call @0x14ab6e -> case 0
  // @0x19c89a: SaveDFile(11,epi) + SaveAData(3,4,6)); the load leg reads
  // A{3}+D(11,epi) only (Load case 1 @0x19c9ce — the A{4,6} asymmetry). ----
  /** The SaveNetCB @0x178884 commit leg as a host verb. netOk=false = the
   *  r2!=0 error leg (row 185 ONLY @0x1788aa, no write — the leg the device
   *  ALWAYS takes offline). netOk=true (PORT DECISION, recorded): the port
   *  writes anyway (the device writes only after the task-0x24 server
   *  success). The +0x36 lock suppresses the write while the row-184 popup
   *  still shows (the device's false-OK, THEATER @0x1f0c26-32 — bytes win over the
   *  hunk's row-185 alternative). Returns { saved, popup:{row,short:0,
   *  bool:0}, cite } — the host shows the OnlyText (owner 0/cb 0,
   *  fire-and-forget @0x1788aa/@0x1788e6). */
  function saveManual({ netOk = true } = {}) {
    const leg = roP6SaveLeg({ netOk, saveOk: true, patchPolicy });
    const popup = rop6SaveManualPopup(leg);
    if (!leg.commit) return { saved: false, popup };
    if (saveLocked) {
      return {
        saved: false,
        popup: rop6SaveManualFailPopup(leg, netOk, 'save-locked', patchPolicy),
        note: 'rop6-save-locked:+0x36 (row 184 in strict-original; row 185 under ROP6-B08)',
      };
    }
    if (!storage) {
      return { saved: false, popup: rop6SaveManualFailPopup(leg, netOk, 'no-storage', patchPolicy), refusal: 'rop6-save-no-storage' };
    }
    try {
      syncNetServer(); // [p6-AS step 8] the srv snapshot rides along
      const inv = session.inventorySave(); // [p6-AO round 10] same `inv` carry as persistStore
      const map = mapLegForWrite(); // [p6-RS] same Map-leg carry as persistStore (manual save = the op114 payload)
      const vars = session.scriptVarsSave(); // [p6-SF2] same bank carry as persistStore (SaveNetCB's case-0 D write)
      const keys = writeRoP6Save(storage, session.gameSwitch, positionBytes({ via: 'manual' }), Date.now(), { ...(inv ? { inv } : {}), ...(map ? { map } : {}), ...(vars ? { vars } : {}), saveCase: 0 }); // [P6-C01] SaveNetCB's Save(...,0,...) is case 0, the op114 payload
      rbNoteSaved(); // [p6-RB] PH-14
      lastSave = withSessionPersistence({ saved: true, keys, block, frame, via: 'manual' }); // [p6-INT4] INT4b
    } catch (err) {
      return { saved: false, popup: rop6SaveManualFailPopup(leg, netOk, 'write-failed', patchPolicy), refusal: `rop6-save-write-failed:${err?.message ?? err}` };
    }
    return withSessionPersistence({ saved: true, popup }); // [p6-INT4] INT4b
  }
  /** The PopupCB_LoadSelect @0x178808 yes-leg as a host verb (+ op115's
   *  unconditional Load(save,1,-1,-1) @0x14ab4c — menu-only, 0 shipped
   *  commands). confirm=false = the cbnz fallthrough (nothing @0x17880a).
   *  The load runs `loadCheckpoint` (Load case 1 @0x1f0dd2): InitNonSaveGameData(0)
   *  + LoadAData(3) (K ONLY — the A{4,6} asymmetry @0x19c9ce-ee; challenge/tutorial/opt
   *  stay LIVE, exactly like the device) + LoadDFile(11,epi) into the LIVE store
   *  (the native memcpy-into-singleton shape) + the port extras (epi/bg/cg/
   *  sum/ext — a PORT DECISION: native loads no such lanes, but dropping
   *  them would strand port state). An ABSENT file still resumes (the NULL
   *  guards @0x19c21a/@0x19c22a fall through to state 6 — recorded). State 6
   *  = ShowField(0)-equivalent (mapFirstScript over the host-preloaded field)
   *  + InitCursorValue-equivalent (initItemCursor @0x14d9d4) — WITHOUT the
   *  state-5-only SmallGoalManager ctor @0x176db0 (the talent shadow is
   *  process-persistent and survives — asserted in tests). */
  function loadManual({ confirm = true } = {}) {
    const leg = roP6LoadLeg({ confirm });
    if (!leg.load) return { loaded: false, cite: leg.cite };
    // [P6-C02] PopupCB_LoadSelect = Load(1,-1,-1) @0x1c9e0e = Load case 1: the install every Continue takes (the
    // K-lane episode's file). Its recorded port rules stay: a legacy record's absent tails reset, and a carried
    // server snapshot reinstalls (port decision, [p6-AS step 8]).
    const ld = loadCheckpoint({ legacyTails: 'reset' });
    if (!ld.loaded) return { loaded: false, refusal: ld.refusal };
    if (ld.map && ld.map.sub === -1 && ld.map.id >= 0) lastMap = ld.map.id; // Map+8 @0x1f0398 before the state-6 ShowField
    if (ld.srv) {
      session.gameSwitch.netServer = ld.srv;
      try { net.load(ld.srv); } catch { /* fresh server on a bad carry */ }
    }
    if (ld.position) restoreCoverSnap(ld.position); // [p6-FAN] gap 4
    session.initItemCursor(); // State 6 @0x177638: InitCursorValue
    const first = mapFirstScript(); // ShowField(0)-equivalent
    return { loaded: true, installed: ld.installed, position: ld.position, firstScript: first, cite: leg.cite, ...(ld.timer ? { timer: ld.timer } : {}) };
  }
  /** [p6-AS step 7] H-AX8: the InGameMenu Create [0x1bc] arg for the mode-0
   *  available gate (Init @0x178cc0-@0x178cce). The scene entry passes the
   *  save-lock byte (LoadIngameState @0x1776e2); choice/inven entries take
   *  their documented shape. Default 'scene' = the loop's own menu opens. */
  function menuCreateArg({ openedFrom = 'scene', invenType = 0 } = {}) {
    return roP6SaveLoadCreateArg({ openedFrom, saveLocked, invenType });
  }
  // ---- [p6-AS step 7] H-AX8/H-CI4: the router + hub loop-dep surface ----
  /** H-CE4 read side: the live 9-byte Opt payload (a COPY — the router seeds
   *  rows from it; writes go through saveOpt). Fresh [1,1,0,1,50,60,100,0,0]
   *  (SetOptDefVal(-1) + @0x153284-8c). */
  function option9() {
    return Uint8Array.from(session.gameSwitch.option);
  }
  /** H-CB1 read side: the live 63-byte summary pool + the max-episode word
   *  (GS+0x32966 / s16[GS+8] — GetSwitchSummary @0x152698 /
   *  SetMaxEpisodeIdxForSummary @0x1507b4). The pool is the LIVE array
   *  (loop-owned; the UI reads, never writes, it). */
  function summaryPool() {
    return { pool: session.gameSwitch.summaryBits, maxEpi: session.gameSwitch.summaryMaxEpi | 0 };
  }
  /** H-CC2 read side: the collection switch bundle (loop H-CC2 — absent =
   *  honest zeros inside the model). Writers persist through the save. */
  function collectionSw() {
    const gs = session.gameSwitch;
    return {
      getExtra: (kind, id) => gs.getSwitchExtra(kind, id, extraCounts), // @0x150ad8
      getNewread: (id) => gs.getChallengeNewread(id), // GetChallengeNewRead @0x150f48
      getGrade: (id) => gs.getChallengeGrade(id), // @0x150d3c
      getCounter: (id) => gs.getChallengeCounter(id), // GetChallengeCnt @0x150d80 counter out
      getRewardable: (id) => gs.getChallRewardable(id), // @0x1510f4
      tiers: (id) => challengeTiers(id), // SET_19 row-live (the boot seam; null = sheet absent)
      setNewread: (id, v) => gs.setChallengeNewread(id, v), // @0x150f78 (the tbb @0x16a248 release write v=2)
      setExtra: (kind, id, v) => gs.setSwitchExtra(kind, id, v, extraCounts), // @0x1513e0
    };
  }
  /** [p6-SF2] XS-G8: drain the host toast queue ({ pops: [{id}],
   *  posts: [{id, posted:false, refusal}] }); the drain clears both. The
   *  host paints one stand-in strip per pop (the device's ExtraPop draw
   *  leg); progress text reads the live collectionSw feeds. */
  function challengeQueue() {
    const out = { pops: challengePending.pops, posts: challengePending.posts };
    challengePending = { pops: [], posts: [] };
    return out;
  }
  /** H-CD2 shape: the mission adapter input (bindRoP6MissionInputs takes it
   *  whole; locationText stays null — no source mapped, `host:locationText`
   *  refuses inside the adapter by design). */
  function missionDeps() {
    return {
      tables: tables ?? null,
      epi: epiNum(),
      goalStateOf: (g) => getGoalState(g),
      hintStateOf: (gi) => session.gameSwitch.getHintStateByGetIdx(gi),
      hintNewOf: (gi) => session.gameSwitch.getHintNewByGetIdx(gi),
      bigGoalIdxOf: (e) => bigGoalIdx(e),
      smallSlots: session.gameSwitch.smallGoalSlots(),
      hintSlots: session.gameSwitch.hintSlots(),
      locationText: null,
    };
  }
  /** H-AX8: the full router deps object (forms stay app-owned — the loop
   *  holds no parsed forms; the app spreads these under its forms). */
  function surfaceDeps() {
    const sum = summaryPool();
    return {
      tables: tables ?? null,
      patchPolicy,
      createArg: menuCreateArg(),
      pool: sum.pool,
      maxEpi: sum.maxEpi,
      sw: collectionSw(),
      mission: missionDeps(),
      option9: option9(),
      costume: {
        wear: Array.from(session.gameSwitch.costume.wear),
        buy: Array.from(session.gameSwitch.costume.buy),
        charCount: session.gameSwitch.costume.wear.length / 2,
        // [p6-J2] the parsed costume.png catalogue (setCostumeCatalog) for the
        // CharacterMenu strip rows (mountRoP6CostumeScreen listing art); null
        // until the host attaches it — the mount keeps its chrome-only shape.
        catalog: costumeCatalog,
        // (the app builds the UI store from these; the GS+0x344 2-bit owned
        // pool has no port carrier — server grants only, fresh-zero honest)
      },
    };
  }
  /** H-CI4: the hub feeds over LIVE state for episode `epi` (save epi, else
   *  0 — the epi-0-row-without-save precedent @0x1918e8). summaryValid =
   *  SummaryMenu::IsExistVaildItem @0x1565e8 (any GetSwitchSummary @0x152698
   *  over SET_18); collectionValid = CollectionMenu::IsExistValidItem
   *  @0x16714c (any GetSwitchExtra(2,i) @0x150ad8 over SET_22); collNew =
   *  CollectionMenu::GetNewItemCount @0x16704c (newread==1 over SET_19 +
   *  extra(kind,.)==1 over SET_20/21/22 @0x16707a/@0x1670ae/@0x1670e0);
   *  rate = the AX H-CC4 predicates (SET_14 s16+2==epi / SET_20 s16+16==epi
   *  kind 0 / SET_21 s16+2==epi kind 1 / SET_22 s16+10==epi kind 2, extra!=0
   *  unlocked). [p6-HUB] G2: the hub character rule is DERIVED on THEATER
   *  (HUB1 §2), retiring `rop6-charprofile-opaque-k` for the twin + badge:
   *  characterValid = CharacterMenu::IsExistValidItem @0x1d302d = any
   *  GetSwitchChar(i) @0x1a29a4 != 0 over GetXlsCount(13); charNew =
   *  CharacterMenu::GetNewItemCount @0x1d2fcd = count of
   *  GetSwitchCharProfile(i) @0x1a27c4 == 1 over GetXlsCount(14). The
   *  writer chain is op106 @0x19bb2a -> SetSwitchCharProfile @0x1a27f0 ->
   *  SetSwitchChar @0x1a23fc @0x1a285c (already landed). What stays
   *  refused is ONLY the rate's char-owned half (`charOwnedRefused` —
   *  GetCharInfoCount_byEpsoide @0x1d3070 unmapped), so played saves
   *  under-report the rate until CC derives it. */
  function mainmenuFeeds(epi) {
    const gs = session.gameSwitch;
    const epiN = Number.isInteger(epi) && epi >= 0 ? epi : 0;
    const s18 = tables?.sheets?.SET_18 ?? null;
    const s19 = tables?.sheets?.SET_19 ?? null;
    const s20 = tables?.sheets?.SET_20 ?? null;
    const s21 = tables?.sheets?.SET_21 ?? null;
    const s22 = tables?.sheets?.SET_22 ?? null;
    const s14 = tables?.sheets?.SET_14 ?? null;
    let summaryValid = false;
    if (s18) {
      for (let i = 0; i < s18.count; i += 1) {
        if (gs.getSwitchSummary(i, s18.count) !== 0) { summaryValid = true; break; }
      }
    }
    let collectionValid = false;
    if (s22) {
      for (let i = 0; i < s22.count; i += 1) {
        if (gs.getSwitchExtra(2, i, extraCounts) !== 0) { collectionValid = true; break; }
      }
    }
    // [p6-HUB] G2: the hub character twin + badge (THEATER HUB1 §2).
    let characterValid = false;
    const charCount = Number.isInteger(gs.charCount) ? gs.charCount : 0;
    for (let i = 0; i < charCount; i += 1) {
      if (gs.getSwitchChar(i) !== 0) { characterValid = true; break; }
    }
    let charNew = 0;
    const profileCount = Number.isInteger(gs.profileCount) ? gs.profileCount : 0;
    for (let i = 0; i < profileCount; i += 1) {
      if (gs.getSwitchCharProfile(i) === 1) charNew += 1;
    }
    let collNew = 0;
    if (s19) {
      for (let i = 0; i < s19.count; i += 1) if (gs.getChallengeNewread(i) === 1) collNew += 1;
    }
    const extraNew = (s, kind) => {
      if (!s) return 0;
      let n = 0;
      for (let i = 0; i < s.count; i += 1) if (gs.getSwitchExtra(kind, i, extraCounts) === 1) n += 1;
      return n;
    };
    collNew += extraNew(s20, 0) + extraNew(s21, 1) + extraNew(s22, 2);
    // PG6-26: per-episode owned & total character count via SET_14 + GetSwitchCharProfile (@0x1d3071).
    const { charOwned, charTotal } = rop6CharMenuCounts(tables, gs, epiN);
    let collOwned = 0;
    let collTotal = 0;
    const extraRate = (s, epiAt, kind) => {
      if (!s) return;
      const dv = new DataView(s.rows.buffer, s.rows.byteOffset, s.rows.byteLength);
      for (let i = 0; i < s.count; i += 1) {
        if (dv.getInt16(i * s.stride + epiAt, true) !== epiN) continue;
        collTotal += 1;
        if (gs.getSwitchExtra(kind, i, extraCounts) !== 0) collOwned += 1;
      }
    };
    extraRate(s20, 16, 0);
    extraRate(s21, 2, 1);
    extraRate(s22, 10, 2);
    return {
      summaryValid,
      characterValid,
      collectionValid,
      charNew,
      collNew,
      rate: { owned: charOwned + collOwned, total: charTotal + collTotal, charOwned, charTotal, collOwned, collTotal },
    };
  }
  /** H-CI3 / [P6-C08] MainMenu::__Init @0x1e2fc4: GetLastSaveEpiNumAndClear @0x1e33c2; present 0 -> the Continue
   *  button [0x130] Show(0) (beq.w @0x1e33ca -> @0x1e35e4-0x1e35e8). Else the line is epi+1 and the stamp of the
   *  record's ms clock (int64 /= 1000 @0x1e33da-0x1e33f4, localtime @0x1e33fa), and [0x2dc] = epi @0x1e34e2.
   *  The record is the LIVE store's (set at boot by LoadLastDSaveInfo, by every landed slot-4 write, cleared by
   *  SetSwitchClear), never a storage re-read. */
  function continueSave() {
    const r = session.gameSwitch.getLastSaveEpiNumAndClear();
    if (!r.present) return null;
    const ts = Number.isFinite(r.ts) ? r.ts : null;
    return { epi: r.epi, stamp: ts === null ? '' : rop6ContinueStamp(ts), savedAtMs: ts, clear: r.clear };
  }

  /** THE EPIGOAL TABLE — FOUND AND DECODED (trap #3 discipline: local writer
   *  first). `Map::SetCurActiveMapIdxByEpiGoalIdx(bool,char,int,int) @0x176408`
   *  indexes a table at `[[GOT@0x176458-resolved manager] + 0x3c]` with stride
   *  20 (`add.w r3,r3,r3,lsl#2` @0x176412 = 5*idx, `add.w r1,r1,r3,lsl#2`
   *  @0x17641e = +20*idx) and arms `Map+0x18` with the record word +8
   *  (`ldr r3,[r3,#8]` @0x176422, `str r3,[r0,#0x18]` @0x176424), also writing
   *  Map+8 = 0 @0x176428 and Map+0xc = -1 @0x176432; the false leg @0x176438-
   *  @0x17643c stores -1. The manager field 0x3c is the GameUtilXls cache slot
   *  of ENUM 16 (LoadXlsData tbh @0x192632 field map — tables.js
   *  ROP6_XLSX_ENUM_FIELDS: `16: { set: 16, field: 0x3c }`), so the table is
   *  the shipped sheet **SET_16: 278 rows x 20 bytes**, col0 a pool string
   *  (the goal label), word +8 the first-script id ON TYPE-0 ROWS ([p6-AS]
   *  H-AQ3: byte@+4 is the row type per GetGoalType @0x152ba4/@0x152bd0; 94
   *  type-0 rows carry the 1010..1103 ladder, 184 type-1 rows carry small-goal
   *  ordinals and are refused on the fire path) — rows 0..5 read 1010..1015
   *  (the prologue beats the playthrough already runs), row 0 = the New Game
   *  arm THE PORT OBSERVED: AC §4 started block 1010 by caller name; this is
   *  where the engine actually gets it. The method's only direct caller is
   *  `IngameMain::StartGame @0x177824` (xref of @0x176408 = 1; blx legs stay
   *  named, trap #2) — @0x17781a-22 passes r1=arg2(enable), r3=arg4(goalIdx)
   *  with r5=arg3 unbounded-checked inside the callee, and the episode leg
   *  @0x177832/@0x17783a-42 gates GetEpisodeType @0x14fe48 != 1 before
   *  SetCurEpisodeIdx @0x177842 ([GS+6] — restored by LoadKData @0x151978;
   *  fresh -1 @0x1507a0). StartGame then Loads (@0x177808 bl 0x19c920) and
   *  tails SetIngameState(5) @0x17780e-14 -> LoadIngameState case 5 @0x177638
   *  -> Map::ShowField -> RunMapFirstScript, which takes the slot >= 0 leg
   *  @0x177a42-44 = `RunEventScript(slot, 1)` — the armed id fires RAW. */
  function epiGoalRow(goalIdx) {
    const sheet = tables?.sheets?.SET_16;
    if (!sheet) return { refusal: 'rop6-epigoal-sheet-absent (SET_16 not staged)' };
    if (!Number.isInteger(goalIdx) || goalIdx < 0 || goalIdx >= sheet.count) {
      // @0x176408 has NO bounds check (the engine trusts its caller); the port
      // refuses rather than index past the 278 x 20B rows.
      return { refusal: `rop6-epigoal-idx-${String(goalIdx)} (SET_16 rows 0..${sheet.count - 1})` };
    }
    const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset + goalIdx * sheet.stride, sheet.stride);
    let goalText = null;
    try {
      goalText = getRoP6Text(tables, dv.getUint32(0, true)); // col0 pool string
    } catch {
      goalText = null; // the string lane refuses by shape; the ARM only needs word +8
    }
    return {
      goalIdx,
      text: goalText,
      // [p6-AS] H-AQ3: the row TYPE (byte@+4, `GameSwitch::GetGoalType @0x152ba4`:
      // `ldrb r0,[r4,#4] @0x152bd0` + `sxtb @0x152bd2`, bounds `blt @0x152bbc`).
      // type 0 (94 rows) = word+8 IS the first-script id (the 1010..1103 ladder);
      // type 1 (184 rows) = word+8 is a SMALL-GOAL ordinal (1..43), never a block
      // id — startEpisode's fire path refuses those BY NAME (the @0x176422 lane
      // checks nothing, so the discipline is caller-side).
      type: dv.getInt8(4),
      firstScript: dv.getInt32(8, true), // the @0x176422 word (a block id ONLY when type == 0)
      c4: dv.getInt32(4, true),
      c12: dv.getInt32(12, true),
      serial: dv.getUint32(16, true),
    };
  }
  /** SET_15 row read for the false arm + the episode type word.
   *  `Map::SetCurActiveMapIdxByEpiGoalIdx` @0x176440 (`rsb r2,r2,r2 lsl#3` =
   *  7 words + `add r2,r3,r2 lsl#2` = stride 28 over manager field 0x38 =
   *  enum 15 @0x192632) takes the row's s16@+0x14 (`ldrsh r2,[r2,#0x14]`
   *  @0x17644e) into Map+8 — the HUB MAP of that episode (rows 0..5 =
   *  1,31,69,170,245,322 measured from the shipped sheet). The type word
   *  s16@+0 is what `GetEpisodeType @0x14fe48` reads (`rsb r2,r1,r1 lsl#3` *4
   *  @0x14fe4a-@0x14fe58, row stride 28 again) before its runtime override
   *  leg (@0x14fbe0 object -> byte +0x10 — the port models the SHEET word;
   *  the override is named here, never fed). Never throws. */
  function epiHubMap(epi) {
    const s15 = tables?.sheets?.SET_15;
    if (!s15) return { refusal: 'rop6-epihub-sheet-absent (SET_15 not staged)' };
    if (!Number.isInteger(epi) || epi < 0 || epi >= s15.count) {
      // @0x176440 has no bounds check; the port refuses out-of-table rows.
      return { refusal: `rop6-epihub-idx-${String(epi)} (SET_15 rows 0..${s15.count - 1})` };
    }
    const dv = new DataView(s15.rows.buffer, s15.rows.byteOffset + epi * s15.stride, s15.stride);
    return { map: dv.getInt16(0x14, true), type: dv.getInt16(0x00, true) };
  }
  /** THE STARTGAME LANE, re-read from its own bytes this round —
   *  `IngameMain::StartGame(bool r1, bool r2, int r3, int r4) @0x177784`
   *  (size 228; callers EpisodeMenu::OnSpriteEnd_CheckClose @0x188216/@0x188270
   *  and MainMenu::OnSpriteEnd_CheckClose @0x19107c):
   *   - @0x1777b0-@0x1777c2: `0 < r3 < count(SET_15)` (count bl @0x19229c r1=#0xf)
   *     -> episode leg @0x17782a: `GetEpisodeType(r3) @0x14fe48 != 1` ->
   *     `SetCurEpisodeIdx(r3) @0x15079c` ([GS+6]).
   *   - @0x1777c4/@0x177818: r1 != 0 -> `Map::SetCurActiveMapIdxByEpiGoalIdx(r2, r3, r4)`
   *     @0x176408: ENABLE (r2 != 0 @0x17640e) -> Map+0x18 = SET_16[r4].word+8
   *     (@0x176412-@0x176424, TRUE arm), Map+8 = 0 (@0x176428), Map+0xc = -1
   *     (@0x176432, slot [0x93d118] = Singleton<Map>::_pInstance 0x9538c0
   *     read this round — the salvage's 0x9538c8 was 8 high);
   *     DISABLE -> Map+0x18 = -1 (@0x176438-@0x17643c), Map+8 = SET_15[r3].s16@0x14
   *     (@0x176440-@0x17644e), Map+0xc = -1 (@0x176452 joins the @0x176426 tail).
   *   - @0x1777c8-@0x1777f4 (joins from BOTH legs): `0 < r3 < count` ->
   *     [IngameMain+0x16] = |GetEpisodeType(r3) - 1| (rsbs/adc @0x1777e8-
   *     @0x1777f0, `strb` @0x1777f4 — trap-#1 pair read through its tail).
   *   - @0x1777f6-@0x177814: `GameUtilSave::Load(!r1, -1, -1) @0x19c920` (tbb
   *     @0x19c928; r1!=0 case 0 -> Load(0,0) tail b.w @0x19c730 — the native
   *     SLOT file I/O; the port's analogue is the store the host already
   *     restored, modelled as a named no-op) then tail `SetIngameState(5)`
   *     @0x177814 -> ShowField -> RunMapFirstScript fires the armed slot RAW
   *     (@0x177a42-@0x177a44) or the band (@0x177a70-@0x177a74).
   * Menu-row facts (what the UI lane taps against this lane, each cited):
   * CONTINUE @0x187230 and NEW-START @0x1877ec pass goalIdx -1 with enable 0
   * (@0x18724e/@0x187256, @0x187806/@0x187816 — the FALSE arm: hub map from
   * SET_15, slot -1, the ShowField band plays the hub); the mission-row tap
   * @0x188d10 passes the ROW INDEX (`(item+8 − [[mgr]+0x3c]) / 20`: subs
   * @0x188d48, umull magic 0xCCCCCCCD @0x188d28/@0x188d2e, umull @0x188d4a,
   * lsrs #4 @0x188d4e, str [r4,#0x268] @0x188d50 — the salvage's /12 was
   * wrong; AP-ui3 §1.1's /20 re-verified this round) with enable 1 — the
   * TRUE arm; and `GetBigGoalIdxByEpiNum`
   * @0x1507d8 feeds menu+0x250 (@0x18ae5e) for the display, NOT the StartGame
   * argument. Signature kept EXACTLY as the UI lane wires it; `episode`/`goal`
   * ride as aliases of `epiNum`/`goalIdx`. Never throws. */
  function startEpisode({ epiNum = null, goalIdx = null, episode = null, goal = null } = {}) {
    // [p6-AS] the aliases ARE wired (the salvage parsed them but never read
    // them — a caller passing {episode, goal} silently armed nothing; the
    // canonical names win when both are present). Signature unchanged.
    if (epiNum === null && episode !== null) epiNum = episode;
    if (goalIdx === null && goal !== null) goalIdx = goal;
    const out = { epiNum: null, goal: null, hubMap: null, refusal: null };
    fieldHold = null; // [p6-AS] a menu entry is a new scene, never the last one's wait
    selectClose = null; // [P6-C03] an episode entry drops any close in flight
    talentUiStop = null; // [p6-TL] …and clears the talent no-form stop
    talentSceneOpened = false; // [p6-TL]
    timer.init(-1); timerHud = false; // [p6-CT] an episode entry is a fresh IngameMain::Init @0x1c8692 -> IngameEvent -> EventTimer ctor -> InitTimer(-1) @0x1b38e2
    coverLane.reset(); coverNudgePending = null; rop6ResetDefOffsetLockIfPatched(session, patchPolicy); // [p6-FA]/[p6-FAN]/ROP6-B03
    // [p6-AS step 4] NO (offset,lock) reset here — SETTLED from the bytes (gate
    // AV3a DEFECT 1): NO scene/menu/chapter path stores [Event+4]/[Event+8]
    // (StartGame @0x177784, goal arm @0x176408, IngameClose @0x15e13c, ExitEvent
    // @0x15f324, ChangeMap @0x15f2f8, RunMapFirstScript @0x177a28, RunEventScript
    // @0x17799c+tail @0x177964, LoadIngameState case-5, Load @0x19c920 — every
    // one verified storeless; SetScriptOffset's 4 bl-callers + the creation
    // init @0x177002 are the COMPLETE writer set, closed by segment sweep).
    // Chapters self-clear via op74 (the ONLY unlock writer); a mid-lock
    // abandon poisons later band-fires ON DEVICE TOO. A reset here would
    // DIVERGE. Walks must start rows from fresh sessions or play through
    // each chapter's unlock (row 119's sits at 68008, behind its belt exit).
    // [p6-BB] H-BB4: writer set independently closed: xref SetScriptOffset
    // @0x176460 = 4 bl (op73 @0x14a3f8 / op74 @0x14a384 / ShowSubField
    // @0x1764be / ShowField @0x177ad4) + creation init @0x176ff6-@0x177002
    // (r2=0 -> strb [Event+8]); StartGame/RunMapFirstScript/ChangeMap/
    // IngameClose/Load storeless — BB-belts.md Section 6.
    if (epiNum !== null) {
      if (!Number.isInteger(epiNum) || epiNum < 0 || epiNum > 0xc7) {
        return { ...out, refusal: `rop6-startgame-epinum-${String(epiNum)} (the [GS+6] consumer guards 0..0xc7 @0x1485b4->@0x152e70)` };
      }
      // [p6-AO round 10 step b] AX handoff: the @0x17782a leg — a KNOWN
      // type-1 (side) episode skips SetCurEpisodeIdx (GetEpisodeType(r3)
      // @0x14fe48 == 1 -> beq @0x177838 past the @0x15079c call), so [GS+6]
      // keeps its old value. The port reads the same SHEET word (SET_15
      // s16@+0, stride 28 @0x14fe4a-58; measured epi 0-5 = 0 main, 6-23 = 1
      // side); the runtime override leg (@0x14fbe0 object -> s8 +0x10
      // @0x14fe66, null-offline) stays unfed. Unknown type (sheet absent /
      // out-of-table) keeps the caller-armed set — the handoff names only
      // the known type-1 skip. out.epiNum still names the entry (lastStart
      // + the scene tripwire below); the skip is explicit on the result.
      out.epiNum = epiNum;
      out.epiType1Skip = false;
      const epiTypeRow = epiHubMap(epiNum);
      if (!epiTypeRow.refusal && epiTypeRow.type === 1) {
        out.epiType1Skip = true;
      } else {
        session.setCurEpisodeIdx(epiNum); // [p6-AJ] host-armed epi word ([GS+6] i16 @0x15079c)
      }
    }
    if (goalIdx !== null) {
      if (goalIdx === -1) {
        // enable 0's arm value is -1 (@0x187816) — armMapFirstScript(-1) is
        // the false leg; fall through to the epiHubMap lane below.
        if (epiNum === null) return { ...out, refusal: 'rop6-startgame-goal-minus-one-needs-epi (the false arm @0x176440 indexes SET_15 by r3 — no episode named)' };
        const hm = epiHubMap(epiNum);
        if (hm?.refusal) return { ...out, refusal: hm.refusal };
        out.hubMap = hm.map;
        const ar = session.armMapFirstScript(-1); // @0x17643c
        if (ar.refusal) return { ...out, refusal: ar.refusal };
        lastMap = hm.map; lastStart = { epiNum, goalIdx: null }; chases = 0; // [p6-AS step 8]
        out.newGame = newGameLoad(); // [P6-C02] U1: StartGame(1, 0, epi, -1) -> Load(0) @0x1c8ed4
        return out;
      }
      const row = epiGoalRow(goalIdx);
      if (row.refusal) return { ...out, refusal: row.refusal };
      // [p6-AS] H-AQ3: the FIRE path takes ONLY type-0 rows. The @0x176422 lane
      // arms word+8 with NO type or bounds check, so a type-1 row would fire
      // its small-goal ordinal (1..43) RAW through RunMapFirstScript @0x177a44
      // — the discipline is caller-side (AQ-gate5 §1c), and this verb is the
      // caller. A mission-row tap can only ever name a row the episode menu
      // bound from the type-0 vector (@0x18bd76-@0x18bd86 pushes guarded by
      // the ldrsh/cmp/beq gate @0x18bda2-ac — [p6-AS step 3] widened per gate
      // AV1l: the gate sits AFTER the push window; AP-ui3 §1.1), so a type-1
      // goalIdx here is refused BY NAME, never fired.
      // (This supersedes the salvage's uniform-reader reading: byte@+4 IS a
      // type per GetGoalType @0x152ba4, re-read this round at @0x152bd0.)
      if (row.type !== 0) {
        return { ...out, refusal: `rop6-startgame-goal-type1:${goalIdx} (SET_16 row type ${row.type} @0x152bd0 — word+8 = ${row.firstScript} is a small-goal ordinal, not a block id; the fire lane @0x176422 checks nothing)` };
      }
      out.goal = row;
      const ar = session.armMapFirstScript(row.firstScript); // the TRUE arm @0x176424
      if (ar.refusal) return { ...out, refusal: ar.refusal };
      out.hubMap = 0; // Map+8 = 0 @0x176428 on the enable leg
      lastMap = 0;
      out.newGame = newGameLoad(); // [P6-C02] U1: StartGame(1, 1, epi, row) -> Load(0) @0x1c8ed4
    } else if (epiNum !== null) {
      // The CONTINUE lane with only the episode named (app's ?episode=E): the
      // false arm of the callee — hub map from SET_15, slot back to -1.
      const hm = epiHubMap(epiNum);
      if (!hm.refusal) {
        out.hubMap = hm.map;
        lastMap = hm.map;
        session.armMapFirstScript(-1); // @0x17643c — idempotent for a fresh slot
      }
    }
    if (out.epiNum !== null || out.goal !== null || out.hubMap !== null) {
      // [p6-AO] StartGame's `SetIngameState(5)` tail (@0x17780e-@0x177814)
      // begins a NEW in-game scene (LoadIngameState @0x177610 -> the case-5
      // ShowField leg) — the port's cross-budget tripwire is PER SCENE: it
      // exists to stop a self-referencing select band (the engine's own
      // re-entry gate @0x1779ca-@0x1779d2 refuses a second running id), and
      // a menu entry is a discrete player action, not spin. A hub cycling
      // WITHOUT the menu still trips it BY NAME.
      chases = 0;
    }
    // [p6-AS step 8] the last ladder-row entry feeds T34's c_ms_i (the
    // cleared goal; -1 when the entry named no row).
    if (out.goal !== null || out.epiNum !== null) {
      lastStart = {
        epiNum: out.epiNum !== null ? out.epiNum : (Number.isInteger(epiNum) ? epiNum : lastStart.epiNum),
        goalIdx: out.goal !== null ? goalIdx : null,
      };
    }
    return out;
  }
  /** The per-episode CONTINUE pointer — GameSwitch::GetBigGoalIdxByEpiNum
   *  @0x1507d8 (fresh 0 -> SET_16[0] = 1010; see save.js's proof block). */
  function bigGoalIdx(epi) {
    return session.getBigGoalIdxByEpiNum(epi);
  }
  /** [p6-AS] H-AX1: the clear-pool read for host screens
   *  (GetClearGoalState @0x152458 — guards -> -1, read-only, no auto-win). */
  function getClearGoalState(goalIdx) {
    return session.getClearGoalState(goalIdx);
  }
  /** [p6-AS step 11] H-AX11: the ScreenRate gate bytes for the title
   *  StateCheck leg (`TitleMenu::OnSpriteEnd_StateCheck @0x17e0e9`):
   *  chosen = option[rateGate] = GS+0x329dd (cmp/bne @0x17e11c-1e),
   *  fullview = option[fullview] = GS+0x329dc (the `__Init @0x178215`
   *  pre-select), serverFlag = the T4 result_switch flag
   *  ([ServerData+0x2e5] @0x198694; 1 after netLogin on the bridge —
   *  AV27 §2). Read-only; the decision stores through saveOpt. */
  function screenRateGate() {
    const o = session.gameSwitch.option;
    return {
      chosen: o[ROP6_OPTION_BYTE_INDEX.rateGate] | 0,
      fullview: o[ROP6_OPTION_BYTE_INDEX.fullview] | 0,
      serverFlag: net.sd.screenRate | 0,
    };
  }
  // [p6-AS step 6] H-CD2 anchor B: the mission-lane reads over the LIVE
  // session (sole consumer = the mission screen via bindRoP6MissionInputs).
  // getGoalState = @0x1523e0 over the @0x31374 pool; slots are positional
  // s16 lists (7 @GS+0x31b00 / 100 @GS+0x31952); hint state/new read by
  // GETIDX (@0x1524b0/@0x15253c); setHintReadByGetIdx clears the @0x1ab1
  // bit (@0x1524f4); epiNum = the [GS+6] word.
  function getGoalState(idx) { return session.getGoalState(idx); }
  function smallGoalSlots() { return session.smallGoalSlots(); }
  function hintSlots() { return session.hintSlots(); }
  function getHintStateByGetIdx(i) { return session.getHintStateByGetIdx(i); }
  function getHintNewByGetIdx(i) { return session.getHintNewByGetIdx(i); }
  function setHintReadByGetIdx(hintId) { return session.setHintReadByGetIdx(hintId); }
  function epiNum() { return session.gameSwitch.epiNum | 0; }
  // [p6-AS step 6] H-CE2: saveOpt writes the option screen's 9 bytes to the
  // Opt lane (gs.option — SaveOption @0x152f1d order) and persists the whole
  // store (the device's Save(3,-1,-1) @0x19c838 on PopupCB_ExitToMainMenu
  // @0x17a412 / __Disappear @0x17a44c). Shape-checked, never throws.
  function saveOpt(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : (Array.isArray(bytes) ? Uint8Array.from(bytes) : null);
    if (!b || b.length !== 9 || ![...b].every((v) => Number.isInteger(v) && v >= 0 && v <= 255)) {
      return { saved: false, refusal: `rop6-saveopt-bytes-${b ? b.length : 'none'} (want 9 u8 — the Opt payload order @0x152f1d)` };
    }
    session.gameSwitch.option.set(b);
    rop6SyncAudioVib(audio, session.gameSwitch);
    return doSave({ via: 'opt', saveCase: 3 }); // [P6-C01] Save(3,-1,-1) @0x1cb9e6: A{opt} only, the D checkpoint is untouched
  }
  // ---- [p6-AO] the in-game MENU verbs (the UI lane's wiring contract) ----
  /** Arm the close mode (SetIngameCloseMot @0x15e504): 0 item, 1 back,
   *  2 talk, 4 menu (the four HUD buttons @0x15e69e/@0x15e692/@0x15e686/
   *  @0x15e6b6); a scene-armed script uses 3 (@0x177a18). */
  function openIngameMenu(mot) {
    const holdStop = heldVerbRefusal('menu'); // [P6-C04]
    if (holdStop) return { armed: false, ...holdStop };
    const r = session.openIngameMenu(mot);
    if (r && r.armed) { timer.pauseAll(true, frame); timerHud = false; } // [p6-CT] SetIngameCloseMot -> PauseAllTimer(1) @0x1af398 (past the -1 gate @0x1af388-@0x1af38c)
    return r;
  }
  /** IngameGame::IngameClose @0x15e13c — what closing the in-game menu does
   *  to a running scene: mode 2 fires the op196-armed mission code through
   *  the band lane (@0x15e1a0 -> @0x177990), mode 0/4 answer the engine's
   *  state transitions, mode 1 fires the op127-armed BACK script
   *  ([Event+0x10]; -1 = the fresh word @0x17700a skips) — [p6-HT] T
   *  IngameClose @0x1aefb4 mode-1 leg @0x1aeff8-@0x1af006 — and mode 3
   *  resumes the running scene in place. The fired id chases at the next
   *  tick's event scan (the `menu-fire` leg), exactly like a verdict. */
  function closeIngameMenu() {
    // [P6-C04] a close armed BEFORE the hold must not dispatch during it (mode 1/2 would fire
    // [Event+0x10] / headSeq ahead of the owed band). Refused BY NAME and side-effect free:
    // the mot stays armed. The device cannot reach this state: the HUD form exists only in
    // IngameMain state 0 (MakeIngameForm @0x1c8c80) and the ChangeMap arm is dispatched only
    // in state 1 (IngameMain::Run `cmp r3,#1; bne` @0x1c7756-58). Nothing armed (-1): the
    // default leg, unchanged.
    const mot = session.menuState().mot;
    const holdStop = mot !== -1 ? heldVerbRefusal('menu-close') : null;
    if (holdStop) return { mode: null, fired: null, state: null, mot, ...holdStop };
    return session.closeIngameMenu();
  }
  // ---- [p6-AS step 7] H-CH2: the inventory verbs (the UI lane's wiring
  // contract: the session guards+arms+computes the band-added `fired`, the
  // loop chases it through chaseCross exactly like a field tap) ----
  /** InvenGame::SetState(7) use leg — fires u32 SET_11[slot]+8 unless -1
   *  (@0x1596be/@0x1596ee). `script` rides the `rop6-inven-use` intent. */
  function invenUse(slot, script) {
    const holdStop = heldVerbRefusal('inven-use'); // [P6-C04]
    if (holdStop) return { fired: null, ...holdStop };
    const r = session.invenUse(slot, script);
    if (r.fired === null || r.fired === undefined) return r;
    chaseCross(r.fired, `inven-use:${slot}`);
    return { ...r, block: r.fired, frame };
  }
  /** InvenGame::SetState(7) pass leg — fires u32 SET_11[slot]+0xc unless
   *  -1 (@0x15973c/@0x1596ee). `script` + `charSlot` ride the
   *  `rop6-inven-pass` intent ([p6-AO round 10 step b] CH handoff: the slot
   *  feeds PassItem's [Item+0x28]=GetPassCharIndex(N) @0x15985a-62). */
  function invenPass(slot, script, charSlot) {
    const holdStop = heldVerbRefusal('inven-pass'); // [P6-C04]
    if (holdStop) return { fired: null, ...holdStop };
    const r = session.invenPass(slot, script, charSlot);
    if (r.fired === null || r.fired === undefined) return r;
    chaseCross(r.fired, `inven-pass:${slot}`);
    return { ...r, block: r.fired, frame };
  }
  /** InvenGame::AddItem(from,to) @0x1599ee — merge with the rc dispatch
   *  (rc -1: fail popup intent; rc 0: direct fire chased at once; rc>0:
   *  ItemPop shown, script fires on invenMergePopClose). Drives the
   *  `rop6-inven-add` intent (tap + drag agree on {from, to}). */
  function invenMerge(from, to) {
    const holdStop = heldVerbRefusal('inven-merge'); // [P6-C04]
    if (holdStop) return { fired: null, ...holdStop };
    const r = session.invenMerge(from, to);
    if (r.fired === null || r.fired === undefined) return r;
    chaseCross(r.fired, `inven-merge:${from}+${to}`);
    return { ...r, block: r.fired, frame };
  }
  /** The SetState(5) equivalent — fires the pending [0x4b4] merge script
   *  (the host calls it when the ItemPop closes; sticky like the device). */
  function invenMergePopClose() {
    const holdStop = heldVerbRefusal('inven-merge-pop'); // [P6-C04]
    if (holdStop) return { fired: null, ...holdStop };
    const r = session.invenMergePopClose();
    if (r.fired === null || r.fired === undefined) return r;
    chaseCross(r.fired, 'inven-merge-pop');
    return { ...r, block: r.fired, frame };
  }
  /** GoGame -> SetState(7) [0x476]==0 leg (T @0x1aa268-72: [0x29]=0,
   *  [0x2a]=0xff; O @0x159404-18 — AV52 D3) + the host's SetIngameState(0)
   *  scene leg. Drives the `rop6-inven-close` intent. */
  function invenClose() {
    return session.invenClose();
  }
  /** [p6-AS step 7] H-CH1/H-CH3: the HUD/inven host inputs over the LIVE
   *  item state (feed showRoP6Hud: gotCount/useArmed/armedSlot/armedItem;
   *  talkScript = [GS+0x330] headSeq, the REAL TalkBut gate singleton —
   *  GOT 0x93cfac -> GameSwitch @0x9537e0, `ldr [r2,#0x330]` @0x15e3a6).
   *  [p6-AO round 10] backFlag is LIVE (rop6-hud-back-singleton CLOSED):
   *  [Event+0x10] @0x9538b0 (GOT 0x93d124; literal 0xffffd588 @0x15e180)
   *  is op127's word (fresh -1 @0x17700a; writer @0x14b006, 379 shipped).
   *  [p6-HT] SETTLED on the THEATER blob (the old "BackBut -> mot 3" note
   *  read the sprite-end's CheckCloseMot ARGUMENT as the close MODE): the
   *  BACK TAP is the only arm of IngameClose mode 1 — _sgBackBut__OnAction
   *  @0x1af508 `movs r1,#1` @0x1af50a -> SetIngameCloseMot @0x1af37c, which
   *  stores the mode `strb r6,[r4,#0x114]` @0x1af3a2 (the other callers pass
   *  2 Talk @0x1af4fe, 0 Item @0x1af516, 4 Menu @0x1af52e, and 3 from the
   *  RunEventScript tail @0x1c9002-08). [0x11c] is a SEPARATE selector of
   *  which sprite-end completes the close: 1 while MenuBut (+0xa8) shows
   *  (r3=1 @0x1af3a0, bpl @0x1af3ae, strb @0x1af3ce), else 2 (ItemBut
   *  +0xbc), else 3 (BackBut +0xdc), else 0 + IngameClose at once
   *  @0x1af4c2-ca. So a Back tap closes on _sgMenuBut__OnSpriteEnd ->
   *  CheckCloseMot(1) @0x1af748 -> IngameClose @0x1aefb4 -> `ldrb
   *  [r0,#0x114]`=1 -> RunEventScript([Singleton<Event>+0x10],0)
   *  @0x1aeff8-@0x1af006 (slot 0x9ef80c -> _pInstance @0xa06918, the SAME
   *  word op127's T case writes: `str r2,[r3,#0x10]` @0x19b776). Mode 3
   *  (RunSavedScriptNum) is armed only by that RunEventScript tail. vm.js's
   *  "_sgBackBut__OnAction -> 1" is the right side. */
  function hudInputs() {
    return rop6BuildHudInputs(session, tables);
  }
  /** [p6-AS step 7] H-CH1: the HUD toggle store ([Item+0x29] = button^1,
   *  ChangeItemToggleBut @0x15e44c @0x15e45e-60). The host routes the
   *  `rop6-hud-toggle` intent here with (open ? 0 : 1). */
  function setItemUseFlag(button) {
    return session.setItemUseFlag(button);
  }
  /** [p6-AO] AM handoff applied — the talk portrait wears the equipped
   *  costume. `EventChar::SetTalkCharCos(int charIdx, int slot) @0x16149c`,
   *  per its bytes: the char table row = manager field 0x30 = enum 13
   *  (SET_13, tables.js registry @0x192632) with stride 16
   *  (`add r3,r3,r8,lsl#4` @0x1614d8), model index = s16@+6 (`ldrsh
   *  [r3,#6]` @0x1614dc -> InitCostumeModel @0x145c54 @0x1614e0); the two
   *  ChangeCostume legs @0x1614f8-@0x16151c take slots 0 (head) / 1 (body)
   *  with `GetCosData(char, slot, 1) @0x151eb9` = buy[slot+2*char] falling
   *  back to wear when buy is -1 (@0x151ef2-@0x151efa); ChangeCostume
   *  @0x1458bc ([p6-AS]: the salvage cited @0x1458fc, +0x40 INSIDE the same
   *  function — the bl targets @0x161500/@0x16151c are the @0x1458bc entry)
   *  stores the idx into the model's selection vector and rebuilds. The LAYER plan
   *  mirrors the ui lane's resolution (`partLink` @0x144b7c drives which
   *  part's costume shows through a layer; a -1 match KILLS the layer
   *  @0x145880/@0x1452a6; per-frame records stay REFUSED — the render/costume
   *  refusals). [p6-AO step b] The armed lane is T246/247/248
   *  (GetCosData-gate skip bne.w @0x19a858, orrs @0x19a856 — AV48 C6:
   *  @0x19a846 is movs r2,#1 / ChangeScriptCos =O244 @0x198ce4 /
   *  ReturnScriptCosData =O245, T16 @0x19a816 — the loop publishes this
   *  from the STORE, never from a block). */
  function setCostumeCatalog(catalog) {
    costumeCatalog = catalog && Array.isArray(catalog.models) ? catalog : null;
    return { attached: !!costumeCatalog };
  }
  function talkPortrait() {
    const speaker = published.print?.nameId;
    // [p6-TXT] F04: a speaker >= 100 is the SAME character as speaker % 100
    // (EventChar::CheckSameCharacter theater @0x1b233c: -1 never matches,
    // else a%100 == b%100; callers GetCharPosition @0x1b23a8, DrawNameTag
    // @0x1b2532, DrawTalkChar @0x1b29e8, PrintTextStart @0x1b4e9c).
    // DrawTalkChar draws the PLACED chars and uses the match only for the
    // speaking state, so a variant reaches its char's portrait only while that
    // char is placed (block 8037: two speaker-105 lines precede PLACE(char 5)).
    const variant = Number.isInteger(speaker) && speaker >= 100;
    const charId = variant ? speaker % 100 : speaker;
    if (!Number.isInteger(charId) || charId < 0) return { portrait: null };
    if (variant && !talkPlacementByChar.has(charId)) return { portrait: null, refusal: `rop6-portrait-variant-unplaced-${speaker} (char ${charId} not placed: the device draws only placed chars)` };
    if (!costumeCatalog) {
      return { portrait: null, refusal: 'rop6-portrait-no-catalog (host attaches parseRoP6CostumeCatalog via setCostumeCatalog — SetTalkCharCos @0x16149c)' };
    }
    const s13 = tables?.sheets?.SET_13;
    if (!s13) return { portrait: null, refusal: 'rop6-portrait-no-set13 (SET_13 not staged)' };
    if (charId >= s13.count) {
      return { portrait: null, refusal: `rop6-portrait-name-${charId} (SET_13 rows 0..${s13.count - 1}; @0x1614dc add.lsl#4 has no bounds check — the port refuses)` };
    }
    const dv = new DataView(s13.rows.buffer, s13.rows.byteOffset + charId * s13.stride, s13.stride);
    const modelIdx = dv.getInt16(6, true); // @0x1614dc-@0x1614e0
    const model = costumeCatalog.models.find((m) => m.index === modelIdx);
    if (!model) return { portrait: null, modelIdx, refusal: `rop6-portrait-model-${modelIdx} (no catalog model with that index)` };
    const gs = session.gameSwitch;
    const cosOf = (slot) => {
      // GetCosData @0x151eb9, all legs incl. the -1 errors (same shape the ui
      // store committed): a slot outside the heap arrays (2 i32 per character,
      // SaveCosData @0x151dd6/@0x151de8) answers -1 — the engine's unguarded
      // `add r1,r2,r1,lsl#1` would read past them; the port does not.
      const idx = slot + 2 * charId;
      if (slot < 0 || slot >= 2 || idx >= gs.costume.buy.length) return -1;
      const b = gs.costume.buy[idx] | 0;
      return b === -1 ? (gs.costume.wear[idx] | 0) : b; // @0x151ef2-@0x151efa
    };
    const layers = model.layers.map((l) => ({
      layer: l.index,
      partLink: l.partLink,
      costumeIdx: cosOf(l.partLink),
      baseSet: l.baseSet,
      set: roP6CostumeLayerSet(costumeCatalog, model, l.partLink, cosOf(l.partLink), l.index),
      anchorX: l.anchorX,
      anchorY: l.anchorY,
    }));
    return { portrait: { charId, modelIdx, layers } };
  }

  /** Build a scene view for the painter: clear, published dialogue text,
   *  the FIELD ops with the touch-ring stepped per draw (AH handoff: hosts
   *  step `roP6FieldStepTouchEffect` per draw — this IS the draw moment;
   *  the ring's life rides set 135 in the host's `sprites` map, and without
   *  it the ring persists to the next arm exactly like the engine's
   *  unknown-cut sprite @0x1ac92e-@0x1ac938), and the costume portrait plan
   *  (AM handoff — static layers from the matched sets; per-frame records
   *  stay refused). */
  function placedPortraits() {
    const normSpeaker = rop6NormalizedSpeaker(published.print?.nameId);
    return rop6PlacedPortraits(
      sceneFx,
      talkPlacementByChar,
      (id) => talkPlacement(id).y,
      surface,
      (charId) => (published.print?.text && charId === normSpeaker ? talkPortrait() : null),
    );
  }
  function sceneView() {
    // [p6-TXT] RC2-02 (@0x23ba58/@0x23ac48, @0x1b1994/@0x1b1a00, @0x1b4f16/@0x1b4f20), ring @0x1ab704-@0x1ab716.
    return rop6BuildSceneView(sceneFx, {
      published, surface, tables, session, measureBytes, fieldView, sprites, liveOf, talkPortrait, placedPortraits, talentUi, timerTutorial, opts,
    });
  }

  const rbFacade = { // [p6-RB] PH-01: returned below with its player verbs wrapped (ROP6_PLAY_PLAYER_VERBS)
    get status() { return status; },
    get block() { return block; },
    get frame() { return frame; },
    get refusal() { return refusal; },
    get published() { return published; },
    get lastSave() { return lastSave; },
    get lastChapterClear() { return lastChapterClear; }, // [P6-C08]
    waits: () => session.waits(),
    // [p6-W] the route surface: the engine's own event stream for this frame —
    // the item-got lane (H8) rides it with a NAME, never silently.
    events: () => lastEvents.map((e) => ({ ...e })),
    crossState: () => ({
      pending: session.ingameArm(), chases, crosses,
      exitArm: lastExitArm, // [p6-AJ] the [IE+4] value the last consume cleared
      path: [...crossLog],
      defOffset: session.defOffsetState(),
      staleFires, // [P6-C04] record-less fires: only the walker's never-loaded leg (no field shown, holdUnshownField off)
      unattended, // [p6-RB] PH-01: consecutive fires since the last player verb (the budget's count)
      pathDropped: crossDropped, // [p6-RB] PH-01: entries the live-host cap dropped from the path's head
    }),
    lifecycleSave, // [p6-RB] PH-14: the block-start save the host runs on hide/pagehide
    startBlock,
    tick,
    advanceText,
    answerChoice,
    releaseChoiceRow, // [P6-C03] the player's release (ChangeAnsMot) — the host's only choice verb
    choiceClose, // [P6-C03] the close in flight (painters / oracle)
    lastSelectClose: () => (lastSelectClose ? { ...lastSelectClose } : null),
    closePopup,
    resolvePrintPopup,
    releaseSeamPark,
    // [p6-AS step 6] H-CF1b/H-CF2: the talk-cell verbs (session owns the bytes).
    setSkip,
    changeAutoMode,
    openBacklog,
    closeBacklog,
    setStaffWord,
    setStaff,
    resolveMono,
    patchPolicy,
    // [p6-AC] the player's verdict hands (drive the 5754afe models with the REAL
    // touch stream) + the field lanes (the collision fire @0x1aca80, the
    // map-first fire @0x177a70, the slm record application).
    qteTouch,
    talentPress,
    talentRetry, // [p6-AO round 10] the op151 retry verb (QuitGameStart @0x15bc54)
    // [p6-AS step 5] H-BB3: the talent shadow (+0x274 mirror, process-lifetime,
    // never cleared by scenes). [step 6] the rescue-assumption counter is
    // RETIRED with the disproven rescue (fresh holds stop by name now).
    talentShadow: () => (talentUi ? talentUi.state().state : talentShadow), // [p6-TL] the clock's +0x274 when on
    // [p6-TL] the Talent form as the player sees it (null without the clock):
    // title/restart/success card, text box line, monologues, answer pair +
    // countdown digit, gauge, darkness — the host paints this.
    talentView: () => (talentUi ? talentUi.view() : null),
    talentUiOn: () => talentUi !== null, // [p6-TL]
    talentGhost: () => ({ count: talentGhost.count, first: talentGhost.first ? { ...talentGhost.first } : null, last: talentGhost.last ? { ...talentGhost.last } : null }), // [p6-TL] the named unwind ghost (rop6-talent-ghost-tail): count + first/last op
    // [p6-TL] the player's swipe on the form (state 8 talk-stop: dx/dy = the
    // finger's travel from its press point, design px — _pnlTAll__OnKeypress
    // @0x1acedc acts past 99 px while the stop window is armed).
    talentSwipe: (dx, dy) => (talentUi ? talentUi.swipe(dx, dy) : { status: 'ignored', why: 'no-talent-ui' }),
    talentPauseTextAndVoice, // [P6-C05] the Cancel's PauseTextAndVoice(1) leg (host: before opening the restart popup)
    talentPopClose, // [P6-C05] PopCloseCB (host: at the restart popup's close-motion end)
    minigameInput,
    fieldTap,
    // [p6-AO] AH handoff: the screen-coordinate field tap (hit test + ring arm +
    // the @0x1aca80 fire) and the live view for hosts/tests.
    fieldScreenTap,
    fieldPan,
    fieldView: () => fieldView,
    // [p6-AO] the last record applied to the shown map (the @0x177aba/@0x177ad2 leg)
    fieldSwap: () => lastSwap,
    // [p6-AS] the ShowField HOLD the owed moment is waiting out, or null. [P6-C04] {map, frames[, art: true][, failed: {part, why}][, overdue: true]}; the host watches it to re-ask the missing record (design §8 H2).
    holdField: () => (fieldHold ? { ...fieldHold } : null),
    // [p6-FA8B] the map id a ShowField moment still owes (null = the moment fired):
    // the host's deferred verb fire retires itself once this reads null.
    swapNeed: () => showFieldNeededMap(),
    // [P6-C04] the load-ready policy for any map ({map, record, art, ready, failure}, the
    // predicate the owed moment and the mapFirstScript verb use), the host's loader verdict
    // (recoverable, reported on the refusal surface) and the same-target retry.
    fieldLoadState: (map) => fieldLoadState(map),
    fieldLoadFailed,
    retryFieldLoad,
    // [p6-AO] the cSlm residency lane (LoadResourceData @0x1af740 keeps all 542
    // records resident from boot): register a shipped record so a later
    // ShowField moment can swap to it, WITHOUT touching the session lanes.
    preloadFieldBytes,
    mapFirstScript,
    loadFieldBytes,
    // [p6-AJ] the StartGame lane (SET_16 EpiGoal arm + the [GS+6] episode word)
    // and the epi-state read for host screens (GetEpiState @0x152c88).
    startEpisode,
    epiGoalRow,
    // [p6-AO] the SET_15 hub-map read (the false arm's Map+8 @0x17644e) and the
    // per-episode CONTINUE pointer (GetBigGoalIdxByEpiNum @0x1507d8).
    epiHubMap,
    bigGoalIdx,
    getClearGoalState, // [p6-AS] H-AX1: the clear-pool read (GetClearGoalState @0x152458)
    // [p6-AS step 6] H-CD2 anchor B: the mission-lane reads + the [GS+6] word.
    getGoalState,
    smallGoalSlots,
    hintSlots,
    getHintStateByGetIdx,
    getHintNewByGetIdx,
    setHintReadByGetIdx,
    epiNum,
    // [p6-AO] the in-game menu verbs — the UI lane's wiring contract:
    // `play.openIngameMenu(mot)` arms SetIngameCloseMot @0x15e504 (0 item /
    // 1 back / 2 talk / 4 menu / 3 script-armed), `play.closeIngameMenu()`
    // runs IngameGame::IngameClose @0x15e13c and the loop chases the fired
    // id through the band lane at the next tick.
    openIngameMenu,
    closeIngameMenu,
    menuState: () => session.menuState(),
    // [p6-CT] the countdown timers: the host's HUD-draw hook (resume leg
    // @0x1af7a2), the three-slot view (painters + the rop6Timer oracle) and
    // the continue lane's carry load (LoadTimerData @0x1b3a90).
    timerHudDraw,
    completeTimerTutorial,
    timerState,
    timerLoad: loadTimerCarry,
    // [p6-AS step 7] H-CH1/H-CH2: the inventory verbs + the HUD inputs.
    invenUse,
    invenPass,
    invenMerge,
    invenMergePopClose,
    invenClose,
    setItemUseFlag,
    // [p6-AO round 11] H-LX1-2: the cursor ARM for the inventory (P6-CH
    // calls this; Item::UseSpecificItem @0x19e6d9 (T) via the session —
    // the engine's ONLY arm path, since all 294 T-op234 sites are -1).
    // Rules (device): idx==-1 disarms; else the id must be HELD
    // (IsHaveItemIdx @0x19e698) with a slot (@0x19e6b4) or the call is a
    // silent no-op — {armed:false} either way, {armed:true,slot} on an
    // arm. A field tap with an armed cursor changes NOTHING in the
    // dispatch (T __InputProc_Collision @0x202831 stores only +0x91/+0x88;
    // the fired block reads the arm via op211/op206 — 4039's post-tap
    // op234(-1) is the in-script proof the arm survives taps).
    useSpecificItem: (idx) => session.useSpecificItem(idx),
    hudInputs,
    itemState: () => session.itemState(),
    // [p6-AO round 10 step b] H-CC5 (CC handoff): the title-host audio
    // object rides the loop (null when hostless — CC guards by typeof).
    audio,
    // [p6-AS step 7] H-CG1: the save-lock byte + the save/load legs.
    setSaveLock,
    saveLockState: () => saveLocked,
    saveManual,
    loadManual,
    restoreInventory, // [p6-AO round 10] the `inv` restore verb (Item::LoadInven @0x14df34; the app resume hunk calls it)
    restoreScriptVars, // [p6-SF2] the `vars` restore verb (LoadScpVariable @0x18ec4d; the app resume hunk calls it)
    mapTail, // [p6-RS] the port's {Map+8, Map+0xc} (what every save write carries as `map`)
    continueSaved, // [p6-RS] the device Continue: LoadDData's Map restore + the state-5 ShowField moment
    loadSavedD, // [P6-C09] the Continue's D file: GameSwitch::LoadDData (+ the episode word Load case 1 leaves)
    loadCheckpoint, // [P6-C02] Load case 1 @0x1f0dd2: the one checkpoint install (Continue legs + loadManual)
    restoreCoverSnap, // [p6-FAN] gap 4: the cover restore verb (SetEffect_bySaveData @0x1a6ba4; the app resume hunk calls it)
    executedBlocks: () => session.executedBlocks(), // [p6-AO round 10] H-AT2: the executed-block ring (cap 64) for the verifier
    menuCreateArg,
    // [p6-AS step 7] H-AX8/H-CI3/H-CI4: the router + hub loop-dep surface.
    option9,
    summaryPool,
    collectionSw,
    challengeQueue, // [p6-SF2] XS-G8: the host toast-queue drain (ShowChallPop @0x1a1bad pops + refused task-0x29 posts)
    missionDeps,
    surfaceDeps,
    mainmenuFeeds,
    continueSave,
    // [p6-AO] the widget-circle radii (AG handoff, [p6-AS] lazy): {tab: 0x4b
    // baked @0x1a3ce4, rush/release: live heights/2 once that kind's element
    // constructed and its read landed}. Await the getter after parking on the
    // kind to make the live radii deterministic in tests; with no rush/release
    // element ever armed it resolves false and the transport read ZERO files.
    get qteWidgets() {
      const ps = [...qteWidgetLoads.values()];
      return ps.length
        ? Promise.all(ps).then(() => ({ rush: qteRadiusByKind.rush, release: qteRadiusByKind.release }))
        : Promise.resolve(false);
    },
    qteWidgetsReady: () => Number.isInteger(qteRadiusByKind.rush) && Number.isInteger(qteRadiusByKind.release),
    // [p6-AO] AM handoff: the talk portrait (static layer plan from the matched
    // sets; per-frame records refused). Host attaches the parsed catalogue.
    setCostumeCatalog,
    talkPortrait,
    talkPlacement, // [p6-AS step 3] H-AY2/H-AY3: per-char { slot, motion, flag, y } (+ shake when armed)
    talkShakeOffset, // [p6-AO round 10] per-frame { dx, dy } (DrawTalkChar @0x161bc2-e2; AY consumes)
    objMotion, // [p6-AO round 10] the live op122 retarget per field uid (ChangeMotion @0x1adcf0; AY consumes)
    coverView: () => coverLane.view(), // [p6-FA] this frame's cover ops {ops,nudge,applied,sub,kind,queued} (GameEffectObj_Cover)
    artState: () => ({ holds: { ...artHolds }, late: { ...artLate }, coverWait: coverArtWait, shownVia }), // [p6-FA] MF3 art-gate counters (QA) + how the shown field came up; [P6-C04] late.field stays 0 (no art-less reveal any more); late.cover is the cover lane's allowance
    liveEventables, // [p6-FA] MF4 the shown field's eventable objects as the live HitTest resolves them (null = no view)
    fieldLiveObject: (o) => roP6FieldLiveObject(o, liveOf), // [p6-FA] MF4 a field view object as the device holds it now
    talentFinger, // [p6-AS step 3] H-AZ1/H-AZ2: { talentStage, talentPair } for the ui finger
    costumeCatalogForPaint: () => costumeCatalog, // [p6-AS step 3] H-AY1: the attached catalog (or null)
    epiState: (id) => session.getEpiState(id),
    ingameArm: () => session.ingameArm(),
    verdictState,
    fieldState: () => session.fieldState(),
    // [p6-AO step g] P6-PP handoff: the backlog lines for the BacklogMenu-by-
    // touch lane. The log fills via op64/mono (BackLogDataManager::AddLog
    // @0x15d160 drop rules, vm.js:1675/1728) and rides vmPrintState().backlog
    // frozen (vm.js:3470); this exposes that same array, nothing invented.
    backlogLines: () => session.vmPrintState().backlog,
    // [p6-AC] the armed-def-offset lane, exposed for hosts/tests that position
    // the scene between blocks (op73/op74 arms it from script; this is the same
    // Event+4/[Event+8] state @0x176460-@0x176462).
    defOffsetState: () => session.defOffsetState(),
    loadDefOffset: (offset, locked) => session.loadDefOffset(offset, locked),
    // [p6-SV4] H1 (owner AO): the VM-variable lane for state identity — the session already exposes
    // readVar/writeVar (vm.js, bank 'global'|'local'); the loop passes them through so the solver's
    // state key and checkpoints carry the hidden counters (the belt scores live in globals).
    readVar: (bank, idx) => session.readVar(bank, idx),
    writeVar: (bank, idx, v) => session.writeVar(bank, idx, v),
    doSave,
    autosave,
    saveOpt, // [p6-AS step 6] H-CE2: the Opt-lane persist (9 bytes + store)
    readPosition,
    sceneView,
    state: () => session.state(),
    gameSwitch: () => session.gameSwitch,
    // [p6-AS step 8] the guest's GameUtilNetwork (net.js) bound to the
    // offline server: the tick's busy branch pumps it before releasing
    // net-family parks. netLogin runs the start chain explicitly (the
    // title auto-pass covers the browser; the chain is proven in-process).
    net,
    netPopup: () => (net.sd.popup ? { ...net.sd.popup } : null),
    netPopupChoice: (option) => net.popupChoice(option),
    netLogin: () => net.runLoginChain(),
    // [p6-AS step 11] H-AX11: the ScreenRate gate bytes (chosen/fullview/serverFlag).
    screenRateGate,
    dispose() {
      fieldRecords.clear();
      fieldLoadFailures.clear();
    },
  };
  return rbWrapPlayerVerbs(rop6AttachPlayFacade(rbFacade, { sceneFx, session, surface, talentUi, opts, completeTimerTutorial, getTimerTutorial: () => timerTutorial, getFieldView: () => fieldView, placedPortraits, sceneView, publishedOf: () => published }), () => { unattended = 0; }); // [p6-RB] PH-01: every player verb ends the unattended chain
}

/** [p6-RB] PH-01: wrap the facade's player verbs (ROP6_PLAY_PLAYER_VERBS) so
 *  each call ends the unattended chain FIRST (whatever the verb then answers
 *  — a refused tap is still the player's touch). minigameInput resets only
 *  for a player action (a string other than the host's per-frame 'tick'
 *  pump; a function argument is the host's read-only snapshot). Internal
 *  calls inside the loop never pass through here. */
function rbWrapPlayerVerbs(facade, reset) {
  for (const name of ROP6_PLAY_PLAYER_VERBS) {
    const fn = facade[name];
    if (typeof fn !== 'function') continue;
    facade[name] = name === 'minigameInput'
      ? function rbPlayerAction(action, ...args) {
        if (typeof action === 'string' && action !== 'tick') reset();
        return fn.call(this, action, ...args);
      }
      : function rbPlayerVerb(...args) {
        reset();
        return fn.apply(this, args);
      };
  }
  return facade;
}

// (re-export the text layout/paint pair so a host that only imports boot can
//  paint the published dialogue without reaching into render/rop6 directly.)
export { layoutRoP6Text, paintRoP6Text, getRoP6SoundFileName };
