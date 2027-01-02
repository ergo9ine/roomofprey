// @ts-check

/** Pure network-menu plan builder (pages, consent, clear-time text). */

import { directionParts } from '../../../../../resources/sprites.js';
import {
  formatClearTime,
  PACK1_NATIVE_MAX_RANK_SECONDS,
} from '../../../../../platform/classic/profile.js';
import {
  NETWORK_ELIGIBILITY_POS,
  NETWORK_OPTION_LABEL_X,
  NETWORK_RECORD_POS,
  NETWORK_SINGLE_OK_POS,
  NETWORK_TEXT_WIDTH,
  NETWORK_UNDERLINE_ANCHOR,
  NETWORK_UNDERLINE_CHILD,
  networkMessageYForPack,
  networkBaseYForPack,
  networkOptionRectsForPack,
  networkOptionYForPack,
  networkUnderlineYForPack,
  optionUnderlineX,
  PAINT_STARTED_AT,
} from '../../ui/native-network-menu.js';
import { getActivePatchPolicy } from '../../../../../platform/contracts/patch-policy.js';
import { NOTEBOOK, HEADING, COLOR_RECORD_BLUE, COLOR_BODY_GRAY } from './shared.js';

/**
 * @param {any} sprites
 * @returns {any}
 */
function requireRcno(sprites) {
  const entry = sprites?.rcno;
  if (!entry || typeof entry !== 'object' || !entry.parsed) {
    throw new Error('native-network-render: sprite entry s/RCNO required');
  }
  return entry;
}


/**
 * @param {any} textId
 * @param {any} text
 * @param {any} x
 * @param {any} y
 * @param {any} color
 * @returns {any}
 */
function textOp(textId, text, x, y, color) {
  if (typeof text !== 'string' || text.length === 0) {
    throw new TypeError(`native-network-render: text ${textId} must be a non-empty string`);
  }
  return Object.freeze({
    op: 'text', textId, text, x, y, width: NETWORK_TEXT_WIDTH, color, align: 'center',
  });
}

/**
 * @param {any} state
 * @returns {any}
 */
function planHeader(state) {
  if (!state || state.kind !== 'network-menu' || !state.owner || typeof state.owner !== 'object') {
    throw new TypeError('native-network-render: plans require a network-menu state with an opaque owner identity');
  }
  if (!Number.isInteger(state.revision) || !Number.isInteger(state.generation)) {
    throw new TypeError('native-network-render: plans require integer revision/generation');
  }
  return { owner: state.owner, revision: state.revision, generation: state.generation };
}

/**
 * @param {any} seconds
 * @param {any} policy
 * @returns {string}
 */
function formatPack1ClearTime(seconds, policy) {
  // Approved ROP1-B52 (S15-11): Network_TimeToC 0x56c98 prints signed digits; the port formats nonnegative elapsed time.
  // Approved ROP1-B239 (S15-06): cap the displayed clear record at 359999 s (99:59:59); the APK's seconds-into-ms limit never clamps and prints 100:00:00 and beyond.
  const native = nativePack1ClearTime(seconds);
  if (!policy.isEnabled('ROP1-B52')) return native;
  const patched = formatClearTime(seconds, PACK1_NATIVE_MAX_RANK_SECONDS);
  if (patched !== native) {
    policy.patchFired({
      id: 'ROP1-B52',
      site: 'networkMenu.clearTime',
      detail: { seconds, patched, native },
    });
  }
  return patched;
}

/**
 * Network_TimeToC 0x56c98 truncates hour/minute/second to signed 16-bit
 * values and prints the tens digit and remainder separately, so a negative
 * elapsed time reads as e.g. -2147483 s -> "-59-6:-3-1:-2-3".
 * @param {any} value
 * @returns {string}
 */
function signedTimeComponent(value) {
  return `${Math.trunc(value / 10)}${value % 10}`;
}

