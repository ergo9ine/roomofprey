# 팩2 클린룸 감사 현황
> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
> **Wave 4 모듈 전환 반영 (`d47a9d04c`)**: 팩 1–3 호스트는 각각 [`src/packs/rop1/index.js`](../src/packs/rop1/index.js) (`src/packs/rop1/host/` `19`모듈), [`src/packs/rop2/index.js`](../src/packs/rop2/index.js) (`src/packs/rop2/host/` `15`모듈), [`src/packs/rop3/index.js`](../src/packs/rop3/index.js) (`src/packs/rop3/host/` `16`모듈)로 모듈화되어 있으며, 구 단일 파일(`src/app.js` 등)은 `Wave 4`에서 폐지·이관되었다. 모든 `cleanroom` 후보 판정 및 `PatchPolicy` (`patched` / `strict-original`) 계약은 동일하게 유지된다.

검은방 2(팩2) 웹 포팅을 원본 APK(`roomofprey2_64bit_v6.apk`)와 대조하는 클린룸 감사의 현재 상태다. 이 문서와 [원본 버그 후보](rop2-original-bug-candidates.md)는 감사 기록에서 생성된다.

## 방법

- 근거는 APK 하나다. 게임 코드 `assets/guest/libroomofprey2.arm32`(ARM32 ELF), 데이터 `assets/data.vfs.mp3`, Android 호스트(`classes.dex`, `libmidas_bridge.so`)를 디스어셈블·에뮬레이션으로 직접 확인한다.
- 감사와 검증은 `docs/`, `tests/fixtures/`, 이전 감사 도구, git 기록을 체크아웃하지 않은 별도 복제본에서 진행한다. 코드 주석의 "원본과 같다"는 주장도 바이너리에서 다시 확인한다.
- 영역마다 감사 → 독립 검증(반박·누락 확인) → 판정 → 수정 → 독립 리뷰 → 반영 순서로 진행한다. 수정과 리뷰는 서로 다른 작업 공간에서 하고, 반영 전에 전체 테스트를 기준 커밋과 비교한다.
- 감사 라운드는 반영된 코드로 다시 반복한다. 한 라운드에서 결함이 더 나오지 않으면 끝난다.
- 원본의 버그로 보이는 동작은 원본 그대로 재현하고 코드에 `ORIGINAL-BUG <ID>`로 표시한다. 보정 여부는 사용자가 정하며, 승인된 보정은 [승인된 원본 동작 개선](rop2-original-bug-fixes.md)에 있다.
- 라운드마다 ID가 새로 매겨진다. 2차 이후 항목은 `S05-02 (2차)`처럼 표기한다.

## 영역별 결과

