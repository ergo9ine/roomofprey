// @ts-check
/** GAME-PACK 2 (RoP2) collection-reward module — PURE (no DOM / storage / render).
 *
 * Closes the "collection menu is an unwired seam" gap proven in
 * `.analysis/rop2/spec-port/_cond11-provenance.md`: reaching the full keyword /
 * profile / ending collection grants three key items (키워드 130 / 프로필 131 /
 * 엔딩 열쇠 132) that arm twelve condition-code-11 (`useItemEq`) arms and three
 * condition-code-4 (`haveItem`) arms — and thereby the `op46` bonus-scene
 * transitions at scenes 49/C2, 58/C2, 81/C2 and 115/C2 (all roomId 19, the
 * 3층 계단방) into scenes 150 / 126 / 141. None of that is reachable unless the
 * grant runs, and the port never ran it.
 *
 * Everything here is reproduced from the guest ARM in
 * `libroomofprey2.arm32`; every branch cites a symbol + hex address.
 *
 * ── Collection_checkCompPercent 0x740ec ────────────────────────────────────
 * Computes ONE percentage and (re)arms three pending-reward flags. It NEVER
 * inserts an item (that is Collection_Proc). Percent (`strb r2,[r1]` 0x74160):
 *
 *   compPercent = (100 * (getOpenEndCnt 0x40234
 *                       + getOpenProfileAllCnt 0x402c0
 *                       + getCountAllOpenKeyword 0x4019c)) / 285
 *
 * with the divide-by-285 done by the smull magic 0xffffa508/rounding `asr #8`
 * 0x74134-0x7415c (verified: floor(100*total/285)). 285 = 30 + 90 + 165 is the
 * sum of the three totals. The three getters count, per bank:
 *   endings   0x40234 — LSB-first 1-bit rows, ids 0..29 (cmp #0x1e) of the
 *             persistent _switchEnd bank;  a set bit is "opened".
 *   profiles  0x402c0 — MSB-first 2-bit rows, ids 0..89 (cmp #0x5a0000) of
 *             _switchProfile;               any non-zero row is "opened".
 *   keywords  0x4019c — MSB-first 2-bit rows, ids 0..164 (cmp #0xa50000) of
 *             _switchKeyword;               any non-zero row is "opened".
 *
 * The three reward gates (each once, via the _switchColl bits):
 *   0x7415c cmp r3(=endCnt), #0x1e  → beq 0x74260: getCollSwitch(2); if 0 the
 *            ending-pending flag is armed (r5=1).
 *   0x7416c cmp r6(=profileCnt<<16), #0x5a0000 → beq 0x74278: getCollSwitch(1);
 *            if 0 the profile-pending flag is armed (r6=1).
 *   0x7417c cmp r7(=keywordCnt<<16), #0xa50000 → beq 0x74248: getCollSwitch(0);
 *            if 0 the keyword-pending flag is armed (r3=1).
 * So `GameData_getCollSwitch 0x40600` bit idx (0=keyword,1=profile,2=ending)
 * is the once-per-run gate: the flag only arms while its bit is still clear.
 *
 * ── Collection_Proc 0x7491c (the only inserter) ────────────────────────────
 * A per-frame handler of the Collection screen (its siblings are OnMsgOpen
 * 0x742b8 / Render 0x744c0 / KeyPressed 0x751e0 / checkTouchPoint 0x73ba4 /
 * freeRes 0x7408c / select 0x7442c — a full interactive surface, and the
 * title menu reaches it via the 'collection' target). When its state byte is 0
 * it consumes the pending flags in this order and, for each armed flag, does
 * `Item_insertItem 0x56eb4` and THEN `GameData_setCollSwitch(idx,1)`:
 *   0x749a8 insert 0x84 (132) → setCollSwitch(2)   (ending)
 *   0x749d4 insert 0x83 (131) → setCollSwitch(1)   (profile)
 *   0x749f8 insert 0x82 (130) → setCollSwitch(0)   (keyword)
 * The collSwitch bit is set unconditionally after the insert attempt (native
 * cannot un-arm), which is what makes each grant fire exactly once.
 *
 * Native therefore DELIVERS the key when the Collection screen runs its Proc,
 * and only PASSIVELY ARMS the pending flag during GameData_SaveGame (which
 * calls checkCompPercent(0) 0x41830). The port has no wired Collection screen
 * (app.js throws "collection ... belong to the secondary-menu job"), so this
 * module folds the native two-phase (arm → Proc-insert) into one callable,
 * faithful step: recompute percent, gate each threshold on its _switchColl bit,
 * and insert the key through the port's own item path. No rendering surface is
 * invented; only the grant logic lives here (see the report for the app.js
 * seam the wiring job must drive it from).
 *
 * The insert mirrors `insertItemRoP2` (vm-rop2.js:136, itself `Item_insertItem
 * 0x56eb4`: `and r4,r4,#0xff` then the s8 store) — the module cannot import the
 * VM's private helper, so it reproduces its exact behaviour against `game`.
 *
 * ── _switchColl / save codec ────────────────────────────────────────────────
 * `GameData_getCollSwitch 0x40600` = `(bank[idx>>3] >> (idx - 8*(idx>>3))) & 1`;
 * `GameData_setCollSwitch 0x40648` sets/clears that bit. The port carries one
 * u8 (`game.collSwitch`, save record "ia" byte 0x18 — see saves.js offset 0x18 /
 * `GameData_SaveItemData 0x40d34`), so with idx ∈ {0,1,2} the byte accessor
 * reduces to bit idx of the single u8, and getCollSwitch/setCollSwitch below
 * are that reduction. It is the SAME byte `Item_removeAllExceptCollItem 0x57074`
 * (keep-test `(u16)(type-0x82) <= 2`, i.e. exactly 130/131/132) survives a
 * Restart beside; the codec already round-trips it (commit e3c53e8).
 *
 * Pure: no DOM, no storage, no rendering. Drivable headlessly by a test and
 * callable by the VM/host through `src/ui/rop2/host/collection.js`.
 */
