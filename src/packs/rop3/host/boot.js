/** GAME-PACK 3 (RoP3) in-game controller: boot the served pack, PAINT rooms
 * from RoP3's own data (the WAVE-1 bar `rop3-boot-first-room` set), and drive
 * the pack VM (`RoP3GameSession`, src/game/rop3/vm-rop3.js) through the loader
 * frame, the opening drain and the two BLOCKING terminal waits.
 *
 * Backward compatible by contract: the WAVE-1 renderer-only API
 * (`paintTitle` / `paintFirstRoom` / `renderRoom` / `paintRawText` /
 * `enterScene` / `pack3`) is preserved byte-for-byte in behaviour; the VM,
 * the wait model and the pump are ADDITIONS. Sprite art stays the sprite
 * job's (`src/render/rop3/sprite.js`, `src/game/rop3/cursor3.js` is the world
 * input owner): this module never fabricates their pixels or their taps.
 *
 * The RoP3 wait model (vm-runtime step 14/15 + opcodes.md):
 *  - op18 (gameover) parks the interpreter in `RoP3GameSession.wait='gameover'`
 *    (EventMgr_loadGameOver @0x43914). The native `EventMgr_tickMovie @0x49d48`
 *    slot 18 keeps returning BUSY while `_eventManager[0x503] != 0xFF`; only
 *    `EventMgr_freeGameOver @0x43548` writes 0xFF.
 *  - op30 (staff roll / credits) is the twin: slot 30 spins while
 *    `_eventManager[0x5c9] != 0`; `EventMgr_freeStaff @0x46120` writes 0.
 *  Both are modelled as real waits (`createRoP3TerminalWait`) that release ONLY
 *  on those native writes — never fire-and-forget.
 */
import { describeRoP3OptMain, describeRoP3OptSub } from '../render/optmenu.js';
import { loadManifest, siteBaseFromUrl } from '../../../resources/assets.js';
import { loadRoP3Scenario, roomPlacements } from '../core/scenario.js';
import { validateRoP3BootContent } from '../resources/catalogs.js';
import { createBitmapFont } from '../../../render/font.js';
import {
  layoutRoP3Text, layoutRoP3HfText, drawRoP3Page, rope3DialoguePage,
  rop3WrapWidthForDialogue, rop3DialogueLinesPerPage,
  rop3DialogueBoxArms,
  LINE_HEIGHT as ROP3_LINE_HEIGHT, ROP3_TEXTBOX_MARKER,
} from '../render/text.js';
// [rop3-parity-dialogue] the native EventMgr textbox machine (Unicorn-proven).
import {
  rop3OpenTextBox, rop3TextBoxTick, rop3TextBoxKey, rop3TextBoxDrawPlan, rop3TextBoxWidth,
  rop3TextBoxPages, rop3DrawGlyph, rop3SpanPanic, rop3DrawWalk, rop3DrawOutlineGlyphs,
} from '../render/textbox.js';
import { rop3Css565 } from '../render/prim565.js';
import { describeRoP3AcquireDraw, describeRoP3TextPopupDraw } from '../render/acquire.js';
// [rop3-parity-faces] op49/50 faces + the name box (Unicorn-proven machine)
import {
  rop3FaceDraw, rop3FaceTalkerMotion, rop3FacePause, rop3FaceNameBoxArgs, rop3NameBoxPlan,
  rop3FaceResourceNames, rop3FaceBrightness, rop3FaceOobWord,
  createRoP3EvtClock, rop3EvtClockStep, rop3EvtClockInitTextBox,
} from '../render/faces.js';
import { changeHsb565 } from '../render/hsb565.js';
import { rop3BattleFace, rop3BattleSelectDraw, ROP3_BATTLE_IMG } from '../render/battle.js';
import { paintRoP3Minigame } from '../render/minigame.js';
import { ROP3_TALK_SPEED } from '../render/textbox.js';

import { rop3RoomViewRect, planRoomSprites3, spriteResourceNames3, rop3MapImageSource, rop3MapImageDims, rop3SpriteEffPart } from '../render/room.js';
import { spriteCollisionRectRoP3 } from '../core/cursor.js';
import { applyAnchor } from '../../../render/anchors.js'; // [p3-G2] mode-4 popup frame anchor (@0x784ec first pass)
import { paintMaskShape } from '../../../platform/primitives/raster565.js';
// [p3-G1] the RoP3 camera/screen-effect overlay painters (fx-visuals-never-painted)
import {
  rop3EffSpriteLayer, rop3SeeTimeDraws, ROP3_SEETIME_IMAGE,
} from '../render/effects.js';
import { LOGICAL_WIDTH, LOGICAL_HEIGHT } from '../../../resources/maps.js';
import { RoP3GameSession } from '../core/vm.js';
import { roP3AnalogKeyFromRng } from '../core/state.js';
import * as W3 from '../core/world.js'; // [rop3-parity-room] native camera/cursor/drawMap
import * as EVF from '../core/event-effects.js'; // [rop3-parity-room] EventMgr tone / mosaic
import * as EVT3 from '../core/event-layers.js'; // EventMgr resource layers (focus line / gradation / event particles)
import {
  dmFillRectRGB, dmFillRectAlphaRGB, dmFillRectBlendingRGB3, dmFillRectBlendingAlphaRGB3, dmProdLcdMosaic,
  paintOneWidePart, paintWidePartOp, paintRoomBackground,
} from '../render/prim565.js';
import { signedPctToAlpha255 } from '../../../platform/primitives/alpha-domains.js';
import { ROP3_PACK } from '../../../game/registry.js';
import {
  describeRoP3TitleDraw, paintRoP3TitlePlan, initialRoP3TitleState,
  stepRoP3Title, titleGoNext, titleKeyPress, titleDrawPhase,
} from '../render/title.js';
import { parseSpriteRecord3, getMaxFrame3, drawSpriteCell3 } from '../render/sprite.js';
import { containerImages3 } from '../render/room.js';
import { describeRoP3StartMenuNative, describeRoP3QuitMenuNative, rop3StartMenuInputOpen } from '../render/startmenu.js';
import { describeRoP3StartConfirmNative } from '../render/startconfirm.js';
import { createPaperMachine, describeRoP3GameMenuFrame, describeRoP3SysLeaf, describeRoP3QuickSaveBand, describeRoP3HelpLeaf, describeRoP3QuitLeaf, describeRoP3ScrollBar, describeRoP3TitleLeafFrame } from '../render/menu.js';
import { describeRoP3QuickMenu } from '../render/quickmenu.js';
import { rop3NotebookOps, paintRoP3NotebookOps } from '../render/notebook.js';
import { dmBoxBlurLCD, rop3OffscreenProcess, ROP3_LEAF565 } from '../render/prim565.js';
import { rop3CloseUpOrigin, describeRoP3CloseUpImage, rop3CloseUpLive, ROP3_CLOSEUP_BLUR_ARG } from '../render/event-closeup.js';
import {
  createRoP3MainMenuAnim, rop3MainMenuSetSelMot, describeRoP3MainMenuNative, paintRoP3MainMenuNative, rop3HfLineCount,
} from '../render/mainmenu.js';
import { advanceRoP3Audio, initialRoP3AudioState } from '../core/audio-policy.js';
import { BoundedAssetCache, PACK_MEMORY_BUDGETS, releaseDrawable } from '../../../platform/adapters/resource-scope.js';
import { applyRoP3Patch } from '../core/patches/policy.js';

/** Native `EventMgr_tickMovie @0x49d48` slot model for the two blocking
 *  terminal waits the shell surfaces own. The slot number is the yielding
 *  opcode (`_eventManager[8]`), the byte is the busy field and the value is
 *  the native free-handler's write. */
export const ROP3_TERMINAL_WAITS = Object.freeze({
  gameover: Object.freeze({
    kind: 'gameover',
    slot: 18, // ROP3_WAIT_KINDS.gameover
    busyField: 0x503,
    releasedValue: 0xff,
    armedValue: 0x00, // loadGameOver @0x43914 zeroes the byte -> 0 != 0xFF = busy
    busyHal: 'EventMgr_tickMovie @0x49d48 slot 18: busy while _eventManager[0x503] != 0xFF',
    releaseHal: 'EventMgr_freeGameOver @0x43548 writes 0xFF',
  }),
  credits: Object.freeze({
    kind: 'credits',
    slot: 30, // ROP3_WAIT_KINDS.staffRoll
    busyField: 0x5c9,
    releasedValue: 0x00,
    armedValue: 0x01, // loadStaff arms a NON-zero active flag -> busy until freeStaff writes 0
    busyHal: 'EventMgr_tickMovie @0x49d48 slot 30: busy while _eventManager[0x5c9] != 0',
    releaseHal: 'EventMgr_freeStaff @0x46120 writes 0',
  }),
});

/** Fail-loud spec lookup (unknown kind never silently yields a wait). */
export function rop3TerminalWaitSpec(kind) {
  const spec = ROP3_TERMINAL_WAITS[kind];
  if (!spec) throw new Error(`rop3 terminal wait: unknown kind "${kind}" (gameover|credits)`);
  return spec;
}

/**
 * One dialogue page plus whether more remain, resolved through the committed
 * render-layer paging API (src/render/rop3/text.js owns tokenizing/wrap/split;
 * this never re-implements line breaking). Width comes from the native
 * four-arm ladder for the dialogue's own mode/opcode (never one collapsed
 * number); the page budget comes from the per-op resolver (default 3). The
 * VM publishes ONE dialogue wait per string and knows nothing of pages; the
 * host owns the page turn and calls `session.advanceDialogue()` only at the
 * last page, so a tap can never lose the tail of a multi-page string.
 */
export function rop3DialoguePageView(rawText, pageIndex = 0, { mode = 0, opcode = null, textAuto = false, battleFace = false, linesPerPage = null, width = null } = {}) {
  if (typeof rawText !== 'string' || rawText.length === 0) return null;
  const budget = linesPerPage ?? rop3DialogueLinesPerPage(opcode);
  const w = width ?? rop3WrapWidthForDialogue({ mode, opcode, textAuto, battleFace });
  const layout = layoutRoP3Text(rawText, { width: w, maxLines: budget });
  return rope3DialoguePage(layout, pageIndex);
}

/** What one OK tap does over a live dialogue page: turn the page while one
 *  remains, else close the box (native closes only at the whole string).
 *  The host tap path and the tests share this so a tap can never skip to the
 *  end or close early. */
export function rop3DialogueAdvance(view) {
  return view && view.hasMore ? 'page' : 'close';
}

/** True while the native tickMovie slot would report BUSY (vm-runtime step 15).
 *  An absent byte reads as the native zero-initialised value: gameover starts
 *  busy (0 != 0xFF), credits starts idle (0 === 0) until loadStaff arms it. */
export function rop3TickMovieBusy(kind, em = {}) {
  const spec = rop3TerminalWaitSpec(kind);
  const value = em[spec.busyField];
  return (value === undefined ? 0 : value) !== spec.releasedValue;
}

/** One blocking terminal wait: `arm()` (native loadGameOver/loadStaff),
 *  `busy()` (the tickMovie spin test) and `release()` (the native free
 *  handler). `release()` returns true ONLY when the wait was actually busy —
 *  a second free is inert, exactly like the native byte write. */
export function createRoP3TerminalWait(kind, { em } = {}) {
  const spec = rop3TerminalWaitSpec(kind);
  const bytes = { ...(em ?? {}) };
  if (bytes[spec.busyField] === undefined) bytes[spec.busyField] = 0;
  const busy = () => (bytes[spec.busyField] === undefined ? 0 : bytes[spec.busyField]) !== spec.releasedValue;
  return Object.freeze({
    kind,
    spec,
    busy,
    /** Native loadGameOver/loadStaff: writes the ACTIVE (busy) value. */
    arm() { bytes[spec.busyField] = spec.armedValue; return true; },
    release() {
      if (!busy()) return false;
      bytes[spec.busyField] = spec.releasedValue;
      return true;
    },
    status() {
      return {
        kind, slot: spec.slot, busy: busy(),
        byte: bytes[spec.busyField], releaseHal: spec.releaseHal,
      };
    },
  });
}

/** KeywordMenu entry map (the list surface src/ui/rop3/keyword.js owns):
 *  StartMenu row2 -> CollMain_OnMsgOpen @0x8e05c; CollMain_select @0x8cc68
 *  row1 (@0x8cc7c -> @0x8cca8) -> KeywordMenu_OnMsgOpen(1) @0x6c94c;
 *  GameMenu_select @0x55c68 tab1 (@0x55c9c -> b 0x6c94c @0x55ccc) opens it
 *  in-game. Row order 0 Char / 1 Keyword / 2 Ending / 3 Mission is PROVEN
 *  (titles Text(5, 0xd+row) @0x8d70c; corroborates ROP3_COLLMAIN_ROUTES —
 *  its "UNPROVEN" caveat is dropped here). PC+8 on all three jump tables
 *  (the +4 slot is the DEFAULT). */
export const ROP3_KEYWORD_ENTRY = Object.freeze({
  collMainRow: 1,
  gameMenuTab: 1,
  native: 'KeywordMenu_OnMsgOpen(1) @0x6c94c',
  rows: Object.freeze(['CharMenu', 'KeywordMenu', 'EndingMenu', 'MissionMenu']),
});

/** The host-effect classifier the VM pump consumes: every RoP3 VM effect that
 *  owns a host surface is mapped HERE, once, so the app pump never guesses.
 *  Audio is restricted to the three proven opcodes (91 BGM / 92 SFX / 28
 *  release) — the audio adapter THROWS on any other opcode; the op95 QuickSave
 *  prompt and its profileSave tail are the only QuickSave-modal triggers
 *  (QuickSave_OnMsgOpen(1) @0x4aebc); popup/acquire map to the SM_PlayEff(0,0)
 *  cues. Effects with no host surface return null. */
export function classifyRoP3Effect(effect) {
  if (!effect || typeof effect.type !== 'string') return null;
  const byte = (v) => ((Number.isInteger(v) ? v : 0) + 256) & 0xff;
  switch (effect.type) {
    case 'bgm': // op91 EventMgr_setPlayBg(s8)
      return { host: 'audio', event: { type: 'opcode', opcode: 91, operand: byte(effect.bgm) } };
    case 'sound': // op92 SM_PlayEff(s8, 0)
      return { host: 'audio', event: { type: 'opcode', opcode: 92, operand: byte(effect.a) } };
    case 'bgmStop': // op28 SM_ReleaseBgSnd (zero operands)
      return { host: 'audio', event: { type: 'opcode', opcode: 28 } };
    case 'popup': // host surface only (mounts the VM popup); the SFX 0 cue rides
      return null; // the `sound` effect _openRoP3Popup emits ONCE (D-1 fix)
    case 'acquire': // item-acquisition host surface; the native op 37
      return null; // SM_PlayEff(0,0) @0x45a94 is the same single `sound` effect
    case 'quicksavePrompt': // op95 QuickSave_OnMsgOpen(1): mount the save modal
      return { host: 'quicksave', effect };
    case 'profileSave': // op95 unlocked-ending tail: persist kg_h
      return { host: 'profile', effect };
    case 'blur':      // [P3-C06] ops 64/76: the VM owns [em+0x5f8] (offscreenMode /
    case 'grayScale': // offscreenLoad); renderRoom blits the snapshot — no host drain
      return null;
    case 'evtEffSeeTime':  // [P3-C07] ops 29/35: the VM walks the clock and records
    case 'evtEffWrapTime': // seeTimeFrame; renderRoom paints it — no host drain
      return null;
    case 'evtPopTimer': // [S03-06] op74: the VM owns the focus-line state
      return null;      // (evtLayers.focus); paintEventTop paints it — no host drain
    case 'gradationLoad': // [S03-03] op75: the VM owns the gradation animation
    case 'gradationFree': // (evtLayers.gradation); renderRoom paints it — no host drain
      return null;
    case 'parEffLoad': // [S03-02] op78: the VM owns the event particle set
    case 'parEffFree': // (evtLayers.par); renderRoom paints it — no host drain
      return null;
    case 'effectImage': // [P3-C05] ops 14..17: the VM owns the two EventMgr slots
      return null;      // (snapshot evtSpr/evtSprFrame); renderRoom paints them — no host drain
    default:
      return null;
  }
}

async function fetchContent(fetchJson) {
  try {
    return validateRoP3BootContent(await fetchJson('content.json'));
  } catch (cause) {
    // Propagate to the shell's reload control before mounting any save writers.
    const error = new Error('검은방 3 필수 자료(content.json)를 불러오지 못했습니다.', { cause });
    error.name = 'RoP3ContentError';
    throw error;
  }
}

/** Fetch the pack's boot JSON set through the caller's base-bound fetcher. */
async function fetchAll(fetchJson) {
  const [manifestJson, mapsJson, fontJson, glyphsJson, spritesJson, contentJson, particlesJson] = await Promise.all([
    fetchJson('manifest.json'),
    fetchJson('maps.json'),
    fetchJson('font.json').catch(() => null),
    fetchJson('font-glyphs.json').catch(() => null),
    fetchJson('sprites.json').catch(() => null),
    fetchContent(fetchJson),
    fetchJson('particles.json').catch(() => null), // [rop3-parity-room] p/P_CUR
  ]);
  return { manifestJson, mapsJson, fontJson, glyphsJson, spritesJson, contentJson, particlesJson };
}

/**
 * Build the game-3 controller. `renderer` = shared Renderer; `fetchJson(path)`
 * reads against the game-3 dataBase; `href` = location.href; `setStatus` writes
 * the visible status line.
 */
