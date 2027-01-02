// @ts-check
/**
 * Pack-2 host inspect console — Inspect-only notebook DOM panel: open/close, tabs, body render and dataset publishing.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { isInspectMode } from '../../../../ui/frame-shell.js';

/**
 * Inspect-only DOM mirror of the RoP2 content model (harness aid). It left the
 * normal user path: the MENU softkey opens the NATIVE raster menu instead.
 * @param {any} rop2
 * @param {any} canvasEl
 * @param {{ tab?: string, inspect?: boolean }} [options]
 * @returns {any | null}
 */
export function openRoP2Notebook(rop2, canvasEl, { tab = 'items', inspect } = {}) {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return null;
  if (!readRop2InspectOn(inspect)) {
    canvasEl.dataset.rop2Notebook = 'inspect-only';
    return null;
  }
  const model = rop2.notebookModel();
  if (!model) { canvasEl.dataset.rop2Notebook = 'none'; return null; }
  const panel = ensureRop2NotebookPanel();
  const active = tab === 'keywords' || tab === 'chars' ? tab : 'items';
  renderRop2NotebookPanel(panel, model, active);
  publishRop2NotebookDataset(canvasEl, model, active);
  return panel;
}

/**
 * @param {boolean | undefined} inspect
 * @returns {boolean}
 */
export function readRop2InspectOn(inspect) {
  if (inspect !== undefined) return Boolean(inspect);
  if (/** @type {any} */ (globalThis).INSPECT !== undefined) return Boolean(/** @type {any} */ (globalThis).INSPECT);
  return typeof isInspectMode === 'function'
    && isInspectMode(typeof location !== 'undefined' ? location.search : '');
}

/**
 * @returns {any}
 */
export function ensureRop2NotebookPanel() {
  let panel = document.getElementById('rop2-notebook-panel');
  if (panel) return panel;
  panel = document.createElement('div');
  panel.id = 'rop2-notebook-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', '검은방 2 노트');
  panel.style.cssText = 'position:absolute;right:8px;top:8px;width:150px;max-height:280px;overflow:auto;background:rgba(12,12,16,0.94);color:#fff;border:1px solid #444;font:10px/1.5 monospace;padding:6px;z-index:40';
  const wrap = typeof document.querySelector === 'function' ? document.querySelector('.frame-wrap') : document.body;
  (wrap || document.body).append(panel);
  return panel;
}

/**
 * @param {any} panel
 * @param {any} model
 * @param {string} active
 * @returns {void}
 */
export function renderRop2NotebookPanel(panel, model, active) {
  panel.hidden = false;
  panel.replaceChildren();
  panel.append(makeRop2NotebookHead(), makeRop2NotebookTabs(active), makeRop2NotebookBody(model));
}

/**
 * @returns {any}
 */
export function makeRop2NotebookHead() {
  const head = document.createElement('div');
  const titleEl = document.createElement('b');
  titleEl.textContent = '검은방 2 노트';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.id = 'rop2-notebook-close';
  closeBtn.setAttribute('data-rop2-notebook-control', 'close');
  closeBtn.setAttribute('aria-label', '노트 닫기');
  closeBtn.textContent = '닫기';
  head.append(titleEl, ' ', closeBtn);
  return head;
}

/**
 * @param {string} active
 * @returns {any}
 */
export function makeRop2NotebookTabs(active) {
  const tabRow = document.createElement('div');
  tabRow.setAttribute('data-rop2-notebook-tabs', '1');
  for (const t of ['items', 'keywords', 'chars']) {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = `rop2-notebook-tab-${t}`;
    b.setAttribute('data-rop2-notebook-control', 'tab');
    b.setAttribute('data-tab', t);
    b.setAttribute('aria-pressed', String(t === active));
    b.textContent = readRop2NotebookTabLabel(t);
    tabRow.append(b);
  }
  return tabRow;
}

/**
 * @param {string} t
 * @returns {string}
 */
export function readRop2NotebookTabLabel(t) {
  if (t === 'items') return '아이템';
  if (t === 'keywords') return '키워드';
  return '캐릭터';
}

/**
 * @param {any} model
 * @returns {any}
 */
export function makeRop2NotebookBody(model) {
  const body = document.createElement('div');
  const itemNames = model.items.slice(0, 12).map(/** @param {any} i */ (i) => i.name).join(' / ');
  const kwSubjects = model.keywords.slice(0, 8).map(/** @param {any} k */ (k) => k.subject).join(' / ');
  const charNames = model.chars.slice(0, 6).map(/** @param {any} ch */ (ch) => ch.name).join(' / ');
  const rows = [
    `현재 방: ${model.roomTitle ?? ''}`,
    `아이템(${model.itemCount}): ${itemNames}…`,
    `키워드(${model.keywordCount}): ${kwSubjects}…`,
    `캐릭터(${model.charCount}): ${charNames}`,
  ];
  for (const line of rows) {
    const row = document.createElement('div');
    row.textContent = line;
    body.append(row);
  }
  return body;
}

/**
 * @param {any} canvasEl
 * @param {any} model
 * @param {string} active
 * @returns {void}
 */
export function publishRop2NotebookDataset(canvasEl, model, active) {
  canvasEl.dataset.rop2Notebook = 'open';
  canvasEl.dataset.rop2NotebookTab = active;
  canvasEl.dataset.rop2NotebookItems = String(model.itemCount);
  canvasEl.dataset.rop2NotebookKeywords = String(model.keywordCount);
  canvasEl.dataset.rop2NotebookChars = String(model.charCount);
  canvasEl.dataset.rop2NotebookRoom = model.roomTitle ?? '';
}

/**
 * @param {any} canvasEl
 * @returns {void}
 */
export function closeRoP2Notebook(canvasEl) {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
  const panel = document.getElementById('rop2-notebook-panel');
  if (panel) panel.hidden = true;
  if (canvasEl) canvasEl.dataset.rop2Notebook = 'closed';
}
