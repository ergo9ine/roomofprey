// @ts-check
/**
 * Pack-2 host menus.
 *
 * The native raster notebook (`GameMenu_*` / `ItemMenu_*` / `KeywordMenu_*` /
 * `MiniMap_*` / `OptMenu_*` / `SysMenu_*`) host lane: menu art banks, keyword
 * illustration images, profile/minimap extras, the scheduled menu frame, the
 * menu intent executor and the open/short-menu/share-select owners — plus the
 * capture-phase menu key listener. Extracted from `src/packs/rop2/index.js`
 * lines 5665-6816 and 7304-7665; every ARM `@ 0x...` provenance comment,
 * `canvas.dataset.rop2*` key and shared-state field is preserved.
 */

import { createBitmapFont } from '../../../platform/classic/font.js';
import { getSwitchChar, getSwitchKeyword, initUseData } from '../../../platform/classic/state.js';
import { getRoP2FrameSliceMs, installRoP2DefaultFrameRate } from '../domain/cadence.js';
import { markKeywordReadOpen, markProfileReadOpen } from '../application/collection.js';
import { ifChangeThenSave, createRoP2Options, synchOptions } from '../domain/options.js';
import { getSwitchProfile } from '../domain/state.js';
import { applyRoP2Patch, getActiveRoP2PatchPolicy } from '../domain/patches/policy.js';
import { mixCandidates, disassemblyOutputs, keywordSwitchEnabled } from '../domain/data/catalogs.js';
import { describeRoP2AcquisitionDraw, paintRoP2Acquisition } from '../presentation/render/acquisition.js';
import {
  ROP2_DRAW_BACK,
  ROP2_MENU_BANKS,
  ROP2_MENU_BOTTOM,
  describeRoP2MenuDraw,
  paintRoP2Menu,
  roP2MenuBandAudit,
  roP2MenuText,
  rop2DrawBackOpen,
  validateRoP2MenuAssets,
} from '../presentation/render/menu.js';
import { ROP2_HUD_DESCRIPTOR } from '../../../platform/classic/native-hud.js';
import { ROP2_SAVE_POPUP } from '../presentation/render/secondary.js';
import { parseSpriteRecord } from '../presentation/render/sprite.js';
import { drawRoP2Page, layoutRoP2Text } from '../presentation/render/text.js';
import { readRop2WallMs, releaseRop2MenuSndCue } from './state.js';
import { rop2TakeTouchPoint } from '../presentation/ui/key-latch.js';
import { rop2BrowserKeyIntent } from '../presentation/ui/keys.js';
import { createRoP2NativeMenu, KW_ACCESS_NEW_RUN, resolveRoP2MenuAction, roP2ProfilePortraitAction } from '../presentation/ui/menu.js';

const ROP2_MENU_FALLBACK_POLICY = Object.freeze({ isEnabled: () => false, patchFired: () => {} });
const ROP2_MENU_BAG_FULL = 12;

/**
 * @param {any} c
 * @returns {any}
 */
function readRop2Hud(c) {
  return c.rop2Hud ?? c.GAME_PACK?.hud ?? ROP2_HUD_DESCRIPTOR;
}

/**
 * @param {any} c
 * @returns {any}
 */
function readRop2MenuPolicy(c) {
  return c.patchPolicy ?? ROP2_MENU_FALLBACK_POLICY;
}

/**
 * [p2-F1] p2c-notify-toasts: read-only band/cursor mirror.
 * @param {any} c
 * @param {any} room
 * @returns {void}
 */
function publishRop2BandAudit(c, room) {
  c.canvas.dataset.rop2Band = JSON.stringify(room?.hudBand ?? null);
  c.canvas.dataset.rop2Cursor = JSON.stringify(room?.cursor ?? null);
}

/**
 * _iKeywordAccessStatus @ 0xa2c90 — written by op17 (EventMgr_onFunctions
 * at 0x3ed48 -> KeywordMenu_changeListStaus @ 0x58cec). An unseeded bank reads
 * as the new-run bytes {0,0,0,2} (GameData_initSwitch @ 0x4094c).
 * @param {any} c
 * @returns {number[]}
 */
function rop2KeywordAccessBytes(c) {
  const bank = c.rop2.session?.game?.keywordAccessStatus;
  return Array.isArray(bank) && bank.length === 4 ? bank.map((v) => v & 0xff) : [...KW_ACCESS_NEW_RUN];
}

/**
 * @param {any} c
 * @param {number} id
 * @returns {any}
 */
function rop2KeywordSwitchOf(c, id) {
  try { return getSwitchKeyword(c.rop2.session.game, id); } catch { return undefined; }
}

/**
 * OptMenu_saveFile @ 0x46690 / NetMenu state-6 gate signed _iDidAgreeSmsCnt.
 * @param {any} c
 * @returns {number}
 */
function rop2GetSmsCount(c) {
  try {
    const profile = c.rop2.session?.profile;
    if (profile && typeof profile.didAgreeSmsCnt === 'number') return (profile.didAgreeSmsCnt | 0) & 0xff;
  } catch { /* expected: fallback */ }
  try {
    const p = c.state.session.host?.saves?.loadProfile();
    return ((p?.smsAgreeCount ?? p?.didAgreeSmsCnt ?? 0) | 0) & 0xff;
  } catch {
    return 0;
  }
}

/**
 * @param {any} c
 * @param {any} saves
 * @param {any} exported
 * @param {number} count
 * @returns {void}
 */
function saveExportedRop2SmsProfile(c, saves, exported, count) {
  if (typeof saves?.saveProfile !== 'function') return;
  const ok = saves.saveProfile(exported);
  // S08-R7-01 / ROP2-B19: keep the acknowledged count retryable with
  // the options instead of dropping it on a refused write.
  if (ok === false) {
    if (applyRoP2Patch(readRop2MenuPolicy(c), 'ROP2-B19', 'OptMenu_saveFile:sms-option-save-failure')) {
      if (c.rop2) c.rop2.pendingProfileSave = { options: Array.isArray(exported.options) ? [...exported.options] : [], endings: Array.isArray(exported.endings) ? [...exported.endings] : [], smsAgreeCount: count, didAgreeSmsCnt: count };
      if (c.canvas?.dataset) { delete c.canvas.dataset.rop2ProfileStored; c.canvas.dataset.rop2OptionSaveFailed = '1'; }
      c.rop2Status?.('검은방 2 — 옵션 저장 실패 (저장 불가 상태).');
    }
    return;
  }
  if (c.rop2) c.rop2.pendingProfileSave = null;
  if (c.canvas?.dataset) delete c.canvas.dataset.rop2OptionSaveFailed;
  if (c.canvas?.dataset && Array.isArray(exported.endings)) c.canvas.dataset.rop2ProfileStored = exported.endings.join(',');
}

/**
 * @param {any} c
 * @param {any} saves
 * @param {number} count
 * @returns {void}
 */
function saveRop2SmsCountViaLoad(c, saves, count) {
  const p = saves?.loadProfile?.() ?? {};
  p.smsAgreeCount = count;
  p.didAgreeSmsCnt = count;
  if (typeof saves?.saveProfile === 'function' && saves.saveProfile(p) !== false && !c.rop2?.pendingProfileSave && c.canvas?.dataset) {
    delete c.canvas.dataset.rop2OptionSaveFailed;
  }
}

/**
 * @param {any} c
 * @param {number} nextSmsCount
 * @returns {void}
 */
function rop2SetSmsCount(c, nextSmsCount) {
  const count = (nextSmsCount | 0) & 0xff;
  if (c.rop2?.session?.profile) c.rop2.session.profile.didAgreeSmsCnt = count;
  else c.rop2?.session?.setRoP2SmsAgreeCount?.(count);
  const saves = c.state.session?.host?.saves;
  try {
    const exported = c.rop2?.session?.exportProfile?.();
    if (exported) {
      exported.smsAgreeCount = count;
      exported.didAgreeSmsCnt = count;
      saveExportedRop2SmsProfile(c, saves, exported, count);
      return;
    }
  } catch { /* expected: fallback */ }
  try { saveRop2SmsCountViaLoad(c, saves, count); } catch { /* expected: best effort */ }
}

/**
 * S21-21 / S22-V02: only the panel PAINT is held while the browser art fetch
 * is in flight; the element's keys/taps/ticks always arrive.
 * @param {any} c
 * @returns {boolean}
 */
function rop2QuickMenuArtBlocked(c) {
  return Boolean(c.state.qm.active?.open) && !c.state.art.menuArt;
}

/**
 * S18-04/S18-10: a GameMenu opened by EventMgr over a live choice inherits
 * the RUNNING playtime clock (GameMenu_OnMsgOpen @ 0x49ff4 never pauses it).
 * @param {any} c
 * @returns {boolean}
 */
function rop2MenuInheritsPlaytime(c) {
  const menu = c.state.menu.active;
  if (menu.isOpen()) {
    try { return menu.snapshot().selectPopup === true; } catch { return false; }
  }
  return c.rop2.menuLoading?.origin === 'select';
}

/**
 * One frame of an inherited playtime clock under a choice-origin menu.
 * @param {any} c
 * @param {number} deltaMs
 * @returns {boolean}
 */
function rop2AccrueInheritedMenuPlaytime(c, deltaMs) {
  if (!rop2MenuInheritsPlaytime(c)) return false;
  const rop2 = c.rop2;
  const dt = Number.isFinite(deltaMs) && deltaMs !== 0 ? deltaMs : getRoP2FrameSliceMs();
  try {
    // ORIGINAL-BUG P2-S10-R3-04: STimer resumed by the entered choice render
    // (@ 0x3dc54) keeps running across choice-notebook dwell.
    if (rop2.session?.wait === 'select' && rop2.session?.select && rop2.session.select.timerPaused !== true) {
      rop2.session.advanceSelectClock(dt, { commit: false, consumePrecharge: true });
    }
    c.rop2VmFn('accruePlayTime').call(rop2.session, dt);
    rop2.gameplayResumeAt = 0;
    rop2.resumeShowArmed = false;
    const playRem = rop2.session?._playtimeMidFrameOffsetMs > 0 ? rop2.session._playtimeMidFrameOffsetMs : 0;
    rop2.lastClockSampleAt = rop2.frameSampleAt > 0 ? rop2.frameSampleAt + playRem : readRop2WallMs(c);
    return true;
  } catch { return false; }
}

/**
 * @param {any} c
 * @returns {Promise<void>}
 */
async function drainRop2MenuTapQueue(c) {
  if (c.state.menu.tapDraining) return;
  c.state.menu.tapDraining = true;
  try {
    while (c.state.menu.tapQueue.length) {
      const task = c.state.menu.tapQueue.shift();
      try { await task(); } catch (/** @type {any} */ error) {
        c.canvas.dataset.rop2SoftkeyError = String(error?.message ?? error);
      }
    }
  } finally {
    c.state.menu.tapDraining = false;
    // The whole key interval has been consumed: the next scheduled frame IS a
    // native Render boundary again (see renderRoP2MenuFrame's pen).
    if (c.state.menu.active) c.state.menu.active.keyBatchOpen = false;
  }
}

/**
 * @param {any} c
 * @returns {Promise<any>}
 */
async function ensureRop2MenuArt(c) {
  if (c.state.art.menuArt) return c.state.art.menuArt;
  if (!c.state.art.menuArtPromise) {
    c.state.art.menuArtPromise = loadRop2MenuArt(c).finally(() => { c.state.art.menuArtPromise = null; });
  }
  return c.state.art.menuArtPromise;
}

