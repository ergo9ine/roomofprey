# 통합 검증 + 버그 수정 + 장기 점진 재설계 마스터 플랜

> Unified Verification + Bug-Fixing + Long-Term Incremental Rewrite Master Plan
> 팩 1~6의 5종 비시각 차분 검증으로 동등성을 증명하면서, 실포팅 버그를 박멸하고 2-엔진 패밀리 플랫폼 코어 위로 장기 점진 재설계한다. 기존 「차분 패리티 감사 계획」을 대체하는 현행 마스터 플랜이다.

## 1. 비전 및 최종 완료(Done) 기준

### 1.1 비전

- 팩 1~6을 한 번에 교체하지 않는다. 기준선 전수 스캔 → 공유 경계 선행 리팩터링 → 팩별 순차 완결의 순서로, 동작 동등성을 매 단계 증명하며 장기 점진 재설계(Rewrite)한다.
- 재설계 목표 구조는 **2-엔진 패밀리 플랫폼 코어**다. 공통 포트·런타임은 한곳에 두고, 엔진 패밀리별 코어는 Classic(팩 1~4)과 Myst(팩 5~6)로 분리하며, 그 위에 **엄격한 타입 경계**를 세운다.

| 계층 | 경로 | 역할 |
| --- | --- | --- |
| 플랫폼 공통 코어 | `src/platform/` | 공통 포트(port)·런타임·계약, `strict-original`/`patched` 해석 경계 |
| Classic 엔진 코어 | `src/platform/classic/` | 팩 1~4의 Classic 패밀리 코어 (M3~M6에서 팩별 이관) |
| Myst 엔진 코어 | `src/platform/myst/` | 팩 5~6의 Myst 패밀리 코어 (M7~M8에서 이관) |
| 타입 경계 | `types/*.d.ts`, `tsconfig.strict.json` | 패밀리 코어와 팩 사이의 엄격 타입 계약 (M2에서 뼈대 수립) |

### 1.2 범위 제외 — 에셋 포맷 전환 보류

- 무손실 WebP 전환(팩 5~6 `ftt\0` LZMA 아틀라스 포함)은 이번 플랜 범위에서 **제외**한다.
- 오디오 포맷 전환도 이번 플랜 범위에서 **제외**한다.
- 위 두 전환은 후속 별도 프로젝트로 분리한다. 본 플랜은 검수·버그 수정·구조 리팩터링에 집중하며, 포맷 전환과 기존 포팅 결함을 혼동하지 않도록 전환 전에 내부 거동 패리티를 먼저 확정한다.

### 1.3 최종 완료(Done) 기준

- [ ] 팩 1~6 기준선 전수 스캔(M1) 완료, 결함 지도 확정, 스캔 중 `src/` 무변경·`error: 0`
- [ ] 실포팅 버그 100% 수정 (의도된 `patched` 차이는 선언해 0-diff화, 동작 무관 미세 차이는 `triage` 기록)
- [ ] `Shared→Pack` 역방향 의존 48건 → 0건, `src/platform/` strict 포트 완성
- [ ] `classic`/`myst` 코어 뼈대·`types/*.d.ts` 수립, 팩 1~6 전량 각 패밀리 코어로 이관
- [ ] 흩어진 인라인 패치 분기 314개를 팩별 선언형 `patch-policy` / 오버레이 어댑터 경계로 집약
- [ ] 재작성·이관된 모듈마다 `tsconfig.strict.json` 100% + 복잡도 면제 0 + 무음 `catch` 0
- [ ] 5종 블랙박스 스위트가 `qa-gate` 회귀 티어로 편입되어 매 마일스톤 회귀를 막음
- [ ] §8 최종 게이트 전부 통과 (`qa:static --complexity-strict`, `qa:standards`, `check:py-resources`, `typecheck`, `parity-suite-self.test.js`, `platform-native.test.js`, `build`)

## 2. 확정된 12대 설계 결정 요약 (`/grill-me` Round 1~3 합의)

Round 1~3에서 합의한 12대 결정을 전부 명시한다. 이후 마일스톤(M0~M8)은 이 표를 계약으로 따른다.

