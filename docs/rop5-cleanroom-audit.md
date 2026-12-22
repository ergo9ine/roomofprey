# 팩5 클린룸 감사 현황

> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
> **Post-Wave-4 모듈 정합**: 이 팩은 `src/packs/rop5/index.js` 진입점 아래 `host/` (5 lanes)로 모듈화되고 공유 `src/platform/ui-stack/` 및 `FormTree`/`TreePainter`를 사용하며 (layer inversion 0건), 선언적 패치는 `core/patches/policy.js` (`ROP5-B01..B22`)에 모여 있다.

회색도시(팩5, Gray City 1) 웹 포팅(`src/packs/rop5/**`)을 원본 APK(`회색도시_64bit_v5.apk`)와 대조하는 클린룸 감사의 현재 상태다. 이 문서와 [원본 버그 후보](rop5-original-bug-candidates.md)는 감사 및 포트 검증 기록에서 정리된다.

2026년 12월 22일 [포팅 결함 18건](rop5-port-fixes.md)과 [화면 비교 실패 49개](rop5-port-fixes.md#화면-비교-실패-49개-수정과-재검증)를 수정했다. 원본과 초기 상태를 맞춘 화면 비교 64개가 모두 통과했다. 실제 조작 경로와 자동 검사에서 직접 진입한 장면은 수정 기록에서 구분한다.

## 방법

- 근거는 `tools/apk-kb/packs.mjs`에 정의된 단일 APK 정본이다: 원본 APK `회색도시_64bit_v5.apk` (`apkTracked: false`), 게스트 ARM32 Thumb-2 ELF `assets/guest/libmyst.original.arm32` (`2,843,384` B; `PT_LOAD` `0x0..0x29b980` RX, `0x29cd98..0x2bd24c` RW, `.cache/apk-kb/rop5/binaries/libmyst.original.arm32`), 데이터 컨테이너 `assets/game/city1.offline.pack`, Android 호스트 브리지(`classes.dex`, `lib/arm64-v8a/libmoderncity_bridge.so`), 스테이징 자산 `public/assets5/` (`6,004` 파일, `419,390,288` B, `blobs/{gameui.png,sprite.png,slm.png,xlsx.png,script000.png}/`).
- 2026-11-26 1차 클린룸 감사에 이어 2026-11-28 2차 클린룸 감사에서는 호스트·메뉴·VM·월드·미니게임·오디오 전 범위(`S01`–`S24`)를 `libmyst.original.arm32` Thumb-2 ELF 역어셈블 및 출하 컨테이너(`216` 청크 / `23,754` 블록 / `193,004` 명령)와 1:1 재대조했다.
  - **선언적 패치 정책 도입 (`RoP5PatchPolicy`)**: [`src/packs/rop5/core/patches/policy.js`](../src/packs/rop5/core/patches/policy.js)에 **`ROP5-B01`..`ROP5-B22`** 총 **22개 규칙**을 선언해, 기본 `'patched'` 모드에서는 승인된 22건의 원본 버그를 교정하고 `'strict-original'` 모드에서는 ARM32 바이너리 그대로 재현한다.
  - **24/24 도달 가능 후보 분류 완결**: 1차 `S09-R1-01`(`ROP5-B01`로 승격) 포함 **승인(`Approved`) 22건 + 원본 유지(`keep-native`) 2건(`S11-R2-03`, `S09-R2-03`) = 24/24 (`미결 0건`)** 확정.
  - **포팅 고유 결함 무조건 수정**: `ROP5_OPCODES[205].av` 중복 인수 제거 및 [`tests/fixtures/rop5-script/corpus.json`](../tests/fixtures/rop5-script/corpus.json) 재빌드(`extraNonempty: 57047`), `tBLIT_FX`(`AddParamGray @0x1b2a98`, `rot`, `0x30` 틴트, `alpha`), `planRoP5BgEffectOps`, `boot.js`/`router.js`/`save-archive.js`/`audio.js` 포팅 결함들을 모드 분기 없이 일괄 수정했다.
- 오프라인 호스트·네트워크·소셜 정책, `ROP5-B01`..`ROP5-B22` 상세 규칙 및 `24/24` 후보 판정표는 [승인된 원본 동작 개선](rop5-original-bug-fixes.md)에 기록한다.

## 영역별 결과

| 영역 | 내용 | 1차 | 2차 |
|---|---|---|---|
| S01 | 스크립트 VM: `cflScript` 동작 명령 | 이상 없음<br>216청크·23,754블록·193,004명령 디코드, `pack5_vm_oracle.py` 패리티 및 0-사이트 op(`op66/176/178..180/192/193/259`) 무호출 확인 | 승인된 보정 1 (`ROP5-B07`)<br>`ScriptAutoBranch @0x1d7ee0` 누락 블록 복귀 프레임 누수 교정; `opcodes.js[205]` 중복 제거 및 `corpus.json` (`extraNonempty: 57047`) 재생성 |
| S02 | 스크립트 VM: 조건·이벤트·스위치 뱅크 | 이상 없음<br>`GameSwitch` 뱅크·`SET_36=42`·`op252`·`SetSwitchExtra` `Int32Array` 안전 패리티(`Set2BitSwitch @0x11bf80` 출하 0/1/2 일치) 확인 | 승인된 보정 2 (`ROP5-B02`, `ROP5-B22`)<br>`GetPercentGainCollByChap` `kind 1..3` 0 반환 교정(`B02`), `GetSwitchClearChapter(<0)`·`op236`/`getGoalRow(>=count)`·`op205` 간접 `u16@8`·`op229` `s16` 랩 교정(`B22`) |
| S03 | 방·장면 그리기: 배경·SLM·오브젝트·스프라이트 | 이상 없음<br>1,262 스프라이트·198 SLM·`SET_21`·블렌드(`@0x1b2734`)·피벗(`0.5 @0x1bdbac`)·`1_969.bin` 트레일링 바이트 확인 | 결함 없음 (포팅 수정 완결)<br>`sprite.js` `tBLIT_FX` `AddParamGray @0x1b2a98`(`sel===8`), 회전 원점 태그(`ROP5_ROTTAG_ORIGIN`), `0x30` RGB 틴트, `alpha 50`, `applyRoP5DataBlend` 정합 및 1차 `AddParamFont` 오기 정정 |
| S04 | 화면·카메라·연출 효과 (`PlayDirection_ChapterClear` 등) | 이상 없음<br>모노(`op72..74`)·맵명(`op79`)·SLM/스크린FX·`PlayDirection_ChapterClear`(`1_463.bin` 15컷) 네이티브 경로 확인 | 승인된 보정 2 (`ROP5-B04`, `ROP5-B05`)<br>`op184` `u16@14` 지속 프레임 전달(`B04`), `DrawCutInAttack` 중복 딤 제거·`1x` 속도(`B05`); `planRoP5BgEffectOps`, `snapRoP5FadeLayer`, `scene.js` 알파 정규화 포팅 수정 |
| S05 | 터치 히트테스트·입력 (`beenHit`, `CheckAreaTouchTypeState`) | 이상 없음<br>`beenHit`/`CheckAreaTouchTypeState`·`cflSlmSprite::CheckCollision @0x193fe2`·`fnUiAdjustAreaByAnchor @0x199e24` 패리티 확인 | 승인된 보정 2 (`ROP5-B06`, `ROP5-B15`)<br>`cflSlmEventable::CheckCollision` 소형 타깃 포괄 겹침(`B06`), `cflUi` 릴리스 시 `0x18000` 우선 검사(`B15`); `dial`/`scratch`/`hud`/`onRoP5CanvasCancel` `touchCancel` 포팅 수정 |
| S06 | 인게임 HUD (`cFormInGame`, 폼 1 `MenuBut` 등) | 이상 없음<br>폼 1 `cFormInGame`(`1_0.bin`, 91레지스터)·`op132`·미확인 배지 및 HUD 앵커 동작 확인 | 결함 없음 (포팅 수정 완결)<br>`hud.js` `rop5HudTouchStep` `cancelled` 시 `nextCaptured` 초기화 및 `hudUnreadBadgeRect`/`roP5HudFormOps` 정합 수정 |
| S07 | 부팅·인트로(폼 44)·루트 맵(폼 43) | 이상 없음 · 웹 적응 (오프라인 루트)<br>`cGameMainMenuIntro`(폼 44 `0xc001` 숨김 `RBB1/2`·`voiceOwned=true`)·루트 폼 43·오프라인 폼(`48/62/63/64/67`) 정책 확인 | 결함 없음 (포팅 수정 완결)<br>`router.js` `peekVmVerbs`/`bindCollection`/취소 시 `origin: 'route'` 복귀 정합 수정 |
| S08 | 시스템·옵션·도움말·게임메뉴(폼 4/13/14) | 이상 없음 · 웹 적응 (오프라인 도움말)<br>폼 4/13/14 배선·`s_isHideSaveBtn @0x2b6c54` 0-writer 원작 유지·`_pnlHelpBtn @0x151e48` 웹뷰 거절(`ROP5-OFFLINE-FORMS`) 확인 | 결함 없음 (포팅 수정 완결)<br>`screens.js` `ROP5_OPTION_LEVEL_MAX = 10` 음량 단계 경계 정합 수정 |
| S09 | 대화·텍스트·태그·폰트 (`cflTagString`, `TalkS`/`BackLog`) | 원본 버그 재현·표시 1 (`S09-R1-01`), 도달 불가 2<br>`chunk 95 blk 93052@2648`(`\x07옥상을`) `keep-native`; 미도달 `93061@2820`/`93062@2868` 제외; `RoP5Yba`/`RoP5NanumGothic` 확인 | 승인된 보정 3 (`ROP5-B01`, `ROP5-B10`, `ROP5-B12`), 원작 유지 1 (`S09-R2-03`)<br>`S09-R1-01` → `ROP5-B01` 승격, `SetAutoMode(false)` `autoFrm=0`+`ProcAutoMode` 가드(`B10`), `BackLog` 동일 프레임 `down`/`move`/`up` 순차 처리(`B12`); `CalculateLine @0x198332`/`@0x19845c`(`S09-R2-03`) 원작 유지 (`TAGS.nested`) |
| S10 | 선택지 (`SelectTwo`/`SelectThree` 폼 17/18, `RunSelectEvent`) | 이상 없음<br>`SelectTwo/Three`(폼 17/18 `0x74`)·`ETimer` 레인 0 일시정지/재개 유예(`+4000ms`)·`DrawSelectAns @0x14065c` 패리티 확인 | 결함 없음 (`B14` 공유)<br>선택지 `ETimer` 재개 유예 상한 보정은 S18 `ROP5-B14`(`dialogue.capResumeGrace`, `dialogue.capStepChoiceGrace`)와 연동 |
| S11 | 증거·조사·추궁·통찰 (`Inquiry`/`Subs`/`Insight` 폼 31/34/22) | 이상 없음<br>`Inquiry`/`Subs`/`Insight`(폼 31/34/22)·컬렉션 마운트(`@0x12a024`)·아이템/정보 팝업(`op109..113/204`) 대기 생명주기 확인 | 승인된 보정 2 (`ROP5-B08`, `ROP5-B09`), 원작 유지 1 (`S11-R2-03`)<br>`Item` 제거/커서/중복 결함(`B08`), `ProcClue` `clueState===0` 완료(`B09`); `GameEvSpSubs @0x180366` 0-writer `[form+0x144]`(`S11-R2-03`) 원작 유지 |
| S12 | 인물·프로필·수집·컬렉션 (`k2` `SwitchProfileNewRead`, 폼 12/55..58/66) | 이상 없음 · 웹 적응 (오프라인 프로필 폼 66)<br>`k2` `SwitchProfileNewRead`·`cBaseFormProfileMenu @0x2b602c`(폼 66)·컬렉션(폼 12/55..58)·`extraPop` 확인 | 승인된 보정 1 (`ROP5-B13`)<br>`ExtraPop_NetCB` `0x21..0x24` `req 0x40` 후속 트리거를 `front.kind === 1`로 제한 |
| S13 | 미니게임·QTE A (`Montage` 폼 39, `op241` 등) | 도달 불가 1<br>7종 미니게임·QTE(`op140..146`, `op239..245`) 동작 확인; 데드 `chunk 29 blk 27041@892` 도달 불가 제외 | 승인된 보정 5 (`ROP5-B16`, `ROP5-B17`, `ROP5-B18`, `ROP5-B19`, `ROP5-B20`)<br>`QTE` 틱 누적(`B16`), 슬라이드 `hasDown`/동일프레임(`B17`), MiniRush `spawnTimer`/`TDown` 분리(`B18`), `DialLock` 데드존/`RollNumberLock` `s32`(`B19`), `Montage` `reg 74` 숨김(`B20`); `ROP5_QTE_DIM_ALPHA/100` 포팅 수정 |
| S14 | 미니게임·QTE B (타임업·게임오버 재시도 폼 59 등) | 이상 없음 · 웹 적응 (유료 재시도 거절)<br>타임업(`op256`) 및 게임오버 폼 59(`op255` 110건, `StartNetwork(0x1d) @0x1424e8` 오프라인 거절) 확인 | 결함 없음<br>QTE 종료·재시도 전환 및 `ROP5-OFFLINE-FORMS` 유료 재시도 정직 거절 유지 |
| S15 | 저장·불러오기·IndexedDB 11+ MB 다챕터 세이브 (`SfA`, `dg.<0..24>`) | 이상 없음 · 웹 적응 (`ROP5-STORAGE-IDB`)<br>`SfA/0,2,3,4`·`dg.<0..24>`·`11+ MB` IndexedDB 저장 및 미사용 `SaveSfBFile @0x18ad00`(0-caller) 비호출 패리티 확인 | 결함 없음 (포팅 수정 완결, 도달 불가/고유 구조 1 `SaveUserData stage8`)<br>`save.js`/`save-archive.js` (`b64ToBytes`, `rop5ListSavedChapters`, `installRoP5Save`, `rop5TransferFlushLive`/`applyImport` 롤백) 포팅 수정 |
| S16 | 오디오·보이스·진동 (`SOUND` 4,177행, 음성 다시 재생) | 원본은 무동작, 웹판은 현재 음성을 다시 재생한다.<br>`SOUND` 4,177행·`PlayUISoundFxForOption @0x10f7ac`·`SetBgmVolDown @0x10f542`(70%)·`@0x13e15c` 무동작 확인 | 승인된 보정 2 (`ROP5-B11`, `ROP5-B21`)<br>`CheckAndPlayForFirstPlay` 루프 SFX 채널 `c` 볼륨(`B11`), 명시적 BGM 정지/교체/볼륨 변경 시 `duckRef` 정리(`B21`); `audio.js` `freshChannel(100)`·`op97` `isLoop`·`baseVol>0` 및 `boot.js` `dispatchAudio`/`playAudioEvent` 정책 전달 수정 |
| S17 | 챕터 클리어·엔딩·16/16 루트 (`op83`, `chapter-clear:15`) | 이상 없음<br>메인 16/16 루트(`op83`, `chapter-clear:15`) 및 추가 챕터 `op208` (`SetNetworkCB @0x112d35`, 8블록) 챕터 클리어 패리티 확인 | 결함 없음<br>2차 수정 후에도 `16/16` 루트 앵커(`endingSignal: "chapter-clear:15"`) 불변 확인 |
| S18 | 타이머·시계·프레임 루프 | 이상 없음<br>`InitTimer`/`DrawTimer`/`ProcTimer2`, `ETimer` 레인 0·1 일시정지·`+4000ms` 유예(`NotifyResume @0x1511b8`) 및 `33ms` rAF 펌프 확인 | 승인된 보정 2 (`ROP5-B03`, `ROP5-B14`)<br>`DrawTimer` `00:60:00`/OOB `sx=190` 해소(`B03`), `NotifyResume` `+4000ms` 유예의 최초 타이머 지속 시간 상한 제한(`B14`) |
| S19 | 프롤로그·챕터 분기·컷 콘텐츠 (`P5-01` `splash.mp4` 등) | 도달 불가·컷 콘텐츠 보존 (`P5-01` `splash.mp4` `418,814` B, 비직접 SLM `13+20`건)<br>스플래시 미참조·`198`개 `slm` 중 `SET_32`/`op77` 간접 참조 `13`건 및 정적 미참조 `20`건 보존 확인 | 결함 없음<br>컷 콘텐츠 100% 원형 보존 유지 |
| S20 | 리소스와 데이터 추출 (`public/assets5/`, `city1.offline.pack`) | 도달 불가·컷 콘텐츠 보존 (`P5-01` `splash.mp4` `418,814` B, 비직접 SLM `13+20`건)<br>`public/assets5/` `6,004`파일(`419,390,288` B) 무결성 및 `reference/assets/rop5/` 5종 원형 보존 확인 | 결함 없음<br>스테이징 자산 0 변경; `corpus.json` (`tests/fixtures/rop5-script/corpus.json`)만 `op205` 디코드 정정에 맞춰 재생성(`193,004` 명령) |
| S21 | 호스트 수명주기와 `boot.js` 스텁 4종 마감 | 이상 없음 · 원본 유지 1 (`S21-02`)<br>`ROP5_PLUGIN.onLifecycle`·스텁 4종 마감·플레이 루프 비-Escape 키 무시(`HandleKeyPress`/`cflUi @0x199576`, `S21-02`) 확인 | 결함 없음 (포팅 수정 완결)<br>`index.js` `onRoP5CanvasCancel`/`rop5OnAppHide`에서 `boot.touchCancel()` 사용, `?patchMode` URL/옵션 연결 (`resolveRoP5PatchPolicy`), `audio` 이벤트 비변이 `policyOverride` 전달 수정 |
| S22 | 화면 배치·앵커·입력 좌표 (`fnUiAdjustAreaByAnchor`, `browser-adaptive`) | 이상 없음 · 웹 적응 (`browser-adaptive`)<br>`960x640` 앵커 좌표·`clientToLogical` 투영·백그라운드/뷰포트 리사이즈 및 `?inspect=1` 셸 배치 확인 | 결함 없음<br>레터박스·뷰포트 투영 및 `fixed` 앵커 정합 유지 |
| S23 | 네트워크·상점·카카오 소셜 오프라인 폼 (`net.js`, 50종 `NetCB`) | 이상 없음 · 웹 적응 (`ROP5-OFFLINE-NET` / `ROP5-OFFLINE-FORMS`)<br>50종 `NetCB_*` 오프라인 결정 응답(`net.js`)·`op119/121/258`·오프라인 폼 전환 정책 확인 | 결함 없음 (포팅 수정 완결)<br>`net.js` `answerRoP5Net` `eq0else` -> `0`, `createRoP5ServerData().getItem` 정합 및 `getSwitchClearChapter(<0)` (`B22`) 반영 |
| S24 | 브라우저 통플레이와 견고성 | 이상 없음<br>데스크톱(`1280x800`)·모바일(`390x844`) Playwright 실구동 0오류, `pack5_vm_oracle.py` 74/74, `16/16` 루트 앵커 통과 | 검증 완료<br>단위/네이티브/오라클(`74/74`)/루트(`16/16`)/Round-2 회귀(`ROP5-B01..B22`)/Playwright 이중 모드(`patched` & `strict-original`) 0오류 확인 |

판정 항목: 이상 없음(원작 패리티 및 오프라인 계약 확인 완료), 원작 유지(원본의 버그·quirk를 그대로 따름 — `keep-native`), 승인된 보정(사용자 승인으로 `RoP5PatchPolicy` 아래 원본과 다르게 둠), 원본 무동작 유지(네이티브 `bx lr` / 0-caller 무동작 보존), 웹 적응(브라우저 환경 때문에 바꿀 수밖에 없는 부분), 도달 불가(출하 데이터로는 일어나지 않음), 중복·기각(다른 항목에 포함되거나 검증에서 반박됨).

## 사용자 결정 대기

없음.

결정이 나면 같은 결정에 속한 항목을 함께 처리한다.

## 기록 위치

- 6-APK KB, 네이티브 바이너리, 계획 및 컷 콘텐츠 기준: `reference/kb/rop5/`, `.cache/apk-kb/rop5/binaries/libmyst.original.arm32`, `tools/apk-kb/packs.mjs`, [docs/PORT_COMPLETION_PLAN.md](PORT_COMPLETION_PLAN.md) (§Phase 4 item 4), [docs/CUT_CONTENT_CATALOG.md](CUT_CONTENT_CATALOG.md) (`P5-01`).
- 원본 버그 후보 목록: [rop5-original-bug-candidates.md](rop5-original-bug-candidates.md) (**24건** — `Approved` `22`건 + `keep-native` `2`건, `미결 0건`; 도달 불가 제외).
- 선언적 패치 정책 및 승인된 동작 규칙: [rop5-original-bug-fixes.md](rop5-original-bug-fixes.md), [`src/packs/rop5/core/patches/policy.js`](../src/packs/rop5/core/patches/policy.js) (`ROP5-B01`..`ROP5-B22` 총 `22`개 규칙).

---

## Phase 4 및 1차 감사 검증 추록

위 `1차` 클린룸 감사 표의 근거와 더불어, 아래는 저장소 내부 구현·Thumb-2 VM 서브 오라클·루트 검증·에셋 완전성 도구로 직접 검증한 Phase 4 및 1차 감사 세부 기록이다.

### 1. 구조적 11+ MB 다챕터 세이브 저장소

Pack 5는 `roomofprey5.sfa`(`SfA` 인벨로프), 챕터별 체크포인트 `roomofprey5.dg.<0..24>` 및 `roomofprey5.b.<0..24>`, `roomofprey5.agree`, `roomofprey5.pos`, `roomofprey5.hostprofile`을 영속 저장한다. 전체 다챕터 세이브 그래프는 브라우저 `localStorage`의 ~5 MB 쿼터 상한을 초과한다.

- **어댑터**: [`src/platform/adapters/storage-idb.js`](../src/platform/adapters/storage-idb.js) (`// @ts-check`, 무의존성, [`tsconfig.check.json`](../tsconfig.check.json) 포함).
  - `createIndexedDbBackedStorage({ dbName, storeName, prefix, fallbackStorage, indexedDB, win, onNotice, onError })`:
    - 부팅 시 `ready` Promise를 통해 비동기로 IndexedDB(`roomofprey5-saves` / `kv`)를 열고 기존 모든 레코드를 인메모리 `Map` 캐시에 선적재한다.
    - 최초 부팅 시 `localStorage`에 남아 있던 기존 `roomofprey5.*` 키를 무손실 마이그레이션한다(기존 사용자 세이브 외부 하위 호환성).
    - [`src/packs/rop5/core/save.js`](../src/packs/rop5/core/save.js)가 동기적·결정적으로 동작하도록 인메모리 미러에서 동기 `getItem`, `setItem`, `removeItem`, `clear`, `keys`, `key`, `length`를 직접 제공한다.
    - 변경 사항은 `flush()` 및 `close()`를 갖춘 직렬화 쓰기 큐를 통해 IndexedDB에 영속 기록한다.
    - IndexedDB가 주 저장소로 동작할 때 소형 페이로드에 대해서는 최선 노력 `localStorage` 미러를 유지하되 `localStorage`의 `QuotaExceededError`는 조용히 무시해 5 MB 상한을 구조적으로 제거하며, **11+ MB** 다챕터 세이브 왕복을 무손실로 지원한다.
    - IndexedDB와 `localStorage`가 모두 거부된 경우 비차단 `#rop5-storage-notice` 오버레이 및 상태 안내와 함께 `'local'`(IDB 불가 시) 또는 `'memory'`로 우아하게 강등한다(Pack 6 복원력과 동일 패턴).
- **호스트 배선**: [`src/packs/rop5/index.js`](../src/packs/rop5/index.js)는 `createRoP5PlayLoop` 구성 및 `rop5RestoreSavedLanes()`(`save.js`의 `rop5ListSavedChapters(storage, 'dg')` 사용) 호출 전에 `rop5Storage.ready`를 대기하고, `canvas.dataset.rop5Store`를 게시하며, hide/pagehide 시 flush하고 `dispose()` 시 정상 종료한다.
- **브라우저 적응형 입력/레이아웃 규율**: `index.js`는 `clientToLogical`([`src/platform/primitives/viewport.js`](../src/platform/primitives/viewport.js))로 포인터 좌표를 투영하고, `observeHostLayout`([`src/ui/gesture-gate.js`](../src/ui/gesture-gate.js))로 실제 캔버스/뷰포트 변화를 감시해 Pack 5의 `flSetup` 서피스 계약을 깨지 않고 활성 접점을 flush하며, `canvas.dataset.rop5Adaptive = 'browser-adaptive'`를 기록한다.

### 2. `boot.js` 스텁 4종 전원 마감

#### 2.1 튜토리얼 비트 테이블 (`GS+0x2c1b1`, `op252`) — `rop5-hud-tuto-unmodelled` 마감
- **네이티브 역어셈블**:
  - `op252` (`SetTutorialSwitch @0x113892`): `idx` (`s16`)와 `val` (`s8`)을 해석해 `GameSwitch::SetTutorialSwitch(int idx, signed char val) @0x11a6e4`를 호출한다.
  - `SetTutorialSwitch @0x11a6e4`: 무부호 가드 `idx <= 99`; `idx === 6`이고 `GameUtilDraw::IsUseSmallUi() @0x18135a`가 0이 아니면 `idx = 7`로 재매핑; `SetBitSwitch @0x119c04`로 `GS+0x2c1b1` (`13` B = `100`비트) 기록; `Tutorial::SetTutorialIdx @0x121c30` 갱신(`val > 0`이면 `idx`, `val === 0`이면 `-1` 후 `CheckAndSetCurTutorial @0x11a6b0` 오름차순 스캔).
  - `AvailableTouchForTuto(int idx) @0x11a750`: 소형 UI 시 `6 -> 7` 재매핑; `GetTutorialSwitch(idx) > 0`이면 `1`, 아니면 `0..99` 중 하나라도 켜져 있으면 `0`, 모두 0이면 `1` 반환. HUD MenuBut(`@0x14b792`)이 `AvailableTouchForTuto(-1)`을 조회한다.
- **구현**: [`src/packs/rop5/core/vm.js`](../src/packs/rop5/core/vm.js) (`createRoP5GameSwitch` + `case 252`) 및 [`src/packs/rop5/host/boot.js`](../src/packs/rop5/host/boot.js) (`hudTutoAvailable` + `status().hud.tuto`).

#### 2.2 Form-1 HUD 실페인터 (`cFormInGame`, `1_0.bin`) — `PAINT STUB` 마감
- **네이티브 데이터 (`public/assets5/blobs/gameui.png/1_0.bin`, 헤더 `800x640`, 등록 컨트롤 91개)**:
  - `fnUiAdjustAreaByAnchor @0x199e24` (`roP5AnchoredLayout`)로 앵커 배치:
    - 좌상단 Pass/Item 프레임: regs `44..48` (`set 3`, `249x123` @ `(0,0)`) + 아이템 슬롯 regs `0..19` (`set 3`, 큰 슬롯 `dataIdx 5` / 작은 슬롯 `dataIdx 21`).
    - 우상단 MenuBut: 아트 regs `49..53` (`set 231`, `dataIdx 0/1/2/4/3`, anchor `0x80` -> `(W - 109, 0)` = `960x640` 기준 `(851, 0)`); 터치 `_pnlMenuBut` reg `86` (`0x4001`, anchor `0x80` -> `(W - 100, 0)` = `(860, 0, 100, 100)`).
    - 미확인 배지 regs `54..56` (`set 30`, anchor `0x80`), BackButton reg `57`/`87` (`set 6`, anchor `0x78`), Observe reg `62`/`88` (`set 919`, anchor `0x08`), Talk/Action reg `72`/`90` (`set 8`, anchor `0x88`).
- **구현**: [`src/packs/rop5/ui/hud.js`](../src/packs/rop5/ui/hud.js) (`roP5HudLayout`, `roP5HudMenuButRect`, `roP5HudFormOps`, `roP5HudMenuButFx`), [`src/packs/rop5/host/boot.js`](../src/packs/rop5/host/boot.js) (`rop5HudFormGeometry`, 앵커 `hudMenuButTouch`, 실 Form-1 `hudFx`), [`src/packs/rop5/index.js`](../src/packs/rop5/index.js).

#### 2.3 네이티브 앵커 선택지 및 루트 레이아웃 원점 — `rop5-play-choice-origin-unpinned` 마감
- **네이티브 역어셈블**:
  - `ShowForm` (`j=1`) -> `SetFormPos @0x19accc` -> `SetSize @0x19b25b` -> `cflUiForm::OnResize @0x19c784` -> `OnParentResize @0x19c9b8` -> `fnUiAdjustAreaByAnchor @0x199e24`.
  - SelectTwo(`1_17.bin` regs `60/61/6/13`) 및 SelectThree(`1_18.bin` regs `77/78/79/7/14/21`)는 레코드 바이트 `+0x11 = 0x74`(`xStart=1, xEnd=3` 가로 중앙; `yStart=1, yEnd=0` 세로 `authoredY + truncHalf(surfH)`)를 지녀 표준 서피스(`960x640`: 2행 `y=165/254`, 3행 `y=151/230/309`; `720x480`: 2행 `y=85/174`, 3행 `y=71/150/229`) 안쪽에 행을 배치하며, 340px 미만 소형 뷰포트(`358x239`)용 세로 맞춤 폴백을 갖춘다.
  - 루트 Form 43(`1_42.bin`)은 [`src/packs/rop5/ui/router.js`](../src/packs/rop5/ui/router.js)에서 비어 있지 않은 서피스 클립 가드와 함께 `layout: 'anchor'`를 채택해 12개 버튼 모두 `960x640` 위 겹침 없이 네이티브 앵커 좌표에 배치된다.
  - [`src/packs/rop5/render/scene.js`](../src/packs/rop5/render/scene.js) (`case 'choice'`)는 화면 밖 원시 블롭 사각형 대신 앵커 배치된 `ch.rows` (`placeRoP5ChoiceRows`)로 그린다.

#### 2.4 `k2` 프로필 소멸자, `k10` `RunSelectEvent`, `PlayDirection_ChapterClear`, 오프라인 폼 목적지 및 대사 음성
- **`k10` (`GS+0x2588a` `SwitchSelectBef`) & `m4` (`GS+0x257ce` `SwitchSelectCur`)**:
  - `GetIndexSwitchSelect @0x11b06c` (`(kind & 0xffff) < 500 && 0 <= sel <= 2 ? 3*kind + sel : -1`), `SetSwitchSelectCur @0x11b138` / `@0x11b1b0` (`SelectBef` 설정, 형제 `SelectCur` 비트 클리어 후 `SelectCur` 설정), `GetSwitchSelectCur @0x11b0b8`, `GetSwitchSelectBef @0x11b1d4` (OOB 시 `-1` 반환, Thumb-2 ELF 교차 검증 완료).
  - `createRoP5GameSwitch`, `boot.js` `select-answer`(`RunSelectEvent @0x14054a`), `choiceRowColorsOf`(`DrawSelectAns @0x14067e`), `buildEandD`(`m4`), `kGameFields` / `applyKLane`(`k10`)에 배선 완료.
- **`k2` (`GS+0x259af` `SwitchProfileNewRead`)**:
  - `SetSwitchProfileNewRead @0x11b2c0` / `GetSwitchProfileNewRead @0x11b2f0` (초기값 `0xff`, 26 B).
  - `cGameProfileMenu::~cGameProfileMenu @0x16d7e8..@0x16d884`를 `play.closeProfileMenu(viewedIndices)`로 구현(열람한 프로필이 있으면 `k2` 비트를 지우고 `SaveDataType(2, 0) @0x16d880` 실행)하고 라우터 `profile` 화면 종료 시 연결.
- **`PlayDirection_ChapterClear` (`@0x15ff20` -> `@0x15cd0a` -> `__ChangeState(4) @0x15ca7a`)**:
  - `SET_40@0x3d0 = 463` / `SET_40@0x44e = 57` (`blobs/sprite.png/1_463.bin`, action `57`, 실제 15컷) 판독.
  - `mainMenuClearEffect === 1`일 때 `routeAppearEnd()` 내부에서 무장되어 `sceneView().fx`의 `uiOverlay`에 `role: 'chapter-clear-direction'`을 방출하고 `stepMountedControllers()`에서 컷을 진행하며 `status()`와 시각 상태에 `chapterClearDirection`을 노출한다.
- **오프라인 폼 목적지**:
  - 루트 선택자 `0`(`intro`)은 `enter-intro`(`router.takeEnterIntro()`, `boot.js`에서 `world = 'title'` 갱신)을 방출한다.
  - 루트 선택자 `3..7`(`extra` 폼 48, `shop` 폼 62, `invitation` 폼 63, `friend` 폼 64, `boasting` 폼 67) 및 `profile`(폼 66)은 포트 기반 오프라인 화면을 열어 손가락 터치 가능한 `CancelBtn`으로 `route` 화면에 안전하게 복귀한다(오프라인 정책: 에피소드·소모품 보유 처리, 카카오 소셜 화면 안전 종료).
- **대사 음성**은 원본과 웹판의 처리 방식을 구분한다. 원본 `cEventTalkS::_pnlTouchVoice__OnKeypress @0x13e15c`는 0을 반환한다. 웹판은 음성이 있는 현재 대사를 다시 재생하고 진행 위치를 유지한다. [호스트 정책](rop5-original-bug-fixes.md)에 근거를 기록했다.

### 3. 좁은 Thumb-2 `cflScript` VM 서브 오라클

- **도구**: [`tools/diff-harness/pack5_vm_oracle.py`](../tools/diff-harness/pack5_vm_oracle.py) (`from __future__ import annotations`, 전체 타입 주석, `with UcSession(UC_ARCH_ARM, UC_MODE_THUMB)` + `with path.open("rb")`, `check:py-resources` 위반 `0`건).
- **아키텍처**: `libmyst.original.arm32`의 두 `PT_LOAD` 세그먼트를 매핑하고 ARM32 `R_ARM_RELATIVE` / `R_ARM_GLOB_DAT` / `R_ARM_JUMP_SLOT` 재배치를 적용하며, 최소 libc/EABI 산술(`memcpy`, `memset`, `__aeabi_idiv*`, `__aeabi_uidiv*`)과 UI 리프 함수 2개(`GameUtilDraw::IsUseSmallUi @0x18135a`, `Tutorial::SetTutorialIdx @0x121c30`)만 2바이트 Thumb `bx lr` 패치로 스텁한다 — GLES2 에뮬레이션 0건.
- **JS 포트 대비 교차 검증된 네이티브 함수 7종**:
  1. `cflScriptBase::NumericOperate @0x1d75b8` vs `roP5NumericOperate` (`vm.js`)
  2. `fnUiAdjustAreaByAnchor @0x199e24` vs `roP5AdjustAreaByAnchor` (`coords.js`) — Select `0x74` 및 Form-1 HUD `0x80`/`0x78`/`0x08`/`0x88` 포함
  3. `GameSwitch::SetSwitchEvent` / `GetSwitchEvent @0x11a038/@0x11a054` vs `createRoP5GameSwitch`
  4. `GameSwitch::SetTutorialSwitch` / `GetTutorialSwitch` / `AvailableTouchForTuto @0x11a6e4/@0x11a670/@0x11a750` (대형 UI 및 소형 UI `6 -> 7` 재매핑 모두 포함)
  5. `GameSwitch::GetIndexSwitchSelect` / `SetSwitchSelectCur` / `GetSwitchSelectCur` / `GetSwitchSelectBef @0x11b06c/@0x11b1b0/@0x11b0b8/@0x11b1d4` (JS OOB 반환 `0 -> -1` 불일치를 직접 포착·교정)
  6. `GameSwitch::SetSwitchProfileNewRead` / `GetSwitchProfileNewRead @0x11b2c0/@0x11b2f0`
  7. `cflTagString::CalcArg @0x197278` (`GotoEndTag @0x19709a` 호출) vs `calcRoP5Arg` / `endTagRoP5` (`dialogue.js`)
- **CLI 검증**: `node scripts/run-python.mjs tools/diff-harness/pack5_vm_oracle.py --probe` (`61` checks) 및 `--verify` (`74` checks) 모두 `ok: true`, 불일치 `0`건.

### 4. 16/16 루트 검증 앵커

- **기존 15/16 갭의 근본 원인**: [`scripts/rop5-route-verify.mjs`](../scripts/rop5-route-verify.mjs)가 `createRoP5PlayLoop` 구성 시 `art` 스프라이트 메타데이터 리더를 생략해 노드 `9`(`head: 91002`)가 `seam: "wait:cutin"`에서 멈추던 문제였다.
- **구조적 수정**: `public/assets5/blobs/sprite.png/1_<setNo>.bin` 위에서 동기 스테이징 스프라이트 세트 메타데이터 전송(`art: { loadSetBytes }`, 캔버스/이미지 디코딩 불필요)을 공급해 컷인·클로즈업 프레임 수가 스테이징 바이트에서 네이티브 규칙대로 진행되도록 수정했다.
- **결과**: `node scripts/rop5-route-verify.mjs --anchor`가 **16/16** 노드를 모두 통과하며(`endingSignal: "chapter-clear:15"`), [`tests/unit/rop5/rop5-route-verify.test.js`](../tests/unit/rop5/rop5-route-verify.test.js)가 `clearedCount === 16`을 고정한다.

### 5. 잘린 콘텐츠 보존 정책 (`P5-01`, `P5-02`)

[docs/CUT_CONTENT_CATALOG.md](CUT_CONTENT_CATALOG.md) (`P5-01`, `P5-02`) 기준에 따라:
- `reference/assets/rop5/files/002798.bin` (`splash.mp4`, **`418,814` B**) 및 비직접 `slm` 레코드 `33`건(`SET_32`/`op77` 간접 참조 `13`건 `[2,4,5,7,18,23,62,73,128,163,173,174,176]` + 정적 미참조 `20`건 `[25,28,29,69,78,81,90,103,106,110,136,139,140,142,146,148,152,155,162,197]`, `blobs/slm.png/1_0..197.bin` 전체 `198`건)은 관리되는 잘린/참조 콘텐츠로 **원형 보존**되며, `reference/assets/rop5/` 또는 `public/assets5/`에서 삭제된 파일은 0건이다.

---

## 2차 클린룸 감사 추록 (2026-11-28)

2차 클린룸 감사에서는 Pack 5 전 모듈을 `libmyst.original.arm32`와 1:1 재대조하여 **22개 승인 규칙(`ROP5-B01`..`ROP5-B22`)**, **2건 원본 유지(`S11-R2-03`, `S09-R2-03`)**, **24/24 후보 분류**, 및 **웹 포팅 고유 결함 무조건 수정**을 완료했다.

### 1. 선언적 패치 정책 도입 (`ROP5-B01`..`ROP5-B22`, `24/24` 후보)

- **신규 정책 모듈**: [`src/packs/rop5/core/patches/policy.js`](../src/packs/rop5/core/patches/policy.js) (`ROP5_B01`..`ROP5_B22` `22`개 규칙, [`tsconfig.check.json`](../tsconfig.check.json) 등록 완료).
- **1차 후보 승격 (`1`건)**: `S09-R1-01` → **`ROP5-B01`**(`DrawLineString @0x1979d4` Pass-2 OOB `.rodata` 읽기 및 `'옥'` 글자 유실).
- **2차 신규 승인 (`21`건 — `ROP5-B02`..`ROP5-B22`)**: `GetPercentGainCollByChap`(`B02`), `DrawTimer >=`/`0..9`(`B03`), `op184` `u16@14`(`B04`), `DrawCutInAttack` `1x`(`B05`), `cflSlmEventable::CheckCollision`(`B06`), `ScriptAutoBranch` 팝(`B07`), `Item` 삭제/커서/중복(`B08`), `ProcClue` `clueState===0`(`B09`), `SetAutoMode(false)`/`ProcAutoMode`(`B10`), `CheckAndPlayForFirstPlay` 채널 `c`(`B11`), `BackLog` 동일 프레임(`B12`), `ExtraPop_NetCB` `kind===1`(`B13`), `NotifyResume` 상한(`B14`), `cflUi` 릴리스 `0x18000` 우선(`B15`), `QTE` 틱 누적(`B16`), `QTE` 슬라이드 `hasDown`/동일프레임(`B17`), MiniRush `spawnTimer`/`TDown` 보존(`B18`), `DialLock` 데드존/`RollNumberLock` `s32`(`B19`), `Montage` `reg 74` 숨김(`B20`), `audio` `duckRef` 정리(`B21`), `GetSwitchClearChapter(<0)`/`op236`/`getGoalRow`/`op205` 간접/`op229` 32비트(`B22`).
- **원본 유지 (`2`건)**: `S11-R2-03`(`GameEvSpSubs @0x180366` `[form+0x144]` 0-writer 미사용 배열) 및 `S09-R2-03`(`cflTagString::CalculateLine @0x198332`/`@0x19845c` `TAGS.nested`).
- **네이티브 패리티 스위트 분리**: `rop5-core-p1/p2/p3`, `rop5-native-p1/p2/p3/p4/p5`, `rop5-core-fast-p2`에서 원작 버그를 직접 핀 고정하는 단언들은 `STRICT_ORIGINAL_ROP5_POLICY` 스코프로 격리하고, [`tests/unit/rop5/rop5-round2-original-bug-fixes.test.js`](../tests/unit/rop5/rop5-round2-original-bug-fixes.test.js)에서 22개 규칙 모두에 대해 `'strict-original'`(`onPatchFired` `0`건)과 `'patched'` 이중 검증을 수행한다.

### 2. 2차 포팅 고유 결함 무조건 수정 (Unconditional Porting Fixes)

원본 바이너리 버그가 아니라 JS 포팅 구현에 남아 있던 아래 결함들은 모드 분기 없이 무조건 교정했다.
- [`src/packs/rop5/core/opcodes.js`](../src/packs/rop5/core/opcodes.js) · [`tests/fixtures/rop5-script/corpus.json`](../tests/fixtures/rop5-script/corpus.json): `ROP5_OPCODES[205].av`(`argc: 2`)에서 중복 항목 `["u32", 8]`를 제거해 패딩 바이트 `11`이 `args.extra`로 보존되도록 교정하고 `regen.mjs`로 코퍼스 픽스처를 재생성(`193,004` 명령, `23,754` 블록, `215` 청크; `extraNonempty: 57047`, `+1,664 = globalHist['205']`).
- [`src/packs/rop5/render/sprite.js`](../src/packs/rop5/render/sprite.js): `tBLIT_FX` 효과 체인(`ROP5_ROTTAG_ORIGIN`, `sel 0..4` 표준 블렌드, `flags: 0x30` RGB `tintColor`, `sel 8` `_ZTV8tBLIT_FX` **`AddParamGray @0x1b2a98`** 실동작 그레이스케일 변환, `alpha 50`, `applyRoP5DataBlend`) 완결 및 1차 문서의 `AddParamFont` 오기 정정.
- [`src/packs/rop5/render/field.js`](../src/packs/rop5/render/field.js) · [`src/packs/rop5/render/scene.js`](../src/packs/rop5/render/scene.js): `planRoP5BgEffectOps` (`{ 1: 'multiply', 2: 'lighter' }`), `pushCursorMotOps`, `normalizePercentAlpha`, `sliceVisibleTaggedBytesRoP5`, `paintPrintOp`/`paintNameOp`/`paintMonoOp` 정합 수정.
- [`src/packs/rop5/core/vm.js`](../src/packs/rop5/core/vm.js) · [`src/packs/rop5/core/net.js`](../src/packs/rop5/core/net.js) · [`src/packs/rop5/core/audio.js`](../src/packs/rop5/core/audio.js): `snapRoP5FadeLayer`(`flag === 2` 유지), `runOp236BigGoal`(`startShown`), `pollThreadOp(69)`, `answerRoP5Net`(`eq0else` -> `0`), `createRoP5ServerData().getItem`, `freshChannel(100)`(voice 4/5), `op97` `isLoop = lp === -1 ? 1 : 0`, `SetBgmVolDown` (`baseVol > 0`).
- [`src/packs/rop5/host/boot.js`](../src/packs/rop5/host/boot.js) · [`src/packs/rop5/index.js`](../src/packs/rop5/index.js) · [`src/packs/rop5/core/save.js`](../src/packs/rop5/core/save.js) · [`src/packs/rop5/core/save-archive.js`](../src/packs/rop5/core/save-archive.js): `dispatchAudio`/`playAudioEvent` 2번째 인자 정책 전달(오디오 이벤트 페이로드 비변이), `rop5StepDialPointer` `else if` 우선순위 복원(`cancel -> up && dragging -> down -> move`), `rop5DrainScratchPointerQueue` (`i < recs.length - 1 && rec.phase === 'move'`), `b64ToBytes`/`rop5ListSavedChapters`/`installRoP5Save`/`rop5PlayPositionEdOverlay`, 전송 롤백(`rop5TransferFlushLive`/`applyImport` 실패 시 `ROP5_XFER_UNDO_KEY === null`), `onRoP5CanvasCancel`/`rop5OnAppHide` `boot.touchCancel()` 교정.
- [`src/packs/rop5/ui/{hud,router,screens,qte}.js`](../src/packs/rop5/ui/router.js): `rop5HudTouchStep` (`cancelled` 시 `nextCaptured` 초기화), `router.peekVmVerbs`/`bindCollection`/`cancel` (`origin: 'route'`), `ROP5_OPTION_LEVEL_MAX = 10`, `ROP5_QTE_DIM_ALPHA / 100` 정합 수정.

### 3. 네이티브 고유 특이점 및 도달 불가 항목 확인

- **`EFont::GetNextLen @0x181c95` (`src/packs/rop5/render/text.js`)**: 첫 3바이트 UTF-8 문자 이후 1바이트 문자가 커서를 `3`씩 전진시키는 네이티브 스테퍼 특이점은 기존 텍스트 측정 불변식을 위해 그대로 보존했다.
- **`UserData::SaveUserData stage8` 반전 게이트 (`@0x11bb4c`, `src/packs/rop5/core/save.js`)**: 스테이지 `0..7` 이후 `stage8` 슬롯 직렬화 게이트가 반전되어 있으나 실구동 저장 레이아웃 호환성으로 원작과 동일하게 유지된다.
- **1차 도달 불가 항목 (`3`건 유지)**: `chunk 95 blk 93061@2820`/`93062@2868` (호출자 0건 고아 블록 `93060`) 및 `chunk 29 blk 27041@892` (`op243` `raw=123456`, 호출자 0건 데드 코드)는 1차와 동일하게 도달 불가로 분류한다.
