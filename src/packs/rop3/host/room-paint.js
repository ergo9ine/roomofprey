/**
 * Pack-3 (`검은방 3` / Room of Prey 3) host room/dialogue paint lane.
 *
 * Owns the published room stats and VM snapshot, the GameFrame HUD band
 * (drawGameBotUI + drawGameSituation + drawTimer) and the room-title banner,
 * the room + dialogue painter, and the post-terminal room refresh. Extracted
 * from `src/packs/rop3/index.js` lines 5231-5570; every ARM `@0x...`
 * provenance comment and `canvas.dataset.rop3*` key is preserved verbatim.
 * All shared mutable state lives on `c.state.<group>.<field>` (see
 * `./state.js`) and every cross-lane method is called dynamically through
 * `c.<fn>(...)`. Stage 3C-1b is ADDITIVE ONLY: `src/packs/rop3/index.js`
 * keeps its local copies until the follow-up cutover.
 */

import { rop3MiniMapIdxS8 } from '../core/state.js';
import {
  commitRoP3TitleBannerCell,
  describeChapterClock,
  describeHudBandDraw,
  describeHudSituationDraw,
  describeHudTitleBannerDraw,
  paintChapterClock,
  paintRoP3HudBand,
  paintRoP3HudTitleBanner,
  rop3TitleBannerDrawCell,
  ROP3_HUD_SITU,
} from '../render/hud.js';
import { getCharName, getRoP3RoomTitleNative, miniMapFloor } from '../resources/catalogs.js';

/**
 * Resolve a caller option with its native destructuring default: only
 * `undefined` falls back, so an explicit `null`/`false` keeps its value.
 * @param {any} value
 * @param {any} fallback
 * @returns {any}
 */
function rop3OptionOrDefault(value, fallback) {
  return value === undefined ? fallback : value;
}

// ------------------------------- publishing ------------------------------
// [rop3-host-r4]
/**
 * Publish the room draw stats under the `canvas.dataset.rop3*` keys the phone
 * cases read (drawn counts, never placement metadata).
 * @param {any} c
 * @param {any} room
 * @returns {void}
 */
function publishRoP3RoomStats(c, room) {
  if (!room) return;
  const d = c.canvas.dataset;
  d.rop3Sprites = String(room.spritesDrawn ?? room.sprites ?? 0);
  d.rop3Markers = String(room.markers ?? 0);
  d.rop3Parts = String(room.partsDrawn ?? room.markers ?? 0);
  d.rop3Doors = String(room.doors ?? 0);
  const cu = room.closeUp; // [P3-C22] EventMgr_drawCloseUp @0x4684c paint result (or 'none')
  d.rop3CloseUp = cu ? (cu.painted ? `${cu.image}@${cu.x},${cu.y}:${cu.blur}` : `${cu.image}:${cu.reason}`) : 'none';
}

/**
 * Publish the live VM snapshot (map / state / wait / inventory / banks) and
 * the dialogue mirror under the `rop3Vm*` / `rop3Dialogue*` dataset keys.
 * @param {any} c
 * @returns {void}
 */
function publishRoP3VmState(c) {
  const session = c.rop3.session;
  let snap;
  try { snap = session.snapshot(); } catch { /* expected: a torn-down VM has no snapshot; the last published state stands */ return; }
  const d = c.canvas.dataset;
  d.rop3Map = String(snap.mapId);
  d.rop3VmMap = String(snap.mapId);
  const state = snap.error ? 'blocked' : (snap.wait === null ? 'idle' : `wait:${snap.wait}`);
  d.rop3State = state;
  d.rop3VmState = state;
  d.rop3VmIdle = (!snap.error && snap.wait === null && (snap.queue?.length ?? 0) === 0) ? '1' : '0';
  try { const sv = session.situView(); d.rop3SituState = `${sv.on}:${sv.mode}:${sv.count}`; } catch { /* expected: publish is best-effort; an unreadable situ view keeps the prior value */ }
  d.rop3Inventory = JSON.stringify(Array.isArray(snap.inventory) ? snap.inventory : []);
  d.rop3Items = d.rop3Inventory;
  publishRop3VmBanks(d, session);
  if (snap.wait === 'dialogue' && snap.dialogue) {
    d.rop3DialogueState = 'held';
    d.rop3DialogueText = String(snap.dialogue.rawText ?? '');
  } else {
    d.rop3DialogueState = snap.wait === null ? 'idle' : `wait:${snap.wait}`;
  }
}

/**
 * Publish the raw VM banks (switch / door / timeline / playtime / minimap /
 * pending request) straight off the run state, each read best-effort.
 * @param {any} d
 * @param {any} session
 * @returns {void}
 */
