# Pack Selector + Pack 1 (`검은방 1`) Live & Native Parity Audit Report (Pass-1 + Pass-2 Reconciled)

> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
> **역사적 감사 스냅샷**: 이 문서는 Wave 4 완료(`d47a9d04c`) 이전 실동선·UI 심층 감사의 Pass-1/Pass-2 기록 보존본이다. 이후 **Wave 3.5 (`cd6af6eb3`)** 및 **Wave 4 (`d47a9d04c`)**에서 `src/app.js`가 폐지되고 전 6팩(`src/packs/rop1..6/`) 호스트 모듈 분리·`PatchPolicy` 전면 게이팅·`ui-stack`/`FormTree` 계층 해소가 완료되었다. 현행 구조와 검증 기준은 [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [QA·검증](QA_AND_VERIFICATION.md)을 참조한다.
>
> [2026-12-16 후속 검증](rop1-cleanroom-audit.md#live-recheck)에서 `P1-G01`부터 `P1-G05`까지 다시 확인했다. 아래 판정과 수치는 최초 감사 당시의 기록이다.

- **Repository Commit**: `a051a8fdd` (Pass-2 verified against identical workspace without modifying `src/`/`tests/`)
- **Audit Scope**: Pack Selector (`http://127.0.0.1:4180/`) + Pack 1 (`검은방 1`, `http://127.0.0.1:4180/?game=1`, `&patch=strict-original`, `&patchMode=strict-original`, pure player mode without `?inspect=1`)
- **Viewports Tested**: Desktop (`1280x800`), Mobile Portrait (`412x915`, touch), Mobile Landscape (`844x390`, touch)
- **Native Reference**: `.cache/apk-kb/rop1/binaries/libroomofprey1.arm32` + `reference/kb/rop1/symbols.json` + staged `public/assets/`
- **Auditors**: `fa-p1-audit` (Pass-1, `2026-11-29`) / `fa-p1-v2` (Pass-2 Adversarial Verification, `2026-11-30`)
- **Date**: `2026-11-30`

---

## 1. 전수 검사 요약 (Executive Scoreboard)

### 1.1 네이티브 화면·서브시스템 정합성 총괄표 (37 Units — Pass-2 Reconciled)

| 영역 (Category) | 총 단위 | 라이브 REAL-NATIVE | 미검증 (CODE-ONLY) | DEGRADED | WIREFRAME-STUB | NOT-WIRED | SERVER-ONLY-DEAD | 실동선 PASS | 실동선 FAIL | 미검증 (NOT-TESTED) | N/A (미배선/서버전용) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Pack Selector (`/`) | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 0 |
| Pack 1 Title / Front-End (`HandsOn`..`NetMenu 0..3`, Exit) | 9 | 9 | 0 | 0 | 0 | 0 | 0 | 9 | 0 | 0 | 0 |
| Pack 1 Server-Only / Cloud / Dual-Mode Boundary | 4 | 0 | 0 | 1 | 0 | 1 | 2 | 0 | 1 | 0 | 3 |
| Pack 1 In-Game Core, Notebook Menus & Audio | 13 | 12 | 0 | 1 | 0 | 0 | 0 | 12 | 1 | 0 | 0 |
| Pack 1 Minigames (`ID 0..6`, 5 Native Families) | 7 | 7 | 0 | 0 | 0 | 0 | 0 | 7 | 0 | 0 | 0 |
| Pack 1 Terminals (`GameOver 0..3`, `Credits`) | 3 | 1 | 2 | 0 | 0 | 0 | 0 | 1 | 0 | 2 | 0 |
| **합계 (Total)** | **37** | **30** | **2** | **2** | **0** | **1** | **2** | **30** | **2** | **2** | **3** |

> **Pass-2 정정 참고**:
> 1. Pass-1은 `Minigame ID 6`, `GameOver Kinds 0/2/3`, `Credits`를 `NOT-TESTED`로 두면서 `1.1` 총괄표에서는 모두 `REAL-NATIVE`(`32`)로 합산했다. Pass-2는 **`Minigame ID 6` (`Lock 415 → 도어록 해제`)을 순수 플레이로 직접 클리어(`REAL-NATIVE / PASS`)** 했으며, `GameOver Kinds 0/2/3` 중 **`Kind 0`(Map 19 독가스 10분 타이머 만료 → Ending 0 → Map 16 재시작)** 과 **`Kind 3`(Ending 2 → MainMenu 복귀)** 도 라이브 검증했다(Pass-1 Row 31이 Ending 2를 `Kind 1`로 오분류한 오류는 `Kind 3`로 `[V2-RECLASSIFIED]`).
> 2. 단, Ending 16 브랜치 후반부 **`GameOver Kind 2`** 및 **`Credits` (`GameOver_StepLoad/StepDraw`)** 는 Pass-2 최종 워크스루(`task-2263`)가 E16 step 218/219(Map 22→21 어둠 대사)에서 타임아웃되어 라이브 미도달이므로, 미검증 단위를 `라이브 REAL-NATIVE`로 위장하지 않고 **`미검증 (CODE-ONLY)` 2건**으로 분리했다(`GameOver Kinds 0/2/3` 단위는 Kind 0·3 실검증 완료 + Kind 2 미도달의 부분 검증 상태이므로 엄격 보수 기준으로 `미검증 (CODE-ONLY)`/`NOT-TESTED`에 집계).
> 3. `EndMenu` UI 자체(`18`칸 그리드·해금·상세 보기)는 `PASS`(`Endings #0, #1, #2` 3/18 실해금 확인)이나, **Ending `#3~#15, #17`(15/18)** 의 개별 스토리 도달 트리거는 여전히 루트 미도달(`NOT-TESTED`)이다.

### 1.2 결함 심각도 집계 (Defect Severity Summary — Pass-2 Verified)

| 심각도 | 건수 | 결함 ID | 상태 & 요약 |
|---|---:|---|---|
| **P0-Blocker** | **0** | — | 실플레이 진행 불가·크래시·소프트락 없음 |
| **P1-Major** | **2** | `P1-G01` `[V2-CONFIRMED]`, `P1-G02` `[V2-CONFIRMED]` | 가방 조합/분해 획득 팝업(`#acquire-layer`) 포인터/액셔너빌리티 가로채기(`#native-menu-layer` 동순위 z-index/inert 누락 + raw click 시 배경 슬롯 오선택), Pack 1 `strict-original` URL 모드 무시 |
| **P2-Minor** | **1** | `P1-G03` `[V2-CONFIRMED]` | 비가시 `#status` ARIA 라이브 리전(`role="status"`) 스테일 문구 잔류 (수첩 종료/맵 전환 후에도 `"조합템을 선택하세요."`·`"저장 완료"` 유지) |
| **P3-Polish** | **2** | `P1-G04` `[V2-CONFIRMED]`, `P1-G05` `[V2-ADDED]` | 모바일 가로(`844x390`) `0.975x` 최근접 축소 시 하단 픽셀 한글 획 탈락(`"이이템 기방"`, `"계속 ㅎ·시려면"`), `/?game=1` 직접 진입 후 `게임종료 → 돌아가기` 시 셀렉터 `최근 플레이` 배지 미기록 |
| **합계** | **5** | `P1-G01` .. `P1-G05` | (`[V2-RECLASSIFIED]` 수정: Title `Escape`→MainMenu 이동, `이건 꿈이다(Ending 2)`=GameOver Kind 3) |

### 1.3 브라우저 런타임 건전성 (Pass-1 + Pass-2 Combined)

| 지표 | 건수 | 검증 스크립트 범위 |
|---|---:|---|
| `console.error` | **0** | Pass-1 6종(`audit-part1..2c`) + Pass-2 JSON 리포트 완료 런 2종(`v2-part1-selector-menus.mjs`, `v2-part2-timer-go0.mjs`) |
| `pageerror` | **0** | Pass-1 전수 + Pass-2 `v2-part1`, `v2-part2` (`v2-part3` `task-2055/2186/2263` 역시 step 217까지 미처리 예외 0건; step 218 Playwright `openNotebook` 타임아웃으로 JSON 미생성) |
| HTTP `>= 400` | **0** | `/`, `/?game=1`, `/assets/audio/*.ogg` (`v2-part1` 기준 `97`건 오디오 네트워크 요청 포함 전수 `200 OK`, 외부 도메인 요청 `0`건) |

---

## 2. 플레이어 실동선 화면별 검수표 (Live Walkthrough Matrix)

> 모든 `PASS` 행은 직접 `read_file`로 육안 검수한 스크린샷과 DOM/저장소/오류 로그 증적에 근거한다. Pass-1 베이스: `C:/Users/ergo9/.gemini/antigravity-cli/brain/a0f14197-2a79-46a0-ae7a-e4b6dd52116b/screenshots/` / Pass-2 베이스: `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/`.

| # | 화면 / 동선 (Screen / Flow) | Native Form / Class (`libroomofprey1.arm32`) | Player Reachable | 구현 등급 | 시각 검수 결과 & 스크린샷 (Visual Verdict & Shot) | 기능 검수 결과 (Functional Verdict) | 결함 ID |
|---|---|---|---|---|---|---|---|
| 1 | Pack Selector 데스크톱 (`1280x800`) | Web Shell (`src/ui/game-select.js`, `src/game/series-list.js`) | `YES` | `REAL-NATIVE` | **PASS** — 6개 카드(`검은방`~`회색도시 2`), 아트워크/문장/구분선, `3px solid` 포커스 링 정상, 겹침·클리핑 0 (`.../sel-desktop.png`, `v2/v2-sel-desktop.png`) | **PASS** — `ArrowRight`/`ArrowDown`/`End`/`Home`, 숫자키 `2`→`?game=2`, invalid `?game=abc` 셀렉터 복귀 정상 (`v2-part1`) | — |
| 2 | Pack Selector 모바일 세로/가로 (`412x915`, `844x390`) | Web Shell Responsive (`public/styles.css:1319-1330`) | `YES` | `REAL-NATIVE` | **PASS** — 세로 1열 6카드(380x102)·가로 2x3 컴팩트(265x92), 오버플로우 `false/false` (`v2/v2-sel-portrait.png`, `v2/v2-sel-landscape.png`) | **PASS** — 터치 스크롤/탭 진입 이상 없음 | — |
| 3 | Pack Selector 기타 카드(Coming-soon / `최근 플레이` 배지) | Web Shell (`src/ui/game-select.js:79,523`) | `YES` | `REAL-NATIVE` | **PASS** — `?game=7` `"준비 중인 시리즈입니다"`(`v2/v2-sel-coming-soon.png`) 및 셀렉터 카드 진입 후 복귀 시 `최근 플레이` 배지 정상 표시 | **PASS (P3 경미)** — 셀렉터 카드 경유(`2`→`goBack()`) 시 `roomofprey.series.last='2'` 및 `최근 플레이` 정상 표시; 반면 직접 `/?game=1` 진입→종료 시 미갱신 (`v2/v2-sel-after-p1-exit.png` → Row 14 `P1-G05`) | `P1-G05` |
| 4 | Startup Splash (초기 블랙 홀드 → EA Mobile) | `HandsOnFrame_Render` (`0x490cc`), `LoadFrame_Render` (`0x4d598`) | `YES` | `REAL-NATIVE` | **PASS** — 디코드 전 순수 흑백 로더 프레임 후 240x400 백색 바탕 중앙 `EA mobile` 로고 정상 (`.../p1-splash-early.png`, `v2/v2-p1-splash.png`) | **PASS** — 네이티브 스플래시 홀드 후 타이틀 자동 전환 | — |
| 5 | Title Screen (데스크톱 & 모바일) | `TitleFrame_Render` (`0x5de7c`), `_KeyPressed` (`0x5e1e8`) | `YES` | `REAL-NATIVE` | **PASS (가로 P3 경미)** — GRB `전체이용가`, `검은방` 로고, `1.0.0`, 적색 안내문구, 모바일 세로 선명(`v2/v2-p1-title.png`, `v2/v2-g04-portrait-title.png`). 가로(`844x390`) `0.975x` 축소에서 `"계속 ㅎ·시려면"` 획 탈락 확인(`v2/v2-g04-landscape-title.png`) | **PASS** — 터치/클릭/`Enter`/`Escape` 입력 모두 `MainMenu` 전환(`TitleFrame_KeyPressed 0x5e1e8` 전키=진행, `[V2-RECLASSIFIED]`) | `P1-G04` |
| 6 | Main Menu (5종 메뉴 + 모바일) | `MenuFrame_Initialize` (`0x521fc`), `_select` (`0x51f54`) | `YES` | `REAL-NATIVE` | **PASS** — `게임시작/환경설정/도움말/순위보기/게임종료` 중앙 정렬, 데스크톱·모바일 세로/가로 정상 (`v2/v2-p1-main.png`, `.../p1-mobile-portrait-main.png`, `.../p1-mobile-landscape-main.png`) | **PASS** — 키보드 상하/엔터 및 직접 클릭 동작; **MainMenu**에서 `Escape`는 메인메뉴 유지(WIPI `CLR` 패리티) | — |
| 7 | New Game 서브메뉴, 빈 슬롯 & 기존 세이브 삭제 팝업 | `NewGame_KeyPressed` (`0x5a29c`), `NewGameSub_Render` (`0x598d0`) | `YES` | `REAL-NATIVE` | **PASS** — `처음부터 / 불러오기 / 엔딩 리스트`, 빈 `불러오기` 비활성 스타일 및 기존 세이브 존재 시 `"이전 데이터는 삭제됩니다"`→`"삭제완료"` 팝업 정상 (`v2/v2-p1-newgame-delete-confirm.png`, `v2/v2-p1-newgame-delete-notice.png`) | **PASS** — `"아니오"` 세이브 보존, `"예"` 기존 세이브 삭제 및 오프닝 진입 정상 | — |
| 8 | Title OptionMenu (설정 및 리로드 영속) | `OptionMenu_OnMsgOpen` (`0x5a908`) | `YES` | `REAL-NATIVE` | **PASS** — `사운드/배경음/효과음 ON/OFF`, `속도` 5칸, `텍스트 기본/단어` 정상 (`v2/v2-p1-options.png`) | **PASS** — 토글 후 `roomofprey.profile` 저장(`[0,0,0,3,0]`) 및 새로고침 뒤 복원 확인 | — |
| 9 | HelpMenu (토픽 0~7) | `HelpMenu_OnMsgOpen` (`0x49b6c`) | `YES` | `REAL-NATIVE` | **PASS** — 토픽 0..7 및 페이지 1/2 정상 렌더링 (`.../p1-help-0.png`, `v2/v2-p1-help5-patched.png`) | **PASS** — 좌우/페이지 전환 및 `Escape` 취소 메인 복귀 정상 | — |
| 10 | EndMenu (엔딩 리스트 & Endings #0/#1/#2 해금/상세) | `EndMenu_Render` (`0x4c404`) | `YES` (`3/18`) | `REAL-NATIVE` | **PASS** — 18칸 그리드, Pass-2에서 **Slot 0 (`타임 오버 / 가스실에서의 최후`)**, **Slot 1 (`종극 / 범인의 시나리오`)**, **Slot 2 (`시작되는 악몽`)** 해금 및 상세 오버레이 정상 (`v2/v2-p2-endmenu-slot0.png`, `v2/v2-p3-endmenu-e1-e2.png`) | **PASS** (`Endings #0, #1, #2` 3/18 실해금·UI 검증 완료) / **`NOT-TESTED`** (`Endings #3~#15, #17` 15개 개별 루트 미도달) | — |
| 11 | NetMenu / 순위보기 (오프라인 상태 0..3) | `NetMenu_OnMsgOpen` (`0x586f8`), `_Render` (`0x587e8`) | `YES` (`0..3`) | `REAL-NATIVE` | **PASS** — 상태 `0→1→3(연결중)→2(재시도 안내)` 네이티브 프레임·문구 및 `Escape` 메인 복귀 정상 (`v2/v2-p1-net0.png`, `v2/v2-p1-net2-retry.png`) | **PASS** — 상태 순환 후 메인메뉴 복귀 정상 | — |
| 12 | NetMenu 서버 프로토콜 (상태 4..15) | `NetMenu_KeyPressed` (`0x5939c`), `Network_getRankNum` (`0x56ab8`) | `NO` (서버 부재) | `SERVER-ONLY-DEAD` | N/A — 원본 WIPI TCP/랭킹 서버 종료 상태(`libroomofprey1.arm32` ELF 검증) | **N/A** — 오프라인 재시도 분기로 안전 종료 | — |
| 13 | InfoMenu (네트워크/결제 정보 팝업) | `InfoMenu_OnMsgOpen` (`0x49348`, 0 callers) | `NO` (데드코드) | `SERVER-ONLY-DEAD` | N/A — Pass-2 `libroomofprey1.arm32` ELF 디코딩 직접 재확인: `0x49348`/`0x4951c`/`0x49680` 대상 외부 `B`/`BL` 호출 `0`건 | **N/A** — 원본에서 도달 불가 데드 UI | — |
| 14 | 게임 종료 → 셀렉터 복귀 (`게임종료 → 돌아가기`) | `MenuFrame` + `src/app.js:4085,7525` (`exit-return`) | `YES` | `REAL-NATIVE` | **PASS (P3 경미)** — 메인메뉴 종료 선택 시 `http://127.0.0.1:4180/` 복귀 및 히스토리 유지 (`v2/v2-sel-after-p1-exit.png`) | **PASS (P3 경미)** — 셀렉터 복귀 자체는 정상이나 직접 `/?game=1` 진입 시 `roomofprey.series.last` 미기록으로 Card 1 `최근 플레이` 배지 누락 (`v2-part1-report.json`) | `P1-G05` |
| 15 | Dual-Mode (`?patch=strict-original` / `?patchMode=strict-original`) | `PatchPolicy` (`src/packs/rop1/core/patches/`) vs `src/entry.js:64` | `NO` (URL 무시) | `DEGRADED` | **FAIL** — Pass-2 재검증 결과 `?game=1&patch=strict-original` 및 `&patchMode=strict-original` 모두 패치된 Help 1(`아이콘 1번째`)·Help 5(`nostalgic9ine@gmail.com`) 그대로 출력 (`v2/v2-g02-patch-help5.png`, `v2/v2-g02-patchMode-help5.png`) | **FAIL** — Pack 1이 `boot.js`의 `?patch=` 파서를 거치지 않아 `strict-original` 전환 불가 (`401`개 패치 비활성화 경로 미연결) | `P1-G02` |
| 16 | 오프닝 컷신 & 독가스 카운트다운 HUD | `GameFrame_Render` (`0x3dad4`), `_drawTimer` (`0x3d240`) | `YES` | `REAL-NATIVE` | **PASS** — 맵 105 오프닝 대화창·화자/화살표 정상, 후반 맵 상단 타이머 HUD(`09'59"20`, `04'47"66` 등) 겹침 0 (`.../p2-opening-dialogue.png`, `v2/v2-p2-map19-timer-mid.png`) | **PASS** — 타이프라이터, Enter 즉시완성/진행, 컷신 자동 전환 및 10분 실카운트다운 정상 | — |
| 17 | 방 탐색, 커서, 맵 패닝 & 획득 팝업 | `GameFrame` + `drawCursor` (`0x4ae1c`) + `native-acquisition.js` | `YES` | `REAL-NATIVE` | **PASS** — Map 0 조사, 풋 엣지 화살표 커서, Map 7 와이드 패닝, `커터칼`/`핀` 획득 팝업 정상 (`.../p2-room0-idle.png`, `.../p2-foot-edge-cursor.png`, `.../p2-wide-map7-pan.png`, `.../p2-acquire-popup.png`) | **PASS** — Map 0 초기·인게임 룸 획득 팝업은 `#native-menu-layer hidden:true`로 `acquire-ok` 정상 적중 확인(`v2-part1-report.json`), 클릭/키 커서·핫스팟·맵 전환 정상 | `P1-G03` (aria `#status`) |
| 18 | 모바일 인게임 탐색 & 수첩 (`412x915`, `844x390`) | Responsive `.frame-wrap` + `.touch-*` | `YES` | `REAL-NATIVE` | **PASS (P3 경미)** — 세로 방/메뉴/미니맵 선명(`v2/v2-g04-portrait-menu.png`). 가로 `844x390`에서 `0.975x` 최근접 축소로 하단 `"이이템 기방"` 및 타이틀 `"계속 ㅎ·시려면"` 획 탈락 확인(`v2/v2-g04-landscape-menu.png`, `v2/v2-g04-landscape-title.png`), 세로/가로 래스터 `colsSample` 픽셀 자체는 동일 | **PASS** — 터치 탐색/메뉴 열기/닫기 오버플로우 `false/false` | `P1-G04` |
| 19 | 수첩 개요 & 가방 (조사·사용·조합·분해·인수인계) | `GMenuFrame_Render` (`0x3b484`) + `Bag` | `YES` | `DEGRADED` | **PASS** (시각) — 개요, 가방 3x5 슬롯, 팝업, 조합 선택, 조합 결과(`녹은 초`·`초 바른 장갑`), 분해, 전달(`transferRow 24`까지) 화면 정상 (`v2/v2-g01-combine-acquire-modal.png`, `.../p2-menu-after-combine1.png`, `.../p2-menu-transfer.png`) | **FAIL (포인터 가로채기)** — 가방 조합/분해 후 `#acquire-layer` `acquire-ok` 좌표 `document.elementFromPoint`가 뒤쪽 `#native-menu-layer slot 7` 적중; raw 마우스 클릭 시 모달이 닫히면서 슬롯 선택까지 `slot 1`로 오변경됨(`v2/v2-g01-after-mouse-click-blocked.png`, `v2-part1-report.json`) | `P1-G01`, `P1-G03` |
| 20 | 인물 파일 / 캐릭터 선택 / 키워드 파일 / 인게임 설정 | `CharMenu` (`0x2f940`), `CharInfoMenu` (`0x2f558`), `CharSelMenu` (`0x2faec`), `KeywordMenu` (`0x4cec4`), `OptionMenu` (`0x5a908`) | `YES` | `REAL-NATIVE` | **PASS** — 인물 상세(`v2/v2-p1-char-detail.png`), 키워드 상세, 캐릭터 전달 리스트, 인게임 설정 탭 모두 오탈자·클리핑 0 | **PASS** — 17개 `Escape` 왕복 경로 전수 및 탭 전환·읽음 상태·인게임 사운드 OFF→ON 반영 모두 정상 | — |
| 21 | 미니맵 오버레이 (`MiniMap`) | `MiniMap_OnMsgMiniMap` (`0x56504`) | `YES` | `REAL-NATIVE` | **PASS** — Map 1(`5층 사무실`)·Map 2(`5층 복도`) 현재 위치 적색 체크 정상 (`v2/v2-p1-minimap.png`, `.../p2-minimap.png`) | **PASS** — 키/버튼 토글 및 `Escape` 닫기 복귀 정상 | — |
| 22 | 게임 메뉴, 저장, 퀵세이브, 새로고침 불러오기 & 2회차 재도전 | `QuitMenu` (`0x5b80c`), `QuikSave` (`0x5b774`), `LoadFrame` (`0x4d6d4`) | `YES` | `REAL-NATIVE` | **PASS** — 저장 안내, 퀵세이브(`v2/v2-p1-quicksave.png`), 이어하기 확인(`v2/v2-p1-load-confirm.png`), Map 1 리로드 복원(`v2/v2-p1-reloaded-map1.png`) 및 Ending 1 후 NG+ 재도전(`v2/v2-p3-ngplus-map0-idle.png`) 정상 | **PASS** — 풀 페이지 리로드 후 Map 1/Map 2/NG+ Map 0 상태 정확히 복원 | — |
| 23 | 선택지 화면 & 제한적 참조 수첩 (`choiceRef`) | `EventMgr_setSelect` (`0x36c74`), `drawSelect` (`0x35b30`) | `YES` | `REAL-NATIVE` | **PASS** — 2회차 Map 0 상자 선택지(`이건 꿈이다`/`아니, 현실이다`, `v2/v2-p3-ngplus-choice.png`) 및 ESC 참조 수첩(인물/키워드 활성, 가방/설정/종료 비활성 `"true"`, `v2/v2-p3-choice-ref.png`) 정상 | **PASS** — 캔버스 선택지 클릭 + ESC 참조 수첩 왕복 + `"이건 꿈이다"` 선택 시 Map 110 → Ending 2(`GameOver Kind 3`) 분기 확인 | — |
| 24 | 오디오 엔진 (`20/20` `.ogg`, 제스처 언락 & 옵션/음소거) | `src/platform/shell/host-audio.js` | `YES` | `REAL-NATIVE` | N/A (비시각) | **PASS** — Pass-2 `v2-part1` 중 `/assets/audio/*.ogg` 97건 네트워크 요청 200 OK, Title/인게임 `OptionMenu` 사운드 OFF→ON(`"5"→"0"→"5"`) 및 BGM 토글 정상 | — |
| 25 | 미니게임 ID 0: 벽 부수기 (`Wall Break`) | `MiniGame_Render ID0` (`0x55140..0x55228`) | `YES` | `REAL-NATIVE` | **PASS** — 벽 격자 타격 및 해머 연출(`v2/v2-p3-mini0-wall.png`), `"문을 발견했다"` 정상 (`.../p2-mini0-win.png`) | **PASS** — 6격자 클릭/키보드 입력 및 클리어 후 메인 룸 진행 | — |
| 26 | 미니게임 ID 1: 수증기 닦기 (`Steam`) | `MiniGame_Render ID1` (`0x553e4..0x5556c`) | `YES` | `REAL-NATIVE` | **PASS** — 증기 제거 및 `"의문의 문자를 얻었다"` 정상 (`v2/v2-p3-mini1.png`, `.../p2-mini1-win.png`) | **PASS** — 구역별 홀드 제거 및 완료 팝업 확인 정상 | — |
| 27 | 미니게임 ID 2: 슬라이딩 퍼즐 (`Puzzle`) | `MiniGame_Render ID2` (`0x55284..0x55358`) | `YES` | `REAL-NATIVE` | **PASS** — 3x3 퍼즐 및 `O K` 정렬(`v2/v2-p3-mini2.png`, `.../p2-mini2-solved.png`) | **PASS** — 셀 클릭 이동(프레임 틱 동기화) 및 `OK` 확인 클리어 정상 | — |
| 28 | 미니게임 ID 3: 석판 맞추기 (`Slate`) | `MiniGame_Render ID3` (`0x55574..0x55724`) | `YES` | `REAL-NATIVE` | **PASS** — 3석판 정렬 완료 `"이들을 구하고자 한다면..."` 정상 (`v2/v2-p3-mini3-aligned.png`) | **PASS** — 석판 3개 선택·이동·정렬 완료 정상 | — |
| 29 | 미니게임 ID 4 & 5: 도어록 1·2 (`Lock`) | `MiniGame_Render Lock` (`0x54e70..0x54f70`) | `YES` | `REAL-NATIVE` | **PASS** — 디지털 도어록 다이얼(`000` 초기 / `317` 등) 및 `"도어록 해제"` 팝업 정상 (`v2/v2-p3-mini5.png`, `v2/v2-p3-mini4-solved.png`) | **PASS** — ID 4, ID 5 모두 다이얼 증감 입력 및 해제 정상(`ROP1-B318` 패치 `"도어록 해제"`) | — |
| 30 | 미니게임 ID 6: 후반 도어록 변형 (E16 루트 Map 25) | `MiniGame_Render Lock` (`0x54e70..0x54f70`) | `YES` (**Pass-2 해소**) | `REAL-NATIVE` | **PASS** — Pass-2 E16 실동선(`task-2055`)에서 다이얼 `415` 입력 및 `"도어록 해제"` 팝업 육안 확인 (`v2/v2-p3-mini6-lock415.png`, `v2/v2-p3-mini6-solved.png`) | **PASS** — Pass-1 `NOT-TESTED` 항목을 Pass-2 순수 플레이로 직접 클리어·검증 완료 | — |
| 31 | 게임오버 Kind 1 (`GameOver`: Ending 1) | `GameOver_OnMsgOpen` (`0x3ded0`), `_Render` (`0x3eafc`) | `YES` | `REAL-NATIVE` | **PASS** — 암전 스포트라이트 국화·노트북 연출 선명 (`v2/v2-p3-ending1-go-kind1.png`). (`[V2-RECLASSIFIED]`: Pass-1이 여기 함께 묶었던 Ending 2 `이건 꿈이다`는 실제 **Kind 3**으로 행 32로 이관) | **PASS** — `wait: "gameover"`, Ending 1 프로파일(`Slot 1`) 기록 및 Map 105/106 → NG+ Map 0 전환 정상 | — |
| 32 | 게임오버 Kinds 0 / 2 / 3 (시간초과·조기배드·트루엔딩 하늘) | `GameOver_Render/RenderSky` (`0x3ec0c`, `0x3eee0`) | **PARTIAL (`0,3` YES / `2` NO)** | **`NOT-TESTED` (PARTIAL LIVE)** | **PASS (`Kind 0 & 3`) / `NOT-TESTED` (`Kind 2`)** — Pass-2 Part 2(`task-1417`)에서 588.7초 자연 대기 후 Ending 0 + `GameOver Kind 0` REC0 → Map 16 재시작 확인(`v2/v2-p2-ending0-dialogue.png`, `v2/v2-p2-ending0-banner.png`, `v2/v2-p2-gameover-kind0.png`, `v2/v2-p2-go0-retry-map16.png`); Pass-2 Part 3에서 NG+ `"이건 꿈이다"`→Ending 2 **`GameOver Kind 3`** REC0 → `MainMenu` 확인(`v2/v2-p3-ending2-go-kind3.png`). `Kind 2`(Ending 16 하늘)는 `task-2263` E16 step 218 미도달 | **PARTIAL PASS (`Kind 0, 3`) / `NOT-TESTED` (`Kind 2`)** — `Kind 2` 미도달로 총괄표는 보수적으로 `미검증 (CODE-ONLY)`로 분류 | — |
| 33 | 엔딩 크레딧 (`Credits` 롤 화면) | `GameOver_StepLoad` (`0x3e238`), `_StepDraw` (`0x3df28`) | `NO` (E16 미도달) | **`NOT-TESTED (CODE-ONLY)`** | **`NOT-TESTED`** — Pass-2 최종 런(`task-2263`)이 E16 step 218/219에서 정지하여 Ending 16 후 크레딧 롤 미진입 | **`NOT-TESTED (CODE-ONLY)`** — 정적 구현(`src/ui/native-credits.js`, `src/render/native-credits.js`) 확인, 라이브 미도달 | — |
| 34 | 클라우드 세이브 / 계정 입력 모듈 (지연 서브시스템) | N/A (`src/storage/rop1-storage.js`, `src/ui/account*.js`) | `NO` (미연결) | `NOT-WIRED` | N/A — `entry.js`/`app.js`/`index.html` 어디에도 마운트되지 않음 | **N/A** — 로컬 `localStorage` 저장/불러오기만 활성 | — |

---

## 3. 코드·네이티브 정합성 전수 스캔 (Static & Native Blind-Spot Audit)

### 3.1 네이티브 ARM32 심볼 ↔ JS 구현 전수 대조표

| 네이티브 심볼 (`libroomofprey1.arm32`) | ARM32 VA | JS 구현 위치 | 등급 & 판정 |
|---|---|---|---|
| `HandsOnFrame_Render` / `_SetElementFunc` | `0x490cc` / `0x49038` | `src/ui/native-startup-splash.js`, `src/render/native-startup-splash.js` | `REAL-NATIVE` |
| `TitleFrame_Render` / `_KeyPressed` | `0x5de7c` / `0x5e1e8` | `src/ui/native-title-menu.js`, `src/render/native-title-menu.js` | `REAL-NATIVE` |
| `MenuFrame_Initialize` / `_select` / `_KeyPressed` | `0x521fc` / `0x51f54` / `0x51ff0` | `src/ui/native-title-menu.js`, `src/app.js` | `REAL-NATIVE` |
| `NewGame_KeyPressed` / `NewGameSub_Render` | `0x5a29c` / `0x598d0` | `src/ui/native-title-menu.js` (`MAP_TO_LOAD_NEW_CYCLE = -4`) | `REAL-NATIVE` |
| `LoadFrame_Process` / `_Finalize` | `0x4d6d4` / `0x4d5fc` | `src/app.js`, `src/game/player-actions.js` | `REAL-NATIVE` |
| `OptionMenu_OnMsgOpen` | `0x5a908` | `src/ui/native-secondary-menu.js` | `REAL-NATIVE` |
| `HelpMenu_OnMsgOpen` | `0x49b6c` | `src/ui/native-secondary-menu.js`, `src/resources/native-help-text.js` | `REAL-NATIVE` |
| `EndMenu_Render` | `0x4c404` | `src/ui/native-secondary-menu.js` | `REAL-NATIVE` |
| `NetMenu_OnMsgOpen` / `_Render` / `_KeyPressed` | `0x586f8` / `0x587e8` / `0x5939c` | `src/ui/native-network-menu.js`, `src/render/native-network-menu.js` | `REAL-NATIVE` (`0..3`) / `SERVER-ONLY-DEAD` (`4..15`) |
| `Network_getRankNum` | `0x56ab8` | 서버 전용 랭킹 RPC | `SERVER-ONLY-DEAD` |
| `InfoMenu_OnMsgOpen` / `_DrawAskCon` / `_Render` / `_KeyPressed` / `_checkTouchPoint` | `0x49348` / `0x4951c` / `0x49680` / `0x493d8` / `0x4924c` | 미구현 (Pass-2 ELF 디코딩 직접 검증: 외부 `B`/`BL` 호출 `0`건 확인) | `SERVER-ONLY-DEAD` |
| `GameFrame_Render` / `_KeyProcess` / `_drawTimer` | `0x3dad4` / `0x3d784` / `0x3d240` | `src/app.js`, `src/render/renderer.js`, `src/render/native-cursor.js` (`drawCursor 0x4ae1c`) | `REAL-NATIVE` |
| `EventMgr_setSelect` / `drawSelect` / `KeyPressed` / `checkTouchSelect` | `0x36c74` / `0x35b30` / `0x378fc` / `0x35670` | `src/ui/native-choice.js`, `src/app.js:2490-2665` (`!INSPECT` 시 캔버스 직접 렌더링) | `REAL-NATIVE` |
| `GMenuFrame_Render` / `_OpenShortMenu` | `0x3b484` / `0x3b26c` | `src/ui/native-menu.js`, `src/render/native-menu.js`, `src/ui/native-acquisition.js` | `DEGRADED` (`P1-G01`: 획득 팝업 z-order) |
| `CharMenu` / `CharInfoMenu` / `CharSelMenu` | `0x2f940` / `0x2f558` / `0x2faec` | `src/ui/native-secondary-menu.js` | `REAL-NATIVE` |
| `KeywordMenu_OnMsgOpen` | `0x4cec4` | `src/ui/native-secondary-menu.js` | `REAL-NATIVE` |
| `QuitMenu_OnMsgMenu` / `QuikSave_OnMsgOpen` | `0x5b80c` / `0x5b774` | `src/ui/native-secondary-menu.js`, `src/ui/native-quicksave.js` | `REAL-NATIVE` (`P1-G05`: 직접 `/?game=1` 종료 시 셀렉터 최근 배지 미기록) |
| `MiniMap_OnMsgMiniMap` | `0x56504` | `src/app.js`, `src/resources/maps.js` | `REAL-NATIVE` |
| `MiniGame_Initialize` / `_Process` / `_Render` / `_checkTouchPoint` | `0x55864` / `0x53c10` / `0x54e34` / `0x53064` | `src/minigames/index.js`, `view.js`, `wall.js` (`0x55140`), `steam.js` (`0x553e4`), `puzzle.js` (`0x55284`), `slate.js` (`0x55574`), `lock.js` (`0x54e70`), `popup.js` (`0x5390c`) | `REAL-NATIVE` (`ID 0..6` 전수 라이브 검증 완료) |
| `GameOver_OnMsgOpen` / `_Render` / `_RenderSky` | `0x3ded0` / `0x3ec0c` / `0x3eee0` | `src/ui/native-gameover.js`, `src/render/native-gameover.js` | `REAL-NATIVE` (`Kind 1` LIVE) / `NOT-TESTED (CODE-ONLY)` (`Kinds 0/2/3`: Kind 0·3 LIVE PASS, Kind 2 미도달) |
| `GameOver_StepLoad` / `_StepDraw` / `_StepKeyPress` | `0x3e238` / `0x3df28` / `0x3de60` | `src/ui/native-credits.js`, `src/render/native-credits.js` | `NOT-TESTED (CODE-ONLY)` |

### 3.2 정적 스텁·와이어프레임·디버그 아웃라인·비동기 레이스 전수 스캔

1. **`strokeRect` 전수 조사 (0건의 가짜 와이어프레임/디버그 누출)**:
   - `src/render/renderer.js:886-888` 핫스팟 디버그 사각형은 `src/app.js:9947`의 `if (INSPECT)` 가드 내부에서만 동작하며 정상 플레이어 모드(`!INSPECT`)에서는 완전히 비활성화됨.
   - `src/app.js:6539`, `src/render/native-menu.js:256,287`, `src/render/native-common-notice.js:124`, `src/render/native-title-menu.js:442,642`, `src/render/native-acquisition.js:64`, `src/render/renderer.js:1569`의 `strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)` 호출은 모두 네이티브 `DM_DrawRect` 1px 테두리 재현 용도임.
   - `src/render/renderer.js:1693` (`paintPopup` `1664-1698`)는 `acquireModelForPopup`이 `null`일 때만 사용되는 폴백이며, 실제 플레이에서는 `src/ui/native-acquisition.js`가 동작함 (`p2-acquire-popup.png` 확인).
2. **`placeholder` / 미배선 모듈 스캔**:
   - `src/game/registry.js`의 `placeholderPack`은 미출시 팩 스켈레톤 전용이며 Pack 1~6은 `SERIES_LIST`(`src/game/series-list.js:21-28`)에 정식 등록됨 (`playable: true`).
   - `src/storage/rop1-storage.js`, `src/storage/cloud-saves.js`, `src/storage/rop1-worker-ready.js`, `src/ui/account.js`, `src/ui/account-session.js`, `src/ui/account-input.js`는 `src/entry.js`, `src/app.js`, `public/index.html`에서 전혀 참조되지 않는 **`NOT-WIRED`** 지연 클라우드/계정 모듈임.
   - `#native-choice-layer`는 `!INSPECT` 모드에서 `src/app.js:2607-2617`에 의해 의도적으로 숨김(`hidden = true`) 처리되어 선택지 DOM/캔버스 이중 입력을 차단함(정상 플레이어는 캔버스 렌더링 + `handleChoicePointer`/`handleChoiceKey`로 조작).
3. **모달 레이스 및 Z-Order 스캔 (`P1-G01`)**:
   - `public/styles.css:285-295`에서 `#native-menu-layer`와 `#acquire-layer`가 동일하게 `z-index: 10`을 공유함. Map 0 등에서 `ensureAcquireLayer()`(`src/app.js:4247-4251`)가 먼저 DOM에 추가된 뒤 `ensureNativeMenuLayer()`(`src/app.js:3002`)가 뒤에 append되면, DOM 순서상 `#native-menu-layer`가 `#acquire-layer` 위에 배치됨.
   - 게다가 `src/app.js:2162-2169`는 `layer.inert = coveredBySecondary`로 `#secondary-menu-layer`만 감싸고 `menuAcquireQueue.length > 0`(`#acquire-layer` 열림 상태)를 누락하여, 가방 조합·분해 획득 모달에서 클릭/터치가 뒤쪽 슬롯 버튼으로 통과함.
4. **패치 테이블 & Dual-Mode (`P1-G02`)**:
   - `src/**/*.js` 전수 집계 기준 고유 `ROP1-B\d+` 패치 ID **401건** (`max: ROP1-B410`, `ROP1-D*`: 0건).
   - `src/entry.js:64`가 Pack 1을 `src/platform/shell/boot.js`의 `resolvePackSelection`(`boot.js:30-32`, `?patch=strict-original` 파싱)을 거치지 않고 `./app.js`로 직접 부팅하며, `src/app.js:73,10087` 역시 URL의 `?patch=` / `?patchMode=`를 읽어 `setActivePatchPolicy(STRICT_ORIGINAL_POLICY)`를 호출하지 않아 항상 `'patched'` 정책만 실행됨.
5. **오디오, 저장/불러오기, 반응형 점검**:
   - **오디오**: `public/assets/audio/` 파일 `20`개 ↔ `public/assets/manifest.json` `audio` 키 `20`개 일치(`screens: 0`, `refused: 0`). 실플레이 중 `.ogg` 12건 로드 및 `m` 키 음소거 토글(`#btn-sound` `aria-pressed`) 검증 완료.
   - **저장/리로드**: `roomofprey.profile`(옵션 + Ending 1 해금 `[2,0,0]`)과 수동/퀵세이브 `localStorage`가 풀 페이지 리로드 후 Map 2(`0:01:32`) 및 2회차 재도전 컨펌까지 정확히 복원됨.
   - **모바일 (`412x915` / `844x390`)**: Pack Selector 및 Pack 1 모두 `overflowX: false, overflowY: false` 달성. 단 `844x390` 가로 뷰포트에서 400px 높이를 390px(`0.975x`)로 최근접 축소하면서 하단 박스 `"아이템 가방"` 한글 스트로크 미세 떨림 발생(`P1-G04`).

---

## 4. 결함 상세 목록 (Defect Register — P1-G01 .. P1-G05)

### `P1-G01`: 가방 조합/분해 후 획득 팝업(`#acquire-layer`) OK 버튼이 뒤쪽 메뉴 슬롯에 가로채여 액셔너빌리티 차단 및 배경 슬롯 오선택 발생
- **Severity**: `P1-Major`
- **Category**: UI Modal Z-Order / Input Interception
- **Status**: `[V2-CONFIRMED]`
- **Symptom + Pure Player Repro**:
  1. Map 0 등에서 아이템 획득 팝업(`#acquire-layer`)을 최소 1회 연다. (Pass-2 확인: Map 0 초기 및 인게임 룸 단독 획득 팝업은 `#native-menu-layer hidden:true` 상태이므로 `acquire-ok`가 정상 적중되어 영향 없음.)
  2. Map 1에서 `ESC`/`i`로 수첩을 열어 `아이템 가방`에 진입한 뒤, 두 아이템을 조합(`조합` → 두 번째 아이템 선택, 예: `라이터` + `초` → `녹은 초`)하거나 분해를 실행한다.
  3. 화면 중앙에 조합 결과 아이템 획득 팝업(`#acquire-layer`)이 뜬 상태에서 `acquire-ok` 버튼 중심 좌표를 대상으로 포인터 적중(`document.elementFromPoint`) 및 실제 마우스 클릭을 수행한다.
  4. **기대 동작**: `#acquire-layer`의 `acquire-ok` 버튼이 최상단 히트 타깃이며, 클릭/터치 시 뒷면 가방 슬롯 선택 상태 변경 없이 팝업만 닫혀야 한다.
  5. **실제 동작**: `acquire-ok`(`522,262,234x102`) 중심 좌표의 `document.elementFromPoint`는 뒤쪽 `#native-menu-layer button[data-menu-action="slot"][data-slot="7"]`을 반환하여 Playwright 액션/접근성 히트가 가로채어진다. raw 마우스 좌표 클릭 시 `#native-menu-layer`의 포인터 핸들러(`nativePointerPress → menuTouchAt`)가 팝업을 닫는 동시에 배경 슬롯 선택까지 **`slot 1`로 오변경**시킨다(`v2-part1-report.json`: `selectedSlotAfterClick: "1"`).
- **Screenshot / Runtime Observation**:
  - Pass-1: `audit-part2a` 실브라우저 검증 로그(`task-860.log`)에서 `acquire-ok` 중심 `elementFromPoint`가 `slot` 버튼으로 판명.
  - Pass-2 (`v2-part1-report.json`): `wrapChildrenOrder`에서 `#acquire-layer`(`hidden:false, inert:false, zIndex:10`)가 `#native-menu-layer`(`hidden:false, inert:false, zIndex:10`)보다 DOM 앞순서로 확인됨 (`v2-g01-combine-acquire-modal.png` → raw 클릭 후 적색 체크가 `slot 1`로 이동한 `v2-g01-after-mouse-click-blocked.png`).
- **Root Cause**:
  - `public/styles.css:285-295`: `#native-menu-layer`와 `#acquire-layer`가 동일한 `z-index: 10`을 공유함.
  - `src/app.js:4247-4251` (`ensureAcquireLayer`)보다 `src/app.js:3002` (`ensureNativeMenuLayer`)가 나중에 호출되어 `.frame-wrap`에 append되면 DOM 쌓임 순서상 `#native-menu-layer`가 `#acquire-layer` 위에 놓임.
  - `src/app.js:2162-2169`: `layer.inert = coveredBySecondary`가 `#secondary-menu-layer` 열림 여부만 검사하고 `menuAcquireQueue.length > 0` (`src/app.js:4232,4344`)에 의해 `#acquire-layer`가 열린 경우를 `inert` 대상에서 누락함.
- **Canonical Structural Fix Blueprint**:
  1. `public/styles.css:285-295`에서 모달 계층 레이어 z-index 계층을 명확히 분리한다 (`#native-menu-layer` < `#secondary-menu-layer` < `#acquire-layer`, 예: 각각 `10` / `15` / `20`, 또는 최상위 단일 모달 스택 정책 확립).
  2. `src/app.js:2162-2169`에서 `#native-menu-layer`의 `inert` 조건에 `menuAcquireQueue.length > 0` (`acquireLayer`가 활성인 상태)을 포함해 최상단 모달 아래 레이어의 포인터/포커스 가로채기를 구조적으로 차단한다. (레거시 별칭/어댑터 금지)

---

### `P1-G02`: Pack 1에서 `?patch=strict-original` / `?patchMode=strict-original` Dual-Mode URL 파라미터가 무시됨
- **Severity**: `P1-Major`
- **Category**: Dual-Mode Parity / Boot Routing
- **Status**: `[V2-CONFIRMED]`
- **Symptom + Pure Player Repro**:
  1. 브라우저에서 `http://127.0.0.1:4180/?game=1&patch=strict-original` 또는 `http://127.0.0.1:4180/?game=1&patchMode=strict-original`로 접속한다.
  2. 타이틀 → 메인메뉴 → `도움말` → 토픽 `1` 및 토픽 `5`로 이동한다.
  3. **기대 동작**: `strict-original` 모드에서는 `ROP1-B*` 패치 및 도움말/카탈로그 오버레이가 비활성화되어 원판 문자열이 노출되어야 한다.
  4. **실제 동작**: 두 URL 파라미터 모두 패치 적용 문자열인 Help 1(`"아이콘 1번째"`) 및 Help 5(`"이메일 : nostalgic9ine@gmail.com"` / `"v.1.0.0"`)를 그대로 출력한다.
- **Screenshot Visual Observation**:
  - Pass-1: `.../p2-strict-original-ignored-help5.png`
  - Pass-2: `v2-g02-patch-help1.png`, `v2-g02-patch-help5.png`, `v2-g02-patchMode-help1.png`, `v2-g02-patchMode-help5.png`에서 두 쿼리 키 모두 동일 패치 문자열 출력 재확인.
- **Root Cause**:
  - `src/entry.js:64`: Pack 1(`game=1`)은 Pack 2~6용 `src/platform/shell/boot.js` (`resolvePackSelection`, `boot.js:30-32`에서 `?patch=strict-original` 파싱)를 우회하고 `./app.js`로 직접 진입함.
  - `src/app.js:73,10087`: `getActivePatchPolicy()`(`DEFAULT_PATCH_POLICY = 'patched'`)를 읽을 뿐 URL 쿼리(`?patch=` / `?patchMode=`)를 파싱하거나 `setActivePatchPolicy(STRICT_ORIGINAL_POLICY)`(`src/packs/rop1/core/patches/policy.js:141`)를 호출하는 초기화 경로가 부재함.
- **Canonical Structural Fix Blueprint**:
  1. Pack 1 부팅 진입점(`src/entry.js` 및 `src/app.js` 초기화 최상단)에서도 `src/platform/shell/boot.js`의 정식 URL 파라미터 해석과 동일하게 `?patch=strict-original`을 단일 정규 파라미터로 파싱해(혹은 Pack 1도 `boot.js` 포트/모드 계약을 공유하도록 통합해) 부팅 즉시 `setActivePatchPolicy(STRICT_ORIGINAL_POLICY)` 및 VM 세션 `patchMode`를 설정한다. (하위호환 별칭 심 추가 금지, Pack 2~6과 동일한 단일 파라미터 계약 사용)

---

### `P1-G03`: 비가시 접근성 라이브 리전(`#status`)에 이전 화면의 안내 문구가 스테일 상태로 잔류함
- **Severity**: `P2-Minor`
- **Category**: Accessibility (`aria-live`) / State Synchronization
- **Status**: `[V2-CONFIRMED]`
- **Symptom + Pure Player Repro**:
  1. Map 1에서 가방 조합을 선택해 `#status`에 `"조합템을 선택하세요."`가 기록되게 한다 (`src/app.js:12659`), 또는 저장 후 `"저장 완료"`가 기록되게 한다.
  2. 조합 완료·수첩 종료 후 다른 맵(예: Map 2, Map 19 거울의방 등)으로 이동한다.
  3. **기대 동작**: 맵 진입·대화·컷신·수첩 종료 시 `role="status"`(`aria-live="polite"`) 영역이 현재 방 이름이나 빈 안내 상태로 갱신되어야 한다.
  4. **실제 동작**: `public/styles.css:835-842`에 의해 화면상에는 1x1px로 숨겨져 시각 누출은 없으나, DOM `#status` 텍스트는 Pass-2에서 수첩 조합 종료 후 Map 1 idle(`"저장 완료"`), Overview(`"조합템을 선택하세요."`), 나아가 E1 루트 Map 19 step 115(`"조합템을 선택하세요."`)까지 스테일 문구가 잔류함을 재확인했다(`v2-part1-report.json`, `task-2263` 로그).
- **Screenshot Visual Observation**:
  - Pass-1: `.../p2-menu-after-combine1.png`, `.../p2-minimap.png` / Pass-2: `v2-part1-report.json` (`p1g03` 배열) 및 `task-2263` Map 19/22/24/30 로그에서 `"조합템을 선택하세요."` 지속 잔류.
- **Root Cause**:
  - `public/index.html:38`: `<p id="status" class="status" role="status" aria-live="polite">`가 선언되어 있고 `src/app.js:12659` 등에서 `notify(...)`로 갱신되나, `nativeMenu.close()`, 방 전환, 컷신 진입 시 `notify(...)`를 정합하게 초기화/동기화하지 않음.
- **Canonical Structural Fix Blueprint**:
  1. `nativeMenu` 종료 시점 및 맵/세션 상태 전이 핸들러에서 `#status` 라이브 리전을 현재 방 이름 또는 빈 상태(`''`)로 일관되게 동기화하는 단일 상태-라이브리전 싱크 경로를 둔다.

---

### `P1-G04`: 모바일 가로(`844x390`) 뷰포트에서 `0.975x` 최근접 축소로 인한 픽셀 한글 미세 떨림
- **Severity**: `P3-Polish`
- **Category**: Mobile Landscape Visual Fidelity
- **Status**: `[V2-CONFIRMED]`
- **Symptom + Pure Player Repro**:
  1. 뷰포트를 모바일 가로(`844x390`)로 설정하고 `/?game=1` 타이틀 및 인게임 수첩 메뉴를 연다.
  2. 타이틀 적색 안내문구 `"계속 하시려면"` 및 수첩 하단 설명 박스 `"아이템 가방"`의 자모를 관찰한다.
- **Screenshot Visual Observation**:
  - Pass-1: `.../p2-mobile-landscape-menu.png`
  - Pass-2: `v2-g04-landscape-menu.png`에서 `"이이템 기방"`, `v2-g04-landscape-title.png`에서 `"계속 ㅎ·시려면"`(세로획 탈락) 재현. 반면 `v2-g04-portrait-menu.png` 및 `v2-g04-portrait-title.png`(`412x915`, `scaleFactor: 1.7166x`)에서는 선명하게 `"아이템 가방"`, `"계속 하시려면"`으로 표시되며, 캔버스 원본 `240x400` 래스터 샘플(`colsSample`)의 `inkRows` 배열은 세로/가로가 100% 동일해 CSS `0.975x` 다운스케일 양자화가 단독 원인임을 실험적으로 입증(`v2-part1-report.json`).
- **Root Cause**:
  - `844x390` 뷰포트 높이가 원본 캔버스 높이 `400px`보다 `10px` 작아 `1x` 미만(`0.975x`)의 비정수 축소가 `pixelated` 렌더링에 적용되면서 1px 단위의 소형 비트맵 한글 획이 탈락함.
- **Canonical Structural Fix Blueprint**:
  1. 뷰포트 축소 계수 `< 1.0` 구간(예: 모바일 가로 소형 화면)에서만 1px 글리프 획 탈락을 방지하는 다운샘플 필터링/컨테이너 보정 또는 가독성 보존 스케일링 규칙 적용을 검토한다 (`1x` 이상 정수/확대 뷰포트의 날카로운 픽셀 아트는 유지).

---

### `P1-G05`: `/?game=1` 직접 URL 진입 후 `게임종료 → 돌아가기` 시 셀렉터 `최근 플레이` 배지 미갱신
- **Severity**: `P3-Polish`
- **Category**: Pack Selector Last-Played Persistence
- **Status**: `[V2-ADDED]`
- **Symptom + Pure Player Repro**:
  1. `roomofprey.series.last`가 비어 있는 상태에서 `http://127.0.0.1:4180/?game=1`로 직접 진입한다 (셀렉터 카드 클릭 경유 X).
  2. 메인메뉴 `게임종료 → 돌아가기`를 선택해 셀렉터(`/`)로 복귀한다.
  3. **기대 동작**: 방금 플레이하고 종료한 `검은방 1` 카드에 `최근 플레이` 배지가 표시되는 것이 일관적이다.
  4. **실제 동작**: Pack Selector 카드 클릭(예: `Digit2` → `/?game=2` → `goBack()`)은 `roomofprey.series.last='2'`를 기록해 `최근 플레이` 배지가 표시되지만, 직접 `/?game=1` 진입 후 Pack 1 종료 복귀(`src/app.js:4085,7525`) 경로는 `roomofprey.series.last`를 기록하지 않아 Card 1에 `최근 플레이` 배지가 뜨지 않는다(`v2-sel-after-p1-exit.png`, `v2-part1-report.json`).
- **Root Cause**:
  - `last-played` 기록 책임이 Pack Selector 클릭 핸들러 측에만 있고, URL 쿼리로 직접 진입한 Pack 1 부팅 또는 `exit-return` 복귀 핸들러에는 존재하지 않음.
- **Canonical Structural Fix Blueprint**:
  1. 팩 부팅 성공 또는 셀렉터 `exit-return` 시점에 현재 실행 중인 `gameId`를 `roomofprey.series.last`에 공통으로 기록한다.

---

### `[INFO / DESIGN-PARITY]` (`[V2-RECLASSIFIED]` 보완): `Escape` 키의 타이틀·메인메뉴 동작 (Pack 1 vs Pack 2~6)
- **Pass-1 정정**: Pass-1은 `audit-part1-report.json`을 인용해 `Escape`가 "타이틀 및 메인메뉴에서 앱 내부에 머문다(`stayedOnTitle: true`)"고 기술했으나, Pass-2 실측(`v2-part1-report.json`: `onTitleMovedToMain: true`, `onMainStayedOnMain: true`) 및 `src/ui/native-title-menu.js:723-729` 대조 결과, **타이틀 화면(`TitleFrame_KeyPressed 0x5e1e8`)에서는 `Escape`(WIPI `CLR`)가 일반 키와 동일하게 `MainMenu`로 진입**하고, **`MainMenu` 진입 후 `Escape`를 누를 때만 앱 내부(`MainMenu`)에 머무른다**. Pack 2~6과 달리 `MainMenu` `Escape`로 셀렉터(`/`)로 이탈하지 않으며 복귀는 `게임종료 → 돌아가기`(`src/app.js:4085,7525`)로만 수행된다는 점은 원판 WIPI `CLR` 설계 충실성(`INFO`)으로 유지한다.

---

## 5. 2차 독립 검증 결과 (Independent Pass-2 Verification)

### 5.1 검증 범위 및 런타임 건전성 (Pass-2 Scope & Runtime Matrix)

| 실행 ID / 스크립트 | 검증 범위 & 조건 (Pure Player Mode, No `?inspect=1`) | 결과 | `console.error` | `pageerror` | HTTP `>= 400` | 리포트 / 로그 |
|---|---|---|---|---|---|---|
| `v2-part1-selector-menus.mjs` | Pack Selector (`/` 1280x800, 412x915, 844x390, 키보드 `Arrow`/`Home`/`End`/`2`, `?game=7`, `?game=abc`), Pack 1 전 메뉴 `Escape` 17경로, `QuickSave`, `QuitMenu` 저장/리로드, `NewGame` 삭제, `P1-G01..G05` 정밀 포렌식 | **PASS** | **0** | **0** | **0** (`97` `.ogg` 200 OK) | `.../scratch/v2-part1-report.json` |
| `v2-part2-timer-go0.mjs` | Pack 1 Map 19 자연 10분 독가스 타이머 만료 실대기 (`588,738ms`) → Ending 0 → `GameOver Kind 0` REC0 → Map 16 자동 재시작 → 저장 & `EndMenu` Slot 0 해금 검증 | **PASS** | **0** | **0** | **0** | `.../scratch/v2-part2-report.json` |
| `v2-part3-endings-walkthrough.mjs` (`task-2055`, `task-2186`, `task-2263`) | FC(102) → `MG0` → `Ending 1` (`MG1..5`, `Kind 1`) → `NG+ Map 0` → `choiceRef` → `Ending 2` (`Kind 3`) → `EndMenu` Slot 1·2 → `E16` (`MG6 Lock 415` `task-2055` 통과 / 최종 `task-2263` step 218 `Map 22→21` 어둠 대사에서 `openNotebook` 타임아웃 종료) | **PARTIAL PASS** (E1·NG+·`choiceRef`·E2 `Kind 3`·`MG0..6` 검증 / E16 `Kind 2`·`Credits` 미도달) | 미기록(크래시 없음) | **0** (미처리 예외 없음) | **0** (실패 트레이스 없음) | `task-2055` / `task-2263` log (`v2-part3-report.json` 미생성) |
| ARM32 ELF Static Audit (`python`) | `.cache/apk-kb/rop1/binaries/libroomofprey1.arm32` 심볼 테이블(`.symtab`/`.dynsym`) 및 `B`/`BL` 참조 전수 스캔 | **PASS** | — | — | — | `InfoMenu` 외부 `B`/`BL` `0`건 확인 |

### 5.2 Pass-1 감사 정합성 반론 및 재분류 표 (Audit Reconciliation Table)

| 대상 항목 | Pass-1 판정 | Pass-2 검증 결과 & 조치 | 재분류 상태 |
|---|---|---|---|
| `1.1` 총괄표 `REAL-NATIVE` `32`건 | 미도달(`NOT-TESTED`)인 `MG6`, `GameOver 0/2/3`, `Credits`까지 모두 `REAL-NATIVE`에 포함 | `MG6`은 `PASS` 해소, `Kind 0·3`은 `PASS` 확보, 미도달 `Kind 2`·`Credits` 2개 단위는 `미검증 (CODE-ONLY)`로 분리 (`30 라이브 + 2 CODE-ONLY`) | **정정 완료** |
| Row 30: `Minigame ID 6` | `NOT-TESTED` | Pass-2 E16 실동선(`task-2055`)에서 다이얼 `415`→`"도어록 해제"` 직접 클리어 확인 (`v2-p3-mini6-lock415.png`, `v2-p3-mini6-solved.png`) | **LIVE `PASS` 해소** |
| Row 31 vs 32: `이건 꿈이다 (Ending 2)` | Pass-1 Row 31이 `GameOver Kind 1`로 기술 | Pass-2 라이브(`v2-p3-ending2-go-kind3.png`) + `vm.js`/`maps` 대조 결과 **`GameOver Kind 3`**(MainMenu 복귀)임 확인 | **`[V2-RECLASSIFIED]`** |
| Row 32: `GameOver Kind 0` | `NOT-TESTED` | Pass-2 Part 2에서 Map 19 `588,738ms` 실카운트다운 만료 → Ending 0 → REC0 → Map 16 재시작 및 EndMenu Slot 0 확인 | **LIVE `PASS` (Kind 0/3) / `Kind 2 NOT-TESTED`** |
| Row 33: `Credits` | `NOT-TESTED` (`REAL-NATIVE` 합산) | `task-2263`가 step 218(Map 22→21 어둠 대사)에서 종료되어 미도달 → `미검증 (CODE-ONLY)`로 정직 분류 | **`CODE-ONLY` 분리** |
| `[INFO]` 타이틀 `Escape` | `stayedOnTitle: true`로 기술 | Pass-2 실측 및 `native-title-menu.js:723-729` 확인 결과 타이틀 `Escape`→`MainMenu` 전환, `MainMenu` `Escape`만 내부 유지 | **`[V2-RECLASSIFIED]`** |
| `InfoMenu (0x49348)` / `NetMenu 4..15` | APK 내 호출자 0건 / 서버 전용 | ARM32 ELF `.symtab` + `B`/`BL` 역추적으로 `0x49348/0x4951c/0x49680` 외부 호출 `0`건 재확인 | **재확인 (`SERVER-ONLY-DEAD`)** |
| `P1-G01`..`P1-G04` | Pass-1 `P1-OPEN` 4건 | 4건 모두 Pass-2 순수 플레이·픽셀·DOM 계측으로 실증 재현 | **`[V2-CONFIRMED]`** |
| 직접 `/?game=1` 종료 후 `최근 플레이` 누락 | 미기재 (`Row 3`/`14` 모두 정상으로 표기) | 카드 진입 종료는 배지 정상, 직접 `/?game=1` 진입→종료는 `roomofprey.series.last` 미갱신 | **`[V2-ADDED]` (`P1-G05`)** |

### 5.3 Pass-2 추가 확인 사항 및 검증된 실동선 목록 (Verified Live Items)
- **Pack Selector (`/`)**: 6개 카드(`1280x800`, `412x915`, `844x390`) 오버플로우 `false/false`, `3px solid` 포커스 링, `ArrowRight`/`ArrowDown`/`Home`/`End`/`Digit2`→`?game=2`→`goBack()` 시 `최근 플레이` 배지, `?game=7` 준비 중 페이지, `?game=abc` fallback 모두 검증.
- **프론트엔드·네비게이션·세이브**: `Splash`→`Title`→`MainMenu`→`NewGame`(기존 세이브 `"아니오"` 보존 / `"예"` 삭제 안내)→`OptionMenu`(Title/인게임 사운드 `"5"→"0"→"5"` 및 BGM 토글)→`Help 0..7`→`NetMenu 0→1→3→2`→`EndMenu`(Slot 0·1·2 3개 엔딩 실해금)→`QuickSave`→`QuitMenu` 저장 및 리로드 복원→`Escape` 17종 전이(`onTitleMovedToMain`, `onMainStayedOnMain`, `newGame/option/help/net/endMenu/transfer/bagPopup/bag/charDetail/charList/keyword/ingameOption/quit/overview/minimap`) 전수 통과.
- **미니게임 전 7종 (`ID 0..6`)**: `ID 0`(벽 부수기), `ID 1`(수증기), `ID 2`(3x3 퍼즐), `ID 3`(석판), `ID 4`(도어록), `ID 5`(도어록), `ID 6`(후반 도어록 `415`→`"도어록 해제"`) 모두 순수 플레이로 클리어 확인. (`frameLoop.miniFrame`이 `timer.period` ~100ms 틱으로 동작하므로 연속 빠른 터치는 프레임 커밋 대기 필요; `ROP1-B318` 패치로 `"도어록 해제"` 표기 확인.)
- **엔딩 및 종단 경계**: `Ending 0` (타임오버 `GameOver Kind 0` + Map 16 리트라이 + Slot 0), `Ending 1` (`GameOver Kind 1` + NG+ 전환 + Slot 1), `Ending 2` (`이건 꿈이다` `GameOver Kind 3` + MainMenu + Slot 2), `choiceRef` 제한 수첩 검증 완료.

### 5.4 `read_file` 직접 검수 스크린샷 인벤토리 (Pass-2 Key Evidence)
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-sel-desktop.png` — 데스크톱 셀렉터 6카드 & 포커스 링
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-sel-portrait.png` — 모바일 세로(`412x915`) 셀렉터 1열 6카드(클리핑 0)
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-sel-landscape.png` — 모바일 가로(`844x390`) 셀렉터 2x3 컴팩트
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-sel-coming-soon.png` — `?game=7` 준비 중 안내 페이지
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-sel-after-p1-exit.png` — `P1-G05` 직접 `/?game=1` 종료 복귀 후 Card 1 `최근 플레이` 배지 누락
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p1-splash.png` — `EA mobile` 스플래시
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p1-title.png` — 타이틀 화면 (`1.0.0`, `전체이용가`)
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p1-main.png` — 메인메뉴(`Title Escape` 진입 확인)
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p1-options.png` — 환경설정 메뉴
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p1-net0.png` — 순위보기 상태 0
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p1-net2-retry.png` — 순위보기 오프라인 재시도(상태 2)
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p1-char-detail.png` — 인물 상세(김주환)
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p1-minimap.png` — Map 1 미니맵
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p1-quicksave.png` — 퀵세이브 완료 팝업
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p1-load-confirm.png` — 이어하기 확인(`5층 사무실 0:01:16`)
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p1-reloaded-map1.png` — 리로드 후 Map 1 복원
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p1-newgame-delete-confirm.png` — 기존 세이브 삭제 확인(`아니오` 보존 검증)
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p1-newgame-delete-notice.png` — 기존 세이브 `"삭제완료"` 팝업
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-g01-combine-acquire-modal.png` — `P1-G01` 가방 조합 획득 팝업(`녹은 초`)
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-g01-after-mouse-click-blocked.png` — `P1-G01` raw 클릭 시 배경 슬롯 선택이 `slot 1`로 이동한 상태
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-g02-patch-help5.png` — `P1-G02` `?patch=strict-original` 무시(`nostalgic9ine@gmail.com`)
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-g02-patchMode-help5.png` — `P1-G02` `?patchMode=strict-original` 무시(`nostalgic9ine@gmail.com`)
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-g04-landscape-title.png` — `P1-G04` 가로 타이틀 `"계속 ㅎ·시려면"` 획 탈락
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-g04-portrait-title.png` — 세로 타이틀 `"계속 하시려면"` 정상 비교
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-g04-landscape-menu.png` — `P1-G04` 가로 가방 `"이이템 기방"` 획 탈락
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-g04-portrait-menu.png` — 세로 가방 `"아이템 가방"` 정상 비교
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p2-map19-timer-mid.png` — Map 19 가스 타이머 `04'47"66` 진행 중
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p2-ending0-dialogue.png` — 10분 만료 `.. 가스를 너무 많이 마셨다.`
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p2-ending0-banner.png` — `엔딩 0` 배너 전환
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p2-gameover-kind0.png` — `GameOver Kind 0` REC0 화면
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p2-go0-retry-map16.png` — GO0 후 Map 16 자동 재시작
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p2-go0-save-check.png` — 재시작 후 `"저장 완료"`
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p2-endmenu-slot0.png` — `EndMenu` Slot 0(`타임 오버 / 가스실에서의 최후`) 해금
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p3-mini0-wall.png` — 미니게임 ID 0(벽 부수기)
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p3-mini1.png` — 미니게임 ID 1(수증기)
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p3-mini2.png` — 미니게임 ID 2(슬라이딩 퍼즐)
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p3-mini3-aligned.png` — 미니게임 ID 3(석판 정렬 완료)
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p3-mini4-solved.png` — 미니게임 ID 4(`도어록 해제`)
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p3-mini5.png` — 미니게임 ID 5(도어록)
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p3-mini6-lock415.png` — 미니게임 ID 6(`415` 입력)
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p3-mini6-solved.png` — 미니게임 ID 6(`도어록 해제`, Pass-1 `NOT-TESTED` 해소)
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p3-ending1-go-kind1.png` — Ending 1 `GameOver Kind 1` REC0
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p3-ngplus-choice.png` — NG+ Map 0 선택지(`이건 꿈이다`/`아니, 현실이다`)
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p3-choice-ref.png` — `choiceRef` 제한 참조 수첩
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p3-ending2-go-kind3.png` — Ending 2 `GameOver Kind 3` REC0
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/v2-p3-endmenu-e1-e2.png` — `EndMenu` Slot 1 & Slot 2 금색 해금
- `C:/Users/ergo9/.gemini/antigravity-cli/brain/bce7ad20-207c-4dfd-a4a7-4c14b3692443/screenshots/diag-open-notebook-fail.png` — E16 `task-2263` step 218/219 중단 원인(Map 22→21 어둠 대사)

### 5.5 최종 서명 판정 (Final Sign-Off Verdict)
- **Overall Verdict**: **`CONDITIONAL PASS (P0: 0건 / P1-Major: 2건 [P1-G01, P1-G02] / P2-Minor: 1건 [P1-G03] / P3-Polish: 2건 [P1-G04, P1-G05] — 30/37 라이브 PASS, 2/37 FAIL, 2/37 NOT-TESTED [CODE-ONLY: Kind 2 & Credits], 3/37 N/A)`**
- **Release Readiness 요약**: 순수 플레이어 모드에서 크래시/소프트락(`P0`) 없이 1회차 엔딩 0·1, 2회차 엔딩 2, 미니게임 `ID 0..6` 전수, 저장/리로드, 모바일/데스크톱 레이아웃이 원판 WIPI 충실도로 동작한다. 다만 **`P1-G01`(가방 조합/분해 후 `#acquire-layer` vs `#native-menu-layer` 모달 스택/inert 누락)** 과 **`P1-G02`(Pack 1 `?patch=strict-original` Dual-Mode 부팅 우회)** 는 프로덕션 정합성 관점에서 P1 수정이 필요하며, **`GameOver Kind 2`** 와 **`Credits`** 는 본 Pass-2 루트 E16 후반(`step 218+`) 미완주로 인해 추후 E16 종단 전용 검증 또는 코드 수정 후 재검증 대상으로 남겨 둔다.
