/** RoP5 shared UI overlay painters: TalkBox/NamePlate/TalkS chrome (`P5-5`) and
 *  router/modal form-stack canvas rendering (`P5-4`).
 *
 * Pure planning + canvas 2D painting over canonical 960x640 design space.
 * Missing sprite sets or drawables silent-skip (matching `cGameSprite::Draw`
 * @0x192aac), and mock contexts without text/rect primitives degrade cleanly.
 *
 * @module render/rop5/form-paint
 */
import { getRoP5Text } from '../core/tables.js';
import { formatGameOverText } from '../ui/gameover.js';
import {
  isRoP5TypingEnd, printAnchorFor, printTextBox, ROP5_PRINT_MARGIN, ROP5_TALK_BUTTONS, rop5TalkButtonRect,
  typewriterLineClip,
} from '../ui/dialogue.js';
import { ROP5_SAVE_POPUP_TEXT_ROWS, rop5RouteLayout } from '../ui/screens.js';
import {
  ROP5_FONT_SLOTS,
  measureRop5Text,
  paintRop5TextBlock,
  wrapRop5TextLines,
} from './typography.js';
import { paintRoP5Scene, resolveRoP5MarkerSprite } from './scene.js';
import { createRop5TreePainter } from './tree-painter.js';
import { createAsyncFormPrefetchGate } from '../../../platform/ui-stack/prefetch-gate.js';
import {
  ROP5_FORM13_HYDRATION,
  ROP5_FORM4_HYDRATION,
  ROP5_GAMEMENU_REQUIRED_SETS,
  ROP5_SYSTEMMENU_REQUIRED_SETS,
  paintRoP5GameMenu,
  paintRoP5SystemMenu,
} from './gamemenu-paint.js';
import {
  ROP5_FORM14_HYDRATION,
  ROP5_OPTIONS_REQUIRED_SETS,
  paintRoP5Options,
  rop5OptionsActiveRegs,
} from './options-paint.js';
import {
  ROP5_FORM43_HYDRATION,
  ROP5_ROUTE_REQUIRED_SETS,
  paintRoP5RouteMap,
} from './route-paint.js';
import {
  ROP5_FORM28_HYDRATION,
  ROP5_FORM29_HYDRATION,
  ROP5_FORM59_HYDRATION,
  ROP5_FORM8_HYDRATION,
  ROP5_POPUP_REQUIRED_SETS,
  paintRoP5NativeInfoPopup,
  paintRoP5NativeModal,
  planRoP5ChoiceChromeOps,
} from './popup-paint.js';
import {
  ROP5_COLLECTION_REQUIRED_SETS,
  ROP5_FORM12_HYDRATION,
  paintRoP5Collection,
} from './collection-paint.js';
import {
  ROP5_EXTRA_REQUIRED_SETS,
  ROP5_FORM48_HYDRATION,
  paintRoP5Extra,
} from './extra-paint.js';
import {
  ROP5_FORM35_HYDRATION,
  ROP5_WORLDMAP_REQUIRED_SETS,
  paintRoP5WorldMap,
} from './worldmap-paint.js';
import {
  ROP5_FORM22_HYDRATION,
  ROP5_FORM31_HYDRATION,
  ROP5_FORM34_HYDRATION,
  ROP5_INSIGHT_REQUIRED_SETS,
  ROP5_INQUIRY_REQUIRED_SETS,
  ROP5_SUBS_REQUIRED_SETS,
  paintRoP5Inquiry,
  paintRoP5Insight,
  paintRoP5Subs,
} from './investigation-paint.js';

const TALK_SPRITE_SET = 5;

/**
 * Canonical native form hydration bank (`cBaseForm*::OnConstruct` +
 * `ShowWindow(1)` calls). The shipped menu forms keep most of their sprite
 * leaves under `idWord & 0x8000` ancestors until `OnConstruct` reveals the
 * live page; pruning those subtrees is what left the port on `#141e2e`
 * debug wireframes. Every entry below names the panel set the native page
 * shows and the binary sprite cuts that page paints.
 *
 * `panel`: native control name (documented in `.analysis/rop5/audit/L-screens.md`).
 * `sprites`: `{ set, data, role, panel? }` leaves to reveal from the parsed tree;
 * the optional `panel` tag tells the button painter that this control's native
 * face IS hydrated (otherwise a wireframe plate is painted).
 * `hideSets`: sprite sets that must stay hidden on this page (empty unread
 * ovals on archive forms).
 */
export const ROP5_FORM_HYDRATION = Object.freeze({
  4: ROP5_FORM4_HYDRATION,
  8: ROP5_FORM8_HYDRATION,
  12: ROP5_FORM12_HYDRATION,
  13: ROP5_FORM13_HYDRATION,
  14: ROP5_FORM14_HYDRATION,
  22: ROP5_FORM22_HYDRATION,
  28: ROP5_FORM28_HYDRATION,
  29: ROP5_FORM29_HYDRATION,
  31: ROP5_FORM31_HYDRATION,
  34: ROP5_FORM34_HYDRATION,
  35: ROP5_FORM35_HYDRATION,
  43: ROP5_FORM43_HYDRATION,
  48: ROP5_FORM48_HYDRATION,
  59: ROP5_FORM59_HYDRATION,
  62: Object.freeze({
    panels: Object.freeze(['pnlBG', 'pnlCard', 'CancelBtn']),
    sprites: Object.freeze([Object.freeze({ set: 907, data: 0, role: 'form-background' })]),
    hideSets: Object.freeze([]),
  }),
  63: Object.freeze({
    panels: Object.freeze(['pnlBG', 'pnlCard', 'CancelBtn']),
    sprites: Object.freeze([Object.freeze({ set: 907, data: 0, role: 'form-background' })]),
    hideSets: Object.freeze([]),
  }),
  64: Object.freeze({
    panels: Object.freeze(['pnlBG', 'pnlCard', 'CancelBtn']),
    sprites: Object.freeze([Object.freeze({ set: 907, data: 0, role: 'form-background' })]),
    hideSets: Object.freeze([]),
  }),
});

/** Offline Form 62/63/64 background set (`ROP5_FORM_HYDRATION[62..64]`). */
const ROP5_OFFLINE_FORM_REQUIRED_SETS = Object.freeze([906, 907]);

/** Sprite sets static preloading must warm per native-art form (Wave 2 canonical banks). */
export const ROP5_FORM_REQUIRED_SETS = Object.freeze({
  4: ROP5_GAMEMENU_REQUIRED_SETS,
  8: ROP5_POPUP_REQUIRED_SETS,
  12: ROP5_COLLECTION_REQUIRED_SETS,
  13: ROP5_SYSTEMMENU_REQUIRED_SETS,
  14: ROP5_OPTIONS_REQUIRED_SETS,
  22: ROP5_INSIGHT_REQUIRED_SETS,
  28: ROP5_POPUP_REQUIRED_SETS,
  29: ROP5_POPUP_REQUIRED_SETS,
  31: ROP5_INQUIRY_REQUIRED_SETS,
  34: ROP5_SUBS_REQUIRED_SETS,
  35: ROP5_WORLDMAP_REQUIRED_SETS,
  43: ROP5_ROUTE_REQUIRED_SETS,
  48: ROP5_EXTRA_REQUIRED_SETS,
  59: ROP5_POPUP_REQUIRED_SETS,
  62: ROP5_OFFLINE_FORM_REQUIRED_SETS,
  63: ROP5_OFFLINE_FORM_REQUIRED_SETS,
  64: ROP5_OFFLINE_FORM_REQUIRED_SETS,
  66: ROP5_POPUP_REQUIRED_SETS,
  67: ROP5_POPUP_REQUIRED_SETS,
});

const ROP5_MODAL_SCREENS = Object.freeze(new Set([
  'popup', 'confirm', 'timeup', 'gameover', 'popupInfo', 'popupItem', 'popupChar',
]));

/** Native Form 8 (`1_7.bin`) horizontal band (`MediumTxt_B`) + wide YES/NO rest rects. */
const ROP5_FORM8_RECTS = Object.freeze({
  band: Object.freeze({ x: 81, y: 264, w: 800, h: 117 }),
  yes: Object.freeze({ x: 148, y: 385, w: 340, h: 120 }),
  no: Object.freeze({ x: 491, y: 385, w: 340, h: 120 }),
});

/** Native Form 59 (`1_58.bin`) dialog frame/reg 76..78 rest rects (960x640). */
const ROP5_MODAL_RECTS = Object.freeze({
  card: Object.freeze({ x: 251, y: 116, w: 457, h: 391 }),
  yes: Object.freeze({ x: 247, y: 380, w: 230, h: 109 }),
  no: Object.freeze({ x: 477, y: 380, w: 230, h: 109 }),
  ok: Object.freeze({ x: 477, y: 380, w: 230, h: 109 }),
  close: Object.freeze({ x: 664, y: 126, w: 32, h: 32 }),
});

const ROP5_POPUP_YES_NO_TYPES = Object.freeze(new Set([1, 2, 4, 5, 9]));
const ROP5_POPUP_ALL_TOUCH_TYPES = Object.freeze(new Set([0, 3, 6, 7, 8]));

const OFFLINE_NOTICES = Object.freeze({
  'offline-extra-menu': '오프라인 모드에서는 엑스트라 갤러리를 열 수 없습니다.',
  'offline-all-owned': '오프라인 모드에서는 모든 에피소드와 아이템을 보유한 상태로 시작합니다.',
  'offline-social-unavailable': '오프라인 모드에서는 초대와 친구 기능을 사용할 수 없습니다.',
  'profile-menu': '오프라인 프로필 메뉴입니다. 저장 데이터는 이 기기에 보관됩니다.',
});

const PLAY_WARM_SETS = Object.freeze([
  5, 3, 231, 32, 70, 6, 8, 10, 11, 12, 15, 30, 68, 69, 71, 84, 85, 86,
  200, 215, 216, 217, 219, 230, 276, 289, 290, 295, 300, 564, 762, 763,
  813, 918, 919, 1022,
]);
const PLAY_WARM_IMAGES = Object.freeze([
  Object.freeze([32, 1]), Object.freeze([1184, 3]), Object.freeze([1184, 24]),
  Object.freeze([70, 2]), Object.freeze([70, 5]), Object.freeze([70, 7]),
  Object.freeze([230, 3]), Object.freeze([230, 4]), Object.freeze([230, 5]),
  Object.freeze([11, 0]), Object.freeze([11, 2]), Object.freeze([11, 3]),
  Object.freeze([658, 0]), Object.freeze([1183, 9]), Object.freeze([1183, 10]),
  Object.freeze([657, 0]),
]);

/** Warm core play sprite sets + raw bitmap-digit images on the art mount. */
export function rop5WarmPlayMount(mount) {
  if (!mount || typeof mount !== 'object') return 0;
  const spriteSet = typeof mount.assets?.spriteSet === 'function'
    ? mount.assets.spriteSet
    : (typeof mount.spriteSet === 'function' ? mount.spriteSet : null);
  const requestSet = typeof mount.requestSet === 'function' ? mount.requestSet : null;
  let warmed = 0;
  if (spriteSet || requestSet) {
    for (const setNo of PLAY_WARM_SETS) {
      if (spriteSet) {
        try {
          spriteSet.call(mount.assets ?? mount, setNo);
          warmed += 1;
        } catch {
          /* expected: a partial mock mount skips an unavailable set */
        }
      }
      if (requestSet) {
        try {
          requestSet.call(mount, setNo);
        } catch {
          /* expected: a partial mock mount skips an unavailable request */
        }
      }
    }
  }
  if (typeof mount.requestImage === 'function') {
    for (const pair of PLAY_WARM_IMAGES) {
      try {
        mount.requestImage(pair[0], pair[1]);
      } catch {
        /* expected: a partial mock mount skips an unavailable image */
      }
    }
  }
  return warmed;
}

/**
 * Anchored screen-space text box for TalkS (`1_1.bin` reg 32/33), TalkB (`1_5.bin` reg 17),
 * and TalkNa (`1_6.bin`). Preserves raw `ROP5_TALKBOX` constants unchanged while adapting
 * cleanly to `(viewW, viewH)`.
 */
export function anchoredRoP5TalkBox(form, uiSize = 'big', viewW = 960, viewH = 640) {
  const key = typeof form === 'string' ? form.toUpperCase() : '';
  const base = printTextBox(form, key === 'S' ? uiSize : undefined);
  const W = Number.isFinite(viewW) && viewW > 0 ? viewW : 960;
  const H = Number.isFinite(viewH) && viewH > 0 ? viewH : 640;
  if (key === 'S') {
    const w = Math.max(100, W - 128 - ROP5_PRINT_MARGIN.S);
    const y = uiSize === 'small' ? Math.max(0, H - 121) : Math.max(0, H - 167);
    return { ...base, w, origin: { x: base.origin.x, y } };
  }
  if (key === 'B') {
    const w = Math.max(100, W - 128 - ROP5_PRINT_MARGIN.B);
    const h = Math.max(100, H - 130);
    return { ...base, w, h, origin: { x: 78, y: 87 } };
  }
  if (key === 'NA') {
    const w = Math.max(100, W - ROP5_PRINT_MARGIN.NA);
    return { ...base, w, h: H, origin: { x: 0, y: 0 } };
  }
  return base;
}

/**
 * Anchored screen-space NamePlate text rect (`1_1.bin` reg 16/21/26/31):
 * big L `(19, H-229=411)`, big R `(W-205=755, 411)`, small L `(19, H-174=466)`,
 * small R `(W-205=755, 466)`.
 */
export function anchoredRoP5NamePlate(side = 'L', uiSize = 'big', viewW = 960, viewH = 640) {
  const W = Number.isFinite(viewW) && viewW > 0 ? viewW : 960;
  const H = Number.isFinite(viewH) && viewH > 0 ? viewH : 640;
  const small = uiSize === 'small';
  const absX = side === 'R' ? Math.max(0, W - 205) : 19;
  const absY = small ? Math.max(0, H - 174) : Math.max(0, H - 229);
  return { w: 186, h: 46, absX, absY };
}

const SCREEN_TITLES = Object.freeze({
  route: '회색도시 — 챕터 선택',
  options: '환경 설정',
  gameMenu: '게임 메뉴',
  menu: '시스템 메뉴',
  popup: '알림',
  popupItem: '아이템 획득',
  popupInfo: '정보 획득',
  popupChar: '인물 정보',
  collection: '컬렉션',
  inquiry: '심문',
  subs: '추리',
  insight: '통찰',
  gameover: '게임 오버',
  timeup: '시간 초과',
  confirm: '확인',
  extra: '엑스트라',
  shop: '상점 (오프라인 모두 보유)',
  invitation: '초대 (오프라인)',
  friend: '친구 (오프라인)',
  profile: '프로필',
  shortisode: '쇼트 에피소드',
  episodeClear: '에피소드 클리어',
});

const PANEL_LABELS = Object.freeze({
  CancelBtn: '닫기',
  CancelBut: '닫기',
  CloseBtn: '닫기',
  pnlTouch_CloseBtn: '닫기',
  LeftButton: '예',
  RightButton: '아니오',
  pnlTouch_LeftBtn: '예',
  pnlTouch_RightBtn: '아니오',
  YesBtn: '예',
  NoBtn: '아니오',
  OkBtn: '확인',
  ConfirmBtn: '확인',
  AllTouch: '터치하여 계속',
  pnlAllTouch: '터치하여 계속',
  pnlTouchSkip: '건너뛰기',
  SaveBut: '저장하기',
  LoadBut: '불러오기',
  StoryBut: '불러오기',
  SystemBut: '시스템',
  CollBut: '컬렉션',
  HelpBtn: '도움말',
  OptionBtn: '환경 설정',
  CollectionBtn: '컬렉션',
  ExtraBtn: '엑스트라',
  ShopBtn: '상점',
  InvitationBtn: '초대',
  FriendBtn: '친구',
  ProfileBtn: '프로필',
  TitleBtn: '타이틀로',
  MainMenuBtn: '챕터 선택',
  DefaultBtn: '초기화',
  RetryBtn: '다시 시도',
  GiveUpBtn: '포기하기',
  IntuBut: '직감',
  BackBtn: '뒤로',
  NextBtn: '다음',
  PrevBtn: '이전',
  GamePlayBtnA: '게임 플레이',
  GamePlayBtnB: '게임 플레이',
  SoundBtnA: '사운드',
  SoundBtnB: '사운드',
  GamePlay_Line1_LBtn: 'OFF',
  GamePlay_Line1_RBtn: 'ON',
  GamePlay_Line2_LBtn: 'OFF',
  GamePlay_Line2_RBtn: 'ON',
  Sound_Line1_LBtn: '줄이기',
  Sound_Line1_RBtn: '늘리기',
  Sound_Line2_LBtn: '줄이기',
  Sound_Line2_RBtn: '늘리기',
  Sound_Line3_LBtn: '줄이기',
  Sound_Line3_RBtn: '늘리기',
  Touch_LogoutBtn: '로그아웃',
  Touch_WithdrawalBtn: '탈퇴',
  Touch_CustomerCenterBtn: '고객센터',
});

