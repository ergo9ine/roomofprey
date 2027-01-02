// @ts-check
/*
 * Pack-3 (`검은방 3` / Room of Prey 3) host art bundle, item-leaf tables,
 * native run-record projection/import and the native-fault latch.
 *
 * Extracted from `src/packs/rop3/index.js` lines 420-784 (Wave 3 Stage 3C-1b,
 * lane 1/8). ADDITIVE ONLY: `src/packs/rop3/index.js` keeps its local copies
 * until the follow-up cutover installs this lane on the shared host context.
 *
 * All mutable host state lives on `c.state` (never closure lets): the art
 * slots (`c.state.art.itemData` / `hostArt` / `hostArtPromise` / `stimerArt` /
 * `stimerArtLoading`) and the session fault latch
 * (`c.state.session.nativeFaulted`). Injected dependencies (`c.rop3`,
 * `c.renderer`, `c.canvas`) are read live at call time, so the factory never
 * aliases a cross-lane or sibling-installed method in an init-time closure.
 * Every ARM `@0x...` provenance comment and `canvas.dataset.rop3*` key from
 * the source region is preserved verbatim.
 */

import { isCollItemRop3 } from '../domain/saves.js';
import { validateRoP3GameOverSprite } from '../presentation/render/game-over.js';
import { parseSpriteRecord3 } from '../presentation/render/sprite.js';
import { layoutRoP3HfText, drawRoP3Page } from '../presentation/render/text.js';
import { applyProfileSave } from '../presentation/ui/saves.js';

/**
 * Resolve the booted Pack-3 payload every art loader reads. Host art cannot
 * be built without the boot result, so an absent payload fails closed.
 * @param {any} c
 * @returns {any}
 */
function pack3Of(c) {
  const pack3 = c.rop3?.pack3;
  if (!pack3) throw new Error('rop3 host art: pack 3 is not booted');
  return pack3;
}

/**
 * Extract the parsed sprite record from one staged payload entry.
 * @param {any} raw
 * @returns {any}
 */
function parseStagedSprite(raw) {
  return parseSpriteRecord3(
    Uint8Array.from(String(raw.payloadHex).match(/../g) ?? [], /** @param {any} h @returns {any} */ (h) => Number.parseInt(h, 16)),
    raw.name,
  );
}

/**
 * Find the staged payload entry for `name`. Fail closed: a missing payload is
 * a bundle error, never a silently blank sprite.
 * @param {any} pack3
 * @param {string} name
 * @returns {any}
 */
function requireSpritePayload(pack3, name) {
  const raw = (pack3.spritesJson?.sprites ?? []).find(/** @param {any} item @returns {any} */ (item) => item.name === name && item.payloadHex);
  if (!raw) throw new Error(`rop3 host art: missing sprite payload ${name}`);
  return raw;
}

// ---- item-leaf tables (I1): the boot-loaded served content's mix slots
// (`Item_setMergedItem @0x6a04c`, 4 mix halfwords per item — the
// @0x69e98..@0x69ed4 pair-check walk), the recipe rows (in0/in1/result0/
// result1 — the four halfwords the check compares) and the disassembly
// rows (mixCount @0x6a830 col1/col2 outputs). The item drivers never read
// a catalog: the LEAF resolves the held item's rows here and hands them
// down; absent => merge/disasm fail closed per publish, never guessed.
/**
 * Build the item-leaf lookup tables from the boot-loaded served content JSON
 * and publish them on `c.state.art.itemData`.
 * @param {any} c
 * @returns {any} the published tables, or null when the content is absent
 */
function buildRop3ItemDataImpl(c) {
  const content = c.rop3?.pack3?.contentJson;
  if (!content || !Array.isArray(content.items) || !Array.isArray(content.recipes)) return null;
  c.state.art.itemData = {
    itemById: new Map(content.items.map(/** @param {any} row @returns {any} */ (row) => [row.id, row])),
    recipeById: new Map(content.recipes.map(/** @param {any} row @returns {any} */ (row) => [row.id, row])),
    disasmById: new Map((content.disassembly ?? []).map(/** @param {any} row @returns {any} */ (row) => [row.id, row])),
  };
  return c.state.art.itemData;
}

