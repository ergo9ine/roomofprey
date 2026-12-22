# 팩6 클린룸 감사 현황

> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
> **Post-Wave-4 모듈 정합**: 이 팩은 `src/packs/rop6/index.js` 진입점 아래 `host/` (14 lanes)로 모듈화되고 공유 `src/platform/ui-stack/` 및 `FormTree`/`TreePainter`를 사용하며 (layer inversion 0건), 선언적 패치는 `core/patches/policy.js` (`ROP6-B01..B24`)에 모여 있다.

회색도시 2(팩6, Gray City 2) 웹 포팅(`src/packs/rop6/**`)을 원본 APK(`회색도시2_64bit_v5.apk`)와 대조하는 클린룸 감사의 현재 상태다. 이 문서와 [원본 버그 후보](rop6-original-bug-candidates.md)는 감사 및 포트 검증 기록에서 정리된다.

## 2026년 12월 22일 재검증

[포팅 결함 수정 기록](rop6-port-fixes.md)에 에피소드 메뉴와 달성도, 대사 넘김, 지도 확대와 카메라, QTE 입력, 타이틀 애니메이션, 오디오를 줄인 빌드의 로딩과 오디오 채널 정리 문제 등 11건을 정리했다. 원본 후보 27건의 판정은 유지한다. 아래 1·2차 감사의 파일 수와 빌드 크기는 당시 수치다. 현재 `public/assets6/`에는 배너 6개를 포함해 14,979개 파일이 있다.

## 방법

- 근거는 `tools/apk-kb/packs.mjs`에 정의된 단일 APK 정본이다: 원본 APK `회색도시2_64bit_v5.apk` (`apkTracked: false`), 1차 참조 게스트 `assets/guest/libmyst2.theater.5579f076.arm32` (`THEATER` 릴리스 `@T`, 추적 참조 `reference/assets/rop6/files/004566.bin`), 교차 대조 게스트 `assets/guest/libmyst2.original.4a6c17d3.arm32` (`ORIGINAL` 릴리스 `@O`), 데이터 컨테이너 `assets/game/city2.offline.pack`, Android 호스트 브리지(`classes.dex`, `lib/arm64-v8a/libmoderncity2_bridge.so` `@B`), 스테이징 자산 `public/assets6/` (`14,973` 파일, `1,165,367,535` B).
- 2026-11-27 1차 클린룸 감사에 이어 2026-11-29 2차 클린룸 감사에서는 호스트·VM·월드·메뉴·미니게임·오디오·Theater·오프라인 브리지 전 범위(`S01`–`S24`)를 `@T`/`@O` ARM32 Thumb-2 ELF 및 `@B` ARM64 브리지 역어셈블리, 출하 컨테이너(`367` 청크 / `39,618` 블록 / `303,665` 명령), `pack6_vm_oracle.py` (`10/10` 심볼 · `104/104` 통과), 자산 완전성(`tools/asset-completeness-rop6.mjs`), `9`종 엔딩 클라임(`scripts/rop6-route-verify.mjs --climb`), 및 `< 1 GiB` 웹 배포 프로파일과 1:1 재대조했다.
  - **선언적 패치 정책 도입 (`RoP6PatchPolicy`)**: [`src/packs/rop6/core/patches/policy.js`](../src/packs/rop6/core/patches/policy.js)에 **`ROP6-B01`..`ROP6-B24`** 총 **24개 규칙**을 선언해, 기본 `'patched'` 모드에서는 승인된 24건의 원본 바이너리·브리지 버그를 교정하고 `'strict-original'` 모드(`?patchMode=strict-original`)에서는 원본 바이너리 그대로 재현한다.
  - **27/27 도달 가능 후보 분류 완결**: 1차 `OB6-01..OB6-06`의 승격·분할·사실 정정(`OB6-01` → `ROP6-B01`, `OB6-03a` → `ROP6-B16`, `OB6-04a/b` → `ROP6-B07`/`B08`, `OB6-05a/b` → `ROP6-B20`/`B22`)과 2차 신규 발견을 합쳐 **승인(`Approved`) 24건 (`ROP6-B01`..`ROP6-B24`) + 원본 유지(`keep-native`) 3건 (`OB6-02`, `OB6-03-surface`, `OB6-06-wire`) = 27/27 (`미결 0건`)** 확정. 출하 데이터로 도달할 수 없는 `7`건(`UNREACH-01..UNREACH-07`) 및 잠재 네이티브 메모는 [원본 버그 후보](rop6-original-bug-candidates.md) 7행 규칙에 따라 본 문서에만 분리 기록한다.
  - **포팅 고유 결함 무조건 수정**: `save-archive.js` Dalvik `if-nez` 반전, `boot.js:3945` `pausedFrame` 포트레이트 동결, `paint.js` bit-0 포트레이트 틱, `play-overlay.js` 슬라이드 `dx/dy`·Z-오더, `vm.js` `op71` 2번째 모노 문자열·`openBacklog` 토글, `net.js` 콘솔 쓰기 #10/#12 스왑·`@B 0x1dbbe0` `/quest/reward` 완료 펌프, `index.js` 이중 `rop6CouponNet` 제거·허브 ScreenRate 카운트다운·인게임 메뉴 보강, `theater*` `next*=1`·링크 상한 `100`·`hCloneScene` 복제본 반환 등 JS 포팅 결함들을 모드 분기 없이 일괄 수정했다.
- 오프라인 브리지·Theater·콘솔 `clear all`·`ScreenRate`·`PlayVib`·웹 빌드 오디오 정책, `ROP6-B01`..`ROP6-B24` 상세 규칙 및 `27/27` 후보 판정표는 [승인된 원본 동작 개선](rop6-original-bug-fixes.md)에 기록한다.

## 영역별 결과

