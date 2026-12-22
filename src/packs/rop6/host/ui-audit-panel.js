// @ts-check
/**
 * Pack 6 UI 검수 패널입니다.
 * 검사 모드에서만 노출되며 실제 컨트롤과 레이아웃 기대값과 라우터 히트 영역을 읽기 전용으로 보여줍니다.
 * 게임 입력은 막지 않고 패널이 닫혀 있으면 스냅샷을 읽지 않으며 픽은 진단 전용입니다.
 */
import { pickRoP6Ui } from './ui-audit.js';

/** @typedef {{ snapshot?: () => any, pick?: (x: number, y: number) => any }} RoP6AuditApi */
/** @typedef {{ canvas?: HTMLCanvasElement | null, shell?: any, audit?: RoP6AuditApi | null }} RoP6AuditOptions */
/** @typedef {{ x: number, y: number, w: number, h: number }} UiRect */
/**
 * 패널 공유 상태입니다.
 * @typedef {Object} AuditPanelCtx
 * @property {HTMLCanvasElement} canvas
 * @property {Document} doc
 * @property {any} shell
 * @property {RoP6AuditApi | null} audit
 * @property {any} win
 * @property {AbortController | null} ac
 * @property {AbortSignal | undefined} signal
 * @property {ResizeObserver | null} ro
 * @property {MutationObserver | null} mo
 * @property {HTMLElement | null} shellHost
 * @property {HTMLStyleElement | null} style
 * @property {SVGSVGElement | null} overlay
 * @property {HTMLElement | null} panel
 * @property {HTMLButtonElement | null} toggle
 * @property {HTMLButtonElement | null} closeBtn
 * @property {HTMLButtonElement | null} refreshBtn
 * @property {HTMLButtonElement | null} exportBtn
 * @property {HTMLParagraphElement | null} status
 * @property {HTMLParagraphElement | null} summary
 * @property {HTMLParagraphElement | null} stackLine
 * @property {HTMLParagraphElement | null} inputLine
 * @property {HTMLDivElement | null} detailBox
 * @property {HTMLDivElement | null} issueBox
 * @property {HTMLDivElement | null} nodeBox
 * @property {HTMLInputElement | null} visibleCheck
 * @property {HTMLInputElement | null} touchCheck
 * @property {HTMLInputElement | null} targetCheck
 * @property {HTMLInputElement | null} layoutCheck
 * @property {HTMLInputElement | null} clipCheck
 * @property {HTMLInputElement | null} searchInput
 * @property {HTMLSelectElement | null} sourceFilter
 * @property {any} snapshot
 * @property {any[]} listItems
 * @property {any} selected
 * @property {any} hovered
 * @property {Set<any>} diffItems
 * @property {string | null} signature
 * @property {any} timer
 * @property {string | null} downloadUrl
 * @property {number | null} downloadTimer
 * @property {number | null} rafId
 * @property {boolean} open
 * @property {boolean} disposed
 * @property {string} lastPointKey
 * @property {string} lastAuditKey
 */
const SVG_NS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'rop6-audit-panel-style';
const AUTO_MS = 1500;
const CSS = `
#rop6-audit-toggle{font:13px/1.4 system-ui,-apple-system,"Segoe UI","Malgun Gothic",sans-serif;color:#e5e7eb;background:rgba(15,23,42,.96);border:1px solid #475569;border-radius:8px;padding:5px 10px;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.35)}
#rop6-audit-toggle:hover{background:#1e293b} #rop6-audit-toggle:focus-visible{outline:2px solid #22d3ee;outline-offset:2px}
#rop6-audit-overlay{position:absolute;display:block;pointer-events:none;overflow:hidden;z-index:9998}
#rop6-audit-overlay rect{fill:none;stroke-width:2;vector-effect:non-scaling-stroke}
#rop6-audit-overlay .vis{stroke:#22d3ee;stroke-opacity:.85}
#rop6-audit-overlay .layout{stroke:#facc15;stroke-dasharray:7 3;stroke-opacity:.9}
#rop6-audit-overlay .tou{stroke:#e879f9;stroke-dasharray:6 3;stroke-opacity:.9}
#rop6-audit-overlay .tgt{stroke:#fb7185;stroke-dasharray:2 3;stroke-opacity:.95}
#rop6-audit-overlay .diff{stroke:#fb923c;stroke-width:3;stroke-opacity:1}
#rop6-audit-overlay .hov{stroke:#fbbf24;stroke-width:3;stroke-dasharray:2 2}
#rop6-audit-overlay .sel{stroke:#ef4444;stroke-width:3}
#rop6-audit-overlay .clip{stroke:#ffffff;stroke-width:1;stroke-dasharray:1 3;opacity:.7}
#rop6-audit-panel{position:fixed;top:10px;right:10px;width:min(360px,calc(100vw - 20px));z-index:9999;font:13px/1.5 system-ui,-apple-system,"Segoe UI","Malgun Gothic",sans-serif;color:#e5e7eb;background:rgba(15,23,42,.97);border:1px solid #475569;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.5)}
#rop6-audit-panel[hidden]{display:none}
#rop6-audit-panel *{box-sizing:border-box}
#rop6-audit-panel .head{display:flex;align-items:center;gap:8px;padding:9px 10px;border-bottom:1px solid #334155}
#rop6-audit-panel .head strong{flex:1;font-size:14px}
#rop6-audit-panel button{font:inherit;color:#e5e7eb;background:#1e293b;border:1px solid #475569;border-radius:6px;padding:4px 10px;cursor:pointer}
#rop6-audit-panel button:hover{background:#334155} #rop6-audit-panel button:focus-visible{outline:2px solid #22d3ee;outline-offset:1px}
#rop6-audit-panel .body{padding:8px 10px 12px;max-height:calc(100dvh - 62px);overflow-y:auto;overscroll-behavior:contain}
#rop6-audit-panel .controls{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin:2px 0 6px}
#rop6-audit-panel .check{display:inline-flex;gap:5px;align-items:center;cursor:pointer}
#rop6-audit-panel .searchrow{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0}
#rop6-audit-panel .searchrow input,#rop6-audit-panel .searchrow select{font:inherit;color:#e5e7eb;background:#1e293b;border:1px solid #475569;border-radius:6px;padding:4px 8px}
#rop6-audit-panel .searchrow input{flex:1;min-width:120px}
#rop6-audit-panel p{margin:3px 0;overflow-wrap:anywhere}
#rop6-audit-panel .status{color:#fcd34d}
#rop6-audit-panel h3{font-size:12px;margin:11px 0 3px;color:#93c5fd}
#rop6-audit-panel ul{margin:2px 0;padding-left:17px}
#rop6-audit-panel .legend{list-style:none;padding-left:0}
#rop6-audit-panel .legend li{margin:2px 0;overflow-wrap:anywhere}
#rop6-audit-panel .sw{display:inline-block;width:18px;margin-right:7px;vertical-align:middle;border-top:3px solid #64748b}
#rop6-audit-panel .sw.vis{border-top-color:#22d3ee} #rop6-audit-panel .sw.layout{border-top:3px dashed #facc15}
#rop6-audit-panel .sw.tou{border-top:3px dashed #e879f9} #rop6-audit-panel .sw.tgt{border-top:3px dotted #fb7185}
#rop6-audit-panel .sw.diff{border-top-color:#fb923c} #rop6-audit-panel .sw.clip{border-top:2px dotted #fff}
#rop6-audit-panel .node-btn{display:block;width:100%;text-align:left;margin:2px 0;overflow-wrap:anywhere}
#rop6-audit-panel .node-btn.is-selected{border-color:#ef4444;background:#450a0a}
#rop6-audit-panel .detail-title{font-weight:700;color:#fde68a}
#rop6-audit-panel .row{display:flex;gap:6px;margin:2px 0;overflow-wrap:anywhere}
#rop6-audit-panel .k{flex:0 0 82px;color:#94a3b8} #rop6-audit-panel .v{flex:1;min-width:0}
@media (min-width:641px){
 html:has(#rop6-audit-panel:not([hidden])) body{padding-right:calc(min(360px,calc(100vw - 20px)) + 20px);box-sizing:border-box}
 html:has(#rop6-audit-panel:not([hidden])) .stage{max-width:calc(100vw - min(360px,calc(100vw - 20px)) - 20px)}
 html:has(#rop6-audit-panel:not([hidden])) .frame-wrap{width:min(100%,calc((100dvh - 24px) * (1280 / 768)),720px);max-width:100%}
}
@media (max-width:640px){
 #rop6-audit-panel{top:auto;bottom:calc(8px + env(safe-area-inset-bottom,0px));left:8px;right:8px;width:auto}
 #rop6-audit-panel .body{max-height:44dvh}
 html:has(#rop6-audit-panel:not([hidden])) body{flex-direction:column;align-items:stretch;justify-content:flex-start}
 html:has(#rop6-audit-panel:not([hidden])) .stage{width:100%;max-width:100%;min-height:0}
 html:has(#rop6-audit-panel:not([hidden])) .frame-wrap{width:min(100%,calc((54dvh - 16px) * (1280 / 768)));max-width:100%;margin-inline:auto}
 html:has(#rop6-audit-panel:not([hidden])) #rop6-shell{width:100%;max-width:100%;min-width:0;box-sizing:border-box}
}`;

