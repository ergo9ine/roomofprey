/** RoP5 (회색도시) offline network-stub policy: the 50 `NetCB_*` answers plus
 *  one op-derived request (op258 req 0x4c).
 *
 * Pure policy table. The game issues HTTP requests through
 * `GameUtilNetwork.SetNetworkCB(cb)` @0x1856bc + `StartNetwork` @0x183dac and
 * the server reply lands in a `Class::NetCB_*(this, req, sub, result, data)`
 * handler (all 50 share the `EPviaii` shape). The port is offline, so every
 * enumerated callback answers from local data per PORT-PLAN §10: inits
 * succeed, purchases/ownership answer owned, chapters answer open, and an
 * UNKNOWN callback throws with its own name — never a silent success.
 *
 * What is NATIVE-DERIVED here (read at each head): the request id (`cmp
 * r1,#imm` first instruction) and the result gate on r3. What is PORT POLICY
 * (brief §10, not native): the answer values. The two are kept apart: each
 * row cites its head address + gate, and `answer` carries the offline value.
 *
 * Gate vocabulary (r3 = result):
 * - gt0: success iff r3 > 0 (`cmp r3,#0; bgt/ble`). - ge0: success iff
 *   r3 >= 0 (`blt/bge`). - eq1: success iff r3 == 1. - eq0else: r3 == 0
 *   runs the default path, nonzero returns (data, not failure).
 * - eq0only: success iff r3 == 0 (RandomTokenGen only). - none: no gate at
 *   the head (always applies / parses the body). - stub: `bx lr` no-op.
 * - sub3: high-bit set only when the r2==3 sub-check (GameScript-style)
 *   was also seen; the answer pins sub=3.
 * - present: RST 1 parses ITEM_TYPE/QTY/TOTAL_QTY/PROFILE_CARD_IDX; −2
 *   releases; anything else never releases.
 *
 * MOVE-BACK NOTE: none — this module owns the stub table; P5-H owns the
 * request plumbing that calls `answerRoP5Net` instead of the network.
 */

import { applyRoP5Patch } from './patches/policy.js';

const fail = (msg) => {
  throw new Error(`rop5 net: ${msg}`);
};

/** Callback classes (port-policy grouping for the report/tests). */
export const ROP5_NET_CLASS = Object.freeze({
  ROUTER: 'router', // request fan-out (Title / GameScript / ExtraPop)
  BOOT: 'boot', // title/intro/main-menu init chain (milestone path)
  CHAPTER: 'chapter', // chapter open/continue gates
  PURCHASE: 'purchase', // voice/film/goods buys + paid-goal checks
  CONSUMABLE: 'consumable', // film/intuition/observe spends
  SHOP: 'shop', // shop/point-shop/gacha fronts
  SOCIAL: 'social', // friend/invite/postbox/boasting/review
  PROFILE: 'profile', // profile/menu startup + account + push
  AD: 'ad', // offerwall CPI refresh (port: dropped, answered vacant)
  MISC: 'misc', // popups/mission/extra/token callbacks
});

/**
 * The 50 enumerated callbacks. Fields: `name` (Class::Callback), `cls`,
 * `at` (head vaddr, THUMB), `req` (request id or null when the head has no
 * req check), `gate` (result gate per the header vocabulary, verified by
 * ARM32 disassembly of `libmyst.original.arm32`), `size` (symbol bytes,
 * for the census pin).
 */
