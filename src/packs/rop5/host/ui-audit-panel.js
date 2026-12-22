// @ts-check
/**
 * Pack 5 UI 검수 패널 (`?game=5&inspect=1`에서만 노출). 캔버스 위 SVG
 * 오버레이와 우측 패널로 실제 컨트롤(`nodes`)과 라우터 히트 영역
 * (`targets`)을 읽기 전용으로 보여줍니다. 게임 입력은 막지 않고
 * (passive 관찰만), 스냅샷은 새로고침 때만 가져와 캐시하며, 픽은
 * 캐시본에 `pickRoP5Ui`를 적용합니다. 관측되지 않은 값은 `미관측`.
 */
import { pickRoP5Ui } from './ui-audit.js';

/** @typedef {{ snapshot?: () => any }} RoP5AuditApi */
/** @typedef {{ canvas?: HTMLCanvasElement | null, shell?: any, audit?: RoP5AuditApi | null }} RoP5AuditOptions */
/** @typedef {{ x: number, y: number, w: number, h: number }} UiRect */
/**
 * 패널 공유 상태. 요소 필드는 빌드 전에 null이며 빌드 후 채워집니다.
 * @typedef {Object} AuditPanelCtx
 * @property {HTMLCanvasElement} canvas
 * @property {Document} doc
 * @property {any} shell
 * @property {RoP5AuditApi | null} audit
 * @property {any} win
 * @property {AbortController} ac
 * @property {AbortSignal} signal
 * @property {ResizeObserver | null} ro
 * @property {HTMLStyleElement | null} style
 * @property {SVGSVGElement | null} overlay
 * @property {HTMLElement | null} panel
 * @property {HTMLDivElement | null} panelBody
 * @property {HTMLButtonElement | null} toggle
 * @property {HTMLButtonElement | null} refreshBtn
 * @property {HTMLButtonElement | null} downloadBtn
 * @property {HTMLParagraphElement | null} status
 * @property {HTMLParagraphElement | null} summary
 * @property {HTMLParagraphElement | null} stackLine
 * @property {HTMLParagraphElement | null} runtimeLine
 * @property {HTMLParagraphElement | null} inputLine
 * @property {HTMLDivElement | null} detailBox
 * @property {HTMLDivElement | null} issueBox
 * @property {HTMLDivElement | null} nodeBox
 * @property {HTMLInputElement | null} visibleCheck
 * @property {HTMLInputElement | null} touchCheck
 * @property {HTMLInputElement | null} searchInput
 * @property {string} searchQuery
 * @property {any} snapshot
 * @property {any} selected
 * @property {any} hovered
 * @property {string | null} downloadUrl
 * @property {number | null} downloadTimer
 * @property {number | null} rafId
 * @property {boolean} disposed
 */
