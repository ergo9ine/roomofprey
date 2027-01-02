# Room of Prey 통합 검증 · 버그 수정 · 점진 재설계 마스터 플랜

> 팩 1~6의 5종 비시각 차분 검증으로 동작 동등성을 증명하면서, 실포팅 버그를 박멸하고 2-엔진 패밀리 플랫폼 코어 위로 점진 재설계한다.

## 1. 한눈에 보는 전체 로드맵 & 현재 위치

> [!IMPORTANT]
> **실행 순서는 마일스톤(`M0 → M1 → M2 → M3 → M4 → M4.5 → M5 → M6 → M7`) 단일 순서입니다.**
> 기존 문서에 있던 `Phase 1~3`은 별도 작업 순서가 아니라, 5종 검증 도구(§4)의 검사 속도·깊이 분류(`Level 1~3`)였습니다. 해당 도구는 `M0`에서 구축을 마쳤고, 매 마일스톤 검증 게이트마다 반복 실행합니다.

| 순서 | 마일스톤 | 상태 | 대상 | 핵심 내용 |
| --- | --- | --- | --- | --- |
| 1 | **M0** | ✅ 완료 (`c9e94c229`) | 공통 | 5종 비시각 검증 스위트 확정, 자체 테스트·카나리 통과 (`src/` 무변경) |
| 2 | **M1** | ✅ 완료 (`c9e94c229`) | 팩 1~6 | 6팩 기준선 전수 스캔(30/30 실행 완료, `error: 0`), 결함 3분류 확정 (`src/` 무변경) |
| 3 | **M2** | ✅ 완료 (`45dbddbe9`) | 공통 | `Shared→Pack` 48→0건, `src/platform/` strict 포트, `classic`/`myst` 뼈대·`types/*.d.ts`, `qa-gate --parity` 편입 |
| 4 | **M3** | ✅ 완료 (`bf0b4e0f3`) | 팩 1 | 팩 1 0-결함, 선언형 `patch-policy`, `ClassicRenderer` 이관, `renderer.js` Strangler 대체 |
| 5 | **M4** | ✅ 완료 (`75844da7e`) | 팩 2 | 팩 2 0-결함, `ClassicSurfaceRenderer` 승격, 92/92 strict(`ESNext`), 복잡도 27/73→0/0, `scratch`/`.venv-audit` 정리 |
| 6 | **M4.5** | ✅ 완료 (`822dfe99e`) | 팩 3~6 | 팩 3~6 실포팅 버그·검증기 불일치 박멸 → **전 팩 30/30 `ok`, 결함 0건** (`--skip-ui-diff`) |
| 7 | **M5** | 🟡 진행 중 (`M5a`·`M5b`·`M5c`·`M5d-1`·`M5d-2` 완료, 다음 `M5d-3`) | 팩 1~4 | Classic Deep Core 일괄 통합, 팩 1 레거시 흡수, 4계층 + `kebab-case` 개명, 테스트 병합 |
| 8 | **M6** | 예정 | 팩 5~6 | `rop5/6_ui_diff` 분할 진입 게이트 + Myst Deep Core 일괄 통합, 4계층 + `kebab-case` 개명, 테스트 병합 |
| 9 | **M7** | 예정 | 전체 | 비팩 `src/`·`server/`·`scripts/` 0면제, `oxlint`+`acorn` 의존성 최소화, 결함주입 스위트, 문서/테스트 통합, 최종 게이트 |

### 최종 완료(Done) 기준

- [x] `M0`·`M1` 기준선 전수 스캔 완료 (`src/` 무변경·`error: 0`)
- [x] `Shared→Pack` 역방향 의존 48건 → 0건, `src/platform/` strict 포트 완성 (`M2`)
- [x] 전 팩 실포팅 버그 박멸 및 5종 비시각 감사 30/30 `ok`·`defect: 0` (`M3`·`M4`·`M4.5`, `--skip-ui-diff`)
- [ ] 2-엔진 Deep Core Rewrite 완료: Classic(`M5`) · Myst(`M6`) 통합 + 4계층(`domain/application/presentation/adapters`) + 역할 기반 `kebab-case` 파일명
- [ ] 흩어진 인라인 패치 분기를 전 팩 선언형 `patch-policy` / 오버레이 어댑터 경계로 집약 (팩 1 `M3`·팩 2 `M4` 완료, 잔여 `M5`/`M6`)
- [ ] 레포 전체(`src/` + `server/` + `scripts/`) `tsconfig.strict.json`(`ESNext`) 100% + `complexity-baseline.json` `0/0` + `qa-standards --all -- src/ server/ scripts/` `0`건 + 무음 `catch` 0 + 데드 export 0 (`M7`)
- [ ] 교차-파일 10줄 정확 중복률 `1.59%` → `≤ 0.3%` + 팩 내 직접 브라우저 API 우회 0건 + 6팩 결함주입·경쟁상태 스트레스 스위트 `unhandledrejection 0` / `pageerror 0` (`M7`)
- [ ] 초경량 의존성 트리(`oxlint` + `acorn` 경량 AST 워커, `node_modules` `106 → ~15`개, `pyproject.toml` `audit-raster` 동기화) + 구형 문서 34개/미참조 스크립트 정리 + 파편 테스트 `532 → ~80~100`개 고응집 병합 (`M7`)
- [ ] §6 최종 완료 게이트 전부 통과 (`M7`)

