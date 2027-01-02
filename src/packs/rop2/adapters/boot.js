// @ts-check
/** GAME-PACK 2 (RoP2) in-game controller — pack-scoped, VM-driven render.
 *
 * Boots game 2 through RoP2's own data path and drives it with the pack VM
 * (`src/game/rop2/vm-rop2.js`): it paints each room WITH real sprites (the
 * `SP_loadSprite` frame/motion model in `src/render/rop2/sprite.js` fed the
 * `mf` room's sprite instances + overlay tables), renders the VM-published
 * dialogue as readable glyphs (the `HF_*` drawer in `src/render/rop2/text.js`
 * over the RoP2 HNF glyph payloads), runs the op20 minigame handoff through the
 * `src/game/rop2/minigames/` family modules, and exposes the `content.json`
 * catalogs to the notebook/item menu.
 *
 * Everything is pack-scoped: game 1's render/text/menu path (`src/platform/classic/scene.js`,
 * `text.js`, `font.js` data) and Pack 1's VM are untouched and byte-identical;
 * this module only REUSES the generic `createBitmapFont`/`Renderer` primitives with
 * RoP2's own data. Nothing is fabricated: sprite frames come from parsed wire bytes,
 * glyphs from HFK-composed bitmaps, text from the native string banks.
 */
import { loadManifest, siteBaseFromUrl } from '../../../resources/assets.js';
import { BoundedAssetCache, PACK_MEMORY_BUDGETS, releaseDrawable } from '../../../platform/adapters/resource-scope.js';
import { loadRoP2Scenario, backgroundName, objectImageName } from '../domain/scenario.js';
import { loadRoP2Sprites } from '../domain/data/sprites.js';
import { loadRoP2Content } from '../domain/data/catalogs.js';
import { decodeRoP2Font } from '../presentation/render/font.js';
import { createBitmapFont } from '../../../platform/classic/font.js';
import { planRoomSprites, createRoP2FgiState, planRoP2FgiFrame, ROP2_FGI } from '../presentation/render/room.js';
import { rop2SkyHoldByte } from '../domain/sky.js';
import { layoutRoP2Text, drawRoP2Page, rope2DialoguePage, LINE_HEIGHT as ROP2_LINE_PITCH, rop2TextBoxWrapWidth, ROP2_TEXTBOX_SHEET, ROP2_TEXTBOX_MARKER, rop2GlyphInk } from '../presentation/render/text.js';
import {
  rop2OpenTextBox, rop2TextBoxTick, rop2TextBoxKey, rop2TextBoxDrawPlan, rop2TextBoxPageCount, rop2GlyphCount, rop2DrawWalk,
} from '../presentation/render/textbox.js';
import { RoP2GameSession } from '../application/vm.js';
import { applyRoP2Patch } from '../domain/patches/policy.js';
import { createMiniGame, stepMiniGame, renderMiniGame, describeSlot, SUC_SWITCH, FAIL_SWITCH, KEY } from '../application/minigames/index.js';
import { ROP2_PACK } from '../../../game/packs/rop2-pack.js';
import { getSwitchEvent } from '../../../platform/classic/state.js';
import { LOGICAL_WIDTH, LOGICAL_HEIGHT } from '../../../resources/maps.js';
import {
  ROP2_HUD_DESCRIPTOR, rop2HudBandFill, rop2HudMenuLabelAt, rop2HudQuickRow, ROP2_HUD_SPACE_STRIP, rop2HudDrawUIPlan,
  ROP2_HUD_SITU, createRoP2SituState, rop2SituSetDraw, rop2SituCheck, rop2SituDrawPlan,
  ROP2_HUD_ACTOR_BADGE, rop2ActorBadgePlan,
} from '../../../platform/classic/native-hud.js';
import { getEachMapSitu } from '../domain/state.js';
import { applyAnchor } from '../../../platform/primitives/anchors.js';
import {
  rop2MapViewRect, rop2DpRect,
  ROP2_CURSOR_ART, cursorVisualInitRoP2, cursorVisualAfterRefreshRoP2, cursorVisualPressRoP2,
  cursorVisualOkDoneRoP2, cursorVisualFrameRoP2, cursorScreenOriginRoP2,
  cursorSetMotRoP2, cursorVisualReleaseRoP2, cursorOkMotionBusyRoP2, cursorVisualMoveRoP2,
  cursorHandoffRescanRoP2,
} from '../domain/cursor.js';
import { drawSpriteCell, parseSpriteRecord, resolveDrawnCell, getMaxFrame } from '../presentation/render/sprite.js';
import { rop2GameOverDestination } from '../presentation/render/game-over.js';
import { Rop2Fb565, createRop2Fb565ContextShim } from '../presentation/render/rop2-fb565.js';
import {
  ROP2_TITLE_MOTIONS,
  describeRoP2TitleDraw,
  paintRoP2PopupFrameStyle1,
  paintRoP2TitlePlan,
  stepRoP2Title,
  roP2TitleTap,
  changeRoP2TitleMot,
} from '../presentation/render/title.js';
import { advanceAudio, initialAudioState } from '../application/audio.js';
import {
  cameraFxHidesRoom,
  createEvtSprResolver,
  createFocusLineResolver,
  effectImageRecordName,
  FOCUS_LINE_IMAGE,
  paintCameraFxOverlay,
  paintEffectSlots,
  paintFocusLine,
  paintMapDeleteFill,
  paintMaskShape,
  paintMosaicOverlay,
  paintRoP2PTone,
  paintRoomBackground,
  paintWidePartOp,
  planCameraFxOverlays,
  planEffectSlots,
  planFocusLine,
  planRoP2SkyDraw,
  paintRoP2SkyOps,
  paintRoP2FgiDraws,
} from '../presentation/render/effects.js';
import {
  dmFillRectRGB, dmFillRectAlphaRGB, dmFillRoundRectRGB, rop2DscBox, rop2EventMgrNameBox, rop2Css565,
} from '../presentation/render/prim565.js';
import { rop2CloseUpRecordName, paintRoP2CloseUp } from '../presentation/render/closeup.js';
import {
  ROP2_TITLE_BANNER, describeRoP2TitleBannerDraw, paintRoP2TitleBanner, rop2TitleBannerVariant,
} from '../presentation/render/banner.js';
import { blitRop2Image, blitRop2SpritePart } from '../presentation/render/index.js';
import { driveRoP2MovieSkip } from './ui/skip.js';
import { isRop2RendererImageError } from './state.js';

/**
 * The one mutable host-state object threaded through every extracted boot
 * impl as `S` (built by `createBootState`, impls bound by `bindBootHost`).
 * Const captures (loaded packs, caches, the VM session) and the former
 * `createRoP2Boot` closure lets (room/cursor/dialogue/route state) are
 * fields here; impls destructure the consts at entry and read/write the
 * rebindable words as `S.<field>`.
 * @typedef {Record<string, any>} RoP2BootHostState
 */

/**
 * @param {number} v
 * @returns {number}
 */
const s8 = (v) => ((v & 0xff) << 24) >> 24;

/** The backdrop a scene LOADS: Map_loadMapImage reads [map+4], the room id
 *  Map_loadMap stores from the SCR_M header byte 3 (@ 0x60fe8) — never the
 *  catalog FILE_M imageId (scene 94 = room 39 = IMG_M_39).
 *  @param {any} scene
 *  @returns {number | null} */
export function rop2SceneBackdropId(scene) {
  if (!scene) return null;
  const v = Number.isInteger(scene.header?.scene) ? scene.header.scene
    : Number.isInteger(scene.roomId) ? scene.roomId : scene.imageId;
  return Number.isInteger(v) ? v & 0xff : null;
}

// RoP2 map viewport — Map_initVar @0x5c34c/0x5c36c/0x5c38c: DPX=0, DPY=50
// (literals), DPW=_lcdG[0x4c] and DPH=_lcdG[0x4e]-0x64 (LIVE words — 240x300
// is only the 240x400 device's landing, audit rop2-dp-viewport-device-baked;
// the old 52/296 pair were RoP1's numbers; every rendered room sat 2px low
// and 4px short). Every paint/hit consumer derives the box from the canvas
// words through rop2DpRect (src/game/rop2/cursor2.js), so the renderer and
// the hit test share ONE transform (the RoP1 viewport.js invariant).

/**
 * RoP2's native blocking terminal wait for the true-ending staff roll
 * (op26) — RoP2's OWN engine revision, adapted from the RoP3 shape, NOT
 * copied: RoP3 parks slot 30 on `_eventManager[0x5c9]` released by
 * `EventMgr_freeStaff @ 0x46120` under `EventMgr_tickMovie @ 0x49d48`, while
 * RoP2 parks slot 26 (the yielding opcode) on `_eventManager[0x4b4]`
 * released by `EventMgr_freeStaff @ 0x3b844` under `EventMgr_tickMovie`
 * case 26 @ 0x3df10. Slot number, busy field and both function addresses
 * are RoP2's own (src/render/rop2/credits.js cites each).
 */
export const ROP2_TERMINAL_WAITS = Object.freeze({
  credits: Object.freeze({
    kind: 'credits',
    slot: 26, // the yielding opcode (EventMgr_onFunctions case 26 @0x3ef8c)
    busyField: 0x4b4, // _eventManager[0x4b4]: 1 while the roll runs, 0 when free
    releasedValue: 0x00, // EventMgr_freeStaff @0x3b844 writes 0
    armedValue: 0x01, // EventMgr_loadStaff @0x3baa4 writes 1
    busyHal: 'EventMgr_tickMovie case 26 @0x3df10: busy while _eventManager[0x4b4] != 0',
    releaseHal: 'EventMgr_freeStaff @0x3b844 writes 0 (Text_unloadText(5) + em[0x4b4]=0)',
  }),
});

/** Fail-loud spec lookup (unknown kind never silently yields a wait).
 *  @param {string} kind
 *  @returns {any} */
export function rop2TerminalWaitSpec(kind) {
  const spec = (/** @type {any} */ (ROP2_TERMINAL_WAITS))[kind];
  if (!spec) throw new Error(`rop2 terminal wait: unknown kind "${kind}" (credits)`);
  return spec;
}

/**
 * Route-plan validator (pure; shared by routePlanRun and the node tests).
 * THE FAÇADE BAN (timer.md Step 12 / the audit): a `door` step whose id equals
 * the pack's expiry chunk (RoP2 13) is rejected for EVERY scene — native
 * dispatches chunk 13 only from GameFrame_drawTimer @ 0x457f4, after event bit
 * 44 + TimerOff, with the native trigger 255; a door verb carries the OK
 * trigger and none of those side effects, so {door:13} can never come back.
 * Honest timer endings use `{waitTimer:'expire'}` / `{advanceGameMs:N}` and
 * the VM clock must actually reach zero.
 * @param {any} step
 * @param {number} [index]
 * @returns {boolean}
 */
export function assertRoP2PlanStep(step, index = 0) {
  const a = step ?? {};
  if (a.door !== undefined && Number(a.door) === ROP2_PACK.timer.expiryChunk) {
    throw new Error(`rop2 route: plan step ${index} {door:${ROP2_PACK.timer.expiryChunk}} is the timer-expiry facade — dispatch chunk ${ROP2_PACK.timer.expiryChunk} honestly with {waitTimer:'expire'} (event bit ${ROP2_PACK.timer.expiryEventBit} + TimerOff + trigger ${ROP2_PACK.timer.expiryTrigger}, the VM clock must reach zero)`);
  }
  if (a.waitTimer !== undefined && a.waitTimer !== 'expire') {
    throw new Error(`rop2 route: plan step ${index} waitTimer only supports 'expire', got ${JSON.stringify(a.waitTimer)}`);
  }
  if (a.advanceGameMs !== undefined && (!Number.isFinite(Number(a.advanceGameMs)) || Number(a.advanceGameMs) < 0)) {
    throw new Error(`rop2 route: plan step ${index} advanceGameMs must be a finite non-negative ms amount, got ${JSON.stringify(a.advanceGameMs)}`);
  }
  return true;
}

/**
 * RoP2 dialogue page budget — the NATIVE textbox page unit, settled from the
 * binary (the audit left it UNPROVEN; this is the finding).
 *
 * The native page unit is NOT a box-height formula: `EventMgr_keyPressedInTextBox
 * 0x3d1f8` advances the text byte cursor `_eventManager+0x80` by the current
 * page's byte span `+0x8c` (0x3d23c–0x3d258: `add r3,r1,r3` /
 * `str r3,[r4,#0x80]`, closing via `EventMgr_initTextBox @ 0x3a3b8` only when
 * `+0x80 >= +0x84`, the string end) and that span is `HF_GetByteLenPrintable
 * 0x526f0`'s return for a `maxLinePage` line budget: `EventMgr_setCurLineLength
 * 0x3d140` reads `ldr ip,[r4,#0xa8]` (0x3d158), passes it as the 5th argument
 * (0x3d16c `str ip,[sp]`) and stores the returned byte length at `+0x8c`
 * (0x3d178). So the per-page LINE budget is `_eventManager+0xa8`
 * (`maxLinePage`), authored per text op by `EventMgr_setTextScript @ 0x3e3fc`:
 *   - op37/41 (standard `;` box, 0x3e4b8): 5  (`mov r2,#5` @ 0x3e4cc,
 *     `str r2,[r4,#0xa8]` @ 0x3e4d0);
 *   - op42 (popup @ 0x3e588): 3               (@ 0x3e590/@ 0x3e594);
 *   - op44 (fullscreen-385 @ 0x3e458): 2      (@ 0x3e468/@ 0x3e46c);
 *   - op45 (fullscreen-399 @ 0x3e474): `(lcdG.height - 19) / (rowStride + 7)`
 *     (@ 0x3e48c–@ 0x3e4b0). The row-stride byte also fixes the line advance
 *     `rowStride + 5` (`HF_DrawTextAnchorH2 @ 0x55348–0x55364`), which is this
 *     port's RoP2 line pitch 16 (`LINE_HEIGHT` in src/render/rop2/text.js —
 *     HEIGHT_HAN 11 + 5 @ 0x2e6cc, F2; the 15 belongs to RoP1) → stride 11 →
 *     divisor 18 → 21 lines @ 400, 25 @ 480 (F9);
 *   - op38/39/43 carry NO `+0xa8` writer, so they inherit the
 *     `EventMgr_initTextBox @ 0x3a3b8` default 3 (`mov r3,#3` @ 0x3a418,
 *     `str r3,[r4,#0xa8]` @ 0x3a420) — the budget for the DOMINANT text ops in
 *     the corpus (op39+op43 = 9240 of the 10172 sites).
 *
 * So no single native number exists (5 / 3 / 2 / computed) — the arms above
 * are kept SEPARATE. The box that carries them is the DSC sheet
 * (`ROP2_TEXTBOX_SHEET` in src/render/rop2/text.js, F5), NOT the RoP1
 * `STANDARD_FRAME` black card: the scene.js STANDARD_* values stay the
 * pack-1 words and are no longer the RoP2 textbox source. Callers that know
 * the opcode pass `{ op, mode, lcdW }` to `rop2DialoguePageView`; the live
 * host path threads `dialogue.opcode` through (sweep-dialogue-select D1/D3).
 */
export const ROP2_DIALOGUE_LINES_PER_PAGE = 3;

/**
 * Native per-op page budgets (`maxLinePage` at `_eventManager+0xa8`,
 * authored by `EventMgr_setTextScript @ 0x3e3fc`). Kept as SEPARATE arms —
 * never collapsed into one number (pack 3's port flattened a four-arm wrap
 * ladder and that is a separate open defect):
 *   - op37/41 (standard `;` box, 0x3e4b8): 5  (`mov r2,#5` @ 0x3e4cc,
 *     `str r2,[r4,#0xa8]` @ 0x3e4d0);
 *   - op42 (popup @ 0x3e588): 3               (`mov r3,#3` @ 0x3e58c);
 *   - op44 (fullscreen-385 @ 0x3e458): 2      (`mov r3,#2` @ 0x3e468);
 *   - op45 (fullscreen-399 @ 0x3e474): `(lcdH - 19) / (rowStride + 7)`
 *     (`sub r3,r3,#0x13 @ 0x3e48c`, `add r1,r1,#7 @ 0x3e4a8`, `bl idiv
 *     0x3e4ac`; rowStride = lineHeight - 5 via the `rowStride + 5` line
 *     advance `HF_DrawTextAnchorH2 @ 0x55360`, so the 16px RoP2 rows give
 *     381/18 = 21 @ 400 and 461/18 = 25 @ 480 — F2/F9: the divisor feed moved
 *     with the pitch, never a hand-set 17/22);
 *   - everything else (dominant op38/39/43): the `EventMgr_initTextBox
 *     0x3a3b8` default 3 (`mov r3,#3` @ 0x3a418).
 */
export const ROP2_DIALOGUE_LINES_PER_OP = Object.freeze({ 37: 5, 41: 5, 42: 3, 44: 2 });
export const ROP2_OP45_HEIGHT_SUB = 19; // #0x13 @0x3e48c
export const ROP2_OP45_STRIDE_ADD = 7; // #7 @0x3e4a8
/** @param {number | null} [op] @param {{ lcdH?: number, lineHeight?: number }} [opts] @returns {number} */
export function rop2DialogueLinesPerPage(op = null, { lcdH = LOGICAL_HEIGHT, lineHeight = ROP2_LINE_PITCH } = {}) {
  if (op === 45) {
    if (!Number.isInteger(lcdH) || lcdH <= ROP2_OP45_HEIGHT_SUB) {
      throw new RangeError(`rop2 dialogue: live lcdH ${String(lcdH)} cannot carry the op45 H-19 numerator (read the device height, never bake)`);
    }
    return Math.trunc((lcdH - ROP2_OP45_HEIGHT_SUB) / ((lineHeight - 5) + ROP2_OP45_STRIDE_ADD));
  }
  if (op === 37 || op === 41) return ROP2_DIALOGUE_LINES_PER_OP[37];
  if (op === 42) return ROP2_DIALOGUE_LINES_PER_OP[42];
  if (op === 44) return ROP2_DIALOGUE_LINES_PER_OP[44];
  return ROP2_DIALOGUE_LINES_PER_PAGE;
}

/**
 * One dialogue page plus whether more remain, resolved through the committed
 * render-layer paging API (src/render/rop2/text.js owns tokenizing/wrap/split;
 * this never re-implements line breaking). `pageIndex` is clamped by
 * `rope2DialoguePage`; a null result means the caller paints its textMissing
 * diagnostic rather than an empty box.
 *
 * F1/F9 feed: `op` + `mode` select BOTH native arms — the `+0xa0` wrap width
 * (`rop2TextBoxWrapWidth` three-arm ladder, `lcdW` LIVE) and the `+0xa8`
 * per-op line budget (`rop2DialogueLinesPerPage`, `lcdH` LIVE for op45) —
 * exactly what `EventMgr_setTextBox @ 0x3c5a4` / `EventMgr_setTextScript
 * 0x3e3fc` author per opcode. An explicit `width`/`linesPerPage` overrides.
 * @param {string} rawText
 * @param {number} [pageIndex]
 * @param {{ op?: number | null, mode?: number | null, linesPerPage?: number | null, width?: number | null, lcdW?: number, lcdH?: number }} [opts]
 * @returns {any}
 */
export function rop2DialoguePageView(rawText, pageIndex = 0, { op = null, mode = null, linesPerPage = null, width = null, lcdW = LOGICAL_WIDTH, lcdH = LOGICAL_HEIGHT } = {}) {
  if (typeof rawText !== 'string' || rawText.length === 0) return null;
  const budget = linesPerPage ?? rop2DialogueLinesPerPage(op, { lcdH });
  const w = width ?? rop2TextBoxWrapWidth(op, { mode, lcdW });
  const layout = layoutRoP2Text(rawText, { width: w, maxLines: budget });
  return rope2DialoguePage(layout, pageIndex);
}

/** Native EventMgr_drawText origin/frame arms needed by the opening path.
 *  mode 2 centres the CURRENT page's (at most five) 16px rows around CY;
 *  mode 4 owns a 50px style-1 popup at CY-48 and centres its ink at CY-35.
 *  All values derive from the live LCD words.
 *  @param {number} mode
 *  @param {any} page
 *  @param {number} [lcdW]
 *  @param {number} [lcdH]
 *  @returns {Readonly<Record<string, any>>} */
export function rop2DialoguePaintGeometry(mode, page, lcdW = LOGICAL_WIDTH, lcdH = LOGICAL_HEIGHT) {
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH) || lcdW <= 0 || lcdH <= 0) {
    throw new RangeError(`rop2 dialogue paint: live LCD required, got ${String(lcdW)}x${String(lcdH)}`);
  }
  const CX = lcdW >> 1;
  const CY = lcdH >> 1;
  if (mode === 2) {
    const lines = Math.max(1, Math.min(5, Array.isArray(page?.lines) ? page.lines.length : 1));
    return Object.freeze({
      mode, align: 'center', x: CX,
      y: CY - Math.floor((ROP2_LINE_PITCH * lines - 5) / 2) + 9,
      lines, frame: null,
    });
  }
  if (mode === 4) {
    return Object.freeze({
      mode, align: 'center', x: CX, y: CY - 35,
      lines: Math.max(1, Array.isArray(page?.lines) ? page.lines.length : 1),
      frame: Object.freeze({ x: 0, y: CY - 48, w: lcdW, h: 50, alphaPct: 60 }),
    });
  }
  return Object.freeze({
    mode, align: 'left', x: 10, y: lcdH - 65,
    lines: Math.max(1, Array.isArray(page?.lines) ? page.lines.length : 1), frame: null,
  });
}

/** What one OK tap does over a live dialogue page: turn the page while one
 *  remains, else close the box (`EventMgr_keyPressedInTextBox @ 0x3d1f8`
 *  closes only at the whole string). The host tap path and the tests share
 *  this so a tap can never skip to the end or close early.
 *  @param {any} view
 *  @returns {'page' | 'close'} */
export function rop2DialogueAdvance(view) {
  return view && view.hasMore ? 'page' : 'close';
}

/**
 * Pure native movieSkip drive over a live VM (no canvas). Arms the game's own
 * skip flag and ticks until the event terminus or an interactive stop,
 * mirroring `EventMgr_movieSkip @ 0x37a5c`: dialogue waits are discarded in the
 * same tick (base `tickSkipping` @ 0x37be8) while selects/popups stop it. A
 * multi-page dialogue is one VM wait, so the skip fast-forwards the WHOLE
 * string at once and can never strand the VM mid-page. Returns the step count
 * and terminal wait for the caller to render.
 * @param {any} session
 * @param {number} [limit]
 * @returns {any}
 */
export function drainSkipDrive(session, limit = 300) {
  if (session.wait !== 'dialogue') throw new Error(`rop2 skip: opening dialogue does not own input (wait=${String(session.wait)})`);
  return driveRoP2MovieSkip(session, { limit, stopOnPace: false });
}

/** Fetch the pack's boot JSON set through the caller's base-bound fetcher. */
/**
 * @param {any} fetchJson
 * @returns {Promise<any>}
 */
async function fetchAll(fetchJson) {
  const [manifestJson, mapsJson, spritesJson, fontJson, contentJson, glyphsJson] = await Promise.all([
    fetchJson('manifest.json'),
    fetchJson('maps.json'),
    fetchJson('sprites.json'),
    fetchJson('font.json'),
    fetchJson('content.json').catch(() => null),
    fetchJson('font-glyphs.json').catch(() => null),
  ]);
  return { manifestJson, mapsJson, spritesJson, fontJson, contentJson, glyphsJson };
}

/**
 * @param {string} hex
 * @returns {Uint8Array}
 */
const hexToBytes = (hex) => {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(hex.substr(i * 2, 2), 16);
  return out;
};

/**
 * @param {any} st
 * @param {any} origin
 * @returns {any}
 */
function buildSceneSpritePlanOpts(st, origin) {
  const { camFx, definitionBytes, childrenOf, held, motionStates, animate, frameCount, session, roomObjectShown, policy } = st;
  const { ox, oy, view } = origin;
  return {
    parseDefinition: /** @param {any} name @returns {any} */ (name) => definitionBytes.get(name) || null,
    containerChildren: /** @param {any} name */ (name) => childrenOf(name).map(/** @param {any} c */ (c) => ({ width: c.width, height: c.height })),
    motionStates: held ? held.motionStates : motionStates, advance: animate && !held, ox, oy, frameCount,
    spriteActions: session.game.spriteMotions ?? null,
    objectMotion: /** @param {any} kind @param {any} i */ (kind, i) => session.game.objMotion?.[`${kind}:${i}`] ?? null,
    reverse: camFx?.reverse ?? 0,
    shakeX: camFx?.shakeX ?? 0,
    shakeY: camFx?.shakeY ?? 0,
    cull: { camX: origin.camX, camY: origin.camY, showW: view.showW, showH: view.showH },
    shown: held ? (held.mapId === held.sceneId ? held.objShow : null) : roomObjectShown(),
    policy: policy ?? session?.patchPolicy ?? null,
  };
}

/**
 * @param {any} rt
 * @param {any} st
 * @param {any} out
 * @returns {Promise<any>}
 */
async function paintRoomBgAndObjects(rt, st, out) {
  const { ctx, clear, loadRecordImage, paintRoomPlans, childCanvas, order } = rt;
  const { paintBg, held, camFx, roomOrigin, paintRoom, animate, frameCount, advanceObserved, stepFgiFrame } = st;
  const bg = await loadRecordImage(paintBg);
  out.bgCanvas = bg.canvas;
  out.dims = { w: bg.canvas.width, h: bg.canvas.height };
  const useHeldCam = held && camFx && held.mapId === held.sceneId && Number.isFinite(camFx.camX);
  const heldCam = held ? (useHeldCam ? camFx : null) : undefined;
  const origin = roomOrigin(out.dims, heldCam);
  const { ox, oy, view } = origin;
  out.roomOx = ox;
  out.roomOy = oy;
  out.camera = { x: origin.camX, y: origin.camY };
  out.showBox = [view.showX, view.showY, view.showW, view.showH];
  out.cameraWords = { x: origin.camX, y: origin.camY, maxX: view.maxCamX, maxY: view.maxCamY };
  clear();
  const reverseOn = Number(Boolean(camFx?.reverse)) !== 0;
  out.bgAudit = paintRoomBackground(ctx, bg.canvas, {
    left: ox + s8(camFx?.shakeX ?? 0), top: oy + s8(camFx?.shakeY ?? 0), clip: out.showBox,
    blend: reverseOn ? 0x11 : null, alpha255: 0xff, whiteFill: reverseOn,
  });
  const plans = planRoomSprites(paintRoom, buildSceneSpritePlanOpts(st, origin));
  if (animate && !held) {
    out.cellsAdvanced = advanceObserved(plans);
    stepFgiFrame(frameCount);
  }
  order.push('mapImg');
  const drawn = await paintRoomPlans(ctx, plans, childCanvas);
  for (const plan of plans) order.push(`obj:${plan.key}`);
  out.spritesDrawn = drawn.spritesDrawn;
  out.partsDrawn = drawn.partsDrawn;
  return origin;
}

/**
 * @param {any} rt
 * @param {any} st
 * @param {any} origin
 * @param {any} out
 * @returns {Promise<any>}
 */
async function paintRoomSceneOverlays(rt, st, origin, out) {
  const { ctx, lcdW, lcdH, loadRecordImage, paintRoomPlans, childCanvas, order } = rt;
  const { session, held, camFx, fgiOptionOn, fgiLive, roomCursorPosition, planRoomCursor, frameOwnerHold } = st;
  const { ox, oy, view } = origin;
  if (fgiOptionOn(session)) {
    order.push('fgi');
    const fgiSt = held ? (held.fgiState ?? fgiLive()) : fgiLive();
    const draws = fgiSt.drawn ?? planRoP2FgiFrame(fgiSt.fgi, {
      optionOn: true, counter: 1, show: out.showBox, blend: session.fgiRgb?.blend ?? 0, alpha: session.fgiRgb?.alpha ?? 0xff,
    }).draws;
    let image = null;
    if (draws.length > 0) {
      try { image = (await loadRecordImage(ROP2_FGI.record(fgiSt.fgi.id))).canvas; } catch { image = null; }
    }
    out.fgiAudit = { ...paintRoP2FgiDraws(ctx, draws, image), id: fgiSt.fgi.id, type: fgiSt.fgi.type, offset: fgiSt.fgi.offset, draws: draws.length };
  }
  if (camFx && (camFx.flashLight & 0xff) !== 0) {
    const pos = roomCursorPosition(held);
    const mask = { cx: pos.x + ox, cy: pos.y + oy, shape: 0, radius: camFx.flashRadius | 0 };
    out.flashAudit = { ...paintMaskShape(ctx, mask, lcdW, lcdH), cx: mask.cx, cy: mask.cy, radius: mask.radius };
    order.push('mask');
  }
  const cursorPlan = planRoomCursor(view, out.camera, camFx, frameOwnerHold, held);
  order.push('cursor');
  if (cursorPlan) {
    const cursorDrawn = await paintRoomPlans(ctx, [cursorPlan], childCanvas);
    out.cursorAudit = {
      bank: cursorPlan.bank, action: cursorPlan.action, dir: cursorPlan.dir, cell: cursorPlan.cell,
      x: cursorPlan.x, y: cursorPlan.y, parts: cursorDrawn.partsDrawn,
    };
  }
}

/**
 * @param {any} rt
 * @param {any} st
 * @returns {Promise<any>}
 */
async function paintRoomSceneLayer(rt, st) {
  const { ctx, lcdW, lcdH, clear } = rt;
  const { mapDeleted, roomHidden, session } = st;
  const out = {
    spritesDrawn: 0, partsDrawn: 0, cellsAdvanced: false, dims: { w: lcdW, h: lcdH },
    camera: null, showBox: null, cameraWords: null, bgCanvas: null, roomOx: 0, roomOy: 0,
    bgAudit: null, cursorAudit: null, flashAudit: null, fgiAudit: null,
  };
  if (mapDeleted) {
    clear();
    paintMapDeleteFill(ctx, session.mapDelete.color, lcdW, lcdH);
    return out;
  }
  if (roomHidden) {
    clear();
    return out;
  }
  const origin = await paintRoomBgAndObjects(rt, st, out);
  await paintRoomSceneOverlays(rt, st, origin, out);
  return out;
}

/** @param {any} rt @param {any} st @returns {Promise<any>} */
async function loadPinLightImage(rt, st) {
  const { loadRecordImage } = rt;
  const { roomHidden, camFx } = st;
  if (roomHidden || (camFx?.state ?? 0) !== 20 || !camFx?.pinArt) return null;
  try {
    const pl = await loadRecordImage('i/IMG_PL');
    return { image: pl.canvas, width: pl.canvas.width, height: pl.canvas.height };
  } catch { /* expected: a missing pin-light record paints no pin light */ return null; }
}

/** @param {any} rt @param {any} st @param {any} pinLight @returns {any} */
function paintCameraFxOverlaysPass(rt, st, pinLight) {
  const { ctx, lcdW, lcdH, order } = rt;
  const { roomHidden, camFx, session, showBox, cameraWords } = st;
  let camFxOverlays = [];
  /** @type {any} */
  let mapFadeAudit = { overlay: 'none', alpha: 0 };
  if (!roomHidden) {
    const activePolicy = rt.policy ?? session?.patchPolicy ?? null;
    const overlayOps = planCameraFxOverlays(camFx, {
      lcdW, lcdH, showBox, camera: cameraWords,
      mapFade: { level: session.mapFade.level, color: session.mapDelete.color },
      pinLight,
    });
    camFxOverlays = overlayOps.map((op) => paintCameraFxOverlay(ctx, op, { policy: activePolicy }));
    for (const op of overlayOps) order.push(`camFx:${op.kind}`);
    mapFadeAudit = camFxOverlays.find((o) => o.overlay === 'fade') ?? mapFadeAudit;
  }
  return { camFxOverlays, mapFadeAudit };
}

/** @param {any} rt @param {any} st @returns {Promise<any>} */
async function paintMapDrawEffectPass(rt, st) {
  const { ctx, paintRoomPlans, childCanvas, order } = rt;
  const { roomHidden, camFx, session, showBox, camera, bgCanvas, roomOx, roomOy, frameOwnerHold, paintRoom, definitionBytes, childrenOf, held, motionStates, frameCount, roomObjectShown } = st;
  /** @type {any} */ let mapDrawAudit = { overlay: 'none', kind: 0, alpha: 0 };
  const mapDrawEffect = frameOwnerHold ? null : session.game.mapDrawEffect;
  if (!roomHidden && mapDrawEffect?.on && bgCanvas) {
    const kind = mapDrawEffect.kind & 0xff;
    const alpha255 = mapDrawEffect.param & 0xff;
    const bgRes = paintRoomBackground(ctx, bgCanvas, { left: roomOx, top: roomOy, clip: showBox, blend: kind, alpha255 });
    const effectPlans = planRoomSprites(paintRoom, {
      parseDefinition: (name) => definitionBytes.get(name) || null,
      containerChildren: /** @param {any} name */ (name) => childrenOf(name).map(/** @param {any} c */ (c) => ({ width: c.width, height: c.height })),
      motionStates: held ? held.motionStates : motionStates, advance: false, ox: roomOx, oy: roomOy,
      frameCount, spriteActions: session.game.spriteMotions ?? null,
      objectMotion: /** @param {any} k @param {any} i */ (k, i) => session.game.objMotion?.[`${k}:${i}`] ?? null,
      shakeX: camFx?.shakeX ?? 0, shakeY: camFx?.shakeY ?? 0, effect: { blend: kind, alpha255 }, effectRedraw: true,
      cull: camera && showBox ? { camX: camera.x, camY: camera.y, showW: showBox[2], showH: showBox[3] } : null,
      shown: held ? (held.mapId === held.sceneId ? held.objShow : null) : roomObjectShown(),
      policy: rt.policy ?? session?.patchPolicy ?? null,
    });
    order.push('mapEffDraw');
    const redrawn = await paintRoomPlans(ctx, effectPlans, childCanvas);
    mapDrawAudit = { overlay: 'mapEffDraw', kind, alpha: alpha255, background: bgRes.background, parts: redrawn.partsDrawn };
  }
  return mapDrawAudit;
}