| 영역 | 내용 | 1차 | 2차 | 3차 | 4차 | 5차 | 6차 |
|---|---|---|---|---|---|---|---|
| S01 | 스크립트 VM: 동작 명령 | 반영됨<br>승인된 보정 1, 도달 불가 4 | 반영됨<br>다른 항목과 중복 1, 기각 1, 원본 버그 표시 1, 원본 버그 재현 1 | 반영됨<br>다른 항목과 중복 1 | 반영됨<br>원본 버그 재현 1 | 반영됨<br>원본 버그 재현 1 | 결함 없음<br>기존 보정 확인 1 (ROP2-B01), 원본 유지 확인 1 (S01-03 (2차)) |
| S02 | 스크립트 VM: 조건·이벤트·상태 뱅크 | 반영됨<br>원본 버그 재현 2, 승인된 보정 1 | 반영됨<br>다른 항목과 중복 1, 원본 버그 재현 1 | 반영됨 | 반영됨 | 반영됨<br>원본 버그 재현 4 | 결함 없음<br>기존 보정 확인 1 (ROP2-B15), 도달 불가 기각 3 |
| S03 | 방 그리기: 배경·오브젝트·스프라이트 | 반영됨<br>원본 버그 재현 1 | 반영됨<br>원본 버그 재현 1, 다른 항목과 중복 1, 원본 버그 표시 1 | 반영됨 | 결함 없음 | 반영됨 | 결함 없음<br>원본 유지 확인 3 (S03-01 (2차), S03-09, S04-04) |
| S04 | 화면·카메라 효과 | 반영됨<br>원본 버그 재현 2, 원본 버그 표시 1, 승인된 보정 1 | 반영됨<br>원본 버그 재현 1 | 결함 없음 | 코드 변경 없음<br>다른 항목과 중복 1 | 반영됨 | 결함 없음<br>원본 유지 확인 2 (S04-06, S04-V01 (2차)) |
| S05 | 월드 커서와 입력 | 반영됨<br>다른 항목과 중복 2, 승인된 보정 1, 원본 버그 표시 2 | 반영됨<br>원본 버그 재현 3, 기각 1 | 반영됨<br>원본 버그 재현 2, 원본 버그 표시 1 | 반영됨 | 반영됨 | 결함 없음<br>기존 보정 확인 1 (ROP2-B12), 원본 유지 확인 2 (S05-01 (3차), S05-04 (3차)) |
| S06 | HUD와 게임 화면 크롬 | 반영됨<br>다른 항목과 중복 3, 기각 1, 원본 버그 재현 1, 원본 버그 표시 1 | 반영됨<br>원본 버그 표시 1, 기각 1 | 코드 변경 없음<br>다른 항목과 중복 1 | 반영됨<br>원본 버그 재현 1, 기각 1, 다른 항목과 중복 2 | 리뷰 통과·반영 대기<br>원본 버그 재현 1 | 결함 없음<br>원본 유지 확인 3 (S17-04 (3차), S18-03 (4차), S18-V02) |
| S07 | 부팅·로딩·타이틀 | 반영됨<br>원본 버그 표시 3, 다른 항목과 중복 7, 원본 버그 재현 2, 승인된 보정 1 | 반영됨<br>다른 항목과 중복 7, 원본 버그 재현 1, 승인된 보정 2, 기각 2 | 반영됨<br>원본 버그 재현 2 | 반영됨<br>원본 버그 재현 4 | 코드 변경 없음<br>기각 2 | 결함 없음<br>기존 보정 확인 1 (ROP2-B15), 원본 유지 확인 2 (S07-03, S07-08) |
| S08 | 시스템 메뉴: 옵션·도움말·종료·정보 | 반영됨<br>원본 버그 재현 3, 승인된 보정 1, 다른 항목과 중복 1 | 반영됨<br>다른 항목과 중복 2, 원본 버그 표시 1, 원본 버그 재현 1 | 반영됨<br>웹 적응 3, 승인된 보정 1 | 코드 변경 없음<br>다른 항목과 중복 1 | 반영됨<br>원본 버그 재현 1 | 결함 없음<br>기존 보정 확인 2 (ROP2-B11, ROP2-B14), 원본 유지 확인 2 (S08-05 (2차), S08-28) |
| S09 | 대화·텍스트·폰트 | 반영됨<br>원본 버그 재현 4, 다른 항목과 중복 6 | 반영됨<br>다른 항목과 중복 2 | 반영됨 | 코드 변경 없음<br>다른 항목과 중복 2 | 판정 대기 | 원본 버그 표시 1 (S09-R6-02)<br>원본 유지 확인 4 (S01-V02 (2차), S10-V01 (4차), S01-01 (4차), S21-08 (4차)) |
| S10 | 선택지 | 반영됨<br>다른 항목과 중복 4, 원본 버그 표시 1, 원본 버그 재현 2 | 반영됨<br>원본 버그 재현 1, 다른 항목과 중복 1 | 반영됨<br>원본 버그 재현 2 | 반영됨<br>원본 버그 재현 4 | 판정 대기 | 원본 버그 표시 1 (S10-R6-01)<br>기존 보정 확인 1 (ROP2-B15), 원본 유지 확인 2 (S02-01 (5차), S10-04), 기각·중복 1 |
| S11 | 아이템과 인벤토리 | 반영됨<br>원본 버그 표시 3 | 반영됨<br>다른 항목과 중복 1 | 반영됨 | 코드 변경 없음<br>다른 항목과 중복 2 | 판정 대기 | 결함 없음<br>원본 유지 확인 1 (S11-04) |
| S12 | 수첩: 키워드·인물·미니맵 | 반영됨<br>원본 버그 재현 1, 다른 항목과 중복 1 | 반영됨<br>원본 버그 재현 1 | 반영됨 | 반영됨<br>원본 버그 재현 1 | 판정 대기 | 반영됨<br>신규 승인 보정 1 (S12-R6-01 -> ROP2-B16), 기존 보정 확인 2 (ROP2-B13, ROP2-B14), 원본 유지 확인 3 (S12-01, S12-02 (2차), S10-11) |
| S13 | 미니게임 A: 공통·벽 부수기·드라이어 | 반영됨<br>원본 버그 표시 4, 원본 버그 재현 2 | 반영됨<br>기각 1, 다른 항목과 중복 1, 원본 버그 재현 1 | 반영됨 | 반영됨 | 판정 대기 | 결함 없음<br>기존 보정 확인 1 (ROP2-B13), 원본 유지 확인 1 (S13-01) |
| S14 | 미니게임 B: 퍼즐·슬라이드·자물쇠 | 반영됨<br>원본 버그 표시 3, 다른 항목과 중복 4 | 반영됨<br>원본 버그 표시 1 | 반영됨<br>원본 버그 표시 1 | 코드 변경 없음<br>다른 항목과 중복 2 | 판정 대기 | 원본 버그 표시 1 (S14-R6-01)<br>기존 보정 확인 1 (ROP2-B13), 원본 유지 확인 4 (S14-01, S14-03 (3차), S14-05, S13-01) |
| S15 | 저장·불러오기·프로필 | 반영됨<br>다른 항목과 중복 3, 원본 버그 표시 1, 원본 버그 재현 1, 승인된 보정 1 | 반영됨 | 반영됨 | 코드 변경 없음<br>다른 항목과 중복 2 | 판정 대기 | 결함 없음<br>기존 보정 확인 1 (ROP2-B15), 원본 유지 확인 1 (S07-V01 (4차)) |
| S16 | 오디오와 진동 | 반영됨<br>다른 항목과 중복 3, 원본 버그 표시 4, 원본 버그 재현 2 | 반영됨<br>원본 버그 재현 3 | 반영됨 | 반영됨<br>원본 버그 재현 1 | 판정 대기 | 결함 없음<br>기존 보정 확인 1 (ROP2-B09) |
| S17 | 엔딩·게임오버·크레딧 | 반영됨<br>다른 항목과 중복 7 | 반영됨<br>원본 버그 재현 1, 원본 버그 표시 1, 승인된 보정 1 | 반영됨<br>원본 버그 재현 1 | 코드 변경 없음<br>다른 항목과 중복 3 | 판정 대기 | 결함 없음<br>원본 유지 확인 1 (S17-02 (2차)), 기각·중복 1 |
| S18 | 타이머·시계·프레임 속도 | 반영됨<br>다른 항목과 중복 7, 원본 버그 재현 5, 원본 버그 표시 1 | 반영됨<br>다른 항목과 중복 2 | 반영됨<br>다른 항목과 중복 5, 원본 버그 재현 1 | 반영됨<br>다른 항목과 중복 4, 원본 버그 재현 2 | 판정 대기 | 결함 없음<br>원본 유지 확인 1 (S18-01 (4차)), 기각·중복 2 |
| S19 | 오프닝 | 반영됨<br>다른 항목과 중복 18, 원본 버그 재현 1 | 반영됨<br>다른 항목과 중복 2 | 반영됨<br>다른 항목과 중복 1, 승인된 보정 1 | 코드 변경 없음<br>다른 항목과 중복 1 | 판정 대기 | 결함 없음 |
| S20 | 리소스와 데이터 추출 | 코드 변경 없음<br>다른 항목과 중복 2 | 코드 변경 없음<br>웹 적응 1 | 결함 없음 | 결함 없음 | 판정 대기 | 결함 없음<br>VFS 1,111건·오디오 44건 무손실 패리티 확인 |
| S21 | 호스트 수명주기와 프레임 루프 | 반영됨<br>다른 항목과 중복 11, 원본 버그 표시 2, 원본 버그 재현 1 | 반영됨<br>다른 항목과 중복 6 | 반영됨<br>다른 항목과 중복 6, 원본 버그 재현 1 | 반영됨<br>다른 항목과 중복 3, 원본 버그 재현 4 | 판정 대기 | 결함 없음<br>기존 보정 확인 1 (ROP2-B12), 기각·중복 1 |
| S22 | 화면 배치·확대·입력 좌표 | 반영됨<br>원본 버그 표시 1, 원본 버그 재현 3, 웹 적응 4 | 반영됨<br>웹 적응 1, 다른 항목과 중복 2 | 반영됨<br>다른 항목과 중복 2, 원본 버그 재현 1 | 코드 변경 없음<br>다른 항목과 중복 3 | 판정 대기 | 결함 없음<br>원본 유지 확인 3 (S22-02, S22-03, S22-05 (3차)) |
| S23 | 네트워크·온라인 기능 | 반영됨<br>원본 버그 재현 2, 원본 버그 표시 1, 승인된 보정 1 | 반영됨<br>다른 항목과 중복 3 | 반영됨<br>승인된 보정 1, 원본 버그 재현 1 | 반영됨<br>다른 항목과 중복 1, 승인된 보정 2 | 판정 대기 | 결함 없음<br>기존 보정 확인 2 (ROP2-B10, ROP2-B11), 원본 유지 확인 2 (P2-S08-11, S18-17 등) |
| S24 | 브라우저 통플레이와 견고성 | 반영됨(다른 영역 수정에 포함)<br>다른 항목과 중복 25 | 코드 변경 없음<br>다른 항목과 중복 2, 승인된 보정 2 | 코드 변경 없음<br>승인된 보정 1 | 반영됨<br>원본 버그 표시 1 | 판정 대기 | 결함 없음<br>데스크톱(1280x800)·모바일(390x844) Playwright 통플레이 및 ARM32 25-시드 차등 검증 통과 (0 오류) |

