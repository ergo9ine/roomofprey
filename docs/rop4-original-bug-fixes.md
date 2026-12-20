# 검은방 4 원본 버그 보정과 판정 기록

> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
> [패치 정책](../src/packs/rop4/core/patches/policy.js)에 동작 보정 44개와 오프라인 정책 2개가 등록되어 있다.

원본 APK에서 확인한 후보 **59건** 중 **44건을 보정**하고 **15건은 원본 동작을 유지**한다. 2·3차 감사 49건과 2026-12-19 실플레이에서 확인한 10건을 합산했다. 비교 대상은 `roomofprey4_64bit_v6.apk`의 `assets/guest/libroomofprey4.arm32`와 Android v6 호스트다.

## 런타임 정책 (RoP4PatchPolicy)

- **모듈**: [`src/packs/rop4/core/patches/policy.js`](../src/packs/rop4/core/patches/policy.js) (`createRoP4PatchPolicy`, `DEFAULT_ROP4_PATCH_POLICY`, `STRICT_ORIGINAL_ROP4_POLICY`, `getActiveRoP4PatchPolicy`, `setActiveRoP4PatchPolicy`, `ROP4_PATCH_CATALOG`, `ROP4_BEHAVIORAL_PATCH_IDS`, `ROP4_PATCH_MODES`, `parseRoP4ApprovedIds`, `applyRoP4Patch`)
- `strict-original`은 선언된 패치 규칙을 모두 끈다. `?game=4&patchMode=strict-original` 또는 `bootPack4({ patchMode: 'strict-original' })`로 선택한다.
- 기본값인 `patched`는 `ROP4-B01`부터 `ROP4-B44`까지와 `ROP4-D01`, `ROP4-D02`를 적용한다. `overrides`로 개별 규칙을 조정하고 `applyRoP4Patch`와 `onPatchFired`로 적용 여부를 추적한다.
- **후보와 규칙의 수가 다른 이유**
  - 2·3차 후보 34건을 32개 규칙으로 보정했다. `ROP4-B03`과 `ROP4-B04`가 각각 두 후보를 함께 처리한다. 4차 감사에서 10개 규칙을 추가했다.
  - 후보 표 외부의 `ROP4-B01`, `ROP4-B34`, 오프라인 동작 `ROP4-D01`과 `ROP4-D02`까지 포함해 총 46개다. 도달 불가 6건은 [클린룸 감사](rop4-cleanroom-audit.md)에 따로 기록했다.

---

## 적용 규칙 46개