/**
 * Load the first manifest child image of a single-image record.
 * @param {any} c
 * @param {string} name
 * @returns {Promise<any>}
 */
async function loadRoP3RecordImageImpl(c, name) {
  const pack3 = pack3Of(c);
  const record = pack3.manifest.recordByName.get(name);
  if (!record) throw new Error(`rop3 host art: missing manifest record ${name}`);
  const image = pack3.manifest.imageById.get((record.imageIds ?? [])[0]);
  if (!image) throw new Error(`rop3 host art: ${name} has no image`);
  return c.renderer.loadImage(image.src, image.format);
}

/** Every staged child of a multi-image gbm record, in manifest (child)
 *  order — the pack convention the gbm painters index by. A record with
 *  no images throws (fail closed, like the single-image loader above).
 * @param {any} c
 * @param {string} name
 * @returns {Promise<any[]>}
 */
async function loadRoP3RecordImagesImpl(c, name) {
  const pack3 = pack3Of(c);
  const record = pack3.manifest.recordByName.get(name);
  if (!record) throw new Error(`rop3 host art: missing manifest record ${name}`);
  const ids = record.imageIds ?? [];
  if (ids.length === 0) throw new Error(`rop3 host art: ${name} has no images`);
  return Promise.all(ids.map(/** @param {any} id @returns {any} */ (id) => {
    const image = pack3.manifest.imageById.get(id);
    if (!image) throw new Error(`rop3 host art: ${name} child has no image`);
    return c.renderer.loadImage(image.src, image.format);
  }));
}

/** Parsed `s/` sprite record from the staged sprite JSON (fail closed:
 *  a missing payload is a bundle error, never a silently blank sprite).
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
function loadRoP3SpriteRecordImpl(c, name) {
  return parseStagedSprite(requireSpritePayload(pack3Of(c), name));
}

/**
 * Lazily load the i/IMG_STIMER strip; returns the current slot (null while
 * the one in-flight load is still pending).
 * @param {any} c
 * @returns {any}
 */
function rop3StimerImageImpl(c) {
  if (!c.state.art.stimerArt && !c.state.art.stimerArtLoading) {
    c.state.art.stimerArtLoading = true;
    loadRoP3RecordImageImpl(c, 'i/IMG_STIMER')
      .then(/** @param {any} im @returns {any} */ (im) => {
        c.state.art.stimerArt = im;
      })
      .catch(() => {
        /* expected: stimer art is optional chrome; a failed load leaves the slot empty */
      });
  }
  return c.state.art.stimerArt;
}

/**
 * Build the full host art bundle (bank images, parsed sprite records and the
 * glyph-font painter triple) from the boot-loaded Pack-3 payload.
 * @param {any} c
 * @returns {Promise<any>}
 */
