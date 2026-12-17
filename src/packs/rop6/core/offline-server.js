// RoP6 (회색도시 2) offline-server port: the bridge APK's built-in HTTP server
// (libmoderncity2_bridge.so, arm64) as a pure state machine. The original game
// server is dead; every "server" answer the guest sees comes from this code.
// Shapes below are re-derived from the bridge's own bytes with pyelftools +
// capstone (see .analysis/rop6/audit/EA-offline-server.md); DA/AV18 records
// were starting points only, and several of their claims are corrected here.
//
// Bridge ground (all addresses are bridge VAs; fileoff==VA below 0x447dc0):
// - Composer OfflineHttpRouter-ish @0x22353c len 0x61fc; matcher @0x22dde8
//   (fn= legs do EXACT value match; game routes are SUBSTRING matches on the
//   request URL, first hit in composer order wins); int reader @0x22dee8;
//   int parser @0x1e5fbc (optional '-', up to 10 digits, mod 2^32).
// - Sync gate @0x22dffc (called ONLY by episode/clear @0x2248b4,
//   mission/clear @0x2249c8, sync/up @0x224a88); sync/down builder @0x22e698
//   (4 c_i blobs + ms_i/s_s/s/t_s, ALL top-level).
// - State file moderncity_state_v1.dat: saver @0x234cd0, loader @0x232718,
//   boot init @0x2218ac. Fresh (no file) = ALL ZEROS: loader failure skips
//   the memcpy @0x221a38, so the 14 preset words apply only to missing keys
//   inside an otherwise valid file.
// - Gacha draw @0x221350; present apply @0x23224c; medal pump (reader
//   @0x220d50 + writer @0x220df4 + finalizer @0x222d24, T1..T6) fed ONLY by
//   consoleFrame (console/text-field inbox @0x1de968 <- @0x25a33c), never
//   by request(); the grant latches server-side (inner+0x1540).
// - Console hooks: getStatus (p1 server words + p2 V-counts) and
//   applyClear (the 14 @0x1d9980 writes @0x1e0904 + commit @0x2221bc)
//   over an injected guest snapshot (setGuestSnapshot); no snapshot ->
//   not-ready / p2 null, exactly the bridge's detached-guest legs.
// - Fallback dispatch @0x238380 (price/badge fast paths + 14-entry static
//   map @0x44e3a8); theater catch-all 9001 (match rows @0x2286b0/0x2286c8,
//   serve @0x2286e0); hybrid tail @0x2286ec.
//
// Korean strings below are byte-exact UTF-8 copies of bridge .rodata
// literals; each cites its address.

import { createRoP6TheaterServer } from './theater-server.js';
import { buildRoP6TheaterBundle } from './theater-bundle.js';
import {
  createRoP6TheaterState,
  serializeRoP6TheaterDat,
  parseRoP6TheaterDat,
  roP6TheaterUtf8Bytes,
  roP6TheaterUtf8Decode,
} from './theater-state.js';
import { applyRoP6Patch, resolveRoP6PatchPolicy } from './patches/policy.js';

function optPolicy(p) {
  if (!p) return null;
  if (typeof p.isEnabled === 'function') return p;
  if (p.patchPolicy || typeof p.patchMode === 'string') return resolveRoP6PatchPolicy(p);
  return null;
}

// JSON literal templates (bridge .rodata; \"\\n\" shown literally where the
// bridge pretty-prints with real newlines).
const L_PLAIN_OK = '{"result_code":0,"message_desc":""}'; // 0x129acc
const L_INVALID_EPISODE = '{"result_code":-1,"message_desc":"잘못된 에피소드입니다."}'; // 0x12e8f9
const L_SYNC_4001 = '{"result_code":4001,"message_desc":"동기화 데이터가 올바르지 않습니다."}'; // 0x12aa21
const L_COUPON_4102 = '{"result_code":4102,"message_desc":"모든 에피소드가 이미 구매되어 할인 쿠폰이 필요하지 않습니다."}'; // 124B @0x128fac via @0x224814
const L_PORT_4101 = '{"result_code":4101,"message_desc":"계정 이동 서비스는 오프라인판에서 사용할 수 없습니다."}'; // 114B @0x11f6e0 via @0x223ef0 shared leg
const L_DELETE_4104 = '{"result_code":4104,"message_desc":"데이터 초기화는 명령어 입력의 reset을 사용해 주세요."}'; // 110B @0x122f8f via @0x22549c
const L_EVENT_4105 = '{"result_code":4105,"message_desc":"종료된 온라인 이벤트입니다."}'; // 77B @0x12267e via @0x22560c
const L_REFERRAL_4106 = '{"result_code":4106,"message_desc":"종료된 추천인 서비스입니다."}'; // 77B @0x12bdfb via @0x22569c
// NOTE: 0x12ddf4 (account_portability status JSON) is dead bytes: its route
// (/auth/statusAccountPortability) is the vacuous 44th URL and emits the
// hybrid tail instead, so the literal is intentionally not modelled.
const L_HYBRID = '{"RST":1,"result_code":0}'; // 0x12beab
const L_PUSH_BAD = '{"result_code":-1,"message_desc":"잘못된 알림 설정입니다."}'; // 0x125c16
const L_PUSH_HEAD = '{"result_code":0,"message_desc":"","updated_push_switch":'; // 0x11c46c
const L_IAP_BAD = '{"result_code":-1,"message_desc":"잘못된 상품입니다."}'; // 0x12150e
const L_RST0 = '{"RST":0}'; // 0x1252b4
const L_RST1 = '{"RST":1}'; // 0x12deb0
const L_POINT_HEAD = '{"result_code":0,"message_desc":"","result_point":'; // 0x11eaf9 (numeric, no quote)
const L_BRACE = '}'; // 0x11cdf9
const L_QBRACE = '"}'; // 0x120b9a
const L_EP_STATUS_HEAD = '{"result_code":0,"message_desc":"","episode_status":{"episode_items":['; // 0x12c844
const L_EP_ITEM_HEAD = '{"item_local_idx":'; // 0x12c88b
const L_EP_ITEM_MID = ',"item_price":0,"item_discount_percent":0,"applied_discount_coupon":0,"cv_purchased_flag":1,"episode_type":0,"episode_switch":'; // 0x12a99f
const L_EP_STATUS_TAIL = '],"extra_episode_items":[],"episode_voices":[]},"full_voice_pack_purchasable":0}'; // 0x123cc3
const L_CLEAR_HEAD = '{"result_code":0,"message_desc":"","next_episode_idx":'; // 0x12e93e
const L_CLEAR_MID = ',"next_episode_switch":'; // 0x121d72
const L_TXN_MID = ',"transaction_id":'; // 0x130321
const L_PID_MID = ',"product_id":"'; // 0x12e97e
const L_SHOP_HEAD = '{"result_code":0,"message_desc":"","result_point":'; // 0x11eaf9 (shared)
const L_SHOP_MID = ',"full_voice_pack_purchasable":0,"point_status":{"point_items":['; // 0x12c8ae
const L_SHOP_TAIL = ']}}'; // 0x125244
const L_ITEM_IDX = '{"item_idx_market":'; // 0x12bde7
const L_ITEM_AMT = ',"point_amount":'; // 0x11ce82
const L_ITEM_BONUS = ',"bonus_amount":'; // 0x12847a
const L_ITEM_BADGE = ',"badge_switch":'; // 0x121d8a
const L_ITEM_KRW = ',"item_price_krw":'; // 0x123d2c
const L_ITEM_TEXT = ',"item_price_text":"'; // 0x1265c8
const L_ITEM_PID = '","product_id":"'; // 0x12f9c1
const L_GIFT_HEAD = '{"result_code":0,"message_desc":"","result":{"count":0,"expire_day":0,"list":[]},"result_point":'; // 0x12b56c
const L_GIFT_TAIL = ',"episode_dc_coupon_count":0}'; // 0x129038
const L_GIFT_LIST = '{\n            "result_code":0,\n            "message_desc":"",\n            "result":{\n                "count":0,\n                "expire_day":0,\n                "list":[]\n            }\n        }'; // 0x1225bc
const L_LOGIN_HEAD = '{\n            "result_code":0,\n            "message_desc":"",\n            "token":{\n                "access_token":"myst2-offline-access",\n                "refresh_token":"myst2-offline-refresh"\n            },\n            "warning":0,\n            "terms_version":0,\n            "account_portability_active_flag":0,\n            "coupon_view_active_flag":1,\n            "ap_join_lock_day":0,\n            "ap_lock_day":0,\n            "updated_push_switch":'; // 0x12507e
const L_THEATRE_MID = ',\n            "result_switch":1,\n            "button":{\n                "theatre_onoff":'; // 0x11dff2 (shared login/checkMarket/checkDisplay)
const L_LOGIN_MID = ',\n                "recommend_onoff":0\n            },\n            "badge":{\n                "post_count":0,\n                "new_episode_onoff":0,\n                "shop_event_onoff":0,\n                "eventnoti_badge":0\n            },\n            "banner_count":0,\n            "banner_list":[],\n            "banner_url":"",\n            "remain_sec":0,\n            "info":{\n                "platform_user_id":"offline",\n                "point_amount":'; // 0x12f539
const L_LOGIN_TAIL = ',\n                "episode_dc_coupon_count":0,\n                "account_portability_registered":0\n            },\n            "platform_user_id":"offline",\n            "episode_dc_coupon_count":0,\n            "account_portability_registered":0,\n            "cpa":{\n                "cpa_1":0,\n                "cpa_2":-1,\n                "cpa_3":-1\n            },\n            "forcibly_sync_flag":0,\n            "external_link_enable":0,\n            "external_link_url":"",\n            "brandshop_enable":0,\n            "brandshop_url":"",\n            "policy_addition_enable":0,\n            "policy_addition_url":"",\n            "account_portability_id":"",\n            "account_portability_email":""\n        }'; // 0x12f6fc
const L_CHECK_HEAD = '{\n            "result_code":0,\n            "message_desc":"",\n            "terms_version":0,\n            "account_portability_active_flag":0,\n            "coupon_view_active_flag":1,\n            "ap_join_lock_day":0,\n            "ap_lock_day":0,\n            "updated_push_switch":'; // 0x1299b3
const L_CHECK_TAIL = ',\n                "recommend_onoff":0\n            },\n            "badge":{\n                "post_count":0,\n                "new_episode_onoff":0,\n                "shop_event_onoff":0,\n                "eventnoti_badge":0\n            },\n            "banner_count":0,\n            "banner_list":[]\n        }'; // 0x11e04b
const L_UUID = '{"result_code":0,"message_desc":"","uuid":"offline","warning":0}'; // 0x12f4f8
const L_REFRESH = '{"result_code":0,"message_desc":"","token":{"access_token":"myst2-offline-access","refresh_token":"myst2-offline-refresh"}}'; // 0x11cdfb
const L_MYINFO_HEAD = '{"result_code":0,"message_desc":"","info":{"platform_user_id":"offline","point_amount":'; // 0x12b4ab
const L_MYINFO_TAIL = ',"episode_dc_coupon_count":0,"account_portability_registered":0}}'; // 0x12bd96
const L_POINT_TYPO = ',"point_amout":'; // 0x120b8a (sic: bridge typo; numeric, no quote)
const L_POINT_TYPO_LOBBY = ',\n                "point_amout":'; // 0x125c6b
const L_LOBBY_HEAD = '{\n            "result_code":0,\n            "message_desc":"",\n            "episode_dc_coupon_count":0,\n            "server_episode_switch":2,\n            "server_rank":0,\n            "server_reward_switch":0,\n            "server_current_value":0,\n            "forcibly_sync_flag":0,\n            "account_portability_active_flag":0,\n            "account_portability_registered":0,\n            "coupon_view_active_flag":1,\n            "external_link_enable":0,\n            "brandshop_enable":0,\n            "policy_addition_enable":0,\n            "button":{\n                "theatre_onoff":'; // 0x123a76
const L_LOBBY_MID = ',\n                "recommend_onoff":0\n            },\n            "badge":{\n                "post_count":'; // 0x12b503 (lobby keeps the newline login/check drop)
const L_LOBBY_MID2 = ',\n                "new_episode_onoff":0,\n                "shop_event_onoff":0,\n                "eventnoti_badge":0\n            },\n            "cpa":{\n                "cpa_1":0,\n                "cpa_2":-1,\n                "cpa_3":-1\n            },\n            "banner_count":0,\n            "banner_list":[],\n            "info":{\n                "platform_user_id":"offline",\n                "point_amount":'; // 0x128df9
const L_LOBBY_TAIL = ',\n                "episode_dc_coupon_count":0,\n                "account_portability_registered":0\n            }\n        }'; // 0x128400
const L_EVENTNOTI = '{"result_code":0,"message_desc":"","event_flag":0}'; // 0x11f753
const L_COSTUME_STATUS = '{"result_code":0,"message_desc":"","costume_status":{"update_costume":0,"costume_items":[]}}'; // 0x12de53
const L_EVENT_STATUS = '{"result_code":0,"message_desc":"","status":0}'; // 0x125256
const L_EVENT_URL = '{"result_code":0,"message_desc":"","url":""}'; // 0x12d30c
// Body refs assign 0x11eb9e (refer_share texts) to /referral/status
// (@0x225654) and 0x12019b (chat) to /referral/share (@0x225678);
// the names below follow the ROUTES. (Step 2 had them swapped.)
const L_REFERRAL_STATUS = '{"result_code":0,"message_desc":"","refer_reward_count":0,"refer_reward_limit":0,"refer_remain_count":0,"referree_reward_point":0,"referree_reward_done":1,"episode_coupon_usable_flag":0,"referrer_code":"","refer_share_1":"","refer_share_2":"","refer_share_3":"","refer_share_4":""}'; // 281B @0x11eb9e via @0x225654
const L_REFERRAL_SHARE = '{"result_code":0,"message_desc":"","chat":{"link_text":"","text":"","image_url":""}}'; // 84B @0x12019b via @0x225678
const L_CASH_HEAD = '{"RST":1,"CASH":'; // 0x1284c1
const L_CASH_TAIL = ',"PRICE":"0","CURRENCY":"KRW"}'; // 0x11c4da (BuyCash/2/3: no MSG)
const L_CASH_TAIL_MSG = ',"PRICE":"0","CURRENCY":"KRW","MSG":""}'; // 0x11cedd (TTP legs)
// NOTE: the HTTP framing literals (0x11eb2c/0x121d41) live in the transport
// layer, not the composer bodies, so request() returns bare JSON bodies and
// the host (app.js fetch shim) owns framing.

// IAP table: 5 x 0x38 entries at 0x44e198 (ints) + 0x44e1b0 (views).
// Entry ints (u32 x5): market idx, point amount, bonus, badge, krw.
// Entry views: price_text (ptr,len), product_id (ptr,len).
const IAP_TABLE = [
  { idx: 0, amount: 3000, bonus: 0, badge: 0, krw: 3300, priceText: '3300원', pid: 'myst2.local.points.3000' },
  { idx: 1, amount: 10000, bonus: 0, badge: 0, krw: 11000, priceText: '11000원', pid: 'myst2.local.points.10000' },
  { idx: 2, amount: 30000, bonus: 1500, badge: 1, krw: 33000, priceText: '33000원', pid: 'myst2.local.points.30000' },
  { idx: 3, amount: 50000, bonus: 3500, badge: 1, krw: 55000, priceText: '55000원', pid: 'myst2.local.points.50000' },
  { idx: 4, amount: 80000, bonus: 8000, badge: 1, krw: 88000, priceText: '88000원', pid: 'myst2.local.points.80000' },
];
// BuyCash table @0x44e2b0, 5 x 0x20: (total, base, bonus) + price view.
const CASH_TABLE = [
  { total: 10, price: '1100' },
  { total: 50, price: '5000' },
  { total: 110, price: '10000' },
  { total: 350, price: '30000' },
  { total: 700, price: '50000' },
];
// BuyToken table @0x13278c, 5 x 8: (grant, cost).
const TOKEN_TABLE = [[500, 5], [1100, 10], [3500, 30], [7500, 60], [15000, 100]];
// BuyFilm table @0x132764, 5 x 8: (grant, cost).
const FILM_TABLE = [[8, 8], [16, 15], [55, 50], [110, 95], [220, 190]];
// ExtraInfo/BuyExtra per-type index bounds @0x11bb00.
const EXTRA_BOUNDS = [55, 47, 113, 39];
// Present table: (idx, type, grant, card). Type -> currency: 0 intuition,
// 1 watch, 2 token, 3 profile pieces[card-1], 4 film, 5 cash, 6 coupon.
const PRESENT_TABLE = {
  1218: { type: 5, grant: 10, card: 0 },
  1221: { type: 1, grant: 10, card: 0 },
  1222: { type: 0, grant: 10, card: 0 },
  1223: { type: 3, grant: 1, card: 11 },
  1388: { type: 6, grant: 1, card: 0 },
};

