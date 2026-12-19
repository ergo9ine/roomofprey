# 검은방 · 회색도시 웹 포팅 (Room of Prey Web)

검은방 1~4 · 회색도시 1~2 **전 6팩**(`?game=1..6`, `?select=1`)을 추출 자산으로 브라우저에서 직접 플레이하는 **순수 JavaScript(ESM) + Canvas2D 브라우저 네이티브 클린룸 웹 포팅**이다. 웹 애플리케이션에는 **ARM 에뮬레이터도, Android 런타임도 포함되지 않는다** — 원본 바이트코드 실행이 아닌, 추출된 게임 자산 위에서 새로 쓴 JS 엔진·렌더러·호스트가 작품을 구동한다.

- **라우팅과 코드 분할**: [src/entry.js](src/entry.js)의 정적 리터럴 동적 `import()` 라우터가 `src/packs/rop1..6/`(`descriptor.js`, `index.js`, `host/`, `core/`, `render/`, `ui/`, `resources/`)를 팩별 지연 청크로 분리하고, 공유 커널 `src/runtime/` · `src/platform/` 위에 얹는다. 전체 `src/**/*.js`는 **714파일**(실측)이며, 레거시 `src/app.js`는 영구 퇴역했고 교차 팩 import는 **0건**이다.
- **PatchPolicy 게이팅**: 선언적 `PatchPolicy`(`patched` / `strict-original`)가 Packs 1–6의 모든 원본 거동 개선을 명시적 규칙으로 게이팅한다. 기본값은 승인된 개선을 적용하고, `strict-original`은 원본 동작을 재현한다.
- **단일 정적 빌드**: [scripts/build.mjs](scripts/build.mjs)(`esbuild@0.28.2`)의 코드분할 정적 빌드는 `--packs=1,2,3,4,5,6 --audio=core` 프로파일로 전 6팩 **`< 1 GiB`** 오프라인 배포 사이트를 만든다.
- **3-도메인 기계적 검증**: Domain A(정적·단위·계약), Domain B(ARM32/Thumb-2 CPU–JS 차등 오라클 + Pack 5 ARM32 Unicorn UI·다중 틱 이벤트 패리티 하네스), Domain C(Playwright Chromium 헤드리스/실브라우저 검증)로 나눠 패리티를 기계적으로 증명한다(§검증 참조).

## 빠른 시작 · 프로덕션 빌드

필요 조건은 Node.js `^22.13.0 || >=24`이며([package.json](package.json) `engines`), 자산 추출·오라클·감사 도구에는 Python 3를 선택적으로 쓴다([scripts/run-python.mjs](scripts/run-python.mjs) 경유).

```powershell
npm ci
npm run dev
```

| 주소 | 용도 |
|---|---|
| `http://127.0.0.1:4180/?select=1` | 시리즈 선택 화면 (`game` 미지정·비정규 값도 선택 화면으로 이동) |
| `http://127.0.0.1:4180/?game=1` ~ `/?game=6` | 작품 바로 열기 |
| `http://127.0.0.1:4180/?inspect=1` | 진단 인스펙터 ([src/devtools/inspector.js](src/devtools/inspector.js) 지연 로드) |

`npm run dev`는 `src/` 원본 ESM을 직접 서빙하는 개발 서버다(포트 `4180`, `PORT` 환경변수로 변경 가능).

```powershell
npm run build
node scripts/build.mjs --packs=1,2,3,4,5,6 --audio=core
npm run preview:pages -- --strict-subpath
```

