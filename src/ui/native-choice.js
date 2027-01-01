/**
 * Isolated original blocking choice menu (opcodes 50/51) — pure UI/controller.
 *
 * Scope: finite component package only. No host/app/VM integration, no writes
 * to room state, profile, or quest switches here. The host applies the
 * returned confirm intent (immediate quest bit) and the later close intent
 * (delayed resume) separately so the immediate-quest / delayed-resume seam
 * stays explicit for the next integration.
 *
 * Source basis (see task): EventMgr_setSelect 0x36c74 (opcode 50 => 3 rows,
 * 51 => 2; phase byte+0x1e starts 9; selection starts 0), EventMgr_drawSelect
 * 0x35b30 / drawSelectBar 0x358d0 (geometry, emphasis, alpha), key_UpDown
 * 0x515f0 / isOkKey 0x51628 (up -1/ASCII2, down -2/ASCII8, OK -5/ASCII5),
 * EventMgr_KeyPressed 0x378fc (phase 9 input; cancel/shortcut notebook
 * intents; ignore once phase <= 8), EventMgr_checkTouchSelect 0x35670
 * (inclusive select-then-confirm), drawCursor 0x4ae1c (p/RMGM child 1,
 * anchor 9).
 *
 * Browser-safe: no DOM at import time; DOM work stays in
 * mountNativeChoiceLayer with an injected document. No `.analysis` imports.
 * Wrap metrics mirror `src/render/font.js` (ASCII advance 7 / extent 6,
 * Korean advance 11 / extent 10, line spacing 15).
 */

import {
  ASCII_ADVANCE,
  KOREAN_ADVANCE,
  ASCII_EXTENT,
  KOREAN_EXTENT,
  LINE_HEIGHT,
} from '../render/font.js';
import { getActivePatchPolicy } from '../platform/contracts/patch-policy.js';
import { createNativeMenuPress } from './native-menu-press.js';

/** Active input phase (EventMgr_setSelect stores 9 at byte+0x1e). */
export const CHOICE_PHASE_ACTIVE = 9;
/** Confirm moves the phase to 8; paints then tick 8..1; 0 closes. */
export const CHOICE_PHASE_CONFIRMED = 8;
/** Original logical framebuffer default. */
export const CHOICE_DEFAULT_W = 240;
export const CHOICE_DEFAULT_H = 400;
/** Native row width when W > 239 (EventMgr_setSelect branch). */
export const CHOICE_WIDE_B = 176;
/** Text inset: native font at x+7 with width B-14. */
export const CHOICE_TEXT_DX = 7;
export const CHOICE_TEXT_DY = 5;
export const CHOICE_TEXT_WIDTH_SUB = 14;
/** Row height 15*lineCount+5; next row y += height+7 (gap is inert). */
export const CHOICE_LINE_STEP = LINE_HEIGHT;
export const CHOICE_ROW_PAD = 5;
export const CHOICE_ROW_GAP = 7;
/** Native bar colors. */
export const CHOICE_COLOR_SELECTED = 150;
export const CHOICE_COLOR_UNSELECTED = 0;
export const CHOICE_TEXT_SELECTED = 255;
export const CHOICE_TEXT_UNSELECTED = 57;
/** Cursor source: p/RMGM child 1 at (x, y), anchor 9 (drawCursor 0x4ae1c). */
export const CHOICE_CURSOR_GROUP = 'p/RMGM';
export const CHOICE_CURSOR_CHILD = 1;
export const CHOICE_CURSOR_ANCHOR = 9;
/** Opcodes: 50 => three-way, 51 => two-way. */
export const CHOICE_OPCODE_THREE = 50;
export const CHOICE_OPCODE_TWO = 51;

function assertLabel(label) {
  if (typeof label !== 'string') throw new TypeError('native-choice: label must be a string');
}

function isAscii(ch) {
  const code = ch.codePointAt(0);
  return code >= 32 && code <= 126;
}

function advanceOf(ch) {
  return isAscii(ch) ? ASCII_ADVANCE : KOREAN_ADVANCE;
}

function extentOf(ch) {
  return isAscii(ch) ? ASCII_EXTENT : KOREAN_EXTENT;
}

