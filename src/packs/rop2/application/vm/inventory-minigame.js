// @ts-check
/** Pack 2 VM session inventory, menus and minigame resolution. */
import { applyRoP2Patch } from '../../domain/patches/policy.js';
import { getSwitchChar, setSwitchEvent, initUseData } from '../../../../platform/classic/state.js';
import { mapNpcSwitchSlot, NPC_ROWS_PER_MAP } from '../../domain/saves.js';
import { setSwitchSelect, getSwitchPassChar, getSwitchListUpChar, setSwitchDoor, mapDoorSwitchBase, CHAR_ROSTER_IDS, setSwitchNpcRow, DOOR_BANK_CAPACITY as DOOR_SWITCH_BITS } from '../../domain/state.js';
import { OUTCOME as ROP2_MG_OUTCOMES, exitSwitch } from '../../domain/minigames/contract.js';
import { generateAnaAnswerRoP2, generateDigiAnswerRoP2, insertItemRoP2, isRoP2TimeResetItem } from './shared.js';
import { PackError } from '../../../../platform/primitives/errors.js';

/* GameData_setSwitchEvent tail @0x41c90: latching event bit 50 generates
 *  the persisted Ana/Digi answers ONCE per run (MiniGame_Ana_CreateNumber
 *  @0x64b34 / MiniGame_Digi_CreateNumber @0x64ca4 → CreateRanNum @0x64bb8
 *  rejection sampler). Generated at the SWITCH, never at minigame launch. */
/** @this {any} */
export function ensureRop2AnswersImpl() {
  const g = this.game;
  g.analogKey0 = generateAnaAnswerRoP2(/** @param {any} lo @param {any} hi @returns {any} */ (lo, hi) => this.rng(lo, hi));
  g.digitKey0 = generateDigiAnswerRoP2(/** @param {any} lo @param {any} hi @returns {any} */ (lo, hi) => this.rng(lo, hi));
  this.effects.push({
    type: 'minigameAnswers', mapId: this.mapId,
    analogKey0: [...g.analogKey0], digitKey0: [...g.digitKey0],
  });
  return true;
}

/**
 * The mount ctx the host feeds `createMiniGame(slot, ctx)` from
 * minigames/contract.js (slots 1/3/5 REQUIRE answer, 4/6/8/9 REQUIRE rng;
 * unset stores stay all -1 = native 0xFF cells, which can never match —
 * honest, never fabricated).
 */
/** @param {any} slot @returns {any}
 * @this {any}
 */
export function minigameCreateCtxImpl(slot) {
  if (!Number.isInteger(slot) || slot < 0 || slot > 9) {
    throw new RangeError(`minigameCreateCtx: slot ${slot} outside 0..9`);
  }
  const g = this.game;
  // S14-03: EventMgr_drawDnArrow @0x39ec4 samples the live MainFrame[0].
  // MiniGame_LoadMiniGame @0x67ce0 does not touch MainFrame[0], while
  // EventMgr_initTemp @0x3fa78 -> EventMgr_initTextBox @0x3a410 zeroes it
  // on the op20 handoff before the loadWhat-6 loader frame steps 0 -> 1.
  const ctx = /** @type {any} */ ({
    slot, rng: /** @param {any} lo @param {any} hi @returns {any} */ (lo, hi) => this.rng(lo, hi), nowMs: this.gameTimeMs,
    gameFrameCount: this.gameFrameCount | 0,
  });
  if (slot === 1 || slot === 5) ctx.answer = [...g.analogKey0];
  else if (slot === 3) ctx.answer = [...g.digitKey0];
  return ctx;
}

/** mapString that never halts (used only for optional select body text). */
/** @param {any} textId @returns {any}
 * @this {any}
 */
export function mapStringSafeImpl(textId) {
  const map = this.mapsById.get(this.mapId);
  const entry = map?.strings?.entries?.find(/** @param {any} item @returns {any} */ (item) => item.id === textId);
  return entry ? entry.text : '';
}

/*
 * RoP2 equipping an inventory slot mirrors `ItemPop_select @0x58980 →
 * ItemPop_setUseItemMode @0x5888c → Cursor_setItemCursor @0x30280` (via
 * `GameData_changeUseItem @0x4202c` for the merge/disasm tails). The byte
 * layout (the old note here mis-read it): SLOT -> `[cursor,#0x18]`, item
 * TYPE -> `[cursor,#0x16]`, and the cursor TYPE byte `[cursor,#0x12]` (what
 * `Cursor_getCursorType @0x303b0` returns, domain {0 inspect, 1 item-use,
 * 2 give}) receives the CONSTANT 1 — never the item type. The base
 * `setUseItemSlot` already homes `useData[0]/[1]` (the `_useData` {type,
 * slot} the cond-11 compare and the equip re-arm read), so equipping only
 * has to raise the armed flag here; cond 1 (`cursorTypeEq`) and cond 11
 * (`useItemEq`) then read it exactly like native.
 */
/*
 * Native Cursor_setItemCursor @0x30280:
 * r0 != -1: item != -1 arms cursor (type 1 unconditionally @0x302a4, without resetting motion/cells).
 * r0 == -1: disarm resets live type 1 to 0 (@0x302b4) or savedType 1 to 0 under foot (@0x302d0).
 * Synchronizes authoritative cursor state across game, visual, and host listeners.
 */