| ID | 대상 파일 · 원본 근거 | 조건 / 사이트 | 원본 동작 (`strict-original`) | 승인된 제품 동작 (`patched`) |
|---|---|---|---|---|
| **ROP4-B01** | [`src/packs/rop4/core/cond.js`](../src/packs/rop4/core/cond.js)<br>`Interpreter::doEvent @0x9fdac` / `@0x9fdc4 -> @0x9ff88` | 조건 청크에 범위 밖 술어 바이트(`0x80..0xeb`) 또는 분기 그룹 `> 29` 등장 시 | 범위 밖 술어와 분기 수 `> 29`에서 `FALSE` 반환 후 중단(코퍼스 `0`건). | `ScriptDecodeError`로 fail-closed 정지해 잘못된 조건 청크의 무음 스킵을 방지한다. |
| **ROP4-D01** | [`src/packs/rop4/ui/offline-service.js`](../src/packs/rop4/ui/offline-service.js)<br>`Network_Connect @0xb8448` / `CheckConnTime @0xb8ea8` (v6 offline BS-008) | `Network_Connect` 종류 `0, 1, 2, 4, 5, 6, 20, 21` 요청 시 | 오프라인에서 응답 없이 타임아웃(`Network_Error`)으로 실패한다. | 결정적 로컬 오프라인 서비스가 종류 `0, 1, 2, 4, 5, 6, 20, 21`에 대해 원본 수신 경로로 응답한다. |
| **ROP4-D02** | [`src/packs/rop4/ui/network.js`](../src/packs/rop4/ui/network.js)<br>`Patch_Result @0xb5d40` / `BuyCollection::EpisodePatchResult @0x4bec4` | `BuyCollection` 대상 `Patch_Result(50)` 수신 시 | `Patch_Result(50)`이 `EventMgr` 쪽만 대상으로 하여 카탈로그 완료로 이어지지 않는다. | 로컬 번들 에피소드 기준 최신 상태 `50`을 원본 완료 경로 `status 0`으로 전달한다. |
| **ROP4-B02** | [`src/packs/rop4/ui/frames/option.js`](../src/packs/rop4/ui/frames/option.js)<br>`Option::UI_OnSpriteEndFrame @0xbee14..0xbee20` (`S08-R2-01`) | `inGame !== 0`, 슬라이드 아웃 `action 0xe` 닫기 시 | `ChangeFrame(3, 2)`만 호출하고 `PlayGameBgMusic()`을 호출하지 않아 방 BGM이 무음으로 남는다. | 슬라이드 아웃(`action 0xe`) 종료 시에도 `PlayGameBgMusic()`을 호출해 방 BGM을 복원한다. |
| **ROP4-B03** | [`src/packs/rop4/ui/frames/keyword.js`](../src/packs/rop4/ui/frames/keyword.js)<br>`Keyword::KW_SetKeyInfo @0xa50e4..0xa5280` (`S12-R2-01`, `S12-R3-04`) | 게임 밖(`f0a === 0`) `Keyword` ALL 탭(`3`) 및 카테고리 탭(`0..2`) | ALL 탭에서 `"00."` 1-off 번호·잠금 제목/방명을 노출하고, 카테고리 탭 `0..2`에서도 `s8 === 0` 오인덱싱으로 잠금 항목을 노출한다. | ALL 탭과 카테고리 탭 `0..2` 모두 `getSwitchKeyword`를 검사해 미해금 키워드를 `known = 0`으로 마스킹하고 `1`-기반 번호를 사용한다. |
| **ROP4-B04** | [`src/packs/rop4/ui/frames/ending-collection.js`](../src/packs/rop4/ui/frames/ending-collection.js), [`collection-detail.js`](../src/packs/rop4/ui/frames/collection-detail.js)<br>`CollectDetail::PD_SetInfo @0x53de4..0x54084` / `PostRender @0x5438c` / `ColEnd::CE_SetMissionInfo @0x5183c` (`S12-R2-02`, `S12-R3-05`) | `ColEnd` 및 `CollectDetail`(`7, 8`) 잠금 항목(`known === 0`) | 잠긴 엔딩(`ColEnd`)과 잠긴 키워드/엔딩(`CollectDetail`)의 비밀 제목 및 캐릭터/방 라인을 그대로 표시한다. | `known === 0`일 때 `ColEnd`와 `CollectDetail` 양쪽에서 제목·부제·캐릭터/방 라인을 마스킹한다. |
| **ROP4-B05** | [`src/packs/rop4/core/minigames/door-block.js`](../src/packs/rop4/core/minigames/door-block.js)<br>`MiniGame_CheckResult @0xac9f8..0xaca64` (`S13-R2-01`) | `DoorBlock`(`gameIdx 4`) 간격 인덱스 `g === 1` 검증 | `g === 1`에서 블록 종류·방향 비교를 건너뛰고 모든 조각을 통과시킨다. | `g === 1`을 포함한 모든 간격 인덱스에서 블록 종류와 방향 일치를 검증한다. |
| **ROP4-B06** | [`src/packs/rop4/core/battle.js`](../src/packs/rop4/core/battle.js), [`src/packs/rop4/render/effect-sprites.js`](../src/packs/rop4/render/effect-sprites.js)<br>`EventMgr::DrawEyePlay @0x81b18..0x81b28` (`S14-R2-01`) | `op25` 대결 카드 `match !== 0` | Y좌표에 `view.x + 0x36 + (view.w >> 1)`을 사용해 비교 카드가 세로로 이탈한다. | `match !== 0`에서도 `view.y + 0x11 + (view.h >> 1)`로 Y좌표를 계산한다. |
| **ROP4-B07** | [`src/packs/rop4/core/event-effects.js`](../src/packs/rop4/core/event-effects.js)<br>`EventMgr::PostRender @0x8a588/@0x8a700` (`S01-R2-01`) | `PostRender`에서 `pTone` 드로우 op 생성 시 | `pTone` 드로우 op의 블렌드 모드에 `S_MODE(+0x76a)`를 넘긴다. | `pTone` 드로우 op에 `P_MODE(+0x75d)`를 사용한다. |
| **ROP4-B08** | [`src/packs/rop4/core/vm.js`](../src/packs/rop4/core/vm.js)<br>`GameData::GetSwitchEvent @0x90428` (`S02-R2-01`) | `GetSwitchEvent` `id > 1299` (`sys 467/469` 등) | `gd+0x5d` 경계 검사 없이 `id > 1299`에서 `profile.endings` 인접 바이트를 읽는다. | `id > 1299` OOB 이벤트 스위치 ID를 `0`으로 클램프해 `profile.endings` 노출을 차단한다. |
| **ROP4-B09** | [`src/packs/rop4/core/cursor-frame.js`](../src/packs/rop4/core/cursor-frame.js)<br>`Cursor::DrawEffect @0x5e7a8` (`S05-R2-01`) | 커서 리플 이펙트 최대 프레임 조회 | `SP_GetMaxFrame` 조회에 `0` 대신 `CUR4.motB (+0x39)`를 전달한다. | 일관되게 방향 `0`으로 `SP_GetMaxFrame`을 조회한다. |
| **ROP4-B10** | [`src/packs/rop4/render/efont.js`](../src/packs/rop4/render/efont.js)<br>`EFont::GetNextLenEvent @0x7c1f8` (`S09-R2-01`) | 줄 측정 중 `#` 룩 이스케이프 길이 판정 | 현재 오프셋 `bytes[r5 + 1]` 대신 `bytes[start + 1]`을 읽는다. | 현재 룩 이스케이프 위치의 `bytes[r5 + 1]`을 검사한다. |
| **ROP4-B11** | [`src/packs/rop4/ui/routehost.js`](../src/packs/rop4/ui/routehost.js)<br>`EventMgr::DrawPreRouteSelect @0x82850` (`S10-R2-01`) | `op41` 루트 선택 타이틀 액션 전환 시 | `c.f21c = 0` 대신 미사용 `c.f1 = 0`을 초기화한다. | 타이틀 액션 전환 시 `c.f21c = 0`을 정확히 초기화한다. |
| **ROP4-B12** | [`src/packs/rop4/ui/frames/timeline.js`](../src/packs/rop4/ui/frames/timeline.js), [`minimap.js`](../src/packs/rop4/ui/frames/minimap.js)<br>`Timeline::PreRender @0xcc80c` / `MiniMap::PreRender @0xb4730` (`S12-R2-03`) | `Timeline`·`MiniMap` `PreRender` 감광 오버레이 | QVGA `320×240` 영역만 감광해 `400×240` 우측·하단 테두리가 남는다. | `g.width × g.height` 전체 캔버스를 감광한다. |
| **ROP4-B13** | [`src/packs/rop4/core/clock.js`](../src/packs/rop4/core/clock.js)<br>`GameData::ProcInsTimer @0x91e7c` (`S18-R2-01`) | 인스턴트 타이머(`op29`) 틱 처리 | 자체 `s.ipause (+0x1928)` 대신 챕터 타이머 `s.pause (+0x18b8)`을 확인한다. | 챕터 일시정지와 독립적으로 `s.ipause (+0x1928)`를 확인한다. |
| **ROP4-B14** | [`src/packs/rop4/core/vm.js`](../src/packs/rop4/core/vm.js)<br>`GameData::DrawTimer @0x92298..0x92370` (`S18-R2-02`) | `DrawTimer` `durSs === 0` Arm 1 만료 이벤트 3 발화 | 이벤트 3 발화 시 타이머를 끄지 않아 Arm 2 `TimerGameOver`가 이벤트 3을 이중 발화한다. | Arm 1 `durSs === 0` 발화 시 `timerOff()`를 호출해 중복 디스패치를 막는다. |
| **ROP4-B15** | [`src/packs/rop4/core/bonus.js`](../src/packs/rop4/core/bonus.js), [`collection.js`](../src/packs/rop4/core/collection.js)<br>`GameData::CheckCollectBonus @0x92cf8..0x92d9c` (`S15-R3-01`) | 미션 `0..22` 모두 달성 시 | `r5 & 0xe0` / 자동 부여 교착으로 Mission `23` 및 비트 `0x10` 팝업이 영구 미해금 상태로 남는다. | 미션 `0..22` 달성 및 Mission `23` 미설정 시 Mission `23`과 비트 `0x10`을 해금한다. |
| **ROP4-B16** | [`src/packs/rop4/ui/frames/new-load.js`](../src/packs/rop4/ui/frames/new-load.js)<br>`NewLoad::onPressedComponent / onReleasedComponent @0xb9e60..0xba0d8` (`S08-R3-01`) | 덮어쓰기 팝업 닫힘(`popup === 0`) 상태 터치 | `popup === 0`에서도 숨겨진 컴포넌트 `8..10` 터치를 수락한다. | `popup === 0` 동안 컴포넌트 `8, 9, 10` 입력을 무시한다. |
| **ROP4-B17** | [`src/packs/rop4/render/mapdraw.js`](../src/packs/rop4/render/mapdraw.js)<br>`Map::DrawMap @0xaa25c..0xaa2b4` (`S03-R3-02`) | `op91` 방 페이드 알파 계산 | 백분율 `(100 - fadePct)`를 `0..255` 바이트로 그대로 사용해 최대 `100/255`만 불투명해진다. | `0..100` 백분율을 `change255Alpha4`로 변환해 RGBA 색상을 생성한다. |
| **ROP4-B18** | [`src/packs/rop4/ui/facemachine.js`](../src/packs/rop4/ui/facemachine.js)<br>`EventMgr::SetPrintPDir @0x7e620` (`S09-R3-01`) | 히든 네임 캐릭터 방향(`dir === 100`) 설정 | `dir > 0x64` 분기로 캐릭터 `0`(`dir === 100`)이 `0`이 아닌 `100`으로 남는다. | `dir >= 100`(`dir > 0x63`)을 슬롯 `dir - 100`으로 매핑한다. |
| **ROP4-B19** | [`src/packs/rop4/ui/eventmgr.js`](../src/packs/rop4/ui/eventmgr.js)<br>`EventMgr::SetNextAlphaLine @0x8529c` (`S09-R3-02`) | 다중 행 알파 자막 마지막 줄 페이드아웃 | 마지막 줄 `cur`만 상태 `3`으로 전환하고 `0..cur-1`은 그대로 둔다. | `0..cur` 모든 줄을 상태 `3`(페이드아웃)으로 전환한다. |
| **ROP4-B20** | [`src/packs/rop4/core/textbox.js`](../src/packs/rop4/core/textbox.js)<br>`EventMgr::KeyPressedInTextBox @0x85940..0x85948` (`S09-R3-03`) | 텍스트 박스 페이지 넘김 입력 | `setCurLineLength` 뒤에 `st.cur = 0`을 실행해 `op78` 페이지 길이가 폐기된다. | `setCurLineLength(st)` 호출 전에 `st.cur = 0`을 설정한다. |
| **ROP4-B21** | [`src/packs/rop4/ui/frames/character-menu.js`](../src/packs/rop4/ui/frames/character-menu.js)<br>`CharMenu::Touch_Proc @0x50268 / onDraggedComponent @0x4fb48 / onReleasedComponent @0x508e8` (`S12-R3-01`) | `CharMenu` 터치·드래그·이름 배너 | `popupOn === 0`에서도 `Touch_Proc` 실행, `-1` 드래그 가드 누락, `comp 9` 액션을 `0`으로 리셋한다. | `popupOn`·`pressed === -1` 가드를 추가하고 `comp 9` 액션을 `charIdx`로 복원한다. |
| **ROP4-B22** | [`src/packs/rop4/ui/frames/mission.js`](../src/packs/rop4/ui/frames/mission.js)<br>`Mission::CM_DrawAchievement @0x5265c` (`S12-R3-02`) | 미션 탭별 달성률 계산 | 필터 탭(`6 / 10 / 8`)에서도 항상 `24`로 나눈다. | 현재 탭 개수 `count > 0`일 때 해당 `count`로 달성률을 계산한다. |
| **ROP4-B23** | [`src/packs/rop4/ui/frames/profile-base.js`](../src/packs/rop4/ui/frames/profile-base.js)<br>`ProfileBase::ReturnFrameLoad @0xc4164 / onDraggedComponent @0xc38b4` (`S12-R3-06`) | 인물 수첩 복귀 및 슬롯 드래그 | `f0a !== 0` 복귀 시 `setLine` 생략, `-1` 드래그 가드 누락, 드래그 시 `NEW` 배지를 `0`으로 지운다. | 인게임 `ReturnFrameLoad` 시 `setLine` 호출, `-1` 드래그 가드 및 `NEW` 배지(`action 2`) 보존을 적용한다. |
| **ROP4-B24** | [`src/packs/rop4/ui/frames/inventory.js`](../src/packs/rop4/ui/frames/inventory.js)<br>`Inventory::onReleasedComponent @0xa3594` (`S11-R3-01`) | 인벤토리 조합 버튼 릴리스 | 두 번째 아이템(`msel !== 0`) 선택 확인 없이 `Merge`를 실행한다. | 릴리스 시 `msel !== 0`일 때만 `Merge`를 호출한다. |
| **ROP4-B25** | [`src/packs/rop4/ui/frames/game-start.js`](../src/packs/rop4/ui/frames/game-start.js)<br>`GameStart::deleteAll @0x99d58..0x99ea0` (`S08-R3-02`) | `GameStart` 데이터 일괄 삭제 직후 | `deleteAll` 후 이전 키워드 상태 기반 `Extra` 행 활성 상태가 남는다. | `deleteAll` 직후 `Extra` 행 가용 상태를 즉시 갱신한다. |
| **ROP4-B26** | [`src/packs/rop4/ui/audio-host.js`](../src/packs/rop4/ui/audio-host.js), [`framehost.js`](../src/packs/rop4/ui/framehost.js)<br>`SoundMgr::SM_Resume @0xc9380..0xc93f0` (`S16-R3-01`) | BGM 음소거 상태에서 `SM_Resume` 호출 | BGM 비활성 시 조기 반환하여 SFX와 paused 플래그가 멈춘 채 남는다. | BGM 상태와 무관하게 SFX를 재개하고 paused 플래그를 해제한다. |
| **ROP4-B27** | [`src/packs/rop4/core/battle.js`](../src/packs/rop4/core/battle.js)<br>`EventMgr::DrawBattleFace @0x81718 / @0x817a4` (`S14-R3-01`) | 배틀 페이스 푸시 오프셋 `0x3a8` 갱신 | `dir 0`에 `b >= -4`, `dir 1`에 `b <= 4`의 반전 부등호를 사용해 무한 발산한다. | `dir 0`은 `b <= 4`, `dir 1`은 `b >= -4`로 클램프한다. |
| **ROP4-B28** | [`src/packs/rop4/core/minigames/block-puzzle.js`](../src/packs/rop4/core/minigames/block-puzzle.js)<br>`MiniGame_BlockPuzzleRender @0xaddb8` (`S13-R3-01`) | 남은 이동 횟수 `0` 렌더링 | `moves === 0`에서 음수 스프라이트 오프셋 `0x15 * (0 - 1) = -21`을 계산한다. | 1자리수 `moves === 0`을 숫자 `'0'` 오프셋 `0xbd`로 매핑한다. |
| **ROP4-B29** | [`src/packs/rop4/core/qte.js`](../src/packs/rop4/core/qte.js)<br>`QTE::Touch_Proc @0xc5154` (`S14-R3-02`) | QTE 터치 릴리스 처리 | 동일 프레임 press+release 또는 영역 밖 릴리스 시 `keyReleased(0x10)`가 누락된다. | 릴리스 좌표나 타이밍과 무관하게 `keyReleased(0x10)`를 항상 전달한다. |
| **ROP4-B30** | [`src/packs/rop4/core/minigames/synchro.js`](../src/packs/rop4/core/minigames/synchro.js)<br>`MiniGame_SynchroProcess @0xb031c / @0xb1f44` (`S13-R3-02`) | 싱크로 실패 점멸 및 입력 버퍼 | 매 점멸 프레임 `saveMiniGame` 중복 호출 및 목표 길이를 넘는 숫자 입력 기록. | `0x350 === 0` 가드로 실패 저장을 1회로 제한하고 입력 자릿수를 목표 길이로 제한한다. |
| **ROP4-B31** | [`src/packs/rop4/core/minigames/keypad.js`](../src/packs/rop4/core/minigames/keypad.js)<br>`MiniGame_KeyPadInputChar @0xacb98` (`S13-R3-04`) | 키패드 `TWOTEN`(모드 1) 문자 입력 | `ch <= 1`만 거부하고 `ch > 9`(`10` = `*` 등)를 통과시킨다. | `ch <= 1 || ch > 9`를 모두 거부하고 `m[0xfd] = 0xff`를 설정한다. |
| **ROP4-B32** | [`src/packs/rop4/index.js`](../src/packs/rop4/index.js), [`src/packs/rop4/ui/quicksave.js`](../src/packs/rop4/ui/quicksave.js)<br>`QuickSave::Init @0xc6070..0xc60d4` (`S15-R3-02`) | `op36` 저장 금지 방에서 퀵세이브 모드 `0` 호출 | `op36` 저장 금지에 막혀 저장되지 않는데도 `ROP4_COUNTER_SAVE`를 먼저 증가시킨다. | 모드 `0`이 `op36` 저장 금지에 차단된 경우 `ROP4_COUNTER_SAVE` 증가를 건너뛴다. |
| **ROP4-B33** | [`src/packs/rop4/core/minigames/lock.js`](../src/packs/rop4/core/minigames/lock.js), [`microscope.js`](../src/packs/rop4/core/minigames/microscope.js)<br>`MiniGame_checkTouchPoint @0xb1ddc / @0xb22d0 / @0xb22e8` (`S13-R3-05`) | 미니게임 드래그 암 플래그 `m[0x2ec]` | 복붙 오류로 `Lock` 다이얼 드래그 대신 `MicroScope` 드래그에 `m[0x2ec] = 1`을 기록한다. | `Lock` 드래그에서 `m[0x2ec] = 1`을 설정하고 `MicroScope`의 오기입을 제거한다. |
| **ROP4-B34** | [`src/packs/rop4/ui/frames/save-slot-select.js`](../src/packs/rop4/ui/frames/save-slot-select.js)<br>`SelSaveSlotFrame::onReleasedComponent @0xc8538` | `SelSaveSlotFrame` 하단 `Back`(`comp 3`) 릴리스 | 하단 `Back`(`comp 3`) 릴리스에 대응 암이 없어(`i < 4` 조기 반환) 아무 동작도 하지 않으며, 우상단 `comp 0xb`만 `ChangeFrame(3, 2)`로 나간다. | `comp 3` 릴리스도 이전 프레임으로 복귀한다(`ChangeFrame(3, 2)`, 우상단 `comp 0xb`와 동일). `strict-original`에서는 원본대로 무동작 상태를 유지한다. |
| **ROP4-B35** | [`ui/collection-facade.js`](../src/packs/rop4/ui/collection-facade.js) (S12-R4-01) | 상세 화면에서 읽은 항목을 닫고 컬렉션에 다시 진입할 때 | `CollectDetail::PD_SetInfo`가 엔딩(`0x5397c`), 프로필(`0x53f50`), 키워드(`0x53fa8`)의 2비트 값을 1에서 2로 바꾼다. 보너스를 처리하는 `CharMenu`의 `0x50180`을 거치지 않으면 `MenuFrame::SelectMenu`가 `0xac130`에서 이전 Common을 다시 읽는다. | 저장된 항목이 1일 때만 2로 바꾼다. 진행 중인 게임에서 새로 얻은 정보와 다른 저장 데이터는 건드리지 않는다. |
| **ROP4-B36** | [`core/vm.js`](../src/packs/rop4/core/vm.js) (S15-R4-01) | `op111` 직전 같은 엔딩의 상태가 이미 2인 경우 | `op111`의 `SetSwitchEndOn`(`0x87ec4`)이 `SetSwitchEnd`(`0x92f7c`)를 호출해 `0x92fa8`에서 열람 여부에 관계없이 1을 쓴다. | 읽은 엔딩의 값 2만 유지한다. 미션 5와 22, 트루 엔딩의 클리어 표시, 게임 내 저장을 그대로 처리한다. |
| **ROP4-B37** | [`core/vm.js`](../src/packs/rop4/core/vm.js) (S02-R4-01) | 69번 통로 최초 입장과 재진입 | 69번 방 C0은 646번을 검사하지만 F0의 `op112(26,2,1)`은 38번 방과 같은 538번을 쓴다. `SetSwitch`(`0x87d48`)는 이 두 바이트를 그대로 538로 해석한다. | 69번 방 F0에서 538을 켜는 명령만 646으로 보낸다. 38번의 기록과 기존 저장 형식은 유지한다. |
| **ROP4-B38** | [`core/vm.js`](../src/packs/rop4/core/vm.js) (S02-R4-02) | 98번 방 철문의 첫 조사와 재조사 | 98번 방 C12는 819번을 검사하지만 F11의 `op112(92,0,1)`은 24번 방 F16의 92번을 그대로 쓴다. `SetSwitch`(`0x87d48`)가 92번을 켠다. | 98번 방 F11에서 켜는 92번만 819번으로 보낸다. 24번 방의 기록과 철문을 여는 조건은 유지한다. |
| **ROP4-B39** | [`core/vm.js`](../src/packs/rop4/core/vm.js) (S02-R4-03) | 103번 방 금속 막대 사용 전 구멍 재조사 | 103번 방 F4는 첫 조사 후 847번을 켠다. C7의 오프셋 48과 56은 모두 `OnCondDefaultSw`(`0x88d4c`)로 848번을 읽는다. | C7의 오프셋 56만 847번을 읽게 했다. 금속 막대 사용 후의 F7과 해결 후의 F11은 유지한다. |
| **ROP4-B40** | [`core/vm.js`](../src/packs/rop4/core/vm.js) (S02-R4-04) | 113번 방 서랍 조사 | 113번 방 C12는 882번이 켜져 있으면 F14 대사를 표시한다. 첫 조사 F13에 해당 기록이 없고 다른 대본도 882번을 켜지 않는다. | 첫 조사 F13의 마지막 명령을 실행한 뒤 882번을 기록한다. F14에서 서랍의 내용만 설명한다. |
| **ROP4-B41** | [`core/vm.js`](../src/packs/rop4/core/vm.js) (S02-R4-05) | 147번 방 센서 조사 | 147번 방 C12는 1061번이 켜져 있으면 F12 대사를 표시한다. 첫 조사 F11에 해당 기록이 없고 다른 대본도 1061번을 켜지 않는다. | 첫 조사 F11의 마지막 명령을 실행한 뒤 1061번을 기록한다. F12에서 간단히 상태를 알린다. 재조사에 드는 5초와 1059번 이후의 F13은 그대로다. |
| **ROP4-B42** | [`core/vm.js`](../src/packs/rop4/core/vm.js) (S02-R4-06) | 151번 방 녹슨 상자 조사 | 151번 방 C7는 1067번이 켜져 있으면 F11 대사를 표시한다. 첫 조사 F10에 해당 기록이 없고 다른 대본도 1067번을 켜지 않는다. | 첫 조사 F10의 마지막 명령을 실행한 뒤 1067번을 기록한다. F11에서 상자 상태만 표시한다. 녹 제거와 상자를 연 뒤의 분기는 유지한다. |
| **ROP4-B43** | [`core/vm.js`](../src/packs/rop4/core/vm.js) (S02-R4-07) | 보너스 꿈 297번 방의 8·9번 문 | 조건 305가 켜진 뒤 8·9번 문에 연결된 F22·F24가 7번 문의 F20과 같다. 문 연출과 이동 방향을 7번 기준으로 처리하고 7번의 횟수를 더한다. | 해당 대본에서만 조건 305가 꺼졌을 때의 F21·F23과 같은 문, 방향, 횟수를 적용한다. 296번 방으로 가는 전환은 유지한다. |
| **ROP4-B44** | [`host/storage-bridge.js`](../src/packs/rop4/host/storage-bridge.js) (S15-R4-02) | 모드 0·1의 저장소 쓰기가 거절된 뒤 다시 저장하는 경우 | 원본은 `QuickSave::Init`에서 저장을 시도하기 전에 횟수를 늘리고 50회이면 미션 8을 연다. `ProcessSave`의 쓰기 결과에 따라 이 값을 되돌리지 않는다. | 저장 모드 0·1의 실제 쓰기가 실패하면 해당 시도에서 바뀐 횟수와 미션, 알림을 되돌린다. 성공한 50번째 저장에는 미션과 횟수를 함께 기록한다. |