const SVG_NS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'rop5-audit-panel-style';
const ASSET_KEYS = [
  'spriteSetId', 'spriteIndex', 'imageSetId', 'imageIndex', 'baseImg', 'buttonMode', 'animCut',
  'asset', 'assets', 'sprite', 'image', 'imageKey', 'setNo', 'dataIdx', 'cutIdx',
];
const CSS = `
#rop5-audit-overlay{position:absolute;inset:auto;display:block;pointer-events:none;overflow:hidden;z-index:9998}
#rop5-audit-overlay rect{fill:none;stroke-width:2;vector-effect:non-scaling-stroke}
#rop5-audit-overlay .vis{stroke:#22d3ee;stroke-opacity:.8} #rop5-audit-overlay .tou{stroke:#e879f9;stroke-dasharray:6 3}
#rop5-audit-overlay .tgt{stroke:#fb7185;stroke-dasharray:2 3} #rop5-audit-overlay .hov{stroke:#fbbf24;stroke-width:3;stroke-dasharray:2 2}
#rop5-audit-overlay .sel{stroke:#ef4444;stroke-width:3} #rop5-audit-overlay .clip{stroke:#fff;stroke-width:1;stroke-dasharray:1 3;opacity:.65}
#rop5-audit-panel{position:fixed;top:10px;right:10px;width:min(340px,calc(100vw - 20px));z-index:9999;
 font:13px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:#e5e7eb;background:rgba(15,23,42,.96);border:1px solid #475569;border-radius:10px;box-shadow:0 8px 28px rgba(0,0,0,.45)}
#rop5-audit-panel *{box-sizing:border-box} #rop5-audit-panel .head{display:flex;padding:4px}
#rop5-audit-panel button{font:inherit;color:#e5e7eb;background:#1e293b;border:1px solid #475569;border-radius:6px;padding:4px 10px;cursor:pointer}
#rop5-audit-panel button:hover{background:#334155} #rop5-audit-panel button:focus-visible{outline:2px solid #22d3ee;outline-offset:1px}
#rop5-audit-panel .rop5-audit-toggle{flex:1;text-align:left;font-weight:700} #rop5-audit-panel .body{padding:2px 10px 10px;max-height:calc(100dvh - 70px);overflow:auto}
#rop5-audit-panel .controls{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin:2px 0 6px} #rop5-audit-panel .check{display:inline-flex;gap:5px;align-items:center;cursor:pointer}
#rop5-audit-panel .rop5-audit-search{display:flex;gap:6px;align-items:center;margin:4px 0} #rop5-audit-panel .rop5-audit-search input{flex:1;min-width:0;font:inherit;color:#e5e7eb;background:#1e293b;border:1px solid #475569;border-radius:6px;padding:4px 8px}
#rop5-audit-panel p{margin:3px 0;overflow-wrap:anywhere} #rop5-audit-panel .status{color:#fcd34d;white-space:pre-line}
#rop5-audit-panel h3{font-size:12px;margin:10px 0 2px;color:#93c5fd} #rop5-audit-panel ul{margin:2px 0;padding-left:17px}
#rop5-audit-panel .node-btn{display:block;width:100%;text-align:left;margin:2px 0;overflow-wrap:anywhere}
#rop5-audit-panel .node-btn.is-selected{border-color:#ef4444;background:#450a0a} #rop5-audit-panel .detail-title{font-weight:700;color:#fde68a}
#rop5-audit-panel .row{display:flex;gap:6px;margin:2px 0;overflow-wrap:anywhere} #rop5-audit-panel .k{flex:0 0 76px;color:#94a3b8} #rop5-audit-panel .v{flex:1;min-width:0}
@media (max-width:640px){#rop5-audit-panel{top:auto;bottom:8px;left:8px;right:8px;width:auto} #rop5-audit-panel .body{max-height:46dvh}}
@media (max-width:640px){
 html[data-pack="5"][data-inspect="1"]:has(#rop5-audit-panel) body{flex-direction:column;align-items:stretch;justify-content:flex-start}
 html[data-pack="5"][data-inspect="1"]:has(#rop5-audit-panel) .stage{width:100%;max-width:none;min-height:0}
 html[data-pack="5"][data-inspect="1"]:has(#rop5-audit-panel) .stage>*{max-width:100%}
 html[data-pack="5"][data-inspect="1"]:has(#rop5-audit-panel) .frame-wrap{width:min(100%,calc((54dvh - 61px) * (960 / 640)));max-width:100%;margin-inline:auto}
 html[data-pack="5"][data-inspect="1"]:has(#rop5-audit-panel) #rop5-shell{width:100%;max-width:100%;min-width:0;box-sizing:border-box;overflow-wrap:anywhere}
}
@media (min-width:641px) and (max-width:1180px), (max-width:1180px) and (orientation:landscape){
 html[data-pack="5"][data-inspect="1"]:has(#rop5-audit-panel) body{flex-direction:row;align-items:stretch;justify-content:center;padding-right:calc(min(280px,34vw) + 16px)}
 html[data-pack="5"][data-inspect="1"]:has(#rop5-audit-panel) #rop5-audit-panel{width:min(280px,34vw);right:8px;top:8px;left:auto;bottom:auto}
 html[data-pack="5"][data-inspect="1"]:has(#rop5-audit-panel) #rop5-audit-panel .body{max-height:calc(100dvh - 70px)}
 html[data-pack="5"][data-inspect="1"]:has(#rop5-audit-panel) .stage{flex:1 1 auto;min-width:0;max-width:none;min-height:100dvh}
 html[data-pack="5"][data-inspect="1"]:has(#rop5-audit-panel) .stage>*{max-width:100%}
 html[data-pack="5"][data-inspect="1"]:has(#rop5-audit-panel) .frame-wrap{width:min(100%,calc((100dvh - 24px) * (960 / 640)));max-width:100%;margin-inline:auto}
 html[data-pack="5"][data-inspect="1"]:has(#rop5-audit-panel) #rop5-shell{flex:0 1 200px;min-width:0;max-width:200px;max-height:calc(100dvh - 16px);box-sizing:border-box;overflow-y:auto;overflow-wrap:anywhere}
}`;

/** @template {keyof HTMLElementTagNameMap} T @param {Document} doc @param {T} tag @param {string} [cls] @param {string} [text] @returns {HTMLElementTagNameMap[T]} */
function el(doc, tag, cls = '', text = '') {
  const node = doc.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}
