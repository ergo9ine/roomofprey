import { createRoP6OfflineServer } from './offline-server.js';
import { PackError } from '../../../platform/primitives/errors.js';
import { getRoP6Text, getRoP6ChallengeCount } from './tables.js';
import { rop6B64ToBytes } from './save.js';
import { resolveRoP6PatchPolicy } from './patches/policy.js';

// RoP6 (회색도시 2) network surface: what is genuinely networked, what a
// completion-path player hits, and the offline stub policy. Pack 5's
// src/game/rop5/net.js is the SHAPE MODEL only — every address/number below
// was re-derived from pack-6 bytes this round (.analysis/rop6/audit/L-audio.md §3).
//
// [p6-AS step 8] the guest's GameUtilNetwork is now WIRED to the offline
// server module (P6-EA offline-server.js — the bridge's OfflineServer
// ported): StartNetwork builds the request exactly as @0x1979ad / the send
// legs (TBH @0x195962) do, the response runs the OnHttpSuccess model
// (@0x197de5: result_code dispatch @0x197e24, per-task legs, the common
// tail @0x19822a, the error bands). Tables: AV23-gate7-guest-net.md;
// the op->task map below was re-derived this step (each movs r1 + bl
// StartNetwork site). Two round-3 refusals are RETIRED (their entries
// kept for the audio-net suite's length pin, reworded to point here).
//
// Guest binary: .analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32.
// Transport: HttpRequest class + boost::asio sockets (cflBoostNetworkMgr
// Connect @0x1f3625; PLT `socket`/`connect` present) — NOT libcurl (no curl
// import). GameUtilNetwork (Singleton @0x13e6d5) is the queue/dispatch layer:
//   StartNetwork(int req, void* ctx, CB(void*,int,int,int), i64 x4) @0x1979ad
//   -> AddNetSetToList @0x194f6d queues a StNetData; SendNetwork(int,i64,i64,
//   i64,i64,bool) @0x1957a1 (8,468 B — the request builder: per-type internals
//   REFUSED, see ROP6_NET_REFUSALS); OnHttpSuccess @0x197de5 (14,960 B fan-out
//   to the queued CBs — same refusal, internals unread); OnHttpFail @0x194799
//   arms RestartNetwork @0x197965 (the retry lane); token refresh
//   SetAccessRefreshTokenAndSave @0x195341 + SendNetworkInReIssueTokenQueue
//   @0x1978b5; notice lane RequestNoticeGet @0x194951 / StartNoticeNetwork
//   @0x1949fd / OnNoticeSuccess @0x19515d / OnNoticeFail @0x194831 /
//   CloseNoticePop @0x1946a5 / NetMessagePopCB @0x197a45 (message popups);
//   IsHttps check @0x194921.
//
// THE CALLBACK SURFACE (the deliverable): 47 handlers of the `EPviaii` shape
// (void* ctx, int req, int r2, int result) — 45 `NetCB_*`/`*NetCB` symbols +
// Talent::Talent_NetCB + CollectionMenu::NetworkCB + the internal
// NetMessagePopCB. Table below: head vaddr, symbol size (all pinned against
// .dynsym in the test), the FIRST instruction-window facts — a leading
// `cmp r1,#imm` request guard where the head has one (only rows verified as a
// first-statement r1 compare are given `req`; heads whose first cmp targets a
// loaded field are req:null by rule), the r2 role (cbz/cbnz result gate), and
// a first r3 compare where present. Everything beyond the head window is
// REFUSED (marked gate:'head-window' or 'UNREAD').
//
// COMPLETION PATH (what a story player actually hits offline):
// - op197 (GameScript::SetSwitchClear @0x1485a0 — chapter clear, 6 shipped
//   blocks) and op198 (Run+SetSwitchExtra+Save+StartScriptNetwork @0x1484f8 —
//   131 shipped blocks) BOTH PARK (thread bitmap @0x7b0960 bytes 133/134) and
//   their poll cases (ScriptPlay::RunOneTickImpl @0x147d64 tbh @0x147dee) read
//   the net byte [ScriptEngine+0x36d]: op197 case @0x147f62 `ldrb sb,[r0,#0x36d]`,
//   op198 case @0x147fbc-0x147fce, shared tail @0x148348 (`ldrb` + and #1
//   select — read with next instructions, trap #1). StartScriptNetwork CLEARS
//   the byte (@0x148518 strb r2==0), GameScript_NetCB @0x148559 SETS it to 1 on
//   the success lanes (@0x148568/0x14858a/0x148596), and GameScript::EndScript
//   @0x1486c4 writes r4. The full [eng+0x36d] consumer set is exactly these 9
//   sites (byte-scan this round: 0x147c3a, 0x147f62, 0x147fc8, 0x148348,
//   0x148518, 0x148568, 0x14858a, 0x148596, 0x1486c4) — the ONLY parked
//   script lane needing a network ANSWER.
// - GameScript_NetCB head (@0x148558-0x14859e): r2==0 (success) -> req==0x22
//   (34) re-issues StartScriptNetwork(31) (@0x14857a-0x148580 — the retry
//   lane) instead of releasing; any other req -> byte=1 (@0x148562-0x148568).
//   r2!=0 (result): r3==4 -> byte=1 AND [gs+0x1ac]=1 (@0x148590-0x14859a; the
//   op208 case reads [r8,#4]->+0x1ac @0x147fe2-0x147fee); r3 in {0,1} ->
//   byte=1 (@0x148584); other r3 -> NOTHING (stays parked; the engine retries
//   via RestartNetwork @0x197965). Offline policy: answer as the success lane
//   — resolveNet releases the park exactly like pack 5's op258 precedent
//   (src/game/rop5/net.js:100).
// - Every OTHER cb is a UI/menu lane (title init, account, shop, cash-shop,
//   postbox, costumes, episodes, notice popups, tutorial complete, push):
//   reachable only through menus, never through a parked script command.
//   Chapter UNLOCK itself needs no server: GameScript::SetSwitchClear @0x1485a1
//   writes local state (SetEpiState @0x152e70 + Save + DeleteDFile — H-save
//   §3). Pack 5's "ads" classes (AdPOPcornHandler/cTapjoyHandler/cNewADHandler)
//   are PACK-5-ONLY (C-main §1 rename census; `sym AdPOPcorn` = 0 of 14,819
//   here) — pack 6's "ad-ish" surface is the notice server + PostItem + Kakao
//   recommend lane (RecommendMenu KakaoCB_Succeeded @0x17189d,
//   PostItemManager @0x16bed5 / PostboxMenu NetCBs @0x16c231/0x16ce6d, and
//   GameUtilNetwork::AddPostItem(JsonObject) @0x194d35).
//
// ServerData (@0x14ee59 lane in O — GetPushToken @0x14ee59 ..
// SetEventBanner @0x14f259; T twins @0x19f6b1..@0x19fab1, dynsym census
// parity6b) is a CONFIG HOLDER, not a request engine — its
// NoticeUrl/FAQUrl/CouponUrl/PushToken getters have LOCAL writers via the
// console/config lane (H-save §3 hunt). ServerData::SetAgreeTermsVer @0x14f095
// is written by TitleMenu::CB_ComplateUserTermAgreement @0x17e2c9 and restored
// by LoadUseAgreeData @0x19c32d — the agree byte is local, A-file slot 1.

function rop6NetError(kind, message, info = {}) {
  return new PackError('ROP6_NET', `${kind}: ${message}`, { pack: 'rop6', kind, detail: info, info, props: info });
}

/** The script-engine net byte (the ONLY parked-command network gate). */
export const ROP6_NET_BYTE_OFF = 0x36d; // [ScriptEngine+0x36d]
export const ROP6_NET_BYTE_SITES = Object.freeze({
  init: '0x147c3a', clear: '0x148518', set1: '0x148568', set2: '0x14858a', set3: '0x148596',
  end: '0x1486c4', poll197: '0x147f62', poll198: '0x147fc8', pollTail: '0x148348',
});

/** Script-network request ids of the parked lane (GameScript_NetCB facts). */
export const ROP6_SCRIPT_NET = Object.freeze({
  start: '0x1484f8', // GameScript::StartScriptNetwork(int)
  cb: '0x148559', // GameScript::NetCB head
  reqScriptLane: 0x22, // cmp r1,#0x22 @0x14855e
  retryRenum: 31, // movs r1,#0x1f; b.w StartScriptNetwork @0x14857a-80
  parkOps: Object.freeze({ op197: { blocks: 6 }, op198: { blocks: 131 } }), // corpus counts (tests re-derive)
  resultSuccess: [0, 1, 4], // r3 lanes that set the byte; 4 additionally [gs+0x1ac] @0x14859a
  startNetwork: '0x1979ad',
  restart: '0x197965',
});

/** One row per 47-handler surface; `req` set ONLY where a leading
 *  `cmp r1,#imm` guards the head (head-window proof; UNREAD elsewhere). */
export const ROP6_NETCBS = Object.freeze([
  // ---- script lane (parks a thread; the offline port MUST answer) ----
  Object.freeze({ name: 'GameScript::GameScript_NetCB', lane: 'script', at: '0x148559', size: 72, req: 0x22, gate: 'r2==0 retry(31)|else byte=1; r3: 4->byte+[0x1ac], 0/1->byte', answer: 'resolveNet' }),
  // ---- title/boot/menu inits (UI-reachable only) ----
  Object.freeze({ name: 'TitleMenu::NetCB_UserTermUrl', lane: 'ui', at: '0x17e2ed', size: 296, req: null, gate: 'r2==1 head cmp; retry counter [this+0x12c]' }),
  Object.freeze({ name: 'TitleMenu::NetCB_UserTermVersion', lane: 'ui', at: '0x17e415', size: 80, req: null, gate: 'head-window' }),
  Object.freeze({ name: 'TitleMenu::__LoginNetCB', lane: 'ui', at: '0x17e46d', size: 484, req: null, gate: 'cbnz r2 fail; r1 router 1..0x24 tbh @0x17e482', note: 'req-range dispatcher, per-id bodies UNREAD' }),
  Object.freeze({ name: 'MainMenu::NetCB_InitMainMenu', lane: 'ui', at: '0x191a11', size: 312, req: 5, gate: 'r1 in {5,0x13(19),6} cases' }),
  Object.freeze({ name: 'MainMenu::NetCB_SyncSToC', lane: 'ui', at: '0x18ff31', size: 8, req: null, gate: 'head-window' }),
  Object.freeze({ name: 'MainMenuState::NetCB_RequestReviewAward', lane: 'ui', at: '0x192001', size: 76, req: null, gate: 'cbz r2; tail 0x191f2c' }),
  Object.freeze({ name: 'MainMenuState::NetCB_CheckReviewAward', lane: 'ui', at: '0x1920d9', size: 256, req: null, gate: '[ctx+0x2f8] head cmp' }),
  Object.freeze({ name: 'Tutorial::NetCB_TutorialComplete', lane: 'ui', at: '0x1542f9', size: 48, req: null, gate: 'vtable [r4+0xd0] lane' }),
  Object.freeze({ name: 'Talent::Talent_NetCB', lane: 'ui', at: '0x15bcdd', size: 10, req: 0x31, gate: 'req==49 DROPS (beq->bx lr); else b.w 0x15bc9c', note: 'SendPingPongNetwork @0x15abad is the requester' }),
  Object.freeze({ name: 'CPAMenu::NetCB_UpdateCPAReword', lane: 'ui', at: '0x157e61', size: 68, req: null, gate: 'head-window (clears [this+0xe8])' }),
  Object.freeze({ name: 'CollectionMenu::NetworkCB', lane: 'ui', at: '0x16986d', size: 276, req: null, gate: 'indexed by [this+0x62c]' }),
  Object.freeze({ name: 'InGameMenu::SaveNetCB', lane: 'ui', at: '0x178885', size: 120, req: null, gate: 'cbz r2' }),
  // ---- account / profile ----
  Object.freeze({ name: 'AccountRegisterMenu::NetCB_SetAccount', lane: 'account', at: '0x173199', size: 60, req: null, gate: 'cbnz r2' }),
  Object.freeze({ name: 'AccountRegisterMenu::NetCB_Init', lane: 'account', at: '0x173fed', size: 4, req: null, gate: 'stub' }),
  Object.freeze({ name: 'AccountLoadMenu::NetCB_LoadAccount', lane: 'account', at: '0x18c2c1', size: 100, req: null, gate: 'cbz r2' }),
  Object.freeze({ name: 'AccountLoadMenu::NetCB_GetUUID', lane: 'account', at: '0x18cff9', size: 4, req: null, gate: 'stub' }),
  Object.freeze({ name: 'OptionMenu::NetCB_SetAccount', lane: 'account', at: '0x179629', size: 56, req: null, gate: 'cbnz r2' }),
  Object.freeze({ name: 'OptionMenu::NetCB_PushOnOff', lane: 'account', at: '0x179085', size: 2, req: null, gate: 'bx-lr stub' }),
  Object.freeze({ name: 'OptionMenu::NetCB_Init', lane: 'account', at: '0x17bea1', size: 20, req: null, gate: 'head-window' }),
  Object.freeze({ name: 'DrapOutMenu::NetCB_DrapOutProc', lane: 'account', at: '0x18d59d', size: 92, req: null, gate: 'head-window' }),
  // ---- social / post / recommend ----
  Object.freeze({ name: 'PostboxMenu::NetCB_ReceivePostItemAll', lane: 'post', at: '0x16c231', size: 244, req: null, gate: 'cbz r2' }),
  Object.freeze({ name: 'PostboxMenu::NetCB_ReceivePostItem', lane: 'post', at: '0x16ce6d', size: 216, req: null, gate: 'cbz r2; r3!=0 early' }),
  Object.freeze({ name: 'PostboxMenu::NetCB_ReceivePostList', lane: 'post', at: '0x16df95', size: 4, req: null, gate: 'stub' }),
  Object.freeze({ name: 'RecommendMenu::NetCB_UpdateMainMenuBadge', lane: 'social', at: '0x170dbd', size: 44, req: null, gate: 'head-window' }),
  Object.freeze({ name: 'RecommendMenu::NetCB_SendRecommendID', lane: 'social', at: '0x171e19', size: 164, req: null, gate: 'head-window' }),
  Object.freeze({ name: 'RecommendMenu::NetCB_Init', lane: 'social', at: '0x17226d', size: 188, req: null, gate: 'r2<0 fail; req in {0x2e(46),0x2f(47)} cases', note: 'two guarded ids, first cmp is on r2 -> req:null by rule' }),
  // ---- shop / cash / IAP / season ----
  Object.freeze({ name: 'ShopMenu::NetCB_SyncSToC', lane: 'shop', at: '0x1741e9', size: 24, req: null, gate: 'head-window' }),
  Object.freeze({ name: 'ShopMenu::NetCB_FullVoicePack', lane: 'shop', at: '0x17437d', size: 376, req: null, gate: 'cbz r2' }),
  Object.freeze({ name: 'ShopMenu::NetCB_ShopInit', lane: 'shop', at: '0x175be9', size: 4, req: null, gate: 'stub' }),
  Object.freeze({ name: 'ShopMenu::NetCB_BuySeasonPass', lane: 'purchase', at: '0x175c15', size: 448, req: null, gate: 'r2 magic -0x453 select @0x175c28-2e' }),
  Object.freeze({ name: 'CashShopMenu::NetCB_MainMenuBadgeState', lane: 'shop', at: '0x17eaa5', size: 40, req: null, gate: 'head-window' }),
  Object.freeze({ name: 'CashShopMenu::NetCB_GetTransactionID', lane: 'purchase', at: '0x17f12d', size: 348, req: null, gate: 'state byte [this+0x390]<=4 head (NOT a req cmp)', note: 'round-2-head-scan false-positive corrected here' }),
  Object.freeze({ name: 'CashShopMenu::NetCB_CashShopInit', lane: 'shop', at: '0x17fd4d', size: 10, req: 0x15, gate: 'req==21 proceeds, else drop' }),
  Object.freeze({ name: 'CashShopMenu::NetCB_IAP_Transaction', lane: 'purchase', at: '0x17fd59', size: 588, req: null, gate: 'head-window' }),
  Object.freeze({ name: 'CashShopMenu::NetCB_BuyCash_ForDev', lane: 'purchase', at: '0x1800cd', size: 8, req: null, gate: 'head-window' }),
  // ---- episodes (pack-6 chapter purchase lane) ----
  Object.freeze({ name: 'EpisodeMenu::NetCB_BuyShortStory', lane: 'purchase', at: '0x1878bd', size: 432, req: null, gate: 'r2<0 fail; [this+0x258]<=2' }),
  Object.freeze({ name: 'EpisodeMenu::NetCB_BeginEpisode', lane: 'ui', at: '0x1898e9', size: 244, req: null, gate: 'cbz r2 then null-checks (no req cmp)', note: 'head-cmp on r0/r1 fields — req:null by rule' }),
  Object.freeze({ name: 'EpisodeMenu::NetCB_CheckEpisode', lane: 'ui', at: '0x18b325', size: 304, req: null, gate: 'cbz r2; [this+0x264] bounds' }),
  Object.freeze({ name: 'EpisodeMenu::NetCB_BuyVoice', lane: 'purchase', at: '0x18b285', size: 160, req: null, gate: 'head-window' }),
  Object.freeze({ name: 'EpisodeMenu::NetCB_UseDiscountCoupon', lane: 'purchase', at: '0x18b455', size: 56, req: null, gate: 'cbnz r2; [this+0x3b4] index bounds (no req cmp)' }),
  Object.freeze({ name: 'EpisodeMenu::NetCB_BuyMainEpisode', lane: 'purchase', at: '0x18b48d', size: 208, req: null, gate: 'r2 == -0x44e select @0x18b492-98', note: 'first cmp not on r1 — req:null by rule' }),
  Object.freeze({ name: 'EpisodeMenu::NetCB_EpisodeMenuInit', lane: 'ui', at: '0x18c059', size: 168, req: 0x13, gate: 'r1 in {0x13(19),0x15(21)} cases — leading cmp is on r1' }),
  // ---- costumes (pack-6 economy) ----
  Object.freeze({ name: 'CharacterMenu::NetCB_BuyCostume', lane: 'purchase', at: '0x183785', size: 188, req: null, gate: 'head-window' }),
  Object.freeze({ name: 'CharacterMenu::NetCB_ChangeCostumeEquip', lane: 'purchase', at: '0x183c49', size: 268, req: null, gate: 'head-window' }),
  Object.freeze({ name: 'CharacterMenu::NetCB_GetCostumeInfo', lane: 'shop', at: '0x18537d', size: 24, req: null, gate: 'head-window' }),
  // ---- engine-internal ----
  Object.freeze({ name: 'GameUtilNetwork::NetMessagePopCB', lane: 'notice', at: '0x197a45', size: 640, req: null, gate: 'head-window', note: 'server message popup consumer' }),
]);

/** Offline answer policy (PORT POLICY, not native — the native column above
 *  is the evidence; answers mirror pack 5's §10 plan, re-enumerated here).
 *  Unknown handler names THROW (never a silent success — pack-5 rule). */