// Legacy banner GETs @0x215d3c-0x216224: the guest URL must start with the
// 37-char prefix below (inlined mov/movk compares @0x215d7c-0x21600c), the
// name is the last path segment (@0x216014-34, query/fragment stripped
// @0x216044-78), and the length dispatches @0x216088-9c: 15 shop_left_0.png
// (@0x12d270, memcmp @0x2160f8), 10 shop_0.png (@0x122509, @0x2160c8) then
// free_0.png (@0x12b41f, @0x2160f0), 11 movie_0.png (@0x12990e, @0x2160e4),
// 12 coupon_0.png (@0x12991a, @0x2160ec), 9 epi_0.png (INLINE immediates
// @0x216104-28, no literal). Serve path @0x21612c builds 'banners/'+name
// ('banners/' @0x126575), reads APK assets/banners/<name> (virtual call
// @0x2161b0-1c) and answers 200 (mov w9,#0xc8 @0x216200). Query/fragment
// suffixes are stripped, so they never reach the asset lookup.
const BANNER_URL_PREFIX = 'http://dl.four33.co.kr/AUW/34/banner/'; // native ELF literal dl.four33.co.kr/AUW/34/banner/
const BANNER_NAMES = Object.freeze([
  'shop_left_0.png', // 374200 B, sha 8f173cac8bc2e5a5, 356x768
  'shop_0.png', // 107787 B, sha cbaa09973f028ebd, 450x224
  'free_0.png', // 95937 B, sha 4fe86d14c3d8e887, 509x115
  'movie_0.png', // 111325 B, sha 5a4b7fc67179df51, 432x96
  'coupon_0.png', // 82113 B, sha bfba9fe74d1bf1d9, 491x115
  'epi_0.png', // 128782 B, sha 7e628eb04dbd7bc0, 450x159
]);
function bannerAssetFor(url) {
  // Mirrors @0x216014-0x21612c: prefix match, last-segment name, strip
  // query/fragment, length+memcmp dispatch. Returns 'banners/<name>' or
  // null (anything else — unknown name, empty read — lands on the 404
  // + application/octet-stream leg @0x216224-44; a hit answers 200 +
  // image/png @0x216200-08/@0x216270-84). The 6 APK banners are staged
  // under public/assets6/banners/ (byte-identical extracts of the APK
  // assets/banners/ entries; BANNER_NAMES sizes/sha256 above are those
  // staged pins), so the port serves them from the staged tree, never
  // embedded.
  if (typeof url !== 'string' || !url.startsWith(BANNER_URL_PREFIX)) return null;
  let name = url.slice(BANNER_URL_PREFIX.length);
  const slash = name.lastIndexOf('/');
  if (slash >= 0) name = name.slice(slash + 1); // @0x216014: after last '/'
  const cut = name.search(/[#?]/); // @0x216044: strip query/fragment
  if (cut >= 0) name = name.slice(0, cut);
  if (!BANNER_NAMES.includes(name)) return null; // len+memcmp dispatch
  return `banners/${name}`;
}
// Named export for the shop host (the ea-banner-bytes route): StartRequestWebImage
// names shaped by the SET_07 rows 140-147 patterns resolve through the same
// dispatch — the bridge serves ONLY the 6 _0 names above (anything else 404s
// @0x216224-44); those 6 now ship staged under public/assets6/banners/, and
// the bridge names none offline (banner_list:[]) — so a SET_07-shaped name
// still resolves empty by design (never an error), while a legacy banner
// GET URL resolves to its staged banners/<name> file.
export { bannerAssetFor };
const CAP999 = 1000000000; // saturating currency cap = the player-visible max 1e9 (name kept): mov w9,#0xca00 @0x2253c8 + movk #0x3b9a,lsl#16 @0x2253cc (CI step b; verified: str [server+0x40] @0x2253e8)
const CAPTOKEN_LO = 999999000; // TradeToken min() base (overshoots to 1e9)

// Fresh (no state file) = ALL ZEROS: loader failure skips the memcpy @0x221a38
// (tbz w0 @0x221a38 -> @0x221c04), so the 14 preset words (quads @0x11bf20 /
// 0x11b2c0 / 0x11b780 / 0x119df8, applied by the loader @0x232954) reach only
// missing int keys inside an otherwise valid file — never a fresh server.
function blankState() {
  return {
    profile: 0, curEp: 0, lastClearEp: 0, lastClearMs: 0, nextMs: 0,
    lastClearCh: 0, film: 0, token: 0, cash: 0, watch: 0, intuition: 0,
    coupon: 0, rng: 0, push: 0, receive: 0,
    pieces: new Array(41).fill(0),
    scores: new Array(41).fill(0),
    status: new Array(30).fill(0),
    complete: new Array(30).fill(0),
    cleared: new Array(64).fill(0),
    ending: new Array(55).fill(0),
    presents: [], medals: [],
    collections: [[], [], [], []],
    extras: [[], [], [], []],
    discard: 0, syncInit: 0,
    aaf: 0, ab0: 0, // +0xaaf/+0xab0 story-save flags: read @0x221afc/@0x221b30,
    // cleared @0x221ba8/@0x221bd8, and NO setter to 1 exists anywhere in .text
    // (whole-.text capstone scan) — always 0, so the boot present seeding they
    // gate (@0x221b54-0xa0) never runs. Carried for the state map (AV18 §5).
    content: [new Array(51).fill(0), new Array(51).fill(0), new Array(51).fill(0), new Array(151).fill(0)],
    goal: new Array(751).fill(0),
    select: new Array(188).fill(0),
    summary: new Array(63).fill(0),
    tutorial: new Array(51).fill(0),
    // Pending (never persisted; zero-alloc): +0xc20 bonus flag, +0xc24 last
    // IAP idx, +0xc28 txn-open flag, +0xc2c next txn id. (+0xc30 save-fail is
    // not modelled: the port's store is infallible memory.)
    bonusFlag: 0, txnIdx: 0, txnOpen: 0, txnNext: 0,
  };
}

// Bridge int parser @0x1e5fbc (STRICT — step 1's "mod 2^32" was wrong):
// optional single '-' (@0x1e5fe0-ee, no '+'), UNBOUNDED zero-skip
// (@0x1e5ffc-1c), then 1..10 significant digits collected (@0x1e6038-68);
// an 11th significant digit fails (w1=0x22 via @0x1e61c8/@0x1e621c);
// positive fails iff bit31 set (@0x1e6208 tbnz), negative fails iff
// magnitude > 0x80000000 (@0x1e61f8-204); no-digit-at-all fails (w1=0x16
// @0x1e60e0). All-zero input succeeds as 0 (@0x1e60c4-10). Returns
// { value, end } or null on error. Stops at the first non-digit.
function parseBridgeInt(text, start) {
  let i = start;
  let neg = false;
  if (text[i] === '-') { neg = true; i += 1; }
  const digitsAt = i;
  while (text[i] === '0') i += 1;
  let digits = '';
  while (digits.length < 10 && text[i] >= '0' && text[i] <= '9') { digits += text[i]; i += 1; }
  if (i === digitsAt && digits === '') return null;
  if (text[i] >= '0' && text[i] <= '9') return null; // 11th digit -> w1=0x22
  let v = 0;
  for (const ch of digits) v = v * 10 + (ch.charCodeAt(0) - 48);
  if (!neg && v > 0x7fffffff) return null; // tbnz bit31 @0x1e6208
  if (neg && v > 0x80000000) return null; // b.ls @0x1e6200
  const value = (neg && v !== 0) ? -v : v; // no -0 (native w-regs)
  return { value, end: i };
}

// Full-consume variant used by the loader and collection pairs.
function parseBridgeIntFull(s) {
  const r = parseBridgeInt(s, 0);
  if (!r || r.end !== s.length) return null;
  return r.value;
}

const PARAM_DELIMS = '&\n\r ?';

function findParamKey(params, key, policy = null) {
  const rawAt = params.indexOf(key);
  if (rawAt < 0) return -1;
  if (rawAt === 0 || PARAM_DELIMS.includes(params[rawAt - 1])) return rawAt;
  if (!applyRoP6Patch(optPolicy(policy), 'ROP6-B24', 'offlineServer.paramBoundary', { key, rawAt })) {
    return rawAt;
  }
  let from = rawAt + 1;
  while (from < params.length) {
    const at = params.indexOf(key, from);
    if (at < 0) return -1;
    if (PARAM_DELIMS.includes(params[at - 1])) return at;
    from = at + 1;
  }
  return -1;
}

// Int param reader @0x22dee8: first occurrence of key, else default; value
// parsed by @0x1e5fbc (prefix, NOT full-consume); parse error -> default.
// Under ROP6-B24, requires start-of-string or delimiter before key.
function paramInt(params, key, def, policy = null) {
  const at = findParamKey(params, key, policy);
  if (at < 0) return def;
  const r = parseBridgeInt(params, at + key.length);
  return r ? r.value : def;
}

// Key-offset search @0x22dd2c: first occurrence offset, or -1.
function paramOffset(params, key, policy = null) {
  return findParamKey(params, key, policy);
}

// Split a param value on '&' (value runs to the next '&' or end).
function paramValue(params, key, policy = null) {
  const at = findParamKey(params, key, policy);
  if (at < 0) return null;
  const start = at + key.length;
  let end = params.indexOf('&', start);
  if (end < 0) end = params.length;
  return params.slice(start, end);
}

// Standard base64 over a byte array (alphabet @0x127a2e, '=' pad).
const B64ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function base64Encode(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64ABC[b0 >> 2];
    out += B64ABC[((b0 & 3) << 4) | (b1 >> 4)];
    out += (i + 1 < bytes.length) ? B64ABC[((b1 & 15) << 2) | (b2 >> 6)] : '=';
    out += (i + 2 < bytes.length) ? B64ABC[b2 & 63] : '=';
  }
  return out;
}

// Saturating add used by every currency grant: min(CAP999, a+b) computed
// overflow-safe exactly like the bridge (sub/cmp/csel @0x2253c8-0x2253dc;
// grant<1 keeps cash @0x2253e0-84, str [server+0x40] @0x2253e8).
function satAdd(cur, grant) {
  if (grant < 1) return cur;
  return (cur >>> 0) > ((CAP999 - grant) >>> 0) ? CAP999 : cur + grant;
}

// Sorted-set insert @0x22fcd4/@0x220f34: binary search, insert iff absent.
// Returns 1 if inserted, 0 if already present.
function sortedInsert(vec, v) {
  let lo = 0;
  let hi = vec.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (vec[mid] < v) lo = mid + 1;
    else hi = mid;
  }
  if (vec[lo] === v) return 0;
  vec.splice(lo, 0, v);
  return 1;
}

function sortedHas(vec, v) {
  let lo = 0;
  let hi = vec.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (vec[mid] < v) lo = mid + 1;
    else hi = mid;
  }
  return vec[lo] === v;
}

// Sync-field pair extractor @0x230cb8 (c_i/g_i/t_s): value of key up to '&',
// split on '^' into records, each record "A|B" with both ints fully consumed
// (@0x1e5fbc, end-ptr check @0x230e2c) and non-negative. Returns
// { present, pairs } or null when the key is present but the value is empty
// (cbz-len exit @0x230f50) or any record is malformed (parse-fail exits
// @0x230f60/0x230f68); the gate tbz-checks every extractor return (@0x22e070
// et al.), so null rejects -> 4001.
function extractPairs(params, key, policy = null) {
  const value = paramValue(params, key, policy);
  if (value === null) return { present: false, pairs: [] };
  if (value === '') return null;
  const pairs = [];
  for (const rec of value.split('^')) {
    const bar = rec.indexOf('|');
    if (bar < 0) return null;
    const a = parseBridgeIntFull(rec.slice(0, bar));
    const b = parseBridgeIntFull(rec.slice(bar + 1));
    if (a === null || b === null || a < 0 || b < 0) return null;
    pairs.push([a, b]);
  }
  return { present: true, pairs };
}

// Sync-field single extractor @0x231044 (s_s/s): value up to '&', split on
// '^', each record one fully-consumed (@0x231148) non-negative (bit31 test
// @0x231150) int. Empty value (cbz @0x2310d4) and malformed records (fail
// exit @0x231180) both return 0, which the gate rejects -> 4001.
function extractSingles(params, key, policy = null) {
  const value = paramValue(params, key, policy);
  if (value === null) return { present: false, vals: [] };
  if (value === '') return null;
  const vals = [];
  for (const rec of value.split('^')) {
    const v = parseBridgeIntFull(rec);
    if (v === null || v < 0) return null;
    vals.push(v);
  }
  return { present: true, vals };
}

function syncGateValidate(ci, gi, ss, sm, ts) {
  for (const [slot, field] of ci.pairs) {
    if ((((slot - 1) >>> 0) > 3)) return false;
    const bound = (slot === 4) ? 604 : 204;
    if (field >= bound) return false;
  }
  for (const [idx, val] of gi.pairs) if (idx > 3003 || val > 3) return false;
  for (const idx of ss.vals) if (idx >= 1504) return false;
  for (const idx of sm.vals) if (idx >= 504) return false;
  for (const [idx, val] of ts.pairs) if (idx > 203 || val > 3) return false;
  return true;
}

function applySync2BitPairs(buf, pairs) {
  let changed = 0;
  for (const [idx, val] of pairs) {
    const byte = idx >> 2;
    const shift = 6 - ((idx & 3) << 1);
    const mask = 3 << shift;
    if ((buf[byte] & mask) !== ((val & 3) << shift)) {
      buf[byte] = (buf[byte] & ~mask) | ((val & 3) << shift);
      changed = 1;
    }
  }
  return changed;
}

function applySync1BitVals(buf, vals) {
  let changed = 0;
  for (const idx of vals) {
    const byte = idx >> 3;
    const bit = 1 << (7 - (idx & 7));
    if ((buf[byte] & bit) === 0) {
      buf[byte] |= bit;
      changed = 1;
    }
  }
  return changed;
}

function applySyncContentPairs(st, pairs) {
  let changed = 0;
  for (const [slot, field] of pairs) {
    const base = (slot === 4) ? 153 : (slot - 1) * 51;
    const off = base + (field >> 2);
    const shift = 6 - ((field & 3) << 1);
    const mask = 3 << shift;
    const cur = tapeGet(st, off);
    if (cur === null) continue;
    if ((cur & mask) !== (1 << shift)) {
      tapeSet(st, off, (cur & ~mask) | (1 << shift));
      changed = 1;
    }
  }
  return changed;
}

// Sync gate @0x22dffc. Applies c_i/g_i/s_s/s/t_s from the request params.
// Returns 1 (changed), 2 (unchanged) or 3 (reject -> caller emits 4001).
function syncGate(st, params, policy = null) {
  const ci = extractPairs(params, 'c_i=', policy);
  const gi = extractPairs(params, 'g_i=', policy);
  const ss = extractSingles(params, 's_s=', policy);
  const sm = extractSingles(params, 's=', policy);
  const ts = extractPairs(params, 't_s=', policy);
  if (!ci || !gi || !ss || !sm || !ts || !syncGateValidate(ci, gi, ss, sm, ts)) return 3;
  let changed = 0;
  if (ci.present || gi.present || ss.present || sm.present) {
    if (st.syncInit === 0) { st.syncInit = 1; changed = 1; }
    changed |= applySyncContentPairs(st, ci.pairs);
    changed |= applySync2BitPairs(st.goal, gi.pairs);
    changed |= applySync1BitVals(st.select, ss.vals);
    changed |= applySync1BitVals(st.summary, sm.vals);
  }
  changed |= applySync2BitPairs(st.tutorial, ts.pairs);
  return changed ? 1 : 2;
}

// Flat snapshot tape: content_0/1/2 (51 each), content_3 (151), goal (751),
// select (188), summary (63), tutorial (51) = 1357 bytes. Mirrors the
// bridge's contiguous layout (server+0x560..+0xaaa).
const TAPE_SEGS = [
  ['content', 0, 0, 51], ['content', 1, 51, 51], ['content', 2, 102, 51],
  ['content', 3, 153, 151], ['goal', -1, 304, 751], ['select', -1, 1055, 188],
  ['summary', -1, 1243, 63], ['tutorial', -1, 1306, 51],
];
function tapeGet(st, off) {
  if (off < 0 || off >= 1357) return null;
  for (const [k, i, base, len] of TAPE_SEGS) {
    if (off >= base && off < base + len) {
      return (i < 0 ? st[k] : st[k][i])[off - base];
    }
  }
  return null;
}
function tapeSet(st, off, v) {
  for (const [k, i, base, len] of TAPE_SEGS) {
    if (off >= base && off < base + len) {
      (i < 0 ? st[k] : st[k][i])[off - base] = v & 255;
      return;
    }
  }
}

// Profile helpers @0x22130c/@0x22131c/@0x22133c.
function profileValid(p) { // 1..42 (unsigned wraparound: p=0 fails)
  return (((p - 1) >>> 0) <= 41) ? 1 : 0;
}
function profilePrice(p) { // @0x22131c: 1..20 -> 1, 21..42 -> 5, else 0
  if (((p - 21) >>> 0) <= 21) return 5;
  return profileValid(p);
}
function profileCost(p) { // @0x22133c: 1..11 -> 1000, else 0
  return (((p - 1) >>> 0) <= 10) ? 1000 : 0;
}

// Leader score shared by Login/InviteFriend/RecieveGift: 0x22130c(P) ?
// scores[P-1] : 0. For P=42 the strict-original read lands on chapter_status[0]
// (+0x1a4); under ROP6-B24, strictly bounded < st.scores.length.
function leaderScore(st, policy = null) {
  const p = st.profile;
  if (!profileValid(p)) return 0;
  if (p - 1 >= st.scores.length) {
    if (applyRoP6Patch(optPolicy(policy), 'ROP6-B24', 'offlineServer.leaderScoreBounds', { profile: p })) return 0;
    return st.status[0];
  }
  return st.scores[p - 1];
}

function hasAnyNonZero(arr) {
  for (let i = 0; i < arr.length; i += 1) {
    if (arr[i] !== 0) return true;
  }
  return false;
}

// Theatre flag: 1 iff ANY scanned state byte/word is nonzero. Two variants
// exist in strict-original: the shared helper @0x222c54 scans SIX regions
// (ladder + content_3 + summary + content_0/1/2), while inline login/checkMarket
// scans cover only the first FIVE (no content_2). Under ROP6-B24, all 4 routes
// scan all 6 regions uniformly.
function theatreFlag(st, six, policy = null) {
  for (let i = 0; i < 64; i += 1) {
    if (st.cleared[i] !== 0) return 1; // +0x294, 64 words
  }
  const regions = [st.content[3], st.summary, st.content[0], st.content[1]];
  for (const r of regions) {
    if (hasAnyNonZero(r)) return 1;
  }
  if (!hasAnyNonZero(st.content[2])) return 0;
  if (six || applyRoP6Patch(optPolicy(policy), 'ROP6-B24', 'offlineServer.theatreFlag', { six: false })) {
    return 1;
  }
  return 0;
}

// ---- Gacha draw @0x221350 (exact integer-op replication via BigInt) ----
// The bridge advances st.rng through magic-division LCG steps and pays out
// one of 6 outcome classes. All arithmetic below mirrors the arm64 op by op
// (u32/u64 wrap, umulh, msub). Returns null on cost failure (caller emits
// RST:0), else { type, idx, qty, totalQty, score, totalScore, enable }.
const M32 = (1n << 32n) - 1n;
const M64 = (1n << 64n) - 1n;
function umulh(a, b) { // BigInt in/out: high 64 of the 128-bit product
  return ((a * b) >> 64n) & M64;
}

function gachaLcgA(rng) {
  // @0x2213f8-0x221450. In: rng u32. Out: { x9, roll } (Numbers, u32).
  // Magic x13 = 1 | 0x2<<16 | 0x1<<48 (mov @0x221408 / movk lsl#16 @0x221410 /
  // movk lsl#48 @0x22141c; raw words 0xd280002d/0xf2a0004d/0xf2e0002d).
  const r32 = BigInt(rng >>> 0);
  const t = Number((r32 + 0x80000001n) & M32);
  const r = (t >= 0x80000002) ? r32 : 0n;
  const p = (r * 0xbc8fn) & M64;
  let q = umulh(p, 0x0001000000020001n);
  q = (q >> 15n) & M64;
  q = (q - ((q << 31n) & M64)) & M64;
  const x9full = (r * 0xbc8fn + q) & M64; // umaddl: full 64-bit x9
  const x9 = Number(x9full & M32);
  const d = Number(((x9full * 0x51eb851fn) & M64) >> 37n);
  const w12 = Number((BigInt(x9) - BigInt(d) * 100n) & M32);
  return { x9, roll: w12 };
}

function gachaProfilePick(x9in) {
  // @0x221460-0x2214ac (path A pick). In: x9 u32. Out: { rngNext, p }.
  const t9 = BigInt((x9in > 1) ? x9in : 1);
  const m = (t9 * 0xbc8fn) & M64;
  const h = umulh(m, 0x0000000200000005n);
  const d = (m - h) & M64;
  let x10 = (h + (d >> 1n)) & M64;
  x10 = (x10 >> 30n) & M64;
  x10 = (x10 - ((x10 << 31n) & M64)) & M64;
  const x15 = (m + x10) & M64;
  const q = Number(((x15 * 0x63e7063fn) & M64) >> 36n);
  const p = Number((x15 - BigInt(q) * 41n) & M32);
  return { rngNext: Number(x15 & M32), p };
}

