// @ts-check
import { applyLogicalRect, styleLogicalStage, logicalPointForEvent } from '../native-overlay-scale.js';
import { createNativeMenuPress } from '../native-menu-press.js';
import { LOGICAL_WIDTH, LOGICAL_HEIGHT, resolvePatchPolicy, cancelZoneOf, CANCEL_ZONE } from './shared.js';
import { CHAR_SCROLLBAR, characterPageCount, characterVisibleRows } from './character.js';
import { KEYWORD_PER_PAGE, KEYWORD_PAGE_BAR, keywordCellZone, keywordCellTouchZone, keywordCategoryZone, KEYWORD_CATEGORY_ARROW_ZONES } from './keyword-state.js';
import { keywordMountCellCount, emitKeywordCellMountTelemetry } from './keyword-touch.js';
import { optionRowZone } from './options.js';
import { HELP_GEOMETRY, helpTitleBar } from './help.js';
import { QUIT_ROW_COUNT } from './quit.js';

// ---------------------------------------------------------------------------
// Accessible native-positioned control mounting (injected document only)
// ---------------------------------------------------------------------------
//
// The canvas owns the visible native artwork; mounts are transparent
// hit-only controls positioned at the exact native zones inside a
// 240x400 relative layer. Buttons carry accessible names but render no
// visible text, so no browser-font duplicate ever covers native art.
// Focused native Enter/Space activates once via the click event.
//
// Owner + detach guards: every mount takes an optional owner token
// (see createMenuOwner). Callbacks fire only while the mount is live
// AND the owner (when given) is live; each mount returns `{ unmount }`
// which detaches listeners and clears the container. The outer
// notebook owner keeps tab switching, back routing, and key
// exclusivity; mounts emit intents only for their own native zones.

export function clearEl(/** @type {any} */ el) {
  if (!el) throw new TypeError('secondary-menu: element required');
  if (typeof el.replaceChildren === 'function') { el.replaceChildren(); return; }
  while (el.firstChild) el.removeChild(el.firstChild);
}

function stylePositioned(/** @type {any} */ el, /** @type {any} */ rect) {
  // Shared logical 240x400 projection (percentage placement): exact
  // native extents/gaps preserved while tracking the displayed canvas.
  applyLogicalRect(el, rect);
  return el;
}

function styleHitOnly(/** @type {any} */ el) {
  if (el && el.style && typeof el.style === 'object') {
    el.style.background = 'transparent';
    el.style.border = '0';
    el.style.padding = '0';
    el.style.color = 'transparent';
    el.style.fontSize = '0';
    el.style.lineHeight = '0';
    el.style.overflow = 'hidden';
  }
  // Visually-hidden but screen-reader readable label content.
  if (el && typeof el.setAttribute === 'function') {
    el.setAttribute('aria-hidden', 'false');
  }
  return el;
}

function styleLayer(/** @type {any} */ el) {
  // Fill the stretched secondary layer (100%) so all leaf controls
  // track resize/fullscreen/mobile via the shared projection.
  styleLogicalStage(el);
  return el;
}

function styleSrOnly(/** @type {any} */ el) {
  if (el && el.style && typeof el.style === 'object') {
    el.style.position = 'absolute';
    el.style.width = '1px';
    el.style.height = '1px';
    el.style.overflow = 'hidden';
    el.style.color = 'transparent';
    el.style.background = 'transparent';
  }
  return el;
}

/**
 * Begin a guarded mount session. Returns `{ live, guard, track, done }`:
 * `guard(fn)` wraps a callback so it fires only while mounted and the
 * owner (when given) is live; `track(el, type, fn)` registers a
 * listener for later removal; `done(wrap)` appends and returns the
 * `{ unmount }` handle.
 */

function beginMount(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ owner) {
  if (!doc) throw new TypeError('secondary-menu: doc required');
  if (owner !== null && owner !== undefined && typeof owner.isLive !== 'function') {
    throw new TypeError('secondary-menu: owner token required');
  }
  clearEl(el);
  const session = /** @type {any} */ ({ live: true, tracked: [] });
  const guard = (/** @type {any} */ fn) => (/** @type {any} */ ...args) => {
    if (!session.live) return;
    if (owner && !owner.isLive()) return;
    if (typeof fn === 'function') fn(...args);
  };
  const track = (/** @type {any} */ target, /** @type {any} */ type, /** @type {any} */ fn) => {
    const wrapped = guard(fn);
    if (typeof target.addEventListener === 'function') target.addEventListener(type, wrapped);
    session.tracked.push({ target, type, wrapped });
    return wrapped;
  };
  const done = (/** @type {any} */ wrap) => {
    el.append(wrap);
    return {
      unmount() {
        session.live = false;
        for (const { target, type, wrapped } of session.tracked) {
          if (target && typeof target.removeEventListener === 'function') {
            try { target.removeEventListener(type, wrapped); } catch { /* expected: stub DOM listeners are best-effort */ }
          }
        }
        session.tracked.length = 0;
        clearEl(el);
      },
    };
  };
  return { guard, track, done };
}

