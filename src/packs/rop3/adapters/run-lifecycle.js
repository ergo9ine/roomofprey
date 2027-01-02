// @ts-check
/*
 * Pack-3 (`검은방 3` / Room of Prey 3) host lane: terminal surfaces, the
 * EventMgr touch latch, the audio drain, opening/landing staging, the
 * main-menu handoff and the native run start.
 *
 * Extracted additively from `src/packs/rop3/index.js` lines 6091-6573 (Wave 3
 * Stage 3C-1c, lane 1/4). The committed host state lives on `c.state` (see
 * `host/state.js`); every cross-lane owner is called dynamically on `c`, so a
 * test harness can install stubs after this factory runs. There are no imports
 * from `../index.js` or from sibling lane modules.
 *
 * Every ARM `@0x...` provenance comment, `ORIGINAL-BUG` note and
 * `canvas.dataset.rop3*` key is preserved verbatim.
 */

import { disposeMiniGame as disposeRoP3MiniGame } from '../domain/minigames/index.js';
import { playtimeAdvanceRoP3, playtimePauseRoP3, playtimeStartRoP3 } from '../domain/saves.js';
import { getCharName } from '../domain/data/catalogs.js';

/* ------------------------------- host seams ------------------------------- */

/**
 * Render one thrown value as the host's diagnostic string.
 * @param {any} error
 * @returns {string}
 */
function errorText(error) {
  return String(error?.message ?? error);
}

/**
 * @param {any} c
 * @returns {any} the adapter set (`gameover` / `credits` / `select` /
 * `saves` / `audio` / `title`).
 */
function hostOf(c) {
  return c.state.session.host;
}

/**
 * @param {any} c
 * @returns {any} the live `RoP3GameSession`, or null before the boot mounts.
 */
function vmSessionOf(c) {
  return c.rop3?.session ?? null;
}

/**
 * @param {any} c
 * @returns {any} the persistent shell record
 * (`{ menu, leaf, collection, titleLeaf, front }`).
 */
function shellOf(c) {
  return c.state.shell.shell;
}

/**
 * Publish a host status line when the shell bound its notify port.
 * @param {any} c
 * @param {string} message
 * @returns {void}
 */
function notifyLifecycle(c, message) {
  if (typeof c.notify === 'function') c.notify(message);
}

/* ---------------------------- terminal surfaces ---------------------------- */

/**
 * Mount the native GameOver terminal surface once its ending id resolves
 * (arming the blocking gameover wait and publishing `dataset.rop3State`).
 * An unresolved ending id keeps the surface unmounted (fail closed).
 * @param {any} c
 * @returns {void}
 */
function ensureRoP3GameOverMount(c) {
  const host = hostOf(c);
  if (host.gameover.status().mounted) return;
  const id = c.state.session.sessionObj.gameoverId();
  if (!Number.isInteger(id)) return;
  c.rop3.terminalWaits.gameover.arm();
  c.canvas.dataset.rop3State = 'gameover';
  host.gameover.mount({ endingId: id });
}

/**
 * Mount the native credits terminal surface and arm its blocking wait. A
 * refused mount is published on `dataset.rop3Credits` (never silently blank).
 * @param {any} c
 * @returns {void}
 */
function ensureRoP3CreditsMount(c) {
  const host = hostOf(c);
  if (host.credits.status().mounted) return;
  c.rop3.terminalWaits.credits.arm();
  c.canvas.dataset.rop3State = 'credits';
  if (!host.credits.mount()) c.canvas.dataset.rop3Credits = 'unmountable';
}

/* ------------------------- EventMgr touch ownership ------------------------ */

// [p3-G3] select-surface-never-mounted: the op87..90 EventMgr select
// popup mounts WITH its wait (EventMgr_drawSelect runs inside the
// EventMgr frame the whole time the wait is parked; isSelectPopup
// @0x41a30 owns input), and unmounts when the wait leaves. The adapter
// (src/packs/rop3/presentation/ui/select.js) answers taps through the cursor-tap row rule
// and keys through the VM's own move/confirm verbs.
//
// EventMgr_Proc 0x49924 consumes one MainFrame_setTouchPoint (0x6e0f4).
// Skip, popup and close-up share that signed-X slot; dialogue and select
// keep the slots above. Keyboard OK stays in rop3WaitKeySync.
// MainFrame_setTouchPoint @0x6e120 keeps a stored X only while it is > 0.
// Dialogue, select, skip, popup and close-up share that one EventMgr slot.

/**
 * True while any EventMgr touch slot still holds a positive signed X (the
 * replacement gate MainFrame_setTouchPoint 0x6e11c..0x6e120 applies).
 * @param {any} c
 * @returns {boolean}
 */
function rop3EventPointHeld(c) {
  const frame = c.state.frame;
  if (frame.eventTouchPending && frame.eventTouchPending.lx > 0) return true;
  if (typeof frame.dialogueTouchPending !== 'undefined' && frame.dialogueTouchPending && frame.dialogueTouchPending.lx > 0) return true;
  if (typeof frame.selectTouchPending !== 'undefined' && frame.selectTouchPending && frame.selectTouchPending.lx > 0) return true;
  return !!(c.rop3?.dialogueTouchPending && c.rop3.dialogueTouchPending.lx > 0);
}

/**
 * Latch one EventMgr touch point (skip / popup / close-up) after clearing the
 * dialogue and select slots it shares. Refused while a positive X is held.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @param {string} kind
 * @returns {boolean}
 */
