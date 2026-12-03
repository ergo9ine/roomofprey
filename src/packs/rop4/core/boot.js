/** GAME-PACK 4 (RoP4) scene boot: connect the committed pack-4 modules to a
 * canvas.
 *
 * Shape follows `src/game/rop3/boot.js` (fetch the pack's boot JSON set,
 * build the pack VM session, enter the first scene, drain the opening, paint
 * through the pack renderer, route input through the pack input layer) with
 * RoP4's own geometry and wait contracts — nothing is ported across packs:
 * - landscape 400x240 from the registry (`ROP4_PACK.logical`), never RoP3's
 *   portrait 240x400 (`src/resources/maps.js` / Renderer `LOGICAL_*`).
 * - waits keyed by opcode latch (`+0xc8`, TickMovie @0x86ac8) with the busy
 *   bytes in `ROP4_WAIT_SLOTS` (`src/game/rop4/vm-rop4.js`) — never RoP2's
 *   slot/bit/chunk triple.
 * - scene banks are the merged Band-B/Band-C join (`src/game/rop4/
 *   scenario.js`): 172 scenes (op80 values 0..171) + 139 system banks
 *   (op80 values 172..310, asset = 172 + value) = the 311-bank space the
 *   op80 census pins (`tests/rop4-nav.test.js`: 554 sites, targets 1..310).
 *
 * What this module drives (committed modules, contracts unchanged):
 * - `src/game/rop4/scenario.js` — `loadRoP4Scenario` validates the join.
 * - `src/game/rop4/vm-rop4.js` — `RoP4GameSession` runs scenes (entry, taps
 *   via `dispatchEvent(2, cond)`, dialogue/select/showTitle answers).
 * - `src/render/rop4/scene.js` — `buildRoP4RoomDrawList` draws from the
 *   decoded A-band map (`public/assets4/maps.json` `map` records, the same
 *   shape `decodeRoP4MapFile` returns) plus a host-resolved bg descriptor.
 * - `src/render/rop4/markup.js` + `dialogue.js` — byte-exact `hex` carried
 *   on the VM dialogue/select effects (NUL stripped) lays out pages/bars.
 * - `src/game/rop4/input4.js` + `events4.js` — `tapAction4` / `touchPhase4`
 *   / `classifyKey4` / `resolveEvtIdx` route pointer events (trigger 2).
 * - `src/game/rop4/titleflow.js` — `evalScene0Entry` names the funnel arm.
 *
 * Fail-closed boundaries (named, never faked past):
 * - background/sprite pixels resolve ONLY from the staged per-scene image
 *   groups (`public/assets4/images/scene_<id>.json` + `df<asset>_0.json`,
 *   `src/render/rop4/images.js`): the default `resolveBg` throws the
 *   `bg-pixels-unstaged` gap when a file is absent (an asset without staged
 *   pixels is a staging gap, never invented pixels). Sprite frames always
 *   use staged child 0 and report `frame-0-first-child` (the live sprite
 *   cell is UNKNOWN per scene.js); bg placement is native-size at the camera
 *   view origin (centred when narrower than the 360x240 GameFrame, scrolled
 *   when wider; Scene::InitVar @0xa7a04) over a black clear — see `paintSceneFrame`:
 *   `Map::DrawMap @0xa9dfc` paints DrawBgi-fill, then the bg photo via
 *   `Map::DrawMapImg @0xa92f0`, then objects via `DrawObjects @0xbc4bc`;
 *   the bg handle bound by `Scene::LoadScene` (`str r0,[r8,#0xc]
 *   @0xab560`) is blitted native-size (`ldr r7,[r0,#0xc] @0xa940c` into
 *   `GrpMgr::DrawEffectClip @0x9e63c`, 100/100 scale) with no
 *   stretch/tile op on the path — a bg narrower than the 360-wide
 *   GameFrame is centred by the camera init and leaves bars, and the host
 *   matches it instead of tidying it. Hotspot rects
 *   are drawn as a labelled debug stroke overlay; dialogue captions use a
 *   system font labelled fallback (the staged MXFont has no committed
 *   canvas rasterizer) — never room art, never the staged font.
 * - unimplemented opcodes halt the VM with opcode + native case address
 *   (`ROP4_FUNCTION_ROUTES`); the drain stops at the halt and reports it as
 *   the wall. Host-owned waits (`route`, `hold`, `minigame`,
 *   `qte`, `gameover`) park the drain and are reported, never auto-answered.
 *
 * Browser-safe and Node-safe: no DOM/window/document access except through
 * the injected `canvas` (2d context use is guarded so structure-only probes
 * can pass a stub or null).
 */

import { loadRoP4Scenario } from './scenario.js';
import { BoundedAssetCache, PACK_MEMORY_BUDGETS, releaseDrawable } from '../../../platform/adapters/resource-scope.js';
import { RoP4GameSession } from './vm.js';
import { PROFILE_VERSION } from '../../../game/profile.js';
import { ROP4_COUNTER_OK } from './common-record.js';
import { ROP4_PACK } from '../../../game/registry.js';
import { currentSiteBase, resolveAssetSrc } from '../../../resources/assets.js';
import { safeBrowserStorage } from '../../../storage/safe-storage.js';
import { buildRoP4RoomDrawList } from '../render/scene.js';
import { parseRoP4Markup } from '../render/markup.js';
import {
  layoutRoP4Dialogue, layoutRoP4Select, layoutRoP4CaptionLines,
  ROP4_DIALOGUE_BODY_PITCH, ROP4_DIALOGUE_BG_INSET, ROP4_DIALOGUE_MODE2_PITCH,
  ROP4_DIALOGUE_MODE2_MAXLINES, rop4DialogueTextY, rop4DialogueMode2Rows,
} from '../render/dialogue.js';

import { tapAction4, touchPhase4, classifyKey4 } from './input.js';
import { resolveEvtIdx, cursorTapAction4, worldTapConfirm4, worldTapResult4 } from './events.js';
import { procCursorFrame4 } from './cursor.js';
import { doorsOf, zonesOf, colAniOf, parOf } from './map-file.js';
import { eventObjectPos4 } from './objects.js';
import { buildObjectTables4, objectBit4 } from './object-state.js';
import { evalScene0Entry, toggleRoP4SoundOption } from './titleflow.js';
import { decodeCP949 } from '../resources/text-banks.js';
// Ending presentation (this job only): the host drives the committed screen
// module through its public surface — construct + start + overlay +
// release/unlock/text/quicksave/continue. The module's contract is unchanged
// (no import back into the VM; the VM owns the unlock write, this host owns
// the display mirror).
import {
  RoP4EndingScreen,
  createUnlockState,
  ROP4_CREDITS_PAIRED_ID,
  ROP4_GAMEOVER_DEF_ASSET,
  ROP4_GAMEOVER_IMG_ASSET,
  ROP4_LOAD_GAMEOVER_ADDR,
  ROP4_DRAW_GAMEOVER_ADDR,
  ROP4_FREE_GAMEOVER_ADDR,
  ROP4_GAMEOVER_HOLD_OFF,
} from '../render/endingscreen.js';
// Pack-4 save transport (this job only): the host persistence seam over the
// committed VM checkpoint (`exportRoP4Checkpoint` / `importRoP4Checkpoint`).
// Pack-4-scoped import; no RoP1/RoP2/RoP3 path reads this module or file.
import {
  saveRoP4Run,
  loadRoP4Run,
  hasRoP4RunSave,
  clearRoP4Run,
  saveRoP4Profile,
  loadRoP4Profile,
  loadRoP4KGame,
  loadRoP4Cash,
  loadRoP4CashHave,
  saveRoP4Cash,
  loadRoP4Costume,
  saveRoP4Costume,
  peekRoP4Run,
  driftLineFor,
  ROP4_OPTION_DEFAULTS,
  rop4AudioBytesFromOptions,
  sanitizeRoP4Options,
} from './save.js';
import {
  loadSceneImageGroup,
  loadBankImageGroup,
  loadCgImageGroup,
  loadScenePixels,
  resolveCallPixels,
  expandStagedChild,
  sceneBgPixelAsset,
} from '../render/images.js';
// Pack-4 audio host (RoP4 job only): consumes the VM's recorded bgm/sound/
// soundStop effects and resolves them to staged-track descriptors through
// the disjoint BGM/SFX namespaces. Pure (no DOM); the browser host in
// `src/app.js` owns element playback. Pack-4-scoped; no RoP1/RoP2/RoP3 path
// reads this module or file.
import { createRoP4AudioHost } from '../ui/audio-host.js';
import {
  compositePopupIcon,
  countRop4PaintedPixels,
  displayHalves,
  readRoP4DisplayLive,
} from '../render/layout-helpers.js';
// [p4-H2] The camera-effect paint layer over H1's published `cameraFx4`
// cells (audit `camera-effect-ops-collapse`) and the native-metrics text
// walker (audit `dialogue-system-font-fallback` / `dialogue-box-bottom-anchored`).
import {
  paintRoom4, surface565ToRgba4, ROP4_ROOM_LCD, coverResource4, roomSpriteRes4, paintOutOfFrame4, ROP4_COVER_SPRITE,
} from '../render/roompaint.js';
import { drawObjects4, makeObjectEnv4 } from '../render/objectrt.js';
import { Fb565, prepareImage } from '../render/ui565.js';
import { showTitleCardOps, paintShowTitleCard565, ROP4_SHOWTITLE_CONTAINER } from '../render/showtitle.js';
import { spriteResource } from '../render/uisprite.js';
import { loadRoP4SpriteDef as loadSpriteDefDoc } from '../render/spritedef.js';
import { initCameraVar4 } from './camera.js';
import { evtPToneOps4, evtMosaicOps4 } from './event-effects.js';
import { drawCursor4, drawEffect4 } from './cursor-frame.js';
import { loadCursorSprites4, makeCursorDrawEnv4 } from '../render/cursordraw.js';
import { spMaxFrame as spMaxFrameC } from '../render/uisprite.js';
import { CUR4, cs8 as curS8, cs16 as curS16 } from './cursor-move.js';
import { runEvtFxOps4 } from '../render/roomfx.js';
import { createSurface4, pack565v4 } from '../render/prim565.js';
import { createRoP4CameraFx, getObjSwitch4 } from './state.js';
// [p4-res] the room's native particle layer (Particle.cpp, `par` placements = DrawObject kind 5)
import { createParObjects4, drawParObjects4 } from './room-particles.js';
import { loadParAssets4 } from '../resources/particle-assets.js';
import { createParRaster4 } from '../render/parpaint.js';
import {
  paintNativeMetricsLines, paintNativeMetricsRun, ROP4_NATIVE_FONT_STATUS, setNativeMxFont,
} from '../render/nativefont.js';
import { createMxFont, createCp949Encoder } from '../render/mxtext.js';
import { getNativeMxFont } from '../render/nativefont.js';
import { dialogueSteps, paintDialogueStep, paintPlate, stepLines, ROP4_LCD as ROP4_DIALOGUE_LCD } from '../render/dialoguepaint.js';
// [p4-H2] show-title banner cell reader (LoadShowTitle @0x81058 def 0x600 /
// img 0x5dc — staged df1536_0 / df1500_0).
import { loadRoP4SpriteDef, spriteDefPresentableFrame } from '../render/spritedef.js';
import {
  evtSprUnitOps,
  paintEvtSprUnit565,
  ROP4_EVTSPR_DEF_BASE,
  ROP4_EVTSPR_IMG_BASE,
  ROP4_DRAW_EFFSPRITE,
  focusScreenPos,
  focusRecordGate,
  focusChildIndex,
  resolveFocusChild,
  eyeRecordGate,
  compositeEffectSprite,
} from '../render/effect-sprites.js';
// [p4-H9] the V2-WIDE placement rule (leaf-centred wide parts; addresses in
// the module header + `.analysis/rop4/audit/H9-wide.md`).
import { rop4WideBox } from '../render/wide-anchor.js';

/** Boot descriptor format tag. */
export const ROP4_BOOT_FORMAT = 'roomofprey4-boot-v1';

/** Landscape playfield, read from the registry (never a local constant). */
export function rop4LogicalSize() {
  return {
    width: ROP4_PACK.logical.width,
    height: ROP4_PACK.logical.height,
  };
}

/** op80 value-space size: 172 scenes + 139 system banks (nav census). */
export const ROP4_BANK_COUNT = 311;
/** First op80 value that addresses a Band-C system bank (asset 172 + v). */
export const ROP4_SYSTEM_VALUE_BASE = 172;

/** System-bank asset id -> op80/VM map id (`add r0,r8,#0xac`, nav test). */
export function rop4MapIdOfSystemAsset(assetId) {
  if (!Number.isInteger(assetId) || assetId < 344 || assetId > 482) {
    throw new RangeError(`rop4 boot: system asset ${String(assetId)} outside band C 344..482`);
  }
  return assetId - ROP4_SYSTEM_VALUE_BASE;
}

/** Map-file key for a staged `maps.json` entry (`df<id>_0` A-band name). */
function mapFileIdOfEntry(entry) {
  const m = /^df(\d+)_0$/.exec(entry?.name ?? '');
  if (!m) throw new Error(`rop4 boot: staged map entry has non-A-band name ${String(entry?.name)}`);
  return Number(m[1]);
}

function hexToBytes(hex) {
  if (typeof hex !== 'string' || hex.length % 2 !== 0) {
    throw new TypeError('rop4 boot: chunk hex must be an even-length string');
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/** Strip the single NUL terminator the wire lengths include (scenario note). */
function stripNul(body, what) {
  if (!(body instanceof Uint8Array) || body.length === 0) {
    throw new RangeError(`rop4 boot: ${what} needs non-empty bytes`);
  }
  if (body[body.length - 1] !== 0x00) {
    throw new RangeError(`rop4 boot: ${what} is not NUL-terminated`);
  }
  return body.subarray(0, body.length - 1);
}

/** Named staging gap for an asset with no staged pixel file. */
export function rop4UnstagedBgError(asset) {
  return new Error(
    `rop4 boot: bg-pixels-unstaged (no staged pixel file for ${asset}; `
    + 'the staging job\'s gap, not a VM defect)',
  );
}

/** Default bg resolver: fail closed with the named staging gap. */
export function rop4UnstagedBg(asset) {
  throw rop4UnstagedBgError(asset);
}

/**
 * Build the game-4 controller. `fetchJson(path)` reads against the game-4
 * dataBase (`assets4/`); `canvas` is the host canvas (resized to the
 * registry landscape; null/ stub allowed for structure-only probes);
 * `resolveBg(assetName)` resolves a bg descriptor for the draw list
 * (default: the named `bg-pixels-unstaged` throw); `setStatus` writes the
 * visible status line.
 */
/** The waits TickMovie holds on the FRAME CLOCK (no player input resolves them): `yield` / `delay` (the
 *  one-frame and counted yields), `camera` (Camera::IsEffOn @0x87194), `tone` (op97 busy @0x86f10), `screen`
 *  (op95 mosaic gate @0x86e4c), `cutin` (op64 timer), `cursor` (IsCursorMoving @0x87120, ops 11 / 12) and
 *  `showTitle` (op81's card: TickMovie @0x86fb4 holds until the 19th DrawShowTitle frees it, vm-rop4 drawShowTitle4). */
export function isTimedWait4(wait) {
  // `cursor` (ops 11 / 12 `SetNextMove @0x5fc90`): TickMovie @0x87120 holds while `IsCursorMoving` and pumps `ProcEvtCursor` once per frame
  // (vm-rop4 tickCursor4) - a frame-clock wait like the camera ones, so the live pump and the scripted drain must walk it.
  // [P4-C27] `showTitle`: no input releases the card (KeyReleased has no op81 arm; only the skip's MovieSkip @0x86a0c does), its
  // PostRender Draw steps it one frame per native frame: the live pump walks it painting each frame, the scripted drain ticks it
  return wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'screen' || wait === 'cutin' || wait === 'camera' || wait === 'cursor'
    || wait === 'showTitle';
}

const PAR_OPTION_INDEX = 5; // options byte 5 = `_cVar[0x17]` (the "particle" check, DrawObject @0xbbb98)
const COLANI_OPTION_INDEX = 6; // options byte 6 = `_cVar[0x18]` (the "map animation" check, DrawObject @0xbbc44)

function makeBootVibrateHook(vibrate, getOptions) {
  if (typeof vibrate !== 'function') return undefined;
  return (ms) => {
    if ((getOptions()[3] | 0) !== 0) vibrate(ms);
  };
}

function createBootObjectsHook({
  session, roomFx, objectDefs, pixels, objectContainers, getOptions, objectImageCache, spritesSkipped,
  onDrawn, paintParLayer,
}) {
  const cvar = {
    get colAni() { return (getOptions()[COLANI_OPTION_INDEX] | 0) !== 0 ? 1 : 0; },
    get par() { return (getOptions()[PAR_OPTION_INDEX] | 0) !== 0 ? 1 : 0; },
    get flags() { return session.timerHold4 ? 1 : 0; },
  };
  const gray = Boolean(session.game?.grayScale4);
  return (fb, op) => {
    const rt = session.objects4;
    if (rt) {
      const env = makeObjectEnv4({
        fb: new Fb565(fb.w, fb.h, fb.px),
        defOf: (kind, imgIdx) => objectDefs.get((kind === 1 ? 938 : 1361) + imgIdx) ?? null,
        docOf: (name) => pixels.get(name) ?? objectContainers.get(name) ?? null,
        cvar, imageCache: objectImageCache, gray,
      });
      onDrawn(drawObjects4(rt, roomFx, {
        offX: op[1], offY: op[2], right: op[3], bottom: op[4], kindArg: op[5], alpha: op[6],
      }, env));
      for (const m of env.stats.missing) spritesSkipped.push({ family: 'object', why: `unstaged ${m}` });
    }
    paintParLayer(fb, op);
  };
}

function buildPresentedEndingOut(out, win, driven, getOverlayCopy) {
  const { first, endingsCount, gameoverInChunk, creditsPlayed, creditsInChunk } = win;
  if (driven.presented !== true) {
    return {
      ...out,
      ending: {
        id: first.endingId, gameoverInChunk, creditsInChunk, creditsPlayed, count: endingsCount,
        phase: 'unpresented', reason: driven.reason,
      },
    };
  }
  let copy = null;
  try { copy = getOverlayCopy(); } catch { copy = null; }
  return {
    ...out,
    ending: {
      id: first.endingId, gameoverInChunk, creditsInChunk, creditsPlayed, count: endingsCount,
      phase: 'quicksave', prompt: driven.prompt, copy,
    },
  };
}

function makeBootSession(vmMaps, vibrate, getOptions, patchPolicy = null) {
  return new RoP4GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: new Map(),
    gamePack: ROP4_PACK,
    clearCount: 0,
    vibrate: makeBootVibrateHook(vibrate, getOptions),
    patchPolicy,
  });
}