/**
 * S22-V01/V02: GameFrame_loadRes @ 0x44cc8 calls GameMenu_LoadRes @ 0x4a17c at
 * 0x44cfc, BEFORE Map_loadMap @ 0x44d14 — start the fetch at run start.
 * @param {any} c
 * @returns {void}
 */
function preloadRop2MenuArt(c) {
  if (c.state.art.menuArt) return;
  void ensureRop2MenuArt(c).catch((error) => {
    c.canvas.dataset.rop2MenuArtError = String(error?.message ?? error);
  });
}

/**
 * @param {any} c
 * @param {string} key
 * @param {string} name
 * @param {number} [stop]
 * @returns {Promise<{ key: string, list: any[] }>}
 */
async function loadRop2MenuBank(c, key, name, stop) {
  const manifest = c.rop2.pack2.manifest;
  const record = manifest.recordByName.get(name);
  if (!record) throw new Error(`rop2 menu: missing manifest record ${name}`);
  const ids = stop === undefined ? record.imageIds : record.imageIds.slice(0, stop);
  const list = await Promise.all(ids.map(/** @param {any} id */ (id) => {
    const image = manifest.imageById.get(id);
    return image ? c.renderer.loadImage(image.src, image.format) : null;
  }));
  return { key, list };
}

/**
 * @param {any} c
 * @returns {Promise<any>}
 */
async function loadRop2MenuArt(c) {
  const banks = /** @type {any} */ ({});
  const assign = /** @param {any} key @param {any} name @param {any} [stop] */ async (key, name, stop) => {
    const { list } = await loadRop2MenuBank(c, key, name, stop);
    banks[key] = list;
    return list;
  };
  await assign('GMEM', ROP2_MENU_BANKS.gmenu);
  await assign('CMENU', ROP2_MENU_BANKS.cmenu);
  await assign('I', ROP2_MENU_BANKS.item);
  await assign('GUI', 'i/IMG_GUI'); // EventMgr_drawDnArrow children 13/14 (@ 0x39ec4)
  const gmTitleImages = await assign('GM_T_IMAGES', ROP2_MENU_BANKS.gmTitle);
  const sprites = /** @type {any} */ ({});
  const spriteImages = { GM_T: gmTitleImages };
  await loadRop2MenuSpriteExtras(c, sprites, spriteImages);
  if (!sprites.GM_T) throw new Error('rop2 menu: s/SPR_GM_T payload unavailable');
  await loadRop2MenuPortraits(c, sprites, spriteImages);
  await loadRop2MenuMapSprites(c, sprites, spriteImages);
  const font = await loadRop2MenuFont(c);
  const art = { banks, sprites, spriteImages, font };
  c.state.art.menuArt = art;
  return art;
}

/**
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
function parseRop2MenuRawSprite(c, name) {
  const rawSprites = c.rop2.pack2.sprites?.raw?.sprites ?? [];
  const entry = rawSprites.find(/** @param {any} item */ (item) => item?.name === name);
  if (!entry?.payloadHex) return null;
  return parseRop2MenuSpritePayload(c, entry);
}

/**
 * @param {any} c
 * @param {any} entry
 * @returns {any}
 */
function parseRop2MenuSpritePayload(c, entry) {
  const bytes = Uint8Array.from(entry.payloadHex.match(/../g) ?? [], (h) => Number.parseInt(h, 16));
  return parseSpriteRecord(bytes, entry.name, { policy: readRop2MenuPolicy(c) });
}

/**
 * @param {any} c
 * @param {any} sprites
 * @param {any} spriteImages
 * @returns {Promise<void>}
 */
async function loadRop2MenuSpriteExtras(c, sprites, spriteImages) {
  const rawSprites = c.rop2.pack2.sprites?.raw?.sprites ?? [];
  for (const entry of rawSprites) {
    if (!entry?.payloadHex) continue;
    if (entry.name === 's/SPR_GM_T') sprites.GM_T = parseRop2MenuSpritePayload(c, entry);
    if (entry.name === 's/SPR_M_SUB') {
      sprites.M_SUB = parseRop2MenuSpritePayload(c, entry);
      const msub = c.rop2.pack2.manifest.recordByName.get('i/IMG_M_SUB');
      spriteImages.M_SUB = await loadRop2MenuImageList(c, msub?.imageIds ?? []);
    }
    if (entry.name === 's/SPR_CONN') {
      // S18-17: NetMenu state-24 connecting strip (SPR_CONN action 0, cell 0..3).
      sprites.CONN = parseRop2MenuSpritePayload(c, entry);
      const rec = c.rop2.pack2.manifest.recordByName.get('i/IMG_CONN');
      spriteImages.CONN = await loadRop2MenuImageList(c, rec?.imageIds ?? []);
    }
  }
}

/**
 * @param {any} c
 * @param {number[]} ids
 * @returns {Promise<any[]>}
 */
async function loadRop2MenuImageList(c, ids) {
  return Promise.all(ids.map((id) => {
    const image = c.rop2.pack2.manifest.imageById.get(id);
    return image ? c.renderer.loadImage(image.src, image.format) : null;
  }));
}

/**
 * CharInfoMenu_Init 0x2f4b4/0x2f4c8 loads the SELECTED char's portrait pair
 * s/SPR_CH_%02d + i/IMG_CH_%02d; every catalog char's pair is preloaded.
 * @param {any} c
 * @param {any} sprites
 * @param {any} spriteImages
 * @returns {Promise<void>}
 */
async function loadRop2MenuPortraits(c, sprites, spriteImages) {
  const portraitIds = (c.rop2.content?.chars ?? []).map(/** @param {any} ch */ (ch) => ch?.id).filter(/** @param {any} id */ (id) => Number.isInteger(id));
  for (const charId of portraitIds) {
    const key = `CH_${String(charId).padStart(2, '0')}`;
    const { list } = await loadRop2MenuBank(c, key, `i/IMG_${key}`);
    spriteImages[key] = list;
    const rec = parseRop2MenuRawSprite(c, `s/SPR_${key}`);
    if (!rec) throw new Error(`rop2 menu: s/SPR_${key} payload unavailable`);
    sprites[key] = rec;
  }
}

/**
 * MiniMap_LoadRes @ 0x46f4c: s/SPR_MAP_%d + i/IMG_MAP_%d per floor.
 * @param {any} c
 * @param {any} sprites
 * @param {any} spriteImages
 * @returns {Promise<void>}
 */
async function loadRop2MenuMapSprites(c, sprites, spriteImages) {
  for (let floor = 0; floor < 5; floor += 1) {
    const key = `MAP_${floor}`;
    const rec = parseRop2MenuRawSprite(c, `s/SPR_${key}`);
    if (!rec) continue;
    const { list } = await loadRop2MenuBank(c, key, `i/IMG_${key}`);
    spriteImages[key] = list;
    sprites[key] = rec;
  }
}

/**
 * @param {any} c
 * @returns {Promise<any>}
 */
async function loadRop2MenuFont(c) {
  const glyphsJson = await c.fetchJson('font-glyphs.json').catch(() => null);
  if (glyphsJson && Array.isArray(glyphsJson.koreanBytes) && glyphsJson.koreanBytes.length === 2350 * 22) {
    return { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page };
  }
  return null;
}

/**
 * KeywordDscMenu_loadKeywordImg @ 0x593b8: GM_LoadImage("ic/IMG_CU_%02d").
 * @param {any} c
 * @param {number} idx
 * @returns {Promise<void>}
 */
async function ensureRop2KeywordImage(c, idx) {
  const art = c.state.art.menuArt ?? await ensureRop2MenuArt(c);
  art.kwImages ??= [];
  if (art.kwImages[idx]) return;
  const m = c.rop2.pack2.manifest;
  const rec = m.recordByName.get(`ic/IMG_CU_${String(idx).padStart(2, '0')}`);
  const image = rec ? m.imageById.get((rec.imageIds ?? [])[0]) : null;
  if (image) art.kwImages[idx] = await c.renderer.loadImage(image.src, image.format);
}

/**
 * @param {any} c
 * @param {number} id
 * @returns {number}
 */
function rop2ProfileSwitchOf(c, id) {
  try { return getSwitchProfile(c.rop2.session.game, id) | 0; } catch { return 0; }
}

/**
 * The map page's globals: Map_eventSceneInfo @ 0x5de9c/@ 0x5def0 store the
 * scene header's room byte (_iMapTitleIdx) and byte 7 (_iMiniMapIdx).
 * @param {any} c
 * @param {any} art
 * @returns {any}
 */
function rop2MiniMapExtras(c, art) {
  const sceneId = c.rop2.session?.mapId;
  const roomId = c.rop2.session?.rop2RoomId;
  const header = c.rop2.pack2?.scenario?.byScene?.get(sceneId)?.header ?? null;
  const base = {
    ...(Number.isInteger(sceneId) ? { sceneId } : {}),
    ...(Number.isInteger(roomId) ? { roomId } : (Number.isInteger(header?.scene) ? { roomId: header.scene } : {})),
    policy: readRop2MenuPolicy(c),
  };
  if (!header) return base;
  return {
    ...base,
    miniMapIdx: header.b7,
    titleMapIdx: header.scene,
    mapSprite: Boolean(art?.sprites?.MAP_0),
  };
}

/**
 * @param {any} s
 * @returns {boolean}
 */
function rop2PickupSessionNotReady(s) {
  if (!s || s.wait !== null || s.error) return true;
  if ((s.funcQueue?.length ?? 0) > 0 || (s.queue?.length ?? 0) > 0) return true;
  if (!(s.game?.pendingBagPickups?.length > 0)) return true;
  return (s.game.itemSlots?.length ?? 0) >= ROP2_MENU_BAG_FULL;
}

/**
 * @param {any} c
 * @returns {void}
 */