/**
 * @param {any} value
 * @returns {number}
 */
function signed16(value) {
  return (value << 16) >> 16;
}

/**
 * @param {any} seconds
 * @returns {string}
 */
function nativePack1ClearTime(seconds) {
  const whole = Number.isFinite(seconds) ? Math.trunc(seconds) : 0;
  const h = signed16(Math.trunc(whole / 3600));
  const m = signed16(Math.trunc((whole % 3600) / 60));
  const s = signed16(whole % 60);
  return `${signedTimeComponent(h)}:${signedTimeComponent(m)}:${signedTimeComponent(s)}`;
}

/**
 * @param {any} state
 * @param {any} texts
 * @returns {any}
 */
function networkPolicy(state, texts) {
  return texts?.patchPolicy ?? state?.patchPolicy ?? getActivePatchPolicy();
}

/**
 * @param {any} seconds
 * @param {any} texts
 * @param {any} policy
 * @returns {string}
 */
function formatNetworkClearTime(seconds, texts, policy) {
  return texts?.gamePackId === 1
    ? formatPack1ClearTime(seconds, policy)
    : formatClearTime(seconds);
}

const SHIPPED_ELIGIBILITY = '해피엔딩을 달성한 데이터만 랭킹에 등록할 수 있습니다';
const SPACED_ELIGIBILITY = '해피 엔딩을 달성한;데이터만 랭킹에;등록할 수 있습니다';
const SPACED_CONSENT = '네트워크 접속 시;통화료가 부과됩니다.;접속하시겠습니까?';

/**
 * ROP1-B344: the APK's t/_T_N[5] joins 중; Pack 1 serves spaced '접속 중'.
 * @param {any} networkText
 * @param {any} packId
 * @param {any} policy
 * @returns {string}
 */
function connectingText(networkText, packId, policy) {
  if (packId !== 1 || !policy.isEnabled('ROP1-B344')) return networkText(5);
  policy.patchFired({ id: 'ROP1-B344', site: 'networkMenu.connectingSpacing', detail: { packId } });
  return '접속 중';
}

/**
 * ROP1-B360: the shipped bank joins '해피엔딩'; Pack 1 replaces only the
 * exact shipped value with spaced ';' lines and lets custom/empty input
 * flow through textOp validation.
 * @param {any} networkText
 * @param {any} packId
 * @param {any} policy
 * @returns {string}
 */
function page0Eligibility(networkText, packId, policy) {
  const shipped = networkText(0);
  if (packId !== 1 || !policy.isEnabled('ROP1-B360') || shipped !== SHIPPED_ELIGIBILITY) {
    return shipped;
  }
  policy.patchFired({ id: 'ROP1-B360', site: 'networkMenu.eligibilitySpacing', detail: { packId } });
  return SPACED_ELIGIBILITY;
}

/**
 * ROP1-B343: the APK's t/_T_N[1] joins 시; Pack 1 serves spaced '접속 시'.
 * @param {any} networkText
 * @param {any} packId
 * @param {any} messageId
 * @param {any} policy
 * @returns {string}
 */
function consentText(networkText, packId, messageId, policy) {
  if (packId !== 1 || messageId !== 1 || !policy.isEnabled('ROP1-B343')) {
    return networkText(messageId);
  }
  policy.patchFired({ id: 'ROP1-B343', site: 'networkMenu.consentSpacing', detail: { packId, messageId } });
  return SPACED_CONSENT;
}

/**
 * @param {any} ops
 * @param {any} y
 * @param {any} progressCount
 * @returns {void}
 */
function pushConnectionBar(ops, y, progressCount) {
  for (const [x, w, r, g, b] of [
    [64, 1, 211, 182, 72], [65, 1, 207, 105, 91], [66, 1, 204, 83, 68],
    [67, 100, 134, 134, 134], [67, progressCount, 191, 49, 36], [167, 1, 150, 148, 143],
    [168, 1, 176, 184, 186], [169, 1, 204, 204, 207],
  ]) ops.push({ op: 'fill-rect', x, y: y + 23, w, h: 3, color: `rgb(${r},${g},${b})` });
}