import { getSwitchKeyword, setSwitchKeyword } from '../../../platform/classic/state.js';
import { getSwitchProfile, setSwitchProfile, ROP2_ITEM_SLOT_COUNT } from '../domain/state.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../domain/patches/policy.js';

/**
 * @typedef {ReturnType<typeof resolveRoP2PatchPolicy>} Rop2Policy
 * @typedef {{ kind: string, total: number, bit: number, item: number }} Rop2CollectionReward
 * @typedef {{ endCnt: number, profileCnt: number, keywordCnt: number }} Rop2CollectionCounts
 * @typedef {{ itemSlots: number[], collSwitch: number, compPercent: number, endings?: ReadonlyArray<number> | number[], [key: string]: any }} Rop2CollectionGame
 * @typedef {{ kind: string, type: number, bit: number, inserted: boolean }} Rop2GrantedRecord
 * @typedef {{ kind: string, type: number, bit: number }} Rop2DeferredRecord
 * @typedef {{ granted: Rop2GrantedRecord | null, collSwitch: number, deferred: Rop2DeferredRecord | null }} Rop2GrantStep
 * @typedef {{ percent: number, counts: Rop2CollectionCounts, granted: Rop2GrantedRecord[], collSwitch: number, deferred?: Rop2DeferredRecord[] }} Rop2ApplyRewardsResult
 * @typedef {{ granted: Rop2GrantedRecord | null, state: number, percent: number, counts: Rop2CollectionCounts, collSwitch: number, deferred?: Rop2DeferredRecord[] }} Rop2GrantNextResult
 * @typedef {{ cursor: number, state: number, menu: string }} Rop2SelectTarget
 */

/** Sum of the three collection totals; the percent denominator
 *  (Collection_checkCompPercent divide-by-285 magic 0x74144). */
export const COLLECTION_TOTAL = 285;

