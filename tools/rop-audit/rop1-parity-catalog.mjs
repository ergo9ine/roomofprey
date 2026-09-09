// Finite audit scopes, not a full-pack completion certificate. Importing this
// module only reads existing manifests; neither manifest launches on import.
import assert from 'node:assert/strict';
import { PACK1_AUDITS } from './rop1-recheck-batch.mjs';
import { BEHAVIOR_JOBS } from './rop1-behavior-pixel-batch.mjs';

const MODEL_SCOPES = new Set(['steam-clock', 'clock-lifecycle', 'title-policy', 'input']);
// Historical pixel-* selection names are retained, but these workers compare
// native state/call ownership only. They never capture framebuffer pixels.
const NATIVE_STATE_SCOPES = new Set(['cursor-camera', 'camera-input', 'mainframe']);
const job = (name, tool, args, scope, domains, kind, estimated_ms) => Object.freeze({
  name, tool, args: Object.freeze([...args]), scope,
  domains: Object.freeze([...domains]), kind, estimated_ms,
});
const fast = PACK1_AUDITS.map(name => job('fast-' + name, 'rop1-' + name + '-fast-audit.mjs', [],
  `기존 ${name} 유한 소스·모델 감사; 원본 CPU 화면 실행이나 전체 경로 완료를 뜻하지 않음`,
  [name, 'finite-source-contract'], MODEL_SCOPES.has(name) ? 'model-only' : 'source-derived',
  ['slate-render', 'assets', 'byte-corpus'].includes(name) ? 60000 : 15000));
const pixel = BEHAVIOR_JOBS.map(j => job('pixel-' + j.name, j.tool,
  ['rop1-mini-action-pixel-audit.mjs', 'rop1-lock-repeat-cpu-audit.mjs'].includes(j.tool) ? [...(j.args ?? []), '--all-shots'] : j.args ?? [],
  j.name === 'visibility' ? '기존 유한 room-visibility 소스 감사; fast-room-visibility와 동일 실행'
    : NATIVE_STATE_SCOPES.has(j.name) ? `기존 ${j.name} 원본 CPU 상태·호출 소유권 검사; PNG·픽셀 검사는 아님. pixel- 접두사는 기존 선택 이름만 보존`
    : j.name === 'room-title' ? '고정 7맵 × 24 counter의 168 raw ARM 프레임·336 PNG·반환 호출·입출력/ELF/admission 독립 저장 검산. 공급된 배경/no-op queue/pump/직접 map 진입·snapshot counter; 정상 획득·전체 맵·물리 화면 미포함'
    : j.name === 'lock' ? 'ID4~6 × touch-up50/touch-down55/key-up55의 9개 고정 홀드·해제 계획, 615프레임 전량 저장·원본 호출/힙/픽셀 독립 검산; 공급된 로더 진입, 정상 전체 경로·동일 프레임 입력 대기·cancel 미포함'
    : `기존 ${j.name} 컴포넌트·입력의 원본 ARM/CPU Canvas 비교; 정상 전체 스토리·실기기 경로 미포함`,
  j.name === 'visibility' ? ['room-visibility', 'finite-source-contract'] : NATIVE_STATE_SCOPES.has(j.name)
    ? [j.name, 'observed-state', 'native-call-ownership'] : [j.name, 'RGB565', 'observed-state', 'RGBA-export-control'],
  j.name === 'visibility' ? 'source-derived' : NATIVE_STATE_SCOPES.has(j.name) ? 'native-state' : 'native-pixel',
  ['entry', 'mini-actions', 'mini-idle', 'lock'].includes(j.name) ? 180000 : 60000));
