// @ts-check
/*
 * Pack-3 (`검은방 3` / Room of Prey 3) host minigame lane.
 *
 * Extracted from `src/packs/rop3/index.js` lines 5571-6090 (Wave 3 Stage
 * 3C-1b, additive only). The lane owns the op23 minigame mount, the native
 * key/touch/step path, the popup-card text banks, the MiniGame_Render frame
 * and the SUC/FAIL resolve sample. Every ARM `@0x...` provenance comment,
 * `ORIGINAL-BUG` note and `canvas.dataset.rop3*` key is preserved.
 *
 * Shared mutable state lives on the canonical `c.state` containers
 * (`mini.active`, `frame.*`, `input.*`, `shell.*`, `nb.hold`, `art.*`,
 * `session.*`, `world.nav`); cross-lane calls go through `c.*` dynamically.
 */

import {
  KEY as ROP3_MG_KEY,
  SUC_SWITCH as ROP3_MG_SUC_SWITCH,
  FAIL_SWITCH as ROP3_MG_FAIL_SWITCH,
  artRecord as artRecordRoP3,
  imbRecord as imbRecordRoP3,
  createMiniGame as createRoP3MiniGame,
  disposeMiniGame as disposeRoP3MiniGame,
  miniKeyPressed as rop3MiniKeyPressed,
  miniKeyReleased as rop3MiniKeyReleased,
  miniTouch as rop3MiniTouch,
  miniFrame as rop3MiniFrame,
  timerRemaining as rop3MiniTimerRemaining,
} from '../domain/minigames/index.js';
import { stuPagesForSlot as rop3MiniStuPages } from '../application/minigames/touch.js';
import { getSwitchEventRop3 } from '../domain/state.js';
import { describeChapterClock } from '../presentation/render/hud.js';
import {
  describeRoP3MinigameDraw, validateRoP3MinigameArt, paintRoP3Minigame, warmRoP3MinigameArt,
} from '../presentation/render/minigame.js';
import { paintRoP3MissionPop } from '../presentation/render/mission-popup.js';
import { parseSpriteRecord3 } from '../presentation/render/sprite.js';
import { getMissionTitle } from '../domain/data/catalogs.js';
import { createRoP3Stu } from '../domain/data/touch-layout.js';
import { clampRoP3ClockDelta, fetchJson, hostKeyDeliveryAllowed } from './state.js';

/** Policy used when a harness binds no Pack-3 policy: every site stays off. */
const ROP3_MINI_NO_PATCH_POLICY = Object.freeze({
  /** @returns {boolean} */
  isEnabled: () => false,
  /** @returns {void} */
  patchFired: () => {},
});

/**
 * Evaluate one Pack-3 patch site against the host policy, emitting telemetry
 * exactly when the site is enabled (same contract as `createRoP3PatchGate`).
 * @param {any} c
 * @param {string} id
 * @param {string} site
 * @param {any} [detail]
 * @returns {boolean}
 */
function isRop3MiniPatchOn(c, id, site, detail = null) {
  const policy = c.patchPolicy ?? ROP3_MINI_NO_PATCH_POLICY;
  const enabled = policy.isEnabled(id);
  if (enabled && site) policy.patchFired({ id, site, detail });
  return enabled;
}

/**
 * Read the host's integer wall clock (MC_knlCurrentTime shape).
 * @param {any} c
 * @returns {number}
 */
function readRop3WallNow(c) {
  return typeof c.rop3WallNow === 'function' ? c.rop3WallNow() : Date.now();
}

/**
 * Read the host's monotonic clock, falling back to the wall sample.
 * @param {any} c
 * @param {number} fallbackMs
 * @returns {number}
 */
function readRop3MonotonicNow(c, fallbackMs) {
  return typeof c.rop3MonotonicNow === 'function' ? c.rop3MonotonicNow() : fallbackMs;
}

/**
 * Sample the signed wall tail since the last pump and clamp it through the
 * ROP3-B24 monotonic policy, exactly like the host slice did.
 * @param {any} c
 * @returns {{ wallNow: number, boundaryMs: number }}
 */
function readRop3PlayBoundary(c) {
  const wallNow = readRop3WallNow(c);
  const wallLast = typeof c.state.frame.pumpWallLastMs === 'number' ? c.state.frame.pumpWallLastMs : 0;
  const deltaMs = wallLast ? wallNow - wallLast : 0;
  return { wallNow, boundaryMs: clampRoP3ClockDelta(deltaMs, c.patchPolicy) };
}

/**
 * Deliver one reducer-owned minigame audio cue. Audio is best-effort: a
 * harness may bind no audio host.
 * @param {any} c
 * @param {'enter'|'pop'|'exit'} phase
 * @returns {void}
 */
function playRop3MiniCue(c, phase) {
  try {
    c.state.session.host.audio.handle({ type: 'minigame', phase });
  } catch {
    /* expected: reducer-owned minigame cue; the audio host may be absent in harnesses */
  }
}

/**
 * Publish a host status line when the shell bound its notify port.
 * @param {any} c
 * @param {string} message
 * @returns {void}
 */
function notifyRop3Mini(c, message) {
  if (typeof c.notify === 'function') c.notify(message);
}

/**
 * Native MainFrame_PointRelease vertical release codes: only the four
 * direction codes are released while `_isInKeyReleasedMenu` is set.
 * @param {any} key
 * @returns {boolean}
 */
function isRop3VerticalReleaseKey(key) {
  return key === -1 || key === -2 || key === 0x32 || key === 0x38;
}

/**
 * Host input liveness: v6 lambda188 0x3cea8 readiness plus the pack-3 hidden
 * and resume-pending gates.
 * @param {any} c
 * @returns {boolean}
 */
function rop3InputLive(c) {
  return hostKeyDeliveryAllowed(c.state.frame.appHidden, c.gate.isCurrent(c.token))
    && !c.state.input.resumePending;
}

/**
 * v6 touch admission (mid 197 0x3c878): a touch UP is delivered only for a
 * tracked DOWN. MainFrame_PointRelease 0x6db38-0x6db70 delivers strictly to
 * the active owner; with `_isInKeyReleasedMenu` set it releases only the four
 * vertical direction codes (-1, -2, 0x32, 0x38). Horizontal codes survive.
 * @param {any} c
 * @param {any} entry
 * @returns {boolean}
 */
