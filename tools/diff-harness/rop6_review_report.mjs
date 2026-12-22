// @ts-check
/**
 * Pack 6 review report renderer.
 *
 * The page renders every data driven section in the browser from the
 * embedded JSON through one rendering path used for the first paint and
 * later selections. Evidence labels stay separate. Native generic form
 * comparison and static or event scenario presence are not live evidence.
 * Live presence comes only from runtime stack data. Isolated form images
 * and diagnostic visual screens are diagnostic measurements only.
 * Importing this module has no side effects.
 * @module rop6_review_report
 */
/* global document */

const CSS = `
:root{color-scheme:dark;--bg:#0f141b;--panel:#171f2a;--panel2:#1c2735;--line:#263449;--ink:#e8eef5;--muted:#9fb0c3;--accent:#2dd4bf;--ok:#34d399;--bad:#f87171;--warn:#fbbf24;--radius:14px}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--ink);font-family:system-ui,-apple-system,"Segoe UI","Malgun Gothic",sans-serif;line-height:1.55}
button,select,input{font:inherit;color:inherit}
button{min-height:40px;border:1px solid var(--line);background:var(--panel2);border-radius:9px;padding:7px 12px;cursor:pointer}
button:hover{border-color:var(--accent)}
button:focus-visible,select:focus-visible,input:focus-visible,.ctl:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
select,input{background:#0d131c;border:1px solid var(--line);border-radius:9px;padding:8px 10px;min-height:40px;max-width:100%}
.hero{padding:32px 20px 20px;background:linear-gradient(135deg,#14202f,#0f2b28);border-bottom:1px solid var(--line)}
.hero-inner,main,footer{max-width:1240px;margin:0 auto}
.hero h1{margin:0 0 8px;font-size:clamp(26px,4vw,38px);letter-spacing:-.02em}.hero p{margin:6px 0;color:var(--muted);max-width:840px}
main{padding:22px 20px 10px;display:grid;gap:24px}footer{padding:6px 20px 32px;color:var(--muted);font-size:13px}
section{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:20px}
section>h2{margin:0 0 14px;font-size:21px}h3{margin:18px 0 10px;font-size:16px}h4{margin:15px 0 8px;font-size:14px;color:var(--muted)}h1,h2,h3,h4{overflow-wrap:anywhere;min-width:0}
.mini{background:transparent;border:0;padding:0;margin-top:20px}.mini:first-child{margin-top:0}
.muted{color:var(--muted)}.small{font-size:13px}.count{color:var(--muted);font-size:13px;font-weight:600}
.badges{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 14px}
.badge{display:inline-flex;align-items:center;min-height:26px;padding:2px 10px;border-radius:999px;border:1px solid var(--line);background:#101825;font-size:12px;font-weight:650;white-space:nowrap}
.b-ok{color:#7df0c2;border-color:#14532d;background:#0f2b1e}.b-bad{color:#fecaca;border-color:#7f1d1d;background:#33151a}
.b-warn{color:#fde68a;border-color:#78520a;background:#33250a}.b-info{color:#bfdbfe;border-color:#1e3a5f;background:#10233c}
.b-gate{color:#99f6e4;border-color:#0f766e;background:#0b2f2b}.b-diag{color:#e9d5ff;border-color:#581c87;background:#2a153d;border-style:dashed}
.b-live{color:#bbf7d0;border-color:#166534;background:#0f2f1a}.b-muted{color:var(--muted)}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.stat{background:var(--panel2);border:1px solid var(--line);border-radius:12px;padding:12px}
.stat-label{display:block;color:var(--muted);font-size:12px;margin-bottom:5px}.stat-value{display:block;font-size:18px;font-weight:750;overflow-wrap:anywhere}
.legend-grid,.two-col,.presence-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}
.legend-card,.panel{background:var(--panel2);border:1px solid var(--line);border-radius:12px;padding:14px}
.legend-card p,.panel p{color:var(--muted);margin:8px 0 0}
.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:9px;margin:12px 0}
.metrics.compact{grid-template-columns:repeat(auto-fit,minmax(135px,1fr))}
.meta-item{background:#0d131c;border:1px solid var(--line);border-radius:10px;padding:9px 11px;min-width:0}
.meta-item dt{color:var(--muted);font-size:12px;margin-bottom:3px}.meta-item dd{margin:0;font-weight:650;overflow-wrap:anywhere}
.table-wrap{overflow-x:auto;border:1px solid var(--line);border-radius:12px}
table{border-collapse:collapse;width:100%;min-width:680px;background:#101825}
th,td{padding:10px 11px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top;font-size:13px}
th{color:var(--muted);background:#131d2b;white-space:nowrap}tbody tr:hover{background:#162233}
code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:.92em;overflow-wrap:anywhere}
.memo{white-space:pre-line}
.kv-list{list-style:none;margin:10px 0;padding:0;display:grid;gap:6px}
.kv-list li{display:flex;justify-content:space-between;gap:14px;border-bottom:1px solid var(--line);padding:6px 0;min-width:0}
.kv-list code{text-align:right}
.chips{list-style:none;display:flex;flex-wrap:wrap;gap:7px;margin:8px 0;padding:0}
.chip{display:inline-flex;padding:3px 9px;border-radius:999px;border:1px solid var(--line);background:#101825;font-size:12px;overflow-wrap:anywhere}
.chip.muted{color:var(--muted)}.chip.live-chip{border-color:#166534;color:#bbf7d0;background:#0f2f1a}
.toolbar{display:flex;flex-wrap:wrap;gap:9px;align-items:center;margin:12px 0}.toolbar label{font-weight:700}
.seg{display:inline-flex;flex-wrap:wrap;border:1px solid var(--line);border-radius:10px;overflow:hidden}
.seg button{border:0;border-radius:0;background:#0d131c}.seg button[aria-pressed="true"]{background:#0f766e;color:#ecfdf5}
.filter-bar{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;align-items:end;margin-bottom:12px}
.filter-bar label{display:block;font-size:12px;color:var(--muted);margin-bottom:5px;font-weight:700}
.filter-bar select,.filter-bar input{width:100%}
#form-list{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:10px}#form-list li{min-width:0}.form-item{min-width:0}
.form-item{width:100%;text-align:left;display:grid;gap:5px;padding:13px 14px;background:#101825;border-left:5px solid var(--line)}
.form-item.has-diff{border-left-color:var(--bad)}.form-item.selected{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent) inset}
.form-item[hidden]{display:none}
.fi-top{display:flex;justify-content:space-between;gap:10px;align-items:center}.fi-id{font-weight:800}
.fi-name{font-weight:700;overflow-wrap:anywhere}.fi-sub{color:var(--muted);font-size:12px;overflow-wrap:anywhere}.fi-chips{display:flex;flex-wrap:wrap;gap:6px}
.overlay-wrap{overflow:auto;border:1px solid var(--line);border-radius:12px;background:#0b0f14}
#overlay{display:block;width:100%;height:auto;min-width:540px;aspect-ratio:1280/768;background:repeating-linear-gradient(0deg,transparent,transparent 63px,#162233 64px),repeating-linear-gradient(90deg,transparent,transparent 63px,#162233 64px)}
#overlay .surface-bg{fill:#0b0f14}#overlay .ctl{cursor:pointer}
#overlay .ctl rect{fill:rgba(45,212,191,.13);stroke:rgba(45,212,191,.75);stroke-width:1.4}
#overlay .ctl.is-diff rect{fill:rgba(248,113,113,.22);stroke:#f87171;stroke-width:2.2}
#overlay .ctl.is-hidden rect{stroke-dasharray:6 4;opacity:.55}
#overlay .ctl.selected rect{stroke:#fbbf24;stroke-width:3.4;fill:rgba(251,191,36,.18)}
.hint{color:var(--muted);font-size:13px}
.samples{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.samples li{display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#101825;border:1px solid var(--line);border-radius:10px;padding:10px}
.samples code{background:#0d131c;border:1px solid var(--line);border-radius:6px;padding:2px 7px;max-width:100%}
.sample-ok{color:var(--ok);font-weight:700}.sample-error{color:var(--bad);overflow-wrap:anywhere}
.frame-img{display:block;max-width:100%;height:auto;border:1px solid var(--line);border-radius:12px;background:#000}
.warn-line{color:#fde68a;background:#33250a;border:1px solid #78520a;border-radius:9px;padding:8px 11px;margin:8px 0;overflow-wrap:anywhere}
.alert-box{background:#2a1720;border:1px solid #7f2d3a;border-radius:12px;padding:14px;margin-bottom:14px}
.alert-box h3{margin-top:0}.alert-box ul{margin:0;padding-left:20px}.alert-box li{overflow-wrap:anywhere}
.viewer-grid{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(250px,1fr);gap:16px;align-items:start;margin-top:14px}
@media (max-width:860px){main{padding:14px 10px}section{padding:15px}.viewer-grid{grid-template-columns:minmax(0,1fr)}.viewer-grid>*{min-width:0}#visual-select,#frame-select{max-width:100%;min-width:0}button,select,input{min-height:44px}.hero{padding:26px 14px 18px}}
@media (max-width:780px){#diagnostics table{min-width:0;width:100%}#diagnostics thead{display:none}#diagnostics tbody{display:grid;gap:10px}#diagnostics tr{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px 12px;background:#101825;border:1px solid var(--line);border-radius:12px;padding:10px}#diagnostics td{border:0;padding:4px 0;display:flex;flex-direction:column;gap:2px;min-width:0}#diagnostics td::before{content:attr(data-label);color:var(--muted);font-size:11px;font-weight:650}#diagnostics td:first-child{grid-column:1/-1;font-size:15px;font-weight:750}#diagnostics td:first-child::before{content:none}#diagnostics td.diag-empty{display:none}#diagnostics td a{display:inline-flex;align-items:center;min-height:40px}}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
main>*,section,.table-wrap,.overlay-wrap,.viewer-grid,.stats,.metrics,.presence-grid,.two-col,.legend-grid,#form-list,.filter-bar{max-width:100%}
main>*,.toolbar>*,.filter-bar>div,.form-item>*,.kv-list li>*,.samples li>*,.fi-top>*,.badges>*{min-width:0}
select,input{min-width:0}.seg,.table-wrap,.overlay-wrap{max-width:100%}
.jump{position:sticky;top:0;z-index:5;display:flex;gap:6px;overflow-x:auto;max-width:100%;padding:6px;background:rgba(15,20,27,.97);border:1px solid var(--line);border-radius:12px}
.jump a{display:inline-flex;align-items:center;min-height:36px;padding:4px 10px;border:1px solid var(--line);border-radius:9px;color:var(--ink);text-decoration:none;white-space:nowrap;background:var(--panel2)}
section[id]{scroll-margin-top:72px}
@media (max-width:860px){#overlay{min-width:0}.overlay-stage{min-width:0}}
.overlay-stage{position:relative;width:100%;aspect-ratio:1280/768;max-width:100%}
.overlay-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:fill}
#overlay{position:absolute;inset:0;width:100%;height:100%}
#overlay-stage.has-bg .surface-bg{fill:transparent}
#overlay-stage.has-bg .ctl:not(.selected):not(.is-diff) rect{fill:rgba(45,212,191,.018);stroke:rgba(45,212,191,.45);stroke-width:1}
#overlay-stage.has-bg .ctl.selected rect{fill:rgba(251,191,36,.08)}
#overlay .ctl-selected-ring{fill:none;stroke:#fbbf24;stroke-width:3;pointer-events:none}
.check{display:inline-flex;align-items:center;gap:7px;min-height:40px;font-weight:650}
.check input{width:18px;height:18px;min-height:0;padding:0}
#popup-diagnostics{margin-top:22px;min-width:0;max-width:100%}
#popup-diagnostics h3{margin-top:0}
.popup-grid{list-style:none;margin:12px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:10px}
.popup-card{background:#101825;border:1px solid var(--line);border-radius:12px;padding:13px 14px;min-width:0;max-width:100%}
.popup-card h4{margin:0 0 6px;color:var(--ink);font-size:15px}
.popup-card p{margin:6px 0;color:var(--muted);overflow-wrap:anywhere}
.popup-links{display:flex;flex-wrap:wrap;gap:8px}
.popup-links a{display:inline-flex;align-items:center;min-height:40px;padding:7px 11px;border:1px solid var(--line);border-radius:9px;background:var(--panel2);color:var(--ink);text-decoration:none;overflow-wrap:anywhere;max-width:100%}
.popup-links a:hover{border-color:var(--accent)}
details{margin-top:16px}details>summary{cursor:pointer;font-weight:750;min-height:40px;display:flex;align-items:center}
`;

