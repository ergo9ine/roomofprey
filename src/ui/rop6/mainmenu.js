/** RoP6 (grey-city 2) MainMenu hub (gap G9): form 25, the post-title hub.
 *
 * NATIVE GROUND (main binary libmyst2.original.4a6c17d3.arm32, THUMB; all
 * addresses re-derived this round, nothing inherited from pack 5):
 * - Entry: title -> `MainMenuState::__CreateNextMenu @0x191f2d`
 *   (startFormType==1 -> EpisodeMenu::Create, else MainMenu::Create @0x191e6c)
 *   + menu BGM = SET_07 row 130 ("472" -> s472.mp3) via ChPlaySound @0x13dc94
 *   (@0x191f9c). `MainMenuState::Initialize @0x1921d9` only pings the review
 *   server (StartNetwork(0x2b)) — skipped offline.
 * - Form 25 blob `1_24.bin` (3,932 B; 105 controls / 55 named+registered):
 *   14 button sprites + 14 touch twins (all authored 0xc001 = hidden; the
 *   running view shows a twin exactly when its sprite shows — the twin
 *   follows the sprite through the appear linkage, ChangeState @0x1bc430
 *   hides the link during the transition and the appear-end re-shows it).
 *   Taps land on TWINS ONLY: the sprite touch-impl vtbl slot (+0x7c) holds
 *   the base stub `cflUiElement::ProcTouchEventImpl @0x10f328`
 *   (`movs r0,#0; bx lr`), so sprite-beyond-twin areas (episode/shop right
 *   halves) are provably dead.
 * - Member map: all 55 `cBaseFormMainMenu::OnConstruct @0x12d3f5` binds run
 *   in blob order into +0xa4..+0x17c contiguous (each `bl @0x113150` site +
 *   pc-relative name literal verified against the ELF bytes).
 * - Visibility (`MainMenu::__Init @0x1912ad`): the badge word [0x184] starts
 *   at 7; bit3/4/5 = IsExistValidItem of summary @0x1565e8 / character
 *   @0x181988 / collection @0x16714c; bit6/8 = server counts; each set bit
 *   Shows its button sprite + ChangeState(0), each clear bit Shows 0 (the
 *   else legs reuse r1=0 as the Show arg). Continue shows iff the save
 *   exists (fp = byte GS+0x3424f via GetLastSaveEpiNumAndClear @0x153474);
 *   event/collabo twins get explicit Shows matching their sprites.
 * - Six buttons arm [0x188] + `__Disappear @0x190c59`, routed by
 *   `OnSpriteEnd_CheckClose @0x190fd9` (table @0x19100c, [0x188]-1):
 *   1->OptionMenu::Create(0,0) @0x17b8f0, 2->EpisodeMenu::Create([0x2dc])
 *   @0x189e30, 3->ShopMenu::Create(0,0,0) @0x175f0c (shop.js screen),
 *   4->SummaryMenu::Create
 *   @0x157aa4, 5->CharacterMenu::Create(0,0) @0x185b04,
 *   6->CollectionMenu::Create @0x16b064, 8->continue leg @0x19102c
 *   (StartGame(0,0,s16[GS+6],-1) @0x177784 + Load). Value 7 is a silent
 *   no-op (entry -31 -> exit @0x190fec); no button arms it.
 * - Direct Creates (all gated [0x2e8]==0, busy byte, ctor 0 @0x190b8a):
 *   EventBtn @0x190219 -> EventPopupMenu::Create @0x1867e0;
 *   InviteBtn @0x190229 -> RecommendMenu::Create @0x1725e8 (local form 37;
 *   [p6-EB step 2] only the SNS/Kakao share twins stay server-fed);
 *   PointBuyBtn @0x1904b5 -> CashShopMenu::Create @0x180968 (cashshop.js
 *   screen, T27/T28 free mint); PostBoxBtn @0x1904d1 -> PostboxMenu::Create
 *   @0x16d07c (postbox.js screen, T38 gift_count 0);
 *   MistTheaterBtn @0x1906d9 -> ShowPopup_OnlyText @0x18f980 (SET_07 rows
 *   205/206, local text); CollaboBtn @0x190461 -> cflSystem external lane
 *   @0x1ed42c (server URL); PurchaseRestoreBtn @0x19048d -> IAP billing
 *   @0x1d1980/@0x1d1ab0 (hidden offline: IsExistTransactionData @0x1d193c).
 * - Continue voice gate: ItemPriceInfo (server; offline NULL -> arm 8) then
 *   `IsExistDownloadbleData @0x16e570` (SOUND rows tagged epi, u32@+8, vs
 *   IsExistDataFile @0x19ca0c). Measured: all 473 un-staged voice files
 *   carry tag -1, so the gate is 0 for every epi 0..5 offline — the popup
 *   leg (SET_07 rows 126/127, callbacks @0x190eb5/@0x190ead) is modelled
 *   but unreachable with staged audio.
 * - Content: BG = SetSprite(SET_15[epi]+8) via MainMenuState::SetBGSprite
 *   @0x191239 (epi-0 fallback without a save); continue sprite =
 *   SetSprite(s16[SET_15+4]) @0x1917bc; continue text = sprintf("%d\uBD80
 *   \uC9C4\uD589\uC911 | %s", epi+1, date) (fmt SET_07 row 76; date fmt
 *   "%.2d.%.2d.%.2d %s %.2d:%.2d" @0x7b23f8); rate = "%d%%" @0x7b23f0 =
 *   idiv(100*owned,total) with sub-1% clamped to 1% when owned>0
 *   (@0x19163a-@0x19164a vs @0x1918f4).
 *
 * Pure: no canvas, no DOM. Paint lives in `src/render/rop6/mainmenu-paint.js`.
 * Record: `.analysis/rop6/audit/CI-mainmenu.md`.
 * @module ui/rop6/mainmenu
 */
