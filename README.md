# 검은방 · 회색도시 웹 포팅

검은방 1~4 및 회색도시 1~2 **전 6개 게임 팩(`?game=1..6`, `?select=1`)**의 브라우저 네이티브 웹 포팅이다. 추출 자산을 사용하는 순수 JavaScript·Canvas2D 재구현이며, ARM 실행과 Android 에뮬레이션은 제품 앱에 포함하지 않는다.

## 빠른 시작

Node.js `^22.13.0 || >=24`가 필요하다.

```powershell
npm ci
npm run dev
```

- 시리즈 선택 화면: `http://127.0.0.1:4180/` (`?select=1` 또는 비정규 `game` 값도 선택 화면으로 이동)
- 작품 바로 열기: `http://127.0.0.1:4180/?game=1` ~ `/?game=6`
- 진단 인스펙터: `http://127.0.0.1:4180/?inspect=1` ([src/devtools/inspector.js](src/devtools/inspector.js) 지연 로드)
- `npm run dev`는 빠른 로컬 개발을 위해 `src/`의 원본 ESM을 직접 서빙한다. `PORT` 환경변수로 개발 서버 포트를 바꿀 수 있으며, 의존성이 이미 준비된 작업트리에서는 `npm ci`를 반복할 필요가 없다.

### 정적 빌드 및 미리보기 (`esbuild` 단일 번들)

```powershell
npm run build
npm run preview:pages -- --strict-subpath
```

- `npm run build`([scripts/build.mjs](scripts/build.mjs))는 공식 `devDependencies`의 `esbuild@0.28.2`를 직접 사용하는 정본 코드분할 단일 번들 파이프라인이다(병렬 I/O `~11.9 s`; 레거시 `$ROP_ESBUILD`·`--no-bundle` 폴백과 중복 `dist/src/` 통복사는 영구 폐지).
- 생성 산출물: `dist/b/*.js`(엔트리 + 디코드 워커 + 6개 팩별 독립 지연 청크), 스탬프된 `dist/sw.js`, 재작성된 `dist/index.html`, `dist/assets6/manifest.boot.json`, 통합 `dist/pack-manifest.v2.json`(`rop.pack-manifest/2`, 전 6팩 파일별 SHA-256·부트 프로젝션·배포 메타데이터; 추적 봉인 `public/assets*/manifest.json`은 무수정 유지).
- **`< 1 GiB` 웹 배포 프로파일** (추적 저장소의 `public/assets6/audio/` 잘린 컨텐츠 587곡을 포함해 원본 자산 삭제 `0`건):
  ```powershell
  node scripts/build.mjs --packs=1,2,3,4,5,6 --audio=core
  ```
  위 프로파일은 전 6개 팩을 단일 사이트 `1,041.28 MB`(`1 GiB` `SITE_LIMIT`의 `96.98%`)로 패키징한다. `--packs=1..6` 및 `--audio=all|reachable|core|none` 옵션을 지원한다.
- `npm run preview:pages`는 기본 포트 `4181`(`PAGES_PORT` 또는 `PORT`로 변경 가능)에서 `dist/`를 서빙한다. `--strict-subpath`를 지정하면 `/roomofprey/` 서브경로에서만 서빙하고 루트 `/`는 `404`를 반환해 서브패스 기준 경로 계약을 엄격히 검증한다.

## 저장소 포함 작품 (전 6개 팩)