| # | 영역 | 확정 결정 |
| --- | --- | --- |
| 1 | 목표 범위 | 장기 점진적 재설계 — 2-엔진 패밀리 코어 + 엄격 타입 경계 위에 팩 1~6을 단계 이관 |
| 2 | 테스트 정책 | Strangler — 5종 블랙박스 스위트 + 동작 테스트 PASS로 동등성 증명 시, 충돌하는 소스 읽기(259개)·AST/해시 핀(103개) 화이트박스 테스트는 즉시 삭제/블랙박스 계약 테스트로 교체 |
| 3 | 실행 리듬 | 6팩 기준선 전수 스캔 → 공유 경계 선행 리팩터링 → 팩 1→6 순차 버그 박멸·팩별 재설계 |
| 4 | 에셋 범위 | 보류 — 무손실 WebP(`ftt\0` LZMA 아틀라스 포함)·오디오 전환은 별도 후속 프로젝트, 본 플랜은 검수·버그·구조 리팩터링 집중 |
| 5 | 타입 경계 | `JS + // @ts-check + tsconfig.strict.json` 100% 확장, 브라우저 raw ESM(`dev-server`/`qa-headless`/`catch-probe`) 및 무빌드 Node 테스트와 완벽 호환 유지 |
| 6 | 새 코어 구조 | 2-엔진 패밀리 플랫폼 코어 — `src/platform/` 공통 포트·런타임 + `src/platform/classic/`(팩 1~4) + `src/platform/myst/`(팩 5~6) |
| 7 | 패치 플래그 정책 | `strict-original` + `patched` 이중 모드 유지, 흩어진 314개 인라인 분기를 팩별 선언형 `patch-policy` / 오버레이 어댑터 경계로 집약 |
| 8 | 보호 경계 & 모듈 완료 기준 | 검증 픽스처(`tests/fixtures/rop4-save/layout.json`, `tools/rop-audit/rop1-cpu-render-harness.mjs`)만 영구 보호 유지, `src/render/renderer.js`는 새 RGB565/플랫폼 렌더 코어로 Strangler 대체, 재작성·이관 모듈마다 `tsconfig.strict.json` 100% + 복잡도 면제 0 + 무음 `catch` 0 강제 |
| 9 | 화이트박스 폐기 규칙 | 동등성 증명 시 즉시 삭제/교체 — 판정은 5종 블랙박스 스위트 + 동작 테스트 PASS 여부로만 |
| 10 | 공유 경계 선행 범위 | 4대 선행 확립 — ① `Shared→Pack` 48건 역방향 의존 제거 ② `src/platform/` strict 포트 완성 ③ `classic`/`myst` 코어 뼈대·`types/*.d.ts` 수립 ④ 5종 스위트 `qa-gate` 회귀 티어 연동 |
| 11 | 결함 수정 기준 | 실포팅 버그 100% 수정 + 의도된 `patched` 차이는 `patch-policy`/`patch-catalog` 명시 선언해 0-diff화 + 동작 무관 미세 내부 차이는 `triage` 기록 후 재설계 시 정리 |
| 12 | 마일스톤·커밋 운영 | 각 마일스톤 검증 완료 후 보고 → 사용자 승인 시 커밋 (자동 커밋·푸시 금지) |

### 2.1 결정 5 — 타입 경계 방식 상세

- 언어는 JavaScript를 유지하고, `// @ts-check` + `tsconfig.strict.json`으로 타입을 강제한다. 빌드 단계 타입 변환을 전제로 하지 않는다.
- 브라우저 raw ESM 실행 경로(`dev-server`/`qa-headless`/`catch-probe`)와 무빌드 Node 테스트가 그대로 동작해야 한다. 타입 검사는 정적 검사로만 걸고, 런타임 산출물·모듈 해석 방식을 바꾸지 않는다.
- 새 계약은 `types/*.d.ts`에 선언해 `src/platform/` 포트와 팩 코어 사이의 경계를 고정한다.

### 2.2 결정 7·11 — 패치 플래그와 결함 분류 상세

- `strict-original`(원본 충실)과 `patched`(의도적 차이) 이중 모드를 유지한다. 모드를 없애지 않고, 흩어진 인라인 분기 314개를 팩별 선언형 `patch-policy`와 오버레이 어댑터 경계로 집약한다.
- 차분에서 잡힌 차이는 셋으로 분류한다. ① 실포팅 버그 → 100% 수정, ② 의도된 `patched` 차이 → `patch-policy`/`patch-catalog`에 명시 선언해 0-diff화, ③ 동작 무관 미세 내부 차이 → `triage`에 기록하고 재설계(이관) 시 정리한다.

### 2.3 결정 8·9 — 보호 경계와 화이트박스 폐기 상세

- 영구 보호 대상은 검증 픽스처 두 개뿐이다: `tests/fixtures/rop4-save/layout.json`, `tools/rop-audit/rop1-cpu-render-harness.mjs`.
- `src/render/renderer.js`는 보호 대상이 아니다. 새 RGB565/플랫폼 렌더 코어를 세우고 Strangler 방식으로 대체한다(M3).
- 소스 읽기 259개·AST/해시 핀 103개 화이트박스 테스트는, 5종 블랙박스 스위트 + 동작 테스트 PASS로 동등성이 증명되는 즉시 삭제하거나 블랙박스 계약 테스트로 교체한다. 남겨 두지 않는다.

## 3. 검수 가드레일 2종

### 3.1 가드레일 1 — M0·M1 `src/` 무변경, 100% 블랙박스·비침습

- M0·M1 동안 `src/`를 수정하지 않는다.
- `readFileSync('src/...')` 소스 고정, AST 소스 고정, 해시 핀(hash pin)을 금지한다. 검사는 공개 실행 표면(브라우저 실행, 노드 러너, CLI 출력, 런타임 관찰)에만 의존한다.
- 이 단계에서 추가·변경하는 것은 감사 도구(`tools/parity-suite/`, `tools/diff-harness/`)와 보고서(`.analysis/parity-audit/`)뿐이다. 제품 소스 변경은 M2 이후 결함 수정·리팩터링 단계에서 별도로 수행한다.

### 3.2 가드레일 2 — 발견 리포트와 필수 게이트 분리

- 모든 실행 결과는 `.analysis/parity-audit/` 아래 JSON/Markdown으로 기록한다.
- M0·M1의 신규 차분 검사는 `qa-gate`를 먼저 막지 않는다. 순서는 수확(harvest) → 트리아지 → 수정(fix) → 회귀 확인(regression) → 단계적 편입이다.
- M2에서 5종 스위트를 `qa-gate` 회귀 티어로 편입한 뒤부터는, 편입된 검사가 게이트를 막는 필수 게이트가 된다. 리포트 위치(`.analysis/parity-audit/`)와 게이트 결과는 §6 요약 표로 함께 추적한다.

## 4. 5종 비시각 차분 검증 도구 아키텍처

화면(픽셀) 비교에만 의존하지 않고 내부 거동을 차분 검증한다. 속도와 깊이가 다른 세 단계(Phase)로 나눠 수행한다: Phase 1은 빠르게 전수를 수확하고, Phase 2는 시간 축 연속성을 확인하며, Phase 3은 가장 깊은 로직 차분을 수행한다.

