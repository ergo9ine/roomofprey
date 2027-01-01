// @ts-check
/**
 * Non-singleton per-session live `cfl-ui` cutover bridge for Title (Forms 53/54),
 * Episode Intro (Form 44), RouteMap (Form 43), Options (Form 14), GameMenu
 * (Form 4), SystemMenu (Form 13), Modal Popups (Forms 8/59), ItemInfoPopup
 * (Forms 28/29), Extra (Forms 48–52), Collection (Forms 12/15/55/56/57/58),
 * HUD (Form 1), Talk (Forms 2/6/7/25), Select (Forms 18/19), Inventory
 * (Form 3), BackLog (Form 9), MapName (Form 26), BigGoal Banner (Form 27),
 * WorldMap (Form 35), Inquiry (Form 31), Insight (Form 22), Subs (Form 34),
 * QTE (Form 1), Minigames (Forms 36–42), and StaffRoll (Form 72). Mounts
 * adapters into the session's `cflUi` manager, syncs state changes without
 * restarting animations, warms required sprite/bitmap sets, and paints through
 * `drawCflUiForm` with structured `cflUiDrawOp` trace events.
 */

import { drawCflUiForm } from '../ui/cfl-ui/index.js';
import { parseRoP5Form } from '../ui/forms.js';
import { collectionFolderNameOf as collFolderNameOf } from '../ui/collection-reader.js';
import { rop5WithDesignTransform } from '../render/surface.js';
import { rop5IntroRequiredSets } from '../ui/cfl-ui/forms/intro-form.js';
import {
  ROP5_ROUTE_BITMAP_IMAGES,
  rop5RouteRequiredSets,
} from '../ui/cfl-ui/forms/routemap-form.js';
import {
  createCflUiDialForm,
  createCflUiJigsawForm,
  createCflUiKeypadForm,
  createCflUiLockPickForm,
  createCflUiMontageForm,
  createCflUiQteForm,
  createCflUiRollForm,
  createCflUiScratchForm,
} from '../ui/cfl-ui/minigames/index.js';

const TITLE_FORM_IDS = Object.freeze(new Set([53, 54]));
const INTRO_FORM_ID = 44;
const ROUTE_FORM_ID = 43;
const HUD_FORM_ID = 1;
const INVEN_FORM_ID = 3;
const BACKLOG_FORM_ID = 9;
const MAPNAME_FORM_ID = 26;
const BIGGOAL_FORM_ID = 27;
const STAFFROLL_FORM_ID = 72;
const TALK_FORM_IDS = Object.freeze(new Set([2, 6, 7, 25]));
const SELECT_FORM_IDS = Object.freeze(new Set([18, 19]));
const BRIDGE_PRELOAD_FORM_IDS = Object.freeze([
  HUD_FORM_ID, 2, INVEN_FORM_ID, 6, 7, BACKLOG_FORM_ID, 18, 19, 25,
  MAPNAME_FORM_ID, BIGGOAL_FORM_ID, 36, 37, 38, 39, 40, 41, 42,
  INTRO_FORM_ID, 53, 54, STAFFROLL_FORM_ID,
]);
const OPTIONS_FORM_ID = 14;
const GAMEMENU_FORM_ID = 4;
const SYSTEMMENU_FORM_ID = 13;
const WORLDMAP_FORM_ID = 35;
const INQUIRY_FORM_ID = 31;
const INSIGHT_FORM_ID = 22;
const SUBS_FORM_ID = 34;
const ITEM_INFO_POPUP_FORM_IDS = Object.freeze(new Set([28, 29]));
const ITEM_INFO_POPUP_SCREENS = Object.freeze(new Set(['popupItem', 'popupInfo', 'popupChar']));
const POPUP_FORM_IDS = Object.freeze(new Set([8, 59]));
const EXTRA_FORM_IDS = Object.freeze(new Set([48, 49, 50, 51, 52]));
const EXTRA_HUB_FORM_ID = 48;
const COLLECTION_BASE_FORM_ID = 12;
const COLLECTION_DETAIL_FORM_ID = 15;
const COLLECTION_INTRO_FORM_ID = 55;
const COLLECTION_CHAR_FORM_ID = 56;
const COLLECTION_OTHER_FORM_ID = 57;
const COLLECTION_RAIL_FORM_ID = 58;
const COLLECTION_SUBFORM_KEYS = Object.freeze(['collection55', 'collection56', 'collection57']);
const COLLECTION_ALL_KEYS = Object.freeze([
  'collection12', 'collection55', 'collection56', 'collection57', 'collection58', 'collection15',
]);
const COLLECTION_FORM_KEY = Object.freeze({
  55: 'collection55',
  56: 'collection56',
  57: 'collection57',
});
const DEFAULT_SURFACE = Object.freeze({ width: 960, height: 640 });
const DEFAULT_EXTRA_TOTAL = 254;
const DEFAULT_COLLECTION_TOTAL = 544;

const DEFAULT_MINIGAME_FACTORIES = Object.freeze({
  lockPick: createCflUiLockPickForm,
  jigsaw: createCflUiJigsawForm,
  scratch: createCflUiScratchForm,
  montage: createCflUiMontageForm,
  keypad: createCflUiKeypadForm,
  roll: createCflUiRollForm,
  dial: createCflUiDialForm,
  qte: createCflUiQteForm,
});

const TITLE_SETS_BY_FORM = Object.freeze({
  53: Object.freeze([777, 776]),
  54: Object.freeze([778, 776]),
});
const HUD_REQUIRED_SETS = Object.freeze([3, 6, 8, 30, 231, 919]);
const HUD_REQUIRED_BITMAPS = Object.freeze([
  Object.freeze([32, 1]),
  Object.freeze([1184, 3]),
  Object.freeze([1184, 24]),
]);
const TALK_SETS_BY_FORM = Object.freeze({
  2: Object.freeze([5, 12]),
  6: Object.freeze([5, 12]),
  7: Object.freeze([5, 12, 1022]),
  25: Object.freeze([5, 12, 1022]),
});
const SELECT_REQUIRED_SETS = Object.freeze([5, 11, 32, 564, 918]);
const SELECT_REQUIRED_BITMAPS = Object.freeze([
  Object.freeze([656, 0]),
  Object.freeze([656, 1]),
  Object.freeze([1183, 9]),
  Object.freeze([1183, 10]),
]);
const MAPNAME_REQUIRED_SETS = Object.freeze([70, 1022]);
const QTE_REQUIRED_SETS = Object.freeze([3, 6, 8, 68, 71, 84, 215, 216, 217, 219, 231, 919]);
const DIAL_REQUIRED_BITMAPS = Object.freeze([Object.freeze([501, 1])]);
const MINIGAME_META_BY_FORM = Object.freeze({
  36: Object.freeze({ formId: 36, kind: 'lockpick', factoryKey: 'lockPick', requiredSets: Object.freeze([449]) }),
  37: Object.freeze({ formId: 37, kind: 'jigsaw', factoryKey: 'jigsaw', requiredSets: Object.freeze([451, 263]) }),
  38: Object.freeze({ formId: 38, kind: 'scratch', factoryKey: 'scratch', requiredSets: Object.freeze([451, 263]) }),
  39: Object.freeze({ formId: 39, kind: 'montage', factoryKey: 'montage', requiredSets: Object.freeze([455]) }),
  40: Object.freeze({ formId: 40, kind: 'keypad', factoryKey: 'keypad', requiredSets: Object.freeze([457, 263]) }),
  41: Object.freeze({ formId: 41, kind: 'roll', factoryKey: 'roll', requiredSets: Object.freeze([458, 263]) }),
  42: Object.freeze({ formId: 42, kind: 'dial', factoryKey: 'dial', requiredSets: Object.freeze([459, 263]), requiredBitmaps: DIAL_REQUIRED_BITMAPS }),
});
const MINIGAME_FORM_BY_KIND = Object.freeze(Object.assign(Object.create(null), {
  lockpick: 36,
  lock_pick: 36,
  jigsaw: 37,
  jigsow: 37,
  scratch: 38,
  montage: 39,
  keypad: 40,
  roll: 41,
  roll_number_lock: 41,
  dial: 42,
  dial_lock: 42,
}));
const INVEN_REQUIRED_SETS = Object.freeze([230]);
const BACKLOG_REQUIRED_SETS = Object.freeze([15, 16, 17]);
const OPTIONS_REQUIRED_SETS = Object.freeze([21, 17, 28, 263, 72, 470]);
const GAMEMENU_REQUIRED_SETS = Object.freeze([4, 10, 30, 263, 32]);
const SYSTEMMENU_REQUIRED_SETS = Object.freeze([18, 21, 263]);
const WORLDMAP_REQUIRED_SETS = Object.freeze([422, 423, 263]);
const INQUIRY_REQUIRED_SETS = Object.freeze([67, 201, 289, 564, 918]);
const INSIGHT_REQUIRED_SETS = Object.freeze([31, 37, 67, 564]);
const SUBS_REQUIRED_SETS = Object.freeze([67, 297, 299, 300, 564]);
const ITEM_INFO_REQUIRED_SETS = Object.freeze([85, 86, 1022]);
const BIGGOAL_REQUIRED_SETS = Object.freeze([70]);
const STAFFROLL_REQUIRED_SETS = Object.freeze([1022]);
const POPUP_REQUIRED_SETS = Object.freeze([27, 906, 1183]);
const EXTRA_REQUIRED_SETS_BY_FORM = Object.freeze({
  48: Object.freeze([465, 507, 263, 30, 32]),
  49: Object.freeze([466, 22, 23, 263, 507]),
  50: Object.freeze([467, 22, 23, 263, 507]),
  51: Object.freeze([469, 22, 23, 263, 507, 508, 929]),
  52: Object.freeze([468, 22, 23, 263, 507, 509]),
});
const COLLECTION_REQUIRED_SETS = Object.freeze([17, 19, 21, 30, 32, 263, 1127, 1128, 1130]);
const BACKLOG_TEXT_DECODER = new TextDecoder();

const SYSTEMMENU_PRESS_REG_BY_PANEL = Object.freeze(Object.assign(Object.create(null), {
  OptionBtn: 52,
  HelpBtn: 53,
  MainMenuBtn: 54,
  CancelBtn: 55,
}));

const OPTION_LEVEL_KEYS = Object.freeze(['bg', 'eff', 'voice']);
const OPTIONS_PRESS_REG_BY_PANEL = Object.freeze(Object.assign(Object.create(null), {
  CancelBtn: 122,
  DefaultBtn: 126,
  Touch_LogoutBtn: 46,
  Touch_WithdrawalBtn: 51,
  Touch_CustomerCenterBtn: 55,
  GamePlay_Line1_LBtn: 14,
  GamePlay_Line1_RBtn: 22,
  GamePlay_Line2_LBtn: 28,
  GamePlay_Line2_RBtn: 36,
  Sound_Line1_LBtn: 65,
  Sound_Line1_RBtn: 73,
  Sound_Line2_LBtn: 79,
  Sound_Line2_RBtn: 87,
  Sound_Line3_LBtn: 93,
  Sound_Line3_RBtn: 101,
}));
const GAMEMENU_PRESS_REG_BY_PANEL = Object.freeze(Object.assign(Object.create(null), {
  CancelBut: 40,
  SaveBut: 18,
  StoryBut: 22,
  CollBut: 26,
  SystemBut: 36,
}));
const EXTRA_PRESS_REG_BY_PANEL = Object.freeze(Object.assign(Object.create(null), {
  ExtraCancel: 73,
  CancelBtn: 73,
  EndingBtn: 74,
  AchievementBtn: 75,
  ArtworkBtn: 76,
  SoundBtn: 77,
}));
const COLLECTION_PRESS_REG_BY_PANEL = Object.freeze(Object.assign(Object.create(null), {
  CollectionCancel: 50,
  CancelBtn: 50,
  Cancel: 50,
  CategoryTab_0: 51,
  CategoryTab_1: 52,
  CategoryTab_2: 53,
  CategoryTab_3: 54,
}));
const POPUP_MODAL_SCREENS = Object.freeze(new Set(['popup', 'confirm']));
const FORM8_YESNO_TYPES = Object.freeze(new Set([1, 2, 4, 5, 9]));
const FORM8_ALLTOUCH_TYPES = Object.freeze(new Set([0, 3, 8]));
const EXTRA_CATEGORY_KEYS = Object.freeze(Object.assign(Object.create(null), {
  ending: 0,
  achievement: 1,
  artwork: 2,
  soundtrack: 3,
  sound: 3,
}));
const COLLECTION_SUBFORM_BY_TAB = Object.freeze(Object.assign(Object.create(null), {
  intro: 55,
  character: 56,
  case: 57,
  other: 57,
  location: 57,
  misc: 57,
  common: 58,
  detail: 15,
}));
const COLLECTION_CAT_BY_TAB = Object.freeze(Object.assign(Object.create(null), {
  character: 0,
  case: 1,
  other: 1,
  location: 2,
  misc: 3,
}));
const COLLECTION_TAB_BY_CAT = Object.freeze(['character', 'case', 'location', 'misc']);
const COLLECTION_CAT_LABELS = Object.freeze(['인물', '사건', '지역', '잡학']);
const COLLECTION_PROFILE_LABELS = Object.freeze(['성별', '연령', '생일', '신장', '체중', '혈액형', '직업']);
const COLL_SHEET_SPECS = Object.freeze([
  Object.freeze({ cat: 0, name: 'SET_17', offset: null, stride: 16 }),
  Object.freeze({ cat: 1, name: 'SET_16', offset: null, stride: 28 }),
  Object.freeze({ cat: 2, name: 'SET_19', offset: 2, stride: 20 }),
  Object.freeze({ cat: 3, name: 'SET_18', offset: 0, stride: 20 }),
]);
const MEMBER_KEYS = Object.freeze(['kakaoId', 'memberNo', 'memberNumber', 'userId', 'accountId']);
const VERSION_KEYS = Object.freeze(['appVersion', 'gameVersion', 'optionVersion', 'version']);

/** @param {any} surface @returns {{ width: number, height: number }} */
function normalizeSurface(surface) {
  const width = Number(surface?.width);
  const height = Number(surface?.height);
  return {
    width: Number.isFinite(width) && width > 0 ? width : DEFAULT_SURFACE.width,
    height: Number.isFinite(height) && height > 0 ? height : DEFAULT_SURFACE.height,
  };
}

/** @param {any} value @returns {number} */
function nonNegInt(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
}

/** @param {any} value @returns {string} */
function plainText(value) {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') return plainText(value.text ?? value.label ?? value.title ?? value.name ?? '');
  return value === null || value === undefined ? '' : String(value);
}

/** @param {any[]} values @returns {string} */
function firstText(values) {
  for (const value of values) {
    const text = plainText(value);
    if (text.length > 0) return text;
  }
  return '';
}

/** @param {any} value @returns {'gameplay' | 'sound'} */
function normalizeTab(value) {
  return typeof value === 'string' && value.trim().toLowerCase() === 'sound' ? 'sound' : 'gameplay';
}

/** @param {any} value @returns {number} */
function normalizeTitleStateKey(value) {
  if (typeof value === 'string') {
    const key = value.trim().toLowerCase();
    if (key === 'appear' || key === 'entry' || key === '0') return 0;
    if (key === 'disappear' || key === 'close' || key === 'exit' || key === '2') return 2;
    return 1;
  }
  if (Number.isFinite(value)) {
    const n = Math.trunc(value);
    if (n >= 0 && n <= 2) return n;
  }
  return 1;
}

/** @param {any[]} sources @param {readonly string[]} keys @returns {string} */
function firstNonEmptyString(sources, keys) {
  for (const source of sources) {
    if (!source || typeof source !== 'object') continue;
    for (const key of keys) {
      const value = source[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
  }
  return '';
}

/** @param {any} optionState @param {string} key @returns {number} */
function resolveOptionLevel(optionState, key) {
  const fromLevel = optionState?.level?.[key];
  if (Number.isFinite(fromLevel)) return Math.min(10, Math.max(0, Math.trunc(fromLevel)));
  const fromVol = optionState?.vol?.[key] ?? optionState?.[key];
  if (Number.isFinite(fromVol)) return Math.min(10, Math.max(0, Math.round(fromVol / 10)));
  return 5;
}

/** @param {any} frame @param {any} optionState @returns {any} */
function extractOptionsSnapshot(frame, optionState) {
  const sources = [frame, optionState];
  return {
    vib: Boolean(optionState?.vib),
    push: Boolean(optionState?.push),
    bg: resolveOptionLevel(optionState, 'bg'),
    eff: resolveOptionLevel(optionState, 'eff'),
    voice: resolveOptionLevel(optionState, 'voice'),
    memberNo: firstNonEmptyString(sources, MEMBER_KEYS) || '0',
    version: firstNonEmptyString(sources, VERSION_KEYS) || '1.0.0',
  };
}

/** @param {any} a @param {any} b @returns {boolean} */
function optionsEqual(a, b) {
  if (!a || !b) return false;
  if (a.vib !== b.vib || a.push !== b.push) return false;
  if (a.memberNo !== b.memberNo || a.version !== b.version) return false;
  for (const key of OPTION_LEVEL_KEYS) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

/** @param {any} pressedPanel @returns {string | null} */
function firstPressedPanel(pressedPanel) {
  if (typeof pressedPanel === 'string' && pressedPanel) return pressedPanel;
  if (Array.isArray(pressedPanel)) {
    const found = pressedPanel.find((entry) => typeof entry === 'string' && entry);
    return found ?? null;
  }
  if (pressedPanel && typeof pressedPanel === 'object' && typeof pressedPanel.panel === 'string') {
    return pressedPanel.panel || null;
  }
  return null;
}

/** @param {any} pressedPanel @param {Record<string, number>} map @returns {number | null} */
function mappedPressedReg(pressedPanel, map) {
  const panel = firstPressedPanel(pressedPanel);
  if (!panel) return null;
  const mapped = map[panel];
  return Number.isInteger(mapped) ? mapped : null;
}

/** @param {any} pressedPanel @param {'gameplay' | 'sound'} tab @returns {number | null} */
function resolveOptionsPressedReg(pressedPanel, tab) {
  const panel = firstPressedPanel(pressedPanel);
  if (!panel) return null;
  if (panel === 'GamePlayBtnA' || panel === 'GamePlayBtnB') return tab === 'sound' ? 130 : 134;
  if (panel === 'SoundBtnA' || panel === 'SoundBtnB') return tab === 'sound' ? 141 : 137;
  const mapped = OPTIONS_PRESS_REG_BY_PANEL[panel];
  return Number.isInteger(mapped) ? mapped : null;
}

/** @param {any} frame @param {any} info @returns {boolean} */
function resolveFromMainMenu(frame, info) {
  if (typeof frame?.fromMainMenu === 'boolean') return frame.fromMainMenu;
  if (frame?.origin === 'route') return true;
  if (frame?.origin === 'menu') return false;
  if (typeof info?.fromMainMenu === 'boolean') return info.fromMainMenu;
  return info?.origin === 'route';
}

/** @param {any} frame @param {any} info @param {any} optionState @returns {'gameplay' | 'sound'} */
function resolveOptionsTab(frame, info, optionState) {
  return normalizeTab(frame?.tab ?? info?.tab ?? optionState?.tab);
}

/** @param {any} raw @returns {string[]} */
function normalizeSubGoals(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 4).map((entry) => plainText(entry)).filter((text) => text.length > 0);
}

/** @param {any} value @returns {string | string[]} */
function normalizeLocation(value) {
  if (Array.isArray(value)) return value.map((entry) => plainText(entry));
  return plainText(value);
}

/** @param {any} frame @param {any} router @returns {any} */
function extractGameMenuMeta(frame, router) {
  const raw = frame?.gameMenuMeta ?? router?.gameMenuMetaOf?.() ?? null;
  const meta = raw && typeof raw === 'object' ? raw : {};
  const goalHidden = Number.isFinite(meta.goalIdx) && meta.goalIdx < 0;
  return {
    mainGoal: goalHidden ? '' : plainText(meta.mainGoal ?? ''),
    subGoals: normalizeSubGoals(meta.subGoals),
    location: normalizeLocation(meta.location ?? ''),
    unreadCount: nonNegInt(frame?.unreadCount ?? meta.unreadCount ?? 0),
  };
}

/** @param {any} a @param {any} b @returns {boolean} */
function stringArraysEqual(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/** @param {any} a @param {any} b @returns {boolean} */
function locationsEqual(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) return stringArraysEqual(a, b);
  return a === b;
}

/** @param {any} a @param {any} b @returns {boolean} */
function gameMenuMetaEqual(a, b) {
  if (!a || !b) return false;
  return a.mainGoal === b.mainGoal
    && a.unreadCount === b.unreadCount
    && locationsEqual(a.location, b.location)
    && stringArraysEqual(a.subGoals, b.subGoals);
}

/** @param {any} frame @returns {boolean} */
function isPopupBridgeFrame(frame) {
  if (!frame || frame.modal !== true || frame.underModal === true) return false;
  if (frame.info || frame.offline === true) return false;
  if (frame.screen === 'gameover' || frame.screen === 'timeup') return false;
  return POPUP_FORM_IDS.has(frame.formId);
}

/** @param {any} frame @returns {any[]} */
function popupDialogButtons(frame) {
  const buttons = Array.isArray(frame?.buttons) ? frame.buttons : [];
  return buttons.filter((btn) => (
    btn
    && btn.kind !== 'card'
    && btn.panel !== 'pnlCard'
    && !/close|cancel/i.test(String(btn.panel ?? ''))
  ));
}

/** @param {any} frame @param {string[]} aliases @returns {any} */
function findPopupButton(frame, aliases) {
  const buttons = Array.isArray(frame?.buttons) ? frame.buttons : [];
  return buttons.find((btn) => aliases.some(
    (alias) => String(btn?.panel ?? '').toLowerCase() === alias.toLowerCase(),
  )) ?? null;
}

/** @param {any} frame @param {any} router @returns {number | null} */
function resolvePopupType(frame, router) {
  for (const value of [frame?.popupType, frame?.commonType, router?.popupStateOf?.()?.type]) {
    if (Number.isFinite(value)) return Math.trunc(Number(value));
  }
  return null;
}

/** @param {any} frame @param {number | null} popupType @returns {'notice' | 'yesno' | 'ok'} */
function resolvePopupMode(frame, popupType) {
  const explicit = frame?.mode;
  if (explicit === 'notice' || explicit === 'yesno' || explicit === 'ok') return explicit;
  const dialogs = popupDialogButtons(frame);
  if (frame?.formId === 59) {
    if (popupType === 2 || frame?.popupSubType === 2 || dialogs.length >= 2) return 'yesno';
    return 'ok';
  }
  if (popupType !== null && FORM8_YESNO_TYPES.has(popupType)) return 'yesno';
  if (popupType !== null && FORM8_ALLTOUCH_TYPES.has(popupType)) return 'notice';
  const hasYesNo = findPopupButton(frame, ['LeftButton', 'RightButton', 'YesBtn', 'NoBtn']) !== null;
  if (hasYesNo) return 'yesno';
  return frame?.onlyText === true ? 'ok' : 'notice';
}

/** @param {string} text @returns {string} */
function stripForm8Tags(text) {
  return String(text).replace(/\x07\d?/g, '').replace(/\x0b/g, '');
}

/** @param {any} frame @param {'notice' | 'yesno' | 'ok'} mode @returns {{ yesLabel: string, noLabel: string }} */
function resolvePopupLabels(frame, mode) {
  const is59 = frame?.formId === 59;
  const leftAliases = is59 && mode === 'ok'
    ? ['pnlTouch_OkBtn', 'OkBtn', 'ConfirmBtn', 'CenterBtn', 'pnlTouch_LeftBtn', 'LeftButton']
    : ['LeftButton', 'LeftBtn', 'YesBtn', 'pnlTouch_LeftBtn', 'OkBtn', 'ConfirmBtn'];
  const rightAliases = ['RightButton', 'RightBtn', 'NoBtn', 'pnlTouch_RightBtn'];
  const leftBtn = findPopupButton(frame, leftAliases);
  const rightBtn = findPopupButton(frame, rightAliases);
  const fallbackYes = is59 && mode === 'ok' ? '확인' : '예';
  const yesLabel = typeof leftBtn?.label === 'string' && leftBtn.label ? leftBtn.label : fallbackYes;
  const noLabel = typeof rightBtn?.label === 'string' && rightBtn.label ? rightBtn.label : '아니오';
  return { yesLabel, noLabel };
}

/** @param {any} frame @returns {number | null} */
function resolvePopupIntuition(frame) {
  for (const value of [
    frame?.intuitionCount,
    frame?.vmView?.intuition,
    frame?.vmView?.intuNum,
    frame?.intuition,
    frame?.intuNum,
  ]) {
    if (Number.isFinite(value)) return Math.max(0, Math.trunc(Number(value)));
  }
  return null;
}

/** @param {any} frame @param {any} router @returns {any} */
function extractPopupSnapshot(frame, router) {
  const popupType = resolvePopupType(frame, router);
  const mode = resolvePopupMode(frame, popupType);
  const rawBody = frame?.formId === 59
    ? firstText([frame?.body, frame?.popupText, frame?.text, frame?.message, frame?.notice, frame?.modalTitle, frame?.title])
    : firstText([frame?.body, frame?.popupText, frame?.message, frame?.text, frame?.modalTitle, frame?.title]);
  const bodyText = frame?.formId === 8 ? stripForm8Tags(rawBody) : rawBody;
  const { yesLabel, noLabel } = resolvePopupLabels(frame, mode);
  const intuitionCount = frame?.formId === 8 ? resolvePopupIntuition(frame) : null;
  return {
    formId: frame.formId,
    mode,
    popupType,
    bodyText,
    yesLabel,
    noLabel,
    intuitionCount,
  };
}

/** @param {any} existing @param {any} next @returns {boolean} */
function popupRemountNeeded(existing, next) {
  if (!existing) return true;
  return existing.formId !== next.formId
    || existing.popupType !== next.popupType
    || existing.yesLabel !== next.yesLabel
    || existing.noLabel !== next.noLabel;
}

/** @param {any} value @returns {number | null} */
function extraCategoryFromValue(value) {
  if (Number.isInteger(value)) {
    if (value >= 49 && value <= 52) return value - 49;
    if (value >= 0 && value <= 3) return value;
    return null;
  }
  if (typeof value !== 'string') return null;
  const key = value.trim().toLowerCase();
  if (key in EXTRA_CATEGORY_KEYS) return EXTRA_CATEGORY_KEYS[key];
  return /^\d+$/.test(key) ? extraCategoryFromValue(Number(key)) : null;
}

/** @param {any} frame @param {any} view @returns {number | null} */
function resolveExtraFormId(frame, view) {
  if (!frame || frame.screen !== 'extra' || frame.offline === true) return null;
  const sub = firstPresentVal([frame.subScreen, frame.extraSubScreen, frame.subFormId, view?.subScreen]);
  const subCat = extraCategoryFromValue(sub);
  if (subCat !== null) return 49 + subCat;
  if (sub === 'hub' || sub === EXTRA_HUB_FORM_ID) return EXTRA_HUB_FORM_ID;
  const explicitCat = extraCategoryFromValue(firstPresentVal([frame.extraCategory, view?.menu]));
  if (explicitCat !== null) return 49 + explicitCat;
  if (Number.isInteger(view?.formId) && EXTRA_FORM_IDS.has(view.formId)) return view.formId;
  const activeCat = extraCategoryFromValue(firstPresentVal([view?.activeCategory, frame.activeCategory, frame.formId]));
  if (view?.hub === false) return 49 + (activeCat ?? 0);
  if (view?.hub !== true && view?.menu !== 'hub' && activeCat !== null) return 49 + activeCat;
  return EXTRA_FORM_IDS.has(frame.formId) ? frame.formId : null;
}

/** @param {any} item @returns {boolean} */
function extraItemUnlocked(item) {
  return Boolean(item) && item.unlocked !== false && item.locked !== true;
}

/** @param {any} item @returns {boolean} */
function extraItemUnread(item) {
  if (!item) return false;
  if (item.unread === true || item.isNew === true || item.new === true || item.read === false) return true;
  if (item.read === true || item.unread === false || item.isNew === false || item.new === false) return false;
  return item.unread === undefined && item.isNew === undefined && item.new === undefined && item.read === undefined;
}

/** @param {any[]} buttons @param {number} category @returns {any} */
function findExtraCategoryButton(buttons, category) {
  return buttons.find((button) => (
    button?.category === category || (button?.kind === 'medallion' && button?.id === category)
  )) ?? null;
}

/** @param {any} view @param {any[]} buttons @param {number} category @returns {{ pair: [number, number], hasTotal: boolean, unread: number, hasUnread: boolean }} */
function extractExtraCategory(view, buttons, category) {
  const model = Array.isArray(view?.categories) ? (view.categories[category] ?? null) : null;
  const button = findExtraCategoryButton(buttons, category);
  const unlocked = nonNegInt(model?.unlocked ?? button?.unlockedCount ?? 0);
  const total = nonNegInt(model?.total ?? button?.totalCount ?? 0);
  const directUnread = Number(model?.unread);
  const items = Array.isArray(model?.items) ? model.items : [];
  const derivedUnread = items.filter((item) => extraItemUnlocked(item) && extraItemUnread(item)).length;
  let unread = 0;
  let hasUnread = false;
  if (Number.isFinite(directUnread) && directUnread > 0) {
    unread = Math.trunc(directUnread);
    hasUnread = true;
  } else if (derivedUnread > 0) {
    unread = derivedUnread;
    hasUnread = true;
  } else if (Number.isFinite(Number(button?.unreadCount)) && Number(button.unreadCount) > 0) {
    unread = Math.trunc(Number(button.unreadCount));
    hasUnread = true;
  } else if (button?.unread === true) {
    unread = 1;
    hasUnread = true;
  } else if (Number.isFinite(directUnread)) {
    hasUnread = true;
  }
  return { pair: [unlocked, total], hasTotal: total > 0, unread, hasUnread };
}

/** @param {any} item @returns {string} */
function extraItemKey(item) {
  if (!item || typeof item !== 'object') return String(item ?? '');
  const unlockedFlag = item.unlocked === false || item.locked === true ? 0 : 1;
  const folder = item.folder ?? item.folderIndex ?? item.folderName ?? '';
  return `${item.id ?? ''}\x01${plainText(item.title ?? item.name ?? '')}\x01`
    + `${plainText(item.description ?? item.desc ?? '')}\x01${unlockedFlag}\x01${folder}\x01${item.endingIcon ?? ''}\x01${item.achievementIcon ?? ''}\x01${Boolean(item.unread)}`;
}

/** @param {any} list @returns {string} */
function extraListKey(list) {
  return Array.isArray(list) ? list.map(extraItemKey).join('\x02') : '';
}

/** @param {any} raw @returns {number} */
function extraSignedIndex(raw) {
  return raw !== undefined && raw >= 0 ? Math.trunc(raw) : -1;
}

/** @param {any} view @param {any} frame @param {number} formId @returns {any} */
function extractExtraSubformFields(view, frame, formId) {
  const category = formId - 49;
  const catModel = Array.isArray(view?.categories) ? (view.categories[category] ?? null) : null;
  const items = firstArrayVal([catModel?.items, view?.items, frame?.items]) ?? [];
  const folders = firstArrayVal([
    view?.explicitFolders, view?.folders, view?.categoryFolders,
    catModel?.explicitFolders, catModel?.folders, frame?.folders,
  ]) ?? null;
  const rawFolderIdx = firstFiniteVal([view?.folderIndex, view?.folder, view?.selectedFolder, frame?.folderIndex]);
  const rawScroll = firstFiniteVal([view?.scrollIndex, frame?.scrollIndex]);
  const rawPage = firstFiniteVal([view?.page, frame?.page]);
  const page = rawPage !== undefined ? nonNegInt(rawPage) : (rawScroll !== undefined ? Math.floor(nonNegInt(rawScroll) / 5) : 0);
  const rawSel = firstFiniteVal([view?.previewIndex, view?.selectedIndex, view?.selected, frame?.selectedIndex, frame?.selected]);
  const rawPlay = firstFiniteVal([view?.playingIndex, view?.bgmIndex, frame?.playingIndex]);
  const rawUnlocked = firstFiniteVal([catModel?.unlocked, view?.unlocked, frame?.unlocked]);
  const rawTotal = firstFiniteVal([catModel?.total, view?.total, frame?.total]);
  return {
    items,
    itemsKey: extraListKey(items),
    folders,
    foldersKey: extraListKey(folders),
    folderIndex: rawFolderIdx !== undefined ? nonNegInt(rawFolderIdx) : 0,
    page,
    scrollIndex: rawScroll !== undefined ? nonNegInt(rawScroll) : page,
    selectedIndex: extraSignedIndex(rawSel),
    playingIndex: extraSignedIndex(rawPlay),
    bgmPlaying: (view?.bgmPlaying ?? view?.playing ?? frame?.bgmPlaying) === true,
    detailOpen: Boolean(view?.detailOpen ?? view?.fullscreen ?? view?.artworkFullscreen ?? frame?.detailOpen),
    subUnlocked: rawUnlocked !== undefined ? nonNegInt(rawUnlocked) : items.filter(extraItemUnlocked).length,
    subTotal: rawTotal !== undefined && rawTotal > 0 ? nonNegInt(rawTotal) : items.length,
  };
}

/** @param {any} frame @param {any} router @param {number} [formId] @returns {any} */
function extractExtraSnapshot(frame, router, formId = EXTRA_HUB_FORM_ID) {
  const view = frame?.extraView ?? frame?.vmView ?? frame?.view ?? router?.vmViewOf?.('extra') ?? null;
  const buttons = Array.isArray(frame?.buttons) ? frame.buttons : [];
  const cats = [0, 1, 2, 3].map((cat) => extractExtraCategory(view, buttons, cat));
  const hasTotals = cats.some((cat) => cat.hasTotal);
  const hasUnread = cats.some((cat) => cat.hasUnread) || Array.isArray(view?.categories);
  const categoryCounts = hasTotals ? cats.map((cat) => cat.pair) : null;
  const unreadCounts = hasUnread ? cats.map((cat) => cat.unread) : null;
  const pressedReg = mappedPressedReg(frame?.pressedPanel ?? router?.pressedPanel ?? null, EXTRA_PRESS_REG_BY_PANEL);
  if (formId === EXTRA_HUB_FORM_ID) {
    return {
      formId,
      unlocked: cats.reduce((sum, cat) => sum + cat.pair[0], 0),
      total: hasTotals ? cats.reduce((sum, cat) => sum + cat.pair[1], 0) : DEFAULT_EXTRA_TOTAL,
      categoryCounts,
      unreadCounts,
      items: [],
      itemsKey: '',
      folders: null,
      foldersKey: '',
      folderIndex: 0,
      page: 0,
      scrollIndex: 0,
      selectedIndex: 0,
      playingIndex: -1,
      bgmPlaying: false,
      detailOpen: false,
      pressedReg,
    };
  }
  const sub = extractExtraSubformFields(view, frame, formId);
  return {
    formId,
    unlocked: sub.subUnlocked,
    total: sub.subTotal,
    categoryCounts,
    unreadCounts,
    items: sub.items,
    itemsKey: sub.itemsKey,
    folders: sub.folders,
    foldersKey: sub.foldersKey,
    folderIndex: sub.folderIndex,
    page: sub.page,
    scrollIndex: sub.scrollIndex,
    selectedIndex: sub.selectedIndex,
    playingIndex: sub.playingIndex,
    bgmPlaying: sub.bgmPlaying,
    detailOpen: sub.detailOpen,
    pressedReg,
  };
}

/** @param {Array<[number, number]> | null} a @param {Array<[number, number]> | null} b @returns {boolean} */
function pairsEqual(a, b) {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i][0] !== b[i][0] || a[i][1] !== b[i][1]) return false;
  }
  return true;
}