const SAVE_POPUP_LABELS = Object.freeze({
  0: '저장하시겠습니까?',
  1: '저장중입니다..',
  2: '게임 저장이 완료되었습니다.',
});

function talkSpriteOp(role, x, y, dataIdx, opts = {}) {
  const sprite = {
    setNo: opts.setNo ?? TALK_SPRITE_SET,
    dataIdx,
    cutIdx: opts.cutIdx ?? 0,
  };
  if (Number.isFinite(opts.tick)) sprite.tick = opts.tick;
  const op = { kind: 'sprite', stage: 'uiOverlay', role, x, y, sprite };
  if (opts.clip) op.clip = opts.clip;
  return op;
}

function talkButtonSprite(pressed, name, x, y, opts = {}) {
  const dataIdx = pressed === name
    ? ROP5_TALK_BUTTONS[name].pressed.dataIdx
    : ROP5_TALK_BUTTONS[name].rest.dataIdx;
  const cutIdx = pressed === name
    ? 0
    : (Number.isInteger(opts.cutIdx) && opts.cutIdx >= 0 ? opts.cutIdx : 0);
  return talkSpriteOp(`talk-${name}`, x, y, dataIdx, { ...opts, cutIdx });
}

const TALK_LOOP_CUTS = Object.freeze({
  markerBig: 36,
  markerSmall: 38,
  talkB: 82,
  skip: 25,
});

/**
 * Native `cflUiSpriteGroup` settle for the TalkBox/skip controls: the group
 * plays its open data first (6 ticks for the SET_5 TalkS box `5:1` and the
 * skip groups `5:20`/`1022:2`, the second reg of each skip group in Forms
 * 2/6/7), then the loop data starts from cut 0. TalkB's box (`5:26`) is a
 * loose looping sprite with no open leg. Loop patterns are the shipped
 * `1_5.bin`/`1_1022.bin` cut durations: a long first cut, then 1 tick/cut.
 */
const TALK_LOOP_PATTERNS = Object.freeze({
  boxBig: Object.freeze({ first: 30, cuts: 35, appear: 6 }),
  boxSmall: Object.freeze({ first: 30, cuts: 38, appear: 6 }),
  skip: Object.freeze({ first: 35, cuts: 25, appear: 6 }),
  talkB: Object.freeze({ first: 0, cuts: 82, appear: 0 }),
});

/** Cut a looping sprite reaches after `steps` NextCut ticks (duration walk). */
function talkLoopCutAt(pattern, steps) {
  const total = Math.max(0, Math.trunc(steps) || 0);
  const cycle = pattern.first + pattern.cuts;
  const rest = total % cycle;
  if (rest <= pattern.first) return 0;
  return Math.min(pattern.cuts - 1, rest - pattern.first);
}

/**
 * Settle a supplied loop cut: when `supplied` is exactly the cut the loop
 * data reaches at total `tick` (the harness/live raw-cut contract), return
 * the cut at `tick - appear` (the open leg has consumed the first ticks).
 * Any other supplied cut is already settled and forwards verbatim.
 */
function settledTalkCut(pattern, tick, supplied) {
  if (!Number.isFinite(tick) || !(tick > 0)) return supplied;
  if (supplied !== talkLoopCutAt(pattern, tick)) return supplied;
  return talkLoopCutAt(pattern, Math.max(0, tick - pattern.appear));
}

/** Divider glow (`5:48`): one-shot fade-in held at its last cut, starting when the TalkBox gleam sweep starts (open 6 + first cut 31). */
function talkDividerGlowCut(tick) {
  if (!Number.isFinite(tick) || !(tick > 0)) return 0;
  return Math.max(0, Math.min(8, Math.trunc(tick) - 37));
}

function firstLiveCut(values) {
  for (const value of values) {
    if (Number.isInteger(value) && value >= 0) return value;
  }
  return null;
}

function loopCutValue(values, fallback, count) {
  let value = firstLiveCut(values);
  if (value === null) value = Number.isInteger(fallback) && fallback >= 0 ? fallback : 0;
  return count > 0 ? value % count : value;
}

function talkDividerOps(x, y, tick, clip) {
  return [
    talkSpriteOp('talk-divider', x, y, 47, { clip }),
    talkSpriteOp('talk-divider-gleam', x, y, 48, { cutIdx: talkDividerGlowCut(tick), clip }),
  ];
}

function talkSkipClip(W, H) {
  return { x: Math.max(0, W - 116), y: Math.max(0, H - 57), w: 116, h: 48 };
}

function talkNameplateOps(W, H, smallUi, names) {
  return (names ?? []).map((nm) => {
    const right = nm?.side === 'R';
    const plateX = right ? (smallUi ? W - 257 : W - 368) : 0;
    const plateY = smallUi ? Math.max(0, H - 202) : Math.max(0, H - 277);
    const dataIdx = right ? (smallUi ? 15 : 12) : (smallUi ? 9 : 6);
    return talkSpriteOp('talk-nameplate', plateX, plateY, dataIdx);
  });
}

function talkSkipButtonOp(W, H, pressed, hideButtons, skipCut) {
  if (hideButtons) return [];
  const skipRect = rop5TalkButtonRect('skip', { width: W, height: H });
  return [talkButtonSprite(pressed, 'skip', skipRect.x, skipRect.y, {
    cutIdx: skipCut, clip: talkSkipClip(W, H),
  })];
}

function talkMidButtonOps(W, H, pressed, hideButtons) {
  if (hideButtons) return [];
  const autoX = Math.max(0, Math.round(W / 2) - 33);
  const logX = Math.max(0, Math.round(W / 2) + 145);
  const btnY = Math.max(0, H - 37);
  return [
    talkButtonSprite(pressed, 'auto', autoX, btnY, { clip: { x: autoX, y: btnY, w: 177, h: 37 } }),
    talkButtonSprite(pressed, 'backlog', logX, btnY, { clip: { x: logX, y: btnY, w: 177, h: 37 } }),
  ];
}

function talkSChromeOps(W, H, smallUi, names, opts = {}) {
  const { pressed = null, hideButtons = false, gleam = null, skipCut = 0, boxCut = null } = opts;
  const boxY = smallUi ? Math.max(0, H - 157) : Math.max(0, H - 245);
  // Native TalkS draw order (Form 2 regs): gleam box, skip group, name
  // plates, Auto/BackLog, then the `5:47` divider + `5:48` glow at
  // x=417, y=H-48. No scrim rect. [P5-G19] gated contexts hide the
  // Auto/BackLog/Skip corner controls — box + nameplates still paint.
  const ops = [
    talkSpriteOp('talk-box', 0, boxY, smallUi ? 3 : 0, {
      cutIdx: Number.isInteger(boxCut) ? boxCut : (gleam?.cutIdx ?? 0),
      tick: gleam?.tick ?? 0,
      clip: { x: 0, y: boxY, w: W, h: Math.max(0, H - boxY) },
    }),
    ...talkSkipButtonOp(W, H, pressed, hideButtons, skipCut),
    ...talkNameplateOps(W, H, smallUi, names),
    ...talkMidButtonOps(W, H, pressed, hideButtons),
  ];
  const dividerY = Math.max(0, H - 48);
  ops.push(...talkDividerOps(417, dividerY, gleam?.tick ?? 0, { x: 417, y: dividerY, w: 512, h: 1 }));
  return ops;
}

function talkBChromeOps(W, H, pressed = null, hideButtons = false, opts = {}) {
  const { skipCut = 0, talkBCut = 0, tick = 0 } = opts;
  const skipRect = rop5TalkButtonRect('skip', { width: W, height: H });
  const autoX = Math.max(0, W - 513);
  const logX = Math.max(0, W - 335);
  const btnY = Math.max(0, H - 37);
  const dividerY = Math.max(0, H - 48);
  // Native TalkB order (Form 6): `5:26` box at the panel origin (0,0) —
  // the 1280-wide control is left-anchored, not centred — then skip,
  // Auto, BackLog, and the divider pair at x=-320 under the full-width
  // TalkB panel clip. [P5-G19] same gated-context hide as TalkS.
  const ops = [
    talkSpriteOp('talk-box-b', 0, 0, 26, {
      cutIdx: talkBCut,
      clip: { x: 0, y: 0, w: W, h: H },
    }),
  ];
  if (!hideButtons) {
    ops.push(talkButtonSprite(pressed, 'skip', skipRect.x, skipRect.y, {
      cutIdx: skipCut, clip: talkSkipClip(W, H),
    }));
    ops.push(talkButtonSprite(pressed, 'auto', autoX, btnY, {
      clip: { x: autoX, y: btnY, w: 177, h: 37 },
    }));
    ops.push(talkButtonSprite(pressed, 'backlog', logX, btnY, {
      clip: { x: logX, y: btnY, w: 177, h: 37 },
    }));
  }
  ops.push(...talkDividerOps(-320, dividerY, tick, { x: 0, y: dividerY, w: Math.max(0, W - 128), h: 1 }));
  return ops;
}

function talkChromeSize(surface) {
  const width = surface?.width;
  const height = surface?.height;
  return {
    W: Number.isFinite(width) && width > 0 ? width : 960,
    H: Number.isFinite(height) && height > 0 ? height : 640,
  };
}

function talkChromePressedState(pressedTalkBtn, view, hideTalkButtons) {
  const held = pressedTalkBtn ?? view?.pressedTalkBtn ?? null;
  // [P5-G19] a hidden button row can neither paint pressed nor answer.
  const hideButtons = hideTalkButtons === true || view?.hideTalkButtons === true;
  if (hideButtons) return { hideButtons, pressed: null };
  const pressed = typeof held === 'string' && Object.prototype.hasOwnProperty.call(ROP5_TALK_BUTTONS, held)
    ? held
    : null;
  return { hideButtons, pressed };
}

function talkNaExplicitOf(sources, keys) {
  for (const src of sources) {
    if (!src || typeof src !== 'object') continue;
    for (const key of keys) {
      if (src[key] !== undefined) return src[key];
    }
  }
  return undefined;
}

function hasTalkNaTextValue(value) {
  if (typeof value === 'string') return value.trim().length > 0;
  if (ArrayBuffer.isView(value) || Array.isArray(value)) return value.length > 0;
  if (value && typeof value === 'object') {
    if (ArrayBuffer.isView(value.bytes) && value.bytes.length > 0) return true;
    return typeof value.text === 'string' && value.text.trim().length > 0;
  }
  return Boolean(value);
}

function talkNaTextState(sources) {
  for (const src of sources) {
    if (!src || typeof src !== 'object') continue;
    for (const key of ['text', 'body', 'dialogue', 'narration']) {
      if (Object.prototype.hasOwnProperty.call(src, key)) {
        return { present: true, active: hasTalkNaTextValue(src[key]) };
      }
    }
  }
  return { present: false, active: false };
}

/**
 * Gate for the TalkNa `1022:0` skip sprite. Active narration shows it;
 * an idle Form 1 HUD rest must not. Explicit caller signals win first
 * (`showSkip` / `activeNarration`, `idle: true`, or a present
 * `text`/`body`/`dialogue` narration payload, on options or `view`).
 * TalkNa has no nameplates (TalkB/TalkNa have none), so an `NA` call
 * carrying TalkS-style `names` is describing HUD rest, not narration.
 * A bare `{ printForm: 'NA' }` call (the established TalkNa planning
 * call, also used by the mono caller that only fires while active)
 * keeps the historic active-narration behaviour.
 */
function talkNaSkipShown(options, names, view, pressed) {
  if (pressed === 'skip') return true;
  const sources = [options, view];
  const explicitKeys = ['showSkip', 'activeNarration', 'narrationActive', 'dialogueActive', 'activeDialogue', 'active'];
  const explicit = talkNaExplicitOf(sources, explicitKeys);
  if (explicit !== undefined) return explicit === true;
  if (talkNaExplicitOf(sources, ['idle', 'isIdle']) === true) return false;
  const text = talkNaTextState(sources);
  if (text.present) return text.active;
  if (Array.isArray(names) && names.length > 0) return false;
  return true;
}

function talkChromeFormOps({ key, W, H, smallUi, names, pressed, hideButtons, gleam, cuts, showNaSkip = true }) {
  if (key === 'S') {
    return talkSChromeOps(W, H, smallUi, names, {
      pressed, hideButtons, gleam, skipCut: cuts?.skipCut ?? 0, boxCut: cuts?.boxCut ?? null,
    });
  }
  if (key === 'B') {
    return talkBChromeOps(W, H, pressed, hideButtons, {
      skipCut: cuts?.skipCut ?? 0, talkBCut: cuts?.talkBCut ?? 0, tick: gleam?.tick ?? 0,
    });
  }
  if (key === 'NA') {
    if (hideButtons || !showNaSkip) return [];
    const skipPressed = pressed === 'skip';
    return [talkSpriteOp('talk-skip', Math.max(0, W - 116), Math.max(0, H - 57), skipPressed ? 3 : 0, {
      setNo: 1022,
      cutIdx: skipPressed ? 0 : (cuts?.skipCut ?? 0),
      clip: talkSkipClip(W, H),
    })];
  }
  return [];
}

function choiceQuestionText(choiceRows, value) {
  const hasRows = Array.isArray(choiceRows) ? choiceRows.length > 0 : Boolean(choiceRows);
  if (!hasRows) return '';
  const raw = typeof value === 'string'
    ? value
    : (value && typeof value === 'object' ? (value.text ?? value.question ?? '') : '');
  return typeof raw === 'string' ? raw.trim() : '';
}

function talkQuestionBoxOp({ boxCut = null, gleam }) {
  // The choice chrome (`planRoP5ChoiceChromeOps`) owns the question TalkBox
  // (settled cut, native driver order); this lane stays only for callers
  // that plan a question box without choice rows.
  void boxCut;
  void gleam;
  return null;
}

function talkAutoMarkOp({ view, autoMode, autoSprMotion, autoMarkDataIdx, cuts }) {
  const mark = view?.autoMark && typeof view.autoMark === 'object' ? view.autoMark : null;
  const active = autoMode === true || view?.autoMode === true || mark !== null
    || Number.isInteger(autoSprMotion) || Number.isInteger(view?.autoSprMotion)
    || Number.isInteger(autoMarkDataIdx) || Number.isInteger(view?.autoMarkDataIdx);
  if (!active) return null;
  const motion = firstLiveCut([
    autoSprMotion, view?.autoSprMotion, autoMarkDataIdx, view?.autoMarkDataIdx, mark?.dataIdx,
  ]);
  return {
    kind: 'sprite',
    stage: 'autoMark',
    role: 'auto-mark',
    x: Number.isFinite(mark?.x) ? Math.trunc(mark.x) : 0,
    y: Number.isFinite(mark?.y) ? Math.trunc(mark.y) : 0,
    sprite: { setNo: 12, dataIdx: Math.max(0, Math.min(2, motion ?? 0)), cutIdx: cuts?.autoCut ?? 0 },
  };
}

function talkChromeGleamOf(cutIdx, tick, view) {
  return {
    cutIdx: cutIdx ?? view?.cutIdx ?? view?.talkCutIdx ?? 0,
    tick: tick ?? view?.tick ?? view?.talkTick ?? 0,
  };
}

function roleCutOf(view, explicit, viewKeys, baseCut, count) {
  const values = [explicit];
  for (const key of viewKeys) values.push(view?.[key]);
  return loopCutValue(values, baseCut, count);
}