판정 항목: 원본 버그 재현·표시(원본의 버그를 그대로 따름), 승인된 보정(사용자 승인으로 원본과 다르게 둠), 웹 적응(브라우저 환경 때문에 바꿀 수밖에 없는 부분), 도달 불가(출하 데이터로는 일어나지 않음), 중복·기각(다른 항목에 포함되거나 검증에서 반박됨).

## 사용자 결정 대기

없음.

결정이 나면 같은 결정에 속한 항목을 함께 처리한다.

## 기록 위치

- 감사·검증·수정·리뷰 원본 결과와 판정: 작업 폴더 `D:/claude-work/p2-cleanroom/ledger/` (저장소 밖).
- 원본 버그 후보 전체 목록은 [rop2-original-bug-candidates.md](rop2-original-bug-candidates.md)에 있으며 현재 **153건**이다. `ROP2-B05`부터 `ROP2-B26`까지 승인 143건과 `keep-native` 10건을 합한 수이며 사전 승인 4건은 제외했다.
- 선언적 패치 정책과 후보 분류 판정표(`ROP2-B01`부터 `ROP2-B26`까지)는 [rop2-original-bug-fixes.md](rop2-original-bug-fixes.md)와 `src/packs/rop2/core/patches/policy.js`에 있다.

---

## Phase 4 자동화 ARM32 차등 검증 및 행동 종결 추록 (2026-11-25)

위 R1–R5 표는 외부 작업 폴더(`D:/claude-work/p2-cleanroom/ledger/`)에서 생성된 역사적 수동 클린룸 라운드 기록을 그대로 보존한 것이며, 외부 원장을 편집하거나 미확인 셀을 임의 기재하지 않는다. 아래는 저장소 내부에서 코드·자동화 테스트·ARM32 에뮬레이터 차등 하니스로 직접 실측 검증한 Phase 4 종결 근거다.

### 1. 선언적 패치 정책 및 126/126 `ORIGINAL-BUG` 후보 분류 완료

- **정책 엔진**: `src/packs/rop2/core/patches/policy.js` (`createRoP2PatchPolicy('patched' | 'strict-original', overrides, onPatchFired)`)가 Pack 1의 `PatchPolicy` 계약을 Pack 2에 동일 적용한다.
  - `strict-original`: ARM32 ELF(`assets/guest/libroomofprey2.arm32`) 원본 동작을 1:1 재현하며 `patchFired` 이벤트 0건.
  - `patched` (브라우저 호스트 `src/packs/rop2/index.js` 기본값): 승인된 행동 결함 보정 `ROP2-B01`..`ROP2-B15` 활성화 및 `onPatchFired` 구조화 텔레메트리 발행(`tools/diff-harness/comparator.mjs` write-set 호환).
- **126/126 후보 전수 분류 (2026-11-25 행동-전용 기준)**:
  - **승인 (`Approved`) 44건** → `ROP2-B05`..`ROP2-B15` (사전 승인 `ROP2-B01`..`ROP2-B04` 4건 별도 → 총 **15개** 정책 규칙):
    - `ROP2-B05` (`S05-03 (3차)`): 첫 프레임 `Cursor_checkObject` 선행으로 열린 문(`door >= 1`) OK 잠금 해소.
    - `ROP2-B06` (`S05-06 (2차)`): `1` 키 커서 전환 시 취소된 조사 애니메이션의 OK 래치(`+0x21`) 초기화.
    - `ROP2-B07` (`S02-03`, `S02-V01 (2차)`, `S10-02 (3차)`, `S13-V01 (2차)`, `S18-04`): 백그라운드 전환 시 `EventMgr`·배너·퀵메뉴·선택지·로더 시계 동결.
    - `ROP2-B08` (`S18-09`, `S13-06`): 미니게임 숨김 카운트다운 동결 및 팝업 복귀 시 챕터 타이머 일시정지 유지.
    - `ROP2-B09` (`S06-20`): 옵션 2번 행 효과음 OFF(`_isOnOffEff`) 게이트 적용.
    - `ROP2-B10` (`S23-02`, `S08-21`, `S09-31`, `S23-07`): NetMenu DSP state 8 소프트락 탈출(`CLR`/취소 터치/60s 타임아웃) 및 state 4/6 취소 코너 터치 보정.
    - `ROP2-B11` (`S08-01 (5차)`): NetMenu state 6 `CLR` 종료 시 수정된 옵션 `sob` 저장.
    - `ROP2-B12` (`S21-V01`, `S24-01 (4차)`, `S05-08 (2차)`, `S05-V03`): 키 래치 신뢰성(시작 `-9999`, 숨김 해제, 원샷 짧은 탭 보존, 더블클릭 해제).
    - `ROP2-B13` (`S11-V01`, `S11-19`, `S10-V01`, `S10-05 (4차)`, `S10-06 (4차)`, `S13-02`, `S14-01 (2차)`): 퀵메뉴 좌측키/슬롯 11 래핑, 빈 키워드 가드, 타이밍 라운드 완료 후 HP 가드, 퍼즐 지연 교환 선택 유지.
    - `ROP2-B14` (`S16-07`, `S16-08`, `S16-09`, `S16-12`, `S16-V01 (2차)`, `S07-13 (2차)`, `S16-02 (2차)`, `S16-01 (3차)`, `S16-02 (4차)`, `S16-01 (2차)`, `S16-11`): 정지 트랙 재요청, 최신 BGM 복원, 유령 BGM 0 차단, 고아 BGM 정지 및 활성 SFX/BGM 볼륨 일괄 동기화.
    - `ROP2-B15` (`S10-04 (3차)`, `S07-02 (3차)`, `S15-05`, `P2-S06-18`, `S06-18`, `S13-V01`, `S10-01 (2차)`): 터치 수첩 선택지 타이머 일시정지, 새 게임 `clearCount`/`listUpCharBytes` 초기화, 앱 복귀 시 사용자 FPS 유지.
  - **원본 유지 (`keep-native`) 82건**: 전역 HFont 펜 색상 상속(18건), OS 벽시계 NTP 역행(9건), JS 포트에서 이미 메모리 안전한 힙 초과 복사/빈 뱅크(2건), 비파괴 시각·애니메이션·1px 히트박스·카피·경로 기하 quirk(53건).