- [scripts/build.mjs](scripts/build.mjs)는 `esbuild@0.28.2`와 `--splitting`으로 [src/entry.js](src/entry.js)와 `src/packs/rop6/resources/decode-worker.js`를 코드분할해 `dist/b/`에 팩별·공용·워커 지연 청크를 생성하고, 스탬프된 `dist/sw.js`, 재작성된 `dist/index.html`, 통합 `dist/pack-manifest.v2.json`을 함께 낸다. 추적 중인 `public/assets*/manifest.json` 원본은 무수정으로 유지되며, 빌드는 그 기록에 이름이 적힌 바이트만 검증해 복사한다.
- `--packs=1,2,3,4,5,6`은 배포 팩을, `--audio=all|reachable|core|none`은 배포 오디오 투영을 고른다. 전 6팩 + `--audio=core` 조합이 **`< 1 GiB`** 단일 사이트 배포 프로파일이며, 배포 투영에서 제외하더라도 원본 자산 트리는 삭제하지 않는다(원본 자산 삭제 0건).
- `npm run preview:pages -- --strict-subpath`는 포트 `4181`에서 `dist/`를 `/roomofprey/` 서브경로로만 서빙해 서브패스 기준 경로 계약을 엄격히 검증한다.

## 전 6팩 라인업 (Pack 1–6 Matrix)

| ID | 작품 · 진입점 | 방향 / 논리 해상도 | 추출 자산 | 팩 모듈 JS | PatchPolicy | 감사 · 개선 원장 |
|---:|---|---|---|---|---|---|
| 1 | **검은방** ([index](src/packs/rop1/index.js) · [descriptor](src/packs/rop1/descriptor.js)) `/?game=1` | 세로 `240×400` | `public/assets/` **719파일** · 7,910,140 B (~7.5 MiB) | `host/` 20 · `core/` 6 · `render/` 0 · `ui/` 0 · `resources/` 0 — 총 **28** | `ROP1-B01..B410` **403사이트 100% 게이팅** | [클린룸 감사](docs/rop1-cleanroom-audit.md) · [원본 버그 개선](docs/rop1-original-bug-fixes.md) |
| 2 | **검은방 2** ([index](src/packs/rop2/index.js) · [descriptor](src/packs/rop2/descriptor.js)) `/?game=2` | 세로 `240×400` | `public/assets2/` **1,358파일** · 11,703,521 B (~11.2 MiB) | `host/` 15 · `core/` 27 · `render/` 20 · `ui/` 18 · `resources/` 3 — 총 **85** | `ROP2-B01..B26` **26규칙 153/153 트리아지** | [클린룸 감사](docs/rop2-cleanroom-audit.md) · [원본 버그 개선](docs/rop2-original-bug-fixes.md) |
| 3 | **검은방 3** ([index](src/packs/rop3/index.js) · [descriptor](src/packs/rop3/descriptor.js)) `/?game=3` | 세로 `240×400` | `public/assets3/` **1,712파일** · 15,123,785 B (~14.4 MiB) | `host/` 16 · `core/` 30 · `render/` 35 · `ui/` 10 · `resources/` 5 — 총 **98** | `ROP3-B01..B35` + `ROP3-D1` **36규칙 108/108 트리아지** | [클린룸 감사](docs/rop3-cleanroom-audit.md) · [원본 버그 개선](docs/rop3-original-bug-fixes.md) |
| 4 | **검은방 4** ([index](src/packs/rop4/index.js) · [descriptor](src/packs/rop4/descriptor.js)) `/?game=4` | 가로 `400×240` | `public/assets4/` **2,056파일** · 45,690,331 B (~43.6 MiB) | `host/` 12 · `core/` 58 · `render/` 35 · `ui/` 51 · `resources/` 7 — 총 **165** | `ROP4-B01..B44` + `ROP4-D01..D02` **46규칙 59/59 트리아지** | [엔딩 40개와 이어하기 검증](docs/rop4-live-parity-audit.md) · [클린룸 감사](docs/rop4-cleanroom-audit.md) · [원본 버그 개선](docs/rop4-original-bug-fixes.md) |
| 5 | **회색도시** ([index](src/packs/rop5/index.js) · [descriptor](src/packs/rop5/descriptor.js)) `/?game=5` | 가로 `960×640` | `public/assets5/` **6,004파일** · 419,390,288 B (~400.0 MiB) | `host/` 13 · `core/` 24 · `render/` 20 · `ui/` 18 · `resources/` 2 — 총 **79** | `ROP5-B01..B22` + 오프라인 4건 **24/24 트리아지**, ARM32 UI/이벤트 엄격 패리티 | [클린룸 감사](docs/rop5-cleanroom-audit.md) · [원본 버그 개선](docs/rop5-original-bug-fixes.md) |
| 6 | **회색도시 2** ([index](src/packs/rop6/index.js) · [descriptor](src/packs/rop6/descriptor.js)) `/?game=6` | 가로 `1280×768` | `public/assets6/` **14,979파일** · 1,166,268,462 B (~1,112.2 MiB) | `host/` 24 · `core/` 24 · `render/` 36 · `ui/` 40 · `resources/` 7 — 총 **133** | `ROP6-B01..B24` + 오프라인/호스트 6건 **27/27 트리아지** | [클린룸 감사](docs/rop6-cleanroom-audit.md) · [원본 버그 개선](docs/rop6-original-bug-fixes.md) |