function talkChromeCutsOf(params, smallUi, view, gleam) {
  const base = Number.isInteger(gleam.cutIdx) && gleam.cutIdx >= 0 ? gleam.cutIdx : 0;
  const tick = Number.isFinite(gleam.tick) ? Math.trunc(gleam.tick) : 0;
  const autoValues = [params.autoMarkCutIdx, view?.autoMarkCutIdx, view?.autoMark?.cutIdx];
  const boxPattern = smallUi ? TALK_LOOP_PATTERNS.boxSmall : TALK_LOOP_PATTERNS.boxBig;
  const explicitSkip = firstLiveCut([
    params.skipCutIdx, view?.skipCutIdx, view?.talkSkipCutIdx,
  ]);
  const explicitTalkB = firstLiveCut([
    params.talkBCutIdx, view?.talkBCutIdx, view?.boxBCutIdx, view?.talkBBoxCutIdx,
  ]);
  return {
    boxCut: settledTalkCut(boxPattern, tick, base),
    // TalkB's box loops from tick 0 (no open leg); an explicit live cut wins.
    talkBCut: explicitTalkB !== null
      ? explicitTalkB % TALK_LOOP_CUTS.talkB
      : (tick > 0 ? talkLoopCutAt(TALK_LOOP_PATTERNS.talkB, tick) : base % TALK_LOOP_CUTS.talkB),
    // Skip settles after its 6-tick open leg; an explicit cut settles only
    // when it is the raw loop cut at this tick (already-settled cuts pass).
    skipCut: explicitSkip !== null
      ? settledTalkCut(TALK_LOOP_PATTERNS.skip, tick, explicitSkip)
      : (tick > 0
        ? talkLoopCutAt(TALK_LOOP_PATTERNS.skip, Math.max(0, tick - TALK_LOOP_PATTERNS.skip.appear))
        : base % TALK_LOOP_CUTS.skip),
    markerCut: roleCutOf(view, params.markerCutIdx, ['markerCutIdx'], base, smallUi ? TALK_LOOP_CUTS.markerSmall : TALK_LOOP_CUTS.markerBig),
    autoCut: loopCutValue(autoValues, base, 0),
  };
}

function appendTalkQuestionOp(ops, choiceRows, questionValue, questionArgs) {
  if (!choiceQuestionText(choiceRows, questionValue)) return;
  const questionOp = talkQuestionBoxOp(questionArgs);
  if (questionOp) ops.push(questionOp);
}

function talkChoiceExtraOf(gleam, view, options = {}) {
  const choiceExtra = {};
  if (Number.isFinite(gleam.tick)) choiceExtra.tick = Math.trunc(gleam.tick);
  if (typeof view?.pressedPanel === 'string') choiceExtra.pressedPanel = view.pressedPanel;
  const choiceTimer = options.choiceTimer ?? view?.choiceTimer ?? null;
  if (choiceTimer) choiceExtra.choiceTimer = choiceTimer;
  else if (options.choiceTimer === null) choiceExtra.choiceTimer = null;
  return choiceExtra;
}

/**
 * Plan TalkBox (`1_1.bin` TalkS / `1_5.bin` TalkB / `1_6.bin` TalkNa),
 * NamePlate (`Sprite 5` datas 6/9/12/15), TalkS corner controls (Skip/Auto/BackLog),
 * choice row backdrop plates, and the choice-question TalkBox + BackLog chrome
 * on the `uiOverlay` stage BEFORE dialogue text.
 *
 * TalkNa `1022:0` skip only paints for active narration: pass
 * `activeNarration: true` (or `showSkip: true`, or a non-empty
 * `text`/`body`/`dialogue` payload) to force it on, and
 * `activeNarration: false` / `showSkip: false` / `idle: true` (or an
 * empty payload) to omit it on idle HUD rest. Bare
 * `{ printForm: 'NA' }` keeps the active-narration default.
 */
export function planRoP5TalkChrome(options = {}) {
  const {
    printForm = null,
    smallUi = false,
    names = [],
    choiceRows = null,
    surface = { width: 960, height: 640 },
    view = null,
    pressedTalkBtn = null,
    hideTalkButtons = false,
    cutIdx = null,
    tick = null,
    pressedChoiceIdx = -1,
    choiceQuestion = null,
    choiceTimer = null,
  } = options;
  const { W, H } = talkChromeSize(surface);
  const key = typeof printForm === 'string' ? printForm.toUpperCase() : '';
  const { hideButtons, pressed } = talkChromePressedState(pressedTalkBtn, view, hideTalkButtons);
  const gleam = talkChromeGleamOf(cutIdx, tick, view);
  const cuts = talkChromeCutsOf(options, smallUi, view, gleam);
  const showNaSkip = talkNaSkipShown(options, names, view, pressed);
  const ops = talkChromeFormOps({ key, W, H, smallUi, names, pressed, hideButtons, gleam, cuts, showNaSkip });
  appendTalkQuestionOp(ops, choiceRows, choiceQuestion ?? view?.choiceQuestion, { key, W, H, smallUi, gleam });
  const autoMark = talkAutoMarkOp({
    view,
    autoMode: options.autoMode ?? null,
    autoSprMotion: options.autoSprMotion ?? null,
    autoMarkDataIdx: options.autoMarkDataIdx ?? null,
    cuts,
  });
  if (autoMark) ops.push(autoMark);
  const choiceExtra = talkChoiceExtraOf(gleam, view, { ...options, choiceTimer });
  return [...ops, ...planRoP5ChoiceChromeOps(W, choiceRows, pressedChoiceIdx, choiceExtra)];
}

/**
 * Assemble anchored play-loop talk overlay fields (`print`, `names`, `marker`,
 * `talkChrome`, `choice`) so `boot.js`'s `sceneView` stays lean and TalkS text
 * + NamePlate + advance marker land inside the anchored bottom dialogue box.
 */
function talkMarkerOf(activePrint, print, anchoredBox, tables, smallUi, opts = {}) {
  if (!activePrint || !isRoP5TypingEnd(print.tw)) return null;
  const view = opts.view ?? null;
  const playFont = opts.playFont;
  const count = smallUi ? TALK_LOOP_CUTS.markerSmall : TALK_LOOP_CUTS.markerBig;
  const fallback = opts.cutIdx ?? view?.cutIdx ?? view?.talkCutIdx ?? 0;
  const cutIdx = loopCutValue([opts.markerCutIdx, view?.markerCutIdx], fallback, count);
  const tick = Number.isFinite(opts.tick)
    ? Math.trunc(opts.tick)
    : (Number.isFinite(view?.tick) ? Math.trunc(view.tick) : 0);
  return {
    endX: anchoredBox.origin.x + (print.tw.cursorX ?? 0),
    height: anchoredBox.origin.y + print.tw.current * playFont.height,
    sprite: resolveRoP5MarkerSprite(tables, { smallUi, cutIdx, tick }),
  };
}

function talkPrintPlanOf({ activePrint, print, anchoredBox, printForm, playFont, printStyle, measureBytes }) {
  if (!activePrint) return null;
  const resolvedAnchor = print.align !== undefined
    ? (printAnchorFor(print.align, anchoredBox.w, anchoredBox.h) ?? print.anchor)
    : print?.anchor;
  return {
    bytes: print.bytes,
    form: printForm,
    box: anchoredBox,
    maxLines: print.maxLines,
    anchor: resolvedAnchor,
    ...(print.align !== undefined ? { align: print.align } : {}),
    font: { ...playFont, measure: measureBytes },
    style: { ...printStyle },
    clips: print.layout.lines.map((_, i) => typewriterLineClip(print.tw, i)),
  };
}

function talkChoicePlanOf(choiceState, choiceOpen, activeChoiceRows, choiceColorsOf, playFont, measureBytes) {
  if (!(choiceState && choiceOpen)) return null;
  return {
    mode: choiceState.mode,
    answers: choiceState.answers.map((a) => ({ text: a.text })),
    colors: choiceState.answers.map((_, i) => choiceColorsOf(i)),
    font: { ...playFont, measure: measureBytes },
    rows: activeChoiceRows,
  };
}

function playTalkOverlayInput(opts = {}) {
  const {
    print, printWindow, printForm, rawNames, choiceState, choiceOpen, choiceRows, choiceColorsOf,
    smallUi, surface, tables, playFont, printStyle, measureBytes, view = null, pressedTalkBtn = null,
    hideTalkButtons = false, cutIdx = null, tick = null, pressedChoiceIdx = null,
    talkBCutIdx = null, skipCutIdx = null, markerCutIdx = null, autoMarkCutIdx = null,
    autoMarkDataIdx = null, autoMode = null, autoSprMotion = null, choiceQuestion = null,
    choiceTimer = null,
  } = opts ?? {};
  return {
    print, printWindow, printForm, rawNames, choiceState, choiceOpen, choiceRows, choiceColorsOf,
    smallUi, surface, tables, playFont, printStyle, measureBytes, view, pressedTalkBtn,
    hideTalkButtons, cutIdx, tick, pressedChoiceIdx,
    talkBCutIdx, skipCutIdx, markerCutIdx, autoMarkCutIdx,
    autoMarkDataIdx, autoMode, autoSprMotion, choiceQuestion, choiceTimer,
  };
}

function playTalkNamePlates(rawNames, uiSize, surface) {
  return (rawNames ?? []).map((nm) => ({
    ...nm,
    plate: anchoredRoP5NamePlate(nm.side ?? 'L', uiSize, surface.width, surface.height),
  }));
}

function playTalkChromeOf(input, activePrint, names, activeChoiceRows) {
  return planRoP5TalkChrome({
    printForm: activePrint ? input.printForm : null,
    // An active TalkNa print leg is active narration even if the caller
    // also supplied (TalkS-style) name entries alongside it.
    activeNarration: activePrint && typeof input.printForm === 'string'
      && input.printForm.toUpperCase() === 'NA' ? true : undefined,
    smallUi: input.smallUi,
    names,
    choiceRows: activeChoiceRows,
    surface: input.surface,
    view: input.view,
    pressedTalkBtn: input.pressedTalkBtn,
    hideTalkButtons: input.hideTalkButtons,
    cutIdx: input.cutIdx,
    tick: input.tick,
    pressedChoiceIdx: input.pressedChoiceIdx ?? input.choiceState?.pressedIdx ?? -1,
    talkBCutIdx: input.talkBCutIdx,
    skipCutIdx: input.skipCutIdx,
    markerCutIdx: input.markerCutIdx,
    autoMarkCutIdx: input.autoMarkCutIdx,
    autoMarkDataIdx: input.autoMarkDataIdx,
    autoMode: input.autoMode,
    autoSprMotion: input.autoSprMotion,
    choiceQuestion: input.choiceQuestion,
    choiceTimer: input.choiceTimer,
  });
}

export function rop5BuildPlayTalkOverlay(opts = {}) {
  const input = playTalkOverlayInput(opts);
  const {
    print, printWindow, printForm, choiceState, choiceOpen, choiceRows,
    smallUi, surface, tables, playFont, printStyle, measureBytes,
  } = input;
  const uiSize = smallUi ? 'small' : 'big';
  const activePrint = Boolean(print && printWindow);
  const anchoredBox = activePrint ? anchoredRoP5TalkBox(printForm, uiSize, surface.width, surface.height) : null;
  const names = playTalkNamePlates(input.rawNames, uiSize, surface);
  const activeChoiceRows = choiceState && choiceOpen ? choiceRows : null;
  return {
    print: talkPrintPlanOf({ activePrint, print, anchoredBox, printForm, playFont, printStyle, measureBytes }),
    names,
    talkChrome: playTalkChromeOf(input, activePrint, names, activeChoiceRows),
    marker: talkMarkerOf(activePrint, print, anchoredBox, tables, smallUi, {
      playFont, view: input.view, cutIdx: input.cutIdx, tick: input.tick, markerCutIdx: input.markerCutIdx,
    }),
    choice: talkChoicePlanOf(choiceState, choiceOpen, activeChoiceRows, input.choiceColorsOf, playFont, measureBytes),
  };
}

function hydrationOf(form) {
  const formId = Number.isInteger(form?.formId) ? form.formId : null;
  return formId === null ? null : (ROP5_FORM_HYDRATION[formId] ?? null);
}

// Retained per-form trees (Rewrite Wave 2): hydration/visibility/resize are
// applied in place, never rebuilt per frame. A session registers its own
// artMount-backed painter here (see `createRoP5SessionTreePainter`) so the
// play loop's `paintRoP5RouterStack` calls share the session's one decoded
// art cache instead of an isolated module-global cache.
let FORM_TREE_PAINTER = createRop5TreePainter();

/** @returns {any} the currently registered shared form-tree painter */
export function getRoP5FormTreePainter() {
  return FORM_TREE_PAINTER;
}

/**
 * Register the session's form-tree painter as the shared one.
 * @param {any} painter
 * @returns {any}
 */
export function setRoP5FormTreePainter(painter) {
  if (painter && typeof painter.collectSpriteOps === 'function') FORM_TREE_PAINTER = painter;
  return FORM_TREE_PAINTER;
}

/** Restore a fresh default painter (session dispose; prevents cross-session leaks). */
export function resetRoP5FormTreePainter() {
  FORM_TREE_PAINTER = createRop5TreePainter();
  return FORM_TREE_PAINTER;
}

/**
 * Build the router-stack `assets` adapter over ONE shared art mount (or a
 * plain `mount.assets`-shaped object). A null `spriteSet`/`imageAt` stays a
 * silent skip until the mount decodes; `onNeed` fires after every lookup so
 * the session can schedule a repaint once the kicked load lands.
 * @param {any} mount art mount (`createRoP5ArtMount`) or its `.assets`
 * @param {{ measure?: any, formOf?: any, onNeed?: any }} [opts]
 * @returns {any}
 */
export function createRoP5RouterAssets(mount, opts = {}) {
  if (!mount || typeof mount !== 'object') return null;
  const artMount = mount;
  const onNeed = typeof opts.onNeed === 'function' ? opts.onNeed : null;
  const formOf = typeof opts.formOf === 'function' ? opts.formOf
    : (typeof mount.formOf === 'function' ? mount.formOf : null);
  const pick = (name, ...args) => {
    const fn = typeof mount[name] === 'function' ? mount[name] : mount.assets?.[name];
    return typeof fn === 'function' ? fn(...args) : null;
  };
  const need = (value) => {
    if (onNeed) onNeed();
    return value ?? null;
  };
  return {
    measure: opts.measure ?? null,
    spriteSet: (setNo) => need(pick('spriteSet', setNo)),
    imageAt: (setNo, imgNo) => need(pick('imageAt', setNo, imgNo)),
    spriteImage: (setNo, i) => need(pick('spriteImage', setNo, i)),
    imageSize: (setNo, i) => need(pick('imageSize', setNo, i)),
    formOf: (formId) => (formOf ? (formOf(formId) ?? null) : null),
    cutData: (setNo, dataIdx) => artMount?.cutData?.(setNo, dataIdx) ?? null,
    requestSet: (setNo) => { pick('requestSet', setNo); },
    requestImage: (setNo, imgNo) => { pick('requestImage', setNo, imgNo); },
  };
}

/**
 * Resolve the effective router assets: an explicit adapter wins, then a
 * mount-shaped object, then `opts.artMount` / `opts.assets`. `null` keeps
 * the legacy wireframe-only paint (unit tests pass no assets at all).
 * @param {any} assets
 * @param {any} opts
 * @returns {any}
 */
function resolveRouterAssets(assets, opts = {}) {
  if (assets && typeof assets.spriteSet === 'function') return assets;
  if (assets?.assets && typeof assets.assets.spriteSet === 'function') {
    return createRoP5RouterAssets(assets, { onNeed: opts.onAssetNeed ?? null });
  }
  if (opts.artMount) {
    return createRoP5RouterAssets(opts.artMount, {
      measure: opts.measure ?? null,
      formOf: opts.formOf ?? null,
      onNeed: opts.onAssetNeed ?? null,
    });
  }
  if (opts.assets) return resolveRouterAssets(opts.assets, {});
  return assets ?? null;
}

/**
 * Session tree painter whose prefetch gate warms the SESSION art mount
 * (request + drain) instead of fetching bytes into a throwaway cache, and
 * fires `onLoad` so the session can repaint title/play overlays on landing.
 * @param {{ artMount?: any, assets?: any, onLoad?: any }} [opts]
 * @returns {any}
 */