function hitButton(/** @type {any} */ doc, /** @type {any} */ track, /** @type {any} */ { rect, label, action, attrs = {}, onFire, press = null }) {
  const b = doc.createElement('button');
  if (typeof b.textContent !== 'undefined') b.textContent = '';
  b.setAttribute('type', 'button');
  b.setAttribute('data-action', action);
  b.setAttribute('aria-label', label);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    b.setAttribute(k, String(v));
  }
  stylePositioned(b, rect);
  styleHitOnly(b);
  if (press) track(b, 'pointerdown', press.down);
  track(b, 'click', (/** @type {any} */ event) => {
    if (press?.swallowClick(event)) return;
    onFire?.(event);
  });
  return b;
}

function srStatus(/** @type {any} */ doc, /** @type {any} */ text) {
  const p = doc.createElement('p');
  p.textContent = text;
  if (typeof p.setAttribute === 'function') p.setAttribute('role', 'status');
  styleSrOnly(p);
  return p;
}

// S08-02: pack-1 accessible names use the drawn Korean text (OptionMenu_Render 0x5af0c, HelpMenu_Render 0x49d1c, QuitMenu_Render 0x5bbe0); packs 2-6 keep the prior English developer labels.
const OPTION_ACCESSIBLE_LABELS = Object.freeze(['사운드', '배경음', '효과음', '속도', '텍스트']);

function optionAccessibleLabel(/** @type {any} */ row, /** @type {any} */ value) {
  if (!Number.isInteger(row) || row < 0 || row > 4) throw new RangeError('secondary-menu: bad option row');
  if (row === 0) return `사운드 ${value === 0 ? 'OFF' : 'ON'}`;
  if (row === 1 || row === 2) return `${OPTION_ACCESSIBLE_LABELS[row]} ${value === 0 ? 'ON' : 'OFF'}`;
  // S08-02 review: drawn speed step (OptionMenu_drawBg 0x5ae98 ldrb ip,[r3,#3]; 0x5aea0 add ip,ip,#1 -> value+1; OptionMenu_drawStep 0x5ab28 paints 1..5 filled bars) — never the internal OPTION_FPS table at 0x77f08 (MyTimer_setDefaultFPS 0x56720).
  if (row === 3) {
    if (!Number.isInteger(value) || value < 0 || value > 4) throw new RangeError('secondary-menu: speed index 0..4 required');
    return `속도 ${value + 1}`;
  }
  return `텍스트 ${value === 0 ? '기본' : '단어'}`;
}

// Approved ROP1-B381 (S08-02): the APK draws RTGM 0 '게임복귀' / 3 '게임종료' verbatim (QuitMenu_drawBg 0x5bb48..0x5bb6c); pack 1 serves the spaced '게임 복귀' / '게임 종료' via getUiText and here in the fallback.
const QUIT_ACCESSIBLE_FALLBACK = Object.freeze(['게임 복귀', '저장하기', '도움말', '게임 종료']);

const QUIT_ACCESSIBLE_FALLBACK_NATIVE = Object.freeze(['게임복귀', '저장하기', '도움말', '게임종료']);

const KEYWORD_CATEGORY_HINTS = Object.freeze(['탈출을 위한 힌트', '범인 추리의 단서', '기능 및 시스템 정보']);

/** Scrollbar half-hit rectangles for `scrollBarHit(x, y, length, ...)`.
 * Approved ROP1-B210 (S05-T03): the lower half also covers the drawn down
 * arrow down to drawY+length+17 (drawScrollBar 0x3aab8 / drawArrow 0x3aa30).
 */

export function scrollBarHalfRects(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ length, /** @type {any} */ drawY = null) {
  const half = Math.trunc(length / 2);
  // Approved ROP1-B210 (S05-T03): drawY non-null = the Pack-1 drawn-arrow union.
  const bottom = drawY === null ? y + half + (half + 10) : Math.max(y + half + (half + 10), drawY + length + 18);
  return Object.freeze({
    up: Object.freeze({ x: x - 10, y: y - 10, w: 35, h: half + 10 }),
    down: Object.freeze({ x: x - 10, y: y + half, w: 35, h: bottom - (y + half) }),
  });
}

/**
 * Character list layer: row buttons at the native 92x11 zones
 * (select-then-confirm), character scrollbar halves when pageCount > 1
 * (Approved ROP1-B105), and the common cancel zone.
 */

/** Mount the visible character rows for mountCharacterList. */
function mountCharacterRows(/** @type {any} */ ctx) {
  const { doc, track, wrap, state, actions, press, packId } = ctx;
  for (const entry of characterVisibleRows(state, packId)) {
    wrap.append(hitButton(doc, track, {
      press,
      rect: entry.zone,
      // S08-02: pack 1 names the row with the drawn character name; packs 2-6 keep the English developer label.
      label: packId === 1 ? entry.name : `character row ${entry.row} ${entry.name}`,
      action: entry.selected ? 'char-confirm' : 'char-select',
      attrs: { 'data-row': entry.row, 'data-list-index': entry.listIndex },
      onFire: () => actions.onTouch?.(entry.zone.x + 1, entry.zone.y + 1),
    }));
  }
}

