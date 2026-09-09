import test from 'node:test';
import assert from 'node:assert/strict';
import { PACK1_AUDITS } from '../tools/rop-audit/rop1-recheck-batch.mjs';
import { BEHAVIOR_JOBS } from '../tools/rop-audit/rop1-behavior-pixel-batch.mjs';
import { PARITY_JOBS, PARITY_TOOLS, OPEN_PARITY_LANES, parityJobs, makeCoverage } from '../tools/rop-audit/rop1-parity-catalog.mjs';
import { renderParityReport } from '../tools/rop-audit/rop1-parity-report.mjs';

const row = (job, status = 'CHECKED_DOMAINS_MATCH', extra = {}) => ({ job,
  value: { status, accepted_scoped_result: true, exit_code: status === 'DIFFERENCES_FOUND' ? 1 : 0,
    summary: { frames: 2, observed_state_equal: 2, differing_frame_pixels: 0 }, ...extra } });
const batch = rows => ({ schema_version: 1, pack: 1, status: 'SCOPED_RESULTS_RECORDED', rows,
  source_before: { fingerprint: 'a'.repeat(64) }, source_after: { fingerprint: 'a'.repeat(64) }, not_checked: [] });
const diagnosticRow = (job = parityJobs('normal-web-boot')[0]) => row(job,
  job.name === 'normal-web-earned-id0' ? 'NORMAL_EARNED_DIAGNOSTIC_RECORDED' : 'NORMAL_BOOT_DIAGNOSTIC_RECORDED', {
  accepted_scoped_result: false, diagnostic_observed: true, game_pixel_credit: 0 });
const allFiniteRows = () => parityJobs().map(j => j.kind === 'web-diagnostic' ? diagnosticRow(j) : row(j));

test('finite catalog preserves declared fast/pixel jobs and semantic visibility alias', () => {
  assert.equal(PARITY_JOBS.filter(j => j.name.startsWith('fast-')).length, PACK1_AUDITS.length);
  assert.equal(PARITY_JOBS.filter(j => j.name.startsWith('pixel-')).length, BEHAVIOR_JOBS.length + 1);
  assert.equal(PARITY_JOBS.length, 47);
  assert.equal(parityJobs().length, 46);
  assert.equal(new Set(PARITY_JOBS.map(j => j.name)).size, 47);
  assert.equal(new Set(PARITY_TOOLS).size, PARITY_TOOLS.length);
  assert.equal(PARITY_TOOLS.length, 43);
  const same = parityJobs(['pixel-visibility', 'fast-room-visibility']);
  assert.equal(same.length, 1);
  assert.equal(same[0].name, 'pixel-visibility');
  for (const j of PARITY_JOBS) {
    assert.ok(Object.isFrozen(j) && Object.isFrozen(j.args) && Object.isFrozen(j.domains));
    assert.match(j.tool, /^rop1-[a-z0-9-]+\.mjs$/);
    assert.ok(['native-pixel', 'native-state', 'source-derived', 'model-only', 'web-diagnostic'].includes(j.kind));
    assert.ok(Number.isSafeInteger(j.estimated_ms) && j.estimated_ms > 0);
    assert.ok(j.scope.length && j.domains.length);
    assert.equal(j.args.includes('--root'), false);
  }
});

test('selection is exact, unique and does not accept executable/input overrides', () => {
  const [one] = parityJobs('mini-invalid4');
  assert.deepEqual(one.args, ['--cases', '4-invalid1-unreleased-consume-release', '--all-shots']);
  assert.deepEqual(parityJobs('mini-invalid5')[0].args, ['--cases', '5-invalid-nine-held-release-recovery', '--all-shots']);
  for (const bad of ['unknown', '../other.mjs', 'fast-assets,fast-input', null, {}, ['all'],
    ['fast-assets', 'fast-assets'], ['fast-assets', 'unknown'], [1]]) assert.throws(() => parityJobs(bad));
  assert.deepEqual(parityJobs([]), []);
});