/** @param {any} item @param {any} [char] @returns {any}
 * @this {any}
 */
export function setItemCursorImpl(item, char = 0) {
  // Cursor_setItemCursor @0x3029c: `strh r0,[cursor,#0x16]` stores the item
  // index ALWAYS (the -1 disarm included); it is the cell
  // Cursor_getCursorItemIdx @0x30540 returns and QuickMenu_OnMsgOpen
  // @0x70974 tests, independent of the _useData tuple.
  this.cursorItem = item !== -1 && item !== null && item !== undefined && item >= 0
    ? (item & 0xffff)
    : -1;
  if (item !== -1 && item !== null && item !== undefined && item >= 0) {
    this.game.cursorType = 1;
    this.game.liveCursorType = 1;
    if (typeof this.onSetItemCursor === 'function') {
      this.onSetItemCursor(item, char);
    }
  } else {
    this.game.cursorType = 0;
    this.game.liveCursorType = 0;
    if (typeof this.onSetItemCursor === 'function') {
      this.onSetItemCursor(-1, char);
    }
  }
}

/** @param {any} slot @returns {any}
 * @this {any}
 */
export function selectUseSlotImpl(slot) {
  this.throwIfBlocked();
  if (this.wait !== null) {
    throw new PackError('ROP2_VM', `selectUseSlot: room busy (wait=${this.wait})`);
  }
  // `ItemPop_select @0x588d0` runs `GameData_initUseData @0x588e8` BEFORE
  // the dispatch: every confirm pre-clears (a failed equip keeps NOTHING
  // armed — the old port preserved the stale arm). The pre-clear stands
  // even when the slot below throws, exactly as native.
  initUseData(this.game);
  this.game.useDataChar = Number.isInteger(this.game.heroChar) ? this.game.heroChar : 0;
  const snap = this.core.selectUseSlot(slot);
  this.setItemCursor(this.game.useData[0], this.game.useDataChar);
  // (Actor already re-homed on the hero above: `ItemPop_select @0x5896c`
  // tails `r0 = _iCurPlayerIdx; bl GameData_setUseChar @0x400c0`. A later
  // `charMenuSelect` — the CharSelMenu OK key — diverts it again;
  // "use item X as char Y" is equip-then-choose-char.)
  this.effects.push({ type: 'cursorType', mapId: this.mapId, cursorType: this.game.cursorType, via: 'useItem', useDataChar: this.game.useDataChar });
  return snap;
}

/*
 * G7 — the CharSelMenu roster: `CharSelMenu_OnMsgOpen @0x2fef8` arms the
 * menu with `CharMenu_init(0, 0)` (caret 0, mode 0) and mode 0 routes
 * `getCountEnableChar @0x40a20` to @0x40b18, enumerating char ids 0..8 and
 * admitting every id whose `_switchPassCharIdx @0xa1460` 2-bit row is
 * non-zero (op22 writers). Returns the ids in ascending order — exactly
 * the `_enAbledCharIdx @0xa1614` array the OK key indexes by caret.
 */
/** @this {any} */
export function charMenuRosterImpl() {
  const ids = [];
  for (let id = 0; id < CHAR_ROSTER_IDS; id += 1) {
    if (getSwitchPassChar(this.game, id) !== 0) ids.push(id);
  }
  return ids;
}

/*
 * G7 — the GameMenu Character leaf roster: `GameMenu_select @0x4748c` arms
 * the leaf with `CharMenu_init(1, 0)` (mode 1) and mode 1 routes
 * `getCountEnableChar @0x40a20` past the `cmp r7,#0 / beq @0x40aa0-0x40aa4`
 * into the `_bInGame`-gated arms: in game each id 0..8 with
 * `GameData_getSwitchChar @0x3ff28 == 1` is counted AND stored
 * (`_countOnChar` + `_enAbledCharIdx @0x40ad8`), `== 2` is stored
 * UNCOUNTED (shared tail @0x40a74 via `bne @0x40ad4`); out of game the
 * same 1/2 rule reads `GameData_getSwitchListUpChar @0x3fef8` (`beq
 * @0x40ab4` into the ListUp block @0x40a54). Returns the stored ids in
 * ascending order — exactly the `_enAbledCharIdx` array the OK key
 * indexes by caret (`CharMenu_KeyPressed @0x2fc54` guards on the stored
 * total, so ==2 rows are listed, just uncounted).
 */
/** @param {any} [opts] @returns {any}
 * @this {any}
 */
export function gameMenuCharRosterImpl({ inGame = true } = {}) {
  const ids = [];
  for (let id = 0; id < CHAR_ROSTER_IDS; id += 1) {
    const v = inGame ? getSwitchChar(this.game, id) : getSwitchListUpChar(this.game, id);
    if (v === 1 || v === 2) ids.push(id);
  }
  return ids;
}

/*
 * G7 — the CharSelMenu OK key (`CharSelMenu_KeyPressed @0x2ff7c` confirm
 * @0x2ffdc): `r0 = _enAbledCharIdx[caret]`, `bl GameData_setUseChar @0x400c0`
 * (`strb r0,[_useData,#3]`), tail `b ItemPop_setUseItemMode @0x5888c` which
 * re-arms the item cursor from the SAME `_useData` {type,slot} — picking a
 * CHARACTER keeps the equipped item and makes subsequent item-use (and the
 * cond-6 gates reading `_useData+3`) run as that character. Native reaches
 * this menu only while an item is selected for use (`ItemPop_select` case 1
 * @0x58910 opens it for multi-char items), so the facade requires an armed
 * use cursor (`useData[0] >= 0`) and a roster-gated actor id
 * (`getCountEnableChar` mode 0 / `_switchPassCharIdx`, i.e. some reachable
 * op22 wrote it). Requires room idle.
 */