function extractEndingWindow(effects, fxMark, captionForHex) {
  const fresh = effects.slice(fxMark);
  const endings = fresh.filter((e) => e?.type === 'ending');
  if (endings.length === 0) return null;
  const first = endings[0];
  const at = fresh.indexOf(first);
  const before = fresh.slice(0, at);
  const gameoverInChunk = before.some((e) => e?.type === 'gameover' || e?.type === 'gameoverResolve');
  const creditsPlayed = before.some((e) => e?.type === 'credits' || e?.type === 'creditsFree');
  const trailingTexts = [];
  for (const e of fresh.slice(at + 1)) {
    if (e?.type === 'dialogue' && typeof e?.hex === 'string') {
      const caption = captionForHex(e.hex);
      if (typeof caption === 'string' && caption.length > 0) trailingTexts.push(caption);
      if (trailingTexts.length >= 8) break;
    }
  }
  return {
    first,
    endingsCount: endings.length,
    gameoverInChunk,
    creditsPlayed,
    creditsInChunk: creditsPlayed && first.endingId === ROP4_CREDITS_PAIRED_ID,
    trailingTexts,
  };
}

export async function createRoP4Boot({
  fetchJson, canvas = null, setStatus = () => {}, resolveBg = rop4UnstagedBg, storage = null, base = undefined, vibrate = null, patchPolicy = null,
} = {}) {
  if (typeof fetchJson !== 'function') throw new TypeError('rop4 boot: fetchJson required');
  const siteBase = base === undefined ? currentSiteBase() : base;
  const [scenarioJson, mapsJson, contentJson, audioJson, textbanksJson, manifestJson, fontMxJson] = await Promise.all([
    fetchJson('scenario.json'),
    fetchJson('maps.json'),
    fetchJson('content.json').catch(() => null),
    fetchJson('audio.json').catch(() => null),
    fetchJson('textbanks.json').catch(() => null),
    fetchJson('manifest.json').catch(() => null),
    fetchJson('font-mx.json').catch(() => null),
  ]);
  // The real MX bitmap font (EFont::LoadFont @0x7dbc4 -> df1683_0/df1684_0/df1685_0, baked from the guest's
  // own MX engine by tools/rop-audit/rop4-font-cpu.py): installed once; every pack-4 text painter reads it.
  if (fontMxJson) setNativeMxFont(createMxFont(fontMxJson));
  const scenario = loadRoP4Scenario(scenarioJson);

  // Servable Ogg URLs come from the staged manifest's own `audio` array
  // (`src: /assets4/audio/<hash>.ogg`, 87/87 matching audio.json's vfs
  // hashes — verified, never composed blindly), resolved against `siteBase`
  // so subpath deploys never request root `/assets4/audio/...`; the hash
  // fallback covers a manifest without the array.
  const audioSrcByRecord = new Map();
  for (const entry of manifestJson?.audio ?? []) {
    if (entry?.name && entry?.src) audioSrcByRecord.set(entry.name, resolveAssetSrc(entry.src, siteBase));
  }
  function audioSrcForTrack(track) {
    const byManifest = track?.record ? audioSrcByRecord.get(track.record) : null;
    if (byManifest) return byManifest;
    const hash = track?.vfs?.hash;
    if (typeof hash === 'string' && /^[0-9a-f]+$/.test(hash)) {
      return resolveAssetSrc(`/assets4/audio/${hash}.ogg`, siteBase);
    }
    return null;
  }
  const stagedAudioTracks = Array.isArray(audioJson?.tracks) ? audioJson.tracks : [];
  const audioFirstSrc = stagedAudioTracks.length > 0
    ? audioSrcForTrack(stagedAudioTracks[0]) : null;
  // Pack-4 audio host (RoP4 job only): stateful across drains (last-playable
  // BGM memory for the 100-restore arm). Pure resolution — playback is the
  // browser host's work (`src/app.js` startRoP4).
  const audioHost = createRoP4AudioHost({ tracks: stagedAudioTracks, srcFor: audioSrcForTrack });

  // ---- pack-4 option satellite (this job only): the host owns the 11-byte
  // native option row (`FS+0x12` view, record 0xD persisted bytes) and feeds
  // its audio lanes (rec `+0x01` BGM / `+0x02` SFX) into the audio host's
  // mute gates. The VM session keeps its RoP1-shaped 5-value vestige
  // untouched (nothing reads options from it — the RoP2 precedent); the
  // row here is the single applied copy. Native boot path:
  // `TitleFrame::LoadDataFile @0xccca4` -> `FS_Option_All_Setting @0x8cdc4`
  // installs the stored file (or `FS_OptSetFirstValue @0x8e44c` defaults
  // on a fresh device) before any scene plays.
  let optionBytes = [...ROP4_OPTION_DEFAULTS];
  let optionsVia = 'default';
  function feedOptionBytesToAudio() {
    const { bgm, sfx } = rop4AudioBytesFromOptions(optionBytes);
    audioHost.setOptionBytes({ bgm, sfx });
  }
  function applyOptionRow(row, via) {
    optionBytes = sanitizeRoP4Options(row);
    optionsVia = via;
    feedOptionBytesToAudio();
    return [...optionBytes];
  }
  /** Install the stored profile row when it holds the native 11-byte width;
   *  anything else (absent/corrupt/legacy width) leaves defaults standing. */
  function applyStoredOptionsToAudio(store) {
    let prof = null;
    try {
      prof = loadRoP4Profile(store);
    } catch { return { via: optionsVia, applied: false }; }
    if (!prof || prof.via !== 'profile'
      || !Array.isArray(prof.options) || prof.options.length !== ROP4_OPTION_DEFAULTS.length) {
      return { via: optionsVia, applied: false };
    }
    try {
      applyOptionRow(prof.options, 'profile');
    } catch { return { via: optionsVia, applied: false }; }
    return { via: 'profile', applied: true };
  }
  feedOptionBytesToAudio();
  try {
    const bootStore = safeBrowserStorage(storage);
    if (bootStore) applyStoredOptionsToAudio(bootStore);
  } catch { /* defaults stand — a fresh device plays everything */ }

  // The images job publishes pack-absolute URLs (`/assets4/images/...`);
  // the pack fetchJson is dataBase-bound, so strip the prefix here (the
  // ONE place that translates; never a second fetch path).
  const fetchJsonImages = (url) => fetchJson(String(url).replace(/^\/assets4\//, ''));

  // ---- A-band map files: staged `map` records keyed by A-band file id ----
  const mapsByFile = new Map();
  for (const entry of mapsJson?.maps ?? []) {
    const id = mapFileIdOfEntry(entry);
    if (mapsByFile.has(id)) throw new Error(`rop4 boot: duplicate staged map file ${id}`);
    mapsByFile.set(id, entry.map);
  }
  if (mapsByFile.size !== 172) {
    throw new Error(`rop4 boot: staged maps cover ${mapsByFile.size} files, want 172`);
  }

  // ---- the pack VM: the full 311-bank space (scenes 0..171, systems as
  // op80 values 172..310), the shape `tests/rop4-nav.test.js` drives ----
  const vmMaps = [];
  for (const record of scenario.byScene.values()) {
    vmMaps.push({
      id: record.id, imageId: 0, entry: record.header?.entry,
      // [p4-room] the A-band map file id + background id the native Map carries
      // (`Map::LoadSceneInfo @0xab44c`): the camera sizes the room photo from `bg`
      mapFile: record.header?.mapFile, bg: record.header?.bg,
      objects: buildObjectTables4(mapsByFile.get(record.header.mapFile)),
      doors: [], functions: record.functions, conditions: record.conditions, strings: record.strings,
    });
  }
  for (const bank of scenario.bySystem.values()) {
    vmMaps.push({
      id: rop4MapIdOfSystemAsset(bank.assetId), imageId: 0, entry: bank.header?.entry,
      mapFile: bank.header?.mapFile, bg: bank.header?.bg,
      objects: buildObjectTables4(mapsByFile.get(bank.header.mapFile)),
      doors: [], functions: bank.functions, conditions: bank.conditions, strings: bank.strings,
    });
  }
  vmMaps.sort((a, b) => a.id - b.id);
  if (vmMaps.length !== ROP4_BANK_COUNT || vmMaps[0].id !== 0
    || vmMaps[vmMaps.length - 1].id !== ROP4_BANK_COUNT - 1) {
    throw new Error(`rop4 boot: joined ${vmMaps.length} banks, want the contiguous 0..310 space`);
  }
  const session = makeBootSession(vmMaps, vibrate, () => optionBytes, patchPolicy);

  // ---- landscape mount (the orientation answer: the HOST resizes here,
  // from the registry — the shared Renderer hardcodes portrait 240x400 and
  // startRoP4 never resized, which is exactly the reported 240x400 stay) ----
  const logical = rop4LogicalSize();
  let ctx2d = null;
  if (canvas) {
    canvas.width = logical.width;
    canvas.height = logical.height;
    try {
      ctx2d = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    } catch { ctx2d = null; }
  }

  function clear() {
    if (!ctx2d) return false;
    try {
      ctx2d.globalAlpha = 1;
      ctx2d.fillStyle = '#000';
      ctx2d.fillRect(0, 0, logical.width, logical.height);
      return true;
    } catch { return false; }
  }

  let currentSceneId = null;
  const sceneRecordOf = (id) => {
    const record = scenario.byScene.get(id);
    if (!record) throw new Error(`rop4 boot: unknown scene ${id}`);
    return record;
  };
  /** Room record for a VM bank id (scene or system): scenes 0..171 read
   *  `byScene`, system banks 172..310 read `bySystem` at asset 172 + id
   *  (`add r0,r8,#0xac @0xab508` in `Scene::LoadScene @0xab4bc`; e.g. map
   *  211 IS op80 211, asset 383, `bank_383.json` op80 211). Scene-only
   *  callers (`enterScene`) keep `sceneRecordOf`; every render/tap path
   *  below uses this, so a Continue that restores a system-bank checkpoint
   *  re-anchors AND paints instead of throwing `unknown scene 211`. */
  const roomRecordOf = (id) => {
    if (Number.isInteger(id) && id >= 0 && id <= 171) return sceneRecordOf(id);
    if (Number.isInteger(id) && id >= ROP4_SYSTEM_VALUE_BASE && id < ROP4_BANK_COUNT) {
      const asset = id + ROP4_SYSTEM_VALUE_BASE;
      const record = scenario.bySystem.get(asset);
      if (!record) throw new Error(`rop4 boot: VM entered unknown bank ${id}`);
      return record;
    }
    throw new Error(`rop4 boot: VM entered unknown bank ${id}`);
  };
  const decodedMapOf = (sceneRecord) => {
    const map = mapsByFile.get(sceneRecord.header.mapFile);
    if (!map) throw new Error(`rop4 boot: staged map file ${sceneRecord.header.mapFile} absent`);
    return map;
  };
  // [p4-room] `Objects::GetEvtObjectGetX/Y @0xbb85c/@0xbb944` for the scripted camera
  // / zoom targets (EventMgr::SetMovePos ops 0/1/5/10/12): the CURRENT room's
  // decoded map file (src/game/rop4/objects4.js).
  session.objectPos4 = (kind, evtId) => {
    try { return eventObjectPos4(decodedMapOf(roomRecordOf(session.mapId)), kind, evtId); } catch { return null; }
  };

  /** Loader-frame scene entry: the VM owns the map change, the host
   *  re-anchors to the target scene. Throws on a busy VM. The audio
   *  default follows `Map::LoadSceneInfo @0xab47c`: entering a scene
   *  publishes its header BGM byte (0xFF = none) as the op108-100 restore
   *  target (`[[EventMgr+#0x9c]+2]`, read back at `@0x835ac`). */
  function enterScene(sceneId) {
    if (session.wait !== null || (session.funcQueue ?? []).length > 0) {
      throw new Error(`rop4 boot: enterScene requires an idle VM (wait=${session.wait})`);
    }
    const record = sceneRecordOf(sceneId);
    session.loadMap(sceneId);
    currentSceneId = sceneId;
    audioHost.setSceneDefaultBgm(record.header.bgm);
    return sceneId;
  }

  /** Follow an IN-ENGINE transition (op80 pending map -> tick arrival):
   *  re-anchor to the VM's current bank (scene or system). Arriving at a
   *  scene is a scene load, so the audio default republishes from that
   *  scene's header (same `@0xab47c` rule as enterScene); system-bank
   *  arrivals are not scene loads and leave the default untouched. */
  function syncSceneFromVm() {
    const id = session.mapId;
    if (!Number.isInteger(id) || id === currentSceneId) return currentSceneId;
    if (id >= 0 && id <= 171) {
      const record = sceneRecordOf(id);
      currentSceneId = id;
      audioHost.setSceneDefaultBgm(record.header.bgm);
      return currentSceneId;
    }
    if (id >= ROP4_SYSTEM_VALUE_BASE && id < ROP4_BANK_COUNT) {
      currentSceneId = id;
      return currentSceneId;
    }
    throw new Error(`rop4 boot: VM entered unknown bank ${id}`);
  }

  /** The scene's background size (= Scene::InitVar's T+0xc image: map width/height) last painted. */
  let lastMapSize = null;
  /** Latest dialogue effect for `hex` (op + mode the VM parked it under). */
  function dialogueMetaFor(hex) {
    const effects = session.effects;
    let fallback = null;
    for (let i = effects.length - 1; i >= 0; i -= 1) {
      const e = effects[i];
      if (e?.type === 'dialogue' && e?.hex) {
        if (e.hex === hex) return { op: e.opcode ?? 0x3f, mode: e.mode ?? 0 };
        if (!fallback) fallback = e;
      }
    }
    return { op: fallback?.opcode ?? 0x3f, mode: fallback?.mode ?? 0 };
  }
  /** Native dialogue pages (EventMgr text machine): one entry per TAP (see dialoguepaint.js). The `lines` of a
   *  page carry the decoded text per native line; `runs[0].nativeStep` hands the step to the painter. */
  function nativeDialogueLayout(hex, what) {
    const bytes = stripNul(hexToBytes(hex), what);
    const { op, mode } = dialogueMetaFor(hex);
    const { steps, st } = dialogueSteps(bytes, { op, mode, map: lastMapSize });
    const pages = steps.map((step) => {
      const texts = stepLines(bytes, step, { st });
      const lines = texts.map((text, k) => {
        const runs = [{ text, color: 0xffffff }];
        if (k === 0) runs.nativeStep = step;
        return { text, runs };
      });
      if (lines.length === 0) { const runs = [{ text: '', color: 0xffffff }]; runs.nativeStep = step; lines.push({ text: '', runs }); }
      return { lines, step };
    });
    return { pages, stats: { pageCount: pages.length, native: true, wrap: st.wrap, maxLines: st.maxLines, mode, op } };
  }

  /** Lay out one NUL-terminated dialogue `hex` to pages (byte-exact path).
   *  `widthPx` is the LIVE display W for native wrap (wrap check @0x7ca2c;
   *  display-W path @0x7d90c) — null/undefined leaves the legacy no-wrap
   *  shape (callers without a live size must not bake one). */
  function layoutDialogueHex(hex, what = 'chunk', widthPx = null) {
    const nativeFont = getNativeMxFont();
    if (nativeFont) return nativeDialogueLayout(hex, what);
    const opts = (widthPx === null || widthPx === undefined) ? null : { widthPx };
    const laid = layoutRoP4Dialogue(parseRoP4Markup(stripNul(hexToBytes(hex), what), what), what, opts);
    return laid;
  }

  /** Best-effort display string for a NUL-terminated `hex` (fallback
   *  caption only — never the staged MXFont, which has no committed canvas
   *  rasterizer). Returns null when the bytes do not decode. */
  function captionForHex(hex) {
    try {
      return decodeCP949(stripNul(hexToBytes(hex), 'caption'), 'caption');
    } catch { return null; }
  }

  /** Lay out one select group (ops 104-107) from decoded option/question
   *  strings (the VM parks rawText byte-exact via `hex` per option). */
  function layoutSelectGroup(group, what = 'select') {
    return layoutRoP4Select(group, what);
  }

  // ---- ending presentation state (gameover job; host-owned) ----
  // The VM owns the unlock write (op111); this host owns the display mirror
  // the committed screen advances through (mission-22 / +0x192E sides ride
  // the VM setter — the mirror is display-only, never written back).
  let endingScreen = null;
  let endingDisplay = null;
  let endingDisplayFor = null;

  function endingRows() {
    const rows = contentJson?.endings;
    return Array.isArray(rows) && rows.length === 40 ? rows : null;
  }

  /** Drive one ending through the committed screen to the quicksave prompt:
   *  overlay copy -> gameover-hold release (death only) -> display unlock ->
   *  trailing text -> `ChangeFrame(2,0xd)` quicksave. `creditsInChunk` is
   *  set only when op43 staff roll ran with paired ending 35 (`bank:455:F0`),
   *  preserving `RoP4EndingScreen`'s `ROP4_CREDITS_PAIRED_ID = 35` same-chunk
   *  contract; ending 36 (`bank:456:F0` F0 -> F1 op111(36)) still plays its
   *  op43 credits roll via `resolveCredits()` before presenting with
   *  `creditsInChunk: false`. A manual `beginEnding` with
   *  `creditsInChunk: true` enforces the same id-35 contract. */
  function driveEndingScreen({ endingId, gameoverInChunk, creditsInChunk = false, trailingTexts }) {
    const rows = endingRows();
    if (rows === null) return { presented: false, reason: 'content-missing' };
    const screen = new RoP4EndingScreen({ endings: rows });
    if (endingDisplay === null || endingDisplayFor !== endingId) {
      endingDisplay = createUnlockState();
      endingDisplayFor = endingId;
    }
    screen.start({
      endingId,
      gameoverInChunk,
      creditsInChunk: creditsInChunk === true && endingId === ROP4_CREDITS_PAIRED_ID,
      trailingTexts,
    });
    if (screen.needsGameoverHold()) screen.releaseGameover();
    if (screen.phase === 'credits') screen.runCredits();
    const unlocked = screen.unlock(endingDisplay);
    const texts = screen.completeText();
    const prompt = screen.quicksave();
    endingScreen = screen;
    return { presented: true, screen, unlocked, texts, prompt };
  }

  /** Id-independent gameover overlay binding (`LoadGameOver @0x80f6c`
   *  immediates): what the host paints while the op26 hold parks. Carries
   *  no ending id — op26 is argless and the native shows the same sprite
   *  for every death. */
  function gameoverOverlayBinding() {
    return {
      overlay: 'gameover',
      load: `0x${ROP4_LOAD_GAMEOVER_ADDR.toString(16)}`,
      draw: `0x${ROP4_DRAW_GAMEOVER_ADDR.toString(16)}`,
      free: `0x${ROP4_FREE_GAMEOVER_ADDR.toString(16)}`,
      hold: `[EventMgr+0x${ROP4_GAMEOVER_HOLD_OFF.toString(16)}] != 0xFF`,
      defAsset: ROP4_GAMEOVER_DEF_ASSET,
      imgAsset: ROP4_GAMEOVER_IMG_ASSET,
    };
  }

  /** Attach automatic ending presentation to a finished drain. Reads only
   *  the effects since `fxMark` (never re-presents an earlier ending). */
  function presentEndingIfReached(out, fxMark) {
    const win = extractEndingWindow(session.effects, fxMark, captionForHex);
    if (win) {
      const driven = driveEndingScreen({
        endingId: win.first.endingId, gameoverInChunk: win.gameoverInChunk,
        creditsInChunk: win.creditsInChunk, trailingTexts: win.trailingTexts,
      });
      return buildPresentedEndingOut(out, win, driven, () => endingScreen.overlayCopy());
    }
    if (out.wall == null && (out.parked === 'gameover' || session.wait === 'gameover')) {
      return { ...out, endingHold: gameoverOverlayBinding() };
    }
    return out;
  }

  /** Staged pixel group for the current bank (images job), cached per
   *  bank id. Scenes 0..171 read `scene_<id>.json`, system banks 172..310
   *  read `bank_<asset>.json` (asset 172 + id). Throws the named
   *  `bg-pixels-unstaged` gap when files are absent — never invented pixels. */
  let pixelCache = { sceneId: null, group: null, pixels: null };
  // ---- effect-CG group (effect-renderer job): the 35 staged `cg.json`
  // pixels (`src/render/rop4/images.js` `loadCgImageGroup`, pack-local
  // `/assets4/images/cg.json`), keyed ONCE per boot — never per scene —
  // cached beside `pixelCache`. The room list is untouched (CG composites
  // after it in `paintSceneFrame`, never entries in it), so the first-room
  // payload stays 130,492 B. Without this call every staged effect pixel
  // is inert (`tests/rop4-effect-renderer.test.js` pins the caller).
  let cgCache = { group: null, pixels: null };
  // ---- effect-sprite counter (effect-sprites job): the host's live
  // counter byte mirroring `[evm+0x310]` for the op93 child (`++` per
  // draw `@0x837ac-@0x837b8`; byte-wrapped like the native).
  let focusCounter310 = 0;
  // [P4-C29] (the 0x3BE counter of the old ops 20/21 hook went with it: it belonged to DrawBattleFace @0x811ac, not the event sprites)
  // [p4-H2] Camera-ramp paint walk memory: the cover countdown start the
  // FIRST frame a cover state is observed (the VM does not bank the native
  // render cells +0x16..+0x1c — H1's disclosed zero-delta shape — so the
  // ramp fraction is walk-measured paint-side, focusCounter310 precedent).
  // [P4-C27] op81's title card resource (LoadShowTitle @0x8108c: SP_LoadSpriteRes(+0x190, def 0x600 = df1536_0, image 0x5dc = the
  // container df1500_0)): parsed and prepared once, reused by every card frame.
  let showTitleResCache = null;
  async function showTitleResForBoot() {
    if (showTitleResCache) return showTitleResCache;
    const [{ def }, doc] = await Promise.all([
      loadRoP4SpriteDef(fetchJsonImages, 'df1536_0'),
      fetchJsonImages(`images/${ROP4_SHOWTITLE_CONTAINER}.json`),
    ]);
    const children = Array.isArray(doc?.children) ? doc.children : null;
    if (children === null) throw new Error(`rop4 showtitle: ${ROP4_SHOWTITLE_CONTAINER} is not staged`);
    const prepared = new Map();
    const imageOf = (sub) => {
      if (!prepared.has(sub)) {
        if (!children[sub]) throw new RangeError(`rop4 showtitle: ${ROP4_SHOWTITLE_CONTAINER} has no child ${sub}`);
        prepared.set(sub, prepareImage(children[sub]));
      }
      return prepared.get(sub);
    };
    showTitleResCache = { def, children, imageOf };
    return showTitleResCache;
  }
  // [P4-C28] op89's wipe slot art (Camera::SetEffCoverIn @0xa7d64 / SetEffCoverOut @0xa7e14: SP_LoadSpriteRes(+0x28, def 0x5f8 =
  // df1528_0, image 0x5d4 = df1492_0)): parsed and prepared once, reused by every wipe. The VM owns the slot itself (fx.coverLoaded and
  // the frame byte reset, vm-rop4 cameraEnv4); the paint fetches the art the first time a loaded slot is drawn.
  let coverResCache = null;
  async function coverResForBoot() {
    if (coverResCache) return coverResCache;
    const { def } = await loadRoP4SpriteDef(fetchJsonImages, `df${ROP4_COVER_SPRITE.def}_0`);
    const name = spriteResource(def, ROP4_COVER_SPRITE.img).containers[0]; // one relative image: the image id itself (@0xcb0f4-@0xcb10c)
    coverResCache = coverResource4(def, await fetchJsonImages(`images/${name}.json`));
    return coverResCache;
  }
  // [P4-C27] the card's room name: the char* at +4 of the room's 12-byte CSV row (DrawShowTitle @0x82a88-@0x82abc; CSVData::Set_Room
  // @0x4e794 = content.json rooms[entry].name), as the CP949 bytes EFont::DrawText draws.
  let showTitleEncode = null;
  function showTitleNameBytes(entry) {
    const row = contentJson?.rooms?.[entry];
    if (!row || row.id !== entry || typeof row.name !== 'string') throw new Error(`rop4 showtitle: content.json has no room row ${entry}`);
    const font = getNativeMxFont();
    if (!font) throw new Error('rop4 showtitle: the native MX font is not installed');
    if (showTitleEncode === null) showTitleEncode = createCp949Encoder(font);
    return showTitleEncode(row.name);
  }
  // [P4-C29] the event-sprite resources of ops 20 / 21: `LoadEvtSpr @0x81100` loads `SP_LoadSpriteRes(+0x7cc + 0x4c * slot, def 1527 +
  // t0, image 1491 + t0)` @0x81178 synchronously in the op's frame, so a frame paints only what is loaded here first (evtSprPrepare).
  // Definitions from defs/ (rest/defs/ second); containers (spriteResource: a single relative image is the image id itself) from images/
  // (rest/images/ second: df1496_0, df1504_0, df1513_0, df1514_0, df1516_0 .. df1518_0). Only successes are cached.
  const rop4DocBytes = (doc) => {
    if (!doc || !Array.isArray(doc.children)) return 0;
    let total = 0;
    for (let i = 0; i < doc.children.length; i += 1) {
      const c = doc.children[i];
      if (c && typeof c.w === 'number' && typeof c.h === 'number') total += c.w * c.h * 4;
    }
    return total;
  };
  const rop4PreparedBytes = (img) => {
    if (!img) return 0;
    if (img.rgb565?.byteLength) return img.rgb565.byteLength + (img.alpha?.byteLength ?? 0);
    if (img.rgba?.byteLength) return img.rgba.byteLength;
    if (typeof img.w === 'number' && typeof img.h === 'number') return img.w * img.h * 4;
    return 0;
  };
  const evtSprDefs = new BoundedAssetCache({ byteBudget: 4 * 1024 * 1024, maxEntries: 128, autoReleaseDrawable: false }); // t0 -> parsed definition
  const evtSprDocs = new BoundedAssetCache({ byteBudget: Math.floor(PACK_MEMORY_BUDGETS[4] / 4), maxEntries: 96, sizeOf: rop4DocBytes, autoReleaseDrawable: false }); // container name -> staged document
  const evtSprImages = new BoundedAssetCache({ byteBudget: Math.floor(PACK_MEMORY_BUDGETS[4] / 4), maxEntries: 256, sizeOf: rop4PreparedBytes, autoReleaseDrawable: true }); // 'name:child' -> prepared 565 image
  async function evtSprLoad(t0) {
    if (!evtSprDefs.has(t0)) {
      let def = null;
      for (const rest of [false, true]) {
        try { def = (await loadSpriteDefDoc(fetchJsonImages, `df${ROP4_EVTSPR_DEF_BASE + t0}_0`, { rest })).def; break; } catch { /* the other bank */ }
      }
      if (!def) throw new Error(`rop4 event sprite: df${ROP4_EVTSPR_DEF_BASE + t0}_0 is not staged`);
      evtSprDefs.set(t0, def);
    }
    const names = spriteResource(evtSprDefs.get(t0), ROP4_EVTSPR_IMG_BASE + t0).containers;
    const missing = names.filter((name) => !evtSprDocs.has(name));
    await Promise.all(missing.map(async (name) => {
      let doc = null;
      for (const dir of ['images', 'rest/images']) {
        try { doc = await fetchJsonImages(`${dir}/${name}.json`); } catch { doc = null; }
        if (Array.isArray(doc?.children)) break;
        doc = null;
      }
      if (!doc) throw new Error(`rop4 event sprite: ${name} is not staged`);
      evtSprDocs.set(name, doc);
    }));
    return names;
  }
  /** [P4-C29] Load the resources of every loaded event-sprite slot (vm-rop4 evtSpr4). Never throws (a sprite that fails stays `missing`
   *  in the frame's receipt); returns the container names that are ready (the event frame prepares the same ones). */
  async function evtSprPrepare() {
    const names = new Set();
    const loadedSlots = (session.evtSpr4?.slots ?? []).filter((slot) => slot.loaded);
    const lists = await Promise.all(loadedSlots.map((slot) => evtSprLoad(slot.sprite).catch(() => [])));
    for (const list of lists) for (const n of list) names.add(n);
    return [...names];
  }
  /** [P4-C29] The loaded resource of event sprite t0 for the leaf builder (the definition and its image handles), or null. */
  function evtSprResOf(t0) {
    const def = evtSprDefs.get(t0);
    if (!def) return null;
    const names = spriteResource(def, ROP4_EVTSPR_IMG_BASE + t0).containers;
    if (!names.every((n) => evtSprDocs.has(n))) return null;
    return {
      def,
      gbm: (child, sub) => {
        const name = names[child];
        if (name === undefined) {
          throw new RangeError(`rop4 event sprite: part image ${child} is past the ${names.length} relative image(s) of df${ROP4_EVTSPR_DEF_BASE + t0}_0`);
        }
        const c = evtSprDocs.get(name).children[sub];
        if (!c) throw new RangeError(`rop4 event sprite: ${name} has no child ${sub}`);
        return { rec: name, child: sub, w: c.w, h: c.h };
      },
    };
  }
  function evtSprImageOf(rec, child) {
    const k = `${rec}:${child}`;
    if (!evtSprImages.has(k)) {
      const c = evtSprDocs.get(rec)?.children?.[child];
      if (!c) throw new RangeError(`rop4 event sprite: ${rec} child ${child} is not loaded`);
      evtSprImages.set(k, prepareImage(c));
    }
    return evtSprImages.get(k);
  }
  /** [P4-C29] This frame's DrawEffSprite (vm-rop4 drawEffSprite4 -> session.evtSprDraw4) as leaf calls at the camera view `fx`, with
   *  the covers (effect-sprites.js evtSprUnitOps); null when the frame drew no event sprite. */
  function evtSprUnitAt(fx) {
    const draws = session.evtSprDraw4 ?? null;
    if (!draws || draws.length === 0 || !fx || !(fx.viewW > 0)) return null;
    return evtSprUnitOps({ draws, fx, resOf: evtSprResOf, lcd: ROP4_ROOM_LCD });
  }
  /** [P4-C29] The same for the live camera (the event frame's sink, app.js). */
  const evtSprUnit = () => evtSprUnitAt(session.game?.cameraFx4 ?? null);
  async function cgPixelsForBoot() {
    if (cgCache.pixels) return cgCache;
    const group = await loadCgImageGroup(fetchJsonImages);
    const pixels = await loadScenePixels(fetchJsonImages, group);
    cgCache = { group, pixels };
    return cgCache;
  }
  async function pixelsForCurrent() {
    if (pixelCache.sceneId === currentSceneId && pixelCache.pixels) {
      await cgPixelsForBoot();
      return pixelCache;
    }
    const sceneId = currentSceneId;
    const [sceneLoaded] = await Promise.all([
      (async () => {
        const group = (Number.isInteger(sceneId) && sceneId >= ROP4_SYSTEM_VALUE_BASE)
          ? await loadBankImageGroup(fetchJsonImages, sceneId + ROP4_SYSTEM_VALUE_BASE)
          : await loadSceneImageGroup(fetchJsonImages, sceneId);
        const pixels = await loadScenePixels(fetchJsonImages, group);
        return { sceneId, group, pixels };
      })(),
      cgPixelsForBoot(),
    ]);
    pixelCache = sceneLoaded;
    return pixelCache;
  }

  // ---- room object sprites ([p4-room]): the colAni (def 938 + id) / ncolAni (def 1361 + id)
  // sprite definitions (served from `defs/` or `rest/defs/`) and the image containers they
  // reference (`spriteResource`: id itself for a single relative image, else rel + id).
  const objectDefs = new BoundedAssetCache({ byteBudget: 4 * 1024 * 1024, maxEntries: 256, autoReleaseDrawable: false });
  const objectContainers = new BoundedAssetCache({ byteBudget: Math.floor(PACK_MEMORY_BUDGETS[4] / 4), maxEntries: 128, sizeOf: rop4DocBytes, autoReleaseDrawable: false });
  const objectImageCache = new BoundedAssetCache({ byteBudget: Math.floor(PACK_MEMORY_BUDGETS[4] / 4), maxEntries: 512, sizeOf: rop4PreparedBytes, autoReleaseDrawable: true });
  async function loadObjectSprites(pixels) {
    const tables = session.mapsById?.get?.(session.mapId)?.objects;
    if (!tables) return;
    const want = [];
    tables.colAni.forEach((r) => want.push([938 + r.imgIdx, 614 + r.imgIdx]));
    tables.ncolAni.forEach((r) => want.push([1361 + r.imgIdx, 1262 + r.imgIdx]));
    const missingDefIds = [...new Set(want.map(([defId]) => defId).filter((id) => !objectDefs.has(id)))];
    await Promise.all(missingDefIds.map(async (defId) => {
      let def = null;
      for (const rest of [true, false]) {
        try { def = (await loadSpriteDefDoc(fetchJsonImages, `df${defId}_0`, { rest })).def; break; } catch { /* try the other bank */ }
      }
      objectDefs.set(defId, def);
    }));
    const missingContainers = new Set();
    for (const [defId, imgId] of want) {
      const def = objectDefs.get(defId);
      if (!def) continue;
      for (const name of spriteResource(def, imgId).containers) {
        if (!pixels.get(name) && !objectContainers.has(name)) missingContainers.add(name);
      }
    }
    await Promise.all([...missingContainers].map(async (name) => {
      try { objectContainers.set(name, await fetchJsonImages(`images/${name}.json`)); } catch { objectContainers.set(name, null); }
    }));
  }

  // ---- the cursor's three sprite resources (`Cursor::LoadRes @0x60508`): defs df1879..1881 + images df1876..1878
  let cursorRes = null;
  let cursorResBusy = null;
  const cursorImageCache = new BoundedAssetCache({ byteBudget: 4 * 1024 * 1024, maxEntries: 128, sizeOf: rop4PreparedBytes, autoReleaseDrawable: true });
  async function ensureCursorRes() {
    if (cursorRes) return cursorRes;
    if (!cursorResBusy) {
      cursorResBusy = loadCursorSprites4({
        loadDef: async (id) => {
          for (const rest of [false, true]) {
            try { return (await loadSpriteDefDoc(fetchJsonImages, `df${id}_0`, { rest })).def; } catch { /* try the other bank */ }
          }
          throw new Error(`rop4 cursor: sprite definition df${id}_0 is not staged`);
        },
        loadDoc: (name) => fetchJsonImages(`images/${name}.json`),
      }).then((r) => { cursorRes = r; return r; }).catch(() => { cursorResBusy = null; return null; });
    }
    return cursorResBusy;
  }
  /** True while the cursor animates on its own: the foot cursor's press sprite (cell halfword `[+0x14] == 0x102`) or a tap ripple
   *  (`[+0xfc] >= 0`): both advance per draw, so the host repaints every frame. */
  function cursorLive(blk) {
    if (!blk) return false;
    return ((blk[CUR4.type] | (blk[CUR4.mot] << 8)) === 0x102 && blk[CUR4.draw] !== 0) || curS8(blk, 0xfc) >= 0;
  }

  // [p4-res] The room's particle layer: `Objects::LoadObject @0xbcf78` builds one native
  // Particle (src/game/rop4/particle4.js) per `par` placement; `DrawObjects @0xbc4bc` runs
  // kind 5 after the sprite kinds - option byte, show bit (`objSwitch4` lane 0x10c0, bit
  // mapFile * 5 + index), ResetTarget / Process / Paint (src/game/rop4/parobjects4.js) -
  // and every paint callback is an `SP_DrawSprite_Res` of the record's sprite
  // (src/render/rop4/parpaint.js). One Process per applied FPS period (fresh 33 ms): the
  // host passes `frameClockMs` and `framePeriodMs`; without a clock each paint is one frame.
  let parRoom = { sceneId: null, loads: -1, po: null, calls: [], raster: null, mapFile: 0, nextAt: null, periodMs: null };
  // a Load / Continue / retry / replay into the scene already shown is a scene load too: Objects::LoadObject @0xbcf78 builds fresh Particle
  // objects (CreateFrom @0xc1768 sets the +0xd reset flag, so ResetTarget @0xc15f0 reseeds FxUtil with 1234 and rewinds the animations)
  const parRoomCurrent = () => parRoom.sceneId === currentSceneId && parRoom.loads === (session.mapLoads4 | 0);
  async function ensureParRoom(mapFile, pixels, mapFileId) {
    if (parRoomCurrent()) return;
    parRoom = { sceneId: currentSceneId, loads: session.mapLoads4 | 0, po: null, calls: [], raster: null, mapFile: mapFileId, nextAt: null, periodMs: null };
    const placements = parOf(mapFile);
    if (placements.length === 0) return;
    let assets;
    try {
      assets = await loadParAssets4(fetchJsonImages, placements.map((pl) => pl.imgIdx));
    } catch { return; } // unstaged tables: the layer stays dark, a paint never throws
    const room = parRoom;
    room.po = createParObjects4(placements, (id) => assets.tables.get(id) ?? null,
      (item, x, y, a255) => room.calls.push({ id: item.id, ctr: item.ctr, x, y, a255 }));
    room.raster = createParRaster4(pixels, assets.defs);
  }
  function parView(roomFx, op, shakeX, shakeY) {
    return {
      enabled: (optionBytes[PAR_OPTION_INDEX] | 0) !== 0,
      show: (idx) => getObjSwitch4(session.game, 0x10c0, objectBit4(parRoom.mapFile, 5, idx)) !== 0,
      cam: { curX: roomFx.curX, curY: roomFx.curY },
      right: op[3], bottom: op[4], offX: op[1], offY: op[2], shakeX, shakeY,
    };
  }
  function parFramesDue(nowMs, periodMs) {
    if (!Number.isFinite(nowMs)) return 1;
    const period = Number.isFinite(periodMs) && periodMs > 0 ? periodMs : 33;
    if (parRoom.nextAt === null) { parRoom.periodMs = period; parRoom.nextAt = nowMs + period; return 1; }
    if (parRoom.periodMs !== period) {
      parRoom.periodMs = period;
      parRoom.nextAt = nowMs + period;
      return 0; // re-time without charging the old interval as new native frames
    }
    let n = 0;
    while (nowMs >= parRoom.nextAt && n < 6) { parRoom.nextAt += period; n += 1; }
    if (nowMs >= parRoom.nextAt) parRoom.nextAt = nowMs + period; // a stall resynchronises
    return n;
  }
  /** True while the room has a visible particle (the host then repaints every frame). */
  function parLive() {
    const room = parRoom;
    if (!parRoomCurrent() || !room.po || (optionBytes[PAR_OPTION_INDEX] | 0) === 0) return false;
    return room.po.items.some((it) => it.particle
      && getObjSwitch4(session.game, 0x10c0, objectBit4(room.mapFile, 5, it.index)) !== 0);
  }

  /** True while a SHOWN colAni / ncolAni object animates: `Objects::DrawObject @0xbbb34` advances an object's frame counter on
   *  every draw and the native draws the room EVERY frame, so a multi-frame sprite needs a repaint per frame (a sprite whose
   *  definition is not loaded yet counts as animating until the room paint loads it). */
  function objectsLive() {
    const rt = session.objects4;
    if (!rt) return false;
    for (const [kind, recs] of [[1, rt.col], [2, rt.ncol]]) {
      for (const r of recs ?? []) {
        if (!r.show) continue;
        const def = objectDefs.get((kind === 1 ? 938 : 1361) + r.imgIdx);
        if (def === undefined) return true;
        if (def !== null && spMaxFrameC(def, r.action << 24 >> 24, r.dir << 24 >> 24) > 0) return true;
      }
    }
    return false;
  }

  /** The hit-scan inputs `Cursor::CheckObject` reads (checkobject4.js): the current map's object
   *  tables, the persistence bits, the live object records and the sprite definitions (loaded by
   *  the room paint; a colAni whose definition is not loaded yet has no collision cell). */
  function objectCheckCtx() {
    const map = session.mapsById.get(session.mapId);
    if (!map?.objects || !Number.isInteger(map.mapFile)) return null;
    return {
      tables: map.objects, game: session.game, mapFile: map.mapFile, rt: session.objects4,
      defOf: (kind, imgIdx) => objectDefs.get((kind === 1 ? 938 : 1361) + imgIdx) ?? null,
    };
  }

  /** Build the committed draw-call list for the current bank (scene or
   *  system). The bg descriptor resolves from the staged pixel asset
   *  (`resolveBg` override wins; default reads `images/df<asset>_0.json`
   *  child 0 and throws the named `bg-pixels-unstaged` gap when absent). */
  async function renderRoom() {
    const record = roomRecordOf(currentSceneId);
    const mapFile = decodedMapOf(record);
    const bgAsset = sceneBgPixelAsset(record.header.bg);
    let bg;
    if (resolveBg !== rop4UnstagedBg) {
      bg = await resolveBg(bgAsset);
    } else {
      const doc = await fetchJsonImages(`images/${bgAsset}.json`).catch(() => null);
      if (!doc || !Array.isArray(doc.children) || !doc.children[0]) {
        throw rop4UnstagedBgError(bgAsset);
      }
      const child = doc.children[0];
      bg = { asset: bgAsset, w: child.w, h: child.h, bpp: child.bpp };
    }
    if (Number.isInteger(bg.w) && Number.isInteger(bg.h)) lastRoomDims = { w: bg.w, h: bg.h };
    const list = buildRoP4RoomDrawList({
      scene: {
        id: currentSceneId,
        mapFile: record.header.mapFile,
        bgm: record.header.bgm,
        entry: record.header.entry,
        bg: record.header.bg,
      },
      mapFile,
      bg,
    });
    return { list, bgAsset, bg };
  }

  /** Paint the current scene's frame from staged pixels:
   *  - clear 400x240 black, then the bg child at native size top-left.
   *    [p4-H9] TRUE engine rule (replaces the old "no stretch/centre/tile op
   *    exists anywhere on the path" claim — FALSE at the engine level):
   *    `Map::DrawMap @0xa9dfc` fills via `Map::DrawBgi @0xa97b8`
   *    (`setColor @0x9af28` + `DrawFillRect @0x9af3c`), blits the bg photo via
   *    `Map::DrawMapImg @0xa92f0` into `GrpMgr::DrawEffectClip @0x9e63c` at
   *    100/100 (@0xa9430/@0xa9448), whose 100/100 arm CENTRES every part it
   *    receives (`mov r3,#0x12 @0x9e5c0` bakes the centring anchor, and
   *    `SDKGraphics::drawRegion @0x682a4` subtracts `subne sl,r3,sl,asr #1
   *    @0x6835c` / `subne r1,r1,sb,asr #1 @0x68368`) — BUT the bg caller
   *    pre-shifts it back with anchor 9 (`mov lr,#9 @0xa943c; str lr,[sp,#0x28]
   *    @0xa9444` → `GrpMgr::CalcAnchorR @0x9b2ac` adds `x += W>>1 @0x9b3ec-
   *    @0x9b3f4` / `y += H>>1 @0x9b3a8-@0x9b3b0`; 9ec8e93's pack-2 sibling),
   *    so the NET bg box is TOP-LEFT at the live origin word `s16[disp+0xa]/
   *    [disp+0xc]` (@0xa9348/@0xa934c, the funnel passes zero scroll
   *    @0xa9e90-0xa9ea4, @0xa9f10-24; the host's origin halves are 0) — the
   *    placement below is engine-faithful. A 324-wide bg (scene 163; 164/172
   *    rooms are narrower than 400, 2 wider, all 240 high) genuinely leaves a
   *    bar in the app, and the host leaves the same bar (reported on `scale`,
   *    pinned by test);
   *  - sprite calls composite in draw-list order via `expandStagedChild`
   *    (the real 0xF81F key: alpha-0 pixels are skipped, black stays
   *    opaque), staged child 0 (`frame: 'first-child'` — the live cell is
   *    UNKNOWN), clipped to the canvas bounds (canvas reality, reported);
   *    [p4-H9] native room-object placement runs the SAME centring leaf via
   *    the `SP_DrawSpriteEff @0xc9f2c` join: `DrawObject @0xbbb34` passes the
   *    record X/Y column as the anchor with the hard centre anchor baked at
   *    both call sites (`mov ip,#0x12 @0xbbf24/str [sp,#0x14] @0xbbf34` and
   *    `@0xbbf60/@0xbbf74` → `SP_DrawSprite @0xca4bc @0xbbf38/@0xbbf78`) and
   *    the join adds the frame's own s16 extents (@0xca02c/@0xca03c via the
   *    @0xd2818 leaf; @0xca150/@0xca170) before the leaf subtracts half the
   *    cell raster — box top-left = X + extentX − (w>>1), Y + extentY − (h>>1)
   *    (`src/render/rop4/wide-anchor.js`). The room def resources (colAni
   *    938+/1361+id, par 1470+id) are NOT staged (only df1527..df1562 et al.
   *    are), so the extent term is unproven per record and the port keeps
   *    placing at the record word (the device-observed box, same
   *    `first-child`/`ROP4_UNKNOWN_SPRITE_CELL` family); staging those defs
   *    is the handoff that turns the fallback into the exact rule.
    *  - [p4-H2] the camera machine's published cells (`state4.js
    *    createRoP4CameraFx`, H1) paint as map-layer overlays UNDER the UI
    *    pass (`planRoP4CameraPaint4`): `covered`/`mapDelete` hide the room,
    *    the shake bytes offset the room layer, and the cover/fade/tone
    *    fills land between the room composite and the dialogue box (the
    *    native order per `GameFrame::PreRender @0x965d0` room-then-UI);
    *  - hotspot rects stroke ONLY under the host's debug flag
    *    (`debugOverlay`, the `?inspect=1` arm the host owns — the shipped
    *    game never showed wireframes, `room-wireframe-overlay`);
    *  - [p4-H2] a caption at the native metrics grid (per-mode text-Y arm
    *    `rop4DialogueTextY` fed by the VM's dialogue mode cell, pitch 21
    *    /11, per-glyph advance walk + markup ink via `nativefont.js`).
    *    The glyph FACE stays the labelled host rasteriser until the MXFont
    *    RowModule part tables are reversed (ROP4_NATIVE_FONT_STATUS).
    *  With no 2d context it reports `painted: false` and still returns the
    *  structured draw list + geometry. Returns the paint report. */
  async function paintSceneFrame({
    caption = null, displayW = null, displayH = null,
    textMode = null, dialogueRuns = null, debugOverlay = false, frameClockMs = null, framePeriodMs = 33,
    cursor = null,
    evtSprLayer = 'room',
  } = {}) {
    const record = roomRecordOf(currentSceneId);
    const mapFile = decodedMapOf(record);
    const geometry = {
      doors: doorsOf(mapFile).map((d) => ({ ...d })),
      zones: zonesOf(mapFile).map((z) => ({ ...z })),
      colAni: colAniOf(mapFile).map((c) => ({ ...c })),
    };
    const { list, bgAsset, bg } = await renderRoom();
    const { pixels } = await pixelsForCurrent();
    const cleared = clear();
    let painted = false;
    let composite = null;
    let spritesPainted = 0;
    let dialoguePaint = null;
    let platePaint = null;
    let popupPaint = null;
    let focus93 = null;
    let evtSpr = null;
    let eye25 = null;
    let icons75 = [];
    let showTitlePaint = null;
    let cameraPaint = null;
    let coverPaint = null;
    let spritesSkipped = [];
    // [p4-room] the room frame is `Map::DrawMap @0xa9dfc` run on a 565
    // surface (roompaint.js -> mapdraw.js, parity-tested against the native
    // ARM code): clear, DrawBgi fill, the photo at (viewX-curX, viewY-curY)
    // inside the 360x240 GameFrame (`Scene::InitVar @0xa7a04`), the object
    // layer, then the camera state arm (fade / cover / blind / flash / shake
    // edge fills / zoom spotlight / tone) and DrawTape. The old src-over
    // overlay model (render/rop4/camera.js) is no longer on this path.
    const roomFx = session.game?.cameraFx4 ?? createRoP4CameraFx();
    if (!(roomFx.viewW > 0)) {
      initCameraVar4(roomFx, { lcdW: ROP4_ROOM_LCD.w, lcdH: ROP4_ROOM_LCD.h, imgW: bg.w, imgH: bg.h });
    }
    const roomS8 = (v) => ((v & 0xff) ^ 0x80) - 0x80;
    const roomOx = roomS8(roomFx.shakeX);
    const roomOy = roomS8(roomFx.shakeY);
    const roomHides = roomFx.covered !== 0 || roomFx.fadeDark !== 0;
    await loadObjectSprites(pixels);
    await ensureParRoom(mapFile, pixels, record.header.mapFile);
    const curBlk = cursor?.blk ?? null;
    if (curBlk) await ensureCursorRes();
    // [P4-C27] op81's title card: the Draw this frame's tick ran (vm-rop4 drawShowTitle4 = DrawShowTitle @0x8290c), resolved to its leaf
    // calls (render/rop4/showtitle.js) over the live camera view (`[_cGVar+0x98]` +0xa / +0xc / +0x10 = viewX / viewY / viewH, read
    // @0x82958-@0x8297c) and painted on the PostRender 565 pass below; the room name only on the action motion + 1 (@0x82a7c).
    let showTitleCard = null;
    const titleDraw = session.showTitleDraw4 ?? null;
    if (titleDraw !== null) {
      try {
        const res = await showTitleResForBoot();
        const name = titleDraw.text ? showTitleNameBytes(titleDraw.entry) : null;
        const ops = showTitleCardOps({
          def: res.def, children: res.children, action: titleDraw.action, frame: titleDraw.frame,
          view: { x: roomFx.viewX, y: roomFx.viewY, h: roomFx.viewH }, name,
        });
        showTitleCard = { ops, imageOf: res.imageOf };
        showTitlePaint = {
          draw: '@0x8290c', def: 'df1536_0', asset: ROP4_SHOWTITLE_CONTAINER, action: titleDraw.action, frame: titleDraw.frame,
          motion: titleDraw.motion, entry: titleDraw.entry, text: name !== null, ops, painted: false,
        };
      } catch (error) {
        showTitlePaint = { skipped: String(error?.message ?? error).slice(0, 160) };
      }
    }
    // [P4-C29] EventMgr::PreRender's DrawEffSprite (@0x8abfc -> @0x83b54 -> @0x837d4): this frame's event sprites, their resources first
    // (LoadEvtSpr is synchronous natively). They are drawn on the room surface right after Map::DrawMap below, unless the event frame
    // draws this frame (`evtSprLayer` 'event': its PreRender pushes the same unit after its DrawCloseUp, the app.js evtSprite sink).
    let evtSprUnitNow = null;
    if ((session.evtSprDraw4?.length ?? 0) > 0) {
      await evtSprPrepare();
      evtSprUnitNow = evtSprUnitAt(roomFx);
      if (evtSprUnitNow !== null) {
        evtSpr = {
          ...ROP4_DRAW_EFFSPRITE, layer: evtSprLayer === 'event' ? 'event' : 'room', draws: evtSprUnitNow.draws,
          ops: evtSprUnitNow.ops.length, missing: evtSprUnitNow.missing, unpainted: evtSprUnitNow.unpainted, painted: false,
        };
      }
    }
    // [P4-C28] Map::DrawMap's cover arm draws the wipe slot's sprite (SP_DrawSprite_Res @0xaa5b8): its art first, like LoadEvtSpr's
    // above (SP_LoadSpriteRes is synchronous natively). A failed fetch leaves the slot undrawn and the fill at width 0, named in `cover`.
    let coverRes = null;
    if (roomFx.coverLoaded === 1) {
      try { coverRes = await coverResForBoot(); } catch (error) { coverPaint = { skipped: String(error?.message ?? error).slice(0, 160) }; }
    }
    const coverSlot = roomSpriteRes4(roomFx, coverRes);
    let particlesPaint = null;
    if (typeof ImageData === 'function') {
      try {
        composite = new ImageData(logical.width, logical.height);
        const bgChildren = resolveCallPixels(list.calls[0], pixels);
        const bgChild = bgChildren[0];
        // [p4-res] DrawObjects kind 5 (after the sprite kinds): advance the particles by the
        // native frames due, then rasterise the last frame's paint callbacks.
        const paintParLayer = (fb, op) => {
          const pr = parRoom;
          if (!pr || !parRoomCurrent() || !pr.po || !pr.raster) return;
          const steps = parFramesDue(frameClockMs, framePeriodMs);
          const view = parView(roomFx, op, roomOx, roomOy);
          let ran = 0;
          for (let k = 0; k < steps; k += 1) {
            pr.calls.length = 0;
            ran = drawParObjects4(pr.po, view);
          }
          particlesPaint = { steps, ran, calls: pr.calls.map((c) => ({ ...c })) };
          for (const c of pr.calls) {
            try {
              spritesPainted += pr.raster.paint(fb, { id: c.id, ctr: c.ctr }, c.x, c.y, c.a255) ? 1 : 0;
            } catch (error) {
              spritesSkipped.push({ family: 'par', index: c.id, why: String(error?.message ?? error).slice(0, 120) });
            }
          }
        };
        // [p4-room] `Objects::DrawObjects @0xbc4bc` over the live object records (the VM's
        // `objects4` runtime: show/motion from the GameData bit arrays, op50/54 live writes):
        // the animated colAni / ncolAni sprites through the verified SP_DrawSpriteEff player
        // (render/rop4/objectrt.js). Hidden objects (every show bit starts 0) draw nothing.
        const objectsHook = (fb, op) => createBootObjectsHook({ session, roomFx, objectDefs, pixels, objectContainers, getOptions: () => optionBytes, objectImageCache, spritesSkipped, onDrawn: (n) => { spritesPainted += n; }, paintParLayer })(fb, op);
        // [rop4-parity-room] `Map::DrawMap @0xa9dfc` calls `Cursor::DrawCursor @0x5e7d8` between the objects and the
        // camera-state arms (@0xaa700 / @0xaa70c): the foot cursor's press sprite is drawn UNDER a fade / cover / flash, and
        // its idle / motion frame counters advance per draw (src/game/rop4/cursorframe4.js).
        const room = paintRoom4({
          fx: roomFx, bgChild, bgColor: 0, objects: objectsHook,
          drawCursor: curBlk !== null && cursorRes !== null,
          cursorPos: curBlk ? { x: curS16(curBlk, CUR4.x), y: curS16(curBlk, CUR4.y) } : undefined, // the flash-light centre (GetCursorX/Y)
          cursor: (fb) => drawCursor4(curBlk, roomFx, makeCursorDrawEnv4(cursorRes, fb, cursorImageCache)),
          // [P4-C28] the wipe slot: its live width (u16 [getGbm([cam+0x6c], 0)] @0xaa444-@0xaa458), SP_GetMaxFrame for the call's
          // frame clamp, and the sprite itself (roompaint.js roomSpriteRes4)
          coverWidth: coverSlot.coverWidth, spriteMaxFrame: coverSlot.spriteMaxFrame, spriteRes: coverSlot.spriteRes, gray: Boolean(session.game?.grayScale4), patchPolicy: session.patchPolicy,
        });
        coverPaint = coverSlot.receipt() ?? coverPaint;
        if (evtSprUnitNow !== null && evtSpr?.layer === 'room') {
          try {
            const done = paintEvtSprUnit565(room.fb, evtSprUnitNow.ops, evtSprImageOf);
            evtSpr = { ...evtSpr, painted: true, parts: done.parts, fills: done.fills, skipped: done.skipped };
          } catch (error) {
            evtSpr = { ...evtSpr, painted: false, reason: String(error?.message ?? error).slice(0, 160) };
          }
        }
        // [P4-C28] GameFrame::PreRender @0x965d0 (states 2 / 3): after the room and EventMgr::PreRender's event sprites, the
        // out-of-frame fills @0x96664-@0x966e8 clear the 40 px strip right of the 360 px GameFrame (a top / bottom wipe's edge sprite
        // reaches x = 381 there: df1528_0 actions 0 / 1, parts at +142, 120 px wide when turned)
        paintOutOfFrame4(room.fb, roomFx);
        const rgbaFrame = new Uint8ClampedArray(ROP4_ROOM_LCD.w * ROP4_ROOM_LCD.h * 4);
        surface565ToRgba4(room.fb, rgbaFrame);
        for (let y = 0; y < logical.height && y < ROP4_ROOM_LCD.h; y += 1) {
          const n = Math.min(logical.width, ROP4_ROOM_LCD.w) * 4;
          composite.data.set(rgbaFrame.subarray(y * ROP4_ROOM_LCD.w * 4, y * ROP4_ROOM_LCD.w * 4 + n), y * logical.width * 4);
        }
        cameraPaint = {
          hidesRoom: roomHides,
          overlays: [
            ...(roomFx.covered !== 0 ? ['covered'] : []),
            ...(roomFx.fadeDark !== 0 ? ['mapDelete'] : []),
            ...room.ops.filter((o) => o[0] === 'fillRectA' || o[0] === 'fillRectB' || o[0] === 'mask').slice(1).map((o) => o[0]),
          ],
          shake: { x: roomOx, y: roomOy },
          ops: room.ops.length,
          view: { x: roomFx.viewX, y: roomFx.viewY, w: roomFx.viewW, h: roomFx.viewH, curX: roomFx.curX, curY: roomFx.curY },
        };
        // Effect-CG hook (effect-renderer job): AFTER the room-sprite loop,
        // mirroring the native UI-after-room layering (`GameFrame::PreRender
        // @0x965d0`: room DrawMap `@0x96650/@0x96700`, then UI
        // `@0x96740->@0x94a64`). Only the parked collect popup paints today
        // (`df2124_0` child 1, kind-1 arm `@0x95968`): gated on the live
        // `itemPopup` wait plus its parking effect (op48 `itemGet`, op114
        // `keywordSwitch` / op117 `profileSwitch` with `popupFired`), so a
        // room frame with no parked popup composites zero extra pixels and
        // the room list stays byte-identical. Pack 4's rule throughout:
        // `resolvePopupIconPixels` expands with the DEFAULT key-only alpha
        // (black `0x0000` OPAQUE). Any layout/pixel failure records a skip —
        // never breaks the room paint.
        popupPaint = null;
        // [p4-H2] the live display halves are read ONCE for the whole UI
        // pass (popup corners, op75 icon offsets, the show-title banner and
        // the effect-sprite hook below — one `getGraphics @0x97c1c` read
        // per frame, arg -> live canvas -> registry logical); a failing
        // read leaves `halves` null and every display-derived composite
        // below records a NAMED skip (never a baked corner).
        let liveView = null;
        let halves = null;
        try {
          liveView = readRoP4DisplayLive({
            displayW: Number.isInteger(displayW) && displayW > 0 ? displayW : null,
            displayH: Number.isInteger(displayH) && displayH > 0 ? displayH : null,
            canvasW: canvas && Number.isInteger(canvas.width) && canvas.width > 0 ? canvas.width : null,
            canvasH: canvas && Number.isInteger(canvas.height) && canvas.height > 0 ? canvas.height : null,
            fallbackW: logical.width,
            fallbackH: logical.height,
          });
          halves = displayHalves(liveView, 0, 0);
        } catch { liveView = null; halves = null; }
        async function paintIcons75Pass(targetComposite, halvesNow) {
          if (session.wait !== 'dialogue') return [];
          const out = [];
          try {
            const queued = session.effects
              .filter((e) => e?.type === 'iconImage' && e?.mapId === currentSceneId)
              .slice(0, 3);
            if (queued.length === 0) return out;
            if (!halvesNow) throw new Error('rop4 op75: live display halves unavailable');
            const cg = await cgPixelsForBoot();
            const doc = cg.pixels.get('df2196_0');
            for (const e of queued) {
              const ops = Array.isArray(e.operands) ? e.operands : [];
              const childIdx = Number.isInteger(ops[0]) ? ops[0] : null;
              const px = Number.isInteger(ops[1]) ? ops[1] : null;
              const py = Number.isInteger(ops[2]) ? ops[2] : null;
              if (childIdx === null || px === null || py === null) {
                out.push({ skipped: `op75 operands ${JSON.stringify(ops)} are not [child,x,y]` });
                continue;
              }
              const child = (doc?.children ?? [])[childIdx] ?? null;
              if (!child) {
                out.push({ skipped: `df2196_0 child ${childIdx} not staged` });
                continue;
              }
              const rgba = expandStagedChild(child);
              const done = compositeEffectSprite(targetComposite, { w: child.w, h: child.h, rgba },
                { x: halvesNow.d2 + px, y: halvesNow.d4 + py });
              out.push({
                child: childIdx,
                at: { x: halvesNow.d2 + px, y: halvesNow.d4 + py },
                drawnBox: done.placedAt, // [p4-H9] op75 DrawEffect bakes 0x12 @0x800a0; leaf centres @0x6835c/@0x68368
                w: child.w, h: child.h,
                wrote: done.painted,
                draw: '@0x8000c',
                host: '@0x843f4',
              });
            }
          } catch (error) {
            return [{ skipped: String(error?.message ?? error).slice(0, 160) }];
          }
          return out;
        }
        async function paintEffectSpritesPass(targetComposite, viewNow, halvesNow) {
          try {
            // [p4-H2] the live view / halves moved up with the popup hook (one
            // read per frame); a failed read throws the named skip, keeping
            // the hook's per-record skip semantics byte-faithful.
            if (!viewNow || !halvesNow) throw new Error('rop4 display-live: read failed (all three null)');
            const cgFx = await cgPixelsForBoot();
            const focusFx = [...session.effects].reverse().find((e) => e?.type === 'focusLine');
            const latch2CE = focusFx && focusFx.load === true ? 0 : 0xff;
            if (focusRecordGate(latch2CE)) {
              try {
                const at = focusScreenPos(halvesNow);
                const raw = focusCounter310 & 0xff;
                focusCounter310 = (focusCounter310 + 1) & 0xff;
                const staged = cgFx.pixels.get('df1493_0');
                const idx = focusChildIndex(raw, (staged?.children ?? []).length);
                const spr = resolveFocusChild(cgFx.pixels, idx);
                const done = compositeEffectSprite(targetComposite, spr, { x: at.x, y: at.y });
                focus93 = {
                  asset: spr.asset,
                  child: idx,
                  placedAt: { x: at.x, y: at.y },
                  drawnBox: done.placedAt, // [p4-H9] the 0x12 leaf centring
                  wrote: done.painted,
                  paintedPixels: countRop4PaintedPixels(spr.rgba, spr.w * spr.h),
                  key: spr.key,
                  draw: '@0x8373c',
                  arm: '@0x8a558',
                  position: `live display ${viewNow.w}x${viewNow.h} centre (d2/d4 origin 0, d6/d8 live size — zero baked values)`,
                };
              } catch (error) {
                focus93 = { skipped: String(error?.message ?? error).slice(0, 160) };
              }
            }
            const eyeFx = [...session.effects].reverse().find((e) => e?.type === 'battleCheck');
            if (eyeFx && eyeFx.applied === true) {
              try {
                eyeRecordGate({ flagF7: 1 });
                eye25 = { skipped: 'rop4 effect-sprites: record gate read vanished (unreachable)' };
              } catch (error) {
                eye25 = { skipped: String(error?.message ?? error).slice(0, 160) };
              }
            }
          } catch { /* expected: display-live read failure leaves all three null — never breaks the room paint */ }
        }
        function paintPlateOverlay(nativeFont) {
          // [P4-C10] the op77 caption plate (session.plate4, raised by op77 and closed by op76 / InitTextBox): EventMgr::PostRender
          // @0x8a464 draws the text box every frame a script runs, unless the skip flag is up (`ldrb [+0x7c5]` @0x8a488), through
          // DrawText (@0x8a674-0x8a688), BEFORE its palette tone / mosaic arms (@0x8a55c / @0x8a5e4: the read-back pass below fades it).
          const plate = session.plate4 ?? null;
          if (plate === null || session.skipping === true) return null;
          try {
            if (!nativeFont) throw new Error('the native MX font is not installed');
            const rec = paintPlate(ctx2d, nativeFont, stripNul(hexToBytes(plate.hex), 'plate'), { map: lastMapSize });
            return rec === null ? null : {
              textId: plate.textId, op: 0x4d, painted: true, placement: rec.placement, start: rec.start, end: rec.end,
              wrap: rec.st.wrap, maxLines: rec.st.maxLines, lineYs: [...new Set(rec.ops.map((o) => o.y))], glyphs: rec.glyphs, bar: rec.bar,
            };
          } catch (error) {
            return { textId: plate.textId, op: 0x4d, painted: false, reason: String(error?.message ?? error).slice(0, 160) };
          }
        }
        function paintNativeDialogueOverlay(nativeFont) {
          let nativeFx = nativeFont && typeof caption === 'string' && caption.length > 0
            ? [...session.effects].reverse().find((e) => e?.type === 'dialogue' && e?.hex) : null;
          // only the PARKED line's own page paints natively: its caption (the decoded string) or a page the paging
          // site handed over (runs[0].nativeStep); any other caption string is a host annotation, not a dialogue
          if (nativeFx && !(Array.isArray(dialogueRuns) && dialogueRuns[0]?.nativeStep) && caption !== captionForHex(nativeFx.hex)) nativeFx = null;
          if (!nativeFx) return null;
          // Native dialogue (EventMgr text machine + EFont::DrawSDKString + the baked MX glyphs): the page is the
          // step the paging site handed over (runs[0].nativeStep) or step 0; wrap / y / x / bar are the guest's.
          const bytes = stripNul(hexToBytes(nativeFx.hex), 'dialogue-native');
          const meta = { op: nativeFx.opcode ?? 0x3f, mode: nativeFx.mode ?? 0, map: lastMapSize };
          const { steps } = dialogueSteps(bytes, meta);
          const asked = Array.isArray(dialogueRuns) ? dialogueRuns[0]?.nativeStep?.index : undefined;
          const step = steps[Number.isInteger(asked) && asked < steps.length ? asked : 0];
          if (!step) return null;
          const rec = paintDialogueStep(ctx2d, nativeFont, bytes, step, meta);
          return {
            native: true, lines: rec.ops.length ? new Set(rec.ops.map((o) => o.y)).size : 0, glyphs: rec.glyphs,
            step: step.index, pages: steps.length, placement: rec.placement, bar: rec.bar,
            mode: meta.mode, op: meta.op, widthPx: ROP4_DIALOGUE_LCD.w, firstY: rec.placement?.y ?? null, pitch: 16,
            box: rec.bar,
          };
        }
        function paintFallbackDialogueOverlay() {
          if (typeof caption !== 'string' || caption.length === 0) return null;
          // Pack-4 dialogue caption (dialogue-fix): native DrawTextFrame
          // @0x83e40 draws MXFont body lines at y / y+21 (pitch
          // `add sb,#0x15 @0x84108`) inside a DrawTextBackGround box
          // @0x8450c (0x2a insets @0x84664/@0x84674) and issues zero image
          // loads (12-target BL closure — the text path draws glyphs only,
          // and nothing pictorial is added here). [p4-H2] The caption now
          // walks the native GRID (per-glyph advance @0x7bd2c/@0x7bf9c +
          // markup ink cells @0x7bd34 via `nativefont.js`); the glyph FACE
          // stays the labelled host rasteriser until the MXFont RowModule
          // part tables are reversed (ROP4_NATIVE_FONT_STATUS). EVERY
          // wrapped line is painted at the body pitch — nothing is
          // truncated (no native word caps a string).
          // W is read LIVE (arg -> live canvas -> boot mount, the
          // host-side getGraphics @0x97c1c), never baked: native feeds raw
          // display W (`ldr r3,[r0,#0x20] @0x7d90c`, no subtraction), so
          // the wrap below takes the full live W too (single path, no
          // ladder — see ROP4_DIALOGUE_WRAP).
          // [p4-H2] `dialogue-box-bottom-anchored`: the y arm is now
          // SELECTED from the VM's dialogue mode cell — the native
          // selector is the u16 `[evm+0x322]` (`ldrh ip,[r5,#0x322]`
          // @0x842cc, `sub r3,ip,#1 / cmp #8 / addls` dispatch
          // @0x842d8-@0x842e0), written by the text-setter twin arm
          // `strh r6,[evm+0x322] @0x80634` — and H1's showText4 already
          // banks that per-op mode on `session.dialogue.mode` / the
          // dialogue effect. Every arm still lands on the pinned pure
          // `rop4DialogueTextY` (default D+4+D+8-0x27 @0x843b4; mode-1
          // D+12+5 @0x843dc; 3/5/6/7 D+16+D+12-0x39 @0x84324; mode-8
          // scaled @0x84374 with -0x13 @0x84388; mode-9 D+4+(D+8>>1),
          // pre-90 @0x8422c; mode-4 -0x1d @0x844e0; mode-2 clamp-5
          // @0x84450/54 pitch-11 @0x84460), turned into the first-line y
          // over the LIVE display halves; mode 2 keeps the labelled
          // bottom anchor (its centering math is unaudited — fail-closed,
          // with the pinned clamp-5 / pitch-11 rows applied).
          // Box verticals hug the text block (native box is
          // display-derived with undecoded layout — only the 0x2a insets
          // are pinned); fill is opaque black, pack 4's rule (black 0x0000
          // is OPAQUE; native fill key unaudited).
          const argW = Number.isInteger(displayW) && displayW > 0 ? displayW : null;
          const argH = Number.isInteger(displayH) && displayH > 0 ? displayH : null;
          const liveW = argW
            ?? (canvas && Number.isInteger(canvas.width) && canvas.width > 0 ? canvas.width : logical.width);
          const liveH = argH
            ?? (canvas && Number.isInteger(canvas.height) && canvas.height > 0 ? canvas.height : logical.height);
          const mode = Number.isInteger(textMode) ? textMode : 0;
          const wrapped = layoutRoP4CaptionLines(caption, liveW, 'dialogue-paint');
          const lines = Array.isArray(dialogueRuns) && dialogueRuns.length > 0
            ? dialogueRuns.map((l) => (typeof l === 'string'
              ? layoutRoP4CaptionLines(l, liveW, 'dialogue-paint')[0] ?? '' : l))
            : wrapped;
          let pitch = ROP4_DIALOGUE_BODY_PITCH; // 21 @0x84108
          let paintedLines = lines;
          let firstY = null;
          let yArm = mode;
          if (mode === 2) {
            // Clamp 5 @0x84450/54, pitch 11 @0x84460; the mode-2 anchor
            // itself is unaudited, so the block keeps the labelled
            // bottom-most row as its anchor (host fallback).
            pitch = ROP4_DIALOGUE_MODE2_PITCH;
            paintedLines = lines.slice(0, ROP4_DIALOGUE_MODE2_MAXLINES);
            yArm = 'mode2-fallback-anchor';
          } else {
            const D = { d4: 0, d8: liveH, d12: 0, d16: 0 };
            try {
              firstY = rop4DialogueTextY(mode, D, { count: paintedLines.length });
            } catch {
              firstY = rop4DialogueTextY(0, D); // named fallback arm
              yArm = `${mode}->default(arm-selector unaudited)`;
            }
          }
          if (firstY === null) {
            firstY = liveH - 12 - pitch * (paintedLines.length - 1);
          }
          const inset = ROP4_DIALOGUE_BG_INSET; // 0x2a @0x84664/@0x84674
          const textX = inset; // pinned inset edge, not an invented x
          const boxW = liveW - 2 * inset;
          const boxY = firstY - 14; // 14: host ascent pad
          const boxH = pitch * (paintedLines.length - 1) + 14 + 12; // host pads, text-hugging
          if (boxW > 0 && boxH > 0) {
            ctx2d.fillStyle = '#000';
            ctx2d.fillRect(inset, boxY, boxW, boxH);
          }
          const walked = paintNativeMetricsLines(ctx2d, paintedLines, {
            x: textX, y: firstY, pitch,
          });
          return {
            lines: paintedLines.length,
            widthPx: liveW,
            mode: yArm,
            firstY,
            pitch,
            glyphs: walked.glyphs,
            advancePx: walked.cells,
            box: (boxW > 0 && boxH > 0)
              ? { x: inset, y: boxY, w: boxW, h: boxH } : null,
          };
        }
        function paintPostRenderPass(nativeFont) {
          // [rop4-parity-room] `GameFrame::PostRender @0x96294` -> `EventMgr::PostRender @0x8a464`: the palette tone (pTone
          // @0x8a55c) and the mosaic (@0x8a5e4, GrpMgr::ProdLcdMosaic) draw OVER the text / select / show-title layers
          // of the frame (op97 / op95 are the corpus users; src/game/rop4/evtfx4.js, verified against the ARM code),
          // then `Cursor::DrawEffect @0x5e6a0` (@0x962e8) draws the tap ripple over everything but the collect popup
          // (src/game/rop4/cursorframe4.js). Everything painted so far is read back, run through the 565 rasters (the
          // staged art is 565-expanded, so the round trip is lossless) and put back.
          try {
            const lane = session.game?.evtFx4;
            const view = { x: roomFx.frameX, y: roomFx.frameY, w: roomFx.frameW, h: roomFx.frameH };
            const plan = lane && typeof lane.r8 === 'function' ? [...evtPToneOps4(lane, view, { patchPolicy: session.patchPolicy }), ...evtMosaicOps4(lane, view)] : [];
            const ripple = curBlk !== null && cursorRes !== null && curS8(curBlk, 0xfc) >= 0;
            if ((plan.length === 0 && !ripple && showTitleCard === null) || typeof ctx2d.getImageData !== 'function') return;
            const w = ROP4_ROOM_LCD.w;
            const h = ROP4_ROOM_LCD.h;
            const shot = ctx2d.getImageData(0, 0, w, h);
            const fb = createSurface4(w, h);
            for (let i = 0; i < w * h; i += 1) fb.px[i] = pack565v4(shot.data[i * 4], shot.data[i * 4 + 1], shot.data[i * 4 + 2]);
            // [P4-C27] EventMgr::PostRender draws the title card (@0x8a540) after the text layers and before the palette tone (@0x8a55c)
            // and the mosaic (@0x8a5e4): this frame's DrawShowTitle leaf calls, on the same 565 surface
            if (showTitleCard !== null) {
              try {
                const done = paintShowTitleCard565(new Fb565(w, h, fb.px), showTitleCard.ops, { imageOf: showTitleCard.imageOf, font: nativeFont });
                showTitlePaint = { ...showTitlePaint, painted: true, parts: done.parts, glyphs: done.glyphs };
              } catch (error) {
                showTitlePaint = { ...showTitlePaint, painted: false, reason: String(error?.message ?? error).slice(0, 160) };
              }
            }
            if (plan.length > 0) runEvtFxOps4(fb, plan, (lo, hi) => session._randIn4(lo, hi));
            if (ripple) drawEffect4(curBlk, roomFx, { x: roomFx.curX, y: roomFx.curY }, makeCursorDrawEnv4(cursorRes, fb, cursorImageCache), true, { patchPolicy: session.patchPolicy });
            surface565ToRgba4(fb, shot.data);
            ctx2d.putImageData(shot, 0, 0);
          } catch { /* expected: the tone / ripple pass never breaks the frame */ }
        }
        // [rop4-parity-ui] the collect popup is the GameFrame's own free-running card (src/ui/rop4/frames/collectpopup.js), drawn by the HUD
        // frame over the room - no longer a parked 'itemPopup' wait composited into the room frame.
        // [p4-H2] `op75-event-icon-staged-never-painted`: the native op75
        // tail @0x8a0ec calls SetIconImg @0x8024c, which loads df2196_0
        // into the EventMgr icon bank (evm+0x798) and APPENDS the entry
        // (child, x, y) to the parallel arrays at evm+0x7a0/0x7a6/0x7ac
        // while the count cell evm+0x7b2 is <= 2 (the `bgt @0x802c0` drop
        // at three) — the port reads the same queue back off the VM's
        // `iconImage` effects (first three of the current bank, native
        // append order). The draw loop @0x8000c (hosted inside the
        // DrawText frame pass @0x843f4) blits every entry via @0x9ad80 +
        // @0x9e6d4 at (disp+0xa)+x, (disp+0xc)+y — the origins are 0 on
        // the host, so the live entry offsets ARE the position. It paints
        // while the text frame paints (a dialogue park): icons with no
        // parked text are not shown, matching @0x843f4's host.
        icons75 = await paintIcons75Pass(composite, halves);
        // Effect-sprite hook (effect-sprites job): op93 + op25 (ops 20/21 are DrawEffSprite's, drawn above with the room: P4-C29)
        // composite AFTER the room-sprite loop AND the popup hook (same
        // UI-after-room layering). Every origin is read LIVE — paint arg
        // -> live canvas -> registry logical (the dialogue live-W
        // precedent, getGraphics @0x97c1c); the module holds zero baked
        // values. A word with no port source fails closed to a NAMED
        // skip (never a guessed pixel):
        // - op93 draws fully: position is display-derived; the record
        //   gate reads the live `focusLine{load}` latch (last load wins,
        //   free/absent reads 0xff per `@0x80a6c`); the child is the live
        //   boot counter above (`++` per draw `@0x837ac`).
        // - ops 20/21 are not drawn here any more: the old hook placed them with DrawBattleFace's arithmetic (@0x811ac) behind the
        //   battle-busy gate; the event sprites are DrawEffSprite's (@0x837d4), drawn with the room above (P4-C29).
        // - op25 fails closed: `[evm+0x10C]` has no port source — the
        //   skip names `@0x819ec`. `applied:false` clears to null (the
        //   live F7 latch saying no). Both position arms + the match
        //   cell are implemented in the module (proven there).
        await paintEffectSpritesPass(composite, liveView, halves);
        if (ctx2d) {
          ctx2d.putImageData(composite, 0, 0);
          // [p4-room] the camera effects were applied inside the 565 room
          // frame (`Map::DrawMap` state arms, same op order as native), so
          // nothing paints over the composite here; the receipt is
          // `cameraPaint` (hidesRoom / overlays / shake / view rect).
          cameraPaint = {
            ...cameraPaint,
            cells: session.game?.cameraFx4 ? {
              state: session.game.cameraFx4.state | 0,
              effOn: session.game.cameraFx4.effOn | 0,
              covered: session.game.cameraFx4.covered | 0,
            } : null,
          };
          // [p4-H2] `room-wireframe-overlay`: the shipped original never
          // strokes door/zone rectangles (`Map::DrawMap @0xa9dfc ->
          // DrawBgi/DrawMapImg/DrawObjects` is sprite blits only — the
          // outline primitives `DrawRect @0x9e2e4` family have zero
          // callers). The debug geometry survives ONLY on the host's
          // inspect arm (`?inspect=1`, the same gate that owns the DOM
          // inspector at app.js), never on the live canvas.
          if (debugOverlay === true) {
            // map-space rects -> screen: (viewX - curX, viewY - curY) like the room itself
            const dbgX = roomFx.viewX - roomFx.curX;
            const dbgY = roomFx.viewY - roomFx.curY;
            ctx2d.strokeStyle = '#fff';
            for (const d of geometry.doors) ctx2d.strokeRect(d.x + dbgX + 0.5, d.y + dbgY + 0.5, d.w, d.h);
            ctx2d.strokeStyle = '#888';
            for (const z of geometry.zones) ctx2d.strokeRect(z.x + dbgX + 0.5, z.y + dbgY + 0.5, z.w, z.h);
          }
          lastMapSize = { w: bg.w, h: bg.h };
          const nativeFont = getNativeMxFont();
          platePaint = paintPlateOverlay(nativeFont);
          dialoguePaint = paintNativeDialogueOverlay(nativeFont) ?? paintFallbackDialogueOverlay();
          paintPostRenderPass(nativeFont);
          painted = true;
        }
      } catch { painted = false; }
    }
    return {
      painted, cleared,
      canvas: { width: logical.width, height: logical.height },
      bg: { asset: bgAsset, w: bg.w, h: bg.h, placedAt: { x: roomFx.viewX - roomFx.curX, y: roomFx.viewY - roomFx.curY } },
      scale: 'none-native-size at the camera view origin ([p4-room] Scene::InitVar @0xa7a04 sizes the room view to min(photo, lcdW-0x28 = 360) and CENTRES a narrower photo in the 360x240 GameFrame (viewX = (360 - w) >> 1); wider photos scroll from curX = (w >> 1) - 180. Map::DrawMapImg @0xa92f0 blits via GrpMgr::DrawEffectClip @0x9e63c (the leaf centres, the bg caller cancels with anchor 9 @0xa943c), so the box lands at (viewX - curX, viewY - curY); DrawBgi @0xa97b8 fill, objects via DrawObjects @0xbc4bc, Map::DrawTape @0xa9608 black pillars; the engine leaves a bar for narrow bgs)',
      spriteFrame: 'first-child (live sprite cell UNKNOWN per scene.js)',
      key: '0xF81F via expandStagedChild (transparentIndex; black 0x0000 opaque)',
      calls: list.calls.length,
      spritesPainted,
      spritesSkipped,
      popup: popupPaint,
      focus93,
      evtSpr,
      cover: coverPaint, // [P4-C28] the op89 wipe slot sprite this frame (null: none drawn; { skipped } when its art failed)
      eye25,
      // [p4-H2] the frame's new paint layers (all report-only on Node).
      camera: cameraPaint,
      particles: particlesPaint,
      icons75,
      showTitle: showTitlePaint,
      overlay: debugOverlay === true
        ? 'geometry-debug (?inspect=1 gated hotspot rects, stroke-only — not room pixels)'
        : 'off (the shipped room strokes no wireframe: Map::DrawMap @0xa9dfc has no outline callers)',
      text: ROP4_NATIVE_FONT_STATUS,
      dialogue: dialoguePaint,
      plate: platePaint, // [P4-C10] the op77 caption plate this frame drew (null: none up, or the skip flag)
      geometry,
    };
  }

  /** One tap all the way to the cond-chunk resolution for the CURRENT
   *  bank (placement + resolveEvtIdx; trigger 2 when the caller
   *  dispatches the hit via DoingOkKey @0x5f38c). Pure: the caller owns
   *  dispatch (`session.dispatchEvent(2, condId)` on `resolution.status ===
   *  'chunk'`). System banks resolve against their own record + map file
   *  (bank 383 sits on map 171) instead of throwing `unknown scene`. */
  function tapAt(x, y) {
    const record = roomRecordOf(currentSceneId);
    return tapAction4(decodedMapOf(record), record, x, y);
  }

  // Staged bg dims of the LAST rendered room (host cursor seam — see
  // roomDims()): written from `renderRoom`'s resolved bg every paint,
  // never baked. Declared at seam level (initialises when the controller
  // is built, before any renderRoom can run).
  let lastRoomDims = null;

  /** CURSOR-form tap (cursor-build.md §4 host seam): the release arm of the
   *  native Touch_Proc — runs the `MoveTouchXY @0x6030c` step on the passed
   *  cursor session, then PressOkKey @0x5f178 hit-tests the CURSOR CELL
   *  against the CURRENT bank's decoded map + cond record. `tapAt` stays as
   *  the point-form oracle seam (drag-to-tap semantics, tests drive it). */
  function cursorTapAt(cursor, x, y) {
    const record = roomRecordOf(currentSceneId);
    const out = cursorTapAction4(cursor, decodedMapOf(record), record, { x, y });
    // `Cursor::PressOkKey @0x5f178` counts every press that passes its `+0x25` latch gate
    // (`ldrb [+0x25]; cmp #0; bne return`): the OK-press counter gd+0x192d (`@0x5f198-@0x5f1bc`)
    // saturates at 100 and sets mission 9 (`@0x5f23c-@0x5f244`).
    if ((out.kind === 'confirm' || out.kind === 'edge' || out.kind === 'pending') && out.repeat === false) session.bumpCounter4(ROP4_COUNTER_OK);
    return out;
  }

  /** `Cursor::ProcCursor @0x5f418` for one frame (GameFrame::Process state 3 @0x96838): only the FOOT cursor's press animation
   *  waits across frames (cursorframe4.js); the result has the shape of a tap result (`confirm` hit / `edge`) or null. */
  function cursorProcFrame(cursor) {
    if (!cursor?.world || !cursorRes) return null;
    const r = procCursorFrame4(cursor, (slot, action, sub) => spMaxFrameC(cursorRes.defs[slot], action, sub));
    if (r === null) return null;
    const record = roomRecordOf(currentSceneId);
    return worldTapResult4(cursor, record, r);
  }

  /** Key-OK confirm at the CURRENT cursor cells (`PressOkKey @0x5f178` + `DoingOkKey @0x5f38c`,
   *  world cursor only): no movement, the latched `CheckObject` event decides. */
  function cursorConfirm(cursor) {
    const record = roomRecordOf(currentSceneId);
    const out = worldTapConfirm4(cursor, record);
    if ((out.kind === 'confirm' || out.kind === 'edge' || out.kind === 'pending') && out.repeat === false) session.bumpCounter4(ROP4_COUNTER_OK);
    return out;
  }

  /** Staged bg dims of the last rendered room (CONSTANT-RAM for the cursor
   *  clamp window [8, bg-9] — `movlt r5,#8 @0x5fa0c` / `sub #9 @0x5f8e0`,
   *  bg struct `+6 @0x5f8cc`). Read by the host cursor after every
   *  `paintSceneFrame`; throws the named pre-paint gap otherwise (never a
   *  baked number). */
  function roomDims() {
    if (!lastRoomDims) {
      throw new Error('rop4 boot: roomDims needs a rendered room (staged bg dims not read yet — never baked)');
    }
    return { ...lastRoomDims };
  }

  /** Pump the VM to idle/parked. Dialogue/select are host-owned answers the
   *  native UI performs (advance/answer); the frame-clock waits (`isTimedWait4`:
   *  yield/delay/tone/screen/cutin/camera/cursor and op81's title card, whose
   *  19 Draws the VM's ticks run [P4-C27]) tick through, or park for the live
   *  pump with `holdTimed`; host-gated waits park the
   *  drain and are reported, never auto-answered; a VM halt (fail-closed
   *  opcode) stops the drain as the named wall.
   *
   *  Ending presentation (gameover job): reaching an ending SHOWS it. When
   *  the drain executes op111 the host constructs the committed
   *  RoP4EndingScreen from content.json and drives it to the quicksave
   *  prompt automatically (overlay copy + display unlock + trailing text);
   *  dismissing that modal is the explicit `dismissEndingQuicksave` verb
   *  (the continue).
   *
   *  [p4-H3] Player-owned waits (live-drain-eats-dialogue-and-select): the
   *  native BUSY terminus (`EventMgr::TickMovie` cases 55-58/61-78 funnel to
   *  `@0x86e10`/`@0x86dd0` — `mov r0,#1 / pop`, return 1 = STAY PARKED,
   *  released only by the UI OK path `@0x86d30` / `KeyPressedInTextBox
   *  @0x85874`) and the op104-107 choice box (`SetSelect @0x874e4` case
   *  `@0x8b420`; the box waits for the component release
   *  `@0x8658c`-`@0x86624` / `SetSelectOkKey @0x85990`) hold the script
   *  until the PLAYER taps. `holdDialogue` / `holdSelect` stop the drain at
   *  the first dialogue/select exactly like that terminus (keeping the
   *  published `dialogue` / `select` layout for the paint); every live
   *  host-answer tail passes both flags — the auto-advance defaults exist
   *  only for the scripted opening/harness drains.
   *
   *  When the drain parks at the op26 gameover wait the
   *  ending id is unknowable (op26 is argless — the native shows the same
   *  id-independent sprite), so the drain reports the id-independent
   *  overlay binding (`endingHold`) instead of starting the id-specific
   *  screen; `resolveGameover` resumes the chunk and the presentation then
   *  flows automatically. Credits (`op43` `LoadStaff`) park on `'credits'`
   *  until the host calls `resolveCredits()`, which clears the staff-busy
   *  hold on both ending 35 (`bank:455:F0`, `creditsInChunk: true`) and ending
   *  36 (`bank:456:F0`, chaining `F0 -> F1` `op111(36)` with
   *  `creditsInChunk: false` per `ROP4_CREDITS_PAIRED_ID = 35`) before
   *  presenting the ending screen.
   */
  function runToIdle({ limit = 2000, holdDialogue = false, holdSelect = false, holdTimed = false } = {}) {
    const fxMark = session.effects.length;
    let steps = 0;
    let dialogue = null;
    let select = null;
    const transitionsOf = () => session.effects
      .filter((e) => e?.type === 'transition')
      .map((e) => ({ targetMapId: e.targetMapId, via: e.via }));
    while (steps < limit) {
      const snap = session.snapshot();
      if (snap.error) {
        return presentEndingIfReached({
          idle: false, steps, wait: snap.wait, wall: snap.error?.message ?? String(snap.error),
          dialogue, select, mapId: session.mapId, transitions: transitionsOf(),
        }, fxMark);
      }
      const wait = session.wait;
      if (wait === null || wait === undefined) {
        const queue = session.funcQueue ?? [];
        if (queue.length === 0) {
          return presentEndingIfReached({
            idle: true, steps, wait, wall: null, dialogue, select, mapId: session.mapId, transitions: transitionsOf(),
          }, fxMark);
        }
        // [rop4-parity-room] `holdTimed`: the script resumes on the NEXT native frame (one TickEvent per
        // GameFrame::Process @0x9678c / PreRender @0x8a924) - the live host's native-period pump ticks it, never this loop.
        if (holdTimed) {
          return presentEndingIfReached({
            idle: false, steps, wait, wall: null, parked: 'frame', timed: true, dialogue, select, mapId: session.mapId, transitions: transitionsOf(),
          }, fxMark);
        }
        steps += 1;
        session.tick();
        syncSceneFromVm();
        continue;
      }
      if (wait === 'dialogue') {
        const effect = [...session.effects].reverse().find((e) => e?.type === 'dialogue' && e?.hex);
        if (effect && dialogue === null) {
          dialogue = {
            textId: effect.textId ?? null,
            opcode: effect.opcode ?? null,
            layout: layoutDialogueHex(effect.hex, 'dialogue'),
            caption: captionForHex(effect.hex),
          };
        }
        // [p4-H3] BUSY terminus arm (see the runToIdle header): held drains
        // stop AT the line and keep the published layout; the answer is the
        // player's OK/tap (`@0x86d30` release via `KeyPressedInTextBox
        // @0x85874`), never the pump.
        if (holdDialogue) {
          return presentEndingIfReached({
            idle: false, steps, wait, wall: null, held: true, dialogue, select, mapId: session.mapId, transitions: transitionsOf(),
          }, fxMark);
        }
        steps += 1;
        session.advanceDialogue();
        syncSceneFromVm();
        continue;
      }
      if (wait === 'select') {
        if (select === null && session.select) {
          const options = (session.select.options ?? []).map((o) => captionForHex(o.hex)
            ?? (typeof o.rawText === 'string' ? o.rawText : ''));
          const question = session.select.question?.hex
            ? captionForHex(session.select.question.hex) : null;
          select = {
            opcode: session.select.opcode,
            id: session.select.id ?? null,
            options,
            question,
            layout: layoutSelectGroup({
              opcode: session.select.opcode,
              options,
              question,
              timerSec: session.select.timerSec ?? 0,
              cursor: 0,
            }, 'select'),
          };
        }
        // [p4-H3] choice-box release arm (see the runToIdle header): held
        // drains stop AT the box; the answer is the tapped / cursor row
        // (release comps `@0x8658c`-`@0x86624`, `SetSelectOkKey @0x85990`,
        // `checkTouchSelect` row write), never a pump-side choice-0 commit.
        if (holdSelect) {
          return presentEndingIfReached({
            idle: false, steps, wait, wall: null, held: true, dialogue, select, mapId: session.mapId, transitions: transitionsOf(),
          }, fxMark);
        }
        steps += 1;
        session.respondSelect(0);
        syncSceneFromVm();
        continue;
      }
      if (wait === 'popup') {
        steps += 1;
        session.dismissPopup();
        syncSceneFromVm();
        continue;
      }
      // `camera` is TIME-held, not player-held: `TickMovie @0x87194` keeps
      // the park while `Camera::IsEffOn [cam+0xc1] != 0` and
      // `GameFrame::PreRender`'s tail (`b @0xa85d8 @0x9688c`) pumps
      // `Camera::ProcCamera` once more EVERY frame — `session.tick()` routes
      // to `tickCamera` (vm-rop4 @1731) and the wait clears when the
      // machine completes. The drain's tick loop stands in for that frame
      // pump exactly like the yield/delay arms below (H1's camera-effect
      // enablement made this wait real; the script never waits on the
      // player here — skip byte cleared, MovieSkip's camera slots stay
      // parked).
      if (isTimedWait4(wait)) {
        // [rop4-parity-room] the TIME-held waits (TickMovie holds on a camera / tone / mosaic / delay / yield latch)
        // belong to the frame clock: with `holdTimed` the live host's native-period pump walks them one frame at a time and
        // repaints each frame (the camera fades, wipes, shakes and tone ramps are VISIBLE); the scripted harness
        // drains still tick straight through. `screen` (op95) was missing from this list: a live park never ended.
        if (holdTimed) {
          return presentEndingIfReached({
            idle: false, steps, wait, wall: null, parked: wait, timed: true, dialogue, select, mapId: session.mapId, transitions: transitionsOf(),
          }, fxMark);
        }
        steps += 1;
        session.tick();
        syncSceneFromVm();
        continue;
      }
      // Host-gated waits: parked honestly (route/hold/minigame/qte/
      // credits/gameover/...). Never auto-answered — answering is UI/host work.
      return presentEndingIfReached({
        idle: false, steps, wait, wall: null, parked: wait, dialogue, select, mapId: session.mapId, transitions: transitionsOf(),
      }, fxMark);
    }
    return presentEndingIfReached({
      idle: false, steps, wait: session.wait, wall: `rop4 boot: drain limit ${limit} reached`, dialogue, select, mapId: session.mapId, transitions: transitionsOf(),
    }, fxMark);
  }

  /** Host resolves the live op26 gameover hold (`FreeGameOver @0x809a0`
   *  release + same-chunk resume through `session.resolveGameOver`), then
   *  continues the drain — the scripted op111 unlock runs live and the
   *  ending presentation flows automatically. Throws unless parked at the
   *  gameover wait (like every sibling host verb). The effect window opens
   *  BEFORE the resolve (the unlock fires inside the verb's own pump, ahead
   *  of the continued drain's window), so the presentation pass reads from
   *  there — never re-presented twice, since the continued drain's own
   *  window no longer contains the unlock.
   *  [p4-H3] `holdDialogue` / `holdSelect` pass through to the continued
   *  drain: the live answer tail drains with the player-owned waits held
   *  (the BUSY terminus `@0x86dd0` return-1 shape), the scripted harness
   *  keeps the eat-through default. */
  function resolveGameover({ holdDialogue = false, holdSelect = false } = {}) {
    const fxMark = session.effects.length;
    session.resolveGameOver();
    syncSceneFromVm();
    const out = runToIdle({ holdDialogue, holdSelect });
    return presentEndingIfReached(out, fxMark);
  }

  /** Host frees the staff roll (`DrawStaff @0x81e2c` completion tail `b FreeStaff @0x82068`: the roll ran its
   *  counter to the threshold; `session.resolveCredits` clears the staff-busy hold `+0x77c` and resumes the
   *  chunk), then continues the drain — op111(35) in `bank:455:F0` (`creditsInChunk: true`) or chained
   *  `F0 -> F1` op111(36) in `bank:456:F0` (`creditsInChunk: false`, `creditsPlayed: true`) runs live and
   *  presents from the window opened BEFORE the resolve. Throws unless parked at the credits wait. */
  function resolveCredits({ holdDialogue = false, holdSelect = false } = {}) {
    const fxMark = session.effects.length;
    session.resolveCredits();
    syncSceneFromVm();
    const out = runToIdle({ holdDialogue, holdSelect });
    return presentEndingIfReached(out, fxMark);
  }

  /** Host dismisses the presented quicksave modal: the continue. The dismiss
   *  itself routes to NEITHER title NOR gallery (no such call on the
   *  QuickSave path) — back to the owning scene, whose chunk runs on. A chunk
   *  that closes with op39 (32 death rolls, the ending tails 35-39; the other
   *  op111 chunks close with op42's checkpoint reload or op80's scene load)
   *  returns to the title menu at its script end (TickEvent @0x89480 ->
   *  ChangeFrame(1, 0), P4-C08). Throws with no presented ending. */
  function dismissEndingQuicksave() {
    if (endingScreen === null) {
      throw new Error('rop4 boot: dismissEndingQuicksave with no presented ending');
    }
    return endingScreen.dismissQuicksave();
  }

  /** Explicit host verb mirroring the app adapter: start one ending screen
   *  from content.json (the auto path in `runToIdle` covers reached
   *  endings; this covers route-known overlays). The credits pairing is
   *  enforced by the screen contract (throws unless ending 35). */
  function beginEnding({ endingId, gameoverInChunk, creditsInChunk = false, trailingTexts = [] } = {}) {
    const rows = endingRows();
    if (rows === null) throw new Error('rop4 boot: beginEnding needs the 40-ending content.json');
    const screen = new RoP4EndingScreen({ endings: rows });
    screen.start({ endingId, gameoverInChunk, creditsInChunk, trailingTexts });
    endingScreen = screen;
    return screen;
  }

  /** Opening drain: enter scene 0 and run the scripted funnel. Browser-local
   *  boots install the Cash default (bit 0 of gd+0x1847, `FS_LoadCashData @0x8e7d0`): scene 0 takes F1
   *  -> scene 48, whose default arm hops on to 163 on a fresh profile (a cleared profile gets the
   *  part-select box instead).
   *  `holdDialogue` stops on (and keeps) the first dialogue page.
   *  [p4-H3] `holdSelect` is the choice-box twin (BUSY terminus @0x86dd0 /
   *  release box @0x8658c-@0x86624): the LIVE host funnel drain passes both
   *  so the entry dialogue and the first box stay player-owned; the
   *  eat-through defaults remain for the scripted harness drives. */
  async function drainOpening({ holdDialogue = false, holdSelect = false, holdTimed = false, limit = 2000 } = {}) {
    // FS_LoadDataType(0) ends with `GameData::StartPlayTime @0x8fd58` (new game).
    session.startPlayTime4();
    enterScene(scenario.firstSceneId);
    // The fresh-install Cash default has bit 0 of `gd+0x1847` set (`FS_LoadCashData @0x8e7d0`), so scene 0's
    // gate takes F1 -> scene 48 (which then takes its own default arm to 163 on a fresh profile).
    const funnel = evalScene0Entry({ buy1: session.game.buyItems?.[0] === 1, buy2: session.game.buyItems?.[1] === 1 });
    // [P4-C10] `holdTimed` (the live funnel passes it with rop4LiveDrain): stop at the first frame-clock wait so the host walks the
    // opening one native frame at a time (app.js `rop4OpeningTimed`), painting the scene 163 caption plate and the tone ramps.
    const run = runToIdle({ limit, holdDialogue, holdSelect, holdTimed });
    syncSceneFromVm();
    const snap = session.snapshot();
    return {
      idle: run.idle,
      held: run.held ?? false,
      funnel,
      dialogue: run.dialogue,
      select: run.select ?? null,
      sceneId: currentSceneId,
      mapId: session.mapId,
      wait: snap.wait,
      parked: run.parked ?? null,
      wall: run.wall,
      transitions: session.effects
        .filter((e) => e?.type === 'transition')
        .map((e) => ({ targetMapId: e.targetMapId, via: e.via })),
      steps: run.steps,
    };
  }

  /**
   * The ending replay of the collection (CollectDetail comp 13 @0x54308: `[_cGVar+2]` = the ending's scene, `[_cGVar+0xf]` = 1, then
   * ChangeFrame(2, 2) creates a GameFrame whose LoadGameRes @0x96ba4 loads scene `[_cGVar+2]`): the context byte is raised BEFORE the scene
   * loads (Scene::ObjectAutoSet @0xa7bb4 then skips every object / situ loader, cond 4 reads it, GameFrame::SelectMenu @0x9730c.. locks the
   * menus), and the scene's entry function runs like any other entry. The replay ends with the script: op 27's flag byte [evmgr+0xb9] makes
   * TickEvent @0x8948c ChangeFrame(3, 6) and clear the byte (@0x88e8c), which the page turns into the ReturnFrame onto the collection.
   */
  function drainScene(sceneId, { holdDialogue = false, holdSelect = false, holdTimed = false, limit = 2000 } = {}) {
    session.game.contextFlag = 1; // strb 1,[_cGVar+0xf] @0x54318
    session.startPlayTime4();
    if (sceneId >= 0 && sceneId <= 171) enterScene(sceneId);
    else { // a system bank (the commentary / true-ending scenes 203 / 211 / 287 / 288): the op80 arrival, a bank load without the scene audio default
      roomRecordOf(sceneId);
      session.loadMap(sceneId);
      currentSceneId = sceneId;
    }
    // [U-B08-2] `holdTimed` (the live replay passes it with rop4LiveDrain): the replay's frame-clock waits (its fades, delays and title
    // card) run on the live pump one native frame at a time, like the opening's (app.js rop4OpeningTimed), never eaten before a paint.
    const run = runToIdle({ limit, holdDialogue, holdSelect, holdTimed });
    syncSceneFromVm();
    const snap = session.snapshot();
    return {
      idle: run.idle,
      held: run.held ?? false,
      dialogue: run.dialogue,
      select: run.select ?? null,
      sceneId: currentSceneId,
      mapId: session.mapId,
      wait: snap.wait,
      parked: run.parked ?? null,
      wall: run.wall,
      transitions: session.effects
        .filter((e) => e?.type === 'transition')
        .map((e) => ({ targetMapId: e.targetMapId, via: e.via })),
      steps: run.steps,
    };
  }

  /** JSON-safe host snapshot for dataset/report publication. */
  function describeState(extra = {}) {
    const snap = session.snapshot();
    return {
      format: ROP4_BOOT_FORMAT,
      canvas: canvas ? { width: canvas.width, height: canvas.height } : null,
      logical: { ...logical },
      sceneId: currentSceneId,
      mapId: session.mapId,
      wait: snap.wait,
      error: snap.error?.message ?? (typeof snap.error === 'string' ? snap.error : null),
      queue: snap.queue ?? null,
      transitions: session.effects
        .filter((e) => e?.type === 'transition')
        .map((e) => ({ targetMapId: e.targetMapId, via: e.via })),
      ...extra,
    };
  }

  setStatus('검은방 4 — 장면 부트 준비');

  // ---- pack-4 save seams (this job only): persistence through the host.
  // Storage is injected (localStorage-like); the browser host passes the
  // real localStorage, structure-only probes pass a stub or null (reads
  // degrade to absent, writes throw the seam's TypeError).
  const storageOf = (store) => safeBrowserStorage(store);

  // [rop4-parity-saves] The Common (global collection) record: `GameStart::Init @0x9ab84` calls
  // `FS_LoadCommonDGameData @0x8d4a4` before any slot is chosen, `FS_LoadDataType` mode 1 (Continue)
  // calls it AGAIN last (`@0x8fdc0`) so it overlays the per-slot record, and mode 0 (New Game) never
  // loads it (the resident copy is kept). A profile written before the record existed (endings only)
  // merges its bits in (never relocks).
  function applyStoredCommon(store) {
    let prof = null;
    try {
      prof = loadRoP4Profile(store);
    } catch { return false; }
    if (!prof || prof.via !== 'profile') return false;
    try {
      if (prof.common !== null) {
        session.installRoP4Common(prof.common);
        return true;
      }
      if (prof.endings.some((v) => v !== 0)) {
        session.importRoP4Profile({ version: PROFILE_VERSION, options: [...session.profile.options], endings: prof.endings });
        return true;
      }
    } catch { return false; }
    return false;
  }
  try {
    const bootStore = storageOf(storage);
    if (bootStore) applyStoredCommon(bootStore);
  } catch { /* a fresh device keeps the zero record */ }

  /**
   * `FS_LoadKGameData(slot) @0x8f820`: play time + the all-clear byte come from the slot's OWN K file
   * (`kg_b%02d`), in BOTH `FS_LoadDataType` modes (New Game `@0x8fd3c`, Continue `@0x8fdac`); a missing
   * file is the `FS_InitKGameData @0x8f748` zero install. `keepEmbedded` (Continue only): a slot written
   * before the K file existed keeps the K lane its checkpoint carried. `GameData::StartPlayTime` follows
   * (`@0x8fd58/@0x8fddc`) — the caller restarts the clock after a Continue.
   */
  function applyStoredKGame(store, slot, { keepEmbedded = false } = {}) {
    let rec = null;
    try { rec = loadRoP4KGame(store, { slot }); } catch { rec = null; }
    if (rec === null && keepEmbedded) return false;
    session.installKGame4Record(rec);
    return rec !== null;
  }

  /**
   * `FS_LoadCashData @0x8e6c4`: install the stored Cash record on the live session, or — with no file — the
   * default install (bit 0 of `gd+0x1847` set) and write it back (`FS_SaveCashData @0x8e7d8`). Runs at boot
   * (`TitleFrame::LoadDataFile @0xcccac`) and again in both `FS_LoadDataType` modes (`@0x8fd4c` / `@0x8fdc8`).
   * Returns true when the default was installed.
   */
  function applyStoredCash(store) {
    let rec = null;
    let have = null;
    try { rec = store ? loadRoP4Cash(store) : null; } catch { rec = null; }
    // the record's 35 costume unlock bytes (`@0x8e77c`); a record from before the lane unlocked nothing
    try { have = rec !== null && store ? loadRoP4CashHave(store) : null; } catch { have = null; }
    const fresh = session.installCash4(rec, rec === null ? null : (have ?? new Array(35).fill(0)));
    if (fresh && store) {
      try { saveRoP4Cash(store, session.cashBytes4(), { have: session.cashHave4() }); } catch { /* an unwritable device keeps the in-memory default */ }
    }
    return fresh;
  }

  /** `FS_LoadCostumeData @0x8d3e0` (`FS_LoadDataType` @0x8fd44 / @0x8fdd0, CharMenu::Init in the menu): the stored equip bank, or zero. */
  function applyStoredCostume(store) {
    let rec = null;
    try { rec = store ? loadRoP4Costume(store) : null; } catch { rec = null; }
    session.installCostume4(rec);
    return rec !== null;
  }
  try {
    applyStoredCash(storageOf(storage));
  } catch { /* a device without storage keeps the in-memory default */ }

  return {
    ready: true,
    format: ROP4_BOOT_FORMAT,
    logical: { ...logical },
    scenario,
    mapsByFile,
    session,
    funnel: evalScene0Entry({ buy1: session.game.buyItems?.[0] === 1, buy2: session.game.buyItems?.[1] === 1 }),
    snapshot: () => session.snapshot(),
    // [p4-H5] Forward host frame clock to session.tick (MIDASKernelManager::currentTime @0x97f68)
    tick: (nowMs) => { const out = session.tick(nowMs); syncSceneFromVm(); return out; },
    enterScene,
    syncSceneFromVm,
    runToIdle,
    resolveGameover,
    resolveCredits,
    dismissEndingQuicksave,
    beginEnding,
    get endingScreen() { return endingScreen; },
    drainOpening,
    drainScene,
    renderRoom,
    paintSceneFrame,
    // [P4-C29] the event sprites for the event frame: load the slots' resources (returns the container names), and this frame's unit
    evtSprPrepare,
    evtSprUnit,
    roomAnimated: () => parLive() || objectsLive(),
    cursorLive,
    cursorProcFrame,
    /** Effect-CG pixels for the boot (cached; `loadCgImageGroup` fires once
     *  per boot no matter how many frames paint). The popup hook and the
     *  browser host resolve staged effect pixels through this — never a
     *  second fetch path. */
    cgPixels: () => cgPixelsForBoot(),
    layoutDialogueHex,
    layoutSelectGroup,
    captionForHex,
    tapAt,
    cursorTapAt,
    cursorConfirm,
    objectCheckCtx,
    roomDims,
    tapPhase: touchPhase4,
    keyKind: classifyKey4,
    resolveEvt: (evtIdx) => resolveEvtIdx(roomRecordOf(currentSceneId), evtIdx),
    audioManifest: audioJson,
    audioTracks: stagedAudioTracks,
    audioSrc: audioSrcForTrack,
    audioFirstSrc,
    /** Pack-4 audio host: resolve fresh VM effects to staged-track
     *  descriptors (`consumeEffects(session.effects.slice(mark))`). */
    audioHost,
    textbankCount: Array.isArray(textbanksJson?.banks) ? textbanksJson.banks.length : null,
    content: contentJson,
    describeState,
    get currentSceneId() { return currentSceneId; },
    /** Live checkpoint export (the VM seam; throws outside room idle). */
    checkpoint: () => session.exportRoP4Checkpoint(),
    /** Restore a checkpoint: the seam re-runs the saved map's entry flow,
     *  then the host re-anchors to the arrived bank. */
    restoreCheckpoint: (data) => {
      const out = session.importRoP4Checkpoint(data);
      syncSceneFromVm();
      return out;
    },
    /** Verbatim-stable lane drift between two checkpoints/exports. */
    driftLine: (a, b) => driftLineFor(a, b),
    /** Persist the live checkpoint through the host storage. */
    saveRun: (store = null) => {
      const st = storageOf(store);
      return st ? saveRoP4Run(st, session) : null;
    },
    /** Restore the stored checkpoint into the live session + re-anchor. */
    loadRun: (store = null) => {
      const st = storageOf(store);
      if (!st) return null;
      const checkpoint = loadRoP4Run(st, session);
      if (checkpoint !== null) syncSceneFromVm();
      return checkpoint;
    },
    /** Continue gate: a validated stored run exists (false, never a
     *  throw, when storage is absent — structure-only probes). */
    hasRunSave: (store = null) => {
      const st = storageOf(store);
      if (!st) return false;
      try {
        return hasRoP4RunSave(st);
      } catch { return false; }
    },
    /** Validated envelope probe without touching the live session. */
    peekRun: (store = null) => {
      const st = storageOf(store);
      return st ? peekRoP4Run(st) : null;
    },
    /** Delete the stored run (native delete-data: Continue shows 'no data'). */
    clearRun: (store = null) => {
      const st = storageOf(store);
      return st ? clearRoP4Run(st) : false;
    },
    /** Persist the live profile: the option row (the 11-byte native row the host owns, NOT the VM's
     *  RoP1-shaped vestige) + the global Common record (`FS_SaveCommonDGameData @0x8e26c`). */
    saveProfile: (store = null) => {
      const st = storageOf(store);
      return st ? saveRoP4Profile(st, { ...session.exportRoP4Profile(), options: [...optionBytes] }) : false;
    },
    /** `FS_LoadCommonDGameData @0x8d4a4`: overlay the stored Common record on the live session
     *  (Continue order: after the per-slot record). Returns true when a record was installed. */
    applyStoredCommon: (store = null) => applyStoredCommon(storageOf(store)),
    /** `FS_LoadCashData @0x8e6c4` (see applyStoredCash). */
    applyStoredCash: (store = null) => applyStoredCash(storageOf(store)),
    /** `FS_SaveCashData @0x8e5e4` (`FS_SaveDataType(1 / 2) @0x8f028`): the buy bytes + the costume unlock bytes. */
    saveCash: (store = null) => {
      const st = storageOf(store);
      if (!st) return false;
      try { return saveRoP4Cash(st, session.cashBytes4(), { have: session.cashHave4() }); } catch { return false; }
    },
    /** `FS_LoadCostumeData @0x8d3e0` (see applyStoredCostume). */
    applyStoredCostume: (store = null) => applyStoredCostume(storageOf(store)),
    /** `FS_SaveCostumeData @0x8e0c0` (`FS_SaveGameData @0x8eff8`, `FS_SaveDataType(6) @0x8f068`): the 36-byte equip bank. */
    saveCostume: (store = null) => {
      const st = storageOf(store);
      if (!st) return false;
      try { return saveRoP4Costume(st, session.costumeBytes4()); } catch { return false; }
    },
    /** `NewLoad::NL_UseSlot` tail: `GameData::InsertBonusItemInInventory @0x91618`; the Cash record is saved
     *  (`FS_SaveDataType(1)`) each time a granted flag is stamped. */
    insertBonusItemInInventory: (store = null) => {
      const st = storageOf(store);
      return session.insertBonusItemInInventory4((bytes) => {
        if (st) { try { saveRoP4Cash(st, bytes, { have: session.cashHave4() }); } catch { /* unwritable device: the flag stays in memory */ } }
      });
    },
    /** `CharMenu::CM_CheckCollectBonus @0x4ff4c` (title side): see RoP4GameSession.checkCollectBonus4. */
    checkCollectBonus: () => session.checkCollectBonus4(),
    /** `FS_LoadKGameData(slot)`: install the slot's K record (see applyStoredKGame). */
    applyStoredKGame: (store, slot, opts = {}) => applyStoredKGame(storageOf(store), slot, opts),
    /** Read the profile slot (stored envelope first, defaults last). */
    loadProfile: (store = null) => {
      const st = storageOf(store);
      return st
        ? loadRoP4Profile(st)
        : { options: [...ROP4_OPTION_DEFAULTS], endings: new Array(11).fill(0), common: null, via: 'default' };
    },
    /** Live 11-byte option row (copy; indices 1/2 are the audio bytes). */
    getOptions: () => [...optionBytes],
    /** Where the live row came from: 'default' | 'profile' | 'host'. */
    get optionsVia() { return optionsVia; },
    /** The audio host's current on/off bytes (mirror of row indices 1/2). */
    get audioOptions() { return { bgm: audioHost.bgmOption, sfx: audioHost.sfxOption }; },
    /** Host write of the full row (title-flow Option commit path): validates
     *  the native 11-byte width, stores it, and feeds the audio gates. */
    setOptions: (next) => applyOptionRow(next, 'host'),
    /** The sound row's BGM/SFX toggle through the title-flow writer
     *  (`toggleRoP4SoundOption`): flips record byte 1 or 2 and feeds audio. */
    toggleSoundOption: (which) => applyOptionRow(toggleRoP4SoundOption(optionBytes, which), 'host'),
    /** Re-install the stored profile row (Continue path; fail closed). */
    applyStoredOptions: (store = null) => applyStoredOptionsToAudio(storageOf(store)),
    /** Persist the live option row + live ending bank to the profile slot
     *  (the native `OptionDataSave @0xbe70c` + `FS_SaveOptionData @0x8e398`
     *  commit: mirrors -> FS -> record). The run checkpoint is untouched —
     *  natively options ride the option file, never the slot save. */
    saveOptionsProfile: (store = null) => {
      const st = storageOf(store);
      if (!st) return false;
      // The option file (`o_c`, `FS_SaveOptionData @0x8e398`) is separate from the Common file: an option
      // write keeps the stored collection exactly as it is (the stored endings ride back unchanged).
      let endings = new Array(11).fill(0);
      try { endings = loadRoP4Profile(st).endings; } catch { /* fresh device: the all-zero bank */ }
      return saveRoP4Profile(st, { endings, options: [...optionBytes] });
    },
    dispose() {
      evtSprDefs.clear();
      evtSprDocs.clear();
      evtSprImages.clear();
      objectDefs.clear();
      objectContainers.clear();
      objectImageCache.clear();
      cursorImageCache.clear();
      showTitleResCache = null;
      coverResCache = null;
      cursorRes = null;
      cursorResBusy = null;
      pixelCache = { sceneId: null, group: null, pixels: null };
      cgCache = { group: null, pixels: null };
      releaseDrawable(parRoom?.raster);
      parRoom = { sceneId: null, loads: -1, po: null, calls: [], raster: null, mapFile: 0, nextAt: null, periodMs: null };
    },
  };
}