/**
 * ROP1-B236: native falls through to t/_T_N[5] 접속중 plus the connection bar.
 * @param {any} ops
 * @param {any} state
 * @param {any} progressCount
 * @param {any} networkText
 * @param {any} policy
 * @returns {void}
 */
function pushLocalReadPage(ops, state, progressCount, networkText, policy) {
  if (policy.isEnabled('ROP1-B236')) {
    policy.patchFired({
      id: 'ROP1-B236',
      site: 'networkMenu.localRead',
      detail: { packId: state.owner?.packId ?? 1, progressCount },
    });
    ops.push(textOp('net:8', networkText(8), 120, 180, COLOR_BODY_GRAY.css));
    return;
  }
  ops.push(textOp('net:5', networkText(5), 120, 180, COLOR_BODY_GRAY.css));
  pushConnectionBar(ops, 180, progressCount);
}

/**
 * @param {any} state
 * @returns {void}
 */
function requireNetworkState(state) {
  if (!state || state.kind !== 'network-menu') throw new TypeError('native-network-render: network-menu state required');
  if (![0, 1, 2].includes(state.netState) && !([3, 5].includes(state.netState) && state.owner.packId === 1)) {
    throw new RangeError('native-network-render: unsupported netState');
  }
  if (state.sel !== 0 && state.sel !== 1) throw new RangeError('native-network-render: sel must be 0 or 1');
}

/**
 * @param {any} texts
 * @returns {any}
 */
function requireNetworkTexts(texts) {
  const networkText = texts?.networkText;
  const rtcm = texts?.rtcm;
  if (typeof networkText !== 'function') throw new TypeError('native-network-render: texts.networkText(id) required');
  if (typeof rtcm !== 'function') throw new TypeError('native-network-render: texts.rtcm(id) required');
  return { networkText, rtcm };
}

/**
 * Retained-frame base: notebook sprite + heading icon, in native order.
 * @param {any} rcno
 * @returns {any[]}
 */
function buildBaseOps(rcno) {
  return [
    {
      op: 'sprite',
      group: 'rcno',
      seq: NOTEBOOK.seq,
      direction: NOTEBOOK.direction,
      frame: NOTEBOOK.frame,
      parts: directionParts(rcno, NOTEBOOK.seq, NOTEBOOK.frame, NOTEBOOK.direction),
      x: NOTEBOOK.x,
      y: NOTEBOOK.y,
      alpha: 1,
    },
    { op: 'icon', group: 'rmmt', child: HEADING.child, x: HEADING.x, y: HEADING.y, anchor: HEADING.anchor },
  ];
}

/**
 * @param {any} ops
 * @param {any} ctx
 * @returns {void}
 */
function pushState3Ops(ops, ctx) {
  // NetMenu_Render 0x58bf4..0x58e18: connecting count advances to 2.
  // Approved ROP1-B344 (S23-V01): the APK's t/_T_N[5] joins 중 (접속중), the port serves spaced '접속 중'.
  const y = networkBaseYForPack(ctx.state.netState, ctx.packId, ctx.inGame) + 31;
  ops.push(textOp('net:5', connectingText(ctx.networkText, ctx.packId, ctx.policy), 120, y, COLOR_BODY_GRAY.css));
  pushConnectionBar(ops, y, ctx.progressCount);
}

/**
 * @param {any} ops
 * @param {any} ctx
 * @returns {void}
 */
