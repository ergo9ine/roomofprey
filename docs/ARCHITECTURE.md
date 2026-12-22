# 아키텍처 설계서

> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)

> **기준 커밋**: `facf59d37` · **상태**: Wave 0–4 모듈 전환 + 6팩 모더니제이션(Packs 1–6) 완료 · 후속 아키텍처 정리 기준선
> **소스 규모**: `src/` 아래 **811파일 / 532,925줄**
> **클라우드 세이브**: 영구 보류 — `src/storage/cloud-saves.js`와 `server/*`는 보존하되 제품 런타임에 배선하지 않는다. 상세는 [ROP1 계정 세이브](ROP1_CLOUD_SAVES.md) 참조.

이 문서는 현재 코드(Wave 0–4 모듈 전환 + 6팩 모더니제이션 완료 이후, `facf59d37` + 후속 아키텍처 정리 기준)를 기준으로, 진입 라우팅부터 공용 커널, 6개 팩 플러그인, 선언적 패치 정책, 코드분할 빌드까지의 구조를 설명한다. 과거 단일 호스트 시절의 구조는 역사적 배경으로만 언급하고, 정본은 디스크에 실재하는 파일명과 심볼명을 기준으로 한다.

## 1. 설계 원칙

1. **팩은 자기완결 플러그인이다.** 각 팩은 `src/packs/ropN/descriptor.js`(정본 설명자)와 `src/packs/ropN/index.js`(진입점), `host/` 레인들로 구성되며, 다른 팩을 import 하지 않는다. 팩 간 통신이 필요하면 공용 커널을 경유한다.
2. **공용 커널은 팩을 모른다.** `src/runtime/`(5파일)과 `src/platform/`(38파일)은 어떤 팩 전용 상수도 알지 못하도록 설계됐고, 팩별 차이는 `descriptor`와 팩 내부 모듈로만 들어간다.
3. **의존 방향은 한 방향뿐이다.** 아래쪽(platform) 모듈이 위쪽(pack/host)을 참조하는 역전은 허용되지 않으며, 정적 게이트가 이를 기계적으로 검증한다(§3).
4. **브라우저 전역은 포트 뒤로 격리한다.** 팩 호스트는 `window`/`document`/`localStorage` 등을 직접 만지지 않고, 헤드리스 주입 가능한 동결(frozen) 포트 번들을 받는다(§4.2).
5. **원본 동작과 보정은 선언적으로 분리한다.** 승인된 거동 보정은 명령형 분기가 아니라 `PatchPolicy` 카탈로그(`patched` 기본값 / `strict-original`)로 게이팅되며, `strict-original`에서는 원본 ARM 바이너리 동작을 재현하고 패치 텔레메트리를 발행하지 않는다(§4.6).
6. **검증 코어는 보존하고, 호스트 배관만 재설계했다.** VM 오피코드 의미론, 바이트코드/컨테이너 디코더, 네이티브 렌더러, 미니게임 로직, 오프라인 서버 코어는 Rewrite 대상에서 제외하고, 진입·셸·포트·빌드 배관만 교체했다.
7. **잘린 컨텐츠와 미배선 모듈은 삭제하지 않는다.** 미사용 컨텐츠는 [잘린 게임 컨텐츠 카탈로그](CUT_CONTENT_CATALOG.md)에 보존하고, 클라우드 세이브는 보류 상태로 유지한다.

## 2. Wave 0–4 연혁: 모놀리스에서 6개 격리 플러그인으로

전환 이전에는 `src/app.js` 단일 호스트 파일이 전 팩 호스트를 품고 있었고, `src/game/vm.js`의 구체 클래스 상속이 팩 2·3·4 VM을 떠받치는 구조였다. 이 단일 파일은 Wave 4에서 삭제됐고, `src/resources/vfs.js`는 `scripts/lib/vfs.js`로 이동했다. 팩 1은 `src/packs/rop1/{descriptor.js,index.js}`와 19개 `src/packs/rop1/host/*.js` 레인으로 대체됐다.

| 단계 | 커밋 | 내용 |
|---|---|---|
| Wave 0 | `59e3ddf2b` | 팩 4 P4-G00/G09 수정, 레거시 v1 가지치기, `PatchPolicy` 통일, QA 게이트 강화, ROP1-B 카탈로그화 |
| Wave 1 | `24a9f09b5` | 공용 런타임 커널 도입, CSS 토큰, 팩 5·4 컷오버(RW-1), 테스트 마이그레이션(RW-4) |
| Wave 2 | `5e610c143`, `d2d12a3bb`, `f5fd683b5` | 공용 `ui-stack` 추가와 팩 5의 `FormTree`/`TreePainter` 컷오버, 팩 6 폼 테일 디코드·`FormTree`/`TreePainter` 도입·계층 역전 해소, 팩 6 진입점의 모듈형 호스트 스택 분해 |
| Wave 3 | `f62421b90`, `e13c95ddf`, `d0e90bdc6` | 팩 2·3 계층 역전 49건 → 0건 제거, 팩 2(3B)·팩 3(3C) 모듈형 호스트 컷오버(RW-1 + RW-4) |
| Wave 3.5 | `cd6af6eb3` | `src/app.js` 밖의 ROP1-B 거동 패치 88건을 전량 `PatchPolicy` 게이팅 |
| Wave 4 | `d47a9d04c` (`wave-4-done`) | RW-1/RW-2/RW-3/RW-4 모듈 전환 완료: `src/app.js` 삭제, 팩 1 `descriptor.js`+`index.js`+`host/` 19레인 신설, `scripts/lib/vfs.js` 이동, 표준 정리와 브라우저 패리티 마감 |
| Wave 4 이후 (6팩 모더니제이션) | `9feb13614`–`facf59d37` + 후속 정리 | `platform/render565` 승격 및 팩 1–4 Draw-List IR/`Fb565` 전환, 팩 5–6 지연 로드 `?inspect=1` 검수 패널·풀링·ARM32 패리티, `active-pack`/`packs/rop{1..4}-pack` 분리로 다중 팩 청크 0건 달성 |