/** @param {any} rt @param {any} st @returns {Promise<any>} */
async function paintRoomCameraAndMapEffects(rt, st) {
  const pinLight = await loadPinLightImage(rt, st);
  const overlays = paintCameraFxOverlaysPass(rt, st, pinLight);
  const mapDrawAudit = await paintMapDrawEffectPass(rt, st);
  return { camFxOverlays: overlays.camFxOverlays, mapFadeAudit: overlays.mapFadeAudit, mapDrawAudit };
}

/**
 * @param {any} fxPlans
 * @param {any} childrenOf
 * @param {any} childCanvas
 * @param {any} trackedImage
 * @returns {Promise<any>}
 */
async function preloadEffectPlans(fxPlans, childrenOf, childCanvas, trackedImage) {
  for (const plan of fxPlans) {
    if (plan.skipped) continue;
    const children = childrenOf(effectImageRecordName(plan.id));
    for (const part of plan.parts) {
      const meta = children[part.child];
      if (!meta || childCanvas.has(meta.id)) continue;
      childCanvas.set(meta.id, await trackedImage(meta.src, meta.format));
    }
  }
}

/**
 * @param {any} rt
 * @param {any} st
 * @returns {Promise<any>}
 */
async function paintEventSkyAndEffects(rt, st) {
  const { ctx, lcdW, lcdH, loadRecordImage, recordDims, childrenOf, evtSprResolver, trackedImage, childCanvas, order } = rt;
  const { eventFrame, frameOwnerHold, session } = st;
  let skyAudit = null;
  let skyGate = false;
  if (eventFrame && (session.sky?.loaded ?? 0) !== 0 && session.sky.drawn) {
    const sky0 = recordDims('i/IMG_SKY_0');
    const sky1 = recordDims('i/IMG_SKY_1');
    if (sky0 && sky1) {
      const ops = planRoP2SkyDraw(session.sky.drawn, { lcdW, lcdH, sky0, sky1 });
      let images = {};
      try {
        images = {
          sky0: (await loadRecordImage('i/IMG_SKY_0')).canvas,
          sky1: (await loadRecordImage('i/IMG_SKY_1')).canvas,
        };
      } catch { images = {}; }
      skyAudit = { ...paintRoP2SkyOps(ctx, ops, images), phase: session.sky.drawn.phase, counter: session.sky.drawn.counter };
      order.push('sky');
    }
    skyGate = (session.sky.phase & 0xff) <= 2;
  }
  const activePolicy = rt.policy ?? session?.patchPolicy ?? null;
  const makeSlotOpts = /** @type {(passIndex: any) => any} */ ((passIndex) => ({
    definition: /** @param {any} id */ (id) => evtSprResolver.definition(id),
    childMeta: /** @param {any} id */ (id) => childrenOf(effectImageRecordName(id)),
    lcdW, lcdH, maxFrame: /** @param {any} id @param {any} mot */ (id, mot) => evtSprResolver.maxFrame(id, mot), passIndex, policy: activePolicy,
  }));
  const resolveChild = /** @type {(plan: any, child: any) => any} */ ((plan, child) => {
    const meta = childrenOf(effectImageRecordName(plan.id))[child];
    return meta ? (childCanvas.get(meta.id) ?? null) : null;
  });
  const fxPlans = planEffectSlots(frameOwnerHold ? [] : session.evtSpr, makeSlotOpts(0));
  const fxPainted = skyGate ? [] : fxPlans;
  await preloadEffectPlans(fxPainted, childrenOf, childCanvas, trackedImage);
  const fxAudit = paintEffectSlots(ctx, fxPainted, resolveChild);
  const isTalk = !frameOwnerHold && (typeof session.isTalkState === 'function' ? session.isTalkState() : false);
  if (isTalk && !skyGate) {
    const fxPlans1 = planEffectSlots(session.evtSpr, makeSlotOpts(1));
    if (fxPlans1.length > 0) {
      await preloadEffectPlans(fxPlans1, childrenOf, childCanvas, trackedImage);
      paintEffectSlots(ctx, fxPlans1, resolveChild);
    }
  }
  return { skyAudit, skyGate, fxAudit };
}

/**
 * @param {any} rt
 * @param {any} bannerStep
 * @param {any} paintRoom
 * @returns {Promise<any>}
 */
async function prepareTitleBanner(rt, bannerStep, paintRoom) {
  if (bannerStep < 0 || bannerStep > ROP2_TITLE_BANNER.lastPaint) return null;
  const { ctx, lcdW, lcdH, childCanvas, content, childrenOf, trackedImage, fontRenderable, glyphFont, order } = rt;
  const bannerRoomTitle = content?.roomTitleByMap?.get(paintRoom?.id)?.name ?? null;
  const miniMapIdx = s8(paintRoom?.header?.b7 ?? 0);
  const bannerOps = describeRoP2TitleBannerDraw({
    step: bannerStep,
    miniMapIdx,
    roomTitle: bannerRoomTitle,
    lcd: { W: lcdW, H: lcdH },
  });
  const gtMetas = childrenOf(ROP2_TITLE_BANNER.record);
  /** @type {any[]} */ const gtBank = [];
  for (const op of bannerOps) {
    if ((op.kind === 'effect' || op.kind === 'gbm') && gtBank[op.child] === undefined) {
      const meta = gtMetas[op.child] ?? null;
      if (meta && !childCanvas.has(meta.id)) childCanvas.set(meta.id, await trackedImage(meta.src, meta.format));
      gtBank[op.child] = meta ? (childCanvas.get(meta.id) ?? null) : null;
    }
  }
  return () => {
    const bannerOut = paintRoP2TitleBanner(ctx, /** @type {any} */ (bannerOps), {
      banks: { [ROP2_TITLE_BANNER.record]: gtBank },
      font: (fontRenderable && glyphFont) ? { font: glyphFont, layout: layoutRoP2Text, drawPage: drawRoP2Page } : null,
    });
    order.push('title');
    return { step: bannerStep, variant: rop2TitleBannerVariant(miniMapIdx), roomTitle: bannerRoomTitle, ...bannerOut };
  };
}

/**
 * @param {any} rt
 * @param {any} eventFrame
 * @param {any} skyGate
 * @param {any} focusLine
 * @returns {Promise<any>}
 */
async function prepareFocusLineOverlay(rt, eventFrame, skyGate, focusLine) {
  if (!eventFrame || skyGate || !focusLine?.active) return null;
  const { ctx, lcdW, lcdH, childCanvas, childrenOf, trackedImage, focusLineResolver, order } = rt;
  const focusPlan = planFocusLine(focusLine, {
    definition: () => focusLineResolver.definition(),
    childMeta: () => childrenOf(FOCUS_LINE_IMAGE),
    lcdW, lcdH,
  });
  if (focusPlan.skipped) return () => ({ painted: false, skipped: focusPlan.skipped, parts: 0 });
  const children = childrenOf(FOCUS_LINE_IMAGE);
  for (const part of focusPlan.parts) {
    const meta = children[part.child];
    if (!meta || childCanvas.has(meta.id)) continue;
    childCanvas.set(meta.id, await trackedImage(meta.src, meta.format));
  }
  return () => {
    const audit = paintFocusLine(ctx, focusPlan, /** @type {(_plan: any, child: any) => any} */ ((_plan, child) => {
      const meta = children[child];
      return meta ? (childCanvas.get(meta.id) ?? null) : null;
    }));
    order.push('focusLine');
    return audit;
  };
}

/**
 * @param {any} rt
 * @param {any} st
 * @returns {any}
 */
function applyPostRoomScreenFx(rt, st) {
  const { ctx, lcdW, lcdH, makeTempCanvas } = rt;
  const { frameOwnerHold, skyGate, ptone, session } = st;
  /** @type {any} */ let ptoneAudit = { overlay: 'none', alpha: 0 };
  if (!frameOwnerHold && session.ptone.on !== 0 && !skyGate) {
    if (ptone) {
      ptoneAudit = paintRoP2PTone(ctx, session.ptone, lcdW, lcdH);
    } else {
      const level = session.ptone.level & 0xff;
      ptoneAudit = { overlay: 'fade', color: session.ptone.color >>> 0, alpha: level / 100, mode: session.ptone.mode & 0xff, w: lcdW, h: lcdH };
    }
  }
  let mosaicAudit = { overlay: 'none', level: 0 };
  const mosaicLevel = (frameOwnerHold || skyGate) ? 0 : session.mosaic.level & 0xff;
  if (mosaicLevel !== 0 && ptone) {
    const exactLcd = typeof ctx.getImageData === 'function' && typeof ctx.putImageData === 'function';
    mosaicAudit = typeof document === 'undefined' && !exactLcd
      ? { overlay: 'mosaic-skipped-no-canvas', level: mosaicLevel }
      : paintMosaicOverlay(ctx, mosaicLevel, lcdW, lcdH, makeTempCanvas, /** @type {(lo: any, hi: any) => any} */ ((lo, hi) => session.rng(lo, hi)));
  }
  return { ptoneAudit, mosaicAudit };
}

/**
 * @param {any} held
 * @param {any} camFx
 * @param {any} liveSession
 * @param {any} session
 * @param {any} makeHeldSession
 * @returns {any}
 */
function advanceHeldCursorSession(held, camFx, liveSession, session, makeHeldSession) {
  if (held?.phase !== 'cursor') return session;
  const postSnap = held.postCursor;
  if (postSnap && postSnap.mapId === held.mapId) {
    if (camFx && postSnap.camFx) Object.assign(camFx, postSnap.camFx);
    return makeHeldSession(postSnap, true);
  }
  if (!postSnap && liveSession.mapId === held.mapId) {
    if (camFx && liveSession.camFx) Object.assign(camFx, liveSession.camFx);
    return liveSession;
  }
  return session;
}

/**
 * @param {any} deps
 * @returns {Promise<any>}
 */
async function paintGameFrameChrome(deps) {
  const { gameFrame, frameOwnerHold, session, held, situ, paintDrawUI, paintSoftkeyBand, paintGameSituation, paintActorBadge } = deps;
  const queueEmpty = !(Array.isArray(session.funcQueue) && session.funcQueue.length > 0);
  const idleSession = session.wait === null && session.selectRetiredThisFrame !== true && queueEmpty;
  const idleOwner = gameFrame && (frameOwnerHold || idleSession);
  const drawUI = idleOwner ? await paintDrawUI() : null;
  const hudBand = gameFrame ? await paintSoftkeyBand(frameOwnerHold, session) : { owner: 'quickmenu-none' };
  const situVal = held?.phase === 'timer' ? held.situ : (held?.postCursor?.situ ?? situ);
  const situation = idleOwner ? await paintGameSituation(situVal) : null;
  const actorBadge = idleOwner ? await paintActorBadge(session.game) : null;
  return { drawUI, hudBand, situation, actorBadge };
}

/** EventMgr_drawTextFrame SKIP soft label (mode <= 1 flag box @ 0x3cc58,
 *  painted after the DSC sheet @ 0x3ca88..0x3cab4; position LIVE:
 *  (_lcdG[0x4c]-29, _lcdG[0x4e]-8) @ 0x3ca94-0x3cab4). The room pass defers
 *  it to paintDialogue; only the textFrame pass blits here. */
/**
 * @param {any} ctx
 * @param {any} art
 * @param {any} dialogue
 * @param {any} phase
 * @param {any} descriptor
 * @returns {any}
 */
function paintDialogueSkipLabel(ctx, art, dialogue, phase, descriptor) {
  const mode = Number.isInteger(dialogue.mode) ? dialogue.mode : 0;
  if (mode > 1) return { owner: 'event-none', skipLabel: null, gated: 'flag-0' };
  const label = descriptor.skipLabel;
  const pos = typeof label.at === 'function'
    ? label.at(ctx.canvas?.width ?? LOGICAL_WIDTH, ctx.canvas?.height ?? LOGICAL_HEIGHT)
    : { x: label.x, y: label.y };
  const image = art.get(label.child);
  const [x, y] = applyAnchor(pos.x, pos.y, image.width, image.height, label.anchor);
  if (phase === 'textFrame') blitRop2Image(ctx, image, x, y);
  return {
    owner: 'event-skip',
    skipLabel: { child: label.child, x: Math.round(x), y: Math.round(y), w: image.width, h: image.height },
    painted: phase === 'textFrame' ? 'textFrame' : 'deferred',
  };
}

/** Bottom softkey band repaint: drawUIBack kind2 fill (@ 0x444a0) + the five
 *  kind1 quick icons with rounded backings (@ 0x44624..0x446b8, alpha 0x64) +
 *  child 12 MENU label (@ 0x444c4). The band/row/label words are LIVE
 *  (_lcdG[0x4c]/[0x4e]/[0x48] via GameFrame_drawUIBack kind2
 *  0x4446c-@ 0x444c4 and drawGameBotUI @ 0x44be4-@ 0x44bf4) — the canvas device
 *  IS _lcdG here; the descriptor's numbers are the 240x400 reference instance
 *  (audit hud-band-device-baked, D4's pattern). `paintRoundedBacking` is the
 *  createRoP2Boot-scoped DM_FillRoundRectRGB wrapper, passed in. */
/**
 * @param {any} ctx
 * @param {any} art
 * @param {any} isSelect
 * @param {any} paint
 * @param {any} phase
 * @param {any} paintRoundedBacking
 * @returns {any}
 */
function paintSoftkeyBandHud(ctx, art, isSelect, paint, phase, paintRoundedBacking) {
  const bandW = ctx.canvas?.width ?? LOGICAL_WIDTH;
  const bandH = ctx.canvas?.height ?? LOGICAL_HEIGHT;
  const fill = rop2HudBandFill(bandW, bandH);
  if (paint) {
    // drawUIBack kind2 @0x444a0: DM_FillRectAlphaRGB PERCENT 0x50, 565-exact
    dmFillRectAlphaRGB(ctx, fill.x, fill.y, fill.w, fill.h, Math.round(fill.alpha * 100), fill.rgb);
  }
  const icons = [];
  if (!isSelect) {
    const row = rop2HudQuickRow(bandW, bandH);
    for (let k = 0; k < row.count; k += 1) {
      const x = row.x0 + row.pitch * k;
      const b = row.backing;
      paintRoundedBacking(ctx, { x: x + b.dx, y: row.y + b.dy, size: b.size, radius: b.radius, alpha: b.alpha, rgb: b.rgb });
      const image = art.get(row.childFirst + k);
      blitRop2Image(ctx, image, x + row.icon.dx, row.y + row.icon.dy, { alpha255: Math.round(row.icon.alpha * 255) });
      icons.push({ child: row.childFirst + k, x: x + row.icon.dx, y: row.y + row.icon.dy, w: image.width, h: image.height });
    }
  }
  const label = rop2HudMenuLabelAt(bandW, bandH);
  const image = art.get(label.child);
  const [mx, my] = applyAnchor(label.x, label.y, image.width, image.height, label.anchor);
  if (paint) blitRop2Image(ctx, image, mx, my);
  return {
    owner: isSelect ? 'select-menu' : 'idle',
    fill: { x: fill.x, y: fill.y, w: fill.w, h: fill.h },
    icons,
    menuLabel: { child: label.child, x: Math.round(mx), y: Math.round(my), w: image.width, h: image.height },
    painted: paint ? phase : 'deferred',
  };
}

/**
 * @param {any} frameOwnerHold
 * @param {any} session
 * @returns {any}
 */
function resolveRoomEventFrameFlag(frameOwnerHold, session) {
  if (frameOwnerHold) return false;
  return session.wait !== null || (Array.isArray(session.funcQueue) && session.funcQueue.length > 0);
}

/**
 * @param {any} visual
 * @param {any} refreshed
 * @param {any} [opts]
 * @returns {any}
 */
function applyRefreshCursorVisual(visual, refreshed, opts = {}) {
  const { doors = [], keyLatch = null, dir = null, noteStepDir, policy: activePolicy = null } = opts;
  // Approved ROP2-B17 (S05-R7-01, ROP1-B14 analog): record current movement direction into lastDir BEFORE cursorSetBefore restores saved motion.
  if (!refreshed.objectOnly && Number.isInteger(dir) && dir >= 0 && dir <= 3
    && applyRoP2Patch(activePolicy, 'ROP2-B17', 'Cursor_moveAndCheck:record-lastDir-before-restore', { prevDir: visual.lastDir, dir })) {
    visual = noteStepDir(dir, visual);
  }
  const afterRefresh = cursorVisualAfterRefreshRoP2(visual, refreshed, doors, keyLatch, { policy: activePolicy });
  const nextVisual = refreshed.objectOnly ? afterRefresh : cursorVisualMoveRoP2(afterRefresh);
  if (!refreshed.objectOnly) return noteStepDir(dir, nextVisual);
  return nextVisual;
}

/**
 * @param {any} vis
 * @returns {any}
 */
function cursorRenderKeys(vis) {
  if (!vis) return null;
  const bank = vis.type === 2 ? 1 : 0;
  const action = vis.motion + (bank === 0 && vis.hover ? 4 : 0);
  return { bank, action };
}

/**
 * @param {any} live
 * @param {any} visual
 * @param {any} opts
 * @returns {any}
 */
function isCursorVisualUnchanged(live, visual, { sceneId, x, y, newKeys }) {
  if (!live?.visual || live.sceneId !== sceneId) return false;
  if (live.x !== (x | 0) || live.y !== (y | 0)) return false;
  const liveKeys = cursorRenderKeys(live.visual);
  if (liveKeys.bank !== newKeys.bank || liveKeys.action !== newKeys.action) return false;
  if (Boolean(live.visual.hover) !== Boolean(visual.hover)) return false;
  if (live.visual.type !== visual.type || live.visual.motion !== visual.motion || live.visual.dir !== visual.dir) return false;
  return live.visual.cells[liveKeys.bank] === visual.cells[newKeys.bank];
}

/**
 * @param {any} live
 * @param {any} prevVis
 * @param {any} sceneId
 * @param {any} verb
 * @param {any} opts
 * @returns {any}
 */
function pickInitialRoomCursorVisual(live, prevVis, sceneId, verb, { halfToggle, lastDir }) {
  const carryHalf = prevVis?.halfToggle ?? halfToggle;
  if (live && live.sceneId === sceneId && verb !== 'init') {
    return { visual: live.visual, initialized: false };
  }
  const fresh = cursorVisualInitRoP2(carryHalf);
  return {
    visual: { ...fresh, lastDir, halfToggle: carryHalf },
    initialized: true,
  };
}

/**
 * @param {any} live
 * @param {any} sceneId
 * @param {any} verb
 * @param {any} visual
 * @param {any} opts
 * @returns {any}
 */
function computeRoomCursorDrawState(live, sceneId, verb, visual, { x, y, cursorDrawnCell }) {
  const newKeys = cursorRenderKeys(visual);
  const unchanged = isCursorVisualUnchanged(live, visual, { sceneId, x, y, newKeys });
  const preserveDraw = (verb === 'refresh' || verb === 'touchGate') && unchanged;
  if (preserveDraw) return { draw: live.draw, drawOverlay: live.drawOverlay };
  if (verb !== 'refresh' || !live || live.sceneId !== sceneId) return { draw: null, drawOverlay: null };
  const recomputedCell = cursorDrawnCell(newKeys.bank, newKeys.action, visual.dir, visual.cells[newKeys.bank]);
  const draw = { bank: newKeys.bank, action: newKeys.action, dir: visual.dir, cell: recomputedCell };
  const drawOverlay = visual.type === 1 && visual.hover
    ? { bank: 0, action: 8, dir: 0, cell: cursorDrawnCell(0, 8, 0, visual.cells[0]) }
    : null;
  return { draw, drawOverlay };
}

/**
 * @param {any} visual
 * @param {any} opts
 * @returns {any}
 */
function resolveRoomCursorVisual(visual, opts) {
  const { verb, refreshed, doors, keyLatch, dir, motion, noteStepDir, activePolicy } = opts;
  if (verb === 'refresh' && refreshed) {
    return applyRefreshCursorVisual(visual, refreshed, { doors, keyLatch, dir, noteStepDir, policy: activePolicy });
  }
  if (verb === 'touchGate') return cursorVisualMoveRoP2(visual);
  if (verb === 'press') return cursorVisualPressRoP2(visual); // a set [+0x21] latch swallows it (@0x30c48)
  if (verb === 'okDone') return cursorVisualOkDoneRoP2(visual);
  // Held keys (Cursor_moveAndCheck @0x31c94 setCursorMot(100, 2|3, dir)) and
  // their release (GameFrame_KeyReleased @0x45068). moveAndCheck returns
  // before any setCursorMot while the OK motion plays (@0x31cc8).
  if (verb === 'motion' && motion && !cursorOkMotionBusyRoP2(visual)) {
    return noteStepDir(motion.dir, cursorSetMotRoP2(visual, 100, motion.act, motion.dir));
  }
  if (verb === 'release') return cursorVisualReleaseRoP2(visual);
  return visual;
}

/**
 * @param {any} tb
 * @param {any} session
 * @param {any} activePolicy
 * @returns {any}
 */
function resetClosedSelectBoxIfNative(tb, session, activePolicy) {
  // ORIGINAL-BUG P2-S10-R4-V01 (gated under Approved ROP2-B20): EventMgr_tickMovie @0x3dfb8 select arm unconditionally calls EventMgr_tickTextBox @0x3dfc4 during fade, which remeasures closed textId=-1 and resets pageLen +0x8c and cursor to 0 (@0x3d178/@0x3d1a0)
  if (session.wait !== 'select') return;
  if (applyRoP2Patch(activePolicy, 'ROP2-B20', 'EventMgr_tickMovie:skip-closed-textbox-tick', { wait: session.wait })) return;
  tb.pageLen = 0;
  tb.cursor = 0;
}

/**
 * @param {any} rt
 * @param {any} result
 * @param {any} opts
 * @returns {any}
 */
function finalizePostChromeOverlays(rt, result, opts) {
  const { deferTitleBanner, paintBannerFn, paintFocusFn, frameOwnerHold, skyGate, ptone, session } = opts;
  const deferringBanner = deferTitleBanner && paintBannerFn !== null;
  if (!deferringBanner) {
    if (paintBannerFn) result.title = paintBannerFn();
    if (paintFocusFn) result.focus = paintFocusFn();
    const post = applyPostRoomScreenFx(rt, { frameOwnerHold, skyGate, ptone, session });
    result.ptone = post.ptoneAudit;
    result.mosaic = post.mosaicAudit;
    return result;
  }
  if (!ptone) {
    result.ptone = applyPostRoomScreenFx(rt, { frameOwnerHold, skyGate, ptone: false, session }).ptoneAudit;
  }
  let deferredRan = false;
  /** @type {any} */ let deferredOut = null;
  result.deferredTitleBanner = () => {
    if (deferredRan) return deferredOut;
    deferredRan = true;
    result.title = paintBannerFn();
    if (paintFocusFn) result.focus = paintFocusFn();
    if (ptone) {
      const post = applyPostRoomScreenFx(rt, { frameOwnerHold, skyGate, ptone: true, session });
      result.ptone = post.ptoneAudit;
      result.mosaic = post.mosaicAudit;
    }
    deferredOut = { title: result.title, focus: result.focus, ptone: result.ptone, mosaic: result.mosaic };
    return deferredOut;
  };
  return result;
}

/**
 * @param {any} tb
 * @param {any} revealed
 * @returns {any}
 */
function previewDialogueBox(tb, revealed) {
  if (!Number.isInteger(revealed)) return tb;
  // explicit oracle override: the first `revealed` glyphs of the page
  const box = { ...tb };
  const walk = rop2DrawWalk(tb.raw, /** @type {any} */ ({ start: tb.pageStart, end: tb.pageStart + tb.pageLen, width: tb.width, pauseSkip: Infinity }));
  const g = walk.glyphs[Math.min(walk.glyphs.length, Math.max(0, revealed)) - 1];
  const gBytes = g && g.char.charCodeAt(0) > 0x7f ? 2 : 1;
  box.cursor = revealed <= 0 ? 0 : (g ? Math.min(tb.pageLen, g.rawIndex + gBytes - tb.pageStart) : tb.pageLen);
  if (revealed >= walk.glyphs.length) box.cursor = tb.pageLen;
  box.pauseSkip = Number.MAX_SAFE_INTEGER;
  return box;
}

/**
 * @param {any} session
 * @param {any} live
 * @returns {any}
 */
function ending15TitleMatches(session, live) {
  return Boolean(live) && session.mapId === 92 && live.opcode === 42 && live.mode === 8 && live.textId === 78
    && Boolean(session.mapDelete?.on) && ((session.mapDelete.color >>> 0) & 0x00ffffff) === 0x00ffffff;
}

/**
 * @param {any} session
 * @param {any} live
 * @param {any} glyphs
 * @param {any} policy
 * @returns {any}
 */
function ending15TitleContrast(session, live, glyphs, policy) {
  // Approved ROP2-B26 (P2-24): only this live ending-15 title on the white
  // mapDelete fill repaints its white suffix black; the orange number stays.
  if (!ending15TitleMatches(session, live)) return false;
  if (!glyphs.some(/** @type {(g: any) => any} */ ((g) => g.color === '#ffffff' && g.char !== ' '))) return false;
  return applyRoP2Patch(policy, 'ROP2-B26', 'EventMgr_drawText:ending15-title-contrast', {
    mapId: session.mapId, opcode: live.opcode, mode: live.mode, textId: live.textId,
  });
}

/**
 * @param {any} view
 * @returns {any}
 */
function dialoguePaintView({ tb, plan, dsc, drawn, marker, chrome, face, nameBox, closeup }) {
  return {
    drawn, pageIndex: tb.page, pageCount: rop2TextBoxPageCount(tb.raw, tb.width, tb.maxLines), hasMore: tb.pageStart + tb.pageLen < tb.total,
    dsc, marker, revealed: drawn, revealComplete: !plan.proceeding, glyphs: rop2GlyphCount(tb.raw, tb.pageStart, tb.pageStart + tb.pageLen, tb.width),
    paused: tb.pauseState === 1, flag: plan.flag, chrome,
    face, nameBox, closeup,
    origin: {
      x: plan.text.x, y: plan.text.y, align: ['left', 'center', 'right'][plan.text.anchor],
      lines: plan.lines,
    },
    popup: plan.popup ? { x: plan.popup.x, y: plan.popup.y, w: plan.popup.w, h: plan.popup.h, alphaPct: plan.popup.alphaPct } : null,
    color: plan.color ?? '#ffffff',
    penColor: plan.penColor ?? plan.color ?? '#ffffff',
  };
}

/**
 * @param {any} session
 * @param {any} dialogueBox
 * @param {any} live
 * @returns {any}
 */
function dialoguePaintDsc(session, dialogueBox, live) {
  const liveDsc = Number.isInteger(session.textDsc) ? session.textDsc : 0; // _eventManager+0xbe
  return live && dialogueBox.frameDscOwner === live && dialogueBox.frameDscAfter === liveDsc
    ? dialogueBox.frameDsc
    : liveDsc;
}

/**
 * @param {any} renderer
 * @returns {any}
 */
function createMosaicTempFactory(renderer) {
  // One reused temp canvas for the mosaic down/up scale (DM_ProdLcdMosaic
  // reads the LCD; the port scales through here instead). On the fb565
  // renderer the temp is an Rop2Fb565 (zero DOM canvas); other renderers
  // keep the DOM canvas. DOM-guarded: node lanes never paint, so they
  // never reach for document.
  /** @type {any} */ let mosaicTemp = null;
  /** @type {any} */ let mosaicFb = null;
  /** @type {any} */ let mosaicFbCtx = null;
  /**
   * @param {number} w
   * @param {number} h
   * @returns {any}
   */
  function makeTempCanvas(w, h) {
    if (renderer?.fb?.kind === 'rop2-fb565') {
      if (!mosaicFb || mosaicFb.width !== w || mosaicFb.height !== h) {
        mosaicFb = new Rop2Fb565(w, h);
        mosaicFbCtx = createRop2Fb565ContextShim(mosaicFb);
      }
      return { canvas: mosaicFb, ctx: mosaicFbCtx };
    }
    if (typeof document === 'undefined') throw new Error('rop2 boot: mosaic needs a DOM canvas');
    if (!mosaicTemp) mosaicTemp = document.createElement('canvas');
    mosaicTemp.width = w;
    mosaicTemp.height = h;
    return { canvas: mosaicTemp, ctx: mosaicTemp.getContext('2d', { willReadFrequently: true }) };
  }
  makeTempCanvas.dispose = () => {
    if (mosaicTemp) {
      releaseDrawable(mosaicTemp);
      mosaicTemp = null;
    }
  };
  return makeTempCanvas;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} containerName
 * @returns {any}
 */
function childrenOfImpl(S, containerName) {
  const { containerChildren, manifest } = S;
  if (containerChildren.has(containerName)) return containerChildren.get(containerName);
  const record = manifest.recordByName.get(containerName);
  const list = (record?.imageIds || []).map(/** @type {(id: any) => any} */ ((id) => {
    const img = manifest.imageById.get(id);
    return img ? { id, src: img.src, width: img.width, height: img.height, format: img.format } : null;
  })).filter(Boolean);
  containerChildren.set(containerName, list);
  return list;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} name
 * @returns {any}
 */
function parseEvtDefinitionImpl(S, name) {
  const { definitionBytes, parsedEvtDefs } = S;
  if (parsedEvtDefs.has(name)) return parsedEvtDefs.get(name);
  const bytes = definitionBytes.get(name);
  const record = bytes ? parseSpriteRecord(bytes, name) : null;
  parsedEvtDefs.set(name, record);
  return record;
}

/**
 * @param {RoP2BootHostState} S
 * @param {string} name
 * @returns {{ w: number, h: number } | null}
 */
function recordDimsImpl(S, name) {
  const { manifest } = S;
  const rec = manifest.recordByName.get(name);
  const img = rec ? manifest.imageById.get((rec.imageIds || [])[0]) : null;
  return img ? { w: img.width, h: img.height } : null;
}

/** @param {RoP2BootHostState} S @returns {number | null} */
function mainFrameWordImpl(S) {
  const { session } = S;
  return Number.isInteger(session?.gameFrameCount) ? (session.gameFrameCount | 0) : null;
}

/** @param {RoP2BootHostState} S @returns {any} */
function canvasImpl(S) {
  return S.renderer.ctx;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} plans
 * @returns {any}
 */
function advanceObservedImpl(S, plans) {
  let advanced = false;
  const next = new Map();
  for (const plan of plans) {
    next.set(plan.key, plan.drawnCell);
    if (S.roomDrawnCells.get(plan.key) !== plan.drawnCell) advanced = true;
  }
  S.roomDrawnCells = next;
  return advanced;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} src
 * @param {any} format
 * @returns {any}
 */
function trackedImageImpl(S, src, format) {
  const { renderer, trackedArtLoads } = S;
  // A cached entry is either resolved or already tracked by this set.
  let cached = null;
  try { cached = renderer.cache?.get?.(`${src}`) ?? null; } catch { cached = null; }
  if (cached) return cached;
  const load = renderer.loadImage(src, format);
  trackedArtLoads.add(load);
  load.then(() => trackedArtLoads.delete(load), () => trackedArtLoads.delete(load));
  return load;
}

/** True while the loaded scene has no completed room paint (P2HL-1) or a
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  render-required image of the current in-scene phase is still loading. */
function isScenePaintPendingImpl(S) {
  const { session, trackedArtLoads } = S;
  return session.mapId !== S.paintedSceneId || trackedArtLoads.size > 0;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} [sceneId]
 * @returns {any}
 */
function hasPaintedSceneImpl(S, sceneId = S.session.mapId) {
  return S.paintedSceneId === sceneId;
}

// Stale-completion guard: capture the LIVE scene scope before an async
// paint/prime wait and recheck it on settle. Comparing live-before vs
// live-after (not the held paintId vs the live map) preserves
// frameOwnerHold semantics for a held paint of an earlier scene.
/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function capturePaintScopeImpl(S) {
  const { session } = S;
  return { mapId: session.mapId, gen: session.loaderGeneration ?? null, sceneId: S.currentSceneId };
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} scope
 * @returns {any}
 */
function paintScopeIsCurrentImpl(S, scope) {
  const { session } = S;
  return scope.mapId === session.mapId
    && scope.gen === (session.loaderGeneration ?? null)
    && scope.sceneId === S.currentSceneId;
}

/** Start the image loads the CURRENT event/camera phase needs (idempotent:
 *  the renderer cache returns the same promise). Called by the host right
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  after a VM tick so the gate closes before the next logical frame. */
function primeFrameArtImpl(S) {
  const { childrenOf, manifest, session, trackedImage } = S;
  const image = /** @type {(meta: any) => any} */ ((meta) => { if (meta) void trackedImage(meta.src, meta.format).catch(() => null); });
  const recordImage = /** @type {(name: any) => any} */ ((name) => {
    const rec = manifest.recordByName.get(name);
    const img = rec ? manifest.imageById.get((rec.imageIds || [])[0]) : null;
    if (img) image(img);
  });
  // EventMgr_loadSkyImg @0x3e288: both sky images finish before loaded=1.
  if ((session.sky?.loaded ?? 0) !== 0) { recordImage('i/IMG_SKY_0'); recordImage('i/IMG_SKY_1'); }
  // Map_setPinLight @0x5d398 -> Map_loadPinLight @0x5d368 (i/IMG_PL).
  if ((session.camFx?.state ?? 0) === 20 && session.camFx?.pinArt) recordImage('i/IMG_PL');
  // EventMgr_loadFocusLine @0x3bde8: SP_loadSpResS stages i/IMG_CCTR first.
  if (session.focusLine?.active) for (const meta of childrenOf(FOCUS_LINE_IMAGE)) image(meta);
  // EventMgr_loadEvtSpr @0x3e7b4: Gbm_CreateImage/SP_loadSprite before the
  // slot bytes and the loaded count are published.
  for (const slot of session.evtSpr ?? []) {
    if (!slot?.loaded) continue;
    for (const meta of childrenOf(effectImageRecordName(slot.id))) image(meta);
  }
  // GameFrame_loadTitleImg @0x442fc: the op48 bank exists before the
  // banner frame loop starts.
  if ((session.game?.titleBannerStep ?? -1) >= 0) for (const meta of childrenOf(ROP2_TITLE_BANNER.record)) image(meta);
}