/** @param {any} a @param {any} b @returns {boolean} */
function numArraysEqual(a, b) {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/** @param {any} a @param {any} b @returns {boolean} */
function extraSubformEqual(a, b) {
  return a.folderIndex === b.folderIndex
    && a.page === b.page
    && a.scrollIndex === b.scrollIndex
    && a.selectedIndex === b.selectedIndex
    && a.playingIndex === b.playingIndex
    && a.bgmPlaying === b.bgmPlaying
    && a.detailOpen === b.detailOpen
    && a.itemsKey === b.itemsKey
    && a.foldersKey === b.foldersKey;
}

/** @param {any} a @param {any} b @returns {boolean} */
function extraSnapshotEqual(a, b) {
  if (!a || !b || a.formId !== b.formId) return false;
  const baseEqual = a.unlocked === b.unlocked
    && a.total === b.total
    && a.pressedReg === b.pressedReg
    && pairsEqual(a.categoryCounts, b.categoryCounts)
    && numArraysEqual(a.unreadCounts, b.unreadCounts);
  if (!baseEqual) return false;
  return a.formId === EXTRA_HUB_FORM_ID || extraSubformEqual(a, b);
}

/** @param {any} frame @param {any} collectionView @returns {boolean} */
function isCollectionDetailFrame(frame, collectionView) {
  if (collectionView?.detailOpen === true || collectionView?.detail === true) return true;
  if (collectionView?.detailFullscreen === true || collectionView?.tab === 'detail') return true;
  if (frame?.detailOpen === true || frame?.detailFullscreen === true) return true;
  return frame?.formId === COLLECTION_DETAIL_FORM_ID;
}

/** @param {any} frame @param {any} collectionView @returns {number | null} */
function resolveCollectionSubFormId(frame, collectionView) {
  if (!frame || frame.screen !== 'collection' || frame.offline === true) return null;
  if (isCollectionDetailFrame(frame, collectionView)) return COLLECTION_DETAIL_FORM_ID;
  const tab = collectionView?.tab ?? frame?.vmView?.tab ?? frame?.collectionTab ?? null;
  if (typeof tab === 'string' && tab in COLLECTION_SUBFORM_BY_TAB) {
    return COLLECTION_SUBFORM_BY_TAB[tab];
  }
  const formId = collectionView?.formId ?? frame?.formId;
  if (formId === COLLECTION_BASE_FORM_ID) return COLLECTION_INTRO_FORM_ID;
  if (formId === COLLECTION_INTRO_FORM_ID || formId === COLLECTION_CHAR_FORM_ID
    || formId === COLLECTION_OTHER_FORM_ID || formId === COLLECTION_RAIL_FORM_ID) {
    return formId;
  }
  return null;
}

/** @param {any} tables @param {string} name @param {number} defaultStride @returns {any} */
function collSheetView(tables, name, defaultStride) {
  const sheet = tables?.sheets?.[name];
  if (!sheet?.rows) return null;
  try {
    const rows = sheet.rows;
    const buffer = rows instanceof ArrayBuffer ? rows : rows.buffer;
    if (!(buffer instanceof ArrayBuffer)) return null;
    const dv = rows instanceof ArrayBuffer
      ? new DataView(rows)
      : new DataView(buffer, rows.byteOffset ?? 0, rows.byteLength ?? buffer.byteLength);
    const stride = Number.isInteger(sheet.stride) && sheet.stride > 0 ? sheet.stride : defaultStride;
    if (!(stride > 0)) return null;
    const count = Number.isInteger(sheet.count) && sheet.count >= 0
      ? sheet.count : Math.floor(dv.byteLength / stride);
    return { dv, stride, count };
  } catch {
    return null;
  }
}

/** @param {any} view @param {number} row @param {number} offset @returns {boolean} */
function collSheetRowValid(view, row, offset) {
  if (!view?.dv || row < 0) return false;
  const pos = row * view.stride + offset;
  if (pos + 2 > view.dv.byteLength) return false;
  return view.dv.getInt16(pos, true) >= 0;
}

/** @param {any} item @returns {any[]} */
function collNotesOf(item) {
  if (Array.isArray(item?.notes) && item.notes.length > 0) return item.notes;
  if (Array.isArray(item?.dossierNotes) && item.dossierNotes.length > 0) return item.dossierNotes;
  return [];
}

/** @param {any} item @returns {boolean} */
function collItemUnlocked(item) {
  return Boolean(item) && item.unlocked !== false && item.locked !== true;
}

/** @param {any} item @param {number} fallback @returns {number} */
function collRowIndex(item, fallback) {
  for (const value of [item?.set06Row, item?.sourceRow, item?.row, item?.index]) {
    if (Number.isInteger(value) && value >= 0) return value;
  }
  return fallback;
}

/** @param {any} state @param {number} cat @param {any} view @param {number | null} offset @returns {{ unlocked: number, total: number }} */
function collNativePool(state, cat, view, offset) {
  const list = state?.items?.[cat] ?? state?.items?.[String(cat)];
  if (cat === 0) {
    let notesTotal = 0;
    let unlocked = 0;
    if (Array.isArray(list)) {
      for (const item of list) {
        const notes = collNotesOf(item);
        notesTotal += notes.length;
        unlocked += notes.filter(collItemUnlocked).length;
      }
    }
    return { unlocked, total: view.count > 0 ? view.count : notesTotal };
  }
  let total = 0;
  for (let row = 0; row < view.count; row += 1) {
    if (offset === null || collSheetRowValid(view, row, offset)) total += 1;
  }
  let unlocked = 0;
  if (Array.isArray(list)) {
    list.forEach((item, idx) => {
      const valid = offset === null || collSheetRowValid(view, collRowIndex(item, idx), offset);
      if (valid && collItemUnlocked(item)) unlocked += 1;
    });
  }
  return { unlocked, total };
}

/** @param {any} state @returns {{ unlocked: number, total: number }} */
function collSummaryOf(state) {
  if (state?.tables?.sheets) {
    let unlocked = 0;
    let total = 0;
    let complete = true;
    for (const spec of COLL_SHEET_SPECS) {
      const view = collSheetView(state.tables, spec.name, spec.stride);
      if (!view) { complete = false; break; }
      const pool = collNativePool(state, spec.cat, view, spec.offset);
      unlocked += pool.unlocked;
      total += pool.total;
    }
    if (complete) return { unlocked, total };
  }
  const counts = state?.counts;
  if (Number.isFinite(counts?.unlocked) || Number.isFinite(counts?.total)) {
    return {
      unlocked: nonNegInt(counts?.unlocked ?? 0),
      total: nonNegInt(counts?.total ?? DEFAULT_COLLECTION_TOTAL),
    };
  }
  return { unlocked: 0, total: DEFAULT_COLLECTION_TOTAL };
}

/** @param {any} item @param {boolean} tablesPresent @returns {boolean} */
function collItemUnread(item, tablesPresent) {
  if (!item) return false;
  if (item.unread === true || item.isNew === true || item.new === true) return true;
  if (item.read === true || item.unread === false || item.isNew === false || item.new === false) return false;
  return tablesPresent && item.unread === undefined && item.isNew === undefined && item.new === undefined;
}

/** @param {any} source @returns {Iterable<any>} */
function sourceKeysOf(source) {
  if (source instanceof Set || Array.isArray(source)) return source;
  if (source instanceof Map) return source.keys();
  if (source && typeof source === 'object') return Object.keys(source);
  return [];
}

/** @param {any} state @param {any} frame @param {any} collectionView @returns {Set<string>} */
function collReadNotesOf(state, frame, collectionView) {
  const read = new Set();
  const add = (source, charLevel) => {
    for (const key of sourceKeysOf(source)) {
      if (typeof key !== 'string') continue;
      if (charLevel) {
        const match = /^0:(\d+)$/.exec(key);
        if (match) { read.add(`${match[1]}:*`); continue; }
      }
      read.add(key);
    }
  };
  add(collectionView?.readNotes, false);
  add(state?.readNotes, false);
  add(frame?.readNotes, false);
  add(collectionView?.collectionReadSet, true);
  add(state?.collectionReadSet, true);
  add(frame?.collectionReadSet, true);
  return read;
}

/** @param {any} state @param {Set<string>} readNotes @param {boolean} tablesPresent @returns {number} */
function collCharUnread(state, readNotes, tablesPresent) {
  const list = state?.items?.[0] ?? state?.items?.['0'];
  if (!Array.isArray(list)) return 0;
  let total = 0;
  let hasNotes = false;
  list.forEach((item, charIdx) => {
    const notes = collNotesOf(item);
    if (notes.length > 0) hasNotes = true;
    total += notes.filter((note, noteIdx) => {
      if (note?.cell === 2 || note?.read === true) return false;
      if (!collItemUnlocked(note) || !collItemUnread(note, tablesPresent)) return false;
      const noteKey = Number.isInteger(note?.index) ? note.index : noteIdx;
      return !readNotes.has(`${charIdx}:${noteKey}`) && !readNotes.has(`${charIdx}:*`);
    }).length;
  });
  if (hasNotes) return total;
  return list.filter((item) => collItemUnlocked(item) && collItemUnread(item, tablesPresent)).length;
}

/** @param {any} buttons @param {number} cat @returns {any} */
function collTabButton(buttons, cat) {
  return buttons.find((btn) => btn?.id === cat || btn?.category === cat || btn?.panel === `CategoryTab_${cat}`) ?? null;
}

/** @param {any} state @param {any} frame @param {any} collectionView @returns {number[]} */
function collTabCountsOf(state, frame, collectionView) {
  const direct = collectionView?.tabCounts;
  if (Array.isArray(direct)) return [0, 1, 2, 3].map((i) => nonNegInt(direct[i]));
  const buttons = Array.isArray(frame?.buttons) ? frame.buttons : [];
  const tablesPresent = Boolean(state?.tables?.sheets);
  const readNotes = collReadNotesOf(state, frame, collectionView);
  const by = state?.counts?.byCategory;
  const view18 = tablesPresent ? collSheetView(state.tables, 'SET_18', 20) : null;
  return [0, 1, 2, 3].map((cat) => {
    const btn = collTabButton(buttons, cat);
    const explicit = btn?.unreadCount ?? btn?.newCount ?? state?.unreadByCategory?.[cat]
      ?? state?.unreadCounts?.[cat] ?? by?.[cat]?.unread ?? by?.[String(cat)]?.unread;
    if (Number.isFinite(explicit)) return nonNegInt(explicit);
    if (btn?.unread === true || btn?.isNew === true || btn?.new === true) return 1;
    if (cat === 0) return collCharUnread(state, readNotes, tablesPresent);
    const list = state?.items?.[cat] ?? state?.items?.[String(cat)];
    if (!Array.isArray(list)) return 0;
    return list.filter((item, idx) => (
      collItemUnlocked(item)
      && collItemUnread(item, tablesPresent)
      && (!view18 || cat !== 3 || collSheetRowValid(view18, collRowIndex(item, idx), 0))
    )).length;
  });
}

/** @param {any} frame @param {any} collectionView @param {number} [subFormId] @returns {any} */
function extractCollectionSnapshot(frame, collectionView, subFormId = COLLECTION_INTRO_FORM_ID) {
  const state = collectionView?.state ?? frame?.collectionState ?? collectionView ?? null;
  const { unlocked, total } = collSummaryOf(state);
  const targetGoalsRaw = collectionView?.targetGoals ?? collectionView?.introItems ?? frame?.introItems ?? state?.introItems;
  const targetGoals = Array.isArray(targetGoalsRaw) ? targetGoalsRaw : [];
  const explicitGoalFlag = collectionView?.hasTargetGoal ?? frame?.hasTargetGoal ?? state?.hasTargetGoal;
  const hasTargetGoal = typeof explicitGoalFlag === 'boolean' ? explicitGoalFlag : targetGoals.length > 0;
  const tabCounts = collTabCountsOf(state, frame, collectionView);
  const pressedReg = mappedPressedReg(frame?.pressedPanel ?? null, COLLECTION_PRESS_REG_BY_PANEL);
  const railActiveTab = collRailActiveTabOf(frame, collectionView, state, subFormId);
  return {
    subFormId,
    unlocked,
    total,
    hasTargetGoal,
    targetGoals,
    tabCounts,
    activeTab: railActiveTab,
    pressedReg,
    detail: subFormId === COLLECTION_DETAIL_FORM_ID ? extractCollectionDetailSnapshot(frame, collectionView, state) : null,
    char: subFormId === COLLECTION_CHAR_FORM_ID ? extractCollectionCharSnapshot(frame, collectionView, state) : null,
    other: subFormId === COLLECTION_OTHER_FORM_ID ? extractCollectionOtherSnapshot(frame, collectionView, state) : null,
  };
}

/** @param {any} frame @param {any} collectionView @param {any} state @param {number} subFormId @returns {string | null} */
function collRailActiveTabOf(frame, collectionView, state, subFormId) {
  if (subFormId === COLLECTION_INTRO_FORM_ID) return 'intro';
  if (subFormId === COLLECTION_CHAR_FORM_ID) return 'character';
  if (subFormId === COLLECTION_OTHER_FORM_ID) {
    const cat = collOtherCategoryOf(frame, collectionView, state);
    return COLLECTION_TAB_BY_CAT[cat] ?? 'case';
  }
  const explicit = collectionView?.activeTab ?? collectionView?.tab;
  return typeof explicit === 'string' && explicit in COLLECTION_CAT_BY_TAB ? explicit : null;
}

/** @param {any} frame @param {any} collectionView @param {any} state @returns {number} */
function collOtherCategoryOf(frame, collectionView, state) {
  const tab = collectionView?.tab ?? frame?.vmView?.tab ?? frame?.collectionTab ?? null;
  if (typeof tab === 'string' && tab in COLLECTION_CAT_BY_TAB) {
    const mapped = COLLECTION_CAT_BY_TAB[tab];
    if (tab !== 'other') return mapped;
  }
  const explicit = firstFiniteVal([collectionView?.activeTab, state?.activeCategory, frame?.activeCategory]);
  if (explicit !== undefined && explicit >= 1 && explicit <= 3) return Math.trunc(explicit);
  return 1;
}

/** @param {any} item @returns {string} */
function collRowKey(item) {
  if (!item || typeof item !== 'object') return String(item ?? '');
  const unlocked = collItemUnlocked(item) ? 1 : 0;
  const unread = item.unread === true || item.isNew === true || item.read === false ? 1 : 0;
  const label = plainText(item.label ?? item.title ?? item.name ?? '');
  const val = plainText(item.value ?? item.description ?? item.desc ?? '');
  return `${item.id ?? item.index ?? ''}\x01${label}\x01${val}\x01${unlocked}\x01${unread}`;
}

/** @param {any} list @returns {string} */
function collListKey(list) {
  return Array.isArray(list) ? list.map(collRowKey).join('\x02') : '';
}

/** @param {any} ch @returns {Array<{ label: string, value: string }>} */
function collProfileNotesOf(ch) {
  if (!ch || !collItemUnlocked(ch)) return [];
  const raw = [
    typeof ch.gender === 'string' ? ch.gender : '',
    ch.age != null ? String(ch.age) : '',
    typeof ch.birthday === 'string' ? ch.birthday : '',
    ch.heightCm != null ? `${ch.heightCm}cm` : '',
    ch.weightKg != null ? `${ch.weightKg}kg` : '',
    typeof ch.bloodType === 'string' ? ch.bloodType : '',
    typeof ch.job === 'string' ? ch.job : '',
  ];
  if (raw.every((v) => v === '')) return [];
  return COLLECTION_PROFILE_LABELS.map((label, i) => ({ label, value: raw[i] }));
}

/** @param {any[]} charNotes @returns {any[]} */
function collCardsFromNotes(charNotes) {
  if (!Array.isArray(charNotes) || charNotes.length === 0) return [];
  // Only unlocked notes become cards. Falling back to every note when
  // none are unlocked would hand locked note text to the painter.
  const pool = charNotes.map((note, idx) => ({ note, idx })).filter((e) => collItemUnlocked(e.note));
  const ord = (e) => (Number.isInteger(e.note?.index) ? e.note.index : e.idx);
  return [...pool]
    .sort((a, b) => ord(b) - ord(a))
    .map((e) => ({ ...(e.note && typeof e.note === 'object' ? e.note : { text: String(e.note ?? '') }), indexValue: ord(e) + 1 }));
}

/** @param {any} collectionView @param {any} frame @param {boolean} hasSelection @returns {'1card' | '2card'} */
function collCharViewModeOf(collectionView, frame, hasSelection) {
  if (collectionView?.viewMode === '2card' || collectionView?.viewMode === '1card') return collectionView.viewMode;
  const dossier = firstFiniteVal([collectionView?.dossierMode, frame?.dossierMode]);
  if (dossier === 0) return '2card';
  if (dossier === 1) return '1card';
  return hasSelection ? '1card' : '2card';
}

/** @param {any} frame @param {any} collectionView @param {any} state @returns {any} */
function extractCollectionCharSnapshot(frame, collectionView, state) {
  const characters = firstArrayVal([collectionView?.characters, state?.items?.[0], state?.items?.['0'], frame?.characters]) ?? [];
  const rawSel = firstFiniteVal([collectionView?.selectedCharIndex, collectionView?.charIndex, collectionView?.selected, frame?.selected]);
  const hasSelection = rawSel !== undefined && rawSel >= 0;
  const selectedCharIndex = hasSelection ? Math.trunc(rawSel) : 0;
  const rawPage = firstFiniteVal([collectionView?.page, collectionView?.cardPage, frame?.cardPage]);
  const rawCharStart = firstFiniteVal([collectionView?.charStart, state?.charStart, frame?.charStart]);
  const charStart = rawCharStart !== undefined ? nonNegInt(rawCharStart) : Math.floor(selectedCharIndex / 3) * 3;
  const selectedChar = characters[selectedCharIndex] ?? characters[0] ?? null;
  const charNotes = collNotesOf(selectedChar);
  // A locked selected character exposes no notes/cards at all (the
  // painter still draws its silhouette slot from `characters`).
  const selectedLocked = selectedChar ? !collItemUnlocked(selectedChar) : false;
  const cards = selectedLocked ? [] : (firstArrayVal([collectionView?.cards]) ?? collCardsFromNotes(charNotes));
  const notes = selectedLocked ? [] : (firstArrayVal([collectionView?.notes]) ?? collProfileNotesOf(selectedChar));
  const rawUnlocked = firstFiniteVal([collectionView?.notesUnlocked]);
  const rawTotal = firstFiniteVal([collectionView?.notesTotal]);
  const notesUnlocked = rawUnlocked !== undefined ? nonNegInt(rawUnlocked) : (charNotes.length > 0 ? charNotes.filter(collItemUnlocked).length : undefined);
  const notesTotal = rawTotal !== undefined ? nonNegInt(rawTotal) : (charNotes.length > 0 ? charNotes.length : undefined);
  const showCardDown = firstBoolVal([collectionView?.showCardDown, frame?.showCardDown]);
  const snap = {
    viewMode: collCharViewModeOf(collectionView, frame, hasSelection),
    characters,
    charStart,
    selectedCharIndex,
    cards,
    cardPage: rawPage !== undefined ? nonNegInt(rawPage) : 0,
    notes,
    scrollIndex: nonNegInt(firstFiniteVal([collectionView?.scrollIndex, frame?.scrollIndex]) ?? 0),
    notesUnlocked,
    notesTotal,
    showCardDown,
  };
  const key = [
    snap.viewMode, snap.charStart, snap.selectedCharIndex, snap.cardPage, snap.scrollIndex,
    snap.notesUnlocked ?? '', snap.notesTotal ?? '', snap.showCardDown ?? '',
    collListKey(snap.characters), collListKey(snap.cards), collListKey(snap.notes),
  ].join('\x03');
  return { ...snap, key };
}

/** @param {any[]} items @returns {any[]} */
function collDeriveFolders(items) {
  const groups = [];
  const byName = new Map();
  for (const item of items) {
    const title = collFolderNameOf(item);
    let group = byName.get(title);
    if (!group) {
      group = { index: groups.length, title, total: 0, unlocked: 0, locked: false, unread: false };
      byName.set(title, group);
      groups.push(group);
    }
    group.total += 1;
    if (collItemUnlocked(item)) {
      group.unlocked += 1;
      if (item?.unread === true || item?.isNew === true) group.unread = true;
    }
  }
  for (const group of groups) group.locked = group.unlocked === 0;
  return groups;
}

/** @param {any} folder @param {number} index @returns {any} */
function collNormalizeFolder(folder, index) {
  const f = folder && typeof folder === 'object' ? folder : {};
  const total = nonNegInt(firstFiniteVal([f.total, f.totalCount, f.count, f.size]) ?? 0);
  const rawUnlocked = firstFiniteVal([f.unlocked, f.unlockedCount, f.open, f.openCount]);
  const unlocked = rawUnlocked !== undefined ? nonNegInt(rawUnlocked) : total;
  const title = plainText(f.title ?? f.name ?? f.label ?? '');
  const locked = f.locked === true || f.unlocked === false;
  const unread = f.unread === true || f.isNew === true || (Number.isFinite(f.unreadCount) && f.unreadCount > 0);
  return { index, title, total, unlocked, locked, unread };
}

/** @param {any} frame @param {any} collectionView @param {any} state @returns {any} */
function extractCollectionOtherSnapshot(frame, collectionView, state) {
  const activeTab = collOtherCategoryOf(frame, collectionView, state);
  const allItems = firstArrayVal([collectionView?.rows, state?.items?.[activeTab], state?.items?.[String(activeTab)], frame?.rows]) ?? [];
  const rawFolders = firstArrayVal([
    collectionView?.folders, collectionView?.categoryFolders, state?.folders,
    state?.foldersByCategory?.[activeTab], state?.foldersByCategory?.[String(activeTab)], frame?.folders,
  ]);
  const folders = rawFolders ? rawFolders.map(collNormalizeFolder) : collDeriveFolders(allItems);
  const folderStart = nonNegInt(firstFiniteVal([collectionView?.folderStart, collectionView?.folderWindowStart, collectionView?.folderOffset, frame?.folderStart]) ?? 0);
  const folderIndex = nonNegInt(firstFiniteVal([collectionView?.folderIndex, collectionView?.folder, collectionView?.selectedFolder, state?.folderIndex]) ?? 0);
  const totalFolders = nonNegInt(firstFiniteVal([collectionView?.totalFolders]) ?? folders.length);
  const activeFolder = folders[folderStart + folderIndex] ?? folders[0] ?? null;
  const explicitRows = Array.isArray(collectionView?.rows) ? collectionView.rows : null;
  const filteredRows = activeFolder ? allItems.filter((item) => collFolderNameOf(item) === activeFolder.title) : [];
  const rows = explicitRows ?? (filteredRows.length > 0 ? filteredRows : allItems);
  const listPage = nonNegInt(firstFiniteVal([collectionView?.listPage, collectionView?.page, frame?.listPage]) ?? 0);
  const rawListUnlocked = firstFiniteVal([collectionView?.listUnlocked]);
  const rawListTotal = firstFiniteVal([collectionView?.listTotal]);
  const listUnlocked = rawListUnlocked !== undefined ? nonNegInt(rawListUnlocked) : (activeFolder?.unlocked ?? rows.filter(collItemUnlocked).length);
  const listTotal = rawListTotal !== undefined ? nonNegInt(rawListTotal) : (activeFolder?.total ?? rows.length);
  const showFolderDown = firstBoolVal([collectionView?.showFolderDown, frame?.showFolderDown]);
  const showListDown = firstBoolVal([collectionView?.showListDown, frame?.showListDown]);
  const snap = {
    activeTab, folders, totalFolders, folderStart, folderIndex, rows, listPage,
    listUnlocked, listTotal, showFolderDown, showListDown,
  };
  const key = [
    activeTab, totalFolders, folderStart, folderIndex, listPage, listUnlocked, listTotal,
    showFolderDown ?? '', showListDown ?? '', collListKey(folders), collListKey(rows),
  ].join('\x03');
  return { ...snap, key };
}

/**
 * Detail (Form 15) category: the tab's own category first, then any
 * explicit numeric category on the view/state/frame — including 0
 * (character), which must stay character and never be re-read as the
 * case list. Only a frame carrying no category information at all
 * keeps the legacy case default.
 * @param {any} frame @param {any} collectionView @param {any} state @returns {number}
 */
function collDetailCategoryOf(frame, collectionView, state) {
  const tab = collectionView?.tab ?? frame?.vmView?.tab ?? frame?.collectionTab ?? null;
  if (typeof tab === 'string' && tab in COLLECTION_CAT_BY_TAB && tab !== 'other') {
    return COLLECTION_CAT_BY_TAB[tab];
  }
  const explicit = firstFiniteVal([
    collectionView?.activeCategory, state?.activeCategory, frame?.activeCategory,
    collectionView?.activeTab, state?.activeTab, frame?.activeTab,
  ]);
  if (explicit !== undefined && explicit >= 0 && explicit <= 3) return Math.trunc(explicit);
  const activeTab = collectionView?.activeTab ?? state?.activeTab ?? frame?.activeTab;
  if (typeof activeTab === 'string' && activeTab in COLLECTION_CAT_BY_TAB && activeTab !== 'other') {
    return COLLECTION_CAT_BY_TAB[activeTab];
  }
  return 1;
}

/**
 * Resolve the Form 15 detail item, failing closed: a locked, missing,
 * or wrong-list entry yields null (blank detail) instead of leaking
 * that entry's title/image/body. A direct `detailItem` must itself be
 * open and must not point at a locked list entry.
 * @param {any} collectionView @param {any} state @param {any} list @returns {any}
 */
function pickCollectionDetailItem(collectionView, state, list) {
  const direct = firstPresentVal([
    collectionView?.detailItem,
    collectionView?.detail && typeof collectionView.detail === 'object' ? collectionView.detail : null,
    state?.detailItem,
  ]);
  if (direct) {
    if (!collItemUnlocked(direct)) return null;
    const idxRaw = firstFiniteVal([direct.index, direct.id]);
    if (idxRaw !== undefined && Array.isArray(list)) {
      const pointed = list[Math.trunc(idxRaw)];
      if (pointed && !collItemUnlocked(pointed)) return null;
    }
    return direct;
  }
  const sel = firstFiniteVal([collectionView?.selected]);
  if (!Array.isArray(list) || sel === undefined || sel < 0) return null;
  const item = list[Math.trunc(sel)] ?? null;
  return item && collItemUnlocked(item) ? item : null;
}

/** @param {any} frame @param {any} collectionView @param {any} detail @param {number} activeCat @returns {Record<string, any>} */
function collectionDetailTextFields(frame, collectionView, detail, activeCat) {
  return {
    title: firstText([collectionView?.title, detail?.title, detail?.name, detail?.label, frame?.title]),
    categoryLabel: firstText([collectionView?.categoryLabel, detail?.categoryLabel, COLLECTION_CAT_LABELS[activeCat]]),
    bodyText: firstText([collectionView?.bodyText, collectionView?.body, detail?.description, detail?.desc, detail?.text, frame?.body]),
  };
}

/** @param {any} collectionView @param {any} detail @returns {Record<string, any>} */
function collectionDetailImageFields(collectionView, detail) {
  const art = detail?.artwork && typeof detail.artwork === 'object' ? detail.artwork : null;
  const imgSetRaw = firstFiniteVal([collectionView?.imageSetNo, detail?.imageSetNo, detail?.imgSet, art?.imgSet, art?.imgSetNo]);
  return {
    imageSetNo: imgSetRaw !== undefined && imgSetRaw >= 0 ? Math.trunc(imgSetRaw) : null,
    imageNo: nonNegInt(firstFiniteVal([collectionView?.imageNo, detail?.imageNo, detail?.imgNo, art?.imgNo, art?.imgIndex]) ?? 0),
    imageX: firstFiniteVal([collectionView?.imageX, detail?.imageX]) ?? null,
    imageY: firstFiniteVal([collectionView?.imageY, detail?.imageY]) ?? null,
    imageW: firstFiniteVal([collectionView?.imageW, detail?.imageW]) ?? null,
    imageH: firstFiniteVal([collectionView?.imageH, detail?.imageH]) ?? null,
  };
}

/** Blank Form 15 detail (no item may be shown). */
function blankCollectionDetailSnapshot() {
  return {
    title: '', categoryLabel: '', bodyText: '', bodyLine: 0, itemIndex: 0, itemTotal: 0,
    imageSetNo: null, imageNo: 0, imageX: null, imageY: null, imageW: null, imageH: null,
    key: 'detail-blank',
  };
}

/** @param {any} frame @param {any} collectionView @param {any} state @returns {any} */
function extractCollectionDetailSnapshot(frame, collectionView, state) {
  const activeCat = collDetailCategoryOf(frame, collectionView, state);
  // Characters live on Form 56; a character-category detail frame must
  // not fall through to the case list (the original leak path).
  if (activeCat === 0) return blankCollectionDetailSnapshot();
  const list = state?.items?.[activeCat] ?? state?.items?.[String(activeCat)];
  const detail = pickCollectionDetailItem(collectionView, state, list);
  // No validated item: when a list exists to check against, the detail
  // stays blank rather than trusting view/frame text fallbacks.
  if (!detail && Array.isArray(list)) return blankCollectionDetailSnapshot();
  const sel = firstFiniteVal([collectionView?.selected, detail?.index]);
  const text = collectionDetailTextFields(frame, collectionView, detail, activeCat);
  const image = collectionDetailImageFields(collectionView, detail);
  const itemIndex = nonNegInt(firstFiniteVal([collectionView?.itemIndex, detail?.itemIndex, sel]) ?? 0);
  const itemTotal = nonNegInt(firstFiniteVal([collectionView?.itemTotal, detail?.itemTotal, Array.isArray(list) ? list.length : undefined]) ?? 0);
  const bodyLine = nonNegInt(collectionView?.bodyLine ?? 0);
  const key = [
    text.title, text.categoryLabel, text.bodyText, bodyLine, itemIndex, itemTotal,
    image.imageSetNo ?? '', image.imageNo, image.imageX ?? '', image.imageY ?? '', image.imageW ?? '', image.imageH ?? '',
  ].join('\x03');
  return { ...text, bodyLine, itemIndex, itemTotal, ...image, key };
}

/** @param {any[]} lines @returns {string} */
function staffRollLinesKey(lines) {
  return lines.map((entry) => {
    if (typeof entry === 'string') return entry;
    if (entry?.bytes instanceof Uint8Array) {
      return `${BACKLOG_TEXT_DECODER.decode(entry.bytes)}\x01${entry?.y ?? ''}\x01${entry?.h ?? ''}`;
    }
    return `${entry?.text ?? ''}\x01${entry?.y ?? ''}\x01${entry?.h ?? ''}`;
  }).join('\x02');
}

/** @param {any} state @returns {any} */
function extractStaffRollSnapshot(state) {
  const lines = firstArrayVal([state?.lines, state?.rows]) ?? [];
  const rawScroll = firstFiniteVal([state?.scrollY]);
  return {
    lines,
    linesKey: staffRollLinesKey(lines),
    scrollY: rawScroll !== undefined ? Math.trunc(rawScroll) : 0,
    fastForward: Boolean(state?.fastForward ?? state?.held),
    skipPressed: Boolean(state?.skipPressed),
    touchSkip: firstBoolVal([state?.touchSkip]),
    tables: state?.tables,
    images: firstArrayVal([state?.images]),
  };
}

/** @param {any} raw @param {number} fallbackSlot @returns {any | null} */
function normalizeInvenItem(raw, fallbackSlot) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    const itemIdx = Math.trunc(raw);
    return itemIdx < 0 ? null : { slot: fallbackSlot, itemIdx, imgSet: -1, imgNo: 0 };
  }
  const itemIdx = Number.isInteger(raw.itemIdx) ? raw.itemIdx : 0;
  if (itemIdx < 0) return null;
  const slot = Number.isInteger(raw.slot) ? raw.slot : fallbackSlot;
  const imgSet = Number.isInteger(raw.imgSet) ? raw.imgSet : -1;
  const imgNo = Number.isInteger(raw.imgNo) && raw.imgNo >= 0 ? raw.imgNo : 0;
  return {
    slot,
    itemIdx,
    imgSet,
    imgNo,
    ...(typeof raw.name === 'string' ? { name: raw.name } : {}),
    ...(typeof raw.desc === 'string' ? { desc: raw.desc } : {}),
  };
}

