// @ts-check
/** GAME-PACK 4 (RoP4) scene boot: connect the committed pack-4 modules to a
 * canvas.
 *
 * Shape follows `src/game/rop3/boot.js` (fetch the pack's boot JSON set,
 * build the pack VM session, enter the first scene, drain the opening, paint
 * through the pack renderer, route input through the pack input layer) with
 * RoP4's own geometry and wait contracts — nothing is ported across packs:
 * - landscape 400x240 from the registry (`ROP4_PACK.logical`), never RoP3's
 *   portrait 240x400 (`src/resources/maps.js` / Renderer `LOGICAL_*`).
 * - waits keyed by opcode latch (`+0xc8`, TickMovie 0x86ac8) with the busy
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
 *   when wider; Scene::InitVar 0xa7a04) over a black clear — see `paintSceneFrame`:
 *   `Map::DrawMap 0xa9dfc` paints DrawBgi-fill, then the bg photo via
 *   `Map::DrawMapImg 0xa92f0`, then objects via `DrawObjects 0xbc4bc`;
 *   the bg handle bound by `Scene::LoadScene` (`str r0,[r8,#0xc]
 *   0xab560`) is blitted native-size (`ldr r7,[r0,#0xc] 0xa940c` into
 *   `GrpMgr::DrawEffectClip 0x9e63c`, 100/100 scale) with no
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

import { BoundedAssetCache, PACK_MEMORY_BUDGETS } from '../../../platform/adapters/resource-scope.js';
import { ROP4_COUNTER_OK } from '../domain/common-record.js';
import { ROP4_PACK } from '../../../game/packs/rop4-pack.js';
import { currentSiteBase } from '../../../resources/assets.js';
import { buildRoP4RoomDrawList } from '../presentation/render/scene.js';
import { parseRoP4Markup } from '../presentation/render/markup.js';
import {
  layoutRoP4Dialogue, layoutRoP4Select, layoutRoP4CaptionLines,
  ROP4_DIALOGUE_BODY_PITCH, ROP4_DIALOGUE_BG_INSET, ROP4_DIALOGUE_MODE2_PITCH,
  ROP4_DIALOGUE_MODE2_MAXLINES, rop4DialogueTextY,
} from '../presentation/render/dialogue.js';
import { tapAction4 } from '../application/input.js';
import { resolveEvtIdx, cursorTapAction4, worldTapConfirm4, worldTapResult4 } from '../domain/events.js';
import { procCursorFrame4 } from '../domain/cursor.js';
import { doorsOf, zonesOf, colAniOf, parOf } from '../domain/map-file.js';
import { eventObjectPos4 } from '../domain/objects.js';
import { buildObjectTables4, objectBit4 } from '../domain/object-state.js';
import { evalScene0Entry } from '../application/title-flow.js';
import { decodeCP949 } from '../domain/data/text-banks.js';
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
} from '../presentation/render/ending-screen.js';
import {
  loadSceneImageGroup,
  loadBankImageGroup,
  loadCgImageGroup,
  loadScenePixels,
  resolveCallPixels,
  expandStagedChild,
  sceneBgPixelAsset,
  eventSpritePixelAssetUrl,
} from '../presentation/render/images.js';
import {
  countRop4PaintedPixels,
  displayHalves,
  readRoP4DisplayLive,
} from '../presentation/render/layout-helpers.js';
import {
  paintRoom4, ROP4_ROOM_LCD, coverResource4, roomSpriteRes4, paintOutOfFrame4, ROP4_COVER_SPRITE,
} from '../presentation/render/room-painter.js';
import { drawObjects4, makeObjectEnv4 } from '../presentation/render/object-runtime.js';
import { Fb565, prepareImage } from '../presentation/render/ui565.js';
import { showTitleCardOps, paintShowTitleCard565, ROP4_SHOWTITLE_CONTAINER } from '../presentation/render/show-title.js';
import { spriteResource, spMaxFrame as spMaxFrameC } from '../presentation/render/ui-sprite.js';
import { initCameraVar4 } from '../domain/camera.js';
import { evtPToneOps4, evtMosaicOps4 } from '../domain/event-effects.js';
import { drawCursor4, drawEffect4 } from '../domain/cursor-frame.js';
import { loadCursorSprites4, makeCursorDrawEnv4 } from '../presentation/render/cursor-draw.js';
import { CUR4, cs8 as curS8, cs16 as curS16 } from '../domain/cursor-move.js';
import { runEvtFxOps4 } from '../presentation/render/room-fx.js';
import { fillRectColor4 } from '../presentation/render/prim565.js';
import {
  blitRgbaKeyedTo565, paintRop4DialogueStep565, paintRop4Plate565,
  paintRop4NativeMetricsLines565, paintRop4DebugGeometry565,
} from '../presentation/render/index.js';
import { rop4WideBox } from '../presentation/render/wide-anchor.js';
import { createRoP4CameraFx, getObjSwitch4 } from '../domain/state.js';
import { createParObjects4, drawParObjects4 } from '../domain/room-particles.js';
import { loadParAssets4 } from '../presentation/assets/particle-assets.js';
import { createParRaster4 } from '../presentation/render/particle-painter.js';
import {
  getNativeMxFont, paintNativeMetricsLines, ROP4_NATIVE_FONT_STATUS,
} from '../presentation/render/native-font.js';
import { createCp949Encoder } from '../presentation/render/mx-text.js';
import { dialogueSteps, stepLines, ROP4_LCD as ROP4_DIALOGUE_LCD } from '../presentation/render/dialogue-painter.js';
import { loadRoP4SpriteDef as loadSpriteDefDoc, loadRoP4SpriteDef } from '../presentation/render/sprite-def.js';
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
} from '../presentation/render/effect-sprites.js';
import {
  loadBootJsonSet, initAudioHost, initOptionRow, makeBootSession, bindCanvas2d, bindRenderer,
} from './boot-init.js';
import { initStorageSeams } from './boot-save.js';
import { buildBootFacade } from './boot-facade.js';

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
/** @param {any} assetId @returns {any} */
export function rop4MapIdOfSystemAsset(assetId) {
  if (!Number.isInteger(assetId) || assetId < 344 || assetId > 482) {
    throw new RangeError(`rop4 boot: system asset ${String(assetId)} outside band C 344..482`);
  }
  return assetId - ROP4_SYSTEM_VALUE_BASE;
}

/** Map-file key for a staged `maps.json` entry (`df<id>_0` A-band name). */
/** @param {any} entry @returns {any} */
function mapFileIdOfEntry(entry) {
  const m = /^df(\d+)_0$/.exec(entry?.name ?? '');
  if (!m) throw new Error(`rop4 boot: staged map entry has non-A-band name ${String(entry?.name)}`);
  return Number(m[1]);
}