async function buildRoP3HostArtImpl(c) {
  const [
    titleGra, grade12, eaImg, goGra, mgrTitle, mgrPress,
    mgrGui, mgrCm, mgrGm, mgrQuick, mgrTitleSpr, titleBack, mgrTimer, mgrGov,
  ] = await Promise.all([
    loadRoP3RecordImageImpl(c, 'i/IMG_TITLE_GRA'),
    loadRoP3RecordImageImpl(c, 'i/IMG_GRADE_12'),
    loadRoP3RecordImageImpl(c, 'i/IMG_EA'),
    loadRoP3RecordImageImpl(c, 'i/IMG_GO_GRA'),
    loadRoP3RecordImageImpl(c, 'i/MGR_TITLE'),
    loadRoP3RecordImageImpl(c, 'i/MGR_PRESS'),
    loadRoP3RecordImagesImpl(c, 'i/MGR_GUI'),
    loadRoP3RecordImagesImpl(c, 'i/MGR_CM'),
    loadRoP3RecordImagesImpl(c, 'i/MGR_GM'),
    loadRoP3RecordImagesImpl(c, 'i/MGR_QUICK'),
    loadRoP3RecordImagesImpl(c, 'i/MGR_TITLESPR'),
    loadRoP3RecordImageImpl(c, 'i/IMG_TITLEBACK'),
    loadRoP3RecordImagesImpl(c, 'i/MGR_TIMER'),
    loadRoP3RecordImagesImpl(c, 'i/MGR_GOV'),
  ]);
  const banks = {
    'i/IMG_TITLE_GRA': [titleGra],
    'i/IMG_GRADE_12': [grade12],
    'i/IMG_EA': [eaImg],
    // GameOver drawGra strip: the 18x137 tile the fail-closed paint
    // reads as banks['i/IMG_GO_GRA'] (a BARE image — the committed
    // paintRoP3GameOverPlan reads .width/.height off the slot, never an
    // array; a missing record throws here at bundle build, never a
    // silently blank gameover).
    'i/IMG_GO_GRA': goGra,
    // Sprite-op containers for the shell plans (the sprite renderer is
    // drawSpriteCell3 in src/packs/rop3/presentation/render/sprite.js; the raw container cell
    // is real RoP3 art, never invented).
    TITLE: [mgrTitle],
    PRESS: [mgrPress],
    // [rop3-host-r4]
    // HUD band chrome: every staged i/MGR_GUI gbm child in manifest order
    // (GameFrame_drawUIBack @0x507f8 draws the _cGUIImage strip, name
    // literal @0x9ff50, rec 82, 31 children). The frame-loop band painter
    // indexes this array by the plan's child. i/MGR_GM (rec 78, _cGMImage
    // @0xbcc14) is a DIFFERENT bank kept for the GameMenu captions
    // (src/packs/rop3/presentation/render/menu.js:281).
    'i/MGR_GUI': mgrGui,
    'i/MGR_CM': mgrCm, // MissionData_drawBase child 0x10 (_cCMImage)
    'i/MGR_GM': mgrGm,
    // GameFrame_drawUIBack(0,7,3) non-hero actor icon: _cQMImage child 2
    // (i/MGR_QUICK @0x5076c-0x50780, GOT+0x210), a different bank from
    // the HUD strip's i/MGR_GUI.
    'i/MGR_QUICK': mgrQuick,
    // GameFrame_loadTitleImg @0x4fbe0: s/SPR_TITLESPR + i/MGR_TITLESPR
    // (the 9-child/16-action room banner) and i/IMG_TITLEBACK @0x4fc18
    // (the 164x126 card states 9..16 slide in).
    'i/MGR_TITLESPR': mgrTitleSpr,
    'i/IMG_TITLEBACK': [titleBack],
    // Chapter countdown strip: every staged i/MGR_TIMER gbm child in
    // manifest order (plate 50x21 + digit/colon strip 99x14) — the seam
    // painter indexes this array by the plan's child.
    'i/MGR_TIMER': mgrTimer,
  };
  // GameOver sprite actions (s/SPR_GOV cells 8/33/33): the parsed record
  // the fail-closed paint reads as sprites.GOV. Validated exact-EOF
  // before it enters the bundle — a short record throws here, never a
  // silently stalled state-1 machine.
  const sprites = { GOV: loadRoP3GameOverSpriteImpl(c), TITLESPR: loadRoP3SpriteRecordImpl(c, 's/SPR_TITLESPR') };
  // [P3-C36] EventMgr_loadGameOver @0x43914: SP_loadSpResS(&_cSprGameOver,
  // "s/SPR_GOV" @0x9fe10, "i/MGR_GOV" @0x9fe20) @0x4395c — every staged
  // child in manifest (child) order: 63x142, 2x10, 119x25. The blit reads
  // this as spriteImages.GOV (paintRoP3GameOverPlan sprite arm).
  const spriteImages = {
    GOV: mgrGov,
    TITLESPR: Array.isArray(banks['i/MGR_TITLESPR']) ? banks['i/MGR_TITLESPR'] : [],
  };
  const font = c.rop3.fontRenderable && c.rop3.pack3.glyphFont
    ? { font: c.rop3.pack3.glyphFont, layout: layoutRoP3HfText, drawPage: drawRoP3Page }
    : null;
  return { banks, spriteCells: {}, sprites, spriteImages, font };
}