- **NetMenu 오프라인 정책 확정**: `ROP2-B04`(랭킹 state 2 `CLR`/취소 코너 → state 1 재시도) + `ROP2-B10`(데이터 관리 state 8 `CLR`/취소 코너/60s 타임아웃 → state 4, state 4/6 취소 코너 → `CLR`)을 [rop2-original-bug-fixes.md](rop2-original-bug-fixes.md)에 명문화하고 `tests/p4-pack2-fixes.test.js` 및 `tests/rop2-title-network.test.js`로 고정.

### 2. ARM32 차등 검증 (`tools/diff-harness/pack2_adapter.py`) & 30-루트 무결성

- **어댑터 확장**: `tools/diff-harness/pack2_adapter.py`의 `read_state()`가 8개 스위치 뱅크·가방·커서(`+0x21 okLatch`)·카메라에 더해 옵션(`_iOptionSel @0xa1854`), 오디오 상태(`_iVolumeLevel`/`_iBgIdx`/`_isOnOffBg`/`_isOnOffEff`/`_isVibrator`/`_iSceneBgmIdx`/`_iBgmIdx`/`_bBgmPlaying @0x9c309`/`_currentBgmClipIdx`/`_currentEffClipIdx`/`_iRealBg`), 키 래치(`_iKeyCode`/`_iBKeyCode`/`_isDoubleClick`), NetMenu(`_iNetMenuState`/`_iDidAgreeSmsCnt`), 플레이어·세이브 워드(`_iCurPlayerIdx`/`_iCurTeamIdx`/`_iClearCnt`/`_lPlayTime`/`_lRankTime`/`_switchListUpChar`/`_switchPassCharIdx`/`_iKeywordAccessStatus`/`_switchColl`) 및 `hide`/`show` 수명주기 액션을 노출한다.
- **실측 차등 검증 결과 (`strict-original` 모드, `libroomofprey2.arm32` 대조)**:
  - `npm run diff:pack2 -- --probe`: PASS (`vfs=1111`, `screen=240x400`, snapshot/restore < 1 ms).
  - `npm run diff:pack2 -- --seeds 20 --steps 20`: PASS (`seeds=20/20`, `diverged=0`, `maxRestore < 1 ms`).
  - **ARM32↔JS 락스텝 대조 (`tests/p4-pack2-fixes.test.js`)**: 부팅(`GameInfo_Render`) → 스플래시(`EAFrame_Render`) → 타이틀(`Title_Render`) → 메인 메뉴(`MenuFrame_Render`) → 새 게임(`StartMenu_Render` → `EventMgr_Render`) → Map 0 유휴(`GameFrame_Process`)까지 실 ARM32 게스트를 구동해, 부팅 옵션(`[1,1,1,4,0,1,0,0]`), 초기 키 래치(`0` → `-9999`), Map 0 유휴 상태의 모든 8개 스위치 뱅크(`event=[16,...]`, `char=[80,0,0]`, `keyword=[170,170,...]`, `door/situ/select=0`), `heroChar=0`, `teamIdx=0`, `clearCount=0`, BGM 1 재생(`bgmPlaying=1`, `loadedBgmIdx=1`)이 JS `RoP2GameSession`(`strict-original`)과 바이트 단위로 일치함을 확인. Map 0 유휴 스냅샷 기준 20-시드 결정론적 퍼징(`seeds=20/20`, `diverged=0`) 통과.
- **30-루트 골든 픽스처 무결성**: `npm run rop2:regen` 실행 후 `tests/fixtures/rop2-routes/ending-0..29.json` 30개 골든 루트 파일 전체 **0-byte diff** 유지 및 `tests/rop2-routes-freshness.test.js` 전체 통과.

### 3. `S06` + `S09–S24` 자동화 검증 커버리지 매핑 (저장소 내 검증 근거)

R1–R5 수동 표에서 `리뷰 통과·반영 대기`(`S06`) 및 `판정 대기`(`S09–S24`)로 남아 있던 모든 영역에 대해, 저장소 내 자동화 회귀·ARM32 락스텝·패치 정책 검증으로 행동 종결 상태를 확인한다:

