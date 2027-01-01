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

import { parseRoP6Tables, getRoP6SoundFileName, getRoP6Text, getRoP6Cell } from '../core/tables.js'; // [p6-TL] getRoP6Cell: the SOUND length for talent lines
import { parseRoP6ScriptFile, parseRoP6Script, countRoP6Script } from '../core/script.js';
import { releaseDrawable } from '../../../platform/adapters/resource-scope.js';
import { isPackError } from '../../../platform/primitives/errors.js';
// The LZMA-ALONE stream decoder: pack 6's `LzmaDecode` @0x1fb565 is
// BYTE-IDENTICAL to pack 5's (round 2), so the shared decoder is reused
// (round-2 result: "that code is reused"), not re-written here.
import { decompressLzmaAlone } from '../../../platform/primitives/lzma.js';
import { rop6Ph2ProfileOf } from '../resources/asset-transport.js'; // [p6-PH2] the host's transport profile (title first, the rest in the background)
import { rop6Ph2XlsxPayloads, rop6Ph2ScriptPayloads, rop6Ph2Predecompress } from '../resources/boot-predecompress.js'; // [p6-PH2] boot LZMA in the decode worker, replayed into the unchanged parsers
import { rop6FetchManifest, rop6Ph3EffectiveMs, rop6AudioHasFromManifest } from '../resources/slim-manifest.js'; // [p6-PH3] the title's own manifest part (dist bundle only) + the size-normalized deferral probe + PG6-18 audio predicate
import { rop6ChunksFromDecode, ROP6_VM_SEAM_KINDS, ROP6_VM_NET_PARK_KINDS } from '../core/vm.js';
// [p6-AC] the committed verdict-model API (5754afe) — IMPORT ONLY: the models'
// internals are P6-AB's (numeric-lane work in flight); the loop consumes the
// record and never edits it. qte.js/talent.js/minigame.js decode the raw fwd
// bytes the vm verdict emits now carry (R §1 OP DECODE offsets).
import { roP6QteFrameWidth, roP6QteScaleFromWidth } from '../core/minigames/qte.js';
import { createRoP6TalentUi, ROP6_TALENT_TUTORIAL_SPECS } from '../ui/talent-screen.js'; // [p6-TL] the Talent form clock (opt-in: createRoP6PlayLoop({talentUi:true})) + the no-form device sites
// [p6-AC] the field record reducer (P6-AD's, committed API — import only): the
// children walk reuses its table discipline; the band (+0x20) and scriptNo
// (+0x2c) words are read HERE because field.js does not parse them yet
// (Y-endings.md §7 handoff; @0x177ad2 / @0x1ad58d cited in rop6FieldRecord).
import { parseRoP6Field, roP6FieldSceneOps, roP6FieldStepTouchEffect, roP6FieldCameraFocus, roP6FieldSetPanList, roP6FieldStepPan, roP6FieldSetShake, roP6FieldDrawOffset, roP6FieldSetZoom } from '../render/field.js'; // [p6-FA] + the live object and its areas (MF4) + pan/shake/zoom (PG6-16)
import { roP6FadeRecord, beginRoP6Fade, stepRoP6Fade, roP6FadeLayerOp } from '../render/fade.js';
import { createRoP6EffectManager, roP6EffectFromOp, createRoP6EffSprTable, roP6EffSprRealIdx, describeRoP6LoadEffSpr, roP6FadeStageOps, rop6FlashLightPlan, rop6CameraFocusPlan } from '../render/effects.js';
import { roP6PortraitOrigin, roP6PortraitSlotTick, roP6CostumeCutTick, roP6PortraitCut } from '../render/paint.js';
import { planRoP6Scene } from '../render/scene.js';
import { ROP6_OPCODES } from '../core/opcodes.js';
import { ROP6_TYPING_PAUSE_FORM, ROP6_TYPING_TALK_LINES, ROP6_TYPING_MONO_LINES, createRoP6TypingFont, roP6KeyProcPrint } from '../core/text-print.js';
import { createRoP6MonoFade, stepRoP6MonoFade, tapRoP6MonoFade } from '../core/mono-fade.js';
import { beginRoP6SpriteFade, stepRoP6FadeHide, stepRoP6FadeShow, stepRoP6FadeChange } from '../render/field-animation.js'; // [p6-FAN] the cut/fade animator (guest ticks)
import { resolveRoP6PatchPolicy, applyRoP6Patch } from '../core/patches/policy.js';
import { createRoP6GameSwitch } from '../core/save.js';
import { createRoP6AudioController } from '../core/audio.js';
import { roP6TutorialRow, ROP6_TIMER_TUTORIAL_SPEC } from '../core/timer.js'; // [p6-CT] the countdown timers
import { ROP6_SCREENRATE_VIEWPORT_CALLEE } from '../ui/screen-rate.js';
import { parseRoP6Form } from '../ui/forms.js';
import { rop6AdjustFormTree } from '../ui/summary.js'; // [p6-VPF] F4: title art paints ANCHORED
// [p6-AS step 7] H-CG1: the save/load legs (import only — the CG module owns
// the dialog; the loop runs the SAME commits through one path, not both).
import { roP6SaveLeg } from '../ui/save-load.js';
import { roP6EpisodeRowsModel, mountRoP6EpisodeScreen, mountRoP6MainMenuScreen, ROP6_EPISODE_FORM, ROP6_MAINMENU_FORM } from '../ui/screens.js';
import { createUiSession, dispatchKeypress, touchType, ROP6_TOUCH_RELEASE } from '../ui/input.js';
import { isAreaInner } from '../ui/hittest.js';
import { createRop6AssetLoader } from '../resources/assets.js';
import { parseRoP6SpriteSet, describeRoP6Cut, describeRoP6Frame } from '../render/sprite.js';
import { rop6SettledSteady } from '../render/spritestate.js'; // [p6-VPF] VPF3: title loops settle per NextCut
import { layoutRoP6Text, paintRoP6Text, ROP6_FONT_FAMILY, ROP6_FONT_SLOTS } from '../render/text.js'; // [p6-TXT] slots
import { rop6TalkNameTag, stripRoP6TagBytes } from '../ui/dialogue.js'; // [p6-TXT] F03 name tag + typing plain text
import { paintCflBlit as paintRoP6Blit, describeCflBlit as describeRoP6Blit } from '../../../platform/primitives/cfl-draw.js';
import { rop6InitPlayLoopRt } from './boot-state.js';
import { rop6BuildPlayFacade } from './boot-facade.js';
import { rop6MotionParkReady, ROP6_HELD_MOTION_PARKS } from './boot-tick.js'; // [P0-09] live-park predicate (also registered on rt)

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
  const tail = control?.tail;
  if (tail && Array.isArray(tail.slots)) {
    const decoded = [];
    for (const slot of tail.slots) {
      if (slot.set < 0 && slot.data < 0) break; // (s16)-1 pad
      decoded.push({ set: slot.set & 0xffff, data: slot.data & 0xffff });
    }
    return decoded;
  }
  const raw = tail?.raw;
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