function publishRop3VmBanks(d, session) {
  // The switch bank (the case-proof half of the minigame mount): the live
  // _switchEvent bytes serialized straight from the VM run state with no
  // transformation, plus the raw pending request. A case can trust a SUC
  // assertion off this bank because it is the same array resolveMinigame
  // writes before the origin room re-enters.
  try { d.rop3SwitchBank = JSON.stringify(session.game.swEventBytes ?? []); } catch { /* expected: publish is best-effort; a minimal session keeps the prior bank */ }
  // [rop3-host-r4]
  try { d.rop3DoorBank = JSON.stringify(session.game.doorBytes ?? []); } catch { /* expected: publish is best-effort; a minimal session keeps the prior bank */ }
  try { d.rop3TimelineBank = JSON.stringify(session.game.timelineBytes ?? []); } catch { /* expected: publish is best-effort; a minimal session keeps the prior bank */ }
  try { d.rop3PlayTimeMs = JSON.stringify(session.game.playTimeMs ?? 0); } catch { /* expected: publish is best-effort; a minimal session keeps the prior value */ }
  try { d.rop3MiniMapIdx = String(session.game.miniMapIdx ?? ''); } catch { /* expected: publish is best-effort; a minimal session keeps the prior index */ } // [P3-C31] raw _iMiniMapIdx
  try { d.rop3Pending = JSON.stringify(session.pendingRequest ?? null); } catch { /* expected: publish is best-effort; a minimal session keeps the prior request */ }
}

/** [P3-C23] GameFrame_Render @0x51e14: GameFrame_drawGameSituation @0x50ac8
 *  right after drawGameBotUI @0x51e10 (then the (0,7,3) name arm @0x51e24 —
 *  no pixel overlap — and drawTimer @0x51e30). Its ONLY caller is
 *  GameFrame_Render, so the strip lands only on a GameFrame frame
 *  (situView().gameFrame): never under an EventMgr frame (dialogue, select,
 *  popup, close-up, delay/yield/screenFx, title) nor a shell element
 *  (GameMenu / leaves). QuickSave_Render @0x533ac calls GameFrame_Render, so
 *  the in-room save notice repaints it frozen (the VM does not tick there).
 * @param {any} c
 * @param {{ CX: number, CY: number, W: number, H: number, dpy: number }} lcd
 * @param {any} art
 * @returns {void}
 */
function paintRoP3SituationFromLoop(c, lcd, art) {
  const d = c.canvas.dataset;
  const view = c.rop3.session.situView();
  if (view.mode === 0) { d.rop3SituPaint = 'situ:off'; return; }
  const shell = c.state.shell.shell;
  if (shell.menu || shell.leaf) { d.rop3SituPaint = 'situ:shell'; return; }
  if (!view.gameFrame) { d.rop3SituPaint = `situ:event:${view.mode}:${view.count}`; return; }
  const gui = Array.isArray(art?.banks?.[ROP3_HUD_SITU.record]) ? art.banks[ROP3_HUD_SITU.record] : null;
  const unitWidth = gui?.[ROP3_HUD_SITU.unitChild]?.width;
  if (!Number.isInteger(unitWidth) || unitWidth <= 0) {
    d.rop3SituPaint = `situ:missing:${ROP3_HUD_SITU.record}[${ROP3_HUD_SITU.unitChild}]`;
    return;
  }
  const ops = describeHudSituationDraw({ mode: view.mode, count: view.count, unitWidth, lcd });
  const audit = paintRoP3HudBand(c.renderer.ctx, { suppressed: false, ops, lcd }, art);
  const op = ops[0];
  d.rop3SituPaint = `situ:${view.mode}:${view.count}:${op.x},${op.y}:${op.child}`
    + (audit.missing.length ? `:missing:${audit.missing.join(',')}` : '');
}

/**
 * Classify the frame owner the native render callbacks imply (P3-S21-16):
 * the GameFrame owns drawGameBotUI/drawGameSituation/drawTimer, a select
 * EventMgr frame owns drawGameBotUI only, and every other EventMgr frame
 * draws neither.
 * @param {any} session
 * @param {boolean} midDrawGameFrame
 * @returns {'gameFrame'|'select'|'event'}
 */
function resolveRop3BandOwner(session, midDrawGameFrame) {
  if (session?.situView) {
    if (session.situView().gameFrame) return 'gameFrame';
    return session.wait === 'select' ? 'select' : 'event';
  }
  if (midDrawGameFrame || session?.wait === null) return 'gameFrame';
  return session.wait === 'select' ? 'select' : 'event';
}

/**
 * Pick the sprite image entry out of a room-title banner paint audit.
 * @param {any} audit
 * @returns {any} the sprite image record or null
 */