### Pack 4 오프라인 네트워크 정책 상세 (`ROP4-D01`, `ROP4-D02`)

| `Network_Connect` kind | 역할 | 원본 수신 진입점 | `patched` 로컬 응답 |
|---:|---|---|---|
| `0` | 전체 랭킹 조회/제출 | `Network_Rank_onReceiveData @0xb8e20` | 브라우저 로컬 기록(`header: 0x53, result: 0`) |
| `1` | 미니게임(싱크로) 랭킹 | `Network_MiniRank_onReceiveData @0xb8d80` | 브라우저 로컬 기록(`header: 0x53, result: 0`) |
| `2` | 유료 아이템/에피소드/코스튬 구매 | `MTX_Result_CB @0xb8698` | 로컬 성공(`result: 0, error: 0`), 지급은 `SetSwitchBuyComp @0x917cc` 경유 |
| `4` | 타이틀 SMS 수신 동의 | `Network_Common_onReceiveData @0xb86dc` | 로컬 성공(`header: 2, result: 0`) |
| `5` | 에피소드 패치/버전 확인 | `Patch_Result @0xb5d40` | 최신 상태(`status: 50, alreadyLatest: true`) |
| `6` | 쿠폰 입력(Redeem) | `Network_Common_onReceiveData @0xb86dc` | 원본 무효 코드(`status: -37, reward: null`) — 임의 보상 발급 금지 |
| `20` | 타이틀 공통 접속 | `Network_Common_onReceiveData @0xb86dc` | 성공(`result: 0`) 후 kind `21` 후속 연결 |
| `21` | 타이틀 공통 후속 응답 | `Network_Common_onReceiveData @0xb86dc` | 성공(`header: 0, result: 0, text: ''`) |