팩 모듈 총수는 루트 `descriptor.js` · `index.js` 2파일을 포함한다. 팩별 해상도·자산·호스트·PatchPolicy의 상세 지도는 [전 6팩 총람](docs/PACKS_OVERVIEW.md)에 정리돼 있다.

## 아키텍처

```mermaid
flowchart LR
    subgraph Entry["진입 · 라우팅"]
        HTML["public/index.html"]
        ENTRY["src/entry.js"]
    end
    subgraph Packs["팩 청크 (descriptor · index · host)"]
        ROP1["ROP1 · host 20"]
        ROP2["ROP2 · host 15"]
        ROP3["ROP3 · host 16"]
        ROP4["ROP4 · host 12"]
        ROP5["ROP5 · host 13"]
        ROP6["ROP6 · host 24"]
    end
    subgraph Runtime["공용 런타임 · src/runtime (5모듈)"]
        RT["runtime · ports · shell · lifecycle · browser-ports"]
    end
    subgraph Platform["플랫폼 커널 · src/platform (32모듈)"]
        PF["contracts · primitives · adapters · event-vm · shell · ui-stack"]
    end
    HTML --> ENTRY
    ENTRY --> ROP1
    ENTRY --> ROP2
    ENTRY --> ROP3
    ENTRY --> ROP4
    ENTRY --> ROP5
    ENTRY --> ROP6
    ROP1 <--> RT
    ROP2 <--> RT
    ROP3 <--> RT
    ROP4 <--> RT
    ROP5 <--> RT
    ROP6 <--> RT
    RT <--> PF
```

- **공용 커널**: [src/runtime/](src/runtime/) 5파일(`ports.js` · `shell.js` · `lifecycle.js` · `browser-ports.js` · `runtime.js`)이 팩과 플랫폼 사이의 포트·셸·라이프사이클 계약을 소유하고, [src/platform/](src/platform/) 32파일(`contracts/` 2 · `primitives/` 18 · `adapters/` 5 · `event-vm/` 1 · `shell/` 3 · `ui-stack/` 3)이 그 계약을 구현한다.
- **라우팅**: [src/entry.js](src/entry.js)가 `?game=` 값에 따라 팩별 지연 청크를 정적 리터럴 동적 `import()`로 로드한다(`src/**/*.js` **714파일** 실측; 레거시 `src/app.js` 영구 퇴역, 교차 팩 import 0건).
- 상세 설계는 [아키텍처 설계서](docs/ARCHITECTURE.md)와 [전 6팩 총람](docs/PACKS_OVERVIEW.md)을 참조한다.

## 검증 · 기계적 패리티 (3-Domain QA)

검증은 세 도메인으로 분리해 기록한다. **Domain A**는 정적·단위·자산 계약, **Domain B**는 원본 ARM32/Thumb-2와 웹 구현의 CPU–JS 차등 대조(오라클), **Domain C**는 Playwright Chromium 헤드리스/실브라우저 검증이다.

> **물리 기기 경계(Physical Device Boundary)**: 실물 Android/iOS 단말의 OpenGL 1px 렌더링·물리 터치·하드웨어 스피커 PCM 출력은 자동 검증 범위 밖이며, 실측 없이 물리 기기 1px 일치를 선언하지 않는다.