test('coverage records scoped match, accepted difference, failures and blocked separately', () => {
  const jobs = parityJobs().slice(0, 5);
  const result = makeCoverage([row(jobs[0]), row(jobs[1], 'DIFFERENCES_FOUND'),
    row(jobs[2], 'INCOMPLETE'), { job: jobs[3], error: 'integer terminal missing' },
    { job: jobs[4], value: { status: 'BLOCKED', reason: 'explicit source authority missing' } }]);
  assert.deepEqual(result.counts, { total: 46, match: 1, differences: 1, diagnostic: 0, failed: 2, blocked: 1, notrun: 41 });
  assert.equal(result.full_pack_parity, 'NOT_PROVEN');
  assert.equal(result.jobs.find(j => j.name === jobs[1].name).observed_status, 'DIFFERENCES_FOUND');
  assert.equal(result.jobs.find(j => j.name === jobs[2].name).observed_status, 'INCOMPLETE');
});

test('unaccepted, exit-inconsistent and unknown statuses cannot count as match', () => {
  const jobs = parityJobs().slice(0, 5);
  const r = makeCoverage([row(jobs[0], 'CHECKED_DOMAINS_MATCH', { accepted_scoped_result: false }),
    row(jobs[1], 'CHECKED_DOMAINS_MATCH', { exit_code: 1 }), row(jobs[2], 'DIFFERENCES_FOUND', { exit_code: 0 }),
    row(jobs[3], 'PASS'), row(jobs[4], 'CHECKED_DOMAINS_MATCH', { exit_code: null })]);
  assert.equal(r.counts.match, 0); assert.equal(r.counts.differences, 0); assert.equal(r.counts.failed, 5);
  assert.equal(r.jobs.find(j => j.name === jobs[2].name).observed_status, 'DIFFERENCES_FOUND');
});

test('missing rows and all finite matches still leave nineteen open lanes', () => {
  const empty = makeCoverage([]);
  assert.equal(empty.counts.notrun, 46); assert.equal(empty.open_lanes.length, 19);
  assert.equal(OPEN_PARITY_LANES.length, 19); assert.equal(new Set(OPEN_PARITY_LANES.map(l => l.name)).size, 19);
  const complete = makeCoverage(allFiniteRows());
  assert.equal(complete.counts.match, 43); assert.equal(complete.counts.diagnostic, 3); assert.equal(complete.full_pack_parity, 'NOT_PROVEN');
  assert.equal(complete.open_lanes.every(l => l.status === 'NOT_PROVEN'), true);
  assert.ok(complete.open_lanes.some(l => l.requirement === 'needs-normal-clock'));
  assert.ok(complete.open_lanes.some(l => l.requirement === 'physical'));
  assert.ok(complete.open_lanes.some(l => l.requirement === 'audio'));
});

test('coverage rejects forged jobs, duplicated aliases and non-array rows', () => {
  const a = parityJobs('fast-room-visibility')[0], b = parityJobs('pixel-visibility')[0];
  assert.throws(() => makeCoverage([row(a), row(b)]));
  assert.throws(() => makeCoverage([row({ ...a, tool: '../other.mjs' })]));
  assert.throws(() => makeCoverage([row({ ...a, args: ['--root', '/other'] })]));
  assert.throws(() => makeCoverage([row({ name: 'unknown' })]));
  assert.throws(() => makeCoverage(null));
});

test('standalone Korean article lists every notrun/open lane and ignores forged coverage', () => {
  const b = batch([]); b.coverage = { full_pack_parity: 'PASS', jobs: [], open_lanes: [] };
  const html = renderParityReport(b);
  assert.ok(html.startsWith('<!doctype html>')); assert.ok(html.includes('lang="ko"'));
  assert.ok(html.includes('<title>ROP1 병렬 감사 도구 — 유한 범위 결과</title>'));
  assert.ok(!html.includes('병렬 전수 검사'));
  assert.ok(html.includes('전체 팩1 일치: NOT_PROVEN'));
  assert.ok(html.includes('미실행 46'));
  for (const j of parityJobs()) assert.ok(html.includes(j.name));
  for (const lane of OPEN_PARITY_LANES) assert.ok(html.includes(lane.name));
  assert.ok(html.includes('19개 미증명 범위'));
});

test('report preserves accepted differences versus INCOMPLETE/errors/unknown terminal', () => {
  const jobs = parityJobs().slice(0, 4);
  const b = batch([row(jobs[0]), row(jobs[1], 'DIFFERENCES_FOUND', { summary: { frames: 7, differing_frame_pixels: 195 } }),
    row(jobs[2], 'INCOMPLETE', { exit_code: null }), { job: jobs[3], error: 'SOURCE_CHANGED' }]);
  b.status = 'INCOMPLETE';
  const html = renderParityReport(b);
  for (const text of ['DIFFERENCES_FOUND', 'INCOMPLETE', 'SOURCE_CHANGED', '195', '종료 미확인']) assert.ok(html.includes(text));
  assert.ok(html.includes('범위 일치 1')); assert.ok(html.includes('불일치 1')); assert.ok(html.includes('실패 2'));
});