최종 형태는 "모놀리스 호스트 위에 팩별 분기"가 아니라 "얇은 진입 라우터 + 팩별 지연 청크 + 공용 런타임/플랫폼 커널"이다. 팩 1 역시 다른 팩과 대칭으로 `bootPack1()` 런처를 통해 뜬다(§4.1).

## 3. 계층 구조와 의존 방향(DAG)

### 3.1 허용된 의존 방향

```mermaid
flowchart TD
    HTML["public/index.html"] --> ENTRY["src/entry.js - 정적 리터럴 동적 import() 라우터"]
    ENTRY --> P1["src/packs/rop1/index.js - bootPack1()"]
    ENTRY --> P2["src/packs/rop2/index.js - bootPack2()"]
    ENTRY --> P3["src/packs/rop3/index.js - bootPack3()"]
    ENTRY --> P4["src/packs/rop4/index.js - bootPack4()"]
    ENTRY --> P5["src/packs/rop5/index.js - bootPack5()"]
    ENTRY --> P6["src/packs/rop6/index.js - bootPack6()"]
    P1 --> HOSTUI["host/ 레인과 ui/·render/ 레인"]
    P2 --> HOSTUI
    P3 --> HOSTUI
    P4 --> HOSTUI
    P5 --> HOSTUI
    P6 --> HOSTUI
    HOSTUI --> CORE["core/ - VM 어댑터와 도메인 코어"]
    P1 --> RT["src/runtime/ - ports와 shell과 lifecycle과 browser-ports와 runtime"]
    P2 --> RT
    P3 --> RT
    P4 --> RT
    P5 --> RT
    P6 --> RT
    RT --> PLAT["src/platform/ - contracts와 primitives와 adapters와 event-vm과 shell과 ui-stack과 render565"]
    CORE --> PLAT
```

읽는 법:

- `public/index.html`의 유일한 게임 스크립트 태그는 `src/entry.js`다. `src/entry.js`는 팩을 정적 리터럴 동적 `import()`로만 지연 로드하므로, 어떤 팩도 다른 팩의 청크를 끌고 오지 않는다.
- 팩 진입점(`src/packs/ropN/index.js`)은 `descriptor`와 플러그인을 선언하고 `bootPackN()` 런처를 노출할 뿐, 실제 호스트는 `host/` 레인에 있다.
- 팩 내부에서는 `host/`·`ui/`·`render/`가 `core/`를 쓰고, `core/`에서 아래로 내려간다.
- 공용 런타임 `src/runtime/`은 팩과 플랫폼 사이에 서서 포트 번들, 셸, 라이프사이클을 소유한다.
- 최하위 `src/platform/`은 팩을 모르는 순수 커널이다. 위쪽이 아래쪽을 참조하는 방향만 허용된다.

### 3.2 기계 검증 불변조건

`scripts/qa-static.mjs --complexity-strict`가 다음 불변조건을 검증한다.

- **교차 팩 import 0건** — 어떤 `src/packs/ropN/`도 다른 팩 디렉터리를 import 하지 않는다.
- **Tarjan SCC 사이클 0건** — 모듈 의존 그래프에 강결합 컴포넌트(순환 참조)가 없다.
- **계층 역전 0건** — 라이브 측정 `layerInversions: 0` (0 legacy / 0 new). 동결 기준선도 `0`이다.
- **도달 불가 `src/` 파일 0건** — 라이브 측정 `unreachableSrc: 0` (0 legacy / 0 new). 동결 기준선도 `0`이다.

라이브 아키텍처 요약(`qa-static.mjs --complexity-strict` 실측, `811 / 173 / 67 / 877 / 0 / 0`)은 다음과 같다. 복잡도 요약은 876파일, 41,235 fns, 334 legacy-over, 0 regressed, 0 new-over다.

| 항목 | 값 |
|---|---:|
| `srcFiles` | 811 |
| `packCoreFiles` | 173 |
| `entryRoots` | 67 |
| `reachableModules` | 877 |
| `layerInversions` | 0 |
| `unreachableSrc` | 0 |