function queueRoP3EventTouch(c, lx, ly, kind) {
  if (rop3EventPointHeld(c)) return false;
  const frame = c.state.frame;
  if (typeof frame.dialogueTouchPending !== 'undefined') frame.dialogueTouchPending = null;
  if (typeof frame.selectTouchPending !== 'undefined') frame.selectTouchPending = null;
  if (c.rop3) c.rop3.dialogueTouchPending = null;
  frame.eventTouchPending = { lx: Math.trunc(lx), ly: Math.trunc(ly), kind };
  return true;
}

/**
 * Apply the swallowed skip tap (session.setSkipEvent(true), skip counter and
 * dialogue paging reset) and publish the native `skip:0x23` verdict.
 * @param {any} c
 * @returns {string}
 */
function consumeRop3SkipTouch(c) {
  try { c.rop3.session.setSkipEvent(true); } catch { /* expected: the skip seam may be unbound in minimal harnesses */ }
  c.state.input.skipTaps += 1;
  c.publishRoP3VmState();
  c.canvas.dataset.rop3Skip = `skip:0x23:${c.state.input.skipTaps}`;
  c.state.dialogue = { key: null, pageIndex: 0, pageCount: 0, hasMore: false };
  return 'skip:0x23';
}

/**
 * Consume the latched EventMgr touch point.
 * MainFrame_isTouchState 0x6e198 (0x6e1bc..0x6e1c4) returns 1 for signed
 * X >= 0 (including X = 0), while MainFrame_setTouchPoint 0x6e11c..0x6e120
 * rejects replacement only when stored X > 0.
 * @param {any} c
 * @returns {string|null} the applied surface verdict, or null
 */
function consumeRoP3EventTouch(c) {
  const frame = c.state.frame;
  const pending = frame.eventTouchPending;
  if (!pending || !(pending.lx >= 0)) {
    frame.eventTouchPending = null;
    return null;
  }
  frame.eventTouchPending = null;
  if (pending.kind === 'skip') return consumeRop3SkipTouch(c);
  if (pending.kind === 'popup') {
    if (c.rop3.session.popupAckedThisFrame?.() === true) return 'popup:ack-wait';
    c.rop3.session.dismissPopup();
    return 'popup';
  }
  if (pending.kind === 'closeUp') {
    c.rop3.session.releaseCloseUp();
    return 'closeUp';
  }
  return null;
}

/**
 * Mount the select surface exactly while the VM parks on `wait === 'select'`
 * and drop the shared touch slots when the wait leaves.
 * @param {any} c
 * @param {any} snap
 * @returns {void}
 */
function syncRoP3SelectMount(c, snap) {
  const host = hostOf(c);
  const st = host.select.status();
  const open = !snap.error && snap.wait === 'select';
  if (open && !st.mounted) host.select.mount();
  else if (!open && st.mounted) {
    host.select.unmount();
    if (typeof c.state.frame.selectTouchPending !== 'undefined') c.state.frame.selectTouchPending = null;
    if (typeof c.state.frame.dialogueTouchPending !== 'undefined') c.state.frame.dialogueTouchPending = null;
  }
}

/* ------------------------------ QuickSave modal ---------------------------- */
// Native QuickSave_OnMsgOpen(1) @0x530cc (op95 / gameover, never gated) and the
// manual save SysMenu_select row 1 @0x56774 (the GameMenu sys row;
// _isNoSave -> the 0x14 refusal at step 4) -> SysMenu_ProcessSave @0x531e8 (steps
// 3 -> 2 -> 1, the WRITE at step 2, done 0x11/0x13 at the live lcdW) ->
// QuickSave_KeyPressed @0x53020. The saves adapter owns that step machine
// (src/packs/rop3/presentation/ui/quick-save.js); this host only forwards the request.
// No browser key opens a manual save: the APK's only QuickSave_OnMsgOpen
// callers pass r0 = 1 (@0x4452c, @0x450b8); the manual save is the GameMenu
// sys row alone.
// SysMenu_select row 1 @0x56774 tests only the _isNoSave byte (no _bInGame test), so a cold-boot
// Options -> Keyword -> TimeLine -> Options -> System route runs saveType(0) @0x4f144 out of game too.

/* --------------------------------- audio ---------------------------------- */

/**
 * Scene header music byte (`Map_eventSceneInfo 0x722c0`): the served
 * scenario's per-scene `header.music`, clamped to 0..255, else 0xff (silence).
 * @param {any} c
 * @param {number} mapId
 * @returns {number}
 */
function sceneMusicByte(c, mapId) {
  const music = c.rop3.pack3.scenario?.byScene?.get(mapId)?.header?.music;
  return Number.isInteger(music) && music >= 0 && music <= 255 ? music : 255;
}

// S13-02: Retain the pending map-header / reassert request until the
// minigame-return loader frame is consumed (LoadFrame_Process @0x6d8cc
// kind 4 / EventMgr_onMsgMapLoaded @0x6d894 -> EventMgr_onMsgMapEvent
// @0x4c41c). Only an unconsumed minigame-return request is deferred:
// the destination entry of a loader that ALSO requests the next map
// (postDrain's op61 request, EventMgr_tickEvent @0x4bf90) still needs
// its own Map_eventSceneInfo @0x722f4/@0x722f8 stamp and the
// EventMgr_onMsgMapEvent @0x4c448-@0x4c44c reassert in the SAME
// frame, exactly like the APK.
/**
 * @param {any} session
 * @returns {boolean}
 */
function isRop3MiniReturnPending(session) {
  return session?.wait === 'loader'
    && (session?._rop3Loader == null || session._rop3Loader.reason === 'minigame-return');
}