| 단계 | 의미 | 포함 방법 |
| --- | --- | --- |
| Phase 1 | 빠른 전수 수확 | ① 정적 구조 Diff, ③ 도메인 불변식 & 퍼저, ④ Silent `catch` 탐침 |
| Phase 2 | 시계열 체감·렌더 연속성 | ⑤ 시계열 상태·Draw-List 연속성 모니터 |
| Phase 3 | 깊은 로직 차분 | ② ARM32/Thumb-2 vs Web Lockstep 차분 퍼징 |

### 4.1 방법별 도구·CLI 표 (경로·명령 고정)

| 방법 | 잡아내는 결함 | 도구 파일 경로 | CLI 명령 | 단계 |
| --- | --- | --- | --- | --- |
| ① 정적 구조 Diff | 누락·추가된 심볼·분기·export, 구조적 드리프트, 죽은 코드·미연결 경로 | `tools/parity-suite/static-structural-diff.mjs` | `node tools/parity-suite/static-structural-diff.mjs --pack <1..6\|all>` | Phase 1 |
| ② ARM32/Thumb-2 vs Web Lockstep 차분 퍼징 | 명령어·VM·채널 의미(semantic) 드리프트, 입력 대비 출력 불일치, 경계값·퍼즈 입력에서의 로직 차이 | `tools/diff-harness/cli.mjs`, `tools/diff-harness/comparator.mjs`, `tools/diff-harness/patch-catalog.mjs`, `tools/diff-harness/drivers/pack1-js-driver.mjs`, `tools/diff-harness/drivers/pack2-js-driver.mjs`, `tools/diff-harness/drivers/pack3-js-driver.mjs`, `tools/diff-harness/drivers/pack4-js-driver.mjs`, `tools/diff-harness/pack5_vm_fuzz.py`, `tools/diff-harness/pack6_vm_fuzz.py`, `tools/parity-suite/lockstep-runner.mjs` | `tools/diff-harness/cli.mjs --pack <1..4> --js-driver --channel-scope semantic`, `tools/parity-suite/lockstep-runner.mjs --pack <1..6\|all>` | Phase 3 |
| ③ 도메인 불변식 & 퍼저 | 팩 도메인 규칙 위반, 상태 불변식 붕괴, 퍼즈 입력에 대한 비정상 거동·예외 | `tools/parity-suite/domain-invariants.mjs` | `node tools/parity-suite/domain-invariants.mjs --pack <1..6\|all> --mode both` | Phase 1 |
| ④ 비침습 Silent `catch` Fail-Loud 탐침 | 조용히 삼켜지는 예외(silent catch), Fail-Loud가 필요한 오류의 무음 통과 | `tools/parity-suite/run-catch-probe.mjs`, `tools/parity-suite/catch-probe-loader.mjs`, `tools/parity-suite/catch-probe-transform.mjs`, `tools/parity-suite/catch-probe-browser.mjs` | `node tools/parity-suite/run-catch-probe.mjs --pack <1..6\|all> --mode both` | Phase 1 |
| ⑤ 시계열 상태·Draw-List 연속성 모니터 | 프레임 간 상태·Draw-List 단절, 깜빡임·누락·순서 역전, 시계열 체감 연속성 붕괴 | `tools/parity-suite/frame-continuity-runner.mjs` | `node tools/parity-suite/frame-continuity-runner.mjs --pack <1..6\|all>` | Phase 2 |

- ② 팩 5·6 퍼저 실행 파일: `tools/diff-harness/pack5_vm_fuzz.py`, `tools/diff-harness/pack6_vm_fuzz.py` (위치: `tools/diff-harness/pack{5,6}_vm_fuzz.py`).
- ② 팩 1~4 JS 드라이버 언어: `tools/diff-harness/drivers/pack{1..4}-js-driver.mjs`의 실파일명(`pack1-js-driver.mjs` … `pack4-js-driver.mjs`).
- `--js-driver` 미지정 시 `UNAVAILABLE`을 반환하는 기존 하위 호환 거동은 유지한다.

### 4.2 통합 오케스트레이터

5종 방법을 팩 단위로 한 번에 실행·수집한다. 개별 CLI를 따로 호출하는 대신 오케스트레이터로 실행 순서와 보고서 위치를 통일한다.

| 구분 | 경로·명령 |
| --- | --- |
| 도구 파일 | `tools/parity-suite/run-pack-audit.mjs` |
| CLI 명령 | `node tools/parity-suite/run-pack-audit.mjs --pack <1..6\|all> --out-root .analysis/parity-audit` |
| 출력 위치 | `.analysis/parity-audit/` (JSON/Markdown 보고서) |

- [ ] 오케스트레이터로 팩 1~6 전체 실행 (`--pack all`)해 보고서 일괄 수집
- [ ] 오케스트레이터로 팩 단위 재실행 (`--pack <1..6>`)해 회귀 확인

### 4.3 공통 기반 (`lib/*`·자체 테스트)

모든 방법이 공유하는 스키마·하네스·코어다. 개별 러너는 이 기반 위에 구축하며 보고서 형식은 공통 스키마를 따른다.