export function answerRoP6Net(name, { ok = true } = {}) {
  const row = ROP6_NETCBS.find((r) => r.name === name);
  if (!row) throw rop6NetError('unknown-cb', `no such enumerated RoP6 network callback: ${name}`, { name });
  if (row.lane === 'script') {
    return { result: ok ? 4 : 5, note: 'byte=1 + [gs+0x1ac]=1 on ok; on fail the byte stays 0 (engine retries via RestartNetwork @0x197965) — the port resolvesNet() releases the park itself' };
  }
  if (row.lane === 'purchase') return { result: ok ? 1 : 0, owned: true, note: 'port policy: purchases answer OWNED (offline play must not gate on a till)' };
  if (row.lane === 'account' || row.lane === 'post' || row.lane === 'social' || row.lane === 'notice') return { result: ok ? 1 : 0, empty: true, note: 'port policy: init/list lanes answer success-with-nothing' };
  return { result: ok ? 1 : 0, note: 'port policy: UI lanes answer success (menu state only, never parked)' };
}

/** Refused by name — internals the head-window scan could not settle: */
export const ROP6_NET_REFUSALS = Object.freeze([
  Object.freeze({ name: 'SendNetwork per-type request bodies', cite: '[p6-AS step 8] RETIRED as a refusal — modelled in roP6NetParams (TBH @0x195962) + createRoP6Net().start (OnHttpSuccess @0x197de5: dispatch @0x197e24/@0x197eb4, per-task legs, tail @0x19822a, error bands); residual: T30/T48 send legs + T22-26 spill K/V (bridge-ignored, refused by name in code)' }),
  Object.freeze({ name: 'TitleMenu::__LoginNetCB per-req bodies', cite: 'tbh @0x17e482, ids 1..0x24' }),
  Object.freeze({ name: 'server URLs / host constants', cite: '[p6-EB step 2] PARTLY RETIRED: the coupon-verify URL IS code-referenced (ServerData::GetCouponUrl @0x14f2cd, pool @0x14f378-82 -> fmt @0x7b0c08 + base @0x7b0c10 + params @0x7b0c50; roP6CouponVerifyUrl). Still refused: NoticeUrl/FAQUrl lanes (GetNoticeUrl @0x14f2b9; no call-site pool proven) and every other literal host' }),
  Object.freeze({ name: 'Kakao SDK wiring', cite: 'cKakaoAccessor @0x1cfd85, onRegisterResult @0x1d02e9 — JNI/SDK side' }),
  Object.freeze({ name: 'boost socket transport', cite: 'cflBoostNetworkMgr::Connect @0x1f3625 + PLT socket/connect — transport not modelled' }),
  Object.freeze({ name: 'ads', cite: 'PACK-5-ONLY: AdPOPcorn/cTapjoy/cNewAD classes absent from pack-6 .dynsym (0 matches); C-main §1' }),
]);

// =====================================================================
// [p6-AS step 8] GameUtilNetwork wired to the offline server (P6-EA
// offline-server.js). StartNetwork(task, ...) builds URL = base + '/' +
// SET_05[task].path (the NetTable, 92 x 8 B: pool-offset + flag) exactly
// as @0x1979ad / the send legs (TBH @0x195962) do; the response runs the
// OnHttpSuccess model (result_code dispatch @0x197e24 / jump table
// @0x197eb4, the per-task response legs, the common tail @0x19822a, the
// error bands) and the error path runs OnHttpFail @0x194799. Tables:
// AV23-gate7-guest-net.md §3/§4 (wired from) + DB-guest-net.md (input,
// corrected where it differs — see the record). The op->task map and the
// T17/T34/T42 leg details were re-derived this step (each cite below).
// =====================================================================

/** The dead live-server base (guest literal @0x7b2590): StartNetwork builds
 *  URL = base + '/' + path (@0x19585e, via the "%s/%s" fmt @0x7b25c8). The
 *  port keeps the literal for URL building; the request never leaves the
 *  process (the offline server answers in-process). null base = the silent
 *  drop @0x1979ca (no CB). */
export const ROP6_NET_BASE_DEFAULT = 'https://vip-myst2-gs.433live.kr:12011';
/** Client version literal @0x7b2478 (DB §6 "version footer"; AV23 C1: the
 *  0x7a2478 cite was wrong, 0x7b2478 is the literal). Sent on fixed-material
 *  legs (T1/T2/T4/T7); the bridge ignores it. */
export const ROP6_NET_VERSION = '2.2.12.1';
/** Fixed send material (DB §6): store_type=12 (Android @0x7b2468),
 *  os_type=2, client_secret (per-install, @0x7b248c — the port sends the
 *  literal slot empty: the bridge ignores it). */
export const ROP6_NET_SEND_MATERIAL = Object.freeze({ storeType: 12, osType: 2 });

// [p6-EB step 2] ServerData::GetCouponUrl @0x14f2cd builds the coupon-verify
// URL: sprintf(sp+8, "%s%s" @0x7b0c08, base @0x7b0c10, params-fmt @0x7b0c50)
// via the pc-relative pool @0x14f378-82, then appends (blx @0x74ed58 with
// ServerData+0x14 @0x14f30a; strcat @0x14f31c) into the 300-B ServerData+0x8c
// buffer (memset 0x12c @0x14f2de). The bridge's gate 3 watches the aspx
// substring (bridge immediates @0x1dc408-2c); the served COUPON_URL
// (offline JSON @0x12e99a) is the gate-2 leg instead. ssn/aid producers
// (ServerData+0x14) are unreversed — the caller passes them explicitly and
// the bridge gate reads neither.
/** sprintf format @0x7b0c08. */
export const ROP6_COUPON_URL_FMT = '%s%s';
/** Verify base @0x7b0c10 (pool @0x14f37c). */
export const ROP6_COUPON_VERIFY_BASE = 'http://ppi-kakao.four33.co.kr:10001/events/VerifyCouponA.aspx?';
/** Params format @0x7b0c50 (pool @0x14f380). */
export const ROP6_COUPON_VERIFY_PARAMS = 'ssn=%d&aid=%s';
/** ServerData+0x8c buffer length (memset 0x12c @0x14f2de). */
export const ROP6_COUPON_URL_BUFFER = 300;
/** Build the filled verify URL (base + ssn=<int>&aid=<raw>). aid passes
 *  through RAW (the gate compares raw bytes); ssn truncates to int32 like
 *  %d. Over-long output is returned whole — the native sprintf is
 *  unbounded (a >299-char fill overruns the 300-B buffer on-device) and
 *  the test pins the exact lengths instead of inventing a clamp. */
export function roP6CouponVerifyUrl(ssn, aid) {
  const s = Number.isFinite(Number(ssn)) ? (Number(ssn) | 0) : 0;
  return `${ROP6_COUPON_VERIFY_BASE}ssn=${s}&aid=${typeof aid === 'string' ? aid : ''}`;
}

/** The NetTable: SET_05 (xlsx set 5, 92 rows x 8 B: u32 pool-offset +
 *  flag@+4, flag==1 -> POST + TBH params @0x195962, else bare GET via the
 *  beq @0x195894). Pinned from shipped bytes this step (own SET_05 dump:
 *  count=92 stride=8; pool offsets 193869..195478); the net test asserts
 *  this pin equals the live xlsx read row-for-row. Route/method per row =
 *  AV23 §3 (verified: 15/16 share costume/wear, 17 = update, 18 = status,
 *  19/37/38/45/46/49 are GET, 22-26 share shop/purchaseItem, 27/28 carry
 *  the shop/ prefix, 40 = POST empty map). DB §1's divergent rows (15/16
 *  wear/update, 17 status, 18 lobby/costumeInfo, 19/37/38/45 POST, 22-26
 *  distinct paths) are REFUTED by the bytes — the DB lane owns that fix. */
const ROP6_NET_TABLE_PIN = [
  'NONE', 'auth/issueUUID', 'auth/checkMarket', 'option/setPushSwitch',
  'auth/checkDisplay', 'lobby/status', 'lobby/eventNoti', 'auth/login',
  'auth/refreshToken', 'auth/beginAccountPortability',
  'auth/endAccountPortability', 'auth/statusAccountPortability',
  'user/myInfo', 'user/status', 'tutorial/done', 'costume/wear', 'costume/wear',
  'costume/update', 'costume/status', 'episode/status',
  'episode/applyDiscountCoupon', 'shop/status', 'shop/purchaseItem',
  'shop/purchaseItem', 'shop/purchaseItem', 'shop/purchaseItem',
  'shop/purchaseItem', 'shop/beginIapTransaction', 'shop/endIapTransaction',
  'pparoo/purchasePoint', 'user/delete', 'sync/login', 'episode/verify',
  'episode/begin', 'episode/clear', 'mission/clear', 'sync/up', 'sync/down',
  'giftbox/list', 'giftbox/receive', 'giftbox/receiveAll', 'quest/update',
  'quest/reward', 'event/status', 'event/reward', 'event/marketUrl',
  'referral/status', 'referral/share', 'referral/submit',
  'ping/status', 'theater/status', 'theater/mystory', 'theater/myscene',
  'theater/story', 'theater/loadstory', 'theater/loadscene',
  'theater/sceneScript', 'theater/insertscript', 'theater/createstory',
  'theater/createscene', 'theater/removescene', 'theater/removestory',
  'theater/removescript', 'theater/modifyStory', 'theater/modifyScene',
  'theater/modifyScript', 'theater/changeAuthorStoryOrder',
  'theater/changeAuthorSceneOrder', 'theater/changeStorySceneOrder',
  'theater/changeSceneScriptOrder', 'theater/unattachedScene',
  'theater/insertStoryScene', 'theater/removeStoryScene', 'theater/cloneScene',
  'theater/expandSlot', 'theaterboard/archives', 'theaterboard/uploads',
  'theaterboard/story', 'theaterboard/uploadStory', 'theaterboard/all',
  'theaterboard/mystory', 'theaterboard/playranking',
  'theaterboard/likeranking', 'theaterboard/eventapplied',
  'theaterboard/archive', 'theaterboard/like', 'theaterboard/reportabuse',
  'theaterboard/storyData', 'theaterboard/remove', 'theaterboard/rmarchive',
  'theaterboard/updateArchive', 'theaterboard/play',
];
// flag==1 (POST) rows; every other row is a bare GET (flag 0 skips the TBH
// @0x195894). Own dump: GET = 5,6,12,13,19,31,37,38,45,46,49 (game) +
// 50-56,70,75-77,79-83,87 (theater).
const ROP6_NET_TABLE_POST = new Set([
  0, 1, 2, 3, 4, 7, 8, 9, 10, 11, 14, 15, 16, 17, 18, 20, 21, 22, 23, 24, 25,
  26, 27, 28, 29, 30, 32, 33, 34, 35, 36, 39, 40, 41, 42, 43, 44, 47, 48,
  57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 72, 73, 74, 78,
  84, 85, 86, 88, 89, 90, 91,
]);
export const ROP6_NET_TABLE = Object.freeze(
  ROP6_NET_TABLE_PIN.map((path, task) => Object.freeze({ task, path, post: ROP6_NET_TABLE_POST.has(task) })),
);

/** Read the NetTable LIVE from staged xlsx (SET_05) — the pin check: every
 *  row's {path, post} must equal ROP6_NET_TABLE (asserted by test). */
export function roP6NetTableFromTables(tables) {
  const sheet = tables?.sheets?.SET_05;
  if (!sheet || sheet.count !== 92 || sheet.stride !== 8) {
    throw rop6NetError('net-table-absent', 'SET_05 (92 x 8 B) is not staged', {});
  }
  const rows = [];
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  for (let i = 0; i < 92; i += 1) {
    const poolOff = dv.getUint32(i * 8, true);
    rows.push({ task: i, path: getRoP6Text(tables, poolOff), post: sheet.rows[i * 8 + 4] === 1 });
  }
  return rows;
}

/** Script op -> network task, T-numbered (StartScriptNetwork takes the code
 *  in r1: T @0x198bbc, reached by the T246 tail b.w @0x198d76; the O-side
 *  contract @0x1484f8 `mov r5,r1` is the same shape). Every row carries
 *  its own T cite (the movs r1,#code + bl/b.w pair); the 10 op sites below
 *  (79/197 share one) + GameScript_NetCB's 34->31 chain are the senders.
 *  Codes 12/13/29/45 have NO sender (no native site per
 *  DB §3, no script op per this map — dead codes: builders + legs exist,
 *  callers don't). */
export const ROP6_SCRIPT_NET_TASKS = Object.freeze({
  79: 34, 197: 34, // SetSwitchClear @0x1485a0: movs r1,#0x22 @0x1485d8 + bl @0x1485da
  114: 36, // op114 stage-2 @0x14ab54: movs r1,#0x24 @0x14ab74 + bl @0x14ab76
  116: 36, // op116 stage-2 @0x14ab1c: movs r1,#0x24 @0x14ab32 + bl @0x14ab34
  198: 36, // op198 stage-2 @0x14b2f2: movs r1,#0x24 @0x14b330 + bl @0x14b332
  223: 35, // op223 stage-2 @0x14a63a: movs r1,#0x23 @0x14a676 + bl @0x14a678 (op220 sends NOTHING)
  246: 16, // T246 GetCosData-gate -> ChangeScriptCos @0x198ce4: movs r1,#0x10 @0x198d6e + tail b.w @0x198d76 (NEW T sender; O243 had no entry)
  247: 16, // T247 =O244 ChangeScriptCos @0x198ce4 -> StartScriptNetwork(16) (tail b.w @0x198d76)
  248: 16, // T248 =O245 ReturnScriptCosData -> StartScriptNetwork(16) @0x19a816
  249: 17, // T249 =O246 GetCosBuyState-gate -> StartScriptNetwork(17) @0x199520 (movs r1,#0x11 @0x19951e)
  250: 17, // T250 =O247 GetCosBuyState-gate -> StartScriptNetwork(17) @0x19a79e
});

/** The five sync-snapshot group keys (MakeSendDataForServer x5 @0x19613c,
 *  TBH5 loop @0x1971ba — the T34/35/36 send legs append each non-EMPTY
 *  group). Grammar per the bridge's syncGate (EA port, byte-verified):
 *  c_i = `slot|field^...` (slot 1..4), g_i = `idx|val^...` (idx <= 3003,
 *  val <= 3), s_s/s = `idx^...` (idx < 1504 / < 504), t_s = `idx|val^...`
 *  (idx <= 203, val <= 3); empty value -> 4001 (so EMPTY groups are
 *  OMITTED, never sent bare). */
export const ROP6_NET_SNAPSHOT_KEYS = Object.freeze(['c_i', 'g_i', 's_s', 's', 't_s']);

/** Build the sync-snapshot params the port can PROVE from its own guest
 *  state (the T34/35/36 send legs @0x196084/@0x197386/@0x196254):
 *  - g_i: the port's goalStates (278 x 2-bit MSB-first @GS+0x31374) as
 *    `idx|val` pairs for nonzero entries (bridge packing MSB-first too).
 *  - s: the port's summaryBits set-bit indexes (< 504 both sides).
 *  - c_i/s_s/t_s: OMITTED — no proven guest->snapshot mapping (the char
 *    profiles, the 188 B select and the 2-bit tutorial encodings are
 *    unmapped; emitting invented pairs would POISON the bridge state, so
 *    absence — which the gate skips — is the honest shape). The bridge's
 *  indexOf quirk (EA: `s=` matches inside `t_s=`) cannot fire: t_s/s_s
 *  are never emitted; `s=` still goes FIRST defensively. Returns '' when
 *  both groups are empty (a bare sync/up -> gate 2 plain OK). */
export function roP6NetSnapshots(gs) {
  const parts = [];
  const sBits = gs?.summaryBits;
  if (sBits && sBits.length) {
    const idx = [];
    const cap = Math.min(sBits.length * 8, 504);
    for (let i = 0; i < cap; i += 1) {
      if ((sBits[i >> 3] >> (7 - (i & 7))) & 1) idx.push(String(i));
    }
    if (idx.length) parts.push(`s=${idx.join('^')}`);
  }
  const goals = gs?.goalStates;
  if (goals && goals.length) {
    const pairs = [];
    const cap = Math.min(goals.length * 4, 3004);
    for (let i = 0; i < cap; i += 1) {
      const v = (goals[i >> 2] >> ((3 - (i & 3)) * 2)) & 3;
      if (v) pairs.push(`${i}|${v}`);
    }
    if (pairs.length) parts.push(`g_i=${pairs.join('^')}`);
  }
  return parts.join('&');
}

function netInt(v, dflt) {
  return Number.isInteger(v) ? v : dflt;
}

/** The send legs (SendNetwork TBH @0x195962, per DB §3 S@ + AV23 fixes):
 *  task -> `k=v&...` param string. `ctx` = {gs, sd, args}: gs = the guest
 *  GameSwitch (snapshots, epiNum), sd = the port's ServerData mirror
 *  (uuid/tokens/push/point), args = the caller's explicit values (purchase
 *  ids, costume triple, quest idx, ...). GET tasks (flag 0) return ''
 *  (the beq @0x195894 skips the TBH). T30/T48 legs + the T22-26 spill K/V
 *  are REFUSED BY NAME (bridge-ignored; the port sends '' / the 5 named).
 *  T40 = POST with the default empty-map leg @0x1959c6 (AV23 §3). Never
 *  throws (unknown task -> '' + the caller records the refusal). */
export function roP6NetParams(task, ctx = {}) {
  const { gs = null, sd = null, args = {} } = ctx;
  const row = ROP6_NET_TABLE[task];
  if (!row || !row.post) return '';
  const uuid = sd?.uuid ?? '';
  const epiNum = Number.isInteger(gs?.epiNum) ? gs.epiNum : -1;
  const triple = (t, c, m) => `t_ep_i=${t}&c_ep_i=${c}&c_ms_i=${m}`;
  const snaps = () => roP6NetSnapshots(gs);
  const withSnaps = (head) => {
    const s = snaps();
    return s ? `${head}&${s}` : head;
  };
  switch (task) {
    case 1: return `client_secret=&store_type=12&os_type=2&uuid=${uuid}&client_rand=1&version=${ROP6_NET_VERSION}`;
    case 2: return `store_type=12&version=${ROP6_NET_VERSION}`;
    case 3: return `cps=${netInt(args.cps ?? sd?.pushSwitch, 0)}`;
    case 4: return `client_secret=&os_type=2&version=${ROP6_NET_VERSION}`;
    case 7: return `client_secret=&uuid=${uuid}&push_token=${args.pushToken ?? ''}&os_type=2&store_type=12&version=${ROP6_NET_VERSION}`;
    case 8: return `client_secret=&refresh_token=${sd?.tokens?.refresh ?? ''}&access_token=${sd?.tokens?.access ?? ''}&uuid=${uuid}`;
    case 9: case 10: return `client_secret=&uuid=${uuid}&e=${args.e ?? ''}&r=${args.r ?? ''}`;
    case 11: return `client_secret=&uuid=${uuid}`;
    case 14: return `i=${netInt(args.i, -1)}`;
    case 15: case 16: return `s=${netInt(args.s, -1)}&h=${netInt(args.h, -1)}&b=${netInt(args.b, -1)}`;
    case 17: return `h=${netInt(args.h, -1)}&b=${netInt(args.b, -1)}`;
    case 18: return `c=${netInt(args.c, -1)}`;
    case 20: return `i=${netInt(args.i, -1)}`;
    case 21: return 'o=2&s=12';
    case 22: case 23: case 24: case 25: case 26:
      // The 3 spill K/V @0x197092-0x1971e0 are REFUSED BY NAME (bridge echo-only).
      return `g_i=${netInt(args.g_i, -1)}&c_i=${netInt(args.c_i, -1)}&t=${netInt(args.t, -1)}&i=${netInt(args.i, -1)}&cl_ms_i=${netInt(args.cl_ms_i, -1)}`;
    case 27: return `o=2&s=12&i=${netInt(args.i, -1)}`;
    case 28: return `o=2&s=12&t=${args.t ?? ''}&x=0&y=0&r=0`; // x/y = GetVerify0/1 @0x198f58: REFUSED (bridge ignores T28 params)
    case 29: return `i=${netInt(args.i, -1)}`;
    case 30: return ''; // REFUSED BY NAME: the T30 send leg @0x1967ca is unmapped; the bridge 4104s regardless
    case 32: return `i=${netInt(args.i, -1)}`;
    case 33: return `e_i=${netInt(args.e_i, -1)}&m_i=${netInt(args.m_i, -1)}`;
    case 34: return withSnaps(triple(netInt(args.t_ep_i, epiNum >= 0 ? epiNum + 1 : -1), netInt(args.c_ep_i, epiNum), netInt(args.c_ms_i, -1)));
    case 35: return withSnaps(`${triple(netInt(args.t_ep_i, -1), netInt(args.c_ep_i, epiNum), netInt(args.c_ms_i, -1))}&cl_ms_i=${netInt(args.cl_ms_i, -1)}`);
    case 36: return withSnaps(triple(netInt(args.t_ep_i, -1), netInt(args.c_ep_i, epiNum), netInt(args.c_ms_i, -1)));
    case 39: return `pi=${netInt(args.pi, -1)}&ni=${netInt(args.ni, -1)}`;
    case 40: return ''; // POST, default empty-map leg @0x1959c6
    case 41: return `q=${args.q ?? ''}&qc=${netInt(args.qc, -1)}&qo=${netInt(args.qo, -1)}`; // q = "%d|%d|%d"; the T41 c_i refused (bridge ignores)
    case 42: return `qi=${netInt(args.qi, -1)}`;
    case 43: case 44: return 't=1';
    case 47: return `v=${args.v ?? ''}`; // v = an xls string @0x195f62: REFUSED which (bridge static)
    case 48: return ''; // REFUSED BY NAME: the T48 send leg @0x195ee4 is unmapped; the bridge 4106s regardless
    default: return '';
  }
}