// Map_eventSceneInfo @0x722c0: stamp SCR[4] into _iSceneBgmIdx/
// _iBgmIdx WITHOUT touching playback. EventMgr_onMsgMapEvent
// @0x4c41c runs the initial entry tick (@0x4c430 checkAndDoEvent)
// and only THEN asserts the resulting request (@0x4c448-@0x4c44c) —
// the order this drain keeps: stamp -> first-tick audio -> bgmReassert.
/**
 * Stamp the scene header when the VM map changed; return whether the
 * map-header event was delivered (so the caller can assert `bgmReassert`).
 * @param {any} c
 * @returns {boolean}
 */
function drainRop3MapHeader(c) {
  const session = c.rop3.session;
  const mapId = session.mapId;
  const fx = c.state.session.fx;
  if (isRop3MiniReturnPending(session) || mapId === fx.lastMap) return false;
  fx.lastMap = mapId;
  if (!Number.isInteger(mapId)) return false;
  c.state.session.host.audio.handle({ type: 'mapHeader', music: sceneMusicByte(c, mapId) });
  return true;
}

/**
 * Persist one drained profile effect; a rejected write is surfaced on the
 * canvas dataset without aborting the drain.
 * @param {any} c
 * @param {any} host
 * @returns {void}
 */
function saveRop3DrainedProfile(c, host) {
  try { host.saves.saveProfile(c.rop3.session.exportProfile()); } catch (error) {
    /* expected: a rejected profile write is reported without aborting the drain */
    c.canvas.dataset.rop3SaveError = errorText(error);
  }
}

/**
 * Walk new VM effects and dispatch them to their host owner (audio reducer,
 * quick-save request, profile write). A load that re-baselined the bank
 * restarts the cursor.
 * @param {any} c
 * @returns {void}
 */
function drainRop3EffectEntries(c) {
  const session = c.rop3.session;
  const fx = session.effects;
  if (!Array.isArray(fx)) return;
  const state = c.state.session.fx;
  const host = c.state.session.host;
  if (fx.length < state.seen) state.seen = 0; // a load re-baselined the bank
  for (; state.seen < fx.length; state.seen += 1) {
    const mapped = c.rop3.classifyEffect(fx[state.seen]);
    if (!mapped) continue;
    if (mapped.host === 'audio') host.audio.handle(mapped.event);
    else if (mapped.host === 'quicksave') c.requestRoP3QuickSave(mapped.effect);
    else if (mapped.host === 'profile') saveRop3DrainedProfile(c, host);
  }
}

/**
 * Drain the host audio effects exactly like the native frame order:
 * Map_eventSceneInfo stamp -> first-tick audio -> EventMgr_onMsgMapEvent's
 * final bgmReassert (0x4c448-0x4c44c). A drain failure is surfaced on the
 * dataset without stopping the pump.
 * @param {any} c
 * @returns {void}
 */
function drainRoP3Audio(c) {
  try {
    const mapChanged = drainRop3MapHeader(c);
    drainRop3EffectEntries(c);
    if (mapChanged) c.state.session.host.audio.handle({ type: 'bgmReassert' });
  } catch (error) {
    /* expected: an audio drain failure is surfaced without stopping the pump */
    c.canvas.dataset.rop3AudioDrainError = errorText(error);
  }
}

/* ----------------------------- run starts (native) ------------------------- */

/** [P3-S21-10] StartMenu_select 0x8ed88 no-save row 0 runs loadDataType(0)
 *  (0x8ee1c) and LoadFrame_setLoadWhat(3) (0x8ee28 -> 0x6d750), which
 *  only initializes the loader state and installs LoadFrame_Process/Render
 *  (0x6d768/0x6d770); it never calls GameFrame_loadRes or a Render. The
 *  next timer frame's LoadFrame_Process 0x6d8cc runs lw3 (0x6d964): frees
 *  the StartMenu, PlaytimeStart 0x6d968, loads the game resources and
 *  Finalize 0x6d944 installs the game/event owner for that frame's
 *  Render. Stage the pack-3 opening so the pump's next frame owns it.
 * @param {any} c
 * @param {{ decoded: any, options: any } | null} [landing]
 * @returns {Promise<any> | any}
 */
function stageRoP3Opening(c, landing = null) {
  if (vmSessionOf(c)?._hostRunLoaderLeg === true) {
    return landing
      ? applyRoP3RunLanding(c, landing.decoded, landing.options)
      : beginRoP3Opening(c);
  }
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  c.state.session.pendingOpening = { resolve, reject, landing, promise };
  return promise;
}

/**
 * Paint the opening's held dialogue page and publish its geometry on the
 * dataset (`rop3Dialogue*` keys, MainFrame parity blink twin).
 * @param {any} c
 * @param {any} dialogue
 * @param {any} d
 * @returns {void}
 */