| 파일 경로 | 역할 |
| --- | --- |
| `tools/parity-suite/lib/report-schema.mjs` | 공통 보고서 스키마 (`parity-audit-v1`, JSON/Markdown 출력 규격) |
| `tools/parity-suite/lib/browser-harness.mjs` | 브라우저 실행 하네스 (Playwright 기반 노드/브라우저 겸용 실행 기반) |
| `tools/parity-suite/lib/continuity-core.mjs` | ⑤ 연속성 판정 코어 (상태·Draw-List 연속성·시계열 분석 계산) |
| `tools/parity-suite/lib/continuity-monitor.mjs` | ⑤ 연속성 모니터 (페이지 내 프레임 단위 관찰·수집) |
| `tools/parity-suite/lib/kb-extractors.mjs` | ① 정적 Diff 추출기 (KB JSON 로더, opcode spec 정규화, KB-vs-JS 비교) |
| `tools/parity-suite/lib/invariants-pack12.mjs` | ③ 팩 1·2 노드 도메인 불변식 & 시드 퍼저 |
| `tools/parity-suite/lib/invariants-pack34.mjs` | ③ 팩 3·4 노드 도메인 불변식 (save/load 왕복·손상 입력 탐침) |
| `tools/parity-suite/lib/invariants-pack56.mjs` | ③ 팩 5·6 노드 도메인 불변식 & 시드 퍼저 |
| `tools/parity-suite/lib/browser-ui-invariants.mjs` | ③ 브라우저 불변식 (부트 헬스, open-interact-close 사이클, 라이프사이클 스냅샷) |
| `tools/diff-harness/cli.mjs` | ② 차분 하네스 CLI (`--js-driver`, `--channel-scope semantic` 진입점) |
| `tools/diff-harness/comparator.mjs` | ② 네이티브 대 웹 출력 비교기 |
| `tools/diff-harness/patch-catalog.mjs` | ② `patched` 차이 선언 카탈로그 (0-diff 판정의 근거) |
| `tests/unit/audit/parity-suite-self.test.js` | 블랙박스 스윗 자체 테스트 (감사 도구 자체의 회귀 방지, M0에서 확정·통과 확인) |

### 4.4 단계별 실행 체크리스트

#### Phase 1 — 빠른 전수 수확

- [ ] ① 정적 구조 Diff 실행: `node tools/parity-suite/static-structural-diff.mjs --pack <1..6|all>`
- [ ] ③ 도메인 불변식 & 퍼저 실행: `node tools/parity-suite/domain-invariants.mjs --pack <1..6|all> --mode both`
- [ ] ④ 비침습 Silent `catch` Fail-Loud 탐침 실행: `node tools/parity-suite/run-catch-probe.mjs --pack <1..6|all> --mode both`
- [ ] Phase 1 결과 수집·분류: `.analysis/parity-audit/` 아래 팩별 JSON/Markdown 보고서 확인

#### Phase 2 — 시계열 체감·렌더 연속성

- [ ] ⑤ 시계열 상태·Draw-List 연속성 모니터 실행: `node tools/parity-suite/frame-continuity-runner.mjs --pack <1..6|all>`
- [ ] 프레임 연속성 코어·모니터(`lib/continuity-core.mjs`, `lib/continuity-monitor.mjs`)의 판정 기준과 보고서 스키마 대조
- [ ] Phase 2 결과 수집·분류: `.analysis/parity-audit/` 아래 시계열 연속성 보고서 확인

#### Phase 3 — 깊은 로직 차분

- [ ] ② 팩 1~4 JS 드라이버 차분 퍼징: `tools/diff-harness/cli.mjs --pack <1..4> --js-driver --channel-scope semantic`
- [ ] ② 팩 5 Thumb-2 퍼저 실행: `tools/diff-harness/pack5_vm_fuzz.py`
- [ ] ② 팩 6 Thumb-2 퍼저 실행: `tools/diff-harness/pack6_vm_fuzz.py`
- [ ] ② 통합 러너 실행: `tools/parity-suite/lockstep-runner.mjs --pack <1..6|all>`
- [ ] Phase 3 결과 수집·분류: `.analysis/parity-audit/` 아래 Lockstep 차분 보고서 확인

## 5. 마일스톤 로드맵 (M0 ~ M8)

실행 리듬은 고정한다: 6팩 기준선 전수 스캔(M1) → 공유 경계 선행 리팩터링(M2) → 팩 1→6 순차 버그 박멸·팩별 재설계(M3~M8). 각 마일스톤 끝에 「사용자 승인 후 커밋 체크포인트」가 있으며, 승인 전 자동 커밋·푸시는 금지한다(결정 12).

| 마일스톤 | 팩 | 핵심 산출 | `src/` 변경 |
| --- | --- | --- | --- |
| M0 | 공통 | 5종 스위트 확정, 자체 테스트, 카나리, 기존 게이트 검증 | 없음 (가드레일 1) |
| M1 | 1~6 | 기준선 전수 스캔, 결함 지도 확정 | 없음 (가드레일 1) |
| M2 | 공통 | 공유 경계 4대 선행 리팩터링, 회귀 티어 편입 | 허용 (경계·뼈대 한정) |
| M3 | 1 | 결함 수정, `patch-policy` 집약, `classic` 이관, 렌더 코어 Strangler | 허용 (팩 1·렌더) |
| M4 | 2 | 결함 수정, `patch-policy` 집약, `classic` 이관 | 허용 (팩 2) |
| M5 | 3 | 결함 수정, `patch-policy` 집약, `classic` 이관 | 허용 (팩 3) |
| M6 | 4 | 결함 수정, `patch-policy` 집약, `classic` 이관 | 허용 (팩 4) |
| M7 | 5 | 결함 수정, `patch-policy` 집약, `myst` 이관 | 허용 (팩 5) |
| M8 | 6 | 결함 수정, `patch-policy` 집약, `myst` 이관, 최종 통합 게이트 | 허용 (팩 6) |

### M0 — 5종 비시각 스위트 확정 + 카나리 + 기존 게이트

