// @ts-check
/* Rop2 saves adapter — title-mirror module (split from saves.js; the saves.js facade is the public entrypoint). */
import { decodeRunSave, applyLoad, decodeItemSave, applyItemLoad, initSwitch, ITEM_SAVE_BYTES } from '../../../domain/saves.js';
import { callSeam } from '../../../../../platform/shell/surface-contract.js';
import { NATIVE_RUN_FORMAT, PENDING_BAG_PICKUPS_FIELD, b19Enabled, NATIVE_INIT_RANK_TIME_MS, fromHex, installPendingBagPickups } from './shared.js';
import { importRoP2RunRecord } from './projection.js';
import { readStoredRun } from './envelope.js';

/**
 * @typedef {any} Rop2SavesDeps
 */

/**
 * @param {any} live
 * @param {any} itemBytes
 * @returns {void}
 */
export function installStoredItemBytes(live, itemBytes) {
  if (itemBytes) {
    applyItemLoad(live, itemBytes, { full: true });
  } else {
    live.itemSlots = []; // Item_createItem @0x40dcc
    live.collSwitch = 0; // @0x40de0
  }
}

/**
 * @param {any} env
 * @returns {any}
 */
export function decodeTitleItemBytes(env) {
  if (env.ia === undefined || env.ia === null) return null;
  const ia = fromHex(env.ia);
  decodeItemSave(ia);
  return ia;
}

/**
 * @param {any} env
 * @param {any} policy
 * @returns {any}
 */
export function decodeTitleRunImage(env, policy) {
  const at = fromHex(env.at);
  const decodedRun = decodeRunSave(at, /** @type {any} */ ({ policy }));
  // GameData_LoadItemData @0x41134: a missing "ia" installs the empty
  // bag + zero _switchColl (Item_createItem @0x40dcc) — never an
  // error on the title path.
  let ia = null;
  if (typeof env.ia === 'string' && env.ia.length === ITEM_SAVE_BYTES * 2) ia = fromHex(env.ia);
  const decodedItem = ia ? decodeItemSave(ia) : { itemSlots: [], collSwitch: 0 };
  return { at, ia, decodedRun, decodedItem };
}

/**
 * @param {any} live
 * @param {any} session
 * @param {any} policy
 * @param {any} itemBytes
 * @returns {void}
 */
export function installTitleNoRunMirror(live, session, policy, itemBytes) {
  initSwitch(live, session.profile ?? null, /** @type {any} */ ({ policy }));
  installStoredItemBytes(live, itemBytes);
  // ROP2-B18: no stored run — no stored queue survives (incl. the
  // "at"-removed arm, whose envelope queue field dies with the run).
  live.pendingBagPickups = [];
  live.rankTimeMs = NATIVE_INIT_RANK_TIME_MS;
  if (live.timer2 && typeof live.timer2 === 'object') {
    live.timer2.tickAlarmMinutes = 0;
    live.timer2.tickAlarmEventId = 0;
  }
}

/**
 * @param {any} state
 * @param {any} game
 * @param {any} stored
 * @param {any} policy
 * @returns {boolean}
 */
export function applyLoadForMainMenu(state, game, stored, policy) {
  state.isFileExist = Boolean(stored.run);
  game.itemSlots = stored.item ? [...stored.item.itemSlots] : []; // Item_setSaveData @0x40da8 / Item_createItem @0x40dcc
  game.collSwitch = stored.item ? stored.item.collSwitch : 0; // @0x40dc0 / @0x40de0
  // ROP2-B18: the stored bag lands wholesale, so the stored queue lands
  // with it (an unsaved live queue never leaks through the title mirror;
  // the Restart/New Game loaders that follow clear it again).
  installPendingBagPickups(game, stored.pendingBagPickups, policy);
  if (!stored.run) return false;
  const unset = /** @type {(v: any) => number} */ ((v) => (v === 0xff ? -1 : v)); // .bss 0xFF answer cells = the port's -1
  game.clearCount = stored.run.clearCount; // @0x40f6c strb _iClearCnt
  game.listUpCharBytes = [...stored.run.listUpCharBytes]; // @0x41098-0x410b4
  game.digitKey0 = stored.run.digitKey0.map(unset); // @0x40f08/@0x40f44/@0x40f48
  game.analogKey0 = stored.run.analogKey0.map(unset); // @0x40f18/@0x40f54-0x40f5c
  return true;
}

