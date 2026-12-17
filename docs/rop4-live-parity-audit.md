# Pack 4 (`검은방 4` / Room of Prey 4) — Live & Native Parity Audit Report (Pass 1 + Pass 2)

> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
> **역사적 감사 스냅샷**: 이 문서는 Wave 4 완료(`d47a9d04c`) 이전 실동선·UI 심층 감사의 Pass-1/Pass-2 기록 보존본이다. 이후 **Wave 3.5 (`cd6af6eb3`)** 및 **Wave 4 (`d47a9d04c`)**에서 `src/app.js`가 폐지되고 전 6팩(`src/packs/rop1..6/`) 호스트 모듈 분리·`PatchPolicy` 전면 게이팅·`ui-stack`/`FormTree` 계층 해소가 완료되었다. 현행 구조와 검증 기준은 [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [QA·검증](QA_AND_VERIFICATION.md)을 참조한다.

- **Target Pack**: Pack 4 (`검은방 4` / `rop4`, `public/assets4/`)
- **Repository Commit**: `a051a8fdd` (`master`)
- **Live Target URL**: `http://127.0.0.1:4180/?game=4` (normal player mode, NO `?inspect=1`; plus `?game=4&patchMode=strict-original` spot-check)
- **Tested Viewports**: Desktop `1280x800`, Mobile Portrait `412x915`, Mobile Landscape `844x390`
- **Native Reference Binary**: `.cache/apk-kb/rop4/binaries/libroomofprey4.arm32` + `public/assets4/` (`scenario.json` 172 scenes, `content.json`, `ui/strings.json` 397 entries, `font-mx.json`, 87 `.ogg` audio tracks, 854 staged images)
- **Auditors**: `fa-p4-audit` (Pass 1) / `fa-p4-v2` (Pass 2 Independent Adversarial Verification)
- **Audit Date**: `2026-11-29`
- **Release Gate**: **`FAIL — NO-SHIP`** (`1 P0-Blocker`, `5 P1-Major`, `4 P2-Minor`, `1 P3-Polish` active; `1` rejected as native parity)

---

## 1. 전수 검사 요약 (Executive Scoreboard)

### 1.1 네이티브 화면/폼 분류 요약 (Native Screen & Sub-Engine Census)

Pack 4 네이티브 C++ 바이너리(`libroomofprey4.arm32`)의 프레임 팩토리 `GameImpl::CreateFrame @0x97f88` 점프 테이블 **31개 슬롯(`0..30`)** 과 별도 인게임 **EventMgr/MiniGame 서브엔진(10종)** 전수 분류 결과(Pass-2 적대적 재검증으로 라이브 미도달/차단 항목을 `NOT-TESTED`로 분리 정정)는 다음과 같다.

| 분류 (Classification) | 네이티브 프레임 슬롯 (`0..30`, 합계 31) | 비율 | 인게임 EventMgr / MiniGame 서브엔진 (합계 10) | 비고 |
|---|---:|---:|---:|---|
| **`REAL-NATIVE`** *(라이브 실플레이 검증)* | **15** | 48.4% | **2** | 프레임: `0, 1, 4, 5, 7, 8, 9, 10, 16, 18, 19, 20, 21, 22, 24` (`1, 18, 19` 포함, `5/8`은 초기 빈 목록 검증) / 서브엔진: `Credits`(인트로 `Scene 176` `op24`), `RouteSelect`(`Scene 28` `op41`) |
| **`DEGRADED`** *(라이브 검증, 결함 확인)* | **10** | 32.3% | **0** | 프레임: `2` (`P4-G00/01/04/11`), `11, 12` (`P4-G03/04`), `13` (`P4-G02`), `17` (`P4-G04`), `23, 25` (`P4-G04`), `27` (`P4-G04/09`), `28` (`P4-G02/03/04/10`), `29` (`P4-G06` 키보드) |
| **`NOT-TESTED`** *(미도달 CODE-ONLY / `P4-G00` 차단)* | **5** | 16.1% | **8** | 프레임: `3 Inventory`(껍질만 확인, 실물 습득·분해·조합·장착은 `P4-G00` 차단), `6 CollectDetail`, `14 Timeline`, `15 MiniMap`, `26 MiniGamePage` / 서브엔진: `Battle`, `QTE`, `GameOver/EpBuy4`(+엔딩 크레딧 `op111`), `BlockPuzzle`, `MicroScope`, `DoorBlock`, `Synchro`, `KeyPad`, `Lock` (`6`종 미니게임) |
| **`WIREFRAME-STUB`** *(활성 프레임)* | **0** | 0.0% | **0** | 활성 프레임 0 (`index.js:2576-2597` 데드 헬퍼 `rop4PaintEndingQuicksave`만 잔존 — `P4-G02` 참조) |
| **`NOT-WIRED`** | **1** | 3.2% | **0** | 슬롯 `30 PopupFrame` (`frontend.js:92` `ExternalFrame` 기본 폴백만 존재, 네이티브 정상 동선 호출처 0건) |
| **`SERVER-ONLY-DEAD`** | **0** | 0.0% | **0** | `BuyCollection`, `Community`, `Redeem`은 `ROP4-D01/D02` 로컬 응답. 단, `Option → DSPMenu`는 60초 연결 대기 동결(`P4-G09`) |
| **합계 (Total)** | **31** | **100.0%** | **10** | 총 **41개** 네이티브 화면/서브엔진 정합 재분류 완료 (Pass-1 허위 `REAL-NATIVE` `5`프레임 + `8`서브엔진 분리) |

### 1.2 결함 심각도 집계 (Defect Severity Summary — Pass-2 Reconciled)

| 심각도 (Severity) | 건수 | Pass-2 검증 상태 (Breakdown) | 결함 ID 목록 |
|---|---:|---|---|
| **`P0-Blocker`** | **1** | `1 [V2-ADDED]` | `P4-G00` (`FS_InitDGameData` `0x38d` 미초기화로 Ch1 `소각로` 및 22/25개 씬 진행 완전 불능) |
| **`P1-Major`** | **5** | `4 [V2-CONFIRMED], 1 [V2-ADDED]` | `P4-G01`, `P4-G02`, `P4-G03`, `P4-G04`, `P4-G09` |
| **`P2-Minor`** | **4** | `1 [V2-CONFIRMED], 2 [V2-RECLASSIFIED], 1 [V2-ADDED]` | `P4-G05`, `P4-G06`*(키보드만 유효)*, `P4-G08`*(`strokeRect`만 유효)*, `P4-G10` |
| **`P3-Polish`** | **1** | `1 [V2-ADDED]` | `P4-G11` |
| **활성 결함 합계 (Active Total)** | **11** | **`0` 미검증 잔존 / `5 [V2-CONFIRMED]` / `2 [V2-RECLASSIFIED]` / `4 [V2-ADDED]`** | **`P4-G00` .. `P4-G06`, `P4-G08` .. `P4-G11`** |
| *기각 — 원작 동일 동작 (`Native Parity`)* | *1* | *`1 [V2-REJECTED-NATIVE]`* | *`P4-G07` (`TitleFrame` `v.1.0.9` `@0xcdcd4` & `GameHud.hold=8` `@0x93de4/@0x96854` 원작 동일)* |

### 1.3 런타임 에러 & 무결성 지표 (Runtime Health)

- **`console.error`**: **0**건 (Pass-1 및 Pass-2 전 스위트 `s1`, `s1b`, `s2`, `s3`, `s4`, `s4b` 및 모바일 뷰포트 포함 누적)
- **`pageerror`**: **0**건 (Pass-1 및 Pass-2 전 스위트 누적)
- **HTTP `>= 400` 에셋/네트워크 실패**: **0**건 (BGM 22종 + SFX 65종 = 87종 `.ogg` 포함 누락 0; 스트리밍 200/206 정상)
- **`console.warning`**: Chromium `Canvas2D: Multiple readback operations using getImageData are faster with the willReadFrequently attribute set to true` 경고만 세션당 발생 (`boot.js` / `index.js` Canvas readback)

---

## 2. 플레이어 실동선 화면별 검수표 (Live Walkthrough Matrix — Pass 1 + Pass 2 Reconciled)

모든 실동선 검증은 `http://127.0.0.1:4180/?game=4` 일반 플레이어 모드(`?inspect=1` 미사용, 내부 VM/라우터 점프 훅 미호출)에서 마우스 클릭·드래그·키보드 입력으로만 수행하고, **모든 캡처 PNG를 `read_file`로 직접 육안 검수**하였다. Pass-2에서 미도달·차단 구간(`P4-G00` 포함)을 엄격히 분리해 허위 `PASS`를 정정하였다.

| # | 화면 / 흐름 (Screen / Flow) | 네이티브 Form / Class | Player Reachable | Visual Verdict + Screenshot | Functional Verdict | Linked Defects |
|---|---|---|---|---|---|---|
| 1 | 팩 선택기 & `Escape` 복귀 | Host Launcher (`host-shell.js`) | `YES` | `PASS` — 1~6 팩 카드 정렬·포커스 정상 (`s1/01-pack-selector.png`); 메인 `Escape` 종료 팝업에서 1px 포커스 링 노출 (`s1b/02-menu-escape-popup.png`) | `PASS` — 메인 메뉴 `Escape` 종료 팝업 및 복귀 정상 | `P4-G11` |
| 2 | GRB 등급 고지 & 타이틀 스플래시 (`Desktop 1280x800`) | Frame `1` `TitleFrame` (`0x19`) | `YES` | `PASS` — GRB 전체이용가·공포 표지판 (`s1/02-title-splash.png`) + 타이틀 `TOUCH THE SCREEN` `v.1.0.9` (`s1/03-main-menu.png`) 선명 | `PASS` — GRB 전환 후 터치로 메인메뉴 진입 | `P4-G05` |
| 3 | 타이틀 스플래시 (`Mobile Portrait 412x915`) | Frame `1` `TitleFrame` | `YES` | **`PASS`** *(Pass-2 재분류)* — 우하단 `v.1.0.9` 좌표 `(360, 225)`가 네이티브 `@0xcdcd4` (`W-0x28, H-0xf`)와 완전 동일 (`s1/14b-mobile-portrait-menu.png`, Pass-1 `phase1/16-mobile-portrait-title.png`) | `PASS` — 터치 시 메인 메뉴 전환 정상 (`P4-G07` 원작 동일 기각) | *(`P4-G07` 기각)* |
| 4 | 메인 메뉴 (`MenuFrame`) | Frame `0` `MenuFrame` (`0xc`) | `YES` | `PASS` — 7개 메뉴 + 하단 `EP.2` / `EP.3 Down` 플로피 버튼·체인 정상 (`s4/01a-menu-ep3-shop-shortcut.png`) | `PASS` — 1회 탭 하이라이트 / 2회 탭 진입, `#rop4-shell`은 `display:none` | `P4-G05`, `P4-G11` |
| 5 | 컬렉션 (세이브 없음 잠금 상태) | Frame `0` `MenuFrame` 팝업 | `YES` | `PASS` — 세이브 미존재 시 컬렉션 진입 차단 팝업 확인(Pass-1 `phase1/06-menu-collection-nosave-popup.png`) | `PASS` — 세이브 생성 후 즉시 진입 가능 전환 확인 | `—` |
| 6 | 환경설정 (`Option` 사운드/그래픽/`DSPMenu` 데이터관리) | Frame `27` `Option` (`0xf`) | `YES` | `FAIL` — 그래픽 등 토글 설명 `"끄고   니다."` (`켭` 누락, Pass-1 `phase1/07s-opt-gfx-toggle.png`); 사운드 BGM 끔 체크박스 반영 (`s1/07-option-sound-bgm-off.png`); **`게임 데이터 관리 → OK → 예` 진입 시 `"Connecting / 데이타를 서버로 전송중입니다"` 화면 동결** (`s1/06c-option-dsp-connecting.png`) | **`DEGRADED`** — BGM 음소거·새로고침 유지 정상이나, **`DSPMenu` 연결 상태(`framehost.js:221-249`)가 60초 동안 모든 터치/`Escape` 차단** (`P4-G09`) | `P4-G04`, **`P4-G09`** |
| 7 | 아이템구매 (`BuyCollection` 슬롯/열쇠/에피소드/코스튬) | Frames `20..22` `BuyCollection` (`0x10`) | `YES` | `PASS` — 슬롯2(`s1b/03c-shop-slot2-bought-list.png`), 프로필 열쇠(`s1b/04-shop-key-bought-list.png`), 에피소드2·3·합본(`s1b/05c-shop-ep3-bought-list.png`), 코스튬 연동(`s4/06a-shop-costume-list.png`) 정상 | `PASS` — `ROP4-D01/D02` 전 탭 구매 및 새로고침 영속화 확인 | `—` |
| 8 | 선물 코드 (`Redeem` 메인 + T9 키패드) | Frame `29` `Redeem` (`0x1a`) | `YES` | **`PASS`** *(`.` 줄바꿈은 `@0x7c22c` 원작 동일)* — 하단 안내 `.` 줄바꿈은 네이티브 `EFont` 파싱 동일(`s1/09a-redeem-main.png`); T9 키패드 화면 정상(`s1/09b-redeem-after-kbd.png`) | `DEGRADED` — 마우스 T9 및 오프라인 응답 정상이나, **데스크톱 물리 키보드 숫자/영문/Enter 무시** (`P4-G06`) | `P4-G06` |
| 9 | 도움말 (`Help` 페이지 1..4) | Frame `25` `Help` (`0x15`) | `YES` | `FAIL` — 4페이지 정보이용료 `"패   당(512byte)"` (`킷` 누락, `s1/10a-help-page4-16.png`); 하단 `.` 단독 줄바꿈은 네이티브 `EFont` 동일 | `PASS` — 페이지 넘김·닫기 정상 | `P4-G04` |
| 10 | 게임문의 (`Contact` + 이용약관/개인정보 URL) | Frame `24` `Contact` (`0x15`) | `YES` | `PASS` — `v.1.0.9`, EA 고객센터, `이용약관` / `개인정보 취급방침` 버튼 배치 정상 (`s1/11-contact.png`) | `PASS` — `tos.ea.com` HTTPS 링크 호출 확인 | `—` |
| 11 | 커뮤니티 / 랭킹 (`Community` 종합 & 미니게임) | Frame `23` `Community` (`0x16`) | `YES` | `FAIL` — 종합 랭킹·미니게임 랭킹 진입은 정상 달성했으나, 종합 랭킹 안내 `"순위를 매  니다."` (`깁` 누락) 지속 (`s1/12b-community-total-rank-board.png`, `s1/12c-community-minigame-rank-board.png`) | `PASS` — Pass-2는 확인 팝업을 통과해 실제 종합/미니게임 랭킹 보드 표까지 검증 완료 (Pass-1 `02b`는 팝업 미닫힘 상태였음) | `P4-G04` |
| 12 | 게임시작 / 불러오기 (`GameStart` & `NewLoad`) | Frames `10, 11, 12` | `YES` | `FAIL` — 슬롯 1이 `병실`에서 저장했음에도 **`소각로 \| 하무열 \| 00:00:08 \| 1부`** 로 오표시됨 (`s4b/03a-newload-saved-slot1.png`) | `PASS` — `불러오기 → 슬롯 1` 클릭 시 실제 `Scene 163`(병실) + BGM(`/assets4/audio/e757cc27.ogg`) 정상 재개 (`s4b/03b-continue-resumed-s163.png`) | `P4-G03` |
| 13 | 프롤로그 병실(`Scene 163`) 오프닝, 튜토리얼 & 탐색 | Frame `2` `GameFrame` | `YES` | `FAIL` — `op75` 튜토리얼 아이콘이 `y=0`에 상단 잘린 채 이후 `window`/`sheets`/`book`/`cup` 대사 내내 잔존 (Pass-1 `phase2c/r163-window-click.png`) | `PASS` — 단서 4종 클릭(`27,100`, `149,115`, `104,156`, `240,154`)만으로 Scene `176` 정상 전이 | `P4-G01` |
| 14 | Scene `176` 로고/스태프 롤(`Credits`) & **`Scene 28` 루트 선택(`RouteSelect`)** | Frame `2` (`op24` + `op41`) | `YES` | `PASS` — Scene `176` 스태프 롤(`s3/01a-prologue-credits-176.png`) 및 **`Scene 28` `RouteSelect` 루트 선택 화면 실플레이 최초 검증** (`s4b/01-scene28-routeselect.png`) | `PASS` — `RouteSelect` `OK`(`381,219`) 클릭으로 제1장 `Scene 1` 진입 | `—` |
| 15 | **제1장 `소각로` (`Scene 1`) 탐색 & 진행 가능성** | Frame `2` `GameFrame` | `YES` | **`FAIL (CRITICAL)`** — 배경·대사·`op75` 잔존(`s3/01b-ch1-incinerator-idle.png`, Pass-1 `phase2c4/02-plate-trig.png`) 외, **`colAni[0..5]` 오브젝트(작대기·철사 `evt=8`, 철판 `evt=9`)가 화면에 아예 렌더되지 않음** (`s4/04b-ch1-sogakro-no-colani.png`) | **`FAIL — BLOCKED (SOFT-LOCK)`** — 실측 `229,157:miss`, `246,160:miss`, `276,204:miss`, `294,206:miss`(`zones` `211,157:hit`만 동작), 소지품 **0개**로 제1장 탈출 불가 (`P4-G00`) | **`P4-G00` (`P0`)**, `P4-G01` |
| 16 | 인게임 HUD 메뉴 (`CharMenu`/`Profile`/`Keyword`/`ColEnd`/`Mission`/`Costume`/`Inventory`) | Frames `3..9, 16..19` | `YES` *(부분)* | `FAIL` — `CharMenu`(`s4/05a-charmenu.png`), `ProfileBase`(`s4/05b-profile-base-popup.png`/`s4/05c-profile-base-empty.png`), `Keyword`+서브탭(`s4/05d-keyword-all.png`/`s4/05e-keyword-subtab.png`), `ColEnd`(`s4/05f-colend.png`), `Mission p2`(`s4/05g-mission-p2.png`), `Costume Indiv/Buy`(`s4b/02b-costume-indiv.png`/`s4b/02c-costume-buy.png`) 정상; `CostumeList` `"개별구입   변경"` `및` 누락(`s4b/02a-costumelist.png`) | **`PARTIAL / BLOCKED`** — `Inventory`는 `P4-G00`으로 실물 0개 껍질만 검증(`s4/04c-s1-inv-empty-blocked.png`); Pass-1 `phase2c4/03a-ch1-inventory-with-items.png` 역시 빈 인벤토리였음. `CollectDetail (6)` 미검증 | **`P4-G00`**, `P4-G04` |
| 17 | 인게임 시스템 메뉴 (`System Menu`) & `Save Slot` (`SelSaveSlotFrame`) | Frame `2` State 4 & Frame `28` | `YES` | `FAIL` — 시스템 메뉴 `및` 누락, 덮어쓰기 팝업 `웁` 누락 (`s4/02b-save-overwrite-popup.png`), 슬롯 방 이름 `소각로` 오표시 (`s4/02a-saved-slot1-binghsil-shows-sogakro.png`) | **`DEGRADED`** — **`SelSaveSlotFrame` 하단 `Back`(`comp 3`) 클릭 불통**(`save-slot-select.js:162`, `saveSlotAfterBottomBack: "SelSaveSlotFrame"`), 우상단 `[X]`로만 닫힘 (`P4-G10`) | `P4-G03`, `P4-G04`, **`P4-G10`** |
| 18 | 퀵세이브 팝업 (`QuickSave` Mode 0 링 & Mode 1 슬롯 저장) | Frame `13` `QuickSave` (`ExternalFrame`) | `YES` | `FAIL` — **Mode 1**: 저장 중 화면이 `NO DATA` 슬롯 채 정지(`s4/02c-quicksave-mode1-frozen.png`); **Mode 0**: 링 발동 시 **전체 캔버스 100% 암전(4710B 검정 PNG)**(`s4/03-quicksave-mode0-blackout.png`) | `DEGRADED` — 로컬 저장은 완료되나 Mode 1 무피드백 / Mode 0 완전 암전 재현 | `P4-G02` |
| 19 | 모바일 세로(`412x915`) & 가로(`844x390`) 인게임 | Frame `2` `GameFrame` | `YES` | `WARN` — 세로 5:3 스케일·메뉴(`s4/07b-mob-portrait-fast-menu.png`, `s4/07c-mob-portrait-slow-menu.png`) 및 가로(`844x390` Pass-1 `phase2b3/09b-mobile-landscape-sysmenu.png`) 정상 (`및` 누락 동일) | `PASS` — `Inventory` 닫기 후 `50ms` 무시(`s4/07b`) vs `900ms` 정상 오픈(`s4/07c`)은 원작 `GameHud.hold=8` (`@0x93de4`) 정합 확인 | `P4-G04` *(`P4-G07` 기각)* |
| 20 | 듀얼 모드 (`strict-original`) 부트/상점/인게임 | Host Policy (`strict-original`) | `YES` | `PASS` — `412x915` 상점 EP.2 구매(`s1/14c-strict-original-ep2-result.png`) 및 `Scene 163` 인게임(`s4/06e-strict-original-s163.png`) 진입 정상 | `PASS` — `strict-original` 모드 부팅·메뉴·상점·프롤로그 동작 확인 | `P4-G04` |
| 21 | 해금형 노트북(`Timeline` `14`, `MiniMap` `15`), `MiniGamePage` (`26`), `CollectDetail` (`6`), 후반부 `Battle`/`QTE`/`GameOver`/`EpBuy4`/미니게임 6종 | Frames `6, 14, 15, 26` + `EventMgr`/`MiniGame` | `NO` *(해금 제약 + `P4-G00` 차단)* | `NOT-TESTED` — `소각로` 초입 `Timeline`/`MiniMap` 잠금(`"사용 불가능 메뉴"`), `Extra`는 테이핑 잠금(Pass-1 `phase2c5/04a-minigame-page-open.png`는 `Extra` 열기가 아닌 잠긴 `GameStart`였음), **`P4-G00`이 Ch1 진행을 차단해 `Scene 20` 이후 미도달** | `NOT-TESTED` — 섹션 3 정적 감사 결과 `host.js` 경계 주석은 미마운트 테스트 더블이었으며, `rop4PaintPressHighlight` `#fff` `strokeRect`만 유효 | `P4-G00`, `P4-G08`*(범위 축소)* |

---

## 3. 코드·네이티브 정합성 전수 스캔 (Static & Native Blind-Spot Audit — Pass-2 Reconciled)

### 3.1 네이티브 `GameImpl::CreateFrame @0x97f88` 31슬롯 및 서브엔진 전수 대조표

| ID | 네이티브 C++ 클래스 (`libroomofprey4.arm32`) | JS 구현 위치 (`src/packs/rop4/`) | Pass-2 정합 상태 분류 | 정합성 및 비고 |
|---|---|---|---|---|
| `0` | `MenuFrame` (`scene 0xc`) | `ui/frames/menu.js` | `REAL-NATIVE` | 2-tap 규칙, EP.2/EP.3 다운로드 버튼 포함 (호스트 CSS 이슈 `P4-G05/11`) |
| `1` | `TitleFrame` (`scene 0x19`) | `ui/frames/title.js` | `REAL-NATIVE` | GRB→타이틀 페이드 (`v.1.0.9` `(360,225)` `@0xcdcd4` 원작 동일 → `P4-G07` 기각) |
| `2` | `GameFrame` (`scene 0`) | `ui/frames/gamehud.js`, `core/boot.js`, `core/vm.js`, `core/state.js`, `index.js` | `DEGRADED` | **`P4-G00` (`colAni` `0x38d` 미초기화 Soft-Lock)**, `P4-G01` (`op75`), `P4-G04` (`및` 누락), `P4-G11` (`hold=8` `@0x93de4`는 원작 동일) |
| `3` | `Inventory` (`scene 3`) | `ui/frames/inventory.js` | **`NOT-TESTED`** *(부분: 빈 UI만 확인)* | 4분할 UI 열기/닫기(`s4/04c`)는 확인되었으나, **`P4-G00`으로 실물 획득·분해·조합·장착 검증 불가** |
| `4,5,7,8,9` | `CharMenu`/`ProfileBase`/`Keyword`/`ColEnd`/`Mission` | `ui/frames/character-menu.js`, `profile-base.js`, `keyword.js`, `ending-collection.js`, `mission.js` | `REAL-NATIVE` | `ROP4-B03/B04/B15/B21/B22/B23` 반영 (`5/8`은 초기 빈 상태 검증, `7/9` 데이터 전환 실측) |
| `6` | `CollectDetail` (`scene 5`) | `ui/frames/collection-detail.js` | **`NOT-TESTED`** *(CODE-ONLY)* | Pass-1/2 모두 해금 키워드·프로필 상세 카드 진입 미검증 (Pass-1 `03b-collection-detail`은 `CostumeList`였음) |
| `10` | `GameStart` (`scene 0xd`) | `ui/frames/game-start.js` | `REAL-NATIVE` | 달성도 바, Extra(`noKeyword`) 게이팅, 이어하기·새게임 동작(`s4b/03b`) |
| `11, 12` | `NewLoad` (`scene 0xe`) | `ui/frames/new-load.js` | `DEGRADED` | `P4-G03` (`headerOfMap` 오매핑으로 저장 방 `소각로` 오표시 `s4b/03a`), `P4-G04` (`웁`) |
| `13` | `QuickSave` (`none`) | `ui/quicksave.js`, `index.js:2963` | `DEGRADED` | `P4-G02`: 상태머신·디스크 저장만 구현, Mode 1 정지(`s4/02c`) / Mode 0 암전(`s4/03`) + 데드 `strokeRect` |
| `14, 15` | `Timeline` (`0xa`), `MiniMap` (`0xb`) | `ui/frames/timeline.js`, `minimap.js` | **`NOT-TESTED`** *(CODE-ONLY)* | 제1장 `소각로` 초입 잠금(`"사용 불가능 메뉴"`), `P4-G00`으로 해금 구간 미도달 (`s3/02a`, `s3/02b`) |
| `16,18,19` | `CostumePageBase/Individually/Buy` (`0x11,0x14,0x13`) | `ui/frames/costume.js`, `costume-buy.js` | `REAL-NATIVE` | Pass-2 `s4b/02b`, `s4b/02c`에서 `개별구입` HEAD/FACE/BODY 및 세트 구매 화면 실플레이 확인 |
| `17` | `CostumePageList` (`0x12`) | `ui/frames/costume.js` | `DEGRADED` | `P4-G04` `"개별구입   변경"` `및` 글리프 누락 (`s4b/02a-costumelist.png`) |
| `20..22` | `BuyCollection` (`0x10`) | `ui/frames/buy-collection.js` | `REAL-NATIVE` | `ROP4-D01/D02` 오프라인 카탈로그·MTX 전 4탭 구매 및 새로고침 영속화 확인 (`s1b/03c..05c`) |
| `23, 25, 27` | `Community` (`0x16`), `Help` (`0x15`), `Option` (`0xf`) | `ui/frames/community.js`, `help.js`, `option.js`, `ui/framehost.js` | `DEGRADED` | `P4-G04` (`깁`/`킷`/`켭`), **`P4-G09` (`Option → DSPMenu` 60s 연결 대기 동결 `s1/06c`)**; `Help` `.` 줄바꿈은 `@0x7c22c` 원작 동일 |
| `24` | `Contact` (`0x15`) | `ui/frames/contact.js`, `page-hooks.js:16-19` | `REAL-NATIVE` | EA `WEBTERMS`/`WEBPRIVACY` 링크 정확 (`s1/11-contact.png`) |
| `26` | `MiniGamePage` (`0x17`) | `ui/frames/minigame-page.js` | **`NOT-TESTED`** *(CODE-ONLY)* | `Extra` 잠금으로 미도달 (Pass-1 `04a-minigame-page-open.png` 오기 정정) |
| `28` | `SelSaveSlotFrame` (`0xe`) | `ui/frames/save-slot-select.js` | `DEGRADED` | `P4-G02`, `P4-G03`, `P4-G04` (`웁`), **`P4-G10` (`save-slot-select.js:162` 하단 `Back` `comp 3` 영구 불통)** |
| `29` | `Redeem` (`0x1a`) | `ui/frames/redeem.js` | `DEGRADED` | `P4-G06` (데스크톱 키보드 미지원 `s1/09b`; 하단 `.` 줄바꿈은 `@0x7c22c` 원작 동일로 기각) |
| `30` | `PopupFrame` (`none`, `@0xc3534`) | `ui/frontend.js:92` (`ExternalFrame`) | `NOT-WIRED` | `ROP4_FRAME_FACTORIES` 미등록. 네이티브 `.text`에서도 `ChangeFrame(*, 30)` 호출처 0건 |
| Sub `E1, E2` | `Credits(op24)` 인트로, `RouteSelect(op41)` | `render/credits.js`, `ui/routehost.js` | `REAL-NATIVE` | Scene `176` 스태프 롤(`s3/01a`) 및 **`Scene 28` 루트 선택(`s4b/01`) 실플레이 검증** (엔딩 크레딧 `op111`은 `NOT-TESTED`) |
| Sub `E3, E4` | `Battle(op60/25)`, `QTE(op38)`, `GameOver/EpBuy4` | `ui/battlehost.js`, `qtehost.js`, `gameover.js`, `episode-buy.js` | **`NOT-TESTED`** *(CODE-ONLY)* | **`P4-G00`으로 Ch1 이후 미도달** (Pass-1 허위 `REAL-NATIVE` 철회; 코드상 `op60/25/38/26/22` 존재 확인) |
| Sub `M1..M6` | `MiniGame_Initialize @0xb26d0`: `BlockPuzzle(0-1)`, `MicroScope(2-3)`, `DoorBlock(4)`, `Synchro(5-6)`, `KeyPad(7-9)`, `Lock(10)` | `core/minigames/*.js`, `ui/minigame.js` | **`NOT-TESTED`** *(CODE-ONLY)* | **`P4-G00`으로 미니게임 6종 전부 미도달**. `host.js:76-94,252` `bandMapX/Y` 주석은 미마운트 테스트 더블이었음(`P4-G08` 범위 축소) |

### 3.2 정적 스텁·와이어프레임·디버그 아웃라인·비동기 경합 Grep 전수 감사

`src/packs/rop4/**` (`legacy-v1` 제외) 전체 스캔 및 ARM32 디스어셈블리 대조 결과:
1. **`strokeRect` 스캔 결과**:
   - `src/packs/rop4/core/boot.js:1680, 1682`: `debugOverlay === true` (`?inspect=1`) 전용 방 도어/존 디버그 박스. 일반 모드(`?game=4`)에서는 비활성 확인.
   - `src/packs/rop4/index.js:2576-2597`: `rop4PaintEndingQuicksave` — 데드/구형 와이어프레임 폴백(`strokeRect` + `'저장 — 확인 터치 (QuickSave (2,0xd) @0x97bc8)'`) 잔존 → **`P4-G02`**.
   - `src/packs/rop4/index.js:3401-3410`: `rop4PaintPressHighlight` — 터치 누름 시 사각형 위에 2px `#fff` `strokeRect` 크롬을 그리는 포트 고유 시각 효과(`libroomofprey4.arm32`는 스프라이트 액션 전환만 사용) → **`P4-G08`**.
2. **`offline-service.js` & `policy.js` (`35`종 승인 패치) 점검**:
   - `src/packs/rop4/core/patches/policy.js`에 `ROP4-B01..B33` (33개 원작 버그 수정) + `ROP4-D01..D02` (오프라인 네트워크 응답/번들 에피소드) 총 **35개** 패치 정책이 선언되어 있음. 단, **`ui/framehost.js:221-249`** 가 `DSPMenu` 연결 상태(`d.state === 2 || d.state === 4 || d.state === 6`)에서 `60_000ms` 동안 입력을 전면 차단하는 오프라인 가드 미비 노출 → **`P4-G09`**.
3. **초기화·데이터 매핑·입력·CSS 정합 스캔**:
   - **`state.js:904-908` / `vm.js:3699` (`ROP4_OBJ_LANE_DEFAULT_ON`)**: `[0xc59, 0x10c0, 0x1131, 0x1598]`만 `0xFF`로 초기화하고 `colAni` 비트맵 `0x38d`를 누락(`FS_InitDGameData @0x8f8e8` `@0x8fa88..0x8faa0`은 `memset(gd+0x38d, 0xff, 0x1c3)` 실행; `tests/headless/rop4-cases.mjs:560-569`가 잘못된 `[0,0,0,0,0]`을 고정) → **`P4-G00` (`P0-Blocker`)**.
   - `boot.js:1360-1396` (`paintIcons75Pass`): append-only `session.effects` 배열 재사용, `waitOp === 0x4e` 게이트 누락 및 `ops[2]` Y좌표 오독 → **`P4-G01`**.
   - `index.js:4250-4252` (`headerOfMap`): `content.rooms.findIndex(r => r?.sceneIdx === mapId)` 오매핑 → **`P4-G03`**.
   - `index.js:2963-2968` (`rop4QuickSavePaint`) + `frontmount.js`: 캔버스 렌더링 부재로 Mode 0 암전 → **`P4-G02`**.
   - `save-slot-select.js:162`: `if (i < 4) return;`이 `comp 3`(하단 `Back` 버튼)까지 무시 → **`P4-G10`**.
   - `styles.css:381, 829-832`: `html[data-pack="1"] canvas#game:focus-visible { outline: none; }`가 `data-pack="4"`에 미적용(`P4-G11`), `#rop4-shell { display: none; }`로 `Tab` 접근성 차단(`P4-G05`).

### 3.3 에셋·오디오·폰트·세이브 영속성·모바일 감사

- **오디오 (`public/assets4/`)**: BGM `22`종 (`0x63c..0x651`) + SFX `65`종 (`0x652..0x692`) 총 **87개 `.ogg`** 파일 전량 HTTP 200/206·누락 0 (`audio-host.js`). `ROP4-B02`, `ROP4-B26` 및 리로드 후 `Scene 163` BGM(`/assets4/audio/e757cc27.ogg`) 재생 확인(`s4b/03b`).
- **콘텐츠 & 시나리오 (`public/assets4/`)**: `content.json` (`endings: 40`, `missions: 24`, `keywords: 200`, `chars: 9`, `items: 182`, `routeSelect: 22`, `costumes: 54`, `timeline: 262`, `rooms: 75`), `scenario.json` `172/172` 씬 모두 `header.entry < 75` 유효, `ui/strings.json` `397`항목. 초반부 씬 `1..25` 중 `22/25`개 씬에 `colAni` 전용 `evtIdx`가 존재해 `P4-G00`의 직접적 영향권에 놓임.
- **폰트 (`public/assets4/font-mx.json`)** *(Pass-2 실측 교정)*: Pass-1이 `2809 / 1314 / 2639`로 잘못 적었으나 실제 `font-mx.json` 직접 계측 결과 **`mode 0: 3567`**, **`mode 1: 1313`**, **`mode 3: 1313`** 글자이다. `tools/rop-audit/rop4-font-cpu.py`가 `ui/strings.json`을 누락해 `mode 1`/`mode 3`에서 **11개 한글 글리프(`갱, 깁, 륨, 및, 봇, 웁, 웨, 켭, 킵, 킷, 홍`)** 가 빠져 20개 UI 문자열 인덱스(`[5,13,17,29,85,86,89,90,102,126,139,152,158,169,174,201,235,254,278,383]`)에 공백 발생 → **`P4-G04`**.
- **세이브/새로고침 영속성**: BGM 음소거, 상점 4탭 해금(`슬롯2`, `프로필 열쇠`, `EP.2/3/합본`), 슬롯 1 저장 및 `불러오기 → 슬롯 1` 인게임 재개(`Scene 163`, `s4b/03b`) 모두 브라우저 리로드 이후 복원 확인. 단, 저장 방 제목이 `소각로`로 오표시됨(`P4-G03`).
- **모바일 뷰포트 (`412x915` 세로 / `844x390` 가로)**: 5:3(`400x240`) 캔버스 스케일링 및 터치·`strict-original` 동작 정상(`s1/14b, 14c`, `s4/07b, 07c`, Pass-1 `phase2b3/09b`). `v.1.0.9` 위치와 `GameHud.hold=8` 디바운스는 네이티브 바이너리 동일 사양으로 확인됨(`P4-G07` 기각).

---

## 4. 결함 상세 목록 (Defect Register — `P4-G00` .. `P4-G11`)

### `P4-G00` `[V2-ADDED]` New Game 시 `colAni` 표시 비트(`gd+0x38d`)가 `0xFF` 대신 `0x00`으로 초기화되어 제1장 `소각로(Scene 1)` 및 `22/25`개 초반 씬 진행 완전 불능(Soft-Lock)
- **Severity**: `P0-Blocker` *(Release Gate Block)*
- **Category**: Initialization / Save State Memory Parity (`FS_InitDGameData @0x8f8e8`)
- **Symptom & Pure Player Repro**:
  1. `http://127.0.0.1:4180/?game=4` 일반 플레이어 모드에서 `시작 → 처음부터` → 프롤로그 `병실(Scene 163)` 단서 조사 → `Scene 176` → `Scene 28(RouteSelect)` 통과 → 제1장 `소각로(Scene 1, df0_0)`에 진입한다.
  2. `소각로` 내 필수 수집 오브젝트인 `colAni[0]`(`evt=8`, `x=229,y=157`, `Item 1 플라스틱 작대기` + `Item 2 철사`), `colAni[1]`(`evt=9`, `x=276,y=204`, `Item 136 철판`), `colAni[2]`(`evt=10`, `x=151,y=194`, `Item 3 금속 막대`) 등이 화면에 전혀 그려지지 않고 클릭에도 반응하지 않는다(`zones` `211,157` 화덕 등만 응답).
  3. 결과적으로 제1장 소지품이 **0개**인 상태에 갇혀 분해·조합·문 탈출을 절대 수행할 수 없으며 캠페인이 즉시 소프트락(Soft-Lock)된다.
- **Screenshot Visual Observation**:
  - `s4/04b-ch1-sogakro-no-colani.png`: `Scene 1` 배경 위 좌측 화구/바닥 `colAni[0..2]` 아이템 스프라이트가 0개도 보이지 않음(`s4b_summary.json` 실측: `229,157:miss`, `246,160:miss`, `276,204:miss`, `294,206:miss` vs `zone 211,157:hit` → `2:6`).
  - `s4/04c-s1-inv-empty-blocked.png`: 제1장 `소각로` `Inventory`가 완전히 비어 있음(Pass-1의 `phase2c4/03a-ch1-inventory-with-items.png` 역시 실제로는 빈 인벤토리였음).
- **Root Cause**:
  - **Native APK (`libroomofprey4.arm32`)**: C++ 생성자 `GameData::InitGameData @0x93810` (`0x939e0`)가 `gd+0x38d`를 0으로 잡지만, New Game 진입 시 `FS_LoadDataType(0) @0x8fcf4` / `FS_RemoveAllDFile @0x8fc58`가 호출하는 **`FileSystem::FS_InitDGameData @0x8f8e8` (`0x8fa88..0x8faa0`)** 가 `memset(gd + 0x38d, 0xff, 0x1c3)`를 실행하여 모든 `colAni` 오브젝트 show 비트를 `1`(SHOWN)로 켠다. 이후 `Scene::LoadScene @0xab4bc` / `ObjectAutoSet @0xa7ba0`와 `Cursor::CheckObject @0x5ec4c` (`0x5ed50..0x5ed64`)가 `colAni` show 비트를 읽어 렌더·히트 판정을 수행한다.
  - **Code (`src/packs/rop4/core/state.js:904-908`, `vm.js:3699`, `tests/headless/rop4-cases.mjs:560-569`)**: `ROP4_OBJ_LANE_DEFAULT_ON = new Set([0xc59, 0x10c0, 0x1131, 0x1598])`에서 `0x38d` (`colAni`)가 빠져 있고, `vm.js:3699`의 `initNewGame4`도 잘못된 가정으로 `0x38d`를 `0`으로 유지하며, `rop4-cases.mjs:560-569`는 `objs.col = [0,0,0,0,0]`을 회귀 단언으로 고정했다. `Scene 163(병실)`만 우연히 `df14_0` 핫스팟이 `zones`(`0x1131`)와 겹쳐 통과되었으나, `Scene 1`은 `op 54`(`SetEvtObjectSetShow`) 호출이 0회이며 `Scene 1..25` 중 `22/25`개 씬에 `colAni` 전용 `evtIdx`가 존재한다.
- **Canonical Structural Fix Blueprint**:
  - `src/packs/rop4/core/state.js:904-908` `ROP4_OBJ_LANE_DEFAULT_ON`에 `0x38d`를 추가해 `FS_InitDGameData @0x8f8e8`의 `memset(..., 0xff, 0x1c3)` 계약과 동일하게 단일 규범 초기화 경로로 통합한다.
  - `vm.js:3699`의 오인 주석/초기화 예외를 제거하고, `tests/headless/rop4-cases.mjs:560-569` 단언을 `[0xff, ...]` 기준으로 정정하며, `Scene 1 소각로` 실물 입수·분해·조합·문 탈출을 순수 플레이 E2E 회귀로 추가한다.

---

### `P4-G01` `[V2-CONFIRMED]` `op 75` 아이콘(`df2196_0`)이 Y=0에 잘려 출력되며 이후 모든 일반 대사 화면에도 영구 잔존함
- **Severity**: `P1-Major`
- **Category**: Rendering / VM-Render State Sync (`op 75` `DrawIconImg`)
- **Symptom & Pure Player Repro**:
  1. `?game=4` 새 게임 시작 → 프롤로그 `병실(Scene 163)` `[퀵 세이브]` 튜토리얼 통과 후 방 안 창문(`window`), 시트(`sheets`), 책(`book`), 컵(`cup`)을 클릭한다.
  2. 또는 제1장 `소각로(Scene 1)` 도입 `[컬렉션 파일]` 튜토리얼 통과 후 화덕(`211,157`) 등 핫스팟을 클릭한다.
  3. 튜토리얼이 끝난 뒤의 모든 `op 73` 대사 화면 좌측 상단(`y=0`)에 윗부분이 잘린 회색 사각형 튜토리얼 아이콘(`9` 또는 `0`)이 계속 겹쳐 그려진다.
- **Screenshot Visual Observation**:
  - `s3/01b-ch1-incinerator-idle.png`, Pass-1 `phase2c/r163-window-click.png` & `phase2c4/02-plate-trig.png`: Pass-2에서 `Scene 163` 및 `Scene 1` 모두에서 동일 결함 재현 확인.
- **Root Cause**:
  - **Code (`src/packs/rop4/core/boot.js:1360-1396`, `vm.js`)**: `paintIcons75Pass`가 `waitOp === 78` 검사를 하지 않고 `session.wait === 'dialogue'` 전체에 대해 append-only 감사 로그 `session.effects`를 영구 재사용하며, `boot.js:1374-1375`에서 5바이트 오퍼랜드 `[child, xLo, xHi, yLo, yHi]` 중 `ops[2]`(`xHi = 0`)를 `py`로 잘못 읽어 `y = 0`에 그림.
  - **Native APK (`libroomofprey4.arm32`)**: `SetTextScript` op75 `@0x8a0a4..0x8a0ec`가 `UM_ByteToInt16` 2회(`ops[1..2]` -> `x`, `ops[3..4]` -> `y`)로 `SetIconImg @0x8024c`에 최대 3슬롯을 등록하고, `DrawText @0x843d0`는 오직 `cmp r2, #0x4e` (`waitOp === 78`)일 때만 `DrawIconImg @0x80008`를 호출하며, `RemoveUI(0x4e) @0x80180`·페이지 넘김(`@0x85950`)·`InitValue @0x873e8`가 `FreeIconImg @0x800e4`로 소거함.
- **Canonical Structural Fix Blueprint**:
  - `session.effects` 로그 필터링을 제거하고, `vm.js` 세션 상태에 네이티브와 동일한 3슬롯 `iconImg4` 버퍼(`{ slots: [{ id, x, y }...], count }`)를 둔다.
  - `execOp75`에서 `s16(operands[1] | (operands[2] << 8))`, `s16(operands[3] | (operands[4] << 8))`를 디코딩해 버퍼에 적재하고, `RemoveUI(78)`(`op 78` 종료)·`enterMap`·페이지 전환 시 비운다.
  - `boot.js`의 `paintIcons75Pass`는 `session.wait === 'dialogue' && session.waitOp === 78`일 때만 `session.iconImg4` 현재 슬롯을 그린다.

---

### `P4-G02` `[V2-CONFIRMED]` `QuickSave` 프레임 `(2, 13)` 캔버스 미렌더링 — Mode 1 UI 정지 및 Mode 0 전체 화면 암전
- **Severity**: `P1-Major`
- **Category**: Missing Visual Rendering / Screen Blackout (`QuickSave`)
- **Symptom & Pure Player Repro**:
  1. **(Mode 1)**: 인게임 `Menu` → `저장하기` → 슬롯 1 클릭(덮어쓰기 `예`). 저장 중(`"저장 중..."`/`"저장 완료"`, `df2136_0`) 팝업이 화면에 전혀 나타나지 않고 `Save Slot` 화면이 `NO DATA`/기존 목록 그대로 멈춤.
  2. **(Mode 0)**: 인게임(제1장 `소각로`) 좌측 상단 QuickSave 플로피 링을 길게 눌러 발동하면, 저장 완료 시까지 캔버스 전체가 **완전 암전(100% 검정 화면)** 된다.
- **Screenshot Visual Observation**:
  - `s4/02c-quicksave-mode1-frozen.png`: `rop4QuickSave = "1:state2:mot1:f1:t0:msg22"` 활성 중에도 `NO DATA` 슬롯 화면이 정지됨(Pass-2 실플레이 재현).
  - `s4/03-quicksave-mode0-blackout.png`: Mode 0 `rop4QuickSave = "0:state2:mot1:f1:t0:msg22"` 진입 순간 4,710B 완전 검정 PNG로 암전됨(Pass-2 재현).
- **Root Cause**:
  - **Code (`src/packs/rop4/index.js:2963-2968`, `index.js:2576-2597`, `ui/frontmount.js`)**: `rop4QuickSavePaint()`는 `canvas.dataset.rop4QuickSave` 속성만 갱신할 뿐 픽셀을 그리지 않으며, `ExternalFrame` 전환 후 캔버스 렌더 패스가 없어 Mode 0 시 완전 암전이 발생한다. 또한 `index.js:2576-2597`에 미사용 와이어프레임 헬퍼(`rop4PaintEndingQuicksave`)가 남아 있다.
  - **Native APK (`libroomofprey4.arm32`)**: `QuickSave::PostRender @0xc5b6c`가 `SP_DrawSprite_Res @0xc5c28`(`df2136_0`, 중심 `(w/2 - 0x50, h/2 - 0x28)`)와 `EFont::DrawSDKString @0xc5cec`(`msgId` 22 등)를 직접 렌더링함.
- **Canonical Structural Fix Blueprint**:
  - `QuickSave`를 `ROP4_FRAME_FACTORIES`의 정규 프레임(또는 `QuickSave::PostRender @0xc5b6c` 캔버스 렌더러)으로 승격해 `df2136_0` 스프라이트와 `ui/strings.json` 메시지를 직전 배경 위에 직접 렌더링한다.
  - `src/packs/rop4/index.js:2576-2597`의 데드 `rop4PaintEndingQuicksave` 함수를 제거한다.

---

### `P4-G03` `[V2-CONFIRMED]` 세이브 슬롯 방 제목(`headerOfMap`)이 CSV 잘못된 필드를 조회해 `병실` 저장 시 `소각로`로 오표시됨
- **Severity**: `P1-Major`
- **Category**: Save Metadata Corruption (`SelSaveSlotFrame` / `NewLoad`)
- **Symptom & Pure Player Repro**:
  1. 새 게임으로 프롤로그 `병실(Scene 163)`에서 `Menu → 저장하기 → 슬롯 1` 저장.
  2. `Save Slot` 또는 메인 메뉴 `시작 → 불러오기(Load)` 화면을 열면, 슬롯 1 제목이 `"병실"`이 아닌 **`"소각로"`** (`1부`)로 잘못 표기된다.
- **Screenshot Visual Observation**:
  - `s4/02a-saved-slot1-binghsil-shows-sogakro.png` (`Save Slot`: `"소각로 | 하무열 | 00:00:09 | 1부"`) 및 `s4b/03a-newload-saved-slot1.png` (`Load`: `"소각로 | 하무열 | 00:00:08 | 1부"`). 단, 실제 로드 시에는 `Scene 163`(`병실`)로 정상 재개됨(`s4b/03b-continue-resumed-s163.png`).
- **Root Cause**:
  - **Code (`src/packs/rop4/index.js:4250-4252`)**: `headerOfMap`이 `content.rooms.findIndex(r => r?.sceneIdx === mapId)`를 호출하나 `content.rooms`(75행)의 `sceneIdx`는 씬 ID(`0..176`)와 무관해 `mapId = 163`에서 `-1`이 반환되고 항상 `0`(`소각로`)으로 폴백되며 `level`도 `0`(`1부`)으로 고정됨. 실제로 `scenario.json`의 `172/172` 전 씬은 `header.entry < 75`를 직접 보유한다.
  - **Native APK (`libroomofprey4.arm32`)**: `Map::LoadSceneInfo @0xab48c`가 씬 헤더의 `entry` 바이트를 `[cGVar+4]`에 저장하고, `FileSystem::FS_SaveDGameData @0x8eb30`가 `[cGVar+4]`(`room`)와 `[cGVar+6]`(`level`)을 DGame 헤더에 기록함.
- **Canonical Structural Fix Blueprint**:
  - `headerOfMap(mapId)`가 `scenario.scenes[mapId].header.entry`를 직접 읽어 `room`으로 반환하고, `level` 역시 세션의 라이브 챕터/에피소드 셀(`[cGVar+6]`)에서 직접 읽도록 단일 규범 경로로 교체한다.

---

### `P4-G04` `[V2-CONFIRMED]` `font-mx.json` 모드 `1`/`3`에 `ui/strings.json` 전용 한글 11글자(`갱,깁,륨,및,봇,웁,웨,켭,킵,킷,홍`)가 누락되어 메뉴 20곳에 빈칸 발생
- **Severity**: `P1-Major`
- **Category**: Missing Font Glyphs (`EFont` / `font-mx.json`)
- **Symptom & Pure Player Repro**:
  1. `환경설정`: `"파티클 효과를 끄고   니다."` (`켭` 공백).
  2. `도움말` 4페이지 (`16/17`): `"기본통신료 외 패   당(512byte)"` (`킷` 공백).
  3. `커뮤니티`: `"순위를 매  니다."` (`깁` 공백).
  4. 인게임 `System Menu` & `Costume` 리스트: `"저장   환경설정이 가능한"`, `"개별구입   변경"` (`및` 공백).
  5. 세이브 슬롯 덮어쓰기 팝업: `"저장하시겠습..."` 대신 `웁` 누락 공백.
- **Screenshot Visual Observation**:
  - `s1/10a-help-page4-16.png` (`킷`), `s4/02b-save-overwrite-popup.png` (`웁`), `s4b/02a-costumelist.png` (`"개별구입   변경"`, `및`), `s1/12b-community-total-rank-board.png` (`깁`), Pass-1 `phase1/07s-opt-gfx-toggle.png` (`켭`).
- **Root Cause**:
  - **Code (`tools/rop-audit/rop4-font-cpu.py`, `public/assets4/font-mx.json`)**: Pass-2에서 `font-mx.json`을 직접 계측한 결과 글리프 수는 **`mode 0: 3567`**, **`mode 1: 1313`**, **`mode 3: 1313`** 이었다(Pass-1의 `2809 / 1314 / 2639` 표기는 오기). 베이커가 `ui/strings.json`(397개 UI 문자열)을 순회 대상에서 누락해 `mode 1`/`3`에서 11글자(`갱, 깁, 륨, 및, 봇, 웁, 웨, 켭, 킵, 킷, 홍`)가 탈락했고 정확히 20개 문자열 인덱스(`[5, 13, 17, 29, 85, 86, 89, 90, 102, 126, 139, 152, 158, 169, 174, 201, 235, 254, 278, 383]`)에 공백이 발생한다.
- **Canonical Structural Fix Blueprint**:
  - `tools/rop-audit/rop4-font-cpu.py` 문자 수집 루프에 `ui/strings.json`을 포함시키고 `public/assets4/font-mx.json`을 재생성한다.

---

### `P4-G05` `[V2-CONFIRMED]` 일반 플레이 모드에서 `#rop4-shell { display: none; }` 로 키보드 `Tab` 접근성 미러 버튼이 비활성화됨
- **Severity**: `P2-Minor`
- **Category**: Accessibility & Input Parity (`#rop4-shell`)
- **Symptom & Pure Player Repro**:
  1. `?game=4`(정상 모드, `?inspect=1` 미부여)에서 메인 메뉴/옵션/상점 진입 후 `Tab` 키로 버튼 포커스 순회를 시도한다.
  2. `frontmount.js:287-309`가 `shell` 내부에 `[data-rop4-control]` 버튼을 마운트하지만 `#rop4-shell`이 `display: none`이므로 `getBoundingClientRect()` `0x0`으로 포커스 순회·스크린리더 접근이 불가능하다.
- **Root Cause**:
  - **Code (`public/styles.css:829-832`, `src/packs/rop4/ui/frontmount.js:287-309`)**: `html:not([data-inspect="1"]) #rop4-shell` 규칙이 일반 플레이에서 DOM 미러 컨테이너를 `display: none`으로 제거함.
- **Canonical Structural Fix Blueprint**:
  - `#rop4-shell`을 `display: none` 대신 `opacity: 0`(시각 무영향) 및 `:focus-visible` 시에만 포커스 표시로 변경해 일반 플레이에서도 네이티브 충돌 영역 기반 키보드 `Tab`/Enter 조작을 활성화한다.

---

### `P4-G06` `[V2-RECLASSIFIED]` `Redeem` T9 키패드 데스크톱 물리 키보드 미지원 *(단, `Redeem`/`Help` 하단 `.` 줄바꿈은 네이티브 동일 동작으로 기각)*
- **Severity**: `P2-Minor`
- **Category**: Desktop Keyboard Input Ergonomics (`Redeem`)
- **Pass-2 Reclassification Note**:
  - **원작 동일 기각 항목**: Pass-1이 제기한 `Help` 4페이지(str `139`, `w=200`) 및 `Redeem` 메인(str `395`, `w=210`) 끝 단독 마침표(`.`) 줄바꿈(`s1/09a-redeem-main.png`, `s1/10a-help-page4-16.png`)은 `efont.js`가 네이티브 ARM32 **`GetByteLenPrintable @0x7c22c`** 및 **`GetRealEngWidth @0x7bf9c`** 를 정확히 이식한 결과로 100% 원작 동일 동작(`NATIVE-PARITY`)이다.
  - **유효 결함 항목**: `Redeem` T9 키패드(`inputMode === 1`)가 열린 상태에서 데스크톱 물리 키보드 숫자·영문·Enter 입력이 전혀 반영되지 않는다(`s1/09b-redeem-after-kbd.png`에서 입력 후에도 `-` 커서 유지).
- **Root Cause**:
  - **Code (`src/packs/rop4/ui/frontmount.js:153-162`, `ui/frames/redeem.js`)**: `frontmount.js`가 피처폰 키 마스크만 전달하고 `Redeem::keyPressed`도 문자 키 입력 경로가 없어 화면 T9 터치에만 의존한다.
- **Canonical Structural Fix Blueprint**:
  - `Redeem` `inputMode === 1` 활성 중 `frontmount.js`에서 `0-9`, `A-Z`, `Backspace`, `Enter` 물리 키를 `Redeem` 입력 핸들러에 직접 매핑한다.

---

### `P4-G07` `[V2-REJECTED-NATIVE]` 모바일 세로 `"v.1.0.9"` 우측 끝 배치 및 `Inventory` 종료 직후 HUD `hold=8` 디바운스
- **Severity**: `Not a Defect (Native Parity)`
- **Category**: Rejected Pass-1 Report (Confirmed Binary Parity)
- **Pass-2 Verification & Rejection Ground**:
  1. **`"v.1.0.9"` 위치**: `libroomofprey4.arm32` `TitleFrame::PostRender @0xcdcd4` (`0xcdd24-0xcdd3c`)가 `x = W - 0x28` (`400 - 40 = 360`), `y = H - 0xf` (`240 - 15 = 225`)에 버전 문자열을 직접 렌더링한다. `s1/03-main-menu.png` 및 `s1/14b-mobile-portrait-menu.png`의 렌더링은 원작 좌표와 픽셀 단위로 일치한다.
  2. **`Inventory` 종료 후 HUD 터치 무시**: Pass-2 `412x915` 실측에서 `Inventory` 닫기 후 `50ms` 뒤 `Menu` 터치 시 무시되고(`s4/07b-mob-portrait-fast-menu.png`) `900ms` 후 터치 시 정상 개방되는데(`s4/07c-mob-portrait-slow-menu.png`), 이는 네이티브 `GameHud` 생성자 `@0x93de4` 및 프레임 감소 `@0x96854`의 의도된 `hold = 8`프레임(~264ms) 디바운스(`gamehud.js:116, 431, 539`)를 정확히 재현한 것이다. 따라서 결함에서 **기각**한다.

---

### `P4-G08` `[V2-RECLASSIFIED]` 정적 감사: 캔버스 `#fff` 프레스 `strokeRect` 크롬(`index.js:3401-3410`) *(단, `host.js` `BlockPuzzle` 경계 주석은 미마운트 테스트 더블로 기각)*
- **Severity**: `P2-Minor`
- **Category**: Residual Canvas Stroke Chrome (Static Divergence)
- **Pass-2 Reclassification Note**:
  - **기각 항목**: Pass-1이 인용한 `src/packs/rop4/core/minigames/host.js:76-94, 252`의 `bandMapX`/`bandMapY`는 실제 브라우저 런타임에 마운트되지 않는 헤드리스 테스트 더블 헬퍼이다. 실제 라이브 게임(`ui/minigame.js` → `core/minigames/core.js` → `block-puzzle.js:125-137`)은 네이티브 `@0xb21f0` 좌표 로직을 직접 실행한다(미니게임 6종 실플레이는 `P4-G00` 차단으로 `NOT-TESTED`).
  - **유효 결함 항목**: `src/packs/rop4/index.js:3401-3410`의 `rop4PaintPressHighlight`가 눌린 HUD/영역 사각형 위에 2px 흰색 `ctx.strokeRect`를 그리는 현상은 네이티브(`libroomofprey4.arm32`)에 없는 포트 고유 외곽선 크롬이다.
- **Canonical Structural Fix Blueprint**:
  - `rop4PaintPressHighlight`(`index.js:3401-3410`)의 `#fff` `strokeRect` 덧그리기를 제거하고 네이티브 UI 스프라이트 눌림 상태 전환에만 위임한다.

---

### `P4-G09` `[V2-ADDED]` `Option → 게임 데이터 관리(DSPMenu)` 확인 시 `60,000ms` 연결 대기 동결 및 입력 차단
- **Severity**: `P1-Major`
- **Category**: UI Deadlock / Offline Service Handling (`Option` / `DSPMenu`)
- **Symptom & Pure Player Repro**:
  1. 메인 메뉴 `환경설정(Option)` → `게임 데이터 관리` 선택 후 `OK` → 확인 팝업 `예`를 클릭한다.
  2. `"Connecting / 데이타를 서버로 전송중입니다"` 메시지가 뜬 상태에서 최대 `60,000ms` 동안 어떤 터치 클릭이나 `Escape` 키에도 취소·복귀되지 않고 화면이 사실상 멈춘다.
- **Screenshot Visual Observation**:
  - `s1/06c-option-dsp-connecting.png`: `"Connecting / 데이타를 서버로 전송중입니다"` 화면에 고정되어 진행 불가.
- **Root Cause**:
  - **Code (`src/packs/rop4/ui/framehost.js:221-249`, `ui/frames/option.js`)**: `framehost.js:225, 233`이 `host.now() - d.connectAt <= 60_000` 조건과 `if (d.state === 2 || d.state === 4 || d.state === 6) return;` 가드로 `DSPMenu` 연결 중 모든 포인터·키 입력을 60초간 무시한다. 오프라인 브라우저 포트에 실제 EA 데이터 동기화 서버가 없으나 `offline-service` 즉각 응답이 연결되지 않아 플레이어가 1분간 갇힌다.
- **Canonical Structural Fix Blueprint**:
  - `DSPMenu` 오프라인 요청을 `ROP4-D01` 오프라인 서비스에 연결해 즉각 완료/오프라인 안내 다이얼로그로 전이시키고, 연결 중에도 취소/돌아가기 경로가 닫히지 않도록 상태 머신을 정리한다.

---

### `P4-G10` `[V2-ADDED]` `SelSaveSlotFrame` 하단 `Back` 버튼(`comp 3`)이 영구 불통임
- **Severity**: `P2-Minor`
- **Category**: Broken UI Navigation Control (`SelSaveSlotFrame`)
- **Symptom & Pure Player Repro**:
  1. 인게임 `Menu → 저장하기`로 `SelSaveSlotFrame` 진입.
  2. 우측 하단의 `Back ←` 버튼(`comp 3`)을 클릭해도 이전 시스템 메뉴로 돌아가지 않고 `SelSaveSlotFrame`에 그대로 남는다(`Escape` 또는 우상단 `[X]` `comp 0xb`만 동작).
- **Screenshot Visual Observation**:
  - Pass-2 Suite 4 실플레이 계측: 하단 `Back` 클릭 후 `saveSlotAfterBottomBack: "SelSaveSlotFrame"` 유지 확인 (`s4/02a-saved-slot1-binghsil-shows-sogakro.png` 우하단 `Back` 버튼).
- **Root Cause**:
  - **Code (`src/packs/rop4/ui/frames/save-slot-select.js:162`)**: 컴포넌트 탭 분기에서 `if (i < 4) return;`이 슬롯 0..2뿐 아니라 **`comp 3`(`Back` 버튼)까지 조기 `return`으로 차단**해 버린다(우상단 `[X]`인 `comp 0xb`만 `i >= 4`로 통과).
- **Canonical Structural Fix Blueprint**:
  - `save-slot-select.js:162`에서 슬롯 범위(`i < 3`)와 하단 `Back`(`i === 3`) 분기를 정확히 분리해 `comp 3`도 `comp 0xb`와 동일한 닫기/복귀 경로를 호출하게 수정한다.

---

### `P4-G11` `[V2-ADDED]` 키보드 입력 후 `canvas#game:focus-visible`에 `1px` 흰색 포커스 아웃라인 노출
- **Severity**: `P3-Polish`
- **Category**: Host CSS Polish (`public/styles.css:381`)
- **Symptom & Pure Player Repro**:
  1. `?game=4` 데스크톱 브라우저에서 `Escape`·방향키 등 키보드 입력을 1회 이상 사용한다.
  2. `canvas#game`이 키보드 포커스를 받으며 캔버스 외곽에 `1px` 흰색 브라우저 기본 `:focus-visible` 테두리가 그려진다.
- **Screenshot Visual Observation**:
  - `s1b/02-menu-escape-popup.png` 및 Pass-1 `phase2c3/05b-ring-1750ms.png`: 키보드 사용 후 게임 캔버스 외곽 1px 흰 테두리 발생.
- **Root Cause**:
  - **Code (`public/styles.css:381`)**: `html[data-pack="1"] canvas#game:focus-visible { outline: none; }` 규칙이 Pack 1에만 적용되어 있고 Pack 4(`data-pack="4"`) 등 다른 팩에는 빠져 있다.
- **Canonical Structural Fix Blueprint**:
  - `public/styles.css:381` 선택자를 팩 공통(`canvas#game:focus-visible`)으로 통합(또는 `data-pack="4"` 포함)해 불필요한 브라우저 기본 아웃라인을 제거한다(단, 접근성 미러 버튼 `#rop4-shell` 포커스 링 `P4-G05`와는 별개).

---

## 5. 2차 독립 검증 결과 (Independent Pass-2 Verification)

### 5.1 검증 범위 및 런타임 무결성 (Pass-2 Scope & Runtime Health)

- **검증 에이전트**: `fa-p4-v2` (Pass-1 진술·스크린샷을 불신하고 ARM32 바이너리 `.cache/apk-kb/rop4/binaries/libroomofprey4.arm32` + JS 소스 + 순수 플레이 E2E 스위트 `s1`, `s1b`, `s2`, `s3`, `s4`, `s4b`로 독립 재검증)
- **실행 환경**: `http://127.0.0.1:4180/?game=4` 및 `?game=4&patchMode=strict-original` (`Desktop 1280x800`, `Mobile Portrait 412x915`, `Mobile Landscape 844x390`; `?inspect=1` 및 내부 VM 점프 훅 0회 사용)
- **브라우저 무결성 지표**: 전 스위트(`s1`, `s1b`, `s2`, `s3`, `s4`, `s4b`) 기준 **`console.error: 0`**, **`pageerror: 0`**, **HTTP `>= 400`: `0`**

### 5.2 Pass-1 vs Pass-2 대조 정합표 (Pass-1 vs Pass-2 Reconciliation)

| 항목 / 결함 ID | Pass-1 판정 (`fa-p4-audit`) | Pass-2 독립 검증 결과 (`fa-p4-v2`) | 판정 변경 근거 요약 |
|---|---|---|---|
| 프레임 31슬롯 분류 (`1.1`) | `20 REAL-NATIVE / 10 DEGRADED / 1 NOT-WIRED` | **`15 REAL-NATIVE / 10 DEGRADED / 5 NOT-TESTED / 1 NOT-WIRED`** | 미도달/차단 슬롯(`3` 부분, `6, 14, 15, 26`)을 `NOT-TESTED`로 분리 정정 |
| 서브엔진 10종 분류 (`1.1`) | `9 REAL-NATIVE / 1 DEGRADED` | **`2 REAL-NATIVE / 0 DEGRADED / 8 NOT-TESTED`** | `RouteSelect(Scene 28)` + `Credits(인트로 176)`만 실검증(`2`), `Battle/QTE/Ending/6미니게임` `NOT-TESTED`(`8`) |
| `P4-G00` *(신규)* | 미발견 (`P0-Blocker = 0` 오판) | **`[V2-ADDED]` (`P0-Blocker`)** | `FS_InitDGameData @0x8f8e8` `memset(gd+0x38d, 0xff, 0x1c3)` 누락(`state.js:908`, `vm.js:3699`)으로 제1장 `소각로` 및 `22/25` 씬 진행 불능 |
| `P4-G01` (`op 75` 클리핑/누수) | Pass-1 `P1-Major` (미해결 보고) | **`[V2-CONFIRMED]` (`P1-Major`)** | `Scene 163`, `Scene 1` 동일 재현 (`@0x8a0a4`, `@0x843d0`, `@0x80180`) |
| `P4-G02` (`QuickSave` 정지/암전) | Pass-1 `P1-Major` (미해결 보고) | **`[V2-CONFIRMED]` (`P1-Major`)** | Mode 1 정지(`s4/02c`), Mode 0 검정 암전(`s4/03` 4710B), `index.js:2576-2597` 데드 헬퍼 확인 |
| `P4-G03` (`headerOfMap` 오매핑) | Pass-1 `P1-Major` (미해결 보고) | **`[V2-CONFIRMED]` (`P1-Major`)** | `병실(163)` 저장이 `Save Slot`/`Load`에서 `소각로`로 표기됨(`s4/02a`, `s4b/03a`) |
| `P4-G04` (`font-mx` 11글자 누락) | Pass-1 `P1-Major` (`2809/1314/2639` 오기) | **`[V2-CONFIRMED]` (`P1-Major`, 수치 `3567/1313/1313` 교정)** | 11음절/20인덱스 확인; `font-mx.json` 실측 글리프 수 교정 |
| `P4-G05` (`#rop4-shell` `Tab`) | `[P2-Minor]` (원인 미정교) | **`[V2-CONFIRMED]` (`P2-Minor`)** | `frontmount.js:287-309` 버튼 마운트 vs `styles.css:829-832` `display: none` 확인 |
| `P4-G06` (`Redeem`/`.` 줄바꿈) | `[P2-Minor]` (`. wrap` + 키보드) | **`[V2-RECLASSIFIED]` (`P2-Minor`)** | `.` 줄바꿈은 `@0x7c22c`/`@0x7bf9c` 원작 동일로 **기각**, T9 키보드 미지원만 유효 |
| `P4-G07` (`v.1.0.9` / `hold=8`) | `[P3-Polish]` | **`[V2-REJECTED-NATIVE]` (`Not a Defect`)** | `TitleFrame @0xcdcd4` (`360,225`) 및 `GameHud @0x93de4/@0x96854` `hold=8` 원작 동일 사양 |
| `P4-G08` (`BlockPuzzle` / `strokeRect`) | `[P2-Minor]` (`host.js` + `strokeRect`) | **`[V2-RECLASSIFIED]` (`P2-Minor`)** | `host.js:76-94,252`는 미마운트 테스트 더블로 **기각**, `index.js:3401-3410` `#fff` `strokeRect`만 유효 |
| `P4-G09` *(신규)* | 미발견 | **`[V2-ADDED]` (`P1-Major`)** | `Option → 게임 데이터 관리 → OK → 예` 시 60초 입력 차단 동결 (`framehost.js:221-249`, `s1/06c`) |
| `P4-G10` *(신규)* | 미발견 | **`[V2-ADDED]` (`P2-Minor`)** | `SelSaveSlotFrame` 하단 `Back`(`comp 3`) 불통 (`save-slot-select.js:162` `if (i < 4) return;`) |
| `P4-G11` *(신규)* | 미발견 | **`[V2-ADDED]` (`P3-Polish`)** | 키보드 입력 후 `canvas#game:focus-visible` 1px 흰 테두리 (`styles.css:381` Pack 4 누락) |

### 5.3 Pass-1 허위 주장 및 부정확 증적 적발 내역 (Adversarial Challenge Log)

1. **`Inventory`·제1장 `소각로` 실플레이 통과 주장 허위 적발**: Pass-1은 `P0-Blocker = 0` 및 `Inventory` `REAL-NATIVE`를 보고했으나, Pass-1 증적 `phase2c4/03a-ch1-inventory-with-items.png`를 직접 열어본 결과 소지품이 **완전히 비어 있었고**, `phase2c4/06d-after-door-settled.png` 역시 `Scene 1`을 탈출하지 못한 상태였다. ARM32 디스어셈블리 결과 `FS_InitDGameData @0x8f8e8`의 `colAni` `0x38d` `0xFF` 초기화 누락(**`P4-G00`**)이 원인이었다.
2. **미도달 프레임·서브엔진 과대 계상(`20/9 REAL-NATIVE`) 적발**:
   - Pass-1 `phase2c5/04a-minigame-page-open.png`는 `MiniGamePage (26)`이 아니라 `Extra`가 테이핑 잠금된 `GameStart` 화면이었다.
   - Pass-1 `phase2b3/03b-collection-detail.png`는 `CollectDetail (6)`이 아니라 `CostumePageList (17)`이었다.
   - Pass-1 `phase2c5/02b-community-total-rank-board.png`는 확인 팝업이 닫히지 않아 실제 랭킹 표를 보지 못했었다(Pass-2는 팝업 통과 후 `s1/12b-community-total-rank-board.png`/`s1/12c-community-minigame-rank-board.png`에서 랭킹 보드 진입 확인).
   - `Timeline (14)`, `MiniMap (15)`, `Battle`, `QTE`, `MicroScope`, `DoorBlock`, `Synchro`, `KeyPad`, `Lock`은 순수 플레이에서 1회도 도달하지 못했음에도 Pass-1 요약표에 `REAL-NATIVE`로 등재되어 있었으므로 전부 `NOT-TESTED`로 강등 정정하였다.
3. **`font-mx.json` 수치 오기 교정**: Pass-1은 `2809 / 1314 / 2639`를 주장했으나, Pass-2 실측 `mode 0: 3567`, `mode 1: 1313`, `mode 3: 1313`으로 교정하였다.
4. **원작 동일 동작 3건 기각/재분류**: `P4-G06`의 `.` 줄바꿈(`@0x7c22c`/`@0x7bf9c`), `P4-G07` 전체(`@0xcdcd4`, `@0x93de4`/`@0x96854`), `P4-G08`의 `host.js` 미마운트 테스트 더블 인용을 검증 후 정정하였다.

### 5.4 Pass-2 실플레이 검증 정상 동작 경로 (Verified Live Working Paths)

- 팩 선택기 & `MenuFrame` `Escape` 종료 팝업·복귀(`s1/01`, `s1b/02`), `TitleFrame` GRB·스플래시(`s1/02`, `s1/03`), `MenuFrame` 2-tap 규칙 및 `EP.2`/`EP.3` 상점 단축 버튼(`s4/01a`).
- `Option` BGM 음소거 토글(`s1/07`), `BuyCollection` 전 4탭(슬롯2·프로필 열쇠·에피소드2/3/합본·코스튬) 구매 및 리로드 후 영속화(`s1b/03c`, `04`, `05c`, `s4b/02a..02c`).
- `Community` 종합/미니게임 랭킹 보드(`s1/12b`, `12c`), `Contact` EA 약관(`s1/11`).
- 프롤로그 `병실(Scene 163)` 단서 조사 → `Scene 176(Credits)`(`s3/01a`) → **`Scene 28(RouteSelect)` 실플레이 최초 검증 및 선택 진행(`s4b/01`)** → 제1장 `Scene 1` 진입.
- `Menu → 저장하기` 슬롯 1 저장 및 **`NewLoad → 불러오기 → 슬롯 1` 클릭 시 `Scene 163` + BGM(`/assets4/audio/e757cc27.ogg`) 정상 재개**(`s4b/03b`).
- 인게임 HUD 컬렉션(`CharMenu` `s4/05a`, `ProfileBase` `05b/05c`, `Keyword`+서브탭 `05d/05e`, `ColEnd` `05f`, `Mission p2` `05g`, `CostumeList/Indiv/Buy` `s4b/02a..02c`).
- 모바일 세로(`412x915`)·가로(`844x390`) 스케일링 및 `?patchMode=strict-original` 동작(`s1/14b, 14c`, `s4/06e, 07b, 07c`).

### 5.5 Pass-2 `read_file` 육안 검수 스크린샷 증적 (Inspected Pass-2 Evidence)

- `s1/01-pack-selector.png` | 1~6 팩 선택 카드 런처
- `s1/02-title-splash.png` & `s1/03-main-menu.png` | GRB 등급 고지 및 타이틀 `TOUCH THE SCREEN` `v.1.0.9`
- `s4/01a-menu-ep3-shop-shortcut.png` & `s1b/02-menu-escape-popup.png` | 메인 메뉴 2-tap·하단 EP 아이콘 & `Escape` 팝업(`P4-G11` 포커스 테두리)
- `s1/06c-option-dsp-connecting.png` | `Option → DSPMenu` `"Connecting / 데이타를 서버로 전송중입니다"` 60초 동결(`P4-G09`)
- `s1b/03c-shop-slot2-bought-list.png`, `s1b/04-shop-key-bought-list.png`, `s1b/05c-shop-ep3-bought-list.png` | `BuyCollection` 슬롯·열쇠·에피소드 구입 완료
- `s1/09b-redeem-after-kbd.png`, `s1/10a-help-page4-16.png`, `s1/12b-community-total-rank-board.png` | `Redeem` 키보드 미반응(`P4-G06`), `Help` p.4 `킷` 누락(`P4-G04`), `Community` 랭킹 보드(`깁` 누락)
- `s4b/01-scene28-routeselect.png` | `Scene 28 RouteSelect` 루트 선택 화면 실플레이 도달·검증
- `s4/04b-ch1-sogakro-no-colani.png` & `s4/04c-s1-inv-empty-blocked.png` | 제1장 `소각로` `colAni[0..5]` 미렌더·클릭 미스 및 빈 인벤토리 소프트락(`P4-G00` `P0`)
- `s4/02a-saved-slot1-binghsil-shows-sogakro.png`, `s4/02c-quicksave-mode1-frozen.png`, `s4/03-quicksave-mode0-blackout.png` | `P4-G03` `소각로` 오표시, `P4-G02` Mode 1 정지 및 Mode 0 완전 검정 암전
- `s4b/02a-costumelist.png`, `s4b/02b-costume-indiv.png`, `s4b/02c-costume-buy.png` | `Costume` 리스트(`및` 누락), `개별구입`, `세트 구매`
- `s4b/03a-newload-saved-slot1.png` & `s4b/03b-continue-resumed-s163.png` | `Load` 슬롯 1(`P4-G03` 오표시) 및 로드 후 `Scene 163` 재개 확인
- `s4/07b-mob-portrait-fast-menu.png`, `s4/07c-mob-portrait-slow-menu.png`, `s1/14b-mobile-portrait-menu.png`, `s1/14c-strict-original-ep2-result.png` | `412x915` `GameHud.hold=8` 검증, 타이틀 `v.1.0.9`, `strict-original` 상점 검증

### 5.6 최종 릴리즈 게이트 판정 (Final Release Gate Verdict)

- **Release Gate**: **`FAIL — NO-SHIP`**
- **출하 차단 사유 (Blocking Defects)**:
  1. **`P4-G00` (`P0-Blocker`)**: `FS_InitDGameData @0x8f8e8`의 `gd+0x38d` `0xFF` 초기화 누락으로 제1장 `소각로(Scene 1)` 핵심 오브젝트(`colAni`)가 전부 미출현·무반응하여 **제1장 이후 캠페인 진행이 100% 불가능**함.
  2. **`P4-G01`..`P4-G04`, `P4-G09` (`P1-Major` 5건)**: `op75` 튜토리얼 아이콘 영구 잔존·상단 클리핑(`P4-G01`), `QuickSave` Mode 0 전체 화면 암전 & Mode 1 정지(`P4-G02`), 세이브 방 제목 `소각로` 고정(`P4-G03`), UI 한글 11글자 누락 20곳(`P4-G04`), `Option → 게임 데이터 관리` 60초 입력 동결(`P4-G09`).
- **권고 후속 조치**: 위 6건(`P0` 1 + `P1` 5) 구조 수정 완료 후, 제1장 `소각로` 실물 획득·조합·탈출부터 `Scene 20/26` 이후 `Battle`/`QTE`/`MiniGames`·`Timeline`/`MiniMap`/`CollectDetail`/`MiniGamePage`까지 재통과 검증(Pass-3)을 거쳐야 릴리즈 가능하다.