- [x] 5종 방법(① 정적 Diff · ② Lockstep · ③ 불변식 · ④ Catch 탐침 · ⑤ 연속성)의 도구·CLI·보고서 스키마를 §4 기준으로 확정
- [x] 블랙박스 자체 테스트 `tests/unit/audit/parity-suite-self.test.js` 확정·통과 확인
- [x] 5종 카나리 실행: 각 방법이 알려진 결함을 실제로 잡는지(오탐·무반응 아님) 확인하고 `.analysis/parity-audit/`에 기록
- [x] 기존 게이트 기준선 확인: `qa:static --complexity-strict`, `qa:standards`, `check:py-resources`, `typecheck` (`tsconfig.strict.json` 포함), `platform-native.test.js`, `build`
- [x] M0·M1 `src/` 무변경 원칙(가드레일 1)과 리포트/게이트 분리(가드레일 2) 재확인
- [x] 사용자 승인 후 커밋 체크포인트 (자동 커밋·푸시 금지) — `c9e94c229`

### M1 — 팩 1 → 6 순차 기준선 전수 스캔 (결함 지도 확정)

- [x] 팩 1~6을 순서대로 5종 전부 실행 (팩별 CLI는 §4.4, 통합 실행은 `run-pack-audit.mjs --pack <1..6|all> --out-root .analysis/parity-audit`)
- [x] 팩 5·6은 `tools/diff-harness/pack5_vm_fuzz.py` / `pack6_vm_fuzz.py` 포함 실행
- [x] 스캔 종료 조건 확인: 전 팩 보고서 수집 완료, 실행 `error: 0`, 스캔 전후 `src/` 무변경 (가드레일 1)
- [x] 모든 발견을 §7의 3분류(실포팅 버그 / 미선언 `patched` 차이 / `triage`)로 확정해 결함 지도 완성, §6 요약 표 갱신
- [x] 한 팩의 트리아지가 끝나기 전에 다음 팩으로 넘어가지 않음
- [x] 사용자 승인 후 커밋 체크포인트 (자동 커밋·푸시 금지) — `c9e94c229`

### M2 — 공유 경계 4대 선행 리팩터링

- [x] ① `Shared→Pack` 역방향 의존 48건 제거 → 0건 (공유 코드는 팩을 참조하지 않음) — `src/platform/contracts/patch-policy.js`, `patch-overlays.js`, `qa-static-arch` `layerInversions: 0` 영구 래칫
- [x] ② `src/platform/` strict 포트 완성 — 공통 포트·런타임 계약을 `tsconfig.strict.json` 100% 기준으로 확정 (전체 `src/platform/**/*.js` `// @ts-check` + `tsconfig.strict.json` 100%, 0 오류)
- [x] ③ `src/platform/classic/`·`src/platform/myst/` 코어 뼈대 및 `types/*.d.ts` 수립 (팩 이관의 도착지 계약 고정) — `src/platform/classic/` + `src/platform/myst/` 코어 뼈대 및 `types/platform-core.d.ts` 수립
- [x] ④ 5종 스위트 `qa-gate` 회귀 티어 연동 — 가드레일 2의 분리 단계를 끝내고 발견 리포트를 필수 게이트로 편입 (5종 비시각 스위트 `qa-gate.mjs --parity` 및 `regression`/`release` `parity-canary` 스테이지 연동)
- [x] 편입 후 `qa-gate` 회귀 티어·`parity-suite-self.test.js`·기존 게이트 동시 통과 확인 (M1 확정 결함은 §7 분류대로 처리 중임을 명시)
- [x] 사용자 승인 후 커밋 체크포인트 (자동 커밋·푸시 금지) — `45dbddbe9`

### M3 — 팩 1 완결 (`classic` 이관 + 렌더 코어 Strangler)

- [x] 팩 1 실포팅 버그 100% 수정, 의도된 `patched` 차이는 `patch-policy`/`patch-catalog` 선언으로 0-diff화, `triage` 항목은 이관 시 정리 (`pack1-js-driver.mjs` `mapToLoad` 타이틀 센티널·타이틀 `ledgers: null` 정리, 5/5 `MATCH`)
- [x] 팩 1 인라인 패치 분기를 선언형 `patch-policy` / 오버레이 어댑터 경계로 집약 (`strict-original`/`patched` 이중 모드 유지) — `src/packs/rop1/core/patches/host-policy.js` (11도메인 선언형 카탈로그 + `state.js`/`asset-store.js`/`png565.js` 집약)
- [x] 팩 1 코어를 `src/platform/classic/`로 이관, `types/*.d.ts` 계약 준수 — `scene-plan.js`·`classic-renderer.js` 승격, 단일 `patch-policy` 스토어 통합, `Rop1Renderer extends ClassicRenderer`
- [x] `src/render/renderer.js`를 새 RGB565/플랫폼 렌더 코어로 Strangler 대체 (보호 픽스처 `tools/rop-audit/rop1-cpu-render-harness.mjs`로 동등성 증명) — `src/render/renderer.js` 및 고아 `src/render/native-mask.js` 삭제(`tests/helpers/legacy-*.js` 아카이브), `complexity-baseline.json` `209/454 → 207/452`
- [x] 화이트박스 정리: 동등성 증명 시 충돌하는 소스 읽기(259개)·AST/해시 핀(103개) 중 팩 1 관련분을 즉시 삭제/블랙박스 계약 테스트로 교체 (`rop1-m3-classic-core.test.js` 신설, `renderer.js` 소스 핀 테스트 교체/정리)
- [x] 이관 모듈 완료 기준 강제: `tsconfig.strict.json` 100% + 복잡도 면제 0 + 무음 `catch` 0, 5종 스위트·동작 테스트 PASS (팩 1 전 39파일 `tsconfig.strict.json` 포함 0오류, `qa-standards` 0건, 5종 감사 `0/0/0/0/0` 결함)
- [x] 사용자 승인 후 커밋 체크포인트 (자동 커밋·푸시 금지)