| 영역 | 내용 | 1차 | 2차 |
|---|---|---|---|
| S01 | 스크립트 VM: `cflScriptBase` 동작 명령 (`op225..233` 등) | 이상 없음 · 도달 불가 2 (`UNREACH-01`, `UNREACH-07` 일부)<br>`367`청크·`39,618`블록·`303,665`명령 디코드, `pack6_vm_oracle.py` 패리티 및 `parseRoP6ScriptFileMap`·`op113/160/171..176/201/204/247` 확인; 고아·중복 블록 `109`건(`UNREACH-01`) 및 0-호출 `op 4` `B=0`/`op 201`(`UNREACH-07`) 도달 불가 제외 | 승인된 보정 1 (`ROP6-B02`)<br>`ScriptAutoBranch @T 0x29cca8`/`ScriptCall @T 0x29cc44` 누락 블록 복귀 프레임 팝(`B02`); 포팅 수정: `vm.js` `op71` 2번째 모노 문자열·`win=2` (`54`사이트), `openBacklog` 자동토글 수정·`closeBacklog()`, `op142/151/182` auto/skip 해제, `stepFades` 완료 슬롯 정리 |
| S02 | 스크립트 VM: 조건·이벤트·스위치 뱅크 (`NumericOperate`, `ScriptCompare`) | 원본 버그 재현·표시 1 (`OB6-04` 일부)<br>`NumericOperate`(부호 나눗셈 `33` 포함)·`ScriptCompare`(비트 31·`subs` 오버플로 포함)·`ScriptIfRand` Unicorn 패리티, `SetEpiState`/`SetEpiTab`·`SwitchSelectBef`/`Cur`·`PassChar` 확인; `DeletePassChar @T 0x1a1620`의 `events[0]` `+1` B 슬라이딩 복사(`OB6-04`) 원작 유지 | 승인된 보정 3 (`ROP6-B03`, `ROP6-B07`, `ROP6-B09`)<br>에피소드 시작 시 `[Event+8]` `defOffsetLock` 초기화(`B03`), `OB6-04a` 승격 `DeletePassChar` 4B 시프트·`idx>=0`(`B07`), `GetChallengeCnt` 역참조/`curGrade===maxGrade`·`ShowChallPop` 임계점·`AddSmallGoal` 7슬롯·`IsThisEpisodeNum < 200`(`B09`); 포팅 수정: `save.js` 라이브 `gs.charCount`·`decodeASub('costume')` 길이 가드·`installRoP6Save` K-레인 보호 |
| S03 | 방·장면 그리기: FA/FAN, SLM(542), 스프라이트 세트(1,156), 이미지(1,940) | 이상 없음 · 도달 불가 1 (`UNREACH-05`) · 컷 콘텐츠 보존 (`P6-05`, `P6-06`)<br>`542` SLM·`1,156` 스프라이트 세트·`1,940` 이미지 세트(`8,316`장)·블렌드(`selector 0/1/2/6`)·회전·피벗·`DrawTalkChar` 다중 슬롯/코스튬 컷·`CutIn`/`EffSpr`/`Staffroll` 패리티 확인; 미참조 이상 스프라이트 세트 `909`(`UNREACH-05`) 제외·보존 | 승인된 보정 2 (`ROP6-B04`, `ROP6-B17` 일부)<br>`SetTalkChar`/`Motion`/`Cos` `0 <= slot < 5` 검증(`block 372063`, `B04`), 스프라이트 `Hide` 페이드 `curAlpha` 초기화(`B17`); 포팅 수정: `boot.js:3945` `pausedFrame: false` 포트레이트 동결 해소·`rop6PlacedPortraits` 인수 순서·화자 `nameId % 100`, `paint.js` bit-0 `roP6PortraitSlotTick`·오프스크린 컬링·피벗, `play-overlay.js` 슬라이드 `dx/dy`, `sprite.js` 미러 `scaleX`/`rot`, `scene.js` Z-오더/`op.req.alpha`, `frame.js` `HCENTER` |
| S04 | 화면·카메라 효과 (`CameraShake`, `PlayEffect_FocusLine` 등) | 이상 없음<br>`Cover`·`EventFade`(`@T 0x1b16cd`/`0x1b18e0`)·`FocusLine`/`QSL`/`Horizone`/`FlashBack`·`GameFlashLightEffect`(`@T 0x1a58d4`)·`CameraFocusWithShader`(`@T 0x19f1e8`)·팬 리스트·카메라 셰이크 패리티 확인 | 승인된 보정 1 (`ROP6-B17`)<br>`EventCutIn` 슬롯별 독립 `alpha`/`pctX`·`imgSetId` 해제 및 `cSlmObj_Sprite` `Hide` 페이드(`B17`); 포팅 수정: `boot.js` `op80..91` `objUid` 카메라/플래시라이트·`op167/168/174` 커버/그레이·`effSpr` 레이어/모션·소폭 패닝 반올림, `play-overlay.js` 컷인 프레임·`@T` Z-오더(`fade0` 뒤 포트레이트/컷인/스태프롤) |
| S05 | 필드 터치·패닝·패트롤 오클루더 (`isAreaInner`, `rop6FieldHits`) | 원본 버그 재현·표시 2 (`OB6-02`, `OB6-03` 일부)<br>`isAreaInner`/`beenHit`·`20px` 슬롭·터치 링·멀티컷 스프라이트 히트·패닝 클램프 확인; 출하 `542`맵 내 비이벤트 박스 오클루전 `65`건 및 cut-0 부재 발화 스프라이트 `44`건(`ROP6_SPRITE_NEVER_HIT`, `OB6-02`, 소프트록 `0`건)과 `NotifyDisplayChanged` 2B `bx lr` 스텁(`OB6-03`) 원작 유지 | 승인된 보정 1 (`ROP6-B15`), 원작 유지 1 (`OB6-02`)<br>`cflUi::ProcessInputEvent_Touch` 릴리스 시 `0x18000` 우선 검사(`B15`); `OB6-02` 원작 유지(`44`종 중 `op122`/`op124` 동적 활성화 `13`종은 `boot.js` `liveEventables` 정상 허용) |
| S06 | HUD와 게임 화면 크롬 (VPF 우상단 HUD, `TimerHud`) | 이상 없음<br>폼 1 우상단 VPF 앵커(`_pnlTMenuBut`/`_pnlTItemBut`/`_pnlTItemTogOff`)·`passface`/`passname`/`num`·`UIHelper_ImageFont` 기반 `EventTimer::DrawTime` 숫자 폭·간격 패리티 확인 | 결함 없음 (포팅 수정 완결)<br>`ui/hud.js` 비무장 시 토글 히트박스 제거, `render/hud-paint.js` 고정 `size: 90`·`[0x108]` 알파/슬라이드·비무장 `{t:'num'}` 제거, `render/frame.js` `HCENTER` 반영 |
| S07 | 부팅·타이틀·메인 메뉴 (`SpriteGroup` 슬롯 0..5, `ScreenRate` 폼 31) | 원본 버그 재현·표시 1 (`OB6-03`) · 도달 불가 1 (`UNREACH-06`) · 웹 적응<br>`SpriteGroup` 슬롯 `0..5`(`@T 0x246c68`)·폼 25 메인 메뉴(`episodeInfo`, `GetCharInfoCount_byEpsoide @T 0x1d3070`)·폼 31 `ScreenRate` 확인; 디스플레이 리사이즈 스텁·`ScreenRateMenu` `>1` 미검증(`OB6-03`) 원작 유지; 삭제된 부팅 타깃 `block 1001`(`UNREACH-06`) 제외 | 승인된 보정 1 (`ROP6-B16`), 원작 유지 1 (`OB6-03-surface`)<br>`OB6-03a` 승격 `ScreenRateMenu::__ChangeSelectedType` `{0,1}` 검증·`fullview` 클램프(`B16`), 2B 스텁 `OB6-03-surface` 원작 유지; 포팅 수정: `main-menu.js` Theater arm `7`, `main-menu-painter.js` 미확인 배지 앵커, `index.js` `rop6EnterMainMenu`·`ROP6_THEATER_HUB_TWIN` 가시성·`continue` 레거시 덮어쓰기 방지 |
| S08 | 시스템·옵션·도움말·메뉴 (`menus.js`, `options.js`, `screen-rate.js`) | 원본 버그 재현·표시 1 (`OB6-04` 일부) · 도달 불가 1 (`UNREACH-07` 일부)<br>`InGameMenu`(`createArg`, `tapLive`, `tick()`)·폼 17 저장/불러오기 터치 트윈(`@T 0x246d1c-30`)·폼 22 `OptionMenu`(`rop6AdjustFormTree`, `SaveOption`/`LoadOption`) 확인; 오프라인 `SaveNetCB` false-OK(`OB6-04`) 원작 유지; 0-호출 `OptionMenu::__Init` 및 데드 `List3`(`UNREACH-07`) 도달 불가 제외 | 승인된 보정 2 (`ROP6-B08`, `ROP6-B24` 일부)<br>`OB6-04b` 승격 `SaveNetCB` 실패 시 row `185`·`Save(slot>9)` 로딩뷰 정리(`B08`), `EpisodeMenu` 필터 `structIdx`/`epiIdx` 분리·범위 검사(`B24`); 포팅 수정: `options.js` `CollaboBtn`·동일탭·계정탭·`fullview` 동기화, `menus.js` Form 22 `rop6AdjustFormTree`, `save-load.js`/`summary.js` `kind===8` 제거·스크롤 래치 해소, `index.js` 허브 `rop6OptRate.countdown`·`exitMain`·Escape 정리 |
| S09 | 대화·텍스트·보이스·백로그 (`PrintTalk`, `talk-extras.js`, `backlog.js`) | 원본 버그 재현·표시 1 (`OB6-01`) · 도달 불가 1 (`UNREACH-03`)<br>`CalculateLine`/`cflTagString`·`10 px/tick` 타이핑·폼 29 일시정지·`Backlog.dragBy`·모노(폼 16)·`StartBacklog` 사운드(`@T 0x85a04c` == `@O 0x7b1434`) 확인; 도달 가능 `op64` 오타 `6`건(`55107`×2, `233027`, `233073`, `233074`, `238002`) 및 `@T 0x23b10c`(`OB6-01`, `.rodata` OOB 가드 포함 `keep-native`); 미참조 `394005`의 `U+2026`(`UNREACH-03`) 제외 | 승인된 보정 3 (`ROP6-B01`, `ROP6-B13`, `ROP6-B14`)<br>`OB6-01` 승격·`@T==@O` 정정 인라인 `\x07` 비숫자 보존(`B01`), `DrawTypingString`/`SetInputTypingSkip` 타이핑 결함(`B13`), `SetAutoMode` `autoFrames`·`tickAuto`(`B14`); 포팅 수정: `dialogue.js` `0x0d`, `backlog.js`/`backlog-paint.js` `voiceSpriteRect`·이름 `+72`·뷰포트 클리핑, `talk-extras-painter.js` Auto 상태 4 한정, `play-overlay.js` `sliceRop6TypingPlan`·`closeBacklog` |
| S10 | 선택지·루트·분기 (`SelectAns`, `defOffset`) | 이상 없음 · 도달 불가 1 (`UNREACH-04`)<br>폼 4/5 선택지(`_sgAns` 세트 9 `selector=6` 블렌드)·`SwitchSelectBef`/`Cur`(`0xff77888b` 기선택 색상)·타이머 일시정지·중심 앵커(`0x12`) 확인; 미참조 `Sel2` 3선택지 블록 `25033`/`48204`(`UNREACH-04`, `SetSelectA @T 0x1b3e34` 3번 탈락) 도달 불가 제외 | 승인된 보정 1 (`ROP6-B12`)<br>`EventSelect::ChangeAnsMot` vs `DrawTimer` 확정(`confirmLocked`) 시 타이머 슬롯 0 정지 및 잔류 타임아웃 차단(`B12`, 출하 `15`건 시간제한 `op100`) |
| S11 | 증거·인벤토리·조합·전달 (`inventory-screen.js`, `invenPass`/`invenMerge`) | 이상 없음<br>폼 14(`1_13.bin`) `rop6AdjustFormTree` 앵커링·`SetInvenType`(USE/OK)·9슬롯 `SET_11`(`282×28 B`)·양방향 `SET_12` 조합(`78×16 B`)·`ItemPop`·`PassItem`(`GetPassCharIndex @O 0x1509a8`, `ROP6_INVEN_NAME_SIZE = 28`) 패리티 확인 | 승인된 보정 2 (`ROP6-B05`, `ROP6-B06`)<br>`Item` `RemoveSlotIdx`/`RemoveItemIdx`/`InsertItem`·`InvenGame::AddItem` 4중 결함(`B05`), `CheckNShowPassTxt @T 0x1a9edc` `itemIdx >= 0` 하한 가드(`B06`); 포팅 수정: `inventory-screen.js` `@O` `sxtb` 제거 → `@T` `int`(`128..247` 복구)·반환값 저장·`RELEASE` 정리, `vm.js` `invenMerge` `<-1` 거부 |
| S12 | 수첩·컬렉션·코스튬·미션 (`collection.js`, `costume.js`, `mission.js`) | 원본 버그 재현·표시 1 (`OB6-06` 일부)<br>컬렉션 4모드(`SET_19..22`)·미션 힌트/위치(`SET_16/17`, `slm` DESC)·요약(폼 19)·코스튬(폼 20 `rop6AdjustFormTree`, `Info` 탭·`CharacterList` 페이징) 확인; `@T GetCosBuyState @0x1a2e44` `=2` 스텁·오프라인 `costume_items: []`·`Challenge 22` 구조적 미수령(`533 < 597`)(`OB6-06`) 원작 유지 | 승인된 보정 2 (`ROP6-B21` 일부, `ROP6-B24` 일부), 원작 유지 1 (`OB6-06-wire`)<br>`CollectionMenu` 종료 시 `st.playing` 초기화(`B21`), `CharacterMenu` 가격 슬롯 0 초기화(`B24`), `@T GetCosBuyState=2` 원작 유지(`OB6-06-wire`); 포팅 수정: `collection.js`/`collection-paint.js` 377px 히트·클리핑·포인트 분리·`597/597` 정정, `costume.js`/`costume-paint.js` `decodeLane`·`-99`·좌표·`mode 0/1`·`kind===8`, `index.js` 인게임 `CollectionMenu`/`Costume` 배선 |
| S13 | 미니게임·재능(Talent)·자물쇠 (`CheckCollision_BoxToBox`, `op225..233`) | 이상 없음 · 도달 불가 1 (`UNREACH-07` 일부)<br>`Lockpick`(`op225`)·`Keypad`(`op228`/`op229` Type-2/`op230` Morse)·`RollNumber`(`op231`)·`DialLock`(`op232`, `b:222075` `count=3`)·`Scratch`(`op227`)·`PassDecode`(`op233`)·`CheckCollision_BoxToBox` Unicorn 패리티 및 `EventTalent`·`Tutorial::Run(15/16)` 확인; 0-호출 `MiniGame_Jigsaw`(`op226`, `UNREACH-07`) 제외 | 승인된 보정 1 (`ROP6-B19`)<br>`Lockpick` `SET_23[10]` 슬롯 8 핀 보존(`block 331049`) + `Talent` TalkStop 재스와이프/`close===true` `st.scp` 보존·취소 숨김 `15 -> 18` 완료(`B19`); 포팅 수정: `minigame.js` `mode===0` 게이트·DialLock 소각도 보존·`digitsOf` 0패딩, `talent.js`/`talent-screen.js` `gaugeShown`·`answer(2)`·`timer<=0` 무제한, `inplay-art.js` `stepRoP6DialDigits`·20B 스킨 |
| S14 | QTE·잠입 타이머 (`QTEElementBase`/`Slide_Node`, `op218` 등) | 이상 없음<br>`Tab`/`TabRush`/`Rush`/`Release`/`Slide`(`@T 0x1ffe74` 리프트 체크 제거)·`Timing`(`op137`, 9컷 등장·30프레임 `ResultCommon` 유지)·`QTEElementBase`/`Slide_Node` Unicorn 패리티 및 `op218` 잠입 타이머(`Map 378`) 동작 확인 | 승인된 보정 1 (`ROP6-B18`)<br>`cflInputSingleTouchParser` `TDown`/`TMove` 분리, `QTEElementTab`/`Timer` 컷 진행 `+=` 누적, 동률 프레임 `bar >= 100` 승리(`B18`); 포팅 수정: `qte.js` `createTimingFallbackModel` 탭 큐잉·`tw.start===0`, `ui-art-host.js` Rush(`28/4..7`) vs Release(`27/0..3`) 스왑 교정 |
| S15 | 저장·불러오기·전송 (`save.js`, `save-archive.js`, `transfer.js`) | 원본 버그 재현·표시 1 (`OB6-04` 일부) · 웹 적응 (저장소 폴백)<br>`save.js`(`d_%03d`·`K`/`A`/`D`/`Opt`·`SaveCase 0..3`), `save-archive.js`(zip 내보내기/가져오기/되돌리기), `transfer.js` 및 스토리지 거부 시 단일 세션 폴백 배너 확인; `GameUtilSave::Save` `[+0x36]` 잠금·오프라인 `SaveNetCB` false-OK(`OB6-04`) 원작 유지 | 승인된 보정 1 (`ROP6-B08`)<br>`SaveNetCB` 실패 시 row `185` 보고·`Save(slot>9)` 로딩뷰 정리(`B08`); 포팅 수정: `save-archive.js` 반전된 Dalvik `if-nez`(`root === 'game'`) 수정으로 Export/Import/Undo 자가 거부 해소, `boot.js` `saveOpt`의 `roomofprey6.pos` 덮어쓰기 방지, `transfer.js` `pollHttp` 리포트·`transfer-paint.js` `#cccccc` |
| S16 | 오디오·보이스·진동 (`PlayVib`, `CorrectVolValue`, `ChCalcOptVolAndRealVol`, 12,982 MP3) | 원본 버그 재현·표시 1 (`OB6-05` 일부) · 웹 적응 (`PlayVib` · `--audio=core`)<br>`SET_01`(`13,455`행)·`CorrectVolValue`·`ChCalcOptVolAndRealVol` Unicorn 패리티, `@T` vs `@O` `+4`B 시프트, `PlayVib` 호스트 게이트, `--audio=core` 무음(`IsExistSoundFile == 0`) 확인; `IsNotUseChannel @T 0x18daa8`의 `FX slot>2` 검사 누락(`OB6-05`) 원작 유지 | 승인된 보정 2 (`ROP6-B20`, `ROP6-B21`)<br>`OB6-05a` 승격 FX 슬롯 3 `VOICE0` 보호·보이스 시작 후 덕킹·`voiceActive` 한정·`ChStopSound(1,1)`·`(2,1)` 정지(`B20`), 잔류 `duckLatch`/램프 정리·2차/FX 결합 볼륨 교정·`leaveSoundMode` FX 루프 보존(`B21`); 포팅 수정: `audio.js` Theater 정지 `id===-1`·`InitBgmFxVoice` 주석·`op37/38` `ms`·`rop6SoundActionFromBytes` 길이 |
| S17 | 엔딩·크레딧 (`op189` `StartStaff` 9종, `--climb` 7+1+1 정직 구분) | 이상 없음 · 도달 불가 1 (`UNREACH-02`)<br>`EventStaffroll`(`@T 0x1b6ab4`) 및 `--climb`로 `7/7` 오프라인 플레이어 엔딩(`30006, 68012, 112150, 224003, 311003, 393010, 394004`) + 브리지 `clear all` 엔딩 `1`건(`395002`) 실플레이어 완주 검증; 미참조 컷 초안 `390002`(`UNREACH-02`, `op72` 호출 0건) 제외 | 결함 없음 (포팅 수정 완결)<br>`boot.js` `EventStaffroll` 포괄 `r <= hi`·`hi = Math.min(s4.count - 1, rawHi)`·스크롤 `5/10`px, `play-overlay.js` 불투명 `#000`/`#989898`, `net.js` `@B 0x1dbbe0` `/quest/reward` 완료 펌프 배선으로 `Challenge 22`·엔딩 `395002` 오프라인 실플레이 도달 복구 |
| S18 | 타이머·시계·프레임 속도 (`Tutorial::Run(0x16)`, `ITOA`, 30 fps 스텝) | 이상 없음<br>`stepper.js` 고정 `30 Hz`(`1000/30 = 33 ms`), `EventTimer` 슬롯 `0..2`, `GameUtilUtil::ITOA` Unicorn(`7/7`) 패리티, `Tutorial::Run(0x16)`(`@T 0x1af77e -> 0x1a56ec`) 및 `op240` 일시정지/해제 확인 | 승인된 보정 2 (`ROP6-B10`, `ROP6-B11`)<br>`EventTimer::DrawTime` 포괄 `div <= rem`(`00:60:00`/`00:00:100`/`00:00:00` 해소, `B10`), `SaveTimerData`/`LoadTimerData` 밀리초·`initialMs` 보존 및 `DrawTimer` 체크포인트 슬롯 2 제한(`B11`) |
| S19 | 에피소드·컷 콘텐츠 보존 (`P6-01` 587 MP3, `P6-04` `433.png`, `P6-05..09`) | 도달 불가 · 컷 콘텐츠 보존 (`P6-01`, `P6-04..09`)<br>`P6-01`(미참조 `587`곡 `16,781,418` B)·`P6-04`(`433.png` `41,110` B)·`P6-05..09`(`173` 미참조 SLM, `282` 미참조 스프라이트 및 `UNREACH-05`, `311` 미참조 이미지, `100` 미사용 op·`UNREACH-06`, 콘솔, 참조 파일 6종) 원형 무삭제 보존 확인 | 결함 없음<br>컷 콘텐츠 `P6-01`, `P6-04..09` 100% 원형 무삭제 보존 유지 |
| S20 | 리소스와 데이터 추출 (`public/assets6/`, `city2.offline.pack`, `< 1 GiB` 빌드 필터) | 이상 없음 · 컷 콘텐츠 보존 (원본 에셋 무삭제 · `--audio=core` 배포 필터)<br>`public/assets6/` `14,973`파일(`199/199` 컨테이너, `1,786` 자식·`0` 누락), `LzmaDecode`(`@T 0x2977b4 == @O 0x1fb564`), 듀얼 워커·Range 디코드 및 `scripts/build.mjs` `--audio=core` `< 1 GiB` 배포 프로파일(`532.55 MiB` / `1,009.22 MiB`) 확인 | 결함 없음 (포팅 수정 완결)<br>`resources/asset-transport.js` `manifestOf` 거부 시 `manifestP=null` 복구 및 `evict`/`adoptWhole` `st.held` 누수 방지; 스테이징 자산 0 변경 |
| S21 | 호스트 수명주기와 프레임 루프 (`rop6FaImg` LRU, 복원력 `session-resilience.js`) | 이상 없음 · 웹 적응 (`session-resilience` · 브라우저 수명주기)<br>`rop6FaImg` `rgba.byteLength` LRU 예산 관리, `session-resilience.js`/`storage-fallback.js` 저장소 실패 복원력 및 단일 세션 배너, 백그라운드 전환·`qa-static --pack 6 --complexity-strict` 규율 확인 | 결함 없음 (포팅 수정 완결)<br>`index.js` `RoP6PatchPolicy` 수명주기(`?patchMode`, `canvas.dataset.rop6PatchMode`), 이중 `rop6CouponNetEnsure` 제거(단일 `play.net`), `rop6SessionDispose`/`rop6ExitToSelector` `#rop6-eb-inputs`/`#rop6-thm-field` DOM 정리, `rop6DcFilesStore` 라이브 핸들, `play-overlay.js` `play.option9()` 교정 |
| S22 | 화면 배치·뷰포트·입력 좌표 (`SetFullView`, `flChangeViewport`, `SetFrameBufferSizeByPercent`) | 원본 버그 재현·표시 1 (`OB6-03`) · 웹 적응 (뷰포트 · `?inspect=1`)<br>`1280×768`(`5:3`) 논리 서피스, `?inspect=1` 가로 `5:3` 셸 배치, `ScreenRate` 재로딩·와이드 뷰포트 `fullview` 토글, `touch-slop.js` 확인; `NotifyDisplayChanged`/`flChangeViewport` 스텁·`SetFrameBufferSizeByPercent` 고정(`OB6-03`) 원작 유지 | 원작 유지 1 (`OB6-03-surface`) · 포팅 수정 완결<br>2B 스텁·`1280×768` 고정 서피스 유지(`OB6-03-surface`); `index.js` 레터박스 리사이즈 동결 해소(`rop6ApplyFullView(0)`·`rop6PpSyncBacking` 컨테이너 재계산) |
| S23 | 오프라인 브리지·Theater·디버그 콘솔 (`offline-server.js`, `theater-server.js`, `console.js`) | 원본 버그 재현·표시 2 (`OB6-05` 일부, `OB6-06`) · 웹 적응 (오프라인 브리지 · Theater)<br>`43` HTTP 라우트·`47` Theater 라우트·`CommandConsoleBridge`(`clear all` 14종 쓰기 incl. `SetChallengeGrade(idx, 2)`가 `offline-server.js`·`net.js` 양쪽 라이브 동작, `reset` 확인/초기화) 확인; `VSBar1::Draw` 썸 잔존(`OB6-05`) 및 브리지 오타/Theater `100` vs `99`/`GetCosBuyState=2`/`Challenge 22`(`OB6-06`) 원작 유지 | 승인된 보정 3 (`ROP6-B22`, `ROP6-B23`, `ROP6-B24`), 원작 유지 1 (`OB6-06-wire`)<br>`OB6-05b` 승격 `VSBar1`/`SContainer`(`B22`), Theater 에디터 7중 결함(`B23`), `@B` 브리지 상태/쿼리 결함(`B24`), 와이어 오타 키 유지(`OB6-06-wire`); 포팅 수정: `net.js` 콘솔 쓰기 #10/#12 스왑·`@B 0x1dbbe0` `/quest/reward` 펌프, `theater*` `next*=1`·링크 상한 `100`·`hCloneScene`·Form 54 BG 고정·UTF-8 `.theater`·`.dat` 빈 인자·URL 디코드·`kind===8`, `shop.js`/`event-popup.js`/`post-box-painter.js`/`cash-shop-painter.js` |
| S24 | 브라우저 통플레이와 견고성 (`11/11` 라이브 리플레이 래더, `known-red` 0건) | 이상 없음<br>`known-red` `0`건(`qa-gate`·`rop6-gate` 각 `0`), 라이브 Playwright Chromium `11/11` 리플레이 래더(`2,670/2,670` 스텝, `0` 차단·`0` 오류), 데스크톱/모바일/`?inspect=1`, `pack6_vm_oracle.py` `104/104` 및 `--climb` `7+1+1` 통과 | 검증 완료<br>`RoP6PatchPolicy` (`ROP6-B01..B24`) 도입 및 이중 모드(`patched` / `strict-original`) 정합, `27/27` 판정·포팅 수정 일괄 반영 |