function pushState0Ops(ops, ctx) {
  const label = ctx.networkText(9);
  const clearTime = ctx.state.clearTime ?? ctx.texts?.clearTime ?? null;
  const value = clearTime !== null && clearTime !== undefined
    ? formatNetworkClearTime(clearTime, ctx.texts, ctx.policy)
    : ctx.networkText(10);
  ops.push(textOp('net:best-record', `${label}:${value}`, NETWORK_RECORD_POS.x, NETWORK_RECORD_POS.y + ctx.baseOffset, COLOR_RECORD_BLUE.css));
  // Approved ROP1-B53 (S15-14): The APK calls latest time the best; the port also labels recent time independently.
  // The added row fits between the eligibility text and OK, retaining their coordinates.
  if (ctx.packId === 1 && Object.hasOwn(ctx.state, 'recentClearTime')) {
    const recent = ctx.state.recentClearTime === null ? ctx.networkText(10) : formatPack1ClearTime(ctx.state.recentClearTime, ctx.policy);
    ops.push({ ...textOp('net:recent-record', `최근기록:${recent}`, 120, 241 + ctx.baseOffset, COLOR_BODY_GRAY.css), width: 224 });
  }
  // Approved ROP1-B360 (S23-V02): the APK's t/_T_N[0] joins '해피엔딩' while map 50 writes '해피 엔딩', so pack 1 serves spaced '해피 엔딩을' with ';' breaks to keep the three whole-word drawn lines. networkText(0) is read for every pack; the approved text replaces it only when the returned value is exactly the shipped joined string, and any other value (custom or empty) flows through the normal textOp validation.
  const eligibility = page0Eligibility(ctx.networkText, ctx.packId, ctx.policy);
  ops.push(textOp('net:0', eligibility, NETWORK_ELIGIBILITY_POS.x, NETWORK_ELIGIBILITY_POS.y + ctx.baseOffset, COLOR_BODY_GRAY.css));
  ops.push(textOp('rtcm:13', ctx.rtcm(13), NETWORK_SINGLE_OK_POS.x, NETWORK_SINGLE_OK_POS.y + ctx.baseOffset, COLOR_BODY_GRAY.css));
  ops.push({ op: 'touch-zone', x: 0, y: 0, w: 240, h: 400, action: 'ok-any-point' });
}

/**
 * @param {any} ops
 * @param {any} ctx
 * @returns {void}
 */
function pushConsentOps(ops, ctx) {
  const messageId = ctx.state.netState === 1 ? 1 : 2;
  const messageY = networkMessageYForPack(ctx.state.netState, ctx.packId, ctx.inGame);
  const optionY = networkOptionYForPack(ctx.state.netState, ctx.packId, ctx.inGame);
  const optionRects = networkOptionRectsForPack(ctx.state.netState, ctx.packId, ctx.inGame);
  // Approved ROP1-B343 (S23-R30-01): the APK's t/_T_N[1] joins 시 (접속시), the port serves spaced '접속 시' with a ';' break after '시' so '통화료' is not split.
  const consent = consentText(ctx.networkText, ctx.packId, messageId, ctx.policy);
  ops.push(textOp(`net:${messageId}`, consent, 120, messageY, COLOR_BODY_GRAY.css));
  ops.push(textOp('rtcm:11', ctx.rtcm(11), NETWORK_OPTION_LABEL_X[0], optionY, COLOR_BODY_GRAY.css));
  ops.push(textOp('rtcm:12', ctx.rtcm(12), NETWORK_OPTION_LABEL_X[1], optionY, COLOR_BODY_GRAY.css));
  ops.push({
    op: 'icon', group: 'rmgm', child: NETWORK_UNDERLINE_CHILD,
    x: optionUnderlineX(ctx.state.sel), y: networkUnderlineYForPack(ctx.state.netState, ctx.packId, ctx.inGame), anchor: NETWORK_UNDERLINE_ANCHOR,
  });
  optionRects.forEach((rect, index) => {
    ops.push({
      op: 'touch-zone', x: rect[0], y: rect[1], w: rect[2], h: rect[3],
      action: index === ctx.state.sel ? 'confirm' : 'select', option: index,
    });
  });
  // No canvas adapter note: the original t/_T_N bank carries no such
  // text (native-ranking-exit-local-contract.md), so states 1/2 paint
  // only the native message + 예/아니오 + underline. For packs 2-6
  // the offline explanation lives in the mount's accessible label;
  // pack 1 (S23-V01) names the stage '순위 메뉴' only
  // (texts.offlineExplanation is accepted but never painted).
}