function rop3DeliverTouchUp(c, entry) {
  let delivered = false;
  if (c.state.mini.active) {
    const mini = c.state.mini.active;
    if (mini.state?.family === 'Release') {
      // [S14-02] MainFrame_setTouchReleaseTime @0x6e32c: 0x6e348-0x6e358 reads
      // signed _tReleaseX and returns while it is > 0, so only the first
      // admitted UP since MainFrame_initTouchPoint reaches MiniGame_KeyReleased
      // @0x78ce8 (0x6e39c). The UP is still consumed by the gesture gate.
      if ((mini.touchReleaseX | 0) > 0) return true;
      mini.touchReleaseX = Number.isFinite(entry?.x) ? entry.x : 0;
      rop3MiniStep(c, { type: 'keyup', key: ROP3_MG_KEY.OK, pointerId: entry?.id });
      delivered = true;
    }
    return delivered;
  }
  if (c.state.shell.shell?.collection) {
    if (c.state.shell.collHold && isRop3VerticalReleaseKey(c.state.shell.collHold.key)) {
      c.rop3CollKeyRelease();
      delivered = true;
    }
    return delivered;
  }
  if (c.state.shell.shell?.leaf?.nb) {
    if (c.state.nb.hold && isRop3VerticalReleaseKey(c.state.nb.hold.key)) {
      c.rop3NbKeyRelease();
      delivered = true;
    }
    return delivered;
  }
  return delivered;
}

/**
 * Release the tracked touch hold on a pointer UP/CANCEL, hide or resize. A bare
 * UP is dropped so it can never clear a keyboard-created hold.
 * @param {any} c
 * @param {any} [event]
 * @returns {boolean}
 */
function rop3ReleaseTrackedTouchHold(c, event = null) {
  const handoff = c.state.session.pendingMainMenuHandoff;
  const loaderPending = typeof handoff === 'string' && handoff.length > 0;
  if (loaderPending) return false; // LoadFrame MainFrame_Null release owner
  if (event) {
    const result = c.state.input.gesture.pointerUp(event);
    return result.deliver && rop3InputLive(c)
      ? rop3DeliverTouchUp(c, { id: event.pointerId ?? 1, x: result.x, y: result.y }) : false;
  }
  const entries = c.state.input.gesture.cancel();
  for (const entry of entries) rop3DeliverTouchUp(c, entry);
  return entries.length > 0;
}

/**
 * MiniGame_LoadRes 0x7d0c4 reads t/T_MINI as bank 4 and t/T_TOUCH_MINI as
 * bank 0xb; DrawPopUp 0x7adec reads bank 0xb on the shipped touch build
 * (`_isTouchPhone = 1`). Fail closed on a malformed bank.
 * @param {any} json
 * @returns {any}
 */
function parseRoP3MiniTexts(json) {
  if (!json || json.format !== 'roomofprey3-linked-text-v1') {
    throw new Error('rop3 minigame texts: unexpected linked-text.json format');
  }
  /** @type {Record<string, any>} */
  const out = {};
  for (const name of ['t/T_MINI', 't/T_TOUCH_MINI']) {
    const bank = json.banks?.[name];
    if (!bank || !Number.isInteger(bank.count) || !Array.isArray(bank.entries) || bank.entries.length !== bank.count) {
      throw new Error(`rop3 minigame texts: ${name} bank malformed`);
    }
    const entries = [];
    for (let i = 0; i < bank.entries.length; i += 1) entries.push(readRop3MiniTextEntry(bank.entries[i], i, name));
    out[name] = entries;
  }
  return out;
}

/**
 * Validate one staged linked-text entry.
 * @param {any} entry
 * @param {number} index
 * @param {string} bankName
 * @returns {string}
 */
function readRop3MiniTextEntry(entry, index, bankName) {
  if (!entry || entry.id !== index || typeof entry.text !== 'string') {
    throw new Error(`rop3 minigame texts: ${bankName} entry ${index} malformed`);
  }
  return entry.text;
}

/**
 * Cache the staged t/T_MINI + t/T_TOUCH_MINI strings once. A failed read
 * degrades to texts = null (the card op is stripped by the painter), never to
 * invented strings.
 * @param {any} c
 * @returns {Promise<void>}
 */
async function ensureRop3MiniTexts(c) {
  if (c.state.art.miniTexts) return;
  // [p3-G4] t/T_MINI IS staged (public/assets3/linked-text.json, 70
  // entries) — read it once and hand the painter its strings; a failed
  // read degrades to texts = null (card op stripped, absence published),
  // never to invented strings.
  try {
    c.state.art.miniTexts = parseRoP3MiniTexts(await fetchJson('linked-text.json'));
  } catch (error) {
    /* expected: a missing/malformed linked-text bank degrades to no popup card strings */
    c.canvas.dataset.rop3MiniTextError = String(/** @type {any} */ (error)?.message ?? error);
    c.state.art.miniTexts = null;
  }
}

/**
 * Map_loadMapImage 0x76f78 of the origin room: ids 0x11/0x21/0x26 load
 * 0x10/0x20/5 mirrored (DM_ConvertImageMirror 8); 3/13/0x30 are
 * GM_LoadDoubleImage (row + mirrored row, painted by the minigame painter).
 * @param {any} c
 * @returns {any}
 */
function rop3MiniRoomEnv(c) {
  const scene = c.rop3.pack3.scenario?.byScene?.get(c.rop3.session.mapId);
  const id = Number.isInteger(scene?.imageId) ? scene.imageId : null;
  if (id === null) return { roomImage: null, roomMirror: 0 };
  const remap = /** @type {any} */ ({ 0x11: 0x10, 0x21: 0x20, 0x26: 5 })[id];
  // 3 / 0xd / 0x30: GM_LoadDoubleImage @0x5c6a4 (@0x76fe8-0x77004, @0x77054):
  // each row is the record row followed by its horizontal mirror (2W wide).
  return { roomImage: `mt/IMG_M_${String(remap ?? id).padStart(2, '0')}`, roomMirror: remap === undefined ? 0 : 8,
    roomDouble: id === 3 || id === 0xd || id === 0x30 };
}