function publishHeldDialogue(c, dialogue, d) {
  d.rop3DialogueState = 'held';
  d.rop3DialogueText = String(dialogue.rawText ?? '');
  // [rop3-host-r4]
  let heldName = null;
  if (Number.isInteger(dialogue.charId)) {
    try { heldName = c.rop3ShellCatalog(getCharName, dialogue.charId); } catch {
      /* expected: the catalog seam may be unbound before the shell banks load */
      heldName = null;
    }
  }
  const heldView = c.rop3.paintDialogue(dialogue.rawText, {
    mode: dialogue.mode ?? 0,
    opcode: dialogue.opcode ?? null,
    battleFace: dialogue.battleFace === true,
    frameNo: c.state.frame.dialogueBlinkFrame,
    name: heldName,
  });
  c.state.frame.dialogueBlinkFrame = (c.state.frame.dialogueBlinkFrame + 1) % 10;
  d.rop3DialogueOrigin = heldView?.origin ? `${heldView.origin.x},${heldView.origin.y}` : 'none';
  d.rop3DialogueBackdrop = heldView?.backdrop ? `${heldView.backdrop.x},${heldView.backdrop.y},${heldView.backdrop.w},${heldView.backdrop.h}` : 'none';
  d.rop3DialogueMarker = heldView?.marker ? (heldView.marker.visible ? `on:${heldView.marker.cells}` : 'off') : 'none';
  d.rop3DialoguePitch = String(heldView?.lineHeight ?? '');
}

// [P3-S21-10] Continue stages `landing = { decoded, options }` through the
// same lw3 boundary: ContinueMenu_KeyPressed @0x8f258..@0x8f268 runs
// loadDataType(1) and tail-calls LoadFrame_setLoadWhat(3) @0x6d750, which
// only stores _loadWhat and installs LoadFrame_Process/Render
// (@0x6d764-@0x6d770). LoadFrame_Process @0x6d8cc handles lw3 on the next
// timer frame (@0x6d964: free, GameFrame_PlaytimeStart @0x6d968, load
// resources) and Finalize @0x6d7e0 installs the owner for that frame's
// Render, so enterScene and the first paint belong there.
//
// [P3-C20] LoadFrame lw3 -> Map_loadMap(0): the opening plays on the ordinary
// event frames and parks on every tap box, on the tutorial choice (op90,
// untimed, no cursor) and on each notice until the PLAYER answers it. The boot
// hold stops on the first player-owned wait; from there the rAF pump owns the
// frames and the tap/key legs own every answer. There is no drain epoch.
/**
 * @param {any} c
 * @returns {Promise<any>}
 */
async function beginRoP3Opening(c) {
  const held = await c.rop3.drainOpening({ holdDialogue: true });
  c.publishRoP3RoomStats(held.room);
  const d = c.canvas.dataset;
  d.game = '3';
  d.rop3Map = String(held.mapId);
  d.rop3VmMap = String(held.mapId);
  if (held.dialogue) publishHeldDialogue(c, held.dialogue, d);
  if (held.terminal === 'gameover') ensureRoP3GameOverMount(c);
  else if (held.terminal === 'credits') ensureRoP3CreditsMount(c);
  c.state.session.fx.lastMap = held.mapId;
  c.rop3ResetWorldNav(); // first playable room: Cursor_initValue + Map_initVar
  c.publishRoP3VmState();
  return held;
}

/**
 * Consume the loader-render step the native lw3 Finalize runs before the first
 * owner Render; the fallback ticks a pending `delay` wait by one.
 * @param {any} c
 * @returns {void}
 */
function consumeRop3LoaderStep(c) {
  const session = c.rop3.session;
  if (typeof c.rop3.consumeLoaderRenderStep === 'function') {
    c.rop3.consumeLoaderRenderStep();
  } else if (session?.wait === 'delay' && session.delayTicks > 0) {
    session.delayTicks -= 1;
    if (session.delayTicks <= 0) {
      session.delayTicks = 0;
      session.wait = null;
    }
  }
}

/**
 * [P3-C20] lw3 GameFrame_loadRes -> Map_loadMap (0x50e70) is the same map
 * load a door or a minigame exit performs (lw4 0x50d60): the entry chunk runs
 * on the event frames and parks on its own waits for the player. No drain.
 * S16-02: the landed scene header must be stamped BEFORE that entry tick,
 * and EventMgr_onMsgMapEvent's final request (0x4c448) asserted after it —
 * exactly the stamp -> tick-audio -> reassert order of drainRoP3Audio.
 * @param {any} c
 * @returns {Promise<void>}
 */
async function landRop3RunScene(c) {
  c.state.session.fx.lastMap = undefined;
  drainRoP3Audio(c);
  await c.rop3RenderRoomWithBand();
  c.state.session.fx.lastMap = c.rop3.session.mapId;
  c.rop3ResetWorldNav(); // continue landing: Cursor_initValue + Map_initVar
  // [P3-C20] The entry tail (op3 camera moves, op61 walks) runs on the event
  // frames AFTER its player waits: re-anchor the world nav at the first true
  // room idle so the published cursor/camera matches the live VM (the native
  // tap hit-test uses the post-entry camera). No drain.
  c.state.session.fx.landingAnchor = true;
}

/**
 * Import an installed run save and land its scene through the loader facade
 * (Continue's lw3 hand-off), publishing the restored scene on the dataset.
 * @param {any} c
 * @param {any} decoded
 * @param {{ full?: boolean }} [options]
 * @returns {Promise<void>}
 */
async function applyRoP3RunLanding(c, decoded, options = {}) {
  const d = c.canvas.dataset;
  const mapId = Number.isInteger(decoded?.run?.mapId) ? decoded.run.mapId : null;
  if (mapId === null) {
    d.rop3SaveError = 'rop3 host: installed run save carries no mapId';
    return;
  }
  try {
    c.importRoP3RunRecord(decoded, { full: options.full !== false });
    c.rop3.enterScene(mapId); // loader-facade map handoff, inventory preserved
    consumeRop3LoaderStep(c);
    await landRop3RunScene(c);
    const snap = c.rop3.session.snapshot();
    d.rop3RunRestored = JSON.stringify({ mapId: snap.mapId, inventory: [...(snap.inventory ?? [])] });
    c.publishRoP3VmState();
    notifyLifecycle(c, `검은방 3 — 저장된 장면 ${String(snap.mapId)}에서 이어합니다`);
  } catch (error) {
    /* expected: a rejected landing publishes the host save error without aborting the boot */
    d.rop3SaveError = errorText(error);
    notifyLifecycle(c, `검은방 3 — 이어하기 실패: ${errorText(error)}`);
  }
}