export const ROP5_NETCBS = Object.freeze([
  Object.freeze({ name: 'cGameManager::ExtraPop_NetCB', cls: 'router', at: '0x10b185', req: 0x42, gate: 'none', size: 192 }), // @0x10b185/@0x10b0b4: reads data, no r3 check
  Object.freeze({ name: 'cGameScript::GameScript_NetCB', cls: 'router', at: '0x10fc79', req: 0x42, gate: 'sub3+eq1', size: 592 }),
  Object.freeze({ name: 'cGameBoastingMenu::NetCB_Boasting', cls: 'social', at: '0x122919', req: 0x30, gate: 'gt0', size: 14 }),
  Object.freeze({ name: 'cGameBoastingMenu::NetCB_Review', cls: 'social', at: '0x122b2d', req: 0x2d, gate: 'gt0', size: 208 }), // @0x122b46: <0 exit, 0 close, >0 popup; 0x2e bgt
  Object.freeze({ name: 'cGameBoastingMenu::NetCB_InitMenu', cls: 'social', at: '0x12422d', req: 0x26, gate: 'sub3', size: 264 }),
  Object.freeze({ name: 'cGameExtraMenu_Handler::NetCB_ExtraMenu', cls: 'misc', at: '0x134e95', req: 0x2b, gate: 'gt0', size: 184 }),
  Object.freeze({ name: 'cGameFriendMenu::NetCB_FriendMenu', cls: 'social', at: '0x137e61', req: null, gate: 'none', size: 38 }),
  Object.freeze({ name: 'cGameFriendMenu::NetCB_Init', cls: 'social', at: '0x13a0b5', req: 0x26, gate: 'sub3', size: 296 }),
  Object.freeze({ name: 'cGameGachaMenu::NetCB_UploadTutorial', cls: 'shop', at: '0x13c52d', req: 0x40, gate: 'none', size: 16 }),
  Object.freeze({ name: 'cGameGachaMenu::NetCB_InitGacha', cls: 'shop', at: '0x13c589', req: 0x1a, gate: 'ge0', size: 160 }),
  Object.freeze({ name: 'cGameInGameEvent::GameOverRetry_NetCB', cls: 'misc', at: '0x142511', req: 0x33, gate: 'gt0', size: 68 }),
  Object.freeze({ name: 'cFormBigGoal::NetCB_CheckPayedGoal', cls: 'purchase', at: '0x147fa9', req: 0x58, gate: 'eq0else', size: 212 }),
  Object.freeze({ name: 'cFormInGame::NetCB_UseObserve', cls: 'consumable', at: '0x14bbed', req: 0x13, gate: 'ge0', size: 540 }),
  Object.freeze({ name: 'cGameInOptionMenu::NetCB_DropOut', cls: 'profile', at: '0x14c955', req: 0x3a, gate: 'ge0', size: 68 }),
  Object.freeze({ name: 'cGameInOptionMenu::NetCB_ChangePushOnOff', cls: 'profile', at: '0x14e825', req: 0x66, gate: 'eq1', size: 64 }),
  Object.freeze({ name: 'cGameInSystemMenu::NetCB_BackToMainMenu', cls: 'misc', at: '0x1523a9', req: 6, gate: 'ge0', size: 20 }),
  Object.freeze({ name: 'cGameInvitaitonMenu::NetCB_Invitation', cls: 'social', at: '0x154f69', req: 0x28, gate: 'ge0', size: 52 }),
  Object.freeze({ name: 'cGameInvitaitonMenu::NetCB_InitMenu', cls: 'social', at: '0x1568b5', req: 0x27, gate: 'gt0', size: 356 }), // @0x1568c2: cmp r3,#0; ble.w
  Object.freeze({ name: 'cFormCpiPop::NetCB_UpdateCash', cls: 'ad', at: '0x157b6d', req: null, gate: 'none', size: 14 }),
  Object.freeze({ name: 'cGameMainMenuIntro::NetCB_RechargeFilm', cls: 'purchase', at: '0x157d03', req: 7, gate: 'none', size: 12 }),
  Object.freeze({ name: 'cGameMainMenuIntro::NetCB_CheckNextForm', cls: 'boot', at: '0x1593bd', req: 0x5d, gate: 'gt0', size: 328 }), // @0x1593ca: r3 > 0 || r3 === -2
  Object.freeze({ name: 'cGameMainMenuIntro::NetCB_InitIntro_SubAdditional', cls: 'boot', at: '0x159cc1', req: 0x5c, gate: 'ge0', size: 660 }), // @0x159cce: cmp r3,#0; blt.w
  Object.freeze({ name: 'cGameMainMenuIntro::NetCB_InitIntro', cls: 'boot', at: '0x159f55', req: 0x31, gate: 'ge0', size: 436 }),
  Object.freeze({ name: 'cGameMainMenuIntro::NetCB_BuyAllVoice', cls: 'purchase', at: '0x15a2fd', req: 0x68, gate: 'gt0', size: 236 }),
  Object.freeze({ name: 'cGameMainMenuIntro::NetCB_BuyVoice', cls: 'purchase', at: '0x15a3e9', req: 0x53, gate: 'gt0', size: 106 }),
  Object.freeze({ name: 'cGameMainMenuRouteMap::NetCB_ChapterContinue', cls: 'chapter', at: '0x15b9c5', req: 0x44, gate: 'gt0', size: 18 }),
  Object.freeze({ name: 'cGameMainMenuRouteMap::NetCB_ChapterOpen', cls: 'chapter', at: '0x15bc19', req: 0x37, gate: 'gt0', size: 28 }),
  // [p5-S07] op258 installs cGameScript::GameScript_NetCB @0x10fc79 (SetNetworkCB GOT slot 0x2b4920 @0x113a10)
  // and sends the CONSTANT req 0x4c (@0x113a6a) = `Present&itemIndex=%d` (@0x27a5b5). The reply arm is
  // @0x10fd2e: RST -2 / non-type-3 release [0x36d] @0x10fe98; type 3 opens AddExtraProfileArtworkPop
  // (@0x10fd7e) whose extra popup releases at its end. boot.js answers it through answerRoP5Present.
  Object.freeze({ name: 'cGameScript::GameScript_NetCB#Present', cls: 'router', at: '0x10fd2e', req: 0x4c, gate: 'present', size: 0x54 }),
  Object.freeze({ name: 'cGameMainMenuForm::NetCB_RechargeFilm', cls: 'purchase', at: '0x15dff9', req: 7, gate: 'none', size: 12 }),
  Object.freeze({ name: 'cGameMainMenuForm::NetCB_InitMainMenu', cls: 'boot', at: '0x1605d5', req: 0x58, gate: 'none', size: 1120 }),
  Object.freeze({ name: 'cGameMissionAcceptForm::NetCB_RechargeFilm', cls: 'purchase', at: '0x168a61', req: 7, gate: 'none', size: 12 }),
  Object.freeze({ name: 'cGameMissionAcceptForm::NetCB_Init', cls: 'misc', at: '0x169365', req: 7, gate: 'eq1', size: 18 }),
  Object.freeze({ name: 'cGamePostBoxPopup::NetCB_ReceiveGift', cls: 'social', at: '0x16bc25', req: 0x29, gate: 'gt0', size: 508 }),
  Object.freeze({ name: 'cGamePostBoxPopup::NetCB_InitMenu', cls: 'social', at: '0x16bee1', req: 0x4f, gate: 'gt0', size: 256 }), // @0x16beee: cmp r3,#0; ble
  Object.freeze({ name: 'cGameProfileMenu::NetCB_ProfileMenu', cls: 'profile', at: '0x16d299', req: 9, gate: 'ge0', size: 228 }), // @0x16d2a8: cmp r3,#0; bge
  Object.freeze({ name: 'cGameProfileMenu::NetCB_InitStartUp', cls: 'profile', at: '0x16d525', req: 0x47, gate: 'ge0', size: 256 }), // @0x16d532: cmp r3,#0; blt
  Object.freeze({ name: 'cGameShopMenu_Main::NetCB_BuyGoods', cls: 'purchase', at: '0x16ffa9', req: 0x16, gate: 'none', size: 360 }), // @0x16ffb8: req 0x16 skips r3 check (arms 0x0f/0x68 ge0, 0x54 gt0)
  Object.freeze({ name: 'cGameShopMenu_Main::NetCB_UploadTutorial', cls: 'shop', at: '0x170f79', req: 0x40, gate: 'none', size: 88 }),
  Object.freeze({ name: 'cGameShopMenu_Main::NetCB_InitShopMain', cls: 'shop', at: '0x1718b5', req: 0x13, gate: 'ge0', size: 576 }), // @0x171942: cmp r3,#0; blt.w
  Object.freeze({ name: 'cGameShopMenu_Main::NetCB_UpdatePriceMaxFilm', cls: 'shop', at: '0x171c25', req: 0x0e, gate: 'none', size: 156 }), // @0x171c25: reads ServerData+0x74, no r3 check
  Object.freeze({ name: 'cGameShopMenu_PointShop::NetCB_BuyGood', cls: 'purchase', at: '0x172809', req: null, gate: 'stub', size: 2 }),
  Object.freeze({ name: 'cGameShopMenu_PointShop::NetCB_ChangeShopMode', cls: 'shop', at: '0x174401', req: null, gate: 'none', size: 20 }),
  Object.freeze({ name: 'cGameShopMenu_PointShop::NetCB_SlotInfoInit', cls: 'shop', at: '0x17487d', req: 0x58, gate: 'eq0else', size: 180 }),
  Object.freeze({ name: 'cGameTitleState::Title_NetCB', cls: 'router', at: '0x178b39', req: 0x6e, gate: 'none', size: 2120 }),
  Object.freeze({ name: 'cGameUtil_NetProcHdr_UseIntuition::NetCB_UseIntuition', cls: 'consumable', at: '0x183319', req: 0x13, gate: 'ge0', size: 324 }),
  Object.freeze({ name: 'cGameUtil_NetProcHdr_UseFilm::NetCB_UseFilm', cls: 'consumable', at: '0x183789', req: 0x23, gate: 'ge0', size: 256 }),
  Object.freeze({ name: 'cflSlmField::NetCB_RandomTokenGen', cls: 'misc', at: '0x196e61', req: 0x64, gate: 'eq0only', size: 12 }),
  Object.freeze({ name: 'AdPOPcornHandler::NetCB_ReflashCPI', cls: 'ad', at: '0x1aaa59', req: null, gate: 'none', size: 72 }),
  Object.freeze({ name: 'cNewADHandler::NetCB_ReflashCPI', cls: 'ad', at: '0x1aaef1', req: null, gate: 'none', size: 36 }),
  Object.freeze({ name: 'cTapjoyHandler::NetCB_ReflashCPI', cls: 'ad', at: '0x1ab1e1', req: null, gate: 'none', size: 72 }),
  Object.freeze({ name: 'cCaulyHandler::NetCB_ReflashCPI', cls: 'ad', at: '0x1ab5c9', req: null, gate: 'none', size: 72 }),
]);