/** Native per-bank totals = the exact thresholds (cmp constants). */
export const ENDING_TOTAL = 30;   // getOpenEndCnt     @0x40234 cmp #0x1e   / gate #0x1e   @0x7415c
export const PROFILE_TOTAL = 90;  // getOpenProfileAllCnt @0x402c0 cmp #0x5a0000 / gate @0x7416c
export const KEYWORD_TOTAL = 165; // getCountAllOpenKeyword @0x4019c cmp #0xa50000 / gate @0x7417c

/** Item_insertItem 0x56eb4 constants used by Collection_Proc 0x7491c, and the
 *  _switchColl bit each one arms (getCollSwitch idx / setCollSwitch arg). */
export const COLLECTION_REWARDS = Object.freeze([
  Object.freeze({ kind: 'keyword', total: KEYWORD_TOTAL, bit: 0, item: 0x82 }), // 130
  Object.freeze({ kind: 'profile', total: PROFILE_TOTAL, bit: 1, item: 0x83 }), // 131
  Object.freeze({ kind: 'ending', total: ENDING_TOTAL, bit: 2, item: 0x84 }),   // 132
]);

/** kind → granted item type (u8 domain). */
export const COLLECTION_ITEM_TYPES = Object.freeze({ keyword: 130, profile: 131, ending: 132 });
/** granted item type → _switchColl bit. */
export const COLLECTION_ITEM_BITS = Object.freeze({ 130: 0, 131: 1, 132: 2 });

/** GameData_getCollSwitch 0x40600, reduced to the single-u8 bank (idx 0..7).
 * @param {number} collSwitch single-u8 _switchColl bank
 * @param {number} idx bit index (0..7)
 * @returns {number} bit value 0 or 1
 */
export function getCollSwitch(collSwitch, idx) {
  if (!Number.isInteger(idx) || idx < 0 || idx > 7) {
    throw new RangeError(`getCollSwitch: idx ${String(idx)} outside the byte (0..7)`);
  }
  return ((collSwitch >>> idx) & 1);
}

/** GameData_setCollSwitch 0x40648 (value===1 set, else clear), returning the
 *  new u8. `val` is truthy-tested against 1 exactly like native's `cmp r1,#1`.
 * @param {number} collSwitch single-u8 _switchColl bank
 * @param {number} idx bit index (0..7)
 * @param {number} value 1 sets the bit, else clears it
 * @returns {number} the new u8 bank
 */
export function setCollSwitch(collSwitch, idx, value) {
  if (!Number.isInteger(idx) || idx < 0 || idx > 7) {
    throw new RangeError(`setCollSwitch: idx ${String(idx)} outside the byte (0..7)`);
  }
  const byte = (Number.isInteger(collSwitch) ? collSwitch : 0) & 0xff;
  const mask = 1 << idx;
  return (value === 1 ? (byte | mask) : (byte & ~mask)) & 0xff;
}

/** `Item_insertItem 0x56eb4`'s u8-mask store (`and r4,r4,#0xff` +
 *  `strh`) + `Item_findBlankSlot` capacity, reproduced against
 *  `game.itemSlots` exactly as vm-rop2.js insertItemRoP2 does (the VM helper
 *  is module-private, so this mirrors it rather than diverging from it): the
 *  bag holds the u8 type (130/131/132 for the three keys). Returns false when
 *  the bag is full.
 * @param {Rop2CollectionGame} game live session state
 * @param {number} packedU8 item type (masked to u8)
 * @returns {boolean} false when the bag is full
 */
export function insertCollectionItem(game, packedU8) {
  if (!game || !Array.isArray(game.itemSlots)) {
    throw new TypeError('insertCollectionItem: game.itemSlots must be an array');
  }
  const type = packedU8 & 0xff;
  if (game.itemSlots.length >= ROP2_ITEM_SLOT_COUNT) return false;
  game.itemSlots.push(type);
  return true;
}

/** RoP2's live bag cap — THE VM's `ROP2_ITEM_SLOT_COUNT` (state2.js), so a
 *  collection grant can never insert where op31/op32 would not. */
export { ROP2_ITEM_SLOT_COUNT };