// [rop3-parity-lifecycle] LoadFrame lw5 -> MAIN MENU: the op28 script
// tail (EventMgr_tickEvent @0x4bfb8) and QuitGame 예 (@0x5942c
// SM_ReleaseBgSnd + @0x59438 setLoadWhat(5)). GameFrame_ReleaseRes drops
// the run; the next start re-inits it (resetRoP3Run / loadDataType).

/**
 * Stage the native lw5 -> MAIN MENU quit request: dismiss the quick-save
 * popup, release BGM (op28), close the shell and flag the pending loadWhat 5.
 * @param {any} c
 * @returns {void}
 */
function rop3StageQuitToMainMenu(c) {
  const d = c.canvas.dataset;
  const host = hostOf(c);
  try { if (host?.saves?.quickSavePopup) host.saves.dismiss(); } catch { /* expected: the quick-save dismiss seam may be absent during a quit */ }
  try { host?.audio?.handle({ type: 'opcode', opcode: 28 }); } catch { /* expected: SM_ReleaseBgSnd is reducer-owned and may be unbound */ }
  const shell = shellOf(c);
  shell.menu = null;
  shell.leaf = null;
  c.state.session.gameStarted = false;
  c.state.session.pendingLoadWhat5 = true;
  if (host) host.pendingLoadWhat5 = true;
  d.rop3MenuLoadWhat = '5';
  d.rop3MainMenuVia = 'lw5:quit';
  d.rop3Menu = 'closed';
  d.rop3Leaf = 'closed';
  d.rop3MenuKey = 'sys:quit:yes';
  d.rop3SysSubLeaf = 'none';
  d.rop3QuitGameAction = 'quit:yes';
}

/**
 * Dispose the active minigame (best-effort) and clear `c.state.mini.active`.
 * @param {any} c
 * @returns {void}
 */
function releaseRop3Mini(c) {
  const mini = c.state.mini.active;
  if (!mini) return;
  try { /** @type {any} */ (disposeRoP3MiniGame)(mini.state); } catch { /* expected: minigame dispose is best-effort during a menu return */ }
  c.state.mini.active = null;
}

/**
 * Complete the lw5 return: release the run surfaces (terminal/select/minigame),
 * keep the ORIGINAL-BUG play latch behavior, open MainMenu_OnMsgOpen(1) and
 * publish the title dataset.
 * @param {any} c
 * @param {string} via
 * @returns {void}
 */
function rop3ReturnToMainMenu(c, via) {
  const d = c.canvas.dataset;
  const host = hostOf(c);
  c.state.session.pendingLoadWhat5 = false;
  if (host) host.pendingLoadWhat5 = false;
  const shell = shellOf(c);
  shell.menu = null;
  shell.leaf = null;
  shell.titleLeaf = null;
  shell.front = null;
  try { host.gameover.unmount(); } catch { /* expected: terminal adapters unmount best-effort */ }
  try { if (host.credits.status().mounted) host.credits.unmount(); } catch { /* expected: terminal adapters unmount best-effort */ }
  try {
    if (host.select.status().mounted) {
      host.select.unmount();
      if (typeof c.state.frame.selectTouchPending !== 'undefined') c.state.frame.selectTouchPending = null;
    }
  } catch { /* expected: select adapter unmount is best-effort */ }
  if (typeof c.state.frame.dialogueTouchPending !== 'undefined') c.state.frame.dialogueTouchPending = null;
  releaseRop3Mini(c);
  // LoadFrame lw5 -> MainMenu_initVal @0x6f730 clears only _bInGame; the
  // loader5 release path (0x6d914-0x6d944) never calls PlaytimePause.
  // ORIGINAL-BUG P3-S15-R2-02: the APK leaves the +0x68 play latch exactly
  // as the ending left it, so a resumed clock keeps running through the
  // title (TimeLine_OnMsgOpen @0x54fb4 later banks that time).
  if (typeof c.patchOn === 'function' && c.patchOn('ROP3-B17', 'rop3ReturnToMainMenu:pausePlaytime')
    && typeof playtimePauseRoP3 === 'function' && c.state.frame.playClock && c.rop3?.session?.game) {
    playtimePauseRoP3(c.state.frame.playClock, c.rop3.session.game, 1);
  }
  c.state.session.gameStarted = false;
  c.state.session.fx.lastMap = undefined;
  d.rop3MenuLoadWhat = '5';
  d.rop3MainMenuVia = String(via);
  d.rop3State = 'title';
  d.rop3VmState = 'title';
  // SM_ReleaseBgSnd (op28 @0x4b12c already released it; QuitGame @0x5942c does it here).
  try { host.audio.handle({ type: 'opcode', opcode: 28 }); } catch { /* expected: the op28 reducer may be unbound in harnesses */ }
  host.title.openMainMenu({ full: true }); // MainMenu_OnMsgOpen(1) (titleOnPhase('menu') replays the menu BGM)
  notifyLifecycle(c, '검은방 3 — 메인메뉴로 돌아갑니다.');
}