| ID | 작품 | 진입 URL | 방향 / 논리 해상도 | 자산 경로 | 호스트 진입점 | 클린룸 감사 · 승인 개선 |
|---:|---|---|---|---|---|---|
| 1 | **검은방** | `/?game=1` | 세로 (`240×400`) | `public/assets/` | [src/app.js](src/app.js) · [src/packs/rop1/](src/packs/rop1/) | [감사 현황](docs/rop1-cleanroom-audit.md) · [승인 개선](docs/rop1-original-bug-fixes.md) |
| 2 | **검은방 2** | `/?game=2` | 세로 (`240×400`) | `public/assets2/` | [src/packs/rop2/index.js](src/packs/rop2/index.js) | [감사 현황](docs/rop2-cleanroom-audit.md) · [승인 개선](docs/rop2-original-bug-fixes.md) |
| 3 | **검은방 3** | `/?game=3` | 세로 (`240×400`) | `public/assets3/` | [src/packs/rop3/index.js](src/packs/rop3/index.js) | [감사 현황](docs/rop3-cleanroom-audit.md) · [승인 개선](docs/rop3-original-bug-fixes.md) |
| 4 | **검은방 4** | `/?game=4` | 가로 (`400×240`) | `public/assets4/` | [src/packs/rop4/index.js](src/packs/rop4/index.js) | [감사 현황](docs/rop4-cleanroom-audit.md) · [승인 개선](docs/rop4-original-bug-fixes.md) |
| 5 | **회색도시** | `/?game=5` | 가로 (`960×640`) | `public/assets5/` | [src/packs/rop5/index.js](src/packs/rop5/index.js) | [감사 현황](docs/rop5-cleanroom-audit.md) |
| 6 | **회색도시 2** | `/?game=6` | 가로 (`1280×768`) | `public/assets6/` | [src/packs/rop6/index.js](src/packs/rop6/index.js) | [감사 현황](docs/rop6-cleanroom-audit.md) |

## 검증 기준과 범위 경계

- **3-도메인 엄격 분리**: **Domain A**(정적·단위·자산 계약·모델 경로), **Domain B**(ARM32 / Thumb-2 CPU–JS 차등), **Domain C**(Playwright Chromium 실브라우저)를 구분해 기록한다.
- **물리 모바일 기기 경계**: 실물 Android/iOS 단말의 실제 OpenGL 1px 표시, 물리 터치, 하드웨어 스피커 PCM 파형은 자동 검증 대상(`Domain A/B/C`)과 분리되어 있으며, 실측 없이 물리 기기 1px 일치를 완료로 선언하지 않는다.
- **원본 버그 개선 기준**: 원본의 버그로 확인된 실제 동작·UX 결함은 `patched` / `strict-original` 선언적 정책으로 제어하고 작품별 승인 개선 문서(`docs/rop{1..4}-original-bug-fixes.md`)에 기록한다. 팩 1의 원작 대사·문구 띄어쓰기·맞춤법 교정은 2026-11-25 기준에 따라 동작 결함 범위에서 분리한다(기존 승인 반영분 유지).
- **잘린 게임 컨텐츠 보존**: 전 6팩의 미사용·잘린 컨텐츠 **43건**(팩 6 `public/assets6/audio/` 미참조 MP3 587곡 포함)은 [잘린 게임 컨텐츠 복원 카탈로그](docs/CUT_CONTENT_CATALOG.md)에 등재하여 저장소에서 영구 보존한다.

## 주요 명령어

전체 명령 정의는 [package.json](package.json)과 통합 오케스트레이터 [scripts/qa-gate.mjs](scripts/qa-gate.mjs)가 기준이다.