### 범위 제외 및 영구 보호 대상

- **범위 제외 (별도 후속 프로젝트)**: 무손실 WebP 전환(팩 5~6 `ftt\0` LZMA 아틀라스 포함)과 오디오 포맷 전환은 본 플랜에서 제외한다.
- **영구 보호 픽스처 2종 (변경 금지)**:
  - `tests/fixtures/rop4-save/layout.json`
  - `tools/rop-audit/rop1-cpu-render-harness.mjs`

---

## 2. 마일스톤 상세 계획 (실행 순서: M0 → M7)

모든 마일스톤은 끝에 **「전체 검증 게이트 통과 후 자동 커밋·푸시 체크포인트」**를 갖는다(§3.3).

### M0 — 5종 비시각 스위트 확정 + 카나리 + 기존 게이트 (`c9e94c229`)

- [x] 5종 방법(① 정적 Diff · ② Lockstep · ③ 불변식 · ④ Catch 탐침 · ⑤ 연속성)의 도구·CLI·보고서 스키마(`parity-audit-v1`) 확정
- [x] 블랙박스 자체 테스트 `tests/unit/parity-suite/parity-suite-self.test.js` 확정·통과
- [x] 5종 카나리 실행(알려진 결함 탐지 확인) 및 기존 게이트 기준선 측정
- [x] `M0`·`M1` 동안 `src/` 무변경 원칙 준수
- [x] 전체 검증 게이트 통과 후 커밋·푸시 완료 (`c9e94c229`)

### M1 — 팩 1~6 기준선 전수 스캔 및 결함 지도 확정 (`c9e94c229`)

- [x] 팩 1~6 순서로 5종 전부 실행 (`run-pack-audit.mjs --pack all --out-root .analysis/parity-audit`, `pack5_vm_fuzz.py`/`pack6_vm_fuzz.py` 포함)
- [x] 30/30 메서드 완료, `error: 0`, `blocked: 0`, `src/` 무변경 확인
- [x] 모든 발견을 3분류(실포팅 버그 / 미선언 `patched` 차이 / `triage`)로 확정 (§5 참조)
- [x] 전체 검증 게이트 통과 후 커밋·푸시 완료 (`c9e94c229`)

### M2 — 공유 경계 4대 선행 리팩터링 (`45dbddbe9`)

- [x] `Shared→Pack` 역방향 의존 48건 → 0건 (`src/platform/contracts/patch-policy.js`, `patch-overlays.js`, `qa-static-arch` `layerInversions: 0` 영구 래칫)
- [x] `src/platform/` 전체 `// @ts-check` + `tsconfig.strict.json` 100% (0 오류)
- [x] `src/platform/classic/` · `src/platform/myst/` 코어 뼈대 및 `types/platform-core.d.ts` 수립
- [x] 5종 스위트를 `qa-gate.mjs --parity` 및 `regression`/`release` `parity-canary` 스테이지로 편입
- [x] 전체 검증 게이트 통과 후 커밋·푸시 완료 (`45dbddbe9`)

### M3 — 팩 1 완결 (`classic` 이관 + 렌더 코어 Strangler, `bf0b4e0f3`)

- [x] `pack1-js-driver.mjs` 타이틀 센티널(`mapToLoad`, `ledgers: null`) 정리 → 5/5 `MATCH`
- [x] 팩 1 선언형 `src/packs/rop1/core/patches/host-policy.js`(11도메인) 집약 및 `src/storage/saves.js:239` `/* expected: */` 명시
- [x] `scene-plan.js` · `classic-renderer.js`를 `src/platform/classic/`로 승격 (`Rop1Renderer extends ClassicRenderer`)
- [x] `src/render/renderer.js`·고아 `src/render/native-mask.js` Strangler 대체 및 `complexity-baseline.json` `209/454 → 207/452`
- [x] `rop1-m3-classic-core.test.js` 신설 및 충돌 화이트박스 핀 교체, 팩 1 39파일 `tsconfig.strict.json` 100% + 5종 감사 5/5 `ok`
- [x] 전체 검증 게이트 통과 후 커밋·푸시 완료 (`bf0b4e0f3`)

### M4 — 팩 2 완결 (`classic` 이관, `75844da7e`)

- [x] `pack2-js-driver.mjs`(`GameInfo_Render`/`OPTION_DEFAULTS`/`NATIVE_INIT_RANK_TIME_MS`/타이틀 `ledgers: null`) → 5/5 `MATCH`
- [x] `continuity-monitor.mjs`(`preserveDrawingBuffer: true` + 활성 프레젠테이션 캔버스 샘플링) · `frame-continuity-runner.mjs`(`waitForFirstPaintedFrame`) 보강 → 팩 1·2 `continuity ok`
- [x] `src/packs/rop2/core/patches/host-policy.js`(10도메인 `ROP2-B01..ROP2-B26`) 집약
- [x] `ClassicFb565` 확장, `createClassicFb565ContextShimFor`, `createClassicLatchedFbPresenter`, `ClassicSurfaceRenderer` 승격 및 `Rop2Fb565`/`Rop2Renderer` 이관
- [x] `rop2-m4-classic-core.test.js` 신설, 9개 화이트박스 테스트 Strangler 교체, 깨진 `tests/rop-audit-normal-source-epoch.test.js` · `scratch/`(6.9 GB) · `.venv-audit/`(151 MB) 삭제, `.venv` 우선 탐색 5개 파일 통일
- [x] 팩 2 92/92파일 `tsconfig.strict.json`(`ESNext` 상향, 200항목) + `tsconfig.check.json`(246항목) 0오류, 복잡도 면제 27/73 → **0/0**(`complexity-baseline.json` `207/452 → 180/379`), 5종 감사 5/5 `ok`
- [x] 전체 검증 게이트 통과 후 자동 커밋·푸시 완료 (`75844da7e`)