test('all strings and metadata are escaped; unsafe paths never create active links', () => {
  const [j] = parityJobs(); const x = '</pre><script>alert("x")</script>&';
  const b = batch([{ job: j, error: x, value: { status: x, summary: { note: x },
    artifact: 'javascript:alert(1)', shots: [{ index: 0, native: 'https://evil.invalid/x', web: '../escape.png' }] } }]);
  b.status = x; b.source_before = { note: x }; b.not_checked = [x]; b.terminal = { error: x };
  const html = renderParityReport(b);
  assert.equal(html.includes('<script>'), false); assert.ok(html.includes('&lt;script&gt;'));
  assert.equal(/href="(?:javascript:|https?:|\.\.)/.test(html), false);
  assert.equal(html.includes('<img'), false);
  assert.ok(html.includes('경로 검증 필요'));
});

test('only complete safe local screenshot pairs and artifact links are emitted', () => {
  const [j] = parityJobs(); const b = batch([row(j, 'CHECKED_DOMAINS_MATCH', {
    artifact: { result: 'job/result.json', terminal: 'job/terminal.json' }, shots: [
      { index: 0, native: 'job/frame native.png', web: 'job/frame-web.png' },
      { index: 1, native: 'job/one.png' },
      { index: 2, native: 'C:\\outside.png', web: 'job/two.png' },
      { index: 3, native: '%2e%2e/escape.png', web: 'job/three.png' },
      { index: 4, native: 'job/\ud800.png', web: 'job/four.png' }] })]);
  const html = renderParityReport(b);
  for (const href of ['job/result.json', 'job/terminal.json', 'job/frame%20native.png', 'job/frame-web.png']) assert.ok(html.includes('href="' + href + '"'));
  assert.equal(html.includes('href="job/one.png"'), false); assert.equal(html.includes('href="job/two.png"'), false);
  assert.ok(html.includes('원본')); assert.ok(html.includes('웹'));
});

test('source/model labels do not imply native pixels or physical 1px parity', () => {
  const html = renderParityReport(batch(allFiniteRows()));
  assert.ok(html.includes('source-derived')); assert.ok(html.includes('model-only')); assert.ok(html.includes('native-pixel'));
  assert.ok(html.includes('실제 Android·브라우저 화면의 1px 일치 증명은 아닙니다'));
  assert.ok(html.includes('전체 팩1 일치: NOT_PROVEN'));
});

test('native ownership lanes cannot acquire pixel domains merely from their legacy names', () => {
  for (const name of ['pixel-cursor-camera', 'pixel-camera-input', 'pixel-mainframe']) {
    const [j] = parityJobs(name);
    assert.equal(j.kind, 'native-state');
    assert.equal(j.domains.includes('RGB565'), false);
    assert.equal(j.domains.includes('RGBA-export-control'), false);
    assert.ok(j.scope.includes('픽셀 검사는 아님'));
  }
  const [p] = parityJobs('pixel-mini-popup105');
  assert.equal(p.kind, 'native-pixel'); assert.deepEqual(p.args, ['--all-shots']);
  assert.ok(p.scope.includes('105')); assert.ok(p.scope.includes('합성 배경'));
  const [lock] = parityJobs('pixel-lock');
  assert.deepEqual(lock.args, ['--all-shots']); assert.equal(lock.estimated_ms, 180000);
  assert.ok(lock.scope.includes('615')); assert.ok(lock.scope.includes('공급된 로더'));
});

const representation = (overrides = {}) => ({
  rgba_different_pixels: 1, rgb565_different_pixels: 0, alpha_different_pixels: 0,
  rgba_max_channel_delta: 5, difference_bounds: [0, 0, 0, 0],
  native_canonical_expansion_mismatches: 0, opaque_pair: true,
  classification: 'SAME_RGB565_BUCKET_RGBA8_DIFFERENCE', cursor_contamination: 'NOT_ASSESSED',
  physical_display: 'NOT_PROVEN', full_pack_parity: 'NOT_PROVEN', ...overrides,
});
const representationShot = (index, r = representation()) => ({
  index, native: `job/frame-${index}-native.png`, web: `job/frame-${index}-web.png`, width: 2, height: 2,
  rgba_different_pixels: r.rgba_different_pixels, rgb565_different_pixels: r.rgb565_different_pixels,
  alpha_different_pixels: r.alpha_different_pixels, representation: r,
});
const representationReport = shots => renderParityReport(batch([row(parityJobs('pixel-lock')[0], 'CHECKED_DOMAINS_MATCH', { shots })]));
const previewFigures = html => [...html.matchAll(/<figure>[\s\S]*?<\/figure>/g)].map(match => match[0]);

test('report previews a middle RGBA-only difference and deduplicates the first/last selections', () => {
  const exact = () => representation({ rgba_different_pixels: 0, rgba_max_channel_delta: 0,
    difference_bounds: null, classification: 'EXACT_RGBA8' });
  const html = representationReport([representationShot(0, exact()), representationShot(1), representationShot(2, exact())]);
  const figures = previewFigures(html);
  assert.deepEqual(figures.map(figure => Number(/프레임 (\d+):/.exec(figure)[1])), [0, 1, 2]);
  assert.ok(figures[1].includes('RGB565 0px · RGBA8 1px'));
  assert.ok(figures[1].includes('동일 RGB565'));
  assert.ok(figures[1].includes('src="job/frame-1-native.png"'));
  assert.ok(figures[1].includes('src="job/frame-1-web.png"'));
  assert.equal(figures.filter(figure => figure.includes('프레임 1:')).length, 1);
  assert.ok(figures[0].includes('저장 RGBA8 일치'));
  assert.ok(html.includes('커서·물리 표시·제품 원인은 판정하지 않음'));
  const duplicateCandidates = previewFigures(representationReport([representationShot(4)]));
  assert.equal(duplicateCandidates.length, 1);
});

test('report representation lookup refuses prototype keys instead of printing inherited values', () => {
  for (const classification of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'UNKNOWN_RGBA8']) {
    const figures = previewFigures(representationReport([representationShot(0, representation({ classification }))]));
    assert.equal(figures.length, 1);
    assert.ok(figures[0].includes('표현 메타데이터 미검산'), classification);
    assert.equal(figures[0].includes('[object Object]'), false);
    assert.equal(figures[0].includes('function Object('), false);
    assert.equal(figures[0].includes('function toString('), false);
    assert.equal(figures[0].includes('동일 RGB565'), false);
  }
});