/** @param {any} model @returns {any[]} */
function normalizeInvenItems(model) {
  if (Array.isArray(model?.items)) {
    return model.items.map((raw, idx) => normalizeInvenItem(raw, idx)).filter(Boolean);
  }
  return [];
}

/** @param {any} raw @returns {string} */
function invenPassKey(raw) {
  if (Array.isArray(raw)) {
    return raw.map((e) => {
      if (typeof e === 'number') return String(e);
      const id = e?.charId ?? e?.id ?? e?.char ?? e?.index ?? '';
      const setNo = e?.charSetNo ?? e?.setNo ?? '';
      return `${id}:${setNo}`;
    }).join(',');
  }
  if (Number.isInteger(raw) && raw >= 0) return `n:${raw}`;
  if (raw && Number.isInteger(raw.mask)) return `m:${raw.mask}`;
  return '';
}

/** @param {any} raw @returns {any} */
function cloneInvenPassChars(raw) {
  if (Array.isArray(raw)) {
    return raw.map((entry) => (entry && typeof entry === 'object' ? { ...entry } : entry));
  }
  if (raw && typeof raw === 'object' && Number.isInteger(raw.mask)) return { mask: raw.mask };
  return raw ?? null;
}

/** @param {any} pressedId @param {any} model @returns {string | null} */
function invenPressedKey(pressedId, model) {
  const raw = pressedId !== undefined
    ? pressedId
    : (model?.pressedId ?? model?.pressedControl ?? model?.pressed ?? null);
  return typeof raw === 'string' && raw.trim() ? raw.trim().toLowerCase() : null;
}

/** @param {any} model @param {any[]} items @returns {number} */
function resolveInvenSelectedSlot(model, items) {
  if (Number.isInteger(model?.curSelSlot) && model.curSelSlot >= 0) return model.curSelSlot;
  if (Number.isInteger(model?.selected) && items[model.selected]) return items[model.selected].slot;
  return 0;
}

/** @param {any} model @param {any} tables @param {any} pressedId @param {any} slideFrames @param {any} slideDir @returns {any} */
function extractInvenSnapshot(model, tables, pressedId, slideFrames, slideDir) {
  const items = normalizeInvenItems(model);
  const rawPass = model?.passChars ?? null;
  const passOpen = typeof model?.passOpen === 'boolean' ? model.passOpen : null;
  const rawSlide = slideFrames !== undefined ? slideFrames : (model?.slideFrames ?? 0);
  const slideNum = Number(rawSlide);
  const rawDir = slideDir !== undefined ? slideDir : (model?.slideDir ?? 1);
  const dirNum = Number(rawDir);
  return {
    items,
    curSelSlot: resolveInvenSelectedSlot(model, items),
    passChars: cloneInvenPassChars(rawPass),
    passKey: invenPassKey(rawPass),
    passOpen,
    tables: tables !== undefined ? (tables ?? null) : (model?.tables ?? null),
    pressedPanel: invenPressedKey(pressedId, model),
    slideFrames: Number.isFinite(slideNum) ? Math.max(0, Math.min(4, Math.trunc(slideNum))) : 0,
    slideDir: Number.isFinite(dirNum) ? (Math.sign(dirNum) || 1) : 1,
  };
}

/** @param {any[]} a @param {any[]} b @returns {boolean} */
function invenItemsEqual(a, b) {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i];
    const y = b[i];
    if (x.slot !== y.slot || x.itemIdx !== y.itemIdx || x.imgSet !== y.imgSet || x.imgNo !== y.imgNo) return false;
    if (x.name !== y.name || x.desc !== y.desc) return false;
  }
  return true;
}

/** @param {any} target @param {any} model @param {any} resolvedPassChars @returns {void} */
function warmInvenAssets(target, model, resolvedPassChars) {
  if (!target) return;
  warmSpriteSets(target, INVEN_REQUIRED_SETS);
  if (typeof target.requestImage === 'function') {
    const items = Array.isArray(model?.items) ? model.items : [];
    for (const item of items) {
      if (!Number.isInteger(item?.imgSet) || item.imgSet < 0) continue;
      const imgNo = Number.isInteger(item.imgNo) && item.imgNo >= 0 ? item.imgNo : 0;
      target.requestImage(item.imgSet, imgNo);
    }
  }
  if (typeof target.requestSet === 'function') {
    const chars = Array.isArray(resolvedPassChars)
      ? resolvedPassChars
      : (Array.isArray(model?.passChars) ? model.passChars : []);
    for (const entry of chars) {
      const setNo = entry?.charSetNo ?? entry?.setNo;
      if (Number.isInteger(setNo) && setNo >= 0) target.requestSet(setNo);
    }
  }
}

/** @param {any} raw @returns {any} */
function normalizeBackLogEntry(raw) {
  return {
    speaker: Number.isInteger(raw?.speaker) ? raw.speaker : -1,
    speakerName: typeof raw?.speakerName === 'string' ? raw.speakerName : null,
    voice: Number.isInteger(raw?.voice) ? raw.voice : -1,
    text: typeof raw?.text === 'string' ? raw.text : '',
  };
}

/** @param {any[]} rows @returns {any[]} */
function decodeBackLogRowEntries(rows) {
  return rows.map((row) => {
    const nameBytes = row?.name?.bytes;
    const bodyBytes = row?.body?.bytes;
    const speakerName = nameBytes instanceof Uint8Array ? BACKLOG_TEXT_DECODER.decode(nameBytes) : null;
    const text = bodyBytes instanceof Uint8Array ? BACKLOG_TEXT_DECODER.decode(bodyBytes) : '';
    return {
      speaker: row?.name ? 0 : -1,
      speakerName,
      voice: row?.voice ? 0 : -1,
      text,
    };
  });
}

/** @param {any} view @param {any} opts @returns {any[]} */
function extractBackLogEntries(view, opts) {
  if (Array.isArray(opts?.entries)) return opts.entries.map(normalizeBackLogEntry);
  if (Array.isArray(opts?.records)) return opts.records.map(normalizeBackLogEntry);
  if (Array.isArray(view?.entries)) return view.entries.map(normalizeBackLogEntry);
  if (Array.isArray(view?.records)) return view.records.map(normalizeBackLogEntry);
  if (Array.isArray(view?.area?.rows)) return decodeBackLogRowEntries(view.area.rows);
  return [];
}

/** @param {any} view @param {any} opts @returns {string | null} */
function extractBackLogPressed(view, opts) {
  const explicit = opts?.pressedPanel ?? opts?.pressed ?? view?.pressedPanel ?? view?.pressed;
  if (typeof explicit === 'string') {
    const key = explicit.trim().toLowerCase();
    return key.length > 0 ? key : null;
  }
  const sprites = Array.isArray(view?.sprites) ? view.sprites : [];
  if (sprites.some((s) => s?.role === 'title' && s.dataIdx === 9)) return 'back';
  if (view?.scrollbar?.up?.dataIdx === 13) return 'up';
  if (view?.scrollbar?.down?.dataIdx === 15) return 'down';
  return null;
}

/** @param {any} view @param {any} opts @returns {number | undefined} */
function extractBackLogScrollOffset(view, opts) {
  for (const value of [opts?.scrollOffset, view?.scrollOffset, view?.offset]) {
    if (Number.isFinite(value)) return Math.trunc(Number(value));
  }
  return undefined;
}

/** @param {any} view @param {any} opts @returns {number} */
function extractBackLogVoiceIndex(view, opts) {
  for (const value of [opts?.pressedVoiceIndex, view?.pressedVoiceIndex, view?.pressedVoiceEntryIndex]) {
    if (Number.isInteger(value)) return value;
  }
  return -1;
}

/** @param {any} view @param {any} opts @returns {any} */
function extractBackLogSnapshot(view, opts) {
  return {
    entries: extractBackLogEntries(view, opts),
    scrollOffset: extractBackLogScrollOffset(view, opts),
    voiceBought: opts?.voiceBought !== undefined ? opts.voiceBought : view?.voiceBought,
    pressedPanel: extractBackLogPressed(view, opts),
    pressedVoiceIndex: extractBackLogVoiceIndex(view, opts),
    tables: opts?.tables !== undefined ? (opts.tables ?? null) : (view?.tables ?? null),
  };
}

/** @param {any[]} a @param {any[]} b @returns {boolean} */
function backLogEntriesEqual(a, b) {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i];
    const y = b[i];
    if (x.speaker !== y.speaker || x.speakerName !== y.speakerName || x.voice !== y.voice || x.text !== y.text) {
      return false;
    }
  }
  return true;
}