/* Client helpers. They run only in the browser and write through DOM APIs. */
function pageEl(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}
function pageArr(v) { return Array.isArray(v) ? v : []; }
function pageObj(v) { return typeof v === 'object' && v !== null && !Array.isArray(v) ? v : {}; }
function pageStrs(v) { return pageArr(v).filter((x) => typeof x === 'string'); }
function pageNum(v, f) { return typeof v === 'number' && Number.isFinite(v) ? v : f; }
function pageInt(v) { return typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v).toLocaleString('en-US') : '-'; }
function pageFloat(v, d) { return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d) : '-'; }
function pageVal(v) {
  if (v === undefined) return '-';
  if (v === null) return '없음';
  return typeof v === 'object' ? JSON.stringify(v) : String(v);
}
function pageBadge(text, cls) { return pageEl('span', `badge ${cls}`, text); }
function pageFillMeta(list, items) {
  if (!list) return;
  list.replaceChildren();
  for (const [label, value] of items) {
    const wrap = pageEl('div', 'meta-item');
    wrap.appendChild(pageEl('dt', '', label));
    wrap.appendChild(pageEl('dd', '', value));
    list.appendChild(wrap);
  }
}
function pageStat(label, value) {
  const box = pageEl('div', 'stat');
  box.appendChild(pageEl('span', 'stat-label', label));
  const body = pageEl('span', 'stat-value');
  if (typeof value === 'string') body.textContent = value; else body.appendChild(value);
  box.appendChild(body);
  return box;
}
function pageTable(headers, rows) {
  const wrap = pageEl('div', 'table-wrap');
  const table = pageEl('table');
  const head = pageEl('tr');
  for (const h of headers) head.appendChild(pageEl('th', '', h));
  table.appendChild(pageEl('thead')).appendChild(head);
  const body = pageEl('tbody');
  for (const row of rows) {
    const tr = pageEl('tr');
    for (const cell of row) {
      const td = pageEl('td');
      if (cell instanceof Element) td.appendChild(cell); else td.textContent = cell ?? '-';
      tr.appendChild(td);
    }
    body.appendChild(tr);
  }
  table.appendChild(body);
  wrap.appendChild(table);
  return wrap;
}
function pageVerdict(v) {
  if (v === 'local') return '로컬 생성 경로';
  if (v === 'server-fed') return '서버 연동 경로';
  if (v === 'never') return '생성 경로 없음';
  return '유형 미상';
}
function pageServerPostNote(formId) {
  if (formId === 53) return '오프라인에서는 게시물 목록이 비어 있어 상세 화면을 열 수 없습니다.';
  if (formId === 52) return '신고 창은 게시물 상세 화면(폼 53)에서만 열 수 있어 오프라인에서는 진입할 수 없습니다.';
  return null;
}
function pageVariant(v) { return v === 'theater' ? '극장 원본' : v === 'original' ? '오리지널 원본' : '원본 미상'; }
function pageMismatchType(t) {
  const map = { layout: '배치', hit: '클릭 판정', 'tree-layout': '트리 배치', 'tree-hit': '트리 클릭 판정', sprite: '스프라이트 부분', 'sprite-part': '스프라이트 부분' };
  return map[t] ?? (typeof t === 'string' && t ? t : '불일치');
}
function pageIsDiagVisual(s) {
  if (s?.diagnostic === true) return true;
  if (s?.diagnostic === false) return false;
  if (typeof s?.note === 'string' && s.note.startsWith('Diagnostic')) return true;
  return [
    'title_idle', 'mainmenu_rest', 'episode_menu_default', 'options_default', 'shop_default',
    'cashshop_default', 'costume_character_default', 'collection_main', 'summary_default', 'ingame_hud',
  ].includes(s?.id);
}
function pageVisualPass(s) {
  if (typeof s?.passed === 'boolean') return s.passed;
  if (typeof s?.ok === 'boolean') return s.ok;
  if (s?.status === 'passed' || s?.status === 'pass') return true;
  if (s?.status === 'failed' || s?.status === 'fail') return false;
  if (s?.nonBlackPixels === 0) return false;
  if (typeof s?.error === 'string' && s.error) return false;
  if (['unreachable', 'error', 'no_golden'].includes(s?.status)) return false;
  if (typeof s?.ssim === 'number') return s.ssim >= 0.92 && s.nonBlackPixels !== 0;
  return null;
}
function pageVisualPassLabel(s) {
  const state = pageVisualPass(s);
  return state === true ? '통과' : state === false ? '미통과' : '미측정';
}
function pageCrop(r) {
  if (!Array.isArray(r) || r.length !== 4 || !r.every((x) => typeof x === 'number' && Number.isFinite(x))) return null;
  return `비교 영역은 ${r[0]}에서 ${r[1]}부터 너비 ${r[2]} 높이 ${r[3]}로 제한됩니다`;
}
function pageTraceWarnings(f) {
  const out = [];
  if (f?.nativePixels === 0) out.push('기준 그림이 빈 프레임입니다');
  if (f?.webPixels === 0) out.push('웹 그림이 빈 프레임입니다');
  if (pageNum(f?.nativeSkipped, 0) > 0) out.push(`기준 그림에서 건너뛴 연산이 ${pageInt(f.nativeSkipped)}개 있습니다`);
  if (pageNum(f?.webSkipped, 0) > 0) out.push(`웹 그림에서 건너뛴 연산이 ${pageInt(f.webSkipped)}개 있습니다`);
  if (f?.scenario === 'minigame_scratch' && (pageNum(f?.nativeSkipped, 0) > 0 || pageNum(f?.webSkipped, 0) > 0)) {
    out.push(`minigame_scratch에서는 setNo가 없는 동적 이미지 연산이 기준 ${pageInt(f.nativeSkipped)}개와 웹 ${pageInt(f.webSkipped)}개 건너뛰어 해당 부분은 비교할 수 없습니다`);
  }
  return out;
}
function pageVisualWarnings(s) {
  const out = [];
  if (s?.nonBlackPixels === 0) out.push('웹 캡처가 빈 화면입니다');
  if (s?.refNonBlackPixels === 0) out.push('기준 그림이 빈 화면입니다');
  const crop = pageCrop(s?.compareRegion);
  if (crop) out.push(crop);
  if (typeof s?.error === 'string' && s.error) out.push(s.error);
  return out;
}
function pageIsolatedWarnings(iso) {
  if (!iso) return [];
  const out = [];
  if (Number.isInteger(iso.painted) && iso.painted === 0) out.push('그려진 부분이 없습니다');
  if (iso.nativePixels === 0) out.push('기준 그림이 빈 화면입니다');
  if (iso.webPixels === 0) out.push('웹 그림이 빈 화면입니다');
  if (iso.ops === 0) out.push('비교할 연산이 없습니다');
  if (iso.ops === 0 || iso.nativePixels === 0 || iso.webPixels === 0) {
    out.push('한쪽이 빈 화면이므로 SSIM만으로 실제 화면과 같다고 볼 수 없습니다');
  }
  if (pageNum(iso.skipped, 0) > 0) out.push(`건너뜀 연산이 ${pageInt(iso.skipped)}개 있습니다`);
  return out;
}
function pageFillWarnings(box, lines) {
  if (!box) return;
  box.replaceChildren();
  for (const line of lines) box.appendChild(pageEl('p', 'warn-line', line));
}
function pagePaintModes(boxId, mode) {
  const box = document.getElementById(boxId);
  if (!box) return;
  for (const b of box.querySelectorAll('button[data-mode]')) b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === mode));
}
function pageSetImage(img, path, alt, warningsBox, warnings) {
  if (!img) return;
  if (path) {
    img.src = path;
    img.alt = alt;
    img.hidden = false;
    pageFillWarnings(warningsBox, warnings);
  } else {
    img.hidden = true;
    img.removeAttribute('src');
    img.alt = alt;
    pageFillWarnings(warningsBox, [...warnings, '이미지 경로가 안전 기준을 벗어나 표시하지 않습니다']);
  }
}
function pageSafeTracePath(v, mode) {
  return typeof v === 'string' && /^trace-images\/[A-Za-z0-9_-]+\.\d+\.(ref|web|diff)\.png$/.test(v) && v.endsWith(`.${mode}.png`);
}
function pageVisualPath(id, mode) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(id)) return null;
  const path = `visual/${id}.${mode}.png`;
  return /^visual\/[A-Za-z0-9_-]+\.(ref|web|diff)\.png$/.test(path) ? path : null;
}
function pageIsolatedPath(iso, formId, mode) {
  if (!iso || !Number.isInteger(formId) || formId < 1 || formId > 56) return null;
  const path = `isolated/${formId}.${mode}.png`;
  const expected = /^isolated\/\d+\.(ref|web|diff|arm|armdiff)\.png$/.test(path) && path.endsWith(`.${mode}.png`);
  return expected ? path : null;
}
function pageMismatchTotal(source) {
  const obj = pageObj(source);
  return ['layoutMismatches', 'hitMismatches', 'treeMismatches', 'spriteMismatches'].reduce((sum, k) => sum + pageNum(obj[k], 0), 0);
}
function pageDiffRows(form) {
  const rows = new Set();
  for (const s of pageArr(form?.mismatches)) {
    if ((s?.type === 'layout' || s?.type === 'tree-layout') && Number.isInteger(s?.index)) rows.add(s.index);
  }
  return rows;
}
function pageControlLabel(row, index) {
  const reg = row?.regIndex === null || row?.regIndex === undefined ? '없음' : String(row.regIndex);
  const parts = [`등록 ${reg}`, `오프셋 ${pageNum(row?.offset, 0)}`, `종류 ${pageNum(row?.kind, 0)}`, `행 ${index}`];
  if (typeof row?.name === 'string' && row.name) parts.push(row.name);
  return parts.join(' ');
}
function pageIsolatedOf(form) {
  const iso = form?.isolated;
  return typeof iso === 'object' && iso !== null && !Array.isArray(iso) ? iso : null;
}
function pageReplayOf(form) {
  const replay = form?.replay;
  return typeof replay === 'object' && replay !== null && !Array.isArray(replay) ? replay : null;
}
function pageRenderOverview(ctx) {
  const errorBox = document.getElementById('errors-box');
  const errors = pageArr(ctx.data?.errors);
  if (errorBox) {
    errorBox.replaceChildren();
    if (errors.length) {
      const box = pageEl('div', 'alert-box');
      box.appendChild(pageEl('h3', '', `검수 오류 ${errors.length}건`));
      const ul = pageEl('ul');
      for (const e of errors) ul.appendChild(pageEl('li', '', pageVal(e)));
      box.appendChild(ul);
      errorBox.appendChild(box);
    }
  }
  const hero = document.getElementById('hero-badge');
  if (hero) {
    const ok = ctx.data?.ok === true;
    const bad = ctx.data?.ok === false;
    hero.className = `badge ${ok ? 'b-ok' : bad ? 'b-bad' : 'b-muted'}`;
    hero.textContent = ok ? '필수 검사 통과' : bad ? '확인 필요' : '판정 정보 없음';
  }
  const theater = pageArr(ctx.data?.variants).find((v) => v?.variant === 'theater');
  const totals = pageObj(theater?.totals);
  const sum = (key) => ctx.forms.reduce((n, f) => n + pageNum(f?.[key], 0), 0);
  const pick = (key) => (typeof totals[key] === 'number' ? totals[key] : sum(key));
  const originalBad = ctx.forms.reduce((n, f) => n + pageMismatchTotal(f?.original), 0);
  const strict = ctx.visual.filter((s) => !pageIsDiagVisual(s));
  const diag = ctx.visual.filter((s) => pageIsDiagVisual(s));
  const strictPassed = strict.filter((s) => pageVisualPass(s) === true).length;
  const blackFrames = ctx.frames.filter((f) => f?.nativePixels === 0 || f?.webPixels === 0).length;
  const skippedFrames = ctx.frames.filter((f) => pageNum(f?.nativeSkipped, 0) > 0 || pageNum(f?.webSkipped, 0) > 0).length;
  const isolatedList = ctx.forms.map((f) => pageIsolatedOf(f)).filter(Boolean);
  const replayList = ctx.forms.map((f) => pageReplayOf(f)).filter(Boolean);
  const replayExact = replayList.filter((r) => r.rawDiffPixels === 0).length;
  const traces = pageObj(ctx.data?.traces);
  const liveMatched = ctx.forms.filter((f) => pageStrs(f?.live).length > 0).length;
  const replayBlank = ctx.forms.filter((f) => {
    const replay = pageReplayOf(f);
    const iso = pageIsolatedOf(f);
    return replay && (replay.ops === 0 || iso?.ops === 0 || iso?.nativePixels === 0 || iso?.webPixels === 0);
  }).length;
  const cards = [
    pageStat('필수 화면 SSIM ≥ 0.92', `${strictPassed} / ${strict.length} 통과`),
    pageStat('원본 명령 재생 일치 폼', `${replayExact} / ${replayList.length}개`),
    pageStat('컨트롤', `${pageInt(pick('controls'))}개`),
    pageStat('터치 검사 지점', `${pageInt(pick('probes'))}개`),
    pageStat('정적 · 이벤트 통과', `${pageInt(pageObj(traces.static).scenariosOk)}/${pageInt(pageObj(traces.static).scenariosTotal)} · ${pageInt(pageObj(traces.events).scenariosOk)}/${pageInt(pageObj(traces.events).scenariosTotal)}`),
    pageStat('검수 패널 캡처', `${liveMatched}개`),
  ];
  const moreCards = [
    pageStat('폼', `${ctx.forms.length}개`),
    pageStat('등록된 컨트롤', `${pageInt(pick('registered'))}개`),
    pageStat('배치 불일치', `${pageInt(pick('layoutMismatches'))}개`),
    pageStat('클릭 판정 불일치', `${pageInt(pick('hitMismatches'))}개`),
    pageStat('트리 불일치', `${pageInt(pick('treeMismatches'))}개`),
    pageStat('측정한 스프라이트 부분', `${pageInt(pick('spriteParts'))}개`),
    pageStat('스프라이트 부분 불일치', `${pageInt(pick('spriteMismatches'))}개`),
    pageStat('오리지널 불일치 합계', `${pageInt(originalBad)}개`),
    pageStat('재생 차이 폼', `${replayList.length - replayExact}개`),
    pageStat('원본 명령 재생 자료 없음', `${ctx.forms.length - replayList.length}개`),
    pageStat('재생 결과 빈 화면 폼', `${replayBlank}개`),
    pageStat('정적 진단 합계', `${pageInt(pageObj(traces.static).totalDiagnostics)}개`),
    pageStat('이벤트 진단 합계', `${pageInt(pageObj(traces.events).totalDiagnostics)}개`),
    pageStat('참고용 실행 화면', `${diag.length}개`),
    pageStat('추적 프레임', `${ctx.frames.length}개`),
    pageStat('빈 프레임', `${blackFrames}개`),
    pageStat('건너뜀 있는 프레임', `${skippedFrames}개`),
    pageStat('격리 검사', `${isolatedList.length}개`),
    pageStat('격리 검사 빈 웹 그림 폼', `${isolatedList.filter((i) => i.ops === 0 || i.webPixels === 0).length}개`),
    pageStat('격리 검사 건너뜀 있는 폼', `${isolatedList.filter((i) => pageNum(i.skipped, 0) > 0).length}개`),
  ];
  const stats = document.getElementById('overview-stats');
  if (stats) stats.replaceChildren(...cards);
  const more = document.getElementById('overview-more');
  if (more) more.replaceChildren(...moreCards);
}
function pageSourceLabel(key) {
  const map = {
    forms: '폼', formCount: '폼 수', spriteCount: '스프라이트 수', controls: '컨트롤', controlCount: '컨트롤',
    formBytes: '폼 바이트', spriteReferences: '스프라이트 참조', referencedSpriteSets: '참조 스프라이트 집합',
    emptySpriteSlots: '빈 스프라이트 슬롯', emptyCutReferences: '빈 컷 참조', fontsChecked: '검사 폰트',
    apkEntriesChecked: '검사 APK 항목', formsSha256: '폼 전체 해시', gameuiContainerSha256: '게임 UI 컨테이너 해시',
    spriteContainerSha256: '스프라이트 컨테이너 해시',
  };
  return map[key] ?? key;
}
function pageTraceCard(title, summary) {
  const doc = pageObj(summary);
  const panel = pageEl('article', 'panel');
  panel.appendChild(pageEl('h3', '', title));
  const badges = pageEl('div', 'badges');
  const passed = doc.scenariosTotal > 0 && doc.scenariosOk === doc.scenariosTotal;
  badges.appendChild(pageBadge(passed ? '통과' : '확인 필요', passed ? 'b-ok' : 'b-bad'));
  badges.appendChild(pageBadge(doc.strict === true ? '엄격 모드' : doc.strict === false ? '비엄격 모드' : '모드 정보 없음', doc.strict === true ? 'b-gate' : 'b-muted'));
  panel.appendChild(badges);
  const dl = pageEl('dl', 'metrics');
  pageFillMeta(dl, [
    ['시나리오 통과', `${pageInt(doc.scenariosOk)} / ${pageInt(doc.scenariosTotal)}`],
    ['실패', pageInt(doc.scenariosFailed)], ['차단', pageInt(doc.scenariosBlocked)],
    ['진단 합계', pageInt(doc.totalDiagnostics)], ['일치 연산', pageInt(doc.matchedOps)],
    ['필드 불일치', pageInt(doc.fieldMismatches)], ['누락 연산', pageInt(doc.missingNativeOps)],
    ['추가 연산', pageInt(doc.extraWebOps)], ['순서 바뀜', pageInt(doc.zOrderSwaps)],
    ['놓친 입력', pageInt(doc.missedInputs)],
  ]);
  panel.appendChild(dl);
  panel.appendChild(pageEl('h4', '', '진단 분류'));
  const cats = Object.entries(pageObj(doc.byCategory));
  if (cats.length) {
    const ul = pageEl('ul', 'chips');
    for (const [name, count] of cats) ul.appendChild(pageEl('li', 'chip', `${name} ${pageVal(count)}개`));
    panel.appendChild(ul);
  } else panel.appendChild(pageEl('p', 'muted', '진단 분류가 없습니다'));
  return panel;
}
function pageRenderSummary(ctx) {
  const variantBox = document.getElementById('variants-box');
  const variants = pageArr(ctx.data?.variants);
  if (variantBox) {
    variantBox.replaceChildren();
    if (!variants.length) variantBox.appendChild(pageEl('p', 'muted', '원본 요약 데이터가 없습니다'));
    else variantBox.appendChild(pageTable(
      ['원본', '판정', '폼', '컨트롤', '등록', '검사 지점', '배치 불일치', '클릭 불일치', '트리 불일치', '측정한 스프라이트 부분', '스프라이트 부분 불일치'],
      variants.map((v) => {
        const t = pageObj(v?.totals);
        const verdict = v?.ok === true ? pageBadge('통과', 'b-ok') : v?.ok === false ? pageBadge('미통과', 'b-bad') : pageBadge('정보 없음', 'b-muted');
        return [
          `${pageVariant(v?.variant)} ${v?.variant ?? '-'}`,
          verdict,
          pageInt(t.forms), pageInt(t.controls), pageInt(t.registered), pageInt(t.probes),
          pageInt(t.layoutMismatches), pageInt(t.hitMismatches), pageInt(t.treeMismatches),
          pageInt(t.spriteParts), pageInt(t.spriteMismatches),
        ];
      }),
    ));
  }
  const sourceBox = document.getElementById('source-box');
  const source = pageObj(ctx.data?.source);
  if (sourceBox) {
    sourceBox.replaceChildren();
    if (!Object.keys(source).length) sourceBox.appendChild(pageEl('p', 'muted', '소스 감사 데이터가 없습니다'));
    else {
      const badges = pageEl('div', 'badges');
      badges.appendChild(pageBadge(source.ok === true ? '소스 감사 통과' : source.ok === false ? '소스 감사 미통과' : '판정 정보 없음', source.ok === true ? 'b-ok' : source.ok === false ? 'b-bad' : 'b-muted'));
      sourceBox.appendChild(badges);
      const dl = pageEl('dl', 'metrics');
      pageFillMeta(dl, Object.entries(pageObj(source.counts)).map(([k, val]) => [pageSourceLabel(k), pageVal(val)]));
      sourceBox.appendChild(dl);
      for (const [title, entries] of [['포함 범위', Object.entries(pageObj(source.coverage))], ['해시', Object.entries(pageObj(source.hashes))]]) {
        if (!entries.length) continue;
        sourceBox.appendChild(pageEl('h4', '', title));
        const ul = pageEl('ul', 'kv-list');
        for (const [k, val] of entries) {
          const li = pageEl('li');
          const text = pageVal(val);
          li.appendChild(pageEl('span', '', pageSourceLabel(k)));
          li.appendChild(pageEl('code', '', title === '해시' && text.length > 20 ? `${text.slice(0, 20)}…` : text));
          ul.appendChild(li);
        }
        sourceBox.appendChild(ul);
      }
    }
  }
  const tracesBox = document.getElementById('traces-box');
  const traces = pageObj(ctx.data?.traces);
  tracesBox?.replaceChildren(pageTraceCard('정적 시나리오', traces.static), pageTraceCard('이벤트 시나리오', traces.events));
  const framesBox = document.getElementById('frames-diag-box');
  if (framesBox) {
    framesBox.replaceChildren();
    const heading = pageEl('h3', '', '추적 프레임 측정 ');
    heading.appendChild(pageBadge('판정 제외', 'b-diag'));
    framesBox.appendChild(heading);
    const black = ctx.frames.filter((f) => f?.nativePixels === 0 || f?.webPixels === 0).length;
    const skipped = ctx.frames.filter((f) => pageNum(f?.nativeSkipped, 0) > 0 || pageNum(f?.webSkipped, 0) > 0).length;
    framesBox.appendChild(pageEl('p', 'muted small', `전체 프레임 ${ctx.frames.length}개 중 빈 그림이 있는 프레임은 ${black}개이고 건너뜀 연산이 있는 프레임은 ${skipped}개입니다. 불일치율이 큰 순서입니다.`));
    const worst = [...ctx.frames].filter((f) => typeof f?.mismatchPct === 'number')
      .sort((a, b) => b.mismatchPct - a.mismatchPct).slice(0, 5);
    framesBox.appendChild(pageTable(
      ['시나리오', '프레임', 'SSIM', '불일치율', '다른 픽셀 수', '건너뜀 기준 / 웹', '주의'],
      worst.length ? worst.map((f) => {
        const flags = pageEl('span');
        if (f.nativePixels === 0 || f.webPixels === 0) flags.appendChild(pageBadge('빈 그림', 'b-warn'));
        if (pageNum(f.nativeSkipped, 0) > 0 || pageNum(f.webSkipped, 0) > 0) flags.appendChild(pageBadge('건너뜀 연산', 'b-warn'));
        return [f?.scenario ?? '-', String(pageNum(f?.frame, 0)), pageFloat(f?.ssim, 4), pageFloat(f?.mismatchPct, 2), pageInt(f?.rawDiffPixels), `${pageInt(f?.nativeSkipped)} / ${pageInt(f?.webSkipped)}`, flags];
      }) : [['불일치율 측정 데이터가 없습니다']],
    ));
  }
  const visualBadges = document.getElementById('visual-badges');
  const strictCount = ctx.visual.filter((s) => !pageIsDiagVisual(s)).length;
  visualBadges?.replaceChildren(
    pageBadge(`필수 검사 ${strictCount}개`, 'b-gate'),
    pageBadge(`진단 전용 ${ctx.visual.length - strictCount}개 · 판정 제외`, 'b-diag'),
  );
  const visualBox = document.getElementById('visual-table-box');
  if (visualBox) {
    visualBox.replaceChildren(ctx.visual.length ? pageTable(
      ['화면', '구분', '판정', 'SSIM', 'RMSE', '불일치율', '주의', '메모'],
      ctx.visual.map((s) => {
        const diag = pageIsDiagVisual(s);
        const flags = pageEl('span');
        if (s.nonBlackPixels === 0) flags.appendChild(pageBadge('빈 웹 캡처', 'b-warn'));
        if (s.refNonBlackPixels === 0) flags.appendChild(pageBadge('빈 기준 그림', 'b-warn'));
        if (pageCrop(s.compareRegion)) flags.appendChild(pageBadge('영역 제한 비교', 'b-info'));
        const memo = pageEl('span', 'memo', [
          pageCrop(s.compareRegion),
          typeof s.note === 'string' ? s.note : null,
          typeof s.error === 'string' ? s.error : null,
        ].filter(Boolean).join('\n') || '-');
        const code = pageEl('code', '', s?.id ?? '-');
        const pass = pageVisualPass(s);
        return [
          code,
          pageBadge(diag ? '진단 전용' : '필수 검사', diag ? 'b-diag' : 'b-gate'),
          pageBadge(diag ? '판정 제외' : pass === true ? '통과' : pass === false ? '미통과' : '미측정', diag ? 'b-muted' : pass === true ? 'b-ok' : pass === false ? 'b-bad' : 'b-muted'),
          pageFloat(s?.ssim, 4), pageFloat(s?.rmse, 2), pageFloat(s?.mismatchPct, 2), flags, memo,
        ];
      }),
    ) : pageEl('p', 'muted', '시각 대조 데이터가 없습니다'));
  }
  const visualSelect = document.getElementById('visual-select');
  if (visualSelect) {
    visualSelect.replaceChildren();
    for (const s of ctx.visual) {
      const option = pageEl('option', '', `${s?.id ?? '-'} · ${pageIsDiagVisual(s) ? '진단 전용' : '필수 검사'}`);
      option.value = s?.id ?? '';
      visualSelect.appendChild(option);
    }
    if (!ctx.visual.length) {
      const option = pageEl('option', '', '시각 화면 없음');
      option.value = '';
      visualSelect.appendChild(option);
    }
    (/** @type {HTMLSelectElement} */ (visualSelect)).value = ctx.visualId;
  }
}
function pageRenderForms(ctx) {
  const list = document.getElementById('form-list');
  const typeBox = document.getElementById('type-filter');
  if (!list) return;
  const known = ['local', 'server-fed', 'never'];
  const present = [...new Set(ctx.forms.map((f) => f?.verdict).filter((v) => typeof v === 'string'))];
  const values = [...known.filter((v) => present.includes(v)), ...present.filter((v) => !known.includes(v))];
  if (typeBox) {
    typeBox.replaceChildren();
    const all = pageEl('option', '', '전체 유형');
    all.value = 'all';
    typeBox.appendChild(all);
    for (const v of values) {
      const option = pageEl('option', '', pageVerdict(v));
      option.value = v;
      typeBox.appendChild(option);
    }
    if (ctx.forms.some((f) => typeof f?.verdict !== 'string')) {
      const option = pageEl('option', '', '유형 미상');
      option.value = '';
      typeBox.appendChild(option);
    }
  }
  list.replaceChildren();
  for (const form of ctx.forms) {
    const total = pageMismatchTotal(form) + pageMismatchTotal(form?.original);
    const hasDiff = total > 0;
    const driver = typeof form?.driver === 'string' && form.driver ? form.driver : '드라이버 없음';
    const verdict = typeof form?.verdict === 'string' ? form.verdict : '';
    const live = pageStrs(form?.live);
    const iso = pageIsolatedOf(form);
    const boardNote = pageServerPostNote(form?.formId);
    const button = pageEl('button', `form-item${hasDiff ? ' has-diff' : ''}${form.formId === ctx.formId ? ' selected' : ''}`);
    button.type = 'button';
    button.dataset.formId = String(form?.formId);
    button.dataset.status = hasDiff ? 'diff' : 'clean';
    button.dataset.live = live.length ? '1' : '0';
    button.dataset.verdict = verdict;
    button.dataset.search = `${form?.formId} ${driver} ${verdict} ${pageVerdict(verdict)} ${boardNote ?? ''} ${live.length ? '패널 기록 있음' : '패널 기록 없음'}`.toLowerCase();
    button.setAttribute('aria-current', String(form.formId === ctx.formId));
    const top = pageEl('span', 'fi-top');
    top.appendChild(pageEl('span', 'fi-id', `폼 ${pageVal(form?.formId)}`));
    top.appendChild(pageBadge(hasDiff ? '불일치 있음' : '불일치 없음', hasDiff ? 'b-bad' : 'b-ok'));
    button.appendChild(top);
    button.appendChild(pageEl('span', 'fi-name', driver));
    button.appendChild(pageEl('span', 'fi-sub', `${pageVerdict(verdict)} · 컨트롤 ${pageInt(form?.controls)} · 배치 ${pageInt(form?.layoutMismatches)} · 클릭 ${pageInt(form?.hitMismatches)} · 트리 ${pageInt(form?.treeMismatches)} · 스프라이트 부분 ${pageInt(form?.spriteParts)}개 · 스프라이트 불일치 ${pageInt(form?.spriteMismatches)}개${iso ? (iso.ops === 0 || iso.nativePixels === 0 || iso.webPixels === 0 ? ' · 격리 검사 빈 화면' : ` · 격리 검사 SSIM ${pageFloat(iso.ssim, 4)}`) : ''}`));
    const chips = pageEl('span', 'fi-chips');
    chips.appendChild(pageEl('span', 'chip', `정적 ${pageStrs(form?.static).length}개`));
    chips.appendChild(pageEl('span', 'chip', `이벤트 ${pageStrs(form?.events).length}개`));
    chips.appendChild(pageEl('span', `chip ${live.length ? 'live-chip' : 'muted'}`, `패널 기록 ${live.length}개`));
    if (iso) chips.appendChild(pageEl('span', 'chip', `격리 검사 자료 있음`));
    if (boardNote) chips.appendChild(pageBadge('서버 게시물 필요', 'b-warn'));
    button.appendChild(chips);
    const item = pageEl('li');
    item.appendChild(button);
    list.appendChild(item);
  }
}
function pageApplyFilter(ctx) {
  const list = document.getElementById('form-list');
  if (!list) return;
  const query = ((/** @type {HTMLInputElement | null} */ (document.getElementById('form-search')))?.value ?? '').trim().toLowerCase();
  const statusValue = (/** @type {HTMLSelectElement | null} */ (document.getElementById('status-filter')))?.value ?? 'all';
  const typeValue = (/** @type {HTMLSelectElement | null} */ (document.getElementById('type-filter')))?.value ?? 'all';
  let shown = 0;
  for (const button of /** @type {NodeListOf<HTMLButtonElement>} */ (list.querySelectorAll('[data-form-id]'))) {
    let statusOk = statusValue === 'all';
    if (statusValue === 'diff') statusOk = button.dataset.status === 'diff';
    if (statusValue === 'clean') statusOk = button.dataset.status === 'clean';
    if (statusValue === 'live') statusOk = button.dataset.live === '1';
    if (statusValue === 'notlive') statusOk = button.dataset.live === '0';
    const visible = (!query || (button.dataset.search ?? '').includes(query)) && statusOk && (typeValue === 'all' || button.dataset.verdict === typeValue);
    button.hidden = !visible;
    const item = button.closest('li');
    if (item) item.hidden = !visible;
    if (visible) shown += 1;
  }
  const result = document.getElementById('filter-result');
  if (result) result.textContent = `${shown}개를 표시합니다`;
  for (const id of ['form-prev', 'form-next']) {
    const button = document.getElementById(id);
    if (button instanceof HTMLButtonElement) button.disabled = shown < 2;
  }
}
function pageFillChips(list, values) {
  if (!list) return;
  list.replaceChildren();
  if (!values.length) list.appendChild(pageEl('li', 'chip muted', '등장 확인 없음'));
  else for (const v of values) list.appendChild(pageEl('li', 'chip', v));
}
/* Overlay and detail renderers. */
function pagePaintControl(ctx, focusRect) {
  const form = ctx.formById.get(ctx.formId);
  const layout = pageArr(form?.layout);
  const svg = document.getElementById('overlay');
  const meta = document.getElementById('control-meta');
  if (!svg || !meta) return;
  if (!layout.length) {
    pageFillMeta(meta, [['선택 상태', '선택할 컨트롤이 없습니다']]);
    return;
  }
  ctx.controlIndex = Math.max(0, Math.min(ctx.controlIndex, layout.length - 1));
  for (const node of svg.querySelectorAll('.ctl')) {
    const selected = Number(node.getAttribute('data-index')) === ctx.controlIndex;
    node.classList.toggle('selected', selected);
    node.setAttribute('aria-pressed', String(selected));
  }
  const select = document.getElementById('control-select');
  if (select) (/** @type {HTMLSelectElement} */ (select)).value = String(ctx.controlIndex);
  const row = layout[ctx.controlIndex];
  pageFillMeta(meta, [
    ['등록 번호', row?.regIndex === null || row?.regIndex === undefined ? '없음' : String(row.regIndex)],
    ['오프셋', String(pageNum(row?.offset, 0))],
    ['종류', String(pageNum(row?.kind, 0))],
    ['이름', typeof row?.name === 'string' && row.name ? row.name : '이름 없음'],
    ['위치', `${pageNum(row?.x, 0)} ${pageNum(row?.y, 0)}`],
    ['크기', `${pageNum(row?.w, 0)} 너비 ${pageNum(row?.h, 0)} 높이`],
    ['깊이', String(pageNum(row?.depth, 0))],
    ['자식 수', String(pageNum(row?.childCount, 0))],
    ['식별자', String(pageNum(row?.id16, 0))],
    ['확장 식별자', String(pageNum(row?.idWord, 0))],
    ['표시 상태', row?.visible === true ? '표시됨' : '숨김 또는 정보 없음'],
    ['터치 가능', row?.touchable === true ? '가능' : '불가 또는 정보 없음'],
  ]);
  const ring = svg.querySelector('.ctl-selected-ring');
  if (ring) {
    const insetX = pageNum(row?.w, 0) > 2 ? 1 : 0;
    const insetY = pageNum(row?.h, 0) > 2 ? 1 : 0;
    ring.setAttribute('x', String(pageNum(row?.x, 0) + insetX));
    ring.setAttribute('y', String(pageNum(row?.y, 0) + insetY));
    ring.setAttribute('width', String(Math.max(1, pageNum(row?.w, 1) - insetX * 2)));
    ring.setAttribute('height', String(Math.max(1, pageNum(row?.h, 1) - insetY * 2)));
    ring.removeAttribute('visibility');
  }
  if (focusRect) (/** @type {SVGGElement | null} */ (svg.querySelector(`[data-index="${ctx.controlIndex}"]`)))?.focus();
}
function pageSelectControl(ctx, index, focusRect) {
  ctx.controlIndex = index;
  pagePaintControl(ctx, focusRect);
}
function pagePaintOverlayBg(ctx) {
  const stage = document.getElementById('overlay-stage');
  const image = document.getElementById('overlay-bg');
  const toggle = document.getElementById('overlay-bg-toggle');
  if (!stage || !image) return;
  const form = ctx.formById.get(ctx.formId);
  const iso = form ? pageIsolatedOf(form) : null;
  const path = (/** @type {HTMLInputElement | null} */ (toggle))?.checked && iso ? pageIsolatedPath(iso, form.formId, 'web') : null;
  stage.classList.toggle('has-bg', Boolean(path));
  if (path) {
    (/** @type {HTMLImageElement} */ (image)).src = path;
    (/** @type {HTMLImageElement} */ (image)).alt = '격리 검사 웹 그림';
    image.hidden = false;
  } else {
    image.hidden = true;
    image.removeAttribute('src');
  }
}
function pageRenderOverlay(ctx) {
  const form = ctx.formById.get(ctx.formId);
  const svg = document.getElementById('overlay');
  const select = document.getElementById('control-select');
  if (!svg || !select) return;
  const layout = pageArr(form?.layout);
  const diffRows = pageDiffRows(form);
  const ns = svg.namespaceURI;
  svg.replaceChildren();
  select.replaceChildren();
  const background = document.createElementNS(ns, 'rect');
  background.setAttribute('class', 'surface-bg');
  for (const [k, v] of [['x', '0'], ['y', '0'], ['width', '1280'], ['height', '768']]) background.setAttribute(k, v);
  svg.appendChild(background);
  layout.forEach((row, index) => {
    const group = document.createElementNS(ns, 'g');
    const classes = ['ctl'];
    if (diffRows.has(index)) classes.push('is-diff');
    if (row?.visible === false) classes.push('is-hidden');
    group.setAttribute('class', classes.join(' '));
    group.setAttribute('tabindex', '0');
    group.setAttribute('role', 'button');
    group.setAttribute('data-index', String(index));
    group.setAttribute('aria-label', pageControlLabel(row, index));
    const title = document.createElementNS(ns, 'title');
    title.textContent = pageControlLabel(row, index);
    const rect = document.createElementNS(ns, 'rect');
    rect.setAttribute('x', String(pageNum(row?.x, 0)));
    rect.setAttribute('y', String(pageNum(row?.y, 0)));
    rect.setAttribute('width', String(Math.max(1, pageNum(row?.w, 1))));
    rect.setAttribute('height', String(Math.max(1, pageNum(row?.h, 1))));
    group.appendChild(title);
    group.appendChild(rect);
    svg.appendChild(group);
    const option = pageEl('option', '', pageControlLabel(row, index));
    option.value = String(index);
    select.appendChild(option);
  });
  const ring = document.createElementNS(ns, 'rect');
  ring.setAttribute('class', 'ctl-selected-ring');
  ring.setAttribute('pointer-events', 'none');
  ring.setAttribute('aria-hidden', 'true');
  ring.setAttribute('x', '0');
  ring.setAttribute('y', '0');
  ring.setAttribute('width', '0');
  ring.setAttribute('height', '0');
  ring.setAttribute('visibility', 'hidden');
  svg.appendChild(ring);
  if (!layout.length) {
    const option = pageEl('option', '', '선택할 컨트롤이 없습니다');
    option.value = '0';
    select.appendChild(option);
  }
  pagePaintControl(ctx, false);
  pagePaintOverlayBg(ctx);
}
function pageRenderMismatches(ctx) {
  const form = ctx.formById.get(ctx.formId);
  const list = document.getElementById('mismatch-list');
  if (!list) return;
  const samples = pageArr(form?.mismatches);
  const count = document.getElementById('mismatch-count');
  if (count) count.textContent = `${samples.length}개`;
  list.replaceChildren();
  if (!samples.length) {
    list.appendChild(pageEl('li', 'sample-ok', '불일치 표본이 없습니다'));
    return;
  }
  for (const s of samples) {
    const item = pageEl('li');
    item.appendChild(pageBadge(pageMismatchType(s?.type), 'b-bad'));
    item.appendChild(pageEl('span', '', `필드 ${pageVal(s?.field)}`));
    item.appendChild(pageEl('span', '', `지점 ${pageVal(s?.index)}`));
    if (typeof s?.x === 'number' && typeof s?.y === 'number') item.appendChild(pageEl('span', '', `위치 ${s.x} ${s.y}`));
    item.appendChild(pageEl('span', '', '예상'));
    item.appendChild(pageEl('code', '', pageVal(s?.expected)));
    item.appendChild(pageEl('span', '', '실제'));
    item.appendChild(pageEl('code', '', pageVal(s?.actual)));
    if (typeof s?.error === 'string' && s.error) item.appendChild(pageEl('span', 'sample-error', s.error));
    list.appendChild(item);
  }
}
function pageFrameOptions(ctx, form) {
  const options = [];
  const mine = pageArr(ctx.data?.frames).filter((f) => pageArr(f?.forms).includes(form?.formId));
  mine.forEach((frame, index) => options.push({
    value: `trace:${index}`,
    label: `${frame?.scenario ?? '시나리오 미상'} 프레임 ${pageNum(frame?.frame, 0)}`,
    kind: 'trace', frame, screen: null,
  }));
  const scenarios = [...new Set(mine.map((f) => f?.scenario).filter((n) => typeof n === 'string'))];
  for (const scenario of scenarios) {
    const screen = ctx.visualById.get(scenario);
    if (screen) options.push({ value: `visual:${screen.id}`, label: `실제 게임 화면 대조 ${screen.id}`, kind: 'visual', frame: null, screen });
  }
  return options;
}
function pageVisualMetaItems(screen) {
  const diag = pageIsDiagVisual(screen);
  const items = [
    ['화면', screen?.id ?? '-'],
    ['구분', diag ? '진단 전용' : '필수 검사'],
    ['판정', diag ? '판정 제외' : pageVisualPassLabel(screen)],
    ['상태', screen?.status ?? '-'],
    ['SSIM', pageFloat(screen?.ssim, 4)],
    ['RMSE', pageFloat(screen?.rmse, 2)],
    ['불일치율', pageFloat(screen?.mismatchPct, 2)],
    ['웹 그림의 검은색 외 픽셀', pageInt(screen?.nonBlackPixels)],
    ['기준 그림의 검은색 외 픽셀', pageInt(screen?.refNonBlackPixels)],
  ];
  if (Number.isInteger(screen?.rawDiffPixels) && screen.rawDiffPixels >= 0) items.push(['다른 픽셀 수', pageCountText(screen.rawDiffPixels)]);
  if (typeof screen?.note === 'string' && screen.note) items.push(['메모', screen.note]);
  return items;
}
function pageRenderFrameImage(ctx) {
  const select = document.getElementById('frame-select');
  const image = document.getElementById('frame-img');
  const empty = document.getElementById('frame-empty');
  const kind = document.getElementById('frame-kind');
  const meta = document.getElementById('frame-meta');
  const warningsBox = document.getElementById('frame-warnings');
  if (!select || !image || !kind || !meta) return;
  pagePaintModes('frame-modes', ctx.frameMode);
  const selected = ctx.frameOptions.find((o) => o.value === (/** @type {HTMLSelectElement} */ (select)).value) ?? null;
  if (!selected) {
    kind.textContent = '추적 프레임 없음';
    image.hidden = true;
    image.removeAttribute('src');
    if (empty) { empty.hidden = false; empty.textContent = '이 폼이 등장한 추적 프레임이 없습니다'; }
    pageFillMeta(meta, []);
    pageFillWarnings(warningsBox, []);
    return;
  }
  if (empty) empty.hidden = true;
  let path = null;
  let warnings = [];
  if (selected.kind === 'visual') {
    const screen = selected.screen;
    kind.textContent = pageIsDiagVisual(screen) ? '실제 게임 화면 · 참고용' : '실제 게임 화면 · 필수 검사';
    path = pageVisualPath(screen?.id, ctx.frameMode);
    warnings = pageVisualWarnings(screen);
    pageFillMeta(meta, pageVisualMetaItems(screen));
  } else {
    const frame = selected.frame;
    kind.textContent = '추적 프레임 측정 · 판정 제외';
    path = pageSafeTracePath(frame?.[ctx.frameMode], ctx.frameMode) ? frame[ctx.frameMode] : null;
    warnings = pageTraceWarnings(frame);
    pageFillMeta(meta, [
      ['시나리오', frame?.scenario ?? '-'],
      ['프레임', String(pageNum(frame?.frame, 0))],
      ['SSIM', pageFloat(frame?.ssim, 4)],
      ['불일치율', pageFloat(frame?.mismatchPct, 2)],
      ['RMSE', pageFloat(frame?.rmse, 2)],
      ['다른 픽셀 수', pageInt(frame?.rawDiffPixels)],
      ['기준 연산', pageInt(frame?.nativeOps)],
      ['웹 연산', pageInt(frame?.webOps)],
      ['기준 그림의 검은색 외 픽셀', pageInt(frame?.nativePixels)],
      ['웹 그림의 검은색 외 픽셀', pageInt(frame?.webPixels)],
      ['기준 건너뜀', pageInt(frame?.nativeSkipped)],
      ['웹 건너뜀', pageInt(frame?.webSkipped)],
      ['등장 폼', pageArr(frame?.forms).map((v) => String(pageNum(v, 0))).join(' ') || '-'],
    ]);
  }
  pageSetImage(image, path, selected.kind === 'visual' ? '선택한 실제 게임 화면 대조 그림' : '선택한 추적 프레임 그림', warningsBox, warnings);
}
function pageRenderFrames(ctx) {
  const form = ctx.formById.get(ctx.formId);
  const select = document.getElementById('frame-select');
  if (!select) return;
  ctx.frameOptions = form ? pageFrameOptions(ctx, form) : [];
  select.replaceChildren();
  for (const data of ctx.frameOptions) {
    const option = pageEl('option', '', data.label);
    option.value = data.value;
    select.appendChild(option);
  }
  if (!ctx.frameOptions.length) {
    const option = pageEl('option', '', '추적 프레임 없음');
    option.value = '';
    select.appendChild(option);
  } else if (!ctx.frameOptions.some((o) => o.value === ctx.frameValue)) ctx.frameValue = ctx.frameOptions[0].value;
  (/** @type {HTMLSelectElement} */ (select)).value = ctx.frameValue ?? '';
  pageRenderFrameImage(ctx);
}
function pageCountText(v) {
  return Number.isInteger(v) && v >= 0 ? `${v.toLocaleString('en-US')}개` : '정보 없음';
}
function pageRenderIsolated(ctx) {
  const form = ctx.formById.get(ctx.formId);
  const image = document.getElementById('isolated-img');
  const empty = document.getElementById('isolated-empty');
  const meta = document.getElementById('isolated-meta');
  const warningsBox = document.getElementById('isolated-warnings');
  if (!image || !meta) return;
  pagePaintModes('isolated-modes', ctx.isolatedMode);
  const iso = form ? pageIsolatedOf(form) : null;
  if (!iso) {
    if (empty) empty.hidden = false;
    image.hidden = true;
    image.removeAttribute('src');
    pageFillMeta(meta, [['상태', '격리 검사 데이터가 없습니다']]);
    pageFillWarnings(warningsBox, []);
    return;
  }
  if (empty) empty.hidden = true;
  const bbox = Array.isArray(iso.diffBbox) ? iso.diffBbox.map((x) => String(pageNum(x, 0))).join(' ') : pageVal(iso.diffBbox);
  const items = [
    ['그린 부분 수', pageCountText(iso.painted)],
    ['보이는 스프라이트 수', pageCountText(iso.visibleSprites)],
    ['연산 수', pageInt(iso.ops)],
    ['건너뜀 연산', pageInt(iso.skipped)],
    ['기준 그림의 검은색 외 픽셀', pageInt(iso.nativePixels)],
    ['웹 그림의 검은색 외 픽셀', pageInt(iso.webPixels)],
    ['SSIM', pageFloat(iso.ssim, 4)],
    ['불일치율 (최대 채널 차이 4 초과)', pageFloat(iso.mismatchPct, 2)],
    ['RMSE', pageFloat(iso.rmse, 2)],
    ['차이 영역', bbox || '-'],
  ];
  if (Number.isInteger(iso.rawDiffPixels) && iso.rawDiffPixels >= 0) {
    items.push(['다른 픽셀 수', pageCountText(iso.rawDiffPixels)]);
  }
  const replay = pageReplayOf(form);
  const replayBlank = !replay || replay.ops === 0 || iso.ops === 0 || iso.nativePixels === 0 || iso.webPixels === 0;
  if (replay) {
    items.push(
      ['재생 판정', replay.rawDiffPixels === 0 ? (replayBlank ? '완전 일치 (빈 화면)' : '완전 일치') : '차이 있음'],
      ['재생 연산 수', pageInt(replay.ops)],
      ['확대 또는 축소된 부분 수', pageInt(replay.scaled)],
      ['회전된 부분 수', pageInt(replay.rotated)],
      ['재생 차이 픽셀 수', pageInt(replay.rawDiffPixels)],
      ['최대 채널 차이', pageInt(replay.maxChannelDiff)],
    );
  } else {
    items.push(['재생 판정', '자료 없음']);
  }
  pageFillMeta(meta, items);
  const warnings = pageIsolatedWarnings(iso);
  if (!replay) warnings.push('원본 명령 재생 결과가 없습니다');
  else {
    if (replay.ops === 0) warnings.push('재생할 연산이 없습니다');
    if (replay.rawDiffPixels > 0) warnings.push('원본 명령 재생 결과와 웹 그림에 차이가 있습니다');
  }
  const primaryMode = ctx.isolatedMode === 'arm' || ctx.isolatedMode === 'armdiff';
  const path = primaryMode && !replay ? null : pageIsolatedPath(iso, form.formId, ctx.isolatedMode);
  pageSetImage(image, path, '격리 검사 그림', warningsBox, warnings);
}
function pageRenderLiveCapture(ctx) {
  const panel = document.getElementById('live-capture-panel');
  const image = document.getElementById('live-capture-img');
  const meta = document.getElementById('live-capture-meta');
  const warningsBox = document.getElementById('live-capture-warnings');
  if (!panel || !image || !meta) return;
  const form = ctx.formById.get(ctx.formId);
  const captures = { title: [33, '제목 화면'], screenrate: [31, '화면 비율 설정 화면'], mainmenu: [25, '메인 메뉴 화면'], 'hub-episode': [28, '허브 에피소드 화면'] };
  const entry = Object.entries(captures).find(([, value]) => form && value[0] === form.formId);
  if (!entry) {
    panel.hidden = true;
    image.hidden = true;
    image.removeAttribute('src');
    pageFillMeta(meta, []);
    pageFillWarnings(warningsBox, []);
    return;
  }
  panel.hidden = false;
  const [key, [, label]] = entry;
  const path = `live/${key}.png`;
  const safe = /^live\/(title|screenrate|mainmenu|hub-episode)\.png$/.test(path) ? path : null;
  pageFillMeta(meta, [
    ['화면', label],
    ['연결된 폼', `폼 ${form.formId}`],
    ['패널 기록', pageStrs(form.live).includes(key) ? '있음' : '없음'],
  ]);
  pageSetImage(image, safe, '실제 게임에서 확인한 화면', warningsBox, []);
}
function pageRenderDetail(ctx) {
  const form = ctx.formById.get(ctx.formId);
  const title = document.getElementById('detail-title');
  const badges = document.getElementById('detail-badges');
  const metrics = document.getElementById('detail-metrics');
  const boardNoteBox = document.getElementById('detail-board-note');
  if (!title || !badges || !metrics) return;
  if (!form) {
    title.textContent = '폼 데이터가 없습니다';
    badges.replaceChildren();
    if (boardNoteBox) boardNoteBox.replaceChildren();
    pageFillMeta(metrics, []);
    return;
  }
  const driver = typeof form.driver === 'string' && form.driver ? form.driver : '드라이버 없음';
  title.textContent = `폼 ${pageVal(form.formId)} ${driver}`;
  const totalBad = pageMismatchTotal(form);
  const originalBad = pageMismatchTotal(form.original);
  const live = pageStrs(form.live);
  const iso = pageIsolatedOf(form);
  badges.replaceChildren(
    pageBadge(pageVerdict(form.verdict), 'b-info'),
    pageBadge(totalBad > 0 ? '극장 기준 불일치 있음' : '극장 기준 불일치 없음', totalBad > 0 ? 'b-bad' : 'b-ok'),
    pageBadge(live.length ? '패널 기록 있음' : '패널 기록 없음', live.length ? 'b-live' : 'b-muted'),
    pageBadge(iso ? '격리 검사 자료 있음' : '격리 검사 자료 없음', iso ? 'b-diag' : 'b-muted'),
  );
  if (originalBad > 0) badges.appendChild(pageBadge(`오리지널 불일치 ${originalBad}건`, 'b-bad'));
  const boardNote = pageServerPostNote(form.formId);
  if (boardNote) badges.appendChild(pageBadge('서버 게시물 필요', 'b-warn'));
  if (boardNoteBox) {
    boardNoteBox.replaceChildren();
    if (boardNote) boardNoteBox.appendChild(pageEl('p', 'warn-line', boardNote));
  }
  const original = pageObj(form.original);
  pageFillMeta(metrics, [
    ['드라이버', driver], ['유형', pageVerdict(form.verdict)],
    ['컨트롤 수', pageInt(form.controls)], ['등록된 컨트롤', pageInt(form.registered)],
    ['검사 지점', pageInt(form.probes)], ['배치 불일치', pageInt(form.layoutMismatches)],
    ['클릭 판정 불일치', pageInt(form.hitMismatches)], ['트리 불일치', pageInt(form.treeMismatches)],
    ['측정한 스프라이트 부분', pageInt(form.spriteParts)], ['스프라이트 부분 불일치', pageInt(form.spriteMismatches)],
    ['오리지널 배치 불일치', pageInt(original.layoutMismatches)],
    ['오리지널 클릭 판정 불일치', pageInt(original.hitMismatches)],
    ['오리지널 트리 불일치', pageInt(original.treeMismatches)],
  ]);
  const staticList = pageStrs(form.static);
  const eventsList = pageStrs(form.events);
  pageFillChips(document.getElementById('presence-static'), staticList);
  pageFillChips(document.getElementById('presence-events'), eventsList);
  pageFillChips(document.getElementById('presence-live'), live);
  const setCount = (id, n) => { const el = document.getElementById(id); if (el) el.textContent = `${n}개`; };
  setCount('presence-static-count', staticList.length);
  setCount('presence-events-count', eventsList.length);
  setCount('presence-live-count', live.length);
  pageRenderLiveCapture(ctx);
  pageRenderIsolated(ctx);
  pageRenderOverlay(ctx);
  pageRenderMismatches(ctx);
  pageRenderFrames(ctx);
}
function pageSelectForm(ctx, formId) {
  if (!ctx.formById.has(formId)) return;
  ctx.formId = formId;
  ctx.controlIndex = 0;
  ctx.frameValue = null;
  const list = document.getElementById('form-list');
  if (list) {
    for (const button of /** @type {NodeListOf<HTMLButtonElement>} */ (list.querySelectorAll('[data-form-id]'))) {
      const active = Number(button.dataset.formId) === formId;
      button.classList.toggle('selected', active);
      button.setAttribute('aria-current', String(active));
    }
  }
  pageRenderDetail(ctx);
  if (window.matchMedia('(max-width: 860px)').matches) {
    document.getElementById('detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
function pageRenderVisual(ctx) {
  const select = document.getElementById('visual-select');
  const image = document.getElementById('visual-img');
  const kind = document.getElementById('visual-kind');
  const meta = document.getElementById('visual-meta');
  const warningsBox = document.getElementById('visual-warnings');
  if (!select || !image || !kind || !meta) return;
  ctx.visualId = (/** @type {HTMLSelectElement} */ (select)).value || ctx.visualId;
  const screen = ctx.visualById.get(ctx.visualId);
  pagePaintModes('visual-modes', ctx.visualMode);
  if (!screen) {
    kind.textContent = '시각 화면 없음';
    image.hidden = true;
    image.removeAttribute('src');
    pageFillMeta(meta, []);
    pageFillWarnings(warningsBox, []);
    return;
  }
  kind.textContent = pageIsDiagVisual(screen) ? '실제 게임 화면 · 참고용' : '실제 게임 화면 · 필수 검사';
  pageFillMeta(meta, pageVisualMetaItems(screen));
  pageSetImage(image, pageVisualPath(screen.id, ctx.visualMode), '선택한 실제 게임 화면 대조 그림', warningsBox, pageVisualWarnings(screen));
}
/** @param {unknown} row @returns {object | null} */
function pageDiagnosticRow(row) {
  if (typeof row !== 'object' || row === null || Array.isArray(row)) return null;
  const doc = /** @type {Record<string, unknown>} */ (row);
  if (typeof doc.aligned !== 'boolean') return null;
  const specs = {
    'episode_menu_default|both|false': { formId: 28, name: '에피소드 선택 · 1.5초', variantLabel: '두 버전 공통', native: 'episode/native.png', web: 'visual/episode_menu_default.web.png', cashshop: false },
    'episode_menu_default|both|true': { formId: 28, name: '에피소드 선택 · 45틱', variantLabel: '두 버전 공통', native: 'episode/native.png', web: 'visual/episode_menu_default.tick45.png', cashshop: false },
    'collection_main|both|false': { formId: 21, name: '컬렉션 화면', variantLabel: '두 버전 공통', native: 'menus/collection_main.native.png', web: 'visual/collection_main.web.png', cashshop: false },
    'summary_default|both|false': { formId: 19, name: '요약 화면', variantLabel: '두 버전 공통', native: 'menus/summary_default.native.png', web: 'visual/summary_default.web.png', cashshop: false },
    'mainmenu_rest|both|false': { formId: 25, name: '메인 메뉴 화면', variantLabel: '두 버전 공통', native: 'menus/mainmenu_rest.native.png', web: 'visual/mainmenu_rest.web.png', cashshop: false },
    'title_idle|both|false': { formId: 33, name: '타이틀 화면', variantLabel: '두 버전 공통', native: 'menus/title_idle.native.png', web: 'visual/title_idle.web.png', cashshop: false },
    'options_default|both|false': { formId: 22, name: '옵션 화면', variantLabel: '두 버전 공통', native: 'menus/options_default.native.png', web: 'visual/options_default.web.png', cashshop: false },
    'cashshop_default|theater|false': { formId: 26, name: '포인트 상점', variantLabel: '극장판', native: 'cashshop/theater.native.png', web: 'visual/cashshop_default.web.png', cashshop: true },
    'cashshop_default|original|false': { formId: 26, name: '포인트 상점', variantLabel: '오리지널', native: 'cashshop/original.native.png', web: 'visual/cashshop_default.web.png', cashshop: true },
    'shop_default|theater|false': { formId: 30, name: '일반 상점', variantLabel: '극장판', native: 'cashshop/shop.theater.native.png', web: 'visual/shop_default.web.png', cashshop: false },
    'shop_default|original|false': { formId: 30, name: '일반 상점', variantLabel: '오리지널', native: 'cashshop/shop.original.native.png', web: 'visual/shop_default.web.png', cashshop: false },
  };
  const spec = specs[`${String(doc.id)}|${String(doc.variant)}|${String(doc.aligned)}`];
  const cashWebOk = doc.web === 'visual/cashshop_default.web.png'
    || doc.web === 'visual/cashshop_default.dismissed.png';
  const dismissedWebById = {
    collection_main: 'visual/collection_main.dismissed.png',
    mainmenu_rest: 'visual/mainmenu_rest.dismissed.png',
  };
  const dismissedWebOk = doc.web === dismissedWebById[String(doc.id)];
  const webOk = spec?.cashshop ? cashWebOk
    : (dismissedWebOk || doc.web === spec?.web);
  if (!spec || doc.formId !== spec.formId || doc.native !== spec.native || !webOk) return null;
  if (typeof doc.ssim !== 'number' || !Number.isFinite(doc.ssim)) return null;
  if (spec.cashshop && (typeof doc.cardsSsim !== 'number' || !Number.isFinite(doc.cardsSsim) || typeof doc.modalSsim !== 'number' || !Number.isFinite(doc.modalSsim))) return null;
  return {
    ...spec,
    web: doc.web,
    ssim: doc.ssim,
    cardsSsim: spec.cashshop ? doc.cardsSsim : null,
    modalSsim: spec.cashshop ? doc.modalSsim : null,
  };
}
/** @param {unknown} row @returns {object | null} */
function pagePopupCase(row) {
  if (typeof row !== 'object' || row === null || Array.isArray(row)) return null;
  const doc = /** @type {Record<string, unknown>} */ (row);
  const specs = [
    ['ok', '확인 팝업', 'popup/ok.native.png', 'popup/ok.web.png'],
    ['yn', '예 아니오 팝업', 'popup/yn.native.png', 'popup/yn.web.png'],
    ['bronze', '브론즈 메달 팝업', 'popup/bronze.native.png', 'popup/bronze.web.png'],
    ['silver', '실버 메달 팝업', 'popup/silver.native.png', 'popup/silver.web.png'],
    ['gold', '골드 메달 팝업', 'popup/gold.native.png', 'popup/gold.web.png'],
    ['points', '포인트 팝업', 'popup/points.native.png', 'popup/points.web.png'],
    ['cap', '포인트 상한 팝업', 'popup/cap.native.png', 'popup/cap.web.png'],
    ['negative', '음수 포인트 팝업', 'popup/negative.native.png', 'popup/negative.web.png'],
  ];
  const spec = specs.find((entry) => entry[0] === doc.id);
  if (!spec) return null;
  if (doc.frameCount !== 13 || doc.rawDiffPixels !== 0) return null;
  if (!Number.isSafeInteger(doc.nativeOps) || /** @type {number} */ (doc.nativeOps) < 0) return null;
  if (doc.native !== spec[2] || doc.web !== spec[3]) return null;
  return {
    id: spec[0], name: spec[1], nativeOps: doc.nativeOps, frameCount: 13, rawDiffPixels: 0,
    native: spec[2], web: spec[3],
  };
}
/** @param {unknown} popup @returns {object | null} */
function pagePopupData(popup) {
  if (typeof popup !== 'object' || popup === null || Array.isArray(popup)) return null;
  const doc = /** @type {Record<string, unknown>} */ (popup);
  if (doc.caseCount !== 8 || doc.frameCount !== 104 || doc.nativeOps !== 1010 || doc.rawDiffPixels !== 0) return null;
  const rawCases = pageArr(doc.cases);
  if (rawCases.length !== 8) return null;
  const cases = rawCases.map(pagePopupCase);
  if (cases.some((entry) => entry === null)) return null;
  const byId = new Map(cases.map((entry) => [entry?.id, entry]));
  if (byId.size !== 8) return null;
  const ordered = ['ok', 'yn', 'bronze', 'silver', 'gold', 'points', 'cap', 'negative']
    .map((id) => byId.get(id));
  if (ordered.some((entry) => entry === undefined)) return null;
  return { caseCount: 8, frameCount: 104, nativeOps: 1010, rawDiffPixels: 0, cases: ordered };
}
function pageRenderPopup(popup) {
  const box = document.getElementById('popup-diagnostics');
  if (!box) return false;
  box.replaceChildren();
  if (!popup) {
    box.hidden = true;
    return false;
  }
  box.hidden = false;
  box.appendChild(pageEl('h3', '', '팝업 추가 진단'));
  box.appendChild(pageEl('p', 'muted small', '팝업 종류 8개를 확인했습니다. 각 팝업 케이스마다 13개 나이를 측정해 모두 104개 프레임을 캡처했습니다.'));
  box.appendChild(pageEl('p', 'muted small', '측정 나이는 1, 5, 8, 9, 10, 12, 16, 30, 45, 46, 50, 53, 54틱입니다.'));
  box.appendChild(pageEl('p', 'muted small', '극장판 원본과 오리지널 원본마다 1010개 명령을 확인했습니다. 같은 래스터로 재생한 그림에서 RGB 채널이 다른 픽셀은 0개입니다.'));
  box.appendChild(pageEl('p', 'muted small', '아래 그림 링크는 45틱에 재생한 명령 그림이며 브라우저 캡처가 아닙니다.'));
  const list = pageEl('ul', 'popup-grid');
  for (const entry of popup.cases) {
    const card = pageEl('li', 'popup-card');
    card.appendChild(pageEl('h4', '', `${entry.name} ${entry.id}`));
    card.appendChild(pageEl('p', 'small', `13개 프레임 · 명령 ${pageInt(entry.nativeOps)}개 · RGB 차이 픽셀 ${pageInt(entry.rawDiffPixels)}개`));
    const links = pageEl('p', 'popup-links');
    const nativeLink = document.createElement('a');
    nativeLink.href = entry.native;
    nativeLink.textContent = '네이티브 재생 그림 열기';
    nativeLink.setAttribute('aria-label', `${entry.name} 45틱 네이티브 재생 그림 열기`);
    links.appendChild(nativeLink);
    const webLink = document.createElement('a');
    webLink.href = entry.web;
    webLink.textContent = '웹 재생 그림 열기';
    webLink.setAttribute('aria-label', `${entry.name} 45틱 웹 재생 그림 열기`);
    links.appendChild(webLink);
    card.appendChild(links);
    list.appendChild(card);
  }
  box.appendChild(list);
  return true;
}
function pageRenderDiagnostics(ctx) {
  const section = document.getElementById('diagnostics');
  const box = document.getElementById('diagnostics-box');
  if (!section || !box) return;
  const rows = pageArr(ctx.data?.diagnostics).map(pageDiagnosticRow).filter(Boolean);
  const popup = pagePopupData(ctx.data?.popup);
  if (!rows.length && !popup) {
    pageRenderPopup(null);
    return;
  }
  section.hidden = false;
  box.replaceChildren();
  if (rows.length) {
    box.appendChild(pageEl('p', 'muted small', '같은 설정으로 초기화한 뒤 원본 그리기 명령을 재생해 웹 화면과 비교했습니다. 필수 6개 화면의 판정에는 영향을 주지 않습니다. 웹은 배너와 오프라인 상점 8개 항목을 유지합니다. 원본 두 버전도 일반 상점의 패키지 칸과 포인트 상점 하단 안내문에서 차이가 납니다. '
      + '안내를 닫은 뒤 캡처한 그림이 있으면 그 그림을 비교하고 없으면 첫 방문 웹 그림을 비교합니다.'));
    const linkCell = (path, label) => {
      const link = document.createElement('a');
      link.textContent = '열기';
      link.href = path;
      link.setAttribute('aria-label', `${label} 열기`);
      return link;
    };
    const headers = ['화면', '원본', '전체 SSIM', '카드 SSIM', '모달 SSIM', '네이티브 재생 그림', '브라우저 캡처'];
    const tableWrap = pageTable(
      headers,
      rows.map((row) => [
        row.name,
        row.variantLabel,
        pageFloat(row.ssim, 4),
        row.cashshop ? pageFloat(row.cardsSsim, 4) : '-',
        row.cashshop ? pageFloat(row.modalSsim, 4) : '-',
        linkCell(row.native, `${row.name} ${row.variantLabel} 네이티브 재생 그림`),
        linkCell(row.web, `${row.name} ${row.variantLabel} 브라우저 캡처`),
      ]),
    );
    const bodyRows = tableWrap.querySelectorAll('tbody tr');
    rows.forEach((row, rowIndex) => {
      bodyRows[rowIndex]?.querySelectorAll('td').forEach((cell, cellIndex) => {
        if (cellIndex > 0) cell.setAttribute('data-label', headers[cellIndex]);
        if (!row.cashshop && (cellIndex === 3 || cellIndex === 4)) cell.classList.add('diag-empty');
      });
    });
    box.appendChild(tableWrap);
  }
  pageRenderPopup(popup);
  const nav = document.getElementById('jump-nav');
  if (nav && !nav.querySelector('a[href="#diagnostics"]')) {
    const link = document.createElement('a');
    link.textContent = '추가 진단';
    link.href = '#diagnostics';
    nav.appendChild(link);
  }
}
function pageBoot() {
  const dataElement = document.getElementById('rop6-data');
  const title = document.getElementById('detail-title');
  let data = null;
  try {
    data = JSON.parse(dataElement ? dataElement.textContent : 'null');
  } catch {
    if (title) title.textContent = '내장 데이터를 읽지 못했습니다';
    return;
  }
  document.getElementById('overview')?.after(document.getElementById('forms'), document.getElementById('detail'));
  const forms = [...pageArr(data?.forms)].sort((a, b) => pageNum(a?.formId, 0) - pageNum(b?.formId, 0));
  const visual = pageArr(data?.visual);
  const firstStrict = visual.find((s) => !pageIsDiagVisual(s));
  const ctx = {
    data,
    forms,
    frames: pageArr(data?.frames),
    visual,
    formById: new Map(forms.map((f) => [f?.formId, f])),
    visualById: new Map(visual.map((s) => [s?.id, s])),
    formId: forms[0]?.formId,
    controlIndex: 0,
    frameMode: 'diff',
    frameValue: null,
    frameOptions: [],
    visualMode: 'web',
    visualId: firstStrict?.id || visual[0]?.id || '',
    isolatedMode: 'web',
  };
  const closestData = (event, selector) => (event.target instanceof Element ? event.target.closest(selector) : null);
  const list = document.getElementById('form-list');
  list?.addEventListener('click', (event) => {
    const target = closestData(event, '[data-form-id]');
    if (target) pageSelectForm(ctx, Number(target.dataset.formId));
  });
  list?.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const target = closestData(event, '[data-form-id]');
    if (!target) return;
    event.preventDefault();
    pageSelectForm(ctx, Number(target.dataset.formId));
  });
  document.getElementById('form-search')?.addEventListener('input', () => pageApplyFilter(ctx));
  document.getElementById('status-filter')?.addEventListener('change', () => pageApplyFilter(ctx));
  document.getElementById('type-filter')?.addEventListener('change', () => pageApplyFilter(ctx));
  document.getElementById('control-select')?.addEventListener('change', (event) => pageSelectControl(ctx, Number((/** @type {HTMLSelectElement} */ (event.target)).value), false));
  const stepForm = (dir) => {
    const ids = [.../** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll('#form-list [data-form-id]'))]
      .filter((button) => !button.hidden)
      .map((button) => Number(button.dataset.formId));
    if (!ids.length) return;
    const index = ids.indexOf(ctx.formId);
    const next = ids[index < 0 ? (dir > 0 ? 0 : ids.length - 1) : (index + dir + ids.length) % ids.length];
    pageSelectForm(ctx, next);
  };
  document.getElementById('form-prev')?.addEventListener('click', () => stepForm(-1));
  document.getElementById('form-next')?.addEventListener('click', () => stepForm(1));
  document.getElementById('control-prev')?.addEventListener('click', () => pageSelectControl(ctx, ctx.controlIndex - 1, false));
  document.getElementById('control-next')?.addEventListener('click', () => pageSelectControl(ctx, ctx.controlIndex + 1, false));
  document.getElementById('overlay-bg-toggle')?.addEventListener('change', () => pagePaintOverlayBg(ctx));
  const overlay = document.getElementById('overlay');
  overlay?.addEventListener('click', (event) => {
    const target = closestData(event, '.ctl');
    if (target) pageSelectControl(ctx, Number(target.dataset.index), false);
  });
  overlay?.addEventListener('keydown', (event) => {
    const target = closestData(event, '.ctl');
    if (!target) return;
    const index = Number(target.dataset.index);
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pageSelectControl(ctx, index, false); }
    else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') { event.preventDefault(); pageSelectControl(ctx, index + 1, true); }
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') { event.preventDefault(); pageSelectControl(ctx, index - 1, true); }
  });
  document.getElementById('frame-select')?.addEventListener('change', (event) => {
    ctx.frameValue = (/** @type {HTMLSelectElement} */ (event.target)).value;
    pageRenderFrameImage(ctx);
  });
  const bindModes = (id, key, render) => {
    document.getElementById(id)?.addEventListener('click', (event) => {
      const target = closestData(event, '[data-mode]');
      if (!target) return;
      ctx[key] = target.dataset.mode;
      render(ctx);
    });
  };
  bindModes('frame-modes', 'frameMode', pageRenderFrameImage);
  bindModes('visual-modes', 'visualMode', pageRenderVisual);
  bindModes('isolated-modes', 'isolatedMode', pageRenderIsolated);
  document.getElementById('visual-select')?.addEventListener('change', () => pageRenderVisual(ctx));
  pageRenderOverview(ctx);
  pageRenderSummary(ctx);
  pageRenderDiagnostics(ctx);
  pageRenderForms(ctx);
  pageRenderDetail(ctx);
  pageRenderVisual(ctx);
  pageApplyFilter(ctx);
}