// ---- JSON field readers (GetInt32Json / GetStringJson / GetJsonObject
// semantics: a missing/wrong-typed key FAILS the read (cbz/cmp legs skip),
// it never throws and never invents a default) ----
function netJsonInt(json, key) {
  const v = json?.[key];
  return typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : null;
}
function netJsonStr(json, key) {
  const v = json?.[key];
  return typeof v === 'string' ? v : null;
}
function netJsonArr(json, key) {
  const v = json?.[key];
  return Array.isArray(v) ? v : null;
}
function netJsonObj(json, key) {
  const v = json?.[key];
  return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
}
function b64ToBytesSafe(s) {
  try { return rop6B64ToBytes(s); } catch { return null; }
}

/** Fresh ServerData mirror: every field the response legs write that is
 *  NOT a guest GameSwitch pool (point, tokens, uuid, banners, postbox,
 *  purchase info, ...) rides here; guest pools are written on gs. */
export function roP6NetMirrorFresh() {
  return {
    point: 0, uuid: '', warning: '', tokens: { access: '', refresh: '', resetSec: null },
    pushSwitch: 0, screenRate: 0, syncFlag: 0, termsVer: 0, agreeVer: 0,
    apActive: 0, couponView: 0, apJoinLockDay: 0, apLockDay: 0, apRegistered: 0,
    infoUser: '',
    cpa: null, badges: {}, banners: [], purchaseItems: {}, fullVoice: {},
    pointItems: [], extUrl: '', brandUrl: '', policyUrl: '',
    seasonPass: 0, seasonPassItem: null, episodePack: 0, episodePackItem: null,
    episodeVoice: null, fullVoiceBought: false, fullVoiceBuyable: null,
    lobbyStatus: null, eventFlag: 0, recommendChat: null,
    post: { count: 0, expire: 0, list: [] }, postItems: [],
    costumeInfo: null, costumeWear: null, costumeWearApplies: [],
    recommend: {}, recommendMsg: null, eventStatus: null,
    marketUrl: '', txn: { id: '', product: '' }, couponCount: 0,
    questApplied: null, tutorialDone: [], withdrawn: false,
    loading: false, popup: null, reissueBlocked: false, scriptResume1ac: false,
    syncDown: {}, cbs: [], armSet: [],
  };
}

/** GameScript::NetCB @0x14854c, pure (the loop feeds its verdict to the
 *  session): code 34 chains 31 (the caller runs the chained exchange and
 *  feeds ITS verdict back); r3==4 sets [script+0x1ac] (the port records it
 *  on the mirror — the slot is unmodelled, op208 reads flags instead).
 *  Cites: cbnz @0x14855c / cmp-0x22 @0x14855e / movs-0x1f+b.w @0x14857a-80
 *  / byte=1 @0x148562-68 / r3{0,1} @0x148584 / r3==4 @0x148590-9a. */
export function roP6GameScriptNetCB(code, result, r3) {
  if (result === 0) {
    if (code === 34) return { released: false, chain: 31 };
    return { released: true, chain: 0 };
  }
  if (r3 === 4) return { released: true, chain: 0, resume1ac: true };
  if (r3 === 0 || r3 === 1) return { released: true, chain: 0 };
  return { released: false, chain: 0 };
}

/** Create the guest's GameUtilNetwork bound to an offline server.
 *  `opts`: {server?, gs?, tables?, persist?, hooks?} — server = a P6-EA
 *  offline server (default: fresh); gs = the guest GameSwitch (null =
 *  mirror-only: guest-pool applies are recorded as unapplied, never
 *  thrown); tables = staged xlsx (tiers + console sets; null = the legs
 *  needing them record + skip); persist = (save) => void (the T34/T42/
 *  T37/T17/T14/T15-16 Save legs call it with their native Save case —
 *  [P6-C01] A-only, never a D write; null = recorded, not run);
 *  hooks = {onCb?, onWithdraw?} (UI-lane seams; onWithdraw gates the
 *  T30/[SD+0x312] wipe — default: record-only, NEVER auto-wipes). */
function parseQuestRewardQi(params) {
  const at = params.indexOf('qi=');
  if (at < 0) return -1;
  const start = at + 3;
  let end = params.indexOf('&', start);
  if (end < 0) end = params.length;
  const raw = params.slice(start, end);
  if (!/^-?\d+$/.test(raw)) return -1;
  const n = Number(raw);
  return (Number.isSafeInteger(n) && n >= 0 && n <= 98) ? n : -1;
}

// @B 0x1dbbe0..0x1dcc6c completion-pump intercept for guest POST /quest/reward:
// reads live GameSwitch grade (@0x144) + rewardable (@0x15c) + SET_19 tiers,
// runs claimReader (@0x220d50) + server.finalizerStep (@0x222d24), credits
// cash + claimed tier, and returns the completed JSON body.
function pumpRoP6QuestReward(server, gs, tables, params) {
  const s19 = tables?.sheets?.SET_19;
  if (typeof server?.finalizerStep !== 'function'
    || !gs || typeof gs.getChallengeGrade !== 'function'
    || typeof gs.getChallRewardable !== 'function'
    || !s19?.rows) {
    return null;
  }
  const qi = parseQuestRewardQi(params);
  if (qi < 0 || qi >= s19.count) {
    return server.finalizerStep({ idx: -1, grade: -1, pair: -1, cash: -1 });
  }
  const grade = gs.getChallengeGrade(qi);
  const rewardable = gs.getChallRewardable(qi);
  let claim = null;
  if ((grade >>> 0) <= 2 && rewardable === 1) {
    const dv = new DataView(s19.rows.buffer, s19.rows.byteOffset, s19.rows.byteLength);
    const off = qi * s19.stride;
    const pairs = [
      [dv.getInt16(off + 8, true), dv.getInt16(off + 10, true)],
      [dv.getInt16(off + 12, true), dv.getInt16(off + 14, true)],
      [dv.getInt16(off + 16, true), dv.getInt16(off + 18, true)],
    ];
    for (let idx = grade; idx <= 2; idx += 1) {
      if (pairs[idx][0] >= 0 && pairs[idx][1] > 0) {
        claim = { idx: qi, grade: idx, pair: idx + 1, cash: pairs[idx][1] };
        break;
      }
    }
  }
  return server.finalizerStep(claim ?? { idx: -1, grade: -1, pair: -1, cash: -1 });
}