test('report rejects contradictory representation counts, category conditions and bounds', () => {
  const changes = [
    shot => { shot.rgba_different_pixels = 2; },
    shot => { shot.rgb565_different_pixels = 1; },
    shot => { shot.alpha_different_pixels = 1; },
    shot => { shot.representation.classification = 'EXACT_RGBA8'; },
    shot => { shot.representation.native_canonical_expansion_mismatches = 1; },
    shot => { shot.representation.opaque_pair = false; },
    shot => { shot.representation.rgba_max_channel_delta = 8; },
    shot => { shot.representation.difference_bounds = null; },
    shot => { shot.representation.difference_bounds = [0, 0, 2, 1]; },
    shot => { shot.representation.difference_bounds = [1, 0, 0, 1]; },
    shot => { shot.representation.difference_bounds = [0, 0, 1.5, 1]; },
  ];
  for (const [index, change] of changes.entries()) {
    const shot = representationShot(0); change(shot);
    const figure = previewFigures(representationReport([shot]))[0];
    assert.ok(figure.includes('표현 메타데이터 미검산'), `Contradictory representation mutation ${index}`);
    assert.equal(figure.includes('동일 RGB565'), false);
    assert.equal(figure.includes('저장 RGBA8 일치'), false);
  }
  const exactWithBounds = representationShot(0, representation({ rgba_different_pixels: 0, rgba_max_channel_delta: 0,
    difference_bounds: [0, 0, 0, 0], classification: 'EXACT_RGBA8' }));
  assert.ok(previewFigures(representationReport([exactWithBounds]))[0].includes('표현 메타데이터 미검산'));
});

