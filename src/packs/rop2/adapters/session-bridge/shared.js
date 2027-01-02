// @ts-check
import {
  installRoP2MenuFrameRate, installRoP2NetFrameRate, setRoP2NetworkCadence,
} from '../../domain/cadence.js';
import { resolveRoP2InstalledElementOwner } from '../ui/index.js';
import { projectRoP2RunRecord } from '../ui/saves.js';
import { rop2TakeTouchPoint } from '../../presentation/ui/key-latch.js';

export const ROP2_TITLE_SUBMENU_PHASES = Object.freeze(['start', 'confirm', 'resreq', 'help', 'net', 'cash', 'quit']);

/**
 * @param {any} canvas
 * @returns {{ lcdW: number, lcdH: number }}
 */
export function liveRop2Lcd(canvas) {
  return {
    lcdW: Number.isInteger(canvas?.width) && canvas.width > 0 ? canvas.width : 240,
    lcdH: Number.isInteger(canvas?.height) && canvas.height > 0 ? canvas.height : 400,
  };
}

/**
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
export function rop2VmFnOf(c, name) {
  const fn = c.rop2.session?.[name];
  if (typeof fn !== 'function') {
    throw new Error(`rop2 host seam MISSING: session.${name} (the vm-rop2/boot refactor has not exposed it)`);
  }
  return fn;
}

/**
 * @param {any} c
 * @returns {number}
 */
export function readRop2ClockAnchor(c) {
  if (c.rop2.chapterClockSampleAt > 0) return c.rop2.chapterClockSampleAt;
  if (c.rop2.gameplayResumeAt > 0) return c.rop2.gameplayResumeAt;
  return c.rop2.lastClockSampleAt > 0 ? c.rop2.lastClockSampleAt : 0;
}

/**
 * Host element owner resolution (OptMenu/GameMenu/MiniGame/LoadFrame/...).
 * @param {any} c
 * @returns {string | null}
 */
export function rop2InstalledElementOwner(c) {
  return resolveRoP2InstalledElementOwner(/** @type {any} */ ({
    rop2GameStarted: c.state.session.gameStarted,
    rop2Menu: c.state.menu.active,
    rop2OptOverlay: c.state.menu.optOverlay,
    rop2Qm: c.state.qm.active,
    rop2Mini: c.state.mini.active,
    rop2CollectionHub: c.state.session.collectionHub,
    rop2Title: c.state.session.host?.title ?? null,
    rop2PendingLoadWhat3: Boolean(c.state.session.host?.pendingLoadWhat3),
    rop2PendingLoadWhat5: Boolean(c.state.session.host?.pendingLoadWhat5),
    session: c.rop2.session,
  }));
}

/**
 * KeywordDscMenu_loadKeywordImg @ 0x593b8 (GM_LoadImage ic/IMG_CU_%02d): a
 * cached image, a pending promise, or null while it loads / is absent.
 * @param {any} c
 * @param {number} idx
 * @returns {any}
 */
export function rop2HubKwImage(c, idx) {
  const cache = c.state.art.hubKwImages;
  if (cache.has(idx)) return cache.get(idx);
  const manifest = c.rop2.pack2?.manifest;
  const rec = manifest?.recordByName.get(`ic/IMG_CU_${String(idx).padStart(2, '0')}`);
  const image = rec ? manifest.imageById.get((rec.imageIds ?? [])[0]) : null;
  if (!image) {
    cache.set(idx, null);
    return null;
  }
  const pending = Promise.resolve(c.renderer.loadImage(image.src, image.format)).then(
    (img) => {
      const resolved = img ?? null;
      cache.set(idx, resolved);
      return resolved;
    },
    () => {
      cache.delete(idx);
      return null;
    },
  );
  cache.set(idx, pending);
  return pending;
}

/**
 * Open the out-of-game Collection hub (StartMenu row 3 -> Collection).
 * Total: never throws into the input path.
 * @param {any} c
 * @returns {void}
 */