### M4.5 — 전 팩 실포팅 버그 선박멸 (팩 3~6 30/30 `ok`, 결함 0건)

- [x] **팩 3**: `pack3-js-driver.mjs` 타이틀 초기값(`mapId: 0`, `useData: [0,0,0,0]`, 타이틀 `ledgers: null`) → 5/5 `MATCH`; `frame-continuity-runner.mjs` 부트 스플래시(`gameinfo`/`ealogo`) 종료 대기 → `continuity ok (0/0/0)`
- [x] **팩 4**: `pack4-js-driver.mjs`(`rngSeedWord` `CLOCK_BASE_MS >>> 0`, `visual: null`, 타이틀 `ledgers: null`) + `comparator.mjs` semantic `visual` null-guard → 5/5 `MATCH`; `src/packs/rop4/core/save.js` 비예외 `validateCheckpointShape` 추출 → `catch-probe ok (0/0/0)`; `frame-continuity-runner.mjs` `TitleFrame` 공포 깜빡임 스플래시(시퀀스 `def 2114`) 통과 후 `MenuFrame` 진입 대기 → `continuity ok (0/0/0)`
- [x] **팩 5**: `src/packs/rop5/core/vm.js` `switchSetTutorialSwitch` (`@0x11a6e4`) 및 `switchSetSwitchSelectCur` (`@0x11b138`) 원본 raw `s8(val)` 전달 수정 → `lockstep ok (0/0/0)`, `pack5_vm_fuzz.py --canary` 4/4 PASS; `frame-continuity-runner.mjs` `LogoState` 종료 대기 → `continuity ok (0/1/0)`
- [x] **팩 6**: `pack6_vm_oracle.py` `_leaf` 4인자 훅 수정, `src/packs/rop6/core/vm.js` `numericOperate` op `34(&)`/`35(|)` 추가, `src/packs/rop6/core/save.js` `getCosData`/`getRealCosDataForNetwork` `third !== 0 && third !== 1 → 0` 및 `setChallengeGrade` `grade & 3` 수정, `src/packs/rop6/core/timer.js` `setCheckPoint(0)` 허용, `pack6_vm_fuzz.py` OOB 경계(`timer 0..2`, `costume slot 0/1/-1`, `bits2 0..199`, `challenge 0..98`, `timer sec >= 1`) 정리 → 15×40 퍼징 **600/600 일치**, 카나리 4/4, 오라클 174/174, `lockstep ok (0/0/0)`
- [x] 전 팩 `run-pack-audit.mjs --pack all --skip-ui-diff` **30/30 `ok`, 결함 0건, 오류 0건** + 회귀 테스트 추가 (`platform-native.test.js`, `rop6-core-p6.test.js`)
- [x] 전체 검증 게이트 통과 후 자동 커밋·푸시 체크포인트 (결정 12)

### M5 — Classic Deep Core Rewrite (팩 1~4 일괄 통합) 🟡 진행 중 (`M5a`·`M5b`·`M5c`·`M5d-1`·`M5d-2` 완료)