### M4 — 팩 2 완결 (`classic` 이관)

- [ ] 팩 2 실포팅 버그 100% 수정, `patched` 차이는 `patch-policy`/`patch-catalog` 선언으로 0-diff화, `triage` 항목 정리
- [ ] 팩 2 인라인 패치 분기 집약 (`strict-original`/`patched` 이중 모드 유지)
- [ ] 팩 2 코어를 `src/platform/classic/`로 이관
- [ ] 화이트박스 정리: 동등성 증명 시 팩 2 관련 소스 읽기·AST/해시 핀 테스트 즉시 삭제/교체
- [ ] 이관 모듈 완료 기준 강제: `tsconfig.strict.json` 100% + 복잡도 면제 0 + 무음 `catch` 0, 5종 스위트·동작 테스트 PASS
- [ ] 사용자 승인 후 커밋 체크포인트 (자동 커밋·푸시 금지)

### M5 — 팩 3 완결 (`classic` 이관)

- [ ] 팩 3 실포팅 버그 100% 수정, `patched` 차이는 `patch-policy`/`patch-catalog` 선언으로 0-diff화, `triage` 항목 정리
- [ ] 팩 3 인라인 패치 분기 집약 (`strict-original`/`patched` 이중 모드 유지)
- [ ] 팩 3 코어를 `src/platform/classic/`로 이관
- [ ] 화이트박스 정리: 동등성 증명 시 팩 3 관련 소스 읽기·AST/해시 핀 테스트 즉시 삭제/교체
- [ ] 이관 모듈 완료 기준 강제: `tsconfig.strict.json` 100% + 복잡도 면제 0 + 무음 `catch` 0, 5종 스위트·동작 테스트 PASS
- [ ] 사용자 승인 후 커밋 체크포인트 (자동 커밋·푸시 금지)

### M6 — 팩 4 완결 (`classic` 이관)

- [ ] 팩 4 실포팅 버그 100% 수정, `patched` 차이는 `patch-policy`/`patch-catalog` 선언으로 0-diff화, `triage` 항목 정리
- [ ] 팩 4 인라인 패치 분기 집약 (`strict-original`/`patched` 이중 모드 유지)
- [ ] 팩 4 코어를 `src/platform/classic/`로 이관 (Classic 패밀리 팩 1~4 이관 완료)
- [ ] 화이트박스 정리: 동등성 증명 시 팩 4 관련 소스 읽기·AST/해시 핀 테스트 즉시 삭제/교체
- [ ] 이관 모듈 완료 기준 강제: `tsconfig.strict.json` 100% + 복잡도 면제 0 + 무음 `catch` 0, 5종 스위트·동작 테스트 PASS
- [ ] 사용자 승인 후 커밋 체크포인트 (자동 커밋·푸시 금지)

### M7 — 팩 5 완결 (`myst` 이관)

- [ ] 팩 5 실포팅 버그 100% 수정, `patched` 차이는 `patch-policy`/`patch-catalog` 선언으로 0-diff화, `triage` 항목 정리
- [ ] 팩 5 인라인 패치 분기 집약 (`strict-original`/`patched` 이중 모드 유지), Lockstep은 `tools/diff-harness/pack5_vm_fuzz.py` 포함 재검증
- [ ] 팩 5 코어를 `src/platform/myst/`로 이관. 에셋 포맷(`ftt\0` LZMA 아틀라스·무손실 WebP·오디오)은 전환하지 않음(결정 4 보류 유지)
- [ ] 화이트박스 정리: 동등성 증명 시 팩 5 관련 소스 읽기·AST/해시 핀 테스트 즉시 삭제/교체
- [ ] 이관 모듈 완료 기준 강제: `tsconfig.strict.json` 100% + 복잡도 면제 0 + 무음 `catch` 0, 5종 스위트·동작 테스트 PASS
- [ ] 사용자 승인 후 커밋 체크포인트 (자동 커밋·푸시 금지)

### M8 — 팩 6 완결 (`myst` 이관 + 최종 통합 게이트)

- [ ] 팩 6 실포팅 버그 100% 수정, `patched` 차이는 `patch-policy`/`patch-catalog` 선언으로 0-diff화, `triage` 항목 정리
- [ ] 팩 6 인라인 패치 분기 집약 (`strict-original`/`patched` 이중 모드 유지), Lockstep은 `tools/diff-harness/pack6_vm_fuzz.py` 포함 재검증
- [ ] 팩 6 코어를 `src/platform/myst/`로 이관 (Myst 패밀리 팩 5~6 이관 완료). 에셋 포맷 전환은 보류 유지
- [ ] 화이트박스 정리 완료: 잔여 소스 읽기(259개)·AST/해시 핀(103개) 화이트박스 테스트 전량 삭제/블랙박스 계약 테스트로 교체 (영구 보호 픽스처 2종 제외)
- [ ] 전 모듈 완료 기준 최종 확인: `tsconfig.strict.json` 100% + 복잡도 면제 0 + 무음 `catch` 0 + `Shared→Pack` 0건
- [ ] §8 최종 게이트 전부 통과 확인, §6·§7 완료 상태로 갱신
- [ ] 사용자 승인 후 커밋 체크포인트 (자동 커밋·푸시 금지)