function gachaProfilePickB(rng) {
  // @0x221584-0x2215e8 (path B pick). In: rng u32. Out: { rngNext, p }.
  // Same magic x15 = 1 | 0x2<<16 | 0x1<<48 (@0x221594/@0x2215a0/@0x2215ac;
  // raw 0xd280002f/0xf2a0004f/0xf2e0002f).
  const r32 = BigInt(rng >>> 0);
  const t = Number((r32 + 0x80000001n) & M32);
  const r = (t >= 0x80000002) ? r32 : 0n;
  const p = (r * 0xbc8fn) & M64;
  let q = umulh(p, 0x0001000000020001n);
  q = (q >> 15n) & M64;
  q = (q - ((q << 31n) & M64)) & M64;
  const x16 = Number((r * 0xbc8fn + q) & M32);
  const qq = Number((BigInt(x16) * 0x63e7063fn) >> 36n);
  const w12 = Number((BigInt(x16) - BigInt(qq) * 41n) & M32);
  return { rngNext: x16, p: w12 };
}

// Any-profile-improvable scan (@0x22173c / @0x2213a4): true unless every
// profile is maxed (pieces[i] >= max AND scores[i] > 49 for all 41).
// max: csinc-lo @0x2213b4-3b8 / @0x221750-54 yields 5 for i>=20 else 1
// (the else leg is wzr+1, NOT 0) — identical to profilePrice(i+1).
function gachaEnable(st) {
  for (let i = 0; i < 41; i += 1) {
    const idx = i - 20;
    const max = (((idx >>> 0) <= 0x15) ? 5 : 1);
    if (st.pieces[i] < max) return 1;
    if (st.scores[i] <= 49) return 1; // b.le @0x221768 / @0x2213cc
  }
  return 0;
}

function resolveGachaTokenBase(st, paidByToken, rngBefore, qty, policy) {
  if (paidByToken) return st.token;
  if (applyRoP6Patch(optPolicy(policy), 'ROP6-B24', 'offlineServer.gachaCouponTokenBase', { token: st.token, rngBefore, qty })) {
    return st.token;
  }
  return rngBefore;
}

function gachaDraw(st, gtype, policy = null) {
  const out = { type: 3, idx: 0, qty: 0, totalQty: 0, score: 0, totalScore: 0, enable: 1 };
  let paidByToken = false;
  if (gtype === 1) {
    if (st.token < 1000) return null;
    st.token -= 1000;
    // Profile scan @0x221398: fail (tokens kept deducted) if all maxed.
    // Same shape as gachaEnable: pieces<max (b.lt @0x2213c0) or
    // scores<=49 (b.le @0x2213cc) improves; max is 5/1 (csinc @0x2213b8).
    let any = false;
    for (let i = 0; i < 41; i += 1) {
      const idx = i - 20;
      const max = (((idx >>> 0) <= 0x15) ? 5 : 1);
      if (st.pieces[i] < max || st.scores[i] <= 49) { any = true; break; }
    }
    if (!any) return null;
    const { rngNext, p } = gachaProfilePickB(st.rng);
    st.rng = rngNext | 0;
    applyProfilePrize(st, out, p);
    out.enable = gachaEnable(st);
    return out;
  }
  if (gtype === 0) {
    if (st.token >= 500) {
      st.token -= 500;
      paidByToken = true;
    } else {
      if (st.coupon < 1) return null;
      st.coupon -= 1;
    }
  } else {
    return null; // @0x221374: gType not in {0,1} -> ret (fail)
  }
  const rngBefore = st.rng;
  const { x9, roll } = gachaLcgA(st.rng);
  if (roll <= 49) {
    const { rngNext, p } = gachaProfilePick(x9);
    st.rng = rngNext | 0;
    applyProfilePrize(st, out, p);
  } else if (roll <= 59) {
    st.rng = x9 | 0;
    const qty = (x9 % 5) + 1;
    out.type = 0; out.qty = qty;
    st.intuition = satAdd(st.intuition, qty);
    out.totalQty = st.intuition;
  } else if (roll <= 69) {
    st.rng = x9 | 0;
    const qty = (x9 % 5) + 1;
    out.type = 1; out.qty = qty;
    st.watch = satAdd(st.watch, qty);
    out.totalQty = st.watch;
  } else if (roll <= 79) {
    st.rng = x9 | 0;
    const qty = (x9 % 5) + 1;
    out.type = 4; out.qty = qty;
    st.film = satAdd(st.film, qty);
    out.totalQty = st.film;
  } else if (roll <= 89) {
    // Type 2 reads a STALE w10 as the old token in strict-original: on the
    // token-paid path that is st.token; on the coupon path it is rngBefore
    // (@0x221834). Under ROP6-B24, always uses st.token.
    st.rng = x9 | 0;
    const qty = (x9 % 10) * 100 + 100;
    out.type = 2; out.qty = qty;
    const old = resolveGachaTokenBase(st, paidByToken, rngBefore, qty, policy);
    st.token = ((old >>> 0) > (((CAP999 - qty) >>> 0))) ? CAP999 : (old + qty) | 0;
    out.totalQty = st.token;
  } else {
    st.rng = x9 | 0;
    const qty = (x9 % 10) + 1;
    out.type = 5; out.qty = qty;
    st.cash = satAdd(st.cash, qty);
    out.totalQty = st.cash;
  }
  out.enable = gachaEnable(st);
  return out;
}

// Shared profile-prize update (paths A @0x2216a0 and B @0x2216f0).
function applyProfilePrize(st, out, p) {
  const max = ((((p - 20) >>> 0) <= 21) ? 5 : 1);
  const cur = st.pieces[p];
  const mn = Math.min(max, cur);
  const nv = (cur < 0) ? 0 : mn;
  st.pieces[p] = nv;
  let score = st.scores[p];
  if (score < 0) score = 0;
  else if (score > 50) score = 50;
  st.scores[p] = score;
  out.type = 3; out.idx = p + 1; out.qty = 1;
  if (nv < max) {
    st.pieces[p] = nv + 1;
    out.totalQty = nv + 1;
    out.totalScore = score;
  } else {
    let gain = 50 - score;
    if (gain < 20) gain = 20;
    st.scores[p] = score + gain;
    out.score = gain;
    out.totalQty = mn;
    out.totalScore = score + gain;
  }
}

// ---- Present apply @0x23224c ----
// Returns null for an unknown itemIndex (caller still emits, with
// ITEM_TYPE -1 and zeros), else { type, qty, total, card, claimedNow }.
function presentApply(st, itemIdx) {
  const e = PRESENT_TABLE[itemIdx];
  if (!e) return null;
  const cur = presentCurrency(st, e);
  if (sortedHas(st.presents, itemIdx)) {
    return { type: e.type, qty: 0, total: cur, card: e.card, claimedNow: 0 };
  }
  let total;
  if (e.type === 3) {
    const max = profilePrice(e.card);
    total = Math.min(max, cur + e.grant);
    st.pieces[e.card - 1] = total;
  } else {
    total = satAdd(cur, e.grant);
    setPresentCurrency(st, e, total);
  }
  sortedInsert(st.presents, itemIdx);
  return { type: e.type, qty: e.grant, total, card: e.card, claimedNow: 1 };
}

function presentCurrency(st, e) {
  switch (e.type) {
    case 0: return st.intuition;
    case 1: return st.watch;
    case 2: return st.token;
    case 3: return st.pieces[e.card - 1];
    case 4: return st.film;
    case 5: return st.cash;
    case 6: return st.coupon;
    default: return 0;
  }
}

function setPresentCurrency(st, e, v) {
  switch (e.type) {
    case 0: st.intuition = v; break;
    case 1: st.watch = v; break;
    case 2: st.token = v; break;
    case 4: st.film = v; break;
    case 5: st.cash = v; break;
    case 6: st.coupon = v; break;
    default: break;
  }
}

// ---- Legacy serializers ----

// Index keys are formatted with "%03zu" (@0x120337, used @0x238304); echo VALUES use plain
// to_string, so keys are padded ("000") while values are bare (0).
function pad3(i) {
  const s = String(i);
  return (s.length >= 3) ? s : ('000' + s).slice(-3);
}

// Chapter serializer @0x2360fc(prefix, array, 30): ChapterStatus passes
// ("STATUS_", +0x1a4), CheckClearChapter ("COMPLETE_YN_", +0x21c).
// Per item: ,"CHAPTER_<ooo>":<i>,"<P>_<ooo>":<v> (numeric, unquoted).
function serializeChapters(prefix, arr) {
  let out = '{"RST":1';
  for (let i = 0; i < 30; i += 1) {
    out += `,"CHAPTER_${pad3(i)}":${i},"${prefix}${pad3(i)}":${arr[i]}`;
  }
  return out + '}';
}

// Ending serializer @0x2364dc("ENDING_IDX_", "STATUS_", +0x394, 55).
// Per item: ,"ENDING_IDX_<ooo>":<i>,"STATUS_<ooo>":<v>.
function serializeEndings(arr) {
  let out = '{"RST":1';
  for (let i = 0; i < 55; i += 1) {
    out += `,"ENDING_IDX_${pad3(i)}":${i},"STATUS_${pad3(i)}":${arr[i]}`;
  }
  return out + '}';
}

// Collection/extra serializer @0x236968(prefixA, prefixB, base): 4 vectors;
// EMPTY vectors are SKIPPED and the output ordinal compacts (w24 @0x2369f0).
// Per vector: ,"<A>_<ooo>":<type>,"<B>_<ooo>":[e0,e1,...].
function serializeVectors(prefixA, prefixB, vecs) {
  let out = '{"RST":1';
  let ord = 0;
  for (let t = 0; t < 4; t += 1) {
    const vec = vecs[t];
    if (vec.length === 0) continue;
    out += `,"${prefixA}${pad3(ord)}":${t},"${prefixB}${pad3(ord)}":[${vec.join(',')}]`;
    ord += 1;
  }
  return out + '}';
}

// HaveProfileImage @0x236e24(+0x5c, 41, +0x100, 41): 42 rows (w = 0..41).
// Row w reads pieces[w]/scores[w] (NOT w-1); row 0 is short-string "0"s and
// row 41 reads past both 41-long arrays in strict-original (scores[0] /
// status[0]); under ROP6-B24, strictly bounded < length (0).
function profilePieceAt(st, w, policy = null) {
  if (w >= st.pieces.length) {
    if (applyRoP6Patch(optPolicy(policy), 'ROP6-B24', 'offlineServer.serializeProfilesBounds', { field: 'piece', w })) return 0;
    return st.scores[0];
  }
  return st.pieces[w];
}

function profileScoreAt(st, w, policy = null) {
  if (w >= st.scores.length) {
    if (applyRoP6Patch(optPolicy(policy), 'ROP6-B24', 'offlineServer.serializeProfilesBounds', { field: 'score', w })) return 0;
    return st.status[0];
  }
  return st.scores[w];
}

function serializeProfiles(st, policy = null) {
  let out = '{"RST":1,"U_ID":1,"PROFILE_CNT":42';
  for (let w = 0; w <= 41; w += 1) {
    const o = pad3(w);
    let piece;
    let score;
    if (w === 0) {
      piece = '0'; score = '0'; // magic short-string "0" (@0x237004/0x2370b0)
    } else {
      const raw = profilePieceAt(st, w, policy);
      piece = String(raw < 0 ? 0 : Math.min(profilePrice(w), raw));
      const rs = profileScoreAt(st, w, policy);
      score = String(rs < 0 ? 0 : (rs > 50 ? 50 : rs)); // cap u32 @0x132760 = 50
    }
    const price = profileCost(w);
    out += `,"PROFILE_IDX_${o}":${w},"PROFILE_PIECE_${o}":${piece},`
      + `"PROFILE_SCORE_${o}":${score},"PROFILE_PRICE_${o}":${price},`
      + `"PROFILE_MAX_${o}":${(w === 0) ? 0 : 50}`;
  }
  return out + '}';
}

// Login profile builder @0x2372b0(out, profile, score, film, token, cash,
// coupon, receive).
function buildProfile(st, profile, score) {
  const yn = st.receive !== 0 ? 'Y' : 'N';
  return '{"RST":1,"U_ID":1,"PROFILE_NUM":' + profile
    + ',"PROFILE_SCORE":' + score
    + ',"MAX_FILM":5,"FILM":' + st.film
    + ',"FILM_USE_DT":0'
    + ',"TOKEN":' + st.token
    + ',"CASH":' + st.cash
    + ',"GIFT_CNT":0,"GIFT_TOKEN_WATING_TIME":0' // 0x11f857 (sic WATING)
    + ',"INVITE_BONUS_TOKEN":0,"SOCIAL_SCORE":0' // 0x11cf64
    + ',"PUSH_ADMISSION_YN":0,"RECHARGE_NOTI":0' // 0x12eb38
    + ',"TABTOPAY":0,"PROG":0,"COUPON_VISIBLE":1' // 0x127ab2
    + ',"CPI_TYPE":0,"CAULY":0' // 0x11ed44
    + ',"RECEIVE_MSG_YN":"' + yn // 0x121ea9 + Y/N @0x23759c
    + '","CPI":"0","GATCHA_COUPON":' + st.coupon // 0x130d02
    + '}';
}

// Badge builder @0x237e68(26), called once with count 26 @0x238728: fully
// static. Per i: ,"BADGE_<ooo>":<n>,"BADGE_STR_<ooo>":"<s>","BADGEREC_<ooo>":<v>
// (the STR value IS closed — x25 = `","BADGEREC_` @0x11cf8d is appended
// after every s @0x2381a0; step 1's "never closed" was wrong).
function buildBadges() {
  let out = '{"RST":1';
  for (let i = 0; i < 26; i += 1) {
    let n = 0;
    let s = '';
    let v = 0;
    if (i === 14) { n = 3; } // @0x238048 falls through to the ":0" leg
    else if (i === 15) { n = 3; v = 1; }
    else if (i === 23) { n = 3; s = '100+10'; }
    else if (i === 24) { n = 3; s = '300+50'; v = 1; }
    else if (i === 25) { n = 3; s = '500+200'; }
    const o = pad3(i);
    out += `,"BADGE_${o}":${n},"BADGE_STR_${o}":"${s}","BADGEREC_${o}":${v}`;
  }
  return out + '}';
}

// Price lists (static views @0x44e378/0x44e388/0x44e398).
const PRICE_FILM = '{"RST":1,"VALUE_000":8,"DISC_000":8,"VALUE_001":16,"DISC_001":15,"VALUE_002":55,"DISC_002":50,"VALUE_003":110,"DISC_003":95,"VALUE_004":220,"DISC_004":190}';
const PRICE_TOKEN = '{"RST":1,"VALUE_000":500,"DISC_000":5,"VALUE_001":1100,"DISC_001":10,"VALUE_002":3500,"DISC_002":30,"VALUE_003":7500,"DISC_003":60,"VALUE_004":15000,"DISC_004":100}';
const PRICE_CASH = '{"RST":1,"VALUE_000":"10","DISC_000":"1100","VALUE_001":"50","DISC_001":"5000","VALUE_002":"110","DISC_002":"10000","VALUE_003":"350","DISC_003":"30000","VALUE_004":"700","DISC_004":"50000"}';

// Static fn map @0x44e3a8, 14 x 0x20 (fn view, json view), in table order.
const STATIC_FN = [
  ['CheckReciveBox', '{"RST":1}'], // sic Recive
  ['GetSocailPoint', '{"RST":1,"BOAST_SOCIAL_POINT":0,"GIFT_TOKEN_SOCIAL_POINT":0,"TOKEN_SOCIAL_POINT":0,"INVITE_SOCIAL_POINT":0}'], // sic Socail
  ['IsVoice', '{"RST":1}'],
  ['CheckTakeTokenM', '{"RST":1}'],
  ['CheckTakeTokenS', '{"RST":1}'],
  ['IsBeginning', '{"RST":1,"NEED_TOKEN_YN":"N","ITEM_TYPE":-1,"QTY":0}'],
  ['GetMaxValue', '{"RST":1,"UNIT_000":"TOKEN","PRICE_000":10,"UNIT_001":"TOKEN","PRICE_001":50,"UNIT_002":"CASH","PRICE_002":1}'],
  ['GetGachaList', '{"RST":1,"A_PRICE":500,"B_PRICE":1000}'],
  ['ynGacha', '{"RST":1}'],
  ['GetSocialPoint', '{"RST":1,"SOCIAL_POINT":0}'],
  ['InviteCount', '{"RST":1,"INVITE_COUNT":0}'],
  ['RewardByInvite', '{"RST":1,"INVITE_COUNT_0":10,"UNIT_0":"FILM","QTY_0":5,"INVITE_COUNT_1":20,"UNIT_1":"TOKEN","QTY_1":10,"INVITE_COUNT_2":30,"UNIT_2":"CASH","QTY_2":1}'],
  ['InvitedList', '{"RST":1}'],
  ['MailBoxLimitMessage', '{"RST":1,"MSG":""}'],
];