/** G1: follow an IN-ENGINE transition (op46 @ 0x3f084 → base postDrain →
 *  enterMap): the VM owns the map change; the renderer re-anchors to the
 *  new scene's room core + background and re-allocates motion banks (the
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  loader frame `GameFrame_changeLoadRes @ 0x44c2c` counterpart). */
function syncSceneFromVmImpl(S) {
  const { scenario, session } = S;
  const id = session.mapId;
  if (!Number.isInteger(id)) return;
  // S03-04: Map_loadMap @0x60f60 / Objects_loadObject @0x6dbb4 resets object
  // animation cells even for same-scene reloads. Invalidate on camFx / loaderGeneration.
  const sameScene = id === S.currentSceneId;
  const sameCamFx = session.camFx && session.camFx === S.currentCamFx;
  const sameGen = session.loaderGeneration != null && session.loaderGeneration === S.currentLoaderGen;
  if (sameScene && sameCamFx && (session.loaderGeneration == null || sameGen)) return;
  const scene = scenario.byScene.get(id);
  if (!scene) return;
  S.currentSceneId = id;
  S.currentCamFx = session.camFx ?? null;
  S.currentLoaderGen = session.loaderGeneration ?? null;
  S.currentRoom = scene;
  S.currentBg = backgroundName(/** @type {any} */ (rop2SceneBackdropId(scene)));
  S.motionStates = new Map();
  S.roomDrawnCells = new Map(); // placements/keys are per-map; the drawn-cell ledger starts fresh
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} closeupId
 * @returns {Promise<any>}
 */
async function ensureDialogueCloseUpArtImpl(S, closeupId) {
  const { childrenOf, dialogueCloseUpArt, dialogueCloseUpLoads, renderer } = S;
  if (!Number.isInteger(closeupId)) return null;
  if (dialogueCloseUpArt.has(closeupId)) return dialogueCloseUpArt.get(closeupId);
  if (dialogueCloseUpLoads.has(closeupId)) return dialogueCloseUpLoads.get(closeupId);
  const load = (async () => {
    const child = childrenOf(rop2CloseUpRecordName(closeupId))[0];
    if (!child) return null; // no record: native GM_LoadImage fails, guard stays 0
    const img = await renderer.loadImage(child.src, child.format);
    dialogueCloseUpArt.set(closeupId, img);
    dialogueCloseUpLoads.delete(closeupId);
    return img;
  })().catch((error) => {
    dialogueCloseUpLoads.delete(closeupId);
    throw error;
  });
  dialogueCloseUpLoads.set(closeupId, load);
  return load;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} [dialogue]
 * @returns {Promise<any>}
 */
async function ensureDialogueArtImpl(S, dialogue = S.session.dialogue) {
  const { ensureDialogueCloseUpArt, ensureDialogueFaceArt } = S;
  // The host awaits this before paintDialogue (natively loadImage runs
  // synchronously at dispatch, before the first render): faces for op39,
  // the close-up for op38 — mutually exclusive in the corpus, awaited
  // together so neither paints a frame late.
  const [face] = await Promise.all([
    ensureDialogueFaceArt(dialogue),
    ensureDialogueCloseUpArt(dialogue?.closeupId),
  ]);
  return face;
}

/** True when the dialogue's face/close-up art is already resident. The host
 *  uses this to hold the event owner and input until the on-demand art has
 *  loaded (EventMgr_setTextScript op38 @ 0x3e4ec calls EventMgr_loadImage
 *  0x3e4f8 synchronously before installing the textbox at 0x3e51c; the
 *  guest loop and key entry share one mutex, Java_co_kr_eamobile_CletEntry
 * @param {RoP2BootHostState} S
 * @param {any} [dialogue]
 * @returns {any}
 *  nativeLoop @ 0x7ce04 / nativeKeyHandleEvent @ 0x7cea8). */
function dialogueArtCachedImpl(S, dialogue = S.session.dialogue) {
  const { dialogueCloseUpArt, dialogueFaceArt } = S;
  if (!dialogue) return true;
  const faceId = dialogue.face?.faceId;
  if (Number.isInteger(faceId) && faceId >= 0 && faceId <= 9 && !dialogueFaceArt.has(faceId)) return false;
  const closeupId = dialogue.closeupId;
  if (Number.isInteger(closeupId) && !dialogueCloseUpArt.has(closeupId)) return false;
  return true;
}