## 6. M1 팩별 5종 검증 기준선 요약 표

M1 기준선 전수 스캔 완료 결과를 기록한다. 6팩 × 5종 = 30/30 메서드가 전부 완료되었으며 `error` 0건, `blocked` 0건이다. 셀 표기는 `.analysis/parity-audit/SUMMARY.md`의 `defect/warning/triage · status`를 따른다. 팩 5·6의 ② Lockstep에는 각 `pack5_vm_fuzz.py`/`pack6_vm_fuzz.py` 실행을 포함한다.

| 팩 | ① 정적 Diff | ② Lockstep | ③ 불변식 | ④ Catch 탐침 | ⑤ 연속성 | 상태 |
| --- | --- | --- | --- | --- | --- | --- |
| 팩 1 | `0/0/11 · ok` | `0/0/0 · ok` (jsDriver 5/5 MATCH, cursorCamera 201/201 MATCH) | `0/0/0 · ok` | `0/0/0 · ok` | `0/1/0 · ok` | M3 완결 |
| 팩 2 | `0/0/11 · ok` | `5/0/0 · findings` | `0/0/0 · ok` | `0/0/0 · ok` | `28/1/0 · findings` | 기준선 완료 |
| 팩 3 | `0/0/11 · ok` | `5/0/0 · findings` | `0/0/0 · ok` | `0/0/0 · ok` | `2/0/0 · findings` | 기준선 완료 |
| 팩 4 | `0/0/11 · ok` | `5/0/0 · findings` | `0/0/0 · ok` | `2/0/0 · findings` | `4/2/0 · findings` | 기준선 완료 |
| 팩 5 | `0/0/12 · ok` | `9/0/0 · findings` (oracle 233/233 PASS; `--skip-ui-diff`) | `0/0/0 · ok` | `0/0/0 · ok` | `2/1/0 · findings` | 기준선 완료 |
| 팩 6 | `0/1/15 · ok` | `11/0/0 · findings` (oracle 174/174 PASS; `--skip-ui-diff`) | `0/0/0 · ok` | `0/0/0 · ok` | `0/1/0 · ok` | 기준선 완료 |

> **각주**: `.analysis/parity-audit/SUMMARY.md` 기준 총 `defect: 78`건의 raw findings가 집계되었으며, 30/30 메서드 전부 실행 완료(`error` 0, `blocked` 0) 상태다. `rop5_ui_diff.mjs`/`rop6_ui_diff.mjs`의 heavy full UI ARM32 스위트는 M7/M8로 이연한다 (Pack 5 `rop5_ui_diff`가 M1에서 900초(900s)를 초과해 `--skip-ui-diff`로 VM+Fuzz 기준선만 확보했다).

- [x] 팩 1 기준선 확정 (5종 실행·`error: 0`·§7 반영)
- [x] 팩 2 기준선 확정
- [x] 팩 3 기준선 확정
- [x] 팩 4 기준선 확정
- [x] 팩 5 기준선 확정
- [x] 팩 6 기준선 확정

## 7. M1 확인된 포팅 결함 목록 (3분류 확정)

M1 스캔에서 확정된 결함을 아래 3분류로만 기록한다(결정 11). 오탐으로 판정된 항목은 실포팅 버그 목록에 포함하지 않는다.

- **A. 확인된 실포팅 버그 후보 (100% 수정 대상)**: 원본과 거동이 달라진 실제 결함. 해당 팩 마일스톤(M3~M8)에서 100% 수정한다.
- **B. 의도된 패치/검증 가드 및 미선언 차이 (`patch-policy` / `patch-catalog` 정리 대상)**: 의도된 차이이나 아직 선언되지 않은 항목. `patch-policy`/`patch-catalog`에 명시 선언해 0-diff로 전환한다.
- **C. Triage / 내부 센티널 · 하네스 참고 항목**: 동작 무관 미세 내부 차이 및 하네스 참고 사항. 기록해 두고 재설계(이관) 시 정리한다.

### 7.1 A. 확인된 실포팅 버그 후보 (100% 수정 대상)

- **Pack 6 (`pack6-vm-fuzz.json`)**:
  - `timer slot=3` JS 크래시 (`arm=[107000,107000,1876,1]` vs `js throw: Cannot read properties of undefined (reading 'initialMs')`) — seed 1 op 4, seed 2 op 29
  - `numeric op=34` 미처리 (`a=-1, b=44377` → `arm=44377` vs `js=null`) — seed 1 op 26
  - `costume` 4건 불일치 (예: `ch=1, slot=2, value=111, flag=0, third=1` → `arm=[111,-1]` vs `js=[-1,-1]`; `ch=3, slot=3` → `arm=[0,0]` vs `js=[-1,-1]`)
- **Pack 5 (`pack5-vm-fuzz.json`)**:
  - `gs_tuto` 9건 Thumb-2 vs JS 불일치 (예: `small=0, idx=0, val=6, query=2` → `arm=[0,1,0]` vs `js=[1,0,0]`; `small=0, idx=14, val=0, query=7` → `arm=[0,1,-1]` vs `js=[0,0,0]`, ddmin 1 op 축소 재현됨)
- **Pack 4 (`pack4/continuity.json`)**:
  - 오버레이 닫힘 후 `post-overlay-settle` 실 깜빡임(`abba` seq=313 17.19%, `aba` seq=317 16.89%) + 균일 빈 프레임 2건(seq=314, 315)
- **Pack 3 (`pack3/continuity.json`)**:
  - 오버레이 닫힘 후 `post-overlay-settle` 균일 빈 프레임 2건(seq=331, 332)