/**
 * Run the title owner's handoff paint (one 50 ms tick) and return its promise
 * when the title paints asynchronously.
 * @param {any} c
 * @returns {any}
 */
function rop3HandoffTitlePaint(c) {
  try { return hostOf(c).title?.tick?.(50); } catch {
    /* expected: the title tick may be absent in a harness */
    return null;
  }
}

/**
 * MainFrame_Render 0x6e654 tail MissionData_drawPop 0x6e674: composite the
 * queued mission-pop overlay on the completed handoff frame.
 * @param {any} c
 * @returns {void}
 */
function rop3HandoffDrawPopTail(c) {
  if (typeof c.rop3MissionPopSlice === 'function') c.rop3MissionPopSlice();
}

/**
 * MainFrame_Render 0x6e654: the newly installed MainMenu owner
 * Render (0x6e66c) completes before the MissionData_drawPop tail
 * (0x6e674) in this same completed frame. The title tick owns the
 * async owner paint; the one drawPop tail follows it.
 * @param {any} c
 * @param {any} ownerPaint
 * @returns {void}
 */
function attachRop3HandoffPaintTail(c, ownerPaint) {
  if (ownerPaint && typeof ownerPaint.then === 'function') {
    const tail = Promise.resolve(ownerPaint).then(
      () => rop3HandoffDrawPopTail(c),
      () => rop3HandoffDrawPopTail(c),
    );
    if (typeof c.state.frame.activePaintTail !== 'undefined') c.state.frame.activePaintTail = tail;
    else void tail;
  } else rop3HandoffDrawPopTail(c);
}

/**
 * Complete one staged lw5 hand-off that the requesting frame published on
 * `c.state.session.pendingMainMenuHandoff`.
 * @param {any} c
 * @param {string} pending
 * @returns {true}
 */
function consumeRop3PendingMainMenu(c, pending) {
  c.state.session.pendingMainMenuHandoff = null;
  const host = hostOf(c);
  try {
    if (host.saves?.quickSavePopup) host.saves.dismiss();
  } catch { /* expected: the frame-teardown quick-save dismiss is best-effort */ }
  rop3ReturnToMainMenu(c, pending === 'lw5:op28' ? 'lw5:op28' : pending);
  attachRop3HandoffPaintTail(c, rop3HandoffTitlePaint(c));
  return true;
}

/**
 * Walk new VM effects for the lw5 hand-off. Native EventMgr_tickEvent
 * 0x4bfa8-0x4bfb8 reads the leave byte [em+0x502] and calls
 * LoadFrame_setLoadWhat(5) unconditionally at the script end: it tests
 * neither saveStep nor quickState, so a completed collection notice never
 * holds the return.
 * @param {any} c
 * @returns {boolean} true when the hand-off was staged
 */
function consumeRop3LeaveEffects(c) {
  const fx = c.rop3.session.effects;
  if (!Array.isArray(fx)) return false;
  const state = c.state.session;
  if (fx.length < state.leaveFxSeen) state.leaveFxSeen = 0;
  for (; state.leaveFxSeen < fx.length; state.leaveFxSeen += 1) {
    const e = fx[state.leaveFxSeen];
    if (e?.type === 'sceneResources' && e.loadWhat === 5) {
      state.leaveFxSeen += 1;
      // EventMgr_tickEvent @0x4bfb4 installs LoadFrame_setLoadWhat(5).
      // Staged for the next Process phase (LoadFrame_Process @0x6d8cc).
      state.pendingMainMenuHandoff = 'lw5:op28';
      // MainFrame_Render @0x6e654 tail MissionData_drawPop @0x6e674 on
      // the lw5 requesting frame (the EventMgr owner Render just returned).
      rop3HandoffDrawPopTail(c);
      return true;
    }
  }
  return false;
}

/**
 * S17-05: The requesting frame stages the lw5 request and completes its
 * frame, preserving its framebuffer and input ownership; the next
 * Process phase (LoadFrame_Process 0x6d8cc) runs the cleanup, opens
 * MainMenu 0x6d858, and starts its BGM 0x6d864.
 * @param {any} c
 * @returns {boolean}
 */
function rop3ConsumeMainMenuHandoff(c) {
  if (!c.state.session.gameStarted) return false;
  const pending = c.state.session.pendingMainMenuHandoff;
  if (pending) return consumeRop3PendingMainMenu(c, pending);
  return consumeRop3LeaveEffects(c);
}

/* ----------------------------- native run start ---------------------------- */

/**
 * Stage a fresh/deferred start: loadDataType(3) only stores the pending mode,
 * so prepare the run driver, unmount the title (null keys) and hand the loader
 * the mode the next LoadFrame_Process 0x6d8cc callback consumes.
 * @param {any} c
 * @param {string} mode
 * @param {boolean} deferred
 * @returns {boolean} true when the deferred fresh-start branch ran
 */