export function createRoP6Net(opts = {}) {
  const patchPolicy = (opts.patchPolicy || typeof opts.patchMode === 'string')
    ? resolveRoP6PatchPolicy(opts)
    : null;
  const server = opts.server ?? createRoP6OfflineServer(undefined, patchPolicy ? { patchPolicy } : null);
  const gs = opts.gs ?? null;
  const tables = opts.tables ?? null;
  const persist = typeof opts.persist === 'function' ? opts.persist : null;
  const hooks = opts.hooks ?? {};
  const sd = roP6NetMirrorFresh();
  const netDatas = new Map(); // task -> {pv, cb, params} (AddNetSetToList @0x194f6d / DeleteNetData @0x195004)
  const reissueQueue = []; // task-id queue [mgr+0x3c]..[mgr+0x4c] (SendNetworkInReIssueTokenQueue @0x1978b4)
  const exchanges = []; // recent exchange records (capped; tests + the loop read the tail)
  let base = opts.base ?? ROP6_NET_BASE_DEFAULT;
  let t8Pending = false;

  function startTask8(o) {
    t8Pending = true;
    try {
      return start(8, o);
    } finally {
      t8Pending = false;
    }
  }

  function logExchange(rec) {
    exchanges.push(rec);
    if (exchanges.length > 500) exchanges.splice(0, exchanges.length - 500);
    return rec;
  }
  // [P6-C01] `save` is the leg's native Save case (GameUtilSave::Save
  // @0x1f0c20) or, for a multi-Save leg, its A-slot list; the host persist
  // callback writes exactly those A slots and never the D checkpoint.
  function didPersist(leg, rec, save) {
    if (persist) { persist(save); rec.applied.push(`${leg}:persist`); }
    else rec.skipped.push(`${leg}:persist(hostless)`);
  }
  function tiersOf(id) {
    // SET_19 tiers via the host tables (getRoP6ChallengeCount @0x1922c0
    // reads the s16 row); null without tables (counter-only legs).
    if (!tables) return null;
    try {
      return [getRoP6ChallengeCount(tables, id, 0), getRoP6ChallengeCount(tables, id, 1), getRoP6ChallengeCount(tables, id, 2)];
    } catch { return null; }
  }
  function invokeCb(cb, pv, code, result, r3, rec) {
    // The common tail's NULL-guarded callback(pv, code, result, -1)
    // @0x19822a (cbz @0x19823e + cbz @0x198244 skip a NULL CB — T8/T41).
    if (cb === null || cb === undefined) { rec.skipped.push(`cb:null(code ${code})`); return { invoked: false }; }
    const fire = { cb, pv: pv ?? null, code, result, r3 };
    sd.cbs.push(fire);
    rec.cb = fire;
    if (typeof hooks.onCb === 'function') hooks.onCb(fire);
    return { invoked: true, fire };
  }
  function pumpReissue(rec) {
    // SendNetworkInReIssueTokenQueue @0x1978b4 (the tail's pump, bl
    // @0x19825e): walk [mgr+0x3c]..[mgr+0x4c] (@0x1978b8-8e4), resend
    // each queued task via its stored NetData (SAME params — the send
    // call past +0x6a is unread, the params identity is pinned by test).
    // Empty = no-op (the common case — the bridge never issues -12).
    while (reissueQueue.length) {
      const q = reissueQueue.shift();
      rec.applied.push(`reissue-pump:task${q.task}`);
      start(q.task, { params: q.params, pv: q.pv, cb: q.cb, args: q.args, depth: (q.depth | 0) + 1 });
    }
  }
  function tail(task, json, rec, r3 = -1) {
    // The common tail @0x19822a: CloseLoadingView @0x13f690 (bl
    // @0x198232), FindNetData @0x1950d4 (bl @0x19823a), the
    // NULL-guarded callback(pv, code, result_code, -1),
    // DeleteNetData @0x195004 (bl @0x198258), the reissue-queue pump
    // @0x1978b4 (bl @0x19825e).
    sd.loading = false;
    const nd = netDatas.get(task) ?? { pv: null, cb: rec.cbName ?? null };
    netDatas.delete(task);
    invokeCb(nd.cb, nd.pv, task, rec.result, r3, rec);
    if (rec.medalQi !== undefined && rec.cb) {
      // CollectionMenu::NetworkCB @0x16986c shows ShowPopup_Medal
      // @0x18f910 @0x169916 on EVERY fire (no result gate — the four
      // [rec+8]-bit paths all converge there). CC resolves the
      // variant (bit4->r5=2, bit3->r5=1, bit2/else->r5=0xff) from its
      // row state; the port records the intent on the fire.
      rec.cb.medal = { qi: rec.medalQi, popup: 'ShowPopup_Medal@0x18f910' };
      rec.applied.push(`t42:medal(qi=${rec.medalQi})`);
    }
    pumpReissue(rec);
    return rec;
  }
  function readPoint(json, rec, leg) {
    // result_point -> the ServerData point (the T22-26/T28/T39/T42/-602
    // echo legs; skip-on-missing).
    const p = netJsonInt(json, 'result_point');
    if (p === null) { rec.skipped.push(`${leg}:result_point(absent)`); return; }
    sd.point = p;
    rec.applied.push(`${leg}:point=${p}`);
  }
  function applyT42Tail(id, rec) {
    // The T42 result-0 tail @0x199204-@0x19921e: Save(6,-1,-1) +
    // CompleteChallenge(sb) — result-0 ONLY (the error paths rejoin
    // at the popup/tail, never here; -702 persists via its own
    // Save(6) @0x199ff2). The NetCB @0x16986c then fires via the tail.
    didPersist('t42', rec, 6); // Save(6,-1,-1): A{challenge}
    if (!gs || typeof gs.completeChallenge !== 'function') {
      rec.skipped.push('t42:completeChallenge(hostless)');
      return;
    }
    const done = gs.completeChallenge(id, (i) => tiersOf(i));
    rec.applied.push(`t42:complete(${id})bump=${done.bumped ? 1 : 0}`);
  }
  function successLegs(task, json, rec, args) {
    // The per-task result_code==0 response legs (O jump table
    // @0x197eb4: codes 1..47, subs#1/cmp#0x2e/bhi @0x197ea0-2; codes
    // 48/49 + out-of-range skip straight to the tail). [parity6b] The
    // device runs the THEATER twin GameUtilNetwork::IsResponseIsJson
    // @0x1eb2ad (17,608 B): identical head skeleton (+0x460 band,
    // -12 / -1102 / -1116 / -1118 tree @0x1eb2f8-342) and a WIDER
    // table @0x1eb37c (subs#1/cmp#0x5a @0x1eb368-a: codes 1..91 —
    // 48..91 are the TheaterDataManager/BoardDataManager
    // NetworkResult_* legs, which the port's TM theater lane consumes
    // server-side; codes 48/49/78/87 point straight at the T tail
    // @0x1eb8b4). Per-leg O<->T call-sequence equivalence was
    // re-derived for all 47 shared codes (parity6b): equal except
    // T7 (policy pair), T18 (update_costume), T19 (SetEpiState),
    // T21 (AlignPointInfo + episode-pack in place of full-voice) —
    // all four now follow T below. The T common exit delegates to
    // CloseLoadingAndDeleteCurNet @0x1eacf9 (= CloseLoadingView +
    // FindNetData + CB + DeleteNetData + reissue pump — the O inline
    // tail @0x19822a factored out, same observable order).
    // Every key read is skip-on-missing (the Get*Json-fail legs);
    // the bridge omits most keys, so most legs are honest no-ops.
    const leg = `t${task}`;
    switch (task) {
      case 1: {
        const uuid = netJsonStr(json, 'uuid');
        if (uuid === null) rec.skipped.push('t1:uuid(absent)');
        else { sd.uuid = uuid; rec.applied.push('t1:uuid'); } // SetCharData @0x19855c
        // strb [SD+0x2e4] @0x198568: the guest key is unmapped (the bridge
        // sends top-level `warning`, always 0; `warning_yn` is the
        // alternate candidate) — read `warning` first, `warning_yn` as
        // fallback. Both give 0 on shipped bytes (same observable).
        const warn = netJsonInt(json, 'warning') ?? netJsonInt(json, 'warning_yn');
        if (warn === null) rec.skipped.push('t1:warning(absent)');
        else { sd.warning = warn; rec.applied.push(`t1:warning=${warn}`); }
        break;
      }
      case 2: {
        // checkMarket @0x198590: five top-level int reads. terms_version
        // -> SetAgreeTermsVer(1, v) @0x1985ac (the SERVER slot SD+0x38;
        // slot 0 = SD+0x34 is the save-restored local agree ver —
        // SetAgreeTermsVer(slot,ver) @0x14f094 writes [SD+slot*4+0x34]).
        // ap_flag -> strb [SD,#4] = (==1) @0x1985c2-d2; coupon_flag ->
        // strb [SD,#5] = (==1) @0x1985ea-f6; ap_join_lock_day -> str
        // [SD,#0x320] @0x19860c; ap_lock_day -> str [SD,#0x324] @0x198630
        // (missing -> whole-leg tail @0x19822a). No terms_url key exists
        // in the leg (the old read is removed). THE TERMS RULE (bridge):
        // NetCB_UserTermVersion @0x17e415 compares local [SD+0x34] <
        // server [SD+0x38] (signed blt @0x17e440); the bridge always
        // sends terms_version:0, so a transferred local ver (>=0) can
        // never be outdated — the notice path (StartNoticeNetwork
        // @0x17e454 -> connect gate @0x229988 rejects non-127.0.0.1 ->
        // OnNoticeFail @0x194831 -> popup(task,-1)) is UNREACHABLE on
        // the bridge, and the port never auto-resends (guest retries cap
        // at 2 @0x17e306-18, then complete-without-save). The agree byte
        // stays local (A-file slot 1); the version CB's complete leg
        // passes r1=0 (no save @0x17e43e).
        const ver = netJsonInt(json, 'terms_version'); // @0x7b2738
        if (ver === null) rec.skipped.push('t2:terms_version(absent)');
        else { sd.termsVer = ver; rec.applied.push(`t2:terms=${ver}`); }
        const apf = netJsonInt(json, 'account_portability_active_flag'); // @0x7b2748
        if (apf === null) rec.skipped.push('t2:account_portability_active_flag(absent)');
        else { sd.apActive = apf === 1 ? 1 : 0; rec.applied.push(`t2:apActive=${sd.apActive}`); }
        const cvf = netJsonInt(json, 'coupon_view_active_flag'); // @0x7b2768
        if (cvf === null) rec.skipped.push('t2:coupon_view_active_flag(absent)');
        else { sd.couponView = cvf === 1 ? 1 : 0; rec.applied.push(`t2:couponView=${sd.couponView}`); }
        const jld = netJsonInt(json, 'ap_join_lock_day'); // @0x7b2780
        if (jld === null) rec.skipped.push('t2:ap_join_lock_day(absent)');
        else { sd.apJoinLockDay = jld; rec.applied.push(`t2:apJoinLockDay=${jld}`); }
        const ald = netJsonInt(json, 'ap_lock_day'); // @0x7b2794
        if (ald === null) rec.skipped.push('t2:ap_lock_day(absent -> tail)');
        else { sd.apLockDay = ald; rec.applied.push(`t2:apLockDay=${ald}`); }
        break;
      }
      case 3: {
        const sw = netJsonInt(json, 'updated_push_switch');
        if (sw === null) rec.skipped.push('t3:updated_push_switch(absent)');
        else { sd.pushSwitch = sw; rec.applied.push(`t3:push=${sw}`); } // recorded; no in-leg apply
        break;
      }
      case 4: {
        // result_switch -> strb [ServerData+0x2e5] @0x198694 (the ONLY
        // writer; AV23 §2). The bridge SENDS result_switch:1 (baked
        // literal, file offset 0x11e001 — own .so scan; the round brief's
        // "result_switch is absent" is REFUTED): the flag SETS and the
        // ScreenRate prompt triggers BY DESIGN (readers, re-derived:
        // TitleMenu::OnSpriteEnd_StateCheck @0x17e0e9 — chosen [GS+0x329dd]
        // cmp/bne @0x17e11c-1e, serverFlag [S+0x2e5] ldrb.w @0x17e128 +
        // cmp/beq @0x17e12c-2e — and OptionMenu::__Appear ldrb.w [r1,#0x2e5]
        // @0x17bc54. No HideScreenRate symbol exists: 0/14819 (P6-CF).
        const sw = netJsonInt(json, 'result_switch');
        if (sw === null) rec.skipped.push('t4:result_switch(absent)');
        else { sd.screenRate = sw === 1 ? 1 : 0; rec.applied.push(`t4:screenRate=${sd.screenRate}`); }
        break;
      }
      case 5: {
        // lobby/status @0x19869a: button{theatre_onoff @0x7b27cc ->
        // [SD+0x328] @0x1986c8, recommend_onoff @0x7b27dc -> [SD+0x32c]
        // @0x1986e4} (button ABSENT still runs the badge leg @0x1986e8)
        // then badge{post_count @0x7b27f4 -> +0x330 @0x198716,
        // new_episode_onoff @0x7b2800 -> +0x334 @0x198732,
        // shop_event_onoff @0x7b2814 -> +0x338 @0x19874e,
        // eventnoti_badge @0x7b2828 -> +0x33c @0x19876e} (badge ABSENT
        // tails @0x1986f8; the 4th key missing tails @0x198762 — both
        // kill the rest). Per-key cbz skips only that store. The CB
        // NetCB_InitMainMenu @0x191a11 chains T5 -> T19 (movs r0,#0x13
        // @0x191aa0) -> T6 (movs r0,#6 @0x191b24) -> MainMenu::__Init
        // @0x1912ac @0x191b34 (the chain terminus builds the hub).
        // server_rank/server_reward_switch/server_current_value and the
        // *_enable flags in the lobby body are NEVER read by this leg
        // (inert filler — recorded raw below for the UI lane).
        const btn = netJsonObj(json, 'button') ?? {};
        const badge = netJsonObj(json, 'badge');
        const w328 = netJsonInt(btn, 'theatre_onoff');
        if (w328 === null) rec.skipped.push('t5:button.theatre_onoff(absent)');
        else { sd.badges.theatre = w328; rec.applied.push(`t5:theatre=${w328}`); }
        const w32c = netJsonInt(btn, 'recommend_onoff');
        if (w32c === null) rec.skipped.push('t5:button.recommend_onoff(absent)');
        else { sd.badges.invite = w32c; rec.applied.push(`t5:invite=${w32c}`); }
        if (!netJsonObj(json, 'button')) rec.skipped.push('t5:button(absent->badge-leg)');
        if (badge === null) {
          rec.skipped.push('t5:badge(absent -> tail)');
        } else {
          const w330 = netJsonInt(badge, 'post_count');
          if (w330 === null) rec.skipped.push('t5:badge.post_count(absent)');
          else { sd.badges.post = w330; rec.applied.push(`t5:post=${w330}`); }
          const w334 = netJsonInt(badge, 'new_episode_onoff');
          if (w334 === null) rec.skipped.push('t5:badge.new_episode_onoff(absent)');
          else { sd.badges.episode = w334; rec.applied.push(`t5:episode=${w334}`); }
          const w338 = netJsonInt(badge, 'shop_event_onoff');
          if (w338 === null) rec.skipped.push('t5:badge.shop_event_onoff(absent)');
          else { sd.badges.shopEvent = w338; rec.applied.push(`t5:shopEvent=${w338}`); }
          const w33c = netJsonInt(badge, 'eventnoti_badge');
          if (w33c === null) rec.skipped.push('t5:badge.eventnoti_badge(absent -> tail)');
          else { sd.badges.eventNoti = w33c; rec.applied.push(`t5:eventNoti=${w33c}`); }
        }
        sd.lobbyStatus = { ...(sd.lobbyStatus ?? {}), ...json, result_code: undefined, message_desc: undefined };
        rec.applied.push('t5:lobbyStatus(stashed)');
        break;
      }
      case 6: {
        // event/status @0x198774: banner_count @0x7b2838 (missing ->
        // tail @0x19822a; <=0 -> InitEventBanner @0x14f160 @0x19a95a =
        // clear) else banner_list @0x7b2848 (missing/empty -> tail);
        // count := list.length whenever they differ (it/ne @0x1987b8-7bc
        // — the count VALUE only matters for its sign);
        // SetEventBannerCnt(len) @0x14f1f0 @0x1987c6 writes [SD+0x378]
        // = n + [SD+0x37c] = n x 12 B slots (url string + remain i64);
        // per item banner_url @0x7b2854 + remain_sec @0x7b2860 ->
        // SetEventBanner(i, url, remain) @0x14f258 @0x19884e. The bridge
        // sends status:0 only (no banner keys) -> the array stays empty
        // on the bridge; the 6 static PNGs ride the legacy banner GETs
        // (offline bannerAssetFor), never this leg. No event_flag read
        // exists in the leg (the old read is removed).
        const n = netJsonInt(json, 'banner_count');
        if (n === null) { rec.skipped.push('t6:banner_count(absent -> tail)'); break; }
        if (!(n > 0)) {
          sd.banners = [];
          rec.applied.push('t6:banners(cleared:count<=0)');
          break;
        }
        const list = netJsonArr(json, 'banner_list');
        if (!list || !list.length) { rec.skipped.push('t6:banner_list(absent/empty -> tail)'); break; }
        sd.banners = list.map((it) => ({
          url: (it && typeof it === 'object') ? netJsonStr(it, 'banner_url') : null,
          remain: (it && typeof it === 'object') ? netJsonInt(it, 'remain_sec') : null,
        }));
        rec.applied.push(`t6:banners=${sd.banners.length}`);
        break;
      }
      case 7: {
        // auth/login @0x197f70 (T07 — jump-table entry 7): the leg OPENS
        // with SetAccessRefreshTokenAndSave @0x195340 (bl @0x197f74):
        // token @0x7b2554 { access_token @0x7b255c / refresh_token
        // @0x7b256c (GetString each, cbz-guarded @0x19536c/90) /
        // client_reset_sec @0x7b257c (GetInt @0x1953ac) } — NESTED ONLY
        // (no token object -> the whole save skips; a top-level token
        // read would be fiction). Then info @0x7b286c {
        // platform_user_id @0x7b2874 -> [SD+0x14] string @0x197fc4,
        // point_amount @0x7b268c -> [SD+0x3c] secure @0x198004,
        // episode_dc_coupon_count @0x7b2888 -> [SD+0x54] secure
        // @0x19802c, account_portability_registered @0x7b28a0 -> strb
        // [SD+0x30] = (==1) @0x198042-56 } then cpa @0x7b28c0 { cpa_1
        // @0x7b28c4 / cpa_2 @0x7b28cc / cpa_3 @0x7b28d4 ->
        // SetCPAType(0/1/2) @0x14f0cc @0x198098/@0x1980c2/@0x19a900;
        // cpa ABSENT tails @0x198648 } then forcibly_sync_flag @0x7b28dc
        // -> strb [SD+0x312] @0x1980f6-10a, external_link_enable @0x7b28f0
        // + external_link_url @0x7b2908 (URL-decoded @0x1cf5f4) ->
        // [SD+0x314] string @0x198162, brandshop_enable @0x7b291c +
        // brandshop_url @0x7b2930 (decoded) -> [SD+0x318] @0x1981b8.
        // The bridge sends info{} only (no cpa) -> the leg tails after
        // info{}; the enables/URLs NEVER parse on the bridge, so
        // SD+0x314/0x318 stay "" and MainMenu+0x2e4 (collabo, copied
        // @0x1917fc-18) stays empty -> the collabo button hides
        // (@0x19182c-3a) and its tap no-ops (@0x19046a-78). The enables
        // in the LOBBY body are inert (T5 never reads them).
        const tok = netJsonObj(json, 'token');
        if (tok === null) {
          rec.skipped.push('t7:token(absent -> save-skipped)');
        } else {
          const at = netJsonStr(tok, 'access_token');
          if (at === null) rec.skipped.push('t7:access_token(absent)');
          else { sd.tokens.access = at; rec.applied.push('t7:access_token'); }
          const rt = netJsonStr(tok, 'refresh_token');
          if (rt === null) rec.skipped.push('t7:refresh_token(absent)');
          else { sd.tokens.refresh = rt; rec.applied.push('t7:refresh_token'); }
          const rs = netJsonInt(tok, 'client_reset_sec');
          if (rs === null) rec.skipped.push('t7:client_reset_sec(absent)');
          else { sd.tokens.resetSec = rs; rec.applied.push(`t7:client_reset_sec=${rs}`); }
        }
        const info = netJsonObj(json, 'info');
        if (info === null) {
          rec.skipped.push('t7:info(absent -> tail)');
        } else {
          const pui = netJsonStr(info, 'platform_user_id');
          if (pui === null) rec.skipped.push('t7:platform_user_id(absent)');
          else { sd.infoUser = pui; rec.applied.push('t7:platform_user_id'); }
          const pa = netJsonInt(info, 'point_amount');
          if (pa === null) rec.skipped.push('t7:point_amount(absent)');
          else { sd.point = pa; rec.applied.push(`t7:point=${pa}`); }
          const dc = netJsonInt(info, 'episode_dc_coupon_count');
          if (dc === null) rec.skipped.push('t7:episode_dc_coupon_count(absent)');
          else { sd.couponCount = dc; rec.applied.push(`t7:coupons=${dc}`); }
          const apr = netJsonInt(info, 'account_portability_registered');
          if (apr === null) rec.skipped.push('t7:account_portability_registered(absent)');
          else { sd.apRegistered = apr === 1 ? 1 : 0; rec.applied.push(`t7:apRegistered=${sd.apRegistered}`); }
        }
        const cpa = netJsonObj(json, 'cpa');
        if (cpa === null) {
          rec.skipped.push('t7:cpa(absent -> tail)');
          break;
        }
        const cpa1 = netJsonInt(cpa, 'cpa_1');
        const cpa2 = netJsonInt(cpa, 'cpa_2');
        const cpa3 = netJsonInt(cpa, 'cpa_3');
        sd.cpa = { cpa1, cpa2, cpa3 };
        rec.applied.push('t7:cpa(SetCPAType 0/1/2)');
        const flag = netJsonInt(json, 'forcibly_sync_flag');
        if (flag === null) rec.skipped.push('t7:forcibly_sync_flag(absent)');
        else { sd.syncFlag = flag === 1 ? 1 : 0; rec.applied.push(`t7:syncFlag=${sd.syncFlag}`); }
        // The URL stores are UNCONDITIONAL (@0x198162/@0x1981b8 run on
        // every path — absent/disabled enable or missing URL just stores
        // the empty sb, i.e. clears any previous value).
        const ele = netJsonInt(json, 'external_link_enable');
        const elu = netJsonStr(json, 'external_link_url');
        sd.extUrl = (ele !== null && ele !== 0 && elu !== null) ? elu : '';
        rec.applied.push(`t7:extUrl=${sd.extUrl === '' ? '(empty)' : '(set)'}`);
        const bre = netJsonInt(json, 'brandshop_enable');
        const bru = netJsonStr(json, 'brandshop_url');
        sd.brandUrl = (bre !== null && bre !== 0 && bru !== null) ? bru : '';
        rec.applied.push(`t7:brandUrl=${sd.brandUrl === '' ? '(empty)' : '(set)'}`);
        // THEATER-only third link pair (parity6b: policy_addition_enable
        // GetInt32Json @0x1ebe22 + policy_addition_url GetStringJson
        // @0x1ebe3a in T IsResponseIsJson; the O leg ends at brandshop).
        // Same gate shape as brandshop (cbz @0x1ebe28 / cmp r2,#0
        // @0x1ebe2a): enable missing or 0 keeps the empty store; the
        // bridge login body sends enable 0 + url "" (L_LOGIN_TAIL).
        const pae = netJsonInt(json, 'policy_addition_enable');
        const pau = netJsonStr(json, 'policy_addition_url');
        sd.policyUrl = (pae !== null && pae !== 0 && pau !== null) ? pau : '';
        rec.applied.push(`t7:policyUrl=${sd.policyUrl === '' ? '(empty)' : '(set)'}`);
        break;
      }
      case 8: {
        // auth/refreshToken @0x19912e (T08 — jump-table entry 8):
        // SetAccessRefreshTokenAndSave @0x195340 (bl @0x199132, the
        // same nested token{} shape as T07) -> strb [mgr+0x30]=0
        // @0x19913a (the reissue flag CLEARS unconditionally) ->
        // DeleteNetData(8) @0x195004 @0x199140 ->
        // SendNetworkInReIssueTokenQueue @0x1978b4 @0x199146 (the
        // explicit pre-pump; behaviorally subsumed by the tail's pump
        // @0x19825e — the queue drains exactly once either way, so the
        // port pumps only in the tail). No CB: NetData(8) is deleted
        // before the tail, whose cbz pair skips the invoke.
        const tok8 = netJsonObj(json, 'token');
        if (tok8 === null) {
          rec.skipped.push('t8:token(absent -> save-skipped)');
        } else {
          const at8 = netJsonStr(tok8, 'access_token');
          if (at8 === null) rec.skipped.push('t8:access_token(absent)');
          else { sd.tokens.access = at8; rec.applied.push('t8:access_token'); }
          const rt8 = netJsonStr(tok8, 'refresh_token');
          if (rt8 === null) rec.skipped.push('t8:refresh_token(absent)');
          else { sd.tokens.refresh = rt8; rec.applied.push('t8:refresh_token'); }
          const rs8 = netJsonInt(tok8, 'client_reset_sec');
          if (rs8 === null) rec.skipped.push('t8:client_reset_sec(absent)');
          else { sd.tokens.resetSec = rs8; rec.applied.push(`t8:client_reset_sec=${rs8}`); }
        }
        sd.reissueBlocked = false;
        rec.applied.push('t8:unblock');
        t8Pending = false;
        break;
      }
      case 9: rec.skipped.push('t9:AddChallengeCnt(10,1)-args-unresolved'); break; // R@0x1988bc args unresolved: REFUSED, no write
      case 10: rec.applied.push('t10:stub'); break; // size-2 stub (AV23 C11) + SaveNetData @0x19837a
      case 11: {
        // auth/statusAccountPortability (parity6b re-read, O leg
        // @0x1989c4 = T leg @0x1ebf98, call-for-call equal): the keys are
        // account_portability_id (GetStringJson @0x1989e0, stored RAW via
        // the string assign @0x1989f6) and account_portability_email
        // (GetStringJson @0x198a20, then base64_decode @0x198a2e — the
        // free fn _Z13base64_decodeRKSs @0x1cf5f5, T @0x26b70d — before
        // its store @0x198a3a). Each read is independently cbz-skipped
        // (@0x1989e4 / @0x198a24). The bridge route is vacuous (falls to
        // the hybrid), so both stay absent offline.
        const id = netJsonStr(json, 'account_portability_id');
        const emailRaw = netJsonStr(json, 'account_portability_email');
        if (id === null) rec.skipped.push('t11:account_portability_id(absent)');
        if (emailRaw === null) rec.skipped.push('t11:account_portability_email(absent)');
        if (id !== null || emailRaw !== null) {
          const dec = emailRaw === null ? null : b64ToBytesSafe(emailRaw);
          const email = emailRaw === null ? null
            : (dec ? new TextDecoder().decode(dec) : emailRaw);
          sd.portability = { id, email };
          rec.applied.push('t11:portability');
        }
        break;
      }
      case 12: rec.applied.push('t12:direct-tail'); break;
      case 13: {
        const info = netJsonObj(json, 'info');
        if (!info) rec.skipped.push('t13:info(absent)');
        else { sd.userStatus = info; rec.applied.push('t13:info'); } // recorded; no named apply
        break;
      }
      case 14: {
        sd.tutorialDone.push(netInt(args.i, -1));
        rec.applied.push(`t14:tutorial(${netInt(args.i, -1)})`); // SetSwitchTutorial @0x1996ba: pool shape refused, recorded
        didPersist('t14', rec, 7); // Save(7,-1,-1) @0x1ec5dc-0x1ec5e4 (THEATER, after SetSwitchTutorial @0x1ec5d2): A{tutorial}
        break;
      }
      case 15: case 16: {
        // costume/wear|update @0x199770 (shared; sb = task-15 @0x19977c):
        // request-echo, NO response reads. char = NetData+4 (args.s);
        // slot-0 write skipped iff i64(NetData+0xc) == -99 (adds/beq
        // @0x19977a-86 + high-word check @0x19a840); slot-1 skipped iff
        // i64(NetData+0x14) == -99 (@0x1997c0-c6 + @0x19a834); else
        // SetCosData(char, 0, h, task-15) @0x1997bc /
        // SetCosData(char, 1, b, task-15) @0x1997f8 + Save(8,-1,-1)
        // @0x19980c. SetCosData(char,slot,value,flag) @0x1520ac:
        // char/slot==-1 or null pool -> no-op; flag==0 (T15): value<0
        // -> no-op, requires GetCosBuyState(char,slot,value)>1
        // (@0x152100-0e), writes GS+0x33c[char*2+slot]; flag==1 (T16):
        // value<-1 -> no-op, writes GS+0x340[char*2+slot]; flag>=2 ->
        // no-op. The EQUIP popup (PopupCB_CostumeChangeEquip @0x1838ec)
        // sends task 0xf (movs r0,#0xf @0x1839a4, bl @0x1839ae) — the
        // 0xf/0x17 question settles 0xf; 0x17 is the BUY popup (T23).
        // gs.setCosData is AO's (save.js): applied when present, else
        // the calls ride the mirror pending (never lost, never thrown).
        const ch = netInt(args.s, -1);
        const h = netInt(args.h, -1);
        const b = netInt(args.b, -1);
        sd.costumeWear = { task, s: ch, h, b };
        rec.applied.push(`${leg}:wear(s=${ch},h=${h},b=${b})`);
        const flag = task - 15;
        const calls = [];
        if (h !== -99) calls.push({ char: ch, slot: 0, value: h, flag }); // @0x19978a
        else rec.skipped.push(`${leg}:slot0(h=-99)`);
        if (b !== -99) calls.push({ char: ch, slot: 1, value: b, flag }); // @0x1997c8
        else rec.skipped.push(`${leg}:slot1(b=-99)`);
        if (gs && typeof gs.setCosData === 'function') {
          for (const c of calls) {
            const ok = gs.setCosData(c.char, c.slot, c.value, c.flag);
            rec.applied.push(`${leg}:setCosData(${c.char},${c.slot},${c.value},${c.flag}):${ok ? 'ok' : 'noop'}`);
          }
        } else {
          sd.costumeWearApplies.push(...calls);
          for (const c of calls) rec.skipped.push(`${leg}:setCosData(${c.char},${c.slot},${c.value},${c.flag},pending-AO)`);
        }
        didPersist(leg, rec, 8); // Save(8,-1,-1) @0x19980c: A{costume}
        break;
      }
      case 17: {
        // Request-driven (AV23 R4 — reads NO response fields): the T17 leg
        // applies SetCosBuyState from the REQUEST echo, gated on h>=1
        // (gate-1 blt @0x199834 / gate-2 cmp @0x19989a + sbcs @0x19989c +
        // blt @0x1998a0 -> shared exit @0x1997fc; AV27 C2: @0x1998a8 is
        // mid-instruction, inside the add.w @0x1998a6). The device runs
        // BOTH calls per response (call-1 @0x199880, r2=0; call-2
        // @0x1998e6, r2=1), and the two calls differ in r1 too (AV27
        // C4): call-1 char = low word of NetData+4 (@0x199852-5a),
        // call-2 char = low word of NetData+0x14 (@0x1998b8-8dc, fp);
        // h/b shared from NetData+0x1c (@0x199860/@0x1998c6). Port:
        // call-1 = SetCosBuyState(char, slot, h, 2) with slot =
        // op==249 ? 1 : 0 — the op-based slot split + value 2 stay a
        // synthetic-only fail-closed choice (OOB char -> oob, no write;
        // the cross-char call-2 form is REFUSED BY NAME, see the record).
        // Value 2 = owned (coheres with T250's send gate buy<=1).
        const h = netInt(args.h, -1);
        if (h < 1) { rec.skipped.push('t17:gate(h<1)'); }
        else if (!gs || typeof gs.setCosBuyState !== 'function') {
          rec.skipped.push('t17:setCosBuyState(hostless)');
        } else {
          const slot = netInt(args.op, 250) === 249 ? 1 : 0;
          const ok = gs.setCosBuyState(netInt(args.char, -1), slot, h, 2);
          rec.applied.push(`t17:buy(${netInt(args.char, -1)},${slot},${h})=2:${ok ? 'ok' : 'oob'}`);
        }
        rec.skipped.push('t17:call-2-cross-char-refused(@0x199884-needs-i64-packing)');
        didPersist('t17', rec, 8); // Save(8) via the shared exit @0x1997fc: A{costume}
        break;
      }
      case 18: {
        // costume/costumeInfo @0x199a28: costume_status @0x7b2980 ->
        // costume_items @0x7b2990 (null -> tail @0x199a48); count =
        // array length (<=0 -> tail @0x199a6c); char = int(NetData+4)
        // (args.c via int64::operator @0x1948b8 @0x199a7a);
        // MakeCostumeInfo(char, count) @0x14fabc @0x199a8a (frees +
        // allocs count x 20 B records); per item item_local_idx
        // @0x7b29a0 + item_price @0x7b29b0 + item_discount_percent
        // @0x7b29bc -> SetCostumeInfo(char, idx, packed, price,
        // discount) @0x14fb00 @0x199ae8. Record (20 B @0x14fb0c-26):
        // +0=(packed>>20)&0xff, +4=(packed>>12)&0xff, +8=packed&0xfff,
        // +0xc=price, +0x10=discount; guards: null pool / idx<0 /
        // idx>=count -> return. The bridge sends costume_items:[] ->
        // the leg tails (no store exists yet); AM reads the mirror.
        const st = netJsonObj(json, 'costume_status');
        if (st === null) { rec.skipped.push('t18:costume_status(absent -> tail)'); break; }
        const items = netJsonArr(st, 'costume_items');
        if (!items || !items.length) { rec.skipped.push('t18:costume_items(empty -> tail)'); break; }
        const ch18 = netInt(args.c, -1);
        sd.costumeInfo = {
          char: ch18,
          items: items.map((it, idx) => ({
            idx,
            localIdx: (it && typeof it === 'object') ? netJsonInt(it, 'item_local_idx') : null,
            price: (it && typeof it === 'object') ? netJsonInt(it, 'item_price') : null,
            discount: (it && typeof it === 'object') ? netJsonInt(it, 'item_discount_percent') : null,
          })),
        };
        rec.applied.push(`t18:costumeInfo(char=${ch18},n=${items.length})`);
        // THEATER-only owned-costume sync (parity6b, T leg @0x1ec248;
        // no O counterpart — the O leg tails after SetCostumeInfo):
        // after the items loop, a TOP-LEVEL array read
        // GetArrayJson(req, 'update_costume') @0x1ec32a (absent ->
        // tail @0x1ec332; len<=0 -> tail @0x1ec348); per item
        // costume_item_idx @0x1ec374 (packed) + costume_switch
        // @0x1ec37e -> SetCosBuyState(char=ubfx(packed,20,8) @0x1ec38c,
        // slot=sbfx(packed,12,8) @0x1ec392, h=packed&0xfff
        // @0x1ec390-9a, value=(s8)switch @0x1ec386) bl @0x1ec39e, then
        // Save(8,-1,-1) @0x1ec3ba unconditionally. The gate chain
        // reaches here only with costume_items len>0 (@0x1ec294 ble),
        // which the early breaks above already enforce. The bridge
        // body nests update_costume:0 under costume_status (never a
        // top-level array) and sends costume_items:[] — dead offline.
        const upd = netJsonArr(json, 'update_costume');
        if (!upd || !upd.length) {
          rec.skipped.push('t18:update_costume(absent/empty -> tail)');
        } else if (!gs || typeof gs.setCosBuyState !== 'function') {
          rec.skipped.push('t18:setCosBuyState(hostless)');
        } else {
          let okN = 0; let oobN = 0;
          for (const it of upd) {
            if (!it || typeof it !== 'object') continue;
            const packed = netJsonInt(it, 'costume_item_idx');
            const swRaw = netJsonInt(it, 'costume_switch');
            if (packed === null || swRaw === null) continue;
            const p = packed >>> 0;
            const cCh = (p >>> 20) & 0xff;
            const cSlot = (((p >>> 12) & 0xff) << 24) >> 24; // sbfx #12,#8
            const cH = p & 0xfff;
            const cVal = ((swRaw & 0xff) << 24) >> 24; // ldrsb
            if (gs.setCosBuyState(cCh, cSlot, cH, cVal)) okN += 1; else oobN += 1;
          }
          rec.applied.push(`t18:updateCostume(ok=${okN},oob=${oobN})`);
          didPersist('t18', rec, 8); // Save(8,-1,-1) @0x1ec3ba: A{costume}
        }
        break;
      }
      case 19: {
        // Bulk sync: episode_items[] -> the purchase-info mirror
        // (SetPurchaseItemInfo @0x199e8c per item; the ItemPriceInfo store
        // shape is the UI lane's — the port mirrors the parsed items).
        // [parity6b] THEATER leg (@0x1ec3c4) ALSO writes EpiState per
        // episode_items row: after SetPurchaseItemInfo @0x1ec516 it reads
        // episode_switch (json_try_get_int @0x1ec522, beq-skip @0x1ec528)
        // and calls SetEpiState(arrayIndex, (s8)value, 1) @0x1ec538
        // (index = the loop counter [sp,#0x24], @0x1ec45e/@0x1ec482).
        // The O leg has no such call in its loop (its SetEpiState block
        // @0x199e76 is the AV23 C7 dead far block). extra_episode_items
        // (far loop @0x1eddf4) has NO SetEpiState on either build.
        // q_ra / server_rank family: SKIP-ON-MISSING (H-AV24-3; the
        // bridge never sends them).
        // The bridge NESTS the items under `episode_status` — read
        // top-level first, nested as fallback (the guest's nesting is
        // unmapped; the bridge shape is evidence it reads nested).
        const items = netJsonArr(json, 'episode_items')
          ?? netJsonArr(netJsonObj(json, 'episode_status') ?? {}, 'episode_items');
        if (!items) rec.skipped.push('t19:episode_items(absent)');
        else {
          let epiWrites = 0;
          for (const [arrIdx, it] of items.entries()) {
            if (!it || typeof it !== 'object') continue;
            const lid = netJsonInt(it, 'item_local_idx');
            if (lid === null) continue;
            sd.purchaseItems[lid] = {
              price: netJsonInt(it, 'item_price'),
              discount: netJsonInt(it, 'item_discount_percent'),
              coupon: netJsonInt(it, 'applied_discount_coupon'),
              cvFlag: netJsonInt(it, 'cv_purchased_flag'),
              type: netJsonInt(it, 'episode_type'),
              eswitch: netJsonInt(it, 'episode_switch'),
            };
            // T @0x1ec538: SetEpiState(arrayIndex, (s8)episode_switch, 1)
            // on every row whose switch key parses (bridge sends 2/3).
            const esw = sd.purchaseItems[lid].eswitch;
            if (esw !== null && gs && typeof gs.setEpiState === 'function') {
              const r19 = gs.setEpiState(arrIdx, ((esw & 0xff) << 24) >> 24, 1);
              if (r19 && r19.written) epiWrites += 1;
            }
          }
          rec.applied.push(`t19:items=${Object.keys(sd.purchaseItems).length}`);
          rec.applied.push(`t19:epiState(writes=${epiWrites})`);
        }
        const fv = netJsonInt(json, 'full_voice_pack_purchasable');
        if (fv === null) rec.skipped.push('t19:full_voice_pack_purchasable(absent)');
        else { sd.fullVoice.purchasable = fv; rec.applied.push(`t19:fullVoice=${fv}`); }
        for (const k of ['q_ra', 'server_rank', 'server_reward_switch', 'server_current_value']) {
          if (json?.[k] === undefined) rec.skipped.push(`t19:${k}(absent)`);
        }
        break;
      }
      case 20: {
        const dc = netJsonInt(json, 'dc_count');
        const ep = netJsonInt(json, 'updated_episode');
        if (dc === null) rec.skipped.push('t20:dc_count(absent)');
        else { sd.couponCount = dc; rec.applied.push(`t20:coupons=${dc}`); }
        if (ep === null) rec.skipped.push('t20:updated_episode(absent)');
        else rec.applied.push(`t20:updated_episode=${ep}(recorded)`);
        break;
      }
      case 21: {
        // shop/status @0x198bf2 (T21 — jump-table entry 21):
        // point_status @0x7b2a94 -> point_items @0x7b2aa4 (either
        // missing -> @0x198d8e; count<=0 skips the loop @0x198c2e);
        // MakePointItemInfo(count) @0x14fc54 @0x198c40; per item
        // item_idx_market @0x7b2ab0 + point_amount @0x7b268c +
        // bonus_amount @0x7b2ac0 + badge_switch @0x7b2ad0 +
        // item_price_krw @0x7b2ae0 + item_price_text @0x7b2af0 +
        // product_id @0x7b2b00 -> SetPointItemInfo @0x14fd5c
        // @0x198d4a. Then season_pass_status @0x7b2b0c {
        // season_pass_status_code @0x7b2b20, season_pass_item_info
        // @0x7b2b38 { item_idx @0x7b2b50, item_price @0x7b29b0,
        // item_discount_percent @0x7b29bc } -> the far leg @0x19a884
        // iff item_info is PRESENT (ItemPriceInfo::SetPurchaseItemInfo @0x14fb98
        // @0x19a8d8 + [GetSeasonPassInfo(0)+0x1c] = status_code
        // @0x19a8ec) }. [parity6b] On the DEVICE (T) leg the O
        // full_voice_pack_status block (@0x198dd0 -> SetFullVoiceInfo
        // @0x198e3a) does not exist; an episode_pack_status block of
        // the season shape stands in its place (modeled below), and
        // AlignPointInfo @0x1ec922 sorts the point list first. The
        // bridge sends 5 point_items but NO season/episode-pack
        // object -> both skip and the leg tails after the sort.
        // result_point is NOT read by this leg (recorded raw only).
        // CI reads sd.pointItems.
        const ps = netJsonObj(json, 'point_status');
        if (ps === null) {
          rec.skipped.push('t21:point_status(absent -> tail)');
        } else {
          const items = netJsonArr(ps, 'point_items');
          if (!items || !items.length) rec.skipped.push('t21:point_items(empty -> skip-loop)');
          else {
            sd.pointItems = items.map((it, idx) => ({
              idx,
              market: (it && typeof it === 'object') ? netJsonInt(it, 'item_idx_market') : null,
              amount: (it && typeof it === 'object') ? netJsonInt(it, 'point_amount') : null,
              bonus: (it && typeof it === 'object') ? netJsonInt(it, 'bonus_amount') : null,
              badge: (it && typeof it === 'object') ? netJsonInt(it, 'badge_switch') : null,
              krw: (it && typeof it === 'object') ? netJsonInt(it, 'item_price_krw') : null,
              priceText: (it && typeof it === 'object') ? netJsonStr(it, 'item_price_text') : null,
              productId: (it && typeof it === 'object') ? netJsonStr(it, 'product_id') : null,
            }));
            rec.applied.push(`t21:pointItems=${sd.pointItems.length}`);
            // THEATER AlignPointInfo @0x1ec922 (bl after the items loop;
            // no O call): std::sort of the PointInfo* vector by
            // [rec+4] ascending (__insertion_sort @0x1a0830:
            // ldr [r2,#4]/[r4,#4] cmp bge) — rec+4 = the r3 arg of
            // SetPointItemInfo (stm {r2,r3} @0x1a04b4) = point_amount
            // (slot [sp,#0x2d0] @0x1ec828 -> r3 @0x1ec8d6). Stable here;
            // the bridge amounts already ascend (3000..80000).
            sd.pointItems.sort((a, b) => (a.amount ?? 0) - (b.amount ?? 0));
            rec.applied.push('t21:alignPointInfo(amount-asc)');
          }
        }
        const sps = netJsonObj(json, 'season_pass_status');
        if (sps === null) {
          rec.skipped.push('t21:season_pass_status(absent)');
        } else {
          const code = netJsonInt(sps, 'season_pass_status_code');
          const sii = netJsonObj(sps, 'season_pass_item_info');
          if (sii === null) {
            rec.skipped.push('t21:season_pass_item_info(absent)');
          } else {
            const sIdx = netJsonInt(sii, 'item_idx');
            const sPrice = netJsonInt(sii, 'item_price');
            const sDisc = netJsonInt(sii, 'item_discount_percent');
            sd.seasonPass = code ?? 0;
            sd.seasonPassItem = { idx: sIdx, price: sPrice, discount: sDisc };
            rec.applied.push(`t21:season(code=${sd.seasonPass},idx=${sIdx},price=${sPrice},disc=${sDisc})`);
          }
        }
        // [parity6b] THEATER replaces the O full_voice_pack_status leg
        // (@0x198dd0, modeled here until this re-derivation) with an
        // EPISODE-pack leg of the season shape: GetObjectJson
        // 'episode_pack_status' @0x1ec968 (missing -> tail @0x1ec970),
        // episode_pack_status_code @0x1ec986 -> [sp,#0x294],
        // episode_pack_item_info @0x1ec994 (missing -> tail @0x1ec99c),
        // MakePurchaseItemInfo(2,1) @0x1ec9ae + SetPurchaseItemInfo
        // (2, item_idx, item_price, item_discount_percent, 0,0,0)
        // @0x1ec9f4, then GetEpisodePackInfo() @0x1ec9fa and
        // strb code,[pack+1] @0x1eca08. T has NO SetFullVoiceInfo
        // callsite in this leg; the bridge sends neither object, so
        // the device tails after AlignPointInfo offline.
        const eps = netJsonObj(json, 'episode_pack_status');
        if (eps === null) {
          rec.skipped.push('t21:episode_pack_status(absent -> tail)');
        } else {
          const ecode = netJsonInt(eps, 'episode_pack_status_code');
          const eii = netJsonObj(eps, 'episode_pack_item_info');
          if (eii === null) {
            rec.skipped.push('t21:episode_pack_item_info(absent -> tail)');
          } else {
            const eIdx = netJsonInt(eii, 'item_idx');
            const ePrice = netJsonInt(eii, 'item_price');
            const eDisc = netJsonInt(eii, 'item_discount_percent');
            sd.episodePack = (ecode ?? 0) & 0xff; // strb @0x1eca08
            sd.episodePackItem = { idx: eIdx, price: ePrice, discount: eDisc };
            rec.applied.push(`t21:episodePack(code=${sd.episodePack},idx=${eIdx},price=${ePrice},disc=${eDisc})`);
          }
        }
        const rp = netJsonInt(json, 'result_point');
        if (rp === null) rec.skipped.push('t21:result_point(absent)');
        else rec.applied.push(`t21:result_point=${rp}(recorded-not-read)`);
        break;
      }
      case 22: {
        readPoint(json, rec, leg); // result_point echo (AV23 §4c)
        // [p6-AS step 11] AV28 F2: the result-0 purchase leg ALSO writes
        // SetEpiState(epi,2,0) + Save(2,-1,-1) — the tbh case 0 @0x198e80
        // (subs #0x16 @0x198e78, cmp #4 @0x198e7a; entry 0x07ed ->
        // 0x198e84+2*0x7ed = @0x199e5e) block: epi = [NetData+4]
        // (memcpy @0x199e6a, ldr @0x199e6e; NetData* = FindNetData(task)
        // @0x1950d4 @0x198e70 — the REQUEST's stored episode = the port's
        // args.epiIdx), movs r2,#2 @0x199e70, movs r3,#0 @0x199e72,
        // bl SetEpiState @0x152e70 @0x199e76, Save(2,-1,-1) @0x19c838
        // @0x199e88, tail @0x19822a @0x199e8c. AV23 C7's "dead" was about
        // T19 only (REFUTED for task 22 by AV28 F1; T19's own conclusion
        // stands). Tasks 23-26 keep their own case legs (no SetEpiState:
        // the 6-caller census AV23/AV28 §3c has no other writer here).
        if (!Number.isInteger(args.epiIdx)) rec.skipped.push('t22:no-epiIdx');
        else if (!gs || typeof gs.setEpiState !== 'function') rec.skipped.push('t22:SetEpiState(hostless)');
        else {
          gs.setEpiState(args.epiIdx, 2, 0);
          rec.applied.push(`t22:epi(${args.epiIdx})=2`);
          didPersist('t22', rec, 2); // Save(2,-1,-1) @0x199e88: A{k,tutorial}
        }
        break;
      }
      case 23: case 24: case 25: case 26: {
        // The purchase band shares the T22 head (result_point -> SD+0x3c
        // @0x198e50-66) then splits on the tbh @0x198e80 (subs #0x16
        // @0x198e78, cmp #4; entries 0x07ed/0x07c9/0x07bf/0x07a8/0x079b
        // verified from the halfword table @0x198e84): case 1 (T23)
        // @0x199e16 = SetCosBuyState(char=NetData+4, slot=NetData+0xc,
        // h=NetData+0x14, buy=2) @0x151f54 @0x199e58 -> b @0x1997fc ->
        // Save(8,-1,-1) @0x19c838 @0x19980c (UNCONDITIONAL: the T23
        // leg persists, unlike T24-26); case 2 (T24) @0x199e02 =
        // [GetSeasonPassInfo(0)+0x1c]=1 @0x199e0a-10; case 3 (T25)
        // @0x199dd4 = [GetEpisodeInfo(NetData+4)+0x12]=1 @0x199dea-f4 +
        // SetFullVoiceBuyable(0) @0x199dfa; case 4 (T26) @0x199dba =
        // SetFullVoiceBuyable(0) @0x199dc4 + SetAllVoiceBought()
        // @0x199dcc. The T23 sender is PopupCB_CostumeBuyQuestion
        // (movs r0,#0x17 @0x1838d2, bl StartNetwork @0x1838dc); its CB
        // NetCB_BuyCostume @0x183785 only VERIFIES (GetCosBuyState==2
        // @0x1837da) — it never calls SetCosBuyState (9-caller xref).
        // At price 0 the bridge still grants buy=2: shipped design.
        readPoint(json, rec, leg);
        if (task === 23) {
          const ch23 = netInt(args.g_i, -1);
          const sl23 = netInt(args.c_i, -1);
          const h23 = netInt(args.t, -1);
          if (!gs || typeof gs.setCosBuyState !== 'function') {
            rec.skipped.push('t23:SetCosBuyState(hostless)');
          } else {
            const ok = gs.setCosBuyState(ch23, sl23, h23, 2);
            rec.applied.push(`t23:buy(${ch23},${sl23},${h23})=2:${ok ? 'ok' : 'oob'}`);
          }
          didPersist('t23', rec, 8); // Save(8,-1,-1) @0x19980c: A{costume}
        } else if (task === 24) {
          sd.seasonPass = 1;
          rec.applied.push('t24:seasonPass=1'); // [GetSeasonPassInfo(0)+0x1c]=1
        } else if (task === 25) {
          sd.episodeVoice = { epi: netInt(args.g_i, -1), bought: 1 };
          sd.fullVoiceBuyable = false;
          rec.applied.push('t25:episodeVoice(bought)'); // [GetEpisodeInfo+0x12]=1
          rec.applied.push('t25:buyable=0'); // SetFullVoiceBuyable(0) @0x199dfa
        } else {
          sd.fullVoiceBought = true;
          sd.fullVoiceBuyable = false;
          rec.applied.push('t26:fullVoiceBought'); // SetAllVoiceBought() @0x199dcc
          rec.applied.push('t26:buyable=0'); // SetFullVoiceBuyable(0) @0x199dc4
        }
        break;
      }
      case 27: {
        // beginIap @0x198e8e (T27 — jump-table entry 27):
        // GetInt32Json(transaction_id @0x7b2b90) @0x198e9a — PRESENT
        // -> the far leg @0x19a6b0: snprintf(buf, "%d" @0x7b2ba0, id)
        // @0x19a6c4 -> SD+0x340 string @0x19a6da, then REJOINS the
        // near path @0x198ea4. EITHER WAY the near path runs:
        // GetStringJson(product_id @0x7b2b00 — the SAME literal as
        // T21's; the old `uct_id` was a +4 misread of this string)
        // -> SD+0x344 @0x198ed2 (missing -> skip). The bridge always
        // sends both keys -> both stores land. A STRING
        // transaction_id fails GetInt32Json exactly like absence
        // (r0=0 -> near path, no id store).
        const txN = netJsonInt(json, 'transaction_id');
        if (txN === null) rec.skipped.push('t27:transaction_id(absent)');
        else { sd.txn.id = String(txN); rec.applied.push(`t27:txn=${sd.txn.id}`); }
        const pid = netJsonStr(json, 'product_id');
        if (pid === null) rec.skipped.push('t27:product_id(absent)');
        else { sd.txn.product = pid; rec.applied.push('t27:product'); }
        break;
      }
      case 28: case 29:
        readPoint(json, rec, leg); // T28 IAP end (the FREE grant lands here) / T29 same leg (shared entry +0x1144; result_point @0x7b2b80 is the verified first key, the leg's rest past +0x114e is unread)
        break;
      case 30: {
        // user/deleteAccount: DeleteAllSaveFile @0x1999f4 +
        // InitAllGameData @0x199a00. NEVER auto-wipes: the hook gates it
        // (default = record-only). Explicit UI only.
        sd.withdrawn = true;
        rec.applied.push('t30:withdrawn(gated)');
        if (typeof hooks.onWithdraw === 'function') hooks.onWithdraw({ task, result: 0 });
        else rec.skipped.push('t30:wipe(no-hook)');
        break;
      }
      case 31: {
        // sync/login: ep_i -> InitEpiSToCE @0x19a8ae / cos ->
        // InitServerListData @0x19a8f0. The bridge sends NEITHER (plain
        // OK): skip-on-missing. The appliers' guest effects are unmapped,
        // so a PRESENT key would record + refuse (unreachable on bridge).
        if (json?.ep_i === undefined) rec.skipped.push('t31:ep_i(absent)');
        else rec.skipped.push('t31:ep_i(present-but-InitEpiSToCE-unmapped)');
        if (json?.cos === undefined) rec.skipped.push('t31:cos(absent)');
        else rec.skipped.push('t31:cos(present-but-InitServerListData-unmapped)');
        break;
      }
      case 32: rec.applied.push('t32:direct-tail'); break; // episode/verify: CB only; bridge gates i<64
      case 33: rec.applied.push('t33:direct-tail'); break; // episode/begin: CB only (bridge sets curEp=e_i)
      case 34: {
        // THE CHAPTER DOOR (AV23 R2, AV27 C1): next_episode_idx +
        // next_episode_switch -> SetEpiState(idx, sw, 0) @0x19a940 +
        // Save(2,-1,-1) @0x19a952. The ONLY T34 guard is adds/beq
        // @0x19a930-32: idx==-1 skips the write and lands on the Save
        // setup @0x19a944 — the device still SAVES. @0x19a934-40 is
        // the write sequence, not a guard; idx>199 runs bl
        // SetEpiState, whose own cmp #0xc7/bls @0x152e70-7a refuses
        // the write — then also Saves.
        const idx = netJsonInt(json, 'next_episode_idx');
        const sw = netJsonInt(json, 'next_episode_switch');
        if (idx === null || sw === null) {
          rec.skipped.push('t34:next_episode_idx/switch(absent)');
        } else if (idx === -1 || idx > 199) {
          rec.skipped.push(`t34:door-closed(idx=${idx})`);
          didPersist('t34', rec, 2); // the closed leg still Saves @0x19a952: A{k,tutorial}
        } else if (!gs || typeof gs.setEpiState !== 'function') {
          rec.skipped.push('t34:SetEpiState(hostless)');
        } else {
          gs.setEpiState(idx, sw, 0);
          rec.applied.push(`t34:door(idx=${idx},sw=${sw})`);
          didPersist('t34', rec, 2); // Save(2,-1,-1) @0x19a952: A{k,tutorial}
        }
        break;
      }
      case 35: case 36: rec.applied.push(`${leg}:x5-free-only`); break; // mission/clear + sync/up: no guest reads (bridge-side effects only)
      case 37: {
        // sync/down: the c_i loop (3 blobs -> InitExtraSToCE @0x1990f0 /
        // InitSwitchCharProfileSToCE @0x19afc2 on c_i[3]) + the T37-only
        // 17-TOP-LEVEL-field tail (M9 JOIN: the guest reads ms_i/t_s/s_s/
        // s/ep_i/t_ep_i/c_ep_i/c_ms_i/q_c/q_ra/q_re/q_s/q_di/q_dc/cos/
        // w_cos/ps TOP-LEVEL @0x19a0b4+ — the server module emits them
        // top-level, verified; skip-on-missing for the rest).
        const ci = netJsonArr(json, 'c_i');
        if (!ci) rec.skipped.push('t37:c_i(absent)');
        else {
          sd.syncDown.ci = ci;
          rec.applied.push(`t37:c_i[${ci.length}](recorded)`);
        }
        for (const k of ['ms_i', 't_s', 's_s', 's', 'ep_i', 't_ep_i', 'c_ep_i', 'c_ms_i', 'q_c', 'q_ra', 'q_re', 'q_s', 'q_di', 'q_dc', 'cos', 'w_cos', 'ps']) {
          if (json?.[k] === undefined) { rec.skipped.push(`t37:${k}(absent)`); continue; }
          sd.syncDown[k] = json[k];
          rec.applied.push(`t37:${k}(recorded)`);
        }
        // THE GOAL-ARM VERDICT: the T37 tail reads c_ms_i @0x7b26dc via
        // GetInt32Json @0x19a224 and, when present, force-arms
        // SetGoalState(idx,1,1) @0x152d00 @0x19a7b8 (bne @0x19a22a ->
        // @0x19a7aa -> @0x19a22e). The bridge carries c_ms_i NOWHERE
        // in any response (its sole literal @0x125c8c is the REQUEST
        // param key `c_ms_i=`; sync/down emits ms_i/s_s/s/t_s/c_i
        // separators only) -> server.armSet is {} BY DESIGN and no
        // menu row is ever armed this way (AU-ladder §6). The port
        // mirrors a synthetic c_ms_i into sd.armSet WITHOUT arming
        // (arming is the ladder lane's via op220/223; a synthetic arm
        // would be a harness win).
        if (sd.syncDown.c_ms_i !== undefined && sd.syncDown.c_ms_i !== null) {
          sd.armSet.push(sd.syncDown.c_ms_i);
          rec.applied.push('t37:c_ms_i(recorded-not-armed)');
        }
        // [p6-AS step 11] AV28 F3: ms_i restores the CLEAR pool
        // (GS+0x31663), NOT the @0x31374 goal-state pool —
        // InitGoalStateSToCE @0x152368 builds dst = GS+0x31663 (movw
        // #0x1663 @0x152374 + movt #3 @0x152378 + adds @0x15237e),
        // len 0x2ef (movw @0x152386), bl InitDataSToCE @0x1505e8
        // @0x15238a; the helper memsets (blx memset @0x150618) then
        // memcpys min(len, strlen) (clamp @0x150626-2a, blx memcpy
        // @0x15062e). The port models the leg's head 70 B
        // (ROP6_GOAL_POOL_BYTES; the tail rides the opaque K leg),
        // zeroed first like the device memset. Inside InitDataSToCE
        // @0x1505e8, the prologue pushes 0x20 bytes so [sp,#0x20]
        // @0x150610 reads the caller's 5th argument `0` stored at
        // [caller_sp,#0] @0x152380 (ARM Thumb `bl` writes `lr`, not
        // the stack), matching the port's `fill(0)`.
        // Fresh sync/down carries no ms_i.
        if (typeof json?.ms_i === 'string' && gs?.clearGoals) {
          const bytes = b64ToBytesSafe(json.ms_i);
          if (bytes) {
            gs.clearGoals.fill(0);
            gs.clearGoals.set(bytes.subarray(0, Math.min(bytes.length, gs.clearGoals.length)));
            rec.applied.push('t37:ms_i->clearGoals');
          } else rec.skipped.push('t37:ms_i(bad-b64)');
        }
        if (typeof json?.s === 'string' && gs?.summaryBits) {
          const bytes = b64ToBytesSafe(json.s);
          if (bytes) {
            for (let i = 0; i < Math.min(bytes.length, gs.summaryBits.length); i += 1) gs.summaryBits[i] |= bytes[i];
            rec.applied.push('t37:s->summaryBits');
          } else rec.skipped.push('t37:s(bad-b64)');
        }
        didPersist('t37', rec, ['tutorial', 'challenge', 'k']); // THEATER tail: Save(7) @0x1ee360 + Save(6) @0x1ee36e + Save(9) @0x1ee37c (one port persist): A{tutorial,challenge,k} — Save(9)=A{3} @0x1f0c78 carries the K unlocks this sync just applied
        break;
      }
      case 38: {
        // giftbox/list @0x1996d6: result @0x7b2c14 { count @0x7b2c1c,
        // expire_day @0x7b2c24 -> [SD+0x31c] @0x19971c (only when the
        // read succeeds @0x199710), list @0x7b2c30 }. Gates: result
        // missing -> tail @0x1996ea; count<=0 -> tail @0x199724 (the
        // list NEVER parses when count is 0 — the bridge sends
        // count:0/list:[]); array empty -> tail @0x199748; else
        // AddPostItem @0x194d34 @0x199762 per element (bound = the
        // ARRAY's own length, not count). NESTED ONLY.
        const res = netJsonObj(json, 'result');
        if (res === null) { rec.skipped.push('t38:result(absent -> tail)'); break; }
        const count = netJsonInt(res, 'count');
        const expire = netJsonInt(res, 'expire_day');
        if (expire !== null) { sd.post.expire = expire; rec.applied.push(`t38:expire=${expire}`); }
        else rec.skipped.push('t38:expire_day(absent)');
        if (count === null) { rec.skipped.push('t38:count(absent)'); break; }
        sd.post.count = count;
        rec.applied.push(`t38:count=${count}`);
        if (!(count > 0)) { rec.skipped.push('t38:list(skipped:count<=0)'); break; }
        const list = netJsonArr(res, 'list');
        if (!list || !list.length) { rec.skipped.push('t38:list(absent/empty -> tail)'); break; }
        sd.post.list = list;
        rec.applied.push(`t38:list=${list.length}`);
        break;
      }
      case 39: case 40: {
        // giftbox/receive|receiveAll @0x199438 (shared): result_point
        // @0x7b2b80 -> [SD+0x3c] secure @0x199458;
        // episode_dc_coupon_count @0x7b2888 -> [SD+0x54] secure
        // @0x19947c (top-level only — the old `dc_count` key is
        // removed); result @0x7b2c14 { expire_day @0x7b2c24 ->
        // [SD+0x31c] @0x1994aa, count @0x7b2c1c (>0 required
        // @0x1994bc-c0) } then AddPostItem @0x194d34 @0x1994e0 on
        // list[0] ONLY ([r3] @0x1994d2-d6 — no loop, unlike T38's).
        // The bridge sends count:0 -> point+coupon+expire apply, no
        // item lands. CC/CIs postbox reads sd.postItems.
        readPoint(json, rec, leg);
        const dcc = netJsonInt(json, 'episode_dc_coupon_count');
        if (dcc === null) rec.skipped.push(`${leg}:episode_dc_coupon_count(absent)`);
        else { sd.couponCount = dcc; rec.applied.push(`${leg}:coupons=${dcc}`); }
        const res = netJsonObj(json, 'result');
        if (res === null) { rec.skipped.push(`${leg}:result(absent -> tail)`); break; }
        const exp = netJsonInt(res, 'expire_day');
        if (exp === null) rec.skipped.push(`${leg}:expire_day(absent)`);
        else { sd.post.expire = exp; rec.applied.push(`${leg}:expire=${exp}`); }
        const cnt = netJsonInt(res, 'count');
        if (cnt === null || !(cnt > 0)) { rec.skipped.push(`${leg}:count(${cnt === null ? 'absent' : cnt} -> no item)`); break; }
        const lst = netJsonArr(res, 'list');
        if (!lst || !lst.length) { rec.skipped.push(`${leg}:list(empty)`); break; }
        sd.postItems.push(lst[0]);
        rec.applied.push(`${leg}:postItem(first-only)`);
        break;
      }
      case 41: {
        // quest/update @0x1990a6: server_applied_qinfo -> mirror (the
        // bridge sends plain OK: absent). Upload-only + NULL CB.
        if (json?.server_applied_qinfo === undefined) rec.skipped.push('t41:server_applied_qinfo(absent)');
        else { sd.questApplied = json.server_applied_qinfo; rec.applied.push('t41:qinfo(recorded)'); }
        break;
      }
      case 42: {
        // quest/reward @0x19918a (T42 — jump-table entry 42): qi =
        // NetData+4 (args.qi — the claim site
        // OnBtnAction_TrophyRewordAccept stores the trophy idx
        // [this+0x62c] @0x1699ae, sends StartNetwork(0x2a) @0x169a28-32
        // with qi=[trophy+0x10] as `qi` @0x7b271c). result_point
        // @0x7b2b80 -> [SD+0x3c] @0x1991c0; updated_rank @0x7b2c50 ->
        // SetChallengeGrade(qi, s8) @0x150d10 @0x1991e0;
        // updated_reward_switch @0x7b2c60 -> SetChallRewardable(qi,
        // s8) @0x151164 @0x199200; then Save(6,-1,-1) @0x19c838
        // @0x199212 + CompleteChallenge(qi) @0x151294 @0x19921e — this
        // tail is INSIDE the result-0 leg ONLY (error results never
        // reach it: -702 has its OWN Save(6) @0x199ff2 via the
        // @0x199fe4 exit, every other error owes the popup with no
        // Save and no Complete). The tail's NetworkCB @0x16986c fires
        // on every path ([0x93d3a8]=0x16986c — its four [rec+8]-bit
        // paths all reach ShowPopup_Medal @0x18f910, so the medal
        // intent rides the CB fire; the CB head also runs
        // __SetTrophyFileData @0x16938c (grade-gated row refresh) +
        // __BuildData_TrophyFile @0x1695e8 — CC's surface). The bridge
        // sends result_point only -> rank/rewardable skip -> grade(22)
        // stays 0 -> 395002 stays dead (H-AV24-3).
        readPoint(json, rec, leg);
        const id = netInt(args.qi, -1);
        const rank = netJsonInt(json, 'updated_rank');
        const rsw = netJsonInt(json, 'updated_reward_switch');
        if (rank === null) rec.skipped.push('t42:updated_rank(absent)');
        else if (!gs || typeof gs.setChallengeGrade !== 'function') rec.skipped.push('t42:SetChallengeGrade(hostless)');
        else { gs.setChallengeGrade(id, rank); rec.applied.push(`t42:grade(${id})=${rank}`); } // @0x1991e0
        if (rsw === null) rec.skipped.push('t42:updated_reward_switch(absent)');
        else if (!gs || typeof gs.setChallRewardable !== 'function') rec.skipped.push('t42:SetChallRewardable(hostless)');
        else { gs.setChallRewardable(id, rsw); rec.applied.push(`t42:rewardable(${id})=${rsw}`); } // @0x199200
        applyT42Tail(id, rec);
        rec.medalQi = id; // the tail annotates the CB fire (medal intent)
        break;
      }
      case 43: {
        const st = netJsonInt(json, 'status') ?? netJsonStr(json, 'status');
        if (st === null) rec.skipped.push('t43:status(absent)');
        else { sd.eventStatus = st; rec.applied.push('t43:status'); }
        break;
      }
      case 44: rec.applied.push('t44:direct-tail'); break; // event/reward: CB only (bridge -> 4105 on the error path)
      case 45: {
        const url = netJsonStr(json, 'url');
        if (url === null) rec.skipped.push('t45:url(absent)');
        else { sd.marketUrl = url; rec.applied.push('t45:url'); } // R@0x199260: reads url, no apply call
        break;
      }
      case 46: {
        const cnt = netJsonObj(json, 'refer');
        if (!cnt) rec.skipped.push('t46:refer(absent)');
        else { sd.recommend = cnt; rec.applied.push('t46:refer'); } // SetRecommendCnt @0x199330
        // The bridge sends `chat` (link_text/text/image_url) on status and
        // the refer_* scalars on SHARE — recorded raw (the guest's T46
        // reads are unmapped beyond `refer`; no applies invented).
        const chat46 = netJsonObj(json, 'chat');
        if (chat46) { sd.recommendChat = chat46; rec.applied.push('t46:chat(recorded)'); }
        else rec.skipped.push('t46:chat(absent)');
        break;
      }
      case 47: {
        const link = netJsonStr(json, 'link_text');
        const chat = netJsonStr(json, 'chat');
        if (link === null && chat === null) rec.skipped.push('t47:link/chat(absent)');
        else { sd.recommendMsg = { link, chat }; rec.applied.push('t47:msg'); } // SetRecommendMsg @0x1993a8
        // The bridge's refer_* scalars ride top-level here — recorded raw
        // (same unmapped-reads note as T46).
        const rk = ['refer_reward_count', 'refer_reward_limit', 'refer_remain_count', 'referree_reward_point', 'referree_reward_done', 'episode_coupon_usable_flag', 'referrer_code'];
        const seen = rk.filter((k) => json?.[k] !== undefined);
        if (seen.length) {
          sd.recommend = { ...(sd.recommend ?? {}), ...Object.fromEntries(seen.map((k) => [k, json[k]])) };
          rec.applied.push(`t47:refer_*(${seen.length},recorded)`);
        } else rec.skipped.push('t47:refer_*(absent)');
        break;
      }
      case 48: case 49: rec.applied.push(`${leg}:direct-tail`); break; // bhi -> tail (code-1 > 46 @0x197ea0)
      default: rec.applied.push(`${leg}:tail-only`); break; // theater codes + unknown: no leg, tail runs
    }
  }
  function owePopup(task, result, kind, rec) {
    // The popup path (MakeUpAndShowNetMessageForDev + ShowNetMessagePopup
    // @0x19834c-ish): the message shows, the NetCB STILL fires via the
    // tail (a script park stays parked — r3=-1 releases nothing), and the
    // loop stops BY NAME until the host answers popupChoice().
    sd.loading = false;
    sd.popup = { task, result, kind, params: rec.params, pv: rec.pv ?? null, cbName: rec.cbName ?? null };
    rec.popup = sd.popup;
    rec.applied.push(`popup:${kind}(task${task},result${result})`);
    return tail(task, null, rec);
  }
  function errorLegs(task, result, json, rec, args) {
    // The failed-result legs (result_code != 0), re-derived from the
    // entry dispatch @0x197e24-9e + the band blocks (every constant is
    // a cmp in the binary — the old -1094/-1001/-32/band model was
    // fiction and is removed):
    //   {-1120,-1119} -> tail join @0x198236 (CBs fire, NO popup)
    //   -12 -> reissue-queue push @0x1982a2-2ac (+ the [mgr+0x30] arm;
    //     T08 clears it @0x19913a) + FindNetData(8) @0x1982b2 (found
    //     -> epilogue @0x198262, skipping CB+delete+pump) else build
    //     the task-8 NetData and StartNetwork(8); the join past +0x53a
    //     is unread — the port returns with no CB (all pinned behavior)
    //   -1102 -> @0x198438: task==22 -> FAR @0x19a84c (unread) else popup
    //   {-1118,-1117,-1116,-1110} + -1123 -> the task-28 check
    //     @0x197e7c/@0x1984fa (task==28 runs two unread side calls
    //     @0x1d193c/@0x13ff3c) -> popup
    //   {-1122,-1121} -> SetFullVoiceBuyable(0) @0x14fde4 @0x199ebe + popup
    //   {-1115..-1103} -> @0x1984d8: -1107 -> FAR @0x199f1a, -1104 ->
    //     FAR @0x199ec6 (both unread -> refused + tail, no popup
    //     invented), -1110 -> task-28 check, else popup
    //   >-1102 -> @0x19834c: -1005 rollback (two FAR-guarded
    //     SetCosBuyState calls @0x19a6a4/98 unread -> refused, and the
    //     downstream Save(8) with them) + popup; -602 -> point + popup
    //   -703/-701 -> the SHARED leg @0x199f72 (grade/reward/counter) +
    //     Save(6) @0x199ff2 + popup; -702 -> the zeroing leg @0x19a5e6
    //     + the shared exit @0x199fe4 (Save(6), NO CompleteChallenge)
    //   >-602 -> @0x1984fc: -509/task25 mark + popup; -506 coupons=0 +
    //     popup; -405/task32 (idx resolver @0x1948b8 unread -> the
    //     SetEpiState @0x19a5de is refused) + popup; -6/task7 (call
    //     @0x14ef28 unread -> refused) + popup; else popup.
    // The medal intent rides every T42 CB fire (error paths included).
    if (task === 42) rec.medalQi = netInt(args.qi, -1);
    if (result === -12) {
      reissueQueue.push({ task, params: rec.params, pv: rec.pv ?? null, cb: rec.cbName ?? null, args, depth: rec.depth | 0 });
      sd.reissueBlocked = true; // the -12 arm (the exact strb is unread past +0x53a; T08 clears @0x19913a)
      rec.applied.push(`reissue:queued(task${task})`);
      if (!t8Pending) {
        rec.applied.push('reissue:task8');
        startTask8({ cb: null, depth: (rec.depth | 0) + 1 }); // T8 invokes no CB; its tail pumps the queue
      } else rec.skipped.push('reissue:t8-already-pending');
      sd.loading = false;
      netDatas.delete(task);
      return rec;
    }
    if (result === -1120 || result === -1119) return tail(task, json, rec); // join @0x198236: CBs fire, no legs, NO popup
    if (result === -1102) {
      // @0x198438: task==22 -> FAR @0x19a84c (unread — refused + tail,
      // no popup invented); else popup.
      if (task === 22) {
        rec.skipped.push('e1102:far(@0x19a84c-unread)');
        return tail(task, json, rec);
      }
      return owePopup(task, result, 'e1102', rec);
    }
    if (result === -1107 || result === -1104) {
      // @0x1984d8 -> FAR @0x199f1a/@0x199ec6 (unread — refused + tail,
      // no popup invented).
      rec.skipped.push(`e${-result}:far(unread)`);
      return tail(task, json, rec);
    }
    if (result === -1110 || result === -1118 || result === -1117 || result === -1116 || result === -1123) {
      // The task-28 check @0x197e7c/@0x1984fa: task==28 with a live
      // 0x1d193c() runs two unread side calls (@0x13ff3c); else popup.
      if (task === 28) rec.skipped.push(`e${-result}:task28-sidecalls(@0x1d193c/@0x13ff3c-unread)`);
      return owePopup(task, result, `e${-result}`, rec);
    }
    if (result === -1122 || result === -1121) {
      // @0x199eb6: ItemPriceInfo::SetFullVoiceBuyable(0) @0x14fde4 + popup.
      sd.fullVoiceBuyable = false;
      rec.applied.push(`e${-result}:buyable=0`);
      return owePopup(task, result, `e${-result}`, rec);
    }
    if (result === -602) {
      const p = netJsonInt(json, 'result_point'); // the -602 leg @0x199f2e -> [SD+0x3c] @0x199f52, then popup @0x198448
      if (p === null) rec.skipped.push('e602:result_point(absent)');
      else { sd.point = p; rec.applied.push(`e602:point=${p}`); }
      return owePopup(task, result, 'e602', rec);
    }
    if (result === -701 || result === -703) {
      // The SHARED leg @0x199f72 (BOTH codes land here): idx =
      // NetData+4; server_rank @0x7b2d9c -> SetChallengeGrade(idx, s8)
      // @0x150d10 @0x199fa2; server_reward_switch @0x7b2da8 ->
      // SetChallRewardable(idx, s8) @0x151164 @0x199fc2;
      // server_current_value @0x7b2dc0 -> 0x151520(idx, value)
      // @0x199fe0 (recorded: gs has no counter setter — handoff);
      // then Save(6,-1,-1) @0x199ff2 + popup @0x198448.
      const e = `e${-result}`;
      const id = netInt(args.qi ?? args.id, -1);
      const rank = netJsonInt(json, 'server_rank');
      if (rank === null) rec.skipped.push(`${e}:server_rank(absent)`);
      else if (gs && typeof gs.setChallengeGrade === 'function' && id >= 0) {
        gs.setChallengeGrade(id, rank); rec.applied.push(`${e}:grade(${id})=${rank}`);
      } else rec.skipped.push(`${e}:SetChallengeGrade(hostless-or-no-id)`);
      const rsw = netJsonInt(json, 'server_reward_switch');
      if (rsw === null) rec.skipped.push(`${e}:server_reward_switch(absent)`);
      else if (gs && typeof gs.setChallRewardable === 'function' && id >= 0) {
        gs.setChallRewardable(id, rsw); rec.applied.push(`${e}:rewardable(${id})=${rsw}`);
      } else rec.skipped.push(`${e}:SetChallRewardable(hostless-or-no-id)`);
      const cur = netJsonInt(json, 'server_current_value');
      if (cur === null) rec.skipped.push(`${e}:server_current_value(absent)`);
      else rec.skipped.push(`${e}:server_current_value=${cur}(recorded-no-counter-api)`);
      didPersist(e, rec, 6); // Save(6,-1,-1) @0x199ff2: A{challenge}
      return owePopup(task, result, e, rec);
    }
    if (result === -702) {
      // @0x199f5a -> the far leg @0x19a5e6 (task-AGNOSTIC: idx =
      // FindNetData(task)+4): SetChallengeGrade(idx,0) @0x150d10
      // @0x19a608 + SetChallRewardable(idx,0) @0x151164 @0x19a612 +
      // 0x151520(idx,0) @0x19a61c (the counter zero) -> the shared
      // exit @0x199fe4: Save(6,-1,-1) @0x199ff2 + popup @0x198448.
      // NO CompleteChallenge on this path. Non-T42 tasks' +4 words
      // are unmapped here -> refused (the guest would zero whatever
      // challenge that word names).
      if (task === 42) {
        const id = netInt(args.qi, -1);
        if (gs && typeof gs.resetChallengeCnt === 'function' && id >= 0) {
          gs.resetChallengeCnt(id); rec.applied.push(`e702:reset(${id})`);
        } else rec.skipped.push('e702:reset(hostless-or-no-id)');
        didPersist('e702', rec, 6); // Save(6,-1,-1) @0x199ff2 (no CompleteChallenge here): A{challenge}
        return owePopup(task, result, 'e702', rec);
      }
      rec.skipped.push('e702:non42(+4-unmapped -> refused)');
      return owePopup(task, result, 'e702', rec);
    }
    if (result === -1005) {
      // The rollback leg @0x198378-436: two FAR-guarded SetCosBuyState
      // calls (guards @0x19a6a4/98 unread) + Save(8) @0x198432 +
      // popup. Guards unread -> the calls AND the downstream Save are
      // refused; the popup still owes.
      rec.skipped.push('e1005:rollback-refused(far-guards-unread)');
      return owePopup(task, result, 'e1005', rec);
    }
    if (result === -509) {
      // @0x198508-53a: task==25 (0x19) -> [GetEpisodeInfo(
      // NetData+4)+0x12]=1 (the same flag T25's success leg sets);
      // other tasks -> popup.
      if (task === 25) {
        sd.episodeVoice = { epi: netInt(args.g_i, -1), bought: 1 };
        rec.applied.push('e509:episodeVoice(bought)');
      }
      return owePopup(task, result, 'e509', rec);
    }
    if (result === -506) {
      // @0x199ffa: [SD+0x54] = 0 (the coupon count zeroes) + popup.
      sd.couponCount = 0;
      rec.applied.push('e506:coupons=0');
      return owePopup(task, result, 'e506', rec);
    }
    if (result === -405) {
      // @0x19a59a: task==32 (0x20) -> GetInt32Json(
      // server_episode_switch @0x7b2d84) -> SetEpiState(
      // 0x1948b8(NetData+4), (s8)value, 1) @0x152e70 @0x19a5de. The
      // idx resolver @0x1948b8 is unread -> record the value, refuse
      // the write, popup. Other tasks -> popup. (The old -32 model
      // was fiction: no -32 compare exists in the dispatch.)
      if (task === 32) {
        const sw = netJsonInt(json, 'server_episode_switch');
        if (sw === null) rec.skipped.push('e405:server_episode_switch(absent)');
        else rec.skipped.push(`e405:server_episode_switch=${sw}(recorded:SetEpiState-refused-idx-unread)`);
      }
      return owePopup(task, result, 'e405', rec);
    }
    if (result === -6) {
      // @0x19a582: task==7 -> bl @0x14ef28 (unread) + popup; else popup.
      if (task === 7) rec.skipped.push('e6:task7-call(@0x14ef28-unread)');
      return owePopup(task, result, 'e6', rec);
    }
    return owePopup(task, result, result > 0 ? 'positive' : 'default', rec); // @0x198448 + tail
  }
  function onHttpFail(task, why, rec) {
    // OnHttpFail @0x194799: CloseLoadingView + the fail popup, NO CB, NO
    // state change. The bridge always answers (code 200), so this runs
    // only on transport/parse failure (unreachable on shipped bytes).
    sd.loading = false;
    netDatas.delete(task);
    sd.popup = { task, result: -1, kind: `fail:${why}` };
    rec.popup = sd.popup;
    rec.failed = true;
    rec.applied.push(`fail:${why}`);
    return logExchange(rec);
  }
  function start(task, o = {}) {
    // GameUtilNetwork::StartNetwork @0x1979ad: null base -> the silent
    // drop @0x1979ca (no CB); else URL = base + '/' + path (@0x19585e),
    // the per-task params (TBH @0x195962), AddNetSetToList @0x194f6d,
    // the in-process request, then the OnHttpSuccess model (@0x197de5:
    // result_code dispatch @0x197e24, code-1<=46 jump @0x197ea0/@0x197eb4,
    // per-task legs, the common tail @0x19822a, the error bands).
    // `o` = {params?, pv?, cb?, args?, depth?}. cb 'script' = the
    // GameScript lane (the caller feeds roP6GameScriptNetCB); a null CB =
    // T8/T41 (the tail's cbz pair skips it); any other string = a UI
    // NetCB name (recorded + hooks.onCb). Never throws (depth guards
    // the -12/chain re-entry at 8).
    const rec = {
      task, url: '', method: '', params: '', body: null, result: null, json: null,
      applied: [], skipped: [], cb: null, cbName: o.cb ?? null,
      pv: o.pv ?? null, popup: null, failed: false, depth: o.depth | 0,
    };
    if ((rec.depth | 0) > 8) {
      rec.failed = true;
      rec.skipped.push('depth-guard');
      return logExchange(rec);
    }
    const row = ROP6_NET_TABLE[task];
    if (!row) {
      rec.failed = true;
      rec.skipped.push(`unknown-task:${String(task)}`);
      return logExchange(rec);
    }
    if (base === null || base === undefined) {
      rec.applied.push('drop:null-base(@0x1979ca)');
      return logExchange(rec); // the silent drop: no request, no CB
    }
    rec.url = `${base}/${row.path}`;
    rec.method = row.post ? 'POST' : 'GET';
    rec.params = typeof o.params === 'string' ? o.params : roP6NetParams(task, { gs, sd, args: o.args ?? {} });
    sd.loading = true;
    netDatas.set(task, { pv: rec.pv, cb: rec.cbName, params: rec.params });
    let res;
    try {
      res = (task === 42 ? pumpRoP6QuestReward(server, gs, tables, rec.params) : null)
        ?? server.request(rec.url, rec.params);
    } catch (err) {
      return onHttpFail(task, `transport:${err && err.message ? err.message : 'throw'}`, rec);
    }
    rec.body = res.body;
    let json;
    try {
      json = JSON.parse(res.body);
    } catch {
      return onHttpFail(task, 'bad-json', rec);
    }
    rec.json = json;
    if (!json || typeof json.result_code !== 'number' || !Number.isFinite(json.result_code)) {
      return onHttpFail(task, 'no-result-code', rec);
    }
    rec.result = Math.trunc(json.result_code);
    const args = o.args ?? {};
    if (rec.result === 0) {
      successLegs(task, json, rec, args);
      return logExchange(tail(task, json, rec));
    }
    return logExchange(errorLegs(task, rec.result, json, rec, args));
  }
  function startScriptTask(op, o = {}) {
    // One script op's StartScriptNetwork: run the exchange with the
    // GameScript CB, then GameScript_NetCB (34 chains 31 — the chained
    // exchange runs INSIDE this call). Returns {task, exchange, chained,
    // released, resume1ac}. Never throws.
    const task = ROP6_SCRIPT_NET_TASKS[op];
    if (!task) return { task: null, exchange: null, chained: null, released: true, skipped: `op${op}-not-a-net-op` };
    const exchange = start(task, { ...o, cb: 'script' });
    if (exchange.failed && exchange.result === null) return { task, exchange, chained: null, released: false, transportFail: true };
    const v = roP6GameScriptNetCB(task, exchange.result ?? -1, -1);
    if (v.resume1ac) sd.scriptResume1ac = true;
    if (v.chain) {
      const chained = start(v.chain, { cb: 'script', pv: o.pv ?? null, depth: (o.depth | 0) + 1 });
      const v2 = roP6GameScriptNetCB(v.chain, chained.result ?? -1, -1);
      if (v2.resume1ac) sd.scriptResume1ac = true;
      return { task, exchange, chained, released: v2.released, resume1ac: v2.resume1ac === true };
    }
    return { task, exchange, chained: null, released: v.released, resume1ac: v.resume1ac === true };
  }
  function popupChoice(option) {
    // NetMessagePopCB @0x197a45 outcomes for the OWED popup (sd.popup):
    // 5 -> resend the SAME params (r8=1 skips the snapshot rebuild
    // @0x197b72); 6 -> StartNetwork(8) (FindNetData(8) gate); 4 ->
    // CB-invoke(4) + SetIngameState(9) + cleanup; 0/1/2/3/7/default ->
    // CB-invoke(option) + cleanup (+ cash-shop / CPA UI hints recorded).
    // Returns {released, ...} for the loop (script CBs feed
    // roP6GameScriptNetCB). No owed popup -> {released:false,noPopup:true}.
    const owed = sd.popup;
    if (!owed) return { released: false, noPopup: true };
    sd.popup = null;
    const rec = { choice: option, task: owed.task, result: owed.result, applied: [], skipped: [], cb: null };
    if (option === 5) {
      rec.applied.push('choice5:resend');
      const redo = start(owed.task, { params: owed.params ?? '', pv: owed.pv ?? null, cb: owed.cbName ?? null });
      rec.redo = redo;
      const v = roP6GameScriptNetCB(owed.task, redo.result ?? -1, -1);
      if (v.resume1ac) sd.scriptResume1ac = true;
      rec.released = v.released;
      return rec;
    }
    if (option === 6) {
      rec.applied.push('choice6:task8');
      if (!t8Pending) {
        startTask8({ cb: null });
      } else rec.skipped.push('choice6:t8-already-pending');
      rec.released = false;
      return rec;
    }
    // CB-invoke(option) + cleanup (DeleteNetData @0x197c64-ish + popup
    // cleared above). CashShopMenu::Create for 1-3, CPAMenu for 7-if-shown
    // are UI hints for the popup lane (recorded, not run).
    if (option === 1 || option === 2 || option === 3) rec.applied.push(`choice${option}:uiHint=cash-shop`);
    if (option === 7) rec.applied.push('choice7:uiHint=cpa-if-shown');
    if (option === 4) rec.applied.push('choice4:SetIngameState(9)(recorded)');
    const v = roP6GameScriptNetCB(owed.task, owed.result, option);
    if (v.resume1ac) sd.scriptResume1ac = true;
    rec.released = v.released;
    rec.cb = { cb: 'script', code: owed.task, result: owed.result, r3: option };
    sd.cbs.push(rec.cb);
    return rec;
  }
  function runLoginChain() {
    // The start chain (job §2): T1 -> T7 -> T2 -> T4 (the T7/T1/T2/T4
    // group: uuid/warning, tokens/CPA/[SD+0x312], terms, ScreenRate) ->
    // T19 bulk sync (purchase info) -> T31 (ep_i/cos, absent) -> T37
    // sync/down (c_i + the 17-field tail). Gates: [SD+0x312]==0 sends T4
    // directly (else the DeleteAllSaveFile path — HOOK-gated, never
    // taken on the bridge); [mgr+0x30] (reissueBlocked) picks
    // AddChallengeCnt(10,1) vs SaveUseAgreeVer (bridge: always the
    // latter — the agree lane is opaque, so the agree VER rides the
    // mirror). Returns {ok, steps:[...]}.
    const steps = [];
    const run = (task, o) => {
      const ex = start(task, o);
      steps.push(ex);
      return ex;
    };
    run(1, { cb: 'TitleMenu::__LoginNetCB' }); // T1 __Login @0x17dcb4
    run(7, { cb: 'TitleMenu::__LoginNetCB' }); // T7 @0x17dd42/@0x17e608
    if (sd.syncFlag !== 0) {
      steps.push({ task: -7, applied: ['login:forcibly-sync-delete(gated)'], skipped: [], result: 0 });
      if (typeof hooks.onWithdraw === 'function') hooks.onWithdraw({ task: 7, result: 0, why: 'forcibly-sync' });
    }
    run(2, { cb: 'TitleMenu::__LoginNetCB' }); // T2 @0x17e1c8 (title sprite-end)
    run(4, { cb: 'TitleMenu::__LoginNetCB' }); // T4 (T4-leg @0x17e60e -> __CheckSaveFileAndSyncToServer @0x17ddb4)
    if (sd.reissueBlocked) {
      // [mgr+0x30]!=0 -> AddChallengeCnt(10,1) @0x17e636 (never on
      // the bridge: -12 never fires, so T08's clear @0x19913a is the
      // only writer that runs and the flag stays 0).
      if (gs && typeof gs.addChallengeCnt === 'function') gs.addChallengeCnt(10, 1, tiersOf(10));
      steps.push({ task: -4, applied: ['login:AddChallengeCnt(10,1)'], skipped: [], result: 0 });
    } else {
      sd.agreeVer = sd.termsVer; // SaveUseAgreeVer @0x14f0a4 (the agree lane is opaque: the VER rides the mirror)
      steps.push({ task: -4, applied: [`login:agreeVer=${sd.agreeVer}`], skipped: [], result: 0 });
    }
    run(19, { cb: 'EpisodeMenu::NetCB' }); // T19 @0x189ee4 (bulk sync)
    run(31, { cb: 'sync/login' }); // T31 @0x17defc-ish
    run(37, { cb: 'TitleMenu::__LoginNetCB' }); // T37 sync/down @0x17de66
    return { ok: steps.every((s) => s.result === 0), steps };
  }
  // ---- the chain verbs (each: the exchange + its CB lane) ----
  function clearChapter(epi, goalIdx = -1) {
    // SetSwitchClear @0x1485a0 -> SetEpiState(epi,3,0) (the VM's op79/197
    // case) -> Save (the loop's clear autosave) -> StartScriptNetwork(34);
    // T34 sends t_ep_i/c_ep_i/c_ms_i + snapshots; the echo opens the door;
    // GameScript_NetCB(34) chains T31. t_ep_i = epi+1 (the next row; the
    // guest source is unmapped — NetData i64s from [script+0x18c..0x1a4];
    // past the last row the write lands inertly beyond the menu), or -1
    // with no episode armed (epi < 0 closes the door — the AJ test pins
    // epi 0 untouched on the unarmed path).
    return startScriptTask(79, { args: { t_ep_i: epi >= 0 ? epi + 1 : -1, c_ep_i: epi, c_ms_i: netInt(goalIdx, -1) } });
  }
  function reportMission(goalIdx) {
    // op223's server leg: T35 mission/clear with cl_ms_i = the goal idx.
    return startScriptTask(223, { args: { cl_ms_i: netInt(goalIdx, -1) } });
  }
  function syncUp() {
    // op114/116/198: T36 sync/up (the triple is bridge-ignored; the
    // guest sends stale script words — the port sends the epiNum
    // convention, documented in roP6NetParams).
    return startScriptTask(114, {});
  }
  function syncDown() {
    return start(37, { cb: 'TitleMenu::__LoginNetCB' });
  }
  function claimQuest(qi) {
    // The collection claim button (CollectionMenu::NetworkCB @0x16986c —
    // ALWAYS fires via the tail, even on 4107: no result_code check).
    return start(42, { cb: 'CollectionMenu::NetworkCB', args: { qi: netInt(qi, -1) } });
  }
  function uploadQuest(q, qc, qo) {
    // T41 @0x151268: upload-only + NULL CB (the tail skips the invoke).
    return start(41, { cb: null, args: { q: q ?? '', qc: netInt(qc, -1), qo: netInt(qo, -1) } });
  }
  function purchase(o = {}) {
    // T22-26 shop/purchaseItem (the 5 named params; epiIdx = the request's
    // stored episode = [NetData+4], feeding the result-0 T22 leg's
    // SetEpiState @0x199e76; the -1102/T22 far leg @0x19a84c is unread
    // and refused). The bridge echo-only applies result_point.
    const task = o.task >= 22 && o.task <= 26 ? o.task : 22;
    return start(task, {
      cb: o.cb ?? 'CashShopMenu::NetCB',
      args: { g_i: netInt(o.g_i, -1), c_i: netInt(o.c_i, -1), t: netInt(o.t, -1), i: netInt(o.i, -1), cl_ms_i: netInt(o.cl_ms_i, -1), epiIdx: o.epiIdx },
    });
  }
  function beginIap(i) {
    return start(27, { cb: 'CashShopMenu::NetCB_IAP_Transaction', args: { i: netInt(i, -1) } });
  }
  function endIap() {
    // FREE on the bridge (price 0): the grant lands via result_point.
    return start(28, { cb: 'CashShopMenu::NetCB_IAP_Transaction', args: { t: sd.txn.id } });
  }
  function applyCoupon(i) {
    return start(20, { cb: 'EpisodeMenu::CouponCB', args: { i: netInt(i, -1) } });
  }
  function tutorialDone(i) {
    return start(14, { cb: 'Tutorial::NetCB', args: { i: netInt(i, -1) } });
  }
  function withdraw() {
    // EXPLICIT ONLY (the account-withdrawal UI): the T30 leg gates the
    // wipe on hooks.onWithdraw (default: record-only).
    return start(30, { cb: 'DrapOutMenu::NetCB' });
  }
  function costumeWear(s, h, b, task = 15) {
    return start(task === 16 ? 16 : 15, { cb: 'CostumeMenu::NetCB', args: { s: netInt(s, -1), h: netInt(h, -1), b: netInt(b, -1) } });
  }
  function costumeStatus(c) {
    return start(18, { cb: 'CostumeMenu::NetCB', args: { c: netInt(c, -1) } });
  }
  function giftList() { return start(38, { cb: 'PostMenu::NetCB' }); }
  function giftReceive(pi, ni) { return start(39, { cb: 'PostMenu::NetCB', args: { pi: netInt(pi, -1), ni: netInt(ni, -1) } }); }
  function giftReceiveAll() { return start(40, { cb: 'PostMenu::NetCB' }); }
  function eventStatus() { return start(43, { cb: 'EventMenu::NetCB' }); }
  function eventReward() { return start(44, { cb: 'EventMenu::NetCB' }); }
  function marketUrl() { return start(45, { cb: 'EventMenu::NetCB' }); }
  function referralStatus() { return start(46, { cb: 'ReferralMenu::NetCB' }); }
  function referralShare(v) { return start(47, { cb: 'ReferralMenu::NetCB', args: { v: v ?? '' } }); }
  function referralSubmit() { return start(48, { cb: 'ReferralMenu::NetCB' }); }
  function ping() { return start(49, { cb: 'Talent_NetCB' }); }
  function myInfo() { return start(12, { cb: 'MyInfo::NetCB' }); }
  function userStatus() { return start(13, { cb: 'MyInfo::NetCB' }); }
  function pushSwitch(cps) { return start(3, { cb: 'OptionMenu::NetCB', args: { cps: netInt(cps, 0) } }); }
  function verifyEpisode(i) { return start(32, { cb: 'EpisodeMenu::NetCB', args: { i: netInt(i, -1) } }); }
  function beginEpisode(e_i, m_i) { return start(33, { cb: 'EpisodeMenu::NetCB', args: { e_i: netInt(e_i, -1), m_i: netInt(m_i, -1) } }); }
  function shopStatus() { return start(21, { cb: 'CashShopMenu::NetCB' }); }
  function purchasePoint(i) { return start(29, { cb: 'CashShopMenu::NetCB', args: { i: netInt(i, -1) } }); }
  function refreshToken() { return start(8, { cb: null }); }
  function accountBegin(e, r) { return start(9, { cb: 'AccountMenu::NetCB', args: { e: e ?? '', r: r ?? '' } }); }
  function accountEnd(e, r) { return start(10, { cb: 'AccountMenu::NetCB', args: { e: e ?? '', r: r ?? '' } }); }
  function accountStatus() { return start(11, { cb: 'AccountMenu::NetCB' }); }
  function serialize() {
    return server.serialize();
  }
  function load(snapshot) {
    // Install a carried `srv` snapshot, then re-sync the mirror fields the
    // server OWNS (point = +0x40 echo source; push = +0x4c): the device
    // re-fetches the rest at login (runLoginChain).
    const done = server.load(snapshot);
    try {
      const st = server.state;
      if (st && typeof st.cash === 'number') sd.point = st.cash;
      if (st && typeof st.push === 'number') sd.pushSwitch = st.push;
    } catch { /* mirror-only: the server snapshot still installed */ }
    return done;
  }
  function consoleHooks() {
    return createRoP6ConsoleHooks({ net: api, gs, tables });
  }
  const api = {
    server, sd, exchanges, reissueQueue, netDatas, patchPolicy,
    get base() { return base; },
    setBase(v) { base = v; },
    start, startScriptTask, popupChoice, runLoginChain,
    clearChapter, reportMission, syncUp, syncDown,
    claimQuest, uploadQuest, purchase, beginIap, endIap, applyCoupon,
    tutorialDone, withdraw, costumeWear, costumeStatus,
    giftList, giftReceive, giftReceiveAll,
    eventStatus, eventReward, marketUrl,
    referralStatus, referralShare, referralSubmit, ping,
    myInfo, userStatus, pushSwitch, verifyEpisode, beginEpisode,
    shopStatus, purchasePoint, refreshToken,
    accountBegin, accountEnd, accountStatus,
    serialize, load, consoleHooks,
  };
  // A carried `srv` snapshot installs at construction (the loop passes a
  // gs whose installRoP6Save restored netServer).
  if (gs && typeof gs.netServer === 'string' && gs.netServer.length) {
    try { load(gs.netServer); } catch { /* fresh server on a bad carry */ }
  }
  return api;
}