/** @template {keyof HTMLElementTagNameMap} T @param {Document} doc @param {T} tag @param {string} [cls] @param {string} [text] @returns {HTMLElementTagNameMap[T]} */
function el(doc, tag, cls = '', text = '') {
  const node = doc.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}
/** @param {Document} doc @param {string} cls @param {string} label @returns {HTMLButtonElement} */
function btn(doc, cls, label) {
  const b = el(doc, 'button', cls, label);
  b.type = 'button';
  return b;
}
/** @param {string} s @returns {string} */
function truncate(s) { return s.length > 240 ? `${s.slice(0, 240)}…` : s; }
/** @param {any} v @returns {string} */
function fmt(v) {
  if (v === undefined || v === '') return '미관측';
  if (v === null) return '없음';
  if (typeof v === 'object') {
    try { return truncate(JSON.stringify(v) ?? '미관측'); } catch { return '표시 불가'; }
  }
  return truncate(String(v));
}
/** @param {boolean | null | undefined} v @returns {string} */
function yn(v) { return v === true ? '예' : v === false ? '아니오' : '미관측'; }
/** @param {any} r @returns {string} */
function fmtRect(r) {
  return r && typeof r === 'object' ? `x ${fmt(r.x)} · y ${fmt(r.y)} · w ${fmt(r.w)} · h ${fmt(r.h)}` : fmt(r);
}
/** @param {any} r @returns {UiRect | null} */
function validRect(r) {
  if (!r || typeof r !== 'object') return null;
  const { x, y, w, h } = r;
  return [x, y, w, h].every((n) => Number.isFinite(n)) && w > 0 && h > 0 ? { x, y, w, h } : null;
}
/** @param {any} snap @param {HTMLCanvasElement} canvas @returns {{ width: number, height: number }} */
function surfaceOf(snap, canvas) {
  const s = snap?.surface;
  if (s && Number.isFinite(s.width) && Number.isFinite(s.height) && s.width > 0 && s.height > 0) return { width: s.width, height: s.height };
  return { width: canvas?.width > 0 ? canvas.width : 1280, height: canvas?.height > 0 ? canvas.height : 768 };
}
/** @param {any} v @returns {any[]} */
function listOf(v) { return Array.isArray(v) ? v : []; }
/** @param {any} source @returns {string} */
function sourceLabel(source) {
  if (source === 'runtime') return '실제';
  if (source === 'layout') return '레이아웃';
  if (source === 'router') return '라우터';
  return fmt(source);
}
/** @param {any} n @returns {string} */
function identityOf(n) {
  if (!n || typeof n !== 'object') return '';
  return [n.source ?? '', n.formId ?? '', n.regIndex ?? '', n.offset ?? '', n.key ?? ''].join('|');
}
/** @param {any} a @param {any} b @returns {boolean} */
function matches(a, b) {
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (a.key && b.key && a.key === b.key) return true;
  if (a.formId == null || b.formId == null || a.formId !== b.formId) return false;
  if (a.regIndex != null && b.regIndex != null && a.regIndex === b.regIndex) return true;
  if (a.offset != null && b.offset != null && a.offset === b.offset) return true;
  return Boolean(a.name && b.name && a.name === b.name);
}
/** @param {any} a @param {any} b @returns {boolean} */
function rectDiffers(a, b) {
  const ra = validRect(a?.rect); const rb = validRect(b?.rect);
  if (!ra || !rb) return false;
  return Math.abs(ra.x - rb.x) > 0.5 || Math.abs(ra.y - rb.y) > 0.5 || Math.abs(ra.w - rb.w) > 0.5 || Math.abs(ra.h - rb.h) > 0.5;
}
/** @param {any} snap @returns {Set<any>} 레이아웃과 라우터 또는 실제 항목의 차이가 확인되는 항목입니다. */
function computeDiffs(snap) {
  const out = new Set();
  const nodes = listOf(snap?.nodes); const targets = listOf(snap?.targets);
  /** @param {any[]} arr @param {any} item @returns {any} */
  const find = (arr, item) => arr.find((n) => matches(item, n)) ?? null;
  for (const n of nodes) {
    const layoutHit = n?.source === 'layout' ? n : null;
    const routerHit = find(targets, n);
    const runtimeHit = n?.source === 'layout' ? find(nodes.filter((m) => m?.source === 'runtime'), n) : null;
    if (layoutHit && n.touchable === true && !routerHit) out.add(n);
    if (routerHit && rectDiffers(n, routerHit)) { out.add(n); out.add(routerHit); }
    if (runtimeHit && rectDiffers(n, runtimeHit)) { out.add(n); out.add(runtimeHit); }
  }
  for (const t of targets) {
    const runtimeHit = find(nodes.filter((n) => n?.source === 'runtime'), t);
    const layoutHit = find(nodes.filter((n) => n?.source === 'layout'), t);
    if (t?.touchable !== false && !runtimeHit && !layoutHit) out.add(t);
  }
  return out;
}
/** @param {any} e @returns {string} 입력 한 건의 짧은 요약입니다. */
function briefInput(e) {
  if (!e || typeof e !== 'object') return fmt(e);
  const before = e.screenBefore ?? '미관측';
  const after = e.screenAfter ?? '미관측';
  const head = [e.type != null ? fmt(e.type) : null, Number.isFinite(e.x) && Number.isFinite(e.y) ? `(${e.x}, ${e.y})` : null].filter(Boolean).join(' ');
  const tail = e.pickKey ? `고른 항목 ${fmt(e.pickKey)}` : '';
  return truncate([head, `${fmt(before)} → ${fmt(after)}`, tail].filter(Boolean).join(' · ') || fmt(e));
}