/** @param {any} charId @returns {any}
 * @this {any}
 */
export function charMenuSelectImpl(charId) {
  this.throwIfBlocked();
  if (this.wait !== null || this.funcQueue.length > 0) {
    throw new PackError('ROP2_VM', `charMenuSelect: room busy (wait=${this.wait})`);
  }
  if (!Number.isInteger(charId) || charId < 0 || charId >= CHAR_ROSTER_IDS) {
    throw new RangeError(`charMenuSelect: char id ${String(charId)} outside 0..${CHAR_ROSTER_IDS - 1}`);
  }
  if (!(Number.isInteger(this.game.useData?.[0]) && this.game.useData[0] >= 0)) {
    throw new PackError('ROP2_VM', 'charMenuSelect: no item selected for use (CharSelMenu opens only from ItemPop case 1 @0x58910)');
  }
  if (!this.charMenuRoster().includes(charId)) {
    throw new RangeError(`charMenuSelect: char ${charId} is not roster-enabled (no op22 @0x3ec30 write for it)`);
  }
  this.game.useDataChar = charId;
  this.effects.push({ type: 'useChar', mapId: this.mapId, charId, via: 'charMenu' });
  return this.snapshot();
}

/*
 * RoP2 choices (op64/65) are not RoP1 quest-gated picks: the native OK-key
 * handler `EventMgr_KeyPressed @0x3d29c` (confirm branch @0x3d3a0) reads the
 * ACTIVE select's id operand and calls
 * `GameData_setSelectSwitch(selectId, 1)` @0x406f8 — the per-choice id
 * trailing operand (select.selectIds[index]; corpus pairing verified for
 * scenes 0/1/2/3/8/19/38/46/49/57/67/85/92/93/95/96/108/122/126). Nothing
 * else is written: no quest bit, no index into a companion slot. Override
 * the RoP1 base (which commits `setSwitchQuest`).
 */
/** @param {any} index @param {any} [expectedId] @param {any} [via] @returns {any}
 * @this {any}
 */
export function beginSelectConfirmImpl(index, expectedId = undefined, via = {}) {
  this.throwIfBlocked();
  if (this.skipping) return this.snapshot();
  if (this.wait !== 'select' || this.select === null) {
    throw new PackError('ROP2_VM', `beginSelectConfirm: not waiting for selection (wait=${this.wait})`);
  }
  if (expectedId !== undefined && expectedId !== null && expectedId !== this.select.id) {
    throw new PackError('ROP2_VM', `beginSelectConfirm: stale choice id ${String(expectedId)} (live ${String(this.select.id)})`);
  }
  if (this.select.confirmed === true) throw new PackError('ROP2_VM', 'beginSelectConfirm: choice already confirmed');
  if (!Number.isInteger(index) || index < 0 || index >= this.select.options.length) {
    throw new RangeError(`beginSelectConfirm: index ${index} out of range for ${this.select.options.length} options`);
  }
  // RoP2: the chosen option's trailing select-switch id gets set to 1
  // (bit-packed bank; a later selectSwitchEq predicate / op76 reads it).
  const selectId = this.select.selectIds?.[index] ?? null;
  if (selectId !== null) setSwitchSelect(this.game, selectId, 1);
  this.effects.push({
    type: 'selectResult', mapId: this.mapId, index,
    switchId: selectId,
    selectId: this.select.id, gen: this.select.gen ?? null,
  });
  this.select.selected = index;
  this.select.confirmed = true;
  this.select.confirmedIndex = index;
  this.select.questId = null;
  // The OK key sets SEL+0x1c = 1 (@0x3d3cc) — the close fade starts at
  // phase 1 and runs to 8 on alternate frames (advanceGameTime owns the
  // drain; respondSelect's synchronous finish still short-circuits it for
  // the legacy QA seams).
  this.select.closePhase = 1;
  this.select.fadeTail = false; // the key lands between frames: no drawn phase yet
  // Both commits end in `b EventMgr_keyPressedInTextBox` (@0x3d3dc key,
  // @0x3d770 expiry): the select BODY box takes the same OK — it types out,
  // turns a page, or closes (initTextBox, which also zeroes MainFrame[0]
  // @0x3a408-0x3a410). The body box lives in the host (boot.js).
  // A tap commit (via.touch) is serviced mid-frame, after this frame's MainFrame_Process
  // step (timerCB @0x68c80 -> EventMgr_Render @0x3fcb8): the boot's initTextBox zero must
  // survive tick()'s head step (see stepMainFrame).
  if (typeof this.onSelectCommitKey === 'function') this.onSelectCommitKey(via);
  return this.snapshot();
}