옵션 화면(`Option`, 프레임 27)의 게임데이터관리(DSP, `DSPMenu`)는 오프라인 서버 연결 응답을 임의로 합성하지 않으며, 서버가 없을 때의 원본 경로를 유지한다.

---

## 원본 버그 후보 59건 전체 판정표 (2026-12-19)

[원본 후보 목록](rop4-original-bug-candidates.md)과 같은 번호로 관리한다. 보정 44건, 원본 유지 15건이다.

| # | 후보 ID | 판정 | 매핑 규칙 / 분류 사유 |
|---:|---|---|---|
| 1 | `S01-R2-01` | `Approved` | `ROP4-B07` — `EventMgr::PostRender @0x8a588/@0x8a700` `pTone` 블렌드 모드를 `S_MODE`에서 `P_MODE`로 교정 |
| 2 | `S02-R2-01` | `Approved` | `ROP4-B08` — `GameData::GetSwitchEvent @0x90428` OOB `id > 1299` 클램프(`-1` 와일드카드 스킵 유지) |
| 3 | `S03-R2-01` | `keep-native` | `Objects::DrawObjects @0xbc5bc/@0xbc674` `2*x+col0`/`2*y+col1` 뷰포트 컬링 (`maps.json` 오컬링 0건, 비파괴 기하 quirk) |
| 4 | `S05-R2-01` | `Approved` | `ROP4-B09` — `Cursor::DrawEffect @0x5e7a8` `SP_GetMaxFrame` 조회 방향을 `motB`에서 `0`으로 통일 |
| 5 | `S08-R2-01` | `Approved` | `ROP4-B02` — 메뉴 효과 ON(`opt[10]=1`) 상태에서 인게임 `Option` 닫기 시 `PlayGameBgMusic()` 복원 |
| 6 | `S08-R2-02` | `keep-native` | `NewLoad::PreRender @0xba9a0`·`Help::PreRender @0x9f658` 흑색 배경 위 QVGA `320×240` 블렌드 (픽셀 변화 0, 비파괴) |
| 7 | `S09-R2-01` | `Approved` | `ROP4-B10` — `EFont::GetNextLenEvent @0x7c1f8` `#` 룩 이스케이프를 `bytes[r5 + 1]`로 교정 |
| 8 | `S10-R2-01` | `Approved` | `ROP4-B11` — `EventMgr::DrawPreRouteSelect @0x82850` 루트 전환 시 `f1` 대신 `f21c = 0` 초기화 |
| 9 | `S10-R2-02` | `keep-native` | `EventMgr::onReleasedComponent @0x86734` `SetCurSel(sub)` 후 `GetCurSel()==-1` 검사 (`op104..107` 56곳, 1프레임 타이밍 quirk) |
| 10 | `S11-R2-01` | `keep-native` | 조합식 38개는 양방향으로 조회할 수 있다. 가방이 찼을 때 두 결과물을 내는 분해와 빈칸 없는 직접 지급에서 물건이 누락될 수 있다. |
| 11 | `S12-R2-01` | `Approved` | `ROP4-B03` — `Keyword` ALL 탭(`tab===3, f0a===0`) 잠금 키워드 `known=1`, `"00."` 번호, 스포일러 노출 차단 |
| 12 | `S12-R2-02` | `Approved` | `ROP4-B04` — `CollectDetail` 미획득(`known===0`) 키워드의 비밀 `title` 및 방명 `line` 마스킹 |
| 13 | `S12-R2-03` | `Approved` | `ROP4-B12` — `Timeline::PreRender @0xcc80c`·`MiniMap::PreRender @0xb4730` 전체 `g.width x g.height` 감광 |
| 14 | `S12-R2-04` | `keep-native` | `CollectDetail::Free @0x54910` `caller===9` `CSV_Load(7)` 호출 (JS 불변 캐시 무영향·비파괴) |
| 15 | `S13-R2-01` | `Approved` | `ROP4-B05` — `DoorBlock`(`gameIdx 4`) `MiniGame_CheckResult` `g===1` 검증 생략 해소 |
| 16 | `S13-R2-02` | `keep-native` | `MiniGame_BlockPuzzleCheckResult @0xaca7c` 9셀 단락(유효 `1..8+0` 보드 무영향) 및 `MiniGame_LockKeyProc @0xad0a4` 인게임 `#` 무시 |
| 17 | `S14-R2-01` | `Approved` | `ROP4-B06` — `EventMgr::DrawEyePlay @0x81b18` `match!==0` Y좌표를 `view.y + 0x11 + (view.h >> 1)`로 교정 |
| 18 | `S14-R2-02` | `keep-native` | `EventMgr::BattleEnd @0x898ac` (`op59` 11곳) 종료 페이드 후 즉시 `ReleaseBattle` (씬 전환 1프레임 타이밍 패리티) |
| 19 | `S15-R2-01` | `keep-native` | `QuickSave::Init @0xc60c4` 비-0 모드 저장 비잠금·`s8` 카운터·`InsertBonusItemInInventory` 만석 탈락 |
| 20 | `S18-R2-01` | `Approved` | `ROP4-B13` — `GameData::ProcInsTimer @0x91e7c` 자체 일시정지 `s.ipause (+0x1928)` 참조 교정 |
| 21 | `S18-R2-02` | `Approved` | `ROP4-B14` — `DrawTimer @0x92298..0x92370` `durSs === 0` Arm 1 발화 시 `timerOff()`로 이벤트 3 이중 디스패치 차단 |
| 22 | `S01-R3-01` | `keep-native` | `EventMgr::ProcEvt` `procSChange @0x7e270` `P_STEP` vs `S_STEP` 교차 참조 (`S01-R2-01`에서 분리) |
| 23 | `S03-R3-01` | `keep-native` | `Camera`/`GrpMgr` 고정소수점 줌/스케일 정수 절사 오차 (픽셀 패리티 보존) |
| 24 | `S03-R3-02` | `Approved` | `ROP4-B17` — `Map::DrawMap @0xaa25c` `op91` 페이드 알파 `0..100` 백분율을 `change255Alpha4`로 변환 |
| 25 | `S08-R3-01` | `Approved` | `ROP4-B16` — `NewLoad` `popup === 0` 상태에서 숨겨진 덮어쓰기 팝업 컴포넌트 `8..10` 입력 차단 |
| 26 | `S08-R3-02` | `Approved` | `ROP4-B25` — `GameStart::deleteAll @0x99d58..0x99ea0` 실행 직후 `Extra` 행 가용 상태 즉시 갱신 |
| 27 | `S09-R3-01` | `Approved` | `ROP4-B18` — `EventMgr::SetPrintPDir @0x7e620` 히든 네임 `dir >= 100`(`dir > 0x63`) 매핑 교정 |
| 28 | `S09-R3-02` | `Approved` | `ROP4-B19` — `EventMgr::SetNextAlphaLine @0x8529c` 다중 행 자막 `0..cur` 전체 상태 `3` 페이드아웃 |
| 29 | `S09-R3-03` | `Approved` | `ROP4-B20` — `EventMgr::KeyPressedInTextBox @0x85940` `setCurLineLength` 전 `st.cur = 0` 초기화 순서 교정 |
| 30 | `S11-R3-01` | `Approved` | `ROP4-B24` — `Inventory::onReleasedComponent @0xa3594` `msel !== 0` 선택 시에만 `Merge` 실행 |
| 31 | `S12-R3-01` | `Approved` | `ROP4-B21` — `CharMenu` `popupOn` 터치 가드, `-1` 드래그 가드 및 `comp 9` `charIdx` 복원 |
| 32 | `S12-R3-02` | `Approved` | `ROP4-B22` — `Mission::CM_DrawAchievement @0x5265c` 탭별 미션 수 분모 적용 |
| 33 | `S12-R3-03` | `keep-native` | `CostumePageList` / `CostumePageIndividually` 경계 셀·탭 미세 포커스 quirk |
| 34 | `S12-R3-04` | `Approved` | `ROP4-B03` — `Keyword::KW_SetKeyInfo` 카테고리 탭 `0..2` (`f0a === 0`) `getSwitchKeyword` 마스킹 |
| 35 | `S12-R3-05` | `Approved` | `ROP4-B04` — `ColEnd::CE_SetMissionInfo` 및 `CollectDetail` (`caller === 8`) 미획득 엔딩 제목·부제 마스킹 |
| 36 | `S12-R3-06` | `Approved` | `ROP4-B23` — `ProfileBase` `ReturnFrameLoad` 인게임 `setLine` 갱신, `-1` 드래그 가드 및 `NEW` 배지 보존 |
| 37 | `S12-R3-07` | `keep-native` | `SelSaveSlotFrame` / `BuyCollection` 오프라인 UI 미세 포커스·토스트 타이밍 quirk |
| 38 | `S13-R3-01` | `Approved` | `ROP4-B28` — `MiniGame_BlockPuzzleRender @0xaddb8` `moves === 0` 음수 `sx` 대신 `'0'`(`0xbd`) 매핑 |
| 39 | `S13-R3-02` | `Approved` | `ROP4-B30` — `MiniGame_SynchroProcess @0xb031c / @0xb1f44` 실패 저장 `0x350 === 0` 가드 및 입력 길이 제한 |
| 40 | `S13-R3-03` | `keep-native` | `MiniGame` 공통 루프 프레임 카운터 선증가 1프레임 시각 quirk |
| 41 | `S13-R3-04` | `Approved` | `ROP4-B31` — `MiniGame_KeyPadInputChar @0xacb98` 모드 1 비숫자 `ch > 9` 차단 및 `m[0xfd] = 0xff` |
| 42 | `S13-R3-05` | `Approved` | `ROP4-B33` — `MiniGame_checkTouchPoint` `m[0x2ec] = 1` 쓰기를 `MicroScope`에서 `Lock` 드래그로 이전 |
| 43 | `S14-R3-01` | `Approved` | `ROP4-B27` — `EventMgr::DrawBattleFace @0x81718 / @0x817a4` 반전된 `0x3a8` 푸시 클램프 교정 |
| 44 | `S14-R3-02` | `Approved` | `ROP4-B29` — `QTE::Touch_Proc @0xc5154` 릴리스 시 `keyReleased(0x10)` 무조건 전달 |
| 45 | `S14-R3-03` | `keep-native` | `Battle` 게이지 / 대미지 틱 1프레임 연출 타이밍 quirk |
| 46 | `S15-R3-01` | `Approved` | `ROP4-B15` — `GameData::CheckCollectBonus @0x92cf8..0x92d9c` Mission `23` 및 비트 `0x10` 교착 해소 |
| 47 | `S15-R3-02` | `Approved` | `ROP4-B32` — `QuickSave::Init @0xc6070..0xc60d4` `op36` 저장 금지 시 모드 `0` 카운터 증가 생략 |
| 48 | `S16-R3-01` | `Approved` | `ROP4-B26` — `SoundMgr::SM_Resume @0xc9380..0xc93f0` BGM 음소거 시 SFX 독립 재개 |
| 49 | `S18-R3-01` | `keep-native` | `EventMgr::TickEvent` `op45` (`@0x89554..0x8959c`) `durSs > 0` `s8[gd+0x189c]` 선행 읽기 (`S18-R2-02`에서 분리) |
| 50 | `S12-R4-01` | `Approved` | `ROP4-B35` — 컬렉션 상세를 읽은 뒤 다시 열면 `new` 표시가 되살아남 |
| 51 | `S15-R4-01` | `Approved` | `ROP4-B36` — 이미 읽은 결말을 재달성하면 다시 새 엔딩으로 표시됨 |
| 52 | `S02-R4-01` | `Approved` | `ROP4-B37` — 69번 통로가 다른 방에 방문 기록을 남겨 매번 초기화됨 |
| 53 | `S02-R4-02` | `Approved` | `ROP4-B38` — 98번 방 철문이 24번 방의 조사 기록을 써서 첫 힌트를 반복함 |
| 54 | `S02-R4-03` | `Approved` | `ROP4-B39` — 103번 방 구멍을 재조사하면 첫 연출이 반복됨 |
| 55 | `S02-R4-04` | `Approved` | `ROP4-B40` — 113번 방 서랍 첫 조사 기록 누락 |
| 56 | `S02-R4-05` | `Approved` | `ROP4-B41` — 147번 방 센서 첫 조사 기록 누락 |
| 57 | `S02-R4-06` | `Approved` | `ROP4-B42` — 151번 방 녹슨 상자 첫 조사 기록 누락 |
| 58 | `S02-R4-07` | `Approved` | `ROP4-B43` — 297번 방에서 문 두 개가 다른 문으로 기록됨 |
| 59 | `S15-R4-02` | `Approved` | `ROP4-B44` — 저장 실패가 기록자 미션 횟수에 포함됨 |