/** The console module's hooks (EB-console.md §3: applyClear('all'|n) +
 *  getStatus()) driven through the server module + the guest pools.
 *  `tables` (SET_15/16) is REQUIRED for applyClear (goal/episode
 *  enumeration); without it the applier fails 'not-ready' WITHOUT writing
 *  (fail-closed, like the native range-scan miss). Points are KEPT on both
 *  paths (the writes never touch cash). The 14-write selector->field map
 *  (EB §4) is EA-owned and unmapped — the port implements the OBSERVABLE
 *  contract (the console's own strings: 'all stories + collection
 *  elements opened' / 'completed up to part n, later progress and
 *  collections kept'); the commit @0x2221bc internals stay refused. */
function rop6BuildChallengeSnap(gs, s19) {
  if (!s19 || !s19.rows) return [];
  const dv = new DataView(s19.rows.buffer, s19.rows.byteOffset, s19.rows.byteLength);
  const out = [];
  for (let r = 0; r < s19.count; r += 1) {
    const base = r * s19.stride;
    const t0 = dv.getInt16(base + 8, true);
    const r0 = dv.getInt16(base + 10, true);
    const t1 = dv.getInt16(base + 12, true);
    const r1 = dv.getInt16(base + 14, true);
    const t2 = dv.getInt16(base + 16, true);
    const r2 = dv.getInt16(base + 18, true);
    const has0 = t0 >= 0 && r0 > 0;
    const has1 = t1 >= 0 && r1 > 0;
    const has2 = t2 >= 0 && r2 > 0;
    let maxT = has0 ? t0 : 0;
    if (has1 && (t1 >>> 0) > (maxT >>> 0)) maxT = t1;
    if (has2 && (t2 >>> 0) > (maxT >>> 0)) maxT = t2;
    let w2c = 0;
    if (has2) w2c = 3;
    else if (has1) w2c = 2;
    else if (has0) w2c = 1;
    const w0 = typeof gs.getChallengeCounter === 'function' ? gs.getChallengeCounter(r) : 0;
    const valid = has0 || has1 || has2;
    out.push({ w0, w28: valid ? maxT : 0, w2c, flag: valid ? 1 : 0 });
  }
  return out;
}