/** Parsed s/SPR_GOV record for the gameover bundle slot (fail closed).
 * @param {any} c
 * @returns {any}
 */
function loadRoP3GameOverSpriteImpl(c) {
  const record = parseStagedSprite(requireSpritePayload(pack3Of(c), 's/SPR_GOV'));
  validateRoP3GameOverSprite(record);
  return record;
}

/**
 * Serialize the host-art build: one in-flight promise, cached result, and a
 * failure clears the promise so a later frame can retry.
 * @param {any} c
 * @returns {Promise<any>}
 */
function ensureRoP3HostArtImpl(c) {
  if (c.state.art.hostArt) return Promise.resolve(c.state.art.hostArt);
  if (!c.state.art.hostArtPromise) {
    c.state.art.hostArtPromise = buildRoP3HostArtImpl(c)
      .then(/** @param {any} art @returns {any} */ (art) => {
        c.state.art.hostArt = art;
        return art;
      })
      .catch(/** @param {any} error @returns {any} */ (error) => {
        c.state.art.hostArtPromise = null;
        throw error;
      });
  }
  return c.state.art.hostArtPromise;
}

/**
 * Native u8 cell reader: an integer 0..255 passes through, anything else
 * falls back to `d`.
 * @param {any} v
 * @param {number} [d]
 * @returns {number}
 */
function rop3U8Or(v, d = 0) {
  return Number.isInteger(v) && v >= 0 && v <= 255 ? v : d;
}

/**
 * Fixed-width byte-bank slice: truncate to `n` and pad with `fill`; a
 * non-array cell becomes an all-`fill` bank (native init).
 * @param {any} v
 * @param {number} n
 * @param {number} [fill]
 * @returns {any[]}
 */
function rop3SliceOrFill(v, n, fill = 0) {
  if (!Array.isArray(v)) return new Array(n).fill(fill);
  const out = v.slice(0, n);
  while (out.length < n) out.push(fill);
  return out;
}

// [rop3-parity-lifecycle] GameFrame_getTimerLimit @0x50040 /
// getRTimerLimit @0x4fdb0 = limit - accumulated elapsed (the REMAINING
// time; every save path paused the clocks first, folding elapsed).
// +0x58 and +0x49 are both written by RTimerOn @0x4fe74/@0x4febc and
// cleared by RTimerOff/RTimerInit; +0x29 is TimerOn's style byte
// (@0x501d8) and RTimerOn's 1 (@0x4fe90).
// getTimerLimit @0x50040 / getRTimerLimit @0x4fdb0 = limit - BANK: drop
// the stored draw gap the port holds inside elapsedMs between polls (a
// banked pause already zeroed it, so this only bites on an unpaused read).
/**
 * Banked milliseconds inside a timer cell: elapsed minus the stored draw
 * gap the port holds between polls.
 * @param {any} t
 * @returns {number}
 */
function rop3TimerBankMs(t) {
  return (Number.isFinite(t.elapsedMs) ? t.elapsedMs : 0)
    - (Number.isFinite(t._pollGapMs) ? t._pollGapMs : 0);
}

/**
 * Remaining native timer limit (0 when the cell is unarmed).
 * @param {any} t
 * @returns {number}
 */
function rop3TimerRemainingMs(t) {
  return Number.isFinite(t.limitMs) && t.limitMs !== 0
    ? Math.trunc(t.limitMs - rop3TimerBankMs(t)) : 0;
}