const extra = [
  job('normal-web-earned-id0', 'rop1-normal-earned-id0-audit.mjs', [],
    '실제 전체 웹 부팅→102개 정상 획득 입력→ID0 성공·결과 확인→같은 세션의 새 room19 화면. 고정 유한 웹 진단만 기록하며 원본 짝지은 실행·전체 게임·물리 1px 판정은 없음',
    ['actual-product-module-route', 'earned-id0-result-ack', 'same-session-room19', 'web-only-surface', 'diagnostic-no-parity-credit'], 'web-diagnostic', 240000),
  job('normal-web-raf-boot', 'rop1-normal-raf-boot-audit.mjs', [],
    '실제 전체 웹 부팅의 고정 무입력 RAF 소유권 진단. 원본 source/script/context/AST 호출점과 큐 세대/취소/시작·종료 독립 검산; 미니 진입·ACK·정상 전체 경로·원본 짝지은 픽셀 승인은 없음',
    ['actual-product-module-boot', 'source-bound-raf-queue', 'web-only-surface', 'diagnostic-no-parity-credit'], 'web-diagnostic', 30000),
  job('normal-web-boot', 'rop1-normal-boot-audit.mjs', [],
    '실제 전체 웹 모듈·자원·스플래시·타이틀 게이트의 무입력 진단. 웹 PNG만 보존하며 원본 실행/짝지은 픽셀 비교/정상 첫 방·전체 경로 승인 없음',
    ['actual-product-module-boot', 'web-only-surface', 'diagnostic-no-parity-credit'], 'web-diagnostic', 30000),
  job('normal-first-room', 'rop1-normal-route-audit.mjs', [],
    '실제 웹 모듈 부팅·스플래시·타이틀·DOM fresh 입력·오프닝·새 방 렌더와 원본 BOOT8 정상 첫 방의 의미 경계 비교. 두 입력/시각 lane은 별도 보존; 전체 스토리·동일 프레임·물리 화면 일치 아님',
    ['normal-boot-first-room', 'raw-native-command-ledger', 'actual-product-module-clock', 'RGB565', 'RGBA-export-control'], 'native-pixel', 240000),
  job('pixel-mini-popup105', 'rop1-mini-popup-pixel-cpu-audit.mjs', ['--all-shots'],
    'ID0~6 × 명시적 팝업 0/2/3 × 위상 0/1/2/6/7: 합성 배경의 105개 팝업 primitive 전체 PNG·원본 framebuffer 검산. 정상 획득 경로·게임 전체 장면 아님',
    ['mini-popup-primitive', 'RGB565', 'RGBA-export-control', 'raw-native-command-ledger'], 'native-pixel', 180000),
  job('mini-invalid4', 'rop1-mini-action-pixel-audit.mjs',
    ['--cases', '4-invalid1-unreleased-consume-release', '--all-shots'],
    'ID4 실제 지시문 확인→Digit1 3렌더→키 해제→1렌더; 59명령/29요청호출/6캡처/275ms. 결과 ACK·방 복귀 아님',
    ['mini4-invalid1', 'unhandled-DOM-receipt', 'RGB565', 'observed-state', 'RGBA-export-control'], 'native-pixel', 30000),
  job('mini-invalid5', 'rop1-mini-action-pixel-audit.mjs',
    ['--cases', '5-invalid-nine-held-release-recovery', '--all-shots'],
    'ID5 실제 지시문 확인→Digit9 20렌더→해제→위/idle/위; 196명령/71요청호출/25캡처/1320ms. OS 반복키·결과 ACK 아님',
    ['mini5-invalid9', 'unhandled-DOM-receipt', 'RGB565', 'observed-state', 'RGBA-export-control'], 'native-pixel', 30000),
];

export const PARITY_JOBS = Object.freeze([...fast, ...pixel, ...extra]);
export const PARITY_TOOLS = Object.freeze([...new Set(PARITY_JOBS.map(j => j.tool))]);
const BY_NAME = new Map(PARITY_JOBS.map(j => [j.name, j]));
const signature = j => JSON.stringify([j.tool, j.args]);
const canonical = new Map();
for (const j of PARITY_JOBS) if (!canonical.has(signature(j))) canonical.set(signature(j), j);
export const PARITY_JOB_ALIASES = Object.freeze(Object.fromEntries(PARITY_JOBS
  .filter(j => canonical.get(signature(j)).name !== j.name)
  .map(j => [j.name, canonical.get(signature(j)).name])));

/** Known names only; same executable+args is one semantic execution, not two. */
export function parityJobs(selection = 'all') {
  const names = selection === 'all' ? PARITY_JOBS.map(j => j.name)
    : typeof selection === 'string' ? [selection] : selection;
  assert.ok(Array.isArray(names), 'Selection must be all, a known name, or a unique name list');
  assert.equal(new Set(names).size, names.length, 'Duplicate selected name');
  const result = [], seen = new Set();
  for (const name of names) {
    assert.ok(typeof name === 'string' && BY_NAME.has(name), 'Unknown parity job');
    const j = BY_NAME.get(name), key = signature(j);
    if (!seen.has(key)) { result.push(j); seen.add(key); }
  }
  return result;
}