/**
 * Native HF_GetLineCount(label, width) in the choice domain.
 *
 * Inclusive occupied-extent wrap (pen + extent must fit width), explicit
 * `;` forces a newline (following spaces attach to the previous span and
 * are skipped), leading spaces of a line are skipped. Choice rows carry a
 * single whole-row color (white 255 / grey 57), so every character except
 * `;` is drawable here. Native HF_IsEscape consumes `&`/`|`/`{`/`}`/`$`/`\`
 * with ZERO width and never draws them (EventMgr_drawMapTitle 0x47084);
 * this routine must not count them as glyphs. A zero-length label is 0 lines
 * natively (HF_GetByteLenPrintable returns 0 bytes; rowH = 15*0+5 = 5).
 */
const CHOICE_ESCAPE_BYTES = Object.freeze(new Set(['&', '|', '{', '}', '$', '\\']));

export function hfChoiceLineCount(label, width) {
  assertLabel(label);
  if (!Number.isInteger(width) || width < 1) throw new RangeError('native-choice: width must be >= 1');
  if (label.length === 0) return 0;
  let lines = 1;
  let pen = 0;
  let hasDrawable = false;
  const chars = [...label];
  let t = 0;
  while (t < chars.length) {
    const ch = chars[t];
    if (ch === ';') {
      t += 1;
      while (t < chars.length && chars[t] === ' ') t += 1;
      lines += 1;
      pen = 0;
      hasDrawable = false;
      continue;
    }
    if (CHOICE_ESCAPE_BYTES.has(ch)) {
      t += 1; // HF_IsEscape: zero width, not drawn
      continue;
    }
    if (!hasDrawable && ch === ' ') {
      t += 1;
      continue;
    }
    if (pen + extentOf(ch) > width && hasDrawable) {
      lines += 1;
      pen = 0;
      hasDrawable = false;
      if (ch === ' ') {
        t += 1;
        continue;
      }
    }
    pen += advanceOf(ch);
    hasDrawable = true;
    t += 1;
  }
  return lines;
}

/**
 * Wrap one label with the same rule, returning drawable line strings
 * (without `;`). Used for the paint plan so geometry and text agree.
 */
export function wrapChoiceLabel(label, width) {
  assertLabel(label);
  if (!Number.isInteger(width) || width < 1) throw new RangeError('native-choice: width must be >= 1');
  if (label.length === 0) return [];
  const lines = [];
  let current = '';
  let pen = 0;
  let hasDrawable = false;
  const chars = [...label];
  const commit = () => {
    lines.push(current);
    current = '';
    pen = 0;
    hasDrawable = false;
  };
  let t = 0;
  while (t < chars.length) {
    const ch = chars[t];
    if (ch === ';') {
      commit();
      t += 1;
      while (t < chars.length && chars[t] === ' ') t += 1;
      continue;
    }
    if (CHOICE_ESCAPE_BYTES.has(ch)) {
      t += 1; // HF_IsEscape: zero width, never drawn
      continue;
    }
    if (!hasDrawable && ch === ' ') {
      t += 1;
      continue;
    }
    if (pen + extentOf(ch) > width && hasDrawable) {
      commit();
      if (ch === ' ') {
        t += 1;
        continue;
      }
    }
    current += ch;
    pen += advanceOf(ch);
    hasDrawable = true;
    t += 1;
  }
  lines.push(current);
  return lines;
}

/** Menu width B = W > 239 ? 176 : (W-2)&255 (literal disassembly branch). */
export function choiceMenuWidth(W) {
  if (!Number.isInteger(W) || W < 1) throw new RangeError('native-choice: W must be a positive integer');
  if (W > 239) return CHOICE_WIDE_B;
  return (W - 2) & 255;
}

/**
 * Full layout for W,H framebuffer and ordered original labels.
 * Literal y: (H-57-10*n-7*(n-1)-11*L-4*(L-3))>>1 with floor-halving.
 * Rows share menu x, width B, height 15*lineCount+5, pitch height+7.
 */