import { parseRoP6Form } from './forms.js';
import { rop6UiFormElements } from './binder.js';
import { formHitAt } from './hittest.js';
import { rop6AdjustFormTree, rop6CloneFormAdjusted } from './summary.js'; // [p6-VPF] F1: the hub taps/paints ANCHORED rects
import { getRoP6Text } from '../../game/rop6/tables.js';

/** Hub form id (blob 1_24.bin, 3,932 B). */
export const ROP6_MAINMENU_FORM = 25;

/** CheckClose arm -> target (jump table @0x19100c, `[0x188]-1`, 8 legs).
 *  Arm 7 is the silent no-op @0x191024. */
export const ROP6_MAINMENU_ARMS = Object.freeze({
  1: Object.freeze({ screen: 'options', create: 0x17b8f0, site: 0x1910b6 }),
  2: Object.freeze({ screen: 'episode', create: 0x189e30, site: 0x1910ac }),
  3: Object.freeze({ screen: 'shop', create: 0x175f0c, site: 0x1910a2 }),
  4: Object.freeze({ screen: 'summary', create: 0x157aa4, site: 0x191096 }),
  5: Object.freeze({ screen: 'character', create: 0x185b04, site: 0x19108e }),
  6: Object.freeze({ screen: 'collection', create: 0x16b064, site: 0x191084 }),
  8: Object.freeze({ screen: 'continue', create: 0x177784, site: 0x19102c }),
});

/** SET_07 (stride 4) rows the hub reads (all pool-offset strings). */
export const ROP6_MAINMENU_SET07 = Object.freeze({
  contFmt: 76, // +0x130 "%d\uBD80 \uC9C4\uD589\uC911 | %s" @0x19173c
  voiceTitle: 126, // +0x1f8 @0x190faa
  voiceBody: 127, // +0x1fc @0x190f9c
  bgm: 130, // +0x208 "472" @0x191f60 -> ChPlaySound @0x13dc94 @0x191f9c
  webEpi: 140, // +0x230 "epi_%d.png" @0x191972
  webShop: 141, // +0x234 "shop_%d.png" @0x19194c
  webMovie: 142, // +0x238 "movie_%d.png" @0x191926
  theaterTitle: 205, // +0x334 @0x1906fa
  theaterBody: 206, // +0x338 @0x1906ec
});

/** Hub entry BGM (CreateNextMenu @0x191f9c; row pinned in tests). */
export const ROP6_MAINMENU_BGM = Object.freeze({ id: 472, file: 's472.mp3' });

/** Text colours (movw/movt pairs in the OnDraw bodies). */
export const ROP6_MAINMENU_TEXT_COLORS = Object.freeze({
  rate: 0xff808082, // @0x1905a0-@0x1905a8, size 20 @0x1905c2
  contMain: 0xff747475, // @0x190a26-@0x190a2c
  contShadow: 0xff232327, // @0x190a0a-@0x190a10
});

/** Content rects (AUTHORED binder runtime rects; the DEVICE draws/taps
 *  the ANCHORED cascade output — [p6-VPF] F1: MainMenu runs the base
 *  OnResize (THEATER _ZTV8MainMenu @0x9e2dd8 slot +0x9c = 0x243f9d =
 *  cflUiForm::OnResize @0x243f9c), whose OnParentResize pass re-anchors
 *  every panel (fnUiAdjustAreaByAnchor @0x23e0b4) and writes back via
 *  Anchor2 @0x23e334, so hit-test sees anchored rects. The authored
 *  layout overlaps (postbox (0,0) over option (0,0)); the anchored layout
 *  is clean (14/14 pairwise disjoint — proven in the VPF1 record). The
 *  old "authored ARE runtime" note (AV15 N1) is retired for this form.
 *  Blob offsets are the control's own offset in 1_24.bin; the mount
 *  exposes the anchored rects as hub.anchoredByName/anchoredContent. */