// ---- native dg_u run-record projection --------------------------------
// [rop3-host-r4]
// The saves codec (src/packs/rop3/domain/saves.js) speaks the NATIVE 1099-byte
// "dg_u" field names; the port VM tracks a subset under its own names
// (tickTimeS, swCharBytes, timer2, ...). The seam below is the ONE place
// that projects VM -> record on save and record -> VM on load. Banks are
// read live — the same cells exportRoP3Checkpoint reads. Absent cells fall
// back to native init via slice().
/**
 * Project the live VM run state onto the native `dg_u` field names.
 * @param {any} c
 * @returns {any}
 */
function projectRoP3RunRecordImpl(c) {
  const session = c.rop3.session;
  const g = session.game;
  const chapter = g.timer2 ?? { limitMs: 0, paused: true };
  const r = g.rTimer ?? { limitMs: 0 };
  const rOn = g.rTimerOn === true && r.limitMs > 0 ? 1 : 0;
  const m0 = g.mode0FrameFlags;
  return {
    timerVisible: g.timerFlag29 ? 1 : 0, // the sticky GameFrame+0x29 byte (VM-tracked)
    rTimerVisible: m0 ? m0.r58 : rOn,
    chapterTimerOn: m0 ? m0.r49 : rOn,
    timerLimitMs: rop3TimerRemainingMs(chapter),
    rTimerLimitMs: rop3TimerRemainingMs(r),
    analogKey0: rop3SliceOrFill(g.analogKey0, 4),
    isMiniMapOn: rop3U8Or(g.isMiniMapOn),
    mapId: rop3U8Or(session.mapId),
    miniMapIdx: rop3U8Or(g.miniMapIdx), // [P3-C31] saveDGameData @0x4e464 ldrb -> @0x4e4b8 dg_u+0x19: the RAW byte (255 stays 255)
    heroChar: rop3U8Or(g.heroChar),
    tickTime: Number.isInteger(g.tickTimeS) ? g.tickTimeS : -1,
    tickEvtNum: Number.isInteger(g.tickEvtNum) ? g.tickEvtNum : -1,
    timeCharCurIdx: rop3U8Or(g.timeCharCurIdx),
    timeTimeCurIdx: rop3U8Or(g.timeTimeCurIdx),
    goalIdx: Number.isInteger(g.goalIdx) ? g.goalIdx : -1,
    charHp: rop3SliceOrFill(g.charHp, 5),
    switchCharBytes: rop3SliceOrFill(g.swCharBytes, 4),
    passCharBytes: rop3SliceOrFill(g.passCharBytes, 4),
    swEventBytes: rop3SliceOrFill(g.swEventBytes, 94),
    swSituBytes: rop3SliceOrFill(g.swSituBytes, 8),
    eachMapSituBytes: rop3SliceOrFill(g.eachMapSituBytes, 7),
    norObjBytes: rop3SliceOrFill(g.norObjBytes, 276),
    doorBytes: rop3SliceOrFill(g.doorBytes, 69),
    doorExistBytes: rop3SliceOrFill(g.doorExistBytes, 69),
    topObjBytes: rop3SliceOrFill(g.topObjBytes, 69),
    topObjMotBytes: rop3SliceOrFill(g.topObjMotBytes, 138),
    parObjBytes: rop3SliceOrFill(g.parObjBytes, 35),
    zoneObjBytes: rop3SliceOrFill(g.zoneObjBytes, 152),
    timelineBytes: rop3SliceOrFill(g.timelineBytes, 132, 0xff),
    timelineCharBytes: rop3SliceOrFill(g.timelineCharBytes, 4),
  };
}

/**
 * Land the persisted dg_u byte banks onto the VM's live bank names.
 * @param {any} g
 * @param {any} rec
 * @returns {void}
 */