const byName = new Map(ROP5_NETCBS.map((row) => [row.name, row]));

/**
 * Offline answer for one callback. Returns `{ req, sub, result, data }`:
 * `req`/`sub` echo the sampled request shape, `result` satisfies the head
 * gate, and `data` is the PORT-POLICY payload (owned/open/granted/vacant —
 * §10, not native bytes). Unknown names throw with the name (fail-closed).
 */
export function answerRoP5Net(name) {
  const row = byName.get(name);
  if (!row) fail(`unknown NetCB '${String(name)}' (not one of the 50 enumerated)`);
  const sub = row.gate.startsWith('sub3') ? 3 : 0;
  const result = row.gate === 'eq0only' || row.gate === 'eq0else' ? 0 : 1;
  let data;
  switch (row.cls) {
    case 'router':
    case 'boot':
      data = { ok: true, local: true };
      break;
    case 'chapter':
      data = { open: true };
      break;
    case 'purchase':
      data = row.gate === 'stub' ? { noop: true } : { owned: true, unlimited: true };
      break;
    case 'consumable':
      data = { granted: true, unlimited: true };
      break;
    case 'shop':
      data = { open: true, local: true };
      break;
    case 'social':
      data = { ok: true, friends: [], gifts: [] };
      break;
    case 'profile':
      data = { ok: true, guest: true };
      break;
    case 'ad':
      data = { vacant: true };
      break;
    default:
      data = { ok: true };
      break;
  }
  return { req: row.req, sub, result, data };
}