| 영역 | 자동화 검증 스위트 및 Phase 4 종결 근거 |
|---|---|
| `S06` | `ROP2-B09`(`S06-20` 효과음 OFF) + `ROP2-B15`(`P2-S06-18`/`S06-18` 복귀 FPS 유지) 구현·검증 (`tests/p4-pack2-fixes.test.js`, `tests/rop2-timer-faithful.test.js`) |
| `S09` | `ROP2-B10`(`S09-31` 취소 터치) 구현·검증, HF 펜/ASCII 절단 quirk `keep-native` 분류 (`tests/p4-pack2-fixes.test.js`, `tests/rop2-secondary-surface-fixes.test.js`) |
| `S10` | `ROP2-B07`(`S10-02 (3차)`), `ROP2-B13`(`S10-V01`/`S10-05 (4차)`/`S10-06 (4차)`), `ROP2-B15`(`S10-01 (2차)`/`S10-04 (3차)`) 구현·검증 (`tests/p4-pack2-fixes.test.js`, `tests/rop2-timer-faithful.test.js`) |
| `S11` | `ROP2-B13`(`S11-V01` 퀵전달 좌측키, `S11-19` 슬롯 11 래핑) 구현·검증 + 72개 ARM32 QuickMenu/4k+ ItemMenu 골든 벡터 통과 (`tests/rop2-parity-items-menus.test.js`, `tests/p4-pack2-fixes.test.js`) |
| `S12` | 키워드/인물/미니맵 `S12-01`/`S12-02` `keep-native` 분류, 빈 키워드 `ROP2-B13` 가드 및 수첩 렌더링 회귀 통과 (`tests/rop2-parity-items-menus.test.js`, `tests/p4-pack2-fixes.test.js`) |
| `S13` | `ROP2-B07`(`S13-V01 (2차)`), `ROP2-B08`(`S13-06`), `ROP2-B13`(`S13-02`), `ROP2-B15`(`S13-V01`) 구현·검증 + 슬롯 0..9 실플레이 테스트 통과 (`tests/rop2-minigames.test.js`, `tests/rop2-timer-faithful.test.js`, `tests/p4-pack2-fixes.test.js`) |
| `S14` | `ROP2-B13`(`S14-01 (2차)` 퍼즐 지연 교환 선택 유지) 구현·검증 + Balance/Puzzle/Clock/Digi/Ana 실플레이 통과 (`tests/rop2-minigames.test.js`, `tests/p4-pack2-fixes.test.js`) |
| `S15` | `ROP2-B02`(`S15-V03` 쓰기 실패 알림) + `ROP2-B15`(`S15-05` `listUpCharBytes` 초기화) 구현·검증 + 네이티브 `at`/`ia`/`sob` 직렬화 왕복 통과 (`tests/rop2-saves.test.js`, `tests/rop2-own-save-write-failure.test.js`, `tests/p4-pack2-fixes.test.js`) |
| `S16` | `ROP2-B09`(`S06-20`) + `ROP2-B14`(11개 BGM/SFX 상태·볼륨·유령 재생 결함) 구현·검증 + 전체 코퍼스 오디오 스트림·숨김/복귀·타이틀 옵션 회귀 통과 (`tests/rop2-audio.test.js`, `tests/rop2-audio-hideshow.test.js`, `tests/rop2-s16-02-title-options-bgm.test.js`, `tests/p4-pack2-fixes.test.js`) |
| `S17` | 30/30 엔딩 골든 루트 0-byte diff + `ROP2-B02` 게임오버 컬렉션 저장 실패 처리 + 크레딧·게임오버 회귀 통과 (`tests/rop2-routes-freshness.test.js`, `tests/rop2-host-adapters.test.js`, `tests/p4-pack2-fixes.test.js`) |
| `S18` | `ROP2-B07`(`S18-04`) + `ROP2-B08`(`S18-09`) 구현·검증, 벽시계 롤백/오버듀 스프라이트 quirk `keep-native` 분류, 챕터·선택지·미니게임 타이머 패리티 스위트 전체 통과 (`tests/rop2-timer-faithful.test.js`, `tests/p4-pack2-fixes.test.js`) |
| `S19` | ARM32↔JS Map 0 오프닝 락스텝 바이트 일치 + `S19-03`/`S19-11` `keep-native` 분류 + 헤드리스 부팅/첫 방 검증 (`tests/p4-pack2-fixes.test.js`, `rop2-boot-first-room`) |
| `S20` | 1,111 VFS 레코드·44개 오디오 에셋·156개 씬 매니페스트 무결성 및 컷 콘텐츠(`public/assets2/`, 슬롯 0 `Ana`) 무손실 보존 (`tests/rop2-audio.test.js`, `npm run diff:pack2 -- --probe`) |
| `S21` | `ROP2-B12`(`S21-V01` 숨김 시 키 래치 해제) 구현·검증 + 숨김/복귀 수명주기·프레임 루프 테스트 통과 (`tests/rop2-p2l9b-original-bug-markers.test.js`, `tests/p4-pack2-fixes.test.js`) |
| `S22` | `S22-01`..`S22-11` 1px 투영/텍스처 quirk `keep-native` 분류 + `240x400` RGB565/표시 어댑터 검증 (`npm run diff:pack2 -- --probe`, 헤드리스 Chromium 스모크) |
| `S23` | `ROP2-B04`(`S23-23`) + `ROP2-B10`(`S23-02`/`S23-07`) 오프라인 정책 확정·구현 및 state 4/5/6/7/8/20/23/24 전이 회귀 통과 (`tests/rop2-s23-netmanage.test.js`, `tests/rop2-title-network.test.js`, `tests/p4-pack2-fixes.test.js`) |
| `S24` | `ROP2-B12`(`S24-01 (4차)` 짧은 탭 보존) 구현·검증 + 20-시드 ARM32 퍼징(부팅·Map 0 유휴) + 헤드리스 Chromium 실구동 스모크 통과 (`tests/rop2-s24-01-short-tap-lost.test.js`, `tests/p4-pack2-fixes.test.js`, `scripts/qa-headless.mjs`) |

---

## 6차 클린룸 감사 및 자동화 ARM32 차등 검증 추록 (2026-11-26)

6차 클린룸 감사에서는 `roomofprey2_64bit_v6.apk`(`libroomofprey2.arm32`, `data.vfs.mp3`, `classes.dex`, `libmidas_bridge.so`) 및 Unicorn ARM32 에뮬레이션(`tools/diff-harness/pack2_adapter.py`)을 기준으로 `S01`–`S24` 전 영역의 원본 동작과 `PatchPolicy` 구현 상태를 재대조했다.

### 1. 선언적 패치 정책 확장 (`ROP2-B01`..`ROP2-B16`) 및 `130/130` 후보 분류

- **정책 확장 (`src/packs/rop2/core/patches/policy.js`)**: 기존 `ROP2-B01`..`ROP2-B15`에 신규 행동 결함 보정 **`ROP2-B16`** 을 추가해 총 **16개** 정책 규칙을 제공한다.
  - **`ROP2-B16` (`S12-R6-01 (6차)`, `src/packs/rop2/ui/menu.js`, `src/packs/rop2/ui/host/collection-hub.js`)**: `CharInfoMenu_KeyPressed @0x2fb48`가 `MenuFrame_keyUpDownRow @0x61690` 뒤 `0x2fb98 -> 0x2fbdc: b #0x5a4d8 (KeywordMenu_init)`로 분기해 `_iKeyOpenCnt`와 `_keyWordMenu` 배열을 덮어써 손상시키는 원본 동작을 `strict-original`에서 재현하고, `patched` 모드에서는 `KeywordMenu_init` 호출을 건너뛰어 키워드 목록 상태를 보존한다.