| 명령 | 용도 |
|---|---|
| `npm test` | 통합 추적 JS 테스트 스위트 전체 실행 (`279`파일, `22,844+` 런타임 TAP 테스트) |
| `npm run test:shared` | 공용 플랫폼·인프라 고속 단위 테스트 (T1) |
| `npm run test:pack1:fast` ~ `test:pack6:fast` | 팩별 순수 JS 고속 단위 테스트 (T1, 무음 skip 0건) |
| `npm run qa:static` | ESLint + AST 링크/DAG + 자산 정적 검사 |
| `npm run qa:static -- --complexity-strict` | 정적 검사 + 복잡도 하향 래칫(`maxDepth <= 6`, 회귀 0건) |
| `npm run qa:standards` | 코딩 표준 게이트 ([eslint.standards.config.mjs](eslint.standards.config.mjs)) |
| `npm run typecheck` | Zero-dep `tsc` 타입 검사 ([tsconfig.check.json](tsconfig.check.json)) |
| `npm run check:py-resources` | Python 파일/Unicorn 리소스 컨텍스트 매니저 검사 |
| `npm run qa:quick` / `qa:regression` / `qa:release` | 통합 QA 게이트 프리셋 (`T0`–`T4`, `node scripts/qa-gate.mjs --list`) |
| `npm run assets:verify` | 6팩 추출 자산 무결성 검증 (APK 불필요) |
| `npm run kb:build` / `kb:query` / `kb:verify` | 6-APK 역공학 참조 KB 빌드·조회·완결성 검증 ([tools/apk-kb/](tools/apk-kb/)) |
| `npm run diff:pack1 -- --cursor-camera` | Pack 1 원본 ARM32와 웹 VM의 커서·카메라 상태 대조 ([도구 코드](tools/diff-harness/cli.mjs)) |
| `npm run diff:pack1 -- --native-replay` | 동일 입력을 ARM32에서 두 번 실행해 결정성 검사 (`diff:pack2`~`diff:pack4`도 지원) |
| `npm run test:extract` / `npm run test:python` | Python 추출기 테스트(`tests/python/test_extract_assets.py`) 및 전체 14개 Python 테스트 |

팩 5·6의 Thumb-2 VM 서브오라클은 `node scripts/run-python.mjs tools/diff-harness/pack5_vm_oracle.py --verify` 및 `pack6_vm_oracle.py --verify`로 실행한다.

## 프로젝트 구조

| 경로 | 역할 |
|---|---|
| `public/` | HTML 진입점([index.html](public/index.html)), 스타일([styles.css](public/styles.css)), 서비스 워커([sw.js](public/sw.js)), 6팩 추출 자산(`assets`~`assets6`, `26,822`파일) |
| `src/entry.js` | 정적 리터럴 동적 `import()` 라우터 — `esbuild`로 6개 팩별 독립 지연 청크 분리 |
| `src/platform/` | 공용 플랫폼 코어: `contracts/`(8대 포트·`PackPlugin`·저장 키), `primitives/`(무의존 순수 리프), `adapters/`(`storage-idb.js`·디코드 풀·리소스 스코프 등), `event-vm/vm-core.js`, `shell/`(`host-shell.js`·`host-audio.js` 등) |
| `src/packs/rop1/` · `src/app.js` · `src/game/vm.js` | 팩 1 선언적 패치/오버레이(`src/packs/rop1/core/patches/`) 및 **팩 1 전용 정본 호스트**([app.js](src/app.js) `22,689 L`, [vm.js](src/game/vm.js) `3,553 L` — 팩 2~6 코드·내부 심 0건, `.gitattributes` 봉인 Pack 1 감사 테스트 호환 보존) |
| `src/packs/rop2..rop6/` | 팩 2~6 자립 모듈(`descriptor.js`, `index.js`, `core/`, `render/`, `ui/`, `resources/`) — 교차 팩 import 0건, Tarjan SCC 순환 0건 |
| `src/devtools/inspector.js` | `?inspect=1` 전용 지연 로드 진단 인스펙터 |
| `src/storage/` · `src/ui/` · `server/` | 팩 1 도메인 모듈 및 독립 클라우드 세이브·계정 모듈·로컬 SQLite/Worker HTTP API |
| `scripts/` | 개발 서버, `esbuild` 단일 번들 빌드, Pages 미리보기, 통합 QA 게이트(`qa-gate.mjs`), 정적/표준/헤드리스/퍼징 실행기 |
| `tests/` | 통합 추적 JS 테스트 `279`파일(`tests/unit/{platform,rop1..rop6,audit}/` `221` + 봉인 루트 `56` + 정본 루트 `2`), Python 테스트 `14`파일(`6` 봉인 루트 + `8` `tests/python/`), 픽스처·헤드리스 시나리오 |
| `tools/` | 6-APK KB([tools/apk-kb/](tools/apk-kb/)), ARM32/Thumb-2 차등 하네스([tools/diff-harness/](tools/diff-harness/)), APK 추출기([tools/extract/](tools/extract/)), 봉인 감사 도구([tools/rop-audit/](tools/rop-audit/)) |
| `reference/` | 6-APK 역공학 참조 KB(`reference/kb/rop1..6/`) 및 원본 참조 자산(`reference/assets/rop1..6/`, `4,948`파일; 웹 빌드 미포함) |
| `docs/` | 개발·자산·클라우드 세이브·전 6팩 클린룸 감사·승인 개선·잘린 컨텐츠·통합 완료 계획 문서 |