/* GameData_LoadForMainMenu @0x40df4 — what the start-menu New Game /
 *  Continue / Restart OnMsgOpen (@0x75040 / @0x74f4c / @0x74e60) run while
 *  `_isMustRead` is set (init 1 in .data @0x8d2d8; re-armed by every
 *  GameData_SaveGame @0x41a3c, SaveEndSwitch @0x41674 and QuitGame, so a
 *  return to the menu from a run always reloads): the stored "at" is
 *  deserialised into RAM (@0x40e70-0x41130) and LoadItemData @0x41134
 *  installs the stored "ia" bag + `_switchColl` (absent: Item_createItem's
 *  empty bag + 0). The port lands the record lanes the loaders that follow
 *  can leave standing (the bag, `_switchColl`, `_iClearCnt`,
 *  `_switchListUpChar`, the Ana/Digi answer stores); everything else is
 *  re-derived by the LoadGame reset/restore that always follows. Without a
 *  stored "at" the native runs initSwitch @0x41178 instead — New Game's own
 *  wipe covers that arm. Returns true when a run record was installed. */
/**
 * @param {Rop2SavesDeps} deps
 * @returns {any}
 */
export function loadForMainMenu(deps) {
  const { ctx, state } = deps;
  const game = callSeam(ctx.session, 'saveGameState');
  if (!game || typeof game !== 'object') return false;
  const stored = readStoredRun(deps);
  // P2-10: a refused read (patched) leaves the live bag/latch untouched
  // instead of installing the absent-record empty bag; retry replays.
  // The tagged refusal lets confirm/new-game callers refuse before acting
  // on RAM lanes the stored record never installed.
  if (stored.readStatus === 'error' && b19Enabled(ctx.policy)) return { ok: false, reason: 'storage-read-failed' };
  return applyLoadForMainMenu(state, game, stored, ctx.policy);
}

/* Re-arm `_isMustRead` (QuitGame's 예 @0x45bd8; the savers re-arm it
 *  from inside): the next StartMenu entry reloads the stored run. */
/**
 * @param {Rop2SavesDeps} deps
 * @returns {boolean}
 */
export function markMustRead(deps) {
  const { state } = deps;
  state.isMustRead = true;
  return true;
}

/**
 * @param {Rop2SavesDeps} deps
 * @param {any} live
 * @param {any} session
 * @returns {boolean}
 */
export function reloadTitleNoRunMirrorArm(deps, live, session) {
  const { state } = deps;
  state.isFileExist = false;
  installTitleNoRunMirror(live, session, deps.ctx.policy, null);
  return false;
}

/**
 * @param {Rop2SavesDeps} deps
 * @param {any} live
 * @param {any} session
 * @param {any} env
 * @returns {boolean}
 */
export function reloadTitleMissingAtArm(deps, live, session, env) {
  const { state, publish } = deps;
  try {
    const ia = decodeTitleItemBytes(env);
    state.isFileExist = false;
    installTitleNoRunMirror(live, session, deps.ctx.policy, ia);
    return false;
  } catch (error) {
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
    return false;
  }
}

/**
 * @param {Rop2SavesDeps} deps
 * @param {any} live
 * @param {any} session
 * @param {any} env
 * @returns {boolean}
 */