- **신규 원본 유지(`keep-native`) 3건**:
  - `S09-R6-02 (6차)`: `HF_GetByteLenPrintable @0x526f0`(`HF_IsEscape @0x527b8` 선검사)와 `HF_DrawTextAnchorH2 @0x55188` Loop 2(`0x5559c..0x555e8` 폭 초과 선검사) 사이의 줄바꿈 차이. `ms/SCR_M_*` 대사 6,425건 전수 검사에서 `over3ByW: { 190: 0, 200: 0, 220: 0 }`으로 4줄 넘침이 0건인 비파괴 경계 quirk이며, `src/packs/rop2/render/textbox.js:104-112`·`281-289`가 원본 그대로 모델링한다.
  - `S10-R6-01 (6차)`: `EventMgr_drawSelect @0x3dc10..0x3dc2c`의 `0x3dc24: bls #0x3dc30` 분기로 `EventMgr_STimerOff @0x3a378`가 도달 불가 되어 25개 시간제한 선택지에서 `i/IMG_STIMER` 핸들이 누수되는 C 리소스 누수(`src/packs/rop2/render/select.js:315-316` JS 호스트에서는 phase 8 종료 시 `session.select`를 안전하게 정리).
  - `S14-R6-01 (6차)`: `MiniGame_Puzzle_drawCursor @0x65598`(`0x656ac..0x656c4`) 5번째 사각형이 `dy=0`으로 외곽 상단 테두리를 덮어쓰는 1px 비파괴 시각 quirk(`src/packs/rop2/core/minigames/puzzle.js:71-72`에 원본 좌표 유지).
- **후보·정책 1:1 패리티**: `docs/rop2-original-bug-candidates.md`(130행)와 `docs/rop2-original-bug-fixes.md`(130행: `Approved` **45건** + `keep-native` **85건**)가 `src/packs/rop2/core/patches/policy.js`와 1:1 일치하며, `tests/unit/platform/platform-tooling-p1.test.js` 및 `tests/unit/rop2/rop2-round6-cleanroom.test.js`로 검증된다.

### 2. 6차 ARM32 차등 검증, 에셋 완결성 및 `S24` 실구동 검증

- **ARM32 차등 퍼징**: `npm run diff:pack2 -- --seeds 25 --steps 30` — **PASS** (`seeds=25/25 steps=30 maxRestore=0.083ms`, `diverged=0`).
- **에셋 완결성 검증**: `node tools/asset-completeness-rop123.mjs --pack 2` (`--no-build`) — **ALL CHECKS PASSED** (`1,358` 파일 / `11,703,521` B, VFS `1,111` 레코드, 오디오 `44`건, 씬 `156`건 무손실 확인).
- **`S24` Playwright 데스크톱·모바일 통플레이**: `http://127.0.0.1:4180/?game=2` 대상 데스크톱(`1280x800`, 13개 구간 오버플로 검사)과 모바일 터치(`390x844`, `hasTouch: true`, `deviceScaleFactor: 2`, 5개 구간 오버플로 검사)에서 스플래시 → 타이틀 → 메뉴 → 옵션 → 도움말 → 랭킹 → 컬렉션 → 오프닝 → 방 커서/조사 → 퀵메뉴/수첩 → 퀵세이브/재로드 → 숨김/복귀 → 선택기 복귀 전 구간을 실행해 콘솔·페이지·HTTP·요청 오류 `0`건 및 가로 넘침 없음(`overflowX=false`)을 확인했다.

---

## 7차 클린룸 감사 및 선언적 패치 정책 통합 추록 (2026-11-27)

7차 클린룸 감사에서는 Pack 1 종결 기준(`ROP1-Bxx`)과 동일한 제품 품질·완결성 기준을 적용해 1) ARM32 바이너리 및 출하 VFS 데이터에서 **신규 원본 버그 22건(`(7차)`)** 을 추가 발굴하고, 2) 기존에 `keep-native`로 분류돼 있던 **75개** 행동·UX·시각·시계·미니게임·세이브 결함을 `Approved`로 승격해 총 **9개의 신규 정책 규칙(`ROP2-B17`..`ROP2-B25`)** 을 `src/packs/rop2/core/patches/policy.js`에 통합했다(`strict-original` 모드에서는 `0` `patchFired`로 ARM32 원본을 1:1 재현하고, 기본 `patched` 모드에서만 보정 활성화).

### 1. 정책 규칙 확장 (`ROP2-B17`..`ROP2-B25`) 및 `152/152` 후보 분포

- **전체 집계**: 총 **152건** (`130` 기존 + `22` 신규 `(7차)`) → **승인(`Approved`) 142건** (기존 45건 `ROP2-B05`..`ROP2-B16` + 승격 75건 + 신규 22건, 사전 승인 `ROP2-B01`..`ROP2-B04` 4건 포함 총 **25개** 정책 규칙) / **원본 유지(`keep-native`) 10건**.
- **신규 규칙별 매핑 (`ROP2-B17`..`ROP2-B25`)**:

| 규칙 ID | 건수 (승격 + 7차) | 핵심 보정 영역 및 포함 후보 |
|---|---|---|
| `ROP2-B17` | **11** (10 + 1) | 커서·터치 경계·충돌 센티넬·시계 1샘플·타이머 경고: `S05-01 (3차)`, `S05-04 (3차)`, `S05-04 (2차)`, `S05-V02`, `S21-10`, `S22-01`, `S02-08`, `S19-11`, `S18-13`, `S21-V03 (3차)`, **`S05-R7-01 (7차)`** |
| `ROP2-B18` | **6** (2 + 4) | 12칸 가방 만석 보호·`Recipe 27` 대칭 조합·`QuickMenu`/`ItemMenu` UI/상태 무결성: `S06-04 (2차)`, `S11-04`, **`S11-R7-01 (7차)`**, **`S11-R7-02 (7차)`**, **`S11-R7-03 (7차)`**, **`S11-R7-04 (7차)`** |
| `ROP2-B19` | **10** (6 + 4) | 세이브/로드·컬렉션 열쇠 보상·`'처음부터'` `ia` 열쇠 유지·엔딩 `showHero`/모달·저장 실패 알림: `S07-V01 (4차)`, `S17-02 (2차)`, `S17-04 (3차)`, `S17-05 (2차)`, `S21-19`, `S22-11`, **`S15-R7-01 (7차)`**, **`S15-R7-02 (7차)`**, **`S15-R7-03 (7차)`**, **`S08-R7-01 (7차)`** |
| `ROP2-B20` | **17** (13 + 4) | 메뉴/타이틀/도움말/컬렉션 UI 경계·키워드 포커스/`'9'` 단축메뉴·미니맵 `b7`·대사창 페이징/폭 계산: `S07-03`, `S07-07`, `S07-08`, `S09-06`, `S07-30`, `S23-13`, `S08-05 (2차)`, `S08-09 (2차)`, `S10-11`, `S12-01`, `S12-02 (2차)`, `S01-V02 (2차)`, `S10-V01 (4차)`, **`S12-R7-01 (7차)`**, **`S12-R7-02 (7차)`**, **`S12-R7-03 (7차)`**, **`S09-R7-01 (7차)`** |
| `ROP2-B21` | **18** (18 + 0) | `NetMenu`·`ResReQ`·`CharDscMenu` 및 메뉴 경계 전역 HF 폰트 펜(`#ffffff`) 명시 초기화: `P2-S08-11`, `S01-01 (4차)`, `S06-01 (4차)`, `S07-01 (4차)`, `S07-02 (4차)`, `S07-V01 (3차)`, `S07-V02 (4차)`, `S08-11`, `S08-28`, `S09-13`, `S09-37`, `S10-04 (4차)`, `S12-02 (4차)`, `S15-13`, `S19-03 (3차)`, `S21-06 (4차)`, `S21-08 (4차)`, `S23-02 (3차)` |
| `ROP2-B22` | **12** (9 + 3) | 카메라/화면 효과·`op18`/`op33`·`EvtSpr` 슬롯·`op62` 톤·엔딩 하늘/게임오버/스태프롤·복귀 LCD 텍스처 보존: `S03-01 (2차)`, `S03-09`, `S04-04`, `S03-V01 (2차)`, `S04-06`, `S04-09`, `S04-V01 (2차)`, `S21-09 (4차)`, `S22-05 (3차)`, **`S03-R7-01 (7차)`**, **`S04-R7-01 (7차)`**, **`S17-R7-01 (7차)`** |
| `ROP2-B23` | **10** (6 + 4) | 미니게임 짧은 탭 보존·인트로 키 잠금 해제·타이밍/아날로그/밸런스/퍼즐 조작 및 렌더 정합성: `S13-07`, `S13-08`, `S14-01`, `S14-02`, `S14-R6-01 (6차)`, `S16-10`, **`S13-R7-01 (7차)`**, **`S13-R7-02 (7차)`**, **`S13-R7-03 (7차)`**, **`S13-R7-04 (7차)`** |
| `ROP2-B24` | **11** (11 + 0) | 벽시계 역행 음수 경과 `0` 클램프·오버듀 타이머 HUD `0` 고정·저장/로드 음수 플레이타임/랭크 하한: `S01-01 (5차)`, `S02-01 (5차)`, `S02-02 (5차)`, `S02-V01 (5차)`, `S02-V02 (5차)`, `S18-01 (4차)`, `S18-03 (4차)`, `S18-04 (4차)`, `S18-07 (3차)`, `S18-18`, `S18-V02` |
| `ROP2-B25` | **2** (0 + 2) | 무음 방 수첩 닫기/옵션 `CLR` 유령 BGM 부활 방지 및 옵션 `'1'`/`'3'`/상단 탭 이탈 시 BGM 복원·SFX 정리: **`S16-R7-01 (7차)`**, **`S16-R7-02 (7차)`** |

### 2. 신규 7차 원본 버그 22건 요약

- **커서·선택지 (`S05-R7-01`, `ROP2-B17`)**: `Cursor_moveAndCheck @0x31c94`에서 문/가장자리 이탈 시 `lastDir` 뒤늦은 기록으로 반대 방향 돌진 스프라이트가 표시되던 결함(`ROP1-B14` 계통)과 `EventMgr_checkTouchSelect @0x3999c` 선택지 막대 포함 경계·비선택 4px 여백 미적용(`ROP1-B28` 계통) 수정.
- **인벤토리·조합·퀵메뉴 (`S11-R7-01`..`S11-R7-04`, `ROP2-B18`)**: 12칸 만석 시 `op31`/`op32`·분해 아이템 영구 소실/가짜 팝업/`_quick[1]=-1` 팬텀 장착(`ROP1-B30` 계통), 단독방 `QuickMenu` `전달` 진입·3번째 조합 미리보기 누락·`bagByte` 바이트 인덱싱, 장착 슬롯/`useData[1]`/스크롤 비방향키/`ItemMenu` 팝업 6탭/`transferFlag==-2`/거절 시 조기 해제 결함, 출하 데이터 누락으로 조합 불가였던 `Recipe 27`(`118+114 -> 133 블랙 리더기`) 대칭 레시피 폴백 해결.
- **저장·컬렉션·시스템 (`S15-R7-01`..`S15-R7-03`, `S08-R7-01`, `ROP2-B19`)**: 만석 시 `Collection_Proc`/`NetMenu_buySuc` 열쇠 아이템(`130..132`) 소실 및 `_switchColl` 선점·무`"at"` 신규 `"at"` 생성 방지, `'처음부터'` 시 컬렉션 열쇠 `130`/`131`/`132`와 `ia[24]` 플래그 유지와 첫 자동저장 실패 보호(`GameData_LoadGame:newgame-reset-ia` 사이트는 관찰용 텔레메트리 전용), `SaveEndSwitch` `"at"+0x1e0` `_switchShowHero` 영속화, `NewGame`/`ResReQ`/`OptMenu` 저장소 실패 반환값 검사·오류 안내(`ROP1-B10`/`ROP1-B11` 계통) 적용.
- **수첩·미니맵·텍스트 레이아웃 (`S12-R7-01`..`S12-R7-03`, `S09-R7-01`, `ROP2-B20`)**: 무`"at"` 컬렉션 허브 키워드 스토리 분류 `0/1/2` 푸터 공백(`_isGameMode == 0` 누락), `'9'` 키워드 단축메뉴 닫기/탭 차단/취소 코너 무반응, 출하 씬 `header.b7` 미니맵 오기재(갑판 `->40`, `sid 63->26`, `sid 150->28`), `EventMgr_drawText` mode 2(`op37`/`op41`) `226px` 오계산(8px 하향 치우침) 및 `HF_GetLineWidth` `start` 누락 수정.
- **연출·하늘·엔딩 (`S03-R7-01`, `S04-R7-01`, `S17-R7-01`, `ROP2-B22`)**: `EventMgr_loadEvtSpr` 2슬롯 상한으로 스튜디오 `sid 141` `op13` 3/4번 누락·`initValue` 조기 카운트 리셋, `Map_procCamera` state 18(`op62`) 종료 `step` 이중 가산(`alpha=200 -> alpha255=114`) 및 스킵 중 `color`/`target` 미저장 흑화(26곳), `op25` 하늘 `u8(370)-u8(400)=-30` 붕괴·게임오버 90% 급암전·스태프롤 하단 밴드 80% 캡 수정.
- **미니게임 (`S13-R7-01`..`S13-R7-04`, `ROP2-B23`)**: `MiniGame_KeyReleased` 짧은 탭 유실(`ROP1-B45` 계통), 인트로 팝업 비게이트 키 입력 잠김, 타이밍(`slots 4/8`) 미매핑 키(`100`) HP 차감, 아날로그 자물쇠(`slots 0/1`) 회전 중 행 전환 시 미정산 숫자 공백/회전 전이 수정.
- **오디오 (`S16-R7-01`, `S16-R7-02`, `ROP2-B25`)**: 무음 방 수첩 닫기/옵션 `CLR` 유령 BGM 부활 차단 및 옵션 `'1'`/`'3'`/상단 탭 터치 이탈 시 `SM_loadBgSoundClip` BGM 복원·`SM_ReleaseMenuSnd` 정리.