/** Look up one enumerated row by name (null when unknown — no throw). */
export function findRoP5Net(name) {
  return byName.get(name) ?? null;
}

/**
 * P5-P: the offline answers for the two SCRIPT save-network pseudo-requests
 * (`{k:'network', req:'save119'|'save121'}` from the vm's op119/op121 —
 * the device round-trips a server upload before releasing the thread; the
 * offline port's checkpoint is already in local storage, so the answer is
 * immediate success and the shell just calls `resolveNet()`).
 * Wiring proven at the cases: op119 @0x11192b-@0x11193b (SetNetworkCB +
 * StartNetwork), op121 @0x111a2d (same shape via 0x1856bc).
 */
export const ROP5_SCRIPT_SAVE_NET = Object.freeze({
  save119: Object.freeze({ via: 'op119 @0x11193b', answer: { ok: true, local: true } }),
  save121: Object.freeze({ via: 'op121 @0x111a2d', answer: { ok: true, local: true } }),
});

export function answerRoP5ScriptSaveNet(req) {
  const row = ROP5_SCRIPT_SAVE_NET[req];
  if (!row) fail(`unknown script-save request '${String(req)}' (want save119/save121)`);
  return { req, sub: 0, result: 1, data: row.answer };
}

const s8 = (v) => ((v & 0xff) ^ 0x80) - 0x80;
const s16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;