---

## 검증 참고

| 4차 보정 | 기본 모드와 원본 동작 모드를 대조한 회귀 검사 |
| --- | --- |
| `ROP4-B35`·`B36` | [컬렉션 열람과 같은 엔딩 재달성](../tests/unit/rop4/rop4-read-markers.test.js) |
| `ROP4-B37`~`B42` | [여섯 방의 첫 조사와 재조사](../tests/unit/rop4/rop4-room-markers.test.js) |
| `ROP4-B43` | [297번 방에서 선택한 문과 방문 횟수](../tests/unit/rop4/rop4-bonus-door.test.js) |
| `ROP4-B44` | [저장 실패 후 횟수와 미션 해금](../tests/unit/rop4/rop4-save-count.test.js) · [브라우저 저장 공간 부족 재현](rop4-live-parity-audit.md#저장-공간이-부족할-때) |

- 정책 단위 및 통합 검증: [`tests/unit/platform/platform-tooling-p1.test.js`](../tests/unit/platform/platform-tooling-p1.test.js) (`p4-pack4-completion` 스위트) 및 [`tests/unit/rop4/`](../tests/unit/rop4/) (`rop4-round3-original-bug-fixes`, `rop4-audit-H1-vm`, `rop4-offline-service`, `rop4-page-buycollection` 통합 스위트).
- 전체 Pack 4 클린룸 감사 현황: [`docs/rop4-cleanroom-audit.md`](rop4-cleanroom-audit.md) (도달 불가 6건 및 2·3차 감사 추록 포함).