export async function createRoP3Boot({ renderer, fetchJson, href, setStatus = () => {}, splash = false }) {
  const { manifestJson, mapsJson, glyphsJson, spritesJson, contentJson, particlesJson } = await fetchAll(fetchJson);
  const particleRecords = particlesJson?.records ?? null;
  const manifest = loadManifest(manifestJson, { base: siteBaseFromUrl(href) });
  const scenario = loadRoP3Scenario(mapsJson);

  // RoP3 HNF glyph font (real RoP3 bitmaps: 582-cell component banks, the
  // disasm-proven T10115 I|V|F composition, rows normalized at build time).
  let glyphFont = null;
  let fontRenderable = false;
  if (glyphsJson && Array.isArray(glyphsJson.koreanBytes) && glyphsJson.koreanBytes.length === 2350 * 22
    && Array.isArray(glyphsJson.asciiBytes) && glyphsJson.asciiBytes.length === 1045) {
    // HF_DrawTextAnchorH2's ASCII arm draws at lineY+1 (@0x68758); the shared
    // font's historical +2 belongs to the other packs.
    glyphFont = createBitmapFont(glyphsJson, { asciiBaselineShift: 1 });
    fontRenderable = true;
  }

  // ---- the pack VM (RoP3GameSession): scene banks keyed by sceneId ----
  // [rop3-parity-room] Map_loadMapImage @0x76f78: the size of the image the
  // room ACTUALLY loads (ids 0x11/0x21/0x26 -> the mirrored 0x10/0x20/5
  // record, ids 3/0xd/0x30 -> the doubled 2W image) — the camera bounds
  // (Map_initVar) and the renderer both read it.
  const imageDimensions = new Map();
  const mtDims = (name) => {
    const record = manifest.recordByName.get(name);
    const first = record ? manifest.imageById.get((record.imageIds ?? [])[0]) : null;
    return first ? { w: first.width, h: first.height } : null;
  };
  for (const record of manifestJson.records ?? []) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(record.name ?? '');
    if (!m) continue;
    const d = rop3MapImageDims(Number(m[1]), mtDims);
    if (d) imageDimensions.set(Number(m[1]), d);
  }
  const vmMaps = [];
  for (const scene of scenario.byScene.values()) {
    vmMaps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  // d/DI_05 section column for both the op18 and op95 mission cascades.
  const endSections = contentJson.endings.map((r) => r.section);
  const session = new RoP3GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP3_PACK,
    clearCount: 0,
    endSections,
  });
  // onStartApp @0x84eb4 -> AndroidInit_initGlobal @0x31e48 ->
  // GameData_initGlobal @0x4dae8 -> GameData_initDGameData @0x4d87c ->
  // MiniGame_Ana_CreateNumber @0x4d8b0: startup analog-key generation before Title paints.
  // Consumes (0,1), (0,2), (0,8), (0,8) on the shared UM_Rand stream and stores [1,0,2,8].
  session.game.analogKey0 = roP3AnalogKeyFromRng((lo, hi) => session.rng(lo, hi));
  // GameData_initGlobal @0x4dae8 -> GameData_initKGameData @0x4d5dc (@0x4d6f8/@0x4d708)
  // and GameFrame_initGlobal @0x51f48 (@0x51f68/@0x5201c): cold-boot _lRankTime = 0x15752618.
  session.game.rankTimeMs = 0x15752618;

  // [rop3-parity-room] the world3 callees the VM cannot see: sprite frame
  // counts (SP_getMaxFrame @0x8a930 over the staged s/SPR_C_0/1, s/SPR_SCROLL,
  // s/SPR_COVER definitions — an unstaged record reads as -1, the calloc'd
  // zero count) and the SP_drawSprite frame clamp.
  const ROP3_BUDGET = PACK_MEMORY_BUDGETS[3];
  const world3Records = new BoundedAssetCache({ maxBytes: Math.floor(ROP3_BUDGET * 0.08) });
  const world3Record = (name) => {
    if (world3Records.has(name)) return world3Records.get(name);
    const s3 = (spritesJson?.sprites || []).find((e) => e.name === name && typeof e.payloadHex === 'string');
    let rec = null;
    try { rec = s3 ? parseSpriteRecord3(Uint8Array.from(s3.payloadHex.match(/../g) ?? [], (h) => Number.parseInt(h, 16)), name) : null; } catch { rec = null; }
    world3Records.set(name, rec);
    return rec;
  };
  const maxFrameOf = (name, action, dir) => { const r = world3Record(name); return r ? getMaxFrame3(r, action, dir) : -1; };
  const clampFrame = (name, action, frame) => { const m = maxFrameOf(name, action, 0); return frame > m || frame < 0 ? 0 : frame; };
  session.world3Hooks = {
    ...(session.world3Hooks ?? {}),
    cursorMaxFrame: (bank, action, dir) => maxFrameOf(`s/SPR_C_${bank}`, action, dir),
    scrollMaxFrame: (action) => maxFrameOf('s/SPR_SCROLL', action, 0),
    scrollDrawn: (action, frame) => clampFrame('s/SPR_SCROLL', action, frame),
    coverDrawn: (action, frame) => clampFrame('s/SPR_COVER', action, frame),
    // SP_getResSImgH @0x8a918: the first Gbm cell height of the loaded cover
    // container (Map_SetEffCover* SP_loadSpResS(cam+0x28, ..., "i/MGR_COVER")).
    coverImgH: () => recordImageDims('i/MGR_COVER')?.h ?? 0,
    // GM_LoadImage sizes for Map_loadBgi / Map_loadFgi (an unstaged record
    // loads nothing: 0x0, which every blit then clips away).
    loadImage: (name) => recordImageDims(name),
    fgiMaxFrame: (action, dir) => maxFrameOf(`s/SPR_FGI_${fgiId2()}`, action, dir),
    // Cursor_loadRes @0x374c8: the "p/P_CUR" particle record (staged in
    // particles.json) and the _sprCursorPar cell counts (s/SPR_P_CUR_0/1).
    particleRes: () => (particleRecords?.['p/P_CUR'] ? Uint8Array.from(Buffer_fromHex(particleRecords['p/P_CUR'])) : null),
    particleMaxFrame: (e) => maxFrameOf(`s/SPR_P_CUR_${e}`, 0, 0),
    // [P3-C10] Objects_makeParObj @0x840c8: the po/PAR_PO_%02d config (UM_LoadRes @0x84148,
    // staged in particles.json; null unstaged -> the par has no set and never draws) and
    // SP_getMaxFrame (@0x8a930, motion 0, dir 0) of its po/SPR_PO_%02d definition.
    parObjRes: (name) => (particleRecords?.[name] ? Uint8Array.from(Buffer_fromHex(particleRecords[name])) : null),
    parMaxFrame: (definition) => maxFrameOf(definition, 0, 0),
    // [P3-C05] EventMgr_loadEvtSpr @0x4aa10 / drawEffSprite @0x43e90: SP_getMaxFrame
    // (@0x8a930, dir 0) of the staged s/SPR_EVT_* record (-1 unstaged) and whether the
    // i/MGR_EVT_* container exists (Gbm_CreateImage @0x4aad8 -> the [em+0x474] image;
    // 0 = the slot is never drawn).
    evtSprMaxFrame: (name, motion) => maxFrameOf(name, motion, 0),
    evtSprLoadable: (_name, container) => roomContainerChildren(container).length > 0,
  };
  // [rop3-parity-room] Map_drawMap's object lists (Objects_loadObject
  // @0x84334 tail): makeDefList @0x6d460 = the kind-3 sprites then the kind-2
  // doors, makeTopList @0x6d490 = the kind-1 overlays, each LinkedList_sort
  // @0x6d1f4 s16-y ascending (stable). `col` is Objects_getEvtObjCol @0x83800:
  // sprites -> base + SP_getColX/Y and SP_getColW/H of the live motion,
  // doors -> x/y/+0x16/+0x18, any other kind -> 0xffff (-1). world3's
  // Map_drawMap walks + culls them; the renderer paints what it keeps.
  function roomObjectIndex(scene) {
    const sprites = (scene.sprites ?? []).map((sp, i) => ({ i, x: sp.x, y: sp.y, sp }));
    const overlays = [];
    const seen = new Set();
    for (const group of ['default', 'bottom', 'top']) {
      for (const object of scene.objects?.[group] ?? []) {
        const key = `ov:${group}:${object.offset ?? object.x}:${object.y}:${object.resourceIndex}`;
        if (seen.has(key)) continue;
        seen.add(key);
        overlays.push({ key, x: object.x, y: object.y });
      }
    }
    return { sprites, overlays };
  }
  const ySorted = (list) => list.map((e, seq) => ({ e, seq }))
    .sort((a, b) => (W3.rop3S16(a.e.y) - W3.rop3S16(b.e.y)) || (a.seq - b.seq)).map((w) => w.e);
  function roomDrawLists() {
    const scene = currentScene;
    const idx = roomObjectIndex(scene);
    const doors = session.game.doors ?? [];
    const def = ySorted([
      ...idx.sprites.map((s) => ({ x: s.x, y: s.y, kind: 3, idx: s.i })),
      ...doors.map((d, i) => ({ x: d.x, y: d.y, kind: 2, idx: i })),
    ]);
    const top = ySorted(idx.overlays.map((o, j) => ({ x: o.x, y: o.y, kind: 1, idx: j })));
    const col = (kind, i) => {
      if (kind === 2) { const d = doors[i]; return d ? [d.x, d.y, d.w, d.h].map(W3.rop3S16) : [0, 0, 0, 0]; }
      if (kind !== 3) return [-1, -1, -1, -1];
      const s = idx.sprites[i];
      if (!s) return [0, 0, 0, 0];
      const rec = world3Record(spriteResourceNames3(s.sp.resourceId, scene.roomId).definition); // [P3-C09] Objects_getEvtObjCol @0x83800 reads the +230 record in a second-set room (descriptor id @0x848bc)
      const c = spriteCollisionRectRoP3(rec?.collision, session.spriteMotion(i));
      if (!c) return [0, 0, 0, 0];
      return [W3.rop3S16(c.x + s.x), W3.rop3S16(c.y + s.y), W3.rop3S16(c.w), W3.rop3S16(c.h)];
    };
    return { def, top, par: Array.isArray(session.game.parObjs) ? session.game.parObjs.length : 0, col };
  }
  session.world3Hooks.drawLists = roomDrawLists;
  function Buffer_fromHex(hex) {
    const out = new Uint8Array(hex.length >> 1);
    for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }
  function fgiId2() { return String(W3.rop3S8(session.world3.map[W3.MAP.FGI_ID])).padStart(2, '0'); }
  function recordImageDims(name) {
    const record = manifest.recordByName.get(name);
    const image = record ? manifest.imageById.get((record.imageIds ?? [])[0]) : null;
    return image ? { w: image.width, h: image.height } : null;
  }

  const firstScene = scenario.byScene.get(scenario.firstSceneId);
  if (!firstScene) throw new Error('rop3 boot: first scene (SCR_M_00) missing');
  let currentScene = firstScene;

  const canvas = () => renderer.ctx;

  // ---- room object paint state (sprite/overlay planner lane) ----
  // Definition wire bytes (verbatim payloads from the served sprites.json).
  const decodeHex = (hex) => {
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(hex.substr(i * 2, 2), 16);
    return out;
  };
  const definitionBytes = new Map();
  for (const s of spritesJson?.sprites || []) {
    if (s.kind === 'definition' && typeof s.payloadHex === 'string') {
      definitionBytes.set(s.name, decodeHex(s.payloadHex));
    }
  }
  // Per-placement motion state (cell/hold) persists across the 50 ms room
  // ticks; cleared on scene entry so a new map never inherits a stale cell.
  const roomMotionStates = new Map();
  let roomTick = 0; // MainFrame parity counter for the kind-1 overlay gate
  const roomChildCache = new BoundedAssetCache({ maxBytes: Math.floor(ROP3_BUDGET * 0.34) }); // image id -> loaded child surface

  function roomContainerChildren(name) {
    const record = manifest.recordByName.get(name);
    if (!record) return [];
    return (record.imageIds || []).map((id) => {
      const image = manifest.imageById.get(id);
      return image
        ? { id, src: image.src, format: image.format, width: image.width, height: image.height }
        : null;
    }).filter(Boolean);
  }
  function resetRoomMotion() {
    roomMotionStates.clear();
    roomTick = 0;
    lastAdvanceToken = null;
    lastFocusAdvanceToken = null;
    lastDialogueAdvanceToken = null;
    cachedRoomPlans = null;
    cachedRoomObjIdx = null;
  }

  /** The room image as Map_loadMapImage @0x76f78 builds it (see
   *  rop3MapImageSource): the plain record, its horizontal mirror, or the
   *  doubled image (each row then the same row reversed, 2W wide). */
  const roomImageCache = new BoundedAssetCache({
    maxBytes: Math.floor(ROP3_BUDGET * 0.25),
    sizeOf: (v) => (v?.canvas ? (v.canvas.width || 0) * (v.canvas.height || 0) * 4 : 4096),
    onEvict: (_k, v) => {
      if (v && (v.mode === 'double' || v.mode === 'mirror')) releaseDrawable(v.canvas);
    },
  });
  async function loadRoomImage(id) {
    if (roomImageCache.has(id)) return roomImageCache.get(id);
    const src = rop3MapImageSource(id);
    const base = await loadRecordImage(src.name);
    if (src.mode === 'plain') { roomImageCache.set(id, base); return base; }
    const img = base.canvas;
    const W = img.width; const H = img.height;
    const outW = src.mode === 'double' ? W * 2 : W;
    let canvas = null;
    if (img.px) { // software image (tests): compose the RGBA rows
      const px = new Uint8ClampedArray(outW * H * 4);
      for (let y = 0; y < H; y += 1) {
        for (let x = 0; x < W; x += 1) {
          const s4 = (y * W + x) * 4;
          const left = src.mode === 'mirror' ? (W - 1 - x) : x;
          px.set(img.px.subarray(s4, s4 + 4), (y * outW + left) * 4);
          if (src.mode === 'double') px.set(img.px.subarray(s4, s4 + 4), (y * outW + (2 * W - 1 - x)) * 4);
        }
      }
      canvas = { ...img, width: outW, height: H, px };
    } else if (typeof document !== 'undefined') {
      canvas = document.createElement('canvas');
      canvas.width = outW; canvas.height = H;
      const c2 = canvas.getContext('2d');
      if (src.mode === 'double') c2.drawImage(img, 0, 0);
      c2.save();
      c2.translate(src.mode === 'double' ? 2 * W : W, 0);
      c2.scale(-1, 1);
      c2.drawImage(img, 0, 0);
      c2.restore();
    } else {
      canvas = img; // no compositor in this lane: the plain record (fail visible, dims still native)
    }
    const out = { canvas, image: base.image, mode: src.mode };
    roomImageCache.set(id, out);
    return out;
  }

  async function loadRecordImage(name) {
    const record = manifest.recordByName.get(name);
    if (!record) throw new Error(`rop3 boot: missing manifest record ${name}`);
    const image = manifest.imageById.get((record.imageIds || [])[0]);
    if (!image) throw new Error(`rop3 boot: ${name} has no image`);
    return { canvas: await renderer.loadImage(image.src, image.format), image };
  }

  /** Paint the room background, then every planned sprite/overlay in the
   *  native Map_drawMap order (def list Y-sorted sprites @0x75340, then top
   *  list Y-sorted overlays @0x75604). Wide parts run the shared pack-2 565
   *  rasterizer (`paintWidePartOp` — the one DM_DrawEffect path), narrow
   *  mirrors use the DM_DrawImageMirror transform (mode 4 = V, else H), plain
   *  narrow parts blit with their baked-alpha surface (never the 'png'
   *  re-key). Returns the raw parsed placement counts (unchanged) PLUS the
   *  DRAWN counts (`spritesDrawn`/`partsDrawn`) the host publishes so phone
   *  cases stop reading placement metadata. `animate` advances one 50 ms
   *  MainFrame tick (sprites every frame, overlays on the parity gate). */
  async function surfaceOf(meta) {
    let surface = roomChildCache.get(meta.id);
    if (surface === undefined) {
      // Staged RoP3 child art carries BAKED alpha (RGBA PNGs, native
      // zero-skip already applied); the 'png' re-key path would turn every
      // alpha-0 pixel opaque black (pack-2 275cd9d lesson).
      surface = await renderer.loadImage(meta.src, meta.format);
      roomChildCache.set(meta.id, surface);
    }
    return surface;
  }

  /** Blit planned sprite parts whose child surfaces are already in
   *  roomChildCache (the synchronous EventMgr layers such as the focus line
   *  must paint inside paintEventTop, before its pTone/mosaic fills). */
  function blitPartsReady(ctx, parts, children) {
    let drawn = 0;
    for (const part of parts) {
      const meta = children[part.child];
      if (!meta) continue;
      const surface = roomChildCache.get(meta.id);
      // part.left/top is the NATIVE draw box; an unresolved box skips the
      // part (fail closed, never a silent x/y fallback).
      if (!Number.isInteger(part.left) || !Number.isInteger(part.top)) continue;
      if (!surface) continue; // not preloaded: nothing to blit (the audit names it)
      if (part.op === 'drawEffect') {
        paintWidePartOp(ctx, { ...part, leaf565: ROP3_LEAF565 }, surface, undefined, 'room');
      } else if (part.op === 'drawImageMirror') {
        ctx.save();
        if (part.mode === 4) { // DM_DrawImageMirror V (mode 8 is H)
          ctx.translate(part.left, part.top + surface.height);
          ctx.scale(1, -1);
        } else {
          ctx.translate(part.left + surface.width, part.top);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(surface, 0, 0);
        ctx.restore();
      } else {
        ctx.drawImage(surface, Math.round(part.left), Math.round(part.top));
      }
      drawn += 1;
    }
    return drawn;
  }

  /** Blit planned sprite parts (loads any child surface first). */
  async function blitParts(ctx, parts, children) {
    const needed = new Map();
    for (const part of parts) {
      const meta = children[part.child];
      if (meta && !needed.has(meta.id)) needed.set(meta.id, meta);
    }
    if (needed.size > 0) await Promise.all([...needed.values()].map((meta) => surfaceOf(meta)));
    return blitPartsReady(ctx, parts, children);
  }

  /** Load every child of a container so a later synchronous layer can blit. */
  async function ensureContainerArt(container) {
    await Promise.all(roomContainerChildren(container).map((meta) => surfaceOf(meta)));
  }

  /** SP_drawSprite of a named definition/container pair at one cell. */
  async function paintSpriteCellFrame(ctx, definition, container, { action, dir, frame, x, y }, partFx = null) {
    const rec = world3Record(definition);
    const children = roomContainerChildren(container);
    if (!rec || children.length === 0) return { drawn: 0, drawnCell: 0 }; // unstaged art: fail closed (named in the audit)
    const cell = drawSpriteCell3(rec, containerImages3(children), { action, dir, cell: frame, x, y, firstFrame: false });
    const parts = partFx ? cell.parts.map(partFx) : cell.parts;
    return { drawn: await blitParts(ctx, parts, children), drawnCell: cell.drawnCell ?? 0 };
  }

  /** SP_drawSprite of a named definition/container pair at one cell. */
  async function paintSpriteCell(ctx, definition, container, opts, partFx = null) {
    return (await paintSpriteCellFrame(ctx, definition, container, opts, partFx)).drawn;
  }

  /** SP_drawSprite with a PRELOADED container (ensureContainerArt): returns
   *  `{ drawn, drawnCell }` where drawnCell is the native returned frame (the
   *  caller stores returned+1). Missing art behaves like a null SP record:
   *  SP_drawSprite returns 0 and paints nothing (@0x8af9c-@0x8afa8). */
  function paintSpriteCellReady(ctx, definition, container, { action, dir, frame, x, y }, partFx = null) {
    const rec = world3Record(definition);
    const children = roomContainerChildren(container);
    if (!rec || children.length === 0) return { drawn: 0, drawnCell: 0 };
    const cell = drawSpriteCell3(rec, containerImages3(children), { action, dir, cell: frame, x, y, firstFrame: false });
    const parts = partFx ? cell.parts.map(partFx) : cell.parts;
    return { drawn: blitPartsReady(ctx, parts, children), drawnCell: cell.drawnCell ?? 0 };
  }

  /** SP_drawSpriteEff's per-part override (@0x8ac54-0x8ac90): effect -1 with
   *  an alpha != -1 still takes the effect path — a narrow part becomes
   *  DM_DrawEffect(flip, 100%, blend 0, alpha) (@0x8ae00-0x8ae08 /
   *  @0x8aed8), a wide part keeps its own blend and takes the alpha
   *  (@0x8acb4). Cursor_drawParticle @0x35310 passes effect -1 + the
   *  particle's alpha. */
  const alphaOnlyPart = (alpha) => (part) => rop3SpriteEffPart(part, -1, alpha);

  /**
   * [rop3-parity-room] One room frame = the native Map_drawMap op list the VM
   * produced this tick (`session.world3Frame`, src/game/rop3/world3.js — the
   * order, the live camera, the shake, every effect fill and the cursor are
   * the guest's own, Unicorn-verified). Fills run the exact 565 primitives
   * (src/render/rop3/prim565.js); the background is the shaken camera
   * window clipped to the show box (Map_drawMapImg @0x7295c); room objects
   * are painted by the sprite planner at the live origin (+shake) right after
   * the background, where Map_drawMap walks its def/top lists.
   * Objects animate per Objects_drawObject (only the nodes the cull walk
   * kept step; hidden records skip; kind-3 frames per sprite resource; live
   * action/hold from Objects_setMotion), tests/rop3-parity-room-objects.
   * Not drawn: DM_ProcLcdShape (op65, dead). Unstaged art is named in
   * `unpainted`.
   */
  /** The four DM fill primitives the native draw lists use (exact 565). */
  function paintFillOp(ctx, op) {
    switch (op.op) {
      case 'fill': dmFillRectRGB(ctx, op.x, op.y, op.w, op.h, op.color); break;
      case 'fillAlpha': dmFillRectAlphaRGB(ctx, op.x, op.y, op.w, op.h, op.pct, op.color); break;
      case 'fillBlend': dmFillRectBlendingRGB3(ctx, op.x, op.y, op.w, op.h, op.mode, op.color); break;
      case 'fillBlendAlpha': dmFillRectBlendingAlphaRGB3(ctx, op.x, op.y, op.w, op.h, op.mode, signedPctToAlpha255(op.alphaPct), op.color); break;
      default: break;
    }
  }

  /** EventMgr_Render's top layers (drawFocusLine @0x4c348, pTone @0x4c1b8,
   *  DM_ProdLcdMosaic @0x4c244) over whatever the frame has drawn so far
   *  (room, text, UI). */
  let focusPaint = null; // this EventMgr_Render's drawFocusLine result (renderRoom returns it)
  let lastFocusAdvanceToken = null;
  let cachedFocusDraw = null;
  let currentRenderToken = null;
  let currentRenderAnimateNow = true;
  function paintEventTop({ animate = currentRenderAnimateNow, advance = animate, advanceToken = currentRenderToken } = {}) {
    const ctx = canvas();
    const lcdW = ctx.canvas?.width ?? LOGICAL_WIDTH;
    const lcdH = ctx.canvas?.height ?? LOGICAL_HEIGHT;
    const out = [];
    if (session.wait === null && (session.funcQueue?.length ?? 0) === 0) return out;
    // [S03-06] EventMgr_Render @0x4c1a8-@0x4c1b0 -> EventMgr_drawFocusLine
    // @0x4c348: after drawText (@0x4c284), before pTone (@0x4c1b8). s/SPR_CCTR
    // action 0, dir 0, the s8 cell at [em+0x548] at (lcd half W, lcd half H)
    // (ldrsh [lcd+0x48]/[lcd+0x4a], @0x43e50-@0x43e60), flags 0x12
    // (@0x43e64); the returned frame + 1 goes back to +0x548 (@0x43e74).
    if (session.evtLayers?.focus?.active) {
      const hasToken = advanceToken !== null && ((typeof advanceToken === 'number' && Number.isFinite(advanceToken)) || typeof advanceToken === 'string');
      let shouldStep = animate && advance;
      if (hasToken) {
        if (lastFocusAdvanceToken === advanceToken) {
          shouldStep = false;
        }
      }
      let cell;
      let drawn;
      let drawnCell;
      if (shouldStep) {
        cell = EVT3.evtFocusLineCell3(session.evtLayers);
        const painted = paintSpriteCellReady(ctx, 's/SPR_CCTR', 'i/MGR_CCTR', {
          action: 0, dir: 0, frame: cell, x: Math.trunc(lcdW / 2), y: Math.trunc(lcdH / 2),
        });
        drawn = painted.drawn;
        drawnCell = painted.drawnCell;
        session.stepFocusLine3(drawnCell);
        if (hasToken) {
          lastFocusAdvanceToken = advanceToken;
        }
        cachedFocusDraw = { cell, drawn, drawnCell };
      } else {
        cell = cachedFocusDraw !== null ? cachedFocusDraw.cell : EVT3.evtFocusLineCell3(session.evtLayers);
        const painted = paintSpriteCellReady(ctx, 's/SPR_CCTR', 'i/MGR_CCTR', {
          action: 0, dir: 0, frame: cell, x: Math.trunc(lcdW / 2), y: Math.trunc(lcdH / 2),
        });
        drawn = painted.drawn;
        drawnCell = painted.drawnCell;
      }
      focusPaint = { cell, drawn, drawnCell };
      out.push({ overlay: `focusLine:${cell}` });
    } else {
      lastFocusAdvanceToken = null;
      cachedFocusDraw = null;
    }
    for (const op of EVF.evtPToneOps(session.evtFx, lcdW, lcdH)) { paintFillOp(ctx, op); out.push({ overlay: `pTone:${op.op}` }); }
    // the two UM_Rand samples were drawn by the VM frame (_mosaicFrameEnd)
    for (const op of session.world3Mosaic ?? []) {
      const q = [...op.rands];
      dmProdLcdMosaic(ctx, op.x, op.y, op.w, op.h, op.block, () => q.shift());
      out.push({ overlay: 'mosaic' });
    }
    return out;
  }

  // [P3-C06] The offscreen snapshot of EventMgr_setBlur @0x42808 / setGrayScale @0x42748:
  // the on-arm's Map_drawMap(0) op list (session.offscreenLoad.frame) painted and
  // post-processed ONCE per load (DM_BoxBlurLCD(lcd, 1) @0x4287c / DM_GrayLcd @0x427c0,
  // the result copied into the offscreen @0x427f4 / @0x3c504), then re-blitted by every
  // event frame while [em+0x5f8] != 0 (EventMgr_drawOffScreen @0x426b0). Keyed on the
  // load OBJECT (the closeUpSnap pattern); dropped once the VM frees the load.
  let offscreenSnap = null; // { load, promise }
  async function captureOffscreen(load) {
    // Map_drawMap(0) @0x42864 / @0x427b0 is a REAL draw: Objects_drawObject (@0x83abc, called
    // from the walk @0x753e0) steps every kept kind-1/kind-3 cell in it (@0x83c1c / @0x83dc0).
    // The capture runs once per load, so the room resumes after the off arm at the native
    // phase (stepObjects: only the object cells step; MainFrame_Process is not a draw).
    await renderRoom({ animate: false, stepObjects: true, frameOps: load.frame ?? null, eventLayers: false });
    const ctx = canvas();
    const W = ctx.canvas?.width ?? LOGICAL_WIDTH; const H = ctx.canvas?.height ?? LOGICAL_HEIGHT;
    const status = rop3OffscreenProcess(ctx, load.kind);
    const data = typeof ctx.getImageData === 'function' ? ctx.getImageData(0, 0, W, H) : null;
    return { load, data, status };
  }

  // [P3-C07] i/IMG_SEETIME_NUM (GM_LoadImage into [em+0x5dc] @0x42b2c / @0x42ad4): loaded
  // once on the first clock frame. undefined = not tried, null = unstaged (fail closed).
  let seeTimeArt;
  async function ensureSeeTimeArt() {
    if (seeTimeArt !== undefined) return seeTimeArt;
    try {
      seeTimeArt = manifest.recordByName.get(ROP3_SEETIME_IMAGE) ? (await loadRecordImage(ROP3_SEETIME_IMAGE)).canvas : null;
    } catch { seeTimeArt = null; }
    return seeTimeArt;
  }

  // [P3-C05] session._tickSeq at the last animated event-frame paint: an animated paint
  // with no tick() since then is a HELD frame (see renderRoom / heldRenderFrame).
  let effSprSeenTick = -1;

  // [S03-03] i/IMG_GRA (GM_LoadImage into [em+0x550] @0x439b8) + the
  // s/SPR_EVT_07 cell; loaded once and reused (the native GMImage/SP record
  // live until EventMgr_freeGradation @0x43594). undefined = not tried yet.
  let gradationArt;
  async function ensureGradationArt() {
    if (gradationArt !== undefined) return gradationArt;
    try {
      const gra = manifest.recordByName.get('i/IMG_GRA') ? await loadRecordImage('i/IMG_GRA') : null;
      gradationArt = gra ? { surface: gra.canvas, w: gra.image.width, h: gra.image.height } : null;
    } catch { gradationArt = null; }
    return gradationArt;
  }

  /** [S03-03] EventMgr_drawGradation @0x4645c, one event frame: the animated
   *  EVT_07 cell first (@0x464e4-@0x46508), then the mode-1 side panels
   *  (@0x46794-@0x46810), then the black masks and the tiled i/IMG_GRA bands
   *  (@0x46518-@0x466ac; the upper row flip 0x10, the lower row flip 4), then
   *  the phase/motion/offset walk
   *  (@0x466cc-@0x46838). Runs after drawScreenEffect and before drawText
   *  (EventMgr_Render @0x4c13c-@0x4c148 -> @0x4c358). */
  async function paintGradation(ctx, lcdW, lcdH) {
    const st = session.evtLayers?.gradation;
    if (!st?.on) return null;
    const art = await ensureGradationArt();
    if (!art) return { skipped: 'missing-i/IMG_GRA' }; // [em+0x558] == 0 -> no draw, no advance
    const geom = EVT3.evtGradationGeometry3(st.mode, lcdW, lcdH, art.w, art.h);
    const frame = EVT3.evtGradationFrame3(session.evtLayers, (action) => maxFrameOf('s/SPR_EVT_07', action, 0));
    const sprite = await paintSpriteCellFrame(ctx, 's/SPR_EVT_07', 'i/MGR_EVT_07', {
      action: frame.action, dir: 0, frame: frame.cell,
      x: geom.sprite.x, y: geom.sprite.y - frame.offset,
    });
    for (const p of geom.panels) dmFillRectRGB(ctx, p.x, p.y, p.w, p.h, geom.panelColor);
    for (const m of geom.masks) dmFillRectRGB(ctx, m.x, m.y, m.w, m.h, 0);
    let tiles = 0;
    for (const t of geom.tiles) {
      paintRoomBackground(ctx, art.surface, { left: t.x, top: t.y, flip: t.flip, blend: 3, alpha255: 0xff, leaf565: ROP3_LEAF565 });
      tiles += 1;
    }
    return { ...frame, tiles, spriteDrawn: sprite.drawn, spriteCell: sprite.drawnCell };
  }

  /** [S03-02] EventMgr_drawParEff @0x43488 (EventMgr_Render @0x4c360):
   *  ParticleOnIdle on the loaded po/PAR_PO_%02d set; every live emitter-0
   *  particle draws po/SPR_PO_%02d at its own (x, y) with the particle alpha
   *  and effect -1, and advances the shared cell byte [em+0x63c]; a set with
   *  no live particle re-bursts at the saved anchor (@0x434c0-@0x434e8).
   *  Runs after the close-up and before drawScreenEffect. */
  async function paintEventParEff(ctx) {
    const opts = (arguments.length > 1 && arguments[1] && typeof arguments[1] === 'object') ? arguments[1] : {};
    const animate = opts.animate ?? (typeof currentRenderAnimateNow !== 'undefined' ? currentRenderAnimateNow : true);
    const advance = opts.advance ?? animate;
    const advanceToken = opts.advanceToken ?? (typeof currentRenderToken !== 'undefined' ? currentRenderToken : null);
    const st = session.evtLayers?.par;
    if (!st?.on) return null;
    const hasToken = advanceToken !== null && ((typeof advanceToken === 'number' && Number.isFinite(advanceToken)) || typeof advanceToken === 'string');
    let shouldStep = animate && advance;
    if (hasToken) {
      if (st._cachedToken === advanceToken) {
        shouldStep = false;
      }
    } else if (st._cachedClock !== null && st._cachedClock !== undefined && st._cachedClock === session._particleClockMs) {
      shouldStep = false;
    }
    let draws;
    let stFrame;
    if (shouldStep) {
      draws = [];
      session.drawEventParEff3(maxFrameOf(st.definition, 0, 0), (d) => draws.push(d));
      stFrame = st.frame;
      if (hasToken) st._cachedToken = advanceToken;
      st._cachedClock = session._particleClockMs;
      st._cachedDraws = draws.slice();
      st._cachedResult = { definition: st.definition, container: st.container, anchor: { x: st.x, y: st.y }, frame: stFrame };
    } else if (st._cachedDraws !== null && st._cachedDraws !== undefined) {
      draws = st._cachedDraws;
      stFrame = st._cachedResult?.frame ?? st.frame;
    } else {
      draws = [];
      session.drawEventParEff3(maxFrameOf(st.definition, 0, 0), (d) => draws.push(d));
      stFrame = st.frame;
      if (hasToken) st._cachedToken = advanceToken;
      st._cachedClock = session._particleClockMs;
      st._cachedDraws = draws.slice();
      st._cachedResult = { definition: st.definition, container: st.container, anchor: { x: st.x, y: st.y }, frame: stFrame };
    }
    let painted = 0;
    const def = st._cachedResult?.definition ?? st.definition;
    const cont = st._cachedResult?.container ?? st.container;
    const anchor = st._cachedResult?.anchor ?? { x: st.x, y: st.y };
    for (const d of draws) {
      const n = await paintSpriteCell(ctx, def, cont,
        { action: 0, dir: 0, frame: d.frame, x: d.x, y: d.y }, alphaOnlyPart(d.alpha));
      if (n > 0) painted += 1;
    }
    return { draws: draws.length, painted, cell: stFrame, definition: def, anchor };
  }

  // [P3-S21-08] One native timer callback = one MainFrame/Map_drawMap frame.
  // rAF/input/overlay repaints inside that same callback replay the plan they
  // already advanced; `advanceToken` is the host's scheduled-frame id (app.js
  // pump). Native proof: timerCB @0x7ea48 runs ONE MainFrame_Process
  // (@0x7ea68) + ONE MainFrame_Render (@0x7ea6c) per delivery, and
  // Objects_drawObject @0x83abc stores the SP_drawSprite result into
  // resource+0x44 (@0x83f38-@0x83f3c) only inside that draw. A caller that
  // omits the token draws the current stored cells, advancing only on request.
  let lastAdvanceToken = null;
  let lastDialogueAdvanceToken = null;
  let cachedRoomPlans = null;
  let cachedRoomObjIdx = null;
  async function renderRoom({ animate = false, advance = animate, stepObjects = false, eventTop = true, closeUp = false, frameOps = null, eventLayers = true, drawCursor = 1, advanceToken = null, elapsedMs = null, stepClock = true } = {}) {
    // S13-03: LoadFrame_Render @0x6d77c checks _iLoadingImage (0x6d798) and returns immediately for kind 4 without drawing.
    if (session?.wait === 'loader') return null;
    // GameFrame_loadRes @0x50df4 loads i/MGR_GUI (_cGUIImage @0x50e24) synchronously on game entry.
    if (typeof guiArt !== 'undefined' && !guiArt && typeof ensureGuiArt === 'function' && typeof renderer !== 'undefined' && typeof renderer?.loadImage === 'function') await ensureGuiArt();
    focusPaint = null; // this frame's drawFocusLine (set by paintEventTop below/the host)
    let gradationPaint = null; // this frame's EventMgr_drawGradation result
    let evtParPaint = null; // this frame's EventMgr_drawParEff result
    let animateNow = animate && advance;
    const hasToken = advanceToken !== null && ((typeof advanceToken === 'number' && Number.isFinite(advanceToken)) || typeof advanceToken === 'string');
    if (hasToken) {
      if (lastAdvanceToken === advanceToken) {
        animateNow = false; // replay this scheduled frame
      } else {
        lastAdvanceToken = advanceToken;
        cachedRoomPlans = null;
        cachedRoomObjIdx = null;
      }
    }
    currentRenderToken = advanceToken;
    currentRenderAnimateNow = animateNow;
    // [P3-C22] EventMgr_drawCloseUp @0x4684c: capture the blurred load snapshot
    // ONCE per load, then re-blit it every close-up frame (@0x468c8). Capturing
    // before this frame's own room paint keeps the snapshot on the pre-animation
    // object state; the recursive renderRoom below passes closeUp:false.
    const liveCloseUp = closeUp && eventLayers ? closeUpView() : null;
    if (closeUp && !liveCloseUp) closeUpSnap = null;
    let closeUpFresh = false;
    if (liveCloseUp && closeUpSnap?.load !== liveCloseUp) {
      closeUpSnap = { load: liveCloseUp, promise: captureCloseUp(liveCloseUp) }; // memoised: overlapping paints capture once
      closeUpFresh = true;
    }
    const closeUpReady = liveCloseUp ? await closeUpSnap.promise : null;
    // [P3-C06] EventMgr_Render @0x4c080-@0x4c090: on an event frame, s8 [em+0x5f8] != 0
    // blits the offscreen (drawOffScreen @0x426b0) INSTEAD of Map_drawMap @0x4c294
    // (GameFrame_Render never reads the byte). Captured before this frame's paint.
    const eventFrame = eventLayers && !(session.wait === null && (session.funcQueue?.length ?? 0) === 0);
    // [S03-06] EventMgr_loadFocusLine @0x43a48 stages i/MGR_CCTR + s/SPR_CCTR
    // once; preload the children so the synchronous drawFocusLine layer can
    // blit inside paintEventTop. Cached after the first event frame.
    if (eventFrame && session.evtLayers?.focus?.active) await ensureContainerArt('i/MGR_CCTR');
    const liveOffscreen = eventFrame && (session.offscreenMode & 0xff) !== 0 ? (session.offscreenLoad ?? null) : null;
    if (!session.offscreenLoad) offscreenSnap = null;
    let offscreenFresh = false;
    if (liveOffscreen && offscreenSnap?.load !== liveOffscreen) {
      offscreenSnap = { load: liveOffscreen, promise: captureOffscreen(liveOffscreen) }; // memoised: overlapping paints capture once
      offscreenFresh = true;
    }
    const offscreenReady = liveOffscreen ? await offscreenSnap.promise : null;
    // [P3-C05][SB-17 H-3] A HELD frame (an OK-held box / event popup: the host paints
    // without ticking; tickMovie holds natively and Render still draws) is one native
    // frame: the VM runs its MainFrame head, Map_drawMap(0) / Map_EffdrawMap and the
    // drawScreenEffect walks NOW, before this paint reads world3Frame / world3EffFrame /
    // evtSprFrame — once per animated paint that no tick() preceded (the typewriter's
    // per-paint frame rule, tickDialogueReveal). `advance:false` is an INPUT-ONLY
    // repaint (EventMgr_KeyPressed @0x4964c / MainFrame_KeyPressed @0x6da88 only mutate;
    // the next timer frame draws): it replays the last native frame's state — no held
    // EventMgr_Render, no camera step, no clock, no object-cell step.
    if (eventFrame) {
      if (animateNow && session._tickSeq === effSprSeenTick) session.heldRenderFrame(elapsedMs ?? undefined);
      if (animateNow) effSprSeenTick = session._tickSeq;
    }
    // MainFrame_Process @0x6e4d8: steps counter 1001->0 every logical animated
    // frame, including map-hidden, offscreen snapshot and close-up frames.
    if (animateNow) roomTick += 1;
    // `stepClock:false` = the owner frame's MainFrame_Process already ran (a GameMenu frame:
    // stepOwnerFrame below), this is only its closing repaint — it must not step the word again.
    if (animateNow && stepClock) stepEvtClock();
    const bg = await loadRoomImage(currentScene.imageId);
    const dims = { w: bg.canvas.width, h: bg.canvas.height };
    const ctx = canvas();
    const lcdW = ctx.canvas?.width ?? LOGICAL_WIDTH;
    const lcdH = ctx.canvas?.height ?? LOGICAL_HEIGHT;
    const w3 = session.world3;
    // [P3-C43] Map_drawMap @0x751f4's drawCursor (@0x758e4-@0x758ec: 0 skips Cursor_drawCursor
    // @0x7633c, nothing else): GameFrame_Render alone passes 1 (@0x51e08); QuickMenu_Render
    // @0x89b78, GameMenu_OnMsgOpen @0x5915c, MissionMenu_Render @0x87870, MiniMap_Render @0x86bdc
    // and TimeLine_Render @0x58fe4 pass 0. The VM's idle frame was drawn with 1, so a
    // drawCursor-0 surface drops exactly its 'cursor' ops (the particle/par draws stay).
    const baseOps = frameOps ?? session.world3Frame ?? W3.peekDrawMap(w3, drawCursor ? 1 : 0, roomDrawLists(), { fgiOption: 1, bgiOption: 1, ...(session.world3Hooks?.drawOptions?.() ?? {}) });
    const ops = drawCursor ? baseOps : baseOps.filter((o) => o.op !== 'cursor');
    const v = W3.rop3WorldView(w3);
    const ox = v.showX - v.camX + v.shakeX;
    const oy = v.showY - v.camY + v.shakeY;
    // Objects_drawObject @0x83abc over the live record bytes: the Map_drawMap pass steps
    // the kept cells (advance), the [P3-C08] Map_EffdrawMap pass draws with hold 1
    // (@0x74e20/@0x75120: the cell the first pass left, never stepped).
    const planRoomObjects = (advance, frameOps = ops) => planRoomSprites3(currentScene, {
      parseDefinition: (name) => definitionBytes.get(name) || null,
      containerChildren: roomContainerChildren,
      motionStates: roomMotionStates,
      advance,
      // the kind-1 gate reads MainFrame_Get()->counter (@0x83c1c), the
      // VM's MainFrame_Process word; roomTick only when no VM frame ran
      frameCount: Number.isInteger(session._mainFrameCount) ? session._mainFrameCount : roomTick,
      ox, oy,
      // [rop3-parity-room] Objects_drawObject @0x83abc: only the nodes
      // the cull walk kept (this frame's 'object' ops) step their frame;
      // the live record bytes come from the VM (Objects_setMotion /
      // Objects_setShow / the Map_loadMap bank replay).
      advanceOnly: new Set(frameOps.filter((o) => o.op === 'object' && (o.kind === 1 || o.kind === 3)).map((o) => `${o.kind}:${o.idx}`)),
      objectMotion: (kind, i) => session.game.objMotion?.[`${kind}:${i}`] ?? null,
      objectShown: (kind, i) => session.game.objShow?.[`${kind}:${i}`] !== false,
      sharedSpriteCell: true,
      // Objects_loadObject @0x84334's 0x48-stride sprite-resource table: the
      // kind-3 frame byte lives at slot+0x44, addressed by the id scan.
      spritePool: session.game.spritePool ?? null,
    });
    // Extra Map_drawMap passes recorded by the VM inside this native frame
    // (GameFrame_loadTitleImg @0x4fc24; the host paints only the frame's own
    // draw): step the visible object cells once per pass, hold 0, at the live
    // MainFrame parity, exactly as Objects_drawObject @0x83c1c/@0x83d94 would.
    const extraFrames = typeof session.takeRoomExtraFrames === 'function' ? session.takeRoomExtraFrames() : [];
    for (const extra of extraFrames) if (Array.isArray(extra) && extra.length > 0) planRoomObjects(true, extra);
    const roomHidden = !offscreenReady && ops.length <= 1; // +0xcc / +0x76: Map_drawMap returns after the clear
    let spritesDrawn = 0;
    let partsDrawn = 0;
    let roomPlans = [];
    let roomObjIdx = null;
    const unpainted = [];
    const painted = [];
    // [P3-C06] the offscreen frame: Render's DM_FillRectRGB(lcd, 0, 0, W, H, 0) @0x4c07c,
    // then drawOffScreen @0x426b0 (MC_grpCopyFrameBuffer of the whole offscreen @0x4270c).
    // No Map_drawMap: the room ops below are skipped and no object cell steps. The
    // MainFrame twin still steps (MainFrame_Process @0x6e4d8 runs every frame; it is
    // otherwise stepped by the 'mapImg' arm below).
    let offscreenPaint = null;
    if (offscreenReady) {
      dmFillRectRGB(ctx, 0, 0, lcdW, lcdH, 0);
      if (offscreenReady.data && typeof ctx.putImageData === 'function') ctx.putImageData(offscreenReady.data, 0, 0);

      offscreenPaint = {
        mode: offscreenReady.load.kind, seq: offscreenReady.load.seq, status: offscreenReady.status,
        snapshot: !!offscreenReady.data, captured: offscreenFresh,
      };
    }
    for (const op of (offscreenReady ? [] : ops)) {
      switch (op.op) {
        case 'fill': dmFillRectRGB(ctx, op.x, op.y, op.w, op.h, op.color); break;
        case 'fillAlpha': dmFillRectAlphaRGB(ctx, op.x, op.y, op.w, op.h, op.pct, op.color); break;
        case 'fillBlend': dmFillRectBlendingRGB3(ctx, op.x, op.y, op.w, op.h, op.mode, op.color); break;
        case 'fillBlendAlpha': dmFillRectBlendingAlphaRGB3(ctx, op.x, op.y, op.w, op.h, op.mode, signedPctToAlpha255(op.alphaPct), op.color); break;
        case 'clip': case 'effect': { // Map_drawBgi / Map_drawFgi / pin light GM_DrawEffect(Clip)
          const m = w3.map;
          let name = 'i/IMG_PL';
          if (op.layer !== 'pin') {
            const id = op.layer === 'bgi' ? W3.rop3S8(m[W3.MAP.BGI_ID]) : W3.rop3S8(m[W3.MAP.FGI_ID]);
            name = `${op.layer}/IMG_${op.layer.toUpperCase()}_${String(id).padStart(2, '0')}`;
          }
          let image = null;
          try { image = manifest.recordByName.get(name) ? (await loadRecordImage(name)).canvas : null; } catch { image = null; }
          if (!image) { unpainted.push(`${op.layer}Art`); break; }
          if (op.op === 'clip') {
            if (!(op.w > 0) || !(op.h > 0)) break; // an empty clip box draws nothing
            paintRoomBackground(ctx, image, {
              left: op.x - op.sx, top: op.y - op.sy, clip: [op.x, op.y, op.w, op.h],
              blend: op.blend === 0 && op.alpha === 0xff ? null : op.blend, alpha255: op.alpha, leaf565: ROP3_LEAF565,
            });
          } else {
            const [l, t] = applyAnchor(op.x, op.y, image.width, image.height, op.anchor);
            paintOneWidePart(ctx, { slot: op.layer, id: op.layer }, {
              op: 'drawEffect', child: 0, left: l, top: t, boxW: image.width, boxH: image.height,
              mode: op.flip, scale: op.blend, alpha255: op.alpha, angle: 0,
              effectParams: { arg4: 100, arg5: 100, arg6: 0, arg7: op.alpha }, leaf565: ROP3_LEAF565,
            }, image);
          }
          break;
        }
        case 'object': { // Objects_drawObject @0x83abc for a node the walk kept
          let plan = null;
          if (op.kind === 5) break; // [P3-C10] the par walk node (@0x75800); its draws follow as 'parParticle' ops
          if (op.kind === 3) plan = roomPlans.find((p) => p.key.startsWith(`sp:${op.idx}:`)) ?? null;
          else if (op.kind === 1) { const key = roomObjIdx?.overlays[op.idx]?.key; plan = key ? roomPlans.find((p) => p.key === key) ?? null : null; }
          if (!plan) break; // doors (kind 2) draw nothing; unstaged art fails closed
          // Objects_drawObject: effect -1 -> SP_drawSprite (plain), else
          // SP_drawSpriteEff(effect, alpha) (@0x83bb8 / @0x83d64)
          const parts = op.effect === -1 ? plan.parts : plan.parts.map((part) => rop3SpriteEffPart(part, op.effect, op.alpha));
          const n = await blitParts(ctx, parts, roomContainerChildren(plan.container));
          partsDrawn += n;
          if (n > 0) spritesDrawn += 1;
          break;
        }
        case 'mapImg': {
          paintRoomBackground(ctx, bg.canvas, {
            left: op.x - op.sx, top: op.y - op.sy, clip: [op.x, op.y, op.w, op.h],
            blend: op.effect === 0x11 ? 0x11 : null, leaf565: ROP3_LEAF565,
          });
          if (hasToken && cachedRoomPlans && !animateNow) {
            roomPlans = cachedRoomPlans;
            roomObjIdx = cachedRoomObjIdx;
          } else {
            roomPlans = planRoomObjects(animateNow || stepObjects);
            roomObjIdx = roomObjectIndex(currentScene);
            if (hasToken) {
              cachedRoomPlans = roomPlans;
              cachedRoomObjIdx = roomObjIdx;
            }
          }
          break;
        }
        case 'mask': paintMaskShape(ctx, { cx: op.x, cy: op.y, shape: op.shape, radius: op.radius }, lcdW, lcdH); break;
        case 'cursor':
          if (op.kind === 'sprite') {
            await paintSpriteCell(ctx, `s/SPR_C_${op.bank}`, `i/MGR_C_${op.bank}`, op);
          } else if (op.kind === 'gbm') {
            // Item_drawCursorItem draws _cItemImage (i/MGR_I, GOT 0xa50) at
            // its anchor; Item_drawBullet @0x698b8/GOT 0x5a4 reads _cGUIImage
            // (i/MGR_GUI, 0xbcba8) child 4 for the ammo pips.
            const guiBank = op.bank === 'gui';
            if (guiBank) { if (!guiArt) await ensureGuiArt(); } else if (!itemArt) await ensureItemArt();
            const bankName = guiBank ? 'i/MGR_GUI' : 'i/MGR_I';
            const img = (guiBank ? guiArt?.[op.child] : itemArt?.[op.child]) ?? null;
            if (!img) { unpainted.push(`${bankName}[${op.child}]`); break; }
            const [l, t] = applyAnchor(op.x, op.y, img.width, img.height, op.anchor);
            paintRoomBackground(ctx, img, {
              left: Math.round(l), top: Math.round(t),
              blend: op.blend === 0 && op.alpha === 0xff ? null : op.blend, alpha255: op.alpha, leaf565: ROP3_LEAF565,
            });
          }
          break;
        case 'particle': // Cursor_drawParticle @0x35310: _sprCursorPar[emitter] cell at the particle
          if ((await paintSpriteCell(ctx, `s/SPR_P_CUR_${op.emitter}`, 'i/MGR_P_CUR_0', { action: 0, dir: 0, frame: op.frame, x: op.x, y: op.y },
            Number.isInteger(op.alpha) ? alphaOnlyPart(op.alpha) : null)) === 0) unpainted.push('particleArt');
          break;
        case 'parParticle': // [P3-C10] Objects_drawParticle @0x83f9c -> SP_drawSpriteEffSimple @0x84030:
          // _cSprPar[idx] = po/SPR_PO_%02d + po/MGR_PO_%02d (by spr), motion 0, dir 0, the par's
          // clamped frame, flags 0x12, the walk's effect (-1 / 0x11) and the particle's alpha
          if ((await paintSpriteCell(ctx, op.definition, op.container, { action: 0, dir: 0, frame: op.frame, x: op.x, y: op.y },
            (part) => rop3SpriteEffPart(part, op.effect, op.alpha))) === 0) unpainted.push(`parArt:${op.definition}`);
          break;
        case 'sprite':
          if (op.slot === 'fgi') { if ((await paintSpriteCell(ctx, `s/SPR_FGI_${fgiId2()}`, `fgi/IMG_FGI_${fgiId2()}`, op)) === 0) unpainted.push('fgiSprite'); } else if (op.slot === 0x88) await paintSpriteCell(ctx, 's/SPR_SCROLL', 'i/MGR_SCROLL', op);
          else if ((await paintSpriteCell(ctx, 's/SPR_COVER', 'i/MGR_COVER', op)) === 0) unpainted.push('coverArt');
          break;
        default: unpainted.push(op.op); break;
      }
      painted.push(op.op);
    }
    // [P3-C08] EventMgr_Render @0x4c298-@0x4c2bc: Map_EffdrawMap over the finished
    // Map_drawMap frame, on the live-map branch only (never over the snapshot, H-2): the
    // VM's op list (null when the [em+0x452] latch is off and on idle/skip/offscreen
    // frames). The map re-blit is GM_DrawEffectClip @0x74d38 (mode 0x10, the unshaken show
    // window, blend = s8 [em+0x456] — 17 = the 565 invert —, alpha = [em+0x454]); objects
    // draw the post-step cell with the effect/alpha; the par draws are VM-stepped ops.
    let effDrawPaint = null;
    const effOps = eventFrame && !offscreenReady ? (session.world3EffFrame ?? null) : null;
    if (effOps && effOps.length > 0) {
      effDrawPaint = { mapImg: null, objects: 0, particles: 0 };
      let effPlans = null;
      for (const op of effOps) {
        if (op.op === 'effMapImg') {
          if (op.w > 0 && op.h > 0) {
            effDrawPaint.mapImg = paintRoomBackground(ctx, bg.canvas, {
              left: op.x - op.sx, top: op.y - op.sy, clip: [op.x, op.y, op.w, op.h],
              blend: op.blend === 0 && op.alpha === 0xff ? null : op.blend, alpha255: op.alpha, leaf565: ROP3_LEAF565,
            }).background;
          }
          continue;
        }
        if (op.op === 'parParticle') {
          if ((await paintSpriteCell(ctx, op.definition, op.container, { action: 0, dir: 0, frame: op.frame, x: op.x, y: op.y },
            (part) => rop3SpriteEffPart(part, op.effect, op.alpha))) > 0) effDrawPaint.particles += 1;
          else unpainted.push(`parArt:${op.definition}`);
          continue;
        }
        if (op.op !== 'effObject' || (op.kind !== 1 && op.kind !== 3)) continue; // doors draw nothing; kind 5 = the par node
        effPlans = effPlans ?? planRoomObjects(false);
        roomObjIdx = roomObjIdx ?? roomObjectIndex(currentScene);
        let plan = null;
        if (op.kind === 3) plan = effPlans.find((p) => p.key.startsWith(`sp:${op.idx}:`)) ?? null;
        else { const key = roomObjIdx?.overlays[op.idx]?.key; plan = key ? effPlans.find((p) => p.key === key) ?? null : null; }
        if (!plan) continue;
        const n = await blitParts(ctx, plan.parts.map((part) => rop3SpriteEffPart(part, op.effect, op.alpha)), roomContainerChildren(plan.container));
        if (n > 0) effDrawPaint.objects += 1;
      }
    }
    // [rop3-parity-room] EventMgr_Render (event frames only — GameFrame_Render
    // never reads these cells): the sTone right after Map_drawMap (@0x4c098);
    // the pTone and the mosaic over the text/UI (@0x4c1b8 / @0x4c244) —
    // painted here unless the caller paints text first (`eventTop: false`,
    // then paintEventTop() after the text). (eventFrame is computed at the top
    // of renderRoom, [P3-C06])
    let closeUpPaint = null;
    let autoTextPaint = null;
    let effSprPaint = null;
    let seeTimePaint = null;
    const fxPaint = [];
    if (eventFrame) {
      for (const op of EVF.evtSToneOps(session.evtFx, lcdW, lcdH)) { paintFillOp(ctx, op); fxPaint.push({ overlay: `sTone:${op.op}` }); }
      // EventMgr_Render @0x4bfe4 order: room (@0x4c294), sTone (@0x4c098), then
      // drawCloseUp @0x4c408, then pTone/mosaic/text. The text is painted by the
      // app between the room and paintEventTop(), so it falls after the close-up.
      // [P3-C05] the drawEffSprite pass (@0x44ed4): the VM walked it (tick() or the held step at the top of renderRoom, [SB-17 H-3]).
      const effDraws = session._eventRendersFrame() ? (session.evtSprFrame ?? []) : [];
      const effLayer = rop3EffSpriteLayer({ talk: liveTextOwner() !== null, battle: Boolean(session.faces3?.bt?.e74) });
      effSprPaint = [];
      const paintEffSprites = async () => {
        for (const d of effDraws) { // SP_drawSprite(.., motion, dir 0, cell, x, y, 0x12) @0x43f94
          const parts = await paintSpriteCell(ctx, d.name, d.container, { action: d.motion, dir: 0, frame: d.cell, x: d.x, y: d.y });
          effSprPaint.push({ ...d, parts, layer: effLayer });
          if (parts === 0) unpainted.push(`evtSpr:${d.name}`); // unstaged art: fail closed, named
        }
      };
      // [P3-C07] drawScreenEffect's second half (b drawEvtEffSeeTime @0x44edc): the clock
      // the VM recorded (tick() / heldRenderFrame -> _seeTimeFrameEnd), painted in the SAME
      // slot right after the EvtSpr pass (SB-15 hand-off H-1). Replayed, never stepped, here.
      const seeDraw = session._eventRendersFrame() ? (session.seeTimeFrame ?? null) : null;
      const seeArt = seeDraw ? await ensureSeeTimeArt() : null;
      const paintSeeTime = () => {
        if (!seeDraw) return;
        const draws = rop3SeeTimeDraws(seeDraw, { lcdW, lcdH, imgW: seeArt?.width ?? 0, imgH: seeArt?.height ?? 0 });
        let fills = 0; let clips = 0;
        for (const d of draws) {
          if (d.op === 'fill') { dmFillRectRGB(ctx, d.x, d.y, d.w, d.h, d.color); fills += 1; continue; } // @0x44d24
          if (!seeArt || !(d.w > 0) || !(d.h > 0)) continue;
          // GM_DrawEffectClip blend 0 / alpha 0xff / 100% / mode 5 -> GM_DrawImageRotateClip @0x5afcc:
          // the same plain clipped blit as the room's 'clip' ops
          paintRoomBackground(ctx, seeArt, { left: d.x - d.sx, top: d.y - d.sy, clip: [d.x, d.y, d.w, d.h], blend: null });
          clips += 1;
        }
        if (!seeArt) unpainted.push(`seeTime:${ROP3_SEETIME_IMAGE}`); // unstaged art: fail closed, named
        seeTimePaint = { ...seeDraw, fills, clips, layer: effLayer };
      };
      if (effLayer === 'preCloseUp') { await paintEffSprites(); paintSeeTime(); } // A @0x4c340: drawScreenEffect
      if (closeUpReady) closeUpPaint = paintCloseUpLayer(ctx, closeUpReady, closeUpFresh, lcdW, lcdH);
      // [S03-02] parEff: after the close-up (@0x4c0fc/@0x4c110), before
      // drawScreenEffect (@0x4c120) — EventMgr_Render @0x4c360 -> @0x43488.
      evtParPaint = await paintEventParEff(ctx, { animate: hasToken ? animateNow : true, advance: hasToken ? animateNow : true, advanceToken });
      if (evtParPaint && evtParPaint.draws > 0 && evtParPaint.painted === 0) unpainted.push(`evtPar:${evtParPaint.definition}`);
      if (effLayer === 'postCloseUp') { await paintEffSprites(); paintSeeTime(); } // B @0x4c28c
      // [S03-03] gradation: after drawScreenEffect, before drawText
      // (EventMgr_Render gate [em+0x54c] @0x4c13c-@0x4c148 -> @0x4c358).
      gradationPaint = await paintGradation(ctx, lcdW, lcdH);
      if (gradationPaint?.skipped) unpainted.push(gradationPaint.skipped);
      // [P3-C46] EventMgr_Render order: close-up (@0x4c0fc/@0x4c408) -> drawText (@0x4c284)
      // -> pTone (@0x4c1b4) / mosaic (@0x4c244). A caller that paints its own text passes
      // eventTop:false (dialogue waits); every other event frame draws the live op59 box
      // here. _eventRendersFrame() is Render's own gate (tickEvent != 0, skip byte,
      // staff/gameover arms).
      const auto = session.autoText;
      if (eventTop && auto && session.wait !== 'dialogue' && session._eventRendersFrame() && liveTextOwner() === auto) {
        autoTextPaint = paintDialogue(auto.rawText, { mode: 2, opcode: 59, textAuto: 1 });
      }
      if (eventTop) {
        const hasToken = advanceToken !== null && ((typeof advanceToken === 'number' && Number.isFinite(advanceToken)) || typeof advanceToken === 'string');
        fxPaint.push(...paintEventTop({ animate: hasToken ? animateNow : true, advance: hasToken ? animateNow : true, advanceToken }));
      } else if (cachedFocusDraw !== null) {
        focusPaint = cachedFocusDraw;
      }
    }
    const placements = roomPlacements(currentScene);
    return {
      mapId: currentScene.id,
      roomId: currentScene.roomId,
      bgW: dims.w, bgH: dims.h,
      origin: { x: ox, y: oy },
      ...placements,
      spritesDrawn,
      partsDrawn,
      frameCount: roomTick,
      mapFx: {
        hidden: roomHidden, state: v.cameraState, ops: painted, unpainted,
        overlays: [...painted.filter((o) => o.startsWith('fill')), ...fxPaint.map((o) => o.overlay)],
      },
      camera: { camX: v.camX, camY: v.camY, showX: v.showX, showY: v.showY, showW: v.showW, showH: v.showH },
      cursor: v.cursor,
      closeUp: closeUpPaint,
      autoText: autoTextPaint,
      evtSpr: effSprPaint,
      offscreen: offscreenPaint,
      seeTime: seeTimePaint,
      focusLine: focusPaint, // [S03-06] EventMgr_drawFocusLine result
      gradation: gradationPaint, // [S03-03] EventMgr_drawGradation result
      evtPar: evtParPaint, // [S03-02] EventMgr_drawParEff result
      effDraw: effDrawPaint, // [P3-C08]
    };
  }

  /** The native animated title (Title_Render @0x3ff88): draws SPR_TITLE /
   *  SPR_PRESS CELLS — never the raw i/MGR_TITLE container (RoP2's i/IMG_TITLE
   *  record name does not exist in this pack — measured) — plus the
   *  TITLE_GRA pair, GRADE and, in motions 1..4 only (TS-02), the v.1.0.2
   *  outline and EA. [P3-C24] One frame:
   *  titleDrawPhase (SP_drawSprite clamps each cell; Title_Render stores the
   *  drawn cell back, @0x4001c/@0x4006c), the paint, then stepRoP3Title (both
   *  cells +1 only on an even MainFrame[0], @0x401b8-@0x401e8, then the
   *  overrun dispatch @0x401f8-0x4038c).
   *  BGM track 0 fires ONCE per title entry behind the `shown` latch (the
   *  port latch: SM_PlayBg has no callee latch, so a per-frame play() would
   *  restart audibly); the exit path releases it and raises loadWhat 5. */
  const hexToBytes = decodeHex; // shared with the room definition bank above
  const titleCtl = {
    state: initialRoP3TitleState(), // { motion 0, titleCell 0, pressMot -1, pressCell 0, flag 1 } (Title_SetElementFunc + _isTouchPhone)
    audio: initialRoP3AudioState(),
    shown: false, // BGM latch: title-enter fired once per show
    loadWhat: null, // 5 once the exit handoff fires (LoadFrame_setLoadWhat)
    intents: [], // unconsumed audio intents for the host audio executor
  };
  let titleArt = null;
  let titleLastAudit = null;
  async function ensureTitleArt() {
    if (titleArt) return titleArt;
    const defs = new Map();
    for (const s of spritesJson?.sprites || []) {
      if (s.kind === 'definition' && typeof s.payloadHex === 'string') defs.set(s.name, s.payloadHex);
    }
    const parseTitle = (name, actions) => {
      const hex = defs.get(name);
      if (!hex) throw new Error(`rop3 boot title: missing ${name} definition bytes`);
      const rec = parseSpriteRecord3(hexToBytes(hex), name);
      if (rec.actions.length !== actions) {
        throw new Error(`rop3 boot title: ${name} actions ${rec.actions.length} != ${actions}`);
      }
      return rec;
    };
    const titleRec = parseTitle('s/SPR_TITLE', 7); // perAction [33,1,17,7,18,9,32]
    const pressRec = parseTitle('s/SPR_PRESS', 6); // perAction [3,29,9,3,29,9]
    async function loadTitleBank(name) {
      const record = manifest.recordByName.get(name);
      if (!record) throw new Error(`rop3 boot title: missing manifest record ${name}`);
      const list = [];
      for (const id of record.imageIds ?? []) {
        const image = manifest.imageById.get(id);
        list.push(image ? await renderer.loadImage(image.src, image.format) : null);
      }
      return list;
    }
    const titleImages = await loadTitleBank('i/MGR_TITLE');
    if (titleImages.length !== 19) throw new Error(`rop3 boot title: i/MGR_TITLE children ${titleImages.length} != 19`);
    const pressImages = await loadTitleBank('i/MGR_PRESS');
    if (pressImages.length !== 10) throw new Error(`rop3 boot title: i/MGR_PRESS children ${pressImages.length} != 10`);
    titleArt = {
      banks: {
        'i/IMG_TITLE_GRA': await loadTitleBank('i/IMG_TITLE_GRA'),
        'i/IMG_GRADE_12': await loadTitleBank('i/IMG_GRADE_12'),
        'i/IMG_EA': await loadTitleBank('i/IMG_EA'),
      },
      sprites: { TITLE: titleRec, PRESS: pressRec },
      spriteImages: { TITLE: titleImages, PRESS: pressImages },
      // Title_Render's v.1.0.2 uses the HFE bitmap through HF_DrawTextOutline
      // @0x662dc (@0x402a8); the live title art must carry the pack-3 font.
      font: fontRenderable ? { font: glyphFont, layout: layoutRoP3Text, drawPage: drawRoP3Page } : null,
    };
    return titleArt;
  }
  function fireTitleAudio(event) {
    const step = advanceRoP3Audio(titleCtl.audio, event);
    titleCtl.audio = step.state;
    titleCtl.intents.push(...step.intents);
    return step.intents;
  }
  function releaseTitleToMenu() {
    const go = titleGoNext(); // ALWAYS loadWhat 5 (the KG branch @0x3fef8 is dead)
    // Title_goNextState @0x3fedc / Title_Finalize @0x3fe88-0x3fec4: frees only sprites/images;
    // LoadFrame_SetElementFunc @0x6d6f4 sets loadWhat 5 without stopping or releasing S_BG_00.
    titleCtl.loadWhat = go.loadWhat;
  }
  function titleShowNotify() {
    // Title_ShowNotify @0x3f970: strb 0, [MainFrame, #4]
    titleCtl.shown = false;
    // MainFrame_HideNotify @0x6e5f4 already tail-called SM_StopSound @0x8a434
    // -> StopBgmSound @0x8a3c8 before this show: _bBgmPlaying/_currentBgmClipIdx
    // are clear while _pBgmClip stays loaded (@0x8a3e8 only stops the player;
    // FreeBGMSound is not on that path). The title's private mirror follows the
    // suspended host adapter, so Title_Render's next SM_PlayBg(1) @0x402b4
    // starts the retained clip instead of coalescing on a stale playing id.
    titleCtl.audio = advanceRoP3Audio(titleCtl.audio, { type: 'hide' }).state;
  }
  function titlePreDrawAudio() {
    // Title_Render @0x3ff88: SM_PlayBg(1) @0x402b4 runs BEFORE drawing graphics
    if (titleCtl.loadWhat !== null || splashCtl.phase) return;
    if (!titleCtl.shown) {
      titleCtl.shown = true;
      fireTitleAudio({ type: 'title', phase: 'enter' }); // clip 0, loop=1, latched
    }
  }
  // ---- MainFrame frame counter + boot splash ----
  // MainFrame_Process @0x6e4d8: counter = old+1, reset to 0 when old > 1000
  // (`cmp r3,#0x3e8 / ble`), BEFORE the element Render. EAFrame_Finalize
  // @0x4095c zeroes it as the title is entered, so the first Title_Render
  // sees 1. Boot splash (LoadFrame lw1): EA828Frame_Render @0x405bc = white
  // DM_FillRectRGB @0x405f8 + SP_drawSprite(s/SPR_828, 0, CX, CY, 0x12),
  // cell = drawn+1, overrun -> EAFrame_OnMsgOpen(1) @0x40678; then
  // EAFrame_Render @0x4097c = black fill @0x409b8 + s/SPR_EA_LOGO the same
  // way, overrun -> EAFrame_Finalize (counter 0, setLoadWhat(2) -> title).
  // Keys/points during the splash hit MainFrame_NullKey (ignored).
  let mainFrameNo = 0;
  const stepMainFrame = () => {
    mainFrameNo = mainFrameNo > 1000 ? 0 : mainFrameNo + 1;
    return mainFrameNo;
  };
  const splashCtl = { phase: splash ? 'gameinfo' : null, cell: 0, art: null };
  async function ensureSplashArt() {
    if (splashCtl.art) return splashCtl.art;
    const rec = (name) => {
      const sp = (spritesJson?.sprites || []).find((x) => x.kind === 'definition' && x.name === name && typeof x.payloadHex === 'string');
      if (!sp) throw new Error(`rop3 boot splash: missing ${name} definition bytes`);
      return parseSpriteRecord3(hexToBytes(sp.payloadHex), name);
    };
    const list = async (name) => {
      const record = manifest.recordByName.get(name);
      if (!record) throw new Error(`rop3 boot splash: missing manifest record ${name}`);
      return Promise.all((record.imageIds ?? []).map((id) => {
        const image = manifest.imageById.get(id);
        return image ? renderer.loadImage(image.src, image.format) : Promise.resolve(null);
      }));
    };
    const [grade12, gameGrade, eaLogo] = await Promise.all([
      list('i/IMG_GRADE_12'),
      list('i/IMG_GAME_GRADE'),
      list('i/MGR_EA_LOGO'),
    ]);
    splashCtl.art = {
      banks: {
        'i/IMG_GRADE_12': grade12,
        'i/IMG_GAME_GRADE': gameGrade,
      },
      sprites: { EALOGO: rec('s/SPR_EA_LOGO') },
      spriteImages: { EALOGO: eaLogo },
    };
    return splashCtl.art;
  }
  async function paintSplashFrame() {
    const art = await ensureSplashArt();
    const W = canvas().canvas?.width ?? 240; const H = canvas().canvas?.height ?? 400;
    if (splashCtl.phase === 'gameinfo') {
      titleLastAudit = paintRoP3TitlePlan(canvas(), { kind: 'rop3-title', draws: [
        { kind: 'clear', x: 0, y: 0, w: W, h: H, color: '#ffffff' },
        { kind: 'gm-image', bank: 'GRADE', x: W - 0x49, y: 2, anchor: 0x21 },
        { kind: 'gm-image', bank: 'GAME_GRADE', x: W - 2, y: 2, anchor: 0x21 },
      ] }, art);
      // S07-V01: GameInfo_Render @0x40468 reads MainFrame[0] (@0x4058c), compares 70 (@0x40590),
      // and leaves to GameInfo_Finalize @0x40448 (zeroing counter) only when MainFrame[0] > 70.
      splashCtl.cell = mainFrameNo;
      if (mainFrameNo > 70) {
        splashCtl.cell = 0;
        splashCtl.phase = 'ealogo';
        mainFrameNo = 0;
        session?.mainFrameReset?.();
      }
      return 'splash';
    }
    const max = getMaxFrame3(art.sprites.EALOGO, 0, 0);
    const drawn = splashCtl.cell < 0 || splashCtl.cell > max ? 0 : splashCtl.cell;
    titleLastAudit = paintRoP3TitlePlan(canvas(), { kind: 'rop3-title', draws: [
      { kind: 'clear', x: 0, y: 0, w: W, h: H, color: '#000000' },
      { kind: 'sprite', sprite: 'EALOGO', action: 0, dir: 0, cell: drawn, x: W >> 1, y: H >> 1, flags: 0x12 },
    ] }, art);
    splashCtl.cell = drawn + 1;
    if (splashCtl.cell > max) {
      splashCtl.cell = 0;
      splashCtl.phase = null;
      mainFrameNo = 0;
      session?.mainFrameReset?.();
    }
    return 'splash';
  }
  async function paintTitle() {
    if (titleCtl.loadWhat !== null) {
      if (titleCtl.loadWhat === 5) {
        // LoadFrame_Process @0x6d8cc -> LoadFrame_Finalize @0x6d7e0: MainMenu_OnMsgOpen(1) @0x712e0,
        // SM_PlayBg(1) @0x8a564, and loadWhat := -1 @0x6d874.
        titleCtl.loadWhat = -1;
        return 'menu';
      }
      return 'menu'; // handoff consumed: a dead title never re-steps
    }
    if (splashCtl.phase) return paintSplashFrame();
    titlePreDrawAudio();
    const frameNo = mainFrameNo; // Title_Render @0x401b8: captured for this frame's advance
    const assets = await ensureTitleArt();
    // SP_getMaxFrame @0x8a930 (dir 0) of the loaded SPR_TITLE / SPR_PRESS records.
    const maxFrameOf = (key, action) => getMaxFrame3(assets.sprites[key], action, 0);
    // [P3-C24] the draw half: SP_drawSprite clamps each cell and Title_Render stores the
    // drawn cell back (@0x4001c / @0x4006c) before anything else reads it.
    titleCtl.state = titleDrawPhase(titleCtl.state, maxFrameOf);
    titleLastAudit = paintRoP3TitlePlan(canvas(), describeRoP3TitleDraw(titleCtl.state), assets);
    setStatus('검은방 3 — 타이틀');
    // Title_Render @0x40310-@0x40318 draws UM_Rand(2,4) ONLY on the mot0/mot1
    // overrun arms; the session stream is the guest's shared UM_Random state,
    // so the draw is lazy (a plain frame must not advance it).
    const rand24 = () => session.rng(2, 4); // UM_Rand(2,4) @0x40318
    // the tail half: +1 on an even MainFrame[0] (@0x401b8-@0x401e8), then the overrun dispatch
    const stepped = stepRoP3Title(titleCtl.state, frameNo, maxFrameOf, rand24);
    titleCtl.state = stepped.state;
    if (stepped.events.includes('goNext')) releaseTitleToMenu();
    return 'title';
  }
  // ---- native main menu (MainMenu_Render @0x70c4c) ----
  let mainMenuArt = null;
  const mainMenuCtl = { anim: null, curSel: -1 };
  async function ensureMainMenuArt() {
    if (mainMenuArt) return mainMenuArt;
    const base = await ensureTitleArt();
    const defs = new Map();
    for (const s of spritesJson?.sprites || []) {
      if (s.kind === 'definition' && typeof s.payloadHex === 'string') defs.set(s.name, s.payloadHex);
    }
    const hex = defs.get('s/SPR_MMSPR');
    if (!hex) throw new Error('rop3 boot main menu: missing s/SPR_MMSPR definition bytes');
    const mmspr = parseSpriteRecord3(hexToBytes(hex), 's/SPR_MMSPR');
    const loadList = async (name) => {
      const record = manifest.recordByName.get(name);
      if (!record) throw new Error(`rop3 boot main menu: missing manifest record ${name}`);
      return Promise.all((record.imageIds ?? []).map((id) => {
        const image = manifest.imageById.get(id);
        return image ? renderer.loadImage(image.src, image.format) : Promise.resolve(null);
      }));
    };
    const [mmsprImgs, mmImgs, gmImgs] = await Promise.all([
      loadList('i/MGR_MMSPR'),
      loadList('i/MGR_MM'),
      loadList('i/MGR_GM'),
    ]);
    mainMenuArt = {
      ...base,
      sprites: { ...base.sprites, MMSPR: mmspr },
      spriteImages: { ...base.spriteImages, MMSPR: mmsprImgs },
      // MainMenu_loadRes @0x711dc also stages i/MGR_GM (Gbm_CreateGbmData
      // @0x71228) before MainMenu_OnMsgOpen @0x71304 loads BGM clip 0: the
      // menu audio seam must wait for it too, even though the main menu
      // never paints it (the later GameMenu captions read _cGMImage).
      gbm: { 'i/MGR_MM': mmImgs, 'i/MGR_GM': gmImgs },
    };
    return mainMenuArt;
  }
  /** One native main-menu frame for cursor `curSel` (MainMenu_OnMsgOpen /
   *  setSelMot(curSel*2) on entry and on every cursor move). `hooks.onArtReady`
   *  runs at the LoadFrame_Finalize boundary: MainMenu_OnMsgOpen @0x712e0 calls
   *  MainMenu_loadRes @0x712f8 (0x711dc) first and only then SM_loadBgSoundClip(0)
   *  @0x71304 (0x8a7c8); LoadFrame_Finalize @0x6d864 (0x8a564) plays afterwards. */
  async function paintMainMenu(curSel, hooks = null) {
    const art = await ensureMainMenuArt();
    if (typeof hooks?.onArtReady === 'function') hooks.onArtReady();
    if (!mainMenuCtl.anim) mainMenuCtl.anim = createRoP3MainMenuAnim(curSel, titleCtl.state.titleCell);
    else if (mainMenuCtl.curSel !== curSel) mainMenuCtl.anim = rop3MainMenuSetSelMot(mainMenuCtl.anim, curSel);
    mainMenuCtl.curSel = curSel;
    const frameNo = mainFrameNo;
    const maxFrame = (key, action) => getMaxFrame3(art.sprites[key], action, 0);
    const W = canvas().canvas?.width ?? 240;
    const H = canvas().canvas?.height ?? 400;
    const plan = describeRoP3MainMenuNative(curSel, { ...mainMenuCtl.anim, frame: frameNo }, maxFrame,
      { W, H, CX: W >> 1, CY: H >> 1 });
    mainMenuCtl.anim = plan.next;
    return paintRoP3MainMenuNative(canvas(), plan, art);
  }
  // MainMenu_KeyPressed @0x70fb4 / MainMenu_checkTouchPoint @0x70b6c:
  // every cursor move immediately calls MainMenu_setSelMot(curSel*2) @0x6e728,
  // restarting the row's entry action at cell 0 even when returning to the same row.
  function mainMenuMoved(curSel) {
    if (!mainMenuCtl.anim) {
      mainMenuCtl.anim = createRoP3MainMenuAnim(curSel, titleCtl.state.titleCell);
    } else {
      mainMenuCtl.anim = rop3MainMenuSetSelMot(mainMenuCtl.anim, curSel);
    }
    mainMenuCtl.curSel = curSel;
  }

  // MainMenu_OnMsgOpen(0) (back from the start menu, @0x8eebc) keeps the
  // backdrop cell and re-runs setSelMot(curSel*2): a pending curSel of -1
  // forces that on the next frame. The first entry (from the title) starts
  // the backdrop at the title's _cSprMTitle cell.
  // MainMenu_OnMsgOpen(1) (full ending return / reload @0x712f8) clears and
  // reloads sprite resources, resetting background action 6 cell to 0.
  function resetMainMenu(full = false) {
    mainMenuCtl.curSel = -1;
    if (full && mainMenuCtl.anim) mainMenuCtl.anim.bgCell = 0;
  }

  // ---- native in-game GameMenu frame (GameMenu_drawDefaultBg @0x56a3c, _bInGame 1) ----
  let gmArt = null;
  async function ensureGameMenuArt() {
    if (gmArt) return gmArt;
    const base = await ensureStartArt();
    const rec = (name) => {
      const sp = (spritesJson?.sprites || []).find((x) => x.kind === 'definition' && x.name === name && typeof x.payloadHex === 'string');
      if (!sp) throw new Error(`rop3 boot game menu: missing ${name} definition bytes`);
      return parseSpriteRecord3(hexToBytes(sp.payloadHex), name);
    };
    const list = async (name) => {
      const record = manifest.recordByName.get(name);
      if (!record) throw new Error(`rop3 boot game menu: missing manifest record ${name}`);
      return Promise.all((record.imageIds ?? []).map((id) => {
        const image = manifest.imageById.get(id);
        return image ? renderer.loadImage(image.src, image.format) : Promise.resolve(null);
      }));
    };
    const [gmUpImgs, gmImgs, guiImgs, cmImgs, helpImgs] = await Promise.all([
      list('i/MGR_GM_UP'),
      list('i/MGR_GM'),
      list('i/MGR_GUI'),
      list('i/MGR_CM'),
      list('i/IMG_GAMEINFO_HELP'),
    ]);
    gmArt = {
      ...base,
      sprites: { ...base.sprites, GMUP: rec('s/SPR_GM_UP') },
      spriteImages: { ...base.spriteImages, GMUP: gmUpImgs },
      gbm: {
        ...base.gbm, 'i/MGR_GM': gmImgs, 'i/MGR_GUI': guiImgs,
        'i/MGR_CM': cmImgs, 'i/IMG_GAMEINFO_HELP': helpImgs,
      },
    };
    return gmArt;
  }
  /** GameMenu_OnMsgOpen @0x59108: Map_drawMap(0) (@0x59160) then
   *  DM_BoxBlurLCD(canvas, 2) (@0x59174) — the snapshot every in-game menu
   *  frame restores (MC_grpCopyFrameBuffer @0x55b38). */
  async function captureGameMenuSnapshot({ elapsedMs = null } = {}) {
    // GameMenu_OnMsgOpen @0x59108: Cursor_setShow(0) @0x59154, resource load
    // @0x59158, Map_drawMap(0) @0x5915c/@0x59160 (a REAL draw at the existing
    // MainFrame parity; the blur @0x59174 then captures it), DM_BoxBlurLCD(2)
    // @0x59174.
    session.menuRenderFrame({ drawCursor: 0, elapsedMs: elapsedMs ?? 0, stepMainFrame: false });
    await renderRoom({ animate: false, stepObjects: true, drawCursor: 0 });
    const ctx = canvas();
    const W = ctx.canvas?.width ?? 240; const H = ctx.canvas?.height ?? 400;
    dmBoxBlurLCD(ctx, 2);
    return typeof ctx.getImageData === 'function' ? ctx.getImageData(0, 0, W, H) : null;
  }
  /** One in-game GameMenu frame (the shared backdrop of every leaf). */
  async function paintGameMenuFrame({ ui, paper, tab, isMain, snapshot, leaf = null }) {
    const art = (typeof gmArt !== 'undefined' && gmArt) ? gmArt : await ensureGameMenuArt();
    const ctx = canvas();
    const W = ctx.canvas?.width ?? 240; const H = ctx.canvas?.height ?? 400;
    const maxFrame = (key, action) => getMaxFrame3(art.sprites[key], action, 0);
    const plan = describeRoP3GameMenuFrame({ ui, paper, tab, isMain, maxFrame, lcd: { W, H, CX: W >> 1, CY: H >> 1 } });
    if (snapshot && typeof ctx.putImageData === 'function') ctx.putImageData(snapshot, 0, 0);
    const draws = [...plan.draws];
    let cm = null;
    if (leaf?.kind === 'sys') {
      const sys = describeRoP3SysLeaf({ paperMot: paper.paperMot, curSel: leaf.curSel, labels: leaf.labels, cm: leaf.cm, saving: leaf.saving, maxFrame, lcd: { W, H, CX: W >> 1, CY: H >> 1 } });
      draws.push(...sys.draws);
      cm = sys.cm;
    }
    if (leaf?.kind === 'quit') {
      const q = describeRoP3QuitLeaf({ paperMot: paper.paperMot, yesSel: leaf.yesSel, body: leaf.body, yes: leaf.yes, no: leaf.no, cm: leaf.cm, maxFrame, lcd: { W, H, CX: W >> 1, CY: H >> 1 } });
      draws.push(...q.draws);
      cm = q.cm;
    }
    if (leaf?.kind === 'opt' && leaf.st) {
      // OptMainMenu_Render @0x58b94 / OptSnd|Grp|SpdMenu_Render (the leaf
      // state's CMEff cells step in place, one drawn frame per call).
      const args = { st: leaf.st, paperMot: paper.paperMot, maxFrame, lcd: { W, H, CX: W >> 1, CY: H >> 1 }, text: leaf.text };
      draws.push(...(leaf.st.page === 'main' ? describeRoP3OptMain(args) : describeRoP3OptSub(args)));
    }
    let helpLines = null;
    if (leaf?.kind === 'help') {
      helpLines = rop3HfLineCount(art.font, leaf.pageText, 0xc6);
      draws.push(...describeRoP3HelpLeaf({ paperMot: paper.paperMot, page: leaf.page, scroll: leaf.scroll, title: leaf.title, pageText: leaf.pageText, lineCount: helpLines, step: leaf.step ?? 2, lcd: { W, H, CX: W >> 1, CY: H >> 1 } }));
    }
    const audit = paintRoP3MainMenuNative(ctx, { kind: plan.kind, draws }, art);
    let nbCalls = null;
    if (leaf?.kind === 'nb' && typeof leaf.describe === 'function') {
      // The notebook leaves' Render after GameMenu_drawDefaultBg (CharMenu /
      // CharInfoMenu / CharDscMenu / KeywordMenu / KeywordDscMenu / TimeLine):
      // the call list reads the paper AFTER drawDefaultBg stepped it.
      const nbArtBase = await ensureNotebookArt();
      const ch = leaf.charSprite ? await ensureCharSprite(leaf.charSprite) : null;
      const cu = Number.isInteger(leaf.closeUp) ? await ensureCloseUp(leaf.closeUp) : null;
      const sprites = ch ? { ...nbArtBase.sprites, CHAR: ch.rec } : nbArtBase.sprites;
      const nbMax = (key, action) => getMaxFrame3(sprites[key], action, 0);
      const lcd = { W, H, CX: W >> 1, CY: H >> 1 };
      nbCalls = leaf.describe({ paperMot: paper.paperMot, maxFrame: nbMax, lcd });
      const ops = rop3NotebookOps(nbCalls, { text: leaf.text, cat: leaf.cat ?? null, lcd, closeUp: cu });
      const nbArt = {
        ...nbArtBase, sprites, spriteImages: ch ? { ...nbArtBase.spriteImages, CHAR: ch.images } : nbArtBase.spriteImages,
        gbm: cu ? { ...nbArtBase.gbm, 'ic/MGR_CU': cu.frame, 'ic/IMG_CU': [cu.image] } : nbArtBase.gbm,
      };
      audit.audit.push(...paintRoP3NotebookOps(ctx, ops, nbArt));
    }
    return { audit, events: plan.events, state: ui.gmUiState, paperMot: paper.paperMot, cm, helpLines, nbCalls };
  }

  // ---- QuickMenu (HUD '3' item bag, QuickMenu_Render @0x89b6c) ----
  let qmArt = null;
  const itemIcons = [];
  async function ensureQuickArt() {
    if (qmArt) return qmArt;
    const base = await ensureGameMenuArt();
    const list = async (name) => {
      const record = manifest.recordByName.get(name);
      if (!record) throw new Error(`rop3 boot quick menu: missing manifest record ${name}`);
      return Promise.all((record.imageIds ?? []).map((id) => {
        const image = manifest.imageById.get(id);
        return image ? renderer.loadImage(image.src, image.format) : Promise.resolve(null);
      }));
    };
    // GameFrame_loadRes @0x50df4: _cItemImage = i/MGR_I, _cGUIImage =
    // i/MGR_GUI, _cQMImage = i/MGR_QUICK; _cSprPaper = s/SPR_GM_P_T (GMP).
    qmArt = { ...base, gbm: { ...base.gbm, 'i/MGR_QUICK': await list('i/MGR_QUICK'), 'i/MGR_I': itemIcons } };
    return qmArt;
  }
  /** i/MGR_I children load on demand (174 icons; the bag shows at most 6). */
  async function ensureItemIcons(ids) {
    const record = manifest.recordByName.get('i/MGR_I');
    if (!record) throw new Error('rop3 boot quick menu: missing manifest record i/MGR_I');
    const unique = [...new Set(ids)].filter((id) => Number.isInteger(id) && id >= 0 && !itemIcons[id]);
    await Promise.all(unique.map(async (id) => {
      const image = manifest.imageById.get(record.imageIds?.[id]);
      if (image) itemIcons[id] = await renderer.loadImage(image.src, image.format);
    }));
  }
  /** One QuickMenu frame over the room snapshot (Map_drawMap(0) @0x89b80).
   *  `q` steps in place (anim / init8 / loop / CMEff cells); returns the
   *  Quick_checkLoop key injections as `calls`. */
  async function paintQuickMenu({
    q, snapshot, text, itemName, itemDsc, charAt, charName, charJob, nt = false, elapsedMs = null,
    popup = null, popupNames = {}, popupFrameNo = null, isCurrent = null,
  }) {
    // [P3-S21-13] GameFrame_loadRes @0x50e28-@0x50e38 loads i/MGR_QUICK
    // SYNCHRONOUSLY before the game frame is installed, and the native guest
    // calls are serialized under midas_mutex (@0x96b64 / @0x96ba8): once
    // QuickMenu_CLR has run GameFrame_SetElementFunc @0x87ee4, no retired bag
    // paint can land. Every await below is a browser-only load window, so the
    // owner is re-checked after each one and before ANY canvas write.
    const current = () => (typeof isCurrent !== 'function' ? true : isCurrent() !== false);
    const retired = Object.freeze({ audit: null, calls: Object.freeze([]), loopConsumed: false, roomOps: null, retired: true });
    const art = (typeof qmArt !== 'undefined' && qmArt) ? qmArt : await ensureQuickArt();
    if (!current()) return retired;
    await ensureItemIcons([...q.bag, q.mergeItem]);
    if (!current()) return retired;
    // i/MGR_GUI is resident since game entry (GameFrame_loadRes @0x50e24),
    // so the notice frame is present on the first QuickMenu paint; the
    // browser fetch must settle before the draw loop below reads it.
    await ensureGuiArt();
    if (!current()) return retired;
    const ctx = canvas();
    const W = ctx.canvas?.width ?? 240; const H = ctx.canvas?.height ?? 400;
    // QuickMenu_Render @0x89b80: Map_drawMap(0) redraws the room under the bag EVERY frame — no cursor (drawCursor 0; OnMsgOpen also hid it, Cursor_setShow(0) @0x89e40).
    // The draw is a REAL one (not the preceding frame's replay): MainFrame_Process
    // counts the menu frame, MC_knlCurrentTime advances the par/cursor particle
    // sims, and hold 0 steps the kept kind-1/kind-3 cells.
    let roomOps = null;
    try {
      session._mainFrameCount = q.frame;
      session.menuRenderFrame({ drawCursor: 0, elapsedMs: elapsedMs ?? undefined, stepMainFrame: false }); // @0x89b78-@0x89b80
      roomOps = (await renderRoom({ animate: false, stepObjects: true, eventTop: true, drawCursor: 0 })).mapFx.ops;
    } catch {
      if (snapshot && typeof ctx.putImageData === 'function') ctx.putImageData(snapshot, 0, 0);
    }
    // The room load above is the last await: a CLR that retired this leaf
    // while it ran must keep the replacement frame (the bounds owner checks in
    // app.js run AFTER the painter writes, which is too late).
    if (!current()) return retired;
    const maxFrame = (key, action) => getMaxFrame3(art.sprites[key], action, 0);
    const { draws, calls, loopConsumed } = describeRoP3QuickMenu(q, {
      lcd: { W, H, CX: W >> 1, CY: H >> 1 }, nt, maxFrame, text, itemName, itemDsc, charAt, charName, charJob,
    });
    // QuickMenu_Render @0x89cf0-@0x89d00 (state 0/2): EventMgr_drawEvtPopup
    // @0x89cfc runs BEFORE QuickMenu_drawCurStateStr @0x89d00, so the white
    // (lcdW-5,0x24) action label stays on top of the popup's 30 % dim
    // (drawEvtPopup @0x423ac). Paint each preceding batch immediately at the
    // evtPopup placeholder, then the popup, then the action label.
    let batch = [];
    let audit = null;
    let popupAudit = null;
    for (const d of draws) {
      if (d.kind === 'scrollbar') { batch.push(...describeRoP3ScrollBar(d)); continue; }
      if (d.kind === 'evtPopup') {
        if (batch.length) {
          const painted = paintRoP3MainMenuNative(ctx, { kind: 'rop3-quickmenu', draws: batch }, art);
          audit = audit ? { kind: painted.kind, audit: [...audit.audit, ...painted.audit] } : painted;
          batch = [];
        }
        popupAudit = popup ? paintAcquisition(popup, popupNames, { frameNo: popupFrameNo }) : null;
        continue;
      }
      batch.push(d);
    }
    if (batch.length) {
      const painted = paintRoP3MainMenuNative(ctx, { kind: 'rop3-quickmenu', draws: batch }, art);
      audit = audit ? { kind: painted.kind, audit: [...audit.audit, ...painted.audit] } : painted;
    }
    return { audit: audit ?? { kind: 'rop3-quickmenu', audit: [] }, calls, loopConsumed: loopConsumed === true, roomOps, popup: popupAudit };
  }
  /** The room frame under the QuickMenu (taken once at open). */
  async function captureQuickMenuSnapshot() {
    await renderRoom({ animate: false, drawCursor: 0 });
    const ctx = canvas();
    const W = ctx.canvas?.width ?? 240; const H = ctx.canvas?.height ?? 400;
    return typeof ctx.getImageData === 'function' ? ctx.getImageData(0, 0, W, H) : null;
  }

  // ---- notebook leaves (MissionMenu / MiniMap / CharMenu / KeywordMenu /
  // ---- TimeLine / collection: src/render/rop3/notebook.js call lists) ----
  let nbArt = null;
  const nbFloor = new BoundedAssetCache({ maxBytes: Math.floor(ROP3_BUDGET * 0.08) });
  async function nbList(name) {
    const record = manifest.recordByName.get(name);
    if (!record) throw new Error(`rop3 boot notebook: missing manifest record ${name}`);
    return Promise.all((record.imageIds ?? []).map((id) => {
      const image = manifest.imageById.get(id);
      return image ? renderer.loadImage(image.src, image.format) : Promise.resolve(null);
    }));
  }
  function nbRec(name) {
    const sp = (spritesJson?.sprites || []).find((x) => x.kind === 'definition' && x.name === name && typeof x.payloadHex === 'string');
    if (!sp) throw new Error(`rop3 boot notebook: missing ${name} definition bytes`);
    return parseSpriteRecord3(hexToBytes(sp.payloadHex), name);
  }
  async function ensureNotebookArt() {
    if (nbArt) return nbArt;
    const base = await ensureQuickArt();
    nbArt = { ...base, gbm: { ...base.gbm, 'i/MGR_MAP_F': await nbList('i/MGR_MAP_F') } };
    return nbArt;
  }
  /** MiniMap_loadRes @0x86d54: s/SPR_MAP_%02d + i/MGR_MAP_%02d for floor <= 7. */
  async function ensureMiniMapFloor(floor) {
    if (!(Number.isInteger(floor) && floor >= 0 && floor <= 7)) return null;
    if (!nbFloor.has(floor)) {
      const nn = String(floor).padStart(2, '0');
      nbFloor.set(floor, { rec: nbRec(`s/SPR_MAP_${nn}`), images: await nbList(`i/MGR_MAP_${nn}`) });
    }
    return nbFloor.get(floor);
  }
  /** CharMenu_loadSprite @0x33350: _sprCharMenu = s/SPR_CH_%02d over i/MGR_CH_%02d. */
  const nbChar = new BoundedAssetCache({ maxBytes: Math.floor(ROP3_BUDGET * 0.08) });
  async function ensureCharSprite({ img, spr }) {
    const key = `${img}:${spr}`;
    if (!nbChar.has(key)) {
      nbChar.set(key, { rec: nbRec(`s/SPR_CH_${String(spr).padStart(2, '0')}`), images: await nbList(`i/MGR_CH_${String(img).padStart(2, '0')}`) });
    }
    return nbChar.get(key);
  }
  /** KeywordDscMenu_loadKeywordImg @0x6acd8: ic/IMG_CU_%02d + the ic/MGR_CU frame. */
  const nbCloseUp = new BoundedAssetCache({ maxBytes: Math.floor(ROP3_BUDGET * 0.08) });
  async function ensureCloseUp(idx) {
    if (!nbCloseUp.has(idx)) {
      const rec = manifest.recordByName.get(`ic/IMG_CU_${String(idx).padStart(2, '0')}`);
      const imgId = rec?.imageIds?.[0];
      const im = imgId !== undefined ? manifest.imageById.get(imgId) : null;
      const [image, frame] = await Promise.all([
        im ? renderer.loadImage(im.src, im.format) : Promise.resolve(null),
        nbList('ic/MGR_CU'),
      ]);
      nbCloseUp.set(idx, { image, frame });
    }
    return nbCloseUp.get(idx);
  }
  // [P3-C22] EventMgr_drawCloseUp state: the snapshot taken ONCE per load
  // (Map_drawMap(0) + DM_BoxBlurLCD), re-blitted every close-up frame. Keyed on
  // the load OBJECT (seq restarts after a run reset). Reuses ensureCloseUp, which
  // loads the SAME native pair (ic/IMG_CU_%02d + ic/MGR_CU, @0x4a4ec/@0x4a500).
  let closeUpSnap = null; // { load, promise }
  function closeUpView() {
    return rop3CloseUpLive({
      wait: session.wait, dialogueOpcode: session.dialogue?.opcode ?? null,
      latchedOpcode: session.game?.latchedOpcode ?? -1, skipping: session.skipping === true,
      load: session.closeUpLoad ?? null,
    });
  }
  async function captureCloseUp(load) {
    const cu = await ensureCloseUp(load.image);                       // GM_LoadImage @0x4a4ec + Gbm_CreateGbmData @0x4a500
    if (!cu.image) return { load, cu, data: null, blur: 'none', unstaged: true };
    await renderRoom({ animate: false, stepObjects: true, frameOps: load.frame ?? null, eventLayers: false }); // Map_drawMap(0) @0x4a50c
    const ctx = canvas();
    const W = ctx.canvas?.width ?? LOGICAL_WIDTH; const H = ctx.canvas?.height ?? LOGICAL_HEIGHT;
    const blur = dmBoxBlurLCD(ctx, ROP3_CLOSEUP_BLUR_ARG);            // DM_BoxBlurLCD @0x4a520
    const data = typeof ctx.getImageData === 'function' ? ctx.getImageData(0, 0, W, H) : null;
    return { load, cu, data, blur, unstaged: false };
  }
  function paintCloseUpLayer(ctx, snap, fresh, lcdW, lcdH) {
    if (snap.unstaged) return { image: snap.load.image, seq: snap.load.seq, painted: false, reason: 'unstaged' }; // gate @0x46864
    if (snap.data && typeof ctx.putImageData === 'function') ctx.putImageData(snap.data, 0, 0); // MC_grpCopyFrameBuffer @0x468c8
    const { x, y } = rop3CloseUpOrigin(lcdW, lcdH, snap.cu.image.width, snap.cu.image.height);
    const r = paintRoP3MainMenuNative(ctx, { kind: 'rop3-closeup', draws: describeRoP3CloseUpImage(x, y) },
      { gbm: { 'ic/MGR_CU': snap.cu.frame, 'ic/IMG_CU': [snap.cu.image] } }); // drawCloseUpImage @0x50b64
    return { image: snap.load.image, seq: snap.load.seq, x, y, painted: true, blur: snap.blur, snapshot: !!snap.data, captured: fresh, audit: r.audit };
  }

  /** One HUD-opened notebook frame (MissionMenu_Render @0x8784c / MiniMap_Render
   *  @0x86bd0 in game): Map_drawMap(0) repaints the live room, then the leaf's
   *  call list. `describe({ onPaper, paperMot, maxFrame, lcd })` runs the
   *  describer; GameMenu_drawPaper(0) steps `paper` at its native point. */
  async function paintNotebookHud({ describe, paper, text, cat = null, popupText = () => '', floor = null, released = null, elapsedMs = null, stepMainFrame = true, isCurrent = null }) {
    // [P3-S21-V03] MainFrame_Render @0x6e654 dispatches the CURRENT
    // nBASE_Render (@0x6e664-@0x6e66c); MiniMap_KeyPressed @0x86ccc key
    // 0x35/-5/-16 (when _isMipimapOn == 0, guard skipped at 0x86cfc-0x86d04)
    // frees the minimap resources and tail-calls GameFrame_SetElementFunc
    // @0x503a8, which installs GameFrame_Render (@0x5040c/@0x5042c). The
    // native loads finish synchronously inside the Render, so a closed notice
    // can never resume painting. The browser's image promises are the only
    // window: re-check the owner after each await and before any canvas write.
    const current = () => (typeof isCurrent !== 'function' ? true : isCurrent() !== false);
    const retired = Object.freeze({ calls: Object.freeze([]), audit: null, retired: true });
    const art = (typeof nbArt !== 'undefined' && nbArt) ? nbArt : await ensureNotebookArt();
    if (!current()) return retired;
    const fl = await ensureMiniMapFloor(floor);
    if (!current()) return retired;
    const ctx = canvas();
    const W = ctx.canvas?.width ?? 240; const H = ctx.canvas?.height ?? 400;
    const lcd = { W, H, CX: W >> 1, CY: H >> 1 };
    // MissionMenu_Render @0x87874 / MiniMap_Render @0x86be4: a REAL Map_drawMap(0)
    // every menu frame (hold 0), with the menu frame's MainFrame_Process and the
    // wall-clock particle delta.
    session.menuRenderFrame({ drawCursor: 0, elapsedMs: elapsedMs ?? undefined, stepMainFrame });
    await renderRoom({ animate: false, stepObjects: true, eventTop: true, drawCursor: 0 });
    if (!current()) return retired;
    const sprites = fl ? { ...art.sprites, MINIMAP: fl.rec } : art.sprites;
    const maxFrame = (key, action) => getMaxFrame3(sprites[key], action, 0);
    const paperOps = [];
    const onPaper = (arg) => {
      const r = paper.drawPaper(arg, (mot) => maxFrame('GMP', mot));
      paperOps.push(r.ops.map((op) => (op.kind === 'sprite' ? { ...op, sprite: 'GMP' } : { kind: 'clear', x: op.x, y: op.y, w: op.w, h: op.h, color: op.rgb })));
    };
    const calls = describe({ onPaper, paperMot: () => paper.paperMot, maxFrame, lcd });
    const ops = rop3NotebookOps(calls, { text, cat, lcd, popupText, paper: () => paperOps.shift() ?? [], frameNo: () => mainFrameNo, released });
    if (!current()) return retired;
    const paintArt = fl ? { ...art, sprites, spriteImages: { ...art.spriteImages, MINIMAP: fl.images } } : art;
    return { calls, audit: paintRoP3NotebookOps(ctx, ops, paintArt) };
  }

  /** One out-of-game collection frame (CollMain / CharMenu / KeywordMenu /
   *  MissionMenu / EndingMenu / EndDscMenu with _bInGame 0): the leaf's call
   *  list over GameMenu_drawDefaultBg's out-of-game arm (@0x56a3c ->
   *  GameMenu_drawBg @0x55b88: black + the title sprite action 6 + UDGra,
   *  then GameMenu_drawPaper(1)) on the start menu's paper machine. */
  async function paintCollectionFrame({ describe, text, cat = null, mainSel = 0, charSprite = null, closeUp = null, paper = null, isCurrent = null, advanceDefaultBg = false }) {
    // [P3-S21-13] CollMain_OnMsgOpen @0x8e088 loads its resources synchronously
    // BEFORE MainFrame_ElementAt @0x8e0f0 installs the element, and
    // CollMain_KeyPressed @0x8f140-@0x8f14c frees them then hands off to
    // StartMenu_OnMsgOpen(0): a retired collection cannot render after the
    // handoff. The browser's image promises are the only window, so the owner
    // (collection identity + view generation) is re-checked before painting.
    const current = () => (typeof isCurrent !== 'function' ? true : isCurrent() !== false);
    const retired = Object.freeze({ calls: Object.freeze([]), audit: null, paperMot: null, retired: true });
    const base = await ensureNotebookArt();
    if (!current()) return retired;
    const ch = charSprite ? await ensureCharSprite(charSprite) : null;
    if (!current()) return retired;
    const cu = Number.isInteger(closeUp) ? await ensureCloseUp(closeUp) : null;
    if (!current()) return retired;
    const art = {
      ...base,
      sprites: ch ? { ...base.sprites, CHAR: ch.rec } : base.sprites,
      spriteImages: ch ? { ...base.spriteImages, CHAR: ch.images } : base.spriteImages,
      gbm: cu ? { ...base.gbm, 'ic/MGR_CU': cu.frame, 'ic/IMG_CU': [cu.image] } : base.gbm,
    };
    const gui = art.gbm?.['i/MGR_GUI']?.[0x16];
    const gui16 = [gui?.width ?? 120, gui?.height ?? 30]; // MenuFrame_DrawPopupY's Gbm_getWidth/Height(_cGUIImage, 0x16)
    if (!current()) return retired;
    if (!paper && !startCtl.paper) openStartMenu(false);
    const paperMachine = paper ?? startCtl.paper;
    const frameNo = mainFrameNo;
    const ctx = canvas();
    const W = ctx.canvas?.width ?? 240; const H = ctx.canvas?.height ?? 400;
    const lcd = { W, H, CX: W >> 1, CY: H >> 1 };
    const maxFrame = (key, action) => getMaxFrame3(art.sprites[key], action, 0);
    const anim = mainMenuCtl.anim ?? createRoP3MainMenuAnim(mainSel, titleCtl.state.titleCell);
    const clamp = (cell, max) => ((cell << 24 >> 24) < 0 || (cell << 24 >> 24) > (max << 24 >> 24) ? 0 : cell);
    const paperOps = (arg) => paperMachine.drawPaper(arg, (mot) => maxFrame('GMP', mot)).ops
      .map((op) => (op.kind === 'sprite' ? { ...op, sprite: 'GMP' } : { kind: 'clear', x: op.x, y: op.y, w: op.w, h: op.h, color: op.rgb }));
    const bgOps = () => {
      const drawn = clamp(anim.bgCell, maxFrame('TITLE', 6));
      mainMenuCtl.anim = { ...anim, bgCell: (drawn + ((frameNo & 1) === 0 ? 1 : 0)) & 0xff };
      return [{ kind: 'clear', x: 0, y: 0, w: W, h: H, color: '#000000' },
        { kind: 'sprite', sprite: 'TITLE', action: 6, dir: 0, cell: drawn, x: lcd.CX, y: lcd.CY, flags: 0x12 }, { kind: 'udgra' }];
    };
    // S12-V02: TimeLine_Render @0x58fa0 calls GameMenu_drawDefaultBg @0x58fc4 before
    // checking paper motion 13 @0x58fd4, so the frame that advances motion 9 to 13
    // draws timeline content immediately. Only the explicit timeline flag advances it;
    // mainSel is not a timeline selector (SysMenu keeps its own render order).
    let preBgOps = null;
    if (advanceDefaultBg) {
      preBgOps = [...bgOps(), ...paperOps(1)];
    }
    const calls = describe({ paperMot: () => paperMachine.paperMot, maxFrame, lcd, gui16 });
    await ensureItemIcons(calls.filter((c) => c[0] === 'Item_drawItemIcon').map((c) => c[3])); // CollMain_drawPopup's reward icon
    // Last await: Back/CLR may have cleared rop3Shell.collection or moved the
    // view while the reward icons loaded; the retired frame must not paint
    // over StartMenu / the new page.
    if (!current()) return retired;
    const ops = rop3NotebookOps(calls, {
      text, cat, lcd, mainSel, frameNo, closeUp: cu, paperMot: () => paperMachine.paperMot,
      defaultBg: () => (preBgOps ?? [...bgOps(), ...paperOps(1)]), bg: bgOps, paper: (arg) => paperOps(arg),
    });
    return { calls, audit: paintRoP3NotebookOps(ctx, ops, art), paperMot: paperMachine.paperMot };
  }

  // [SB-19] _iGmPaperSprMot is ONE global: the start menu, CollMain, the six front surfaces and the
  // NetMenu share startCtl.paper (StartMenu_OnMsgOpen re-creates it; never cache it outside boot).
  function frontPaper({ skipAnim } = {}) {
    if (typeof skipAnim === 'function') startCtl.skipAnim = skipAnim;
    if (!startCtl.paper) startCtl.paper = createPaperMachine({ inGame: () => false, skipAnim: startCtl.skipAnim ?? (() => false) });
    return startCtl.paper;
  }
  // NetMenu_changeNetState state 1 @0x82700-@0x8270c: MainFrame_Get() word 0 := 0.
  function resetMainFrame() { mainFrameNo = 0; }
  let frontArt = null;
  async function ensureFrontArt() {
    if (frontArt) return frontArt;
    const base = await ensureNotebookArt(); // TITLE/GMP/CMEFF/GMUP, i/MGR_MM/GM/GUI/CM/I, font
    frontArt = {
      ...base,
      gbm: {
        ...base.gbm,
        'i/IMG_WON': await nbList('i/IMG_WON'), // NetMenu_init GM_LoadImage @0x825d4
        'i/MGR_MINI_POP': await nbList('i/MGR_MINI_POP'), // SurveyQ_loadRes @0x80974
      },
    };
    return frontArt;
  }
  /** One out-of-game front frame (InqueryMenu/CommMenu/CashMain/RankMain/SurveyMain/SurveyQ:
   *  mode 'ops' = a frontmenu.js plan) or NetMenu frame (mode 'calls' = netmenu-draw.js) on the
   *  shared paper and the shared title backdrop cell (mainMenuCtl.anim). */
  async function paintFrontFrame({ describe, mode, text, cat = null, mainSel = 0, consume = null, ownerToken = null }) {
    const art = await ensureFrontArt();
    const paper = frontPaper();
    const frameNo = mainFrameNo;
    const ctx = canvas();
    const W = ctx.canvas?.width ?? 240; const H = ctx.canvas?.height ?? 400;
    const lcd = { W, H, CX: W >> 1, CY: H >> 1 };
    const maxFrame = (key, action) => getMaxFrame3(art.sprites[key], action, 0);
    const anim = mainMenuCtl.anim ?? createRoP3MainMenuAnim(mainSel, titleCtl.state.titleCell);
    if (mode === 'ops') {
      const plan = describe({ paper, bgCell: anim.bgCell, frameNo, maxFrame, lcd, text });
      // [mfix A-02] the surface closed/changed during the awaited art load: drop the frame.
      if (plan?.dropped) return { plan, audit: [], paperMot: paper.paperMot, dropped: true };
      mainMenuCtl.anim = { ...anim, bgCell: plan.next?.bgCell ?? anim.bgCell };
      const audit = paintRoP3NotebookOps(ctx, plan.draws, art);
      if (typeof consume === 'function') consume();
      return { plan, audit, paperMot: paper.paperMot };
    }
    // mode 'calls': the paintCollectionFrame body (gui16, clamp, paperOps, bgOps, item icons).
    const gui = art.gbm?.['i/MGR_GUI']?.[0x16];
    const gui16 = [gui?.width ?? 120, gui?.height ?? 30]; // MenuFrame_DrawPopupY's Gbm_getWidth/Height(_cGUIImage, 0x16)
    const clamp = (cell, max) => ((cell << 24 >> 24) < 0 || (cell << 24 >> 24) > (max << 24 >> 24) ? 0 : cell);
    const paperOps = (arg) => paper.drawPaper(arg, (mot) => maxFrame('GMP', mot)).ops
      .map((op) => (op.kind === 'sprite' ? { ...op, sprite: 'GMP' } : { kind: 'clear', x: op.x, y: op.y, w: op.w, h: op.h, color: op.rgb }));
    const bgOps = () => {
      const drawn = clamp(anim.bgCell, maxFrame('TITLE', 6));
      mainMenuCtl.anim = { ...anim, bgCell: (drawn + ((frameNo & 1) === 0 ? 1 : 0)) & 0xff };
      return [{ kind: 'clear', x: 0, y: 0, w: W, h: H, color: '#000000' },
        { kind: 'sprite', sprite: 'TITLE', action: 6, dir: 0, cell: drawn, x: lcd.CX, y: lcd.CY, flags: 0x12 }, { kind: 'udgra' }];
    };
    const calls = describe({ paperMot: () => paper.paperMot, maxFrame, lcd, gui16, frameNo, text, deferConsume: true });
    if (calls === null) return { calls: [], audit: [], paperMot: paper.paperMot, dropped: true }; // [mfix A-02] dropped frame
    // CashMain_OnMsgOpen @0x6fbfc calls CollMain_loadRes @0x8dc98 (Gbm_CreateGbmData
    // i/MGR_I @0x8dcb4) before MainFrame_ElementAt @0x6fc8c installs the element.
    // NetMenu_Render states 12-14 @0x81df4 then draw that icon synchronously, so a
    // key cannot land between the load and the paint. Snapshot the owner after
    // describe — its connect-timeout pendingCheck (@0x81b7c) belongs to this
    // frame — and drop the write if the owner changed during the browser load.
    const token = typeof ownerToken === 'function' ? ownerToken() : undefined;
    await ensureItemIcons(calls.filter((c) => c[0] === 'Item_drawItemIcon').map((c) => c[3])); // states 12-14 item popups
    if (typeof ownerToken === 'function' && ownerToken() !== token) {
      return { calls: [], audit: [], paperMot: paper.paperMot, dropped: true, retired: true };
    }
    const ops = rop3NotebookOps(calls, {
      text, cat, lcd, mainSel, frameNo, paperMot: () => paper.paperMot,
      defaultBg: () => [...bgOps(), ...paperOps(1)], bg: bgOps, paper: (arg) => paperOps(arg),
    });
    const audit = paintRoP3NotebookOps(ctx, ops, art);
    if (typeof consume === 'function') consume();
    else if (typeof calls?.consume === 'function') calls.consume();
    return { calls, audit, paperMot: paper.paperMot };
  }

  /** [P3-C27] One out-of-game Help / Options frame over the shared main-menu backdrop cell
   *  (mainMenuCtl.anim, the start / collection frames' twin). */
  async function paintTitleLeafFrame({ leaf, paper, mainSel = 0 }) {
    const art = await ensureGameMenuArt(); // TITLE/GMP/CMEFF sprites, i/MGR_MM, i/MGR_CM, i/IMG_GAMEINFO_HELP, font
    const frameNo = mainFrameNo;
    const ctx = canvas();
    const W = ctx.canvas?.width ?? 240; const H = ctx.canvas?.height ?? 400;
    const lcd = { W, H, CX: W >> 1, CY: H >> 1 };
    const maxFrame = (key, action) => getMaxFrame3(art.sprites[key], action, 0);
    const anim = mainMenuCtl.anim ?? createRoP3MainMenuAnim(mainSel, titleCtl.state.titleCell);
    const helpLines = leaf.kind === 'help' ? rop3HfLineCount(art.font, leaf.pageText, 0xc6) : 0;
    const plan = describeRoP3TitleLeafFrame({ leaf, paper, mainSel, bgCell: anim.bgCell, frameNo, maxFrame, lcd, helpLines });
    mainMenuCtl.anim = { ...anim, bgCell: plan.next.bgCell };
    const audit = paintRoP3MainMenuNative(ctx, plan, art);
    return { audit, paperMot: paper.paperMot, helpLines };
  }

  /** QuickSave_Render overlay over the freshly repainted room frame. */
  async function paintQuickSaveBand(text) {
    const art = await ensureStartArt();
    const ctx = canvas();
    const W = ctx.canvas?.width ?? 240; const H = ctx.canvas?.height ?? 400;
    return paintRoP3MainMenuNative(ctx, { kind: 'rop3-quicksave', draws: describeRoP3QuickSaveBand({ text, lcd: { W, H, CX: W >> 1, CY: H >> 1 } }) }, art);
  }

  // ---- native start menu (StartMenu_Render @0x8ebb8) ----
  let startArt = null;
  const startCtl = { paper: null, cm: { action: 1, cell: 0 }, skipAnim: null };
  async function ensureStartArt() {
    if (startArt) return startArt;
    const base = await ensureMainMenuArt();
    const rec = (name) => {
      const sp = (spritesJson?.sprites || []).find((x) => x.kind === 'definition' && x.name === name && typeof x.payloadHex === 'string');
      if (!sp) throw new Error(`rop3 boot start menu: missing ${name} definition bytes`);
      return parseSpriteRecord3(hexToBytes(sp.payloadHex), name);
    };
    const list = async (name) => {
      const record = manifest.recordByName.get(name);
      if (!record) throw new Error(`rop3 boot start menu: missing manifest record ${name}`);
      const out = [];
      for (const id of record.imageIds ?? []) {
        const image = manifest.imageById.get(id);
        out.push(image ? await renderer.loadImage(image.src, image.format) : null);
      }
      return out;
    };
    // LoadFrame_loadCommon @0x6d60c: _isTouchPhone (= 1) selects s/SPR_GM_P_T
    // (@0x6d6a8) over s/SPR_GM_P; _SprCMEff = s/SPR_CM_EFF (@0x6d62c).
    startArt = {
      ...base,
      sprites: { ...base.sprites, GMP: rec('s/SPR_GM_P_T'), CMEFF: rec('s/SPR_CM_EFF') },
      spriteImages: { ...base.spriteImages, GMP: await list('i/MGR_GM_P'), CMEFF: await list('i/MGR_CM_EFF') },
      font: fontRenderable ? { font: glyphFont, layout: layoutRoP3HfText, drawPage: drawRoP3Page } : null,
    };
    return startArt;
  }
  /** StartMenu_OnMsgOpen(1) @0x8efd4: changePaperState(0xf) (@0x8f058) and changeCMCursorEff(0, 1) (@0x8f000).
   *  GameMenu_changePaperState @0x52184 reads _iOptionSel[8] (@0x52198) and takes the fast route (@0x521c4;
   *  Unicorn: 0xf -> 0x11): `skipAnim` is the host's live menu-speed supplier, kept for the collection's
   *  reuse of this paper and for the lazy opens below. */
  function openStartMenu(fresh = true, { skipAnim } = {}) {
    if (typeof skipAnim === 'function') startCtl.skipAnim = skipAnim;
    startCtl.paper = createPaperMachine({ inGame: () => false, skipAnim: startCtl.skipAnim ?? (() => false) });
    startCtl.paper.changePaperState(fresh ? 0x0f : 0x11); // @0x8f058 (r0 != 0) / @0x8eff0 (r0 == 0)
    startCtl.cm = { action: 1, cell: 0 };
  }
  /** A cursor move: MenuFrame_changeCMCursorEff(0, 0) (@0x8eecc). */
  function startMenuMoved() { startCtl.cm = { action: 0, cell: 0 }; }
  function startMenuReady() { return !!startCtl.paper && rop3StartMenuInputOpen(startCtl.paper.paperMot); }
  /** Native confirmation state (StartMenu_RenderCommon family). Every
   *  OnMsgOpen (Continue @0x8c474, Restart @0x8c5a4, RestartQ @0x8c50c,
   *  GameInit @0x8c3dc, RestartSaved @0x8e2a8, InitComp @0x8e21c) calls
   *  MenuFrame_changeCMCursorEff(0, 1) @0x77258. */
  const confirmCtl = { kind: null };
  function openStartConfirm(kind) {
    confirmCtl.kind = kind ?? null;
    startCtl.cm = { action: 1, cell: 0 };
  }
  /** One native confirmation frame (StartMenu_RenderCommon @0x8e9e0 /
   *  RestartQ_Render @0x8e590 / RestartSaved_Render @0x8e42c / InitComp_Render
   *  @0x8e384) over the shared start-menu backdrop + settled paper. */
  async function paintStartConfirm({ kind = confirmCtl.kind, yesNoSel = 0, mainSel = 0, readData = null, texts = null } = {}) {
    const art = await ensureStartArt();
    if (!startCtl.paper) openStartMenu(false); // the confirm is entered from the settled start sheet (@0x8ea00)
    // timerCB @0x7ea68 runs MainFrame_Process @0x6e4d8 (the ONE counter step,
    // owned by the host slice) before MainFrame_Render @0x7ea6c: the confirm
    // Render only reads the counter, like paintStartMenu / paintMainMenu.
    const frameNo = mainFrameNo;
    const ctx = canvas();
    const W = ctx.canvas?.width ?? 240; const H = ctx.canvas?.height ?? 400;
    const anim = mainMenuCtl.anim ?? createRoP3MainMenuAnim(mainSel, titleCtl.state.titleCell);
    const maxFrame = (key, action) => getMaxFrame3(art.sprites[key], action, 0);
    const fallbackTexts = (bank, id) => {
      const name = bank === 5 ? 't/T_MAINM' : 't/T_SYS';
      return contentJson?.textBanks?.[name]?.entries?.[id] ?? null;
    };
    const plan = describeRoP3StartConfirmNative({
      kind, mainSel, yesNoSel, bgCell: anim.bgCell, frame: frameNo,
      paper: startCtl.paper, cm: startCtl.cm, texts: typeof texts === 'function' ? texts : fallbackTexts, readData,
      policy: session?.patchPolicy ?? null,
    }, maxFrame, { W, H, CX: W >> 1, CY: H >> 1 });
    mainMenuCtl.anim = { ...anim, bgCell: plan.next.bgCell };
    startCtl.cm = plan.next.cm;
    return paintRoP3MainMenuNative(ctx, plan, art);
  }
  async function paintStartMenu(curSel, mainSel, labels) {
    const art = await ensureStartArt();
    if (!startCtl.paper) openStartMenu();
    const frameNo = mainFrameNo;
    const anim = mainMenuCtl.anim ?? createRoP3MainMenuAnim(mainSel, titleCtl.state.titleCell);
    const maxFrame = (key, action) => getMaxFrame3(art.sprites[key], action, 0);
    const ctx = canvas();
    const W = ctx.canvas?.width ?? 240;
    const H = ctx.canvas?.height ?? 400;
    const plan = describeRoP3StartMenuNative({ curSel, mainSel, bgCell: anim.bgCell, frame: frameNo, paper: startCtl.paper, cm: startCtl.cm },
      maxFrame, labels, { W, H, CX: W >> 1, CY: H >> 1 });
    mainMenuCtl.anim = { ...anim, bgCell: plan.next.bgCell };
    startCtl.cm = plan.next.cm;
    return paintRoP3MainMenuNative(ctx, plan, art);
  }
  // ---- native quit menu (QuitMenu_Render @0x6f8fc) ----
  const quitCtl = { paper: null, cm: { action: 1, cell: 0 }, skipAnim: null };
  function openQuitMenu(fresh = true, { skipAnim } = {}) {
    if (typeof skipAnim === 'function') quitCtl.skipAnim = skipAnim;
    quitCtl.paper = createPaperMachine({ inGame: () => false, skipAnim: quitCtl.skipAnim ?? (() => false) });
    quitCtl.paper.changePaperState(fresh ? 0x11 : 0x11);
    quitCtl.cm = { action: 1, cell: 0 };
  }
  function quitMenuMoved() { quitCtl.cm = { action: 0, cell: 0 }; }
  function quitMenuReady() { return !!quitCtl.paper && quitCtl.paper.paperMot === 0x11; }
  async function paintQuitMenu(yesNoSel = 0, yes = '예', no = '아니오', prompt = '종료하시겠습니까?') {
    const art = await ensureStartArt();
    if (!quitCtl.paper) openQuitMenu();
    const frameNo = mainFrameNo;
    const anim = mainMenuCtl.anim ?? createRoP3MainMenuAnim(0, titleCtl.state.titleCell);
    const maxFrame = (key, action) => getMaxFrame3(art.sprites[key], action, 0);
    const ctx = canvas();
    const W = ctx.canvas?.width ?? 240;
    const H = ctx.canvas?.height ?? 400;
    const plan = describeRoP3QuitMenuNative({
      yesNoSel, bgCell: anim.bgCell, frame: frameNo, paper: quitCtl.paper, cm: quitCtl.cm,
    }, maxFrame, { prompt, yes, no }, { W, H, CX: W >> 1, CY: H >> 1 });
    mainMenuCtl.anim = { ...anim, bgCell: plan.next.bgCell };
    quitCtl.cm = plan.next.cm;
    return paintRoP3MainMenuNative(ctx, plan, art);
  }
  /** Native key routing (Title_KeyPressed @0x3ff44): the key code is NOT
   *  read — the TITLE motion byte picks the arm (titleKeyPress): 0 ->
   *  changeSprMot(1), 1..4 -> changeSprMot(5), else goNextState (exit via
   *  loadWhat 5 only). Returns 'title' while live, 'menu' after the exit. */
  function titleKey(_code) {
    if (titleCtl.loadWhat !== null) return 'loader'; // LoadFrame_SetElementFunc @0x6d6f4: MainFrame_NullKey
    if (splashCtl.phase) return 'splash'; // MainFrame_NullKey
    const r = titleKeyPress(titleCtl.state);
    if (r.event === 'goNext') {
      releaseTitleToMenu();
      return 'loader';
    }
    titleCtl.state = r.state;
    return 'title';
  }
  function titleStatus() {
    return {
      motion: titleCtl.state.motion,
      titleCell: titleCtl.state.titleCell,
      pressMot: titleCtl.state.pressMot,
      pressCell: titleCtl.state.pressCell,
      loadWhat: titleCtl.loadWhat,
    };
  }
  function drainTitleAudio() {
    const out = titleCtl.intents;
    titleCtl.intents = [];
    return out;
  }

  /** First-room render from RoP3's own data (boot oracle). */
  async function paintFirstRoom() {
    const result = await renderRoom();
    setStatus(`검은방 3 — ${currentScene.floor ?? ''} ${currentScene.name ?? ''}`.trim());
    return { ...result, name: currentScene.name, sceneId: currentScene.sceneId };
  }

  /** Loader-frame scene entry: mirror of the RoP2 `enterScene` facade — the VM
   *  owns the map change (GameData_LoadGame -> enter) and the renderer
   *  re-anchors to the target room core. Throws on a busy VM. */
  function enterScene(sceneId) {
    const scene = scenario.byScene.get(sceneId);
    if (!scene) throw new Error(`rop3 boot: unknown scene ${sceneId}`);
    currentScene = scene;
    resetRoomMotion(); // Objects_loadObject re-seeds every placement's cell on map load
    // [P3-C33] This is the LoadFrame lw3 load (drainOpening: new game / restart /
    // gameinit; applyRoP3RunLanding: Continue). GameFrame_loadRes @0x50df4 runs
    // QuickSave_setNoSave(0) (@0x50e80 mov r0,#0; @0x50e84 bl @0x52348) before any
    // script of the run executes (Map_loadMap @0x50e70 only queues the entry event).
    // lw4 map changes (doors, op61, minigame exits: GameFrame_changeLoadRes
    // @0x50d48) never clear it, and they run through the VM's own enterMap, not here.
    session.game.noSave = false;
    session.loadMap(sceneId);
    return scene;
  }

  /** Follow an IN-ENGINE transition (op61 deferred map -> enterMap): re-anchor
   *  the renderer to the VM's current scene. */
  function syncSceneFromVm() {
    const id = session.mapId;
    if (!Number.isInteger(id) || id === currentScene.sceneId) return currentScene;
    const scene = scenario.byScene.get(id);
    if (!scene) throw new Error(`rop3 boot: VM entered unknown scene ${id}`);
    currentScene = scene;
    resetRoomMotion();
    return currentScene;
  }

  /** The RoP3 restart dg_u re-init (native mode 2 @0x4e950: `loadKGameData`
   *  first, then `initDGameData @0x4d87c` frame/map/timer re-init). The host
   *  calls this BEFORE `saves.loadRun({ full: false })` so the kg_h carry-over
   *  lands on a fresh run — never on the dead run's containers. */
  function prepareRestart() {
    if (session.wait !== null || session.funcQueue.length > 0) {
      throw new Error(`rop3 boot: prepareRestart requires an idle VM (wait=${session.wait})`);
    }
    session.enterMap(scenario.firstSceneId);
    currentScene = scenario.byScene.get(scenario.firstSceneId);
    resetRoomMotion();
    return true;
  }

  // ---- dialogue textbox art (i/MGR_GUI manifest rec 82) ------------------
  // The name box (child 16) and next-page marker pair (children 17/18) are the
  // same served bank the select clock reads (`EventMgr_drawDnArrow @0x42204` /
  // `EventMgr_drawNameBox @0x46f88` both Gbm_getGbm on `_cGUIImage`). Loaded
  // once, lazily; a missing record/child fails closed (no invented art).
  let guiArt = null;
  let guiArtPromise = null;
  function ensureGuiArt() {
    if (!guiArtPromise) {
      guiArtPromise = (async () => {
        const record = manifest.recordByName.get(ROP3_TEXTBOX_MARKER.record);
        if (!record) return null;
        const children = await Promise.all((record.imageIds ?? []).map((id) => {
          const image = manifest.imageById.get(id);
          return image ? renderer.loadImage(image.src, image.format) : Promise.resolve(null);
        }));
        guiArt = children;
        return children;
      })().catch(() => null);
    }
    return guiArtPromise;
  }

  // ---- dialogue typing reveal (native _eventManager +0x90..+0x9c family) --
  // [p3-G2] audit dialogue-typewriter-missing. `EventMgr_tickMovie @0x49f40`
  // adds the per-frame step (+0x90) to the revealed count (+0x98) against the
  // clamp (+0x94), and the dwell byte (+0x80) counts down ONLY once the page
  // is fully revealed (@0x49f54-@0x49f68 subge/strge in the ge arm). The
  // cursor write itself is `EventMgr_setCurLineLength @0x482f4-@0x48314`:
  // `bl @0x6343c` advances exactly one printable glyph per call and
  // `str r0,[em,#0x98]` stores it (clamp @0x482b0-4 strgt +0x9c).
  // `EventMgr_isProceedTalk @0x417bc` = (+0x98 < +0x9c) gates BOTH the
  // revealed-prefix paint (@0x47570) and the marker arm (@0x475d4: typing ->
  // no blink arrow; fully revealed -> `bl EventMgr_drawDnArrow @0x42204
  // @0x478b4`). The instant arms @0x482c0-@0x482dc: opcode byte == 0x36 (54)
  // OR the op59 prep flag (+0xbc) -> +0x98 = +0x9c on the first tick. OK-to-
  // complete: `EventMgr_keyPressedInTextBox @0x48c44-@0x48c90` — while
  // isProceedTalk the FIRST OK jumps +0x98 to +0x9c (@0x48c88 ldr r3,[r4,#0x9c]
  // / @0x48c8c str r3,[r4,#0x98]) and RETURNS (pop @0x48c90): the page is
  // drained, never turned. The tap itself stands in src/app.js (NOT owned
  // here); completeDialogueReveal() below is the boot-side arm it calls.
  // [rop3-parity-dialogue] the LIVE box is the native machine itself
  // (src/render/rop3/textbox.js, replayed frame-by-frame against the guest by
  // tests/rop3-parity-dialogue.test.js): one EventMgr frame per paint —
  // tickTextBox @0x48384 (one glyph, a word under '1, one glyph per 5
  // frames under '2), the pause char stops typing until an OK, '#N/'N
  // controls are consumed, and EVERY OK goes through
  // EventMgr_keyPressedInTextBox @0x48c0c (unpause / complete / page / close).
  // The counted dwell (+0x80) stays the VM's (vm-rop3 tick); the box reports
  // the whole-string reveal to it through dialogueRevealProbe.
  // [rop3-parity-faces] the MainFrame counter the face cells read (faces.js)
  const evtClock = createRoP3EvtClock();
  function stepEvtClock() {
    const seq = session.textBoxInitSeq | 0;
    if (evtClock.seq !== null && evtClock.seq !== seq) rop3EvtClockInitTextBox(evtClock); // initTemp at the event end
    evtClock.seq = seq;
    evtClock.frames = (evtClock.frames | 0) + 1;
    return rop3EvtClockStep(evtClock);
  }
  /** MainFrame_Process @0x6e4d8 of an owner frame that draws no EventMgr room: the in-game
   *  GameMenu over a parked select (GameMenu_Close @0x56724 -> EventMgr_OnMsgEvent @0x41f54
   *  resets nothing). Every such timer callback steps the SAME word the select prompt's
   *  EventMgr_drawDnArrow @0x42214 reads, so the blink phase keeps counting through the menu. */
  function stepOwnerFrame() { return stepEvtClock(); }
  // ORIGINAL-BUG P3-S01-R2-V02: EventMgr_initGlobal @0x4c4d8 zeroes previous speaker byte so speaker 0 on cold continue keeps right side (0)
  const dialogueBox = { owner: null, tb: null, lastKey: null, instant: false, fullNext: false, nameTag: null, pdir: { last: null, side: 0 }, fresh: false, lastFrameId: -1, faceDraws: [], textStepped: false };
  // S09-V01: Native EventMgr_KeyPressed runs initBattleTextBox @0x48b10 on battle skip (# key)
  session._onInitBattleTextBox = () => {
    rop3EvtClockInitTextBox(evtClock);
    evtClock.seq = session.textBoxInitSeq | 0;
    if (dialogueBox.tb) {
      dialogueBox.tb.cursor = 0;
      dialogueBox.tb.pageStart = 0;
      dialogueBox.tb.dwell = -1;
    }
  };
  /** The dialogue that owns the live EventMgr textbox: a dialogue wait, or
   *  an op89/90 select wait — setSelect @0x43368 setTextBox(op[2], 0) and
   *  tickMovie's select arm @0x4a0a8-0x4a0b4 types the question every frame
   *  while the bar is up (EventMgr_Render @0x4c284 drawText then
   *  drawSelect); keys go to the select, the textbox only types. */
  function liveTextOwner() {
    if (session.wait === 'dialogue') return session.dialogue;
    if (session.wait === 'select' && (session.select?.opcode === 89 || session.select?.opcode === 90)) return session.dialogue ?? null;
    // [P3-C46] op59's automatic box: EventMgr_Render draws the textbox whenever
    // isTalkState ([em+0x86] != -1 @0x417a4) after tickEvent (@0x4c15c -> drawText
    // @0x4c284), whatever wait owns the frame — never while the skip byte holds the
    // frame (@0x4c034/@0x4c03c).
    if (session.autoText && session.skipping !== true) return session.autoText;
    return null;
  }
  function liveDialogueBox() {
    const live = liveTextOwner();
    if (!live || typeof live.rawText !== 'string' || live.rawText.length === 0) return null;
    if (dialogueBox.owner !== live) {
      lastDialogueAdvanceToken = null;
      const ctxW = renderer?.ctx?.canvas?.width ?? LOGICAL_WIDTH;
      const ctxH = renderer?.ctx?.canvas?.height ?? LOGICAL_HEIGHT;
      const op = Number.isInteger(live.opcode) ? live.opcode : null;
      const mode = Number.isInteger(live.mode) ? live.mode : 0;
      const textAuto = (Number.isInteger(session.game?.textAuto) ? session.game.textAuto : 0) !== 0;
      // [em+0xb8]: 5 for 48/54/59, the screen for 60, 2 for the solo battle box (@0x4a298)
      const maxLines = op === 48 || op === 54 || op === 59 ? 5 : (op === 60 ? Math.trunc((ctxH - 0x13) / 18) : (op === 45 ? 2 : 3));
      dialogueBox.owner = live;
      resolveColdSpeakerPdir(dialogueBox.pdir, session?.patchPolicy ?? null);
      applyLiveSpeakerTag(dialogueBox, op, session);
      const prevTb = dialogueBox.tb;
      if (prevTb && dialogueBox.lastKey !== 'close' && dialogueBox.lastFrameId === (evtClock.frames | 0) - 1) {
        rop3EvtClockInitTextBox(evtClock, prevTb.pageLen);
      }
      dialogueBox.tb = openLiveTextBox({ live, op, mode, maxLines, textAuto, ctxW, stalePageLen: evtClock.stalePageLen, session });
      dialogueBox.lastKey = null;
      // first Render precedes the first tickMovie (EventMgr_tickEvent @0x4bf08) — except
      // op59, whose own arm runs setCurLineLength (@0x4af9c): the auto arm (@0x482c8-
      // @0x482dc) reveals the page before that frame's Render.
      dialogueBox.fresh = live !== session.autoText;
      dialogueBox.faceDraws = [];
      dialogueBox.textStepped = false;
      dialogueBox.instant = session.skipping === true || dialogueBox.fullNext; // static capture: the first page fully typed
      dialogueBox.fullNext = false;
    }
    return dialogueBox.tb;
  }
  /** tickMovie @0x49d48 counted arm (@0x49f18): tickTextBox/setCurLineLength
   *  runs FIRST (@0x49f34), then the same frame compares the newly updated
   *  +0x90 + +0x98 against +0x94 (@0x49f40-0x49f50), decrements [em+0x80]
   *  (@0x49f5c) and resumes when it reaches 0 — so the frame that reveals the
   *  last byte also consumes its first hold tick. The VM's counted-dialogue
   *  arm calls this through `session.dialogueRevealStep` BEFORE polling the
   *  completion probe; the same frame's paint then only builds the draw state
   *  (tickDialogueReveal sees `textStepped`). */
  function stepDialogueTextReveal(options) {
    if (options?.consumeOnly) {
      dialogueBox.textStepped = false;
      return true;
    }
    const tb = liveDialogueBox();
    if (!tb) return false;
    if (dialogueBox.fresh) return false; // the box's first Render precedes its first tickMovie
    const st = session.faces3 ?? null;
    const battle = Boolean(st?.bt?.e74);
    const r = rop3TextBoxTick(tb);
    if (st && !battle) {
      for (const v of r.looks ?? []) rop3FaceTalkerMotion(st, v); // setTalkerMotion @0x417ec
      if (r.pauseHit) rop3FacePause(st, true); // PauseText(1) @0x41aac
    }
    if (dialogueBox.instant && tb.cursor < tb.pageLen) tb.cursor = tb.pageLen;
    const consume = options === true || options?.consume === true;
    dialogueBox.textStepped = !consume;
    return true;
  }
  /** One EventMgr frame of the live box (no paint). */
  function tickDialogueReveal() {
    const tb = liveDialogueBox();
    if (!tb) return false;
    const before = `${tb.pageStart}:${tb.cursor}:${tb.pauseState}`;
    const live = session.dialogue;
    const st = session.faces3 ?? null;
    const battle = Boolean(st?.bt?.e74); // [em+0x74] boxes: drawBattleFace, no PauseText face arm
    const frame = evtClock.n; // stepped by the frame's room paint (MainFrame_Process)
    dialogueBox.lastFrameId = evtClock.frames | 0;
    dialogueBox.faceDraws = [];
    dialogueBox.battleDraws = null;
    // drawText @0x48874: drawNormalFace (op49/50, [em+0xbd] != 0xff) runs
    // BEFORE drawTextFrame's walk (tests/rop3-parity-faces.test.js).
    const drawFaces = (t) => {
      if (st && battle) { dialogueBox.battleDraws = battleFrameDraws({ frame, tb: t, talking: true }); return; }
      if (st && !battle && (t.op === 49 || t.op === 50) && live?.face && (live.face.a & 0xff) !== 0xff) {
        dialogueBox.faceDraws = rop3FaceDraw(st, {
          frame, cy: (renderer?.ctx?.canvas?.height ?? LOGICAL_HEIGHT) >> 1, speaker: live.face.a & 0xff,
          typing: t.cursor < t.pageLen, paused: t.pauseState === 1, speed: t.speed, speedCount: t.speedCount,
          talkSpeed2: ROP3_TALK_SPEED[2], maxFrame: faceMaxFrame,
        });
      }
    };
    if (dialogueBox.fresh) {
      // the box's first Render: no tickMovie yet — cursor 0 against the stale +0x9c
      dialogueBox.fresh = false;
      const t0 = { op: tb.op, cursor: 0, pageLen: evtClock.stalePageLen, pauseState: tb.pauseState, speed: tb.speed, speedCount: tb.speedCount, pageStart: 0, width: tb.width, cells: tb.cells, pauseSkip: tb.pauseSkip };
      drawFaces(t0);
      dialogueBox.view = t0;
      if (!dialogueBox.instant) return true;
    }
    dialogueBox.view = null;
    if (dialogueBox.textStepped) {
      // this frame's tickTextBox already ran in the VM's counted-dialogue arm
      dialogueBox.textStepped = false;
      drawFaces(tb);
    } else {
      const r = rop3TextBoxTick(tb, { beforeDraw: drawFaces });
      if (st && !battle) {
        for (const v of r.looks ?? []) rop3FaceTalkerMotion(st, v); // setTalkerMotion @0x417ec
        if (r.pauseHit) rop3FacePause(st, true); // PauseText(1) @0x41aac
      }
      if (dialogueBox.instant && tb.cursor < tb.pageLen) tb.cursor = tb.pageLen;
    }
    return before !== `${tb.pageStart}:${tb.cursor}:${tb.pauseState}`;
  }
  /** One OK through EventMgr_keyPressedInTextBox @0x48c0c. Returns 'reveal'
   *  for every OK the box consumes (unpause / complete / page turn / dwell
   *  lock) and 'close' when the string is done (the host then advances the
   *  VM); null when no live box. */
  function completeDialogueReveal() {
    const tb = liveDialogueBox();
    if (!tb) return null;
    if (Number.isInteger(session.dialogue?.dwell) && session.dialogue.dwell > 0) { dialogueBox.lastKey = 'ignored'; return 'reveal'; }
    // ORIGINAL-BUG S10-05: setSelectOkKey @0x48d54 tail-calls keyPressedInTextBox
    // without eagerly measuring: cursor jumps to cached +0x9c, and unmeasured guard holds.
    // ORIGINAL-BUG P3-S05-18: EventMgr_initTextBox @0x48b8c and setTextBox @0x41c70 retain stale +0x9c until tickTextBox, so a first-frame OK (@0x48c0c) reveals the previous box's byte count and ignores a second OK while unmeasured (@0x48c94).
    const k = rop3TextBoxKey(tb);
    dialogueBox.lastKey = k;
    if (k === 'close') {
      lastDialogueAdvanceToken = null;
      rop3EvtClockInitTextBox(evtClock, tb.pageLen); // keyPressedInTextBox @0x48c84 -> initTextBox
    }
    // PauseText(0) @0x41ae0/@0x41af8 copies +0xc0 onto +0xc1 only when battle flag +0x74 is 0.
    if (k === 'unpause' && session.faces3 && !session.faces3.bt?.e74) rop3FacePause(session.faces3, false);
    return k === 'close' ? 'close' : 'reveal';
  }
  // [S10-05] EventMgr_setSelectOkKey @0x48d54 tail-calls the SAME
  // keyPressedInTextBox @0x48c0c for an op89/90 answer: the live prompt box is
  // the EventMgr textbox this closure owns, so the VM's select commit runs
  // this exact OK (reveal / page / initTextBox close) before the row fade.
  session.selectOkTextAction = () => completeDialogueReveal();
  // the counted dwell (vm-rop3, tickMovie @0x49f54) drains once the WHOLE
  // string is typed: +0x90 + +0x98 >= +0x94.
  session.dialogueRevealProbe = () => {
    const tb = dialogueBox.owner === session.dialogue ? dialogueBox.tb : null;
    return tb !== null && tb.pageStart + tb.cursor >= tb.total;
  };
  // tickMovie @0x49f34: the counted arm advances setCurLineLength BEFORE it
  // reads the reveal/dwell, so the VM must step the live box first.
  session.dialogueRevealStep = stepDialogueTextReveal;

  /** EventMgr_setSelectOkKey @0x48d3c-@0x48d54: an op89/90 select OK runs
   *  EventMgr_keyPressedInTextBox @0x48c0c on the PROMPT box (setTextBox
   *  @0x43368, typed by tickMovie's select arm @0x4a0a8). Returns the native
   *  verdict: 'close' is the initTextBox arm that zeroes MainFrame[0]
   *  (@0x48bd4-@0x48bdc); reveal/page/unpause/ignored leave it untouched. */
  session.selectPromptOkKey = () => {
    if (session.wait !== 'select'
      || (session.select?.opcode !== 89 && session.select?.opcode !== 90)) return null;
    const tb = liveDialogueBox();
    if (!tb) return null;
    if (Number.isInteger(session.dialogue?.dwell) && session.dialogue.dwell > 0) {
      dialogueBox.lastKey = 'ignored';
      return 'ignored';
    }
    const k = rop3TextBoxKey(tb);
    dialogueBox.lastKey = k;
    if (k === 'close') rop3EvtClockInitTextBox(evtClock, tb.pageLen);
    return k;
  };
  /** The op52/56 speaker byte when it names a character through
   *  ItemData_getCharName (EventMgr_drawNameBox @0x472a0: id <= 0x63, not the
   *  0x33..0x3a / 0x3d Text_getText(3, ...) rows); null otherwise. */
  function dialogueNameId() {
    const tag = dialogueBox.owner === session.dialogue ? dialogueBox.nameTag : null;
    if (!tag) return null;
    const id = tag.id;
    if (id > 0x63 || id === 0x3d || (id >= 0x33 && id <= 0x3a)) return null;
    return id;
  }
  /** Observation-only reveal snapshot (tests + the band audit lane). */
  function dialogueRevealState() {
    const tb = dialogueBox.owner === session.dialogue ? dialogueBox.tb : null;
    return {
      armed: tb !== null,
      page: tb?.page ?? 0,
      pageStart: tb?.pageStart ?? 0,
      cursor: tb?.cursor ?? 0,
      glyphs: tb?.pageLen ?? 0,
      instant: tb ? (tb.op === 54 || tb.textAuto || dialogueBox.instant) : false,
      complete: tb === null || tb.cursor >= tb.pageLen,
      paused: tb?.pauseState === 1,
      speed: tb?.speed ?? 0,
      motion: tb?.motion ?? null,
      lastKey: dialogueBox.lastKey,
    };
  }

  /** The live room SHOW rect for the mode-3/5..8 box arms — Map_getShowY
   *  @0x72378 (+0xa) / Map_getShowH @0x723c0 (+0xe) / Map_getShowX @0x72354 /
   *  Map_getShowW @0x7239c read the map record; the port twin is
   *  `rop3RoomViewRect` over the room's own bg dims and the live LCD. */
  function roomShowRect(lcdW, lcdH) {
    try {
      const image = imageDimensions.get(currentScene.imageId); // the native loaded size (rop3MapImageDims)
      if (!image || !Number.isInteger(image.w) || !Number.isInteger(image.h)) return null;
      const v = rop3RoomViewRect(image.w, image.h, lcdW, lcdH);
      return { x: v.showX, y: v.showY, w: v.showW, h: v.showH };
    } catch {
      return null;
    }
  }

  /** EventMgr_drawNameBox @0x46f88 through `rop3NameBoxPlan`
   *  (src/render/rop3/faces.js, Unicorn-proven over every face chunk —
   *  tests/rop3-parity-faces.test.js): GUI child 0x10 at y = boxY + 3 - H,
   *  side 1 MIRRORED (DM_DrawEffect mode 8) at x = 0, side 0 plain at
   *  lcdW - W; the name (ItemData_getCharName / Text_getText(3, n), resolved by
   *  the host's `nameOf(source)`) outlined 0x36342c at y + 5, left-anchored at
   *  8 or right-anchored at lcdW - 8, 0xb59b5b for the current player. */
  function paintNameBox(ctx, args, { boxY, lcdW, nameOf = null, fallbackName = null }) {
    if (!args) return null;
    if (!guiArt) { void ensureGuiArt(); return null; }
    const art = guiArt[0x10];
    if (!art) return null;
    const plan = rop3NameBoxPlan({ ...args, boxY, lcdW, artW: art.width || 77, artH: art.height || 22, heroChar: session.game?.heroChar ?? -1 });
    if (plan.art.mirror) {
      ctx.save();
      ctx.translate(plan.art.x + (art.width || 77), plan.art.y);
      ctx.scale(-1, 1);
      ctx.drawImage(art, 0, 0);
      ctx.restore();
    } else {
      ctx.drawImage(art, plan.art.x, plan.art.y);
    }
    const t = plan.text;
    const name = typeof nameOf === 'function' ? nameOf(t.source) : fallbackName;
    let drawn = 0;
    if (fontRenderable && typeof name === 'string' && name) {
      const cells = rop3OpenTextBox({ raw: name, width: lcdW }).cells;
      const walk = rop3DrawWalk(cells, { width: 1000, anchor: t.anchor, x: t.x, y: t.y, pauseSkip: 0x7f, baseColor: rop3Css565(`#${t.color.toString(16).padStart(6, '0')}`), colorEscapes: false });
      rop3DrawOutlineGlyphs(ctx, glyphFont, walk.glyphs, rop3Css565(`#${t.outline.toString(16).padStart(6, '0')}`), rop3Css565);
      drawn = walk.glyphs.length;
    }
    return { x: plan.art.x, y: plan.art.y, side: args.side, mirror: plan.art.mirror, id: args.id, source: t.source, drawn };
  }

  /** op57 text popup frame + texts (describeRoP3TextPopupDraw); the arrow is
   *  the textbox plan's mode-4 marker (drawn by paintDialogue). */
  function paintTextPopup(ctx, { lcdW, lcdH, title, body }) {
    if (!guiArt) { void ensureGuiArt(); return null; }
    const frame = guiArt[0x16] ?? null;
    const plan = describeRoP3TextPopupDraw({ lcdW, lcdH, frameW: frame?.width ?? 120, frameH: frame?.height ?? 30, title, body });
    let drawn = 0;
    for (const c of plan.calls) {
      if (c[0] === 'gmEffect' && frame) {
        const [l, t] = applyAnchor(c[1], c[2], frame.width, frame.height, 0x12);
        const mode = c[4]; const angle = c[5];
        const sx = mode === 8 || angle === 180 ? -1 : 1;
        const sy = mode === 4 || angle === 180 ? -1 : 1;
        ctx.save();
        ctx.translate(Math.round(l) + (sx < 0 ? frame.width : 0), Math.round(t) + (sy < 0 ? frame.height : 0));
        ctx.scale(sx, sy);
        ctx.drawImage(frame, 0, 0);
        ctx.restore();
        drawn += 1;
      } else if (c[0] === 'fill') {
        dmFillRectRGB(ctx, c[1], c[2], c[3], c[4], c[5]);
        drawn += 1;
      }
    }
    if (fontRenderable) {
      const hex = (v) => `#${v.toString(16).padStart(6, '0')}`;
      for (const tx of plan.texts) {
        if (typeof tx.text !== 'string' || !tx.text) continue;
        // HF_DrawItemTextOutlineH2 @0x6628c clears _applyColorChange: escapes draw as glyphs
        const walk = rop3DrawWalk(rop3OpenTextBox({ raw: tx.text, width: tx.width }).cells, { x: tx.x, y: tx.y, width: tx.width, anchor: tx.anchor, pauseSkip: 0x7f, baseColor: rop3Css565(hex(tx.rgb)), colorEscapes: false });
        rop3DrawOutlineGlyphs(ctx, glyphFont, walk.glyphs, rop3Css565(hex(tx.outline)), rop3Css565);
        drawn += walk.glyphs.length;
      }
    }
    return { drawn, y0: plan.y0 };
  }

  // ---- argument battle (src/render/rop3/battle.js, Unicorn-replayed) -----
  let battleArt = null;
  let battleArtPromise = null;
  function ensureBattleArt() {
    if (!battleArtPromise) {
      battleArtPromise = (async () => {
        const children = roomContainerChildren(ROP3_BATTLE_IMG);
        const imgs = await Promise.all(children.map((meta) => surfaceOf(meta)));
        battleArt = imgs.length ? { imgs, dims: children.map((c) => ({ w: c.width, h: c.height })) } : null;
        return battleArt;
      })().catch(() => null);
    }
    return battleArtPromise;
  }
  /** First-battle-paint staging gate (S16-UNREL follow-up): EventMgr_battleStart
   *  @0x4a0ec creates the i/MGR_BATTLE bank synchronously (Gbm_CreateGbmData
   *  @0x5a7ac via @0x4a118, once — @0x4a108 skips a resident bank), so the
   *  guest's first battle dialogue/select frame always paints with resident
   *  art. Boot stays narrow (only s/SPR_CM_EFF + i/MGR_CM_EFF are awaited, see
   *  below); the browser fetch settles HERE, at the battle-entry /
   *  first-paint boundary, before the host commits that frame or advances its
   *  draw state. Resolves true when the caller may paint: no battle owns the
   *  frame (nothing staged, nothing loaded), the bank settled, or the load
   *  failed closed like any unstaged art. Resolves false when the owner
   *  retired during the load window (the wait, the live dialogue, or the
   *  battle box kind moved on, or `isCurrent` retired): the caller must paint
   *  nothing (paintQuickMenu's isCurrent gate parity). */
  async function prepareBattleArt({ isCurrent = null } = {}) {
    const st = session.faces3;
    if (!st?.bt || !(st.bt.e74 || st.bt.e75)) return true;
    const wait = session.wait ?? null;
    const owner = session.dialogue ?? null;
    const bt = st.bt;
    const kind = bt.e76;
    await ensureBattleArt();
    if (typeof isCurrent === 'function' && isCurrent() === false) return false;
    const now = session.faces3;
    if ((session.wait ?? null) !== wait) return false;
    if ((session.dialogue ?? null) !== owner) return false;
    if (!now?.bt || now.bt !== bt || !(now.bt.e74 || now.bt.e75) || now.bt.e76 !== kind) return false;
    return true;
  }
  /** One drawText (drawBattleFace @0x47b88) + drawBattleSelect @0x4949c frame
   *  of the live battle as the guest's call list. */
  function battleFrameDraws({ frame, tb = null, talking = false }) {
    const st = session.faces3;
    if (!st?.bt) return [];
    const lcdW = renderer?.ctx?.canvas?.width ?? LOGICAL_WIDTH;
    const lcdH = renderer?.ctx?.canvas?.height ?? LOGICAL_HEIGHT;
    const show = roomShowRect(lcdW, lcdH) ?? { x: 0, y: 0, w: lcdW, h: lcdH };
    if (!battleArt) void ensureBattleArt();
    const env = {
      frame, cx: lcdW >> 1, cy: lcdH >> 1, lcdW, lcdH, show: { y: show.y, h: show.h },
      gbm: battleArt?.dims ?? [{ w: 74, h: 83 }, { w: 23, h: 65 }], maxFrame: faceMaxFrame, heroChar: session.game?.heroChar ?? -1,
    };
    const out = [];
    if (st.bt.e74) {
      const y = st.bt.mode === 9 ? (lcdH >> 1) - 0x5d : lcdH - 0x4b; // drawText @0x489c0 / default arm
      out.push(...rop3BattleFace(st, {
        ...env, y, talking, typing: tb ? tb.cursor < tb.pageLen : false, paused: tb ? tb.pauseState === 1 : false,
        cursor: tb ? tb.cursor : 0, start: tb ? tb.pageStart : 0, width: tb ? tb.width : 0,
      }));
    }
    if (st.bt.e75) {
      // EventMgr_Render @0x4c174 branches to drawBattleSelect @0x4949c while
      // +0x75 is set. That draws the listener (@0x49564), the speaker
      // (@0x495e0) and the gradient (@0x49618), then tails to drawSelect
      // @0x49624. Phase 8's close arm @0x49450-@0x49468 clears +0x75 only
      // after those draws (S10-07 + S14-02).
      out.push(...rop3BattleSelectDraw(st, env));
      if (session.select && session.select.closePhase === 8) st.bt.e75 = 0;
    }
    return out.map((c) => (c[0] === 'btext' && tb ? [...c, tb] : c));
  }
  /** Paint a battle call list in order (faces via the face sprites, the
   *  i/MGR_BATTLE effects + fills through the proven minigame 565 leaves,
   *  the tag + the typed line through the HF outline glyphs). */
  function paintBattleDraws(ctx, draws, { nameOf = null } = {}) {
    const lcdW = ctx.canvas?.width ?? LOGICAL_WIDTH;
    const audit = { drawn: 0, missing: [] };
    let group = [];
    const flush = () => {
      if (!group.length) return;
      paintRoP3Minigame(ctx, { slot: -1, family: 'battle', popup: 0, draws: group }, { images: { [ROP3_BATTLE_IMG]: battleArt?.imgs ?? [] } }, { batch: false });
      group = [];
    };
    for (const c of draws) {
      if (c[0] === 'gm') { group.push({ k: 'eff', src: ROP3_BATTLE_IMG, c: c[3], x: c[1], y: c[2], mir: c[4], rot: c[5], sx: c[6], sy: c[7], blend: c[8], alpha255: c[9], q: 5, anchor: c[10] }); continue; }
      if (c[0] === 'fill') { group.push({ k: 'fill', x: c[1], y: c[2], w: c[3], h: c[4], rgb: c[5] }); continue; }
      if (c[0] === 'fillA') { group.push({ k: 'fillA', x: c[1], y: c[2], w: c[3], h: c[4], alphaPct: c[5], rgb: c[6] }); continue; }
      if (c[0] === 'blend') { group.push({ k: 'blendFill', x: c[1], y: c[2], w: c[3], h: c[4], mode: c[5], rgb: c[6] }); continue; }
      flush();
      if (c[0] === 'sp') {
        const r = paintFaces(ctx, [{ kind: 'sprite', face: c[1], action: c[2], x: c[4], y: c[5], ret: c[7] }], lcdW);
        audit.drawn += r.drawn;
        audit.missing.push(...r.missing);
      } else if (c[0] === 'nbEff') {
        const art = guiArt?.[0x10];
        if (!art) { void ensureGuiArt(); audit.missing.push('i/MGR_GUI[0x10]'); continue; }
        const [l, t] = applyAnchor(c[1], c[2], art.width, art.height, 0x12);
        const rot = c[5] === 180;
        const vflip = c[4] === 4;
        ctx.save();
        ctx.translate(Math.round(l) + (rot ? art.width : 0), Math.round(t) + (rot || vflip ? art.height : 0));
        ctx.scale(rot ? -1 : 1, rot || vflip ? -1 : 1);
        ctx.drawImage(art, 0, 0);
        ctx.restore();
      } else if (c[0] === 'nbText' && fontRenderable) {
        const name = typeof nameOf === 'function' ? nameOf(c[3]) : null;
        if (typeof name !== 'string' || !name) { audit.missing.push('battle name'); continue; }
        const walk = rop3DrawWalk(rop3OpenTextBox({ raw: name, width: lcdW }).cells, { width: 1000, anchor: c[5], x: c[1], y: c[2], pauseSkip: 0x7f, baseColor: rop3Css565(`#${c[7].toString(16).padStart(6, '0')}`), colorEscapes: false });
        rop3DrawOutlineGlyphs(ctx, glyphFont, walk.glyphs, rop3Css565('#36342c'), rop3Css565);
      } else if (c[0] === 'btext' && fontRenderable && c[9]) {
        // HF_DrawItemTextOutlineH2ForPanicR: [start, end) of the live string, outline 0x111111
        const tb = c[9];
        // (colour escapes stay live in the ForPanicR walk — framebuffer-proven, tests/rop3-parity-acquire)
        const walk = rop3DrawWalk(tb.cells, { start: c[4], end: c[5], width: c[3], anchor: 0, x: c[1], y: c[2], pauseSkip: tb.pauseSkip, baseColor: rop3Css565('#c7c1b8'), colorEscapes: true });
        rop3DrawOutlineGlyphs(ctx, glyphFont, walk.glyphs, rop3Css565('#111111'), rop3Css565);
      }
    }
    flush();
    return audit;
  }
  /** '#' during a battle box: EventMgr_initBattleTextBox @0x48b10 clears the
   *  cursor (+0x98), page start (+0x90), total (+0x94), line count (+0xa4),
   *  page (+0xd4) and the measured byte (+0x8c). It keeps +0x9c and +0xd8.
   *  textId and MainFrame[0] are cleared by setSkipEvent before this runs.
   *  Do not bump textBoxInitSeq: that reset belongs to initTextBox @0x48b8c,
   *  which the 44/45 movieSkip arm does not call. */
  session.prepareBattleSkip = () => {
    const tb = dialogueBox.tb;
    if (tb) {
      tb.cursor = 0;
      tb.pageStart = 0;
      tb.total = 0;
      tb.totalLines = 0;
      tb.page = 0;
      tb.measured = false;
      tb.dwell = -1;
    }
    rop3EvtClockInitTextBox(evtClock);
  };
  /** EventMgr_movieSkip opcodes 44/45 @0x49b6c bl EventMgr_drawText @0x48874.
   *  +0x74 bypasses the talk-state gate, so drawBattleFace runs with textId
   *  already -1 while +0x75 is still 0. tick() has already run
   *  MainFrame_Process, so _mainFrameCount is the frame this draw sees.
   *  The draw runs INSIDE tickEvent, before the pump continues: the face is
   *  still loaded here, while the following script (op46 battleEnd @0x48a80
   *  releaseAllFaceData) unloads it. Paint now, while every resource the
   *  native draw reads still belongs to it; the post-tick consumer only
   *  drains the recorded audit. The skip draw carries no name entries
   *  (textId is already -1, so the battle text is skipped). */
  session.drawBattleMovieSkip = () => {
    const st = session.faces3;
    if (!st?.bt?.e74 || st.bt.e75) return;
    const frame = session._mainFrameCount | 0;
    const draws = battleFrameDraws({
      frame,
      tb: dialogueBox.tb,
      talking: (session.dialogue?.textId ?? -1) >= 0,
    });
    try {
      dialogueBox.battleSkipAudit = paintBattleDraws(canvas(), draws, { nameOf: null });
      dialogueBox.battleSkipError = null;
    } catch (error) {
      dialogueBox.battleSkipAudit = null;
      dialogueBox.battleSkipError = error;
    }
    dialogueBox.battleSkipDraws = null;
  };
  /** Drain the audit of the movieSkip draw painted above. EventMgr_movieSkip
   *  @0x49b6c drew INSIDE tickEvent, before EventMgr_Render's own drawText
   *  @0x4c284 / drawBattleSelect @0x4c368 of the same frame; nothing is
   *  painted here (the draw already stepped the face cell in
   *  drawBattleMovieSkip). A stashed paint error is rethrown so the host
   *  keeps routing it to the battle error cell, exactly as when this
   *  consumer painted. */
  session.paintBattleMovieSkip = () => {
    const error = dialogueBox.battleSkipError ?? null;
    const audit = dialogueBox.battleSkipAudit ?? null;
    dialogueBox.battleSkipError = null;
    dialogueBox.battleSkipAudit = null;
    if (error) throw error;
    return audit;
  };
  /** A battle frame outside a live text box (the op87/88 battle select, the
   *  frames between boxes): Render @0x4c150 still runs drawText while +0x74
   *  and drawBattleSelect while +0x75. */
  function paintBattleFrame({ nameOf = null } = {}) {
    const st = session.faces3;
    if (!st?.bt || !(st.bt.e74 || st.bt.e75)) return null;
    return paintBattleDraws(canvas(), battleFrameDraws({ frame: evtClock.n }), { nameOf });
  }

  // ---- select check sprite (MenuFrame_drawCMEff @0x78a98, slot 0) ---------
  // _cEffSprMot[0] = {action, cell}: setSelect @0x432e4 changeCMCursorEff(0, 9),
  // an up/down key @0x496e4 changeCMCursorEff(0, 8); every drawn frame
  // SP_drawSprite(s/SPR_CM_EFF, action, 0, cell, x, y, flags) stores the
  // returned cell and steps it while SP_getMaxFrame > cell (no loop).
  const selectCm = { id: null, reqId: null, action: 9, cell: 0, lastDrawnCell: null };
  let cmArt = null;
  let cmArtPromise = null;
  function ensureCmArt() {
    if (!cmArtPromise) {
      cmArtPromise = (async () => {
        const rec = world3Record('s/SPR_CM_EFF');
        const children = roomContainerChildren('i/MGR_CM_EFF');
        const surfaces = await Promise.all(children.map((meta) => surfaceOf(meta)));
        cmArt = rec && children.length ? { rec, children, surfaces } : null;
        return cmArt;
      })().catch(() => null);
    }
    return cmArtPromise;
  }
  function selectCmEff(action) {
    selectCm.action = action;
    selectCm.cell = 0;
    selectCm.lastDrawnCell = null;
    // [S14-05] Remember which choice this request belongs to: setSelect
    // @0x432d4-0x432e4 initializes action 9 at the OPEN, then the first
    // up/down requests action 8 at 0x496dc-0x496e4 BEFORE the none->row0
    // store @0x4984c. The draw-time open reset must not overwrite a request
    // already made for the new choice id.
    selectCm.reqId = session.select?.id ?? null;
  }
  function drawSelectCMEff(ctx, { x, y, dir = 0, flags = 0x12, advance = true } = {}) {
    const sid = session.select?.id ?? null;
    if (sid !== selectCm.id) {
      selectCm.id = sid;
      if (selectCm.reqId !== sid) selectCmEff(9); // EventMgr_setSelect @0x432e4
    }
    if (!cmArt) { void ensureCmArt(); return null; }
    const cellToDraw = (!advance && selectCm.lastDrawnCell !== null) ? selectCm.lastDrawnCell : selectCm.cell;
    const cell = drawSpriteCell3(cmArt.rec, containerImages3(cmArt.children), { action: selectCm.action, dir, cell: cellToDraw, x, y, flags, firstFrame: false });
    for (const part of cell.parts) {
      const surface = cmArt.surfaces[part.child];
      if (!surface || !Number.isInteger(part.left) || !Number.isInteger(part.top)) continue;
      if (part.op === 'drawEffect') paintWidePartOp(ctx, { ...part, leaf565: ROP3_LEAF565 }, surface, undefined, 'room');
      else if (part.op === 'drawImageMirror') {
        ctx.save();
        if (part.mode === 4) { ctx.translate(part.left, part.top + surface.height); ctx.scale(1, -1); } else { ctx.translate(part.left + surface.width, part.top); ctx.scale(-1, 1); }
        ctx.drawImage(surface, 0, 0);
        ctx.restore();
      } else ctx.drawImage(surface, part.left, part.top);
    }
    if (advance) {
      selectCm.lastDrawnCell = cell.drawnCell ?? 0;
      selectCm.cell = selectCm.lastDrawnCell;
      if (getMaxFrame3(cmArt.rec, selectCm.action, 0) > selectCm.cell) selectCm.cell = (selectCm.cell + 1) & 0xff;
    } else if (selectCm.lastDrawnCell === null) {
      selectCm.lastDrawnCell = cell.drawnCell ?? 0;
    }
    return { action: selectCm.action, cell: cell.drawnCell };
  }

  // ---- op49/50 faces (EventMgr_drawNormalFace @0x48494) -------------------
  // s/SPR_CH_nn + i/MGR_CH_nn (EventMgr_loadFace @0x43aac); the palette is
  // DM_ChangeHSB(0, 0, level)'d by setBright @0x483e8 — per pixel through the
  // proven changeHsb565 (src/render/rop3/hsb565.js).
  const faceArt = new BoundedAssetCache({
    maxBytes: Math.floor(ROP3_BUDGET * 0.17),
    sizeOf: (v) => {
      if (!v || v === 'loading') return 64;
      let bytes = 4096;
      for (const s of v.surfaces ?? []) bytes += (s?.width || 0) * (s?.height || 0) * 4;
      if (v.levels?.bytes) bytes += v.levels.bytes;
      return bytes;
    },
    onEvict: (_k, v) => {
      if (v && v !== 'loading' && v.levels?.clear) v.levels.clear();
    },
  }); // face -> { rec, children, surfaces: [], levels: BoundedAssetCache } | 'loading' | null
  function faceMaxFrame(face, action) {
    const rec = world3Record(rop3FaceResourceNames(face).sprite);
    return rec ? getMaxFrame3(rec, action, 0) : -1;
  }
  async function prepareDialogueFaces() {
    const st = session.faces3;
    if (!st) return 0;
    const toLoad = [];
    const seen = new Set();
    for (const face of [st.slots[0], st.slots[9]]) {
      // EventMgr_loadFace @0x43aac is the only writer of the image manager.
      // BattleSolo @0x4a1a4 loads the speaker and @0x4a254 stores the listener
      // id without that call. An unloaded slot must not fetch SPR_CH_nn.
      if (face < 0 || face > 11 || !st.loaded[face] || faceArt.has(face) || seen.has(face)) continue;
      seen.add(face);
      faceArt.set(face, 'loading');
      toLoad.push(face);
    }
    if (toLoad.length === 0) return 0;
    let loaded = 0;
    await Promise.all(toLoad.map(async (face) => {
      try {
        const names = rop3FaceResourceNames(face);
        const rec = world3Record(names.sprite);
        const children = roomContainerChildren(names.images);
        const surfaces = await Promise.all(children.map((meta) => surfaceOf(meta)));
        const levels = new BoundedAssetCache({
          maxBytes: 2 * 1024 * 1024,
          sizeOf: (arr) => (Array.isArray(arr) ? arr.reduce((a, s) => a + ((s?.width || 0) * (s?.height || 0) * 4), 0) : 0),
          onEvict: (_lv, arr) => {
            if (!Array.isArray(arr)) return;
            for (const c of arr) {
              if (!surfaces.includes(c)) releaseDrawable(c);
            }
          },
        });
        faceArt.set(face, rec && children.length ? { rec, children, surfaces, levels } : null);
        loaded += 1;
      } catch {
        faceArt.set(face, null);
      }
    }));
    return loaded;
  }
  function faceSurfaces(art, level) {
    if (level === 0) return art.surfaces;
    if (art.levels.has(level)) return art.levels.get(level);
    const out = art.surfaces.map((src) => {
      try {
        const w = src.width; const h = src.height;
        const c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h)
          : (typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width: w, height: h }) : null);
        const x = c?.getContext('2d');
        if (!x) return src;
        x.drawImage(src, 0, 0);
        const img = x.getImageData(0, 0, w, h);
        const d = img.data;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] === 0) continue;
          const o = changeHsb565(((d[i] >> 3) << 11) | ((d[i + 1] >> 2) << 5) | (d[i + 2] >> 3), 0, 0, level);
          d[i] = ((o >> 11) << 3) | (o >> 13); d[i + 1] = (((o >> 5) & 0x3f) << 2) | (((o >> 5) & 0x3f) >> 4); d[i + 2] = ((o & 0x1f) << 3) | ((o & 0x1f) >> 2);
        }
        x.putImageData(img, 0, 0);
        return c;
      } catch {
        return src;
      }
    });
    art.levels.set(level, out);
    return out;
  }
  /** The frame's SP_drawSprite face calls (sync; art staged by
   *  prepareDialogueFaces). x is +0xd8 kept CX-relative by the VM. */
  function paintFaces(ctx, draws, lcdW) {
    const st = session.faces3;
    let drawn = 0;
    const missing = [];
    for (const c of draws) {
      if (c.kind !== 'sprite') continue;
      // SP_drawSprite @0x8af60 loads the image-manager pointer and @0x8af84
      // returns 0 at @0x8af9c when it is null. faces3.loaded is that pointer:
      // cached browser art must not paint an unloaded face.
      if (!st || c.face < 0 || c.face > 11 || !st.loaded[c.face]) {
        if (c.face >= 0 && c.face <= 11) missing.push(c.face);
        continue;
      }
      const art = faceArt.get(c.face);
      if (!art || art === 'loading') { missing.push(c.face); void prepareDialogueFaces(); continue; }
      const surfaces = faceSurfaces(art, st ? rop3FaceBrightness(st, c.face) : 0);
      const cell = drawSpriteCell3(art.rec, containerImages3(art.children), { action: c.action, dir: 0, cell: c.ret, x: c.x + (lcdW >> 1), y: c.y, firstFrame: false });
      for (const part of cell.parts) {
        const surface = surfaces[part.child];
        if (!surface || !Number.isInteger(part.left) || !Number.isInteger(part.top)) continue;
        if (part.op === 'drawEffect') {
          paintWidePartOp(ctx, { ...part, leaf565: ROP3_LEAF565 }, surface, undefined, 'room');
        } else if (part.op === 'drawImageMirror') {
          ctx.save();
          if (part.mode === 4) { ctx.translate(part.left, part.top + surface.height); ctx.scale(1, -1); } else { ctx.translate(part.left + surface.width, part.top); ctx.scale(-1, 1); }
          ctx.drawImage(surface, 0, 0);
          ctx.restore();
        } else {
          ctx.drawImage(surface, part.left, part.top);
        }
        drawn += 1;
      }
    }
    return { drawn, missing };
  }

  /** Dialogue paint through the shared textbox + RoP3 glyphs (VM job feeds
   *  this from its published dialogue; kept here so text is one code path).
   *  The string is laid out through `layoutRoP3Text` at the ladder width for
   *  its mode/opcode, so `;` breaks lines, backtick pauses and the six t/CTT
   *  colour escapes are consumed (never drawn as glyphs), and pages split at
   *  the per-op budget. `page` selects the page (native one-OK-per-page); the
   *  returned view tells the host whether `hasMore` so a tap turns the page
   *  instead of closing.
   *
   *  [p3-G2] audit dialogue-typewriter-missing: while the LIVE dialogue wait
   *  owns this string the page types — every paint is one EventMgr frame and
   *  the cursor advances exactly one printable glyph (@0x48314 `str r0,
   *  [em,#0x98]`), the marker only lands fully revealed (@0x475d4), the
   *  op54/op59-textAuto/skip arms drain the page on the first tick
   *  (@0x482c0-@0x482dc) and a one-shot observation outside the wait draws
   *  the whole page (static-capture convention, `fullNext`). `revealed` stays
   *  the explicit pure-parameter override (tests/oracles).
   *
   *  [p3-G2] audit dialogue-mode-y-arms-unwired: the box geometry comes from
   *  the per-mode arms (`rop3DialogueBoxArms` — every word of the @0x48874
   *  table); the #4b4a4a blend-3 sheet fills ONLY while flag = (mode <= 1)
   *  (@0x4891c-24 / @0x47460 / @0x47620-0x47658); modes 3/7/8 right-align at
   *  the show-clamped edge -10 (@0x474d0-0x474f0), 2/4/6 centre on CX
   *  (@0x47518/@0x4784c), mode 4 also runs the MenuFrame_DrawPopupY @0x784ec
   *  frame (its first 0x16 pass — the full tiling ladder is NOT re-derived,
   *  said here) and prints at y = CY-74+15; mode-1 notices start at y=2 so a
   *  full-screen page fits the canvas (@0x48950).
   *
   *  Drawn AFTER the room paint (the room stays underneath), in native order:
   *   1. backdrop (mode<=1 only) — `DM_FillRectBlendingRGB(0, boxY, lcdW,
   *      lcdH-boxY)` colour `#4b4a4a` blend level 3 (`@0x47658`/`@0x47644`/
   *      literal `@0x479ac`); the level-3 LUT is runtime-rebuilt so the
   *      canvas approximation is the committed full-coverage 50/50.
   *   2. revealed-prefix glyphs under the align ladder.
   *   3. blinking next-page marker children 17/18 (fully-revealed arm only),
   *      or drawContinue (steady 0x12 + blinking 0x11) while paused typing.
   *   4. name box child 16 + the speaker name (op49/50 faces).
   *  Every anchor is a FUNCTION of the live canvas (== `_lcdG`), never baked. */
  function paintDialogue(rawText, { revealed = null, page = 0, mode = 0, opcode = null, textAuto = null, battleFace = false, frameNo = null, name = null, nameOf = null, selectPopup = null, advance = true, animate = true, advanceToken = null } = {}) {
    const empty = { drawn: 0, pageIndex: 0, pageCount: 0, hasMore: false, backdrop: null, marker: null, name: null, revealed: 0, revealComplete: true };
    if (!fontRenderable || !rawText) return empty;
    let advanceNow = advance && animate;
    const hasToken = advanceToken !== null && ((typeof advanceToken === 'number' && Number.isFinite(advanceToken)) || typeof advanceToken === 'string');
    if (hasToken) {
      if (lastDialogueAdvanceToken === advanceToken) {
        advanceNow = false;
      } else if (advanceNow) {
        lastDialogueAdvanceToken = advanceToken;
      }
    }
    const ctx = canvas();
    const lcdW = ctx.canvas?.width ?? LOGICAL_WIDTH;
    const lcdH = ctx.canvas?.height ?? LOGICAL_HEIGHT;
    const auto = Number.isInteger(textAuto) ? textAuto
      : (Number.isInteger(session.game?.textAuto) ? session.game.textAuto : 0);
    const live = liveTextOwner();
    let tb;
    if (live !== null && live.rawText === rawText && revealed === null && (mode ?? 0) === (live.mode ?? 0)) {
      tb = liveDialogueBox();
      if (animate === false || advance === false) {
        // [S14-06 / S19-V01] keyPressedInTextBox @0x48cbc-@0x48cc4 / PauseText @0x41adc and
        // EventMgr_KeyPressed @0x496c8-@0x49724 only mutate pause or select cursor; tickTextBox
        // belongs to the next tickMovie (@0x4bf08 / @0x4a0a8). Input repaints keep cursor +0x98.
      } else if (advanceNow) {
        tickDialogueReveal(); // one EventMgr frame per paint
      } else if (dialogueBox.fresh) {
        tickDialogueReveal();
      }
    } else {
      tb = openObservationTextBox({ rawText, opcode, mode, revealed, page, lcdW, lcdH, auto, battleFace, session });
    }
    if (!tb) return empty;
    const show = roomShowRect(lcdW, lcdH);
    // the box's first Render (before its first tickMovie): cursor 0 against the stale +0x9c
    const tbv = tb === dialogueBox.tb && dialogueBox.view ? { ...tb, cursor: 0, pageLen: dialogueBox.view.pageLen } : tb;
    // S10-09 / S19-03: EventMgr_drawTextFrame @0x476ac calls EventMgr_isSelectPopup @0x41a30;
    // when a selection is open, the skip image / footer is suppressed.
    const plan = buildDialoguePlan(tbv, { lcdW, lcdH, show, selectPopup, session });
    // [rop3-parity-faces] a battle box (+0x74): drawText -> drawBattleFace only
    // (no sheet / standard glyph row) — the guest's own call list, in order.
    if (tb === dialogueBox.tb && Array.isArray(dialogueBox.battleDraws)) {
      const audit = paintBattleDraws(ctx, dialogueBox.battleDraws, { nameOf });
      const pagesB = rop3TextBoxPages(rawText, tb.width, tb.maxLines);
      return {
        drawn: 0, pageIndex: tb.page, pageCount: pagesB.length, hasMore: tb.pageStart + tb.pageLen < tb.total,
        origin: null, backdrop: null, marker: null, name: null, faces: null, battle: audit, lineHeight: ROP3_LINE_HEIGHT,
        revealed: tbv.cursor, revealComplete: tbv.cursor >= tbv.pageLen, arms: null, plan,
      };
    }
    // EventMgr_drawText @0x48a60: the op49/50 faces go down BEFORE drawTextFrame
    // (under the sheet) — this frame's drawNormalFace calls.
    const faces = tb === dialogueBox.tb && dialogueBox.faceDraws.length ? paintFaces(ctx, dialogueBox.faceDraws, lcdW) : null;
    if (plan.sheet) {
      // DM_FillRectBlendingRGB(0, boxY, lcdW, lcdH-boxY, 3, 0x4b4a4a) @0x47658 — the pack-3 table blend
      dmFillRectBlendingRGB3(ctx, plan.sheet.x, plan.sheet.y, plan.sheet.w, plan.sheet.h, plan.sheet.level, 0x4b4a4a);
    }
    let popup57 = null;
    if (tb.op === 57) {
      // [rop3-parity-acquire] op57: MenuFrame_DrawPopupY + the divider + the
      // outlined title/body (framebuffer-identical, tests/rop3-parity-acquire).
      popup57 = paintTextPopup(ctx, { lcdW, lcdH, title: session.dialogue?.popupTitle ?? null, body: rawText });
    } else if (mode === 4) {
      // MenuFrame_DrawPopupY @0x784ec (first 0x16 pass only — a non-op57
      // mode-4 box is not in the corpus; kept as before).
      const arms = rop3DialogueBoxArms(4, { lcdW, lcdH, show, lines: 1 });
      const frame = guiArt?.[arms.popupFrame.child] ?? null;
      if (frame) {
        const [fl, ft] = applyAnchor(arms.popupFrame.x, arms.popupFrame.y, frame.width, frame.height, 0x12);
        ctx.drawImage(frame, Math.round(fl), Math.round(ft));
      } else {
        void ensureGuiArt();
      }
    }
    // drawTextFrame @0x476a8 / @0x47990 (sheet arm): the name box right after
    // the sheet, before the text.
    let nameBox = null;
    if (plan.flag) {
      let args = null;
      if (tb.op === 49 || tb.op === 50) args = session.faces3 ? rop3FaceNameBoxArgs(session.faces3, { op: tb.op }) : null;
      else if (tb === dialogueBox.tb && dialogueBox.nameTag) args = { id: dialogueBox.nameTag.id & 0xff, side: dialogueBox.nameTag.side };
      nameBox = paintNameBox(ctx, args, { boxY: plan.boxY, lcdW, nameOf, fallbackName: name });
    }
    // ORIGINAL-BUG P3-S09-08: the plain drawer's unchecked Hangul index reads
    // the face-10 holder word for the shipped a6 69 pair (0xbc77c = 0x0000 /
    // 0x1600); the session face state carries whether SPR_CH_04 has loaded.
    const oobWord = rop3FaceOobWord(session.faces3);
    for (const g of plan.glyphs) rop3DrawGlyph(ctx, glyphFont, g.char, g.x, g.y, rop3Css565(g.color), oobWord);
    // corner chrome: SKIP art (touch phone, flag boxes) then the marker
    let marker = null;
    if (!guiArt) void ensureGuiArt();
    if (plan.skip && guiArt?.[plan.skip.child]) {
      const art = guiArt[plan.skip.child];
      ctx.drawImage(art, plan.skip.x, lcdH - (art.height || 18));
    }
    if (plan.marker && guiArt) {
      // EventMgr_initTextBox @0x48bdc and initBattleTextBox @0x48b54..0x48b5c
      // store 0 into the SAME MainFrame counter that MainFrame_Process @0x6e4e8
      // increments (1001 -> 0). The evtClock twin carries those resets and the
      // wrap; the old per-session host paint counter did not, so a following
      // box inherited the previous box's phase (S09-13). `frameNo` remains the
      // explicit oracle override for observation paints only.
      const blinkFrame = live !== null ? evtClock.n : frameNo;
      const blinkOn = ROP3_TEXTBOX_MARKER.visible(blinkFrame);
      if (plan.marker.kind === 'arrow') {
        // EventMgr_drawDnArrow @0x42204: children 0x11 at (x+3,y) and 0x12 at (x,y) while frame%10 <= 4
        let cells = 0;
        if (blinkOn) for (const c of ROP3_TEXTBOX_MARKER.cells) { const art = guiArt[c.child]; if (art) { ctx.drawImage(art, plan.marker.x + c.dx, plan.marker.y); cells += 1; } }
        marker = { kind: 'arrow', visible: blinkOn, x: plan.marker.x, y: plan.marker.y, cells };
      } else {
        // EventMgr_drawContinue @0x42094 (drawTextFrame bl @0x47618, paused while
        // typing): units = MainFrame[0] % 10 (@0x420a4-@0x420cc). units <= 4
        // (cmp #4 @0x420d0 / ble @0x420d4) draws 0x11 at (x+3,y) (@0x42170/
        // @0x421dc) then branches back (b @0x421f0) into the 0x12 draw at (x,y)
        // (@0x420e8/@0x4214c); units > 4 draws 0x12 alone — 0x12 is STEADY.
        // A missing frame counter fails closed (no guessed phase).
        const livePhase = Number.isFinite(blinkFrame);
        let cells = 0;
        if (livePhase) {
          for (const c of ROP3_TEXTBOX_MARKER.cells) {
            if (c.sprite === 0x11 && !blinkOn) continue;
            const art = guiArt[c.child];
            if (art) { ctx.drawImage(art, plan.marker.x + c.dx, plan.marker.y); cells += 1; }
          }
        }
        marker = { kind: 'continue', visible: livePhase, x: plan.marker.x, y: plan.marker.y, cells };
      }
    }
    const pages = rop3TextBoxPages(rawText, tb.width, tb.maxLines);
    const backdrop = plan.sheet ? { x: plan.sheet.x, y: plan.sheet.y, w: plan.sheet.w, h: plan.sheet.h } : null;
    const arms = { boxY: plan.boxY, align: ['left', 'center', 'right'][plan.text.anchor], sheet: backdrop, marker: plan.marker };
    return {
      drawn: plan.glyphs.length, pageIndex: tb.page, pageCount: pages.length, hasMore: tb.pageStart + tb.pageLen < tb.total,
      origin: { x: plan.text.x, y: plan.text.y }, backdrop, marker, name: nameBox, faces, popup57, lineHeight: ROP3_LINE_HEIGHT,
      revealed: tbv.cursor, revealComplete: tbv.cursor >= tbv.pageLen, arms, plan,
    };
  }

  // ---- acquisition popup (EventMgr_drawEvtPopup @0x42368) ---------------
  // [rop3-parity-acquire] the item / character / keyword / profile popup the
  // popup wait shows (tests/rop3-parity-acquire.test.js replays the guest).
  let itemArt = null;
  let itemArtPromise = null;
  function ensureItemArt() {
    if (!itemArtPromise) {
      itemArtPromise = (async () => {
        const record = manifest.recordByName.get('i/MGR_I'); // _cItemImage
        if (!record) return null;
        const out = [];
        for (const id of record.imageIds ?? []) {
          const image = manifest.imageById.get(id);
          out.push(image ? await renderer.loadImage(image.src, image.format) : null);
        }
        itemArt = out;
        return out;
      })().catch(() => null);
    }
    return itemArtPromise;
  }
  /** Paint one frame of the live popup wait. `names` = { item, char, keyword,
   *  profile, message } resolvers (the host's catalogs / t/T_GM); `frameNo`
   *  drives the drawDnArrow blink (frame % 10 <= 4). */
  function paintAcquisition(popup, names = {}, { frameNo = null } = {}) {
    if (!popup || !Number.isInteger(popup.type)) return null;
    const ctx = canvas();
    const lcdW = ctx.canvas?.width ?? LOGICAL_WIDTH;
    const lcdH = ctx.canvas?.height ?? LOGICAL_HEIGHT;
    if (!guiArt) void ensureGuiArt();
    if (!itemArt) void ensureItemArt();
    const frame = guiArt?.[0x16] ?? null;
    const arg = popup.type === 1 ? popup.characterRow : (popup.type === 2 ? popup.keywordId : (popup.type === 3 ? popup.profileId : popup.itemId));
    const plan = describeRoP3AcquireDraw({
      type: popup.type, arg: arg ?? 0, item: popup.itemId ?? 0, lcdW, lcdH,
      frameW: frame?.width ?? 120, frameH: frame?.height ?? 30, names,
    });
    const blit = (img, x, y, anchor, mode = 0x10, angle = 0) => {
      if (!img) return false;
      const [l, t] = applyAnchor(x, y, img.width, img.height, anchor);
      const rx = Math.round(l); const ry = Math.round(t);
      if (mode === 8 || mode === 4 || angle === 180) {
        ctx.save();
        const sx = mode === 8 || angle === 180 ? -1 : 1;
        const sy = mode === 4 || angle === 180 ? -1 : 1;
        ctx.translate(rx + (sx < 0 ? img.width : 0), ry + (sy < 0 ? img.height : 0));
        ctx.scale(sx, sy);
        ctx.drawImage(img, 0, 0);
        ctx.restore();
      } else ctx.drawImage(img, rx, ry);
      return true;
    };
    const audit = { drawn: 0, missing: [] };
    for (const c of plan.calls) {
      if (c[0] === 'fillA') dmFillRectAlphaRGB(ctx, c[1], c[2], c[3], c[4], c[5], c[6]);
      else if (c[0] === 'fill') dmFillRectRGB(ctx, c[1], c[2], c[3], c[4], c[5]);
      else if (c[0] === 'gmEffect') { if (!blit(frame, c[1], c[2], 0x12, c[4], c[5])) audit.missing.push('i/MGR_GUI[0x16]'); }
      else if (c[0] === 'itemIcon') { if (!blit(itemArt?.[c[3]] ?? null, c[1], c[2], 0x12)) audit.missing.push(`i/MGR_I[${c[3]}]`); }
      else if (c[0] === 'gbm') { if (!blit(guiArt?.[c[1]] ?? null, c[2], c[3], c[4])) audit.missing.push(`i/MGR_GUI[${c[1]}]`); }
      else if (c[0] === 'arrow') {
        // [S11-03 / S19-01] EventMgr_drawDnArrow @0x42204: MainFrame_Get()[0] % 10 <= 4 (@0x42214-@0x4223c),
        // drawn via DM_DrawEffect blend 4, alpha 255, flip 0x10, anchor 9. A live notice reads the shared
        // event clock `evtClock.n` unless `frameNo` passes the explicit word of its owner (e.g. QuickMenu q.frame).
        const arrowFrame = Number.isFinite(frameNo) ? frameNo : evtClock.n;
        if (Number.isFinite(arrowFrame) && (Math.trunc(arrowFrame) % 10) <= 4) {
          for (const cell of ROP3_TEXTBOX_MARKER.cells) {
            const art = guiArt?.[cell.child];
            if (art) {
              paintWidePartOp(ctx, {
                op: 'drawEffect', child: cell.child,
                left: c[1] + cell.dx, top: c[2],
                boxW: art.width, boxH: art.height,
                mode: 0x10, scale: 4, alpha255: 255, angle: 0,
                effectParams: { arg4: 100, arg5: 100, arg6: 0, arg7: 255 },
                leaf565: ROP3_LEAF565,
              }, art, undefined, 'acquisition');
            }
          }
        }
      }
      audit.drawn += 1;
    }
    if (fontRenderable) {
      for (const t of plan.texts) {
        if (typeof t.text !== 'string' || !t.text) { audit.missing.push(`text@${t.x},${t.y}`); continue; }
        const cells = rop3OpenTextBox({ raw: t.text, width: 220 }).cells;
        const walk = rop3DrawWalk(cells, { width: 1000, x: t.x, y: t.y, pauseSkip: 0x7f, baseColor: t.kind === 'outline' ? '#ffffff' : `#${t.rgb.toString(16).padStart(6, '0')}`, colorEscapes: t.kind !== 'outline' });
        if (t.kind === 'outline') rop3DrawOutlineGlyphs(ctx, glyphFont, walk.glyphs, rop3Css565(t.outline), rop3Css565);
        else for (const g of walk.glyphs) rop3DrawGlyph(ctx, glyphFont, g.char, g.x, g.y, rop3Css565(g.color));
      }
    }
    return { plan, audit };
  }

  /** WAVE-1 renderer alias: unwrapped single-line paint is the defect this
   *  replaced (it drew markup bytes as glyphs at an invented origin and the
   *  host dismissed the whole string in one tap). Kept as a delegating alias
   *  so the preserved `paintRawText` contract now serves wrapped page 0. */
  function paintRawText(text, opts = {}) {
    return paintDialogue(text, opts);
  }

  /** SCRIPTED / TEST drain only [P3-C20]: pumps the VM to an idle room and
   *  AUTO-ANSWERS dialogue/select/popup on the way, which the original never
   *  does (EventMgr_KeyPressed @0x4964c is key-gated). No live host path may
   *  call it: the opening, the minigame return, the terminal refresh and the
   *  run landing hand their parked waits to the pump and the player's input legs.
   *  The two BLOCKING terminal waits (gameover op18 slot 18, credits op30 slot
   *  30) are NEVER auto-answered here: they are BUSY until their shell surface
   *  performs the native free write (createRoP3TerminalWait). Returning with
   *  `terminal` set is the honest "the interpreter is parked" result, not a stall. */
  function runToIdle(limit = 400) {
    let steps = 0;
    while (session.busy && steps < limit) {
      if (session.wait === 'gameover' || session.wait === 'credits') {
        return { idle: false, steps, wait: session.wait, terminal: session.wait, error: session.error?.message ?? null };
      }
      steps += 1;
      if (session.wait === 'dialogue') session.advanceDialogue();
      else if (session.wait === 'select') session.respondSelect(0);
      else if (session.wait === 'popup') session.dismissPopup();
      else session.tick(50);
    }
    return {
      idle: !session.busy, steps, wait: session.wait,
      terminal: session.wait === 'gameover' || session.wait === 'credits' ? session.wait : null,
      error: session.error?.message ?? null,
    };
  }

  /** Opening entry (LoadFrame lw3 -> GameFrame_loadRes -> Map_loadMap @0x50e70
   *  on scene 0) and its pre-roll frames.
   *  [P3-C20] `holdDialogue` is the LIVE start path (beginRoP3Opening): it stops
   *  on the FIRST authored wait, timed or player-owned (op13 delay / screenFx
   *  ramp / title banner / text box / select / popup / close-up / minigame), and
   *  answers NONE of them; the rAF pump runs every one of those frames. The
   *  original parks until a key at the player-owned ones: EventMgr_KeyPressed
   *  @0x4964c is key-gated; a tap box is BUSY every frame (tickMovie
   *  @0x49f1c/@0x49f24 -> @0x49f94); select OK-on-none is ignored
   *  (@0x497b4/@0x497b8); op53 waits for @0x497dc-@0x497f4. [P3-S21-04] The
   *  timed waits are NOT drained: op13's delay arm runs one EventMgr_Render per
   *  frame (@0x4a08c-@0x4a0a4, timerCB @0x7ea68), so the old synchronous
   *  ten-tick drain presented none of the opening tone's frames.
   *  Without `holdDialogue` the drain auto-answers every wait: a SCRIPTED /
   *  TEST operation only - no live host path calls it.
   *  `staticCapture` (oracles only) arms the whole first page for a one-shot
   *  paint. The live path never sets it: the first Render precedes the first
   *  tickMovie (cursor 0) and op54 drains the page on that tick
   *  (EventMgr_setCurLineLength @0x482c0 cmp #0x36 -> @0x482d4-@0x482dc). */
  function consumeLoaderRenderStep() {
    // Native timerCB @0x7ea48 runs MainFrame_Render @0x7ea6c on the same LW3
    // loader frame that LoadFrame_Finalize @0x6d7e0 / EventMgr_onMsgMapLoaded @0x6d894
    // installed the scene. EventMgr_Render -> tickMovie @0x4a08c consumes the
    // first decrement of an authored wait (op13 delay 10 -> 9) before publishing
    // the first scene paint, without running GameFrame_Process.
    if (session.wait === 'delay' && session.delayTicks > 0) {
      session.delayTicks -= 1;
      if (session.delayTicks <= 0) {
        session.delayTicks = 0;
        session.wait = null;
      }
    }
  }

  async function drainOpening({ holdDialogue = false, staticCapture = false } = {}) {
    enterScene(scenario.firstSceneId);
    let dialogue = null;
    let steps = 0;
    let terminal = null;
    while (session.busy && steps < 400) {
      if (session.wait === 'gameover' || session.wait === 'credits') {
        terminal = session.wait; // parked on a BLOCKING terminal wait: never tick past it
        break;
      }
      if (holdDialogue) {
        // [P3-S21-04] The live start path parks on the FIRST authored wait and
        // lets the rAF pump run it: EventMgr_Render @0x4bfe4 ticks the script
        // (@0x4c024) and renders that SAME frame (@0x4c294). Draining a timed
        // wait here would run op13's delay arm (@0x4a08c-@0x4a0a4, one +4
        // decrement per Render) in one JavaScript task and present none of its
        // frames. Only the scripted drain (holdDialogue=false) may tick on.
        if (session.wait === 'dialogue') {
          dialogue = {
            textId: session.dialogue?.textId ?? null, rawText: session.dialogue?.rawText ?? '',
            mode: session.dialogue?.mode ?? 0, opcode: session.dialogue?.opcode ?? null,
            charId: session.dialogue?.charId ?? null, battleFace: session.dialogue?.battleFace === true,
          };
        }
        if (session.wait !== null) break;
      }
      steps += 1;
      if (session.wait === 'dialogue') session.advanceDialogue();
      else if (session.wait === 'select') session.respondSelect(0);
      else if (session.wait === 'popup') session.dismissPopup();
      else session.tick(50);
    }
    if (holdDialogue) {
      consumeLoaderRenderStep();
    }
    const roomRender = await renderRoom();
    const snap = session.snapshot();
    const held = holdDialogue && (session.wait === 'dialogue' || session.wait === 'select'
      || session.wait === 'popup' || session.wait === 'closeUp' || session.wait === 'minigame');
    // [p3-G2] STATIC-CAPTURE convention (audit dialogue-typewriter-missing,
    // pack-2 twin): the oracle's single held-page paint must show the WHOLE
    // page (arm the cursor fully, then paint once) — live play types the same
    // box one glyph per frame through the @0x48314 tick inside paintDialogue.
    if (staticCapture && holdDialogue && session.wait === 'dialogue') { dialogueBox.owner = null; dialogueBox.fullNext = true; }
    return {
      idle: holdDialogue ? held : (!session.busy && snap.wait === null),
      held,
      heldWait: held ? session.wait : null,
      dialogue,
      room: roomRender,
      mapId: session.mapId,
      wait: snap.wait,
      terminal,
      zones: session.game.zones.length,
      doors: session.game.doors.length,
      effects: session.effects.map((e) => e.type),
      eventTypes: snap.effects ?? [],
      steps,
    };
  }

  // Resident check sprite: MainFrame_Initialize @0x6e680 tails
  // LoadFrame_loadCommon @0x6d60c (b @0x6e70c), which stages s/SPR_CM_EFF +
  // i/MGR_CM_EFF synchronously (SP_loadSpResS @0x6d640), so the select
  // cursor effect is resident before the first frame. The other banks stay
  // lazy at their use sites: i/MGR_I / i/MGR_GUI load in GameFrame_loadRes
  // @0x50df4 (@0x50e10/@0x50e24, called from LoadFrame_Process @0x6d96c at
  // game entry) and i/MGR_BATTLE loads lazily in EventMgr_battleStart
  // @0x4a118 — never during boot init.
  if (renderer && typeof renderer.loadImage === 'function') {
    await ensureCmArt();
  }

  return {
    ready: true,
    mapId: firstScene.id,
    sceneId: firstScene.sceneId,
    roomName: firstScene.name,
    pack3: { scenario, manifest, spritesJson, contentJson, glyphFont, imageDimensions, vmMaps },
    fontRenderable,
    // VM + host-facing controller API (additions; the renderer API above is
    // unchanged for the WAVE-1 boot oracle).
    session,
    snapshot: () => session.snapshot(),
    tick: (ms = 50) => session.tick(ms),
    runToIdle,
    drainOpening,
    syncSceneFromVm,
    prepareRestart,
    createTerminalWait: (kind, options) => createRoP3TerminalWait(kind, options),
    terminalWaitSpec: rop3TerminalWaitSpec,
    isTerminalWaitBusy: rop3TickMovieBusy,
    // ONE blocking wait per kind: the shell surface arms it at its wait and
    // frees it (release) only on the native free condition. The VM park
    // (wait='gameover'|'credits') is the bus() truth for the same slot.
    terminalWaits: {
      gameover: createRoP3TerminalWait('gameover'),
      credits: createRoP3TerminalWait('credits'),
    },
    classifyEffect: classifyRoP3Effect,
    // [p3-G2] dialogue typing reveal machine (native +0x90/+0x94/+0x98/+0x9c
    // cells): the host tap path's OK-completes arm calls completeDialogueReveal.
    completeDialogueReveal,
    dialogueNameId,
    paintAcquisition,
    prepareDialogueFaces,
    prepareBattleArt,
    paintBattleFrame,
    drawSelectCMEff,
    selectCmEff,
    dialogueRevealState,
    tickDialogueReveal,
    paintTitle,
    titleKey,
    titleShowNotify,
    titlePreDrawAudio,
    paintMainMenu,
    resetMainMenu,
    mainMenuMoved,
    paintStartMenu,
    openStartConfirm,
    paintStartConfirm,
    captureGameMenuSnapshot,
    paintGameMenuFrame,
    paintQuickSaveBand,
    paintQuickMenu,
    captureQuickMenuSnapshot,
    paintNotebookHud,
    paintCollectionFrame,
    frontPaper,
    resetMainFrame,
    paintFrontFrame,
    paintTitleLeafFrame,
    startPaperMot: () => startCtl.paper?.paperMot ?? -1,
    openStartMenu,
    startMenuMoved,
    startMenuReady,
    openQuitMenu,
    quitMenuMoved,
    quitMenuReady,
    paintQuitMenu,
    titleStatus,
    stepMainFrame,
    stepOwnerFrame,
    mainFrameNo: () => mainFrameNo,
    // Observation seam (headless oracle): the room sprite/overlay motion-state
    // cells the paints above left, keyed by the planner key. The cell advance
    // lives inside Objects_drawObject (@0x83c1c-@0x83c48 / @0x83d94-@0x83dd0).
    roomMotion: () => new Map(roomMotionStates),
    splashPhase: () => splashCtl.phase,
    prepareSplash: ensureSplashArt,
    drainTitleAudio,
    titleLastAudit: () => titleLastAudit,
    paintFirstRoom,
    renderRoom,
    closeUpView, // [P3-C22] the live close-up load (EventMgr_drawCloseUp gate) or null
    paintEventTop, // [rop3-parity-room] EventMgr_Render pTone + mosaic over the text
    paintRawText,
    paintDialogue,
    stepDialogueSkipClock: () => stepEvtClock(),
    evtClockNo: () => evtClock.n,
    enterScene,
    consumeLoaderRenderStep,
    dispose() {
      world3Records.clear();
      roomChildCache.clear();
      roomImageCache.clear();
      nbFloor.clear();
      nbChar.clear();
      nbCloseUp.clear();
      faceArt.clear();
      roomMotionStates.clear();
      closeUpSnap = null;
      splashCtl.art = null;
      mainMenuArt = null;
      gmArt = null;
      qmArt = null;
      nbArt = null;
      guiArt = null;
      guiArtPromise = null;
      battleArt = null;
      battleArtPromise = null;
      cmArt = null;
      cmArtPromise = null;
      itemIcons.length = 0;
    },
    get currentSceneId() { return currentScene.sceneId; },
  };
}

