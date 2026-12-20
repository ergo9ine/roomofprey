# 팩3 클린룸 감사 현황
> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
> **Wave 4 모듈 전환 반영 (`d47a9d04c`)**: 팩 1–3 호스트는 각각 [`src/packs/rop1/index.js`](../src/packs/rop1/index.js) (`src/packs/rop1/host/` `19`모듈), [`src/packs/rop2/index.js`](../src/packs/rop2/index.js) (`src/packs/rop2/host/` `15`모듈), [`src/packs/rop3/index.js`](../src/packs/rop3/index.js) (`src/packs/rop3/host/` `16`모듈)로 모듈화되어 있으며, 구 단일 파일(`src/app.js` 등)은 `Wave 4`에서 폐지·이관되었다. 모든 `cleanroom` 후보 판정 및 `PatchPolicy` (`patched` / `strict-original`) 계약은 동일하게 유지된다.

검은방 3(팩3) 웹 포팅을 원본 APK(`roomofprey3_64bit_v6.apk`)와 대조하는 클린룸 감사의 현재 상태다. 이 문서와 [원본 버그 후보](rop3-original-bug-candidates.md)는 감사 기록에서 생성된다.

## 2026-12-18 엔딩 전수 대조와 결함 수정

`c15cbe2d0` 기반의 분리된 환경에서 엔딩 30개를 실제 입력으로 수집했다. 원본 데이터를 다시 추출해 그림 1,653개와 음원 49개를 대조했다. 수정 전 완주 결과와 수정 후 재현 경로는 [실플레이 감사](rop3-live-parity-audit.md)에 구분해 기록했다.

### 원본 버그 3건

[후보 목록](rop3-original-bug-candidates.md)에 P3-01~03을 추가했다. 4층 보너스 조건은 미션 설명의 5분으로, 친화력은 다섯 명 중 누구나 관계도 5 이상으로, ‘철의 세례’는 원래 수집 번호를 유지하며 제목만 고쳤다. [보정표](rop3-original-bug-fixes.md)의 `ROP3-B33`~`ROP3-B35`에 해당한다. 전체 후보 108건 중 103건을 35개 규칙으로 보정하고 5건은 원본을 유지한다.

### 포팅 결함과 오프라인 정책

| 재현한 문제 | 반영한 처리 | 확인 기준 |
|---|---|---|
| 특전 29 저장 중 종료하면 프로필에만 해금 비트가 남고 이후 특전 28 저장 때 사라짐 | `ui/saves.js`에서 유효한 엔딩 30개를 대조한다. 기록에 근거해 미션 4·5·14와 연쇄 미션 19, 트루 클리어 최솟값, 달성률을 복구한다 | 프로필만 있어도 엔딩을 보존한다. 이어하기에는 세 저장 레코드가 모두 필요하다 |
| 읽기 오류 뒤 컬렉션·상점 저장으로 기존 진행을 덮어쓰거나, 보상과 가방 중 하나만 저장됨 | 읽기 실패와 빈 슬롯을 구별한다. `ui/save-storage.js`에 임시 기록을 남기고 보조 기록과 진행 기록을 쓴 다음 임시 기록을 지운다. 중단되면 다음 접근에서 복구한다 | 이어하기와 초기화가 실패하면 원래 저장을 보존하고 재시도를 안내한다. 쓰기가 거부되면 보상을 지급하거나 완료로 표시하지 않는다. 초기화 완료 후에는 과거 엔딩이 돌아오지 않는다 |
| `assets3/content.json`을 읽지 못한 채 시작해 문구·조합·엔딩 보상이 누락됨 | `resources/catalogs.js`와 `host/boot.js`에서 필수 내용을 확인하고 실패하면 재시도 화면을 표시한다 | 기존 저장을 보존한다. 재시도 후 405호 조합과 진행이 가능하다 |
| 랭킹 하나가 손상되면 다른 기록까지 유실되거나 직전 순위만 표시됨 | `ui/offline-service.js`가 게시판별로 검증하고 저장 대기 점수도 조회 결과에 합친다 | 다른 게시판과 읽을 수 없는 원본 기록을 보존한다 |
| 게임 오버 저장 알림 폭이 240으로 고정됨 | `ui/index.js`에서 완료 시점의 화면 폭을 전달한다 | 현재 240×400 화면은 동일하다. 별도 폭을 넣은 검사에서도 실제 값이 전달된다 |
| D1을 꺼도 로컬 랭킹과 열쇠 구매가 성공함 | 랭킹·설문 제출, 구매, SMS 동의, 날짜 요청에 같은 D1 설정을 적용했다 | 기본값은 로컬 응답이다. `strict-original`은 실패 화면으로 돌아간다. 두 모드 모두 외부 서버와 통신하지 않는다 |

이 표의 항목은 원본 버그 수에 포함하지 않는다. D1은 기존의 별도 플랫폼 결정이다. 원본 추출물과 저장 레코드 크기를 유지한다. 관련 회귀 검사는 `tests/unit/rop3/rop3-port-audit.test.js`에 있다.

