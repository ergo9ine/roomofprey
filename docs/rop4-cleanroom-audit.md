# 팩4 클린룸 감사 현황

> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
> 현재 팩 4의 자바스크립트 파일은 `src/packs/rop4/`에 165개 있다. 진입점 등 최상위 파일 2개와 `host/` 12개, `core/` 58개, `render/` 35개, `ui/` 51개, `resources/` 7개로 구성된다.

검은방 4 웹 포팅을 원본 APK(`roomofprey4_64bit_v6.apk`)와 대조한 기록이다. 1~3차 감사 결과는 각 회차의 기준을 유지했다. 2026년 12월 19일 추가 검증은 [실플레이 감사](rop4-live-parity-audit.md)에 정리했다.

## 방법

- 근거는 APK 하나다. 게임 코드 `assets/guest/libroomofprey4.arm32`(ARM32 ELF, `1,525,767` B; `PT_LOAD[1]` 코드·데이터 세그먼트 `off=0x0..0xef9a4` = `981,412` B 범위에서 VA == 파일 오프셋), 데이터 `assets/data.vfs.mp3`(`29,605,200` B, SHA-256 `32ac4bd963b11ddbd7f358948533c2d63ed483d68ac44dbc24491a23d7aeae38`, `2,206` VFS 레코드), Android 호스트(`classes.dex`, `libmidas_bridge.so`)를 디스어셈블·Unicorn ARM32 에뮬레이션으로 직접 확인한다.
- 팩 4(`roomofprey4_64bit_v6.apk`, `35,686,198` B, SHA-256 `7f4f70224e61d4ade79cb2a0e86602cce3b77d3993484e8a89f97d01c53c6d78`)는 `docs/PORT_COMPLETION_PLAN.md` §7 기준에 따라 **Domain A**(정적·단위·KB·에셋 완전성), **Domain B**(83개 ARM32 Unicorn 차분 동치 스위트 + 헤드리스 Chromium), **Domain C**(실물 Android 기기 비교 — 자동 CI 범위 밖)로 검증 증거를 분리해 전 영역(`S01`–`S24`)을 검증한다. 2차 클린룸 감사에서는 전체 모듈을 ARM32 ELF/DEX/VFS 원천과 1:1 재대조하고, 실제 출하 데이터에서 도달 가능한 원본 버그 후보를 분류했다.
- 원본 ARM32 및 v6 오프라인 호스트와 동작이 달라지는 규칙은 **46개**다. 원본 버그 보정은 `ROP4-B01`~`ROP4-B44`, 오프라인 서비스 대응은 `ROP4-D01`·`ROP4-D02`다. [보정 근거](rop4-original-bug-fixes.md)와 [정책 코드](../src/packs/rop4/core/patches/policy.js)를 함께 관리한다.

## 영역별 결과