export function createRoP5SessionTreePainter({ artMount = null, assets = null, onLoad = null } = {}) {
  const onLoadFn = typeof onLoad === 'function' ? onLoad : null;
  const resolvedAssets = assets
    ?? createRoP5RouterAssets(artMount, { onNeed: onLoadFn });
  const gate = createAsyncFormPrefetchGate({
    has: (key) => artMount?.parsed?.(Number(key)) != null,
    load: async (key) => {
      const setNo = Number(key);
      if (!Number.isInteger(setNo) || setNo < 0) return;
      resolvedAssets?.requestSet?.(setNo);
      if (typeof artMount?.drain === 'function') await artMount.drain();
      if (onLoadFn) onLoadFn();
    },
  });
  const painter = createRop5TreePainter({ prefetchGate: gate });
  return Object.assign(painter, { artMount: artMount ?? null, assets: resolvedAssets });
}

function stepTreeOptionsOf(form, formId, router, entry, ctx) {
  const hydration = ROP5_FORM_HYDRATION[formId] ?? hydrationOf(form);
  const unreadCount = resolveRouteUnreadCount(router, entry, ctx.unreadBase);
  const treeOpts = { surface: ctx.surface, hydration, unreadCount };
  if (typeof ctx.onSpriteEnd === 'function') treeOpts.onSpriteEnd = ctx.onSpriteEnd;
  // Step with the same active regs the paint plan collects with, so
  // only the visible Options tab's sprites advance (mirrors
  // `frameTreeOpsOf`); other forms keep the legacy null-regs walk.
  if (entry?.screen === 'options') {
    const pressed = pressedPanelOf(router, 'options', {});
    treeOpts.activeRegs = rop5OptionsActiveRegs(optionsTabOf(router, entry) ?? 'gameplay', pressed);
  }
  return treeOpts;
}

function stepRouterFormEntry(router, entry, painter, resolvedAssets, cutLookup, ctx) {
  const formId = Number.isInteger(entry?.formId) ? entry.formId : null;
  const form = formId === null ? null : (router?.formOf?.(formId) ?? null);
  if (!form || typeof painter?.stepFormAnimations !== 'function') return null;
  const treeOpts = stepTreeOptionsOf(form, formId, router, entry, ctx);
  let advanced = false;
  try {
    advanced = Boolean(painter.stepFormAnimations(form, treeOpts, resolvedAssets, cutLookup));
  } catch {
    /* expected: a partial tree fixture fails soft on one tick */
    advanced = false;
  }
  return Object.freeze({ screen: entry.screen ?? null, formId, advanced });
}

function routerCutLookupOf(resolvedAssets, opts) {
  if (typeof resolvedAssets?.cutData === 'function') return resolvedAssets.cutData;
  return typeof opts.cutData === 'function' ? opts.cutData : null;
}

/**
 * Advance every mounted router form's retained FormTree sprite cuts once
 * (deterministic simulation tick) with the real art-mount cut durations, then
 * let the router advance its own transient state (RouteMap scroll/tap burst,
 * jukebox tick, collection ticks). Plan/paint stays pure.
 * @param {any} router
 * @param {any} assets
 * @param {{ surface?: { width: number, height: number }, W?: number, H?: number, unreadCount?: number, cutData?: any, onSpriteEnd?: any, treePainter?: any, artMount?: any, tables?: any }} [opts]
 * @returns {readonly any[]}
 */
export function stepRoP5RouterAnimations(router, assets, opts = {}) {
  const stack = router?.stackOf?.() ?? [];
  const resolvedAssets = resolveRouterAssets(assets, opts);
  const { W, H } = normalizeSurfaceSize(opts.surface ?? { width: opts.W, height: opts.H });
  const ctx = {
    surface: { width: W, height: H },
    unreadBase: Number.isFinite(opts.unreadCount) ? opts.unreadCount : 0,
    onSpriteEnd: opts.onSpriteEnd ?? null,
  };
  const cutLookup = routerCutLookupOf(resolvedAssets, opts);
  const painter = opts.treePainter ?? FORM_TREE_PAINTER;
  const results = [];
  for (const entry of stack) {
    const rec = stepRouterFormEntry(router, entry, painter, resolvedAssets, cutLookup, ctx);
    if (rec) results.push(rec);
  }
  if (typeof router?.tick === 'function') router.tick(resolvedAssets);
  return Object.freeze(results);
}

function safeTableText(tables, offset) {
  if (!tables || !Number.isInteger(offset) || offset < 0) return '';
  try {
    return getRoP5Text(tables, 'pool', offset);
  } catch (err) {
    void err; // out-of-range offset stays blank
    return '';
  }
}

function routeChapterTitleMap(tables) {
  const map = new Map();
  const sheet = tables?.sheets?.SET_32;
  if (!sheet || sheet.stride < 0x18) return map;
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  for (let r = 0; r < sheet.count; r += 1) {
    const o = r * sheet.stride;
    const idx = dv.getInt16(o + 0, true);
    const kind = dv.getInt16(o + 2, true);
    if (kind === 0 || idx < 0) continue;
    const sum = safeTableText(tables, dv.getUint32(o + 0x14, true)).split(/\r?\n/)[0] ?? '';
    map.set(idx, sum);
  }
  return map;
}

function nodeRowLabel(panel, chapterTitles) {
  if (!panel.startsWith('node-')) return null;
  const idx = Number.parseInt(panel.slice(5), 10);
  if (!Number.isInteger(idx)) return null;
  const hint = chapterTitles.get(idx);
  return hint ? `EP.${idx + 1} ${hint.slice(0, 14)}` : `에피소드 ${idx + 1}`;
}

const OPTION_ROW_TITLES = Object.freeze({
  GamePlay_Line1_LBtn: '진동',
  GamePlay_Line1_RBtn: '진동',
  GamePlay_Line2_LBtn: '게임 알림',
  GamePlay_Line2_RBtn: '게임 알림',
  Sound_Line1_LBtn: '배경음',
  Sound_Line1_RBtn: '배경음',
  Sound_Line2_LBtn: '효과음',
  Sound_Line2_RBtn: '효과음',
  Sound_Line3_LBtn: '음성',
  Sound_Line3_RBtn: '음성',
});

const OPTION_STEP_LABELS = Object.freeze({
  GamePlay_Line1_LBtn: 'OFF',
  GamePlay_Line1_RBtn: 'ON',
  GamePlay_Line2_LBtn: 'OFF',
  GamePlay_Line2_RBtn: 'ON',
  Sound_Line1_LBtn: '−',
  Sound_Line1_RBtn: '+',
  Sound_Line2_LBtn: '−',
  Sound_Line2_RBtn: '+',
  Sound_Line3_LBtn: '−',
  Sound_Line3_RBtn: '+',
});

const OPTION_ROW_DEFS = Object.freeze([
  Object.freeze({
    left: 'GamePlay_Line1_LBtn', right: 'GamePlay_Line1_RBtn',
    title: '진동', kind: 'toggle', setting: 'vib',
  }),
  Object.freeze({
    left: 'GamePlay_Line2_LBtn', right: 'GamePlay_Line2_RBtn',
    title: '게임 알림', kind: 'toggle', setting: 'push',
  }),
  Object.freeze({
    left: 'Sound_Line1_LBtn', right: 'Sound_Line1_RBtn',
    title: '배경음', kind: 'level', setting: 'bg',
  }),
  Object.freeze({
    left: 'Sound_Line2_LBtn', right: 'Sound_Line2_RBtn',
    title: '효과음', kind: 'level', setting: 'eff',
  }),
  Object.freeze({
    left: 'Sound_Line3_LBtn', right: 'Sound_Line3_RBtn',
    title: '음성', kind: 'level', setting: 'voice',
  }),
]);

function optionRowTitle(panel) {
  return OPTION_ROW_TITLES[panel] ?? null;
}

function optionStepLabel(panel) {
  return OPTION_STEP_LABELS[panel] ?? null;
}

function optionButtonRole(screen, row) {
  if (screen !== 'options') {
    if (screen === 'route' && row?.kind === 'route-node') return 'route-node';
    return null;
  }
  if (row?.kind === 'option-tab') return 'option-tab';
  if (OPTION_STEP_LABELS[row?.panel]) return 'option-step';
  return 'option-action';
}

/** Native toggle value copy (`GamePlay_Line*_Text`): plain `ON`/`OFF`. */
function optionToggleText(raw) {
  if (raw === 1 || raw === true) return 'ON';
  if (raw === 0 || raw === false || raw === null || raw === undefined) return 'OFF';
  return '확인 필요';
}

/**
 * Native level value copy (`Sound_Line*_Text`): the 0..10 step itself
 * (`OFF` at step 0, else the step number), not a percentage. The router
 * state carries both `level[setting]` (0..10) and `vol[setting]` (0..100
 * in steps of 10); prefer the level, else derive it from the volume.
 */
function optionLevelText(opt, setting) {
  const level = opt?.level?.[setting];
  if (Number.isFinite(level)) return level === 0 ? 'OFF' : String(Math.trunc(level));
  const vol = opt?.[setting] ?? opt?.vol?.[setting];
  if (!Number.isFinite(vol)) return '--';
  const stepped = Math.round(vol / 10);
  return stepped === 0 ? 'OFF' : String(stepped);
}

function optionValueText(opt, def) {
  if (!opt) return def.kind === 'level' ? '--' : 'OFF';
  if (def.kind === 'level') return optionLevelText(opt, def.setting);
  return optionToggleText(opt[def.setting]);
}

function optionRowsDisplay(buttons, opt) {
  const byPanel = new Map(buttons.map((button) => [button.panel, button]));
  const rows = [];
  for (const def of OPTION_ROW_DEFS) {
    const left = byPanel.get(def.left);
    const right = byPanel.get(def.right);
    if (!left || !right) continue;
    const value = optionValueText(opt, def);
    const raw = def.kind === 'level'
      ? (opt?.[def.setting] ?? opt?.vol?.[def.setting] ?? 0)
      : 0;
    const ratio = def.kind === 'level'
      ? (Number.isFinite(raw) ? Math.max(0, Math.min(1, raw / 100)) : 0)
      : (opt?.[def.setting] === 1 ? 1 : 0);
    rows.push({
      title: def.title,
      kind: def.kind,
      value,
      ratio,
      left,
      right,
      rect: {
        x: Math.min(left.rect.x, right.rect.x),
        y: Math.min(left.rect.y, right.rect.y),
        w: Math.max(left.rect.x + left.rect.w, right.rect.x + right.rect.w) - Math.min(left.rect.x, right.rect.x),
        h: Math.max(left.rect.h, right.rect.h),
      },
    });
  }
  return rows;
}

function labelForRow(row, screen, chapterTitles, vmView = null) {
  const labels = vmView?.labels;
  if (labels && (row.kind === 'yes' || row.panel === 'pnlTouch_LeftBtn') && labels.yes) return String(labels.yes);
  if (labels && (row.kind === 'no' || row.panel === 'pnlTouch_RightBtn') && labels.no) return String(labels.no);
  if (typeof row.label === 'string' && row.label.trim().length > 0) return row.label.trim();
  if (typeof row.text === 'string' && row.text.trim().length > 0) return row.text.trim();
  const panel = String(row.panel ?? '');
  if (PANEL_LABELS[panel]) return PANEL_LABELS[panel];
  const nodeLabel = nodeRowLabel(panel, chapterTitles);
  if (nodeLabel) return nodeLabel;
  const optionLabel = screen === 'options' ? optionRowTitle(panel) : null;
  if (optionLabel) return optionLabel;
  // Never surface an internal ASCII control identifier as player copy.
  if (/^[A-Za-z][A-Za-z0-9_]*$/.test(panel)) return SCREEN_TITLES[screen] ?? '선택';
  return panel || SCREEN_TITLES[screen] || '선택';
}

function localizeNotice(notice) {
  if (typeof notice !== 'string' || notice.length === 0) return '';
  return OFFLINE_NOTICES[notice] ?? notice;
}

function safeSet39Text(tables, row) {
  const sheet = tables?.sheets?.SET_39;
  if (!sheet || sheet.stride < 4 || !Number.isInteger(row) || row < 0 || row >= sheet.count) return '';
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  return safeTableText(tables, dv.getUint32(row * sheet.stride, true));
}

function vmViewBodyText(view, tables = null) {
  if (!view) return '';
  for (const key of ['notice', 'body', 'title', 'question']) {
    if (typeof view[key] === 'string' && view[key]) return view[key];
  }
  if (typeof view.text === 'string' && view.text) {
    return formatGameOverText(view.text, view.cost);
  }
  const defaultRow = view.screen === 'timeup' ? 277 : (view.screen === 'gameover' ? 161 : null);
  const row = Number.isInteger(view.textRow) ? view.textRow : defaultRow;
  const fromTable = Number.isInteger(row) ? safeSet39Text(tables, row) : '';
  if (fromTable) return formatGameOverText(fromTable, view.cost);
  if (view.screen === 'timeup') {
    return formatGameOverText('미션 시작지점에서\n다시 진행하시겠습니까?\n시작하면 자동 저장됩니다.', view.cost);
  }
  if (view.screen === 'gameover') {
    return formatGameOverText('토큰을 사용해\n즉시 재도전하실 수 있습니다.', view.cost);
  }
  return '';
}

function savePopupBodyText(mode, tables) {
  const row = ROP5_SAVE_POPUP_TEXT_ROWS[mode];
  const fromTable = Number.isInteger(row) ? safeSet39Text(tables, row) : '';
  return fromTable || SAVE_POPUP_LABELS[mode] || '저장 처리 중...';
}

function popupFrameBodyText(router, info, tables = null) {
  if (info?.popupText) return String(info.popupText);
  const st = router.popupStateOf?.();
  const type = st?.type ?? info?.popupType ?? null;
  const mode = st?.mode ?? info?.subsMode ?? null;
  if (type === 0) return savePopupBodyText(mode, tables);
  if (type === 9) {
    return safeSet39Text(tables, 135) || '최근 저장된 시점으로 돌아갑니다.\n정말 돌아가시겠습니까?';
  }
  return (type === 1 || type === 2) ? '선택을 확정하시겠습니까?' : '계속하려면 터치하세요.';
}

function bodyTextForFrame(frame, router, vmView = null, tables = null) {
  const info = router.frameInfoOf?.(frame.screen) ?? null;
  if (frame.screen === 'popup') return popupFrameBodyText(router, info, tables);
  const vmText = vmViewBodyText(vmView ?? router.vmViewOf?.(frame.screen) ?? null, tables);
  if (vmText) return vmText;
  // Options rows are the page: the old BGM/SE/Voice summary line painted the
  // wireframe text straight through the sound/notify tab strip.
  if (frame.screen === 'options') return '';
  return localizeNotice(info?.notice ? String(info.notice) : '');
}

function modalButtonKind(row) {
  const panel = String(row?.panel ?? '');
  if (panel === 'pnlTouch_CloseBtn' || panel === 'CancelBtn' || panel === 'CloseBtn' || panel === 'CancelBut') {
    return 'close';
  }
  if (row?.kind === 'yes' || panel === 'pnlTouch_LeftBtn' || panel === 'LeftButton' || panel === 'YesBtn') {
    return 'yes';
  }
  if (row?.kind === 'no' || panel === 'pnlTouch_RightBtn' || panel === 'RightButton' || panel === 'NoBtn') {
    return 'no';
  }
  if (row?.kind === 'ok' || panel === 'OkBtn' || panel === 'ConfirmBtn' || panel === 'pnlTouch_OkBtn') {
    return 'ok';
  }
  return null;
}

function modalButtonRect(row, form8 = false) {
  const kind = modalButtonKind(row);
  if (!kind) return null;
  const rects = form8 ? ROP5_FORM8_RECTS : ROP5_MODAL_RECTS;
  if (kind === 'close') return rects.close ?? ROP5_MODAL_RECTS.close;
  if (kind === 'ok') return rects.ok ?? rects.yes;
  return rects[kind];
}

