// @ts-check
/**
 * Pack 4 front-end bridge: the native frame manager (title / menu / game
 * start / slots / options / collection pages), the funnel boot and Continue
 * restore, the costume QuickSave mode, and the title-return tails.
 */

import { evalScene0Entry } from '../application/title-flow.js';
import { createRoP4Boot, isTimedWait4 } from './boot.js';
import { createRoP4Device } from '../presentation/ui/device-facade.js';
import { createRoP4OfflineService } from '../presentation/ui/offline-service.js';
import { createPageHooks } from '../presentation/ui/page-hooks.js';
import { createCollectServices } from '../presentation/ui/collection-facade.js';
import { FRAME as ROP4_FRAME } from '../presentation/ui/frame-controller.js';
import { createFrontMount, FRONT_PHASE } from '../presentation/ui/front-mount.js';
import { createCp949Encoder, createMxFont } from '../presentation/render/mx-text.js';
import { getNativeMxFont, setNativeMxFont } from '../presentation/render/native-font.js';
import { isSaveAbleSlot4 } from '../domain/state.js';
import { createRoP4QuickSave, rop4QuickSaveRefused } from '../presentation/ui/quick-save.js';
import {
  makeCursor4, resetCursorForOp4, resetCursorForSceneLoad4,
} from '../domain/cursor.js';
import { restoreRop4Slot } from './storage-bridge.js';

/** @param {any} host @returns {void} */
export function createRop4FrontendBridge(host) {
  installFrontendMount(host);
  installFrontendMenu(host);
  installFrontendTitle(host);
  installFrontendCursor(host);
  installFrontendDrain(host);
  installFrontendFunnel(host);
  installFrontendCostume(host);
}

/**
 * [P4-G03] One save-slot header cell: the canonical room-title entry of a
 * scene (`scenario.byScene.get(mapId).header.entry`, the s8 CSV room row —
 * the same lookup the collection hub resolves), with the content-room
 * index only as the not-yet-booted fallback. System banks (>= 172) resolve
 * through `bySystem` at asset `id + 172` (`Scene::LoadScene 0xab4bc`).
 * @param {{scenario?: any, rooms?: any[], level?: number, mapId?: number}} o
 * @returns {{room: number, level: number}}
 */
export function rop4SlotHeaderOfMap({ scenario = null, rooms = [], level = 0, mapId } = {}) {
  const entry = scenarioEntryOf(scenario, mapId);
  let room;
  if (Number.isInteger(entry)) {
    room = (entry << 24) >> 24; // s8(entry), the CSV room-row cell
  } else {
    const row = (rooms ?? []).findIndex((r) => r?.sceneIdx === mapId);
    room = row < 0 ? 0 : row;
  }
  return { room, level: Number.isInteger(level) ? level & 0xff : 0 };
}

/** @param {any} scenario @param {any} mapId @returns {any} */
function scenarioMapEntry(scenario, mapId) {
  if (mapId >= 172) return scenario.bySystem?.get?.(mapId + 172)?.header?.entry;
  return scenario.byScene?.get?.(mapId)?.header?.entry;
}

/** @param {any} scenario @param {any} mapId @returns {any} */
function scenarioScenesEntry(scenario, mapId) {
  const scenes = Array.isArray(scenario.scenes) ? scenario.scenes : [];
  const assetId = mapId >= 172 ? mapId + 172 : null;
  const byId = scenes.find(/** @param {any} s @returns {any} */ (s) => s?.id === mapId)
    ?? (assetId === null ? undefined : scenes.find(/** @param {any} s @returns {any} */ (s) => s?.id === assetId));
  if (byId) return byId.header?.entry ?? null;
  const positional = scenes[mapId];
  if (!positional || (positional.id !== undefined && positional.id !== mapId && positional.id !== assetId)) return null;
  return positional.header?.entry ?? null;
}

/**
 * Canonical `header.entry` (the s8 CSV room row) of a VM map id, matching
 * `boot.roomRecordOf`: regular scenes 0..171 read `byScene`, system banks
 * 172..310 read `bySystem` at asset `id + 172`. Returns null for unknown or
 * out-of-range ids so callers keep their own fallbacks (the slot-header room
 * index, the HUD minimap lock, the collection null). The plain `scenes`
 * array remains the legacy pre-Map fallback: by VM id (or, for a system
 * bank, by asset id), then by position only when the record at that index
 * does not name a different id — never aliasing another room's entry.
 * @param {any} scenario @param {any} mapId @returns {any}
 */
export function scenarioEntryOf(scenario, mapId) {
  if (!scenario || !Number.isInteger(mapId)) return null;
  if (mapId < 0 || mapId > 310) return null;
  const hit = scenarioMapEntry(scenario, mapId);
  if (hit !== null && hit !== undefined) return hit;
  return scenarioScenesEntry(scenario, mapId);
}