export function computeChoiceLayout(W, H, labels) {
  if (!Number.isInteger(H) || H < 1) throw new RangeError('native-choice: H must be a positive integer');
  if (!Array.isArray(labels) || (labels.length !== 2 && labels.length !== 3)) {
    throw new RangeError('native-choice: labels must be an array of 2 or 3 strings');
  }
  for (const label of labels) assertLabel(label);
  const n = labels.length;
  const B = choiceMenuWidth(W);
  const textWidth = B - CHOICE_TEXT_WIDTH_SUB;
  if (textWidth < 1) throw new RangeError('native-choice: menu too narrow for text');
  const lineCounts = labels.map((label) => hfChoiceLineCount(label, textWidth));
  const L = lineCounts.reduce((a, b) => a + b, 0);
  const x = Math.floor((W - B) / 2);
  const y = Math.floor((H - 57 - 10 * n - 7 * (n - 1) - 11 * L - 4 * (L - 3)) / 2);
  const rows = [];
  let rowY = y;
  for (let i = 0; i < n; i++) {
    const height = CHOICE_LINE_STEP * lineCounts[i] + CHOICE_ROW_PAD;
    rows.push(Object.freeze({
      index: i,
      label: labels[i],
      lineCount: lineCounts[i],
      lines: Object.freeze(wrapChoiceLabel(labels[i], textWidth)),
      x,
      y: rowY,
      w: B,
      h: height,
    }));
    rowY += height + CHOICE_ROW_GAP;
  }
  return Object.freeze({
    n,
    B,
    L,
    x,
    y,
    W,
    H,
    textWidth,
    rows: Object.freeze(rows),
  });
}

/** Native inclusive row test (MainFrame_isPointInZone 0x4db3c accepts both edges). */
function pointInRowNative(px, py, row) {
  return px >= row.x && px <= row.x + row.w && py >= row.y && py <= row.y + row.h;
}

/** Inclusive native point test (bounded to painted choice bar pixels under Approved ROP1-B28). */
export function pointInRowInclusive(px, py, row, policy = null) {
  // Approved ROP1-B28 (S10-08): the APK accepts x+w and y+h inclusive, 1px past the painted bar; the port bounds hit testing to painted pixels (row.x + row.w - 1, row.y + row.h - 1).
  const active = policy ?? getActivePatchPolicy();
  if (active.isEnabled('ROP1-B28')) {
    const hit = px >= row.x && px <= row.x + row.w - 1 && py >= row.y && py <= row.y + row.h - 1;
    // Emit only where the correction mattered: the native hit edge is outside the painted bar.
    if (!hit && pointInRowNative(px, py, row)) {
      active.patchFired({
        id: 'ROP1-B28',
        site: 'native-choice.pointInRowInclusive',
        detail: { px, py, x: row.x, y: row.y, w: row.w, h: row.h },
      });
    }
    return hit;
  }
  return pointInRowNative(px, py, row);
}

function normalizeKey(key) {
  if (typeof key === 'number' && Number.isFinite(key)) {
    // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
    // Native internal codes -1 (up) and -2 (down) are preserved; keyCode 50 ('2') is down, 56 ('8') is up.
    // Ambiguous small ints 2/8 removed earlier; raw 5/7/9 are NOT native key
// codes either (GameFrame_IsOkKey 0x3c47c accepts only -5/0x35; GMenuFrame_
// OpenShortMenu 0x3b26c re-tests 0x37/0x39), so only the ASCII codes and the
// signed native codes normalize.
    if (key === -1 || key === 56) return 'up';
    if (key === -2 || key === 50) return 'down';
    if (key === -5 || key === 53) return 'ok';
    if (key === -16) return 'cancel';
    if (key === 55) return 'char';
    if (key === 57) return 'keyword';
    return 'unknown';
  }
  if (typeof key !== 'string') return 'unknown';
  switch (key) {
    case 'up':
    case 'ArrowUp':
    case 'Up':
    case '8': // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
    case '-1':
      return 'up';
    case 'down':
    case 'ArrowDown':
    case 'Down':
    case '2': // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
    case '-2':
      return 'down';
    case 'ok':
    case 'confirm':
    case 'Enter':
    case ' ':
    case 'Space':
    case 'Spacebar':
    case '5':
    case '-5':
      return 'ok';
    case 'cancel':
    case 'back':
    case 'Escape':
    case 'Esc':
    case '-16':
      return 'cancel';
    case 'char':
    case '7':
      return 'char';
    case 'keyword':
    case '9':
      return 'keyword';
    default:
      return 'unknown';
  }
}