/**
 * @param {HTMLCanvasElement} canvas @param {Document} doc @param {any} shell
 * @param {RoP6AuditApi | null} audit @param {any} win
 * @returns {AuditPanelCtx}
 */
function createPanelCtx(canvas, doc, shell, audit, win) {
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  return {
    canvas, doc, shell, audit, win, ac, signal: ac?.signal, ro: null, mo: null, shellHost: null,
    style: null, overlay: null, panel: null, toggle: null, closeBtn: null, refreshBtn: null, exportBtn: null,
    status: null, summary: null, stackLine: null, inputLine: null, detailBox: null, issueBox: null, nodeBox: null,
    visibleCheck: null, touchCheck: null, targetCheck: null, layoutCheck: null, clipCheck: null,
    searchInput: null, sourceFilter: null, snapshot: null, listItems: [], selected: null, hovered: null,
    diffItems: new Set(), signature: null, timer: null, downloadUrl: null, downloadTimer: null, rafId: null,
    open: false, disposed: false, lastPointKey: '', lastAuditKey: '',
  };
}
/** @param {AuditPanelCtx} ctx @returns {RoP6AuditApi | null} */
function auditApi(ctx) {
  const usable = (/** @type {any} */ v) => (v && (typeof v.snapshot === 'function' || typeof v.pick === 'function') ? v : null);
  const direct = usable(ctx.audit);
  if (direct) return direct;
  try {
    const fromShell = usable(ctx.shell?._rop6Audit);
    if (fromShell) return fromShell;
  } catch { /* expected: frozen shell mock */ }
  try {
    const host = ctx.doc.getElementById?.('rop6-shell');
    return usable(/** @type {any} */ (host)?._rop6Audit);
  } catch { return null; }
}
/** @param {AuditPanelCtx} ctx @param {string} text @returns {void} */
function setStatus(ctx, text) { if (ctx.status) ctx.status.textContent = text; }
/** @param {Document} doc @param {HTMLElement} controls @param {string} label @returns {HTMLInputElement} */
function check(doc, controls, label) {
  const wrap = el(doc, 'label', 'check');
  const input = el(doc, 'input');
  input.type = 'checkbox'; input.checked = true;
  wrap.append(input, el(doc, 'span', '', label)); controls.append(wrap);
  return input;
}
/** @param {Document} doc @param {string} title @returns {{ root: HTMLElement, box: HTMLDivElement }} */
function section(doc, title) {
  const root = el(doc, 'section');
  const box = el(doc, 'div');
  root.append(el(doc, 'h3', '', title), box);
  return { root, box };
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function buildStyle(ctx) {
  const style = el(ctx.doc, 'style');
  style.id = STYLE_ID; style.textContent = CSS;
  ctx.doc.head?.append(style);
  ctx.style = style;
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function buildOverlay(ctx) {
  const overlay = ctx.doc.createElementNS(SVG_NS, 'svg');
  overlay.id = 'rop6-audit-overlay';
  overlay.setAttribute('preserveAspectRatio', 'none');
  overlay.setAttribute('aria-hidden', 'true');
  overlay.style.pointerEvents = 'none';
  overlay.style.display = 'none';
  ctx.overlay = overlay;
}
/** @param {AuditPanelCtx} ctx @returns {HTMLElement | null} */
function shellHostOf(ctx) {
  const candidates = [ctx.shell];
  try { candidates.push(ctx.doc.getElementById?.('rop6-shell')); } catch { /* expected: minimal mock document */ }
  for (const cand of candidates) {
    if (cand && typeof cand.appendChild === 'function' && cand !== ctx.canvas) return cand;
  }
  return ctx.doc.body ?? null;
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function buildToggle(ctx) {
  const toggle = btn(ctx.doc, '', 'UI 검수 열기');
  toggle.id = 'rop6-audit-toggle';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', 'rop6-audit-panel');
  toggle.setAttribute('aria-label', 'UI 검수 패널 열기');
  ctx.toggle = toggle;
  const host = shellHostOf(ctx);
  ctx.shellHost = host;
  if (host) host.appendChild(toggle);
  else ctx.doc.body?.appendChild(toggle);
}
/** @param {AuditPanelCtx} ctx @returns {void} 토글이 셸 다시그리기에 지워진 경우에만 돌려놓습니다. */
function restoreToggle(ctx) {
  const host = ctx.shellHost; const toggle = ctx.toggle;
  if (ctx.disposed || !host || !toggle) return;
  let inside = false;
  try { inside = typeof host.contains === 'function' ? host.contains(toggle) : toggle.parentNode === host; } catch { inside = false; }
  if (!inside) {
    try { host.appendChild(toggle); } catch { /* expected: detached mock host */ }
  }
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function buildPanel(ctx) {
  const doc = ctx.doc;
  const panel = el(doc, 'section');
  panel.id = 'rop6-audit-panel';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'UI 검수 패널');
  const head = el(doc, 'div', 'head');
  head.append(el(doc, 'strong', '', 'UI 검수'));
  const closeBtn = btn(doc, 'rop6-audit-close', '닫기');
  closeBtn.setAttribute('aria-label', 'UI 검수 패널 닫기');
  head.append(closeBtn);
  const body = el(doc, 'div', 'body');
  body.id = 'rop6-audit-panel-body';
  const controls = el(doc, 'div', 'controls');
  const refreshBtn = btn(doc, 'rop6-audit-refresh', '새로고침');
  const exportBtn = btn(doc, 'rop6-audit-export', 'JSON 내려받기');
  exportBtn.id = 'rop6-audit-export';
  controls.append(refreshBtn, exportBtn);
  const visibleCheck = check(doc, controls, '실제 화면');
  const layoutCheck = check(doc, controls, '레이아웃');
  const touchCheck = check(doc, controls, '터치 가능');
  const targetCheck = check(doc, controls, '라우터');
  const clipCheck = check(doc, controls, '클립');
  clipCheck.checked = false;
  const status = el(doc, 'p', 'status', '아직 가져온 정보가 없습니다. 새로고침을 눌러보세요.');
  status.setAttribute('role', 'status');
  const summary = el(doc, 'p', 'summary');
  const stackLine = el(doc, 'p', 'stack-line');
  const inputLine = el(doc, 'p', 'input-line');
  const searchRow = el(doc, 'div', 'searchrow');
  const searchLabel = el(doc, 'label', '', '검색 ');
  const searchInput = el(doc, 'input');
  searchInput.type = 'search';
  searchInput.placeholder = '폼 번호 또는 키 또는 이름';
  searchInput.setAttribute('aria-label', '노드 검색');
  searchLabel.append(searchInput);
  const sourceFilter = el(doc, 'select');
  sourceFilter.setAttribute('aria-label', '출처 필터');
  for (const [value, label] of [['all', '전체'], ['runtime', '실제'], ['layout', '레이아웃'], ['router', '라우터']]) {
    const opt = el(doc, 'option', '', label);
    opt.value = value;
    sourceFilter.append(opt);
  }
  searchRow.append(searchLabel, sourceFilter);
  const legendSec = section(doc, '영역 표시');
  const legend = el(doc, 'ul', 'legend');
  for (const [cls, label] of [
    ['vis', '실제 화면'],
    ['layout', '레이아웃'],
    ['tou', '터치 가능'],
    ['tgt', '라우터 히트'],
    ['diff', '레이아웃 차이'],
    ['clip', '클립'],
  ]) {
    const li = el(doc, 'li');
    const sw = el(doc, 'span', `sw ${cls}`);
    sw.setAttribute('aria-hidden', 'true');
    li.append(sw, el(doc, 'span', '', label));
    legend.append(li);
  }
  legendSec.box.append(legend);
  const detailSec = section(doc, '선택 항목');
  const issueSec = section(doc, '이슈');
  const nodeSec = section(doc, '항목 목록');
  body.append(controls, status, summary, stackLine, inputLine, searchRow, legendSec.root, detailSec.root, issueSec.root, nodeSec.root);
  panel.append(head, body);
  doc.body?.append(panel);
  ctx.panel = panel; ctx.closeBtn = closeBtn; ctx.refreshBtn = refreshBtn; ctx.exportBtn = exportBtn;
  ctx.status = status; ctx.summary = summary; ctx.stackLine = stackLine; ctx.inputLine = inputLine;
  ctx.detailBox = detailSec.box; ctx.issueBox = issueSec.box; ctx.nodeBox = nodeSec.box;
  ctx.visibleCheck = visibleCheck; ctx.touchCheck = touchCheck; ctx.targetCheck = targetCheck;
  ctx.layoutCheck = layoutCheck; ctx.clipCheck = clipCheck; ctx.searchInput = searchInput; ctx.sourceFilter = sourceFilter;
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function cancelAlignRaf(ctx) {
  if (ctx.rafId === null) return;
  const id = ctx.rafId;
  ctx.rafId = null;
  try { ctx.win?.cancelAnimationFrame?.(id); } catch { /* expected: mock window without cancel support */ }
}
/** Canvas content box inside any border, or null when unmeasurable. @param {any} canvas @returns {{ left: number, top: number, width: number, height: number } | null} */
function canvasContentBox(canvas) {
  /** @type {any} */ let r = null;
  try { r = canvas?.getBoundingClientRect?.() ?? null; } catch { r = null; }
  if (!r) return null;
  const bl = Number.isFinite(Number(canvas?.clientLeft)) ? Number(canvas.clientLeft) : 0;
  const bt = Number.isFinite(Number(canvas?.clientTop)) ? Number(canvas.clientTop) : 0;
  const w = Number(canvas?.clientWidth) > 0 ? Number(canvas.clientWidth) : Number(r.width);
  const h = Number(canvas?.clientHeight) > 0 ? Number(canvas.clientHeight) : Number(r.height);
  if (!(w > 0 && h > 0)) return null;
  return { left: Number(r.left || 0) + bl, top: Number(r.top || 0) + bt, width: w, height: h };
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function align(ctx) {
  const overlay = ctx.overlay;
  if (ctx.disposed || !overlay || !ctx.open) return;
  const box = canvasContentBox(ctx.canvas);
  if (!box) { overlay.style.display = 'none'; return; }
  const s = surfaceOf(ctx.snapshot, ctx.canvas);
  const sx = Number(ctx.win?.scrollX) || 0; const sy = Number(ctx.win?.scrollY) || 0;
  overlay.style.display = '';
  overlay.style.left = `${box.left + sx}px`;
  overlay.style.top = `${box.top + sy}px`;
  overlay.style.width = `${box.width}px`;
  overlay.style.height = `${box.height}px`;
  overlay.setAttribute('viewBox', `0 0 ${s.width} ${s.height}`);
}
/** @param {AuditPanelCtx} ctx @param {any} rectValue @param {string} cls @returns {void} */
function addRect(ctx, rectValue, cls) {
  const overlay = ctx.overlay;
  const r = validRect(rectValue);
  if (!overlay || !r) return;
  const rect = ctx.doc.createElementNS(SVG_NS, 'rect');
  rect.setAttribute('x', String(r.x)); rect.setAttribute('y', String(r.y));
  rect.setAttribute('width', String(r.w)); rect.setAttribute('height', String(r.h));
  rect.setAttribute('class', cls);
  overlay.append(rect);
}
/** @param {AuditPanelCtx} ctx @returns {any[]} */
function allItems(ctx) { return [...listOf(ctx.snapshot?.nodes), ...listOf(ctx.snapshot?.targets)]; }
/** @param {AuditPanelCtx} ctx @param {any} item @returns {any} */
function byIdentity(ctx, item) {
  if (!item || typeof item !== 'object') return null;
  const id = identityOf(item);
  const items = allItems(ctx);
  if (id && id !== '||||') {
    const exact = items.find((n) => identityOf(n) === id);
    if (exact) return exact;
  }
  if (item.key) return items.find((n) => n?.key === item.key) ?? null;
  return items.find((n) => matches(item, n)) ?? null;
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function drawNodeLayers(ctx) {
  const nodes = listOf(ctx.snapshot?.nodes);
  if (ctx.layoutCheck?.checked === true) {
    for (const n of nodes) if (n?.source === 'layout' && n?.visible !== false) addRect(ctx, n.rect, 'layout');
  }
  if (ctx.visibleCheck?.checked === true) {
    for (const n of nodes) if (n?.source === 'runtime' && n?.visible === true) addRect(ctx, n.rect, 'vis');
  }
  if (ctx.touchCheck?.checked === true) {
    for (const n of nodes) if (n?.touchable === true) addRect(ctx, n.rect, 'tou');
  }
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function drawTargetLayers(ctx) {
  if (ctx.targetCheck?.checked === true) {
    for (const t of listOf(ctx.snapshot?.targets)) if (t?.visible !== false) addRect(ctx, t.rect, 'tgt');
  }
  for (const n of allItems(ctx)) if (ctx.diffItems.has(n)) addRect(ctx, n.rect, 'diff');
  if (ctx.clipCheck?.checked === true) for (const n of allItems(ctx)) addRect(ctx, n.clip, 'clip');
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function renderOverlay(ctx) {
  const overlay = ctx.overlay;
  if (!overlay || !ctx.snapshot) return;
  overlay.replaceChildren();
  drawNodeLayers(ctx);
  drawTargetLayers(ctx);
  if (ctx.hovered && ctx.hovered !== ctx.selected) addRect(ctx, ctx.hovered.rect, 'hov');
  if (ctx.selected) addRect(ctx, ctx.selected.rect, 'sel');
  const focus = ctx.selected ?? ctx.hovered;
  if (focus) addRect(ctx, focus.clip, 'clip');
}
/** @param {AuditPanelCtx} ctx @param {any} node @returns {string} */
function lastInputFor(ctx, node) {
  const inputs = listOf(ctx.snapshot?.inputs);
  if (!inputs.length) return '미관측';
  const key = node?.key;
  for (let i = inputs.length - 1; i >= 0; i -= 1) {
    const e = inputs[i];
    if (key && e && (e.pickKey === key || e.key === key || e.nodeKey === key || e.targetKey === key)) return briefInput(e);
  }
  return `선택 항목과 연결된 입력 없음 · 마지막 입력 ${briefInput(inputs[inputs.length - 1])}`;
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function renderDetail(ctx) {
  const box = ctx.detailBox;
  if (!box) return;
  const doc = ctx.doc;
  const node = ctx.selected ?? ctx.hovered;
  box.replaceChildren();
  if (!node) {
    box.append(el(doc, 'p', '', '캔버스 위를 가리키거나 클릭하거나 아래 목록에서 고르세요.'));
    return;
  }
  box.append(el(doc, 'p', 'detail-title', `${node.name || node.key || '이름 미관측'} · ${ctx.selected ? '고정됨' : '가리키는 중'}`));
  /** @type {[string, string][]} */
  const rows = [
    ['이름', fmt(node.name)], ['키', fmt(node.key)], ['폼 번호', fmt(node.formId)],
    ['오프셋', fmt(node.offset)], ['등록 번호', fmt(node.regIndex)], ['종류', fmt(node.kind)],
    ['출처', sourceLabel(node.source)], ['보임', yn(node.visible)], ['터치 가능', yn(node.touchable)],
    ['영역', fmtRect(node.rect)], ['클립', fmtRect(node.clip)],
    ['마지막 입력', lastInputFor(ctx, node)],
  ];
  for (const [label, value] of rows) {
    const row = el(doc, 'div', 'row');
    row.append(el(doc, 'span', 'k', label), el(doc, 'span', 'v', value));
    box.append(row);
  }
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function renderSummary(ctx) {
  const { summary, stackLine, inputLine } = ctx;
  if (!summary || !stackLine || !inputLine) return;
  if (!ctx.snapshot) {
    summary.textContent = '새로고침을 눌러 화면 정보를 가져오세요.';
    stackLine.textContent = '';
    inputLine.textContent = '';
    return;
  }
  const s = ctx.snapshot;
  const surf = surfaceOf(s, ctx.canvas);
  const nodes = listOf(s.nodes); const targets = listOf(s.targets);
  const runtimeCount = nodes.filter((n) => n?.source === 'runtime').length;
  const layoutCount = nodes.filter((n) => n?.source === 'layout').length;
  summary.textContent = `화면 ${fmt(s.screen)} · 모드 ${fmt(s.mode)} · ${surf.width}×${surf.height} · 노드 ${nodes.length} (실제 ${runtimeCount} · 레이아웃 ${layoutCount}) · 라우터 ${targets.length} · 이슈 ${listOf(s.issues).length} · 그림 ${Array.isArray(s.draws) ? s.draws.length : '미관측'}`;
  const stack = Array.isArray(s.stack) ? s.stack : null;
  stackLine.textContent = stack
    ? `스택 ${stack.length > 0 ? stack.map((e) => `${fmt(e?.formId)}${e?.source ? ` ${fmt(e.source)}` : ''}`).join(' › ') : '없음'}`
    : '스택 미관측';
  const inputs = Array.isArray(s.inputs) ? s.inputs : null;
  inputLine.textContent = inputs
    ? `마지막 입력 ${inputs.length > 0 ? briefInput(inputs[inputs.length - 1]) : '없음'}`
    : '마지막 입력 미관측';
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function renderIssues(ctx) {
  const box = ctx.issueBox;
  if (!box) return;
  if (!ctx.snapshot) { box.textContent = '미관측'; return; }
  const s = ctx.snapshot;
  box.replaceChildren();
  if (!Array.isArray(s.issues)) { box.append(el(ctx.doc, 'p', '', '미관측')); return; }
  if (s.issues.length === 0) { box.append(el(ctx.doc, 'p', '', '없음')); return; }
  const ul = el(ctx.doc, 'ul');
  for (const iss of s.issues.slice(0, 100)) {
    const text = typeof iss === 'string' ? iss : [iss?.code, iss?.key, iss?.message, iss?.detail].filter((v) => typeof v === 'string' && v !== '').join(' · ') || fmt(iss);
    ul.append(el(ctx.doc, 'li', '', truncate(text)));
  }
  box.append(ul);
  if (s.issues.length > 100) box.append(el(ctx.doc, 'p', '', `이하 ${s.issues.length - 100}건은 생략했습니다.`));
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function renderNodeList(ctx) {
  const box = ctx.nodeBox;
  if (!box) return;
  if (!ctx.snapshot) { ctx.listItems = []; box.textContent = '미관측'; return; }
  const s = ctx.snapshot;
  box.replaceChildren();
  const items = allItems(ctx);
  const query = (ctx.searchInput?.value ?? '').trim().toLowerCase();
  const sourceValue = ctx.sourceFilter?.value ?? 'all';
  const shown = items.filter((n) => {
    if (!n || typeof n !== 'object') return false;
    if (sourceValue !== 'all' && n.source !== sourceValue) return false;
    if (!query) return true;
    return [n.key, n.name, n.formId, n.regIndex, n.offset].some((v) => String(v ?? '').toLowerCase().includes(query));
  });
  ctx.listItems = [];
  if (!Array.isArray(s.nodes) && !Array.isArray(s.targets)) box.append(el(ctx.doc, 'p', '', '미관측'));
  else if (items.length === 0) box.append(el(ctx.doc, 'p', '', '없음'));
  else if (shown.length === 0) box.append(el(ctx.doc, 'p', '', '검색 결과 없음'));
  else {
    const capped = shown.slice(0, 500);
    ctx.listItems = capped;
    const ul = el(ctx.doc, 'ul');
    for (let index = 0; index < capped.length; index += 1) {
      const n = capped[index];
      const label = `${sourceLabel(n.source)} · ${n.name || '이름 미관측'} · ${n.key || '키 미관측'} · 폼 ${fmt(n.formId)}${n.regIndex != null ? ` · 등록 ${fmt(n.regIndex)}` : ''}`;
      const b = btn(ctx.doc, 'node-btn', label);
      b.dataset.auditIndex = String(index);
      if (n === ctx.selected) b.classList.add('is-selected');
      b.setAttribute('aria-pressed', String(n === ctx.selected));
      const li = el(ctx.doc, 'li');
      li.append(b); ul.append(li);
    }
    box.append(ul);
    if (shown.length > capped.length) box.append(el(ctx.doc, 'p', '', `이하 ${shown.length - capped.length}건은 생략했습니다.`));
  }
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function renderInfo(ctx) {
  renderSummary(ctx);
  renderIssues(ctx);
  renderNodeList(ctx);
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function renderAll(ctx) { renderInfo(ctx); renderDetail(ctx); renderOverlay(ctx); align(ctx); }
/** @param {AuditPanelCtx} ctx @param {any} node @returns {void} */
function select(ctx, node) {
  if (ctx.disposed || !node) return;
  ctx.selected = node; ctx.hovered = node;
  ctx.lastPointKey = '';
  renderInfo(ctx); renderDetail(ctx); renderOverlay(ctx);
  setStatus(ctx, `고정함 · ${node.name || node.key || '이름 미관측'}`);
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function clearHover(ctx) {
  const had = ctx.hovered;
  ctx.hovered = null;
  if (had && had !== ctx.selected) { renderOverlay(ctx); renderDetail(ctx); }
}
/** @param {AuditPanelCtx} ctx @param {string} message @returns {void} */
function failRefresh(ctx, message) {
  ctx.snapshot = null; ctx.selected = null; ctx.hovered = null; ctx.signature = null;
  ctx.diffItems = new Set();
  ctx.overlay?.replaceChildren();
  renderAll(ctx);
  setStatus(ctx, message);
}
/** @param {any} snap @returns {string | null} Structural signature excluding inputs and draws. */
function structuralSignature(snap) {
  try { return JSON.stringify({ ...snap, inputs: undefined, draws: undefined }); }
  catch { return null; }
}
/** @param {AuditPanelCtx} ctx @param {boolean} [quiet] @returns {boolean} */
function refresh(ctx, quiet = false) {
  if (ctx.disposed) return false;
  try {
    const api = auditApi(ctx);
    const snap = api?.snapshot?.();
    if (!snap || typeof snap !== 'object') {
      failRefresh(ctx, '스냅샷을 가져오지 못했습니다. 미관측입니다.');
      return false;
    }
    const signature = structuralSignature(snap);
    if (quiet && signature !== null && signature === ctx.signature) {
      ctx.snapshot = snap;
      renderSummary(ctx);
      renderDetail(ctx);
      return true;
    }
    const prevSelected = ctx.selected; const prevHovered = ctx.hovered;
    ctx.snapshot = snap;
    ctx.signature = signature;
    ctx.diffItems = computeDiffs(snap);
    ctx.selected = prevSelected ? byIdentity(ctx, prevSelected) : null;
    ctx.hovered = prevHovered ? byIdentity(ctx, prevHovered) : null;
    renderAll(ctx);
    if (!quiet) setStatus(ctx, `갱신함 · 노드 ${listOf(snap.nodes).length} · 라우터 대상 ${listOf(snap.targets).length} · 이슈 ${listOf(snap.issues).length}건`);
    return true;
  } catch (err) {
    failRefresh(ctx, `갱신에 실패했습니다 · ${truncate(err instanceof Error ? err.message : String(err))}`);
    return false;
  }
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function stopAuto(ctx) {
  if (ctx.timer !== null) { clearInterval(ctx.timer); ctx.timer = null; }
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function startAuto(ctx) {
  stopAuto(ctx);
  if (typeof ctx.win?.setInterval !== 'function') return;
  ctx.timer = ctx.win.setInterval(() => {
    if (ctx.disposed || !ctx.open) return;
    try { if (ctx.doc.visibilityState === 'hidden') return; } catch { /* expected: minimal mock document */ }
    refresh(ctx, true);
  }, AUTO_MS);
}
/** @param {AuditPanelCtx} ctx @param {{ clientX: number, clientY: number }} e @returns {{ x: number, y: number } | null} */
function designPoint(ctx, e) {
  const s = surfaceOf(ctx.snapshot, ctx.canvas);
  const box = canvasContentBox(ctx.canvas);
  const cx = Number(e?.clientX); const cy = Number(e?.clientY);
  if (box && Number.isFinite(cx) && Number.isFinite(cy)) {
    return { x: ((cx - box.left) * s.width) / box.width, y: ((cy - box.top) * s.height) / box.height };
  }
  const ox = Number(/** @type {any} */ (e)?.offsetX); const oy = Number(/** @type {any} */ (e)?.offsetY);
  if (Number.isFinite(ox) && Number.isFinite(oy)) {
    if (box) return { x: (ox * s.width) / box.width, y: (oy * s.height) / box.height };
    return { x: ox, y: oy };
  }
  return null;
}
/** @param {AuditPanelCtx} ctx @param {number} x @param {number} y @returns {any} */
function pickNode(ctx, x, y) {
  if (ctx.snapshot) {
    try {
      const picked = pickRoP6Ui(ctx.snapshot, x, y);
      return picked ? (byIdentity(ctx, picked) ?? picked) : null;
    } catch { return null; }
  }
  const api = auditApi(ctx);
  if (typeof api?.pick !== 'function') return null;
  const auditKey = `${Math.round(x)}|${Math.round(y)}`;
  if (auditKey === ctx.lastAuditKey) return null;
  ctx.lastAuditKey = auditKey;
  try {
    const picked = api.pick(x, y);
    if (picked && typeof picked === 'object') return byIdentity(ctx, picked) ?? picked;
  } catch { return null; }
  return null;
}
/** @param {AuditPanelCtx} ctx @param {{ clientX: number, clientY: number }} e @param {boolean} pin @returns {void} */
function onCanvas(ctx, e, pin) {
  if (ctx.disposed || !ctx.open) return;
  const p = designPoint(ctx, e);
  if (!p) return;
  const pointKey = `${pin ? '고정' : '이동'}|${Math.round(p.x * 10)}|${Math.round(p.y * 10)}`;
  if (pointKey === ctx.lastPointKey) return;
  if (!ctx.snapshot && !refresh(ctx)) { ctx.lastPointKey = pointKey; return; }
  const node = pickNode(ctx, p.x, p.y);
  const prevKey = (pin ? ctx.selected : ctx.hovered)?.key ?? null;
  const nextKey = node?.key ?? null;
  if (pin) ctx.selected = node;
  ctx.hovered = node;
  ctx.lastPointKey = pointKey;
  const px = Math.round(p.x * 10) / 10; const py = Math.round(p.y * 10) / 10;
  setStatus(ctx, `(${px}, ${py}) · ${node ? (node.name || node.key || '이름 미관측') : '선택할 항목 없음'}`);
  if (!pin && prevKey === nextKey) return;
  renderOverlay(ctx); renderDetail(ctx);
  if (pin) renderInfo(ctx);
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function releaseDownloadUrl(ctx) {
  if (ctx.downloadTimer !== null) { clearTimeout(ctx.downloadTimer); ctx.downloadTimer = null; }
  if (ctx.downloadUrl) { try { URL.revokeObjectURL(ctx.downloadUrl); } catch { /* expected: mock URL */ } ctx.downloadUrl = null; }
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function download(ctx) {
  if (ctx.disposed) return;
  if (!refresh(ctx)) return;
  try {
    releaseDownloadUrl(ctx);
    ctx.downloadUrl = URL.createObjectURL(new Blob([JSON.stringify(ctx.snapshot, null, 2)], { type: 'application/json' }));
    const a = ctx.doc.createElement('a');
    a.href = ctx.downloadUrl; a.download = 'rop6-ui-audit.json';
    ctx.doc.body?.append(a); a.click(); a.remove();
    ctx.downloadTimer = setTimeout(() => releaseDownloadUrl(ctx), 1000);
    setStatus(ctx, 'JSON을 내려받았습니다.');
  } catch (err) {
    setStatus(ctx, `내려받기에 실패했습니다 · ${truncate(err instanceof Error ? err.message : String(err))}`);
  }
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function ensureCanvasVisible(ctx) {
  let r = null;
  try { r = ctx.canvas?.getBoundingClientRect?.() ?? null; } catch { r = null; }
  if (!r || !r.width || !r.height) return;
  const vw = Number(ctx.win?.innerWidth);
  const vh = Number(ctx.win?.innerHeight);
  if (!(vw > 0) || !(vh > 0)) return;
  const right = r.left + r.width;
  const bottom = r.top + r.height;
  if (r.left >= 0 && r.top >= 0 && right <= vw && bottom <= vh) return;
  if (typeof ctx.canvas.scrollIntoView !== 'function') return;
  try {
    ctx.canvas.scrollIntoView({ block: r.height > vh ? 'start' : 'nearest', inline: 'nearest', behavior: 'instant' });
  } catch { /* expected: mock canvas without usable scroll support */ }
}
/** @param {AuditPanelCtx} ctx @param {boolean} open @returns {void} */
function setOpen(ctx, open) {
  if (ctx.disposed) return;
  cancelAlignRaf(ctx);
  ctx.open = open;
  if (ctx.panel) ctx.panel.hidden = !open;
  if (ctx.toggle) {
    ctx.toggle.setAttribute('aria-expanded', String(open));
    ctx.toggle.setAttribute('aria-label', open ? 'UI 검수 패널 닫기' : 'UI 검수 패널 열기');
    ctx.toggle.textContent = open ? 'UI 검수 닫기' : 'UI 검수 열기';
  }
  if (open) {
    if (ctx.overlay && ctx.doc.body) ctx.doc.body.append(ctx.overlay);
    refresh(ctx);
    startAuto(ctx);
    ensureCanvasVisible(ctx);
    align(ctx);
    const raf = ctx.win?.requestAnimationFrame;
    if (typeof raf === 'function') ctx.rafId = raf.call(ctx.win, () => { ctx.rafId = null; align(ctx); });
  } else {
    stopAuto(ctx);
    clearHover(ctx);
    ctx.overlay?.remove();
    ctx.lastPointKey = '';
  }
}
/** @param {AuditPanelCtx} ctx @param {Event} e @returns {void} */
function onNodeListClick(ctx, e) {
  /** @type {any} */ let node = e.target;
  while (node && node !== ctx.nodeBox) {
    const index = node.dataset?.auditIndex;
    if (index != null) {
      const item = ctx.listItems[Number(index)];
      if (item) select(ctx, item);
      return;
    }
    node = node.parentNode;
  }
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function wire(ctx) {
  const { toggle, closeBtn, refreshBtn, exportBtn, visibleCheck, touchCheck, targetCheck, layoutCheck, clipCheck, searchInput, sourceFilter, nodeBox, canvas, win, signal } = ctx;
  if ([toggle, closeBtn, refreshBtn, exportBtn, visibleCheck, touchCheck, targetCheck, layoutCheck, clipCheck, searchInput, sourceFilter, nodeBox].some((v) => !v)) return;
  toggle.addEventListener('click', () => setOpen(ctx, !ctx.open), { signal });
  closeBtn.addEventListener('click', () => setOpen(ctx, false), { signal });
  refreshBtn.addEventListener('click', () => { refresh(ctx); }, { signal });
  exportBtn.addEventListener('click', () => download(ctx), { signal });
  for (const input of [visibleCheck, touchCheck, targetCheck, layoutCheck, clipCheck]) {
    input.addEventListener('change', () => renderOverlay(ctx), { signal });
  }
  searchInput.addEventListener('keydown', (e) => e.stopPropagation(), { signal });
  searchInput.addEventListener('keyup', (e) => e.stopPropagation(), { signal });
  searchInput.addEventListener('input', (e) => { e.stopPropagation(); renderNodeList(ctx); }, { signal });
  sourceFilter.addEventListener('keydown', (e) => e.stopPropagation(), { signal });
  sourceFilter.addEventListener('keyup', (e) => e.stopPropagation(), { signal });
  sourceFilter.addEventListener('change', (e) => { e.stopPropagation(); renderNodeList(ctx); }, { signal });
  nodeBox.addEventListener('click', (e) => onNodeListClick(ctx, e), { signal });
  canvas.addEventListener('pointermove', (e) => onCanvas(ctx, e, false), { passive: true, signal });
  canvas.addEventListener('mousemove', (e) => onCanvas(ctx, e, false), { passive: true, signal });
  canvas.addEventListener('pointerdown', (e) => onCanvas(ctx, e, true), { passive: true, signal });
  canvas.addEventListener('click', (e) => onCanvas(ctx, e, true), { passive: true, signal });
  canvas.addEventListener('pointerleave', () => clearHover(ctx), { passive: true, signal });
  canvas.addEventListener('mouseout', () => clearHover(ctx), { passive: true, signal });
  win?.addEventListener?.('resize', () => align(ctx), { passive: true, signal });
  win?.addEventListener?.('scroll', () => align(ctx), { passive: true, signal });
  win?.visualViewport?.addEventListener?.('resize', () => align(ctx), { passive: true, signal });
  win?.visualViewport?.addEventListener?.('scroll', () => align(ctx), { passive: true, signal });
  if (typeof ResizeObserver === 'function') {
    ctx.ro = new ResizeObserver(() => align(ctx));
    ctx.ro.observe(canvas);
  }
  if (typeof MutationObserver === 'function' && ctx.shellHost && ctx.shellHost !== ctx.doc.body) {
    ctx.mo = new MutationObserver(() => restoreToggle(ctx));
    ctx.mo.observe(ctx.shellHost, { childList: true });
  }
}
/** @param {AuditPanelCtx} ctx @returns {void} */
function disposePanel(ctx) {
  if (ctx.disposed) return;
  ctx.disposed = true;
  stopAuto(ctx);
  cancelAlignRaf(ctx);
  try { ctx.ac?.abort(); } catch { /* expected: mock AbortController */ }
  ctx.ro?.disconnect();
  ctx.mo?.disconnect();
  releaseDownloadUrl(ctx);
  ctx.toggle?.remove();
  ctx.panel?.remove();
  ctx.overlay?.remove();
  ctx.style?.remove();
  ctx.snapshot = ctx.selected = ctx.hovered = null;
}
/** @param {Document} doc @returns {boolean} */
function panelBlocked(doc) {
  try {
    if (doc.documentElement?.dataset?.inspect !== '1') return true;
    return Boolean(doc.getElementById?.('rop6-audit-panel') || doc.getElementById?.('rop6-audit-toggle'));
  } catch { return true; }
}
/**
 * 검수 패널을 마운트합니다.
 * @param {RoP6AuditOptions} [options]
 * @returns {(() => void) | null} 해제 함수이며 마운트할 수 없으면 null입니다.
 */
export function mountRoP6AuditPanel(options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const canvas = opts.canvas ?? null;
  const doc = canvas?.ownerDocument ?? (typeof document !== 'undefined' ? document : null);
  if (!canvas || !doc || !doc.body || typeof doc.createElement !== 'function') return null;
  if (panelBlocked(doc)) return null;
  const win = doc.defaultView ?? (typeof window !== 'undefined' ? window : null);
  const ctx = createPanelCtx(canvas, doc, opts.shell ?? null, opts.audit ?? null, win);
  try {
    buildStyle(ctx);
    buildOverlay(ctx);
    buildToggle(ctx);
    buildPanel(ctx);
    wire(ctx);
    renderAll(ctx);
  } catch {
    try { disposePanel(ctx); } catch { /* expected: cleanup stays best effort */ }
    return null;
  }
  return () => disposePanel(ctx);
}