수정 후 기존 게임 내 저장본에서 엔딩 30종을 각각 다시 획득했다. 매번 브라우저를 닫고 재실행한 뒤 이어하기로 두 기록이 일치하는지 확인했다. 장면별 입력, 비교값과 초기화 결과는 [실플레이 검증](rop3-live-parity-audit.md#수정-후-엔딩-30종-재검증)에 남겼다.

같은 변경을 적용한 분리 환경에서 팩 3 단위 검사 2,378개와 브라우저 회귀 검사 35개가 모두 통과했다. 팩 2·3 정책 검사 30개도 통과했다. 이 검사에는 각 팩의 후보 ID, 보정표 판정과 코드의 정책 목록을 대조하는 항목이 들어 있다. 엔딩 재검증은 브라우저 회귀 검사와 별도로 진행했다.

## 이전 클린룸 감사 기록

이하 건수와 규칙 범위는 각 감사 당시의 기록이다. 2026-11-28의 후보 105건, 보정 100건, 규칙 32개에는 이번에 추가한 P3-01~03이 포함되지 않는다.

## 방법

- 근거는 APK 하나다. 게임 코드 `assets/guest/libroomofprey3.arm32`(ARM32 ELF), 데이터 `assets/data.vfs.mp3`, Android 호스트(`classes.dex`, `libmidas_bridge.so`)를 디스어셈블·에뮬레이션으로 직접 확인한다.
- 감사와 검증은 `docs/`, `tests/fixtures/`, 이전 감사 도구, git 기록을 체크아웃하지 않은 별도 복제본에서 진행한다. 코드 주석의 "원본과 같다"는 주장도 바이너리에서 다시 확인한다.
- 영역마다 감사 → 독립 검증(반박·누락 확인) → 판정 → 수정 → 독립 리뷰 → 반영 순서로 진행한다. 수정과 리뷰는 서로 다른 작업 공간에서 하고, 반영 전에 전체 테스트를 기준 커밋과 비교한다.
- 감사 라운드는 반영된 코드로 다시 반복한다. 한 라운드에서 결함이 더 나오지 않으면 끝난다.
- 원본의 버그로 보이는 동작은 원본 그대로 재현하고 코드에 `ORIGINAL-BUG <ID>`로 표시한다. 보정 여부는 사용자가 정하며, 승인된 보정은 [승인된 원본 동작 개선](rop3-original-bug-fixes.md)에 있다.
- 라운드마다 ID가 새로 매겨진다. 2차 이후 항목은 `S05-02 (2차)`처럼 표기한다.

## 영역별 결과

| 영역 | 내용 | 1차 | 2차 | 3차 |
|---|---|---|---|---|
| S01 | 스크립트 VM: 동작 명령 | 반영됨<br>다른 항목과 중복 7, 원본 버그 표시 1 | 반영됨<br>원본 버그 재현 1 | 결함 없음<br>도달 불가 1 (S01-K01 TimerTimePlus), EventMgr_onFunctions @0x4ac58 패리티, 기존 보정 확인 1 (ROP3-B14) |
| S02 | 스크립트 VM: 조건·이벤트·상태 뱅크 | 반영됨<br>원본 버그 재현 1 | 반영됨<br>원본 버그 재현 2, 원본 버그 표시 1 | 결함 없음<br>EventMgr_onConditions @0x4b54c·0xFF 분기·타임라인 커서(0xbcbe0) 패리티, 기존 보정 확인 1 (ROP3-B14), 원본 유지 확인 3 |
| S03 | 방 그리기: 배경·오브젝트·스프라이트 | 반영됨<br>원본 버그 재현 1, 원본 버그 표시 1, 다른 항목과 중복 1 | 반영됨<br>다른 항목과 중복 2 | 결함 없음<br>도달 불가 1 (S03-K01 kind-1 OOB, 안전 가드 유지), DM_SetBlendingTable565 @0x3b6c4 패리티, 원본 유지 확인 2 (S03-01, S03-04) |
| S04 | 화면·카메라 효과 | 반영됨<br>다른 항목과 중복 5 | 반영됨<br>다른 항목과 중복 3 | 결함 없음<br>도달 불가 1 (S04-K01 Map_drawBgi FGI_OFF), 기각 1 (미사용 옵코드 63/65·조건 14), EventMgr_Render @0x4bfe4 패리티 |
| S05 | 월드 커서와 입력 | 반영됨<br>원본 버그 재현 2, 다른 항목과 중복 1 | 반영됨<br>원본 버그 재현 2, 다른 항목과 중복 3, 원본 버그 표시 2 | 결함 없음<br>기각 1 (넘패드 8/2 웹 적응), Cursor_*·GameFrame_KeyProc @0x50ed8 패리티, 기존 보정 확인 2 (ROP3-B13, B21), 원본 유지 확인 4 |
| S06 | HUD와 게임 화면 크롬 | 반영됨<br>원본 버그 재현 4, 다른 항목과 중복 1, 원본 버그 표시 2 | 반영됨<br>원본 버그 재현 1 | 결함 없음<br>td/T_D_IG(6존)·GameFrame_drawUIBack @0x50710 패리티, 기존 보정 확인 3 (ROP3-B04, B10, B15), 원본 유지 확인 4 |
| S07 | 부팅·로딩·타이틀 | 반영됨<br>다른 항목과 중복 8, 기각 1, 원본 버그 표시 2, 원본 버그 재현 2 | 반영됨<br>다른 항목과 중복 2, 원본 버그 재현 3 | 결함 없음<br>기각 1 (SurveyQ @0x80884 어보트 반박), MainMenu_Render @0x70c4c 패리티, 기존 보정 확인 7 (ROP3-B01..B04, B08, B20, B22) |
| S08 | 시스템 메뉴: 옵션·도움말·종료·정보 | 반영됨<br>다른 항목과 중복 2, 원본 버그 표시 2, 원본 버그 재현 1 | 반영됨<br>다른 항목과 중복 5, 원본 버그 재현 1 | 결함 없음<br>기각 1 (.bss 0xbf2e8..0xbf30e 별칭 충돌 반박), OptMainMenu_setFirst @0x53d50 패리티, 기존 보정 확인 5 (ROP3-B05, B07, B09, B18, B22) |
| S09 | 대화·텍스트·폰트 | 반영됨<br>다른 항목과 중복 5, 원본 버그 재현 3, 원본 버그 표시 1 | 반영됨<br>다른 항목과 중복 4, 원본 버그 재현 1, 보류 3, 기각 3 | 결함 없음<br>기각 1 (공용 폰트 계약 유지), HF_DrawTextAnchorH2 @0x67d78·t/CTT 패리티, 기존 보정 확인 1 (ROP3-B16), 원본 유지 확인 4 |
| S10 | 선택지 | 반영됨<br>다른 항목과 중복 6 | 반영됨<br>다른 항목과 중복 3, 보류 1, 원본 버그 표시 1, 기각 1 | 결함 없음<br>도달 불가 1 (S10-K01 STimerOff), 기각 1 (op0=0/0xff 무제한 등가 확인), EventMgr_setSelect @0x430c8 패리티, 원본 유지 확인 2 |
| S11 | 아이템과 인벤토리 | 반영됨<br>다른 항목과 중복 3 | 반영됨 | 결함 없음<br>도달 불가 1 (S11-K01 Item_removeItem 음수, 안전 가드 유지), Item_processItemMerge @0x69e7c 패리티, 기존 보정 확인 1 (ROP3-B15) |
| S12 | 수첩: 키워드·인물·타임라인·미션·컬렉션·미니맵 | 반영됨<br>다른 항목과 중복 10, 원본 버그 재현 2 | 반영됨<br>원본 버그 재현 4 | 원본 버그 표시 1 (S12-K01)<br>원작 유지 1 (S12-K01 KeywordMenu_drawBg 도달 가능), 기존 보정 확인 2 (ROP3-B08, B10), 기존 원본 유지 확인 6 (S12-06..15) |
| S13 | 미니게임 A: 공통·벽 부수기·드라이어 | 반영됨<br>원본 버그 표시 1, 다른 항목과 중복 5, 원본 버그 재현 1 | 반영됨 | 원본 버그 표시 1 (S13-K01)<br>원작 유지 1 (S13-K01 Press_Release_draw 도달 가능), 기존 보정 확인 2 (ROP3-B11, B16), 기존 원본 유지 확인 1 (S13-07) |
| S14 | 미니게임 B: 퍼즐·슬라이드·자물쇠 | 반영됨<br>다른 항목과 중복 1 | 반영됨<br>원본 버그 재현 1 | 결함 없음<br>도달 불가 1 (S14-K01 Digi 슬롯5), 기각 1 (onHandleEvent @0x84e1c 키 반복 원작 일치), 기존 보정 확인 1 (ROP3-B12) |
| S15 | 저장·불러오기·프로필 | 반영됨<br>다른 항목과 중복 4, 원본 버그 표시 2 | 반영됨<br>원본 버그 재현 3 | 결함 없음<br>kg_h(202B)·dg_u(1099B)·QuickSave_Render @0x532c8 패리티, 기존 보정 확인 5 (ROP3-B04, B06, B07, B08, B17), 원본 유지 확인 1 |
| S16 | 오디오와 진동 | 반영됨<br>다른 항목과 중복 4, 원본 버그 표시 2, 원본 버그 재현 3 | 반영됨<br>원본 버그 재현 2 | 결함 없음<br>중복 기각 1, SM_SetPlayBGM @0x8a09c·SM_Vibrator @0x8a8b8 패리티, 기존 보정 확인 3 (ROP3-B05, B09, B22), 원본 유지 확인 6 |
| S17 | 엔딩·게임오버·크레딧 | 반영됨<br>다른 항목과 중복 6, 원본 버그 표시 1 | 반영됨<br>원본 버그 재현 1 | 결함 없음<br>EventMgr_drawGameOver @0x442a8·loadStaff @0x4637c(144줄)·op95 6곳 패리티, 기존 보정 확인 2 (ROP3-B05, B17), 원본 유지 확인 1 |
| S18 | 타이머·시계·프레임 속도 | 반영됨<br>원본 버그 재현 3, 다른 항목과 중복 5, 원본 버그 표시 1 | 반영됨<br>원본 버그 재현 3 | 결함 없음<br>도달 불가 1 (S18-K01 RTimerPause, 정지 가드 유지), GameFrame_drawTimer @0x5129c 패리티, 기존 보정 확인 4 (ROP3-B01, B14, B17, B19), 원본 유지 확인 7 |
| S19 | 오프닝 | 반영됨<br>다른 항목과 중복 30 | 반영됨 | 결함 없음<br>도달 불가 1 (S19-K01 _iGradeFrame), Title_goNextState @0x3fedc·컷 부팅 분기 패리티 |
| S20 | 리소스와 데이터 추출 | 반영됨<br>다른 항목과 중복 5 | 결함 없음 | 결함 없음<br>기각 2 (봉인 manifest·font-glyphs 핀 유지), 1,712파일·15,123,785 B·1,411 VFS·49 오디오 패리티 확인 |
| S21 | 호스트 수명주기와 프레임 루프 | 반영됨<br>다른 항목과 중복 11, 기각 1, 원본 버그 표시 1 | 반영됨 | 결함 없음<br>HideNotify @0x6e5f4·ShowNotify @0x6e594·20fps 프레임 루프 패리티, 기존 보정 확인 1 (ROP3-B19) |
| S22 | 화면 배치·확대·입력 좌표 | 반영됨<br>웹 적응 3, 다른 항목과 중복 4 | 반영됨<br>원본 버그 재현 3 | 결함 없음<br>libmidas_bridge @0x1a9e34·FixedRenderGeometry 패리티, 원본 유지 확인 3 (S22-01, S22-05, S22-10) |
| S23 | 네트워크·온라인 기능 | 반영됨<br>다른 항목과 중복 7 | 반영됨 | 결함 없음<br>Network_netLibCB @0x7fa98·오프라인 서비스(ROP3-D1)·20fps 패리티, 기존 보정 확인 1 (ROP3-B18) |
| S24 | 브라우저 통플레이와 견고성 | 코드 변경 없음<br>다른 항목과 중복 21 | 코드 변경 없음<br>다른 항목과 중복 6 | 결함 없음<br>기각 1 (타이틀 map='0' 호스트 계약 유지), S01–S23 기존 보정 및 실구동 감사 범위 확인 |

판정 항목: 원본 버그 재현·표시(원본의 버그를 그대로 따름), 승인된 보정(사용자 승인으로 원본과 다르게 둠), 웹 적응(브라우저 환경 때문에 바꿀 수밖에 없는 부분), 도달 불가(출하 데이터로는 일어나지 않음), 중복·기각(다른 항목에 포함되거나 검증에서 반박됨).

## 사용자 결정 대기

없음.

결정이 나면 같은 결정에 속한 항목을 함께 처리한다.

## 기록 위치

- 감사·검증·수정·리뷰 원본 결과와 판정: 작업 폴더 `D:/claude-work/p3-cleanroom/ledger/` (저장소 밖).
- 원본 버그 후보 전체 목록: [rop3-original-bug-candidates.md](rop3-original-bug-candidates.md).
- 선언적 패치 정책 및 78개 후보 분류 판정표: [rop3-original-bug-fixes.md](rop3-original-bug-fixes.md), `src/packs/rop3/core/patches/policy.js`.

---

## Phase 4 R3 Automated ARM32 Diff & Behavioral Closure Addendum (2026-11-25)

위 R1–R2 표는 외부 작업 폴더(`D:/claude-work/p3-cleanroom/ledger/`)에서 생성된 역사적 수동 클린룸 라운드 기록을 그대로 보존한 것이며, 외부 원장을 편집하거나 미확인 셀을 임의 기재하지 않는다. 아래는 저장소 내부에서 코드·자동화 테스트·ARM32 에뮬레이터 차등 하네스로 직접 실측 검증해 2026-11-25에 마감한 Phase 4 R3 종결 근거다.

### 1. R2 `보류` 4건 (`S09` 3건, `S10` 1건) 코드 검증 마감

- **`S09` (대화·텍스트·폰트, R2 `보류 3` → 마감)**:
  - `src/packs/rop3/render/{text,textbox,font}.js`, `src/packs/rop3/core/boot.js`, `reference/kb/rop3/` 및 S09 회귀 스위트(`rop3-s09-07-input-redraw`, `rop3-s09-keyword-footer-anchor`, `rop3-s09-special-ending-control-bytes`, `rop3-s09-v01-battle-skip`, `rop3-font`, `rop3-font-atlas` 통합 스위트: `tests/unit/rop3/`)로 동작을 교차 확인했다.
  - S09 후보 5건 전수의 정책을 확정했다: 화면 밖 미니게임 팝업 화살표(`S09-15`)는 `ROP3-B16`으로 승인 보정(`x = CX + 0x58 = 208`), 특수 엔딩 CP949 바이트 소비(`S09-05 (2차)`), `HF_SetAlpha` 원시 바이트(`S09-07`), 비완성형 `a6 69`(`S09-08`), 예/아니오 외곽선 RGB(`S09-11`)는 `keep-native`로 확정했다.
  - 참고(투명 기록): 워크스페이스 내 미추적 아틀라스 `public/assets3/font-glyphs.json`은 `extractorVersion`이 없는 구 추출본이므로, 픽셀 해시 대조(`rop3-parity-{acquire,dialogue,select}`)를 실행할 때는 `rop3-glyphs-v2` 재추출본이 필요하다. 텍스트 레이아웃·래핑(`220x3`/`200x5` 9,000+ 문장)·기계 트레이스·컨트롤 바이트 로직 자체는 이상 없다.
- **`S10` (선택지, R2 `보류 1` → 마감)**:
  - `src/packs/rop3/render/selectbar.js`와 `src/packs/rop3/ui/select.js`가 `EventMgr_setSelect @0x430c8`, `drawSelectBar @0x42b54`(`HEIGHT_HAN = 11`, `Map_getShowY`), 닫기 페이드 테이블(`@0x9fd90/@0x9fd98/@0x9fda0`), `EventMgr_checkTouchSelect @0x41dc4`(10,000+ 그리드 탭), `EventMgr_drawSTimer @0x48d64`(8,000+ 타이머 벡터)를 모두 구현·검증함을 확인했다(`rop3-s10-05-choice-nav`, `rop3-s10-r2-01..13`, `rop3-parity-select` 통합 스위트: `tests/unit/rop3/`).
  - S10 후보 2건(`S10-05`, `S10-13 (2차)`) 모두 `keep-native`로 확정했다.

### 2. 선언적 패치 정책 및 76/76 원본 버그 후보 마감

- **정책 엔진**: `src/packs/rop3/core/patches/policy.js` (`createRoP3PatchPolicy('patched' | 'strict-original', overrides, onPatchFired)`)가 Pack 1/2의 `PatchPolicy` 계약을 Pack 3에 동일 적용한다.
  - `strict-original`: ARM32 ELF(`assets/guest/libroomofprey3.arm32`) 원본 동작을 1:1 재현하며 `patchFired` 이벤트 0건.
  - `patched` (브라우저 호스트 `src/packs/rop3/index.js` 기본값): **22개 승인 규칙(`ROP3-B01`..`ROP3-B22`, 후보 29건 해소)**과 오프라인 결정 `D1`(`ROP3-D1`, `src/packs/rop3/ui/offline-service.js`)을 활성화하며, `onPatchFired` 구조화 텔레메트리를 발행한다(`tools/diff-harness/comparator.mjs` write-set 호환).
- **76/76 후보 전수 판정 완료**: **29건 `Approved` (`ROP3-B01`..`ROP3-B22`) + 47건 `keep-native` = 76 / 76** — 상세 분류 근거와 전체 판정표는 [rop3-original-bug-candidates.md](rop3-original-bug-candidates.md) 및 [rop3-original-bug-fixes.md](rop3-original-bug-fixes.md)에 확정·기록되어 있으며 `tests/unit/platform/platform-tooling-p1.test.js`에서 자동 전수 검증한다.

### 3. `ROP3_HUD_DESCRIPTOR` 고정 및 계약 보존

- 순수 무임포트 리프 모듈 `src/packs/rop3/resources/hud-descriptor.js`에 `ROP3_HUD_TOUCH_ZONES`(`td/T_D_IG` page 0 6개 존, 원점 `(120, 399)`)와 `ROP3_HUD_DESCRIPTOR`(`i/MGR_GUI`, `td/T_D_IG` page 0, `rop3SkipZone`)를 분리·고정하고, `src/packs/rop3/descriptor.js`, `src/packs/rop3/index.js`, `src/game/registry.js`(`ROP3_PACK.hud = ROP3_HUD_DESCRIPTOR`)에 연결했다(Pack 3 렌더 모듈 누수 0건).
- `html[data-pack]` 생략 계약(`setDataPack: false`) 및 컷 콘텐츠(`public/assets3/`, `reference/assets/rop3/`, 미니게임 슬롯 5 `Digi`)를 100% 보존했다.

### 4. 자동 ARM32 차등 검증, 24영역(`S01–S24`) 마감 및 골든 루트 무결성

- **ARM32 차등 하네스 (`tools/diff-harness/pack3_adapter.py`, `strict-original`)**:
  - `npm run diff:pack3 -- --probe`: **PASS** (`boot=65.5ms`, `snap=0.74ms`, `restore=0.11ms`, `vfs=1411`, `screen=240x400`)
  - `npm run diff:pack3 -- --canary`: **PASS** (`restore=0.078ms`, `state1bit=true`, `px1=true`, `shrink=24->1 in 13 tries`)
  - `npm run diff:pack3 -- --seeds 25 --steps 30 --mode strict-original`: **PASS** (`seeds=25/25`, `steps=30`, `maxRestore=0.126ms`)
- **24개 영역 (`S01–S24`) 상태**: R1–R2 반영 + Phase 4 R3 `S09`/`S10` 마감 + 76/76 원본 버그 정책 확정으로 24/24 전 영역 미결정 보류 항목 **0건**.
- **골든 루트 20종 (`tests/fixtures/rop3-routes/ending-*.json`)**: `npm run rop3:regen` 실행 후 `vm-stamp.json` 갱신 및 20개 추적 골든 루트 파일 **0-byte diff** 검증 완료.

---

## 3차 클린룸 감사 추록 (2026-11-26)

### 1. 감사 범위 및 선언적 패치 정책 확인 (`ROP3-B01`..`ROP3-B22`, `78/78` 후보)

- **바이너리·하네스 기준**: `roomofprey3_64bit_v6.apk`(`assets/guest/libroomofprey3.arm32` ARM32 ELF, `classes.dex`, `libmidas_bridge.so`, `assets/data.vfs.mp3`), `reference/kb/rop3/symbols.json`, 및 ARM32 차등 어댑터 `tools/diff-harness/pack3_adapter.py` 기준으로 `S01`–`S24` 전 영역을 `patched`(`ROP3-B01`..`ROP3-B22`, `ROP3-D1`) 및 `strict-original` 양쪽 모드에서 재감사·교차 검증했다.
- **신규 행동 결함 보정(`Approved`) 0건**: 승인된 행동 결함 보정 집합 `ROP3_BEHAVIORAL_PATCH_IDS`(`src/packs/rop3/core/patches/policy.js`)는 **`ROP3-B01`..`ROP3-B22` (22개 규칙, 후보 29건)** 및 오프라인 결정 **`ROP3-D1`** 그대로 유지된다.
- **신규 도달 가능 원본 유지(`keep-native`) 2건 (`76 -> 78`)**:
  - **`S12-K01 (3차)`**: `KeywordMenu_drawBg @0x6be3c` (`@0x6c3c8..@0x6c4c0`) — `miniMapIdx == room` 강조 색상(`0xcea35d`/`0x959595`)을 계산해 `HF_SetColor`를 호출한 직후 `@0x6c474`에서 `HF_SetColor(0x353535)`로 즉시 덮어쓰고, `@0x6c48c` (`sub ip, r0, #1`)에서 마지막 1바이트를 잘라 `HF_DrawItemTextAnchorH2`로 그린다(`src/packs/rop3/render/notebook.js:976-979` 원작 재현 유지).
  - **`S13-K01 (3차)`**: `MiniGame_Press_Release_draw @0x7b6d8` (`@0x7b960..@0x7ba54`) — 슬롯 `6..9`에서 일시정지/감쇠 상태와 무관하게 매 드로우마다 `spriteFrame = drawn + 1`을 진행시키고(`@0x7b9b4..@0x7b9bc`), 게이지 배경 채우기 조건으로 `< 100` 대신 `s8(gauge) !== 100` (`cmp r3, #0x64 @0x7ba1c`)을 사용한다(`src/packs/rop3/core/minigames/native.js:770,774` 원작 재현 유지).
- **후보·정책 1:1 패리티**: [rop3-original-bug-candidates.md](rop3-original-bug-candidates.md)(78행)와 [rop3-original-bug-fixes.md](rop3-original-bug-fixes.md)(78행: `Approved` **29건** + `keep-native` **49건**)가 `src/packs/rop3/core/patches/policy.js`와 1:1 일치하며, `tests/unit/platform/platform-tooling-p1.test.js`로 자동 검증된다.

### 2. 도달 불가·휴면·무영향 원본 특성 8건 ([rop3-original-bug-candidates.md](rop3-original-bug-candidates.md) 7행 규칙 제외)

1. **`S01-K01`**: `GameFrame_TimerTimePlus @0x51d3c`가 `GameFrame_getCurRemainTime @0x50074`를 호출하고 `@0x51d40`에서 반환값(`r0:r1`)을 읽지 않은 채 덮어씀(무영향).
2. **`S03-K01`**: `Objects_drawObject @0x83be0` kind-1 경로가 범위 초과 액션 가드를 생략하나 출하 데이터에 OOB 스프라이트 `0`건(휴면; `src/packs/rop3/render/sprite.js:43-47` 안전 가드 유지).
3. **`S04-K01`**: `Map_drawBgi @0x72e38` 세로 `bgi` 리본 `firstSub`가 `MAP.FGI_OFF`(`+0x48`)를 읽으나 출하 221개 씬 중 `bgiType` 1/2 및 `fgi/` 레코드 `0`건(`src/packs/rop3/core/world.js:2080` 원작 일치 유지).
4. **`S10-K01`**: `EventMgr_drawSelect @0x49424-0x49428 -> EventMgr_STimerOff @0x429b4`(`@0x49480`)가 `@0x49414..0x49420` `bls` 분기와 `@0x491f8` 조기 반환으로 바이너리 전체에서 도달 불가.
5. **`S11-K01`**: `Item_removeItem @0x695dc`가 부호 있는 `cmp r0, #0xe; bgt`로 음수 슬롯 검사를 생략하나 음수 호출자 `0`건(휴면; `src/packs/rop3/core/items.js:148` `RangeError` 메모리 안전 가드 유지).
6. **`S14-K01`**: `MiniGame_checkTouchPoint @0x7d334 -> b #0x7d298` Digi 슬롯 5 터치 중첩이나 `public/assets3/maps.json` `op23` 35개 호출 지점 중 슬롯 5 호출자 `0`건(`src/packs/rop3/core/minigames/native.js:585-588` 및 컷 콘텐츠 보존).
7. **`S18-K01`**: `GameFrame_RTimerPause @0x4fde4..0x4fe54`가 `RTimerOff` 이후 `+0x49`(`loaded`)를 검사하지 않아 오프 상태에서도 `+0x40`이 누적되나(`dg_u+0x0B`), `loadRTimer`가 `RTimerInit(1)`로 초기화해 게임플레이 중 관측 불가(`src/packs/rop3/core/vm.js:3746,3775,3834`의 `r.loaded` 정지 가드 유지).
8. **`S19-K01`**: `Title_Render @0x40110..0x40354`가 `_iGradeTime`·`_iGradeFrame` (`0->500`)을 진행하나 참조처 `0`건이며 `_cImgEA`는 항상 `alpha=0xff`로 그려짐(`src/packs/rop3/render/title.js:254` 원작 일치 유지).

### 3. 검증 기각 항목 (`11`건) 및 봉인 계약 보존

- **ARM32·DEX 바이너리 반박 및 비결함 확인 (`5`건)**:
  - **`S04` 미사용 토큰**: 옵코드 `63`/`65` 및 조건 `14`(`DM_ProcLcdShape`)는 출하 데이터 호출 `0`건의 미사용 토큰임을 확인해 기각했다.
  - **`S07` `SurveyQ_drawQuestRect @0x80884` 데이터 어보트 가설**: ARM32 디스어셈블리상 `@0x80370`이 `[sp, #0x64]`에 `0x934`(`_lcdG`)를 저장하고 `@0x8087c..@0x80884`에서 재적재하는 정상 경로임을 확인해 반박·기각했다.
  - **`S08` `.bss` 전역 변수 별칭 충돌 가설**: ELF `.symtab`·`.got` 실측 결과 `got+0x1e8 -> 0xbf2e8`(`_isOnOffEff`), `got+0x260 -> 0xbf2e9`(`_isVibrator`), `got+0xac0 -> 0xbf2ec`(`_isOnOffBg`) 및 `_iVolumeLevel` `0xbf2ea`, `_isCompChar` `0xbf30c`, `_isMissionEnd` `0xbf30e`가 각각 별도의 1바이트 전역으로 분리되어 충돌이 없음을 확인해 기각했다.
  - **`S10` `EventMgr_setSelect @0x43188` `op0=0/0xff` 판정**: `op0=0`(`secs=0`)과 `op0=0xff`(`s8(-1)`) 모두 무제한 선택지 센티널(`-1000ms`)로 등가 동작함을 확인해 기각했다(`EventMgr_drawSTimer` 내림 초 만료는 기존 `S18-05`에 포함).
  - **`S14` `onHandleEvent @0x84e1c` 키 반복**: `MainActivity.dispatchKeyEvent`에서 전달된 `ACTION_DOWN` 반복 입력이 원작과 동일하게 처리됨을 확인해 기각했다.
- **웹 적응·봉인 자산·계약 유지 (`5`건) 및 중복 통합 (`1`건)**:
  - **`S05` PC 넘패드 방향 매핑 (`1`건)**: 키보드 `'8'`/`'2'`를 물리 상하 방향에 대응하는 `0x32`/`0x38`에 매핑한 웹 적응으로 확인해 기각했다.
  - **`S09` 공용 폰트 계약 (`1`건)**: `src/render/font.js`(`ASCII_BASELINE_SHIFT = 2`, `LINE_HEIGHT = 15`)는 팩 1/2/4/5/6 공용 계약으로 `tests/unit/rop3/rop3-slices-s01-12-p4.test.js:870,877`에 명시 고정되어 유지한다(Pack 3 런타임은 `src/packs/rop3/core/boot.js:280`에서 `{ asciiBaselineShift: 1 }` 적용).
  - **`S20` 봉인 자산 핀 (`2`건)**: `public/assets3/manifest.json`과 `public/assets3/font-glyphs.json`은 `.gitattributes:72`(`public/assets3/** -text`)·`tools/asset-completeness-rop123.mjs:71`(`SIZE_PINS[3] = { files: 1712, bytes: 15123785 }`)·`tests/unit/rop6/rop6-build.test.js`가 바이트 단위로 봉인 검증하며 `v6` VFS SHA(`ae5c86442fbc`) 일치를 확인했다.
  - **`S24` 타이틀 `map='0'` 계약 (`1`건) 및 교차 보고서 중복 (`1`건, `S16`)**: `src/packs/rop3/index.js:336`의 `'title'` 상태 `rop3Map = '0'` 계약(`tests/headless/cases.mjs:4186-4189` `rop3-boot-first-room`, `tests/unit/rop3/rop3-slices-s13-24-p4.test.js:2025` 고정)을 유지하고, `S08`/`S16` 교차 보고서 중복 항목 1건을 통합 기각했다.
- **아키텍처·컷 콘텐츠 계약 보존**: `src/packs/rop3/resources/hud-descriptor.js` 0-임포트 리프, `setDataPack: false`, 및 컷 콘텐츠(`public/assets3/`, 미니게임 슬롯 5 `Digi`) 보존 상태를 확인했다.

## 4차 클린룸 감사 추록 (2026-11-28)

### 1. 감사 범위 및 선언적 패치 정책 확인 (`ROP3-B01`..`ROP3-B32`, `105/105` 후보)

- **바이너리·하네스 기준**: `roomofprey3_64bit_v6.apk`(`assets/guest/libroomofprey3.arm32` ARM32 ELF, `classes.dex`, `libmidas_bridge.so`, `assets/data.vfs.mp3`), `reference/kb/rop3/symbols.json`, 및 ARM32 차등 어댑터 `tools/diff-harness/pack3_adapter.py` 기준으로 `S01`–`S24` 전 영역을 `patched`(`ROP3-B01`..`ROP3-B32`, `ROP3-D1`) 및 `strict-original` 양쪽 모드에서 재감사·교차 검증했다.
- **신규 승인 보정(`Approved`) 71건 (`29 -> 100`)**: 승인된 행동 결함 보정 집합 `ROP3_BEHAVIORAL_PATCH_IDS`(`src/packs/rop3/core/patches/policy.js`)는 **`ROP3-B01`..`ROP3-B32` (32개 규칙, 후보 100건)** 및 오프라인 결정 **`ROP3-D1`** 으로 확장된다. 기존 3차 기준 29건에, 기존 `keep-native` 44건의 승격과 4차 신규 도달 가능 `Approved` 27건이 추가됐다.
- **4차 신규 도달 가능 후보 27건 (`78 -> 105`)**:
  - `ROP3-B25` 1건: `S16-R4-01 (4차)`
  - `ROP3-B26` 3건: `S05-R4-01 (4차)`, `S05-R4-02 (4차)`, `S05-R4-03 (4차)`
  - `ROP3-B27` 4건: `S11-R4-01 (4차)`, `S11-R4-02 (4차)`, `S11-R4-03 (4차)`, `S11-R4-04 (4차)`
  - `ROP3-B28` 1건: `S12-R4-01 (4차)`
  - `ROP3-B29` 5건: `S07-R4-01 (4차)`, `S07-R4-02 (4차)`, `S15-R4-01 (4차)`, `S15-R4-02 (4차)`, `S15-R4-03 (4차)`
  - `ROP3-B30` 6건: `S03-R4-01 (4차)`, `S03-R4-02 (4차)`, `S03-R4-03 (4차)`, `S03-R4-04 (4차)`, `S03-R4-05 (4차)`, `S17-R4-01 (4차)`
  - `ROP3-B31` 5건: `S07-R4-03 (4차)`, `S09-R4-01 (4차)`, `S09-R4-02 (4차)`, `S09-R4-03 (4차)`, `S10-R4-01 (4차)`
  - `ROP3-B32` 2건: `S13-R4-01 (4차)`, `S13-R4-02 (4차)`
- **기존 `keep-native` 44건의 승격(`Approved`)**: `ROP3-B23` 7건(`S02-01 (2차)`, `S02-05`, `S06-26`, `S13-07`, `S18-01`, `S18-02`, `S18-09 (2차)`), `ROP3-B24` 4건(`S06-14`, `S18-02 (2차)`, `S18-07`, `S18-07 (2차)`), `ROP3-B25` 7건(`S12-07 (2차)`, `S16-05`, `S16-10`, `S16-13`, `S16-16`, `S16-18`, `S16-R2-04`), `ROP3-B26` 4건(`S05-01 (2차)`, `S05-10`, `S05-V02 (2차)`, `S22-05 (2차)`), `ROP3-B28` 9건(`S06-10 (2차)`, `S10-13 (2차)`, `S12-06`, `S12-06 (2차)`, `S12-09 (2차)`, `S12-15`, `S12-15 (2차)`, `S12-K01 (3차)`, `S22-10 (2차)`), `ROP3-B29` 1건(`S17-03 (2차)`), `ROP3-B30` 3건(`S03-01`, `S03-04`, `S08-10`), `ROP3-B31` 8건(`S01-V02 (2차)`, `S05-18`, `S06-22`, `S07-16`, `S09-07`, `S09-08`, `S09-11`, `S10-05`), `ROP3-B32` 1건(`S13-K01 (3차)`).
- **유지(`keep-native`) 5건**: `S01-13`, `S02-02 (2차)`, `S09-05 (2차)`, `S18-05`, `S22-01 (2차)` — 출하 특수 문자열·원본 타이밍·CP949 바이트 해석·내림 초 만료·뷰포트 픽셀 정렬 quirk로 실증된 원본 패리티를 보존한다.
- **후보·정책 1:1 패리티**: [rop3-original-bug-candidates.md](rop3-original-bug-candidates.md)(105행)와 [rop3-original-bug-fixes.md](rop3-original-bug-fixes.md)(105행: `Approved` **100건** + `keep-native` **5건**)가 `src/packs/rop3/core/patches/policy.js`(`ROP3-B01`..`ROP3-B32` auditId 100건, 플랫폼 결정 `D1` 별도)와 1:1 일치하며, `tests/unit/platform/platform-tooling-p1.test.js`(`p4-pack3-fixes` 스위트)로 자동 검증된다.
- **신규 정책 규칙 제목(`policy.js`와 1:1)**: `ROP3-B23` Pause gameplay, STimer, and minigame clocks on app hide across EventMgr, QuickMenu, MiniMap, LoadFrame, and Minigame; `ROP3-B24` Use monotonic non-negative elapsed deltas and clamp negative countdown timer HUD display to zero; `ROP3-B25` Enforce silent-room requestedBgmIdx tracking, reload freed BGM, update all SFX tails, and restore Title/Options BGM after NetMenu; `ROP3-B26` Fix world cursor centering, LAST_DIR order, key-release double-click latch, edge bag-key pause leak, and HUD act/xy desync; `ROP3-B27` Fix QuickMenu pass blocklist bypass, pass carousel touch, merge/empty counter, and full-bag two-output disassembly; `ROP3-B28` Fix notebook touch-page sync, KeywordMenu footer ink/len, Pascal lineCount, key latch leakage, and pointer isolation; `ROP3-B29` Fix full-bag collection/cashshop key drops, blocked-save touch softlock, opt-net save loss, SurveyQ stride-2 display and persistence, and QuickSave black flash; `ROP3-B30` Fix room camera/tone skips, overlay hold=0 loop, particle double-step, kind-3 motion reset, misc-effect gate, and ending/gameover fades; `ROP3-B31` Fix text wrap/width/centering, select box sizing, outline colors, alpha conversions, cold speaker side, and OOB glyph 쫒; `ROP3-B32` Fix minigame Release/Press idle anim & gauge fill, stuck keyCode latch clears, and Grasp swapStage=1 pick wipe.

### 2. 진성 포트 수정 2건 (원본 버그 후보 아님)

- 원본 버그 후보가 아닌 순수 포트 배선 오류 2건은 `ORIGINAL-BUG` 후보로 등재하지 않고 직접 수정했다.
- **`src/packs/rop3/ui/index.js` (1건)**: 호스트 어댑터의 프론트/메뉴 배선 1건 — `ROP3-B25` 승인 동작과 동일한 복귀 경로에서 `NetMenu_dspClear` 복귀 시 타이틀 BGM 재개 호출이 누락된 채 남던 호스트 배선을 정정했다.
- **`src/packs/rop3/ui/keyword.js` (1건)**: 키워드 상세 터치 배선 1건 — `KeywordDscMenu_checkTouchPoint act 15000` 페이지 복원 시 호스트 측 `stuGetPage()` 가드가 누락되어 부모 페이지가 덮이던 호스트 배선을 정정했다.
- 두 파일 모두 `strict-original` 원본 재현과 `patched` 승인 보정의 정책 경계는 그대로 유지한다(정책 ID는 `ROP3-B25`/`ROP3-B28` 텔레메트리로 검증).

### 3. 검증 및 봉인 계약 보존

- `tests/unit/platform/platform-tooling-p1.test.js`(`p4-pack3-fixes` 스위트)가 `ROP3-B01`..`ROP3-B32` 전 규칙을 `strict-original`(원본 재현 + `patchFired` 0건) 및 `patched`(수정 동작 + `onPatchFired` 텔레메트리 검증) 양쪽 모드에서 검증하며, 위 105/105 후보 ID가 [rop3-original-bug-candidates.md](rop3-original-bug-candidates.md) 및 `ROP3_APPROVED_PATCHES`(`src/packs/rop3/core/patches/policy.js`)와 1:1 일치함을 자동 확인한다.
- 본 추록은 기존 `R1–R2` 표(`S09` 보류 3, `S10` 보류 1), `Phase 4 R3 Automated ARM32 Diff & Behavioral Closure Addendum (2026-11-25)`, `3차 클린룸 감사 추록 (2026-11-26)`(도달 불가·봉인 자산·반박 항목)를 그대로 보존하고, `4차` 절만 말미에 추가한 것이다.