// ---- Remaining legacy response literals (all verified by dump) ----
const L_TOKEN_HEAD = '{"RST":1,"TOKEN":'; // 0x12022a
const L_TOKEN_MID = ',"TOKEN":'; // 0x120232 (dup literal at 0x12df18, used by BuyWatch)
const L_FILM_HEAD = '{"RST":1,"FILM":'; // 0x11d69b
const L_FILM_MID = ',"FILM":'; // 0x11ceb8
const L_CASH_MID = ',"CASH":'; // 0x121e01
const L_WATCH_HEAD = '{"RST":1,"WATCH":'; // 0x123d4c
const L_WATCH_MID = ',"WATCH":'; // 0x11e19f
const L_INT_HEAD = '{"RST":1,"INTUITION":'; // 0x120bf4
const L_GETPROP = '{"RST":1,"MAX_FILM":5,"FILM":'; // 0x129c3e
const L_BUYMAX = '{"RST":1,"MAX_FILM":5,"CASH":'; // 0x126600
const L_MISSION_IDX = '{"RST":1,"MISSION_IDX":'; // 0x12b5cd
const L_CHAPTER_LAST = '{"RST":1,"CHAPTER":'; // 0x125ca7
const L_CHAPTER_NAME = ',"NAME":""}'; // 0x121dc1
const L_EXTRA_YN = '{"RST":1,"PURCHASE_YN":"'; // 0x1226cc
const L_EXTRA_TAIL = '","UNIT":"TOKEN","PRICE":0}'; // 0x12c907
const L_YNRECV = '{"RST":1,"RECEIVE_MSG_YN":"'; // 0x125cc8
const L_TAKE = '{"RST":1,"GET_TOKEN":0,"TOKEN":'; // 0x12fa25
const L_GETCOLL = '{"RST":1,"TOTAL_TOKEN":'; // 0x130bfc
const L_REVIEW = '{"RST":1,"SEND_CASH":0,"CASH":'; // 0x12be50
const L_ITEMTYPE = '{"RST":1,"ITEM_TYPE":2,"ITEM_IDX":0,"QTY":1,"TOTAL":'; // 0x130334
const L_SCORE_MID = ',"SCORE":0,"TOTAL_SCORE":'; // 0x12302d
const L_GIFT_LEG = '{"RST":1,"BONUS_TOKEN":0,"COUPON_RECEIVE":0,"INVITE_GIFT_ITEM":0,"INVITE_GIFT_ITEM_QTY":0,"PROFILE_SCORE":0,"TOTAL_COUPON_QTY":0,"TOTAL_INVITE_COUNT":0,"TOTAL_INVITE_GIFT_ITEM_QTY":0,"TOTAL_PROFILE_SCORE":'; // 0x12713d
const L_GIFT_TOK = ',"TOTAL_TOKEN":'; // 0x129056
const L_REVENGE_HEAD = '{"RST":'; // 0x12b5e5 (0x11c5d5 is a 7B-coincidence head)
const L_REVENGE_MID = ',"REVENGE_FILM":0,"FILM":'; // 0x12026e (dup; same bytes)
const L_BUYBEGIN = '{"RST":1,"ITEM_TYPE":2,"REST":'; // 0x1226f7
const L_BUYREV = '{"RST":1,"REVENGE_FILM":0,"FILM":'; // 0x11ce9f
const L_TVOL = '{"RST":1,"PURCHASE_YN":"Y","PRICE":0,"FILM_USE_DT":0}'; // 0x1252cb
const L_DEAL = '{"RST":1,"DEAL_ID":'; // 0x121562
const L_DEAL_PID = ',"PRODUCT_ID":"myst_and_cash_00'; // 0x12c96e
const L_PRESENT_HEAD = '{"RST":1,"ITEM_TYPE":'; // 0x11d6ac
const L_QTY = ',"QTY":'; // 0x12849c
const L_TQTY = ',"TOTAL_QTY":'; // 0x124639
const L_CARD = ',"PROFILE_CARD_IDX":'; // 0x12be6f
const L_BUYPROF_MID = ',"PURCHACE_PROFILE_INDEX":'; // 0x12c923 (sic PURCHACE)
const L_BUYPROF_PIECE = ',"PROFILE_PIECE":'; // 0x11ece1
const L_ALLVOICE = '{"RST":1,"BUYING_POSSIBLE":"N","CASH":'; // 0x130c14
const L_ALLVOICE_TAIL = ',"PART1_PURCHASE_YN":"Y","NO_PAID_CNT":0}'; // 0x12d374
const L_ALLCPI = '{"RST":1,"GET_CASH":0,"TOTAL_CASH":'; // 0x130c49
const L_ALLCPI_TAIL = ',"MSG":""}'; // 0x11c5dd
const L_SEND3 = '{"RST":1,"PRICE":"0","CURRENCY":"KRW"}'; // 0x127981
const L_GACHA_COUPON = ',"GATCHA_COUPON":'; // 0x12023c
const L_GACHA_TYPE = ',"ITEM_TYPE":'; // 0x11d68d
const L_GACHA_IDX = ',"ITEM_IDX":'; // 0x12f9df
const L_GACHA_SCORE = ',"PROFILE_SCORE":'; // 0x12decf (0x127196 is a mid-literal coincidence)
const L_GACHA_TSCORE = ',"TOTAL_PROFILE_SCORE":'; // 0x11f799
const L_GACHA_ENABLE = ',"B_GATCHA_ENABLE":'; // 0x12300c
const L_GETURL = '{"RST":1,"NOTICE_URL":"","REVIEW_REWARD_URL":"","HELP_URL":"","COUPON_URL":"moderncity://command","CUSTOMER_CENTER_URL":"","NOTICE_CNT":0}'; // 0x12e99a
const L_KAKAO = '{"RST":1,"BOAST_MSG":"","GIFT_CASH_MSG":"","GIFT_CASH_MSG_BUTTON":"","GIFT_CASH_MSG_IMG_URL":"","GIFT_CASH_MSG_T_ID":"","GIFT_TOKEN_MSG":"","INVITE_MSG_1":"","INVITE_MSG_2":"","INVITE_MSG_3":"","INVITE_MSG_BUTTON":"","INVITE_MSG_IMG_URL":"","INVITE_MSG_T_ID":""}'; // 0x129b25
const L_EXIST = '{"RST":1,"REMAIN_TIME":0}'; // 0x129af0
const L_REG = '{"RST":1,"U_ID":1}'; // 0x12710f

// ---- Game route handlers (composer order) ----
// Each returns the JSON body string. State writes happen inline, exactly at
// the bridge's program points (no deferred effects).

function rLogin(st, _params, policy = null) {
  return L_LOGIN_HEAD + st.push + L_THEATRE_MID + theatreFlag(st, false, policy) + L_LOGIN_MID + st.cash + L_LOGIN_TAIL;
}

function rCheckMarket(st, _params, policy = null) {
  return L_CHECK_HEAD + st.push + L_THEATRE_MID + theatreFlag(st, false, policy) + L_CHECK_TAIL;
}

function rCheckDisplay(st, _params, policy = null) {
  // Same JSON shape, but display calls the SIX-region helper (bl @0x222c54
  // @0x223f68; sole callers {0x223f68, 0x224320}) while market/login
  // inline-scan FIVE regions (no +0x5c6) in strict-original; under ROP6-B24
  // all four routes scan all 6 regions uniformly.
  return L_CHECK_HEAD + st.push + L_THEATRE_MID + theatreFlag(st, true, policy) + L_CHECK_TAIL;
}

function rSetPushSwitch(st, params, policy = null) {
  const v = paramInt(params, 'cps=', st.push, policy);
  if (v === 0 || v === 1) {
    st.push = v; // store + persist-iff-changed; save-fail flag is host-side
    return L_PUSH_HEAD + v + '}';
  }
  return L_PUSH_BAD;
}

function rLobbyStatus(st, _params, policy = null) {
  // +10 bonus consume @0x2242e8: flag -> min(cash, 999999990)+10.
  if (st.bonusFlag !== 0) {
    st.bonusFlag = 0;
    st.cash = Math.min(st.cash, 999999990) + 10;
  }
  return L_LOBBY_HEAD + theatreFlag(st, true, policy) + L_LOBBY_MID + 0 + L_LOBBY_MID2
    + st.cash + L_POINT_TYPO_LOBBY + st.cash + L_LOBBY_TAIL;
}

function rMyInfo(st) {
  return L_MYINFO_HEAD + st.cash + L_MYINFO_TAIL;
}

function rUserStatus(st) {
  return L_MYINFO_HEAD + st.cash + L_POINT_TYPO + st.cash + L_MYINFO_TAIL;
}

function rEpisodeStatus(st) {
  // Item i switch: 3 iff cleared[i] != 0 else 2 (@0x224588/@0x224650).
  let out = L_EP_STATUS_HEAD;
  for (let i = 0; i < 64; i += 1) {
    if (i > 0) out += ',';
    out += L_EP_ITEM_HEAD + i + L_EP_ITEM_MID + (st.cleared[i] !== 0 ? 3 : 2) + '}';
  }
  return out + L_EP_STATUS_TAIL;
}

function rEpisodeBegin(st, params, policy = null) {
  const e = paramInt(params, 'e_i=', -1, policy);
  if (!((e >>> 0) < 0x40)) return L_INVALID_EPISODE;
  if (e !== st.curEp) st.curEp = e; // store + persist-iff-changed
  return L_PLAIN_OK;
}

function rEpisodeVerify(st, params, policy = null) {
  const i = paramInt(params, 'i=', -1, policy);
  if (!((i >>> 0) < 0x40)) return L_INVALID_EPISODE;
  return L_PLAIN_OK;
}

// +0x2c/+0x30 update shared by episode/clear and mission/clear (@0x22496c):
// c in [0,10000]: +0x2c = c; +0x30 = max(+0x30, min(10000, c+1)).
function applyMissionPair(st, c) {
  if (!((c >>> 0) <= 10000)) return { wrote30: false };
  const old2c = st.lastClearMs;
  st.lastClearMs = c;
  const cand = (c !== 10000) ? c + 1 : 10000; // cinc-vs-10000 @0x22497c
  let wrote30 = false;
  if (cand > st.nextMs) { st.nextMs = cand; wrote30 = true; }
  return { wrote30, same2c: old2c === c };
}

function rEpisodeClear(st, params, policy = null) {
  const gate = syncGate(st, params, policy); // @0x2248c8: sync fields apply FIRST
  if (gate === 3) return L_SYNC_4001;
  const cEp = paramInt(params, 'c_ep_i=', st.curEp, policy);
  const cMs = paramInt(params, 'c_ms_i=', -1, policy);
  const tEp = paramInt(params, 't_ep_i=', -1, policy);
  let persist = (gate === 1) ? 1 : 0;
  if (((cEp >>> 0) <= 0x3f)) {
    const old24 = st.curEp;
    const old28 = st.lastClearEp;
    const oldArr = st.cleared[cEp];
    st.curEp = cEp;
    st.lastClearEp = cEp;
    st.cleared[cEp] = 1; // u32 array store @0x22495c (NOT a bit ladder)
    // w8 = (redundant clear) || (gate changed) (@0x224950-0x224968).
    if ((old28 === cEp && old24 === cEp && oldArr === 0) || gate === 1) persist = 1;
    else persist = 0;
  }
  const ms = applyMissionPair(st, cMs);
  if (cMs >= 0 && cMs <= 10000 && ms.same2c) persist = 1; // csinc @0x224984
  if (ms.wrote30) persist = 1;
  void persist; // in-memory store: persist is a host serialize() concern
  const idx = ((tEp >>> 0) < 0x40) ? tEp : -1; // csinv @0x224ad4
  const sw = ((tEp >>> 0) < 0x40) ? 2 : 0; // cset+lsl @0x224b18-0x224b20
  return L_CLEAR_HEAD + idx + L_CLEAR_MID + sw + '}';
}

function rMissionClear(st, params, policy = null) {
  const gate = syncGate(st, params, policy); // @0x2249dc
  if (gate === 3) return L_SYNC_4001;
  const cEp = paramInt(params, 'c_ep_i=', st.curEp, policy);
  const clMs = paramInt(params, 'cl_ms_i=', -1, policy);
  let persist = (gate === 1) ? 1 : 0;
  if (((cEp >>> 0) <= 0x3f)) {
    if (st.curEp !== cEp) { st.curEp = cEp; persist = 1; }
  }
  const ms = applyMissionPair(st, clMs);
  if (clMs >= 0 && clMs <= 10000 && ms.same2c) persist = 1;
  if (ms.wrote30) persist = 1;
  void persist;
  return L_PLAIN_OK;
}

function rSyncUp(st, params, policy = null) {
  const gate = syncGate(st, params, policy); // @0x224a9c
  if (gate === 3) return L_SYNC_4001;
  return L_PLAIN_OK; // gate==1 persists host-side; body is plain OK
}

function rSyncDown(st) {
  // @0x22e698 (len 0x163c): never-synced (syncInit==0) -> static; else the
  // full leg. c_i carries FOUR blobs (step 1's "3 blobs" was wrong — the
  // 4th loop @0x22e838-0x22ecf4 encodes content_3[0..150] (+0x5f9 base,
  // +0x5fb addressing with [-2]-relative reads):
  // c0/c1/c2 = 51B fixed via @0x2317d4, c3 = 151B inline. ms_i/s_s/s/t_s
  // are TOP-LEVEL keys (separators `],"ms_i":"` @0x1290de, `","s_s":"`
  // @0x12859d, `","s":"` @0x1290e9, `","t_s":"` @0x11f81a), each covering
  // its FULL snapshot (the +2 bases pair with [-2]-relative reads; DA's
  // u16 skip is refuted): ms_i = goal 751B (@0x22ed60 +0x672, x20 to
  // 0x2ee), s_s = select 188B (@0x22f240 +0x961, x8 to 0xb9),
  // s = summary 63B (@0x22f724 +0xa1d, count to 0x3c), t_s = tutorial 51B
  // via @0x2317d4 (@0x22fb48 +0xa5a). The guest's other 12 expected
  // fields (ep_i/t_ep_i/c_ep_i/c_ms_i/q_c/q_ra/q_re/q_s/q_di/q_dc/cos/
  // w_cos/ps) are NEVER emitted (no literals, no separators in range —
  // q_ra-family: 0 occurrences file-wide), so the guest's restores for
  // them are skipped — a shipped fact reproduced by omitting them.
  if (st.syncInit === 0) {
    return '{"result_code":0,"message_desc":"","c_i":[]}'; // 0x1266b5
  }
  const c0 = base64Encode(st.content[0]);
  const c1 = base64Encode(st.content[1]);
  const c2 = base64Encode(st.content[2]);
  const c3 = base64Encode(st.content[3]);
  const ms = base64Encode(st.goal);
  const ss = base64Encode(st.select);
  const sm = base64Encode(st.summary);
  const ts = base64Encode(st.tutorial);
  return '{"result_code":0,"message_desc":"","c_i":["' + c0 + '","' + c1 + '","' + c2
    + '","' + c3 + '"],"ms_i":"' + ms + '","s_s":"' + ss + '","s":"' + sm
    + '","t_s":"' + ts + '"}';
}

function rShopStatus(st) {
  let out = L_SHOP_HEAD + st.cash + L_SHOP_MID;
  for (let i = 0; i < 5; i += 1) {
    const e = IAP_TABLE[i];
    if (i > 0) out += ',';
    out += L_ITEM_IDX + e.idx + L_ITEM_AMT + e.amount + L_ITEM_BONUS + e.bonus
      + L_ITEM_BADGE + e.badge + L_ITEM_KRW + e.krw + L_ITEM_TEXT + e.priceText
      + L_ITEM_PID + e.pid + L_QBRACE;
  }
  return out + L_SHOP_TAIL;
}

function rShopEcho(st) {
  return L_POINT_HEAD + st.cash + L_BRACE; // purchaseItem/purchasePoint/quest-reward shape
}

function rBeginIap(st, params, policy = null) {
  const i = paramInt(params, 'i=', -1, policy);
  if (!((i >>> 0) < 5)) {
    st.txnOpen = 0; // invalid leg clears the flag @0x225424
    return L_IAP_BAD;
  }
  // @0x22524c: reseed only when exactly 0x7fffffff (practically: never).
  if (st.txnNext === 0x7fffffff) st.txnNext = 2000000000;
  const id = st.txnNext; // first id 0: +0xc2c is zero-alloc, no init exists
  st.txnNext = (id + 1) >>> 0; // u32 wrap (practically unreachable)
  st.txnIdx = i;
  st.txnOpen = 1;
  return L_POINT_HEAD + st.cash + L_TXN_MID + id + L_PID_MID + IAP_TABLE[i].pid + L_QBRACE;
}

function rEndIap(st) {
  // @0x225394: flag==1 and idx<=4 -> grant amount+bonus sat-capped.
  if (st.txnOpen === 1 && ((st.txnIdx >>> 0) <= 4)) {
    const e = IAP_TABLE[st.txnIdx];
    st.cash = satAdd(st.cash, e.amount + e.bonus);
  }
  st.txnOpen = 0; // all legs converge on clearing + echo (@0x2254a8/0x2254ac)
  return L_POINT_HEAD + st.cash + L_BRACE;
}

// Static one-literal game routes (bytes verified by dump; sites in ROUTES).
function rStatic(lit) {
  return function staticRoute() {
    return lit;
  };
}
const rIssueUUID = rStatic(L_UUID); // @0x22388c
const rRefreshToken = rStatic(L_REFRESH); // @0x223c68
const rBeginPort = rStatic(L_PORT_4101); // @0x223ecc
const rEndPort = rStatic(L_PORT_4101); // @0x223ee4
const rEventNoti = rStatic(L_EVENTNOTI); // @0x2244e4
const rUserDelete = rStatic(L_DELETE_4104); // @0x225490
const rCostumeStatus = rStatic(L_COSTUME_STATUS); // @0x2242bc
const rGiftList = rStatic(L_GIFT_LIST); // @0x2254f0
const rEventStatus = rStatic(L_EVENT_STATUS); // @0x2255dc
const rEventMarketUrl = rStatic(L_EVENT_URL); // @0x225624
const rEventReward = rStatic(L_EVENT_4105); // @0x225600
const rReferralShare = rStatic(L_REFERRAL_SHARE); // @0x22566c
const rReferralStatus = rStatic(L_REFERRAL_STATUS); // @0x225648
const rReferralSubmit = rStatic(L_REFERRAL_4106); // @0x225690
const rEpisodeCoupon = rStatic(L_COUPON_4102); // @0x224808
const rPlainOK = rStatic(L_PLAIN_OK); // tutorial/done, ping/status,
// sync/login, quest/update, costume/wear, costume/update: all emit the
// shared plain-OK literal (0x129acc) with no state writes.

function rGiftReceive(st) {
  // giftbox/receive + receiveAll share one body (@0x225514/0x22552c):
  // echo-only, cash twice.
  return L_GIFT_HEAD + st.cash + L_GIFT_TAIL;
}

function rQuestReward(st) {
  // quest/reward @0x225590: echo-only, result_point = +0x40 (numeric).
  // Head @0x11eaf9 + int + `}` (@0x11cdf9) and NOTHING else — never
  // updated_rank (that key @0x130308 is used ONLY by the frame finalizer
  // @0x222d24, which no guest HTTP request can reach).
  return L_POINT_HEAD + st.cash + L_BRACE;
}

// ---- Legacy fn handlers (composer order) ----

function fLogin(st, _params, policy = null) {
  return buildProfile(st, st.profile, leaderScore(st, policy));
}

function fSetLeaderProfile(st, params, policy = null) {
  const p = paramInt(params, 'pindex=', st.profile, policy);
  st.profile = p; // unconditional store + persist @0x225720
  return buildProfile(st, p, leaderScore(st, policy));
}

function fChapterStatus(st) {
  return serializeChapters('STATUS_', st.status);
}

function fCheckClearChapter(st) {
  return serializeChapters('COMPLETE_YN_', st.complete);
}

function fCheckLastClearChapter(st) {
  if (st.lastClearCh < 0) return L_RST0; // tbnz bit31 @0x2258dc
  return L_CHAPTER_LAST + st.lastClearCh + L_CHAPTER_NAME;
}

function fEndingFlag(st) {
  return serializeEndings(st.ending);
}

function fOnOffEndingFlag(st, params, policy = null) {
  const idx = paramInt(params, 'endingIndex=', -1, policy);
  if (!((idx >>> 0) < 55)) return L_RST0; // b.hs @0x22598c
  st.ending[idx] = st.ending[idx] === 0 ? 1 : 0; // toggle @0x22599c
  return L_RST1;
}

function fNextMission(st) {
  return L_MISSION_IDX + st.nextMs + L_BRACE;
}

function fCollectionList(st) {
  return serializeVectors('COLLECT_TYPE_', 'COLLECT_ID_', st.collections);
}

function fExtraList(st) {
  return serializeVectors('EXTRA_TYPE_', 'EXTRA_INDEX_', st.extras);
}