판정 항목: 이상 없음(원작 패리티 및 오프라인 계약 확인 완료), 원작 유지(원본의 버그·quirk를 그대로 따름 — `keep-native`), 승인된 보정(사용자 승인으로 `RoP6PatchPolicy` 아래 원본과 다르게 둠), 원본 무동작 유지(네이티브 `bx lr` / 0-caller 무동작 보존), 웹 적응(브라우저 환경 때문에 바꿀 수밖에 없는 부분), 도달 불가(출하 데이터로는 일어나지 않음), 컷 콘텐츠 보존(미참조·삭제 원천 자산 원형 유지), 중복·기각(다른 항목에 포함되거나 검증에서 반박됨).

## 사용자 결정 대기

없음.

결정이 나면 같은 결정에 속한 항목을 함께 처리한다.

## 기록 위치

- 6-APK KB, 네이티브 바이너리, 계획 및 컷 콘텐츠 기준: `reference/kb/rop6/`, `.cache/apk-kb/rop6/binaries/`, `tools/apk-kb/packs.mjs`, [docs/PORT_COMPLETION_PLAN.md](PORT_COMPLETION_PLAN.md) (§Phase 4 item 5), [docs/CUT_CONTENT_CATALOG.md](CUT_CONTENT_CATALOG.md) (`P6-01`, `P6-04`, `P6-05..09`).
- 원본 버그 후보 목록: [rop6-original-bug-candidates.md](rop6-original-bug-candidates.md) (**27건** — `Approved` `24`건 `ROP6-B01..ROP6-B24` + `keep-native` `3`건, `미결 0건`; 도달 불가 `UNREACH-01..UNREACH-07` 제외).
- 선언적 패치 정책 및 승인된 동작 규칙: [rop6-original-bug-fixes.md](rop6-original-bug-fixes.md), [`src/packs/rop6/core/patches/policy.js`](../src/packs/rop6/core/patches/policy.js) (`ROP6-B01`..`ROP6-B24` 총 `24`개 규칙).