/**
 * The live popup-card string lookup (bank 0xb = touch build).
 * @param {any} c
 * @param {number} bank
 * @param {number} idx
 * @returns {string}
 */
function rop3MiniTextFn(c, bank, idx) {
  return c.state.art.miniTexts?.[bank === 0xb ? 't/T_TOUCH_MINI' : 't/T_MINI']?.[idx] ?? '';
}

/**
 * Load every image of one manifest record into `images[name]` in manifest
 * child order. A missing record is a bundle error (fail closed).
 * @param {any} c
 * @param {any} manifest
 * @param {string} name
 * @param {any} images
 * @returns {Promise<any[]>}
 */
async function loadRop3MiniRecord(c, manifest, name, images) {
  const record = manifest.recordByName.get(name);
  if (!record) throw new Error(`rop3 minigame art: missing manifest record ${name}`);
  const list = [];
  for (const id of record.imageIds ?? []) {
    const image = manifest.imageById.get(id);
    list.push(image ? await c.renderer.loadImage(image.src, image.format) : null);
  }
  images[name] = list;
  return list;
}

/**
 * Parse one hex byte from a staged sprite payload.
 * @param {string} pair
 * @returns {number}
 */
function readRop3HexByte(pair) {
  return Number.parseInt(pair, 16);
}

/**
 * Slots 6-9 draw the button sprite `s/SPR_MINI_06_1` over the
 * `i/MGR_MINI_06_1` cell bank (PRESS_SPRITE_RECORD; the same sprite+atlas split
 * as the RoP2 mount).
 * @param {any} c
 * @param {any} manifest
 * @param {number} slot
 * @param {any} images
 * @returns {Promise<{ sprites: any, spriteImages: any }>}
 */
async function loadRop3MiniSpriteArt(c, manifest, slot, images) {
  const sprites = {};
  const spriteImages = {};
  if (slot < 6 || slot > 9) return { sprites, spriteImages };
  let raw = null;
  for (const item of c.rop3.pack3.spritesJson?.sprites ?? []) {
    if (item.name === 's/SPR_MINI_06_1' && item.payloadHex) { raw = item; break; }
  }
  if (!raw) throw new Error('rop3 minigame art: missing sprite payload s/SPR_MINI_06_1');
  sprites['s/SPR_MINI_06_1'] = parseSpriteRecord3(
    Uint8Array.from(String(raw.payloadHex).match(/../g) ?? [], readRop3HexByte),
    raw.name,
  );
  await loadRop3MiniRecord(c, manifest, 'i/MGR_MINI_06_1', images);
  spriteImages['s/SPR_MINI_06_1'] = images['i/MGR_MINI_06_1'];
  return { sprites, spriteImages };
}

/**
 * Load the minigame art bundle: slot panel, popup chrome, timer strip, GUI
 * back-button atlas, origin-room image, imb backdrop and slot 6-9 sprite.
 * @param {any} c
 * @param {number} slot
 * @param {any} pending
 * @returns {Promise<any>}
 */
async function ensureRoP3MiniArt(c, slot, pending) {
  const manifest = c.rop3.pack3.manifest;
  const images = {};
  await loadRop3MiniRecord(c, manifest, artRecordRoP3(slot), images); // slot panel (all children; the painter validates sizes)
  await loadRop3MiniRecord(c, manifest, 'i/MGR_MINI_POP', images); // popup card chrome
  await loadRop3MiniRecord(c, manifest, 'i/MGR_TIMER', images); // countdown strip (timed slots + the press/release render path)
  await loadRop3MiniRecord(c, manifest, 'i/MGR_GUI', images); // _cGUIImage: the back button child 0x1c (slots 1/10/11/12)
  const roomName = rop3MiniRoomEnv(c).roomImage;
  if (roomName && manifest.recordByName.get(roomName)) await loadRop3MiniRecord(c, manifest, roomName, images); // ctx+0x30 room image
  const back = Number.isInteger(pending?.backImgIdx) ? pending.backImgIdx : -1;
  if (back !== -1) await loadRop3MiniRecord(c, manifest, /** @type {any} */ (imbRecordRoP3(back)), images); // room imb backdrop (slot 7 parks with −1: skipped)
  const { sprites, spriteImages } = await loadRop3MiniSpriteArt(c, manifest, slot, images);
  await ensureRop3MiniTexts(c);
  return {
    images, banks: images, sprites, spriteImages,
    texts: c.state.art.miniTexts,
    font: c.state.art.hostArt?.font ?? null,
  };
}

/**
 * Create the decoded td/T_D_MG zone bank for the minigame's touch acts. A
 * missing bank keeps keys playable while taps stay unavailable.
 * @param {any} c
 * @param {number} slot
 * @returns {any}
 */
function createRop3MiniStu(c, slot) {
  try {
    const decoded = c.state.art.touchLayouts?.['td/T_D_MG'] ?? null;
    if (!decoded) throw new Error('rop3 minigame: decoded td/T_D_MG bank missing (tap seam unavailable)');
    const stu = createRoP3Stu();
    stu.initWithResource(decoded);
    const pages = rop3MiniStuPages(slot); // unknown slot THROWS (fail closed)
    stu.setPage(pages.set[0]);
    for (const extra of pages.attach) stu.attachPage(extra);
    return stu;
  } catch (error) {
    /* expected: a missing tap bank keeps keys playable while taps fail closed */
    c.canvas.dataset.rop3MiniError = String(/** @type {any} */ (error)?.message ?? error);
    return null; // keys still play; taps need the zone bank
  }
}

/**
 * Mount the VM's pending op23 minigame: create the slot through the session
 * seam, attach its stu page(s), publish the mount and start the art load.
 * @param {any} c
 * @param {any} pending
 * @returns {any}
 */