/**
 * Exclusive choice owner. State is presentation + phase only; the host
 * performs quest writes and resume on the returned intents.
 *
 * - phase starts 9, selection starts 0.
 * - OK in phase 9 emits exactly one `{ effect: 'confirm', id, index, ... }`
 *   and moves phase to 8; later input is ignored (phase <= 8 rule).
 * - cancel/7/9 in phase 9 emit typed notebook intents and preserve the
 *   pending selection (NOT a choice cancellation).
 * - onPaintSuccess() advances only after a successful paint: phase 9 stays,
 *   8..1 draw-then-decrement, 0 emits close exactly once.
 */
function assertChoiceLabels(labels, opcode) {
  if (!Array.isArray(labels) || (labels.length !== 2 && labels.length !== 3)) {
    throw new RangeError('native-choice: labels must be 2 or 3 ordered original strings');
  }
  for (const label of labels) assertLabel(label);
  if (opcode !== null && opcode !== CHOICE_OPCODE_TWO && opcode !== CHOICE_OPCODE_THREE) {
    throw new RangeError('native-choice: opcode must be 50 (3 rows) or 51 (2 rows)');
  }
  if (opcode === CHOICE_OPCODE_TWO && labels.length !== 2) throw new RangeError('native-choice: opcode 51 needs 2 labels');
  if (opcode === CHOICE_OPCODE_THREE && labels.length !== 3) throw new RangeError('native-choice: opcode 50 needs 3 labels');
}

function freezeChoiceQuests(quests, labelCount) {
  if (quests === null || quests === undefined) return null;
  if (!Array.isArray(quests) || quests.length !== labelCount) {
    throw new RangeError('native-choice: quests must parallel labels');
  }
  return Object.freeze([...quests]);
}

function buildChoiceConfig(request) {
  const { id, owner = null, opcode = null, labels, body = '', quests = null, W = CHOICE_DEFAULT_W, H = CHOICE_DEFAULT_H, patchPolicy = getActivePatchPolicy() } = request;
  if (typeof id !== 'string' || id.length === 0) throw new TypeError('native-choice: immutable id string required');
  assertChoiceLabels(labels, opcode);
  if (typeof body !== 'string') throw new TypeError('native-choice: body must be a string');
  if (!Number.isInteger(W) || W < 1) throw new RangeError('native-choice: W must be a positive integer');
  if (!Number.isInteger(H) || H < 1) throw new RangeError('native-choice: H must be a positive integer');
  return {
    id,
    owner,
    opcode: opcode ?? (labels.length === 3 ? CHOICE_OPCODE_THREE : CHOICE_OPCODE_TWO),
    labels: Object.freeze([...labels]),
    body,
    quests: freezeChoiceQuests(quests, labels.length),
    W,
    H,
    patchPolicy,
  };
}

function createChoiceState(config, layout) {
  return {
    id: config.id,
    owner: config.owner,
    opcode: config.opcode,
    labels: config.labels,
    body: config.body,
    quests: config.quests,
    W: config.W,
    H: config.H,
    patchPolicy: config.patchPolicy,
    layout,
    phase: CHOICE_PHASE_ACTIVE,
    selection: 0,
    confirmed: false,
    closed: false,
    detached: false,
  };
}

function choiceSnapshot(state) {
  const { layout } = state;
  return Object.freeze({
    id: state.id,
    owner: state.owner,
    opcode: state.opcode,
    n: state.labels.length,
    labels: state.labels,
    body: state.body,
    quests: state.quests,
    W: state.W,
    H: state.H,
    B: layout.B,
    x: layout.x,
    y: layout.y,
    L: layout.L,
    textWidth: layout.textWidth,
    rows: layout.rows,
    phase: state.phase,
    selection: state.selection,
    confirmed: state.confirmed,
    closed: state.closed,
    detached: state.detached,
  });
}

