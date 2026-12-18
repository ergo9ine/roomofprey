# 검은방 3 실플레이 및 원본 대조 기록

> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
## 2026-12-18 엔딩 30종과 수정 경로 검증

### 수정 전 전수 완주

`c15cbe2d0`에서 Chrome으로 30개 엔딩을 수집했다. 게임 안에서 저장하고 닫은 프로필 사본으로 분기를 이어 갔다. 화면, 해금 비트, 재실행 후 보존 여부를 대조했다. 엔딩 상세 30개를 열어 확인했으며 프로필과 `kg_h` 모두 `ff ff ff 3f`였다. 엔딩 열쇠 168과 인과의 미궁 18을 받은 뒤 본편을 새로 시작하고 첫 방에서 저장해도 수집 내역이 남았다. 이때 도전 과제는 13/20, 전체 컬렉션은 76%였다.

트루 엔딩 26은 장면 143에서 획득했다. 컬렉션을 유지하고 처음부터 다시 진행해 장면 169에서 히든 엔딩 27도 확인했다. 과거 분석에서 26을 도달 불가로 본 원인은 명령 78의 인수 네 바이트를 건너뛰지 않은 분석기였다.

### 수정 후 엔딩 30종 재검증

앞선 플레이에서 게임 안의 저장 기능으로 만든 분기별 저장본을 사용했다. 목표 엔딩이 없는 상태에서 Chrome의 클릭과 키 입력을 자동화해 결말까지 진행하고 제목을 확인했다. 30개 분기 모두 프로필과 진행 저장(`kg_h`)에 해당 엔딩만 하나씩 추가됐다. 브라우저를 닫은 뒤 저장된 프로필의 사본으로 다시 실행했다. 이어하기 전후에도 30개 분기 모두 두 기록이 일치했다.

- 배드 엔딩 25개(ID 0~23, 25)는 게임 오버 번호, 저장 완료 메시지 19와 힌트까지 확인했다.
- 노멀 24, 트루 26, 히든 27, 특전 28은 크레딧의 마지막 프레임(899)과 자동 저장, 타이틀 복귀를 확인했다. 특전 29는 크레딧 없이 자동 저장한 뒤 타이틀로 돌아왔다.
- 엔딩 28개가 있던 저장에서 트루 26을 얻고, 이 프로필로 처음부터 시작해 히든 27을 얻었다. 양쪽 모두 `ff ff ff 3f`가 됐다. 재실행 후 이어하기로 첫 방에 진입했다.

엔딩 목록과 자막의 표기가 다른 4건은 원본에도 같은 차이가 있어 유지했다. 목록과 자막 순으로 8은 `Cut Off`와 `Cutoff`, 16은 `그게나야2010`과 `그게나야 2010`, 26은 `SIN`과 `Sin`, 27은 `Road To Perdition`과 `Road to Perdition`이다. ID 7은 제목 앞에만 붙어 있던 숫자 5를 `ROP3-B35`에서 제거했다.

### 수정 경로별 비교

아래 결과는 수정한 경로를 다시 진행한 기록이다. 시간은 게임 저장값을 밀리초에서 초로 환산했다. 친화력은 장면 91의 선택 직전 게임 저장을 같은 내용으로 두 번 불러왔다.

| 대상 | 입력과 비교 | 결과 |
|---|---|---|
| B33, 4층 제어실 | 같은 저장에서 마지막 삼각형을 누른 뒤 남은 시간은 기본 84.834초, 원본 84.882초였다 | 두 모드 모두 장면 61로 넘어갔다. 기본 모드의 관계도는 3→0, 원본 모드는 3→6이었고 원본 모드에서만 미션 10·11이 열렸다 |
| B33, 5분 안에 성공 | 405호에 574.293초가 남은 저장에서 조합하고 406호·305호·304호 미니게임을 거쳐 제어실을 풀었다 | 기본 모드에서 363.801초를 남기고 관계도 3→6과 미션 10·11 해금을 확인했다 |
| B34, 친화력 | 0번은 3인 채로 동료와 대화해 두 번째 대답을 골랐다. 두 모드 모두 4번의 관계도가 4→6이 됐다 | 기본 모드에서 미션 바이트가 `d7 00 00`에서 `d7 08 00`으로 바뀌었다. 원본 모드에서는 해금되지 않았다 |
| B35, 철의 세례 | 관람차에서 밧줄로 내려온 뒤 제한 시간이 끝날 때까지 기다렸다 | ‘배드엔딩 [철의 세례]’가 표시되고 ID 7이 저장됐다. 이어서 원래 힌트가 나왔다 |
| 엔딩 저장 | 29가 프로필에만 남아 있던 저장에서 이어하기와 수동 저장을 거친 뒤 28을 획득하고 다시 실행했다 | 두 저장의 엔딩 비트가 모두 `0f 00 00 30`이었다. 28·29와 가방 물건이 보존됐다 |
| 저장 복구 | 자산을 읽지 못한 상태로 배드·노멀·트루 엔딩을 처음 달성했던 저장 사본을 각기 불러왔다 | 엔딩을 다시 보지 않고 미션 4·5·14가 각각 복구됐다. 트루 클리어 횟수는 0→1로 바뀌었다. 세 저장 모두 `dg_u`와 `it_e`가 이전 바이트와 일치했다 |
| 저장 접근 실패 | 3층 복도 저장에서 게임 초기화 시 쓰기를, 이어하기 시 읽기를 각각 거부한 뒤 다시 시도했다 | 두 경우 모두 오류 안내가 표시됐다. 접근을 허용하고 이어하기로 장면 37에 돌아왔다. 가방 43·44와 저장 데이터의 해시가 처음과 같았다 |
| 게임 초기화 | 엔딩 30개가 있는 프로필에서 게임 초기화를 확정하고 다시 실행한 뒤 이어하기를 눌렀다 | 두 엔딩 기록, 미션과 클리어 횟수가 모두 0으로 돌아갔다. 열쇠 166·167·168은 유지됐고 첫 방에 들어가도 초기화한 기록은 되살아나지 않았다 |
| 수집 보상 | 30개를 모은 뒤 보상 저장 중 진행 기록 쓰기만 거부하고 다시 실행해 보상을 받았다 | 실패 문구가 표시됐고 가방·보상·미션 기록은 변경 전과 같았다. 재시도 후 열쇠 168은 하나였고 미션 18이 열렸다. 기수령 저장으로 이어하기와 재저장을 거쳐도 두 엔딩 기록 모두 `ff ff ff 3f`였다 |
| 필수 자산 | 405호 저장에서 `assets3/content.json`만 차단했다가 다시 불러오기를 눌렀다 | 실패 안내가 보이고 진행 저장의 해시는 유지됐다. 복구 후 같은 방에서 111과 119를 조합해 172를 얻었다. `rop3-boot-title-native`에서도 빈 JSON 응답 후 재시도와 타이틀 복귀를 검사한다 |
| D1 | 같은 저장에서 랭킹 조회와 열쇠 세트 구매를 확인했다 | 기본 모드는 로컬 랭킹과 열쇠 166·167을 저장했다. 원본 모드는 두 화면 모두 실패 상태 2였고 가방 43·44와 저장 해시가 유지됐다. 외부 요청은 없었다 |

[포팅 결함 처리](rop3-cleanroom-audit.md)와 [원본 버그 보정표](rop3-original-bug-fixes.md)에 적용 범위와 회귀 검사를 기록했다.

## 이전 감사 기록 (Pass-1, Pass-2)