function createRop3MiniRecord(c, pending) {
  const slot = pending.slot;
  let state = null;
  let createCtx = null;
  try {
    createCtx = c.state.session.sessionObj.minigameCreateCtx(slot); // answer (0/1) + rng (2/3/4/5/11) or the contract throws BY DESIGN
    // MiniGame_Render reads _iBackImgIdx, Map_getDPY ((lcdH-310)>>1) and
    // Map_getShowY of the ORIGIN room; the shipped build is a touch phone.
    createCtx.backImgIdx = Number.isInteger(pending.backImgIdx) ? pending.backImgIdx : -1;
    createCtx.dpy = (400 - 310) >> 1;
    createCtx.showY = typeof c.state.world.nav?.view?.showY === 'number' ? c.state.world.nav.view.showY : createCtx.dpy;
    createCtx.touch = 1;
    state = createRoP3MiniGame(slot, createCtx);
    if (state && typeof state === 'object' && typeof c.patchPolicy !== 'undefined') /** @type {any} */ (state).policy = c.patchPolicy;
  } catch (error) {
    /* expected: minigameCreateCtx throws BY DESIGN when the answer/rng seam is unavailable */
    c.canvas.dataset.rop3MiniError = String(/** @type {any} */ (error)?.message ?? error);
    return null;
  }
  return { slot, state, stu: createRop3MiniStu(c, slot), createCtx };
}

/**
 * Install the active minigame record on `c.state.mini.active` and publish its
 * initial dataset/VM state.
 * @param {any} c
 * @param {any} record
 * @returns {any}
 */
function installRop3MiniRecord(c, record) {
  const { slot, state, stu, createCtx } = record;
  const mini = {
    slot, state, art: null, stu, sfxSent: false,
    // [P3-C40] LoadFrame_Process owns input/frames until MiniGame_LoadRes returns (@0x6d94c -> b LoadFrame_Finalize @0x6d944 -> MiniGame_SetElementFunc @0x6d87c)
    loading: true,
    clockMs: Number.isFinite(createCtx?.nowMs) ? createCtx.nowMs : 0,
    env: rop3MiniRoomEnv(c),
    // [S14-02] MainFrame_initTouchPoint @0x6e1d8 writes -1 to the signed
    // press/release X latches (0x6e218-0x6e224); MiniGame_SetElementFunc
    // @0x7d418 installs the PointTime callbacks for ids 8/9.
    touchPointX: -1,
    touchReleaseX: -1,
    loaderHidden: false,
    /**
     * [ROP3-B12] Clear the signed release latch on an idle frame.
     * @returns {void}
     */
    clearIdleRelease() {
      const active = c.state.mini.active;
      if (active && active.touchReleaseX >= 0 && isRop3MiniPatchOn(c, 'ROP3-B12', 'rop3MiniStep:idleClear')) {
        active.touchReleaseX = -1;
      }
    },
  };
  c.state.mini.active = mini;
  const d = c.canvas.dataset;
  d.rop3MiniSlot = String(slot);
  d.rop3MiniFamily = String(state.family);
  d.rop3MiniOutcome = '';
  d.rop3MiniDone = '0';
  d.rop3MiniError = '';
  d.rop3MiniLoad = 'loading';
  publishRoP3MiniState(c);
  c.publishRoP3VmState();
  playRop3MiniCue(c, 'enter');
  return mini;
}

/**
 * Finish the asynchronous art load for one mount. A remount makes the result
 * stale; a failed fetch fails open on input only.
 * @param {any} c
 * @param {any} mini
 * @param {any} pending
 * @returns {Promise<void>}
 */
async function loadRop3MiniArt(c, mini, pending) {
  try {
    const art = await ensureRoP3MiniArt(c, mini.slot, pending);
    try { warmRoP3MinigameArt(art); } catch { /* expected: decode warm-up is an optimisation only */ }
    if (c.state.mini.active !== mini) return; // unmounted / remounted meanwhile
    mini.art = art;
    mini.loading = false; // LoadFrame_Finalize: MiniGame_SetElementFunc owns keys/touch/frames from here
    // [S14-02] MainFrame_ElementPointTime @0x6e244 runs
    // MainFrame_initTouchPoint @0x6e1d8 when the PointTime handlers are
    // installed at Finalize: any tap that landed behind the loader is
    // discarded, so the first post-load DOWN is admitted.
    mini.touchPointX = -1;
    mini.touchReleaseX = -1;
    mini.wallPendingMs = undefined; // the minigame clock starts at Finalize: the load time is never charged
    c.canvas.dataset.rop3MiniLoad = 'ready';
  } catch (error) {
    /* expected: a failed art fetch keeps input live and publishes the missing art */
    c.canvas.dataset.rop3MiniError = String(/** @type {any} */ (error)?.message ?? error);
    // Fail open on INPUT only (the port's "keys still play" stance for a missing tap bank): a broken art
    // fetch must not soft-lock the parked script; the painter keeps publishing the missing art.
    if (c.state.mini.active === mini) {
      mini.loading = false;
      c.canvas.dataset.rop3MiniLoad = 'failed';
    }
  }
}

/**
 * Mount the VM's pending minigame. The VM parks on wait='minigame' (op23
 * two-stage request with pendingRequest {slot,backImgIdx}); the host creates
 * the slot through the session seam, attaches the slot's td/T_D_MG stu page(s),
 * paints the MiniGame_Render frame, routes canvas taps and the native key path
 * into stepMiniGame, and resolves the module's OWN verdict through
 * resolveRoP3Minigame. Audio stays in the reducer. The exit path is native-only:
 * the INTRO/RESULT popup gate (OK/CLR) plus each family's own CLR arm — no quit
 * button exists natively and none is invented here.
 * @param {any} c
 * @returns {void}
 */
function mountRoP3Minigame(c) {
  if (c.state.mini.active) return;
  const pending = c.rop3.session.pendingRequest;
  if (!pending || pending.type !== 'minigame') return;
  const record = createRop3MiniRecord(c, pending);
  if (!record) return;
  const mini = installRop3MiniRecord(c, record);
  void loadRop3MiniArt(c, mini, pending);
}

/**
 * Flatten the attached stu pages' hit zones into one act-code list.
 * @param {any} stu
 * @returns {any[]}
 */
