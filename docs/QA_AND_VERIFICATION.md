# QA·검증

> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)

> **범위 배너**: 이 문서는 검증 도메인과 게이트·러너의 정본 플레이북이다. 실행·빌드와 런타임 호스트 계약은 [개발·운영](DEVELOPMENT.md), 아키텍처 경계는 [아키텍처](ARCHITECTURE.md)를 참조한다. 기준 스냅샷은 포스트 Wave-4 `wave-4-done` @ `d47a9d04c` 이다.

## 1. 3도메인 검증 아키텍처와 물리 단말 경계

모든 검증 결과는 아래 세 도메인 중 하나로만 보고한다. 도메인을 섞어 합산하거나, 한 도메인의 통과를 다른 도메인의 증거로 바꾸지 않는다.

```mermaid
flowchart LR
  A["Domain A<br/>정적 · 단위 · 자산 · 모델"]
  B["Domain B<br/>ARM32 Unicorn / Thumb-2 VM 오라클"]
  C["Domain C<br/>Playwright Chromium 라이브 브라우저"]
  G["qa-gate 오케스트레이터<br/>scripts/qa-gate.mjs"]
  P["물리 모바일 단말<br/>별도 실물 증거 필요"]
  A --> G
  B --> G
  C --> G
  G -.->|"자동 CI 아님 · 대체 불가"| P
```

- **Domain A (정적 / 단위 / 자산 / 모델)**: ESLint·AST 링크·복잡도/아키텍처 래칫, `node --test` 단위 스위트, 추출 자산 스키마·무결성, 결정적 모델 퍼즈([scripts/qa-fuzz.mjs](../scripts/qa-fuzz.mjs)). 스테이지 식별자는 `domain_a_unit_static` 이다.
- **Domain B (ARM32 Unicorn / Thumb-2 VM 오라클)**: 팩 1–4 ARM32 차등 하네스와 팩 5–6 Thumb-2 서브오라클. 순수 CPU/메모리 루틴만 대조하며 GLES2 픽셀 영역은 제외한다. 스테이지 식별자는 `domain_b_arm_diff` 이다.
- **Domain C (Playwright Chromium 라이브 브라우저)**: 실제 Chromium에서 제품 셸을 구동하는 헤드리스 러너([scripts/qa-headless.mjs](../scripts/qa-headless.mjs)). 스테이지 식별자는 `domain_c_browser_live` 이다.
- **물리 모바일 단말 경계 (자동 CI와 별개)**: 실물 Android/iOS의 OpenGL 표시·물리 터치·스피커 PCM 파형은 위 세 도메인으로 **대체할 수 없다**. 게이트 리포트는 이를 `unproven_physical_surfaces`(`physical-android-opengl-1px`, `physical-ios-safari-touch-audio`, `speaker-pcm-waveform`)로 명시한다. 물리 증거 없이 "실물 1px 일치"를 선언하지 않는다. RGB565 및 그 UNORM 변환의 일치는 실제 Android/브라우저 표시 일치가 아니며, 출력 오디오는 호출 순서와 별도로 확인한다.