function confirmChoiceNow(state) {
  state.confirmed = true;
  state.phase = CHOICE_PHASE_CONFIRMED;
  const index = state.selection;
  return Object.freeze({
    effect: 'confirm',
    id: state.id,
    owner: state.owner,
    index,
    label: state.labels[index],
    questId: state.quests ? state.quests[index] : null,
    ...choiceSnapshot(state),
  });
}

function choiceHandleKey(state, key) {
  if (state.detached) return Object.freeze({ effect: 'detached', ...choiceSnapshot(state) });
  if (state.closed) return Object.freeze({ effect: 'ignored', ...choiceSnapshot(state) });
  // Original KeyPressed ignores all choice input once phase <= 8.
  if (state.phase !== CHOICE_PHASE_ACTIVE) return Object.freeze({ effect: 'ignored', ...choiceSnapshot(state) });
  const kind = normalizeKey(key);
  const n = state.labels.length;
  switch (kind) {
    case 'up':
      state.selection = (((state.selection - 1) % n) + n) % n;
      return Object.freeze({ effect: 'select', id: state.id, owner: state.owner, index: state.selection, ...choiceSnapshot(state) });
    case 'down':
      state.selection = (state.selection + 1) % n;
      return Object.freeze({ effect: 'select', id: state.id, owner: state.owner, index: state.selection, ...choiceSnapshot(state) });
    case 'ok':
      return confirmChoiceNow(state);
    case 'cancel':
      return Object.freeze({ effect: 'notebook', id: state.id, owner: state.owner, target: 'menu', index: state.selection, ...choiceSnapshot(state) });
    case 'char':
      return Object.freeze({ effect: 'notebook', id: state.id, owner: state.owner, target: 'character', index: state.selection, ...choiceSnapshot(state) });
    case 'keyword':
      return Object.freeze({ effect: 'notebook', id: state.id, owner: state.owner, target: 'keyword', index: state.selection, ...choiceSnapshot(state) });
    default:
      return Object.freeze({ effect: 'none', ...choiceSnapshot(state) });
  }
}

function choiceHandleTap(state, px, py) {
  if (state.detached) return Object.freeze({ effect: 'detached', ...choiceSnapshot(state) });
  if (state.closed) return Object.freeze({ effect: 'ignored', ...choiceSnapshot(state) });
  if (state.phase !== CHOICE_PHASE_ACTIVE) return Object.freeze({ effect: 'ignored', ...choiceSnapshot(state) });
  if (!Number.isFinite(px) || !Number.isFinite(py)) throw new TypeError('native-choice: tap coordinates must be finite');
  let hit = -1;
  for (const row of state.layout.rows) {
    if (pointInRowInclusive(px, py, row, state.patchPolicy)) {
      hit = row.index;
      break;
    }
  }
  // Margin/gap does nothing.
  if (hit < 0) return Object.freeze({ effect: 'none', ...choiceSnapshot(state) });
  if (hit !== state.selection) {
    state.selection = hit;
    return Object.freeze({ effect: 'select', id: state.id, owner: state.owner, index: hit, ...choiceSnapshot(state) });
  }
  return confirmChoiceNow(state);
}

/**
 * Advance the phase clock. Call ONLY after a successful paint of the
 * current phase: phase 9 paints without ticking, 8..1 draw-then-decrement,
 * 0 emits close exactly once. Failed/stale paints must not call this.
 */
function choiceOnPaintSuccess(state) {
  if (state.detached) return Object.freeze({ effect: 'detached', ...choiceSnapshot(state) });
  if (state.closed) return Object.freeze({ effect: 'none', ...choiceSnapshot(state) });
  if (state.phase === CHOICE_PHASE_ACTIVE) {
    return Object.freeze({ effect: 'painted', drawn: CHOICE_PHASE_ACTIVE, ...choiceSnapshot(state) });
  }
  if (state.phase >= 1 && state.phase <= 8) {
    const drawn = state.phase;
    state.phase -= 1;
    return Object.freeze({ effect: 'painted', drawn, ...choiceSnapshot(state) });
  }
  if (state.phase === 0) {
    state.closed = true;
    return Object.freeze({ effect: 'close', id: state.id, owner: state.owner, ...choiceSnapshot(state) });
  }
  return Object.freeze({ effect: 'none', ...choiceSnapshot(state) });
}