export function reloadTitlePresentArm(deps, live, session, env) {
  const { state, publish } = deps;
  try {
    const { at, ia, decodedRun, decodedItem } = decodeTitleRunImage(env, deps.ctx.policy);
    applyLoad(live, at, /** @type {any} */ ({ full: true, policy: deps.ctx.policy }));
    installStoredItemBytes(live, ia);
    // ROP2-B18: the title mirror discards unsaved live changes wholesale,
    // queue included — install the stored validated queue (patched), or
    // clear it (legacy/strict/corrupt field) instead of leaking the old.
    installPendingBagPickups(live, env[PENDING_BAG_PICKUPS_FIELD], deps.ctx.policy);
    const decoded = { run: decodedRun, item: decodedItem };
    state.isFileExist = true;
    importRoP2RunRecord(session, decoded, { full: true });
    session.mapId = decodedRun.mapId; // the _curMapNum RAM archive
    session.rop2RoomId = decodedRun.mapTitleIdx; // the _iMapTitleIdx RAM archive
    return true;
  } catch (error) {
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
    return false;
  }
}

/* GameData_LoadForMainMenu @0x40df4 — the FULL title mirror (what
 *  StartMenu_OnMsgOpen @0x751b8 runs while `_isMustRead` is set; the
 *  host calls this on the Pack-2 StartMenu entry and the flag clears
 *  exactly like the native, on BOTH arms). Unlike loadForMainMenu() —
 *  the partial carry the Continue/Restart/New-Game loaders complete —
 *  this installs the WHOLE stored run + item image, because on the
 *  title path no loader follows: Collection_Proc S=4 serialises
 *  exactly these bytes. Present "at": the stored lanes wholesale
 *  (applyLoad/applyItemLoad full + importRoP2RunRecord's VM-read
 *  install + the session `_curMapNum`/`_iMapTitleIdx` archive),
 *  discarding unsaved live changes. Missing "at": the initSwitch
 *  @0x41178 arm (live collection banks + live profile endings cleared
 *  in place, the empty bag + zero `_switchColl` of Item_createItem
 *  @0x40dcc, the native-init rank time and 0/0 tick alarms) — normal
 *  Collection completion is then unreachable, exactly like native.
 *  `session` is the LIVE Rop2 session (game + profile + map lanes).
 *  Returns true (native 1) / false (native 0; or corrupt: the live
 *  state is left untouched); null when the flag is clear (nothing to
 *  do) or the session is unusable (the flag is KEPT, so the next
 *  entry retries). Never publishes rop2SaveLoaded: the native
 *  preload is silent. */
/**
 * @param {Rop2SavesDeps} deps
 * @param {any} session
 * @returns {boolean | null}
 */
export function reloadTitleRun(deps, session) {
  const { ctx, state, publish, runKey, readEnvelopeResult } = deps;
  if (!state.isMustRead) return null;
  const live = session && typeof session === 'object' && session.game ? session.game : null;
  if (!live || typeof live !== 'object') return null;
  state.isMustRead = false;
  const read = readEnvelopeResult(runKey);
  // P2-10: a refused read (patched) is not the absent-record arm — keep the
  // live title mirror untouched and re-arm the reload for the next entry.
  if (read.status === 'error' && b19Enabled(ctx.policy)) {
    state.isMustRead = true;
    return false;
  }
  const env = read.env;
  if (!env) {
    // MX_sdLoadData < 0 arm: @0x41198 writes GOT+0x1c8 (0x97fa7 _isFileExist) = 0,
    // NOT _iClearCnt, then runs initSwitch + LoadItemData-absent bag.
    return reloadTitleNoRunMirrorArm(deps, live, session);
  }
  if (env.corrupt || env.format !== NATIVE_RUN_FORMAT) {
    publish('rop2SaveError', 'rop2 saves: run envelope corrupt/foreign format');
    return false;
  }
  if (env.at === undefined || env.at === null || env.at === '') {
    // S15-V01: "at" removed (NewGame_selectNewGame @0x75400 MX_sdRemove("at"))
    // while "ia" remains in the envelope — GameData_LoadForMainMenu @0x40e60
    // branches to @0x41178 (GameData_initSwitch + _isFileExist=0 @0x41198, NOT _iClearCnt=0) and falls
    // through to GameData_LoadItemData @0x41134 to restore the stored "ia" bag +
    // _switchColl (or empty bag + 0 if "ia" is absent), returning 0.
    return reloadTitleMissingAtArm(deps, live, session, env);
  }
  return reloadTitlePresentArm(deps, live, session, env);
}