function deliverRop2PickupOnMenuClose(c) {
  if (!c.state?.session?.gameStarted || c.state.session.host?.pendingLoadWhat5 || c.state.session.host?.pendingLoadWhat3 || c.state.menu?.optLeaf) return;
  const s = c.rop2?.session;
  if (rop2PickupSessionNotReady(s)) return;
  if (s.deliverPendingPickup?.() && s.wait !== null) c.rop2PublishWaitState(s.snapshot());
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {void}
 */
function publishRop2NotebookMirror(c, snap) {
  if (!c.INSPECT) return;
  if (!snap.open) {
    c.canvas.dataset.rop2Notebook = 'closed';
    return;
  }
  const model = c.rop2.notebookModel();
  if (!model) return;
  c.canvas.dataset.rop2Notebook = 'open';
  // leaf tabs [item,char,keyword,map,opt,sys] (GameMenu_select @ 0x47438)
  c.canvas.dataset.rop2NotebookTab = snap.tab === 2 ? 'keywords' : (snap.tab === 1 ? 'chars' : 'items');
  c.canvas.dataset.rop2NotebookItems = String(model.itemCount);
  c.canvas.dataset.rop2NotebookKeywords = String(model.keywordCount);
  c.canvas.dataset.rop2NotebookChars = String(model.charCount);
  c.canvas.dataset.rop2NotebookRoom = model.roomTitle ?? '';
}

/**
 * @param {any} c
 * @returns {void}
 */
function syncRop2MenuChrome(c) {
  const menu = c.state.menu.active;
  const snap = menu.snapshot();
  if (!snap.open && c.rop2?.menuLoading) {
    c.rop2.menuLoading = null;
    c.rop2FlushDeferredInputs?.();
  }
  if (c.state.menu.openLast && !snap.open) {
    c.state.world.firstDrawPending = true;
    c.state.menu.closedRepaintPending = true;
    deliverRop2PickupOnMenuClose(c);
    // Read-only live bank refresh: the normal menu-close path does not run
    // the idle-wait publish (review p2browser-...-menu-review).
    try { c.canvas.dataset.rop2LiveBank = JSON.stringify(c.rop2.bankView()); } catch { /* expected: observation only */ }
  }
  c.state.menu.openLast = snap.open;
  c.canvas.dataset.rop2Menu = snap.open ? 'open' : 'closed';
  c.canvas.dataset.rop2MenuTab = String(snap.tab);
  c.canvas.dataset.rop2MenuSel = String(snap.sel);
  c.canvas.dataset.rop2MenuPopup = snap.popupOpen ? 'open' : 'closed';
  publishRop2NotebookMirror(c, snap);
}

/**
 * Live _iOptionSel bytes for the in-game opt-leaf paint.
 * @param {any} c
 * @returns {number[] | undefined}
 */
function rop2MenuOptValues(c) {
  if (c.state.menu.optLeaf) return [...c.state.menu.optLeaf.state.values];
  try {
    const v = c.rop2.session.getRoP2Options();
    if (Array.isArray(v)) return v;
  } catch { /* expected: fall through to undefined (painter defaults) */ }
  return undefined;
}

/**
 * SysMenu_Render @ 0x49c04 calls SysMenu_ProcessSave @ 0x46514 once per
 * scheduled frame (3 -> 2 저장중, then 2 -> 1 write + 저장완료).
 * @param {any} c
 * @returns {void}
 */
function rop2MenuScheduledStep(c) {
  const menu = c.state.menu.active;
  if (!menu.isOpen()) return;
  try {
    const msnap = menu.snapshot();
    if (msnap.saveStep === 3) {
      menu.advanceSave(); // pending(3) -> saving(2): popup stands, nothing written
      return;
    }
    if (msnap.saveStep !== 2) return;
    if (c.state.menu.saveRunner) {
      const runner = c.state.menu.saveRunner;
      c.state.menu.saveRunner = null;
      runner();
      return;
    }
    c.rop2MenuSaveCommitFrame();
  } catch { /* expected: save step advance best effort */ }
}

/**
 * @param {any} c
 * @returns {void}
 */
function rop2SyncMenuOptLeaf(c) {
  try {
    const msnap = c.state.menu.active.snapshot();
    // The opt LEAF owns options only when INSTALLED (SelectTouchMenuList
    // @ 0x61bfc two-step, sweep-menu-leaves S9.2).
    const onOptLeaf = msnap.open && !msnap.overview && (msnap.installed ?? msnap.tab) === 4;
    if (onOptLeaf && !c.state.menu.optLeaf) enterRop2MenuOptLeaf(c);
    else if (!onOptLeaf && c.state.menu.optLeaf) exitRop2MenuOptLeaf(c, msnap);
  } catch { /* expected: menu state unreadable: no opt sync this frame */ }
}

/**
 * OptMenu_OnMsgOpen @ 0x46dc0: latch _iRealBg + free — the leaf is SILENT
 * while it owns the frame (sweep-audio D-D1).
 * @param {any} c
 * @returns {void}
 */
function enterRop2MenuOptLeaf(c) {
  let values = null;
  try { values = c.rop2.session.getRoP2Options(); } catch { values = null; }
  c.state.menu.optLeaf = { state: synchOptions(createRoP2Options(/** @type {any} */ (Array.isArray(values) ? values : null))) };
  try { c.state.session.host.audio.handle({ type: 'menu', menu: 'options', phase: 'open' }); } catch { /* expected: reducer */ }
}

/**
 * ROP2-B03 strict-original: OptMenu_synch @ 0x45a38 on reopen copies the
 * live `_iOptionSel` bytes over `_iOptBefSel`, so the dirty edits become
 * the new baseline and the later ifChangeThenSave writes nothing (the
 * live RAM/session values themselves are kept, as in the APK).
 * @param {any} c
 * @returns {void}
 */
function resyncRop2MenuOptSnapshot(c) {
  const ov = c.state?.menu?.optLeaf;
  if (!ov?.state) return;
  ov.state = synchOptions(ov.state);
}

/**
 * @param {any} c
 * @param {any} msnap
 * @returns {void}
 */
function exitRop2MenuOptLeaf(c, msnap) {
  const ov = c.state.menu.optLeaf;
  c.state.menu.optLeaf = null;
  if (!ov.skipSaveOnExit) {
    try {
      const { changed } = /** @type {any} */ (ifChangeThenSave)(ov.state);
      // S08-R7-01 / ROP2-B19: a previously refused write retries here even
      // when this visit edited nothing (the pending snapshot is kept until
      // a write lands).
      const saved = (changed || c.rop2?.pendingProfileSave) ? c.persistRoP2Profile?.() : undefined;
      // The INSPECT-only status cannot reach the player, so a fresh
      // refusal puts the stock failure word on the menu's own notice lane
      // (existing dismiss); the leaf still leaves — no lock-in.
      if (saved === false) {
        try { c.state.menu.active.showNotice?.(ROP2_SAVE_POPUP.failTexts.normal); } catch { /* expected: menu without a notice lane */ }
      }
    } catch { /* expected: nothing comparable: leave the profile standing */ }
  }
  // CLR explicitly reloads and plays; tab-away arms SM_PlayBg(1) on the freed clip.
  const destination = msnap.installed ?? msnap.tab;
  const phase = !msnap.open ? 'close' : msnap.overview ? 'clear' : 'tab-away';
  try {
    c.state.session.host.audio.handle({
      type: 'menu', menu: 'options', phase,
      ...(phase === 'tab-away' ? { destination } : {}),
    });
  } catch { /* expected: reducer */ }
}

/**
 * @param {any} c
 * @param {any} res
 * @returns {Promise<void>}
 */
async function consumeRop2MenuTouch(c, res) {
  if (!res) return;
  await c.executeRoP2MenuIntent(res.intent ?? null);
  rop2SyncMenuOptLeaf(c);
  syncRop2MenuChrome(c);
}

/**
 * @param {any} c
 * @param {{ scheduled?: boolean, touchSlot?: any }} opts
 * @returns {Promise<any>}
 */
async function runRop2MenuRenderTouchPhase(c, opts) {
  const { scheduled = false, touchSlot = null } = opts;
  const menu = c.state.menu.active;
  if (!menu.isOpen()) return null;
  const menuOwnedInput = menu.isOpen();
  const overSelect = menu.snapshot?.()?.selectPopup === true;
  const menuPolicyOpt = readRop2MenuPolicy(c);
  const sndGuard = { released: false };
  let res = null;
  if (touchSlot && !touchSlot.consumed) {
    touchSlot.consumed = true;
    res = menu.touch(touchSlot.x, touchSlot.y, { policy: menuPolicyOpt });
    touchSlot.verdict = res?.verdict ?? 'none';
  } else if (scheduled) {
    const parked = rop2TakeTouchPoint(c.state.input.keyLatch);
    if (parked) {
      res = menu.touch(parked.x, parked.y, { policy: menuPolicyOpt });
      c.canvas.dataset.rop2SoftkeyTap = `${parked.x},${parked.y}:menu-${res?.verdict ?? 'none'}`;
    } else {
      res = menu.endRender?.({ policy: menuPolicyOpt }) ?? null;
    }
  }
  if (res?.releaseMenuSnd) releaseRop2MenuSndCue(c.state.session.host, c.canvas, sndGuard);
  await consumeRop2MenuTouch(c, res);
  // ORIGINAL-BUG P2-S10-R2-01: GameMenu_Close @ 0x49940 splits on
  // EventMgr_isSelectPopup @ 0x397d8; over a pending choice the live rate is kept.
  if (menuOwnedInput && !menu.isOpen() && c.state.session.gameStarted && !overSelect) {
    installRoP2DefaultFrameRate();
    try { c.state.session.host.audio.handle({ type: 'gameFrameSetElement' }); } catch { /* expected: reducer */ }
  }
  return res;
}

/**
 * @param {any} c
 * @returns {{ readKeywords: Set<number>, keywordSwitches: Map<number, number> | null }}
 */
function readRop2MenuKeywordState(c) {
  const readKeywords = new Set();
  let keywordSwitches = null;
  try {
    keywordSwitches = new Map();
    for (const kw of c.rop2.content?.keywords ?? []) {
      const sw = getSwitchKeyword(c.rop2.session.game, kw.id);
      if (sw === 1) readKeywords.add(kw.id);
      // The native footer/badges read the FULL 0..3 access status.
      if (Number.isInteger(sw)) keywordSwitches.set(kw.id, sw);
    }
  } catch { /* expected: keyword bank not sized yet: rows render unknown */ }
  return { readKeywords, keywordSwitches };
}

/**
 * @param {any} c
 * @param {any} menuSnap
 * @returns {any}
 */
function readRop2ProfilePortraitAction(c, menuSnap) {
  try {
    if (menuSnap.sub !== 'char-info') return undefined;
    const charId = Number.isInteger(menuSnap.charId) ? menuSnap.charId : (c.rop2.routeGameMenuCharRoster(true)?.[menuSnap.sel | 0] ?? 0);
    const game = c.rop2.session.game;
    const showHero = charId === 0 ? ((game.showHero | 0) & 0xff) : charId === 4 ? (((game.showHero | 0) >>> 8) & 0xff) : 0;
    return roP2ProfilePortraitAction({ inGame: true, charId, switchChar: getSwitchCharForMenu(game, charId), showHero });
  } catch { return undefined; }
}

/**
 * @param {any} game
 * @param {number} id
 * @returns {number}
 */
function getSwitchCharForMenu(game, id) {
  try {
    return getSwitchChar(game, id);
  } catch { return 0; }
}

/**
 * @param {any} c
 * @param {any} art
 * @param {any} menuSnap
 * @param {any} sessionSnap
 * @param {any} keywordSwitches
 * @param {any} profileAction
 * @returns {any}
 */
function describeRop2MenuFramePlan(c, art, menuSnap, sessionSnap, keywordSwitches, profileAction) {
  const { readKeywords } = readRop2MenuKeywordState(c);
  if (!keywordSwitches) keywordSwitches = new Map();
  const common = {
    rosterIds: c.rop2.routeGameMenuCharRoster(true),
    seen: readKeywords,
    inGame: true,
    charSwitch: /** @param {any} id */ (id) => getSwitchCharForMenu(c.rop2.session?.game, id),
    kwAccess: rop2KeywordAccessBytes(c),
    mapIndex: c.rop2.session.rop2RoomId ?? sessionSnap?.mapId,
    optValues: rop2MenuOptValues(c),
    ...rop2MiniMapExtras(c, art),
    profileEnabled: /** @param {any} id */ (id) => rop2ProfileSwitchOf(c, id) !== 0,
    profileSwitch: /** @param {any} id */ (id) => rop2ProfileSwitchOf(c, id),
    charAction: profileAction,
    globalFrame: c.rop2.session?.gameFrameCount,
    activePen: c.state.menu.active.hfPen.color,
  };
  const ext = keywordSwitches === null
    ? { ...common, kwEnabled: () => false }
    : { ...common, kwSwitch: keywordSwitches, kwEnabled: /** @param {any} id */ (id) => keywordSwitchEnabled(keywordSwitches.get(id)) };
  return describeRoP2MenuDraw(menuSnap, sessionSnap, c.rop2.content, ext);
}

/**
 * @param {any} c
 * @param {any} audit
 * @returns {void}
 */
function applyRop2MenuFramePen(c, audit) {
  const framePen = typeof audit.pen === 'string' ? audit.pen : null;
  if (framePen !== null && !c.state.menu.active.keyBatchOpen) c.state.menu.active.hfPen.color = framePen;
}

/**
 * @param {any} c
 * @param {any} audit
 * @returns {void}
 */
function applyRop2MenuResolvedCell(c, audit) {
  const resolvedCell = audit.title?.cell ?? audit.subTitle?.cell;
  c.state.menu.lastResolvedCell = resolvedCell ?? null;
  if (resolvedCell === undefined || resolvedCell === null) return;
  c.state.menu.active.stepAnim?.(resolvedCell);
}

/**
 * ItemMenu_Render @ 0x587b0: EventMgr_drawEvtPopup(0x3c) — the item notify
 * over the leaf, frame alpha 0x3c, arrow blink on the MainFrame counter.
 * @param {any} c
 * @param {any} drawOps
 * @param {any} menuArt
 * @param {any} outAudit
 * @returns {void}
 */
function paintRop2MenuEvtPopup(c, drawOps, menuArt, outAudit) {
  const evtOp = drawOps.draws.find(/** @param {any} d */ (d) => d.kind === 'evt-popup');
  if (!evtOp) return;
  try {
    const framePolicyOpt = readRop2MenuPolicy(c);
    const plan = describeRoP2AcquisitionDraw({ type: 0, itemId: evtOp.itemId }, {
      ...c.rop2.content, itemById: /** @param {any} id */ (id) => c.rop2.content?.itemById?.get(id) ?? null,
    }, c.rop2.session?.gameFrameCount ?? ROP2_DRAW_BACK.frame, /** @type {any} */ ({ policy: framePolicyOpt }));
    plan.draws = plan.draws.map(/** @param {any} d */ (d) => (d.kind === 'popup-frame' ? { ...d, alphaPct: evtOp.alphaPct } : d));
    outAudit.evtPopup = paintRoP2Acquisition(c.renderer.ctx, plan, { banks: menuArt.banks, font: menuArt.font, policy: framePolicyOpt });
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2MenuError = String(error?.message ?? error);
  }
}

/**
 * @param {any} c
 * @param {any} audit
 * @returns {void}
 */
function publishRop2MenuPaint(c, audit) {
  c.canvas.dataset.rop2MenuPaint = JSON.stringify({ ...audit, ...audit.leaf, text: audit.text });
  // Honest ownership: the HUD band has exactly one owner (the menu).
  c.canvas.dataset.rop2Band = JSON.stringify(roP2MenuBandAudit(true, null));
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function rop2MenuSkipHolding(c) {
  const s = c.rop2.session;
  return (s?.pendingMinigame ?? null) != null && s?.skipping === true;
}

/**
 * @param {any} c
 * @returns {void}
 */
function resetRop2MenuSaveRunner(c) {
  c.state.menu.saveRunner = null;
  c.state.menu.lastResolvedCell = null;
}

/**
 * @param {any} c
 * @param {boolean} menuWasOpen
 * @param {any} room
 * @returns {Promise<boolean>} true when the caller must return
 */
async function closeRop2MenuEarlyIfStale(c, menuWasOpen, room) {
  if (c.state.menu.active.isOpen()) return false;
  if (rop2MenuSkipHolding(c)) {
    syncRop2MenuChrome(c);
    resetRop2MenuSaveRunner(c);
    return true;
  }
  const closedRoom = menuWasOpen ? await c.rop2.renderRoom() : room;
  publishRop2BandAudit(c, closedRoom);
  syncRop2MenuChrome(c);
  resetRop2MenuSaveRunner(c);
  return true;
}

/**
 * The map-page split Render (MiniMap_Render @ 0x495a8 drawCancel precedes the
 * touch check @ 0x497f0 -> MiniMap_checkTouchPoint @ 0x47704).
 * @param {any} c
 * @param {{ ops: any, art: any, scheduled: boolean, touchSlot: any }} frame
 * @returns {Promise<void>}
 */
async function paintRop2MenuMapPage(c, frame) {
  const { ops, art, scheduled, touchSlot } = frame;
  let splitAt = ops.draws.length;
  for (let i = ops.draws.length - 1; i >= 0; i -= 1) {
    if (ops.draws[i].kind === 'cancel-label' || ops.draws[i].kind === 'cancel-band') {
      splitAt = i + 1;
      break;
    }
  }
  const preDraws = ops.draws.slice(0, splitAt);
  const postDraws = ops.draws.slice(splitAt);
  const framePolicyOpt = readRop2MenuPolicy(c);
  const audit = paintRoP2Menu(c.renderer.ctx, { ...ops, draws: preDraws }, { ...art, tick: ops.anim, policy: framePolicyOpt });
  const mapResolvedCell = audit.title?.cell ?? audit.subTitle?.cell;
  c.state.menu.lastResolvedCell = mapResolvedCell ?? null;
  if (scheduled && mapResolvedCell !== undefined && mapResolvedCell !== null) {
    c.state.menu.active.stepAnim?.(mapResolvedCell);
  }
  c.state.menu.active.consumeNetManagePaint?.();
  await runRop2MenuRenderTouchPhase(c, { scheduled, touchSlot });
  await paintRop2MenuMapPostDraws(c, { ops, art, audit, scheduled, postDraws });
  publishRop2MenuPaint(c, audit);
  syncRop2MenuChrome(c);
}

/**
 * @param {any} c
 * @param {{ ops: any, art: any, audit: any, scheduled: boolean, postDraws: any[] }} frame
 * @returns {Promise<void>}
 */
async function paintRop2MenuMapPostDraws(c, frame) {
  const { ops, art, audit, scheduled, postDraws } = frame;
  const menu = c.state.menu.active;
  const afterMap = menu.snapshot();
  const mapStillResident = afterMap.open && !afterMap.overview && (afterMap.installed ?? afterMap.tab) === 3;
  let mapPen = typeof audit.pen === 'string' ? audit.pen : null;
  if (mapStillResident && postDraws.length > 0) {
    const postAudit = paintRoP2Menu(c.renderer.ctx, { ...ops, draws: postDraws }, { ...art, tick: ops.anim, policy: readRop2MenuPolicy(c) });
    audit.sprites.push(...postAudit.sprites);
    if (typeof postAudit.pen === 'string') mapPen = postAudit.pen;
  }
  // A scheduled Render leaves the HF pen at the last colour it painted text
  // with; a frame painted while more keys of the interval are queued is not a
  // native Render boundary.
  if (!scheduled || mapPen === null) return;
  if (menu.keyBatchOpen) return;
  menu.hfPen.color = mapPen;
}

/**
 * The ordinary menu frame Render body (after the underlay).
 * @param {any} c
 * @param {{ ops: any, art: any, scheduled: boolean, touchSlot: any }} frame
 * @returns {Promise<void>}
 */
async function paintRop2MenuMainPage(c, frame) {
  const { ops, art, scheduled, touchSlot } = frame;
  const menu = c.state.menu.active;
  const audit = paintRoP2Menu(c.renderer.ctx, ops, { ...art, tick: ops.anim, policy: readRop2MenuPolicy(c) });
  // Only a frame whose input batch is complete leaves the pen for the next
  // owner (quit-to-title -> fast Restart -> ResReQ inherits it).
  if (scheduled && !menu.keyBatchOpen) applyRop2MenuFramePen(c, audit);
  if (scheduled) applyRop2MenuResolvedCell(c, audit);
  // S18-17: NetMenu_Render draws the SPR_CONN cell then increments it.
  menu.consumeNetManagePaint?.();
  paintRop2MenuEvtPopup(c, ops, art, audit);
  // HYBRID contract (sweep-menu-leaves S9.3): rop2-native-menu-leaves reads
  // the FLAT shape while rop2-quit-to-main-menu reads p.leaf.meta + p.text.
  publishRop2MenuPaint(c, audit);
  syncRop2MenuChrome(c);
  if (scheduled || touchSlot) await runRop2MenuRenderTouchPhase(c, { scheduled, touchSlot });
}

/**
 * @param {any} c
 * @param {{ scheduled?: boolean, touchSlot?: any }} [opts]
 * @returns {Promise<void>}
 */
async function renderRoP2MenuFrame(c, opts = {}) {
  const { scheduled = false, touchSlot = null } = opts;
  rop2SyncMenuOptLeaf(c);
  if (!c.state.session.gameStarted) {
    syncRop2MenuChrome(c);
    resetRop2MenuSaveRunner(c);
    return;
  }
  // GameMenu_drawBack @ 0x47fd4 in-game arm calls Map_drawMap @ 0x48048.
  const menuWasOpen = c.state.menu.active.isOpen();
  if (!menuWasOpen && rop2MenuSkipHolding(c)) {
    syncRop2MenuChrome(c);
    resetRop2MenuSaveRunner(c);
    return;
  }
  const room = await c.rop2.renderRoom(menuWasOpen ? { gameFrame: false } : undefined);
  if (await closeRop2MenuEarlyIfStale(c, menuWasOpen, room)) return;
  try {
    if (c.state.menu.active.snapshot().saveStep === 0) c.state.menu.saveRunner = null;
  } catch { /* expected: save runner reset best effort */ }
  const art = await ensureRop2MenuArt(c);
  if (await closeRop2MenuEarlyIfStale(c, true, null)) return;
  // The menu frame owns the screen: drop the GameFrame band UI.
  const erase = ROP2_MENU_BOTTOM.eraseBottom;
  const ctx = c.renderer.ctx;
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#000';
  ctx.fillRect(erase.x, erase.y, erase.w, erase.h);
  const frame = beginRop2MenuFramePlan(c, art, scheduled, touchSlot);
  if (!frame) { syncRop2MenuChrome(c); return; }
  if (frame.ops.tabKey === 'map' && (scheduled || touchSlot)) {
    await paintRop2MenuMapPage(c, frame);
    return;
  }
  await paintRop2MenuMainPage(c, frame);
}

/**
 * @param {any} c
 * @param {any} art
 * @param {boolean} scheduled
 * @param {any} touchSlot
 * @returns {any | null}
 */
function beginRop2MenuFramePlan(c, art, scheduled, touchSlot) {
  if (!c.state.menu.active.isOpen()) return null;
  const sessionSnap = c.rop2.session.snapshot();
  const { keywordSwitches } = readRop2MenuKeywordState(c);
  const menuPolicyOpt = readRop2MenuPolicy(c);
  // the element Render prologue (KeywordMenu_Render @ 0x5a84c clears _keyWordTab)
  c.state.menu.active.beginRender({ scheduled }, { policy: menuPolicyOpt });
  const menuSnap = c.state.menu.active.snapshot();
  const profileAction = readRop2ProfilePortraitAction(c, menuSnap);
  if (menuSnap?.netmanage) menuSnap.netmanage.paintPen = c.state.menu.active.netManagePaintPen(scheduled);
  // S11-R3-02: state.anim holds _cSprGMenu+0x40 (next request), while
  // lastResolvedCell caches the current drawn cell so working paints stay read-only.
  const lastCell = c.state.menu.lastResolvedCell;
  const renderSnap = !scheduled && lastCell !== null && lastCell !== undefined
    ? { ...menuSnap, anim: lastCell }
    : menuSnap;
  const ops = describeRop2MenuFramePlan(c, art, renderSnap, sessionSnap, keywordSwitches, profileAction);
  if (!ops) return null;
  validateRoP2MenuAssets(ops, art);
  return { ops, art, scheduled, touchSlot };
}

/**
 * The item leaf's native side effects (src/ui/rop2/itemmenu.js).
 * @param {any} c
 * @param {any} intent
 * @returns {void}
 */
function applyRoP2MenuItemEffects(c, intent) {
  const g = c.rop2.session.game;
  if (intent.initUseData && intent.type !== 'use') {
    // GameData_initUseData @ 0x41fe4-@ 0x41ff8: only an armed _useData (>= 0)
    // takes the Cursor_setItemCursor(-1,-1) @ 0x30280 arm.
    const armedUse = Array.isArray(g.useData) && g.useData[0] >= 0;
    initUseData(g);
    if (armedUse) {
      c.rop2.session.cursorItem = -1;
      // GameData_initUseData @ 0x41fd0 tails Cursor_setItemCursor(-1,-1):
      // the disarm also clears the live cursor mode byte (type 1 -> 0).
      c.rop2.setRoomCursorType?.(0);
    }
    g.useDataChar = Number.isInteger(g.heroChar) ? g.heroChar : 0;
  }
  if (intent.type === 'enter-transfer-char' && Number.isInteger(intent.itemType)) {
    g.useData = [intent.itemType, intent.slot, -1];
  }
  for (let i = 0; i < (intent.sfx | 0); i += 1) {
    try { c.state.session.host.audio.handle({ type: 'cue', cue: 'eventPopup' }); } catch { /* expected: reducer */ }
  }
}

/** processItemMerge / processItemDisAsm mode 0 (the GAME MENU path,
 * at 0x58008 / @ 0x57ec0): Item_removeItem by SLOT, Item_insertItem into the
 *  first hole, and NO QuickMenu_MergeDisasmSuc. */
/**
 * @param {any} c
 * @param {any} intent
 * @returns {void}
 */
function writeRop2MenuBag(c, intent) {
  const s = c.rop2.session;
  s.game.itemSlots = intent.bag.filter(/** @param {any} t */ (t) => Number.isInteger(t) && t !== -1).map(/** @param {any} t */ (t) => t & 0xff);
  s.effects.push(intent.type === 'combine'
    ? { type: 'combine', mapId: s.mapId, consumed: [intent.heldType, intent.partnerType], result: intent.results?.[0] ?? -1, via: 'menu' }
    : { type: 'disassemble', mapId: s.mapId, disasmId: intent.row, consumed: intent.itemType, outputs: [...(intent.outputs ?? [])], via: 'menu' });
}

/**
 * ORIGINAL-BUG P2-S08-R5-01: NetMenu exit-root skips OptMenu_ifChangeThenSave
 * unless state-23 OK (@ 0x6ce44) ran OptMenu_saveFile.
 * @param {any} c
 * @returns {boolean} true when a pending or dirty option write was refused
 */
function persistRop2NetManageOptionsOnExit(c) {
  const ov = c.state.menu.optLeaf;
  if (!ov) return Boolean(c.rop2?.pendingProfileSave) && c.persistRoP2Profile?.() === false;
  const saveOnState6Exit = c.patchPolicy?.isEnabled('ROP2-B11');
  if (!saveOnState6Exit || ov.smsAck) {
    ov.skipSaveOnExit = true;
    // S08-R7-01 / ROP2-B19: retry a pending refused write at this exit too.
    return Boolean(ov.smsAck || c.rop2?.pendingProfileSave) && c.persistRoP2Profile?.() === false;
  }
  c.patchPolicy.patchFired({ id: 'ROP2-B11', site: 'NetMenu_clearKey:ingame-state6-persist-options' });
  ov.skipSaveOnExit = false;
  try {
    const checked = /** @type {any} */ (ifChangeThenSave)(ov.state);
    return Boolean(checked.changed || c.rop2?.pendingProfileSave) && c.persistRoP2Profile?.() === false;
  } catch { return c.persistRoP2Profile?.() === false; }
}

/**
 * @param {any} c
 * @returns {void}
 */
function resetRop2NetManageHandoffPen(c) {
  const pen = c.state.session.hfPen;
  const pol = c.patchPolicy;
  if (!pen || pen.color === '#ffffff' || !pol) return;
  const patched = applyRoP2Patch(pol, 'ROP2-B21', 'NetMenu_handoff:reset-global-pen-boundary', { prevPen: pen.color });
  if (patched) pen.color = '#ffffff';
}

/**
 * @param {any} c
 * @param {any} rop2Host
 * @returns {void}
 */
function teardownRop2NetManageHandoff(c, rop2Host) {
  rop2Host.pendingLoadWhat3 = null;
  rop2Host.pendingLoadWhat5 = false;
  c.state.session.fx.lastMap = undefined;
  c.state.session.gameStarted = false;
  c.state.menu.optLeaf = null;
  c.state.menu.active.close();
  c.state.menu.active.syncExternal?.({ inGame: false });
  if (c.state.qm.active) c.state.qm.active.open = false;
  c.rop2?.session?.pausePlayTime?.(false);
  if (c.rop2.session?.wait === 'select') {
    try { c.rop2VmFn('setSelectTimerPaused').call(c.rop2.session, false); } catch { /* expected: answered selects do not resume */ }
  }
  c.canvas.dataset.rop2State = 'title';
}

/**
 * @param {any} rop2Host
 * @param {any} failNotice
 * @returns {void}
 */
function mountRop2NetManageHandoffTitle(rop2Host, failNotice) {
  let dismissed = false;
  rop2Host.title.mount(failNotice ? { titleNotice: failNotice } : undefined);
  for (let guard = 0; guard < 2; guard += 1) {
    const phase = rop2Host.title.status().phase;
    if (phase !== 'confirm' && phase !== 'start') break;
    dismissed = true;
    rop2Host.title.dismiss();
  }
  if (failNotice && dismissed) rop2Host.title.mount({ titleNotice: failNotice, skipPhaseAudio: true });
}

/**
 * NetMenu_select @ 0x6cac4 / NetMenu_KeyPressed @ 0x6ce54: hand off from the
 * in-game GameFrame to MenuFrame (main menu) without QuitGame side-effects.
 * @param {any} c
 * @param {any} handoffPlan
 * @returns {Promise<void>}
 */
async function runRop2NetManageHandoff(c, handoffPlan) {
  const rop2Host = c.state.session.host;
  resetRop2NetManageHandoffPen(c);
  const handoffFontColor = c.state.session.hfPen?.color ?? null;
  const saveRefused = persistRop2NetManageOptionsOnExit(c)
    && Boolean(readRop2MenuPolicy(c).isEnabled?.('ROP2-B19'));
  teardownRop2NetManageHandoff(c, rop2Host);
  const failNotice = saveRefused && handoffPlan.targetNetState === undefined ? ROP2_SAVE_POPUP.failTexts.normal : null;
  mountRop2NetManageHandoffTitle(rop2Host, failNotice);
  if (handoffPlan.targetNetState === undefined) return;
  const hasRunSave = typeof rop2Host?.saves?.isExistKGData === 'function'
    ? rop2Host.saves.isExistKGData()
    : Boolean(rop2Host?.saves?.hasRunSave?.());
  const smsAgreeCount = typeof rop2Host?.saves?.readSmsAgreeCount === 'function'
    ? rop2Host.saves.readSmsAgreeCount()
    : rop2GetSmsCount(c);
  await c.openRoP2TitleOptions(handoffPlan.targetNetState, {
    cursor: 0,
    ...(handoffFontColor ? { fontColor: handoffFontColor } : {}),
    hasRunSave,
    smsAgreeCount,
  });
}

/**
 * @param {any} c
 * @param {any} intent
 * @param {any} plan
 * @returns {void}
 */
function applyRop2MenuSelectUseSlot(c, intent, plan) {
  const session = c.rop2.session;
  session.selectUseSlot(plan.args[0]);
  c.rop2.setRoomCursorType?.(1);
  const nav = c.state.world.nav;
  if (nav?.cursor) {
    nav.cursor = { ...nav.cursor, type: 1, itemType: session.game.useData?.[0] ?? -1, itemSlot: plan.args[0] };
  }
  if (plan.closeMenu) c.state.menu.active.close();
  void intent;
}

/**
 * U1 (ItemPop_setMergedItem @ 0x57300): the candidate table is read
 * single-sided from the HELD mix bytes.
 * @param {any} c
 * @param {any} intent
 * @param {any} plan
 * @returns {void}
 */
function applyRop2MenuCombineSlots(c, intent, plan) {
  if (Array.isArray(intent.bag)) { writeRop2MenuBag(c, intent); return; }
  const session = c.rop2.session;
  const [held, partner] = plan.args;
  const inv = session.snapshot().inventory ?? [];
  const typeHeld = inv[held];
  const typePartner = inv[partner];
  const cand = (mixCandidates(c.rop2.content, typeHeld) ?? []).find((option) => option.partner === typePartner);
  const recipe = cand ? c.rop2.content.recipeById.get(cand.recipeId) : null;
  if (!recipe) {
    c.state.menu.active.showNotice(roP2MenuText(c.rop2.content, 7)); // 조합에 실패하였습니다 — ItemMenu state 3 @ 0x58828
    return;
  }
  session.combineSlots(held, partner, { ...recipe, heldMix: c.rop2.content.itemById.get(typeHeld)?.mix ?? null });
  c.state.menu.active.showNotice(roP2MenuText(c.rop2.content, 6)); // 아이템이 조합되었습니다
  c.state.menu.active.syncExternal({});
}

/**
 * @param {any} c
 * @param {any} intent
 * @param {any} plan
 * @returns {void}
 */
function applyRop2MenuDisassembleSlot(c, intent, plan) {
  if (Array.isArray(intent.bag)) { writeRop2MenuBag(c, intent); return; }
  const session = c.rop2.session;
  const [slot] = plan.args;
  const type = (session.snapshot().inventory ?? [])[slot];
  const dis = disassemblyOutputs(c.rop2.content, type);
  if (!dis?.row) {
    c.state.menu.active.showNotice(roP2MenuText(c.rop2.content, 13)); // 분해가 불가능합니다
    return;
  }
  session.disassembleSlot(slot, dis.row);
  c.state.menu.active.showNotice(roP2MenuText(c.rop2.content, 5)); // 아이템이 분해되었습니다
}

/**
 * @param {any} c
 * @param {any} plan
 * @returns {void}
 */
function applyRop2MenuCharMenuSelect(c, plan) {
  c.rop2.session.charMenuSelect(plan.args[0]);
  // ItemPop_setUseItemMode @ 0x588ac returns directly to GameFrame.
  installRoP2DefaultFrameRate();
  try { c.state.session.host.audio.handle({ type: 'gameFrameSetElement' }); } catch { /* expected: reducer */ }
}

/**
 * @param {any} c
 * @param {any} plan
 * @returns {void}
 */
function applyRop2MenuTransferItem(c, plan) {
  const [slot, charId] = plan.args;
  if (Number.isInteger(slot) && Number.isInteger(charId)) {
    const session = c.rop2.session;
    session.selectUseSlot(slot); // GameData_initUseData 0x41fd0 arm
    c.rop2.setRoomCursorType?.(1);
    const nav = c.state.world.nav;
    if (nav?.cursor) {
      nav.cursor = { ...nav.cursor, type: 1, itemType: session.game.useData?.[0] ?? -1, itemSlot: slot };
    }
    session.charMenuSelect(charId); // CharSelMenu OK 0x2ffdc -> ItemPop_setUseItemMode
    installRoP2DefaultFrameRate();
    try { c.state.session.host.audio.handle({ type: 'gameFrameSetElement' }); } catch { /* expected: reducer */ }
  }
  if (plan.closeMenu) c.state.menu.active.close();
}

/**
 * @param {any} c
 * @param {any} plan
 * @returns {void}
 */
function applyRop2MenuKeywordView(c, plan) {
  const [cat, index] = plan.args;
  const rows = (c.rop2.content?.keywords ?? []).filter(/** @param {any} k */ (k) => k.category === cat);
  const kw = rows[index];
  c.state.menu.active.showNotice(kw ? `${kw.subject}` : roP2MenuText(c.rop2.content, 32));
}

/**
 * QuitGame 예 -> _isMustRead=1 + SM_ReleaseBgSnd + LoadFrame_setLoadWhat(5)
 * at 0x46354 -> MAIN MENU (census lw5 -> NF 3).
 * @param {any} c
 * @returns {void}
 */
function applyRop2MenuQuitToMenu(c) {
  const rop2Host = c.state.session.host;
  rop2Host.saves.markMustRead(); // QuitGame re-arms _isMustRead (no save here)
  c.rop2?.session?.pausePlayTime?.(false);
  // A select opened via the back zone keeps its countdown PAUSED; quitting
  // tears the run down, so resume it first.
  if (c.rop2.session.wait === 'select') {
    try { c.rop2VmFn('setSelectTimerPaused').call(c.rop2.session, false); } catch { /* expected: answered selects do not resume */ }
  }
  try { rop2Host.audio.handle({ type: 'title', phase: 'exit' }); } catch { /* expected: reducer */ }
  c.canvas.dataset.rop2MenuLoadWhat = '5'; // LoadFrame_setLoadWhat(5) @ 0x46354
  rop2Host.pendingLoadWhat3 = null;
  rop2Host.pendingLoadWhat5 = true;
  c.state.session.fx.lastMap = undefined;
  c.state.session.gameStarted = false;
  // S07-01: LoadFrame lw5 / MenuFrame_OnMsgOpen install no rate.
  c.canvas.dataset.rop2State = 'title';
  c.state.menu.active.close();
}

/**
 * @param {any} c
 * @returns {void}
 */
function applyRop2MenuResume(c) {
  c.state.menu.active.close();
  if (c.rop2.menuLoading) {
    c.rop2.menuLoading = null;
    c.rop2FlushDeferredInputs?.();
  }
  // A select opened via the back zone keeps its countdown PAUSED; closing the
  // menu resumes it (0x3dc54).
  if (c.rop2.session.wait === 'select') {
    try { c.rop2VmFn('setSelectTimerPaused').call(c.rop2.session, false); } catch { /* expected: answered selects do not resume */ }
  }
}

/**
 * SysMenu row 1 runs the two-phase 저장중 popup across scheduled game frames.
 * @param {any} c
 * @returns {void}
 */
function applyRop2MenuSaveProfile(c) {
  c.state.menu.saveRunner = () => { c.rop2MenuSaveCommitFrame(); };
}

/**
 * The item/session facade verbs (switchCases <= 15).
 * @param {any} c
 * @param {any} intent
 * @param {any} plan
 * @returns {void}
 */
function applyRop2MenuItemFacade(c, intent, plan) {
  switch (plan.facade) {
    case 'selectUseSlot': applyRop2MenuSelectUseSlot(c, intent, plan); break;
    case 'combineSlots': applyRop2MenuCombineSlots(c, intent, plan); break;
    case 'disassembleSlot': applyRop2MenuDisassembleSlot(c, intent, plan); break;
    case 'cycleOption': c.cycleRoP2MenuOption(plan.args[0], plan.args[1]); break;
    case 'charMenuSelect': applyRop2MenuCharMenuSelect(c, plan); break;
    case 'transferItem': applyRop2MenuTransferItem(c, plan); break;
    case 'keywordView': applyRop2MenuKeywordView(c, plan); break;
    default: break;
  }
}

/**
 * The session/owner facade verbs (switchCases <= 15).
 * @param {any} c
 * @param {any} intent
 * @param {any} plan
 * @returns {Promise<void>}
 */
async function applyRop2MenuSessionFacade(c, intent, plan) {
  switch (plan.facade) {
    case 'saveProfile': applyRop2MenuSaveProfile(c); break;
    case 'help': break; // the HelpMenu surface is owned by the menu state machine
    case 'quit': break; // the QuitGame 예/아니오 confirm is owned by the menu state machine
    case 'quitToMenu': applyRop2MenuQuitToMenu(c); break;
    case 'netmanageHandoff': await runRop2NetManageHandoff(c, plan); break;
    case 'resume': applyRop2MenuResume(c); break;
    default: break;
  }
  void intent;
}

/**
 * @param {any} c
 * @param {any} intent
 * @returns {Promise<void>}
 */
async function executeRoP2MenuIntent(c, intent) {
  if (!intent) return;
  if (intent.type === 'netmanage-options') {
    // ROP2-B03: patched keeps the original dirty snapshot so closing
    // Options persists the edit; strict-original re-synchs the snapshot
    // from the live values (OptMenu_synch @ 0x45a38), dropping the save.
    const patched = applyRoP2Patch(
      c.patchPolicy ?? getActiveRoP2PatchPolicy(),
      'ROP2-B03',
      'host.menus.keepOptionsSnapshot',
    );
    if (!patched) resyncRop2MenuOptSnapshot(c);
    return;
  }
  applyRoP2MenuItemEffects(c, intent);
  const plan = resolveRoP2MenuAction(intent, { charProfileText: null });
  // QuitGame 예 is the one facade the host applies synchronously: the caller's
  // scheduler installs the loadWhat-5 owner before returning to the key owner.
  if (plan.op === 'facade' && plan.facade === 'quitToMenu') {
    applyRop2MenuQuitToMenu(c);
    return;
  }
  // KeywordDscMenu_selectKeyword @ 0x58ebc marks an unread entry on open AND
  // on every entry step.
  if (Number.isInteger(plan.markKeywordRead)) {
    try { markKeywordReadOpen(c.rop2.session.game, plan.markKeywordRead); } catch { /* expected: bank not sized */ }
  }
  if (Number.isInteger(plan.markProfileRead)) {
    try { markProfileReadOpen(c.rop2.session.game, plan.markProfileRead); } catch { /* expected: bank not sized */ }
  }
  if (intent.type === 'kw-img' && Number.isInteger(intent.img)) await ensureRop2KeywordImage(c, intent.img);
  if (plan.op !== 'facade') return;
  await runRop2MenuFacade(c, intent, plan);
}

/**
 * @param {any} c
 * @param {any} intent
 * @param {any} plan
 * @returns {Promise<void>}
 */
async function runRop2MenuFacade(c, intent, plan) {
  try {
    await applyRop2MenuItemFacade(c, intent, plan);
    await applyRop2MenuSessionFacade(c, intent, plan);
    c.canvas.dataset.rop2MenuError = '';
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2MenuError = String(error?.message ?? error);
    c.rop2Status?.(`검은방 2 — 메뉴 동작 실패: ${String(error?.message ?? error)}`);
  }
}

/**
 * S21-04 / S22-V01: GameFrame_KeyProc @ 0x44ec4-0x4504c pauses both clocks and
 * synchronously calls GameMenu_OnMsgOpen @ 0x49ff4.
 * @param {any} c
 * @returns {void}
 */
function pauseRop2ClocksForMenuOpen(c) {
  const rop2 = c.rop2;
  try { rop2.session?.clearHostClockPrecharges?.(); } catch { /* expected: best effort */ }
  pauseRop2ChapterForMenuOpen(c);
  pauseRop2PlaytimeForMenuOpen(c);
}

/**
 * @param {any} c
 * @returns {void}
 */
function pauseRop2ChapterForMenuOpen(c) {
  const rop2 = c.rop2;
  const t2 = rop2.session?.game?.timer2;
  const chapterRunning = Boolean(t2 && t2.loaded && t2.limitMs > 0 && !t2.paused);
  const chapStart = readRop2MenuClockAnchor(rop2);
  const hasUnbankedChapter = Boolean(t2 && t2.loaded && t2.limitMs > 0 && rop2.chapterClockSampleAt > 0);
  if (!chapterRunning && !hasUnbankedChapter) {
    try { c.rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* expected: best effort */ }
    return;
  }
  const chapterPauseNow = readRop2WallMs(c);
  const syncedChapStart = chapStart > 0 && !(chapStart > 1e11 && chapterPauseNow < 1e9);
  // ORIGINAL-BUG P2-S02-R5-02: signed elapsed + now - anchor, no zero floor.
  const chapFracMs = syncedChapStart ? Math.floor(chapterPauseNow - chapStart) : 0;
  if (Number.isFinite(chapFracMs) && chapFracMs !== 0) {
    const wasPaused = t2.paused;
    if (wasPaused) t2.paused = false;
    try { c.rop2VmFn('accrueChapterTime').call(rop2.session, chapFracMs); } catch { /* expected: best effort */ }
    if (wasPaused) t2.paused = true;
  }
  try { c.rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* expected: best effort */ }
  rop2.chapterClockSampleAt = 0;
}

/**
 * @param {any} rop2
 * @returns {number}
 */
function readRop2MenuClockAnchor(rop2) {
  if (rop2.chapterClockSampleAt > 0) return rop2.chapterClockSampleAt;
  if (rop2.gameplayResumeAt > 0) return rop2.gameplayResumeAt;
  return rop2.lastClockSampleAt > 0 ? rop2.lastClockSampleAt : 0;
}

/**
 * @param {any} c
 * @returns {void}
 */
function pauseRop2PlaytimeForMenuOpen(c) {
  const rop2 = c.rop2;
  const playRunning = !rop2.playtimePaused && !rop2.session?.playTimePaused && !rop2.session?.entrySettle;
  const playStart = rop2.gameplayResumeAt > 0
    ? rop2.gameplayResumeAt
    : (rop2.lastClockSampleAt > 0 ? rop2.lastClockSampleAt : 0);
  if (playRunning) {
    const playtimePauseNow = readRop2WallMs(c);
    const syncedPlayStart = playStart > 0 && !(playStart > 1e11 && playtimePauseNow < 1e9);
    // ORIGINAL-BUG P2-S02-R5-02: signed playTime + now - anchor, no zero floor.
    const playFracMs = syncedPlayStart ? Math.floor(playtimePauseNow - playStart) : 0;
    if (Number.isFinite(playFracMs) && playFracMs !== 0) {
      try { c.rop2VmFn('accruePlayTime').call(rop2.session, playFracMs); } catch { /* expected: best effort */ }
    }
  }
  try { c.rop2?.session?.pausePlayTime?.(true); } catch { /* expected: best effort */ }
  rop2.playtimePaused = true;
}

/**
 * @param {any} c
 * @param {'room'|'select'} origin
 * @param {any} extra
 * @returns {any | null}
 */
function createRop2MenuLoadToken(c, origin, extra = null) {
  const artReady = Boolean(c.state.art.menuArt);
  if (artReady) return null;
  const seq = (c.rop2.menuLoadSeq = (c.rop2.menuLoadSeq | 0) + 1);
  return {
    seq,
    origin,
    selectRef: extra?.selectRef ?? null,
    selectId: extra?.selectId ?? null,
    ...(extra?.touchOpening === true ? { touchOpening: true } : {}),
    session: c.rop2.session,
    loaderGen: c.rop2.session?.loaderGeneration ?? 0,
  };
}

/**
 * @param {any} c
 * @param {any} loadToken
 * @returns {boolean}
 */
function abortRop2StaleMenuLoad(c, loadToken) {
  if (c.rop2.menuLoading === loadToken) c.rop2.menuLoading = null;
  if (c.state.menu.active.isOpen()) c.state.menu.active.close?.();
  c.rop2FlushDeferredInputs?.();
  return false;
}

/**
 * @param {any} c
 * @param {any} loadToken
 * @returns {boolean}
 */
function isRop2MenuLoadTokenStale(c, loadToken) {
  if (c.rop2.menuLoading !== loadToken) return true;
  if (!c.gate.isCurrent(c.token)) return true;
  if (!c.state.session.gameStarted || c.rop2.session !== loadToken.session) return true;
  return (c.rop2.session?.loaderGeneration ?? 0) !== loadToken.loaderGen;
}

/**
 * The MENU key opens the overview: GameMenu_OnMsgOpen(-1) (both native callers
 * pass mvn r0,#0 @ 0x3d45c EventMgr / @ 0x45048 KeyProc); n>=0 goes straight
 * into the leaf (GameMenu_select(n) @ 0x4a058).
 * @param {any} c
 * @param {number} [tab]
 * @param {{ quick?: boolean }} [options]
 * @returns {Promise<boolean>}
 */
async function openRop2NativeMenu(c, tab = -1, { quick = false } = {}) {
  const menu = c.state.menu.active;
  if (!readRop2RoomMenuOpenGate(c)) return false;
  if (c.state.input.keyLatch) rop2TakeTouchPoint(c.state.input.keyLatch);
  pauseRop2ClocksForMenuOpen(c);
  const loadToken = createRop2MenuLoadToken(c, 'room');
  if (loadToken) c.rop2.menuLoading = loadToken;
  // S07-01: GameMenu_OnMsgOpen calls no MyTimer setter — the live gameplay
  // rate persists under the notebook/QuickMenu.
  rop2DrawBackOpen(); // [tick-fix] GameMenu_OnMsgOpen @ 0x4a020 seeds the sweep
  menu.open(tab, { quick });
  c.rop2?.session?.pausePlayTime?.(true);
  c.state.menu.lastResolvedCell = null;
  // in-game leaf: keyword totals enabled only (init 0x5a4d8) + the access gate
  menu.syncExternal({ inGame: true, kwAccess: rop2KeywordAccessBytes(c) });
  if (!loadToken) return true;
  try {
    // Missing menu art fails closed (never a DOM fallback).
    await ensureRop2MenuArt(c);
    return await finishRop2ColdMenuOpen(c, loadToken);
  } catch (error) {
    abortRop2StaleMenuLoad(c, loadToken);
    throw error;
  } finally {
    if (c.rop2.menuLoading === loadToken) {
      c.rop2.menuLoading = null;
      c.rop2FlushDeferredInputs?.();
    }
  }
}

/**
 * The room must be idle: GameFrame_KeyProc @ 0x44ec8 only opens the notebook
 * when no event/select/popup/queue owns the frame.
 * @param {any} c
 * @returns {boolean}
 */
function readRop2RoomMenuOpenGate(c) {
  if (c.state.menu.active.isOpen() || c.rop2.menuLoading) return false;
  let snap;
  try { snap = c.rop2.session.snapshot(); } catch { return false; }
  if (!snap || snap.error || snap.wait !== null) return false;
  if ((snap.queue?.length ?? 0) > 0) return false;
  return (c.rop2.session?.funcQueue?.length ?? 0) === 0;
}

/**
 * S22-V02: timerCB @ 0x68c60 paints the freshly installed GameMenu in the SAME
 * callback before the GL FIFO delivers the parked key.
 * @param {any} c
 * @param {any} loadToken
 * @returns {Promise<boolean>}
 */
async function finishRop2ColdMenuOpen(c, loadToken) {
  const menu = c.state.menu.active;
  if (!menu.isOpen()) return true;
  if (isRop2MenuLoadTokenStale(c, loadToken)) return abortRop2StaleMenuLoad(c, loadToken);
  let afterSnap;
  try { afterSnap = c.rop2.session.snapshot(); } catch { return abortRop2StaleMenuLoad(c, loadToken); }
  if (!afterSnap || afterSnap.error || afterSnap.wait !== null
    || (afterSnap.queue?.length ?? 0) > 0 || (c.rop2.session?.funcQueue?.length ?? 0) > 0) {
    return abortRop2StaleMenuLoad(c, loadToken);
  }
  // Paint the first menu frame before replaying the input parked behind the
  // cold art fetch, then flush the composed frame to the LCD.
  await c.renderRoP2MenuFrame();
  try { c.renderer.present?.(); } catch { /* expected: best-effort LCD flush */ }
  c.rop2.menuLoading = null;
  c.rop2FlushDeferredInputs?.();
  return true;
}

/**
 * The '7' / '9' short menus (GameFrame_selectQuickMenu @ 0x42e1c/@ 0x42e34).
 * @param {any} c
 * @param {string} key
 * @returns {Promise<string>}
 */
async function openRop2ShortMenu(c, key) {
  const tab = key === '7' ? 1 : key === '9' ? 2 : null;
  if (tab === null) return 'consume';
  if (c.state.menu.active?.isOpen() || c.rop2?.menuLoading) return 'consume-menu-locked';
  let snap;
  try { snap = c.rop2.session.snapshot(); } catch { return 'consume'; }
  if (snap?.error) return 'consume';
  if (snap.wait === 'select') return openRop2ShortMenuOverSelect(c, tab);
  return (await c.openRoP2NativeMenu(tab, { quick: true })) ? `short-menu-${tab}` : 'consume-menu-locked';
}

/**
 * @param {any} c
 * @param {number} tab
 * @returns {Promise<string>}
 */
async function openRop2ShortMenuOverSelect(c, tab) {
  if ((c.rop2.session.select?.closePhase ?? 0) !== 0) return 'consume-answered';
  c.rop2FoldSelectTimerWall();
  try {
    c.rop2VmFn('setSelectTimerPaused').call(c.rop2.session, true);
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
  }
  const opened = await (typeof c.openRoP2SelectMenuOverSelect === 'function' ? c.openRoP2SelectMenuOverSelect(tab, { quick: true }) : openRop2SelectMenuOverSelect(c, tab, { quick: true }));
  return opened === false ? 'consume-menu-locked' : `short-menu-${tab}`;
}

/**
 * The select adapter's back zone (MenuFrame_selectClear 0x61c28): the game
 * menu opens OVER a live select (countdown paused via the seam).
 * @param {any} c
 * @param {number} [tab]
 * @param {{ quick?: boolean, touchOrigin?: boolean }} [options]
 * @returns {Promise<boolean>}
 */
async function openRop2SelectMenuOverSelect(c, tab = -1, { quick = false, touchOrigin = false } = {}) {
  const menu = c.state.menu.active;
  const refs = readRop2SelectMenuOpenRefs(c);
  if (!refs) return false;
  const { selectRef, selectId } = refs;
  if (c.state.input.keyLatch) rop2TakeTouchPoint(c.state.input.keyLatch);
  const loadToken = createRop2MenuLoadToken(c, 'select', { selectRef, selectId, touchOpening: touchOrigin });
  try {
    try { c.rop2VmFn('setSelectTimerPaused').call(c.rop2.session, true); } catch { /* expected: caller may have paused */ }
    c.rop2VmFn('pauseGameTimer').call(c.rop2.session, true);
    if (loadToken) c.rop2.menuLoading = loadToken;
    // EventMgr_KeyPressed @ 0x3d464/@ 0x3d348 installs GameMenu synchronously.
    rop2DrawBackOpen();
    // EventMgr_isSelectPopup holds: the root opens at elem[0] = 1.
    menu.open(tab, { quick, selectPopup: true });
    c.state.menu.lastResolvedCell = null;
    menu.syncExternal({ inGame: true, kwAccess: rop2KeywordAccessBytes(c) }); // over a live select: still the in-game leaf
    if (touchOrigin) applyTouchOriginSelectMenuFlag(c);
    if (!loadToken) return true;
    await ensureRop2MenuArt(c);
    return await finishRop2ColdSelectMenuOpen(c, loadToken, { selectRef, selectId });
  } catch (/** @type {any} */ error) {
    abortRop2StaleMenuLoad(c, loadToken);
    c.canvas.dataset.rop2MenuError = String(error?.message ?? error);
    return false;
  } finally {
    if (c.rop2.menuLoading === loadToken) {
      c.rop2.menuLoading = null;
      c.rop2FlushDeferredInputs?.();
    }
  }
}

/**
 * The select must still own the frame (MenuFrame_selectClear 0x61c28).
 * @param {any} c
 * @returns {{ selectRef: any, selectId: any } | null}
 */
function readRop2SelectMenuOpenRefs(c) {
  if (c.state.menu.active?.isOpen() || c.rop2?.menuLoading) return null;
  let snap;
  try { snap = c.rop2.session.snapshot(); } catch { return null; }
  if (!snap || snap.error || snap.wait !== 'select') return null;
  if ((c.rop2.session.select?.closePhase ?? 0) !== 0) return null;
  return {
    selectRef: c.rop2.session.select ?? null,
    selectId: c.rop2.session.select?.occurrenceId ?? snap.select?.occurrenceId ?? null,
  };
}

/**
 * @param {any} c
 * @returns {void}
 */
function applyTouchOriginSelectMenuFlag(c) {
  if (c.patchPolicy?.isEnabled('ROP2-B15')) {
    c.patchPolicy.patchFired({ id: 'ROP2-B15', site: 'EventMgr_Render:keep-stimer-paused-on-touch-notebook' });
  } else {
    c.rop2.enteredEventRenderBeforeMenu = true;
  }
  syncRop2MenuChrome(c);
}

/**
 * @param {any} c
 * @param {any} loadToken
 * @param {{ selectRef: any, selectId: any }} refs
 * @returns {Promise<boolean>}
 */
async function finishRop2ColdSelectMenuOpen(c, loadToken, refs) {
  if (!c.state.menu.active.isOpen()) return true;
  if (isRop2MenuLoadTokenStale(c, loadToken)) return abortRop2StaleMenuLoad(c, loadToken);
  let afterSnap;
  try { afterSnap = c.rop2.session.snapshot(); } catch { return abortRop2StaleMenuLoad(c, loadToken); }
  if (!afterSnap || afterSnap.error || afterSnap.wait !== 'select') return abortRop2StaleMenuLoad(c, loadToken);
  if (refs.selectRef !== null && c.rop2.session.select !== refs.selectRef) return abortRop2StaleMenuLoad(c, loadToken);
  const liveSelectId = c.rop2.session.select?.occurrenceId ?? afterSnap.select?.occurrenceId ?? null;
  if (refs.selectId !== null && liveSelectId !== refs.selectId) return abortRop2StaleMenuLoad(c, loadToken);
  // S10-04-R1: only the touch-opening occurrence may enter its confirmed
  // phase under a pending art load; every other answer is stale.
  if ((c.rop2.session.select?.closePhase ?? 0) !== 0 && loadToken.touchOpening !== true) {
    return abortRop2StaleMenuLoad(c, loadToken);
  }
  c.rop2.menuLoading = null;
  c.rop2FlushDeferredInputs?.();
  return true;
}

/**
 * The queue task of one captured menu key press.
 * @param {any} c
 * @param {string} map
 * @returns {Promise<void>}
 */
async function runRop2MenuKeyTask(c, map) {
  if (!c.rop2InputLive()) return; // queued key delivery, lambda188
  const menu = c.state.menu.active;
  const menuOwnedInput = menu.isOpen();
  const overSelect = menu.snapshot?.()?.selectPopup === true;
  const keyPolicyOpt = readRop2MenuPolicy(c);
  const res = menu.key(map, { policy: keyPolicyOpt });
  await c.executeRoP2MenuIntent(res.intent ?? null);
  if (!menu.isOpen() && c.rop2?.menuLoading) {
    c.rop2.menuLoading = null;
    c.rop2FlushDeferredInputs?.();
  }
  rop2SyncMenuOptLeaf(c);
  // ORIGINAL-BUG P2-S10-R2-01: a notebook closed over a pending choice tails
  // EventMgr_OnMsgEvent only and never reaches GameFrame_SetElementFunc
  // @ 0x432f4, so the 50 ms rate left by ShowNotify stays.
  if (menuOwnedInput && !menu.isOpen() && c.state.session.gameStarted && !overSelect) {
    installRoP2DefaultFrameRate();
    try { c.state.session.host.audio.handle({ type: 'gameFrameSetElement' }); } catch { /* expected: reducer */ }
  }
  syncRop2MenuChrome(c);
  c.canvas.dataset.rop2SoftkeyTap = `key:${map}:${res.verdict}`;
}

/**
 * @param {any} c
 * @param {KeyboardEvent} event
 * @param {string} map
 * @returns {boolean}
 */
function queueRop2MenuKeyTask(c, event, map) {
  // F9c: this keypress is CONSUMED by the menu owner even when the intent
  // closes the menu synchronously inside the queue's first step.
  c.state.menu.keyConsumed = true;
  // Keys of this interval are still queued: a scheduled frame painted before
  // the drain ends is not a native Render boundary.
  c.state.menu.active.keyBatchOpen = true;
  c.state.menu.tapQueue.push(() => runRop2MenuKeyTask(c, map));
  void c.drainRoP2MenuTapQueue();
  event.preventDefault();
  return true;
}

/**
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {boolean} true when the event was consumed as deferred input
 */
function deferRop2MenuKey(c, event) {
  const deferred = rop2BrowserKeyIntent(event.key);
  if (!deferred) return false;
  event.preventDefault();
  event.stopPropagation();
  c.rop2DeferInput?.({ kind: 'key', event });
  return true;
}

/**
 * GameMenu_Close @ 0x49940 tail-calls GameFrame_SetElementFunc @ 0x432f4
 * (@ 0x4997c) on the ordinary in-game close; that function re-arms the
 * situation badge whenever _isSituOn is set (@ 0x43320-0x43330), even when not
 * a single GameMenu_Render frame ran. ROP2-B21 resets the one global HF pen at
 * this boundary (HF_SetColor @ 0x52c50 / HF_Initialize @ 0x53074).
 * @param {any} c
 * @returns {void}
 */
function onRop2NativeMenuClose(c) {
  const hfPen = c.state.session.hfPen;
  const prevPen = hfPen?.color;
  if (prevPen !== undefined && prevPen !== '#ffffff'
    && applyRoP2Patch(readRop2MenuPolicy(c), 'ROP2-B21', 'GameMenu_Close:reset-global-pen-boundary', { prevPen })) {
    hfPen.color = '#ffffff';
  }
  c.rop2?.noteGameFrameSetElement?.();
  syncRop2MenuChrome(c);
}

/**
 * The native notebook element bound to the shared host context.
 * @param {any} c
 * @returns {any}
 */
function createRop2NativeMenuInstance(c) {
  return createRoP2NativeMenu({
    policy: readRop2MenuPolicy(c),
    getSnapshot: () => {
      try { return c.rop2.session.snapshot(); } catch { return { inventory: [] }; }
    },
    getRoster: () => c.rop2.routeCharRoster(),
    getCharRoster: (inGame = true) => c.rop2.routeGameMenuCharRoster(inGame),
    getContent: () => c.rop2.content,
    getSmsCount: () => rop2GetSmsCount(c),
    onSmsCount: /** @param {any} val */ (val) => rop2SetSmsCount(c, val),
    getKeywordCountByCat: /** @param {any} cat */ (cat) => (c.rop2.content?.keywords ?? []).filter(
      /** @param {any} k */ (k) => k.category === cat && keywordSwitchEnabled(rop2KeywordSwitchOf(c, k.id)),
    ).length,
    isKeywordEnabled: /** @param {any} id */ (id) => keywordSwitchEnabled(rop2KeywordSwitchOf(c, id)),
    getKeywordSwitch: /** @param {any} id */ (id) => rop2KeywordSwitchOf(c, id),
    getProfileSwitch: /** @param {any} id */ (id) => rop2ProfileSwitchOf(c, id),
    hasRunSave: () => {
      const saves = c.state.session.host.saves;
      return saves.isExistKGData ? saves.isExistKGData() : saves.hasRunSave();
    },
    smsAgreeCount: () => c.state.session.host.saves.readSmsAgreeCount(),
    onSmsAck: /** @param {any} count */ (count) => {
      if (c.state.menu.optLeaf) c.state.menu.optLeaf.smsAck = true;
      return c.state.session.host.saves.saveSmsAgreeCount(count, c.rop2.session?.exportProfile?.() ?? null);
    },
    onOpen: () => syncRop2MenuChrome(c),
    onClose: () => onRop2NativeMenuClose(c),
    onChange: () => syncRop2MenuChrome(c),
    onNetManageOptionsResync: () => resyncRop2MenuOptSnapshot(c),
    releaseMenuSnd: () => releaseRop2MenuSndCue(c.state.session.host, c.canvas),
    hfPen: c.state.session.hfPen,
    getActivePen: () => c.state.session.hfPen.color,
    keyLatch: c.state.input.keyLatch,
    onClearTouchPoint: () => {
      if (c.state.input.keyLatch) rop2TakeTouchPoint(c.state.input.keyLatch);
    },
    networkCadence: /** @param {any} on */ (on) => c.rop2ApplyNetworkCadence(on),
  });
}

/**
 * The capture-phase menu key listener (line 7577-7665).
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {void}
 */
function handleRop2MenuKeydown(c, event) {
  if (!c.rop2InputLive()) return;
  // keydown IS an autoplay gesture (sweep-audio D-F).
  try { c.state.session.host.audio.noteGesture(); } catch { /* expected: autoplay retry is best-effort */ }
  if (!c.state.input.softkeyStarted || !c.state.menu.active.isOpen()) return;
  if (c.state.frame.resumeFrameActive) {
    // S23-R4-02: queue key arriving during the resumed GL frame FIFO.
    if (!deferRop2MenuKey(c, event)) return;
    c.canvas.dataset.rop2SoftkeyTap = `key:${rop2BrowserKeyIntent(event.key)}:defer-resume-menu`;
    return;
  }
  if (c.rop2?.menuLoading?.origin === 'room') {
    // Room-origin opening: a key arriving during the browser's cold art fetch
    // waits on the first menu Render/flush (the GL FIFO).
    if (!deferRop2MenuKey(c, event)) return;
    c.canvas.dataset.rop2SoftkeyTap = `key:${rop2BrowserKeyIntent(event.key)}:defer-menu-first-frame`;
    return;
  }
  // The phone keys through the one table (src/packs/rop2/presentation/ui/keys.js; host
  // convention PC numpad 789/456/123, user 2026-09-20).
  const map = rop2BrowserKeyIntent(event.key);
  if (!map) return;
  queueRop2MenuKeyTask(c, event, map);
}

/**
 * Install the menus lane on the shared host context.
 * @param {any} c
 * @returns {any}
 */
export function createRop2MenusHost(c) {
  if (!c.state.menu.active) c.state.menu.active = createRop2NativeMenuInstance(c);
  const api = {
    publishRop2BandAudit: /** @param {any} room */ (room) => publishRop2BandAudit(c, room),
    rop2KeywordAccessBytes: () => rop2KeywordAccessBytes(c),
    rop2KeywordSwitchOf: /** @param {any} id */ (id) => rop2KeywordSwitchOf(c, id),
    rop2GetSmsCount: () => rop2GetSmsCount(c),
    rop2SetSmsCount: /** @param {any} count */ (count) => rop2SetSmsCount(c, count),
    rop2QuickMenuArtBlocked: () => rop2QuickMenuArtBlocked(c),
    rop2MenuInheritsPlaytime: () => rop2MenuInheritsPlaytime(c),
    rop2AccrueInheritedMenuPlaytime: /** @param {any} deltaMs */ (deltaMs) => rop2AccrueInheritedMenuPlaytime(c, deltaMs),
    drainRoP2MenuTapQueue: () => drainRop2MenuTapQueue(c),
    ensureRoP2MenuArt: () => ensureRop2MenuArt(c),
    preloadRoP2MenuArt: () => preloadRop2MenuArt(c),
    loadRoP2MenuArt: () => loadRop2MenuArt(c),
    ensureRoP2KeywordImage: /** @param {any} idx */ (idx) => ensureRop2KeywordImage(c, idx),
    rop2ProfileSwitchOf: /** @param {any} id */ (id) => rop2ProfileSwitchOf(c, id),
    rop2MiniMapExtras: /** @param {any} art */ (art) => rop2MiniMapExtras(c, art),
    syncRoP2MenuChrome: () => syncRop2MenuChrome(c),
    rop2MenuOptValues: () => rop2MenuOptValues(c),
    rop2MenuScheduledStep: () => rop2MenuScheduledStep(c),
    rop2SyncMenuOptLeaf: () => rop2SyncMenuOptLeaf(c),
    renderRoP2MenuFrame: /** @param {any} opts */ (opts) => renderRoP2MenuFrame(c, opts),
    applyRoP2MenuItemEffects: /** @param {any} intent */ (intent) => applyRoP2MenuItemEffects(c, intent),
    writeRop2MenuBag: /** @param {any} intent */ (intent) => writeRop2MenuBag(c, intent),
    executeRoP2MenuIntent: /** @param {any} intent */ (intent) => executeRoP2MenuIntent(c, intent),
    openRoP2NativeMenu: /** @param {any} tab @param {any} options */ (tab, options) => openRop2NativeMenu(c, tab, options),
    openRoP2ShortMenu: /** @param {any} key */ (key) => openRop2ShortMenu(c, key),
    openRoP2SelectMenuOverSelect: /** @param {any} tab @param {any} options */ (tab, options) => openRop2SelectMenuOverSelect(c, tab, options),
    installRop2MenuKeyListener: () => installRop2MenuKeyListener(c),
    handleRop2MenuKeydown: /** @param {any} event */ (event) => handleRop2MenuKeydown(c, event),
  };
  Object.assign(c, api);
  return api;
}

/**
 * Capture-phase `document` keydown for the open notebook.
 * @param {any} c
 * @returns {void}
 */
function installRop2MenuKeyListener(c) {
  if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
  try {
    document.addEventListener('keydown', (event) => handleRop2MenuKeydown(c, event), {
      capture: true,
      signal: c.sessionSignal,
    });
  } catch {
    /* expected: non-browser host */
  }
}

export { publishRop2BandAudit, rop2KeywordAccessBytes, rop2KeywordSwitchOf, rop2GetSmsCount, rop2SetSmsCount };
export { rop2QuickMenuArtBlocked, rop2MenuInheritsPlaytime, rop2AccrueInheritedMenuPlaytime };
export { drainRop2MenuTapQueue, ensureRop2MenuArt, preloadRop2MenuArt, loadRop2MenuArt, ensureRop2KeywordImage };
export { rop2ProfileSwitchOf, rop2MiniMapExtras, syncRop2MenuChrome, rop2MenuOptValues, rop2MenuScheduledStep, rop2SyncMenuOptLeaf, resyncRop2MenuOptSnapshot };
export { renderRoP2MenuFrame, applyRoP2MenuItemEffects, writeRop2MenuBag, executeRoP2MenuIntent };
export { openRop2NativeMenu, openRop2ShortMenu, openRop2SelectMenuOverSelect, installRop2MenuKeyListener };
export { readRop2Hud };
