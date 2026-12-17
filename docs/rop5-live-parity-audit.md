# RoP5 (`회색도시 1`) Live Player + Code & Native APK Parity Audit (Pass 1 + Pass 2)

> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
> **역사적 감사 스냅샷**: 이 문서는 Wave 4 완료(`d47a9d04c`) 이전 실동선·UI 심층 감사의 Pass-1/Pass-2 기록 보존본이다. 이후 **Wave 3.5 (`cd6af6eb3`)** 및 **Wave 4 (`d47a9d04c`)**에서 `src/app.js`가 폐지되고 전 6팩(`src/packs/rop1..6/`) 호스트 모듈 분리·`PatchPolicy` 전면 게이팅·`ui-stack`/`FormTree` 계층 해소가 완료되었다. 현행 구조와 검증 기준은 [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [QA·검증](QA_AND_VERIFICATION.md)을 참조한다.

- **Target Pack**: Pack 5 — `회색도시 1` (`?game=5`)
- **Commit**: `a051a8fdd` (`master`)
- **Live URL**: `http://127.0.0.1:4180/?game=5` (normal player mode; dual-mode checked on `?game=5&patchMode=strict-original`)
- **Viewports Tested**: Desktop `1280x800` (canvas `1200x800`, 40px side pillarbox), Mobile Portrait `412x915` (canvas `412x274`, 320px top/bottom letterbox), Mobile Landscape `844x390` (canvas `585x390`)
- **Auditors**: `fa-p5-audit` (Pass 1) / `fa-p5-v2` (Independent Pass-2 Adversarial Verifier)
- **Audit Date**: `2026-11-29`
- **Native Reference**: `.cache/apk-kb/rop5/binaries/libmyst.original.arm32` + staged `public/assets5/` (`76` `1_0.bin`–`1_75.bin` UI forms ↔ `76` ELF `cBaseForm*::ID` `1..76`, `41` xlsx sheets, `216` script chunks / `23,754` blocks / `193,004` cmds, `198` SLM fields, `4,177` MP3s)

---

## 1. 전수 검사 요약 (Executive Scoreboard)

### 1.1 76개 Native Form 전수 분류표 (`cBaseForm*::ID`, `1_0.bin`–`1_75.bin`)

| 분류 (Verdict) | 개수 | 비율 | 해당 Form ID (`cBaseForm*::ID`) | 핵심 근거 |
|---|---:|---:|---|---|
| **REAL-NATIVE** *(코드 검증·미도달 포함)* | 6 | 7.9% | `36, 37, 38, 39, 40, 42` | 6개 미니게임(`LockPick`, `Jigsow`, `Scratch`, `Montage`, `Keypad`, `Dial`)은 전용 스프라이트·캔버스 페인터 탑재 확인(단 `P5-G01` 및 후반 챕터 분포로 실기 `NOT-TESTED`). *(Pass-2에서 배경·장식/Skip 스프라이트 누락 확인된 `41`, `72`는 `DEGRADED`로 강등)* |
| **DEGRADED** | 11 | 14.5% | `1, 2, 6, 7, 9, 18, 19, 26, 41, 44, 72` | 실아트 출력되나 HUD 겹침·`itemBut`/`ObserveBtn` 차단·드래그 팬 부재(`1`), 대사·백로그 끝 부호 클리핑(`2, 6, 7, 9, 18, 19`), `MapName` 가림(`26`), 타이틀 암흑화·눈 1px 이음새(`44`), 및 코드상 BG/화살표·Skip 버튼 누락(`41, 72`, `P5-G30`) |
| **WIREFRAME-STUB** | 18 | 23.7% | `4, 8, 12, 13, 14, 22, 28, 29, 31, 34, 43, 48, 59, 62, 63, 64, 66, 67` | `paintRoP5RouterStack`이 `ROP5_ID_HIDDEN(0x8000)` 스프라이트 전량을 스킵하고 `#090d16` 암막 + `fillRect`/`strokeRect` 와이어프레임 + 내부 심볼명(`RouteNode#`, `CollBut`, `HelpBtn`, `pnlCard` 등)으로 대체 |
| **NOT-WIRED** | 16 | 21.1% | `3, 15, 24, 25, 27, 35, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58` | 부팅 타이틀(`53/54`) 우회, HUD 인벤토리(`3`) `not-wired` 오분류, 월드맵(`35`, `op77` 15회 호출) 미연결, 목표 배너(`27`, `op237`) 보류, 로컬 데이터 기반 엑스트라(`49..52`) 및 컬렉션 세부폼(`15, 55..58`) 미연결 |
| **SERVER-ONLY-DEAD** | 25 | 32.9% | `5, 10, 11, 16, 17, 20, 21, 23, 30, 32, 33, 45, 46, 47, 60, 61, 65, 68, 69, 70, 71, 73, 74, 75, 76` | 네이티브 추상 dead 2종(`10, 16`), 비생성 data-only 13종(`5, 11, 17, 20, 21, 23, 30, 32, 33, 45, 46, 47, 70`), 실서버/카카오/결제 전용 10종(`60, 61, 65, 68, 69, 71, 73, 74, 75, 76`) |
| **합계** | **76** | **100.0%** | `1`–`76` (`1_0.bin`–`1_75.bin`) | 중첩·누락 없음 (`6 + 11 + 18 + 16 + 25 = 76`) |

### 1.2 심각도별 결함 집계 & Pass-2 검증 현황 (총 31건)

| 심각도 | 건수 | 결함 ID |
|---|---:|---|
| **P0 (진행 불가 / 치명 누락)** | **2** | `P5-G01`, `P5-G02` |
| **P1 (핵심 UI/렌더/기능 파손)** | **20** | `P5-G03`–`P5-G17`, `P5-G26`–`P5-G30` |
| **P2 (시각/레이아웃/UX 결함)** | **7** | `P5-G18`–`P5-G23`, `P5-G31` |
| **P3 (문서/매핑 불일치)** | **2** | `P5-G24`, `P5-G25` |
| **총 결함 수** | **31** | `[V2-CONFIRMED]`: **24**, `[V2-RECLASSIFIED]`: **1** (`P5-G15`), `[V2-REJECTED-NATIVE]`: **0**, `[V2-ADDED]`: **6** (`P5-G26`–`P5-G31`), 잔여 `[OPEN]`/`[P*-OPEN]`: **0** |

- **라이브 런타임 오류 (Pass-1 + Pass-2 정상 플레이어 동선 합산)**:
  - Browser Console Errors: **`0`**
  - Uncaught Page Errors: **`0`**
  - HTTP `>= 400` Asset Errors (플레이어 동선): **`0`** *(Pass-2 84개 스크린샷 전 동선 포함 `0`건)*
- **핵심 Pass-2 교차 검증 결론**: 기존 감사 문서([rop5-cleanroom-audit.md](rop5-cleanroom-audit.md))의 누락·오분류(`Form 3`, `Form 48..52`)와 Pass-1 핵심 결함 `P5-G01..G25` 전부(0건 기각, `P5-G15` 근본원인 재분류)가 재현·확증되었으며, 추가로 Pass-1이 놓친 **`ObserveBtn`(`돋보기`, `req 0x13`) 불필요 거부(`P5-G26`), `Options` 게임플레이 탭 전면 파손(`P5-G27`), `Collection` 인게임 해금 미동기화(`P5-G28`), `RouteMap` 가로 스크롤 불능(`P5-G29`), `RollNumberLock`/`Staffroll` 누락 요소(`P5-G30`), `QTE` 튜토리얼 스프라이트 `88` 누락 및 `strict-original` 과신(`P5-G31`)** 6건을 신규 적발함. 특히 **EP.1 (`block 2002`, `field 0`)은 `uid 18` 문 닫기 QTE(`2010→2061→2015`)까지는 진행되나 `op90` 보류 및 필드 드래그 팬 미구현으로 `uid 14`(`x=1183..1439`) 등 우측 구역이 화면 밖에 영구 고립되어 클리어 불가**(`P5-G01`).

---

## 2. 플레이어 실동선 화면별 검수표 (Live Walkthrough Matrix)

| 화면 / 동선 | Native Form / Class | 플레이어 도달 (`YES`/`NO`) | 시각 검수 판정 + 근거 스크린샷 | 기능 검수 판정 | 연관 결함 |
|---|---|---|---|---|---|
| **게임 부팅 → 타이틀** | `Form 53/54` (`cFormTitle_B`/`S`) | **NO** | **FAIL** — 부팅 직후 타이틀을 건너뛰어 `Form 44`로 진입 (`v2-01-boot-intro.png`) | `FAIL`: [index.js](../src/packs/rop5/index.js#L814)가 `boot.enterIntro()` 직행 | `P5-G02` |
| **에피소드 인트로 (1부 1편)** | `Form 44` (`cGameMainMenuIntro`) | **YES** | **DEGRADED** — `"위기의 남자"` 타이틀(`set 545`) 흑색화 난독, 양시백 눈 가로지르는 1px 가로 이음새(`dy=400`), `0%` 검정 박스 (`v2-01-boot-intro.png`, `v2c-13-reload-intro.png`) | `PARTIAL`: `시작하기`·`X` 동작. 단 `이어하기`(`RBB1`)는 `2002` 대신 `2000→2003`으로 스킵 재개 | `P5-G10`, `P5-G20` |
| **챕터 선택 / 라우트맵** | `Form 43` (`cGameMainMenuForm`) | **YES** (`Intro` `X`) | **WIREFRAME-STUB** — `0/69` 숨김 스프라이트 출력, 암막 + `RouteNode#0..24`·`FilmBuyBtn`·`ReflashBtn`·`GiftBoxBtn`·`CPI_Icon` 와이어프레임 겹침 (`v2-02-routemap.png`, `v2-02b-routemap-drag.png`) | `FAIL`: 미클리어 `RouteNode#1`이 무잠금으로 EP.2(`17002`) 직행(`v2-06-routenode1-ep2.png`); 좌우 드래그 스크롤 무반응; `GiftBoxBtn`/`ReflashBtn`/`CPI_Icon`/`BuyBtn` 무반응 | `P5-G02`, `P5-G03`, `P5-G04`, `P5-G17`, `P5-G24`, `P5-G29` |
| **환경 설정 (게임플레이/사운드/초기화)** | `Form 14` (`cGameInOptionMenu`) | **YES** | **WIREFRAME-STUB** — `113`개 스프라이트 스킵, `GamePlay_Line1_LBtn`/`Sound_Line1_LBtn`/`Touch_LogoutBtn` 원시명, 게임플레이 탭에서도 `BGM 40% \| 효과음 60% \| 음성 100%` 오출력 (`v2-05a-options-gameplay.png`, `v2-05f-options-sound-up.png`, `v2-05g-options-default-confirm.png`) | `FAIL`: 게임플레이 탭 진동 UI 미반영·푸시 `unknown-push` 예외 거부·계정 3버튼 팝업 누락; 사운드 표기 고정; 초기화 확인 팝업 겹침 | `P5-G03`, `P5-G12`, `P5-G21`, `P5-G27` |
| **컬렉션 (메인/탭/상세)** | `Form 12, 15, 55..58` (`cGameInCollectionMenu`) | **YES** (Route/`GameMenu`) | **WIREFRAME-STUB** — `CategoryTab_0..3`이 `"컬렉션"` 헤더 가림, 활성 탭·해금 하이라이트 전혀 없음(`v2-04a-collection-tab0.png` == `v2-04b-collection-tab1.png` `224,043 B`), `CollectionItem_0..9` 원시명 (`v2d-03b-coll-tab2.png`) | `FAIL`: `block 2002`에서 `coll.lastAdd[39]=64` 해금 후에도 탭 0..3 전 항목 `{unlocked:false, title:null}`; `Form 15` 미연결 | `P5-G03`, `P5-G25`, `P5-G28` |
| **엑스트라 (엔딩/과제/아트/음원)** | `Form 48..52` (`cGameExtraMenu_*`) | **YES** (`48`만) / **NO** (`49..52`) | **WIREFRAME-STUB** — 알약 스프라이트 4개 위에 거대한 검정 `pnlCard` 와이어프레임 + `offline-extra-menu` 문구 출력 (`v2-03-extra.png`) | `FAIL`: 로컬 `GameSwitch::GetSwitchExtra` (`@0x135b30`)·`49..52` 진입(`@0x136d58`)·사운드/아트 보유에도 `offlineForm: true`로 차단 | `P5-G07`, `P5-G25` |
| **상점/초대/친구/우편함/프로필/자랑하기** | `Form 62..67` | **PARTIAL** (`62..64`만) / **NO** (`65..67`) | **WIREFRAME-STUB / DEAD** — `Shop`/`Invitation`/`Friend`는 `pnlCard` 검정 박스 스텁(`v2-03b-shop.png`), `GiftBoxBtn` 무반응, `Profile`/`Boasting` 버튼 미존재 | `OFFLINE-POLICY`: 온라인/카카오 기능 비활성 정책이나 UX/헤더 가림 심각 | `P5-G03`, `P5-G24` |
| **EP.1 오프닝 연출 (`block 126002`)** | Scene Sprite + `op74` Mono | **YES** | **FAIL** — `600ms`~`5000ms+` 완전 칠흑 화면 유지, 픽션 안내문(`op74`) 1프레임 소거 (`v2-07a-open-600ms.png`, `v2-07b-open-5000ms.png`) | `FAIL`: `cutData===null` 조기 `done=true` 레이스로 `op189(155, 5)` 연출 증발 | `P5-G08` |
| **대화창 (`TalkS`) & 백로그 (`BackLog`)** | `Form 2` (`cEventTalkS`), `Form 9` (`cGameInBackLogMenu`) | **YES** | **DEGRADED** — `TalkS` 중앙 세로 이음새·`talk-btn-plate` 어긋남·끝 부호 잘림(`v2b-00a-talk-start.png`); `BackLog` 끝 부호 클리핑(`v2b-02b-backlog-many.png`, `v2b-02c-backlog-scroll.png`; 하단 `BACK`·`alpha=80` 딤 배치는 `1_8.bin`·`@0x13ce7a` 네이티브와 동일) | `PARTIAL`: **Pass-2에서 >10줄 스크롤(`firstLine 11→3`) 및 주황 마이크 음성 재생(`mb93e470f.mp3`) 실동작 확인**; 대사 클리핑·버튼 플레이트 오정렬 존속 | `P5-G11`, `P5-G19` |
| **EP.1 현장 (`폐쇄된 공사장`, `block 2002`) & HUD** | `Form 1` (`cFormInGame`), `Form 26` (`MapName`), `ExtraPop` (`set 295`) | **YES** (`x=0..960`만) | **FAIL** — `도구 >`가 `"폐쇄된 공사장"` `"폐"` 가림(`v2c-01-field-2002-t0.png`), `quickScroll[3]` `200`프레임 동안 `y=170` 수평 화면 단절(`v2b-04-after-observe.png` vs `v2c-02-field-2002-t7s.png`), 재개 시(`v2c-14`) 툴박스 위 `uid 30(set 919)` 돋보기 중복 노출 | `FAIL (P0)`: `op90` 보류 + 드래그 팬 부재로 `uid 14`(`x=1183..1439`) 고립; `도구 >` 클릭 시 `uid 24` 통과(`v2c-03-after-itembut.png`); `ObserveBtn` 클릭 시 `req 0x13` 무조건 거부(`v2c-04-after-observe.png`) | `P5-G01`, `P5-G05`, `P5-G14`, `P5-G15`, `P5-G16`, `P5-G18`, `P5-G19`, `P5-G26` |
| **EP.1 QTE (`block 2061`, `RunQTE_Tab`)** | `qte-engine.js` (`op146`) | **YES** (`uid 18` 문 클릭) | **DEGRADED** — `터치`(192,320)→`성공` 링 동작하나 `block 2014` **`op189 SetEffSprite(88)` 튜토리얼 손가락 연출 완전 누락**, `TalkS` 버튼 잔존, 안내문 끝 마침표 잘림 (`v2c-10-qte-ring.png`, `v2c-11-qte-hit.png`, `v2c-12-post-qte-field.png`) | `PARTIAL`: Tab QTE → `block 2015` 전이만 PASS; 튜토리얼 `set 88` 누락 및 나머지 5종 QTE(`Slide/Timing/Rush/Release/MiniRush`) `NOT-TESTED` | `P5-G11`, `P5-G19`, `P5-G31` |
| **인게임 메뉴 (`GameMenu`), 저장, 스토리, 시스템** | `Form 4, 8, 13, 59` | **YES** (`Pause`) | **WIREFRAME-STUB** — `GameMenu` 박스 겹침·`"CollBut"` 원시명·좌측 목표 공백(`v2d-01-gamemenu.png`), `SaveBut` 주황 마크 겹침(`v2d-02-save-popup.png`), `StoryBut` `"계속하려면 터치하세요."` 오문구(`v2d-06-story-confirm.png`), `SystemMenu` `"HelpBtn"`·확인 팝업 겹침(`v2d-04-sysmenu.png`, `v2d-05-sysmenu-confirm.png`) | `FAIL`: `StoryBut -> 예` 클릭 시 무변화(`block 2003` 잔류 `v2d-07-after-story-yes.png`); `HelpBtn` 무반응 | `P5-G03`, `P5-G10`, `P5-G14`, `P5-G17`, `P5-G21` |
| **인벤토리 (`Form 3`) & 월드맵 (`Form 35`)** | `Form 3` (`cFormInven`), `Form 35` (`GameWorldMapForm`) | **NO** | **NOT-TESTED** (`NOT-WIRED` — UI 진입 경로 차단) | `FAIL`: HUD `itemBut`·`op77` 월드맵 모두 미연결 | `P5-G05`, `P5-G06` |
| **저장 후 브라우저 새로고침 → 이어하기** | `IDB` (`dg.0`, `looppos/1`) + `RBB1` | **YES** | **DEGRADED** — `Form 44` `이어하기` 버튼 활성화됨(`v2c-13-reload-intro.png`) | `FAIL`: `block 2002` 저장 후 `RBB1` 클릭 시 `2000→2003` 재시작으로 튜토리얼 `2002` 유실(`v2c-14-after-rbb1.png`) | `P5-G10` |
| **대형 대화창 / 나레이션 / 선택지 / 목표배너** | `Form 6, 7, 18, 19, 27` | **NO** (`P5-G01`) | **NOT-TESTED** — EP.1 `uid 14` 소프트락 이전 미도달 (코드 감사상 `dialogue.js` 클리핑 공유·`27` 보류 확인) | `NOT-TESTED` (`Form 27`은 `boot.js:5027`서 의도 보류 확인) | `P5-G01`, `P5-G11`, `P5-G14` |
| **아이템·정보 팝업 / 심문 / 추리 / 통찰 / 게임오버 / 스태프롤** | `Form 22, 28, 29, 31, 34, 59, 72` | **NO** (`P5-G01`/후반 챕터) | **NOT-TESTED** — 코드 감사상 `22,28,29,31,34,59`는 와이어프레임 스텁, **`Form 72`는 `TouchSkip` 버튼 스프라이트 미렌더(`boot.js:7499`)** | `NOT-TESTED` (코드상 `Inquiry`/`Insight` 직관 거부, `Form 72` `DEGRADED`) | `P5-G01`, `P5-G09`, `P5-G30` |
| **7종 미니게임 (락픽·직소·스크래치·몽타주·키패드·롤·다이얼)** | `Form 36..42` (`op239..245`) | **NO** (후반 챕터 분포) | **NOT-TESTED** — `36..40,42`는 전용 스프라이트 페인터 구비, **`Form 41`(`RollNumberLock`)은 BG/장식/화살표 스프라이트 미포팅(`roll.js:87` `DEGRADED`)** | `NOT-TESTED` (코드 감사상 `41` 열화 확인) | `P5-G30` |
| **이중 모드 (`strict-original` vs `patched`)** | `boot.js` `patchMode` | **YES** (`?patchMode=strict-original`) | **PARTIAL (Smoke)** — `Form 44`/`TalkS`/`BackLog` 초기 화면은 콘솔/HTTP 오류 0건 기동(`v2-13a-strict-intro.png`, `v2-13b-strict-talks.png`, `v2-13c-strict-backlog.png`) | `PARTIAL (Smoke)`: `ROP5-B01..B22` 회귀 차이(예: >10줄 `B12`, QTE `B16..18`)는 라이브 미검증(`NOT-TESTED`) | `P5-G31` |
| **`Escape` 키 → 셀렉터 복귀** | [index.js](../src/packs/rop5/index.js#L1470-L1494) | **PARTIAL** | **PASS (`Intro` 한정)** — 유휴 `Form 44`에서 셀렉터(`/`) 복귀(`v2-05i-options-escape.png` `Options` 고착 확인) | `FAIL`: `Options`/`RouteMap`/인게임에서는 `Escape` 무반응 | `P5-G17` |
| **모바일 세로 (`412x915`) & 가로 (`844x390`)** | 반응형 캔버스 스케일 | **YES** | **FAIL (`412x915`) / DEGRADED (`844x390`)** — 세로모드에서 캔버스가 `412x274`로 축소되어 상하 640px 흑백 낭비 및 `Options`/`RouteMap` 판독/터치 불량(`v2-14a-mob-portrait-intro.png`, `v2-14b-mob-portrait-routemap.png`, `v2-14c-mob-portrait-options.png`, `v2-14d-mob-portrait-talks.png`, `v2-14e-mob-portrait-field.png`); 가로모드(`585x390`)는 비율 유지되나 데스크톱 UI 결함 노출(`v2-15a-mob-land-intro.png`, `v2-15b-mob-land-routemap.png`) | `PARTIAL`: 가로 스크롤 오버플로 없음(`sw===vw`), DOM 셸 버튼 숨김(`0x0`)으로 음소거 불가 | `P5-G13`, `P5-G23` |

---

## 3. 코드·네이티브 정합성 전수 스캔 (Static & Native Blind-Spot Audit)

### 3.1 76개 Native Form + 7개 미니게임 코드/네이티브 전수 대조표

`node tools/apk-kb/query.mjs --pack 5` 및 [form-map.js](../src/packs/rop5/ui/form-map.js) + `gameui.png/1_0.bin..1_75.bin` 전수 스캔 결과:

| ID (`1_n`) | Native Base Class | Native Driver | `form-map.js` 주장 | Pass-1 실측·코드 판정 |
|---:|---|---|---|---|
| `1` (`1_0`) | `cBaseFormInGame` | `cFormInGame` | `not-wired` | `DEGRADED` — HUD 오버레이만 그려지며 `도구>` 겹침·오연결·필드 팬 부재(`P5-G01,05,18`) |
| `2` (`1_1`) | `cBaseFormTalkS` | `cEventTalkS` | `data-lane` | `DEGRADED` — 대사·클립·세로이음새·버튼 플레이트 오정렬·힌트 잔존(`P5-G11,19`) |
| `3` (`1_2`) | `cBaseFormInven` | `cFormInven` | `not-wired` ("오피코드 없음") | `NOT-WIRED` (**거짓 근거 반증**: `@0x14b864` HUD `itemBut`에서 직접 호출, `P5-G05`) |
| `4` (`1_3`) | `cBaseFormGameMenu` | `cGameInGameMenu` | `mounted` | `WIREFRAME-STUB` — 48/53 HIDDEN 스킵, 박스 겹침, `"CollBut"`, 목표 누락(`P5-G03,14`) |
| `5` (`1_4`) | `cBaseFormCutin` | `-` | `data-only` | `SERVER-ONLY-DEAD` (실제로는 scene sprite 레이어로 컷인 처리, `neverOpenable`) |
| `6` (`1_5`) | `cBaseFormTalkB` | `cEventTalkB` | `data-lane` | `DEGRADED` (공유 `paintRoP5Dialogue` `Math.floor`+`clip` 결함; `NOT-TESTED` live) |
| `7` (`1_6`) | `cBaseFormTalkNa` | `cEventTalkN` | `data-lane` | `DEGRADED` (공유 `paintRoP5Dialogue` 결함; `NOT-TESTED` live) |
| `8` (`1_7`) | `cBaseFormCommonPopup` | `cGameCommonPopup` | `mounted` | `WIREFRAME-STUB` — 저장/스토리 팝업 겹침 및 오문구·스토리 무동작(`P5-G10,21`) |
| `9` (`1_8`) | `cBaseFormBackLog` | `cGameInBackLogMenu` | `mounted` | `DEGRADED` — 스프라이트 크롬 존재하나 문장 끝 `.`/`!` 클리핑(`P5-G11`) |
| `10` (`1_9`) | `cBaseFormUserSave` | `-` | `dead` | `SERVER-ONLY-DEAD` (순수 가상 dead base) |
| `11` (`1_10`) | `cBaseFormE` | `-` | `data-only` | `SERVER-ONLY-DEAD` |
| `12` (`1_11`) | `cBaseFormCollectionMain` | `cGameInCollectionMenu` | `mounted` | `WIREFRAME-STUB` — 탭이 헤더 가림, 원시 패널명(`CategoryTab_*` 등, `P5-G03`) |
| `13` (`1_12`) | `cBaseFormSystemMenu` | `cGameInSystemMenu` | `mounted` | `WIREFRAME-STUB` — 원시 `"HelpBtn"` 무반응, 확인 팝업 겹침(`P5-G03,17,21`) |
| `14` (`1_13`) | `cBaseFormInGameOptionMenu` | `cGameInOptionMenu` | `mounted` | `WIREFRAME-STUB` — 113개 스프라이트 스킵, 원시명, 음량 표기 `40/60/100%` 고정(`P5-G12`) |
| `15` (`1_14`) | `cBaseFormCommonInfo` | `cGameCommonInfoForm` | `data-lane` | `NOT-WIRED` (컬렉션 상세창 미구현) |
| `16` (`1_15`) | `cBaseFormLoadMenu` | `-` | `dead` | `SERVER-ONLY-DEAD` (순수 가상 dead base) |
| `17` (`1_16`) | `cBaseFormK` | `-` | `data-only` | `SERVER-ONLY-DEAD` |
| `18` (`1_17`) | `cBaseFormSelectTwo` | `cFormSelectTwo` | `mounted` | `DEGRADED` (공유 `paintRoP5Dialogue` 클리핑; `NOT-TESTED` live) |
| `19` (`1_18`) | `cBaseFormSelectThree` | `cFormSelectThree` | `mounted` | `DEGRADED` (공유 `paintRoP5Dialogue` 클리핑; `NOT-TESTED` live) |
| `20,21,23` | `cBaseFormN/P/Q` | `-` | `data-only` | `SERVER-ONLY-DEAD` |
| `22` (`1_21`) | `cBaseFormInsight` | `GameEvSpInsight` | `mounted` | `WIREFRAME-STUB` (`paintRoP5RouterStack` + 직관 버튼 거부 `P5-G09`; `NOT-TESTED`) |
| `24` (`1_23`) | `cBaseFormSpriteTest` | `cFormSpriteTest` | `not-wired` | `NOT-WIRED` (네이티브 디버그 폼) |
| `25` (`1_24`) | `cBaseFormCommonEvent` | `cEventCommon` | `data-lane` | `NOT-WIRED` (래퍼 내부 carrier) |
| `26` (`1_25`) | `cBaseFormMapName` | `cFormMapName` | `vm-park` | `DEGRADED` — 실배너 출력되나 `도구 >` 알약과 겹쳐 `"폐"` 가려짐(`P5-G18`) |
| `27` (`1_26`) | `cBaseFormBigGoal` | `cFormBigGoal` | `vm-park` | `NOT-WIRED` — `boot.js:5027`서 `goal` 이벤트 보류 및 1프레임 스킵(`P5-G14`) |
| `28` (`1_27`) | `cBaseFormItemPopup` | `cFormItemPopup` | `mounted` | `WIREFRAME-STUB` — 라우터 `"아이템 획득"` 박스만 출력(`P5-G09`; `NOT-TESTED`) |
| `29` (`1_28`) | `cBaseFormInfoPopup` | `cFormInfoPopup` | `mounted` | `WIREFRAME-STUB` — 라우터 `"정보 획득"` 박스만 출력(`P5-G09`; `NOT-TESTED`) |
| `30,32,33` | `cBaseUIV/S/TitleMenuTemp` | `-` | `data-only` | `SERVER-ONLY-DEAD` |
| `31` (`1_30`) | `cBaseFormInquiry` | `GameEvSpInquiry` | `mounted` | `WIREFRAME-STUB` (`paintRoP5RouterStack` + 직관 거부 `P5-G09`; `NOT-TESTED`) |
| `34` (`1_33`) | `cBaseFormSubs` | `GameEvSpSubs` | `mounted` | `WIREFRAME-STUB` (`paintRoP5RouterStack` 와이어프레임; `NOT-TESTED`) |
| `35` (`1_34`) | `cBaseFormWorldMap` | `GameWorldMapForm` | `not-wired` | `NOT-WIRED` (`script000`서 `op77` 15회 호출, EP.1 `block 2047` 포함 `P5-G06`) |
| `36` (`1_35`) | `cBaseFormMiniGame_LockPick` | `cMiniGame_LockPick` | `mounted` | `REAL-NATIVE` (`CODE-ONLY / NOT-TESTED`: `op239`, Ch.2 `16031` 등; [lockpick.js](../src/packs/rop5/core/minigames/lockpick.js) 전용 페인터) |
| `37` (`1_36`) | `cBaseFormMiniGame_JigsowPuzzle` | `cMiniGame_JigsowPuzzle` | `mounted` | `REAL-NATIVE` (`CODE-ONLY / NOT-TESTED`: `op240`, `27051`/`68012`; [jigsaw.js](../src/packs/rop5/core/minigames/jigsaw.js) + `paintJigsowOverlay`) |
| `38` (`1_37`) | `cBaseFormMiniGame_Scratch` | `cMiniGame_Scratch` | `mounted` | `REAL-NATIVE` (`CODE-ONLY / NOT-TESTED`: `op242`, `27081`/`85099`; [scratch.js](../src/packs/rop5/core/minigames/scratch.js) + `roP5ScratchPlan`) |
| `39` (`1_38`) | `cBaseFormMiniGame_Montage` | `cMiniGame_Montage` | `mounted` | `REAL-NATIVE` (`CODE-ONLY / NOT-TESTED`: `op241`, `27061`/`131003`; [montage.js](../src/packs/rop5/core/minigames/montage.js)) |
| `40` (`1_39`) | `cBaseFormMiniGame_Keypad` | `cMiniGame_Keypad` | `mounted` | `REAL-NATIVE` (`CODE-ONLY / NOT-TESTED`: `op243`, Ch.1 `7023`; [keypad.js](../src/packs/rop5/core/minigames/keypad.js)) |
| `41` (`1_40`) | `cBaseFormMiniGame_RollNumberLock` | `cMiniGame_RollNumberLock` | `mounted` | `DEGRADED` (`op244`, `11094`/`151051`; [roll.js:87](../src/packs/rop5/core/minigames/roll.js#L87) 배경·장식·화살표 스프라이트 미렌더, `P5-G30`, `NOT-TESTED`) |
| `42` (`1_41`) | `cBaseFormMiniGame_DialLock` | `cMiniGame_DialLock` | `mounted` | `REAL-NATIVE` (`CODE-ONLY / NOT-TESTED`: `op245`, `22034`; [dial.js](../src/packs/rop5/core/minigames/dial.js)) |
| `43` (`1_42`) | `cBaseFormMainMenu` | `cGameMainMenuForm` | `mounted` | `WIREFRAME-STUB` — `0/69` 스프라이트 출력, 25노드 무잠금, 버튼 무반응/겹침(`P5-G03,04,17`) |
| `44` (`1_43`) | `cBaseFormIntro` | `cGameMainMenuIntro` | `mounted` | `DEGRADED` — `"위기의 남자"` 암흑화, 눈 이음새, `0%` 박스, 이어하기 스킵(`P5-G10,20`) |
| `45,46,47,70` | `Invitation/AC/AAI/XL` | `-` | `data-only` | `SERVER-ONLY-DEAD` |
| `48` (`1_47`) | `cBaseFormExtraMain` | `cGameExtraMenu_Main` | `server-fed` | `WIREFRAME-STUB` (**거짓 분류 반증**: `@0x135b30`은 로컬 `GameSwitch` 참조 `P5-G07`) |
| `49..52` | `cBaseFormExtra(Ending/Ach/Art/Snd)` | `cGameExtraMenu_*` | `server-fed` | `NOT-WIRED` (로컬 `SET_10/11/13`+MP3+CG 보유에도 미연결 `P5-G07`) |
| `53,54` | `cBaseFormTitle_B`, `_S` | `cFormTitle_B`, `_S` | `data-lane` | `NOT-WIRED` (`index.js:814` 부팅 우회로 진입 불가 `P5-G02`) |
| `55..58` | `cBaseFormCollection(Intro/Char/Other/Common)` | `cGameInCollectionMenu_*` | `data-lane` | `NOT-WIRED` (`Form 12` 와이어프레임이 대체) |
| `59` (`1_58`) | `cBaseFormSmallPopup` | `cGameSmallPopupForm` | `mounted` | `WIREFRAME-STUB` — 옵션 초기화/시스템 메뉴/게임오버 확인 팝업 겹침(`P5-G21`) |
| `60,61,65,68,69,71,73..76` | `MissionAccept/PointShop/PostBox/Provision/Gacha/DailyReward/VoiceDL/FreeCash/PayChoice/ProvisionNew` | 각 온라인 드라이버 | `server-fed` | `SERVER-ONLY-DEAD` (`65 PostBox`는 RouteMap `GiftBoxBtn`과 미연결) |
| `62,63,64,66,67` | `ShopMain/InvitationMenu/Friend/ProfileMenu/Boasting` | 각 온라인 드라이버 | `server-fed` | `WIREFRAME-STUB` (`offlineForm: true` `pnlCard` 출력; `66/67`은 UI 진입점 없음 `P5-G24`) |
| `72` (`1_71`) | `cBaseFormStaffroll` | `cFormStaffroll` | `painter` | `DEGRADED` (`op196`, `chunk 175`; [staff.js](../src/packs/rop5/render/staff.js) `SET_38` 스크롤은 구현됐으나 [boot.js:7499](../src/packs/rop5/host/boot.js#L7499) `TouchSkip` 버튼 스프라이트 미렌더, `P5-G30`, `NOT-TESTED`) |

### 3.2 정적 패턴 스캔 (스텁 / 와이어프레임 / HIDDEN / 비동기 레이스 / 디버그 박스)

- `rg -n` 전수 스캔(`src/packs/rop5/**`, 197건):
  1. **`strokeRect` / `fillRect` 스탠드인**: [form-paint.js](../src/packs/rop5/render/form-paint.js#L456-L542) (`paintFrameButtons`, `#090d16` 암막), [field.js](../src/packs/rop5/render/field.js#L676-L693) (`debugClues`/`debugTriggers` 디버그 `strokeRect`), [minigame.js](../src/packs/rop5/core/minigames/minigame.js#L715) (QTE dim), [scene.js](../src/packs/rop5/render/scene.js#L990-L1153) (fade/timeup rect), [staff.js](../src/packs/rop5/render/staff.js#L254) (검정 배경).
  2. **`HIDDEN(0x8000)` 전량 스킵**: [form-paint.js](../src/packs/rop5/render/form-paint.js#L284)의 `if ((control.idWord & ROP5_ID_HIDDEN) !== 0) return;`이 런타임 `Show()`로 활성화되는 모든 메뉴/팝업 스프라이트를 그려내지 않음.
  3. **`offlineForm` / 거부(`refusal`)**: [router.js](../src/packs/rop5/ui/router.js#L217-L258)의 `extra/shop/invitation/friend/boasting/profile`; [hud.js](../src/packs/rop5/ui/hud.js#L293) (`observe-req-0x13`); [inquiry.js](../src/packs/rop5/ui/inquiry.js#L736), [L1669](../src/packs/rop5/ui/inquiry.js#L1669) (`intuition` 거부); [gameover.js](../src/packs/rop5/ui/gameover.js#L70) (`retry-charge-pending` 거부).
  4. **비동기 로드 레이스 & 1프레임 스킵**: [boot.js](../src/packs/rop5/host/boot.js#L2679-L2688) (`cutData === null` → `done=true` 레이스), [boot.js](../src/packs/rop5/host/boot.js#L5720-L5723) (`printbox` 즉시 해제), [boot.js](../src/packs/rop5/host/boot.js#L5904-L5906) (`mono` 즉시 해제), [boot.js](../src/packs/rop5/host/boot.js#L5017-L5029) (`camera`/`goal` 보류).
  5. **오디오/세이브/모바일/입력**: BGM `<audio id="rop5-bgm">`(`hc04d16.mp3`, `volume=0.4`) 및 UI SFX(`mba3a4c06.mp3`) 실동작 확인. 단 DOM 셸 음소거 버튼(`소리 켜짐`)이 `0x0` 숨김 상태이며 `Options` 사운드 표기는 `40%/60%/100%`에 고정됨(`P5-G12,23`). IndexedDB 저장(`dg.0`, `looppos/1`) 후 새로고침 복원은 동작하나 `RBB1`(`이어하기`)이 `block 2002` 대신 `2000→2003`으로 진입함(`P5-G10`).

---

## 4. 결함 상세 목록 (Defect Register)

### `[V2-CONFIRMED]` `P5-G01`: EP.1 필드 카메라(`op90`) 보류 및 드래그 팬 미구현으로 인한 진행 불가 소프트락 (`block 2002`)
- **Severity**: P0 | **Category**: Field Camera / Gameplay Blocker | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  1. `http://127.0.0.1:4180/?game=5` 접속 후 `시작하기` 클릭, 오프닝 대사를 진행해 EP.1 현장(`폐쇄된 공사장`, `block 2002`) 진입.
  2. 안내문 `"열린 문을 터치해 문을 닫아 보세요."`가 뜨지만 화면(`0..960`) 내에는 닫힌 철문(`uid 18`)과 공구함(`uid 19`)만 보이고 열린 문(`uid 14`)이 보이지 않음.
  3. 화면 빈 곳을 좌우로 드래그(`(700,320)→(150,320)`)해도 카메라가 이동하지 않음(`v2c-05`). Pass-2에서 `uid 18`→QTE(`2010→2011→2014→2061`) 실조작 클리어 후 `2015`까지 전진했으나 좌측 문만 닫히며, `uid 14` 및 나머지 우측 오브젝트 접근·진행은 영구 차단됨.
- **Screenshot Visual Observation**: `08-field-t0.png`, Pass-2 `v2c-01-field-2002-t0.png`, `v2c-05-after-drag.png`, `v2c-12-post-qte-field.png` 모두 좌측 끝(`x=0..960`)에 고착되어 `x=989..1506` 영역이 노출되지 않음.
- **Root Cause**:
  - `slm.png/1_0.bin`(`1536x768`)에서 열린 문 트리거 `uid 14`(`event 130` → `2130`)는 **`x=1183, y=237, w=256, h=289`**(그 외 `uid 9,13,22,25,26,31`도 `x=989..1506`)에 위치하며, `block 2002` 스크립트가 `op89`/`op90`/`op91`로 카메라를 이동시킴.
  - 그러나 [boot.js](../src/packs/rop5/host/boot.js#L5017-L5029)가 `case 'camera': withheld.push(...)`로 모든 `op90/91` 카메라 명령을 무조건 보류(`withheld: camera op 90/91` 실측)하며, [boot.js](../src/packs/rop5/host/boot.js#L7695-L7778)의 포인터 입력(`moved`)에도 `fieldView.camera` 드래그 패닝 로직이 전혀 구현되어 있지 않음(네이티브 `cflCameraCtrl::SetZoom` `@0x194588`, `cflSlmField::Draw` `@0x194788`).
- **Canonical Structural Fix Blueprint**:
  1. [boot.js](../src/packs/rop5/host/boot.js#L5017-L5029)에서 `fieldView`가 마운트된 경우 `op89/90/91` 카메라·포커스 이벤트를 [field.js](../src/packs/rop5/render/field.js#L380) `createRoP5FieldCamera`에 직접 연결하여 보간 이동·줌을 실행한다.
  2. `phase === 'done' && fieldView && !modal` 상태에서 포인터 드래그(`press → moved > threshold`) 시 트리거 오발사 없이 `fieldView.camera`를 `(fieldW-viewW, fieldH-viewH)` 범위 내로 패닝한다.

---

### `[V2-CONFIRMED]` `P5-G02`: 부팅 타이틀 화면(`Form 53/54`) 완전 우회 및 라우트맵→인트로 복귀 경로 단절
- **Severity**: P0 | **Category**: Boot Flow / Navigation | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  1. `http://127.0.0.1:4180/?game=5` 접속 시 타이틀 로고/게스트 로그인 타이틀 화면 없이 즉시 `Form 44`(1부 1편 인트로)가 표시됨.
  2. `Form 44` 우상단 `X` 클릭으로 `Form 43`(라우트맵) 진입 후에는 인트로 화면으로 되돌아갈 닫기/뒤로 버튼이 존재하지 않음.
- **Screenshot Visual Observation**: Pass-2 `v2-01-boot-intro.png`에서 부팅 직후 곧바로 `1부 1편` 인트로(`rop5Form: 44`)가 노출되며, `v2-02-routemap.png`에서 `Form 44`로 되돌아갈 닫기/뒤로 버튼 없이 `Form 43`에 고립됨.
- **Root Cause**:
  - [index.js](../src/packs/rop5/index.js#L814)가 `cGameTitleState::Initialize @0x178926`(`ShowForm<cFormTitle_B>` `@0x1787cc`, `1_52.bin`/`1_53.bin`, 스프라이트 `776/777`) 대신 `boot.enterIntro()`를 직접 호출함.
  - [screens.js](../src/packs/rop5/ui/screens.js)의 `ROUTE_WIRING`에도 인트로 복귀 컨트롤이 없음.
- **Canonical Structural Fix Blueprint**:
  1. `title-paint.js` 및 `boot.js`에 `Form 53/54`(`cFormTitle_B`/`S`) 상태 머신을 단일 정규 부팅 진입점으로 마운트하고, 오프라인 터치/게스트 시작 후 `Form 44` 또는 `Form 43`으로 전이시킨다.

---

### `[V2-CONFIRMED]` `P5-G03`: 라우터 전 메뉴/서브화면 `HIDDEN(0x8000)` 스프라이트 전량 스킵 및 와이어프레임 대체 (`Form 4, 8, 12, 13, 14, 43, 59`)
- **Severity**: P1 | **Category**: UI Rendering / Sprite Parity | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  - `Form 44` `X` → 라우트맵(`Form 43`), `OptionBtn`(`Form 14`), `CollectionBtn`(`Form 12`), 인게임 `Pause`(`Form 4`), `SystemBut`(`Form 13`) 진입 시 게임 내 아트워크 대신 짙은 남색 암막 위 흰 테두리 사각형과 영문 내부 심볼명이 표시됨.
- **Screenshot Visual Observation**:
  - `RouteMap`(`v2-02-routemap.png`): `FilmBuyBtn`이 `"회색도시 — 챕터 선택"` 가림, `ReflashBtn`이 `RouteNode#12/#20`과 충돌, 하단 알약 스프라이트만 비침.
  - `Options`(`v2-05a-options-gameplay.png`): `GamePlay_Line1_LBtn`, `Touch_LogoutBtn`, `SoundBtnA` 원시 심볼명 노출.
  - `Collection`(`v2-04a-collection-tab0.png`): `CategoryTab_0..3`이 헤더 `"컬렉션"` 가림, `CollectionItem_0..4`·`CollectionCancel` 원시명.
  - `GameMenu`/`SystemMenu`(`v2d-01-gamemenu.png`, `v2d-04-sysmenu.png`): 흰 테두리 박스 + `"CollBut"`, `"HelpBtn"` 원시명 노출.
- **Root Cause**:
  - [form-paint.js](../src/packs/rop5/render/form-paint.js#L284) `collectVisibleFormSprites`가 `idWord & ROP5_ID_HIDDEN (0x8000)`을 무조건 제외(`RouteMap` 0/69, `Options` 0/113)하고, [form-paint.js](../src/packs/rop5/render/form-paint.js#L409-L542) `paintRoP5RouterStack`이 `#090d16` 0.72/0.92 암막 + `paintFrameButtons` (`fillRect`+`strokeRect`+`row.label ?? row.panel`)로 전체 폼을 덮어버림. 또한 `form-paint.js:336` `panel.startsWith('node-')`도 `screens.js:787` `RouteNode#`과 불일치.
- **Canonical Structural Fix Blueprint**:
  - 각 폼 드라이버(`cGameMainMenuForm`, `cGameInOptionMenu`, `cGameInCollectionMenu`, `cGameInGameMenu`, `cGameInSystemMenu`, `cGameCommonPopup`)의 네이티브 visibility override(비트15 해제 테이블)와 동적 텍스트 슬롯(`SET_39`, `SET_32`)을 모델링해 `paintRoP5RouterStack`이 `1_<id>.bin` 실제 폼 스프라이트/텍스트를 렌더하도록 교체하고 `paintFrameButtons` 와이어프레임을 제거한다.

---

### `[V2-CONFIRMED]` `P5-G04`: 라우트맵(`Form 43`) 전 25개 챕터/서브/엑스트라 무잠금 개방 및 인트로(`Form 44`) 생략
- **Severity**: P1 | **Category**: Progression Gating / Route Map | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  - 0% 클리어 신규 상태에서 `Form 43` 라우트맵의 `RouteNode#1`(EP.2) 클릭 시 잠금 안내나 `Form 44` 인트로 없이 즉시 EP.2(`block 17002`)가 시작됨.
- **Screenshot Visual Observation**: Pass-2 `v2-06-routenode1-ep2.png`에서 EP.2 골목길 장면 및 파란 반투명 실루엣 캐릭터 3인이 즉시 출력됨(`rop5PlayBlock: 17002`, `"천에 덮인 시신에서 눈을 돌렸다."`).
- **Root Cause**:
  - 네이티브 `RouteMap::Init @0x15dcb4`는 `GetChapterOpen @0x11febc`를 검사하고 [net.js](../src/packs/rop5/core/net.js#L240) `chapterStatus`도 초기 `[1, 0, ..., 0]`(0번 챕터만 해금)으로 정의하나, [index.js](../src/packs/rop5/index.js#L240-L243)가 [screens.js](../src/packs/rop5/ui/screens.js#L429-L443) `offlineFreshProgress`를 호출해 `open = [0..24]` 전 챕터를 강제 해금함. 또한 `boot.js`가 `MainMenuIntro::CreateForm(row) @0x160082` 대신 `cross:1->new-game`으로 직행함.
- **Canonical Structural Fix Blueprint**:
  - 네이티브 `RouteMap::Init @0x15db98`의 `SET_32`+클리어/구매/스위치 플래그 게이트(`hostProfile.chapterStatus` 연계)를 복원하고, 메인/서브/엑스트라 노드 탭 시 `Form 44` (`introStartUp(node)`)를 거쳐 진입하도록 연결한다.

---

### `[V2-CONFIRMED]` `P5-G05`: 인벤토리(`Form 3` `cFormInven`) `not-wired` 오판 및 HUD `도구 >`(`itemBut`) 오연결/클릭 누락
- **Severity**: P1 | **Category**: Core Gameplay / HUD | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  1. EP.1 현장(`block 2002`) 좌상단 `도구 >` 알약(`x=80, y=35`)을 클릭해도 인벤토리가 열리지 않고 바닥 필드 트리거 `uid 24`(`event 230` → `block 2004`)가 발동됨.
  2. 코드상 `itemBut`이 활성 경로를 타더라도 인벤토리가 아닌 `GameMenu`(`Form 4`)로 연결되어 있음.
- **Screenshot Visual Observation**: Pass-2 `v2c-03-after-itembut.png`에서 `도구 >` 클릭 후 인벤토리 대신 `block 2004` 대사창(`"서두르자..."`)이 실행됨.
- **Root Cause**:
  - [form-map.js](../src/packs/rop5/ui/form-map.js#L229)가 `"NO reachable opcode fires it"`라며 `Form 3`를 `'not-wired'`로 단정했으나, 네이티브 디스어셈블리 결과 `_pnlItemBut__OnKeypress @0x14b82c..@0x14b8b2` → `CloseThisForm(3) @0x14b584..0x14b5c0` → `LoadState(3) @0x150d0c..0x150d1a` → `cFormInven @0x153090`로 HUD에서 직접 열린다(Small/Big UI 모두 `@0x18135a` 경로로 `Form 3` 처리 — 포트 [hud.js](../src/packs/rop5/ui/hud.js#L223)의 `'no-item @0x14b838'` 차단은 네이티브 근거 없는 오독).
  - 포트 [boot.js](../src/packs/rop5/host/boot.js#L2920-L2925)는 `case 'itemBut': ctx.openMenu('itembut')`으로 `gameMenu`를 잘못 연결했고, [hud.js](../src/packs/rop5/ui/hud.js#L223) `itemBut` 역시 `itemActive === false` 시 터치를 차단해 바닥 필드 클릭(`uid 24`)으로 통과시킴.
- **Canonical Structural Fix Blueprint**:
  - `1_2.bin`(`cBaseFormInven`)과 `cFormInven @0x152b84..@0x153cf4`의 슬롯 이동/선택/`SetUseButtonShow`/`PassChar` 상태 머신을 단일 인벤토리 화면으로 구현하고, `roP5DispatchHudRelease` `itemBut`을 `Form 3` 열기로 교정한다.

---

### `[V2-CONFIRMED]` `P5-G06`: 월드맵(`Form 35` `GameWorldMapForm`) 미연결 (`op77` 15회 호출, EP.1 `block 2047` 포함)
- **Severity**: P1 | **Category**: Progression / Missing Form | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  - `corpus.json` 및 `script000` 전수 스캔 결과 `op77 SetWorldMap`이 EP.1 `block 2047`을 비롯해 총 **`15`회** 호출되나, 포트의 `Form 35`가 미연결되어 월드맵 이동 UI를 조작할 수 없음.
- **Screenshot Visual Observation**: `NOT-TESTED` live (`P5-G01` 및 미연결로 도달 불가).
- **Root Cause**:
  - [form-map.js](../src/packs/rop5/ui/form-map.js#L250)가 `Form 35`를 `'not-wired'`로 분류하고 [boot.js](../src/packs/rop5/host/boot.js)에 `GameWorldMapForm`(`1_34.bin`, `SET_14` stride `0x34`, `SetLoadMapForWorldMap @0x150e58`)의 화면 컨트롤러·페인터가 구현되지 않음.
- **Canonical Structural Fix Blueprint**:
  - `SET_14` 위치/맵 ID 테이블과 `1_34.bin` 스프라이트/핀/스크롤을 파싱하는 `GameWorldMapForm` 모듈을 구현해 `op77` 대기(`worldmap`) 시 라우터/씬 위에 마운트하고 선택 시 `SetLoadMapForWorldMap(mapNo, sec)`을 실행한다.

---

### `[V2-CONFIRMED]` `P5-G07`: 엑스트라 메뉴(`Form 48..52`)가 로컬 자산·스위치 기반임에도 `offlineForm`으로 전면 봉쇄됨
- **Severity**: P1 | **Category**: Unnecessary Stub / Feature Loss | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  - 라우트맵 좌하단 `엑스트라` 클릭 시 엔딩/도전과제/아트워크/사운드트랙 4개 서브메뉴 대신 `"offline-extra-menu"` 문구가 적힌 빈 `pnlCard` 박스가 뜨고 `49..52` 진입 불가.
- **Screenshot Visual Observation**: Pass-2 `v2-03-extra.png`에서 배경의 4개 알약 버튼 위에 거대한 `pnlCard` 와이어프레임이 겹쳐 `엑스트라` 제목과 `"offline-extra-menu"` 문구를 가림.
- **Root Cause**:
  - Pass-2 ARM32 검증: `cGameExtraMenu_Main::__GetExtraTypeCount @0x135b30`는 로컬 `GameSwitch::GetSwitchExtra @0x11ae6c`를 조회하고 `OnSpriteEnd_BG @0x136d58..0x136dda`에서 `Form 49..52`로 로컬 분기하며, `NetCB_ExtraMenu @0x134e94`(`req 0x2b/0x2c`)는 카카오/서브 동기화 보조 용도임. `SET_10`/`SET_11`/`SET_13`·`4,177` MP3·`1_47..51.bin` 전량도 `public/assets5/`에 스테이징되어 있음.
  - 그럼에도 [form-map.js](../src/packs/rop5/ui/form-map.js)가 `48..52`를 `'server-fed'`로, [router.js](../src/packs/rop5/ui/router.js)가 `offlineForm: true` 스텁으로 봉쇄함.
- **Canonical Structural Fix Blueprint**:
  - `Form 48`의 `offlineForm` 스텁을 제거하고 `GameSwitch` 스위치 + `SET_10/11/13`·`SET_32` + `audio` 플레이어를 연동한 `Form 48..52`(`ExtraMain`, `Ending`, `Achievement`, `Artwork`, `Sound`)를 정상 구현한다.

---

### `[V2-CONFIRMED]` `P5-G08`: 오프닝 `block 126002` ~10초 칠흑 정지 (`op189` 비동기 레이스 + `op74` 1프레임 스킵)
- **Severity**: P1 | **Category**: Opening Regression / Async Race | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  - `시작하기` 클릭 후 EP.1 첫 대사 출력 전까지 약 **10초간** 완전 검은 화면만 유지되며, 초반 로고/경고문(`"본 게임의 내용은 픽션입니다."`)이 전혀 보이지 않음.
- **Screenshot Visual Observation**: Pass-2 `v2-07a-open-600ms.png`(`4,710 B`) 및 `v2-07b-open-5000ms.png`(`4,710 B`)에서 캔버스 전 영역 `RGB(0,0,0)` 재현 확인.
- **Root Cause**:
  1. [boot.js](../src/packs/rop5/host/boot.js#L2666-L2688) `roP5StepOneEffSlot`에서 `mount.cutData(s.setNo, s.motNo)`가 비동기 로딩 중 `null`을 반환할 때 `else if (s.loop === 0) { done = true; }` 분기로 즉시 종료 처리해 `block 126002`의 `op189(155, ...)`·`op189(5, ...)` 오프닝 연출 슬롯이 1프레임 만에 사망함.
  2. `resolveParks`가 `mono` 대기를 1프레임 만에 `session.resolveMonoFade()`로 강제 해제해 `op74 SetMonoOnceFade2`(`"본 게임의 내용은 픽션입니다."`) 페이드 인/아웃이 생략되고 후속 `op125`/`op126` 딜레이만 남아 칠흑 정지가 발생함.
- **Canonical Structural Fix Blueprint**:
  1. `roP5StepOneEffSlot`이 `cutData === null`을 pending 상태로 유지하고(`done=false`), 에셋 로드 완료(또는 fetch 확정 실패) 후 프레임을 진행하도록 수정한다.
  2. `resolveParks`에서 `mono` 대기를 1프레임 강제 해제하지 말고 `scene.js`의 `mono` 페이드·유지 타이머 종료 시 해제한다.

---

### `[V2-CONFIRMED]` `P5-G09`: 조사 UI(`Inquiry`/`Subs`/`Insight`) 및 획득 팝업(`Form 28/29`) 와이어프레임 스텁 및 직관 기능 거부
- **Severity**: P1 | **Category**: Investigation UI / Stub Rendering | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  - 코드 감사상 아이템/정보 획득(`op109..113`), 심문(`op150..154`), 추리(`op158..162`), 통찰(`op163..164`) 진입 시 모두 `router.vmOpen`을 통해 열림. (`NOT-TESTED` live — `P5-G01` 및 중후반 챕터 분포).
- **Screenshot Visual Observation**: `NOT-TESTED` live (코드 경로 검증됨).
- **Root Cause**:
  - [form-paint.js](../src/packs/rop5/render/form-paint.js#L409-L542) `paintRoP5RouterStack`이 `popupItem`(`28`), `popupInfo`(`29`), `inquiry`(`31`), `subs`(`34`), `insight`(`22`) 전부에 전용 아트워크(아이템 아이콘/설명 카드/피의자 초상/HP 게이지/키워드 컬럼)를 전혀 그리지 않고 `#090d16` 암막 + `strokeRect` 와이어프레임 버튼만 출력함.
  - 또한 [inquiry.js](../src/packs/rop5/ui/inquiry.js#L736), [L1669](../src/packs/rop5/ui/inquiry.js#L1669)가 심문/통찰의 `pnlIntuBut` 클릭 시 `rop5-inquiry-intuition-server-fed` / `rop5-insight-netlane-refused` 거부로 차단함.
- **Canonical Structural Fix Blueprint**:
  - `1_27.bin`, `1_28.bin`, `1_30.bin`, `1_33.bin`, `1_21.bin` 스프라이트·텍스트·게이지 레이어를 전용 폼 렌더러로 구현하고, 오프라인 직관(Intuition) 힌트 정책을 별도 명확한 UI 피드백 또는 로컬 힌트로 정식화한다.

---

### `[V2-CONFIRMED]` `P5-G10`: 저장/재시작 후 `이어하기`(`RBB1`) 씬 유실 및 `GameMenu -> 스토리` 확인창·동작 파손
- **Severity**: P1 | **Category**: Save / Resume / Menu Logic | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  1. EP.1 `block 2002`(`열린 문을 터치해...`)에서 `Pause → 저장하기` 후 브라우저 새로고침, 인트로 `이어하기`(`RBB1`) 클릭 시 `block 2002` 대신 `block 2000 → 2003`으로 진입해 튜토리얼 안내가 사라짐.
  2. `GameMenu → 스토리(StoryBut)` 클릭 시 확인 문구 대신 `"계속하려면 터치하세요."`가 뜨며 `예` 클릭 시 챕터 시작 복귀나 체크포인트 로드 전환 없이 `block 2003`(`v2d-07`)으로 진행/고착됨.
- **Screenshot Visual Observation**: Pass-2 `v2c-13-reload-intro.png`, `v2c-14-after-rbb1.png`에서 `2002` 대사 대신 `block 2003`으로 건너뜀; `v2d-06-story-confirm.png`에서 `"계속하려면 터치하세요."` + `"알림"` 겹침; `v2d-07-after-story-yes.png`에서 `예` 클릭 후 `block 2003` 정지.
- **Root Cause**:
  1. `block 2002`가 끝부분에서 `sw[1]=1, sw[8]=1`을 설정하고 `op119` 오토세이브를 수행한 뒤, 수동 `SaveBut` 저장 데이터를 `continueChapter`([boot.js](../src/packs/rop5/host/boot.js#L8565-L8588))가 불러오면 `runMapFirstExec()`([boot.js](../src/packs/rop5/host/boot.js#L8452-L8462))가 `looppos.block(2002)` 포백으로 가지 않고 `band(2000)`의 `block 2000`을 재실행해 `block 2003`으로 분기함.
  2. `StoryBut`은 네이티브상 `EventProc_LoadingBtn @0x149f98`(`LoadDataType(1,0)` 체크포인트 로드)임에도 [form-paint.js](../src/packs/rop5/render/form-paint.js#L106)가 `"스토리"`로 라벨링하고, `CommonPopup` type 9가 `SET_39` 확인 문구 대신 기본 문자열 `"계속하려면 터치하세요."`를 출력하며, `예` 실행 시 동일 `block 2000→2003`을 타서 플레이어 입장에선 체크포인트 복원이 무의미해짐.
- **Canonical Structural Fix Blueprint**:
  - `continueChapter`가 유효한 `roomofprey5.looppos/1`의 동일 챕터 저장 블록을 우선 복원할지(또는 미완수 `2002` 상태를 분기 재진입할지) 일관되게 정리하고, `CommonPopup` type 9의 `SET_39` 텍스트 매핑과 `StoryBut`의 실제 기능(`로드` vs `챕터 재시작`)을 네이티브와 일치시킨다.

---

### `[V2-CONFIRMED]` `P5-G11`: 대사·백로그·현장 힌트·QTE 안내문 끝 문장부호(`!` / `.`) 및 우측 글리프 클리핑
- **Severity**: P1 | **Category**: Text Layout / Canvas Clipping | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  - 오프닝 대사, 백로그(`지난글`), 필드 튜토리얼(`열린 문을 터치해 문을 닫아 보세요.`), QTE 안내문(`지시에 맞는 터치를 진행하면 성공합니다.`) 등 거의 모든 문장 끝의 `!`, `.` 또는 마지막 글자가 잘려서 출력됨.
- **Screenshot Visual Observation**:
  - Pass-2 `v2b-00a-talk-start.png`, `v2b-02b-backlog-many.png`, `v2c-01-field-2002-t0.png`(`"열린 문을 터치해 문을 닫아 보세요"` 마침표 잘림), `v2c-10-qte-ring.png`(`"지시에 맞는 터치를 진행하면 성공합니다"` 마침표 잘림) 전량 재현 확인.
- **Root Cause**:
  - [boot.js](../src/packs/rop5/host/boot.js#L2586-L2595) `makeRoP5ByteMeasure`가 `Math.floor(ctx2d.measureText(...).width)`로 소수점 폭을 절삭하고 `bold` 가중치를 반영하지 않아 `ln.width`가 실제 렌더 폭보다 과소 산정됨. 이어 [dialogue.js](../src/packs/rop5/ui/dialogue.js#L1248-L1250) `paintRoP5Dialogue`가 `ctx.rect(x, y, w, pitch); ctx.clip()`으로 **정확히 과소 산정된 `w`까지만 클리핑**(`stroke` 두께·커닝 여유 `0px`)하여 끝 문장부호/글리프가 잘림.
- **Canonical Structural Fix Blueprint**:
  - `makeRoP5ByteMeasure`는 실제 스타일(`bold` 포함)을 반영하고 `Math.ceil` 또는 `advW` 기반 여유폭을 계산하며, `paintRoP5Dialogue`는 줄 진행 클리핑(`revealed` 영역) 시 타자기 진행 중 마지막 줄에만 `ceil(w) + strokePad` 여유를 부여하고 완료 줄에는 수평 하드 클립을 적용하지 않는다.

---

### `[V2-CONFIRMED]` `P5-G12`: 환경 설정 사운드 탭 음량 표기 `BGM 40% | 효과음 60% | 음성 100%` 영구 고정 버그
- **Severity**: P1 | **Category**: Options UI State Sync | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  - `라우트맵 → 환경 설정 → SoundBtnA` 진입 후 `Sound_Line1_RBtn`을 여러 번 눌러 BGM 음량을 높여도 화면 상단 텍스트가 계속 `BGM 40% | 효과음 60% | 음성 100%`로 변하지 않음.
- **Screenshot Visual Observation**: Pass-2 `v2-05e-options-sound.png` 및 `Sound_Line1_RBtn` 클릭 후 `v2-05f-options-sound-up.png`가 **완전 동일 바이트(`59,654 B`)** 로 출력됨.
- **Root Cause**:
  - [form-paint.js](../src/packs/rop5/render/form-paint.js#L373-L377) `optionFrameBodyText`가 `opt.vol?.bg` / `opt.vol?.eff` / `opt.vol?.voice` 대신 존재하지 않는 `opt.bg` / `opt.eff` / `opt.voice`를 읽어 `?? 40`, `?? 60`, `?? 100` 기본값으로 fallback됨.
- **Canonical Structural Fix Blueprint**:
  - `optionFrameBodyText`를 `opt.vol` 스키마(`opt.vol.bg`, `opt.vol.eff`, `opt.vol.voice`, `opt.vib`)에 맞게 직접 읽도록 수정(궁극적으로는 `P5-G03`과 함께 `Form 14` 실게이지/스프라이트 렌더로 통합).

---

### `[V2-CONFIRMED]` `P5-G13`: 모바일 세로 화면(`412x915`) 반응형 미지원으로 인한 극소형 화면 및 조작 불능
- **Severity**: P1 | **Category**: Responsive / Mobile Layout | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  - `412x915` 모바일 세로 뷰포트에서 `http://127.0.0.1:4180/?game=5` 실행 시 `960x640` 캔버스가 중앙 `412x274` 영역에만 축소 배치되고 상하 640px(`70%`)이 검은 여백으로 남음(`scrollW: 412 === innerW: 412`, `top: 320.17`).
- **Screenshot Visual Observation**: Pass-2 `v2-14a-mob-portrait-intro.png`, `v2-14b-mob-portrait-routemap.png`, `v2-14d-mob-portrait-talks.png`, `v2-14e-mob-portrait-field.png`에서 `RouteNode#`·`TalkS`·필드 오브젝트가 극소형화됨; `844x390` 가로 뷰포트(`v2-15a-mob-land-intro.png`, `v2-15b-mob-land-routemap.png`)는 `585x390`(`left: 129.5`, `scrollW: 844 === innerW: 844`)으로 가로 넘침은 없으나 와이어프레임이 그대로 축소됨.
- **Root Cause**:
  - 네이티브가 `960x640` 가로 전용이라 `index.js`가 단순 균등 축소(`cr: 412x274`)만 수행하고, 세로 모드 회전 유도 오버레이나 하단 전용 가상 컨트롤/대사 확대 패드를 제공하지 않음.
- **Canonical Structural Fix Blueprint**:
  - 모바일 세로(`aspect < 1`) 진입 시 가로 화면 권장 안내/회전 배너 또는 하단 검은 여백 영역에 대사 확대 뷰·조작 패드를 배치하는 반응형 셸 레이아웃을 추가한다.

---

### `[V2-CONFIRMED]` `P5-G14`: 목표 배너(`Form 27` `op237`) 무조건 보류 및 `GameMenu` 현재 위치·목표 텍스트 실종
- **Severity**: P1 | **Category**: Goal UI / Event Suppression | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  - EP.1 `block 2003` 등에서 `op235/236/237/238` 목표 명령이 실행되나 `withheld: goal op 237`로 보류되어 대형 목표 배너(`Form 27`)가 뜨지 않으며, `GameMenu` 상단/좌측에 표시되어야 할 현재 위치 및 목표 문구가 비어 있음.
- **Screenshot Visual Observation**: Pass-2 `v2d-01-gamemenu.png`에서 `게임 메뉴` 좌측 영역이 완전히 빈 어두운 공간으로 출력됨.
- **Root Cause**:
  - [boot.js](../src/packs/rop5/host/boot.js#L5027-L5029)가 `case 'goal'`을 무조건 `withheld` 처리하고, [boot.js](../src/packs/rop5/host/boot.js#L5844-L5845)가 `bigoal` 대기를 1프레임 만에 자동 해소하며, [boot.js](../src/packs/rop5/host/boot.js#L4032) `startBigGoalIdx`가 빈 함수 `() => {}`여서 `CurBigGoalIdx`가 계속 `-1`로 남음.
- **Canonical Structural Fix Blueprint**:
  - `SET_21`/`GOAL` 테이블에서 목표 문자열·장소명을 조회해 `Form 27`(`cBaseFormBigGoal`) 배너를 실제 출력하고 `CurBigGoalIdx`를 저장·전달해 `GameMenu`에 표시한다.

---

### `[V2-RECLASSIFIED]` `P5-G15`: `quickScroll` (`op170(3)`) ARM32 `8`프레임 고정 오독(`total=200`) 및 정적 `SPRITE 206` 가로 단절(`y~170`)
- **Severity**: P1 | **Category**: BGEffect Timing & Rendering | **Status**: `[V2-RECLASSIFIED]`
- **Symptom & Pure Player Repro**:
  - EP.1 `block 2002` 도착 후 약 **6.6초간**(`quickScroll` `total=200` 만료 전) 공사장 펜스 바로 아래 `y~170`부터 화면 하단까지 어두운 줄무늬 판(`SPRITE 206`, `imgSet 208`)이 정지 상태로 배경·투광등·철제문을 가로질러 덮음. `7s` 경과(`v2c-02`) 후 만료되면 정상 배경이 드러남.
- **Screenshot Visual Observation**: Pass-2 `v2b-04-after-observe.png`, `v2b-05-after-drag.png`, `v2c-01-field-2002-t0.png` 모두 `y=170` 수평 경계선 아래가 검은/회색 단절 줄무늬로 덮임; 만료 후 `v2c-02-field-2002-t7s.png`에서는 단절선 소멸 및 투광등 2기 정상 노출.
- **Root Cause (Pass-2 Reclassified via ARM32)**:
  - Pass-1은 블렌드/투명 채널 문제로만 추정했으나, Pass-2 ARM32 역어셈블 결과 네이티브 `PlayEffect_QuickScroll @0x116450`은 지속 프레임을 `[r2, #0x1a] = 8`프레임(`@0x11647a`)으로 하드코딩하며 스크립트 인자는 `[r2, #0x16] = xSpeed`, `[r2, #0x18] = ySpeed`임.
  - 반면 포트 [field.js](../src/packs/rop5/render/field.js#L2207-L2211)는 `args[1]`(`xSpeed=200`)을 `total = Math.max(1, (args[1] ?? 30) | 0)` 지속 프레임(`200`프레임 ≈ 6.6초)으로 오독해 25배 길게 유지하고, `planRoP5BgEffectOps`도 `SPRITE 206`(`imageSet 208`, `dy=-150 → y=170`)을 `speed` 이동·알파 페이드 없이 3분할 정지 타일로 덮어 영구 단절선처럼 노출시킴.
- **Canonical Structural Fix Blueprint**:
  - `applyRoP5BgEffectEvent` `PlayBGEffect_QuickScrollLine`의 지속 프레임을 네이티브 `@0x11647a` (`8`프레임)으로 교정하고 `args[1]`/`args[2]`를 `xSpeed`/`ySpeed` 오프셋 이동량으로 해석하며, `sprite 206`의 블렌드/이동을 반영한다.

---

### `[V2-CONFIRMED]` `P5-G16`: `ExtraUnlockPopup` (`sprite 295`) `"사운드트랙 등록"` 줄바꿈 충돌 및 불투명 흰 사각 아이콘
- **Severity**: P1 | **Category**: Toast UI / Text Measure Mismatch | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  - EP.1 `block 2002` 진입 직후 좌측에서 등장하는 사운드트랙 등록 토스트(`"16. 긴박"`)에서 상단 `"사운드트랙 등록"`의 `"록"`이 다음 줄 우측으로 떨어져 `"16. 긴박"` 오른쪽에 겹치듯 배치되며, 헤드폰 아이콘 뒤가 불투명 흰 사각형으로 출력됨.
- **Screenshot Visual Observation**: Pass-2 `v2c-01-field-2002-t0.png` 및 `v2-14e-mob-portrait-field.png`에서 `"사운드트랙 등"` / `"록"` 줄바꿈 충돌 및 불투명 흰 정사각형 헤드폰 배경 재현 확인.
- **Root Cause**:
  1. [boot.js](../src/packs/rop5/host/boot.js#L3681), [L6384](../src/packs/rop5/host/boot.js#L6384), [L6410](../src/packs/rop5/host/boot.js#L6410)이 **38px 대사용 `measureBytes`**를 `assets.measure`에 담아 `paintRoP5ExtraPop`에 넘기고, [form-paint.js](../src/packs/rop5/render/form-paint.js#L612)는 **14px 폰트**와 `maxWidth=230, align=0x0c(CFL_ALIGN_HRIGHT|0x08)`로 레이아웃해 `"사운드트랙 등록"`이 2줄(`"사운드트랙 등"` / `"록"`)로 쪼개짐. 반면 `headerH`([form-paint.js](../src/packs/rop5/render/form-paint.js#L591))는 `EXTRAPOP_MEASURE_FALLBACK`으로 1줄(`14px`)만 계산해 2번째 줄 `"록"`이 `rowTitle`(`"16. 긴박"`)과 동일 Y축에 충돌함.
  2. `1_295.bin` `data6` `image 21`이 알파/블렌드 마스크 처리 없이 불투명 흰 박스로 그려짐.
- **Canonical Structural Fix Blueprint**:
  - `paintExtraPopTexts`가 38px `measureBytes` 대신 전용 **14px measure**를 사용해 `resolveExtraPopTextSpecs`와 동일 기준으로 줄바꿈·높이를 계산하고, `296/19..21` 이미지의 투명/블렌드 속성을 정상 디코딩한다.

---

### `[V2-CONFIRMED]` `P5-G17`: 라우트맵·시스템메뉴 다수 버튼 무반응 및 `Escape` 키 인게임/서브메뉴 먹통
- **Severity**: P1 | **Category**: Input / Navigation | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  1. 라우트맵(`Form 43`)의 `GiftBoxBtn`, `ReflashBtn`, `CPI_Icon`, `FilmBuyBtn`, `TokenBuyBtn`, `CashBuyBtn` 및 시스템 메뉴(`Form 13`)의 `HelpBtn` 클릭 시 UI가 전혀 변하지 않음(`HelpBtn`은 내부 refusal `rop5-router-online-only:webview` 발생).
  2. 유휴 `Form 44` 인트로에서 `Escape`를 누르면 팩 셀렉터(`/`)로 복귀되나, `Options`·`RouteMap`·인게임에서 `Escape`를 누르면 창 닫기나 셀렉터 복귀가 전혀 동작하지 않음.
- **Screenshot Visual Observation**: Pass-2 `v2-03b-shop.png`, `v2-05i-options-escape.png`(`Options` 고착), `v2d-04-sysmenu.png`(`HelpBtn` 클릭 후 무변화) 확인.
- **Root Cause**:
  - [index.js](../src/packs/rop5/index.js#L1484) `handleRoP5EscapeKey`가 `if (... || isPlayActive || hasRouterStack) return 'none';`로 서브메뉴·라우트맵·인게임 전체에서 `Escape`를 차단하며, `HelpBtn`·`GiftBoxBtn`·`BuyBtn` 등에는 오프라인 안내 팝업(`CommonPopup`)조차 연결되어 있지 않음.
- **Canonical Structural Fix Blueprint**:
  - `Escape` 입력 시 최상위 서브 다이얼로그(`popup`/`options`/`collection`/`gameMenu`)를 순차 닫고, 라우트맵/인게임에서도 `SystemMenu` 호출 또는 셀렉터 확인 복귀를 제공하며, 오프라인 비지원 상점/우편/도움말 버튼 클릭 시 명확한 상태 안내를 표시한다.

---

### `[V2-CONFIRMED]` `P5-G18`: HUD `도구 >` 알약과 지명 배너(`"폐쇄된 공사장"`) 충돌 및 돋보기·`TalkS` 바 겹침
- **Severity**: P2 | **Category**: HUD Layout Overlap | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  - `block 2002`에서 지명 배너(`MapName`, `Form 26`) 등장 시 좌상단 주황색 `도구 >` 버튼이 배너 좌측(`"폐"`)을 덮어 가림. 또한 좌하단 돋보기(`ObserveBtn`)가 `TalkS` 주황 세로띠 위에 겹침.
- **Screenshot Visual Observation**: Pass-2 `v2b-01-field-t0.png`, `v2c-01-field-2002-t0.png`, `v2-14e-mob-portrait-field.png`에서 `도구 >` 하단과 `"폐쇄된 공사장"` 상단이 직접 교차함.
- **Root Cause**:
  - `MapName` 배너(`Form 26`)와 `Form 1` HUD(`itemSlot`, `observeBtn`)의 Z-order 및 앵커 오프셋이 960x640 앵커 공간에서 충돌함.
- **Canonical Structural Fix Blueprint**:
  - 네이티브 `cFormInGame::Draw`와 `DrawMapName` 표시 시퀀스(필드 진입 연출 중 `HUD` 숨김 또는 `MapName` Y 좌표 앵커)를 검증해 상호 비간섭 위치로 정렬한다.

---

### `[V2-CONFIRMED]` `P5-G19`: `TalkS` 세로 배경 이음새, `talk-btn-plate` 어긋남 및 필드/QTE 힌트 시 `TalkS` 크롬 잔존
- **Severity**: P2 | **Category**: Dialogue Chrome Parity | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  - 대화창(`TalkS`) 중앙을 세로로 가르는 미세 이음새가 보이며, 우하단 `자동`/`지난글`/`건너뛰기` 버튼과 반투명 다크 플레이트가 어긋나 있음. 또한 현장 튜토리얼(`type 4`, `block 2002`) 및 QTE 안내(`block 2061`) 중에도 대화용 `자동`/`지난글`/`건너뛰기` 버튼이 그대로 남아 클릭 오작동을 유발함.
- **Screenshot Visual Observation**: Pass-2 `v2-08a-talks.png`, `v2c-01-field-2002-t0.png`, `v2c-10-qte-ring.png`.
- **Root Cause**:
  - `Sprite 5` 타일 분할(`dx:0, 450, 900`) 경계 블리딩, [form-paint.js](../src/packs/rop5/render/form-paint.js#L156-L176) `talk-btn-plate` 하드코딩 좌표 불일치, 및 [dialogue.js](../src/packs/rop5/ui/dialogue.js#L488-L493) `boxKindForPrintType`은 네이티브 `ShowPrintWindow @0x1473ba`와 동일하게 `type 0/4 → 'S'`를 매핑하나, 네이티브 `[GS+0x26]` 플래그 기반 `TalkS` 버튼 비활성화/숨김(`@0x142a44`)이 포트에서 누락되어 튜토리얼·QTE 중에도 대화 크롬이 노출·응답함.
- **Canonical Structural Fix Blueprint**:
  - `type === 4` 또는 튜토리얼·QTE 중에는 네이티브 `[GS+0x26]` 조건에 맞춰 `자동`/`지난글`/`건너뛰기` 크롬을 비활성화하고, `TalkS` 배경 타일은 오프스크린 합성 또는 정수 스냅으로 이음새를 제거하며 `talk-btn-plate`를 실제 `1_1.bin` 버튼 앵커에 맞춘다.

---

### `[V2-CONFIRMED]` `P5-G20`: `Form 44` 인트로 `"위기의 남자"` 암흑화, 초상화 눈 가로 이음새(`dy=400`) 및 `0%` 박스 미표현
- **Severity**: P2 | **Category**: Title / Intro Rendering | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  - `Form 44` 진입 시 상단 타이틀 `"위기의 남자"`가 어두운 회색/검정으로 배경 철망과 동화되어 거의 보이지 않으며, 양시백 좌측 눈·콧대를 가로지르는 1px 검정 수평선이 나타나고 우측 `0%` 진행률은 무장식 검정 네모로 보임.
- **Screenshot Visual Observation**: Pass-2 `v2-01-boot-intro.png`, `v2c-13-reload-intro.png`, `v2-13a-strict-intro.png`.
- **Root Cause**:
  - `SPRITE 545`(`meta.title`)는 `unknownHigh: 1`, `link: 1/2`가 붙어 있어 블렌드/반전 FX 처리가 필요하나 그대로 그려져 검게 뭉개짐.
  - `SPRITE 472`(`meta.face`)는 `dy: 0`과 `dy: 400` 타일로 분할되어 있고 [title-paint.js](../src/packs/rop5/render/title-paint.js#L276-L305)가 `fitMode: 'fit-height'`로 비정수 축소 블릿을 수행해 `dy=400` 타일 경계에 투명 픽셀 보간선(1px 이음새)이 발생함.
- **Canonical Structural Fix Blueprint**:
  - 분할 타일 스프라이트는 오프스크린 임시 캔버스에 1:1 조합한 뒤 1회 스케일 블릿하여 타일 경계 보간 이음새를 원천 제거하고, `1_545.bin`의 `link` FX를 해석해 타이틀 시인성을 복원한다.

---

### `[V2-CONFIRMED]` `P5-G21`: 중첩 팝업(`Form 8`, `Form 59`)이 하위 폼 헤더·버튼을 가리지 못하고 상호 충돌
- **Severity**: P2 | **Category**: Dialog Layering / Z-Order | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  - `Options → 초기화`, `GameMenu → 저장하기/스토리`, `SystemMenu → 챕터 선택` 시 뜨는 `Form 8`/`Form 59` 팝업의 `"알림"`/`"확인"` 제목이 뒤쪽 `"환경 설정"`/`"게임 메뉴"`/`"시스템 메뉴"` 글자를 덮어 겹쳐 보이고, 뒤쪽의 `닫기`·`초기화`·`저장하기`·`HelpBtn` 와이어프레임이 팝업 본문/버튼과 겹침.
- **Screenshot Visual Observation**: Pass-2 `v2-05g-options-default-confirm.png`, `v2d-02-save-popup.png`, `v2d-05-sysmenu-confirm.png`, `v2d-06-story-confirm.png`.
- **Root Cause**:
  - [form-paint.js](../src/packs/rop5/render/form-paint.js#L409-L455)가 스택 전체 프레임을 순회해 헤더와 와이어프레임 버튼을 모두 그린 뒤 모달 배경 박스 없이 최상단 팝업 텍스트만 겹쳐 그림.
- **Canonical Structural Fix Blueprint**:
  - 최상단 모달 팝업(`popup`/`confirm`/`gameover`) 렌더 전 불투명/반투명 모달 카드 배경을 그려 하위 프레임과의 텍스트·와이어프레임 충돌을 차단한다(궁극적으로 `P5-G03` 실스프라이트 통합).

---

### `[V2-CONFIRMED]` `P5-G22`: `field.js` 디버그 `strokeRect` 경로 상존 및 `op74` `printbox` 1프레임 자동 해제
- **Severity**: P2 | **Category**: Code Quality / Timing Parity | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  - [field.js](../src/packs/rop5/render/field.js#L676-L693)에 `debugClues`/`debugTriggers` `strokeRect` 분기가 잔존함(정상 플레이 시 비활성). 또한 [boot.js](../src/packs/rop5/host/boot.js#L5720-L5723)가 `printbox` 대기를 1프레임에 강제 해소해 연출 창 전이 타이밍이 네이티브와 달라짐.
- **Screenshot Visual Observation**: 정상 플레이 중 디버그 사각형 미출현 확인; `printbox` 즉시 해제는 코드 대조 검증 완료.
- **Root Cause**:
  - 포트 개발 중 잔류한 디버그 `strokeRect` 옵션과 `resolveParks`의 즉시 `resolvePrintBox()` 단축 경로.
- **Canonical Structural Fix Blueprint**:
  - `printbox` 해제를 `TalkS`/`TalkB` 등장 모션 완료 이벤트에 연동하고 프로덕션 필드 렌더에서 디버그 박스 옵션을 제거한다.

---

### `[V2-CONFIRMED]` `P5-G23`: DOM 셸 음소거/편의 버튼(`소리 켜짐` 등) `0x0` 숨김으로 즉시 음소거 수단 부재
- **Severity**: P2 | **Category**: Audio UX / Shell Integration | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  - 브라우저 상단 셸의 `소리 켜짐` 등 버튼이 모두 `rect={0,0,0,0}` 숨김 상태여서, 플레이어가 BGM/음성을 즉시 음소거하려면 깨진 와이어프레임 `환경 설정`으로 진입해야 함.
- **Screenshot Visual Observation**: Pass-2 모바일·데스크톱 DOM 측정에서 14개 DOM `<button>` 전부 `{w: 0, h: 0}`(`visibleDomButtons: 0/14`) 확인.
- **Root Cause**:
  - [index.js](../src/packs/rop5/index.js#L345), [L587](../src/packs/rop5/index.js#L587)이 셸 버튼을 바인딩하나 RoP5 셸 레이아웃이 모든 HTML 컨트롤을 비가시 숨김 처리함.
- **Canonical Structural Fix Blueprint**:
  - 인게임/타이틀에서 셸 음소거 단축 버튼(예: `M` 키 또는 최소 비간섭 셸 아이콘) 또는 정상 동작하는 `Form 14` 음향 UI를 제공한다.

---

### `[V2-CONFIRMED]` `P5-G24`: `Form 65`(`PostBox`) 미매핑 및 `Form 66/67`(`ProfileMenu`/`Boasting`) 고아 라우터 등록
- **Severity**: P3 | **Category**: Router Completeness | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  - 라우트맵 `GiftBoxBtn`(`@0x15f091` → `Form 65`) 클릭 시 반응이 없고, 반대로 라우터의 `profile`(`Form 66`), `boasting`(`Form 67`)에는 도달 가능한 UI 버튼이 없음.
- **Screenshot Visual Observation**: Pass-2 `v2-02-routemap.png`에 `Profile`/`Boasting` 버튼 미존재; `GiftBoxBtn` 클릭 시 스택 무변화.
- **Root Cause**:
  - [router.js](../src/packs/rop5/ui/router.js)와 [screens.js](../src/packs/rop5/ui/screens.js) `ROUTE_WIRING` 간 버튼-스크린 테이블 불일치.
- **Canonical Structural Fix Blueprint**:
  - 온라인 전용 기능으로 비활성화할 경우 `GiftBoxBtn`에 일관된 오프라인 안내를 연결하고 미사용 고아 라우터 엔트리를 정리한다.

---

### `[V2-CONFIRMED]` `P5-G25`: 감사 문서·`form-map.js` 주석의 사실 불일치 (`Form 3` 무수요·`Form 48..52` 서버 의존 단정)
- **Severity**: P3 | **Category**: Audit Integrity | **Status**: `[V2-CONFIRMED]`
- **Symptom & Pure Player Repro**:
  - [rop5-cleanroom-audit.md](rop5-cleanroom-audit.md) 및 [form-map.js](../src/packs/rop5/ui/form-map.js#L229)가 `Form 3`(인벤토리)에 도달 경로가 없고 `Form 48..52`(엑스트라)가 서버 의존이라 기록했으나, 바이너리·데이터 검증 결과 모두 거짓으로 판명됨.
- **Screenshot Visual Observation**: N/A (정적·바이너리 검증).
- **Root Cause**:
  - HUD 버튼 `@0x14b82c..@0x14b8b2` 경로 및 `cGameExtraMenu_Main::__GetExtraTypeCount @0x135b30` 로컬 `GameSwitch` 참조 누락.
- **Canonical Structural Fix Blueprint**:
  - `P5-G05`, `P5-G07` 수정 후 `form-map.js`의 `PORT_PLAYABILITY` 및 문서 분류를 실제 구현 상태에 맞게 갱신한다.

---

### `[V2-ADDED]` `P5-G26`: HUD `ObserveBtn` (`돋보기`) 무조건 거부 및 `RBB1` 재진입 시 `SLM0 uid 30` 중복 돋보기 노출
- **Severity**: P1 | **Category**: Investigation / Field HUD | **Status**: `[V2-ADDED]`
- **Symptom & Pure Player Repro**:
  1. EP.1 현장(`block 2002` / `2004`)에서 좌하단 돋보기(`ObserveBtn`)를 클릭하면 관찰 효과가 전혀 발동되지 않고 무반응에 그침.
  2. `SaveBut` 저장 후 `RBB1` `이어하기`로 재개해 `block 2003`에 진입하면 공구함 영역(`(874, 570)`)에 두 번째 돋보기 아이콘(`SLM0 uid 30`, `set 919`)이 겹쳐 노출됨.
- **Screenshot Visual Observation**: `v2c-04-after-observe.png`에서 `ObserveBtn` 클릭 후 UI 무변화; `v2c-14-after-rbb1.png`에서 `block 2003` 우하단 공구함 위에 추가 돋보기 아이콘 노출 확인.
- **Root Cause**:
  - [net.js](../src/packs/rop5/core/net.js#L72) `cFormInGame::NetCB_UseObserve`(`req 0x13`), `answerRoP5Net`([net.js](../src/packs/rop5/core/net.js#L143): `{ granted: true, unlimited: true }`), [ROP5_HOST_PROFILE_DEFAULTS](../src/packs/rop5/core/net.js#L201)(`watch: 3`)가 이미 로컬 오프라인 정책으로 구현되어 있음에도, [hud.js](../src/packs/rop5/ui/hud.js#L293) `observeControlVerdict`가 release 시 무조건 `refusal: 'rop5-offline-net:hud-observe-req-0x13'`를 반환해 차단함.
  - 또한 `block 2003` 상태 머신이 `SLM0 uid 30 (set 919)` 필드 오브젝트 비저빌리티와 HUD `ObserveBtn`을 상호 조율하지 않아 두 돋보기가 동시에 표시됨.
- **Canonical Structural Fix Blueprint**:
  - `observeControlVerdict` 및 `boot.js` HUD 디스패치가 `net.js` `NetCB_UseObserve` 오프라인 정책(`hostProfile.watch` 또는 무제한 정책)과 `cFormInGame::NetCB_UseObserve @0x14bbed`를 실제 호출해 관찰 하이라이트를 활성화하도록 연결한다.

---

### `[V2-ADDED]` `P5-G27`: `Options` (`Form 14`) 게임플레이 탭 전면 파손 (`진동`/`푸시`/`계정` 미표시·예외·팝업 드롭)
- **Severity**: P1 | **Category**: Options Menu Logic & UI | **Status**: `[V2-ADDED]`
- **Symptom & Pure Player Repro**:
  1. `RouteMap → OptionBtn` 클릭 후 기본 `GamePlay` 탭(`Form 14`)에 진입하면 게임플레이 설정 문구 대신 `"BGM 40% | 효과음 60% | 음성 100%"`가 출력됨.
  2. `GamePlay_Line1_RBtn`(진동 토글) 클릭 시 내부 상태 `vib`은 `1 → 0`으로 바뀌지만 화면 출력은 `1px`도 변하지 않음.
  3. `GamePlay_Line2_L/RBtn`(푸시 토글) 클릭 시 `options:unknown-push` 내부 거부로 무동작함.
  4. `Touch_LogoutBtn`, `Touch_WithdrawalBtn`, `Touch_CustomerCenterBtn` 클릭 시 확인 팝업이나 안내가 전혀 열리지 않음.
- **Screenshot Visual Observation**: Pass-2 `v2-05a-options-gameplay.png`, `v2-05b-options-vib.png`, `v2-05c-options-push.png`, `v2-05d-options-account.png` 4장 모두 **완전 동일(`69,164 B`)**.
- **Root Cause**:
  1. [form-paint.js](../src/packs/rop5/render/form-paint.js#L373-L377) `optionFrameBodyText`가 `opt.mode`(게임플레이 `0` vs 사운드 `1`)를 구분하지 않고 항상 사운드 fallback 문자열만 반환함.
  2. [screens.js](../src/packs/rop5/ui/screens.js#L1000-L1002) `optionPress`가 `state.push === ROP5_OPTION_PUSH_UNKNOWN`일 때 `fail('unknown-push', ...)`를 던지고, [router.js](../src/packs/rop5/ui/router.js#L1182-L1184)가 이를 `refusal: 'options:unknown-push'`로 삼킴.
  3. [router.js](../src/packs/rop5/ui/router.js#L1195-L1197)가 `e.type === 'popup'` 중 `callback === 'NoticeDefaultTouched'`(`textRow: 109`)만 처리하고 나머지 확인 팝업/계정·고객센터 액션을 드롭함.
- **Canonical Structural Fix Blueprint**:
  - `Option` 초기화 시 오프라인 기본 푸시 상태(`0/1`)를 명시적으로 부여하고, `router.js`가 `optionPress`가 방출하는 모든 `popup`/`net` 효과를 처리하도록 통합하며, `Form 14` 실제 스프라이트(`P5-G03`)로 진동/푸시 ON·OFF 상태를 렌더한다.

---

### `[V2-ADDED]` `P5-G28`: `Collection` (`Form 12`) 인게임 해금 비반영, 활성 탭 무구분 및 상세 뷰(`Form 15`) 미연결
- **Severity**: P1 | **Category**: Collection Progression & UI | **Status**: `[V2-ADDED]`
- **Symptom & Pure Player Repro**:
  1. `RouteMap → CollectionBtn` 및 `GameMenu → CollBut` 진입 후 상단 `CategoryTab_0..3`을 전환해도 어떤 탭이 선택되었는지 시각적 구분이 전혀 없으며 화면이 동일함.
  2. EP.1 `block 2002`에서 컬렉션 항목(`lastAdd[39] = 64`, `counter[2] = 1`, `lastAddKind[2] = 64`)이 해금된 상태에서도 `Collection` 항목들이 계속 미해금 상태처럼 표시되며, 상세 뷰(`Form 15` `CollectionPop`)는 미구현 상태임.
- **Screenshot Visual Observation**: `v2-04a-collection-tab0.png` vs `v2-04b-collection-tab1.png` **완전 동일(`224,043 B`)**; `block 2002` 해금 후 `GameMenu` 경로 `v2d-03-gm-coll.png` vs `v2d-03b-coll-tab2.png` 역시 **완전 동일(`224,146 B`)**.
- **Root Cause**:
  - [screens.js](../src/packs/rop5/ui/screens.js#L2068-L2092) `roP5CollectionViewRows`는 `CategoryTab_${cat}`에 `active` 플래그, `CollectionItem_${idx}`에 `unlocked`/`title` 필드를 생성하지만, [form-paint.js](../src/packs/rop5/render/form-paint.js#L327-L350), [L456-L484](../src/packs/rop5/render/form-paint.js#L456-L484)가 `row.active`와 `row.title`/`row.unlocked`를 모두 무시하고 매 탭 동일한 `"CategoryTab_*"`, `"CollectionItem_0..4"` 와이어프레임만 그림.
  - 또한 `Form 15`(`cBaseFormCollectionPop`, `NOT-WIRED`)가 연결되지 않아 해금 항목 탭 시 상세 팝업을 열 수 없음.
- **Canonical Structural Fix Blueprint**:
  - `Form 12`(`1_11.bin`) 및 `Form 15`(`1_14.bin`) 실제 UI 스프라이트·아이템 썸네일/해금 이름(`SET_39`/컬렉션 시트)·활성 탭 강조를 `paintRoP5RouterStack`에 구현한다.

---

### `[V2-ADDED]` `P5-G29`: `RouteMap` (`Form 43`) `HScrollBar` 및 좌우 드래그 스크롤 무동작
- **Severity**: P1 | **Category**: RouteMap Interaction / Scrolling | **Status**: `[V2-ADDED]`
- **Symptom & Pure Player Repro**:
  - `Form 43` 라우트맵에서 마우스/터치 좌우 드래그(`(750,240) → (180,240)`)를 수행해도 챕터 노드 그리드가 전혀 스크롤되지 않음.
- **Screenshot Visual Observation**: `v2-02-routemap.png`(`94,423 B`)와 드래그 후 `v2-02b-routemap-drag.png`(`94,423 B`)가 바이트 단위까지 완전 동일하며, `RouteNode#0` 좌표 `{x: 50, y: 183, w: 140, h: 28}` 불변.
- **Root Cause**:
  - 네이티브 `RouteMap::Init @0x15dd4c` 및 `InputProc @0x15d166`은 `HScrollBar` 연동 가로 스크롤 캔버스를 구동하나, 포트 [screens.js](../src/packs/rop5/ui/screens.js#L775-L796) `routeNodeRows`가 고정 `960x640` 정적 그리드로 모든 노드를 배치하고 `router.js`도 라우트맵 드래그 스크롤 상태를 갖지 않음.
- **Canonical Structural Fix Blueprint**:
  - `Form 43`(`1_42.bin`) `HScrollBar` 및 노드 오프셋(`SET_32` 좌표/노드 연결선)을 스크롤 가능한 뷰포트로 복원한다.

---

### `[V2-ADDED]` `P5-G30`: `Form 41` (`RollNumberLock`)·`Form 72` (`Staffroll`) Pass-1 `REAL-NATIVE` 분류 오류 (`DEGRADED` 정정)
- **Severity**: P1 | **Category**: Audit Reclassification / Missing Form Sprites | **Status**: `[V2-ADDED]`
- **Symptom & Pure Player Repro**:
  - Pass-1에서 `REAL-NATIVE`로 분류한 미도달 폼 8종(`36..42, 72`)의 코드·주석·네이티브 대조 감사 결과, `Form 41` 및 `Form 72`에 필수 폼 스프라이트 누락이 직접 명시되어 있음(`CODE-ONLY / NOT-TESTED`).
- **Screenshot Visual Observation**: `NOT-TESTED` live (중후반 챕터 분포 및 `P5-G01` 블로커로 미도달; 코드 직접 검증).
- **Root Cause**:
  1. **Form 41 (`RollNumberLock`)**: [roll.js](../src/packs/rop5/core/minigames/roll.js#L86-L90) 주석에 `"The BG / ornament / arrow sprite ELEMENTS of the blob are not ported here"`라고 명시되어 있어 라이브 다이얼 휠(`set 458`) 외 `1_40.bin` 배경·화살표·장식 스프라이트가 누락됨.
  2. **Form 72 (`Staffroll`)**: [boot.js](../src/packs/rop5/host/boot.js#L7498-L7500), [L7529](../src/packs/rop5/host/boot.js#L7529)에 `TouchSkip` 버튼의 `"hidden art / never draw"`가 명시되어 있어 스킵 버튼 아트워크 없이 투명 히트박스만 존재함.
- **Canonical Structural Fix Blueprint**:
  - `1_40.bin` 배경·화살표·장식 요소와 `1_71.bin` `TouchSkip` 버튼 상태(`ChangeMotSpr @0x145c62-74`)를 각 페인터에 복원한다(Section 3.1에서 `Form 41`, `Form 72`를 `DEGRADED`로 정정 완료).

---

### `[V2-ADDED]` `P5-G31`: QTE `block 2014` `op189` 튜토리얼 스프라이트(`88`) 미렌더 및 `strict-original` Pass-1 과신
- **Severity**: P2 | **Category**: QTE Visual Parity & Mode Audit | **Status**: `[V2-ADDED]`
- **Symptom & Pure Player Repro**:
  1. EP.1 첫 QTE(`uid 18` → `block 2010 → 2011 → 2014 → 2061`) 진입 시 `block 2014`가 `"88:field"` 이펙트를 발생시키지만 화면에는 흰색 `터치` 원형 타겟만 출력되고 손가락/조작 안내 이펙트(`SPRITE 88`)가 보이지 않음.
  2. `?game=5&patchMode=strict-original`는 `Form 44` → `block 126002` → `BackLog` 스모크만 통과하며(`rop5NewGame: "network:0x1e:pending:null"` 잔류), Pass-1이 이를 근거로 `PASS` 판정한 22개 패치 경계·EP.1 이후 진행은 검증되지 않았음.
- **Screenshot Visual Observation**: `v2c-10-qte-ring.png`에서 `터치` 링과 `지시에 맞는 터치를 진행하면 성공합니다` 힌트 외 `SPRITE 88` 튜토리얼 오버레이 미출현; `v2-13a-strict-intro.png`~`v2-13c-strict-backlog.png`에서 `strict-original` 초반 대사·백로그까지만 확인됨.
- **Root Cause**:
  - `block 2014`의 `op189` 필드 이펙트(`88`)가 `QTE` 레이어 전환 또는 `roP5StepOneEffSlot` 타이밍에서 가려지거나 1프레임 스킵됨(`P5-G08`과 동종 레이스 의심).
  - `strict-original`은 초기 네트워크 펜딩 상태(`0x1e:pending`)를 남긴 채 오프닝 일부만 동작 확인된 상태로, 전 구간 패리티 검증 완료로 볼 수 없음.
- **Canonical Structural Fix Blueprint**:
  - `block 2014 op189(88)` 이펙트의 Z-order 및 `cutData` 로딩 대기(`P5-G08`)를 함께 교정하고, `P5-G01` 해소 후 `strict-original` 전 구간 회귀 테스트를 별도 실행한다.

---

## 5. 2차 독립 검증 결과 (Independent Pass-2 Verification)

### 5.1 Pass-2 독립 검증 범위 및 방법
- **검증 주체**: `fa-p5-v2` (Pass-1 결함·`PASS`·`REAL-NATIVE` 분류에 대해 적대적 재검증 수행, `src/`/`tests/` 무수정, `http://127.0.0.1:4180/?game=5` 순수 플레이어 클릭·드래그·키보드 입력만 사용, 내부 점프 훅 배제).
- **시각 검증 실적**: 4개 독립 Playwright 런(`walkthrough.mjs`, `walkthrough_field_b2.mjs`, `walkthrough_field_b2_part2.mjs`, `walkthrough_gamemenu_coll.mjs`)에서 총 **84장의 PNG 스크린샷**(`v2-*`, `v2b-*`, `v2c-*`, `v2d-*`)을 캡처하고 전수 `read_file`로 육안 검사함.
- **런타임 오류 집계 (4개 전 런 합산)**:
  - `consoleErrors`: **`0`** (`0 / 0 / 0 / —`)
  - `pageErrors`: **`0`** (`0 / 0 / 0 / —`)
  - `httpErrors`: **`0`** (`0 / 0 / 0 / —`)
- **네이티브 바이너리·스테이징 자산 대조(`verify_native_data.py`)**:
  - `public/assets5/blobs/gameui.png/1_0..1_75.bin`: **`76`개** (`ELF cBase*::ID` `76`개와 1:1 일치, 누락 `0`개)
  - `slm.png/1_0.bin`: `2,472 B`, 논리 씬 **`1536x768`**, `uid 18` 문(`48,327,205x383, ev=10`), `uid 19` 공구함(`773,505,199x153, ev=20, door=true`), `uid 30` 돋보기(`874,570, set=919`), `uid 14` 열린 문(`1183,237,256x289, ev=130`) 등 우측 오브젝트 다수(`x=989..1506`) 확인.
  - `corpus.json`: `op77` `15`회, `op196` `1`회, `op239..245`(`17/4/6/3/8/4/9`회), `op140..146` `278`회 확인.

### 5.2 Pass-1 vs Pass-2 감사 대조표 (Audit Reconciliation)

| 구분 | 수량 | 해당 ID / 폼 | 비고 |
|---|---:|---|---|
| **Confirmed (`[V2-CONFIRMED]`)** | **24** | `P5-G01`~`P5-G14`, `P5-G16`~`P5-G25` | 순수 플레이어 실조작 또는 코드·ELF 역어셈블로 재현 확정(`P5-G05`의 `hud.js:223` `@0x14b838` 오독 부수 결함 교정 포함) |
| **Reclassified (`[V2-RECLASSIFIED]`)** | **1** | `P5-G15` | 블렌드 문제만이 아니라 ARM32 `PlayEffect_QuickScroll @0x11647a` 고정 `8`프레임을 포트 `field.js:2209`가 `args[1]`(`xSpeed=200`) `total=200`프레임으로 오독해 `y=170` 정적 단절 유발 |
| **Rejected-Native (`[V2-REJECTED-NATIVE]`)** | **0** | — | Pass-1 결함 25건 중 네이티브 정통 동작으로 기각된 항목 없음(`BackLog` `BACK` 위치·`alpha=80` 딤 및 `Dialogue` `type 0/4 -> TalkS` 매핑만 네이티브 일치 확인 후 결함 목록에서 배제) |
| **Added (`[V2-ADDED]`)** | **6** | `P5-G26`~`P5-G31` | `ObserveBtn` 무조건 거부(`G26`), `Options` 게임플레이 전면 파손(`G27`), `Collection` 해금/탭 미반영(`G28`), `RouteMap` 스크롤 불능(`G29`), `Form 41/72` 누락 스프라이트(`G30`), `QTE` `op189(88)` 누락 & `strict-original` 과신(`G31`) |
| **Pass-2 최종 결함 합계** | **31** | **P0: 2 / P1: 20 / P2: 7 / P3: 2** | 미분류 `[OPEN]`/`[P*-OPEN]` 잔존 **0건** |

**Form 76종 분류 대조**:
- `REAL-NATIVE`: Pass-1 `8` → Pass-2 **`6`** (`Form 36, 37, 38, 39, 40, 42` 전부 `CODE-ONLY / NOT-TESTED`)
- `DEGRADED`: Pass-1 `9` → Pass-2 **`11`** (`Form 41` `roll.js:87`, `Form 72` `boot.js:7499` 강등 편입)
- `WIREFRAME-STUB`: `18` / `NOT-WIRED`: `16` / `SERVER-ONLY-DEAD`: `25` → 합계 **`76`개** (`100%` 일치)

### 5.3 Pass-1 `PASS` 및 `REAL-NATIVE` 적대적 재검증 결과

| Pass-1 항목 | Pass-1 판정 | Pass-2 적대적 검증 판정 | 실측·코드 근거 |
|---|---|---|---|
| `Form 41` (`RollNumberLock`) | `REAL-NATIVE` | **강등 → `DEGRADED` (`P5-G30`)** | [roll.js:86-90](../src/packs/rop5/core/minigames/roll.js#L86-L90) `1_40.bin` BG/장식/화살표 스프라이트 미포팅 명시 |
| `Form 72` (`Staffroll`) | `REAL-NATIVE` | **강등 → `DEGRADED` (`P5-G30`)** | [boot.js:7498-7500](../src/packs/rop5/host/boot.js#L7498-L7500) `TouchSkip` 버튼 스프라이트 미렌더 명시 |
| `Form 36..40, 42` | `REAL-NATIVE` | **`REAL-NATIVE (CODE-ONLY / NOT-TESTED)`** | 전용 페인터 구현 확인되나 `P5-G01` 블로커로 라이브 도달·렌더 검증 불가 |
| `QTE` (`Tab` / `block 2061`) | `PASS` | **`PASS (CORE-HIT) / PARTIAL-VISUAL` (`P5-G31`)** | `v2c-10`→`v2c-11`→`v2c-12` 실터치 (`192,320`) `성공`·`block 2015` 전이 확인; 단 `block 2014 op189(88)` 튜토리얼 스프라이트·마침표(`P5-G11`)·버튼 숨김(`P5-G19`) 누락 |
| `strict-original` 모드 | `PASS` | **`PASS (SMOKE-ONLY / NOT-FULL-VERIFIED)` (`P5-G31`)** | `v2-13a..13c` (`126002` 초반·`BackLog`) 통과하나 `rop5NewGame: network:0x1e:pending:null` 잔류, 중후반 미검증 |
| `Collection` (`Form 12`) | `WIREFRAME-STUB` (부분 누락) | **추가 결함 `P5-G28` 적발** | 탭 0/1/2 모두 `224,043 B`/`224,146 B` 완전 동일, 해금 미표시, `Form 15` 미연결 |
| `Options` (`Form 14`) | `P5-G12`만 보고 | **추가 결함 `P5-G27` 적발** | 사운드 고정 외에 게임플레이 탭 사운드 문구 오출력·진동 무표시·푸시 `unknown-push`·계정/고객센터 드롭(`69,164 B` 동일) |

### 5.4 Pass-2 실플레이 정상 동작 확인 항목 (Verified Working)
1. **실시간 오디오 파이프라인 (`BGM` / `SFX` / `Voice`)**: `walkthrough-b2-report.json` 실측에서 `<audio>` 요소가 정상 생성·재생됨 (`rop5-bgm` `hc04d16.mp3` → `ybb3b19.mp3` `currentTime: 14.49s`, `rop5-sfx-9` `wb745571f.mp3`, `rop5-sfx-21` `obc3a4b07.mp3`, `rop5-voice-1` `wbd325a04.mp3`).
2. **`BackLog` (`Form 9`) 10건+ 스크롤 및 음성 재생**: `total: 21` 누적으로 주황색 스크롤바 노출(`v2b-02b`), 아래→위 드래그 시 `firstLine: 11 → 3` 스크롤 정상 작동(`v2b-02c`), 주황 마이크 버튼 클릭 시 `rop5-voice-0`(`mb93e470f.mp3`, `currentTime: 0.28s, paused: false`) 재생(`v2b-02d`), 하단 중앙 `BACK` 버튼 클릭 시 정상 복귀(`v2b-02e`).
3. **EP.1 `QTE Tab` (`block 2061`) 실입력 타격 판정**: `uid 18` → `2010 → 2011 → 2014 → 2061`에서 `터치` 링(`v2c-10`) 클릭 시 `성공` 판정(`v2c-11`) 및 `block 2015` 철문 닫기 완료(`v2c-12`).
4. **모바일 가로 오버플로 없음**: `412x915` 세로 및 `844x390` 가로 뷰포트 모두 `scrollW === innerW` 확인(`P5-G13` 극소 축소 결함 별개).

### 5.5 Pass-2 주요 시각 검증 스크린샷 (전수 `read_file` 검사 완료 84장 중 핵심 증빙)
- 부팅·인트로·라우트맵 스크롤 무반응: `v2-01-boot-intro.png`, `v2-02-routemap.png`, `v2-02b-routemap-drag.png`
- 엑스트라 봉쇄·컬렉션 무변화·옵션 파손·노드1 EP.2 강제 점프: `v2-03-extra.png`, `v2-04a-collection-tab0.png`, `v2-05a-options-gameplay.png`, `v2-05f-options-sound-up.png`, `v2-06-routenode1-ep2.png`
- 오프닝 10초 칠흑·`BackLog` 스크롤/음성·모바일 세로/가로: `v2-07b-open-5000ms.png`, `v2b-02b-backlog-many.png`, `v2b-02c-backlog-scroll.png`, `v2-14b-mob-portrait-routemap.png`, `v2-15b-mob-land-routemap.png`
- EP.1 현장 `2002` 카메라/HUD/QuickScroll/QTE/`RBB1`/GameMenu·Collection: `v2c-01-field-2002-t0.png`, `v2c-02-field-2002-t7s.png`, `v2c-03-after-itembut.png`, `v2c-04-after-observe.png`, `v2c-10-qte-ring.png`, `v2c-11-qte-hit.png`, `v2c-14-after-rbb1.png`, `v2d-01-gamemenu.png`, `v2d-03-gm-coll.png`, `v2d-06-story-confirm.png`

### 5.6 Pass-2 최종 출시 게이트 판정 (Final Sign-Off)
- **판정**: **`FAIL — NO-SHIP`**
- **근거**: P0 블로커 `2`건(`P5-G01` EP.1 현장 카메라 `op90` 보류·드래그 미구현 소프트락, `P5-G02` 타이틀 부트 우회) 및 P1 결함 `20`건이 순수 플레이어 환경에서 모두 미해결 상태이므로, Pack 5(`회색도시 1`)의 출시 승인을 불허한다. P0/P1 구조 수정 반영 후 3차 회귀 검증이 필수적이다.