/** @param {RoP2BootHostState} S @param {any} snap */
function noteDialogueArtImpl(S, snap) {
  const { dialogueArtCached, ensureDialogueArt } = S;
  if (!snap || snap.wait !== 'dialogue' || !snap.dialogue) { S.dialogueArtGate = null; return; }
  if (S.dialogueArtGate?.dialogue === snap.dialogue) return;
  if (dialogueArtCached(snap.dialogue)) { S.dialogueArtGate = null; return; }
  const dialogue = snap.dialogue;
  const promise = ensureDialogueArt(dialogue).then(
    () => { if (S.dialogueArtGate?.promise === promise) S.dialogueArtGate = null; },
    () => { if (S.dialogueArtGate?.promise === promise) S.dialogueArtGate = null; },
  );
  S.dialogueArtGate = { dialogue, promise };
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function dialogueInputBlockedImpl(S) {
  return S.dialogueArtGate !== null;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} [dialogue]
 * @returns {Promise<any>}
 */
async function ensureDialogueFaceArtImpl(S, dialogue = S.session.dialogue) {
  const { childrenOf, definitionBytes, dialogueFaceArt, dialogueFaceLoads, renderer } = S;
  const faceId = dialogue?.face?.faceId;
  if (!Number.isInteger(faceId) || faceId < 0 || faceId > 9) return null;
  if (dialogueFaceArt.has(faceId)) return dialogueFaceArt.get(faceId);
  if (dialogueFaceLoads.has(faceId)) return dialogueFaceLoads.get(faceId);
  const load = (async () => {
    const suffix = String(faceId).padStart(2, '0');
    const definition = `s/SPR_CH_${suffix}`;
    const container = `i/IMG_CH_${suffix}`;
    const bytes = definitionBytes.get(definition);
    if (!bytes) throw new Error(`rop2 dialogue face: missing ${definition}`);
    const record = parseSpriteRecord(bytes, definition);
    const metas = childrenOf(container);
    if (metas.length === 0) throw new Error(`rop2 dialogue face: missing ${container} children`);
    const children = await Promise.all(metas.map(/** @type {(meta: any) => any} */ ((meta) => renderer.loadImage(meta.src, meta.format))));
    const art = Object.freeze({ faceId, definition, container, record, images: Object.freeze([Object.freeze(children)]) });
    dialogueFaceArt.set(faceId, art);
    dialogueFaceLoads.delete(faceId);
    return art;
  })().catch((error) => {
    dialogueFaceLoads.delete(faceId);
    throw error;
  });
  dialogueFaceLoads.set(faceId, load);
  return load;
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function clearImpl(S) {
  const { canvas } = S;
  const ctx = canvas();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} name
 * @returns {Promise<any>}
 */
async function loadRecordImageImpl(S, name) {
  const { manifest, trackedImage } = S;
  const record = manifest.recordByName.get(name);
  if (!record) throw new Error(`rop2 boot: missing manifest record ${name}`);
  const image = manifest.imageById.get((record.imageIds || [])[0]);
  if (!image) throw new Error(`rop2 boot: ${name} has no image`);
  return { canvas: await trackedImage(image.src, image.format), image };
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function preloadTimerArtImpl(S) {
  const { manifest, trackedImage } = S;
  if (!S.timerArtPreload) {
    const record = manifest.recordByName.get('i/IMG_TIMER');
    const image = record ? manifest.imageById.get((record.imageIds || [])[0]) : null;
    S.timerArtPreload = image ? trackedImage(image.src, image.format).catch(() => null) : Promise.resolve(null);
  }
  return S.timerArtPreload;
}

/**
 * Room draw origin — the SAME transform the hit test uses (the RoP1
 * viewport.js invariant): screen = world + show - camera, with show/cam
 * derived per axis by Map_initVar @ 0x5c334 (arithmetic >>1 centring for
 * SMALLER-than-view axes, DPX/DPY + camera-scroll for larger ones; the old
 * Math.round always-centre ignored the camera case entirely). The camera is
 * the Map_initVar INITIAL value until cursor-driven scroll lands with the
 * host wiring.
 * @param {RoP2BootHostState} S
 * @param {any} bgDims
 * @param {any} [camOverride]
 * @returns {any}
 */
function roomOriginImpl(S, bgDims, camOverride = undefined) {
  const { canvas, liveCameraBlock } = S;
  // Map_initVar reads the display LIVE: DPW=_lcdG[0x4c], DPH=_lcdG[0x4e]-
  // 0x64 (@0x5c36c-@0x5c38c) — the DP box is derived from the canvas words
  // (audit rop2-dp-viewport-device-baked), never the baked 240x300.
  const ctx = canvas();
  const dp = rop2DpRect(ctx.canvas?.width ?? LOGICAL_WIDTH, ctx.canvas?.height ?? LOGICAL_HEIGHT);
  const view = rop2MapViewRect(bgDims.w, bgDims.h, /** @type {any} */ (dp));
  // Map_drawMap @0x5f190-0x5f198 reads the LIVE camera words [+0x14]/[+0x16]
  // every frame (showX - camX / showY - camY). They live in the VM's camera
  // block (session.camFx): Map_initVar seeds them on every map load, the
  // scripted moves (ops 1-4/7/8, Map_procCamera states 1/2/11) and the
  // host's world cursor (Cursor_moveX/Y's Map_moveCameraX/Y @0x31774/
  // @0x31428, published through setRoomCamera) move them. A block that does
  // not belong to the painted scene leaves the view's seed. Clamped to
  // [0, maxCam] like Map_moveCameraX @0x5c5b0-0x5c5d4.
  const live = liveCameraBlock();
  const activeCam = camOverride !== undefined ? camOverride : live;
  const camX = activeCam ? Math.min(Math.max(activeCam.camX | 0, 0), view.maxCamX) : view.camX;
  const camY = activeCam ? Math.min(Math.max(activeCam.camY | 0, 0), view.maxCamY) : view.camY;
  return { ox: view.showX - camX, oy: view.showY - camY, view, camX, camY };
}

/** The VM camera block when it belongs to the painted scene (the session
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  loaded it: enterMap = Map_loadMap + Map_initVar). */
function liveCameraBlockImpl(S) {
  const { session } = S;
  const cam = session.camFx;
  if (!cam || session.mapId !== S.currentSceneId || !Number.isFinite(cam.camX)) return null;
  return cam;
}

// The live Map camera is the VM camera block's [+0x14]/[+0x16]
// (session.camFx.camX/camY). The host's world cursor publishes the camera
// its Cursor_moveX/Y dead band left behind; it lands in the SAME words
// through Map_moveCameraX/Y (session.setRoomCamera). The VM replaces the
// block on every map load (Map_loadMap calloc + Map_initVar re-seed), so a
// camera published before a load — even of the same map id — never leaks
// into the new room, and one for another scene is ignored.
/** Publish the live camera for `sceneId` (the host nav camera). Returns the
 *  resulting camera words, or null when the scene is not the loaded one. */
/**
 * @param {RoP2BootHostState} S
 * @param {any} camera
 * @returns {any}
 */
function setRoomCameraImpl(S, camera) {
  const { session } = S;
  if (!camera || !Number.isInteger(camera.sceneId) || !Number.isFinite(camera.x) || !Number.isFinite(camera.y)) return null;
  if (camera.sceneId !== session.mapId || typeof session.setRoomCamera !== 'function') return null;
  const at = session.setRoomCamera(camera.x | 0, camera.y | 0);
  return Object.freeze({ sceneId: camera.sceneId, block: session.camFx ?? null, x: at.x, y: at.y });
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} bank
 * @returns {any}
 */
function cursorBankImpl(S, bank) {
  const { childrenOf, cursorArt, definitionBytes } = S;
  if (cursorArt.has(bank)) return cursorArt.get(bank);
  const names = ROP2_CURSOR_ART[bank];
  const bytes = names ? definitionBytes.get(names.definition) : null;
  const record = bytes ? parseSpriteRecord(bytes, names.definition) : null;
  const metas = names ? childrenOf(names.container) : [];
  const art = record && metas.length > 0 ? { record, metas, container: names.container } : null;
  cursorArt.set(bank, art);
  return art;
}

/**
 * @param {RoP2BootHostState} S
 * @param {number} bank
 * @param {number} action
 * @param {number} dir
 * @returns {number}
 */
function cursorMaxFrameImpl(S, bank, action, dir) {
  const { cursorBank } = S;
  const art = cursorBank(bank);
  return art ? getMaxFrame(art.record, action, dir) : -1;
}

/**
 * @param {RoP2BootHostState} S
 * @param {number} bank
 * @param {number} action
 * @param {number} dir
 * @param {number} cell
 * @returns {number}
 */
function cursorDrawnCellImpl(S, bank, action, dir, cell) {
  const { cursorBank } = S;
  const art = cursorBank(bank);
  return art ? resolveDrawnCell(art.record, action, dir, cell).drawnCell : 0;
}

/** @param {RoP2BootHostState} S @returns {any} */
function roomObjectShownImpl(S) {
  const { session } = S;
  return session.mapId === S.currentSceneId ? session.objShow ?? null : null;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} [s]
 * @returns {boolean}
 */
function fgiOptionOnImpl(S, s = null) {
  s = s ?? S.session;
  return ((s.rop2Options?.[ROP2_FGI.optionIndex] ?? 0) & 0xff) !== 0;
}

/** @param {RoP2BootHostState} S @returns {number} */
function textMainFrameImpl(S) {
  const { session } = S;
  return session.gameFrameCount | 0;
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function roomCursorLiveImpl(S) {
  const { session } = S;
  return S.roomCursor && S.roomCursor.sceneId === S.currentSceneId
    && S.roomCursor.block === (session.camFx ?? null) ? S.roomCursor : null;
}

/** Cursor_setShow: hidden while an event owns the frame
 * @param {RoP2BootHostState} S
 * @param {any} [frameOwnerHold]
 * @returns {any}
 *  (EventMgr_OnMsgEvent @ 0x39bac setShow(0)) or a menu element is up. */
function roomCursorShownImpl(S, frameOwnerHold = false) {
  const { roomCursorLive, session } = S;
  if (!roomCursorLive()) return false;
  if (!frameOwnerHold) {
    if (session.wait !== null || session.selectRetiredThisFrame === true) return false;
    if (Array.isArray(session.funcQueue) && session.funcQueue.length > 0) return false;
  }
  try { return S.roomCursorGate() !== false; } catch { return false; }
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} vis
 * @returns {any}
 */
function syncCursorTypeImpl(S, vis) {
  const { session } = S;
  if (!vis) return vis;
  const armed = session.game?.cursorType === 1;
  if (armed) {
    if (!S.lastSyncArmed) {
      // Fresh arm event: Cursor_setItemCursor writes type=1 unconditionally
      vis.type = 1;
    } else if (vis.type !== 2) {
      // Already armed, not on a door/edge: keep type 1
      vis.type = 1;
    }
    // When already armed and on a door/edge (type 2), leave foot alone
    // — Cursor_checkObject set it after the arm event.
  } else {
    if (vis.type === 1) vis.type = 0;
    else if (vis.type === 2 && vis.savedType === 1) vis.savedType = 0;
  }
  S.lastSyncArmed = armed;
  return vis;
}

/** Host verbs: publish the cursor position and drive the visual cells.
 *  `verb`: 'init' (Cursor_initValue), 'refresh' (a move tail — checkMapEdge
 *  + checkObject, needs { edgeDir, hover, doors }), 'press'
 *  (Cursor_pressOkKey), 'okDone' (Cursor_doingOkKey ran synchronously).
 *  @param {RoP2BootHostState} S @param {any} [opts] @returns {any} */
function setRoomCursorImpl(S, { sceneId, x, y, verb = null, refreshed = null, doors = [], motion = null, dir = null, keyLatch = null, policy: callPolicy = null } = {}) {
  const { session, policy, roomCursorLive, syncCursorType, cursorDrawnCell } = S;
  const roomCursorHalfToggle = S.roomCursorHalfToggle;
  const roomCursorLastDir = S.roomCursorLastDir;
  if (!Number.isInteger(sceneId) || !Number.isFinite(x) || !Number.isFinite(y)) {
    S.roomCursor = null;
    return null;
  }
  const roomCursor = S.roomCursor;
  const live = roomCursorLive();
  const init = pickInitialRoomCursorVisual(live, roomCursor?.visual, sceneId, verb, {
    halfToggle: roomCursorHalfToggle,
    lastDir: roomCursorLastDir,
  });
  let visual = init.visual;
  if (init.initialized) {
    S.roomCursorOkDone = false; // Cursor_initValue: [+0x21] := 0 (@0x31348)
    S.lastSyncArmed = false; // Cursor_initValue resets; a new visual must re-detect arm transitions
  }
  const noteStepDir = /** @type {(d: any, targetVis?: any) => any} */ ((d, targetVis = visual) => {
    let updated = targetVis;
    if (Number.isInteger(d) && d >= 0 && d <= 3) {
      updated = { ...updated, lastDir: d };
      S.roomCursorLastDir = d;
    }
    if (targetVis === visual) visual = updated;
    return updated;
  });
  visual = resolveRoomCursorVisual(visual, {
    verb, refreshed, doors, keyLatch, dir, motion, noteStepDir, activePolicy: callPolicy ?? policy,
  });
  syncCursorType(visual);
  S.roomCursorHalfToggle = visual.halfToggle;
  // S03-07: Cursor_drawCursor @0x30eb8 draws pre-step cell before stepping;
  // preserve the in-flight draw snapshot across same-scene refresh until paint,
  // but invalidate/recompute if refresh changes visual meaning (hover, bank/type,
  // motion, direction) or moves the cursor. Invalidate on ownership changes or
  // re-initialization (verb === 'init').
  const { draw, drawOverlay } = computeRoomCursorDrawState(live, sceneId, verb, visual, { x, y, cursorDrawnCell });
  S.roomCursor = { sceneId, block: session.camFx ?? null, x: x | 0, y: y | 0, visual, draw, drawOverlay };
  // [cursor+0xa]/[+0xc] live in the VM cursor block (scripted ops 7/8/9 and
  // the camera terminals' Cursor_moveCenter(1) move it too).
  if (sceneId === session.mapId && typeof session.setRoomCursor === 'function') session.setRoomCursor(x | 0, y | 0);
  // S05-15: sync live cursor type (0 inspect, 1 item, 2 foot) for condition evaluation
  if (session?.game) session.game.liveCursorType = visual.type;
  return { ...S.roomCursor, visual: { ...visual } };
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} fn
 * @returns {any}
 */
function setRoomCursorGateImpl(S, fn) {
  S.roomCursorGate = typeof fn === 'function' ? fn : () => true;
}

/** [+0x21] && motion 1: moves/touches are swallowed (@ 0x31cc8/@ 0x3162c). */
/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function roomCursorOkBusyImpl(S) {
  const { roomCursorLive } = S;
  const live = roomCursorLive();
  return !!live && cursorOkMotionBusyRoP2(live.visual);
}

// Cursor_changeCursor @0x30198: Key 1 toggle between examine (0) and equipped item (1).
// Guards foot cursor (type 2) and resets cell animation via cursorSetMotRoP2.
/**
 * @param {RoP2BootHostState} S
 * @param {any} type
 * @param {any} [opts]
 * @returns {any}
 */
function toggleRoomCursorTypeImpl(S, type, opts = null) {
  const { policy, session } = S;
  if (!S.roomCursor?.visual) return;
  const vis = S.roomCursor.visual;
  if (vis.type === 2) return; // Cursor_changeCursor @0x30198 foot guard
  let nextVisual = cursorSetMotRoP2(vis, type, 0, 0);
  // Approved ROP2-B06 (S05-06 2차): clearing the cancelled OK examine animation
  // also clears the stale cursor[+0x21] okLatch so subsequent OK keys work.
  if (vis.okLatch && applyRoP2Patch(opts?.policy ?? policy, 'ROP2-B06', 'Cursor_changeCursor:clear-ok-latch', { prevType: vis.type, nextType: type })) {
    nextVisual = { ...nextVisual, okLatch: 0 };
  }
  S.roomCursor = {
    ...S.roomCursor,
    visual: nextVisual,
    // The type/motion changed at input time: the next Cursor_drawCursor
    // paints the new bank from its cell 0, not the previous frame's
    // pre-step snapshot (S03-07 preserves that only for a plain refresh).
    draw: null,
    drawOverlay: null,
  };
  S.roomCursorHalfToggle = S.roomCursor.visual.halfToggle;
  if (session?.game) {
    session.game.cursorType = S.roomCursor.visual.type;
    session.game.liveCursorType = S.roomCursor.visual.type;
  }
}

// Cursor_setItemCursor @0x30280: item equip (type 1) or disarm (type 0).
// Stores type 1 unconditionally for item != -1 at 0x302a4, including over foot (type 2),
// without resetting motion or cells. Disarm (0) resets type 1 to 0 (@0x302b4) or
// savedType 1 to 0 under foot (@0x302d0).
/**
 * @param {RoP2BootHostState} S
 * @param {any} type
 * @returns {any}
 */
function setRoomCursorTypeImpl(S, type, { toggle = false, resetMot = false } = {}) {
  const { session, toggleRoomCursorType } = S;
  if (!S.roomCursor?.visual) return;
  if (toggle) {
    toggleRoomCursorType(type);
    return;
  }
  const vis = S.roomCursor.visual;
  if (resetMot) {
    // Cursor_setCursorMot(type, 0, 0) @0x30094: full reset of type, motion,
    // dir and bank cell — used by QuickMenu_InvenKey empty-row close @0x6fd90.
    S.roomCursor = {
      ...S.roomCursor,
      visual: cursorSetMotRoP2(vis, type, 0, 0),
      draw: null,
    };
  } else if (type === 1) {
    S.roomCursor = {
      ...S.roomCursor,
      visual: { ...vis, type: 1 },
      draw: null,
    };
  } else if (type === 0) {
    let nextVis = vis;
    if (vis.type === 1) {
      nextVis = { ...vis, type: 0 };
    } else if (vis.type === 2 && vis.savedType === 1) {
      nextVis = { ...vis, savedType: 0 };
    }
    S.roomCursor = {
      ...S.roomCursor,
      visual: nextVis,
      draw: null,
    };
  } else {
    S.roomCursor = {
      ...S.roomCursor,
      visual: { ...vis, type },
      draw: null,
    };
  }
  S.roomCursorHalfToggle = S.roomCursor.visual.halfToggle;
  if (session?.game) {
    if (type === 1) {
      session.game.cursorType = 1;
      session.game.liveCursorType = 1;
    } else if (type === 0) {
      session.game.cursorType = 0;
      session.game.liveCursorType = S.roomCursor.visual.type;
    } else {
      session.game.liveCursorType = S.roomCursor.visual.type;
    }
  }
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} item
 * @param {any} [actor]
 * @returns {any}
 */
function setRoomCursorItemImpl(S, item, actor = 0) {
  const { session, setRoomCursorType } = S;
  if (!S.roomCursor?.visual) return;
  // Cursor_setItemCursor @0x3029c writes the cursor's own item cell
  // `[cursor,#0x16]` (drawn by Cursor_drawCursor @0x31130 and read by
  // QuickMenu_OnMsgOpen @0x70974); the _useData tuple has its own writers.
  if (session) session.cursorItem = item !== -1 && item !== null && item !== undefined && item >= 0 ? (item & 0xffff) : -1;
  if (item !== -1 && item !== null && item !== undefined && item >= 0) {
    setRoomCursorType(1);
    if (session?.game) {
      if (Array.isArray(session.game.useData)) session.game.useData[0] = item;
      if (actor !== undefined) session.game.useDataChar = actor;
    }
  } else {
    setRoomCursorType(0);
    if (session?.game) {
      if (Array.isArray(session.game.useData)) session.game.useData[0] = -1;
    }
  }
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function takeRoomCursorOkDoneImpl(S) {
  const done = S.roomCursorOkDone;
  S.roomCursorOkDone = false;
  return done;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} cursor
 * @param {any} [world]
 * @param {any} [opts]
 * @returns {any}
 */
function cursorHandoffRescanImpl(S, cursor, world = {}, opts = null) {
  const { policy } = S;
  const resolvedWorld = world ?? {};
  const activePolicy = resolvedWorld.policy ?? policy;
  return cursorHandoffRescanRoP2(
    cursor,
    resolvedWorld,
    opts ?? (activePolicy ? { policy: activePolicy } : null),
  );
}

/** One Cursor_drawCursor frame of the visual cells (advance only — the
 *  paint reads the current cells). Returns true when the drawn cell moved.
 *  @param {RoP2BootHostState} S @returns {boolean} */
function advanceRoomCursorImpl(S) {
  const { roomCursorShown, syncCursorType, cursorMaxFrame, cursorDrawnCell } = S;
  let { roomCursor, roomCursorHalfToggle, roomCursorOkDone } = S;
  if (!roomCursorShown()) return false;
  syncCursorType(roomCursor.visual);
  const before = roomCursor.visual;
  const frame = cursorVisualFrameRoP2(before, { maxFrame: cursorMaxFrame, drawnCellOf: cursorDrawnCell });
  roomCursor = { ...roomCursor, visual: frame.vis, draw: frame.draw, drawOverlay: frame.overlay };
  roomCursorHalfToggle = frame.vis.halfToggle;
  if (frame.okDone) roomCursorOkDone = true;
  const bank = frame.vis.type === 2 ? 1 : 0;
  const action = frame.vis.motion + (bank === 0 && frame.vis.hover ? 4 : 0);
  const drawnAfter = cursorDrawnCell(bank, action, frame.vis.dir, frame.vis.cells[bank]);
  const drawnBefore = frame.draw ? frame.draw.cell : null;
  S.roomCursor = roomCursor;
  S.roomCursorHalfToggle = roomCursorHalfToggle;
  S.roomCursorOkDone = roomCursorOkDone;
  return drawnAfter !== drawnBefore || frame.vis.type !== before.type || frame.vis.motion !== before.motion;
}

/** Cursor_getCursorX/Y @ 0x30574/@ 0x30598: the VM cursor block position
 * @param {RoP2BootHostState} S
 * @param {any} [held]
 * @returns {any}
 *  (what Cursor_drawCursor and the flashlight read), else the published one. */
function roomCursorPositionImpl(S, held = null) {
  const { session } = S;
  if (held) {
    const c = held.cursorBlock;
    if (c && held.mapId === held.sceneId && Number.isFinite(c.x) && Number.isFinite(c.y)) return { x: c.x, y: c.y };
    return held.roomCursor ? { x: held.roomCursor.x, y: held.roomCursor.y } : { x: 0, y: 0 };
  }
  const c = session.cursorBlock;
  if (c && session.mapId === S.currentSceneId && Number.isFinite(c.x) && Number.isFinite(c.y)) return { x: c.x, y: c.y };
  return S.roomCursor ? { x: S.roomCursor.x, y: S.roomCursor.y } : { x: 0, y: 0 };
}

/** Cursor type sync for a HELD paint's cloned visual (the held twin of
 *  syncCursorType: the snapshot's armed byte drives the same writes).
 *  @param {any} vis @param {any} game @param {any} held */
function applyHeldCursorTypeSync(vis, game, held) {
  const armed = game?.cursorType === 1;
  if (armed) {
    if (!held.lastSyncArmed) vis.type = 1;
    else if (vis.type !== 2) vis.type = 1;
  } else if (vis.type === 1) {
    vis.type = 0;
  } else if (vis.type === 2 && vis.savedType === 1) {
    vis.savedType = 0;
  }
}

/** Resolve the cursor record + visual a paint plans from: the held snapshot
 *  (scene/block gated, gate honored, type-synced on a clone) or the live
 *  cursor (shown gate, type-synced in place). Null = paint no cursor.
 *  @param {RoP2BootHostState} S @param {boolean} frameOwnerHold @param {any} held
 *  @returns {{ cur: any, vis: any, game: any } | null} */
function resolveCursorForPlan(S, frameOwnerHold, held) {
  const { session, roomCursorShown, syncCursorType } = S;
  let cur = S.roomCursor;
  let vis = null;
  const game = held ? held.game : session.game;
  if (held) {
    cur = held.roomCursor;
    if (!cur || cur.sceneId !== held.sceneId || cur.block !== held.camFxRef) return null;
    try { if (S.roomCursorGate() === false) return null; } catch { return null; }
    vis = cur.visual ? { ...cur.visual } : null;
    if (!vis) return null;
    applyHeldCursorTypeSync(vis, game, held);
  } else {
    if (!roomCursorShown(frameOwnerHold)) return null;
    syncCursorType(S.roomCursor.visual);
    vis = S.roomCursor.visual;
  }
  return { cur, vis, game };
}

/** The armed-item cursor plan (Cursor_drawCursor @ 0x31130 item icon, plus
 *  the hover action-8 overlay while the hotspot flag stands).
 *  @param {RoP2BootHostState} S @param {any} opts @returns {any} */
function planArmedItemCursor(S, opts) {
  const { cur, vis, view, camera, camFx, held, armedType } = opts;
  const { childrenOf, roomCursorPosition, cursorBank, cursorDrawnCell, containerChildren } = S;
  const icons = childrenOf('i/IMG_I');
  const icon = icons[armedType & 0xff];
  if (!icon) return null;
  const at = cursorScreenOriginRoP2(roomCursorPosition(held), view, camera, { x: camFx?.shakeX ?? 0, y: camFx?.shakeY ?? 0 });
  const [left, top] = applyAnchor(at.x, at.y, icon.width, icon.height, 0x12);
  /** @type {any[]} */ const parts = [{ child: 0, left: Math.round(left), top: Math.round(top), width: icon.width, height: icon.height }];
  const hoverArt = vis.hover ? cursorBank(0) : null;
  const container = `rop2:item-cursor:${hoverArt ? `${armedType & 0xff}+hover` : armedType & 0xff}`;
  if (!containerChildren.has(container)) containerChildren.set(container, [icon, ...(hoverArt ? hoverArt.metas : [])]);
  if (hoverArt) {
    const hoverCell = (cur.drawOverlay && Number.isInteger(cur.drawOverlay.cell))
      ? cur.drawOverlay.cell : cursorDrawnCell(0, 8, 0, vis.cells[0]);
    const frame = drawSpriteCell(hoverArt.record, [{ children: hoverArt.metas.map(/** @type {(m: any) => any} */ ((m) => ({ width: m.width, height: m.height }))) }], {
      action: 8, dir: 0, cell: hoverCell, x: at.x, y: at.y, flags: 0x12, firstFrame: false,
    });
    if (!frame.skipped) for (const p of frame.parts) parts.push({ ...p, child: p.child + 1, width: p.width ?? hoverArt.metas[p.child]?.width ?? null, height: p.height ?? hoverArt.metas[p.child]?.height ?? null });
  }
  return { key: 'cursor', container, bank: 'item', action: 0, dir: 0, cell: 0, x: at.x, y: at.y, itemType: armedType & 0xff, parts };
}

/** The plain sprite cursor plan (Cursor_drawCursor @ 0x30ff4: the pre-step
 *  draw snapshot SP_drawSprite consumes).
 *  @param {RoP2BootHostState} S @param {any} opts @returns {any} */
function planSpriteCursor(S, opts) {
  const { cur, vis, view, camera, camFx, held } = opts;
  const { roomCursorPosition, cursorBank, cursorDrawnCell } = S;
  // S03-07: Cursor_drawCursor @0x30ff4 calls SP_drawSprite before incrementing at
  // 0x31028; consume the pre-increment draw snapshot.
  const draw = cur.draw;
  const bank = draw ? draw.bank : (vis.type === 2 ? 1 : 0);
  const art = cursorBank(bank);
  if (!art) return null;
  const action = draw ? draw.action :
    (vis.motion + (bank === 0 && vis.hover ? 4 : 0));
  const cell = draw ? draw.cell : cursorDrawnCell(bank, action, vis.dir, vis.cells[bank]);
  const at = cursorScreenOriginRoP2(roomCursorPosition(held), view, camera, { x: camFx?.shakeX ?? 0, y: camFx?.shakeY ?? 0 });
  const frame = drawSpriteCell(art.record, [{ children: art.metas.map(/** @type {(m: any) => any} */ ((m) => ({ width: m.width, height: m.height }))) }], {
    action, dir: vis.dir, cell, x: at.x, y: at.y, flags: 0x12, firstFrame: false,
  });
  if (frame.skipped) return null;
  return {
    key: 'cursor', container: art.container, bank, action, dir: vis.dir, cell, x: at.x, y: at.y,
    parts: frame.parts.map((p) => ({ ...p, width: p.width ?? art.metas[p.child]?.width ?? null, height: p.height ?? art.metas[p.child]?.height ?? null })),
  };
}

/** Plan the cursor sprite parts at the live camera/shake (Cursor_drawCursor
 *  0x30ee8-0x30ff4: SP_drawSprite(bank, action, dir, cell, x, y, 0x12)).
 *  @param {RoP2BootHostState} S @param {any} view @param {any} camera @param {any} camFx
 *  @param {boolean} [frameOwnerHold] @param {any} [held] @returns {any} */
function planRoomCursorImpl(S, view, camera, camFx, frameOwnerHold = false, held = null) {
  const resolved = resolveCursorForPlan(S, frameOwnerHold, held);
  if (!resolved) return null;
  const { cur, vis, game } = resolved;
  // Cursor type byte 1 (an armed item — the session's cursorType mirror of
  // [cursor+0x12]; the foot cursor's visual type 2 owns the byte when set):
  // Cursor_drawCursor @0x31130 draws ItemData_DrawItemIcon @0x56794 =
  // Gbm_DrawGbmImg(i/IMG_I, child = [cursor+0x16] item type, anchor 0x12)
  // at the cursor point, then (@0x31040) — only while the hotspot hover
  // flag _bCursorCheckPoint is set — _sprCursor[0] action 8, dir 0 on top
  // (@0x3105c..0x31090). The two containers ride one synthetic child list.
  const armedType = game?.useData?.[0];
  if (vis.type !== 2 && game?.cursorType === 1 && Number.isInteger(armedType) && armedType >= 0) {
    return planArmedItemCursor(S, { cur, vis, view, camera, camFx, held, armedType });
  }
  return planSpriteCursor(S, { cur, vis, view, camera, camFx, held });
}

/** Decode i/IMG_GUI children 0..4 (quick icons), 12 (MENU label), 13/14
 *  (the Dn-arrow next-page marker pair @ 0x39ec4) and 16 (SKIP label)
 * @param {RoP2BootHostState} S
 * @returns {Promise<any>}
 *  through the shared renderer loader. Idempotent. */
async function ensureHudArtImpl(S) {
  const { manifest, renderer } = S;
  if (S.hudArt) return S.hudArt;
  const record = manifest.recordByName.get(ROP2_HUD_DESCRIPTOR.uiRecord);
  if (!record) throw new Error(`rop2 boot: missing manifest record ${ROP2_HUD_DESCRIPTOR.uiRecord}`);
  const need = [0, 1, 2, 3, 4, ROP2_HUD_SITU.child, ROP2_HUD_ACTOR_BADGE.child, 12, 13, 14, 16];
  const art = new Map();
  for (const index of need) {
    const image = manifest.imageById.get((record.imageIds || [])[index]);
    if (!image) throw new Error(`rop2 boot: ${ROP2_HUD_DESCRIPTOR.uiRecord}[${index}] has no image`);
    const want = ROP2_HUD_DESCRIPTOR.childDims[index];
    if (image.width !== want.w || image.height !== want.h) {
      throw new Error(`rop2 boot: ${ROP2_HUD_DESCRIPTOR.uiRecord}[${index}] is ${image.width}x${image.height}, need ${want.w}x${want.h}`);
    }
    art.set(index, await renderer.loadImage(image.src, image.format));
  }
  S.hudArt = art;
  return art;
}

/**
 * @param {RoP2BootHostState} S
 * @returns {Promise<any>}
 */
async function ensureSpaceStripArtImpl(S) {
  const { manifest, renderer } = S;
  if (S.spaceStripArt) return S.spaceStripArt;
  const record = manifest.recordByName.get(ROP2_HUD_SPACE_STRIP.record);
  if (!record) throw new Error(`rop2 boot: missing manifest record ${ROP2_HUD_SPACE_STRIP.record}`);
  const image = manifest.imageById.get((record.imageIds || [])[ROP2_HUD_SPACE_STRIP.child]);
  if (!image) throw new Error(`rop2 boot: ${ROP2_HUD_SPACE_STRIP.record}[0] has no image`);
  if (image.width !== ROP2_HUD_SPACE_STRIP.w || image.height !== ROP2_HUD_SPACE_STRIP.h) {
    throw new Error(`rop2 boot: ${ROP2_HUD_SPACE_STRIP.record}[0] is ${image.width}x${image.height}, need ${ROP2_HUD_SPACE_STRIP.w}x${ROP2_HUD_SPACE_STRIP.h}`);
  }
  S.spaceStripArt = await renderer.loadImage(image.src, image.format);
  return S.spaceStripArt;
}

/** Cursor_doingOkKey @ 0x30dd4: 0x30e2c mov r2,#4 / 0x30e34 strb r2,[_iSpaceFrm]
 *  runs INSIDE GameFrame_Render's Map_drawMap (@ 0x45858 -> Cursor_drawCursor
 *  0x5f6e4 -> 0x31124/0x31170 Cursor_doingOkKey), i.e. BEFORE the same
 *  frame's drawUI @ 0x4585c. That frame therefore reads 4 (alpha 95) and
 *  stores 3. The host dispatches the OK from the same slice's cursor walk,
 *  so the slice is marked as the drawn frame; if nothing repaints it (the
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  event owns the paint), the next GameFrame frame starts at 3. */
function noteSpaceFlashImpl(S) {
  S.spaceFrm = ROP2_HUD_SPACE_STRIP.flashFrames;
  S.spaceDrawnFrame = S.roomFrameSerial;
  S.spaceStepOwed = true;
  return S.spaceFrm;
}

/** Settle an owed GameFrame_drawUI @ 0x42c80-0x42c90 decrement before
 *  MiniGame_Render @ 0x686f0 samples the shared _iSpaceFrm byte: the room
 *  OK frame's GameFrame_Render @ 0x45858->@ 0x4585c already painted alpha 95
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  and stored 3, while EventMgr_Render never called drawUI. */
function settleSpaceFlashImpl(S) {
  if (S.spaceStepOwed) {
    if (S.spaceFrm > 0) S.spaceFrm -= 1;
    S.spaceStepOwed = false;
  }
  return S.spaceFrm;
}

/** One drawUI step on the shared byte for a MINIGAME frame: MiniGame_Render
 *  calls the same drawUI @ 0x686f0, which steps _iSpaceFrm once per call
 *  (@ 0x42c80-0x42c90 `subgt` while > 0). The minigame host calls this once
 *  per frame that paints the HUD, AFTER the paint (drawUI reads, blits
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  both strips at one alpha, then steps). Returns the live counter. */
function stepSpaceFlashImpl(S) {
  if (S.spaceStepOwed) {
    if (S.spaceFrm > 0) S.spaceFrm -= 1;
    S.spaceStepOwed = false;
  }
  if (S.spaceFrm > 0) S.spaceFrm -= 1;
  return S.spaceFrm;
}

/** EventMgr_Render @ 0x3fb08: 0x3fb5c bl EventMgr_tickEvent @ 0x3fa04, then
 *  0x3fb60 cmp r0,#0 / 0x3fb64 beq 0x3fc98 — the frame that finishes the
 *  event returns BEFORE any draw (the three SetElementFunc exits
 *  0x3fa84/0x3fae0/0x3faf4 return 0). The host calls this on that slice so
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  the strips keep the event frame's black bars for one more frame. */
function noteEventReturnFrameImpl(S) {
  S.spaceReturnFrame = S.roomFrameSerial;
  return S.spaceReturnFrame;
}

/** One GameFrame_drawUI call on the live canvas words. Idle owner only. */
/**
 * @param {RoP2BootHostState} S
 * @returns {Promise<any>}
 */
async function paintDrawUIImpl(S) {
  const { canvas, ensureSpaceStripArt } = S;
  // EventMgr_Render draws nothing on the event-finishing frame: no read,
  // no store (@0x3fb64 -> @0x3fc98).
  if (S.roomFrameSerial === S.spaceReturnFrame) {
    return { skipped: true, spaceFrm: S.spaceFrm, eventReturn: true };
  }
  // The previous drawn frame's store (@0x42c8c) lands before this frame's
  // read: a repaint of the SAME frame keeps the value it already drew.
  if (S.spaceStepOwed && S.roomFrameSerial !== S.spaceDrawnFrame) {
    if (S.spaceFrm > 0) S.spaceFrm -= 1;
    S.spaceStepOwed = false;
  }
  const ctx = canvas();
  const lcdW = ctx.canvas?.width ?? LOGICAL_WIDTH;
  const lcdH = ctx.canvas?.height ?? LOGICAL_HEIGHT;
  const img = await ensureSpaceStripArt();
  const plan = rop2HudDrawUIPlan(lcdW, lcdH, { spaceFrm: S.spaceFrm, strip: { w: img.width, h: img.height } });
  if (plan.skipped) {
    S.spaceStepOwed = false;
    return { skipped: true, spaceFrm: S.spaceFrm };
  }
  for (const bar of plan.bars) {
    ctx.fillStyle = bar.rgb;
    ctx.fillRect(bar.x, bar.y, bar.w, bar.h);
  }
  const hasPixels = typeof ctx.getImageData === 'function' && typeof ctx.putImageData === 'function';
  for (const s of plan.strips) {
    if (s.alpha255 !== 0xff && hasPixels) {
      // GM_DrawEffectClip sends blend slot 0 + alpha < 255 (@0x4bd48 bne)
      // to GM_DrawImageBlendingClip565 @0x4ff78: the per-pixel 565
      // table-0 + byte-alpha lerp — paintWidePartOp is that exact leaf
      // (blend = part.scale, flip = part.mode, alpha = part.alpha255).
      paintWidePartOp(ctx, {
        left: s.x, top: s.y, boxW: s.w, boxH: s.h,
        scale: 0, alpha255: s.alpha255, angle: 0, mode: s.vflip ? 4 : 0x10,
        effectParams: {}, child: 0,
      }, img, undefined, 'drawUI');
      continue;
    }
    // alpha 255 is the native plain copy leaf (@0x4bd4c b #0x4afb4), a
    // drawImage; without pixel access the same blit is the audited fallback.
    blitRop2Image(ctx, img, s.x, s.y, { flipV: Boolean(s.vflip), alpha255: s.alpha255 });
  }
  const drawnFrm = S.spaceFrm;
  S.spaceDrawnFrame = S.roomFrameSerial;
  S.spaceStepOwed = true; // @0x42c88 `subgt r3,r3,#1` after both blits
  return { skipped: false, spaceFrm: drawnFrm, alpha255: plan.strips[0].alpha255, strips: plan.strips.map((s) => ({ x: s.x, y: s.y, vflip: s.vflip })) };
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function situMapBitImpl(S) {
  const { session } = S;
  try { return getEachMapSitu(session.game, session.rop2RoomId ?? session.mapId) === 1 ? 1 : 0; } catch { return 0; }
}

/** One MainFrame frame for the badge. `gameFrame` = the GameFrame element
 *  owns the frame (false while a QuickMenu/GameMenu element replaced it).
 *  Returns true when the drawn badge changed (the idle frame owes a
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  repaint). */
function tickGameFrameSituImpl(S, { gameFrame = true } = {}) {
  const { session, situ, situFeed, situMapBit } = S;
  const before = JSON.stringify(rop2SituDrawPlan(situ, 240, 400));
  if (session.camFx !== situFeed.block) {
    situFeed.block = session.camFx;
    rop2SituSetDraw(situ, situMapBit());
  }
  const fx = Array.isArray(session.effects) ? session.effects : [];
  if (fx !== situFeed.effects || fx.length < situFeed.seen) { situFeed.effects = fx; situFeed.seen = 0; }
  for (let i = situFeed.seen; i < fx.length; i += 1) {
    if (fx[i]?.type === 'situSwitch') rop2SituSetDraw(situ, fx[i].value === 1 ? 1 : 0);
  }
  situFeed.seen = fx.length;
  const idle = gameFrame && session.wait === null
    && !(Array.isArray(session.funcQueue) && session.funcQueue.length > 0);
  if (idle && !situFeed.idle && situ.on !== 0) rop2SituSetDraw(situ, 1);
  situFeed.idle = idle;
  // GameFrame_checkSitu @0x4356c mode 2 reads MainFrame_Get()[0] (0x435d0)
  // and advances the dots only when `counter & 7 == 0` (0x435d4-0x435e4) —
  // the SAME shared word MainFrame_Process @0x5bf9c increments and wraps
  // (old > 1000 -> 0 @0x5bfc0-0x5bfc8), not a private badge clock.
  if (idle) rop2SituCheck(situ, session.gameFrameCount | 0);
  return idle && JSON.stringify(rop2SituDrawPlan(situ, 240, 400)) !== before;
}

/** GameFrame_SetElementFunc @ 0x432f4: every element-reinstall handoff runs
 *  `ldrb [_isSituOn]` (@ 0x43320) and, when non-zero, `mov r0,#1` @ 0x4332c
 *  `bl GameFrame_setSituDraw` @ 0x43330 — unconditionally, whether or not
 *  GameMenu_Render ever drew a frame. setSituDraw @ 0x43298 stores
 *  slide=9/mode=1 while the badge is already shown (@ 0x432d0-0x432e4), so
 *  the next GameFrame_Process checkSitu @ 0x4356c steps slide to 8
 *  (@ 0x435b0) and the next render draws the backing at x=-24 with alpha
 *  10 before sliding in. Callers (xref 0x432f4): EventMgr_tickEvent x3,
 *  EventMgr_onMsgMapLoaded, GameData_LoadGame, QuikSave_KeyPressed,
 *  GameMenu_Close @ 0x4997c, ItemPop_setUseItemMode @ 0x588ac and
 *  QuickMenu_PassKey/Close @ 0x6f934/@ 0x6f990. The host calls this at the
 *  matching handoffs; unlike the sampled busy->idle edge in
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  tickGameFrameSitu it also rearms a menu closed inside one frame. */
function noteGameFrameSetElementImpl(S) {
  const { situ } = S;
  if (situ.on !== 0) rop2SituSetDraw(situ, 1);
  return { on: situ.on, mode: situ.mode, slide: situ.slide };
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} [situOverride]
 * @returns {Promise<any>}
 */
async function paintGameSituationImpl(S, situOverride = S.situ) {
  const { canvas, ensureHudArt } = S;
  const ctx = canvas();
  const lcdW = ctx.canvas?.width ?? LOGICAL_WIDTH;
  const lcdH = ctx.canvas?.height ?? LOGICAL_HEIGHT;
  const plan = rop2SituDrawPlan(situOverride, lcdW, lcdH);
  if (!plan) return null;
  const art = await ensureHudArt();
  ctx.save();
  dmFillRectAlphaRGB(ctx, plan.back.x, plan.back.y, plan.back.w, plan.back.h, plan.back.alphaPct, plan.back.rgb); // DM_FillRectAlphaRGB PERCENT, 565-exact
  const icon = art.get(plan.icon.child);
  const [ix, iy] = applyAnchor(plan.icon.x, plan.icon.y, icon.width, icon.height, plan.icon.anchor);
  blitRop2Image(ctx, icon, ix, iy);
  for (const d of plan.dots) dmFillRectRGB(ctx, d.x, d.y, d.w, d.h, d.rgb); // opaque DM_FillRectRGB, 565-exact colour
  ctx.restore();
  return { x: plan.back.x, alphaPct: plan.back.alphaPct, dots: plan.dots.length, mode: situOverride.mode };
}

/** drawUIBack(0, 0x1e, 3) @ 0x45874: the actor badge while the item-use
 * @param {RoP2BootHostState} S
 * @param {any} [gameOverride]
 * @returns {Promise<any>}
 *  actor is not the hero (plan in native-hud.js rop2ActorBadgePlan). */
async function paintActorBadgeImpl(S, gameOverride = S.session.game) {
  const { canvas, content, ensureHudArt, fontRenderable, glyphFont } = S;
  const plan = rop2ActorBadgePlan(gameOverride);
  if (!plan) return null;
  const ctx = canvas();
  const art = await ensureHudArt();
  const icon = art.get(plan.icon.child);
  const [ix, iy] = applyAnchor(plan.icon.x, plan.icon.y, icon.width, icon.height, plan.icon.anchor);
  blitRop2Image(ctx, icon, ix, iy);
  const name = content?.charById?.get(plan.actor)?.name ?? '';
  let drawn = 0;
  if (name && fontRenderable && glyphFont) {
    const page = layoutRoP2Text(name, { width: 1000, maxLines: 1, defaultColor: plan.name.color }).pages[0];
    drawn = drawRoP2Page(ctx, glyphFont, page, plan.name.x, plan.name.y, { lineHeight: ROP2_LINE_PITCH });
  }
  return { actor: plan.actor, icon: { x: ix, y: iy }, name, drawn };
}

/** GameFrame_drawQuickIcon @ 0x44384: DM_FillRoundRectRGB (x, y, size,
 *  size, r, PERCENT, rgb) — the integer-arc native, 565-exact. `alpha` is
 *  the descriptor's percent fraction (0x64/100).
 *  @param {RoP2BootHostState} S @param {any} ctx @param {any} box */
function paintRoundedBackingImpl(S, ctx, box) {
  dmFillRoundRectRGB(ctx, box.x, box.y, box.size, box.size, box.radius, Math.round(box.alpha * 100), box.rgb);
}

/**
 * Paint the native bottom softkey band for the current owner. The owner
 * decides the branch exactly like the binary dispatches:
 *  - room idle (GameFrame owner): kind2 band fill (0x444a0) + the five
 *    kind1 quick icons with rounded backings (0x44624..0x446b8, alpha
 *    0x64) + child 12 MENU label at (238,392) anchor 0x21 (0x444c4);
 *  - select popup (EventMgr_drawTextFrame 0x3ca38 → drawGameBotUI):
 *    band fill + MENU label, NO icon row (kind1 skipped @ 0x44bd8);
 *  - dialogue/popup (0x3ca88..0x3cab4): child 16 SKIP label at
 *    (211,392) anchor 9 only — no band fill, no icons.
 * Returns the paint audit published to the host dataset.
 * @param {RoP2BootHostState} S
 * @param {any} [hold]
 * @param {any} [sessionOverride]
 * @returns {Promise<any>}
 */
async function paintSoftkeyBandImpl(S, hold = false, sessionOverride = S.session) {
  const { ensureHudArt, softkeyBand } = S;
  const art = await ensureHudArt();
  return softkeyBand(art, 'room', hold, sessionOverride);
}

/** The chrome EventMgr_drawTextFrame paints AFTER the DSC sheet and the
 *  name tag (@ 0x3ca2c-0x3cab4): the select popup's GameFrame_drawGameBotUI
 * @param {RoP2BootHostState} S
 * @param {any} ctx
 * @param {any} art
 * @returns {any}
 *  or the SKIP label. Called by paintDialogue for a live flag box. */
function paintTextFrameChromeImpl(S, ctx, art) {
  const { softkeyBand } = S;
  return softkeyBand(art, 'textFrame');
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} art
 * @param {any} phase
 * @param {any} [hold]
 * @param {any} [s]
 * @returns {any}
 */
function softkeyBandImpl(S, art, phase, hold = false, s = S.session) {
  const { canvas, paintRoundedBacking } = S;
  const ctx = canvas();
  const d = ROP2_HUD_DESCRIPTOR;
  // S11-05: on the confirming GameFrame render (hold === true),
  // GameFrame_drawGameBotUI @0x44bb0 still runs at @0x45860: only
  // EventMgr_isSelectPopup @0x44bcc skips the 5 quick icons (@0x44be0),
  // while @0x44c0c..0x44c20 unconditionally paints the band + MENU label.
  const wait = hold ? (s.wait === 'select' ? 'select' : null) : s.wait;
  const queueBusy = !hold && Array.isArray(s.funcQueue) ? s.funcQueue.length > 0 : false;
  const selectPopupOnFrame = wait === 'select' || (!hold && s.selectRetiredThisFrame === true);
  const retainedSelectTalk = !hold && !selectPopupOnFrame
    && s.dialogue !== null
    && s.dialogue.fromSelect === true
    && s.dialogue.closed !== true;
  if ((wait === 'dialogue' && s.dialogue !== null) || retainedSelectTalk) {
    // EventMgr_drawTextFrame hangs the SKIP soft label on the FLAG
    // (mode <= 1, drawText @0x3cc58; `bne @0x3c85c` tests `cmp r2,#0`
    // @0x3c848 — the +0xbe byte loaded between them only sets the sheet
    // alpha) and paints it after the DSC sheet (@0x3c9e4 → @0x3ca88), so
    // the room pass defers it to paintDialogue. Position LIVE:
    // (_lcdG[0x4c]-29, _lcdG[0x4e]-8) @0x3ca94-0x3cab4.
    return paintDialogueSkipLabel(ctx, art, s.dialogue, phase, d);
  }
  const isSelect = selectPopupOnFrame;
  if (!isSelect && (wait !== null || queueBusy)) {
    return { owner: 'event-none' }; // active non-framed EventMgr phase: no bot UI
  }
  if (phase === 'textFrame' && !isSelect) return { owner: 'idle', painted: 'room' };
  // The select popup's band is drawn by its BODY box's drawTextFrame
  // (setSelect @0x3c710 → mode 0 flag box → @0x3ca38 drawGameBotUI),
  // after that box's DSC sheet: the room pass only measures it unless this
  // is the held confirming GameFrame pass (where paintDialogue is deferred).
  const paint = !isSelect || hold || phase === 'textFrame';
  return paintSoftkeyBandHud(ctx, art, isSelect, paint, phase, paintRoundedBacking);
}

/** Blit planned room parts (Objects_drawObject → SP_drawSprite(Eff) →
 *  DM_DrawImage / DM_DrawImageMirror / DM_DrawEffect). Shared by the
 * @param {RoP2BootHostState} S
 * @param {any} ctx
 * @param {any} plans
 * @param {any} childCanvas
 * @returns {Promise<any>}
 *  Map_drawMap object walk and the op18 Map_EffdrawMap redraw. */
async function paintRoomPlansImpl(S, ctx, plans, childCanvas) {
  const { childrenOf, trackedImage } = S;
  let spritesDrawn = 0;
  let partsDrawn = 0;
  for (const plan of plans) {
    const children = childrenOf(plan.container);
    let any = false;
    for (const part of plan.parts) {
      const meta = children[part.child];
      if (!meta) continue;
      let surface = childCanvas.get(meta.id);
      if (surface === undefined) {
        // Staged RoP2 child art carries BAKED alpha (RGBA PNGs, native
        // zero-skip already applied); the 'png' re-key path would turn
        // every alpha-0 pixel opaque black. Keep the alpha.
        surface = await trackedImage(meta.src, meta.format);
        childCanvas.set(meta.id, surface);
      }
      // part.left/top is the NATIVE draw box: narrow parts centred
      // (GM_CalcAnchor 0x12), 100/100 non-gray WIDE parts TOP-LEFT,
      // scaled/gray wide parts centred on the scaled box, 90/270
      // transposed footprint (room-paint §1.3 — the old comment claimed
      // "anchor 0x12 on every part path so the box is always centred",
      // which the R-anchor no-op at @0x4adc8 refutes for the wide path).
      // An unresolved box skips the part (fail closed — the `?? part.x`
      // fallback silently anchored wide parts on the wrong box).
      if (!Number.isInteger(part.left) || !Number.isInteger(part.top)) continue;
      blitRop2SpritePart(ctx, part, surface, { paintWidePartOp, tag: 'room' });
      partsDrawn += 1;
      any = true;
    }
    if (any) spritesDrawn += 1;
  }
  return { spritesDrawn, partsDrawn };
}

// ---- Map_drawMap's visibility inputs (tests/rop2-parity-room-visuals) ----
/** The live cull window: [camera+0x14]/[+0x16] + the show size (Map_drawMap
 *  0x5f2e8/@ 0x5f308 compare the object box against them). */
/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function roomCullWindowImpl(S) {
  const { imageDimensions, roomOrigin, scenario } = S;
  const dims = imageDimensions.get(rop2SceneBackdropId(scenario.byScene.get(S.currentSceneId)) ?? S.currentRoom?.imageId);
  if (!dims) return null;
  const { view, camX, camY } = roomOrigin(dims);
  return { camX, camY, showW: view.showW, showH: view.showH };
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function fgiLiveImpl(S) {
  const { recordDims, scenario, session } = S;
  const block = session.camFx ?? null;
  if (S.fgiState && S.fgiState.block === block && S.fgiState.sceneId === S.currentSceneId) return S.fgiState;
  const header = scenario.byScene.get(S.currentSceneId)?.header ?? {};
  const id = Number.isInteger(header.b5) ? header.b5 & 0xff : ROP2_FGI.none;
  const dims = id !== ROP2_FGI.none ? recordDims(ROP2_FGI.record(id)) : null;
  S.fgiState = {
    block, sceneId: S.currentSceneId, drawn: null, drawnKey: null,
    fgi: createRoP2FgiState({ id, type: header.b6 ?? 0, w: dims?.w ?? 0, h: dims?.h ?? 0 }),
  };
  return S.fgiState;
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function fgiShowRectImpl(S) {
  const { imageDimensions, roomOrigin, scenario } = S;
  const dims = imageDimensions.get(rop2SceneBackdropId(scenario.byScene.get(S.currentSceneId)) ?? S.currentRoom?.imageId);
  if (!dims) return null;
  const { view } = roomOrigin(dims);
  return [view.showX, view.showY, view.showW, view.showH];
}

/** One Map_drawFgi call on a Map_drawMap frame (draw + the even-frame
 * @param {RoP2BootHostState} S
 * @param {any} [frameCount]
 * @returns {any}
 *  walk). Returns true when this frame's draw calls changed. */
function stepFgiFrameImpl(S, frameCount = S.roomTick) {
  const { fgiLive, fgiOptionOn, fgiShowRect, session } = S;
  const st = fgiLive();
  if (!fgiOptionOn()) {
    const had = st.drawn !== null;
    st.drawn = null;
    st.drawnKey = null;
    return had;
  }
  const show = fgiShowRect();
  if (!show) return false;
  const r = planRoP2FgiFrame(st.fgi, {
    optionOn: true, counter: frameCount, show, blend: session.fgiRgb?.blend ?? 0, alpha: session.fgiRgb?.alpha ?? 0xff,
  });
  st.fgi = { ...st.fgi, offset: r.offset };
  const key = JSON.stringify(r.draws);
  const moved = key !== st.drawnKey;
  st.drawn = r.draws;
  st.drawnKey = key;
  return moved;
}

/** @param {any} fgiState @returns {any} */
function cloneFgiStateForSnapshot(fgiState) {
  return fgiState ? {
    ...fgiState,
    fgi: { ...fgiState.fgi },
    drawn: fgiState.drawn ? fgiState.drawn.map(/** @type {(d: any) => any} */ ((d) => d.slice())) : null,
  } : null;
}

/** @param {Map<any, any>} motionStates @returns {Map<any, any>} */
function cloneMotionStatesForSnapshot(motionStates) {
  return new Map(Array.from(motionStates.entries(), ([k, v]) => [k, v ? { ...v } : v]));
}

/** @param {any} visual @returns {any} */
function cloneRoomCursorVisual(visual) {
  if (!visual) return null;
  return {
    ...visual,
    cells: Array.isArray(visual.cells) ? visual.cells.slice() : visual.cells,
  };
}

/** @param {any} roomCursor @returns {any} */
function cloneRoomCursorForSnapshot(roomCursor) {
  if (!roomCursor) return null;
  return {
    ...roomCursor,
    visual: cloneRoomCursorVisual(roomCursor.visual),
    draw: roomCursor.draw ? { ...roomCursor.draw } : null,
    drawOverlay: roomCursor.drawOverlay ? { ...roomCursor.drawOverlay } : null,
  };
}

/** @param {any} game @returns {any} */
function snapshotGameBlock(game) {
  const cloneObjMotion = game.objMotion
    ? Object.fromEntries(Object.entries(game.objMotion).map(([k, v]) => [k, v ? { ...v } : v]))
    : {};
  return {
    bgImageId: game.bgImageId ?? null,
    cursorType: game.cursorType ?? 0,
    liveCursorType: game.liveCursorType ?? 0,
    useData: Array.isArray(game.useData) ? game.useData.slice() : [-1, -1],
    useDataChar: game.useDataChar ?? 0,
    spriteMotions: game.spriteMotions ? { ...game.spriteMotions } : {},
    objMotion: cloneObjMotion,
    mapDrawEffect: { on: false, kind: 0, param: 0 },
    titleBannerStep: game.titleBannerStep ?? -1,
  };
}

/** @param {RoP2BootHostState} S @param {any} phase @returns {any} */
function buildRenderDispatchSnapshotImpl(S, phase) {
  const { session, syncSceneFromVm, situ } = S;
  syncSceneFromVm();
  const game = session.game ?? {};
  return {
    phase,
    sceneId: S.currentSceneId,
    room: S.currentRoom,
    bg: S.currentBg,
    wait: session.wait ?? null,
    selectRetiredThisFrame: session.selectRetiredThisFrame === true,
    funcQueue: Array.isArray(session.funcQueue) ? session.funcQueue.slice() : [],
    dialogue: session.dialogue ? { ...session.dialogue } : null,
    mapId: session.mapId,
    mapDelete: { ...session.mapDelete },
    mapFade: { ...session.mapFade },
    camFx: session.camFx ? { ...session.camFx } : null,
    camFxRef: session.camFx ?? null,
    cursorBlock: session.cursorBlock ? { ...session.cursorBlock } : null,
    cursorItem: session.cursorItem,
    rop2Options: Array.isArray(session.rop2Options) ? session.rop2Options.slice() : session.rop2Options,
    fgiRgb: session.fgiRgb ? { ...session.fgiRgb } : null,
    fgiState: cloneFgiStateForSnapshot(S.fgiState),
    objShow: session.objShow ? { ...session.objShow } : null,
    motionStates: cloneMotionStatesForSnapshot(S.motionStates),
    roomCursor: cloneRoomCursorForSnapshot(S.roomCursor),
    lastSyncArmed: S.lastSyncArmed,
    situ: { ...situ },
    game: snapshotGameBlock(game),
    postCursor: null,
  };
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} [phase]
 * @returns {any}
 */
function capturePreRenderDispatchImpl(S, phase = 'timer') {
  const { buildRenderDispatchSnapshot } = S;
  if (phase === 'timer') {
    if (S.preRenderDispatch?.phase === 'cursor') {
      if (!S.preRenderDispatch.postCursor) {
        S.preRenderDispatch.postCursor = buildRenderDispatchSnapshot('post-cursor');
      }
      return S.preRenderDispatch;
    }
    if (S.preRenderDispatch) return S.preRenderDispatch;
  }
  S.preRenderDispatch = buildRenderDispatchSnapshot(phase);
  return S.preRenderDispatch;
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function clearPreRenderDispatchImpl(S) {
  S.preRenderDispatch = null;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} snap
 * @param {any} [keepOwnerState]
 * @returns {any}
 */
function makeHeldSessionImpl(S, snap, keepOwnerState = false) {
  const { liveSession } = S;
  return {
    ...liveSession,
    wait: keepOwnerState ? snap.wait : null,
    selectRetiredThisFrame: keepOwnerState ? snap.selectRetiredThisFrame : false,
    funcQueue: keepOwnerState ? snap.funcQueue : [],
    dialogue: keepOwnerState ? snap.dialogue : null,
    mapId: snap.mapId,
    mapDelete: snap.mapDelete,
    mapFade: snap.mapFade,
    camFx: snap.camFx ? { ...snap.camFx } : null,
    cursorBlock: snap.cursorBlock,
    cursorItem: snap.cursorItem,
    rop2Options: snap.rop2Options,
    fgiRgb: snap.fgiRgb,
    objShow: snap.objShow,
    evtSpr: [],
    focusLine: null,
    sky: null,
    ptone: { on: 0, level: 0, color: 0, mode: 0 },
    mosaic: { level: 0 },
    isTalkState: () => false,
    rng: /** @type {(lo: any, hi: any) => any} */ ((lo, hi) => liveSession.rng(lo, hi)),
    game: snap.game,
  };
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} options
 * @returns {Promise<any>}
 */
async function renderRoomImpl(S, options) {
  const { capturePaintScope, paintScopeIsCurrent, renderRoomInner, syncSceneFromVm } = S;
  syncSceneFromVm();
  const heldId = options?.frameOwnerHold && S.preRenderDispatch ? S.preRenderDispatch.sceneId : null;
  const paintId = heldId ?? S.currentSceneId;
  const scope = capturePaintScope();
  try {
    const result = await renderRoomInner(options);
    if (paintScopeIsCurrent(scope)) S.paintedSceneId = paintId;
    return result;
  } catch (error) {
    // Image failure leaves the scene unpainted so the host gate stays closed.
    if (paintScopeIsCurrent(scope)) {
      S.paintedSceneId = isRop2RendererImageError(error)
        ? (S.paintedSceneId === paintId ? null : S.paintedSceneId) : paintId;
    }
    throw error;
  }
}

/** S07-V02: LoadFrame_Process(3) @ 0x5b7d4 -> GameFrame_loadRes @ 0x44cc8 ->
 *  Map_loadMap @ 0x60f60 loads the room image synchronously in native, while
 *  EventMgr_Render @ 0x3fb5c-@ 0x3fb64 may early-return on an op21 handoff
 *  (or event retirement) without drawing. Prime the loaded scene's room/frame
 * @param {RoP2BootHostState} S
 * @returns {Promise<any>}
 *  art and open the P2HL-1 scene gate without touching the canvas. */
async function primeLoadedSceneImpl(S) {
  const { capturePaintScope, loadRecordImage, paintScopeIsCurrent, primeFrameArt, session, syncSceneFromVm } = S;
  syncSceneFromVm();
  const primeId = S.currentSceneId;
  const scope = capturePaintScope();
  try {
    const mapDeleted = session.mapDelete.on !== 0;
    const roomHidden = mapDeleted || cameraFxHidesRoom(session.camFx);
    if (!roomHidden && S.currentBg) {
      await loadRecordImage(S.currentBg);
    }
    if (!paintScopeIsCurrent(scope)) return;
    primeFrameArt();
    S.paintedSceneId = primeId;
  } catch (error) {
    if (paintScopeIsCurrent(scope)) {
      S.paintedSceneId = isRop2RendererImageError(error)
        ? (S.paintedSceneId === primeId ? null : S.paintedSceneId) : primeId;
    }
    throw error;
  }
}

/**
 * @param {RoP2BootHostState} S
 * @returns {Promise<any>}
 */
async function renderRoomInnerImpl(S, { animate = false, gameFrame = true, ptone = true, frameOwnerHold = false, deferTitleBanner = false } = {}) {
  const { advanceObserved, cameraMoveSig, canvas, childrenOf, clear, content, definitionBytes, effectMoveSig, evtSprResolver, fgiLive, fgiOptionOn, focusLineResolver, fontRenderable, glyphFont, liveSession, loadRecordImage, mainFrameWord, makeHeldSession, makeTempCanvas, mapDrawEffectSig, objectMoveSig, paintActorBadge, paintDrawUI, paintGameSituation, paintRoomPlans, paintSoftkeyBand, planRoomCursor, policy, recordDims, roomCursorPosition, roomObjectShown, roomOrigin, situ, stepFgiFrame, syncSceneFromVm, trackedImage } = S;
  syncSceneFromVm();
  const held = frameOwnerHold && S.preRenderDispatch ? S.preRenderDispatch : null;
  const paintRoom = held ? held.room : S.currentRoom;
  const paintBg = held ? held.bg : S.currentBg;
  let session = held ? makeHeldSession(held, false) : liveSession;
  S.paintedCameraSig = cameraMoveSig(session);
  S.paintedObjectSig = objectMoveSig(session);
  S.paintedEffectSig = frameOwnerHold ? '||' : effectMoveSig(session);
  S.paintedMapEffectSig = frameOwnerHold ? '0,0,0' : mapDrawEffectSig(session);
  const ctx = canvas();
  const dimsFallback = ctx.canvas || {};
  const lcdW = dimsFallback.width ?? LOGICAL_WIDTH;
  const lcdH = dimsFallback.height ?? LOGICAL_HEIGHT;
  /** @type {any[]} */ const order = [];
  const rt = {
    ctx, lcdW, lcdH, clear, loadRecordImage, paintRoomPlans, recordDims, trackedImage, childrenOf,
    definitionBytes, content, fontRenderable, glyphFont, makeTempCanvas, evtSprResolver, focusLineResolver,
    childCanvas: new Map(), order, policy,
  };
  if (animate && !held) S.roomTick += 1;
  const frameCount = mainFrameWord() ?? S.roomTick;
  const mapDeleted = session.mapDelete.on !== 0;
  const camFx = session.camFx;
  const roomHidden = mapDeleted || cameraFxHidesRoom(camFx);
  const sceneOut = await paintRoomSceneLayer(rt, {
    mapDeleted, roomHidden, session, paintBg, held, camFx, roomOrigin, paintRoom,
    definitionBytes, childrenOf, motionStates: S.motionStates, animate, frameCount, advanceObserved, stepFgiFrame,
    roomObjectShown, fgiOptionOn, fgiLive, roomCursorPosition, planRoomCursor, frameOwnerHold, policy,
  });
  session = advanceHeldCursorSession(held, camFx, liveSession, session, makeHeldSession);
  const camEffOut = await paintRoomCameraAndMapEffects(rt, {
    roomHidden, camFx, session, showBox: sceneOut.showBox, camera: sceneOut.camera,
    cameraWords: sceneOut.cameraWords, bgCanvas: sceneOut.bgCanvas, roomOx: sceneOut.roomOx,
    roomOy: sceneOut.roomOy, frameOwnerHold, paintRoom, definitionBytes, childrenOf, held,
    motionStates: S.motionStates, frameCount, roomObjectShown,
  });
  const eventFrame = resolveRoomEventFrameFlag(frameOwnerHold, session);
  const evOut = await paintEventSkyAndEffects(rt, { eventFrame, frameOwnerHold, session });
  const chromeOut = await paintGameFrameChrome({
    gameFrame, frameOwnerHold, session, held, situ, paintDrawUI, paintSoftkeyBand, paintGameSituation, paintActorBadge,
  });
  const bannerStep = Number.isInteger(liveSession.game?.titleBannerStep) ? liveSession.game.titleBannerStep : -1;
  const paintBannerFn = await prepareTitleBanner(rt, bannerStep, paintRoom);
  const paintFocusFn = await prepareFocusLineOverlay(rt, eventFrame, evOut.skyGate, session.focusLine);
  const camState = camFx ? camFx.state : 0;
  const result = {
    mapId: paintRoom.id, spritesDrawn: sceneOut.spritesDrawn, partsDrawn: sceneOut.partsDrawn,
    bgW: sceneOut.dims.w, bgH: sceneOut.dims.h, camera: sceneOut.camera,
    ...chromeOut,
    mapDeleted, mapFade: camEffOut.mapFadeAudit, fx: evOut.fxAudit,
    ptone: { overlay: 'none', alpha: 0 }, mosaic: { overlay: 'none', level: 0 },
    cellsAdvanced: sceneOut.cellsAdvanced,
    camFx: { hidden: roomHidden, state: camState, overlays: camEffOut.camFxOverlays.map(/** @type {(o: any) => any} */ ((o) => o.overlay)) },
    background: sceneOut.bgAudit, showBox: sceneOut.showBox, cursor: sceneOut.cursorAudit,
    flashLight: sceneOut.flashAudit, mapDrawEffect: camEffOut.mapDrawAudit, fgi: sceneOut.fgiAudit,
    sky: evOut.skyAudit, title: null, focus: null, skyGate: evOut.skyGate, order,
    deferredTitleBanner: null,
  };
  return finalizePostChromeOverlays(rt, result, {
    deferTitleBanner, paintBannerFn, paintFocusFn, frameOwnerHold, skyGate: evOut.skyGate, ptone, session,
  });
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} [s]
 * @returns {any}
 */
function cameraMoveSigImpl(S, s = S.session) {
  const f = s.camFx;
  const c = s.cursorBlock;
  if (!f) return '';
  // Map_drawMap's udada tail @0x5f9b0-0x5fa78 paints the [camera+0x3d]
  // value it read (udadaDrawn) and increments it in the same render; every
  // phase (including the colourless clearing ones) is a base-room repaint
  // boundary, so the drawn flash byte is part of the frame signature.
  return [
    f.camX, f.camY, f.state, f.count, f.phase, f.zoomHold, f.flashLight, f.flashRadius,
    f.reverse, f.shakeX, f.shakeY, f.udada, f.udadaDrawn,
    s.mapDelete?.on, s.mapDelete?.color, s.mapFade?.level, c?.x, c?.y,
  ].join(',');
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} [s]
 * @returns {any}
 */
function objectMoveSigImpl(S, s = S.session) {
  const g = s.game;
  const sm = g?.spriteMotions
    ? Object.entries(g.spriteMotions).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}:${v}`).join(',')
    : '';
  const om = g?.objMotion
    ? Object.entries(g.objMotion).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => (v ? `${k}:${v.action}:${v.hold}:${v.gen}` : k)).join(',')
    : '';
  const sh = s.objShow
    ? Object.entries(s.objShow).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}:${v}`).join(',')
    : '';
  return `${g?.bgImageId ?? ''}|${sm}|${om}|${sh}`;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} [s]
 * @returns {any}
 */
function effectMoveSigImpl(S, s = S.session) {
  const fx = s.evtSpr
    ? s.evtSpr.map(/** @type {(slot: any) => any} */ ((slot) => (slot ? `${slot.id}:${slot.mot}:${slot.mode}:${slot.drawnFrame ?? slot.frame}:${slot.pos}:${slot.loaded}:${slot.drawnPasses?.join(',') ?? ''}` : 'null'))).join(';')
    : '';
  const fl = s.focusLine
    ? `${s.focusLine.active}:${s.focusLine.loaded}:${s.focusLine.drawnFrame ?? s.focusLine.frame}`
    : '';
  const sk = s.sky
    ? `${s.sky.loaded}:${s.sky.phase}:${s.sky.drawnPhase ?? s.sky.phase}`
    : '';
  return `${fx}|${fl}|${sk}`;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} fn
 * @returns {any}
 */
function setMenuOpenGateImpl(S, fn) {
  S.menuOpenGate = typeof fn === 'function' ? fn : null;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} [s]
 * @returns {any}
 */
function mapDrawEffectSigImpl(S, s = S.session) {
  const fx = s.game?.mapDrawEffect;
  if (!fx) return '';
  return `${fx.on ? 1 : 0},${fx.kind & 0xff},${fx.param & 0xff}`;
}

/** True when the shared _iSpaceFrm byte is still fading on an idle frame
 *  the GameFrame owns (strip alpha changes per drawUI frame).
 *  @param {RoP2BootHostState} S @returns {boolean} */
function isSpaceFadingForTick(S) {
  const { session } = S;
  return S.spaceFrm > 0 && session.wait === null
    && session.selectRetiredThisFrame !== true
    && !(Array.isArray(session.funcQueue) && session.funcQueue.length > 0);
}

/** Whether this slice moved anything the painted room shows: the dialogue
 *  typing tick plus the camera/object/effect/op18 signatures.
 *  @param {RoP2BootHostState} S @param {boolean} isMenu @returns {boolean} */
function computeAdvanceRoomTickReveal(S, isMenu) {
  const { objectMoveSig, effectMoveSig, mapDrawEffectSig, cameraMoveSig, tickDialogueReveal } = S;
  const objectMoved = S.paintedObjectSig !== null && objectMoveSig() !== S.paintedObjectSig;
  const effectMoved = S.paintedEffectSig !== null && effectMoveSig() !== S.paintedEffectSig;
  // op18 Map_EffdrawMap: see the fenced note above advanceRoomTick. The
  // latch [ev+0x3b1] with its kind/param is part of the frame's picture.
  const mapEffectMoved = S.paintedMapEffectSig !== null && mapDrawEffectSig() !== S.paintedMapEffectSig;
  // S10-R4-02: GameMenu_Process @0x45988 is a bare `bx lr` and GameMenu_Render @0x49918
  // draws Map_drawMap without servicing EventMgr textboxes. While the notebook is open,
  // suppress tickDialogueReveal so the question body cursor, pause state and description
  // fade stay frozen.
  const revealMoved = (isMenu ? false : tickDialogueReveal())
    || (S.paintedCameraSig !== null && cameraMoveSig() !== S.paintedCameraSig)
    || objectMoved
    || effectMoved
    || mapEffectMoved;
  return revealMoved;
}

/** The room cell walk for one advanceRoomTick slice (the plan is discarded;
 *  only motion states mutate), composed with the repaint verdict.
 *  @param {RoP2BootHostState} S @param {boolean} revealMoved @returns {boolean} */
function walkRoomCellsForTick(S, revealMoved) {
  const { session, definitionBytes, childrenOf, mainFrameWord, roomCullWindow, roomObjectShown, stepFgiFrame, advanceRoomCursor, advanceObserved } = S;
  // The drawn frame uses the already-stepped process word (MainFrame_Process
  // @0x5bf9c runs at the frame head, then Map_drawMap/Objects_drawObject read
  // it @0x6d97c before their draw-then-increment cell walk).
  const frameCount = mainFrameWord();
  if (frameCount === null) S.roomTick += 1;
  const frame = frameCount === null ? S.roomTick : frameCount;
  const plans = planRoomSprites(S.currentRoom, {
    parseDefinition: (name) => definitionBytes.get(name) || null,
    containerChildren: /** @param {any} name */ (name) => childrenOf(name).map(/** @param {any} c */ (c) => ({ width: c.width, height: c.height })),
    motionStates: S.motionStates, advance: true, ox: 0, oy: 0,
    frameCount: frame,
    spriteActions: session.game.spriteMotions ?? null,
    objectMotion: /** @param {any} kind @param {any} i */ (kind, i) => session.game.objMotion?.[`${kind}:${i}`] ?? null,
    // a culled or hidden object is not walked (Objects_drawObject is not
    // reached / returns before the cell advance)
    cull: roomCullWindow(),
    shown: roomObjectShown(),
  });
  // Map_drawMap @0x603f8: the fgi walk (option on) right after the lists.
  const fgiMoved = stepFgiFrame(frame);
  // Cursor_drawCursor @0x5f6e4 walks the cursor cells in the same frame.
  const cursorMoved = advanceRoomCursor();
  // The op18 second object pass paints on every native render frame while
  // the latch stands, so the frame owes a repaint even when the BASE walk
  // left every drawn cell where it was (the ghost cell moved instead:
  // Objects_drawObject reads the post-walk counter @0x6d7cc/@0x6d948).
  const effectOn = session.game.mapDrawEffect?.on === true;
  if (cursorMoved || fgiMoved) return advanceObserved(plans) || true;
  // A pending _iSpaceFrm fade changes the strip alpha on every idle drawUI
  // frame (@0x42ba0 / @0x42c8c): the idle frame owes a repaint until it
  // reaches 0 (only the GameFrame calls drawUI, so events never burn it).
  if (isSpaceFadingForTick(S)) return advanceObserved(plans) || true; // the cell walk still runs first
  return advanceObserved(plans) || effectOn || revealMoved;
}

/**
 * Advance one 50 ms room-animation frame WITHOUT painting. The pump calls
 * this every game slice while the room layer owns the screen: the native
 * Map_drawMap @ 0x5fc0c walks every loaded object's cell each render frame
 * (kind 3 full rate, kind 1 overlays half rate on the MainFrame bit —
 * 0x6d97c-0x6d9a8, both looping: the loader seeds hold=1 @ 0x6de0c/0x6e1cc).
 * Returns true only when a DRAWN CELL actually moved (1-cell hold loops
 * tick frames WITHOUT changing pixels: the caller chains a repaint only for
 * that frame — a static room never thrashes the canvas),
 * false while map-delete owns the screen (Map_drawMap returns before the
 * object walks @ 0x5f0d0-0x5f154). The plan is discarded: positions never
 * enter the cell walk, only the motion states mutate.
 *
 * op18 Map_EffdrawMap is the exception: while the [ev+0x3b1] latch is set
 * EventMgr_Render @ 0x3fbbc/@ 0x3fd84 runs the second object pass on EVERY
 * render frame, and that pass draws the counter the base walk just left
 * behind (@ 0x6d7cc/@ 0x6d948) — the ghost cell can change on a frame whose
 * BASE cell did not — so every tick of the window owes a repaint. The
 * frame that changes the latch (op19's clear, EventMgr_onFunctions
 * 0x3ecb8 strb 0 → [ev+0x3b1], or a new kind/param @ 0x3ecfc/@ 0x3ecf8)
 * owes one too, or the last inverted picture stays on screen.
 * @param {RoP2BootHostState} S @param {any} [options] @returns {boolean}
 */
function advanceRoomTickImpl(S, options = {}) {
  const { session, syncDialogueBox, faceView } = S;
  const isMenu = options?.menu === true || options?.skipDialogueReveal === true || S.menuOpenGate?.() === true;
  // S01-02: EventMgr_Render @0x3fb6c-@0x3fb74 exits immediately when
  // [ev+0x17] is set, so a skipped op20 parse frame neither walks Map_drawMap
  // nor advances room/HUD frame serials.
  if (session.pendingMinigame != null && session.skipping === true) {
    return false;
  }
  // One scheduled 50 ms game slice = one MainFrame frame (timerCB @0x68c60
  // runs MainFrame_Process @0x5bf9c + MainFrame_Render @0x5b80c once per
  // tick). The drawUI fade is charged per OWNER frame, so this is the id
  // paintDrawUI compares to decide whether a repaint is a new frame.
  S.roomFrameSerial += 1;
  if (session.op21HandoffFrame === true) {
    // S01-V01: EventMgr_tickEvent @0x3fa4c-0x3fa68 ran initTemp +
    // checkAndDoEvent (installing the child's textbox if any) and returned 0,
    // so EventMgr_Render @0x3fb60-@0x3fb64 skips Map_drawMap and drawText on
    // this frame. Arm the box now (cursor 0) so the NEXT frame ticks and draws it.
    const { tb } = syncDialogueBox();
    if (!tb) {
      faceView.draws = [];
      faceView.owner = null;
    }
    return false;
  }
  // The 50 ms slice also owns the dialogue typing tick (the tickMovie →
  // tickTextBox @0x3dc94 arm runs on every game frame, over the room or
  // under the box): when a glyph landed, the host owes the dialogue one
  // repaint — the box types one glyph per tick exactly like the phone
  // (audit dialogue-typewriter-reveal-missing).
  // S04-08: EventMgr_Render @0x3fb08 draws screen effects on EVERY normal
  // render, even when mapDelete.on is set. Track effect moves so animated
  // effect slots continue animating during delays with hidden map.
  const revealMoved = computeAdvanceRoomTickReveal(S, isMenu);
  if (session.mapDelete.on !== 0) return revealMoved;
  // [p2-F5] F4 wiring (a) twin: Map_drawMap @0x5f13c early-returns BEFORE the
  // object cell walk (@0x5fc0c) while the covered terminal stands — the cells
  // do not advance under a black screen either.
  if (cameraFxHidesRoom(session.camFx)) return revealMoved;
  return walkRoomCellsForTick(S, revealMoved);
}

// ---- dialogue textbox (the native _eventManager textbox machine) ----
// One live box per VM text wait, driven by src/render/rop2/textbox.js — the
// guest's own routines field by field (verified frame by frame against the
// emulated libroomofprey2.arm32 on the corpus): +0x80 page start, +0x88
// typed length, +0x8c page length, _iPauseSkipCnt / pause state, +0x78
// dwell. Per game frame EventMgr_tickMovie runs EventMgr_tickTextBox
// @0x3dc94 → setCurLineLength @0x3d140 → HF_GetNextLen @0x52648, which
// types TWO printable glyphs per frame (@0x526b0/@0x526c4), or
// HF_GetNextWord @0x524e8 when option row 6 (텍스트 단어) is set
// ([_iOptionSel+6] @0x3d180); op41 lands the page on its first tick
// (@0x3d1bc). The frame's draw stops at the (skip+1)-th pause char
// (HF_DrawTextAnchorH2 @0x554a4 → EventMgr_PauseText(1)) and the typing
// freezes until OK (EventMgr_keyPressedInTextBox @0x3d228). op37/41/42
// boxes whose dwell byte is not 1 ignore OK and close themselves dwell
// frames after the whole string is typed (tickMovie @0x3de58-0x3deac).
// The select popup's body box (EventMgr_setSelect @0x3c710 setTextBox)
// types the same way (tickMovie cases 64/65 @0x3dfb8) but never takes a
// key (the select owns them). A box is armed on the frame it is first
// seen and ticks from the NEXT frame (tickMovie runs before the opcodes
// that create it, EventMgr_tickEvent) — its first frame draws no glyph.
/**
 * @returns {any}
 */
/**
 * @returns {any}
 */
function initialDialogueBox() {
  return {
    owner: null, // the LIVE session.dialogue object the box belongs to
    tb: null, // the native textbox state (textbox.js)
    lastKey: null, // last EventMgr_keyPressedInTextBox verdict
    fullNext: false, // static-capture convention: arm fully typed
    lastPageLen: 0, // the +0x8c a new box inherits (see rop2OpenTextBox)
    tickedThisFrame: false,
    frameView: null, // the select body as the expiry frame drew it (selectCommitKey)
    frameViewTicked: false,
    frameDsc: null, // +0xbe drawn by this EventMgr_Render frame before @0x3c9ac-0x3c9c0 decrement
    frameDscAfter: null, // post-decrement +0xbe of this EventMgr_Render frame
    frameDscOwner: null, // live owner latched for this EventMgr_Render frame
  };
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function clearDialogueDscLatchImpl(S) {
  const { dialogueBox } = S;
  dialogueBox.frameDsc = null;
  dialogueBox.frameDscAfter = null;
  dialogueBox.frameDscOwner = null;
}

/** Explicit seam: drop box-local reveal ownership, the latched DSC and
 *  the temporary frame view so the next supplied session.dialogue arms
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  from a clean box. Session/VM state (incl. textDsc) is untouched. */
function resetDialogueBoxImpl(S) {
  const { dialogueBox } = S;
  Object.assign(dialogueBox, initialDialogueBox());
}

/** Step _eventManager+0xbe once per EventMgr_Render frame that reaches
 *  EventMgr_drawText @ 0x3cb88 → EventMgr_drawTextFrame @ 0x3c830
 *  (Render @ 0x3fb6c-0x3fbf4 / @ 0x3fdf4 / @ 0x3fe00): latch the pre-decrement
 *  byte drawn by drawDscBox @ 0x39c18 / drawNameBox @ 0x3b674, then apply the
 *  epilogue decrement @ 0x3c9ac-0x3c9c0 (`ldrb/lsl/cmp/subgt/strbgt`).
 *  Transition and input repaints in the same frame read `frameDsc` without
 * @param {RoP2BootHostState} S
 * @param {any} live
 * @returns {any}
 *  consuming another step (EventMgr_keyPressedInTextBox @ 0x3d1f8 never draws). */
function stepDialogueDscImpl(S, live) {
  const { clearDialogueDscLatch, dialogueBox, session } = S;
  if (!live || session.skipping === true || (session.sky?.loaded && (session.sky.phase & 0xff) <= 2)) {
    clearDialogueDscLatch();
    return false;
  }
  const raw = Number.isInteger(session.textDsc) ? (session.textDsc << 24) >> 24 : 0;
  const next = raw > 0 ? raw - 1 : raw;
  const prev = dialogueBox.frameDscOwner === live ? dialogueBox.frameDsc : null;
  session.textDsc = next;
  dialogueBox.frameDsc = raw;
  dialogueBox.frameDscAfter = next;
  dialogueBox.frameDscOwner = live;
  return raw > 0 || (prev !== null && prev !== raw);
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function liveTextOwnerImpl(S) {
  const { session } = S;
  if (session.wait === 'dialogue' && session.dialogue) return session.dialogue;
  if (session.wait === 'select' && session.select && session.dialogue) return session.dialogue;
  if (session.dialogue && session.dialogue.fromSelect === true && session.dialogue.closed !== true) return session.dialogue;
  return null;
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function textWordModeImpl(S) {
  const { session } = S;
  return Array.isArray(session.rop2Options) && session.rop2Options[6] !== 0 && session.rop2Options[6] !== undefined;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} live
 * @param {any} [stalePageLen]
 * @returns {any}
 */
function openTextBoxForImpl(S, live, stalePageLen = 0) {
  const { canvas, policy, session } = S;
  const ctx = canvas();
  const lcdW = ctx.canvas?.width ?? LOGICAL_WIDTH;
  const lcdH = ctx.canvas?.height ?? LOGICAL_HEIGHT;
  const op = Number.isInteger(live.opcode) ? live.opcode : (session.wait === 'select' ? (session.select?.opcode ?? null) : null);
  const mode = Number.isInteger(live.mode) ? live.mode : 0;
  return rop2OpenTextBox(/** @type {any} */ ({
    raw: typeof live.rawText === 'string' ? live.rawText : '',
    op, mode,
    width: rop2TextBoxWrapWidth(op, { mode, lcdW }), // +0xa0 (EventMgr_setTextBox @0x3c5e4-0x3c67c)
    maxLines: rop2DialogueLinesPerPage(op, { lcdH }), // +0xa8 (setTextScript arms / initTextBox 3)
    dwell: Number.isInteger(live.scroll?.dwell) ? live.scroll.dwell : null, // +0x78/+0x74 (@0x3e4d8/@0x3e5b4)
    stalePageLen, policy,
  }));
}

/** Arm (or return) the live box. Returns { tb, fresh }. */
/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function syncDialogueBoxImpl(S) {
  const { dialogueBox, liveTextOwner, openTextBoxFor, policy, session, textWordMode } = S;
  const live = liveTextOwner();
  // ORIGINAL-BUG P2-S01-R2-V02 (gated under Approved ROP2-B20): preserve the previous box's CP949 byte +0x8c across EventMgr_initTextBox/EventMgr_setTextBox
  if (dialogueBox.tb && dialogueBox.owner !== live) {
    dialogueBox.lastPageLen = applyRoP2Patch(policy, 'ROP2-B20', 'EventMgr_initTextBox:clear-stale-page-len', {
      prevPageLen: dialogueBox.tb.pageLen,
    })
      ? 0
      : dialogueBox.tb.pageLen;
  }
  if (!live) {
    dialogueBox.owner = null;
    dialogueBox.tb = null;
    return { tb: null, fresh: false };
  }
  if (dialogueBox.owner === live && dialogueBox.tb) return { tb: dialogueBox.tb, fresh: false };
  dialogueBox.owner = live;
  dialogueBox.tb = openTextBoxFor(live, dialogueBox.lastPageLen);
  dialogueBox.lastKey = null;
  if (session.skipping === true || dialogueBox.fullNext) {
    // skip drive / static capture: the page lands typed at once
    rop2TextBoxTick(dialogueBox.tb, { wordMode: textWordMode(), policy });
    dialogueBox.tb.cursor = dialogueBox.tb.pageLen;
    dialogueBox.fullNext = false;
  }
  return { tb: dialogueBox.tb, fresh: true };
}

/** The expiry frame's kept select view ticks once (its own tickTextBox ran
 *  BEFORE its commit: tickEvent @ 0x3fb5c precedes drawSelect); a frame that
 *  is not the timeout frame drops the kept view instead.
 *  @param {RoP2BootHostState} S */
function tickDialogueFrameView(S) {
  const { session, dialogueBox, textWordMode } = S;
  // (MainFrame[0] was stepped by this frame's MainFrame_Process @0x5bf9c —
  // the VM tick / the element's own step — before the render reads it.)
  if (dialogueBox.frameView) {
    if (session.select?.timeoutFrame !== true) dialogueBox.frameView = null;
    else if (!dialogueBox.frameViewTicked) {
      rop2TextBoxTick(dialogueBox.frameView, { wordMode: textWordMode(), policy: S.policy });
      dialogueBox.frameViewTicked = true;
    }
  }
}

/** The closed-box arm of tickDialogueReveal: a select body closed by the
 *  commit OK draws nothing (no talk state); the close fade it sits under
 *  steps every other frame (@ 0x3dc00).
 *  @param {RoP2BootHostState} S @param {any} tb @returns {boolean} */
function tickClosedDialogueBox(S, tb) {
  const { session, dialogueBox, policy, stepDialogueDsc, clearDialogueDscLatch } = S;
  dialogueBox.tickedThisFrame = false;
  resetClosedSelectBoxIfNative(tb, session, policy);
  if (dialogueBox.frameView && !dialogueBox.frameView.closed && session.wait === 'select' && session.select?.timeoutFrame === true) {
    stepDialogueDsc(dialogueBox.owner);
  } else {
    clearDialogueDscLatch();
  }
  return session.wait === 'select';
}

/** The typing arm: one tickTextBox step over the live box, including the
 *  dwell-close arm that resumes the parked script and re-arms the next box.
 *  @param {RoP2BootHostState} S @param {any} tb @param {boolean} fresh
 *  @returns {{ dwellClosed: boolean, moved: boolean, pauseBeforeDraw: any }} */
function tickDialogueTyping(S, tb, fresh) {
  const { session, dialogueBox, policy, textWordMode, clearDialogueDscLatch, textBoxInitMainFrame, syncDialogueBox, stepDialogueFaces, stepDialogueDsc } = S;
  let moved = false;
  let pauseBeforeDraw = tb.pauseState;
  if (!dialogueBox.tickedThisFrame && !fresh && (session.wait === 'dialogue' || session.wait === 'select' || session.selectRetiredThisFrame === true)) {
    const step = rop2TextBoxTick(tb, { wordMode: textWordMode(), policy });
    if (step.close && session.wait === 'dialogue') {
      // tickMovie @0x3deac: the dwell ran out → EventMgr_initTextBox; the
      // parked script resumes exactly like an OK close.
      dialogueBox.lastPageLen = tb.pageLen;
      dialogueBox.owner = null;
      dialogueBox.tb = null;
      clearDialogueDscLatch();
      textBoxInitMainFrame();
      session.advanceDialogue();
      const nextBox = syncDialogueBox();
      if (nextBox.tb && !nextBox.tb.closed) {
        stepDialogueFaces(dialogueBox.owner, nextBox.tb, nextBox.tb.pauseState);
        stepDialogueDsc(dialogueBox.owner);
      }
      return { dwellClosed: true, moved: true, pauseBeforeDraw };
    }
    moved = step.moved;
    pauseBeforeDraw = step.pauseBeforeDraw;
  }
  return { dwellClosed: false, moved, pauseBeforeDraw };
}

/** The render-side arms of tickDialogueReveal: faces, the +0xbe DSC fade,
 *  and the ▼ blink / paused-marker repaints.
 *  @param {RoP2BootHostState} S @param {any} tb @param {any} typing @returns {boolean} */
function finishDialogueRevealTick(S, tb, typing) {
  const { dialogueBox, stepDialogueFaces, stepDialogueDsc } = S;
  let moved = typing.moved;
  const pauseBeforeDraw = typing.pauseBeforeDraw;
  // This frame's render draws the op39 faces (slide/motion/cell step), the
  // +0xbe DSC/name-tag fade (@0x3c9ac-0x3c9c0), and the ▼ blink — all change
  // pixels per EventMgr_Render frame while active.
  if (stepDialogueFaces(dialogueBox.owner, tb, pauseBeforeDraw)) moved = true;
  if (stepDialogueDsc(dialogueBox.owner)) moved = true;
  if (!moved && tb.cursor >= tb.pageLen && (tb.mode <= 1 || tb.mode === 4)) moved = true; // ▼ blink @0x39efc
  // A paused flag box (mode <= 1) mid-page blinks the continue marker five
  // frames on / five off (@0x39e64) while the typing is frozen — the host
  // owes a repaint every frame or the marker sits frozen in a static room.
  if (!moved && tb.pauseState === 1 && tb.mode <= 1 && tb.cursor < tb.pageLen) moved = true;
  return moved;
}

/** One game frame of the live box (tickMovie → tickTextBox, dwell arm).
 *  Returns true when the frame changed what the box draws (typed glyphs,
 *  a pause landing, or the box closing) — the host repaints only then.
 *  @param {RoP2BootHostState} S @returns {boolean} */
function tickDialogueRevealImpl(S) {
  const { dialogueBox, faceView, syncDialogueBox, clearDialogueDscLatch } = S;
  tickDialogueFrameView(S);
  const { tb, fresh } = syncDialogueBox();
  if (!tb) {
    faceView.draws = [];
    faceView.owner = null;
    clearDialogueDscLatch();
    return false;
  }
  if (tb.closed) return tickClosedDialogueBox(S, tb);
  const typing = tickDialogueTyping(S, tb, fresh);
  if (typing.dwellClosed) return true;
  dialogueBox.tickedThisFrame = false;
  return finishDialogueRevealTick(S, tb, typing);
}

/** The swallow arms of EventMgr_keyPressedInTextBox @ 0x3d1f8: an OK that
 *  the box consumes without turning or closing — the dwell lock (+0x78 > 0
 *  0x3d214, 'ignored'), a pause release (EventMgr_PauseText(0) @ 0x3d284,
 *  'unpause') or the typing completion (@ 0x3d270, 'reveal'). Returns
 *  'reveal' for any of them (the detailed verdict rides
 *  dialogueRevealState().lastKey); null = the OK proceeds to the page /
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  close rule (turnDialoguePage). */
function completeDialogueRevealImpl(S) {
  const { dialogueBox, session, syncDialogueBox, textWordMode } = S;
  if (session.wait !== 'dialogue') return null;
  const { tb } = syncDialogueBox();
  if (!tb) return null;
  if (!(tb.dwell > 0 || tb.pauseState === 1 || tb.cursor < tb.pageLen)) return null;
  dialogueBox.lastKey = rop2TextBoxKey(tb, { wordMode: textWordMode() });
  return 'reveal';
}

/** The page/close half of EventMgr_keyPressedInTextBox (@ 0x3d23c-0x3d28c):
 *  +0x80 += +0x88 and re-measure ('page'), or initTextBox at the string
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  end ('close' — the caller resumes the VM). */
function turnDialoguePageImpl(S) {
  const { clearDialogueDscLatch, dialogueBox, session, syncDialogueBox, textBoxInitMainFrame, textWordMode } = S;
  if (session.wait !== 'dialogue') return 'close';
  const { tb } = syncDialogueBox();
  if (!tb) return 'close';
  const verdict = rop2TextBoxKey(tb, { wordMode: textWordMode() });
  dialogueBox.lastKey = verdict;
  if (verdict === 'page') return 'page';
  dialogueBox.lastPageLen = tb.pageLen;
  dialogueBox.owner = null;
  dialogueBox.tb = null;
  clearDialogueDscLatch();
  textBoxInitMainFrame();
  return 'close';
}

/** EventMgr_initTextBox @ 0x3a408-0x3a410 `str #0,[MainFrame_Get()]`: every
 *  box close zeroes MainFrame[0] — the word the ▼ blink / face cells
 *  (textMainFrame) and the select close fade (@ 0x3dc00, the VM's
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  gameFrameCount) read. */
function textBoxInitMainFrameImpl(S, { afterProcess = false } = {}) {
  const { session } = S;
  // A touch is serviced in EventMgr_Render (@0x3fcb8), after this frame's MainFrame_Process
  // step: when the host already pre-stepped MainFrame[0] before EventMgr touch dispatch
  // (session._mainFramePreStepped, S21-V02), tick() skips its head step so MainFrame[0] is
  // zeroed directly; otherwise park one below 0 so tick()'s head step lands on 0.
  session.gameFrameCount = (afterProcess && !session._mainFramePreStepped) ? -1 : 0;
}

/** A select commit — OK (EventMgr_KeyPressed @ 0x3d3dc), a tap on the current
 *  row (-5 → same arm) or the expiry (drawSTimer @ 0x3d770) — tail-calls
 *  EventMgr_keyPressedInTextBox: the BODY box takes that OK. Typing →
 *  typed out; more pages → the next page types under the fade; the last
 *  page → initTextBox: the talk state ends (+0x7e = -1, isTalkState
 *  0x39570) and EventMgr_Render stops calling drawText (@ 0x3fbec) — the
 * @param {RoP2BootHostState} S
 * @param {any} [via]
 * @returns {any}
 *  question box, its sheet, name and faces vanish at the commit. */
function selectCommitKeyImpl(S, via = {}) {
  const { dialogueBox, policy, session, syncDialogueBox, textBoxInitMainFrame, textWordMode } = S;
  if (session.wait !== 'select') return;
  const { tb } = syncDialogueBox();
  if (!tb) return;
  // EventMgr_Render @0x3fb08: tickEvent -> tickMovie -> tickTextBox @0x3dfc4 runs
  // before drawText @0x3fdf4 and drawSelect @0x3fc04. When drawSTimer times out at
  // @0x3d770, this frame has already ticked the body textbox.
  if (session.select?.timeoutFrame === true && !dialogueBox.tickedThisFrame) {
    rop2TextBoxTick(tb, { wordMode: textWordMode(), policy });
    dialogueBox.tickedThisFrame = true;
  }
  // The EXPIRY commit runs inside drawSelect (drawSTimer @0x3d770), after
  // this frame's drawText (@0x3fbec): the frame still shows the box as it
  // stood — keep that view for the expiry frame's paint (select.timeoutFrame).
  dialogueBox.frameView = session.select?.timeoutFrame === true ? { ...tb } : null;
  dialogueBox.frameViewTicked = true;
  dialogueBox.lastKey = rop2TextBoxKey(tb, { wordMode: textWordMode() });
  if (tb.closed) {
    if (session.dialogue) session.dialogue.closed = true;
    textBoxInitMainFrame({ afterProcess: via?.touch === true });
  }
}

/** EventMgr_KeyPressed @ 0x3d3e0..0x3d3e8 -> @ 0x3d468: while a retired select's
 *  body textbox remains live ([em+0x7e] >= 0, isTalkState == 1) and no popup
 *  stands, an OK key/tap still feeds EventMgr_keyPressedInTextBox without
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  resuming the already-running script queue. */
function keyRetainedSelectBoxImpl(S, { afterProcess = false } = {}) {
  const { clearDialogueDscLatch, dialogueBox, session, syncDialogueBox, textBoxInitMainFrame, textWordMode } = S;
  if (session.wait === 'dialogue' || session.wait === 'select') return null;
  if (!(session.dialogue && session.dialogue.fromSelect === true && session.dialogue.closed !== true)) return null;
  const { tb } = syncDialogueBox();
  if (!tb || tb.closed) return null;
  const verdict = rop2TextBoxKey(tb, { wordMode: textWordMode() });
  dialogueBox.lastKey = verdict;
  if (tb.closed) {
    dialogueBox.lastPageLen = tb.pageLen;
    dialogueBox.owner = null;
    dialogueBox.tb = null;
    clearDialogueDscLatch();
    session.dialogue.closed = true;
    session.dialogue = null;
    textBoxInitMainFrame({ afterProcess });
    return 'close';
  }
  return verdict;
}

/** Observation-only snapshot of the live box (tests + the band audit lane).
 *  `cursor`/`glyphs` count drawable glyphs of the current page (typed /
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  whole page); the raw native fields ride alongside. */
function dialogueRevealStateImpl(S) {
  const { dialogueBox } = S;
  const tb = dialogueBox.tb;
  if (!tb) {
    return { armed: false, page: 0, cursor: 0, glyphs: 0, instant: false, complete: true, lastKey: dialogueBox.lastKey };
  }
  const glyphs = rop2GlyphCount(tb.raw, tb.pageStart, tb.pageStart + tb.pageLen, tb.width);
  const cursor = rop2GlyphCount(tb.raw, tb.pageStart, tb.pageStart + tb.cursor, tb.width);
  return {
    armed: true,
    page: tb.page,
    pageCount: rop2TextBoxPageCount(tb.raw, tb.width, tb.maxLines),
    cursor, glyphs,
    instant: tb.op === 41,
    complete: tb.cursor >= tb.pageLen,
    pageStart: tb.pageStart, pageLen: tb.pageLen, typed: tb.cursor,
    pauseState: tb.pauseState, pauseSkip: tb.pauseSkip, dwell: tb.dwell,
    lastKey: dialogueBox.lastKey,
  };
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} live
 * @param {any} tb
 * @param {any} pauseBeforeDraw
 * @returns {any}
 */
function stepDialogueFacesImpl(S, live, tb, pauseBeforeDraw) {
  const { dialogueFaceArt, faceView, session, textMainFrame } = S;
  faceView.owner = live;
  if (!live || live.opcode !== 39 || !live.face || typeof session.faceFrame !== 'function') {
    faceView.draws = [];
    return false;
  }
  const f = live.face;
  // +0xac = s8(op0) % 100 (@0x3e564-0x3e57c) must equal slot A's face for
  // the talking motion (@0x3cdb0/@0x3d0c8).
  const speaking = (f.a % 100) === f.faceId && tb !== null && tb.cursor < tb.pageLen && pauseBeforeDraw !== 1;
  const draws = session.faceFrame({ speaking, frameOdd: (textMainFrame() & 1) === 1 });
  for (const d of draws) {
    if (faceView.enters.get(d.face) !== d.enter) {
      faceView.enters.set(d.face, d.enter);
      faceView.cells.set(d.face, 0); // loadFace → SP_loadSpResS: a fresh sprite
    }
    const art = dialogueFaceArt.get(d.face);
    const raw = faceView.cells.get(d.face) ?? 0;
    const drawn = art ? resolveDrawnCell(art.record, d.action, 0, raw).drawnCell : raw; // SP_drawSpriteEff clamp @0x71a88-0x71ad0
    d.cell = drawn;
    faceView.cells.set(d.face, drawn + (d.cellStep ? 1 : 0));
  }
  faceView.draws = draws;
  return draws.length > 0;
}

/**
 * @param {any} ctx
 * @param {any} art
 * @param {any} action
 * @param {any} cell
 * @param {any} x
 * @param {any} y
 * @returns {any}
 */
function paintFaceSprite(ctx, art, action, cell, x, y) {
  const frame = drawSpriteCell(art.record, art.images, {
    action, dir: 0, cell, x, y, firstFrame: false, bindings: 'strict',
  });
  let sticky = null;
  let painted = 0;
  for (const part of frame.parts) {
    const bank = art.images[part.image] ?? sticky;
    if (art.images[part.image]) sticky = art.images[part.image];
    const image = bank?.[part.child] ?? null;
    if (!image || !Number.isInteger(part.left) || !Number.isInteger(part.top)) continue;
    blitRop2SpritePart(ctx, part, image, { paintWidePartOp, tag: 'dialogue-face' });
    painted += 1;
  }
  return { cell: frame.drawnCell, parts: painted };
}

/** EventMgr_drawCloseUp @ 0x3c0b8 for a live op38 box: the 80% fullscreen
 *  wash + ic/IMG_CU_%02d at the native origin (src/render/rop2/closeup.js).
 *  Render runs it BEFORE drawText (@ 0x3fdfc → @ 0x3fe00), so paintDialogue
 *  calls this before faces/sheet/glyphs. Non-38 boxes and observation
 *  paints return null (Render's beq falls through to drawText-only
 *  0x3fdf4); an op38 box whose art is still in flight paints nothing
 * @param {RoP2BootHostState} S
 * @param {any} ctx
 * @param {any} live
 * @param {any} lcdW
 * @param {any} lcdH
 * @returns {any}
 *  (the [em,#0x37c] guard @ 0x3c0d8) and reports pending. */
function paintDialogueCloseUpImpl(S, ctx, live, lcdW, lcdH) {
  const { dialogueCloseUpArt } = S;
  if (live?.opcode !== 38 || !Number.isInteger(live.closeupId)) return null;
  const img = dialogueCloseUpArt.get(live.closeupId) ?? null;
  if (!img) return { id: live.closeupId, pending: true };
  return { id: live.closeupId, ...paintRoP2CloseUp(ctx, img, lcdW, lcdH), pending: false };
}

/** Paint the frame's face draws: slot A (action, then the 0/11 overlay
 *  while it slides in) then slot B (action + the 0/11 overlay), at
 * @param {RoP2BootHostState} S
 * @param {any} ctx
 * @param {any} live
 * @param {any} lcdW
 * @param {any} lcdH
 * @returns {any}
 *  (+0xc0 = CX ± 5*slide, faceY = CY + 3*slide) anchor 0x12. */
function paintDialogueFaceImpl(S, ctx, live, lcdW, lcdH) {
  const { dialogueBox, dialogueFaceArt, faceView, stepDialogueFaces } = S;
  if (!live?.face || !Number.isInteger(live.face.faceId)) return null;
  if (faceView.owner !== live) stepDialogueFaces(live, dialogueBox.owner === live ? dialogueBox.tb : null, dialogueBox.tb?.pauseState ?? 0);
  const cx = lcdW >> 1; // +0xc0 := _lcdG[0x48] (@0x3e16c)
  const cy = lcdH >> 1; // EventMgr_getFaceY @0x395c8 = _lcdG[0x4a]
  const out = { faceId: live.face.faceId, pending: false, parts: 0, slots: /** @type {any[]} */ ([]) };
  for (const d of faceView.draws) {
    const art = dialogueFaceArt.get(d.face);
    if (!art) { out.pending = true; continue; }
    const x = cx + d.dx;
    const y = cy + d.dy;
    const body = paintFaceSprite(ctx, art, d.action, d.cell ?? 0, x, y);
    let overlayParts = 0;
    if (d.overlay !== null) overlayParts = paintFaceSprite(ctx, art, d.overlay, 0, x, y).parts;
    out.parts += body.parts + overlayParts;
    out.slots.push({ slot: d.slot, face: d.face, action: d.action, cell: body.cell, x, y, overlay: d.overlay });
    if (d.slot === 'A') Object.assign(out, { action: d.action, cell: body.cell, x, y, slide: (d.dy / 3) | 0 });
  }
  return out;
}

/** EventMgr_drawNameBox @ 0x3b75c-0x3b7d0 text: ids > 100 (`cmp #0x64;
 *  bhi`) draw Text_getText(1, 0x21) = t/T_GM[33] ("? ? ?"), others
 * @param {RoP2BootHostState} S
 * @param {any} nameId
 * @returns {any}
 *  ItemData_CharGetName. */
function dialogueSpeakerNameImpl(S, nameId) {
  const { content } = S;
  if (!Number.isInteger(nameId) || nameId < 0 || nameId > 0xff) return null;
  if (nameId > 100) return content?.textBanks?.['t/T_GM']?.entries?.[0x21] ?? null;
  return content?.charById?.get(nameId)?.name ?? null;
}

/** EventMgr_drawNameBox @ 0x3b674 (called from drawTextFrame @ 0x3ca28 for
 *  op38/43 with +0xac != 0xff, op39 with face slot A): tag at y = frameY-16
 *  (@ 0x3b684); left arm (side byte 1) at x 0 with rows growing right, else
 *  the right arm at x = lcdW-57 (@ 0x3b7a4-0x3b7c0) with rows growing left;
 *  five 1px rows 0x34..0x38 wide then the 57x11 body, #5e5f5c at
 *  (80 - min(20*[+0xbe], 80))% (@ 0x3b688-0x3b6cc); the name at (x+13, y+4)
 *  white, or the '}' tint 0xc69f59 when it is the current player
 * @param {RoP2BootHostState} S
 * @param {any} ctx
 * @param {any} live
 * @param {any} dsc
 * @param {any} lcdW
 * @param {any} frameY
 * @returns {any}
 *  (_iCurPlayerIdx @ 0x3b73c-0x3b750). */
function paintDialogueNameBoxImpl(S, ctx, live, dsc, lcdW, frameY) {
  const { dialogueSpeakerName, fontRenderable, glyphFont, session } = S;
  const op = live?.opcode;
  if (op !== 38 && op !== 39 && op !== 43) return null;
  const nameId = Number.isInteger(live.nameId) ? live.nameId : null;
  if (nameId === null) return null;
  const name = dialogueSpeakerName(nameId);
  const left = live.nameLeft === true;
  const w = 57;
  const h = 16;
  const x = left ? 0 : lcdW - w;
  const y = frameY - 16;
  const alphaPct = 80 - Math.min(20 * Math.max(0, dsc), 80);
  // The tag rows + body are five + one DM_FillRectAlphaRGB (0x3b6f4 /
  // 0x3b738) at (0x50 - min(fade, 0x50))% — prim565, 565-exact.
  const tag = rop2EventMgrNameBox(ctx, 0, frameY, left ? 1 : 0, 20 * Math.max(0, dsc));
  if (tag.x !== x || tag.y !== y || tag.pct !== alphaPct) throw new Error('rop2 boot: name tag geometry drifted from EventMgr_drawNameBox');
  let drawn = 0;
  const hero = Number.isInteger(session.game?.heroChar) ? session.game.heroChar : null;
  const color = rop2Css565(nameId === hero ? 0xc69f59 : 0xffffff); // HF_SetColor packs to 565 (@0x52c88)
  if (name && fontRenderable && glyphFont) {
    const walk = rop2DrawWalk(name, /** @type {any} */ ({ width: 1000, x: x + 13, y: y + 4, pauseSkip: Infinity }));
    for (const g of walk.glyphs) glyphFont.drawGlyph(ctx, g.char, g.x, g.y, g.color === '#ffffff' ? color : rop2GlyphInk(g.color));
    drawn = walk.glyphs.length;
  }
  return { name, nameId, side: left ? 'left' : 'right', x, y, w, h, alphaPct, drawn, color };
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} ctx
 * @param {any} marker
 * @returns {any}
 */
function paintTextMarkerImpl(S, ctx, marker) {
  const { textMainFrame } = S;
  if (!marker || !S.hudArt) return null;
  const m = ROP2_TEXTBOX_MARKER;
  const img13 = S.hudArt.get(m.child);
  const img14 = S.hudArt.get(m.blinkChild);
  if (!img13 || !img14) return null;
  const on = (textMainFrame() % m.blinkPeriod) <= m.blinkOnThrough; // @0x39efc / @0x39e64
  /** @type {any[]} */ const drawn = [];
  const put = /** @type {(img: any, child: any, x: any) => any} */ ((img, child, x) => {
    const [px, py] = applyAnchor(x, marker.y, img.width, img.height, m.anchor);
    blitRop2Image(ctx, img, px, py);
    drawn.push({ child, x: Math.round(px), y: Math.round(py) });
  });
  if (marker.kind === 'arrow') {
    // EventMgr_drawDnArrow @0x39ec4: child 14 at x+4 THEN child 13 at x,
    // only on the lit half; nothing on the other five frames.
    if (on) { put(img14, m.blinkChild, marker.x + m.blinkDx); put(img13, m.child, marker.x); }
  } else {
    // EventMgr_drawContinue @0x39e28: the lit half draws 14 then 13, the
    // other half 13 alone.
    if (on) put(img14, m.blinkChild, marker.x + m.blinkDx);
    put(img13, m.child, marker.x);
  }
  return { kind: marker.kind, x: marker.x, y: marker.y, lit: on, drawn };
}

/** A transient fully-typed box for an observation paint (no live wait):
 * @param {RoP2BootHostState} S
 * @param {any} rawText
 * @param {any} page
 * @param {any} lcdW
 * @param {any} lcdH
 * @returns {any}
 *  the requested page, typed through, pauses walked over. */
function observationBoxImpl(S, rawText, page, lcdW, lcdH) {
  const { policy } = S;
  const tb = rop2OpenTextBox(/** @type {any} */ ({
    raw: rawText, op: null, mode: 0,
    width: rop2TextBoxWrapWidth(null, { mode: 0, lcdW }),
    maxLines: rop2DialogueLinesPerPage(null, { lcdH }),
    policy,
  }));
  tb.pauseSkip = Number.MAX_SAFE_INTEGER;
  rop2TextBoxTick(tb, { policy });
  tb.cursor = tb.pageLen;
  for (let p = 0; p < page; p += 1) {
    if (rop2TextBoxKey(tb) !== 'page') break;
    rop2TextBoxTick(tb, { policy });
    tb.cursor = tb.pageLen;
  }
  return tb;
}

/**
 * Paint the frame's text layer exactly as EventMgr_drawText @ 0x3cb88 →
 * EventMgr_drawTextFrame @ 0x3c830 do (plan: src/render/rop2/textbox.js),
 * after the op38 close-up (EventMgr_drawCloseUp @ 0x3c0b8 runs BEFORE
 * drawText, Render @ 0x3fdfc → @ 0x3fe00):
 *   0. a live op38 box: the 80% fullscreen wash + ic/IMG_CU_%02d art;
 *   1. op39 faces (slot A then B) — only for the op39 box;
 *   2. mode 4: the 50px style-1 popup at CY-48 (alpha 60);
 *   3. flag boxes (mode <= 1, @ 0x3cc58): the DSC sheet at the frame Y
 *      (EventMgr_drawDscBox @ 0x39c18, alpha (60 - min(20*[+0xbe],60))% —
 *      the gate is the FLAG: `bne @ 0x3c85c` tests `cmp r2,#0` @ 0x3c848,
 *      the `ldrb [+0xbe]` between them sets no flags), the name tag, then
 *      the bottom chrome (select popup → GameFrame_drawGameBotUI @ 0x3ca38,
 *      else the SKIP label child 16 @ 0x3ca88);
 *   4. the HF text (white base, CTT colours) from +0x80 over +0x88 bytes;
 *   5. the corner marker (▼ DnArrow / drawContinue while paused);
 *   6. +0xbe decays once per EventMgr_Render frame (@ 0x3c9ac-0x3c9c0, stepped
 *      in tickDialogueReveal); extra transition/input repaints reuse that
 *      frame's latched pre-decrement value without consuming another step.
 * A live wait (dialogue, or the select body box) paints its native box;
 * any other call is an observation paint of `page`, fully typed.
 */
/** The live Map show rect [camera+8..0xe] for the painted room (the
 *  Map_initVar @ 0x5c334 per-map derivation over the LIVE DP words): box
 *  modes 5..8 and the right-anchored X of modes 3/7/8 sit on this rect
 *  (EventMgr_drawText @ 0x3cd70/@ 0x3cbe8/@ 0x3c8d8 via Map_getShowX/Y/W/H),
 *  never the DP box. Falls back to the DP rect while the room background
 * @param {RoP2BootHostState} S
 * @param {any} lcdW
 * @param {any} lcdH
 * @returns {any}
 *  size is unstaged. */
function dialogueShowRectImpl(S, lcdW, lcdH) {
  const { imageDimensions, scenario } = S;
  const dp = rop2DpRect(lcdW, lcdH);
  const dims = imageDimensions.get(rop2SceneBackdropId(scenario.byScene.get(S.currentSceneId)) ?? S.currentRoom?.imageId);
  if (!dims) return dp;
  const view = rop2MapViewRect(dims.w, dims.h, /** @type {any} */ (dp));
  return { x: view.showX, y: view.showY, w: view.showW, h: view.showH };
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} live
 * @param {any} rawText
 * @param {any} page
 * @param {any} lcdW
 * @param {any} lcdH
 * @returns {any}
 */
function dialogueBoxForPaintImpl(S, live, rawText, page, lcdW, lcdH) {
  const { dialogueBox, observationBox, session, syncDialogueBox } = S;
  let tb;
  if (live) {
    tb = syncDialogueBox().tb;
    if (dialogueBox.frameView && session.wait === 'select' && session.select?.timeoutFrame === true) tb = dialogueBox.frameView;
  } else {
    tb = observationBox(rawText, Math.max(0, page | 0), lcdW, lcdH);
  }
  // initTextBox ended the talk state (+0x7e = -1): EventMgr_Render skips
  // drawText (@0x3fbec) — no sheet, faces, name, glyphs, and no +0xbe decay.
  if (!tb || (live && tb.closed)) return null;
  return tb;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} rawText
 * @returns {any}
 */
function paintDialogueImpl(S, rawText, { revealed = null, page = 0 } = {}) {
  const { canvas, dialogueBox, dialogueBoxForPaint, dialogueShowRect, fontRenderable, glyphFont, liveTextOwner, paintDialogueCloseUp, paintDialogueFace, paintDialogueNameBox, paintTextFrameChrome, paintTextMarker, policy, session } = S;
  const ctx = canvas();
  const lcdW = ctx.canvas?.width ?? LOGICAL_WIDTH;
  const lcdH = ctx.canvas?.height ?? LOGICAL_HEIGHT;
  const owner = liveTextOwner();
  const onLive = owner !== null && owner.rawText === rawText;
  const live = onLive ? owner : null;
  const dsc = dialoguePaintDsc(session, dialogueBox, live);
  const noView = {
    drawn: 0, pageIndex: 0, pageCount: 0, hasMore: false, dsc,
    revealed: 0, revealComplete: true, face: null, nameBox: null, origin: null, popup: null, closeup: null,
  };
  if (typeof rawText !== 'string') return noView;
  const stagedBox = dialogueBoxForPaint(live, rawText, page, lcdW, lcdH);
  if (!stagedBox) return noView;
  const tb = previewDialogueBox(stagedBox, revealed);
  const plan = rop2TextBoxDrawPlan(tb, /** @type {any} */ ({ lcdW, lcdH, show: dialogueShowRect(lcdW, lcdH), policy }));
  // Render order screen-effect → close-up → text (@0x3fde0 → @0x3fdfc →
  // @0x3fe00): the room pass already painted, the close-up goes before the
  // faces/sheet/glyphs below, and the host overlays ride after this call.
  const closeup = live ? paintDialogueCloseUp(ctx, live, lcdW, lcdH) : null;
  const face = live ? paintDialogueFace(ctx, live, lcdW, lcdH) : null;
  if (plan.popup) paintRoP2PopupFrameStyle1(ctx, plan.popup);
  let nameBox = null;
  let chrome = null;
  if (plan.flag) {
    const sheet = ROP2_TEXTBOX_SHEET;
    // EventMgr_drawDscBox @0x39c18: the seven DM_FillRectAlphaRGB fills in
    // guest order (sheet.fills) at (60 - min(20*[+0xbe], 60))% — 565-exact.
    rop2DscBox(ctx, plan.frameY, sheet.alphaPct(dsc));
    if (live) nameBox = paintDialogueNameBox(ctx, live, dsc, lcdW, plan.frameY);
    if (live && S.hudArt) chrome = paintTextFrameChrome(ctx, S.hudArt);
  }
  let drawn = 0;
  if (fontRenderable && glyphFont) {
    const endingTitleContrast = ending15TitleContrast(session, live, plan.glyphs, policy);
    for (const g of plan.glyphs) {
      const ink = endingTitleContrast && g.color === '#ffffff' ? rop2GlyphInk('#000000') : rop2GlyphInk(g.color);
      glyphFont.drawGlyph(ctx, g.char, g.x, g.y, ink); // HF 565 pen (@0x52c88)
    }
    drawn = plan.glyphs.length;
  }
  const marker = paintTextMarker(ctx, plan.marker);
  return dialoguePaintView({ tb, plan, dsc, drawn, marker, chrome, face, nameBox, closeup });
}

// ---- VM driving ----
/**
 * @param {RoP2BootHostState} S
 * @param {any} [limit]
 * @returns {any}
 */
function runToIdleImpl(S, limit = 200) {
  const { session } = S;
  let steps = 0;
  while (session.busy && steps < limit) {
    steps += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick();
  }
  return { idle: !session.busy, steps };
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} sceneId
 * @returns {any}
 */
function enterSceneImpl(S, sceneId) {
  const { clearDialogueDscLatch, scenario, session } = S;
  const scene = scenario.byScene.get(sceneId);
  if (!scene) throw new Error(`rop2 boot: unknown scene ${sceneId}`);
  S.currentRoom = scene;
  S.currentBg = backgroundName(/** @type {any} */ (rop2SceneBackdropId(scene)));
  S.motionStates = new Map();
  S.roomDrawnCells = new Map(); // placements/keys are per-map; the drawn-cell ledger starts fresh
  S.currentSceneId = sceneId;
  clearDialogueDscLatch();
  session.loadMap(sceneId);
  S.currentCamFx = session.camFx ?? null;
  S.currentLoaderGen = session.loaderGeneration ?? null;
  return scene;
}

/**
 * @param {RoP2BootHostState} S
 * @returns {Promise<any>}
 */
async function ensureTitleArtImpl(S) {
  const { definitionBytes, fontRenderable, glyphFont, manifest, renderer } = S;
  if (S.titleArt) return S.titleArt;
  const defBytes = definitionBytes.get('s/SPR_TITLE');
  if (!defBytes) throw new Error('rop2 boot title: missing s/SPR_TITLE definition bytes');
  const rec = parseSpriteRecord(defBytes, 's/SPR_TITLE');
  if (rec.actions.length !== 4) {
    throw new Error(`rop2 boot title: s/SPR_TITLE actions ${rec.actions.length} != 4`);
  }
  /**
   * @param {string} name
   * @returns {Promise<any>}
   */
  async function loadTitleBank(name) {
    const record = manifest.recordByName.get(name);
    if (!record) throw new Error(`rop2 boot title: missing manifest record ${name}`);
    const list = [];
    for (const id of record.imageIds ?? []) {
      const image = manifest.imageById.get(id);
      list.push(image ? await renderer.loadImage(image.src, image.format) : null);
    }
    return list;
  }
  /** @type {any} */ const art = {
    banks: {
      PRESS: await loadTitleBank('i/IMG_PRESS'),
      GRADE: await loadTitleBank('i/IMG_GRADE_12'),
    },
    sprites: { TITLE: rec },
    spriteImages: { TITLE: await loadTitleBank('i/IMG_TITLE') },
  };
  if (fontRenderable && glyphFont) {
    art.font = { font: glyphFont, layout: layoutRoP2Text, drawPage: drawRoP2Page };
  }
  S.titleArt = art;
  return art;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} event
 * @returns {any}
 */
function fireTitleAudioImpl(S, event) {
  const { titleCtl } = S;
  const step = advanceAudio(titleCtl.audio, event);
  titleCtl.audio = step.state;
  titleCtl.intents.push(...step.intents);
  return step.intents;
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function releaseTitleToMenuImpl(S) {
  const { fireTitleAudio, titleCtl } = S;
  fireTitleAudio({ type: 'title', phase: 'exit' }); // SM_ReleaseBgSnd @0x3860c
  titleCtl.loadWhat = 5; // LoadFrame_setLoadWhat(5) @0x389dc
}

/**
 * @param {RoP2BootHostState} S
 * @returns {Promise<any>}
 */
async function paintTitleImpl(S) {
  const { canvas, ensureTitleArt, fireTitleAudio, releaseTitleToMenu, setStatus, titleCtl } = S;
  if (titleCtl.loadWhat !== null) return 'menu'; // handoff consumed: a dead title never re-steps
  titleCtl.tick += 1; // one 50 ms MainFrame frame per paint (MyTimer @0x68b4c)
  const stepped = stepRoP2Title(titleCtl.state, titleCtl.tick); // even-tick gate inside
  titleCtl.state = stepped.state;
  if (!titleCtl.shown) {
    titleCtl.shown = true;
    fireTitleAudio({ type: 'title', phase: 'enter' }); // clip 0, loop=1, latched
  }
  if (stepped.event === 'to-menu') releaseTitleToMenu();
  const assets = await ensureTitleArt();
  // The clear, the (CX,CY) sprite origin and the overlays read the LIVE
  // _lcdG words on the phone (DM_Initialize writes them from the surface) —
  // the canvas device carries them here; 240x400 reproduces the reference
  // plan numbers exactly (audit title-lcd-device-baked).
  const tctx = canvas();
  S.titleAudit = paintRoP2TitlePlan(tctx, describeRoP2TitleDraw(titleCtl.state, {
    lcdW: tctx.canvas?.width ?? LOGICAL_WIDTH,
    lcdH: tctx.canvas?.height ?? LOGICAL_HEIGHT,
  }), assets);
  setStatus('검은방 2 — 타이틀');
  return titleCtl.loadWhat === 5 ? 'menu' : 'title';
}

/** Any-tap title input, NO gate (Title_KeyPressed @ 0x385e4 ignores the key). */
/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function titleTapImpl(S) {
  const { releaseTitleToMenu, titleCtl } = S;
  if (titleCtl.loadWhat !== null) return 'menu';
  const r = roP2TitleTap(titleCtl.state);
  titleCtl.state = r.state;
  if (r.event === 'to-menu') releaseTitleToMenu();
  return titleCtl.loadWhat === 5 ? 'menu' : 'title';
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function titleStatusImpl(S) {
  const { titleCtl } = S;
  return {
    mot: titleCtl.state.mot,
    frm: titleCtl.state.frm,
    cell: titleCtl.state.cell,
    tick: titleCtl.tick,
    loadWhat: titleCtl.loadWhat,
  };
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function drainTitleAudioImpl(S) {
  const { titleCtl } = S;
  const out = titleCtl.intents;
  titleCtl.intents = [];
  return out;
}

/** Legacy first-room render kept for the boot-first-room oracle (now WITH sprites). */
/**
 * @param {RoP2BootHostState} S
 * @returns {Promise<any>}
 */
async function paintFirstRoomImpl(S) {
  const { renderRoom, setStatus } = S;
  const result = await renderRoom();
  setStatus(`검은방 2 — ${S.currentRoom.floor ?? ''} ${S.currentRoom.name ?? ''}`.trim());
  return { ...result, name: S.currentRoom.name };
}

/** Drain the opening but HOLD on the first dialogue page (painted with HF
 *  glyphs) so a browser screenshot can capture a readable line. Holding is
 *  the default: a non-holding drain silently consumes player input (the
 *  intro must park, never drain — see beginRoP2Opening). No test or host
 *  path relies on the old default (the host no longer calls this; the
 * @param {RoP2BootHostState} S
 * @returns {Promise<any>}
 *  inspect harness passes holdDialogue explicitly). */
async function drainOpeningImpl(S, { holdDialogue = true, alreadyEntered = false } = {}) {
  const { clearDialogueDscLatch, dialogueBox, ensureDialogueArt, enterScene, firstScene, paintDialogue, renderRoom, scenario, session } = S;
  if (alreadyEntered) {
    // startNewGame already entered the first scene in the VM; mirror
    // enterScene's host-side sync without a second loadMap (which would
    // throw while the opening event still owns the session).
    S.currentRoom = firstScene;
    S.currentBg = backgroundName(/** @type {any} */ (rop2SceneBackdropId(firstScene)));
    S.motionStates = new Map();
    S.roomDrawnCells = new Map();
    S.currentSceneId = scenario.firstSceneId;
    clearDialogueDscLatch();
    S.currentCamFx = session.camFx ?? null;
    S.currentLoaderGen = session.loaderGeneration ?? null;
  } else {
    enterScene(scenario.firstSceneId);
  }
  let steps = 0;
  let dialogue = null;
  // 3000 bounds the modelled opening: 49 dialogue parks + the title wait +
  // ~200 effect-block/yield ticks (measured; margin 10x).
  while (session.busy && steps < 3000) {
    steps += 1;
    if (session.wait === 'dialogue') {
      dialogue = { textId: session.dialogue.textId, rawText: session.dialogue.rawText };
      if (holdDialogue) break;
      session.advanceDialogue();
    } else if (session.wait === 'select') session.respondSelect(0);
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick();
  }
  const roomRender = await renderRoom();
  let rendered = { drawn: 0 };
  if (dialogue) {
    // STATIC-CAPTURE convention (audit dialogue-typewriter-reveal-missing):
    // this drain path has no pump, so its single held-page paint shows the
    // WHOLE page (arm the cursor fully, then paint once) — live play types
    // the same box one glyph per 50 ms tick through advanceRoomTick.
    dialogueBox.fullNext = true;
    await ensureDialogueArt(session.dialogue);
    rendered = paintDialogue(dialogue.rawText);
  }
  const snap = session.snapshot();
  return {
    idle: holdDialogue ? session.wait === 'dialogue' : (!session.busy && snap.wait === null),
    held: holdDialogue && session.wait === 'dialogue',
    steps, mapId: snap.mapId,
    zones: session.game.zones.length, doors: session.game.doors.length,
    dialogue, rendered, room: roomRender,
    eventTypes: session.effects.map(/** @type {(e: any) => any} */ ((e) => e.type)),
  };
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} eventId
 * @returns {Promise<any>}
 */
async function investigateImpl(S, eventId) {
  const { runToIdle, session } = S;
  const dispatched = session.inspect(eventId);
  const result = runToIdle();
  const snap = session.snapshot();
  return {
    eventId, dispatched,
    idle: result.idle && snap.wait === null,
    steps: result.steps, mapId: snap.mapId,
    effects: session.effects.map(/** @type {(e: any) => any} */ ((e) => e.type)),
  };
}

/**
 * Right-softkey SKIP while the opening dialogue owns input
 * (EventMgr_drawTextFrame 0x3ca88 SKIP label + MainFrame_checkPointSoftKey2
 * 0x5ba88 → EventMgr_KeyPressed '#'). Starts `_bSkipEvent` (base VM
 * setSkipEvent) exactly like the RoP1 host and runs the SAME bounded
 * EventMgr tick drain (`session.tick()`, which dispatches `tickSkipping()`
 * fast-forward) while the skip holds; the native auto-clears at the event
 * terminus (initTemp) and NEVER at select/acquisition (the loop stops
 * there). Every extra tap while `skipping` is consumed (keys are ignored
 * 0x37914..0x37920) so a multi-tap can never freeze or double-drive.
 * Returns the paint/observation record (room repaint + band owner).
 * @param {RoP2BootHostState} S
 * @returns {Promise<any>}
 */
async function skipDrainOpeningImpl(S) {
  const { renderRoom, session } = S;
  const driven = drainSkipDrive(session);
  const snap = session.snapshot();
  const room = (snap.error || (session.pendingMinigame != null && session.skipping === true))
    ? { spritesDrawn: 0, partsDrawn: 0 }
    : await renderRoom();
  return {
    steps: driven.steps, mapId: snap.mapId,
    skipping: driven.skipping,
    wait: driven.wait,
    idle: driven.idle,
    room,
  };
}

/** Drive a scene to its op20 (minigame) launch. Returns the pending slot. */
/**
 * @param {RoP2BootHostState} S
 * @param {any} sceneId
 * @param {any} [limit]
 * @returns {any}
 */
function driveToMinigameImpl(S, sceneId, limit = 600) {
  const { enterScene, session } = S;
  enterScene(sceneId);
  let steps = 0;
  while (steps < limit && session.busy && session.wait !== 'minigame') {
    steps += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick();
  }
  if (session.wait !== 'minigame') return null;
  const slot = session.pendingRequest.slot;
  // The mount seam consumes the FROZEN contract ctx (minigames/contract.js
  // CREATE_CTX_FIELDS): slots 1/3/5 take the PERSISTED answer store
  // (analogKey0/digitKey0, generated once at event bit 50 — never
  // fabricated at launch), timed slots 4/6/8/9 take the session rng
  // (inclusive UM_Rand semantics). This is what stopped slot 1/3 launches
  // from throwing.
  S.activeMini = { slot, meta: describeSlot(slot), state: createMiniGame(slot, session.minigameCreateCtx(slot)) };
  return {
    slot,
    backImgIdx: session.pendingRequest.backImgIdx,
    family: S.activeMini.meta.family,
    bgRecord: session.pendingRequest.bgRecord,
    imbRecord: session.pendingRequest.imbRecord,
    roomBackRecord: session.pendingRequest.roomBackRecord,
    originMap: session.pendingRequest.originMap,
    mapBackImgIdx: session.pendingRequest.mapBackImgIdx,
  };
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} input
 * @returns {any}
 */
function stepMinigameImpl(S, input) {
  if (!S.activeMini) return null;
  const r = stepMiniGame(S.activeMini.state, input);
  S.activeMini.state = r.state;
  return r;
}

/**
 * Drive the active family module to a natural verdict WITHOUT fabricating a
 * result: for a Timing slot it closes the intro card and types the exact
 * command digits the module generated (value->key), advancing ticks so rounds
 * roll; returns { done, success, outcome } for the host to hand back to
 * resolveMinigame. Any other family is stepped once and reported honestly.
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function autoPlayMinigameImpl(S) {
  const { stepMinigame } = S;
  if (!S.activeMini) throw new Error('rop2 boot: no active minigame');
  const valueToKey = /** @type {(v: any) => any} */ ((v) => (v === 10 ? KEY.STAR : 0x30 + v));
  stepMinigame(KEY.OK); // close the intro card (starts the timer for 4/6/8/9)
  let guard = 0;
  while (!S.activeMini.state.done && guard < 6000) {
    guard += 1;
    const st = S.activeMini.state;
    if (st.popup === 'success' || st.popup === 'failure') { stepMinigame(KEY.OK); continue; }
    if (st.family === 'Timing' && st.popup === 'play' && Array.isArray(st.command) && st.command.length) {
      const expected = st.command[st.pos];
      if (st.pos < st.command.length) stepMinigame(valueToKey(expected));
      stepMinigame({ nowMs: (st.lastTickMs ?? 0) + 60, frames: 1 });
      continue;
    }
    stepMinigame({ nowMs: (st.lastTickMs ?? 0) + 60, frames: 1 });
    if (S.activeMini.state === st) break; // no progress -> stop
  }
  const st = S.activeMini.state;
  return { done: !!st.done, success: !!st.success, family: S.activeMini.meta.family, outcome: st.success ? 'success' : 'failure' };
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function renderMiniGameFrameImpl(S) {
  const { canvas, clear } = S;
  if (!S.activeMini) return null;
  const cmds = renderMiniGame(S.activeMini.state);
  const ctx = canvas();
  clear();
  let painted = 0;
  for (const c of cmds) {
    if (c.op === 'fillRect' || c.op === 'rect') {
      ctx.fillStyle = rgbHex(c.color);
      const x = Math.max(0, (c.x | 0) + 120), y = Math.max(0, (c.y | 0) + 200);
      ctx.fillRect(x, y, Math.max(1, c.w | 0), Math.max(1, c.h | 0));
      painted += 1;
    }
  }
  // panel backdrop
  ctx.fillStyle = '#0a0a12';
  const vctx = ctx.canvas;
  const vdp = rop2DpRect(vctx?.width ?? LOGICAL_WIDTH, vctx?.height ?? LOGICAL_HEIGHT);
  ctx.fillRect(vdp.x, vdp.y, vdp.w, vdp.h);
  return { slot: S.activeMini.slot, family: S.activeMini.meta.family, popup: S.activeMini.state.popup, done: S.activeMini.state.done, success: S.activeMini.state.success, painted };
}

/** Resolve the running minigame with a caller-chosen outcome and return to the
 * @param {RoP2BootHostState} S
 * @param {any} outcome
 * @returns {Promise<any>}
 *  room through the VM's RoP2 resolveMinigame (sets SUC/FAIL bit + reloads). */
async function resolveMinigameImpl(S, outcome) {
  const { renderRoom, session } = S;
  if (!S.activeMini) throw new Error('rop2 boot: no active minigame');
  const slot = S.activeMini.slot;
  session.resolveMinigame({ id: slot, outcome });
  const sucBit = SUC_SWITCH[slot];
  const failRaw = FAIL_SWITCH[slot];
  S.activeMini = null;
  const render = await renderRoom();
  return {
    slot, outcome,
    successBit: sucBit, successSet: getSwitchEvent(session.game, sucBit) === 1,
    failBit: failRaw === 0xff ? null : failRaw,
    failSet: failRaw === 0xff ? null : getSwitchEvent(session.game, failRaw) === 1,
    mapId: session.mapId, room: render,
  };
}

/**
 * @param {any} color
 * @returns {any}
 */
function rgbHex(color) {
  const n = Number.isInteger(color) ? color : 0xffffff;
  return `rgb(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255})`;
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function bankViewImpl(S) {
  const { session } = S;
  const g = session.game;
  const trim = /** @type {(a: any) => any} */ ((a) => { const x = [...(a || [])]; while (x.length && x[x.length - 1] === 0) x.pop(); return x; });
  return {
    mapId: session.mapId,
    room: session.rop2RoomId,
    wait: session.error ? 'blocked' : session.wait,
    events: trim(g.eventBytes),
    under: trim(g.underBytes),
    char: trim(g.charBytes),
    pass: trim(g.passCharBytes),
    listUp: trim(g.listUpCharBytes),
    keywords: trim(g.keywordBytes),
    select: trim(g.selectBytes),
    situ: trim(g.situBytes),
    inventory: [...g.itemSlots],
  heroChar: g.heroChar ?? 0,
  useDataChar: g.useDataChar ?? 0,
  roster: session.charMenuRoster(),
  cursorType: g.cursorType,
  // _useData {type,slot,char} — cond 11 (`useItemEq`) matches the u8 low
  // byte of useData[0] under the mode gate cursorType===1; routeMix picks
  // the merge-held slot from useData[1] when the cursor is armed.
  useData: Array.isArray(g.useData) ? [...g.useData] : [-1, -1, -1],
  bgImageId: g.bgImageId ?? null,
    clearCount: g.clearCount,
    profileEndings: [...session.profile.endings],
    // Proof-driver observation only: the native 23-byte _switchProfile bank
    // (GameData_getSwitch 0x3fec0, 2-bit MSB rows). Never written by bankView;
    // missing high bytes read as zero exactly like the save codec's slice(23).
    profileSwitchBytes: Array.from({ length: 23 }, (_, i) => (g.profileSwitchBytes?.[i] ?? 0) & 0xff),
  };
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} picks
 * @returns {any}
 */
function setRoutePicksImpl(S, picks) {
  S.routePicks = Array.isArray(picks) ? [...picks] : [];
  return S.routePicks.length;
}

/** Waits that stop the skip fast-forward arm (interactive stops, the
 *  slot-26 staff-roll park, and the same-run yield/screenFx continuations a
 *  re-arm would corrupt — see pumpRoute).
 *  @type {string[]} */
const PUMP_SKIP_STOPS = ['select', 'popup', 'minigame', 'gameover', 'credits', 'yield', 'screenFx'];

/** Arm the fast-forward ONLY on a non-interactive stop (see pumpRoute).
 *  @param {RoP2BootHostState} S */
function armPumpSkip(S) {
  const { session } = S;
  if (S.pumpSkip && !PUMP_SKIP_STOPS.includes(session.wait)) session.setSkipEvent(true);
}

/** @param {RoP2BootHostState} S @param {(k: string) => void} bump */
function pumpDialogueStep(S, bump) {
  const { session } = S;
  bump('dialogue');
  const live = session.dialogue?.rawText;
  if (typeof live === 'string' && live.length > 0) S.lastScriptDialogue = live;
  // While the skip flag holds, keys are ignored (0x37914) and the
  // movieSkip tick owns progress: advance through tick(), never
  // advanceDialogue() (a skip-gated no-op there would stall the
  // drain). The accelerator's frame is synthetic, so it passes 0
  // (S02-V02 / S18-03: a skipped frame otherwise charges its real delta).
  // Without the flag this is the plain drain.
  if (session.skipping) session.tick(0);
  else session.advanceDialogue();
}

/** @param {RoP2BootHostState} S @param {(k: string) => void} bump */
function pumpPopupStep(S, bump) {
  const { session } = S;
  bump('popup');
  // A popup STOPs the fast-forward (like a select: interactive):
  // clear the flag first, then dismiss through the ordinary facade.
  if (session.skipping) session.setSkipEvent(false);
  session.dismissPopup();
}

/** @param {RoP2BootHostState} S @param {(k: string) => void} bump */
function pumpSelectStep(S, bump) {
  const { session } = S;
  if (S.routePicks.length === 0 || typeof S.routePicks[0] !== 'number') {
    throw new Error('rop2 route: unresolved select (choice picks are a later conversion phase)');
  }
  bump('select');
  // Interactive stop: the responder is skip-gated, so never confirm
  // while the fast-forward flag holds.
  if (session.skipping) session.setSkipEvent(false);
  session.respondSelect(S.routePicks.shift());
}

/** @param {RoP2BootHostState} S @param {(k: string) => void} bump */
function pumpMinigameStep(S, bump) {
  const { session } = S;
  const head = S.routePicks[0];
  if (!head || typeof head !== 'object' || (head.mg !== 'success' && head.mg !== 'failure' && head.mg !== 'return')) {
    throw new Error('rop2 route: unresolved minigame handoff (typed picks are a later conversion phase)');
  }
  bump('minigame');
  S.routePicks.shift();
  if (session.skipping) session.setSkipEvent(false);
  // Frozen contract outcomes are success|failure only: a legacy
  // 'return' pick is the puzzle's CLR exit — a real
  // MiniGame_ExitMiniGame(0) whose FAIL[7] = 0xFF latches no bit,
  // i.e. an honest 'failure' verdict (never a silent no-op).
  session.resolveMinigame({
    id: session.pendingRequest.slot,
    outcome: head.mg === 'return' ? 'failure' : head.mg,
  });
}

/** One pump iteration dispatched on the VM wait: 'continue' to drain the
 *  next boundary, 'return' when the pump stops AT it (gameover / credits
 *  park / room idle).
 *  @param {RoP2BootHostState} S @param {(k: string) => void} bump
 *  @returns {'continue' | 'return'} */
function pumpRouteStep(S, bump) {
  const { session } = S;
  if (session.wait === 'dialogue') { pumpDialogueStep(S, bump); return 'continue'; }
  if (session.wait === 'popup') { pumpPopupStep(S, bump); return 'continue'; }
  if (session.wait === 'select') { pumpSelectStep(S, bump); return 'continue'; }
  if (session.wait === 'minigame') { pumpMinigameStep(S, bump); return 'continue'; }
  if (session.wait === 'gameover') { bump('gameover'); return 'return'; }
  // The slot-26 staff-roll park STOPS the drain exactly like gameover:
  // op26 (`EventMgr_onFunctions` case 26 @0x3ef8c) parks the interpreter
  // on wait='credits' (busy while `_eventManager[0x4b4] != 0`, released
  // by `EventMgr_freeStaff @0x3b844`) and ONLY the host roll owner may
  // release it (creditsFinished → resolveCredits, which also pumps the
  // same chunk tail — the gallery op95 unlocks sit behind it). Ticking
  // past it here would stall on the busy field, and resolving it here
  // would skip the roll the interactive path plays.
  if (session.wait === 'credits') { bump('credits'); return 'return'; }
  if (session.wait === null && session.funcQueue.length === 0) return 'return';
  bump('ticks');
  // Synthetic frame: the accelerator advances the script, not wall time.
  // A skipped frame still charges its REAL delta to the running chapter
  // clock (EventMgr_movieSkip never pauses it — S02-V02 / S18-03), so the
  // helper drive passes 0 and never fabricates chapter seconds.
  if (session.skipping) session.tick(0);
  else session.tick();
  return 'continue';
}

/** Drain the FIFO to the next boundary (idle / gameover), resolving only the
 *  non-terminal waits exactly like the model replayer's drain. G6 fast-QA:
 *  when `pumpSkip` is armed the drain FIRST raises the game's own skip flag
 *  (`setSkipEvent` -> the FIXED `tickSkipping` movieSkip policy
 *  `EventMgr_movieSkip @ 0x37a5c`): connective dialogue/delay/fade/camera
 *  waits fast-finish inside the same tick, while selects/popups/handoffs
 *  stop exactly like they do in play (op64/65 clears the flag before the
 *  select publishes), so decisions are NEVER skipped. `pumpMetrics` counts
 *  the real-time equivalents (ticks/dialogue beats) the accelerated drain
 *  consumed, for the plain-playthrough wall-clock estimate.
 *  @param {RoP2BootHostState} S @param {number} [limit] */
function pumpRouteImpl(S, limit = 5000) {
  const { session } = S;
  let steps = 0;
  const bump = /** @type {(k: any) => any} */ ((k) => { if (S.pumpMetrics) S.pumpMetrics[k] = (S.pumpMetrics[k] ?? 0) + 1; });
  // Arm the fast-forward ONLY on a non-interactive stop: a verb's own
  // dispatch may already have reached a select/gameover/credits, and the
  // skip-gated responder APIs (beginSelectConfirm) must never face the flag.
  // (credits parks the interpreter exactly like gameover: the slot-26 roll
  // owner — never the skip drain — releases it, so it is an arm stop too.)
  // [p2-F5] 'yield' is NOT a stop to arm over: it is the SAME onFunctions
  // run continuing next frame (@0x3eb4c epilogue; op10 @0x3ee24, op54
  // @0x3ebdc after its +0x17 clear). Arming across a yield re-raises a skip
  // flag the run itself just cancelled — natively only the player's own
  // key-down sets +0x17, never the pump — and silently folded every
  // following dialogue of the chunk (the fast-ending terminal line went
  // empty: the tail never read like the model drain). 'screenFx' is the
  // same class since the op54 camera arm: op54 clears +0x17 @0x3ebdc then
  // parks 'screenFx' (`_parkCameraArm`), so timer-expiry #3/#6 reach the
  // pump already parked there -- arming re-raised the cancelled flag and
  // the terminal dialogue was tick-skipped unseen (glyphs 0).
  armPumpSkip(S);
  try {
    for (;;) {
      if (session.error) throw new Error(`rop2 route: VM halt: ${session.error.message}`);
      if (steps++ > limit) throw new Error(`rop2 route: drain stall (wait=${session.wait}, queue=${session.funcQueue.length})`);
      if (pumpRouteStep(S, bump) === 'return') return;
    }
  } finally {
    if (S.pumpSkip && session.skipping) session.setSkipEvent(false);
  }
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} endingId
 * @returns {any}
 */
function endingLineImpl(S, endingId) {
  const { endingById } = S;
  const row = endingById?.get(endingId) ?? null;
  return row && row.title ? `엔딩${endingId} [${row.title}]` : `엔딩${endingId}`;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} effectsBefore
 * @param {any} [dispatched]
 * @returns {Promise<any>}
 */
async function routeFinishImpl(S, effectsBefore, dispatched = true) {
  const { bankView, endingLine, paintDialogue, renderRoom, session } = S;
  const newEffects = session.effects.slice(effectsBefore);
  const types = newEffects.map(/** @type {(e: any) => any} */ ((e) => e.type));
  const gameoverEffect = newEffects.find(/** @type {(e: any) => any} */ ((e) => e.type === 'gameover')) ?? null;
  const endingEffect = newEffects.find(/** @type {(e: any) => any} */ ((e) => e.type === 'ending')) ?? null;
  const profileSave = newEffects.filter(/** @type {(e: any) => any} */ ((e) => e.type === 'profileSave')).pop() ?? null;
  const head = session.funcQueue[0] ?? null;
  const termIns = head ? head.instructions[head.pc - 1] : null;
  const terminalSite = head && termIns
    ? { chunk: head.id, offset: termIns.offset, opcode: termIns.opcode }
    : null;
  const room = session.error ? null : await renderRoom();
  let terminal = null;
  if (!session.error && session.wait === 'gameover' && gameoverEffect) {
    // Native GameFrame_drawGameOver @0x437c8 draws mosaic + logo + modal
    // only — never an ending title. The sighting is the last script
    // dialogue text (e.g. id25 '{[트루엔딩]&'), never `엔딩N [title]`;
    // every frozen gameover route drains such a line before op15.
    // `destination` is the native freeGameOver @0x43710 landing the host
    // applies after the modal: rewind (ids 3..9 -> map 15/loadWhat 4) or
    // script-resume. The quotient (raw/100) dies at `strb @0x3ede4`.
    const line = (typeof S.lastScriptDialogue === 'string' && S.lastScriptDialogue.length > 0)
      ? S.lastScriptDialogue
      : '';
    const painted = paintDialogue(line);
    terminal = {
      kind: 'gameover',
      id: gameoverEffect.endingId,
      line,
      glyphs: painted.drawn,
      site: terminalSite,
      destination: rop2GameOverDestination(gameoverEffect.endingId),
    };
  } else if (!session.error && session.wait === 'credits' && session.pendingRequest?.type === 'credits') {
    // Slot-26 staff-roll PARK marker — the gameover shape, not a final
    // terminal: the pump stopped AT the park (busy while
    // `_eventManager[0x4b4] != 0`) so the host roll owner can mount, run
    // the native free path (creditsFinished → resolveCredits) and resume
    // the same chunk tail. routePlanRun breaks on this marker and either
    // hands off (no hook: the host owns the roll from here) or awaits the
    // host release and re-drains, so the logged step carries the
    // post-release unlock evidence — never a release taken here.
    const spec = rop2TerminalWaitSpec('credits');
    terminal = {
      kind: 'credits',
      slot: spec.slot,
      site: terminalSite,
    };
  } else if (!session.error && endingEffect) {
    const line = endingLine(endingEffect.endingId);
    const painted = paintDialogue(line);
    terminal = {
      kind: 'unlock',
      id: endingEffect.endingId,
      unlocked: !!endingEffect.unlocked,
      line,
      glyphs: painted.drawn,
      site: terminalSite,
    };
  }
  return {
    bank: bankView(),
    effects: types,
    dispatched,
    room,
    profileSaved: profileSave ? [...profileSave.endings] : null,
    terminal,
  };
}

/** Loader-frame scene entry step (legal `loadMap` facade, never a raw write). */
/**
 * @param {RoP2BootHostState} S
 * @param {any} sceneId
 * @returns {any}
 */
function routeEnterImpl(S, sceneId) {
  const { enterScene, pumpRoute, routeFinish, session } = S;
  const id = Number(sceneId);
  if (!Number.isInteger(id) || id < 0) throw new Error(`rop2 route: bad scene id ${String(sceneId)}`);
  const effectsBefore = session.effects.length;
  enterScene(id);
  pumpRoute();
  return routeFinish(effectsBefore);
}

/** Native checkAndDoEvent step (legal `dispatchEvent` facade). */
/**
 * @param {RoP2BootHostState} S
 * @param {any} trigger
 * @param {any} eventId
 * @returns {any}
 */
function routeDispatchImpl(S, trigger, eventId) {
  const { pumpRoute, routeFinish, session } = S;
  const t = Number(trigger);
  const e = Number(eventId);
  if (!Number.isInteger(t) || t < 0 || t > 255) throw new Error(`rop2 route: bad trigger ${String(trigger)}`);
  if (!Number.isInteger(e)) throw new Error(`rop2 route: bad event id ${String(eventId)}`);
  const effectsBefore = session.effects.length;
  const dispatched = session.dispatchEvent(t, e);
  pumpRoute();
  return routeFinish(effectsBefore, dispatched);
}

/** G1 in-engine door/object hit: the cursor OK-key over a door/sprite/zone
 *  carrying this event id (`Cursor_checkObject @ 0x306fc` latch →
 *  `EventMgr_OnEventMsgOkKey @ 0x3f9e8`, trigger 1) → the scene's condition
 * @param {RoP2BootHostState} S
 * @param {any} eventId
 * @returns {any}
 *  chunk runs in the VM; its op46 (@ 0x3f084) switches the map in-engine. */
function routeDoorImpl(S, eventId) {
  const { pumpRoute, routeFinish, session } = S;
  const e = Number(eventId);
  if (!Number.isInteger(e) || e < 0) throw new Error(`rop2 route: bad door event id ${String(eventId)}`);
  const effectsBefore = session.effects.length;
  const dispatched = session.inspect(e);
  pumpRoute();
  return routeFinish(effectsBefore, dispatched);
}

/** G1 in-engine edge walk: cursor reached map edge `edge` (1=UP, 2=DOWN,
 *  3=LEFT, 4=RIGHT — `Cursor_changeMapCursorDir @ 0x30da8` →
 *  `EventMgr_onMsgMoveEdge @ 0x3f994`): gated by the `_idxEdgeMap` slot
 *  (cond code 13 @ 0x3f484) via `canMoveMap @ 0x398e8`, dispatches the
 * @param {RoP2BootHostState} S
 * @param {any} edge
 * @returns {any}
 *  mapped event chunk with trigger 255. */
function routeEdgeImpl(S, edge) {
  const { pumpRoute, routeFinish, session } = S;
  const n = Number(edge);
  if (!Number.isInteger(n) || n < 1 || n > 4) throw new Error(`rop2 route: bad edge ${String(edge)}`);
  const effectsBefore = session.effects.length;
  const dispatched = session.moveEdge(n);
  pumpRoute();
  return routeFinish(effectsBefore, dispatched);
}

/** G1/G5 item combine: the content.json recipe over the two slots is the
 *  catalog the native QuickMenu merge consumes (result1+result0 inserted,
 *  merged type arms the cursor @ 0x6f6f0→@ 0x30280); the VM applies it
 *  through `combineSlots`. The merge-held item is the cursor-ARMED slot:
 *  with the corrected item model the cursor MODE byte is 1 when an item is
 *  armed and `_useData[1]` carries the equipped SLOT (`ItemPop_select
 *  0x58980` reads `_useData`) — NOT a probe of `inv[b] === cursorType`,
 *  which compared an inventory type against the 3-value mode byte and so
 *  never matched (the masked defect). Mirrors the beam's
 *  `mergeDisasmActions` ordering, so a frozen merge replays identically.
 *  The held item's mix bytes (`CSV_getByte(2,type,s+2)` @ 0x57300) are
 * @param {RoP2BootHostState} S
 * @param {any} slotA
 * @param {any} slotB
 * @returns {any}
 *  passed so a menu-dead row (not listed, e.g. recipe 27→133) is rejected. */
function routeMixImpl(S, slotA, slotB) {
  const { content, pumpRoute, routeFinish, session } = S;
  const a = Number(slotA);
  const b = Number(slotB);
  if (!Number.isInteger(a) || !Number.isInteger(b) || a === b || a < 0 || b < 0) {
    throw new Error(`rop2 route: combine needs two distinct slots, got ${String(slotA)},${String(slotB)}`);
  }
  const inv = session.game.itemSlots;
  const rec = (content?.recipes ?? []).find(/** @type {(r: any) => any} */ ((r) => (r.in0 === inv[a] && r.in1 === inv[b])
    || (r.in1 === inv[a] && r.in0 === inv[b])));
  if (!rec) throw new Error(`rop2 route: no native recipe for slot pair ${String(inv[a])}+${String(inv[b])}`);
  const armed = session.game.cursorType === 1 && Number.isInteger(session.game.useData?.[1]);
  const heldCursor = armed && session.game.useData[1] === b ? b : a;
  const partner = heldCursor === a ? b : a;
  const heldMix = content?.itemById?.get(inv[heldCursor])?.mix ?? null;
  const effectsBefore = session.effects.length;
  session.combineSlots(heldCursor, partner, { ...rec, heldMix });
  pumpRoute();
  return routeFinish(effectsBefore, true);
}

/** G5 item disassemble: quick-menu disasm success (`ItemPop_processItemDisAsm
 *  0x57e4c` mode!=0 → @ 0x57f34 `QuickMenu_MergeDisasmSuc @ 0x6f6f0` →
 *  `Cursor_setItemCursor @ 0x30280`): the content.json DI_4 row over the
 *  slot's item (row = `items[type].disAsm`, parent-bound) removes the item,
 *  inserts the 1..3 outputs and arms the cursor with the last output — the
 * @param {RoP2BootHostState} S
 * @param {any} slot
 * @returns {any}
 *  only writer for item 11 (the scene-2 hub-door key from item 10). */
function routeDisasmImpl(S, slot) {
  const { content, pumpRoute, routeFinish, session } = S;
  const s = Number(slot);
  if (!Number.isInteger(s) || s < 0) throw new Error(`rop2 route: bad slot ${String(slot)}`);
  const inv = session.game.itemSlots;
  const type = inv[s];
  const item = Number.isInteger(type) ? content?.itemById?.get(type) : null;
  if (!item || !Number.isInteger(item.disAsm) || item.disAsm < 0) {
    throw new Error(`rop2 route: item ${String(type)} has no disassembly row (disAsm < 0)`);
  }
  const row = content?.disasmById?.get(item.disAsm);
  if (!row || row.parentItem !== type) {
    throw new Error(`rop2 route: disasm row ${item.disAsm} does not belong to item ${type}`);
  }
  const effectsBefore = session.effects.length;
  session.disassembleSlot(s, { id: row.id, parentItem: row.parentItem, outputs: row.outputs, itemDisAsm: item.disAsm });
  pumpRoute();
  return routeFinish(effectsBefore, true);
}

/** G5 equip step: `ItemPop_select @ 0x58980` -> `ItemPop_setUseItemMode
 *  0x5888c` -> `Cursor_setItemCursor @ 0x30280`: the equipped slot lands in
 *  `_useData` {type,slot} and the cursor MODE byte becomes the CONSTANT 1
 *  (cond 1 `cursorTypeEq` / cond 11 `useItemEq` read exactly that); the VM
 * @param {RoP2BootHostState} S
 * @param {any} slot
 * @returns {any}
 *  facade is `selectUseSlot`. */
function routeUseImpl(S, slot) {
  const { pumpRoute, routeFinish, session } = S;
  const s = Number(slot);
  if (!Number.isInteger(s) || s < 0) throw new Error(`rop2 route: bad slot ${String(slot)}`);
  const effectsBefore = session.effects.length;
  session.selectUseSlot(s);
  pumpRoute();
  return routeFinish(effectsBefore, true);
}

/** G7 character-switch step: the CharSelMenu OK key (`CharSelMenu_KeyPressed
 *  0x2ff7c` confirm @ 0x2ffdc -> `GameData_setUseChar @ 0x400c0`, tail
 *  `ItemPop_setUseItemMode @ 0x5888c`): acting AS char `c` re-homes the
 *  item-use actor `_useData+3` (what cond-6 @ 0x3f360 compares), keeping the
 *  equipped item. Roster = `getCountEnableChar @ 0x40a20` mode 0 over the
 * @param {RoP2BootHostState} S
 * @param {any} charId
 * @returns {any}
 *  op22 pass-char bank @ 0xa1460; the VM facade is `charMenuSelect`. */
function routeCharMenuImpl(S, charId) {
  const { pumpRoute, routeFinish, session } = S;
  const c = Number(charId);
  if (!Number.isInteger(c) || c < 0) throw new Error(`rop2 route: bad char id ${String(charId)}`);
  const effectsBefore = session.effects.length;
  session.charMenuSelect(c);
  pumpRoute();
  return routeFinish(effectsBefore, true);
}

/** The roster the CharSelMenu would list right now (`_enAbledCharIdx`). */
/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function routeCharRosterImpl(S) {
  const { session } = S;
  return session.charMenuRoster();
}

/** The GameMenu Character leaf roster (`_enAbledCharIdx` mode 1: in-game
 *  SwitchChar 1|2, out-of-game ListUp 1|2 — `getCountEnableChar @ 0x40a20`
 * @param {RoP2BootHostState} S
 * @param {any} [inGame]
 * @returns {any}
 *  via `CharMenu_init(1, 0) @ 0x4748c`). */
function routeGameMenuCharRosterImpl(S, inGame = true) {
  const { session } = S;
  return session.gameMenuCharRoster({ inGame });
}

/**
 * HONEST chapter-clock step (timer.md Step 12): repeatedly accrue the
 * VM-owned game clock in <=1 s slices (`session.advanceGameClock`, which
 * runs the drawTimer poll: tick alarm then expiry), draining the route pump
 * between slices, until the timer FIRES (or a script turns it off) or the
 * budget runs out. A paused clock (alarm dispatch pending, menu-style hold)
 * is resumed by the room-idle tick exactly like GameFrame_Process @ 0x45948.
 * `Infinity` = run to expiry. NO door verb is involved: expiry sets event
 * bit 44 + TimerOff and dispatches chunk 13 with the native trigger 255
 * from inside the VM.
 * @param {RoP2BootHostState} S
 * @param {any} totalMs
 * @returns {Promise<any>}
 */
async function routeAdvanceClockImpl(S, totalMs) {
  const { pumpRoute, routeFinish, session } = S;
  const effectsBefore = session.effects.length;
  let spent = 0;
  let guard = 0;
  for (;;) {
    if (guard++ > 60000) throw new Error('rop2 route: chapter-clock advance budget exhausted');
    if (session.error) throw new Error(`rop2 route: VM halt: ${session.error.message}`);
    const t = session.game.timer2;
    const expiredAlready = session.effects.slice(effectsBefore).some(/** @type {(e: any) => any} */ ((e) => e.type === 'timerExpiry'));
    if (expiredAlready) break;
    if (t.limitMs <= 0) {
      if (totalMs === Infinity) {
        throw new Error(`rop2 route: waitTimer:expire with no armed chapter timer at scene ${session.mapId} (op28 never ran on this route — the endings must time out honestly)`);
      }
      break; // script turned the timer off mid-walk: the remaining ms die with it (honest)
    }
    if (t.paused) {
      session.tick(0); // room-idle frame = GameFrame_Process resume edge
      pumpRoute();
      continue;
    }
    const remain = t.limitMs - t.elapsedMs;
    const slice = Math.max(1, Math.min(remain, 1000, totalMs === Infinity ? 1000 : totalMs - spent));
    session.advanceGameClock(slice, 0);
    spent += slice;
    pumpRoute();
    if (totalMs !== Infinity && spent >= totalMs) break;
  }
  return routeFinish(effectsBefore, true);
}

/** @returns {any} */
/**
 * @returns {any}
 */
function freshPumpMetrics() {
  return { ticks: 0, dialogue: 0, popup: 0, select: 0, minigame: 0, gameover: 0, credits: 0 };
}

/** @param {number} i @param {any} a @param {any} r @param {any} metrics @returns {any} */
function routePlanLogEntry(i, a, r, metrics) {
  return {
    n: i,
    action: a,
    bank: r.bank,
    effects: r.effects,
    room: r.room,
    profileSaved: r.profileSaved,
    terminal: r.terminal,
    metrics,
  };
}

/** Dispatch one frozen plan step onto its route verb (the door:13 façade
 *  ban already ran over the whole plan in assertRoP2PlanStep).
 *  @param {RoP2BootHostState} S @param {any} a @param {number} i @returns {Promise<any>} */
async function dispatchRoutePlanStep(S, a, i) {
  const { routeDoor, routeAdvanceClock, routeEdge, routeUse, routeCharMenu, routeMix, routeDisasm, routeEnter, routeDispatch } = S;
  // The door:13 façade ban ran over the whole plan in assertRoP2PlanStep
  // before any step executed (chunk 13 belongs to GameFrame_drawTimer
  // @0x457f4: bit 44 + TimerOff + trigger 255, never a door verb).
  if (a.door !== undefined) return routeDoor(a.door);
  if (a.waitTimer !== undefined) {
    if (a.waitTimer !== 'expire') throw new Error(`rop2 route: waitTimer only supports 'expire', got ${JSON.stringify(a.waitTimer)}`);
    return routeAdvanceClock(Infinity);
  }
  if (a.advanceGameMs !== undefined) {
    const n = Number(a.advanceGameMs);
    if (!Number.isFinite(n) || n < 0) throw new Error(`rop2 route: advanceGameMs must be a finite ms amount, got ${String(a.advanceGameMs)}`);
    return routeAdvanceClock(n);
  }
  if (a.edge !== undefined) return routeEdge(a.edge);
  if (a.use !== undefined) return routeUse(a.use);
  if (a.charMenu !== undefined) return routeCharMenu(a.charMenu);
  if (a.mix !== undefined) return routeMix(Number(a.mix[0]), Number(a.mix[1]));
  if (a.disasm !== undefined) return routeDisasm(a.disasm.slot);
  if (a.enter !== undefined) return routeEnter(a.enter);
  if (a.dispatch !== undefined) return routeDispatch(a.trigger ?? 1, a.dispatch);
  throw new Error(`rop2 route: plan step ${i} unknown action ${JSON.stringify(a)}`);
}

/** The credits handoff of one plan step: without a host release hook the
 *  park marker stands and the step breaks; with one, await the NATIVE
 *  release, re-drain the same chunk tail, and re-collect the FULL step
 *  evidence (staffRoll + creditsResolve + the resumed tail's
 *  ending/profileSave — exactly what the Node mirror froze).
 *  @param {RoP2BootHostState} S @param {any} ctx
 *  @returns {Promise<{ entry: any, breakNow: boolean }>} */
async function resumeCreditsRouteStep(S, ctx) {
  const { session, pumpRoute, routeFinish } = S;
  const { a, i, hooks, r: firstResult, metrics, stepEffectsBefore } = ctx;
  let r = firstResult;
  if (typeof hooks?.awaitCreditsRelease !== 'function') {
    return { entry: routePlanLogEntry(i, a, r, metrics), breakNow: true };
  }
  await hooks.awaitCreditsRelease({ step: i, terminal: r.terminal });
  if (session.error) throw new Error(`rop2 route: VM halt: ${session.error.message}`);
  if (session.wait === 'credits') {
    throw new Error('rop2 route: credits park still held after the host release wait (the roll owner never freed it)');
  }
  S.pumpMetrics = freshPumpMetrics();
  pumpRoute();
  const resumeMetrics = S.pumpMetrics;
  S.pumpMetrics = null;
  for (const k of Object.keys(resumeMetrics)) metrics[k] = (metrics[k] ?? 0) + resumeMetrics[k];
  // Re-collect from the step's own effects floor so the logged step
  // carries the FULL evidence — staffRoll + creditsResolve + the
  // resumed tail's ending/profileSave — exactly what the Node mirror
  // froze (it resolves the same park inline through resolveCredits).
  r = await routeFinish(stepEffectsBefore, r.dispatched);
  return { entry: routePlanLogEntry(i, a, r, metrics), breakNow: false };
}

/** Run one frozen plan step end to end (dispatch, metrics, credits handoff).
 *  @param {RoP2BootHostState} S @param {any} a @param {number} i @param {any} hooks
 *  @returns {Promise<{ entry: any, breakNow: boolean }>} */
async function runRoutePlanStep(S, a, i, hooks) {
  const { session } = S;
  const stepEffectsBefore = session.effects.length;
  S.pumpMetrics = freshPumpMetrics();
  const r = await dispatchRoutePlanStep(S, a, i);
  const metrics = S.pumpMetrics;
  S.pumpMetrics = null;
  if (!session.error && r.bank.wait === 'credits' && r.terminal?.kind === 'credits') {
    // Credits handoff (the gameover halt shape, then resume): the pump
    // stopped AT the slot-26 park instead of throwing. Without a host
    // hook the park marker stands and the host roll owner takes over
    // from here. WITH the hook (the fast-plan console passes one) the
    // runner awaits the NATIVE release — the mounted roll running to
    // its threshold and firing creditsFinished → resolveCredits — and
    // then re-drains the SAME chunk tail past op26, where the gallery
    // op95 unlocks live. The release NEVER comes from this runner: a
    // direct resolveCredits here would skip the roll the interactive
    // path plays and diverge exactly in the unlock tail.
    return resumeCreditsRouteStep(S, { a, i, hooks, r, metrics, stepEffectsBefore });
  }
  return { entry: routePlanLogEntry(i, a, r, metrics), breakNow: false };
}

/**
 * G6 FAST FULL PLAYTHROUGH — batch one frozen route plan through the SAME
 * pack-scoped verbs the step-by-step console uses (no new mechanics): each
 * plan step maps 1:1 onto routeEnter/routeDispatch/routeDoor/routeEdge/
 * routeMix/routeDisasm/routeUse/routeCharMenu, so the per-step bank oracles
 * and the terminal evidence are produced by the identical drain. The fast
 * part is ONLY the real-time throttle: `fast.skip` arms the game's own
 * skip flag for the drains (tick-accel + skip-drive; selects/popups/
 * handoffs still stop — decisions are never skipped), and every step's
 * {bank,effects,terminal,metrics} is logged for the harness so the whole
 * divergent tail runs in ONE round trip. `picks` is the route FIFO,
 * exactly like setRoutePicks. Stops at the terminal (gameover is halted
 * AT, never acknowledged). A slot-26 staff-roll park stops AT the park
 * like gameover and breaks with a `{kind:'credits'}` marker — unless the
 * caller passes `hooks.awaitCreditsRelease`, in which case the runner
 * awaits the host roll owner's native release (creditsFinished →
 * resolveCredits) and re-drains the same chunk tail, logging the
 * post-release unlock evidence in the same step entry.
 * @param {RoP2BootHostState} S @param {any} plan @param {any} [hooks]
 * @returns {Promise<any>}
 */
async function routePlanRunImpl(S, plan, hooks = {}) {
  const { session } = S;
  const steps = Array.isArray(plan?.steps) ? plan.steps : null;
  if (!steps || steps.length === 0) throw new Error('rop2 route: plan needs steps[]');
  for (let i = 0; i < steps.length; i += 1) assertRoP2PlanStep(steps[i], i);
  S.routePicks = Array.isArray(plan.picks) ? [...plan.picks] : [];
  S.pumpSkip = plan?.fast?.skip === true;
  const log = [];
  try {
    for (let i = 0; i < steps.length; i += 1) {
      const outcome = await runRoutePlanStep(S, steps[i], i, hooks);
      log.push(outcome.entry);
      if (outcome.breakNow) break;
      if (outcome.entry.terminal || outcome.entry.bank.wait === 'gameover') break;
      if (outcome.entry.bank.wait === 'blocked') throw new Error(`rop2 route: plan step ${i} halted`);
    }
  } finally {
    S.pumpSkip = false;
    S.pumpMetrics = null;
    if (session.skipping) session.setSkipEvent(false);
  }
  const last = log[log.length - 1];
  return { steps: log, bank: last.bank, terminal: last.terminal ?? null };
}

/** G6 PREFIX CHECKPOINT — the pack's own quicksave of a stable room-idle
 *  state (`exportCheckpoint`: GameData_SaveGame fields + the RoP2 bank /
 *  inventory / cursor extensions). Only true room idle qualifies (the base
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  validator), so a checkpoint can never capture a mid-event state. */
function routeCheckpointSaveImpl(S) {
  const { bankView, session } = S;
  const cp = session.exportCheckpoint();
  session.effects.length = 0;
  return { checkpoint: cp, bank: bankView() };
}

/** Resume a checkpointed prefix IN PLACE (native map-load re-entry + the
 *  saved run state installed byte-for-byte) and drain to the repaint, so
 *  each ending case runs ONLY its divergent tail from the identical bank
 * @param {RoP2BootHostState} S
 * @param {any} cp
 * @returns {Promise<any>}
 *  the walked prefix ended on. */
async function routeCheckpointLoadImpl(S, cp) {
  const { bankView, renderRoom, session } = S;
  session.importCheckpoint(cp);
  const room = await renderRoom();
  return {
    bank: bankView(),
    effects: session.effects.map(/** @type {(e: any) => any} */ ((e) => e.type)),
    room,
    terminal: null,
    profileSaved: null,
    dispatched: true,
  };
}

// ---- notebook / item menu model (RoP2 content) ----
/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
function notebookModelImpl(S) {
  const { content } = S;
  if (!content) return null;
  return {
    itemCount: content.items.length,
    items: content.items.map(/** @type {(it: any) => any} */ ((it) => ({ id: it.id, name: it.name }))),
    keywordCount: content.keywords.length,
    keywords: content.keywords.slice(0, 24).map(/** @type {(k: any) => any} */ ((k) => ({ id: k.id, subject: k.subject, category: k.category }))),
    charCount: content.chars.length,
    chars: content.chars.map(/** @type {(c: any) => any} */ ((c) => ({ id: c.id, name: c.name, job: c.job }))),
    roomTitle: content.roomTitleByMap.get(S.currentRoom.id)?.name ?? null,
  };
}

/** @param {RoP2BootHostState} S @returns {any} */
function roomCursorVisualImpl(S) {
  const { roomCursorLive, syncCursorType } = S;
  if (!roomCursorLive()) return null;
  syncCursorType(S.roomCursor.visual);
  return { ...S.roomCursor.visual };
}

/** @param {RoP2BootHostState} S @returns {any} */
function roomFgiStateImpl(S) {
  const { fgiLive, fgiOptionOn } = S;
  const st = fgiLive();
  return { ...st.fgi, drawn: st.drawn ? st.drawn.map(/** @type {(d: any) => any} */ ((d) => d.slice())) : null, optionOn: fgiOptionOn() };
}

/** @param {RoP2BootHostState} S @returns {number} */
function frameArtPendingImpl(S) {
  return S.trackedArtLoads.size;
}

/** @param {RoP2BootHostState} S @returns {any} */
function titleLastAuditImpl(S) {
  return S.titleAudit;
}

/** @param {RoP2BootHostState} S @returns {any} */
function situStateImpl(S) {
  return { ...S.situ };
}

/** @param {RoP2BootHostState} S @returns {number} */
function spaceFlashFramesImpl(S) {
  return S.spaceFrm;
}

/** @param {RoP2BootHostState} S @param {any} [targetCtx] @returns {any} */
function paintPToneImpl(S, targetCtx = null) {
  const { session, canvas, makeTempCanvas } = S;
  const c = targetCtx || canvas();
  if (!c) return { overlay: 'none', alpha: 0 };
  const lcdW = c.canvas?.width ?? LOGICAL_WIDTH;
  const lcdH = c.canvas?.height ?? LOGICAL_HEIGHT;
  const skyGate = session.sky?.phase != null && (session.sky.phase & 0xff) <= 2;
  let ptoneAudit = { overlay: 'none', alpha: 0 };
  if (session.ptone.on !== 0 && !skyGate) {
    ptoneAudit = paintRoP2PTone(c, session.ptone, lcdW, lcdH);
  }
  let mosaicAudit = { overlay: 'none', level: 0 };
  const mosaicLevel = skyGate ? 0 : session.mosaic.level & 0xff;
  if (mosaicLevel !== 0) {
    const exactLcd = typeof c.getImageData === 'function' && typeof c.putImageData === 'function';
    mosaicAudit = typeof document === 'undefined' && !exactLcd
      ? { overlay: 'mosaic-skipped-no-canvas', level: mosaicLevel }
      : paintMosaicOverlay(c, mosaicLevel, lcdW, lcdH, makeTempCanvas, /** @type {(lo: any, hi: any) => any} */ ((lo, hi) => session.rng(lo, hi)));
  }
  return { ptone: ptoneAudit, mosaic: mosaicAudit };
}

/** @param {RoP2BootHostState} S */
function disposeImpl(S) {
  S.dialogueCloseUpArt.clear();
  S.dialogueCloseUpLoads.clear();
  S.dialogueFaceArt.clear();
  S.dialogueFaceLoads.clear();
  S.parsedEvtDefs.clear();
  S.cursorArt.clear();
  S.containerChildren.clear();
  S.makeTempCanvas.dispose();
}

/**
 * Build the one mutable host-state object every extracted boot impl reads
 * through (`S`). Session-scoped consts (manifest/scenario/caches/session
 * once constructed) and the rebindable closure lets of the original
 * `createRoP2Boot` body live here as fields; the two sticky cursor words
 * pinned by the host tests stay literal `let` bindings behind accessors.
 * @param {any} deps
 * @returns {RoP2BootHostState}
 */
function createBootState(deps) {
  const { renderer, setStatus, onTimerAlarm, policy, manifest, scenario, sprites, fontAudit, content, glyphFont, fontRenderable, definitionBytes, imageDimensions, firstScene, room, bgRecord } = deps;
  let roomCursorLastDir = 0;
  let roomCursorHalfToggle = 0;
  const dialogueFaceArt = new BoundedAssetCache({
    byteBudget: Math.floor(PACK_MEMORY_BUDGETS[2] / 2),
    maxEntries: 16,
    autoReleaseDrawable: false,
    sizeOf: (art) => {
      const imgs = art?.images?.[0];
      if (!Array.isArray(imgs)) return 0;
      let total = 0;
      for (let i = 0; i < imgs.length; i += 1) {
        const im = imgs[i];
        if (im && typeof im.width === 'number' && typeof im.height === 'number') total += im.width * im.height * 4;
      }
      return total;
    },
  });
  const S = {
    renderer, setStatus, onTimerAlarm, policy, manifest, scenario, sprites, fontAudit, content,
    glyphFont, fontRenderable, definitionBytes, imageDimensions, firstScene, room, bgRecord,
    session: null, liveSession: null,
    containerChildren: new Map(),
    parsedEvtDefs: new BoundedAssetCache({ byteBudget: 4 * 1024 * 1024, maxEntries: 128, autoReleaseDrawable: false }),
    evtSprResolver: null, focusLineResolver: null,
    // per-room placed-sprite motion banks (fresh on every map load, native calloc)
    motionStates: new Map(),
    // The room painter's MainFrame counter fallback (see mainFrameWord).
    roomTick: 0,
    // drawnCell of the last ANIMATED plan per placement key
    roomDrawnCells: new Map(),
    currentRoom: room, currentBg: bgRecord, currentSceneId: firstScene.sceneId,
    currentCamFx: null, currentLoaderGen: null,
    // P2HL-1 loader paint gate (see isScenePaintPending).
    paintedSceneId: null,
    trackedArtLoads: new Set(),
    dialogueArtGate: null,
    timerArtPreload: null,
    // the world cursor (see setRoomCursor)
    roomCursor: null, roomCursorOkDone: false, roomCursorGate: () => true, lastSyncArmed: false,
    cursorArt: new BoundedAssetCache({ byteBudget: 2 * 1024 * 1024, maxEntries: 32, autoReleaseDrawable: false }),
    hudArt: null,
    spaceStripArt: null, spaceFrm: 0, roomFrameSerial: 0,
    spaceDrawnFrame: -1, spaceStepOwed: false, spaceReturnFrame: -1,
    situ: createRoP2SituState(),
    situFeed: { block: undefined, effects: null, seen: 0, idle: false },
    fgiState: null,
    preRenderDispatch: null,
    paintedCameraSig: null, paintedObjectSig: null, paintedEffectSig: null, paintedMapEffectSig: null,
    menuOpenGate: null,
    dialogueBox: initialDialogueBox(),
    faceView: { draws: [], cells: new Map(), enters: new Map(), owner: null },
    dialogueCloseUpArt: new BoundedAssetCache({ byteBudget: Math.floor(PACK_MEMORY_BUDGETS[2] / 4), maxEntries: 64, autoReleaseDrawable: false }),
    dialogueCloseUpLoads: new Map(),
    dialogueFaceArt,
    dialogueFaceLoads: new Map(),
    titleArt: null, titleAudit: null,
    titleCtl: {
      tick: 0, // MainFrame counter (MainFrame_Process @0x5bfb0)
      state: changeRoP2TitleMot({}, ROP2_TITLE_MOTIONS.intro),
      audio: initialAudioState(),
      shown: false, // +0x58 latch: title-enter fired once per show
      loadWhat: null, // 5 once the exit handoff fires (LoadFrame_setLoadWhat)
      intents: [], // unconsumed audio intents for the host audio executor
    },
    activeMini: null,
    endingById: content ? new Map((content.endings || []).map(/** @type {(row: any) => any} */ ((row) => [row.id, row]))) : null,
    routePicks: [], lastScriptDialogue: null, pumpSkip: false, pumpMetrics: null,
    makeTempCanvas: createMosaicTempFactory(renderer),
  };
  Object.defineProperties(S, {
    roomCursorLastDir: { enumerable: true, get: () => roomCursorLastDir, set: (v) => { roomCursorLastDir = v; } },
    roomCursorHalfToggle: { enumerable: true, get: () => roomCursorHalfToggle, set: (v) => { roomCursorHalfToggle = v; } },
  });
  // Event effect-layer record access (EventMgr_loadEvtSpr 0x3e7b4): parsed
  // s/SPR_EVT_%02d definitions (memoized) + the manifest record-name set back
  // the VM's resolver, so loads fail closed exactly when art is missing.
  S.evtSprResolver = createEvtSprResolver({
    containerNames: new Set(manifest.recordByName.keys()),
    parseDefinition: (name) => parseEvtDefinitionImpl(S, name),
  });
  // The op56 focus-line overlay over the fixed CCTR pair (EventMgr_loadFocusLine
  // @0x3bde8): the memoized definition parser is generic over definitionBytes.
  S.focusLineResolver = createFocusLineResolver({
    containerNames: new Set(manifest.recordByName.keys()),
    parseDefinition: (name) => parseEvtDefinitionImpl(S, name),
  });
  return S;
}

/** @type {Record<string, (host: RoP2BootHostState, ...args: any[]) => any>} */
const BOOT_HOST_IMPLS = {
  advanceObserved: advanceObservedImpl,
  advanceRoomCursor: advanceRoomCursorImpl,
  advanceRoomTick: advanceRoomTickImpl,
  autoPlayMinigame: autoPlayMinigameImpl,
  bankView: bankViewImpl,
  buildRenderDispatchSnapshot: buildRenderDispatchSnapshotImpl,
  cameraMoveSig: cameraMoveSigImpl,
  canvas: canvasImpl,
  capturePaintScope: capturePaintScopeImpl,
  capturePreRenderDispatch: capturePreRenderDispatchImpl,
  childrenOf: childrenOfImpl,
  clear: clearImpl,
  clearDialogueDscLatch: clearDialogueDscLatchImpl,
  clearPreRenderDispatch: clearPreRenderDispatchImpl,
  completeDialogueReveal: completeDialogueRevealImpl,
  cursorBank: cursorBankImpl,
  cursorDrawnCell: cursorDrawnCellImpl,
  cursorHandoffRescan: cursorHandoffRescanImpl,
  cursorMaxFrame: cursorMaxFrameImpl,
  dialogueArtCached: dialogueArtCachedImpl,
  dialogueBoxForPaint: dialogueBoxForPaintImpl,
  dialogueInputBlocked: dialogueInputBlockedImpl,
  dialogueRevealState: dialogueRevealStateImpl,
  dialogueShowRect: dialogueShowRectImpl,
  dialogueSpeakerName: dialogueSpeakerNameImpl,
  dispose: disposeImpl,
  drainOpening: drainOpeningImpl,
  drainTitleAudio: drainTitleAudioImpl,
  driveToMinigame: driveToMinigameImpl,
  effectMoveSig: effectMoveSigImpl,
  endingLine: endingLineImpl,
  ensureDialogueArt: ensureDialogueArtImpl,
  ensureDialogueCloseUpArt: ensureDialogueCloseUpArtImpl,
  ensureDialogueFaceArt: ensureDialogueFaceArtImpl,
  ensureHudArt: ensureHudArtImpl,
  ensureSpaceStripArt: ensureSpaceStripArtImpl,
  ensureTitleArt: ensureTitleArtImpl,
  enterScene: enterSceneImpl,
  fgiLive: fgiLiveImpl,
  fgiOptionOn: fgiOptionOnImpl,
  fgiShowRect: fgiShowRectImpl,
  fireTitleAudio: fireTitleAudioImpl,
  frameArtPending: frameArtPendingImpl,
  hasPaintedScene: hasPaintedSceneImpl,
  investigate: investigateImpl,
  isScenePaintPending: isScenePaintPendingImpl,
  keyRetainedSelectBox: keyRetainedSelectBoxImpl,
  liveCameraBlock: liveCameraBlockImpl,
  liveTextOwner: liveTextOwnerImpl,
  loadRecordImage: loadRecordImageImpl,
  mainFrameWord: mainFrameWordImpl,
  makeHeldSession: makeHeldSessionImpl,
  mapDrawEffectSig: mapDrawEffectSigImpl,
  noteDialogueArt: noteDialogueArtImpl,
  noteEventReturnFrame: noteEventReturnFrameImpl,
  noteGameFrameSetElement: noteGameFrameSetElementImpl,
  noteSpaceFlash: noteSpaceFlashImpl,
  notebookModel: notebookModelImpl,
  objectMoveSig: objectMoveSigImpl,
  observationBox: observationBoxImpl,
  openTextBoxFor: openTextBoxForImpl,
  paintActorBadge: paintActorBadgeImpl,
  paintDialogue: paintDialogueImpl,
  paintDialogueCloseUp: paintDialogueCloseUpImpl,
  paintDialogueFace: paintDialogueFaceImpl,
  paintDialogueNameBox: paintDialogueNameBoxImpl,
  paintDrawUI: paintDrawUIImpl,
  paintFirstRoom: paintFirstRoomImpl,
  paintGameSituation: paintGameSituationImpl,
  paintPTone: paintPToneImpl,
  paintRoomPlans: paintRoomPlansImpl,
  paintRoundedBacking: paintRoundedBackingImpl,
  paintScopeIsCurrent: paintScopeIsCurrentImpl,
  paintSoftkeyBand: paintSoftkeyBandImpl,
  paintTextFrameChrome: paintTextFrameChromeImpl,
  paintTextMarker: paintTextMarkerImpl,
  paintTitle: paintTitleImpl,
  parseEvtDefinition: parseEvtDefinitionImpl,
  planRoomCursor: planRoomCursorImpl,
  preloadTimerArt: preloadTimerArtImpl,
  primeFrameArt: primeFrameArtImpl,
  primeLoadedScene: primeLoadedSceneImpl,
  pumpRoute: pumpRouteImpl,
  recordDims: recordDimsImpl,
  releaseTitleToMenu: releaseTitleToMenuImpl,
  renderMiniGameFrame: renderMiniGameFrameImpl,
  renderRoom: renderRoomImpl,
  renderRoomInner: renderRoomInnerImpl,
  resetDialogueBox: resetDialogueBoxImpl,
  resolveMinigame: resolveMinigameImpl,
  roomCullWindow: roomCullWindowImpl,
  roomCursorLive: roomCursorLiveImpl,
  roomCursorOkBusy: roomCursorOkBusyImpl,
  roomCursorPosition: roomCursorPositionImpl,
  roomCursorShown: roomCursorShownImpl,
  roomCursorVisual: roomCursorVisualImpl,
  roomFgiState: roomFgiStateImpl,
  roomObjectShown: roomObjectShownImpl,
  roomOrigin: roomOriginImpl,
  routeAdvanceClock: routeAdvanceClockImpl,
  routeCharMenu: routeCharMenuImpl,
  routeCharRoster: routeCharRosterImpl,
  routeCheckpointLoad: routeCheckpointLoadImpl,
  routeCheckpointSave: routeCheckpointSaveImpl,
  routeDisasm: routeDisasmImpl,
  routeDispatch: routeDispatchImpl,
  routeDoor: routeDoorImpl,
  routeEdge: routeEdgeImpl,
  routeEnter: routeEnterImpl,
  routeFinish: routeFinishImpl,
  routeGameMenuCharRoster: routeGameMenuCharRosterImpl,
  routeMix: routeMixImpl,
  routePlanRun: routePlanRunImpl,
  routeUse: routeUseImpl,
  runToIdle: runToIdleImpl,
  selectCommitKey: selectCommitKeyImpl,
  setMenuOpenGate: setMenuOpenGateImpl,
  setRoomCamera: setRoomCameraImpl,
  setRoomCursor: setRoomCursorImpl,
  setRoomCursorGate: setRoomCursorGateImpl,
  setRoomCursorItem: setRoomCursorItemImpl,
  setRoomCursorType: setRoomCursorTypeImpl,
  setRoutePicks: setRoutePicksImpl,
  settleSpaceFlash: settleSpaceFlashImpl,
  situMapBit: situMapBitImpl,
  situState: situStateImpl,
  skipDrainOpening: skipDrainOpeningImpl,
  softkeyBand: softkeyBandImpl,
  spaceFlashFrames: spaceFlashFramesImpl,
  stepDialogueDsc: stepDialogueDscImpl,
  stepDialogueFaces: stepDialogueFacesImpl,
  stepFgiFrame: stepFgiFrameImpl,
  stepMinigame: stepMinigameImpl,
  stepSpaceFlash: stepSpaceFlashImpl,
  syncCursorType: syncCursorTypeImpl,
  syncDialogueBox: syncDialogueBoxImpl,
  syncSceneFromVm: syncSceneFromVmImpl,
  takeRoomCursorOkDone: takeRoomCursorOkDoneImpl,
  textBoxInitMainFrame: textBoxInitMainFrameImpl,
  textMainFrame: textMainFrameImpl,
  textWordMode: textWordModeImpl,
  tickDialogueReveal: tickDialogueRevealImpl,
  tickGameFrameSitu: tickGameFrameSituImpl,
  titleLastAudit: titleLastAuditImpl,
  titleStatus: titleStatusImpl,
  titleTap: titleTapImpl,
  toggleRoomCursorType: toggleRoomCursorTypeImpl,
  trackedImage: trackedImageImpl,
  turnDialoguePage: turnDialoguePageImpl,
};

/** Bind every extracted impl onto the host state as its no-S public/internal
 *  form (`S.<fn>(...args)`), so impl bodies call each other by bare name
 *  through one destructure at entry.
 *  @param {RoP2BootHostState} S */
function bindBootHost(S) {
  for (const [name, impl] of Object.entries(BOOT_HOST_IMPLS)) {
    S[name] = /** @type {(...args: any[]) => any} */ ((...args) => impl(S, ...args));
  }
}

/** The public boot API object (the createRoP2Boot return surface).
 *  @param {RoP2BootHostState} S @returns {any} */
function buildBootApi(S) {
  const {
    session, content, scenario, sprites, fontAudit, manifest, imageDimensions, firstScene, room,
    glyphFont, fontRenderable,
    paintTitle, titleTap, titleStatus, titleLastAudit, drainTitleAudio, paintFirstRoom, renderRoom,
    capturePreRenderDispatch, clearPreRenderDispatch, primeLoadedScene, hasPaintedScene,
    frameArtPending, primeFrameArt, advanceRoomTick, setRoomCamera, setRoomCursor, setRoomCursorType,
    toggleRoomCursorType, setRoomCursorItem, roomCursorShown, roomCursorVisual, setRoomCursorGate,
    setMenuOpenGate, roomCursorOkBusy, takeRoomCursorOkDone, cursorHandoffRescan, roomFgiState,
    noteSpaceFlash, settleSpaceFlash, stepSpaceFlash, noteEventReturnFrame, tickGameFrameSitu,
    noteGameFrameSetElement, situState, spaceFlashFrames, paintSoftkeyBand, ensureDialogueArt,
    dialogueArtCached, noteDialogueArt, dialogueInputBlocked, preloadTimerArt, paintDialogue,
    paintPTone, tickDialogueReveal, turnDialoguePage, keyRetainedSelectBox, dialogueRevealState,
    resetDialogueBox, enterScene, drainOpening, skipDrainOpening, investigate, bankView, pumpRoute,
    routeEnter, routeDispatch, routeDoor, routeEdge, routeMix, routeDisasm, routeUse, routeCharMenu,
    routeCharRoster, routeGameMenuCharRoster, routePlanRun, routeCheckpointSave, routeCheckpointLoad,
    setRoutePicks, syncSceneFromVm, endingLine, runToIdle, driveToMinigame, stepMinigame,
    autoPlayMinigame, renderMiniGameFrame, resolveMinigame, notebookModel, dispose,
  } = S;
  function isScenePaintPending() { return S.isScenePaintPending(); }
  function completeDialogueReveal() { return S.completeDialogueReveal(); }
  return {
    ready: true,
    mapId: room.id,
    sceneId: firstScene.sceneId,
    roomName: room.name,
    pack2: { scenario, sprites, font: fontAudit, manifest, imageDimensions },
    objectImageName,
    fontRenderable,
    textFont: (fontRenderable && glyphFont) ? { font: glyphFont, layout: layoutRoP2Text, drawPage: drawRoP2Page } : null,
    paintTitle,
    titleTap,
    titleStatus,
    titleLastAudit,
    drainTitleAudio,
    paintFirstRoom,
    renderRoom,
    capturePreRenderDispatch,
    clearPreRenderDispatch,
    primeLoadedScene,
    isScenePaintPending,
    hasPaintedScene,
    frameArtPending,
    primeFrameArt,
    advanceRoomTick,
    setRoomCamera,
    setRoomCursor,
    setRoomCursorType,
    toggleRoomCursorType,
    setRoomCursorItem,
    roomCursorShown,
    roomCursorVisual,
    setRoomCursorGate,
    setMenuOpenGate,
    roomCursorOkBusy,
    takeRoomCursorOkDone,
    cursorHandoffRescan,
    roomFgiState,
    noteSpaceFlash,
    settleSpaceFlash,
    stepSpaceFlash,
    noteEventReturnFrame,
    tickGameFrameSitu,
    noteGameFrameSetElement,
    situState,
    spaceFlashFrames,
    paintSoftkeyBand,
    ensureDialogueArt,
    dialogueArtCached,
    noteDialogueArt,
    dialogueInputBlocked,
    preloadTimerArt,
    paintDialogue,
    paintPTone,
    tickDialogueReveal,
    completeDialogueReveal,
    turnDialoguePage,
    keyRetainedSelectBox,
    dialogueRevealState,
    resetDialogueBox,
    enterScene,
    session,
    drainOpening,
    skipDrainOpening,
    investigate,
    bankView,
    pumpRoute,
    routeEnter,
    routeDispatch,
    routeDoor,
    routeEdge,
    routeMix,
    routeDisasm,
    routeUse,
    routeCharMenu,
    routeCharRoster,
    routeGameMenuCharRoster,
    routePlanRun,
    routeCheckpointSave,
    routeCheckpointLoad,
    setRoutePicks,
    syncSceneFromVm,
    endingLine,
    runToIdle,
    driveToMinigame,
    stepMinigame,
    autoPlayMinigame,
    renderMiniGameFrame,
    resolveMinigame,
    notebookModel,
    content,
    KEY,
    dispose,
  };
}

/**
 * Build the game-2 controller. `renderer` = shared Renderer; `fetchJson(path)`
 * reads against the game-2 dataBase; `href` = location.href; `setStatus` writes
 * the visible status line. Returns the API used by the host loop in app.js.
 * @param {{ renderer: any, fetchJson: (path: string) => Promise<any>, href: string, setStatus?: (msg: string) => void, onTimerAlarm?: any, policy?: any }} opts
 * @returns {Promise<any>}
 */
export async function createRoP2Boot({ renderer, fetchJson, href, setStatus = () => {}, onTimerAlarm = null, policy = null }) {
  const { manifestJson, mapsJson, spritesJson, fontJson, contentJson, glyphsJson } = await fetchAll(fetchJson);
  const manifest = loadManifest(manifestJson, { base: siteBaseFromUrl(href) });
  const scenario = loadRoP2Scenario(mapsJson);
  const sprites = loadRoP2Sprites(spritesJson);
  const fontAudit = decodeRoP2Font(fontJson);
  const content = contentJson ? loadRoP2Content(contentJson) : null;

  // RoP2 HNF glyph font (real RoP2 bitmaps; ASCII/codepoint/composition
  // byte-identical to RoP1, only HFK component content differs).
  let glyphFont = null;
  let fontRenderable = false;
  if (glyphsJson && Array.isArray(glyphsJson.koreanBytes) && glyphsJson.koreanBytes.length === 2350 * 22) {
    glyphFont = createBitmapFont(glyphsJson);
    fontRenderable = true;
  }

  // Sprite definition payloads (serve-ready: staged sprites.json carries
  // full `payloadHex`).
  const definitionBytes = new Map();
  for (const s of spritesJson.sprites || []) {
    if (s.kind === 'definition' && typeof s.payloadHex === 'string') {
      definitionBytes.set(s.name, hexToBytes(s.payloadHex));
    }
  }

  const imageDimensions = new Map();
  for (const record of manifestJson.records) {
    const name = record.name;
    if (!name || !name.startsWith('mt/IMG_M_')) continue;
    const id = Number(name.slice('mt/IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = manifest.imageById.get((record.imageIds || [])[0]);
    if (first) imageDimensions.set(id, { w: first.width, h: first.height });
  }

  const firstScene = scenario.byScene.get(scenario.firstSceneId);
  if (!firstScene) throw new Error('rop2 boot: first scene (SCR_M_00) missing');
  const room = scenario.byRoom.get(firstScene.roomId);
  const bgRecord = backgroundName(rop2SceneBackdropId(firstScene) ?? (/** @type {any} */ (room)).imageId);

  const vmMaps = [];
  for (const scene of scenario.byScene.values()) {
    vmMaps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }

  // The mutable host state + bound impls (see createBootState/bindBootHost).
  const S = createBootState({ renderer, setStatus, onTimerAlarm, policy, manifest, scenario, sprites, fontAudit, content, glyphFont, fontRenderable, definitionBytes, imageDimensions, firstScene, room, bgRecord });
  bindBootHost(S);
  const session = new RoP2GameSession({
    maps: vmMaps, sprites: [], imageDimensions, gamePack: ROP2_PACK, clearCount: 0,
    evtSprResolver: S.evtSprResolver, focusLineResolver: S.focusLineResolver,
    // EventMgr_loadSkyImg @0x3e2f4-0x3e318: u8(sky-0 height) - u8(LIVE lcd H).
    skyHoldByte: () => rop2SkyHoldByte(S.recordDims('i/IMG_SKY_0')?.h ?? 0, renderer.ctx?.canvas?.height ?? LOGICAL_HEIGHT, { policy }),
    onTimerAlarm: onTimerAlarm ?? null, policy,
  });
  S.session = session;
  S.liveSession = session;
  S.currentCamFx = session.camFx ?? null;
  S.currentLoaderGen = session.loaderGeneration ?? null;
  (/** @type {any} */ (session)).onSetItemCursor = /** @type {(item: any, char: any) => any} */ ((item, char) => { setRoomCursorItemImpl(S, item, char); });
  (/** @type {any} */ (session)).onSelectCommitKey = /** @type {(via: any) => any} */ ((via) => { selectCommitKeyImpl(S, via); });
  void S.preloadTimerArt();
  return buildBootApi(S);
}