/** Count opened endings: LSB-first 1-bit rows, ids 0..29, matching
 *  `getOpenEndCnt 0x40234` (`ldrb [bank, id>>3] >> (id&7) & 1`). `endings` is
 *  the 4-byte persistent ending bank (profile.endings).
 * @param {ReadonlyArray<number> | number[] | null | undefined} endings ending bank bytes
 * @returns {number} opened-ending count (0..30)
 */
export function countOpenEndings(endings) {
  const bytes = (endings && typeof endings.length === 'number') ? endings : [];
  let n = 0;
  for (let id = 0; id < ENDING_TOTAL; id += 1) {
    if ((((bytes[id >> 3] ?? 0) >>> (id & 7)) & 1) === 1) n += 1;
  }
  return n;
}

/** Count opened profiles: MSB-first 2-bit rows, ids 0..89 non-zero, matching
 *  `getOpenProfileAllCnt 0x402c0` (bank `_switchProfile`, capacity 92).
 * @param {Rop2CollectionGame} game live session state
 * @returns {number} opened-profile count (0..90)
 */
export function countOpenProfiles(game) {
  let n = 0;
  for (let id = 0; id < PROFILE_TOTAL; id += 1) {
    if (getSwitchProfile(/** @type {any} */ (game), id) !== 0) n += 1;
  }
  return n;
}

/** Count opened keywords: MSB-first 2-bit rows, ids 0..164 non-zero, matching
 *  `getCountAllOpenKeyword 0x4019c` (bank `_switchKeyword`).
 * @param {Rop2CollectionGame} game live session state
 * @returns {number} opened-keyword count (0..165)
 */
export function countOpenKeywords(game) {
  let n = 0;
  for (let id = 0; id < KEYWORD_TOTAL; id += 1) {
    if (getSwitchKeyword(game, id) !== 0) n += 1;
  }
  return n;
}

/** The three bank counts from a live session state + ending bank. `endings` may
 *  be passed directly (host: saveProfileState().endings) or read from
 *  `game.endings` (test convenience).
 * @param {Rop2CollectionGame} game live session state
 * @param {object} opts
 * @param {ReadonlyArray<number>} [opts.endings] ending bank override
 * @returns {Rop2CollectionCounts} the three bank counts
 */
export function countCollections(game, { endings } = {}) {
  const endBank = endings ?? game?.endings ?? [];
  return {
    endCnt: countOpenEndings(endBank),
    profileCnt: countOpenProfiles(game),
    keywordCnt: countOpenKeywords(game),
  };
}

/** Collection_checkCompPercent percent byte: floor(100*(end+profile+keyword)/285).
 * @param {Rop2CollectionCounts} counts the three bank counts
 * @returns {number} completion percent 0..100
 */
export function computeCompPercent(counts) {
  const total = counts.endCnt + counts.profileCnt + counts.keywordCnt;
  return Math.floor((100 * total) / COLLECTION_TOTAL);
}

/** A reward is DUE when its count has reached the exact total (native uses
 *  `cmp #total; beq` — the count can never exceed the total, so reached ===
 *  equal). One short of the total is NOT due.
 * @param {Rop2CollectionReward} reward reward descriptor
 * @param {Rop2CollectionCounts} counts the three bank counts
 * @returns {boolean} true when the reward threshold is reached
 */
export function rewardDue(reward, counts) {
  const count = reward.kind === 'ending' ? counts.endCnt
    : reward.kind === 'profile' ? counts.profileCnt
      : counts.keywordCnt;
  return count >= reward.total;
}

/** The pending-reward plan for a run: which keys would arm right now (threshold
 *  reached AND its _switchColl bit still clear). Pure; mirrors checkCompPercent's
 *  three gated flags without touching state.
 * @param {Rop2CollectionCounts} counts the three bank counts
 * @param {number} collSwitch single-u8 _switchColl bank
 * @returns {Rop2CollectionReward[]} rewards armed right now
 */
