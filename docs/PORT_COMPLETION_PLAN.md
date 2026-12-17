# 전 6개 팩 포팅 완료 및 현대화 마스터 계획 (`PORT_COMPLETION_PLAN`)

> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)

> **Post-Wave-4 Executive Completion Banner — 두 완료 시대 구분 (역사 기록 보존)**
>
> 본 문서는 **Phase 0–5 현대화 계획의 역사 기록을 지우지 않고**, 그 위에 **Architecture Rewrite Wave 0–4 완료 상태**를 정본으로 얹는다. 아래 §1–§8은 `master @ 27416be15` 기준선의 Phase 0–5 계획·실행 기록이며, 현행 완료 판정은 [§9 Architecture Rewrite Wave 0–4 Completion Summary](#9-architecture-rewrite-wave-04-completion-summary)를 따른다.
>
> - **Phase 0–5 Modernization (up to `1da5b575f`)**: 6-pack separation foundation, `createEventVmCore()`, `esbuild` single bundle, `pack-manifest.v2.json`, T0–T4 `qa-gate.mjs`.
> - **Architecture Rewrite Waves 0–4 (`wave-0-done` `59e3ddf2b` → `wave-4-done` `d47a9d04c`)**:
>   - **`Wave 0` (`59e3ddf2b`)**: Unified `PatchPolicy`, `ROP1-B*` 403-entry catalog, hardened QA gates, legacy-v1 pruning.
>   - **`Wave 1` (`24a9f09b5`)**: Shared `src/runtime/` kernel + CSS design tokens + Pack 4/5 cutover + RW-4 test migrations.
>   - **`Wave 2` (`5e610c143`, `d2d12a3bb`, `f5fd683b5`)**: `src/platform/ui-stack/`, `FormTree`/`TreePainter` in Packs 5–6, 0 layer inversions in Pack 6, modular host stack in Pack 6.
>   - **`Wave 3` (`f62421b90`, `e13c95ddf`, `d0e90bdc6`)**: Eliminated all 49 Pack 2–3 layer inversions (`49 → 0`) and cut over Pack 2 (`15` host lanes) and Pack 3 (`16` host lanes).
>   - **`Wave 3.5` (`cd6af6eb3`)**: Gated all **88** non-`app.js` `ROP1-B*` behavioral patches under `PatchPolicy`.
>   - **`Wave 4` (`d47a9d04c`)**: Extracted and gated all remaining **126** `app.js` `ROP1-B*` sites into `src/packs/rop1/{descriptor.js,index.js}` + 19 `src/packs/rop1/host/*.js` lanes, **deleted `src/app.js`**, moved `src/resources/vfs.js` → `scripts/lib/vfs.js`, eliminated remaining layer inversions & unreachable modules (`scripts/arch-baseline.json`: `layerInversions: 0`, `unreachableSrc: 0`), and achieved Pack 2 + Pack 6 browser parity.
>
> 현행 지표 요약: `675` files / `432,551` lines (`src/`), `78` modular host lanes across 6 packs, `322` JS / `14` Python / `181` headless test·gate metrics — 상세는 §9 참조 ([QA·검증](QA_AND_VERIFICATION.md), [아키텍처](ARCHITECTURE.md)).

> **기준선**: `master @ 27416be15` (`C:\Users\ergo9\Documents\ChatGPT\roomofprey`) · **최종 목표**: **검은방 1~4 + 회색도시 1~2 전 6개 게임 팩의 포팅 완료, 교차 팩 아키텍처 현대화, 자동화 검증 정착 및 단일 번들 릴리스 완결**  
> **진행 상태**: **Phase 0–5 실행 완료** (`1da5b575f`까지) + **Architecture Rewrite Wave 0–4 완료** (`wave-4-done` `d47a9d04c`) (상세 커밋·실측 지표·정직한 범위 조정 및 불변 가드레일 검증 결과는 [§8 실행 완료 현황 (Phase 0–5)](#8-실행-완료-현황-phase-05) 및 [§9 Architecture Rewrite Wave 0–4 Completion Summary](#9-architecture-rewrite-wave-04-completion-summary) 참조)
> **동반 문서**: [잘린 게임 컨텐츠 복원 카탈로그](CUT_CONTENT_CATALOG.md) (6개 팩 43건 영구 보존) · [개발 가이드](DEVELOPMENT.md) · [추출 자산 계약](EXTRACTED_ASSETS.md) · [Pack 1 클라우드 세이브 명세](ROP1_CLOUD_SAVES.md) · [문서 인덱스](README.md)

---

## 1. 총괄 요약 및 핵심 의사결정

### 1.1 최종 목표와 범위

본 계획은 18개 증거 감사 트랙(`E1`–`E18`, 및 [잘린 게임 컨텐츠 복원 카탈로그](CUT_CONTENT_CATALOG.md)로 승격된 `E15B`)을 **단일 의존성 기반 실행 로드맵(`Phase 0`~`Phase 5`)**으로 통합한 정본 마스터 플랜이다. 범위는 **팩 1(`검은방`), 팩 2(`검은방 2`), 팩 3(`검은방 3`), 팩 4(`검은방 4`), 팩 5(`회색도시`), 팩 6(`회색도시 2`)**의 브라우저 런타임([`src/`](../src/entry.js)), 클라우드 세이브 백엔드(`server/`), 빌드·추출·QA 파이프라인(`scripts/`, `tools/`), 6-APK 역공학 참조 지식 베이스(`reference/kb/`), 그리고 테스트 스위트(`tests/`) 전 영역을 포괄한다.

### 1.2 전면 재설계 vs. 국소 리팩터 vs. 타깃 서브시스템 재설계 판정

현재 저장소는 팩별 도메인 코어(~270,000+ LOC의 ARM 역공학 검증 오피코드·디코더·렌더러·미니게임·오프라인 서버 코어 및 139.32 MB 골든 픽스처)가 견고한 반면, 6개 팩을 가로지르는 **7대 구조 결함(`D1`–`D7`)** — ① 56,819줄 단일 호스트 `src/app.js` (Wave 4에서 폐지 → 현재 [`src/packs/rop1/host/`](../src/packs/rop1/host/))와 270개 정적 import 팬아웃, ② [`src/game/vm.js`](../src/game/vm.js) 구체 슈퍼클래스 상속과 팩 2·3 `vm-stamp.json` 연쇄 오염, ③ 47개 파일 1,191곳에 산재한 `ROP1-B` 명령형 패치·문구 코드(~7,000+ LOC), ④ 6중 복제 호스트 배관과 미배선 클라우드 세이브, ⑤ 3개 Tarjan SCC 순환 참조와 219개 계층 역전, ⑥ 24개 이질적 자산 스크립트·이중 매니페스트·1.55 GiB 정적 배포 한도(`SITE_LIMIT` 1 GiB) 초과·`esbuild` 미선언, ⑦ 이원화된 QA 게이트와 `app.js` AST 스크래핑 테스트 부하 — 은 국소 수정으로 해결할 수 없다.

| 전략 대안 | 적용 범위 | 패리티·회귀 위험 | 12~24개월 유지보수 ROI | 최종 판정 |
|---|---|---|---|---|
| **대안 A: 전면 그린필드 재작성** | `src/` 598파일(365,624 LOC) + `scripts/` + `tests/` 100% 재작성 | **치명적**: 2,265개 테스트·139.32 MB 픽스처·ARM vaddr 패리티 전면 파괴 | **극단적 음수** (6~12개월+ 매몰 비용, 팩 1 릴리스 무기한 중단) | **명시적 NO-GO** |
| **대안 B: 순수 국소 점진 리팩터** | `src/app.js` (Wave 4에서 폐지 → 현재 [`src/packs/rop1/host/`](../src/packs/rop1/host/))·[`src/game/vm.js`](../src/game/vm.js)·[`scripts/build.mjs`](../scripts/build.mjs) 제자리 패치 + `if (packId === N)` 분기 누적 | **중~높음**: 팩 1 수정이 팩 2·3 스탬프 지속 오염, 145개 전역 `let` 비동기 경합 지속 | **음수**: 437개 타팩 죽은 페이로드, 1.55 GiB 한도 초과, 38라운드 수동 감사 피로 해소 불가 | **명시적 NO-GO** |
| **대안 C: 6대 횡단 플랫폼 서브시스템 타깃 재설계 + 검증된 팩 코어 보존** | **6대 플랫폼 서브시스템** 재설계·단일 컷오버 + **검증된 팩 코어**(VM 오피코드·바이너리 디코더·네이티브 렌더러·55개 미니게임·오프라인 서버 코어·골든 픽스처) **원형 보존** | **통제됨/낮음**: ARM 검증 코어와 픽스처 100% 유지, `strict-original` 차등 검증으로 오히려 강화 | **매우 높음**: O(1) 전 팩 플랫폼 수정, `vm-stamp` 오염 영구 종식, 서브초 단위 팩별 번들, `< 1 GiB` 선택 배포 | **GO (확정)** |

**타깃 재설계 6대 서브시스템 vs. 보존 영역**:
- **타깃 재설계(6대 플랫폼 서브시스템)**: ① 호스트 진입·동적 팩 셸(`S1`) ② RoP1–4 `EventMgr` VM 조합 경계(`S2`) ③ 선언적 데이터 오버레이·정책 레이어(`S5`) ④ 플랫폼 포트(`Audio`/`Input`/`Clock`/`Storage` 전송)·표면 프리젠테이션·공용 `gfx565`/디코드 워커 풀(`S6`, `S7-전송`, `S8-경계`) ⑤ 통합 자산 매니페스트 v2 + `esbuild` 코드분할 빌드 + 팩 스코프 SW(`S13-IR`, `S14`) ⑥ 통합 QA 게이트 `qa-gate.mjs` + 결정론적 헤드리스 커널·차등 검증 하네스(`S15`).
- **원형 보존(절대 재작성 금지)**: 팩 1~6 VM 오피코드 의미론(`S3`), 바이트코드/컨테이너 디코더(`S4`), 네이티브 렌더러·폰트·UI 화면 모델(`S9`), 55개 미니게임 로직(`S10`), 팩 3~6 오프라인 서버 코어(`S11`), 클라우드 세이브 백엔드([`server/save-api.js`](../server/save-api.js)) 및 139.32 MB 골든 픽스처·ARM 오라클(`S16`).

### 1.3 3대 확정 아키텍처 결정 (전 Phase 불변 규율)

모든 단계에서 모호한 절충안이나 내부 모순 없이 아래 3대 결정을 일관 적용한다.

1. **RoP1–4 공용 VM 분리 — `createEventVmCore()` 직접 조합 (슈퍼클래스 심 0개)**
   - [`src/game/vm.js`](../src/game/vm.js)의 구체 상속 계층(`RoP2/3/4GameSession extends GameSession`)을 중간 `extends BaseGameSession` 심 없이 즉시 해체하고, 순수 팩-중립 조합 코어 `src/platform/event-vm/vm-core.js` (`createEventVmCore()`) + 팩별 얇은 어댑터 `src/packs/rop{1..4}/core/vm.js`로 단일 전환한다.
   - 팩 5·6은 이미 독립된 `cflScript` VM(`src/packs/rop{5,6}/core/vm.js`)을 그대로 유지하며 억지 통합하지 않는다.
   - 팩 2·3의 라우트 스탬프 계산기(`vm-hash.mjs`)를 `src/platform/event-vm/vm-core.js` + 해당 팩 `core/**` + 승격된 `src/platform/primitives/` 의존성만 해시하도록 재지정하여 **팩 1 수정이 팩 2·3 `vm-stamp.json`을 오염시키는 구조적 원인을 영구 제거**한다.
2. **호스트 추출 및 팩 컷오버 순서 — Phase 0 안정화·팩 1 마감 후 `Pack 5 → 6 → 4 → 3 → 2 → 1` 단일 컷오버**
   - **`Phase 0`**에서 ① `master`의 깨진 4대 기준 게이트 복구, ② `P0`/`P1` 런타임·보안 버그 안정화, ③ 팩 1 클라우드 세이브 배선, ④ 2026-11-25 동작 결함 한정 기준에 따른 팩 1 잔여 동작/UX 결함 마감을 완료한다.
   - **`Phase 2`**에서 `src/app.js` (Wave 4에서 폐지 → 현재 [`src/packs/rop1/host/`](../src/packs/rop1/host/))로부터 호스트를 **결합도 오름차순 `Pack 5 → Pack 6 → Pack 4 → Pack 3 → Pack 2 → Pack 1`**으로 추출해 단일 정본 트리(`src/platform/{primitives,contracts,event-vm,adapters,shell}/` + `src/packs/rop1..6/` + `tests/unit/{platform,rop1..rop6,audit}/`)로 **각 파일을 정확히 1회만 이동**한다(`E2`/`E4`/`E5`/`E7`/`E10` 원자 결합). 레거시 호환 심이나 재내보내기 배럴은 **0개**이며, 마지막 팩 1 컷오버와 함께 `src/app.js` (Wave 4에서 폐지 → 현재 [`src/packs/rop1/host/`](../src/packs/rop1/host/))와 [`src/game/vm.js`](../src/game/vm.js)를 영구 삭제한다.
3. **프로덕션 번들러(`esbuild`) 정식 승격 및 전 팩 클라우드 세이브 일반화**
   - `esbuild@0.28.2` (및 팬텀 의존성 3종 `acorn@8.18.0`, `espree@11.2.0`, `eslint-scope@9.1.2`)를 [`package.json`](../package.json) `devDependencies`에 명시 선언(`3 → 7`개, 런타임 의존성 `0`개 유지)하고, `dist/b/*.js` 팩별 코드분할 ESM 번들을 `npm run build`의 단일 정본 산출물로 확정한다. 전 6팩이 헤드리스/Pages 프리뷰 게이트를 통과하는 `Phase 5`에서 무음 미번들 폴백(`$ROP_ESBUILD`/PATH 탐색)과 중복 `dist/src/` 통복사를 폐지한다(`npm run dev`는 계속 원본 ESM 직접 서빙).
   - `Phase 0`에서 팩 1 클라우드 세이브를 런타임에 배선해 [ROP1_CLOUD_SAVES.md](ROP1_CLOUD_SAVES.md)와 실코드를 일치시키고, `Phase 2`~`Phase 3`에서 `StoragePort` + `src/platform/contracts/save-keys.js` 허용 목록 + 쿼터/사생활보호 메모리 폴백을 **Packs 1–6 전 팩**으로 일반화한다.
   - **2026-11-25 실행 유예 결정**: 클라우드 세이브 배선(`BUG-03`/`BUG-04` 및 전 팩 클라우드 세이브 일반화)은 별도 후속 트랙으로 분리 유예; Phase 0에서는 [`src/ui/gesture-gate.js`](../src/ui/gesture-gate.js)의 `ignore` 지원만 반영해 기존 테스트 호환을 유지한다.

### 1.4 핵심 기준 수치 스냅샷 (`master @ 27416be15`)

| 영역 | 현재 실측 기준선 (`master`) | 목표 상태 (`Phase 5` 완료) | 출처 |
|---|---|---|---|
| **추적 저장소 / `src/`** | `36,639` 파일 (`1.90 GiB`) · `src/` `598` 파일 (`365,624` LOC / `17.70 MiB` = `18,559,014 B`) | 단일 정본 트리(`src/platform/` + `src/packs/rop1..6/`), 순환 `0`, 계층 역전 `0`, 타팩 import `30 → 0` | `E1`, `E5`, `E10`, `E17` |
| **호스트 모놀리스 `src/app.js` (Wave 4에서 폐지 → 현재 [`src/packs/rop1/host/`](../src/packs/rop1/host/))** | `56,819` LOC (`2.99 MiB` / `3,136,457 B`), 정적 import `270`, 전역 `let` `145`, 정적 팬아웃 `525/598` (`16.71 MiB`, 타팩 죽은 코드 `437`파일/`11.62 MiB`) | **영구 삭제** (`src/entry.js` + 동적 `import()` 팩별 `index.js` ~150–300 LOC, 팩별 번들 로드) | `E2`, `E4`, `E5` |
| **자산 (`public/assets*` & `reference/`)** | `public/assets*` `26,822` 파일 (`1.665 GB` / `1.55 GiB`, `SITE_LIMIT` 1 GiB 초과 `591.4 MB`) · `reference/assets/` `4,948` 파일 (`75.8 MB`) | 통합 매니페스트 v2 + `--packs`/`--audio=reachable` 빌드 배포 필터로 웹 배포 `< 1 GiB` 충족 (원본/잘린 컨텐츠 100% 보존) | `E1`, `E4`, `E17`, `E18` |
| **테스트 스위트 (`tests/`)** | 최상위 `2,265` `.test.js` (+미추적 `1` = `2,266`, `19,904` 테스트 / `138,088` 어서션) + 누락 봉인 `.test.mjs` `1` (`45` 테스트) + `.py` `14` (`6` 봉인) + 리플레이 `.mjs` `6` | **`268` `.test.js` + `1` 봉인 `.test.mjs` = `269`** 무손실 통합 (`19,904+45` 테스트 / `138,088` 어서션 **100% 유지**, `T1` 팩별 `< 10 s`, 전체 JS 실행 `~2.3×–2.6×` 가속) | `E3`, `E17` |
| **스탬프·봉인 경계** | `vm-stamp.json` **`56`개 고유 파일** (팩 2 `26` + 팩 3 `31` − 공유 `vm.js` `1`) · `.gitattributes` `113` 규칙 (`31,885`개 보호 파일) | `.gitattributes` **`113 → 50`** 규칙 (`-56` 구식, `-7` 중복, `31,885`개 보호 파일 `0` 드리프트) · 팩 1 수정 시 팩 2·3 스탬프 오염 `0` | `E2`, `E14`, `E16`, `E17` |
| **결함·품질·성능·중복·죽은 코드** | 버그 **`25`건** (`2 P0 / 11 P1 / 9 P2 / 3 P3`) · 비동기 **`41`건** · 메모리 **`33`건** · CPU 병목 **`24`건** · 중복 **`22` 클러스터**(`9,787–12,287` 순 LOC 절감) + **`11` False-Friend** · Tier-A 데드코드 **`~787` LOC** · 깊이 7–9 **`18`개** | P0/P1 `0`건 · 팩별 메모리 예산 준수 · 핫패스 목표치 달성 · `22` 클러스터 통합 & `11` False-Friend 보존 · **43건 잘린 컨텐츠 영구 보존** · `depth ≤ 4` / `ownLoc ≤ 120` 래칫 | `E8`, `E10`, `E12`–`E16`, `E15B` |
| **의존성·APK 지식 베이스** | npm `devDeps` `3` (팬텀 `3` + `esbuild` 누락) · `.venv-audit/` **`43` 패키지** (`10,374` 파일 / `170.24 MB`) · 6-APK KB 로컬 분산·5개 구식 브리지 `.so` | npm `devDeps` `7` (`0` 런타임 의존성) · `.venv-audit/` **`43 → 5` 패키지** (`~185` 파일 / `~69.5 MB`, `pyproject.toml >=3.11`) · 추적 `reference/kb/rop{1..6}/` (`~15–30 MiB`) + `.cache/apk-kb/` | `E6`, `E11`, `E18` |

---

## 2. 전 팩(1~6) 현재 기준선 및 즉시 복구 대상

### 2.1 전 6개 팩 포팅 완료도 및 잔여 갭 매트릭스

모든 상태 판정은 **Domain A(단위·정적·모델) / Domain B(ARM CPU–JS 차등) / Domain C(실제 브라우저·기기)**를 엄격히 구분한다. 현재 전 6개 팩 중 **실제 브라우저·Android 전체 1px 표시 패리티가 완결된 팩은 아직 없다.**

| 팩 | 작품명 (원본 APK · 해상도) | 코드/자산 규모 (`src/` · `public/assets*`) | 현재 검증·감사 상태 | 핵심 잔여 갭 (포팅 완결 조건) |
|---:|---|---|---|---|
| **1** | **검은방** (`roomofprey1_64bit_v6.apk` · `240×400` 세로) | `94` 파일 + `src/app.js` (Wave 4에서 폐지 → 현재 [`src/packs/rop1/host/`](../src/packs/rop1/host/))`1–23328` · `719`파일 / `7.91 MB` (`522` VFS) | 클린룸 38라운드([rop1-cleanroom-audit.md](rop1-cleanroom-audit.md)), 승인 `ROP1-B` **`400`건**(`B01`–`B408`, `1,191` 히트/`1,175` L/`47` 파일), 미결 후보 `0`, `rop-audit` 137파일 | ① 미종결 감사 셀 **`29`개**(R35–38 `22` + 이전 `7`) 중 **2026-11-25 컷오프** 적용해 비동작 문구 교정 분리 후 실동작 결함만 마감 ② 클라우드 세이브 미배선(`BUG-03`) 및 `pagehide` 64 KiB `keepalive`(`BUG-04`) 해결 ③ `ROP1-B` ~7,000+ L 선언적 오버레이 분리 및 `strict-original` 차등 퍼징 전환 |
| **2** | **검은방 2** (`roomofprey2_64bit_v6.apk` · `240×400` 세로) | `69` 파일 + `startRoP2` `8,905` L · `1,358`파일 / `11.70 MB` (`1,111` VFS) | 5라운드 중단([rop2-cleanroom-audit.md](rop2-cleanroom-audit.md)), 승인 `ROP2-B` `4`건(`25` L/`10` 파일), `vm-stamp.json` `26`파일, `rop-audit` 19파일 | ① R5 미완 **`17`개 영역**(`S06` 반영 대기 + `S09`–`S24` 판정 대기) 차등 하네스로 완결 ② 재현된 **`126`건 `ORIGINAL-BUG`**([rop2-original-bug-candidates.md](rop2-original-bug-candidates.md)) 정책 판정 ③ NetMenu 오프라인 정책 확정 ④ `BUG-02`/`BUG-05`/`BUG-20` 해결 및 `vm.js` 상속 분리 |
| **3** | **검은방 3** (`roomofprey3_64bit_v6.apk` · `240×400` 세로) | `83` 파일 + `startRoP3` `9,717` L · `1,712`파일 / `15.12 MB` (`1,411` VFS) | 2라운드 중단([rop3-cleanroom-audit.md](rop3-cleanroom-audit.md): `22/24` 반영), 승인 `D1`(오프라인 서비스), `vm-stamp.json` `31`파일, `rop-audit` 38파일 | ① R2 **`보류` 4건**(`S09`:3, `S10`:1) 및 R3 미수행 구간 완결 ② 재현된 **`76`건 `ORIGINAL-BUG`**([rop3-original-bug-candidates.md](rop3-original-bug-candidates.md)) 중 치명적 세이브 손상(`P3L3-01`/`S07-19`)·널 역참조(`S07-R2-09`) 우선 처리 ③ `ROP3_PACK.hud: null` 확정 ④ `BUG-02`/`05`/`06`/`17`/`20` 및 죽은 미니게임 9파일 정리 |
| **4** | **검은방 4** (`roomofprey4_64bit_v6.apk` · `400×240` 가로) | `197` 파일 + `startRoP4` `4,319` L · `2,056`파일 / `45.69 MB` (`2,206` VFS) | Unicorn ARM32 하네스 **`68`개**, `309` `.test.js`, `13` 헤드리스, 온라인 프레임 5종·오프라인 서비스 구현, `GameSession` 상속 | ① **부재한 팩 4 자산 완결성 검증기**(`tools/apk-kb/verify.mjs` 팩 4 모듈) 신설 및 미스테이징 `sprites.json` 완결 ② 정식 `docs/rop4-cleanroom-audit.md` 및 `docs/rop4-original-bug-fixes.md`(`cond.js:23` `ROP4-B01` 참조 실체화) 수립 ③ `op34` fail-closed(`app.js:42388`)·v6 터치 투영(`app.js:42330`)·`titleflow` 정리 ④ 38개 구형 v1 모듈(13,024 L) 이관 정리 및 `PERF-01`(52.33 ms → `≤0.50 ms`) 해결 |
| **5** | **회색도시** (`회색도시_64bit_v5.apk` · `960×640` 가로) | `49` 파일 + `startRoP5` `850` L + `boot.js` `8,040` L · `6,004`파일 / `419.39 MB` | 독립 `cflScript` VM, 브라우저 실엔딩 `16/16`(`rop5-route-verify` `≥15/16`), `30` `.test.js`, **ARM 하네스 `0`개**, 공식 감사 문서 없음 | ① **~11 MB 다챕터 저장 쿼터 초과 위험**(`save.js:49–52`)을 IndexedDB/압축+원자 롤백(`BUG-07`)으로 해소 ② `boot.js` 명시 스텁 4종(`rop5-hud-tuto-unmodelled` `L6455`, HUD form-1 `PAINT STUB` `L6494`, `rop5-play-choice-origin-unpinned` `L2363`, 미이식 폼 `L2684/3114/3539`) 마감 ③ `ROP5_PACK` 스텁 해소·`browser-adaptive` 게이트 편입·디코드 워커 풀 도입 ④ Thumb-2 `cflScript` 서브오라클 구축 |
| **6** | **회색도시 2** (`회색도시2_64bit_v5.apk` · `1280×768` 가로) | `104` 파일 + `startRoP6` `9,221` L + `boot.js` `5,360` L · `14,973`파일 / `1,165.37 MB` | 독립 `cflScript` VM + 네이티브 충실 arm64 브리지 `offline-server.js`(2,772 L) + `rop6-gate` 37 브라우저 레인(248케이스), **ARM 하네스 `0`개** | ① 미등록 실패 `tests/rop6-coupon.test.js` 및 `known-red` `replay-ladder` 4샘플(`s19/s44/s70/s72`) 해소 → `entries: []` ② **New-Game 0/9 → 9/9 엔딩 완주**(`rop6-route-verify --climb` 블록 `331000` 소진 돌파) ③ `boot.js` 미고정 슬롯·타이머 튜토리얼·THEATER op `225–232` 마감 ④ `BUG-01`/`08`–`13` 및 iOS 캔버스 OOM(`MEM-09` 14캐시) 해결 ⑤ 587개 잘린 MP3를 보존하면서 빌드 필터로 `< 1 GiB` 웹 배포 달성 |

### 2.2 `master @ 27416be15` 실측 깨진 기준 게이트 4건 (즉시 복구 최우선)

현재 `master`에서 실측 재현된 **4건의 활성 실패**와 **1건의 미배선 기능**이 모든 유지보수·릴리스 게이트를 막고 있다.

1. **`npm run qa:static` V8 OOM 치명적 크래시 (`exit 134`, ~71–74 s)**: [`scripts/qa-static.mjs`](../scripts/qa-static.mjs) `walkJs()`(`L70–83`)가 `scratch/`·`public/`·`.venv-audit/`(114k+ 파일)를 디렉터리 진입 전에 프루닝하지 않고, `phaseLinkage()`(`L317–358`)가 3,203개 파일마다 `new Linter()`를 생성하면서 모든 전체 Espree AST를 `parsed` Map에 동시 적재하여 4 GiB V8 힙을 소진한다. 동시에 `server/**/*.js`는 정적 린트 대상에서 누락되어 있다.
2. **`npm run qa:fuzz` 즉시 실패 (`exit 1`, 102 ms)**: [`scripts/qa-fuzz.mjs`](../scripts/qa-fuzz.mjs)`L251`이 `drain: unknown wait kind loader`로 0/3 실패하여 `qa:regression`과 `qa:release`를 상시 적색으로 만든다.
3. **미추적 `tests/rop1-account-input.test.js` 1/6 실패**: `L20`(`pointercancel blocked account control`)에서 실패한다. [`src/ui/gesture-gate.js`](../src/ui/gesture-gate.js)`L160, 244`의 `installHostGestureBoundary`에 `.rop-account` 예외용 `ignore` 술어가 없기 때문이다(`BUG-03`).
4. **`tests/rop6-coupon.test.js``L264` 미등록 실패 (7/8 통과)**: `fresh menu is empty (J1)`가 `{ tabs: 6, listed: 0 }` vs `{ tabs: 0, listed: 0 }`로 실패하며 [`scripts/lib/rop6-gate/known-red.json`](../scripts/lib/rop6-gate/known-red.json)에도 등록되어 있지 않다.
5. **팩 1 클라우드 세이브 런타임 미배선 (`BUG-03`)**: `src/storage/rop1-storage.js` (기준선 당시 경로; Wave 1에서 삭제), `src/ui/account-session.js` (기준선 당시 경로; 현행 트리에 링크 없음), `src/ui/account.js` (기준선 당시 경로; Wave 1에서 삭제), `src/ui/account-input.js` (기준선 당시 경로; 현행 트리에 링크 없음)는 `master`의 [`src/entry.js`](../src/entry.js)/[`src/ui/game-select.js`](../src/ui/game-select.js)/`src/app.js` (Wave 4에서 폐지 → 현재 [`src/packs/rop1/host/`](../src/packs/rop1/host/))에서 **호출자 0곳** 상태다(서버 [`server/save-api.js`](../server/save-api.js)와 [`public/sw.js`](../public/sw.js) 측은 이미 활성).

### 2.3 오래된 문서·코드 불일치 교정 및 2026-11-25 팩 1 컷오프 기준

| 문서/코드의 구식 주장 | 실코드·실측 검증 진실 | 교정 조치 |
|---|---|---|
| [ROP1_CLOUD_SAVES.md](ROP1_CLOUD_SAVES.md)`L19–27`: `entry.js → connectRoP1Storage()` 연결 완료 | `master` 호출자 **0곳** (미배선) | `Phase 0`에서 정식 배선해 문서와 실코드 일치화 |
| [ROP1_CLOUD_SAVES.md](ROP1_CLOUD_SAVES.md)`L73–75`: `rop1-quicksave-process-render.test.js` `null.pointerDown` 실패 | 실측 **34/34 통과** (`38.5 s`, AST 슬라이싱 때문에 느릴 뿐) | 문서 주석 갱신 + `Phase 0` 메모이제이션 / `Phase 2` 직접 import로 `< 1 s`화 |
| [`src/game/registry.js`](../src/game/registry.js)`L340–347`: 팩 4 에셋·온라인 프레임 미비 암시 | `public/assets4/` 2,056파일 완비, 온라인 프레임 5종(`buycollection`, `community`, `contact`, `minigamepage`, `redeem`) 구현 완료 | `Phase 0`/`Phase 2`에서 레지스트리 메타데이터·`bootFiles` 실측 갱신 |
| [EXTRACTED_ASSETS.md](EXTRACTED_ASSETS.md)`L22`: 팩 6 완결성 도구 누락 · `public/assets{,2,3,4}/manifest.json` 구식 `v4` 출처 | `tools/asset-completeness-rop6.mjs` 실존 · 추적 APK는 `v6` | `Phase 1` KB 구축 시 문서·매니페스트 출처 일괄 갱신 |
| `src/game/rop4/cond.js` (기준선 당시 경로; 현재 [`src/packs/rop4/core/cond.js`](../src/packs/rop4/core/cond.js))`L23` `docs/rop4-original-bug-fixes.md` · 구 `docs/MULTI_GAME.md`(21건) · 구 `docs/PORTING_PLAN.md`(4건) (모두 기준선 당시 부재한 역사적 참조; 현행 정본은 [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md)) | 기준선 시점에는 모두 저장소에 **존재하지 않는 파일**이었음 (Phase 0–5 당시 기록) | `Phase 0`/`Phase 4`에서 비봉인 파일 참조 일괄 교정 및 팩 4 대장 실체화 |

> **2026-11-25 팩 1 동작 결함 한정 기준 ([rop1-original-bug-fixes.md](rop1-original-bug-fixes.md))**: 팩 1의 승인 항목 400건 중 전체 약 **77~81건**, 특히 R35–38의 **27/37건(73%)**은 띄어쓰기·맞춤법 등 비동작 문구 교정이다. `Phase 0` 마감에서는 **2026-11-25 컷오프**를 엄격 적용하여 비동작 문구 교정 신규 발의를 중단하고, R35–38 및 이전 미종결 29개 셀 가운데 **실동작·렌더·입력·세이브·UX 결함만 종결**하며 기존 승인 문구 교정은 `Phase 2`에서 선언적 텍스트 오버레이 JSON으로 분리한다.

---

## 3. 목표 통합 아키텍처 및 표준 규약

### 3.1 모듈형 모놀리스 + 8대 헥사고날 포트 + `PackPlugin`

엔터프라이즈 과잉 추상화(ECS, IoC/DI 컨테이너, 7계층 Clean UseCase/DTO 체인, 깊은 OOP 상속)를 명시적으로 배격한다. 20~60 fps Canvas2D 6-게임 재구현과 1:1 ARM 역어셈블리 추적성(`@0x...`)을 동시에 극대화하는 **모듈형 모놀리스 + 경량 4계층 DAG + 8대 순수 객체 포트 + 단방향 `step(dt) → effects[]` 루프**를 표준으로 채택한다.

```mermaid
flowchart TD
    HTML["public/index.html (팩 중립 최소 셸)"] --> ENTRY["src/entry.js (전면 진입점, 정적 파일 6개 이하)"]
    ENTRY -->|"?select / 기본 URL"| SELECTOR["src/platform/shell/series-selector.js + AccountPanel"]
    ENTRY -->|"?game=N 동적 import()"| BOOT["src/platform/shell/boot.js (플랫폼 커널 부트)"]
    ENTRY -->|"?inspect=1 동적 import()"| DEV["src/devtools/inspector.js (개발 전용)"]

    BOOT --> PORTS["8대 Frozen Ports (Host, Clock, Input, Audio, Storage, Render, OfflineService, Diagnostic)"]
    PORTS --> ADAPTERS["src/platform/adapters/* (유일한 DOM/Web API/SW/Worker 계층)"]
    BOOT -->|"PackPlugin.mount(ports)"| P14["src/packs/rop1..4/index.js (EventMgr + createEventVmCore)"]
    BOOT -->|"PackPlugin.mount(ports)"| P56["src/packs/rop5..6/index.js (독립 cflScript VM)"]

    P14 --> VM["src/platform/event-vm/vm-core.js (순수 팩 중립 조합 코어)"]
    P14 --> PATCH["선언적 패치/오버레이 레이어 (strict-original | patched)"]
    P56 --> PATCH
    VM --> PRIM["src/platform/primitives/* (무의존 순수 리프: binary, cp949, lzma, rgb565, ftt, zip, bsd-rand31)"]
    ADAPTERS --> PRIM
    SERVER["server/save-api.js + local-save-service.js"] --> CONTRACTS["src/platform/contracts/save-keys.js"]
```

#### 8대 표준 포트 (`src/platform/contracts/ports.js`) 및 `PackPlugin`
- **8대 포트**: `HostPort`(fetchBytes·워커 생성·전체화면·오류 오버레이), `ClockPort`(단조 rAF·고정 스텝·숨김/복귀), `InputPort`(GestureGate·포인터/키 정규화·DPR 좌표 변환), `AudioPort`(3-버스 BGM/SFX/Voice·자동재생 언락·호출 원장), `StoragePort`(안전 `localStorage`·쿼터/사생활보호 메모리 폴백·전 팩 클라우드 동기화), `RenderPort`(Canvas2D/RGB565/DPR 표면·`ResourceScope` 수명주기·디코드 워커 풀), `OfflineServicePort`(팩 3~6 오프라인 정책·팩 6 arm64 브리지 라우터 래퍼), `DiagnosticPort`(`?inspect=1` 및 테스트 전용 미러 — 1,203건의 raw `.dataset` 변이 대체).
- **`PackPlugin` 계약 (`src/platform/contracts/pack-plugin.js`)**: 각 팩의 `src/packs/rop{1..6}/descriptor.js`는 불변 메타데이터(`id`, 기술 슬러그 `rop1..rop6`, 제품 슬러그 `gray-city-1`/`gray-city-2`, 제목, 논리 해상도·방향, `dataBase`, 저장 키 접두사, 기능 플래그)를 선언하고, `src/packs/rop{1..6}/index.js`(~150–300 LOC)는 `mount(ports, { patchMode, inspect }) → { step, render, onInput, onVisibility, dispose }`를 반환한다. 전역 가변 싱글톤 `activeGamePack`(`registry.js:481`) 및 `globalThis.rop3PendingMainMenuHandoff`는 영구 폐지한다.

#### `createEventVmCore()` 직접 조합 & 선언적 패치/오버레이 레이어
- **VM 조합 (`src/platform/event-vm/vm-core.js`)**: Packs 1–4가 공유하는 이벤트 FIFO·대기 슬롯·조건 평가·효과 아웃박스 루프와 순수 정규화기(`L2424–2514`, 91 L)만 보유한다(**팩 1 상수 `0`개, `ROP1-B` 패치 `0`개, `render/`·`ui/` import `0`개**). 각 `src/packs/rop{1..4}/core/vm.js`는 `createEventVmCore(packConfig)`를 조합해 팩별 오피코드 핸들러 테이블만 주입한다.
- **선언적 패치/오버레이 레이어 (`src/packs/ropN/core/patches/`)**: [`src/render/text.js`](../src/render/text.js)의 4,415 L `APPROVED_OPENING_TEXT`(579개 레코드), `src/resources/catalogs.js`의 356 L `switch` 변이, [`src/game/vm.js`](../src/game/vm.js)의 2,104 L 팩 1 바이트코드 패치 테이블(총 ~7,000+ L)을 `dialogue-overlay.json`, `catalog-overlay.json`, `help-overlay.json`, `script-overlay.js`, `policy.js`로 분리한다. 런타임은 `patchMode: 'strict-original' | 'patched'`를 받아 `strict-original`에서는 원본 ARM32와 0-diff로 비교하고, `patched`에서는 발동된 `ROP*-Bxx`마다 구조화된 `patchFired` 이벤트를 방출해 차등 비교기가 허용된 델타만 정확히 검증한다.

### 3.2 단일 정본 디렉터리 구조 및 0-심(Zero-Shim) 경계

`E2`, `E4`, `E5`, `E7`, `E10`, `E17`, `E18`의 경로를 **단일 정본 트리**로 합일하여 어떤 파일도 두 번 이동하지 않는다.

```text
roomofprey/
├── public/
│   ├── index.html                   # 팩 중립 셸 (S24-08 핀 해제 조건 충족 전까지 L6-13 보존)
│   ├── sw.js                        # 팩 스코프 오프라인 캐시 + Range blob().slice()
│   └── assets/ .. assets6/          # 6팩 추출 자산 (통합 pack-manifest.v2.json 규격)
├── reference/
│   ├── assets/rop1..6/              # 4,948개 추적 원본 참조 자산 (봉인)
│   └── kb/rop1..6/                  # 추적 6-APK 축약 역공학 KB (~15-30 MiB, minified JSON)
├── .cache/apk-kb/                   # gitignored 로컬 대용량 ELF/DWARF/DEX/CFG 캐시
├── src/
│   ├── entry.js                     # 전면 진입점 (정적 파일 6개 이하, ?game=N 동적 import)
│   ├── platform/
│   │   ├── primitives/              # 무의존 순수 리프: binary, cp949, lzma, rgb565, alpha-domains,
│   │   │                            # raster565, hnf-font, catalog-csv, ftt-container, cfl-draw,
│   │   │                            # cfl-script, save-archive-zip, script-decoder, bsd-rand31,
│   │   │                            # ctx-timer, bitbank, anchors, frame-clock, gesture-gate,
│   │   │                            # viewport, errors (PackError), logger (createLogger)
│   │   ├── contracts/               # ports, pack-plugin, save-keys, series-list
│   │   ├── event-vm/                # vm-core.js (createEventVmCore, Packs 1-4 전용 조합 코어)
│   │   ├── adapters/                # browser-host, clock-raf, dom-input, canvas2d-render,
│   │   │                            # web-audio, ftt-asset-loader, decode-pool, storage-local,
│   │   │                            # storage-cloud, worker-ready, account-panel, diagnostic-dom,
│   │   │                            # resource-scope (ResourceScope + BoundedAssetCache)
│   │   └── shell/                   # boot, series-selector, lifecycle, surface-contract, dialogue-pager
│   └── packs/rop1..6/               # 전 6팩 동일 5분할 구조
│       ├── descriptor.js            # 불변 PackDescriptor (rop5/rop6 기술 슬러그 유지)
│       ├── index.js                 # PackPlugin 조합 루트 (구 startRoP* + boot.js 대체)
│       ├── resources/               # 순수 자산·카탈로그·맵·스프라이트 디코더
│       ├── core/                    # 순수 VM(vm.js), 상태, 오피코드, minigames/, saves, offline, patches/
│       ├── render/                  # 순수 드로우 플랜 + RenderPort 페인터 (DOM/fetch 0)
│       └── ui/                      # 순수 화면·메뉴·HUD·입력 상태머신 (DOM/Audio/Storage 0)
├── server/                          # save-api.js, save-worker.js, local-save-service.js, lib/http-redirect.js
├── scripts/                         # build.mjs, qa-gate.mjs, qa-static.mjs, qa-headless.mjs, qa-fuzz.mjs,
│                                    # check_py_resources.py, lib/{qa-gate,http-static,zip-reader,stage-pack,...}
├── tools/
│   ├── apk-kb/                      # 통합 6-APK 빌드·조회(<50ms)·완결성 검증(팩 4 포함) CLI
│   ├── diff-harness/                # 지속형 NDJSON Unicorn ARM32(P1-4) + Thumb-2 VM(P5-6) 차등 하네스
│   └── rop-audit/                   # .gitattributes 봉인 52파일 보존 (비봉인 구식 도구는 대체 후 정리)
└── tests/
    ├── rop-audit-*.test.js (55) + rop1-mini-difference-sets.test.mjs (1) + test_rop1_*.py (6) # 봉인 루트 유지
    ├── unit/{platform,rop1,rop2,rop3,rop4,rop5,rop6,audit}/  # 213개 통합 스위트 (총 268+1=269 JS 스위트)
    ├── python/                      # 비봉인 8개 Python 테스트 이관
    ├── helpers/                     # dom-canvas-stub.js, host-input-source.js(메모이제이션), 리플레이 6파일
    ├── headless/                    # 전 6팩 Playwright 시나리오
    └── fixtures/                    # lib/vm-hash.mjs, rop{2,3}-routes/vm-stamp.json(56고유파일), 골든 픽스처
```

**내부 호환 심 금지 vs. 외부 계약 보존 경계**:

| 구분 | 구체 대상 | 정책 |
|---|---|---|
| **내부 호환 심 (엄격 금지)** | 구 `src/app.js` (Wave 4에서 폐지 → 현재 [`src/packs/rop1/host/`](../src/packs/rop1/host/))·[`src/game/vm.js`](../src/game/vm.js) 재내보내기 배럴, `export * from` 패스스루, `src/render/rop6/lzma.js`·`src/game/rop3/minigames/timer.js`·`src/render/rop{2,3}/alpha-domains.js`·`src/render/rop{3,4}/hsb565.js` 별칭 파일 (기준선 당시 구 `src/{ui,render,game}/rop*` 경로 — Wave 0–4 컷오버 후 각 팩 `src/packs/ropN/`로 이관; 현행 구조는 [아키텍처](ARCHITECTURE.md) 참조), 구 `scripts/qa-maintain.mjs`·`scripts/rop6-gate.mjs` 래퍼, `tests/` 루트 포워더 | **0개 허용**. 호출자를 단일 정본 경로로 원자 전환 후 원본 삭제. |
| **진성 외부 계약 (바이트 호환 필수)** | URL 파라미터(`?game=1..6`, `?select`, `?inspect=1`), `localStorage` 키·세이브 인벨로프·ZIP 아카이브 포맷, `/api/session`·`/api/saves` HTTP/D1 계약, `html[data-pack]` 속성(`1,2,4,5,6` 설정 / `3` 생략), [`public/index.html`](../public/index.html)`L6–13` `S24-08` 핀(봉인 해제 전) | **100% 보존**. 외부 데이터 마이그레이션 없이 기존 저장·북마크·배포 호환 유지. |

### 3.3 코딩·오류·ESLint·타입·Python 표준 규약

- **의존성 DAG 자동 검증 (`phaseArchitecture`)**: [`scripts/qa-static.mjs`](../scripts/qa-static.mjs)에 Tarjan SCC(`size > 1` 금지), 계층 역전(`core → render/ui`, `render → ui`, `resources → game/render`, `storage → ui` 금지), 타팩 import(`ropN → ropM` 0건), 코어·리프 계층 브라우저 전역 금지(`PORTABLE_BUILTINS` 기반 ESLint `no-restricted-globals`)를 기계적으로 차단한다.
- **ESLint 이원화 ([`eslint.config.mjs`](../eslint.config.mjs) 계약 보존)**:
  - `tests/**`: 기존 `CORE_BUG_RULES` **4개 규칙** 유지(봉인 테스트 18건 보존).
  - `src/`, `server/`, `scripts/`, `eslint.config.mjs`: `STRICT_BUG_RULES` **30개 버그 탐지 규칙** 적용(빈 `catch` 1,066건·중복 import 48건·`no-shadow` 194건·도달 불가 코드 단계적 제거).
  - `eslint.standards.config.mjs` (`npm run qa:standards`): 네이밍·7+ 매개변수 함수(134건)·모듈 규약은 별도 diff-gated 표준 설정으로 분리해 기존 bug-only 계약을 훼손하지 않는다.
- **단일 오류·로깅·네이밍 규약 (`E9`)**:
  - 47개 이질적 커스텀 `Error` 클래스와 75개 최상위(총 88개) `fail()` 헬퍼를 `src/platform/primitives/errors.js`의 단일 `PackError(code, message, { cause, detail })`로 통합한다(`RoP5UiError`/`RoP6UiError`는 얇은 서브클래스로 정렬; [`scripts/build-save-service.mjs`](../scripts/build-save-service.mjs) 복사본 원자 갱신).
  - 진단 로깅은 `createLogger(scope)`로 통일하고, 5갈래로 드리프트된 팩 접두사(`roP<N>` 488개 export 등)는 신규·이관 모듈에서 일관된 `rop<N>`/`RoP<N>` 규칙으로 정규화한다.
- **언어 타깃·타입·Python 표준 (`E6`, `E11`)**:
  - 브라우저 `src/`: **`es2022` 유지** (`es2024`/`es2025` 상향 금지 — Safari/WebView 호환성 보장). Node 22/24 도구층만 `import.meta.dirname`(50곳, `qa-static.mjs:244` 주의)·정적 `node:sqlite`·`Object.hasOwn`·`structuredClone` 도입.
  - Zero-dep 타입 검증: `tsconfig.check.json` + 옵트인 `// @ts-check`를 Waves A(`primitives`/`contracts`/`server`) → B(`event-vm`/`adapters`/`shell`) → C(팩 코어)로 단계 확대.
  - Python: `pyproject.toml` (`requires-python = ">=3.11"`) + `.python-version` (`3.11.15`) + `uv.lock` 커밋, 130곳 `open(..., encoding="utf-8")` 명시, `struct.Struct` 사전 컴파일, `scripts/*.py` 175/175 함수 타입 주석 완성.

---

## 4. 단계별 통합 실행 로드맵 (`Phase 0` ~ `Phase 5`)

```mermaid
flowchart LR
    P0["Phase 0: 깨진 게이트 4건 복구 · P0/P1 안정화 · 팩 1 마감 · 무위험 위생"] --> P1["Phase 1: 6-APK KB · Python 43->5 · qa-gate T0-T4 · diff-harness · 서버 스트리밍"]
    P1 --> P2["Phase 2: 6대 플랫폼 재설계 · app.js 해체(P5->6->4->3->2->1) · vm-core · 22중복 통합"]
    P2 --> P3["Phase 3: 성능 PERF-01..24 · 메모리 예산 · 복잡도 E16 · @ts-check/표준"]
    P3 --> P4["Phase 4: 팩 2~6 포팅 완결 및 전 팩 차등 감사 마감"]
    P4 --> P5["Phase 5: 테스트 무손실 통합(2265->268+1) · esbuild 단일 번들 · 전 팩 최종 릴리스"]
```

### Phase 0 — 즉시 안정화 · 팩 1 동작 마감 · 무위험 위생 정리

**목표**: 깨진 4대 기준 게이트를 즉시 녹색으로 복구하고, `P0`/`P1` 런타임·보안·세이브 결함을 선행 차단하며, 팩 1 클라우드 세이브 배선 및 잔여 동작 결함 마감을 완료한다.

1. **깨진 기준 게이트 4건 즉시 복구**
   - **[`scripts/qa-static.mjs`](../scripts/qa-static.mjs) V8 OOM 해소 (`PERF-23`)**: `walkJs()`(`L70–83`)에서 `scratch/`, `public/`, `dist/`, `.venv-audit/`, `.analysis/`, `.cache/`, `node_modules/`를 재귀 전 프루닝하고, `phaseLinkage()`(`L317–358`)에서 단일 `Linter` 인스턴스 재사용 및 파일별 `{ imports, dynImports, exports }` 추출 직후 AST 참조 즉시 해제. `server/**/*.js`를 린트 대상에 편입하고 `--changed`·`--pack N` 플래그 추가.
   - **[`scripts/qa-fuzz.mjs`](../scripts/qa-fuzz.mjs) 복구**: `L251`에 `wait === 'loader'` 정상 처리 분기를 추가(미지의 wait는 계속 fail-closed).
   - **팩 1 제스처 경계 & 클라우드 세이브 배선 (`BUG-03`, `BUG-04`)**: [`src/ui/gesture-gate.js`](../src/ui/gesture-gate.js)`L160–254` `installHostGestureBoundary`에 `ignore` 술어 추가(`down`/`move`/`up`/`cancel`/`click` 모두 검사) 후 `src/ui/account-input.js` (기준선 당시 경로; 현행 트리에 링크 없음) `isAccountPanelEvent` 전달(미추적 `tests/rop1-account-input.test.js` 6/6 통과 후 추적 편입). [`src/entry.js`](../src/entry.js)에 `connectRoP1Storage({ mountPanel: true })`, [`src/ui/game-select.js`](../src/ui/game-select.js)에 `createAccountSession`+`mountAccountPanel` 배선 및 `src/app.js` (Wave 4에서 폐지 → 현재 [`src/packs/rop1/host/`](../src/packs/rop1/host/)) 팩 1 저장 호출을 `getRoP1Storage()`로 단일화. `src/storage/rop1-storage.js` (기준선 당시 경로; Wave 1에서 삭제)`L74–80` 및 `src/storage/cloud-saves.js:504–540`에서 `pagehide`/`hidden` 시 `keepalive: true` + `60 KiB` 배치 상한 적용(64 KiB 초과 시 로컬 저널 보존). *(2026-11-25 유예 메모: 클라우드 세이브 배선(`BUG-03`/`BUG-04` 및 전 팩 클라우드 세이브 일반화)은 별도 후속 트랙으로 분리 유예; Phase 0에서는 [`src/ui/gesture-gate.js`](../src/ui/gesture-gate.js)의 `ignore` 지원만 반영해 기존 테스트 호환을 유지한다.)*
   - **`tests/rop6-coupon.test.js``L264` 해소**: `fresh menu is empty (J1)`의 `{ tabs: 6, listed: 0 }` vs `{ tabs: 0, listed: 0 }` 드리프트 원인 규명 및 수정(제품/테스트 중 정본 일치화, 무등록 red 0건 달성).
2. **`P0`/`P1` 핵심 런타임·보안·코덱 버그 선행 수정 (`E8`, `Phase 2` 중복 통합 필수 선행 조건 포함)**
   - **`BUG-01` (`P0`, ZIP 통합 선행 필수)**: `src/game/rop6/savearchive.js:706–780, 914–916, 1015–1025` (기준선 당시 구 `src/game/rop*` 경로 — Wave 0–4 컷오버 후 이관)에 스트리밍 `maxBytes` 유계 인플레이트(`ROP6_ARCHIVE_MAX_MANIFEST`/`FILE`/`TOTAL`) 도입 및 `catch` 경로 `await pump.catch(() => {})` 추가.
   - **`BUG-02` (`P0`)**: 팩 2–4(`src/ui/rop2/host/saves.js:319`, `src/ui/rop3/saves.js:266`, `src/ui/rop3/offline-service.js:134`, `src/game/rop4/boot.js:2028` — 인용 경로는 기준선 당시 구 `src/{ui,game}/rop*` 경로이며 Wave 0–4 컷오버 후 `src/packs/ropN/`로 이관됨)의 비보호 `typeof localStorage` 접근을 안전 storage 프로브(`try/catch` + 메모리 폴백)로 교체.
   - **`BUG-05` (`P1`)**: 팩 2–4 루트 절대 오디오 경로(`/assets{2,3,4}/audio/*.ogg`)를 `resolveAssetSrc(src, siteBase)` 기반으로 수정하고 `scripts/preview-pages.mjs:80–83`에 `--strict-subpath` 강제 추가.
   - **`BUG-06` (`P1`)**: 팩 3·4 오프라인 서비스(`src/ui/rop3/offline-service.js:82–95,162–168`, `src/ui/rop4/offline-service.js:50,74` — 기준선 당시 구 `src/ui/rop*` 경로, Wave 0–4 컷오버 후 이관) `JSON.parse`/storage `try/catch` 및 랭킹 타이머 `deliver()` 보장.
   - **`BUG-07` (`P1`)**: 팩 5 `src/game/rop5/save.js:607–627,638` (기준선 당시 구 `src/game/rop*` 경로, Wave 0–4 컷오버 후 이관) 다중 키 저장 전 사전 스냅샷·`QuotaExceededError` 시 원자 롤백 및 `readRoP5Save` 보호.
   - **`BUG-08` (`P1`) & `BUG-25` (`P3`, LZMA 통합 선행 필수)**: `src/game/rop5/lzma.js:150–296` (기준선 당시 구 `src/{game,render}/rop*` 경로, Wave 0–4 컷오버 후 이관)에 unknown-size EOS `0xFFFFFFFF` 정상 종료와 매치 복사 전 `unpackSize`/`maxOut` 272 B 오버런 차단 추가; `src/render/rop5/lzma.js:220`의 `litState`에 누락된 `prevByte` 복원.
   - **`BUG-09`–`BUG-13` (`P1`, 팩 6 런타임 안정화)**: `decode-client.js:157` `terminate()` 시 `readyTimer` 해제+대기 프로미스 즉시 reject & `decode-core.js:72` `errorOf()` 안전화(`BUG-09`); `ui/rop6/transfer.js:465–556` 재진입 뮤텍스·`rop6DcPickFile` `window.focus` 폴백·`clipboardWrite` 실제 `await` 반환(`BUG-10`); `asset-transport.js:132–144` 미드스트림 백오프+페치 타임아웃+`rop6Rb.net` 보고(`BUG-11`); `app.js:55897` 외부 부트 `catch`에 `rop6DpLoadingStop()` 추가(`BUG-12`); `audiohost.js:105–169` 동기 `play()` 가드·`AbortError` 루프 차단·`install()` 멱등성(`BUG-13`).
3. **팩 1 잔여 동작 결함 마감 (2026-11-25 컷오프 적용)**
   - [rop1-cleanroom-audit.md](rop1-cleanroom-audit.md) 미종결 `29`개 셀(R35–38 `22` + 이전 `7`)을 동작 결함 vs. 비동작 문구 교정(R35–38 `27/37`)으로 전수 분류·동결하고, 잔여 실동작·렌더·입력·세이브 결함만 마감하여 팩 1 클린룸 보드를 종결 상태로 전환한다.
4. **무위험 저장소 위생 정리 (`E15`, `E17`, `E18`)**
   - **[`.gitattributes`](../.gitattributes) `113 → 50` 규칙 정리**: 죽은 `docs/` 규칙 `56`줄 + `L73`/`L75` 중복 `7`줄 삭제 (`git check-attr` 전후 `31,885`개 보호 파일 0 변화 검증).
   - **Tier-A Wave 1 진성 데드코드 삭제 (`~665` LOC)**: 미호출 6개 모듈 중 비스탬프 `src/render/rop3/hftext.js` (기준선 당시 구 `src/render/rop*` 경로, Wave 0–4 컷오버 후 이관) 포함, 죽은 export 25개·지역함수 35개·죽은 import 134개·죽은 변수 45개·CSS `.linklike` 1개·불필요 catch/return/루프 제거(비스탬프 한정; 스탬프 ~122 L는 `Phase 2` 동시 처리).
   - **비게임 클러터 `21`개 파일(`101,974 B` / `2,403 L`) 정리**: `scripts/lib/rop6-gate/baseline-landing-aa66f6b3.json`, `scripts/rop4-stage-sprite-defs-extra.mjs`, `tests/fixtures/rop1-menu-options-faithful/words.json`, `tests/headless/native-inputs.mjs`, `tools/extract/rop4/staged/resources-rop4/ui-data.js`, `tools/extract/rop2/tools/` 실험 스크립트 11개, `tools/extract/rop3/tools/widthsolve3_free.py`, 미등록 `rop1-*-cpu-audit.mjs` 3개, 빈 대장 [rop1-original-bug-candidates.md](rop1-original-bug-candidates.md)(4개 문서 링크 선행 갱신 후). 비봉인 파일의 깨진 삭제 문서 참조(구 `docs/MULTI_GAME.md` 21건, 구 `docs/PORTING_PLAN.md` 4건 등 — 기준선 당시 역사적 참조; 현행 정본은 [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md)) 교정.
   - **선행 테스트 수정 후 `public/assets6.next/`(`1.07 GiB`) 및 `.analysis/` 누수 정리**: **`tests/rop6-stage.test.js``L306–325, 468–469`를 `fs.mkdtempSync()`로 선행 수정**한 뒤 미추적 `public/assets6.next/`와 빈 `public/assets6/images/` 삭제(`public/assets6/audio/`의 587개 잘린 MP3는 절대 삭제 금지!). `tests/rop5-asset-completeness.test.js:200–202`를 `os.tmpdir()`로 이관하고 누수된 27개 `.analysis/rop5-completeness-*` 디렉터리 삭제. [`.gitignore`](../.gitignore)에 `.cache/` 추가.
   - **테스트 AST 병목 즉시 14.1× 가속**: `tests/helpers/host-input-source.js:21–46`에 쿼리별 `Map` 메모이제이션과 파일별 지연 파싱을 적용해 `rop1-s06-popup-repeat.test.js` 등 199개 테스트의 중복 38.6 ms/walk 비용을 0.01 ms로 절감.

**Phase 0 검증 명령어 및 Exit Gate**:
- 명령: `npm run qa:static && npm run qa:fuzz && node --test tests/rop6-coupon.test.js tests/rop1-account-input.test.js tests/rop6-stage.test.js tests/rop6-savearchive.test.js` + `ROP_LOCAL_AUTH=1` 팩 1 클라우드 세이브 헤드리스 검증 + `git check-attr --all` 전후 비교.
- **Exit Gate**: ① `qa:static` `exit 0` (`< 15 s`, RSS `< 1.2 GB`), ② `qa:fuzz` `exit 0` (`< 2 s`), ③ `rop6-coupon` & `rop1-account-input` `exit 0`, ④ `BUG-01`–`BUG-13` 및 `BUG-25` 회귀 테스트 전원 통과, ⑤ 팩 1 클라우드 세이브 실동작 확인 및 R35–38 동작 결함 0건, ⑥ `.gitattributes` `50`규칙·`31,885` 보호 파일 드리프트 `0`.

---

### Phase 1 — 6-APK 상시 KB · Python 환경 고정 · 통합 QA 게이트 `T0`–`T4` · 차등 검증 하네스 · 서버/QA 스트리밍

**목표**: 6개 APK 재디컴파일 0회의 상시 참조 KB, 재현 가능한 최소 Python/npm 툴체인, 초 단위 `T0`–`T4` 멀티팩 QA 게이트, Packs 1–4 지속형 ARM32 차등 검증 하네스, 그리고 논블로킹 서버·QA 파이프라인을 구축한다.

1. **6-APK 상시 참조·역공학 지식 베이스 (`E18`)**
   - **이원화 저장 구조**: Git 추적 축약 요약 **`reference/kb/rop{1..6}/`** (`~15–30 MiB` 예산, minified JSON: ELF `.symtab`/`.dynsym`/JNI/DEX 클래스·메서드·오프셋 인덱스, 팩 1–4 DWARF 구조체/함수 요약, 팩 6 `original` + `theater` [`004566.bin`] 동시 인덱싱, 전 6개 AArch64 `lib*_bridge.so` 심볼 테이블) + gitignored 로컬 대용량 캐시 **`.cache/apk-kb/`** (원본 추출 ELF/DEX/전체 CFG·역어셈블리).
   - **통합 CLI `tools/apk-kb/`**: `npm run kb:build` (스트리밍 `zipfile` 읽기 — `apk_host_elf.py:26`의 1.21 GB 전체 RAM 적재 제거), `npm run kb:query` (`< 50 ms` vaddr/심볼/JNI/DEX 조회), `npm run kb:verify` (6-APK SHA-256 일치 + **팩 4 자산 완결성 검증 모듈 신설** 포함).
   - **구식 아티팩트 교정**: `.analysis/`의 5개 구식 pre-v6 브리지 `.so` 교체, `public/assets{,2,3,4}/manifest.json`의 구식 `v4` `source` 및 `assets{5,6}`의 `null` `source`를 실측 v6/v5 출처로 갱신, [EXTRACTED_ASSETS.md](EXTRACTED_ASSETS.md)`L22` 보완, `tests/test_extract_assets.py:129`의 `~/Downloads` 기본값과 3개 파일의 하드코딩 `C:/Users/ergo9` 경로 제거.
   - **대체 도구 삭제 전 활성 호출자·셀프해시 선행 이관 (필수 선행 조건)**:
     - `tools/rop-audit/apk_host_elf.py` 삭제 전: `tools/rop-audit/rop1-mini-lifecycle-fast-audit.mjs:498` 및 `tests/rop-audit-fast-rop1-mini-lifecycle.test.js:284`를 `tools/apk-kb/`로 이관.
     - `tools/rop-audit/rop4_dex_dis.py` 삭제 전: `tools/rop-audit/rop4-audio-cpu.py:219` 이관.
     - `tools/asset-completeness-rop{123,5,6}.mjs` 통합·삭제 전: 이를 import하는 **`49`개 테스트 파일**을 `tools/apk-kb/verify.mjs`로 원자 이관.
2. **의존성 고정 및 `.venv-audit/` `43 → 5` 정예화 (`E6`, `E11`)**
   - [`package.json`](../package.json) `devDependencies`에 팬텀 3종(`acorn@8.18.0`, `espree@11.2.0`, `eslint-scope@9.1.2`) 명시 선언(0 B 증가; `esbuild@0.28.2`도 병행 선언해 fresh clone 번들 재현성 조기 확보), 런타임 의존성 `0` 유지.
   - `pyproject.toml` (`>=3.11`) + `.python-version` (`3.11.15`) + `uv.lock` 커밋으로 `.venv-audit/`를 **43 → 5 패키지**(`pyelftools==0.33`, `capstone==5.0.9`, `itanium-demangler==1.1`, `unicorn==2.1.4`, `zlib-ng==1.1.0` — 파일 `10,374 → ~185` [-98.2%], 용량 `170.24 → ~69.5 MB` [-59.2%], 미사용 `androguard`/`jedi`/`SQLAlchemy`/`cxxfilt`/`setuptools` 38종 제거)로 고정.
   - Chrome 탐색 환경변수 `QA_HEADLESS_CHROME_PATH` 단일화(팩 2·3 6개 테스트의 `ROP_CHROME` 제거), `run-native-elf.mjs`에 `.venv-audit` 자동 탐색 추가.
3. **통합 멀티팩 QA 게이트 `scripts/qa-gate.mjs` (`T0`–`T4`) & ESLint 이원화 (`E3`, `E9`, `E16`)**
   - `scripts/qa-maintain.mjs`와 `scripts/rop6-gate.mjs`(+ `scripts/lib/rop6-gate/`)를 단일 정본 **`scripts/qa-gate.mjs`** + 선언적 매니페스트 **`scripts/lib/qa-gate/tiers.json`** + 전 팩 단일소비 **`known-red.json`**으로 통합(레거시 래퍼 삭제).
   - **5단계 검증 티어**:
     - **`T0` (`qa:static:changed`, 2–5 s)**: 변경 파일 ESLint + 스트리밍 AST 링크/DAG + 터치된 팩 자산 스키마 + 스트리밍 `phaseComplexity` (`unit.ast` 즉시 해제).
     - **`T1` (`test:pack{1..6}:fast`, `test:shared`, 1–10 s)**: 순수 JS 단위 테스트만 실행(Python·`.analysis/`·`dist/`·AST 스크래퍼 제외, **무음 skip `0`건**).
     - **`T2` (`test:pack{1..6}`, `qa:pack --pack N`, 20–90 s)**: 해당 팩 전체 단위 + `qa:fuzz --pack N` + 인프로세스 경로 검증(`rop5/6-route-verify`) + 팩 스모크 헤드리스.
     - **`T3` (`diff:pack{1..4}`, `test:native`, `test:audit-tools`, `test:python`, 30–180 s)**: ARM32 차등 하네스 + 60개 Python 연동 JS 테스트 + 148개 `rop-audit-*` + 봉인 [`tests/rop1-mini-difference-sets.test.mjs`](../tests/rop1-mini-difference-sets.test.mjs)(`--experimental-vm-modules` 직접 실행) + 전 14개 `tests/test_*.py`.
     - **`T4` (`qa:release`, 10–45 m)**: 전 6팩 `qa:static` + 전 단위 스위트(`rop6-build.test.js`·완결성 3종 `exclusive` 격리 및 임시 `distDir` 사용) + 전 6팩 Playwright Chromium(`qa-headless.mjs --game 1..6` 통합) + `npm run build` + `assets:verify` + 프로세스·트리 무결성 검사.
   - [`eslint.config.mjs`](../eslint.config.mjs) 이원화(`CORE_BUG_RULES` 4개 on `tests/**` vs `STRICT_BUG_RULES` 30개 on `src/`/`server/`/`scripts/`) + `eslint.standards.config.mjs` (`npm run qa:standards`) + `scripts/complexity-baseline.json` 래칫 도입.
4. **지속형 ARM32 차등 검증 하네스 `tools/diff-harness/` 구축 (`E3`)**
   - 상주 NDJSON Python 워커(`elf_arm32_guest.py` + `pack{1..4}_adapter.py` + `ndjson_worker.py`)로 Unicorn `2.1.4` ELF/VFS 기동 비용을 1회로 흡수하고, Pack 4 `rop4_game_oracle.py`의 `snapshot()`/`restore()`(`< 0.5 s`/회)를 Packs 1–4 전역에 일반화.
   - 4채널 락스텝 비교기(`comparator.mjs` — 상태 벡터 / 오디오·스토리지 호출 원장 / 드로우 리스트·RGB565 프레임버퍼 / `UM_Rand` RNG 동기화) + `mulberry32` 시드 퍼저(`fuzzer.mjs`) + 자동 델타-디버깅 축소기(`shrinker.mjs`, `<= 10`스텝 최소 재현 JSON 방출) 구축.
5. **도구·서버·헬퍼 중복 통합 (`E10` Phase 1) 및 서버/QA 스트리밍·자원 해제 (`E12`, `E13`)**
   - **도구/서버 중복 통합 (`DUP-01`, `02a`, `16`–`18`, `20`–`22`, `4,400–5,720` 순 LOC 절감)**: `scripts/lib/{http-static,zip-reader,extract-common,stage-pack}.mjs`, `scripts/lib/asset_build_common.py`, `tools/lib/asset-check-common.mjs`, `server/lib/http-redirect.js`, `tests/helpers/lib/{fake-browser-dom.js,unicorn_arm_guest.py}` 신설. 이 과정에서 **4대 복사-붙여넣기 버그 동시 수정**: `rop5-pack.mjs:91` CRC-32 오프셋 `+14 → +16`, `rop6-pack.mjs` `0x80` 체크섬 거부, `rop4-host-stub.js:62` `getAttribute`, `local-save-service.js:35–44` `safeReturnTo` 자격증명 URL 차단.
   - **서버·QA 논블로킹 및 결정론적 자원 해제 (`SV-01..05`, `PR-01..04`, `NODE-01..09`, `PY-01..06`)**: `dev-server`/`preview-pages`/`qa-headless` HTTP `Range`/`HEAD` 스트리밍(`BUG-22`), `server/local-save-service.js` SQLite 단일 라이터 `worker_threads` 오프로드 및 8 MB PUT 3중 버퍼링 제거, `qa-headless` keep-alive 소켓 추적 및 Windows `killTree` 고아 Chromium 차단, `rop6-solve` 워크스틸링+`exit` 핸들러, `NODE-07` 8개 파일 9곳 `mkdtempSync` → `withTempDir(os.tmpdir())`, Python 116개 파일(`open()` 184, `Path.open()` 3, `ZipFile` 6, `Uc()` 비봉인 52) `with`/`UcSession` 전환 + 무의존 `scripts/check_py_resources.py` & `-W error::ResourceWarning`.

**Phase 1 검증 명령어 및 Exit Gate**:
- 명령: `npm run kb:build && npm run kb:verify && node scripts/qa-gate.mjs --list && npm run qa:static:changed && npm run test:pack1:fast && npm run test:python && node scripts/run-python.mjs scripts/check_py_resources.py`.
- **Exit Gate**: ① 6/6 APK KB 빌드·조회 `< 50 ms`·팩 4 포함 완결성 통과, ② `.venv-audit/` 5개 패키지 재현 설치 통과, ③ `qa-gate --list` 미분류 테스트 `0`건 & `T0 <= 5 s`, `T1 <= 10 s`, ④ `diff-harness` 팩 1–4 스냅샷/복원 `< 0.5 s` 및 1-bit/1-px 변이 카나리아 탐지·축소 확인, ⑤ 4대 복사-붙여넣기 버그 회귀 테스트 및 `check_py_resources.py` `exit 0`.

---

### Phase 2 — 6대 플랫폼 서브시스템 타깃 재설계 · `src/app.js` 해체 & `Pack 5 → 6 → 4 → 3 → 2 → 1` 단일 컷오버

**목표**: 6대 플랫폼 서브시스템을 정본 구조(`src/platform/` + `src/packs/rop1..6/`)로 구현하고, 중복 22클러스터 통합·순환 의존 3건 해소·`createEventVmCore()` 전환·선언적 패치 분리·호스트 6팩 컷오버를 **파일당 1회 이동, 호환 심 0개**로 완결한다.

1. **플랫폼 코어 신설, 3대 순환 해소 및 런타임 중복 통합 (`E5`, `E10` Phase 2–3)**
   - **3대 Tarjan SCC 순환 참조 제거**: ① `player-actions ↔ native-cursor` (공용 기하 판정 리프 분리), ② `rop2/effects ↔ prim565` (블렌드 LUT를 `primitives/rgb565.js`로 승격), ③ 팩 4 4노드 순환 `achievement → itempopup → effect-sprites → battle → achievement` (공유 상수·드로우 헬퍼 분리).
   - **선행 조건 준수 하 런타임 중복 통합 (`DUP-02b..15`, `DUP-19`, 잔여 `~5.4k–6.6k` 순 LOC 절감, 타팩 import `30 → 0`)**:
     - `src/platform/primitives/binary.js` (`src/core/binary.js` 삭제).
     - `src/platform/primitives/lzma.js` (**`Phase 0` `BUG-25` + `BUG-08` 수정 확인 후** 3개 LZMA 파일 통합·삭제, 49개 importer 전환).
     - `src/platform/primitives/save-archive-zip.js` (**`Phase 0` `BUG-01` 유계 펌프 확인 후** 팩 5·6 ZIP/SHA-256/CRC-32 통합).
     - `src/platform/primitives/{ftt-container,cfl-draw,cfl-script,rgb565,alpha-domains,raster565,hnf-font,catalog-csv,frame-clock,ctx-timer,bitbank,script-decoder,bsd-rand31,cp949,anchors,gesture-gate,viewport,errors,logger}.js` 및 `src/platform/adapters/ftt-asset-loader.js` 신설 (`11`개 False-Friend `FF-01..11`은 엄격 보존).
     - **주의**: `src/game/native-random.js` (`DUP-11`) 삭제는 아래 Wave 6(팩 1 컷오버)에서 봉인 `tools/rop-audit/rop1-required-inputs.mjs:28` 대체 + 비봉인 감사 호출자 3곳 이관 직후 실행한다.
     - 팩 4 내부 중복(`DUP-14`) 통합: `ui-prim565.js`를 `prim565.js`로 병합 삭제, `blobRect`(10×)·`requireDisplay`(7×) → `packs/rop4/render/layout-helpers.js`, `isSeam`(10×) → `packs/rop4/ui/seam.js`.
2. **RoP1–4 `createEventVmCore()` 전환 & `vm-stamp.json` 1회 갱신 (`E2`, `E4`, `E15`)**
   - `src/platform/event-vm/vm-core.js` 신설 후 `src/packs/rop{1..4}/core/vm.js`가 직접 조합하도록 전환(중간 `BaseGameSession` 심 0개).
   - `tests/fixtures/lib/vm-hash.mjs`로 통합하여 팩 2·3 스탬프가 `vm-core.js` + 자체 팩 `core/**` + 승격된 `primitives/{script-decoder,bsd-rand31,ctx-timer,bitbank}.js`만 해시하도록 변경.
   - [`src/game/vm.js`](../src/game/vm.js) 영구 삭제 + `Tier-A Wave 2` 스탬프 데드코드(`~122` L, 죽은 `rop3/minigames/{grasp,press,puzzle,release,timer}.js` 5파일 포함) 일괄 삭제 + `npm run rop2:regen && npm run rop3:regen` **단 1회** 실행(골든 라우트 출력 `0` 바이트 차이 검증).
3. **선언적 데이터 오버레이 & `PatchPolicy` 분리 (`E2`, `E3`, `E4`)**
   - 팩 1의 ~7,000+ L 인라인 패치([`src/render/text.js`](../src/render/text.js) `APPROVED_OPENING_TEXT` 4,415 L, `catalogs.js` 356 L, [`vm.js`](../src/game/vm.js) 2,104 L, `app.js` 344 히트)를 `src/packs/rop1/core/patches/{policy.js,dialogue-overlay.json,catalog-overlay.json,help-overlay.json,script-overlay.js}`로 추출.
   - `patchMode: 'strict-original' | 'patched'` 및 `patchFired` 텔레메트리 배선을 확인하고 `npm run diff:pack1 -- --cursor-camera --mode strict-original`로 커서·카메라를 대조한다.
4. **결합도 오름차순 `src/app.js` 해체 및 6팩 단일 컷오버 (`E2`, `E5`, `E7`)**
   - 각 팩 컷오버 시 **`E7` 네이밍 정규화**(60개 `*2/*3/*4`·`vm-ropN` 접미사, `minigame4/`, 8개 에이전트·페이즈·티켓 파일 `csvrows4-a`/`notebook-a4`/`nbtext-a`/`collect-{a,b,c}-index`/`boot-ph2`/`fan`, `mg-jigsow.js` [`@0x2b60a0` 주석 보존], 49개 교차 계층 동명 파일)를 **동일 커밋에서 1회 이동**으로 완결하고, `src/platform/shell/boot.js`의 동적 `import()` 테이블에 등록한다:
     - **Wave 1 — `Pack 5` (`회색도시`, 타팩 import `0`)**: `app.js:46592–46646, 55939–56788` + `boot.js` 8,040 L → `src/packs/rop5/{descriptor,index,resources,core,render,ui}/`. `ROP5_PACK` 완전화 + `browser-adaptive` 편입.
     - **Wave 2 — `Pack 6` (`회색도시 2`, LZMA만 공유)**: `app.js:46683–55903` + `boot.js` 5,360 L → `src/packs/rop6/`. `ROP6_PACK` 완전화, [`scripts/build.mjs`](../scripts/build.mjs)의 `decode-worker.js` 앵커 원자 갱신, 동적 `<style>` 태그 제거.
     - **Wave 3 — `Pack 4` (`검은방 4`, 197파일)**: `app.js:42273–46591` + `boot.js` 2,255 L → `src/packs/rop4/`. `E15` Tier-B 구형 v1 38개 모듈(`13,024` L)의 테스트를 `frames/`로 이관 후 삭제.
     - **Wave 4 — `Pack 3` (`검은방 3`, `startRoP3` 9,717 L)**: `app.js:32515–42231` + `boot.js` 3,519 L → `src/packs/rop3/`. `globalThis.rop3PendingMainMenuHandoff` 제거, `ROP3_PACK.hud` 확정.
     - **Wave 5 — `Pack 2` (`검은방 2`, `startRoP2` 8,905 L)**: `app.js:23335–32504` + `boot.js` 4,046 L → `src/packs/rop2/`. `BUG-23`(inspect `innerHTML`) 제거.
     - **Wave 6 — `Pack 1` (`검은방`, 최후 컷오버 — `E3` 차등 하네스 전환 선행 필수)**: `66`개 봉인 감사 파일의 `src/app.js` 참조 대체 전략(`tools/diff-harness/` 승격) 검증 후 `app.js:1–23328` + 루트 63개 팩 1 전용 파일을 `src/packs/rop1/`로 이동, `src/devtools/inspector.js` 동적 분리, `E15` 잔여 Tier-B 13개 스크랩 심볼 정리, **`src/app.js` 및 `src/game/native-random.js` 영구 삭제**.
5. **전 팩 클라우드 세이브 일반화 & 잔여 `P2`/`P3` 안정화 (`E4`, `E8`)**
   - `StoragePort` (`storage-local.js` + `storage-cloud.js` + `account-panel.js`)를 Packs 1–6 전 팩에 주입하고, `src/platform/contracts/save-keys.js` `isCloudSaveKey`에 누락 키(`roomofprey4.save.mini`, `roomofprey4.save.episode-version.*`, `rop{3,4}:offline:rankings:v1`, `roomofprey5.hostprofile`) 포함 여부를 확정해 [`server/save-api.js`](../server/save-api.js)와 단일 정본 공유.
   - 잔여 `BUG-14`–`BUG-24` 해소: [`public/sw.js`](../public/sw.js) 64 MiB 오디오 캡 8 s 무한 스핀 종료(`BUG-14`), 팩 2–6 비제스처 전체화면 재요청 제거(`BUG-15`), `Renderer` `ImageBitmap` 해제+`getContext('2d')` 널 가드(`BUG-16`), 팩 3 `loadOptData` 비16진수 가드(`BUG-17`), 팩 4 `frontmount.resume()` 이중 `activate`·`ensure()`·`rop4CostumeQuickSave` 경합(`BUG-18`) 및 rejected 프로미스 캐시 오염(`BUG-19`), 팩 2–3 숨김 탭 rAF 스핀(`BUG-20`), 팩 5 `window.blur` 무조건 정지(`BUG-21`), `eventLogicalPoint` `0×0` rect `NaN`(`BUG-24`).

**Phase 2 검증 명령어 및 Exit Gate**:
- 명령: `npm run qa:static && npm run qa:regression && git grep -E "export \* from" -- src/ && npm run build`.
- **Exit Gate**: ① `src/app.js` (Wave 4에서 폐지 → 현재 [`src/packs/rop1/host/`](../src/packs/rop1/host/))·[`src/game/vm.js`](../src/game/vm.js) 파일 부재(영구 삭제), ② `src/` Tarjan SCC `0`, 계층 역전 `0`, 타팩 import `30 → 0`, `export *` 심 `0`, ③ `DUP-01..22` 누계 `≥ 9,787` 순 LOC 절감 & `FF-01..11` 100% 보존, ④ 팩 1–6 각각 동적 `import()` 단독 부팅 및 전 팩 클라우드/오프라인 세이브 동작 확인, ⑤ `BUG-01..25` 25/25 전수 해결 및 회귀 테스트 통과.

---

### Phase 3 — 핫패스 성능 · 메모리/캐시 예산 · 가독성/복잡도 간결화 · `@ts-check` 및 표준 잠금

**목표**: 6개 팩의 CPU 핫패스(`PERF-01..24`, `HP-1..6`), iOS/모바일 메모리 OOM(`E13`), 비동기 병목(`E12`), 코드 복잡도(`E16`), 그리고 타입·코딩 표준(`E6`, `E9`)을 100% 패리티 보존 하에 완성한다.

1. **핫패스 CPU·자료구조 최적화 (`E6` `HP-1..6`, `E14` `PERF-01..24`)**
   - **렌더·픽셀 (`PERF-01..10`)**:
     - 팩 4 `decodeChildToRgba` `O(W^2·H)` `slice()` 버그 제거(`52.33 ms → <= 0.50 ms`), 단일 영구 `Uint16Array(400×240)` 프레임버퍼로 5–6회 `getImageData` 왕복을 `1`회로 축소, `stagedChildToBlitImage4` 캐시, 30 fps 3중 `JSON.parse(JSON.stringify(host.draw()))` 제거.
     - 팩 1–3 유휴 HUD `23`/`21`회 `getImageData`/`putImageData` 왕복 → `<= 1`회(`SCREEN5_LUT` 5비트 녹색 정확도 엄수), `font.js` 글자당 `fillRect(1,1)` 2,400회 → 오프스크린 버퍼 블릿, 팩 3 `dmBoxBlurLCD` 분리형 1D 슬라이딩 윈도우.
     - 팩 5–6 `ftt-container.js` `decodeImageRgba` 픽셀당 배열/부동소수 나눗셈 제거(`8.21 ms → <= 1.50 ms`), 팩 5 `paintScratchFore` 영구 `OffscreenCanvas` 재사용, 팩 6 `roP6PaintScratchFg` 더티-렉트 갱신 + 초상화 `Map` 인덱싱 + `aua` 필터 $O(1)$ 카운터(`!(c.bus === 2 && c.slot === 0)` + `rop6SoundBase` 불변식 보존).
   - **텍스트·VM·코덱·백엔드 (`PERF-11..24`)**:
     - 팩 1 `dialogue-overlay` 579개 레코드 `Map` 색인(중복 소스 10건의 **첫 매치 우선** 의미 보존).
     - 팩 6 VM `cmdAtCursor`·분기 $O(M^2) \to O(1)$ `byAt` 인덱스; 팩 5 VM `byAtIdx` $O(C^2) \to O(K)$ (`P5-C19` 경계 보존); 팩 1–4 VM 청크/문자열 `Map` 색인 및 `snapshot()` 214곳 호이스팅.
     - 공용 `lzma.js` 핫루프 최적화(`image46` `1,371.7 ms → <= 600 ms`; `((2 | (posSlotSym & 1)) << numDirectBits) >>> 0` 및 `BUG-25`/`BUG-08` 가드 필수 유지), 팩 6 `rop6DecodeScript` 19.4 ms 폐기 파싱 제거.
     - [`server/save-api.js`](../server/save-api.js) $O(\Delta)$ 바이트 쿼터 증분 계산, [`scripts/build.mjs`](../scripts/build.mjs)`L88` `Set` 교체, `rop6-solve` `Novelty.checkAndAdd` 해시화.
2. **메모리·GPU 예산 및 결정론적 자원 해제 (`E12`, `E13` `MEM-01..18`)**
   - `ResourceScope` + `BoundedAssetCache` + `releaseDrawable()`(`bitmap.close()` + `canvas.width = canvas.height = 0`)를 전 6팩에 적용하고 팩별 메모리 예산을 강제한다: **Pack 1 `24 MiB` / Pack 2 `32 MiB` / Pack 3 `48 MiB` / Pack 4 `48 MiB` / Pack 5 `128 MiB` (비압축 1.57 GiB 방어) / Pack 6 데스크톱 `160 MiB` · iOS `96 MiB`** (비압축 2.27 GiB 방어, `MEM-09` 14개 캐시 심볼 유계화 및 본편 진입 시 `rop6DpTitleRaster` ~15 MiB 즉시 해제).
   - 전 6팩 통합 `sessionAbort` `AbortController`로 리스너 수명주기 1:1 균형 달성(기준 `234/62` 불균형 해소), `Promise.all` 읽기 전용 프리플라이트 병렬화(`BR-01..10`), 팩 5–6 공용 유계 멀티워커 디코드 풀 도입(**안전한 `Transferable` 규율**: `rec.spans`를 detach하거나 `toMain()` 크래시 리플레이를 깨뜨리는 전송 금지!).
   - [`public/sw.js`](../public/sw.js) `Range` 요청 `response.blob().slice()` 전환(`DATA_CACHE` 256 MiB 상한, `pokeIdle` 디바운스 + `waitUntil`, `wantedAudio.clear()`).
3. **가독성·복잡도 간결화 (`E16`)**
   - 8대 검증 패턴(드로우-옵 레지스트리, 가드 절 평탄화, 이벤트/옵션 디스패치 맵, 명명된 구조체 오프셋 테이블, 6대 VM 메가-스위치 `O(1)` 핸들러 테이블 분해)을 적용해 **18개 깊이 7–9 피라미드**(`rop2FrameOwnerOnce` 9, `finishNativeCursorPaint` 9, `rop3GameSlice` 8/Cog 928, `rop6TkTickBody` 8, `renderGame` 8, `rop5/boot.js:frame` 8 등)와 171-case `runGameCase`·2,894 own-LOC `RoP4GameSession.execute`를 분해한다.
   - **ARM `@0x...` 주석 `68,075`건 100% 보존** 검증 후 `scripts/qa-static.mjs --complexity-strict` 래칫(`ownLoc <= 120`, `depth <= 4`, `CC <= 25`, `Cog <= 35`, `switch <= 15`, `ladder <= 5`, `ternary <= 2`)을 신규·리팩터 파일에 차단 적용한다.
4. **표준·`PackError`·`@ts-check` 잠금 (`E6`, `E9`)**
   - 47개 커스텀 `Error` 클래스를 `PackError` 체계(`<= 5`개)로 통합하고 `npm run qa:standards --all`을 차단 게이트로 승격.
   - `tsconfig.check.json` + `// @ts-check` Waves A–C 및 `scripts/*.py` 175/175 함수 타입 주석 완성.

**Phase 3 검증 명령어 및 Exit Gate**:
- 실행 명령은 `npm run qa:static -- --complexity-strict`, `npm run qa:standards -- --all`, `npm run diff:pack1 -- --cursor-camera --mode strict-original`, `npm run qa:regression`이다. 팩 1–4의 시드 차등 검증에는 독립 JS 드라이버가 필요하다.
- **Exit Gate**: ① `PERF-01` `<= 0.50 ms`, `ftt` `<= 1.50 ms`, `image46` LZMA `<= 600 ms`, 팩 1–3 유휴 HUD `getImageData <= 1`회/프레임, ② 팩 1–6 장시간 주행 시 팩별 메모리 예산 내 수렴 & 0 리스너/ImageBitmap 누수, ③ 깊이 `>= 7` 함수 `0`개 & ARM `@0x` 참조 감소 `0`건, ④ `tsc -p tsconfig.check.json --noEmit` 오류 `0`건.

---

### Phase 4 — 팩 2~6 포팅 완료 및 차등 감사 마감

**목표**: 현대화된 단일 플랫폼·차등 하네스·6-APK KB 위에서 **팩 2, 3, 4, 5, 6 각각의 미완 포팅 갭을 전수 마감**한다.

1. **Pack 2 (`검은방 2`) 포팅 마감**
   - `npm run diff:pack2` (전 30개 라우트 + 20-시드 퍼징)로 중단된 **R5 미완 17개 영역**(`S06` 반영 + `S09`–`S24`)을 일괄 검증·마감하고 [rop2-cleanroom-audit.md](rop2-cleanroom-audit.md)를 종결한다.
   - [rop2-original-bug-candidates.md](rop2-original-bug-candidates.md) **126건 `ORIGINAL-BUG`**을 원작 충실 보존(`strict-original`) vs. 승인 패치(`ROP2-Bxx`, 선언적 정책)로 전수 판정하고 [rop2-original-bug-fixes.md](rop2-original-bug-fixes.md)에 기록.
   - 단절된 NetMenu 팝업(`ROP2-B04`)의 오프라인 서비스 정책 확정 및 헤드리스 Chromium 42케이스 완주 검증.
2. **Pack 3 (`검은방 3`) 포팅 마감**
   - `npm run diff:pack3`로 R2 **`보류` 4건**(`S09`:3, `S10`:1) 해소 및 미수행 **R3 클린 라운드** 완주([rop3-cleanroom-audit.md](rop3-cleanroom-audit.md) 종결).
   - [rop3-original-bug-candidates.md](rop3-original-bug-candidates.md) **76건 `ORIGINAL-BUG`** 전수 판정 — 특히 치명적인 콜드부트 세이브 덮어쓰기·99:59:59 손상(`P3L3-01`/`S07-19`)과 널 역참조(`S07-R2-09`)를 우선 승인 정책(`ROP3-Bxx`)으로 처리하고 [rop3-original-bug-fixes.md](rop3-original-bug-fixes.md)에 등재.
   - `ROP3_PACK.hud` 정식 기술 및 헤드리스 35+케이스 완주 검증.
3. **Pack 4 (`검은방 4`) 포팅 마감**
   - `Phase 1`에 구축한 팩 4 자산 완결성 검증(`tools/apk-kb/verify.mjs --pack 4`) 통과 + 미스테이징 `sprites.json` 정식 스테이징.
   - 68개 Unicorn ARM32 하네스를 `tools/diff-harness/` 팩 4 어댑터로 통합 실행해 공식 `docs/rop4-cleanroom-audit.md` 및 `docs/rop4-original-bug-fixes.md`(`src/game/rop4/cond.js` (기준선 당시 경로; 현재 [`src/packs/rop4/core/cond.js`](../src/packs/rop4/core/cond.js))`L23` `ROP4-B01` 포함) 수립.
   - `op34` fail-closed 대기·v6 터치 투영·`titleflow.js` 구식 메타데이터 마감, Bucket B(`109`개 라이브 프레임 자산) 중 미연결 온라인/컬렉션 UI 완전 배선, 40개 엔딩·배틀/QTE/미니게임 6계열 전수 검증.
4. **Pack 5 (`회색도시`) 포팅 마감**
   - **~11 MB 다챕터 저장 쿼터 초과 해소**: `StoragePort` 하위 IndexedDB 영속 백엔드(또는 무손실 청크 압축+IndexedDB)로 5 MB `localStorage` 한도를 구조적으로 제거(기존 소규모 키 외부 호환 마이그레이션 포함).
   - `boot.js` 명시 스텁 4종(`rop5-hud-tuto-unmodelled`, HUD form-1 `PAINT STUB`, `rop5-play-choice-origin-unpinned`, 미이식 폼 3종) 역공학 기반 구현 마감(6-APK KB 활용).
   - 좁은 **Thumb-2 (`UC_MODE_THUMB`) `cflScript` VM·테이블 서브오라클**(`tools/diff-harness/pack5_vm_oracle.py`, GLES2/UI 리프는 스텁)으로 전 오피코드 차등 검증 + `rop5-route-verify --anchor` + Chromium `16/16` 엔딩 및 모바일 19케이스 통과. (`splash.mp4`는 [CUT_CONTENT_CATALOG.md](CUT_CONTENT_CATALOG.md) `P5-01` 정책에 따라 박물관/옵트인 인트로로 관리.)
5. **Pack 6 (`회색도시 2`) 포팅 마감**
   - `known-red.json`의 **`replay-ladder-4-samples-frozen-sv4`** (`s19/s44/s70/s72` 실패 + 4개 차단) 근본 해결 및 SV4 픽스처 재기준선 → **`known-red.json` `entries: []` (0건)** 달성.
   - **`rop6-route-verify --climb` New-Game `0/9 → 9/9` 엔딩 완주**: 블록 `331000` 소진 원인 해소 및 `rop6-solve.mjs` 결정론적 경로 검증으로 9개 전 엔딩 도달 증명.
   - `boot.js` 미고정 `rop6-title-spritestate-slot-unpinned`, `rop6-timer-tutorial-unmodelled`, `rop6-screenrate-fullview-callee`, `PlayVib`, THEATER 미니게임 ops `225–232` 리키잉 마감 + **Thumb-2 `cflScriptBase`/QTE/미니게임 수식 서브오라클**(`pack6_vm_oracle.py`) 검증.
   - **웹 배포 `< 1 GiB` (`SITE_LIMIT`) 달성 (잘린 컨텐츠 0손실)**: `public/assets6/audio/`의 587개 미참조 MP3(`16.00 MiB`, [CUT_CONTENT_CATALOG.md](CUT_CONTENT_CATALOG.md) `P6-01`)는 **추적 원본/아카이브에서 삭제하지 않고 보존**하되, `scripts/build.mjs`에 `--audio=reachable` 및 `--packs` 배포 프로파일 필터를 정식 승격시켜 `dist/` 배포물이 `SITE_LIMIT` (`1,073,741,824 B`) 미만으로 결정론적 패키징되도록 완성한다.

**Phase 4 검증 명령어 및 Exit Gate**:
- 실행 명령은 `npm run diff:pack1 -- --cursor-camera --mode strict-original`, `npm run test:native`, `node scripts/rop5-route-verify.mjs --anchor`, `node scripts/rop6-route-verify.mjs --climb`, `npm run qa:pack -- --pack 2..6`이다. 시드 차등 검증은 독립 JS 드라이버가 준비되면 실행한다.
- **Exit Gate**: ① 팩 1–4 클린룸 감사 보드 미결 동작 셀 `0`건, ② 팩 5 저장 쿼터 `11 MB+` 실브라우저 왕복 통과·스텁 `0`건·`16/16` 엔딩, ③ 팩 6 `known-red` `0`건·`9/9` New-Game 엔딩 완주·37 브라우저 레인 248케이스 전원 통과, ④ 전 6팩 자산 완결성 `6/6` 통과.

---

### Phase 5 — 테스트 무손실 통합 · `esbuild` 단일 번들 빌드 전환 · 전 팩 최종 릴리스 게이트

**목표**: 2,265개 미시 테스트를 100% 무손실 통합하고, `esbuild` 코드분할 단일 번들 빌드로 최종 전환하며, 전 6팩 통합 릴리스 게이트(`T4`)를 통과한다.

1. **테스트 스위트 무손실 통합 (`2,265 → 268` + `1` 봉인 `.test.mjs` = `269`, `E17`)**
   - `tests/unit/{platform(7), rop1(74), rop2(37), rop3(34), rop4(21), rop5(12), rop6(20), audit(8)}/` (`11` 독립 계약 스위트 + `202` 병합 스위트 = `213`) + 루트 봉인 `55`개 `tests/rop-audit-*.test.js` + 루트 봉인 `1`개 [`tests/rop1-mini-difference-sets.test.mjs`](../tests/rop1-mini-difference-sets.test.mjs)(`45` 테스트) = **총 `269`개 JS 테스트 파일**로 통합(`-88.2%` 파일 수).
   - 비봉인 `8`개 `.py` 테스트는 `tests/python/`으로, 루트 리플레이 `6`개 `.mjs`는 `tests/helpers/`로 이동(봉인 `6`개 `tests/test_rop1_*.py`는 루트 유지). 단일 소비자 헬퍼 10개 인라인 삭제, 21개 DOM 스텁을 `tests/helpers/dom-canvas-stub.js`로 통합.
   - **병렬성 법칙(12코어 기준 `>= 20×` 세분성 유지)**을 지켜 최대 스위트 `<= 7,231 L`을 유지하며, Windows `cmd.exe` 호환 무인용 글롭(또는 `scripts/qa-gate.mjs` 기반 러너)으로 `npm test`를 갱신한다.
   - **100% 보존 증명**: 통합 전후 테스트 블록 수 **`19,904 + 45 = 19,949`개** (및 Phase 0–4 추가 회귀 테스트) 및 어서션 수 **`>= 138,088`개**가 1건도 감소하지 않음을 기계적으로 검증한다.
2. **통합 자산 매니페스트 v2 · `esbuild` 단일 번들 빌드 전환 · 팩 스코프 SW (`E4`, `E11`, `E12`)**
   - 전 6팩 자산 매니페스트를 단일 `pack-manifest.v2.json` 계약(전 팩 per-file SHA-256 + `boot` 프로젝션 + `delivery` 필터)으로 통일.
   - [`scripts/build.mjs`](../scripts/build.mjs)를 정식 `devDependencies` `esbuild@0.28.2` 기반 **병렬 파이프라인**으로 완성: `dist/b/*.js` 팩별 코드분할 번들 + 스탬프된 팩 스코프 `dist/sw.js` + `dist/index.html`을 **단일 정본 산출물**로 생성.
   - 전 6팩 헤드리스·`preview:pages --strict-subpath` 게이트 통과 직후 **무음 미번들 폴백(`$ROP_ESBUILD`/PATH 탐색)과 중복 `dist/src/` 통복사(18.5 MB)를 영구 폐지**한다(`npm run dev`는 원본 ESM 서빙 유지).
   - `public/index.html:6–13` `S24-08` 인라인 스크립트는 코드분할 팩 1 첫 페인트 동기 부팅 검증 및 봉인 해제 승인 시에만 제거(미승인 시 원형 보존).
3. **전 6팩 최종 릴리스 게이트 (`T4`) 및 문서 정합성 최종 마감**
   - `npm run qa:release` 전 단계 실행(Domain A 전 269+ JS + 14 Python + 정적/표준/복잡도, Domain B 팩 1–4 ARM32 + 팩 5–6 Thumb-2 VM 차등, Domain C 전 6팩 Playwright Chromium + `preview:pages --strict-subpath` + `dist/` 빌드 + 6/6 `assets:verify` + 프로세스·트리 무결성).
   - [DEVELOPMENT.md](DEVELOPMENT.md), [README.md](README.md), [EXTRACTED_ASSETS.md](EXTRACTED_ASSETS.md), [ROP1_CLOUD_SAVES.md](ROP1_CLOUD_SAVES.md)를 최종 명령어·경로로 동기화.

**Phase 5 검증 명령어 및 Exit Gate**:
- 명령: `npm ci && npm run build && npm run assets:verify && npm run kb:verify && npm test && npm run test:python && npm run qa:release`.
- **Exit Gate**: ① fresh `npm ci && npm run build`가 `bundled: true`, `dist/src/` 부재, `dist/` `< 1 GiB` 프로파일로 성공, ② `npm test` `269` JS 파일 `19,949+` 테스트 / `138,088+` 어서션 100% 통과(순수 JS 벽시계 `~2.3×–2.6×` 단축), ③ `preview:pages --strict-subpath` 전 6팩 오디오·이미지 404 `0`건, ④ `qa:release` 전 Domain A/B/C 녹색 및 `known-red` `0`건.

---

## 5. 절대 가드레일 · 보존 목록 · 킬 기준

### 5.1 절대 불변 가드레일 및 영구 보존 목록

1. **[`.gitattributes`](../.gitattributes) `-text` 바이트 봉인 (`31,885`개 파일)**: 추적 자산 `31,770`개(`public/assets*` `26,822` + `reference/assets/` `4,948`) 및 비자산 코드·테스트·픽스처 **`115`개**(`tools/rop-audit/` `52` + `tests/rop-audit-*.test.js` `55` + [`tests/rop1-mini-difference-sets.test.mjs`](../tests/rop1-mini-difference-sets.test.mjs) `1` + `tests/test_rop1_*.py` `6` + `tests/fixtures/rop3-keyword-list-model/table.json` `1`)는 정책적 봉인 해제 없이 **절대 수정·재포맷·이동 금지**.
2. **`vm-stamp.json` 정확히 `56`개 고유 파일**: [`tests/fixtures/rop2-routes/vm-stamp.json`](../tests/fixtures/rop2-routes/vm-stamp.json) (`26`파일) + [`tests/fixtures/rop3-routes/vm-stamp.json`](../tests/fixtures/rop3-routes/vm-stamp.json) (`31`파일) − 공유 [`src/game/vm.js`](../src/game/vm.js) (`1`파일) = **`56`개 고유 파일**. `Phase 2` 단일 컷오버 외 무단 수정 금지; 변경 시 반드시 `rop{2,3}:regen` 후 골든 라우트 트레이스 `0`-diff 확인.
3. **외부 DOM·URL·스토리지 계약**: `html[data-pack]` 속성(`1, 2, 4, 5, 6` 동기 설정, `3` 생략), [`public/index.html`](../public/index.html)`L6–13` `S24-08` 인라인 스크립트 핀(명시 해제 승인 전), URL(`?game=1..6`, `?select`, `?inspect=1`), `localStorage` 키 및 세이브 인벨로프·`/api/*` 스키마.
4. **11개 False-Friend (`FF-01`..`FF-11`, 병합 영구 금지 — 네이티브 ARM 패리티 파괴 방지)**:
   - `FF-01` PRNG 3계열(팩 1–3 BSD31 vs 팩 4 LCG `umrand4.js` vs 팩 6 arm64 `umulh` `BigInt` LCG)
   - `FF-02` `ana.js`(팩 2 4휠 자물쇠 vs 팩 3 10셀 원형 다이얼) · `FF-03` `digi.js`(팩 2 9패드 PIN vs 팩 3 사이먼 에코)
   - `FF-04` `puzzle.js`(팩 1 3×3 vs 팩 2 4×4 vs 팩 3 EAST 8퍼즐) · `FF-05` `touch.js`(팩 2 240×400 렉트 vs 팩 3 `stu` 액트코드)
   - `FF-06` 오프라인 서비스 3계열(팩 3 `serverType` vs 팩 4 `kind`+`0x53` vs 팩 6 44-라우트 arm64 브리지)
   - `FF-07` 폰트/텍스트 4계열(팩 1 RFTK vs 팩 2 360-HFK vs 팩 3 582-HFK vs 팩 4 UTF-16BE `MXFont`/`EFont`; 팩 2·3 HNF 헤더/행교환만 공유)
   - `FF-08` RGB565 블렌드 의미 차이(모드 5 제수 팩 2 `32-s` vs 팩 3–4 `31-s`, alpha 0 불투명 vs no-op, `0..100` vs `0..255` — 명시 매개변수화 필수)
   - `FF-09` 스프라이트 파서(팩 5 `actionId`=`u16@4` vs 팩 6 `u16@2` 및 `LinkFx` 스케일/알파 분기 차이)
   - `FF-10` 시나리오(8B vs 7B vs Band-B/C) & 세이브 코덱/전송 루트 정책(ZIP 프레임만 공유)
   - `FF-11` 조건청크(팩 1 무부호 vs 팩 2–4 부호 `0xff`), VM 계통(EventMgr vs `cflScript`), 팩 5(`beenHit`) vs 팩 6(`isAreaInner` + move-out) `input.js`.
5. **잘린 게임 컨텐츠 `43`건 영구 보호**: [잘린 게임 컨텐츠 복원 카탈로그](CUT_CONTENT_CATALOG.md)에 등재된 전 6팩 **`43`건**(`P1: 9`, `P2: 5`, `P3: 7`, `P4: 6`, `P5: 7`, `P6: 9` — 팩 1 맵 6·12개 미실행 청크, 팩 2 슬롯 0 `Ana`, 팩 3 슬롯 5 `Digi`, 팩 4 Bucket A 248 + Bucket U 13 CG/배너, 팩 5 `splash.mp4`·33 SLM, 팩 6 **587개 미참조 MP3**·`433.png`·미인스턴스 Form 23/41 등)은 **영구 복원 대상**이며 청소·빌드 중 절대 원본 삭제 금지. 향후 복원은 `?museum=1` 읽기 전용 샌드박스 뒤에만 격리 배치한다.
6. **ARM 결정론·코덱·비동기 불변식**: `didRender()` 단일 응답, `busy-frame` FIFO, `rop2RepaintChain`, `rop3SliceBusy`, 팩 5 입력 큐, 팩 6 30 fps 스텝·포인터 리스너 등록 순서, `ROP1-B58`/`B106` 타이밍, RGB565 5비트 녹색 및 `0xF81F` 키잉, `Math.imul`/`| 0`/부호확장/`BigInt` 절사, LZMA(`BUG-25`/`BUG-08` & `<< numDirectBits >>> 0`)·ZIP(`BUG-01`) 선행 조건, 안전한 `Transferable` 규율(`rec.spans`/`toMain()` 분리 금지), 68,075개 ARM `@0x...` 주석 보존.

### 5.2 Phase별 중단·롤백 킬 기준 (Kill Criteria)

| Phase | 즉시 중단·롤백 발동 조건 | 복구 행동 |
|---|---|---|
| **Phase 0** | `qa:static` RSS `> 1.5 GB`, `git check-attr` 보호 파일 1건 이상 변화, 또는 기존 통과 테스트 신규 회귀 | 해당 변경 커밋 즉시 롤백 후 프루닝/가드 재설계 |
| **Phase 1** | `kb:verify` 6-APK SHA 불일치, `diff-harness` 카나리아 변이 미탐지, 또는 `.venv-audit` 5패키지 중 `unittest` `ImportError` | 누락 패키지·경로 재핀 전 `Phase 2` 진입 금지 |
| **Phase 2** | 컷오버 커밋에서 `rop2/3:regen` 골든 라우트 1바이트 이상 드리프트, `src/` 순환/타팩 import 잔존, 또는 내부 호환 심 발생 | 단일 팩 웨이브 커밋 단위 롤백 후 호출자 원자 수정 |
| **Phase 3** | 성능·메모리·복잡도 리팩터 후 ARM 차등 1px/1bit 불일치, ARM `@0x` 주석 유실, 또는 `Transferable` 워커 크래시 리플레이 실패 | 해당 최적화 패턴 폐기·원복 후 불변식 테스트 선행 추가 |
| **Phase 4** | 팩 5/6에 GLES2 전체 Unicorn 에뮬레이션 시도, 587개 잘린 MP3 원본 삭제 시도, 또는 미등록 `known-red` 우회 | 스코프 강제 환원(Thumb-2 VM 서브오라클 & 빌드 필터 원칙 준수) |
| **Phase 5** | 테스트 통합 후 총 테스트 수 `< 19,949` 또는 어서션 수 `< 138,088`, fresh `npm ci && npm run build`가 `bundled: false`, 또는 `preview:pages --strict-subpath` 404 발생 | 병합·번들 전환 커밋 차단 및 누락 테스트·에셋 경로 전수 대조 |

---

## 6. 목표별 추적성 매트릭스 (`G1`–`G20` / `E1`–`E18` + `E15B`)

> 참고: 아래 증거 파일명(`.analysis/port-plan/evidence/E*.md`)은 gitignored 로컬 분석 아티팩트이며, 본 문서와 [잘린 게임 컨텐츠 복원 카탈로그](CUT_CONTENT_CATALOG.md)가 저장소 추적 정본이다.

| 목표 ID | 목표 영역 | 근거 트랙 (로컬 증거 파일) | 주 실행 Phase | 핵심 산출물·정량 기준 |
|---|---|---|---|---|
| **기준선** | 전 6팩 완료도·갭·클라우드 세이브 실측 | `E1` (`.analysis/port-plan/evidence/E1-all-packs-baseline.md`) | `Phase 0`, `Phase 4` | 6팩 갭 해소, 팩 1 2026-11-25 컷오프, 클라우드 세이브 배선 |
| **`G1`** | 호스트 모놀리스(`src/app.js` (Wave 4에서 폐지 → 현재 [`src/packs/rop1/host/`](../src/packs/rop1/host/))) 해체 | `E2` (`.analysis/port-plan/evidence/E2-host-vm-and-patch-layer.md`) | `Phase 2` | `Pack 5→6→4→3→2→1` 추출 후 `src/app.js` 영구 삭제 (심 0) |
| **`G2`** | 공용 VM 분리 및 `vm-stamp.json` 비오염 | `E2` (`.analysis/port-plan/evidence/E2-host-vm-and-patch-layer.md`) | `Phase 2` | `createEventVmCore()` 직접 조합, 56고유파일 스탬프 1회 갱신 |
| **`G3`** | 네이티브 코어 vs. 패치·오버레이 분리 | `E2` (`.analysis/port-plan/evidence/E2-host-vm-and-patch-layer.md`) | `Phase 2` | `ROP1-B` ~7,000+ L 선언적 오버레이 + `strict-original`/`patched` |
| **`G4`** | 자동 ARM32/Thumb-2 차등 감사 하네스 | `E3` (`.analysis/port-plan/evidence/E3-diff-audit-and-test-tiers.md`) | `Phase 1`, `Phase 4` | `tools/diff-harness/` (`< 0.5 s` 스냅샷, 4채널, 자동 축소기) |
| **`G5`** | 고속 테스트 티어(`T0`–`T4`) & 게이트 통합 | `E3` (`.analysis/port-plan/evidence/E3-diff-audit-and-test-tiers.md`) | `Phase 0`, `Phase 1` | `scripts/qa-gate.mjs`, `T0 <= 5 s`, `T1 <= 10 s`, 무음 skip 0 |
| **`G6`** | 전면 재설계 vs. 부분 재설계 판정 | `E4` (`.analysis/port-plan/evidence/E4-structural-defects-and-rewrite.md`) | `Phase 2`, `Phase 5` | 6대 플랫폼 서브시스템 타깃 재설계 GO, 전면/국소 NO-GO |
| **`G7`** | 아키텍처 패턴 현대화 | `E5` (`.analysis/port-plan/evidence/E5-architecture-modernization.md`) | `Phase 2` | 모듈형 모놀리스 + 8대 포트 + `PackPlugin` + DAG(순환 0/역전 0) |
| **`G8`** | 언어·런타임 버전 마이그레이션 | `E6` (`.analysis/port-plan/evidence/E6-language-version-migration.md`) | `Phase 1`, `Phase 3` | `es2022` 유지, Node 22/24, Python `>=3.11`, `HP-1..6`, `@ts-check` |
| **`G9`** | 파일·디렉터리 네이밍 정규화 | `E7` (`.analysis/port-plan/evidence/E7-file-directory-renaming.md`) | `Phase 2`, `Phase 5` | 단일 정본 트리(`src/platform/`, `src/packs/rop1..6/`), 파일 1회 이동 |
| **`G10`** | 버그 탐지·보안 경계·안정화 | `E8` (`.analysis/port-plan/evidence/E8-bug-detection-and-stability.md`) | `Phase 0`, `Phase 2` | `BUG-01..25` (`2 P0 / 11 P1 / 9 P2 / 3 P3`) 25/25 해결 |
| **`G11`** | 모범사례·일관성·코딩 표준 | `E9` (`.analysis/port-plan/evidence/E9-best-practices-and-consistency.md`) | `Phase 1`, `Phase 3` | ESLint 4/30 이원화 + `qa:standards` + `PackError` + `createLogger` |
| **`G12`** | 중복 코드 통합 (False-Friend 보존) | `E10` (`.analysis/port-plan/evidence/E10-duplicate-code-integration.md`) | `Phase 1`, `Phase 2` | `DUP-01..22` (`9.8k–12.3k` 순 LOC 절감, `30→0` 타팩, `11` FF 보존) |
| **`G13`** | 라이브러리·의존성 최적화 | `E11` (`.analysis/port-plan/evidence/E11-dependency-optimization.md`) | `Phase 1`, `Phase 5` | `esbuild` + 팬텀 3종 명시(`devDeps 7`), `.venv-audit` `43 → 5` |
| **`G14`** | 비동기·동시성 최적화 | `E12` (`.analysis/port-plan/evidence/E12-async-and-concurrency.md`) | `Phase 1`, `Phase 3` | `41`건 해소(스트리밍 Range, SQLite 워커, 디코드 풀, `killTree`) |
| **`G15`** | 메모리·자원 예산 및 결정론적 해제 | `E13` (`.analysis/port-plan/evidence/E13-memory-and-resource-allocation.md`) | `Phase 1`, `Phase 3` | `33`건 해소, `ResourceScope` 팩별 예산, `UcSession`, `check_py_resources` |
| **`G16`** | 런타임 성능 병목 최적화 | `E14` (`.analysis/port-plan/evidence/E14-performance-bottlenecks.md`) | `Phase 3` | `PERF-01..24` 해소(P4 `<=0.50 ms`, FTT `<=1.50 ms`, LZMA `<=600 ms`) |
| **`G17`** | 데드코드 제거 & 잘린 컨텐츠 보존 | `E15` + `E15B` ([CUT_CONTENT_CATALOG.md](CUT_CONTENT_CATALOG.md)) | `Phase 0`, `Phase 2` | Tier-A `~787` L 삭제, Tier-B `14.8k` L 이관 정리, Tier-D **43건 보존** |
| **`G18`** | 코드 가독성·복잡도 간결화 | `E16` (`.analysis/port-plan/evidence/E16-code-readability-refactoring.md`) | `Phase 1`, `Phase 3` | 깊이 7–9 `18`개 평탄화, 스트리밍 `phaseComplexity`, ARM `@0x` 100% 보존 |
| **`G19`** | 자산·테스트 무손실 통합 및 위생 | `E17` (`.analysis/port-plan/evidence/E17-asset-and-test-consolidation.md`) | `Phase 0`, `Phase 5` | `.gitattributes` `113→50`, 클러터 `21`파일, 테스트 `2,265→268+1` 무손실 |
| **`G20`** | 6-APK 상시 참조·역공학 KB 구축 | `E18` (`.analysis/port-plan/evidence/E18-apk-reference-and-decompile-kb.md`) | `Phase 1` | `reference/kb/rop1..6/` (`~15–30 MiB`) + `.cache/apk-kb/` + `kb:verify` |

---

## 7. 최종 포팅 완료 정의 (Definition of Done — Domain A / B / C 엄격 구분)

어느 한 도메인의 통과를 다른 도메인의 완료로 과장하지 않으며, 특히 **실제 Android 기기 실측 없이 "1px 동일" 또는 "완전 포팅 완료"를 허위 선언하는 것을 영구 금지**한다. 전 6개 팩은 아래 3개 도메인 기준을 각각 독립 통과해야 최종 완료로 판정한다.

| 검증 도메인 | 증명 범위 (및 비증명 한계) | 전 6팩 최종 통과 필수 기준 (Exit Criteria) |
|---|---|---|
| **Domain A — 정적 · 순수 단위 · 자산 계약 · 모델 경로** | JS/Python 내부 정합성, 아키텍처 불변식, 해시·매니페스트 완결성, 인프로세스 게임 모델 완주 *(네이티브 ARM 동작이나 실제 GPU/브라우저 렌더링을 증명하지 않음)* | ① `npm run qa:static -- --complexity-strict` & `npm run qa:standards -- --all` `exit 0` (순환 `0`, 계층 역전 `0`, 타팩 import `0`, 심 `0`)<br>② `npm test` (`269` JS 스위트, `19,949+` 테스트 / `138,088+` 어서션) & `npm run test:python` (`14` Python 스위트) `exit 0`, 무음 skip `0`<br>③ `npm run assets:verify` & `npm run kb:verify` **6/6 팩 통과** (팩 4 포함)<br>④ `rop5-route-verify --anchor` (`16/16`) & `rop6-route-verify --climb` (**`9/9` New-Game 엔딩**) 통과<br>⑤ `npm ci && npm run build`가 `bundled: true`, `dist/src/` 부재, 웹 배포 프로파일 `< 1 GiB`로 성공 |
| **Domain B — ARM32 / Thumb-2 CPU vs. JS 차등 패리티** | 원본 APK ELF 명령어 실행 결과 대비 JS VM·상태·오디오/스토리지 호출 원장·RGB565 소프트웨어 렌더 패리티 *(호스트 어댑터·`@napi-rs/canvas` 기준이며, Android OS/GLES2 드라이버·실제 스피커 PCM 파형을 증명하지 않음)* | ① **Packs 1–4**: `tools/diff-harness/` `strict-original` 모드 전 핵심 라우트 + 20-시드 퍼징에서 상태 벡터·호출 원장·드로우 리스트/RGB565 **0 비설명 드리프트**; `patched` 모드 모든 드리프트가 승인 `ROP*-Bxx` `patchFired` 원인과 1:1 일치<br>② **Packs 1–4**: `rop{1..4}-cleanroom-audit.md` 동작 결함 미결 셀 `0`건, `vm-stamp.json` 56고유파일 정합<br>③ **Packs 5–6**: Thumb-2 `cflScript` VM·테이블·QTE/미니게임 수식 서브오라클(`pack{5,6}_vm_oracle.py`) 전 코퍼스 오피코드 **0 비설명 불일치** (GLES2 픽셀 영역은 Domain C로 정직 분리) |
| **Domain C — 실제 브라우저 (Playwright Chromium) & 물리 기기 표시** | 실제 브라우저 엔진의 DOM·Canvas2D·CSS·DPR·터치·웹오디오 디코드·IndexedDB/`localStorage`·클라우드 세이브·Service Worker·서브패스 배포 실동작 *(헤드리스 Chromium 통과는 물리 iOS/Android 기기 최종 스모크와 구분 기록)* | ① `npm run qa:release` 내 전 6팩 Playwright Chromium 레인 전원 통과(`known-red.json` **`entries: []`**), `BUG-01..25` 회귀 `0`건<br>② `npm run preview:pages -- --strict-subpath`에서 전 6팩 진입·오디오·이미지·워커 404 `0`건, 팩 1–6 클라우드/오프라인 세이브 및 팩 5 `11 MB+` 저장 왕복 통과<br>③ 데스크톱·iOS 시뮬레이션 예산 내 0 OOM·0 리스너 누수<br>④ **물리 기기 최종 표기 규율**: 실제 모바일(iOS Safari / Android Chrome) 터치·오디오·화면 표시 수동 스모크 체크리스트를 별도 `unproven_physical_surfaces` 섹션에 기록하고, 미실측 기기 1px 일치 주장은 금지한다 |

---

## 8. 실행 완료 현황 (Phase 0–5)

아래 기록은 `master @ 27416be15` 기준선에서 **Phase 0부터 Phase 5까지 실제 구현·독립 검증된 결과**, 커밋 이력, 실측 지표, 계획 대비 정직한 범위 조정 및 불변 가드레일 보존 결과를 요약한다. (Phase 0–5 시대 기록 — 이후 Architecture Rewrite Wave 0–4에서 `src/app.js`가 폐지·삭제되는 등 일부 결과가 §9로 대체되었으며, 대체 지점은 각 항목에 명시한다.)

### 8.1 Phase별 커밋 및 검증 결과

| Phase | 커밋 | 핵심 완료 산출물 및 실측 검증 |
|---|---|---|
| **Phase 0** | `22495381b` | 깨진 4대 게이트 복구(`qa:static` V8 OOM 해소, `qa:fuzz` `loader` 복구, `gesture-gate` `ignore` 지원, `rop6-coupon` 해소), `BUG-01..13`·`BUG-25` 수정, `.gitattributes` `113 → 50` 규칙 정리(`31,885` 보호 파일 드리프트 `0`), Tier-A Wave 1 데드코드·비게임 클러터 21파일·`public/assets6.next/` 정리, 테스트 AST 헬퍼 메모이제이션. |
| **Phase 1** | `26fa5f6b3` | 영구 6-APK 참조 KB(`reference/kb/rop1..6/` `49`파일 / `12.88 MiB`, 예산 `30 MiB` 내, `npm run kb:{build,query,verify}` + 팩 4 완결성 모듈), `.venv-audit/` `43 → 5` 패키지(`pyproject.toml`·`uv.lock`), 통합 멀티팩 QA 게이트 `scripts/qa-gate.mjs`(`T0`–`T4`), 지속형 ARM32 차등 하네스 `tools/diff-harness/`(Packs 1–4 `< 0.5 s` 스냅샷/복원 + 자동 축소기), 서버/QA 스트리밍(`server/lib/sqlite-worker.js`·`scripts/lib/http-static.mjs`), Python `with`/`UcSession` + `scripts/check_py_resources.py`. |
| **Phase 2A** | `6875342c5` | `src/platform/{contracts,primitives,adapters,shell}/` 코어 신설, 3대 Tarjan SCC 순환 해소(`3 → 0`), `BUG-14..24` 수정, 팩 1 선언적 패치/오버레이(`src/packs/rop1/core/patches/`) 분리. |
| **Phase 2B** | `19b3f0cce` | 순수 조합 코어 `src/platform/event-vm/vm-core.js`(`createEventVmCore`, `1,378 L`) 신설 및 팩 2~4 직접 조합 전환(`src/game/vm.js` import `0`), `src/game/vm.js` 팩 1 전용 축소(`7,375 → 3,553 L` 현행), `tests/fixtures/lib/vm-hash.mjs` 단일화로 `vm-stamp.json` 격리(팩 2·3 골든 라우트 `0`-byte diff), 런타임 중복(`DUP-02b..19`) 통합(`FF-01..11` 100% 보존). |
| **Phase 2C** | `5192b1c3c`<br>`0811303d1` | 공용 `src/platform/shell/{host-shell,host-audio}.js` 추출, 팩 2~6 자립 모듈(`src/packs/rop2..rop6/`) 단일 컷오버(교차 팩 import `0`, `export *` 심 `0`), `src/app.js` 팩 1 전용 정본 축소(`56,819 → 22,689 L` 현행), `src/devtools/inspector.js`(`111 L`) `?inspect=1` 지연 분리, `src/entry.js` 6팩 정적 리터럴 동적 `import()` 라우팅. |
| **Phase 3A** | `7f65513f6` | 핫패스 `PERF-01..24` 최적화(`decodeChildToRgba` `0.17 ms`, `decodeImageRgba` `0.92 ms`, `lzma` `image46.png` `520.8 ms`, 유휴 HUD `getImageData` `1`회), 6팩 `ResourceScope` 메모리·비동기 예산 및 워커 디코드 풀, `tsconfig.check.json` + `@ts-check`(`0` 오류), `scripts/*.py` 타입 주석 완성. |
| **Phase 3B** | `1014ea6a0` | 전 저장소 깊이 `>= 7` 피라미드 `18 → 0` 평탄화(`maxDepth <= 6`, ARM `@0x` 주석 100% 보존), 팩 4~6 VM 메가-스위치 `O(1)` 핸들러 테이블 분해, 커스텀 `Error` 서브클래스 `49 → 5` 통합(`PackError`), `scripts/complexity-baseline.json` 하향 래칫. |
| **Phase 4** | `3eef176e7` | **팩 2**: 126/126 후보 정책(`src/packs/rop2/core/patches/policy.js`)·20시드 ARM32 차등·30/30 골든 라우트 `0`-diff.<br>**팩 3**: 76/76 후보 정책(`ROP3-B01..B22` + 47 `keep-native`)·R3 S09/S10 마감·0-import `ROP3_HUD_DESCRIPTOR`([hud-descriptor.js](../src/packs/rop3/resources/hud-descriptor.js))·25시드 ARM32 차등·20/20 골든 `0`-diff.<br>**팩 4**: [asset-completeness-rop4.mjs](../tools/asset-completeness-rop4.mjs)(`15/15`)·`ROP4-B01/D01/D02`·v6 `FixedRenderGeometry` 터치 투영·공식 [rop4-cleanroom-audit.md](rop4-cleanroom-audit.md) 및 [rop4-original-bug-fixes.md](rop4-original-bug-fixes.md).<br>**팩 5**: [storage-idb.js](../src/platform/adapters/storage-idb.js) 11+ MB 다챕터 저장·스텁 4종 마감·Thumb-2 [pack5_vm_oracle.py](../tools/diff-harness/pack5_vm_oracle.py)(`74/74`)·`rop5-route-verify --anchor` **`16/16`**·[rop5-cleanroom-audit.md](rop5-cleanroom-audit.md).<br>**팩 6**: `known-red.json` **`entries: []`**(`0`건)·라이브 Chromium `rop6-replay-ladder-sampled` **`11/11`**(`2,670/2,670` 스텝, `0` 차단/오류)·`rop6-route-verify --climb`(`7/7` 오프라인 플레이어 엔딩 + `395002` 브리지 + 미참조 `390002` 바이트 증명)·Thumb-2 [pack6_vm_oracle.py](../tools/diff-harness/pack6_vm_oracle.py)(`104/104`)·`< 1 GiB` 배포 프로파일·[rop6-cleanroom-audit.md](rop6-cleanroom-audit.md). |
| **Phase 5** | 현 작업트리 마감 | **빌드·매니페스트**: 공식 `esbuild@0.28.2` 단일 번들 전환(레거시 폴백·`dist/src/` 영구 폐지), 병렬 I/O(`41.41 s → 11.86 s`, `3.49×` 가속), 통합 `dist/pack-manifest.v2.json`(`rop.pack-manifest/2`), `--packs=1,2,3,4,5,6 --audio=core` **`1,041.28 MB`**(`96.98%` of `1 GiB` `SITE_LIMIT`), `preview:pages --strict-subpath` 7/7 경로 404/오류 `0`건.<br>**테스트 통합·복구**: 추적 JS `2,286 → 279`파일(`-87.8%`: `tests/unit/` `221` + 봉인 루트 `56` + 봉인 핀 정본 루트 `2`), `24,073` 런타임 TAP 테스트(`140,277` 정적 AST 어서션 무손실), Python `6` 봉인 루트 + `8` `tests/python/`, `qa-gate --list` `294`분류/`0`미분류, Wave 5B 팩 1–4 잔여 T2/T3 실패 전수 구조 수정.<br>**문서 동기화**: `README.md` 및 `docs/{README,DEVELOPMENT,EXTRACTED_ASSETS,ROP1_CLOUD_SAVES,PORT_COMPLETION_PLAN}.md` 현행화 완료. |

### 8.2 최종 실측 지표 스냅샷

| 항목 | 기준선 (`27416be15`) | Phase 5 완료 실측 |
|---|---|---|
| **호스트·VM 분리** | `src/app.js` `56,819 L` (6팩 혼재), `src/game/vm.js` `7,375 L` (구체 상속) | (Phase 5 당시) `src/app.js` `22,689 L`·`src/game/vm.js` `3,553 L` (**팩 1 전용 정본** — Wave 4에서 `src/app.js` 폐지·삭제, §9 참조), 팩 2~6 자립 `src/packs/rop2..6/`, 순환 `0`, 타팩 import `0`, `export *` 심 `0` |
| **정적 빌드 (`npm run build`)** | `41.41 s`, `dist/src/` 중복(`18.8 MB`), `$ROP_ESBUILD` 비번들 폴백 | **`11.86 s`** (`3.49×` 가속), `esbuild@0.28.2` 단일 번들(`dist/b/` 28파일, 6개 독립 팩 청크), `dist/src/` `0`, `dist/pack-manifest.v2.json` |
| **`< 1 GiB` 6팩 프로파일** | `1.55 GiB` (`SITE_LIMIT` 초과) | `--packs=1,2,3,4,5,6 --audio=core`: **`1,041.28 MB`** (`96.98%` of `1 GiB`, `+32.46 MB` 여유, 원본 삭제 `0`) |
| **테스트 스위트** | 추적 JS `2,286`파일(루트 산재), Python 루트 `14`파일 | 추적 JS **`279`파일**(`-87.8%`, `tests/unit/` `221` + 봉인 `56` + 정본 루트 `2`), `24,073` 런타임 TAP 테스트(`140,277` 정적 AST 어서션), Python `6` 봉인 + `8` `tests/python/`, `qa-gate --list` `0` 미분류 |
| **복잡도·정적·타입·오류** | `qa:static` V8 OOM, 깊이 `7–9` `18`개, 커스텀 `Error` `49`개, `known-red` 활성 | `qa:static --complexity-strict` `0`건(`maxDepth <= 6`), `typecheck` `0`오류, `check:py-resources` `0`위반, `Error` `5`개(`PackError` 중심), `known-red` **`0`건** |
| **6-APK KB & 자산** | 로컬 분산, 팩 4 완결성 부재 | `reference/kb/rop1..6/` `49`파일(`12.88 MiB / 30 MiB`), `assets:verify` & `kb:verify` **6/6 통과** |

### 8.3 계획 대비 정직한 범위 조정 및 보존 불변식

1. **`src/app.js` / `src/game/vm.js` 팩 1 전용 정본 보존 및 추적 JS 테스트 `279`파일** (Phase 0–5 당시 결정 — `src/app.js` 팩 1 전용 정본 보존은 Wave 4 (`d47a9d04c`)에서 폐지·삭제되어 [`src/packs/rop1/host/`](../src/packs/rop1/host/) 19개 모듈로 대체됨; §9 참조):
   - 초기 로드맵(§1.3·§4 Phase 2 Wave 6)은 `src/app.js`·`src/game/vm.js` 삭제와 JS 테스트 `269`파일을 상정했으나, `.gitattributes` `-text`로 바이트 봉인된 Pack 1 감사 테스트(`14`개 `app.js` + `10`개 `vm.js` 직접 참조)와 봉인 `tools/rop-audit/rop1-required-inputs.mjs`의 루트 테스트 경로 핀(`tests/minigames-view.test.js`, `tests/native-network-menu.test.js`)을 봉인 해제 없이 존중하기 위해 `src/app.js`·`src/game/vm.js`를 **팩 1 전용 정본 호스트**(팩 2~6 코드·심 `0`건)로 보존하고 정본 루트 테스트 2파일을 유지했다.
2. **클라우드 세이브 엔트리·UI 배선 의도적 유예**:
   - 2026-11-25 사용자 지시에 따라 `src/storage/{rop1-storage,cloud-saves,rop1-worker-ready}.js`, `src/ui/{account,account-session,account-input}.js`, `server/*`는 독립 모듈·로컬 SQLite API로 보존·검증하되 `src/entry.js`/`src/app.js` 런타임 배선은 후속 트랙으로 분리 유예했다([ROP1_CLOUD_SAVES.md](ROP1_CLOUD_SAVES.md)).
3. **팩 6 `op189` 엔딩 `9`종 정직 분류**:
   - `scripts/rop6-route-verify.mjs --climb` 기준 오프라인 플레이어 실도달 `7/7`, Theater 브리지 `clear all` 도달 `1`건(`395002`), 바이너리 미참조 도달 불가 `1`건(`390002`, 바이트 증명)으로 정직하게 구분 기록한다([rop6-cleanroom-audit.md](rop6-cleanroom-audit.md)).
4. **물리 모바일 기기 검증 분리 (`unproven_physical_surfaces`)**:
   - 자동화된 Domain A/B/C 검증 통과는 실물 Android/iOS 단말의 OpenGL 1px 표시, 물리 터치, 하드웨어 스피커 PCM 파형 실측을 대체하지 않으며 별도 수동 검증 영역으로 유지한다.
5. **절대 가드레일 보존 확인**:
   - `.gitattributes` `-text` 바이트 봉인 파일 수정 **`0`건**, `public/assets*/manifest.json` 및 `public/index.html:6–13` `S24-08` 핀 무수정, `tests/fixtures/rop{2,3}-routes/ending-*.json` `50/50` `0`-byte diff, `11`개 False-Friend(`FF-01..11`) 보존, [CUT_CONTENT_CATALOG.md](CUT_CONTENT_CATALOG.md) 전 6팩 **43건 잘린 컨텐츠 영구 보존**(`public/assets6/audio/` 미참조 MP3 587곡 포함 `12,982`곡 삭제 `0`건).

---

## 9. Architecture Rewrite Wave 0–4 Completion Summary

> **기준점**: `wave-4-done` `d47a9d04c` (HEAD) · 직전 시대 구분점: Phase 0–5 Modernization `1da5b575f` · 범위: `git log --oneline fd787ac3e..HEAD` (Wave 0 `59e3ddf2b` ~ Wave 4 `d47a9d04c`). §1–§8의 Phase 0–5 계획·실행 기록은 역사 기록으로 보존하고, 현행 완료 판정은 본 §9를 따른다. 현행 구조·검증 절차의 정본은 [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) 참조.

### 9.1 Wave별 완료 커밋과 산출물

| Wave | 커밋 | 완료 산출물 |
|---|---|---|
| **Wave 0** | `59e3ddf2b` (`wave-0-done`) | Unified `PatchPolicy`, `ROP1-B*` 403-entry catalog ([`rop1-b-catalog.json`](rewrite/rop1-b-catalog.json)), hardened QA gates, legacy-v1 pruning |
| **Wave 1** | `24a9f09b5` | Shared `src/runtime/` kernel + CSS design tokens + Pack 4/5 cutover + RW-4 test migrations |
| **Wave 2** | `5e610c143`, `d2d12a3bb`, `f5fd683b5` | `src/platform/ui-stack/`, `FormTree`/`TreePainter` in Packs 5–6, 0 layer inversions in Pack 6, modular host stack in Pack 6 |
| **Wave 3** | `f62421b90`, `e13c95ddf`, `d0e90bdc6` | Eliminated all 49 Pack 2–3 layer inversions (`49 → 0`); Pack 2 cutover (`15` host lanes), Pack 3 cutover (`16` host lanes) |
| **Wave 3.5** | `cd6af6eb3` | Gated all **88** non-`app.js` `ROP1-B*` behavioral patches under `PatchPolicy` (`ungated_non_app_js` 88/88) |
| **Wave 4** | `d47a9d04c` (`wave-4-done`) | Extracted and gated all remaining **126** `app.js` `ROP1-B*` sites into [`src/packs/rop1/descriptor.js`](../src/packs/rop1/descriptor.js) + [`src/packs/rop1/index.js`](../src/packs/rop1/index.js) + 19 [`src/packs/rop1/host/*.js`](../src/packs/rop1/host/) lanes; **deleted `src/app.js`**; moved `src/resources/vfs.js` → [`scripts/lib/vfs.js`](../scripts/lib/vfs.js); eliminated remaining layer inversions & unreachable modules; Pack 2 + Pack 6 browser parity |

`ROP1-B*` 게이팅의 최종 검증 근거는 [ROP1-B 복원 계획](rewrite/rop1-b-restoration-plan.md)과 [`rop1-wave4-policy-gating.test.js`](../tests/unit/rop1/rop1-wave4-policy-gating.test.js) (403/403 catalog integrity + 126/126 `ungated_app_js` host quoting + `src/app.js` 부재 단언)이다.

### 9.2 최종 실측 지표 (Wave 4 완료 시점)

| 항목 | 실측 |
|---|---|
| **`src/` 규모** | **`675` files / `432,551` lines** (`scripts/arch-baseline.json`: `srcFiles: 675`) |
| **아키텍처 베이스라인** | `layerInversions: 0`, `unreachableSrc: 0` (`packCoreFiles: 168`, `reachableModules: 741`) — [`scripts/arch-baseline.json`](../scripts/arch-baseline.json) |
| **모듈러 호스트 레인** | **`78` modular host lanes across 6 packs** — Pack 1 `19` (`src/packs/rop1/host/*.js`) · Pack 2 `15` · Pack 3 `16` · Pack 4 `9` · Pack 5 `5` · Pack 6 `14` |
| **`ROP1-B*` 카탈로그** | `403` entries (`already_gated_overlay_or_vm` `189` + `ungated_non_app_js` `88`→Wave 3.5 완료 + `ungated_app_js` `126`→Wave 4 Option A 완료); hardware-constrained `29` IDs는 Wave 0 스냅샷 그대로 보존 |
| **테스트·게이트 지표** | **`322` JS** (`321` `.test.js` + `1` `.test.mjs`) / **`14` Python** (`tests/python/` `8` + 봉인 루트 `6`) / **`181` headless** (`tests/headless/*.mjs` `181`) |
| **삭제·이동** | `src/app.js` 삭제 (Wave 4에서 폐지 → 현재 [`src/packs/rop1/host/`](../src/packs/rop1/host/)); `src/resources/vfs.js` → `scripts/lib/vfs.js` 이동 |

### 9.3 시대 구분 메모

- **Phase 0–5 Modernization (up to `1da5b575f`)**가 남긴 것: 6-pack separation foundation, `createEventVmCore()` 조합 코어, `esbuild` single bundle, `pack-manifest.v2.json`, T0–T4 `qa-gate.mjs`. §8.3의 "팩 1 전용 정본 보존" 결정은 이 시대의 기록이며, Wave 4에서 `src/app.js` 삭제·19개 호스트 모듈 추출로 대체되었다.
- **Architecture Rewrite Waves 0–4 (`wave-0-done` `59e3ddf2b` → `wave-4-done` `d47a9d04c`)**가 남긴 것: 통합 `PatchPolicy` 아래 전 `ROP1-B*` (Wave 3.5 `88` + Wave 4 `126`) 게이팅 완료, 6팩 전수 모듈러 호스트 컷오버 (`78` lanes), 계층 역전·도달 불가 모듈 `0` (`scripts/arch-baseline.json`), Pack 2 + Pack 6 browser parity.
- 본 문의 역사적 인용 경로(기준선 당시 구 `src/{ui,render,game}/rop*`, 구 `docs/MULTI_GAME.md` / `docs/PORTING_PLAN.md` 등)는 각 인용 지점에서 역사 라벨로 구분하며, 현행 live 구조 주장으로 읽지 않는다. 현행 구조는 [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md)를 정본으로 한다.