판정 원칙은 [개발·운영](DEVELOPMENT.md#4-런타임-의미론-및-호스트-적응)의 픽셀·저장 규칙과 함께 적용한다: 같은 입력·상태·렌더 위상·해상도에서 전 프레임을 비교하고, 가까운 프레임 선택·시간 보정(time-warp)·마스크·허용 오차는 쓰지 않는다. 저장이나 상태를 공급한 실행은 시작 조건을 명시하고, 분리된 구간을 전체 연속 플레이로 합산하지 않는다. 실패한 실행을 통과로 덮어쓰지 않으며, 소스·입력·조건이 같고 새 확인 사항이 없는 검사는 반복하지 않는다.

## 2. 티어드 QA 게이트 오케스트레이터

정본 오케스트레이터는 [scripts/qa-gate.mjs](../scripts/qa-gate.mjs)이며, 분류 선언은 [scripts/lib/qa-gate/tiers.json](../scripts/lib/qa-gate/tiers.json), 분류 로직은 [scripts/lib/qa-gate/classifier.mjs](../scripts/lib/qa-gate/classifier.mjs)에 둔다. 인벤토리 조회는 `node scripts/qa-gate.mjs --list` 이며, 미분류 파일이 1개라도 있으면 종료 코드 1로 실패한다(0 unclassified가 계약). 종료 코드는 `0` 통과(allowlist된 known-red는 T1 밖에서 허용), `1` 실패/불완전, `2` 사용법·설정 오류다. 리포트는 `.analysis/qa/qa-gate-<시각>/gate-report.json`에 기록된다.

### 2.1 티어 의미

| 티어 | 의미 | 선택 규칙 |
|---|---|---|
| T0 | 정적 게이트 스테이지 (`qa-static --complexity-strict`, `--changed`/`--pack` 범위 지정 가능) | 테스트 파일 분류가 아닌 별도 정적 스테이지 |
| T1 | 고속 순수 JS 단위 (무음 skip 0건, skip 또는 0-test는 fail-closed) | `native/apk/exclusive`가 아니고 T2 패턴에도 해당하지 않는 파일 |
| T2 | 전체 팩/호스트 단위 (T1 포함) | `slowT2Overrides`, T2 이름 패턴(`-parity-`, `approved`, `route-verify` 등), 또는 호스트 AST·analysis·vm-stamp·vm-modules·skip·browser·spawn·build 콘텐츠 패턴 매칭 |
| T3 | 네이티브 연동 (Python·감사도구) | `python` 팩 → `python-unittest`; `audit-tools` 팩 → `node-test-vm-modules`; native/apk 콘텐츠 패턴 → T3 |
| T4 | 패키징 전용 exclusive (5파일, `--pack` 실행에서 제외) | `tiers.json`의 `exclusive` 목록: `rop6-build`, `rop6-build-profile`, `asset-completeness-rop123`, `rop5-asset-completeness`, `rop6-asset-completeness` |

### 2.2 프리셋과 범위 선택

| 명령 | 프리셋/티어 | 구성 |
|---|---|---|
| `npm run qa:quick` | `quick` | T0(`--changed`, 팩 지정 시 해당 팩 범위) → T1 고속 → Domain C quick 필터(`boot\|remount\|fixture`) |
| `npm run qa:regression` | `regression` | T0 전체 → T2(T1+T2) → `qa-fuzz` → Domain C 전체 + 팩 5/6 레인 |
| `npm run qa:release` | `release` | T0 전체 → T4 전체 → `qa-fuzz` → Domain C 전체(`--require-ending all`) + 팩 5/6 레인 → 트리/자산 무결성 스냅샷 |
| `npm run qa:pack` | `--tier T2` | 전 팩 T1+T2 단위. 단일 팩 선택 시 경로 검증기(route verifier) 추가: 팩 1 `qa-fuzz`, 팩 5 `rop5-route-verify --anchor`, 팩 6 `rop6-route-verify --anchor --probe` |
| `npm run qa:static:changed` | `--tier T0 --changed` | 변경 파일 범위 정적 게이트만 |

`tiers.json`은 팩 규칙(`packRules`), 서브시스템 토큰(`vm/render/ui/minigames/saves/audio/resources/qa`), `exclusive`·`slowT2Overrides` 목록, 콘텐츠 패턴, `routeVerifiers`, 헤드리스 `packLanes`를 선언적으로 라우팅한다. 팩별 헤드리스 레인 예: 팩 1 `pack1-smoke`·`pack1-choice-touch-live`, 팩 2 `pack2-smoke`, 팩 3 `pack3-smoke`, 팩 4 smoke·mobile·audio-options·audio-sfx·controls·event·online·prod, 팩 5 `pack5-cases`·`pack5-mobile`, 팩 6은 `inherit-rop6-gate` 로 rop6 게이트 레인을 상속한다.

범위 플래그: `--pack <1..6>`(반복 가능), `--fast`(T1 전용), `--sub <vm|render|ui|minigames|saves|audio|resources|qa>`, `--shared`, `--native`, `--audit-tools`, `--python`, `--changed [--base <ref>]`, `--jobs/--unit-jobs`(기본 4), `--workers`(기본 4, 헤드리스), `--timeout-scale`, `--no-browser`, `--pages`(빌드된 `dist/` 레인 opt-in), `--fail-fast`, `--no-sweep`, `--out`, `--json`.

## 3. 명령 참조 총람

명령 정의의 정본은 [package.json](../package.json)이다. 아래 표가 그 중 테스트·린트·타입·검증 스크립트 전체를 다룬다.

| 명령 | 용도 |
|---|---|
| `npm test` | `--experimental-vm-modules`로 `tests/unit/*/*.test.js`, `tests/rop-audit-*.test.js`, `tests/rop1-mini-difference-sets.test.mjs`, `tests/minigames-view.test.js`, `tests/native-network-menu.test.js`를 실행한다. 현재 명령은 `npm pkg get scripts.test`로 확인한다. |
| `npm run test:shared` | 공용 플랫폼·인프라 고속 순수 JS 테스트 (T1, `--shared`) |
| `npm run test:pack1:fast` ~ `test:pack6:fast` | 팩 1~6 고속 순수 JS 단위 테스트 (T1, 무음 skip 0건) |
| `npm run test:pack1` ~ `test:pack6` | 팩별 전체 단위 테스트 (T1+T2) |
| `npm run test:native` | T3 네이티브 연동 JS + Python 스위트 (`--native`) |
| `npm run test:audit-tools` | T3 감사 도구 스위트 (`rop-audit-*` + `rop1-mini-difference-sets`, `--experimental-vm-modules`) |
| `npm run test:python` | 전체 Python 테스트 (현재 파일은 `node scripts/qa-gate.mjs --list --python`으로 확인, `python-unittest`) |
| `npm run test:extract` | Python 추출기 테스트 (`tests/python/test_extract_assets.py`, 로컬 APK 필요) |
| `npm run qa:standards` | 코딩 표준 게이트 ([scripts/qa-standards.mjs](../scripts/qa-standards.mjs), [eslint.standards.config.mjs](../eslint.standards.config.mjs)). 기본 `--diff`는 변경 라인만, `--all`은 전체 파일 감사. 음성 카나리 포함 |
| `npm run qa:static` | ESLint + 스트리밍 AST 링크/DAG + 자산 스키마 검사 ([scripts/qa-static.mjs](../scripts/qa-static.mjs)) |
| `npm run qa:static -- --complexity-strict` | 정적 검사 + 복잡도 하향 래칫 (아래 6절). 현재 740파일, 31,996함수, 회귀 0건, 신규 초과 0건 |
| `npm run typecheck` | TypeScript 타입 검사 1 ([tsconfig.check.json](../tsconfig.check.json), `strict: false`, `noImplicitThis`/`alwaysStrict`) |
| `npx tsc -p tsconfig.strict.json --noEmit` | TypeScript 타입 검사 2 ([tsconfig.strict.json](../tsconfig.strict.json), `strict: true`) |
| `npm run check:py-resources` | Python 파일·Unicorn 컨텍스트 매니저 자원 누수 검사 |
| `npm run assets:verify` | 추출 자산 무결성 검증 (APK 불필요) |
| `npm run kb:build` / `kb:query` / `kb:verify` | 6-APK 역공학 참조 KB 빌드·조회·완결성 검증 ([tools/apk-kb/](../tools/apk-kb/)) |
| `npm run qa:fuzz` | 결정적 모델 스트레스/속성 검사 ([scripts/qa-fuzz.mjs](../scripts/qa-fuzz.mjs), 시드 기반 재현 가능) |
| `npm run qa:headless` | Domain C 헤드리스 브라우저 러너 (아래 5절) |
| `npm run qa:quick` / `qa:regression` / `qa:release` / `qa:pack` / `qa:static:changed` | 통합 멀티팩 QA 게이트 프리셋·티어 (위 2절) |
| `npm run diff:pack1` ~ `diff:pack4` | Domain B ARM32 차등 하네스 (아래 4절, `--native-replay`/`--cursor-camera` 등) |
| `npm run rop:audit:verify` | 감사 결과 검증 도구 ([tools/rop-audit/](../tools/rop-audit/)) |

개별 파일 선택 실행 예: `node --test tests/unit/platform/platform-shell-host.test.js`.

## 4. Domain B 차등 하네스

### 4.1 팩 1–4 ARM32 Unicorn 하네스

정본은 [tools/diff-harness/cli.mjs](../tools/diff-harness/cli.mjs)다. 팩 1–4의 `--native-replay`는 Unicorn Python 워커에서 동일한 ARM32 입력을 두 번 실행해 결정성을 검사한다.

```powershell
npm run diff:pack1 -- --cursor-camera
npm run diff:pack1 -- --native-replay
npm run diff:pack4 -- --native-replay --fast-draws
```

- `--cursor-camera` (팩 1 전용): 준비된 커서·카메라 입력에 대해 원본 ARM32와 웹 VM을 독립 실행해 대조한다.
- `--native-replay`: 시드 기반 입력을 ARM32에서 두 번 재생해 스냅샷/복원 포함 결정성을 검사한다 (`--seeds`, `--steps`, `--seed-start`).
- `--canary` / `--probe`: 주입된 1비트 상태·1px 픽셀 결함 탐지와 부트/스냅샷 타이밍 진단. `--fast-draws`는 팩 4 드로우 리스트 전용 속도 모드다.
- 시드 기반 ARM32·웹 비교에는 독립 JS 드라이버가 필요하며 제공되지 않으면 `UNAVAILABLE`(종료 코드 **2**)로 보고한다. `--cursor-camera`가 불완전하면 `INCOMPLETE`(종료 코드 2)다. 이 종료 코드 2는 "미실행(unavailable)"이지 통과가 아니다. `--out <FILE>`에 JSON 리포트/재현자를, `--json`으로 stdout JSON을 쓴다. `--mode strict-original|patched`로 비교 모드를 고른다.

### 4.2 팩 5–6 Thumb-2 VM 서브오라클

팩 5·6은 ARM32 하네스 대신 Thumb-2(`UC_MODE_THUMB`) 서브오라클을 쓴다. GLES2/UI 리프는 스텁 처리되며, 해당 픽셀 영역은 Domain C 헤드리스 브라우저 검증으로 분리한다.

```powershell
node scripts/run-python.mjs tools/diff-harness/pack5_vm_oracle.py --verify
node scripts/run-python.mjs tools/diff-harness/pack6_vm_oracle.py --verify
```

- [tools/diff-harness/pack5_vm_oracle.py](../tools/diff-harness/pack5_vm_oracle.py): `cflScript`/`GameSwitch`/앵커/`cflTagString::CalcArg`를 원본 Thumb-2 ELF(`libmyst.original.arm32`)와 직접 대조. `--probe`는 고속 코어 교차 프로브, `--verify`는 확장 다중 벡터 크로스체크, `--elf`로 ELF 경로 재정의.
- [tools/diff-harness/pack6_vm_oracle.py](../tools/diff-harness/pack6_vm_oracle.py): `cflScriptBase`/QTE 충돌·미니게임 기하·타이머 ITOA·프레임 크기·사운드 볼륨 수식을 JS 포트와 대조. `--probe`/`--verify`/`--elf` 지원.

두 오라클 모두 `elf_arm32_guest.py`의 컨텍스트 매니저를 경유하므로 `npm run check:py-resources`의 자원 위생 검사를 받는다.

## 5. Domain C 헤드리스 브라우저 러너

정본은 [scripts/qa-headless.mjs](../scripts/qa-headless.mjs)다. 실제 `public/` + `src/`를 로컬 서버로 서빙하고, 테스트 픽스처를 `/__qa/` 아래에 노출해 격리된 브라우저 컨텍스트에서 시나리오를 실행한다.

### 5.1 CLI

```powershell
npm run qa:headless -- --list
npm run qa:headless -- --workers 1 --filter series-select-portrait-click
npm run qa:headless -- --workers 4 --filter "boot|remount|fixture"
npm run qa:headless -- --game 2 --require-ending all
```

| 옵션 | 의미 |
|---|---|
| `--list` | 케이스 목록 조회만 수행 (실행 없음). cases 모듈 스키마 오류가 있으면 non-zero 종료 |
| `--workers N` | 병렬 케이스 수, 1–8 (기본 4) |
| `--filter <regex>` | 아래 5.2 주의 참조 |
| `--game N` | 엔딩 뱅크 팩 (1–4, 기본 1, [src/game/registry.js](../src/game/registry.js) 프로파일에서 도출) |
| `--require-ending <ID\|all>` | 커버리지 게이트. 누락 시 `INCOMPLETE` |
| `--base-url URL` | 원격 서버 대상 읽기 전용 스모크 (browser-live 케이스만) |
| `--out DIR` | 리포트 디렉터리 (기본 `.analysis/qa/<run-id>/`) |
| `--case-timeout-ms` / `--default-case-timeout-ms` / `--case-cleanup-ms` | 케이스별 실행·정리 예산 (기본값 선언 케이스 우선, 최소값 강제) |
| `--selftest <media\|evidence>` | 러너 자체 카나리 (미디어 중단 정책 / 엔딩 증거 게이트) |

환경변수: `QA_HEADLESS_CASES=<repo-relative .mjs>`로 레인 소유 cases 모듈을 지정할 수 있고(기본 [tests/headless/cases.mjs](../tests/headless/cases.mjs), `cases` 배열 export 필수), `QA_HEADLESS_CHROME_PATH`로 Chrome/Edge 실행 파일을 지정한다(`PLAYWRIGHT_CHROME_PATH`, `CHROME_PATH` 폴백 지원). 실행에는 실제 Chrome/Edge가 필요하다.

### 5.2 `--filter` 구문 함정 (필수)

`--filter`는 `${c.id} ${c.title} ${c.tags.join(' ')}` 문자열에 매칭된다. 따라서 정확한 ID 교대(alternation) 정규식은 **후행 공백으로 끝나야** 하며 `$`로 끝나면 안 된다.

```powershell
# 올바른 예: ID 뒤 공백이 제목과의 경계를 보장한다
npm run qa:headless -- --filter "^(id1|id2) "
# 잘못된 예: 문자열 끝($)에는 제목이 이어지므로 매칭되지 않는다
npm run qa:headless -- --filter "^(id1|id2)$"
```

### 5.3 산출물 레이아웃과 엔딩 증거

실행 결과는 `.analysis/qa/<run-id>/` 아래에 기록된다.

```
.analysis/qa/<run-id>/
  report.json
  report.md
  artifacts/<case-id>/
    events.jsonl          # 러너 기록 이벤트 스트림 (전체)
    observations.json     # 시작/종료 관찰 요약
    storage.json          # before/end 스토리지 스냅샷 + 출처 메타데이터
    terminal-inspector.txt
    page.png / canvas.png / dom.txt / inspector.txt / error.json / trace.zip  # 실패 시에만
```

- 엔딩 증거 계약: `coverage.endings` 클레임만으로는 증명이 되지 않는다. `endingEvidence` 항목이 러너 관찰 상태(기록된 이벤트 스트림, 실행 전/후 스토리지 스냅샷, 터미널 텍스트)와 교차검증되어야 하며, `seeded/mocked/cheat` 플래그가 있으면 거부된다.
- 패킹된 엔딩 뱅크 불변식: 팩 1–3은 1비트 LSB(`byteIndex = ending >> 3`, `mask = 1 << (ending & 7)`), 팩 4는 2비트 MSB(`byteIndex = ending >> 2`) 레이아웃이며, 클레임된 비트는 `ending`에서 도출할 뿐 호출자 주장을 신뢰하지 않는다. 실행 시작 시 이미 설정된 비트(미리 로드된 언록)는 증명으로 세지 않고, 종료 시 해당 필드가 새로 1이 되어야 한다. 팩별 뱅크 크기·오프셋은 `src/game/registry.js`에서 도출한다.
- [tests/headless/](../tests/headless/)는 **181**개 `.mjs` 모듈(공용 `cases.mjs` 및 팩별 레인 모듈)을 포함한다. 레이어는 `browser-live`/`render-fixture`/`runtime-seam`이며, browser-live PASS + 유효한 엔딩 증거만 실제 브라우저 경로 증거로 셈한다.

## 6. 래칫 & 품질 규칙

### 6.1 복잡도 래칫

`node scripts/qa-static.mjs --complexity-strict` 가 스트리밍 AST 기반 함수별 복잡도를 측정해 하향 래칫으로 판정한다 ([scripts/lib/qa-static-complexity.mjs](../scripts/lib/qa-static-complexity.mjs), 베이스라인 [scripts/complexity-baseline.json](../scripts/complexity-baseline.json)). 현재 **740**파일, **31,996**함수, 회귀 **0**건, 신규 초과 **0**건이다.

| 지표 | 임계값 (`COMPLEXITY_THRESHOLDS`) |
|---|---|
| `ownLoc` | ≤ 120 |
| `maxDepth` | ≤ 4 |
| `cc` (사이클로매틱) | ≤ 25 |
| `cog` (코그니티브) | ≤ 35 |
| `switchCases` | ≤ 15 |
| `ifLadder` | ≤ 5 |
| `ternaryChain` | ≤ 2 |

베이스라인에 등재된 레거시 초과분은 기록된 천장까지만 허용되고, 그 위 회귀 또는 베이스라인 없는 신규 초과는 실패한다. 베이스라인 갱신은 `--update-complexity-baseline`, 아키텍처 베이스라인 갱신은 `--update-arch-baseline` 으로 하되 `--changed`/`--pack` 필터 실행에서는 거부된다.

### 6.2 아키텍처 DAG 베이스라인

[scripts/arch-baseline.json](../scripts/arch-baseline.json) (`qa-static-arch-baseline/1`): `srcFiles: 675`, `packCoreFiles: 168`, `entryRoots: 67`, `reachableModules: 741`, `layerInversions: 0`, `unreachableSrc: 0`. 규칙은 팩 `core/`가 `render/`·`ui/`를 import하지 않는 것과, 모든 `src/**` 모듈이 엔트리 루트 합집합(`src/entry.js`, 팩 6 디코드 워커, `server/`, `scripts/`)에서 정적으로 도달 가능해야 한다는 것이다. 신규 역전(inversion)이나 도달 불가 모듈은 실패한다.

### 6.3 텍스트 파일 위생

추적 텍스트 파일은 UTF-8 without BOM, LF(`\n`) 줄바꿈, `\uFFFD` 0건을 유지한다. 깨진 인코딩이나 CRLF 혼입은 게이트에서 실패로 취급한다.

### 6.4 픽셀 비교 규칙

픽셀은 같은 입력·상태·렌더 위상·해상도에서 전 영역을 정확 비교(full-frame exact)한다. 허용 오차(tolerance), 마스킹, 시간 보정(time-warping), 가까운 프레임 선택은 금지한다. Domain B의 RGB565 프레임버퍼 일치를 Domain C 브라우저 픽셀 증거로, Domain C 결과를 물리 단말 1px 일치로 **대체하지 않는다**. 도메인 간 대체(substitution)는 어떤 경우에도 허용되지 않는다.

## 7. 관련 문서

- 실행·빌드·호스트 계약: [개발·운영](DEVELOPMENT.md)
- 문서 허브와 유지 기준: [문서 허브](README.md)
- 아키텍처 경계: [아키텍처](ARCHITECTURE.md) · 팩 구성: [6팩 총람](PACKS_OVERVIEW.md) · 자산/KB: [자산·KB](EXTRACTED_ASSETS.md)