## 계정 세이브 (독립 모듈 · 런타임 배선 유예)

- `npm run dev`는 같은 출처의 `/api/session`, `/api/saves`를 로컬 SQLite(`.analysis/local-saves/saves.sqlite`, `ROP_LOCAL_SAVE_DB`로 변경 가능)로 제공하며, 루프백 개발용 모의 인증은 `$env:ROP_LOCAL_AUTH = '1'; npm run dev`로 활성화한다.
- 독립 저장·계정 클라이언트 모듈(`src/storage/{rop1-storage,cloud-saves,rop1-worker-ready}.js`, `src/ui/{account,account-session,account-input}.js`)과 서버 API(`server/*`)는 저장소에 보존·검증되어 있으나, 사용자 결정에 따라 `src/entry.js`/`src/app.js` 제품 런타임 UI·엔트리 배선은 의도적으로 유예되어 있다. 자세한 구조와 검증 방법은 [계정 세이브 안내](docs/ROP1_CLOUD_SAVES.md)를 참조한다.

## 문서 안내

전체 문서 색인은 [docs/README.md](docs/README.md)에서 관리한다.

| 문서 | 내용 |
|---|---|
| [개발·검사 안내](docs/DEVELOPMENT.md) | 실행·빌드·테스트 명령, 모듈 구조, 호스트 입력 정책, 오프라인 서버, 검증 기준 |
| [추출 자산 및 6-APK KB](docs/EXTRACTED_ASSETS.md) | 6팩 자산 배치·검증 표, `reference/kb/`, `pack-manifest.v2.json`, `< 1 GiB` 배포 프로파일 |
| [계정 세이브 안내](docs/ROP1_CLOUD_SAVES.md) | 독립 클라우드 세이브 모듈·로컬 SQLite API·검증 및 의도적 배선 유예 상태 |
| [전 팩 포팅 완료 통합 플랜](docs/PORT_COMPLETION_PLAN.md) | Phase 0–5 아키텍처 현대화·포팅 완료 로드맵 및 실행 완료 현황 |
| [잘린 게임 컨텐츠 복원 카탈로그](docs/CUT_CONTENT_CATALOG.md) | 팩 1~6 미사용·잘린 컨텐츠 43건(영구 보존 목록) |
| [ROP1](docs/rop1-cleanroom-audit.md) · [ROP2](docs/rop2-cleanroom-audit.md) · [ROP3](docs/rop3-cleanroom-audit.md) · [ROP4](docs/rop4-cleanroom-audit.md) · [ROP5](docs/rop5-cleanroom-audit.md) · [ROP6](docs/rop6-cleanroom-audit.md) 클린룸 감사 현황 | 전 6개 팩 원본 바이너리 대조 감사 결과 |
| [ROP1](docs/rop1-original-bug-fixes.md) · [ROP2](docs/rop2-original-bug-fixes.md) · [ROP3](docs/rop3-original-bug-fixes.md) · [ROP4](docs/rop4-original-bug-fixes.md) 승인된 원본 동작 개선 | 팩 1~4 승인된 원본 동작 버그 개선 및 선언적 정책 목록 |