function landRoP3RunBanks(g, rec) {
  // [rop3-host-r4]
  if (Array.isArray(rec.swEventBytes)) g.swEventBytes = [...rec.swEventBytes];
  if (Array.isArray(rec.swSituBytes)) g.swSituBytes = [...rec.swSituBytes];
  if (Array.isArray(rec.switchCharBytes)) g.swCharBytes = [...rec.switchCharBytes];
  if (Array.isArray(rec.passCharBytes)) g.passCharBytes = [...rec.passCharBytes];
  if (Array.isArray(rec.charHp)) g.charHp = [...rec.charHp];
  if (Array.isArray(rec.analogKey0)) g.analogKey0 = [...rec.analogKey0];
  if (Array.isArray(rec.eachMapSituBytes)) g.eachMapSituBytes = [...rec.eachMapSituBytes];
  if (Array.isArray(rec.norObjBytes)) g.norObjBytes = [...rec.norObjBytes];
  if (Array.isArray(rec.doorBytes)) g.doorBytes = [...rec.doorBytes];
  if (Array.isArray(rec.doorExistBytes)) g.doorExistBytes = [...rec.doorExistBytes];
  if (Array.isArray(rec.topObjBytes)) g.topObjBytes = [...rec.topObjBytes];
  if (Array.isArray(rec.topObjMotBytes)) g.topObjMotBytes = [...rec.topObjMotBytes];
  if (Array.isArray(rec.parObjBytes)) g.parObjBytes = [...rec.parObjBytes];
  if (Array.isArray(rec.zoneObjBytes)) g.zoneObjBytes = [...rec.zoneObjBytes];
  if (Array.isArray(rec.timelineBytes)) g.timelineBytes = [...rec.timelineBytes];
  if (Array.isArray(rec.timelineCharBytes)) g.timelineCharBytes = [...rec.timelineCharBytes];
}

/**
 * Land the persisted dg_u scalar cells (loadDGameData 0x4df00/0x4df80/
 * 0x4dfac writes).
 * @param {any} g
 * @param {any} rec
 * @returns {void}
 */
function landRoP3RunScalars(g, rec) {
  if (Number.isInteger(rec.heroChar)) g.heroChar = rec.heroChar;
  if (Number.isInteger(rec.timeCharCurIdx)) g.timeCharCurIdx = rec.timeCharCurIdx;
  if (Number.isInteger(rec.timeTimeCurIdx)) g.timeTimeCurIdx = rec.timeTimeCurIdx;
  if (Number.isInteger(rec.goalIdx)) g.goalIdx = rec.goalIdx;
  if (Number.isInteger(rec.tickTime)) g.tickTimeS = rec.tickTime;
  if (Number.isInteger(rec.tickEvtNum)) g.tickEvtNum = rec.tickEvtNum;
  if (Number.isInteger(rec.miniMapIdx)) g.miniMapIdx = rec.miniMapIdx & 0xff; // [P3-C31] loadDGameData @0x4df80/@0x4dfac; the map load then re-stamps SCR[5]
  if (Number.isInteger(rec.isMiniMapOn)) g.isMiniMapOn = rec.isMiniMapOn;
}

/**
 * Mode-2 restart item bag: only the it_e bag lands, filtered to the coll
 * rewards (initItemData 0x4d5a4 -> 0x69680).
 * @param {any} g
 * @param {any} decoded
 * @returns {void}
 */
function landRoP3CollItemBag(g, decoded) {
  const raw = decoded?.item?.itemSlots;
  if (Array.isArray(raw)) g.itemSlots = raw.filter(isCollItemRop3); // initItemData @0x4d5a4 -> @0x69680 (166..169)
}

/**
 * Continue-mode item bag: Item_setSaveData 0x6a10c restores the record
 * wholesale.
 * @param {any} g
 * @param {any} decoded
 * @returns {void}
 */
function landRoP3SavedItemBag(g, decoded) {
  const raw = decoded?.item?.itemSlots;
  if (Array.isArray(raw)) g.itemSlots = [...raw];
}

/**
 * Apply the native mode-0 flag cells (StartMenu_initVal 0x8ef58 ->
 * loadDGameData(0) 0x4dea0): only +0x29/+0x58/+0x49 are restored.
 * @param {any} g
 * @param {any} rec
 * @returns {void}
 */