`scripts/arch-baseline.json`은 동결된 Wave 4 래칫 기준선(`675 / 168 / 67 / 741 / 0 / 0`, 스키마 `qa-static-arch-baseline/1`)을 그대로 유지한다. 위 라이브 수치는 그 기준선과 별도로 측정·기록되며, 기준선 파일 자체는 갱신하지 않는다.

타입 검사 진입점도 이 구조를 반영한다. `tsconfig.check.json`은 `checkJs: false`의 느슨한 검사로 플랫폼 계약·프리미티브 일부·런타임 5파일·팩 진입점/설명자·`src/entry.js`·`src/game/registry.js`·`src/game/series-list.js` 등을 포함하고, `tsconfig.strict.json`은 `strict: true`로 런타임 5파일, `src/platform/contracts/patch-policy.js`, `ui-stack/` 3파일, 팩 5·6 `form-tree`/`tree-painter`, 팩 1 `descriptor.js`, 팩 2·3·6 `host/state.js`, `tests/helpers/runtime-mock-ports.js` 등 엄격 부분집합만 검사한다.

## 4. 모듈 아키텍처 심층

### 4.1 진입 라우터와 레지스트리 분리: `src/entry.js`, `src/game/active-pack.js`, `src/game/registry.js`, `src/game/series-list.js`

[`src/entry.js`](../src/entry.js)는 페이지의 유일한 게임 스크립트다. 정적 import는 표시 목록 [`src/game/series-list.js`](../src/game/series-list.js)(import 없는 순수 데이터)와 선택 화면 [`src/ui/game-select.js`](../src/ui/game-select.js)의 `mountComingSoon`·`mountSeriesSelector`·`shouldShowFrontDoor`뿐이다. 즉 선택 화면의 모듈 그래프에는 엔진 모듈도, 레지스트리도, 게임 데이터도 들어가지 않는다.

- 선택 화면 조건: 정식 게임 선택이 없는 URL(맨 URL, `?select=...`, 또는 1..99가 아닌 `game` 값)이면 `shouldShowFrontDoor`가 시리즈 선택 화면을 띄운다.
- 팩 디스패치: `parseCanonicalGameId()`로 정규 `?game=` 값을 읽고, 팩별로 정적 리터럴 동적 `import()`를 수행한다. `?game=2` → `bootPack2()`, `?game=3` → `bootPack3()`, `?game=4` → `bootPack4()`, `?game=5` → `bootPack5()`, `?game=6` → `bootPack6()`, 그 외(기본값) → 팩 1 부트.
- 미등록 정식 값(`?game=7..99`)은 어떤 팩도 로드하지 않고 `mountComingSoon`을 직접 마운트한다.
- 팩 1 부트는 `src/runtime/runtime.js`의 `resolvePackSelection()`으로 `patchMode`를 해석해 `src/packs/rop1/core/patches/policy.js`의 `setActivePatchPolicy()`에 적용한 뒤 `bootPack1({ search, patchMode })`를 호출한다. 팩 1도 이제 다른 팩과 같은 `bootPackN()` 패턴을 쓴다.

팩별 구체값(데이터 베이스, 부트 파일, 오피코드 너비, 엔딩 수, 미니게임 경계, 오디오 이름 템플릿, 저장 네임스페이스, 스프라이트/폰트/카탈로그 문법 ID)은 이제 팩별 스펙 모듈 `src/game/packs/rop{1..4}-pack.js`(예: [`src/game/packs/rop1-pack.js`](../src/game/packs/rop1-pack.js))에 있고, 런타임 상태는 [`src/game/active-pack.js`](../src/game/active-pack.js)가 맡는다. `active-pack.js`는 팩 모듈을 import 하지 않는 런타임 상태·방향·선택 전용 모듈로, import는 `series-list.js`만 한다. [`src/game/registry.js`](../src/game/registry.js)는 하위호환 재노출(re-export) 배럴로 보존돼 기존 주요 심볼(`ROP1_PACK`…`ROP6_PACK`, `SERIES_PACKS`, `getGamePack(id)`, `getPackOrientation(pack)`, `parseGameSelection(search)`, `resolveGamePackFromSearch(search)`, `setActiveGamePack()`/`getActiveGamePack()`)을 그대로 제공한다. 표시 목록과 팩이 어긋나면 테스트가 실패하며, 이 구조는 VM·`src/app.js`(삭제됨)·팩 렌더러를 import 하지 않는다.

공용 셸·진입 청크가 팩 오피코드 그래프를 끌지 않도록, [`src/platform/shell/host-shell.js`](../src/platform/shell/host-shell.js), [`src/runtime/shell.js`](../src/runtime/shell.js), [`src/runtime/browser-ports.js`](../src/runtime/browser-ports.js)는 팩 스펙이 아닌 `active-pack.js`를 import 한다. 그 결과 공용 셸·엔트리 청크는 팩 오피코드 그래프를 0건 포함하고, `esbuild`는 다중 팩 청크를 **0건**으로 냅니다(§4.7).

[`src/game/series-list.js`](../src/game/series-list.js)의 `SERIES_LIST`는 선택 화면 전용 표시 목록(`id`·`title`·`subtitle`·`orientation`·`playable`)으로, import가 전혀 없다. 덕분에 앞문(프론트 도어)은 어떤 게임 데이터도 로드하지 않고 선택 화면을 그릴 수 있다.