| 영역 | 내용 | 1차 | 2차 | 선언적 정책 · 핵심 검증 근거 |
|---|---|---|---|---|
| S01 | 스크립트 VM: 동작 명령 (`EventMgr::onFunction @0x8add8`, 121개 옵코드) | 검증 완료 (Domain A/B) | 원작 유지 1 (`S01-R2-01`) | `src/packs/rop4/core/vm.js`, `opcode.js`, `event-effects.js`; `rop4-parity-vm`, `rop4-parity-corpus`, `rop4-audit-H1-vm` 스위트. 172개 씬 + 139개 시스템 뱅크(`5,320` 함수 청크) 디코드 및 Unicorn 대조 통과; 코퍼스 등장 `102`종 포함 `106/121`개 활성 옵코드 실행(코퍼스 `0`회 등장 미사용 `15`종 `8,30..32,62,70,83..87,96,98..100`은 fail-closed 가드). `op34`/`op43`/`op111` 실구동 연동, `ProcEvt @0x7e270`·`PostRender @0x8a588` `pTone` quirk(`S01-R2-01`) 원작 유지. |
| S02 | 스크립트 VM: 조건·이벤트·상태 뱅크 (`Interpreter::doEvent @0x9fdac`, 19개 조건 코드) | 검증 완료 (Domain A/B) | 원작 유지 1 (`S02-R2-01`) | `src/packs/rop4/core/cond.js`, `state.js`, `patches/policy.js`; 3,894/3,894 조건 청크 exact-EOF 파싱. 코퍼스 등장 `17/19`개(`0..15, 18`) 조건 코드 실행(코퍼스 `0`회 등장 `16, 17`은 fail-closed 가드). 범위 밖 술어(`0x80..0xeb`) 및 분기 수 `> 29` 경계는 `ROP4-B01` 선언적 정책으로 제어하며, `GetSwitchEvent @0x90428` `cond 3` 엔딩 뱅크(`id 1310`) 및 `-1` 스킵(`S02-R2-01`) 원작 유지. |
| S03 | 방 그리기: 배경·오브젝트·스프라이트 (`DrawMap`, `DrawObject`, RGB565 GBM) | 검증 완료 (Domain A/B) | 원작 유지 1 (`S03-R2-01`) | `src/packs/rop4/render/scene.js`, `image-codec.js`, `spritedef.js`, `ui565.js`, `objectrt.js`; `rop4-parity-room-{drawmap,mapimg,objects,objset,evtfx,frames,prims,wired}` 및 `rop4-parity-ui-blit` 통과. `ncolAni` 회전 파트(`df1444_0`, `df1452_0`), `colAni` 옵션 토글 연동 및 `Objects::DrawObjects @0xbc5bc/@0xbc674` 컬링 quirk(`S03-R2-01`, 코퍼스 오컬링 `0`건) 원작 유지 확인. |
| S04 | 화면·카메라 효과 (`Camera::ProcCamera`, 페이드/셰이크/커버/PTone `op97`/Screen `op95`/Gray `op94`) | 검증 완료 (Domain A/B) | 결함 없음 | `src/packs/rop4/render/prim565.js`, `roompaint.js`, `mapdraw.js`, `vm.js`; `rop4-parity-room-camera`, `rop4-parity-ui-effects`, `rop4-parity-room-evtfx` 통과. `Camera::SetGrayPalMap @0xaace8`(`op94` 20개 코퍼스 사이트) 및 `DrawFocusLine @0x8373c` 패리티 확인(S03/S04 공통 `DrawObjects` 컬링 quirk은 S03 `S03-R2-01`에 기록). |
| S05 | 월드 커서와 입력 (`Cursor::MoveTouchXY @0x6030c`, 4px 탭 게이트 `@0x97e78`, 드래그 팬) | 검증 완료 (Domain A/B) | 원작 유지 1 (`S05-R2-01`) | `src/packs/rop4/core/input.js`, `core/cursor-frame.js`, `render/cursor.js`; `rop4-parity-world`, `rop4-parity-world-session`, `rop4-parity-room-cursor`, `rop4-parity-room-checkobject` 통과. `Cursor::DrawEffect @0x5e6a0`(`dir=0` 고정·`motB` `maxFrame` 비교, `S05-R2-01`) 원작 유지. |
| S06 | HUD와 게임 화면 크롬 (`GameFrame` 상태 2/3/4, 31개 프레임 `0..30`) | 검증 완료 (Domain A/B) | 결함 없음 | `src/packs/rop4/ui/framehost.js`, `frames/gamehud.js`, `frames/index.js`, `render/controls.js`; `rop4-parity-ui-hud`, `rop4-parity-ui-hud2`, `rop4-parity-ui-hudmount`, `rop4-parity-ui-data`, `rop4-parity-ui-sprites` 통과. `GameFrame::SelectMenu @0x9727c`·`GotoCharacterMenu @0x80428` 및 `CollectPopup` 채널 `0..1` ARM32 패리티 확인. |
| S07 | 부팅·로딩·타이틀 (`TitleFrame` 23상태, `MenuFrame` 7행, `GameStart` 4버튼, `NewLoad` 3슬롯) | 검증 완료 (Domain A/B) | 도달 불가 1 | `src/packs/rop4/core/titleflow.js`, `ui/frontend.js`, `ui/frames/{title,menu,game-start,new-load}.js`; `rop4-parity-ui-frames`, `rop4-parity-ui-frontmount`, `rop4-parity-ui-menu`, `rop4-titleflow`, `rop4-title-menu-dispatch`. 7개 메인 메뉴 행 정합 및 `TitleFrame` 오프라인 미도달 상태(`2..5,7,8,0xc,0x15..0x17`, S08 `Option` `comp 3` 미도달 분기 포함) 1건 확인. |
| S08 | 시스템 메뉴: 옵션·도움말·종료 (`Option` 27, `Help` 25, `SelSaveSlotFrame` 28) | 검증 완료 (Domain A/B) | 승인된 보정 1 (`ROP4-B02`), 원작 유지 1 (`S08-R2-02`) | `src/packs/rop4/ui/frames/{option,help,save-slot-select}.js`; `rop4-parity-ui-option`(33개 Unicorn 시나리오), `rop4-parity-ui-help`, `rop4-parity-ui-saveslot`. `Option::SetOptionFrame @0xbe76c` 5행·11바이트(`FS+0x12..0x1c`) 증명. `Option::UI_OnSpriteEndFrame @0xbee14` 인게임 닫기 BGM 미재개를 `ROP4-B02`로 승인 보정, `NewLoad`/`Help` 흑색 배경 위 `320x240` 블렌드(`S08-R2-02`) 원작 유지(`Option` page-0 `comp 3` 미도달 분기는 S07 묶음 참조). |
| S09 | 대화·텍스트·폰트 (`SetTextScript @0x89ec8`, CP949 MX 비트맵 폰트, 마크업, `op77` 플레이트) | 검증 완료 (Domain A/B) | 원작 유지 1 (`S09-R2-01`) | `src/packs/rop4/render/{efont,font,mxtext,markup,dialogue}.js`, `ui/{eventmgr,eventpresenter,uitext}.js`; `rop4-parity-dialogue`, `rop4-parity-text`, `rop4-parity-text16`, `rop4-parity-text-alpha`, `rop4-parity-text-counted`, `rop4-parity-text-mapsetback` 통과. `MX_fntInit @0x41494` 알파 블렌드·`op65` 배경·`EFont::GetNextLenEvent @0x7c0c0` `#` 이스케이프(`814/872`건, `S09-R2-01`; 미도달 형제 `_N` `0`건 별기) 확인. |
| S10 | 선택지 (`op104..107` `SetSelect`, 타이머 선택지 `STimer`, `op41` 루트 선택) | 검증 완료 (Domain A/B) | 원작 유지 2 (`S10-R2-01`, `S10-R2-02`) | `src/packs/rop4/ui/{eventmgr,routehost}.js`, `core/select.js`; `rop4-parity-select`, `rop4-parity-ui-route`, 헤드리스 `rop4-choice-*` / `rop4-select-timer-no-auto-answer` 검증. `DrawPreRouteSelect @0x82850`(`S10-R2-01`, 22개 `op41`) 및 `onReleasedComponent @0x86734`(`S10-R2-02`, 56개 `op104..107`) 원작 유지. |
| S11 | 아이템과 인벤토리 (프레임 3, 아이콘 `df483_0`, 조합·사용·조사) | 검증 완료 (Domain A/B) | 원작 유지 1 (`S11-R2-01`) | `src/packs/rop4/ui/frames/inventory.js`, `core/{inventory,item-bag}.js`. 아이템 표 182행, 조합식 38개, 분해 표 17행을 원본과 대조했다. 가방이 찬 경우 조합은 두 칸을 먼저 비운다. 두 결과물을 만드는 분해와 빈칸이 없는 직접 지급의 한계는 [후보 목록](rop4-original-bug-candidates.md)에 기록했다. |
| S12 | 수첩·컬렉션·코스튬 (`CharMenu` 4, `ProfileBase` 5, `CollectDetail` 6, `Keyword` 7, `ColEnd` 8, `Mission` 9, `Timeline` 14, `MiniMap` 15, `Costume` 16..19) | 검증 완료 (Domain A/B) | 승인된 보정 2 (`ROP4-B03`, `ROP4-B04`), 원작 유지 2 (`S12-R2-03`, `S12-R2-04`), 도달 불가 2 | `src/packs/rop4/ui/frames/{character-menu,profile-base,collection-detail,keyword,ending-collection,mission,timeline,minimap,costume,costume-buy,collection-registry}.js`; 24개 `rop4-parity-notebook-*` 및 `rop4-parity-collection-*` 통과. `Keyword` ALL 탭 잠금·`"00."` 번호(`ROP4-B03`) 및 `CollectDetail` 잠금 제목·방명(`ROP4-B04`) 승인 보정, `Timeline`/`MiniMap` 320x240 블렌드(`S12-R2-03`)·`CollectDetail::Free` `CSV_Load(7)`(`S12-R2-04`) 원작 유지, `CostumePageBuy nMissing===2` 및 미도달 CSV/메모리 가드 2건 도달 불가 제외. |
| S13 | 미니게임 A (`op34` 6개 패밀리 중 BlockPuzzle `0..1`, DoorBlock `4`, Lock `10`, 공통 `MiniGame::Result @0xafc1c` / `FinishMiniGame @0x89810`) | 검증 완료 (Domain A/B) | 승인된 보정 1 (`ROP4-B05`), 원작 유지 1 (`S13-R2-02`) | `src/packs/rop4/core/minigames/{core,block-puzzle,door-block,lock}.js`, `ui/minigame.js`, `index.js`; `rop4-parity-minigames`, `rop4-audit-H4-minigames` 통과. `DoorBlock` `g===1` 검증 생략(`ROP4-B05`) 승인 보정, `BlockPuzzleCheckResult` 9번째 셀 단락·`Lock` `#` 무시(`S13-R2-02`; 미사용 `BlockPuzzleKeyProc @0xad7f8` 호출 0건 제외) 원작 유지. |
| S14 | 미니게임 B·배틀·QTE (`op34` MicroScope `2..3`, Synchro `5..6`, KeyPad `7..9`, `op60/58/59` 배틀, `op38` QTE, `op25` EyePlay) | 검증 완료 (Domain A/B) | 승인된 보정 1 (`ROP4-B06`), 원작 유지 1 (`S14-R2-02`), 도달 불가 1 | `src/packs/rop4/core/minigames/{microscope,synchro,keypad}.js`, `core/{battle,qte}.js`, `ui/{battlehost,qtehost}.js`; `rop4-parity-minigames`, `rop4-parity-battle`, `rop4-parity-battle-presenter`, `rop4-parity-qte` 통과(6개 패밀리 11개 `gameIdx 0..10` 완비). `DrawEyePlay` `match!==0` Y좌표 오참조(`ROP4-B06`) 승인 보정, `BattleEnd` 페이드 생략(`S14-R2-02`) 원작 유지, `MicroScopeRender` 음수 클램프(`df2170_0` `500x240`, `max=300>=0`) 도달 불가 제외. |
| S15 | 저장·불러오기·프로필 (`DGame 0x1582`, `Common 0x6A`, `Cash`, `Option 0x0B`, `QuickSave` 프레임 13) | 검증 완료 (Domain A/B) | 원작 유지 1 (`S15-R2-01`) | `src/packs/rop4/core/{save,common-record,bonus}.js`, `ui/quicksave.js`, `ui/frames/save-slot-select.js`; 11개 `rop4-parity-saves*` 및 `rop4-parity-bonus` 통과. `FS_SaveOptionData` 정적 트레일러(`+0x1d..+0x1e` 미사용) 확인 및 `QuickSave::Init @0xc60c4` `mode===0` 저장 잠금·`s8` 카운터·보너스 만석 탈락(`S15-R2-01`) 원작 유지. |
| S16 | 오디오와 진동 (`SoundMgr::PlaySound @0xc9574`, 87개 Ogg `df1596_0..df1682_0`, 65슬롯 효과음 프리로드, 진동) | 검증 완료 (Domain A/B) | 결함 없음 | `src/packs/rop4/resources/audio.js`, `ui/audio-host.js`, `core/vm.js`; `rop4-parity-audio`(160개 Unicorn 랜덤 스크립트 대조 통과), `pack4.audio` 87/87 OggS 전단사 검증. `SM_Resume @0xc9380` BGM-off 시 SFX 재개 생략 및 `SoundMgr::Vibrate(500) @0xc969c` `options[3]` 연동 확인. |
| S17 | 엔딩·게임오버·크레딧 (40개 엔딩 `0..39`, `op111`, `op26` 게임오버, 크레딧 `op43` `LoadStaff @0x83630`) | 검증 완료 (Domain A/B) | 결함 없음 | `src/packs/rop4/render/endingscreen.js`, `host/boot.js`, `core/vm.js`; `rop4-parity-saves-gameover`, `rop4-parity-saves-credits`, `rop4-play-routes-E1..E4`, `rop4-endings*`, 헤드리스 `rop4-ending-walk-{01,17,39}` / `rop4-credits-35`. `sys 455 F0`(엔딩 35 동일 청크) 및 `sys 456`(엔딩 36 `F0->F1` 분리 청크) `op43` 크레딧 흐름 확인. |
| S18 | 타이머·시계·프레임 속도 (`DrawTimer @0x92214`, `op44..46`, `SDKConfig::setMaxFPS @0x6215c`, `op34`/`op38` 일시정지 순서) | 검증 완료 (Domain A/B) | 원작 유지 2 (`S18-R2-01`, `S18-R2-02`), 도달 불가 2 | `src/packs/rop4/core/{timer,clock,rng,vm}.js`; `rop4-audit-H5-clock`, `rop4-qte-wired`(P4-C07), `rop4-parity-vm` 통과. `UM_Rand @0xd286c` 및 `QTE::proc @0xc55ac` 일시정지 해제 순서 확인; `ProcInsTimer`(`S18-R2-01`)·`DrawTimer durSs`/`op45`(`S18-R2-02`) 원작 유지, 미사용 `op30`(`InsTimerTimePlus`)·1시간 초과(`DrawTimer`) 2건 도달 불가 제외. |
| S19 | 챕터 진입·씬 0 분기·보너스/에피소드 해금 (`evalScene0Entry` `cond 0` -> 씬 48/163, `SetEpBuyPop`) | 검증 완료 (Domain A/B) | 결함 없음 | `src/packs/rop4/core/titleflow.js`, `ui/episode-buy.js`; `rop4-parity-saves-bonus-boot`, `rop4-parity-saves-host-bonus`, `rop4-episode-buy-hook` 통과. v6 APK `GetHaveEpisode @0x89300` NOP 및 `Patch_Result @0xb5d40` 패리티 확인. |
| S20 | 리소스와 데이터 추출 (`2,206` VFS 레코드, `2,056` 파일, 3-lane 스프라이트 스테이징, Bucket A/B/U) | 검증 완료 (Domain A/B) | 결함 없음 | `tools/asset-completeness-rop4.mjs` (**15/15 PASS**), `tools/apk-kb/pack4-completeness.mjs`, `rop4-parity-resources`, `rop4-unreferenced`. `defs/`(42)·`rest/defs/`(646)·`ui/sprites.json`(188, QTE 전용 `df2180_0` 136개 회전 파트 포함·`uidata.json` 참조 0건) 계약 확인. 아래 추록 §2 상세 계약 참조. |
| S21 | 호스트 수명주기와 프레임 루프 (`GameImpl::update/draw`, `onHide`/`onShow`, `ROP4_PLUGIN`, `bootPack4`) | 검증 완료 (Domain A/B) | 결함 없음 | `src/packs/rop4/index.js`, `host/boot.js`, `ui/frontmount.js`; `app-rop4-host`, `rop4-touch-gate`, `rop4-parity-ui-device` 통과. `GameImpl::pause @0x97abc`/`resume @0x97af8`·`PlayTimePause @0x95eac`·`FrontMount` 키보드/SR 미러(`host.dsp` 모달 포함 · H4 `#rop4-shell` 경계 유지) 패리티 확인. |
| S22 | 화면 배치·확대·입력 좌표 (`classes.dex` `FixedRenderGeometry` `touchX/touchY` + `GameSurface.onTouchEvent`) | 검증 완료 (Domain A/B) | 결함 없음 | `src/packs/rop4/index.js` (`projectRoP4TouchPoint`, `rop4CanvasPx`); `rop4-fit`, `rop4-touch-gate`, `tests/unit/platform/platform-tooling-p1.test.js`. 레터박스 여백 제거, `Math.trunc` 절사, `[0, 399] × [0, 239]` 클램프 및 비-캔버스 DOM 경계 차단 일치. |
| S23 | 네트워크·온라인 기능 (`BuyCollection` 20..22, `Community` 23, `Contact` 24, `MiniGamePage` 26, `Redeem` 29, `CostumePageBuy` 19) | 검증 완료 (Domain A/B · 승인 정책) | 결함 없음 | `src/packs/rop4/ui/{offline-service,network,framehost}.js`, `frames/{buy-collection,community,contact,minigame-page,redeem,costume-buy}.js`; `ROP4-D01` / `ROP4-D02` 선언적 정책 적용. `Redeem::PadKeyInputChar(11) @0xc63f4` 및 `Option DSPMenu` state 2·`60,000 ms` 타임아웃 `state 8/9` 원본 유지 확인. |
| S24 | 브라우저 통플레이와 견고성 (실제 Chromium 구동, 0 콘솔/페이지 오류, 세이브 복원, 엔딩 도달) | 검증 완료 (Domain B) | 결함 없음 | `tests/headless/rop4-cases.mjs` (`43`개 브라우저 실구동 케이스), `tests/headless/rop4-collection-cases.mjs` (`4`개), `tests/headless/rop4-mobile.mjs` (`20`개), 단독 헤드리스 스위트 `25/25 PASS`(`rop4-audio-options`, `rop4-audio-sfx`, `rop4-controls`, `rop4-event-cases`, `rop4-online-cases`), `scripts/qa-headless.mjs --game 4` (ephemeral 포트). 2차 감사 실브라우저 프로브(`1280x800` / `390x844`) `0` 오류 확인. Domain C 실물 Android 비교는 별도 수동 범위. |