function applyRoP3Mode0FrameState(g, rec) {
  g.timerFlag29 = rec.timerVisible === 1 ? 1 : 0;
  g.rTimerOn = rec.rTimerVisible === 1;
  g.mode0FrameFlags = {
    r58: rec.rTimerVisible === 1 ? 1 : 0,
    r49: rec.chapterTimerOn === 1 ? 1 : 0,
  };
}

/**
 * Arm a loaded timer PAUSED with a fresh elapsed; the stored limit is the
 * REMAINING time (GameFrame_loadTimer 0x5024c / loadRTimer 0x4ff0c).
 * @param {any} t
 * @param {any} limitMs
 * @param {number} style
 * @returns {void}
 */
function armRoP3LoadedTimer(t, limitMs, style) {
  if (!t) return;
  // loadTimer/loadRTimer arm a FRESH elapsed: the fresh bank holds no
  // drawTimer sample gap yet (mirrors _roP3TimerOn / checkpoint import).
  t.elapsedMs = 0; t._pollGapMs = 0; t.paused = true;
  if (Number.isSafeInteger(limitMs) && limitMs > 0) { t.limitMs = limitMs; t.loaded = true; t.style = style; }
  else { t.limitMs = 0; t.loaded = false; }
}

/**
 * Continue-mode timer restore: the frame flag cells plus the two armed
 * timers (loadDGameData(1) 0x4df00/0x4df18/0x4df34 then loadTimer and
 * loadRTimer).
 * @param {any} g
 * @param {any} rec
 * @returns {void}
 */
function applyRoP3LoadedTimers(g, rec) {
  g.timerFlag29 = rec.timerVisible === 1 ? 1 : 0; // loadDGameData @0x4df00 (== 1 test)
  armRoP3LoadedTimer(g.timer2, rec.timerLimitMs, g.timerFlag29);
  armRoP3LoadedTimer(g.rTimer, rec.chapterTimerOn === 1 ? rec.rTimerLimitMs : 0, 0);
  if (g.rTimer?.loaded === true) g.timerFlag29 = 1; // loadRTimer -> RTimerOn @0x4fe90
  g.rTimerOn = rec.rTimerVisible === 1;
}

/**
 * Import a decoded run envelope onto the live VM state. `full` selects the
 * continue/restart shape; `mode0` selects the title-side dg_u path.
 * @param {any} c
 * @param {any} decoded
 * @param {any} __opts
 * @returns {void}
 */
function importRoP3RunRecordImpl(c, decoded, __opts) {
  const { full, mode0 = false } = __opts ?? {};
  const g = c.rop3.session.game;
  // kg_h persistent meta lands in BOTH modes (native loadKGameData
  // @0x4dcb8 runs on continue AND on restart-keep-meta): onto the keys
  // gameplay actually reads (game.sw* banks, profile.endings), never the
  // codec-named dead keys applyLoad writes. Unsourced counters/banks are
  // skipped fail-closed inside applyProfileSave.
  if (decoded?.profile) {
    applyProfileSave(g, c.rop3.session.profile, decoded.profile, { full });
  }
  const rec = decoded?.run;
  if (!full) {
    g.mode0FrameFlags = null;
    // [rop3-parity-lifecycle] mode 2 (@0x4e950): dg_u is NEVER read —
    // initDGameData already ran (resetRoP3Run); only the it_e bag lands,
    // filtered to the coll rewards (Item_removeAllExceptCollItem @0x69680).
    landRoP3CollItemBag(g, decoded);
    return;
  }
  if (!rec) return;
  landRoP3RunBanks(g, rec);
  landRoP3RunScalars(g, rec);
  // StartMenu_initVal @0x8ef58 calls GameData_loadDGameData(0) @0x4dea0:
  // restores +0x29/+0x58/+0x49 (@0x4df00/@0x4df18/@0x4df34), skips
  // loadTimer/loadRTimer when r0 == 0 (@0x4df30 cmp r6,#0), writes dg_u[0x18]
  // to _mapToLoad (not _curMapNum, so session.mapId stays untouched), and
  // does not call GameData_loadItemData.
  if (mode0) {
    applyRoP3Mode0FrameState(g, rec);
    return;
  }
  g.mode0FrameFlags = null;
  // [rop3-parity-lifecycle] loadDGameData(1) @0x4df00/@0x4df18/@0x4df34
  // restores frame +0x29/+0x58/+0x49, then GameFrame_loadTimer @0x5024c
  // (limit > 0 -> TimerOn(limit, +0x29) + TimerPause(1): armed PAUSED
  // with a FRESH elapsed — the stored limit is the REMAINING time) and
  // GameFrame_loadRTimer @0x4ff0c (limit > 0 AND +0x49 -> RTimerOn +
  // pause, else RTimerInit). The 'chapterTimerOn' lane IS +0x49.
  applyRoP3LoadedTimers(g, rec);
  // continue (mode 1 @0x4e97c): loadItemData -> Item_setSaveData @0x6a10c restores
  // the record wholesale; decodeItemSave yields the u8 types the VM bag holds.
  landRoP3SavedItemBag(g, decoded);
}

