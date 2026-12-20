# Pack 2 (`검은방 2`) 실플레이·네이티브 정합성 전수 감사 보고서

> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
> **역사적 감사 스냅샷**: 이 문서는 Wave 4 완료(`d47a9d04c`) 이전 실동선·UI 심층 감사의 Pass-1/Pass-2 기록 보존본이다. 이후 **Wave 3.5 (`cd6af6eb3`)** 및 **Wave 4 (`d47a9d04c`)**에서 `src/app.js`가 폐지되고 전 6팩(`src/packs/rop1..6/`) 호스트 모듈 분리·`PatchPolicy` 전면 게이팅·`ui-stack`/`FormTree` 계층 해소가 완료되었다. 현행 구조와 검증 기준은 [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [QA·검증](QA_AND_VERIFICATION.md)을 참조한다.
> 추가 검증은 [2026년 12월 재검증](#2026년-12월-재검증)에서 볼 수 있다.

- **감사 대상**: Pack 2 — 밀실탈출 검은방 2 (`http://127.0.0.1:4180/?game=2`, 정상 플레이어 모드 / `?inspect=1` 미사용)
- **기준 커밋**: `a051a8fdd` (`master`)
- **네이티브 기준 바이너리**: `libroomofprey2.arm32` + 스테이징 에셋 (`public/assets2/`)
- **검수 뷰포트**: Desktop `1280x800`, Mobile Portrait `412x915`, Mobile Landscape `844x390`
- **1차 감사자**: `fa-p2-audit`
- **2차 독립 검증자**: `fa-p2-v2`
- **작성일**: `2026-11-29` (`Pass-2` 교차 검증 완료)

---

## 1. 전수 검사 요약 (Executive Scoreboard)

### 1.1 네이티브 화면·서브폼 전수 분류 (`libroomofprey2.arm32` 기준 총 40개 항목)

| 분류 | 건수 | 비율 | 정의 및 비고 |
| --- | ---: | ---: | --- |
| `REAL-NATIVE` | **34** | 85.0% | 네이티브 ARM32 화면/서브폼/소유자 클래스의 렌더·입력·상태머신 실플레이 검증 완료 (`GameOver` Ending 1 & `NetManage 5->7->8` 포함; `P2-G03` 철회 반영) |
| `DEGRADED` | **2** | 5.0% | 핵심 기능은 동작하나 상태 동기화/단일 전환 프레임 결함 존재 (`Continue` `S21-11` retire 직후 `~43ms` 전환 프레임 UI 누락 [`P2-G02`, 하향 `P2-Minor`], `OptMenu` live 변경 시 `rop2OptionsApplied` 미갱신 [`P2-G04`]) |
| `NOT-TESTED` | **2** | 5.0% | 정적·네이티브 대조는 완료되었으나 정상 실플레이 동선(`map 0..8 -> GAME OVER`) 범위 내 미도달 (`MiniGame` 슬롯 `0..9` [`maps.json` `op 20` 12곳], `Credits / EventMgr_drawStaff` [`maps.json` `op 26` 6곳]) |
| `WIREFRAME-STUB` | **0** | 0.0% | 비네이티브 임시 도형/스텁 UI 없음 (`timing.js`·`minigame.js`의 `strokeRect`는 네이티브 `DM_DrawRectRGB @0x36a1c` 직역) |
| `NOT-WIRED` | **0** | 0.0% | `NetManage` KGData 업로드 체인(`states 5 -> 7 -> 8`) 실구현 및 live 동작 재확인 (`P2-G03` `[V2-REJECTED-NATIVE]`) |
| `SERVER-ONLY-DEAD` | **2** | 5.0% | 이통사/안드로이드 런타임 전용 (`Community @0x72f14`, `NotAccess @0x38584` + `ResumeApp/QuitApp_COGP`) |
| **합계** | **40** | **100.0%** | (`34 + 2 + 2 + 0 + 0 + 2 = 40`) |

### 1.2 결함 심각도 집계

| 심각도 | 건수 | 결함 ID | 상태 |
| --- | ---: | --- | --- |
| `P0-Blocker` | **0** | — | — |
| `P1-Major` | **1** | `P2-G01` | `[V2-CONFIRMED]` (`#status` `.sr-only` a11y 문구 고착) |
| `P2-Minor` | **2** | `P2-G02`, `P2-G04` | `P2-G02 [V2-RECLASSIFIED]` (`P1->P2`), `P2-G04 [V2-CONFIRMED]` |
| `P3-Polish` | **0** | — | — |
| **활성 결함 합계** | **3** | `P2-G01`, `P2-G02`, `P2-G04` | (`P2-G03` `[V2-REJECTED-NATIVE]` 철회, 2차 신규 `[V2-ADDED]` **0건**) |

### 1.3 브라우저 런타임 오류 집계 (전 실행 통합)

- **`console.error`**: **0건**
- **`pageerror`**: **0건**
- **HTTP `>= 400`**: **0건**
- **모드 정합성**: 기본 `patched` (`ROP2-B01`..`ROP2-B25` 총 25개 승인 패치) 및 `strict-original` 부트/메인메뉴 확인 완료 (`P2-G01`의 `#status` 고착은 정상 모드 공통).

---

## 2. 플레이어 실동선 화면별 검수표 (Live Walkthrough Matrix)

> 모든 스크린샷 경로는 Pass-1(`C:/Users/ergo9/.gemini/antigravity-cli/brain/d6135dd2-26c2-47e4-baa4-74fe006226c1/screenshots/`) 및 Pass-2(`C:/Users/ergo9/.gemini/antigravity-cli/brain/cfd3acd5-2d65-4bfb-8105-47474b729e9a/screenshots/`) 실캡처 후 직접 열람 검증한 파일이다. 실플레이에서 진입하지 않은 `MiniGame (0..9)` 및 `Credits`는 **예외 없이 `NOT-TESTED`** 로 분리 표기했다.

| 구간 / 화면 | 네이티브 심볼 / 클래스 | 플레이어 도달 | 시각 검수 결과 & 근거 스크린샷 | 기능 검수 결과 | 연계 결함 |
| --- | --- | --- | --- | --- | --- |
| **Pack Selector (`/`)** | 호스트 랜딩 | YES | PASS — 6개 카드 2x3(데스크톱)·3x2(모바일 가로)·1열(모바일 세로) 배치, 텍스트 잘림·겹침 없음 (`12c-after-quit-yes.png`) | PASS — 카드 `2` 클릭/터치로 `?game=2` 즉시 기동 | — |
| **Boot Grade (`GameInfo`)** | `GameInfo_SetElementFunc @0x380bc`, `GameInfo_Render @0x381fc` | YES | PASS — 흰 배경 상단 `12세이용가`/`약물`/`범죄` GRB 등급 3종 정확 렌더링 (`02-boot-2-gameinfo.png`) | DEGRADED — 정상 모드(`/?game=2`)에서 `#status` `'검은방 2 자료를 불러오는 중…'` 미해제·로딩 UI Pack 1 한정 | `P2-G01` |
| **Boot Splash (`EAFrame`)** | `EAFrame_SetElementFunc @0x38188`, `EAFrame_Render @0x38cc8` | YES | PASS — 순백 배경 중앙 청/녹 궤도 EA Mobile 로고 선명 출력 (`02b-boot-logo.png`) | PASS — 자동 타이틀 이행, 콘솔/네트워크 에러 없음 | `P2-G01` |
| **Title Idle (`Title`)** | `Title_SetElementFunc @0x384f4`, `Title_Render @0x3863c` | YES | PASS — `밀실탈출 검은방 2`, `v.1.0.1`, 우상단 `12세이용가`, 적색 `touch the screen`, `ELECTRONIC ARTS KOREA LCC` (`03-title-idle.png`) | PASS — 클릭/Enter로 메인 메뉴 진입, BGM 정상 재생 | — |
| **Main Menu (`MenuFrame`)** | `MenuFrame_OnMsgOpen @0x63bb0`, `MenuFrame_Render @0x63e24`, `MenuFrame_KeyPressed @0x63980` | YES | PASS — `게임시작`/`환경설정`/`도움말`/`랭킹보기`/`아이템구매`/`게임종료` 6행 및 배경 애니메이션 (`SPR_M_BACK`) 정상 (`04b-main-menu-settled.png`) | PASS — 방향키·투탭 터치 하이라이트, `Escape`/`CLR`은 네이티브 `@0x63980`대로 무시 | — |
| **Start Submenu (`StartMenu`)** | `StartMenu_OnMsgOpen @0x7511c`, `StartMenu_Render @0x73f68` | YES | PASS — `처음부터`/`불러오기`/`다시하기`/`컬렉션 리스트` + 우하단 `BACK` 정상 (`06-start-submenu.png`; 세이브 존재 시 `불러오기` 자동 포커스 `gameplay2/13-startmenu-with-save.png`) | PASS — 세이브 유무별 기본 포커스 및 `BACK`/`Escape` 복귀 정상 | — |
| **NewGame 삭제 확인 (`NewGame`)** | `NewGame_OnMsgOpen @0x74f7c` | YES | PASS — 기존 세이브 요약(`1층 파이프의 방 양수연 00:01:11`) 및 `"삭제되었습니다." [OK]` 정상 (`room1_flow/r1-07-newgame-delete-notice.png`) | PASS — 예 선택 시 `localStorage` 저장 삭제 후 오프닝 진입 | — |
| **Continue / Load (`Continue`)** | `Continue_OnMsgOpen @0x74e90` | YES | PASS(배너·복원) / 1프레임(S21-11 retire 전환 랙) — Pass-2 25프레임 정밀 추적(`T=1..1238ms`) 결과 `T=283..1515ms` 구간은 네이티브 `op48` `"1F / 오래된 식당"` 층 배너(`wait:title`) 정상 렌더(`p2g02_frames/f05-T0283-wait_title-event-none-cur_false.png` ~ `p2g02_frames/f23-T1238-wait_title-event-none-cur_false.png`, `gameplay3/p3-01a-continue-idle.png`); 실제 불일치는 `S21-11` 종료 직후 `~43ms` 단일 프레임(`T+1545ms`, `gp3/13-trans-T1545-idle-event-none-cur_false.png` -> `T+1588ms` `gp3/13-trans-T1588-idle-idle-cur_true.png`) | DEGRADED — 네이티브 층 배너(`EventMgr_Render @0x3fb08`) 자체는 정합, `S21-11` retire 직후 `~43ms` 단일 프레임만 `idle` 상태 대비 HUD·커서 지연 (`P2-Minor` 하향) | `P2-G02` |
| **Restart & Auto-Save (`Restart`/`ResReQ`)** | `Restart_OnMsgOpen @0x74d98`, `ResReQ_OnMsgOpen @0x73000`, `ResReQ_Render @0x74a34` | YES | PASS — 확인창(`room1_complete/c1-06a-resreq-0.png`) -> `"저장했습니다." [OK]` 흰색 글꼴 정상 (`ROP2-B21` 펜 초기화 확인, `room1_complete/c1-06b-resreq-saved.png`) | PASS — 첫 맵 자동 저장 후 오프닝(`room1_complete/c1-06c-restart-opening.png`) 정상 재시작 | — |
| **Collection Hub (`Collection`)** | `Collection_OnMsgOpen @0x742b8`, `Collection_Render @0x744c0` | YES | PASS — `COLLECTION_`, `달성도 0%`, 3버튼(`엔딩 리스트`/`캐릭터 파일`/`키워드 파일`) 및 `BACK` 정상 (`menus/m02-coll-hub-main.png`) | PASS — 각 하위 컬렉션 진입 및 `BACK` 복귀 정상 | — |
| **Ending List & Detail (`EndMenu`/`EndDscMenu`)** | `EndMenu_OnMsgOpen @0x734f4`, `EndDscMenu_OnMsgOpen @0x731f0` | YES | PASS — 30슬롯 그리드(`달성도 0/30`, `menus/m03-coll-endings.png`) 및 미입수 상세 카드(`menus/m03b-coll-endings-enter.png`) 정상 | PASS(미입수 뷰) / **해금 엔딩 실열람 `NOT-TESTED`** (게임 클리어 미진행) | — |
| **Collection 캐릭터·키워드 목록** | `CharMenu @0x2fabc`, `KeywordMenu @0x5ae68` | YES | PASS — `CHARACTER 달성도 0/90` (`menus2/c02-char-info.png`), `KEYWORD` 4탭 `달성도 0/165` (`menus2/c05-kw-detail.png`) 정상 | PASS — 탭/슬롯 이동 및 상세 전환 정상 | — |
| **Options (`OptMenu`, 타이틀·인게임)** | `OptMenu_OnMsgOpen @0x46d60`, `OptMenu_Render @0x49110` | YES | PASS — 8행(`사운드/배경음/효과음/속도/맵효과/진동/텍스트/게임데이터관리`) 화살표·게이지 정상 (`menus2/o01-options-open.png`, `gameplay6/p6-00-options-muted.png`) | DEGRADED — `사운드/배경음 OFF` 시 실오디오 뮤트(`bgmClipPlaying=false`) 동작하나 `dataset.rop2OptionsApplied` 미갱신 | `P2-G04` |
| **NetManage (`게임데이터관리`, Offline & Save)** | `NetMenu_OnStateMsgOpen @0x6c934` (`4/5/6/7/8/20/23/24`) | YES | PASS — 무세이브(`4/6/20/23/24`) 및 실세이브(`hasRunSave`, `4 -> 5 -> 7 -> 8` 업로드 + `ROP2-B10` CLR 탈출) 모두 Pass-2 실플레이 검증 완료 (`menus2/o04-netmanage-s4.png` ~ `menus2/o07-netmanage-s24.png`, Pass-2 `gp3/08-netmanage-withsave-s4.png` ~ `gp3/11b-netmanage-s8-escaped-to-s4.png`) | PASS (`REAL-NATIVE`) — [net-manage.js](../src/packs/rop2/ui/net-manage.js#L130-L179) 업로드 체인 실구현 확인 (`P2-G03` 철회) | `P2-G03` `[V2-REJECTED-NATIVE]` |
| **Help (`HelpMenu`, 8탭)** | `HelpMenu_OnMsgOpen @0x46148`, `HelpMenu_Render @0x485d8` | YES | PASS — 1페이지(`09-title-help-0.png`) 및 8페이지 파란 `[8. 제품정보]` 표(`09b-title-help-tab7.png`) 선명 (`surpport@...`는 `T_HELP[7]` 원문 오타) | PASS — 좌/우/상/하 페이지 및 `BACK` 동작 정상 | — |
| **Ranking (`NetMenu` 랭킹)** | `NetMenu_OnMsgOpen @0x6c818`, `NetMenu_Render @0x6b9e0` | YES | PASS — 통화료 경고(`10-title-network.png`) -> `CONNECTING`(`menus/m09b-net-connecting.png`) -> 접속 실패 재시도(`menus/m09c-net-retry.png`) | PASS — 오프라인 정책 및 취소 복귀 정상 | — |
| **CashShop (`아이템구매`)** | `NetMenu_Render @0x6b9e0` (`states 30..35`), `NetMenu_KeyPressed @0x6cc3c` | YES | PASS — 목록(`11-title-cashshop.png`), 상세(`11b-title-cashshop-detail.png`), 2차 `*확인`(`11d-title-cashshop-result.png`), 구매 완료(`gameplay/g00-cash-purchase-outcome.png`) 정상 (`*확인`의 `'*'` 키 무반응은 `@0x6cfa4` 네이티브 사양) | PASS — 로컬 simulated purchase & 보유 상태 커서 고정(`@0x6ce90`)까지 일치 | — |
| **QuitApp (`게임종료` -> Pack Selector)** | `QuitApp_OnMsgOpen @0x63350`, `QuitApp_Render @0x636c0`, `QuitApp_KeyPressed @0x63c9c` | YES | PASS — 확인창(`12-title-quit.png`) -> Pack Selector(`12c-after-quit-yes.png`) 깨끗하게 전환 | PASS — `/` URL 복귀 확인 | — |
| **Opening & Choice (`EventMgr`)** | `EventMgr_Render @0x3fb08`, `LoadFrame_Render @0x5b5c4` | YES | PASS — 흑백 도입(`gameplay/g01-opening-start.png`), 적색 국화 컷신(`gameplay/g02-opening-step22.png`), 선택지 `본다/필요없다`(`gameplay/g04c-choice.png`) 정상 | PASS — 타자기 진행, 선택지 상하 이동 및 확정 정상 | — |
| **Room 0 & Room 1 탐색 (`GameFrame`)** | `GameFrame_Render @0x45850`, `GameFrame_drawUI @0x42b0c`, `EventMgr_Render @0x3fb08` | YES | PASS — Room 0 대사/스포트라이트 원형 컷아웃/#SKIP(`gameplay2/06-event1-step2.png`, `gameplay2/07-event2-step3.png`), 발자국 이동 커서(`gameplay6/p6-01b-room1-idle.png`), Room 1 스팀·밸브·스위치(`room1_flow/r1-01-entered-idle.png`), 파이프 밸브 장착(`room1_conf/rc-03a-conf-hud.png`) 정상 | PASS — 자판기·상자·문 해금 -> Room 1 진입·밸브 장착 검증 | — |
| **동료 전달 & 배지 (`CharSelMenu`/HUD)** | `CharSelMenu_OnMsgOpen @0x2fef8`, `GameFrame_drawGameSituation @0x44b58` | YES | PASS — 동료 선택창 `강수혁/서준용/장혜진`(`room1_flow/r1-03-charsel-transfer.png`), 상단 배지 `서준용`(`room1_flow/r1-04a-conference-hud.png`) & `강수혁`(`room1_complete/c1-01-suhyeok-valve-armed.png`) + Pass-2 Room 1 활성 `Conference *` (`| 고찰 |` `"환풍구 나사를 풀 방법은?"`, `ending1/05-m1-conference-active.png`) 정상 | PASS (`REAL-NATIVE`, 활성 `Conference *` 실플레이 교차 검증 완료) | — |
| **QuickBag (`QuickMenu`)** | `QuickMenu_OnMsgOpen @0x7090c`, `QuickMenu_Render @0x70bfc` | YES | PASS — 9칸 중앙 강조, `사용 / 작은 열쇠 / OK`(`gameplay2/08-quickmenu.png`), `구리 열쇠` 장착(`gameplay6/p6-01a-quickbag-copper.png`) 정상 | PASS — 아이템 커서 장착 및 대상 오브젝트 사용 정상 | — |
| **인게임 Menu & 6탭 (`GameMenu`)** | `GameMenu_OnMsgOpen @0x49ff4`, `ItemMenu @0x58b4c`, `CharInfoMenu @0x2f53c`, `CharDscMenu @0x2e860`, `KeywordDscMenu @0x59410`, `MiniMap @0x46fd0`, `SysMenu @0x46204` | YES | PASS — ITEM 12칸(`gameplay4/p4-01a-item-bag.png`), 4액션(`gameplay3/p3-02-item-pop-actions.png`), 분해거부(`gameplay5/p5-01b-disasm-refused.png`), 조합성공 `구리 열쇠`(`gameplay5/p5-02c-combine-success.png`), `양수연` 실루엣(`gameplay4/p4-04b-char-info.png`), `01. 휘말림`(`gameplay4/p4-04c-char-dsc.png`), `01. 낡은 자판기`(`gameplay4/p4-05b-keyword-dsc.png`), `MAP 1F`(`room1_flow/r1-02-minimap.png`), `SYSTEM`(`gameplay4/p4-06a-sys-menu.png`) 모두 선명 | PASS — 상단 6아이콘, 조합·분해·맵·시스템 4메뉴·세이브-리로드 복원 정상 (`양수연` 어두운 실루엣은 네이티브 `action 24`, 조합 팝업 중첩은 `@0x58794..0x587b0` 네이티브 동작) | `P2-G04` (`OPT` 탭) |
| **QuitGame (`SYSTEM -> 게임종료`)** | `QuitGame_OnMsgOpen @0x45bd8`, `QuitGame_Render @0x483fc` | YES | PASS — 확인창(`room1_complete/c1-05a-quitgame-confirm.png`) -> 메인 메뉴 복귀(`room1_complete/c1-05b-quitgame-mainmenu.png`) 정상 | PASS — 진행 중단 후 메인 메뉴 복귀 정상 | — |
| **Mobile Portrait (`412x915`) & Landscape (`844x390`)** | 반응형 CSS + 실터치(`touchscreen.tap`) | YES | PASS — 세로 `0x114 412x687` / 가로 `305x0 234x390`, `scrollWidth==innerWidth` (오버플로우 0), HUD/버튼 겹침 없음 (`mobile2/portrait-412x915-02-room0-idle.png`, `mobile2/portrait-412x915-03-quickbag.png`, `mobile2/landscape-844x390-02-room0-idle.png`, `mobile2/landscape-844x390-05-gamemenu-item.png`) | PASS — 실터치 기반 선택지·탐색·퀵백·인게임 메뉴 전 구간 동작 (`#status` 미갱신 동일 존재) | `P2-G01` |
| **미니게임 (`MiniGame` 0..9)** | `MiniGame_SetElementFunc @0x67d40`, 6패밀리 (`Ana/Digi/Timing/Clock/Balance/Puzzle`) | NO (`NOT-TESTED`) | **NOT-TESTED** — `maps.json` 정적 조사상 `op 20` 12곳(`scenes 5, 27, 28, 41, 42, 49, 50, 51, 89, 92, 109, 118`) 전부 후반 분기 배치, `ROP2_FAST_ROUTES` pure-walk `'1'`·`'2'` 내 `mg: []` | **NOT-TESTED** (`§1.1` 별도 분류; 정적·네이티브 슬롯표 `0..9`·공통 팝업 게이트 검증 완료, §3.2 참조) | — |
| **GameOver (`GameFrame_drawGameOver`)** | `GameFrame_drawGameOver @0x437c8`, Ending 저장 모달 | YES | PASS — Pass-2 실플레이 Ending 1 (`무모한 탈출`) 도달 시 적색 `GAME OVER` 화면(`ending1/10-gameover-ending1.png`) 및 `"콜렉션 저장완료"` 모달(`ending1/11-after-gameover.png`) 정상 | PASS (`REAL-NATIVE`, Pass-2 Ending 1 실플레이 검증) | — |
| **Credits (`EventMgr_drawStaff`)** | `EventMgr_drawStaff @0x3b874`, `credits.js` | NO (`NOT-TESTED`) | **NOT-TESTED** — `maps.json` `op 26` 6곳(`scenes 116, 120, 124, 149, 153, 155`) 모두 엔딩 챕터 후반부에 위치, Ending 1(`GAME OVER`) 동선 내 미도달 | **NOT-TESTED** (`§1.1` 별도 분류; 호스트 어댑터 `credits.js` 정적 존재 확인) | — |
| **Room 2..8 & 활성 `Conference *`** | Room 1 가스 차단 이후 `map 2->3->14->4->6->7->10->9->8` & `STimer` | YES | PASS — Pass-2 실플레이 77스텝 완주: Room 1 활성 `Conference *`(`ending1/05-m1-conference-active.png`), Room 2 스팀/경고등(`ending1/05b-m2-idle.png`)·분해 `손잡이 막대`(`ending1/06-m2-disasm-success.png`)·15초 타임드 `STimer`(`ending1/07-m2-timed-select.png`), Room 6(`ending1/08-m6-ladder-idle.png`), Room 8(`ending1/09-m8-tank-idle.png`) 정상 | PASS (`REAL-NATIVE`, Room 0..8 Ending 1 전 구간 실플레이 검증) | — |
| **Community / NotAccess / COGP** | `Community_OnMsgOpen @0x72f14`, `NotAccess_SetElementFunc @0x38584`, `ResumeApp/QuitApp_COGP @0x6342c..0x63530` | NO (서버·단말 전용) | N/A — 오프라인 웹 포팅 제외 영역 (`SERVER-ONLY-DEAD`) | 이통사 WAP 포털(`껨존가기`/`선물하기`) 및 안드로이드 IMEI 인증 실패(`EAFrame_certification @0x38bb4`) 전용 | — |

---

## 3. 코드·네이티브 정합성 전수 스캔 (Static & Native Blind-Spot Audit)

### 3.1 네이티브 `libroomofprey2.arm32` 전체 화면·소유자 전수 대조표 (40개)

1. `GameInfo` (`0x380bc`, `0x381fc`) — `REAL-NATIVE` (Live PASS)
2. `EAFrame` (`0x38188`, `0x38cc8`) — `REAL-NATIVE` (Live PASS)
3. `Title` (`0x384f4`, `0x3863c`) — `REAL-NATIVE` (Live PASS)
4. `MenuFrame` (`0x633c4`, `0x63bb0`, `0x63e24`) — `REAL-NATIVE` (Live PASS)
5. `StartMenu` (`0x730e4`, `0x7511c`, `0x73f68`) — `REAL-NATIVE` (Live PASS)
6. `NewGame` (`0x73084`, `0x74f7c`) — `REAL-NATIVE` (Live PASS)
7. `Continue` (`0x74e90`) — `DEGRADED` (`P2-G02`, `P2-G01`)
8. `Restart` / `ResReQ` (`0x74d98`, `0x73000`, `0x74a34`) — `REAL-NATIVE` (Live PASS)
9. `Collection` (`0x72f98`, `0x742b8`, `0x744c0`) — `REAL-NATIVE` (Live PASS)
10. `EndMenu` (`0x734f4`, `0x73944`) — `REAL-NATIVE` (그리드 PASS / 해금 카드 `NOT-TESTED`)
11. `EndDscMenu` (`0x731f0`, `0x733dc`) — `REAL-NATIVE` (미입수 상세 PASS)
12. `HelpMenu` (`0x46148`, `0x485d8`) — `REAL-NATIVE` (Live PASS)
13. `OptMenu` (`0x46d60`, `0x49110`) — `DEGRADED` (`P2-G04`)
14. `NetMenu` Ranking (`0x6c818`, `0x6b9e0`, states 10~14/23/24) — `REAL-NATIVE` (Live PASS)
15. `NetMenu` CashShop (`0x6b9e0`, states 30~35) — `REAL-NATIVE` (Live PASS)
16. `NetMenu` NetManage Offline (`0x6c934`, states 4/6/20/23/24) — `REAL-NATIVE` (Live PASS)
17. `QuitApp` (`0x63350`, `0x636c0`, `0x63c9c`) — `REAL-NATIVE` (Live PASS)
18. `LoadFrame` (`0x5b53c`, `0x5b5c4`) — `REAL-NATIVE` (Live PASS)
19. `MainFrame` (`0x5b80c`) — `REAL-NATIVE` (Live PASS)
20. `EventMgr` (`0x3fb08`) — `REAL-NATIVE` (오프닝·선택·대사·Room 1 활성 `Conference *`·Room 2 15초 `STimer` 실플레이 PASS)
21. `GameFrame` (`0x432f4`, `0x45850`) — `REAL-NATIVE` (Room 0..8 Ending 1 실플레이 PASS)
22. `QuickMenu` (`0x7090c`, `0x70bfc`) — `REAL-NATIVE` (Live PASS)
23. `GameMenu` (`0x45ce4`, `0x49ff4`, `0x49918`) — `REAL-NATIVE` (Live PASS)
24. `ItemMenu` (`0x58b4c`, `0x586cc`) — `REAL-NATIVE` (Live PASS)
25. `CharSelMenu` (`0x2fef8`) — `REAL-NATIVE` (Live PASS)
26. `CharMenu` (`0x2fabc`, `0x2fd0c`) — `REAL-NATIVE` (Live PASS)
27. `CharInfoMenu` (`0x2f53c`, `0x2f438`) — `REAL-NATIVE` (Live PASS)
28. `CharDscMenu` (`0x2e860`, `0x2ebd8`) — `REAL-NATIVE` (Live PASS)
29. `KeywordMenu` (`0x5ae68`, `0x5a830`) — `REAL-NATIVE` (Live PASS)
30. `KeywordDscMenu` (`0x59410`, `0x5980c`) — `REAL-NATIVE` (Live PASS)
31. `MiniMap` (`0x46fd0`, `0x495a8`) — `REAL-NATIVE` (Live PASS)
32. `SysMenu` (`0x46204`, `0x49be0`) — `REAL-NATIVE` (Live PASS)
33. `QuikSave` (`0x45b08`, `0x465e4`) — `REAL-NATIVE` (Live PASS)
34. `QuitGame` (`0x45bd8`, `0x483fc`) — `REAL-NATIVE` (Live PASS)
35. `MiniGame` (`0x67d40`, `0x68620`, 6패밀리) — `NOT-TESTED` (`§1.1` 별도 분류; 정적 `0..9`·공통 게이트·`maps.json` `op 20` 12곳 후반 배치 확인, 실플레이 미도달)
36. `GameOver` (`0x42a70`, `0x437c8`) — `REAL-NATIVE` (Pass-2 Ending 1 실플레이 PASS)
37. `EventMgr_drawStaff` (`0x3b874`, `0x395e8`) — `NOT-TESTED` (`§1.1` 별도 분류; `maps.json` `op 26` 6곳 엔딩 챕터 배치 확인, 실플레이 미도달)
38. `NetMenu` NetManage Upload (`0x6c934`, states 5->7->8) — `REAL-NATIVE` (`P2-G03` `[V2-REJECTED-NATIVE]`, [net-manage.js](../src/packs/rop2/ui/net-manage.js#L130-L179) 실구현 & Pass-2 live `gp3/08..11b` PASS)
39. `Community` (`0x72f14`, `0x72d30`, `0x72cc8`) — `SERVER-ONLY-DEAD`
40. `NotAccess` (`0x38584`, `0x38b18`) + `ResumeApp/QuitApp_COGP` (`0x6342c`, `0x63530`) — `SERVER-ONLY-DEAD`

### 3.2 네이티브 미니게임 슬롯 매핑 검수 (`SLOT_TABLE`, [minigames/index.js](../src/packs/rop2/core/minigames/index.js#L69-L84))

| Slot | 네이티브 패밀리 | Render VA | 성공 스위치 | 실패 스위치 | 핵심 파라미터 / 비고 | 실플레이 |
| ---: | --- | --- | ---: | ---: | --- | --- |
| `0` | `Ana` | `0x67784` | `51` | `null` | `neverLaunched: true` (스크립트 `op20` 호출 site 12건은 `1..9`만 사용) | `NOT-TESTED` |
| `1` | `Ana` | `0x67784` | `52` | `null` | — | `NOT-TESTED` |
| `2` | `Digi` | `0x6757c` | `53` | `null` | 고정 답안 | `NOT-TESTED` |
| `3` | `Digi` | `0x6757c` | `54` | `null` | — | `NOT-TESTED` |
| `4` | `Timing` | `0x66118` | `55` | `56` | `durationMs: 25000`, `rounds: 5`, `seqLen: 3`, `hp: 10`, `penalty: 2` | `NOT-TESTED` |
| `5` | `Clock` | `0x64e94` | `57` | `null` | — | `NOT-TESTED` |
| `6` | `Balance` | `0x67214` | `58` | `59` | `durationMs: 10000`, `zoneStart: 30`, `zoneWidth: 54` | `NOT-TESTED` |
| `7` | `Puzzle` | `0x666e8` | `60` | `null` | — | `NOT-TESTED` |
| `8` | `Timing` | `0x66118` | `61` | `62` | `durationMs: 40000`, `rounds: 8`, `seqLen: 5`, `hp: 10`, `penalty: 4` | `NOT-TESTED` |
| `9` | `Balance` | `0x67214` | `63` | `64` | `durationMs: 20000`, `zoneStart: 40`, `zoneWidth: 34` | `NOT-TESTED` |

### 3.3 스텁·와이어프레임·디버그 코드 전수 스캔 결과

`rg -n "TODO|FIXME|console\.(warn|error)|placeholder|standin|not-wired|offlineForm|strokeRect" src/packs/rop2` 스캔 결과:
- **`TODO` / `FIXME` / `console.warn` / `console.error` / `not-wired` / `offlineForm`**: **0건**
- **`strokeRect`**: [timing.js](../src/packs/rop2/core/minigames/timing.js#L242-L251) 및 [minigame.js](../src/packs/rop2/render/minigame.js#L621-L622)의 네이티브 `DM_DrawRectRGB @0x36a1c` 직역 렌더링만 존재 (디버그 히트박스 아님).
- **`placeholder`**: [collection.js](../src/packs/rop2/render/collection.js#L1009)(에셋 누락 fallback), [secondary.js](../src/packs/rop2/render/secondary.js#L20)(호스트 합성용 backdrop ops `'menu-backdrop'`, `'leaf-head'`, `'cancel-band'`), [textbox.js](../src/packs/rop2/render/textbox.js#L48)(CP949 후행 바이트 오프셋 정렬). 비네이티브 스텁 화면 없음.

### 3.4 오검출 배제: 네이티브 ARM32 / 원본 에셋 검증된 정상 사양 목록

1. **`HELP` 7페이지 `surpport@eamobile.co.kr`**: `public/assets2/content.json` `t/T_HELP[7]` 원본 문자열 오타 (`t/T_MAINM[22]`은 `support@...`).
2. **CashShop state 34 `*확인` 버튼에서 `*` 키 무반응**: `NetMenu_KeyPressed @0x6cc3c` 점프 테이블 `@0x6cfa4`가 `0x2a`(`'*'`)를 `0x6cd78`(no-op)으로 분기하며 `-5`(OK) / `'5'`(`0x35`)만 수락.
3. **`ItemMenu` 조합 성공 시 `"구리 열쇠 아이템입수"` 알림이 2행 슬롯과 겹침**: `ItemMenu_Render @0x586cc`가 `0x58794..0x5879c`(`ItemPop_drawWarningText`) 직후 `0x587a0..0x587b0`에서 `EventMgr_isNtPopup @0x397ac` -> `EventMgr_drawNtPopup @0x39f58`를 무저항 합성.
4. **세이브 없을 때 `불러오기`/`다시하기` 선택 시 즉시 오프닝 시작**: `Continue_OnMsgOpen @0x74e90` / `Restart_OnMsgOpen @0x74d98` 네이티브 분기 일치.
5. **초기 Room 0 `CharInfoMenu`에서 `양수연` 초상화가 어두운 실루엣으로 표시**: `CharInfoMenu_drawBg @0x2ee84` 액션 `24`(미발견 주인공 음영) 네이티브 사양 ([menu.js](../src/packs/rop2/render/menu.js#L660-L695)).
6. **MainMenu / StartMenu에서 `Escape` / `CLR`로 Pack Selector 이동 불가**: `MenuFrame_KeyPressed @0x63980`가 CLR을 삼키며, 종료는 `게임종료 -> 예`(`QuitApp_KeyPressed @0x63c9c`) 경로로 정상 동작.
7. **오디오·저장-리로드·모바일·모드 대조**: `Continue` 후 전체 페이지 리로드(`localStorage` 복원) 정상, `OptMenu` BGM/SFX OFF 실재생 차단 정상, 모바일 세로(`412x915`)·가로(`844x390`) 전 터치 동선 정상, `strict-original`([policy.js](../src/packs/rop2/core/patches/policy.js#L1-L257)) 메인메뉴 패리티 정상 확인.

---

## 4. 결함 상세 목록 (Defect Register — P2-G01 .. P2-G04)

### `P2-G01` — 정상 플레이 모드에서 `#status` 로딩 문구 영구 고착 및 Pack 2 부트 로딩 UI 부재

- **심각도**: `P1-Major`
- **분류**: Accessibility / Boot Lifecycle
- **상태**: `[V2-CONFIRMED]` (`P1-Major` 유지)
- **증상 및 재현 동선**:
  1. 데스크톱(`1280x800`) 또는 모바일(`412x915`, `844x390`)에서 `http://127.0.0.1:4180/?game=2` 정상 접속(`?inspect=1` 미포함) 및 `?game=2&patchMode=strict-original` 교차 실행.
  2. 타이틀·메인 메뉴·인게임 Room 0까지 진행한 뒤 `<p id="status" role="status" aria-live="polite">` DOM 텍스트를 확인한다.
  3. 부트가 완전히 끝난 뒤에도 `#status`에 `'검은방 2 자료를 불러오는 중…'`이 계속 남아 있으며, 느린 네트워크에서 부트 대기 중 `#boot-loading` 오버레이도 Pack 2에는 표시되지 않는다. (`#status` 자체는 `.sr-only` `clip: rect(0,0,0,0)` 적용으로 시각적 캔버스 침범은 없으나 스크린리더 `role="status"` 라이브 리전 및 부트 UI 계약이 불완전함.)
- **스크린샷 / 관측 근거**: Pass-1 `mobile/portrait-412x915-03-main-menu.png`, Pass-2 `strict/01-mainmenu.png` (`strictOriginal.statusText === "검은방 2 자료를 불러오는 중…"`), Pass-2 모바일 `mobile/portrait-412x915-05-room0-idle.png`, `mobile/landscape-844x390-05-room0-idle.png`.
- **근본 원인**:
  - [src/packs/rop2/index.js:277-288](../src/packs/rop2/index.js#L277-L288): 부트 시작 시 `notify('검은방 2 자료를 불러오는 중…')`를 직접 호출하지만 후속 상태 갱신 함수 `rop2Status`는 `if (INSPECT) notify(message)`로 차단되어 있어 정상 모드에서 완료/전환 상태로 절대 덮어쓰지 못한다.
  - [public/styles.css:849-852](../public/styles.css#L849-L852): `#boot-loading` 표시 규칙이 `html[data-pack="1"] #boot-loading`에만 한정되어 있다.
- **표준 구조적 수정안 (Canonical Fix Blueprint)**:
  1. `rop2Status`가 `INSPECT` 여부와 무관하게 생애주기 핵심 상태(부트 완료 -> `''` 또는 현재 씬 안내)로 `#status`를 갱신하도록 단일 경로로 통합하고, `INSPECT` 전용 저수준 디버그 문자열만 `INSPECT` 가드에 남긴다.
  2. `#boot-loading` 및 스타일 가시화 규칙을 Pack 1 전용이 아닌 공용 부트 상태(`[data-booting="1"]` 또는 전 팩 공통 셀렉터)로 통합하고 부트 완료 시 명시적으로 숨김 처리한다(레거시 호환 별칭 없이 단일 상태 계약 적용).

---

### `P2-G02` — `Continue` 복귀 `S21-11` retire 직후 단일 전환 프레임(`~43ms`)에서 `rop2State='idle'`과 HUD·커서 지연 노출

- **심각도**: `P2-Minor` *(Pass-1 `P1-Major` -> Pass-2 하향 재분류)*
- **분류**: State Sync / Render Pipeline Transition
- **상태**: `[V2-RECLASSIFIED]` (`P1-Major` -> `P2-Minor`)
- **Pass-2 교차 검증 및 재분류 근거**:
  - Pass-1은 `T+1500ms` 부근 프레임을 장시간 UI 누락으로 보고했으나, Pass-2 25프레임 연속 추적(`T=1..1238ms`: `p2g02_frames/00-continue-confirm.png`, `f00..f23`) + `gp3` 전이 추적 결과, `T=283..1515ms` 구간은 `rop2State='wait:title'`(`bandOwner='event-none'`, `cur=false`) 상태에서 네이티브 `op48` (`GameFrame_loadTitleImg`) `"1F / 오래된 식당"` 곡선 층 배너가 정상 출력되고 있었음(`p2g02_frames/f05-T0283-wait_title-event-none-cur_false.png` ~ `p2g02_frames/f23-T1238-wait_title-event-none-cur_false.png` — `EventMgr_Render @0x3fb08` 배너 중 HUD/커서 미표시는 네이티브 정합).
  - 실제 상태-픽셀 불일치는 `S21-11` 배너 종료 직후 단일 `~43ms` 프레임(`T+1545ms`, `gp3/13-trans-T1545-idle-event-none-cur_false.png`)에서만 `rop2State='idle'`이 1틱 선행 발행된 뒤 `T+1588ms`(`gp3/13-trans-T1588-idle-idle-cur_true.png`)에 `GameFrame_Render`로 즉시 회복되며(신규 게임 Room 0 진입·컷신 retire에서도 동일 성격), 진행 차단/오입력 없는 경미한 1틱 시각 결함이므로 `P2-Minor`로 재분류.
- **스크린샷 / 관측 근거**:
  - Pass-2 25프레임 추적(`op48` `"1F / 오래된 식당"` 정상): `p2g02_frames/f05-T0283-wait_title-event-none-cur_false.png` ~ `p2g02_frames/f23-T1238-wait_title-event-none-cur_false.png`.
  - `S21-11` retire `~43ms` 단일 프레임(`T+1545ms` -> `T+1588ms` 회복): `gp3/13-trans-T1545-idle-event-none-cur_false.png` -> `gp3/13-trans-T1588-idle-idle-cur_true.png` (참고 Pass-1 `room0_check/05-resumed-room0.png` -> `gameplay3/p3-01a-continue-idle.png`).
- **근본 원인**:
  - [src/packs/rop2/index.js:2580-2586](../src/packs/rop2/index.js#L2580-L2586): `applyRoP2RunLanding`이 `rop2ResetWorldNav()` 실행 **이전에** `await rop2RepaintAfterTap()`을 호출한다.
  - [src/packs/rop2/index.js:4437-4445](../src/packs/rop2/index.js#L4437-L4445) & [src/packs/rop2/index.js:7857-7859](../src/packs/rop2/index.js#L7857-L7859) & [src/packs/rop2/host/boot.js:651-661, 1891](../src/packs/rop2/host/boot.js#L651-L661): `S21-11` (`EventMgr_Render @0x3fb64`) retire 프레임에서 `syncRoP2SurfaceTransitions`는 리페인트 없이 `rop2PublishWaitState(snap)`(`rop2State='idle'`)만 1틱 먼저 발행한다.
- **표준 구조적 수정안 (Canonical Fix Blueprint)**:
  1. `applyRoP2RunLanding`에서 `rop2ResetWorldNav()`와 초기 커서·HUD 소유권 초기화를 `rop2RepaintAfterTap()` **앞으로** 이동해 리로드 복귀 첫 렌더부터 정규 좌표/HUD로 그리도록 불변식을 고정한다.
  2. `S21-11` retire 프레임(`eventRetiredToIdleThisSlice`) 동안은 `GameFrame_Process/Render`가 실제로 첫 `GameFrame` 프레임을 그릴 때까지 `rop2State='idle'` 선행 발행을 지연한다.

---

### `P2-G03` — `NetManage` 게임데이터 업로드 체인 (`states 5 -> 7 -> 8`) 오프라인 미구현 (`NOT-WIRED`)

- **심각도**: `NONE` *(Pass-1 `P2-Minor` -> Pass-2 네이티브 정합 철회)*
- **분류**: False Positive (Stale Comment + Missing Run-Save Prerequisite)
- **상태**: `[V2-REJECTED-NATIVE]`
- **Pass-2 반증 및 네이티브 대조 근거**:
  - **ARM32 디스어셈블리 대조**: 네이티브 `GameData_isExistKGData @0x40cd0`는 `MX_sdGetSize @0x2b3b8`로 `"at"` 런 세이브 파일 존재 여부를 검사한다.
  - **실제 구현 존재 확인**: [src/packs/rop2/ui/net-manage.js:130-179](../src/packs/rop2/ui/net-manage.js#L130-L179)에 `hasRunSave` 분기(`4 -> 5 -> 7 -> 8`, 네이티브 주소 `0x6caa4`, `0x6cb24`, `0x6cbd0`)와 `ROP2-B10` CLR 키 탈출(`netManageState8Key`, L133)까지 완전 구현되어 있다.
  - **Pass-1 오판 원인**: [src/packs/rop2/ui/net-manage.js:8-13](../src/packs/rop2/ui/net-manage.js#L8-L13)의 낡은 주석(`"unreachable offline and not modelled"`)만 읽고 `"at"` 세이브가 없는 상태에서만 테스트하여 미구현으로 오분류함.
  - **Pass-2 실플레이 재현**: Room 0에서 `퀵세이브(9)` 생성 후 `NetManage` 진입 시 `state 4`(`gp3/08-netmanage-withsave-s4.png`) -> `state 5`(`gp3/09-netmanage-withsave-s5.png`) -> `state 7`(`gp3/10-netmanage-withsave-s7.png`, `gp3/10b-netmanage-withsave-s7-yes.png`) -> `state 8` 업로드 연결 화면(`gp3/11-netmanage-withsave-s8-upload.png`) -> `Escape` 복귀(`gp3/11b-netmanage-s8-escaped-to-s4.png`) 모두 정상 동작 확인.
- **표준 문서 정리 권장 (Non-Defect Cleanup)**:
  - 코드·UI 결함 없음(`§1.1` `REAL-NATIVE` 편입). 단 [net-manage.js:8-13](../src/packs/rop2/ui/net-manage.js#L8-L13)의 상충 주석만 현행 구현과 일치하도록 정리 권장.

---

### `P2-G04` — `Options` 실시간 변경 후 `canvas.dataset.rop2OptionsApplied` 미동기화 (Diagnostic Mirror Drift)

- **심각도**: `P2-Minor`
- **분류**: State Mirror / Observability Consistency
- **상태**: `[V2-CONFIRMED]` (`P2-Minor` 유지)
- **증상 및 재현 동선**:
  1. 메인 메뉴 `환경설정` 또는 인게임 `OPT` 탭에서 옵션을 변경한 뒤 메뉴를 닫는다.
  2. Pass-1의 오디오 정지 확인에 더해 Pass-2에서는 Room 0 인게임 `OPT` 탭(`opt_rank/05-ingame-opt-before.png` -> `opt_rank/06-ingame-opt-modified.png`)에서 `속도 -> 1`, `맵효과 -> ON`, `진동 -> OFF`, `텍스트 -> 단어`를 변경하여 실런타임 효과를 교차 검증함:
     - `frameSliceMs`가 즉시 `'52'` -> `'142'`로 반영되고, `맵효과 ON` 안개 스캔라인 오버레이(`opt_rank/07-room0-mapeff-on-scanlines.png`)와 단어 단위·속도1 대사 출력(`opt_rank/09-word-speed1-t250ms.png` ~ `opt_rank/11-word-speed1-t1850ms.png`)이 즉시 적용되며 `localStorage` 영속성(`strict-original` 리로드 시 `optApplied: "1,1,1,0,1,0,1"`, `strict/02-optmenu.png`)도 정상 동작.
     - 그러나 live 변경 직후 `canvas.dataset.rop2OptionsApplied` 진단 미러는 여전히 `'1,1,1,4,0,1,0'`으로 동결됨.
- **스크린샷 / 관측 근거**: Pass-1 `gameplay6/p6-00-options-muted.png`; Pass-2 `opt_rank/04-room0-baseline-mapeff-off.png` (`sliceMs=52`), `opt_rank/06-ingame-opt-modified.png`, `opt_rank/07-room0-mapeff-on-scanlines.png` (`sliceMs=142`, `rop2OptionsApplied='1,1,1,4,0,1,0'`), `strict/02-optmenu.png` (`optApplied='1,1,1,0,1,0,1'`).
- **근본 원인**:
  - [src/packs/rop2/index.js:6763-6774](../src/packs/rop2/index.js#L6763-L6774): `applyRoP2OptionIntents(persisted7)` (L6773)가 초기 부트/로드 시점에만 호출되며, `OptMenu` 저장/적용 콜백 경로에서는 `canvas.dataset.rop2OptionsApplied`를 갱신하지 않는다.
- **표준 구조적 수정안 (Canonical Fix Blueprint)**:
  1. `OptMenu` 옵션 확정/저장(`OptMenu_saveFile`) 및 실시간 토글 직후에도 `applyRoP2OptionIntents`를 단일 정본 적용기로 호출하여 런타임 오디오/표시 상태와 `dataset.rop2OptionsApplied`를 항상 1:1 동기화한다.

---

## 5. 2차 독립 검증 결과 (Independent Pass-2 Verification)

- **검증자 / 환경**: `fa-p2-v2` (Pass-2 독립 검증, `http://127.0.0.1:4180/?game=2` 및 `?game=2&patchMode=strict-original` 정상 플레이어 모드 / `?inspect=1`·치트 훅 미사용)
- **런타임 오류 집계 (Pass-2 전 세션 합산)**: `console.error = 0`, `pageerror = 0`, `HTTP >= 400 = 0`

### 5.1 Pass-1 vs Pass-2 적대적 판정 요약 (`Confirmed: 2 / Reclassified: 1 / Rejected-Native: 1 / Added: 0`)

| 결함 ID | Pass-1 판정 | Pass-2 최종 판정 | 심각도 변화 | 핵심 근거 (Live + 정적 + ARM32) |
| --- | --- | --- | --- | --- |
| `P2-G01` | Pass-1 Open (`P1-Major`) | **`[V2-CONFIRMED]`** | `P1-Major` 유지 | Desktop/Mobile 및 `strict-original`(`strict/01-mainmenu.png`) 모두 `#status === "검은방 2 자료를 불러오는 중…"` 고착; 단 `.sr-only`로 시각 겹침은 없으며 a11y/부트 UI 계약 결함([index.js:277-288](../src/packs/rop2/index.js#L277-L288), [styles.css:849-852](../public/styles.css#L849-L852)) |
| `P2-G02` | Pass-1 Open (`P1-Major`) | **`[V2-RECLASSIFIED]`** | `P1-Major` -> **`P2-Minor`** | 25프레임 추적(`T=1..1238ms`)으로 `T=283..1515ms`가 네이티브 `op48` `"1F / 오래된 식당"` 배너(`wait:title`)임을 증명(`p2g02_frames/f05-T0283-wait_title-event-none-cur_false.png` ~ `p2g02_frames/f23-T1238-wait_title-event-none-cur_false.png`); 실제 불일치는 `S21-11` retire `~43ms` 단일 프레임(`gp3/13-trans-T1545-idle-event-none-cur_false.png` -> `gp3/13-trans-T1588-idle-idle-cur_true.png`)에 국한 |
| `P2-G03` | Pass-1 Open (`P2-Minor`) | **`[V2-REJECTED-NATIVE]`** | `P2-Minor` -> **철회 (`NONE`)** | ARM32 `GameData_isExistKGData @0x40cd0` (`MX_sdGetSize @0x2b3b8` `"at"` 체크)와 일치하게 [net-manage.js:130-179](../src/packs/rop2/ui/net-manage.js#L130-L179)에 `4->5->7->8` 및 `ROP2-B10` CLR 탈출 완비(L8-13 주석만 낡음); 세이브 보유 상태에서 `5->7->8` live PASS(`gp3/08-netmanage-withsave-s4.png` ~ `gp3/11b-netmanage-s8-escaped-to-s4.png`) |
| `P2-G04` | Pass-1 Open (`P2-Minor`) | **`[V2-CONFIRMED]`** | `P2-Minor` 유지 | `속도->1`(`frameSliceMs 52->142`), `맵효과 ON` 안개 스캔라인(`opt_rank/07-room0-mapeff-on-scanlines.png`), `단어` 모드(`opt_rank/09-word-speed1-t250ms.png` ~ `opt_rank/11-word-speed1-t1850ms.png`), `localStorage` 영속성(`strict/02`: `1,1,1,0,1,0,1`)은 모두 즉시 작동하나 live `canvas.dataset.rop2OptionsApplied`만 `'1,1,1,4,0,1,0'` 고착 |
| 신규 결함 (`P2-G05+`) | — | **`[V2-ADDED: 0]`** | **0건** | 메뉴·조합 팝업 중첩(`@0x58794..0x587b0` 네이티브 정합)·Esc 전 구간·Ranking 오프라인 재시도·Ending 1·모바일 실터치 전수 점검 결과 신규 UI/로직 결함 미발견 |

### 5.2 Pass-2 실플레이 심층 돌파 & 교차 검수 범위

1. **Ending 1 (`무모한 탈출`) 77스텝 정상 플레이 완주 (`map 0 -> 1 -> 2 -> 3 -> 14 -> 4 -> 6 -> 7 -> 10 -> 9 -> 8 -> gameover`)**:
   - Pass-1에서 `NOT-TESTED`였던 Room 1 가스 차단 후 활성 `Conference *` (`| 고찰 |` `"환풍구 나사를 풀 방법은?"`, `ending1/05-m1-conference-active.png`), Room 2 `화장실/복도` 스팀·경고등(`ending1/05b-m2-idle.png`)·아이템 분해 `손잡이 막대`(`ending1/06-m2-disasm-success.png`)·15초 타임드 `STimer` 선택지(`ending1/07-m2-timed-select.png`), Room 6(`ending1/08-m6-ladder-idle.png`), Room 8(`ending1/09-m8-tank-idle.png`), 적색 `GAME OVER`(`ending1/10-gameover-ending1.png`), 엔딩 수집 확인 모달 `"콜렉션 저장완료"`(`ending1/11-after-gameover.png`) 모두 실플레이로 검증 완료.
   - 탐색 중 발견한 진입 게이트(`GameFrame_KeyPressed` 52ms 키 래치 `ROP2_GF_DEFERRED_KEYS` [index.js:8840-8855](../src/packs/rop2/index.js#L8840-L8855), Room 3 `Conference *` `situSwitch 4` 4단서 조건, Room 4 `ani 15` `zone 3` 스폰) 모두 네이티브 스크립트·입력 사양과 일치함을 확인.
2. **ItemMenu 에러·성공 팝업 중첩 & `QuickMenu`/`GameMenu` `Escape` 전수 점검**:
   - 조합 실패 `"조합에 실패하였습니다."`(`ending1/02-itemmenu-err-merge-overlap.png`), 분해 실패 `"분해가 불가능합니다."`(`ending1/02b-itemmenu-err-disasm-overlap.png`), QuickBag(`ending1/02c-quickbag-coin.png`), 조합 성공 `"아이템이 조합되었습니다."` + `"구리 열쇠 아이템입수"`(`ending1/03-itemmenu-mix-success-popup.png`) 모두 2행 슬롯 위 팝업 중첩 포함 네이티브 `@0x58794..0x587b0` 동작과 정합.
   - `GameMenu` 6탭 `Escape` 1차(오버뷰 복귀) -> 2차(닫힘) 및 `QuickMenu`(`'3'`) `Escape` 복귀 정상 동작 확인.
3. **메뉴·도움말 8탭·컬렉션 4종·랭킹 오프라인·모바일 실터치·`strict-original` 교차 검증**:
   - `MainMenu` 6항목 계단 정렬(`menus/04-main-menu.png`), `HelpMenu` 0..7 전 탭(`menus/05-help-tab-0.png` ~ `menus_b/05-help-tab-7-p2.png`), `Collection` 허브·엔딩·인물·키워드 4카테고리(`menus/17-collection-hub.png` ~ `menus_b/12b-kw-detail.png`), `Ranking` `"예"` -> 500ms/3000ms `"CONNECTING"` + 오프라인 재시도 팝업 및 `Escape` 복귀(`opt_rank/01-ranking-yes-selected.png` ~ `opt_rank/03b-ranking-retry-popup.png`), `strict-original` 모드(`strict/01-mainmenu.png`, `strict/02-optmenu.png`) 모두 클리핑/깨짐 없이 통과.
   - Mobile Portrait `412x915`(`mobile/portrait-412x915-02-mainmenu.png`, `mobile/portrait-412x915-05-room0-idle.png`, `mobile/portrait-412x915-08-gamemenu-item.png`) 및 Landscape `844x390`(`mobile/landscape-844x390-02-mainmenu.png`, `mobile/landscape-844x390-05-room0-idle.png`, `mobile/landscape-844x390-08-gamemenu-item.png`) 레이아웃 정상.
4. **`§1.1` `NOT-TESTED` 2건 정직 분리 근거 (`maps.json` 전수 정적 확인)**:
   - `MiniGame (0..9)`: `maps.json` 내 모든 `op 20` 호출(12곳: `scenes 5, 27, 28, 41, 42, 49, 50, 51, 89, 92, 109, 118`)은 Room 2 이후 다중 챕터 후반 분기에만 존재하며, `ROP2_FAST_ROUTES` pure-walk `'1'`·`'2'` 내 `mg: []`임이 확인되어 치트/점프 훅 없는 정상 실플레이 범위 내 미도달 -> `NOT-TESTED`로 별도 집계.
   - `Credits (EventMgr_drawStaff)`: `maps.json` 내 모든 `op 26` 호출(6곳: `scenes 116, 120, 124, 149, 153, 155`) 역시 클리어 엔딩 후반부 전용 -> `NOT-TESTED`로 별도 집계.

### 5.3 최종 Pass-2 사인오프 (Sign-off)

- **최종 판정**: **CONDITIONAL PASS — `P1-Major` 1건(`P2-G01`) 해결 권고**
- **요약**: Pass-1의 핵심 과대/오판 2건(`P2-G02` `P1->P2` 하향, `P2-G03` `[V2-REJECTED-NATIVE]` 철회)을 정정하고, `NOT-TESTED` 2건(`MiniGame 0..9`, `Credits`)을 `§1.1`에서 투명하게 분리했으며, 실플레이 범위를 Room 1 가스 차단(`Conference *`) 및 Room 2..8 Ending 1 `GAME OVER`까지 확장해 `P0-Blocker 0건`·런타임 에러 `0건`을 확인했다. 잔존 `P2-G01` (`P1-Major`: `#status` a11y 문구 및 `#boot-loading`), `P2-G02` (`P2-Minor`: `~43ms` `S21-11` retire 전환 프레임), `P2-G04` (`P2-Minor`: `rop2OptionsApplied` 진단 미러) 3건은 수정 후 회귀 점검 대상으로 인계한다.

## 2026년 12월 재검증

12월 16~17일 로컬 Chromium에서 검은방 2의 **엔딩 30개**에 모두 도달했다. 각 경로의 도착 상태와 프로필 및 SOB의 엔딩 기록을 대조했다. 엔딩 번호는 내부 ID를 기준으로 쓴다.

| 경로 | 진행 방법과 결과 |
| --- | --- |
| 0~26 | 경로마다 빈 프로필로 타이틀에서 시작했다. 체크포인트를 불러오지 않고 캔버스와 키보드로 진행했다. |
| 26의 선행 조건 | 25번 ‘상처 자국’을 먼저 열었다. 같은 프로필을 다시 열고 ‘다시하기’를 선택해 26번 ‘또 하나의 진상’에 도달했다. 마지막 엔딩 바이트는 2에서 6으로 바뀌었다. 25번은 한 번만 집계했다. |
| 27~29 | 별도의 새 프로필 하나로 49번 방에서 빠른 저장을 했다. 오프라인 상점의 열쇠와 이어하기를 이용해 126번 방 미로의 시간 만료, 미로 20단계 통과, 보너스 이야기 순으로 진행했다. 프로필과 SOB의 마지막 엔딩 바이트는 0 → 8 → 24 → 56으로 바뀌었다. 다시 열어 이어하기를 선택하자 49번 방으로 돌아왔다. |

게임 오버(`OP15`) 24개는 화면에 ID보다 1 큰 번호가 표시됐다. 해금(`OP70`) 6개 중 12·23·25·26번에는 차례로 배드엔딩, 노멀엔딩, 트루엔딩, 히든엔딩이 표시됐다. 28번과 29번의 표시 번호는 각각 29와 30이었다.

### 자동 검사

체크포인트 30건, 보조 경로 6건, 화면·기능 45건이 통과했다. 화면·기능 검사에는 대사 글리프 13개를 다시 확인한 경로도 포함된다. 이 검사는 엔딩 수에 더하지 않았다.

검사기가 아이템 분해 확인을 중복 입력하던 문제를 고쳤다. 새 미니게임과 97번 방의 커서가 준비될 때까지 기다리도록 했다. 23번 경로에서는 7번 방에서 10번 방으로 이동하는 시점도 확인한다. 실제 진행 시간에 맞춰 13번 경로의 검사 시간 제한만 1,792초에서 2,100초로 늘렸다. 게임 타이머는 그대로다.

### 터치와 저장 복구

`--packs=2 --audio=core` 빌드의 `/?game=2`를 모바일 화면(390×844, DPR 1)으로 열었다. 게임 중 퀵메뉴에서 아이템을 장착하고 조합했다. 1번 방에서 밸브(ID 4)를 얻고 빠른 저장을 마치기까지 화면을 236회 눌렀다. 세로·가로·태블릿 화면에서 메뉴 열기와 닫기도 확인했다.

- **방문했던 구간** — 네트워크를 끄고 탭을 닫은 뒤 같은 프로필로 새 탭을 열었다. 이어하기부터 가방 확인과 닫기까지 8회 더 눌렀다. 진행 기록, 프로필, SOB는 저장 당시와 같았다. 서비스 워커가 응답 977건을 모두 제공했다.
- **타이틀만 방문한 경우** — 네트워크를 끄고 처음부터 시작했다. 5.1초 동안 관측한 실패 요청은 수정 전 2,399건에서 수정 후 45건으로 줄었다. 재시도 안내가 표시됐고 다시 연결하자 첫 대사가 나왔다. 안내 중 입력과 이전 장면에서 늦게 도착한 그림은 반영되지 않았다. 방문하지 않은 구간의 오프라인 이용까지 보장하지는 않는다.
- **저장소 오류** — 읽기 또는 쓰기를 한 번씩 거절한 7개 조건에서 재시도로 복구했다. 새 게임에서 사용자가 동의한 진행 삭제는 되돌리지 않았다. 해금 6종에서는 콜렉션 저장 완료 안내를 한 번 누르면 타이틀로 돌아왔다.

### 확인 범위

`P2-G01`의 로딩 상태 표시 해제와 `P2-G04`의 옵션 진단값 갱신을 확인했다. `P2-G02`는 그리기 요청 후 대기 상태로 돌아오는 지점까지 확인했고 GPU가 화면에 표시한 시각은 측정하지 않았다. `P2-G03`은 오프라인 상점의 모의 지급으로 범위를 한정했다. 기존 네 항목의 분류는 유지했다.

실제 휴대전화, 공개 사이트, 통신사 서버와 실결제는 검증 범위에서 제외했다. 원본 대조 결과는 [원본 버그 후보](rop2-original-bug-candidates.md)와 [수정 내역](rop2-original-bug-fixes.md)에서 확인할 수 있다.

### 2026-12-18 엔딩16 제목 색상 보정

- [P2-24](rop2-original-bug-candidates.md#p2-24) 기본 모드에서 빈 저장 상태로 시작해 캔버스 입력만으로 `엔딩16 [농락]`에 도달했고 게임 오버 ID 15로 끝났다. 프로필과 SOB 바이트는 `[0, 128, 0, 0]`으로 수정 전과 같았다.
- `엔딩1 [위험한 선구안]`과 `엔딩10 [기나긴 추락]`의 제목 화면은 수정 전 캡처와 바이트 단위로 같았고 엔딩과 저장 기록도 같았다.
- 실제 스크립트와 비트맵 폰트로 한 별도 240×400 렌더러 비교에서 검사 48개가 모두 통과했다. 대괄호를 포함한 `[농락]`의 흰 픽셀 87개만 검게 바뀌었고 주황색 픽셀 100개는 그대로였다. 엄격 모드와 `ROP2-B26`을 끈 그림은 서로 바이트 단위로 같았다.
- 단위 검사 2,605개와 정책 및 ARM32 검사 16개가 모두 통과했다. 끝까지 플레이한 것은 기본 모드뿐이며 실제 휴대전화와 배포 사이트에서는 확인하지 않았다.