- **Pack 5 (`pack5/continuity.json`)**:
  - `ingame-neutral-clicks` 균일 빈 프레임 2건(seq=145, 146)
- **Pack 2 (`pack2/repro/seed-1.json`)**:
  - 타이틀 초기 오디오/랭크 상태 차이: `audio.volumeLevel` (`native 20` vs `js 40`), `audio.vibrator` (`1` vs `0`), `audio.bgmPlaying` (`0` vs `1`), `rankTimeMs` (`359999000` vs `0`) 등 (실제 초기값 vs 의도된 웹 오디오 패치 여부 M4에서 구분 확정)

### 7.2 B. 의도된 패치/검증 가드 및 미선언 차이 (`patch-policy` / `patch-catalog` 정리 대상)

- **Pack 4 (`pack4/catch-probe.json`)**: `src/packs/rop4/core/save.js:610` `peekRoP4Slot`의 손상 세이브 검증 `catch` 2건 (`RangeError`/`TypeError`, 의도된 `assertCheckpointShape` 검증 — M6에서 `/* expected: */` 또는 비예외 반환으로 정리)
- **Pack 1 (`pack1/catch-probe.json`)**: `src/storage/saves.js:239` `JSON.parse` 가드 (`info` 4건) — M3에서 `/* expected: ... */` 명시 완료
- **Pack 5 (`pack5/static-diff.json`)**: ops 140–146 QTE 명칭 드리프트 11건 (`namingDivergences`, 주소/너비 일치)
- **Pack 6 (`pack6/static-diff.json`)**: `asset-count-mismatch` 경고 1건 (KB 14973개 vs 디스크 14979개, 누락 0건)

### 7.3 C. Triage / 내부 센티널 · 하네스 참고 항목

- **Pack 1~3 Title 센티널 차이**: Pack 1 `mapToLoad` (`0` vs `-1`) 및 Title/Menu 구간 `ledgers` 비대칭은 M3에서 `pack1-js-driver.mjs`로 정리 완료(5/5 `MATCH`). 잔여: Pack 2 `mapToLoad` (`0` vs `-1`) / `useData[0..2]` (`0` vs `255`), Pack 3 `mapId` (`0` vs `-1`) / `useData[0..2]` (`0` vs `255`) — 런타임 0-초기화 vs JS 센티널 표기 차이
- **Pack 4 `lockstep`**: `rngSeedWord` (`native 3487918080` clock_ms 시드 vs `js 1`) + `visual.draws` 비대칭 (pure-Node 드라이버 draws 미발행)
- **Pack 2 `continuity`**: `title-neutral-clicks` `no-draws` 28건 (WebGL `rgbaValid=false` 환경에서 유지 프레임으로 추정 — M4에서 2D/픽셀 스냅샷 실검증)
- **Pack 6 `pack6_vm_oracle._install_hooks._leaf`**: `slot=2` timer 호출 시 4인자 전달 하네스 훅 버그 (M8 이전 오라클 훅 수정 대상)
- **Pack 5/6 `rop5_ui_diff.mjs`/`rop6_ui_diff.mjs`**: 900초 초과로 M1에서는 `--skip-ui-diff`로 VM+Fuzz 기준선 확보; M7/M8에서 별도 분할 실행 편입
- **Pack 1~6 `symbol-triage-cluster`**: 총 71건 (11+11+11+11+12+15) 감사 우선순위 큐

- [x] 팩 1 결함 3분류 확정·기록
- [x] 팩 2 결함 3분류 확정·기록
- [x] 팩 3 결함 3분류 확정·기록
- [x] 팩 4 결함 3분류 확정·기록
- [x] 팩 5 결함 3분류 확정·기록
- [x] 팩 6 결함 3분류 확정·기록

## 8. 최종 게이트 검증 명령

M8 최종 통합 게이트에서 아래를 전부 확인한다. 명령은 `package.json` 스크립트 기준이며, 괄호 안은 대응 실행 파일·테스트 경로다.

- [ ] `npm run qa:static -- --complexity-strict` 통과 확인 (`qa:static --complexity-strict`, `scripts/qa-static.mjs`)
- [ ] `npm run qa:standards` 통과 확인 (`qa:standards`)
- [ ] `npm run check:py-resources` 통과 확인 (`check:py-resources`)
- [ ] `npm run typecheck` 통과 확인 (`typecheck`, `tsconfig.check.json` 기준)
- [ ] `tsconfig.strict.json` 기준 strict 검사 통과 확인 (이관 모듈 100%, 복잡도 면제 0, 무음 `catch` 0 포함)
- [ ] `parity-suite-self.test.js` 통과 확인 (`tests/unit/audit/parity-suite-self.test.js`)
- [ ] `platform-native.test.js` 통과 확인 (`tests/unit/platform/platform-native.test.js`)
- [ ] `npm run build` 성공 확인 (`build`)
- [ ] `git status` 확인 — M0·M1 단계의 `src/` 무변경 여부와 M2 이후 변경 범위가 마일스톤 계약대로인지 대조 (커밋·푸시는 사용자 승인 후에만, 결정 12)

### 8.1 범위 제외 재확인 (후속 프로젝트)

- [ ] 무손실 WebP 전환(팩 5~6 `ftt\0` LZMA 아틀라스 포함)은 본 플랜 완료 기준에 포함되지 않음을 최종 보고에 명시
- [ ] 오디오 포맷 전환도 본 플랜 완료 기준에 포함되지 않음을 최종 보고에 명시
- [ ] 영구 보호 픽스처 2종(`tests/fixtures/rop4-save/layout.json`, `tools/rop-audit/rop1-cpu-render-harness.mjs`)이 변경 없이 유지됐음을 확인