## 도달 불가 제외 항목 (`UNREACH-01..UNREACH-07`)

아래 `7`건은 출하 바이너리·컨테이너에 존재하나 출하 게임 데이터로 도달할 수 없는 항목이므로, [rop6-original-bug-candidates.md](rop6-original-bug-candidates.md) 및 [rop6-original-bug-fixes.md](rop6-original-bug-fixes.md)에서 제외하고 본 문서에만 분리 기록한다.

| ID | 영역 | 대상 자산 · 네이티브 위치 | 도달 불가 판정 근거 |
|---|---|---|---|
| **UNREACH-01** | `S01` | `public/assets6/blobs/script000.png` 청크 `53, 54, 55, 292` 블록 `161000..161352` (`109`종 / `257`중복 항목) | chunk-1 파일맵(`MapScriptToFile @T 0x29c9d4`)에 `161000..161999` 매핑이 없고 `303,665`개 명령 전수 스캔 상 외부 호출자가 `0`건이다. |
| **UNREACH-02** | `S17` | `script000.png` 엔딩 블록 `390002` | `367`청크·`303,665`명령·`SET_15/16` 스캔 상 `op72(390)` 호출 `0`건·`op3/4/5` 전이 `0`건이며 `Event+4`를 잠그는 배경 `op73` `2`건(`129005`, `393007`)만 존재한다(`395002`의 컷 초안). |
| **UNREACH-03** | `S09` | `NanumBarunGothic.ttf` `U+2026` (`…`) 미수록 · `script000.png` 블록 `394005` (`chunk 365`) | 정적 스크립트·`SLM`·`xlsx` 전수 스캔 상 `U+2026` 출현 블록 `394005`로의 참조가 `0`건이다. |
| **UNREACH-04** | `S10` | `script000.png` `Sel2` (`op100 flag=0`) 3선택지 블록 `25033` (청크 26) · `48204` (청크 49) | `SetSelectA @T 0x1b3e34`가 3번 선택지를 탈락시키나, 정적·`SLM`·`xlsx` 스캔 상 `25031..25033` 및 `48200..48204` 호출자가 `0`건이다. |
| **UNREACH-05** | `S03`, `S19` | `public/assets6/blobs/sprite.png/1_909.bin` (`sprite 909`, `P6-06`) | `imageCount: 1`인 `imageSet 1436`에서 이미지 `7`을 색인하는 이상 세트이나 디코드·스크립트·UI 참조가 `0`건인 컷 에셋이다. |
| **UNREACH-06** | `S07`, `S19` | 삭제된 부팅 타깃 `block 1001` (`chunk 2` `block 1 -> op3(1001)`, `P6-07`) | 출하 컨테이너에 `block 1001`이 부재한 미출하 컷 타깃이며, 부팅 시 `rop6BootEntryProof` (`rop6Entry: '1->1001:absent'`)로 가드된다. |
| **UNREACH-07** | `S01`, `S08`, `S13` | 0-호출 데드 네이티브 경로 (`OptionMenu::__Init @T 0x1cb954`/`@O 0x17a364`, `OptionMenu List3`, `NumericOperate op 4 B=0`, `op 201`, `MiniGame_Jigsaw`) | 출하 스크립트 및 UI 연결 그래프에서 호출자·실행 경로가 `0`건이다. |

---

## Phase 4 및 1차 감사 검증 추록

위 `1차` 클린룸 감사 표의 근거와 더불어, 아래는 저장소 내부 검증·라이브 Playwright 리플레이·엔딩 클라임·Thumb-2 서브 오라클·배포 빌드로 실측 확인한 Phase 4 및 1차 감사 세부 기록이다.

### 1. `known-red` 0건 및 라이브 리플레이 래더 (`11/11`, 차단 `0`건)

- **허용목록 완전 소거**:
  - `scripts/lib/qa-gate/known-red.json` -> `"entries": []` (저장소 전역 `0`건)
  - `scripts/lib/rop6-gate/known-red.json` -> `"entries": []` (팩 6 게이트 `0`건)
  - `tests/qa-gate.test.js` (`9/9 PASS`) 및 `tests/unit/rop6/rop6-gate.test.js` (`85/85 PASS`) 검증.
- **엔진 및 터치 실행기 근본 원인 5건 해결**:
  1. **`rop6FaImg` LRU 예산 스래싱** (`src/packs/rop6/index.js`): `rop6FaImg`가 압축 크기 추정치를 기준으로 원시 RGBA `ImageData`(1024×1024 아틀라스당 `~4 MiB`)를 캐시해 맵 전환 중 아틀라스 스래싱(`timeout-art:0:episode-firestart`)이 발생하던 문제를 해결. 실제 `rgba.byteLength` 기준 `Math.floor(ROP6_MEM_BUDGET * 0.55)` 상한, `rop6FaKeep` 고정, `swapNeed()` 대기 중 이전 필드 사전 예열 일시정지를 적용했다.
  2. **라이브 FAN 카메라 동기화** (`tests/headless/lib/rop6-touch.mjs` `readOracle`): `ds.rop6FieldArt`가 현재 맵과 일치할 때마다 라이브 `ds.rop6FieldCam`에서 `st.cam`을 동기화해 FAN 와이프 미세 이동 이후 카메라 드리프트를 제거(`s70` step 17 `ItemBut -> 266140`, `s72` step 1040 `poke -> 283080`).
  3. **VPF 우상단 HUD 앵커 갱신** (`tests/headless/lib/rop6-touch.mjs` `HUD_ZONE`, `HUD_ZONE_RIGHT`, `hudItemPoint`, `openInven`): 구형 VPF 이전 좌상단 `ItemBut`(`0,0,166,86`)에서 라이브 VPF 좌표(`_pnlTMenuBut: 0,0,119,120`, `_pnlTItemBut: 1114,0,166,86`, `_pnlTItemTogOff: 1215,125,65,77`) 및 라이브 `rop6HudHits` 숨김 감지로 갱신했다.
  4. **프레임별 라이브 스프라이트 텔레메트리·순찰 오클루더·교차 맵 `castOf` 가드** (`tests/headless/lib/rop6-touch.mjs` `liveUidsOf`, `inspectEarlierObjects`, `patrolPointStats`, `waitClearOfPatrol`, `choosePoint`, `poke`): 프레임별 `ds.rop6FieldUids` 파싱으로 재지정된 스프라이트가 0회차에 즉시 해석되도록 수정(`s44` step 17 `map 70 uid 8`), 다중 컷 순찰 스프라이트 뒤 터치 타이밍에 모바일 CSS 양자화 여유 `+6` design-px 적용(`s65` map 250 `uid 16` over `uid 5`/`uid 4`), 새로 전환된 필드가 이전 맵의 `rop6FieldHits`를 읽지 않도록 `st.castValid`로 `castOf(ds)` 게이트(`s30` step 26 `m63->m65`, `s72` step 377 `m282->m275`), 에피소드 행 `fullyVisible`을 `<= 760`으로 확장(`s62` row `188`).
  5. **터치 패닝 잔여 오차 정밀도 및 챕터 종료 후 허브 가드** (`tests/headless/lib/rop6-touch.mjs` `panBy`, `verifyPendingItem`, `verifyLastClaim`, `tests/headless/rop6-replay-cases.mjs` `FGR_LADDER_UNREADABLE`): `6..23 px` 카메라 잔차에 `±40 px` `nudgeAxis`를 추가하고, 챕터 종료 전환 후 `rop6State !== 'play'` 상태에서 인벤토리 읽기를 가드(`s62` `158>end:[162]`, `s30` `180>end:[]`).