- [x] **`M5a` 완료 (`191da2453`)**: `src/platform/primitives/{int-math,async-guard}.js`, `ClassicFb565`/`ClassicSurfaceRenderer`/`ClassicHostKernel` 승격, `scripts/lib/qa-static-arch.mjs` 4계층 DAG 래칫(역전 `0/0`, 도달불가 `0/0`), `src/platform/` 복잡도 `3/3 → 0/0`, **팩 3(`rop3`) 105/105파일 `tsconfig.strict.json` 0오류 + 복잡도 `32/76 → 0/0` + 선언형 `patches/{host-policy,index}.js`**, `complexity-baseline.json` `180/379 → 145/300` (`qa-static legacy-over 279 → 209`), 신규 테스트(`platform-m5-classic-core.test.js` 11/11, `rop3-m5-classic-core.test.js` 5/5), 팩 1~3 5종 감사 5/5 `ok`, `rop3` 2,463/2,463 통과
- [x] **`M5b` 완료 (`3f3de0b61`)**: **팩 4(`rop4`) 172/172파일(170 기존 + 신규 `patches/{host-policy,index}.js`) `tsconfig.strict.json` 0오류 (479/524 include) + 복잡도 `38/61 → 0/0`**, `Rop4Fb565`/`Rop4Renderer` Classic 코어 승격, 선언형 `ROP4_HOST_PATCH_CATALOG`(46키 전량), `complexity-baseline.json` `145/300 → 107/239` (`qa-static legacy-over 209 → 155`), `rop4-m5-classic-core.test.js` 5/5, 팩 4·3 5종 감사 5/5 `ok`, `rop4` 4,168/4,168 통과 (`H4: op60` 프레임-21 비결정성 `waitFor` 정리 포함)
- [x] **`M5c` 완료**: 레거시 71건 이동·삭제(`src/minigames/`·`src/render/`·`src/render/anchors.js`·`src/storage/saves.js`·`src/platform/classic/minigame-fb565.js` 소멸, Classic 공용 13모듈 승격, `rop1` 전용 56모듈 흡수, `src/game/`·`src/ui/` 공용 런처/쉘만 유지, `ROP1_MINIGAME_IDS` 공유로 `===` 유지, `vm.js` `./patches/index.js` 자동 등록, 선행 슬래시 `'/src/...'` URL 74건 재작성), **78/78파일 `tsconfig.strict.json`(556 include)/`tsconfig.check.json`(599 include) 0오류 + 복잡도 `22/35 → 0/0`(`complexity-baseline.json` `107/239 → 85/204`, `qa-static legacy-over 155 → 120`, 역전 `0/0`, 도달불가 `0/0`)**, `qa-standards --diff` 0건, `check_py_resources.py` 0건, `rop1-m5c-legacy-absorption.test.js` 신설, `rop1-browser-p1..p7` **195/195** 통과, 팩 1~6 `--fast` + `--parity` 7/7 통과, 팩 1~4 5종 감사 **5/5 `ok`·결함 0건**, 단독 `--shared` **272/272**, 플랫폼 스위트 **166/166**, `build.mjs` 통과(26,882파일)
- [x] **`M5d-1` 완료**: 464개 Classic 팩 파일(`rop1..4`)을 **4계층 Clean Architecture**(`domain/` ← `application/` & `presentation/` ← `adapters/`, 팩 루트 `index.js`·`descriptor.js`만 유지)로 전면 재편 + 융합 파일명 55건 역할 기반 `kebab-case` 개명 (1회 이동+개명, 789파일 재작성, 보호 픽스처 2종 무변경, `fb565-factory.js` nearest-presenter 포트 승격, `tiers.json` `hostAstContentPatterns` 동기화 및 `vm-stamp.json` 재스탬프), **`PACK_LAYER_RULES` 4계층 DAG 래칫 전면 가동(`layerInversions 0/0`, `unreachableSrc 0/0`)**, Classic 플랫폼 + 팩 1~4 최상위 가변 `let` 싱글턴 **15 → 0** (`ActiveLaneRegistry`, `SteamMotionTracker`, `Symbol('choice-mount')`, `MenuOwnerSequence`, `Rop2CadenceController`, `encodeCp949` 통합, `Rop4NativeFontStore`, `OVERLAY_SCRATCH_POOL`, `TABLE4_CACHE`), `platform-m5d1-four-layer.test.js` 신설(5/5), `tsconfig.strict.json`/`tsconfig.check.json` 0오류, `qa-static --complexity-strict` PASS(`files 1745, findings 0`, 복잡도 `120/0/0`), `check_py_resources.py` 0건, 7-way `qa-gate --pack 1..6 --fast`+`--parity` 7/7 PASS, `rop1-browser-p1..p7` **195/195** PASS, 팩 1~4 5종 감사 4/4 **5/5 `ok`·결함 0건**, `--shared` **259/259** PASS, `platform-native` **43/43** PASS, `build.mjs` PASS(26,882파일)
- [x] **`M5d-2` 완료**: `src/platform/classic/`(6) + `rop1`(32) + `rop2`(28) 로직 갓-파일 **66건**을 **526개** 서브디렉터리-퍼사드 모듈(`≤ 800 LOC`)로 분할, `rop2` 혼재 접두사 export 13건 정규화(`Rop2*`/`rop2*`), `max-params` 12건 수정, 데드 export 72건 unexport·14건 삭제, `#private`·`PackError`·`AbortController`·`ESNext` 적용, `PERF-17` 워밍업 보정(`8 → 40`, 예산 `<= 1.50 ms` 유지) 및 `rop1-core-fast-p1.test.js` `readRop1HostFile` import 호이스팅, `platform-m5d2-classic-decomposition.test.js` 신설(4/4, `tiers.json` 반영), `tsconfig.strict.json`(1,082)/`tsconfig.check.json`(1,125) 0오류, `qa-static --complexity-strict` PASS(`files 2272, findings 0`, 복잡도 `120/0/0`, 역전 `0/0`, 도달불가 `0/0`), `qa-standards --all -- src/platform/classic src/packs/rop1 src/packs/rop2` PASS(`734 files, findings 0`), `check_py_resources.py` 0건, 7-way `qa-gate --pack 1..6 --fast`+`--parity` 7/7 PASS, `rop1-core-fast-p1` **95/95** PASS, `rop1-browser-p1..p7` **195/195** PASS, 팩 1~4 5종 감사 4/4 **5/5 `ok`·결함 0건**, `--shared` **259/259** PASS, `platform-native` **43/43** PASS, `platform-m5d1/2` 계약 **9/9** PASS, `build.mjs` PASS(26,882파일)
- [ ] **`M5d-3` (⏭ 다음 단계)**: `rop3` + `rop4` 갓-파일(`≤ 600~800 LOC`) 분할, `ESNext`, `PackError`, `AbortController`, 데드 export 정리
- [ ] **`M5e`**: 팩 1~4 파편 테스트를 도메인별 고응집 스위트(`225 → ~30~36개`)로 병합(`tiers.json` 동기화) 및 잔여 화이트박스 Strangler 폐기 + 전체 M5 게이트
- [ ] Classic 전 영역 `tsconfig.strict.json` 100% + 복잡도 면제 0 + `qa-standards --all` 0 + 5종 스위트 0-결함
- [ ] 전체 검증 게이트 통과 후 자동 커밋·푸시 체크포인트 (결정 12)