/*
 * RoP2 minigame resolution — `MiniGame_ExitMiniGame @0x67ee8`. Overrides the
 * RoP1 base (which uses the 7-entry `MINIGAME_SUCCESS_FLAGS`/id≤6/id3-never
 * table). RoP2 has 10 slots whose verdict sets its OWN event bit from the
 * byte-verified SUC/FAIL tables of the FROZEN
 * `src/game/rop2/minigames/contract.js` (exitSwitch):
 *   - outcome 'success' → setSwitchEvent(SUC[slot], 1) UNCONDITIONALLY;
 *   - outcome 'failure' → setSwitchEvent(FAIL[slot], 1) unless the entry is
 *     0xFF (the puzzle's CLR exit is exactly this: a failure verdict whose
 *     FAIL[7] = 0xFF latches no bit);
 *   - 'return'/'timeout' are NOT contract outcomes — legacy 'return' picks
 *     must be mapped to 'failure' by the pump before calling in.
 * Then the ORIGIN room reloads through its entry (the room we came from stays
 * live, `_mapToLoad == _curMapNum`), old tail discarded, never auto-succeeded.
 */
/** @param {any} pack @returns {any}
 * @this {any}
 */
export function resolveMinigameImpl(pack) {
  this.throwIfBlocked();
  if (this.wait !== 'minigame' || this.pendingRequest === null || this.pendingRequest.type !== 'minigame') {
    throw new PackError('ROP2_VM', `resolveMinigame: not waiting for minigame (wait=${this.wait})`);
  }
  if (pack === null || typeof pack !== 'object') {
    throw new TypeError('resolveMinigame: pack { id, outcome } is required');
  }
  const slot = this.pendingRequest.slot;
  if (!Number.isInteger(pack.id) || pack.id !== slot) {
    throw new RangeError(`resolveMinigame: pack id ${String(pack?.id)} does not match pending slot ${String(slot)}`);
  }
  if (!Number.isInteger(slot) || slot < 0 || slot > 9) {
    throw new RangeError(`resolveMinigame: unsupported minigame slot ${slot}`);
  }
  const outcome = pack.outcome;
  // The frozen contract's outcome vocabulary: 'return' is NOT a native
  // outcome (the puzzle's CLR is a real ExitMiniGame(0) whose FAIL[7] entry
  // is 0xFF, so it latches no bit — it must be reported as 'failure'), and
  // 'timeout' self-resolves inside the family. Hosts/pumps that still carry
  // a legacy 'return' pick must map it to 'failure' BEFORE calling in.
  if (!ROP2_MG_OUTCOMES.includes(outcome)) {
    throw new RangeError(`resolveMinigame: unsupported outcome ${String(outcome)} (contract: ${ROP2_MG_OUTCOMES.join('|')}; 'return' maps to 'failure')`);
  }
  const originMap = this.mapId;
  const verdict = outcome === 'success' ? 1 : 0; // MiniGame_ExitMiniGame r0
  const { bit: flag, set: settable } = exitSwitch(slot, verdict !== 0);
  if (settable && flag !== null && Number.isInteger(flag)) setSwitchEvent(this.game, flag, 1);
  this.pendingRequest = null;
  this.minigameSlot = null;
  this.minigameBackImgIdx = null;
  this.effects.push({ type: 'minigameResult', mapId: originMap, minigameId: slot, slot, outcome, flagSet: flag === null || !settable ? null : flag, originMap });
  this.pauseGameTimer(true); // MiniGame_ExitMiniGame @0x67f24 TimerPause(1)
  // S21-06: MiniGame_ExitMiniGame @0x67f34-0x67f48 copies _curMapNum into
  // _mapToLoad and installs LoadFrame_setLoadWhat(4) @0x5b598 before
  // MiniGame_Finalize @0x67f50. Reloading originMap runs on the NEXT
  // callback in LoadFrame_Process @0x5b6f8 (arm 4 @0x5b7dc -> changeLoadRes).
  this.wait = 'loader';
  this.pendingLoader = { kind: 4, targetMapId: originMap, originMapId: originMap, reason: 'minigame-exit' };
  this.effects.push({ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...this.pendingLoader });
  return this.snapshot();
}

/*
 * `GameFrame_freeGameOver @0x43710`: game-over ids 3..9 ('끝나버린 시간',
 * the timer family) take the TIME-RESET path instead of RoP1's kind table:
 * `GameFrame_initTimeGameOver @0x435ec` clears setSwitchNpc[0..0x13] and
 * setSwitchDoor[0..9] for map slots 7..15, event bits 88..185 and 51..64,
 * removes item types 16..51 and finally TimerOff; then `_mapToLoad := 15`
 * + loader 4 (an ordinary scene re-entry). Event bit 44 (the expiry flag)
 * sits OUTSIDE both cleared ranges — deliberately surviving, write-only.
 *
 * Every other op15 id takes the native else-arm (`bhi skip @0x4376c` over
 * the wipe/loader sequence to the plain `pop` return @0x4378c): no wipe,
 * no loader call, no halt. The modal dismissal already wrote state 4
 * (`strb #4,[em+0x45c] @0x45aec`) and restored the EventMgr handlers
 * (`EventMgr_OnMsgEvent @0x39b9c`), and state 4 runs exactly one black
 * frame (limit 0 @0x43a50) before the teardown — so control returns to
 * the script exactly after op15 (`entry.pc` already advanced past it in
 * `execute`), the same-chunk tail the port resumes with `wait=null` +
 * `pump()` (the RoP3 `resolveCredits` / RoP4 `resolveGameOver` shape).
 * Pack 1's kind0..3 table (`super.resolveGameOver()`) NEVER applies here.
 */
