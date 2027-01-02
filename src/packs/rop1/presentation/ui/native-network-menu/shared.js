// @ts-check

export const LOGICAL_WIDTH = 240;

export const LOGICAL_HEIGHT = 400;

/** Title-menu base Y (screenCenterY 200 - 0x33). */
export const NETWORK_BASE_Y = 149;

export const NETWORK_CENTER_X = 120;

/** In-game base Y (screenCenterY 200 - 0x55), independent of page. */
export const NETWORK_IN_GAME_BASE_Y = 115;

export const NETWORK_NONZERO_BASE_Y = NETWORK_IN_GAME_BASE_Y; // legacy export

export const NETWORK_MESSAGE_OFFSET = 0x0a;

export const NETWORK_OPTION_OFFSET = 0x4d;

export const NETWORK_UNDERLINE_OFFSET = 0x5a;

/** NetMenu_Render 0x58808..0x58818 branches on _bInGame; title is 149. */
export function networkBaseYForPack(/** @type {any} */ netState, /** @type {any} */ packId = 1, /** @type {any} */ inGame = false) {
  if (!Number.isInteger(netState) || netState < 0) {
    throw new RangeError(`native-network-menu: invalid state ${String(netState)}`);
  }
  return packId === 1 && inGame ? NETWORK_IN_GAME_BASE_Y : NETWORK_BASE_Y;
}

export function networkMessageYForPack(/** @type {any} */ netState, /** @type {any} */ packId = 1, /** @type {any} */ inGame = false) {
  return networkBaseYForPack(netState, packId, inGame) + NETWORK_MESSAGE_OFFSET;
}

export function networkOptionYForPack(/** @type {any} */ netState, /** @type {any} */ packId = 1, /** @type {any} */ inGame = false) {
  return networkBaseYForPack(netState, packId, inGame) + NETWORK_OPTION_OFFSET;
}

export function networkUnderlineYForPack(/** @type {any} */ netState, /** @type {any} */ packId = 1, /** @type {any} */ inGame = false) {
  return networkBaseYForPack(netState, packId, inGame) + NETWORK_UNDERLINE_OFFSET;
}

export function networkOptionRectsForPack(/** @type {any} */ netState, /** @type {any} */ packId = 1, /** @type {any} */ inGame = false) {
  const y = networkOptionYForPack(netState, packId, inGame);
  return Object.freeze([
    Object.freeze([65, y, 55, 25]),
    Object.freeze([120, y, 55, 25]),
  ]);
}

/** Pack-1 confirm option row Y (baseY + 0x4d). */
export const NETWORK_OPTION_Y = NETWORK_BASE_Y + NETWORK_OPTION_OFFSET;

// Approved ROP1-B136 (S08-01): the APK's MainFrame_isPointInZone 0x4db3c includes both upper edges; Pack 1 uses strict upper bounds (x < rx + w, y < ry + h), so the shared x=120 edge belongs to option 1 (No).
/** Pack-1 confirm touch rectangles ([x,y,w,h], strict upper bounds per Approved ROP1-B136). */
export const NETWORK_OPTION_RECTS = Object.freeze([
  Object.freeze([65, NETWORK_OPTION_Y, 55, 25]),
  Object.freeze([120, NETWORK_OPTION_Y, 55, 25]),
]);

/** Accessible option label anchors (p/RMGM[3] underline geometry). */
export const NETWORK_OPTION_LABEL_X = Object.freeze([90, 150]);

export const NETWORK_OPTION_LABEL_Y = NETWORK_OPTION_Y;

export const NETWORK_UNDERLINE_Y = NETWORK_BASE_Y + NETWORK_UNDERLINE_OFFSET;

export const NETWORK_UNDERLINE_ANCHOR = 0x11;

export const NETWORK_UNDERLINE_CHILD = 3;

/** Original centered text geometry (states 0/1/2). */
export const NETWORK_TEXT_WIDTH = 124;

export const NETWORK_RECORD_POS = Object.freeze({ x: 120, y: 159 });

export const NETWORK_MESSAGE_POS = Object.freeze({ x: 120, y: NETWORK_BASE_Y + NETWORK_MESSAGE_OFFSET });

export const NETWORK_ELIGIBILITY_POS = Object.freeze({ x: 120, y: 189 });

export const NETWORK_SINGLE_OK_POS = Object.freeze({ x: 120, y: 261 });

// Approved ROP1-B136 (S08-01): MainFrame_checkPointCancel 0x4dc94 is inclusive in the APK; Pack 1 uses strict upper bounds (188..237 x 368..397).
/** Legacy/browser cancel hit target; Pack-1 state 0 bypasses it. */
export const NETWORK_CANCEL_RECT = Object.freeze([188, 368, 50, 30]);

/** Full-frame any-point OK surface for state 0 (canvas only). */
export const NETWORK_STATE0_SURFACE = Object.freeze([0, 0, 240, 400]);

/** Main selection retained on return (original row 3: 순위보기). */
export const NETWORK_RETURN_SELECTION = 3;

/** Original BGM id restored on return. */
export const NETWORK_RETURN_BGM = 8;

/** Original rank-use network type (proves retry is state 2, not 12). */
export const NETWORK_RANK_USE_TYPE = 1;

/** Truthful default browser explanation (adapter text, NOT a bank id). */
export const DEFAULT_OFFLINE_EXPLANATION =
  '원본 순위 서버 연결은 이 웹앱에서 지원하지 않습니다. 요청을 보내지 않았습니다.';

/** Explicit local exit instruction (never claims the tab was closed). */
export const EXIT_INSTRUCTION =
  '브라우저 탭은 그대로 열려 있습니다. 탭을 닫으면 플레이가 종료됩니다.';

export const EXIT_RETURN_LABEL = '돌아가기';

// Approved ROP1-B136 (S08-01): the APK's MainFrame_isPointInZone 0x4db3c includes x=rx+w and y=ry+h; Pack 1 uses strict upper bounds (x < rx + w, y < ry + h).
/** Point-in-rect test (strict upper bounds for Pack 1 per Approved ROP1-B136). */
export function pointInRect(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ rect, /** @type {any} */ packId = 1) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const [rx, ry, w, h] = rect;
  if (packId !== 1) return x >= rx && x <= rx + w && y >= ry && y <= ry + h;
  return x >= rx && x < rx + w && y >= ry && y < ry + h;
}

/** True when (x,y) lies outside the 240x400 canvas (page margins). */
export function isOutsideCanvas(/** @type {any} */ x, /** @type {any} */ y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return true;
  return x < 0 || x > LOGICAL_WIDTH || y < 0 || y > LOGICAL_HEIGHT;
}

/** Underline anchor X for the selected confirm option (90+60*sel). */
export function optionUnderlineX(/** @type {any} */ sel) {
  if (sel !== 0 && sel !== 1) throw new RangeError(`native-network-menu: option ${String(sel)} must be 0 or 1`);
  return 90 + 60 * sel;
}

// Approved ROP1-B136 (S08-01): MainFrame_checkPointSelectTwo 0x4dda0 gives x=120 to Yes in the APK; strict upper bounds give shared x=120 to No.
/** Confirm option id at a logical point, or null (first rect wins). */
export function optionIdAtPoint(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ rects = NETWORK_OPTION_RECTS, /** @type {any} */ packId = 1) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  for (let i = 0; i < rects.length; i++) {
    if (pointInRect(x, y, rects[i], packId)) return i;
  }
  return null;
}