export function createNativeChoice(request = {}) {
  const config = buildChoiceConfig(request);
  const state = createChoiceState(config, computeChoiceLayout(config.W, config.H, config.labels));
  return {
    snapshot: () => choiceSnapshot(state),
    handleKey: (key) => choiceHandleKey(state, key),
    handleTap: (px, py) => choiceHandleTap(state, px, py),
    onPaintSuccess: () => choiceOnPaintSuccess(state),
    teardown: () => {
      state.detached = true;
      return choiceSnapshot(state);
    },
    isDetached: () => state.detached,
  };
}

/**
 * Transparent accessible layer over the exact native rows.
 *
 * Buttons never paint fills or text (the canvas owns visible art); names
 * ride on aria-labels. The host mounts this inside its logical frame.
 *
 * Live ownership: every mount takes the next generation for its container
 * (module state, never a document global), even with an identical request
 * id/owner/labels. A replacement mount retires the previous mount's button
 * callbacks immediately — a saved detached button stays inert even before
 * the old teardown runs. No global/document listeners are ever attached;
 * each button carries exactly one listener.
 *
 * Teardown removes only its own buttons and touches shared container
 * metadata (hidden/aria-hidden) only while still the live generation, so
 * an old teardown can never clear, hide, or relabel a replacement mount.
 * Teardown is idempotent; the live mount's own teardown still clears and
 * hides normally.
 *
 * Focus moves to the selected row only in phase 9 and is truthfully
 * reported. Callbacks always carry the mounted immutable id so the host
 * can drop stale confirmations for a replacement choice.
 */
const choiceMountRegistry = new WeakMap();
let choiceMountSequence = 0;

function liveChoiceGeneration(container) {
  try {
    return choiceMountRegistry.get(container) ?? null;
  } catch {
    return null;
  }
}