/** v5 bridge chapter arrays: 30 entries (parser 0x213d24 `cmp x24,#0x74` = the 30th element; each value <= 1). */
export const ROP5_HOST_CHAPTER_COUNT = 30;
const isBool30 = (v) => Array.isArray(v) && v.length === ROP5_HOST_CHAPTER_COUNT && v.every((x) => x === 0 || x === 1);

export const ROP5_HOST_PROFILE_KEY = 'roomofprey5.hostprofile';
export const ROP5_HOST_PROFILE_FORMAT = 'roomofprey5.hostprofile/1';
export const ROP5_HOST_TOTAL_CAP = 1000000000; // grant helper @0x2129ac (0x3b9aca00)
/** v5 bridge MODERNCITY_OFFLINE_STATE_V1 defaults (consts @0x13b010/@0x13acb0/@0x13c368). */
export const ROP5_HOST_PROFILE_DEFAULTS = Object.freeze({
  film: 5, token: 0, cash: 0, watch: 3, intuition: 3, gachaCoupon: 0, gachaRngState: 0x4d596354,
});
/** Grant table @0x13e714 (v5 bridge): {index, type, qty, card}. */
export const ROP5_PRESENT_TABLE = Object.freeze([
  Object.freeze({ index: 1218, type: 5, qty: 10, card: 0 }), // cash
  Object.freeze({ index: 1221, type: 1, qty: 10, card: 0 }), // watch (observe)
  Object.freeze({ index: 1222, type: 0, qty: 10, card: 0 }), // intuition
  Object.freeze({ index: 1223, type: 3, qty: 1, card: 11 }), // profile card 11 piece
  Object.freeze({ index: 1388, type: 6, qty: 1, card: 0 }), // gacha coupon
]);
/** ITEM_TYPE -> bridge state field (grant switch @0x212868-0x21290c; serializer keys film..gacha_coupon @0x214580-0x214670). */
export const ROP5_ITEM_TYPE_FIELD = Object.freeze({ 0: 'intuition', 1: 'watch', 2: 'token', 4: 'film', 5: 'cash', 6: 'gachaCoupon' });
export const rop5ProfileMaxPieces = (card) => (card >= 21 && card <= 41 ? 5 : (card >= 1 && card <= 41 ? 1 : 0)); // @0x211984

const lowerBound = (arr, v) => {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < v) lo = m + 1; else hi = m; }
  return lo;
};
const insertSorted = (arr, v) => {
  const i = lowerBound(arr, v);
  if (arr[i] === v) return false;
  arr.splice(i, 0, v);
  return true;
};

/** The port's offline server state = the bridge's state file (fields S07 and S08 need;
 *  S24 the shop/gacha legs). Mutable by design, like the bridge's own struct. */