test('report invalid maximum and proof flags remain uncredited and never inject active HTML', () => {
  const attack = '</p><script data-proof="representation">alert("x")</script><svg onload="representationAttack()">&';
  const overrides = [
    { rgba_max_channel_delta: attack }, { rgba_max_channel_delta: '5' }, { rgba_max_channel_delta: true },
    { rgba_max_channel_delta: NaN }, { rgba_max_channel_delta: Infinity }, { rgba_max_channel_delta: -1 },
    { rgba_max_channel_delta: 256 }, { rgba_max_channel_delta: 2.5 },
    { cursor_contamination: attack }, { cursor_contamination: 'CURSOR_CLEAN' },
    { physical_display: attack }, { physical_display: 'PROVEN' },
    { full_pack_parity: attack }, { full_pack_parity: 'PROVEN' }, { classification: attack },
  ];
  for (const override of overrides) {
    const html = representationReport([representationShot(0, representation(override))]);
    const figure = previewFigures(html)[0];
    assert.ok(figure.includes('표현 메타데이터 미검산'));
    assert.equal(figure.includes('동일 RGB565'), false);
    assert.equal(html.includes('<script'), false); assert.equal(html.includes('<svg'), false);
    assert.equal(html.includes('onload="representationAttack()"'), false);
    assert.ok(html.includes('전체 팩1 일치: NOT_PROVEN'));
  }
});

test('web-only diagnostic cannot be promoted to a game match or difference', () => {
  const admitted = makeCoverage([diagnosticRow()]);
  assert.equal(admitted.counts.diagnostic, 1); assert.equal(admitted.counts.match, 0); assert.equal(admitted.counts.differences, 0);
  for (const patch of [{ status: 'CHECKED_DOMAINS_MATCH', accepted_scoped_result: true },
    { status: 'DIFFERENCES_FOUND', accepted_scoped_result: true, exit_code: 1 },
    { game_pixel_credit: 1 }, { accepted_scoped_result: true }, { diagnostic_observed: false }, { exit_code: null }]) {
    const r = diagnosticRow(); Object.assign(r.value, patch); const c = makeCoverage([r]);
    assert.equal(c.counts.diagnostic, 0); assert.equal(c.counts.match, 0); assert.equal(c.counts.differences, 0); assert.equal(c.counts.failed, 1);
  }
});

test('earned ID0 diagnostic requires its own status and retains zero paired credit', () => {
  const job = parityJobs('normal-web-earned-id0')[0];
  const admitted = makeCoverage([diagnosticRow(job)]);
  assert.equal(admitted.counts.diagnostic, 1); assert.equal(admitted.counts.match, 0);
  assert.equal(admitted.full_pack_parity, 'NOT_PROVEN');
  for (const patch of [{ status: 'NORMAL_BOOT_DIAGNOSTIC_RECORDED' },
    { accepted_scoped_result: true }, { game_pixel_credit: 1 }]) {
    const r = diagnosticRow(job); Object.assign(r.value, patch);
    const rejected = makeCoverage([r]);
    assert.equal(rejected.counts.diagnostic, 0); assert.equal(rejected.counts.failed, 1);
  }
});

test('diagnostic report shows only safe web-only surfaces and never paired pixel credit', () => {
  const r = diagnosticRow(); r.value.web_surfaces = [
    { index: 0, label: 'boot-surface', path: 'boot/start.png', width: 240, height: 400 },
    { index: 1, label: 'boot-title-gate', path: 'boot/title.png', width: 240, height: 400 },
    { index: 2, label: '</figcaption><script>attack()</script>', path: '../bad.png', width: 240, height: 400 },
    { index: 3, label: 'bad-size', path: 'boot/bad.png', width: 480, height: 800 }];
  r.value.shots = [{ index: 0, native: 'boot/forged-native.png', web: 'boot/forged-web.png' }];
  const html = renderParityReport(batch([r]));
  assert.ok(html.includes('진단 관측 1')); assert.ok(html.includes('게임 동작 승인은 0'));
  assert.ok(html.includes('src="boot/start.png"')); assert.ok(html.includes('src="boot/title.png"'));
  for (const bad of ['<script>', 'src="boot/bad.png"', 'src="boot/forged-native.png"', 'src="boot/forged-web.png"']) assert.equal(html.includes(bad), false);
  r.value.diagnostic_observed = false;
  assert.equal(renderParityReport(batch([r])).includes('<img'), false);
});

const verifiedPixels = (overrides = {}) => ({ applicable: true, all_frames_independently_verified: true,
  verified_png_pairs: 105, ...overrides });