/** `paintRoP5RouteMap` needs every timeline field the row carries. */
function routeNodeButtonFields(row) {
  return {
    title: row.title,
    numeral: row.numeral,
    chapter: row.chapter,
    nodeIndex: row.nodeIndex,
    completion: row.completion,
    parent: row.parent,
    parentNodeIndex: row.parentNodeIndex,
    kind: row.kind,
    state: row.state,
    nodeKind: row.nodeKind,
    vectorIndex: row.vectorIndex,
    visible: row.visible,
    faceSet: row.faceSet,
    faceIdx: row.faceIdx,
    partIdx: row.partIdx,
    totalColl: row.totalColl,
    isFocus: row.isFocus,
    existDg: row.existDg,
    clickable: row.clickable,
    playable: row.playable,
  };
}

function routeNodePaintRect(row, r) {
  if (row.paintRect) return row.paintRect;
  return row.tileW > 0 ? { x: row.contentX, y: r.y, w: row.tileW, h: r.h } : null;
}

const ROW_META_DISPLAY_FIELDS = Object.freeze([
  'kind', 'id', 'index', 'unlocked', 'disabled', 'description', 'artwork',
  'bgmId', 'imgSet', 'district', 'unlockedCount', 'totalCount', 'revealed',
  'selected', 'mapNo', 'loc',
]);

function rowMetaFields(row) {
  const fields = {};
  for (const field of ROW_META_DISPLAY_FIELDS) {
    if (row?.[field] !== undefined) fields[field] = row[field];
  }
  return fields;
}

function buildRouterFrameButton(row, screen, W, H, ctx) {
  const { chapterTitles, vmView, modal, pressedPanel, form8 } = ctx;
  if (row?.kind === 'card' || row?.panel === 'pnlCard') return null;
  const r = row?.rect;
  if (!r || r.w <= 0 || r.h <= 0 || (r.w >= W && r.h >= H)) return null;
  // The top port tab strip owns page switching on Options; the native
  // bottom-left A buttons were the duplicate wireframe boxes this replaces.
  if (screen === 'options' && (row.panel === 'SoundBtnA' || row.panel === 'GamePlayBtnA')) return null;
  const rect = (modal ? modalButtonRect(row, form8) : null) ?? { x: r.x, y: r.y, w: r.w, h: r.h };
  const stepLabel = screen === 'options' ? optionStepLabel(row.panel) : null;
  const isRouteNode = screen === 'route' && row?.kind === 'route-node';
  const paintRect = isRouteNode ? routeNodePaintRect(row, r) : null;
  return {
    ...rowMetaFields(row),
    panel: row.panel,
    rect: { ...rect },
    ...(paintRect ? { paintRect } : {}),
    // Enrichment from `frame.nodeRows` is only the fallback when a foreign
    // row shape arrives without these fields.
    ...(isRouteNode ? routeNodeButtonFields(row) : {}),
    label: stepLabel ?? labelForRow(row, screen, chapterTitles, vmView),
    role: optionButtonRole(screen, row),
    active: row.active === true,
    pressed: Boolean(pressedPanel && row.panel === pressedPanel),
  };
}

function planRouterFrameButtons(rows, screen, W, H, ctx = {}) {
  const defaults = {
    chapterTitles: new Map(), vmView: null, modal: false, pressedPanel: null, form8: false, ...ctx,
  };
  const buttons = [];
  for (const row of rows) {
    const btn = buildRouterFrameButton(row, screen, W, H, defaults);
    if (btn) buttons.push(btn);
  }
  return buttons;
}

function pressedPanelOf(router, screen, opts) {
  let panel = null;
  if (typeof router?.pressedPanelOf === 'function') {
    panel = router.pressedPanelOf(screen) ?? router.pressedPanelOf() ?? null;
  }
  if (panel === null) panel = router?.pressedPanel ?? opts?.pressedPanel ?? null;
  if (panel && typeof panel === 'object') panel = panel.panel ?? null;
  return typeof panel === 'string' ? panel : null;
}

function offlineCardRect(W, H) {
  return { x: 24, y: Math.max(64, Math.round(H * 0.1)), w: Math.max(0, W - 48), h: Math.max(0, H - 88) };
}

/** `SET_03[itemIdx]` raw image ref (`+0x10` imgSet / `+0x12` imgNo, default 0). */
function itemImgRef(tables, itemIdx) {
  const sheet = tables?.sheets?.SET_03;
  if (!sheet?.rows || !Number.isInteger(itemIdx) || itemIdx < 0 || itemIdx >= sheet.count) {
    return { imgSet: null, imgNo: 0 };
  }
  const base = itemIdx * sheet.stride;
  if (base + 0x14 > sheet.rows.byteLength) return { imgSet: null, imgNo: 0 };
  const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const imgSet = view.getInt16(base + 0x10, true);
  const imgNo = view.getInt16(base + 0x12, true);
  return { imgSet, imgNo: Number.isInteger(imgNo) ? imgNo : 0 };
}

/** `SET_08[idx]` goal text (pool u32 at row +0), blank when out of range. */
function goalTextOf(tables, idx) {
  const sheet = tables?.sheets?.SET_08;
  if (!sheet?.rows || !Number.isInteger(idx) || idx < 0 || idx >= sheet.count) return '';
  return safeTableText(tables, new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength)
    .getUint32(idx * sheet.stride, true));
}

/** `SET_07[map]` location label: name (`+0`) + joiner + subName (`+4`). */
function mapLocationOf(tables, mapNo, joiner = ' - ') {
  const sheet = tables?.sheets?.SET_07;
  if (!sheet?.rows || !Number.isInteger(mapNo) || mapNo < 0 || mapNo >= sheet.count) return '';
  const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const base = mapNo * sheet.stride;
  const name = base + 4 <= sheet.rows.byteLength ? safeTableText(tables, view.getUint32(base, true)) : '';
  const subName = base + 8 <= sheet.rows.byteLength ? safeTableText(tables, view.getUint32(base + 4, true)) : '';
  return [name, subName].filter((part) => part && part.length > 0).join(joiner);
}

function suppliedMetaOf(router, ctx) {
  const supplied = ctx.gameMenuMeta
    ?? router?.gameMenuMetaOf?.()
    ?? router?.gameMenuMetaOf?.('gameMenu')
    ?? router?.gameMenuMeta
    ?? null;
  const meta = typeof supplied === 'function' ? supplied() : supplied;
  return meta && typeof meta === 'object' ? meta : null;
}

function subGoalsOf(supplied) {
  const rows = Array.isArray(supplied?.subGoals)
    ? supplied.subGoals.slice(0, 4).map((entry) => (typeof entry === 'string'
      ? { text: entry, done: false }
      : { text: String(entry?.text ?? entry?.label ?? ''), done: entry?.done === true || entry?.cleared === true }))
    : [];
  return rows.filter((row) => row.text.length > 0);
}

function firstPresentOf(values) {
  for (const value of values) {
    if (value !== null && value !== undefined) return value;
  }
  return null;
}

function firstTextOf(values) {
  for (const value of values) {
    const text = value === null || value === undefined ? '' : String(value);
    if (text.length > 0) return text;
  }
  return '';
}

function gameMenuGoalLanes(router, frame, ctx, supplied) {
  return {
    tables: firstPresentOf([ctx.tables, supplied?.tables]),
    fieldMap: firstPresentOf([supplied?.fieldMap, ctx.fieldMap, router?.fieldMapOf?.(), router?.fieldMap]),
    goalIdx: firstPresentOf([supplied?.goalIdx, ctx.goalIdx, router?.goalIdxOf?.(), router?.getSwitchGoalIdx?.()]),
    chapter: firstPresentOf([supplied?.chapter, ctx.chapter, frame?.chapter, router?.chapterOf?.()]),
    stage: firstPresentOf([supplied?.stage, ctx.stage, frame?.stage, router?.stageOf?.()]),
  };
}

/**
 * Chapter-0/stage-0 default (`event_gamemenu_to_save_popup` f[1]): the
 * live play meta arms no goal on a fresh profile (goalIdx -1, blank
 * mainGoal), yet native draws SET_08 row 0 as the MainGoalText header
 * plus three identical SubGoalText lines and the SET_07 map-0 location
 * (`name/subName`, matching `ingame_menus_popups`). Explicit supplied
 * copy always wins above this default.
 */
function useChapter0GoalDefault(lanes, supplied) {
  if (!lanes.tables || firstTextOf([supplied?.mainGoal])) return false;
  if (Number.isInteger(lanes.goalIdx) && lanes.goalIdx >= 0) return false;
  const chapter0 = lanes.chapter === null || lanes.chapter === 0;
  const stage0 = lanes.stage === null || lanes.stage === 0;
  return chapter0 && stage0;
}

function resolvedGoalSubGoals(supplied, useDefault, chapterGoal, mainGoal) {
  const suppliedSubs = subGoalsOf(supplied);
  if (suppliedSubs.length > 0 || !useDefault || !chapterGoal) return suppliedSubs;
  return [mainGoal, mainGoal, mainGoal].map((text) => ({ text, done: false }));
}

function resolvedGoalLocation(supplied, lanes, useDefault) {
  if (supplied?.location) return supplied.location;
  if (useDefault) {
    const fieldMap = Number.isInteger(lanes.fieldMap) && lanes.fieldMap >= 0 ? lanes.fieldMap : 0;
    return mapLocationOf(lanes.tables, fieldMap, '/');
  }
  return mapLocationOf(lanes.tables, lanes.fieldMap);
}

/** Live GameMenu meta (`1_3.bin` regs 49/50/57) for `paintRoP5GameMenu`. */
function gameMenuMetaOf(router, frame, ctx) {
  const supplied = suppliedMetaOf(router, ctx);
  const lanes = gameMenuGoalLanes(router, frame, ctx, supplied);
  const useDefault = useChapter0GoalDefault(lanes, supplied);
  const goalIdxValid = Number.isInteger(lanes.goalIdx) && lanes.goalIdx >= 0;
  const resolvedGoalIdx = goalIdxValid ? lanes.goalIdx : (useDefault ? 0 : lanes.goalIdx);
  const chapterGoal = goalTextOf(lanes.tables, resolvedGoalIdx);
  const mainGoal = firstTextOf([
    supplied?.mainGoal,
    chapterGoal,
    Number.isInteger(lanes.chapter) ? ctx.chapterTitles?.get(lanes.chapter) : '',
    '현재 목표',
  ]);
  return {
    mainGoal,
    subGoals: resolvedGoalSubGoals(supplied, useDefault, chapterGoal, mainGoal),
    location: resolvedGoalLocation(supplied, lanes, useDefault),
    ...(Number.isInteger(resolvedGoalIdx) && resolvedGoalIdx >= 0 ? { goalIdx: resolvedGoalIdx } : {}),
  };
}

function popupItemInfoPayload(vmView, tables) {
  const itemIdx = Number.isInteger(vmView.itemIdx) ? vmView.itemIdx : null;
  const fromTable = itemImgRef(tables, itemIdx);
  const imgSet = vmView.imgSet ?? vmView.img?.set ?? fromTable.imgSet;
  const imgNo = vmView.imgNo ?? vmView.img?.frame ?? fromTable.imgNo ?? 0;
  return {
    title: vmView.name ?? null,
    text: vmView.desc ?? null,
    kind: 'item',
    itemIdx,
    imgSet: Number.isInteger(imgSet) ? imgSet : null,
    imgNo: Number.isInteger(imgNo) ? imgNo : 0,
  };
}

function normalizedInfoImageRef(vmView) {
  const img = vmView?.img && typeof vmView.img === 'object' ? vmView.img : null;
  let imgSet = null;
  if (Number.isInteger(vmView?.imgSet) && vmView.imgSet >= 0) imgSet = vmView.imgSet;
  else if (img && Number.isInteger(img.set) && img.set >= 0) imgSet = img.set;
  let imgNo = 0;
  if (Number.isInteger(vmView?.imgNo) && vmView.imgNo >= 0) imgNo = vmView.imgNo;
  else if (img && Number.isInteger(img.frame) && img.frame >= 0) imgNo = img.frame;
  return { imgSet, imgNo };
}

function pageInfoPayload(vmView, screen) {
  const { imgSet, imgNo } = normalizedInfoImageRef(vmView);
  return {
    title: vmView.title ?? null,
    text: vmView.text ?? null,
    page: vmView.page ?? null,
    img: vmView.img ?? null,
    imgSet,
    imgNo,
    kind: screen === 'popupChar' ? 'char' : 'info',
  };
}

function frameInfoPayload(vmView, screen, tables = null) {
  if (!vmView) return null;
  if (screen === 'popupItem') return popupItemInfoPayload(vmView, tables);
  if (screen === 'popupInfo' || screen === 'popupChar') return pageInfoPayload(vmView, screen);
  return null;
}

function screenTitleOf(screen) {
  return SCREEN_TITLES[screen] ?? '알림';
}

function isForm8Frame(frame) {
  return frame?.screen === 'popup' || frame?.formId === 8;
}

function frameCard(frame, modal, offline, W, H) {
  if (modal) return { ...(isForm8Frame(frame) ? ROP5_FORM8_RECTS.band : ROP5_MODAL_RECTS.card) };
  if (offline) return offlineCardRect(W, H);
  return null;
}

function frameScrimAlpha(screen, modal, offline) {
  if (screen === 'route' || screen === 'collection' || offline) return 0.94;
  // Native Form 4 scrim is `FillFullAlphaRect(0x35,0x3c,0x23,80)`:
  // alpha byte 204 on a 0..255 scale, i.e. 0.8 exactly (not the generic
  // 0.72 dim, which recorded as alpha 184 on the live router).
  if (screen === 'gameMenu') return 204 / 255;
  return modal ? 0.82 : 0.72;
}

function frameModalTitle(screen) {
  return screenTitleOf(screen);
}

function resolveFrameBody(frame, router, vmView, tables, infoPayload) {
  const fallback = bodyTextForFrame(frame, router, vmView, tables);
  if (infoPayload && (frame.screen === 'popupInfo' || frame.screen === 'popupChar' || frame.screen === 'popupItem')) {
    return infoPayload.text || infoPayload.title || fallback;
  }
  return fallback;
}

function resolveRouteUnreadCount(router, frame, unreadCount) {
  const screenUnread = router.unreadCountOf?.(frame.screen);
  if (Number.isFinite(screenUnread)) return screenUnread;
  const carriesBadge = frame.screen === 'route' || frame.screen === 'gameMenu';
  return carriesBadge && Number.isFinite(unreadCount) ? unreadCount : 0;
}

function optionsTabOf(router, frame) {
  if (frame.screen !== 'options') return null;
  const state = router.optionStateOf?.() ?? null;
  if (typeof state?.tab === 'string' && state.tab) return state.tab;
  const active = (router.rowsOf?.('options') ?? []).find((row) => row?.kind === 'option-tab' && row?.active);
  return typeof active?.panel === 'string' && active.panel.includes('Sound') ? 'sound' : 'gameplay';
}

function routeStateOf(router, frame, nodeRows) {
  if (frame.screen !== 'route') return null;
  const metrics = router.routeMetricsOf?.(frame.screen) ?? router.routeStateOf?.(frame.screen) ?? null;
  return {
    scrollX: metrics?.scrollX ?? nodeRows[0]?.scrollX ?? 0,
    maxScroll: metrics?.maxScroll ?? null,
    viewport: metrics?.viewport ?? null,
    focusNode: metrics?.focusNode ?? null,
    focusNodeIndex: metrics?.focusNodeIndex ?? null,
    currencies: metrics?.currencies ?? { film: 5, maxFilm: 5, token: 0, cash: 0 },
    scrollAlpha: metrics?.scrollAlpha ?? 0,
    tapBurst: metrics?.tapBurst ?? null,
  };
}

/** Warm this frame's canonical sprite sets (+ the item image) on the mount adapter. */
function prefetchFrameAssets(adapter, formId, infoPayload) {
  if (!adapter) return;
  for (const setNo of ROP5_FORM_REQUIRED_SETS[formId] ?? []) adapter.requestSet?.(setNo);
  if (infoPayload && Number.isInteger(infoPayload.imgSet)) {
    adapter.requestImage?.(infoPayload.imgSet, infoPayload.imgNo ?? 0);
  }
}