/** @this {any} */
export function resolveGameOverImpl() {
  this.throwIfBlocked();
  if (this.wait !== 'gameover' || this.pendingRequest === null || this.pendingRequest.type !== 'gameover') {
    throw new PackError('ROP2_VM', `resolveGameOver: not waiting for game over (wait=${this.wait})`);
  }
  const id = this.pendingRequest.id;
  const resetIds = this.gamePack?.timer?.timeResetGameOverIds ?? [];
  if (Number.isInteger(id) && resetIds.includes(id)) {
    this._applyRoP2TimeGameOverReset();
    this.playTimePaused = false;
    this.pendingRequest = null;
    this.effects.push({ type: 'gameoverResolve', mapId: this.mapId, gameOverId: id, via: 'timeReset' });
    this.enterMap(this.gamePack.timer.timeResetMap);
    return this.snapshot();
  }
  this.pendingRequest = null;
  this.effects.push({ type: 'gameoverResolve', mapId: this.mapId, gameOverId: id, via: 'script-resume' });
  this.wait = null;
  this.pump();
  return this.snapshot();
}

/** @this {any} */
export function _applyRoP2TimeGameOverResetImpl() {
  const g = this.game;
  // @0x435f0-0x43638: setSwitchNpc(row 0..0x13, 0, m = 7..15) — straight
  // into the raw bank (round-2 item 3): rows getMapSwitchNpc(m) + 0..19,
  // i.e. the backdrop slots 7..15 whichever scenes draw on them.
  for (let m = 7; m <= 15; m += 1) {
    const base = mapNpcSwitchSlot(m) * NPC_ROWS_PER_MAP;
    for (let i = 0; i <= 0x13; i += 1) setSwitchNpcRow(g, base + i, 0);
  }
  for (let map = 7; map <= 15; map += 1) {
    const base = mapDoorSwitchBase(map);
    for (let i = 0; i <= 9; i += 1) {
      if (base + i < DOOR_SWITCH_BITS) setSwitchDoor(g, base + i, 0);
    }
  }
  for (let bit = 88; bit <= 185; bit += 1) setSwitchEvent(g, bit, 0);
  for (let bit = 51; bit <= 64; bit += 1) setSwitchEvent(g, bit, 0);
  // @0x436e0-0x43704: r0 is loaded from the PRE-decrement r4, so the
  // Item_removeItemIndex @0x57110 arguments run 51, 50, ..., 16 (the loop
  // exits when the decremented r4 reaches 15) — item TYPES 16..51.
  g.itemSlots = g.itemSlots.filter(/** @param {any} type @returns {any} */ (type) => !isRoP2TimeResetItem(type));
  if (Array.isArray(g.pendingBagPickups) && g.pendingBagPickups.length > 0) {
    const kept = g.pendingBagPickups.filter(/** @param {any} entry @returns {any} */ (entry) => !isRoP2TimeResetItem(entry?.itemId));
    if (kept.length !== g.pendingBagPickups.length
      && applyRoP2Patch(this.patchPolicy, 'ROP2-B18', 'GameFrame_freeGameOver:filter-pending-ch2-items', {
        mapId: this.mapId,
        removed: g.pendingBagPickups.length - kept.length,
      })) {
      g.pendingBagPickups = kept;
    }
  }
  this._timerOffRoP2();
}

/*
 * `EventMgr_freeStaff @0x3b844`: Text_unloadText(5) + writes 0 to
 * `_eventManager[0x4b4]`, freeing the slot-26 staff-roll wait parked by
 * op26 (`EventMgr_onFunctions` case 26 @0x3ef8c → `EventMgr_loadStaff
 * @0x3baa4`, busy while `em[0x4b4] != 0` per `EventMgr_tickMovie` case 26
 * @0x3df10). The interpreter resumes the SAME chunk tail: clear the park
 * and keep pumping (the host fires this when its roll reaches the native
 * threshold `floor((16L+395)/3)` @0x3bb44-0x3bb54).
 */
/** @this {any} */
export function resolveCreditsImpl() {
  this.throwIfBlocked();
  if (this.wait !== 'credits' || this.pendingRequest === null || this.pendingRequest.type !== 'credits') {
    throw new PackError('ROP2_VM', `resolveCredits: not waiting for the staff roll (wait=${this.wait})`);
  }
  this.pendingRequest = null;
  this.effects.push({ type: 'creditsResolve', mapId: this.mapId, via: 'rop2-freestaff' });
  this.wait = null;
  this.pump();
  return this.snapshot();
}

