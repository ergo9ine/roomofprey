// @ts-check
/**
 * Native minigame constants (minigames-native-contract.md).
 * Browser-safe: no DOM/Audio/Buffer/process/fs.
 */

import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';
import { ROP1_MINIGAME_IDS } from '../../../../platform/classic/hud-descriptors.js';

export const MINIGAME_IDS = ROP1_MINIGAME_IDS;

/** Popup states: 0 instructions, -1 interaction, 2 success, 3 failure. */
export const POPUP_INSTRUCTIONS = 0;
export const POPUP_INTERACTION = -1;
export const POPUP_SUCCESS = 2;
export const POPUP_FAILURE = 3;

export const SESSION_VERSION = 1;

/** Success table MINIGAME_SUC_SWITCH VA 0x6e6a4; ID3's 107 is native too. */
export const SUCCESS_FLAGS = Object.freeze([104, 105, 106, 107, 108, 109, 109]);

/** Origin maps reloaded on exit (native ExitMiniGame loads _curMapNum). */
/** @type {Readonly<Record<number, number>>} */
export const ORIGIN_MAPS = Object.freeze({
  0: 17,
  1: 19,
  2: 20,
  3: 22,
  4: 22,
  5: 25,
  6: 25,
});

/** Original t/_T_M_TOUCH strings (VFS record 473, 20 linked entries).
 *  Approved ROP1-B318 (S20-04): the APK MiniGame_DrawPopUp 0x5390c serves
 *  entries 8, 9 ('블럭') and 18 ('도어락') verbatim; the port serves the
 *  standard '블록' / '도어록' for those indices only (popup layout keeps
 *  its rows at width 85).
 *  Approved ROP1-B319 (S20-05): the same join serves entry 16 verbatim
 *  ('세자리'); the port serves '세 자리'. */
export const INSTRUCTION_TEXTS = Object.freeze([
  '약한 벽을 망치로 부수고 탈출하라',
  '화면터치:이동,부수기',
  '문을 발견했다',
  '',
  '뜨거운 김을 쐬어 숨겨진 문자들을 찾아라',
  '화면터치:이동,김쐬기',
  '의문의 문자를 얻었다',
  '',
  '흩어진 블록을 순서대로 배열하라',
  '화면터치:블록이동;확인:완료',
  '배경 완성',
  '배열 실패',
  '문장 안에 숨겨진 힌트를 찾아라',
  '네모선택:커서바꿈;화면터치:슬레이트이동',
  '',
  '',
  '세 자리 숫자로 된 암호를 입력하라',
  '화살표터치:번호변경;숫자터치:선택;확인:완료',
  '도어록 해제',
  '입력 실패',
]);

/** Approved t/_T_M_TOUCH entries served differently from the VFS record. */
/** @type {Readonly<Record<number, { corrected: string, approved: string }>>} */
export const APPROVED_POPUP_TEXT_OVERRIDES = Object.freeze({
  8: Object.freeze({ corrected: '흩어진 블록을 순서대로 배열하라', approved: 'ROP1-B318' }),
  9: Object.freeze({ corrected: '화면터치:블록이동;확인:완료', approved: 'ROP1-B318' }),
  16: Object.freeze({ corrected: '세 자리 숫자로 된 암호를 입력하라', approved: 'ROP1-B319' }),
  18: Object.freeze({ corrected: '도어록 해제', approved: 'ROP1-B318' }),
});

/**
 * Native t/_T_M_TOUCH rows (MiniGame_DrawPopUp 0x5390c) for the entries the
 * approved overrides replace. `'strict-original'` serves these verbatim.
 */
/** @type {Readonly<Record<number, string>>} */
const NATIVE_POPUP_TEXTS = Object.freeze({
  8: '흩어진 블럭을 순서대로 배열하라',
  9: '화면터치:블럭이동;확인:완료',
  16: '세자리 숫자로 된 암호를 입력하라',
  18: '도어락 해제',
});

/**
 * Policy-aware popup row lookup (`textId` is the linked-text index, not the
 * minigame id). The exported INSTRUCTION_TEXTS table keeps the approved
 * corrected rows for audits/tests; only this resolver switches them.
 * @param {number} textId
 * @param {any} [policy]
 * @returns {string}
 */
export function popupTextFor(textId, policy = null) {
  const patchedText = INSTRUCTION_TEXTS[textId];
  const override = APPROVED_POPUP_TEXT_OVERRIDES[textId];
  if (!override) return patchedText;
  const effectivePolicy = /** @type {any} */ (policy ?? getActivePatchPolicy());
  if (!effectivePolicy.isEnabled(override.approved)) {
    return NATIVE_POPUP_TEXTS[textId] ?? patchedText;
  }
  effectivePolicy.patchFired({
    id: override.approved,
    site: 'minigame.popupText',
    detail: Object.freeze({ textId }),
  });
  return patchedText;
}

/** Base text index for MiniGame_DrawPopUp: id*4 for 0..4, 16 for 5/6. @param {number} id */
export function textBaseFor(id) {
  validateId(id);
  return id <= 4 ? id * 4 : 16;
}

/** @param {number} id @param {any} [policy] @returns {string} */
export function instructionFor(id, policy = null) {
  return popupTextFor(textBaseFor(id), policy);
}
/** @param {number} id @param {any} [policy] @returns {string} */
export function controlTextFor(id, policy = null) {
  return popupTextFor(textBaseFor(id) + 1, policy);
}
/** @param {number} id @param {any} [policy] @returns {string} */
export function successTextFor(id, policy = null) {
  return popupTextFor(textBaseFor(id) + 2, policy);
}
/** @param {number} id @param {any} [policy] @returns {string} */
export function failureTextFor(id, policy = null) {
  return popupTextFor(textBaseFor(id) + 3, policy);
}