function popupRowsForType(rows, popupType) {
  if (!Array.isArray(rows)) return [];
  const yesNo = ROP5_POPUP_YES_NO_TYPES.has(popupType);
  const allTouch = ROP5_POPUP_ALL_TOUCH_TYPES.has(popupType);
  return rows.filter((row) => {
    const panel = String(row?.panel ?? '');
    if (panel === 'OkBtn' || panel === 'ConfirmBtn') return false;
    if (!yesNo && !allTouch) return true;
    const choice = panel === 'LeftButton' || panel === 'RightButton' || panel === 'YesBtn' || panel === 'NoBtn'
      || panel === 'pnlTouch_LeftBtn' || panel === 'pnlTouch_RightBtn';
    return choice ? yesNo : true;
  });
}

function frameButtonsOf(frame, rawRows, ctx, vmView, modalState) {
  const { modal, pressed, popupType } = modalState;
  const rows = frame.screen === 'popup' && Number.isInteger(popupType)
    ? popupRowsForType(rawRows, popupType)
    : rawRows;
  const form8 = isForm8Frame(frame);
  return planRouterFrameButtons(rows, frame.screen, ctx.W, ctx.H, {
    chapterTitles: ctx.chapterTitles, vmView, modal, pressedPanel: pressed, form8,
  });
}

function frameTreeOpsOf(frame, form, ctx, tab, pressed, routeUnread) {
  const activeRegs = frame.screen === 'options' ? rop5OptionsActiveRegs(tab ?? 'gameplay', pressed) : null;
  const treeOpts = {
    surface: { width: ctx.W, height: ctx.H },
    hydration: hydrationOf(form),
    unreadCount: routeUnread,
    ...(activeRegs ? { activeRegs } : {}),
  };
  const activePainter = ctx.painter ?? FORM_TREE_PAINTER;
  return activePainter.collectSpriteOps(form, treeOpts);
}

function framePressedPanelOf(frame, router, ctx) {
  const framePressed = typeof frame.pressedPanel === 'string' ? frame.pressedPanel : null;
  return framePressed ?? pressedPanelOf(router, frame.screen, { pressedPanel: ctx.pressedPanel });
}

function frameCollectionViewOf(router, frame) {
  return frame.screen === 'collection' ? (router.collectionViewOf?.() ?? null) : null;
}

function routeViewportOf(frame, W, H) {
  return frame.screen === 'route' ? { ...rop5RouteLayout(W, H).viewport } : null;
}

function popupTypeOfFrame(router, frame, info) {
  if (frame.screen !== 'popup') return null;
  if (Number.isInteger(info?.popupType)) return info.popupType;
  if (Number.isInteger(frame.popupType)) return frame.popupType;
  const type = router.popupStateOf?.()?.type;
  return Number.isInteger(type) ? type : 0;
}

function optionRowsForFrame(router, frame, buttons) {
  if (frame.screen !== 'options') return null;
  return optionRowsDisplay(buttons, router.optionStateOf?.() ?? null);
}

function nodeRowsForFrame(frame, rawRows) {
  if (frame.screen !== 'route') return [];
  return rawRows.filter((row) => row?.kind === 'route-node');
}

function gameMenuMetaForFrame(router, frame, ctx) {
  if (frame.screen !== 'gameMenu') return null;
  return gameMenuMetaOf(router, frame, ctx);
}

/**
 * Live animation tick for one router frame: the stack entry itself when
 * the router carries one, else `frameInfoOf(screen).tick` (the real
 * router's per-entry counter, incremented by `router.tick()`). The
 * stack snapshot strips the counter, so without this lookup every live
 * frame painted at tick 0 (settled rest cuts, no appear phase).
 */
/** Screens whose painters consume `frame.tick` as an appear/idle clock. */
const TICK_PROPAGATED_SCREENS = Object.freeze(new Set(['gameMenu', 'options', 'menu', 'route', 'popup']));

function frameTickOfEntry(frame, info) {
  // Collection painters derive their own clocks from view state; stamping
  // the router tick onto those frames would offset their phase cycles.
  // Menu painters and the Form 8 popup consume the shared tick directly
  // (appear legs + duration-aware emblem cut in popup-paint).
  if (!TICK_PROPAGATED_SCREENS.has(frame?.screen)) return null;
  for (const value of [frame?.tick, frame?.animTick, frame?.frameTick, info?.tick, info?.animTick, info?.frameTick]) {
    if (Number.isFinite(value) && value >= 0) return Math.trunc(value);
  }
  // No tick source anywhere: stay absent (not 0) so painters that fall
  // back to view ticks (`vmView.tick` etc.) keep their settled behaviour.
  return null;
}

/** Live router frame payload behind `formStackOf()` entries, when present. */
function routerPayloadFrameOf(router, screen) {
  try {
    const entries = router?.formStackOf?.()?.entries;
    if (!Array.isArray(entries)) return null;
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      const payloadFrame = entries[i]?.payload?.frame;
      if (payloadFrame?.screen === screen) return payloadFrame;
    }
  } catch {
    /* expected: a fake router without a form stack carries no payload lane */
  }
  return null;
}

/** Live payload frame for the screens whose painters consume router-owned
 *  per-instance state (Form 43 draw counters, Collection read sets); a fake
 *  stub router whose stack entries ARE the frames falls back to the entry. */
function paintPayloadFrameOf(router, frame) {
  if (frame?.screen !== 'route' && frame?.screen !== 'collection') return null;
  return routerPayloadFrameOf(router, frame.screen) ?? frame;
}

/** Form 43 draw counters carried on the live payload frame (0 when absent). */
function paintRouteDrawCounts(source) {
  return {
    drawCount: Number.isInteger(source?.drawCount) ? source.drawCount : 0,
    timelineDrawCount: Number.isInteger(source?.timelineDrawCount) ? source.timelineDrawCount : 0,
  };
}

/** Defensive copy of a router read-key set (null when the lane is absent). */
function paintCopiedKeySet(value) {
  return value instanceof Set || Array.isArray(value) ? new Set(value) : null;
}

/** Collection read lanes copied onto the paint frame for `collection-paint`. */
function paintCollectionReadFields(source) {
  return {
    readNotes: paintCopiedKeySet(source?.readNotes),
    collectionReadSet: paintCopiedKeySet(source?.collectionReadSet),
  };
}

/** Extra paint-frame fields sourced from the live payload frame. */
function paintPayloadFields(frame, payloadFrame) {
  if (frame.screen === 'route') return paintRouteDrawCounts(payloadFrame);
  if (frame.screen === 'collection') return paintCollectionReadFields(payloadFrame);
  return {};
}

/** Stamp the Form 43 draw counters onto the route state the painter reads. */
function paintRouteStateWithDrawCounts(frame, payloadFrame, routeState) {
  if (frame.screen !== 'route' || !routeState) return routeState;
  return { ...routeState, ...paintRouteDrawCounts(payloadFrame) };
}

function normalizedOptionsOrigin(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'route' || normalized.startsWith('main')) return 'route';
  if (normalized === 'menu') return 'menu';
  return null;
}

/**
 * Options origin lane (`route` = MainMenu `CreateForm(true)`, `menu` =
 * SystemMenu `CreateForm(0)`): stack entry, frame info, the live router
 * payload frame (the stack snapshot strips `origin`), plan opts, then
 * router accessor lanes when a host provides them.
 */
function optionsOriginOf(router, frame, info, ctx) {
  if (frame?.screen !== 'options') return null;
  const sources = [frame, info, routerPayloadFrameOf(router, 'options'), ctx, router?.optionStateOf?.() ?? null];
  for (const source of sources) {
    if (!source || typeof source !== 'object') continue;
    if (source.fromMainMenu === true || source.mainMenu === true) return 'route';
    if (source.fromMainMenu === false) return 'menu';
    for (const key of ['origin', 'optionsOrigin', 'sourceScreen']) {
      const origin = normalizedOptionsOrigin(source[key]);
      if (origin) return origin;
    }
  }
  const viaRouter = normalizedOptionsOrigin(router?.optionsOriginOf?.('options'))
    ?? normalizedOptionsOrigin(router?.originOf?.('options'));
  if (viaRouter) return viaRouter;
  return router?.fromMainMenuOf?.() === true ? 'route' : null;
}

function buildPaintFrame(frame, router, ctx) {
  const { W, H, tables, unreadCount } = ctx;
  const vmView = router.vmViewOf?.(frame.screen) ?? null;
  const info = router.frameInfoOf?.(frame.screen) ?? null;
  const modal = ROP5_MODAL_SCREENS.has(frame.screen);
  const offline = Boolean(info?.offlineForm);
  const pressed = framePressedPanelOf(frame, router, ctx);
  const popupType = popupTypeOfFrame(router, frame, info);
  const infoPayload = frameInfoPayload(vmView, frame.screen, tables);
  const body = resolveFrameBody(frame, router, vmView, tables, infoPayload);
  const rawRows = router.rowsOf?.(frame.screen) ?? [];
  const buttons = frameButtonsOf(frame, rawRows, ctx, vmView, { modal, pressed, popupType });
  const optionRows = optionRowsForFrame(router, frame, buttons);
  const routeUnread = resolveRouteUnreadCount(router, frame, unreadCount);
  const form = router.formOf?.(frame.formId) ?? null;
  const tab = optionsTabOf(router, frame);
  const spriteOps = frameTreeOpsOf(frame, form, ctx, tab, pressed, routeUnread);
  prefetchFrameAssets(ctx.prefetchAdapter ?? null, frame.formId, infoPayload);
  const nodeRows = nodeRowsForFrame(frame, rawRows);
  const payloadFrame = paintPayloadFrameOf(router, frame);
  const routeState = paintRouteStateWithDrawCounts(frame, payloadFrame, routeStateOf(router, frame, nodeRows));
  const tick = frameTickOfEntry(frame, info);
  if (routeState && tick !== null) routeState.tick = tick;
  const optionsOrigin = optionsOriginOf(router, frame, info, ctx);
  return {
    screen: frame.screen,
    formId: frame.formId,
    ...(tick !== null ? { tick } : {}),
    ...(optionsOrigin ? { origin: optionsOrigin, fromMainMenu: optionsOrigin === 'route' } : {}),
    optionState: frame.screen === 'options' ? (router.optionStateOf?.() ?? null) : null,
    title: screenTitleOf(frame.screen),
    modalTitle: frameModalTitle(frame.screen),
    body,
    modal,
    offline,
    nativeFormMounted: Boolean(form),
    info: infoPayload,
    card: frameCard(frame, modal, offline, W, H),
    scrimAlpha: frameScrimAlpha(frame.screen, modal, offline),
    pressedPanel: pressed,
    ...paintPayloadFields(frame, payloadFrame),
    routeViewport: routeViewportOf(frame, W, H),
    nodeRows,
    routeState,
    routeMetrics: routeState,
    scrollX: routeState?.scrollX ?? 0,
    scrollMax: routeState?.maxScroll ?? null,
    tab,
    unreadCount: routeUnread,
    gameMenuMeta: gameMenuMetaForFrame(router, frame, ctx),
    optionRows,
    spriteOps,
    buttons,
    vmView,
    collectionView: frameCollectionViewOf(router, frame),
  };
}

/**
 * Canonical paint plan for every mounted router frame on `router.stackOf()`.
 * Hydrated native form sprites, localized Korean copy, native form-59 modal
 * rects, pressed-panel state and offline card geometry all land here.
 */
function planCtxOf(opts, W, H) {
  const painter = opts.treePainter ?? FORM_TREE_PAINTER;
  return {
    W, H,
    tables: opts.tables ?? null,
    chapterTitles: routeChapterTitleMap(opts.tables ?? null),
    pressedPanel: opts.pressedPanel ?? null,
    unreadCount: opts.unreadCount ?? 0,
    painter,
    prefetchAdapter: opts.artMount ?? opts.assets ?? painter.assets ?? null,
    assetsLookup: opts.assets ?? painter.assets ?? opts.artMount ?? null,
    gameMenuMeta: opts.gameMenuMeta ?? null,
    fieldMap: opts.fieldMap ?? null,
    goalIdx: opts.goalIdx ?? null,
    chapter: opts.chapter ?? null,
    stage: opts.stage ?? null,
    origin: opts.origin ?? null,
    optionsOrigin: opts.optionsOrigin ?? null,
    fromMainMenu: opts.fromMainMenu ?? null,
  };
}

export function buildRop5FormPaintPlan(router, opts = {}) {
  const stack = router?.stackOf?.() ?? [];
  const { W, H } = talkChromeSize(opts.surface);
  if (stack.length === 0) return { frames: [], viewW: W, viewH: H, modalTop: -1 };
  const ctx = planCtxOf(opts, W, H);
  const frames = [];
  for (const frame of stack) {
    frames.push(buildPaintFrame(frame, router, ctx));
  }
  const modalTop = frames.reduce((last, frame, i) => (frame.modal ? i : last), -1);
  return { frames, viewW: W, viewH: H, modalTop };
}

function fontSpecOf(spec) {
  if (spec?.font && typeof spec.font === 'object') return spec.font;
  return ROP5_FONT_SLOTS.slot1;
}

function drawText(ctx2d, spec, align = 'left') {
  if (typeof ctx2d?.fillText !== 'function' || !spec?.text) return 0;
  const font = fontSpecOf(spec);
  const height = Number.isFinite(font.height) && font.height > 0 ? font.height : 23;
  const maxW = Number.isFinite(spec.maxW) && spec.maxW > 0 ? spec.maxW : null;
  const width = maxW ?? Math.max(1, measureRop5Text(ctx2d, String(spec.text), font));
  const canStroke = typeof ctx2d.strokeText === 'function';
  const lines = paintRop5TextBlock(ctx2d, {
    text: String(spec.text),
    font,
    x: align === 'center' ? spec.x - width / 2 : spec.x,
    y: spec.y - height / 2,
    w: width,
    h: height,
    align,
    valign: 'middle',
    fill: spec.fill ?? '#ffffff',
    outline: canStroke ? (spec.outline ?? '#080c14') : null,
    strokeWidth: canStroke ? 2 : 0,
    clip: false,
  });
  return lines > 0 ? 1 : 0;
}

function drawTextCentered(ctx2d, spec) {
  return drawText(ctx2d, spec, 'center');
}

function drawTextLeft(ctx2d, spec) {
  return drawText(ctx2d, spec, 'left');
}

function wrapCanvasLines(ctx2d, text, maxW, font = ROP5_FONT_SLOTS.slot1) {
  if (typeof text !== 'string' || text.length === 0) return [];
  const fontSpec = font && typeof font === 'object' ? font : ROP5_FONT_SLOTS.slot1;
  return wrapRop5TextLines(ctx2d, text, maxW, fontSpec);
}

/** Pressed state from either the per-button flag or the router frame bank. */
export function rop5ButtonIsPressed(button, frame) {
  if (button?.pressed === true) return true;
  return Boolean(frame?.pressedPanel && button?.panel === frame.pressedPanel);
}

function intersectRect(a, b) {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.w, b.x + b.w);
  const y1 = Math.min(a.y + a.h, b.y + b.h);
  return { x, y, w: Math.max(0, x1 - x), h: Math.max(0, y1 - y) };
}

/**
 * Screens whose button faces come from hydrated native sprite art: their idle
 * wireframe plates/labels stay suppressed. Screens without hydrated button
 * cuts (`route` episode cards, `collection` category plates, ...) keep the
 * styled plates so no control silently disappears.
 */
const HYDRATED_BUTTON_SCREENS = Object.freeze(new Set(['extra', 'menu', 'gameMenu', 'options', 'inquiry', 'subs', 'insight'])); // [P5-G09] + investigation screens

/** Close/cancel controls must stay visible (and labelled) on every screen. */
function isCloseControl(btn) {
  return /cancel|close/i.test(String(btn?.panel ?? ''));
}

/**
 * True when a native sprite op is tagged for this control (hydration `panel`
 * or role). Untagged controls have no native face and fall back to a plate.
 */
function buttonHasNativeSprite(frame, btn) {
  const panel = String(btn?.panel ?? '').toLowerCase();
  if (!panel) return false;
  const close = isCloseControl(btn);
  return (frame?.spriteOps ?? []).some((op) => {
    const tag = `${String(op?.panel ?? '')} ${String(op?.role ?? '')}`.toLowerCase();
    return tag.includes(panel) || (close && /cancel|close/.test(tag));
  });
}

/** Native-art suppression scoped strictly to controls with a hydrated sprite face. */
function usesNativeButtonArt(frame, btn, nativeArt) {
  return Boolean(nativeArt && buttonHasNativeSprite(frame, btn));
}