- **재기준선화된 `tests/headless/lib/rop6-ladder-samples.plan.json`**:
  - 에피소드 `0..5` 전체 **`11/11`** 래더 샘플이 **차단 스킵 `0`건**으로 통과(빈 손 `Load(0)` 메뉴 시작으로 `H-FGR2` 차단 4건 모두 해소):
    - 원형 유지: `s50` (9 steps), `s15` (337), `s30` (488), `s70` (132).
    - 갱신 `s72` (1,175 steps): step 1054 `expect.cam`을 `{x:140, y:0}`(실기기 기준 FAN 와이프 이동 `28 + 112`)로 재기준선화.
    - 병합 FA/FAN + `Load(0)` 기준 재해결: `s19` (`37>38>36`, 111 steps), `s44` (`70>71>72`, 66 steps), `s58` (`179>177>178`, 14 steps), `s62` (`218>222>41`, 198 steps, 218-belt talent), `s65` (`250>251`, 42 steps), `s81` (`331>332>333>334`, 98 steps).
- **라이브 Playwright Chromium 검증 (`rop6-replay-ladder-sampled`)**:
  - **PASS** (`status: PASS (pass 1/1)`, 종료 코드 `0`, 리포트 `.analysis/qa/run-20261125-142912-06c5d`, 소요 `3,460,513 ms`, **`11/11` 통과**, **차단 `0`**, **페이지 오류 `0`**, **콘솔 오류 `0`**, **F6 회귀 `0`**, **`2,670/2,670` 스텝**, **실터치 `2,864`회**, **드래그 `124`회**, **커버 맵 `67`개**):
    - `s50` (9 steps / 13 taps), `s58` (14 / 14), `s62` (198 / 204, 11 drags), `s65` (42 / 48), `s44` (66 / 88, 34 drags), `s19` (111 / 136, 2 drags), `s81` (98 / 153, 37 drags), `s15` (337 / 340), `s30` (488 / 514, 4 drags), `s70` (132 / 154), `s72` (1,175 / 1,200, 36 drags).

### 2. 엔딩 클라임 감사 (`scripts/rop6-route-verify.mjs --climb`)

전체 `367`개 청크 / `39,618`개 블록 / `303,665`개 명령에서 열거된 모든 `9`종 `op189` (`StartStaff @0x165970`) 엔딩을 `createRoP6PlayLoop`로 추적·실행했다. **오직 실제 공개 플레이어 입력만 사용**(`startEpisode`, `loadFieldBytes`, `preloadFieldBytes`, `mapFirstScript`, `advanceText`, `closePopup`, `resolvePrintPopup`, `answerChoice`, `fieldTap`, `fieldScreenTap`, `fieldPan`, `invenUse`, `invenMerge`, `invenMergePopClose`, `invenPass`, `invenClose`, `openIngameMenu`, `closeIngameMenu`, `qteTouch`, `minigameInput`, `talentPress`, `talentSwipe`, `timerHudDraw`)했으며 **강제 판정·자동 승리 치트 `0`건**이다.

| 엔딩 | 에피소드 | 분류 | 진입점 | 실플레이어 메커니즘 | 클리어 (`op79`/`op197`) | 블록 / 탭 / 프레임 | 획득 판정 |
|---:|---:|---|---|---|---|---|---|
| `30006` | 0 | **라이브 오프라인 플레이어** | Row `111` (Ep 0 허브 프롤로그) | 2,003-step `serial0`+`serial12` 연속 플레이 (라이브 FA map-20 `uid 5`, `30005 -> op73(30, 30006)`) | `true` | `170 / 2,003 / 28,241` | `qte:17, talent:18, mg:2` |
| `68012` | 1 | **라이브 오프라인 플레이어** | Row `52` (`s30`) | `68`-belt 경유 488-step 플레이(`talentUi: true` press/swipe/countdown) -> `68011 -> op73(157, 68012)` | `true` | `46 / 488 / 11,907` | `qte:3, talent:9, mg:0` |
| `112150` | 2 | **라이브 오프라인 플레이어** | Row `166` (map `108`) | `choice 0` -> map `112` -> `tap uid 5` -> `112050 -> 112051 -> 112013 -> op73(164, 112150)` | `true` | `16 / 263 / 1,866` | `0` |
| `224003` | 3 | **라이브 오프라인 플레이어** | Row `190` (map `223`) | 인벤토리 PASS/조합/선택지 퍼즐(`pass(163,1)`, `pass(171,0)`, 조합 6회 + 선택지 -> 아이템 `175`, `pass(175,0)` -> `223023 -> 223407 -> op72(224)`) | `true` | `21 / 151 / 883` | `0` |
| `311003` | 4 | **라이브 오프라인 플레이어** | Row `231` (map `307`) | `openIngameMenu(2)` + `closeIngameMenu()` -> `310 -> 311 -> 311003` | `true` | `11 / 89 / 1,251` | `0` |
| `393010` | 5 | **라이브 오프라인 플레이어** | Row `265` (map `378`) | `timerHudDraw()` (`@T 0x1af7a2`)로 라이브 `op218` 잠입 타이머 구동(`bit 3026 === 0`까지); 리볼버 + 탄환 4발 탭, 조합 -> `item 244`, `pass(244,0)` -> `378016 -> 379..389..393009 -> op73(401, 393010)` | `true` | `44 / 685 / 7,192` | `0` |
| `394004` | 5 | **라이브 오프라인 플레이어** | Row `265` (map `378`) | 동일 라이브 `op218` 잠입 타이머(`bit 3026 === 0`); 리볼버 + 탄환 2발 -> `item 242`, `pass(242,0)` -> `378016 -> 379 -> 394 -> 394003 -> op73(393, 394004)` | `false` (staff-only) | `19 / 182 / 1,851` | `0` |
| `395002` | 5 | **오프라인 `/quest/reward` 펌프 · 브리지 `clear all`** | Ep 5 hub `322` (`goalIdx: -1`) | 2차 감사에서 `@B 0x1dbbe0..0x1dcc6c` `/quest/reward` 완료 펌프를 `net.js`에 배선해 오프라인 트로피 수령(`Challenge 22`, `597/597` 프로필)으로 라이브 해금 가능하며, `clear all` 쓰기 #10 `SetChallengeGrade(idx, maxTier)`(`@B 0x1e0f7c`, Challenge `22` = `3`)도 지원; 허브 경로 `322000 -> 322005 -> 322006 -> op72(395) -> 395000 -> 395002` | `false` (staff-only) | `3 / 45 / 504` | `0` |
| `390002` | 5 | **미참조 컷 초안** | Head `390002` (`FLOOR`) | **출하 데이터에서 호출 불가 바이트 증명**(아래 참조); `--climb`에서 절대 위조하지 않으며, `ROP6_ROUTE` 출하 엔딩 헤드(`9/9`)로는 검증 | `false` (staff-only) | — | — |

#### 핵심 반박 및 바이트 증명
1. **`224003` 및 `393010`/`394004`에 대한 `AR-routes2` / `AV24` 반박**: Map `223` (`224003`)은 순수 인벤토리 PASS/조합/선택지 퍼즐(필드 트리거 0건)이다. Map `378` (`393010` & `394004`)은 유휴 틱에서 `loop.timerHudDraw()`가 돌기 전까지 일시정지 상태로 시작하는 라이브 `op218` 잠입 타이머 퍼즐(`@T 0x1af7a2`)이며, `bit 3026 === 0` 대기 후 `item 244`(탄환 4발) vs `item 242`(탄환 2발)를 전달하면 각각 `393010`과 `394004`가 선택된다.
2. **`395002`에 대한 `AV24` L1~L3 완전 해소**: `SET_14` 프로필 `597/597` 전량이 라이브 `op106` 명령으로 존재한다(기존에 죽은 것으로 보였던 64개 프로필은 이제 라이브 연결된 `223405/223406`, `379..389`, `393010` 체인 안에 있음). 1차에서는 `OfflineHttpRouter::rQuestReward @B 0x225580`의 에코 응답만 보고 `clear all` 경유로만 분류했으나, 2차 역어셈블에서 호스트 완료 펌프(`@B 0x1dbbe0..0x1dcc6c` → `claimReader @0x220d50` + `finalizer @0x222d24`)가 확인되어 `net.js` Task 42에 무조건 배선함으로써 오프라인 실플레이 트로피 수령(`Challenge 22` 포함)만으로 `395002`가 해금된다.
3. **`390002`가 `395002`의 미참조 컷 초안임에 대한 바이트 증명**: 전체 `367`개 청크 / `39,618`개 블록 / `303,665`개 명령과 `SET_15` 및 `SET_16`을 전수 스캔해도 `op72(390)` 호출은 **`0`건**, `390000`/`390002`로의 `op3`/`op4`/`op5` 전이는 **`0`건**이며, 배경 전용 `op73(390, 129005)` / `op73(390, 393007)` 2건만 존재한다(둘 다 `Event+4`를 잠궈 `390000`을 발화하지 않음). Map `389`는 `389000` 밴드를 무장하며(`390000` 아님), `389002`는 `op72(393) -> 393000 -> 393010`으로 전이한다.
4. **메인 스레드 vs 샤딩 일치성**: `node scripts/rop6-route-verify.mjs --climb --shard --workers 4`가 전체 `9`개 세그먼트(기본 목록 클라임 + 8개 엔딩 루트)를 `~713 ms`에 실행해 **세그먼트별 완전 일치**(`stop`, `blocks`, `blockSet`, `endings`, `playerEndings`)를 확인했다.