### 4.2 공용 런타임 커널: `src/runtime/` (5파일)

| 파일 | 역할 | 핵심 심볼 |
|---|---|---|
| `src/runtime/ports.js` | 동결 포트 계약과 검증/생성기 | `RUNTIME_PORT_NAMES`, `validateRuntimePorts()`, `createRuntimePorts()`, `createNoopDiagnosticPort()` |
| `src/runtime/shell.js` | 팩 중립 브라우저 셸(문서 속성, 좌표 투영, 방향·전체화면·오류 경계) | `createGate()`, `applyPackDocumentAttributes()`, `collectShellDomRefs()`, `createFrameErrorController()`, `createOrientationController()`, `navigateToPackSelector()` |
| `src/runtime/lifecycle.js` | 페이지 라이프사이클과 프레임/인터벌 스케줄러 | `bindRuntimeLifecycle()`, `createDeadlineRafLoop()`, `createDynamicIntervalLoop()` |
| `src/runtime/browser-ports.js` | 실제 브라우저 위에 6대 포트를 조립 | `createBrowserPorts()`, `buildMediaPort()`, `buildSurfacePort()`, `buildInputPort()`, `buildOfflineStoragePort()`, `buildNetPort()`, `buildDiagPort()` |
| `src/runtime/runtime.js` | 팩 런타임 커널 본체 | `resolvePackSelection()`, `createPackRuntime()` |

**포트 번들.** `src/runtime/ports.js`는 여섯 개의 동결 포트(`media`, `input`, `surface`, `storage`, `net`, `diag`)로 이뤄진 `RuntimePorts` 번들을 정의한다. 각 포트는 완성 메서드 집합을 검증받아 `Object.freeze`로 동결되며, 호출자는 포트를 교체해 헤드리스로 주입할 수 있다. `storage` 포트는 오프라인 전용이며 계정(account) 필드를 실으면 거부된다.

설계 단계의 "8대 포트" 명칭(Host, Clock, Input, Audio, Storage, Render, OfflineService, Diagnostic)은 현재 6포트 번들로 수렴했다. 매핑은 다음과 같다: Audio → `media` 포트, Input → `input` 포트, Render → `surface` 포트, Storage → `storage` 포트, OfflineService/자산 전송 → `net` 포트(`AssetNetPort`), Diagnostic → `diag` 포트, Clock → `src/runtime/lifecycle.js`의 스케줄러와 프리미티브 `frame-clock.js`, Host(셸) → `src/runtime/shell.js`와 `src/platform/shell/host-shell.js`. 실행 코드 기준 포트 수는 **6개**이며, 이 표는 설계 명칭과 구현의 대응을 기록한 것이다.

**런타임 커널.** `createPackRuntime({ plugin, ports, portOptions, options, win, doc })`는 ① `resolvePackSelection()`으로 `?game=`·`?select`·`?inspect=`·`?patch=`를 해석하고, ② 포트가 없으면 `createBrowserPorts()`로 브라우저 번들을 만들거나 있으면 `validateRuntimePorts()`로 검증하며, ③ 팩 플러그인을 인스턴스화하고, ④ `bindRuntimeLifecycle()`으로 페이지 수명주기를 묶고, ⑤ 실패한 부트는 롤백하며 결정적으로 해제(`dispose`)한다. 반환되는 커널 객체는 `boot()`·`step()`·`paint()`·`handleInput()`·`getSnapshot()`·`dispose()`를 노출한다.

팩 진입점(`src/packs/ropN/index.js`)은 이 커널 위에 `createPackPlugin({ descriptor, create })`로 선언적 플러그인을 만들고 `bootPackN()`으로 부트한다. 팩 5처럼 브라우저 기본값(IndexedDB 저장소)을 런처가 지정하는 팩도 있다.

### 4.3 플랫폼 커널: `src/platform/` (38파일)

| 하위 디렉터리 | 파일 수 | 내용 |
|---|---:|---|
| `contracts/` | 2 | 팩 플러그인 계약과 패치 정책 상태 기계 |
| `primitives/` | 18 | 순수 프리미티브(§4.3.2) |
| `adapters/` | 5 | 브라우저/자산 어댑터(§4.3.3) |
| `event-vm/` | 1 | 팩 1–4 공용 EventMgr VM 조합 코어 |
| `shell/` | 3 | 공용 브라우저 셸, 표면 계약, 대사 페이지네이션 |
| `ui-stack/` | 3 | 폼 스택, 프리페치 게이트, 텍스트 레이아웃 |
| `render565/` | 6 | 팩 1–4 공용 RGB565 Draw-List IR·프레임버퍼(§4.3.5) |
| **합계** | **38** | |

#### 4.3.1 계약 (`contracts/`)