function collectRop3MiniZones(stu) {
  const zones = [];
  for (const id of stu.attachedPages) {
    const page = stu.page(id);
    for (const zone of page.zones) {
      zones.push({ act: zone.act, x1: zone.x1, y1: zone.y1, x2: zone.x2, y2: zone.y2, ox: page.originX, oy: page.originY });
    }
  }
  return zones;
}

/**
 * Publish the live minigame state and touch-zone bank to the canvas dataset.
 * @param {any} c
 * @returns {void}
 */
function publishRoP3MiniState(c) {
  const mini = c.state.mini.active;
  if (!mini) return;
  const s = mini.state;
  const view = {
    slot: s.slot, family: s.family, popup: s.popup, done: !!s.done, success: !!s.success,
  };
  for (const key of ['gauge', 'combo', 'attempts', 'cursor', 'held', 'count', 'armed', 'variant']) {
    if (typeof /** @type {any} */ (s)[key] === 'number' || typeof /** @type {any} */ (s)[key] === 'boolean') /** @type {any} */ (view)[key] = /** @type {any} */ (s)[key];
  }
  if (s.timer) /** @type {any} */ (view).timerMs = rop3MiniTimerRemaining(s);
  c.canvas.dataset.rop3MiniState = JSON.stringify(view);
  // The live zone bank the case taps: attached stu pages with act codes
  // and origin-relative rects (logical point = page origin + rect).
  try {
    const stu = mini.stu;
    c.canvas.dataset.rop3MiniStu = stu
      ? JSON.stringify({ pages: stu.attachedPages, zones: collectRop3MiniZones(stu) }).slice(0, 4000)
      : 'no-stu';
  } catch {
    /* expected: publish is best-effort when the stu bank is absent */
  }
}

/**
 * Bank the minigame's still-unconsumed room wall time at the native
 * SetPop/ExitMiniGame instant (the interval belongs to the chapter clocks, the
 * dwell behind the popup never accrues).
 * @param {any} input
 * @returns {number}
 */
function readRop3MiniTickBankMs(input) {
  const rMs = Number.isFinite(input.roomMs) ? input.roomMs : input.roomWallMs;
  if (Number.isFinite(rMs)) return rMs;
  return Number.isFinite(input.wallMs) ? input.wallMs : 0;
}

/**
 * Key/touch transition: bank and consume the ROOM pending (+ pause boundary),
 * advance the minigame ctx clock and restamp the pump samples.
 * @param {any} c
 * @returns {number}
 */
function bankRop3MiniEventClocks(c) {
  const frame = c.state.frame;
  const mini = c.state.mini.active;
  // Key or touch step: bank and consume the ROOM pending (+ pause boundary)
  const { wallNow, boundaryMs } = readRop3PlayBoundary(c);
  // SetPop @0x7b268 leaves playtime running: preserve the boundary
  // consumed by the room pause so the next pump still counts it.
  const playPending = typeof frame.playWallPendingMs === 'number' && Number.isFinite(frame.playWallPendingMs)
    ? frame.playWallPendingMs : 0;
  frame.playWallPendingMs = playPending + boundaryMs;
  if (typeof frame.pumpWallLastMs === 'number') frame.pumpWallLastMs = wallNow;
  if (typeof frame.pumpPerfLastMs === 'number') {
    frame.pumpPerfLastMs = readRop3MonotonicNow(c, wallNow);
  }
  // The pump lane owns these accumulators; the transition consumes them
  // exactly once, carrying the sub-ms fraction forward.
  const pendBase = typeof frame.roomWallPendingMs === 'number' && Number.isFinite(frame.roomWallPendingMs) ? frame.roomWallPendingMs : null;
  const pendMs = (pendBase ?? (typeof frame.roomWallFracMs === 'number' ? frame.roomWallFracMs : 0)) + boundaryMs;
  const bankMs = Math.floor(pendMs);
  frame.roomWallFracMs = pendMs - bankMs;
  frame.roomWallPendingMs = undefined;
  // Only the ctx pending moves rop3Mini.clockMs (+ pause boundary)
  const ctxPending = (Number.isFinite(mini.wallPendingMs) ? mini.wallPendingMs : 0) + boundaryMs;
  const ctxBankMs = Math.floor(ctxPending);
  mini.wallPendingMs = ctxPending - ctxBankMs;
  mini.clockMs += ctxBankMs;
  return bankMs;
}

/**
 * [SB-03/P3-C04] A transition out of play / into done banks the room clocks at
 * the SetPop / ExitMiniGame instant. [S13-07] The same pause runs at every done
 * exit. A tick step's frame interval is the slice's roomMs (already consumed
 * there); a key/touch step banks the still-unconsumed pending room wall time at
 * the key instant.
 * @param {any} c
 * @param {any} input
 * @param {boolean} doneBefore
 * @param {any} popupBefore
 * @returns {void}
 */
function bankRop3MiniTransition(c, input, doneBefore, popupBefore) {
  const mini = c.state.mini.active;
  if (!mini) return;
  const s = mini.state;
  if (doneBefore || !(s.done || (popupBefore === 'play' && s.popup !== 'play'))) return;
  // [SB-03/P3-C04] MiniGame_SetPop @0x7b268 banks the room clocks at the
  // transition instant (RTimerPause(1) @0x7b2a4 + TimerPause(1) @0x7b2ac
  // BEFORE the popup byte store @0x7b2c8): the PLAY interval up to a
  // result popup belongs to the chapter/R clocks, and the dwell behind
  // the popup never accrues. A key-driven exit (Grasp/Puzzle CLR) ends
  // the minigame inside this step — resolveRoP3Minigame below unmounts
  // synchronously — so the pending wall time is banked NOW, at the
  // transition instant, never deferred into the result dwell.
  // (The popup literal is contract POPUP.PLAY, minigames/contract.js;
  // rop3MiniStep is also extracted by audit hosts that bind no POPUP
  // table, so the constant is not referenced here.)
  //
  // [S13-07] The SAME pause runs at every done exit: MiniGame_ExitMiniGame
  // @0x7d538 calls RTimerPause(1) @0x7d578 and TimerPause(1) @0x7d580
  // BEFORE _mapToLoad @0x7d598 and LoadFrame_setLoadWhat(4) @0x7d5a0, so
  // the interval up to the acknowledgement (including the unsliced pump
  // remainder between the last card frame and the OK, and a result card
  // whose clocks a hide/show resumed) is banked once and both clocks are
  // frozen through the loader. A result-card ack leaves popup === result,
  // so the old play-only predicate missed it; `s.done` alone catches both
  // the PLAY->done and the result->done arms without double-banking.
  const bankMs = input.type === 'tick' ? readRop3MiniTickBankMs(input) : bankRop3MiniEventClocks(c);
  // MiniGame_SetPop @0x7b268 -> TimerPause(1) @0x7b2ac preserves signed now-start without clamping.
  if (bankMs !== 0) c.state.session.sessionObj.minigameBankClock(bankMs);
  try { c.rop3.session.pauseRoP3Timers(true); } catch { /* expected: SetPop's pause trio is optional in minimal harnesses */ }
}