### M6 — Myst Deep Core Rewrite (팩 5~6 일괄 통합 + 분할 UI Diff 게이트)

- [ ] 900초 초과 `rop5_ui_diff.mjs` / `rop6_ui_diff.mjs`를 화면·폼 단위로 분할해 Myst 진입 게이트로 편입·0-결함 확인
- [ ] CFL Form Tree · Tree Painter · Script/VM 커널 · Save Archive · FTT 로더 · Audio/Net/Router를 `src/platform/myst/` 단일 구현으로 합병(에셋 포맷 전환 보류 유지)
- [ ] `ensurePlaying`/`setHidden`/`wireKeypress`/`isReleaseIn`/`syncSpriteClips` 등 Myst 폼 보일러플레이트 중복(2,269줄+) 단일화
- [ ] `domain/` ← `application/` & `presentation/` ← `adapters/` 4계층 재편 + 역할 기반 `kebab-case` 파일명 통일(1회 이동+개명)
- [ ] 갓-파일 분할, DI, `#private`/ESNext, `PackError`, `AbortController`/`async-guard`, 혼재 접두사·데드 export·`@param {any}` 압축
- [ ] 팩 5~6 파편 테스트를 도메인별 고응집 스위트(`~6~10개/팩`)로 병합 및 잔여 화이트박스 Strangler 폐기
- [ ] Myst 전 영역 `tsconfig.strict.json` 100% + 복잡도 면제 0 + `qa-standards --all` 0 + 5종 스위트 0-결함
- [ ] 전체 검증 게이트 통과 후 자동 커밋·푸시 체크포인트 (결정 12)

### M7 — 비팩 `src/`·`server/`·`scripts/` 완결 + 초경량화 + 최종 통합 게이트

- [ ] 비팩 `src/` + `server/` + `scripts/`(56파일/106함수 포함) 전량 `tsconfig.strict.json` 100% + `scripts/complexity-baseline.json` **`0파일 / 0함수`** 완전 소멸 + `qa-standards --all -- src/ server/ scripts/` **0건**
- [ ] `createPackLauncher` · `AssetRepository`(in-flight 중복제거) · `StorageRepository` 단일화, `scripts/lib/` CLI · `util.parseArgs` 통합, 교차-파일 10줄 정확 중복률 **`≤ 0.3%`** 달성
- [ ] **`oxlint` + 경량 `acorn` AST 워커**로 `eslint`·`globals`·`espree`·`eslint-scope` 대체(`node_modules` `106 → ~15`개), `pyproject.toml` `audit-raster` 그룹 동기화
- [ ] 6팩 자동 결함주입·경쟁상태 스트레스 스위트(`tools/parity-suite/` + `qa-gate`, `unhandledrejection 0` / `pageerror 0`) 및 `qa-static` 영구 래칫(API 우회 0, 중복률 `≤ 0.3%`, 데드 export 0, 파일명 `kebab-case`) 편입
- [ ] 구형 완료 감사·계획 문서 34개 삭제 + 핵심 현행 문서 8~10개 최신화 + 미참조 스크립트/패치 정리 + 최상위 `rop-audit-*.test.js` 55개 포함 전체 테스트 **`532 → ~80~100개`** 고응집 스위트 통합
- [ ] §6 최종 완료 게이트 전부 통과
- [ ] 전체 검증 게이트 통과 후 자동 커밋·푸시 체크포인트 (결정 12)

---

## 3. 확정된 설계 원칙 & 운영 정책

### 3.1 목표 아키텍처 (2-엔진 패밀리 플랫폼 코어)

| 계층 | 경로 | 역할 |
| --- | --- | --- |
| 플랫폼 공통 코어 | `src/platform/` | 공통 포트(port)·런타임·계약, `strict-original`/`patched` 해석 경계 |
| Classic 엔진 코어 | `src/platform/classic/` | 팩 1~4의 Classic 패밀리 코어 (`M3`·`M4` 부분 이관 → `M5` 통합 완료) |
| Myst 엔진 코어 | `src/platform/myst/` | 팩 5~6의 Myst 패밀리 코어 (`M6` 통합 완료) |
| 타입 경계 | `types/*.d.ts`, `tsconfig.strict.json` | `JS + // @ts-check`(`ESNext`), 무빌드 raw ESM 및 Node 테스트 호환 유지 |

### 3.2 14대 아키텍처·품질 기준 (`/grill-me` 합의)