- [`src/platform/contracts/pack-plugin.js`](../src/platform/contracts/pack-plugin.js): `VALID_PACK_IDS`(1..6), `validatePackDescriptor()`/`createPackDescriptor()`, `validatePackPlugin()`/`createPackPlugin()`, `validatePackInstance()`. `PackDescriptor`는 `id`·`slug`·`title`·`logical.{width,height}`·`orientation`·`dataBase`·`audioBuses`·`storageNamespace`를 검증하고 동결한다. 팩 인스턴스는 `boot`·`step`·`paint`·`handleInput`·`onLifecycle`·`getSnapshot`·`dispose`를 갖춰야 한다.
- [`src/platform/contracts/patch-policy.js`](../src/platform/contracts/patch-policy.js): `PATCH_MODES`(`strict-original`, `patched`), `parseApprovedIds()`(정규 ID `/^ROP[1-6]-[BD]\d+$/` 파싱), `createPatchPolicy()`/`createPatchPolicyFactory()`, 활성 정책 저장소, 텔레메트리 적용. 상태 기계와 파서는 여기 있고, 팩별 `policy.js`는 기본값과 공개 이름만 소유한다.

#### 4.3.2 프리미티브 18종 (`primitives/`)

순수 프리미티브로, 브라우저 전역·DOM·Node·팩 import가 없고, 모듈 간 참조가 필요하면 같은 `primitives/` 내부만 참조한다(예: `binary.js` → `base64.js`, `catalog-csv.js` → `binary.js`·`cp949.js`).

| 모듈 | 역할 |
|---|---|
| `errors.js` | `PackError` 등 안정 코드 기반 오류 계층 |
| `base64.js` | RFC 4648 Base64/Base64url 코덱 |
| `binary.js` | 이진·16진·정수·직사각형 프리미티브, `BinaryReader` |
| `bitbank.js` | 비트 패킹 스위치 뱅크(2비트 MSB / 1비트 LSB 도메인 구분) |
| `frame-clock.js` | 고정 스텝 프레임 클록 누적기(기본 50ms) |
| `viewport.js` | 뷰포트 핏, 포인터→논리 좌표 투영, 맵 카메라 기하 |
| `save-archive-zip.js` | 세이브 아카이브 ZIP, CRC-32, SHA-256, bounded inflate |
| `alpha-domains.js` | 알파 도메인(퍼센트/바이트) 검증·변환 가드 |
| `anchors.js` | 네이티브 앵커 산술(`GM_CalcAnchor` 계열) |
| `catalog-csv.js` | `[u16 size][body]` 이진 CSV 리더와 카탈로그 질의 |
| `cfl-draw.js` | `cflGraphics` 블릿 기하와 Canvas2D 페인터(팩 5·6) |
| `cfl-script.js` | `cflScript`(`script000.png`) 컨테이너 프레이머와 커맨드 워커(팩 5·6) |
| `cp949.js` | CP949 디코더/인코더 |
| `hnf-font.js` | HNF 비트맵 폰트 헤더와 행 스왑 정규화(팩 2·3) |
| `ftt-container.js` | `ftt\0` 컨테이너 파서와 이미지셋 픽셀 코덱(팩 5·6) |
| `lzma.js` | LZMA1 raw/alone 디코더 |
| `rgb565.js` | RGB565 색상·블렌딩(18모드)·HSB565 프리미티브 |
| `raster565.js` | RGB565 표면 래스터화와 와이드 파트 이펙트 블릿 |

#### 4.3.3 어댑터 (`adapters/`)

- `ftt-asset-loader.js` — `createFttAssetLoader()`: `ftt` 컨테이너·핫 JSON 자산 로더(LRU 캐시와 인플라이트 병합, 팩 5·6).
- `nearest-presenter.js` — `rop1NearestPresenterFor()`·`rop2NearestPresenterFor()`: 네이티브 화면 텍스처의 물리 프레젠테이션(근접 필터).
- `resource-scope.js` — `ResourceScope`, `BoundedAssetCache`, `releaseDrawable()`, `PACK_MEMORY_BUDGET_BYTES`, `packMemoryBudget()`: 결정적 자원 해제와 바운드 캐시.
- `storage-idb.js` — `createIndexedDbBackedStorage()`: IndexedDB 백킹 동기 미러 저장소(팩 5 기본값).
- `storage-local.js` — `createLocalStoragePort()`, `createMemoryStorage()`, `probeBrowserStorage()`: Web Storage 어댑터와 인메모리 폴백.

#### 4.3.4 셸 (`shell/`)과 UI 스택 (`ui-stack/`)

- [`src/platform/shell/host-shell.js`](../src/platform/shell/host-shell.js): `createHostShell()`과 `navigateToPackSelector()` 등 팩 중립 DOM/뷰포트/입력/방향/전체화면/오류 경계. 팩을 import 하지 않는다.
- [`src/platform/shell/surface-contract.js`](../src/platform/shell/surface-contract.js): `SURFACE_ADAPTER_LIFECYCLE`(mount·tick·paint·handlePointer·handleClientPointer·handleKey·dismiss·unmount·status), `makePublisher()`, `callSeam()`, `clientPointer()`, `jsonCap()`, `bankText()`, `validateSurfaceAdapter()`.
- [`src/platform/shell/dialogue-pager.js`](../src/platform/shell/dialogue-pager.js): `createDialoguePager()`, `splitLayoutPages()`, `selectDialoguePage()` — 다페이지 대사 페이지네이션.
- [`src/platform/ui-stack/form-stack.js`](../src/platform/ui-stack/form-stack.js): `createFormStack()` — 렌더러 비의존 모달/폼 스택 상태 기계.
- [`src/platform/ui-stack/prefetch-gate.js`](../src/platform/ui-stack/prefetch-gate.js): `createAsyncFormPrefetchGate()` — 에셋별 준비 게이트(중복 로드 병합, 준비/실패 캐시). 팩 6 `host/assets-prefetch.js`가 이를 공유한다.
- [`src/platform/ui-stack/text-layout.js`](../src/platform/ui-stack/text-layout.js): `utf8Step()`·`advanceCursor()`·`wrapUtf8Bytes()`·`totalLineHeight()` 등 팩 5·6(`libmyst`/`libmyst2`) 공유 타이포그래피. 팩 5·6의 `FormTree`/`TreePainter`가 이 스택 위에 선다.