현재 테스트 인벤토리(실측):

- JS **371파일**: `tests/unit/` 313 + `tests/rop-audit-*.test.js` 55 + 루트 통합 3
- Python **13파일**: 루트 `tests/*.py` 7 + `tests/python/*.py` 6
- 헤드리스: `tests/headless/` 최상위 `.mjs` **180모듈** (공용 헬퍼 `lib/` 포함 `.mjs` **181파일**)

명령 정의의 기준은 [package.json](package.json)이며, 통합 게이트는 [scripts/qa-gate.mjs](scripts/qa-gate.mjs)다.

| 명령 | 도메인 | 용도 |
|---|---|---|
| `npm test` | A | JS 테스트 371파일 전체 |
| `npm run test:pack1` ~ `npm run test:pack6` | A | 팩별 게이트 (`:fast` 빠른 프로파일 지원) |
| `npm run test:python` | A | Python 테스트 |
| `npm run qa:headless` | C | 헤드리스 실행기 ([scripts/qa-headless.mjs](scripts/qa-headless.mjs)) |
| `npm run qa:static -- --complexity-strict` | A | ESLint + AST 링크/DAG + 자산 정적 검사 + 복잡도 래칫 |
| `npm run qa:standards` | A | 코딩 표준 게이트 ([eslint.standards.config.mjs](eslint.standards.config.mjs)) |
| `npm run typecheck` / `npx tsc -p tsconfig.strict.json --noEmit` | A | 타입 검사 ([tsconfig.check.json](tsconfig.check.json) / [tsconfig.strict.json](tsconfig.strict.json)) |
| `npm run kb:verify` / `npm run assets:verify` | A | 지식 베이스·추출 자산 무결성 검증 |
| `npm run diff:pack1` ~ `npm run diff:pack4` | B | ARM32 차등 하네스 ([tools/diff-harness/cli.mjs](tools/diff-harness/cli.mjs)) |
| `node tools/diff-harness/rop5_ui_diff.mjs --canary` | B | Pack 5 Thumb-2 UI 카나리 **18/18** |
| `node tools/diff-harness/rop5_ui_diff.mjs --all --strict --native-dir tests/fixtures/rop5-parity-ui` | B | Pack 5 정적 UI 패리티 **21/21** |
| `node tools/diff-harness/rop5_ui_diff.mjs --all-events --require-events --strict --native-dir tests/fixtures/rop5-parity-ui-events` | B | Pack 5 다중 틱 이벤트·사이드이펙트 패리티 **8/8** |
| `node scripts/run-python.mjs tools/rop-audit/rop5_static_contract.py --check` / `node scripts/run-python.mjs tools/rop-audit/rop5_leaf_pixel_check.py --check` | B | Pack 5 정적 계약·리프 픽셀 검사 |
| `node scripts/run-python.mjs tools/diff-harness/pack5_vm_oracle.py --verify` / `node scripts/run-python.mjs tools/diff-harness/pack6_vm_oracle.py --verify` | B | Pack 5·6 Thumb-2 VM 서브오라클 |
| `npm run qa:quick` / `npm run qa:regression` / `npm run qa:release` | A–C | 통합 QA 게이트 프리셋 ([scripts/qa-gate.mjs](scripts/qa-gate.mjs)) |

자세한 절차와 게이트 해석은 [QA·검증 가이드](docs/QA_AND_VERIFICATION.md)를 참조한다.

## 디렉터리 구조