function findRop3BannerSprite(audit) {
  for (const image of audit?.images ?? []) {
    if (image?.kind === 'sprite') return image;
  }
  return null;
}

// GameFrame_drawTitle's sequential banner cell: _cSprTitle+0x40, reset by
// GameFrame_loadTitleImg @0x4fbe0 (SP_loadSpResS), drawn then
// post-incremented per rendered native frame @0x4faf0/@0x4fb24. The host
// can repaint the same VM step several times (rAF between 50 ms frames);
// hud.js owns the "one advance per native step" rule. The cell state itself
// is `c.state.frame.titleBanner` (created by `createRop3HostState`).
/** [p3-G2] GameFrame_Render @0x51e40-54 / EventMgr_Render @0x4c190-1a0:
 *  banner bit-7 gate then tail-b GameFrame_drawTitle @0x4f978 (the VM owns
 *  the state byte). It is the one layer BOTH owners draw.
 * @param {any} c
 * @param {{ CX: number, CY: number, W: number, H: number, dpy: number }} lcd
 * @param {any} art
 * @param {number} step
 * @returns {void}
 */
function paintRop3BandBanner(c, lcd, art, step) {
  const d = c.canvas.dataset;
  const state = c.state.frame.titleBanner;
  if (step < 0) {
    commitRoP3TitleBannerCell(state, -1, 0);
    d.rop3TitlePaint = 'banner:off';
    return;
  }
  // GameFrame_loadTitleImg @0x4fc44-58; SP_loadSpResS resets cell word (+0x40).
  // Repaint keeps cell; only new native step advances (@0x4fb20-24).
  const cell = rop3TitleBannerDrawCell(state, step);
  const g = c.rop3.session.game;
  const policy = c.patchPolicy ?? null;
  const roomTitle = c.rop3ShellCatalog(getRoP3RoomTitleNative, rop3MiniMapIdxS8(g));
  const floor = miniMapFloor(rop3MiniMapIdxS8(g));
  const bannerOps = describeHudTitleBannerDraw({ step, roomTitle, lcd, floor, cell, policy });
  const bannerAudit = paintRoP3HudTitleBanner(c.renderer.ctx, bannerOps, art, { policy });
  const spriteImage = findRop3BannerSprite(bannerAudit);
  commitRoP3TitleBannerCell(state, step, spriteImage?.drawnCell ?? cell);
  d.rop3TitlePaint = `banner:${step}:${spriteImage?.drawnCell ?? cell}:${bannerAudit.painted}ops`
    + (bannerAudit.missing.length ? `:missing:${bannerAudit.missing.join(',')}` : '');
}

/**
 * drawTimer @0x51e30: live display halves + DPY; clockFrame from tick (S18-13).
 * EventMgr_drawSelect @0x49434 paints drawGameBotUI only — drawTimer @0x5129c
 * has no caller outside GameFrame_Render/MiniGame_Render.
 * @param {any} c
 * @param {any} art
 * @param {{ CX: number, CY: number, W: number, H: number, dpy: number }} lcd
 * @param {any} wait
 * @param {boolean} gameFrameOwner
 * @returns {void}
 */
function paintRop3BandClockStrip(c, art, lcd, wait, gameFrameOwner) {
  const d = c.canvas.dataset;
  if (!gameFrameOwner) {
    d.rop3ClockPaint = `strip:suppressed:${wait}`;
    return;
  }
  const session = c.rop3.session;
  const clockFrame = session.timerHudFrame && session.timerHudFrame.tickSeq === session._tickSeq
    ? session.timerHudFrame
    : null;
  const clockAudit = paintChapterClock(c.renderer.ctx,
    describeChapterClock(session.game, lcd, wait, clockFrame, { policy: c.patchPolicy ?? null }), art);
  d.rop3ClockPaint = `strip:${clockAudit.painted}ops`
    + (clockAudit.missing.length ? `:missing:${clockAudit.missing.join(',')}` : '');
}

/**
 * Resolve the two EventMgr suppressions that pre-empt the band: no decoded
 * `td/T_D_IG` touch bank, a dialogue-owned frame, or a close-up-owned frame.
 * A mid-Map_drawMap(1) GameFrame frame (cursor OK/edge event started
 * @0x51e0c) still finishes its own drawGameBotUI pass @0x51e10-@0x51e54.
 * @param {any} c
 * @param {any} session
 * @returns {{ decoded: any, midDrawGameFrame: boolean, reason: string|null }}
 */