| # | 기준 | 확정 내용 (기준선 → 목표) |
| --- | --- | --- |
| 1 | 레포 전체 Strict & 면제 0 | `src/`+`server/`+`scripts/` `tsconfig.strict.json` 100%, `complexity-baseline.json` `0/0`, `qa-standards --all` `0`건, 무음 `catch` 0, `Shared→Pack` 0 |
| 2 | 2-엔진 Deep Core Rewrite | Classic(`ClassicSessionVM`·`ClassicSurfaceRenderer`·`ClassicHostKernel` + 팩 1 레거시 흡수), Myst(CFL Form/Tree/Script/VM/Save/FTT/Audio/Net/Router 통합) |
| 3 | 전면 블랙박스 Strangler | 5종 블랙박스 스위트 + 동작 테스트로 동등성 증명 시 `readFileSync` 소스핀·AST·`vm-hash` 스탬프 테스트 즉시 폐기·교체 (보호 픽스처 2종만 유지) |
| 4 | 전 팩 버그 선박멸 + 대형 UI Diff | `M4.5` 전 팩 30/30 `ok` 선행 달성 완료; 900초 초과 `rop5/6_ui_diff`는 화면/폼 단위 분할 후 `M6` 진입 게이트 편입 |
| 5 | 5대 중복 클러스터 SRP 통합 | `primitives/{int-math,geometry,errors,async-guard}`, `createPackLauncher`·`AssetRepository`·`StorageRepository`, Classic/Myst 코어, `scripts/lib/` → 10줄 정확 중복률 `1.59%` → `≤ 0.3%` |
| 6 | 4계층 모듈형 모놀리스 | 전 팩·패밀리 코어를 `domain/` ← `application/` & `presentation/` ← `adapters/`로 재편(역전 0), 갓-파일 `≤ 600~800 LOC` 분할, `c.state.*` → 명시적 DI, 모듈 가변 `let` 싱글턴 `42→0` |
| 7 | `ESNext` & `#private` | `tsconfig` `target`/`lib: ESNext`(`M4` 완료), 최신 내장 API(`Object.hasOwn`, `structuredClone`, `.at()`, `.toSorted/.toReversed/.with()`, `Object.groupBy`, `Promise.withResolvers`, `AbortSignal.timeout/any`, `util.parseArgs`, `fs.readdir({ recursive })` 등; `png565.js` 동기 핫패스 유지), Deep Core `#private` 캡슐화 |
| 8 | 역할 기반 `kebab-case` 파일명 | `src/`·`server/`·`scripts/` 전량을 `kebab-case` + 계층 접미사(`*-vm`, `*-state`, `*-rules`, `*-policy`, `*-evaluator`, `*-service`, `*-planner`, `*-painter`, `*-adapter`, `*-controller`, `*-form`, `*-loader`)로 통일 (`M5`/`M6`/`M7` 4계층 이동과 동시 1회 수행) |
| 9 | 런타임 신뢰성·경쟁상태 방어 | `AbortController` + `AbortSignal.any/timeout`, `src/platform/primitives/async-guard.js`, 정적 신뢰성 규칙, 6팩 결함주입·스트레스 스위트 (`unhandledrejection 0` / `pageerror 0`) |
| 10 | 코딩 컨벤션 & 에러 통일 | 혼재 접두사 `463건` → `RopN*`/`ropN*`/`Classic*`/`Myst*`, 비-Error `throw`·문자열 에러 매칭 제거, 도메인/포트/I/O 오류 `PackError` 통일(순수 인자 가드는 `TypeError`/`RangeError`), 클래스 멤버 순서 통일 |
| 11 | 초경량 의존성 트리 | 프로덕션 0-의존성 유지, `M7`에서 `eslint` 계통(~90 전이 패키지)을 `oxlint` + 경량 `acorn` AST 워커로 대체(`106 → ~15`), `pyproject.toml` `audit-raster` 동기화 |
| 12 | 데드 코드 0화 | 미참조 export/함수/메서드(`2,413건` 기준선)·미사용 표현식·도달 불가 분기 즉각 삭제 + `qa-static`/`oxlint` 영구 래칫 |
| 13 | 간결화 & 표현력 있는 타입 | 대형 `switch`·`else-if` → 선언형 룩업/디스패치 테이블, `?.`/`??`/early-return, `@param {any}`(`11,772건`) → `types/*.d.ts` 도메인 타입 압축 |
| 14 | 저장소 위생 & 테스트 병합 | 구형 문서 34개 삭제(핵심 8~10개 유지), 미참조 스크립트/`scratch/`(정리 완료)/`.venv-audit/`(정리 완료) 삭제, 파편 테스트 `532 → ~80~100개` 병합 |

### 3.3 핵심 운영 정책

- **이중 모드 패치 정책**: `strict-original`(원본 충실)과 `patched`(의도적 차이)를 유지하며, 인라인 분기는 팩별 선언형 `patch-policy` / 오버레이 어댑터 경계로 집약한다.
- **결함 3분류**: ① 실포팅 버그 → 100% 수정, ② 의도된 `patched` 차이 → `patch-policy`/`patch-catalog` 명시 선언으로 0-diff화, ③ 동작 무관 미세 차이 → `triage` 기록 후 재설계 시 정리.
- **자동 커밋·푸시 정책 (결정 12)**: 마일스톤의 전체 검증 게이트를 100% 통과하면 `-c user.name="9ine" -c user.email="ergo9ine@gmail.com"`으로 자동 커밋·푸시한다.
- **상시 워커 폴백·재시도 정책**: 기본 `muse`(한도 8) → `muse` 한도(402/429) 도달 시 `opencode`(한도 8, `--pool opencode`, `--no-fail-fast`)로 자동 전환 → `opencode` 429 도달 시 **`schedule` 타이머로 +30초 선형 백오프(`30s`, `60s`, `90s`…)** 후 실패·건너뛴 잡만 재시도.