export function pendingRewards(counts, collSwitch) {
  const cs = Number.isInteger(collSwitch) ? collSwitch : 0;
  return COLLECTION_REWARDS.filter((r) => rewardDue(r, counts) && getCollSwitch(cs, r.bit) === 0);
}

/**
 * @param {Rop2CollectionGame} game live session state (bag mutated)
 * @param {Rop2CollectionReward} reward reward descriptor
 * @param {number} collSwitch current _switchColl bank
 * @param {Rop2Policy} policy resolved patch policy
 * @returns {Rop2GrantStep} grant outcome for this reward
 */
function tryGrantCollectionReward(game, reward, collSwitch, policy) {
  const inserted = insertCollectionItem(game, reward.item);
  if (!inserted && applyRoP2Patch(policy, 'ROP2-B19', 'Collection_Proc:defer-full-bag-reward', {
    kind: reward.kind,
    type: reward.item,
    bit: reward.bit,
    bagLength: game.itemSlots.length,
  })) {
    return {
      granted: null,
      collSwitch,
      deferred: { kind: reward.kind, type: reward.item, bit: reward.bit },
    };
  }
  return {
    granted: { kind: reward.kind, type: reward.item, bit: reward.bit, inserted },
    collSwitch: setCollSwitch(collSwitch, reward.bit, 1),
    deferred: null,
  };
}

/**
 * Fold `Collection_checkCompPercent(1)` (recompute percent + arm pending flags)
 * and `Collection_Proc` (insert each armed key, then set its _switchColl bit)
 * into one faithful call over a live session state.
 *
 * - Recomputes `game.compPercent` (the value the save codec needs at "at"+0x0D).
 * - For each reward whose count reached its total AND whose bit is clear: insert
 *   the item through the port's item path. Under ROP2-B19 (S15-R7-01), when
 *   the 12-slot bag is full, leaves the _switchColl bit 0 and defers grant
 *   until space opens; in strict-original sets the bit unconditionally.
 *
 * Mutates `game` (itemSlots / collSwitch / compPercent) and returns
 * `{ percent, counts, granted:[{kind,type,bit,inserted}], collSwitch }`.
 * @param {Rop2CollectionGame} game live session state (mutated)
 * @param {object} opts
 * @param {ReadonlyArray<number>} [opts.endings] ending bank override
 * @param {Rop2Policy | null} [opts.policy] patch policy override
 * @param {Rop2Policy | null} [policyArg] patch policy (legacy positional form)
 * @returns {Rop2ApplyRewardsResult} folded percent/counts/grants outcome
 */
export function applyCollectionRewards(game, { endings, policy = null } = {}, policyArg = null) {
  if (!game || typeof game !== 'object' || !Array.isArray(game.itemSlots)) {
    throw new TypeError('applyCollectionRewards: game.itemSlots must be an array');
  }
  const activePolicy = resolveRoP2PatchPolicy(policy ?? policyArg);
  const counts = countCollections(game, { endings });
  const percent = computeCompPercent(counts);
  game.compPercent = percent;
  let collSwitch = Number.isInteger(game.collSwitch) ? game.collSwitch : 0;
  const granted = [];
  const deferred = [];
  for (const reward of COLLECTION_REWARDS) {
    if (!rewardDue(reward, counts)) continue;
    if (getCollSwitch(collSwitch, reward.bit) !== 0) continue;
    const step = tryGrantCollectionReward(game, reward, collSwitch, activePolicy);
    collSwitch = step.collSwitch;
    if (step.granted) granted.push(step.granted);
    if (step.deferred) deferred.push(step.deferred);
  }
  game.collSwitch = collSwitch;
  return deferred.length > 0
    ? { percent, counts, granted, collSwitch, deferred }
    : { percent, counts, granted, collSwitch };
}