function resolveRop3BandSuppression(c, session) {
  const decoded = c.state.art.touchLayouts?.['td/T_D_IG'] ?? null;
  if (!decoded) return { decoded, midDrawGameFrame: false, reason: 'band:no-touch-bank' };
  const midDrawGameFrame = session._situMidDrawFrame === true && session.situView().gameFrame === true;
  if (!midDrawGameFrame && session.wait === 'dialogue') {
    // EventMgr frame owns it — the native never reaches drawGameBotUI.
    return { decoded, midDrawGameFrame, reason: 'band:suppressed:dialogue' };
  }
  // [P3-C22] a close-up frame is an EventMgr_Render frame: drawCloseUp @0x4c408 blits the full-screen
  // snapshot; GameFrame_drawGameBotUI is reached only from GameFrame_Render @0x51e10 / EventMgr_drawSelect @0x49434.
  // When a cursor OK/edge event started mid-Map_drawMap(1) (@0x51e0c), the active GameFrame_Render still
  // finishes @0x51e10-@0x51e54 before the next frame's EventMgr_Render takes over.
  if (!midDrawGameFrame && c.rop3.closeUpView?.()) {
    return { decoded, midDrawGameFrame, reason: 'band:suppressed:closeUp' };
  }
  return { decoded, midDrawGameFrame, reason: null };
}

/**
 * [P3-C52] GameData_getCurUserIsHero @0x4c55c: ldrsb _useData+3 (@0x4c570) == ldrsb _iCurPlayerIdx
 * (@0x4c578, 0xb2d04) -> 1; GameFrame_Render's drawUIBack(0, 7, 3) @0x51e24 then skips the whole
 * name arm (@0x50754 bl, @0x5075c bne 0x507cc): icon child 2 + getCharName + DrawOutlineText.
 * @param {any} d
 * @param {any} g
 * @returns {{ hero: number, curUserIsHero: boolean }}
 */
function publishRop3HudNameGate(d, g) {
  const hero = Number.isInteger(g?.useDataChar) ? g.useDataChar
    : (Number.isInteger(g?.heroChar) ? g.heroChar : 0);
  const actorS8 = (hero << 24) >> 24;
  const heroS8 = ((Number.isInteger(g?.heroChar) ? g.heroChar : 0) << 24) >> 24;
  const curUserIsHero = actorS8 === heroS8;
  d.rop3HudNameGate = curUserIsHero ? 'hero' : `actor:${actorS8}`;
  return { hero, curUserIsHero };
}

/**
 * Paint the committed drawGameBotUI band plan against the LIVE 0x16 art and
 * publish its audit; a suppressed plan paints nothing and publishes why.
 * @param {any} c
 * @param {{ decoded: any, hero: number, curUserIsHero: boolean, wait: any, lcd: any, art: any }} planCtx
 * @returns {'painted'|'suppressed'}
 */
function paintRop3BandPlan(c, planCtx) {
  const d = c.canvas.dataset;
  const gui = Array.isArray(planCtx.art?.banks?.['i/MGR_GUI']) ? planCtx.art.banks['i/MGR_GUI'] : null;
  const frame16 = gui ? (gui[0x16] ?? null) : null;
  const plan = describeHudBandDraw({
    decodedIG: planCtx.decoded,
    charName: c.rop3ShellCatalog(getCharName, planCtx.hero),
    curUserIsHero: planCtx.curUserIsHero,
    barHeight: Number.isInteger(frame16?.height) ? frame16.height : null, // Gbm_getHeight(bank,0x16) @0x50cf0 — LIVE art
    frameWidth: Number.isInteger(frame16?.width) ? frame16.width : null, // Gbm_getWidth(bank,0x16) @0x50830
    selectPopupOpen: planCtx.wait === 'select', // @0x50cf8/0x50d0c — skips the mode-1 block only
    lcd: planCtx.lcd,
  });
  if (plan.suppressed) {
    d.rop3HudPaint = `band:suppressed:${plan.reason ?? 'select'}`;
    return 'suppressed';
  }
  const audit = paintRoP3HudBand(c.renderer.ctx, plan, planCtx.art);
  d.rop3HudPaint = `band:${audit.painted}ops${audit.missing.length ? `:missing:${audit.missing.join(',')}` : ''}`;
  return 'painted';
}