#### 4.3.5 렌더565 (`render565/`)

팩 1–4가 공유하는 RGB565 렌더 커널이다(6파일). [`src/platform/render565/fb565.js`](../src/platform/render565/fb565.js)는 `Rop1..4Fb565` 프레임버퍼를, [`src/platform/render565/draw-list.js`](../src/platform/render565/draw-list.js)는 Draw-List IR을 소유한다. `draw-list.js`의 공용 심볼은 `createStructuredDrawList`/`isStructuredDrawList`/`summarizeStructuredDrawList`/`executeStructuredDrawList`이며, 팩별 렌더 코드는 이 IR을 구성하고 순수 Node에서도 렌더·검수할 수 있게 실행한다. 나머지 파일은 [`png565.js`](../src/platform/render565/png565.js)(PNG565 인코딩), [`asset-store.js`](../src/platform/render565/asset-store.js)(자산 저장소), [`presenter.js`](../src/platform/render565/presenter.js)(표면 제시), [`index.js`](../src/platform/render565/index.js)(공용 진입점)다.

### 4.4 두 엔진 패밀리

| 패밀리 | 팩 | VM/스크립트 실행 | UI/렌더 특징 |
|---|---|---|---|
| EventMgr VM 패밀리 | 팩 1–4 | `src/platform/event-vm/vm-core.js`의 `createEventVmCore(host, config)` 직접 조합 + 팩별 얇은 어댑터 `src/packs/ropN/core/vm.js` | 공용 `platform/render565/` Draw-List IR + `Rop1..4Fb565` 프레임버퍼, 순수 Node 렌더·검수, HNF/EFont/RGB565 프리미티브 공유 |
| cflScript 패밀리 | 팩 5–6 | 팩별 독립 `src/packs/ropN/core/vm.js`(`cflScript` 컨테이너/커맨드 워커) | HD Canvas2D 유지(32비트 RGBA·TrueType·Photoshop 블렌드), `FormTree`/`TreePainter`, 풀링 캔버스, 지연 로드 `?inspect=1` 검수 패널 |

**EventMgr VM 조합 코어.** [`src/platform/event-vm/vm-core.js`](../src/platform/event-vm/vm-core.js)의 `createEventVmCore(host, config)`는 슈퍼클래스 심 없이 직접 조합한다. 팩 중립 이벤트 FIFO, 조건 트리 평가기, 대기 상태 기계, 이펙트 아웃박스, 맵 진입/드레인 수명주기, 스냅샷/직렬화 투영, 입력 정규화를 소유하며, 팩 상수·`ROP*-B*` 패치·`gamePack.id === N` 분기를 갖지 않는다. `src/game/`, `src/render/`, `src/ui/`, `src/packs/`에서 import 하지 않고 브라우저 전역도 참조하지 않는다. UI·렌더는 공용 `platform/render565/` Draw-List IR과 `Rop1..4Fb565` 프레임버퍼를 팩 1–4가 공유하며, 그 IR 덕분에 브라우저 없이 순수 Node에서 렌더·검수할 수 있다. 팩 1 부트(`src/packs/rop1/host/boot.js`)는 이제 항상 `Rop1Renderer`를 생성하고 레거시 `Renderer`는 만들지 않으며, 보호되는 `src/render/renderer.js`는 그대로 두고 순수 헬퍼 `flashlightRadiusFor`만 `room-paint.js`가 import 한다.

**cflScript + FormTree/TreePainter + FTT/SLM 패밀리.** 팩 5·6은 억지 통합 없이 독립 VM을 유지한다. 공유되는 것은 프리미티브(`cfl-script.js`, `cfl-draw.js`, `ftt-container.js`, `lzma.js`)와 어댑터(`ftt-asset-loader.js`), UI 스택(`form-stack.js`, `prefetch-gate.js`, `text-layout.js`)이다. 팩 5는 `src/packs/rop5/ui/form-tree.js`의 `createRop5FormTree()`와 `src/packs/rop5/render/tree-painter.js`의 `createRop5TreePainter()`를, 팩 6은 `src/packs/rop6/ui/form-tree.js`와 `src/packs/rop6/render/tree-painter.js`(`createRop6TreePainter()`)를 둔다. 유지형(retained) 트리는 프레임을 새로 구축하지 않고 수화(hydration)와 더티 추적만 갱신한다. 팩 6 자산 전송은 SLM 인덱스/레코드와 디코드 워커(`src/packs/rop6/resources/decode-worker.js`)를 거친다.