const PAGE_CLIENT_FUNCTIONS = [
  pageEl, pageArr, pageObj, pageStrs, pageNum, pageInt, pageFloat, pageVal, pageBadge, pageFillMeta,
  pageStat, pageTable, pageVerdict, pageServerPostNote, pageVariant, pageMismatchType, pageIsDiagVisual, pageVisualPass,
  pageVisualPassLabel, pageCrop, pageTraceWarnings, pageVisualWarnings, pageIsolatedWarnings,
  pageFillWarnings, pagePaintModes, pageSetImage, pageSafeTracePath, pageVisualPath, pageIsolatedPath,
  pageMismatchTotal, pageDiffRows, pageControlLabel, pageIsolatedOf, pageReplayOf, pageRenderOverview, pageSourceLabel,
  pageTraceCard, pageRenderSummary, pageDiagnosticRow, pagePopupCase, pagePopupData, pageRenderPopup,
  pageRenderDiagnostics, pageRenderForms, pageApplyFilter, pageFillChips, pagePaintControl, pagePaintOverlayBg,
  pageSelectControl, pageRenderOverlay, pageRenderMismatches, pageFrameOptions, pageVisualMetaItems,
  pageRenderFrameImage, pageRenderFrames, pageCountText, pageRenderIsolated, pageRenderLiveCapture, pageRenderDetail,
  pageSelectForm, pageRenderVisual, pageBoot,
];