/**
 * Page-specific ops; `ctx` carries the validated state + resolved texts.
 * @param {any} ops
 * @param {any} ctx
 * @returns {void}
 */
function pushNetStateOps(ops, ctx) {
  const netState = ctx.state.netState;
  if (netState === 5) {
    // Approved ROP1-B236 (S23-01): NetMenu_Render 0x58bb8/0x58bf4 falls through after the local rf read and draws t/_T_N[5] 접속중 at (120,180) plus the connection bar; the port draws the shipped local-read label t/_T_N[8] 데이터 읽는 중 at the same (120,180) and no bar.
    pushLocalReadPage(ops, ctx.state, ctx.progressCount, ctx.networkText, ctx.policy);
  } else if (netState === 3) {
    pushState3Ops(ops, ctx);
  } else if (netState === 0) {
    pushState0Ops(ops, ctx);
  } else {
    pushConsentOps(ops, ctx);
  }
}

/**
 * Pure plan for one network-menu snapshot.
 * `sprites` is `{ rcno }` (parsed s/RCNO entry for directionParts).
 * `texts` is `{ networkText(id), rtcm(id), gamePackId?, offlineExplanation? }`.
 * @param {any} state
 * @param {any} sprites
 * @param {any} texts
 * @returns {any}
 */
export function networkMenuPlan(state, sprites, texts) {
  requireNetworkState(state);
  const rcno = requireRcno(sprites);
  const { networkText, rtcm } = requireNetworkTexts(texts);

  const effectivePolicy = networkPolicy(state, texts);
  const header = planHeader(state);
  const packId = state.owner.packId ?? 1;
  const inGame = state.owner.inGame === true;
  const baseOffset = networkBaseYForPack(state.netState, packId, inGame) - 149;
  // No black clear: NetMenu_Render 0x587e8 calls GMenuFrame_drawNote(5)
  // over the frozen main-menu frame for pages <= 8 (0x58834-0x58840);
  // MenuFrame_drawBack is only reached for states > 8 (0x589cc). The
  // notebook + heading + text paint directly over the retained frame.
  const ops = buildBaseOps(rcno);

  const progressCount = (state.progressCount ?? 0) + 2 > 100 ? 0 : (state.progressCount ?? 0) + 2;
  pushNetStateOps(ops, {
    state, texts, packId, inGame, baseOffset, networkText, rtcm,
    progressCount, policy: effectivePolicy,
  });

  if (state.netState !== 5 && (state.netState !== 0 || packId !== 1)) {
    ops.push({ op: 'touch-zone', x: 188, y: 368, w: 50, h: 30, action: 'cancel' });
  }
  const plan = {
    kind: 'network-menu', netState: state.netState, sel: state.sel,
    rawCursorH2: packId === 1,
    ...header,
    ops: Object.freeze(ops.map((op) => Object.freeze(op))),
  };
  // Approved ROP1-B118 (S23-01, round 10): the APK drops MC_netConnect's -1 in _midas_funcLibConnectTimerCB and leaves _iNetConTime=-1 so page 3 waits forever; preserve the accepted pre-paint Render start timestamp so deferred touch Yes arms the 100 ms callback and 60 s timeout before async preparation.
  if (Number.isFinite(state[PAINT_STARTED_AT])) {
    Object.defineProperty(plan, PAINT_STARTED_AT, { value: Math.trunc(state[PAINT_STARTED_AT]) });
  }
  return Object.freeze(plan);
}
