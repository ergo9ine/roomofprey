# ROP5 승인된 원본 동작 개선 (Pack 5 Patch Policy & 24-Candidate Disposition)

> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
> **Post-Wave-4 모듈 정합**: 이 팩은 `src/packs/rop5/index.js` 진입점 아래 `host/` (5 lanes)로 모듈화되고 공유 `src/platform/ui-stack/` 및 `FormTree`/`TreePainter`를 사용하며 (layer inversion 0건), 선언적 패치는 `core/patches/policy.js` (`ROP5-B01..B22`)에 모여 있다.

회색도시(`Pack 5`)에서 **선언적 패치 정책([`src/packs/rop5/core/patches/policy.js`](../src/packs/rop5/core/patches/policy.js))** 하에 원본 ARM32 APK(`회색도시_64bit_v5.apk` / `assets/guest/libmyst.original.arm32`)와 다르게 처리하도록 2차 클린룸 감사에서 승인된 `22`개 규칙(`ROP5-B01`..`ROP5-B22`), 오프라인 호스트·네트워크·저장소 정책(`ROP5-OFFLINE-NET`, `ROP5-OFFLINE-FORMS`, `ROP5-VOICE-REPLAY`, `ROP5-STORAGE-IDB`), 및 1·2차 감사 전체 `24`개 후보 판정을 기록한다.

## 2026년 12월 21일 팩 5 재검증