const verifiedBoundary = (overrides = {}) => ({ applicable: true, status: 'SAVED_NORMAL_BOUNDARY_VERIFIED',
  semantic_pairs: 1, verified_png_pairs: 1, declared_saved_raw_native_frames_and_web_png_rows_verified: true,
  all_frames_independently_verified: false, native_raw_frames_verified: 1521, web_png_rows_verified: 1003, ...overrides });
const pixelRow = (name, independent_pixels, extra = {}) => row(parityJobs(name)[0], 'CHECKED_DOMAINS_MATCH',
  { independent_pixels, ...extra });
const section = (html, name) => html.split('<section class="job ').slice(1)
  .find(part => part.includes('<h3>' + name + ' —')).split('</section>')[0];
const countIs = (html, key, count) => assert.ok(html.includes('<code>' + key + '</code>: ' + count + '건'), key);

test('report separates worker scopes, saved paired frames and saved semantic boundaries without changing coverage', () => {
  const r = [pixelRow('pixel-room-title', { applicable: false, verified_png_pairs: 0, all_frames_independently_verified: false }),
    pixelRow('pixel-mini-popup105', verifiedPixels()), pixelRow('normal-first-room', verifiedBoundary()),
    row(parityJobs('fast-input')[0]), row(parityJobs('pixel-mainframe')[0]), diagnosticRow()];
  const b = batch(r), before = structuredClone(b), coverage = makeCoverage(r), html = renderParityReport(b);
  assert.deepEqual(b, before, 'Rendering must not mutate result, acceptance or verifier metadata');
  assert.deepEqual(makeCoverage(r), coverage); assert.equal(coverage.counts.match, 5); assert.equal(coverage.counts.diagnostic, 1);
  countIs(html, 'worker_scoped_observed', 5); countIs(html, 'saved_pixels_verified', 1);
  countIs(html, 'saved_semantic_boundary_verified', 1); countIs(html, 'worker_scoped_pixel_only', 1);
  const worker = section(html, 'pixel-room-title'), pairs = section(html, 'pixel-mini-popup105'), boundary = section(html, 'normal-first-room');
  assert.ok(worker.includes('작업 자체 범위 일치 · 저장 픽셀 독립 미검산'));
  assert.ok(worker.includes('<code>WORKER_SCOPED_OBSERVED_ONLY</code>')); assert.ok(worker.includes('범위 승인: true'));
  assert.ok(worker.includes('저장된 원본·웹 PNG 쌍 없음.'));
  assert.ok(pairs.includes('<code>SAVED_PIXELS_VERIFIED</code>')); assert.ok(pairs.includes('저장 PNG 105쌍'));
  assert.ok(boundary.includes('<code>SAVED_SEMANTIC_BOUNDARY_VERIFIED</code>'));
  assert.ok(boundary.includes('저장 의미 경계 1쌍')); assert.ok(boundary.includes('모든 원본·웹 쌍이 정렬된 것은 아닙니다'));
  assert.ok(boundary.includes('&quot;all_frames_independently_verified&quot;: false'));
  assert.equal(boundary.includes('<code>SAVED_PIXELS_VERIFIED</code>'), false);
  assert.ok(html.includes('위 일치·불일치는 작업 판정이며 저장 픽셀의 독립 검산 건수와 다릅니다'));
});

test('saved verified differences remain differences and never become matching pixel claims', () => {
  const r = pixelRow('pixel-mini-popup105', verifiedPixels(), { status: 'DIFFERENCES_FOUND', exit_code: 1 });
  const html = renderParityReport(batch([r])), own = section(html, 'pixel-mini-popup105');
  assert.ok(own.includes('불일치 · 저장 픽셀 독립 검산')); assert.equal(own.includes('범위 일치'), false);
  countIs(html, 'worker_scoped_observed', 1); countIs(html, 'saved_pixels_verified', 1);
  assert.ok(html.includes('불일치 1')); assert.ok(html.includes('전체 팩1 일치: NOT_PROVEN'));
});