### 3. 미고정 팩 6 내부 구현 5건 마감

Phase 4 백로그의 미고정 내부 구현 5건 전부를 `reference/kb/rop6/` ARM 역어셈블리를 근거로 마감하고 단위 스위트(`200/200 PASS`)로 검증했다:

| 내부 항목 | 대상 파일 | 네이티브 근거 및 구현 |
|---|---|---|
| `rop6-title-spritestate-slot-unpinned` | `src/packs/rop6/host/boot.js`, `src/packs/rop6/core/save.js` | `cflUiSpriteGroup::ChangeState` (`@T 0x246c68` / `@O 0x1bc430`) 상태 → 꼬리 슬롯 테이블 고정(`ROP6_SPRITEGROUP_STATE_SLOT`: `0..4 -> 0..4`, `5 -> 3`, `-1 -> null`; `rop6SpriteGroupSlotForState`, `rop6SpriteGroupSlots`). |
| `rop6-timer-tutorial-unmodelled` | `src/packs/rop6/core/timer.js`, `src/packs/rop6/host/boot.js`, `src/packs/rop6/core/save.js`, `tests/unit/rop6/` | `Tutorial::Run(0x16)` (`@T 0x1a56ec`, `SET_08[0x16]` -> `formId: 36`, `switchId: 21`, `steps: [502, 1]`, `doneState: 2`; `ROP6_TIMER_TUTORIAL_SPEC`, `roP6TutorialRow`, `getSwitchTutorial` / `setSwitchTutorial`, `completeTimerTutorial`) 모델링. |
| `rop6-screenrate-fullview-callee` | `src/packs/rop6/ui/screen-rate.js`, `tests/unit/rop6/` | `GameSwitch::SetFullView` (`@T 0x1a3dd8` / `@O 0x152fd8`, `[GS+0x329dc]`) vtbl `+0x18c` 피호출자 `cflOpenglGraphics::flChangeViewport` (`@T 0x27dea4` / `@O 0x1e1c54`; `ROP6_SCREENRATE_FULLVIEW`, `ROP6_SCREENRATE_VIEWPORT_CALLEE`) 고정. |
| `PlayVib` (`op37`/`op38`, `@T GS+0x329de` / `@O GS+0x329da`) | `src/packs/rop6/core/audio.js`, `tests/unit/rop6/` | `cSoundEngineController::PlayVib` (`@T 0x18d970` / `@O 0x13d339`, `ROP6_OPT_VIB`, `setVibOption`, `setVibHost`, `vib`, `execute({ k: 'PlayVib', ... })`) 배선 및 진동 옵션·기능 검사 기반 안전 `navigator.vibrate(ms)` 게이트(`start=0`은 항상 정지, `start=1`은 비활성 시 억제). |
| THEATER 미니게임 ops `225–233` 리키잉 | `src/packs/rop6/ui/screens.js`, `tests/unit/rop6/` | ops `225..233`(lockpick, jigsaw, keypad/type2/morse, dialLock, rollNumber, scratch, passDecode)에 걸쳐 정식 THEATER `ROP6_MINIGAME_OP_FORM` 및 `rop6MinigameFormForOp` 매핑 고정. |

### 4. 좁은 Thumb-2 `cflScriptBase` / QTE 서브 오라클

- **위치**: [`tools/diff-harness/pack6_vm_oracle.py`](../tools/diff-harness/pack6_vm_oracle.py) (`from __future__ import annotations`, 전체 타입 주석, `with UcSession(UC_ARCH_ARM, UC_MODE_THUMB)` 컨텍스트 관리 — `npm run check:py-resources` 위반 **`0`건**).
- **범위 규율**: `libmyst2.theater.5579f076.arm32`를 로드하고 `R_ARM_RELATIVE` 재배치를 적용하며 최소 싱글톤 포인터 셀(`GAMESWITCH_PTR_SLOT = 0x9EF68C`, `GAMEMGR_PTR_SLOT = 0x9EF66C`)만 스텁하고 **GLES2나 UI 리프에는 절대 진입하지 않는다**.
- **에뮬레이션 심볼 (`10/10`) 및 비트 정확 교차 검증 (`104/104` 통과, 불일치 `0`건)**:
  1. `cflScriptBase::NumericOperate` (`src/packs/rop6/core/vm.js` `rop6NumericOperate`)
  2. `cflScriptBase::ScriptCompare` (`src/packs/rop6/core/vm.js` `rop6CompareOp`)
  3. `QTEElementBase::__CollisionCheck` (`src/packs/rop6/core/minigames/qte.js`)
  4. `QTEElementSlide_Node::__CollisionCheck` (`src/packs/rop6/core/minigames/qte.js`)
  5. `GameUtilUtil::CheckCollision_BoxToBox` (`src/packs/rop6/core/minigames/minigame.js`)
  6. `GameUtilUtil::ITOA` (`src/packs/rop6/core/timer.js` `roP6TimerDigits`)
  7. `SetFrameBufferSizeByPercent` (`src/packs/rop6/ui/screen-rate.js`)
  8. `cSoundEngineController::CorrectVolValue` (`src/packs/rop6/core/audio.js`)
  9. `cSoundEngineController::IsNotUseChannel` (`src/packs/rop6/core/audio.js`)
  10. `cSoundEngineController::ChCalcOptVolAndRealVol` (`src/packs/rop6/core/audio.js`)
- **검증 명령**: `node scripts/run-python.mjs tools/diff-harness/pack6_vm_oracle.py --probe --verify` -> `probe.ok: true, probe.symbolCount: 10, verify.ok: true, verify.checked: 104, verify.passed: 104, verify.mismatches: []`.

### 5. `< 1 GiB` (`SITE_LIMIT`) 웹 배포 프로파일 (`scripts/build.mjs`)

`tests/unit/rop6/rop6-build.test.js` (`11/11 PASS`)와 기본 `runBuild()` 100% 호환성을 유지하면서 `scripts/build.mjs`에 가산 CLI 및 프로그래밍 옵션(`--packs=1,2,3,4,5,6`, `--audio=all|reachable|core|none`)을 추가했다.

`SITE_LIMIT = 1,073,741,824 B (1,024.00 MiB)`. 실측 `runBuild()` 실행 결과(`public/assets6/audio/` 원본 파일 삭제 0건):

| 프로파일 | 플래그 | 총 바이트 | MiB | 파일 수 | 팩 6 오디오 유지 / 제외 | `< 1 GiB` (`SITE_LIMIT`) | 여유 |
|---|---|---:|---:|---:|---|---|---:|
| 팩 1–5 분리 | `--packs=1,2,3,4,5` | `524,521,763` | `500.22` | `12,518` | N/A | **PASS** | `+523.78 MiB` |
| 팩 6 도달 가능 오디오 | `--packs=6 --audio=reachable` | `1,174,035,857` | `1,119.65` | `15,056` | `12,395` 유지 / `587` 미참조 제외 | 초과 (`-95.65 MiB`; 608 MiB 보이스 코퍼스) | `-95.65 MiB` |
| 팩 6 코어 오디오 | `--packs=6 --audio=core` | `558,422,052` | `532.55` | `3,213` | `552` BGM+SFX 유지 / `12,430` 제외 | **PASS** | `+491.45 MiB` |
| **전 6팩 (단일 사이트)** | `--packs=1,2,3,4,5,6 --audio=core` | `1,058,240,117` | `1,009.22` | `15,062` | `552` BGM+SFX 유지 / `12,430` 제외 | **PASS** | `+14.78 MiB` |

- **핵심 발견**: 미참조 MP3 `587`곡만 거르는 `--audio=reachable` (`16.78 MB` 절감)은 도달 가능 대사 보이스 코퍼스만 `~608 MiB`에 달해 여전히 `1,119.65 MiB`로 상한을 넘는다. 빌드 출력 시에만 음성·미참조 트랙을 제외하고 모든 `552`개 BGM + SFX MP3를 유지하는 `--audio=core`를 조합하면 **팩 6 단독 `532.55 MiB`** 및 **전 6팩 단일 `< 1 GiB` 번들 (`1,009.22 MiB`, `14.78 MiB` 여유)** 이 달성되며 저장소 내 잘린 콘텐츠 파일은 **0건 삭제**된다.

### 6. 잘린 콘텐츠 보존 체크리스트

- `P6-01`: `public/assets6/audio/`가 **`12,982`** 개 `.mp3` 파일 전체(`12,395` 도달 가능 + `587` 미참조, `16,781,418 B`)를 보존.
- `P6-04`: `reference/assets/rop6/files/000001.bin` (`433.png`, `41,110 B`, SHA-256 `34c23ae3b4df5038522c9d904223eb3d9aeb89c91eade2df1a754da3ef3764fd`)가 바이트 변경 없이 존재.
- `P6-05..P6-09`: `542`개 SLM 레코드, `1,156`개 스프라이트 세트, `1,940`개 이미지 세트, 미사용 옵코드, 오프라인 브리지 콘솔(`src/packs/rop6/core/console.js`) 전량 보존.

---

## 2차 클린룸 감사 추록 (2026-11-29)