function rop6BuildGoalSnap(gs, s16) {
  const dv16 = new DataView(s16.rows.buffer, s16.rows.byteOffset, s16.rows.byteLength);
  const goalTypes = [];
  const loopVec = [];
  const gateVec1 = [];
  const v1 = [];
  for (let i = 0; i < s16.count; i += 1) {
    goalTypes.push(s16.rows[i * s16.stride + 4]);
    loopVec.push(dv16.getInt32(i * s16.stride + 12, true));
    gateVec1.push(typeof gs.getGoalState === 'function' ? gs.getGoalState(i) : 0);
    v1.push(typeof gs.getClearGoalState === 'function' ? gs.getClearGoalState(i) : 0);
  }
  return { goalTypes, loopVec, gateVec1, v1 };
}

function rop6BuildExtraSnap(gs, sheet, kind, counts) {
  if (!sheet || typeof gs.getSwitchExtra !== 'function') return [];
  const vec = [];
  for (let i = 0; i < sheet.count; i += 1) vec.push(gs.getSwitchExtra(kind, i, counts));
  return vec;
}

function rop6BuildGuestSnapshot(net, gs, tables) {
  if (!net?.server || !gs || !tables?.sheets) return null;
  const sh = tables.sheets;
  const s15 = sh.SET_15;
  const s16 = sh.SET_16;
  if (!s15 || !s16) return null;
  const v0 = [];
  for (let i = 0; i < s15.count; i += 1) {
    v0.push(typeof gs.getEpiState === 'function' ? gs.getEpiState(i) : 0);
  }
  const { goalTypes, loopVec, gateVec1, v1 } = rop6BuildGoalSnap(gs, s16);
  const s18 = sh.SET_18;
  const v2 = [];
  if (s18 && typeof gs.getSwitchSummary === 'function') {
    for (let i = 0; i < s18.count; i += 1) v2.push(gs.getSwitchSummary(i, s18.count));
  }
  const s14 = sh.SET_14;
  const v3 = [];
  if (s14 && typeof gs.getSwitchCharProfile === 'function') {
    for (let i = 0; i < s14.count; i += 1) v3.push(gs.getSwitchCharProfile(i));
  }
  const extraCounts = (sh.SET_20 && sh.SET_21 && sh.SET_22)
    ? [sh.SET_20.count, sh.SET_21.count, sh.SET_22.count]
    : null;
  const v4 = rop6BuildExtraSnap(gs, sh.SET_20, 0, extraCounts);
  const v5 = rop6BuildExtraSnap(gs, sh.SET_21, 1, extraCounts);
  const v6 = rop6BuildExtraSnap(gs, sh.SET_22, 2, extraCounts);
  const v7 = rop6BuildChallengeSnap(gs, sh.SET_19);
  return {
    snap: { h: 1, h2: 1, unread: false, loopVec, gateVec1, v0, v1, v2, v3, v4, v5, v6, v7 },
    goalTypes,
    extraCounts,
  };
}