export const ROP6_MAINMENU_CONTENT = Object.freeze({
  bg: Object.freeze({ name: 'm_pnlBGArea', blob: 92, rect: Object.freeze({ x: 0, y: 0, w: 1281, h: 769 }) }),
  pointText: Object.freeze({ name: 'm_pnlPointArea', blob: 2548, rect: Object.freeze({ x: 380, y: -22, w: 114, h: 24 }) }),
  rateText: Object.freeze({ name: 'm_pnlComplateRateBG', blob: 2748, rect: Object.freeze({ x: 171, y: -28, w: 119, h: 35 }) }),
  contSpr: Object.freeze({ name: 'm_pnlContinueInfoSprArea', blob: 2780, rect: Object.freeze({ x: 15, y: 0, w: 431, h: 126 }) }),
  contText: Object.freeze({ name: 'm_pnlContinueInfoTextArea', blob: 2812, rect: Object.freeze({ x: 25, y: 120, w: 769, h: 41 }) }),
  banners: Object.freeze([
    Object.freeze({ idx: 0, name: 'm_pnlEpisodeSelectBanner', member: 0xac, blob: 208, rect: Object.freeze({ x: 20, y: 228, w: 454, h: 224 }) }),
    Object.freeze({ idx: 1, name: 'm_pnlShopBanner', member: 0xb8, blob: 408, rect: Object.freeze({ x: 20, y: 460, w: 454, h: 224 }) }),
    Object.freeze({ idx: 2, name: 'm_pnlMistTheaterBanner', member: 0xf0, blob: 1684, rect: Object.freeze({ x: 25, y: 397, w: 552, h: 99 }) }),
  ]),
  badges: Object.freeze({
    // UpdateCnt triples (1/2/3-digit frames) + their count sources.
    character: Object.freeze({ at: 0x18c, src: 0x181928, frames: Object.freeze([1048, 1144, 1240]) }),
    collection: Object.freeze({ at: 0x1a8, src: 0x16704c, frames: Object.freeze([1460, 1556, 1652]) }),
    postbox: Object.freeze({ at: 0x1c4, src: 'server+0x330', frames: Object.freeze([2240, 2336, 2432]) }),
    event: Object.freeze({ at: 0x208, src: 'const-0', frames: Object.freeze([3116, 3212, 3308]) }),
  }),
});

/** The 14 hub buttons in blob order. `rect` = the AUTHORED touch twin
 *  (pinned to the blob bytes by the unit test; the ONLY tap surface —
 *  bare-sprite taps run the base stub @0x10f328 and die). The DEVICE taps
 *  the ANCHORED twin ([p6-VPF] F1: hub.anchoredByName, via the OnResize
 *  cascade; e.g. postbox (0,0,212,72) -> (0,696,212,72),
 *  character (207,500,185,184) -> (888,499,185,184)).
 *  `frames` = the sprite tail's 4 (set, img) state entries verbatim.
 *  `gate` names the visibility input (see mountRoP6MainMenuHub opts). */