/**
 * Apply one host input to the active minigame state (key, keyup, touch, or the
 * per-pump MiniGame_Render frame).
 * @param {any} c
 * @param {any} input
 * @returns {any}
 */
function applyRop3MiniInput(c, input) {
  const mini = c.state.mini.active;
  // Host input queue mirrors the native event order: MiniGame_KeyPressed
  // @0x7d720 at the event and MiniGame_KeyReleased @0x78ce8 at the UP
  // (MainFrame_KeyReleased @0x6dab0). A press+release between two frames
  // clears _iKeyCode before the next MiniGame_KeyProc @0x7d774.
  // [S13-01 / S18-06] MiniGame_KeyPressed @0x7d720 -> Press_KeyProc ->
  // PopKeyProc @0x7d5d4/@0x7d6b4 -> TimerPause(0) @0x790f8/@0x79134 samples
  // MC_knlCurrentTime at the event instant: compute event time including
  // the signed wall tail since the last pump so the countdown deadline
  // anchors to the actual key event.
  if (input.type === 'key') {
    const { boundaryMs } = readRop3PlayBoundary(c);
    const eventNowMs = Number.isFinite(input.nowMs)
      ? input.nowMs
      : mini.clockMs + Math.floor(mini.wallPendingMs || 0) + boundaryMs;
    mini.state = rop3MiniKeyPressed(mini.state, input.key, eventNowMs);
  } else if (input.type === 'keyup') {
    // [S14-03] MainFrame_KeyReleased @0x6dab0 invokes the installed
    // MiniGame_KeyReleased @0x78ce8 directly; 0x78d08-0x78d18 clears
    // _lMouseCTime and writes -9999 to _iKeyCode AT THE EVENT, for every
    // minigame id. A key pressed and released between two frames never
    // reaches MiniGame_KeyProc @0x7d774.
    mini.state = rop3MiniKeyReleased(mini.state);
  } else if (input.type === 'touch') {
    mini.state = rop3MiniTouch(mini.state, input.act);
  } else {
    // ORIGINAL-BUG P3-S14-R2-01: MiniGame_Process @0x7dd74 calls checkTouchPoint (tail initTouchPoint @0x7d1d4) only for a pending act or _tPointX >= 0, so an idle frame keeps _tReleaseX and the next short tap's UP is dropped.
    const consumeTouch = mini.state.pendingAct !== -1 || mini.state.pendingTouch === true;
    mini.state = rop3MiniFrame(mini.state, input.nowMs, rop3MiniTextFn.bind(null, c)).state;
    if (consumeTouch) {
      mini.touchPointX = -1;
      mini.touchReleaseX = -1;
    }
    mini.clearIdleRelease?.();
  }
  return mini.state;
}

/**
 * The native host seam: MiniGame_KeyPressed / KeyReleased at the event, the
 * touch act code for the next frame's checkTouchPoint, and one MiniGame_Render
 * frame per pump tick (Process -> KeyProc -> draw).
 * @param {any} c
 * @param {any} input
 * @returns {any}
 */
function rop3MiniStep(c, input) {
  const mini = c.state.mini.active;
  if (!mini) return;
  // [P3-C40] LoadFrame_SetElementFunc @0x6d6f4: MainFrame_NullKey (GOT 0x3c0 -> @0x6dadc, `bx lr`) is the
  // press AND release handler (@0x6d704/@0x6d724) until Finalize: drop the input, never latch it.
  if (mini.loading === true) { c.canvas.dataset.rop3MiniInput = `loader:${input.type}`; return 'loader'; }
  const before = mini.state.sfxCount | 0;
  const popupBeforeStep = mini.state.popup;
  const doneBeforeStep = mini.state.done === true;
  const s = applyRop3MiniInput(c, input);
  bankRop3MiniTransition(c, input, doneBeforeStep, popupBeforeStep);
  if ((s.sfxCount | 0) > before) {
    mini.sfxSent = true; // MiniGame_SetPop(1|2) -> SM_PlayEff(0,0) (reducer-owned)
    playRop3MiniCue(c, 'pop');
  }
  publishRoP3MiniState(c);
  c.publishRoP3VmState();
  if (s.done) void resolveRoP3Minigame(c, s); // the module's OWN verdict; never an auto-success
}

/**
 * Publish the SUC/FAIL latch sample and outcome/switch dataset after the
 * module's verdict was resolved. The sample is synchronous with the resolve:
 * the slot's SUC/FAIL bit is a transient one-shot router, not a persistent
 * trophy, and the origin re-entry script consumes it on its branch.
 * @param {any} c
 * @param {number} slot
 * @param {string} outcome
 * @param {any} d
 * @returns {void}
 */