function extraYN(st, params, policy = null) {
  // Shared validation for ExtraInfo/BuyExtra: type 0..3, index in
  // [0, bound). Returns [type, index] or null (-> RST:0).
  const type = paramInt(params, 'extraType=', -1, policy);
  if (!((type >>> 0) <= 3)) return null;
  const idx = paramInt(params, 'extraIndex=', -1, policy);
  if (idx < 0 || idx >= EXTRA_BOUNDS[type]) return null;
  return [type, idx];
}

function fExtraInfo(st, params, policy = null) {
  const v = extraYN(st, params, policy);
  if (!v) return L_RST0;
  const yn = sortedHas(st.extras[v[0]], v[1]) ? 'Y' : 'N';
  return L_EXTRA_YN + yn + L_EXTRA_TAIL;
}

function fBuyExtra(st, params, policy = null) {
  const v = extraYN(st, params, policy);
  if (!v) return L_RST0;
  sortedInsert(st.extras[v[0]], v[1]); // persist iff inserted (host-side)
  return L_RST1;
}

function fHaveProfileImage(st, _params, policy = null) {
  return serializeProfiles(st, policy);
}

function fBuyProfileImage(st, params, policy = null) {
  const p = paramInt(params, 'pindex=', -1, policy);
  const price = profileCost(p);
  if (price < 1 || !profileValid(p)) return L_RST0;
  if (st.token < price) return L_RST0;
  const max = profilePrice(p);
  if (st.pieces[p - 1] >= max) return L_RST0;
  st.token -= price;
  st.pieces[p - 1] = max;
  return L_TOKEN_HEAD + st.token + L_BUYPROF_MID + p + L_BUYPROF_PIECE + max + L_BRACE;
}

function fGachaRun(st, params, policy = null) {
  const g = paramInt(params, 'gType=', -1, policy);
  const o = gachaDraw(st, g, policy);
  if (!o) return L_RST0;
  return L_TOKEN_HEAD + st.token + L_GACHA_COUPON + st.coupon + L_GACHA_TYPE + o.type
    + L_GACHA_IDX + o.idx + L_QTY + o.qty + L_TQTY + o.totalQty
    + L_GACHA_SCORE + o.score + L_GACHA_TSCORE + o.totalScore
    + L_GACHA_ENABLE + (o.enable ? '1}' : '0}');
}

function fMissionClearLegacy(st, params, policy = null) {
  // fn=MissionClear @0x226a98: mindex>=0 -> +0x30 = max(+0x30, mindex+1)
  // (NO 10000 cap here); negative -> RST:1 no-op.
  const m = paramInt(params, 'mindex=', -1, policy);
  if (m < 0) return L_RST1;
  if (st.nextMs <= m) st.nextMs = m + 1; // csinc-gt @0x226acc
  return L_RST1;
}

function fReturnBadEnding(st) {
  return L_TOKEN_HEAD + st.token + L_BRACE;
}

function fPresent(st, params, policy = null) {
  const idx = paramInt(params, 'itemIndex=', -1, policy);
  const o = presentApply(st, idx);
  if (!o) return L_PRESENT_HEAD + -1 + L_QTY + 0 + L_TQTY + 0 + L_CARD + 0 + L_BRACE;
  return L_PRESENT_HEAD + o.type + L_QTY + o.qty + L_TQTY + o.total + L_CARD + o.card + L_BRACE;
}

// Collection/extra param parser @0x22fd90: value up to '&', URL-unescape
// %7C->'|' and %5E->'^' (only these two), split '^', each "A|B" fully
// consumed; type<=3, id<=1000000, else the RECORD is skipped.
function parseCollectPairs(params, key, policy = null) {
  const value = paramValue(params, key, policy);
  if (value === null) return null;
  let unesc = '';
  for (let i = 0; i < value.length;) {
    if (value[i] === '%' && i + 2 < value.length + 1) {
      const h = value.slice(i + 1, i + 3).toUpperCase();
      if (h === '7C') { unesc += '|'; i += 3; continue; }
      if (h === '5E') { unesc += '^'; i += 3; continue; }
    }
    unesc += value[i];
    i += 1;
  }
  const pairs = [];
  if (unesc === '') return pairs;
  for (const rec of unesc.split('^')) {
    const bar = rec.indexOf('|');
    if (bar < 0) continue;
    const a = parseBridgeIntFull(rec.slice(0, bar));
    const b = parseBridgeIntFull(rec.slice(bar + 1));
    if (a === null || b === null) continue;
    if (!((a >>> 0) <= 3) || !((b >>> 0) <= 1000000)) continue;
    pairs.push([a, b]);
  }
  return pairs;
}

function fGetCollection(st, params, policy = null) {
  const pairs = parseCollectPairs(params, 'collection=', policy);
  if (pairs) {
    for (const [t, id] of pairs) sortedInsert(st.collections[t], id);
  }
  return L_GETCOLL + st.token + L_TOKEN_MID + st.token + L_BRACE;
}

function fGetExtra(st, params, policy = null) {
  const pairs = parseCollectPairs(params, 'extra=', policy);
  if (pairs) {
    for (const [t, id] of pairs) sortedInsert(st.extras[t], id);
  }
  return L_GETCOLL + st.token + L_TOKEN_MID + st.token + L_BRACE;
}

function fYNReceiveMessage(st, params, policy = null) {
  // @0x226f34: find "ynReceive="; if value[0] (at offset+10) present:
  // +0x58 = (ch=='1' || lower(ch)=='y') ? 1 : 0; persist.
  const at = paramOffset(params, 'ynReceive=', policy);
  if (at >= 0 && at + 10 < params.length) {
    const ch = params[at + 10];
    st.receive = (ch === '1' || ch === 'Y' || ch === 'y') ? 1 : 0;
  }
  return L_YNRECV + (st.receive !== 0 ? 'Y' : 'N') + L_QBRACE;
}

function fGetProperty(st) {
  // +10 consume identical to lobby @0x227078, then film/token/cash echo.
  if (st.bonusFlag !== 0) {
    st.bonusFlag = 0;
    st.cash = Math.min(st.cash, 999999990) + 10;
  }
  return L_GETPROP + st.film + L_TOKEN_MID + st.token + L_CASH_MID + st.cash + L_BRACE;
}

function fAllVoiceValue(st) {
  return L_ALLVOICE + st.cash + L_ALLVOICE_TAIL;
}

function fCashEcho(st) {
  return L_CASH_HEAD + st.cash + L_BRACE; // BuyVoice/BuyAllVoice/VoiceValue
}

function fGetWatchIntuition(st) {
  return L_INT_HEAD + st.intuition + L_WATCH_MID + st.watch + L_BRACE;
}

function fTokenEcho(st) {
  return L_TOKEN_HEAD + st.token + L_BRACE; // GetToken/GetRevengeCharge
}

function fTakeToken(st) {
  return L_TAKE + st.token + L_BRACE; // TakeTokenS/M shared @0x227410
}

function fBuyWatch(st) {
  if (st.token >= 10) { st.token -= 10; st.watch += 1; }
  return L_WATCH_HEAD + st.watch + L_TOKEN_MID + st.token + L_BRACE;
}

function fBuyIntuition(st) {
  if (st.token >= 50) { st.token -= 50; st.intuition += 1; }
  return L_INT_HEAD + st.intuition + L_TOKEN_MID + st.token + L_BRACE;
}

function fUseWatch(st) {
  st.watch = (st.watch > 1) ? st.watch - 1 : 0; // max(w-1,0) @0x227660
  return L_WATCH_HEAD + st.watch + L_TOKEN_MID + st.token + L_BRACE;
}

function fUseIntuition(st) {
  st.intuition = (st.intuition > 1) ? st.intuition - 1 : 0;
  return L_INT_HEAD + st.intuition + L_TOKEN_MID + st.token + L_BRACE;
}

function fBuyFilm(st, params, policy = null) {
  // findex: <5 direct, 5..9 minus 5; else RST:0 (@0x2277d8).
  const f = paramInt(params, 'findex=', -1, policy);
  const idx = (f < 5) ? f : f - 5;
  if (!((idx >>> 0) <= 4)) return L_RST0;
  const [grant, cost] = FILM_TABLE[idx];
  if (st.cash < cost) return L_RST0;
  st.cash -= cost;
  st.film = satAdd(st.film, grant);
  return L_FILM_HEAD + st.film + L_CASH_MID + st.cash + L_BRACE;
}

function fTradeToken(st) {
  // film>=10 -> film-=10, token = min(token,999999000)+1000 (overshoots).
  if (st.film >= 10) {
    st.film -= 10;
    st.token = Math.min(st.token, CAPTOKEN_LO) + 1000;
  }
  return L_TOKEN_HEAD + st.token + L_FILM_MID + st.film + L_BRACE;
}

function fBuyToken(st, params, policy = null) {
  const t = paramInt(params, 'tindex=', -1, policy);
  const idx = t - 10;
  if (!((idx >>> 0) <= 4)) return L_RST0;
  const [grant, cost] = TOKEN_TABLE[idx];
  if (st.cash < cost) return L_RST0;
  st.cash -= cost;
  st.token = satAdd(st.token, grant);
  return L_TOKEN_HEAD + st.token + L_CASH_MID + st.cash + L_BRACE;
}

function fGetDealID(st, params, policy = null) {
  // cindex default 0; negative->1; 0..3 identity; >=4 -> 4 (@0x227b34).
  const c = paramInt(params, 'cindex=', 0, policy);
  const n = (c < 0) ? 1 : ((c < 4) ? c : 4);
  return L_DEAL + n + L_DEAL_PID + n + L_QBRACE;
}

function fBuyCashGrant(st, deal) {
  // Shared grant block @0x227e54: deal in 1..5 -> cash += total sat-capped.
  if (!((deal >>> 0) >= 1 && (deal >>> 0) <= 5)) return false;
  st.cash = satAdd(st.cash, CASH_TABLE[deal - 1].total);
  return true;
}

function fBuyCashTTP(st, params, policy = null) {
  const deal = paramInt(params, 'dealid=', -1, policy);
  if (!fBuyCashGrant(st, deal)) return L_RST0;
  return L_CASH_HEAD + st.cash + L_CASH_TAIL_MSG;
}

function fBuyCash(st, params, exact, policy = null) {
  // BuyCash2/3 use dealid=; exact fn=BuyCash uses cindex= if present
  // (>=0) else -1 (dealid ignored) (@0x227d9c-0x227db4).
  let v;
  if (exact) {
    const c = paramInt(params, 'cindex=', -1, policy);
    v = (c < 0) ? -1 : c;
  } else {
    v = paramInt(params, 'dealid=', -1, policy);
  }
  if (!fBuyCashGrant(st, v)) return L_RST0;
  return L_CASH_HEAD + st.cash + L_CASH_TAIL;
}

function fSendCashTTP(st) {
  return L_CASH_HEAD + st.cash + L_CASH_TAIL_MSG;
}

function fAllCPIPay(st) {
  return L_ALLCPI + st.cash + L_ALLCPI_TAIL;
}

function fClearChapter(st, params, policy = null) {
  // chapter in [0,28]: COMPLETE=1, +0x34=max, STATUS[ch+1]=1; else RST:1.
  // Response is ALWAYS the static RST:1 (persist on the write leg).
  const ch = paramInt(params, 'chapter=', -1, policy);
  if (((ch >>> 0) <= 28)) {
    st.complete[ch] = 1;
    if (st.lastClearCh < ch) st.lastClearCh = ch;
    st.status[ch + 1] = 1; // ch==29 leg is dead (ch<=28), kept for shape
  }
  return L_RST1;
}

function fStartChapter(st, params, policy = null) {
  // OpenChapter falls through into this body @0x227ed4.
  const ch = paramInt(params, 'chapter=', -1, policy);
  if (((ch >>> 0) <= 28)) st.status[ch] = 1;
  return L_RST1;
}

function fRevengeChapter(st, params, policy = null) {
  // rindex in [150,179] with COMPLETE[r-150] -> 1; else mindex>=0 and
  // mindex < +0x30 -> 1; else 0. Emits {"RST":R,"REVENGE_FILM":0,"FILM":f}.
  const r = paramInt(params, 'rindex=', -1, policy);
  const m = paramInt(params, 'mindex=', -1, policy);
  let rst = '0';
  if (r - 150 >= 0 && r - 150 <= 29 && st.complete[r - 150] !== 0) rst = '1';
  else if (m >= 0 && m < st.nextMs) rst = '1';
  return L_REVENGE_HEAD + rst + L_REVENGE_MID + st.film + L_BRACE;
}

function fBuyBeginning(st) {
  return L_BUYBEGIN + st.token + L_TOKEN_MID + st.token + L_BRACE; // echo-only
}

function fBuyTargetFilm(st) {
  return L_FILM_HEAD + st.film + L_BRACE; // echo-only (no writer exists)
}

function fBuyRevengeChapter(st) {
  return L_BUYREV + st.film + L_BRACE; // echo-only
}

function fBuyMaxFilmSlot(st) {
  return L_BUYMAX + st.cash + L_BRACE; // echo-only
}

function fInviteGift(st, _params, policy = null) {
  // InviteFriend + valid-profile RecieveGift share @0x2265ec.
  return L_GIFT_LEG + leaderScore(st, policy) + L_GIFT_TOK + st.token + L_BRACE;
}

function fRecieveGift(st, params, policy = null) {
  // Invalid profile -> ITEM_TYPE leg @0x2266e4; else the shared gift body.
  if (!profileValid(st.profile)) {
    return L_ITEMTYPE + st.token + L_SCORE_MID + 0 + L_BRACE;
  }
  return fInviteGift(st, params, policy);
}

function fReviewReward(st) {
  return L_REVIEW + st.cash + L_BRACE;
}

// ---- fn-name dispatch (exact match on the fn value, @0x22dde8 fn leg) ----
// 89 composer sites / 88 unique names (BuyCash matched twice). Exact matching
// makes site order irrelevant. Census: matcher-key scan of @0x22353c+0x61fc.
function fStatic(lit) {
  return function staticFn() {
    return lit;
  };
}

function fBuyCashExact(st, params, policy = null) {
  return fBuyCash(st, params, true, policy);
}

function fBuyCashDeal(st, params, policy = null) {
  return fBuyCash(st, params, false, policy);
}

const FN_MAP = new Map([
  ['Login', fLogin],
  ['newLogin', fLogin], // shares the Login body @0x2256d4
  ['SetLeaderProfile', fSetLeaderProfile],
  ['ChapterStatus', fChapterStatus],
  ['CheckClearChapter', fCheckClearChapter],
  ['CheckLastClearChapter', fCheckLastClearChapter],
  ['EndingFlag', fEndingFlag],
  ['OnOffEndingFlag', fOnOffEndingFlag],
  ['NextMission', fNextMission],
  ['CollectionList', fCollectionList],
  ['ExtraList', fExtraList],
  ['ExtraInfo', fExtraInfo],
  ['BuyExtra', fBuyExtra],
  ['HaveProfileImage', fHaveProfileImage],
  ['BuyProfileImage', fBuyProfileImage],
  ['GachaRun', fGachaRun],
  ['MissionClear', fMissionClearLegacy],
  ['ReturnBadEnding', fReturnBadEnding],
  ['Present', fPresent],
  ['GetCollection', fGetCollection],
  ['GetExtra', fGetExtra],
  ['YNReceiveMessage', fYNReceiveMessage],
  ['GetProperty', fGetProperty],
  ['AllVoiceValue', fAllVoiceValue],
  ['BuyVoice', fCashEcho], // falls into the BuyAllVoice body
  ['BuyAllVoice', fCashEcho],
  ['VoiceValue', fCashEcho],
  ['GetWatchIntuition', fGetWatchIntuition],
  ['GetToken', fTokenEcho],
  ['GetRevengeCharge', fTokenEcho],
  ['TakeTokenS', fTakeToken], // falls into the TakeTokenM body
  ['TakeTokenM', fTakeToken],
  ['BuyWatch', fBuyWatch],
  ['BuyIntuition', fBuyIntuition],
  ['UseWatch', fUseWatch],
  ['UseIntuition', fUseIntuition],
  ['BuyFilm', fBuyFilm],
  ['TradeToken', fTradeToken],
  ['BuyToken', fBuyToken],
  ['GetDealID', fGetDealID],
  ['GetDealID3', fGetDealID], // falls into the GetDealID body
  ['BuyCash', fBuyCashExact], // cindex leg
  ['BuyCash2', fBuyCashDeal], // dealid leg
  ['BuyCash3', fBuyCashDeal], // dealid leg
  ['BuyCashTTP', fBuyCashTTP],
  ['SendCashTTP', fSendCashTTP],
  ['AllCPIPay', fAllCPIPay],
  ['ClearChapter', fClearChapter],
  ['OpenChapter', fStartChapter], // falls into StartChapter @0x227ed4
  ['StartChapter', fStartChapter],
  ['RevengeChapter', fRevengeChapter],
  ['BuyTargetFilm', fBuyTargetFilm],
  ['BuyRevengeChapter', fBuyRevengeChapter],
  ['BuyBeginning', fBuyBeginning],
  ['BuyMaxFilmSlot', fBuyMaxFilmSlot],
  ['InviteFriend', fInviteGift],
  ['RecieveGift', fRecieveGift], // sic Recieve
  ['ReviewReward', fReviewReward],
  // Static-OK legs (shared RST:1 tail @0x225834).
  ['IsShowTerm', fStatic(L_RST1)],
  ['AgreeTerm', fStatic(L_RST1)],
  ['ChangeDevice', fStatic(L_RST1)],
  ['PushOnOff', fStatic(L_RST1)],
  ['PPIReward', fStatic(L_RST1)],
  ['FriendsList', fStatic(L_RST1)],
  ['GetFriendInfo', fStatic(L_RST1)],
  ['RecieveAll', fStatic(L_RST1)], // sic Recieve
  ['Boast', fStatic(L_RST1)],
  ['CheckGift', fStatic(L_RST1)],
  ['UserDropOut', fStatic(L_RST1)],
  ['CPIPay', fStatic(L_RST1)],
  ['ChapterContinue', fStatic(L_RST1)],
  ['SendMessage', fStatic(L_RST1)],
  ['SyncIncorrectData', fStatic(L_RST1)],
  ['ChangeEBC', fStatic(L_RST1)],
  // Static-FAIL legs (shared RST:0 tail @0x227dd8).
  ['SetLog', fStatic(L_RST0)],
  ['ProfileValue', fStatic(L_RST0)],
  ['IsReviewReward', fStatic(L_RST0)],
  ['IsServerChecking', fStatic(L_RST0)],
  ['DailyReward', fStatic(L_RST0)],
  // Static bodies (single-literal fns).
  ['ExistUser', fStatic(L_EXIST)],
  ['RegUser', fStatic(L_REG)],
  ['GetURL', fStatic(L_GETURL)],
  ['GetURL2', fStatic(L_GETURL)],
  ['DefineKakaoMessage', fStatic(L_KAKAO)],
  ['SendToken', fStatic(L_SEND3)],
  ['SendCash', fStatic(L_SEND3)],
  ['SendCash3', fStatic(L_SEND3)],
  ['TargetFilmVolume', fStatic(L_TVOL)],
]);