// [p3-G2] Paint the in-room HUD band from the committed draw plan — the
//  `GameFrame_drawGameBotUI` @0x50cc8 host side, re-verified word-by-word
//  for audit hud-band-wrong-arms: the band is drawUIBack(CX,y,1) +
//  drawUIBack(lcdW,y,2) (mode-1 mirrored 0x16 halves + children 0/1/2/3,
//  mode-2 right softkey 0x1e @0x50a74 anchor 0x21); the plan derives from
//  the LIVE display halves and the LIVE 0x16 art (band-gameover-bake-
//  reference-lcd). Suppression (hud-band-painted-during-dialogue): while
//  dialogue owns the frame the native runs EventMgr_Render @0x4bfe4
//  (bl Map_drawMap @0x4c294 + bl EventMgr_drawText @0x4c284 — NO
//  GameFrame_Render, hence no band); the isSelectPopup gate @0x50cf8
//  skips ONLY the mode-1 block (the 0x1e arm paints through @0x50d24).
//  Also the `GameFrame_drawTitle @0x4f978` banner arm (hud-room-title-
//  banner-missing): while the [em+0x41c] state byte (the VM's
//  game.titleBannerStep, op62 @0x4fbe0) stands 0..20 the room frame ends
//  with the blend-3 dim + centred room title at (CX, CY-1)
//  (@0x4f9b0/@0x4fa10/@0x4fb2c/@0x4fb60-0x4fb78 — @0x63f3c is HF_SetAlpha
//  per the verifier; [lcdG,#0x4a] is CY per DM_Initialize @0x3f644-64).
//  A missing i/MGR_GUI record fails closed with the record named; plan
//  children the staged record does not carry are reported by child in
//  rop3HudPaint (never remapped, never invented) while the resolvable
//  ops still paint their real pixels.
/**
 * Paint one room frame's HUD band (GameFrame_drawGameBotUI @0x50cc8), the
 * situation strip (@0x51e14), the chapter clock (@0x51e30) and the
 * GameFrame_drawTitle banner (@0x4f978) for the frame owner the VM implies.
 * @param {any} c
 * @returns {Promise<void>}
 */
async function paintRoP3HudBandFromLoop(c) {
  const d = c.canvas.dataset;
  d.rop3SituPaint = 'situ:suppressed'; // [P3-C23] overwritten below when the band path reaches GameFrame_Render's situation draw
  try {
    const session = c.rop3.session;
    const stepNow = Number.isInteger(session.game?.titleBannerStep) ? session.game.titleBannerStep : -1;
    // GameFrame_drawTitle is reached from EventMgr_Render @0x4c1a0 while
    // the op62 banner owns the element: Map_drawMap + banner only — the
    // room element (and its drawGameBotUI/drawTimer calls @0x51e10/
    // @0x51e30) is NOT the active render callback on those frames.
    const suppression = resolveRop3BandSuppression(c, session);
    if (suppression.reason) { d.rop3HudPaint = suppression.reason; return; }
    const wait = session.wait;
    // [P3-S21-16] The render owner decides what a frame draws:
    //  - GameFrame_Render @0x51e00 -> Map, drawGameBotUI @0x51e10,
    //    drawGameSituation @0x51e14, the (0,7,3) name arm @0x51e24,
    //    drawTimer @0x51e30, drawTitle @0x51e54;
    //  - EventMgr_drawSelect's own tail @0x49434 -> drawGameBotUI only;
    //  - every other EventMgr_Render @0x4bfe4 frame -> Map + event layers
    //    + drawTitle @0x4c1a0, NO drawGameBotUI / drawGameSituation /
    //    drawTimer anywhere in the renderer.
    const owner = resolveRop3BandOwner(session, suppression.midDrawGameFrame);
    const gate = publishRop3HudNameGate(d, session.game);
    const lcd = {
      CX: c.canvas.width >> 1, CY: c.canvas.height >> 1,
      W: c.canvas.width, H: c.canvas.height,
      dpy: (c.canvas.height - 310) >> 1, // Map_initVar DPY (cursor3.js ROP3_DP)
    };
    const art = await c.ensureRoP3HostArt();
    // [p3-G2] GameFrame_Render @0x51e40-54 / EventMgr_Render @0x4c190-1a0:
    // banner bit-7 gate then tail-b GameFrame_drawTitle @0x4f978 (the VM
    // owns the state byte). It is the one layer BOTH owners draw.
    if (owner === 'event') {
      // The title-owned op62 banner is an EventMgr frame: no gameplay strip.
      d.rop3HudPaint = `band:suppressed:${wait ?? 'event'}`;
      paintRoP3SituationFromLoop(c, lcd, art); // publishes situ:event:... and draws nothing
      d.rop3ClockPaint = `strip:suppressed:${wait ?? 'event'}`;
      paintRop3BandBanner(c, lcd, art, stepNow);
      return;
    }
    const band = paintRop3BandPlan(c, {
      decoded: suppression.decoded, hero: gate.hero, curUserIsHero: gate.curUserIsHero, wait, lcd, art,
    });
    if (band === 'suppressed') return;
    paintRoP3SituationFromLoop(c, lcd, art); // [P3-C23] @0x51e14 — after the band (@0x51e10), before drawTimer (@0x51e30)
    paintRop3BandClockStrip(c, art, lcd, wait, owner === 'gameFrame');
    paintRop3BandBanner(c, lcd, art, stepNow);
  } catch (error) {
    d.rop3HudPaint = String(error?.message ?? error).slice(0, 200);
  }
}