function resolveColdSpeakerPdir(pd, policy) {
  if (pd.last !== null) return;
  pd.last = applyRoP3Patch(policy, 'ROP3-B31', 'boot:coldSpeakerPdir', { last: -1 }) ? -1 : 0;
}

function applyLiveSpeakerTag(dialogueBox, op, session) {
  // EventMgr_setTextScript op52/56 (@0x4a750/@0x4a7bc): [+0xbd] = speaker
  // byte, then EventMgr_setPrintPDir @0x416fc toggles the tag side
  // (+0xd2) on every speaker change (first speaker: left).
  dialogueBox.nameTag = null;
  if ((op === 52 || op === 56) && Number.isInteger(session.game?.printPDir)) {
    const bd = session.game.printPDir & 0xff;
    const pd = dialogueBox.pdir;
    resolveColdSpeakerPdir(pd, session?.patchPolicy ?? null);
    const sid = (bd << 24) >> 24;
    if (pd.last === -1) { pd.side = 1; pd.last = sid; } else if (pd.last !== sid) { pd.side = pd.side - 1 !== 0 ? 1 : 0; pd.last = sid; }
    if (bd !== 0xff) dialogueBox.nameTag = { id: bd, side: pd.side };
  }
}

function openLiveTextBox({ live, op, mode, maxLines, textAuto, ctxW, stalePageLen, session }) {
  // op57 setTextPopup @0x41b48 measures nothing (+0x94 stays 0): the
  // strings are drawn whole by the popup painter, the first OK closes.
  return rop3OpenTextBox({
    raw: op === 57 ? '' : live.rawText, op, mode, maxLines, textAuto,
    width: rop3TextBoxWidth({ mode, op, textAuto, battleFace: live.battleFace === true }, ctxW),
    stalePageLen,
    policy: session?.patchPolicy ?? null,
  });
}