// Fallback @0x238380: length-switched price lists + the 14-entry static map
// + BadgeStatus(2). Consulted by the unmapped tail @0x228684.
const PRICE_FN = new Map([
  ['GetTokenPriceList', PRICE_TOKEN],
  ['GetTokenPriceList2', PRICE_TOKEN],
  ['GetFilmPriceList', PRICE_FILM],
  ['GetFilmPriceList2', PRICE_FILM],
  ['GetCashPriceList', PRICE_CASH],
]);
const STATIC_FN_MAP = new Map(STATIC_FN);
const BADGE_STRING = buildBadges();

function resolveFallback(name) {
  if (PRICE_FN.has(name)) return PRICE_FN.get(name);
  if (name === 'BadgeStatus' || name === 'BadgeStatus2') return BADGE_STRING;
  if (STATIC_FN_MAP.has(name)) return STATIC_FN_MAP.get(name);
  return null;
}

// ---- URL substring matcher (@0x22dde8 game legs + 5 inline memchr legs) ----
// 43 matched game URLs in composer order (match-site VAs cited); first hit
// wins. The only substring overlap is giftbox/receive < receiveAll, whose
// bodies are byte-identical, so order is unobservable there. The 44th URL
// (/auth/statusAccountPortability) has no matcher and falls to the hybrid.
const ROUTES = [
  ['/auth/checkMarket', rCheckMarket], // @0x223640 inline memchr leg
  ['/auth/issueUUID', rIssueUUID], // @0x22388c inline
  ['/option/setPushSwitch', rSetPushSwitch], // @0x223944 inline
  ['/auth/login', rLogin], // @0x2239bc inline
  ['/auth/refreshToken', rRefreshToken], // @0x223c68 inline
  ['/auth/beginAccountPortability', rBeginPort], // @0x223ecc
  ['/auth/endAccountPortability', rEndPort], // @0x223ee4
  ['/auth/checkDisplay', rCheckDisplay], // @0x223f10 (a normal @0x22dde8 site)
  ['/user/myInfo', rMyInfo], // @0x22406c
  ['/user/status', rUserStatus], // @0x2240b8
  ['/tutorial/done', rPlainOK], // @0x224160
  ['/costume/wear', rPlainOK], // @0x224178
  ['/costume/update', rPlainOK], // @0x224190
  ['/ping/status', rPlainOK], // @0x2256b4
  ['/sync/login', rPlainOK], // @0x224558
  ['/user/delete', rUserDelete], // @0x225490
  ['/lobby/eventNoti', rEventNoti], // @0x2244e4
  ['/episode/status', rEpisodeStatus], // @0x224570
  ['/episode/begin', rEpisodeBegin], // @0x22486c
  ['/episode/verify', rEpisodeVerify], // @0x22482c
  ['/episode/applyDiscountCoupon', rEpisodeCoupon], // @0x224808
  ['/episode/clear', rEpisodeClear], // @0x2248b4
  ['/mission/clear', rMissionClear], // @0x2249c8
  ['/sync/up', rSyncUp], // @0x224a88
  ['/sync/down', rSyncDown], // @0x224b80
  ['/lobby/status', rLobbyStatus], // @0x2242e0
  ['/costume/status', rCostumeStatus], // @0x2242bc
  ['/quest/update', rPlainOK], // @0x225578
  ['/quest/reward', rQuestReward], // @0x225590
  ['/shop/status', rShopStatus], // @0x224bb0
  ['/shop/purchaseItem', rShopEcho], // @0x2251c0
  ['/shop/beginIapTransaction', rBeginIap], // @0x225220
  ['/shop/endIapTransaction', rEndIap], // @0x22538c
  ['/pparoo/purchasePoint', rShopEcho], // @0x225444
  ['/giftbox/list', rGiftList], // @0x2254f0
  ['/giftbox/receiveAll', rGiftReceive], // @0x22552c (before receive: identical)
  ['/giftbox/receive', rGiftReceive], // @0x225514
  ['/event/status', rEventStatus], // @0x2255dc
  ['/event/marketUrl', rEventMarketUrl], // @0x225624
  ['/event/reward', rEventReward], // @0x225600
  ['/referral/share', rReferralShare], // @0x22566c
  ['/referral/status', rReferralStatus], // @0x225648
  ['/referral/submit', rReferralSubmit], // @0x225690
];

const L_THEATER_9001 = '{"result_code":9001,"message_desc":"Unmapped local Theater route."}'; // 0x11c538
const L_THEATER_4201 = '{"result_code":4201,"message_desc":"로컬 극장 슬롯은 이미 최대 확장 상태입니다."}'; // 0x12fa54
const L_THEATER_4202A = '{"result_code":4202,"message_desc":"온라인 극장 게시물은 로컬판에 존재하지 않습니다."}'; // 0x11d6dc
const L_THEATER_4202B = '{"result_code":4202,"message_desc":"온라인 극장 데이터 대신 .theater 파일 불러오기를 사용해 주세요."}'; // 0x130375
const L_THEATER_4203 = '{"result_code":4203,"message_desc":"종료된 온라인 게시판 기능입니다. .theater 파일 공유를 사용해 주세요."}'; // 0x12aafd

// Theater dispatch (bridge composer @0x227f90-0x2286c8, rows re-verified
// from bytes this step: every key below exists in the image and every cited
// row's key pointer + serve target was disassembled). The bridge matches
// substring, first hit in composer order; the port matches longest-key-first
// substring, which agrees with composer order on every overlapping pair
// (storyData>story @0x228150/74, likeranking>like @0x2280d0/b0,
// playranking>play @0x2280b8/228, rmarchive/archive + updateArchive/archive
// and mystory/story never overlap as substrings). Static legs serve the
// byte-exact bodies below; every other /theater* URL delegates to the TM
// theater server through the per-server hook (default-wired in the factory;
// a null re-register restores the built-in TM wiring). Unmapped theater
// URLs 9001 through TM's own catch-all — bridge-exact (@0x2286e0).
// Step-b corrections retired here (keys proven absent from the image):
// '/theater/upload' was never sent (the 4201 leg is POST /theater/expandSlot
// @0x228034, key @0x1279e7); '/theater/story' + '/theater/storyData' + the 7
// '/theater/change*' rows never existed (board legs live under /theaterboard/,
// and '/theater/story/<id>' is the LIVE hStory leg @0x22863c, which the old
// '/theater/story' substring row wrongly shadowed with static 4202A);
// '/theaterboard/like|comment|hits|new' reads never existed (the 5 reads are
// all/mystory/playranking/likeranking/eventapplied @0x228088-0x2280e8). The
// 15 phantom "stateful" keys (addStory, myscore, orderScene, ...) have zero
// hits anywhere in the image: their 9001 was never a placeholder.
// TM's English static bodies are REFUTED (their cited VAs read unrelated
// bytes: 0x11bfa0=\x08, 0x129fff=PVectorEqual16, 0x125f73/ZIP-flow text),
// so the TM server is NEVER consulted for static URLs — only past them.
const L_THEATER_BOARD_EMPTY = '{"result_code":0,"message_desc":"","page_max_count":1,"best_entry_idx":[],"entries":[]}'; // 87B @0x12d44b (+NUL), block-copied by @0x23f2cc-28 (DT3's 0x12dca8/0x11c4d6/0x120b9a point at kakao/fn strings — corrected)
const THEATER_STATIC = [
  ['/theater/expandSlot', L_THEATER_4201], // POST @0x228034 (key @0x1279e7, len 19) -> 4201 @0x12fa54
  ['/theaterboard/storyData', L_THEATER_4202B], // GET @0x228150 (key @0x125d0f)
  ['/theaterboard/story', L_THEATER_4202A], // GET @0x228174 (key @0x11e1d0)
  ['/theaterboard/archive', L_THEATER_4203], // the 7 board writes @0x228198-0x228228 (play row serves 0x12aafd @0x228240)
  ['/theaterboard/like', L_THEATER_4203], // @0x2281b0 (likeranking matches first: longest-first)
  ['/theaterboard/reportabuse', L_THEATER_4203],
  ['/theaterboard/remove', L_THEATER_4203],
  ['/theaterboard/rmarchive', L_THEATER_4203],
  ['/theaterboard/updateArchive', L_THEATER_4203],
  ['/theaterboard/play', L_THEATER_4203],
  ['/theaterboard/all/', L_THEATER_BOARD_EMPTY], // the 5 board reads @0x228088-0x2280e8 -> @0x23f2cc
  ['/theaterboard/mystory', L_THEATER_BOARD_EMPTY],
  ['/theaterboard/playranking', L_THEATER_BOARD_EMPTY],
  ['/theaterboard/likeranking', L_THEATER_BOARD_EMPTY],
  ['/theaterboard/eventapplied', L_THEATER_BOARD_EMPTY],
];
const THEATER_ROUTES = (() => {
  const all = THEATER_STATIC.map(([p, b]) => ({ p, b }));
  all.sort((a, b) => b.p.length - a.p.length); // longest-first == composer order on every overlap
  return Object.freeze(all);
})();

function routeTheater(url, params, st, theaterFn) {
  for (const r of THEATER_ROUTES) {
    if (url.indexOf(r.p) < 0) continue;
    return r.b;
  }
  if (typeof theaterFn === 'function') {
    const out = theaterFn(url, params, st);
    if (typeof out === 'string') return out;
  }
  return L_THEATER_9001; // bridge catch-all @0x2286e0 (match rows @0x2286b0/0x2286c8)
}

function hexNibble(code) {
  if (code >= 0x30 && code <= 0x39) return code - 0x30;
  if (code >= 0x61 && code <= 0x66) return code - 0x57;
  if (code >= 0x41 && code <= 0x46) return code - 0x37;
  return -1;
}

function decodeTheaterUrlValue(raw) {
  if (raw.indexOf('%') < 0 && raw.indexOf('+') < 0) return raw;
  const bytes = [];
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '+') {
      bytes.push(0x20);
      continue;
    }
    if (ch === '%') {
      if (i + 2 >= raw.length) return null;
      const hi = hexNibble(raw.charCodeAt(i + 1));
      const lo = hexNibble(raw.charCodeAt(i + 2));
      if (hi < 0 || lo < 0) return null;
      bytes.push((hi << 4) | lo);
      i += 2;
      continue;
    }
    const cp = raw.charCodeAt(i);
    if (cp < 0x80) {
      bytes.push(cp);
      continue;
    }
    const pair = (cp >= 0xd800 && cp <= 0xdbff && i + 1 < raw.length) ? raw.slice(i, i + 2) : ch;
    if (pair.length === 2) i += 1;
    for (const b of roP6TheaterUtf8Bytes(pair)) bytes.push(b);
  }
  return roP6TheaterUtf8Decode(bytes);
}

// Decode the raw '&'-joined k=v params into the object the TM theater
// server reads (readInt/readSt/readStr over string values). First-wins on
// duplicate keys; URL-decodes '+' -> ' ' and '%XX' hex escapes matching
// @B readStr 0x241808..0x24192c (invalid '%' returns found=0 -> omitted).
function decodeTheaterParams(raw) {
  const out = {};
  if (typeof raw !== 'string' || raw === '') return out;
  const parts = raw.split('&');
  for (const seg of parts) {
    if (seg === '') continue;
    const eq = seg.indexOf('=');
    const k = eq < 0 ? seg : seg.slice(0, eq);
    if (k === '' || Object.prototype.hasOwnProperty.call(out, k)) continue;
    const decoded = eq < 0 ? '' : decodeTheaterUrlValue(seg.slice(eq + 1));
    if (decoded !== null) out[k] = decoded;
  }
  return out;
}

function dispatch(st, url, params, theaterFn, policy = null) {
  for (let i = 0; i < ROUTES.length; i += 1) {
    if (url.indexOf(ROUTES[i][0]) >= 0) return ROUTES[i][1](st, params, policy);
  }
  // No game-URL hit: the composer falls through to the fn= matchers, which
  // compare the fn VALUE exactly (@0x22dde8 fn leg).
  const name = paramValue(params, 'fn=', policy);
  if (name !== null && name !== '') {
    const hit = FN_MAP.get(name);
    if (hit) return hit(st, params, policy);
    // Unmapped tail @0x228684: static-fn lookup first.
    const fb = resolveFallback(name);
    if (fb !== null) return fb;
  }
  // Theater catch-alls, then the hybrid success (there is no 404).
  if (url.indexOf('/theater') >= 0 || url.indexOf('/theaterboard') >= 0) {
    return routeTheater(url, params, st, theaterFn);
  }
  return L_HYBRID;
}

// ---- state file codec: moderncity_state_v1.dat (key=value TEXT) ----
// Saver @0x234cd0 writes 43 \n-terminated lines (header @0x127272 + 42):
// the 14 int keys, receive/pieces/scores, the const profile_contract_fixed=1
// line, discard, the 6 fixed vectors, claimed presents/medals, sync_init,
// the 8 hex snapshots, and collection_i/extra_i interleaved for i=0..3.
// Ints print SIGNED decimal (@0x43fbe0); vectors are comma-joined decimals;
// snapshots are lowercase hex (alphabet @0x12dfb9), 2 chars/byte. Runtime-only
// fields (+0xc20 bonus, +0xc24/8/c txn triple, +0xaaf/+0xab0) are NEVER
// written. serialize() reproduces the writer byte-exact (step 3; the step-1
// JSON snapshot is retired).
const STATE_HEADER = 'MODERNCITY_OFFLINE_STATE_V1'; // 27B @0x127272

function hexEncode(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 1) {
    s += (bytes[i] & 0xff).toString(16).padStart(2, '0');
  }
  return s;
}

function serializeState(st) {
  const L = [];
  L.push(STATE_HEADER);
  L.push(`selected_profile=${st.profile | 0}`);
  L.push(`current_episode=${st.curEp | 0}`);
  L.push(`last_clear_episode=${st.lastClearEp | 0}`);
  L.push(`last_clear_mission=${st.lastClearMs | 0}`);
  L.push(`next_mission=${st.nextMs | 0}`);
  L.push(`last_clear_chapter=${st.lastClearCh | 0}`);
  L.push(`film=${st.film | 0}`);
  L.push(`token=${st.token | 0}`);
  L.push(`cash=${st.cash | 0}`);
  L.push(`watch=${st.watch | 0}`);
  L.push(`intuition=${st.intuition | 0}`);
  L.push(`gacha_coupon=${st.coupon | 0}`);
  L.push(`gacha_rng_state=${st.rng | 0}`);
  L.push(`push_switch=${st.push | 0}`);
  L.push(`receive_messages=${st.receive & 0xff}`); // ldrb @0x235178
  L.push(`profile_pieces=${st.pieces.join(',')}`);
  L.push(`profile_scores=${st.scores.join(',')}`);
  L.push('profile_contract_fixed=1'); // const line, value always 1
  L.push(`discard_story_saves_on_load=${st.discard & 0xff}`);
  L.push(`chapter_status=${st.status.join(',')}`);
  L.push(`chapter_complete=${st.complete.join(',')}`);
  L.push(`episode_cleared=${st.cleared.join(',')}`);
  L.push(`ending_flags=${st.ending.join(',')}`);
  L.push(`claimed_presents=${st.presents.join(',')}`);
  L.push(`claimed_challenge_rewards=${st.medals.join(',')}`);
  L.push(`server_sync_initialized=${st.syncInit & 0xff}`);
  for (let c = 0; c < 4; c += 1) {
    L.push(`server_content_snapshot_${c}=${hexEncode(st.content[c])}`);
  }
  L.push(`server_goal_snapshot=${hexEncode(st.goal)}`);
  L.push(`server_select_snapshot=${hexEncode(st.select)}`);
  L.push(`server_summary_snapshot=${hexEncode(st.summary)}`);
  L.push(`server_tutorial_snapshot=${hexEncode(st.tutorial)}`);
  for (let c = 0; c < 4; c += 1) {
    L.push(`collection_${c}=${st.collections[c].join(',')}`);
    L.push(`extra_${c}=${st.extras[c].join(',')}`);
  }
  return L.join('\n') + '\n';
}

// Loader @0x232718. Header must match exactly (27 chars + memcmp
// @0x232834-8c); only \n-TERMINATED lines are processed (a final
// unterminated segment is dropped: getline sets eofbit -> exit @0x232a64);
// no \r stripping (a \r breaks full-consume). Per line: memchr '=' (@0x43f040),
// unknown keys skipped. Values parse with strict @0x1e5fbc + full-consume.
// INT legs are LENIENT (bad value -> skip line, keep staging; dup ->
// last wins) with per-key ranges; snapshot/hex legs are STRICT (bad ->
// FATAL @0x233670; dup -> FATAL); vector/claimed legs are STRICT on parse
// (fatal) with last-wins dups (no dup check); collection_3/extra_3 are
// NEVER parsed (x24 loop covers 0..2 only @0x2330c4-d4 — write-only).
// Staging starts at the 14 presets [0,-1,-1,-1, 0,-1,5,0, 0,3,3,0,
// 1297703764,0] (@0x11bf20/0x11b2c0/0x11b780/0x119df8) + zeroed rest.
// Post-loop: profile clamp [0,41] (@0x2336a8-b4); pieces clamp
// [0,price(i+1)] (@0x2336bc-f8); scores missing -> zeroed (@0x233780);
// contract != 1 -> drop 30s from extras[1] (@0x2337b0-38); cleared missing
// -> zero + mission/episode = -1 (@0x233714-52); sync byte != 1 -> SUCCESS,
// else the 9-key snapshot gate (content_0/1/2 + [0x2c]sync-line [0x30]goal
// [0x14]content_3 [0x18]summary [0x28]select [0x34]tutorial [0xee]content_2).
// aaf = presents-line-missing (@0x233874-88). Returns false on any fatal
// error WITHOUT touching st (init skips the memcpy @0x221a38).
const STATE_PRESETS = [0, -1, -1, -1, 0, -1, 5, 0, 0, 3, 3, 0, 1297703764, 0];

function parseFullInt(value) {
  const p = parseBridgeInt(value, 0);
  if (!p || p.end !== value.length) return null;
  return p.value;
}

function parseFixedVector(value, count, maxv) {
  const parts = value.split(',');
  if (parts.length !== count) return null;
  const out = new Array(count);
  for (let i = 0; i < count; i += 1) {
    const v = parseFullInt(parts[i]);
    if (v === null || v < 0 || v > maxv) return null;
    out[i] = v;
  }
  return out;
}

function parseClaimedVector(value) {
  // Claimed helper @0x2341c8: empty OK; ONE trailing comma accepted;
  // elements in [0,999999]; result SORTED ascending + deduped (@0x23434c-c8).
  if (value === '') return [];
  const parts = value.split(',');
  if (parts[parts.length - 1] === '') parts.pop();
  const out = [];
  for (const part of parts) {
    const v = parseFullInt(part);
    if (v === null || ((v >>> 0) > 999999)) return null;
    out.push(v >>> 0);
  }
  out.sort((a, b) => a - b);
  return out.filter((v, i) => i === 0 || v !== out[i - 1]);
}

function parseHexBytes(value, size) {
  if (value.length !== size * 2) return null;
  const out = new Array(size);
  for (let i = 0; i < size; i += 1) {
    const pair = value.slice(i * 2, i * 2 + 2);
    if (!/^[0-9a-fA-F]{2}$/.test(pair)) return null;
    out[i] = parseInt(pair, 16);
  }
  return out;
}