---

## 4. 5종 비시각 차분 검증 도구 레퍼런스 (매 마일스톤 반복 실행)

> 아래 5종 도구는 `M0`에서 완성된 상설 검증 인프라입니다. 별도 실행 단계가 아니며, 마일스톤 검증 시 통합 오케스트레이터(`run-pack-audit.mjs`)로 함께 실행합니다.

| 방법 | 검사 깊이 | 잡아내는 결함 | 도구 파일 경로 | CLI 명령 |
| --- | --- | --- | --- | --- |
| ① 정적 구조 Diff | Level 1 (빠른 수확) | 누락·추가 심볼·opcode 드리프트·에셋 누락 | `tools/parity-suite/static-structural-diff.mjs` | `node tools/parity-suite/static-structural-diff.mjs --pack <1..6\|all>` |
| ③ 도메인 불변식 & 퍼저 | Level 1 (빠른 수확) | 도메인 규칙 위반, 상태 불변식 붕괴, save/load 왕복·손상 입력 | `tools/parity-suite/domain-invariants.mjs` | `node tools/parity-suite/domain-invariants.mjs --pack <1..6\|all> --mode both` |
| ④ Silent `catch` 탐침 | Level 1 (빠른 수확) | 조용히 삼켜지는 예외(silent catch) 탐지 | `tools/parity-suite/run-catch-probe.mjs` (+ `catch-probe-{loader,transform,browser}.mjs`) | `node tools/parity-suite/run-catch-probe.mjs --pack <1..6\|all> --mode both` |
| ⑤ 연속성 모니터 | Level 2 (시계열) | A-B-A 깜빡임, 카메라 진동, 빈 프레임, 아트 드롭, 캔버스 리사이즈 | `tools/parity-suite/frame-continuity-runner.mjs` | `node tools/parity-suite/frame-continuity-runner.mjs --pack <1..6\|all>` |
| ② Lockstep 차분 퍼징 | Level 3 (심층) | ARM32/Thumb-2 vs JS VM·상태·채널 의미 불일치 | `tools/parity-suite/lockstep-runner.mjs`, `tools/diff-harness/{cli,comparator,patch-catalog}.mjs`, `drivers/pack{1..4}-js-driver.mjs`, `pack{5,6}_vm_fuzz.py` | `node tools/parity-suite/lockstep-runner.mjs --pack <1..6\|all> [--skip-ui-diff]` |

**통합 오케스트레이터** (`M6`에서 `rop5/6_ui_diff` 분할 편입 전까지 `--skip-ui-diff` 사용):
```bash
node tools/parity-suite/run-pack-audit.mjs --pack all --skip-ui-diff --out-root .analysis/parity-audit
```

**공통 기반 모듈 (`tools/parity-suite/lib/*` & 자체 테스트)**:
- `report-schema.mjs` (`parity-audit-v1` JSON/Markdown), `browser-harness.mjs` (Playwright 실행), `continuity-core.mjs` / `continuity-monitor.mjs` (⑤ 분석·모니터), `kb-extractors.mjs` (① KB-vs-JS 비교), `invariants-pack{12,34,56}.mjs` / `browser-ui-invariants.mjs` (③), `tests/unit/parity-suite/parity-suite-self.test.js` (자체 테스트).

---

## 5. 팩별 5종 검증 현황 & 결함 해결 이력

### 5.1 최신 감사 매트릭스 (`M4.5` 완료, `--skip-ui-diff`, 30/30 `ok`, 결함 0건)

셀 표기는 `.analysis/parity-audit/SUMMARY.md` 기준 `defect/warning/triage · status`다.

| 팩 | ① 정적 Diff | ② Lockstep | ③ 불변식 | ④ Catch 탐침 | ⑤ 연속성 | 완료 마일스톤 |
| --- | --- | --- | --- | --- | --- | --- |
| 팩 1 | `0/0/11 · ok` | `0/0/0 · ok` | `0/0/0 · ok` | `0/0/0 · ok` | `0/1/0 · ok` | `M3` |
| 팩 2 | `0/0/11 · ok` | `0/0/0 · ok` | `0/0/0 · ok` | `0/0/0 · ok` | `0/1/0 · ok` | `M4` |
| 팩 3 | `0/0/11 · ok` | `0/0/0 · ok` | `0/0/0 · ok` | `0/0/0 · ok` | `0/0/0 · ok` | `M4.5` |
| 팩 4 | `0/0/11 · ok` | `0/0/0 · ok` | `0/0/0 · ok` | `0/0/0 · ok` | `0/0/0 · ok` | `M4.5` |
| 팩 5 | `0/0/12 · ok` | `0/0/0 · ok` | `0/0/0 · ok` | `0/0/0 · ok` | `0/1/0 · ok` | `M4.5` |
| 팩 6 | `0/1/15 · ok` | `0/0/0 · ok` | `0/0/0 · ok` | `0/0/0 · ok` | `0/1/0 · ok` | `M4.5` |

### 5.2 해결된 결함 요약 (`M3` ~ `M4.5`)