/** Mount the character-list scrollbar halves when there is more than one page. */
function mountCharacterScrollBar(/** @type {any} */ ctx) {
  const { doc, track, wrap, state, actions, press, packId } = ctx;
  // Approved ROP1-B105 (S12-V01, round 9): the APK dispatches CharMenu scrollbar touch halves even when pageCount <= 1; the port mounts them only when pageCount > 1.
  if ((state.pageCount ?? characterPageCount(state.rows)) <= 1) return;
  const halves = scrollBarHalfRects(CHAR_SCROLLBAR.x, CHAR_SCROLLBAR.y, CHAR_SCROLLBAR.length,
    packId === 1 ? CHAR_SCROLLBAR.y : null);
  // MainFrame_checkScrollBar 0x4de90 checks the upper half first; Approved
  // ROP1-B136 (S08-01) makes the shared y161 edge belong to the lower half.
  wrap.append(hitButton(doc, track, {
    press, rect: halves.up, label: packId === 1 ? '이전 항목' : 'character list scroll up', action: 'char-scroll-up',
    onFire: () => actions.onTouch?.(CHAR_SCROLLBAR.x, CHAR_SCROLLBAR.y - 7),
  }));
  wrap.append(hitButton(doc, track, {
    press, rect: halves.down, label: packId === 1 ? '다음 항목' : 'character list scroll down', action: 'char-scroll-down',
    onFire: () => actions.onTouch?.(CHAR_SCROLLBAR.x, CHAR_SCROLLBAR.y + CHAR_SCROLLBAR.length + 7),
  }));
}

export function mountCharacterList(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ state, /** @type {any} */ actions = {}, /** @type {any} */ owner = null) {
  if (!state || state.kind !== 'char-list') throw new TypeError('secondary-menu: char-list required');
  const { track, done } = beginMount(doc, el, owner);
  // Approved ROP1-B215 (S05-T08) / ROP1-B221 (S05-V01): Pack 1 mounts the
  // same composite row geometry as characterListTouch/characterListPlan.
  const packId = actions.packId ?? null;
  const wrap = doc.createElement('div');
  wrap.setAttribute('data-menu', 'native-character-list');
  // S08-02 round 3: pack 1 writes no role=status; expose the selection as non-announced data-* for tests.
  // S08-02 round 4: the pack-1 empty short-menu leaf has rows=[]/selectedIndex=-1;
  // write the selected-row hook only when a selected entry exists so the mount does not throw.
  if (packId === 1) {
    wrap.setAttribute('data-selected-index', state.selectedIndex);
    if (state.rows[state.selectedIndex]) wrap.setAttribute('data-selected-row', state.rows[state.selectedIndex].row);
    wrap.setAttribute('data-total', state.rows.length);
    wrap.setAttribute('data-page', state.page);
    wrap.setAttribute('data-page-count', state.pageCount ?? characterPageCount(state.rows));
  }
  styleLayer(wrap);
  // CharMenu_OnMsgOpen 0x2f9b4 installs PointXY; Render consumes DOWN.
  const press = actions.nativePointerPress === true
    ? createNativeMenuPress(wrap, (/** @type {any} */ x, /** @type {any} */ y) => actions.onTouch?.(x, y), {
      onActivate: actions.onNativePointerPress, pointForEvent: actions.pointForEvent,
    }) : null;
  mountCharacterRows({ doc, track, wrap, state, actions, press, packId });
  mountCharacterScrollBar({ doc, track, wrap, state, actions, press, packId });
  wrap.append(hitButton(doc, track, {
    // S08-02: pack 1 cancel icon is named '취소'; packs 2-6 keep 'cancel'.
    press, rect: CANCEL_ZONE, label: packId === 1 ? '취소' : 'cancel', action: 'cancel',
    onFire: () => actions.onCancel?.(),
  }));
  // S08-02: pack 1 puts nothing in a role=status region; packs 2-6 keep the developer sentence.
  if (packId !== 1) wrap.append(srStatus(doc, `character list ${state.selectedIndex + 1} of ${state.rows.length}`));
  return done(wrap);
}

/**
 * Character detail layer: exclusive full-screen any-touch dismiss
 * surface (native `MainFrame_ElementAnyPointOK`) plus the cancel zone.
 * Unmount before the outer owner routes touches elsewhere.
 */