export function mountNativeChoiceLayer(doc, container, snap, handlers = {}) {
  if (!doc || typeof doc.createElement !== 'function') throw new TypeError('native-choice: document required');
  if (!container) throw new TypeError('native-choice: container required');
  while (container.firstChild) container.removeChild(container.firstChild);
  const mountedId = snap?.id ?? null;
  // Take live ownership first: this retires any previous mount's callbacks
  // in this container immediately, before that mount's teardown runs.
  const myGeneration = (choiceMountSequence += 1);
  try {
    choiceMountRegistry.set(container, myGeneration);
  } catch { /* container is always an object in practice */ }
  const ownedNodes = [];
  let alive = true;
  const teardown = () => {
    alive = false;
    for (const node of ownedNodes) {
      try {
        const parent = node?.parentNode;
        if (parent !== undefined && parent !== null && parent !== container) continue;
        if (typeof container.removeChild === 'function') container.removeChild(node);
        else if (typeof node?.remove === 'function' && parent === container) node.remove();
      } catch { /* already removed or foreign node */ }
    }
    // Shared container metadata belongs to the live mount only. A retired
    // mount must never hide or relabel its replacement.
    if (liveChoiceGeneration(container) !== myGeneration) return;
    try {
      container.hidden = true;
      if (typeof container.setAttribute === 'function') container.setAttribute('aria-hidden', 'true');
    } catch { /* ignore */ }
  };
  if (!snap || snap.detached === true || snap.closed === true || snap.phase === 0) {
    try {
      container.hidden = true;
      if (typeof container.setAttribute === 'function') container.setAttribute('aria-hidden', 'true');
    } catch { /* ignore */ }
    return { focused: null, teardown, id: mountedId };
  }
  if (!Array.isArray(snap.rows) || (snap.rows.length !== 2 && snap.rows.length !== 3)) {
    throw new TypeError('native-choice: snapshot rows required');
  }
  try {
    container.hidden = false;
    if (typeof container.removeAttribute === 'function') container.removeAttribute('aria-hidden');
    if (typeof container.setAttribute === 'function') {
      container.setAttribute('data-choice', 'native-choice');
      container.setAttribute('role', 'dialog');
      container.setAttribute('aria-label', '원작 선택지');
      container.setAttribute('data-choice-id', String(mountedId));
    }
  } catch { /* non-fatal for stub containers */ }
  const interactive = snap.phase === CHOICE_PHASE_ACTIVE;
  const pct = (v, base) => `${(v / base) * 100}%`;
  const focusSel = `button[data-choice-action="row"][data-index="${snap.selection}"]`;
  const nativePress = handlers.nativePointerPress === true
    || typeof handlers.onPoint === 'function'
    || typeof handlers.onPointDown === 'function';
  const press = nativePress ? createNativeMenuPress(container, (x, y) => {
    if (typeof handlers.onPoint === 'function') {
      if (handlers.onPoint.length === 2) handlers.onPoint(x, y);
      else handlers.onPoint(mountedId, x, y);
    }
    if (typeof handlers.onPointDown === 'function') {
      handlers.onPointDown(mountedId, x, y);
    }
  }, {
    isSuspended: () => !alive || !interactive || liveChoiceGeneration(container) !== myGeneration || container.hidden === true,
    onActivate: handlers.onNativePointerPress,
    pointForEvent: handlers.pointForEvent,
  }) : null;
  for (const row of snap.rows) {
    const b = doc.createElement('button');
    b.type = 'button';
    try {
      b.setAttribute('data-choice-action', 'row');
      b.setAttribute('data-index', String(row.index));
      b.setAttribute('data-choice-id', String(mountedId));
      b.setAttribute('aria-pressed', String(row.index === snap.selection));
      if (typeof snap.labels?.[row.index] === 'string' && snap.labels[row.index].length > 0) {
        b.setAttribute('aria-label', `선택 ${row.index + 1}: ${snap.labels[row.index]}`);
      } else {
        b.setAttribute('aria-label', `선택 ${row.index + 1}`);
      }
      if (!interactive) {
        b.disabled = true;
        b.setAttribute('aria-disabled', 'true');
      }
      b.textContent = '';
      b.style.position = 'absolute';
      b.style.left = pct(row.x, snap.W);
      b.style.top = pct(row.y, snap.H);
      b.style.width = pct(row.w, snap.W);
      b.style.height = pct(row.h, snap.H);
      b.style.background = 'transparent';
      b.style.border = '0';
      b.style.padding = '0';
    } catch { /* keep usable stub */ }
    const index = row.index;
    const selectedAtMount = snap.selection;
    const guard = (fn) => (ev) => {
      try {
        if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
      } catch { /* ignore */ }
      if (!alive) return;
      // Retired by a replacement mount in the same container: the saved
      // detached button stays inert even with an identical id/owner.
      if (liveChoiceGeneration(container) !== myGeneration) return;
      if (container.hidden === true) return;
      return fn?.(ev);
    };
    try {
      if (press) {
        b.addEventListener('pointerdown', guard((ev) => {
          press.down(ev);
        }));
      }
      b.addEventListener('click', guard((ev) => {
        if (press?.swallowClick(ev)) return;
        if (!interactive) return;
        // Select-then-confirm at mount identity: a tap on a different row
        // selects it, a tap on the already-selected row confirms. The host
        // verifies mountedId before touching its current choice owner.
        if (index !== selectedAtMount) {
          if (typeof handlers.onSelect === 'function') handlers.onSelect(mountedId, index);
          else handlers.onTapRow?.(mountedId, index);
        } else {
          if (typeof handlers.onConfirm === 'function') handlers.onConfirm(mountedId, index);
          else handlers.onTapRow?.(mountedId, index);
        }
      }));
    } catch { /* stub without events */ }
    try {
      container.append(b);
    } catch {
      if (typeof container.appendChild === 'function') container.appendChild(b);
      else throw new TypeError('native-choice: container cannot append');
    }
    ownedNodes.push(b);
  }
  let focused = null;
  if (interactive) {
    try {
      const el = typeof container.querySelector === 'function' ? container.querySelector(focusSel) : null;
      if (el && typeof el.focus === 'function' && !el.disabled) {
        el.focus({ preventScroll: true });
        const active = doc.activeElement ?? null;
        if (!active || active === el) focused = focusSel;
      }
    } catch { focused = null; }
  }
  return { focused, teardown, id: mountedId };
}