export function openRop2CollectionHub(c) {
  rop2TakeTouchPoint(c.state.input.keyLatch);
  try {
    c.recoverRop2PendingProfile?.();
    // MenuFrame_selectMainMenu case 3 @ 0x63908: if _isMustRead, runs GameData_LoadForMainMenu @ 0x40df4
    c.state.session.host.saves.reloadTitleRun(c.rop2.session);
    c.state.session.collectionHub.mount();
  } catch (/** @type {any} */ error) {
    try { c.canvas.dataset.rop2CollectionError = String(error?.message ?? error); } catch { /* expected: detached node */ }
  }
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {void}
 */
export function publishRop2WaitState(c, snap) {
  const d = c.canvas.dataset;
  if (snap.error) { d.rop2State = 'blocked'; return; }
  // 'idle' means the WORLD owner holds the frame: the EventMgr released the
  // wait AND no script is queued (EventMgr_tickEvent @ 0x3fa3c keeps the owner
  // BUSY over the screenFx finish frame — RP7). Pump-owned frames with
  // wait===null (selectRetiredThisFrame or queued scripts) coalesce to
  // 'wait:yield' rather than publishing 'wait:null'.
  if (snap.wait === null && snap.selectRetiredThisFrame !== true && (snap.queue?.length ?? 0) === 0) {
    d.rop2State = 'idle';
    // Read-only live run-bank mirror for the native-canvas ending tests.
    try { d.rop2LiveBank = JSON.stringify(c.rop2.bankView()); } catch { /* expected: observation only */ }
  } else if (snap.wait === 'gameover') d.rop2State = 'gameover';
  else if (snap.wait === 'credits') d.rop2State = 'credits';
  else d.rop2State = `wait:${snap.wait ?? 'yield'}`;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function buildRop2RunDigest(c) {
  const bank = c.rop2.bankView();
  return {
    mapId: bank.mapId, room: bank.room, heroChar: bank.heroChar,
    clearCount: bank.clearCount, inventory: bank.inventory,
    events: (bank.events ?? []).slice(0, 24),
    // The eight D-lanes (sweep-gameover-saves §1): the continue case must PROVE
    // the save->continue->re-save cycle preserves them, so the projected
    // record's lane values ride the digest (a rolling npc-bank checksum keeps
    // the dataset small).
    lanes: buildRop2RunDigestLanes(c),
  };
}

/**
 * @param {any} c
 * @returns {any}
 */
export function buildRop2RunDigestLanes(c) {
  const r = projectRoP2RunRecord(c.rop2.session);
  return {
    npc: r.npcBytes.reduce(/** @param {any} a @param {any} b */ (a, b) => (a * 31 + b) % 65521, 0),
    kwAccess: [...r.keywordAccessStatus],
    eachMapSitu: [...r.eachMapSituBytes],
    showHero: r.showHero,
    titleIdx: r.mapTitleIdx,
    miniIdx: r.miniMapIdx,
    playTimeMs: r.playTimeMs,
    rankTimeMs: r.rankTimeMs,
  };
}

/**
 * @param {boolean} on
 * @returns {void}
 */
export function applyRop2NetworkCadence(on) {
  setRoP2NetworkCadence(on);
  if (on === true) installRoP2NetFrameRate();
  else installRoP2MenuFrameRate();
}

/**
 * Browser audio element for one adapter voice. Prefer the media port; fall
 * back to the host window's Audio constructor or the process global.
 * @param {any} c
 * @param {string} src
 * @returns {any}
 */
export function createRop2AudioPlayer(c, src) {
  try {
    const fromPorts = c.ports?.media?.createElement?.(src);
    if (fromPorts) return fromPorts;
  } catch {
    /* expected: minimal FakeAudio stub lacks DOM element methods */
  }
  const AudioCtor = c.win?.Audio ?? (typeof Audio === 'function' ? Audio : null);
  return typeof AudioCtor === 'function' ? new AudioCtor(src) : null;
}