export const ROP6_MAINMENU_BUTTONS = Object.freeze([
  Object.freeze({ key: 'option', cell: 'm_pnlTouch_OptionBtn', blob: 3484, rect: Object.freeze({ x: 0, y: 0, w: 116, h: 116 }), member: 0xa8, sprite: 'm_sgOptionBtn', set: 242, frames: Object.freeze([1, 0, 2, 3]), arm: 1, gate: 'always', site: 0x190f39 }),
  Object.freeze({ key: 'episode', cell: 'm_pnlTouch_EpisodeSelectBtn', blob: 3516, rect: Object.freeze({ x: 20, y: 228, w: 454, h: 224 }), member: 0xb0, sprite: 'm_sgEpisodeSelectBtn', set: 232, frames: Object.freeze([1, 0, 2, 3]), arm: 2, gate: 'always', site: 0x190f25 }),
  Object.freeze({ key: 'shop', cell: 'm_pnlTouch_ShopBtn', blob: 3548, rect: Object.freeze({ x: 20, y: 460, w: 454, h: 224 }), member: 0xbc, sprite: 'm_sgShopBtn', set: 233, frames: Object.freeze([1, 0, 2, 3]), arm: 3, gate: 'always', site: 0x190f11 }),
  Object.freeze({ key: 'restore', cell: 'm_pnlTouch_PurchaseRestoreBtn', blob: 3580, rect: Object.freeze({ x: 24, y: 322, w: 555, h: 70 }), member: 0xc4, sprite: 'm_sgPurchaseRestoreBtn', set: 676, frames: Object.freeze([1, 0, 2, 3]), arm: 0, gate: 'restore', site: 0x19048d, server: true }),
  Object.freeze({ key: 'summary', cell: 'm_pnlTouch_SummaryBtn', blob: 3612, rect: Object.freeze({ x: 396, y: 500, w: 185, h: 184 }), member: 0xcc, sprite: 'm_sgSummaryBtn', set: 238, frames: Object.freeze([1, 0, 2, 3]), arm: 4, gate: 'summaryValid', site: 0x190efd }),
  Object.freeze({ key: 'character', cell: 'm_pnlTouch_CharacterBtn', blob: 3644, rect: Object.freeze({ x: 207, y: 500, w: 185, h: 184 }), member: 0xd0, sprite: 'm_sgCharacterBtn', set: 239, frames: Object.freeze([1, 0, 2, 3]), arm: 5, gate: 'characterValid', site: 0x190ee9 }),
  Object.freeze({ key: 'collection', cell: 'm_pnlTouch_CollectionBtn', blob: 3676, rect: Object.freeze({ x: 20, y: 500, w: 185, h: 184 }), member: 0xe0, sprite: 'm_sgCollectionBtn', set: 240, frames: Object.freeze([1, 0, 2, 3]), arm: 6, gate: 'collectionValid', site: 0x190ed5 }),
  Object.freeze({ key: 'theater', cell: 'm_pnlTouch_MistTheaterBtn', blob: 3708, rect: Object.freeze({ x: 25, y: 397, w: 552, h: 99 }), member: 0xf4, sprite: 'm_sgMistTheaterBtn', set: 234, frames: Object.freeze([1, 0, 2, 3]), arm: 0, gate: 'mistCount', site: 0x1906d9, popup: true }),
  Object.freeze({ key: 'invite', cell: 'm_pnlTouch_InviteBtn', blob: 3740, rect: Object.freeze({ x: 212, y: 0, w: 202, h: 72 }), member: 0x100, sprite: 'm_sgInviteBtn', set: 236, frames: Object.freeze([1, 0, 2, 3]), arm: 0, gate: 'inviteCount', site: 0x190229, server: true }),
  Object.freeze({ key: 'postbox', cell: 'm_pnlTouch_PostBoxBtn', blob: 3772, rect: Object.freeze({ x: 0, y: 0, w: 212, h: 72 }), member: 0x104, sprite: 'm_sgPostBoxBtn', set: 237, frames: Object.freeze([1, 0, 2, 3]), arm: 0, gate: 'always', site: 0x1904d1 }),
  Object.freeze({ key: 'pointbuy', cell: 'm_pnlTouch_PointBuyBtn', blob: 3804, rect: Object.freeze({ x: 312, y: 0, w: 223, h: 72 }), member: 0x11c, sprite: 'm_sgPointBuyBtn', set: 235, frames: Object.freeze([7, 6, 8, 9]), arm: 0, gate: 'always', site: 0x1904b5 }),
  Object.freeze({ key: 'continue', cell: 'm_pnlTouch_ContinueBtn', blob: 3836, rect: Object.freeze({ x: 0, y: 151, w: 262, h: 88 }), member: 0x130, sprite: 'm_sgContinueBtn', set: 241, frames: Object.freeze([1, 0, 2, 3]), arm: 8, gate: 'hasSave', site: 0x190f4c }),
  Object.freeze({ key: 'event', cell: 'm_pnlTouch_EventBtn', blob: 3868, rect: Object.freeze({ x: 6, y: 143, w: 199, h: 79 }), member: 0x134, sprite: 'm_sgEventBtn', set: 718, frames: Object.freeze([1, 0, 2, 3]), arm: 0, gate: 'eventCount', site: 0x190219, event: true }),
  Object.freeze({ key: 'collabo', cell: 'm_pnlTouch_CollaboBtn', blob: 3900, rect: Object.freeze({ x: 476, y: 0, w: 229, h: 72 }), member: 0x144, sprite: 'm_sgCollaboBtn', set: 235, frames: Object.freeze([14, 13, 15, 16]), arm: 0, gate: 'collaboUrl', site: 0x190461, server: true }),
]);

/** Named refusals (each yields a `mainmenu-refused` intent, never throws). */
export const ROP6_MAINMENU_REFUSALS = Object.freeze([
  // [p6-CI round 10] the shop/postbox/pointbuy rows are GONE (were
  // mainmenu-shop-server/-postbox-server/-pointbuy-server): under the bridge
  // premise these are shipped screens (shop.js/cashshop.js/postbox.js on
  // T21/T27/T28/T38-40). Indices below shift down three from here.
  // [p6-EB step 2] the invite row is GONE (was mainmenu-invite-server):
  // InviteBtn @0x190229 opens form 37 locally ([0x2e8]==0 -> Create @0x1725e8
  // @0x190230; the bridge serves referral/submit + the coupon URL); only the
  // form-37 SNS/Kakao twins stay refused (recommend-sns-linkN in coupon.js:
  // cKakaoAccessor @0x1cfd85 + KakaoCB_Succeeded @0x17189d). Indices below
  // shift down one from here.
  Object.freeze({ name: 'mainmenu-restore-billing', cite: 'IAPRestoreEngine::GetInstance @0x1d1980 + IAPSaveCheck @0x1d1ab0 @0x19049c-@0x1904a8; hidden while IsExistTransactionData @0x1d193c == 0' }),
  Object.freeze({ name: 'mainmenu-collabo-external', cite: 'cflSystem::GetInstance @0x1ed42c + vtbl+0x3c @0x190478-@0x190484; needs the server URL string [0x2e4] (empty offline @0x191834-@0x19184e)' }),
  Object.freeze({ name: 'mainmenu-voice-download-server', cite: 'VoiceDownloadForm::Create @0x16f654 @0x190eca (popup YES leg); voice payload has no offline bytes (BD §3.4)' }),
  Object.freeze({ name: 'mainmenu-itemprice-server', cite: 'ItemPriceInfo::GetEpisodeInfoByEpiIdx @0x14fbe0 store is server-fed; offline NULL -> the continue handler arms 8 @0x190f72' }),
  Object.freeze({ name: 'mainmenu-rate-zero-total', cite: 'idiv(100*owned,total) @0x770818 @0x19163e; total<=0 is unproven on-device (getters return positive counts) — port renders "0%"' }),
  Object.freeze({ name: 'mainmenu-close-value-7', cite: 'CheckClose entry 7 = silent no-op @0x191024; no arming site (BD §6)' }),
]);