// ID0 wall breaking: BREAK_CNT [4,9,14], ORDER_DRAW, cap 15.
export const BREAK_THRESHOLDS = Object.freeze([4, 9, 14]);
export const BREAK_CAP = 15;
export const BREAK_ORDER_DRAW = Object.freeze([1, 0, 2, 3, 5, 4]);
export const BREAK_REGION_COUNT = 6;

/** @param {number} count */
export function breakMotion(count) {
  if (count <= 4) return 1;
  if (count <= 9) return 2;
  if (count <= 14) return 3;
  return 4;
}

// ID1 steam: DRY_RELEASE_TIME, DRY_CHECK_IDX, heat cap, hold gate, delays.
export const DRY_RELEASE_TIME = Object.freeze([0, 500, 1000, 1500, 4000]);
export const DRY_CHECK_IDX = Object.freeze([0, 1, 2, 5]);
export const DRY_REGION_COUNT = 6;
export const DRY_HEAT_CAP = 4000;
export const DRY_HOLD_GATE_MS = 400;
export const DRY_DELAY_HOT_MS = 10000;
export const DRY_DELAY_WARM_MS = 3000;

/** @param {number} heatMs */
export function dryMotion(heatMs) {
  if (heatMs < 500) return 0;
  if (heatMs < 1000) return 1;
  if (heatMs < 1500) return 2;
  return 3;
}
/** Render-derived stage byte (motion - 1); win checks stage 2 (heat>=1500). @param {number} heatMs */
export function dryStage(heatMs) {
  return dryMotion(heatMs) - 1;
}

// ID2 sliding: exact initial board, goal, 22-move audit trace.
export const PUZ_INITIAL = Object.freeze([6, 0, 5, 1, 4, 2, 3, 7, 99]);
export const PUZ_GOAL = Object.freeze([0, 1, 2, 3, 4, 5, 6, 7, 99]);
export const PUZ_EMPTY = 99;
export const PUZ_SOLUTION_TRACE = Object.freeze(
  [7, 6, 3, 0, 1, 4, 5, 2, 1, 4, 7, 6, 3, 4, 7, 8, 5, 2, 1, 4, 5, 8],
);

// ID3 slate: fallback limits from i/_IMG_M_3 (base 120x146, pieces 43x24, 51x49, 97x94).
// Approved ROP1-B44 (S14-02): the APK subtracts piece width from base height for slate y-limits; the port subtracts piece height.
export const SLATE_LIMITS_FALLBACK = Object.freeze([
  Object.freeze({ x: 77, y: 122 }),
  Object.freeze({ x: 69, y: 97 }),
  Object.freeze({ x: 23, y: 52 }),
]);
export const SLATE_BASE_W = 120;
export const SLATE_BASE_H = 146;

/**
 * Native fallback limits: y = baseH - pieceW. The approved table above keeps
 * y = baseH - pieceH (x stays baseW - pieceW, so pieceW = baseW - x).
 */
const NATIVE_SLATE_LIMITS_FALLBACK = Object.freeze(SLATE_LIMITS_FALLBACK.map((limit) => Object.freeze({
  x: limit.x,
  y: SLATE_BASE_H - (SLATE_BASE_W - limit.x),
})));

/**
 * Policy-aware ID3 fallback limits for callers that have no asset dimensions.
 * `'strict-original'` returns the native width-based y limits; the exported
 * SLATE_LIMITS_FALLBACK constant stays the approved (height-based) table.
 */
/** @param {any} [policy] */
export function slateLimitsFallback(policy = null) {
  const effectivePolicy = /** @type {any} */ (policy ?? getActivePatchPolicy());
  if (effectivePolicy.isEnabled('ROP1-B44')) {
    effectivePolicy.patchFired({
      id: 'ROP1-B44',
      site: 'minigame.slateLimitsFallback',
      detail: null,
    });
    return SLATE_LIMITS_FALLBACK.map((limit) => ({ x: limit.x, y: limit.y }));
  }
  return NATIVE_SLATE_LIMITS_FALLBACK.map((limit) => ({ x: limit.x, y: limit.y }));
}
export const SLATE_HOLD_MS = 500;

// ID4/5/6 lock answers (bytes are reversed native order 09 03 01 etc).
/** @type {Readonly<Record<number, readonly number[]>>} */
export const LOCK_ANSWERS = Object.freeze({
  4: Object.freeze([9, 3, 1]),
  5: Object.freeze([4, 8, 6]),
  6: Object.freeze([4, 1, 5]),
});

/** @param {number} id @returns {number} */
export function validateId(id) {
  if (!Number.isInteger(id) || id < 0 || id > 6) {
    throw new RangeError(`minigame: id must be 0..6, got ${id}`);
  }
  return id;
}

/**
 * Native success flag granted on a CONFIRMED success, or null when no flag
 * is granted (failure/return/timeout always). The ID3 entry is the native
 * table value 107 (@0x6e6a4) like every other id; the slate's own logic has
 * no success path, so this is only reached by an explicit success result.
 * Host/core must validate against this ID mapping, never trust external
 * flag writes.
 */
/** @param {number} id @param {string} outcome */
export function successFlagFor(id, outcome) {
  validateId(id);
  if (outcome !== 'success') return null;
  return SUCCESS_FLAGS[id];
}