/** @param {any} hex @returns {any} */
function hexToBytes(hex) {
  if (typeof hex !== 'string' || hex.length % 2 !== 0) {
    throw new TypeError('rop4 boot: chunk hex must be an even-length string');
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/** Strip the single NUL terminator the wire lengths include (scenario note). */
/** @param {any} body @param {any} what @returns {any} */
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
/** @param {any} asset @returns {any} */
export function rop4UnstagedBgError(asset) {
  return new Error(
    `rop4 boot: bg-pixels-unstaged (no staged pixel file for ${asset}; `
    + 'the staging job\'s gap, not a VM defect)',
  );
}

/** Default bg resolver: fail closed with the named staging gap. */
/** @param {any} asset @returns {any} */
export function rop4UnstagedBg(asset) {
  throw rop4UnstagedBgError(asset);
}

/** The waits TickMovie holds on the FRAME CLOCK (no player input resolves them): `yield` / `delay` (the
 *  one-frame and counted yields), `camera` (Camera::IsEffOn 0x87194), `tone` (op97 busy 0x86f10), `screen`
 *  (op95 mosaic gate 0x86e4c), `cutin` (op64 timer), `cursor` (IsCursorMoving 0x87120, ops 11 / 12) and
 *  `showTitle` (op81's card: TickMovie 0x86fb4 holds until the 19th DrawShowTitle frees it, vm-rop4 drawShowTitle4). */
/** @param {any} wait @returns {any} */
export function isTimedWait4(wait) {
  return wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'screen' || wait === 'cutin' || wait === 'camera' || wait === 'cursor'
    || wait === 'showTitle';
}

const PAR_OPTION_INDEX = 5; // options byte 5 = `_cVar[0x17]` (the "particle" check, DrawObject @0xbbb98)
const COLANI_OPTION_INDEX = 6; // options byte 6 = `_cVar[0x18]` (the "map animation" check, DrawObject @0xbbc44)

/** @param {any} _ @returns {any} */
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
  return /** @param {any} fb @param {any} op @returns {any} */ (fb, op) => {
    const rt = session.objects4;
    if (rt) {
      const env = makeObjectEnv4(/** @type {any} */ ({
        fb: new Fb565(fb.w, fb.h, fb.px),
        defOf: /** @param {any} kind @param {any} imgIdx @returns {any} */ (kind, imgIdx) => objectDefs.get((kind === 1 ? 938 : 1361) + imgIdx) ?? null,
        docOf: /** @param {any} name @returns {any} */ (name) => pixels.get(name) ?? objectContainers.get(name) ?? null,
        cvar, imageCache: objectImageCache, gray,
      }));
      onDrawn(drawObjects4(rt, roomFx, {
        offX: op[1], offY: op[2], right: op[3], bottom: op[4], kindArg: op[5], alpha: op[6],
      }, env));
      for (const m of (/** @type {any} */ (env)).stats.missing) spritesSkipped.push({ family: 'object', why: `unstaged ${m}` });
    }
    paintParLayer(fb, op);
  };
}

/** @param {any} out @param {any} win @param {any} driven @param {any} getOverlayCopy @returns {any} */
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

/** @param {any} effects @param {any} fxMark @param {any} captionOf @returns {any} */
function extractEndingWindow(effects, fxMark, captionOf) {
  const fresh = effects.slice(fxMark);
  const endings = fresh.filter(/** @param {any} e @returns {any} */ (e) => e?.type === 'ending');
  if (endings.length === 0) return null;
  const first = endings[0];
  const at = fresh.indexOf(first);
  const before = fresh.slice(0, at);
  const gameoverInChunk = before.some(/** @param {any} e @returns {any} */ (e) => e?.type === 'gameover' || e?.type === 'gameoverResolve');
  const creditsPlayed = before.some(/** @param {any} e @returns {any} */ (e) => e?.type === 'credits' || e?.type === 'creditsFree');
  const trailingTexts = [];
  for (const e of fresh.slice(at + 1)) {
    if (e?.type === 'dialogue' && typeof e?.hex === 'string') {
      const caption = captionOf(e.hex);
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

/**
 * [P4-G01] Decode one op75 icon entry. The native form is the 5-byte
 * `[child, xLo, xHi, yLo, yHi]` (two signed-16 decodes); the legacy
 * synthetic 3-element `[child, x, y]` harness form and an already-decoded
 * VM bank entry `{child, x, y}` are accepted for graceful degradation.
 * Returns `{ child, px, py }` or null when undecodable.
 */
/** @param {any} entry @returns {any} */
function decodeIcon75Entry(entry) {
  if (entry && !Array.isArray(entry.operands)
    && Number.isInteger(entry.child) && Number.isInteger(entry.x) && Number.isInteger(entry.y)) {
    return { child: entry.child, px: entry.x, py: entry.y };
  }
  const ops = Array.isArray(entry?.operands) ? entry.operands : [];
  if (!Number.isInteger(ops[0])) return null;
  if (ops.length >= 5 && ops.slice(1, 5).every(Number.isInteger)) {
    return {
      child: ops[0],
      px: ((ops[1] | (ops[2] << 8)) << 16) >> 16,
      py: ((ops[3] | (ops[4] << 8)) << 16) >> 16,
    };
  }
  if (ops.length === 3 && Number.isInteger(ops[1]) && Number.isInteger(ops[2])) {
    return { child: ops[0], px: ops[1], py: ops[2] };
  }
  return null;
}

/**
 * [P4-G01] The ACTIVE op75 icons for the currently parked dialogue: the
 * (at most three) `iconImage` effects queued since the PREVIOUS dialogue
 * effect of this scene, painted only while the parked op is 78
 * (`waitOp === 78`). A page turn / dismissal (new dialogue effect, or a
 * non-78 parked op, or no dialogue park at all) retires the previous
 * box's icons — the append-only effect queue is never rescanned from the
 * top, so icons cannot linger across dialogues. Falls back to the VM's
 * live 3-slot bank (`session.icons75`) when a harness queued only there.
 */
/** @param {any} session @param {any} sceneId @returns {any} */
function activeIcons75(session, sceneId) {
  if (!session || session.wait !== 'dialogue') return [];
  const effects = Array.isArray(session.effects) ? session.effects : [];
  const dlgIdx = /** @type {any} */ ([]);
  effects.forEach(/** @param {any} e @param {any} i @returns {any} */ (e, i) => {
    if (e?.type === 'dialogue' && e?.mapId === sceneId && e?.via !== 'skip') dlgIdx.push(i);
  });
  const last = dlgIdx.length > 0 ? dlgIdx[dlgIdx.length - 1] : -1;
  if (last >= 0 && effects[last].opcode !== 78) return [];
  const since = dlgIdx.length > 1 ? dlgIdx[dlgIdx.length - 2] : -1;
  const queued = /** @type {any} */ ([]);
  effects.forEach(/** @param {any} e @param {any} i @returns {any} */ (e, i) => {
    const inWindow = last >= 0 ? (i > since && i < last) : true;
    if (inWindow && e?.type === 'iconImage' && e?.mapId === sceneId) queued.push(e);
  });
  const entries = queued.length > 0
    ? queued
    : (Array.isArray(session.icons75) ? session.icons75.filter(/** @param {any} e @returns {any} */ (e) => e?.mapId === undefined || e?.mapId === sceneId) : []);
  return entries.slice(0, 3).map(/** @param {any} entry @returns {any} */ (entry) => ({ entry, decoded: decodeIcon75Entry(entry) }));
}

/** @param {any} ctx @returns {any} */
function clearBootCanvas(ctx) {
  if (ctx.renderer?.fb) {
    try {
      ctx.renderer.fb.words.fill(0);
      return true;
    } catch { return false; }
  }
  const { ctx2d, logical } = ctx;
  if (!ctx2d) return false;
  try {
    ctx2d.globalAlpha = 1;
    ctx2d.fillStyle = '#000';
    ctx2d.fillRect(0, 0, logical.width, logical.height);
    return true;
  } catch { return false; }
}

/** @param {any} ctx @param {any} id @returns {any} */
function sceneRecordOf(ctx, id) {
  const record = ctx.scenario.byScene.get(id);
  if (!record) throw new Error(`rop4 boot: unknown scene ${id}`);
  return record;
}

/** @param {any} ctx @param {any} id @returns {any} */
function roomRecordOf(ctx, id) {
  if (Number.isInteger(id) && id >= 0 && id <= 171) return sceneRecordOf(ctx, id);
  if (Number.isInteger(id) && id >= ROP4_SYSTEM_VALUE_BASE && id < ROP4_BANK_COUNT) {
    const asset = id + ROP4_SYSTEM_VALUE_BASE;
    const record = ctx.scenario.bySystem.get(asset);
    if (!record) throw new Error(`rop4 boot: VM entered unknown bank ${id}`);
    return record;
  }
  throw new Error(`rop4 boot: VM entered unknown bank ${id}`);
}

/** @param {any} ctx @param {any} sceneRecord @returns {any} */
function decodedMapOf(ctx, sceneRecord) {
  const map = ctx.mapsByFile.get(sceneRecord.header.mapFile);
  if (!map) throw new Error(`rop4 boot: staged map file ${sceneRecord.header.mapFile} absent`);
  return map;
}

/** @param {any} ctx @param {any} sceneId @returns {any} */
function enterScene(ctx, sceneId) {
  const session = ctx.session;
  if (session.wait !== null || (session.funcQueue ?? []).length > 0) {
    throw new Error(`rop4 boot: enterScene requires an idle VM (wait=${session.wait})`);
  }
  const record = sceneRecordOf(ctx, sceneId);
  session.loadMap(sceneId);
  ctx.currentSceneId = sceneId;
  ctx.audioHost.setSceneDefaultBgm(record.header.bgm);
  return sceneId;
}

/** @param {any} ctx @returns {any} */
function syncSceneFromVm(ctx) {
  const session = ctx.session;
  const id = session.mapId;
  if (!Number.isInteger(id) || id === ctx.currentSceneId) return ctx.currentSceneId;
  if (id >= 0 && id <= 171) {
    const record = sceneRecordOf(ctx, id);
    ctx.currentSceneId = id;
    ctx.audioHost.setSceneDefaultBgm(record.header.bgm);
    return ctx.currentSceneId;
  }
  if (id >= ROP4_SYSTEM_VALUE_BASE && id < ROP4_BANK_COUNT) {
    ctx.currentSceneId = id;
    return ctx.currentSceneId;
  }
  throw new Error(`rop4 boot: VM entered unknown bank ${id}`);
}

/** @param {any} ctx @param {any} hex @returns {any} */
function dialogueMetaFor(ctx, hex) {
  const effects = ctx.session.effects;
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

/** @param {any} ctx @param {any} hex @param {any} what @returns {any} */
function nativeDialogueLayout(ctx, hex, what) {
  const bytes = stripNul(hexToBytes(hex), what);
  const { op, mode } = dialogueMetaFor(ctx, hex);
  const { steps, st } = dialogueSteps(bytes, { op, mode, map: ctx.lastMapSize });
  const pages = steps.map((step) => {
    const texts = stepLines(bytes, step, { st });
    const lines = texts.map((text, k) => {
      const runs = [{ text, color: 0xffffff }];
      if (k === 0) (/** @type {any} */ (runs)).nativeStep = step;
      return { text, runs };
    });
    if (lines.length === 0) { const runs = [{ text: '', color: 0xffffff }]; (/** @type {any} */ (runs)).nativeStep = step; lines.push({ text: '', runs }); }
    return { lines, step };
  });
  return { pages, stats: { pageCount: pages.length, native: true, wrap: st.wrap, maxLines: st.maxLines, mode, op } };
}

/** @param {any} ctx @param {any} hex @param {any} what @param {any} widthPx @returns {any} */
function layoutDialogueHex(ctx, hex, what = 'chunk', widthPx = null) {
  const nativeFont = getNativeMxFont();
  if (nativeFont) return nativeDialogueLayout(ctx, hex, what);
  const opts = (widthPx === null || widthPx === undefined) ? null : { widthPx };
  const laid = layoutRoP4Dialogue(/** @type {any} */ (parseRoP4Markup(stripNul(hexToBytes(hex), what), what)), what, /** @type {any} */ (opts));
  return laid;
}

/** @param {any} hex @returns {any} */
function captionForHex(hex) {
  try {
    return decodeCP949(stripNul(hexToBytes(hex), 'caption'), 'caption');
  } catch { return null; }
}

/** @param {any} group @param {any} what @returns {any} */
function layoutSelectGroup(group, what = 'select') {
  return layoutRoP4Select(group, what);
}

/** @param {any} ctx @returns {any} */
function buildVmMaps(ctx) {
  const fetchJson = ctx.fetchJson;
  ctx.fetchJsonImages = /** @param {any} url @returns {any} */ (url) => fetchJson(String(url).replace(/^\/assets4\//, ''));
  const mapsByFile = new Map();
  for (const entry of ctx.mapsJson?.maps ?? []) {
    const id = mapFileIdOfEntry(entry);
    if (mapsByFile.has(id)) throw new Error(`rop4 boot: duplicate staged map file ${id}`);
    mapsByFile.set(id, entry.map);
  }
  if (mapsByFile.size !== 172) {
    throw new Error(`rop4 boot: staged maps cover ${mapsByFile.size} files, want 172`);
  }
  ctx.mapsByFile = mapsByFile;
  const vmMaps = [];
  for (const record of ctx.scenario.byScene.values()) {
    vmMaps.push({
      id: record.id, imageId: 0, entry: record.header?.entry,
      mapFile: record.header?.mapFile, bg: record.header?.bg,
      objects: buildObjectTables4(mapsByFile.get(record.header.mapFile)),
      doors: [], functions: record.functions, conditions: record.conditions, strings: record.strings,
    });
  }
  for (const bank of ctx.scenario.bySystem.values()) {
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
  ctx.vmMaps = vmMaps;
  ctx.session = makeBootSession(vmMaps, ctx.vibrate, () => ctx.optionBytes, ctx.patchPolicy);
}

/** @param {any} ctx @returns {any} */
function endingRows(ctx) {
  const rows = ctx.contentJson?.endings;
  return Array.isArray(rows) && rows.length === 40 ? rows : null;
}

/** @param {any} ctx @param {any} _ @returns {any} */
function driveEndingScreen(ctx, { endingId, gameoverInChunk, creditsInChunk = false, trailingTexts }) {
  const rows = endingRows(ctx);
  if (rows === null) return { presented: false, reason: 'content-missing' };
  const screen = new RoP4EndingScreen(/** @type {any} */ ({ endings: rows }));
  if (ctx.endingDisplay === null || ctx.endingDisplayFor !== endingId) {
    ctx.endingDisplay = createUnlockState();
    ctx.endingDisplayFor = endingId;
  }
  screen.start(/** @type {any} */ ({
    endingId,
    gameoverInChunk,
    creditsInChunk: creditsInChunk === true && endingId === ROP4_CREDITS_PAIRED_ID,
    trailingTexts,
  }));
  if (screen.needsGameoverHold()) screen.releaseGameover();
  if (screen.phase === 'credits') screen.runCredits();
  const unlocked = screen.unlock(ctx.endingDisplay);
  const texts = screen.completeText();
  const prompt = screen.quicksave();
  ctx.endingScreen = screen;
  return { presented: true, screen, unlocked, texts, prompt };
}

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

/** @param {any} ctx @param {any} out @param {any} fxMark @returns {any} */
function presentEndingIfReached(ctx, out, fxMark) {
  const win = extractEndingWindow(ctx.session.effects, fxMark, captionForHex);
  if (win) {
    const driven = driveEndingScreen(ctx, {
      endingId: win.first.endingId, gameoverInChunk: win.gameoverInChunk,
      creditsInChunk: win.creditsInChunk, trailingTexts: win.trailingTexts,
    });
    return buildPresentedEndingOut(out, win, driven, () => ctx.endingScreen.overlayCopy());
  }
  if (out.wall == null && (out.parked === 'gameover' || ctx.session.wait === 'gameover')) {
    return { ...out, endingHold: gameoverOverlayBinding() };
  }
  return out;
}

/** @param {any} ctx @returns {Promise<any>} */
async function showTitleResForBoot(ctx) {
  if (ctx.showTitleResCache) return ctx.showTitleResCache;
  const { fetchJsonImages } = ctx;
  const [{ def }, doc] = await Promise.all([
    loadRoP4SpriteDef(fetchJsonImages, 'df1536_0'),
    fetchJsonImages(`images/${ROP4_SHOWTITLE_CONTAINER}.json`),
  ]);
  const children = Array.isArray(doc?.children) ? doc.children : null;
  if (children === null) throw new Error(`rop4 showtitle: ${ROP4_SHOWTITLE_CONTAINER} is not staged`);
  const prepared = new Map();
  const imageOf = /** @param {any} sub @returns {any} */ (sub) => {
    if (!prepared.has(sub)) {
      if (!children[sub]) throw new RangeError(`rop4 showtitle: ${ROP4_SHOWTITLE_CONTAINER} has no child ${sub}`);
      prepared.set(sub, prepareImage(children[sub]));
    }
    return prepared.get(sub);
  };
  ctx.showTitleResCache = { def, children, imageOf };
  return ctx.showTitleResCache;
}

/** @param {any} ctx @returns {Promise<any>} */
async function coverResForBoot(ctx) {
  if (ctx.coverResCache) return ctx.coverResCache;
  const { fetchJsonImages } = ctx;
  const { def } = await loadRoP4SpriteDef(fetchJsonImages, `df${ROP4_COVER_SPRITE.def}_0`);
  const name = spriteResource(def, ROP4_COVER_SPRITE.img).containers[0];
  ctx.coverResCache = coverResource4(def, await fetchJsonImages(`images/${name}.json`));
  return ctx.coverResCache;
}

/** @param {any} ctx @param {any} entry @returns {any} */
function showTitleNameBytes(ctx, entry) {
  const row = ctx.contentJson?.rooms?.[entry];
  if (!row || row.id !== entry || typeof row.name !== 'string') throw new Error(`rop4 showtitle: content.json has no room row ${entry}`);
  const font = getNativeMxFont();
  if (!font) throw new Error('rop4 showtitle: the native MX font is not installed');
  if (ctx.showTitleEncode === null) ctx.showTitleEncode = createCp949Encoder(font);
  return ctx.showTitleEncode(row.name);
}

/** @param {any} doc @returns {any} */
function rop4DocBytes(doc) {
  if (!doc || !Array.isArray(doc.children)) return 0;
  let total = 0;
  for (let i = 0; i < doc.children.length; i += 1) {
    const c = doc.children[i];
    if (c && typeof c.w === 'number' && typeof c.h === 'number') total += c.w * c.h * 4;
  }
  return total;
}

/** @param {any} img @returns {any} */
function rop4PreparedBytes(img) {
  if (!img) return 0;
  if (img.rgb565?.byteLength) return img.rgb565.byteLength + (img.alpha?.byteLength ?? 0);
  if (img.rgba?.byteLength) return img.rgba.byteLength;
  if (typeof img.w === 'number' && typeof img.h === 'number') return img.w * img.h * 4;
  return 0;
}

/** @param {any} ctx @param {any} t0 @returns {Promise<any>} */
async function evtSprLoad(ctx, t0) {
  const { fetchJsonImages, evtSprDefs, evtSprDocs } = ctx;
  if (!evtSprDefs.has(t0)) {
    let def = null;
    for (const rest of [false, true]) {
      try { def = (await loadSpriteDefDoc(fetchJsonImages, `df${ROP4_EVTSPR_DEF_BASE + t0}_0`, { rest })).def; break; } catch { /* expected: the other bank */ }
    }
    if (!def) throw new Error(`rop4 event sprite: df${ROP4_EVTSPR_DEF_BASE + t0}_0 is not staged`);
    evtSprDefs.set(t0, def);
  }
  const names = spriteResource(evtSprDefs.get(t0), ROP4_EVTSPR_IMG_BASE + t0).containers;
  const missing = names.filter(/** @param {any} name @returns {any} */ (name) => !evtSprDocs.has(name));
  await Promise.all(missing.map(/** @param {any} name @returns {Promise<any>} */ async (name) => {
    const doc = await fetchJsonImages(eventSpritePixelAssetUrl(name));
    if (!Array.isArray(doc?.children)) throw new Error(`rop4 event sprite: ${name} is not staged`);
    evtSprDocs.set(name, doc);
  }));
  return names;
}

/** @param {any} ctx @returns {Promise<any>} */
async function evtSprPrepare(ctx) {
  const names = new Set();
  const loadedSlots = (ctx.session.evtSpr4?.slots ?? []).filter(/** @param {any} slot @returns {any} */ (slot) => slot.loaded);
  const sprites = new Set(loadedSlots.map(/** @param {any} slot @returns {any} */ (slot) => slot.sprite));
  const lists = await Promise.all(Array.from(sprites, (sprite) => evtSprLoad(ctx, sprite).catch(() => [])));
  for (const list of lists) for (const n of list) names.add(n);
  return [...names];
}

/** @param {any} ctx @param {any} t0 @returns {any} */
function evtSprResOf(ctx, t0) {
  const { evtSprDefs, evtSprDocs } = ctx;
  const def = evtSprDefs.get(t0);
  if (!def) return null;
  const names = spriteResource(def, ROP4_EVTSPR_IMG_BASE + t0).containers;
  if (!names.every(/** @param {any} n @returns {any} */ (n) => evtSprDocs.has(n))) return null;
  return {
    def,
    gbm: /** @param {any} child @param {any} sub @returns {any} */ (child, sub) => {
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

/** @param {any} ctx @param {any} rec @param {any} child @returns {any} */
function evtSprImageOf(ctx, rec, child) {
  const { evtSprImages, evtSprDocs } = ctx;
  const k = `${rec}:${child}`;
  if (!evtSprImages.has(k)) {
    const c = evtSprDocs.get(rec)?.children?.[child];
    if (!c) throw new RangeError(`rop4 event sprite: ${rec} child ${child} is not loaded`);
    evtSprImages.set(k, prepareImage(c));
  }
  return evtSprImages.get(k);
}

/** @param {any} ctx @param {any} fx @returns {any} */
function evtSprUnitAt(ctx, fx) {
  const draws = ctx.session.evtSprDraw4 ?? null;
  if (!draws || draws.length === 0 || !fx || !(fx.viewW > 0)) return null;
  return evtSprUnitOps({ draws, fx, resOf: (/** @type {any} */ t0) => evtSprResOf(ctx, t0), lcd: ROP4_ROOM_LCD });
}

/** @param {any} ctx @returns {any} */
function evtSprUnit(ctx) {
  return evtSprUnitAt(ctx, ctx.session.game?.cameraFx4 ?? null);
}

/** @param {any} ctx @returns {Promise<any>} */
async function cgPixelsForBoot(ctx) {
  if (ctx.cgCache.pixels) return ctx.cgCache;
  const { fetchJsonImages } = ctx;
  const group = await loadCgImageGroup(fetchJsonImages);
  const pixels = await loadScenePixels(fetchJsonImages, group);
  ctx.cgCache = { group, pixels };
  return ctx.cgCache;
}

/** @param {any} ctx @returns {Promise<any>} */
async function pixelsForCurrent(ctx) {
  const { fetchJsonImages } = ctx;
  if (ctx.pixelCache.sceneId === ctx.currentSceneId && ctx.pixelCache.pixels) {
    await cgPixelsForBoot(ctx);
    return ctx.pixelCache;
  }
  const sceneId = ctx.currentSceneId;
  const [sceneLoaded] = await Promise.all([
    (async () => {
      const group = (Number.isInteger(sceneId) && sceneId >= ROP4_SYSTEM_VALUE_BASE)
        ? await loadBankImageGroup(fetchJsonImages, sceneId + ROP4_SYSTEM_VALUE_BASE)
        : await loadSceneImageGroup(fetchJsonImages, sceneId);
      const pixels = await loadScenePixels(fetchJsonImages, group);
      return { sceneId, group, pixels };
    })(),
    cgPixelsForBoot(ctx),
  ]);
  ctx.pixelCache = sceneLoaded;
  return ctx.pixelCache;
}

/** @param {any} ctx @param {any} pixels @returns {Promise<any>} */
async function loadObjectSprites(ctx, pixels) {
  const { session, objectDefs, objectContainers, fetchJsonImages } = ctx;
  const tables = session.mapsById?.get?.(session.mapId)?.objects;
  if (!tables) return;
  const want = /** @type {any} */ ([]);
  tables.colAni.forEach(/** @param {any} r @returns {any} */ (r) => want.push([938 + r.imgIdx, 614 + r.imgIdx]));
  tables.ncolAni.forEach(/** @param {any} r @returns {any} */ (r) => want.push([1361 + r.imgIdx, 1262 + r.imgIdx]));
  const missingDefIds = [...new Set(want.map(/** @param {any} _ @returns {any} */ ([defId]) => defId).filter(/** @param {any} id @returns {any} */ (id) => !objectDefs.has(id)))];
  await Promise.all(missingDefIds.map(async (defId) => {
    let def = null;
    for (const rest of [true, false]) {
      try { def = (await loadSpriteDefDoc(fetchJsonImages, `df${defId}_0`, { rest })).def; break; } catch { /* expected: try the other bank */ }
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

/** @param {any} ctx @returns {Promise<any>} */
async function ensureCursorRes(ctx) {
  const { fetchJsonImages } = ctx;
  if (ctx.cursorRes) return ctx.cursorRes;
  if (!ctx.cursorResBusy) {
    ctx.cursorResBusy = loadCursorSprites4({
      loadDef: /** @param {any} id @returns {Promise<any>} */ async (id) => {
        for (const rest of [false, true]) {
          try { return (await loadSpriteDefDoc(fetchJsonImages, `df${id}_0`, { rest })).def; } catch { /* expected: try the other bank */ }
        }
        throw new Error(`rop4 cursor: sprite definition df${id}_0 is not staged`);
      },
      loadDoc: /** @param {any} name @returns {any} */ (name) => fetchJsonImages(`images/${name}.json`),
    }).then((r) => { ctx.cursorRes = r; return r; }).catch(() => { ctx.cursorResBusy = null; return null; });
  }
  return ctx.cursorResBusy;
}

/** @param {any} blk @returns {any} */
function cursorLive(blk) {
  if (!blk) return false;
  return ((blk[CUR4.type] | (blk[CUR4.mot] << 8)) === 0x102 && blk[CUR4.draw] !== 0) || curS8(blk, 0xfc) >= 0;
}

/** @param {any} ctx @returns {any} */
function parRoomCurrent(ctx) {
  return ctx.parRoom.sceneId === ctx.currentSceneId && ctx.parRoom.loads === (ctx.session.mapLoads4 | 0);
}

/** @param {any} ctx @param {any} mapFile @param {any} pixels @param {any} mapFileId @returns {Promise<any>} */
async function ensureParRoom(ctx, mapFile, pixels, mapFileId) {
  if (parRoomCurrent(ctx)) return;
  ctx.parRoom = { sceneId: ctx.currentSceneId, loads: ctx.session.mapLoads4 | 0, po: null, calls: [], raster: null, mapFile: mapFileId, nextAt: null, periodMs: null };
  const placements = parOf(mapFile);
  if (placements.length === 0) return;
  let assets;
  try {
    assets = await loadParAssets4(ctx.fetchJsonImages, placements.map(/** @param {any} pl @returns {any} */ (pl) => pl.imgIdx));
  } catch { return; }
  const room = ctx.parRoom;
  room.po = createParObjects4(placements, (id) => assets.tables.get(id) ?? null,
    /** @param {any} item @param {any} x @param {any} y @param {any} a255 @returns {any} */ (item, x, y, a255) => room.calls.push({ id: item.id, ctr: item.ctr, x, y, a255 }));
  room.raster = createParRaster4(pixels, assets.defs);
}

/** @param {any} ctx @param {any} roomFx @param {any} op @param {any} shakeX @param {any} shakeY @returns {any} */
function parView(ctx, roomFx, op, shakeX, shakeY) {
  return {
    enabled: (ctx.optionBytes[PAR_OPTION_INDEX] | 0) !== 0,
    show: /** @param {any} idx @returns {any} */ (idx) => getObjSwitch4(ctx.session.game, 0x10c0, objectBit4(ctx.parRoom.mapFile, 5, idx)) !== 0,
    cam: { curX: roomFx.curX, curY: roomFx.curY },
    right: op[3], bottom: op[4], offX: op[1], offY: op[2], shakeX, shakeY,
  };
}

/** @param {any} ctx @param {any} nowMs @param {any} periodMs @returns {any} */
function parFramesDue(ctx, nowMs, periodMs) {
  const parRoom = ctx.parRoom;
  if (!Number.isFinite(nowMs)) return 1;
  const period = Number.isFinite(periodMs) && periodMs > 0 ? periodMs : 33;
  if (parRoom.nextAt === null) { parRoom.periodMs = period; parRoom.nextAt = nowMs + period; return 1; }
  if (parRoom.periodMs !== period) {
    parRoom.periodMs = period;
    parRoom.nextAt = nowMs + period;
    return 0;
  }
  let n = 0;
  while (nowMs >= parRoom.nextAt && n < 6) { parRoom.nextAt += period; n += 1; }
  if (nowMs >= parRoom.nextAt) parRoom.nextAt = nowMs + period;
  return n;
}

/** @param {any} ctx @returns {any} */
function parLive(ctx) {
  const room = ctx.parRoom;
  if (!parRoomCurrent(ctx) || !room.po || (ctx.optionBytes[PAR_OPTION_INDEX] | 0) === 0) return false;
  return room.po.items.some(/** @param {any} it @returns {any} */ (it) => it.particle
    && getObjSwitch4(ctx.session.game, 0x10c0, objectBit4(room.mapFile, 5, it.index)) !== 0);
}

/** @param {any} ctx @returns {any} */
function objectsLive(ctx) {
  const rt = ctx.session.objects4;
  if (!rt) return false;
  for (const [kind, recs] of [[1, rt.col], [2, rt.ncol]]) {
    for (const r of recs ?? []) {
      if (!r.show) continue;
      const def = ctx.objectDefs.get((kind === 1 ? 938 : 1361) + r.imgIdx);
      if (def === undefined) return true;
      if (def !== null && spMaxFrameC(def, r.action << 24 >> 24, r.dir << 24 >> 24) > 0) return true;
    }
  }
  return false;
}

/** @param {any} ctx @returns {any} */
function objectCheckCtx(ctx) {
  const session = ctx.session;
  const map = session.mapsById.get(session.mapId);
  if (!map?.objects || !Number.isInteger(map.mapFile)) return null;
  return {
    tables: map.objects, game: session.game, mapFile: map.mapFile, rt: session.objects4,
    defOf: /** @param {any} kind @param {any} imgIdx @returns {any} */ (kind, imgIdx) => ctx.objectDefs.get((kind === 1 ? 938 : 1361) + imgIdx) ?? null,
  };
}

/** @param {any} ctx @returns {Promise<any>} */
async function renderRoom(ctx) {
  const record = roomRecordOf(ctx, ctx.currentSceneId);
  const mapFile = decodedMapOf(ctx, record);
  const bgAsset = sceneBgPixelAsset(record.header.bg);
  let bg;
  if (ctx.resolveBg !== rop4UnstagedBg) {
    bg = await ctx.resolveBg(bgAsset);
  } else {
    const doc = await ctx.fetchJsonImages(`images/${bgAsset}.json`).catch(() => null);
    if (!doc || !Array.isArray(doc.children) || !doc.children[0]) {
      throw rop4UnstagedBgError(bgAsset);
    }
    const child = doc.children[0];
    bg = { asset: bgAsset, w: child.w, h: child.h, bpp: child.bpp };
  }
  if (Number.isInteger(bg.w) && Number.isInteger(bg.h)) ctx.lastRoomDims = { w: bg.w, h: bg.h };
  const list = buildRoP4RoomDrawList({
    scene: {
      id: ctx.currentSceneId,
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

/** @param {any} v @returns {any} */
function roomS8(v) {
  return ((v & 0xff) ^ 0x80) - 0x80;
}

/** @param {any} opts @returns {any} */
function createPaintFrame(opts) {
  const {
    caption = null, displayW = null, displayH = null,
    textMode = null, dialogueRuns = null, debugOverlay = false, frameClockMs = null, framePeriodMs = 33,
    cursor = null, evtSprLayer = 'room',
  } = opts;
  return {
    caption, displayW, displayH, textMode, dialogueRuns, debugOverlay, frameClockMs, framePeriodMs,
    cursor, evtSprLayer,
    painted: false, cleared: false, composite: null, spritesPainted: 0, spritesSkipped: [],
    dialoguePaint: null, platePaint: null, popupPaint: null, focus93: null, evtSpr: null,
    eye25: null, icons75: [], showTitlePaint: null, cameraPaint: null, coverPaint: null,
    particlesPaint: null, record: null, mapFile: null, geometry: null, list: null, bgAsset: null,
    bg: null, pixels: null, roomFx: null, roomOx: 0, roomOy: 0, roomHides: false, curBlk: null,
    showTitleCard: null, titleDraw: null, evtSprUnitNow: null, coverRes: null, coverSlot: null,
    liveView: null, halves: null,
  };
}

/** @param {any} ctx @param {any} opts @returns {Promise<any>} */
async function paintSceneFrame(ctx, opts = {}) {
  const frame = createPaintFrame(opts);
  const session = ctx.session;
  frame.record = roomRecordOf(ctx, ctx.currentSceneId);
  frame.mapFile = decodedMapOf(ctx, frame.record);
  frame.geometry = {
    doors: doorsOf(frame.mapFile).map(/** @param {any} d @returns {any} */ (d) => ({ ...d })),
    zones: zonesOf(frame.mapFile).map(/** @param {any} z @returns {any} */ (z) => ({ ...z })),
    colAni: colAniOf(frame.mapFile).map(/** @param {any} c @returns {any} */ (c) => ({ ...c })),
  };
  const rendered = await renderRoom(ctx);
  frame.list = rendered.list;
  frame.bgAsset = rendered.bgAsset;
  frame.bg = rendered.bg;
  frame.pixels = (await pixelsForCurrent(ctx)).pixels;
  frame.cleared = clearBootCanvas(ctx);
  frame.roomFx = session.game?.cameraFx4 ?? createRoP4CameraFx();
  if (!(frame.roomFx.viewW > 0)) {
    initCameraVar4(frame.roomFx, { lcdW: ROP4_ROOM_LCD.w, lcdH: ROP4_ROOM_LCD.h, imgW: frame.bg.w, imgH: frame.bg.h });
  }
  frame.roomOx = roomS8(frame.roomFx.shakeX);
  frame.roomOy = roomS8(frame.roomFx.shakeY);
  frame.roomHides = frame.roomFx.covered !== 0 || frame.roomFx.fadeDark !== 0;
  await loadObjectSprites(ctx, frame.pixels);
  await ensureParRoom(ctx, frame.mapFile, frame.pixels, frame.record.header.mapFile);
  frame.curBlk = frame.cursor?.blk ?? null;
  if (frame.curBlk) await ensureCursorRes(ctx);
  await prepareShowTitleCard(ctx, frame);
  await prepareEvtSprUnit(ctx, frame);
  await prepareCoverSlot(ctx, frame);
  await paintRoomComposite(ctx, frame);
  return buildPaintReport(ctx, frame);
}

/** @param {any} ctx @param {any} frame @returns {Promise<any>} */
async function prepareShowTitleCard(ctx, frame) {
  const session = ctx.session;
  const titleDraw = session.showTitleDraw4 ?? null;
  frame.titleDraw = titleDraw;
  if (titleDraw !== null) {
    try {
      const res = await showTitleResForBoot(ctx);
      const name = titleDraw.text ? showTitleNameBytes(ctx, titleDraw.entry) : null;
      const ops = showTitleCardOps({
        def: res.def, children: res.children, action: titleDraw.action, frame: titleDraw.frame,
        view: { x: frame.roomFx.viewX, y: frame.roomFx.viewY, h: frame.roomFx.viewH }, name,
      });
      frame.showTitleCard = { ops, imageOf: res.imageOf };
      frame.showTitlePaint = {
        draw: '@0x8290c', def: 'df1536_0', asset: ROP4_SHOWTITLE_CONTAINER, action: titleDraw.action, frame: titleDraw.frame,
        motion: titleDraw.motion, entry: titleDraw.entry, text: name !== null, ops, painted: false,
      };
    } catch (error) {
      frame.showTitlePaint = { skipped: String((/** @type {any} */ (error))?.message ?? error).slice(0, 160) };
    }
  }
}

/** @param {any} ctx @param {any} frame @returns {Promise<any>} */
async function prepareEvtSprUnit(ctx, frame) {
  const session = ctx.session;
  let evtSprUnitNow = null;
  if ((session.evtSprDraw4?.length ?? 0) > 0) {
    await evtSprPrepare(ctx);
    evtSprUnitNow = evtSprUnitAt(ctx, frame.roomFx);
    if (evtSprUnitNow !== null) {
      frame.evtSpr = {
        ...ROP4_DRAW_EFFSPRITE, layer: frame.evtSprLayer === 'event' ? 'event' : 'room', draws: evtSprUnitNow.draws,
        ops: evtSprUnitNow.ops.length, missing: evtSprUnitNow.missing, unpainted: evtSprUnitNow.unpainted, painted: false,
      };
    }
  }
  frame.evtSprUnitNow = evtSprUnitNow;
}

/** @param {any} ctx @param {any} frame @returns {Promise<any>} */
async function prepareCoverSlot(ctx, frame) {
  let coverRes = null;
  if (frame.roomFx.coverLoaded === 1) {
    try { coverRes = await coverResForBoot(ctx); } catch (error) { frame.coverPaint = { skipped: String((/** @type {any} */ (error))?.message ?? error).slice(0, 160) }; }
  }
  frame.coverRes = coverRes;
  frame.coverSlot = roomSpriteRes4(frame.roomFx, coverRes);
}

/** @param {any} fb @param {any} src @returns {any} */
function copySurfaceWordsToFb(fb, src) {
  if (src.w === fb.w && src.h === fb.h) {
    fb.words.set(src.px);
    return;
  }
  const w = Math.min(src.w, fb.w);
  const h = Math.min(src.h, fb.h);
  for (let y = 0; y < h; y += 1) {
    fb.words.set(src.px.subarray(y * src.w, y * src.w + w), y * fb.w);
  }
}

/** @param {any} ctx @param {any} frame @param {any} roomFb @returns {any} */
function paintRoomEvtSprLayer(ctx, frame, roomFb) {
  if (frame.evtSprUnitNow === null || frame.evtSpr?.layer !== 'room') return;
  try {
    const done = paintEvtSprUnit565(roomFb, frame.evtSprUnitNow.ops, (rec, child) => evtSprImageOf(ctx, rec, child));
    frame.evtSpr = { ...frame.evtSpr, painted: true, parts: done.parts, fills: done.fills, skipped: done.skipped };
  } catch (error) {
    frame.evtSpr = { ...frame.evtSpr, painted: false, reason: String((/** @type {any} */ (error))?.message ?? error).slice(0, 160) };
  }
}

/** @param {any} frame @param {any} room @returns {any} */
function roomCameraPaint(frame, room) {
  return {
    hidesRoom: frame.roomHides,
    overlays: [
      ...(frame.roomFx.covered !== 0 ? ['covered'] : []),
      ...(frame.roomFx.fadeDark !== 0 ? ['mapDelete'] : []),
      ...room.ops.filter(/** @param {any} o @returns {any} */ (o) => o[0] === 'fillRectA' || o[0] === 'fillRectB' || o[0] === 'mask').slice(1).map(/** @param {any} o @returns {any} */ (o) => o[0]),
    ],
    shake: { x: frame.roomOx, y: frame.roomOy },
    ops: room.ops.length,
    view: { x: frame.roomFx.viewX, y: frame.roomFx.viewY, w: frame.roomFx.viewW, h: frame.roomFx.viewH, curX: frame.roomFx.curX, curY: frame.roomFx.curY },
  };
}

/** @param {any} ctx @param {any} frame @returns {any} */
function paintRoomSurface(ctx, frame) {
  const session = ctx.session;
  const bgChildren = resolveCallPixels(frame.list.calls[0], frame.pixels);
  const bgChild = bgChildren[0];
  const paintParLayer = /** @param {any} fb @param {any} op @returns {any} */ (fb, op) => {
    const pr = ctx.parRoom;
    if (!pr || !parRoomCurrent(ctx) || !pr.po || !pr.raster) return;
    const steps = parFramesDue(ctx, frame.frameClockMs, frame.framePeriodMs);
    const view = parView(ctx, frame.roomFx, op, frame.roomOx, frame.roomOy);
    let ran = 0;
    for (let k = 0; k < steps; k += 1) {
      pr.calls.length = 0;
      ran = drawParObjects4(pr.po, view);
    }
    frame.particlesPaint = { steps, ran, calls: pr.calls.map(/** @param {any} c @returns {any} */ (c) => ({ ...c })) };
    for (const c of pr.calls) {
      try {
        frame.spritesPainted += pr.raster.paint(fb, { id: c.id, ctr: c.ctr }, c.x, c.y, c.a255) ? 1 : 0;
      } catch (error) {
        frame.spritesSkipped.push({ family: 'par', index: c.id, why: String((/** @type {any} */ (error))?.message ?? error).slice(0, 120) });
      }
    }
  };
  const objectsHook = /** @param {any} fb @param {any} op @returns {any} */ (fb, op) => createBootObjectsHook({
    session, roomFx: frame.roomFx, objectDefs: ctx.objectDefs, pixels: frame.pixels, objectContainers: ctx.objectContainers,
    getOptions: () => ctx.optionBytes, objectImageCache: ctx.objectImageCache,
    spritesSkipped: frame.spritesSkipped, onDrawn: /** @param {any} n @returns {any} */ (n) => { frame.spritesPainted += n; }, paintParLayer,
  })(fb, op);
  const room = paintRoom4(/** @type {any} */ ({
    fx: frame.roomFx, bgChild, bgColor: 0, objects: objectsHook,
    drawCursor: frame.curBlk !== null && ctx.cursorRes !== null,
    cursorPos: frame.curBlk ? { x: curS16(frame.curBlk, CUR4.x), y: curS16(frame.curBlk, CUR4.y) } : undefined,
    cursor: /** @param {any} fb @returns {any} */ (fb) => drawCursor4(frame.curBlk, frame.roomFx, makeCursorDrawEnv4(ctx.cursorRes, fb, ctx.cursorImageCache)),
    coverWidth: frame.coverSlot.coverWidth, spriteMaxFrame: frame.coverSlot.spriteMaxFrame,
    spriteRes: frame.coverSlot.spriteRes, gray: Boolean(session.game?.grayScale4), patchPolicy: session.patchPolicy,
  }));
  frame.coverPaint = frame.coverSlot.receipt() ?? frame.coverPaint;
  paintRoomEvtSprLayer(ctx, frame, room.fb);
  paintOutOfFrame4(room.fb, frame.roomFx);
  copySurfaceWordsToFb(ctx.renderer.fb, room.fb);
  ctx.renderer.fb.markDirty();
  frame.composite = null;
  frame.cameraPaint = roomCameraPaint(frame, room);
}

/** @param {any} ctx @param {any} frame @returns {any} */
function readLiveDisplay(ctx, frame) {
  const { canvas, logical } = ctx;
  try {
    frame.liveView = readRoP4DisplayLive({
      displayW: Number.isInteger(frame.displayW) && frame.displayW > 0 ? frame.displayW : null,
      displayH: Number.isInteger(frame.displayH) && frame.displayH > 0 ? frame.displayH : null,
      canvasW: canvas && Number.isInteger(canvas.width) && canvas.width > 0 ? canvas.width : null,
      canvasH: canvas && Number.isInteger(canvas.height) && canvas.height > 0 ? canvas.height : null,
      fallbackW: logical.width,
      fallbackH: logical.height,
    });
    frame.halves = displayHalves(frame.liveView, 0, 0);
  } catch { frame.liveView = null; frame.halves = null; }
}

/** @param {any} ctx @param {any} frame @returns {any} */
function paintDebugGeometryOverlay(ctx, frame) {
  const dbgX = frame.roomFx.viewX - frame.roomFx.curX;
  const dbgY = frame.roomFx.viewY - frame.roomFx.curY;
  paintRop4DebugGeometry565(ctx.renderer.fb, frame.geometry, dbgX, dbgY);
}

/** @param {any} ctx @param {any} frame @returns {any} */
function finalizePaintFrame(ctx, frame) {
  frame.cameraPaint = {
    ...frame.cameraPaint,
    cells: ctx.session.game?.cameraFx4 ? {
      state: ctx.session.game.cameraFx4.state | 0,
      effOn: ctx.session.game.cameraFx4.effOn | 0,
      covered: ctx.session.game.cameraFx4.covered | 0,
    } : null,
  };
  if (frame.debugOverlay === true) paintDebugGeometryOverlay(ctx, frame);
  ctx.lastMapSize = { w: frame.bg.w, h: frame.bg.h };
  const nativeFont = getNativeMxFont();
  frame.platePaint = paintPlateOverlay(ctx, frame, nativeFont);
  frame.dialoguePaint = paintNativeDialogueOverlay(ctx, frame, nativeFont) ?? paintFallbackDialogueOverlay(ctx, frame);
  paintPostRenderPass(ctx, frame, nativeFont);
  frame.painted = true;
}

/** @param {any} ctx @param {any} frame @returns {any} */
function flushRendererPresent(ctx, frame) {
  const renderer = ctx.renderer;
  if (!renderer || renderer._presentBatchDepth !== 0 || !frame.painted) return;
  renderer._presentDirty = false;
  try { renderer.present(); } catch { /* expected: a broken host canvas must not lose the composed frame */ }
}

/** @param {any} ctx @param {any} frame @returns {Promise<any>} */
async function paintRoomComposite(ctx, frame) {
  if (!ctx.renderer) bindRenderer(ctx, null);
  const renderer = ctx.renderer;
  renderer.beginPresentBatch();
  try {
    paintRoomSurface(ctx, frame);
    readLiveDisplay(ctx, frame);
    frame.icons75 = await paintIcons75Pass(ctx, frame);
    await paintEffectSpritesPass(ctx, frame);
    finalizePaintFrame(ctx, frame);
  } catch { frame.painted = false; } finally {
    // Clear the dirty flag before releasing the batch so the release does
    // not also schedule a microtask present: the synchronous flush below
    // (or the outer batch owner's) is the one present for this frame.
    renderer._presentDirty = false;
    renderer.endPresentBatch();
  }
  flushRendererPresent(ctx, frame);
}

/** @param {any} ctx @param {any} frame @returns {any} */
function buildPaintReport(ctx, frame) {
  const { logical } = ctx;
  return {
    painted: frame.painted, cleared: frame.cleared,
    canvas: { width: logical.width, height: logical.height },
    bg: { asset: frame.bgAsset, w: frame.bg.w, h: frame.bg.h, placedAt: { x: frame.roomFx.viewX - frame.roomFx.curX, y: frame.roomFx.viewY - frame.roomFx.curY } },
    scale: 'none-native-size at the camera view origin ([p4-room] Scene::InitVar @0xa7a04 sizes the room view to min(photo, lcdW-0x28 = 360) and CENTRES a narrower photo in the 360x240 GameFrame (viewX = (360 - w) >> 1); wider photos scroll from curX = (w >> 1) - 180. Map::DrawMapImg @0xa92f0 blits via GrpMgr::DrawEffectClip @0x9e63c (the leaf centres, the bg caller cancels with anchor 9 @0xa943c), so the box lands at (viewX - curX, viewY - curY); DrawBgi @0xa97b8 fill, objects via DrawObjects @0xbc4bc, Map::DrawTape @0xa9608 black pillars; the engine leaves a bar for narrow bgs)',
    spriteFrame: 'first-child (live sprite cell UNKNOWN per scene.js)',
    key: '0xF81F via expandStagedChild (transparentIndex; black 0x0000 opaque)',
    calls: frame.list.calls.length,
    spritesPainted: frame.spritesPainted,
    spritesSkipped: frame.spritesSkipped,
    popup: frame.popupPaint,
    focus93: frame.focus93,
    evtSpr: frame.evtSpr,
    cover: frame.coverPaint,
    eye25: frame.eye25,
    camera: frame.cameraPaint,
    particles: frame.particlesPaint,
    icons75: frame.icons75,
    showTitle: frame.showTitlePaint,
    overlay: frame.debugOverlay === true
      ? 'geometry-debug (?inspect=1 gated hotspot rects, stroke-only — not room pixels)'
      : 'off (the shipped room strokes no wireframe: Map::DrawMap @0xa9dfc has no outline callers)',
    text: ROP4_NATIVE_FONT_STATUS,
    dialogue: frame.dialoguePaint,
    plate: frame.platePaint,
    geometry: frame.geometry,
  };
}

/** @param {any} ctx @param {any} frame @param {any} doc @param {any} row @returns {any} */
function paintIcon75Row(ctx, frame, doc, row) {
  const { entry, decoded } = row;
  if (!decoded) return { skipped: `op75 operands ${JSON.stringify(entry?.operands ?? entry)} are not [child,x,y]` };
  const { child: childIdx, px, py } = decoded;
  const child = (doc?.children ?? [])[childIdx] ?? null;
  if (!child) return { skipped: `df2196_0 child ${childIdx} not staged` };
  const rgba = expandStagedChild(child);
  const atX = frame.halves.d2 + px;
  const atY = frame.halves.d4 + py;
  const box = rop4WideBox(atX, atY, { w: child.w, h: child.h });
  const wrote = blitRgbaKeyedTo565(ctx.renderer.fb, { w: child.w, h: child.h, rgba }, box.x, box.y);
  return {
    child: childIdx,
    at: { x: atX, y: atY },
    drawnBox: { x: box.x, y: box.y, w: child.w, h: child.h },
    w: child.w, h: child.h,
    wrote,
    draw: '@0x8000c',
    host: '@0x843f4',
  };
}

/** @param {any} ctx @param {any} frame @returns {Promise<any>} */
async function paintIcons75Pass(ctx, frame) {
  const session = ctx.session;
  if (session.wait !== 'dialogue') return [];
  const out = /** @type {any} */ ([]);
  try {
    // [P4-G01] only the active box's icons (see activeIcons75): real
    // 5-byte s16 operands, capped at three, never rescanned from the
    // top of the append-only effect queue.
    const rows = activeIcons75(session, ctx.currentSceneId);
    if (rows.length === 0) return out;
    if (!frame.halves) throw new Error('rop4 op75: live display halves unavailable');
    const cg = await cgPixelsForBoot(ctx);
    const doc = cg.pixels.get('df2196_0');
    for (const row of rows) out.push(paintIcon75Row(ctx, frame, doc, row));
  } catch (error) {
    return [{ skipped: String((/** @type {any} */ (error))?.message ?? error).slice(0, 160) }];
  }
  return out;
}

/** @param {any} ctx @param {any} frame @param {any} cgFx @returns {any} */
function paintFocus93(ctx, frame, cgFx) {
  try {
    const at = focusScreenPos(frame.halves);
    const raw = ctx.focusCounter310 & 0xff;
    ctx.focusCounter310 = (ctx.focusCounter310 + 1) & 0xff;
    const staged = cgFx.pixels.get('df1493_0');
    const idx = focusChildIndex(raw, (staged?.children ?? []).length);
    const spr = resolveFocusChild(cgFx.pixels, idx);
    const box = rop4WideBox(at.x, at.y, { w: spr.w, h: spr.h });
    const wrote = blitRgbaKeyedTo565(ctx.renderer.fb, spr, box.x, box.y);
    frame.focus93 = {
      asset: spr.asset,
      child: idx,
      placedAt: { x: at.x, y: at.y },
      drawnBox: { x: box.x, y: box.y },
      wrote,
      paintedPixels: countRop4PaintedPixels(spr.rgba, spr.w * spr.h),
      key: spr.key,
      draw: '@0x8373c',
      arm: '@0x8a558',
      position: `live display ${frame.liveView.w}x${frame.liveView.h} centre (d2/d4 origin 0, d6/d8 live size — zero baked values)`,
    };
  } catch (error) {
    frame.focus93 = { skipped: String((/** @type {any} */ (error))?.message ?? error).slice(0, 160) };
  }
}

/** @param {any} frame @param {any} session @returns {any} */
function paintEye25Gate(frame, session) {
  // op25 fails closed: [evm+0x10C] has no port source — the skip names @0x819ec.
  const eyeFx = [...session.effects].reverse().find((e) => e?.type === 'battleCheck');
  if (!eyeFx || eyeFx.applied !== true) return;
  try {
    eyeRecordGate({ flagF7: 1 });
    frame.eye25 = { skipped: 'rop4 effect-sprites: record gate read vanished (unreachable)' };
  } catch (error) {
    frame.eye25 = { skipped: String((/** @type {any} */ (error))?.message ?? error).slice(0, 160) };
  }
}

/** @param {any} ctx @param {any} frame @returns {Promise<any>} */
async function paintEffectSpritesPass(ctx, frame) {
  const session = ctx.session;
  try {
    if (!frame.liveView || !frame.halves) throw new Error('rop4 display-live: read failed (all three null)');
    const cgFx = await cgPixelsForBoot(ctx);
    const focusFx = [...session.effects].reverse().find((e) => e?.type === 'focusLine');
    const latch2CE = focusFx && focusFx.load === true ? 0 : 0xff;
    if (focusRecordGate(latch2CE)) paintFocus93(ctx, frame, cgFx);
    paintEye25Gate(frame, session);
  } catch { /* expected: display-live read failure leaves all three null — never breaks the room paint */ }
}

/** @param {any} ctx @param {any} frame @param {any} nativeFont @returns {any} */
function paintPlateOverlay(ctx, frame, nativeFont) {
  const session = ctx.session;
  const plate = session.plate4 ?? null;
  if (plate === null || session.skipping === true) return null;
  try {
    if (!nativeFont) throw new Error('the native MX font is not installed');
    const rec = paintRop4Plate565(ctx.renderer.fb, nativeFont, stripNul(hexToBytes(plate.hex), 'plate'), { map: ctx.lastMapSize });
    return rec === null ? null : {
      textId: plate.textId, op: 0x4d, painted: true, placement: rec.placement, start: rec.start, end: rec.end,
      wrap: rec.st.wrap, maxLines: rec.st.maxLines, lineYs: [...new Set(rec.ops.map(/** @param {any} o @returns {any} */ (o) => o.y))], glyphs: rec.glyphs, bar: rec.bar,
    };
  } catch (error) {
    return { textId: plate.textId, op: 0x4d, painted: false, reason: String((/** @type {any} */ (error))?.message ?? error).slice(0, 160) };
  }
}

/** @param {any} frame @param {any} nativeFx @returns {any} */
function dialogueCaptionMismatch(frame, nativeFx) {
  const { caption, dialogueRuns } = frame;
  if (Array.isArray(dialogueRuns) && dialogueRuns[0]?.nativeStep) return false;
  return caption !== captionForHex(nativeFx.hex);
}

/** @param {any} session @param {any} frame @param {any} nativeFont @returns {any} */
function nativeDialogueFx(session, frame, nativeFont) {
  const { caption } = frame;
  if (!nativeFont || typeof caption !== 'string' || caption.length === 0) return null;
  const nativeFx = [...session.effects].reverse().find((e) => e?.type === 'dialogue' && e?.hex) ?? null;
  if (nativeFx && dialogueCaptionMismatch(frame, nativeFx)) return null;
  return nativeFx;
}

/** @param {any} steps @param {any} dialogueRuns @returns {any} */
function askedDialogueStep(steps, dialogueRuns) {
  const asked = Array.isArray(dialogueRuns) ? dialogueRuns[0]?.nativeStep?.index : undefined;
  return steps[Number.isInteger(asked) && asked < steps.length ? asked : 0] ?? null;
}

/** @param {any} ctx @param {any} frame @param {any} nativeFont @returns {any} */
function paintNativeDialogueOverlay(ctx, frame, nativeFont) {
  const session = ctx.session;
  const nativeFx = nativeDialogueFx(session, frame, nativeFont);
  if (!nativeFx) return null;
  const bytes = stripNul(hexToBytes(nativeFx.hex), 'dialogue-native');
  const meta = { op: nativeFx.opcode ?? 0x3f, mode: nativeFx.mode ?? 0, map: ctx.lastMapSize };
  const { steps } = dialogueSteps(bytes, meta);
  const step = askedDialogueStep(steps, frame.dialogueRuns);
  if (!step) return null;
  const rec = paintRop4DialogueStep565(ctx.renderer.fb, nativeFont, bytes, step, meta);
  return {
    native: true, lines: rec.ops.length ? new Set(rec.ops.map(/** @param {any} o @returns {any} */ (o) => o.y)).size : 0, glyphs: rec.glyphs,
    step: step.index, pages: steps.length, placement: rec.placement, bar: rec.bar,
    mode: meta.mode, op: meta.op, widthPx: ROP4_DIALOGUE_LCD.w, firstY: rec.placement?.y ?? null, pitch: 16,
    box: rec.bar,
  };
}

/** @param {any} v @returns {any} */
function positiveIntOrNull(v) {
  return Number.isInteger(v) && v > 0 ? v : null;
}

/** @param {any} ctx @param {any} frame @returns {any} */
function fallbackDialogueSize(ctx, frame) {
  const liveW = positiveIntOrNull(frame.displayW)
    ?? positiveIntOrNull(ctx.canvas?.width) ?? ctx.logical.width;
  const liveH = positiveIntOrNull(frame.displayH)
    ?? positiveIntOrNull(ctx.canvas?.height) ?? ctx.logical.height;
  return { liveW, liveH };
}

/** @param {any} frame @param {any} liveW @param {any} caption @returns {any} */
function fallbackDialogueLines(frame, liveW, caption) {
  const wrapped = layoutRoP4CaptionLines(caption, liveW, 'dialogue-paint');
  const { dialogueRuns } = frame;
  if (!Array.isArray(dialogueRuns) || dialogueRuns.length === 0) return wrapped;
  return dialogueRuns.map((l) => (typeof l === 'string'
    ? layoutRoP4CaptionLines(l, liveW, 'dialogue-paint')[0] ?? '' : l));
}

// Native DrawTextFrame @0x83e40 draws body lines at pitch 21 @0x84108 inside a
// DrawTextBackGround box @0x8450c (0x2a insets @0x84664/@0x84674). The y arm is
// selected from the VM dialogue mode cell via rop4DialogueTextY (default
// D+4+D+8-0x27 @0x843b4; mode-1 D+12+5 @0x843dc; modes 3/5/6/7
// D+16+D+12-0x39 @0x84324; mode-8 scaled @0x84388 with -0x13; mode-4
// -0x1d @0x844e0; mode-2 clamp-5 @0x84450 pitch-11 @0x84460). W is read LIVE.
/** @param {any} frame @param {any} lines @param {any} liveW @param {any} liveH @returns {any} */
function fallbackDialogueGeom(frame, lines, liveW, liveH) {
  const mode = Number.isInteger(frame.textMode) ? frame.textMode : 0;
  let pitch = ROP4_DIALOGUE_BODY_PITCH;
  let paintedLines = lines;
  let firstY = null;
  let yArm = mode;
  if (mode === 2) {
    pitch = ROP4_DIALOGUE_MODE2_PITCH;
    paintedLines = lines.slice(0, ROP4_DIALOGUE_MODE2_MAXLINES);
    yArm = 'mode2-fallback-anchor';
  } else {
    const D = { d4: 0, d8: liveH, d12: 0, d16: 0 };
    try {
      firstY = rop4DialogueTextY(mode, D, { count: paintedLines.length });
    } catch {
      firstY = rop4DialogueTextY(0, D);
      yArm = `${mode}->default(arm-selector unaudited)`;
    }
  }
  if (firstY === null) firstY = liveH - 12 - pitch * (paintedLines.length - 1);
  const inset = ROP4_DIALOGUE_BG_INSET;
  const boxW = liveW - 2 * inset;
  const boxY = firstY - 14;
  const boxH = pitch * (paintedLines.length - 1) + 14 + 12;
  return {
    pitch, paintedLines, firstY, yArm,
    inset, textX: inset, boxW, boxY, boxH,
    box: (boxW > 0 && boxH > 0) ? { x: inset, y: boxY, w: boxW, h: boxH } : null,
  };
}

/** @param {any} ctx @param {any} geom @returns {any} */
function paintFallbackLines(ctx, geom) {
  const { inset, textX, boxY, boxW, boxH, firstY, pitch, paintedLines } = geom;
  if (getNativeMxFont()) {
    if (boxW > 0 && boxH > 0) {
      fillRectColor4(ctx.renderer.fb.asSurface4(), inset, boxY, boxW, boxH, 0xff000000);
    }
    return paintRop4NativeMetricsLines565(ctx.renderer.fb, paintedLines, { x: textX, y: firstY, pitch });
  }
  if (typeof ctx.ctx2d?.fillText !== 'function') return null;
  if (boxW > 0 && boxH > 0) {
    ctx.ctx2d.fillStyle = '#000';
    ctx.ctx2d.fillRect(inset, boxY, boxW, boxH);
  }
  return paintNativeMetricsLines(ctx.ctx2d, paintedLines, /** @type {any} */ ({ x: textX, y: firstY, pitch }));
}

/** @param {any} ctx @param {any} frame @returns {any} */
function paintFallbackDialogueOverlay(ctx, frame) {
  const { caption } = frame;
  if (typeof caption !== 'string' || caption.length === 0) return null;
  const { liveW, liveH } = fallbackDialogueSize(ctx, frame);
  const lines = fallbackDialogueLines(frame, liveW, caption);
  const geom = fallbackDialogueGeom(frame, lines, liveW, liveH);
  const walked = paintFallbackLines(ctx, geom);
  if (!walked) return null;
  return {
    lines: geom.paintedLines.length,
    widthPx: liveW,
    mode: geom.yArm,
    firstY: geom.firstY,
    pitch: geom.pitch,
    glyphs: walked.glyphs,
    advancePx: walked.cells,
    box: geom.box,
  };
}

/** @param {any} ctx @param {any} frame @returns {any} */
function postRenderPlan(ctx, frame) {
  const session = ctx.session;
  const lane = session.game?.evtFx4;
  const roomFx = frame.roomFx;
  const view = { x: roomFx.frameX, y: roomFx.frameY, w: roomFx.frameW, h: roomFx.frameH };
  const plan = lane && typeof lane.r8 === 'function'
    ? [...evtPToneOps4(lane, view, { patchPolicy: session.patchPolicy }), ...evtMosaicOps4(lane, view)] : [];
  const ripple = frame.curBlk !== null && ctx.cursorRes !== null && curS8(frame.curBlk, 0xfc) >= 0;
  return { plan, ripple };
}

/** @param {any} ctx @param {any} frame @param {any} nativeFont @returns {any} */
function paintPostRenderTitle(ctx, frame, nativeFont) {
  if (frame.showTitleCard === null) return;
  try {
    const done = paintShowTitleCard565(ctx.renderer.fb.asUiFb565(), frame.showTitleCard.ops, { imageOf: frame.showTitleCard.imageOf, font: nativeFont });
    frame.showTitlePaint = { ...frame.showTitlePaint, painted: true, parts: done.parts, glyphs: done.glyphs };
  } catch (error) {
    frame.showTitlePaint = { ...frame.showTitlePaint, painted: false, reason: String((/** @type {any} */ (error))?.message ?? error).slice(0, 160) };
  }
}

/** @param {any} ctx @param {any} frame @param {any} nativeFont @returns {any} */
function paintPostRenderPass(ctx, frame, nativeFont) {
  const session = ctx.session;
  try {
    const { plan, ripple } = postRenderPlan(ctx, frame);
    if (plan.length === 0 && !ripple && frame.showTitleCard === null) return;
    paintPostRenderTitle(ctx, frame, nativeFont);
    if (plan.length > 0) runEvtFxOps4(ctx.renderer.fb.asSurface4(), plan, /** @param {any} lo @param {any} hi @returns {any} */ (lo, hi) => session._randIn4(lo, hi));
    if (ripple) drawEffect4(frame.curBlk, frame.roomFx, { x: frame.roomFx.curX, y: frame.roomFx.curY }, makeCursorDrawEnv4(ctx.cursorRes, ctx.renderer.fb.asSurface4(), ctx.cursorImageCache), true, { patchPolicy: session.patchPolicy });
    ctx.renderer.fb.markDirty();
  } catch { /* expected: the tone / ripple pass never breaks the frame */ }
}

/** @param {any} ctx @param {any} x @param {any} y @returns {any} */
function tapAt(ctx, x, y) {
  const record = roomRecordOf(ctx, ctx.currentSceneId);
  return tapAction4(decodedMapOf(ctx, record), record, x, y);
}

/** @param {any} ctx @param {any} cursor @param {any} x @param {any} y @returns {any} */
function cursorTapAt(ctx, cursor, x, y) {
  const session = ctx.session;
  const record = roomRecordOf(ctx, ctx.currentSceneId);
  const out = cursorTapAction4(cursor, decodedMapOf(ctx, record), record, { x, y });
  if ((out.kind === 'confirm' || out.kind === 'edge' || out.kind === 'pending') && out.repeat === false) session.bumpCounter4(ROP4_COUNTER_OK);
  return out;
}

/** @param {any} ctx @param {any} cursor @returns {any} */
function cursorProcFrame(ctx, cursor) {
  if (!cursor?.world || !ctx.cursorRes) return null;
  const r = procCursorFrame4(cursor, /** @param {any} slot @param {any} action @param {any} sub @returns {any} */ (slot, action, sub) => spMaxFrameC(ctx.cursorRes.defs[slot], action, sub));
  if (r === null) return null;
  const record = roomRecordOf(ctx, ctx.currentSceneId);
  return worldTapResult4(cursor, record, r);
}

/** @param {any} ctx @param {any} cursor @returns {any} */
function cursorConfirm(ctx, cursor) {
  const session = ctx.session;
  const record = roomRecordOf(ctx, ctx.currentSceneId);
  const out = worldTapConfirm4(cursor, record);
  if ((out.kind === 'confirm' || out.kind === 'edge' || out.kind === 'pending') && out.repeat === false) session.bumpCounter4(ROP4_COUNTER_OK);
  return out;
}

/** @param {any} ctx @returns {any} */
function makeRoomDims(ctx) {
  return function roomDims() {
    if (!ctx.lastRoomDims) {
      throw new Error('rop4 boot: roomDims needs a rendered room (staged bg dims not read yet — never baked)');
    }
    return { ...ctx.lastRoomDims };
  };
}

/** @param {any} effects @returns {any} */
function transitionsOfEffects(effects) {
  return effects
    .filter(/** @param {any} e @returns {any} */ (e) => e?.type === 'transition')
    .map(/** @param {any} e @returns {any} */ (e) => ({ targetMapId: e.targetMapId, via: e.via }));
}

/** @param {any} ctx @param {any} state @param {any} fields @returns {any} */
function drainOutcome(ctx, state, fields) {
  return presentEndingIfReached(ctx, {
    steps: state.steps, dialogue: state.dialogue, select: state.select,
    mapId: ctx.session.mapId, transitions: transitionsOfEffects(ctx.session.effects), ...fields,
  }, state.fxMark);
}

/** @param {any} ctx @param {any} state @param {any} wait @returns {any} */
function stepIdleArm(ctx, state, wait) {
  const session = ctx.session;
  const queue = session.funcQueue ?? [];
  if (queue.length === 0) {
    return drainOutcome(ctx, state, { idle: true, wait, wall: null });
  }
  if (state.holdTimed) {
    return drainOutcome(ctx, state, { idle: false, wait, wall: null, parked: 'frame', timed: true });
  }
  state.steps += 1;
  session.tick();
  syncSceneFromVm(ctx);
  return null;
}

/** @param {any} ctx @param {any} state @returns {any} */
function stepDialogueArm(ctx, state) {
  const session = ctx.session;
  const effect = [...session.effects].reverse().find((e) => e?.type === 'dialogue' && e?.hex);
  if (effect && state.dialogue === null) {
    state.dialogue = {
      textId: effect.textId ?? null,
      opcode: effect.opcode ?? null,
      layout: layoutDialogueHex(ctx, effect.hex, 'dialogue'),
      caption: captionForHex(effect.hex),
    };
  }
  if (state.holdDialogue) {
    return drainOutcome(ctx, state, { idle: false, wait: 'dialogue', wall: null, held: true });
  }
  state.steps += 1;
  session.advanceDialogue();
  syncSceneFromVm(ctx);
  return null;
}

/** @param {any} ctx @param {any} state @returns {any} */
function stepSelectArm(ctx, state) {
  const session = ctx.session;
  if (state.select === null && session.select) {
    const options = (session.select.options ?? []).map(/** @param {any} o @returns {any} */ (o) => captionForHex(o.hex)
      ?? (typeof o.rawText === 'string' ? o.rawText : ''));
    const question = session.select.question?.hex
      ? captionForHex(session.select.question.hex) : null;
    state.select = {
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
  if (state.holdSelect) {
    return drainOutcome(ctx, state, { idle: false, wait: 'select', wall: null, held: true });
  }
  state.steps += 1;
  session.respondSelect(0);
  syncSceneFromVm(ctx);
  return null;
}

/** @param {any} ctx @param {any} state @param {any} wait @returns {any} */
function stepTimedArm(ctx, state, wait) {
  if (state.holdTimed) {
    return drainOutcome(ctx, state, { idle: false, wait, wall: null, parked: wait, timed: true });
  }
  state.steps += 1;
  ctx.session.tick();
  syncSceneFromVm(ctx);
  return null;
}

// The release and its continuation form one presentation window. For example,
// room 58 F1 yields on op115 between the game-over release and op111(18).
/** @param {any} ctx @param {any} _ @param {any} fxMark @returns {any} */
function runToIdle(ctx, { limit = 2000, holdDialogue = false, holdSelect = false, holdTimed = false } = {}, fxMark = ctx.session.effects.length) {
  const session = ctx.session;
  const state = {
    fxMark, steps: 0, dialogue: null, select: null,
    holdDialogue, holdSelect, holdTimed,
  };
  while (state.steps < limit) {
    const snap = session.snapshot();
    if (snap.error) {
      return drainOutcome(ctx, state, { idle: false, wait: snap.wait, wall: snap.error?.message ?? String(snap.error) });
    }
    const wait = session.wait;
    if (wait === null || wait === undefined) {
      const out = stepIdleArm(ctx, state, wait);
      if (out !== null) return out;
      continue;
    }
    if (wait === 'dialogue') {
      const out = stepDialogueArm(ctx, state);
      if (out !== null) return out;
      continue;
    }
    if (wait === 'select') {
      const out = stepSelectArm(ctx, state);
      if (out !== null) return out;
      continue;
    }
    if (wait === 'popup') {
      state.steps += 1;
      session.dismissPopup();
      syncSceneFromVm(ctx);
      continue;
    }
    if (isTimedWait4(wait)) {
      const out = stepTimedArm(ctx, state, wait);
      if (out !== null) return out;
      continue;
    }
    return drainOutcome(ctx, state, { idle: false, wait, wall: null, parked: wait });
  }
  return drainOutcome(ctx, state, { idle: false, wait: session.wait, wall: `rop4 boot: drain limit ${limit} reached` });
}

/** @param {any} ctx @param {any} _ @returns {any} */
function resolveGameover(ctx, { holdDialogue = false, holdSelect = false } = {}) {
  const session = ctx.session;
  const fxMark = session.effects.length;
  session.resolveGameOver();
  syncSceneFromVm(ctx);
  return runToIdle(ctx, { holdDialogue, holdSelect }, fxMark);
}

/** @param {any} ctx @param {any} _ @returns {any} */
function resolveCredits(ctx, { holdDialogue = false, holdSelect = false } = {}) {
  const session = ctx.session;
  const fxMark = session.effects.length;
  session.resolveCredits();
  syncSceneFromVm(ctx);
  return runToIdle(ctx, { holdDialogue, holdSelect }, fxMark);
}

/** @param {any} ctx @returns {any} */
function dismissEndingQuicksave(ctx) {
  if (ctx.endingScreen === null) {
    throw new Error('rop4 boot: dismissEndingQuicksave with no presented ending');
  }
  return ctx.endingScreen.dismissQuicksave();
}

/** @param {any} ctx @param {any} _ @returns {any} */
function beginEnding(ctx, { endingId, gameoverInChunk, creditsInChunk = false, trailingTexts = [] } = {}) {
  const rows = endingRows(ctx);
  if (rows === null) throw new Error('rop4 boot: beginEnding needs the 40-ending content.json');
  const screen = new RoP4EndingScreen(/** @type {any} */ ({ endings: rows }));
  screen.start(/** @type {any} */ ({ endingId, gameoverInChunk, creditsInChunk, trailingTexts }));
  ctx.endingScreen = screen;
  return screen;
}

/** @param {any} ctx @param {any} _ @returns {Promise<any>} */
async function drainOpening(ctx, { holdDialogue = false, holdSelect = false, holdTimed = false, limit = 2000 } = {}) {
  const session = ctx.session;
  session.startPlayTime4();
  enterScene(ctx, ctx.scenario.firstSceneId);
  const funnel = evalScene0Entry({ buy1: session.game.buyItems?.[0] === 1, buy2: session.game.buyItems?.[1] === 1 });
  const run = runToIdle(ctx, { limit, holdDialogue, holdSelect, holdTimed });
  syncSceneFromVm(ctx);
  const snap = session.snapshot();
  return {
    idle: run.idle,
    held: run.held ?? false,
    funnel,
    dialogue: run.dialogue,
    select: run.select ?? null,
    sceneId: ctx.currentSceneId,
    mapId: session.mapId,
    wait: snap.wait,
    parked: run.parked ?? null,
    wall: run.wall,
    transitions: transitionsOfEffects(session.effects),
    steps: run.steps,
  };
}

/** @param {any} ctx @param {any} sceneId @param {any} _ @returns {any} */
function drainScene(ctx, sceneId, { holdDialogue = false, holdSelect = false, holdTimed = false, limit = 2000 } = {}) {
  const session = ctx.session;
  session.game.contextFlag = 1;
  session.startPlayTime4();
  if (sceneId >= 0 && sceneId <= 171) enterScene(ctx, sceneId);
  else {
    roomRecordOf(ctx, sceneId);
    session.loadMap(sceneId);
    ctx.currentSceneId = sceneId;
  }
  const run = runToIdle(ctx, { limit, holdDialogue, holdSelect, holdTimed });
  syncSceneFromVm(ctx);
  const snap = session.snapshot();
  return {
    idle: run.idle,
    held: run.held ?? false,
    dialogue: run.dialogue,
    select: run.select ?? null,
    sceneId: ctx.currentSceneId,
    mapId: session.mapId,
    wait: snap.wait,
    parked: run.parked ?? null,
    wall: run.wall,
    transitions: transitionsOfEffects(session.effects),
    steps: run.steps,
  };
}

/** @param {any} ctx @param {any} extra @returns {any} */
function describeState(ctx, extra = {}) {
  const session = ctx.session;
  const snap = session.snapshot();
  return {
    format: ROP4_BOOT_FORMAT,
    canvas: ctx.canvas ? { width: ctx.canvas.width, height: ctx.canvas.height } : null,
    logical: { ...ctx.logical },
    sceneId: ctx.currentSceneId,
    mapId: session.mapId,
    wait: snap.wait,
    error: snap.error?.message ?? (typeof snap.error === 'string' ? snap.error : null),
    queue: snap.queue ?? null,
    transitions: transitionsOfEffects(session.effects),
    ...extra,
  };
}

/** @param {any} ctx @returns {any} */
function initBootCaches(ctx) {
  ctx.evtSprDefs = new BoundedAssetCache({ byteBudget: 4 * 1024 * 1024, maxEntries: 128, autoReleaseDrawable: false });
  ctx.evtSprDocs = new BoundedAssetCache({ byteBudget: Math.floor(PACK_MEMORY_BUDGETS[4] / 4), maxEntries: 96, sizeOf: rop4DocBytes, autoReleaseDrawable: false });
  ctx.evtSprImages = new BoundedAssetCache({ byteBudget: Math.floor(PACK_MEMORY_BUDGETS[4] / 4), maxEntries: 256, sizeOf: rop4PreparedBytes, autoReleaseDrawable: true });
  ctx.objectDefs = new BoundedAssetCache({ byteBudget: 4 * 1024 * 1024, maxEntries: 256, autoReleaseDrawable: false });
  ctx.objectContainers = new BoundedAssetCache({ byteBudget: Math.floor(PACK_MEMORY_BUDGETS[4] / 4), maxEntries: 128, sizeOf: rop4DocBytes, autoReleaseDrawable: false });
  ctx.objectImageCache = new BoundedAssetCache({ byteBudget: Math.floor(PACK_MEMORY_BUDGETS[4] / 4), maxEntries: 512, sizeOf: rop4PreparedBytes, autoReleaseDrawable: true });
  ctx.cursorImageCache = new BoundedAssetCache({ byteBudget: 4 * 1024 * 1024, maxEntries: 128, sizeOf: rop4PreparedBytes, autoReleaseDrawable: true });
}

/** @param {any} ctx @returns {any} */
function wireBootApi(ctx) {
  initBootCaches(ctx);
  ctx.session.objectPos4 = /** @param {any} kind @param {any} evtId @returns {any} */ (kind, evtId) => {
    try { return eventObjectPos4(decodedMapOf(ctx, roomRecordOf(ctx, ctx.session.mapId)), kind, evtId); } catch { return null; }
  };
  ctx.api = {
    enterScene: /** @param {any} sceneId @returns {any} */ (sceneId) => enterScene(ctx, sceneId),
    syncSceneFromVm: () => syncSceneFromVm(ctx),
    runToIdle: /** @param {any} opts @returns {any} */ (opts) => runToIdle(ctx, opts),
    resolveGameover: /** @param {any} opts @returns {any} */ (opts) => resolveGameover(ctx, opts),
    resolveCredits: /** @param {any} opts @returns {any} */ (opts) => resolveCredits(ctx, opts),
    dismissEndingQuicksave: () => dismissEndingQuicksave(ctx),
    beginEnding: /** @param {any} args @returns {any} */ (args) => beginEnding(ctx, args),
    drainOpening: /** @param {any} opts @returns {any} */ (opts) => drainOpening(ctx, opts),
    drainScene: /** @param {any} sceneId @param {any} opts @returns {any} */ (sceneId, opts) => drainScene(ctx, sceneId, opts),
    renderRoom: () => renderRoom(ctx),
    paintSceneFrame: /** @param {any} opts @returns {any} */ (opts) => paintSceneFrame(ctx, opts),
    evtSprPrepare: () => evtSprPrepare(ctx),
    evtSprUnit: () => evtSprUnit(ctx),
    roomAnimated: () => parLive(ctx) || objectsLive(ctx),
    cursorLive,
    cursorProcFrame: /** @param {any} cursor @returns {any} */ (cursor) => cursorProcFrame(ctx, cursor),
    cgPixels: () => cgPixelsForBoot(ctx),
    layoutDialogueHex: /** @param {any} hex @param {any} what @param {any} widthPx @returns {any} */ (hex, what, widthPx) => layoutDialogueHex(ctx, hex, what, widthPx),
    layoutSelectGroup,
    captionForHex,
    tapAt: /** @param {any} x @param {any} y @returns {any} */ (x, y) => tapAt(ctx, x, y),
    cursorTapAt: /** @param {any} cursor @param {any} x @param {any} y @returns {any} */ (cursor, x, y) => cursorTapAt(ctx, cursor, x, y),
    cursorConfirm: /** @param {any} cursor @returns {any} */ (cursor) => cursorConfirm(ctx, cursor),
    objectCheckCtx: () => objectCheckCtx(ctx),
    roomDims: makeRoomDims(ctx),
    resolveEvt: /** @param {any} evtIdx @returns {any} */ (evtIdx) => resolveEvtIdx(roomRecordOf(ctx, ctx.currentSceneId), evtIdx),
    describeState: /** @param {any} extra @returns {any} */ (extra) => describeState(ctx, extra),
  };
}

/**
 * Build the game-4 controller. `fetchJson(path)` reads against the game-4
 * dataBase (`assets4/`); `canvas` is the host canvas (resized to the
 * registry landscape; null/ stub allowed for structure-only probes);
 * `resolveBg(assetName)` resolves a bg descriptor for the draw list
 * (default: the named `bg-pixels-unstaged` throw); `setStatus` writes the
 * visible status line.
 * @param {any} _
 * @returns {Promise<any>}
 */
export async function createRoP4Boot({
  fetchJson, canvas = null, setStatus = () => {}, resolveBg = rop4UnstagedBg, storage = null, base = undefined, vibrate = null, patchPolicy = null, renderer = null,
} = {}) {
  if (typeof fetchJson !== 'function') throw new TypeError('rop4 boot: fetchJson required');
  const ctx = {
    fetchJson, canvas, setStatus, resolveBg, storage, vibrate, patchPolicy,
    siteBase: base === undefined ? currentSiteBase() : base,
    format: ROP4_BOOT_FORMAT,
    logical: rop4LogicalSize(),
    scenarioJson: null, mapsJson: null, contentJson: null, audioJson: null,
    textbanksJson: null, manifestJson: null, scenario: null,
    audioHost: null, audioSrcByRecord: null, audioSrcForTrack: null,
    stagedAudioTracks: [], audioFirstSrc: null, optionBytes: [], optionsVia: 'default',
    fetchJsonImages: null, mapsByFile: null, vmMaps: null, session: null, ctx2d: null, renderer: null,
    currentSceneId: null, lastMapSize: null, lastRoomDims: null,
    endingScreen: null, endingDisplay: null, endingDisplayFor: null,
    pixelCache: { sceneId: null, group: null, pixels: null },
    cgCache: { group: null, pixels: null },
    focusCounter310: 0, showTitleResCache: null, coverResCache: null, showTitleEncode: null,
    cursorRes: null, cursorResBusy: null,
    parRoom: { sceneId: null, loads: -1, po: null, calls: [], raster: null, mapFile: 0, nextAt: null, periodMs: null },
    api: null,
  };
  await loadBootJsonSet(ctx);
  initAudioHost(ctx);
  initOptionRow(ctx);
  buildVmMaps(ctx);
  const logical = ctx.logical;
  if (canvas) {
    canvas.width = logical.width;
    canvas.height = logical.height;
    bindCanvas2d(ctx);
  }
  bindRenderer(ctx, renderer);
  wireBootApi(ctx);
  ctx.setStatus('검은방 4 — 장면 부트 준비');
  initStorageSeams(ctx);
  return buildBootFacade(ctx);
}