export function mountCharacterDetail(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ detail, /** @type {any} */ actions = {}, /** @type {any} */ owner = null) {
  if (!detail || detail.kind !== 'char-detail') throw new TypeError('secondary-menu: char-detail required');
  const { track, done } = beginMount(doc, el, owner);
  const wrap = doc.createElement('div');
  wrap.setAttribute('data-menu', 'native-character-detail');
  styleLayer(wrap);
  // CharInfoMenu_OnMsgOpen 0x2f5a4 installs immediate AnyPointOK on DOWN.
  const press = actions.nativePointerPress === true
    ? createNativeMenuPress(wrap, (/** @type {any} */ x, /** @type {any} */ y) => actions.onTouch?.(x, y), {
      onActivate: actions.onNativePointerPress, pointForEvent: actions.pointForEvent,
    }) : null;
  const detailPack1 = actions.packId === 1;
  wrap.append(hitButton(doc, track, {
    press,
    rect: { x: 0, y: 0, w: LOGICAL_WIDTH, h: LOGICAL_HEIGHT },
    // S08-02: pack 1 dismiss surface is named '닫기'; packs 2-6 keep the English label.
    label: detailPack1 ? '닫기' : `close character detail ${detail.name}`,
    action: 'detail-any-touch',
    attrs: { 'data-row': detail.row },
    onFire: () => actions.onClose?.(),
  }));
  // S08-02: pack 1 puts nothing in a role=status region; packs 2-6 keep the developer sentence.
  if (!detailPack1) wrap.append(srStatus(doc, `${detail.name} ${detail.job}`));
  return done(wrap);
}

/** Mount the three keyword category tabs for mountKeywordMenu. */
function mountKeywordCategories(/** @type {any} */ ctx) {
  const { doc, track, wrap, actions, press, keywordPack1 } = ctx;
  for (let i = 0; i < 3; i++) {
    const zone = keywordCategoryZone(i);
    wrap.append(hitButton(doc, track, {
      // S08-02: pack 1 names the category tab with the drawn footer hint; packs 2-6 keep the English label.
      press, rect: zone, label: keywordPack1 ? KEYWORD_CATEGORY_HINTS[i] : `keyword category ${i}`, action: 'keyword-category',
      attrs: { 'data-category': i },
      onFire: () => actions.onTouch?.(zone.x + 1, zone.y + 1),
    }));
  }
}

/** Mount the two painted keyword category arrows (Pack 1, B211). */
function mountKeywordArrows(/** @type {any} */ ctx) {
  const { doc, track, wrap, actions, press, keywordPolicy } = ctx;
  // Approved ROP1-B211 (S05-T04): Pack 1 mounts the two painted category
  // arrows (drawArrow 0x3a978 7x5 at 83,119 / 157,119) over the exact art.
  if (actions.packId !== 1 || !keywordPolicy.isEnabled('ROP1-B211')) return;
  for (const arrow of KEYWORD_CATEGORY_ARROW_ZONES) {
    wrap.append(hitButton(doc, track, {
      press, rect: arrow,
      // S08-02: pack 1 category arrows are '이전 항목'/'다음 항목'; packs 2-6 keep the English labels.
      label: arrow.delta < 0 ? '이전 항목' : '다음 항목',
      action: arrow.delta < 0 ? 'keyword-category-prev' : 'keyword-category-next',
      onFire: () => actions.onTouch?.(arrow.x + 1, arrow.y + 1),
    }));
  }
  keywordPolicy.patchFired({
    id: 'ROP1-B211',
    site: 'native-secondary-menu.mountKeywordMenu.categoryArrows',
    detail: { zones: KEYWORD_CATEGORY_ARROW_ZONES.length },
  });
}

/** Mount the visible keyword grid cells for mountKeywordMenu. */
function mountKeywordCells(/** @type {any} */ ctx) {
  const { doc, track, wrap, state, actions, press, keywordPack1, keywordPolicy } = ctx;
  const pageStart = state.page * KEYWORD_PER_PAGE;
  const mountCells = keywordMountCellCount(state, actions, keywordPolicy);
  emitKeywordCellMountTelemetry(state, actions, keywordPolicy);
  const keywordStates = actions.keywordStates ?? null;
  for (let cell = 0; cell < mountCells; cell++) {
    // Approved ROP1-B212 (S05-T05) / ROP1-B219 (S05-T12): the mounted Pack-1
    // button shares the state-aware union used by keywordTouch.
    const zone = actions.packId === 1
      ? keywordCellTouchZone(state, cell, keywordStates, actions.patchPolicy)
      : keywordCellZone(cell);
    const listIndex = pageStart + cell;
    wrap.append(hitButton(doc, track, {
      press,
      rect: zone,
      // S08-02: pack 1 names the cell with the drawn position in Korean; packs 2-6 keep the raw id label.
      label: keywordPack1 ? `키워드 ${listIndex + 1}` : `keyword ${state.enabledIds[listIndex] ?? ''}`,
      action: listIndex === state.selectedIndex ? 'keyword-confirm' : 'keyword-select',
      attrs: { 'data-id': state.enabledIds[listIndex], 'data-list-index': listIndex },
      onFire: () => actions.onTouch?.(zone.x + 1, zone.y + 1),
    }));
  }
}