/** @param {string} s @returns {string} */
function truncate(s) { return s.length > 240 ? `${s.slice(0, 240)}…` : s; }
/** @param {any} v @returns {string} */
function fmt(v) {
  if (v === undefined || v === '') return '미관측';
  if (v === null) return '없음';
  if (typeof v === 'object') {
    try { return truncate(JSON.stringify(v) ?? '미관측'); } catch { return '표시 불가'; } // 순환 참조 등
  }
  return truncate(String(v));
}
/** @param {any} r @returns {string} */
function fmtRect(r) {
  return r && typeof r === 'object' ? `x=${fmt(r.x)} · y=${fmt(r.y)} · w=${fmt(r.w)} · h=${fmt(r.h)}` : fmt(r);
}
/** @param {any} r @returns {UiRect | null} */
function validRect(r) {
  if (!r || typeof r !== 'object') return null;
  const { x, y, w, h } = r;
  return [x, y, w, h].every((n) => Number.isFinite(n)) && w > 0 && h > 0 ? { x, y, w, h } : null;
}
/** @param {any} snap @param {HTMLCanvasElement} canvas @returns {{ width: number, height: number }} 스냅샷 표면, 없으면 캔버스 저장 크기/기본값. */
function surfaceOf(snap, canvas) {
  const s = snap?.surface;
  if (s && Number.isFinite(s.width) && Number.isFinite(s.height) && s.width > 0 && s.height > 0) return { width: s.width, height: s.height };
  return { width: canvas.width > 0 ? canvas.width : 960, height: canvas.height > 0 ? canvas.height : 640 };
}
/** @param {any} v @returns {any[]} */
function listOf(v) { return Array.isArray(v) ? v : []; }
/** @param {any} e @returns {string} 입력 기록 한 건의 짧은 요약. */
function briefInput(e) {
  if (!e || typeof e !== 'object') return fmt(e);
  /** @type {string[]} */ const parts = [];
  for (const k of ['type', 'phase', 'x', 'y', 'pickKey', 'key', 'nodeKey', 'screenBefore', 'screenAfter', 't']) {
    if (k in e) parts.push(`${k}=${fmt(e[k])}`);
  }
  return truncate(parts.join(' · ') || fmt(e));
}
/** @param {any} n @returns {string} 노드에 실린 자산 식별자 요약. */
function assetText(n) {
  const parts = ASSET_KEYS.filter((k) => k in n).map((k) => `${k}=${fmt(n[k])}`);
  return parts.length > 0 ? truncate(parts.join('; ')) : '미관측';
}
/** @param {any} n @returns {any} 항목의 히트 영역(대상은 hitRect 우선). */
function hitRectOf(n) { return n?.source === 'router-rows' ? (n.hitRect ?? n.rect) : n.rect; }

/**
 * @param {HTMLCanvasElement} canvas @param {Document} doc @param {any} shell
 * @param {RoP5AuditApi | null} audit @param {any} win
 * @returns {AuditPanelCtx} 초기 공유 상태.
 */
function createPanelCtx(canvas, doc, shell, audit, win) {
  const ac = new AbortController();
  return {
    canvas, doc, shell, audit, win, ac, signal: ac.signal, ro: null,
    style: null, overlay: null, panel: null, panelBody: null, toggle: null,
    refreshBtn: null, downloadBtn: null, status: null, summary: null, stackLine: null,
    runtimeLine: null, inputLine: null, detailBox: null, issueBox: null, nodeBox: null,
    visibleCheck: null, touchCheck: null, searchInput: null, searchQuery: '', snapshot: null, selected: null, hovered: null,
    downloadUrl: null, downloadTimer: null, rafId: null, disposed: false,
  };
}

/** @param {AuditPanelCtx} ctx @param {string} text @returns {void} 상태 문장을 바꿉니다. */
function setStatus(ctx, text) {
  if (ctx.status) ctx.status.textContent = text;
}

/** @param {Document} doc @param {string} cls @param {string} label @returns {HTMLButtonElement} */
function btn(doc, cls, label) {
  const b = el(doc, 'button', cls, label);
  b.type = 'button';
  return b;
}

/** @param {Document} doc @param {HTMLElement} controls @param {string} label @returns {HTMLInputElement} 체크박스 컨트롤을 추가합니다. */
function check(doc, controls, label) {
  const wrap = el(doc, 'label', 'check');
  const input = el(doc, 'input');
  input.type = 'checkbox'; input.checked = true;
  wrap.append(input, el(doc, 'span', '', label)); controls.append(wrap);
  return input;
}

/** @param {Document} doc @param {string} title @returns {{ root: HTMLElement, box: HTMLDivElement }} 제목 있는 섹션. */
function section(doc, title) {
  const root = el(doc, 'section');
  const box = el(doc, 'div');
  root.append(el(doc, 'h3', '', title), box);
  return { root, box };
}

/** @param {AuditPanelCtx} ctx @returns {void} */
function buildStyle(ctx) {
  const style = el(ctx.doc, 'style');
  style.id = STYLE_ID; style.textContent = CSS; ctx.doc.head?.append(style);
  ctx.style = style;
}

/** @param {AuditPanelCtx} ctx @returns {void} */
function buildOverlay(ctx) {
  const overlay = ctx.doc.createElementNS(SVG_NS, 'svg');
  overlay.id = 'rop5-audit-overlay';
  overlay.setAttribute('preserveAspectRatio', 'none'); overlay.setAttribute('aria-hidden', 'true');
  ctx.overlay = overlay;
}