/** Title driver offsets whose visibility the TitleMenu driver owns. */
const ROP6_TITLE_TOUCH_OFF = 496;
const ROP6_TITLE_LOGO_OFF = 612;
const ROP6_TITLE_ACCOUNT_OFF = 812;

/**
 * Intersect a control rect with its inherited panel clip and the surface.
 * @param {{x:number,y:number,w:number,h:number}} parent
 * @param {{x:number,y:number,w:number,h:number}} rect
 * @param {{width:number,height:number}} surface
 * @returns {{x:number,y:number,w:number,h:number}}
 */
function rop6TitleClipOf(parent, rect, surface) {
  const x = Math.max(0, parent.x, rect.x);
  const y = Math.max(0, parent.y, rect.y);
  const r = Math.min(surface.width, parent.x + parent.w, rect.x + rect.w);
  const b = Math.min(surface.height, parent.y + parent.h, rect.y + rect.h);
  return { x, y, w: Math.max(0, r - x), h: Math.max(0, b - y) };
}

/**
 * Settled (state, tick, cut) for one title group at a form age: construct
 * state-0 appear auto-advances to steady slot 1 when slot-0 cuts finish, and
 * slot 1 steps at the remaining tick (ProcessTick @0x246e7a).
 * @param {any} plan
 * @param {number} tick form age in guest ticks
 * @returns {any} rop6SettledSteady result
 */
function rop6TitleSettledFor(plan, tick) {
  return rop6SettledSteady(plan.slots, 1, tick, plan.parsedFor);
}

function rop6BuildTitleControlCall(control, ctx) {
  const { bgControl, bgCall, plans, settledByOffset, clip, touchVisible } = ctx;
  if (control === bgControl && bgCall) return bgCall;
  // The account group stays driver-hidden on the idle title (no native op
  // at any captured age); the touch prompt appears only after the logo
  // shine leaves its first cut (TitleMenu driver visibility).
  if (control.offset === ROP6_TITLE_ACCOUNT_OFF) return null;
  if (control.offset === ROP6_TITLE_TOUCH_OFF && !touchVisible) return null;
  const plan = plans.find((p) => p.control === control);
  if (!plan || !plan.byData) return null;
  const settled = settledByOffset.get(control.offset);
  if (!settled || !settled.slot) return null;
  const lane = plan.byData.get(settled.slot.data);
  if (!lane) return null;
  const parts = lane.cutFrames[settled.cutIdx];
  if (!parts) return null;
  const live = lane.cuts.length > 1;
  return {
    kind: 'sprite', parts, reg: control.id16, live,
    set: settled.slot.set, data: settled.slot.data, cutIdx: settled.cutIdx,
    state: settled.state, tick: settled.tick, clip,
  };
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

function rop6ValidateTitleHostInputs({ fetchBytes, tables, surface }) {
  if (typeof fetchBytes !== 'function') fail('title hosts: fetchBytes required');
  if (!tables?.sheets?.SET_01) fail('title hosts: parsed xlsx tables required');
  if (!surface || !Number.isInteger(surface.width) || !Number.isInteger(surface.height)
    || surface.width <= 0 || surface.height <= 0) {
    fail('title hosts: live surface {width,height} required (never a baked size)');
  }
}

function rop6CollectTitleCutImages(parsed, cut, needTitleImages) {
  const rawFrame = parsed.frames[cut.frame];
  if (!rawFrame) return;
  for (const part of rawFrame.parts) {
    const key = `${parsed.header.imageSetNo}/${part.image}`;
    if (needTitleImages.has(key)) continue;
    needTitleImages.set(key, { set: parsed.header.imageSetNo, img: part.image });
  }
}

function planRoP6TitleCutFrames({ parsed, origin, rec, set, imageCache }) {
  const dims = {
    get: (i) => {
      const found = imageCache.get(`${parsed.header.imageSetNo}/${i}`);
      return found ? { w: found.w, h: found.h } : null;
    },
  };
  // Precompute every cut's parts (the stepper selects per drawList tick;
  // frame/part links apply canonically inside describeRoP6Frame —
  // DrawFrameImplFx @0x24cff8..0x24d208 — never re-applied here).
  const cutFrames = [];
  for (const cut of rec.cuts) {
    const planned = describeRoP6Cut(parsed, origin, cut, { set });
    if (!planned) { cutFrames.push(null); continue; }
    const framed = describeRoP6Frame(parsed, planned.frameIdx, {
      pt: planned.origin, extra: planned.cutExtra, fx: planned.fx, images: dims,
    });
    cutFrames.push(framed.parts.map((p) => ({ ...p, image: `${parsed.header.imageSetNo}/${p.image}` })));
  }
  return cutFrames;
}

function collectNeedRoP6TitleImages({ spriteSets, validGroups, needTitleImages, stats }) {
  const readyGroups = [];
  for (const g of validGroups) {
    const parsed = spriteSets.get(g.set);
    if (g.data >= parsed.spriteDatas.length) {
      stats.refusedGroups.push({ reg: g.control.id16, why: `data ${g.data} past set ${g.set} count ${parsed.spriteDatas.length}` });
      continue;
    }
    const rec = parsed.spriteDatas[g.data];
    for (const cut of rec.cuts) rop6CollectTitleCutImages(parsed, cut, needTitleImages);
    // The settled lane also paints the slot-0 appear data before the
    // auto-advance: its images are resident from the same load.
    const appear = g.slots && g.slots.length > 0 ? g.slots[0] : null;
    if (appear && appear.set === g.set && appear.data !== g.data && appear.data < parsed.spriteDatas.length) {
      for (const cut of parsed.spriteDatas[appear.data].cuts) rop6CollectTitleCutImages(parsed, cut, needTitleImages);
    }
    readyGroups.push({ ...g, parsed, rec });
  }
  return readyGroups;
}

async function loadRoP6TitleFormAssets({ fetchBytes, fetchJson, manifest, form, titleAdj, groups }) {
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
    validGroups.push({ control, set, data, slots });
  }
  const sortedSetIds = [...needSetIds].sort((a, b) => a - b);
  const loadedSetBytes = await Promise.all(
    sortedSetIds.map((setId) => fetchBytes(`blobs/sprite.png/1_${setId}.bin`)),
  );
  for (let i = 0; i < sortedSetIds.length; i += 1) {
    const set = sortedSetIds[i];
    spriteSets.set(set, parseRoP6SpriteSet(asU8(loadedSetBytes[i], `sprite set ${set}`), set));
    stats.setsLoaded += 1;
  }
  // Collect every referenced image key across valid groups and load concurrently (BR-08).
  const needTitleImages = new Map();
  const bgControl = rop6SeedTitleBgImage(form, needTitleImages);
  const readyGroups = collectNeedRoP6TitleImages({ spriteSets, validGroups, needTitleImages, stats });
  await rop6LoadTitleImages(assets, needTitleImages, imageCache, stats);
  const bgCall = rop6BuildTitleBgCall(bgControl, titleAdj, imageCache);
  for (const { control, set, data, parsed, rec, slots } of readyGroups) {
    // [p6-VPF] F4: plan at the cascade origin (authored fallback only when
    // the cascade refused — production always anchors).
    const ao = titleAdj ? titleAdj.get(control.offset) : null;
    const origin = ao ? { x: ao.x, y: ao.y } : { x: control.runtimeX, y: control.runtimeY };
    const cutFrames = planRoP6TitleCutFrames({ parsed, origin, rec, set, imageCache });
    if (!cutFrames[0]) { stats.refusedGroups.push({ reg: control.id16, why: 'cut-null' }); continue; }
    // Settled lane: pre-plan the slot-0 appear data too, so drawList can
    // paint the genuine construct -> steady progression per tick.
    const byData = new Map([[data, { cuts: rec.cuts, cutFrames }]]);
    const appear = slots && slots.length > 0 ? slots[0] : null;
    if (appear && appear.set === set && appear.data !== data && appear.data < parsed.spriteDatas.length) {
      const appearRec = parsed.spriteDatas[appear.data];
      const appearFrames = planRoP6TitleCutFrames({ parsed, origin, rec: appearRec, set, imageCache });
      if (appearFrames[0]) byData.set(appear.data, { cuts: appearRec.cuts, cutFrames: appearFrames });
    }
    const parsedFor = (/** @type {number} */ s) => spriteSets.get(s) ?? null;
    plans.push({ control, set, data, cuts: rec.cuts, cutFrames, slots, byData, parsedFor });
  }
  return { assets, spriteSets, imageCache, plans, stats, bgControl, bgCall };
}