- **실포팅 버그 수정 완료**:
  - **Pack 5 `gs_tuto` / `gs_select`** (`src/packs/rop5/core/vm.js`): Thumb-2 `SetTutorialSwitch @0x11a6e4`·`SetSwitchSelectCur @0x11b138`는 raw `s8(val)`을 `SetBitSwitch`에 전달(1일 때만 set, 그 외 clear)하고 `curTutorial`/`bef`·sibling clear 조건이 원본과 일치하도록 수정.
  - **Pack 6 `numericOperate` op `34`/`35`** (`src/packs/rop6/core/vm.js`): 누락된 `case 34` (`A & B`)·`case 35` (`A | B`) 추가.
  - **Pack 6 `costume` `third !== 0 && third !== 1`** (`src/packs/rop6/core/save.js`): `GetCosData @0x1a2cae`·`GetRealCosDataForNetwork @0x1a2cf2`가 `0`을 반환하도록 수정.
  - **Pack 6 `setChallengeGrade`** (`src/packs/rop6/core/save.js`): `SetChallengeGrade @0x1a1a84`에 맞춰 `grade & 3` 마스킹 저장으로 수정.
  - **Pack 6 `setCheckPoint(0)`** (`src/packs/rop6/core/timer.js`): `sec === 0`일 때 `ms: 0`으로 정상 arming되도록 수정.
- **검증 하네스·가드·스플래시 대기 수정 완료**:
  - **Pack 1~4 `lockstep` 드라이버/비교기**: 타이틀 초기 `.bss` 센티널·`rngSeedWord`(`CLOCK_BASE_MS >>> 0`)·`ledgers: null`·`visual: null`(pure-Node) 및 `comparator.mjs` semantic `visual` null-guard 정렬 (`M3`·`M4`·`M4.5`).
  - **Pack 4 `catch-probe`**: `src/packs/rop4/core/save.js` `peekRoP4Slot`의 손상 세이브 검증을 비예외 `validateCheckpointShape`로 분리해 삼킴 경고 2건 제거 (`M4.5`).
  - **Pack 1~5 `continuity`**: `preserveDrawingBuffer: true`·활성 프레젠테이션 캔버스·`waitForFirstPaintedFrame`(`M4`) + 팩 3/4/5 부트 스플래시·`TitleFrame`(원본 `def 2114` 형광등 깜빡임 연출) 종료 후 `MenuFrame` 진입 대기(`M4.5`).
  - **Pack 6 오라클·퍼저**: `pack6_vm_oracle.py` `_leaf` 4인자 훅 수정, `pack6_vm_fuzz.py` C++ 경계 외 UB(`timer 0..2`, `costume slot 0/1/-1`, `bits2 0..199`, `challenge 0..98`, `timer sec >= 1`) 제거 (`M4.5`).
  - **Pack 1 `catch-probe`**: `src/storage/saves.js:239` `JSON.parse` 가드 `/* expected: */` 명시 (`M3`).
- **비결함 참고 항목 (triage / warning / 이연)**:
  - `pack5/static-diff.json`: ops 140–146 QTE 명칭 드리프트 11건 (`namingDivergences`, 주소/너비 일치, 결함 0).
  - `pack6/static-diff.json`: `public/assets6/banners/` 웹 배너 6개 추가에 따른 `asset-count-mismatch` 경고 1건 (KB 누락 0).
  - `pack5/continuity.json` · `pack6/continuity.json` · `pack1/2/continuity.json`: 초기 `canvas-resize` 경고 1건 (결함 0).
  - `pack5` `numericOperate(4, a, 0)`: ARM `*out = 1` 후 `__aeabi_idiv(a, 0)` UB (Python stub 0 vs 의도된 `{ v: 1, s: 0 }`, `tests/unit/rop5/rop5-native-p5.test.js:601` 고정).
  - `rop5_ui_diff.mjs` / `rop6_ui_diff.mjs`: 900초 초과로 `M6`에서 화면·폼 단위 분할 편입.
  - `symbol-triage-cluster`: 총 71건 (11+11+11+11+12+15) 감사 우선순위 큐.

---

## 6. 최종 완료 게이트 (`M7` 검증 명령)

- [ ] `npm run qa:static -- --complexity-strict` (`findings: 0`, `complexity-baseline.json` `0/0`, `Shared→Pack` `0`, 4계층 역전 `0`, 직접 API 우회 `0`, 중복률 `≤ 0.3%`, 데드 export `0`, 파일명 `kebab-case`)
- [ ] `npm run qa:standards -- --all -- src/ server/ scripts/` `0`건 (`oxlint` + 경량 `acorn` AST 워커 전환 포함)
- [ ] `npm run check:py-resources` 통과
- [ ] `npm run typecheck` (`tsconfig.check.json`, `ESNext`) 및 `tsconfig.strict.json` (`ESNext`, `src/`·`server/`·`scripts/` 100%) 0 오류
- [ ] `run-pack-audit.mjs --pack all` 30/30 `ok`·0-결함 + 분할 `rop5/6_ui_diff` + 6팩 결함주입·경쟁상태 스트레스 스위트(`unhandledrejection 0`, `pageerror 0`)
- [ ] `parity-suite-self.test.js` · `platform-native.test.js` (병합 스위트 포함) 통과
- [ ] `npm run build` 성공 및 의존성 트리(`node_modules` ~15개, 프로덕션 0-의존성, `pyproject.toml` `audit-raster` 동기화) 확인
- [ ] `git status` 깨끗함 + 범위 제외(WebP·오디오 전환) 재확인 + 영구 보호 픽스처 2종 무변경 확인