/* ── Collection hub state machine (shell states, NOT the grant) ──────────
 *  `Collection_OnMsgOpen @0x742b8` (S=0 list mode, 3-row menu, percent
 *  recomputed, popupMsg(4,14,80)) / `Collection_KeyPressed @0x751e0` /
 *  `Collection_checkTouchPoint @0x73ba4` / `Collection_select @0x7442c`.
 *  Pure: no DOM, no storage, no rendering. The render geometry lives in
 *  src/render/rop2/collection.js; this is the S-byte + cursor + key routing.
 *
 *  States: 0 = section list; 1/2/3 = reward popups (icon follows STATE:
 *  1→item 132 / 2→item 131 / 3→item 130); 4 = text popup; 5 = text popup;
 *  7 = CharMenu child; 8 = KeywordMenu child; 9 = EndMenu child.
 *  Touch: S=0 → row scan (geometry in render); S=1/2/3/5 → any tap = OK
 *  synth; S=4 and S>5 → ignore. Keys: S=0 → OK (-5/0x35) select, cursor
 *  -1/-2/0x38/0x32, CLR (-16) → freeRes → StartMenu; S=1/2/3 → OK → S=4;
 *  S=5 → OK → S=0; S=4 → ignore. Select: cursor 0 → EndMenu (S=9),
 *  1 → CharMenu (S=7), 2 → KeywordMenu (S=8). */

/** List cursor → child (Collection_select 0x7442c beq/cmp chain). */
export const COLLECTION_SELECT_TARGETS = Object.freeze([
  Object.freeze({ cursor: 0, state: 9, menu: 'endmenu' }), // mov r2,#9 @0x74460
  Object.freeze({ cursor: 1, state: 7, menu: 'char' }), // mov r2,#7 @0x744a0
  Object.freeze({ cursor: 2, state: 8, menu: 'keyword' }), // mov r2,#8 @0x74484
]);

/** Reward-popup icon follows STATE, not earned reads
 *  (moveq trio 0x74770/0x7477c/0x74788). */
export const COLLECTION_REWARD_ICON_FOR_STATE = Object.freeze({ 1: 132, 2: 131, 3: 130 });

/** setPopupMsg args at open (mov #4 0x74350 / #0xe 0x74354 / #0x50 0x74358). */
export const COLLECTION_OPEN_POPUP = Object.freeze({ cls: 4, w: 14, h: 80 });

/** Cursor move keys in list mode (MenuFrame_keyUpDown 0x616e0). */
export const COLLECTION_CURSOR_KEYS = Object.freeze([-1, -2, 0x38, 0x32]);
/** Confirm keys (-5 / 0x35) and CLR key (-16). */
export const COLLECTION_OK_KEYS = Object.freeze([-5, 0x35]);
export const COLLECTION_CLR_KEY = -16;

/** Open state: S=0, mode byte 6 (strb r6=0 0x742e4 / mov r5,#6 0x742d4),
 *  3-row menu (mov r1,#3 0x742f0). Percent is recomputed by the caller via
 *  computeCompPercent (bl Collection_checkCompPercent 0x7434c).
 * @returns {{ state: number, mode: number, rows: number, cursor: number, popup: { cls: number, w: number, h: number } }} fresh hub state
 */
export function collectionOpenState() {
  return Object.freeze({ state: 0, mode: 6, rows: 3, cursor: 0, popup: { ...COLLECTION_OPEN_POPUP } });
}

/** Select routing for a list cursor (Collection_select 0x7442c).
 * @param {number} cursor list cursor row
 * @returns {Rop2SelectTarget | null} child target, or null when unrouted
 */
export function collectionSelectTarget(cursor) {
  const hit = COLLECTION_SELECT_TARGETS.find((t) => t.cursor === cursor);
  return hit ?? null; // else mvn r0,#4 popup-msg (no child)
}

/** Touch dispatch for a state byte (checkTouchPoint 0x73ba4 table,
 *  PC+8 applied: S=0 row scan; S=1/2/3/5 any-tap OK; else ignore).
 * @param {number} state hub state byte
 * @returns {string} touch verdict: 'row-scan' | 'ok-synth' | 'ignore'
 */
export function collectionTouchForState(state) {
  if (state === 0) return 'row-scan';
  if (state === 1 || state === 2 || state === 3 || state === 5) return 'ok-synth';
  return 'ignore';
}