### 3. 최종 원본 유지(`keep-native`) 10건

75건 승격 후에도 원본 ARM32 계약 또는 JS 안전성으로 인해 의도적으로 유지한 10건:
1. `S01-03 (2차)` — 씬 로더 C 힙 초과 복사 (JS 포트 `scenario.js`는 파싱 문자열만 참조해 이미 안전, 비행동)
2. `S10-R6-01 (6차)` — `EventMgr_drawSelect @0x3dc24 bls` C 이미지 핸들 누수 (JS 포트 안전 정리, 비행동)
3. `S10-04` — 15초 제한시간 선택지 내림 표시 초 `0` 도달 확정 (원본 초 내림 만료 규칙)
4. `S13-01` — 타이밍 미니게임 1초 미만 정수 초 `0` 실패 판정 (원본 난이도/타이밍 규칙)
5. `S14-05` — 1초 미만 미니게임 타이머 조기 종료 (`S13-01` 동일, 원본 난이도/타이밍 규칙)
6. `S14-03 (3차)` — 밸런스 미니게임 우측 첫 빨간 픽셀 성공 허용 (플레이어 유리 원본 판정 기하)
7. `S18-17` — 오프라인 네트워크 60초 타임아웃 본체 (`ROP2-B04`/`ROP2-B10` 즉시 취소와 병행해 60s 주기 유지)
8. `S22-02` — DEX `float32` 터치 투영 반올림 1px 경계 (원본 호스트 투영 패리티)
9. `S22-03` — 그리기 오프셋 정수 절단 vs 터치 여백 float 차이 (서브픽셀 패리티)
10. `S09-R6-02 (6차)` — `HF_GetByteLenPrintable` vs `HF_DrawTextAnchorH2` Loop 2 이스케이프·폭 초과 순서 차이 (대사 6,425건 전수 검사 4줄 넘침 0건, 비파괴 1줄 경계 quirk)

---

## 2026-12-17 원본 대조와 보정 재검증

기존 후보 152건의 판정은 승인 142건, 원본 유지 10건으로 달라지지 않았다. 사전 승인 `ROP2-B01`~`ROP2-B04` 4건은 이 집계에서 제외했다. 1차 검토에서 116건이 일치했고 4건은 차이가 있었다. 추가 확인이 필요했던 32건 중 24건은 근거를 보강했고 8건에서는 차이를 확인했다.

| 검사 | 방법 | 결과 |
|---|---|---|
| 장면 | 제공된 64비트 v6 APK의 ARM32 게스트 입출력과 정적 확인 | 장면 156개와 함수 묶음 2,595개에서 명령 26,128개를 확인했고 정적 확인 범위에서 불일치 0건 |
| 조건 | 조건 묶음 1,912개 중 지점 3,426곳에 검사 입력 8,168건 적용 | `EventMgr_onConditions @0x3f1c0` 결과 불일치 0건이며 지정 입력 범위만 확인 |
| 엔딩 | 원본 엔딩 코드 85곳에 해금 목록 3종(빈 목록, 해당 엔딩만 제외, 전체 해금)과 건너뛰기 켬·끔 적용 | 비교 510회에서 불일치 0건이며 `OP15` 79곳 24종과 `OP70` 6곳 6종을 구분해 확인 |
| 가방 | 표본 244개에 복원, 저장, 유지, 삽입 적용 | 네 연산 모두 불일치 0건이며 표본 범위만 확인 |
| 엄격 모드 | 빠른 검사 9종 실행과 장면 90 해석 별도 대조 | 합계 8,324,441건에서 불일치 0건이며 장면 90 해석은 합계에 넣지 않음 |

`S15-R7-02`에서 ‘처음부터’를 선택하면 일반 아이템은 사라지고 수집 열쇠 130·131·132와 수집 비트 `ia[24]`는 남는다. 원본과 웹판의 두 모드에서 같았으며 원본의 설계 의도는 확인되지 않았다. 오프라인 상점에서 ARM64가 넘긴 값은 0이었다. ARM32 콜백은 0 또는 -9를 받으면 성공으로 처리한다. 웹판은 외부 결제를 하지 않는다. 장면 90의 53번 함수 오프셋 118에 있는 `OP15`는 엔딩 19를 기록한다. 웹판의 집계에서만 빠져 있어 표와 검사를 바로잡았다. 전체 후보와 승인 보정은 [원본 버그 후보](rop2-original-bug-candidates.md)와 [승인된 원본 동작 개선](rop2-original-bug-fixes.md)에 있다.

## 2026-12-18 엔딩16 제목 색상 보정

[P2-24](rop2-original-bug-candidates.md#p2-24)는 흰 페이드 위 흰 제목이 묻히는 문제다. 승인된 `ROP2-B26`은 기본 모드에서만 `[농락]`을 검게 그리고 `엔딩16`은 주황색으로 둔다. `strict-original`이거나 규칙을 끄면 원래 흰색이며 원본 스크립트와 저장 형식은 그대로다.