function createRoP6TitleFormHost({ form, surface, policy, session, newGameBlock, groups, bgControl, bgCall, plans, stats, titleAdj = null }) {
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
    let phase = null;
    if (evt.phase === 'press') phase = 'press';
    else if (evt.phase === 'moved') phase = 'move';
    else if (evt.phase === 'release') phase = 'release';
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
  // [p6-VPF] Every title group settles construct-appear -> steady on the
  // form age (ProcessTick @0x246e7a): at age 45 the vignette @160 already
  // loops its steady data at the remaining tick, the logo @612 is still in
  // its appear data, and single-cut groups rest at slot 1. Multi-cut lanes
  // paint LIVE over the DP memo raster; single-cut lanes rasterise.
  function drawList(tick = 0) {
    if (!entered) throw new Error('rop6 title: enterForm required before drawList');
    const t = Number.isInteger(tick) && tick >= 0 ? tick : 0;
    const settledByOffset = new Map();
    for (const plan of plans) settledByOffset.set(plan.control.offset, rop6TitleSettledFor(plan, t));
    const logoSettled = settledByOffset.get(ROP6_TITLE_LOGO_OFF);
    const touchVisible = !!(logoSettled && logoSettled.slot && logoSettled.state === 1 && logoSettled.cutIdx > 0);
    let skippedHidden = 0;
    const calls = [];
    const rootClip = { x: 0, y: 0, w: surface.width, h: surface.height };
    const visitDraw = (/** @type {any} */ control, /** @type {any} */ parentClip) => {
      if ((control.idWord & 0x00008000) !== 0) { skippedHidden += 1; return; } // bit15 skip subtree @0x19d074 (p5 shape, re-checked)
      const adj = titleAdj ? titleAdj.get(control.offset) : null;
      const rect = adj ? { x: adj.x, y: adj.y, w: adj.w, h: adj.h } : { x: control.runtimeX, y: control.runtimeY, w: control.runtimeW, h: control.runtimeH };
      // A control draws under its ancestors' clip; its own rect clips only
      // its descendants (credit @412 clips to panel @376, not to itself).
      const childClip = rop6TitleClipOf(parentClip, rect, surface);
      const call = rop6BuildTitleControlCall(control, { bgControl, bgCall, plans, settledByOffset, clip: parentClip, touchVisible });
      if (call) calls.push(call);
      for (const child of control.children) visitDraw(child, childClip);
    };
    for (const top of form.children) visitDraw(top, rootClip);
    return freezeTitle({ formId: ROP6_TITLE_FORM_ID, calls, stats: { spriteCalls: calls.length, skippedHidden, imageKeys: stats.imageKeys } });
  }
  const formHost = { enterForm, handleInput, drawList };
  return { formHost, wiring };
}

const ROP6_TITLE_CANVAS_BLENDS = new Set([
  'source-over', 'multiply', 'screen', 'overlay', 'darken', 'lighten',
  'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference',
  'exclusion', 'hue', 'saturation', 'color', 'luminosity', 'lighter',
]);

/**
 * Paint one settled title sprite part through the genuine blit plan,
 * carrying the part's own blend (multiply strips etc.) under the call's
 * panel clip. Pixel-lane blends keep the shared blit path.
 * @param {any} ctx2d
 * @param {any} call
 * @param {any} part
 * @param {any} drawable
 * @param {any} im
 * @returns {boolean} painted
 */