function publishRop3MiniResolved(c, slot, outcome, d) {
  const g0 = c.rop3.session.game;
  const sucBit0 = ROP3_MG_SUC_SWITCH[slot];
  const failRaw0 = ROP3_MG_FAIL_SWITCH[slot];
  const latchedSuc = Number.isInteger(sucBit0) && sucBit0 !== 0xff && getSwitchEventRop3(g0, sucBit0) === 1;
  const latchedFail = Number.isInteger(failRaw0) && failRaw0 !== 0xff && getSwitchEventRop3(g0, failRaw0) === 1;
  d.rop3MiniLatched = latchedSuc ? String(sucBit0) : (latchedFail ? `fail:${failRaw0}` : 'unset');
  d.rop3MiniLatchedSet = (latchedSuc || latchedFail) ? '1' : '0';
  // [P3-C20] ExitMiniGame @0x7d538 only latches the bit (@0x7d570), banks the
  // clocks (@0x7d578/@0x7d580), arms _mapToLoad (@0x7d598/@0x7d59c) and
  // LoadFrame_setLoadWhat(4) (@0x7d5a0) -> GameFrame_changeLoadRes ->
  // Map_loadMap (@0x50d60). The origin re-entry then runs on the ordinary event
  // frames and PARKS on its authored text for the player (slot 7: f2 text 19 /
  // f1 text 13; slot 13: func41 text 62 / func39 text 57).
  // [P3-S21-09 / S13-02 / S13-03] MiniGame_ExitMiniGame @0x7d538 and
  // MiniGame_Render @0x7dd98 do not load, paint or reassert BGM on
  // acknowledgement; room rendering, navigation init and BGM reassert
  // belong to the next LoadFrame_Process @0x6d8cc (@0x6d974-@0x6d978)
  // slice in rop3GameSlice.
  const g = c.rop3.session.game;
  const sucBit = ROP3_MG_SUC_SWITCH[slot];
  const failRaw = ROP3_MG_FAIL_SWITCH[slot];
  const successSet = Number.isInteger(sucBit) && sucBit !== 0xff && getSwitchEventRop3(g, sucBit) === 1;
  const failSet = Number.isInteger(failRaw) && failRaw !== 0xff && getSwitchEventRop3(g, failRaw) === 1;
  d.rop3MiniOutcome = outcome;
  // rop3MiniSwitch is the state at the resolve instant. The return script
  // has not reached its op96 consumer, so the SUC/FAIL bit normally still
  // reads set.
  d.rop3MiniSwitch = successSet ? String(sucBit) : (failSet ? `fail:${failRaw}` : 'unset');
  d.rop3MiniSwitchSet = (successSet || failSet) ? '1' : '0';
  const snap = c.rop3.session.snapshot();
  c.publishRoP3VmState();
  d.rop3Map = String(snap.mapId);
  notifyRop3Mini(c, `검은방 3 — 미니게임 ${outcome} (스위치 ${d.rop3MiniLatched})`);
}

/**
 * Resolve the module's OWN verdict: latch the slot's SUC/FAIL bit, dispose the
 * minigame and hand the origin re-entry to the VM. Never an auto-success.
 * @param {any} c
 * @param {any} s
 * @returns {Promise<void>}
 */
async function resolveRoP3Minigame(c, s) {
  const slot = c.state.mini.active?.slot;
  if (slot === undefined || slot === null) return;
  const outcome = s.success ? 'success' : 'failure';
  const d = c.canvas.dataset;
  d.rop3MiniDone = '1';
  /** @type {any} */ (disposeRoP3MiniGame)(s);
  c.state.mini.active = null;
  try {
    // S13-02: MiniGame_ExitMiniGame @0x7d538 arms _mapToLoad(origin) and
    // LoadFrame_setLoadWhat(4) @0x7d5a0, then finalizes without making audio calls.
    // Map_eventSceneInfo @0x722c0 stamps header[4] to scene/request music,
    // LoadFrame_Process @0x6d8cc kind 4 reloads resources, and LoadFrame_Finalize
    // @0x6d7e0 -> EventMgr_onMsgMapLoaded @0x6d894 -> EventMgr_onMsgMapEvent @0x4c41c
    // asserts music after the first entry tick.
    // Invalidate lastMap so the loader frame in rop3GameSlice will run
    // mapHeader -> entry script audio -> bgmReassert via drainRoP3Audio.
    c.state.session.fx.lastMap = undefined;
    c.state.session.sessionObj.minigameResolve({ id: slot, outcome }); // ExitMiniGame: SUC/FAIL bit + origin re-entry
    // Latch sample, SYNCHRONOUS with the resolve: the slot's SUC/FAIL bit
    // is a transient one-shot router, not a persistent trophy. The origin
    // re-entry script CONSUMES it on its branch — scene 39 f2 runs
    // op96[60,0,0] on the success branch (then the cutscene + op61 walk to
    // scene 27), f1 runs op96[61,0,0] on the failure branch (then op18[8]
    // gameover). By the time the player walks the return tail the bit is
    // natively gone, so the case proof reads THIS sample: the same live
    // array, before any further VM tick.
    publishRop3MiniResolved(c, slot, outcome, d);
  } catch (error) {
    /* expected: a failing resolve seam surfaces on the dataset instead of throwing into the step tail */
    d.rop3MiniOutcome = 'error';
    d.rop3MiniError = String(/** @type {any} */ (error)?.message ?? error);
  }
}

/**
 * Describe the live chapter clock riding the minigame frame, if the clock bank
 * is present. The painter treats absence as no clock strip.
 * @param {any} c
 * @param {any} lcd
 * @returns {any}
 */
function readRop3MiniRoomClock(c, lcd) {
  try {
    return /** @type {any} */ (describeChapterClock)(c.rop3.session.game, lcd, 'minigame', null, { policy: c.patchPolicy });
  } catch {
    /* expected: the chapter clock description is optional for the minigame painter */
    return null;
  }
}

/**
 * MissionData_drawPop retained overlay: MainFrame_Render 0x6e654-0x6e674 draws
 * the active owner first, then the popup. The overlay is composited after the
 * minigame repaint without advancing it for extra browser paints.
 * @param {any} c
 * @returns {void}
 */
function paintRop3MiniWaitOverlay(c) {
  const ops = c.state.frame.waitOverlayPop;
  if (!ops || !ops.length) return;
  paintRoP3MissionPop(c.renderer.ctx, ops, {
    cm: c.state.art.hostArt?.banks?.['i/MGR_CM'] ?? null,
    font: c.state.art.hostArt?.font ?? null,
    text: rop3MiniOverlayText.bind(null, c),
  }, { policy: c.patchPolicy });
}