웹판의 진행 차단 3건, 높은 영향 12건, 중간 영향 3건을 [포팅 결함 수정 기록](rop5-port-fixes.md)에 정리했다. [화면 비교 실패 49개](rop5-port-fixes.md#화면-비교-실패-49개-수정과-재검증)에는 검사 도구의 문제도 포함된다. 원본 동작 보정은 22개로 유지한다.

- 배포본의 명령과 기본 설정을 대조한 결과 9개는 보정 경로를 확인했고, 8개는 특정 입력이나 저장 상태에 의존했다. 4개는 세션별 설정 전달을 수정했고 1개는 방어용 규칙이다.
- **B01·03·05·15**의 대화와 백로그, 타이머, 공격 연출, 타이틀 입력에 해당 세션의 설정을 전달한다. 전역 설정과 반대인 세션으로도 [두 모드의 결과](../tests/unit/rop5/rop5-round2-original-bug-fixes.test.js)를 대조한다.
- **B22**의 경계 조건은 배포본에서 확인되지 않았다. `op217`은 없고 `op236` 114곳은 목표 인덱스 범위를 검사한다. `op205` 1,664곳은 직접 인덱스를 쓰며 `op229` 173곳의 시간은 5·10·20·30초다. `getGoalRow`는 원본 모드에서도 음수 인덱스를 거절한다.
- **원본 유지** 대상인 `S11-R2-03`과 `S09-R2-03`의 판정은 유지했다. 대입 화면에서 질문과 단서를 표시하는 수정은 `S11-R2-03`의 비사용 바이트와 별개다.

## 런타임 정책 (RoP5PatchPolicy)

- **모듈**: [`src/packs/rop5/core/patches/policy.js`](../src/packs/rop5/core/patches/policy.js) (`ROP5_PATCH_MODES`, `ROP5_PATCH_CATALOG`, `ROP5_BEHAVIORAL_PATCH_IDS`, `createRoP5PatchPolicy`, `DEFAULT_ROP5_PATCH_POLICY`, `STRICT_ORIGINAL_ROP5_POLICY`, `getActiveRoP5PatchPolicy`, `setActiveRoP5PatchPolicy`, `resolveRoP5PatchPolicy`, `applyRoP5Patch`, `parseRoP5ApprovedIds`)
- **`strict-original` 모드**는 22개 보정 규칙을 끈다. `?patchMode=strict-original`, `?patch=strict-original` 또는 `bootPack5({ patchMode: 'strict-original' })`로 선택한다. 저장소 보호, 오프라인 처리와 웹판의 조작 방식은 유지한다.
- **`patched` 모드 (기본 제품 모드)**: 아래 승인된 `22`개 규칙(`ROP5-B01`..`ROP5-B22`)을 활성화하며, 규칙별 재정의(`overrides: { 'ROP5-B01': false }`) 및 구조화 텔레메트리(`applyRoP5Patch(policy, id, site, detail)` -> `onPatchFired({ id, site, detail, channels, paths })`)를 지원한다.
- **2026-11-28 2차 행동-전용(Behavioral-Only) 분류 기준 (`24/24`)**:
  - **승인 (`Approved`, `22`건 → `ROP5-B01`..`ROP5-B22`)**: 1차 `keep-native`에서 재평가 승격된 `S09-R1-01` → `ROP5-B01`(OOB `.rodata` 읽기 및 `'옥'` 글자 유실)을 비롯해 `GetPercentGainCollByChap` 0 반환, `DrawTimer` `00:60:00`/OOB `sx=190`, `op184` 지속 프레임 누락, 공격 컷인 `2x` 진행·중복 디밍, 소형 터치 히트박스 데드존, `ScriptAutoBranch` 반환 프레임 누수, `Item` OOB 시프트·커서 불일치·중복 누락, `ProcClue` 영구 대기, `AutoMode` 비활성 후 팝업 자동 닫힘, 루프 SFX 채널 복원 오용, `BackLog` 동일 프레임 탭 유실/래치 고착, `ExtraPop` `kind` 가드 누락, `NotifyResume` 무한 타이머 연장, `cflUi` 릴리스 가드 순서 오류, `QTE` 틱/슬라이드/스폰 타이머/좌표 결함, `DialLock`/`RollNumberLock` 입력 결함, `Montage` `reg 74` 미숨김, `audio` 잔류 `duckRef` 복원, `GetSwitchClearChapter`/목표/변수/타이머 음수·경계·절사 결함 등 플레이·진행·데이터 무결성을 훼손하는 결함.
  - **원본 유지 (`keep-native`, `2`건)**: `S11-R2-03`(`GameEvSpSubs @0x180366` 미사용 `[form+0x144]` 0-writer 배열) 및 `S09-R2-03`(`cflTagString::CalculateLine @0x198332`/`@0x19845c` 중첩 `\x0b` → `0xff` 및 `'o'` 줄바꿈 리셋, `TAGS.nested` 고정).

---

## 승인된 행동 개선 목록 (`ROP5-B01`..`ROP5-B22` — 총 `22`개 규칙)

| ID | 대상 파일 · 원본 근거 | 조건 / 사이트 | 원본 동작 (`strict-original`) | 승인된 제품 동작 (`patched`) |
|---|---|---|---|---|
| **ROP5-B01** | [`src/packs/rop5/ui/dialogue.js`](../src/packs/rop5/ui/dialogue.js)<br>`cflTagLineString::DrawLineString @0x1979d4..@0x1979f4` / `CalculateLine @0x198314` (`S09-R1-01`) | `dialogue.invalidColorTag` (`chunk 95 blk 93052@2648` 등 비숫자 `\x07` 뒤 바이트) | `\x07` 뒤 UTF-8 선행 바이트 `0xEC`를 그대로 색상 태그 인수로 소비해 `.rodata`를 `752` B OOB 읽기하고 `'옥'`을 유실시킨다. | `\x07` 다음 바이트가 ASCII `'0'..'9'`인지 검사해 비숫자면 `\x07`만 건너뛰고 UTF-8 문자를 보존한다. |
| **ROP5-B02** | [`src/packs/rop5/core/vm.js`](../src/packs/rop5/core/vm.js)<br>`GameSwitch::GetPercentGainCollByChap @0x11ad72..@0x11adb6` / `SetSwitchCollData @0x11c5e0` (`S02-R2-01`) | `vm.percentGain`, `vm.percentGainAll` (`kind` `1..3` 및 `-1`) | `r4 = 0`에서 `kind === -1 \|\| kind === r4` 검사로 `kind = 1..3`이 항상 `0`을 반환한다(`Extra 34..36` 미해금). | `kind === -1`일 때만 `0..3`을 합산하고, `kind in 0..3`은 직접 `openPerChapter(kind, chap)`을 계산한다. |
| **ROP5-B03** | [`src/packs/rop5/render/field.js`](../src/packs/rop5/render/field.js)<br>`cGameInGameState::DrawTimer @0x151448..@0x15144e` (`S18-R2-01`) | `field.drawTimerBoundary`, `field.drawTimerDigitClamp` | `value > div` 엄격 비교로 `60000ms`가 `00:60:00`이 되고 `1000ms` 센티초 `100`이 OOB 스프라이트 `sx=190`을 참조한다. | `value >= div` 포괄 비교 및 자릿수 인덱스 `0..9` 클램프로 `01:00:00`·`00:01:00`을 정확히 그린다. |
| **ROP5-B04** | [`src/packs/rop5/core/vm-session.js`](../src/packs/rop5/core/vm-session.js)<br>`cGameScript::SetThreadFunc op184 @0x1128bc..@0x11290a` -> `EnableBlending @0x10d594` (`S04-R2-01`) | `vm.op184DurationOperand` | `u16@14` 지속 프레임 피연산자를 무시하고 파랑 채널(`0`)을 중복 전달해 `10`프레임 페이드가 1프레임 만에 스냅된다. | 디코드된 `u16@14` 지속 프레임 인자를 `bgeffect` 램프 기간으로 정상 전달한다. |
| **ROP5-B05** | [`src/packs/rop5/render/cutin.js`](../src/packs/rop5/render/cutin.js)<br>`cGameInGameEvent::DrawCutIn @0x141bd4` / `DrawCutInAttack @0x1418ec` (`S04-R2-02`) | `cutin.stepAttackSingleSpeed`, `cutin.planAttackSingleDraw` | 공격 컷인(`style === 0`)이 중복 검정 딤을 추가하고 `sprite1`/`sprite2`를 2회씩 그려 `2x` 가속으로 페이드아웃 전 절단된다. | 다른 스타일(`1..3`)과 동일하게 1회 디밍 및 `1x` 속도로 전체 페이드아웃까지 그린다. |
| **ROP5-B06** | [`src/packs/rop5/render/field.js`](../src/packs/rop5/render/field.js)<br>`cflSlmEventable::CheckCollision @0x193958` (`S05-R2-01`) | `field.touchAxisHit` | 엄격 부등호(`<`) 사용으로 `30px` 이하 소형 터치 오브젝트에 중심·경계 미스 사각지대가 생긴다. | 비어 있지 않은 타깃에 대해 포괄 겹침(`a <= r1 && b >= r0`) 판정을 사용한다. |
| **ROP5-B07** | [`src/packs/rop5/core/vm-session.js`](../src/packs/rop5/core/vm-session.js)<br>`cflScriptBase::ScriptAutoBranch @0x1d7ee0` (`S01-R2-01`) | `vm.autoBranchMissPop` | 대상 블록 로드 실패(`0`) 시 푸시된 복귀 프레임이 남아 호출자 꼬리 명령이 `op2`에서 재실행된다. | 누락된 대상 블록에서 `loadBlock`이 `0`을 반환하면 복귀 프레임을 즉시 팝한다. |
| **ROP5-B08** | [`src/packs/rop5/core/vm.js`](../src/packs/rop5/core/vm.js)<br>`Item::DeleteItemImgSet @0x11c7c8` / `RemoveSlotIdx @0x11ca7a` / `RemoveItemIdx @0x11cbfa` (`S11-R2-01`) | `vm.itemDeleteImg`, `vm.itemRemoveSlotIdx`, `vm.itemRemoveItemIdx` | 앞 슬롯을 제거하면 선택 위치가 어긋날 수 있고 연속 중복을 건너뛸 수 있다. 원본의 만석 제거는 마지막 칸을 비우고 `0x11cad6`에서 커서를 보정한다. 미보유 세트 `0xff`의 삭제는 배포 자료에서 확인되지 않았다. | `idx === 0xff` 가드, `k < 14` 시프트 및 `SLOT[14] = -1`·`clampCursor`, 앞 슬롯 제거 시 `curSlot` 감소, 중복 제거 시 인덱스 재검사를 적용한다. |
| **ROP5-B09** | [`src/packs/rop5/core/vm-session.js`](../src/packs/rop5/core/vm-session.js)<br>`GameEvSpClue::GetClue @0x17fb38` / `ProcClue @0x17fb78` (`S11-R2-02`) | `vm.procClueIdleDone` | 이미 획득된 단서 슬롯에서 `GetClue`가 `clueState = 0`을 쓰면 `ProcClue`가 상태 `0`에서 영구 대기한다. | `ProcClue`가 `clueState === 0`일 때 `true`를 반환해 단서 유휴 대기가 softlock되지 않게 한다. |
| **ROP5-B10** | [`src/packs/rop5/host/boot-play-input.js`](../src/packs/rop5/host/boot-play-input.js)<br>`cGameInGameEvent::ProcAutoMode @0x1440fc` / `SetAutoMode @0x13ee5c` (`S09-R2-01`) | `boot.setAutoModeClear`, `boot.procAutoModePopup` | Auto를 꺼도 `autoFrm`이 양수로 남고 `ProcAutoMode`가 `autoMode` 확인 없이 다음 팝업을 자동 닫는다. | `SetAutoMode(false)` 시 `autoFrm = 0`으로 초기화하고, `autoMode === true`일 때만 팝업을 자동 닫는다. |
| **ROP5-B11** | [`src/packs/rop5/host/boot.js`](../src/packs/rop5/host/boot.js)<br>`cSoundEngineController::CheckAndPlayForFirstPlay @0x10f362..@0x10f3cc` (`S16-R2-01`) | `boot.checkAndPlayForFirstPlay` | 저장된 루프 SFX 채널 `1, 2` 복원 시 `ChSetVolFx`에 `ch=0`을 하드코딩해 채널 0 볼륨을 덮어쓴다. | 각 복원된 루프 SFX의 볼륨을 자신의 채널 인덱스 `c`에 적용한다. |
| **ROP5-B12** | [`src/packs/rop5/ui/backlog.js`](../src/packs/rop5/ui/backlog.js)<br>`cGameInBackLogMenu::__InputProc_ScrollBarBody @0x13d27c` / `__InputProc_TextArea @0x13dcfc` (`S09-R2-02`) | `backlog.scrollBarSameFrame`, `backlog.scrollBarMoveUpSameFrame`, `backlog.textAreaSameFrame` | 동일 프레임 `down`/`move`/`up` 입력 시 조기 반환으로 `inp.up`이 유실되어 `thumbCaptured`가 영구 래치되거나 단타 보이스 재생이 누락된다. | 단일 틱 내에서 `down`, `move`, `up` 단계를 순차 실행한다. |
| **ROP5-B13** | [`src/packs/rop5/ui/extra-unlock-popup.js`](../src/packs/rop5/ui/extra-unlock-popup.js)<br>`cGameManager::ExtraPop_NetCB @0x10b184..@0x10b1c4` (`S12-R2-01`) | `extraPopup.uploadKindGate` | `front.kind` 검사 누락으로 일러스트/BGM 인덱스 `33..36`(`0x21..0x24`) 해금 시에도 `req 0x40` 후속 요청이 발송된다. | `idx in 0x21..0x24`와 함께 `front.kind === 1`일 때만 `req 0x40`을 스케줄링한다. |
| **ROP5-B14** | [`src/packs/rop5/core/vm-session.js`](../src/packs/rop5/core/vm-session.js), [`src/packs/rop5/ui/dialogue.js`](../src/packs/rop5/ui/dialogue.js)<br>`cGameInGameState::NotifyResume @0x1511b8 -> Add3AllEventTimer @0x151178` (`S18-R2-02`) | `dialogue.capResumeGrace`, `dialogue.capStepChoiceGrace`, `vm.timerResumeCap`, `vm.etimerResumeCap` | 일시중지 재개 시 상한 검사 없이 `+4000ms`를 계속 더해 타이머를 무제한 연장할 수 있다. | 재개 후 남은 시간이 타이머의 최초 설정 시간(initial duration)을 넘지 않도록 상한 제한한다. |
| **ROP5-B15** | [`src/packs/rop5/ui/input.js`](../src/packs/rop5/ui/input.js)<br>`cflUi::ProcessInputEvent_Touch @0x199cf0..@0x199d2a` (`S05-R2-02`) | `input.releaseVisibilityFirst` | `0x18000` 검사보다 `beenHit`을 먼저 호출해 영역 밖 릴리스 시 숨김/드래그 중 유령 이벤트가 버블링된다. | `(idWord & 0x18000) !== 0`을 먼저 평가해 누름 중 숨겨지거나 드래그 플래그가 선 컨트롤을 `'drag-end'`로 안전 종료한다. |
| **ROP5-B16** | [`src/packs/rop5/core/minigames/qte-engine.js`](../src/packs/rop5/core/minigames/qte-engine.js)<br>`QTEElement_Tab::__UpdateState_Current @0x11d40a..@0x11d444` (`S13-R2-01`) | `qte.accumulateTick`, `qte.stateTick` | 그리기 전에 같은 프레임에서 여러 번 입력을 읽으면 앞의 경과 시간이 덮일 수 있다. 현재 호스트의 프레임당 한 번 갱신 경로에서는 이 조건을 재현하지 못했다. | Draw가 소비하기 전까지 동일 프레임 내 모든 폴링의 틱을 `e.tick`에 누적 가산한다. |
| **ROP5-B17** | [`src/packs/rop5/core/minigames/qte-engine.js`](../src/packs/rop5/core/minigames/qte-engine.js)<br>`QTEElement_Slide::__UpdateState_Current @0x11d4f8..@0x11d62c` (`S13-R2-02`) | `qte.slideEval` | 이전 누름 없이 좌표 차이를 재거나 같은 프레임의 누름과 밀기를 따로 처리할 수 있다. 배포본 `op143` 78곳의 방향은 1~4로, 방향 0은 포함되지 않는다. | 명시적 `hasDown` 상태를 추적한 뒤 델타를 측정하고 `down` 직후 동일 프레임 스와이프도 평가한다. |
| **ROP5-B18** | [`src/packs/rop5/core/minigames/qte-engine.js`](../src/packs/rop5/core/minigames/qte-engine.js)<br>`ExitQTE @0x11e2ea` / `ActivateQTE_MiniRush @0x11df5c` / `cflInputSingleTouchParser @0x1b87fa` (`S13-R2-03`) | `qte.touchMovePreserveDown`, `qte.miniRushResetSpawnTimer`, `qte.exitResetSpawnTimer` | 미니 러시 재진입 때 이전 생성 시간이 남을 수 있다. 한 프레임에 누름과 이동이 들어오면 이동 좌표가 누른 위치를 덮을 수 있다. | MiniRush 활성화/종료 시 `spawnTimer`를 `0`으로 초기화하고 `TDown` 좌표를 `TMove`와 분리 보존한다. |
| **ROP5-B19** | [`src/packs/rop5/core/minigames/dial.js`](../src/packs/rop5/core/minigames/dial.js), [`roll.js`](../src/packs/rop5/core/minigames/roll.js)<br>`cMiniGame_DialLock::_cusDialProc__OnProcess @0x162d94` / `cMiniGame_RollNumberLock::__InputProcRollNumber @0x167668` (`S13-R2-04`) | `dial.deadzoneChord`, `roll.dragAccum` | DialLock은 픽셀 좌표를 단위벡터와 빼 20px 데드존이 무력화되고, RollNumberLock은 `s8`이 `\|dy\|>=128`에서 랩어라운드한다. | DialLock 데드존 현 길이를 원시 픽셀 앵커 기준으로 측정하고 RollNumberLock 누산기를 32비트 부호 정수로 유지한다. |
| **ROP5-B20** | [`src/packs/rop5/core/minigames/montage.js`](../src/packs/rop5/core/minigames/montage.js)<br>`cMiniGame_Montage::_pnlTestimonyDlg_CheckBtn__OnKeypress @0x1660d0` (`S13-R2-05`) | `montage.testimonyCheckHide` | 증언 확인으로 닫을 때 라벨 `[68, 69, 73]`만 숨기고 터치 패널 `reg 74`를 남겨 재탭 시 닫힘 애니메이션이 재시작된다. | 증언 확인 닫기 시 `[68, 69, 73]`과 함께 `reg 74`도 숨긴다. |
| **ROP5-B21** | [`src/packs/rop5/core/audio.js`](../src/packs/rop5/core/audio.js)<br>`cSoundEngineController::SetBgmOriginVol @0x10f3de` / `ChStopBgm @0x10eabc` / `EvtChangeVol @0x10effc` (`S16-R2-02`) | `audio.playBgmClearsDuck`, `audio.volBgmClearsDuck`, `audio.stopBgmClearsDuck` | 보이스 재생 중 BGM을 멈추거나 교체·음량 변경해도 잔류 `duckRef`가 남아 보이스 종료 시 이전 볼륨이 복원된다. | 명시적 BGM 정지, 교체, 볼륨·페이드 변경 시 `ducked = false` 및 `duckRef = -1`로 즉시 정리한다. |
| **ROP5-B22** (방어용) | [`src/packs/rop5/core/net.js`](../src/packs/rop5/core/net.js), [`vm-session.js`](../src/packs/rop5/core/vm-session.js), [`boot.js`](../src/packs/rop5/host/boot.js)<br>`GetBitSwitch @0x119bd8` / `op236 @0x1137ca` / `op205 @0x112c98` / `op229 @0x113334` (`S02-R2-02`) | `net.getSwitchClearChapterNegativeIdx`, `vm.op236IdxBounds`, `vm.getGoalRowBounds`, `vm.op205IndirectIndex`, `vm.op229Delta32` | 음수 `idx`가 ch7 클리어 비트에 에일리어싱되고, `op236`/`getGoalRow`가 `idx === count`·음수를 통과시키며, `op205` 간접 인덱스가 `s8@10`을 섞어 읽고, `op229`가 `\|sec\| >= 33`에서 `s16` 랩한다. | `getSwitchClearChapter(idx < 0)` `0` 반환, `0 <= idx < count` 강제, `op205` 간접 `u16@8` 디코딩, `op229` 32비트 `ms` 유지를 적용한다. |

---

## 오프라인·호스트 동작 정책 목록

| ID | 대상 파일 · 원본 근거 | 조건 | 원본 동작 | 현재 포트 정책 동작 |
|---|---|---|---|---|
| **ROP5-OFFLINE-NET** | [`src/packs/rop5/core/net.js`](../src/packs/rop5/core/net.js)<br>`GameUtilNetwork.SetNetworkCB @0x1856bc`, `StartNetwork @0x183dac`, `op119 @0x11193b`, `op121 @0x111a2d`, `op258 @0x10fd2e` | `ROP5_NETCBS` 50종 콜백, `op258` (`req 0x4c` `Present`), 또는 스크립트 저장(`save119`/`save121`) 요청 시 | 종료된 온라인 서버로 HTTP 요청을 전송하고 `Class::NetCB_*` 응답을 대기한다 | 오프라인 정책(`answerRoP5Net`, `answerRoP5ScriptSaveNet`)이 로컬에서 결정적 응답을 반환한다: `boot`/`router`는 `{ ok: true, local: true }`, `chapter`는 `{ open: true }`, `purchase`는 `stub`(`{ noop: true }`) 제외 `{ owned: true, unlimited: true }`, `consumable`은 `{ granted: true, unlimited: true }`, `shop`은 `{ open: true, local: true }`, `ad`는 `{ vacant: true }`, `social`은 빈 목록, `profile`은 `{ ok: true, guest: true }`를 반환하며 미등록 콜백은 예외로 fail-closed 차단한다. `save119`/`save121`은 로컬 체크포인트 저장 후 즉시 `{ ok: true, local: true }`를 반환한다 |
| **ROP5-OFFLINE-FORMS** | [`src/packs/rop5/ui/router.js`](../src/packs/rop5/ui/router.js)<br>[`src/packs/rop5/ui/screens.js`](../src/packs/rop5/ui/screens.js)<br>[`src/packs/rop5/ui/gameover.js`](../src/packs/rop5/ui/gameover.js)<br>`OnSpriteEnd_MainForm @0x15ff54` 분기 `3..7`, `cGameInSystemMenu::_pnlHelpBtn @0x151e48`, `StartNetwork(0x1d) @0x1424e8` | 루트 화면에서 `extra`(폼 48), `shop`(폼 62), 카카오 소셜 폼(`invitation` 63 / `friend` 64 / `boasting` 67), 시스템 메뉴 도움말 웹뷰(`_pnlHelpBtn`), 또는 게임오버 폼 59 YES 유료 재시도(`rop5-gameover-retry-charge-pending`) 진입 시 | 유료 결제·에피소드 해금, 외부 도움말 웹뷰(`ShowWebView`), 및 카카오 친구/초대/자랑하기/게임오버 재시도 과금은 라이브 서버·외부 URL 및 카카오 SDK에 의존한다 | `offlineFreshProgress`로 챕터를 개방하고, `shop`은 에피소드·소모품 보유(`offline-all-owned`), `extra`는 오프라인 추가 메뉴(`offline-extra-menu`), 카카오 소셜 폼 3종(`invitation`/`friend`/`boasting`)은 오프라인 안내 화면(`offline-social-unavailable`)을 열어 `CancelBtn`으로 `route` 화면에 안전하게 복귀한다. 시스템 메뉴 `_pnlHelpBtn`은 오프라인 웹뷰 거절(`rop5-router-online-only:webview`)로 안전하게 차단되며, 게임오버 폼 59 YES 유료 재시도(`StartNetwork(0x1d)`)는 팝업 닫기 후 `rop5-gameover-retry-charge-pending` 거절을 유지하고 NO(`giveUpScript`) 경로를 정직하게 유지한다 |
| **ROP5-VOICE-REPLAY** (이전 문서의 `ROP5-VOICE-STUB`) | [`host/boot.js`](../src/packs/rop5/host/boot.js) · `cEventTalkS::_pnlTouchVoice__OnKeypress @0x13e15c` | 대화 중 음성 버튼을 놓을 때 | ARM32 함수는 부작용 없이 0을 반환한다. | 현재 대사에 음성이 있으면 같은 대사를 유지하며 다시 재생한다. 해당 음성이 없으면 `voice-none`을 반환한다. 16편 블록 `154004`의 음성 `3479`로 확인했다. |
| **ROP5-STORAGE-IDB** | [`src/platform/adapters/storage-idb.js`](../src/platform/adapters/storage-idb.js)<br>[`src/packs/rop5/index.js`](../src/packs/rop5/index.js) | 다챕터 세이브(`roomofprey5.sfa`, `dg.<0..24>`, `b.<0..24>`)가 브라우저 `localStorage` ~5 MB 한도를 초과할 때 | Android 네이티브 파일시스템에 직접 저장 | `createIndexedDbBackedStorage`(`roomofprey5-saves` / `kv`)와 동기 인메모리 캐시 미러를 사용해 **11+ MB** 세이브를 무손실 저장하며, 첫 부팅 시 기존 `localStorage`의 `roomofprey5.*` 키를 자동 이관한다 |

---

## 2차 클린룸 감사 24개 후보 전체 판정표 (2026-11-28)

요약: [rop5-original-bug-candidates.md](rop5-original-bug-candidates.md)의 출하 도달 가능 후보 **24/24** 전수 분류 완료 — **승인 (`Approved`) 22건** (`ROP5-B01`..`ROP5-B22`) / **원본 유지 (`keep-native`) 2건** (`S11-R2-03`, `S09-R2-03`), `미결 0건`.

| # | 후보 ID | 판정 | 매핑 규칙 / 분류 사유 |
|---:|---|---|---|
| 1 | `S09-R1-01` | `Approved` | `ROP5-B01` — `DrawLineString @0x1979d4` / `CalculateLine @0x198314` 비숫자 `\x07` OOB `.rodata` 읽기 및 `'옥'` 유실 해소(1차 `keep-native`에서 재평가 승격) |
| 2 | `S02-R2-01` | `Approved` | `ROP5-B02` — `GameSwitch::GetPercentGainCollByChap @0x11ad72` `kind = 1..3` 0 반환 및 `-1` 합산 루프 교정 |
| 3 | `S18-R2-01` | `Approved` | `ROP5-B03` — `DrawTimer @0x151448` `>=` 비교 및 자릿수 `0..9` 클램프로 `00:60:00` / OOB `sx=190` 해소 |
| 4 | `S04-R2-01` | `Approved` | `ROP5-B04` — `op184` `PlayBGEffect_EnableBlending @0x1128bc` 파랑 중복 전달 대신 `u16@14` 지속 프레임 전달 |
| 5 | `S04-R2-02` | `Approved` | `ROP5-B05` — `DrawCutInAttack @0x1418ec` 중복 딤 제거 및 `1x` 단일 프레임 진행 |
| 6 | `S05-R2-01` | `Approved` | `ROP5-B06` — `cflSlmEventable::CheckCollision @0x193958` 포괄 겹침 판정으로 소형 타깃 데드존 해소 |
| 7 | `S01-R2-01` | `Approved` | `ROP5-B07` — `ScriptAutoBranch @0x1d7ee0` 블록 로드 실패 시 푸시된 복귀 프레임 팝 |
| 8 | `S11-R2-01` | `Approved` | `ROP5-B08` — `Item` `DeleteItemImgSet`/`RemoveSlotIdx`/`RemoveItemIdx` 경계·`SLOT[14]`·`curSlot`·연속 중복 교정 |
| 9 | `S11-R2-02` | `Approved` | `ROP5-B09` — `GameEvSpClue::ProcClue @0x17fb78` 이미 획득된 단서(`clueState === 0`) 영구 대기 해소 |
| 10 | `S09-R2-01` | `Approved` | `ROP5-B10` — `SetAutoMode(false)` `autoFrm = 0` 초기화 및 `ProcAutoMode` `autoMode === true` 가드 |
| 11 | `S16-R2-01` | `Approved` | `ROP5-B11` — `CheckAndPlayForFirstPlay @0x10f362` 루프 SFX 채널 `c` 볼륨 인덱스 `ch=0` 하드코딩 교정 |
| 12 | `S09-R2-02` | `Approved` | `ROP5-B12` — `cGameInBackLogMenu` 동일 프레임 `down`/`move`/`up` 순차 처리로 썸 래치·단타 보이스 탭 유실 해소 |
| 13 | `S12-R2-01` | `Approved` | `ROP5-B13` — `ExtraPop_NetCB @0x10b184` `0x21..0x24` `req 0x40` 후속 요청을 `front.kind === 1`로 제한 |
| 14 | `S18-R2-02` | `Approved` | `ROP5-B14` — `NotifyResume` / `Add3AllEventTimer` `+4000ms` 유예를 최초 타이머 지속 시간으로 상한 제한 |
| 15 | `S05-R2-02` | `Approved` | `ROP5-B15` — `cflUi::ProcessInputEvent_Touch` 릴리스 시 `0x18000` 가드를 `beenHit`보다 먼저 평가 |
| 16 | `S13-R2-01` | `Approved` | `ROP5-B16` — `QTEElement_Tab` 다중 폴링 프레임 틱 누적 및 상태 틱 누산 |
| 17 | `S13-R2-02` | `Approved` | `ROP5-B17` — `QTEElement_Slide` 명시적 `hasDown` origin 추적 및 동일 프레임 press+flick 판정 |
| 18 | `S13-R2-03` | `Approved` | `ROP5-B18` — MiniRush 활성/종료 시 `spawnTimer = 0` 초기화 및 `TMove`의 `TDown` 좌표 보존 |
| 19 | `S13-R2-04` | `Approved` | `ROP5-B19` — `DialLock` 원시 픽셀 데드존 현 계산 및 `RollNumberLock` 32비트 부호 드래그 누산 |
| 20 | `S13-R2-05` | `Approved` | `ROP5-B20` — `Montage` 증언 확인 닫기 시 터치 패널 `reg 74` 숨김 처리 |
| 21 | `S16-R2-02` | `Approved` | `ROP5-B21` — 명시적 BGM 정지/교체/볼륨 변경 시 잔류 `ducked`/`duckRef` 초기화 |
| 22 | `S02-R2-02` | `Approved` | `ROP5-B22` — `GetSwitchClearChapter(<0)`, `op236`/`getGoalRow(>=count)`, `op205` 간접 `u16@8`, `op229` `s16` 랩 교정 |
| 23 | `S11-R2-03` | `keep-native` | `GameEvSpSubs @0x180366` `[form+0x144]` 0-writer 미사용 배열(요소 `8/9` 미기록 — 원작 추궁 불변식 유지) |
| 24 | `S09-R2-03` | `keep-native` | `cflTagString::CalculateLine @0x198332`/`@0x19845c` 중첩 `\x0b` → `0xff` 및 `'o'` 줄바꿈 아웃라인 리셋(`TAGS.nested`) |

---

## 원작 패리티 확인 및 1차 문서 사실 정정 (`2026-11-28`)

- **1차 `sel === 8` vtable 엔트리 사실 정정 (`AddParamFont` → `AddParamGray`)**: 1차 문서에서 [`src/packs/rop5/render/sprite.js`](../src/packs/rop5/render/sprite.js)의 `sel === 8` 링크 변환을 `AddParamFont` 미구현 가드로 기술했으나, `_ZTV8tBLIT_FX`(vptr `0x2af078`) vtable `+0x70` 디스어셈블 재확인 결과 실제 네이티브 메서드는 **`AddParamGray @0x1b2a98`**(`gray` 0..100 그레이스케일 파라미터)로 확인되었다. 이에 따라 `sprite.js`는 `sel === 8`을 실동작 그레이스케일 변환(`fx.gray = amount`)으로 구현했으며, `sel 0..4` 표준 블렌드(`multiply`/`lighter`/`screen`/`color-dodge`/`hard-light`), `flags & 0x20` RGB `tintColor`, `alpha = 50` 등 `tBLIT_FX` 효과 체인을 완결했다.
- **플레이 루프 비-Escape 물리 키 무시 (`S21-02`)**: `HandleKeyPress @0x100fe4` → `cflUi @0x199576` 키 마스크 디스패치와 동일하게 [`src/packs/rop5/host/boot.js`](../src/packs/rop5/host/boot.js)는 플레이 중 비-Escape 물리 키 입력을 무시(`rop5-key-path-unknown`)한다.
- **인게임 메뉴 저장 버튼 가시성 (`cGameInGameMenu::s_isHideSaveBtn @0x2b6c54`)**: `.text` 역어셈블 결과 writer 0건이므로 `SaveBut` 활성 상태를 유지한다.
- **인트로 폼 44 숨김 컨트롤 & 보이스 보유 (`cGameMainMenuIntro`)**: `1_43.bin` `RBB1`/`RBB2` (`regs 102/103`) `0xc001`(bit15 숨김) 및 전 음성 보유(`voiceOwned = true`) 정책 유지.
- **0-사이트 미사용 오퍼코드 패리티**: `script000.png` `193,004`개 명령 중 출현 횟수 `0`건인 오퍼코드(`op66`, `op176`, `op178..180`, `op192`, `op193`, `op259`)는 fail-closed 경계 가드를 유지한다.

## 검증 참고

- Round-2 정책 및 전체 22규칙 회귀 스위트: [`tests/unit/rop5/rop5-round2-original-bug-fixes.test.js`](../tests/unit/rop5/rop5-round2-original-bug-fixes.test.js)
- 자산 완전성·루트·VM 오라클·네이티브 스위트: [`tests/unit/rop5/rop5-asset-completeness.test.js`](../tests/unit/rop5/rop5-asset-completeness.test.js), [`tests/unit/rop5/rop5-route-verify.test.js`](../tests/unit/rop5/rop5-route-verify.test.js), [`tools/diff-harness/pack5_vm_oracle.py`](../tools/diff-harness/pack5_vm_oracle.py)
- 전체 Pack 5 클린룸 감사 현황: [`docs/rop5-cleanroom-audit.md`](rop5-cleanroom-audit.md)
