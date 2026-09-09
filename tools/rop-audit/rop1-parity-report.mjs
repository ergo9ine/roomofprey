// Pure standalone HTML renderer. No filesystem/DOM/CPU/child/process writes.
import assert from 'node:assert/strict';
import { makeCoverage } from './rop1-parity-catalog.mjs';

const escape = value => String(value ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const raw = value => value === undefined ? '미기록' : JSON.stringify(value, null, 2) ?? '미기록';
const pre = value => '<pre>' + escape(raw(value)) + '</pre>';
const categoryKo = { match: '범위 일치', differences: '불일치', diagnostic: '진단 관측', failed: '실패', blocked: '차단', notrun: '미실행' };
const representationKo = { EXACT_RGBA8: '저장 RGBA8 일치', SAME_RGB565_BUCKET_RGBA8_DIFFERENCE: '동일 RGB565 버킷의 RGBA8 표현 차이',
  UNCLASSIFIED_RGBA8_DIFFERENCE: '원인 미분류 RGBA8 차이' };

// Root verifies local artifact existence/ownership; this renderer only refuses
// unsafe link syntax. It never fetches, hashes, rewrites or invents an image.
function localLink(path) {
  if (typeof path !== 'string' || !path.length || path.length > 4096
    || /[\x00-\x1f\x7f\\%?#]/.test(path) || path.startsWith('/')
    || /^[A-Za-z][A-Za-z0-9+.-]*:/.test(path)) return null;
  const parts = path.split('/');
  if (parts.some(p => !p || p === '.' || p === '..' || p.includes(':'))) return null;
  try { return parts.map(p => encodeURIComponent(p)).join('/'); }
  catch { return null; } // Malformed UTF-16 is untrusted link text, not a URL.
}
function link(path, label) {
  const href = localLink(path);
  return href ? `<a href="${escape(href)}">${escape(label)}</a>`
    : `<span>경로 검증 필요: ${escape(path)}</span>`;
}
function artifactLinks(artifact) {
  if (artifact === undefined || artifact === null) return '';
  if (typeof artifact === 'string') return '<p>' + link(artifact, 'result.json / 원자료') + '</p>';
  if (typeof artifact !== 'object' || Array.isArray(artifact)) return pre(artifact);
  return '<ul>' + Object.entries(artifact).map(([name, path]) =>
    '<li>' + escape(name) + ': ' + (typeof path === 'string' ? link(path, path) : pre(path)) + '</li>').join('') + '</ul>';
}
function representationLabel(shot) {
  const r = shot.representation, unknown = '표현 메타데이터 미검산';
  if (!r || typeof r.classification !== 'string' || !Object.hasOwn(representationKo, r.classification)
    || !Number.isSafeInteger(shot.width) || shot.width <= 0 || !Number.isSafeInteger(shot.height) || shot.height <= 0
    || !Number.isSafeInteger(shot.width * shot.height) || shot.width * shot.height > 1024 * 1024
    || !['rgba_different_pixels', 'rgb565_different_pixels', 'alpha_different_pixels'].every(k =>
      Number.isSafeInteger(r[k]) && r[k] >= 0 && r[k] === shot[k])
    || r.rgb565_different_pixels > r.rgba_different_pixels || r.alpha_different_pixels > r.rgb565_different_pixels
    || r.rgba_different_pixels > shot.width * shot.height
    || !Number.isInteger(r.rgba_max_channel_delta) || r.rgba_max_channel_delta < 0 || r.rgba_max_channel_delta > 255
    || r.cursor_contamination !== 'NOT_ASSESSED' || r.physical_display !== 'NOT_PROVEN' || r.full_pack_parity !== 'NOT_PROVEN') return unknown;
  if (r.classification === 'EXACT_RGBA8') return r.rgba_different_pixels === 0 && r.rgba_max_channel_delta === 0
    && r.difference_bounds === null ? representationKo[r.classification] : unknown;
  const b = r.difference_bounds;
  if (!(r.rgba_different_pixels > 0 && r.rgba_max_channel_delta > 0 && Array.isArray(b) && b.length === 4
    && b.every(v => Number.isSafeInteger(v) && v >= 0) && b[0] <= b[2] && b[1] <= b[3]
    && b[2] < shot.width && b[3] < shot.height
    && (b[2] - b[0] + 1) * (b[3] - b[1] + 1) >= r.rgba_different_pixels)) return unknown;
  if (r.classification === 'SAME_RGB565_BUCKET_RGBA8_DIFFERENCE' && !(r.rgb565_different_pixels === 0
    && r.alpha_different_pixels === 0 && r.native_canonical_expansion_mismatches === 0 && r.opaque_pair === true
    && r.rgba_max_channel_delta <= 7)) return unknown;
  return representationKo[r.classification];
}
function shotLinks(shots) {
  if (!Array.isArray(shots) || !shots.length) return '<p>저장된 원본·웹 PNG 쌍 없음.</p>';
  const paired = shots.filter(s => s && Number.isSafeInteger(s.index) && s.index >= 0 && localLink(s.native) && localLink(s.web));
  const selected = [...new Set([paired[0], paired.find(s => s.rgb565_different_pixels > 0),
    paired.find(s => s.rgba_different_pixels > 0), paired.at(-1)])].filter(Boolean);
  const preview = '<div class="previews">' + selected.map(s => `<figure><figcaption>프레임 ${s.index}: RGB565 ${escape(s.rgb565_different_pixels ?? '미검산')}px · RGBA8 ${escape(s.rgba_different_pixels ?? '미검산')}px</figcaption>
${s.representation ? '<p>' + escape(representationLabel(s)) + ' · 최대 채널 차이 ' + escape(s.representation.rgba_max_channel_delta) + '<br>숫자 분류만 수행. 커서·물리 표시·제품 원인은 판정하지 않음.</p>' : ''}
<a href="${escape(localLink(s.native))}"><img loading="lazy" src="${escape(localLink(s.native))}" alt="원본 전체 프레임 ${s.index}"></a>
<a href="${escape(localLink(s.web))}"><img loading="lazy" src="${escape(localLink(s.web))}" alt="웹 전체 프레임 ${s.index}"></a></figure>`).join('') + '</div>';
  return preview + '<details><summary>검산한 PNG 전체 쌍 ' + paired.length + '개</summary><ul class="shots">' + shots.map(s => {
    const paired = s && Number.isSafeInteger(s.index) && s.index >= 0 && localLink(s.native) && localLink(s.web);
    return paired ? `<li>프레임 ${s.index}: ${link(s.native, '원본')} · ${link(s.web, '웹')}</li>`
      : '<li>경로 검증 필요 — 연결하지 않은 원자료: ' + escape(raw(s)) + '</li>';
  }).join('') + '</ul></details>';
}

function webSurfaceLinks(value, category, earned = false) {
  if (category !== 'diagnostic' || !Array.isArray(value?.web_surfaces)) return '';
  const shots = value.web_surfaces.filter(s => s && Number.isSafeInteger(s.index) && s.index >= 0 && localLink(s.path)
    && s.width === 240 && s.height === 400 && typeof s.label === 'string');
  const selected = [...new Set([shots[0], shots.find(s => s.label === (earned ? 'first-stable-room' : 'boot-title-gate')),
    ...(earned ? [shots.find(s => s.surface === 'ACTUAL_MOUNTED_ID0_MG_WALL')] : []), shots.at(-1)])].filter(Boolean);
  return (earned ? '<p>고정 웹 정상 경로·ID0 결과 확인·room19 화면의 진단. 원본 PNG 쌍·픽셀 일치·전체 게임 승인은 없습니다.</p>'
    : '<p>무입력 웹 부팅 화면만 관측. 원본 PNG 쌍이 없으며 픽셀 일치·첫 방·게임 동작 승인은 0입니다.</p>')
    + '<div class="previews">' + selected.map(s => `<figure><figcaption>웹 진단 프레임 ${s.index}: ${escape(s.label)}</figcaption>
<a href="${escape(localLink(s.path))}"><img loading="lazy" src="${escape(localLink(s.path))}" alt="웹 전용 부팅 진단 ${s.index}"></a></figure>`).join('') + '</div>'
    + '<details><summary>독립 검산한 웹 전용 PNG ' + shots.length + '개</summary><ul>'
    + shots.map(s => '<li>' + link(s.path, s.index + ': ' + s.label) + '</li>').join('') + '</ul></details>';
}

// Presentation only. These fields are saved root-verifier results, not worker
// verdicts or a new acceptance gate. Never turn a semantic boundary into
// every-frame alignment, whole-game or physical-display proof.
function pixelEvidenceTier(job, value) {
  if (job.kind !== 'native-pixel' || !['match', 'differences'].includes(job.category)) return null;
  const p = value?.independent_pixels;
  if (job.tool === 'rop1-normal-route-audit.mjs') {
    return p?.status === 'SAVED_NORMAL_BOUNDARY_VERIFIED' && p.applicable === true
      && Number.isSafeInteger(p.semantic_pairs) && p.semantic_pairs > 0
      && Number.isSafeInteger(p.verified_png_pairs) && p.verified_png_pairs >= p.semantic_pairs
      && p.declared_saved_raw_native_frames_and_web_png_rows_verified === true
      ? 'SAVED_SEMANTIC_BOUNDARY_VERIFIED' : 'WORKER_SCOPED_OBSERVED_ONLY';
  }
  return p?.applicable === true && p.all_frames_independently_verified === true
    && Number.isSafeInteger(p.verified_png_pairs) && p.verified_png_pairs > 0
    ? 'SAVED_PIXELS_VERIFIED' : 'WORKER_SCOPED_OBSERVED_ONLY';
}
function pixelTierDescription(tier, value) {
  if (tier === null) return '';
  const label = '<p>픽셀 증거 등급: <code>' + tier + '</code> · ';
  if (tier === 'SAVED_SEMANTIC_BOUNDARY_VERIFIED') return label + '저장 의미 경계 '
    + value.independent_pixels.semantic_pairs + '쌍 독립 검산. 중간 프레임·입력 시각의 모든 원본·웹 쌍이 정렬된 것은 아닙니다. 전체 게임·물리 화면 일치는 미증명입니다.</p>';
  if (tier === 'SAVED_PIXELS_VERIFIED') return label + '선언된 유한 범위의 저장 PNG '
    + value.independent_pixels.verified_png_pairs + '쌍과 원본 프레임 독립 검산. RGB565와 RGBA8 차이는 별도이며 전체 게임·물리 화면 일치 승인이 아닙니다.</p>';
  return label + '작업 자체의 관측·비교 선언만 범위 승인. 저장 픽셀의 독립 검산 승인이 아닙니다.</p>';
}
function jobNotChecked(value) {
  if (value?.not_checked === undefined) return '';
  const content = Array.isArray(value.not_checked)
    ? '<ul>' + value.not_checked.map(item => '<li>' + escape(typeof item === 'string' ? item : raw(item)) + '</li>').join('') + '</ul>'
    : pre(value.not_checked);
  return '<div class="limits"><strong>이 작업에서 검사하지 않은 범위</strong>' + content + '</div>';
}

export function renderParityReport(batch) {
  assert.ok(batch && typeof batch === 'object' && !Array.isArray(batch), 'Batch object required');
  assert.equal(batch.schema_version, 1); assert.equal(batch.pack, 1);
  const coverage = makeCoverage(batch.rows), counts = coverage.counts;
  const byName = new Map(batch.rows.map(r => [r.job.name, r]));
  const tiers = new Map(coverage.jobs.map(j => [j.name, pixelEvidenceTier(j, byName.get(j.reported_name)?.value)]));
  const tierCounts = { worker_scoped_observed: counts.match + counts.differences, saved_pixels_verified: 0,
    saved_semantic_boundary_verified: 0, worker_scoped_pixel_only: 0 };
  for (const tier of tiers.values()) {
    if (tier === 'SAVED_PIXELS_VERIFIED') tierCounts.saved_pixels_verified++;
    else if (tier === 'SAVED_SEMANTIC_BOUNDARY_VERIFIED') tierCounts.saved_semantic_boundary_verified++;
    else if (tier === 'WORKER_SCOPED_OBSERVED_ONLY') tierCounts.worker_scoped_pixel_only++;
  }
  const jobSections = coverage.jobs.map(j => {
    const row = byName.get(j.reported_name), value = row?.value;
    const code = Number.isInteger(j.exit_code) ? String(j.exit_code) : '종료 미확인';
    const tier = tiers.get(j.name), heading = tier === 'WORKER_SCOPED_OBSERVED_ONLY'
      ? '작업 자체 ' + categoryKo[j.category] + ' · 저장 픽셀 독립 미검산'
      : tier === 'SAVED_SEMANTIC_BOUNDARY_VERIFIED' ? categoryKo[j.category] + ' · 저장 의미 경계 독립 검산'
      : tier === 'SAVED_PIXELS_VERIFIED' ? categoryKo[j.category] + ' · 저장 픽셀 독립 검산' : categoryKo[j.category];
    return `<section class="job ${escape(j.category)}"><h3>${escape(j.name)} — ${heading}</h3>
<p>${escape(j.scope)}</p><p>증거 종류: ${escape(j.kind)} · 도구: ${escape(j.tool)} · 종료 코드: ${escape(code)}</p>
<p>기록 상태: ${escape(j.observed_status ?? 'NOT_RUN')} · 범위 승인: ${j.accepted_scoped_result ? 'true' : 'false'}</p>
${pixelTierDescription(tier, value)}${jobNotChecked(value)}
${j.reported_name !== j.name ? '<p>같은 실행의 선택 이름: ' + escape(j.reported_name) + '</p>' : ''}
<details><summary>상태·픽셀 집계 원문</summary>${pre(j.summary)}</details>
${row?.error !== undefined ? '<details open><summary>실패 원문</summary>' + pre(row.error) + '</details>' : ''}
${row?.unaccepted_original_value !== undefined ? '<details><summary>원래 관측 선언 보존 — 승인되지 않은 원문, 재검산 통과 아님</summary>' + pre(row.unaccepted_original_value) + '</details>' : ''}
${row?.diagnostics !== undefined ? '<details open><summary>실패도 보존하는 종료·정리 진단</summary>' + pre(row.diagnostics) + '</details>' : ''}
${artifactLinks(row?.diagnostic_links)}
${value?.terminal !== undefined ? '<details><summary>종료 기록 원문</summary>' + pre(value.terminal) + '</details>' : ''}
${value?.independent_pixels !== undefined ? '<details><summary>독립 픽셀 검산·범위</summary>' + pre(value.independent_pixels) + '</details>' : ''}
${value?.independent_boot !== undefined ? '<details><summary>' + (j.name === 'normal-web-earned-id0' ? '독립 웹 정상 경로 진단 검산 — 원본 비교 아님' : '독립 웹 부팅 증거 검산 — 게임 비교 아님') + '</summary>' + pre(value.independent_boot) + '</details>' : ''}
${value?.error !== undefined ? '<details open><summary>도구 오류 원문</summary>' + pre(value.error) + '</details>' : ''}
${value?.reason !== undefined ? '<p>차단/미실행 사유: ' + escape(value.reason) + '</p>' : ''}
${value?.stdout !== undefined ? '<details><summary>stdout 원문</summary>' + pre(value.stdout) + '</details>' : ''}
${value?.stderr !== undefined ? '<details><summary>stderr 원문</summary>' + pre(value.stderr) + '</details>' : ''}
${artifactLinks(value?.artifact)}${j.kind === 'web-diagnostic' ? webSurfaceLinks(value, j.category, j.name === 'normal-web-earned-id0') : shotLinks(value?.shots)}</section>`;
  }).join('\n');
  const lanes = coverage.open_lanes.map(l => `<tr><td>${escape(l.name)}</td><td>${escape(l.requirement)}</td>
<td>${escape(l.status)}</td><td>${escape(l.reason)}</td></tr>`).join('\n');
  const notChecked = [...coverage.not_checked, ...(Array.isArray(batch.not_checked) ? batch.not_checked : [])];
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ROP1 병렬 감사 도구 — 유한 범위 결과</title><style>
:root{color-scheme:light dark}body{font:16px/1.6 system-ui,sans-serif;max-width:1120px;margin:24px auto;padding:0 20px}
h1,h2,h3{line-height:1.3}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px}table{border-collapse:collapse;width:100%}
th,td{border:1px solid #888;padding:8px;text-align:left;vertical-align:top}.notice,.job{border:1px solid #888;padding:16px;margin:16px 0}
.differences{border-left:5px solid #df8700}.diagnostic{border-left:5px solid #268bba}.failed{border-left:5px solid #c83d3d}.blocked,.notrun{border-left:5px solid #888}
a{overflow-wrap:anywhere}details{margin:8px 0}.previews{display:flex;flex-wrap:wrap;gap:12px}.previews figure{margin:0}.previews img{width:180px;max-width:45vw;image-rendering:pixelated;border:1px solid #777}</style></head><body>
<h1>ROP1 병렬 검사 결과</h1><div class="notice"><strong>전체 팩1 일치: NOT_PROVEN</strong>
<p>작업 개수나 유한 범위 일치가 전수 완료를 뜻하지 않습니다. 실제 Android·브라우저 화면의 1px 일치 증명은 아닙니다.</p>
<p>배치 원문 상태: ${escape(batch.status ?? '미기록')}</p>
<p>범위 일치 ${counts.match} · 불일치 ${counts.differences} · 진단 관측 ${counts.diagnostic} · 실패 ${counts.failed} · 차단 ${counts.blocked} · 미실행 ${counts.notrun}</p>
<p>위 일치·불일치는 작업 판정이며 저장 픽셀의 독립 검산 건수와 다릅니다.</p>
<p>작업 범위 승인 <code>worker_scoped_observed</code>: ${tierCounts.worker_scoped_observed}건 · 저장 픽셀 독립 검산 <code>saved_pixels_verified</code>: ${tierCounts.saved_pixels_verified}건 · 저장 의미 경계 독립 검산 <code>saved_semantic_boundary_verified</code>: ${tierCounts.saved_semantic_boundary_verified}건 · 작업 자체 픽셀 관측만 <code>worker_scoped_pixel_only</code>: ${tierCounts.worker_scoped_pixel_only}건</p></div>
<h2>출처와 배치 종료 원문</h2><details><summary>실행 전·후 출처</summary>${pre({ before: batch.source_before ?? null, after: batch.source_after ?? null })}</details>
${batch.supervisor_preflight !== undefined ? '<details><summary>게임 발사 전 검사 — 성공해도 게임 검증 아님</summary>' + pre(batch.supervisor_preflight) + '</details>' + artifactLinks(batch.preflight_links) : ''}
${batch.terminal !== undefined ? '<details><summary>배치 종료 기록</summary>' + pre(batch.terminal) + '</details>' : '<p>배치 종료 원문은 이 입력에 없음. 개별 종료 기록과 원자료 링크를 확인하세요.</p>'}
<h2>유한 작업 ${counts.total}개 — 계획·미실행도 모두 표시</h2>${jobSections}
<h2>19개 미증명 범위</h2><p>입력의 임의 coverage 선언 대신 고정된 열린 범위를 표시합니다. 추가 증거 없이는 닫히지 않습니다.</p>
<table><thead><tr><th>범위</th><th>필요한 증거</th><th>상태</th><th>설명</th></tr></thead><tbody>${lanes}</tbody></table>
<h2>검사하지 않은 범위·주의</h2><ul>${notChecked.map(s => '<li>' + escape(typeof s === 'string' ? s : raw(s)) + '</li>').join('')}</ul>
<footer><p>RGB565·관측 상태와 RGBA8 내보내기·물리 표시·음향은 별도 판정입니다. 이미지 마스킹·시간 정규화·임의 픽셀 보정은 하지 않습니다.</p></footer>
</body></html>`;
}