/**
 * [P4-G03] The live chapter/level byte for a slot header: resident
 * `cGVar+6` (mirrored on the VM session as `epBuyPart4`, written by
 * `RunEpBuyEvent 0x88f3c`), else the front-end host's `cGVar.f6` cell.
 * Safe `0` only while no boot/session exists yet.
 * @param {any} host @param {any} boot @returns {number}
 */
export function rop4LiveSlotHeaderLevel(host, boot) {
  const fromSession = boot?.session?.epBuyPart4;
  if (Number.isInteger(fromSession)) return fromSession & 0xff;
  const cg = host?.frontMount?.fe?.host?.cGVar;
  const fromCell = cg?.f6 ?? cg?.[6];
  return Number.isInteger(fromCell) ? fromCell & 0xff : 0;
}

/** @param {any} host @returns {any} */
function installFrontendMount(host) {
  host.frontPending = { mode: 0, slot: 0 };
  host.frontTapped = false;
  host.mountFrontend = async () => {
    if (!getNativeMxFont()) {
      const fontMxJson = await host.fetchJson('font-mx.json').catch(() => null);
      if (fontMxJson) setNativeMxFont(createMxFont(fontMxJson));
    }
    const frontFont = getNativeMxFont();
    host.frontFont = frontFont;
    host.renderer?.setFont?.(frontFont);
    host.frontDevice = createRoP4Device({
      storage: host.storageOf() ?? { getItem: () => null, setItem() {}, removeItem() {} },
      content: host.content,
      encode: createCp949Encoder(frontFont),
      headerOfMap: (/** @type {any} */ mapId) => {
        const boot = host.residentBoot?.() ?? null;
        return rop4SlotHeaderOfMap({
          scenario: boot?.scenario ?? null,
          rooms: host.content?.rooms ?? [],
          level: rop4LiveSlotHeaderLevel(host, boot),
          mapId,
        });
      },
      onLoadDataType: (/** @type {any} */ mode, /** @type {any} */ slot) => { host.frontPending = { mode, slot }; },
      residentGame: () => host.residentBoot()?.session?.game ?? null,
      buyBits: (/** @type {any} */ n) => {
        const g = host.residentBoot()?.session?.game ?? null;
        return g && isSaveAbleSlot4(g, n + 1) ? 1 : 0;
      },
    });
    mountCollectServices(host, frontFont);
    host.menuBootEnsure();
    host.frontMount = createFrontMount(/** @type {any} */ ({
      canvas: host.canvas, shell: host.shell, fetchJson: /** @param {any} path @returns {any} */ (path) => host.fetchJson(String(path).replace(/^assets4\//, '')), font: frontFont, renderer: host.renderer,
      gesture: host.rop4Gesture, doc: host.doc, win: host.win,
      services: host.collectServices,
      gf: host.hudGf,
      inv: host.invSeam,
      hooks: frontMountHooks(host),
    }));
    host.shell._rop4Front = host.frontMount;
    host.rop4Frontend = host.frontMount;
  };
}

/** @param {any} host @param {any} frontFont @returns {any} */
function mountCollectServices(host, frontFont) {
  host.collectServices = createCollectServices({
    device: host.frontDevice,
    content: host.content,
    resident: host.residentBoot,
    storage: host.storageOf,
    room: () => {
      const entry = scenarioEntryOf(host.rop4Boot?.scenario, host.rop4Boot?.currentSceneId);
      return host.rop4Boot && Number.isInteger(entry) ? { room: entry << 24 >> 24, flagB: host.rop4Boot.session?.epBuyPart4 ?? 0 } : null;
    },
  });
  host.offlineService = createRoP4OfflineService({ storage: host.storageOf(), policy: host.patchPolicy });
  host.collectServices.storage = host.storageOf;
  host.collectServices.offlineService = host.offlineService;
  host.collectServices.patchPolicy = host.patchPolicy;
  host.collectServices.pages = createPageHooks(/** @type {any} */ ({
    fetchJson: /** @param {any} path @returns {any} */ (path) => host.fetchJson(String(path).replace(/^assets4\//, '')),
    root: 'assets4', font: frontFont, now: host.effectiveClockMs, content: host.content, patchPolicy: host.patchPolicy,
    storage: host.storageOf(), getGameData: () => host.residentBoot()?.session?.game ?? null,
    recordMiniGame: /** @param {any} record @returns {any} */ (record) => host.offlineService.records.record('mini', record),
    openUrl: /** @param {any} url @param {any} kind @returns {any} */ (url, kind) => {
      host.canvas.dataset.rop4ContactLink = kind;
      return host.win?.open?.(url, '_blank', 'noopener,noreferrer') ?? null;
    },
  }));
  host.collectServices.loadDataFile = () => host.frontDevice.fs.loadCashData();
}

/** @param {any} host @returns {any} */
function frontMountHooks(host) {
  return {
    isCurrent: () => host.gate.isCurrent(host.token),
    inputLive: host.inputLive,
    sound: /** @param {any} req @returns {any} */ (req) => { void host.frontSound(req); },
    vibrate: host.vibrate,
    optionsRead: () => host.optionsRead(),
    optionsWrite: /** @param {any} bytes @returns {any} */ (bytes) => host.optionsWrite(bytes),
    periodChanged: () => host.pumpRetime(),
    exit: () => {
      host.canvas.dataset.rop4Exit = '1';
      host.frontMount.stop();
      try { host.audioPlayer.stopAll(); } catch { /* expected: audio stop is best-effort during exit */ }
      host.hudLoop.stop();
      host.surfaceLoop.stop();
      host.ports.net?.navigateToSelector?.();
    },
    external: /** @param {any} id @returns {any} */ (id) => { void handleExternalFrame(host, id); },
    gameReturn: host.hudReturn,
    episodeBuyReturn: () => {
      host.canvas.dataset.rop4Phase = 'game';
      void host.surfaceTail();
    },
    onFrame: /** @param {any} name @returns {any} */ (name) => onFrontFrame(host, name),
    error: /** @param {any} error @returns {any} */ (error) => { host.canvas.dataset.rop4FrontError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 300); },
  };
}

/** @param {any} host @param {any} name @returns {any} */
function onFrontFrame(host, name) {
  if (!host.gate.isCurrent(host.token)) return;
  host.canvas.dataset.rop4FrontFrame = name ?? '';
  if (name === 'MenuFrame' && host.canvas.dataset.rop4Phase === 'game') {
    host.quitToTitle('system-menu:title @0x97244', { menuUp: true });
  }
  const phase = (/** @type {any} */ (FRONT_PHASE))[name];
  if (phase !== undefined && name !== 'ExternalFrame') host.canvas.dataset.rop4Phase = phase;
  if (name === 'MenuFrame' && !host.frontTapped) {
    host.frontTapped = true;
    try { host.flow.tapTitle(); } catch { /* expected: shell record only */ }
    host.canvas.dataset.rop4State = 'menu';
    host.notify('타이틀 — 검은방 4 메뉴');
  }
}

/** @param {any} host @param {any} id @returns {Promise<any>} */
async function handleExternalFrame(host, id) {
  host.canvas.dataset.rop4FrontExternal = String(id);
  if (id === ROP4_FRAME.GAME && host.frontMount.fe.host.cGVar.f0f) {
    const scene = host.frontMount.fe.host.cGVar.f2 & 0xffff;
    host.canvas.dataset.rop4FrontEndingPreview = String(scene);
    host.frontMount.suspend();
    host.canvas.dataset.rop4Phase = 'game';
    void host.showFunnel({ preview: scene });
    return;
  }
  if (id === ROP4_FRAME.GAME) {
    startGameFromSlot(host);
    return;
  }
  if (id === ROP4_FRAME.QUICK_SAVE && host.frontMount.fe.host.cVar.f10 === 4) {
    void host.costumeQuickSave();
    return;
  }
  if (id === ROP4_FRAME.QUICK_SAVE && host.rop4Boot) {
    saveFromPicker(host);
    return;
  }
  void host.frontMount.resume();
}

/** @param {any} host @returns {any} */
function startGameFromSlot(host) {
  const { mode, slot } = host.frontPending;
  const present = [0, 1, 2].map((n) => host.slotHasSave(n));
  host.enterMode = mode === 1 ? 'load' : 'new';
  host.playSlot = slot;
  host.noSlotExists = !present.some(Boolean);
  try { host.flow.newLoadSlot(slot, { occupied: mode === 1 && present[slot] }); } catch { /* expected: shell record only */ }
  host.frontMount.suspend();
  host.canvas.dataset.rop4Phase = 'game';
  void host.showFunnel({ restore: mode === 1 ? slot : false });
}

/** @param {any} host @returns {any} */
function saveFromPicker(host) {
  const slot = host.frontMount.fe.host.cVar.slot;
  host.frontMount.suspend();
  host.canvas.dataset.rop4Phase = 'game';
  if (host.frontMount.fe.host.cVar.f10 === 0) {
    host.doSaveSlot(host.playSlot, { mode: 0, onQuit: async () => { await host.frontMount.resume(); } });
    return;
  }
  host.doSaveSlot(slot, {
    onQuit: async () => { host.canvas.dataset.rop4Phase = 'saveslot'; await host.frontMount.resume(); },
  });
}

/** @param {any} host @returns {any} */
function installFrontendMenu(host) {
  host.menuBootEnsure = () => {
    if (host.menuBoot) return Promise.resolve(host.menuBoot);
    if (host.menuBootPromise === null) {
      const bootFactory = host.createBoot ?? createRoP4Boot;
      host.menuBootPromise = bootFactory({ fetchJson: host.fetchJson, base: host.siteBase(), vibrate: host.vibrate, patchPolicy: host.patchPolicy, setStatus() {} }).then(/** @param {any} b @returns {any} */ (b) => {
        host.menuBoot = b;
        host.frontDevice.fs.loadCashData();
        return b;
      }).catch(() => {
        host.menuBootPromise = null;
        return null;
      });
    }
    return host.menuBootPromise;
  };
  host.residentBoot = () => host.rop4Boot ?? host.rop4Resident ?? host.menuBoot;
  host.showMenu = () => {
    if (!host.gate.isCurrent(host.token)) return;
    const top = host.frontMount.fe?.frame;
    if (top && top.constructor.name === 'ExternalFrame' && top.prev) void host.frontMount.resume();
    else void host.frontMount.show(ROP4_FRAME.MENU);
  };
}

/** @param {any} host @returns {any} */
function installFrontendTitle(host) {
  host.quitToTitle = /** @param {any} via @param {any} _ @returns {any} */ (via, { menuUp = false } = {}) => quitToTitle(host, via, menuUp);
  host.previewCheck = () => previewCheck(host);
  host.previewEnd = /** @param {any} via @returns {any} */ (via) => previewEnd(host, via);
  host.titleReturnCheck = () => titleReturnCheck(host);
}

/** @param {any} host @param {any} via @param {any} menuUp @returns {any} */
function quitToTitle(host, via, menuUp) {
  host.eventClose({ repaint: false });
  try { host.audioPlayer.stopAll(); } catch { /* expected: stop is best-effort */ }
  host.publishAudio('rop4AudioBgm', 'stop');
  host.hudPumpStop();
  for (const key of ['rop4SystemMenu', 'rop4MenuLock', 'rop4MenuPause', 'rop4Ending', 'rop4Tap', 'rop4TapDispatch']) delete host.canvas.dataset[key];
  try { host.flow.quickQuitToTitle({ via }); } catch { /* expected: the shell state is host-side */ }
  host.rop4Resident = host.rop4Boot;
  host.rop4Boot = null;
  host.rop4Cursor = null;
  host.worldGesture = false;
  host.dialoguePaging = { key: null, pageIndex: 0, pageCount: 0 };
  host.canvas.dataset.rop4State = 'menu';
  host.canvas.dataset.rop4QuitToTitle = via;
  host.notify('검은방 4 — 타이틀로 종료');
  if (!menuUp) host.showMenu();
}

/** @param {any} host @returns {any} */
function previewCheck(host) {
  const p = host.rop4Preview;
  if (p === null || !host.rop4Boot) return;
  const s = host.rop4Boot.session;
  if (s.wait !== null && s.wait !== undefined) return;
  if (host.rop4Event !== null || host.rop4QuickSave !== null) return;
  if (!s.effects.slice(p.fxMark).some(/** @param {any} e @returns {any} */ (e) => e?.type === 'soundStop' && e?.flagByte === 0xb9)) return;
  host.previewEnd('script-end @0x8948c');
}

/** @param {any} host @param {any} via @returns {any} */
function previewEnd(host, via) {
  host.rop4Preview = null;
  try { host.audioPlayer.stopAll(); } catch { /* expected: stop is best-effort */ }
  host.publishAudio('rop4AudioBgm', 'stop');
  host.hudPumpStop();
  for (const k of ['rop4SystemMenu', 'rop4MenuLock', 'rop4MenuPause', 'rop4Ending', 'rop4Tap', 'rop4TapDispatch', 'rop4EndingReplay', 'rop4Event']) delete host.canvas.dataset[k];
  host.eventClose({ repaint: false });
  host.rop4Boot = null;
  host.rop4Cursor = null;
  host.worldGesture = false;
  host.dialoguePaging = { key: null, pageIndex: 0, pageCount: 0 };
  host.canvas.dataset.rop4EndingReplayEnd = via;
  if (host.frontMount.fe) host.frontMount.fe.host.cGVar.f0f = 0;
  void host.frontMount.resume();
}

/** @param {any} host @returns {any} */
function titleReturnCheck(host) {
  const req = host.rop4Boot?.session?.pendingRequest ?? null;
  if (req?.type !== 'titleReturn' || req.due !== true) return false;
  if (host.rop4Preview !== null) {
    host.rop4Preview = null;
    delete host.canvas.dataset.rop4EndingReplay;
  }
  host.eventClose({ repaint: false });
  host.quitToTitle(`op39:${req.mapId} @0x895e8`, { menuUp: true });
  host.canvas.dataset.rop4Phase = 'menu';
  void host.frontMount.show(ROP4_FRAME.MENU);
  return true;
}

/** @param {any} host @returns {any} */
function installFrontendCursor(host) {
  host.cursorFrameLive = () => ({ x0: 0, y0: 0, w: Number(host.canvas.width), h: Number(host.canvas.height) });
  host.cursorWorld = () => ({
    camera: () => host.rop4Boot.session.game.cameraFx4,
    map: () => { const d = host.rop4Boot.roomDims(); return { imgW: d.w, imgH: d.h }; },
    canMoveMap: /** @param {any} dir @returns {any} */ (dir) => dir >= 0 && dir <= 3 && (((host.rop4Boot.session.game.edgeMap?.[dir] ?? 0) << 24) >> 24) > 0,
    checkCtx: () => host.rop4Boot.objectCheckCtx(),
    screen: { w: Number(host.canvas.width) > 0 ? Number(host.canvas.width) : 400, h: Number(host.canvas.height) > 0 ? Number(host.canvas.height) : 240 },
  });
  host.reanchorCursor = () => reanchorCursor(host);
  host.maybeReanchorCursor = () => {
    if (!host.rop4Boot || !host.rop4Cursor) return;
    if (host.cursorSceneId !== host.rop4Boot.currentSceneId) {
      host.cursorSceneId = host.rop4Boot.currentSceneId;
      host.reanchorCursor();
    }
  };
  host.cursorDrainEffects = () => {
    if (!host.rop4Boot) return;
    try {
      const fresh = host.rop4Boot.session.effects.slice(host.cursorFxSeen);
      for (const e of fresh) {
        if (e?.type === 'moveCenter' && host.rop4Cursor) resetCursorForOp4(host.rop4Cursor, 14, e.flag ? 1 : 0);
      }
    } catch { /* expected: the cursor seam never breaks a drain */ }
    host.cursorFxSeen = host.rop4Boot.session.effects.length;
  };
}

/** @param {any} host @returns {any} */
function reanchorCursor(host) {
  if (!host.rop4Boot) return;
  let dims = null;
  try { dims = host.rop4Boot.roomDims(); } catch { dims = null; }
  if (dims) {
    try {
      host.rop4Cursor = makeCursor4({ frame: host.cursorFrameLive(), bg: dims, world: host.cursorWorld() });
      host.rop4Boot.session.cursorSession4 = host.rop4Cursor;
    } catch { /* expected: live halves non-integer, keep the plain reset */ }
    return;
  }
  if (host.rop4Cursor) resetCursorForSceneLoad4(host.rop4Cursor);
}

/** @param {any} host @returns {any} */
function installFrontendDrain(host) {
  host.publishDrain = /** @param {any} drain @param {any} frame @returns {any} */ (drain, frame) => {
    publishDrainFields(host, drain);
    if (frame) {
      host.canvas.dataset.rop4Calls = String(frame.calls);
      host.canvas.dataset.rop4Painted = String(frame.painted);
      host.canvas.dataset.rop4Sprites = String(frame.spritesPainted);
    }
    host.canvas.dataset.rop4AudioTracks = String(host.rop4Boot?.audioTracks?.length ?? 0);
    if (host.rop4Boot?.audioFirstSrc) host.canvas.dataset.rop4AudioFirst = String(host.rop4Boot.audioFirstSrc);
    else delete host.canvas.dataset.rop4AudioFirst;
    host.cursorDrainEffects();
    host.maybeReanchorCursor();
    host.syncSurfaces(drain);
    host.notify(`검은방 4 — 장면 ${drain.sceneId} (대기 ${drain.wait ?? 'idle'})`);
  };
}

/** @param {any} host @param {any} drain @returns {any} */
function publishDrainFields(host, drain) {
  host.canvas.dataset.rop4Scene = String(drain.sceneId);
  host.canvas.dataset.rop4Map = String(drain.mapId);
  host.canvas.dataset.rop4Wait = drain.wait ?? 'idle';
  host.canvas.dataset.rop4Canvas = `${host.canvas.width}x${host.canvas.height}`;
  if (drain.wall) host.canvas.dataset.rop4Wall = String(drain.wall).slice(0, 300);
  else delete host.canvas.dataset.rop4Wall;
  if (drain.parked) host.canvas.dataset.rop4Parked = String(drain.parked);
  else delete host.canvas.dataset.rop4Parked;
  host.canvas.dataset.rop4Transitions = JSON.stringify(drain.transitions ?? []);
  if (drain.dialogue?.layout?.stats) host.canvas.dataset.rop4DialoguePages = String(drain.dialogue.layout.stats.pageCount);
  else delete host.canvas.dataset.rop4DialoguePages;
  if (drain.dialogue?.caption) host.canvas.dataset.rop4Caption = String(drain.dialogue.caption).slice(0, 120);
  else delete host.canvas.dataset.rop4Caption;
}

/** @param {any} host @returns {any} */
function installFrontendFunnel(host) {
  host.showFunnel = (args = {}) => showFunnel(host, args);
  host.quickSaveRefusedFor = /** @param {any} mode @returns {any} */ (mode) => {
    try { return rop4QuickSaveRefused(mode, host.rop4Boot.session.game?.menuByte4 ?? 0); } catch { return false; }
  };
}

/**
 * Continue requests: `true` (slot 0) or an integer slot. Slot 0 is a valid
 * restore, so this must never be a plain truthiness test on `restore`.
 * @param {any} restore @returns {boolean}
 */
function isFunnelRestore(restore) {
  return restore === true || Number.isInteger(restore);
}

/** @param {any} host @param {any} _ @returns {Promise<any>} */
async function showFunnel(host, { restore = false, preview = null } = {}) {
  const funnel = evalScene0Entry({ buy1: true });
  host.canvas.dataset.rop4Phase = 'funnel';
  host.canvas.dataset.rop4Funnel = String(funnel.scene);
  try {
    if (!(await bootFunnelScene(host))) return;
    await applyFunnelState(host, restore, preview);
    if (!host.gate.isCurrent(host.token)) return;
    let drain = await drainFunnel(host, restore, preview);
    if (!host.gate.isCurrent(host.token)) return;
    if (isFunnelRestore(restore)) {
      drain = await restoreFunnel(host, Number.isInteger(restore) ? restore : 0, drain);
      if (drain === null || !host.gate.isCurrent(host.token)) return;
    }
    drain = await settleOpening(host, drain);
    if (drain === null || !host.gate.isCurrent(host.token)) return;
    const frame = await paintFunnel(host, drain);
    if (frame === false) return;
    mountFunnelCursor(host);
    mountFunnelShell(host, drain, frame);
  } catch (error) {
    if (!host.gate.isCurrent(host.token)) return;
    host.canvas.dataset.rop4SceneError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 300);
    host.notify('검은방 4 — 장면 부트 실패.');
    host.paint(`신규 게임 → 장면 ${funnel.scene} (${funnel.chunk}) — 부트 실패`, []);
  }
}

/** @param {any} host @returns {Promise<any>} */
async function bootFunnelScene(host) {
  host.rop4Boot = await createRoP4Boot({
    fetchJson: host.fetchJson, canvas: host.canvas, base: host.siteBase(), setStatus: /** @param {any} m @returns {any} */ (m) => host.notify(m),
    vibrate: host.vibrate, patchPolicy: host.patchPolicy, renderer: host.renderer,
  });
  if (!host.gate.isCurrent(host.token)) return false;
  host.shell._rop4Boot = host.rop4Boot;
  host.hudPumpStart();
  host.rop4Boot.session.hostQuickSave4 = true;
  host.rop4Boot.session.hostEpisodeBuy4 = true;
  return true;
}

/** @param {any} host @param {any} restore @param {any} preview @returns {Promise<any>} */
async function applyFunnelState(host, restore, preview) {
  if (preview !== null) {
    try {
      host.rop4Boot.session.installRoP4Common(host.collectServices.commonRecord());
      host.rop4Boot.applyStoredCostume(host.storageOf());
      host.rop4Boot.applyStoredCash(host.storageOf());
    } catch { /* expected: a device without storage keeps the in-memory defaults */ }
    host.rop4Preview = { scene: preview, fxMark: host.rop4Boot.session.effects.length };
    host.canvas.dataset.rop4EndingReplay = String(preview);
  } else if (!isFunnelRestore(restore)) {
    if (host.noSlotExists) host.rop4Boot.session.initRoP4Common();
    host.rop4Boot.session.initNewGame4(host.rop4MiniRand);
    host.rop4Boot.applyStoredKGame(host.storageOf(), host.playSlot);
    host.rop4Boot.applyStoredCostume(host.storageOf());
    host.rop4Boot.applyStoredCash(host.storageOf());
    host.rop4Boot.insertBonusItemInInventory(host.storageOf());
  }
  host.audioCursor = host.rop4Boot.session.effects.length;
}

/** @param {any} host @param {any} restore @param {any} preview @returns {Promise<any>} */
async function drainFunnel(host, restore, preview) {
  let drain;
  if (preview !== null) {
    drain = host.rop4Boot.drainScene(preview, host.rop4LiveDrain);
  } else if (isFunnelRestore(restore)) {
    // Continue pre-import settle (P4-A13): dispatch Continue separately from
    // New Game. The session is still clean — no scene has been entered — so
    // this settle dispatches no opening script; it only yields the idle
    // scaffold drain that restoreFunnel replaces with the imported slot.
    // Never drainOpening here: entering the first scene would run the
    // new-game funnel script (with its quicksave park) before the import,
    // and the VM import guard would then refuse the restore as busy.
    drain = host.rop4Boot.runToIdle({});
  } else {
    drain = await host.rop4Boot.drainOpening(host.rop4LiveDrain);
  }
  if (!host.gate.isCurrent(host.token)) return null;
  host.rop4Boot.syncSceneFromVm();
  return drain;
}

/** @param {any} host @param {any} slot @param {any} drain @returns {Promise<any>} */
async function restoreFunnel(host, slot, drain) {
  const restored = restoreRop4Slot(host, slot);
  const snap = host.rop4Boot.session.snapshot();
  return {
    ...drain,
    sceneId: host.rop4Boot.currentSceneId,
    mapId: host.rop4Boot.session.mapId,
    wait: snap.wait ?? null,
    wall: restored.redrain.wall ?? (snap.error ? String(snap.error?.message ?? snap.error).slice(0, 300) : null),
    parked: restored.redrain.parked ?? null,
    dialogue: restored.redrain.dialogue ?? null,
    select: restored.redrain.select ?? null,
    transitions: host.rop4Boot.session.effects
      .filter(/** @param {any} e @returns {any} */ (e) => e?.type === 'transition')
      .map(/** @param {any} e @returns {any} */ (e) => ({ targetMapId: e.targetMapId, via: e.via })),
  };
}

/** @param {any} host @param {any} drain @returns {Promise<any>} */
async function settleOpening(host, drain) {
  const openingTimed = () => {
    const w = host.rop4Boot.session.wait;
    return isTimedWait4(w) || ((w === null || w === undefined) && (host.rop4Boot.session.funcQueue?.length ?? 0) > 0);
  };
  host.installSurfacePointers();
  if (!openingTimed()) return drain;
  host.drainAudio();
  let last = host.effectiveClockMs();
  for (let guard = 0; guard < 60000 && openingTimed(); guard += 1) {
    await new Promise((r) => { setTimeout(r, 12); });
    if (!host.gate.isCurrent(host.token)) return null;
    const now = host.effectiveClockMs();
    const period = host.pumpPeriodNow();
    const due = Math.min(4, Math.floor((now - last) / period));
    if (due < 1) continue;
    last += due * period;
    for (let i = 0; i < due && openingTimed(); i += 1) {
      host.rop4Boot.session.tick(now);
      host.drainAudio();
    }
    host.rop4Boot.syncSceneFromVm();
    try { await host.paintFrame({ caption: null }); } catch { /* expected: the opening paint never blocks the intro */ }
  }
  const redrain = host.rop4Boot.runToIdle(host.rop4LiveDrain);
  host.rop4Boot.syncSceneFromVm();
  return {
    ...drain,
    idle: redrain.idle,
    sceneId: host.rop4Boot.currentSceneId,
    mapId: host.rop4Boot.session.mapId,
    wait: host.rop4Boot.session.snapshot().wait ?? null,
    wall: redrain.wall ?? drain.wall ?? null,
    parked: redrain.parked ?? null,
    dialogue: redrain.dialogue ?? null,
    select: redrain.select ?? null,
    transitions: host.rop4Boot.session.effects
      .filter(/** @param {any} e @returns {any} */ (e) => e?.type === 'transition')
      .map(/** @param {any} e @returns {any} */ (e) => ({ targetMapId: e.targetMapId, via: e.via })),
  };
}

/** @param {any} host @param {any} drain @returns {Promise<any>} */
async function paintFunnel(host, drain) {
  let frame = null;
  let sceneError = null;
  try {
    frame = await host.paintFrame({ caption: drain.dialogue?.caption ?? null });
  } catch (error) {
    sceneError = String((/** @type {any} */ (error))?.message ?? error);
  }
  if (!host.gate.isCurrent(host.token)) return false;
  if (sceneError) {
    host.canvas.dataset.rop4SceneError = sceneError.slice(0, 300);
    host.notify('검은방 4 — 장면 화상을 그릴 수 없습니다.');
    host.paint(`신규 게임 → 장면 ${drain.sceneId} — 화상 미탑재 (${sceneError.slice(0, 80)})`, []);
    return false;
  }
  delete host.canvas.dataset.rop4SceneError;
  host.canvas.dataset.rop4Phase = 'game';
  host.publishDrain(drain, frame);
  host.drainAudio();
  return frame;
}

/** @param {any} host @returns {any} */
function mountFunnelCursor(host) {
  try {
    host.rop4Cursor = makeCursor4({ frame: host.cursorFrameLive(), bg: host.rop4Boot.roomDims(), world: host.cursorWorld() });
    host.rop4Boot.session.cursorSession4 = host.rop4Cursor;
    host.cursorSceneId = host.rop4Boot.currentSceneId;
    host.cursorFxSeen = host.rop4Boot.session.effects.length;
    host.worldGesture = false;
  } catch (error) {
    host.rop4Cursor = null;
    host.canvas.dataset.rop4CursorError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 300);
  }
}

/** @param {any} host @param {any} drain @param {any} frame @returns {any} */
function mountFunnelShell(host, drain, frame) {
  const origin = host.enterMode === 'load' ? '이어하기' : '신규 게임';
  host.paint(`${origin} → 장면 ${drain.sceneId} (방 ${drain.mapId}, ${frame.calls} calls)`, [
    { label: '저장', onClick: () => onSaveControl(host) },
  ]);
  void host.quickSaveFrames();
}

/** @param {any} host @returns {any} */
function onSaveControl(host) {
  if (!host.gate.isCurrent(host.token) || !host.rop4Boot) return;
  if (host.rop4QuickSave !== null) return;
  const refusal = host.shellSaveRefusal();
  const started = refusal === null && host.doSaveSlot(host.playSlot, {
    mode: 0,
    onPerformed: /** @param {any} ok @returns {any} */ (ok) => host.notify(ok ? '검은방 4 — 저장했습니다.' : '검은방 4 — 저장할 수 없습니다.'),
  });
  if (!started) {
    host.publishSave('rop4SaveError', refusal ?? 'shell save refused: no pack-4 save storage');
    host.notify('검은방 4 — 저장할 수 없습니다.');
  } else if (host.quickSaveRefusedFor(0)) {
    host.notify('검은방 4 — 저장할 수 없습니다.');
  }
}

/** @param {any} host @returns {any} */
function installFrontendCostume(host) {
  let busy = false;
  host.costumeQuickSave = async () => {
    if (busy || !host.gate.isCurrent(host.token)) return;
    busy = true;
    host.frontMount.suspend();
    const perform = () => {
      try {
        const ok = host.saveCostumeRecords(host.residentBoot());
        host.canvas.dataset.rop4CostumeSaved = ok ? '1' : '0';
        return ok;
      } catch { host.canvas.dataset.rop4CostumeSaved = '0'; return false; }
    };
    try {
      if (host.rop4Boot) {
        host.canvas.dataset.rop4Phase = 'game';
        const onQuit = async () => {
          busy = false;
          if (host.gate.isCurrent(host.token)) await host.frontMount.resume();
        };
        await host.quickSaveBegin({ mode: 4, perform, onQuit });
        if (!host.rop4QuickSave || host.rop4QuickSave.onQuit !== onQuit) {
          busy = false;
          if (host.gate.isCurrent(host.token) && !host.rop4QuickSave) await host.frontMount.resume();
        }
        return;
      }
      await runStandaloneCostumeSave(host, perform, () => { busy = false; });
    } catch (err) {
      busy = false;
      if (host.gate.isCurrent(host.token)) void host.frontMount.resume();
      throw err;
    }
  };
}

/** @param {any} host @param {any} perform @param {any} doneBusy @returns {Promise<any>} */
async function runStandaloneCostumeSave(host, perform, doneBusy) {
  const frames = await host.quickSaveFrames();
  if (!host.gate.isCurrent(host.token)) { doneBusy(); return; }
  let optAnim = true;
  try { optAnim = host.optionsRead()[10] === 1; } catch { /* expected: default option byte 1 */ }
  const machine = createRoP4QuickSave(/** @type {any} */ ({ mode: 4, optAnim, maxFrames: frames, perform }));
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    doneBusy();
    clearInterval(timer);
    host.canvas.removeEventListener('pointerup', onUp);
    host.doc.removeEventListener('keyup', onKey);
    delete host.canvas.dataset.rop4QuickSave;
    if (host.gate.isCurrent(host.token)) void host.frontMount.resume();
  };
  const onUp = () => { if (machine.touchRelease().quit) finish(); };
  const onKey = /** @param {any} e @returns {any} */ (e) => { if (['Enter', ' ', 'Escape', 'Backspace'].includes(e.key) && machine.keyRelease().quit) finish(); };
  host.canvas.dataset.rop4QuickSave = '4:open';
  host.canvas.addEventListener('pointerup', onUp);
  host.doc.addEventListener('keyup', onKey);
  const timer = setInterval(() => {
    if (!host.gate.isCurrent(host.token)) { finish(); return; }
    if (host.rop4AppHidden) return;
    const m = machine.step();
    host.canvas.dataset.rop4QuickSave = `4:state${m.state}:mot${m.mot}:f${m.anim}:t${m.counter}:msg${m.msgId}`;
    if (m.quit) finish();
  }, host.pumpPeriodNow());
}