function rop6ApplyConsoleProfileWrite(gs, tables, idx) {
  const wrote = gs.setSwitchCharProfile?.(idx, 1);
  if (wrote !== 'wrote' || typeof gs.setSwitchChar !== 'function') return;
  const s14 = tables?.sheets?.SET_14;
  if (!s14?.rows) return;
  const dv = new DataView(s14.rows.buffer, s14.rows.byteOffset, s14.rows.byteLength);
  gs.setSwitchChar(dv.getInt16(idx * s14.stride, true), 1);
}

function rop6ApplyExtraWrite({ w, gs, extraCounts }) {
  gs.setSwitchExtra?.(w.payload[1], w.payload[2], 1, extraCounts);
}

const ROP6_CONSOLE_WRITE_APPLIERS = {
  1: ({ w, gs, goalTypes }) => gs.setGoalState?.(w.payload[2], 2, goalTypes[w.payload[2]] ?? 0),
  2: ({ w, gs }) => gs.setClearGoalState?.(w.payload[2], 2),
  3: ({ w, gs }) => gs.setEpiState?.(w.payload[1], 3, 0),
  4: ({ w, gs, tables }) => gs.setSwitchSummary?.(w.payload[2], tables.sheets.SET_18 ?? null),
  5: ({ w, gs, tables }) => rop6ApplyConsoleProfileWrite(gs, tables, w.payload[1]),
  6: rop6ApplyExtraWrite,
  7: rop6ApplyExtraWrite,
  8: rop6ApplyExtraWrite,
  9: ({ w, gs }) => gs.setChallengeCounter?.(w.payload[1], w.payload[2]),
  10: ({ w, gs }) => gs.setChallengeGrade?.(w.payload[1], Math.min(3, Math.max(0, w.payload[2]))),
  11: ({ w, gs }) => gs.setChallRewardable?.(w.payload[1], w.payload[2]),
  12: ({ w, gs }) => gs.setChallengeNewread?.(w.payload[1], w.payload[2]),
};