/** @param {AuditPanelCtx} ctx @returns {void} 패널 DOM을 만들고 문서에 붙입니다. */
function buildPanel(ctx) {
  const doc = ctx.doc;
  const panel = el(doc, 'section');
  panel.id = 'rop5-audit-panel';
  const head = el(doc, 'div', 'head');
  const body = el(doc, 'div', 'body');
  body.id = 'rop5-audit-panel-body'; body.hidden = true; // 처음에는 접혀 있음
  const toggle = btn(doc, 'rop5-audit-toggle', 'UI 검수 열기');
  toggle.setAttribute('aria-expanded', 'false'); toggle.setAttribute('aria-controls', body.id);
  head.append(toggle);
  const controls = el(doc, 'div', 'controls');
  const refreshBtn = btn(doc, 'rop5-audit-refresh', '새로고침');
  const downloadBtn = btn(doc, 'rop5-audit-download', '내려받기');
  controls.append(refreshBtn, downloadBtn);
  const visibleCheck = check(doc, controls, '보이는 영역');
  const touchCheck = check(doc, controls, '터치 영역');
  const status = el(doc, 'p', 'status', '아직 가져온 정보가 없습니다. 새로고침을 눌러보세요.');
  const [summary, stackLine, runtimeLine, inputLine] = [el(doc, 'p'), el(doc, 'p'), el(doc, 'p'), el(doc, 'p')];
  const detailSec = section(doc, '상세');
  const issueSec = section(doc, '이슈');
  const nodeSec = section(doc, '노드 목록');
  const searchWrap = el(doc, 'label', 'rop5-audit-search');
  const searchInput = el(doc, 'input');
  searchInput.type = 'search'; searchInput.placeholder = '키 또는 이름'; searchInput.setAttribute('aria-label', '노드 검색');
  searchWrap.append(el(doc, 'span', '', '노드 검색'), searchInput);
  nodeSec.root.insertBefore(searchWrap, nodeSec.box); // 목록 박스와 분리해 재렌더에도 검색창이 남게 합니다.
  body.append(controls, status, summary, stackLine, runtimeLine, inputLine, detailSec.root, issueSec.root, nodeSec.root);
  panel.append(head, body);
  if (ctx.overlay) doc.body.append(ctx.overlay, panel);
  else doc.body.append(panel);
  ctx.panel = panel; ctx.panelBody = body; ctx.toggle = toggle;
  ctx.refreshBtn = refreshBtn; ctx.downloadBtn = downloadBtn;
  ctx.status = status; ctx.summary = summary; ctx.stackLine = stackLine;
  ctx.runtimeLine = runtimeLine; ctx.inputLine = inputLine;
  ctx.detailBox = detailSec.box; ctx.issueBox = issueSec.box; ctx.nodeBox = nodeSec.box;
  ctx.visibleCheck = visibleCheck; ctx.touchCheck = touchCheck; ctx.searchInput = searchInput;
}

/** Content-box of the canvas (excludes CSS borders via clientLeft/Top/Width/Height). @param {HTMLCanvasElement} canvas @returns {{ left: number, top: number, width: number, height: number }} */
function canvasContentBox(canvas) {
  const r = canvas.getBoundingClientRect();
  const bx = Number.isFinite(Number(canvas.clientLeft)) ? Number(canvas.clientLeft) : 0;
  const by = Number.isFinite(Number(canvas.clientTop)) ? Number(canvas.clientTop) : 0;
  const width = Number(canvas.clientWidth) > 0 ? Number(canvas.clientWidth) : Number(r.width);
  const height = Number(canvas.clientHeight) > 0 ? Number(canvas.clientHeight) : Number(r.height);
  return { left: Number(r.left || 0) + bx, top: Number(r.top || 0) + by, width, height };
}

/** @param {AuditPanelCtx} ctx @returns {void} 캔버스 위치에 오버레이를 맞추고 viewBox를 표면에 맞춥니다. */
function align(ctx) {
  if (ctx.disposed) return;
  const overlay = ctx.overlay;
  if (!overlay) return;
  if (ctx.panelBody?.hidden !== false) { overlay.style.display = 'none'; return; } // 닫혀 있으면 항상 숨김
  const box = canvasContentBox(ctx.canvas);
  if (!box.width || !box.height) { overlay.style.display = 'none'; return; }
  const s = surfaceOf(ctx.snapshot, ctx.canvas);
  Object.assign(overlay.style, { display: '', left: `${box.left + ctx.win.scrollX}px`, top: `${box.top + ctx.win.scrollY}px`,
    width: `${box.width}px`, height: `${box.height}px` });
  overlay.setAttribute('viewBox', `0 0 ${s.width} ${s.height}`);
}