/** @param {any} entry @param {any} next @param {boolean} entriesChanged @returns {Record<string, any> | null} */
function buildBackLogMetaPatch(entry, next, entriesChanged) {
  /** @type {Record<string, any>} */
  const patch = {};
  if (entriesChanged) patch.entries = next.entries;
  if (next.tables !== entry.tables) patch.tables = next.tables;
  if (next.voiceBought !== entry.voiceBought) patch.voiceBought = next.voiceBought;
  if (next.pressedPanel !== entry.pressedPanel) patch.pressedPanel = next.pressedPanel;
  if (next.pressedVoiceIndex !== entry.pressedVoiceIndex) patch.pressedVoiceIndex = next.pressedVoiceIndex;
  const scrollChanged = next.scrollOffset !== undefined && next.scrollOffset !== entry.scrollOffset;
  if (next.scrollOffset !== undefined && (entriesChanged || scrollChanged)) {
    patch.scrollOffset = next.scrollOffset;
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

/** @param {any[]} values @returns {number | undefined} */
function firstFiniteVal(values) {
  for (const value of values) {
    if (Number.isFinite(value)) return Number(value);
  }
  return undefined;
}

/** @param {any[]} values @returns {any} */
function firstPresentVal(values) {
  for (const value of values) {
    if (value !== null && value !== undefined) return value;
  }
  return undefined;
}

/** @param {any[]} values @returns {boolean | undefined} */
function firstBoolVal(values) {
  for (const value of values) {
    if (typeof value === 'boolean') return value;
  }
  return undefined;
}

/** @param {any} value @returns {string | number | undefined} */
function normalizePhaseOpt(value) {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return undefined;
}

/** @param {any} prev @param {any} next @param {readonly string[]} keys @returns {Record<string, any> | null} */
function buildChangedPatch(prev, next, keys) {
  /** @type {Record<string, any>} */
  const patch = {};
  let changed = false;
  for (const key of keys) {
    if (next[key] === undefined || next[key] === prev[key]) continue;
    patch[key] = next[key];
    changed = true;
  }
  return changed ? patch : null;
}

/** @param {any} target @param {any} source @param {readonly string[]} keys @returns {void} */
function copyDefinedFields(target, source, keys) {
  for (const key of keys) {
    if (source[key] !== undefined) target[key] = source[key];
  }
}

/** @param {any[]} lists @returns {any[] | undefined} */
function firstArrayVal(lists) {
  for (const list of lists) {
    if (Array.isArray(list)) return list;
  }
  return undefined;
}

/** @param {any} value @returns {string | undefined} */
function textOrUndef(value) {
  return value !== undefined ? plainText(value) : undefined;
}

/** @param {any} view @param {any} frame @param {any} router @returns {string | null} */
function pressedFromView(view, frame, router) {
  return firstPressedPanel(firstPresentVal([
    view?.pressedPanel, view?.pressed, frame?.pressedPanel, router?.pressedPanel,
  ]) ?? null);
}

/** @param {any} list @returns {string} */
function textListKey(list) {
  if (!Array.isArray(list)) return '';
  return list.map((item) => plainText(item)).join('\x01');
}

const WORLDMAP_ENTRY_ID_FIELDS = Object.freeze(['index', 'loc', 'mapNo', 'second', 'iconType', 'pinSpriteSet', 'panel']);

/** @param {any} entry @returns {string} */
function worldMapEntryKey(entry) {
  if (!entry || typeof entry !== 'object') return '';
  const parts = WORLDMAP_ENTRY_ID_FIELDS.map((key) => entry[key] ?? '');
  parts.push(
    entry.unlocked === false ? 0 : 1,
    plainText(entry.label ?? entry.name ?? ''),
    firstFiniteVal([entry.x, entry.pinX]) ?? '',
    firstFiniteVal([entry.y, entry.pinY]) ?? '',
    firstFiniteVal([entry.nameDir, entry.dir]) ?? '',
    entry.current || entry.isCurrent ? 1 : 0,
    entry.goal || entry.isGoal ? 1 : 0,
  );
  return parts.join('\x01');
}

/** @param {any} entries @returns {string} */
function worldMapEntriesKey(entries) {
  return Array.isArray(entries) ? entries.map(worldMapEntryKey).join('\x02') : '';
}

/** @param {any} frame @param {any} router @returns {any} */
function extractSystemMenuSnapshot(frame, router) {
  const pressedPanel = frame?.pressedPanel ?? router?.pressedPanel ?? null;
  return { pressedReg: mappedPressedReg(pressedPanel, SYSTEMMENU_PRESS_REG_BY_PANEL) };
}

/** @param {any} frame @param {any} router @returns {any} */
function extractWorldMapSnapshot(frame, router) {
  const view = firstPresentVal([frame?.worldmapView, frame?.vmView, router?.vmViewOf?.('worldmap')]) ?? null;
  const entries = firstArrayVal([view?.entries, frame?.entries]) ?? [];
  const rawSel = firstPresentVal([view?.selected, frame?.selected]);
  return {
    entries,
    entriesKey: worldMapEntriesKey(entries),
    pins: firstPresentVal([view?.pins, frame?.pins]) ?? null,
    cursor: firstFiniteVal([view?.cursor, frame?.cursor]),
    selected: rawSel === undefined ? -1 : rawSel,
    camX: firstFiniteVal([view?.camX, frame?.camX]),
    camY: firstFiniteVal([view?.camY, frame?.camY]),
    worldW: firstFiniteVal([view?.worldW, frame?.worldW]),
    worldH: firstFiniteVal([view?.worldH, frame?.worldH]),
    panned: firstBoolVal([view?.panned, view?.userPanned, frame?.panned]),
    showRail: firstBoolVal([view?.showRail, frame?.showRail]),
    cardShown: firstBoolVal([view?.cardShown, frame?.cardShown]),
    closeEnabled: firstBoolVal([view?.closeEnabled, frame?.closeEnabled]),
  };
}

/** @param {any} frame @param {any} router @returns {any} */
function extractInquirySnapshot(frame, router) {
  const view = firstPresentVal([frame?.inquiryView, frame?.vmView, router?.vmViewOf?.('inquiry')]) ?? null;
  const answers = firstArrayVal([view?.answers, frame?.answers]);
  const rawGauges = firstArrayVal([view?.gauges, frame?.gauges]);
  const gauges = rawGauges ? [...rawGauges] : undefined;
  return {
    phase: normalizePhaseOpt(firstPresentVal([view?.phase, view?.stage, frame?.phase, frame?.stage])),
    mode: typeof view?.mode === 'string' && view.mode ? view.mode : undefined,
    statement: textOrUndef(firstPresentVal([view?.statement, view?.question, view?.text, frame?.statement, frame?.question])),
    answerLabel: textOrUndef(firstPresentVal([view?.answerLabel, frame?.answerLabel])),
    answerText: textOrUndef(view?.answerTexts?.[view.cursor] ?? ''),
    startText: textOrUndef(firstPresentVal([view?.startText, view?.titleText, frame?.startText])),
    answers,
    answersKey: answers ? textListKey(answers) : '',
    cursor: firstFiniteVal([view?.cursor, frame?.cursor]),
    count: firstFiniteVal([view?.count, frame?.count]),
    gauges,
    gaugesKey: gauges ? gauges.join(',') : '',
    timerSec: firstFiniteVal([view?.timerSec, frame?.timerSec]),
    timerMs: firstFiniteVal([view?.timerMs, frame?.timerMs]),
    showTopBar: firstBoolVal([view?.showTopBar, frame?.showTopBar]),
    intuitionCount: firstFiniteVal([view?.intuitionCount, view?.intu, view?.intuNum, frame?.intuitionCount]),
    showIntuition: firstBoolVal([view?.showIntuition, frame?.showIntuition]),
    pressedPanel: pressedFromView(view, frame, router),
  };
}

/** @param {any} view @param {any} frame @param {'left' | 'right'} side @returns {any[] | undefined} */
function insightClueList(view, frame, side) {
  return firstArrayVal([view?.clues?.[side], view?.[side], frame?.clues?.[side]]);
}

/** @param {any} view @param {any} frame @returns {boolean | null | undefined} */
function resolveInsightVerdict(view, frame) {
  const explicit = firstBoolVal([view?.verdict, view?.correct, frame?.verdict, frame?.correct]);
  if (explicit !== undefined) return explicit;
  if (view?.verdict === null || frame?.verdict === null) return null;
  return undefined;
}

/** @param {any} frame @param {any} router @returns {any} */
function extractInsightSnapshot(frame, router) {
  const view = firstPresentVal([frame?.insightView, frame?.vmView, router?.vmViewOf?.('insight')]) ?? null;
  const left = insightClueList(view, frame, 'left');
  const right = insightClueList(view, frame, 'right');
  const clues = left !== undefined || right !== undefined ? { left: left ?? [], right: right ?? [] } : undefined;
  return {
    phase: normalizePhaseOpt(firstPresentVal([view?.stage, view?.phase, frame?.stage, frame?.phase])),
    prompt: textOrUndef(firstPresentVal([view?.prompt, view?.text, view?.startText, frame?.prompt])),
    clues,
    cluesKey: clues ? `${textListKey(clues.left)}\x02${textListKey(clues.right)}` : '',
    selectedLeft: firstFiniteVal([view?.selectedLeft, view?.leftCursor, frame?.selectedLeft]),
    selectedRight: firstFiniteVal([view?.selectedRight, view?.rightCursor, frame?.selectedRight]),
    candles: firstFiniteVal([view?.candles, frame?.candles]),
    intuitionCount: firstFiniteVal([view?.intuitionCount, view?.intu, frame?.intuitionCount]),
    confirmText: textOrUndef(firstPresentVal([view?.confirmText, frame?.confirmText])),
    verdict: resolveInsightVerdict(view, frame),
    pressedPanel: pressedFromView(view, frame, router),
  };
}

/** @param {any} frame @param {any} router @returns {any} */
function extractSubsSnapshot(frame, router) {
  const view = firstPresentVal([frame?.subsView, frame?.vmView, router?.vmViewOf?.('subs')]) ?? null;
  const clues = firstArrayVal([view?.questions, view?.clueTexts, view?.clues, frame?.questions]);
  const questions = Number.isInteger(view?.shown) ? clues?.slice(0, view.shown) : clues;
  const rawSel = firstFiniteVal([view?.selectedIdx, frame?.selectedIdx, view?.selected]);
  return {
    phase: normalizePhaseOpt(firstPresentVal([view?.stage, view?.phase, frame?.phase, frame?.stage])),
    title: textOrUndef(firstPresentVal([view?.question?.text, view?.title, view?.text, frame?.title])),
    clueImgSet: firstFiniteVal([view?.clueImgSet, frame?.clueImgSet]),
    questions,
    questionsKey: questions ? textListKey(questions) : '',
    selectedIdx: rawSel !== undefined ? Math.max(0, Math.trunc(rawSel)) : undefined,
    timerSec: firstFiniteVal([view?.timerSec, frame?.timerSec]),
    filmSetNo: firstFiniteVal([view?.filmSetNo, frame?.filmSetNo]),
    titleAlpha: firstFiniteVal([view?.titleAlpha, frame?.titleAlpha]),
    pressedPanel: pressedFromView(view, frame, router),
  };
}

/** @param {any} info @param {any} img @param {any} frame @returns {number | null | undefined} */
function normalizeItemImgSet(info, img, frame) {
  const raw = firstFiniteVal([info?.imgSet, img?.set, frame?.imgSet]);
  if (raw === undefined) return undefined;
  return raw >= 0 ? Math.trunc(raw) : null;
}

/** @param {any} a @param {any} b @returns {any} */
function extractItemInfoFadeFields(a, b) {
  return {
    alpha: firstFiniteVal([a.alpha, b.alpha]),
    alphaPct: firstFiniteVal([a.alphaPct, b.alphaPct]),
    fadeStep: firstFiniteVal([a.fadeStep, b.fadeStep]),
    fadeCounter: firstFiniteVal([a.fadeCounter, b.fadeCounter]),
    showSkip: firstBoolVal([a.showSkip, a.skippable, b.showSkip, b.skippable]),
    skipPressed: firstBoolVal([a.skipPressed, b.skipPressed]),
    skipAppear: firstBoolVal([a.skipAppear, b.skipAppear]),
    titleFontSlot: firstFiniteVal([a.titleFontSlot, b.titleFontSlot]),
    bodyFontSlot: firstFiniteVal([a.bodyFontSlot, b.bodyFontSlot]),
    phase: normalizePhaseOpt(firstPresentVal([a.phase, a.state, b.phase, b.state])),
  };
}

/** @param {any} frame @param {any} router @returns {any} */
function extractItemInfoSnapshot(frame, router) {
  const b = frame && typeof frame === 'object' ? frame : {};
  const info = b.info && typeof b.info === 'object'
    ? b.info
    : (firstPresentVal([b.vmView, router ? router.vmViewOf?.(b.screen) : undefined]) ?? {});
  const img = info.img && typeof info.img === 'object' ? info.img : {};
  const bodyFallback = b.info === true ? b.body : undefined;
  const charKind = b.screen === 'popupChar' ? 'char' : undefined;
  return {
    formId: b.formId,
    title: textOrUndef(firstPresentVal([info.title, info.name, b.title, b.name])),
    desc: textOrUndef(firstPresentVal([info.desc, info.text, info.description, b.desc, bodyFallback])),
    imgSet: normalizeItemImgSet(info, img, b),
    imgNo: firstFiniteVal([info.imgNo, img.frame, b.imgNo]),
    page: firstPresentVal([info.page, b.page]),
    kind: firstPresentVal([info.kind, b.kind, charKind]),
    pageFrameShown: firstBoolVal([info.pageFrameShown, b.pageFrameShown]),
    ...extractItemInfoFadeFields(info, b),
  };
}

/** @param {any} banner @returns {any} */
function extractMapNameSnapshot(banner) {
  const rawPhase = banner?.closing === true
    ? 'close'
    : (banner?.appearing === true ? 'appear' : firstPresentVal([banner?.phase, banner?.state]));
  return {
    name: firstText([banner?.name, banner?.title, banner?.uText, banner?.text]),
    subName: firstText([banner?.subName, banner?.dText, banner?.subText]),
    phase: normalizePhaseOpt(rawPhase),
    alpha: firstFiniteVal([banner?.alpha]),
    alphaPct: firstFiniteVal([banner?.alphaPct]),
    fadeStep: firstFiniteVal([banner?.fadeStep, banner?.stateTicks, banner?.counter]),
    showSkip: firstBoolVal([banner?.showSkip, banner?.skippable]),
    skipPressed: firstBoolVal([banner?.skipPressed]),
    skipAppear: firstBoolVal([banner?.skipAppear]),
  };
}

/** @param {any} banner @returns {any} */
function extractGoalBannerSnapshot(banner) {
  let alpha;
  if (Number.isFinite(banner?.alpha)) alpha = Number(banner.alpha);
  else if (Number.isFinite(banner?.alphaPct)) alpha = Number(banner.alphaPct) / 100;
  const rawColor = firstPresentVal([banner?.color]);
  const rawOutline = firstPresentVal([banner?.outlineColor, banner?.outline]);
  return {
    text: firstText([banner?.text, banner?.goal, banner?.goalText, banner?.label, banner?.name]),
    achieved: Boolean(banner?.achieved),
    showSkip: banner?.showSkip === true || banner?.skippable === true,
    phase: normalizePhaseOpt(firstPresentVal([banner?.phase, banner?.state])),
    color: typeof rawColor === 'string' && rawColor ? rawColor : undefined,
    outlineColor: typeof rawOutline === 'string' && rawOutline ? rawOutline : undefined,
    alpha,
    fadeStep: firstFiniteVal([banner?.fadeStep, banner?.counter]),
  };
}

/** @param {any} router @returns {any} */
function findTopItemInfoStackFrame(router) {
  const entry = findStackFrame(router, (item) => {
    if (!item || item.offline === true) return false;
    const isInfoScreen = ITEM_INFO_POPUP_SCREENS.has(item.screen);
    const hasInfoFlag = Boolean(item.info) && ITEM_INFO_POPUP_FORM_IDS.has(item.formId);
    return isInfoScreen || hasInfoFlag;
  });
  if (!entry || !ITEM_INFO_POPUP_FORM_IDS.has(entry.formId)) return null;
  const info = router?.frameInfoOf?.(entry.screen) ?? null;
  return info?.offlineForm ? null : entry;
}

/** @param {any} existing @param {any} next @returns {void} */
function applyPressedRegDiff(existing, next) {
  if (next.pressedReg === existing.pressedReg) return;
  if (typeof existing.adapter.setPressedReg === 'function') {
    existing.adapter.setPressedReg(next.pressedReg);
  } else {
    existing.adapter.setState?.({ pressedReg: next.pressedReg });
  }
  existing.pressedReg = next.pressedReg;
}

/** @param {any} existing @param {any} next @returns {void} */
function applyPressedPanelDiff(existing, next) {
  if (next.pressedPanel === existing.pressedPanel) return;
  if (typeof existing.adapter.setPressedPanel === 'function') {
    existing.adapter.setPressedPanel(next.pressedPanel);
  } else {
    existing.adapter.setState?.({ pressedPanel: next.pressedPanel });
  }
  existing.pressedPanel = next.pressedPanel;
}

const WORLDMAP_SCALAR_KEYS = Object.freeze([
  'cursor', 'camX', 'camY', 'worldW', 'worldH', 'panned', 'showRail', 'cardShown', 'closeEnabled',
]);
const INQUIRY_SCALAR_KEYS = Object.freeze([
  'phase', 'mode', 'statement', 'answerLabel', 'answerText', 'startText', 'cursor', 'count',
  'timerSec', 'timerMs', 'showTopBar', 'intuitionCount', 'showIntuition',
]);
const INSIGHT_SCALAR_KEYS = Object.freeze([
  'phase', 'prompt', 'selectedLeft', 'selectedRight', 'candles', 'verdict', 'confirmText', 'intuitionCount',
]);
const SUBS_SCALAR_KEYS = Object.freeze([
  'phase', 'title', 'selectedIdx', 'timerSec', 'filmSetNo', 'clueImgSet', 'titleAlpha',
]);
const ITEM_INFO_KEYS = Object.freeze([
  'title', 'desc', 'imgSet', 'imgNo', 'page', 'kind', 'pageFrameShown',
  'alpha', 'alphaPct', 'fadeStep', 'fadeCounter',
  'showSkip', 'skipPressed', 'skipAppear', 'titleFontSlot', 'bodyFontSlot', 'phase',
]);
const MAPNAME_KEYS = Object.freeze([
  'name', 'subName', 'phase', 'alpha', 'alphaPct', 'fadeStep', 'showSkip', 'skipPressed', 'skipAppear',
]);
const BIGGOAL_KEYS = Object.freeze([
  'text', 'achieved', 'showSkip', 'phase', 'color', 'outlineColor', 'alpha', 'fadeStep',
]);

/** @param {any} existing @param {any} next @returns {void} */
function applyWorldMapDiff(existing, next) {
  const patch = buildChangedPatch(existing, next, WORLDMAP_SCALAR_KEYS) ?? {};
  const entriesChanged = next.entriesKey !== existing.entriesKey || next.pins !== existing.pins;
  if (entriesChanged) {
    patch.entries = next.entries;
    if (next.pins !== existing.pins) patch.pins = next.pins;
  }
  const selChanged = next.selected !== existing.selected;
  if (Object.keys(patch).length > 0) {
    if (selChanged) patch.selected = next.selected;
    existing.adapter.setState(patch);
  } else if (selChanged) {
    if (typeof existing.adapter.setSelectedPin === 'function') existing.adapter.setSelectedPin(next.selected);
    else existing.adapter.setState({ selected: next.selected });
  }
  copyDefinedFields(existing, next, WORLDMAP_SCALAR_KEYS);
  existing.entries = next.entries;
  existing.entriesKey = next.entriesKey;
  existing.pins = next.pins;
  existing.selected = next.selected;
}

/** @param {any} existing @param {any} next @returns {void} */
function applyInquiryDiff(existing, next) {
  const patch = buildChangedPatch(existing, next, INQUIRY_SCALAR_KEYS) ?? {};
  if (next.answers !== undefined && next.answersKey !== existing.answersKey) patch.answers = next.answers;
  if (next.gauges !== undefined && next.gaugesKey !== existing.gaugesKey) patch.gauges = next.gauges;
  if (Object.keys(patch).length > 0) existing.adapter.setState(patch);
  copyDefinedFields(existing, next, INQUIRY_SCALAR_KEYS);
  if (next.answers !== undefined) {
    existing.answers = next.answers;
    existing.answersKey = next.answersKey;
  }
  if (next.gauges !== undefined) {
    existing.gauges = next.gauges;
    existing.gaugesKey = next.gaugesKey;
  }
  applyPressedPanelDiff(existing, next);
}

/** @param {any} existing @param {any} next @returns {void} */
function applyInsightDiff(existing, next) {
  const patch = buildChangedPatch(existing, next, INSIGHT_SCALAR_KEYS) ?? {};
  if (next.clues !== undefined && next.cluesKey !== existing.cluesKey) patch.clues = next.clues;
  if (Object.keys(patch).length > 0) existing.adapter.setState(patch);
  copyDefinedFields(existing, next, INSIGHT_SCALAR_KEYS);
  if (next.clues !== undefined) {
    existing.clues = next.clues;
    existing.cluesKey = next.cluesKey;
  }
  applyPressedPanelDiff(existing, next);
}

/** @param {any} existing @param {any} next @returns {void} */
function applySubsDiff(existing, next) {
  const patch = buildChangedPatch(existing, next, SUBS_SCALAR_KEYS) ?? {};
  if (next.questions !== undefined && next.questionsKey !== existing.questionsKey) patch.questions = next.questions;
  if (Object.keys(patch).length > 0) existing.adapter.setState(patch);
  copyDefinedFields(existing, next, SUBS_SCALAR_KEYS);
  if (next.questions !== undefined) {
    existing.questions = next.questions;
    existing.questionsKey = next.questionsKey;
  }
  applyPressedPanelDiff(existing, next);
}

/** @param {any} existing @param {any} next @returns {void} */
function applyItemInfoDiff(existing, next) {
  const patch = buildChangedPatch(existing, next, ITEM_INFO_KEYS);
  if (!patch) return;
  existing.adapter.setState(patch);
  copyDefinedFields(existing, next, ITEM_INFO_KEYS);
}

/** @param {any} existing @param {any} next @returns {void} */
function applyMapNameDiff(existing, next) {
  const patch = buildChangedPatch(existing, next, MAPNAME_KEYS);
  if (!patch) return;
  existing.adapter.setState(patch);
  copyDefinedFields(existing, next, MAPNAME_KEYS);
}

/** @param {any} existing @param {any} next @returns {void} */
function applyGoalBannerDiff(existing, next) {
  const patch = buildChangedPatch(existing, next, BIGGOAL_KEYS);
  if (!patch) return;
  existing.adapter.setState(patch);
  copyDefinedFields(existing, next, BIGGOAL_KEYS);
}

/** @param {any} assets @param {any} next @returns {void} */
function warmItemInfoAssets(assets, next) {
  if (typeof assets?.requestImage !== 'function') return;
  if (!Number.isInteger(next.imgSet) || next.imgSet < 0) return;
  const imgNo = Number.isInteger(next.imgNo) && next.imgNo >= 0 ? next.imgNo : 0;
  assets.requestImage(next.imgSet, imgNo);
}

/** @param {any} ingameFactories @param {any} factories @param {string} key @returns {any} */
function resolveIngameFactory(ingameFactories, factories, key) {
  return ingameFactories?.[key] ?? factories?.[key] ?? null;
}

/** @param {any} source @param {readonly string[]} keys @param {any} surface @returns {Record<string, any>} */
function pickDefinedOpts(source, keys, surface) {
  /** @type {Record<string, any>} */
  const out = { surface };
  copyDefinedFields(out, source, keys);
  return out;
}

/** @param {any} ingameFactories @param {any} factories @returns {Record<string, any>} */
function buildInvestigationSpecs(ingameFactories, factories) {
  return {
    inquiry: {
      key: 'inquiry',
      formId: INQUIRY_FORM_ID,
      requiredSets: INQUIRY_REQUIRED_SETS,
      factory: resolveIngameFactory(ingameFactories, factories, 'inquiry'),
      initOpts: (next, surface) => pickDefinedOpts(next, [...INQUIRY_SCALAR_KEYS, 'answers', 'gauges', 'pressedPanel'], surface),
      applyDiff: applyInquiryDiff,
    },
    insight: {
      key: 'insight',
      formId: INSIGHT_FORM_ID,
      requiredSets: INSIGHT_REQUIRED_SETS,
      factory: resolveIngameFactory(ingameFactories, factories, 'insight'),
      initOpts: (next, surface) => pickDefinedOpts(next, [...INSIGHT_SCALAR_KEYS, 'clues', 'pressedPanel'], surface),
      applyDiff: applyInsightDiff,
    },
    subs: {
      key: 'subs',
      formId: SUBS_FORM_ID,
      requiredSets: SUBS_REQUIRED_SETS,
      factory: resolveIngameFactory(ingameFactories, factories, 'subs'),
      initOpts: (next, surface) => pickDefinedOpts(next, [...SUBS_SCALAR_KEYS, 'questions', 'pressedPanel'], surface),
      applyDiff: applySubsDiff,
    },
  };
}

/** @param {any} ingameFactories @param {any} factories @returns {Record<string, any>} */
function buildWave45Specs(ingameFactories, factories) {
  return {
    systemMenu: {
      key: 'systemMenu',
      formId: SYSTEMMENU_FORM_ID,
      requiredSets: SYSTEMMENU_REQUIRED_SETS,
      factory: resolveIngameFactory(ingameFactories, factories, 'systemMenu'),
      initOpts: (next, surface) => ({ surface, pressedReg: next.pressedReg }),
      applyDiff: applyPressedRegDiff,
    },
    worldMap: {
      key: 'worldMap',
      formId: WORLDMAP_FORM_ID,
      requiredSets: WORLDMAP_REQUIRED_SETS,
      factory: resolveIngameFactory(ingameFactories, factories, 'worldMap'),
      initOpts: (next, surface) => pickDefinedOpts(next, [...WORLDMAP_SCALAR_KEYS, 'entries', 'pins', 'selected'], surface),
      applyDiff: applyWorldMapDiff,
    },
    ...buildInvestigationSpecs(ingameFactories, factories),
    itemInfo: {
      key: 'itemInfoPopup',
      formId: 28,
      requiredSets: ITEM_INFO_REQUIRED_SETS,
      factory: resolveIngameFactory(ingameFactories, factories, 'itemInfoPopup'),
      needsRemount: (existing, next) => existing.formId !== next.formId,
      initOpts: (next, surface) => pickDefinedOpts(next, ['formId', ...ITEM_INFO_KEYS], surface),
      applyDiff: applyItemInfoDiff,
      warmExtra: warmItemInfoAssets,
    },
    mapName: {
      key: 'mapName',
      formId: MAPNAME_FORM_ID,
      requiredSets: MAPNAME_REQUIRED_SETS,
      factory: resolveIngameFactory(ingameFactories, factories, 'banner'),
      initOpts: (next, surface) => ({ ...pickDefinedOpts(next, MAPNAME_KEYS, surface), formId: MAPNAME_FORM_ID }),
      applyDiff: applyMapNameDiff,
    },
    goalBanner: {
      key: 'goalBanner',
      formId: BIGGOAL_FORM_ID,
      requiredSets: BIGGOAL_REQUIRED_SETS,
      factory: resolveIngameFactory(ingameFactories, factories, 'banner'),
      initOpts: (next, surface) => ({ ...pickDefinedOpts(next, BIGGOAL_KEYS, surface), formId: BIGGOAL_FORM_ID }),
      applyDiff: applyGoalBannerDiff,
    },
  };
}

/** @param {any} bridgeCtx @param {any} spec @param {any} parsed @param {any} next @returns {boolean} */
function mountOrUpdateManaged(bridgeCtx, spec, parsed, next) {
  const existing = bridgeCtx.entries.get(spec.key);
  const mustRemount = !existing || (spec.needsRemount ? spec.needsRemount(existing, next) : false);
  if (mustRemount) {
    if (!parsed || typeof spec.factory !== 'function') {
      bridgeCtx.unmountScreen(spec.key);
      return false;
    }
    bridgeCtx.unmountScreen(spec.key);
    const adapter = spec.factory(parsed, spec.initOpts(next, bridgeCtx.surface));
    bridgeCtx.entries.set(spec.key, { formId: next.formId ?? spec.formId, ...next, adapter });
    bridgeCtx.cflUi?.showForm?.(adapter.form);
    warmSpriteSets(bridgeCtx.artMount, spec.requiredSets);
    return true;
  }
  spec.applyDiff(existing, next);
  bridgeCtx.ensureMounted(existing.adapter.form);
  return true;
}

/** @param {any} bridgeCtx @param {any} spec @param {any} parsed @param {any} next @param {any} ctx2d @param {any} assets @returns {number} */
function paintManagedFrame(bridgeCtx, spec, parsed, next, ctx2d, assets) {
  if (!mountOrUpdateManaged(bridgeCtx, spec, parsed, next)) return -1;
  const entry = bridgeCtx.entries.get(spec.key);
  if (!entry) return -1;
  warmSpriteSets(assets, spec.requiredSets);
  if (spec.warmExtra) spec.warmExtra(assets, next);
  return Math.max(1, drawFormWithTrace(ctx2d, entry.adapter.form, assets, bridgeCtx.emitOp));
}

/** @param {any} bridgeCtx @param {any} router @param {any} parsedFormFor @param {any} spec @param {any} finder @param {any} extract @returns {boolean} */
function syncManagedRouterEntry(bridgeCtx, router, parsedFormFor, spec, finder, extract) {
  const entry = finder(router);
  if (!entry) {
    bridgeCtx.unmountScreen(spec.key);
    return false;
  }
  const formId = Number.isInteger(entry.formId) ? entry.formId : spec.formId;
  const parsed = resolveFormBlob(formId, parsedFormFor, router, bridgeCtx.parseForm);
  return mountOrUpdateManaged(bridgeCtx, spec, parsed, extract(entry, router));
}

/** @param {any} target @param {readonly number[]} setNos @returns {void} */
function warmSpriteSets(target, setNos) {
  if (!target) return;
  for (const setNo of setNos) {
    if (typeof target.requestSet === 'function') target.requestSet(setNo);
    else if (typeof target.spriteSet === 'function') target.spriteSet(setNo);
  }
}

/** @param {any} target @param {readonly (readonly number[])[]} pairs @returns {void} */
function warmBitmapImages(target, pairs) {
  if (!target || typeof target.requestImage !== 'function') return;
  for (const [setNo, imgNo] of pairs) target.requestImage(setNo, imgNo);
}

/** @param {any} target @param {any} snapshot @returns {void} */
function warmRouteAssets(target, snapshot) {
  if (!target) return;
  warmSpriteSets(target, rop5RouteRequiredSets(snapshot));
  warmBitmapImages(target, ROP5_ROUTE_BITMAP_IMAGES);
}

const INTRO_DIFF_KEYS = Object.freeze([
  'chapter', 'chapterKind', 'summaryText', 'completionPct', 'voiceStatus',
  'hasContinue', 'hasReplay', 'bgSetNo', 'faceSetNo', 'titleSetNo',
  'partSetNo', 'chNumSetNo', 'rbbPressed', 'cancelPressed',
  'bgFadeAlpha', 'fadeOutAlpha', 'autoFade', 'animatePanels',
]);

/** @param {any} explicit @param {any} fromMeta @returns {number | undefined} */
function introSetIdField(explicit, fromMeta) {
  if (Number.isInteger(explicit)) return explicit;
  if (Number.isInteger(fromMeta)) return fromMeta;
  return undefined;
}

/** @param {any} explicit @param {any} menu @param {string} menuKey @returns {boolean | undefined} */
function introBoolFromMenu(explicit, menu, menuKey) {
  if (explicit !== undefined) return Boolean(explicit);
  if (menu && menuKey in menu) return Boolean(menu[menuKey]);
  return undefined;
}

/** @param {any} src @param {any} meta @returns {Record<string, number | undefined>} */
function extractIntroSets(src, meta) {
  return {
    bgSetNo: introSetIdField(src.bgSetNo, meta?.bg),
    faceSetNo: introSetIdField(src.faceSetNo, meta?.face),
    titleSetNo: introSetIdField(src.titleSetNo, meta?.title),
    partSetNo: introSetIdField(src.partSetNo, meta?.partNum),
    chNumSetNo: introSetIdField(src.chNumSetNo, meta?.chNum),
  };
}

/** @param {any} src @returns {Record<string, any>} */
function extractIntroLifecycle(src) {
  const explicitPhase = typeof src.phase === 'string' && src.phase ? src.phase : undefined;
  const closing = Boolean(src.closing);
  const animatePanels = src.animatePanels !== undefined
    ? Boolean(src.animatePanels)
    : explicitPhase !== 'startup';
  return {
    bgFadeAlpha: firstFiniteVal([src.bgFadeAlpha]),
    fadeOutAlpha: firstFiniteVal([src.fadeOutAlpha]),
    autoFade: firstBoolVal([src.autoFade]),
    animatePanels,
    closing,
    phase: explicitPhase ?? (closing ? 'disappear' : undefined),
    resetAppear: firstBoolVal([src.resetAppear]),
  };
}

/** @param {any} args @returns {any} */
function extractIntroSnapshot(args) {
  const src = args && typeof args === 'object' ? args : {};
  const meta = src.introMeta && typeof src.introMeta === 'object' ? src.introMeta : null;
  const menu = src.menu && typeof src.menu === 'object' ? src.menu : null;
  const chapterRaw = firstFiniteVal([src.chapter, meta?.index]);
  const kindRaw = firstFiniteVal([src.chapterKind, menu?.b22c, meta?.kind]);
  const pctRaw = firstFiniteVal([src.completionPct, src.completionRate]);
  return {
    chapter: chapterRaw !== undefined ? Math.max(0, Math.trunc(chapterRaw)) : 0,
    chapterKind: kindRaw === 1 || kindRaw === 2 || kindRaw === 3 ? kindRaw : 1,
    summaryText: textOrUndef(firstPresentVal([src.summaryText, meta?.summary])),
    completionPct: pctRaw !== undefined ? Math.min(100, Math.max(0, Math.trunc(pctRaw))) : 0,
    voiceStatus: textOrUndef(src.voiceStatus),
    hasContinue: introBoolFromMenu(src.hasContinue, menu, 'b22d'),
    hasReplay: introBoolFromMenu(src.hasReplay, menu, 'b22e'),
    rbbPressed: firstFiniteVal([src.rbbPressed]) ?? 0,
    cancelPressed: Boolean(src.cancelPressed),
    ...extractIntroSets(src, meta),
    ...extractIntroLifecycle(src),
  };
}

/** @param {any} entry @param {any} next @returns {Record<string, any> | null} */
function buildIntroDiffPatch(entry, next) {
  const patch = buildChangedPatch(entry, next, INTRO_DIFF_KEYS) ?? {};
  const phaseChanged = next.phase !== undefined && next.phase !== entry.phase;
  if (phaseChanged || next.resetAppear === true) {
    if (next.phase !== undefined) patch.phase = next.phase;
    if (next.resetAppear !== undefined) patch.resetAppear = next.resetAppear;
  } else if (next.closing && !entry.closing) {
    patch.phase = 'disappear';
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

/** @param {any} bridgeCtx @param {any} factories @param {any} args @returns {boolean} */
function mountOrUpdateIntro(bridgeCtx, factories, args) {
  const { active, parsedForm, dead } = args ?? {};
  const resolved44 = parsedForm ?? bridgeCtx.parseForm?.(INTRO_FORM_ID) ?? null;
  if (!active || dead === true || !resolved44 || typeof factories?.intro !== 'function') {
    bridgeCtx.unmountScreen('intro');
    return false;
  }
  const next = extractIntroSnapshot(args);
  const existing = bridgeCtx.entries.get('intro');
  if (!existing) {
    const initOpts = pickDefinedOpts(next, [...INTRO_DIFF_KEYS, 'phase'], bridgeCtx.surface);
    const adapter = factories.intro(resolved44, initOpts);
    bridgeCtx.entries.set('intro', { formId: INTRO_FORM_ID, ...next, adapter });
    bridgeCtx.cflUi?.showForm?.(adapter.form);
    warmSpriteSets(bridgeCtx.artMount, rop5IntroRequiredSets(next));
    return true;
  }
  const patch = buildIntroDiffPatch(existing, next);
  if (patch) {
    existing.adapter.sync(patch);
    const setsChanged = 'bgSetNo' in patch || 'faceSetNo' in patch
      || 'titleSetNo' in patch || 'partSetNo' in patch || 'chNumSetNo' in patch;
    if (setsChanged) warmSpriteSets(bridgeCtx.artMount, rop5IntroRequiredSets(next));
  }
  copyDefinedFields(existing, next, [...INTRO_DIFF_KEYS, 'phase']);
  existing.closing = next.closing;
  bridgeCtx.ensureMounted(existing.adapter.form);
  return true;
}

/** @param {any} row @param {any} btn @returns {any} */
function mergeRouteRowAndButton(row, btn) {
  if (!btn) return row;
  const merged = { ...row };
  for (const [key, value] of Object.entries(btn)) {
    if (value !== undefined) merged[key] = value;
  }
  return merged;
}

/** @param {any} frame @param {any} router @returns {any[] | undefined} */
function extractRouteNodes(frame, router) {
  if (Array.isArray(frame?.nodes)) return frame.nodes;
  const btnNodes = Array.isArray(frame?.buttons)
    ? frame.buttons.filter((btn) => btn?.kind === 'route-node')
    : [];
  if (Array.isArray(frame?.nodeRows) && frame.nodeRows.length > 0) {
    if (btnNodes.length === 0) return frame.nodeRows;
    const byPanel = new Map(btnNodes.map((btn) => [btn.panel, btn]));
    return frame.nodeRows.map((row) => mergeRouteRowAndButton(row, byPanel.get(row?.panel)));
  }
  if (btnNodes.length > 0) return btnNodes;
  const routerRows = router?.rowsOf?.('route');
  if (Array.isArray(routerRows)) {
    const nodes = routerRows.filter((row) => row?.kind === 'route-node');
    if (nodes.length > 0) return nodes;
  }
  return undefined;
}

const ROUTE_NODE_KEY_FIELDS = Object.freeze([
  'panel', 'nodeKind', 'kind', 'nodeIndex', 'chapter', 'state', 'completion',
  'scrollX', 'bgSpriteSet', 'numSpriteSet', 'titleSpriteSet', 'faceSet', 'faceIdx',
]);
const ROUTE_NODE_BOOL_FIELDS = Object.freeze([
  'playable', 'visible', 'isFocus', 'existDg', 'pressed', 'selected', 'hovered',
]);
const ROUTE_SCALAR_KEY_FIELDS = Object.freeze([
  'scrollX', 'scrollMax', 'scrollAlpha', 'dragging', 'focusIdx', 'hoveredPanel',
  'pressedPanel', 'keyCount', 'showCpiIcon', 'showReflashBtn', 'bgSetNo',
  'numSetNo', 'titleSetNo', 'bgFadeAlpha', 'fadeOutAlpha', 'completion',
]);

/** @param {any} sources @param {readonly string[]} keys @returns {number | undefined} */
function firstFiniteAcross(sources, keys) {
  for (const src of sources) {
    if (!src || typeof src !== 'object') continue;
    for (const key of keys) {
      if (Number.isFinite(src[key])) return Number(src[key]);
    }
  }
  return undefined;
}

/** @param {any} node @returns {string} */
function routeNodeKey(node) {
  if (!node || typeof node !== 'object') return '';
  const r = firstPresentVal([node.paintRect, node.rect, node.abs]);
  const rectStr = r ? `${r.x ?? ''},${r.y ?? ''},${r.w ?? ''},${r.h ?? ''}` : '';
  const parts = ROUTE_NODE_KEY_FIELDS.map((key) => node[key] ?? '');
  for (const key of ROUTE_NODE_BOOL_FIELDS) parts.push(node[key] === undefined ? '' : (node[key] ? 1 : 0));
  parts.push(rectStr);
  return parts.join('\x01');
}

/** @param {any} frame @param {any} rs @returns {Record<string, number> | undefined} */
function extractRouteCurrencies(frame, rs) {
  const nested = firstPresentVal([frame?.currencies, rs?.currencies]);
  const sources = [frame, nested, rs];
  const pairs = [
    ['film', ['film', 'curFilm']],
    ['maxFilm', ['maxFilm', 'filmMax']],
    ['token', ['token', 'curToken', 'coin', 'curCoin']],
    ['cash', ['cash', 'curCash']],
    ['rechargeSec', ['rechargeSec', 'rechargeSeconds', 'rechargeTime', 'recharge']],
  ];
  /** @type {Record<string, number>} */
  const out = {};
  let any = false;
  for (const [target, keys] of pairs) {
    const val = firstFiniteAcross(sources, /** @type {string[]} */ (keys));
    if (val !== undefined) {
      out[/** @type {string} */ (target)] = nonNegInt(val);
      any = true;
    }
  }
  return any ? out : undefined;
}

/** @param {any} frame @param {any} rs @param {any} router @returns {Record<string, number> | undefined} */
function extractRouteBadges(frame, rs, router) {
  const extra = firstFiniteAcross(
    [frame, frame?.badges, frame?.unreadCounts, rs, rs?.badges, rs?.unreadCounts],
    ['extraCount', 'extraUnreadCount', 'extra'],
  );
  const collection = firstFiniteAcross(
    [frame, frame?.badges, frame?.unreadCounts, rs, rs?.badges, rs?.unreadCounts],
    ['collectionCount', 'collectionUnreadCount', 'collection', 'unreadCount'],
  ) ?? firstFiniteVal([router?.unreadCountOf?.('route')]);
  if (extra === undefined && collection === undefined) return undefined;
  /** @type {Record<string, number>} */
  const out = {};
  if (extra !== undefined) out.extra = nonNegInt(extra);
  if (collection !== undefined) out.collection = nonNegInt(collection);
  return out;
}

/** @param {Record<string, any> | null | undefined} obj @param {readonly string[]} keys @returns {string} */
function joinObjFields(obj, keys) {
  if (!obj || typeof obj !== 'object') return '';
  return keys.map((key) => obj[key] ?? '').join('/');
}

/** @param {any} snap @returns {string} */
function buildRouteSnapshotKey(snap) {
  const parts = ROUTE_SCALAR_KEY_FIELDS.map((key) => snap[key] ?? '');
  parts.push(
    joinObjFields(snap.routeViewport, ['x', 'y', 'w', 'h']),
    joinObjFields(snap.tapBurst, ['nodeIndex', 'cutIdx']),
    joinObjFields(snap.currencies, ['film', 'maxFilm', 'token', 'cash', 'rechargeSec']),
    joinObjFields(snap.badges, ['extra', 'collection']),
    Array.isArray(snap.nodes) ? snap.nodes.map(routeNodeKey).join('\x02') : '',
  );
  return parts.join('\x03');
}

const ROUTE_PATCH_KEYS = Object.freeze([
  'nodes', 'completion', 'scrollX', 'scrollMax', 'scrollAlpha', 'dragging',
  'routeViewport', 'focusIdx', 'hoveredPanel', 'pressedPanel', 'tapBurst',
  'currencies', 'keyCount', 'badges', 'showCpiIcon', 'showReflashBtn',
  'bgSetNo', 'numSetNo', 'titleSetNo', 'bgFadeAlpha', 'fadeOutAlpha',
]);

/** @param {any} frame @param {any} rs @returns {Record<string, any>} */
function extractRouteScrollFields(frame, rs) {
  const sources = [frame, rs];
  return {
    completion: firstFiniteAcross(sources, ['completion']),
    scrollX: firstFiniteAcross(sources, ['scrollX', 'routeScrollX']),
    scrollMax: firstFiniteAcross(sources, ['scrollMax', 'maxScroll']),
    scrollAlpha: firstFiniteAcross(sources, ['scrollAlpha']),
    dragging: firstBoolVal([frame?.dragging, rs?.dragging]),
    routeViewport: firstPresentVal([frame?.routeViewport, frame?.viewport, rs?.viewport]),
    focusIdx: firstFiniteAcross(sources, ['focusIdx', 'selectedIdx', 'focusNodeIndex']),
  };
}

/** @param {any} frame @param {any} rs @param {any} router @returns {Record<string, any>} */
function extractRouteChromeFields(frame, rs, router) {
  const sources = [frame, rs];
  return {
    hoveredPanel: firstPresentVal([frame?.hoveredPanel, rs?.hoveredPanel]) ?? null,
    pressedPanel: firstPressedPanel(firstPresentVal([frame?.pressedPanel, router?.pressedPanel]) ?? null),
    tapBurst: firstPresentVal([frame?.tapBurst, rs?.tapBurst]) ?? null,
    keyCount: firstFiniteAcross(sources, ['keyCount']),
    showCpiIcon: firstBoolVal([frame?.showCpiIcon, rs?.showCpiIcon]),
    showReflashBtn: firstBoolVal([frame?.showReflashBtn, rs?.showReflashBtn]),
    bgSetNo: firstFiniteAcross(sources, ['bgSetNo', 'bgSpriteSet']),
    numSetNo: firstFiniteAcross(sources, ['numSetNo', 'numSpriteSet']),
    titleSetNo: firstFiniteAcross(sources, ['titleSetNo', 'titleSpriteSet']),
    bgFadeAlpha: firstFiniteAcross(sources, ['bgFadeAlpha']),
    fadeOutAlpha: firstFiniteAcross(sources, ['fadeOutAlpha']),
    playAppear: firstBoolVal([frame?.playAppear]) ?? true,
  };
}

/** @param {any} frame @param {any} router @returns {any} */
function extractRouteSnapshot(frame, router) {
  const rs = firstPresentVal([
    frame?.routeState, router?.routeStateOf?.('route'), router?.routeMetricsOf?.('route'),
  ]) ?? null;
  const snap = {
    nodes: extractRouteNodes(frame, router),
    currencies: extractRouteCurrencies(frame, rs),
    badges: extractRouteBadges(frame, rs, router),
    ...extractRouteScrollFields(frame, rs),
    ...extractRouteChromeFields(frame, rs, router),
  };
  return { ...snap, key: buildRouteSnapshotKey(snap) };
}

/** @param {any} bridgeCtx @param {any} factories @param {any} parsed43 @param {any} next @returns {boolean} */
function mountOrUpdateRoute(bridgeCtx, factories, parsed43, next) {
  const existing = bridgeCtx.entries.get('route');
  if (!existing) {
    if (!parsed43 || typeof factories?.routeMap !== 'function') {
      bridgeCtx.unmountScreen('route');
      return false;
    }
    const initOpts = {
      ...pickDefinedOpts(next, ROUTE_PATCH_KEYS, bridgeCtx.surface),
      playAppear: next.playAppear,
    };
    const adapter = factories.routeMap(parsed43, initOpts);
    bridgeCtx.entries.set('route', { formId: ROUTE_FORM_ID, key: next.key, adapter });
    bridgeCtx.cflUi?.showForm?.(adapter.form);
    warmRouteAssets(bridgeCtx.artMount, next);
    return true;
  }
  if (existing.key !== next.key) {
    const patch = pickDefinedOpts(next, ROUTE_PATCH_KEYS, bridgeCtx.surface);
    delete patch.surface;
    existing.adapter.syncState(patch);
    existing.key = next.key;
    warmRouteAssets(bridgeCtx.artMount, next);
  }
  bridgeCtx.ensureMounted(existing.adapter.form);
  return true;
}

/** @param {any} bridgeCtx @param {any} factories @param {any} router @param {((formId: number) => any) | null} [parsedFormFor] @returns {boolean} */
function syncRouteEntry(bridgeCtx, factories, router, parsedFormFor) {
  const entry = findStackFrame(router, (item) => item?.screen === 'route' && item.formId === ROUTE_FORM_ID);
  if (!entry) {
    bridgeCtx.unmountScreen('route');
    return false;
  }
  const parsed43 = resolveFormBlob(ROUTE_FORM_ID, parsedFormFor, router, bridgeCtx.parseForm);
  return mountOrUpdateRoute(bridgeCtx, factories, parsed43, extractRouteSnapshot(entry, router));
}

/** @param {any} bridgeCtx @param {any} factories @param {any} ctx2d @param {any} frame @param {any} assets @returns {number} */
function paintRouteFrame(bridgeCtx, factories, ctx2d, frame, assets) {
  const next = extractRouteSnapshot(frame, null);
  const parsed43 = frame?.form ?? bridgeCtx.parseForm?.(ROUTE_FORM_ID) ?? null;
  if (!mountOrUpdateRoute(bridgeCtx, factories, parsed43, next)) return -1;
  const entry = bridgeCtx.entries.get('route');
  if (!entry) return -1;
  warmRouteAssets(assets, next);
  return Math.max(1, drawFormWithTrace(ctx2d, entry.adapter.form, assets, bridgeCtx.emitOp));
}

/** @param {any} ctx2d @param {number} width @param {number} height @returns {void} */
function clearBlack(ctx2d, width, height) {
  if (typeof ctx2d?.fillRect !== 'function') return;
  const canSave = typeof ctx2d.save === 'function' && typeof ctx2d.restore === 'function';
  if (canSave) ctx2d.save();
  try {
    ctx2d.globalAlpha = 1;
    ctx2d.fillStyle = '#000000';
    ctx2d.fillRect(0, 0, width, height);
  } finally {
    if (canSave) ctx2d.restore();
  }
}

/** @param {any} router @param {(entry: any) => boolean} predicate @returns {any} */
function findStackFrame(router, predicate) {
  const stack = router?.stackOf?.() ?? [];
  for (let i = stack.length - 1; i >= 0; i -= 1) {
    const entry = stack[i];
    if (predicate(entry)) return entry;
  }
  return null;
}

/** @param {any} router @returns {any} */
function findTopPopupStackFrame(router) {
  const stack = router?.stackOf?.() ?? [];
  for (let i = stack.length - 1; i >= 0; i -= 1) {
    const entry = stack[i];
    if (!entry) continue;
    if (entry.screen === 'popupInfo' || entry.screen === 'popupItem' || entry.screen === 'popupChar') return null;
    if (entry.screen === 'gameover' || entry.screen === 'timeup') return null;
    if (POPUP_MODAL_SCREENS.has(entry.screen)) {
      const info = router?.frameInfoOf?.(entry.screen) ?? null;
      if (info?.offlineForm || entry.offline || entry.info) return null;
      return POPUP_FORM_IDS.has(entry.formId) ? { ...entry, modal: true } : null;
    }
  }
  return null;
}

/** @param {number} formId @param {any} parsedFormFor @param {any} router @param {any} parseForm @returns {any} */
function resolveFormBlob(formId, parsedFormFor, router, parseForm) {
  return (typeof parsedFormFor === 'function' ? parsedFormFor(formId) : null)
    ?? router?.formOf?.(formId)
    ?? parseForm?.(formId)
    ?? null;
}

/** @param {any} ctx2d @param {any} form @param {any} assets @param {((op: any) => void) | null} emitOp @returns {number} */
function drawFormWithTrace(ctx2d, form, assets, emitOp) {
  let emitted = 0;
  const traceSink = (op) => {
    emitted += 1;
    if (emitOp) emitOp(op);
  };
  drawCflUiForm(ctx2d, form, assets, { traceSink });
  return emitted;
}

/**
 * Load and parse preloaded Forms 1, 2, 3, 6, 7, 9, 18, 19, 25, 26, 27, 36–42,
 * 44, 53, 54, and 72 from `blobs/gameui.png/1_*.bin`. Stub hosts without those
 * blobs degrade cleanly.
 * @param {(rel: string) => Promise<Uint8Array>} fetchBytes
 * @returns {Promise<Record<number, any>>}
 */
export async function loadRoP5TitleForms(fetchBytes) {
  /** @type {Record<number, any>} */
  const titleForms = {};
  if (typeof fetchBytes !== 'function') return titleForms;
  for (const formId of BRIDGE_PRELOAD_FORM_IDS) {
    const idx = formId - 1;
    try {
      const raw = await fetchBytes(`blobs/gameui.png/1_${idx}.bin`);
      const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
      const parsed = parseRoP5Form(bytes, { formIndex: idx });
      if (parsed?.formId === formId) titleForms[formId] = parsed;
    } catch {
      /* expected: stub hosts without preloaded form blobs keep legacy paint */
    }
  }
  return titleForms;
}

/** @param {any} bridgeCtx @returns {void} */
function unmountCollection(bridgeCtx) {
  for (const key of COLLECTION_ALL_KEYS) bridgeCtx.unmountScreen(key);
}

/** @param {any} bridgeCtx @param {number | null} keepSubFormId @returns {void} */
function unmountOtherCollectionSubforms(bridgeCtx, keepSubFormId) {
  bridgeCtx.unmountScreen('collection15');
  for (const key of COLLECTION_SUBFORM_KEYS) {
    if (COLLECTION_FORM_KEY[keepSubFormId] !== key) bridgeCtx.unmountScreen(key);
  }
}

/** @param {any} entry @param {any} next @returns {void} */
function applyTitleDiff(entry, next) {
  if (next.versionText !== undefined && next.versionText !== entry.versionText) {
    entry.adapter.setVersionText(next.versionText);
    entry.versionText = next.versionText;
  }
  if (next.titleState !== undefined) {
    const stateKey = normalizeTitleStateKey(next.titleState);
    if (stateKey !== entry.titleState) {
      entry.adapter.setTitleState(stateKey);
      entry.titleState = stateKey;
    }
  }
  if (next.pressedReg !== undefined) {
    const pressed = next.pressedReg ?? null;
    if (pressed !== entry.pressedReg) {
      entry.adapter.setPressedReg(pressed);
      entry.pressedReg = pressed;
    }
  }
}

/** @param {any} entry @param {any} next @returns {void} */
function applyOptionsDiff(entry, next) {
  if (next.tab !== entry.tab) {
    entry.adapter.setTab(next.tab);
    entry.tab = next.tab;
  }
  if (!optionsEqual(next.options, entry.options)) {
    entry.adapter.setOptions(next.options);
    entry.options = next.options;
  }
  if (next.pressedReg !== entry.pressedReg) {
    entry.adapter.setPressedReg(next.pressedReg);
    entry.pressedReg = next.pressedReg;
  }
}

/** @param {any} entry @param {any} next @returns {void} */
function applyInvenDiff(entry, next) {
  /** @type {Record<string, any>} */
  const patch = {};
  if (next.tables !== entry.tables) patch.tables = next.tables;
  if (!invenItemsEqual(next.items, entry.items)) patch.items = next.items;
  if (next.curSelSlot !== entry.curSelSlot) patch.curSelSlot = next.curSelSlot;
  if (next.passKey !== entry.passKey) patch.passChars = next.passChars;
  if (next.passOpen !== entry.passOpen) patch.passOpen = next.passOpen;
  if (next.slideFrames !== entry.slideFrames) patch.slideFrames = next.slideFrames;
  if (next.slideDir !== entry.slideDir) patch.slideDir = next.slideDir;
  if (Object.keys(patch).length > 0) entry.adapter.setState(patch);
  if (next.pressedPanel !== entry.pressedPanel) {
    if (typeof entry.adapter.setPressedPanel === 'function') {
      entry.adapter.setPressedPanel(next.pressedPanel);
    } else {
      entry.adapter.setState({ pressedPanel: next.pressedPanel });
    }
  }
  Object.assign(entry, next);
}

/** @param {any} entry @param {any} next @returns {void} */
function applyBackLogDiff(entry, next) {
  const entriesChanged = !backLogEntriesEqual(next.entries, entry.entries);
  const metaChanged = next.tables !== entry.tables
    || next.voiceBought !== entry.voiceBought
    || next.pressedPanel !== entry.pressedPanel
    || next.pressedVoiceIndex !== entry.pressedVoiceIndex;
  if (entriesChanged && !metaChanged) {
    entry.adapter.setEntries(next.entries);
    if (next.scrollOffset !== undefined) entry.adapter.setScrollOffset(next.scrollOffset);
  } else if (metaChanged) {
    const patch = buildBackLogMetaPatch(entry, next, entriesChanged);
    if (patch) entry.adapter.setState(patch);
  } else if (next.scrollOffset !== undefined && next.scrollOffset !== entry.scrollOffset) {
    entry.adapter.setScrollOffset(next.scrollOffset);
  }
  entry.entries = next.entries;
  entry.tables = next.tables;
  entry.voiceBought = next.voiceBought;
  entry.pressedPanel = next.pressedPanel;
  entry.pressedVoiceIndex = next.pressedVoiceIndex;
  if (next.scrollOffset !== undefined) entry.scrollOffset = next.scrollOffset;
}

/** @param {any} frame @param {any} router @returns {any} */
function readOptionsSnapshot(frame, router) {
  const info = router?.frameInfoOf?.('options') ?? null;
  const optionState = frame?.optionState ?? router?.optionStateOf?.() ?? null;
  const tab = resolveOptionsTab(frame, info, optionState);
  const fromMainMenu = resolveFromMainMenu(frame, info);
  const options = extractOptionsSnapshot(frame, optionState);
  const pressedPanel = frame?.pressedPanel ?? router?.pressedPanel ?? null;
  const pressedReg = resolveOptionsPressedReg(pressedPanel, tab);
  return { fromMainMenu, tab, options, pressedReg };
}

/** @param {any} frame @param {any} router @returns {any} */
function readGameMenuSnapshot(frame, router) {
  const meta = extractGameMenuMeta(frame, router);
  const pressedPanel = frame?.pressedPanel ?? router?.pressedPanel ?? null;
  const pressedReg = mappedPressedReg(pressedPanel, GAMEMENU_PRESS_REG_BY_PANEL);
  return { meta, pressedReg };
}

/** @param {any} bridgeCtx @param {any} factories @param {any} parsed14 @param {any} next @returns {boolean} */
function mountOrUpdateOptions(bridgeCtx, factories, parsed14, next) {
  const existing = bridgeCtx.entries.get('options');
  if (!existing || existing.fromMainMenu !== next.fromMainMenu) {
    if (!parsed14 || typeof factories?.options !== 'function') {
      bridgeCtx.unmountScreen('options');
      return false;
    }
    bridgeCtx.unmountScreen('options');
    const adapter = factories.options(parsed14, {
      surface: bridgeCtx.surface,
      fromMainMenu: next.fromMainMenu,
      initialOptions: next.options,
      pressedReg: next.pressedReg,
    });
    if (next.tab !== 'gameplay') adapter.setTab(next.tab);
    bridgeCtx.entries.set('options', {
      formId: OPTIONS_FORM_ID,
      fromMainMenu: next.fromMainMenu,
      tab: next.tab,
      options: next.options,
      pressedReg: next.pressedReg,
      adapter,
    });
    bridgeCtx.cflUi?.showForm?.(adapter.form);
    warmSpriteSets(bridgeCtx.artMount, OPTIONS_REQUIRED_SETS);
    return true;
  }
  applyOptionsDiff(existing, next);
  bridgeCtx.ensureMounted(existing.adapter.form);
  return true;
}

/** @param {any} bridgeCtx @param {any} factories @param {any} parsed4 @param {any} next @returns {boolean} */
function mountOrUpdateGameMenu(bridgeCtx, factories, parsed4, next) {
  const existing = bridgeCtx.entries.get('gameMenu');
  if (!existing) {
    if (!parsed4 || typeof factories?.gameMenu !== 'function') return false;
    const adapter = factories.gameMenu(parsed4, {
      surface: bridgeCtx.surface,
      playAppear: true,
      mainGoal: next.meta.mainGoal,
      subGoals: next.meta.subGoals,
      location: next.meta.location,
      unreadCount: next.meta.unreadCount,
      pressedReg: next.pressedReg,
    });
    bridgeCtx.entries.set('gameMenu', {
      formId: GAMEMENU_FORM_ID,
      meta: next.meta,
      pressedReg: next.pressedReg,
      adapter,
    });
    bridgeCtx.cflUi?.showForm?.(adapter.form);
    warmSpriteSets(bridgeCtx.artMount, GAMEMENU_REQUIRED_SETS);
    return true;
  }
  if (!gameMenuMetaEqual(next.meta, existing.meta)) {
    existing.adapter.setMeta(next.meta);
    existing.meta = next.meta;
  }
  if (next.pressedReg !== existing.pressedReg) {
    existing.adapter.setPressedReg(next.pressedReg);
    existing.pressedReg = next.pressedReg;
  }
  bridgeCtx.ensureMounted(existing.adapter.form);
  return true;
}

/** @param {any} bridgeCtx @param {any} factories @param {any} parsed @param {any} next @returns {boolean} */
function mountOrUpdatePopup(bridgeCtx, factories, parsed, next) {
  const existing = bridgeCtx.entries.get('popup');
  if (popupRemountNeeded(existing, next)) {
    if (!parsed || typeof factories?.popup !== 'function') {
      bridgeCtx.unmountScreen('popup');
      return false;
    }
    bridgeCtx.unmountScreen('popup');
    const adapter = factories.popup(parsed, {
      surface: bridgeCtx.surface,
      formId: next.formId,
      mode: next.mode,
      popupType: next.popupType,
      bodyText: next.bodyText,
      yesLabel: next.yesLabel,
      noLabel: next.noLabel,
      intuitionCount: next.intuitionCount,
    });
    bridgeCtx.entries.set('popup', { ...next, adapter });
    bridgeCtx.cflUi?.showForm?.(adapter.form);
    warmSpriteSets(bridgeCtx.artMount, POPUP_REQUIRED_SETS);
    return true;
  }
  if (next.bodyText !== existing.bodyText) {
    existing.adapter.setBody(next.bodyText);
    existing.bodyText = next.bodyText;
  }
  if (next.mode !== existing.mode) {
    existing.adapter.setMode(next.mode);
    existing.mode = next.mode;
  }
  if (next.intuitionCount !== existing.intuitionCount) {
    existing.adapter.setIntuitionCount(next.intuitionCount);
    existing.intuitionCount = next.intuitionCount;
  }
  bridgeCtx.ensureMounted(existing.adapter.form);
  return true;
}

/** @param {any} surface @param {any} next @returns {Record<string, any>} */
function buildExtraInitOpts(surface, next) {
  const base = {
    surface,
    formId: next.formId,
    unlocked: next.unlocked,
    total: next.total,
    ...(next.categoryCounts ? { categoryCounts: next.categoryCounts } : {}),
    ...(next.unreadCounts ? { unreadCounts: next.unreadCounts } : {}),
  };
  if (next.formId === EXTRA_HUB_FORM_ID) return base;
  return {
    ...base,
    items: next.items,
    ...(next.folders ? { folders: next.folders } : {}),
    folderIndex: next.folderIndex,
    page: next.page,
    playingIndex: next.playingIndex,
    bgmPlaying: next.bgmPlaying,
    selectedIndex: next.selectedIndex,
  };
}

/** @param {any} existing @param {any} next @returns {Record<string, any>} */
function buildExtraUpdatePatch(existing, next) {
  if (next.formId === EXTRA_HUB_FORM_ID) {
    return {
      unlocked: next.unlocked,
      total: next.total,
      categoryCounts: next.categoryCounts,
      unreadCounts: next.unreadCounts,
    };
  }
  return {
    unlocked: next.unlocked,
    total: next.total,
    items: next.items,
    folders: next.folders,
    folderIndex: next.folderIndex,
    page: next.page,
    playingIndex: next.playingIndex,
    bgmPlaying: next.bgmPlaying,
    selectedIndex: next.selectedIndex,
  };
}

/** @param {any} bridgeCtx @param {any} factories @param {any} parsed @param {any} next @returns {boolean} */
function mountOrUpdateExtra(bridgeCtx, factories, parsed, next) {
  const existing = bridgeCtx.entries.get('extra');
  if (!existing || existing.formId !== next.formId) {
    if (!parsed || typeof factories?.extra !== 'function') {
      bridgeCtx.unmountScreen('extra');
      return false;
    }
    bridgeCtx.unmountScreen('extra');
    const adapter = factories.extra(parsed, buildExtraInitOpts(bridgeCtx.surface, next));
    if (typeof adapter.setPressedReg === 'function' && next.pressedReg !== null) {
      adapter.setPressedReg(next.pressedReg);
    }
    bridgeCtx.entries.set('extra', { ...next, adapter });
    bridgeCtx.cflUi?.showForm?.(adapter.form);
    warmSpriteSets(bridgeCtx.artMount, EXTRA_REQUIRED_SETS_BY_FORM[next.formId] ?? EXTRA_REQUIRED_SETS_BY_FORM[48]);
    return true;
  }
  if (!extraSnapshotEqual(existing, next)) {
    existing.adapter.setState(buildExtraUpdatePatch(existing, next));
    if (typeof existing.adapter.setPressedReg === 'function' && next.pressedReg !== existing.pressedReg) {
      existing.adapter.setPressedReg(next.pressedReg);
    }
    Object.assign(existing, next);
  }
  bridgeCtx.ensureMounted(existing.adapter.form);
  return true;
}

/** @param {any} bridgeCtx @param {any} factories @param {any} parsed15 @param {any} next @returns {boolean} */
function mountOrUpdateCollectionDetail(bridgeCtx, factories, parsed15, next) {
  for (const key of COLLECTION_ALL_KEYS) {
    if (key !== 'collection15') bridgeCtx.unmountScreen(key);
  }
  const detail = next.detail;
  const existing = bridgeCtx.entries.get('collection15');
  if (!existing) {
    if (!parsed15 || typeof factories?.collection !== 'function') {
      bridgeCtx.unmountScreen('collection15');
      return false;
    }
    const { key: _ignored, ...initFields } = detail;
    const adapter = factories.collection(parsed15, {
      surface: bridgeCtx.surface,
      formId: COLLECTION_DETAIL_FORM_ID,
      ...initFields,
    });
    bridgeCtx.entries.set('collection15', { formId: COLLECTION_DETAIL_FORM_ID, detailKey: detail.key, adapter });
    bridgeCtx.cflUi?.showForm?.(adapter.form);
    warmSpriteSets(bridgeCtx.artMount, COLLECTION_REQUIRED_SETS);
    return true;
  }
  if (existing.detailKey !== detail.key) {
    const { key: _ignored, ...patch } = detail;
    existing.adapter.setState(patch);
    existing.detailKey = detail.key;
  }
  bridgeCtx.ensureMounted(existing.adapter.form);
  return true;
}

/** @param {any} bridgeCtx @param {any} factories @param {any} parsed12 @returns {void} */
function syncCollectionBase12(bridgeCtx, factories, parsed12) {
  const existing12 = bridgeCtx.entries.get('collection12');
  if (existing12) {
    bridgeCtx.ensureMounted(existing12.adapter.form);
    return;
  }
  if (!parsed12 || typeof factories?.collection !== 'function') return;
  const adapter12 = factories.collection(parsed12, {
    surface: bridgeCtx.surface,
    formId: COLLECTION_BASE_FORM_ID,
  });
  bridgeCtx.entries.set('collection12', { formId: COLLECTION_BASE_FORM_ID, adapter: adapter12 });
  bridgeCtx.cflUi?.showForm?.(adapter12.form);
}

/** @param {any} bridgeCtx @param {any} factories @param {any} parsed55 @param {any} next @returns {boolean} */
function syncCollectionIntro55(bridgeCtx, factories, parsed55, next) {
  const existing55 = bridgeCtx.entries.get('collection55');
  if (!existing55) {
    if (!parsed55 || typeof factories?.collection !== 'function') return false;
    const adapter55 = factories.collection(parsed55, {
      surface: bridgeCtx.surface,
      formId: COLLECTION_INTRO_FORM_ID,
      unlocked: next.unlocked,
      total: next.total,
      hasTargetGoal: next.hasTargetGoal,
      targetGoals: next.targetGoals,
    });
    bridgeCtx.entries.set('collection55', {
      formId: COLLECTION_INTRO_FORM_ID,
      unlocked: next.unlocked,
      total: next.total,
      hasTargetGoal: next.hasTargetGoal,
      targetGoalCount: next.targetGoals.length,
      adapter: adapter55,
    });
    bridgeCtx.cflUi?.showForm?.(adapter55.form);
    return true;
  }
  if (
    existing55.unlocked !== next.unlocked
    || existing55.total !== next.total
    || existing55.hasTargetGoal !== next.hasTargetGoal
    || existing55.targetGoalCount !== next.targetGoals.length
  ) {
    existing55.adapter.setState({
      unlocked: next.unlocked,
      total: next.total,
      hasTargetGoal: next.hasTargetGoal,
      targetGoals: next.targetGoals,
    });
    existing55.unlocked = next.unlocked;
    existing55.total = next.total;
    existing55.hasTargetGoal = next.hasTargetGoal;
    existing55.targetGoalCount = next.targetGoals.length;
  }
  bridgeCtx.ensureMounted(existing55.adapter.form);
  return true;
}

/** @param {any} bridgeCtx @param {any} factories @param {any} parsed56 @param {any} next @returns {boolean} */
function syncCollectionChar56(bridgeCtx, factories, parsed56, next) {
  const char = next.char;
  const existing56 = bridgeCtx.entries.get('collection56');
  if (!existing56) {
    if (!parsed56 || typeof factories?.collection !== 'function') return false;
    const { key: _ignored, ...initFields } = char;
    const adapter56 = factories.collection(parsed56, {
      surface: bridgeCtx.surface,
      formId: COLLECTION_CHAR_FORM_ID,
      ...initFields,
    });
    bridgeCtx.entries.set('collection56', { formId: COLLECTION_CHAR_FORM_ID, subKey: char.key, adapter: adapter56 });
    bridgeCtx.cflUi?.showForm?.(adapter56.form);
    return true;
  }
  if (existing56.subKey !== char.key) {
    const { key: _ignored, ...patch } = char;
    existing56.adapter.setState(patch);
    existing56.subKey = char.key;
  }
  bridgeCtx.ensureMounted(existing56.adapter.form);
  return true;
}

/** @param {any} bridgeCtx @param {any} factories @param {any} parsed57 @param {any} next @returns {boolean} */
function syncCollectionOther57(bridgeCtx, factories, parsed57, next) {
  const other = next.other;
  const existing57 = bridgeCtx.entries.get('collection57');
  if (!existing57 || existing57.activeTab !== other.activeTab) {
    if (!parsed57 || typeof factories?.collection !== 'function') {
      bridgeCtx.unmountScreen('collection57');
      return false;
    }
    bridgeCtx.unmountScreen('collection57');
    const { key: _ignored, ...initFields } = other;
    const adapter57 = factories.collection(parsed57, {
      surface: bridgeCtx.surface,
      formId: COLLECTION_OTHER_FORM_ID,
      ...initFields,
    });
    bridgeCtx.entries.set('collection57', {
      formId: COLLECTION_OTHER_FORM_ID,
      activeTab: other.activeTab,
      subKey: other.key,
      adapter: adapter57,
    });
    bridgeCtx.cflUi?.showForm?.(adapter57.form);
    return true;
  }
  if (existing57.subKey !== other.key) {
    const { key: _ignored, ...patch } = other;
    existing57.adapter.setState(patch);
    existing57.subKey = other.key;
  }
  bridgeCtx.ensureMounted(existing57.adapter.form);
  return true;
}

/** @param {any} bridgeCtx @param {any} factories @param {any} parsed58 @param {any} next @returns {boolean} */
function syncCollectionRail58(bridgeCtx, factories, parsed58, next) {
  const existing58 = bridgeCtx.entries.get('collection58');
  if (!existing58) {
    if (!parsed58 || typeof factories?.collection !== 'function') return false;
    const adapter58 = factories.collection(parsed58, {
      surface: bridgeCtx.surface,
      formId: COLLECTION_RAIL_FORM_ID,
      tabCounts: next.tabCounts,
      activeTab: next.activeTab,
    });
    if (typeof adapter58.setPressedReg === 'function' && next.pressedReg !== null) {
      adapter58.setPressedReg(next.pressedReg);
    }
    bridgeCtx.entries.set('collection58', {
      formId: COLLECTION_RAIL_FORM_ID,
      tabCounts: [...next.tabCounts],
      activeTab: next.activeTab,
      pressedReg: next.pressedReg,
      adapter: adapter58,
    });
    bridgeCtx.cflUi?.showForm?.(adapter58.form);
    return true;
  }
  if (!numArraysEqual(existing58.tabCounts, next.tabCounts) || existing58.activeTab !== next.activeTab) {
    existing58.adapter.setState({ tabCounts: next.tabCounts, activeTab: next.activeTab });
    existing58.tabCounts = [...next.tabCounts];
    existing58.activeTab = next.activeTab;
  }
  if (typeof existing58.adapter.setPressedReg === 'function' && next.pressedReg !== existing58.pressedReg) {
    existing58.adapter.setPressedReg(next.pressedReg);
    existing58.pressedReg = next.pressedReg;
  }
  bridgeCtx.ensureMounted(existing58.adapter.form);
  return true;
}

/** @param {any} bridgeCtx @param {any} factories @param {Record<number, any>} forms @param {any} next @returns {boolean} */
function mountOrUpdateCollection(bridgeCtx, factories, forms, next) {
  if (next.subFormId === COLLECTION_DETAIL_FORM_ID) {
    return mountOrUpdateCollectionDetail(bridgeCtx, factories, forms[COLLECTION_DETAIL_FORM_ID], next);
  }
  const hasRailBlob = Boolean(bridgeCtx.entries.get('collection58') || forms[COLLECTION_RAIL_FORM_ID]);
  const hasSubBlob = next.subFormId === COLLECTION_RAIL_FORM_ID
    || Boolean(bridgeCtx.entries.get(COLLECTION_FORM_KEY[next.subFormId]) || forms[next.subFormId]);
  if (!hasRailBlob || !hasSubBlob || typeof factories?.collection !== 'function') {
    unmountCollection(bridgeCtx);
    return false;
  }
  unmountOtherCollectionSubforms(bridgeCtx, next.subFormId);
  const hadRail = Boolean(bridgeCtx.entries.get('collection58'));
  const hadSub = Boolean(bridgeCtx.entries.get(COLLECTION_FORM_KEY[next.subFormId]));
  syncCollectionBase12(bridgeCtx, factories, forms[COLLECTION_BASE_FORM_ID]);
  let subOk = true;
  if (next.subFormId === COLLECTION_INTRO_FORM_ID) {
    subOk = syncCollectionIntro55(bridgeCtx, factories, forms[COLLECTION_INTRO_FORM_ID], next);
  } else if (next.subFormId === COLLECTION_CHAR_FORM_ID) {
    subOk = syncCollectionChar56(bridgeCtx, factories, forms[COLLECTION_CHAR_FORM_ID], next);
  } else if (next.subFormId === COLLECTION_OTHER_FORM_ID) {
    subOk = syncCollectionOther57(bridgeCtx, factories, forms[COLLECTION_OTHER_FORM_ID], next);
  }
  const railOk = syncCollectionRail58(bridgeCtx, factories, forms[COLLECTION_RAIL_FORM_ID], next);
  if (!subOk || !railOk) {
    unmountCollection(bridgeCtx);
    return false;
  }
  if (!hadRail || !hadSub) warmSpriteSets(bridgeCtx.artMount, COLLECTION_REQUIRED_SETS);
  return true;
}

/** @param {any} existing @param {any} next @returns {void} */
function applyStaffRollDiff(existing, next) {
  /** @type {Record<string, any>} */
  const patch = {};
  if (next.linesKey !== existing.linesKey) patch.lines = next.lines;
  if (next.fastForward !== existing.fastForward) patch.held = next.fastForward;
  if (next.skipPressed !== existing.skipPressed) patch.skipPressed = next.skipPressed;
  if (next.touchSkip !== undefined && next.touchSkip !== existing.touchSkip) patch.touchSkip = next.touchSkip;
  if (next.tables !== undefined && next.tables !== existing.tables) patch.tables = next.tables;
  if (next.images !== undefined && next.images !== existing.images) patch.images = next.images;
  const liveScrollY = existing.adapter.getState?.()?.scrollY;
  const scrollChanged = next.scrollY !== existing.scrollY
    || (Number.isFinite(liveScrollY) && liveScrollY !== next.scrollY);
  if (Object.keys(patch).length > 0) {
    if (scrollChanged) patch.scrollY = next.scrollY;
    existing.adapter.setState(patch);
  } else if (scrollChanged) {
    if (typeof existing.adapter.setScrollY === 'function') existing.adapter.setScrollY(next.scrollY);
    else existing.adapter.setState({ scrollY: next.scrollY });
  }
  Object.assign(existing, next);
}

/** @param {any} bridgeCtx @param {any} staffRollFactory @param {any} args @returns {boolean} */
function mountOrUpdateStaffRoll(bridgeCtx, staffRollFactory, args) {
  const { active, parsedForm, onSkip } = args ?? {};
  if (!active) {
    bridgeCtx.unmountScreen('staffRoll');
    return false;
  }
  const next = extractStaffRollSnapshot(args);
  const existing = bridgeCtx.entries.get('staffRoll');
  if (!existing) {
    const resolved72 = parsedForm ?? bridgeCtx.parseForm?.(STAFFROLL_FORM_ID) ?? null;
    if (!resolved72 || typeof staffRollFactory !== 'function') return false;
    const initOpts = {
      surface: bridgeCtx.surface,
      formId: STAFFROLL_FORM_ID,
      active: true,
      lines: next.lines,
      scrollY: next.scrollY,
      held: next.fastForward,
      skipPressed: next.skipPressed,
      ...(next.touchSkip !== undefined ? { touchSkip: next.touchSkip } : {}),
      ...(next.tables !== undefined ? { tables: next.tables } : {}),
      ...(next.images !== undefined ? { images: next.images } : {}),
      ...(typeof onSkip === 'function' ? { onSkip } : {}),
    };
    const adapter = staffRollFactory(resolved72, initOpts);
    bridgeCtx.entries.set('staffRoll', { formId: STAFFROLL_FORM_ID, ...next, adapter });
    bridgeCtx.cflUi?.showForm?.(adapter.form);
    warmSpriteSets(bridgeCtx.artMount, STAFFROLL_REQUIRED_SETS);
    return true;
  }
  applyStaffRollDiff(existing, next);
  bridgeCtx.ensureMounted(existing.adapter.form);
  return true;
}

/** @param {any} bridgeCtx @param {any} staffRollFactory @param {any} ctx2d @param {any} state @param {any} assets @returns {number} */
function paintStaffRollFrame(bridgeCtx, staffRollFactory, ctx2d, state, assets) {
  if (!state || state.active === false) {
    bridgeCtx.unmountScreen('staffRoll');
    return 0;
  }
  if (!ctx2d) return 0;
  const synced = mountOrUpdateStaffRoll(bridgeCtx, staffRollFactory, { ...state, active: true });
  const entry = synced ? bridgeCtx.entries.get('staffRoll') : null;
  if (!entry) return -1;
  warmSpriteSets(assets, STAFFROLL_REQUIRED_SETS);
  return Math.max(1, drawFormWithTrace(ctx2d, entry.adapter.form, assets, bridgeCtx.emitOp));
}

/** @param {any} bridgeCtx @param {any} factories @param {any} router @param {((formId: number) => any) | null} [parsedFormFor] @returns {boolean} */
function syncOptionsEntry(bridgeCtx, factories, router, parsedFormFor) {
  const entry = findStackFrame(router, (item) => item?.screen === 'options' && item.formId === OPTIONS_FORM_ID);
  if (!entry) {
    bridgeCtx.unmountScreen('options');
    return false;
  }
  const parsed14 = resolveFormBlob(OPTIONS_FORM_ID, parsedFormFor, router, bridgeCtx.parseForm);
  return mountOrUpdateOptions(bridgeCtx, factories, parsed14, readOptionsSnapshot(null, router));
}

/** @param {any} bridgeCtx @param {any} factories @param {any} router @param {((formId: number) => any) | null} [parsedFormFor] @returns {boolean} */
function syncGameMenuEntry(bridgeCtx, factories, router, parsedFormFor) {
  const entry = findStackFrame(router, (item) => item?.screen === 'gameMenu' && item.formId === GAMEMENU_FORM_ID);
  if (!entry) {
    bridgeCtx.unmountScreen('gameMenu');
    return false;
  }
  const parsed4 = resolveFormBlob(GAMEMENU_FORM_ID, parsedFormFor, router, bridgeCtx.parseForm);
  return mountOrUpdateGameMenu(bridgeCtx, factories, parsed4, readGameMenuSnapshot(null, router));
}

/** @param {any} bridgeCtx @param {any} factories @param {any} router @param {((formId: number) => any) | null} [parsedFormFor] @returns {boolean} */
function syncPopupEntry(bridgeCtx, factories, router, parsedFormFor) {
  const entry = findTopPopupStackFrame(router);
  if (!entry) {
    bridgeCtx.unmountScreen('popup');
    return false;
  }
  const parsed = resolveFormBlob(entry.formId, parsedFormFor, router, bridgeCtx.parseForm);
  return mountOrUpdatePopup(bridgeCtx, factories, parsed, extractPopupSnapshot(entry, router));
}

/** @param {any} bridgeCtx @param {any} factories @param {any} router @param {((formId: number) => any) | null} [parsedFormFor] @returns {boolean} */
function syncExtraEntry(bridgeCtx, factories, router, parsedFormFor) {
  const entry = findStackFrame(router, (item) => item?.screen === 'extra' && EXTRA_FORM_IDS.has(item.formId));
  const info = entry ? (router?.frameInfoOf?.('extra') ?? null) : null;
  const view = entry ? (router?.vmViewOf?.('extra') ?? null) : null;
  const formId = entry && !info?.offlineForm ? resolveExtraFormId(entry, view) : null;
  if (!entry || formId === null) {
    bridgeCtx.unmountScreen('extra');
    return false;
  }
  const parsed = resolveFormBlob(formId, parsedFormFor, router, bridgeCtx.parseForm);
  return mountOrUpdateExtra(bridgeCtx, factories, parsed, extractExtraSnapshot(entry, router, formId));
}

/** @param {number} subFormId @param {any} parsedFormFor @param {any} router @param {any} parseForm @returns {Record<number, any>} */
function resolveCollectionForms(subFormId, parsedFormFor, router, parseForm) {
  /** @type {Record<number, any>} */
  const forms = {};
  if (subFormId === COLLECTION_DETAIL_FORM_ID) {
    forms[COLLECTION_DETAIL_FORM_ID] = resolveFormBlob(COLLECTION_DETAIL_FORM_ID, parsedFormFor, router, parseForm);
    return forms;
  }
  forms[COLLECTION_BASE_FORM_ID] = resolveFormBlob(COLLECTION_BASE_FORM_ID, parsedFormFor, router, parseForm);
  forms[COLLECTION_RAIL_FORM_ID] = resolveFormBlob(COLLECTION_RAIL_FORM_ID, parsedFormFor, router, parseForm);
  if (subFormId !== COLLECTION_RAIL_FORM_ID) {
    forms[subFormId] = resolveFormBlob(subFormId, parsedFormFor, router, parseForm);
  }
  return forms;
}

/** @param {any} bridgeCtx @param {any} factories @param {any} router @param {((formId: number) => any) | null} [parsedFormFor] @returns {boolean} */
function syncCollectionEntry(bridgeCtx, factories, router, parsedFormFor) {
  const entry = findStackFrame(router, (item) => item?.screen === 'collection');
  const collectionView = entry ? (router?.collectionViewOf?.() ?? router?.vmViewOf?.('collection') ?? null) : null;
  const subFormId = entry ? resolveCollectionSubFormId(entry, collectionView) : null;
  if (!entry || subFormId === null) {
    unmountCollection(bridgeCtx);
    return false;
  }
  const forms = resolveCollectionForms(subFormId, parsedFormFor, router, bridgeCtx.parseForm);
  return mountOrUpdateCollection(
    bridgeCtx, factories, forms, extractCollectionSnapshot(entry, collectionView, subFormId),
  );
}

/** @param {any} bridgeCtx @param {any} specs @param {any} router @param {((formId: number) => any) | null} [parsedFormFor] @returns {boolean} */
function syncWave45Router(bridgeCtx, specs, router, parsedFormFor) {
  const sys = syncManagedRouterEntry(
    bridgeCtx, router, parsedFormFor, specs.systemMenu,
    (r) => findStackFrame(r, (it) => it?.screen === 'menu' && it.formId === SYSTEMMENU_FORM_ID),
    extractSystemMenuSnapshot,
  );
  const wmap = syncManagedRouterEntry(
    bridgeCtx, router, parsedFormFor, specs.worldMap,
    (r) => findStackFrame(r, (it) => it?.screen === 'worldmap' && it.formId === WORLDMAP_FORM_ID),
    extractWorldMapSnapshot,
  );
  const inq = syncManagedRouterEntry(
    bridgeCtx, router, parsedFormFor, specs.inquiry,
    (r) => findStackFrame(r, (it) => it?.screen === 'inquiry' && it.formId === INQUIRY_FORM_ID),
    extractInquirySnapshot,
  );
  const ins = syncManagedRouterEntry(
    bridgeCtx, router, parsedFormFor, specs.insight,
    (r) => findStackFrame(r, (it) => it?.screen === 'insight' && it.formId === INSIGHT_FORM_ID),
    extractInsightSnapshot,
  );
  const subs = syncManagedRouterEntry(
    bridgeCtx, router, parsedFormFor, specs.subs,
    (r) => findStackFrame(r, (it) => it?.screen === 'subs' && it.formId === SUBS_FORM_ID),
    extractSubsSnapshot,
  );
  const info = syncManagedRouterEntry(
    bridgeCtx, router, parsedFormFor, specs.itemInfo,
    findTopItemInfoStackFrame,
    extractItemInfoSnapshot,
  );
  return sys || wmap || inq || ins || subs || info;
}

/** @param {any} bridgeCtx @param {any} factories @param {any} ctx2d @param {any} frame @param {any} assets @returns {number} */
function paintOptionsFrame(bridgeCtx, factories, ctx2d, frame, assets) {
  const next = readOptionsSnapshot(frame, null);
  let entry = bridgeCtx.entries.get('options');
  if (!entry || entry.fromMainMenu !== next.fromMainMenu) {
    if (!mountOrUpdateOptions(bridgeCtx, factories, bridgeCtx.parseForm?.(OPTIONS_FORM_ID) ?? null, next)) return -1;
    entry = bridgeCtx.entries.get('options');
  } else {
    applyOptionsDiff(entry, next);
    bridgeCtx.ensureMounted(entry.adapter.form);
  }
  if (!entry) return -1;
  warmSpriteSets(assets, OPTIONS_REQUIRED_SETS);
  return Math.max(1, drawFormWithTrace(ctx2d, entry.adapter.form, assets, bridgeCtx.emitOp));
}

/** @param {any} bridgeCtx @param {any} factories @param {any} ctx2d @param {any} frame @param {any} assets @returns {number} */
function paintGameMenuFrame(bridgeCtx, factories, ctx2d, frame, assets) {
  const next = readGameMenuSnapshot(frame, null);
  if (!mountOrUpdateGameMenu(bridgeCtx, factories, bridgeCtx.parseForm?.(GAMEMENU_FORM_ID) ?? null, next)) return -1;
  const entry = bridgeCtx.entries.get('gameMenu');
  if (!entry) return -1;
  warmSpriteSets(assets, GAMEMENU_REQUIRED_SETS);
  return Math.max(1, drawFormWithTrace(ctx2d, entry.adapter.form, assets, bridgeCtx.emitOp));
}

/** @param {any} bridgeCtx @param {any} factories @param {any} ctx2d @param {any} frame @param {any} assets @returns {number} */
function paintPopupFrame(bridgeCtx, factories, ctx2d, frame, assets) {
  if (!isPopupBridgeFrame(frame)) return -1;
  const next = extractPopupSnapshot(frame, null);
  if (!mountOrUpdatePopup(bridgeCtx, factories, bridgeCtx.parseForm?.(next.formId) ?? null, next)) return -1;
  const entry = bridgeCtx.entries.get('popup');
  if (!entry) return -1;
  warmSpriteSets(assets, POPUP_REQUIRED_SETS);
  return Math.max(1, drawFormWithTrace(ctx2d, entry.adapter.form, assets, bridgeCtx.emitOp));
}

/** @param {any} bridgeCtx @param {any} factories @param {any} ctx2d @param {any} frame @param {any} assets @returns {number} */
function paintExtraFrame(bridgeCtx, factories, ctx2d, frame, assets) {
  const view = frame?.extraView ?? frame?.vmView ?? frame?.view ?? null;
  const formId = resolveExtraFormId(frame, view);
  if (formId === null) return -1;
  const next = extractExtraSnapshot(frame, null, formId);
  if (!mountOrUpdateExtra(bridgeCtx, factories, bridgeCtx.parseForm?.(formId) ?? null, next)) return -1;
  const entry = bridgeCtx.entries.get('extra');
  if (!entry) return -1;
  warmSpriteSets(assets, EXTRA_REQUIRED_SETS_BY_FORM[formId] ?? EXTRA_REQUIRED_SETS_BY_FORM[48]);
  return Math.max(1, drawFormWithTrace(ctx2d, entry.adapter.form, assets, bridgeCtx.emitOp));
}

/** @param {any} bridgeCtx @param {number} subFormId @param {any} ctx2d @param {any} assets @param {any} scope @returns {number} */
function drawCollectionLayers(bridgeCtx, subFormId, ctx2d, assets, scope) {
  let emitted = 0;
  if (subFormId === COLLECTION_DETAIL_FORM_ID) {
    const entry15 = bridgeCtx.entries.get('collection15');
    if (!entry15) return -1;
    scope?.(COLLECTION_DETAIL_FORM_ID);
    emitted = drawFormWithTrace(ctx2d, entry15.adapter.form, assets, bridgeCtx.emitOp);
    return Math.max(1, emitted);
  }
  const entry12 = bridgeCtx.entries.get('collection12');
  if (entry12) {
    scope?.(COLLECTION_BASE_FORM_ID);
    emitted += drawFormWithTrace(ctx2d, entry12.adapter.form, assets, bridgeCtx.emitOp);
  }
  const subKey = COLLECTION_FORM_KEY[subFormId];
  const entrySub = subKey ? bridgeCtx.entries.get(subKey) : null;
  if (entrySub) {
    scope?.(subFormId);
    emitted += drawFormWithTrace(ctx2d, entrySub.adapter.form, assets, bridgeCtx.emitOp);
  }
  const entry58 = bridgeCtx.entries.get('collection58');
  if (!entry58) return -1;
  scope?.(COLLECTION_RAIL_FORM_ID);
  emitted += drawFormWithTrace(ctx2d, entry58.adapter.form, assets, bridgeCtx.emitOp);
  return Math.max(1, emitted);
}

/** @param {any} bridgeCtx @param {any} factories @param {any} ctx2d @param {any} frame @param {any} assets @returns {number} */
function paintCollectionFrame(bridgeCtx, factories, ctx2d, frame, assets) {
  const collectionView = frame?.collectionView ?? frame?.vmView ?? null;
  const subFormId = resolveCollectionSubFormId(frame, collectionView);
  if (subFormId === null) return -1;
  const next = extractCollectionSnapshot(frame, collectionView, subFormId);
  const forms = resolveCollectionForms(subFormId, null, null, bridgeCtx.parseForm);
  if (!mountOrUpdateCollection(bridgeCtx, factories, forms, next)) return -1;
  warmSpriteSets(assets, COLLECTION_REQUIRED_SETS);
  const scope = typeof frame?.onFormScope === 'function' ? frame.onFormScope : null;
  return drawCollectionLayers(bridgeCtx, subFormId, ctx2d, assets, scope);
}

/** @param {any} bridgeCtx @param {any} specs @param {any} ctx2d @param {any} frame @param {any} assets @returns {number} */
function paintItemInfoPopupFrame(bridgeCtx, specs, ctx2d, frame, assets) {
  if (!ITEM_INFO_POPUP_FORM_IDS.has(frame.formId)) return -1;
  const next = extractItemInfoSnapshot(frame, null);
  return paintManagedFrame(bridgeCtx, specs.itemInfo, bridgeCtx.parseForm?.(frame.formId) ?? null, next, ctx2d, assets);
}

/** @param {any} bridgeCtx @param {any} factories @param {any} specs @returns {Record<string, (ctx2d: any, frame: any, assets: any) => number>} */
function buildScreenPainters(bridgeCtx, factories, specs) {
  return {
    route: (ctx2d, frame, assets) => paintRouteFrame(bridgeCtx, factories, ctx2d, frame, assets),
    options: (ctx2d, frame, assets) => paintOptionsFrame(bridgeCtx, factories, ctx2d, frame, assets),
    gameMenu: (ctx2d, frame, assets) => paintGameMenuFrame(bridgeCtx, factories, ctx2d, frame, assets),
    menu: (ctx2d, frame, assets) => paintManagedFrame(
      bridgeCtx, specs.systemMenu, bridgeCtx.parseForm?.(SYSTEMMENU_FORM_ID) ?? null,
      extractSystemMenuSnapshot(frame, null), ctx2d, assets,
    ),
    worldmap: (ctx2d, frame, assets) => paintManagedFrame(
      bridgeCtx, specs.worldMap, bridgeCtx.parseForm?.(WORLDMAP_FORM_ID) ?? null,
      extractWorldMapSnapshot(frame, null), ctx2d, assets,
    ),
    inquiry: (ctx2d, frame, assets) => paintManagedFrame(
      bridgeCtx, specs.inquiry, bridgeCtx.parseForm?.(INQUIRY_FORM_ID) ?? null,
      extractInquirySnapshot(frame, null), ctx2d, assets,
    ),
    insight: (ctx2d, frame, assets) => paintManagedFrame(
      bridgeCtx, specs.insight, bridgeCtx.parseForm?.(INSIGHT_FORM_ID) ?? null,
      extractInsightSnapshot(frame, null), ctx2d, assets,
    ),
    subs: (ctx2d, frame, assets) => paintManagedFrame(
      bridgeCtx, specs.subs, bridgeCtx.parseForm?.(SUBS_FORM_ID) ?? null,
      extractSubsSnapshot(frame, null), ctx2d, assets,
    ),
    extra: (ctx2d, frame, assets) => paintExtraFrame(bridgeCtx, factories, ctx2d, frame, assets),
    collection: (ctx2d, frame, assets) => paintCollectionFrame(bridgeCtx, factories, ctx2d, frame, assets),
  };
}

/** @param {any} bridgeCtx @param {any} factories @param {any} specs @returns {{ syncRouter: (router: any, parsedFormFor?: ((formId: number) => any) | null) => boolean, paintRouterFrame: (ctx2d: any, frame: any, assets: any) => number }} */
function createBridgeRouterOps(bridgeCtx, factories, specs) {
  const screenPainters = buildScreenPainters(bridgeCtx, factories, specs);

  /** @param {any} router @param {((formId: number) => any) | null} [parsedFormFor] @returns {boolean} */
  const syncRouter = (router, parsedFormFor = null) => {
    const route = syncRouteEntry(bridgeCtx, factories, router, parsedFormFor);
    const opt = syncOptionsEntry(bridgeCtx, factories, router, parsedFormFor);
    const menu = syncGameMenuEntry(bridgeCtx, factories, router, parsedFormFor);
    const popup = syncPopupEntry(bridgeCtx, factories, router, parsedFormFor);
    const extra = syncExtraEntry(bridgeCtx, factories, router, parsedFormFor);
    const coll = syncCollectionEntry(bridgeCtx, factories, router, parsedFormFor);
    const wave45 = syncWave45Router(bridgeCtx, specs, router, parsedFormFor);
    return route || opt || menu || popup || extra || coll || wave45;
  };

  /** @param {any} ctx2d @param {any} frame @param {any} assets @returns {number} */
  const paintRouterFrame = (ctx2d, frame, assets) => {
    if (!frame || !ctx2d || !assets || frame.offline === true) return -1;
    if (frame.info) {
      return ITEM_INFO_POPUP_FORM_IDS.has(frame.formId)
        ? paintItemInfoPopupFrame(bridgeCtx, specs, ctx2d, frame, assets)
        : -1;
    }
    if (frame.modal && !frame.underModal) return paintPopupFrame(bridgeCtx, factories, ctx2d, frame, assets);
    const painter = Object.prototype.hasOwnProperty.call(screenPainters, frame.screen)
      ? screenPainters[frame.screen]
      : null;
    return painter ? painter(ctx2d, frame, assets) : -1;
  };

  return { syncRouter, paintRouterFrame };
}

/** @param {any} bridgeCtx @param {any} factories @param {any} args @returns {boolean} */
function mountOrUpdateTitle(bridgeCtx, factories, args) {
  const { active, formId, parsedForm, versionText, titleState, pressedReg } = args ?? {};
  const resolvedForm = parsedForm ?? (TITLE_FORM_IDS.has(formId) ? bridgeCtx.parseForm?.(formId) : null);
  if (!active || !TITLE_FORM_IDS.has(formId) || !resolvedForm || typeof factories?.title !== 'function') {
    bridgeCtx.unmountScreen('title');
    return false;
  }
  const existing = bridgeCtx.entries.get('title');
  if (!existing || existing.formId !== formId) {
    bridgeCtx.unmountScreen('title');
    const initOpts = {
      surface: bridgeCtx.surface,
      ...(versionText !== undefined ? { versionText } : {}),
      ...(titleState !== undefined ? { titleState } : {}),
      ...(pressedReg !== undefined ? { pressedReg } : {}),
    };
    const adapter = factories.title(resolvedForm, initOpts);
    bridgeCtx.entries.set('title', {
      formId,
      adapter,
      versionText: adapter.getVersionText?.() ?? versionText ?? '1.0.0',
      titleState: normalizeTitleStateKey(adapter.getTitleState?.() ?? titleState),
      pressedReg: adapter.getPressedReg?.() ?? null,
    });
    bridgeCtx.cflUi?.showForm?.(adapter.form);
    warmSpriteSets(bridgeCtx.artMount, TITLE_SETS_BY_FORM[formId] ?? TITLE_SETS_BY_FORM[53]);
    return true;
  }
  applyTitleDiff(existing, { versionText, titleState, pressedReg });
  bridgeCtx.ensureMounted(existing.adapter.form);
  return true;
}

/** @param {any} bridgeCtx @param {string} screen @param {any} ctx2d @param {any} assets @param {(entry: any) => readonly number[]} setsOf @returns {boolean} */
function paintSurfaceEntry(bridgeCtx, screen, ctx2d, assets, setsOf) {
  const entry = bridgeCtx.entries.get(screen);
  if (!entry || !ctx2d || !assets) return false;
  warmSpriteSets(assets, setsOf(entry));
  const { width, height } = bridgeCtx.surface;
  rop5WithDesignTransform(ctx2d, width, height, () => {
    clearBlack(ctx2d, width, height);
    drawCflUiForm(ctx2d, entry.adapter.form, assets, bridgeCtx.emitOp ? { traceSink: bridgeCtx.emitOp } : undefined);
  });
  return true;
}

/** @param {any} bridgeCtx @param {any} invenFactory @param {any} args @returns {boolean} */
function mountOrUpdateInven(bridgeCtx, invenFactory, args) {
  const { active, model, tables, pressedId, slideFrames, slideDir, parsedForm } = args ?? {};
  if (!active || !model?.open) {
    bridgeCtx.unmountScreen('inven');
    return false;
  }
  const next = extractInvenSnapshot(model, tables, pressedId, slideFrames, slideDir);
  const existing = bridgeCtx.entries.get('inven');
  if (!existing) {
    const resolved3 = parsedForm ?? bridgeCtx.parseForm?.(INVEN_FORM_ID) ?? null;
    if (!resolved3 || typeof invenFactory !== 'function') return false;
    const adapter = invenFactory(resolved3, {
      surface: bridgeCtx.surface,
      tables: next.tables,
      items: next.items,
      curSelSlot: next.curSelSlot,
      passChars: next.passChars,
      passOpen: next.passOpen,
      pressedPanel: next.pressedPanel,
      slideFrames: next.slideFrames,
      slideDir: next.slideDir,
    });
    bridgeCtx.entries.set('inven', { formId: INVEN_FORM_ID, ...next, adapter });
    bridgeCtx.cflUi?.showForm?.(adapter.form);
    warmSpriteSets(bridgeCtx.artMount, INVEN_REQUIRED_SETS);
    return true;
  }
  applyInvenDiff(existing, next);
  bridgeCtx.ensureMounted(existing.adapter.form);
  return true;
}

/** @param {any} bridgeCtx @param {any} backLogFactory @param {any} args @returns {boolean} */
function mountOrUpdateBackLog(bridgeCtx, backLogFactory, args) {
  const { active, view, tables, parsedForm } = args ?? {};
  if (!active || !view) {
    bridgeCtx.unmountScreen('backLog');
    return false;
  }
  const next = extractBackLogSnapshot(view, { tables });
  const existing = bridgeCtx.entries.get('backLog');
  if (!existing) {
    const resolved9 = parsedForm ?? bridgeCtx.parseForm?.(BACKLOG_FORM_ID) ?? null;
    if (!resolved9 || typeof backLogFactory !== 'function') return false;
    const adapter = backLogFactory(resolved9, {
      patchPolicy: view.patchPolicy,
      surface: bridgeCtx.surface,
      tables: next.tables,
      entries: next.entries,
      ...(next.scrollOffset !== undefined ? { scrollOffset: next.scrollOffset } : {}),
      ...(next.voiceBought !== undefined ? { voiceBought: next.voiceBought } : {}),
      ...(next.pressedPanel !== null ? { pressedPanel: next.pressedPanel } : {}),
      ...(next.pressedVoiceIndex >= 0 ? { pressedVoiceIndex: next.pressedVoiceIndex } : {}),
    });
    bridgeCtx.entries.set('backLog', { formId: BACKLOG_FORM_ID, ...next, adapter });
    bridgeCtx.cflUi?.showForm?.(adapter.form);
    warmSpriteSets(bridgeCtx.artMount, BACKLOG_REQUIRED_SETS);
    return true;
  }
  applyBackLogDiff(existing, next);
  bridgeCtx.ensureMounted(existing.adapter.form);
  return true;
}

/** @param {any} bridgeCtx @param {any} invenFactory @param {any} ctx2d @param {any} model @param {any} assets @param {any} opts @returns {number} */
function paintInvenFrame(bridgeCtx, invenFactory, ctx2d, model, assets, opts) {
  if (!model?.open) {
    bridgeCtx.unmountScreen('inven');
    return 0;
  }
  if (!ctx2d) return 0;
  const synced = mountOrUpdateInven(bridgeCtx, invenFactory, {
    active: true, model, tables: opts?.tables, pressedId: opts?.pressedId,
    slideFrames: opts?.slideFrames, slideDir: opts?.slideDir, parsedForm: opts?.parsedForm,
  });
  const entry = synced ? bridgeCtx.entries.get('inven') : null;
  if (!entry) return -1;
  warmInvenAssets(assets, model, entry.adapter.getState?.()?.passChars);
  return Math.max(1, drawFormWithTrace(ctx2d, entry.adapter.form, assets, bridgeCtx.emitOp));
}

/** @param {any} bridgeCtx @param {any} backLogFactory @param {any} ctx2d @param {any} view @param {any} assets @param {any} opts @returns {number} */
function paintBackLogFrame(bridgeCtx, backLogFactory, ctx2d, view, assets, opts) {
  if (!view) {
    bridgeCtx.unmountScreen('backLog');
    return 0;
  }
  if (!ctx2d) return 0;
  const synced = mountOrUpdateBackLog(bridgeCtx, backLogFactory, {
    active: true, view, tables: opts?.tables, parsedForm: opts?.parsedForm,
  });
  const entry = synced ? bridgeCtx.entries.get('backLog') : null;
  if (!entry) return -1;
  warmSpriteSets(assets, BACKLOG_REQUIRED_SETS);
  return Math.max(1, drawFormWithTrace(ctx2d, entry.adapter.form, assets, bridgeCtx.emitOp));
}

/** @param {any} bridgeCtx @param {any} spec @param {any} args @returns {boolean} */
function mountOrUpdateGoalBanner(bridgeCtx, spec, args) {
  const { active, banner, parsedForm } = args ?? {};
  if (!active || !banner || banner.active === false) {
    bridgeCtx.unmountScreen('goalBanner');
    return false;
  }
  const resolved27 = parsedForm ?? bridgeCtx.parseForm?.(BIGGOAL_FORM_ID) ?? null;
  return mountOrUpdateManaged(bridgeCtx, spec, resolved27, extractGoalBannerSnapshot(banner));
}

/** @param {any} bridgeCtx @param {any} spec @param {any} ctx2d @param {any} banner @param {any} assets @param {any} opts @returns {number} */
function paintGoalBannerFrame(bridgeCtx, spec, ctx2d, banner, assets, opts) {
  if (!banner || banner.active === false) {
    bridgeCtx.unmountScreen('goalBanner');
    return 0;
  }
  if (!ctx2d) return 0;
  const synced = mountOrUpdateGoalBanner(bridgeCtx, spec, {
    active: true, banner, tables: opts?.tables, parsedForm: opts?.parsedForm,
  });
  const entry = synced ? bridgeCtx.entries.get('goalBanner') : null;
  if (!entry) return -1;
  warmSpriteSets(assets, BIGGOAL_REQUIRED_SETS);
  return Math.max(1, drawFormWithTrace(ctx2d, entry.adapter.form, assets, bridgeCtx.emitOp));
}

/** @param {any} bridgeCtx @param {any} spec @param {any} args @returns {boolean} */
function mountOrUpdateMapName(bridgeCtx, spec, args) {
  const { active, banner, parsedForm } = args ?? {};
  const src = banner ?? args;
  if (!active || !src || src.active === false) {
    bridgeCtx.unmountScreen('mapName');
    return false;
  }
  const resolved26 = parsedForm ?? bridgeCtx.parseForm?.(MAPNAME_FORM_ID) ?? null;
  return mountOrUpdateManaged(bridgeCtx, spec, resolved26, extractMapNameSnapshot(src));
}

/** @param {any} bridgeCtx @param {any} spec @param {any} ctx2d @param {any} banner @param {any} assets @param {any} opts @returns {number} */
function paintMapNameFrame(bridgeCtx, spec, ctx2d, banner, assets, opts) {
  if (!banner || banner.active === false) {
    bridgeCtx.unmountScreen('mapName');
    return 0;
  }
  if (!ctx2d) return 0;
  const synced = mountOrUpdateMapName(bridgeCtx, spec, {
    active: true, banner, parsedForm: opts?.parsedForm,
  });
  const entry = synced ? bridgeCtx.entries.get('mapName') : null;
  if (!entry) return -1;
  warmSpriteSets(assets, MAPNAME_REQUIRED_SETS);
  return Math.max(1, drawFormWithTrace(ctx2d, entry.adapter.form, assets, bridgeCtx.emitOp));
}

/** @param {any} bridgeCtx @param {any} spec @param {any} args @returns {boolean} */
function mountOrUpdateItemInfoDirect(bridgeCtx, spec, args) {
  const { active, formId, parsedForm } = args ?? {};
  const resolvedId = ITEM_INFO_POPUP_FORM_IDS.has(formId) ? formId : null;
  if (!active || resolvedId === null) {
    bridgeCtx.unmountScreen('itemInfoPopup');
    return false;
  }
  const parsed = parsedForm ?? bridgeCtx.parseForm?.(resolvedId) ?? null;
  return mountOrUpdateManaged(bridgeCtx, spec, parsed, extractItemInfoSnapshot({ ...args, formId: resolvedId }, null));
}

/** @param {any} bridgeCtx @param {any} spec @param {any} ctx2d @param {any} state @param {any} assets @param {any} opts @returns {number} */
function paintItemInfoDirect(bridgeCtx, spec, ctx2d, state, assets, opts) {
  if (!state || state.active === false || !ITEM_INFO_POPUP_FORM_IDS.has(state.formId)) {
    bridgeCtx.unmountScreen('itemInfoPopup');
    return 0;
  }
  if (!ctx2d) return 0;
  const next = extractItemInfoSnapshot(state, null);
  const parsed = opts?.parsedForm ?? bridgeCtx.parseForm?.(state.formId) ?? null;
  return paintManagedFrame(bridgeCtx, spec, parsed, next, ctx2d, assets);
}

// ---------------------------------------------------------------------------
// Wave 2b live InGame bridges: HUD (1), Talk (2/6/7/25), Select (18/19),
// QTE (1), and Minigames (36-42)
// ---------------------------------------------------------------------------

/** @param {any} minigameFactories @param {any} ingameFactories @param {any} factories @param {string} key @returns {any} */
function resolveMinigameFactory(minigameFactories, ingameFactories, factories, key) {
  if (minigameFactories !== undefined) {
    return minigameFactories?.[key] ?? ingameFactories?.[key] ?? factories?.[key] ?? null;
  }
  return ingameFactories?.[key] ?? factories?.[key] ?? DEFAULT_MINIGAME_FACTORIES[/** @type {keyof typeof DEFAULT_MINIGAME_FACTORIES} */ (key)] ?? null;
}

const HUD_SCALAR_KEYS = Object.freeze([
  'hudVisible', 'menuVisible', 'itemVisible', 'backVisible', 'talkVisible',
  'observeVisible', 'observeActive', 'observeCount', 'guestFlag', 'tutorialActive',
  'itemActive', 'passCharSetNo', 'passToggleVisible', 'passOpen', 'smallUi',
  'unreadCount', 'pressedPanel',
]);

/** @param {any} raw @returns {{ imgSet: number, imgNo: number, itemIdx: number } | null} */
function normalizeHudEquipped(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const imgSet = Number(raw.imgSet);
  if (!Number.isInteger(imgSet) || imgSet < 0) return null;
  const imgNo = Number.isInteger(raw.imgNo) && raw.imgNo >= 0 ? raw.imgNo : 0;
  const itemIdx = Number.isInteger(raw.itemIdx) ? raw.itemIdx : -1;
  return { imgSet, imgNo, itemIdx };
}

/** @param {any} raw @returns {number | null} */
function normalizeOptionalNonNeg(raw) {
  if (raw === null || raw === undefined) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : null;
}

/** @param {any} args @returns {any} */
function extractHudSnapshot(args) {
  const src = args && typeof args === 'object' ? args : {};
  const equippedItem = normalizeHudEquipped(src.equippedItem);
  const rawPassChar = src.passCharSetNo;
  const passCharSetNo = Number.isInteger(rawPassChar) && rawPassChar >= 0 ? rawPassChar : null;
  const rawGuest = Number(src.guestFlag);
  return {
    hudVisible: src.hudVisible !== false,
    menuVisible: src.menuVisible !== false,
    itemVisible: src.itemVisible !== false,
    backVisible: Boolean(src.backVisible),
    talkVisible: Boolean(src.talkVisible),
    observeVisible: Boolean(src.observeVisible),
    observeActive: Boolean(src.observeActive),
    observeCount: normalizeOptionalNonNeg(src.observeCount),
    guestFlag: Number.isFinite(rawGuest) ? Math.trunc(rawGuest) : 0,
    tutorialActive: Boolean(src.tutorialActive),
    itemActive: Boolean(src.itemActive),
    equippedItem,
    equippedKey: equippedItem ? `${equippedItem.imgSet}:${equippedItem.imgNo}:${equippedItem.itemIdx}` : '',
    passCharSetNo,
    passToggleVisible: Boolean(src.passToggleVisible),
    passOpen: Boolean(src.passOpen),
    smallUi: typeof src.smallUi === 'boolean' ? src.smallUi : null,
    unreadCount: nonNegInt(src.unreadCount ?? 0),
    pressedPanel: typeof src.pressedPanel === 'string' && src.pressedPanel ? src.pressedPanel : null,
    playAppear: typeof src.playAppear === 'boolean' ? src.playAppear : undefined,
  };
}

/** @param {any} target @param {any} next @returns {void} */
function warmHudAssets(target, next) {
  if (!target) return;
  warmSpriteSets(target, HUD_REQUIRED_SETS);
  warmBitmapImages(target, HUD_REQUIRED_BITMAPS);
  if (next.equippedItem && typeof target.requestImage === 'function') {
    target.requestImage(next.equippedItem.imgSet, next.equippedItem.imgNo);
  }
  if (Number.isInteger(next.passCharSetNo) && next.passCharSetNo >= 0) {
    warmSpriteSets(target, [next.passCharSetNo]);
  }
}

/** @param {any} bridgeCtx @param {any} hudFactory @param {any} args @returns {boolean} */
function mountOrUpdateHud(bridgeCtx, hudFactory, args) {
  const { active, parsedForm } = args ?? {};
  if (!active || bridgeCtx.entries.has('qte')) {
    bridgeCtx.unmountScreen('hud');
    return false;
  }
  const next = extractHudSnapshot(args);
  const existing = bridgeCtx.entries.get('hud');
  if (!existing) {
    const resolved1 = parsedForm ?? bridgeCtx.parseForm?.(HUD_FORM_ID) ?? null;
    if (!resolved1 || typeof hudFactory !== 'function') return false;
    const initOpts = {
      ...pickDefinedOpts(next, [...HUD_SCALAR_KEYS, 'playAppear'], bridgeCtx.surface),
      equippedItem: next.equippedItem,
    };
    const adapter = hudFactory(resolved1, initOpts);
    bridgeCtx.entries.set('hud', { formId: HUD_FORM_ID, ...next, adapter });
    bridgeCtx.cflUi?.showForm?.(adapter.form);
    warmHudAssets(bridgeCtx.artMount, next);
    return true;
  }
  const patch = buildChangedPatch(existing, next, HUD_SCALAR_KEYS) ?? {};
  if (next.equippedKey !== existing.equippedKey) patch.equippedItem = next.equippedItem;
  if (Object.keys(patch).length > 0) {
    existing.adapter.setState(patch);
    if ('equippedItem' in patch || 'passCharSetNo' in patch) warmHudAssets(bridgeCtx.artMount, next);
  }
  copyDefinedFields(existing, next, HUD_SCALAR_KEYS);
  existing.equippedItem = next.equippedItem;
  existing.equippedKey = next.equippedKey;
  bridgeCtx.ensureMounted(existing.adapter.form);
  return true;
}

/** @param {any} bridgeCtx @param {any} hudFactory @param {any} ctx2d @param {any} state @param {any} assets @param {any} opts @returns {number} */
function paintHudFrame(bridgeCtx, hudFactory, ctx2d, state, assets, opts) {
  if (!state || state.active === false || bridgeCtx.entries.has('qte')) {
    bridgeCtx.unmountScreen('hud');
    return 0;
  }
  if (!ctx2d) return 0;
  const synced = mountOrUpdateHud(bridgeCtx, hudFactory, {
    ...state, active: true, parsedForm: opts?.parsedForm ?? state.parsedForm,
  });
  const entry = synced ? bridgeCtx.entries.get('hud') : null;
  if (!entry) return -1;
  warmHudAssets(assets, entry);
  return Math.max(1, drawFormWithTrace(ctx2d, entry.adapter.form, assets, bridgeCtx.emitOp));
}

const TALK_FORM_BY_KIND = Object.freeze(Object.assign(Object.create(null), {
  S: 2,
  B: 6,
  NA: 7,
  COMMON: 25,
}));
const TALK_DIALOGUE_KEYS = Object.freeze([
  'text', 'bytes', 'speaker', 'speakerId', 'side', 'isMain', 'palette', 'speakerRole',
  'mainCharId', 'align', 'valign', 'maxLines', 'tw', 'clips', 'typingEnd',
  'showWaitCursor', 'textColor', 'outlineColor', 'nameColor', 'nameOutlineColor',
]);
const TALK_STATE_KEYS = Object.freeze([
  'auto', 'backlog', 'skip', 'pressed', 'hideButtons', 'showSkip', 'showAuto',
  'showBacklog', 'showAutoMark', 'showVoiceMark', 'voicePlaying', 'voicePressed',
  'showClue', 'smallUi',
]);

/** @param {any} args @returns {number} */
function resolveTalkFormId(args) {
  if (TALK_FORM_IDS.has(args?.formId)) return args.formId;
  const kindKey = typeof args?.printForm === 'string' ? args.printForm.trim().toUpperCase() : '';
  if (kindKey && kindKey in TALK_FORM_BY_KIND) return TALK_FORM_BY_KIND[kindKey];
  return args?.mono?.active === true ? 7 : 2;
}

/** @param {any} tw @returns {string} */
function talkTwKey(tw) {
  if (!tw || typeof tw !== 'object') return '';
  return `${tw.current ?? ''}:${tw.revealed ?? ''}:${tw.cursorX ?? ''}:${Array.isArray(tw.widths) ? tw.widths.length : 0}`;
}

/** @param {any} mono @returns {string} */
function talkMonoKey(mono) {
  if (!mono || typeof mono !== 'object' || mono.active === false) return '';
  const slots = Array.isArray(mono.slots) ? mono.slots : [];
  const slotStr = slots.map((s) => (
    `${s?.text ?? ''}\x01${s?.alphaPct ?? s?.alpha ?? ''}\x01${s?.charCount ?? ''}\x01`
    + `${Array.isArray(s?.clips) ? s.clips.join(',') : ''}\x01${talkTwKey(s?.tw)}`
  )).join('\x02');
  return `${mono.mode ?? 1}\x03${mono.y ?? ''}\x03${mono.text ?? ''}\x03${mono.alphaPct ?? mono.alpha ?? ''}\x03${slotStr}`;
}

/** @param {any} args @returns {any} */
function extractTalkSnapshot(args) {
  const formId = resolveTalkFormId(args);
  const dialogue = pickDefinedOpts(args ?? {}, TALK_DIALOGUE_KEYS, null);
  delete dialogue.surface;
  if (dialogue.text === undefined && args?.bytes instanceof Uint8Array) {
    dialogue.text = BACKLOG_TEXT_DECODER.decode(args.bytes);
  }
  const state = pickDefinedOpts(args ?? {}, TALK_STATE_KEYS, null);
  delete state.surface;
  const mono = args?.mono && args.mono.active !== false ? args.mono : null;
  const dialogueKey = [
    dialogue.text ?? '', dialogue.speaker ?? '', dialogue.speakerId ?? '', dialogue.side ?? '',
    dialogue.isMain ?? '', dialogue.palette ?? '', dialogue.mainCharId ?? '',
    dialogue.align ?? '', dialogue.valign ?? '', dialogue.maxLines ?? '',
    talkTwKey(dialogue.tw), Array.isArray(dialogue.clips) ? dialogue.clips.join(',') : '',
    dialogue.typingEnd ?? '', dialogue.showWaitCursor ?? '',
    dialogue.textColor ?? '', dialogue.outlineColor ?? '',
  ].join('\x01');
  const stateKey = TALK_STATE_KEYS.map((key) => state[key] ?? '').join('\x01');
  const monoKey = talkMonoKey(mono);
  return { formId, dialogue, state, mono, dialogueKey, stateKey, monoKey };
}

/** @param {any} bridgeCtx @param {any} talkFactory @param {string} slotKey @param {any} next @param {any} parsedForm @returns {boolean} */
function mountOrUpdateTalkSlot(bridgeCtx, talkFactory, slotKey, next, parsedForm) {
  const existing = bridgeCtx.entries.get(slotKey);
  if (!existing || existing.formId !== next.formId) {
    const resolved = parsedForm ?? bridgeCtx.parseForm?.(next.formId) ?? null;
    if (!resolved || typeof talkFactory !== 'function') {
      bridgeCtx.unmountScreen(slotKey);
      return false;
    }
    bridgeCtx.unmountScreen(slotKey);
    const adapter = talkFactory(resolved, {
      surface: bridgeCtx.surface,
      formId: next.formId,
      ...next.dialogue,
      ...next.state,
      ...(next.mono ? { mono: next.mono } : {}),
    });
    bridgeCtx.entries.set(slotKey, { ...next, adapter });
    bridgeCtx.cflUi?.showForm?.(adapter.form);
    warmSpriteSets(bridgeCtx.artMount, TALK_SETS_BY_FORM[/** @type {keyof typeof TALK_SETS_BY_FORM} */ (next.formId)] ?? TALK_SETS_BY_FORM[2]);
    return true;
  }
  if (next.dialogueKey !== existing.dialogueKey) {
    existing.adapter.setDialogue(next.dialogue);
    existing.dialogue = next.dialogue;
    existing.dialogueKey = next.dialogueKey;
  }
  if (next.monoKey !== existing.monoKey) {
    existing.adapter.setMono?.(next.mono);
    existing.mono = next.mono;
    existing.monoKey = next.monoKey;
  }
  if (next.stateKey !== existing.stateKey) {
    existing.adapter.setState(next.state);
    existing.state = next.state;
    existing.stateKey = next.stateKey;
  }
  bridgeCtx.ensureMounted(existing.adapter.form);
  return true;
}

/** @param {any} bridgeCtx @param {any} talkFactory @param {any} args @returns {boolean} */
function mountOrUpdateTalk(bridgeCtx, talkFactory, args) {
  if (!args || !args.active) {
    bridgeCtx.unmountScreen('talk');
    bridgeCtx.unmountScreen('talkCommon');
    return false;
  }
  const next = extractTalkSnapshot(args);
  if (next.formId === 25) {
    bridgeCtx.unmountScreen('talk');
    return mountOrUpdateTalkSlot(bridgeCtx, talkFactory, 'talkCommon', next, args.parsedForm);
  }
  const ok = mountOrUpdateTalkSlot(bridgeCtx, talkFactory, 'talk', next, args.parsedForm);
  if (!ok) {
    bridgeCtx.unmountScreen('talkCommon');
    return false;
  }
  const commonCfg = args.common && args.common.active !== false
    ? args.common
    : (args.showCommon === true ? { active: true, showSkip: args.showCommonSkip ?? false } : null);
  if (commonCfg) {
    const commonNext = extractTalkSnapshot({ ...commonCfg, formId: 25 });
    mountOrUpdateTalkSlot(bridgeCtx, talkFactory, 'talkCommon', commonNext, args.commonParsedForm);
  } else {
    bridgeCtx.unmountScreen('talkCommon');
  }
  return true;
}

/** @param {any} bridgeCtx @param {any} talkFactory @param {any} ctx2d @param {any} state @param {any} assets @param {any} opts @returns {number} */
function paintTalkFrame(bridgeCtx, talkFactory, ctx2d, state, assets, opts) {
  if (!state || state.active === false) {
    bridgeCtx.unmountScreen('talk');
    bridgeCtx.unmountScreen('talkCommon');
    return 0;
  }
  if (!ctx2d) return 0;
  const synced = mountOrUpdateTalk(bridgeCtx, talkFactory, {
    ...state, active: true, parsedForm: opts?.parsedForm ?? state.parsedForm,
  });
  if (!synced) return -1;
  let emitted = 0;
  for (const key of ['talk', 'talkCommon']) {
    const entry = bridgeCtx.entries.get(key);
    if (!entry) continue;
    warmSpriteSets(assets, TALK_SETS_BY_FORM[/** @type {keyof typeof TALK_SETS_BY_FORM} */ (entry.formId)] ?? TALK_SETS_BY_FORM[2]);
    emitted += drawFormWithTrace(ctx2d, entry.adapter.form, assets, bridgeCtx.emitOp);
  }
  return Math.max(1, emitted);
}

const SELECT_SCALAR_KEYS = Object.freeze([
  'question', 'pressedIndex', 'selectedIndex', 'infoPressed', 'closing',
  'talkBox', 'timerActive', 'timerMs', 'timerSec', 'intuitionCount', 'showIntuition',
]);

/** @param {any} args @returns {number} */
function resolveSelectFormId(args) {
  if (SELECT_FORM_IDS.has(args?.formId)) return args.formId;
  if (args?.mode === 1 || args?.mode === '3' || args?.mode === 3) return 19;
  const list = Array.isArray(args?.choices) ? args.choices : (Array.isArray(args?.answers) ? args.answers : []);
  return list.length >= 3 ? 19 : 18;
}

/** @param {any} list @returns {{ choices: any[], key: string }} */
function normalizeSelectChoices(list) {
  if (!Array.isArray(list)) return { choices: [], key: '' };
  const choices = list.map((entry) => (
    typeof entry === 'string'
      ? { text: entry, visible: true, firstAns: false }
      : {
        text: plainText(entry?.text ?? entry?.label ?? ''),
        visible: entry?.visible !== false,
        firstAns: Boolean(entry?.firstAns),
        ...(entry?.branch !== undefined ? { branch: entry.branch } : {}),
      }
  ));
  const key = choices.map((c) => `${c.text}\x01${c.visible ? 1 : 0}\x01${c.firstAns ? 1 : 0}`).join('\x02');
  return { choices, key };
}

/** @param {any} raw @returns {number | null | undefined} */
function selectRowIdxOrNull(raw) {
  if (raw === undefined) return undefined;
  if (raw === null || !Number.isInteger(raw) || raw < 0) return null;
  return raw;
}

/** @param {any} args @returns {any} */
function extractSelectSnapshot(args) {
  const formId = resolveSelectFormId(args);
  const { choices, key: choicesKey } = normalizeSelectChoices(args?.choices ?? args?.answers);
  return {
    formId,
    choices,
    choicesKey,
    question: textOrUndef(firstPresentVal([args?.question, args?.prompt])),
    pressedIndex: selectRowIdxOrNull(args?.pressedIndex),
    selectedIndex: selectRowIdxOrNull(args?.selectedIndex),
    infoPressed: firstBoolVal([args?.infoPressed]),
    closing: firstBoolVal([args?.closing]),
    talkBox: args?.talkBox === 'S' || args?.talkBox === 'B' ? args.talkBox : undefined,
    timerActive: firstBoolVal([args?.timerActive]),
    timerMs: firstFiniteVal([args?.timerMs]),
    timerSec: firstFiniteVal([args?.timerSec]),
    intuitionCount: args?.intuitionCount === null ? null : firstFiniteVal([args?.intuitionCount, args?.intuition]),
    showIntuition: firstBoolVal([args?.showIntuition]),
  };
}

/** @param {any} target @returns {void} */
function warmSelectAssets(target) {
  warmSpriteSets(target, SELECT_REQUIRED_SETS);
  warmBitmapImages(target, SELECT_REQUIRED_BITMAPS);
}

/** @param {any} bridgeCtx @param {any} selectFactory @param {any} args @returns {boolean} */
function mountOrUpdateSelect(bridgeCtx, selectFactory, args) {
  if (!args || !args.active) {
    bridgeCtx.unmountScreen('select');
    return false;
  }
  const next = extractSelectSnapshot(args);
  const existing = bridgeCtx.entries.get('select');
  if (!existing || existing.formId !== next.formId) {
    const resolved = args.parsedForm ?? bridgeCtx.parseForm?.(next.formId) ?? null;
    if (!resolved || typeof selectFactory !== 'function') {
      bridgeCtx.unmountScreen('select');
      return false;
    }
    bridgeCtx.unmountScreen('select');
    const adapter = selectFactory(resolved, {
      ...pickDefinedOpts(next, SELECT_SCALAR_KEYS, bridgeCtx.surface),
      formId: next.formId,
      choices: next.choices,
    });
    bridgeCtx.entries.set('select', { ...next, adapter });
    bridgeCtx.cflUi?.showForm?.(adapter.form);
    warmSelectAssets(bridgeCtx.artMount);
    return true;
  }
  if (next.choicesKey !== existing.choicesKey) {
    existing.adapter.setChoices(next.choices);
    existing.choices = next.choices;
    existing.choicesKey = next.choicesKey;
  }
  const patch = buildChangedPatch(existing, next, SELECT_SCALAR_KEYS);
  if (patch) {
    existing.adapter.setState(patch);
    copyDefinedFields(existing, next, SELECT_SCALAR_KEYS);
  }
  bridgeCtx.ensureMounted(existing.adapter.form);
  return true;
}

/** @param {any} bridgeCtx @param {any} selectFactory @param {any} ctx2d @param {any} state @param {any} assets @param {any} opts @returns {number} */
function paintSelectFrame(bridgeCtx, selectFactory, ctx2d, state, assets, opts) {
  if (!state || state.active === false) {
    bridgeCtx.unmountScreen('select');
    return 0;
  }
  if (!ctx2d) return 0;
  const synced = mountOrUpdateSelect(bridgeCtx, selectFactory, {
    ...state, active: true, parsedForm: opts?.parsedForm ?? state.parsedForm,
  });
  const entry = synced ? bridgeCtx.entries.get('select') : null;
  if (!entry) return -1;
  warmSelectAssets(assets);
  return Math.max(1, drawFormWithTrace(ctx2d, entry.adapter.form, assets, bridgeCtx.emitOp));
}

const QTE_SCALAR_KEYS = Object.freeze([
  'mode', 'qteStateByte', 'elementState', 'timerStart', 'ringScale',
  'progress', 'direction', 'dimAlpha', 'holding',
]);

/** @param {any} rawPos @returns {{ x: number, y: number } | undefined} */
function normalizeQteTargetPos(rawPos) {
  if (Array.isArray(rawPos) && Number.isFinite(rawPos[0]) && Number.isFinite(rawPos[1])) {
    return { x: Math.trunc(rawPos[0]), y: Math.trunc(rawPos[1]) };
  }
  if (rawPos && Number.isFinite(rawPos.x) && Number.isFinite(rawPos.y)) {
    return { x: Math.trunc(rawPos.x), y: Math.trunc(rawPos.y) };
  }
  return undefined;
}

/** @param {any} engine @param {any} src @param {{ width: number, height: number }} surface @returns {any | null} */
function extractQteEngineSnapshot(engine, src, surface) {
  if (!Number.isFinite(engine.state) || engine.state === -1) return null;
  const elements = Array.isArray(engine.elements) ? engine.elements : [];
  const el = elements.find((e) => e && e.state === 1) ?? elements[0] ?? {};
  const isTimer = engine.state === 0 || engine.state === 1;
  const rawGauge = Number.isFinite(el.gauge) ? (((el.gauge & 0xffff) ^ 0x8000) - 0x8000) : 0;
  const progress = isTimer ? Math.max(0, Math.min(1, rawGauge / 288)) : 0;
  const targetPos = {
    x: Number.isFinite(el.cx) ? Math.trunc(el.cx) : Math.trunc(surface.width / 2),
    y: Number.isFinite(el.cy) ? Math.trunc(el.cy) : Math.trunc(surface.height / 2),
  };
  return {
    qteStateByte: Math.trunc(engine.state),
    elementState: Number.isInteger(el.state) ? el.state : 0,
    direction: Number.isInteger(el.dir) ? el.dir : 0,
    targetPos,
    targetKey: `${targetPos.x},${targetPos.y}`,
    progress,
    dimAlpha: firstFiniteVal([src.dimAlpha]) ?? 0.6,
  };
}

/** @param {any} args @param {{ width: number, height: number }} surface @returns {any | null} */
function extractQteSnapshot(args, surface) {
  const src = args && typeof args === 'object' ? args : {};
  const engine = src.qteEngine ?? src.engine ?? null;
  if (engine) return extractQteEngineSnapshot(engine, src, surface);
  if (src.qteStateByte === -1 || src.mode === 'idle') return null;
  const targetPos = normalizeQteTargetPos(src.targetPos);
  return {
    mode: typeof src.mode === 'string' ? src.mode : undefined,
    qteStateByte: firstFiniteVal([src.qteStateByte]),
    elementState: firstFiniteVal([src.elementState]),
    timerStart: firstFiniteVal([src.timerStart]),
    ringScale: firstFiniteVal([src.ringScale]),
    progress: firstFiniteVal([src.progress]),
    direction: firstFiniteVal([src.direction]),
    dimAlpha: firstFiniteVal([src.dimAlpha]),
    holding: firstBoolVal([src.holding]),
    targetPos,
    targetKey: targetPos ? `${targetPos.x},${targetPos.y}` : '',
  };
}

/** @param {any} bridgeCtx @param {any} qteFactory @param {any} args @returns {boolean} */
function mountOrUpdateQte(bridgeCtx, qteFactory, args) {
  if (!args || args.active === false) {
    bridgeCtx.unmountScreen('qte');
    return false;
  }
  const next = extractQteSnapshot(args, bridgeCtx.surface);
  if (!next) {
    bridgeCtx.unmountScreen('qte');
    return false;
  }
  // QTE owns Form 1 while active; release HUD Form 1 first to avoid slot collision.
  bridgeCtx.unmountScreen('hud');
  const existing = bridgeCtx.entries.get('qte');
  if (!existing) {
    const resolved1 = args.parsedForm ?? bridgeCtx.parseForm?.(HUD_FORM_ID) ?? null;
    if (!resolved1 || typeof qteFactory !== 'function') return false;
    const initOpts = {
      ...pickDefinedOpts(next, [...QTE_SCALAR_KEYS, 'targetPos'], bridgeCtx.surface),
      active: true,
    };
    const adapter = qteFactory(resolved1, initOpts);
    bridgeCtx.entries.set('qte', { formId: HUD_FORM_ID, ...next, adapter });
    bridgeCtx.cflUi?.showForm?.(adapter.form);
    warmSpriteSets(bridgeCtx.artMount, QTE_REQUIRED_SETS);
    return true;
  }
  const patch = buildChangedPatch(existing, next, QTE_SCALAR_KEYS) ?? {};
  if (next.targetPos && next.targetKey !== existing.targetKey) patch.targetPos = next.targetPos;
  if (Object.keys(patch).length > 0) {
    existing.adapter.setState(patch);
    copyDefinedFields(existing, next, QTE_SCALAR_KEYS);
    if (next.targetPos) {
      existing.targetPos = next.targetPos;
      existing.targetKey = next.targetKey;
    }
  }
  bridgeCtx.ensureMounted(existing.adapter.form);
  return true;
}

/** @param {any} bridgeCtx @param {any} qteFactory @param {any} ctx2d @param {any} state @param {any} assets @param {any} opts @returns {number} */
function paintQteFrame(bridgeCtx, qteFactory, ctx2d, state, assets, opts) {
  if (!state || state.active === false) {
    bridgeCtx.unmountScreen('qte');
    return 0;
  }
  if (!ctx2d) return 0;
  const synced = mountOrUpdateQte(bridgeCtx, qteFactory, {
    ...state, active: true, parsedForm: opts?.parsedForm ?? state.parsedForm,
  });
  const entry = synced ? bridgeCtx.entries.get('qte') : null;
  if (!entry) return -1;
  warmSpriteSets(assets, QTE_REQUIRED_SETS);
  return Math.max(1, drawFormWithTrace(ctx2d, entry.adapter.form, assets, bridgeCtx.emitOp));
}

/** @param {any} args @returns {any | null} */
function resolveMinigameMeta(args) {
  if (Number.isInteger(args?.formId) && args.formId in MINIGAME_META_BY_FORM) {
    return MINIGAME_META_BY_FORM[/** @type {keyof typeof MINIGAME_META_BY_FORM} */ (args.formId)];
  }
  const rawKind = typeof args?.kind === 'string' ? args.kind.trim().toLowerCase() : '';
  const formId = rawKind in MINIGAME_FORM_BY_KIND ? MINIGAME_FORM_BY_KIND[rawKind] : null;
  return formId !== null
    ? MINIGAME_META_BY_FORM[/** @type {keyof typeof MINIGAME_META_BY_FORM} */ (formId)]
    : null;
}

// Numeric order follows ROP5_MONTAGE_STATE and ROP5_KEYPAD_STATE.
const MONTAGE_PHASE_BY_STATE = Object.freeze(['edit', 'intro', 'accept-ok', 'accept-cancel', 'testimony', 'open-fade', 'close-fade']);
const KEYPAD_PHASE_BY_STATE = Object.freeze(['play', 'success', 'fail', 'intro', 'exit']);
const SCRATCH_PHASE_BY_STATE = Object.freeze(['intro', 'play', 'complete', 'hold', 'exit']);

/** @param {number} formId @param {any} args @returns {Record<string, any>} */
export function extractMinigamePayload(formId, args) {
  const src = args?.state && typeof args.state === 'object' ? args.state : (args ?? {});
  if (formId === 36) return extractLockPickPayload(src, args);
  if (formId === 37) return extractJigsawPayload(src, args);
  if (formId === 38) return extractScratchPayload(src, args);
  if (formId === 39) return extractMontagePayload(src, args);
  if (formId === 40) return extractKeypadPayload(src, args);
  if (formId === 41) return extractRollPayload(src, args);
  return extractDialPayload(src, args);
}

/** @param {any} src @returns {number} */
function lockPickFadeAlpha(src) {
  if (src.kind !== 'lockpick') return src.alpha;
  // The lock pick draws before advancing its ten-point fade.
  if (src.opening || src.state === 4) return Math.max(0, src.alpha - 10) / 100;
  if (src.closing || src.state === 5) return Math.min(100, src.alpha + 10) / 100;
  return 0;
}

/** @param {any} src @param {any} args @returns {Record<string, any>} */
function extractLockPickPayload(src, args) {
  const out = pickDefinedOpts(src, [
    'phase', 'state', 'row', 'rowIndex', 'simDraws', 'activePin',
    'pickX', 'pickY', 'showHint', 'hintCut', 'pickCut', 'endCut', 'fadeAlpha', 'pressedPanel',
  ], null);
  delete out.surface;
  if (out.pins === undefined && Array.isArray(src.pins ?? src.cylinders)) out.pins = src.pins ?? src.cylinders;
  if (out.tension === undefined && Number.isFinite(src.tension ?? src.progress)) out.tension = src.tension ?? src.progress;
  if (out.fadeAlpha === undefined && Number.isFinite(src.alpha)) {
    out.fadeAlpha = lockPickFadeAlpha(src);
  }
  if (out.showHint === undefined && typeof src.hint === 'boolean') out.showHint = src.hint;
  if (out.hintCut === undefined && Number.isFinite(src.hintFrame)) out.hintCut = src.hintFrame;
  if (out.pickCut === undefined && Number.isFinite(src.clipFrame)) out.pickCut = src.clipFrame;
  if (out.endCut === undefined && Number.isFinite(src.clipFrame)) out.endCut = src.clipFrame;
  if (out.pressedPanel === undefined && (src.cancelPressed || args?.pressedPanel)) {
    out.pressedPanel = args?.pressedPanel ?? 'cancel';
  }
  return out;
}

/** @param {any} src @param {any} args @returns {Record<string, any>} */
function extractJigsawPayload(src, args) {
  const out = pickDefinedOpts(src, [
    'phase', 'state', 'cols', 'rows', 'pieces', 'selectedPiece', 'placedCount',
    'glow', 'fade', 'fadeColor', 'pressedPanel',
  ], null);
  delete out.surface;
  const pieceSet = firstFiniteVal([src.pieceSetNo, src.image, args?.pieceSetNo]);
  if (pieceSet !== undefined && pieceSet >= 0) out.pieceSetNo = Math.trunc(pieceSet);
  if (out.pressedPanel === undefined && (src.cancelPressed || args?.pressedPanel)) {
    out.pressedPanel = args?.pressedPanel ?? 'cancel';
  }
  return out;
}

/** @param {any} src @param {any} args @returns {Record<string, any>} */
function extractScratchPayload(src, args) {
  const out = pickDefinedOpts(src, [
    'phase', 'bgImgNo', 'fgImgNo', 'foreOffsets', 'maskCells', 'clearedRatio',
    'fade', 'fadeColor', 'pressedPanel',
  ], null);
  delete out.surface;
  if (out.phase === undefined && Number.isInteger(src.state) && SCRATCH_PHASE_BY_STATE[src.state]) {
    out.phase = SCRATCH_PHASE_BY_STATE[src.state];
  }
  const imgSet = firstFiniteVal([src.imgSet, src.imageSetId, src.imageId, args?.imgSet]);
  if (imgSet !== undefined && imgSet >= 0) out.imgSet = Math.trunc(imgSet);
  if (out.clearedRatio === undefined && Number.isFinite(src.avgRevealedPct)) {
    out.clearedRatio = Math.max(0, Math.min(1, src.avgRevealedPct / 100));
  }
  if (out.pressedPanel === undefined && (src.cancelPressed || args?.pressedPanel)) {
    out.pressedPanel = args?.pressedPanel ?? 'cancel';
  }
  return out;
}

/** @param {any} src @param {any} args @returns {Record<string, any>} */
function extractMontagePayload(src, args) {
  const out = pickDefinedOpts(src, [
    'phase', 'activeTab', 'partLabels', 'cancelLabel', 'okLabel', 'testimonyLabel',
    'testimonyTitle', 'testimonyBody', 'checkLabel', 'yesLabel', 'noLabel',
    'scrimAlpha', 'fadeAlpha', 'portraitSet', 'portrait', 'pressedPanel',
  ], null);
  delete out.surface;
  if (out.phase === undefined && Number.isInteger(src.state) && MONTAGE_PHASE_BY_STATE[src.state]) {
    out.phase = MONTAGE_PHASE_BY_STATE[src.state];
  }
  const geo = src.geometry;
  if (geo?.portrait) {
    out.portrait = geo.portrait;
    out.portraitSet = geo.portraitSet;
    out.partChangeFx = geo.change && src.partChangeFx?.active
      ? { ...geo.change, cutIdx: src.partChangeFx.cutIdx } : null;
    const text = geo.texts;
    if (text) {
      out.partLabels = text.parts;
      out.okLabel = text.ok;
      out.cancelLabel = text.cancel;
      out.testimonyLabel = text.testimony;
      out.testimonyTitle = text.title;
      out.testimonyBody = text.body;
      out.checkLabel = text.check;
    }
  }
  const sel = firstArrayVal([src.selections, src.picks, args?.selections]);
  if (sel) out.selections = [...sel];
  if (out.fadeAlpha === undefined && Number.isFinite(src.alpha)) out.fadeAlpha = src.alpha;
  if (out.pressedPanel === undefined) {
    const p = firstPresentVal([args?.pressedPanel, src.pressed, src.cancelPressed ? 'cancel' : null]);
    if (p !== undefined) out.pressedPanel = p;
  }
  return out;
}

/** @param {any} src @param {any} args @returns {Record<string, any>} */
function extractKeypadPayload(src, args) {
  const out = pickDefinedOpts(src, ['phase', 'fade', 'pressedKey', 'pressedPanel'], null);
  delete out.surface;
  if (out.phase === undefined && Number.isInteger(src.state) && KEYPAD_PHASE_BY_STATE[src.state]) {
    out.phase = KEYPAD_PHASE_BY_STATE[src.state];
  }
  if (src.digits !== undefined && typeof src.digits === 'string') out.digits = src.digits;
  else if (typeof src.entered === 'string') out.digits = src.entered;
  else if (Array.isArray(src.entered) && Number.isInteger(src.cursor)) {
    out.digits = String.fromCharCode(...src.entered.slice(0, src.cursor));
  }
  if (Array.isArray(src.digits) && Number.isInteger(src.frames)) {
    out.slotAges = src.digits.map((slot) => src.frames - slot.born);
  }
  const maxD = firstFiniteVal([src.maxDigits, src.len, args?.maxDigits]);
  if (maxD !== undefined && maxD > 0) out.maxDigits = Math.trunc(maxD);
  if (out.pressedKey === undefined && typeof src.pressed === 'string') out.pressedKey = src.pressed;
  return out;
}

/** @param {any} src @param {any} args @returns {Record<string, any>} */
function extractRollPayload(src, args) {
  const out = pickDefinedOpts(src, ['phase', 'open', 'wheelCount', 'fade', 'cancelled', 'pressedPanel'], null);
  delete out.surface;
  const digits = firstArrayVal([src.digits, Array.isArray(src.wheels) && typeof src.wheels[0] === 'number' ? src.wheels : null]);
  if (digits) out.wheels = [...digits];
  const modes = firstArrayVal([
    src.wheelModes,
    src.modes,
    Array.isArray(src.wheels) && src.wheels[0] && typeof src.wheels[0] === 'object'
      ? src.wheels.map((w) => w.mode) : null,
  ]);
  if (modes) out.wheelModes = [...modes];
  if (Array.isArray(src.wheels) && src.wheels.every((w) => Number.isInteger(w?.cut))) {
    out.wheelCuts = src.wheels.map((w) => w.cut);
  }
  if (out.fade === undefined && Number.isFinite(src.fore)) out.fade = src.fore;
  if (out.cancelled === undefined && src.result === 'cancel') out.cancelled = true;
  if (out.pressedPanel === undefined && (src.cancelPressed || args?.pressedPanel)) {
    out.pressedPanel = args?.pressedPanel ?? 'cancel';
  }
  return out;
}

/** @param {any} src @param {any} args @returns {Record<string, any>} */
function extractDialPayload(src, args) {
  const out = pickDefinedOpts(src, ['phase', 'angle', 'slotCount', 'stepIndex', 'fade', 'fadeColor', 'pressedPanel'], null);
  delete out.surface;
  const targetCode = firstArrayVal([src.targetCode, src.targets]);
  if (targetCode) out.targetCode = [...targetCode];
  const digits = firstArrayVal([src.digits, src.entered]);
  if (digits) out.digits = [...digits];
  if (Array.isArray(src.numberSprites)) {
    out.numberSprites = src.numberSprites.map(({ mode, digit, cut }) => ({ mode, digit, cut }));
    out.numberOffsetY = src.numberOffsetY ?? 0;
  }
  if (out.slotCount === undefined && Number.isInteger(src.count)) out.slotCount = src.count;
  if (out.stepIndex === undefined && Number.isInteger(src.index)) out.stepIndex = src.index;
  if (out.pressedPanel === undefined && (src.cancelPressed || args?.pressedPanel)) {
    out.pressedPanel = args?.pressedPanel ?? 'cancel';
  }
  return out;
}

/** @param {any} target @param {any} meta @param {Record<string, any>} payload @returns {void} */
function warmMinigameAssets(target, meta, payload) {
  if (!target) return;
  warmSpriteSets(target, meta.requiredSets);
  if (meta.requiredBitmaps) warmBitmapImages(target, meta.requiredBitmaps);
  if (meta.formId === 37 && Number.isInteger(payload.pieceSetNo) && payload.pieceSetNo >= 0) {
    warmSpriteSets(target, [payload.pieceSetNo]);
  }
  if (meta.formId === 38 && Number.isInteger(payload.imgSet) && payload.imgSet >= 0) {
    const bg = Number.isInteger(payload.bgImgNo) ? payload.bgImgNo : 0;
    const fg = Number.isInteger(payload.fgImgNo) ? payload.fgImgNo : 2;
    warmBitmapImages(target, [[payload.imgSet, bg], [payload.imgSet, fg], [payload.imgSet, fg + 1]]);
  }
  if (meta.formId === 39 && Number.isInteger(payload.portraitSet) && payload.portraitSet >= 0) {
    warmSpriteSets(target, [payload.portraitSet]);
  }
}

/** @param {any} payload @returns {string} */
function minigamePayloadKey(payload) {
  try { return JSON.stringify(payload); } catch { return ''; }
}

/** @param {any} bridgeCtx @param {any} mgFactories @param {any} args @returns {boolean} */
function mountOrUpdateMinigame(bridgeCtx, mgFactories, args) {
  if (!args || !args.active) {
    bridgeCtx.unmountScreen('minigame');
    return false;
  }
  const meta = resolveMinigameMeta(args);
  if (!meta) {
    bridgeCtx.unmountScreen('minigame');
    return false;
  }
  const payload = extractMinigamePayload(meta.formId, args);
  const payloadKey = minigamePayloadKey(payload);
  const existing = bridgeCtx.entries.get('minigame');
  if (!existing || existing.formId !== meta.formId) {
    const resolved = args.parsedForm ?? bridgeCtx.parseForm?.(meta.formId) ?? null;
    const factory = mgFactories[meta.factoryKey];
    if (!resolved || typeof factory !== 'function') {
      bridgeCtx.unmountScreen('minigame');
      return false;
    }
    bridgeCtx.unmountScreen('minigame');
    const adapter = factory(resolved, { surface: bridgeCtx.surface, ...payload });
    bridgeCtx.entries.set('minigame', { formId: meta.formId, meta, payload, payloadKey, adapter });
    bridgeCtx.cflUi?.showForm?.(adapter.form);
    warmMinigameAssets(bridgeCtx.artMount, meta, payload);
    return true;
  }
  if (payloadKey !== existing.payloadKey) {
    existing.adapter.setState(payload);
    if ('pressedPanel' in payload && typeof existing.adapter.setPressedPanel === 'function') {
      existing.adapter.setPressedPanel(payload.pressedPanel ?? null);
    }
    existing.payload = payload;
    existing.payloadKey = payloadKey;
    warmMinigameAssets(bridgeCtx.artMount, meta, payload);
  }
  bridgeCtx.ensureMounted(existing.adapter.form);
  return true;
}

/** @param {any} bridgeCtx @param {any} mgFactories @param {any} ctx2d @param {any} state @param {any} assets @param {any} opts @returns {number} */
function paintMinigameFrame(bridgeCtx, mgFactories, ctx2d, state, assets, opts) {
  if (!state || state.active === false) {
    bridgeCtx.unmountScreen('minigame');
    return 0;
  }
  if (!ctx2d) return 0;
  const synced = mountOrUpdateMinigame(bridgeCtx, mgFactories, {
    ...state, active: true, parsedForm: opts?.parsedForm ?? state.parsedForm,
  });
  const entry = synced ? bridgeCtx.entries.get('minigame') : null;
  if (!entry) return -1;
  warmMinigameAssets(assets, entry.meta, entry.payload);
  return Math.max(1, drawFormWithTrace(ctx2d, entry.adapter.form, assets, bridgeCtx.emitOp));
}

/**
 * Create a per-session live `cfl-ui` cutover bridge for Title (53/54),
 * Episode Intro (44), RouteMap (43), Options (14), GameMenu (4), SystemMenu
 * (13), Modal Popups (8/59), ItemInfoPopup (28/29), Extra (48–52), Collection
 * (12/15/55/56/57/58), HUD (1), Talk (2/6/7/25), Select (18/19), Inventory
 * (3), BackLog (9), MapName (26), BigGoal Banner (27), WorldMap (35), Inquiry
 * (31), Insight (22), Subs (34), QTE (1), Minigames (36–42), and StaffRoll (72).
 * @param {{
 *   cflUi: any,
 *   factories: any,
 *   ingameFactories?: any,
 *   minigameFactories?: any,
 *   designSurface?: { width: number, height: number },
 *   artMount?: any,
 *   emitTrace?: ((event: any) => void) | null,
 *   parseForm?: ((formId: number) => any) | null,
 * }} args
 * @returns {any}
 */
export function createRoP5CflUiBridge({
  cflUi,
  factories,
  ingameFactories = null,
  minigameFactories = undefined,
  designSurface,
  artMount = null,
  emitTrace = null,
  parseForm = null,
} = /** @type {any} */ ({})) {
  const surface = normalizeSurface(designSurface);
  const hudFactory = resolveIngameFactory(ingameFactories, factories, 'hud');
  const talkFactory = resolveIngameFactory(ingameFactories, factories, 'talk');
  const selectFactory = resolveIngameFactory(ingameFactories, factories, 'select');
  const invenFactory = resolveIngameFactory(ingameFactories, factories, 'inven');
  const backLogFactory = resolveIngameFactory(ingameFactories, factories, 'backLog');
  const staffRollFactory = resolveIngameFactory(ingameFactories, factories, 'staffRoll');
  const qteFactory = resolveMinigameFactory(minigameFactories, ingameFactories, factories, 'qte');
  const mgFactories = {
    lockPick: resolveMinigameFactory(minigameFactories, ingameFactories, factories, 'lockPick'),
    jigsaw: resolveMinigameFactory(minigameFactories, ingameFactories, factories, 'jigsaw'),
    scratch: resolveMinigameFactory(minigameFactories, ingameFactories, factories, 'scratch'),
    montage: resolveMinigameFactory(minigameFactories, ingameFactories, factories, 'montage'),
    keypad: resolveMinigameFactory(minigameFactories, ingameFactories, factories, 'keypad'),
    roll: resolveMinigameFactory(minigameFactories, ingameFactories, factories, 'roll'),
    dial: resolveMinigameFactory(minigameFactories, ingameFactories, factories, 'dial'),
  };
  const specs = buildWave45Specs(ingameFactories, factories);
  /** @type {Map<string, any>} */
  const entries = new Map();
  const emitOp = typeof emitTrace === 'function' ? (op) => emitTrace({ kind: 'cflUiDrawOp', op }) : null;

  /** @param {string} screen @returns {void} */
  const unmountScreen = (screen) => {
    const entry = entries.get(screen);
    if (!entry) return;
    entries.delete(screen);
    cflUi?.closeForm?.(entry.adapter.form);
  };

  /** @param {any} form @returns {void} */
  const ensureMounted = (form) => {
    if (!cflUi || !form || cflUi.getForm?.(form.formId) === form) return;
    cflUi.showForm?.(form);
  };

  const bridgeCtx = { cflUi, surface, artMount, emitOp, parseForm, entries, unmountScreen, ensureMounted };
  const { syncRouter, paintRouterFrame } = createBridgeRouterOps(bridgeCtx, factories, specs);

  /** @param {any} form @returns {boolean} */
  const ownsForm = (form) => {
    if (!form) return false;
    for (const entry of entries.values()) {
      if (entry.adapter.form === form) return true;
    }
    return false;
  };

  return {
    syncTitle: (args = {}) => mountOrUpdateTitle(bridgeCtx, factories, args),
    syncIntro: (args = {}) => mountOrUpdateIntro(bridgeCtx, factories, args),
    syncRouter,
    syncHud: (args = {}) => mountOrUpdateHud(bridgeCtx, hudFactory, args),
    syncTalk: (args = {}) => mountOrUpdateTalk(bridgeCtx, talkFactory, args),
    syncSelect: (args = {}) => mountOrUpdateSelect(bridgeCtx, selectFactory, args),
    syncInven: (args = {}) => mountOrUpdateInven(bridgeCtx, invenFactory, args),
    syncBackLog: (args = {}) => mountOrUpdateBackLog(bridgeCtx, backLogFactory, args),
    syncMapName: (args = {}) => mountOrUpdateMapName(bridgeCtx, specs.mapName, args),
    syncGoalBanner: (args = {}) => mountOrUpdateGoalBanner(bridgeCtx, specs.goalBanner, args),
    syncItemInfoPopup: (args = {}) => mountOrUpdateItemInfoDirect(bridgeCtx, specs.itemInfo, args),
    syncStaffRoll: (args = {}) => mountOrUpdateStaffRoll(bridgeCtx, staffRollFactory, args),
    syncQte: (args = {}) => mountOrUpdateQte(bridgeCtx, qteFactory, args),
    syncMinigame: (args = {}) => mountOrUpdateMinigame(bridgeCtx, mgFactories, args),
    tick: (spriteSetLookup) => Boolean(cflUi && cflUi.visibleForms().length > 0 && cflUi.tick(spriteSetLookup)),
    paintTitle: (ctx2d, assets) => paintSurfaceEntry(
      bridgeCtx, 'title', ctx2d, assets, (entry) => TITLE_SETS_BY_FORM[entry.formId] ?? TITLE_SETS_BY_FORM[53],
    ),
    paintIntro: (ctx2d, assets) => paintSurfaceEntry(
      bridgeCtx, 'intro', ctx2d, assets, (entry) => rop5IntroRequiredSets(entry.adapter.getState?.() ?? entry),
    ),
    paintRouterFrame,
    paintHud: (ctx2d, state, assets, opts = {}) => paintHudFrame(bridgeCtx, hudFactory, ctx2d, state, assets, opts),
    paintTalk: (ctx2d, state, assets, opts = {}) => paintTalkFrame(bridgeCtx, talkFactory, ctx2d, state, assets, opts),
    paintSelect: (ctx2d, state, assets, opts = {}) => paintSelectFrame(bridgeCtx, selectFactory, ctx2d, state, assets, opts),
    paintInven: (ctx2d, model, assets, opts = {}) => paintInvenFrame(bridgeCtx, invenFactory, ctx2d, model, assets, opts),
    paintBackLog: (ctx2d, view, assets, opts = {}) => paintBackLogFrame(bridgeCtx, backLogFactory, ctx2d, view, assets, opts),
    paintMapName: (ctx2d, banner, assets, opts = {}) => paintMapNameFrame(bridgeCtx, specs.mapName, ctx2d, banner, assets, opts),
    paintGoalBanner: (ctx2d, banner, assets, opts = {}) => paintGoalBannerFrame(bridgeCtx, specs.goalBanner, ctx2d, banner, assets, opts),
    paintItemInfoPopup: (ctx2d, state, assets, opts = {}) => paintItemInfoDirect(bridgeCtx, specs.itemInfo, ctx2d, state, assets, opts),
    paintStaffRoll: (ctx2d, state, assets) => paintStaffRollFrame(bridgeCtx, staffRollFactory, ctx2d, state, assets),
    paintQte: (ctx2d, state, assets, opts = {}) => paintQteFrame(bridgeCtx, qteFactory, ctx2d, state, assets, opts),
    paintMinigame: (ctx2d, state, assets, opts = {}) => paintMinigameFrame(bridgeCtx, mgFactories, ctx2d, state, assets, opts),
    ownsForm,
    dispose: () => { for (const screen of [...entries.keys()]) unmountScreen(screen); },
  };
}