/** Mount the painted keyword page bar (Pack 1, B214). */
function mountKeywordPageBar(/** @type {any} */ ctx) {
  const { doc, track, wrap, state, actions, press, keywordPolicy } = ctx;
  // Approved ROP1-B214 (S05-T07): Pack 1 mounts only the painted keyword page
  // bar parts (drawArrow 0x3a978/drawScrollBar 0x3aab8 at 175,138,42); the
  // 35px-wide native halves are not part of the approved correction, so no
  // blank pixel around the art is live. The track direction follows the
  // MainFrame_checkScrollBar 0x4de3c half split at y159; a real pointer press
  // is routed with its own point by `press`, the fixed fallback only serves
  // keyboard/programmatic clicks.
  if (actions.packId !== 1 || state.pageCount <= 1 || !keywordPolicy.isEnabled('ROP1-B214')) return;
  const bar = KEYWORD_PAGE_BAR;
  wrap.append(hitButton(doc, track, {
    press, rect: bar.up, label: '이전 쪽', action: 'keyword-page-up',
    onFire: () => actions.onTouch?.(bar.up.x + Math.floor(bar.up.w / 2), bar.up.y + Math.floor(bar.up.h / 2)),
  }));
  wrap.append(hitButton(doc, track, {
    press, rect: bar.track, label: '쪽 이동', action: 'keyword-page-track',
    onFire: (/** @type {any} */ event) => {
      const point = actions.pointForEvent?.(event);
      const x = Number.isFinite(point?.x) ? point.x : bar.track.x + Math.floor(bar.track.w / 2);
      const y = Number.isFinite(point?.y) ? point.y : bar.track.y + Math.floor(bar.track.h / 2);
      actions.onTouch?.(x, y);
    },
  }));
  wrap.append(hitButton(doc, track, {
    press, rect: bar.down, label: '다음 쪽', action: 'keyword-page-down',
    onFire: () => actions.onTouch?.(bar.down.x + Math.floor(bar.down.w / 2), bar.down.y + Math.floor(bar.down.h / 2)),
  }));
  keywordPolicy.patchFired({
    id: 'ROP1-B214',
    site: 'native-secondary-menu.mountKeywordMenu.pageBar',
    detail: { parts: ['up', 'track', 'down'] },
  });
}

/**
 * Keyword menu layer: three category zones, grid cell zones at the
 * native 12x14 hit areas, and cancel. No scrollbar control: the normal
 * keyword scrollbar is display-only by native construction.
 */

export function mountKeywordMenu(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ state, /** @type {any} */ actions = {}, /** @type {any} */ owner = null) {
  if (!state || state.kind !== 'keyword-menu') throw new TypeError('secondary-menu: keyword-menu required');
  const { track, done } = beginMount(doc, el, owner);
  const wrap = doc.createElement('div');
  wrap.setAttribute('data-menu', 'native-keyword-menu');
  styleLayer(wrap);
  // KeywordMenu_OnMsgOpen 0x4cf4c installs PointXY; Render consumes DOWN.
  const press = actions.nativePointerPress === true
    ? createNativeMenuPress(wrap, (/** @type {any} */ x, /** @type {any} */ y) => actions.onTouch?.(x, y), {
      onActivate: actions.onNativePointerPress, pointForEvent: actions.pointForEvent,
    }) : null;
  const keywordPack1 = actions.packId === 1;
  const keywordPolicy = resolvePatchPolicy(actions.patchPolicy);
  // S08-02 round 3: pack 1 writes no role=status; expose the selection as non-announced data-* for tests.
  if (keywordPack1) {
    wrap.setAttribute('data-category', state.category);
    wrap.setAttribute('data-selected-index', state.selectedIndex);
    wrap.setAttribute('data-count', state.enabledIds.length);
    wrap.setAttribute('data-page', state.page);
    wrap.setAttribute('data-page-count', state.pageCount);
  }
  mountKeywordCategories({ doc, track, wrap, actions, press, keywordPack1 });
  mountKeywordArrows({ doc, track, wrap, actions, press, keywordPolicy });
  mountKeywordCells({ doc, track, wrap, state, actions, press, keywordPack1, keywordPolicy });
  mountKeywordPageBar({ doc, track, wrap, state, actions, press, keywordPolicy });
  wrap.append(hitButton(doc, track, {
    // S08-02: pack 1 cancel icon is named '취소'; packs 2-6 keep 'cancel'.
    press, rect: CANCEL_ZONE, label: keywordPack1 ? '취소' : 'cancel', action: 'cancel',
    onFire: () => actions.onCancel?.(),
  }));
  // S08-02: pack 1 puts nothing in a role=status region; packs 2-6 keep the developer sentence.
  if (!keywordPack1) wrap.append(srStatus(doc, `keyword category ${state.category} item ${state.selectedIndex + 1} of ${state.enabledIds.length}`));
  return done(wrap);
}