function stageDeferredRunStart(c, mode, deferred) {
  if (!(mode === 'new' || mode === 'gameinit' || mode === 'restart')) return false;
  if (deferred) return false;
  const host = hostOf(c);
  if (typeof host?.title?.unmount !== 'function') return false;
  const session = vmSessionOf(c);
  try {
    // [S19-05] StartMenu_select fresh @0x8ee1c-@0x8ee28, InitComp_KeyPressed @0x8e340-@0x8e348
    // and RestartSaved_KeyPressed @0x8e378-@0x8e380 each do LoadFrame_setLoadWhat(3) only
    // (@0x6d764 store, @0x6d768 Initialize, @0x6d770 SetElementFunc: null keys + LoadFrame_Process).
    // loadDataType is synchronous: the fresh branch writes it here; gameinit/restart already wrote
    // it at the 예 answer (prepare). LoadFrame_Process @0x6d8cc (PlaytimeStart @0x6d968,
    // GameFrame_loadRes @0x6d96c, Finalize -> onMsgMapLoaded @0x6d894) runs on the NEXT timer
    // callback, which consumes `_hostPendingRunStart`.
    const driver = c.state.session.runDriver;
    if (mode === 'new' || driver.prepared() !== mode) driver.prepare(mode);
    host.title.unmount(); // null keys: the title no longer takes input or ticks
    session._hostPendingRunStart = mode;
  } catch (error) {
    c.canvas.dataset.rop3HostError = errorText(error);
    notifyLifecycle(c, `검은방 3 — 시작 실패: ${errorText(error)}`);
    try { host.title.mount(); } catch { /* expected: the title may already be mounted */ }
    c.state.session.startInFlight = false;
  }
  return true;
}

/**
 * True when `mode` takes the native lw3 fresh path: new/gameinit/restart
 * always do, and continue does when no run save is installed.
 * @param {any} c
 * @param {string} mode
 * @returns {boolean}
 */
function isRop3FreshStart(c, mode) {
  if (mode === 'new' || mode === 'gameinit' || mode === 'restart') return true;
  if (mode !== 'continue') return false;
  const saves = hostOf(c)?.saves;
  return !(typeof saves?.hasRunSave === 'function' && saves.hasRunSave());
}

/**
 * Native LoadFrame_Process 0x6d968: GameFrame_PlaytimeStart runs BEFORE loadRes 0x6d96c.
 * Stamp playtime clock at entry for fresh game / loadWhat=3 modes.
 * @param {any} c
 * @returns {void}
 */
function beginRop3FreshLoadClock(c) {
  playtimeStartRoP3(c.state.frame.playClock); // LoadFrame lw3 @0x6d968 GameFrame_PlaytimeStart
  if (typeof c.state.session.loadingRes !== 'undefined') c.state.session.loadingRes = true;
  if (typeof c.state.session.loadAccruedMs === 'number') c.state.session.loadAccruedMs = 0;
}

/**
 * MC_knlCurrentTime, the same sample the pump folds. Extracted hosts that do
 * not bind the wall clock keep the page performance clock.
 * @param {any} c
 * @returns {number}
 */
function sampleRop3LoadWall(c) {
  try {
    if (typeof c.rop3WallNow === 'function') return c.rop3WallNow();
  } catch { /* expected: the injected wall clock may be unbound in a page harness */ }
  return (typeof performance !== 'undefined' && typeof performance.now === 'function') ? performance.now() : Date.now();
}

/**
 * [S07-R2-05] Exclude the pre-start pending interval preceding PlaytimeStart
 * 0x4fd30 while preserving room/minigame clocks, so the time before the run
 * is never charged to playtime.
 * @param {any} c
 * @param {number} loadStartWall
 * @returns {void}
 */
function creditRop3PreStartWall(c, loadStartWall) {
  const frame = c.state.frame;
  if (typeof frame.playWallPendingMs === 'number') frame.playWallPendingMs = 0;
  const preStartWall = (typeof frame.pumpWallLastMs === 'number' && frame.pumpWallLastMs > 0)
    ? Math.max(loadStartWall - frame.pumpWallLastMs, 0)
    : 0;
  if (preStartWall > 0 && typeof frame.playWallCreditMs === 'number') {
    frame.playWallCreditMs += preStartWall;
  }
}

/**
 * Fold the measured load wall into the playtime clock.
 * PlaytimePause folds now-stamp once (0x4fcc4). Slice deliveries
 * already took their share. The remainder is still inside the
 * pump's unconsumed wall pending, so credit it and let the next
 * fold drop it instead of counting the load twice.
 * @param {any} c
 * @param {number} loadStartWall
 * @returns {void}
 */
function foldRop3FreshLoadTime(c, loadStartWall) {
  const clock = c.state.frame.playClock;
  if (clock.paused !== 0) return;
  const wallDelta = Math.floor(sampleRop3LoadWall(c) - loadStartWall);
  const accrued = typeof c.state.session.loadAccruedMs === 'number' ? c.state.session.loadAccruedMs : 0;
  if (wallDelta > accrued) {
    const extra = wallDelta - accrued;
    playtimeAdvanceRoP3(clock, extra, c.patchPolicy ?? null);
    if (typeof c.state.frame.playWallCreditMs === 'number') c.state.frame.playWallCreditMs += extra;
  }
}

/**
 * [P3-S21-10] Continue's LoadFrame lw3 handoff is staged by installRunSave on
 * the same transaction; the next timer frame runs LoadFrame_Process (map load
 * + first Render) before PlaytimeStart and the run hand-off continue here.
 * @param {any} c
 * @returns {Promise<void>}
 */
async function settleRop3PendingOpening(c) {
  if (c.state.session.pendingOpening?.promise) await c.state.session.pendingOpening.promise;
}

/**
 * Publish the completed run start: an empty continue/restart returns to the
 * title, otherwise the shell closes, the run flips to started and the element
 * frame rate syncs.
 * No unconditional SetElementFunc here: LoadFrame lw3 0x6d968 runs
 * GameFrame_loadRes -> Map_loadMap, and EventMgr_onMsgMapLoaded calls
 * SetElementFunc 0x4c480 ONLY when no entry event owns the frame.
 * @param {any} c
 * @param {string} mode
 * @param {any} result
 * @returns {void}
 */