const lane = (name, requirement, reason) => Object.freeze({ name, requirement, status: 'NOT_PROVEN', reason });
export const OPEN_PARITY_LANES = Object.freeze([
  lane('normal-clock-owner', 'needs-normal-clock', '정상 웹 경로의 Date.now/performance.now 동일 논리 시각·커서/카메라 분기 증거 필요'),
  lane('normal-entire-route', 'needs-normal-route', '공급된 컴포넌트 상태가 아닌 처음부터 끝까지 연속 획득 경로'),
  lane('ending-new-cycle-id6', 'needs-normal-route', '정상 엔딩·loader·다음 회차·ID6 오답/재진입/성공 전체 연결'),
  lane('mini-result-ack', 'unsupported', '현재 고정 미니게임 작업의 결과 ACK/닫기 후 실제 owner 전이 미포함'),
  lane('mini-reentry', 'unsupported', '모든 미니게임의 정상 재진입·해제된 세대/힙 접근 방지'),
  lane('mini-timeout', 'unsupported', '실제 방 타이머·중단/재개와 모든 미니게임 timeout 연결'),
  lane('mini-pointer-slots', 'unsupported', '포인터 좌표·경계·슬롯·드래그/캡처의 전체 입력 범위'),
  lane('mini-touch-repeat', 'unsupported', '터치 홀드 반복·release/cancel 전체 시각 분기; 키 홀드와 동일하지 않음'),
  lane('mini-hidden-animation', 'needs-state-evidence', '투영되지 않은 원본 holding/애니메이션 내부 필드'),
  lane('room-paint-after-handoff', 'needs-room-paint', '미니 teardown 뒤 실제 production 방 renderer 픽셀; noop/옛 캔버스 대체 금지'),
  lane('browser-dom-css', 'physical', '실제 브라우저 Canvas·글꼴·DOM/CSS 합성·배율; CPU Canvas와 별개'),
  lane('android-physical-frame', 'physical', '원본 Android/GL 실제 표시 프레임과 1px 비교'),
  lane('os-input-focus', 'physical', 'OS 키/터치·포커스·키 반복·전역 버블링·모바일 입력'),
  lane('rgba-export-vs-display', 'physical', 'RGB565 일치와 RGBA8 PNG 내보내기/실제 표시 일치는 서로 다른 판정'),
  lane('audio-pcm', 'audio', '원본/웹 실제 PCM 파형·채널·샘플 경계 대조'),
  lane('audio-owner', 'audio', 'BGM/SFX 소유권·전환·중단/복구의 실제 음향 기록'),
  lane('save-load-storage', 'unsupported', '정상 저장·불러오기·손상/슬롯·다음 회차 영속 상태'),
  lane('lifecycle-interruptions', 'physical', 'OS pause/resume·백그라운드·종료/복구·해상도 변경'),
  lane('all-input-time-space', 'unsupported', '유한 계획 외 모든 상태·시간·입력 조합; 작업 수로 전수 완료를 증명할 수 없음'),
]);

function rowClass(row) {
  if (row.error !== undefined && row.error !== null) return 'failed';
  const v = row.value;
  if (!v) return 'notrun';
  if (v.status === 'BLOCKED') return 'blocked';
  if (v.status === 'NOT_RUN' || v.status === 'NOTRUN') return 'notrun';
  if (BY_NAME.get(row.job.name).kind === 'web-diagnostic') return v.status === (row.job.name === 'normal-web-earned-id0'
    ? 'NORMAL_EARNED_DIAGNOSTIC_RECORDED' : 'NORMAL_BOOT_DIAGNOSTIC_RECORDED')
    && v.diagnostic_observed === true && v.accepted_scoped_result === false && v.game_pixel_credit === 0 && v.exit_code === 0
    ? 'diagnostic' : 'failed';
  if (v.accepted_scoped_result === true && v.status === 'CHECKED_DOMAINS_MATCH' && v.exit_code === 0) return 'match';
  if (v.accepted_scoped_result === true && v.status === 'DIFFERENCES_FOUND' && v.exit_code === 1) return 'differences';
  return 'failed';
}

/** Recompute scope coverage; caller-provided completion/coverage claims ignored. */
export function makeCoverage(rows) {
  assert.ok(Array.isArray(rows), 'Coverage rows must be an array');
  const observed = new Map();
  for (const row of rows) {
    assert.ok(row && typeof row === 'object' && row.job && BY_NAME.has(row.job.name), 'Unknown coverage job');
    const expected = BY_NAME.get(row.job.name);
    if (Object.hasOwn(row.job, 'tool')) assert.equal(row.job.tool, expected.tool, 'Forged job tool');
    if (Object.hasOwn(row.job, 'args')) assert.deepEqual(row.job.args, expected.args, 'Forged job args');
    const key = signature(expected);
    assert.ok(!observed.has(key), 'Duplicate semantic job row');
    observed.set(key, row);
  }
  const jobs = parityJobs().map(j => {
    const row = observed.get(signature(j)), category = row ? rowClass(row) : 'notrun';
    return { ...j, category, reported_name: row?.job.name ?? j.name,
      observed_status: row?.value?.status ?? null, exit_code: row?.value?.exit_code ?? null,
      accepted_scoped_result: row?.value?.accepted_scoped_result === true,
      error: row?.error ?? null, summary: row?.value?.summary ?? null };
  });
  const counts = { total: jobs.length, match: 0, differences: 0, diagnostic: 0, failed: 0, blocked: 0, notrun: 0 };
  for (const j of jobs) counts[j.category]++;
  return { schema_version: 1, pack: 1, full_pack_parity: 'NOT_PROVEN', counts, jobs,
    semantic_aliases: PARITY_JOB_ALIASES, open_lanes: [...OPEN_PARITY_LANES],
    not_checked: ['유한 작업 범위의 기록만 집계하며, 전체 ROP1·실기기 1px·음향 일치는 증명하지 않는다.'] };
}