| 경로 | 역할 |
|---|---|
| `public/` | HTML·스타일·서비스 워커 셸과 6팩 추출 자산 (**26,828파일** + shell) |
| `src/entry.js` | 정적 리터럴 동적 `import()` 라우터 — 6개 팩별 독립 지연 청크 분리 |
| `src/runtime/` | 공용 런타임 커널 (5파일): 포트·셸·라이프사이클·브라우저 포트 |
| `src/platform/` | 플랫폼 커널 (32파일): `contracts/` · `primitives/` · `adapters/` · `event-vm/` · `shell/` · `ui-stack/` |
| `src/packs/rop1..6/` | 대칭 팩 모듈 (`descriptor.js`, `index.js`, `host/`, `core/`, `render/`, `ui/`, `resources/`) — 교차 팩 import 0건 |
| `src/{game,minigames,render,resources,ui,storage,devtools}/` | 팩 1 도메인 모듈·미니게임·렌더·리소스·UI·저장·진단 인스펙터 |
| `server/` | 독립 클라우드 세이브·계정 서버 모듈 (제품 런타임 미배선, 아래 참조) |
| `scripts/` | 개발 서버·빌드·미리보기·QA 게이트·정적/표준/헤드리스 실행기 |
| `tests/` | JS 371파일·Python 13파일·헤드리스 180/181모듈·픽스처 |
| `tools/` | 6-APK KB·ARM32/Thumb-2 차등 하네스·추출기·봉인 감사 도구 |
| `reference/` | 6-APK 역공학 참조 KB (`reference/kb/rop1..6/`, **49파일**) 및 참조 자산 (`reference/assets/rop1..6/`, **4,948파일**; 웹 빌드 미포함) |
| `docs/` | 정본 아키텍처·개발·QA 문서와 전 6팩 클린룸 감사·원본 버그 원장 |

관련 진입 파일: [public/index.html](public/index.html) · [src/entry.js](src/entry.js) · [package.json](package.json) · [scripts/build.mjs](scripts/build.mjs)

## 클라우드 세이브 — 영구 보류

클라우드 세이브는 **영구 보류(미배선)** 상태다. 독립 모듈([src/storage/cloud-saves.js](src/storage/cloud-saves.js), `server/`)은 저장소에 보존되고 격리 테스트를 거치지만, 제품 런타임(`src/entry.js`, 팩 청크)에는 배선되지 않는다. 구조와 유예 사유는 [ROP1 계정 세이브(영구 보류)](docs/ROP1_CLOUD_SAVES.md)를 참조한다.

## 문서 포털

전체 문서 색인은 [문서 허브](docs/README.md)에서 관리한다.

| 문서 | 내용 |
|---|---|
| [문서 허브](docs/README.md) | 전 문서 카테고리 색인·역할별 읽기 경로 |
| [아키텍처 설계서](docs/ARCHITECTURE.md) | `runtime/` · `platform/` 커널과 6팩 대칭 구조 |
| [전 6팩 총람](docs/PACKS_OVERVIEW.md) | 팩별 해상도·자산·호스트·PatchPolicy 총람 |
| [개발·운영 안내](docs/DEVELOPMENT.md) | 실행·빌드·테스트 명령과 호스트 입력 정책 |
| [QA·검증 가이드](docs/QA_AND_VERIFICATION.md) | 3-도메인 검증 절차와 릴리스 게이트 |
| [추출 자산 및 6-APK KB](docs/EXTRACTED_ASSETS.md) | 6팩 자산 계약·KB·`< 1 GiB` 배포 프로파일 |
| [잘린 게임 컨텐츠 카탈로그](docs/CUT_CONTENT_CATALOG.md) | 팩 1~6 미사용·잘린 컨텐츠 영구 보존 목록 |
| [ROP1 계정 세이브(영구 보류)](docs/ROP1_CLOUD_SAVES.md) | 독립 클라우드 세이브 모듈과 의도적 미배선 상태 |
| [포팅 완료·현대화 로드맵](docs/PORT_COMPLETION_PLAN.md) | Phase 0–5·Waves 0–4 완료 기준선 |

## 라이선스 및 저작권

이 프로젝트에서 직접 작성한 웹 포팅 소스 코드에는 [MIT 라이선스](LICENSE)를 적용합니다.

**검은방과 회색도시의 이미지, 텍스트(대사·시나리오 포함), 사운드(음악·효과음·음성 포함)의 저작권은 각 저작권자에게 있습니다.** 이 게임 자산은 MIT 라이선스 적용 대상에서 제외됩니다. 제3자 라이브러리와 글꼴에는 각각의 라이선스가 적용됩니다.