> **역사적 감사 스냅샷**: 아래 내용은 Wave 4 완료(`d47a9d04c`) 이전 실동선·UI 심층 감사의 Pass-1/Pass-2 기록 보존본이다. 이후 **Wave 3.5 (`cd6af6eb3`)** 및 **Wave 4 (`d47a9d04c`)**에서 `src/app.js`가 폐지되고 전 6팩(`src/packs/rop1..6/`) 호스트 모듈 분리·`PatchPolicy` 전면 게이팅·`ui-stack`/`FormTree` 계층 해소가 완료되었다. 현행 구조와 검증 기준은 [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [QA·검증](QA_AND_VERIFICATION.md)을 참조한다.

- **대상 커밋 (Commit)**: `a051a8fdd`
- **감사 대상 URL**: `http://127.0.0.1:4180/?game=3` (정상 플레이어 모드, `?inspect=1` 미사용; `strict-original` 대조 `?game=3&patchMode=strict-original` 병행 검증)
- **검수 뷰포트 (Viewports)**:
  - Desktop: `1280x800`
  - Mobile Portrait: `412x915` (`hasTouch: true`, `isMobile: true`)
  - Mobile Landscape: `844x390` (`hasTouch: true`, `isMobile: true`)
  - Logical Design Box: `240x400` Portrait (`WebGL`, `GL_NEAREST`, `ROP3_DESCRIPTOR`)
- **감사자 (Auditors)**: `fa-p3-audit` (Pass-1) / `fa-p3-v2` (Independent Pass-2 Verifier)
- **감사 일시 (Date)**: `2026-11-29` (Pass-1 + Pass-2 완료)

---

## 1. 전수 검사 요약 (Executive Scoreboard)

### 1.1 네이티브 화면/폼 분류 집계 (Native Screen & Form Census)

네이티브 ARM32 바이너리(`.cache/apk-kb/rop3/binaries/libroomofprey3.arm32`)에서 확인된 **37개 `*_OnMsgOpen` 메뉴/서브화면**, **44개 `NetMenu` 상태 핸들러(`0..43`)**, **16개 미니게임 슬롯(`0..15`)**, 및 **실게임/오프닝/엔딩 흐름**을 2차 독립 검증(`fa-p3-v2`) 결과로 재집계한 분류입니다. (실동선 미도달 화면은 `Zero Fake Passes` 원칙에 따라 실동선 `PASS`로 위장하지 않고 `NOT-TESTED`로 분리 표기합니다.)

| 분류 (Classification) | 수량 | 포함 범위 및 판정 근거 |
| --- | :---: | --- |
| **`REAL-NATIVE` (실동선 정상 검증 완료)** | **27** | `EAFrame`/Grade12+, Title, `MainMenu`, `HelpMenu`(8쪽 전 페이지+스크롤), `OptMainMenu`(비게임5행/인게임4행), `OptGrpMenu`, `OptSpdMenu`, Vibration, `NetMenu s30/s31/s32`(게임데이터관리), `InqueryMenu`, `CommMenu`, `RankMain`, `SurveyMain`(기간외 게이트 `ROP3-D1`), `QuitMenu`, `StartMenu`, `ContinueMenu`(빈 세이브 폴백 & 로드 복원), `RestartMenu`(2차 검증), `RestartQ`(2차 검증), `StartConfirm`/Opening(면책/대사/선택지/프로필), Room 1->Room 2 탐색·퍼즐 진행(`감옥1`->`감옥복도`, 2차 검증), `QuickMenu`(전 슬롯/분해·조합·전달·장착), `MissionMenu`(HUD/컬렉션), `MiniMap`(사용불가 토스트), `GameMenu`(Char/Info/Dsc, TimeLine, System->QuickSave/Help/QuitGame), `CollMain`(`Char*`/`EndingMenu`/`MissionMenu`), `GameInit`->`InitComp`, `Escape`->Pack Selector & Mobile(`412x915`/`844x390`) & `strict-original` |
| **`DEGRADED` (실동선 결함 확인)** | **5** | `CashMain` (`MainMenu->커뮤니티` & `StartMenu->아이템 구매`, **P3-G01**), `NetMenu` Cash/Rank 상태 `s3`/`s4`/`s9..s12` (**P3-G01**), `KeywordMenu` 인게임/컬렉션 `<50ms` 키 입력 무시 (**P3-G02**), `SurveyQ` (**P3-G01** 정적 누락, `ROP3-D1` 기간외 게이트), `OptSndMenu` (**P3-G03** 2차 신규: 비게임/인게임 `OptSndMenu -> Escape` 후 BGM 영구 무음) |
| **`NOT-TESTED` (실동선 미진입 — 코드/APK 네이티브 구현 존재)** | **8** | (1) `MiniGame` 16종(`0..15`), (2) `Battle`, (3) `GameOver`, (4) `Credits`, (5) `RestartSaved`, (6) 해금 후 `KeywordDscMenu`, (7) 해금 후 `EndDscMenu`, (8) `SurveyQ` 본문 라이브 표시(기간외) 및 룸 2 이후 챕터 (`minigame.js`/`battle.js`/`gameover.js`/`credits.js` 및 `libroomofprey3.arm32` 심볼 구현 존재 확인) |
| **`WIREFRAME-STUB` (와이어프레임/플레이스홀더 박스)** | **0** | 없음 (`ui/index.js:206` `strokeRect`는 네이티브 `DM_DrawRectRGB` 세이브 프리뷰 1px 테두리 재현; `render/details.js:167` 미사용) |
| **`NOT-WIRED` / `offlineForm` (미연결 스텁)** | **0** | 없음 (커뮤니티/랭킹/아이템구매/데이터관리/설문조사가 모두 네이티브 폼 + 로컬 어댑터로 연결되어 있음; 텍스트 누락 원인은 **P3-G01** 뱅크 적재 누락) |
| **`SERVER-ONLY-DEAD` (네이티브·서버 도달 불가)** | **1** | `NetMenu s20` (SMS 동의: 네이티브 `LoadFrame_Finalize @0x6d840` 및 `Title_goNextState @0x3fef4` 무조건 분기 우회로 실제 UI 도달 불가 + `t/T_NET` 누락 `P3-G01` 정적 영향; Pass-1 Row 12가 오인한 `s30` 정정) |

*(Pass-2 집계: `27 REAL-NATIVE + 5 DEGRADED + 8 NOT-TESTED + 0 WIREFRAME-STUB + 0 NOT-WIRED + 1 SERVER-ONLY-DEAD = 41` 분류 항목)*

### 1.2 결함 심각도 집계 (Severity Counts)

| 심각도 | 건수 | 결함 ID | 2차 검증 상태 요약 |
| --- | :---: | --- | --- |
| **`P0-Blocker`** | **0** | - | - |
| **`P1-Major`** | **3** | `P3-G01`, `P3-G02`, `P3-G03` | `[V2-CONFIRMED]` 2 (`P3-G01`, `P3-G02`) / `[V2-ADDED]` 1 (`P3-G03`) / `[V2-RECLASSIFIED]` 0 / `[V2-REJECTED-NATIVE]` 0 |
| **`P2-Minor`** | **0** | - | - |
| **`P3-Polish`** | **0** | - | - |
| **합계 (Total Open)** | **3** | `P3-G01..P3-G03` | 미분류 오픈 태그 **0건** |

### 1.3 런타임 콘솔·네트워크 오류 집계 (Runtime Error Counts)

- `console.error`: **0** (Desktop 전 구간, Mobile Portrait/Landscape, `strict-original` 포함)
- `pageerror`: **0**
- HTTP `>= 400`: **0**
- 참고(`net::ERR_ABORTED`): Playwright 자동화 스크립트가 빠른 연속 화면 전환 중 인플라이트 `<audio>` 로드를 취소하면서 `assets3/audio/b547cbbe.ogg`(`S_BG_00.ogg`)에 대해 `net::ERR_ABORTED`가 **2회** 기록되었으나, 동일 리소스 직접 HTTP 요청 시 **`200` (`802,467` bytes)** 정상 응답 확인됨.

---

## 2. 플레이어 실동선 화면별 검수표 (Live Walkthrough Matrix)

모든 `PASS` 판정은 `read_file`로 직접 육안 확인한 스크린샷(`C:\Users\ergo9\.gemini\antigravity-cli\brain\0a3b3191-536b-461a-bc62-30f80e1a8861\scratch\...`)에 근거합니다.

| # | 화면 / 플로우 (Flow) | 네이티브 폼 / 클래스 (`libroomofprey3.arm32`) | 조작 도달 (`Player Reachable`) | 시각 판정 & 증거 스크린샷 (`Visual Verdict + Screenshot`) | 기능 판정 (`Functional`) | 연결 결함 (`Defects`) |
| :---: | --- | --- | :---: | --- | :---: | --- |
| 1 | 부트 / 12세이용가·EA 스플래시 | `Grade` / `EAFrame` (`0x40430`) | YES | **PASS** — `12세이용가`/`폭력성` 아이콘 & EA 원형 로고 선명. `shots_front/01_boot_splash_grade.png`, `shots_front/02_boot_splash_ea.png` | **PASS** | - |
| 2 | 타이틀 화면 (`Press Key`) | Title Screen | YES | **PASS** — 어두운 복도 배경 + 우상단 `12세이용가` 배지 + Title 폰트 연출 일치. `shots_front/03_title.png` | **PASS** | - |
| 3 | 메인 메뉴 (5개 항목 + `#설문조사`) | `MainMenu` (`0x712e0` / `0x70afc`) | YES | **PASS** — 5개 양피지 메뉴 + 우하단 `#설문조사`(APK `@0x70e88..0x70e98` `0x24` 앵커 1:1 일치). `shots_front/04_mainmenu.png` | **PASS** | - |
| 4 | 메인 메뉴 → `도움말` (8쪽) | `HelpMenu` (`0x52cdc` / `0x528d0`) | YES | **PASS** — 8개 탭 아이콘, 빨간 제목/본문 줄바꿈 및 `Back` 접힘 정상. `shots_front/05_help_p1.png` | **PASS** | - |
| 5 | 메인 메뉴 → `환경설정` (사운드/그래픽/속도/진동/데이터관리) | `OptMainMenu` (`0x557a8` / `0x55e38`), `OptSndMenu` (`0x53aac`), `OptGrpMenu` (`0x52ee4`), `OptSpdMenu` (`0x52dd8`) | YES | **VISUAL PASS / AUDIO FAIL** — `OptMain`/`OptGrp`/`OptSpd`/진동 및 `OptSnd` `<audio>.volume` `1->0` 조절 정상이나, **`OptSndMenu` 방문 후 `Escape` 복귀 시 `MainMenu` `bgm:0` 영구 무음(`P3-G03`)** (2차: `10_opt_main.png`, `11_opt_snd_before.png`, `12_opt_snd_all_off.png`, `12b_mainmenu_after_optsnd_silent.png`, `13_opt_grp.png`, `14_opt_spd_edited.png`, `15_opt_vibe_toggled.png`). | **FAIL** (`OptSnd` BGM 소실) | **`P3-G03`** |
| 6 | 환경설정 → `게임데이터관리` (`NetMenu s30/s31`) | `NetMenu` (`0x80aa4` state `30`, `31`) | YES | **PASS** — `연결` 헤더 + `1. 데이타 저장하기` -> 미보유 시 `저장된 데이타가 없습니다.` `OK` 정상 표시. `shots_front2/02_datamgmt_net_s30.png`, `shots_front2/03_datamgmt_net_s31.png` | **PASS** | - |
| 7 | 메인 메뉴 → `게임문의` | `InqueryMenu` (`0x6f804` / `0x6f474`) | YES | **PASS** — `v.1.0.2`, `일렉트로닉아츠코리아(유)`, `TEL 02-559-8787`, 웹/메일 문구 클리핑 없음. `shots_front/11_inquiry.png` | **PASS** | - |
| 8 | 메인 메뉴 → `커뮤니티` / `랭킹보기` 허브 | `CommMenu` (`0x70198`), `RankMain` (`0x6ff94`) | YES | **PASS** — `랭킹보기`/`아이템 구매` 및 `종합랭킹`/`타임어택랭킹` + 하단 설명 정상. `shots_front/12_comm.png`, `shots_front/13_rankmain.png` | **PASS** | - |
| 9 | 커뮤니티 → `종합랭킹` / `타임어택랭킹` 보드 (`NetMenu s3/s4`) | `NetMenu` (`0x80aa4` state `3`, `4`) | YES | **FAIL** — 1~3위 행 및 하단 요약(`0`, `0%`, `\|`)의 `t/T_NET` 접미어(`1st`/`2nd`/`3rd`/`위`/`미해결`/`기록없음`) 공백 누락. `shots_front3/02_rank_comp_s3.png`, `shots_front3/04_rank_time_s4.png` | **FAIL** | **`P3-G01`** |
| 10 | 커뮤니티/게임시작 → `아이템 구매` (`CashMain` & `NetMenu s9..s12`) | `CashMain` (`0x6fbe4`), `NetMenu` (`0x80aa4` state `9..12`) | YES | **FAIL** — 가격(`500`/`700`/`1200`)만 출력되고 5개 상품명·하단 설명(`t/T_CASH[0..9]`)·예/아니오 구매 확인 문구·결과 토스트 전부 공백. `shots_front/15_cashmain.png`, `shots_front2/09_start_cashmain.png`, `shots_front2/10_cash_s9_yes.png`, `shots_front2/13_cash_s12_result.png` | **FAIL** | **`P3-G01`** |
| 11 | 메인 메뉴 `#설문조사` → `SurveyMain` | `SurveyMain` (`0x700bc` / `0x6f59c`) | YES | **PASS** — 과금 확인(`네트워크 접속시 통화료가 부과됩니다.`) 후 6슬롯 그리드 및 `2010.6.~2010.9. 기간 외에는 선택 불가능` 정상 출력(`ROP3-D1`). `shots_front/17_surveymain.png`, `shots_front/18_surveyq_or_net.png` | **PASS** (기간외 게이트) | - |
| 12 | `SurveyQ` 본문 + `NetMenu` SMS 동의(`s20`+) | `SurveyQ` (`0x809d4`), `NetMenu` (`0x80aa4` `s20`) | **NO** (둘 다 UI 미도달) | **PASS-2 정정**: Pass-1 증거 `shots_final/00_netmenu_sms_s20.png` 육안 대조 결과 SMS 동의(`s20` `T8:1..4,11`)가 아닌 **`NetMenu s30` (`게임데이터관리`, `T6:5`) 오인** 확인. 네이티브 `LoadFrame_Finalize @0x6d840` 및 `Title_goNextState @0x3fef4` 무조건 분기로 `s20` 도달 불가(데드 경로). `SurveyQ`·`s20` 모두 `t/T_SURVEY`/`t/T_NET` 누락 정적 영향. | `NOT-TESTED` (`SurveyQ`) / `SERVER-ONLY-DEAD` (`s20`) | **`P3-G01`** |
| 13 | 메인 메뉴 → `게임종료` (`QuitMenu`) & `Escape` 팩 선택기 | `QuitMenu` (`0x6f764` / `0x6f640`) | YES | **PASS** — `종료하시겠습니까? 예/아니오` 확인 후 Pack Selector(1~6 카드) 정상 복귀. `shots_coll/12_quitmenu.png`, `shots_coll/14_pack_selector.png` | **PASS** | - |
| 14 | `StartMenu` → `처음부터` / `불러오기` / `RestartMenu`·`RestartQ` | `StartMenu` (`0x8efd4`), `ContinueMenu` (`0x8c44c`), `RestartMenu` (`0x8c57c`), `RestartQ` (`0x8c4e4`) | YES | **PASS** — `처음부터`·세이브 로드(`B1 감옥 \| 류태현 \| 00:01:47`, `예` 기본선택) 및 2차 검증에서 **`RestartMenu`→`RestartQ`** (`첫 맵이 자동 저장됩니다`) 실동선 정상 확인. `60_continue_saved.png`, `60b_resumed_from_save.png`, `61_restart_menu.png`, `62_restart_q.png` | **PASS** | - |
| 15 | `StartMenu` → `게임 초기화` | `GameInit` (`0x8c3b4`), `InitComp` (`0x8e1ec`) | YES | **PASS** — 세이브 카드 상태 확인 후 `예` 실행 시 `데이터가 초기화되었습니다.` `OK` 정상 표시. `shots_coll3/04_gameinit_confirm.png`, `shots_coll3/05_gameinit_comp.png` | **PASS** | - |
| 16 | 컬렉션 리스트 (`CollMain` / `Char*` / `EndingMenu` / `MissionMenu`) | `CollMain` (`0x8e05c`), `CharMenu` (`0x34064`), `EndingMenu` (`0x8c754`), `MissionMenu` (`0x87998`) | YES | **PASS** — 달성도, `CHARACTER - 컬렉션 0/100`, `ENDING - 컬렉션 0/30`, `Mission - 컬렉션 0/20` 전부 네이티브 좌표(`CharMenu @0x33f58`) 일치. `shots_coll/01_collmain.png`, `shots_coll/02_coll_charmenu.png`, `shots_coll3/01_coll_endingmenu.png`, `shots_coll3/02_coll_missionmenu.png` | **PASS** | - |
| 17 | `KeywordMenu` (컬렉션 & 인게임 탭 1) | `KeywordMenu` (`0x6c94c` / `0x6c60c`) | YES | **VISUAL PASS / FUNCTIONAL FAIL** — `Back` 터치 탭 복귀(`shots_coll3/03_coll_after_kw_back_tap.png`) 및 `>=50ms` 홀드(`shots_game2/26_gamemenu_keyword_held_esc.png`)만 동작; `<50ms` 짧은 키 입력(`Escape`/`Enter`/`1`/`3`)은 `keyup` 시 무음 폐기됨(`shots_game2/24_gamemenu_keyword_quick_enter.png`, `25_gamemenu_keyword_quick_esc.png`). `shots_coll/05_coll_keyword.png`, `shots_game2/23_gamemenu_tab1_keyword.png` | **FAIL** | **`P3-G02`** |
| 18 | 오프닝 시퀀스 (면책·대사·Skip·선택지·프로필 획득) | `StartConfirm` / Opening Event (`EventMgr`) | YES | **PASS** — 빨간 면책 문구, `???` 대사, `Skip` 터치 빠른 진행, `[기본 조작]` `본다/보지 않는다`, `안승범 : 용의자 프로필 입수` 전부 정상. `shots_game/05_room1_banner.png`, `shots_game2/04_opening_dialogue_full.png`, `05_opening_after_skip_tap.png`, `06_opening_choice.png`, `07_opening_popup.png` | **PASS** | - |
| 19 | 방 탐색 / 핫스팟 / 대사 / 룸 1 퍼즐 돌파 → 룸 2 (`감옥복도`) 진입 | `GameFrame` (`0x4f808`), `EventMgr` (`0x49878`) | YES | **PASS** — 2차 실플레이에서 철창·침대(`동전`+`고무밴드`)·환풍구·조합(`조합의 기본` 달성)·`이빠진 열쇠`·안승범 전달(`전달의 기본` 달성)·철창 해금 후 **Room 2 (`감옥복도`, `map=2`) 도보 진입** 정상 완료(단, 탐색 idle에서 `<5ms` 짧은 키는 `GameFrame_KeyReleased @0x511fc` 원작 동작으로 미수신). `r2_00`..`r2_07_room2_corridor.png` | **PASS** | - |
| 20 | 인게임 HUD (`1/3/7/4/Menu`) & `QuickMenu` (분해/조합/전달/장착) | `QuickMenu` (`0x89dbc`), `MiniMap` (`0x86e04`), `MissionMenu` (`0x87998`) | YES | **PASS** — HUD 바(`Menu`, `Mission` `달성도 0/20`, `미니맵 사용 불가 상태입니다`), `02/16 수갑` 장착(`사용할 방법은 없다`) 및 2차 실플레이의 `동전`+`고무밴드` 조합(`r2_03_merge_coin.png`)·`이빠진 열쇠` 전달(`r2_05_pass_key.png`) 전부 정상. `39_hud_mission.png`, `40_hud_minimap.png`, `41_quickmenu_inven.png`, `r2_03a`..`r2_05b` | **PASS** | - |
| 21 | 인게임 `GameMenu` 5개 탭 (`Char*`/`Keyword`/`TimeLine`/`Option`/`System`) | `GameMenu` (`0x59108`), `Char*`, `TimeLine` (`0x54ef4`), `Opt*`, `SysMenu` (`0x555cc`) | YES | **PARTIAL FAIL** — `CharMenu`/`CharInfo`, `TimeLine`(리프 `<50ms` `'3'` 점프 `ROP3-B28` PASS: `52b`→`53_gm_tab3_opt.png`), `System`(`Help`/`QuickSave`/`QuitGame`) 정상이나, **Tab 1 `KeywordMenu`(`P3-G02`)** 및 **Tab 3 `OptSndMenu -> Escape` 후 `bgm:1` 영구 무음(`P3-G03`: `53b`→`54b`→`55_gm_tab4_sys.png`)** 확인. | **FAIL** (Tab 1·Tab 3) | **`P3-G02`**, **`P3-G03`** |
| 22 | `QuickSave` → 전체 페이지 리로드(`page.reload()`) 영속성 & `게임종료 -> MainMenu` 복귀 | `QuickSave` (`0x530cc`), `QuitGame` (`0x526e8`) | YES | **PASS** — `저장완료` 후 `page.reload()` -> `불러오기 -> 예`로 Room 1 (`map=1`, 아이템 `[54, 0]`) 및 변경한 `게임속도` 슬라이더(`4->3`) 모두 완벽 복원; `게임종료 -> 예` 시 타이틀이 아닌 `MainMenu`로 정상 복귀. `shots_final/02_sys_savedone.png`, `shots_final/03_reload_restored_room1.png`, `shots_final/04_reload_optspd_persisted.png`, `shots_final/05_returned_to_mainmenu.png` | **PASS** | - |
| 23 | 모바일 터치 레이아웃 (`412x915` 세로 & `844x390` 가로) | `ROP3_DESCRIPTOR` (`240x400`) + `ROP3_HUD_TOUCH_ZONES` | YES | **PASS** — 두 뷰포트 모두 가로/세로 오버플로우 `0`, 터치 전용(`hasTouch: true, isMobile: true`) 메인메뉴/Room 1/HUD/QuickMenu(하단 `Back` 포함) 정상 작동, 콘솔·네트워크 오류 `0`. `shots_mobile/m_port_02_mainmenu.png`, `m_port_04_room1_idle_hud.png`, `m_port_05_quickmenu.png`, `m_land_02_mainmenu.png`, `m_land_04_room1_idle_hud.png`, `m_land_05_quickmenu.png` | **PASS** | - |
| 24 | 듀얼 모드 대조 (`?game=3&patchMode=strict-original`) | Boot / Front Menu (`core/patches/policy.js`) | YES | **PASS** — Title/MainMenu/StartMenu 부트·렌더링 정상 및 `OptSndMenu -> Escape` 시 `bgm:0` 정상 복구 확인(`patched` 모드 `P3-G03` 대비 대조), 콘솔/페이지/HTTP 오류 `0`. `strict_01_title.png`, `strict_02_mainmenu.png`, `strict_03_startmenu.png` | **PASS** | - |
| 25 | 미도달 흐름 (`MiniGame` 16종 / `Battle` / `GameOver` / `Credits` / `RestartSaved` / 해금 후 `KeywordDscMenu`·`EndDscMenu`) | `MiniGame` (`0x7d0f0`), `RestartSaved` (`0x8e280`), `EndDscMenu` (`0x8c338`), `KeywordDscMenu` (`0x6b6d8`) | NO (진행 조건 미도달) | **NOT-TESTED (Live)** — 2차에서 `RestartMenu`/`RestartQ` 및 Room 2 진입까지 검증 완료; 룸 2 이후 이벤트·엔딩·미니게임 미진입으로 해당 실화면만 미캡처(`minigame.js`, `battle.js`, `gameover.js`, `credits.js`, `notebook.js` 정적 구현 존재). | **`NOT-TESTED`** | - |

---

## 3. 코드·네이티브 정합성 전수 스캔 (Static & Native Blind-Spot Audit)

### 3.1 네이티브 APK 폼 ↔ 웹 구현 1:1 대조표

`tools/apk-kb/query.mjs --pack 3` 및 `libroomofprey3.arm32` 디스어셈블리로 추출한 **37개 `*_OnMsgOpen` / 36개 `*_checkTouchPoint`**, **44개 `NetMenu` 상태(`0..43`)**, **16개 `MiniGame` 슬롯(`0..15`)**과 `src/packs/rop3/` 모듈 매핑 요약입니다.

| 네이티브 심볼 (`libroomofprey3.arm32`) | OnMsgOpen 주소 | checkTouchPoint 주소 | 웹 대응 모듈 (`src/packs/rop3/`) | 상태 요약 |
| --- | --- | --- | --- | --- |
| `EAFrame` | `0x40430` | - | `index.js`, `core/boot.js` | `REAL-NATIVE` (라이브 PASS) |
| `MainMenu` | `0x712e0` | `0x70afc` | `render/mainmenu.js`, `ui/index.js` | `REAL-NATIVE` (라이브 PASS) |
| `StartMenu` / `ContinueMenu` / `GameInit` / `InitComp` | `0x8efd4` / `0x8c44c` / `0x8c3b4` / `0x8e1ec` | `0x8eb14` / `0x8c268` | `render/frontmenu.js`, `ui/saves.js` | `REAL-NATIVE` (라이브 PASS) |
| `RestartQ` / `RestartMenu` / `RestartSaved` | `0x8c4e4` / `0x8c57c` / `0x8e280` | `0x8e4d4` / `0x8c268` | `render/frontmenu.js`, `ui/saves.js` | **`REAL-NATIVE` (`RestartMenu`/`RestartQ` 2차 실동선 PASS; `RestartSaved` 최종 확정만 `NOT-TESTED`)** |
| `HelpMenu` / `InqueryMenu` / `QuitMenu` | `0x52cdc` / `0x6f804` / `0x6f764` | `0x528d0` / `0x6f474` / `0x6f640` | `render/secondary.js`, `render/frontmenu.js` | `REAL-NATIVE` (라이브 PASS) |
| `OptMainMenu` / `OptSndMenu` / `OptGrpMenu` / `OptSpdMenu` | `0x557a8` / `0x53aac` / `0x52ee4` / `0x52dd8` | `0x55e38` / `0x538f0` / `0x525f8` / `0x52458` | `render/optmenu.js`, `render/menu.js`, `core/audio-policy.js` | `OptMain`/`OptGrp`/`OptSpd` `REAL-NATIVE`; **`OptSndMenu` `DEGRADED` (`P3-G03`)** |
| `CommMenu` / `RankMain` / `SurveyMain` | `0x70198` / `0x6ff94` / `0x700bc` | `0x7049c` / `0x70394` / `0x6f59c` | `render/frontmenu.js`, `render/netmenu.js` | `REAL-NATIVE` (라이브 PASS) |
| `CashMain` / `SurveyQ` / `NetMenu` (`0..43`) | `0x6fbe4` / `0x809d4` / `0x80aa4`(touch) | `0x6f4f8` / `0x80158` / `0x80aa4` | `render/netmenu.js`, `render/netmenu-draw.js`, `ui/index.js`, `ui/offline-service.js` | **`DEGRADED` (`P3-G01`: `t/T_CASH`·`t/T_NET`·`t/T_SURVEY` 누락; `s20` 네이티브 데드 경로)** |
| `CollMain` / `CharMenu` / `CharInfoMenu` / `CharDscMenu` / `EndingMenu` / `MissionMenu` / `EndDscMenu` | `0x8e05c` / `0x34064` / `0x329c4` / `0x320e4` / `0x8c754` / `0x87998` / `0x8c338` | `0x8c1bc` / `0x33c0c` / `0x323ec` / `0x31ebc` / `0x8c614` / `0x866d4` / `0x8bbec` | `render/collection.js`, `render/notebook.js`, `render/secondary.js` | `REAL-NATIVE` (`EndDscMenu` 해금 후 본문만 `NOT-TESTED`) |
| `KeywordMenu` / `KeywordDscMenu` | `0x6c94c` / `0x6b6d8` | `0x6c60c` / `0x6ab08` | `render/notebook.js`, `index.js` | **`DEGRADED` (`P3-G02`: `<50ms` 키 입력 유실; `KeywordDscMenu` 해금 본문 `NOT-TESTED`)** |
| `GameMenu` / `TimeLine` / `SysMenu` / `QuickSave` / `QuitGame` | `0x59108` / `0x54ef4` / `0x555cc` / `0x530cc` / `0x526e8` | `0x565d8` / `0x55fa4` / `0x55cf8` / `0x52444` / `0x52388` | `render/menu.js`, `render/notebook.js`, `ui/saves.js` | `REAL-NATIVE` (라이브 PASS) |
| `GameFrame` / `EventMgr` / `QuickMenu` / `MiniMap` | `0x89dbc`(QuickMenu) / `0x86e04`(MiniMap) | `0x4f808` / `0x49878` / `0x87af8` / `0x86604` | `render/quickmenu.js`, `render/secondary.js`, `index.js` | `REAL-NATIVE` (라이브 PASS) |
| `MiniGame` (`0..15`) | - | `0x7d0f0` | `core/minigames/index.js`, `render/minigame.js` | `NOT-TESTED` (라이브 미도달; 정적 구현 존재) |

### 3.2 스텁 / 와이어프레임 / 디버그 아웃라인 / 비동기 레이스 정적 점검

1. **`strokeRect` / `fillRect` 스탠드인 감사**:
   - `src/packs/rop3/ui/index.js:206` 의 `strokeRect` 1건은 `Continue` / `GameInit` 세이브 프리뷰 1px 테두리로, 네이티브 `DM_DrawRectRGB` 호출과 정확히 일치함 (디버그 히트박스 아님).
   - `src/packs/rop3/render/details.js:167` 의 `marker-only` 코드는 실제 런타임이 `render/notebook.js` 를 사용하므로 실행 경로에 포함되지 않음.
   - `offlineForm`, `not-wired`, `refused`, `standin`, `placeholder`, `TODO` 기반의 기능 미구현 UI 스텁은 전무함.
2. **네이티브 진정성 검증 (오탐 방지 기록 — Non-Bugs Verified Against ARM32 APK)**:
   - **`MainMenu` 우하단 `#설문조사` 위치**: 화면 우측 가장자리에 바짝 붙어 보이나, `MainMenu_Render` (`0x70e88..0x70e98`)가 앵커 `0x24`로 `(lcdW, lcdH)`에 그리는 네이티브 원작 좌표와 1:1 일치함.
   - **`CharMenu` / `KeywordMenu`의 `- 컬렉션` Y 좌표 및 탭 간격**: `CharMenu_Render` (`0x33f58..0x33f84`) 및 `KeywordMenu_Render` (`0x6c89c..0x6c8c8`, `CY - 0x44 = 132` vs `KeywordMenu_drawTab` `@0x6b3a8..0x6b3dc` `135`)와 1:1 일치함.
   - **`StartMenu -> 처음부터` 직후 세이브 상태**: 새 게임 시작 즉시 `map=0` 프롤로그 세이브(`B1 감옥 | 류태현 | 00:00:00`)가 기록되며, Room 1 진입 전 리로드 시 `GameData_loadDataType(0)` 원작 동작대로 오프닝(`map=0`)부터 재개됨.
   - **세이브 없을 때 `ContinueMenu`**: 네이티브 `GameData_isLoadGDExist` (`0x4d53c`) -> mode `0` (`0x4e980`) 동작대로 새 게임 오프닝으로 정상 폴백됨.
   - **`Wait:select` 중 `GameMenu` 탭 잠금**: `GameMenu_isMovableSelect` (`0x55ab0`) 원작 규칙대로 탭 `> 2` (`OptMainMenu`/`SysMenu`) 잠금이 정상 동작함.
   - **`SurveyMain` 기간 외 잠금**: `ROP3-D1` 로컬 날짜 정책에 따라 `"2010.6.~2010.9. 기간 외에는 선택 불가능"` 을 네이티브 규격대로 표시함.
   - **`GameFrame_KeyReleased @0x511fc` 및 `OptSndMenu_KeyPressed @0x59a9c` 디스어셈블리 대조**:
     - `GameFrame_KeyReleased @0x511fc` (`@0x51250..0x51280`) 는 `<50ms` 프레임 틱 전 키 릴리즈 시 `_iKeyCode := -9998` 로 래치를 초기화하는 원작 동작과 일치함(탐색 idle에서 `<5ms` 짧은 키 입력은 원작도 드롭하며 `>=50ms` 홀드 또는 HUD 터치 영역으로 동작).
     - `OptSndMenu_KeyPressed @0x59a9c` (`-16` CLR 분기 `@0x59bec`) 은 비게임(`@0x59c14`)과 인게임(`@0x59d84`) 모두 **`SM_PlayBg(1)` 을 무조건 호출**해 BGM을 복원하나, 웹 `patched` 모드(`ROP3-B25`)는 이를 억제해 **`P3-G03`** 을 유발함 (`strict-original`은 정상 복원).
     - `LoadFrame_Finalize @0x6d7e0` (`@0x6d840: b #0x6d858`) 및 `Title_goNextState @0x3fedc` (`@0x3fef4: b #0x3ff10`) 는 네이티브에서도 SMS 동의(`NetMenu s20`) 경로를 무조건 우회함.
3. **비동기 자산 로드 / `rop3Content` 불일치 (`P3-G01`)**:
   - `src/packs/rop3/index.js:393-395` 에서 `shell-records.json` 의 **7개 뱅크(`ROP3_SHELL_TEXT_BANKS`)** 만 `rop3Content` 에 적재하고 끝내며, 뒤이어 `core/boot.js:256,3427` 에서 로드되는 `public/assets3/content.json` (`textBanks` 총 **13개 뱅크**) 의 `t/T_CASH` (40개), `t/T_NET` (12개), `t/T_SURVEY` (40개) 로 갱신·병합하지 않음.
4. **오디오·세이브·모바일·듀얼모드 정합성**:
   - **오디오 (`public/assets3/manifest.json`)**: 총 `1,411` 레코드 (`1,653` 이미지, `49` 오디오 OGG = BGM `16` + SFX `33`). `S_BG_00.ogg` (`b547cbbe.ogg`) HTTP `200` (`802,467` B) 확인.
   - **세이브·옵션 영속성**: `SysMenu -> 저장하기` 및 `OptSpd` 슬라이더(`4->3`) 변경 후 `page.reload()` 시 `map=1`, `items=[54,0]` 및 `OptSpd=3` 모두 정상 복원됨.
   - **모바일 뷰포트 (`412x915`, `844x390`)**: WebGL 캔버스 `0,0,412x915` (`wrap={"x":0,"y":114,"w":412,"h":686.7}`), `0,0,844x390` (`wrap={"x":305,"y":0,"w":234,"h":390}`), 둘 다 `FIT_OK`, 클리핑·오버플로우 없음.

---

## 4. 결함 상세 목록 (Defect Register — P3-G01 ~ P3-G03)

### [P3-G01] `t/T_CASH`, `t/T_NET`, `t/T_SURVEY` 텍스트 뱅크 미적재로 상점·랭킹·설문 문구 공백 출력

- **ID**: `P3-G01`
- **Severity**: `P1-Major`
- **Category**: Content Hydration / Asset Text Bank Parity
- **Status**: **`[V2-CONFIRMED]`** *(Pass-1 미결 → Pass-2 실동선·정적 코드 100% 재현 및 확인; `CashMain` 통화 접미사 `"원"` 누락 동반 확인, `NetMenu s20` 데드 경로 정정은 Section 2 Row 12 반영)*
- **Symptom + Pure Player Repro**:
  1. `http://127.0.0.1:4180/?game=3` 접속 후 Title → MainMenu 진입.
  2. `커뮤니티 → 아이템 구매` (또는 `게임시작 → 아이템 구매`) 진입 시 5개 항목의 체크박스와 가격(`500, 500, 500, 700, 1200`)만 표시되고 상품명 5줄·통화 접미사(`"원"`)·하단 설명 영역이 전부 공백으로 출력됨. 구매 확인(`예/아니오`) 모달(`s9..s11`)과 구매 결과 화면(`s12`)에서도 안내 문구·가격 경고·완료/실패 메시지가 전부 공백임.
  3. `커뮤니티 → 랭킹보기 → 종합랭킹` (`s3`) 또는 `타임어택랭킹` (`s4`) 진입 시 상단 1~3위 행 레이블 및 하단 요약(`0`, `0%`, `|`)의 순위 접미어/상태 문구(`1st`/`2nd`/`3rd`/`위`/`미해결`/`기록없음`)가 공백으로 누락됨.
- **Screenshot Visual Observation**:
  - Pass-1: `C:\Users\ergo9\.gemini\antigravity-cli\brain\0a3b3191-536b-461a-bc62-30f80e1a8861\scratch\shots_front\15_cashmain.png`, `shots_front2\10_cash_s9_yes.png`, `shots_front2\13_cash_s12_result.png`, `shots_front3\02_rank_comp_s3.png`, `04_rank_time_s4.png`.
  - Pass-2 재현: `C:\Users\ergo9\.gemini\antigravity-cli\brain\d1c301e0-9ed4-4174-8af4-09150aaf0d2d\scratch\shots_v2\21_rank_comp_s3.png`, `22_rank_time_s4.png`, `23_cashmain.png`, `24_cash_s9.png`, `25_cash_s10.png`, `26_cash_s11.png`, `27_cash_s12.png`, `27b_cashmain_after_buy.png` 전부 동일하게 상품명/설명/통화(`원`)/확인창/결과/순위 접미어 공백 재현.
- **Root Cause**:
  - `src/packs/rop3/index.js:389-398` 가 부트 초기 `fetchJson('shell-records.json')` 로 `loadShellTexts(shell).banks` (`ROP3_SHELL_TEXT_BANKS` 7개 뱅크)만 `rop3Content = { textBanks: ... }` 에 대입하고, 이후 `src/packs/rop3/core/boot.js:256,3427` 이 `public/assets3/content.json` 의 전체 `textBanks` (`13`개 뱅크)를 로드한 뒤에도 `rop3Content` 를 갱신·병합하지 않음.
  - 실제 `public/assets3/content.json` 에는 `t/T_CASH` (40개), `t/T_NET` (12개), `t/T_SURVEY` (40개) 가 모두 존재하나(`t/T_MINI`, `t/T_TOUCH_MINI`는 `linked-text.json` 경로인 `index.js:5701-5786`에서 별도 적재됨), `src/packs/rop3/ui/index.js:1893,2236,2241` (`bankText(ctx.content?.(), bank, id) ?? ''`) 및 `render/netmenu-draw.js:95,103,116,123,128,136-137,170-171,174,186,190-194` 가 `rop3Content` 만 조회하여 전부 빈 문자열을 받음. (네이티브 `CashMain @0x6fbe4`, `RankMain @0x6ff94`, `SurveyQ @0x809d4`, `NetMenu_checkTouchPoint @0x80aa4`)
- **Canonical Structural Fix Blueprint**:
  - 별도 하드코딩 문자열이나 레거시 호환 래퍼를 추가하지 않고, **단일 정본 텍스트 뱅크 소스**를 유지하도록 구조 수정:
    1. `rop3.pack3.contentJson.textBanks` (13개 전 뱅크)가 로드되는 시점(`core/boot.js` 또는 `index.js` 초기화 합류 지점)에 `rop3Content.textBanks` 를 단일 정규 소스(`content.json` 전 뱅크)로 교체/하이드레이션하거나, `shell-records.json` 생성 파이프라인과 런타임 `content.json` 뱅크 공급 경로를 하나로 통합해 `t/T_CASH`, `t/T_NET`, `t/T_SURVEY` 가 부트 직후 `ctx.content().textBanks` 에 항상 포함되게 만듭니다.

---

### [P3-G02] `KeywordMenu` (`In-game` & `Out-of-game`) 에서 짧은(`<50ms`) 키 입력 `Escape`/`Enter`/`1`/`3` 무음 유실

- **ID**: `P3-G02`
- **Severity**: `P1-Major`
- **Category**: Input Handling / Incomplete `ROP3-B28` Patch
- **Status**: **`[V2-CONFIRMED]`** *(Pass-1 미결 → Pass-2 인게임·컬렉션 실동선 재현 및 `ROP3-B28` 누락 확정; 단, Pass-1의 "네이티브 `KeywordMenu_KeyProc`은 키 누름 시 즉시 처리" 설명은 오기였으며 실제 네이티브 `KeywordMenu_KeyReleased @0x6b7ec` 도 `-9998`로 초기화함을 ARM32 디스어셈블리로 교정)*
- **Symptom + Pure Player Repro**:
  1. `게임시작 → 컬렉션 리스트 → 키워드 파일` 진입 후 일반 키보드 타건 속도로 `Escape` 또는 `1`/`3` 키를 짧게(`<50ms`) 누르고 떼면 아무 반응 없이 `KEYWORD` 화면에 고정됨 (`Back` 터치 또는 `>=150ms` 길게 누른 `Escape` 는 정상 동작).
  2. 동일 증상이 인게임 `Menu → Tab 1 (Keyword)` 에서도 재현됨: 짧은 `<50ms` `Escape`/`1`/`3` 입력이 무시(`rop3MenuKey: "leaf:keyword:keyword:key:3:queued"`)되어 창이 닫히거나 탭이 전환되지 않음.
  3. 반면 형제 화면인 인게임 `Tab 2 TimeLine` 리프 내부에서는 `ROP3-B28` 패치로 `<50ms` `'3'` 입력이 `Option` 탭으로 정상 점프함 (`52b_gm_timeline_leaf.png` -> `53_gm_tab3_opt.png`).
- **Screenshot Visual Observation**:
  - Pass-1: `shots_game2/23_gamemenu_tab1_keyword.png` → `24_gamemenu_keyword_quick_enter.png` → `25_gamemenu_keyword_quick_esc.png` → `26_gamemenu_keyword_held_esc.png`.
  - Pass-2 재현: `C:\Users\ergo9\.gemini\antigravity-cli\brain\d1c301e0-9ed4-4174-8af4-09150aaf0d2d\scratch\shots_v2\49_gm_tab1_keyword.png` → `50_gm_keyword_after_short_keys.png` (인게임 `KeywordMenu` 멈춤) & `67_coll_keyword.png` → `67b_coll_keyword_after_short.png` (컬렉션 `KeywordMenu` 멈춤), 대조 `52b_gm_timeline_leaf.png` → `53_gm_tab3_opt.png` (`TimeLine` `<50ms` `'3'` 정상).
- **Root Cause & Native Verification**:
  - **네이티브 교정 (`libroomofprey3.arm32`)**: `KeywordMenu_KeyPressed @0x6b958` 는 방향키만 즉시 처리하고 `-16`/`-5`/`0x31`/`0x33`/`0x35` 는 `_iKeyCode` 에 래치한 뒤 `KeywordMenu_KeyProc @0x6cdfc` 에서 소비하며, **`KeywordMenu_KeyReleased @0x6b7ec..0x6b824` (`@0x6b810..0x6b81c`) 는 `mvn r2,#0x2700; sub r2,#0xe` (`-9998`)** 로 `_iKeyCode` 를 초기화함 — 이는 **`TimeLine_KeyReleased @0x53f2c..0x53f64` 와 바이트 단위로 동일함**.
  - **패치 불균형 (`ROP3-B28`)**: `docs/rop3-original-bug-fixes.md` 의 `ROP3-B28` (`P3-S06-R2-10`) 은 50ms 미만 짧은 키 입력 유실을 원작 버그로 판정해 `TimeLine` (`src/packs/rop3/index.js:6711-6726`, `render/notebook.js:1311-1319` `releaseTimelineDeferredHold`) 만 수정했으나, 동일 구조의 `KeywordMenu` 는:
    - 인게임 (`src/packs/rop3/index.js:2421-2432, 2467-2480`): `rop3NbHold` 를 만들고도 `rop3NbKeyRelease` 가 `releaseTimelineDeferredHold` 만 실행한 뒤 `rop3NbHold = null` 로 폐기함.
    - 컬렉션 (`src/packs/rop3/index.js:3751-3756, 3806-3817`): `rop3CollHold` 를 만들고도 `rop3CollKeyRelease` 가 실행 없이 `rop3CollHold = null` 로 폐기함.
- **Canonical Structural Fix Blueprint**:
  - `rop3NbKeyRelease` / `rop3CollKeyRelease` 에 개별 `if` 분기를 덧붙이지 않고, **단일 공용 노트북(`TimeLine` + `KeywordMenu`) 릴리즈 디스패처** (`releaseNotebookDeferredHold`)로 통합하거나 `KeywordMenu` 도 `TimeLine` 과 동일하게 `ROP3-B28` 표준 경로에서 지연 홀드 확정 실행을 타도록 일원화합니다.

---

### [P3-G03] `OptSndMenu` 방문 후 `Escape` 복귀 시 Out-of-Game(`MainMenu`) 및 In-Game(`Room`) BGM 영구 소실 (`ROP3-B25` 오작동)

- **ID**: `P3-G03`
- **Severity**: `P1-Major`
- **Category**: Audio Policy / Patch Regression (`ROP3-B25`)
- **Status**: **`[V2-ADDED]`** *(Pass-2 독립 검증에서 `OptSndMenu` 실제 오디오 출력 전수 추적 및 `strict-original` 대조로 신규 발견)*
- **Symptom + Pure Player Repro**:
  1. **Out-of-Game (`MainMenu`)**: `http://127.0.0.1:4180/?game=3` (기본 `patched` 모드) 진입 → Title(`bgm:0` 재생) → `MainMenu`(`bgm:0` 재생) → `환경설정` → `사운드 설정` (`OptSndMenu`, `음량/배경음/효과음 [O, O, O]`) → 설정 변경 유무와 무관하게 `Escape` → `Escape` 로 `MainMenu` 복귀.
     - **결과**: `MainMenu` BGM(`bgm:0`) 이 **영구 무음(`rop3AudioBgm: "silent"`, `playingBgmIdx: null`, `clipLoaded: false`, `bgmDetails: []`)** 이 되며 다른 화면 진입 전까지 재생되지 않음. (`OptSndMenu` 에서 `음량 OFF` 토글 자체는 `<audio>.volume` `1->0` 을 변경하나 복귀 시 BGM 복구 불가).
     - **`strict-original` 대조**: `?game=3&patchMode=strict-original` 에서 동일 경로 실행 시 `OptSndMenu -> Escape` 즉시 **`rop3AudioBgm: "bgm:0"` 정상 복구**됨.
  2. **In-Game (`GameMenu -> Tab 3 Option -> OptSndMenu`)**: Room 1 탐색 중(`bgm:1` 재생) → `Menu` → `Tab 3 (OPTION)` → `사운드 설정` 진입(이 시점에 `bgm:1` 정지) → 변경 없이 `Escape` 또는 `음량 OFF->ON` 재설정 후 `Escape` 로 `OptMainMenu` / `Tab 4` / 게임 복귀.
     - **결과**: `volumeLevel: 5`, `bgmEnabled: true`, `requestedBgmIdx: 1` 임에도 **`rop3AudioBgm: "silent"`, `clipLoaded: false`, `playingBgmIdx: null`, `bgmArmed: false`** 로 인게임 룸 BGM(`bgm:1`) 역시 영구 무음 유지됨.
- **Screenshot Visual & Audio Telemetry Observation**:
  - `C:\Users\ergo9\.gemini\antigravity-cli\brain\d1c301e0-9ed4-4174-8af4-09150aaf0d2d\scratch\shots_v2\11_opt_snd_before.png` → `12_opt_snd_all_off.png` → `12b_mainmenu_after_optsnd_silent.png`: `MainMenu` 복귀 후 `rop3AudioBgm: "silent"` (`requestedBgmIdx: -1, loadedBgmIdx: 0, clipLoaded: false, playingBgmIdx: null`).
  - `C:\Users\ergo9\.gemini\antigravity-cli\brain\d1c301e0-9ed4-4174-8af4-09150aaf0d2d\scratch\shots_v2\53_gm_tab3_opt.png` (`bgm:1`) → `53b_gm_optsnd_before.png` (`음량 [O]`) → `54_gm_optsnd.png` → `54b_gm_optsnd_restored.png` (`음량 [O]`) → `55_gm_tab4_sys.png` (`silent`): `Escape` 복귀 후 `playingBgmIdx: null`, `clipLoaded: false` 로 인게임 BGM 미복구.
  - `strict_02_mainmenu.png` / `audit_v2_part3.mjs`: `strict-original` 에서는 `OptSnd -> Escape` 후 `bgm:0` 정상 재생 확인.
- **Root Cause & Native Verification**:
  - **네이티브 (`libroomofprey3.arm32`)**: `OptSndMenu_KeyPressed @0x59a9c` 의 `-16` (`CLR`) 분기 `@0x59bec` 은 `_bInGame == 0` (`@0x59c00..0x59c18`) 과 `_bInGame != 0` (`@0x59d70..0x59d88`) 모두 **`SM_PlayBg(1)` (`bl #0x8a564`) 을 무조건 호출**해 직전 BGM 을 복원함.
  - **웹 포트 (`src/packs/rop3/core/audio-policy.js:470-476`, `isOptionsCloseSuppressed`)**:
    - `ROP3-B25` `audio:optionsCloseSilent` 가 `s.requestedBgmIdx < 0` 이면 `restoreLoadedBgm` 을 무조건 억제하는데, Out-of-game(`Title`/`MainMenu`) 은 `initialRoP3AudioState()` (`line 213`) 에서 `requestedBgmIdx === -1` 로 시작하므로 `MainMenu -> OptSndMenu -> Escape` 복귀 시 항상 `loadedBgmIdx: 0` 복원이 차단됨.
    - 또한 In-game 진입 시 `OptSndMenu_OnMsgOpen` 에서 정지(`clipLoaded: false, playingBgmIdx: null`)된 `bgm:1` 도 `OptSndMenu` / `OptMainMenu` 닫기 흐름에서 재로드·재생되지 않음.
- **Canonical Structural Fix Blueprint**:
  - 임시 예외 플래그나 재시작 훅을 덧대지 않고, `audio-policy.js` 의 옵션 닫기(`menu: options close`) 상태 전이를 네이티브 `OptSndMenu_KeyPressed @0x59bec` 규약과 정합되게 단일화:
    1. `isOptionsCloseSuppressed` 의 `requestedBgmIdx < 0` 억제 조건이 실제 유효 BGM 복원(`loadedBgmIdx >= 0` 및 `bgmEnabled && volumeLevel > 0`)을 막지 않도록 `MainMenu` 의 `requestedBgmIdx` / `sceneBgmIdx` 상태를 일관되게 추적하고, `OptSndMenu -> OptMainMenu` 및 `OptMainMenu -> close` 복귀 시 중단된 로드 BGM(`bgm:0` / `bgm:1`)을 단일 `restoreLoadedBgm` 경로로 정상 재개합니다 (`ROP3-B25` 원작 `SM_PlayBg(1)` 중복 재시작 억제 의도만 유지).

---

## 5. 2차 독립 검증 결과 (Independent Pass-2 Verification)

- **검증자 / 환경**: `fa-p3-v2` (Pass-1 감사자와 독립된 2차 적대적 검증). 정상 플레이어 모드 `http://127.0.0.1:4180/?game=3` (`?inspect=1` 및 host/VM 점프 훅 전혀 미사용) + `strict-original` 대조(`?game=3&patchMode=strict-original`).
- **실행 범위 및 런타임 무결성**:
  - Part-1 (`audit_v2_part1.mjs`, 43장), Part-2 (`audit_v2_part2.mjs`, 44장), Part-3 (`audit_v2_part3.mjs`, 모바일 `412x915`·`844x390` + `strict-original`, 17장), Room 1->Room 2 실플레이 돌파 (`audit_v2_room2.mjs`, 13장) — **총 117장** 전량 `read_file` 육안 검수 완료.
  - 전 구간 **`console.error: 0`, `pageerror: 0`, HTTP `>= 400`: 0** (모바일 터치 & `strict-original` 포함; Part-1 `abortedUrlsCount: 0`).

### 5.1 2차 주요 검증 요약 (Pass-2 Walkthrough & Native Cross-Check Highlights)

1. **룸 1(`감옥1`) → 룸 2(`감옥복도`) 실플레이어 퍼즐 돌파 확인 (`audit_v2_room2.mjs`)**:
   - 철창 조사 → 침대(`동전`, `고무밴드` 획득) → 환풍구 조사 → `QuickMenu` `동전` 장착·사용 → `QuickMenu` `동전`+`고무밴드` **조합**(`조합의 기본` 도전과제 달성) → `이빠진 열쇠` 획득 → 철창 시도 → `QuickMenu` 안승범 **전달**(`전달의 기본` 도전과제 달성, 상단 `(0,7,3)` `안승범` 아이콘 표시) → 철창 해금(열린 문 + 발자국 커서) → 도보 이동으로 **Room 2 (`감옥복도`, `map=2`)** 진입까지 소프트락 없이 완주 확인 (`r2_00`..`r2_07_room2_corridor.png`).
2. **Pass-1 Row 1~25 적대적 재검증 및 오판 정정**:
   - **`MainMenu` `#설문조사` 우하단 (`01_mainmenu.png`, `m_port_02_mainmenu.png`)**: `MainMenu_Render @0x70e74..0x70e98` (`anchor 0x24`, `(240, 400)`) 및 `62x18` PNG (`4d2eb3...png`) 대조 결과 `(178, 382)` 네이티브 1:1 일치 확인 (`PASS`).
   - **`HelpMenu` 8페이지 전체 (`02_help_p1.png`..`09_help_p8.png`)**: 8쪽 전 페이지 및 스크롤(`03_help_p2_scrolled`, `04_help_p3_scrolled`) 클리핑/줄바꿈 깨짐 없음(`PASS`).
   - **`OptSndMenu` 오디오 실출력 (`task-191`, `task-473`, `task-494`)**: `음량 OFF` 시 `<audio>.volume` 이 `1 -> 0` 으로 실제 변하는 것은 확인되었으나, **`OptSndMenu` 방문 후 `Escape` 복귀 시 Out-of-game(`bgm:0`) 및 In-game(`bgm:1`) BGM이 영구 소실되는 신규 `P1-Major` 결함 `P3-G03` 적발** (Native `OptSndMenu_KeyPressed @0x59bec` / `@0x59d84` 및 `strict-original` 은 정상 복구). Pass-1 Row 5(`PASS` -> `FAIL`), Row 21(`KeywordMenu` + `OptSndMenu` 동반 `FAIL`) 반영.
   - **`NetMenu s20` (Pass-1 Row 12 오인 정정)**: Pass-1 증거 `shots_final/00_netmenu_sms_s20.png` 육안 대조 결과 실제로는 `NetMenu s30` (`게임데이터관리`, `연결 / 1. 데이타 저장하기`) 였으며, `libroomofprey3.arm32` `LoadFrame_Finalize @0x6d840` (`b #0x6d858`) 및 `Title_goNextState @0x3fef4` (`b #0x3ff10`) 가 `s20` 을 무조건 우회하므로 `s20` 은 네이티브/웹 모두 UI 도달 불가(`SERVER-ONLY-DEAD`)임.
   - **`RestartMenu` / `RestartQ` (`61_restart_menu.png`, `62_restart_q.png`) & `Continue` 저장 복원 (`60_continue_saved.png`, `60b_resumed_from_save.png`) & `GameInit` (`70_gameinit.png`, `71_initcomp.png`)**: 세이브 보유 시 `StartMenu` 기본 커서 `불러오기`(`예` 기본선택)로 Room 1 리로드 복원 및 `RestartMenu -> RestartQ` 정상 작동 확인 (`NOT-TESTED` -> `REAL-NATIVE` 이동; `RestartSaved` 최종 수락은 미진입).
   - **`KeywordMenu` (`P3-G02`) & `GameFrame` 짧은 키 입력**: `KeywordMenu` 는 인게임(`50_gm_keyword_after_short_keys.png`)·컬렉션(`67b_coll_keyword_after_short.png`) 모두 `<50ms` 키 유실 재현 (`ROP3-B28` 누락 확정, `TimeLine` `52b->53` 은 정상). 탐색 idle `<5ms` 짧은 키 유실은 네이티브 `GameFrame_KeyReleased @0x511fc` 와 동일함을 확인.
   - **컬렉션 타이틀 경미한 자간 인접 확인 (`65_coll_char.png`)**: `CHARACTER - 컬렉션` 제목과 `- 컬렉션` 접미어 간격이 바짝 붙어 있으나 문자 판독 가능(원작 좌표 일치).

### 5.2 Pass-1 vs Pass-2 결함 감사 대조표 (Audit Reconciliation Table)

| 결함 ID | Pass-1 심각도/상태 | Pass-2 판정 | Pass-2 심각도 | 변동 및 핵심 근거 |
| --- | --- | :---: | --- | --- |
| **`P3-G01`** | `P1-Major` (1차 미결) | **`[V2-CONFIRMED]`** | `P1-Major` | `CashMain` (`23..27b`, 통화 `"원"` 포함 누락)·`Rank` `s3/s4` (`21..22`) 실동선 재현 + `index.js:389-398` 확인 (`s20` 은 Row 12 오인 정정) |
| **`P3-G02`** | `P1-Major` (1차 미결) | **`[V2-CONFIRMED]`** | `P1-Major` | 인게임(`49->50`)·컬렉션(`67->67b`) `<50ms` 유실 재현 + `TimeLine` (`52b->53`) 정상 대조; 네이티브 `KeywordMenu_KeyReleased @0x6b7ec` 설명 교정(`ROP3-B28` 편측 누락) |
| **`P3-G03`** | *(미검출)* | **`[V2-ADDED]`** | `P1-Major` | `MainMenu` (`12b`) 및 인게임 `GameMenu Tab 3` (`53b->54b->55`) `OptSndMenu -> Escape` 후 BGM 영구 무음(`ROP3-B25` 회귀; `OptSndMenu_KeyPressed @0x59bec` & `strict-original` 대조 확인) |

- **Pass-2 집계**: **`Confirmed: 2 | Reclassified: 0 | Rejected-Native: 0 | Added: 1`**
- **최종 결함 합계**: **`P0: 0 | P1: 3 | P2: 0 | P3: 0`** (**총 3건**, 미분류 오픈 태그 **0건**)

### 5.3 Pass-2 육안 검수 증거 스크린샷 링크 (Inspected Evidence)

*(모든 스크린샷은 `shots_v2/` 에 저장 및 `read_file` 로 직접 검수됨)*
- 부트/메인메뉴/도움말/네트워크·상점(`P3-G01`): `01_mainmenu.png`, `09_help_p8.png`, `21_rank_comp_s3.png`, `23_cashmain.png`, `24_cash_s9.png`, `29_survey_s5.png`
- 신규 BGM 회귀(`P3-G03`) & `KeywordMenu` (`P3-G02`) & `TimeLine` (`ROP3-B28`): `12b_mainmenu_after_optsnd_silent.png`, `50_gm_keyword_after_short_keys.png`, `53_gm_tab3_opt.png`, `54b_gm_optsnd_restored.png`, `67b_coll_keyword_after_short.png`, `strict_02_mainmenu.png`
- 저장/재시작/초기화/룸1→룸2/모바일: `60b_resumed_from_save.png`, `61_restart_menu.png`, `62_restart_q.png`, `71_initcomp.png`, `r2_03_merge_coin.png`, `r2_05b_ahn_armed_key.png`, `r2_06_door_unlocked.png`, `r2_07_room2_corridor.png`, `m_port_04_room1_idle.png`, `m_land_04_room1_idle.png`

### 5.4 Pass-2 최종 판정 (Final Sign-Off)

- **판정**: **`CONDITIONAL FAIL — REQUIRES 3 P1 FIXES BEFORE SHIP`**
  - 본편 Room 1(`감옥1`) 퍼즐 돌파 → Room 2(`감옥복도`) 진입, HUD/`QuickMenu`/`GameMenu`/저장·불러오기·재시작·초기화/모바일 터치 레이아웃 및 런타임 무결성(`0` 콘솔/페이지/HTTP 오류)은 매우 견고하게 구현되었으나, **`P3-G01`** (`t/T_CASH`·`t/T_NET`·`t/T_SURVEY` 미적재로 상점·랭킹 공백), **`P3-G02`** (`KeywordMenu` `<50ms` 짧은 키 유실), **`P3-G03`** (`OptSndMenu -> Escape` 후 비게임/인게임 BGM 영구 소실)의 **3건의 `P1-Major` 결함** 해결 후 재검증이 필요합니다. (`MiniGame`/`Battle`/`GameOver`/`Credits`/`RestartSaved`/해금 후 상세 화면 및 룸 2 이후 챕터는 `NOT-TESTED`로 유지.)