/**
 * Resolve one dialogue speaker name: catalog names for `char` sources, the
 * `t/T_GAME` text bank otherwise (the EventMgr_drawNameBox @0x47200 shapes).
 * @param {any} c
 * @param {any} src
 * @returns {string|null}
 */
function resolveRop3DialogueName(c, src) {
  if (src?.kind === 'char') return c.rop3ShellCatalog(getCharName, src.id);
  return c.rop3.pack3?.contentJson?.textBanks?.['t/T_GAME']?.entries?.[src?.index] ?? null;
}

/**
 * Publish one dialogue paint's origin/backdrop/marker/pitch/reveal dataset
 * keys; a field the painter did not return reads as `none`/empty.
 * @param {any} c
 * @param {any} view
 * @returns {void}
 */
function publishRop3DialogueAudit(c, view) {
  const d = c.canvas.dataset;
  d.rop3DialogueOrigin = view?.origin ? `${view.origin.x},${view.origin.y}` : 'none';
  d.rop3DialogueBackdrop = view?.backdrop ? `${view.backdrop.x},${view.backdrop.y},${view.backdrop.w},${view.backdrop.h}` : 'none';
  d.rop3DialogueMarker = view?.marker ? (view.marker.visible ? `on:${view.marker.cells}` : 'off') : 'none';
  d.rop3DialoguePitch = String(view?.lineHeight ?? '');
  d.rop3DialogueReveal = Number.isInteger(view?.revealed)
    ? `${view.revealed}:${view.revealComplete ? 'full' : 'typing'}` : 'none';
}

/**
 * [battle staging] EventMgr_battleStart @0x4a0ec creates the i/MGR_BATTLE bank
 * synchronously (Gbm_CreateGbmData @0x4a118), so the guest's first battle
 * dialogue frame always has resident art. The browser fetch settles here —
 * before the room commits or the box advances — and a retired owner paints
 * nothing at all (no flag, no writes). MainFrame_HideNotify @0x6e5f4 stops
 * the timer (@0x6e624) and suspends (@0x6e628) with no pending continuation,
 * so a hide (or a boot/menu owner change) during the fetch retires this frame
 * the same way: the live host owner rides the staging callback and is
 * rechecked before any frame flag or canvas/draw-state change.
 * @param {any} c
 * @returns {Promise<any>} the prepareBattleArt verdict (true = still current)
 */
async function stageRop3BattleArt(c) {
  const shell = c.state.shell.shell;
  const stageMenu = shell ? (shell.menu ?? null) : null;
  const stageLeaf = shell ? (shell.leaf ?? null) : null;
  /** @returns {boolean} */
  const stageCurrent = () => (typeof c.gate?.isCurrent === 'function' ? c.gate.isCurrent(c.token) : true)
    && !c.state.frame.appHidden
    && (!c.state.shell.shell
      || ((c.state.shell.shell.menu ?? null) === stageMenu && (c.state.shell.shell.leaf ?? null) === stageLeaf));
  return c.rop3.prepareBattleArt({ isCurrent: stageCurrent });
}

/**
 * One room paint through the boot renderer; the dialogue and band paths share
 * the native request shape (`closeUp` always on — [P3-C22] EventMgr
 * drawCloseUp, `stepClock` off only for an owner that already stepped).
 * @param {any} c
 * @param {{ animate: any, eventTop: any, stepClock: any, advanceToken: any }} request
 * @returns {Promise<any>}
 */
async function paintRop3RoomFrame(c, { animate, eventTop, stepClock, advanceToken }) {
  return c.rop3.renderRoom({
    animate, eventTop, closeUp: true, advanceToken, stepClock: stepClock !== false,
  });
}

/**
 * Paint the parked dialogue page and its EventMgr top layers.
 * [p3-G2] frame painter for the room + dialogue: the typewriter
 * (audit dialogue-typewriter-missing) types the LIVE parked page inside
 * boot.paintDialogue (one glyph per paint = one EventMgr frame, @0x48314),
 * so the pump's `rop3PaintRoomAndDialogue(text)` call needs no
 * change: when the caller omits the dialogue shape it is resolved from
 * session.dialogue so the @0x48874 per-mode box arms are never bypassed
 * (audit dialogue-mode-y-arms-unwired). `revealed` stays the explicit
 * pure-parameter override for oracles.
 * `advance:false` / `animate:false` = INPUT-ONLY repaint: EventMgr_KeyPressed @0x4964c and
 * MainFrame_KeyPressed @0x6da88 mutate only (keyPressedInTextBox @0x48c88
 * reveal, @0x48c84 initTextBox close); they never call Render/camera/particle
 * processing, so this paint replays the last native frame's room state and
 * the next timer frame advances it once.
 * @param {any} c
 * @param {string} text
 * @param {any} opts
 * @returns {Promise<void>}
 */