2차 클린룸 감사에서는 Pack 6 전 모듈을 `@T`(`libmyst2.theater.5579f076.arm32`) · `@O`(`libmyst2.original.4a6c17d3.arm32`) · `@B`(`libmoderncity2_bridge.so`)와 1:1 재대조하여 **24개 승인 규칙(`ROP6-B01`..`ROP6-B24`)**, **3건 원본 유지(`OB6-02`, `OB6-03-surface`, `OB6-06-wire`)**, **27/27 후보 분류**, 및 **웹 포팅 고유 결함 무조건 수정**을 완료했다.

### 1. 선언적 패치 정책 도입 및 `27/27` 후보 분류 (`ROP6-B01`..`ROP6-B24`)

- **신규 정책 모듈**: [`src/packs/rop6/core/patches/policy.js`](../src/packs/rop6/core/patches/policy.js) (`ROP6-B01`..`ROP6-B24` `24`개 규칙, [`tsconfig.check.json`](../tsconfig.check.json) 등록 완료; URL `?patchMode=strict-original|patched` 및 `canvas.dataset.rop6PatchMode` 연동).
- **1차 후보 승격·분할 (`6`건 → `6`개 승인 규칙 + `3`건 원본 유지)**:
  - `OB6-01` → **`ROP6-B01`**(`DrawLineString @T 0x23b10c / @O 0x1b08d4` 인라인 `\x07` 비숫자 검증 누락)
  - `OB6-03a` → **`ROP6-B16`**(`ScreenRateMenu::__ChangeSelectedType > 1` & 저장 `fullview` 클램프) / `OB6-03-surface` → **`keep-native`** (`NotifyDisplayChanged`/`flChangeViewport` 2B 스텁 · `1280×768` 서피스)
  - `OB6-04a` → **`ROP6-B07`**(`DeletePassChar` `+1`B OOB) / `OB6-04b` → **`ROP6-B08`**(`GameUtilSave::Save` `[+0x36]` 잠금 + `slot > 9` `LoadingView` 누수 + `SaveNetCB` false-OK)
  - `OB6-05a` → **`ROP6-B20`**(오디오 `IsNotUseChannel`/`PlayUISoundFx` `VOICE0` 덮어쓰기/`ChPlaySound`/`ChFreeSound`/`ChStopSound(1,1)`) / `OB6-05b` → **`ROP6-B22`**(`VSBar1` 썸 잔존·`SContainer` `last`)
  - `OB6-02` → **`keep-native`** (SLM 비이벤트 오클루전 `65`건 · cut-0 부재 발화 스프라이트 `44`건; `13/44` 동적 활성화는 `boot.js`에서 정상 허용)
  - `OB6-06-wire` → **`keep-native`** (`@T GetCosBuyState @0x1a2e44 = 2` 의도적 Theater 해금 스텁 · 게스트 와이어 오타 키 7종; Theater `100` vs `99` 반박 및 `/quest/reward` 펌프는 포팅 수정으로 이관)
- **2차 신규 승인 (`18`건)**: `ScriptAutoBranch`/`ScriptCall` 프레임 팝(`ROP6-B02`), `[Event+8]` `defOffsetLock` 초기화(`ROP6-B03`), `SetTalkChar` `0 <= slot < 5`(`ROP6-B04`), 인벤토리 4중 결함(`ROP6-B05`), `CheckNShowPassTxt` `itemIdx >= 0`(`ROP6-B06`), `GetChallengeCnt`/`ShowChallPop`/`AddSmallGoal`/`IsThisEpisodeNum`(`ROP6-B09`), `EventTimer::DrawTime` `div <= rem`(`ROP6-B10`), `LoadTimerData` ms·`initialMs`·체크포인트 슬롯 2(`ROP6-B11`), 시간제한 선택지 확정 후 타임아웃 차단(`ROP6-B12`), `DrawTypingString`/`SetInputTypingSkip`(`ROP6-B13`), `EventAuto` `autoFrames`/`tickAuto`(`ROP6-B14`), `cflUi` 릴리스 `0x18000` 우선(`ROP6-B15`), `EventCutIn` 슬롯별 `alpha`/`pctX`·스프라이트 `Hide` 페이드(`ROP6-B17`), QTE `TDown`/`TMove`·`+=` 누적·동률 승리(`ROP6-B18`), `Lockpick` 슬롯 8 핀·`Talent` TalkStop/취소 `15 -> 18`(`ROP6-B19`), 오디오 `duckLatch`/2차 볼륨/`leaveSoundMode`·컬렉션 `st.playing`(`ROP6-B21`), MistTheater 에디터 7중 결함(`ROP6-B23`), `@B` 브리지 `paramInt`/`loadStateFile`/`serializeProfiles`/`theatreFlag`/`CharacterMenu`/`EpisodeMenu`(`ROP6-B24`).

### 2. 2차 포팅 고유 결함 무조건 수정 (Unconditional JS Porting Fixes)

원본 바이너리 버그가 아니라 JS 포팅 구현에 남아 있던 아래 결함들은 모드 분기 없이 무조건 교정했다.

- **세이브 아카이브 · 스위치 · VM · 오디오 (`core/`)**:
  - [`src/packs/rop6/core/save-archive.js`](../src/packs/rop6/core/save-archive.js): `rop6ArchiveIsAllowedPayload`의 반전된 Dalvik `if-nez` 조건(`if (root !== 'game') continue;` → `if (root === 'game') continue;`) 수정으로 `files/*` Export/Import/Undo 자가 거부(`E_NOT_ALLOWED`) 완전 해소.
  - [`src/packs/rop6/core/vm.js`](../src/packs/rop6/core/vm.js): `rop6HandleMonoShow` (`op71`, `54`개 출하 씬) `win = 2` 및 2번째 모노 문자열 보존·`null` 조기 반환, `openBacklog`의 잘못된 토글(`ev.auto = !ev.auto` → `if (ev.auto) ev.auto = false`) 수정 및 `closeBacklog()` 추가, `op142`/`op151` `ev.auto=false`, `op182(4,0)` `ev.skip=false`, `stepFades` 완료 슬롯 정리, `invenMerge` `<-1` 거부.
  - [`src/packs/rop6/core/save.js`](../src/packs/rop6/core/save.js) · [`core/audio.js`](../src/packs/rop6/core/audio.js): `save.js` 코스튬 API의 정체 `charCount` 클로저 → 라이브 `gs.charCount` 참조, `decodeASub('costume')` 길이 가드, `installRoP6Save` K-레인 보호; `audio.js` Theater 정지 `id === -1` 허용, `InitBgmFxVoice` 주석 정정, `op37/38` `ms` 전달, `rop6SoundActionFromBytes` 12/16B 길이 정합.
- **부트 · 플레이 오버레이 · 호스트 (`boot.js`, `play-overlay.js`, `index.js`)**:
  - [`src/packs/rop6/host/boot.js`](../src/packs/rop6/host/boot.js): `:3945` `pausedFrame` 함수 참조 전달로 인한 **전 포트레이트 애니메이션 영구 동결** 해소(`pausedFrame: false`), `rop6PlacedPortraits` 인수 순서 교정·화자 `nameId % 100` 정규화·실제 컷 목록 전달, `op80..91` `objUid` 기반 카메라/플래시라이트 해석, `op167/168/174` 커버/그레이·`effSpr` 레이어/모션·소폭 패닝 반올림, `EventStaffroll` 포괄 `r <= hi`·`hi = Math.min(s4.count - 1, rawHi)`·스크롤 `5/10`px, `saveOpt`의 `roomofprey6.pos` 덮어쓰기 방지, `startEpisode` `chases=0` 및 `op153/154` 탤런트 상태 정리, `13/44` 동적 활성화 스프라이트 보존.
  - [`src/packs/rop6/render/play-overlay.js`](../src/packs/rop6/render/play-overlay.js): `play.option()` → `play.option9()` 호출 교정, 포트레이트 슬라이드 `dx/dy` 읽기, 컷인 프레임·`alpha`/`pctX`, 스태프롤 불투명 `#000`/`#989898`, 정확한 `@T` Z-오더(`fade0` 뒤 포트레이트/컷인/스태프롤), `sliceRop6TypingPlan` `blockLines`/`letterSpace`, 백로그 종료 시 `play.closeBacklog()` 호출.
  - [`src/packs/rop6/index.js`](../src/packs/rop6/index.js): 이중 `rop6CouponNetEnsure` 제거(단일 `play.net` 공유로 `clear all`/상점/컬렉션 분할 두뇌 해소), 허브 옵션 `rop6OptRate.countdown` 구동, 인게임 `CollectionMenu`(`stepArt(1)`, 취소 시 `restoreBgm()`, 메달 팝업)·`Costume`(스토어 동기화·팝업 응답)·`OptionMenu`(`exitMain`), `rop6EnterMainMenu` 순서, 레터박스 리사이즈 동결 해소, `Escape` 처리 일원화, `rop6SessionDispose`/`rop6ExitToSelector`의 `#rop6-eb-inputs`/`#rop6-thm-field` DOM 정리, Theater 포인터 다운/무브/업 및 `S.play` 지연 타이머 배선.
- **네트워크 · 오프라인 브리지 · MistTheater (`net.js`, `offline-server.js`, `theater*`)**:
  - [`src/packs/rop6/core/net.js`](../src/packs/rop6/core/net.js): `ROP6_CONSOLE_WRITE_APPLIERS`의 뒤바뀐 콘솔 쓰기 #10(`SetChallengeGrade`, `Challenge 22 = 3`) vs #12(`SetChallengeNewread = 2`) 교정, Task 42에 `@B 0x1dbbe0..0x1dcc6c` `/quest/reward` 완료 펌프 무조건 배선(오프라인 트로피 보상·`Challenge 22`·엔딩 `395002` 복구), `t8Pending` 정리 및 RST-only JSON 보존.
  - [`src/packs/rop6/core/theater-state.js`](../src/packs/rop6/core/theater-state.js) · [`theater-server.js`](../src/packs/rop6/core/theater-server.js) · [`theater-bundle.js`](../src/packs/rop6/core/theater-bundle.js) · [`offline-server.js`](../src/packs/rop6/core/offline-server.js) · [`ui/theater.js`](../src/packs/rop6/ui/theater.js) · [`render/theater-paint.js`](../src/packs/rop6/render/theater-paint.js): 초기 ID `next*=1`(`@B 0x239198`), 링크 상한 `100`(`@B 0x24992c`), `hCloneScene` 신규 복제본 반환(`@B 0x246dd0`), `hUpload` Base64/8 MiB 검증, UTF-8 `.theater` 번들, `.dat` `\r`/빈 인자 파싱·Base64 `=` 검증, URL 디코드, Form 54 BG 고정·`runtimeY` 동기화·`tapPlay` 1탭 진행·`board-search`/`story-rename`/상태 정리, `kind===8` 제거 및 `slotText` 동적 상한.