function applyRop3RunStartResult(c, mode, result) {
  if ((mode === 'continue' || mode === 'restart') && !result?.decoded && !result?.opened) {
    hostOf(c).title.mount();
    notifyLifecycle(c, '검은방 3 — 불러올 저장 데이터가 없습니다 (새 게임을 진행하세요).');
    return;
  }
  const shell = shellOf(c);
  shell.leaf = null;
  shell.menu = null;
  delete c.canvas.dataset.rop3Leaf;
  delete c.canvas.dataset.rop3Menu;
  c.state.session.gameStarted = true;
  c.state.session.pendingLoadWhat5 = false;
  if (hostOf(c)) hostOf(c).pendingLoadWhat5 = false;
  c.rop3SyncElementFrameRate();
}

/**
 * Publish a failed start on the dataset, tell the player, and restore the
 * title (it may already be mounted).
 * @param {any} c
 * @param {any} error
 * @returns {void}
 */
function reportRop3StartFailure(c, error) {
  c.canvas.dataset.rop3HostError = errorText(error);
  notifyLifecycle(c, `검은방 3 — 시작 실패: ${errorText(error)}`);
  try { hostOf(c).title.mount(); } catch { /* expected: the title may already be mounted */ }
}

/**
 * Start a native run. [S19-05] the deferred leg: rop3GameSlice sets
 * `_hostRunLoaderLeg` for the callback that owns LoadFrame_Process.
 * [P3-S21-07] Baseline the element-entry counter BEFORE the loader runs: the
 * load's own GameFrame entry (only when it had no entry event) must still
 * apply the default rate; an opening event must leave the 50 ms menu timer in
 * place until it completes.
 * @param {any} c
 * @param {string} mode
 * @returns {Promise<void>}
 */
async function startRoP3Run(c, mode) {
  const session = vmSessionOf(c);
  const deferred = session?._hostRunLoaderLeg === true;
  if (c.state.session.gameStarted || (c.state.session.startInFlight && !deferred)) return;
  c.state.session.startInFlight = true;
  if (session) session._hostElementEnterSeen = session.elementEnterSeq?.() ?? 0;
  if (stageDeferredRunStart(c, mode, deferred)) return;
  const isFreshLoad = isRop3FreshStart(c, mode);
  if (isFreshLoad) beginRop3FreshLoadClock(c);
  const loadStartWall = sampleRop3LoadWall(c);
  if (isFreshLoad) creditRop3PreStartWall(c, loadStartWall);
  try {
    const result = await c.state.session.runDriver.start(mode);
    await settleRop3PendingOpening(c);
    if (isFreshLoad) foldRop3FreshLoadTime(c, loadStartWall);
    else playtimeStartRoP3(c.state.frame.playClock); // LoadFrame lw3 @0x6d968 GameFrame_PlaytimeStart
    applyRop3RunStartResult(c, mode, result);
  } catch (error) {
    reportRop3StartFailure(c, error);
  } finally {
    if (typeof c.state.session.loadingRes !== 'undefined') c.state.session.loadingRes = false;
    c.state.session.startInFlight = false;
  }
}

/* ------------------------------- factory ---------------------------------- */

/**
 * Install the Pack-3 run-lifecycle lane on the shared host context `c` and
 * return the installed API (the host stack calls this once per context).
 * @param {any} c
 * @returns {any}
 */
export function createRop3RunLifecycleHost(c) {
  const api = {
    /** @returns {void} */
    ensureRoP3GameOverMount: () => ensureRoP3GameOverMount(c),
    /** @returns {void} */
    ensureRoP3CreditsMount: () => ensureRoP3CreditsMount(c),
    /** @returns {boolean} */
    rop3EventPointHeld: () => rop3EventPointHeld(c),
    /** @param {number} lx @param {number} ly @param {string} kind @returns {boolean} */
    queueRoP3EventTouch: (lx, ly, kind) => queueRoP3EventTouch(c, lx, ly, kind),
    /** @returns {string|null} */
    consumeRoP3EventTouch: () => consumeRoP3EventTouch(c),
    /** @param {any} snap @returns {void} */
    syncRoP3SelectMount: (snap) => syncRoP3SelectMount(c, snap),
    /** @param {number} mapId @returns {number} */
    sceneMusicByte: (mapId) => sceneMusicByte(c, mapId),
    /** @returns {void} */
    drainRoP3Audio: () => drainRoP3Audio(c),
    /** @param {any} [landing] @returns {Promise<any> | any} */
    stageRoP3Opening: (landing = null) => stageRoP3Opening(c, landing),
    /** @returns {Promise<any>} */
    beginRoP3Opening: () => beginRoP3Opening(c),
    /** @param {any} decoded @param {any} [options] @returns {Promise<void>} */
    applyRoP3RunLanding: (decoded, options = {}) => applyRoP3RunLanding(c, decoded, options),
    /** @returns {void} */
    rop3StageQuitToMainMenu: () => rop3StageQuitToMainMenu(c),
    /** @param {string} via @returns {void} */
    rop3ReturnToMainMenu: (via) => rop3ReturnToMainMenu(c, via),
    /** @returns {boolean} */
    rop3ConsumeMainMenuHandoff: () => rop3ConsumeMainMenuHandoff(c),
    /** @param {string} mode @returns {Promise<void>} */
    startRoP3Run: (mode) => startRoP3Run(c, mode),
  };
  Object.assign(c, api);
  return api;
}