참고: 팩 4는 1차에서 **Domain A 정적/에셋 완전성 + Domain B 83개 ARM32 Unicorn 차등 스위트(1,845/1,845 PASS)** 로 전 영역을 검증했고, 2차 클린룸 감사에서 전 영역 ARM32 ELF/DEX/VFS 재대조를 통해 **도달 가능 후보 21건(`Approved 5건` `ROP4-B02`..`ROP4-B06` + `keep-native 16건`)** 및 **도달 불가 6건**을 확정했다. 실물 Android 단말 나란히 비교(Domain C)는 자동 CI 범위 밖이다.

## 사용자 결정 대기

없음.

## 2026년 12월 19일 추가 검증

로컬 표준 빌드(`--audio=core`)에서 PC와 터치로 각각 엔딩 40개를 열고, 재실행한 뒤 원래 저장한 방으로 돌아왔다. 컬렉션 달성률은 두 환경 모두 100%였다. 터치는 Chromium의 가로·세로 화면에서 에뮬레이션했다.

| 확인 항목 | 결과 |
| --- | --- |
| [트루 엔딩 후 이어하기](rop4-live-parity-audit.md#트루-엔딩-직후-이어하기) | 기존 저장으로 엔딩 등록 지점 114곳을 두 환경에서 확인했다. 저장한 방을 복원해 가방을 조작할 수 있었던 횟수가 226/228회에서 228/228회로 늘었다. |
| [엔딩 등록 지점](rop4-live-parity-audit.md#같은-엔딩을-등록하는-다른-방) | 명령 111이 있는 124곳 중 114곳에 실플레이로 도달했다. 진입 명령을 찾지 못한 방 9곳과 타이머가 꺼진 뒤의 분기 1곳은 제외했다. |
| [가방이 가득 찬 경우](rop4-live-parity-audit.md#가방이-가득-찼을-때의-조합과-분해) | 16칸을 인위적으로 채운 뒤 네 종류의 물건을 분해하면 두 번째 결과물이 누락됐다. 누적 플레이 중 관측한 최댓값은 7칸이었다. 원본 유지 후보 `S11-R2-01`에 재현 조건을 남겼다. |

원본 버그 10건을 추가로 확인하고 기본 모드에서 보정했다. 컬렉션 열람과 엔딩 재달성(`ROP4-B35`·`B36`), 여섯 방의 조사 기록(`B37`~`B42`), 꿈속 문의 방향과 횟수(`B43`), 저장 실패 시 미션 횟수(`B44`)가 대상이다. 후보 번호와 원본 근거는 [원본 버그 보정표](rop4-original-bug-fixes.md)에 기록했다. 웹 포트에서 발생한 14건은 [실플레이 검증](rop4-live-parity-audit.md)에 구분했다.

## 기록 위치

- ARM32 Unicorn 하네스 및 골든 픽스처: `tools/rop-audit/rop4*.py` (66개 + `pack4_adapter.py` · `build_rop4_extras.py` = 68개 Python 파일), `tests/fixtures/rop4-parity-*` (20개 디렉터리, 763개 골든 JSON), `reference/kb/rop4/`.
- [원본 버그 후보](rop4-original-bug-candidates.md) 59건 중 44건을 보정하고 15건은 원작 동작을 유지했다. 도달 불가 6건은 제외했다.
- [승인된 보정과 예외](rop4-original-bug-fixes.md)는 총 46개 규칙이다. 여러 후보를 한 규칙으로 다루는 경우와 후보 표 밖의 규칙이 있어 후보 수와 구분한다.

---

## Phase 4 자동화 ARM32 차등 검증 및 행동 종결 추록 (2026-11-25)

### 1. 감사 근거 · 바이너리 출처 · 검증 도메인 (`Domain A` / `Domain B` / `Domain C`)

- **바이너리 및 스테이징 핀**:
  - 원본 APK: `roomofprey4_64bit_v6.apk` (`35,686,198` B, SHA-256 `7f4f70224e61d4ade79cb2a0e86602cce3b77d3993484e8a89f97d01c53c6d78`)
  - 게스트 ARM32 바이너리: `assets/guest/libroomofprey4.arm32` (`1,525,767` B; `PT_LOAD[1]` `off=0x0..0xef9a4` = `981,412` B 범위 내 VA == 파일 오프셋, `PT_LOAD[2]` `off=0xef9a8 va=0xf09a8 filesz=0x25a8 memsz=0x11cd8`)
  - Android 호스트 브리지: `classes.dex` (`2,110,052` B; `FixedRenderGeometry` `codeOff 247340/247032/247112`, `MainActivity$GameSurface.{onMeasure,onSurfaceChanged,onTouchEvent}` `codeOff 249836/250000/247928`), `libmidas_bridge.so` (`3,878,072` B)
  - 데이터 VFS: `assets/data.vfs.mp3` (`29,605,200` B, SHA-256 `32ac4bd963b11ddbd7f358948533c2d63ed483d68ac44dbc24491a23d7aeae38`), `2,206` VFS 레코드 (`2,205` 기명 + `1` 무기명 `#2203`), `2,201` 리소스 ID (`0..2200`)
  - 스테이징 런타임 자산: `public/assets4/` — `2,056` 추적 파일, `45,690,331` B (`.gitattributes` `-text` 봉인, `tests/unit/rop6/rop6-build.test.js` `staticTotal = 1,665,232,437` 핀 유지)
  - 논리 해상도 · 방향: `400 × 240` 가로 고정 (`screenOrientation = 0`, `getGraphics @0x97c1c`)
- **Domain A (정적 · 단위 · KB · 에셋 완전성 검증 — 2026-11-25 실행 및 통과)**:
  - `npm run kb:verify -- --pack 4`: **PASS** (`KB=OK (apk:verified, cache:3) | ASSETS=OK | sha=7f4f70224e61`)
  - `node tools/asset-completeness-rop4.mjs`: **15/15 PASS** (10개 핵심 `pack4.*` 검사 + 5개 Phase 4 구조 검사)
  - `npm run test:pack4:fast`: **427/427 PASS**
  - 엔딩 · 미니게임 · 배틀 · QTE · 온라인 프레임 · 미참조 에셋 31개 스위트: **455/455 PASS**
  - Phase 4 완료 검증 스위트(`tests/unit/platform/platform-tooling-p1.test.js` 내 `p4-pack4-completion`): **PASS**
  - Pack 4 소스/테스트 인벤토리: `src/packs/rop4/**` 194개 JS 모듈(`ui/frames/` 28개 프레임 모듈, `core/minigames/` 10개 모듈), 통합 단위 스위트 `tests/unit/rop4/` 22개 + 플랫폼 통합 스위트(`tests/unit/platform/platform-tooling-p1.test.js`).
- **Domain B (ARM32 Unicorn 차분 동치성 + 헤드리스 Chromium 실브라우저 — 2026-11-25 실행 및 통과)**:
  - `npm run diff:pack4 -- --probe` (`tools/diff-harness/pack4_adapter.py`): **PASS** (`boot ≈ 260 ms`, `snap ≈ 0.6 ms`, `restore ≈ 0.12 ms`, `vfs = 2206`, `screen = 400x240`)
  - ARM32 Unicorn 차분 동치 스위트 83개(현 `tests/unit/rop4/` 통합): **1,845/1,845 PASS** (0 fail, 0 skipped). 근거 하네스: `tools/rop-audit/rop4*.py` 66개 (Unicorn CPU 하네스 `rop4*-cpu.py` 49개 + 게스트/디스어셈블러 17개; `pack4_adapter.py` · `build_rop4_extras.py` 포함 총 68개 Python 파일), `tests/fixtures/rop4-parity-*` 20개 디렉터리 763개 골든 JSON 픽스처.
  - 헤드리스 Chromium 브라우저 실구동 (`scripts/qa-headless.mjs --game 4`, ephemeral localhost 포트): Phase 4 핵심 케이스 검증 통과.
- **Domain C (실물 Android 단말 나란히 비교 — 자동 CI 미실행)**:
  - 실물 Android 기기에서 `roomofprey4_64bit_v6.apk`와 웹 포팅을 육안·실터치로 나란히 비교하는 Domain C 검증은 자동화된 CI 범위 밖이며, Domain A/B 통과로 대체하지 않는다.

### 2. 리소스 스테이징 및 미참조/컷 콘텐츠 보존 계약 (`S20`)

- **3-Lane 스프라이트 정의 스테이징 계약 (Top-Level `sprites.json` 없음)**:
  - Pack 4는 최상위 `public/assets4/sprites.json`을 생성하지 **않으며**, 모든 스프라이트 정의(`parseRoP4SpriteDef` exact-EOF 바이트 동치)를 다음 3개 레인으로 분할 스테이징한다:
    1. `public/assets4/defs/df<id>_0.json` (인덱스: `public/assets4/defs/manifest.json`) — 핵심 씬/오브젝트 스프라이트 정의(`42`개)
    2. `public/assets4/rest/defs/df<id>_0.json` (인덱스: `public/assets4/rest/manifest.json`) — 보조·컬렉션·캐릭터 스프라이트 정의(`646`개)
    3. `public/assets4/ui/sprites.json` — 번들 UI 스프라이트 정의(`188`개, `createUiAssets`가 `preloadCore()` 시 선적재)
  - 이 계약을 유지함으로써 `.gitattributes`로 `-text` 봉인된 `public/assets4/manifest.json` 및 `tests/unit/rop6/rop6-build.test.js`의 `staticTotal` 핀(`1,665,232,437` B)을 단 1바이트도 훼손하지 않고 `100%` 리소스 커버리지(`0..2200`, `2,201` ID)를 달성한다.
- **Bucket B (`109`개 실사용 프레임/이벤트 에셋) & Bucket A (`248`) + Bucket U (`13`) = `261`개 컷 콘텐츠 보존** (`tests/fixtures/rop4-unreferenced/buckets.json` 및 `docs/CUT_CONTENT_CATALOG.md`, `tools/asset-completeness-rop4.mjs` 15/15 자동 검증):
  - **Bucket B (`109`개, 109/109 디스크 및 런타임 연결 완료)**: `ui-auto-framed` `23`개 (`df1887_0..df1939_0`) + `direct-load` `3`개 (`df2127_0` Timeline, `df2129_0`/`df2130_0` Contact) = **26/26** `createFrontEnd` 프리로드(`missing: []`), `df531_0..df613_0` `83`개 (`0x213..0x265`) = **83/83** `rest/manifest.json` 및 `public/assets4/rest/images/` 스테이징 확인(`op69/70` `LoadCloseImage @0x81e08` `0x213 + id`, `op63/64` `LoadCutInImage @0x81de4` `0x257 + id`, `CollectDetail::PD_LoadPicture @0x540bc`).
  - **Bucket A (`248`개) + Bucket U (`13`개: CG 7 + 배너 6) = `261`개 컷 콘텐츠 보존**: `public/assets4/rest/images/` 및 `reference/assets/rop4/` 원본 VFS 레코드 양쪽에 **261/261 보존** 확인(삭제 및 완전성 오류 취급 금지).

### 3. 2026-11-25 실행 검증 명령 및 결과 요약

| 검증 명령 | 도메인 | 결과 |
|---|---|---|
| `node tools/asset-completeness-rop4.mjs` | Domain A | **PASS (15/15 checks)** — 2,056 files, 45,690,331 B, 2,206 VFS records, 109 Bucket B, 248+13 Bucket A/U preserved |
| `npm run kb:verify -- --pack 4` | Domain A | **PASS** — `KB=OK (apk:verified, cache:3) \| ASSETS=OK \| sha=7f4f70224e61` |
| `npm run diff:pack4 -- --probe` | Domain B | **PASS** — `vfs=2206 screen=400x240` |
| `npm run test:pack4:fast` | Domain A | **PASS (427/427)** |
| `rop4-parity-*` (83 suites, 현 `tests/unit/rop4/`) | Domain B | **PASS (1,845/1,845)** — 49 Unicorn CPU harnesses / 763 golden fixtures |
| Pack 4 ending / minigame / battle / QTE / online / unreferenced (31 suites) | Domain A/B | **PASS (455/455)** |
| `p4-pack4-completion` (`tests/unit/platform/platform-tooling-p1.test.js`) | Domain A | **PASS** (completeness, PatchPolicy, op34, v6 touch, titleflow, audit docs) |
| `node scripts/qa-headless.mjs --game 4` (ephemeral port) | Domain B | **PASS (6/6 browser-live cases)** — `rop4-boot-funnel`, `rop4-scene-boot`, `rop4-dialogue-line`, `rop4-save-continue`, `rop4-audio-bgm`, `rop4-ending-walk-39` |

---

## 2차 클린룸 감사 추록 (2026-11-26)

2차 클린룸 감사에서는 `roomofprey4_64bit_v6.apk`(`assets/guest/libroomofprey4.arm32` `1,525,767` B, `assets/data.vfs.mp3` `29,605,200` B, `classes.dex` `2,110,052` B, `libmidas_bridge.so` `3,878,072` B), 출하 코퍼스(`public/assets4/scenario.json` `172` 씬 + `139` 시스템 뱅크 = `311` 뱅크, `5,320` 함수 청크, `3,894` 조건 청크, `public/assets4/content.json`, `public/assets4/maps.json`), 및 `src/packs/rop4/**` 전 모듈을 4개 도메인(호스트·VM·월드·메뉴)으로 분할해 Capstone ARM32 역어셈블과 직접 교차 검증했다.

### 1. 선언적 패치 정책 확장 (`ROP4-B01`..`ROP4-B06`, `ROP4-D01`, `ROP4-D02`) 및 `21/21` 도달 가능 후보 분류

- **신규 승인 보정 (`ROP4-B02`..`ROP4-B06`, 총 `8`개 정책 규칙)**:
  - **`ROP4-B02`** (`S08-R2-01`, `src/packs/rop4/ui/frames/option.js`): `Option::UI_OnSpriteEndFrame @0xbee14..0xbee20`에서 메뉴 효과 ON(`opt[10] === 1`, 출하 기본값) 상태로 인게임 `Option`을 닫을 때 `PlayGameBgMusic()`을 호출하지 않아 방 BGM이 영구 소음되는 결함을 `patched`에서 복원(`strict-original`은 무음 재현).
  - **`ROP4-B03`** (`S12-R2-01`, `src/packs/rop4/ui/frames/keyword.js`): `Keyword::KW_SetKeyInfo @0xa50e4..0xa5218` ALL 탭(`tab === 3, f0a === 0`)에서 잠금 여부를 무시하고 `known = 1`, 1-off 번호(`"00."`), 미획득 키워드 제목/방명을 노출하는 결함을 `patched`에서 `getSwitchKeyword` 검사·잠금 유지(`known = 0`)·`id + 1` 번호로 교정.
  - **`ROP4-B04`** (`S12-R2-02`, `src/packs/rop4/ui/frames/collection-detail.js`): `CollectDetail::PD_SetInfo @0x53de4..0x54084` 및 `PostRender @0x5438c`가 미획득 키워드 상세 진입 시 본문만 가리고 제목(`title`)과 방명(`line`)을 그대로 그리는 결함을 `patched`에서 마스킹.
  - **`ROP4-B05`** (`S13-R2-01`, `src/packs/rop4/core/minigames/door-block.js`): `DoorBlock`(`gameIdx 4`, `scene:24#19@4`) `MiniGame_CheckResult @0xac9f8..0xaca64`가 간격 인덱스 `g === 1`일 때 블록 종류·방향 비교를 건너뛰고 오답 셔터를 무조건 통과시키는 결함을 `patched`에서 정상 검증.
  - **`ROP4-B06`** (`S14-R2-01`, `src/packs/rop4/core/battle.js`): `EventMgr::DrawEyePlay @0x81b18..0x81b28`(`op25` + `op60`, 씬 `26, 86, 157` 63회)가 `match !== 0`일 때 Y좌표 계산에 `view.y`/`view.h` 대신 `view.x` (`+2`)·`view.w` (`+6`)를 읽는 결함을 `patched`에서 `view.y + 0x11 + (view.h >> 1)`로 교정.
- **도달 가능 `keep-native` (`16`건)**: `S01-R2-01`(`ProcEvt`/`PostRender` `pTone` `op97` 645곳), `S02-R2-01`(`GetSwitchEvent` `cond 3` `id 1310`/`-1`), `S03-R2-01`(`Objects::DrawObjects` 컬링 `2*x+col0`, 코퍼스 오컬링 0건), `S05-R2-01`(`Cursor::DrawEffect` `dir=0`/`motB`), `S08-R2-02`(`NewLoad`/`Help` 흑색 배경 위 `320x240` 블렌드), `S09-R2-01`(`EFont::GetNextLenEvent` `#` `bytes[start+1]` 814/872건), `S10-R2-01`(`DrawPreRouteSelect` `f1` 초기화 22곳), `S10-R2-02`(`EventMgr::onReleasedComponent` `GetCurSel()==-1` 56곳), `S11-R2-01`(`Item::ProcessItemMerge` 단방향 캐시·만석 가방 무음 탈락), `S12-R2-03`(`Timeline`/`MiniMap` `320x240` 블렌드), `S12-R2-04`(`CollectDetail::Free` `caller===9` `CSV_Load(7)`), `S13-R2-02`(`BlockPuzzleCheckResult` 9셀 단락·`Lock` `#` 무시), `S14-R2-02`(`EventMgr::BattleEnd` 페이드 생략 11곳), `S15-R2-01`(`QuickSave::Init` `mode===0` 저장 잠금·`s8` 카운터·보너스 만석 탈락), `S18-R2-01`(`ProcInsTimer` `[gd+0x18b8]` 일시정지 참조), `S18-R2-02`(`DrawTimer durSs` 이중 디스패치·`op45` `durSs==0` 선행 읽기 49곳) — 상세 근거는 [rop4-original-bug-candidates.md](rop4-original-bug-candidates.md) 및 [rop4-original-bug-fixes.md](rop4-original-bug-fixes.md)에 1:1 수록.

### 2. 도달 불가 항목 `6`건 (후보 목록 제외 — [rop4-original-bug-candidates.md](rop4-original-bug-candidates.md) 7행 규칙)

1. **`CostumePageBuy::SetBuyPopupState @0x59594..0x5996c` (`S12`, `nMissing === 2`)**: `nMissing === 2` 경로가 `SetHaveCostume(..., 4, 2)`로 파츠 비트를 지우고 닫히지 않는 `mode = 2` 팝업을 여는 원본 분기가 있으나, `CostumePageList::setButton @0x5d72c`(`costume.js:539-543`)이 `missing === 3`일 때만 `CostumePageBuy`(`c8 = 0x11`)로 진입하고 `missing === 1 || 2`는 `CostumePageIndividually`(`c8 = 0x12`)로 분기하므로 출하 UI 경로상 **도달 불가(`0`경로)** 다.
2. **`GameData::InsTimerTimePlus @0x91fb4` (`S18`, `op30`)**: 챕터 이벤트 `[gd+0x189c]`를 읽으나 `scenario.json` 전체 `5,320` 함수 청크 내 `op30` 등장 횟수 **`0`건**.
3. **`GameData::DrawTimer @0x923fc..0x92430` (`S18`, 1시간 초과 시 단위 절사)**: `0x36ee80` ms 몫을 빼고 시(hour) 필드를 그리지 않으나 코퍼스 `93`개 `op44` 타이머 전체가 `0..180`초 범위로 1시간 이상 타이머 **`0`건**.
4. **`MiniGame_MicroScopeRender @0xadee8..0xadf08` (`S14`, `scroll > max` 우선 클램프)**: `GBM_RES[2]` `df2170_0.json` 실측 크기가 `500 × 240`이므로 `max = 500 - 200 = 300 >= 0`이 되어 `scroll < 0` 폴백 분기가 **도달 불가**.
5. **`Keyword`/`ProfileBase`/`CostumePageIndividually` 미도달 언더플로 방어 (`S12`)**: `Keyword` `id === -1`(`GetCountEnableKeywordType @0x906cc`가 `-1`을 채우지 않음), `ProfileBase` `cGVar[0xd8] == NULL`, `CostumePageIndividually` `tab` `1..3` 외 값은 정상 UI 경로에서 **도달 불가**이며 포트에서는 fail-closed `RangeError`/안전 가드를 유지한다.
6. **`TitleFrame` 오프라인 미도달 상태 및 `Option` `page === 0` `comp 3` 비활성 분기 (`S07/S08`)**: v6 오프라인 `TitleFrame::SetNextState @0xcd69c`는 `1 -> 0x14 -> 6`만 순회해 약관·SMS·네트워크 상태 `{2..5, 7, 8, 0xc, 0x15..0x17}`가 미도달이며, `Option::onReleasedComponent` `case 0`(`@0xbefec`)의 `page === 0` 분기는 `SetOptionFrame(0)`이 `comp 3`을 비활성화하므로 **도달 불가**다.
*(참고: `S09-R2-01`의 형제 분기인 `EFont::DrawSDKString @0x7c81c` `_N` 접두사 패스는 코퍼스 `_` 사용 `0`건이며, `S13-R2-02` 관련 `BlockPuzzleKeyProc @0xad7f8` 역시 호출자 `0`건의 미도달 경로다.)*

### 3. 검증 정정 및 반박·재확인 불변식

- **APK 메타데이터·모듈 경로·헤드리스 수치 정정**: `libroomofprey4.arm32` 바이트 크기를 `1,525,767` B(`PT_LOAD[1]` `0xef9a4` = `981,412` B)로, 실존 모듈 경로를 `ui/quicksave.js`, `ui/episode-buy.js`, `ui/frames/save-slot-select.js`, `ui/frames/profile-base.js`, `ui/frames/costume.js`, `core/minigames/{core,block-puzzle,door-block}.js`로, `MiniGame_Initialize @0xb26d0` 기준 `gameIdx 0..10` 매핑(`0..1` BlockPuzzle, `2..3` MicroScope, `4` DoorBlock, `5..6` Synchro, `7..9` KeyPad, `10` Lock) 및 `tests/headless/rop4-cases.mjs` `43`개 케이스 수치를 정정했다.
- **`public/assets4/ui/sprites.json` `df2180_0` 회전 파트 검증**: `ui/sprites.json` 내 전체 `188`개 정의 스캔 결과 `df2180_0`에 `'rot'`/`'rot2'` 파트 `136`개가 실재하며(기존 `0`건 추정 정정), `uidata.json` 컴포넌트 중 `235`번 아트를 참조하는 항목은 `0`건으로 해당 에셋은 QTE(`qtehost.js` -> `eventpresenter.js`) 경로에서만 소비된다.
- **`Option` `0x0b` vs `0x0d` 정적 트레일러 및 `Ending 35/36` 크레딧 구조 확인**: `FS_SaveOptionData @0x8e398`의 끝 `2`바이트(`+0x1d=0, +0x1e=1`)는 `FS_Option_All_Setting @0x8cdc4`가 읽지 않는 정적 트레일러임을 확인했고, `op43` 크레딧은 엔딩 `35`(`sys 455 F0` 동일 청크)와 엔딩 `36`(`sys 456 F0 -> op35(1) -> F1 op111(36)` 분리 청크) 2곳에서 동작함을 확인했다.
- **2차 감사 기선 검증 요약**: `npm run kb:verify -- --pack 4` (**PASS**), `node tools/asset-completeness-rop4.mjs` (**15/15 PASS**), `npm run diff:pack4 -- --probe` & `--canary` (**PASS**, `strict-original`), `qa-headless.mjs` 단독 5개 스위트(`rop4-audio-options`, `rop4-audio-sfx`, `rop4-controls`, `rop4-event-cases`, `rop4-online-cases`, **25/25 PASS**), `http://127.0.0.1:4180/?game=4` 데스크톱(`1280x800`)·모바일(`390x844`) 실브라우저 프로브 콘솔·페이지 오류 `0`건 확인.

---

## 3차 클린룸 감사 추록 (2026-11-28)

3차 클린룸 감사에서는 Pack 4 전 모듈을 대상으로 원본 ARM32 바이너리 대비 잔여 원본 결함과 웹 포팅 고유 버그를 재검토하여, 선언적 패치 정책을 `8`개에서 `35`개(`ROP4-B01`..`ROP4-B33`, `ROP4-D01`, `ROP4-D02`)로 확장하고 출하 도달 가능 후보 **49/49**(`Approved 34건` + `keep-native 15건`) 분류를 완결했다.

### 1. 정책 카탈로그 확장 (`8 -> 35` 규칙, `49/49` 후보 분류)

- **2차 후보 승격 (`8`건)**: `S01-R2-01` → `ROP4-B07`(`PostRender` `pTone` `P_MODE`; `procSChange`는 `S01-R3-01` `keep-native`로 분리), `S02-R2-01` → `ROP4-B08`(`GetSwitchEvent` `id > 1299` 클램프), `S05-R2-01` → `ROP4-B09`(`Cursor::DrawEffect` `dir = 0`), `S09-R2-01` → `ROP4-B10`(`EFont::GetNextLenEvent` `bytes[r5 + 1]`), `S10-R2-01` → `ROP4-B11`(`DrawPreRouteSelect` `f21c = 0`), `S12-R2-03` → `ROP4-B12`(`Timeline`/`MiniMap` 전체 `g.width x g.height` 감광), `S18-R2-01` → `ROP4-B13`(`ProcInsTimer` `s.ipause`), `S18-R2-02` → `ROP4-B14`(`DrawTimer` `durSs === 0` `timerOff`; `op45` `durSs > 0` 선행 읽기는 `S18-R3-01` `keep-native`로 분리).
- **기존 규칙 확장 (`2`건) 및 신규 규칙 (`ROP4-B15`..`ROP4-B33` `19`건)**:
  - `ROP4-B03` 확장(`S12-R3-04` `Keyword` 카테고리 탭 `0..2` 잠금 마스킹), `ROP4-B04` 확장(`S12-R3-05` `ColEnd`·`CollectDetail caller === 8` 잠금 엔딩 마스킹), `ROP4-B06` (`effect-sprites.js` `eyeScreenPos` 보조 암 동기화).
  - 신규 `ROP4-B15`..`ROP4-B33`: `CheckCollectBonus` Mission 23/비트 `0x10` 교착(`B15`), `NewLoad` 숨겨진 팝업 `8..10` 차단(`B16`), `op91` `Map::DrawMap` 0..255 알파 스케일(`B17`), `SetPrintPDir(100)` 슬롯 0 매핑(`B18`), `SetNextAlphaLine` 전체 행 페이드아웃(`B19`), `KeyPressedInTextBox` `st.cur = 0` 순서(`B20`), `CharMenu` 팝업/드래그/`comp 9`(`B21`), `Mission` 탭 분모(`B22`), `ProfileBase` 복귀/드래그/`NEW` 배지(`B23`), `Inventory` `msel !== 0` 조합 가드(`B24`), `GameStart::deleteAll` Extra 갱신(`B25`), `SM_Resume` BGM 음소거 시 SFX 재개(`B26`), `DrawBattleFace` 푸시 클램프(`B27`), `BlockPuzzle` `moves === 0` `'0'` 렌더링(`B28`), `QTE::Touch_Proc` 무조건 `keyReleased(0x10)`(`B29`), `Synchro` 실패 저장 제한 및 입력 상한(`B30`), `KeyPad` `TWOTEN` `ch > 9` 거부(`B31`), `QuickSave` 모드 0 `op36` 잠금 시 카운터 스킵(`B32`), `Lock`/`MicroScope` `m[0x2ec]` 이전(`B33`).
- **정책 배관 & `strict-original` 패리티**: [`src/packs/rop4/index.js`](../src/packs/rop4/index.js) 및 호스트/렌더/UI 모듈에 `patchPolicy` 배관과 `canvas.dataset.rop4PatchMode`를 연결하고, ARM32 네이티브 패리티 스위트들을 `STRICT_ORIGINAL_ROP4_POLICY` 스코프로 검증해 `onPatchFired` `0`건·1:1 ELF 동치성을 보존했다.

### 2. 3차 포팅 고유 버그 무조건 수정 (Unconditional Porting Fixes)

원본 APK 버그가 아니라 웹 포팅 구현에 있던 아래 결함들은 모드 분기 없이 무조건 수정했다.
- [`src/packs/rop4/render/timerhud.js`](../src/packs/rop4/render/timerhud.js): 타겟 캔버스 `{ width, height }` 구조 분해 수정(타이머 HUD 실픽셀 기록 복구).
- [`src/packs/rop4/render/gameover.js`](../src/packs/rop4/render/gameover.js): `resolveRoP4GameOverFrame`에 `blendMode`·`mirror` 노출 및 `paintRoP4GameOverFrame` 회전/미러(`effectTransform`)·알파/픽셀 블렌딩(`procPixelBlending4`) 적용.
- [`src/packs/rop4/ui/eventmgr.js`](../src/packs/rop4/ui/eventmgr.js) · [`src/packs/rop4/ui/eventpresenter.js`](../src/packs/rop4/ui/eventpresenter.js): `drawText` 백틱 일시정지 상태(`tb.pauseCount`)를 드로우 op 스키마 오염 없이 프레젠터 `paint()` `drawSDKString`에 전달하고 `this.lcd?.h ?? 240` 폴백 적용.
- [`src/packs/rop4/ui/minigame.js`](../src/packs/rop4/ui/minigame.js): 프레임당 중복 `drawPopup` 호출 제거 및 헬퍼 분리.
- [`src/packs/rop4/ui/frames/buy-collection.js`](../src/packs/rop4/ui/frames/buy-collection.js): `selectPop` `case 6` 재시도 시 `this.setPopupState(1)` 호출 복구.
- [`src/packs/rop4/ui/frontmount.js`](../src/packs/rop4/ui/frontmount.js) · [`src/packs/rop4/ui/frames/help.js`](../src/packs/rop4/ui/frames/help.js): `Help` 페이지 이동 라벨 `'7.0': '다음'`, `'8.0': '이전'` 교정 및 `touchPoint`/`syncMirror` 공통 `rop4RectProjection` 추출.
- [`src/packs/rop4/ui/episode-buy.js`](../src/packs/rop4/ui/episode-buy.js): `patchResult(status, _message, episode)` 메서드 구현.
- [`src/packs/rop4/ui/qtehost.js`](../src/packs/rop4/ui/qtehost.js) · [`src/packs/rop4/index.js`](../src/packs/rop4/index.js): 반전된 `timerRunning`을 정식 의미인 `timerPaused`로 통합 교정.
- [`src/packs/rop4/core/vm.js`](../src/packs/rop4/core/vm.js): `validateRunBanks` 코스튬 키(`costumeEquip4`, `costumeHave4`, `eventCostumeMode4`) 및 `execOp117` 스킵 가드(`flag !== 0 && this.skipping`) 교정.
- [`src/packs/rop4/ui/frames/save-slot-select.js`](../src/packs/rop4/ui/frames/save-slot-select.js): `SS_SCENE = 14` 씬 인덱스 교정.

### 3. 도달 불가 · 비버그 제외 확인

2차 감사에서 분리한 도달 불가 `6`건(`CostumePageBuy nMissing === 2`, 미사용 `op30`, 1시간 초과 `DrawTimer`, `MicroScopeRender` 음수 클램프, `Keyword`/`ProfileBase`/`CostumePageIndividually` 언더플로 방어, 오프라인 `TitleFrame`/`Option page 0 comp 3`)을 그대로 유지하며, 3차 재검토에서도 출하 코퍼스상 도달 불가한 방어 가드들은 `Keep-Native`/도달 불가 제외 원칙을 동일하게 적용했다.
