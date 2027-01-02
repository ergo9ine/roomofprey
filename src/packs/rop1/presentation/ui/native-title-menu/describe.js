// @ts-check
import { getRtcm } from '../../../../../resources/native-menu-text.js';
import { LOGICAL_WIDTH, LOGICAL_HEIGHT, MAIN_ROW_SEQS, NEW_ROW_SEQS, MENU_ART_LABELS, ENDING_IDS, MAIN_TOUCH_RECTS, NEW_TOUCH_RECTS, MAIN_SELECTED_TOUCH_RECTS, NEW_SELECTED_TOUCH_RECTS, CANCEL_TOUCH_RECT, FRESH_TOUCH_RECTS, continueTouchRects, DELETE_NOTICE_SURFACE, endingCellOrigin, endingCellRect, endingCellHitRect, resolveTitlePolicy, selectedRowControlRect, continueLabelForChoice, reservedEndingUnlocked, assertEndingId } from './shared.js';

export function describeEndingGrid(/** @type {any} */ state, /** @type {any} */ endings, /** @type {any} */ catalogReader = null) {
  if (!state || (state.view !== 'endings' && state.view !== 'ending-detail')) {
    throw new TypeError('native-title-menu: ending grid requires an endings state');
  }
  const cells = ENDING_IDS.map((/** @type {any} */ id) => {
    const unlocked = endings.isUnlocked(id) === true;
    const origin = endingCellOrigin(id);
    if (unlocked && catalogReader) {
      return {
        id, unlocked, ...origin,
        selected: state.endingSelected === id,
        title: catalogReader.title(id),
        outline: catalogReader.outline(id),
      };
    }
    return { id, unlocked, ...origin, selected: state.endingSelected === id, title: null, outline: null };
  });
  const selected = cells[state.endingSelected]
    ?? { id: state.endingSelected, unlocked: reservedEndingUnlocked(endings, state.endingSelected) };
  const footer = selected.unlocked && catalogReader
    ? { kind: 'unlocked', title: catalogReader.title(selected.id), outline: catalogReader.outline(selected.id) }
    : { kind: 'locked', title: getRtcm(10), outline: null };
  return Object.freeze({
    cells: Object.freeze(cells),
    selectedId: state.endingSelected,
    footer: Object.freeze(footer),
  });
}

/**
 * Pure unlocked-ending detail model. Throws for locked ids; the caller
 * must only request ids the grid already proved unlocked. The detail
 * is a single upper overlay (frame (10,10,220,304), body at (29,29)
 * width177); there is no separate detail pagination/scroll state and
 * opening it never changes a switch/read/unlock bit.
 */

export function describeEndingDetail(/** @type {any} */ id, /** @type {any} */ endings, /** @type {any} */ catalogReader) {
  assertEndingId(id);
  if (endings.isUnlocked(id) !== true) {
    throw new RangeError(`native-title-menu: ending ${id} is locked; detail refused`);
  }
  if (!catalogReader || typeof catalogReader.title !== 'function'
    || typeof catalogReader.outline !== 'function' || typeof catalogReader.dsc !== 'function') {
    throw new TypeError('native-title-menu: ending detail requires a title/outline/dsc catalog reader');
  }
  return Object.freeze({
    id,
    title: catalogReader.title(id),
    outline: catalogReader.outline(id),
    dsc: catalogReader.dsc(id),
  });
}

/** Selection/view signature: changes exactly on menu navigation. */
export function selectionSignature(/** @type {any} */ state) {
  if (!state || typeof state.view !== 'string') throw new TypeError('native-title-menu: state required');
  return JSON.stringify({
    view: state.view,
    main: state.mainSelected,
    fresh: state.newSelected,
    confirm: state.confirm,
    ending: state.endingSelected,
    detail: state.endingDetail ? state.endingDetail.id : null,
  });
}