/** @param {AuditPanelCtx} ctx @param {any} rectValue @param {string} cls @returns {void} */
function addRect(ctx, rectValue, cls) {
  const overlay = ctx.overlay;
  const r = validRect(rectValue);
  if (!overlay || !r) return;
  const rect = ctx.doc.createElementNS(SVG_NS, 'rect');
  for (const [k, v] of Object.entries({ x: r.x, y: r.y, width: r.w, height: r.h })) rect.setAttribute(k, String(v));
  rect.setAttribute('class', cls); overlay.append(rect);
}

/** @param {AuditPanelCtx} ctx @returns {any[]} 노드와 라우터 대상을 합친 선택 후보. */
function allItems(ctx) { return [...listOf(ctx.snapshot?.nodes), ...listOf(ctx.snapshot?.targets)]; }

/** @param {AuditPanelCtx} ctx @param {any} item @returns {any} 캐시본에서 같은 키의 항목(없으면 null). */
function byKey(ctx, item) {
  const key = item?.key;
  return typeof key === 'string' ? (allItems(ctx).find((n) => n?.key === key) ?? null) : null;
}

/** @param {AuditPanelCtx} ctx @returns {void} */
function renderOverlay(ctx) {
  const overlay = ctx.overlay;
  if (!overlay || !ctx.snapshot) return;
  overlay.replaceChildren();
  const items = allItems(ctx);
  if (ctx.visibleCheck?.checked === true) for (const n of items) if (n?.visible === true) addRect(ctx, n.rect, 'vis');
  if (ctx.touchCheck?.checked === true) {
    for (const n of items) if (n?.touchable === true) addRect(ctx, hitRectOf(n), n.source === 'router-rows' ? 'tgt' : 'tou');
  }
  if (ctx.hovered && ctx.hovered !== ctx.selected) addRect(ctx, hitRectOf(ctx.hovered), 'hov');
  if (ctx.selected) addRect(ctx, hitRectOf(ctx.selected), 'sel');
  const focus = ctx.selected ?? ctx.hovered;
  if (focus) addRect(ctx, focus.clip, 'clip'); // 선택/가리킴 항목의 클립 경계
}

/** @param {AuditPanelCtx} ctx @param {any} node @returns {string} 선택 노드에 연결된 마지막 입력. */
function lastInputFor(ctx, node) {
  const inputs = listOf(ctx.snapshot?.inputs);
  if (!inputs.length) return '미관측';
  const key = node?.key;
  for (let i = inputs.length - 1; i >= 0; i -= 1) {
    const e = inputs[i];
    if (key && e && (e.pickKey === key || e.key === key || e.nodeKey === key || e.targetKey === key)) return briefInput(e);
  }
  return `선택 노드와 연결되지 않음 · 마지막 입력 ${briefInput(inputs[inputs.length - 1])}`;
}

/** @param {AuditPanelCtx} ctx @returns {void} 선택/가리킴 노드의 상세 정보를 그립니다. */
function renderDetail(ctx) {
  const box = ctx.detailBox;
  if (!box) return;
  const doc = ctx.doc;
  const node = ctx.selected ?? ctx.hovered;
  box.replaceChildren();
  if (!node) {
    box.append(el(doc, 'p', '', '캔버스 위를 가리키거나 클릭하거나, 아래 목록에서 고르세요.'));
    return;
  }
  box.append(el(doc, 'p', 'detail-title', `${node.name || node.key || '이름 미관측'} — ${ctx.selected ? '고정됨' : '가리키는 중'}`));
  const yn = (/** @type {any} */ v) => (v === true ? '예' : v === false ? '아니오' : '미관측');
  /** @type {[string, string, string][]} */
  const rows = [
    ['name', '이름', fmt(node.name)], ['key', '키', fmt(node.key)],
    ['formId', '폼', fmt(node.formId)], ['regIndex', '등록 번호', fmt(node.regIndex)],
    ['kind', '종류', fmt(node.kind)],
    ['source', '출처', node.source === 'router-rows' ? '라우터 히트 영역' : node.source === 'live' ? '실제 컨트롤' : fmt(node.source)],
    ['visible', '보임', yn(node.visible)], ['touchable', '터치', yn(node.touchable)],
    ['z', '순서', fmt(node.z)], ['rect', '영역', fmtRect(node.rect)],
    ['clip', '클립', fmtRect(node.clip)], ['effectiveClip', '실제 클립', fmtRect(node.effectiveClip)],
  ];
  if (node.hitRect) rows.push(['hitRect', '히트 영역', fmtRect(node.hitRect)]);
  rows.push(['asset', '자산', assetText(node)], ['lastInput', '마지막 입력', lastInputFor(ctx, node)]);
  const shown = new Set(rows.map(([field]) => field));
  for (const k of ASSET_KEYS) shown.add(k);
  for (const k of Object.keys(node)) {
    if (rows.length >= 26) break;
    if (!shown.has(k)) rows.push([k, k, fmt(node[k])]);
  }
  for (const [, label, value] of rows) {
    const row = el(doc, 'div', 'row');
    row.append(el(doc, 'span', 'k', `${label}:`), el(doc, 'span', 'v', value));
    box.append(row);
  }
}