export function createRoP5HostProfile(raw = null) {
  const d = {
    ...ROP5_HOST_PROFILE_DEFAULTS,
    profilePieces: new Array(41).fill(0),
    claimedPresents: [],
    collection: [[], [], [], []],
    extra: [[], [], [], []],
    // [p5-S08] P5-C10 (user decision D2): the bridge's chapter lanes, load defaults @0x208738-0x208774 —
    // chapter_complete all 0 (memset @0x20876c), chapter_status[0] = 1 only (@0x208774), last_clear_chapter -1 (@0x13b018).
    chapterComplete: new Array(ROP5_HOST_CHAPTER_COUNT).fill(0),
    chapterStatus: [1, ...new Array(ROP5_HOST_CHAPTER_COUNT - 1).fill(0)],
    lastClearChapter: -1,
  };
  let refusal = null;
  if (raw !== null && raw !== undefined) {
    // Bridge parser cap @0x21315c (cmp with 0x3b9aca01, b.hs = unsigned, so negatives too): the line is
    // skipped and the default stays.
    const okTotal = (v) => Number.isInteger(v) && v >= 0 && v <= ROP5_HOST_TOTAL_CAP;
    if (raw.format !== ROP5_HOST_PROFILE_FORMAT) {
      refusal = 'rop5-host-profile-format';
    } else {
      for (const k of Object.keys(ROP5_HOST_PROFILE_DEFAULTS)) {
        if (k === 'gachaRngState') {
          if (Number.isInteger(raw[k]) && raw[k] >= 1 && raw[k] <= 0x7ffffffe) d[k] = raw[k];
        } else if (okTotal(raw[k])) {
          d[k] = raw[k];
        }
      }
      if (Array.isArray(raw.profilePieces) && raw.profilePieces.length === 41
        && raw.profilePieces.every(okTotal)) d.profilePieces = [...raw.profilePieces];
      for (const id of Array.isArray(raw.claimedPresents) ? raw.claimedPresents : []) {
        if (Number.isInteger(id)) insertSorted(d.claimedPresents, id);
      }
      for (const key of ['collection', 'extra']) {
        const lists = Array.isArray(raw[key]) ? raw[key] : [];
        for (let k = 0; k < 4; k += 1) {
          for (const id of Array.isArray(lists[k]) ? lists[k] : []) {
            if (Number.isInteger(id)) insertSorted(d[key][k], id);
          }
        }
      }
      // chapter_complete @0x2131d4 / chapter_status @0x213060 -> 0x213d24 (exactly 30 values, each <= 1; else the line is
      // skipped and the default stays); last_clear_chapter @0x213338 (int with (v+1) <= 30 unsigned: -1..29 @0x21336c-74)
      if (isBool30(raw.chapterComplete)) d.chapterComplete = [...raw.chapterComplete];
      if (isBool30(raw.chapterStatus)) d.chapterStatus = [...raw.chapterStatus];
      if (Number.isInteger(raw.lastClearChapter) && raw.lastClearChapter >= -1 && raw.lastClearChapter <= 29) {
        d.lastClearChapter = raw.lastClearChapter;
      }
    }
  }
  return {
    data: d,
    refusal,
    /** Present @0x20c74c + grant helper @0x212790. Returns {response, changed}. */
    present(itemIndex) {
      const row = ROP5_PRESENT_TABLE.find((r) => r.index === itemIndex);
      if (!row) return { response: Object.freeze({ RST: 0 }), changed: false }; // @0x2128b0 -> {"RST":0} @0x20cddc
      const { type, qty, card } = row;
      if (type === 3 && !(card >= 1 && card <= 41)) return { response: Object.freeze({ RST: 0 }), changed: false };
      if (type !== 3 && !(type in ROP5_ITEM_TYPE_FIELD)) return { response: Object.freeze({ RST: 0 }), changed: false };
      if (d.claimedPresents[lowerBound(d.claimedPresents, itemIndex)] === itemIndex) {
        return { response: Object.freeze({ RST: -2 }), changed: false }; // @0x21296c -> {"RST":-2} @0x1337f6
      }
      let total;
      if (type === 3) {
        total = Math.min(rop5ProfileMaxPieces(card), d.profilePieces[card - 1] + qty);
        d.profilePieces[card - 1] = total;
      } else {
        const f = ROP5_ITEM_TYPE_FIELD[type];
        total = d[f] > ROP5_HOST_TOTAL_CAP - qty ? ROP5_HOST_TOTAL_CAP : d[f] + qty;
        d[f] = total;
      }
      insertSorted(d.claimedPresents, itemIndex); // @0x2129d4
      return {
        response: Object.freeze({ RST: 1, ITEM_TYPE: type, QTY: qty, TOTAL_QTY: total, PROFILE_CARD_IDX: card }),
        changed: true,
      };
    },
    /** fn=ClearChapter&chapter=N (guest req 0x1f, fmt @0x279de9) -> bridge @0x20db80-0x20dbec: N in 0..29 ->
     *  complete[N] = 1, last = (last > N ? last : N) (csel gt @0x20dbd0), N != 29 -> status[N+1] = 1, persist
     *  @0x20b3e0; every N (out-of-range included, @0x20dbb8) answers {"RST":1} @0x20b3e4. */
    clearChapter(n) {
      if (!Number.isInteger(n) || n < 0 || n > 29) return { response: Object.freeze({ RST: 1 }), changed: false };
      d.chapterComplete[n] = 1;
      d.lastClearChapter = d.lastClearChapter > n ? d.lastClearChapter : n;
      if (n !== 29) d.chapterStatus[n + 1] = 1;
      return { response: Object.freeze({ RST: 1 }), changed: true };
    },
    addExtra(kind, idx) { return kind >= 0 && kind < 4 && insertSorted(d.extra[kind], idx); }, // GetExtra @0x20ca80
    /** GetCollection @0x20c7a8 (insert @0x210260). Returns the number of new pairs. */
    mergeCollection(pairs) {
      let n = 0;
      for (const [k, i] of pairs) if (k >= 0 && k < 4 && insertSorted(d.collection[k], i)) n += 1;
      return n;
    },
    mergeExtras(pairs) {
      let n = 0;
      for (const [k, i] of pairs) if (this.addExtra(k, i)) n += 1;
      return n;
    },
    toJSON() {
      return {
        format: ROP5_HOST_PROFILE_FORMAT,
        ...d,
        profilePieces: [...d.profilePieces],
        claimedPresents: [...d.claimedPresents],
        collection: d.collection.map((l) => [...l]),
        extra: d.extra.map((l) => [...l]),
        chapterComplete: [...d.chapterComplete],
        chapterStatus: [...d.chapterStatus],
      };
    },
  };
}