/** Control id of the current selection for focus transfer on rebuild. */
export function selectedControlId(/** @type {any} */ state) {
  if (!state || typeof state.view !== 'string') throw new TypeError('native-title-menu: state required');
  if (state.view === 'title') return 'title-any';
  if (state.view === 'main') return `main-${state.mainSelected}`;
  if (state.view === 'new') return `new-${state.newSelected}`;
  if (state.view === 'confirm') {
    const confirm = state.confirm;
    if (confirm.kind === 'fresh') return `fresh-${confirm.sel}`;
    return `continue-${confirm.maxSel === 1 ? 0 : confirm.sel}`;
  }
  if (state.view === 'endings') return `ending-${state.endingSelected}`;
  if (state.view === 'ending-detail') return 'ending-detail-ok';
  if (state.view === 'delete-notice') return 'fresh-delete-ok';
  throw new RangeError(`native-title-menu: unknown view ${state.view}`);
}

/** Accessible name for one ending cell (S15-02): what the footer shows for
 * it when selected — the shipped ending title for an unlocked ending
 * (EndData_getTitle 0x4a82c, footer 0x4c5b4), RTCM10 '미확인 엔딩' for a
 * locked one. Falls back to the raw id name when no ending source or
 * catalog reader is bound (describeEndingGrid parity). */

function endingCellLabel(/** @type {any} */ id, /** @type {any} */ endings, /** @type {any} */ catalogReader) {
  if (endings && endings.isUnlocked(id) === true) {
    if (catalogReader && typeof catalogReader.title === 'function') {
      try {
        const title = catalogReader.title(id);
        if (typeof title === 'string' && title.length > 0) return title;
      } catch { /* expected: catalog title may be unavailable */ }
    }
    return `엔딩 ${id}번`;
  }
  if (endings) return getRtcm(10);
  return `엔딩 ${id}번`;
}

/** Accessible control descriptors for the current view. Each entry is
 * `{ id, label, rect, role }`; `rect` is the exact logical hit area
 * the control activates via controller.touch(cx, cy). `endings` and
 * `catalogReader` (when bound) name the ending cells from the footer
 * text; packs 2-6 pass neither and keep the raw id names. `policy`
 * gates the Pack 1 geometry/label corrections. */

export function describeControls(/** @type {any} */ state, /** @type {any} */ endings = null, /** @type {any} */ catalogReader = null, /** @type {any} */ policy = null) {
  if (!state || typeof state.view !== 'string') throw new TypeError('native-title-menu: state required');
  const activePolicy = resolveTitlePolicy(policy);
  if (state.view === 'title') return describeTitleControls(state);
  if (state.view === 'main') return describeMainControls(state, activePolicy);
  if (state.view === 'new') return describeNewControls(state, activePolicy);
  if (state.view === 'confirm') return describeConfirmControls(state, activePolicy);
  if (state.view === 'endings') return describeEndingControls(state, endings, catalogReader, activePolicy);
  if (state.view === 'ending-detail') return describeEndingDetailControls(state);
  if (state.view === 'delete-notice') return describeDeleteNoticeControls(state);
  return Object.freeze([]);
}

function describeTitleControls(/** @type {any} */ state) {
  return Object.freeze([{
    id: 'title-any',
    // S07-01: pack-1 names the dismiss with the drawn TitleFrame prompt (TITLE_PROMPT in src/render/title.js); packs 2-6 keep the old sentence.
    label: (state.packId ?? 1) === 1 ? '계속 하시려면 화면을 터치해주세요!' : '타이틀: 계속하려면 활성화',
    rect: [0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT],
    role: 'button',
  }]);
}

function describeMainControls(/** @type {any} */ state, /** @type {any} */ activePolicy) {
  /** @type {any[]} */ const controls = [];
  MAIN_ROW_SEQS.forEach((/** @type {any} */ seq, /** @type {any} */ i) => {
    controls.push({
      id: `main-${i}`,
      label: /** @type {any} */ (MENU_ART_LABELS)[seq],
      // Approved ROP1-B213 (S05-T06): the selected row shares the union band
      // with mainTouchRow.
      rect: selectedRowControlRect({
        selectedRects: MAIN_SELECTED_TOUCH_RECTS, nativeRects: MAIN_TOUCH_RECTS,
        index: i, selectedIndex: state.mainSelected, packId: state.packId ?? 1, policy: activePolicy,
      }),
      role: 'button',
    });
  });
  return Object.freeze(controls);
}