/** Key step for (state, key): returns { state, event } where event is
 *  'select' | 'cursor' | 'clr-startmenu' | 'to-state' | 'ignore'.
 * @param {number} state hub state byte
 * @param {number} key key code
 * @returns {{ state: number, event: string }} next state and routed event
 */
export function collectionKeyForState(state, key) {
  if (state === 0) {
    if (COLLECTION_OK_KEYS.includes(key)) return { state, event: 'select' };
    if (COLLECTION_CURSOR_KEYS.includes(key)) return { state, event: 'cursor' };
    if (key === COLLECTION_CLR_KEY) return { state, event: 'clr-startmenu' };
    return { state, event: 'ignore' };
  }
  if (state === 1 || state === 2 || state === 3) {
    if (COLLECTION_OK_KEYS.includes(key)) return { state: 4, event: 'to-state' };
    return { state, event: 'ignore' };
  }
  if (state === 5) {
    if (COLLECTION_OK_KEYS.includes(key)) return { state: 0, event: 'to-state' };
    return { state, event: 'ignore' };
  }
  return { state, event: 'ignore' }; // S=4: all keys ignored
}

/** Proc single-step: S=4 → S=5 (native Proc saves the game on this edge —
 *  `SaveGame 0x749b0`; the caller performs the save, so the step returns
 *  `saved: true` as the save request). Any other state is untouched.
 * @param {number} state hub state byte
 * @returns {{ state: number, saved: boolean }} stepped state and save request flag
 */
export function collectionProcTick(state) {
  if (state === 4) return { state: 5, saved: true };
  return { state, saved: false };
}

/** Native Proc consumption order (ending flag first 0x7494c, then profile,
 *  then keyword). NOTE this is the reverse of COLLECTION_REWARDS (which only
 *  feeds the folded all-at-once grant where order is unobservable). */
const PROC_GRANT_ORDER = ['ending', 'profile', 'keyword'];
/** @type {Record<string, number>} */
const PROC_GRANT_STATE = { ending: 1, profile: 2, keyword: 3 };

/** Grant the next due collection reward (native `Collection_Proc 0x7491c`
 *  S=0 arm: ending→profile→keyword, ONE insert per Proc cycle). Mutates the
 *  live game exactly like applyCollectionRewards (insert + collSwitch bit +
 *  folded _compPercent refresh). Returns
 *  `{ granted, state, percent, counts, collSwitch }` where `granted` is the
 *  reward record (or null when nothing is due) and `state` is 1/2/3 (or 0).
 * @param {Rop2CollectionGame} game live session state (mutated)
 * @param {object} opts
 * @param {ReadonlyArray<number>} [opts.endings] ending bank override
 * @param {Rop2Policy | null} [opts.policy] patch policy override
 * @param {Rop2Policy | null} [policyArg] patch policy (legacy positional form)
 * @returns {Rop2GrantNextResult} grant outcome for this Proc cycle
 */
export function grantNextCollectionReward(game, { endings, policy = null } = {}, policyArg = null) {
  if (!game || typeof game !== 'object' || !Array.isArray(game.itemSlots)) {
    throw new TypeError('grantNextCollectionReward: game.itemSlots must be an array');
  }
  const activePolicy = resolveRoP2PatchPolicy(policy ?? policyArg);
  const counts = countCollections(game, { endings });
  const percent = computeCompPercent(counts);
  game.compPercent = percent;
  let collSwitch = Number.isInteger(game.collSwitch) ? game.collSwitch : 0;
  const deferred = [];
  for (const kind of PROC_GRANT_ORDER) {
    const reward = COLLECTION_REWARDS.find((entry) => entry.kind === kind);
    if (!reward) continue;
    if (!rewardDue(reward, counts)) continue;
    if (getCollSwitch(collSwitch, reward.bit) !== 0) continue;
    const step = tryGrantCollectionReward(game, reward, collSwitch, activePolicy);
    collSwitch = step.collSwitch;
    if (step.deferred) {
      deferred.push(step.deferred);
      continue;
    }
    game.collSwitch = collSwitch;
    return {
      granted: step.granted,
      state: PROC_GRANT_STATE[kind],
      percent,
      counts,
      collSwitch,
    };
  }
  game.collSwitch = collSwitch;
  return deferred.length > 0
    ? { granted: null, state: 0, percent, counts, collSwitch, deferred }
    : { granted: null, state: 0, percent, counts, collSwitch };
}