/**
 * Resolve one retained mission-pop text op through the shell text banks.
 * @param {any} c
 * @param {any} op
 * @returns {string}
 */
function rop3MiniOverlayText(c, op) {
  if (op.role === 'title') {
    return typeof c.rop3ShellCatalog === 'function' && typeof getMissionTitle !== 'undefined'
      ? c.rop3ShellCatalog(getMissionTitle, op.missionId) : '';
  }
  return typeof c.rop3ShellText === 'function' ? c.rop3ShellText(op.bank, op.textId) : '';
}

/**
 * Paint one MiniGame_Render frame: the family plan, its art audit, the
 * GameFrame_drawTimer(1) strip and the retained mission-pop overlay.
 * @param {any} c
 * @returns {void}
 */
function paintRoP3MiniFrame(c) {
  const d = c.canvas.dataset;
  const mini = c.state.mini.active;
  if (!mini) return;
  if (!mini.art) { d.rop3MiniArt = 'pending'; return; }
  try {
    // [p3-G4] feed the staged t/T_MINI entries (ensureRoP3MiniArt) so the
    // intro/result card is painted with its native DrawPopUp @0x7ada8
    // geometry; only a failed staged-bank read strips the card op.
    // GameFrame_drawTimer(1) (@0x7dff4 tail): the strip reads the live VM
    // clock cell each frame (remaining = limit - elapsed, mode 1).
    const lcd = { CX: c.canvas.width >> 1, CY: c.canvas.height >> 1, W: c.canvas.width, H: c.canvas.height, dpy: (c.canvas.height - 310) >> 1 };
    const roomClock = readRop3MiniRoomClock(c, lcd);
    const plan = describeRoP3MinigameDraw(mini.state, { ...mini.env, roomClock });
    d.rop3MiniText = mini.art.texts ? 'live' : 'missing:t/T_TOUCH_MINI (linked-text bank unreadable at runtime; surface + input live)';
    validateRoP3MinigameArt(plan, mini.art);
    const audit = paintRoP3Minigame(c.renderer.ctx, plan, mini.art);
    paintRop3MiniWaitOverlay(c);
    d.rop3MiniPaint = JSON.stringify(audit).slice(0, 900);
    d.rop3MiniArt = 'painted';
  } catch (error) {
    /* expected: a painter failure surfaces on the dataset without poisoning the pump */
    d.rop3MiniError = String(/** @type {any} */ (error)?.message ?? error);
  }
}

/**
 * [audit-J1] Native keypad code for a keyboard event (RoP3 mount parity).
 * Host convention (PC numpad 789/456/123): browser 2 = DOWN, 8 = UP for
 * direction-reading families (Ana, Grasp); number-reading families (Digi,
 * Puzzle) keep the literal digit (native GameFrame_KeyProcess 0x3d784 /
 * contract.js).
 * @param {any} c
 * @param {any} event
 * @returns {number|null}
 */
function rop3MiniKeyForEvent(c, event) {
  const k = event.key;
  if (k === 'Enter') return ROP3_MG_KEY.OK;
  if (k === 'Escape' || k === 'Backspace') return ROP3_MG_KEY.CLR;
  if (k === '*') return ROP3_MG_KEY.STAR;
  if (k === '#') return ROP3_MG_KEY.HASH;
  if (k === 'ArrowUp') return ROP3_MG_KEY.UP;
  if (k === 'ArrowDown') return ROP3_MG_KEY.DOWN;
  if (k === 'ArrowLeft') return ROP3_MG_KEY.LEFT;
  if (k === 'ArrowRight') return ROP3_MG_KEY.RIGHT;
  if (typeof k === 'string' && k.length === 1 && k >= '0' && k <= '9') {
    const fam = c.state.mini.active?.state?.family;
    if (fam === 'Ana' || fam === 'Grasp') {
      if (k === '2') return 0x38; // browser 2 -> DOWN (native 0x38)
      if (k === '8') return 0x32; // browser 8 -> UP (native 0x32)
    }
    return 0x30 + Number(k);
  }
  return null;
}

/**
 * Install the Pack-3 minigame lane on the shared host context `c` and return
 * the installed API (the stack calls this exactly once per host context).
 * @param {any} c
 * @returns {any}
 */
export function createRop3MinigamesHost(c) {
  const api = {
    /** @returns {boolean} */
    rop3InputLive: () => rop3InputLive(c),
    /** @param {any} entry @returns {boolean} */
    rop3DeliverTouchUp: (entry) => rop3DeliverTouchUp(c, entry),
    /** @param {any} [event] @returns {boolean} */
    rop3ReleaseTrackedTouchHold: (event) => rop3ReleaseTrackedTouchHold(c, event),
    /** @returns {void} */
    mountRoP3Minigame: () => mountRoP3Minigame(c),
    /** @returns {void} */
    publishRoP3MiniState: () => publishRoP3MiniState(c),
    /** @param {any} json @returns {any} */
    parseRoP3MiniTexts: (json) => parseRoP3MiniTexts(json),
    /** @param {number} slot @param {any} pending @returns {Promise<any>} */
    ensureRoP3MiniArt: (slot, pending) => ensureRoP3MiniArt(c, slot, pending),
    /** @returns {any} */
    rop3MiniRoomEnv: () => rop3MiniRoomEnv(c),
    /** @param {number} bank @param {number} idx @returns {string} */
    rop3MiniTextFn: (bank, idx) => rop3MiniTextFn(c, bank, idx),
    /** @param {any} input @returns {any} */
    rop3MiniStep: (input) => rop3MiniStep(c, input),
    /** @param {any} state @returns {Promise<void>} */
    resolveRoP3Minigame: (state) => resolveRoP3Minigame(c, state),
    /** @returns {void} */
    paintRoP3MiniFrame: () => paintRoP3MiniFrame(c),
    /** @param {any} event @returns {number|null} */
    rop3MiniKeyForEvent: (event) => rop3MiniKeyForEvent(c, event),
  };
  Object.assign(c, api);
  return api;
}