/**
 * Render the standalone Pack 6 review page from validated review data.
 * @param {object} data validated data in rop6-review-v1 shape.
 * @returns {string} standalone offline HTML document.
 */
export function renderRop6Review(data) {
  const json = (JSON.stringify(data ?? null) ?? 'null')
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  const client = `${PAGE_CLIENT_FUNCTIONS.map((fn) => fn.toString()).join('\n')}\npageBoot();`;
  const seg = (id, active) => `<div class="seg" id="${id}" role="group" aria-label="그림 종류">`
    + `<button type="button" data-mode="ref" aria-pressed="${active === 'ref'}">기준 그림</button>`
    + `<button type="button" data-mode="web" aria-pressed="${active === 'web'}">웹 그림</button>`
    + `<button type="button" data-mode="diff" aria-pressed="${active === 'diff'}">차이 그림</button></div>`;
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>팩 6 화면 검수</title>
<style>${CSS}</style>
</head>
<body>
<header class="hero"><div class="hero-inner">
<h1>팩 6 화면 검수</h1>
<p>일반판과 극장판의 폼 배치와 터치 판정을 웹과 대조했습니다. 원본의 그리기 명령과 웹 폼은 같은 Chromium에서 그려 픽셀별로 비교합니다.</p>
<p><span id="hero-badge" class="badge b-muted">판정 확인 중</span></p>
</div></header>
<main>
<nav class="jump" id="jump-nav" aria-label="빠른 이동">
<a href="#overview">요약</a><a href="#forms">폼</a><a href="#detail">선택한 폼</a><a href="#visual">화면</a>
</nav>
<section id="overview" aria-labelledby="overview-title">
<h2 id="overview-title">개요</h2>
<div id="errors-box"></div>
<div id="overview-stats" class="stats"></div>
<details><summary>검사 수치 더 보기</summary><div id="overview-more" class="stats"></div></details>
<p class="muted small">실행 화면 통과 표시는 SSIM 0.92 이상을 기준으로 합니다. Pillow 기준 그림과 참고용 실행 화면은 판정에 넣지 않습니다. 원본 명령 재생은 필수 검사입니다.</p>
</section>
<section id="evidence" aria-labelledby="evidence-title">
<h2 id="evidence-title">근거 구분 안내</h2>
<div class="legend-grid">
<article class="legend-card"><span class="badge b-info">원본 폼 대조</span><p>오프라인 기준 레이아웃과 웹 폼 해석 결과를 비교합니다. 게임 실행 화면이 아닙니다.</p></article>
<article class="legend-card"><span class="badge b-info">정적 시나리오 등장</span><p>정적 추적 프레임에서 실제로 확인된 폼입니다. 검수 패널 기록으로 보지 않습니다.</p></article>
<article class="legend-card"><span class="badge b-info">이벤트 시나리오 등장</span><p>이벤트 추적 프레임에서 실제로 확인된 폼입니다. 검수 패널 기록으로 보지 않습니다.</p></article>
<article class="legend-card"><span class="badge b-live">검수 패널 기록</span><p>런타임 스택에서 확인된 폼입니다. 라이브 시각 화면은 실제 웹 실행 캡처입니다.</p></article>
<article class="legend-card"><span class="badge b-diag">격리 검사</span><p>폼 하나만 검은 배경에 그린 진단 그림입니다. 게임 실행 화면이 아니며 일부 폼은 빈 화면이 예상됩니다.</p></article>
</div>
</section>
<section id="variants" aria-labelledby="variants-title">
<h2 id="variants-title">두 원본 폼 대조 요약</h2>
<div id="variants-box"></div>
<p class="muted small">상세 배치는 극장 원본의 행 데이터를 사용합니다. 오리지널 원본은 폼별 개수만 제공됩니다. 스프라이트 부분 불일치는 빠지거나 더해진 부분을 포함하며 그림 집합과 자료와 컷과 이미지와 클립 중 하나라도 기준과 다르면 셉니다.</p>
</section>
<section id="source" aria-labelledby="source-title">
<h2 id="source-title">소스 감사</h2>
<div id="source-box"></div>
</section>
<section id="traces" aria-labelledby="traces-title">
<h2 id="traces-title">추적 시나리오 요약</h2>
<div id="traces-box" class="two-col"></div>
<div id="frames-diag-box"></div>
</section>
<section id="visual" aria-labelledby="visual-title">
<h2 id="visual-title">시각 대조</h2>
<p id="visual-badges" class="badges"></p>
<div id="visual-table-box"></div>
<div class="viewer-grid">
<div>
<div class="toolbar"><label for="visual-select">시각 화면 선택</label><select id="visual-select"></select>${seg('visual-modes', 'web')}</div>
<p><span id="visual-kind" class="badge b-gate">실제 게임 화면</span></p>
<img id="visual-img" class="frame-img" alt="선택한 시각 대조 그림" hidden>
<div id="visual-warnings"></div>
</div>
<div><h3>선택한 화면 측정값</h3><dl id="visual-meta" class="metrics compact"></dl></div>
</div>
</section>
<section id="diagnostics" aria-labelledby="diagnostics-title" hidden>
<h2 id="diagnostics-title">추가 진단</h2>
<div id="diagnostics-box"></div>
<div id="popup-diagnostics" hidden></div>
</section>
<section id="forms" aria-labelledby="forms-title">
<h2 id="forms-title">폼 목록</h2>
<p class="muted small" id="form-verdict-note">유형은 원본이 화면을 생성하는 방식입니다. 로컬 생성 경로라도 서버 데이터가 없으면 진입할 수 없습니다. 실행 중에 관측한 폼은 패널 기록에서 확인하세요.</p>
<div class="filter-bar">
<div><label for="form-search">검색</label><input id="form-search" type="search" placeholder="번호나 드라이버 이름 또는 게시물 입력" autocomplete="off"></div>
<div><label for="status-filter">상태</label><select id="status-filter">
<option value="all">전체 상태</option>
<option value="diff">불일치 있음</option>
<option value="clean">불일치 없음</option>
<option value="live">패널 기록 있음</option>
<option value="notlive">패널 기록 없음</option>
</select></div>
<div><label for="type-filter">유형</label><select id="type-filter"></select></div>
</div>
<p id="filter-result" class="muted" aria-live="polite"></p>
<ul id="form-list"></ul>
</section>
<section id="detail" aria-labelledby="detail-title">
<h2 id="detail-title">폼 상세</h2>
<p><a href="#forms">폼 목록으로 돌아가기</a></p>
<div id="detail-badges" class="badges"></div>
<div id="detail-board-note"></div>
<div class="toolbar"><button type="button" id="form-prev">이전 폼</button><button type="button" id="form-next">다음 폼</button></div>
<section class="mini" id="isolated-panel">
<h3>격리 검사 그림 <span id="isolated-kind" class="badge b-gate">원본 명령 재생 필수 검사</span></h3>
<p class="muted">검은 배경에서 초기 상태의 폼만 그렸습니다. 원본 명령 재생은 필수 검사이고 Pillow 그림은 참고용이라 판정에 넣지 않습니다.</p>
<div class="toolbar"><div class="seg" id="isolated-modes" role="group" aria-label="격리 검사 그림 종류"><button type="button" data-mode="arm" aria-pressed="false">원본 명령 재생</button><button type="button" data-mode="armdiff" aria-pressed="false">재생 차이</button><button type="button" data-mode="web" aria-pressed="true">웹 그림</button><button type="button" data-mode="ref" aria-pressed="false">Pillow 기준 그림</button><button type="button" data-mode="diff" aria-pressed="false">Pillow 기준 차이</button></div></div>
<p id="isolated-empty" class="muted" hidden>격리 검사 데이터가 없습니다</p>
<img id="isolated-img" class="frame-img" alt="격리 검사 그림" hidden>
<div id="isolated-warnings"></div>
<dl id="isolated-meta" class="metrics compact"></dl>
</section>
<section class="mini" id="layout-panel">
<h3>원본 폼 배치</h3>
<p class="muted">원본 배치와 웹 해석을 겹쳐 표시합니다. 빨간 테두리는 배치 불일치 표본이 있는 행입니다.</p>
<div class="toolbar"><label for="control-select">컨트롤 선택</label><select id="control-select"></select>
<button type="button" id="control-prev">이전 컨트롤</button><button type="button" id="control-next">다음 컨트롤</button>
<label class="check"><input type="checkbox" id="overlay-bg-toggle" checked> 웹 그림 위에 표시</label></div>
<div class="overlay-wrap"><div class="overlay-stage" id="overlay-stage"><img id="overlay-bg" class="overlay-bg" alt="격리 검사 웹 그림" hidden><svg id="overlay" viewBox="0 0 1280 768" role="group" aria-label="1280 대 768 컨트롤 배치"></svg></div></div>
<p class="hint">사각형을 클릭하거나 키보드 방향키로 이동하고 Enter 또는 Space로 선택할 수 있습니다</p>
<dl id="control-meta" class="metrics compact"></dl>
</section>
<section class="mini">
<h3>불일치 표본 <span class="count" id="mismatch-count"></span></h3>
<ul id="mismatch-list" class="samples"></ul>
</section>
<section class="mini">
<h3>추적 프레임과 실제 게임 화면 대조</h3>
<p class="muted">추적 프레임 측정과 실제 게임 화면 대조를 구분해 표시합니다. 건너뜀 연산은 각 프레임 측정값에 표시합니다.</p>
<p><span id="frame-kind" class="badge b-diag">추적 프레임 측정 · 판정 제외</span></p>
<div class="toolbar"><label for="frame-select">프레임 선택</label><select id="frame-select"></select>${seg('frame-modes', 'diff')}</div>
<p id="frame-empty" class="muted" hidden>이 폼이 등장한 추적 프레임이 없습니다</p>
<img id="frame-img" class="frame-img" alt="선택한 프레임 그림" hidden>
<div id="frame-warnings"></div>
<dl id="frame-meta" class="metrics compact"></dl>
</section>
<details id="detail-more">
<summary>상세 수치와 확인 기록</summary>
<dl id="detail-metrics" class="metrics"></dl>
<div class="presence-grid">
<section class="mini"><h3>정적 시나리오 등장 <span class="count" id="presence-static-count"></span></h3><ul id="presence-static" class="chips"></ul><p class="muted">정적 추적 프레임에서 확인된 폼입니다. 게임을 실행할 때 확인한 기록으로 보지 않습니다.</p></section>
<section class="mini"><h3>이벤트 시나리오 등장 <span class="count" id="presence-events-count"></span></h3><ul id="presence-events" class="chips"></ul><p class="muted">이벤트 추적 프레임에서 확인된 폼입니다. 게임을 실행할 때 확인한 기록으로 보지 않습니다.</p></section>
<section class="mini"><h3>검수 패널 기록 <span class="count" id="presence-live-count"></span></h3><ul id="presence-live" class="chips"></ul><p class="muted">게임 실행 기록에서 확인된 경우에만 표시합니다. 추적 프레임에 등장했다는 이유만으로 확인한 것으로 추정하지 않습니다.</p></section>
</div>
<section class="mini" id="live-capture-panel" hidden>
<h3>실제 게임에서 확인한 화면 <span class="badge b-live">참고 이미지</span></h3>
<p class="muted">검수 패널에서 캡처한 참고 이미지입니다. 배치 판정 근거로 사용하지 않습니다.</p>
<img id="live-capture-img" class="frame-img" alt="실제 게임에서 확인한 화면" hidden>
<div id="live-capture-warnings"></div>
<dl id="live-capture-meta" class="metrics compact"></dl>
</section>
</details>
</section>
</main>
<footer>이 파일은 네트워크 없이 열 수 있습니다. 이미지 경로는 trace-images와 visual, isolated, episode, menus, cashshop, popup 폴더의 허용 패턴만 표시합니다. 원본 명령 재생은 필수 검사입니다. Pillow 기준 그림은 참고용입니다. 실제 게임에서 확인한 화면은 live 폴더의 참고 이미지로 따로 표시합니다.</footer>
<noscript><p>이 리뷰를 보려면 브라우저에서 자바스크립트를 활성화해야 합니다.</p></noscript>
<script type="application/json" id="rop6-data">${json}</script>
<script>${client}</script>
</body>
</html>
`;
}