const SHOWN_BIT15 = 0x8000;

// [p6-HUB] G2: gate truth, re-derived on THEATER (HUB1 §2):
// MainMenu::__Init @0x1e2fc5 builds [this+0x184] from 7 + bit3/4/5 (the
// IsExistValidItem trio @0x1e2fe8-301a) + bit6/8 (server words +0x334/+0x338
// @0x1e302a-46); members +0xcc/+0xd0/+0xe0 gate on bit3/4/5 (@0x1e30ac-f8),
// +0xf4/+0x100 on bit6/8 (@0x1e3112-3c), +0x134 (event) on
// [ServerData+0x384] > 0 @0x1e3216-24 — server-JSON-fed ONLY
// (SetEventBannerCnt @0x19fa49 <- IsResponseIsJson @0x1eba76; init 0
// @0x19f9c0-9c4), offline shut -> rop6-hub-event-server.
function gateOn(button, flags) {
  switch (button.gate) {
    case 'always': return true;
    case 'summaryValid': return flags.summaryValid === true;
    case 'characterValid': return flags.characterValid === true;
    case 'collectionValid': return flags.collectionValid === true;
    case 'hasSave': return flags.hasSave === true;
    case 'mistCount': return Number(flags.mistCount) > 0;
    case 'inviteCount': return Number(flags.inviteCount) > 0;
    case 'eventCount': return Number(flags.eventCount) > 0;
    case 'collaboUrl': return typeof flags.collaboUrl === 'string' && flags.collaboUrl.length > 0;
    case 'restore': return flags.restorePending === true;
    default: return false;
  }
}

/** Completion rate text: idiv(100*owned,total) (`__aeabi_idiv` @0x770818,
 *  SIGNED per round-4) with the device's sub-1% clamp — owned>0 but
 *  truncated rate<=0 renders "1%" (@0x1918f4-@0x1918fa), owned<=0 "0%". */
export function roP6MainMenuRate(owned, total) {
  const o = Math.trunc(owned);
  const t = Math.trunc(total);
  if (!(t > 0)) return { text: '0%', owned: o, total: t, note: 'mainmenu-rate-zero-total' };
  const q = Math.trunc((100 * o) / t); // idiv truncates toward zero
  if (q <= 0) return { text: o > 0 ? '1%' : '0%', owned: o, total: t, clamped: o > 0 };
  return { text: `${q}%`, owned: o, total: t };
}

/** Continue line: sprintf(SET_07 row 76, epi+1, stamp) (@0x19173c-@0x19174e).
 *  `stamp` is the host-formatted save date ("%.2d.%.2d.%.2d %s %.2d:%.2d"
 *  @0x7b23f8); empty when the save keeps no timestamp (port envelope). */
export function roP6MainMenuContinueText(tables, epi, stamp = '') {
  const s7 = tables.sheets.SET_07;
  const dv = new DataView(s7.rows.buffer, s7.rows.byteOffset, s7.rows.byteLength);
  const fmt = getRoP6Text(tables, dv.getUint32(ROP6_MAINMENU_SET07.contFmt * s7.stride, true));
  return fmt.replace('%d', String(epi + 1)).replace('%s', String(stamp));
}

/** The voice gate `IsExistDownloadbleData(epi) @0x16e570`: 1 iff a SOUND
 *  row tagged epi (u32@+8; epi>=0) — or any non-(-1) row when epi<0 —
 *  names a file `audioHas` reports missing. `audioHas(name)` answers for
 *  the port's data dir (default: everything staged — measured 0 misses
 *  for tags 0..5, so the gate is 0 for every episode offline). */
export function roP6MainMenuVoiceMissing(tables, epi, audioHas = () => true) {
  const s1 = tables.sheets.SET_01;
  const s2 = tables.sheets.SET_02;
  const dv = new DataView(s1.rows.buffer, s1.rows.byteOffset, s1.rows.byteLength);
  const nv = new DataView(s2.rows.buffer, s2.rows.byteOffset, s2.rows.byteLength);
  const wantAll = !(epi >= 0);
  for (let i = 0; i < s1.count; i += 1) {
    const tag = dv.getInt32(i * s1.stride + 8, true);
    const hit = wantAll ? tag !== -1 : tag === epi;
    if (!hit) continue;
    const name = getRoP6Text(tables, nv.getUint32(i * s2.stride, true));
    let has = false;
    try {
      has = audioHas(name) === true;
    } catch {
      has = false; // a throwing probe counts as missing (never crashes)
    }
    if (!has) return 1; // cbz r0 -> return 1 @0x16e5da-@0x16e5e6
  }
  return 0;
}