function describeNewControls(/** @type {any} */ state, /** @type {any} */ activePolicy) {
  /** @type {any[]} */ const controls = [];
  NEW_ROW_SEQS.forEach((/** @type {any} */ seq, /** @type {any} */ i) => {
    controls.push({
      id: `new-${i}`,
      label: /** @type {any} */ (MENU_ART_LABELS)[seq],
      // Approved ROP1-B213 (S05-T06): selected-row union band.
      rect: selectedRowControlRect({
        selectedRects: NEW_SELECTED_TOUCH_RECTS, nativeRects: NEW_TOUCH_RECTS,
        index: i, selectedIndex: state.newSelected, packId: state.packId ?? 1, policy: activePolicy,
      }),
      role: 'button',
    });
  });
  controls.push({ id: 'cancel', label: '취소', rect: CANCEL_TOUCH_RECT, role: 'button' });
  return Object.freeze(controls);
}

function describeConfirmControls(/** @type {any} */ state, /** @type {any} */ activePolicy) {
  const confirm = state.confirm;
  /** @type {any[]} */ const controls = [];
  if (confirm.kind === 'fresh') {
    [0, 1].forEach((/** @type {any} */ i) => {
      controls.push({
        id: `fresh-${i}`,
        label: i === 0 ? getRtcm(11) : getRtcm(12),
        rect: FRESH_TOUCH_RECTS[i],
        role: 'button',
      });
    });
  } else {
    // Approved ROP1-B218 (S05-T11): mounted continue controls share the
    // underline/label union used by continueTouchRects.
    // Approved ROP1-B238 (S15-05): the pack-1 no-save single choice draws load id 2 ('OK'); the accessible name follows the drawn label. Packs 2-6 keep '이어하기'.
    const labels = [
      continueLabelForChoice(0, confirm, state.packId ?? 1, activePolicy),
      continueLabelForChoice(1, confirm, state.packId ?? 1, activePolicy),
    ];
    for (const entry of continueTouchRects(confirm, state.packId ?? 1, activePolicy).slice().sort((/** @type {any} */ a, /** @type {any} */ b) => a.index - b.index)) {
      controls.push({ id: `continue-${entry.index}`, label: labels[entry.index], rect: entry.rect, role: 'button' });
    }
  }
  controls.push({ id: 'cancel', label: '취소', rect: CANCEL_TOUCH_RECT, role: 'button' });
  return Object.freeze(controls);
}

function describeEndingControls(/** @type {any} */ state, /** @type {any} */ endings, /** @type {any} */ catalogReader, /** @type {any} */ activePolicy) {
  /** @type {any[]} */ const controls = [];
  for (const id of ENDING_IDS) {
    // Approved ROP1-B219 (S05-T12): the mounted selected ending cell shares
    // the mark union used by endingIdAtPoint.
    const rect = (state.packId ?? 1) === 1
      ? endingCellHitRect(id, state.endingSelected, activePolicy)
      : endingCellRect(id);
    controls.push({
      id: `ending-${id}`,
      label: endingCellLabel(id, endings, catalogReader),
      rect: [rect[0], rect[1], rect[2], rect[3]],
      role: 'button',
    });
  }
  controls.push({ id: 'cancel', label: '취소', rect: CANCEL_TOUCH_RECT, role: 'button' });
  return Object.freeze(controls);
}

function describeEndingDetailControls(/** @type {any} */ state) {
  return Object.freeze([{
    id: 'ending-detail-ok',
    // S07-01: pack-1 uses the sibling dismiss convention '닫기' (native-secondary-menu.js detail mounts); packs 2-6 keep the old sentence.
    label: (state.packId ?? 1) === 1 ? '닫기' : '확인: 엔딩 목록으로',
    rect: [0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT],
    role: 'button',
  }]);
}

function describeDeleteNoticeControls(/** @type {any} */ state) {
  // One transparent acknowledgement control over the whole game frame
  // (the canvas owns the visible popup art). No cancel and no option
  // rows: the next delivered game-frame input acknowledges.
  return Object.freeze([{
    id: 'fresh-delete-ok',
    label: state.confirm?.text ?? getRtcm(14),
    rect: [...DELETE_NOTICE_SURFACE],
    role: 'button',
  }]);
}