/** KeywordDsc read mark (`setSwitchKeywordRead 0x40178`, called from
 *  selectKeyword 0x58ef8 only when the switch reads 2): set 3 iff the
 *  current switch is 2. Returns true when the mark was written. Pure apart
 *  from the live-bank write; never throws on a degraded game.
 * @param {Rop2CollectionGame | null | undefined} game live session state
 * @param {number} id keyword row id
 * @returns {boolean} true when the read mark was written
 */
export function markKeywordReadOpen(game, id) {
  if (!game || !Number.isInteger(id) || id < 0) return false;
  let current;
  try {
    current = getSwitchKeyword(game, id);
  } catch {
    /* expected: a degraded game shape refuses the read mark */
    return false;
  }
  if (current !== 2) return false;
  try {
    setSwitchKeyword(game, id, 3);
  } catch {
    /* expected: a degraded game shape refuses the read mark */
    return false;
  }
  return true;
}

/** Profile (CharDsc) read mark (`setSwitchProfileRead 0x40404`, called from
 *  selectInfo 0x2e840 only when the switch reads 2): set 3 iff 2. Same
 *  contract as markKeywordReadOpen.
 * @param {Rop2CollectionGame | null | undefined} game live session state
 * @param {number} id profile row id
 * @returns {boolean} true when the read mark was written
 */
export function markProfileReadOpen(game, id) {
  if (!game || !Number.isInteger(id) || id < 0) return false;
  let current;
  try {
    current = getSwitchProfile(/** @type {any} */ (game), id);
  } catch {
    /* expected: a degraded game shape refuses the read mark */
    return false;
  }
  if (current !== 2) return false;
  try {
    setSwitchProfile(/** @type {any} */ (game), id, 3);
  } catch {
    /* expected: a degraded game shape refuses the read mark */
    return false;
  }
  return true;
}

/** In-game `_enAbledKeywordIdx` order (`GameData_getCountEnableKeywordType
 *  0x41f8c` = three passes of `GameData_getKeywordType 0x41ed4` with
 *  states 1, 2, 3 (0x41f98/0x41fac/0x41fc4), each scanning ids 164..0
 *  descending (r7 = 0xa4 0x41ef0, sub 0x41f00/0x41f5c, strh 0x41f58)):
 *  [sw1 desc][sw2 desc][sw3 desc]. Reorders the already-gated `ids` (the
 *  caller keeps its enabled predicate); states outside 1/2/3 (0 unseen,
 *  unreadable) never list, matching the exact `cmp sl,r0` 0x41f28. The
 *  hub (`GameData_getCountAllKeywordType 0x41e44`, 0..164 ascending) does
 *  NOT use this helper. `getSwitch` is an (id)=>0..3 function.
 * @param {ReadonlyArray<number> | null | undefined} ids already-gated keyword ids
 * @param {(id: number) => number} getSwitch switch-state reader (0..3, may throw)
 * @returns {number[]} ids ordered [sw1 desc][sw2 desc][sw3 desc]
 */
export function orderInGameKeywordIds(ids, getSwitch) {
  /** @type {number[][]} */
  const tiers = [[], [], []];
  const desc = [...(ids ?? [])].filter((id) => Number.isInteger(id)).sort((a, b) => b - a);
  for (const id of desc) {
    let sw;
    try {
      sw = getSwitch(id);
    } catch {
      /* expected: an unreadable switch row never lists */
      continue;
    }
    if (sw === 1) tiers[0].push(id);
    else if (sw === 2) tiers[1].push(id);
    else if (sw === 3) tiers[2].push(id);
  }
  return [...tiers[0], ...tiers[1], ...tiers[2]];
}