/** @param {AuditPanelCtx} ctx @returns {void} 요약·스택·실행 상태·입력 줄을 그립니다. */
function renderSummary(ctx) {
  const { summary, stackLine, runtimeLine, inputLine } = ctx;
  if (!summary || !stackLine || !runtimeLine || !inputLine) return;
  if (!ctx.snapshot) {
    summary.textContent = '새로고침을 눌러 화면 정보를 가져오세요.';
    stackLine.textContent = runtimeLine.textContent = inputLine.textContent = '';
    return;
  }
  const s = ctx.snapshot;
  const surf = surfaceOf(s, ctx.canvas);
  summary.textContent = `화면 ${fmt(s.screen)} · 크기 ${surf.width}×${surf.height} · 노드 ${listOf(s.nodes).length} · 라우터 대상 ${listOf(s.targets).length} · 이슈 ${listOf(s.issues).length}건`;
  stackLine.textContent = `스택: ${Array.isArray(s.stack)
    ? (s.stack.length > 0 ? s.stack.map((e) => `${fmt(e?.formId)}${e?.screen ? ` ${e.screen}` : ''}`).join(' › ') : '없음')
    : '미관측'}`;
  const rt = s.runtime;
  runtimeLine.textContent = `실행 상태: ${!rt || typeof rt !== 'object' ? fmt(rt)
    : Object.keys(rt).length > 0 ? truncate(Object.entries(rt).map(([k, v]) => `${k}=${fmt(v)}`).join(', ')) : '없음'}`;
  const inputsText = Array.isArray(s.inputs) ? (s.inputs.length > 0 ? briefInput(s.inputs[s.inputs.length - 1]) : '없음') : '미관측';
  inputLine.textContent = `입력 ${inputsText} · 최근 그리기 ${Array.isArray(s.draws) ? `${s.draws.length}건` : '미관측'}`;
}

/** @param {AuditPanelCtx} ctx @returns {void} */
function renderIssues(ctx) {
  const box = ctx.issueBox;
  if (!box) return;
  if (!ctx.snapshot) { box.textContent = '미관측'; return; }
  const s = ctx.snapshot;
  box.replaceChildren();
  const issues = listOf(s.issues);
  if (!Array.isArray(s.issues)) box.append(el(ctx.doc, 'p', '', '미관측'));
  else if (issues.length === 0) box.append(el(ctx.doc, 'p', '', '없음'));
  else {
    const ul = el(ctx.doc, 'ul');
    for (const iss of issues.slice(0, 100)) {
      const text = [iss?.code, iss?.key, iss?.message, iss?.detail].filter((v) => typeof v === 'string' && v !== '').join(' · ') || fmt(iss);
      ul.append(el(ctx.doc, 'li', '', truncate(text)));
    }
    box.append(ul);
    if (issues.length > 100) box.append(el(ctx.doc, 'p', '', `이하 ${issues.length - 100}건은 생략함`));
  }
}

/** @param {AuditPanelCtx} ctx @returns {void} 노드 목록 섹션을 그립니다. */
function renderNodeList(ctx) {
  const box = ctx.nodeBox;
  if (!box) return;
  if (!ctx.snapshot) { box.textContent = '미관측'; return; }
  const s = ctx.snapshot;
  box.replaceChildren();
  const items = allItems(ctx);
  const query = ctx.searchQuery.trim().toLowerCase();
  const shownItems = query
    ? items.filter((n) => String(n?.key ?? '').toLowerCase().includes(query) || String(n?.name ?? '').toLowerCase().includes(query))
    : items;
  if (!Array.isArray(s.nodes) && !Array.isArray(s.targets)) box.append(el(ctx.doc, 'p', '', '미관측'));
  else if (items.length === 0) box.append(el(ctx.doc, 'p', '', '없음'));
  else if (shownItems.length === 0) box.append(el(ctx.doc, 'p', '', '검색 결과 없음'));
  else {
    const ul = el(ctx.doc, 'ul');
    for (const n of shownItems) {
      if (!n || typeof n !== 'object') continue;
      const displayName = n.name || '이름 미관측';
      const keyText = n.key && n.key !== displayName ? ` · ${n.key}` : '';
      const btnNode = btn(ctx.doc, 'node-btn', `${n.source === 'router-rows' ? '라우터 · ' : ''}${displayName}${keyText}`);
      if (n === ctx.selected) btnNode.classList.add('is-selected');
      btnNode.setAttribute('aria-pressed', String(n === ctx.selected));
      btnNode.addEventListener('click', () => select(ctx, n));
      const li = el(ctx.doc, 'li');
      li.append(btnNode); ul.append(li);
    }
    box.append(ul);
  }
}