function rop6PaintTitlePart(ctx2d, call, part, drawable, im) {
  const p = describeRoP6Blit({
    imgW: im.w, imgH: im.h, sx: 0, sy: 0, sw: im.w, sh: im.h, dx: part.x, dy: part.y, flip: part.flip, fx: part.fx,
  });
  if (!p.draw) return false;
  const blend = part.fx && typeof part.fx.blend === 'string' ? part.fx.blend : 'source-over';
  if (!ROP6_TITLE_CANVAS_BLENDS.has(blend)) { paintRoP6Blit(ctx2d, p, drawable); return true; }
  const d = p.draw;
  // Link-fx scale grows/shrinks the part about its centre (the device
  // DrawFrameImplFx scale leg), not about its top-left corner. The shared
  // blit planner only scales under its own flag bit, while the link leg
  // records the scale on fx directly — honour fx here.
  const dw = d.dw !== im.w ? d.dw : (part.fx && part.fx.scaleX !== 100 ? (im.w * part.fx.scaleX) / 100 : d.dw);
  const dh = d.dh !== im.h ? d.dh : (part.fx && part.fx.scaleY !== 100 ? (im.h * part.fx.scaleY) / 100 : d.dh);
  const drawDx = d.dx - (dw - im.w) / 2;
  const drawDy = d.dy - (dh - im.h) / 2;
  ctx2d.save();
  try {
    ctx2d.globalAlpha = d.alpha / 100;
    ctx2d.globalCompositeOperation = blend;
    if (Number.isInteger(call.set)) ctx2d.__rop6LastSpriteSet = call.set;
    if (d.flipX || d.flipY) {
      const piv = d.pivot || { x: drawDx + dw / 2, y: drawDy + dh / 2 };
      ctx2d.translate(piv.x, piv.y);
      ctx2d.scale(d.flipX ? -1 : 1, d.flipY ? -1 : 1);
      ctx2d.translate(-piv.x, -piv.y);
    }
    ctx2d.drawImage(drawable, d.sx, d.sy, d.sw, d.sh, drawDx, drawDy, dw, dh);
  } finally {
    ctx2d.restore();
  }
  return true;
}

/**
 * Paint one title call (panel-bg image or one settled sprite group under
 * its panel clip).
 * @param {any} ctx2d
 * @param {any} call
 * @param {any} drawables
 * @param {any} imageCache
 * @returns {{parts:number,pixels:number}}
 */
function rop6PaintTitleCall(ctx2d, call, drawables, imageCache) {
  let parts = 0;
  let pixels = 0;
  const isSprite = call.kind === 'sprite' && Number.isInteger(call.set);
  if (isSprite) {
    // Genuine sprite identity for this blit list (the art-host seam the
    // recording/browser adapters stamp planned parts through).
    try { ctx2d.__rop6SpriteQueue = [{ set: call.set, data: call.data, cut: call.cutIdx, part: 0 }]; } catch { /* expected: a plain ctx may refuse expandos */ }
  }
  const clipped = isSprite && call.clip && typeof ctx2d.beginPath === 'function';
  if (clipped) { ctx2d.save(); ctx2d.beginPath(); ctx2d.rect(call.clip.x, call.clip.y, call.clip.w, call.clip.h); ctx2d.clip(); }
  try {
    for (const part of call.parts) {
      const drawable = drawables.get(part.image);
      if (!drawable) continue;
      const im = imageCache.get(part.image);
      let painted = false;
      if (isSprite) painted = rop6PaintTitlePart(ctx2d, call, part, drawable, im);
      else {
        const p = describeRoP6Blit({
          imgW: im.w, imgH: im.h, sx: 0, sy: 0, sw: im.w, sh: im.h, dx: part.x, dy: part.y, flip: part.flip, fx: part.fx,
        });
        if (p.draw) { paintRoP6Blit(ctx2d, p, drawable); painted = true; }
      }
      if (painted) { parts += 1; pixels += opaqueOf(im.rgba); } // [p6-DP] PH-07: per-image memo
    }
  } finally {
    if (clipped) ctx2d.restore();
  }
  return { parts, pixels };
}

function createRoP6TitlePainter({ drawables, imageCache }) {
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
        const r = rop6PaintTitleCall(ctx2d, call, drawables, imageCache);
        parts += r.parts;
        framePixels += r.pixels;
      }
      paintedPixels = framePixels; // per-frame source-pixel total (not cumulative)
      return freezeTitle({ painted: parts, pixels: framePixels });
    },
    pixels: () => paintedPixels,
  };
  return painters;
}