/*
 * G5 — the RoP2 item COMBINE (quick-menu merge success).
 * Native chain: `QuickMenu_MergeKey @0x6f99c` confirm @0x6fadc/@0x6fb40 ->
 * `ItemPop_processItemMerge @0x57f4c` (r1=1 QuickMenu mode): matches the
 * partner type against the candidate table built from the HELD item's mix
 * bytes (`ItemPop_setMergedItem @0x57300`, fed by `QuickMenu_setState
 * @0x6eea4@0x6efa0` from `CSV_getByte(2, heldType, s+2)`), removes BOTH
 * inputs (`Item_removeItem @0x56fd4` @0x5804c/@0x58064), inserts result0
 * then result1 (`Item_insertItem @0x56eb4` @0x5807c/@0x5809c — the -1
 * sentinel rows are skipped per @0x58068/@0x5808c), and in QuickMenu mode
 * @0x580bc-@0x580c8 tail-calls `QuickMenu_MergeDisasmSuc @0x6f6f0` with
 * result1 (falling back to result0 when result1 is the -1 sentinel):
 * `Item_getItemSlotNum @0x571d8` -> `Item_getItem @0x56f04` ->
 * @0x6f728 `Cursor_setItemCursor @0x30280` (tail via `Cursor_changeItem
 * @0x31198 -> GameData_changeUseItem @0x4202c`, `strh type,[_useData]`) —
 * the RESULT type arms the item cursor: type -> [cursor+0x16], slot ->
 * [cursor+0x18], mode byte [cursor+0x12] := 1; BLOCKERS.md showed merged types
 * 29/101/133-136 exist nowhere else. `recipe` is the byte-verified
 * content.json row {id,in0,in1,result0,result1} supplied by the host (the
 * session stays data-free); `slotHeld` is the merge-held (cursor/equipped)
 * slot, `recipe.heldMix` (optional) the held item's 3 s8 mix bytes — when
 * given the recipe row must appear in it, the native candidate-table
 * legality (a row no mix byte lists, e.g. recipe 27/133, is menu-dead).
 * Requires room idle.
 */
/** @param {any} slotHeld @param {any} slotPartner @param {any} recipe @returns {any}
 * @this {any}
 */
export function combineSlotsImpl(slotHeld, slotPartner, recipe) {
  const { typeHeld, typePartner } = this._combineSlotsValidate(slotHeld, slotPartner, recipe);
  this._combineSlotsCheckRecipe(recipe, typeHeld, typePartner);
  const { results, merged } = this._combineSlotsResults(recipe);
  const slots = this.game.itemSlots;
  // U4 — `Item_removeItem @0x56fd4` x2 (@0x5804c/@0x58064): EACH input is
  // consumed by a TYPE scan (first instance of the held type, then first
  // instance of the partner type), never by slot index. (Value-multisets
  // coincide with slot-exact removal — both drop one of each input type —
  // so all 3043 frozen banks are unchanged; this mirrors WHICH copy the
  // native frees.)
  const kept = [...slots];
  const dropFirstOfType = /** @param {any} t @returns {any} */ (t) => {
    const i = kept.indexOf(t);
    if (i >= 0) kept.splice(i, 1);
  };
  dropFirstOfType(typeHeld);
  dropFirstOfType(typePartner);
  const probe = { itemSlots: kept };
  // Native inserts result0 first (@0x5807c, the [6]-column row) and result1
  // second (@0x5809c, the [12]-column row) — each behind its own != -1
  // guard (@0x57fec result0 flag -> [sp,#4] @0x57ffc, r3 read back @0x58068;
  // result1 flag r7 @0x5808c). The earlier pass read the +6/+12 columns the
  // other way round and reversed the pair; the byte order is fixed here.
  for (const t of results) {
    if (!insertItemRoP2(probe, t & 0xff)) throw new PackError('ROP2_VM', 'combineSlots: inventory full');
  }
  this.game.itemSlots = probe.itemSlots;
  // Native tail `QuickMenu_MergeDisasmSuc @0x6f6f0 -> Cursor_changeItem
  // @0x31198 -> GameData_changeUseItem @0x4202c`: `strh type,[_useData]`,
  // then the arm guard is `cmn r0,#1` = TYPE !== -1 (NOT !== 0 — item type
  // 0 is arming, the old guard dropped it). Cursor_setItemCursor arms the
  // cursor (slot -> [cursor,#0x18], type -> [cursor,#0x16], mode ->
  // [cursor,#0x12] := 1) and the use-data write lands in useData[0]/[1].
  this._armMergedItemCursor(merged, 'merge');
  this.effects.push({
    type: 'combine', mapId: this.mapId, recipeId: recipe.id,
    consumed: [typeHeld, typePartner], result: merged,
  });
  return this.snapshot();
}

/** @param {any} slotHeld @param {any} slotPartner @param {any} recipe @returns {any}
 * @this {any}
 */
export function _combineSlotsValidateImpl(slotHeld, slotPartner, recipe) {
  this.throwIfBlocked();
  if (this.wait !== null || this.funcQueue.length > 0) {
    throw new PackError('ROP2_VM', `combineSlots: room busy (wait=${this.wait})`);
  }
  if (!Number.isInteger(slotHeld) || !Number.isInteger(slotPartner) || slotHeld === slotPartner) {
    throw new RangeError(`combineSlots: two distinct slots required, got ${slotHeld},${slotPartner}`);
  }
  if (!recipe || !Number.isInteger(recipe.id) || !Number.isInteger(recipe.in0) || !Number.isInteger(recipe.in1)) {
    throw new TypeError('combineSlots: recipe row {id,in0,in1,result0} is required');
  }
  const slots = this.game.itemSlots;
  const typeHeld = slots[slotHeld];
  const typePartner = slots[slotPartner];
  if (!Number.isInteger(typeHeld) || !Number.isInteger(typePartner)) {
    throw new RangeError(`combineSlots: empty slot (${slotHeld}=${String(typeHeld)}, ${slotPartner}=${String(typePartner)})`);
  }
  return { typeHeld, typePartner };
}