/** @param {AuditPanelCtx} ctx @returns {void} 요약·스택·실행 상태·입력·이슈·목록을 그립니다. */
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
  renderInfo(ctx); renderDetail(ctx); renderOverlay(ctx);
  setStatus(ctx, `고정함 · ${node.name || node.key || '이름 미관측'}`);
}

/** @param {AuditPanelCtx} ctx @param {string} message @returns {void} 갱신 실패 시 낡은 스냅샷과 오버레이를 비웁니다. */
function failRefresh(ctx, message) {
  ctx.snapshot = null; ctx.selected = null; ctx.hovered = null;
  ctx.overlay?.replaceChildren();
  renderAll(ctx);
  setStatus(ctx, message);
}

/** @param {AuditPanelCtx} ctx @returns {boolean} 스냅샷을 새로 가져와 캐시에 담습니다. */
function refresh(ctx) {
  if (ctx.disposed) return false;
  try {
    const api = ctx.audit ?? ctx.shell?._rop5Audit ?? null;
    const snap = api?.snapshot?.();
    if (!snap || typeof snap !== 'object') { failRefresh(ctx, '스냅샷을 가져오지 못했습니다. 미관측입니다.'); return false; }
    ctx.snapshot = snap;
    ctx.selected = byKey(ctx, ctx.selected); ctx.hovered = byKey(ctx, ctx.hovered);
    renderAll(ctx);
    setStatus(ctx, `갱신함 · 노드 ${listOf(snap.nodes).length} · 이슈 ${listOf(snap.issues).length}건`);
    return true;
  } catch (err) {
    failRefresh(ctx, `갱신 실패 · ${truncate(err instanceof Error ? err.message : String(err))}`);
    return false;
  }
}