function createRoP6TitleAudioHost({ tables, manifest, session, createAudioElement, audioLogCap, policy }) {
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
      // vol := opt in strict-original, so the live mix is mix(opt, opt) exactly like the device. Under ROP6-B21 the
      // stored vol is linear 100 (like initFirstVolValue/setVolumes), so the BGM opt scaling applies once: mix(opt, 100).
      const optVol = controller.getBusOption(0);
      controller.chSetVol(0, 0, applyRoP6Patch(policy, 'ROP6-B21', 'host/boot.playBgmBySheetId', { sheetId: id, optVol }) ? 100 : optVol);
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
  return { controller, audio };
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
  rop6ValidateTitleHostInputs({ fetchBytes, tables, surface });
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

  const loaded = await loadRoP6TitleFormAssets({ fetchBytes, fetchJson, manifest, form, titleAdj, groups });
  const { assets, spriteSets, imageCache, plans, stats, bgControl, bgCall } = loaded;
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

  const { formHost, wiring } = createRoP6TitleFormHost({
    form, surface, policy, session, newGameBlock, groups, bgControl, bgCall, plans, stats, titleAdj,
  });
  const painters = createRoP6TitlePainter({ drawables, imageCache });
  const { controller, audio } = createRoP6TitleAudioHost({
    tables, manifest, session, createAudioElement, audioLogCap, policy,
  });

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
      try { controller.stopAll(); } catch { /* expected: best-effort stop on dispose */ }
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
  'qteTouch', 'talentPress', 'talentRetry', 'talentSwipe', 'talentSkip', 'minigameInput', // [p6-INT3] TL x RB: talentSwipe is the player's talk-stop swipe (TL1); [P6-UI-15] talentSkip is the replay-skip verb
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

/**
 * Whether a mono record carries a valid typed win0 fade.
 * @param {any} m - the sceneFx mono record or a falsy value
 * @returns {boolean} true only for win0 records built from a typed fade
 */
function rop6MonoIsTypedWin0(m) {
  return Boolean(m && m.win === 0 && m.fade && Array.isArray(m.fade.tracks)
    && m.fade.tracks.length === 1 && m.fade.tracks[0] && typeof m.fade.tracks[0] === 'object');
}

/**
 * Whether a typed win0 fade has reached its hidden end state.
 * @param {any} m - the sceneFx mono record or a falsy value
 * @returns {boolean} true when no further typing draw may run for the record
 */
function rop6MonoTypedHidden(m) {
  if (!rop6MonoIsTypedWin0(m)) return false;
  return m.done === true || m.fade.done === true || m.fade.tracks[0].phase === -1;
}

/**
 * Line widths for a typed win0 text at the full surface width.
 * The host measurement callback wins when it returns integer widths.
 * The talk measurement fallback runs at the same full width otherwise.
 * @param {string} text - the mono text
 * @param {any} sceneFx - the live scene effects state
 * @param {any} measureBytes - the talk byte measurement callback
 * @returns {number[]} measured line widths in design pixels
 */
function rop6MonoWin0Widths(text, sceneFx, measureBytes) {
  const fullWidth = sceneFx.surface.width;
  if (typeof sceneFx.measureMonoLines === 'function') {
    let widths = null;
    try { widths = sceneFx.measureMonoLines(text, fullWidth); } catch { widths = null; }
    if (Array.isArray(widths) && widths.length > 0 && widths.every((w) => Number.isInteger(w) && w >= 0)) {
      return widths.slice();
    }
  }
  return rop6MeasureTalkWidths(text, measureBytes, fullWidth, sceneFx.patchPolicy);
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

/** Build the pure 8-key HUD DTO `{ gotCount, useArmed, armedSlot, armedItem,
 *  talkScript, backFlag, passChar, passName }`. The huge `tables` pool is NOT
 *  carried here (it broke deep-equal callers and diff formatting); host call
 *  sites inject `tables: c.boot?.tables ?? null` into `showRoP6Hud` instead. */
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
    typing: Boolean(p.typing || rop6MonoIsTypedWin0(mono)),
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
    holdMotionParks: false, // [P0-09] synced from rt by boot-state/rop6TickScene
    fieldZoomAnim: null, flashlightAnim: null, flashlightEnable: null,
    fieldMove: null,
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
  sceneFx.fieldZoomAnim = null; sceneFx.flashlightAnim = null; sceneFx.flashlightEnable = null; // [P0-09] hold flag itself survives the reset
  sceneFx.fieldMove = null;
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

function rop6FieldCamLimit(fieldView) {
  const fw = fieldView.real && Number.isFinite(fieldView.real.w) ? fieldView.real.w : fieldView.header.w;
  const fh = fieldView.real && Number.isFinite(fieldView.real.h) ? fieldView.real.h : fieldView.header.h;
  return {
    maxCamX: fw > fieldView.viewW ? fw - fieldView.viewW : 0,
    maxCamY: fh > fieldView.viewH ? fh - fieldView.viewH : 0,
  };
}

function rop6StartFieldMove(sceneFx, fieldView, tx, ty, rawSteps) {
  const { maxCamX, maxCamY } = rop6FieldCamLimit(fieldView);
  const toX = Math.max(0, Math.min(maxCamX, Math.trunc(tx - fieldView.viewW / 2)));
  const toY = Math.max(0, Math.min(maxCamY, Math.trunc(ty - fieldView.viewH / 2)));
  const fromX = fieldView.cam.x | 0;
  const fromY = fieldView.cam.y | 0;
  if (toX === fromX && toY === fromY) {
    sceneFx.fieldMove = null;
    return;
  }
  const steps = sceneFx.holdMotionParks === true ? Math.max(1, rawSteps | 0) : 1;
  if (steps <= 1) {
    sceneFx.fieldMove = null;
    roP6FieldCameraFocus(fieldView, toX + fieldView.viewW / 2, toY + fieldView.viewH / 2);
    return;
  }
  sceneFx.fieldMove = { fieldView, fromX, fromY, toX, toY, steps, elapsed: 0, done: false };
}

function rop6StepFieldMove(sceneFx, fieldView) {
  const anim = sceneFx.fieldMove;
  if (!anim || anim.done) return;
  const view = fieldView || anim.fieldView;
  if (!view || view !== anim.fieldView) { sceneFx.fieldMove = null; return; }
  anim.elapsed += 1;
  const done = anim.elapsed >= anim.steps;
  const cx = done ? anim.toX : Math.round(anim.fromX + ((anim.toX - anim.fromX) * anim.elapsed) / anim.steps);
  const cy = done ? anim.toY : Math.round(anim.fromY + ((anim.toY - anim.fromY) * anim.elapsed) / anim.steps);
  roP6FieldCameraFocus(view, cx + view.viewW / 2, cy + view.viewH / 2);
  if (done) sceneFx.fieldMove = { ...anim, done: true };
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
  } else if (e.k === 'costume-wear') {
    // [P0-08] op246/247/248 -> T16 costume/wear (net.js: args {s,h,b})
    due.op = Number.isInteger(e.op) ? e.op : 246;
    due.task = Number.isInteger(e.netTask) ? e.netTask : 16;
    due.args = { op: due.op, s: Number.isInteger(e.s) ? e.s : e.char, h: e.h, b: e.b };
  } else if (e.k === 'costume-buy') {
    // [P0-08] op249/250 -> T17 (net.js success reads args.op for the slot)
    due.op = e.op === 249 ? 249 : 250;
    due.args = { op: due.op, char: Number.isInteger(e.char) ? e.char : e.s, h: e.h, b: e.b };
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
    const te = fieldView.touchEffect ?? fieldView.lastTouch;
    if (!te) return null;
    const z = fieldView.zoom > 0 ? fieldView.zoom : 100;
    return { x: Math.trunc(((te.px | 0) * z) / 100), y: Math.trunc(((te.py | 0) * z) / 100) };
  }
  // GetCenterPosition_BasedOriginPos @T 0x2032d4 adds the integer
  // half-size (asr #1) to the scaled origin, including odd-sized boxes.
  const rect = obj.real && Number.isFinite(obj.real.x) && Number.isFinite(obj.real.y) ? obj.real : obj;
  return { x: (rect.x ?? 0) + (rect.w >> 1), y: (rect.y ?? 0) + (rect.h >> 1) };
}

function rop6ZoomSteps(rawSteps) {
  const n = rop6S16(rawSteps);
  return n > 1 ? Math.min(n, 300) : 1; // [P0-09] bounded interpolation length
}

function rop6ApplyZoomFrame(view, uid, pct) {
  // SetEvent_Zoom @T 0x201dda and EventProc_FieldZoom @T 0x201cdc
  // recompute the target AFTER scaling, then SetPosition_byObjBase
  // (0x201c34) clamps against the new field size on each frame.
  roP6FieldSetZoom(view, pct);
  const pt = rop6FieldObjCenter(view, uid);
  roP6FieldCameraFocus(view, pt?.x ?? 0, pt?.y ?? 0);
}

function rop6ApplyFieldZoom(sceneFx, fieldView, rawUid, rawZoom, rawSteps = 1) {
  if (!fieldView) return;
  const curPct = sceneFx.fieldZoom.fieldView === fieldView ? sceneFx.fieldZoom.pct : 100;
  const targetPct = rawZoom > 0 ? Math.max(100, rawZoom) : curPct;
  // @T cSlmObj_Field::SetEvent_Zoom 0x201d5a..0x201dcc: early no-op when already at target zoom.
  if (Math.abs(targetPct - curPct) <= 0.0001) return;
  const steps = sceneFx.holdMotionParks === true ? rop6ZoomSteps(rawSteps) : 1;
  if (steps > 1) {
    // [P1-09] multi-frame zoom: hold the start pct; rop6StepSceneFx lands it.
    sceneFx.fieldZoom = { fieldView, pct: curPct };
    sceneFx.fieldZoomAnim = { fieldView, uid: rawUid, fromPct: curPct, toPct: targetPct, steps, elapsed: 0, done: false };
  } else {
    sceneFx.fieldZoomAnim = null;
    sceneFx.fieldZoom = { fieldView, pct: targetPct };
    rop6ApplyZoomFrame(fieldView, rawUid, targetPct);
  }
}

function rop6StepFieldZoomAnim(sceneFx, fieldView) {
  const anim = sceneFx.fieldZoomAnim;
  if (!anim || anim.done) return;
  const view = fieldView || anim.fieldView;
  if (!view || view !== anim.fieldView) { sceneFx.fieldZoomAnim = null; return; }
  anim.elapsed += 1;
  const done = anim.elapsed >= anim.steps;
  const pct = done ? anim.toPct : Math.round(anim.fromPct + ((anim.toPct - anim.fromPct) * anim.elapsed) / anim.steps);
  sceneFx.fieldZoom = { fieldView: view, pct };
  rop6ApplyZoomFrame(view, anim.uid, pct);
  if (done) sceneFx.fieldZoomAnim = { ...anim, done: true };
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
    sceneFx.fieldMove = null;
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
    // [P2 #15] no target point (sc === null): leave sceneFx.flashlight
    // UNCHANGED — args[1] is the step count, never a raw pixel fallback.
    if (!sc) return true;
    const steps = sceneFx.holdMotionParks === true ? rop6ZoomSteps(args[1]) : 1;
    if (steps > 1) {
      // [P1-09] multi-frame flashlight move; rop6StepSceneFx interpolates.
      sceneFx.flashlightAnim = {
        fromCx: sceneFx.flashlight.cx, fromCy: sceneFx.flashlight.cy,
        toCx: sc.x, toCy: sc.y, steps, elapsed: 0, done: false,
      };
    } else {
      sceneFx.flashlightAnim = null;
      sceneFx.flashlight = { ...sceneFx.flashlight, cx: sc.x, cy: sc.y };
    }
    return true;
  }
  return false;
}