function set07String(tables, row) {
  const s7 = tables.sheets.SET_07;
  const dv = new DataView(s7.rows.buffer, s7.rows.byteOffset, s7.rows.byteLength);
  return getRoP6Text(tables, dv.getUint32(row * s7.stride, true));
}

/**
 * Mount the MainMenu hub (form 25) with device-exact visibility + taps.
 *
 * @param {Uint8Array} formBytes — 1_24.bin bytes.
 * @param {Uint8Array} infoBytes — gameui 0.bin bytes (the name pool).
 * @param {object} [opts]
 * @param {object} [opts.tables] — parsed xlsx (needed for strings/sets).
 * @param {{epi:number,stamp?:string}|null} [opts.save] — last-save record
 *   (epi = u32 GS+0x34250, exists = byte GS+0x3424f @0x153474); null/undefined
 *   = fresh device (BG falls back to episode 0 @0x1918e8, continue hidden).
 * @param {boolean} [opts.summaryValid] — SummaryMenu::IsExistVaildItem @0x1565e8.
 * @param {boolean} [opts.characterValid] — CharacterMenu::IsExistValidItem @0x181988.
 * @param {boolean} [opts.collectionValid] — CollectionMenu::IsExistValidItem @0x16714c.
 * @param {number} [opts.charNew] — CharacterMenu::GetNewItemCount @0x181928 (badge).
 * @param {number} [opts.collNew] — CollectionMenu::GetNewItemCount @0x16704c (badge).
 * @param {boolean} [opts.busy] — the [0x2e8] gate (any overlay open; device
 *   handlers cbnz-exit with no effect — taps yield no intents).
 * @param {function} [opts.audioHas] — staged-audio probe for the voice gate.
 * @param {function} [opts.episodeInfo] — (epi) -> {type}|null (the
 *   ItemPriceInfo server store @0x14fbe0; default null = offline).
 * @param {object} [opts.server] — {mist, invite, events, collabo} server
 *   counts/URL (default all absent = offline). The host feeds these from
 *   the T5 lobby/status fields (theatre_onoff -> mist, recommend_onoff ->
 *   invite, eventnoti_badge -> events; the bridge serves 0/0/0); the postbox
 *   badge (post_count) and point area (server cash) ride the paint counts.
 *
 * Intents (the app host routes them — hunk in CI-mainmenu.md):
 * mainmenu-open {screen, arm}, mainmenu-continue {epiNum},
 * mainmenu-popup {kind: onlytext|voice-ask, title, body},
 * mainmenu-event {}, mainmenu-refused {name}.
 */