/**
 * Keyword detail layer: exclusive full-screen any-touch dismiss
 * surface (native any-touch return), mirroring the character detail.
 */

export function mountKeywordDetail(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ detail, /** @type {any} */ actions = {}, /** @type {any} */ owner = null) {
  if (!detail || detail.kind !== 'keyword-detail') throw new TypeError('secondary-menu: keyword-detail required');
  const { track, done } = beginMount(doc, el, owner);
  const wrap = doc.createElement('div');
  wrap.setAttribute('data-menu', 'native-keyword-detail');
  styleLayer(wrap);
  // KeywordDscMenu_OnMsgOpen 0x4bdac installs immediate AnyPointOK on DOWN.
  const press = actions.nativePointerPress === true
    ? createNativeMenuPress(wrap, (/** @type {any} */ x, /** @type {any} */ y) => actions.onTouch?.(x, y), {
      onActivate: actions.onNativePointerPress, pointForEvent: actions.pointForEvent,
    }) : null;
  const keywordDetailPack1 = actions.packId === 1;
  wrap.append(hitButton(doc, track, {
    press,
    rect: { x: 0, y: 0, w: LOGICAL_WIDTH, h: LOGICAL_HEIGHT },
    // S08-02: pack 1 dismiss surface is named '닫기'; packs 2-6 keep the English label.
    label: keywordDetailPack1 ? '닫기' : `close keyword detail ${detail.id}`,
    action: 'detail-any-touch',
    attrs: { 'data-id': detail.id },
    onFire: () => actions.onClose?.(),
  }));
  // S08-02: pack 1 puts nothing in a role=status region; packs 2-6 keep the developer sentence.
  if (!keywordDetailPack1) wrap.append(srStatus(doc, detail.subject));
  return done(wrap);
}

/** Mount the five option rows for mountOptionsMenu. */
function mountOptionsRows(/** @type {any} */ ctx) {
  const { doc, track, wrap, state, actions, press, w, h, optionsPack1 } = ctx;
  for (let row = 0; row < 5; row++) {
    // Approved ROP1-B220 (S05-T13): Pack 1 mounts the 18-row underline union.
    const zone = optionRowZone(state.phase, row, w, h, actions.packId ?? null);
    wrap.append(hitButton(doc, track, {
      // S08-02: pack 1 names the row with the drawn Korean label plus drawn value; packs 2-6 keep the English label.
      rect: zone, label: optionsPack1 ? optionAccessibleLabel(row, state.values[row]) : `option row ${row} value ${state.values[row]}`,
      action: row === state.selectedRow ? 'option-cycle' : 'option-select',
      attrs: { 'data-row': row, 'data-value': state.values[row] },
      onFire: (/** @type {any} */ event) => {
        if (press?.swallowClick(event)) return;
        actions.onTouch?.(zone.x + 1, zone.y + 1);
      },
    }));
  }
}

/** Options layer: five row zones (select vs cycle-right) + cancel. */
export function mountOptionsMenu(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ state, /** @type {any} */ actions = {}, /** @type {any} */ ...rest) {
  const owner = rest[0] === undefined ? null : rest[0];
  const { lcdW = null, lcdH = null } = rest[1] === undefined ? {} : rest[1];
  if (!state || state.kind !== 'options-menu') throw new TypeError('secondary-menu: options-menu required');
  const { track, done } = beginMount(doc, el, owner);
  const wrap = doc.createElement('div');
  wrap.setAttribute('data-menu', 'native-options-menu');
  styleLayer(wrap);
  // OptionMenu_OnMsgOpen 0x5a984 tails into MainFrame_ElementPointXY
  // 0x4df7c: a genuine DOWN is latched for the next Render, release is
  // NullPoint, and the compatibility click must not deliver it again.
  const press = actions.nativePointerPress === true
    ? createNativeMenuPress(wrap, (/** @type {any} */ x, /** @type {any} */ y) => actions.onTouch?.(x, y), {
      onActivate: actions.onNativePointerPress, pointForEvent: actions.pointForEvent,
    }) : null;
  if (press) {
    wrap.style.pointerEvents = 'auto';
    track(wrap, 'pointerdown', press.down);
  }
  const w = lcdW ?? state.lcdW ?? LOGICAL_WIDTH;
  const h = lcdH ?? state.lcdH ?? LOGICAL_HEIGHT;
  const optionsPack1 = actions.packId === 1;
  mountOptionsRows({ doc, track, wrap, state, actions, press, w, h, optionsPack1 });
  wrap.append(hitButton(doc, track, {
    // S08-02: pack 1 cancel icon is named '취소'; packs 2-6 keep 'options back and commit'.
    rect: cancelZoneOf(w, h), label: optionsPack1 ? '취소' : 'options back and commit', action: 'options-back',
    onFire: (/** @type {any} */ event) => {
      if (press?.swallowClick(event)) return;
      actions.onBack?.();
    },
  }));
  // S08-02: pack 1 puts nothing in a role=status region; packs 2-6 keep the developer sentence.
  if (!optionsPack1) wrap.append(srStatus(doc, `options row ${state.selectedRow}`));
  return done(wrap);
}