function rop6ApplyFieldOrCamEvent(sceneFx, e, fieldView) {
  const args = e.args || [];
  if (e.k === 'field-shake') {
    // [P1-15] op89/180-style shake: args[0]===1 (or any nonzero) arms,
    // args[0]===0 resets; amp rides args[1] (e.amp when synthesized).
    const on = typeof e.on === 'boolean' ? e.on : (args[0] | 0) !== 0;
    if (!on) {
      sceneFx.fieldShake = { on: false, x: 0, y: 0 };
      if (fieldView) roP6FieldSetShake(fieldView, false, 0, 0);
      return;
    }
    const amp = Number.isFinite(e.amp) ? (e.amp | 0) : ((args[1] | 0) || 4);
    sceneFx.fieldShake = { on: true, x: amp, y: amp };
    if (fieldView) roP6FieldSetShake(fieldView, true, amp, amp);
    return;
  }
  const op = Number.isInteger(e.op) ? e.op : (ROP6_FIELD_OP_BY_NAME[e.name] ?? 0);
  if (rop6ApplyCamFocusEvent(sceneFx, op, args, fieldView)) return;
  if (!fieldView) return;
  if (op === 80 || op === 82) {
    const pt = rop6FieldObjCenter(fieldView, args[0]);
    if (!pt) return;
    rop6StartFieldMove(sceneFx, fieldView, pt.x, pt.y, Math.max(1, args[1] | 0));
  } else if (op === 81 || op === 83) {
    const z = fieldView.zoom > 0 ? fieldView.zoom : 100;
    const tx = Math.trunc(0.5 + (rop6S16(args[0]) * z) / 100);
    const ty = Math.trunc(0.5 + (rop6S16(args[1]) * z) / 100);
    rop6StartFieldMove(sceneFx, fieldView, tx, ty, Math.max(1, args[2] | 0));
  } else if (op === 84) {
    sceneFx.fieldMove = null;
    const pt = rop6FieldObjCenter(fieldView, args[0]);
    if (pt) roP6FieldCameraFocus(fieldView, pt.x, pt.y);
  } else if (op === 85) {
    sceneFx.fieldMove = null;
    rop6ApplyFieldZoom(sceneFx, fieldView, args[0], rop6S16(args[1]), args[2]);
  } else if (op === 88) {
    sceneFx.fieldMove = null;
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
  sceneFx.op240Tutorial = { source: 'op240', id: row.id, formId: row.formId, switchId: row.switchId, steps: row.steps, state: prev, shown: true, completed: false, step: 0, frame };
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
    const wasActive = sceneFx.flashlight.active === true;
    sceneFx.flashlight = { ...sceneFx.flashlight, active: on, state: on ? 0 : -1 };
    if (on && sceneFx.holdMotionParks === true && !wasActive) {
      // [P0-09] bounded enable ramp (size 0->100 over 10 ticks, stepped
      // by rop6StepSceneFx); re-enable while lit needs no park.
      sceneFx.flashlight = { ...sceneFx.flashlight, size: 0 };
      sceneFx.flashlightEnable = { fromSize: 0, toSize: 100, steps: 10, elapsed: 0, done: false };
    } else sceneFx.flashlightEnable = null;
  },
  'talk-char'(sceneFx, e) { rop6ApplyTalkAnimEvent(sceneFx, e); },
  field(sceneFx, e, ctx) { rop6ApplyFieldOrCamEvent(sceneFx, e, ctx.fieldView); },
  'field-shake'(sceneFx, e, ctx) { rop6ApplyFieldOrCamEvent(sceneFx, e, ctx.fieldView); },
  park(sceneFx, e, ctx) { rop6ApplyFieldOrCamEvent(sceneFx, e, ctx.fieldView); },
  'mono-show'(sceneFx, e, ctx) {
    const win = e.win | 0;
    // [P1-14] op71 carries both lines: join them so line 2 is never lost.
    const lines = Array.isArray(e.lines) ? e.lines : null;
    const text = lines ? lines.join('\n') : (e.text ?? '');
    // [P0-09] bounded hold: a Job-3 tap/resolveMono (or a done signal on
    // this record) completes it sooner; the cap only stops a true hang.
    const holdFrames = Math.min(600, 180 + text.length * 4);
    const params = e.params || [];
    const twoLines = Array.isArray(lines) && lines.length === 2 && lines.every((line) => typeof line === 'string');
    const timedFade = win === 1 || (win === 2 && twoLines) ? createRoP6MonoFade(win, params) : null;
    const typedFade = win === 0 ? createRoP6MonoFade(0, params) : null;
    const fade = timedFade ?? typedFade;
    const typedWin0 = typedFade !== null;
    sceneFx.mono = { win, text, ...(lines ? { lines } : {}), ...(fade ? { fade } : {}), params, typing: win === 0, linesPerPage: ROP6_TYPING_MONO_LINES, done: false, elapsed: 0, holdFrames };
    if (win === 0 && text) {
      if (typedWin0) {
        const fullWidth = sceneFx.surface.width;
        sceneFx.typingFont.setTyping({ widths: rop6MonoWin0Widths(text, sceneFx, ctx.measureBytes), linesPerPage: ROP6_TYPING_MONO_LINES, width: fullWidth });
      } else {
        const maxW = sceneFx.surface.width - 80;
        sceneFx.typingFont.setTyping({ widths: rop6MeasureTalkWidths(text, ctx.measureBytes, maxW, sceneFx.patchPolicy), linesPerPage: ROP6_TYPING_MONO_LINES, width: maxW });
      }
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

function rop6StepFlashlightAnims(sceneFx) {
  const move = sceneFx.flashlightAnim;
  if (move && !move.done) {
    move.elapsed += 1;
    const done = move.elapsed >= move.steps;
    const at = (from, to) => done ? to : Math.round(from + ((to - from) * move.elapsed) / move.steps);
    sceneFx.flashlight = { ...sceneFx.flashlight, cx: at(move.fromCx, move.toCx), cy: at(move.fromCy, move.toCy) };
    if (done) sceneFx.flashlightAnim = { ...move, done: true };
  }
  const enable = sceneFx.flashlightEnable;
  if (enable && !enable.done) {
    enable.elapsed += 1;
    const done = enable.elapsed >= enable.steps;
    const size = done ? enable.toSize : Math.round(enable.fromSize + ((enable.toSize - enable.fromSize) * enable.elapsed) / enable.steps);
    sceneFx.flashlight = { ...sceneFx.flashlight, size };
    if (done) sceneFx.flashlightEnable = { ...enable, done: true };
  }
}

function rop6StepMonoPark(sceneFx) {
  const m = sceneFx.mono;
  if (!m || m.done === true) return;
  const elapsed = (m.elapsed | 0) + 1;
  if (m.fade) {
    let fade = null;
    if (rop6MonoIsTypedWin0(m)) {
      let typingEnded = false;
      if (elapsed > 1 && sceneFx.typingFont && typeof sceneFx.typingFont.isTypingEnd === 'function') {
        typingEnded = sceneFx.typingFont.isTypingEnd() === true;
      }
      fade = stepRoP6MonoFade(m.fade, typingEnded);
    } else {
      fade = stepRoP6MonoFade(m.fade);
    }
    const nextFade = fade ?? m.fade;
    sceneFx.mono = { ...m, fade: nextFade, elapsed, done: nextFade.done === true };
    return;
  }
  const cap = Number.isInteger(m.holdFrames) && m.holdFrames > 0 ? m.holdFrames : 600;
  sceneFx.mono = elapsed >= cap ? { ...m, elapsed, done: true } : { ...m, elapsed };
}

function rop6StepSceneFx(sceneFx, ctx) {
  sceneFx.fades[0] = sceneFx.fades[0] ? stepRoP6Fade(sceneFx.fades[0]) : null;
  sceneFx.fades[1] = sceneFx.fades[1] ? stepRoP6Fade(sceneFx.fades[1]) : null;
  rop6StepCutIns(sceneFx);
  rop6StepFieldZoomAnim(sceneFx, ctx.fieldView); // [P1-09]
  rop6StepFlashlightAnims(sceneFx); // [P1-09]
  rop6StepMonoPark(sceneFx); // [P0-09] bounded mono hold (tap/done completes sooner)
  if (sceneFx.staffroll?.active) {
    const speed = sceneFx.staffSpeed === 10 ? 10 : 5; // setStaffWord(10) hold = 2x
    const nextY = sceneFx.staffroll.scrollY - speed;
    const endY = -(sceneFx.staffroll.lines.length * 36);
    const elapsed = (sceneFx.staffroll.elapsed | 0) + 1;
    sceneFx.staffroll = (nextY < endY || elapsed > 3600) ? null : { ...sceneFx.staffroll, scrollY: nextY, elapsed };
  }
  for (const [charId, st] of sceneFx.portraitAnim) {
    const animData = rop6PortraitAnimDataFor(charId, st.motion, ctx);
    const r = roP6PortraitSlotTick(st, animData, { paused: ctx.pausedFrame, showTalkMotion: ctx.speaking });
    if (r.freed) { sceneFx.portraitAnim.delete(charId); continue; }
    sceneFx.portraitAnim.set(charId, { ...st, mode: r.mode, d: r.d, motion: r.motion, cutIdx: r.cut.cutIdx, tick: r.cut.tick, slide: r.slide, jitterDrawn: r.jitterDrawn });
  }
  if (ctx.typingActive && !rop6MonoTypedHidden(sceneFx.mono)) sceneFx.typingFont.draw({ pause: Boolean(ctx.backlogOpen || sceneFx.manualTypingPause) });
  rop6StepFieldMove(sceneFx, ctx.fieldView);
  if (ctx.fieldView) sceneFx.lastPanStep = roP6FieldStepPan(ctx.fieldView);
  if (sceneFx.mono && !ctx.waits.includes('mono')) sceneFx.mono = null;
}

function rop6TickScene(sceneFx, evs, ctx) {
  const { fieldView, tables, session, frame, measureBytes, pausedFrame, published, audio, coverLane = null, costumeCatalog = null, sprites = null, holdMotionParks = null } = ctx;
  const sw = session.gameSwitch;
  const ps = session.vmPrintState();
  // [P0-09] rt's flag is authoritative; sceneFx mirrors it for dispatchers.
  sceneFx.holdMotionParks = holdMotionParks !== null ? holdMotionParks === true : sceneFx.holdMotionParks === true;
  rop6SyncAudioVib(audio, sw);
  rop6DispatchSceneEvents(sceneFx, evs, { fieldView, tables, sw, frame, measureBytes, skip: Boolean(ps.skip), session, coverLane, holdMotionParks: sceneFx.holdMotionParks });
  const typingActive = Boolean(published.print?.typing || sceneFx.mono?.typing);
  rop6StepSceneFx(sceneFx, { fieldView, tables, costumeCatalog, sprites, pausedFrame, speaking: Boolean(ps.typing), typingActive, backlogOpen: Boolean(ps.backlogOpen), waits: session.waits(), holdMotionParks: sceneFx.holdMotionParks });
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
    step: active?.step ?? 0,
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
      return planRoP6Scene({ ...sv, fades: roP6FadeStageOps(sceneFx.fades), ...extra });
    },
    // [P0-09] Job-3 completion signals: taps may resolveMono() directly,
    // or flag the sceneFx.mono record done for the next tick's park poll.
    completeMonoPark: () => { if (sceneFx.mono) sceneFx.mono = { ...sceneFx.mono, done: true }; return { done: true }; },
    monoParkDone: () => !sceneFx.mono || sceneFx.mono.done === true,
    monoFadeState: () => {
      const m = sceneFx.mono;
      return m?.fade ? { fade: m.fade, lines: m.lines ?? [m.text] } : null;
    },
    tapMonoFade: () => {
      const m = sceneFx.mono;
      if (!m?.fade || rop6MonoIsTypedWin0(m)) return null;
      const fade = tapRoP6MonoFade(m.fade);
      const done = m.done === true || fade.done === true;
      sceneFx.mono = { ...m, fade, done };
      return { done };
    },
    /**
     * Consume one release for a typed win0 mono without advancing its fade.
     * KeypressMonoFade delegates to NextPageTyping only during phase 0.
     * Holds and outros consume the release here and never resolve the park.
     * @returns {{done: boolean, reveal: boolean}|null} the tap verdict or null without a typed win0
     */
    tapMonoTyping: () => {
      const m = sceneFx.mono;
      if (!rop6MonoIsTypedWin0(m) || m.done === true) return null;
      const track = m.fade.tracks[0];
      if (!track || track.phase === -1) return null;
      if (track.phase !== 0) return { done: false, reveal: false };
      let reveal = false;
      if (sceneFx.typingFont && typeof sceneFx.typingFont.nextPageTyping === 'function') {
        reveal = sceneFx.typingFont.nextPageTyping(true) !== 0;
      }
      return { done: false, reveal };
    },
    motionParkReady: (wait, skip = false) => rop6MotionParkReady({ holdMotionParks: sceneFx.holdMotionParks === true, sceneFx, fieldView: getFieldView() }, wait, skip),
    tutorialState: () => rop6TutorialState(sceneFx, talentUi, getTimerTutorial(), talentTutorialPause),
    dismissTutorial: () => rop6DismissTutorial(sceneFx, talentUi, completeTimerTutorial, getTimerTutorial(), session.gameSwitch),
    // [P0-07] Form 36 Tutorial multi-page advance: op240 pages step forward
    // while a next page exists; the last (or only) page dismisses through
    // the same lane dismissTutorial() uses. dismissTutorial stays immediate.
    advanceTutorial: () => {
      const st = rop6TutorialState(sceneFx, talentUi, getTimerTutorial(), talentTutorialPause);
      const steps = Array.isArray(st.steps) ? st.steps : [];
      let totalPages = 0;
      for (let i = 0; i * 2 < steps.length; i += 1) { if (steps[i * 2] >= 0) totalPages += 1; }
      totalPages = Math.max(1, totalPages);
      let step = st.step ?? 0;
      if (sceneFx.op240Tutorial?.shown && (step + 1) < totalPages) {
        step += 1;
        sceneFx.op240Tutorial = { ...sceneFx.op240Tutorial, step };
        return { dismissed: false, advanced: true, source: 'op240', step, totalPages };
      }
      const r = rop6DismissTutorial(sceneFx, talentUi, completeTimerTutorial, getTimerTutorial(), session.gameSwitch);
      return { ...r, totalPages, step };
    },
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
  // EpisodeMenu::__ChangeCurrentEpisode @T 0x1dc364..0x1dc396
  // accumulates both character profiles and collection items before division.
  const gs = loop.gameSwitch?.();
  const switches = loop.collectionSw?.();
  const model = roP6EpisodeRowsModel({
    completionTables: tables,
    extraOf: switches?.getExtra,
    charOf: (i) => gs?.getSwitchCharProfile?.(i) ?? 0,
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

function rop6PlayLoopDeps(opts) {
  return {
    ROP6_DESIGN_SIZE,
    ROP6_FIELD_HOLD_FRAMES,
    ROP6_PLAY_CLEAR_COLOR,
    ROP6_PLAY_CROSS_BUDGET,
    ROP6_PLAY_FONT,
    ROP6_PLAY_MOTION_VERBS,
    ROP6_PLAY_NET_WAITS,
    ROP6_PLAY_PLAYER_VERBS,
    ROP6_PLAY_TAP_WAITS,
    ROP6_PLAY_VERDICT_WAITS,
    ROP6_SELECT_MOTION_TICKS,
    ROP6_SPRITE_PERM_NEVER_HIT_SET,
    playFail,
    rbWrapPlayerVerbs,
    rop6ApplySpriteHideFade,
    rop6AttachPlayFacade,
    rop6BuildHudInputs,
    rop6BuildPassCharTable,
    rop6BuildPublishedPrint,
    rop6BuildSceneView,
    rop6BuildTimerTutorial,
    rop6CharMenuCounts,
    rop6CreateTalentUiForTables,
    rop6DispatchVibEvent,
    rop6FieldRecord,
    rop6InitLoopFx,
    rop6NormalizedSpeaker,
    rop6PlacedPortraits,
    rop6PumpNetIntake,
    rop6ResetDefOffsetLockIfPatched,
    rop6ResetSceneFx,
    rop6SaveManualFailPopup,
    rop6SaveManualPopup,
    rop6StaffSpeedOf,
    rop6StepFanFade,
    rop6SyncAudioVib,
    rop6TickScene,
    audioTick: () => { opts.audio?.tick?.(); },
  };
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
 *
 * Save-lock note: [p6-AS step 7] H-CG1: the [GameUtilSave+0x36] lock byte
 * (THEATER Save @0x1f0c26-32 no-ops while nonzero; InitNonSaveGameData
 * clears it @0x1a43fe) is armed through the loop setSaveLock verb
 * (boot-save.js); the loop own file writes are synchronous, so no
 * transient arming exists — the gate is modelled, the moments noted.
 */
export function createRoP6PlayLoop(opts = {}) {
  const rt = rop6InitPlayLoopRt(opts, rop6PlayLoopDeps(opts));
  return rop6BuildPlayFacade(rt);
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
export { layoutRoP6Text, paintRoP6Text, getRoP6SoundFileName, rop6MotionParkReady, ROP6_HELD_MOTION_PARKS, rop6PumpNetIntake, rop6ApplyFieldZoom, rop6ApplyFieldOrCamEvent, rop6StepSceneFx };