for (const [name, change] of [
  ['all-frame false', p => p.all_frames_independently_verified = false],
  ['all-frame missing', p => delete p.all_frames_independently_verified],
  ['all-frame string', p => p.all_frames_independently_verified = 'true'],
  ['applicable false', p => p.applicable = false],
  ['applicable missing', p => delete p.applicable],
  ['applicable numeric', p => p.applicable = 1],
  ['pair count missing', p => delete p.verified_png_pairs],
  ['pair count zero', p => p.verified_png_pairs = 0],
  ['pair count negative', p => p.verified_png_pairs = -1],
  ['pair count boolean', p => p.verified_png_pairs = true],
  ['pair count string', p => p.verified_png_pairs = '105'],
  ['pair count fraction', p => p.verified_png_pairs = 1.5],
  ['pair count nonfinite', p => p.verified_png_pairs = Infinity],
  ['pair count unsafe', p => p.verified_png_pairs = Number.MAX_SAFE_INTEGER + 1],
]) test('report does not credit saved paired pixels with ' + name, () => {
  const p = verifiedPixels(); change(p); const html = renderParityReport(batch([pixelRow('pixel-mini-popup105', p)]));
  const own = section(html, 'pixel-mini-popup105'); assert.ok(own.includes('<code>WORKER_SCOPED_OBSERVED_ONLY</code>'));
  assert.equal(own.includes('<code>SAVED_PIXELS_VERIFIED</code>'), false);
  countIs(html, 'worker_scoped_observed', 1); countIs(html, 'saved_pixels_verified', 0); countIs(html, 'worker_scoped_pixel_only', 1);
});

for (const [name, change] of [
  ['boundary status missing', p => delete p.status],
  ['boundary status unknown', p => p.status = 'CHECKED_DOMAINS_MATCH'],
  ['boundary applicable missing', p => delete p.applicable],
  ['boundary applicable false', p => p.applicable = false],
  ['semantic pairs missing', p => delete p.semantic_pairs],
  ['semantic pairs zero', p => p.semantic_pairs = 0],
  ['semantic pairs negative', p => p.semantic_pairs = -1],
  ['semantic pairs boolean', p => p.semantic_pairs = true],
  ['semantic pairs string', p => p.semantic_pairs = '1'],
  ['semantic pairs fraction', p => p.semantic_pairs = 1.5],
  ['semantic pairs nonfinite', p => p.semantic_pairs = NaN],
  ['semantic pairs unsafe', p => p.semantic_pairs = Number.MAX_SAFE_INTEGER + 1],
  ['boundary PNG pairs missing', p => delete p.verified_png_pairs],
  ['boundary PNG pairs zero', p => p.verified_png_pairs = 0],
  ['boundary PNG pairs boolean', p => p.verified_png_pairs = true],
  ['boundary PNG pairs string', p => p.verified_png_pairs = '1'],
  ['boundary PNG pairs fewer than semantic pairs', p => p.semantic_pairs = 2],
  ['declared raw verification missing', p => delete p.declared_saved_raw_native_frames_and_web_png_rows_verified],
  ['declared raw verification false', p => p.declared_saved_raw_native_frames_and_web_png_rows_verified = false],
  ['declared raw verification string', p => p.declared_saved_raw_native_frames_and_web_png_rows_verified = 'true'],
]) test('report cannot promote an incomplete semantic boundary with ' + name, () => {
  const p = verifiedBoundary(); change(p); const html = renderParityReport(batch([pixelRow('normal-first-room', p)]));
  const own = section(html, 'normal-first-room'); assert.ok(own.includes('<code>WORKER_SCOPED_OBSERVED_ONLY</code>'));
  assert.equal(own.includes('<code>SAVED_SEMANTIC_BOUNDARY_VERIFIED</code>'), false);
  assert.equal(own.includes('<code>SAVED_PIXELS_VERIFIED</code>'), false);
  countIs(html, 'saved_semantic_boundary_verified', 0); countIs(html, 'saved_pixels_verified', 0);
});

test('normal boundaries cannot fall back to all-paired credit and unrelated workers cannot acquire boundary credit', () => {
  const p = verifiedBoundary({ all_frames_independently_verified: true }); delete p.status;
  const html = renderParityReport(batch([pixelRow('normal-first-room', p), pixelRow('pixel-room-title', verifiedBoundary())]));
  countIs(html, 'saved_pixels_verified', 0); countIs(html, 'saved_semantic_boundary_verified', 0);
  assert.ok(section(html, 'normal-first-room').includes('<code>WORKER_SCOPED_OBSERVED_ONLY</code>'));
  assert.ok(section(html, 'pixel-room-title').includes('<code>WORKER_SCOPED_OBSERVED_ONLY</code>'));
  const valid = renderParityReport(batch([pixelRow('normal-first-room', verifiedBoundary({ all_frames_independently_verified: true }))]));
  countIs(valid, 'saved_semantic_boundary_verified', 1); countIs(valid, 'saved_pixels_verified', 0);
});