export function mountRoP6MainMenuHub(formBytes, infoBytes, opts = {}) {
  let form;
  try {
    form = parseRoP6Form(formBytes, { formIndex: ROP6_MAINMENU_FORM - 1 });
  } catch (err) {
    return { refusal: `rop6-mainmenu-bad-blob (form 25: ${err?.message ?? err})` };
  }
  let elements;
  try {
    elements = rop6UiFormElements(formBytes, infoBytes, form);
  } catch (err) {
    return { refusal: `rop6-mainmenu-bad-names (form 25: ${err?.message ?? err})` };
  }
  const byName = new Map();
  for (const el of elements) byName.set(el.name, el);
  for (const b of ROP6_MAINMENU_BUTTONS) {
    if (!byName.has(b.cell)) {
      return { refusal: `rop6-mainmenu-cell-absent:${b.cell} (form 25 @${b.blob})` };
    }
  }
  // [p6-VPF] F1: the device's OnResize cascade (base cflUiForm::OnResize
  // @0x243f9c via the MainMenu vtable slot +0x9c) re-anchors every panel
  // and writes back (Anchor2 @0x23e334) — taps AND paint use the anchored
  // rects, never the folded authored ones.
  let adj;
  let formAdj;
  try {
    adj = rop6AdjustFormTree(form, formBytes);
    formAdj = rop6CloneFormAdjusted(form, adj);
  } catch (err) {
    return { refusal: `rop6-mainmenu-anchor-refused (form 25: ${err?.message ?? err})` };
  }
  const anchoredByName = new Map();
  for (const el of elements) {
    const a = adj.get(el.offset);
    if (a) anchoredByName.set(el.name, { x: a.x, y: a.y, w: a.w, h: a.h });
  }
  const tables = opts.tables ?? null;
  const save = opts.save ?? null;
  const hasSave = !!save && Number.isInteger(save.epi) && save.epi >= 0;
  const saveEpi = hasSave ? save.epi : -1;
  const flags = {
    summaryValid: opts.summaryValid === true,
    characterValid: opts.characterValid === true,
    collectionValid: opts.collectionValid === true,
    hasSave,
    mistCount: Number(opts.server?.mist ?? 0),
    inviteCount: Number(opts.server?.invite ?? 0),
    eventCount: Number(opts.server?.events ?? 0),
    collaboUrl: typeof opts.server?.collabo === 'string' ? opts.server.collabo : '',
    restorePending: opts.server?.restore === true,
  };
  const visible = new Set();
  for (const b of ROP6_MAINMENU_BUTTONS) {
    if (gateOn(b, flags)) visible.add(b.cell);
  }
  const shownOffsets = new Set(
    [...visible].map((name) => byName.get(name).offset),
  );
  const idWordOf = (control) => ((control.idWord >>> 0) & (shownOffsets.has(control.offset) ? ~SHOWN_BIT15 : 0xffffffff)) >>> 0;
  const audioHas = typeof opts.audioHas === 'function' ? opts.audioHas : () => true;
  const episodeInfo = typeof opts.episodeInfo === 'function' ? opts.episodeInfo : () => null;
  const busy = opts.busy === true;

  const hub = {
    formId: ROP6_MAINMENU_FORM,
    form,
    elements,
    byName,
    /** [p6-VPF] F1: the OnResize-anchored form (device tap/draw geometry). */
    formAdj,
    adj,
    anchoredByName,
    /** Visible touch cells (device running view; blob order). */
    visible: [...visible],
    /** Visibility inputs (echoed for the paint lane + tests). */
    flags: { ...flags },
    saveEpi,
    busy,

    /** Episode driving BG/continue art: save epi, else 0 (@0x1918e8). */
    bgEpi() {
      return saveEpi >= 0 ? saveEpi : 0;
    },
    /** BG + continue sprite set ids (SET_15 u32@+8 / s16@+4). */
    artSets() {
      if (!tables) return { refusal: 'rop6-mainmenu-no-tables (artSets needs xlsx)' };
      const s15 = tables.sheets.SET_15;
      const dv = new DataView(s15.rows.buffer, s15.rows.byteOffset, s15.rows.byteLength);
      const epi = hub.bgEpi();
      const row = epi >= 0 && epi < s15.count ? epi : 0;
      const base = row * s15.stride;
      return { epi: row, bg: dv.getUint32(base + 8, true), contSpr: dv.getInt16(base + 4, true) };
    },
    /** Continue line ([0x2d0]) or null without a save. */
    continueText() {
      if (!hasSave || !tables) return null;
      return roP6MainMenuContinueText(tables, saveEpi, save.stamp ?? '');
    },
    /** Completion line ([0x2cc]); counts come from the collection lane. */
    rateText(owned, total) {
      return roP6MainMenuRate(owned, total).text;
    },
    /** Voice gate for an episode (0 offline with staged audio). */
    voiceGate(epi) {
      if (!tables) return 0;
      return roP6MainMenuVoiceMissing(tables, epi, audioHas);
    },

    /** One completed tap: the topmost VISIBLE twin (formHitAt z over the
     *  ANCHORED form — [p6-VPF] F1), then the device's intent for its
     *  button. Hidden buttons are untappable. */
    tap(x, y) {
      const px = Math.trunc(x);
      const py = Math.trunc(y);
      let hit;
      try {
        hit = formHitAt(formAdj, px, py, { idWordOf });
      } catch (err) {
        return { hit: null, intents: [], refusal: `rop6-mainmenu-hit-threw (${err?.message ?? err})` };
      }
      if (!hit || !hit.control) return { hit: null, intents: [] };
      const found = elements.find((el) => el.offset === hit.control.offset);
      if (!found) return { hit: null, intents: [] };
      // H-AS7a: a bit15-hidden twin never wins (Touchable @0x10f2f4 =
      // ([el+0x14]&0x1c000)==0x4000; Show(a1) @0x1b9502-12 sets/clears the
      // bit; ProcTouchEvent @0x1b831e-22 takes the children-only path for a
      // hidden element, so the tap falls through to the twin behind -- the
      // idWordOf gate above already models the fall-through, this re-check
      // keeps the rule explicit at the intent edge).
      if (!visible.has(found.name)) {
        const btn = ROP6_MAINMENU_BUTTONS.find((b) => b.cell === found.name);
        if (btn) return { hit: null, intents: [] };
      }
      const button = ROP6_MAINMENU_BUTTONS.find((b) => b.cell === found.name);
      const anchRect = anchoredByName.get(found.name); // [p6-VPF] F1: report device geometry
      if (!button) return { hit: found.name, rect: anchRect ? { ...anchRect } : { ...found.rect }, intents: [] };
      const out = { hit: found.name, rect: anchRect ? { ...anchRect } : { ...found.rect }, button: button.key, intents: [] };
      if (busy) {
        out.busy = true; // [0x2e8]!=0: every handler cbnz-exits @0x19021e etc.
        return out;
      }
      out.intents = hub.intentsFor(button.key);
      return out;
    },

    /** The device's intents for a button key (no geometry). */
    intentsFor(key) {
      const button = ROP6_MAINMENU_BUTTONS.find((b) => b.key === key);
      if (!button) return [];
      if (!visible.has(button.cell)) return [];
      switch (button.key) {
        case 'option':
        case 'episode':
        case 'shop':
        case 'summary':
        case 'character':
        case 'collection': {
          const arm = ROP6_MAINMENU_ARMS[button.arm];
          const intent = { type: 'mainmenu-open', screen: arm.screen, arm: button.arm, cite: `arm ${button.arm} @${arm.site.toString(16)} -> Create @${arm.create.toString(16)}` };
          if (button.key === 'episode') intent.epi = saveEpi; // Create([0x2dc]) @0x1910a8
          return [intent];
        }
        case 'continue': {
          // ItemPriceInfo NULL/type!=1 -> arm 8 (@0x190f72-@0x190f80); type 1
          // -> voice check (@0x190f86-@0x190f90); missing voices -> popup.
          let info = null;
          try {
            info = episodeInfo(saveEpi);
          } catch {
            info = null;
          }
          if (info && info.type === 1 && tables && hub.voiceGate(saveEpi) === 1) {
            return [{
              type: 'mainmenu-popup',
              kind: 'voice-ask',
              title: set07String(tables, ROP6_MAINMENU_SET07.voiceTitle),
              body: set07String(tables, ROP6_MAINMENU_SET07.voiceBody),
              cite: 'ShowPopup_OnlyText @0x18f980 @0x190fc4 (answer via answerVoiceAsk)',
            }];
          }
          return [{
            type: 'mainmenu-continue',
            epiNum: saveEpi,
            cite: 'mode 8 @0x19102c -> StartGame(0,0,s16[GS+6],-1) @0x177784 -> Load @0x177808',
          }];
        }
        case 'theater': {
          if (!tables) return [{ type: 'mainmenu-refused', name: 'mainmenu-no-tables-theater', cite: 'SET_07 rows 205/206 @0x1906ec-@0x1906fa' }];
          return [{
            type: 'mainmenu-popup',
            kind: 'onlytext',
            title: set07String(tables, ROP6_MAINMENU_SET07.theaterTitle),
            body: set07String(tables, ROP6_MAINMENU_SET07.theaterBody),
            cite: 'ShowPopup_OnlyText @0x18f980 @0x19070e (the D-theater seam)',
          }];
        }
        case 'event':
          return [{ type: 'mainmenu-event', cite: 'EventPopupMenu::Create @0x1867e0 @0x190220 (offline: P6-CF empty state)' }];
        case 'postbox':
          // Direct Create, no arm: PostBoxBtn @0x1904d1 -> Create @0x16d07c
          // @0x1904de (postbox.js screen on T38).
          return [{ type: 'mainmenu-open', screen: 'postbox', arm: 0, cite: 'm_sgPostBoxBtn @0x1904d1 -> PostboxMenu::Create @0x16d07c direct' }];
        case 'pointbuy':
          // Direct Create, no arm: PointBuyBtn @0x1904b5 -> Create @0x180968
          // @0x1904c2 (cashshop.js screen on T27/T28 free mint).
          return [{ type: 'mainmenu-open', screen: 'cashshop', arm: 0, cite: 'm_sgPointBuyBtn @0x1904b5 -> CashShopMenu::Create @0x180968 direct' }];
        case 'invite':
          // [p6-EB step 2] direct Create, no arm (the [0x2e8] busy gate is
          // the tap() guard above, like the other direct Creates).
          return [{ type: 'mainmenu-open', screen: 'recommend', arm: 0, cite: 'm_sgInviteBtn @0x190229 -> RecommendMenu::Create @0x1725e8 direct (form 37: r1=0x25 @0x172604)' }];
        case 'restore':
          return [{ type: 'mainmenu-refused', name: 'mainmenu-restore-billing', cite: ROP6_MAINMENU_REFUSALS[0].cite }];
        case 'collabo':
          return [{ type: 'mainmenu-refused', name: 'mainmenu-collabo-external', cite: ROP6_MAINMENU_REFUSALS[1].cite }];
        default:
          return [];
      }
    },

    /** Answer the continue voice-ask popup (PopupCB_ChooseVoiceDownload
     *  @0x190eb5: YES -> VoiceDownloadForm::Create @0x16f654 (server);
     *  NO -> __Disappear(8) = continue). */
    answerVoiceAsk(yes) {
      if (yes) {
        return [{ type: 'mainmenu-refused', name: 'mainmenu-voice-download-server', cite: ROP6_MAINMENU_REFUSALS[2].cite }];
      }
      return [{
        type: 'mainmenu-continue',
        epiNum: saveEpi,
        cite: 'PopupCB_ChooseVoiceDownload NO leg -> __Disappear(8) @0x190eba',
      }];
    },
  };
  return hub;
}