/** @param {any} recipe @param {any} typeHeld @param {any} typePartner @returns {any}
 * @this {any}
 */
export function _combineSlotsCheckRecipeImpl(recipe, typeHeld, typePartner) {
  // U1 — HELD-single-sided lookup exactly as the table is read. The native
  // candidate table is built from the HELD item's mix bytes ONLY
  // (`ItemPop_setMergedItem @0x57300` loops 3x `CSV_getByte(2,heldType,i+2)`;
  // partner = `getMixedOtherIdx(row,held)` per spec-content). When the host
  // carries that table (`heldMix`, as boot routeMix / the frozen replays /
  // the hub chain always do) the row must be listed AND the pair must match
  // as a set (either order: both items of a live row list it, e.g. recipe 4
  // held 28 + partner 27). Off-menu facades carry no table (the session
  // stays data-free) and fail closed on ORDER: held === in0 first.
  if (recipe.heldMix !== undefined && recipe.heldMix !== null && !Array.isArray(recipe.heldMix)) {
    throw new TypeError('combineSlots: heldMix must be an array of mix bytes');
  }
  if (Array.isArray(recipe.heldMix)) {
    const pairSet = (typeHeld === recipe.in0 && typePartner === recipe.in1)
      || (typeHeld === recipe.in1 && typePartner === recipe.in0);
    if (!pairSet) {
      throw new PackError('ROP2_VM', `combineSlots: recipe ${recipe.id} expects ${recipe.in0}+${recipe.in1}, got ${typeHeld}+${typePartner}`);
    }
    if (!recipe.heldMix.includes(recipe.id)) {
      throw new PackError('ROP2_VM', `combineSlots: recipe ${recipe.id} is not in the held item's mix bytes (menu-dead)`);
    }
  } else if (!(typeHeld === recipe.in0 && typePartner === recipe.in1)) {
    throw new PackError('ROP2_VM', `combineSlots: recipe ${recipe.id} expects ${recipe.in0}+${recipe.in1}, got ${typeHeld}+${typePartner}`);
  }
}

/** @param {any} recipe @returns {any}
 * @this {any}
 */
export function _combineSlotsResultsImpl(recipe) {
  const results = [];
  if (Number.isInteger(recipe.result0) && recipe.result0 >= 0) results.push(recipe.result0);
  if (recipe.result1 !== undefined && recipe.result1 !== null) {
    if (Number.isInteger(recipe.result1) && recipe.result1 >= 0) results.push(recipe.result1);
  }
  // @0x580bc `cmp r7,#0 / moveq r6,r8`: the QUICKMENU arm prefers result1
  // and falls back to result0. The full word chain, re-decoded this pass:
  // `ItemData_getMixedResultIdx @0x56ab4` reads CSV table 3 at COLUMN r1+4
  // and the framing base is +2 (every getter: col = byte+2), so r1=0 ->
  // byte 2 = recipe.result0 and r1=1 -> byte 3 = recipe.result1;
  // setMergedItem stores them at _itemMergeIdx[+6/8/10] and [+12/14/16];
  // processItemMerge @0x57fe0 keeps the [6] column in r8 (first insert
  // @0x5807c, notify @0x58084) and @0x57fe4 the [12] column in r6/sl —
  // r6 is what reaches MergeDisasmSuc unless it is the -1 sentinel.
  const merged = Number.isInteger(recipe.result1) && recipe.result1 >= 0
    ? recipe.result1
    : (Number.isInteger(recipe.result0) && recipe.result0 >= 0 ? recipe.result0 : -1);
  // Raw CSV bytes are u8 (134 = 오렌지 리더기); the inventory stores the
  // s8 byte (insertItemRoP2) while `_useData[0]` keeps the u8 low byte that
  // cond 11 (`useItemEq`) compares.
  for (const t of results) {
    if (t > 255) throw new RangeError(`combineSlots: invalid result type ${String(t)}`);
  }
  return { results, merged };
}

/** @param {any} armed @param {any} via @returns {any}
 * @this {any}
 */
export function _armMergedItemCursorImpl(armed, via) {
  if (armed === -1) return;
  const armedSlot = this.game.itemSlots.findIndex(/** @param {any} t @returns {any} */ (t) => (t & 0xff) === (armed & 0xff));
  this.game.useData = [armed, armedSlot, this.game.useData?.[2] ?? -1];
  // U2: re-home the item-use actor on the hero unless the post-insert
  // bag holds exactly one item (the GameData_changeUseItem count guard).
  if (this.game.itemSlots.length !== 1) {
    this.game.useDataChar = Number.isInteger(this.game.heroChar) ? this.game.heroChar : 0;
  }
  this.setItemCursor(armed, this.game.useDataChar);
  this.effects.push({ type: 'cursorType', mapId: this.mapId, cursorType: 1, via });
}