/**
 * Help layer: exactly the two native topic-arrow zones, the scrollbar
 * halves (one page per half-hit, no drag), and cancel. No per-topic
 * buttons and no actionable legacy links: the old contact/product
 * strings are inert canvas text only.
 */

export function mountHelpMenu(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ state, /** @type {any} */ actions = {}, /** @type {any} */ owner = null) {
  if (!state || state.kind !== 'help-menu') throw new TypeError('secondary-menu: help-menu required');
  const { track, done } = beginMount(doc, el, owner);
  const geo = /** @type {any} */ (HELP_GEOMETRY)[state.phase];
  if (!geo) throw new RangeError('secondary-menu: bad help phase');
  const bar = helpTitleBar(geo.title.x, geo.title.y);
  const fire = (/** @type {any} */ rect, /** @type {any} */ fallback, /** @type {any} */ event) => {
    if (press?.swallowClick(event)) return;
    if (state.renderCached === true && typeof actions.onTouch === 'function') {
      // MainFrame_checkScrollBar 0x4de90 tests the upper half first; Approved
      // ROP1-B136 (S08-01) gives the shared edge to the lower half.
      const point = logicalPointForEvent(event, wrap);
      return actions.onTouch(point?.x ?? rect.x + 1, point?.y ?? rect.y + 1);
    }
    return fallback?.();
  };
  const wrap = doc.createElement('div');
  wrap.setAttribute('data-menu', 'native-help-menu');
  styleLayer(wrap);
  // HelpMenu_OnMsgOpen 0x49bec tails into MainFrame_ElementPointXY
  // 0x4df7c in both phases: DOWN is latched for the next Render.
  const press = actions.nativePointerPress === true
    ? createNativeMenuPress(wrap, (/** @type {any} */ x, /** @type {any} */ y) => actions.onTouch?.(x, y), {
      onActivate: actions.onNativePointerPress, pointForEvent: actions.pointForEvent,
    }) : null;
  if (press) {
    wrap.style.pointerEvents = 'auto';
    track(wrap, 'pointerdown', press.down);
    track(wrap, 'click', (/** @type {any} */ event) => {
      if (press.swallowClick(event) || event.target !== wrap) return;
      const point = logicalPointForEvent(event, wrap);
      if (point) actions.onTouch?.(point.x, point.y);
    });
  }
  const helpPack1 = actions.packId === 1;
  wrap.append(hitButton(doc, track, {
    // S08-02: pack 1 icon-only topic arrows are '이전 항목'/'다음 항목'; packs 2-6 keep the English labels.
    rect: bar.leftZone, label: helpPack1 ? '이전 항목' : 'previous help topic', action: 'help-topic-left',
    onFire: (/** @type {any} */ event) => fire(bar.leftZone, actions.onTopicLeft, event),
  }));
  wrap.append(hitButton(doc, track, {
    rect: bar.rightZone, label: helpPack1 ? '다음 항목' : 'next help topic', action: 'help-topic-right',
    onFire: (/** @type {any} */ event) => fire(bar.rightZone, actions.onTopicRight, event),
  }));
  if (state.pageCount > 1) {
    // Approved ROP1-B210 (S05-T03): the mounted halves share the canvas geometry.
    const halves = scrollBarHalfRects(geo.scrollbarHit.x, geo.scrollbarHit.y, geo.scrollbarHit.length,
      actions.packId === 1 ? geo.scrollbar.y : null);
    wrap.append(hitButton(doc, track, {
      // S08-02: pack 1 page halves are '이전 쪽'/'다음 쪽'; packs 2-6 keep the English labels.
      rect: halves.up, label: helpPack1 ? '이전 쪽' : 'previous help page', action: 'help-page-up',
      onFire: (/** @type {any} */ event) => fire(halves.up, actions.onPrevPage, event),
    }));
    wrap.append(hitButton(doc, track, {
      rect: halves.down, label: helpPack1 ? '다음 쪽' : 'next help page', action: 'help-page-down',
      onFire: (/** @type {any} */ event) => fire(halves.down, actions.onNextPage, event),
    }));
  }
  wrap.append(hitButton(doc, track, {
    // S08-02: pack 1 close icon is '닫기'; packs 2-6 keep 'close help'.
    rect: CANCEL_ZONE, label: helpPack1 ? '닫기' : 'close help', action: 'help-close',
    onFire: (/** @type {any} */ event) => fire(CANCEL_ZONE, actions.onClose, event),
  }));
  // S08-02: pack 1 puts nothing in a role=status region (HelpMenu_Render draws topic title/body only); packs 2-6 keep the sentence.
  if (!helpPack1) wrap.append(srStatus(doc, `${state.title} page ${state.page} of ${state.pageCount}`));
  return done(wrap);
}

