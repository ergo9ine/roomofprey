// @ts-check
import { backgroundName } from '../../domain/scenario.js';
import {
  layoutRoP2Text, drawRoP2Page,
} from '../../presentation/render/text.js';
import {
  createMiniGame, stepMiniGame, renderMiniGame, describeSlot, SUC_SWITCH, FAIL_SWITCH, KEY,
} from '../../application/minigames/index.js';
import { getSwitchEvent } from '../../../../platform/classic/state.js';
import {
  LOGICAL_WIDTH, LOGICAL_HEIGHT,
} from '../../../../resources/maps.js';
import { rop2DpRect } from '../../domain/cursor.js';
import { parseSpriteRecord } from '../../presentation/render/sprite.js';
import {
  describeRoP2TitleDraw, paintRoP2TitlePlan, stepRoP2Title, rop2TitleTap,
} from '../../presentation/render/title.js';
import { advanceAudio } from '../../application/audio.js';
import { drainSkipDrive } from './dialogue-page.js';
import { rgbHex } from './route-pump.js';
import { rop2SceneBackdropId } from './shared.js';

/** @typedef {Record<string, any>} RoP2BootHostState */

// ---- VM driving ----
/**
 * @param {RoP2BootHostState} S
 * @param {any} [limit]
 * @returns {any}
 */
export function runToIdleImpl(S, limit = 200) {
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
export function enterSceneImpl(S, sceneId) {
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
export async function ensureTitleArtImpl(S) {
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
export function fireTitleAudioImpl(S, event) {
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
export function releaseTitleToMenuImpl(S) {
  const { fireTitleAudio, titleCtl } = S;
  fireTitleAudio({ type: 'title', phase: 'exit' }); // SM_ReleaseBgSnd @0x3860c
  titleCtl.loadWhat = 5; // LoadFrame_setLoadWhat(5) @0x389dc
}

/**
 * @param {RoP2BootHostState} S
 * @returns {Promise<any>}
 */
export async function paintTitleImpl(S) {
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
export function titleTapImpl(S) {
  const { releaseTitleToMenu, titleCtl } = S;
  if (titleCtl.loadWhat !== null) return 'menu';
  const r = rop2TitleTap(titleCtl.state);
  titleCtl.state = r.state;
  if (r.event === 'to-menu') releaseTitleToMenu();
  return titleCtl.loadWhat === 5 ? 'menu' : 'title';
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
export function titleStatusImpl(S) {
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
export function drainTitleAudioImpl(S) {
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
export async function paintFirstRoomImpl(S) {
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
export async function drainOpeningImpl(S, { holdDialogue = true, alreadyEntered = false } = {}) {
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
export async function investigateImpl(S, eventId) {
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
export async function skipDrainOpeningImpl(S) {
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
export function driveToMinigameImpl(S, sceneId, limit = 600) {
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
export function stepMinigameImpl(S, input) {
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
export function autoPlayMinigameImpl(S) {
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
export function renderMiniGameFrameImpl(S) {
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
export async function resolveMinigameImpl(S, outcome) {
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