/*
 * G5 — the RoP2 item DISASSEMBLE (quick-menu disassemble success).
 * Native: `QuickMenu_Render @0x70bfc@0x70eac` (held item with `disAsm`
 * row >= 0) -> `ItemPop_processItemDisAsm @0x57e4c` (r0 = DI_4 row, r1 =
 * item type, r2 = 1 QuickMenu mode): `ItemData_getCountDisAsm @0x56b74`
 * counts the row's non-negative outputs (cols 2..4 of CSV table 4,
 * `ItemData_getItemIdxDisAsm @0x56b54`, max 3), removes the parent item
 * (`Item_removeItem @0x56fd4` @0x57e80), inserts every output in k order
 * (`Item_insertItem @0x56eb4` loop @0x57e90-@0x57ebc), and because mode!=0
 * branches @0x57ec4 -> @0x57f34 with r5 = the LAST output:
 * `QuickMenu_MergeDisasmSuc @0x6f6f0` -> @0x6f728 `Cursor_setItemCursor
 * @0x30280` — the disassembled item arms the cursor exactly like the merge
 * tail. This is the ONLY writer for item 11 (손잡이 막대, the scene-2 hub
 * door key): DI_4 row 0 turns item 10 (작은 상자, op31-given by 2/F42/
 * 2/F43) into 11. `row` is the byte-verified content.json disassembly row
 * {id,parentItem,outputs} plus the item's `itemDisAsm` byte supplied by
 * the host (the session stays data-free). Requires room idle.
 */
/** @param {any} slot @param {any} row @returns {any}
 * @this {any}
 */
export function disassembleSlotImpl(slot, row) {
  const { type, outputs } = this._disassembleSlotValidate(slot, row);
  const slots = this.game.itemSlots;
  // U4 — the parent is consumed by TYPE scan (`Item_removeItem @0x56fd4`
  // @0x57e80), never by slot index (value-identical; mirrors the native).
  const kept = [...slots];
  const dropAt = kept.indexOf(type);
  if (dropAt >= 0) kept.splice(dropAt, 1);
  const probe = { itemSlots: kept };
  for (const t of outputs) {
    if (!insertItemRoP2(probe, t & 0xff)) throw new PackError('ROP2_VM', 'disassembleSlot: inventory full');
  }
  this.game.itemSlots = probe.itemSlots;
  const armed = outputs[outputs.length - 1]; // @0x57f34 r5 = last inserted output
  // Same native tail as combineSlots: `QuickMenu_MergeDisasmSuc @0x6f6f0 ->
  // Cursor_changeItem @0x31198 -> GameData_changeUseItem @0x4202c`
  // (`strh type,[_useData]`); the guard is `cmn r0,#1` = ARMED !== -1
  // (NOT !== 0 — a type-0 result arms), the cursor mode byte is the
  // CONSTANT 1 (type -> [cursor,#0x16], slot -> [cursor,#0x18]).
  this._armMergedItemCursor(armed, 'disasm');
  this.effects.push({
    type: 'disassemble', mapId: this.mapId, disasmId: row.id,
    consumed: type, outputs: [...outputs],
  });
  // U9 — the @0x57ec8 notify tail (`ItemMenu_setNotifyItem` +
  // `EventMgr_setEvtPopup` + `SM_PlayEff`): journalled as popup + sound.
  // Passive (no park): the QuickMenu success keeps the facade sequential —
  // sibling suites drive back-to-back disassembles with no dismiss between.
  this.effects.push({ type: 'sound', mapId: this.mapId, a: 0, b: 0 });
  this.effects.push({ type: 'popup', mapId: this.mapId, popupType: 0, itemId: armed });
  return this.snapshot();
}

/** @param {any} slot @param {any} row @returns {any}
 * @this {any}
 */
export function _disassembleSlotValidateImpl(slot, row) {
  this.throwIfBlocked();
  if (this.wait !== null || this.funcQueue.length > 0) {
    throw new PackError('ROP2_VM', `disassembleSlot: room busy (wait=${this.wait})`);
  }
  if (!Number.isInteger(slot) || slot < 0) {
    throw new RangeError(`disassembleSlot: bad slot ${String(slot)}`);
  }
  if (!row || !Number.isInteger(row.id) || row.id < 0 || !Array.isArray(row.outputs)) {
    throw new TypeError('disassembleSlot: disasm row {id,parentItem,outputs} is required');
  }
  const slots = this.game.itemSlots;
  const type = slots[slot];
  if (!Number.isInteger(type)) {
    throw new RangeError(`disassembleSlot: empty slot ${slot}`);
  }
  if (row.parentItem !== undefined && row.parentItem !== null && row.parentItem !== type) {
    throw new PackError('ROP2_VM', `disassembleSlot: row ${row.id} belongs to item ${row.parentItem}, not ${type}`);
  }
  if (row.itemDisAsm !== undefined && row.itemDisAsm !== null && row.itemDisAsm !== row.id) {
    throw new PackError('ROP2_VM', `disassembleSlot: item ${type} disAsm byte is ${row.itemDisAsm}, not row ${row.id}`);
  }
  const outputs = row.outputs
    .filter(/** @param {any} o @returns {any} */ (o) => Number.isInteger(o) && o >= -128 && o <= 255)
    .map(/** @param {any} o @returns {any} */ (o) => o & 0xff); // U3 — result bytes are s8 (`CSV_getByte` ldrsb):
    // catalogue items 133..136 arrive either as u8 or as s8-negatives and
    // are valid outputs; `Item_insertItem @0x56eb4` takes the u8 mask.
  if (outputs.length === 0 || outputs.length > 3) {
    throw new RangeError(`disassembleSlot: row ${row.id} has ${outputs.length} outputs (native counts 1..3)`);
  }
  return { type, outputs };
}