/** Pack-1 quit fallback: native unspaced text or the approved spaced correction. */
function quitFallbackLabel(/** @type {any} */ textId, /** @type {any} */ patched) {
  return (patched ? QUIT_ACCESSIBLE_FALLBACK : QUIT_ACCESSIBLE_FALLBACK_NATIVE)[textId];
}

/**
 * QuitMenu layer: four row zones at the native 50x18 areas
 * (select-then-confirm) plus the common cancel zone (notebook overview,
 * timer still paused). The cancel control routes through the cancel-zone
 * touch path (QuitMenu_checkTouchPoint 0x5ba68 -> MainFrame_checkPointCancel
 * -> -16 -> QuitMenu_KeyPressed 0x5bc00 cancel), never through row 0.
 * Labels carry the exact RTGM text for the row when provided.
 */

/** Mount the four quit rows; returns whether the Pack-1 fallback text was used. */
function mountQuitRows(/** @type {any} */ ctx) {
  const { doc, track, wrap, state, actions, press, quitPack1, quitB381, labels } = ctx;
  let quitFallbackUsed = false;
  for (const entry of state.rows) {
    // S08-02: pack 1 fallback is the drawn Korean RTGM text; packs 2-6 keep the English fallback.
    const labelsEntry = Array.isArray(labels) ? labels[entry.textId] : null;
    const haveLabel = typeof labelsEntry === 'string';
    if (!haveLabel && quitPack1) quitFallbackUsed = true;
    const name = haveLabel
      ? labelsEntry
      : (quitPack1 ? quitFallbackLabel(entry.textId, quitB381) : `quit row ${entry.index}`);
    wrap.append(hitButton(doc, track, {
      rect: entry.zone,
      label: name,
      action: entry.index === state.selectedIndex ? 'quit-confirm' : 'quit-select',
      attrs: { 'data-row': entry.index },
      onFire: (/** @type {any} */ event) => {
        if (press?.swallowClick(event)) return;
        actions.onTouch?.(entry.zone.x + 1, entry.zone.y + 1);
      },
    }));
  }
  return quitFallbackUsed;
}

export function mountQuitMenu(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ state, /** @type {any} */ actions = {}, /** @type {any} */ ...rest) {
  const owner = rest[0] === undefined ? null : rest[0];
  const labels = rest[1] === undefined ? null : rest[1];
  if (!state || state.kind !== 'quit-menu') throw new TypeError('secondary-menu: quit-menu required');
  const { track, done } = beginMount(doc, el, owner);
  const wrap = doc.createElement('div');
  wrap.setAttribute('data-menu', 'native-quit-menu');
  styleLayer(wrap);
  // QuitMenu_OnMsgMenu 0x5b890 tails into MainFrame_ElementPointXY
  // 0x4df7c: a genuine DOWN is latched for the next Render, release is
  // NullPoint, and the compatibility click must not deliver it again.
  const press = actions.nativePointerPress === true
    ? createNativeMenuPress(wrap, (/** @type {any} */ x, /** @type {any} */ y) => actions.onTouch?.(x, y), {
      onActivate: actions.onNativePointerPress, pointForEvent: actions.pointForEvent,
    }) : null;
  if (press) {
    wrap.style.pointerEvents = 'auto';
    track(wrap, 'pointerdown', press.down);
  }
  const quitPack1 = actions.packId === 1;
  const quitPolicy = resolvePatchPolicy(actions.patchPolicy);
  const quitB381 = quitPack1 && quitPolicy.isEnabled('ROP1-B381');
  const quitFallbackUsed = mountQuitRows({ doc, track, wrap, state, actions, press, quitPack1, quitB381, labels });
  wrap.append(hitButton(doc, track, {
    // S08-02: pack 1 cancel icon is named '취소'; packs 2-6 keep 'cancel'.
    rect: CANCEL_ZONE, label: quitPack1 ? '취소' : 'cancel', action: 'cancel',
    onFire: (/** @type {any} */ event) => {
      if (press?.swallowClick(event)) return;
      // Native cancel path, not row 0: fall back to onCancel only when
      // the touch dispatcher is unavailable.
      if (typeof actions.onTouch === 'function') actions.onTouch(CANCEL_ZONE.x + 1, CANCEL_ZONE.y + 1);
      else actions.onCancel?.();
    },
  }));
  // S08-02: pack 1 puts nothing in a role=status region (QuitMenu_drawBg draws RTGM 0..3 only); packs 2-6 keep the sentence.
  if (!quitPack1) wrap.append(srStatus(doc, `quit menu row ${state.selectedIndex + 1} of ${QUIT_ROW_COUNT}`));
  if (quitFallbackUsed && quitB381) {
    quitPolicy.patchFired({
      id: 'ROP1-B381',
      site: 'native-secondary-menu.mountQuitMenu.quitFallback',
      detail: { rows: state.rows.length },
    });
  }
  return done(wrap);
}