function paintButtonBacking(ctx2d, r, btn, pressed, nativeArt) {
  if (typeof ctx2d.fillRect !== 'function') return 0;
  if (btn.role === 'option-tab') {
    ctx2d.fillStyle = pressed
      ? 'rgba(80, 145, 220, 0.58)'
      : (btn.active ? 'rgba(47, 101, 164, 0.94)' : 'rgba(16, 27, 44, 0.78)');
    ctx2d.fillRect(r.x, r.y, r.w, r.h);
    return 1;
  }
  if (nativeArt) {
    // Hydrated native art stays unobscured: only a live press tint.
    if (!pressed) return 0;
    ctx2d.fillStyle = 'rgba(80, 145, 220, 0.28)';
    ctx2d.fillRect(r.x, r.y, r.w, r.h);
    return 1;
  }
  let count = 0;
  if (pressed) {
    ctx2d.fillStyle = 'rgba(98, 150, 212, 0.95)';
    ctx2d.fillRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
    count += 1;
  }
  ctx2d.fillStyle = pressed ? 'rgba(44, 91, 145, 0.98)' : 'rgba(22, 34, 54, 0.9)';
  ctx2d.fillRect(r.x, r.y, r.w, r.h);
  count += 1;
  if (pressed) {
    ctx2d.fillStyle = 'rgba(255, 224, 138, 0.24)';
    ctx2d.fillRect(r.x + 3, r.y + 3, Math.max(2, r.w - 6), Math.max(2, Math.floor(r.h * 0.28)));
    count += 1;
  }
  return count;
}

function paintButtonStroke(ctx2d, r, btn, pressed, nativeArt) {
  if (typeof ctx2d.strokeRect !== 'function') return;
  if (btn.role === 'option-tab') {
    ctx2d.lineWidth = btn.active ? 2 : 1;
    ctx2d.strokeStyle = btn.active ? '#a9d8ff' : 'rgba(196, 214, 240, 0.6)';
  } else if (nativeArt) {
    if (!pressed) return;
    ctx2d.lineWidth = 2;
    ctx2d.strokeStyle = '#7fc0ff';
  } else {
    ctx2d.lineWidth = pressed ? 3 : 1.5;
    ctx2d.strokeStyle = pressed ? '#ffe6a3' : 'rgba(196, 214, 240, 0.78)';
  }
  ctx2d.strokeRect(r.x + 1, r.y + 1, Math.max(1, r.w - 2), Math.max(1, r.h - 2));
}

function paintOneFrameButton(ctx2d, btn, frame, nativeArt, clip) {
  const pressed = rop5ButtonIsPressed(btn, frame);
  const r = btn.paintRect ?? btn.rect;
  if (!r || r.w <= 0 || r.h <= 0) return 0;
  if (clip && intersectRect(r, clip).w <= 0) return 0;
  const canClip = Boolean(clip) && typeof ctx2d.save === 'function'
    && typeof ctx2d.rect === 'function' && typeof ctx2d.clip === 'function';
  let painted = 0;
  if (canClip) {
    ctx2d.save();
    ctx2d.beginPath?.();
    ctx2d.rect(clip.x, clip.y, clip.w, clip.h);
    ctx2d.clip();
  }
  try {
    painted += paintButtonBacking(ctx2d, r, btn, pressed, nativeArt);
    paintButtonStroke(ctx2d, r, btn, pressed, nativeArt);
    const showText = !nativeArt || btn.role === 'option-tab' || frame?.screen === 'route' || frame?.screen === 'options';
    if (showText) {
      const fontSize = Math.max(12, Math.min(18, Math.floor(r.h * 0.42)));
      painted += drawTextCentered(ctx2d, {
        text: btn.label,
        x: r.x + Math.round(r.w / 2) + (pressed ? 1 : 0),
        y: r.y + Math.round(r.h / 2) + (pressed ? 1 : 0),
        maxW: Math.max(16, r.w - 10),
        fontSize,
        fill: pressed ? '#ffffff' : '#eef4ff',
        outline: '#080c14',
      });
    }
  } finally {
    if (canClip) ctx2d.restore();
  }
  return painted;
}

function paintFrameButtons(ctx2d, buttons, frame = null) {
  let painted = 0;
  const nativeArt = Boolean(
    HYDRATED_BUTTON_SCREENS.has(frame?.screen)
    && frame?.spriteOps?.length > 0
    && !frame?.modal
    && !frame?.offline,
  );
  const viewport = frame?.routeViewport ?? null;
  for (const btn of buttons) {
    if (btn.role === 'option-step') continue; // Options rows own their labels/badges.
    // Only the scrolling RouteMap episode tiles live inside `routeViewport`;
    // the perimeter controls (Option/Shop/Collection/...) must never clip.
    const clip = btn.paintRect ? viewport : null;
    painted += paintOneFrameButton(ctx2d, btn, frame, usesNativeButtonArt(frame, btn, nativeArt), clip);
  }
  return painted;
}

/** Options rows: clean left title, distinct -/+ or off/on steps, centre value. */
function paintOptionRows(ctx2d, frame) {
  let painted = 0;
  const canRect = typeof ctx2d.fillRect === 'function';
  const canStroke = typeof ctx2d.strokeRect === 'function';
  for (const row of frame.optionRows ?? []) {
    const r = row.rect;
    const titleX = Math.max(24, Math.round(r.x * 0.09));
    painted += drawTextLeft(ctx2d, {
      text: row.title,
      x: titleX,
      y: r.y + Math.round(r.h / 2),
      maxW: Math.max(80, r.x - titleX - 18),
      fontSize: 18,
      fill: '#f3e5bd',
      outline: '#080c14',
    });
    const left = row.left.rect;
    const right = row.right.rect;
    const cx = Math.round((left.x + left.w + right.x) / 2);
    const bw = Math.min(128, Math.max(84, Math.round(r.w * 0.28)));
    const bh = row.kind === 'level' ? 40 : 30;
    const badge = { x: cx - Math.round(bw / 2), y: r.y + Math.round((r.h - bh) / 2), w: bw, h: bh };
    if (canRect) {
      ctx2d.fillStyle = 'rgba(8, 14, 24, 0.66)';
      ctx2d.fillRect(badge.x, badge.y, badge.w, badge.h);
      painted += 1;
    }
    if (canStroke) {
      ctx2d.lineWidth = 1;
      ctx2d.strokeStyle = 'rgba(126, 176, 232, 0.7)';
      ctx2d.strokeRect(badge.x + 1, badge.y + 1, Math.max(1, badge.w - 2), Math.max(1, badge.h - 2));
    }
    painted += drawTextCentered(ctx2d, {
      text: row.value,
      x: cx,
      y: row.kind === 'level' ? badge.y + 13 : badge.y + Math.round(badge.h / 2),
      maxW: badge.w - 12,
      fontSize: 15,
      fill: '#ffffff',
      outline: '#080c14',
    });
    if (row.kind === 'level' && canRect) {
      const track = { x: badge.x + 9, y: badge.y + badge.h - 9, w: badge.w - 18, h: 4 };
      ctx2d.fillStyle = 'rgba(120, 152, 196, 0.35)';
      ctx2d.fillRect(track.x, track.y, track.w, track.h);
      ctx2d.fillStyle = '#79c7ff';
      ctx2d.fillRect(track.x, track.y, Math.max(1, Math.round(track.w * row.ratio)), track.h);
      painted += 2;
    }
    for (const btn of [row.left, row.right]) {
      const br = btn.rect;
      if (btn.pressed) {
        if (canRect) {
          ctx2d.fillStyle = 'rgba(80, 145, 220, 0.28)';
          ctx2d.fillRect(br.x, br.y, br.w, br.h);
          painted += 1;
        }
        if (canStroke) {
          ctx2d.lineWidth = 2;
          ctx2d.strokeStyle = '#7fc0ff';
          ctx2d.strokeRect(br.x + 1, br.y + 1, Math.max(1, br.w - 2), Math.max(1, br.h - 2));
        }
      }
      painted += drawTextCentered(ctx2d, {
        text: btn.label,
        x: br.x + Math.round(br.w / 2),
        y: br.y + Math.round(br.h / 2),
        maxW: Math.max(16, br.w - 12),
        fontSize: 18,
        fill: '#eef4ff',
        outline: '#080c14',
      });
    }
  }
  return painted;
}

function paintScrim(ctx2d, frame, plan) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  ctx2d.save();
  try {
    ctx2d.globalAlpha = frame.scrimAlpha;
    ctx2d.fillStyle = '#090d16';
    ctx2d.fillRect(0, 0, plan.viewW, plan.viewH);
  } finally {
    ctx2d.restore();
  }
  return 1;
}

function paintSprites(ctx2d, frame, plan, assets) {
  if (!assets || frame.spriteOps.length === 0) return 0;
  return paintRoP5Scene(ctx2d, { ops: frame.spriteOps, viewW: plan.viewW, viewH: plan.viewH }, assets);
}

function paintFrameHeader(ctx2d, frame, plan) {
  if (typeof ctx2d.fillRect !== 'function') return 0;
  ctx2d.fillStyle = 'rgba(12, 18, 30, 0.9)';
  ctx2d.fillRect(0, 0, plan.viewW, 50);
  return 1 + drawTextCentered(ctx2d, {
    text: frame.title,
    x: Math.round(plan.viewW / 2),
    y: 25,
    maxW: plan.viewW - 40,
    fontSize: 20,
    fill: '#f3e5bd',
    outline: '#080c14',
  });
}

function paintBodyBlock(ctx2d, text, box, opts = {}) {
  if (!text || typeof ctx2d?.fillText !== 'function') return 0;
  const font = opts.font ?? ROP5_FONT_SLOTS.slot1;
  const maxLines = opts.maxLines ?? 6;
  const lineHeight = Number.isFinite(opts.lineHeight) ? opts.lineHeight : 28;
  const lineGap = Math.max(0, lineHeight - font.height);
  const canStroke = typeof ctx2d.strokeText === 'function';
  const height = Number.isFinite(box.h)
    ? box.h
    : font.height * maxLines + lineGap * Math.max(0, maxLines - 1);
  return paintRop5TextBlock(ctx2d, {
    text: String(text),
    font,
    x: box.x,
    y: box.y,
    w: box.w,
    h: height,
    align: 'center',
    valign: 'top',
    fill: opts.fill ?? '#e8effa',
    outline: canStroke ? '#080c14' : null,
    strokeWidth: canStroke ? 2 : 0,
    wrap: true,
    maxLines,
    lineGap,
    clip: false,
  });
}

function paintCard(ctx2d, card, opts = {}) {
  if (!card || typeof ctx2d.fillRect !== 'function') return 0;
  let painted = 0;
  ctx2d.fillStyle = opts.fill ?? 'rgba(11, 17, 29, 0.9)';
  ctx2d.fillRect(card.x, card.y, card.w, card.h);
  painted += 1;
  if (typeof ctx2d.strokeRect === 'function') {
    ctx2d.lineWidth = opts.lineWidth ?? 2;
    ctx2d.strokeStyle = opts.border ?? '#d8c58d';
    ctx2d.strokeRect(card.x + 1, card.y + 1, Math.max(1, card.w - 2), Math.max(1, card.h - 2));
    ctx2d.lineWidth = 1;
    ctx2d.strokeStyle = 'rgba(216, 197, 141, 0.38)';
    ctx2d.strokeRect(card.x + 8, card.y + 8, Math.max(1, card.w - 16), Math.max(1, card.h - 16));
  }
  return painted;
}

function paintOfflineFrame(ctx2d, frame, opts = {}) {
  let painted = 0;
  if (opts.drawCard !== false) {
    painted += paintCard(ctx2d, frame.card, {
      fill: 'rgba(13, 21, 34, 0.94)', border: '#9fb7d8', lineWidth: 1.5,
    });
  }
  const lines = frame.body && frame.card
    ? wrapCanvasLines(ctx2d, frame.body, frame.card.w - 64).slice(0, 6)
    : [];
  for (let i = 0; i < lines.length; i += 1) {
    painted += drawTextLeft(ctx2d, {
      text: lines[i],
      x: frame.card.x + 32,
      y: frame.card.y + 44 + i * 28,
      maxW: frame.card.w - 64,
      fill: '#e8effa',
      outline: '#080c14',
    });
  }
  painted += paintFrameButtons(ctx2d, frame.buttons, frame);
  return painted;
}

/** Screens whose native art painters own the whole page: no fake 50px header bar. */
const ROP5_NATIVE_HEADER_SCREENS = Object.freeze(new Set([
  'route', 'gameMenu', 'menu', 'options', 'popup', 'confirm', 'popupItem', 'popupInfo', 'popupChar', 'extra',
  'collection', 'worldmap', 'inquiry', 'subs', 'insight',
  'shop', 'invitation', 'friend', 'boasting', 'profile',
]));

/** Options step captions (`끄기`/`켜기`/`−`/`+`) over the native arrow sprites. */
function paintOptionStepLabels(ctx2d, frame) {
  let painted = 0;
  for (const row of frame.optionRows ?? []) {
    for (const btn of [row.left, row.right]) {
      const r = btn?.rect;
      if (!r || !btn.label) continue;
      painted += drawTextCentered(ctx2d, {
        text: btn.label,
        x: r.x + Math.round(r.w / 2),
        y: r.y + Math.round(r.h / 2),
        maxW: Math.max(16, r.w - 12),
        fontSize: 18,
        fill: '#eef4ff',
        outline: '#080c14',
      });
    }
  }
  return painted;
}

/**
 * Paint all mounted router/modal forms onto `ctx2d` in canonical 960x640 space.
 * Native-art screens dispatch to their Wave 2 painters (route/GameMenu/
 * SystemMenu/Options/info popup/native modal) with no fake header bar and no
 * wireframe plates; unported legacy screens keep the generic header/body/
 * button paint until Wave 3. `assets` may be null (headless text fallback,
 * unit tests) or a session adapter over the one shared art mount;
 * `opts.artMount` builds that adapter when the caller passes no assets.
 * Returns total paint ops executed.
 */
/** Collection sub-form id for the active tab (55/56/57 over the 58 rail). */
function collectionSubFormIdOf(frame) {
  const tab = frame?.collectionView?.tab ?? frame?.vmView?.tab ?? null;
  const byTab = { intro: 55, character: 56, case: 57, other: 57, location: 57, misc: 57, common: 58 };
  if (typeof tab === 'string' && byTab[tab]) return byTab[tab];
  return Number.isInteger(frame?.formId) && frame.formId >= 55 && frame.formId <= 58 ? frame.formId : null;
}

function paintOptionsScreenFrame(ctx2d, frame, plan, assets) {
  const n = paintRoP5Options(ctx2d, frame, plan, assets);
  // Headless (no sprite assets): keep step/tab captions so structure-only
  // probes stay readable. With live native sprites, the baked 28:0/4
  // arrow sprites and 28:29..40 bottom-left tab sprites own the faces.
  // The MainMenu variant paints the same full page over its background
  // layer, so the headless rule is identical for both origins.
  return assets
    ? n
    : n + paintOptionStepLabels(ctx2d, frame)
      + paintFrameButtons(ctx2d, frame.buttons.filter((btn) => btn.role === 'option-tab'), frame);
}

function paintCollectionScreenFrame(ctx2d, frame, plan, assets) {
  // Attribute the sub-form pane (55/56/57) before the painter draws;
  // the painter switches scope to the 58 common rail for its chrome.
  const scope = typeof frame?.onFormScope === 'function' ? frame.onFormScope : plan?.onFormScope;
  const subFormId = collectionSubFormIdOf(frame);
  if (typeof scope === 'function' && subFormId) scope(subFormId);
  return paintRoP5Collection(ctx2d, frame, plan, assets);
}