- **UI · 미니게임 · 렌더러 · 전송 (`ui/`, `core/minigames/`, `render/`, `resources/`)**:
  - [`src/packs/rop6/ui/inventory-screen.js`](../src/packs/rop6/ui/inventory-screen.js): `@O` `sxtb` 제거 → `@T` `int`(`128..247` 전달 복구), `rop6InvenCheckPass` 반환값 저장, `RELEASE` `a47b/a47c/a47d/a481` 정리.
  - [`src/packs/rop6/ui/shop.js`](../src/packs/rop6/ui/shop.js) (`-3: 26`, Theater leg 5, 팝업 차단), [`ui/main-menu.js`](../src/packs/rop6/ui/main-menu.js) (Theater arm `7`) · [`render/main-menu-painter.js`](../src/packs/rop6/render/main-menu-painter.js) (배지 앵커), [`ui/collection.js`](../src/packs/rop6/ui/collection.js) · [`render/collection-paint.js`](../src/packs/rop6/render/collection-paint.js) (377px 히트/클리핑/스크롤/`releaseNew`/포인트 분리/`597/597`), [`ui/costume.js`](../src/packs/rop6/ui/costume.js) · [`render/costume-paint.js`](../src/packs/rop6/render/costume-paint.js) (`decodeLane`, `-99`, 좌표, `mode 0/1`, `kind===8`), [`ui/backlog.js`](../src/packs/rop6/ui/backlog.js) · [`render/backlog-paint.js`](../src/packs/rop6/render/backlog-paint.js) (`voiceSpriteRect`, `+72`, 클리핑), [`ui/hud.js`](../src/packs/rop6/ui/hud.js) · [`render/hud-paint.js`](../src/packs/rop6/render/hud-paint.js) (비무장 토글/고정 `size: 90`/`[0x108]`/`{t:'num'}` 제거), [`render/talk-extras-painter.js`](../src/packs/rop6/render/talk-extras-painter.js) (Auto 상태 4 한정), [`ui/transfer.js`](../src/packs/rop6/ui/transfer.js) · [`render/transfer-paint.js`](../src/packs/rop6/render/transfer-paint.js) (`pollHttp` 리포트, `#cccccc`), [`ui/options.js`](../src/packs/rop6/ui/options.js) (`CollaboBtn`, 동일탭/계정탭, `fullview` 동기화), [`ui/summary.js`](../src/packs/rop6/ui/summary.js) · [`ui/save-load.js`](../src/packs/rop6/ui/save-load.js) (`kind===8`, 스크롤 래치), [`ui/menus.js`](../src/packs/rop6/ui/menus.js) (Form 22 `rop6AdjustFormTree`, `patchPolicy`), [`ui/event-popup.js`](../src/packs/rop6/ui/event-popup.js), [`render/post-box-painter.js`](../src/packs/rop6/render/post-box-painter.js) (행 피치), [`render/cash-shop-painter.js`](../src/packs/rop6/render/cash-shop-painter.js) (5슬롯).
  - [`src/packs/rop6/core/minigames/minigame.js`](../src/packs/rop6/core/minigames/minigame.js) (`mode===0` 게이트, DialLock 소각도 보존, `digitsOf` 0패딩), [`core/minigames/qte.js`](../src/packs/rop6/core/minigames/qte.js) (`createTimingFallbackModel` 탭 큐잉·`tw.start===0`), [`core/minigames/talent.js`](../src/packs/rop6/core/minigames/talent.js) · [`ui/talent-screen.js`](../src/packs/rop6/ui/talent-screen.js) (`gaugeShown`, `answer(2)`, `timer<=0` 무제한), [`resources/asset-transport.js`](../src/packs/rop6/resources/asset-transport.js) (`manifestOf` 복구, `evict`/`adoptWhole` `st.held` 누수 방지), [`render/ui-art-host.js`](../src/packs/rop6/render/ui-art-host.js) (Rush `28/4..7` vs Release `27/0..3` 스왑 교정), [`render/paint.js`](../src/packs/rop6/render/paint.js) (bit-0 `roP6PortraitSlotTick`, 오프스크린 컬링, 피벗), [`render/sprite.js`](../src/packs/rop6/render/sprite.js) (미러 `scaleX` 이중제곱·`rot` 반전), [`render/scene.js`](../src/packs/rop6/render/scene.js) (Z-오더, `op.req.alpha`), [`render/inplay-art.js`](../src/packs/rop6/render/inplay-art.js) (`stepRoP6DialDigits`, 20B 스킨), [`render/frame.js`](../src/packs/rop6/render/frame.js) (`HCENTER`).

### 3. 1차 주장 반박 및 Pack 5 대비 원작 수정·부재 확인

- **`OB6-01` `@O` vs `@T` 분기 주장 반박**: `@T 0x23b10c..0x23b120`과 `@O 0x1b08d4..0x1b08e8`은 완전히 동일한 `1,808 B` 기계어로 양쪽 모두 인라인 `\x07` `<= 9` 검사를 누락한다(`@O 0x1b04ce`/`@T 0x23ad06`은 줄 시작 이월 가드 전용).
- **`@B` Theater `100` vs `99` 링크 상한 주장 반박**: `@B 0x24992c..0x249938`(`cmp x8, #0x18d; b.lo`)은 삽입 전 검사이므로 `99*4 = 396 < 397`에서 100번째 링크를 정상 허용한다(`theater-state.js` `100`으로 교정).
- **`@B` `cloneScene` 원본 에코 주장 반박**: `@B 0x246dd0..0x247168`은 신규 `next_scene++` 복제본을 직렬화한다(`theater-server.js` `hCloneScene` 교정).
- **`EventTalent` 신규 벨트 및 `op151` 재시작 데드락 주장 반박**: `1_22.bin`(폼 23)의 `44/44` `SpriteGroup`이 숨김(`0x8000`)으로 시작하며 `cflUiSpriteGroup::Show(1) @T 0x246dc8`이 자동으로 `ChangeState(0)`을 호출해 기기에서 데드락 없이 진행된다.
- **`InitBgmFxVoice @T 0x18dd00` `2*slot` 주석 반박**: `r5`가 슬롯 `0, 1, 2`이며 `r4 += 2`는 2바이트 하프워드 오프셋이다(`audio.js:54` 주석 정정). `OptionMenu` 2행 더블탭 역시 네이티브 `cGameManager::Run @T 0x18f9f2`가 10프레임 카운트다운 중 입력을 전면 스킵하므로 네이티브 버그가 아니다.
- **Pack 5 `ROP5-B*` 유사 항목 중 Pack 6에서 이미 수정되었거나 부재한 항목**: `CheckAndPlayForFirstPlay @T 0x18e6e0`(`ROP5-B11` 수정됨), `EventAuto::ProcAutoMode @T 0x1b1cb0`(`ROP5-B10` 팝업 가드 수정됨), `IngameMain::NotifyResume @T 0x1c7564`(`ROP5-B14` 부재 — 2B `bx lr`), `EventCutIn::DrawCutIn @T 0x1b0938`(`ROP5-B05` 2x 이중 그리기 부재), `cSlmObj_EventableBase`/`Sprite::HitTest`(`ROP5-B06` 소형 데드존 부재), `BackLogMenu @T 0x1ae790`(`ROP5-B12` 썸 래치 부재), `op175`/`op214`(`ROP5-B04`/`B22` 수정됨), `PassDecode::__GenerateRandomPassword`/`__Proc_InputEnter` 및 `EventFade::ProcFadeState`(`cbz` div0 가드) 정상 확인.

### 4. 잠재·미도달 네이티브 특이점 메모 (도달 불가 유지)

상단 `UNREACH-01..UNREACH-07`과 더불어, 2차 역어셈블에서 확인된 아래 잠재 네이티브 특이점들은 출하 게임 데이터로 도달할 수 없으므로 후보표에서 제외하고 본 절에만 기록한다:

- **`NumericOperate` sub-op `4` `B == 0` 0나눗셈 (`@T 0x80cb84` / `@O 0x7708e4`)**: `sub-op 33` 및 `mod 14/38`은 `B == 0` 시 제수를 `1`로 강제하나, `sub-op 4`는 `__aeabi_idiv0` 트랩 경로로 분기한다(출하 `op20` 나눗셈 `0`건 — `UNREACH-07`; 포트는 `A` 안전 반환).
- **`GameSwitch::AddHint @O 0x1529d0` 100슬롯 만석 시 미초기화 스택 `[sp+4]` 읽기**: `block1952` `100`슬롯에 빈 슬롯(`-1`)이 없을 때 미초기화 스택 변수를 참조하나 출하 데이터에서는 100슬롯 만석에 도달하지 않으며, 포트는 만석 시 안전하게 `break`한다.
- **`Set2BitSwitch @O 0x150158` 입력값 `& 3` 마스킹 누락**: `lsls r3, r5; orrs`로 2비트 값 마스킹 없이 기록하나 출하 호출은 모두 `0..3` 범위이며 포트는 `& 3`으로 안전 마스킹한다.
- **`EventStaffroll::StartStaff @O 0x165970` 상한 클램프 `hi = count`(`288`)**: `@0x165986`에서 `hi`를 `count - 1`(`287`)이 아닌 `count`(`288`)로 클램프해 `hi >= 288`이면 1행 OOB가 될 수 있으나, 출하 라이브 스팬은 최대 `285..287`이고 `390002`(`293..295`, `UNREACH-02`)는 `lo >= 288`로 조기 반환된다(포트는 `Math.min(s4.count - 1, rawHi)`로 안전 클램프).
- **`fillFxWithEffectParam @T 0x24cb88` `tbh` 셀렉터 `9`**: 11-케이스 `tbh @0x24cbd4` (`0..10`) 중 출하 스프라이트는 `0, 1, 2, 6`만 사용하며 셀렉터 `9`는 출하 자산에서 미참조·미도달이다.