// CSV_getByte @0x6a6e0 is `ldrsb r0, [r0, r3]`. A null _pItemData[6] faults
// the guest. Later keys, pointers and frames do not run until reload.
/**
 * Latch the native-fault state and publish every diagnostic dataset key.
 * @param {any} c
 * @param {any} error
 * @returns {void}
 */
function rop3HaltNativeFaultImpl(c, error) {
  c.state.session.nativeFaulted = true;
  const msg = String((/** @type {any} */ (error))?.message ?? error);
  c.canvas.dataset.rop3HostError = msg;
  c.canvas.dataset.rop3SoftkeyError = msg;
  c.canvas.dataset.rop3State = 'faulted';
  c.canvas.dataset.rop3VmState = 'faulted';
}

/**
 * Install the art, item-table and run-record lane on the shared host context.
 * Every installed method dereferences `c` (and `c.state`) dynamically; the
 * item tables are built eagerly when the boot content is already present.
 * @param {any} c
 * @returns {any} the installed API record
 */
export function createRop3ArtSavesHost(c) {
  const api = {
    /** @returns {any} */
    buildRop3ItemData: () => buildRop3ItemDataImpl(c),
    /** @param {string} name @returns {Promise<any>} */
    loadRoP3RecordImage: /** @param {any} name @returns {any} */ (name) => loadRoP3RecordImageImpl(c, name),
    /** @param {string} name @returns {Promise<any[]>} */
    loadRoP3RecordImages: /** @param {any} name @returns {any} */ (name) => loadRoP3RecordImagesImpl(c, name),
    /** @param {string} name @returns {any} */
    loadRoP3SpriteRecord: /** @param {any} name @returns {any} */ (name) => loadRoP3SpriteRecordImpl(c, name),
    /** @returns {any} */
    rop3StimerImage: () => rop3StimerImageImpl(c),
    /** @returns {Promise<any>} */
    buildRoP3HostArt: () => buildRoP3HostArtImpl(c),
    /** @returns {any} */
    loadRoP3GameOverSprite: () => loadRoP3GameOverSpriteImpl(c),
    /** @returns {Promise<any>} */
    ensureRoP3HostArt: () => ensureRoP3HostArtImpl(c),
    /** @returns {any} */
    projectRoP3RunRecord: () => projectRoP3RunRecordImpl(c),
    /** @param {any} decoded @param {{ full?: boolean, mode0?: boolean }} [options] @returns {void} */
    importRoP3RunRecord: /** @param {any} decoded @param {any} options @returns {any} */ (decoded, options) => importRoP3RunRecordImpl(c, decoded, options),
    /** @param {any} error @returns {void} */
    rop3HaltNativeFault: /** @param {any} error @returns {any} */ (error) => rop3HaltNativeFaultImpl(c, error),
  };
  Object.assign(c, api);
  if (c.rop3?.pack3?.contentJson) c.buildRop3ItemData();
  return api;
}