function applyIndexedStateKey(key, value, bags, policy) {
  const cm = /^(collection|extra|server_content_snapshot)_([0-3])$/.exec(key);
  if (cm === null) return 0;
  const idx = Number(cm[2]);
  if (cm[1] === 'server_content_snapshot') {
    if (idx > 2) return 0;
    if (bags.seen.content[idx]) return -1; // dup -> fatal @0x23328c
    const v = parseHexBytes(value, 51);
    if (!v) return -1;
    bags.content[idx] = v;
    bags.seen.content[idx] = true;
    return 1;
  }
  if (idx === 3 && !applyRoP6Patch(optPolicy(policy), 'ROP6-B24', 'offlineServer.loadStateIndex3', { key })) {
    return 0; // strict-original @0x2330c4-d4 stops at index 2
  }
  const v = parseClaimedVector(value);
  if (!v) return -1;
  if (cm[1] === 'collection') bags.collections[idx] = v; else bags.extras[idx] = v;
  return 1;
}

const STATE_INT_LEGS = {
  selected_profile: [0, (v) => ((v >>> 0) <= 1000)], // @0x233460
  current_episode: [1, (v) => (((v + 1) >>> 0) <= 0x40)], // @0x233424-2c
  last_clear_episode: [2, (v) => (((v + 1) >>> 0) <= 0x40)], // @0x2334d4-dc
  last_clear_mission: [3, (v) => (((v + 1) >>> 0) <= 0x2711)], // @0x2335b4-c4
  next_mission: [4, (v) => ((v >>> 0) <= 10000)], // @0x233498-a0
  last_clear_chapter: [5, (v) => (((v + 1) >>> 0) <= 0x1e)], // @0x23360c-14
  film: [6, (v) => ((v >>> 0) <= 1000000000)], // @0x2333a4-b0
  token: [7, (v) => ((v >>> 0) <= 1000000000)], // @0x2333e4-f0
  cash: [8, (v) => ((v >>> 0) <= 1000000000)], // @0x232b04-10
  watch: [9, (v) => ((v >>> 0) <= 1000000000)], // @0x232dec-f8
  intuition: [10, (v) => ((v >>> 0) <= 1000000000)], // @0x232ca8-b4
  gacha_coupon: [11, (v) => ((v >>> 0) <= 1000000000)], // @0x233580-8c
  gacha_rng_state: [12, (v) => (((v - 1) >>> 0) <= 0x7ffffffd)], // @0x233518-20
  push_switch: [13, (v) => ((v >>> 0) <= 1)], // @0x232f98-9c
};

const STATE_LENIENT_BOOLS = {
  receive_messages: 'receive',
  profile_contract_fixed: 'contract',
  discard_story_saves_on_load: 'discard',
};

const STATE_FIXED_VECTORS = {
  profile_pieces: ['pieces', 41, 1000000000, null],
  profile_scores: ['scores', 41, 50, 'scores'],
  chapter_status: ['status', 30, 1, null],
  chapter_complete: ['complete', 30, 1, null],
  episode_cleared: ['cleared', 64, 1, 'cleared'],
  ending_flags: ['ending', 55, 1, null],
};

const STATE_HEX_LEGS = {
  server_content_snapshot_3: [151, 'content3', null],
  server_goal_snapshot: [751, 'goal', 'goal'],
  server_select_snapshot: [188, 'select', 'select'],
  server_summary_snapshot: [63, 'summary', 'summary'],
  server_tutorial_snapshot: [51, 'tutorial', 'tutorial'],
};

function createStateLoadBags() {
  return {
    ints: STATE_PRESETS.slice(),
    receive: 0, discard: 0, syncByte: 0, contract: 0,
    pieces: new Array(41).fill(0), scores: new Array(41).fill(0),
    status: new Array(30).fill(0), complete: new Array(30).fill(0),
    cleared: new Array(64).fill(0), ending: new Array(55).fill(0),
    presents: [], medals: [],
    collections: [[], [], [], []], extras: [[], [], [], []],
    content: [new Array(51).fill(0), new Array(51).fill(0), new Array(51).fill(0), new Array(151).fill(0)],
    goal: new Array(751).fill(0), select: new Array(188).fill(0),
    summary: new Array(63).fill(0), tutorial: new Array(51).fill(0),
    seen: {
      syncLine: false, goal: false, content3: false, summary: false,
      select: false, tutorial: false, content: [false, false, false],
      scores: false, cleared: false, presents: false,
    },
  };
}

function applyHexStateKey(bags, key, value) {
  const spec = STATE_HEX_LEGS[key];
  if (!spec) return 0;
  const [size, seenKey, field] = spec;
  const v = parseHexBytes(value, size);
  if (!v || bags.seen[seenKey]) return -1;
  if (field === null) bags.content[3] = v; else bags[field] = v;
  bags.seen[seenKey] = true;
  return 1;
}

function applyLoadStateKey(bags, key, value, policy) {
  const leg = STATE_INT_LEGS[key];
  if (leg !== undefined) {
    const v = parseFullInt(value);
    if (v !== null && leg[1](v)) bags.ints[leg[0]] = v;
    return true;
  }
  const boolField = STATE_LENIENT_BOOLS[key];
  if (boolField) {
    const v = parseFullInt(value);
    if (v !== null && ((v >>> 0) <= 1)) bags[boolField] = (v === 1) ? 1 : 0;
    return true;
  }
  if (key === 'server_sync_initialized') {
    if (bags.seen.syncLine) return false;
    const v = parseFullInt(value);
    if (v === null || ((v >>> 0) > 1)) return false;
    bags.syncByte = (v === 1) ? 1 : 0;
    bags.seen.syncLine = true;
    return true;
  }
  const vec = STATE_FIXED_VECTORS[key];
  if (vec) {
    const v = parseFixedVector(value, vec[1], vec[2]);
    if (!v) return false;
    bags[vec[0]] = v;
    if (vec[3]) bags.seen[vec[3]] = true;
    return true;
  }
  if (key === 'claimed_presents' || key === 'claimed_challenge_rewards') {
    const v = parseClaimedVector(value);
    if (!v) return false;
    if (key === 'claimed_presents') { bags.presents = v; bags.seen.presents = true; } else bags.medals = v;
    return true;
  }
  const hexRes = applyHexStateKey(bags, key, value);
  if (hexRes !== 0) return hexRes > 0;
  return applyIndexedStateKey(key, value, bags, policy) >= 0;
}

function commitStateLoadBags(st, bags) {
  let profile = bags.ints[0];
  if (profile >= 41) profile = 41;
  if (profile < 0) profile = 0;
  for (let i = 0; i < 41; i += 1) {
    if (bags.pieces[i] < 0) bags.pieces[i] = 0;
    else {
      const cap = profilePrice(i + 1);
      if (bags.pieces[i] > cap) bags.pieces[i] = cap;
    }
  }
  if (!bags.seen.scores) bags.scores = new Array(41).fill(0);
  if (bags.contract !== 1) bags.extras[1] = bags.extras[1].filter((v) => v !== 30);
  let curEp = bags.ints[1];
  let lastClearMs = bags.ints[3];
  if (!bags.seen.cleared) {
    bags.cleared = new Array(64).fill(0);
    lastClearMs = -1;
    curEp = -1;
  }
  if (bags.syncByte === 1) {
    const s = bags.seen;
    if (!s.content[0] || !s.content[1] || !s.content[2]
      || !s.syncLine || !s.goal || !s.content3 || !s.summary || !s.select || !s.tutorial) {
      return false;
    }
  }
  Object.assign(st, {
    profile, curEp, lastClearEp: bags.ints[2], lastClearMs,
    nextMs: bags.ints[4], lastClearCh: bags.ints[5], film: bags.ints[6],
    token: bags.ints[7], cash: bags.ints[8], watch: bags.ints[9],
    intuition: bags.ints[10], coupon: bags.ints[11], rng: bags.ints[12],
    push: bags.ints[13], receive: bags.receive, pieces: bags.pieces,
    scores: bags.scores, status: bags.status, complete: bags.complete,
    cleared: bags.cleared, ending: bags.ending, presents: bags.presents,
    medals: bags.medals, collections: bags.collections, extras: bags.extras,
    discard: bags.discard, syncInit: bags.syncByte, aaf: bags.seen.presents ? 0 : 1,
    ab0: 0, content: bags.content, goal: bags.goal, select: bags.select,
    summary: bags.summary, tutorial: bags.tutorial,
  });
  return true;
}

function loadStateFile(st, text, policy = null) {
  const raws = String(text).split('\n');
  raws.pop(); // trailing '' after final \n, or the dropped unterminated tail
  if (raws.length === 0 || raws[0] !== STATE_HEADER) return false;
  const bags = createStateLoadBags();
  for (let li = 1; li < raws.length; li += 1) {
    const line = raws[li];
    if (line === '') continue;
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const key = line.slice(0, eq);
    if (key.length < 4 || key.length > 27) continue;
    if (!applyLoadStateKey(bags, key, line.slice(eq + 1), policy)) return false;
  }
  return commitStateLoadBags(st, bags);
}

// ---- challenge-reward pump + frame finalizer (console-fed ONLY) ----
// Reader @0x220d50, writer @0x220df4, finalizer @0x222d24, claim block
// @0x1dcb70 in pump @0x1db410. Caller exclusivity re-derived by whole-.text
// BL scan: reader <- {0x1dcb84}, writer <- {0x222d8c}, finalizer <-
// {0x1dcbb0,0x1dcbd0}, pump <- {0x25a090} (NativeBridge_frame), inbox feeder
// 0x1de968 <- {0x25a33c} (textFieldChanged); zero ADRP refs to pages
// 0x220000/0x222000/0x1dc000/0x1de000. The pump inbox is fed ONLY by
// console/text-field input — NEVER by guest HTTP — and the grant output
// latches server-side (inner+0x1540 via @0x21874c/@0x21879c @0x1dcc1c-34),
// guest-invisible: request('/quest/reward') stays the echo whatever the
// pump holds. A guest claim therefore NEVER grants; a console-fed frame
// satisfying T1..T6 grants server-side (medals + cash).
//
// T1 (frame text): contains "/quest/reward" (13B ldr+ldur vs x23/x24
// immediates @0x1dbd04-14, string-A len >= 13 @0x1dbcc4) AND "qi="
// (memchr 'q' + ldrh==0x6971 + byte==0x3d @0x1dbf54-6c, string-B len >= 3
// @0x1dbf34). The bridge searches TWO frame fields (path + query); the
// port takes one text line carrying both (documented approximation).
// T2 (parse): qi value parses via @0x1e5fbc (OK = w1==0 @0x1dc984),
// followed by end-of-string or '&' (@0x1dd048-58), 0 <= parsed <= 98
// (@0x1dca18 tbnz-bit31, @0x1dca20 cmp+b.hi) -> ARM [sp,#0x10] =
// 0x100000000 (@0x1dd06c), w23=parsed&0xffffff00, w21=parsed&0xff.
// T3 (outer record): lookup @0x1daf48 @0x1dc9d4 hits with retA == 1
// EXACTLY (u32 @0x1dafa0; ret1==ret2==retA; gates @0x1dca2c/@0x220d68/
// @0x220d6c collapse to retA==1).
// T4 (region 1): record loops hit (@0x1dca70 key [x0,#0x164],
// @0x1dcaa4 key w23=w0+0x48 @0x1dca5c), ret3 = @0x1daf48 @0x1dcb20 != 0
// (@0x1dcb28), vector non-empty (@0x1dcb38); w20final = parsed*0x18+ret3
// (@0x1dcb48 madd).
// T5 (region 2): record covers w20final (@0x1dcdc0 loop; exhaust ->
// @0x1dcdbc -> dead blob init) and all six @0x1dd95c u16 loads hit
// (@0x1dcde8-38, keys w20final+{8,0xa,0xc,0xe,0x10,0x12}).
// T6 (pairs): pair1 or pair2 valid in sxth terms: (u16@+0xc < 0x8000 AND
// u16@+0xe in [1,0x7fff]) OR (u16@+0x10 < 0x8000 AND u16@+0x12 in
// [1,0x7fff]); the scan starts at pair retA=1 (@0x1dd08c via the #7d jump
// @0x1dce68, which skips the {-1,0}x3 blob init @0x1dd074-88).
// Armed leg @0x1dcbb8-d0: w1=[sp,#8]low (parsed), w2=foundidx,
// w3=foundidx+1, w4=second; gate `and x8,x24,x1; tbnz x8,#0x20`
// @0x1dcb8c-90. Leg-1 (all -1) -> writer rejects -> 4107.
const L_FINAL_4107 = '{"result_code":4107,"message_desc":"도전과제 보상 정보를 확인할 수 없습니다."}'; // 0x128394, 95B
const L_FINAL_4108 = '{"result_code":4108,"message_desc":"도전과제 보상을 저장하지 못했습니다."}'; // 0x12f49d, 90B
const L_FINAL_RANK = ',"updated_rank":'; // 0x130308
const L_FINAL_TAIL = ',"updated_reward_switch":0}'; // 0x128ddd

// Claim reader @0x220d50. w0 > 2 -> zeros (@0x220d68 b.hi); w1 bit0
// clear -> zeros (@0x220d6c tbz); else scans pairs [w0..2] (stride 8,
// first@-4, second@+0): skip iff first < 0 (@0x220da8 tbnz bit31) or
// second <= 0 (@0x220db4 b.le). Success returns
// { hi: (idx+1)|0, lo: idx|0, cash: second|0 } (x0 = ((idx+1)<<32)|idx,
// x1 = (1<<32)|second); failure returns null. pairs[3] are [first,
// second] i32 (sxth'd u16s on the live path).
function claimReader(w0, w1bit0, pairs) {
  if (!((w0 >>> 0) <= 2)) return null;
  if (!w1bit0) return null;
  for (let idx = w0; idx <= 2; idx += 1) {
    const first = pairs[idx][0] | 0;
    if (first < 0) continue;
    const second = pairs[idx][1] | 0;
    if (second <= 0) continue;
    return { hi: (idx + 1) | 0, lo: idx | 0, cash: second };
  }
  return null;
}

// Writer @0x220df4 + finalizer @0x222d24 as one explicit step (the pump's
// final leg; reachable ONLY via consoleFrame, never via request()).
// Validates idx <= 98 (@0x220e0c), grade <= 2 (@0x220e20),
// pair == grade+1 (@0x220e30), cash in [1,1000000] (@0x220e3c-50);
// dup key -> no write; new key -> insert key = idx*3+grade into
// claimed_challenge_rewards (server+0x548, @0x220f18-1c) + cash =
// min(1000000000, cash+grant) (@0x220ef4-10: w10 = 0x3b9aca00 exactly).
// Success body = head @0x11eaf9 + post-grant cash + `,"updated_rank":`
// + PAIR (w21 = w3 moved @0x222d60, used @0x222e24-28 — step 1's key was
// wrong) + tail @0x128ddd. Failure -> the 4107 leg (@0x222ec8, 95B). The
// 4108 leg needs a failing save, which the in-memory store never produces
// (leg @0x222f54, literal ref @0x222f64, 90B kept byte-exact above).
function finalizerStep(st, claim) {
  const idx = claim.idx | 0;
  const grade = claim.grade | 0;
  const pair = claim.pair | 0;
  const cash = claim.cash | 0;
  if (!((idx >>> 0) <= 98)) return { code: 200, body: L_FINAL_4107 };
  if (!((grade >>> 0) <= 2)) return { code: 200, body: L_FINAL_4107 };
  if (pair !== grade + 1) return { code: 200, body: L_FINAL_4107 };
  if (!(cash >= 1 && cash <= 1000000)) return { code: 200, body: L_FINAL_4107 };
  const key = idx * 3 + grade;
  if (!sortedHas(st.medals, key)) {
    sortedInsert(st.medals, key);
    st.cash = Math.min(1000000000, st.cash + cash);
  }
  return { code: 200, body: L_POINT_HEAD + st.cash + L_FINAL_RANK + pair + L_FINAL_TAIL };
}

// Console/text-field inbox entry: pump @0x1db410 over one input line.
// text: the typed line. guest: the guest-state words T3..T6 read
// ({ retA, region1: { hit, ret3, nonEmpty }, u16: [b8,bA,bC,bE,b10,b12]
// as u16 numbers }); every condition defaults to FAIL when absent —
// satisfaction is never assumed. Returns { code, body, granted }:
// T1 miss -> body null (miss joins @0x1dcbfc/@0x1dc988: the claim block
// never runs, no output); any later failure -> the latched 4107 (leg-1);
// full pass -> server-side grant + the latched success body. The latch
// is server-side only: request() outputs never include it.
function consoleFrame(st, latch, text, guest) {
  const line = String(text);
  // T1: '/quest/reward' (13B) + 'qi=' present.
  if (line.indexOf('/quest/reward') < 0 || line.indexOf('qi=') < 0) {
    return { code: 200, body: null, granted: false };
  }
  // T2: strict @0x1e5fbc parse after the FIRST 'qi=', then EOS or '&'.
  const qiAt = line.indexOf('qi=') + 3;
  const parsed = parseBridgeInt(line, qiAt);
  if (!parsed) {
    latch.body = L_FINAL_4107;
    return { code: 200, body: L_FINAL_4107, granted: false };
  }
  const term = (parsed.end >= line.length) ? '' : line[parsed.end];
  if (!(term === '' || term === '&')) {
    latch.body = L_FINAL_4107;
    return { code: 200, body: L_FINAL_4107, granted: false };
  }
  const idx = parsed.value;
  if (!(idx >= 0 && idx <= 98)) {
    latch.body = L_FINAL_4107;
    return { code: 200, body: L_FINAL_4107, granted: false };
  }
  // T3: retA == 1 exactly.
  const g = guest || {};
  if (g.retA !== 1) {
    latch.body = L_FINAL_4107;
    return { code: 200, body: L_FINAL_4107, granted: false };
  }
  // T4: region-1 coverage; w20final is computed for the record (the
  // coverage itself is the guest's fact, carried, never derived here).
  const r1 = g.region1 || {};
  if (!(r1.hit === true && (r1.ret3 | 0) !== 0 && r1.nonEmpty === true)) {
    latch.body = L_FINAL_4107;
    return { code: 200, body: L_FINAL_4107, granted: false };
  }
  void ((idx * 0x18 + (r1.ret3 | 0)) | 0); // w20final @0x1dcb48
  // T5: six u16 loads hit.
  const u = g.u16;
  if (!Array.isArray(u) || u.length !== 6
    || u.some((v) => !Number.isInteger(v) || v < 0 || v > 0xffff)) {
    latch.body = L_FINAL_4107;
    return { code: 200, body: L_FINAL_4107, granted: false };
  }
  // T6 + reader: pairs from the sxth'd u16s (@0x1dce40-58), scan from
  // pair 1 (w0 = retA = 1, w1 bit0 set from w20==1 @0x1dd0ac-b0).
  const sx = (v) => ((v & 0x8000) !== 0 ? v - 0x10000 : v);
  const pairs = [
    [sx(u[0]), sx(u[1])],
    [sx(u[2]), sx(u[3])],
    [sx(u[4]), sx(u[5])],
  ];
  const found = claimReader(1, true, pairs);
  if (!found) {
    latch.body = L_FINAL_4107;
    return { code: 200, body: L_FINAL_4107, granted: false };
  }
  // Armed leg: w1 = parsed, w2 = foundidx, w3 = foundidx+1, w4 = second.
  const out = finalizerStep(st, {
    idx, grade: found.lo, pair: found.hi, cash: found.cash,
  });
  latch.body = out.body;
  return { code: 200, body: out.body, granted: out.body !== L_FINAL_4107 };
}