HD Canvas2D는 32비트 RGBA·TrueType·Photoshop 블렌드를 위해 의도적으로 유지한다. 팩 5·6은 scratch/readback/raster 캔버스를 풀링하고, 팩 5는 틴트(tint) LRU를, 팩 6은 프레임 고정(frame-pinned) `Rop6FrameImageCache`와 원자적(atomic) compact-span 복구를 둔다. `?inspect=1` 검수 패널(`ui-audit-mount.js`, `ui-audit-panel.js`)은 코드분할된 지연 로드 DOM/SVG 패널로, 일반 게임플레이 청크와 분리된다. 절차는 [팩 5 화면 검수 가이드](rop5-inspection-plan.md)와 [팩 6 화면 검수 가이드](rop6-inspection-plan.md)에 정리했다.

팩별 세부 구조는 [6팩 총람](PACKS_OVERVIEW.md)에 정리했다.

### 4.5 팩 플러그인 대칭 구조

모든 팩은 같은 골격을 공유한다.

```text
src/packs/ropN/
  descriptor.js   # ROPN_DESCRIPTOR (createPackDescriptor)
  index.js        # ROPN_PLUGIN (createPackPlugin) + bootPackN()
  host/           # 세션·부트·스택·프레임 루프·메뉴·입력·저장 레인
  core/           # VM 어댑터, 도메인 코어, patches/policy.js
  render/ ui/ resources/   # 팩 2–6 (팩 1은 공용 도메인 모듈을 함께 사용)
```

- 설명자(`descriptor.js`)는 `id`·`slug`·`productSlug`·`title`·`subtitle`·`logical`·`orientation`·`dataBase`·`audioBuses`·`storageNamespace`를 선언한다. 예: 팩 1 `assets/`·`roomofprey.`·`bgm`/`sfx`, 팩 5 `assets5/`·`roomofprey5.`·`bgm`/`sfx`/`voice`, 팩 6 `assets6/`·`roomofprey6.`(극장 키 `rop6.theater.dat.v1` 병용).
- 진입점(`index.js`)은 `createPackPlugin`으로 플러그인을 만들고, 런타임 커널로 부트하는 `bootPackN()`을 노출한다. 브라우저 포트 기본값(예: 팩 5의 IndexedDB `roomofprey5-saves`)도 런처가 정한다.
- 팩 1은 예외적으로 `src/game/`, `src/render/`, `src/resources/`, `src/ui/`, `src/minigames/`의 공용 도메인 모듈을 함께 쓴다(예: `src/packs/rop1/host/options-saves.js`가 `src/game/vm.js`의 `GameSession`을 사용). 팩 1 팩 디렉터리 자체는 `descriptor.js`·`index.js`·`host/` 19레인·`core/patches/` 6파일로 이뤄진다.
- 팩별 JS 파일 수는 `rop1` 38, `rop2` 90, `rop3` 103, `rop4` 170, `rop5` 124, `rop6` 148이다.

### 4.6 통합 선언적 PatchPolicy

승인된 거동 보정은 전 팩이 같은 상태 기계로 게이팅된다.

- 공용 상태 기계: [`src/platform/contracts/patch-policy.js`](../src/platform/contracts/patch-policy.js) (`createPatchPolicy()`, `PATCH_MODES`, `parseApprovedIds()`, `createActivePolicyStore()` 등).
- 모드: `patched`(기본값, 승인 보정 활성화 + 구조화 `patchFired({ id, site, detail })` 텔레메트리)와 `strict-original`(보정 우회, 원본 바이너리 거동 재현, 패치 이벤트 0건).
- 팩별 진입 파일: `src/packs/rop1/core/patches/policy.js`부터 `src/packs/rop6/core/patches/policy.js`까지 6개. 공통 계약 위에서 팩별 기본 정책·카탈로그·공개 이름만 소유한다.
- 팩 1: `policy.js`는 얇은 계약(`DEFAULT_PATCH_POLICY`, `STRICT_ORIGINAL_POLICY`, `getActivePatchPolicy()`/`setActivePatchPolicy()`)이고, 대사·카탈로그·도움말·스크립트 오버레이는 같은 폴더의 `dialogue-overlay.js`·`catalog-overlay.js`·`help-overlay.js`·`script-overlay.js`가 맡는다. 범위 `ROP1-B01..B410`의 카탈로그 사이트 **403개**(숫자 간격 포함)가 100% 게이팅된다.
- 팩 2–6 카탈로그 규격: `ROP2-B01..B26`(26), `ROP3-B01..B35`+`ROP3-D1`(36), `ROP4-B01..B44`+`ROP4-D01..D02`(46), `ROP5-B01..B22`(22), `ROP6-B01..B24`(24). `D` 계열은 오프라인 서비스 결정이다(팩 3 `ROP3-D1`, 팩 4 `ROP4-D01` 로컬 응답·`ROP4-D02` 에피소드 패치 상태 리맵).
- 모든 ID는 `/^ROP[1-6]-[BD]\d+$/` 정규식을 따르며, 차등 하네스(`tools/diff-harness/comparator.mjs`)의 write-set 계약과 같은 형태의 텔레메트리를 발행한다.