/** @param {AuditPanelCtx} ctx @param {PointerEvent} e @returns {{ x: number, y: number } | null} */
function designPoint(ctx, e) {
  const box = canvasContentBox(ctx.canvas);
  if (!box.width || !box.height || !Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return null;
  const s = surfaceOf(ctx.snapshot, ctx.canvas);
  return { x: ((e.clientX - box.left) * s.width) / box.width, y: ((e.clientY - box.top) * s.height) / box.height };
}

/** @param {AuditPanelCtx} ctx @param {PointerEvent} e @param {boolean} pin @returns {void} 캐시본으로만 픽합니다. 같은 노드 이동은 상태 문장만 바꿉니다. */
function onCanvas(ctx, e, pin) {
  if (ctx.disposed || ctx.panelBody?.hidden) return; // 닫혀 있으면 스냅샷을 읽지도 렌더링하지도 않습니다.
  const p = designPoint(ctx, e);
  if (!p || !(ctx.snapshot || refresh(ctx))) return;
  const picked = pickRoP5Ui(ctx.snapshot, p.x, p.y);
  const node = byKey(ctx, picked) ?? picked;
  const prevKey = (pin ? ctx.selected : ctx.hovered)?.key ?? null;
  const nextKey = node?.key ?? null;
  if (pin) ctx.selected = node; ctx.hovered = node;
  const px = Math.round(p.x * 10) / 10; const py = Math.round(p.y * 10) / 10;
  setStatus(ctx, `(${px}, ${py}) · ${node ? (node.name || node.key || '이름 미관측') : '선택할 노드 없음'}`);
  if (!pin && prevKey === nextKey) return;
  renderOverlay(ctx); renderDetail(ctx);
  if (pin) renderInfo(ctx);
}

/** @param {AuditPanelCtx} ctx @returns {void} */
function clearHover(ctx) {
  const had = ctx.hovered; ctx.hovered = null;
  if (had && had !== ctx.selected) { renderOverlay(ctx); renderDetail(ctx); }
}

/** @param {AuditPanelCtx} ctx @returns {void} 대기 중인 다운로드 URL과 해제 타이머를 정리합니다. */
function releaseDownloadUrl(ctx) {
  if (ctx.downloadTimer !== null) { clearTimeout(ctx.downloadTimer); ctx.downloadTimer = null; }
  if (ctx.downloadUrl) { URL.revokeObjectURL(ctx.downloadUrl); ctx.downloadUrl = null; }
}

/** @param {AuditPanelCtx} ctx @returns {void} 캐시본(떼어낸 JSON)을 파일로 내려받습니다. */
function download(ctx) {
  if (ctx.disposed) return;
  if (!ctx.snapshot && !refresh(ctx)) return;
  try {
    releaseDownloadUrl(ctx); // 연속 다운로드 시 이전 URL이 남지 않게 먼저 정리합니다.
    ctx.downloadUrl = URL.createObjectURL(new Blob([JSON.stringify(ctx.snapshot, null, 2)], { type: 'application/json' }));
    const a = ctx.doc.createElement('a');
    a.href = ctx.downloadUrl; a.download = 'rop5-ui-audit.json';
    ctx.doc.body.append(a); a.click(); a.remove();
    ctx.downloadTimer = setTimeout(() => releaseDownloadUrl(ctx), 1000);
    setStatus(ctx, 'JSON을 내려받았습니다.');
  } catch (err) {
    setStatus(ctx, `내려받기 실패 · ${truncate(err instanceof Error ? err.message : String(err))}`);
  }
}

/** @param {AuditPanelCtx} ctx @returns {void} 패널 이벤트를 연결합니다. */
function wire(ctx) {
  const { toggle, refreshBtn, downloadBtn, visibleCheck, touchCheck, searchInput, panelBody, canvas, win, signal } = ctx;
  if (!toggle || !refreshBtn || !downloadBtn || !visibleCheck || !touchCheck || !searchInput || !panelBody) return;
  toggle.addEventListener('click', () => {
    panelBody.hidden = !panelBody.hidden;
    const open = !panelBody.hidden;
    toggle.setAttribute('aria-expanded', String(open)); toggle.textContent = open ? 'UI 검수 닫기' : 'UI 검수 열기';
    if (open) refresh(ctx); // 열 때마다 현재 라이브 스냅샷으로 무조건 갱신합니다.
    else { clearHover(ctx); align(ctx); } // 닫으면 호버를 지우고 오버레이를 숨깁니다.
  }, { signal });
  refreshBtn.addEventListener('click', () => { refresh(ctx); }, { signal });
  downloadBtn.addEventListener('click', () => download(ctx), { signal });
  visibleCheck.addEventListener('change', () => renderOverlay(ctx), { signal });
  touchCheck.addEventListener('change', () => renderOverlay(ctx), { signal });
  // 검색 키 입력은 게임으로 새지 않게 입력 요소에서 직접 막습니다(preventDefault 없음).
  searchInput.addEventListener('keydown', (e) => e.stopPropagation(), { signal });
  searchInput.addEventListener('keyup', (e) => e.stopPropagation(), { signal });
  searchInput.addEventListener('input', (e) => {
    ctx.searchQuery = searchInput.value;
    renderNodeList(ctx);
    e.stopPropagation();
  }, { signal });
  // Passive 관찰만 합니다. 게임 입력은 절대 막지 않습니다.
  canvas.addEventListener('pointermove', (e) => onCanvas(ctx, e, false), { passive: true, signal });
  canvas.addEventListener('pointerdown', (e) => onCanvas(ctx, e, true), { passive: true, signal });
  canvas.addEventListener('pointerleave', () => clearHover(ctx), { passive: true, signal });
  win.addEventListener('resize', () => align(ctx), { passive: true, signal });
  win.addEventListener('scroll', () => align(ctx), { passive: true, signal });
  win.visualViewport?.addEventListener('resize', () => align(ctx), { passive: true, signal });
  win.visualViewport?.addEventListener('scroll', () => align(ctx), { passive: true, signal });
  ctx.ro = new ResizeObserver(() => align(ctx));
  ctx.ro.observe(canvas);
}

/** @param {AuditPanelCtx} ctx @returns {void} */
function disposePanel(ctx) {
  if (ctx.disposed) return;
  ctx.disposed = true;
  if (ctx.rafId !== null) { ctx.win.cancelAnimationFrame?.(ctx.rafId); ctx.rafId = null; }
  ctx.ac.abort(); ctx.ro?.disconnect();
  releaseDownloadUrl(ctx);
  ctx.panel?.remove(); ctx.overlay?.remove(); ctx.style?.remove();
  ctx.snapshot = ctx.selected = ctx.hovered = null;
}

/**
 * 검수 패널을 마운트합니다. 검수 모드가 아니거나 캔버스/문서가 없으면
 * 아무것도 하지 않는 해제 함수를 반환합니다.
 * @param {RoP5AuditOptions} [options]
 * @returns {() => void} 해제 함수(멱등)
 */
export function mountRoP5AuditPanel(options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  /** @type {() => void} */
  const noop = () => {};
  const canvas = opts.canvas ?? null;
  const doc = canvas?.ownerDocument ?? null;
  if (!canvas || !doc || !doc.body) return noop;
  if (doc.documentElement?.dataset?.inspect !== '1') return noop;
  const ctx = createPanelCtx(canvas, doc, opts.shell ?? null, opts.audit ?? null, doc.defaultView ?? window);
  buildStyle(ctx);
  buildOverlay(ctx);
  buildPanel(ctx);
  wire(ctx);
  renderAll(ctx);
  ctx.rafId = ctx.win.requestAnimationFrame?.(() => { ctx.rafId = null; align(ctx); }) ?? null;
  return () => disposePanel(ctx);
}