function rop6ApplyConsoleWrite(w, gs, tables, goalTypes, extraCounts) {
  // Writes 13/14 (A-slot SaveAData(3)/(5)) are persisted via net.serialize() below.
  ROP6_CONSOLE_WRITE_APPLIERS[w.write]?.({ w, gs, tables, goalTypes, extraCounts });
}

/**
 * [PG6-01] Console hooks delegating live snapshot construction, all 14
 * `@B 0x1e0904..0x1e1130` writes, server state commit (`curEp = -1`,
 * `lastClearEp = 23`, `discard = 1`), and V0..V7 `p2` counts through
 * `offline-server.js` (`setGuestSnapshot` / `applyClear` / `getStatus`).
 */
export function createRoP6ConsoleHooks({ net = null, gs = null, tables = null } = {}) {
  function applyClear(which) {
    const all = which === 'all';
    const n = all ? 6 : which;
    if (!all && (!Number.isInteger(n) || n < 1 || n > 6)) {
      return { ok: false, reason: 'exception', message: `clear ${String(which)} is not all|1..6` };
    }
    const built = rop6BuildGuestSnapshot(net, gs, tables);
    if (!built) {
      net?.server?.setGuestSnapshot?.(null);
      return { ok: false, reason: 'not-ready' };
    }
    net.server.setGuestSnapshot(built.snap);
    const res = net.server.applyClear(which);
    if (!res.ok) return res;
    for (const w of res.writes) rop6ApplyConsoleWrite(w, gs, tables, built.goalTypes, built.extraCounts);
    gs.netServer = net.serialize();
    return { ok: true, writes: res.writes };
  }
  function getStatus() {
    if (!net?.server) return { p1: { done6: 0, episode: 0, motion: 0, points: 0 }, p2: null };
    const built = rop6BuildGuestSnapshot(net, gs, tables);
    net.server.setGuestSnapshot(built ? built.snap : null);
    return net.server.getStatus();
  }
  return { applyClear, getStatus };
}