/** @returns {number} painted count, or -1 when the screen has no native page painter. */
function paintNativeScreenFrame(ctx2d, frame, plan, assets) {
  if (frame.screen === 'route') {
    const n = paintRoP5RouteMap(ctx2d, frame, plan, assets);
    return assets || n !== 0 ? n : n + paintFrameButtons(ctx2d, frame.buttons, frame);
  }
  if (frame.screen === 'gameMenu') return paintRoP5GameMenu(ctx2d, frame, plan, assets);
  if (frame.screen === 'menu') {
    const n = paintRoP5SystemMenu(ctx2d, frame, plan, assets);
    // Headless (no sprite assets): the generic plates/labels are the only
    // faces left to paint; with assets the baked sprite labels own it.
    return assets ? n : n + paintFrameButtons(ctx2d, frame.buttons, frame);
  }
  if (frame.screen === 'options') return paintOptionsScreenFrame(ctx2d, frame, plan, assets);
  if (frame.screen === 'collection') return paintCollectionScreenFrame(ctx2d, frame, plan, assets);
  if (frame.screen === 'extra' && !frame.offline) return paintRoP5Extra(ctx2d, frame, plan, assets);
  if (frame.screen === 'worldmap') return paintRoP5WorldMap(ctx2d, frame, plan, assets);
  if (frame.screen === 'inquiry') return paintRoP5Inquiry(ctx2d, frame, plan, assets);
  if (frame.screen === 'subs') return paintRoP5Subs(ctx2d, frame, plan, assets);
  if (frame.screen === 'insight') return paintRoP5Insight(ctx2d, frame, plan, assets);
  return -1;
}

/** Paint frame clone carrying the scope lane (and modal-underlay flags). */
function routerScopeFrameOf(frame, onFormScope, underModal) {
  if (!onFormScope && !underModal) return frame;
  return {
    ...frame,
    ...(onFormScope ? { onFormScope } : {}),
    ...(underModal ? { underModal: true } : {}),
  };
}

function paintRouterFrameBody(args) {
  const { ctx2d, frame, plan, assets, onFormScope, underModal } = args;
  if (frame.info) return paintRoP5NativeInfoPopup(ctx2d, frame, plan, assets);
  if (frame.offline === true && Boolean(assets)) {
    onFormScope?.(59);
    return paintRoP5NativeModal(ctx2d, {
      ...frame, formId: 59, modal: true, popupType: 0, onlyText: true, spriteOps: [],
    }, plan, assets);
  }
  if (frame.modal && !underModal) return paintRoP5NativeModal(ctx2d, frame, plan, assets);
  const nativePainted = paintNativeScreenFrame(ctx2d, frame, plan, assets);
  if (nativePainted >= 0) return nativePainted;
  let painted = paintScrim(ctx2d, frame, plan);
  const spritePainted = paintSprites(ctx2d, frame, plan, assets);
  painted += spritePainted;
  const nativeMounted = Boolean(assets) && frame.nativeFormMounted === true;
  if (!nativeMounted && !ROP5_NATIVE_HEADER_SCREENS.has(frame.screen)) {
    painted += paintFrameHeader(ctx2d, frame, plan);
  }
  if (frame.offline) {
    return painted + paintOfflineFrame(ctx2d, frame, {
      drawCard: !(nativeMounted || spritePainted > 0),
    });
  }
  if (frame.body) {
    painted += paintBodyBlock(ctx2d, frame.body, {
      x: 40, y: 78, w: plan.viewW - 80,
    }, { lineHeight: 26, maxLines: 10 });
  }
  if (frame.optionRows) painted += paintOptionRows(ctx2d, frame);
  return painted + paintFrameButtons(ctx2d, frame.buttons, frame);
}

/** Live Form 43 frame to count draws on: the mutable payload frame, else a
 *  mutable stub stack entry. Frozen snapshots (the real router's `stackOf()`
 *  strips) are never mutated. */
function liveRouteFrameForDrawCount(router) {
  const payload = routerPayloadFrameOf(router, 'route');
  if (payload && !Object.isFrozen(payload)) return payload;
  const stacked = (router?.stackOf?.() ?? []).find((entry) => entry?.screen === 'route');
  return stacked && !Object.isFrozen(stacked) ? stacked : null;
}

/**
 * Count one finished Form 43 draw on the live frame: every draw bumps
 * `drawCount`; draws where the timeline was painted (`tick` 0 or >= 13,
 * i.e. not the 1..12 appear leg) also bump `timelineDrawCount`.
 */
function incrementRouteDrawCounts(router, paintedFrame) {
  if (paintedFrame?.screen !== 'route') return;
  const live = liveRouteFrameForDrawCount(router);
  if (!live) return;
  live.drawCount = Number.isInteger(live.drawCount) ? live.drawCount + 1 : 1;
  const tick = Number.isFinite(live.tick) ? live.tick : paintedFrame.tick;
  if (tick > 0 && tick < 13) return;
  live.timelineDrawCount = Number.isInteger(live.timelineDrawCount) ? live.timelineDrawCount + 1 : 1;
}

export function paintRoP5RouterStack(ctx2d, router, assets, opts = {}) {
  const resolvedAssets = resolveRouterAssets(assets, opts);
  const plan = buildRop5FormPaintPlan(router, { ...opts, assets: opts.assets ?? resolvedAssets });
  if (plan.frames.length === 0) return 0;
  // Form-scope lane for trace/recording hosts: called with each frame's
  // native form id immediately before that frame paints (bottom-to-top),
  // and handed down inside the paint frame/plan so sub-painters with
  // their own form splits (Collection 55/56/57 vs the 58 rail) can
  // re-scope before their first op.
  const onFormScope = typeof opts.onFormScope === 'function' ? opts.onFormScope : null;
  const planWithScope = onFormScope ? { ...plan, onFormScope } : plan;
  let painted = 0;
  for (let i = 0; i < plan.frames.length; i += 1) {
    const frame = plan.frames[i];
    // Native `cflUi::Draw` paints the whole live stack bottom-to-top:
    // a modal frame on top (Form 8 popup, Form 59 confirm, information
    // popup, ...) draws *over* the forms beneath it, which still paint
    // first under their own form scope (Form 31 under the inquiry
    // confirm popup, Form 4 under the save popup). Frames below the
    // modal top carry `underModal` so their painters take their
    // underlay stage (e.g. the inquiry quest button hidden while its
    // confirm popup is up) instead of dispatching as the modal itself.
    const underModal = i < plan.modalTop;
    onFormScope?.(frame.formId);
    const paintFrame = routerScopeFrameOf(frame, onFormScope, underModal);
    painted += paintRouterFrameBody({
      ctx2d, frame: paintFrame, plan: planWithScope, assets: resolvedAssets, onFormScope, underModal,
    });
    incrementRouteDrawCounts(router, paintFrame);
  }
  return painted;
}

const EXTRAPOP_HEADERS = Object.freeze({
  1: '도전과제 달성',
  2: '아트워크 등록',
  3: '사운드트랙 등록',
});

const EXTRAPOP_MEASURE_FALLBACK = (_b, _pos, len) => (len >= 3 ? 16 : 8);

/** ExtraPop text box width (`EXTRAPOP_MEASURE_FALLBACK` 230 px column). */
export const ROP5_EXTRAPOP_TEXT_WIDTH = 230;
const ROP5_EXTRAPOP_STROKE_PAD = 2;

function resolveRoP5PoolStr(tables, sheet, rowIdx, stride, colOff) {
  const s = tables?.sheets?.[sheet];
  if (!s?.rows || rowIdx < 0 || rowIdx >= (s.count ?? 0)) return null;
  const off = rowIdx * stride + colOff;
  if (off + 4 > s.rows.byteLength) return null;
  const dv = new DataView(s.rows.buffer, s.rows.byteOffset, s.rows.byteLength);
  const poolOff = dv.getUint32(off, true);
  try {
    return getRoP5Text(tables, 'pool', poolOff);
  } catch {
    return null;
  }
}

function measureGlyphWidth(text, measure, enc) {
  const bytes = enc.encode(text);
  let width = 0;
  for (let pos = 0; pos < bytes.length;) {
    const len = (bytes[pos] & 0xe0) === 0xe0 ? 3 : 1;
    width += measure(bytes, pos, Math.min(len, bytes.length - pos)) + 1;
    pos += len;
  }
  return width;
}

function splitTokenToWidth(token, usable, measure, enc) {
  const lines = [];
  let line = '';
  for (const glyph of Array.from(token)) {
    const candidate = line + glyph;
    if (line && measureGlyphWidth(candidate, measure, enc) > usable) {
      lines.push(line);
      line = glyph;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Word-boundary wrap for `ExtraPop` strings with live glyph metrics.
 * Whitespace is the preferred break; a token is split only when the token
 * alone is wider than the box. `strokePad` keeps the outline inside the box.
 */
export function rop5WrapExtraPopLines(
  text,
  maxWidth = ROP5_EXTRAPOP_TEXT_WIDTH,
  measure = EXTRAPOP_MEASURE_FALLBACK,
  strokePad = ROP5_EXTRAPOP_STROKE_PAD,
) {
  const usable = Math.max(16, maxWidth - strokePad * 2);
  const enc = new TextEncoder();
  const lines = [];
  for (const paragraph of String(text ?? '').split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (measureGlyphWidth(word, measure, enc) > usable) {
        if (line) { lines.push(line); line = ''; }
        const chunks = splitTokenToWidth(word, usable, measure, enc);
        lines.push(...chunks.slice(0, -1));
        line = chunks.at(-1) ?? '';
        continue;
      }
      const candidate = line ? `${line} ${word}` : word;
      if (!line || measureGlyphWidth(candidate, measure, enc) <= usable) {
        line = candidate;
      } else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function extraPopRowText(drawn, tables) {
  const kind = drawn.kind | 0;
  const idx = drawn.idx | 0;
  const header = resolveRoP5PoolStr(tables, 'SET_39', 0x3b + kind, 4, 0)
    ?? EXTRAPOP_HEADERS[kind]
    ?? '';
  let rowTitle = null;
  let tokenText = null;
  if (kind === 1) {
    const title = drawn.title ?? resolveRoP5PoolStr(tables, 'SET_10', idx, 12, 0);
    if (title) rowTitle = `${String(idx + 1).padStart(2, '0')}. ${title}`;
    const s10 = tables?.sheets?.SET_10;
    if (s10?.rows && idx >= 0 && idx < (s10.count ?? 0) && idx * 12 + 8 <= s10.rows.byteLength) {
      const dv = new DataView(s10.rows.buffer, s10.rows.byteOffset, s10.rows.byteLength);
      const token = dv.getInt16(idx * 12 + 6, true);
      const unit = resolveRoP5PoolStr(tables, 'SET_39', 0x31, 4, 0) ?? '토큰';
      if (token > 0) tokenText = `+${token}${unit}`;
    }
  } else if (kind === 2 || kind === 3) {
    const sheet = kind === 2 ? 'SET_13' : 'SET_11';
    const title = drawn.title ?? resolveRoP5PoolStr(tables, sheet, idx, 16, 8);
    if (title) rowTitle = `${String(idx + 1).padStart(2, '0')}. ${title}`;
  }
  return { header, rowTitle, tokenText };
}

function normalizeSurfaceSize(surface) {
  const W = Number.isFinite(surface?.width) && surface.width > 0 ? surface.width : 960;
  const H = Number.isFinite(surface?.height) && surface.height > 0 ? surface.height : 640;
  return { W, H };
}

function extraPopLineHeight(font) {
  if (Number.isFinite(font?.height) && font.height > 0) return font.height;
  if (Number.isFinite(font?.size) && font.size > 0) return font.size;
  return 20;
}

function paintExtraPopLineBlock(ctx2d, text, x, y, font, style) {
  if (!text) return { painted: 0, height: 0 };
  const lines = wrapRop5TextLines(ctx2d, text, ROP5_EXTRAPOP_TEXT_WIDTH, font);
  const height = Math.max(1, lines.length) * extraPopLineHeight(font);
  const canStroke = typeof ctx2d.strokeText === 'function';
  const painted = paintRop5TextBlock(ctx2d, {
    text,
    font,
    x,
    y,
    w: ROP5_EXTRAPOP_TEXT_WIDTH,
    h: height,
    align: 'left',
    valign: 'top',
    fill: style.fill,
    outline: canStroke ? style.outline : null,
    strokeWidth: canStroke ? 2 : 0,
    wrap: true,
    clip: false,
  });
  return { painted, height };
}

function extraPopSpriteSet(drawn, tables) {
  const direct = drawn?.set ?? drawn?.setNo;
  if (Number.isInteger(direct) && direct >= 0) return direct;
  const sheet = tables?.sheets?.SET_40;
  if (!sheet?.rows || sheet.stride < 2 || (sheet.count ?? 0) <= 59) return 295;
  const offset = 59 * sheet.stride;
  if (offset + 2 > sheet.rows.byteLength) return 295;
  const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const setNo = view.getUint16(offset, true);
  return Number.isInteger(setNo) && setNo >= 0 ? setNo : 295;
}

function paintExtraPopTexts(ctx2d, drawn, tables, view) {
  if ((drawn.state !== 2 && drawn.state !== 3) || typeof ctx2d?.fillText !== 'function') return 0;
  const { header, rowTitle, tokenText } = extraPopRowText(drawn, tables);
  const headerFont = view.smallUi ? ROP5_FONT_SLOTS.slot0.small : ROP5_FONT_SLOTS.slot0.big;
  const lineFont = ROP5_FONT_SLOTS.slot1;
  let painted = 0;
  const headerBox = paintExtraPopLineBlock(
    ctx2d, header, 242, view.hh - 40, headerFont, { fill: '#ffffff', outline: '#000000' },
  );
  painted += headerBox.painted;
  const titleY = view.hh - 35 + headerBox.height;
  if (rowTitle) {
    painted += paintExtraPopLineBlock(
      ctx2d, rowTitle, 242, titleY, lineFont, { fill: '#fcff00', outline: '#000000' },
    ).painted;
  }
  if (tokenText) {
    painted += paintExtraPopLineBlock(
      ctx2d, tokenText, 342, titleY + 47, lineFont, { fill: '#fcff00', outline: '#947818' },
    ).painted;
  }
  return painted;
}

/**
 * Paint `extraPop.drawn()` (`DrawExtraPopSpr @0x10b264`, `SET_40[59] = 295`)
 * above the scene/router stack in canonical 960x640 design space.
 */
export function paintRoP5ExtraPop(ctx2d, drawn, assets, opts = {}) {
  if (!ctx2d || !drawn) return 0;
  const { W, H } = normalizeSurfaceSize(opts.surface);
  const hh = H >> 1;
  const tables = opts.tables ?? null;
  let painted = 0;
  if (assets) {
    const sprite = {
      setNo: extraPopSpriteSet(drawn, tables),
      dataIdx: drawn.action ?? drawn.dataIdx ?? 0,
      cutIdx: drawn.cut ?? drawn.cutIdx ?? 0,
    };
    painted += paintRoP5Scene(ctx2d, {
      ops: [{ kind: 'sprite', x: drawn.x ?? 0, y: drawn.y ?? hh, sprite }],
      viewW: W,
      viewH: H,
    }, assets);
  }
  const smallUi = opts.smallUi === true || W < 960 || H < 640;
  return painted + paintExtraPopTexts(ctx2d, drawn, tables, { hh, smallUi });
}

/**
 * Paint `chapter-clear-direction` (`1_463.bin` set `463` data `57`) AFTER
 * `paintRoP5RouterStack` so the badge renders above the `0.92` route scrim.
 */
export function paintRoP5ChapterClearDirection(ctx2d, dirOrFx, assets, opts = {}) {
  if (!ctx2d || !dirOrFx || !assets) return 0;
  const surface = opts.surface ?? { width: 960, height: 640 };
  const W = Number.isFinite(surface?.width) && surface.width > 0 ? surface.width : 960;
  const H = Number.isFinite(surface?.height) && surface.height > 0 ? surface.height : 640;
  const first = Array.isArray(dirOrFx) ? dirOrFx[0] : dirOrFx;
  if (!first) return 0;
  let op = null;
  if (first.kind === 'sprite' && first.sprite) {
    op = { kind: 'sprite', x: first.x ?? (W >> 1), y: first.y ?? (H >> 1), sprite: first.sprite };
  } else if (first.active && Number.isInteger(first.setNo)) {
    op = {
      kind: 'sprite',
      x: first.x ?? (W >> 1),
      y: first.y ?? (H >> 1),
      sprite: { setNo: first.setNo, dataIdx: first.dataIdx ?? 57, cutIdx: first.cutIdx ?? 0 },
    };
  }
  if (!op) return 0;
  return paintRoP5Scene(ctx2d, { ops: [op], viewW: W, viewH: H }, assets);
}