async function paintRop3DialogueFrame(c, text, opts) {
  const rop3 = c.rop3;
  const live = rop3.session.wait === 'dialogue' ? rop3.session.dialogue : null;
  const animate = rop3OptionOrDefault(opts.animate, true);
  const advance = rop3OptionOrDefault(opts.advance, true);
  const effMode = opts.mode ?? live?.mode ?? 0;
  const effOpcode = opts.opcode === undefined ? (live?.opcode ?? null) : opts.opcode;
  const effBattle = opts.battleFace === undefined ? (live?.battleFace === true) : opts.battleFace;
  const effChar = opts.charId === undefined ? (live?.charId ?? rop3.dialogueNameId?.() ?? null) : opts.charId; // op52/56 speaker tag
  // Blink phase: a host 50 ms-slice counter (MainFrame parity) advances
  // per dialogue paint; the marker only lands on full pages with more.
  const frameNo = c.state.frame.dialogueBlinkFrame;
  if (animate) c.state.frame.dialogueBlinkFrame = (frameNo + 1) % 10;
  const name = Number.isInteger(effChar) ? c.rop3ShellCatalog(getCharName, effChar) : null;
  // [rop3-parity-faces] stage the op49/50 face art; the name box resolves
  // its own source (ItemData_getCharName / t/T_GAME, EventMgr_drawNameBox @0x47200).
  await rop3.prepareDialogueFaces?.();
  /** @param {any} src @returns {string|null} */
  const nameOf = (src) => resolveRop3DialogueName(c, src);
  const advanceToken = rop3.session?._hostFrameSeq ?? 0;
  const view = rop3.paintDialogue(text, {
    revealed: opts.revealed ?? null,
    page: rop3OptionOrDefault(opts.page, 0),
    mode: effMode, opcode: effOpcode, battleFace: effBattle, frameNo, name, nameOf,
    animate,
    advance: animate && advance,
    advanceToken,
  });
  publishRop3DialogueAudit(c, view);
  rop3.paintEventTop?.({ animate, advance: animate, advanceToken }); // EventMgr_Render @0x4c1b8 / @0x4c244 over drawText
}

// [rop3-host-r4]
/**
 * [p3-G2] Frame painter for the room + dialogue. `text` paints the dialogue
 * box over the room (revealed stays the explicit pure-parameter override for
 * oracles); `advance:false` / `animate:false` is an INPUT-ONLY repaint that
 * replays the last native frame's room state and lets the next timer frame
 * advance it once. The HUD band always repaints last.
 * @param {any} c
 * @param {string} text
 * @param {{ page?: number, mode?: any, opcode?: any, battleFace?: any, charId?: any,
 *   revealed?: any, elapsedMs?: any, advance?: any, animate?: any }} [opts]
 * @returns {Promise<void>}
 */
async function rop3PaintRoomAndDialogue(c, text, opts = {}) {
  c.renderer?.beginPresentBatch?.();
  try {
    // [battle staging] the fetch settles before the room commits or the box
    // advances; a retired owner paints nothing at all (see stageRop3BattleArt).
    if (text && typeof c.rop3.prepareBattleArt === 'function') {
      if ((await stageRop3BattleArt(c)) !== true) return;
    }
    c.state.frame.waitFrameRepainted = true; // EventMgr_Render frame: overlays ride on top (rop3PaintWaitOverlays)
    const advanceToken = c.rop3.session?._hostFrameSeq ?? 0;
    const room = await paintRop3RoomFrame(c, {
      animate: Boolean(rop3OptionOrDefault(opts.animate, true)), eventTop: !text, advanceToken,
    });
    publishRoP3RoomStats(c, room);
    if (text) await paintRop3DialogueFrame(c, text, opts);
    await paintRoP3HudBandFromLoop(c);
  } finally {
    c.renderer?.endPresentBatch?.();
  }
}

// [rop3-host-r4]
/** Room render that keeps the HUD band live: EVERY room repaint
 *  ends with the drawGameBotUI band, so no render path (pump transitions,
 *  run landings, terminal refreshes, minigame exits) can leave rows
 *  y370..400 black. Dialogue text is NOT painted here — pass text via
 *  rop3PaintRoomAndDialogue instead.
 * @param {any} c
 * @param {{ advance?: any }} [opts]
 * @returns {Promise<any>} the room paint result (null on a loader wait)
 */