function openObservationTextBox({ rawText, opcode, mode, revealed, page, lcdW, lcdH, auto, battleFace, session }) {
  // observation paint (not the live wait): the requested page fully typed
  const maxLines = opcode === 48 || opcode === 54 || opcode === 59 ? 5 : (opcode === 60 ? Math.trunc((lcdH - 0x13) / 18) : 3);
  const tb = rop3OpenTextBox({ raw: opcode === 57 ? '' : rawText, op: opcode, mode, maxLines, textAuto: auto !== 0, width: rop3TextBoxWidth({ mode, op: opcode, textAuto: auto !== 0, battleFace }, lcdW), policy: session?.patchPolicy ?? null });
  const spans = rop3TextBoxPages(rawText, tb.width, tb.maxLines);
  const idx = Math.max(0, Math.min(spans.length - 1, page | 0));
  for (let k = 0; k < idx; k += 1) tb.pageStart += spans[k];
  tb.page = idx;
  tb.pageLen = rop3SpanPanic(tb.cells, tb.pageStart, tb.width, tb.maxLines);
  tb.cursor = revealed === null ? tb.pageLen : Math.max(0, Math.min(tb.pageLen, revealed | 0));
  tb.pauseSkip = 0x7f;
  return tb;
}

function buildDialoguePlan(tbv, { lcdW, lcdH, show, selectPopup, session }) {
  const isSelect = selectPopup !== null ? Boolean(selectPopup) : (Boolean(session.select) || session.wait === 'select');
  return rop3TextBoxDrawPlan(tbv, { lcdW, lcdH, show, selectPopup: isSelect, policy: session?.patchPolicy ?? null });
}