export function loadRoP5HostProfile(storage) {
  let raw = null;
  try { const s = storage?.getItem?.(ROP5_HOST_PROFILE_KEY); raw = s ? JSON.parse(s) : null; } catch { raw = { format: null }; }
  return createRoP5HostProfile(raw);
}

/** The guest's ServerData mirror (gClServerData): totals seeded from the host profile (the login
 *  reply equivalent), the CreateItem/GetItem list (@0x11fcda/@0x1204a4), and the two upload journals
 *  (AddCollDataList @0x120fd8 / AddExtraDataList @0x121148, drained by GetColl/ExtraDataList @0x120b38/@0x120c4c). */
export function createRoP5ServerData(profile, opts = null) {
  const p = profile.data;
  const serverPatchPolicy = opts?.patchPolicy ?? profile?.patchPolicy ?? p?.patchPolicy ?? null;
  const totals = { 0: p.intuition, 1: p.watch, 2: p.token, 4: p.film, 5: p.cash, 6: p.gachaCoupon };
  const pieces = new Map(); // guest SetProfilePieceCnt rows ([sd+0x78], count [sd+0x14] -> SET_36 count 42 offline)
  if (Array.isArray(p?.profilePieces)) {
    for (let c = 1; c <= 41; c += 1) {
      const v = p.profilePieces[c - 1];
      if (Number.isInteger(v) && v > 0) {
        pieces.set(c, Math.min(rop5ProfileMaxPieces(c), v));
      }
    }
  }
  let items = [];
  const coll = [];
  const extra = [];
  // [p5-S08] sd+0x2dc clear table: 26 FLSecureVal<s8> value bytes (ctor @0x1216dc-f2, InitValue zeroes @0x1203fa-14),
  // through GameSwitch::Get/SetBitSwitch(FLSecureVal) @0x119c8c / @0x11bf04 (Unicorn-run: val == 1 sets, any other
  // value clears, a negative idx writes nothing and reads the sign of record 0). sd+0x938 last clear (InitValue -1 @0x1203d2).
  const clear = new Uint8Array(26);
  let lastClear = -1;
  const setClear = (idx, val) => {
    if (!Number.isInteger(idx) || idx < 0 || idx >= 208) return; // >= 208 leaves the table natively: port bound
    const m = 1 << (idx & 7);
    clear[idx >> 3] = val === 1 ? (clear[idx >> 3] | m) : (clear[idx >> 3] & ~m);
  };
  const clearedList = () => {
    const out = [];
    for (let i = 0; i < 208; i += 1) if ((clear[i >> 3] >> (i & 7)) & 1) out.push(i);
    return out;
  };
  // Main-menu login chain (cGameMainMenuForm::NetCB_InitMainMenu): req 0x20 CheckClearChapter @0x16092c ->
  // OnHttpSuccess @0x186c86-0x186cf8 SetSwitchClearChapter(CHAPTER_i, COMPLETE_YN_i != 0), i = 0..29 (bridge helper
  // @0x215d40); req 0x21 CheckLastClearChapter @0x16098e -> @0x186d0e-26 sd+0x938 = max(.., CHAPTER), answered RST 1
  // only when last_clear_chapter >= 0 (@0x20b0dc).
  for (let i = 0; i < ROP5_HOST_CHAPTER_COUNT; i += 1) setClear(i, p?.chapterComplete?.[i] ? 1 : 0);
  if (Number.isInteger(p?.lastClearChapter) && p.lastClearChapter >= 0 && lastClear <= p.lastClearChapter) {
    lastClear = p.lastClearChapter;
  }
  return {
    createItem(n) { items = Array.from({ length: n }, () => ({ type: 0, qty: 0, card: 0 })); }, // @0x11fcda
    getItem(slot, type, qty, total, card) { // @0x1204a4
      if (!Number.isInteger(slot) || slot < 0 || slot >= items.length) return;
      if (qty === 0) { items[slot].type = -1; return; } // strb 0xff
      items[slot] = { type: s8(type), qty, card };
      if (total <= 0) return;
      if (type === 3) { if (card >= 0 && card < 42) pieces.set(card, total); return; }
      if (type in totals) totals[type] = total;
    },
    item: (slot) => items[slot] ?? null,
    total: (type) => totals[type],
    pieces: (card) => pieces.get(card) ?? 0,
    addCollDataList(kind, idx) { coll.push([kind, idx]); },
    drainCollDataList() { return coll.splice(0); },
    addExtraDataList(kind, idx) { extra.push([kind, idx]); },
    drainExtraDataList() { return extra.splice(0); },
    setSwitchClearChapter(idx, val) { setClear(idx, val); }, // ServerData::SetSwitchClearChapter @0x11fef8
    getSwitchClearChapter(idx) { // @0x11ff18 (op217 @0x112e80; RouteMap::Init @0x15dc86 / @0x15de34)
      if (!Number.isInteger(idx) || idx >= 208) return 0;
      if (idx < 0) {
        if (applyRoP5Patch(serverPatchPolicy, 'ROP5-B22', 'net.getSwitchClearChapterNegativeIdx', { idx })) {
          return 0;
        }
        return s8(clear[0]) < 0 ? 1 : 0;
      }
      return (clear[idx >> 3] >> (idx & 7)) & 1;
    },
    noteLastClear(idx) { if (s16(lastClear) <= s16(idx)) lastClear = s16(idx); }, // op83 @0x11115a-62 / op208 @0x112d6e-76
    lastClear: () => lastClear,
    clearedChapters: clearedList,
    snapshot() {
      return Object.freeze({
        totals: { ...totals },
        pieces: Object.fromEntries(pieces),
        items: items.map((i) => ({ ...i })),
        collJournal: coll.length,
        extraJournal: extra.length,
        clear: clearedList(),
        lastClear,
      });
    },
  };
}