async function rop3RenderRoomWithBand(c, opts = {}) {
  // S13-03: LoadFrame_Render @0x6d77c checks _iLoadingImage (0x6d798) and returns immediately for kind 4 without drawing.
  if (c.rop3.session?.wait === 'loader') return null;
  // `advance:false` = the closing repaint of an owner whose own frame already ran MainFrame_Process
  // (GameMenu_Close / QuickMenu_Close / MiniMap close -> GameFrame_SetElementFunc): the draw happens,
  // the shared MainFrame word is not stepped a second time (renderRoom stepClock:false).
  const room = await paintRop3RoomFrame(c, {
    animate: true, advanceToken: c.rop3.session?._hostFrameSeq ?? 0, stepClock: opts.advance !== false,
  });
  publishRoP3RoomStats(c, room);
  if (room?.closeUp?.painted) c.state.frame.waitFrameRepainted = true; // overlays ride the close-up frame
  await paintRoP3HudBandFromLoop(c);
  return room;
}

/**
 * [P3-C20] The terminal free (freeGameOver @0x43548 / freeStaff @0x46120)
 * resumes the parked tail IN PLACE. That tail's own waits belong to the
 * player: every shipped op18 tail parks a manual op55 hint (dwell byte 1 ->
 * @0x4a79c/@0x4a7a8 -> [em+0x7c]=1 @0x4a5f4, BUSY @0x49f1c/@0x49ff4).
 * Native frame order (EventMgr_Render @0x4c024): tickEvent executes the
 * tail (@0x4bf6c) BEFORE the draw branches, so a resumed text box
 * paints in THIS same render (drawText @0x4c284) — room, dialogue and
 * HUD together, never room/HUD alone. While skip holds, Render
 * returns after tickEvent with no draw at all (@0x4c034-@0x4c03c).
 * @param {any} c
 * @returns {Promise<void>}
 */
async function refreshRoP3RoomAfterTerminal(c) {
  try {
    c.rop3.syncSceneFromVm();
    c.state.session.fx.lastMap = c.rop3.session.mapId;
    c.rop3ResetWorldNav();
    const live = c.rop3.session.snapshot();
    // The skip arm owns progress; the black frame holds (no draw).
    if (live.skipping !== true) {
      const dial = live.wait === 'dialogue' && live.dialogue?.rawText ? live.dialogue : null;
      if (dial && typeof c.syncRoP3DialoguePaging === 'function') {
        c.syncRoP3DialoguePaging(live);
        await c.rop3PaintRoomAndDialogue(dial.rawText, {
          page: c.state.dialogue.pageIndex,
          mode: dial.mode ?? 0,
          opcode: dial.opcode ?? null,
          battleFace: dial.battleFace === true,
          charId: dial.charId ?? null,
        });
      } else {
        await c.rop3RenderRoomWithBand();
      }
    }
    publishRoP3VmState(c);
  } catch (error) {
    c.canvas.dataset.rop3HostError = String(error?.message ?? error);
  }
}

/**
 * Create the Pack-3 room/dialogue paint host and install its entry points on
 * `c`. All mutable host state is read/written through `c.state`; `c.rop3`,
 * `c.canvas`, `c.renderer` and the cross-lane methods are used dynamically so
 * the eventual cutover in `src/packs/rop3/index.js` stays a pure call swap.
 * @param {any} c
 * @returns {any} the installed api object (also assigned onto `c`)
 */
export function createRop3RoomPaintHost(c) {
  const api = {
    /** @param {any} room @returns {void} */
    publishRoP3RoomStats: (room) => publishRoP3RoomStats(c, room),
    /** @returns {void} */
    publishRoP3VmState: () => publishRoP3VmState(c),
    /** @param {any} lcd @param {any} art @returns {void} */
    paintRoP3SituationFromLoop: (lcd, art) => paintRoP3SituationFromLoop(c, lcd, art),
    /** @returns {Promise<void>} */
    paintRoP3HudBandFromLoop: () => paintRoP3HudBandFromLoop(c),
    /** @param {string} text @param {any} [opts] @returns {Promise<void>} */
    rop3PaintRoomAndDialogue: (text, opts) => rop3PaintRoomAndDialogue(c, text, opts),
    /** @param {any} [opts] @returns {Promise<any>} */
    rop3RenderRoomWithBand: (opts) => rop3RenderRoomWithBand(c, opts),
    /** @returns {Promise<void>} */
    refreshRoP3RoomAfterTerminal: () => refreshRoP3RoomAfterTerminal(c),
  };
  Object.assign(c, api);
  return api;
}