test('model/source/native-state and web diagnostic scopes retain separate labels without acquiring paired credit', () => {
  const names = ['fast-input', 'fast-assets', 'pixel-mainframe'];
  const rows = names.map(name => row(parityJobs(name)[0], 'CHECKED_DOMAINS_MATCH', { independent_pixels: verifiedPixels() }));
  const diag = diagnosticRow(); diag.value.independent_pixels = verifiedPixels(); rows.push(diag);
  const html = renderParityReport(batch(rows)); countIs(html, 'worker_scoped_observed', 3);
  countIs(html, 'saved_pixels_verified', 0); countIs(html, 'saved_semantic_boundary_verified', 0); countIs(html, 'worker_scoped_pixel_only', 0);
  for (const name of [...names, 'normal-web-boot']) {
    const own = section(html, name); assert.equal(own.includes('<code>SAVED_PIXELS_VERIFIED</code>'), false);
    assert.equal(own.includes('<code>WORKER_SCOPED_OBSERVED_ONLY</code>'), false);
  }
  for (const kind of ['model-only', 'source-derived', 'native-state', 'web-diagnostic']) assert.ok(html.includes('증거 종류: ' + kind));
  assert.ok(section(html, 'normal-web-boot').includes('진단 관측'));
});

test('failed, unaccepted, unknown and exit-inconsistent native rows cannot acquire verified tiers', () => {
  for (const patch of [{ accepted_scoped_result: false }, { status: 'INCOMPLETE' }, { status: 'UNKNOWN' }, { exit_code: 1 }]) {
    const html = renderParityReport(batch([pixelRow('pixel-mini-popup105', verifiedPixels(), patch)]));
    countIs(html, 'worker_scoped_observed', 0); countIs(html, 'saved_pixels_verified', 0);
    assert.equal(section(html, 'pixel-mini-popup105').includes('<code>SAVED_PIXELS_VERIFIED</code>'), false);
  }
  const failed = pixelRow('pixel-mini-popup105', verifiedPixels()); failed.error = 'Saved evidence rejected';
  const html = renderParityReport(batch([failed])); countIs(html, 'saved_pixels_verified', 0); countIs(html, 'worker_scoped_observed', 0);
});

test('tier counts ignore batch counters and derive only known coverage rows', () => {
  const b = batch([pixelRow('pixel-room-title', undefined)]); b.summary = { saved_pixels_verified: 999, worker_scoped_observed: 999 };
  b.coverage = { saved_pixels_verified: 999, counts: { match: 999 } }; const html = renderParityReport(b);
  countIs(html, 'worker_scoped_observed', 1); countIs(html, 'saved_pixels_verified', 0); countIs(html, 'worker_scoped_pixel_only', 1);
  assert.ok(section(html, 'pixel-room-title').includes('<code>WORKER_SCOPED_OBSERVED_ONLY</code>'));
});

test('per-job exclusions and invalid pixel proof metadata are escaped in the visible body', () => {
  const attack = '</li><script data-tier="attack">tierAttack()</script><img src=x onerror="tierAttack()">&';
  const r = pixelRow('pixel-room-title', { applicable: attack, all_frames_independently_verified: attack, verified_png_pairs: attack },
    { not_checked: ['Supplied solid background; no earned route', attack, { note: attack }] });
  const html = renderParityReport(batch([r])), own = section(html, 'pixel-room-title');
  assert.ok(own.includes('이 작업에서 검사하지 않은 범위')); assert.ok(own.includes('Supplied solid background; no earned route'));
  assert.ok(own.includes('&lt;script data-tier=&quot;attack&quot;&gt;')); assert.ok(own.includes('&lt;img'));
  assert.equal(html.includes('<script'), false); assert.equal(html.includes('<img'), false);
  assert.ok(own.includes('<code>WORKER_SCOPED_OBSERVED_ONLY</code>')); countIs(html, 'saved_pixels_verified', 0);
  r.value.not_checked = attack; const nonarray = renderParityReport(batch([r]));
  assert.ok(section(nonarray, 'pixel-room-title').includes('&lt;script')); assert.equal(nonarray.includes('<script'), false);
});