### 4.7 코드분할 빌드와 패키징: `scripts/build.mjs`

[`scripts/build.mjs`](../scripts/build.mjs)는 `esbuild@0.28.2`를 정본 번들러로 쓰는 코드분할 파이프라인이다.

- 진입점: `src/entry.js`와 팩 6 디코드 워커 `src/packs/rop6/resources/decode-worker.js`. `esbuild`의 `--splitting`이 정적 리터럴 동적 `import()` 경계를 따라 팩별 지연 청크를 분리한다(`bundle: true`, `format: 'esm'`, `target: 'es2022'`, `entryNames: '[name].[hash]'`, `chunkNames: 'chunk.[hash]'`).
- 산출물: 현재 `dist/b/`에 **42개** 파일 / **9,382,458 B**(엔트리 번들 + 디코드 워커 번들 + 팩별 지연 청크들, `esbuild@0.28.2`, `--splitting`). `dist/src/` 같은 원본 통복사는 폐지됐고, 개발 서버(`npm run dev`)만 원본 ESM을 직접 서빙한다.
- 다중 팩 청크 **0건**: `active-pack`/`packs/rop{1..4}-pack` 분리(§4.1)로 팩 2·3·4 coupling이 제거됐고, 공용 셸·엔트리 청크는 팩 오피코드 그래프를 싣지 않는다. `rop1` 번들은 `src/packs/rop1/host/boot.js`의 미사용 `new Renderer(...)` 정적 import를 제거해 `2,701,843 B`에서 `2,620,611 B`(-81,232 B)로 줄었다(보호되는 `src/render/renderer.js`는 그대로 두고, 순수 헬퍼 `flashlightRadiusFor`만 `room-paint.js`가 import 한다).
- 지연 검수 청크 격리: Pack 5 `ui-audit-mount`(`59,600 B`, 3파일)와 Pack 6 `ui-audit-mount`(`115,216 B`, 5파일)는 `?inspect=1` 전용으로 코드분할돼 일반 게임플레이 청크와 분리된다.
- 매니페스트: `dist/pack-manifest.v2.json`(`schema: "rop.pack-manifest/2"`)이 전 팩 공급 파일의 바이트 수와 SHA-256 핀을 결정적으로 기록한다. 팩 5·6 트리는 매니페스트가 명명한 파일만 바이트 단위로 검증해 복사한다.
- 서비스 워커: `public/sw.js` 템플릿의 `__ROP_BUILD_ID__`/`__ROP_PRECACHE__`를 스탬프해 `dist/sw.js`를 만들고, `dist/index.html`의 엔트리 태그를 번들 파일로 재작성한다. 스코프는 사이트 루트로 한정된다.
- 배포 프로파일: `--packs=1,2,3,4,5,6`와 `--audio=all|reachable|core|none`. 배포 기준 프로파일은 `--audio=core`로, 전체 사이트가 **`< 1 GiB`**(`SITE_LIMIT = 1_073_741_824`) 안에 들어간다. 원본 자산 삭제는 빌드 필터로만 이뤄지며 원본 트리는 보존된다.

### 4.8 보류 경계: 클라우드 세이브

클라우드 세이브는 **영구 보류(미배선)** 상태다. [`src/storage/cloud-saves.js`](../src/storage/cloud-saves.js)와 `server/*`(예: `server/save-worker.js`)는 저장소에 보존·검증되지만, `src/entry.js`와 팩 청크에는 배선되지 않는다. 런타임 포트 `storage`도 오프라인 전용이다. 구조와 유예 경계는 [ROP1 계정 세이브](ROP1_CLOUD_SAVES.md)에 정리돼 있다.

## 5. 관련 문서

| 문서 | 내용 |
|---|---|
| [문서 허브](README.md) | 전 문서 색인과 역할별 읽기 경로 |
| [6팩 총람](PACKS_OVERVIEW.md) | 팩별 해상도·자산·`host/` 레인·PatchPolicy 총람 |
| [개발·운영](DEVELOPMENT.md) | 실행·빌드·테스트 명령과 호스트 입력 정책 |
| [QA·검증](QA_AND_VERIFICATION.md) | Domain A/B/C 검증 절차와 릴리스 게이트 |
| [자산·KB](EXTRACTED_ASSETS.md) | 추출 자산 계약과 `< 1 GiB` 배포 프로파일 |
| [잘린 게임 컨텐츠 카탈로그](CUT_CONTENT_CATALOG.md) | 팩 1–6 미사용·잘린 컨텐츠 보존 목록 |
| [ROP1 계정 세이브](ROP1_CLOUD_SAVES.md) | 보류 중인 클라우드 세이브 경계 |
| [팩 5 화면 검수 가이드](rop5-inspection-plan.md) | 팩 5 `?inspect=1` 화면 검수 패널과 절차 |
| [팩 6 화면 검수 가이드](rop6-inspection-plan.md) | 팩 6 `?inspect=1` 화면 검수 패널과 절차 |