// ---- console hooks: status + clear applier (P6-EB contract) ----
// The applier @0x1e0904 reads the @0x1e62e0 snapshot struct (guest-side
// vectors) whose V0..V7 -> applier-use map is derived here from the frame
// offsets (struct base = applier sp+0xf0; part-2 pairs at base+0x8/+0xa0/
// +0xd0/+0xe8/+0x100/+0x118/+0x130/+0x148):
//   V0 @0xf8: #3 bound (flag-set) + x0/x21 counts
//   V1 @0x190: #2 gate + x22 counts (+v1len)
//   base+0x88 @0x178: #1 gate (loopVec-gated); base+0xb8 @0x1a8: loop1 bound
//   V2 @0x1c0: #4 bound + x23; V3 @0x1d8: #5 bound + x20
//   V4 @0x1f0: #6 bound + x24; V5 @0x208: #7 bound + x25
//   V6 @0x220: #8 bound + x26; V7 @0x238: challenge records + x27
// The loop lane feeds this via setGuestSnapshot(); with no snapshot the
// applier reports not-ready (entry scans miss, like a detached guest) and
// status reports p2 null (the ST_FB fallback @0x1df1a4). The snapshot is
// guest memory, never server state: it is NOT serialized.

// Count entries that are NEITHER 0 NOR -1 (scalar sub/cmn/cinc-lo
// @0x1df4ac + matching SIMD; w=0 excluded too — re-derived from carry).
function countNeither(vec) {
  let n = 0;
  for (let i = 0; i < vec.length; i += 1) {
    const w = vec[i] | 0;
    if (w !== 0 && w !== -1) n += 1;
  }
  return n;
}

function countEq3(vec, from) {
  let n = 0;
  for (let i = from; i < vec.length; i += 1) {
    if ((vec[i] | 0) === 3) n += 1;
  }
  return n;
}

// Status slots for console.js roP6ConsoleStatusPart1/Part2. p1 is pure
// server state: done6 = nonzero-count of 6 u32 @+0x294..0x2a8
// (@0x222640-88), episode = s32@+0x24, motion = s32@+0x2c, points =
// s32@+0x40. p2 counts the snapshot V-vectors (null when none):
// x0 = ==3 over V0[0:6] (@0x1df1b0-1cc), x21 = ==3 over V0[6:]
// (@0x1df23c-2c8), x22 = neither over V1 + v1len = |V1| (@0x1df35c-68/
// @0x1df3bc-8), x23/x20/x24/x25/x26 = neither over V2..V6, x27 = sum over
// V7 stride-0x34 records of (w0>=w@0x28 UNSIGNED ? u8@0x30 : 0)
// (@0x1df8f0-958: cmp+csel-lo). pct = (x24+x25+x26+x20)*100//760 lives in
// console.js (@0x1dfd28-64).
function getStatus(st, snap) {
  let done6 = 0;
  for (let i = 0; i < 6; i += 1) {
    if (st.cleared[i] !== 0) done6 += 1;
  }
  const p1 = {
    done6, episode: st.curEp | 0, motion: st.lastClearMs | 0, points: st.cash | 0,
  };
  if (!snap) return { p1, p2: null };
  const v0 = snap.v0 || [];
  const v1 = snap.v1 || [];
  let x27 = 0;
  for (const r of (snap.v7 || [])) {
    if (((r.w0 | 0) >>> 0) >= ((r.w28 | 0) >>> 0)) x27 += (r.flag & 0xff);
  }
  return {
    p1,
    p2: {
      x0: countEq3(v0, 0) - countEq3(v0, 6), // ==3 over V0[0:6]
      x21: countEq3(v0, 6),
      x22: countNeither(v1),
      v1len: v1.length,
      x23: countNeither(snap.v2 || []),
      x20: countNeither(snap.v3 || []),
      x24: countNeither(snap.v4 || []),
      x25: countNeither(snap.v5 || []),
      x26: countNeither(snap.v6 || []),
      x27,
    },
  };
}

// Clear applier @0x1e0904 (x0=state, w1=n, w2b=flag). which 'all' -> n=6
// flag=1, number n -> n flag=0 (console.js dispatch @0x220910-38 /
// @0x220ae4-ec). Returns { ok:true, writes:[...] } or { ok:false,
// reason, message? } with console.js reasons. The 14 @0x1d9980 writes
// (x0=obj+0x1f0, x1=obj+0x4820, w2=sel, x3=payload, w4=len, w5=0) are
// journaled in order as { write, selOff, len, payload }; selOff is the
// [state,#off] the selector word is loaded from (the selector -> guest
// field map is loop-lane work — handed the exact call boundary).
//   #1 @0x1e0c78 sel #0x124 len 4 [h,h+0x31378,i,2] iff loopVec[i]<n
//      (SIGNED @0x1e0c34-38) AND gateVec1[i]<=1 (UNSIGNED @0x1e0c44-48)
//   #2 @0x1e0cbc sel #0x124 len 4 [h,h+0x31667,i,2] iff gateVec2[i]<=1
//      (unsigned @0x1e0c84-88; evaluated even when #1's gate fails)
//   #3 @0x1e0d38 sel #0x110 len 4 [h,i,3,0] (d64 = u64 @0x11abd8 = 3),
//      i in [0, flag ? |V0| : n) (@0x1e0ce0-e4)
//   flag-clear skips #4-12 (@0x1e0d54/@0x1e0d58 -> @0x1e1070)
//   #4 @0x1e0da0 sel #0x120 len 4 [h,h+0x3296a,i,1] over V2
//      (w24 = 0x3296a @0x1e0a90/98; h via [sp,#0xa8])
//   #5 @0x1e0e04 sel #0x138 len 5 [h,i,1,0,1] over V3 (d64 = @0x11a2e0 = 1)
//   #6/#7/#8 @0x1e0e68/@0x1e0ecc/@0x1e0f38 sel #0x140 len 6
//      [h,0/1/2,i,U,U,1] over V4/V5/V6 (+ u64 1 -> [x23,#0xc] per iter)
//      U = shadow words [sp,#0xe4]/[sp,#0xe8]: [0,1] once #5 ran >= 1
//      iter ([0xe4]=d64hi, [0xe8]=word4), [0xe4]=0 once #3 ran >= 1,
//      else the snapshot's stackU (older stack, default [0,0])
//   records (V7): empty -> skip (@0x1e0f64); else per record: flag byte
//      [x8,#0x30] clear -> THROW 'Challenge XLS row has no valid
//      completion state' (@0x1e0f90 -> @0x1e112c; no commit); set ->
//      #9 [h,recIdx,rec@0x28] sel #0x150, #10 [h,recIdx,rec@0x2c] sel
//      #0x148, #11 [h,recIdx,0] sel #0x160, #12 [h,recIdx,2] sel #0x158
//      (w22 = 2 @0x1e0f7c). Bound = record count N: L*0x4EC4...C5 mod
//      2^64 with L = 13N bytes/4 is EXACTLY N (13^-1 mod 2^64 — EB's
//      "unreachable" is corrected: L is always 13N).
//   #13 @0x1e109c sel #0x170 len 2 [h2,3] (always); #14 @0x1e10d8
//      [h2,5] iff flag==1 (@0x1e10a0-ac)
//   commit @0x2221bc(server+0x878, n, flag) applies the server effects
// Entry: no snapshot or h == 0 -> not-ready (scans miss @0x1e0938-68 /
// cbz w25 @0x1e0a8c); unread snapshot -> unread (@0x1e0cc4);
// len(loopVec) != len(gateVec1) != len(gateVec2) -> 'Goal XLS/save
// dimensions disagree' (@0x1e0b80-ac -> @0x1e1174).
function applyClear(st, snap, which) {
  const all = (which === 'all');
  const n = all ? 6 : (which | 0);
  const flag = all ? 1 : 0;
  const h = (snap && (snap.h | 0)) || 0;
  if (!snap || h === 0) return { ok: false, reason: 'not-ready' };
  if (snap.unread === true) return { ok: false, reason: 'unread' };
  const loopVec = snap.loopVec || [];
  const gateVec1 = snap.gateVec1 || [];
  const gateVec2 = snap.v1 || [];
  if (loopVec.length !== gateVec1.length || loopVec.length !== gateVec2.length) {
    return { ok: false, reason: 'exception', message: 'Goal XLS/save dimensions disagree' };
  }
  const writes = [];
  const hu = (h >>> 0);
  // Loop1 @0x1e0bb8-0x1e0cc0 over loopVec (bound = u32 count @0x1e0c28).
  for (let i = 0; i < loopVec.length; i += 1) {
    if (!((loopVec[i] | 0) < n)) continue; // SIGNED b.ge @0x1e0c38
    if (((gateVec1[i] | 0) >>> 0) <= 1) {
      writes.push({ write: 1, selOff: 0x124, len: 4, payload: [hu, (hu + 0x31378) >>> 0, i >>> 0, 2] });
    }
    if (((gateVec2[i] | 0) >>> 0) <= 1) {
      writes.push({ write: 2, selOff: 0x124, len: 4, payload: [hu, (hu + 0x31667) >>> 0, i >>> 0, 2] });
    }
  }
  // #3 loop @0x1e0d00-48: bound = flag ? |V0| : n.
  const bound3 = (flag === 1) ? (snap.v0 || []).length : n;
  for (let i = 0; i < bound3; i += 1) {
    writes.push({ write: 3, selOff: 0x110, len: 4, payload: [hu, i >>> 0, 3, 0] });
  }
  // Shadow stack words U (see header): #3 stamps [0xe4]=0, #5 stamps
  // [0xe4]=0,[0xe8]=1; else the snapshot's older-stack residue.
  let su3 = (snap.stackU && (snap.stackU[0] | 0)) || 0;
  let su4 = (snap.stackU && (snap.stackU[1] | 0)) || 0;
  if (bound3 > 0) su3 = 0;
  if (flag === 1) {
    for (let i = 0; i < (snap.v2 || []).length; i += 1) {
      writes.push({ write: 4, selOff: 0x120, len: 4, payload: [hu, (hu + 0x3296a) >>> 0, i >>> 0, 1] });
    }
    const v3len = (snap.v3 || []).length;
    for (let i = 0; i < v3len; i += 1) {
      writes.push({ write: 5, selOff: 0x138, len: 5, payload: [hu, i >>> 0, 1, 0, 1] });
    }
    if (v3len > 0) { su3 = 0; su4 = 1; }
    const v46 = [[6, snap.v4 || [], 0], [7, snap.v5 || [], 1], [8, snap.v6 || [], 2]];
    for (const [wn, vec, tag] of v46) {
      for (let i = 0; i < vec.length; i += 1) {
        writes.push({
          write: wn, selOff: 0x140, len: 6,
          payload: [hu, tag, i >>> 0, su3 >>> 0, su4 >>> 0, 1],
          side: { x23c: 1 }, // u64 1 -> [x23,#0xc] @0x1e0e44/0x1e0ea8/0x1e0f14
        });
      }
    }
    // Record loop @0x1e0f60-0x1e106c: skip-if-empty, throw-on-clear-flag.
    const recs = snap.v7 || [];
    for (let r = 0; r < recs.length; r += 1) {
      const rec = recs[r];
      if (((rec.flag | 0) & 1) === 0) {
        return {
          ok: false, reason: 'exception',
          message: 'Challenge XLS row has no valid completion state', writes,
        };
      }
      writes.push({ write: 9, selOff: 0x150, len: 3, payload: [hu, r >>> 0, (rec.w28 | 0) >>> 0] });
      writes.push({ write: 10, selOff: 0x148, len: 3, payload: [hu, r >>> 0, (rec.w2c | 0) >>> 0] });
      writes.push({ write: 11, selOff: 0x160, len: 3, payload: [hu, r >>> 0, 0] });
      writes.push({ write: 12, selOff: 0x158, len: 3, payload: [hu, r >>> 0, 2] });
    }
  }
  const h2 = (snap.h2 | 0) >>> 0;
  writes.push({ write: 13, selOff: 0x170, len: 2, payload: [h2, 3] });
  if (flag === 1) {
    writes.push({ write: 14, selOff: 0x170, len: 2, payload: [h2, 5] });
  }
  // Commit @0x2221bc: n > 6 -> return 0 (@0x2221dc-e8); else the
  // fall-through chain k=1..n writes status/complete/cleared[k-1] = 1,
  // then status[n] = 1 for n != 6 (@0x222284 b.eq skips it for n=6),
  // lastClearCh = max(lastClearCh, n-1); flag-set clears cleared[0..23]
  // = 1 + lastClearEp = 23 (0x17), flag-clear maxes lastClearEp with
  // n-1; curEp = -1, lastClearMs = -1, nextMs = 0, discard = 1
  // (@0x2222d4-2ec); the @0x221cac wipe deletes story-save FILES only
  // (no server-state effect in-module).
  if (!((n >>> 0) <= 6)) return { ok: false, reason: 'commit', writes };
  for (let k = 0; k < n; k += 1) {
    st.status[k] = 1;
    st.complete[k] = 1;
    st.cleared[k] = 1;
  }
  if (n !== 6) st.status[n] = 1;
  if ((n - 1) > st.lastClearCh) st.lastClearCh = n - 1;
  if (flag === 1) {
    // 3 x stp q0,q0 @0x2222b4-bc (raw 0xAD000100/101/201) = 96 B =
    // cleared[0..23] = 1 (step 2's 16 was a misread of one stp).
    for (let k = 0; k < 24; k += 1) st.cleared[k] = 1;
    st.lastClearEp = 23;
  } else if ((n - 1) > st.lastClearEp) {
    st.lastClearEp = n - 1;
  }
  st.curEp = -1;
  st.lastClearMs = -1;
  st.nextMs = 0;
  st.discard = 1;
  return { ok: true, writes };
}

// ---- factory ----

function parseOfflineServerArgs(initial, opts) {
  if (initial && typeof initial === 'object' && !(initial instanceof Uint8Array)) {
    return { initText: initial.initial, policy: optPolicy(initial) };
  }
  return { initText: initial, policy: optPolicy(opts) };
}

export function createRoP6OfflineServer(initial, opts = null) {
  const { initText, policy: patchPolicy } = parseOfflineServerArgs(initial, opts);
  const st = blankState();
  if (initText !== undefined) loadStateFile(st, initText, patchPolicy);
  const latch = { body: null }; // pump grant latch (inner+0x1540): runtime only
  let guestSnap = null; // @0x1e62e0 struct contents (guest memory, not state)
  // One live TM theater instance next to the EA state (H1): the theater
  // state object persists across requests; the server is built per request
  // so the status/result_point cash echo reads server+0x40 live (TM's ctx
  // freezes cash at construction). TM owns the three modules; this file
  // only wires them past the byte-exact statics above.
  let theaterState = createRoP6TheaterState();
  const theaterBuiltin = (url, p, srv) => {
    const server = createRoP6TheaterServer(theaterState, {
      cash: srv.cash | 0,
      buildBundle: (tst, story, meta) => buildRoP6TheaterBundle(tst, story, meta),
    });
    return server.request(String(url), decodeTheaterParams(p));
  };
  let theaterDispatchFn = theaterBuiltin; // fn(url, params, st) -> body|null
  return {
    state: st,
    patchPolicy,
    request(url, params) {
      const u = String(url);
      const p = (params === undefined || params === null) ? '' : String(params);
      return { code: 200, body: dispatch(st, u, p, theaterDispatchFn, patchPolicy) };
    },
    registerTheaterDispatch(fn) {
      // Override the TM hook (tests); null restores the built-in TM wiring.
      theaterDispatchFn = (typeof fn === 'function') ? fn : theaterBuiltin;
    },
    theaterDat() {
      // The theater .dat body, persisted NEXT TO the EA state file (the
      // 43-line moderncity_state_v1.dat shape is byte-exact and untouched).
      return serializeRoP6TheaterDat(theaterState);
    },
    loadTheaterDat(text) {
      // Adopt a .dat body on boot; a refusal leaves state untouched.
      const r = parseRoP6TheaterDat(text);
      if (r.refusal) return r;
      theaterState = r.state;
      return { ok: true };
    },
    serialize() {
      // Byte-exact moderncity_state_v1.dat body (43 \n lines, step 3).
      return serializeState(st);
    },
    load(text) {
      // Loader @0x232718 over the file body; false leaves st untouched.
      return loadStateFile(st, text, patchPolicy);
    },
    finalizerStep(claim) {
      // CONSOLE-PUMP / COMPLETION-PUMP LEG (@B 0x222d24).
      return finalizerStep(st, claim || {});
    },
    consoleFrame(text, guest) {
      return consoleFrame(st, latch, text, guest);
    },
    setGuestSnapshot(snap) {
      guestSnap = (snap === null || snap === undefined) ? null : snap;
    },
    getStatus() {
      return getStatus(st, guestSnap);
    },
    applyClear(which) {
      return applyClear(st, guestSnap, which);
    },
  };
}

export const __test = {
  blankState,
  parseBridgeInt,
  parseBridgeIntFull,
  paramValue,
  paramOffset,
  paramInt,
  decodeTheaterParams,
  base64Encode,
  satAdd,
  sortedInsert,
  sortedHas,
  extractPairs,
  extractSingles,
  syncGate,
  profilePrice,
  profileCost,
  profileValid,
  leaderScore,
  theatreFlag,
  gachaDraw,
  gachaEnable,
  gachaLcgA,
  gachaProfilePickB,
  bannerAssetFor,
  BANNER_URL_PREFIX,
  BANNER_NAMES,
  presentApply,
  pad3,
  serializeChapters,
  serializeEndings,
  serializeVectors,
  serializeProfiles,
  buildProfile,
  buildBadges,
  resolveFallback,
  dispatch,
  claimReader,
  finalizerStep,
  consoleFrame,
  getStatus,
  applyClear,
  countNeither,
  countEq3,
  L_FINAL_4107,
  L_FINAL_4108,
  STATE_HEADER,
  STATE_PRESETS,
  serializeState,
  loadStateFile,
  parseFullInt,
  parseFixedVector,
  parseClaimedVector,
  parseHexBytes,
  ROUTES,
  FN_MAP,
  STATIC_FN,
  STATIC_FN_MAP,
  PRICE_FN,
  PRICE_FILM,
  PRICE_TOKEN,
  PRICE_CASH,
  IAP_TABLE,
  FILM_TABLE,
  TOKEN_TABLE,
  CASH_TABLE,
  PRESENT_TABLE,
  EXTRA_BOUNDS,
};
