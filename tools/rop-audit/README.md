# ROP parallel audit workflow

## Pack 1 Option A modular host (Wave 4)

Pack 1 now boots through `src/packs/rop1/index.js` and implements its host in
the lanes under `src/packs/rop1/host/*.js` (`boot`, `frame-loop`,
`choice-terminal`, `audio`, `options-saves`, `minigames`, ...). The normal audit
tools below consume saved evidence only. They resolve the Pack-1 RAF/clock
owner from those modular lanes instead of requiring a live monolithic app read;
the legacy single-module path remains accepted only for pre-cutover saved
fixtures and synthetic unit tests. `rop1-normal-app-closure.mjs` admits either a
single saved module string (fixture shape) or a `{ path, source }` list so each
modular host lane keeps its own original path, offsets and hash.

## 소스 에포크는 출처 기록이지 관문이 아니다 (2026-10-04)

`rop1-normal-gameplay-host.mjs`의 전체 파일 해시 표(`FIRST_ENDING_*_SOURCE_SHA256` /
`*_PRODUCT_SHA256`, `FIRST_ENDING_SOURCE_EPOCH_CHAIN`)는 "어떤 정확한 바이트 묶음에 대해
재생·픽셀 검증을 기록했는가"를 남기는 문서이며, `src/packs/rop1/host/*.js`·`src/game/vm.js` 등 일상적인 수정을
막는 관문이 아니다. 작업 트리 해시가 검토된 에포크와 정확히 하나로 일치하면 `source_epoch.status`는
`reviewed`, 일치하는 표가 없으면(수정, 또는 두 에포크 파일의 혼합) `unreviewed`이며 실패하지 않는다.
어느 쪽이든 실제 해시는 `ending_scene_source_pins` / `native_key_product_source_pins` /
`nextcycle_owner_source`에 그대로 기록되고, `unreviewed`이면 콘솔 경고가 한 번 출력된다.
`unreviewed` 증거는 검토된 에포크에 대해 기록된 재생·픽셀 검증과 서로 바꿔 쓸 수 없다.
실행 중 시작/이후 해시 비교("Same source epoch through automatic next cycle" 등)는 그대로 엄격하며
실행 도중의 변조를 잡는다. 파일 누락/읽기 실패는 여전히 오류다. 새 에포크는 표 끝에 추가하되
필수가 아니다. `rop1-app-integration-review.mjs`의 전이 증명과 `tests/rop-audit-normal-source-epoch.test.js`는
작업 트리가 아닌 불변 커밋 블롭으로 검증한다. 에셋 해시 검증
(`scripts/verify_extracted_assets.py`, `tools/asset-completeness-*`)은 변경하지 않았고 계속 엄격하다.

## 커밋 대기 함수의 클럭 승인은 구조 기준이다 (2026-10-04)

`rop1-normal-realm.mjs`는 `src/packs/rop1/host/options-saves.js`의 `ensureQuickSaveCommit`(게임 논리 시계)과 `ensureSavingCommit`(호스트 벽시계)에서
두 개의 `Date.now`만 비동기 클럭으로 승인한다: 마감 계산 `const D = Date.now() + …`과 폴링 비교 `if (Date.now() >= D)`.
예전에는 함수 전체 SHA-256이 검토된 값과 같을 때만 승인해서, 소스 에포크 표와 똑같이 함수를 한 글자만 고쳐도 첫 저장
경로에서 `NORMAL_CLOCK_UNSUPPORTED`로 감사가 죽었다. 이제 같은 계약을 쓴다.

- 검토된 해시(`COMMIT_WAITERS[*].reviewed_sha256`)는 문서일 뿐 관문이 아니다. 승인은 구조로 한다: 함수 본문 직속의 마감
  초기화 하나와 `if` 조건 안의 폴링 비교 하나(중첩 클로저 제외). 문장 위치는 고정하지 않으므로 줄을 끼워 넣거나 변수 이름을
  바꾸거나 기본 timeout을 고치는 수정은 실패가 아니다.
- `commitWaiterReview(source)`가 함수별 실제 해시와 상태를 돌려주고 `realm.inventory()`의 `src/packs/rop1/host/options-saves.js` 행 `commit_waiters`로
  증거에 남는다. 상태: `reviewed`(검토된 바이트), `unreviewed`(수정됨, 같은 두 역할이 있어 계속 승인), `unadmitted`(역할이
  없거나 모호함: 아무것도 승인하지 않음), `missing`(최상위 선언 없음). `unreviewed`/`unadmitted`는 realm당 콘솔 경고 한 번
  (실브리지 앱의 `missing`도), `unreviewed`이면 `summary().async_clock_ownership` 끝에 `_UNREVIEWED_COMMIT_WAITER_BYTES`가
  붙고 승인된 사이트 행에 `function_review: 'unreviewed'`와 `function_sha256`이 붙는다. 검토된 바이트의 사이트 행은 이전과
  바이트 단위로 같아서 이미 저장된 증거가 그대로 재도출된다.
- 닫혀 있는 것: 수정된 함수 안에 새로 생긴 다른 `Date.now`/`performance.now`(중첩 클로저 포함)는 승인되지 않고
  `unadmitted_clock_sites`로 보고되며, 실제로 읽는 순간 `NORMAL_CLOCK_UNSUPPORTED`로 거부된다. 마감 초기화나 폴링 비교가
  0개 또는 2개 이상이면 모호함으로 보고 그 함수에서 아무것도 승인하지 않는다. 선언이 없거나(이름이 바뀐 경우 포함) Pack-1 host lane이
  아닌 파일에 있거나 파싱이 되지 않으면 승인하지 않거나 그대로 실패한다.

## 원본 전체 경로 재실행과 수명 기록 (2026-10-02)

`rop1_native_full_route_cpu.py`는 고정 SHA의 v3 입력 계획을 사용해 새로운
`apk-v4-first-fit-8` 정확16MiB 프로필로 bootstrap/map105 → 첫 엔딩 → 재시작
→ 168개 후속 동작 → ID6 오답000/복귀/재진입/415/복귀를 실제 ARM에서 실행한다.
기존192MiB bump validator/실패 원자료는 변경하거나 성공으로 재분류하지 않는다.
운전 메서드의 기존 AST 일치, 수정된 훅 등록, 정확 loader8 대기 상태 및
주소 재사용 시 새 lifetime을 검증한다. 모든 할당·해제 이벤트는 첫 이벤트부터
별도11필드 JSONL과 SHA로 보존하며 `rop1-allocator-lifetime-review.mjs`가
독립 구간 재생으로 first-fit/해제/병합/수명/전체 카운터를 검산한다.

`--pure-only`는 입력·계약 확인, `--prepare-only --job NEW/job.json`은 준비,
`--check-only --job NEW/job.json`은 재검사이며 guest를 실행하지 않는다.
`--execute --job NEW/job.json --output-dir NEW/execution`만 실제 실행한다.
고정 Unicorn 런타임은 아래와 동일하게 프로세스 한정 PYTHONPATH로 제공한다.
기존 입력 계획은 현재 로컬 primary의 scratch에 있으며 자동 생성·다운로드하지
않는다. 다른 파일 경로는 `--input-plan`으로 제공하되 동일 SHA여야 한다.
마이그레이션 회귀 검사도 해당 역사적 소스 세 파일을 읽어 AST를 직접 비교한다.

원본 호출30초, 전체5,400초 및 호출·관측 수 제한을 유지한다. root는 별도
외부 프로세스 기한/종료 코드를 확인한다. producer 봉인만으로 성공을 인정하지
않고 실제 terminal, timer cleanup, 소스 불변, 전체 수명 기록, 입력/반환/픽셀을
검산한다. 일반 경계 캡처는 최신 소유자의 Render를 보장하지 않으며, 별도의
실제 Render 반환 영수증과 구별한다. 자연 타이틀·OS 입력·전체 분기·물리
RGBA/음향 및 전체 팩의1px 일치는 이 고정 경로의 완료와 별도이다.

```powershell
node --test tests/rop-audit-native-full-route.test.js tests/rop-audit-allocator-lifetime-review.test.js
```

## 원본 할당기 분리 검증 (2026-10-02)

`NativePack1`의 기본 `monotonic-bump-no-reuse`는 기존 증거 재현용으로 유지한다.
명시적인 `apk-v4-first-fit-8`만 8-byte 정렬, 주소순 first-fit, 해제·분할·병합·재사용,
calloc의 요청 범위 zero-fill 및 원본 JNI의 고정64MiB 메모리 반환을 사용한다.
실제 heap 잔량과 JNI 반환값은 다르다. 새 프로필의 arena는 정확16MiB를 명시해야 한다.
할당 규칙·요청 한도·JNI 및 `guest heap`16MiB 영역의 실제 생성은 APK 바이트를
확인했다. 원본의 주소 배치와 나머지 플랫폼 호스트 전체의 동등성까지 검증한 것은 아니다.

`rop1_apk_v4_allocator.py`는 순수 메타데이터 관리기다. live allocation과 과거
lifetime을 분리하며 읽기는 현재 requested extent를 확인한다. NULL/알 수 없는
free는 원본처럼 상태를 바꾸지 않고 진단을 남긴다. 재사용 주소만으로 모든 UAF를
판정할 수는 없다. 이벤트 전체를 count/hash하고 처음N개만 저장하는 정책을 유지한다.

`rop1_native_allocator_smoke.py`는 기존 room0 정상 소유자 루프를 새 출력에 실행한다.
기존 고정 Unicorn2.1.4/pyelftools0.33 설치가 필요하며 `.analysis/rop1/unicorn-runtime`
또는 해당 설치를 가리키는 프로세스 한정 `PYTHONPATH`로 제공한다. 실제 런타임 파일의
전후 해시를 결과에 남기며 새 다운로드나 다른 버전으로 자동 대체하지 않는다.
500프레임·host10M·호출당30초 한도이며 원본 코드를 실행한다. 전체180초 기한은
원본 호출 사이에서 확인하므로 OS 강제 프로세스 격리는 아니다. 게임 상태·결과·이미지
주입은 없다. 두 프로필은 별도 프로세스로 병렬 실행할 수 있으며, 정상 종료만으로
동등성을 선언하지 말고 호출/입력/상태/원본 버퍼 및 저장된 RGB565를 대조해야 한다.
기존 전체 회차의 실패 결과나 bump 전용 검산기를 새 프로필 성공으로 재분류하지 않는다.

```powershell
node scripts/run-python.mjs -B -m unittest discover -s tests -p test_rop1_apk_v4_allocator.py
node --test tests/rop-audit-native-allocator-profile.test.js
# 출력 부모 디렉터리를 먼저 만들고, 항상 새 파일을 사용한다.
node scripts/run-python.mjs -B tools/rop-audit/rop1_native_allocator_smoke.py --allocator-profile apk-v4-first-fit-8 --output scratch/NEW/v4.json
node scripts/run-python.mjs -B tools/rop-audit/rop1_native_allocator_smoke.py --allocator-profile monotonic-bump-no-reuse --output scratch/NEW/bump.json
```

이 짧은 검사는 타이틀·미니게임·전체 회차·실기기·웹 픽셀 일치의 완료 증거가 아니다.

## 동일 세션 2회차 / ID6 경로 (2026-10-02)

`rop1-normal-second-cycle-audit.mjs`는 실제 제품 모듈을 CPU Canvas/DOM에서
타이틀 → 첫 엔딩 → 자동 재시작 → 2회차 169행 / 선택지 11곳 → ID6 정답415
→ 성공 확인 → 방25 복귀까지 실행한다. 입력은 기존 DOM 키/RAF 경로를
순서대로 전달하며 상태 주입·중간 로드·실패 입력의 자동 재시도는 하지 않는다.
독립 미니게임 작업은 기존 suite의 `--workers 2`를 재사용할 수 있다.
한 세션의 앞뒤 회차를 서로 다른 작업으로 분리해 완료로 합산하지 않는다.

- `rop1-normal-second-cycle-route.mjs`: 공유 정상 경로의 얇은 2회차 진입점.
- `rop1-normal-evidence-store.mjs`: 순서·값·필드를 유지한 동일 상태 공유.
- `rop1-normal-second-cycle-artifact.mjs`: 전체 JSON을 64KiB 단위로 저장하고
  원문/gzip SHA·완결 봉인을 보존한다. 비정상 JS 훅·접근자·희소 배열·Proxy는 거부한다.
- Win32 supervisor에는 이 작업에 한해서 600초 프로필을 등록했다.
  기존 작업의 시간·파일 한도는 그대로다. 실행 전후 소스·Canvas 핀과 종료/정리를 검사한다.

이 worker의 완료 상태는 웹 경로 실행 증거다. 원본 실행·동일 위상 픽셀 대조는
별도로 검산해야 하며 결과의 `full_pack_parity`는 `NOT_PROVEN`을 유지한다.
수정 후 실제 실행·원본149경계·픽셀 원인별 그림은
`docs/rop1-second-cycle-progress-2026-10-02.html`에서 확인할 수 있다.

```powershell
node --experimental-vm-modules --test tests/rop-audit-normal-second-cycle-route.test.js tests/rop-audit-normal-second-cycle-host.test.js tests/rop-audit-normal-evidence-store.test.js tests/rop-audit-normal-second-cycle-artifact.test.js
```

## 자동 감사 도구 확장 (2026-10-02)

수동 샷별 판정이 아니라 아래 재사용 파이프라인으로 수집과 검산을 분리한다.
등록된 독립 작업은 병렬 실행하고, 정상 경로 내부의 입력은 순서를 유지한다.

`고정 작업/입력 계획 → 출처 봉인 → 원본·웹 수집 → 저장 원자료 독립 검산 → 차이/누락 HTML`

### 정상 미니게임 경로용 입력 기반 (2026-10-02)

- `rop1-required-inputs.mjs`는 mini-action worker를 공유하는 등록 작업 4개의
  direct loader 파일 30개와 maps/manifest에서 유도한 원본 맵 record 71개를
  검사한다. 누락·빈 파일·링크·잘못된 이름·manifest SHA 불일치는 partial
  diagnostic을 남겨 거부한다. suite의 prepare/preflight/run은 runtime inventory
  import·manifest·실행 의도·CPU 발사보다 먼저 이 gate를 통과하고, 성공 핀을
  기존 inputClosure의 경로/크기/SHA에 다시 묶는다. plan은 읽지 않고,
  적용 밖의 알려진 작업은 미검증/NOT_APPLICABLE로 유지한다. 전체 dynamic
  import/raster/runtime 의존성 census나 APK provenance 검증을 대체하지 않는다.
- `rop1-normal-pointer-tape.mjs`는 실제 연결된 240×400 원본 canvas에
  제한된 literal pointerdown/up pair만 전달한다. 현재 DOM rect에서 원래
  floor 좌표 변환으로 선언한 논리 픽셀을 역검산하고, 실제 target/capture/
  focus/defaultPrevented를 보존한다. 좌표·포인터 정체성은 읽기 전용이며,
  제거된 capture 대상은 묵시적 재지정 없이 실패한다. click·focus·게임 상태·
  시계 변경은 공급하지 않고 실패한 입력을 자동 해제/재시도하지 않는다.
- `rop1-normal-mini-clock.mjs`는 원본 controller의 정확한
  `defaultNow → perf.now()` alias만 AST와 lexical binding으로 유도한다.
  realm의 trusted-host `miniClockAlias: true`와 정확한 controller 경로에서만
  활성화되며, 기존 script/hash/context/running 검사를 유지한다. 기본 프로필과
  저장 증거 형식은 변경하지 않는다. 새 프로필의 저장 검산 접합은 별도 필요하다.
- `rop1_normal_public_touch_cpu.py`는 이미 승인된 동일 NativePack1에서
  원본 JNI 6개 인수 호출을 1회 관측하는 API다. APK/guest/host ABI와 입력 원문,
  호출 영수증·레지스터·30개 전역의 전후 읽기·출처 bookend를 보존한다.
  count=0/timeout=30000ms/기존 root deadline을 유지하며 새 CPU·시계·상태를
  만들거나 Cursor 함수를 직접 호출하지 않는다. 합성 seam은 항상 승인 불가다.

이 기반은 실제 정상 아이템 획득→진입→성공 ACK→방 복귀의 등록/실행 증명이
아니다. JNI 환경표는 NativePack1에 설치되지 않았으며, Java/Android의 좌표·
입력 게이트·OS 이벤트·음향·물리 1px도 미증명이다. 미니게임 component 검사와
정상 mounted 경로는 구분한다. 현재 상세는
`docs/rop1-normal-mini-foundations-2026-10-02.html`에 기록한다.

```powershell
node --experimental-vm-modules --test tests/rop-audit-normal-mini-clock.test.js tests/rop-audit-normal-pointer-tape.test.js tests/rop-audit-required-inputs.test.js tests/rop-audit-required-suite.test.js
python -B -m unittest discover -s tests -p test_rop1_normal_public_touch_cpu.py
```

- `rop1-normal-input-tape.mjs`: plain literal 키 계획 전체를 입력 전에 검산한다.
  실제 DOM의 현재 포커스로 1회 keydown, 정확 N회의 등록 RAF, 현재 포커스로
  1회 keyup을 전달한다. 기존 Enter/1 경로의 입력 ledger·5단계 캡처 순서는
  보존했다. 게임 상태·controller 함수를 노출하지 않으며 실패 시 추가 입력이나
  자동 재시도를 발사하지 않는다. 키 재생 기반이 생겼다는 사실은 미니게임의
  정상 획득·결과 ACK·재진입 경로가 이미 등록/검증됐다는 뜻이 아니다.
- 첫 방 수집도 HTML·6종 JSON의 정확한 원문, Canvas before/after 전체 핀과
  positive 10단계 cleanup을 보존한다. 저장 검산은 당시 admission에서
  HTML/자원/이미지/전체 정적 모듈을 재구성하고, 입력 5단계·pulse별 캡처,
  RAF·시계·현재 렌더 소유권·종료 후 활동·누락을 검사한다. 현재 설치 파일로
  과거 누락을 메우지 않는다. 강화 이전 실패 증거는 통과로 바꾸지 않는다.
- `rop1_process_timer.py`: 실제 정상 시작 수집 자식에만 현대 Windows의
  프로세스 한정 1ms 요청을 적용한다. 지연을 줄여도 원본의 count=0,
  timeout=30000ms, 120초 수집 한도와 모든 getter·raw frame을 유지한다.
  OS/실제 System32 WinMM/도구 출처·명시적 성공(0) begin/end 짝·해제·DLL 전후를
  기록하며, 실패하거나 테스트 factory가 주입된 결과는 실제 정책 증거로
  승인되지 않는다. WinMM은 별도 관측 OS 모듈이며 Unicorn core 봉인이나
  OS 전체 타이머 상태 복원 인증으로 간주하지 않는다.

`rop1-unicorn-timer-probe.py`는 게임이 아닌 3개 합성 구간의 별도 진단이다.
384개 반환 호출과 3개 20ms self-loop timeout 호출(총 387)을 보존한다.
타이머 요청은 Windows 10 build19041 이상인 소유 자식에서만 허용한다.
baseline→1ms 요청→대응 해제 뒤 구간을 측정하고, 35초 자식/45초 컨트롤러
한도·단일 발사·원자료 보존을 유지한다. 20ms 대조군은 실제 게임의 30초
보호 제한 인증이 아니다. `rop1-unicorn-timer-evidence.mjs`는 저장 파일만
읽어 순서·레지스터·코드·스택·timeout query·API 짝·raw SHA·당시 런타임을
독립 검산한다. 현재 OS나 소스 파일의 불변을 재증명하지는 않는다.

```powershell
node --test tests/rop-audit-normal-input-tape.test.js tests/rop-audit-unicorn-timer-evidence.test.js
python -B -m unittest discover -s tests -p test_rop1_process_timer.py
node tools/rop-audit/rop1-unicorn-timer-evidence.mjs --result scratch/rop1-audit-results/TIMER-RECORDED/result.json --output scratch/rop1-audit-results/TIMER-RECORDED/saved-check-NEW.json
```

새 실제 수집은 위 suite의 `--mode run --jobs normal-first-room`을 사용한다.
재사용 가능성·대조군 통과·합성 지연 감소와 실제 정상 첫 방 픽셀 결과는
구분해서 보고한다. 정상 전체 스토리/모든 미니게임/물리 화면 1px 완료는
여전히 별도 미검증 범위다. 상세 원자료·새 실행 결과는
`docs/rop1-audit-tool-progress-2026-10-02.html`에 기록한다.

## Reusable ROP1 audit suite (2026-10-01)

### 방 제목 전주기 저장 검산

`pixel-room-title`은 고정 7개 맵 × 24개 counter(23..0) 전체를 매번 저장한다.
원본 ARM의 706개 명령 관측/358개 반환 호출/175개 counter 읽기와 168개
RGB565 raw frame, 양쪽 336 PNG, 원본 ELF, 실제 자식 stdin/stdout/stderr 및
종료 영수증을 새 결과 폴더에 보존한다. 같은 명령·시계·호출 제한을 유지하며
원본 counter를 쓰거나 실패 결과를 재시도하지 않는다.

`rop1-room-title-evidence.mjs`는 게임·Canvas·Python을 실행하지 않고 저장된
입력 계획/원본 ELF 심벌/전체 raw 압축 EOF·SHA/PNG CRC·전체 픽셀·RGBA8 수치/
입력·런타임 admission/Canvas 전후·관측 cleanup을 별도로 검산한다.
suite는 등록 worker와 proof kind를 양방향으로 묶어 이 검산을 필수로 요구한다.
PNG가 없던 예전 168프레임 선언이나 원본 terminal 없는 재사용은 독립 픽셀
검증으로 승격하지 않는다. 원래 실패 batch도 통과로 바꾸지 않는다.

이 검사는 공급한 단색 배경·직접 enterMap·no-op queue/pump·공급한 titleCounter를
명시하는 컴포넌트 검사다. 정상 스토리에서 획득한 방 전체 화면, 모든 맵,
Android/browser 물리 RGBA·타이밍·음향·OS 입력의 1px 일치는 여전히 미검증이다.
미니게임 action/idle 검사도 결과 ACK 이전 영역이며, 실제 확인·폐기·복귀
후 새 방 렌더는 별도 정상 경로 프로필이 필요하다.

```powershell
node --test tests/rop-audit-room-title-producer.test.js
node --test tests/rop-audit-room-title-suite-integration.test.js
node tools/rop-audit/rop1-parity-suite.mjs --mode run --jobs pixel-room-title,pixel-mini-actions,pixel-mini-idle --workers 3 --output-dir scratch/rop1-audit-results/component-run-NEW
node tools/rop-audit/rop1-parity-suite.mjs --mode verify --batch scratch/rop1-audit-results/component-run-NEW/batch.json --output-dir scratch/rop1-audit-results/component-saved-check-NEW
```

integration 테스트는 저장 검산 fixture 테스트를 import한다. 도구 검증 수를
합산할 때 fixture 파일을 별도 실행하여 같은 테스트를 중복 세지 않는다.

Use `rop1-parity-suite.mjs` instead of preparing a bespoke worker and manually
accepting each job. The fixed registry contains 45 names / 44 distinct finite
jobs (one visibility alias, plus one web-only boot diagnostic). It automatically keeps match, difference, diagnostic observation, failure,
blocked and not-run separate and shows 19 still-unverified lanes. Job counts are
not a full-game or physical 1px completion certificate.

```powershell
node tools/rop-audit/rop1-parity-suite.mjs --mode plan --output-dir scratch/rop1-audit-results/suite-plan-NEW
node tools/rop-audit/rop1-parity-suite.mjs --mode prepare --jobs pixel-mini-popup105,pixel-room-title --output-dir scratch/rop1-audit-results/suite-prepare-NEW
node tools/rop-audit/rop1-parity-suite.mjs --mode preflight --jobs normal-first-room --workers 1 --output-dir scratch/rop1-audit-results/metadata-preflight-NEW
node tools/rop-audit/rop1-parity-suite.mjs --mode run --jobs pixel-mini-popup105,pixel-room-title --workers 2 --output-dir scratch/rop1-audit-results/suite-run-NEW
node tools/rop-audit/rop1-parity-suite.mjs --mode verify --batch scratch/rop1-audit-results/suite-run-NEW/batch.json --output-dir scratch/rop1-audit-results/suite-saved-check-NEW
node tools/rop-audit/rop1-parity-suite.mjs --mode recover --input-dir scratch/rop1-audit-results/interrupted-original --output-dir scratch/rop1-audit-results/interrupted-recovery-NEW
node tools/rop-audit/rop1-parity-suite.mjs --mode run --jobs pixel-lock --workers 1 --output-dir scratch/rop1-audit-results/lock-full-saved-NEW
node tools/rop-audit/rop1-parity-suite.mjs --mode run --jobs normal-first-room --workers 1 --output-dir scratch/rop1-audit-results/normal-first-room-NEW
node tools/rop-audit/rop1-parity-suite.mjs --mode run --jobs normal-web-boot --workers 1 --output-dir scratch/rop1-audit-results/web-boot-NEW
```

Each command requires a fresh directory and produces `batch.json` and a Korean
`report.html`. Default mode is **plan**, with no game/runtime execution. Prepare
does inventory-only runtime imports, pins declared source/original/runtime roots
and creates manifests, without a game. Run launches only registered local audit
modules in independent Windows Job-owned processes, with suspension/assignment
before resume, binary raw output and typed terminal preserved before parsing.

`preflight` 모드는 새 입력 봉인과 `--validate-only` 감독기 검사만 실행한다.
성공은 `PREFLIGHT_ADMITTED_NOT_EXECUTED`이며 게임 실행/승인0, 게임용 launch intent도 없다.
실패는 `INCOMPLETE`로 보존하며 후속 게임을 자동 발사하지 않는다. stdout/stderr의
원시 바이트·종료 영수증·입력/소스 전후 봉인을 남긴다. 사전 검사나 그 저장 검산은
게임 픽셀 결과로 승격되지 않는다. 실제 `run`은 새 출력 경로와 새 실행 의도를 요구한다.

Run now first calls the supervisor's `--validate-only` for every newly prepared
manifest, under a separate 30s metadata deadline. Each binary preflight raw and
outer exit is durable, and the manifest/input/HEAD/argv receipt must show no
WinDLL, worker, output directory or game execution. Any incomplete/quiet exit
blocks all workers in that batch. It does not retry earlier failed jobs or prove
that later guest execution will succeed. The original run budget stays fixed.
Default per-job budget is the catalog estimate plus 60s startup/pinning allowance
(minimum 120s, maximum 300s) plus 10s cleanup; the limit is recorded before launch.
`--run-ms` may explicitly select 1000..300000ms. Unknown exit, drift, timeout,
missing files and partial frames remain incomplete; there is no automatic retry,
native-result cache reuse, external agent, browser or production edit.

`normal-first-room` is an earned semantic boundary profile, not an aligned
frame replay. Its two lanes run concurrently: original ARM BOOT8 -> actual
title keys -> opening maps 105/106 -> first stable map 0, and the entire exact
web app module graph -> actual boot JSON/resource initialization -> splash ->
DOM Enter events -> opening -> a fresh actual room render. The original module
bytes/initializers/imports are preserved; only a read-only owner observer is
appended to the loaded modular Pack-1 host (`src/packs/rop1/index.js` plus
`src/packs/rop1/host/*.js`) in memory. The app-closure extraction is per-module
source metadata, not a substitute executable or a blanket closure proof. Module clocks share
one logical provider with source/VM callsite receipts, while metadata deadlines
and resource settling use host wall time. Native/web absolute clocks and input
counts are distinct and never silently aligned. The fixed supervisor alone adds
`--experimental-vm-modules` for the two registered normal-route/boot workers; arbitrary Node flags are
not accepted. The realm is NOT a hostile-code security sandbox. Static CPU DOM,
software Canvas, native RGB565 and exported RGBA controls do not prove Android
display, browser CSS/GPU, trusted OS input, audio output or persistent storage.
Every attempted run retains raw failure evidence; unknown/async clock sites,
stale render ownership, unsupported game states and incomplete cleanup cannot
earn normal-room pixel credit. This finite profile does not complete the story,
minigames or the remaining 19 coverage lanes.

### Canvas 픽셀 배열 연결 진단

`rop1-image-data-interop-audit.mjs`는 원본 APK나 전체 게임을 실행하지 않고,
고정 CPU Canvas의 실제 2×1 ImageData를 원문 `src/resources/assets.js`의
`applyPngColorkey`에 전달한다. VM에는 host `Uint8ClampedArray` 생성자만
연결하며 제품 타입 검사·원문·픽셀 배열·prototype은 바꾸지 않는다.
입력/동일 객체 반환/투명 픽셀 roundtrip/공유 subarray/dirty rectangle의
원시 바이트·객체 관측·출처·런타임 전후·정리 기록을 보존한다.

```powershell
node --experimental-vm-modules tools/rop-audit/rop1-image-data-interop-audit.mjs --output scratch/rop1-audit-results/INTEROP-NEW/result.json
node --experimental-vm-modules --test tests/rop-audit-normal-realm.test.js tests/rop-audit-image-data-interop.test.js
```

출력 파일과 `.d` 디렉터리는 새 경로여야 한다. 자동 재시도하지 않는다.
명시적 CLI 실행에만 실제 Canvas가 열리며 import/합성 fixture/저장 관측 검산은
게임 실행이 아니다. 합성 모드는 native 모드로 승격할 수 없다. 저장 검산은
보존된 identity 관측과 정확한 바이트를 대조하며 실시간 객체 동일성을
재증명하거나 원본·브라우저·물리 표시·전체 팩1 픽셀 일치를 보장하지 않는다.
`accepted_scoped_result=false`, `game_pixel_credit=0`을 유지한다.
단독 CLI 자체는 Windows Job/모든 native stall 격리를 보장하지 않으므로,
실제 진단은 별도 기한·raw stdout/stderr·자식 종료 기록을 남겨 감독한다.

### 무입력 웹 부팅 진단과 수집 비용 진단 — 실행 범위

`normal-web-boot`는 같은 실제 HTML→전체 원문 모듈 graph→실제 JSON/자원→스플래시→
타이틀 입력 게이트까지 관측하는 별도 등록 진단이다. 고정30초/96펄스/입력0이며,
원본 ARM 실행·새 게임·오프닝·첫 방·짝지은 픽셀 비교를 실행하지 않는다. 먼저 웹
플랫폼 계약 오류를 확인해 비싼 원본 수집과 분리할 수 있다. 진단 결과는
`diagnostic_observed=true`, `accepted_scoped_result=false`, `game_pixel_credit=0`이다.
`DIAGNOSTICS_RECORDED`와 저장 검산 `SAVED_DIAGNOSTICS_VERIFIED`는 게임 일치가 아니다.
등록 도구·종료·정리·전후 출처·전체 모듈/HTML/JSON 원문·시계/RAF·PNG를 독립 검산해야
보고서의 웹 전용 화면으로 표시된다. 실패/모호한 종료는 계속 `INCOMPLETE`다.

`rop1-unicorn-call-probe.py`는 게임과 분리된 합성 ARM 1~2명령의128회 측정 도구다.
주소 한정 hook 유무와 nonzero timeout/0 대조군을 교대로 측정하고 raw·반환 레지스터·
코드/데이터·고정 런타임·자식 종료를 보존한다. 원본 게임을 실행하거나 watchdog을
제거하는 도구가 아니다. 별도 소유 자식35초/컨트롤러45초 제한이며 Windows Job
보안 격리·모든 OS stall 종료 보장은 없다. 한 번의 합성 측정만으로 실제 게임 속도
향상이나 DLL 내부 thread/watchdog 구현 원인을 확정하지 않는다.

첫 v1은 정당한0바이트 `__init__.py` admission 오류로 자식 발사 전에 실패했다.
기존 runtime SHA 전량 일치를 유지한 수정 후 별도 v2의128합성 호출은 종료했다.
실패 v1은 보존하며 성공으로 덮지 않는다. 게임의30초 호출 보호/원본120초 수집
제한/입력·상태는 변경하지 않았다. 실제 측정과 독립 검산 결과는 별도 아티클에 남긴다.

### 정상 시작 감사 도구: 구현과 첫 시도 기록

원본/웹 수집, 저장 증거의 독립 검산, HTML 보고를 재사용 프로필로 묶었다.
작업 풀의 `--workers`는 서로 독립인 등록 작업 수이며, 정상 시작 프로필 내부의
원본 ARM/웹 모듈 2개 lane과 구분한다. 실제 속도 향상을 이번 시도로 측정한 것은 아니다.
시험한 대조군에서 입력·이벤트의 두 기록을 함께 위조한 경우, 렌더 소유자·세션·시계 출처·모듈 원문·
원시 프레임·PNG 변조 및 불완전한 정리를 독립 규칙으로 거부한다.

2026-10-01 첫 시도는 30초 외부 사전 검사 제한에 걸려 `INCOMPLETE`였다.
3,745개/252,284,102바이트는 제출 입력이며, 검사 완료 수가 아니다.
게임 작업 실행0/승인0, 사전 검사 stdout/stderr0바이트, `source_after=null`을 보존했다.
빈 출력으로 내부 병목 단계·게임 결함·소스 변조를 확정하지 않는다. 같은 배치를
자동 재발사하지 않고 단계별 제한 진단을 보강했다. 조상 경로 검사 생략/캐시는 없다.
외부30초는 유지하고 validate-only 내부 기한을25초로 명시했다. stderr 진단은
최대64행/행당512바이트로 flush하며 경로 조회·핀 인덱스·읽은 바이트·시각을 남긴다.
막힌 OS 호출의 즉시 종료나 진단 자체의 성공 판정을 보장하지 않는다.
원자료와 상세 경계는 `docs/rop1-normal-route-tool-review-2026-10-01.html`에 있다.

```powershell
node --experimental-vm-modules --test tests/rop-audit-normal-app-closure.test.js tests/rop-audit-normal-dom.test.js tests/rop-audit-normal-realm.test.js tests/rop-audit-normal-gameplay-host.test.js tests/rop-audit-normal-route-cli.test.js tests/rop-audit-normal-elf-metadata.test.js tests/rop-audit-normal-evidence.test.js
python -B -m unittest discover -s tests -p test_rop1_normal_start_cpu.py
python -B -m unittest discover -s tests -p test_rop1_preflight_telemetry.py
```

이 회귀 검증은 도구의 대조군과 변조·실패 거부 확인이다. 게임 전수 실행·물리 화면
1px 인증이 아니며, 제품 코드는 이번 도구 작업에서 수정하지 않았다.

### 사전 검사 분리·VM 표준 문자 API·저장 색상 분류

`--mode preflight`로 발사 없이 입력 봉인/진단을 먼저 확인할 수 있다. 별도 v2
사전 검사는 3,746개/252,327,154바이트를 검사했으나 실행·승인 수는 모두0이다.
이어진 새 정상 경로 실행은 원본의120초 수집 제한과 웹 VM의 `TextDecoder`
누락으로 `INCOMPLETE`였다. 실패 raw/종료/전후 봉인은 변경 없이 보존했다.
VM은 이제 Node 표준 `TextDecoder`/`TextEncoder`를 제공한다. 원문 앱·시계·관측
소유자는 그대로이고, host API를 제공하므로 보안 샌드박스라는 주장은 하지 않는다.
원본 추가 hook은9개 주소 한정이다. 전역 instruction hook이라는 병목 가설은
반증됐고, deadline 증가나 관측 생략으로 실패를 통과시키지 않았다.

저장 PNG 검산은 `analyzeRgb565Representation`의 한 전량 루프에서 기존 RGBA8/
RGB565/alpha 카운터와 최대 채널 차이·경계 상자·원본의 round 확장 적합을 계산한다.
`SAME_RGB565_BUCKET_RGBA8_DIFFERENCE`는 두 저장 색이 같은565 버킷이라는 숫자
분류일 뿐 제품 원인 확정이나 차이 무시가 아니다. 커서 `NOT_ASSESSED`, 물리 표시/
전체 팩 `NOT_PROVEN`은 유지한다. 보고서는 첫 RGBA-only 차이 샷도 미리보기로
보여주며 모순된 분류 메타데이터를 미검산으로 표시한다. PNG 변환/마스크/허용오차/
상태·위상 정규화는 없고 기존 픽셀 승인 조건도 완화하지 않는다.

```powershell
node --test tests/rop-audit-parity-quantization.test.js tests/rop-audit-parity-evidence.test.js tests/rop-audit-parity-catalog-report.test.js
```

새 실행의 부분728개 원본 raw와 과거615쌍 저장 재검산은 서로 다른 출처다.
현재 패치 소스로 첫 방을 다시 실행한 성공 증거가 아니다. 상세·스크린샷·해시는
`docs/rop1-parity-progress-2026-10-01-v2.html`에 보존한다.

The standalone verifier checks saved PNG CRC/filter/full channels independently.
The two invalid-key mini cases save every frame and additionally recheck raw
native heap/state/framebuffers against both PNGs. Other tools retain their own
bounded scopes; missing/unsaved frames are not given pixel credit. RGB565,
exported RGBA8, real display, audio and OS input are separate evidence domains.
`pixel-mini-popup105` additionally saves every pair in its fixed 7 IDs x 3
explicit popups x 5 phases matrix. It tests popup drawing primitives on a supplied
solid background, not a normally earned popup or an entire game scene. The
legacy names `pixel-cursor-camera`, `pixel-camera-input`, and `pixel-mainframe`
are explicitly **native-state**, never framebuffer/PNG comparison jobs.
`pixel-lock` now opts into all shots: ID4/5/6 touch-up50, touch-down55 and
key-up55 fixed owner-frame plans, 9 recipes / 615 frames / 1,230 PNGs. An
independently specified saved grammar binds every clock, original owner call,
two 8-byte heap observations, frame and PNG pair. Native runtime inventories
are bound to the original admitted input hashes; saved verification does not
probe the installed runtime or run a guest. State, RGB565, exported RGBA8,
counter totals and the scoped verdict are independently recalculated. Its
supplied loaders are not an earned route, observed current-mini owner byte,
rapid same-frame touch queue, pointer cancel or the entire lock input space.
Historical 615-frame runs are not counted again as new scopes. Default direct
worker use still saves representative shots and cannot acquire all-frame proof.
Worst-case decoded PNG size is 450.44MiB under the unchanged 768MiB cap, but
raw JSON/PNG compression and host time are not guaranteed. Actual raw-byte or
verification-time excess remains INCOMPLETE; no budget is silently raised.
Independent saved verification reuses only SHA-identical decoded PNG bytes
after each read/hash check, under the unchanged 768MiB resident decoded cap.
Old incomplete batches cannot be promoted by the saved verifier. OS libraries,
unknown dynamic dependencies and adversarial security isolation are not proven.
Nonzero supervisor exits retain verified terminal, envelope and raw diagnostic
pins as well; they never become accepted gameplay results. The first two-mini
integration attempt hit its original 50s deadline before producing frames.
Its output is preserved as INCOMPLETE and is not automatically retried.
Run saves `run-intent.json` before launching supervisors. If the parent stops
before `batch.json` is durable, saved-only `recover` records manifest/outer/raw
diagnostics in a new directory. It never launches a child, runs a fingerprint,
alters the original folder or accepts a gameplay result. Even readable results
remain INCOMPLETE: launch intent is not a post-source or owned-tree terminal seal.
Older attempts without intent are labeled as observed manifest declarations,
not retroactively hash-sealed admissions. Completed batches use `verify` instead.

Tool regression commands (not full-game audit):

```powershell
node --test tests/rop-audit-parity-catalog-report.test.js tests/rop-audit-parity-evidence.test.js tests/rop-audit-parity-suite.test.js tests/rop-audit-winjob-policy.test.js
node --test tests/rop-audit-preflight-receipt.test.js tests/rop-audit-lock-all-shots.test.js tests/rop-audit-lock-cpu-evidence.test.js tests/rop-audit-lock-saved-integration.test.js
node --test --test-name-pattern="^reusable mini audit:" tests/rop-audit-rop1-mini-action-pixel.test.js
```

This directory contains the project-owned copy of the Room of Prey native-parity
parallel inspection workflow. The launcher/proxy may fire the workflow and then
forget it; acceptance belongs to `verify-result.mjs`, which audits the returned
result without trusting the workflow's summary counters.

## Pack1 frame ownership, camera and image-bank CPU checks

These browser-free tools compare bounded original ARM calls against the actual
production VM/host/Canvas paths. They do not certify every route, all input
timings, exported 8-bit RGBA, or Android/browser presentation.

Run all 14 reviewed pixel/owner lanes with process isolation (default 3 workers):

```powershell
node tools/rop-audit/rop1-behavior-pixel-batch.mjs --output-dir scratch/rop1-audit-results/behavior-new --workers 3
```

Optional `--native-cache cache.json` takes a map from a supported job name to
its prior audit (or raw native artifact for mainframe/sprite-clip/shake).
Each child revalidates commands, APK/ELF and runtime; changed input preparation
requires a fresh run. Omitted entries run fresh. `SCOPED_RESULTS_RECORDED`
means every declared bounded result was recorded, **not** that every result
matched or that the whole game passed. Known differences retain their status.
Run the batch from its own checkout; alternate checkout roots are rejected
because some audited modules use checkout-relative static imports.

```powershell
node tools/rop-audit/rop1-mainframe-cpu-audit.mjs --output scratch/rop1-audit-results/mainframe-new.json
node tools/rop-audit/rop1-cursor-camera-cpu-audit.mjs --output scratch/rop1-audit-results/cursor-camera-new.json
node tools/rop-audit/rop1-event-end-cpu-audit.mjs --output scratch/rop1-audit-results/event-end-new.json
node tools/rop-audit/rop1-sprite-bank-cpu-audit.mjs --output scratch/rop1-audit-results/sprite-bank-new.json
node tools/rop-audit/rop1-sprite-clip-cpu-audit.mjs --output scratch/rop1-audit-results/sprite-clip-new.json
node tools/rop-audit/rop1-shake-pixel-cpu-audit.mjs --output scratch/rop1-audit-results/shake-new.json
node tools/rop-audit/rop1-entry-pixel-cpu-audit.mjs --output scratch/rop1-audit-results/entry-new.json --shots 27,35,103,107 --shot-frames 6,9,10,11
```

- MainFrame is a 1,004-process counter seam with no original render claim.
- Event retirement checks 15 map entries, 180 complete frames, native reset
  calls, held framebuffers and counter phases. The pixel harness never feeds
  native state into the product; cursor substitution is a separate diagnostic.
- Sprite clipping includes ordinary MI and packed GM witnesses, plus the old
  clip as a negative control. Other owners keep independent clips.
- Effect bank compares null/reuse/release/reload, not an arbitrary ID blacklist;
  PNG gamma opt-in is limited to the Pack1 map-sprite host.
- Shake compares actual map103 process/render cycles and camera heap offsets;
  missing renderer delivery and late terminal zero are independent negative
  controls. Logical camera, still show-box and flashlight masks keep separate
  coordinate ownership.
- Optional screenshot frames must be distinct integers within the requested
  frame count; the default remains first/last. All output paths must be fresh.
- Freeze shared sources before a final run. Parallelize independent CPU jobs,
  but run software-Canvas globals sequentially within each process. Do not
  overlap full test suites because their build tests share `dist/`.

## Pack1 byte corpus and fast parallel recheck (2026-09-27)

`rop1-recheck-batch.mjs` now runs 26 declared Pack1 audits with up to four
independent local processes. The measured long tasks start first. The new
`rop1-byte-corpus-fast-audit.mjs` worker compares all 522 original APK VFS
payloads byte-for-byte with their retained raw dumps. It independently
regenerates and compares the exact bytes of six served JSON files, checks 56
runtime text entries against four original CP949 banks, and accounts for all
235 non-media records. The four source-only text banks, non-touch catalog
variant, and VFS name list are retained source data, not gameplay parity.

The current checked data result is 522/522 raw records and 6/6 JSON files
equal, with zero unmatched data records. Existing image/audio checks remain
separate. The 26-job run still reports known game differences and does not
claim full behavior, display, audio or Android parity. See
`docs/rop1-bytewise-parallel-review-2026-09-27.md` for scope and evidence.

```powershell
node tools/rop-audit/rop1-recheck-batch.mjs --root . --output-dir scratch/rop1-audit-results/byte-recheck-next --workers 4
```

## Pack1 personally reviewed process batch, asset census and slate pixels

### Original ARM CPU and complete Pack1 content inventory (2026-09-23)

The new CPU lane executes the hash-pinned APK's ARM32 game/renderer instructions
using Unicorn2.1.4, not translated game rules. Unknown host calls, invalid memory,
instruction/time budget exhaustion and source/runtime drift fail closed. The
JSON command interface refuses execution of data symbols and writes outside
declared data objects (in particular it cannot patch original code).
UM resources, a240x400 RGB565 display, bounded libc/zeroed bump allocator,
clock, in-memory MX storage and MC audio request receipts are EXPLICIT adapters.
This is not Android, native heap behavior, actual sound or OS lifecycle proof.
Bulk libc traces are bounded: first2048 plus non-bulk calls up to10000 receipts,
with all calls counted by name and fed into an ordered SHA256 digest. The hard
execution limit is10million host calls per job; reaching it stays INCOMPLETE.
Copy `.analysis/records` too: the original keyword corpus is stored there and
is independently hash-sealed by the notebook auditor.

Optional ignored local runtimes (not project production dependencies):

```powershell
$ropAuditPython = (node tools/rop-audit/run-native-elf.mjs --probe | ConvertFrom-Json).python
uv pip install --python $ropAuditPython --target .analysis/rop1/unicorn-runtime 'unicorn==2.1.4'
npm install --prefix .analysis/rop1/canvas-runtime --save-exact --ignore-scripts --no-audit --no-fund @napi-rs/canvas@1.0.9
```

The ELF probe requires pyelftools0.33 (see native ELF section below). CPU evidence
records Python, Unicorn, pyelftools and loaded Python/native-library hashes both
before and after execution. Software Canvas evidence pins wrapper JavaScript,
package JSON, native raster binary and ICU data; runtime mutation is rejected.
Current reviewed host is Windows x64. No browser or delegated agents are used.

```powershell
node tools/rop-audit/rop1-text-cpu-audit.mjs --root . --output scratch/text-NEW.json
node tools/rop-audit/rop1-scene-cpu-audit.mjs --root . --entry --output scratch/entries-NEW.json
node tools/rop-audit/rop1-entry-pixel-cpu-audit.mjs --root . --output scratch/entry-pixels-NEW.json --shots 0,19,24,43
node tools/rop-audit/rop1-title-cpu-audit.mjs --root . --output scratch/title-NEW.json
node tools/rop-audit/rop1-ui-cpu-audit.mjs --root . --output scratch/ui-NEW.json
node tools/rop-audit/rop1-alpha-cpu-audit.mjs --root . --output scratch/alpha-NEW.json
node tools/rop-audit/rop1-all-endings-review.mjs --root . --output scratch/endings-NEW.json
node tools/rop-audit/rop1-route-branches-review.mjs --root . --max-states 50000 --output scratch/branches-NEW.json
node --test tests/rop-audit-rop1-cpu-corpus.test.js tests/rop-audit-rop1-story-route-review.test.js
```

Text enumerates all3960 original map strings; entry enumerates all71 original
maps including unused map6. `--entry` calls actual `onMsgMapLoaded` (C0) before
12 active-owner frames; it is a supplied-loader smoke, not normal-play or web
pixel equality. The optional pre-C0 scene probe deliberately defers C0 and can
hit invalid intermediate sprites43/48; such results are NOT gameplay bugs.
The separate entry-pixel tool supplies every map ID to the normal native/web
loaders, runs12 frames per map, and compares native RGB565 with the production
VM/scene painter through software Canvas. Original CPU jobs run in three
processes; source, APK, tool, native evidence and optional PNG hashes are
sealed. It models web tick, dialogue reveal, paint acknowledgement and sprite
phase, but not the full host effect/audio/timer/DOM owners, exact physical time,
route-earned state or browser/Android composition. Treat a nonzero pixel count
as a scoped scene comparison, not a count of distinct product defects. A new
output path is required for each run. The reviewed 2026-09-27 result and paired
screenshots are listed in `docs/rop1-behavior-pixel-review-2026-09-27.html`.
Title covers42 frames; UI covers113 startup/menu and49 minigame frames. Mini
LoadRes already initializes; key release follows render-owned key consumption.
Gamma removal and post-paint outer-band additions are memory-only diagnostic
controls, never production fixes. Alpha sweeps256 values over six color pairs.

All18 ending routes use actual acquired-state web VM/rule inputs; timer endings
0/8 supply expiry only after the actual script starts a timer. Historical input
plans are regression stimuli, never an independent native oracle. Branch forks
cover maze/late-room inspect, choice and edge controls, with a declared state
budget; a nonempty queue remains INCOMPLETE and must not be called exhaustive
input-space closure. The complete content inventory and scoped checks do not
imply every possible player action sequence or whole-game APK equivalence.

Use an exact-commit detached audit worktree when other packs are changing:
the existing fingerprint intentionally seals the whole source tree. Copy and
hash-verify ignored original inputs/assets; never package or overwrite the dirty
main worktree. Development/imported native evidence remains visibly INCOMPLETE.

`rop1-recheck-batch.mjs` reruns the25 direct tools in1..4 local Node processes
(default3). No agents, provider/proxy sessions or browsers are launched.
The25 sealed results are scoped evidence, NOT25 passes or full-pack parity.
Each artifact keeps its differences, source/tool pins and unchecked scope.
Existing output directories are refused. Only the exact legacy Pack1 minigame
schema/native hash receives a pack-field adapter; its artifact is unchanged.

`rop1-assets-fast-audit.mjs` independently enumerates the APK VFS before comparing
the served manifest:522 records,707 image occurrences and20 Ogg streams.
Packed pixels and PNG/audio byte preservation do not prove final display,
audio decoder/output or normal story reachability.

`rop1-slate-render-fast-audit.mjs` connects original packed art and personally
reviewed ARM draw order to the mounted painter. Its strict software raster
actually clears/blits pixels and captures swallowed errors.18 input-earned
layouts compare changed/idle frames within the120x146 slate picture, not the
whole Android/browser screen. Source/state/time limitations stay in each result.

`rop1-font-fast-audit.mjs` independently composes all2350 Korean and95 ASCII
glyphs from original APK tables, then checks served data and the real glyph
painter's mask/advance/baseline. This does not certify whole text layout/color.

`rop1-mini-popup-fast-audit.mjs` reads all20 original linked strings and reviewed
ARM H2 layout. Actual app/view controls earn17 popups and record24 text calls.
The current system-font/wrap/semicolon discrepancy is one shared cause, not24
bugs. DOM/canvas/clock are controlled and image assets are absent; there is no
native CPU, device or final system-font pixel claim. Original text is not cut
by the24-character limit. Unexpected paths fail closed instead of passing.

`rop1-mini-art-fast-audit.mjs` loads77 original image occurrences and independently
parses all9 mini sprites. It checks751 conditional picture packets and936 lock
hold frames. Background IDs5/6 use map22 instead of25; the repeat frame draws
post-repeat digits before the original draw phase. Native CPU/full-frame pixels,
native OS cadence and input-earned whole story are not claimed. A memory-only
control moves the real repeat block after drawing without changing its counters.

`rop1-story-route-review.mjs` is a SEPARATE web-model regression review, not one
of the25 native-derived parity tools. It starts fresh and replays155 acquired
item/transfer/combine/hit-tested scene/edge/minigame actions through ending1.
Results come from actual rule dispatches, including slate return, never a supplied
win or teleport. Recorded VM sites must belong to the byte-certified71-map corpus.
Historical web tuples, supplied paint receipts and clock are not native oracles;
MODEL_ROUTE_REPLAYED is deliberately not a parity PASS. Existing output is refused.

```powershell
node tools/rop-audit/rop1-recheck-batch.mjs --root . --output-dir scratch/rop1-audit-results/recheck-NEW --workers 3
node tools/rop-audit/rop1-assets-fast-audit.mjs --root . --output scratch/rop1-audit-results/assets-NEW.json
node tools/rop-audit/rop1-slate-render-fast-audit.mjs --root . --output scratch/rop1-audit-results/slate-render-NEW.json
node tools/rop-audit/rop1-font-fast-audit.mjs --root . --output scratch/rop1-audit-results/font-NEW.json
node tools/rop-audit/rop1-mini-popup-fast-audit.mjs --root . --output scratch/rop1-audit-results/mini-popup-NEW.json
node tools/rop-audit/rop1-mini-art-fast-audit.mjs --root . --output scratch/rop1-audit-results/mini-art-NEW.json
node tools/rop-audit/rop1-story-route-review.mjs --root . --output scratch/rop1-audit-results/story-route-NEW.json
node --test tests/rop-audit-fast-rop1-assets.test.js tests/rop-audit-fast-rop1-slate-render.test.js tests/rop-audit-pack1-recheck-batch.test.js
```

Korean reports: [slate render](../../docs/rop1-slate-render-direct-audit-2026-09-23.md),
[assets/batch](../../docs/rop1-assets-and-recheck-audit-2026-09-23.md),
[font/popup](../../docs/rop1-font-popup-direct-audit-2026-09-23.md),
[credits line-count review](../../docs/rop1-credits-linecount-review-2026-09-23.md),
[mini art and pause handoff](../../docs/rop1-mini-art-and-pause-report-2026-09-23.md),
[remaining ledger](../../docs/rop1-remaining-audit-ledger-2026-09-23.md).

Device connection is NOT a prerequisite for these source/resource and
non-browser audits. Actual Android/OS/audio execution remains a separately
labelled evidence class, never an assumed result or a reason to stop the rest.

## Pack1 earned minigame exits and timeout boundary

`rop1-mini-exit-fast-audit.mjs` binds all 71 original map records and seven
opcode19 sites. Original C0/trigger functions are unchanged: supplied prior
inventory/event bits/route count plus explicit room entry reach the real VM's
minigame wait. Actual mounted view controls earn six success types, four failure
types and slate return, then actual host functions reload the origin and execute
its original followups. All of those run with and without an armed timer; seven
interactive timeouts make 29 regular rows. DOM/canvas/audio/room painting are
doubles, mini art is absent, and this is NOT a fresh-game physical route.
Armed rows supply the original map17/F26 timer5 opcode in isolation through the
real VM and host effect handler, keeping both clock owners coherent before the
supplied elapsed time. They do not claim that timer-start story path was played.

Separate 56-row writer fixtures cover all IDs/outcomes and preexisting own bits,
including unreachable slate success, plus ignored untrusted flag/origin fields.
They must not be represented as 56 played games. Thirty result boundaries and
fourteen instruction boundaries expose one paused-zero expiry cause, with +1ms
controls. Initial folded gas and result-before-host-check ordering are supplied;
native conditional behavior comes from personally reviewed, pinned ARM, not a
native CPU/device timing run. Results retain that limitation.

```powershell
node tools/rop-audit/rop1-mini-exit-fast-audit.mjs --root . --output scratch/rop1-audit-results/current-mini-exit-NEW.json
node tools/rop-audit/rop1-mini-exit-fast-audit.mjs --root scratch/rop1-audit-3e3410d --output scratch/rop1-audit-results/frozen-mini-exit-NEW.json
node --test tests/rop-audit-fast-rop1-mini-exit.test.js
```

Run roots in independent processes, concurrently if desired. Existing output,
unreviewed ELF and same-process cached-root reruns are rejected. Source/tool
drift and unsealed runs remain INCOMPLETE; full pack parity is always NOT_PROVEN.
Exit0 means checked domains match, exit1 means differences, exit2 is invalid or
incomplete execution. The 27 regression tests keep ordinary and boundary flows,
synthetic writer states, source guards and scope disclaimers separate. See
`docs/rop1-mini-exit-direct-audit-2026-09-23.md` for the Korean report.

## Pack1 production opening, timer resource and fit follow-up

`rop1-opening-resource-fast-audit.mjs` binds 71 original map records, calls the
actual `enterGame`, and replays fresh/cycle normal and first-delay-skip paths
through maps105/106 to idle map0 without replacing entry scripts. UI/audio
owners are doubles; dialogue acknowledgements, render receipts and the cycle
unlock are supplied. This is not native frame/pixel/audio parity.

The actual host `mountMinigame` and view run IDs0..6 with five supplied timer/image
states. Both the dynamic painter import and host image Promise can produce font
fallback draws. The record distinguishes canvas commands from presented frames:
it does not assert a visible first-frame flicker or a measured loading duration.
The no-timer control draws nothing. A rejected Promise's persistent fallback is
a fault-injection result, not a universal gameplay condition.

The v4 fit proof reads the pinned Pack1 APK's actual classes.dex, resolves its
GameSurface method and Math.min(FF)F reference, and compares six equal-input
geometries. The CSS candidate's base-rule premise is refuted by a later `100vh`
declaration; this is not a browser layout/safe-area/toolbar test. Use the common
original APK explicitly when a frozen source tree does not contain it.
The container pins now target v6; the retained v4 host fit parser awaits W3/W5:

```powershell
node tools/rop-audit/rop1-opening-resource-fast-audit.mjs --root . --output scratch/rop1-audit-results/current-opening-resource-NEW.json
node tools/rop-audit/rop1-opening-resource-fast-audit.mjs --root scratch/rop1-audit-3e3410d --apk roomofprey1_64bit_v6.apk --output scratch/rop1-audit-results/frozen-opening-resource-NEW.json
node --test tests/rop-audit-fast-rop1-opening-resource.test.js
```

Run each source in a separate process, concurrently if desired. Output must be
new; unreviewed APK/ELF, source/tool drift, cached same-root reruns and incomplete
candidate rows fail closed. Exit1 preserves differences, exit2 signals incomplete
or invalid execution. Whole-pack parity always remains `NOT_PROVEN`. The 25 tests
also compare 360,000 hundredth display values plus ten millisecond boundaries
with an independently transcribed native timer formatter. Full Korean findings:
`docs/rop1-opening-resource-direct-audit-2026-09-23.md`.

## Why the original workflow was not accepted

The archived `rop1-full-audit-wf_62b0423b-2d6.js` run produced 21 finder
results and 130 findings. Its implementation then used `slice(0, 12)`, so two
findings from the 14-item surface were never scheduled for verification. The
journal also contains 283 starts, 125 failures, and 120 started keys that never
produced a result. Failed verifier slots were removed with `filter(Boolean)`, so
the final counts could look complete while evidence was missing.

The old workflow also read a live, concurrently edited worktree and depended on
an absolute Python path plus a helper in a temporary Claude directory. Its
result is useful as a lead inventory, but it is not a complete current-source
certification.

## Files

- `rop1-full-audit.workflow.js` — Claude workflow source. It runs finders and
  verifiers with four rolling worker lanes, retries a failed agent once, verifies findings
  in same-surface batches of at most four, and preserves every failed slot.
  `blocker` and `major` findings receive an independent second vote; a vote
  disagreement returns `INCOMPLETE` for direct review. Finder output has no
  arbitrary finding cap, and an empty `coverage.checked` or any
  `coverage.not_checked` entry also keeps the run incomplete.
- `pack-config.mjs` / `generate-workflow.mjs` — pack-specific scopes and native
  paths for Packs 2, 3 and 4, generated from the same tested workflow engine.
  Packs 2/3 have 21 responsibilities; Pack 4 adds a separate battle/QTE owner.
  Generated results identify the pack explicitly; the result gate rejects a
  different or missing pack ID for non-Pack-1 runs.
- `source-fingerprint.mjs` — fingerprints HEAD, relevant tracked/untracked
  changes, ignored extracted Pack assets, prior audit records, and the native
  binary. The workflow computes it once before and once after the run instead
  of making every agent hash the same tree twice.
- `native_elf.py` — project-local ARM ELF reader/disassembler.
  Its GOT resolver follows the ADD source register to the matching literal
  load. A previous nearest-load heuristic could accidentally use the adjacent
  GOT-slot load, returning an incorrect global address. Conditional/clobbered
  definitions and intervening control flow now fail closed. The `table`
  argument is the CMP address before ADDLS, not the ADDLS address itself.
- `run-native-elf.mjs` — locates a Python interpreter that has Capstone and
  launches the helper without a user-specific path.
- `rop1-minigame-fast-audit.mjs` — a deterministic, browser-free partial audit
  of finite minigame rule/input domains. It reads tables from the reviewed ARM
  binary and compares independently transcribed native rules with the actual
  port modules. Unknown binary hashes, source drift, and cached same-process
  reruns cannot receive a matching verdict.
- `verify-result.mjs` — independent result gate. It recomputes coverage,
  batch/vote correspondence, verification counts, unique IDs, and source
  identity. It also fingerprints the audited worktree itself; stale results,
  omissions, duplicate verdicts, and source drift exit 1. Schema-v2 results
  remain accepted so an older in-flight run can still be audited.
- `recover-workflow-result.mjs` — offline recovery from the full Workflow task
  `.output` JSON when the launcher could not save its result. It preserves the
  original payload, records input/tool hashes, and independently checks the
  frozen source. It never resumes a provider session or fills a missing seal.

## Offline result recovery and incomplete accounting

Use the full `.output` file named by a completed Workflow notification, not
its possibly abbreviated `<result>` text or an individual journal row:

```powershell
node tools/rop-audit/recover-workflow-result.mjs --input <full-task.output> --root <frozen-worktree> --pack 1 --output <new-recovered-result.json>
node tools/rop-audit/verify-result.mjs <new-recovered-result.json> --root <frozen-worktree> --pack 1
```

The recovered envelope retains `result` without editing candidates, failed
votes or source guards. Logs and agent prompts outside that payload are not
copied. The new file must not exist. Exit 1 preserves an incomplete result;
exit 2 means export failed. A current fingerprint matching the initial one
does **not** fill the original end-of-run observation gap.

Missing/invalid guard measurements are `UNVERIFIED`, not proof of drift. Only
two valid differing hashes imply drift. The updated workflow emits
`SOURCE_UNVERIFIED` when its final measurement is missing; historical raw
labels are preserved by recovery and interpreted independently by the gate.
Confirmed/refuted/uncertain totals require the full valid agreeing vote set,
including any mandatory high-risk second vote and matching finding IDs.
An incomplete primary verdict, a forged `COMPLETE` flag or disagreeing votes
cannot inflate those totals. These are provider-review counts, not the main
auditor's final game-parity verdicts.

## Why v3 is faster and stricter

The archived run had 21 finders and 130 findings. One verifier per finding
would require 151 calls before adding source guards. With the
actual per-surface distribution, four-finding batches need 41 primary verifier
calls. The 28 reported `blocker`/`major` findings need 12 independent secondary
batches. Total planned calls become 76: 21 finders + 41 primary batches + 12
secondary batches + 2 source guards, 49.7% fewer calls than that 151-call
unbatched comparison. This is a scheduling simulation, not a measured end-to-end
speedup. The old capped run planned 149 calls (21 finders + 128 verifiers).

Worker lanes now take the next item immediately when free. The earlier
four-at-a-time wave waited for its slowest member before starting another
four, leaving finished lanes idle. A controlled regression test verifies that
item 5 starts while item 1 is still pending, with at most four active agents.
The running frozen v3 audit is not interrupted or rewritten by this change.

On the current tree, one complete source fingerprint takes about 0.53 seconds.
Moving from two hashes per agent to two hashes per run removes roughly 157
seconds of repeated hashing from a 149-agent run before accounting for disk
contention and tool-call overhead.

## Use

Workflow files are pinned to LF by the repository's `.gitattributes`. A Windows
checkout with `core.autocrlf=true` previously converted them to CRLF, causing
the Workflow `scriptPath` expansion to fail input validation before any audit
agent started (`script contains control characters`). A background-session ID
therefore proves only launch submission; inspect the saved result before
claiming the audit ran. The checkout regression test exercises Git's actual
working-tree filters with `core.autocrlf=true`.

The workflow file uses Claude workflow globals (`agent`, `parallel`, and
`log`), so load `rop1-full-audit.workflow.js` through the workflow launcher
with this repository as its working directory. It is not a standalone Node
program.

Preflight the native reader:

```powershell
node tools/rop-audit/run-native-elf.mjs --probe
node tools/rop-audit/run-native-elf.mjs --bin .analysis/rop4/native/libroomofprey1.arm32 sym MiniGame_
```

The native `.arm32` and extracted `public/assets` inputs remain intentionally
gitignored; they must already exist locally. Set `ROOMOFPREY_PYTHON` if the
automatic probe cannot find a Python installation with the `capstone` module.

Save the workflow's returned JSON outside the source tree (for example under
`scratch/`) and audit it:

```powershell
node tools/rop-audit/verify-result.mjs scratch/rop1-audit-result.json --root .
```

Run the gate from the audited worktree, or pass that worktree with `--root`.
Exit code 0 and `status: COMPLETE` mean every configured surface and every
reported finding has the required same-source votes. `UNCERTAIN` is a recorded
verdict, not a missing result. Any failed agent, duplicate ID, missing batch
member, high-risk vote disagreement, count mismatch, stale result, or source
drift returns `INCOMPLETE` and exit code 1.

## Packs 2, 3 and 4

Generate outside the frozen source tree, after creating the output directory:

```powershell
node tools/rop-audit/generate-workflow.mjs --pack 2 --workers 2 --output scratch/rop2-next.workflow.js
```

Use the generated file with the same Workflow launcher and a frozen worktree
containing that pack's native binary, extracted assets and prior records. The
generator emits LF directly and refuses to overwrite a file. The shared
engine boundary and result schema are checked before generation, so a template
change cannot silently produce a partially rewritten workflow. Pack 1 keeps
its more detailed dedicated workflow.

```powershell
node tools/rop-audit/verify-result.mjs scratch/rop2-result.json --root scratch/rop2-frozen --pack 2
```

`--pack` selects both the expected responsibilities and the source fingerprint's
native/assets scope. Do not verify Pack 2/3/4 JSON with the Pack 1 default.
Limit total simultaneous provider work when launching multiple packs; a worker
count is per workflow, not a global provider semaphore. Missing scope remains
`INCOMPLETE`; a `COMPARED` entry in an old census is never accepted as a match.

## Fast finite-domain minigame pass

Run against the same frozen worktree used by the parallel audit:

```powershell
node tools/rop-audit/rop1-minigame-fast-audit.mjs --root scratch/rop1-audit-3e3410d --output scratch/rop1-audit-results/3e3410d-fast-new.json
```

The output file must not exist. Exit 0 means only the declared domains matched;
exit 1 means differences or incomplete source certification; exit 2 means the
tool failed before producing a complete report. Always read the JSON status.
Run each audit in a new Node process; ESM caches are not fresh-source evidence.

This pass enumerates 9! puzzle boards and every valid cell action, every integer
point on the 240x400 puzzle input surface, every lock code and digit transition,
steam stage combinations and heat thresholds, wall hit equivalence classes,
and slate clamp positions. Its oracles are reviewed ARM control-flow
transcriptions, not native CPU execution. The entire reviewed binary is pinned
by SHA-256; a different binary requires a fresh oracle review.

The report always says `full_minigame_parity: NOT_PROVEN`: it does not cover
pixels/fonts, audio, event/frame scheduling, host/VM return paths, steam timing,
or native out-of-board memory effects. Synthetic exhaustive states are not
end-to-end player routes. Do not replace the parallel audit or direct review
with a large case count. The source fingerprint also covers nonstandard native
binary names (including `guest3.arm32`) and the shared Pack 4 native mirrors.
All files in the selected pack's native-input directory are included, so an
unchanged ELF cannot hide changes to original DEX or packaged data beside it.
Original extracted archives under `.analysis/ropN/analysis/` are also included,
including Pack 4's binary `analysis/records` input to scene/UI proofs.

Pack 3 also has a narrow deterministic pass:

```powershell
node tools/rop-audit/rop3-minigame-fast-audit.mjs --root scratch/rop23-audit-c9cb02e --output scratch/rop23-audit-results/pack3-fast-new.json
```

It enumerates the bulb puzzle's four variant tables, every binary board,
selection and attempts value 0..5, plus 275 integer keys. It separately checks
all gauge values 0..100 for slots 6..9 through the actual registry, draw planner
and Canvas painter, with dimension-only art stubs. Thus a passing logic domain
does not hide a failing draw-call domain. Some seeded states are unreachable;
the report explicitly separates them from its three-OK engine-level example.

The oracle pins Pack 3's whole reviewed ELF, reads native tables via PT_LOAD,
and checks ARM branch PC+8/sign extension and the integer-division constant.
The CLI checks source fingerprints before/after and both tool file hashes.
It uses the same exit codes and no-overwrite rule as the Pack 1 pass. It does
not certify native CPU execution, real pixels, blend-table colors, all gauge
transitions, host routes, or unlisted minigames; full parity stays `NOT_PROVEN`.

## Pack 1 audio-selection host seams

```powershell
node tools/rop-audit/rop1-audio-fast-audit.mjs --root scratch/rop1-audit-3e3410d --output scratch/rop1-audit-results/audio-next.json
```

This pass compares 423 synthetic combinations of map headers, prior owners,
entry and mid-room BGM conditions, and an options-return restart control. It
extracts the actual `gameStep`, effects consumer and audio-owner functions,
uses the real VM and manifest lookup, and replaces only media/display/gesture
I/O. It pins the reviewed original ELF and checks source and tool stability.
Raw and LF-normalized extracted-function hashes are recorded separately.

The original oracle distinguishes `_bgmIdx`, `_iBgIdx` and the current clip
index. In particular, options-return restart is a control, not an assumed bug.
The complete static condition census records entry/non-entry BGM sites: do
not call a synthetic non-entry case a player-visible defect without a real
route. The report always says `full_audio_parity: NOT_PROVEN`; there is no
audio decoding, native CPU execution, browser playback or complete menu/input
route coverage. The same fresh-process, no-overwrite and exit-code rules apply.
See `docs/rop1-audio-direct-audit-2026-09-22.md` for direct native evidence,
the refuted candidate, boundaries and rerun results.

## Pack 1 mounted-input pass

```powershell
node tools/rop-audit/rop1-input-fast-audit.mjs --root scratch/rop1-audit-3e3410d --output scratch/rop1-audit-results/input-next.json
```

This non-browser pass exercises the real mounted view/controller/session. It
extracts seven DOM/clock-double declarations from the existing view test by
AST; it does not import that test file or register its tests. The complete
shim and normalized declaration hashes are recorded and checked for drift.
Temporary DOM globals are restored in `finally`, including on a failed run.

The 288,127 comparisons cover root-key popup acknowledgement, all integer
lock hit-map points/columns, mounted frame overlap actions, ID6 arrow holds,
slate acceleration boundaries, and second-key handling during held actions.
These are six domains representing five candidate causes, NOT 288,127 play
routes or one defect per mismatch. Result popups and interior slate positions
are explicitly seeded fixtures; ID3 result reachability is not certified.

The shim has no native focus/button activation, CSS hit-testing, or document
capture-order emulation. Assets/pixels, actual device input, original CPU
execution and exact refresh/OS-repeat timing remain outside its scope. In
particular, IDs4/5 hold observations are web positive controls, not proof of
matching original repeat cadence. The reviewed ELF pin, source/tool/shim
guards, fresh-process rule, no-overwrite outputs and exit codes remain in
force. Full minigame parity always stays `NOT_PROVEN`.

## Pack 2 balance / timer / shared-gate pass

```powershell
node tools/rop-audit/rop2-minigame-fast-audit.mjs --root scratch/rop23-audit-c9cb02e --output scratch/rop23-audit-results/minigame-next.json
```

The Pack 2 pass reads the timing variants directly from reviewed ARM branch,
MOV and ADD words, not from the port's slot metadata or old prose. In the
original, slot4 selects the short 25s/3-glyph variant and slot8 the 40s/5-glyph
variant. Schema v2 explicitly separates native and port durations in host
traces; the initial v1 development output reused port duration and is superseded.

It closes the native-derived Balance state graph (slots6/9), then compares
each reachable pos/mode with real registry input and tick handling. Shared
popup gates cover ten slots, three seeded phases and 275 keys. Exit tables
are read from original bytes. Countdown boundaries separately compare the
original displayed-zero-seconds rule and the final-position verdict order.

Two real host functions are extracted by AST, hashed, and executed with only
unrelated UI/audio/room services stubbed. A controlled 50ms clock demonstrates
cursor/phase traces through the actual registry and draw planner. It is not
proof of native wall-clock cadence or full game-route reachability. A static
156-scene census records the twelve op20 launch sites without claiming replay.

Schema v2 checks 1,317,410 combinations; mismatches are not distinct defects.
Frozen/current source guards, reviewed ELF pin, fresh-process and no-overwrite
rules apply. Full minigame parity remains `NOT_PROVEN`: touch surfaces, most
other family play rules, Timing per-glyph animation, pixels and full host
teardown/re-entry still need separate comparison. See the Korean direct-audit
report for the current findings and exact evidence boundaries.

## Pack 2 Timing glyph / painter / key follow-up

```powershell
node tools/rop-audit/rop2-timing-fast-audit.mjs --root scratch/rop23-audit-c9cb02e --output scratch/rop23-audit-results/timing-next.json
```

This directly reviewed pass follows per-glyph counters and the original
base-plus-overlay draw order. It independently walks the pinned original
sprite payload to exact EOF, compares valid-position key rules, then runs
three extracted real host functions with the real registry, art validator,
planner and painter. Recorded Canvas calls use manifest-size transparent
surfaces: no original pixels, raster equivalence or real-time cadence claim.

There are 125,920 declared comparisons. Seeded states are written through the
native calloc(0x64) byte block (Timing_pressKey @0x6430c offsets) that the port
executes, never only through its read-only snapshot fields. Host loops follow
the rop2Pump order: a key only latches (MiniGame_KeyPressed @0x640d4), the next
50ms slice runs KeyProc then Timing_Render, and the paint shows that frame.
The ID4/8 variants themselves are decoded by the minigame pass above.
Internal NOKEY(-9999) injection is kept separate from user-visible findings.
Round rollover, native out-of-bounds keys, browser keydown mapping, touch walks
and complete routes are not certified. Source/tool seals, no-overwrite outputs,
fresh-process requirements and `full_minigame_parity: NOT_PROVEN` apply.
See `docs/rop2-timing-glyph-direct-audit-2026-09-22.md` for direct ARM evidence,
the two confirmed difference groups and the remaining boundaries.

## Pack 2 touch-grid / actual input delivery pass

```powershell
node tools/rop-audit/rop2-input-fast-audit.mjs --root scratch/rop23-audit-c9cb02e --output scratch/rop23-audit-results/input-next.json
```

This directly reviewed pass compares all 240x400 integer points for 61 explicit
slot/popup/cursor contexts, plus a separately labelled helper-only outer ring.
It reads Digi tables from the pinned ELF and models native zone order, inclusive
edges and first-pending-key semantics. Ana can attempt both left and right posts
in an overlap; only the first survives. The oracle does not reuse port hit maps.

Eight actual host functions and the unique minigame document-keydown callback
are AST-extracted, hashed and executed. Pointer delivery includes the primary
button and async busy wrapper, coordinate conversion, router and real registry.
The 23,957 boundary/centre cases compare pre-reducer key/cursor, not every family
rule. Busy/primary controls prevent bypassing the wrapper from being mistaken
for a mobile multi-touch reproduction. Identity CSS geometry is a test fixture.

An independent native digit/latch oracle compares single, two/three-before-frame
and frame-separated keyboard sequences against actual keydown and frame seams.
The 5,960,085 comparisons are finite-domain cases, not full player routes or
distinct defects. See `docs/rop2-input-direct-audit-2026-09-22.md` for findings.

Native CPU/device execution, actual event cadence, upstream Android dispatch,
CSS hit-testing, keyup delivery, touch/key competition, multi-pointer holds,
post-result teardown, pixels and audio are not certified. Seeded popup/cursor
states are not reachability proofs. Source/tool seals, fresh-process and
no-overwrite rules apply; full minigame parity remains `NOT_PROVEN`.

## Pack 2 Ana / Digi / Clock / Puzzle core and real-pump rendering

```powershell
node tools/rop-audit/rop2-family-fast-audit.mjs --root scratch/rop23-audit-c9cb02e --output scratch/rop23-audit-results/family-next.json
```

This independently ARM-reviewed pass separates post-frame core rules from
render-consumed tokens. Its 662,255 cases cover selected Ana control contexts,
all four-digit verdict vectors, all Digi entered prefixes, Puzzle cursor/pickup
contexts and one-swap neighbours, valid Clock answer geometry, seeded draw
states and actual keydown/pump/painter timelines. It reads original statics and
the pinned Ana sprite wire. Full16! Puzzle permutations and all saves are not
enumerated. Core comparisons exclude animation and recovery fields only because
those are independently checked by failing draw/next-frame-pickup domains.

Eleven actual host functions plus the unique keydown callback are extracted by
AST. In particular, the real rAF pump decides tick-before-paint ordering; the
test does not replace that order with a manually favourable paint/tick loop.
The callback only latches (the product key latch, MiniGame_KeyPressed
@0x640d4); the next slice's KeyProc consumes it before the renderer. The Ana
oracle keeps the row marks on every spin frame (0x6794c -> 0x67894) and lands
the OK verdict on the following Ana_Render (0x67958); Puzzle cursor and held
band are compared as the native DM_FillRectBlendingRGB rects (0x65598,
0x668a0).
Controlled timestamps and transparent dimension-only art are not browser/native
CPU execution, measured native cadence or original-pixel fidelity.

Final v3 result filenames use schema_version1. Earlier v1/v2 development reports
counted an independent-row reorder as one extra difference. The final comparison
retains within-row/within-cell order and complete raw trace sequences, while
excluding that non-overlapping reorder from the mismatch count. Full parity
remains `NOT_PROVEN`; original ELF/source/tool pins, no-overwrite evidence and
fresh-process rules apply. See `docs/rop2-family-direct-audit-2026-09-22.md` for
four difference groups, native addresses, precise domains and pending geometry.

## Pack 2 Puzzle primitive arguments / Digi clip geometry

```powershell
node tools/rop-audit/rop2-primitive-fast-audit.mjs --root scratch/rop23-audit-c9cb02e --output scratch/rop23-audit-results/primitive-next.json
```

The main-reviewed pass follows BOTH caller stores and callee stack offsets.
DM's stack+0 is height, +4 is blend mode, +8 is RGB: the held tile is 34x34
mode 3, not 34x3. Puzzle cursor uses eight two-color mode 4 rectangles. Digi's
width stays in r3=12 and height arrives on stack=16, refuting the size suspicion.
Native mode indices and signed multiply-high division constants are ELF-derived;
the shared web blend helper is a separate matching control, not painter proof.

The 3,976 finite cases replay selected actual planner ops through the actual
painter: two shared blend modes over 32x32 inputs, 16 cursor cells, 16x17 held
contexts and 820 entered prefixes per Digi slot. Only primitive arguments/styles
or clip boxes are recorded. Full frame/host order, real images, browser raster
rules, alternate equivalent drawing APIs and Digi blend fidelity are NOT proven.
The prior family pass remains separate. See the Korean direct evidence and
two findings in `docs/rop2-primitive-direct-audit-2026-09-22.md`.

Original ELF/opcode pins, source/tool seals, fresh-process roots and no-overwrite
output rules apply. Unsealed runs are INCOMPLETE; full parity is NOT_PROVEN.

## Pack 2 Digi screen blending with original image pixels

```powershell
node tools/rop-audit/rop2-digi-blend-fast-audit.mjs --root scratch/rop23-audit-c9cb02e --original-root . --output scratch/rop23-audit-results/digi-blend-next.json
```

This pass pins two original packed records, independently walks their actual
4/8-bit rows/palettes, and compares all eight images against CRC/EOF-validated
served PNG RGBA. It rejects unreviewed flags/count0. `--original-root` explicitly
supplies the read-only original records when a frozen target lacks them; original
input hashes are sealed separately from the target source fingerprint.

The native reference follows mode4/alpha255 through the initialized565 function
pointer and the packed4/8 opaque leaves. The actual selected `imageClip` and
`pressFlash` painter operations run on the existing software Canvas, guarded
against silently accepting new composite modes, fractional alpha or scaling.
There are 6,656 cases: eight source/served image checks, 820 digit prefixes per
slot over four backdrops, and 11 press tokens per slot over those backdrops.

Black is a matching control; gray, white and actual MB01 expose missing screen
composition. Per-backdrop totals and concrete565/RGBA pixel samples are retained.
Repeated scenario-pixel differences are NOT distinct bugs or unique screen pixels.
Only cropped selected ops are tested, not native CPU/browser execution, whole
frames, finger mode11, rotation, lifecycle or full routes. Full parity remains
NOT_PROVEN; source/tool/original-art seals and no-overwrite evidence rules apply.
See `docs/rop2-digi-blend-direct-audit-2026-09-22.md` for the single difference group.

## Pack 3 gauge result phase and actual host clock

```powershell
node tools/rop-audit/rop3-gauge-clock-fast-audit.mjs --root scratch/rop23-audit-c9cb02e --output scratch/rop23-audit-results/gauge-clock-next.json
```

This pass directly pins the original ARM timer/gauge branches and resolves the
clock's PLT relocation to `ftime` (seconds*1000 + millitm). It covers four initial
configurations, 55,550 Press key cases, 36,008 integer-ms expiry cases and 32,724
single-frame gauge cases. Frame comparison uses gauge/popup, separately reporting
internal decay-clock-only differences instead of counting them as game defects.

Eight actual host function/callback bodies are AST-extracted: keyboard down/up,
key conversion, reducer host, slice, pump, frame painter and minigame painter.
Twelve controlled foreground callback traces compare50/100/250ms periods. Two
BFS-derived ordinary-input Release traces start from a fresh intro; no mid-play
gauge/timer injection is used for those examples. Dimension-only art and empty
sprite actions make these host/painter-call checks, NOT pixel or sprite proofs.

The synthetic expiry/decay overlap must not be described as a normal50ms timeout
route. Original CPU/device, browser scheduling, hidden lifecycle, sprite/flash,
full VM return and all gameplay paths remain unchecked. Native models reject
unreviewed input domains and only accept PLAY entry. Source/tool seals, fresh
same-root processes and no-overwrite evidence rules apply; unsealed is INCOMPLETE
and full parity stays NOT_PROVEN. See
`docs/rop3-gauge-clock-direct-audit-2026-09-22.md` for the two difference groups.

## Pack 3 Ana selection lock: generation, rules and drawing

```powershell
node tools/rop-audit/rop3-ana-fast-audit.mjs --root scratch/rop23-audit-c9cb02e --output scratch/rop23-audit-results/ana-next.json
```

This main-reviewed ARM reference covers slots0/13/14/15. A BFS closes the legal
PLAY graph on386 selection masks times12 cursor/submit states. The pass runs
5,095,200 actual reducer key cases and compares all5,040 ordered unique answers
against all386 masks. Another5,400 bounded raw RNG prefixes check four-digit
uniqueness, not RNG distribution or merely different draw order.

The original Y and separate cursor-X tables are GOT-resolved; selected image
calls use map DPY45 at logical240x400, not the screen center. A pinned original
record supplies29x24/16x12 dimensions. PNG checks are IHDR-only, not decoded
pixel parity. The actual mount environment is AST-inspected, not executed.

One VM-derived slot0 answer and three static answers feed four fresh actual
keyboard/pump/painter routes, stopping at the result popup. Static occurrences are rechecked against four
original script records. Full source/tool seals, fresh-process and no-overwrite
rules apply; unsealed is INCOMPLETE and full parity remains NOT_PROVEN.
CPU/device execution, pixels/cursor transforms, all story routes, asynchronous
asset loads and full VM return are outside this pass. See
`docs/rop3-ana-direct-audit-2026-09-22.md` for the four difference groups and why
an existing passing test that pins a duplicate answer is not native evidence.

## Pack 3 Calendar, Rule, Puzzle and Light drawing

```powershell
node tools/rop-audit/rop3-static-render-fast-audit.mjs --root scratch/rop23-audit-c9cb02e --output scratch/rop23-audit-results/static-render-next.json
```

This main-reviewed ARM reference resolves the actual GUI bank, image anchors and
signed coordinate tables. Six SHA-pinned original art records supply dimensions;
the shared loader explicitly distinguishes a one-child MGR group from a raw IMG.
PNG checks are dimensions-only, not decoded color/alpha/pixel parity.

The pass enumerates118 native-generatable calendar codes with RNG witnesses,
all9! puzzle boards for drawing (including the unreachable parity class), and
all2,383 reachable Light states plus5,166 outgoing PLAY key edges. It isolates
matching day/grid/state controls from missing or misplaced GUI/content. Original
attempt digits, five inner bars,96 preview cells and26 arrow-row fills are checked;
blend modes and surrounding rounded/frame rasterization remain diagnostics.

Eighteen actual keyboard/pump/painter routes cover three calendars, Rule, legal
solutions from all six original puzzle starts and success/failure for all four
Light variants. All209 frames retain state and image hashes, with full call lists
at each route's endpoints. Nine static call sites are rechecked against original
records. These are selected draw-call comparisons, not full scene or story proof.

The737,000 comparisons overlap by design and are not a distinct bug count.
Corrected equivalent projections can match; tests do not pin known web defects.
New alpha/composite/filter/scaling requires review. Source/tool seals, fresh
same-root processes and no-overwrite output rules apply; unsealed is INCOMPLETE
and full parity is NOT_PROVEN. CPU/device/browser execution, complete pixels,
async loading, real touch, full VM return and all story routes are excluded.
See `docs/rop3-static-render-direct-audit-2026-09-22.md` for the eight findings,
exact native addresses, finite domains and preserved-input regression evidence.

## Pack 3 shared popup frame, alpha, text, key gate and VM exit

```powershell
node tools/rop-audit/rop3-popup-fast-audit.mjs --root scratch/rop23-audit-c9cb02e --output scratch/rop23-audit-results/popup-next.json
```

This main-reviewed ARM pass pins the original popup image and both70-entry
CP949 text records. It checks the native90-percent to byte229 conversion,
eight/six-piece frame assembly, fill/divider arguments and actual text parser
selection. Keypad bank4 matches; bank11 is a conditional touch-platform comparison,
NOT proof of actual mobile/touch execution. Font requests are diagnostics only.

There are13,639 comparisons:140 original/staged strings,13,200 selected key-gate
cases, five48-context render/text projections,32 synthetic-map VM exits and27
actual host popup endpoints. The210 host frames reach13 fresh intros, all six
original Puzzle starts' successes and four Light variants' success/failure cards.
They stop before result confirmation. Seeded48 contexts include unreachable
phases and must not be described as48 ordinary gameplay paths.

VM exit compares all94 logical event bytes, not sparse-array representation.
Absent bytes and stored zeros mean the same thing in the actual web bit reader;
v1's23 false mismatches are excluded after this correction. Malformed bytes and
over-capacity banks fail closed, and a regression flips each of752 bits to ensure
real changes are not erased. Existing v1 evidence is retained, not overwritten.

Image/fill calls are compared separately, excluding cross-primitive order and
overlap pixels. Original rotation/anchor/flags are retained as raw diagnostics,
not certified raster bounds. Native565 blend quantization, real glyph wrapping,
async host/room loading, full VM-host return, touch/keyup races and all story
routes remain outside this pass. The native down-arrow call uses LCD width+88;
it is NOT counted as a missing visible arrow without geometry/clipping evidence.

Original ELF, source and nine tool-file seals, fresh-process roots and
no-overwrite evidence rules apply. Unsealed runs are INCOMPLETE; full parity is
NOT_PROVEN. See `docs/rop3-popup-direct-audit-2026-09-22.md` for the two common
display findings, one conditional text difference, controls and exact domains.

## Pack 3 real app return through original scene39

```powershell
node tools/rop-audit/rop3-return-fast-audit.mjs --root scratch/rop23-audit-c9cb02e --output scratch/rop23-audit-results/return-next.json
```

This pass crosses the previously excluded app exit boundary. Four actual app
functions and the minigameResolve adapter are AST-extracted; the real boot, VM,
scripts and room renderer execute. Original scene39/27 records are SHA-pinned,
and every condition/function chunk and CP949 string is matched to staged data.
The ARM op56 WAIT, text initialization/tick and OK-release paths are reviewed.

It enters scene39 locally and explicitly answers13 setup dialogues to reach the
real slot7 request. The success and timeout routes use actual key conversion
and reducers, without injecting result states. One result Enter then exposes
uncommanded advanceDialogue/respondSelect/dismissPopup calls and the renderer's
cached scene. Six comparisons over two local routes are NOT six gameplay routes
or a complete16-slot/full-story audit. Verdict/latch/request-release controls are
kept separate; a legitimate pending gameover is not a surviving minigame request.

The room renderer uses transparent images with exact staged dimensions and a
mock Canvas. It proves the selected scene/background/placement source, not pixels.
HUD, world navigation and audio requests are recorded rather than executed.
DOM input, real scheduling, armed chapter/R clock restoration, all saves and
all other minigame exits remain unchecked. Tests accept a non-auto-answering
control drain and do not require the known game defects to persist.

ELF/record/source/tool seals, fresh-process roots and no-overwrite output apply.
Unsealed runs are INCOMPLETE and full parity remains NOT_PROVEN. See
`docs/rop3-return-direct-audit-2026-09-22.md` for the auto-answer finding and its
linked stale-render-scene failure, exact inputs, original offsets and limitations.

## Pack 3 common frame and actual asynchronous mount

```powershell
node tools/rop-audit/rop3-frame-fast-audit.mjs --root scratch/rop23-audit-c9cb02e --output scratch/rop23-audit-results/frame-next.json
```

Main-reviewed ARM Render/LoadRes and the alpha callee establish a current-room
background followed by a FULL LCD60-percent black dim. The caller stack is
height, percent, RGB;60 is NOT a60-pixel height and18 is not its alpha.
This is separate from the previously audited middle IMB and popup chrome.

The real app mount, async art loader, create-context adapter, STU page setup,
sprite/text parsers and paint owner execute over original scene39's slot7.
One-realm Uint8Array identity is retained for the actual sprite parser guard.
Intro/first PLAY/result paint endpoints in genuine reducer success/timeout
routes reveal missing background plumbing and the incorrect dim arguments.
No result state is injected; the local setup explicitly confirms13 dialogues.
Images have real staged dimensions but no decoded pixels; audio/font output,
DOM gestures and browser timing are not executed. Result confirmation is excluded.

There are268 comparisons:128 black-clear controls,128 dim projections and
two6-endpoint host checks. The128 seeded component inputs include unused slot5
and unreachable phase/backdrop combinations, not128 gameplay routes. Corrected
fill and explicit-backdrop controls prevent tests from requiring defects to remain.
Original inputs/source/tool seals and fresh-process/no-overwrite rules apply;
degraded asset mounts fail the audit. Full parity is NOT_PROVEN. See
`docs/rop3-frame-direct-audit-2026-09-22.md` for the two findings and exact limits.

## Pack 3 global clock control flow and original alarm controls

```powershell
node tools/rop-audit/rop3-gameclock-fast-audit.mjs --root scratch/rop23-audit-c9cb02e --output scratch/rop23-audit-results/gameclock-next.json
```

The main auditor reads the original selected-clock expiry, post-callback alarm
disarm, unconditional chapter TimerOff and signed8 TimePlus paths. The bounded
reference uses sampled elapsed milliseconds; it does not emulate native CPU,
wall-clock epochs or the intervening timer digit renderer.

The real VM runs64 expiry inputs,270 controlled callback cases,36 TimerOff cases,
131072 signed-byte arithmetic controls and216 TimePlus cases. Another384 synthetic
VM minigame bridges, without an alarm or with a1-second alarm/missed handler,
are observed during PLAY and after return. Outcomes are
explicitly injected, include unused slot5 and are not played original solutions.
Timer-selected expiry discrepancies are kept separate from device frame offsets.

Original scenes22/23/74 have SHA-pinned records, every chunk/text matched to staging,
explicit setup confirmations and actual50ms VM ticks at before/equal/after alarm
thresholds. Their15 observations are controls, not full story/ending certification.
Scene74's120-second then1-second alarm path works: a general R-expiry defect does
NOT imply that this scripted timeout path never fires. The activeRLimit projection
excludes inactive R bookkeeping; original RTimerOff(0) retains limit/elapsed, and
raw native/web fields remain in storedRClock for later persistence/score review.
Negative RTimerOff/ranking,
busy-interpreter TimePlus, saves, lifecycle and actual app clock-bearing returns
are not covered. See `docs/rop3-gameclock-direct-audit-2026-09-22.md`.

Original/source/tool seals, fresh-process roots and no-overwrite output apply.
Unsealed runs are INCOMPLETE. Tests do not require known game differences to
persist; full minigame parity remains NOT_PROVEN.

## Pack 3 original timed Press route and actual app clock owner

```powershell
node tools/rop-audit/rop3-clock-route-fast-audit.mjs --root scratch/rop23-audit-c9cb02e --output scratch/rop23-audit-results/clock-route-next.json
```

This extends the controlled clock matrix to original scene22: local entry,
scripted timeout, explicit gameover confirmation, original item45 grant, live
event9 inspection and item-use, slot6 Press, earned success or real timeout,
actual app result confirmation and the first idle-room50ms slice. Inventory,
switches, elapsed clocks and verdicts are never injected. It is not a New Game
or physical-input/gameover-surface route.

Eight actual app functions and three adapters are extracted with AST guards and
hashes, including mount, async art/STU setup, result resolution and GameSlice.
Passive VM observers retain nested dispatches and errors, including errors
swallowed by an adapter. Missing bindings, degraded assets and unrelated errors
fail the audit; only a fully observed clock/dispatch busy exception is classified
as the reviewed game behavior. Original record chunks/texts and native clock,
op56 player wait and op84 camera-effect BUSY spans are pinned.

Two shipping-host routes and two explicitly labelled counterfactual controls
(only automatic return-drain suppressed) give16 comparisons. They cover intro/
result holds and PLAY polling, uncommanded return answers, first-room alarm/
expiry dispatch and continuation to the first original timeout dialogue35.
The reference uses the recorded before-poll state plus50ms, not native CPU or
exact device clock cadence. Both control and shipping routes retain the same
pre-poll state; this distinguishes the clock error from automatic dialogue.

The first-room failure can issue event3 twice, disable the chapter timer and set
bit44, while the original alarm branch issues only one call in that poll. This
extends the existing ALARM-LIFECYCLE finding, not another independent bug.
The subsequent dialogue still holds: a caught error is not proof of permanent
freeze. Exact raster/audio/font output, browser input, complete endings, other
launch sites and R-clock routes remain unchecked. Seals/fresh-process roots/
no-overwrite apply; full parity stays NOT_PROVEN and tests do not require known
defects to remain. See `docs/rop3-clock-route-direct-audit-2026-09-22.md`.

## Pack 3 original R-clock route and mounted Release return

```powershell
node tools/rop-audit/rop3-rclock-route-fast-audit.mjs --root scratch/rop23-audit-c9cb02e --output scratch/rop23-audit-results/rclock-route-next.json
node --test tests/rop-audit-fast-rop3-rclock-route.test.js
```

The main auditor traces original scene74's timeout/retry, original item43 grant
and use, scene82's panel and explicit choice, the open DOWN edge to104 and live
doors to103/slot9. No inventory, switch, clock or minigame outcome is assigned.
This is local scene74 entry, not a New Game replay. Positive live facade target
checks include current sprite motion, moved coordinates and visibility, not
physical cursor/DOM delivery or an independent native collision proof.

Four SHA-pinned raw scripts and four raw rooms are compared field-for-field
with staging. Scene103's alarm function6 begins with op33(0), before its effect
wait. The actual op33 table entry, setParam1 zero branch and RTimerOff/Init
callees are reviewed along with the clock, text and effect wait spans. The
duplicate opcode address comments in the VM are not used as native authority.

Two launch times (3000/1500ms left), earned success/timeout, and shipping versus
explicitly labelled return-drain-suppressed hosts yield8 routes and30 comparisons.
The real asynchronous mount, art/STU setup, Release reducer and app clock owner
run. Intro/result holds, PLAY suppression, uncommanded return answers, first-room
alarm dispatch and the first original timeout dialogue are observed. Both host
modes must retain the same complete pre-poll clock/wait/queue state.

This route's R-alarm control matches; do not generalize the earlier chapter
double-dispatch to it. The existing RETURN-AUTOANSWER finding also reaches
slot9: six success or two failure dialogues advance without further input.
Inactive native R limit/elapsed retention remains a diagnostic separate from
active clock behavior, not a new save/rank/score claim. The reference uses the
recorded state plus50ms, not native CPU or exact device clock cadence.

Preparation evidence is detached from later map transitions; target proofs
are not input counts. Unexpected VM/host errors, missing assets, raw/staged
drift and mismatched controls fail the audit. Source/tool seals, fresh-process
roots and no-overwrite output apply. Unsealed runs are INCOMPLETE and full
parity stays NOT_PROVEN. Tests do not require automatic answers to persist.
Pixels/fonts/audio, full timeout endings, other R launches, physical input,
save/load/lifecycle and the broader pack scope remain unchecked. See
`docs/rop3-rclock-route-direct-audit-2026-09-22.md`.

## Pack 1 checkpoint fields and actual save/load clock owners

```powershell
node tools/rop-audit/rop1-checkpoint-fast-audit.mjs --root scratch/rop1-audit-3e3410d --output scratch/rop1-audit-results/checkpoint-next.json
node --test tests/rop-audit-fast-checkpoint.test.js
```

The main auditor reads Pack1's own GameData_SaveGame/LoadGame, item and64-bit
serializers, PlaytimeForRank cap/RAM writeback, timer pause/load and QuickSave
process callers. Twenty pinned native spans include the saved-bank GOT slots;
both writer and reader must resolve to the same six native globals. These
are plaintext field semantics, not native DES/filesystem execution or a claim
that the browser JSON format equals the encrypted native xk file.

The actual VM/storage save/load APIs sweep80 saved bank byte positions x256
values,1500 slot/type projections plus empty inventory, and2010 playtime
boundary/high-word samples. Tests use a synthetic empty map and supplied state;
all joint combinations, original story reachability and100-hour gameplay are
not claimed. Item values0..99 are the port-accepted byte domain, including
unused content IDs. Native NPC packing and full profile semantics remain open.

Seventeen actual app functions run over explicit I/O doubles: Quick/Quit
save owners, timer helpers, ack and load/session replacement. Twenty-four
contexts cover supplied counters, running/paused clocks and both save owners.
Presentation receipts are supplied test inputs, NEVER evidence of actual
composed raster frames; Quit-menu closure is an adapter boundary. Browser
localStorage, network/ranking, physical input and native frame timing are not
used. Unexpected dependencies/errors fail the audit, not the game comparison.

The native save clamps playtime above359999000ms (99:59:59) and writes it back
to live RAM. The current web paths retain the excess in storage, live host
and restored counter. This is one conditional state discrepancy, not1012
independent bugs or proof of a visible title-clock error. Byte/inventory and
host sequencing controls match in the stated domains. No game fix is applied.

Source/tool seals, fresh-process roots and no-overwrite output apply. An
unsealed run is INCOMPLETE; full save/profile parity stays NOT_PROVEN. Tests
do not require the missing cap to persist. See
`docs/rop1-checkpoint-direct-audit-2026-09-22.md` for candidate dispositions,
native addresses, exact counts and the untested boundaries.

## Pack 1 packed NPC persistence and map-entry gates

```powershell
node tools/rop-audit/rop1-npc-fast-audit.mjs --root scratch/rop1-audit-3e3410d --output scratch/rop1-audit-results/npc-next.json
node --test tests/rop-audit-fast-npc.test.js
```

Requires the71 original map records at `.analysis/rop1/analysis/records/`
(`mf__FILE_M_00.bin` etc.) in addition to the Pack1 ELF and extracted assets.
Existing script-audit records were copied only after per-record manifest SHA
checks. Their combined digest is pinned, and this input path is source-sealed.
The independent header walk binds sprite counts/placements; every condition
and function table/chunk is checked against the original raw bytes.

The main auditor reviewed13 native spans: high-first two-bit get/set, map
address conversion, op30 live+stored writes, zero initialization, map>52
restore gate, current-map/NPC GOT bindings and143-byte checkpoint copies.
The71 shipped map IDs have no aliases. All361 original op30 sites use0..3;
arbitrary-u8 spill semantics and invalid addresses are explicitly excluded.

Actual VM/storage APIs compare142 mapped bytes x256 values, all361 op30
sites isolated from their original conditions, and161 sprite positions x4
prior values at entry. The final spare byte is zero, not fully enumerated.
Original scene100 scripts generate motion1 and exit to5 for both route flags;
then an explicit VM reentry reproduces a conditional restore discrepancy.
Native cutscene entry resets to0 while the web restores the prior motion.
First original op30 converges to0. Normal-player reentry reachability and
wrong pixels are NOT established: the observed entry is black. All77
differences share this one conditional cause, not77 independent bugs.

Source/tool seals, fresh-process roots and no-overwrite output apply.
Unsealed evidence is INCOMPLETE; full NPC/story parity stays NOT_PROVEN.
No game code or user storage is changed. See
`docs/rop1-npc-direct-audit-2026-09-22.md` for exact domains and limitations.

## Pack 2 collection-save records and live clock writeback

```powershell
node tools/rop-audit/rop2-collection-save-fast-audit.mjs --root scratch/rop23-audit-c9cb02e --output scratch/rop23-audit-results/collection-save-next.json
node --test tests/rop-audit-fast-rop2-collection-save.test.js
```

The main auditor reviewed the original SaveEndSwitch, normal-save clock tail,
cap,64-bit serialization, save dispatch and collection-count routines. The
whole ELF SHA and PT_LOAD/GOT bindings fail closed on changed native inputs.
An independent508-byte patch reference checks68 collection-bank bytes x256,
all256 clearCount bytes and4 ending-bank bytes x256, including preservation of
every untouched record byte. The percent reference uses the original SMULL
arithmetic, not the web implementation as its oracle.

Seven actual app methods are extracted by AST and run with the real VM/save/
gameover adapters over isolated memory storage. Thirty ending IDs x2 supplied
clear states use real VM ticks: save at1s, advance another1s, invoke op15, run
the modal and load the record. Original expected time2s versus web saved1s
reproduces stale clocks. Additional matrices expose conditional missing live
RAM clock writebacks and the absent-at branch (native zero-fill then write,
web skip).19339 comparisons/260 differences share three causes, not260 bugs.

The blank-map fixture, isolated op15 and virtual frames are NOT normal-story
reachability, wall-clock or raster evidence. Load stops at a recorded map
handoff double. User storage, original DES, missing-file lifecycle, sob
option/SMS preservation, in-memory item rollback and leaderboard UI are not
certified. Normal-save file clock values and collection metadata controls
match in the stated domain. No game fix is applied.

Source/tool seals, fresh-process roots and no-overwrite output apply.
Unsealed runs stay INCOMPLETE and full save/profile parity stays NOT_PROVEN.
Tests detect deliberately broken host/record seams without requiring current
game defects to persist. See
`docs/rop2-collection-save-direct-audit-2026-09-22.md` for findings, exact counts
and the correction to older test comments that misread the absent-at branch.

## Pack 2 live inventory rollback and time-gameover removal bounds

```powershell
node tools/rop-audit/rop2-inventory-save-fast-audit.mjs --root scratch/rop23-audit-c9cb02e --output scratch/rop23-audit-results/inventory-save-next.json
node --test tests/rop-audit-fast-rop2-inventory-save.test.js
```

Requires the reviewed Pack2 ELF and all156 original scene records under
`.analysis/rop2/analysis/records` in the inspected root, not just the extracted
maps JSON. Each file is SHA/size-bound to the manifest; raw headers and table
lengths/positions/bytes are checked. Scene99's zero-width EMPTY function table
is accepted, but a nonempty zero-width table is rejected. The text payload is
hash-bound only, not decoded. Adding original files changes the input seal;
do not reuse the older frozen-source fingerprint after adding those files.

Fifteen reviewed native spans bind SaveEndSwitch's LoadItemData/SaveItemData,
the25-byte item layout and live globals, and the actual type-removal loop.
The native loop removes types51 down to16, not50 down to15. Independent
serialization/restore/filter references cover dense bags of at most12 slots
and type0..199, explicitly converting web s8 types to native LE16 words.

Nine unique actual app methods and real VM/save/gameover adapters reproduce
the missing live bag/collection-flag rollback. The current decoder emits79
op15 candidates; scene90/chunk53 uses an unproven opcode-width exemption and
is EXCLUDED. The other78 original inputs are isolated, saved and released;
17 ordinary routes also execute their simple original op24 tail. Time-reset
routes enter a blank map15. The final presentation handoff is a recording
double, not the renderer. Preceding conditions and complex tails are excluded.

8446 comparisons/2818 differences share two causes, not2818 bugs.5338 item
record comparisons and13 unchanged-bag rollback controls match. Frozen/current
JSON is identical except for source details and duration. Fourteen new tests
include native tampering, range edges, table binding, actual resolve-seam
mutation, unsealed INCOMPLETE status and no-overwrite output. Tests do not
require the current defects to persist. Source/tool seals and fresh-process
roots apply. Full inventory story parity remains NOT_PROVEN: no normal-story
reachability, complete map15 script, missing-ia lifecycle, pixels/audio, user
storage, native DES/CPU or full options/SMS/reset-side-effect certification.
See `docs/rop2-inventory-save-direct-audit-2026-09-22.md` for evidence and limits.

## Pack 2 option/profile boot and save contracts

```powershell
node tools/rop-audit/rop2-profile-save-fast-audit.mjs --root scratch/rop23-audit-c9cb02e --output scratch/rop23-audit-results/profile-save-next.json
node --test tests/rop-audit-fast-rop2-profile-save.test.js tests/rop2-options.test.js
```

Sixteen reviewed native spans bind option-file load/save/defaults, ending
memcpy, collection-save patching, Android on/off initialization, menu cycling,
dirty-save comparison and GOT/data tables. The oracle is an independent
12-byte record/patch/cycle reference, not the web codec or reducer.

All320 Android option combinations are covered, including every row/direction
transition and the full320 saved x320 live option matrix. Eleven actual app
code fragments (including the original profile-boot try/catch and option
dispatch) run against the real VM/option/save modules. This prevents falsely
calling the adapter's ignored default value3 an actual boot sound mismatch:
the app uses live1, matching the original forced-on/off mode. Audio endpoints
and storage are recording doubles, not device/renderer evidence.

219074 in-scope comparisons expose three causes: conditional collection-save
option replacement, conditional ending-bank merge instead of replacement,
and missing initial default-file write at the profile-initialization boundary.
Unused ending bits30/31 and the existing explicit SMS-consent exclusion are
separately classified in1280 observations, not promoted to new gameplay bugs.
Normal saves, empty-live-bank loads, equal saved/live option pairs, initial
live defaults and menu-reducer controls match within the stated domain.

Frozen/current runs can run in separate processes alongside regression tests;
compare complete JSON excluding source details and duration. Native/tool/source
seals, fresh-process roots and no-overwrite output apply; existing evidence is
rejected before running the matrix. Unsealed status is INCOMPLETE and complete
profile-story parity is NOT_PROVEN. No original CPU/DES/filesystem, malformed
profile recovery, conflicting JSON/SOB, full UI/input, downstream device
effects or normal reachability of injected conditional states is certified.
See `docs/rop2-profile-save-direct-audit-2026-09-22.md` for exact counts and proof.

## Pack 2 native token widths and scene90 function53

```powershell
node tools/rop-audit/rop2-scene90-decode-fast-audit.mjs --root scratch/rop23-audit-c9cb02e --output scratch/rop23-audit-results/scene90-decode-next.json
node --test tests/rop-audit-fast-rop2-scene90-decode.test.js
```

The main auditor reviewed31 native spans covering15 operand widths, including
op33=4 and op55=2. The oracle does not import the web width table. Raw headers,
condition/function length tables and bytes of all156 original script records /
2595 function chunks are bound to the reviewed corpus SHA. Of these,335 chunks
use only reviewed widths: each is compared with both actual web decoder APIs.
The2260 remaining chunks are explicitly coverage gaps, with their first
unreviewed opcode and offset recorded. The common-web versus contextual-web
2595-chunk census is only an exception inventory, not a native oracle.

The scene90:53 short-op33 exception alters one operand vector, drops six
instructions and invents three. All four op33=4/1, op55=2/3 combinations reach
EOF under the current web decoder; only4/2 matches the native tokens. EOF and
ending reachability alone cannot certify parity.

The actual VM loads scene90 and evaluates original conditions3/4/6/7 after
supplying event341=1, cursorType1 and useItem104. It compares the current decoder
against native-width tokens in the SAME web VM. Both reach gameover19, while
dialogue134, motion14, BGM6 and some effects differ. This isolates decoding,
not original CPU execution or proof of every VM opcode. No fresh-play route,
item acquisition, final pixels/audio or post-gameover host is certified. The
sprite loader deliberately reports unavailable assets; state/requests only.

Source/tool seals, fresh-process enforcement and no-overwrite evidence apply.
Exit1 means differences or incomplete evidence, never an automatic pass.
Frozen/current/new tests ran in parallel; detailed Korean evidence and coverage
limits are in `docs/rop2-scene90-decode-direct-audit-2026-09-22.md`.

## 팩1 커서·키입력 직접 감사

```powershell
node tools/rop-audit/rop1-cursor-fast-audit.mjs --root scratch/rop1-audit-3e3410d --output scratch/rop1-audit-results/cursor-next.json
node --test tests/rop-audit-fast-rop1-cursor.test.js
```

`rop1-cursor-fast-audit.mjs`는 원본 ARM26구간과 원본 지도71개를 묶고 실제
GameSession, player-actions 및 추출한 호스트 idle 입력 분기를 실행한다.
카메라 이동의 제한 순서, 중앙 정렬, 숨김 터치, 유지 입력6/9px·199ms40px,
op8/11 및 지도 C0 진입을 대조한다. PC 키패드·Escape·Shift 차이는 별도 분류다.

1,386,083개 상태 비교에 도달 불가능한 주입 상태가 포함될 수 있다.
실제 그림 크기15종과 제어용350×410을 분리하며, 각 축 정수 영역과 중앙
정렬 경계 샘플을 두 축 전체 상태 공간이나 정상 플레이 전수로 표시하지 않는다.
키28개 시퀀스와 지도 진입71쌍도 별도 집계한다. 누적 좌표가 우연히 같아지는
500ms 경계에서 잘못 합격하지 않도록 관측별 이동량도 비교한다.

원본 좌표 규칙을 유도한 검사이며 native CPU 실행이 아니다. 지도 비교군은
원본 중앙 정렬만 첫 C0 전에 한 번 주입한 같은 웹 VM이다. 지도 변경·선택·
미니게임·게임오버·1200단계 제한을 구분한다. 액션 큐/화면 표시 대체물과
고정 시계 입력을 사용하며 실제 DOM/OS 키 반복·렌더링·음향을 증명하지 않는다.

원본 해시, 호스트 입력 소유 구조, 소스/도구 지문이 검증돼야 봉인한다.
지문 생략은INCOMPLETE, 변경된 원본은재검토 오류, 기존 출력은덮어쓰기 거부다.
같은 루트를 재검사할 때는 새 프로세스를 사용한다. 자세한 한글 판정·증거·
제한 범위는 `docs/rop1-cursor-direct-audit-2026-09-22.md`에 있다.

## 팩1 도움말·타이틀 설정 복귀와 저장 진입 감사

```powershell
node tools/rop-audit/rop1-menu-return-fast-audit.mjs --root scratch/rop1-audit-3e3410d --output scratch/rop1-audit-results/menu-return-next.json
node --test tests/rop-audit-fast-rop1-menu-return.test.js
```

원본 코드/GOT 21구간과 실제 앱 31함수, 실제 메뉴·저장 판단·오디오 소유자를
연결한다. 도움말은 종료 탭 진입부터 선택 2로 열어 제목·페이지 이동과 확인/
리듀서 취소/호스트 취소를 재생한다. 타이틀 설정은 기존 플레이어 해제 시점,
설정 내부 제스처, 닫은 뒤 새 객체의 재생 위치를 분리 기록한다. 닫기 함수만
떼어 기존 BGM의 coalescing 여부를 잘못 판정하지 않는다.

도움말 126회, 설정 147회, 저장 진입 제어 상태 64개다. 도움말 페이지 수는
웹 자료에서 얻으므로 원본 페이지 나눔 일치 검사가 아니다. 설정 147개에는
웹 뮤트 72개와 저장 실패 3개 제어군이 들어 있다. 저장 게이트는 인위적인
스냅샷을 공급하고 실제 쓰기 전에 중단한다. 거부된 idle+pending 조합의 정상
플레이 도달성은 증명하지 않는다. 원본 CPU/화면/장치 오디오·나머지 메뉴도 제외다.

빈 지도와 화면·포커스·페인트·오디오·타이머 대체물을 명시적으로 사용한다.
원본 전체 해시 변경이나 기존 결과 덮어쓰기는 거부한다. 소스/도구 전후 지문을
확인하며 지문 생략은 `INCOMPLETE`, 전체 팩 판정은 `NOT_PROVEN`으로 유지한다.
별도 프로세스로 동결/현재 소스를 실행해야 ESM 캐시가 섞이지 않는다.
원본 분기, 후보 반증 및 확장 264테스트의 범위는
`docs/rop1-menu-return-direct-audit-2026-09-22.md`에 있다.

## 팩1 타이틀·로고·종료/순위 대체 경계 감사

```powershell
node tools/rop-audit/rop1-title-policy-fast-audit.mjs --root scratch/rop1-audit-3e3410d --output scratch/rop1-audit-results/title-policy-next.json
node --test tests/rop-audit-fast-rop1-title-policy.test.js
```

원본 26구간과 실제 앱 진입/복귀·메뉴·오디오 소유자·Renderer.render를 연결한다.
공유 앱 함수 49개를 추출하고 기존 네트워크 메뉴 테스트의 `stubDoc`을 재사용한다.
타이틀 초기 음악 요청, 로고 준비/페인트 게이트, PC/휴대폰 숫자키 차이,
실제 마운트된 오프라인 순위와 종료 안내 복귀, 원본 rank flag와 순위 좌표를 기록한다.

타이틀 진입 9문맥, 키 48개, 마운트 왕복 2개, 새 게임 메뉴 6문맥,
rank flag 256개, 순위 좌표 45개를 별도 집계한다. 반복 관측을 버그 개수로
합산하지 않는다. 순위 초기 상태 누락과 오프라인 대체는 중복 분류 대상이다.
가변 논리 중심은 현재 CSS 화면 크기가 아니며, 로고의 제어된 틱 차이도
실제 APK 로고 추가 노출 시간의 증거가 아니다.

그림 구성·오디오·시간·DOM·저장소 경계는 대체물이다. 실제 순위/광고/SMS
요청이나 브라우저 실행을 하지 않는다. 원본 C API 호출은 기기/JNI 결과와
구분한다. 소스 지문/도구 해시를 전후 비교하며 기존 결과 덮어쓰기를 거부한다.
같은 루트는 새 프로세스로 실행한다. 지문 생략이나 160틱 제한 미완료는
`INCOMPLETE`, 전체 팩 판정은 `NOT_PROVEN`이다. 후보 8개의 한글 판정과
435개 관련 테스트 범위는 `docs/rop1-title-policy-direct-audit-2026-09-22.md`에 있다.

## 팩1 대화·선택지 질문·표정·입력 정책 감사

```powershell
node tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs --root scratch/rop1-audit-3e3410d --output scratch/rop1-audit-results/dialogue-choice-next.json
node --test tests/rop-audit-fast-rop1-dialogue-choice.test.js
```

원본 분기 23구간과 앱 함수 23개, 실제 VM·페이지/표시·선택지 소유자·패널을
연결한다. 추출 글꼴의 실제 글자/픽셀 채우기 호출을 기록하며 브라우저는 쓰지 않는다.
자막 시작점, 홀수 초상 모션, 선택지 본문 표시, 숫자키/웹 별칭 및 생성 실패의
HTML 대체 경로를 분리한다. 부품 선택 차이를 최종 픽셀 차이로 확대하지 않는다.

전체 71지도/1,017함수 청크를 디코드해 op35 인자56쌍, op38 사용처51곳,
op50/51 선택지31곳을 목록화한다. 선택지31곳은 원래 질문/선택지 문자열과
명령을 격리 실행한다. 원래 선행 명령과 플레이 경로를 실행한 것이 아니다.
자막은 명시한 단순 문자 범위의 독립 규칙만 비교하며 전체 원문 검사가 아니다.

방/HUD/커서·DOM·장치·비동기 렌더는 대체물이다. 정상 동작 제어군은 복사한
함수의 메모리 내 코드만 변경하며 실제 게임 코드는 수정하지 않는다.
동결/현재는 별도 프로세스로 실행한다. 기존 결과 덮어쓰기·변경된 원본·동일
루트의 동일 프로세스 재검사를 거부하며 지문 생략/변경은 `INCOMPLETE`다.
전체 팩은 `NOT_PROVEN`. 후보6개와 473테스트의 범위는
`docs/rop1-dialogue-choice-direct-audit-2026-09-22.md`에 있다.

## 팩1 아이템 사용·전달·키워드·참조 수첩 감사

```powershell
node tools/rop-audit/rop1-notebook-items-fast-audit.mjs --output scratch/rop1-audit-results/notebook-items-next.json
node tools/rop-audit/rop1-notebook-items-fast-audit.mjs --root scratch/rop1-audit-3e3410d --records-root .analysis/records --output scratch/rop1-audit-results/notebook-items-frozen-next.json
node --test tests/rop-audit-fast-rop1-notebook-items.test.js
```

원본36구간, 앱 함수54개와 실제 메뉴/허용 액션 초기식2개를 연결한다.
사용→커서 복귀→재선택, 전달 불가/재활성화, 키워드 페이지 터치·같은 분류
초기화·읽음 후 목록 재생성, 선택지 참조 수첩의 캔버스/실제 DOM 콜백을 비교한다.
원본 키워드 카탈로그2개와 모든 지도71개를 바이트 검증해 ID80의 정상 콘텐츠
누락을 추측하지 않는다. `--records-root`는 카탈로그 원본의 명시적 위치이며
기본값은 대상 루트의 `.analysis/records`다. 자동으로 다른 루트에 의존하지 않는다.

일반 모드와 진단 모드의 버튼 상태 및 검토한 CSS 숨김 규칙도 분리한다.
새 CSS에 과거의 가시성 판정을 적용하지 않는다. DOM/페인트/기기/시간은
대체물이며, 경계 좌표 수나 제어된 상태를 정상 플레이 경로 수로 세지 않는다.
소스·도구·원본 카탈로그 전후 해시를 확인하고 기존 결과 덮어쓰기/동일 프로세스
동일 루트 재실행을 거부한다. 지문 생략·변경·미검토 CSS는 `INCOMPLETE`,
전체 팩은 `NOT_PROVEN`이다. 후보10개/6유형 및 새17개 포함492테스트 범위는
`docs/rop1-notebook-items-direct-audit-2026-09-22.md`에 있다.

## 팩1 명령·조건 분기 경계 감사

```powershell
node tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs --output scratch/rop1-audit-results/vm-next.json
node tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs --root scratch/rop1-audit-3e3410d --output scratch/rop1-audit-results/vm-frozen-next.json
node --test tests/rop-audit-fast-rop1-vm-boundaries.test.js
```

원본27구간·skip GOT·flash r1 데이터 흐름, 원본71맵의 조건/함수 바이트와 실제
GameSession/gameStep을 연결한다. 차단 명령 진행 순서, skip 좌표/가림 상태,
전체 u8 flash 모드, FF 토큰, 조건의 부호/은행 경계·지연 평가를 따로 검사한다.
실제 사용처가 없는 명령/인자와 안전성 제한을 정상 플레이 버그로 세지 않는다.
불명인 메모리 값이나 원본 스택 성공을 만들지 않고, 반증·중복을 별도 분류한다.

동결/현재는 별도 프로세스로 병렬 실행한다. 기존 결과 덮어쓰기·변경 원본·동일
프로세스 동일 루트 재검사는 거부하며 소스/도구 변경 또는 지문 생략은 INCOMPLETE다.
DIFFERENCES_FOUND의 exit1은 차이 보고이며 도구 예외의 exit2와 구분한다.
페인트/기기/타이머/효과 소비자는 대역이고 정상 경로·최종 화면은 NOT_PROVEN이다.
13후보 판정, 새22테스트 및 기존1실패를 포함한384회귀 결과의 범위는
`docs/rop1-vm-boundaries-direct-audit-2026-09-22.md`를 참조한다.

## 팩1 방 렌더링·화면 효과 직접 감사

```powershell
node tools/rop-audit/rop1-room-effects-fast-audit.mjs --output scratch/rop1-audit-results/room-next.json
node tools/rop-audit/rop1-room-effects-fast-audit.mjs --root scratch/rop1-audit-3e3410d --output scratch/rop1-audit-results/room-frozen-next.json
node --test tests/rop-audit-fast-rop1-room-effects.test.js
```

원본19구간과 71지도 바이트, 실제 VM→앱 장면→Renderer의 연결을 검사한다.
초기 Y 정렬, 가림/손전등 수명, 흔들림의 상태와 실제 전달, 커서/배지/연출 순서를
분리한다. 원본 사용처 치수로 합성 지도에서만 생긴 direct-focus 차이를 걸러낸다.
출발지 원본 진입 후 선택한 원본 퇴장 함수 2개도 목적지 장면까지 실행하되,
새 게임부터 이벤트 조건을 충족한 정상 플레이로 부풀리지 않는다.

Canvas/이미지 디코딩/HUD/기기는 대역이다. 컬링 getter·플랫폼 clip은 아직
REVIEW_REQUIRED이며 전체 팩은 NOT_PROVEN이다. 소스/도구 전후 지문과 원본 hash,
메모리 대조군, 결과 덮어쓰기·같은 프로세스 재검사 거부를 포함한다.
동결/현재는 독립 프로세스 병렬 실행하고 exit1(차이)과 exit2(도구 예외)를 구분한다.
15후보의 범위와 새19테스트/기존1실패 포함432회귀 결과는
`docs/rop1-room-effects-direct-audit-2026-09-22.md`를 참조한다.

## 팩1 컬링·일반 이미지 클립 후속 직접 감사

```powershell
node tools/rop-audit/rop1-room-visibility-fast-audit.mjs --output scratch/rop1-audit-results/visibility-next.json
node tools/rop-audit/rop1-room-visibility-fast-audit.mjs --root scratch/rop1-audit-3e3410d --output scratch/rop1-audit-results/visibility-frozen-next.json
node --test tests/rop-audit-fast-rop1-room-visibility.test.js
```

이 도구는 앞선 room-effects 검사의 보류2후보를 따로 처리한다. 원본 정의108개와
이미지 그룹108개는 `.analysis/rop1/analysis/room-sprites/{os__SPR_ANI_XX,o__IMG_ANI_XX}.bin`
위치에 원본 복사본이 필요하다. 원본 `.analysis/records`의 manifest index/hash 이름
파일과 동일한 바이트이며 SHA/크기/전체 묶음 해시를 검증한다. 기존 파일은 덮어쓰지 않는다.
이 입력 위치는 source-fingerprint에 포함된다. 작은 PNG 초과 영역은 브라우저 없이
독립 CRC/필터/색상키 디코더로 검사하고, 실제 앱/Renderer/HUD의 clip 요청과 결합한다.

native 충돌 배열은 calloc0, 방향1 마지막 존재 collisionA, signed8 W/H다.
배포 show 크기에서는 컬링 식이 항상 그리기를 허용하므로 누락 자체를 게임 오류로
집계하지 않는다. clip 후보는 초기화된 일반 이미지 경로의1원인으로 분리하며,
LCD 밖/검은 테두리/특수 GM 경로를 섞지 않는다. 같은 프로세스 재사용·출력 덮어쓰기·
지문 미봉인은 거부한다. 새22테스트에 메모리 안의 clip 제거와 작은 지도 컬링 오류
대조군을 포함한다. 독립 Node 프로세스 병렬 실행만 사용하며 프록시 세션에는 개입하지 않는다.

직접/간접 context 쓰기 구분, 원본 지도20 진입45픽셀 재현,6개 빈 시퀀스 제외 및
원본 CPU·전체 경로 미검증 경계는 `docs/rop1-room-visibility-direct-audit-2026-09-22.md`에 있다.
이 도구도 전체 팩 판정을 `NOT_PROVEN`으로 유지한다.

## 팩1 타이머·앱 전환·종료 시계 직접 감사

```powershell
node tools/rop-audit/rop1-clock-lifecycle-fast-audit.mjs --output scratch/rop1-audit-results/clock-next.json
node tools/rop-audit/rop1-clock-lifecycle-fast-audit.mjs --root scratch/rop1-audit-3e3410d --output scratch/rop1-audit-results/clock-frozen-next.json
node --test tests/rop-audit-fast-rop1-clock-lifecycle.test.js
```

기존13후보를 직접 owner/콜백 차이, 공급 상태 경계, 접근성/진단 전용, 오판정,
중복으로 분리한다. 실제 앱의 두 숨김·복귀 callback 등록군을 원래 순서로 실행하고,
원본 timer4곳/GameOver26곳을 실제 VM·host 함수에 연결한다. 원본 코드의 owner GOT,
pause 누적/재arm, 명목 복귀50ms(첫 예약30ms와 구분), nativeFocusLost를 검증한다.
브라우저/외부 순위 서비스/원본 CPU는 실행하지 않는다.

원본 입력은 기존 `.analysis/rop4/native/libroomofprey1.arm32`와
`.analysis/rop1/analysis/records` 및 Pack1 배포 자산이다. 26개의 새 테스트에는
메모리 안의 원인 제거 대조군, stale ESM/출력 덮어쓰기 거부를 포함한다.
전후 소스/도구 지문이 바뀌면 INCOMPLETE(exit2), 차이 발견은 exit1이다.
동결/현재는 독립 프로세스로 병렬 실행하며, CSS 전체 해시와 감사한 규칙 해시를
함께 기록해 팩5 전용 추가분을 결과 차이와 구분한다.

공급한 상태/함수 tail은 새 게임 전체 도달 증명이 아니다. 기존 회귀8실패 및
오판정 정정, 원본34구간과 경계는
`docs/rop1-clock-lifecycle-direct-audit-2026-09-23.md`를 참조한다. 전체 팩은 NOT_PROVEN이다.

## 팩1 드라이어·거울 시각·프레임 공백·성공 처리 순서 직접 감사

```powershell
node tools/rop-audit/rop1-steam-clock-fast-audit.mjs --output scratch/rop1-audit-results/steam-next.json
node tools/rop-audit/rop1-steam-clock-fast-audit.mjs --root scratch/rop1-audit-3e3410d --output scratch/rop1-audit-results/steam-frozen-next.json
node --test tests/rop-audit-fast-rop1-steam-clock.test.js
```

원본 Pack1 ARM의 누름·해제·가열·유지시간·냉각과 Process→Render 성공 순서를
독립 모델로 대조한다. 기존 mini-exit 도구의 실제 앱/VM/view 입력 연결을 재사용하며,
원본71지도 바이트와 지도19 아이템32→F17 minigame1 위치를 고정한다. ftime의
PLT 재배치도 검사한다. 시작 방/비트/아이템/5분 타이머는 공급 상태이며 전체 경로는 아니다.

규칙204,339행은 공급 상태 비교, mounted44열은 실제 입력으로 만든 별도 시간 흐름이다.
프레임 사이 ASCII5 입력,250/251/1000/9000ms 전경 예약 공백, 정렬 입력 재가열/냉각,
성공 순서를 검사한다. `step()`으로 자동 예약을 중복하지 않고 단일 예약을 확인한다.
체크포인트 재관측 수를 실제 콜백 수/독립 오류/전수 완료율로 세지 않는다.

새24테스트는 직접 주소/ELF/PLT/표, 상태 주입 금지, 범위 경계와3개 메모리 고장 대조군,
ESM 재사용·출력 덮어쓰기 거부를 포함한다. 실행 전후 소스/도구 변경은 INCOMPLETE,
실제 차이는 exit1이다. 현재·동결은 별도 프로세스로 병렬 실행한다. 프록시는 건드리지 않는다.

숨김·blur·pointercancel의 원본 입력 전달, 실기기 FPS·픽셀·음향·CPU·정상 전체 플레이는
이 도구로 증명하지 않는다. 게임 소스는 미수정이며 full_pack_parity는 NOT_PROVEN이다.
구체적인3원인·불일치 재현과 기존 회귀8실패는
`docs/rop1-steam-clock-direct-audit-2026-09-23.md`에 기록한다.

## 팩1 APK 입력 전달·미니게임 중단·복귀 직접 감사

```powershell
node tools/rop-audit/rop1-mini-lifecycle-fast-audit.mjs --output scratch/rop1-audit-results/mini-lifecycle-next.json
node tools/rop-audit/rop1-mini-lifecycle-fast-audit.mjs --root scratch/rop1-audit-3e3410d --output scratch/rop1-audit-results/mini-lifecycle-frozen-next.json
node --test tests/rop-audit-fast-rop1-mini-lifecycle.test.js
```

각 검사 root에 원본 `roomofprey1_64bit_v6.apk`가 필요하다. APK/DEX/ARM64/ARM32 SHA와
APK 내 guest의 기존 원본 ELF 동일성을 검증한다. ZIP은 메모리에서만 읽는다.
The v6 container pins are current; the DEX/field/geometry and host-address snapshots
remain from v4 and require W3/W4/W5 before a fresh host certification can pass.
제한 DEX 평가기는16개 정상 메서드 경로만 지원하며 Android·GL·JNI·queue는 대역이다.
새 opcode/미검토 호출은 실패시킨다. ARM64 guest 슬롯·원본 callback·시계 import도 묶는다.

실제 앱 lifecycle listener를 view보다 먼저 등록하고76개 입력열에서 취소·정상 해제,
숨김·복귀를 비교한다. 열/숫자/팝업은 입력으로 만든다. DOM과 DEX는 감사 내 읽기 전용
해석만 재사용하고 각 행의 필드·시계·큐·listener·capture는 격리한다. 비교의 입력·출력은
원시 JSON에 남기며 전후 소스/도구 지문이 바뀌면 INCOMPLETE다. ESM 재실행과 기존
출력 덮어쓰기는 거부한다. 현재본·동결본을 별도 프로세스로 병렬 실행한다.

`apk_host_elf.py`는 직접 감사용 ARM64 보조 도구다. Python+capstone이 필요하다.
`node tools/rop-audit/run-native-elf.mjs --probe`의 python 경로를 사용하거나
capstone이 있는 Python으로 아래 명령을 실행한다. 바이너리를 추출·실행하지 않는다.

```text
python tools/rop-audit/apk_host_elf.py --apk roomofprey1_64bit_v6.apk --entry lib/arm64-v8a/libmidas_bridge.so meta
# v6 touch-helper span (W4 re-derived; v4 was 0x1a82cc in roomofprey1_64bit_v4.apk).
python tools/rop-audit/apk_host_elf.py --apk roomofprey1_64bit_v6.apk --entry lib/arm64-v8a/libmidas_bridge.so dis 0x1aaca4 28
```

`sym`, `str`, `read`, `xref`, `adr`도 지원한다. `adr`는 후보 위치 탐색이지 레지스터/
제어 흐름 증명이 아니며, xref는 직접 B/BL만 다룬다. dis는150명령, read는1024바이트로
제한하며 빈 검색·중복 ZIP 엔트리·file-backed 밖 주소는 거부한다.
29개 새 회귀검사와3원인, Android focus/pause 및 이전 터치 설명 정정은
`docs/rop1-mini-lifecycle-direct-audit-2026-09-23.md`에 있다.
원본 CPU·실제 OS 전달·픽셀/음향·새 게임 전체 경로는 미검증이며 전체 팩은 NOT_PROVEN이다.

## 팩1 자물쇠 반복 카운터·Render 전 터치 보관 직접 감사

```powershell
node tools/rop-audit/rop1-lock-hold-fast-audit.mjs --output scratch/rop1-audit-results/lock-hold-next.json
node tools/rop-audit/rop1-lock-hold-fast-audit.mjs --root scratch/rop1-audit-3e3410d --output scratch/rop1-audit-results/lock-hold-frozen-next.json
node --test tests/rop-audit-fast-rop1-lock-hold.test.js
```

각 root에 앞선 lifecycle 감사와 같은 원본 APK·guest·71지도 입력이 필요하다.
원본 ARM32 12구간과 실제 APK 전달 경로를 고정한다. DEX가 전달한 event type·
좌표·pointer ID를 검증하고 그 좌표를 기준 모델에 전달한다. 실제 웹에는 버튼·
pointer 이벤트만 보내며 숫자·카운터·팝업을 주입하지 않는다. 모든 행은 독립 상태다.

236입력열은 ID4/5의 두 카운터 초기화, ID6 기존 문제, 같은 Render 전 여러 터치,
프레임을 사이에 둔 정상 대조군, UP/CANCEL 시점을 포함한다. 첫 좌표 보관은
여러 입력을 쌓는 FIFO가 아니며, 해제로 원본의 보관 좌표가 지워지지 않는다.
입력 직후 관측과 프레임 관측을 분리하며, 반복 표본 수를 새 버그 수로 세지 않는다.

현재본·동결본은 별도 프로세스로 병렬 실행한다. 지문 미봉인은 INCOMPLETE(exit2),
실제 차이 보고는 exit1이며, 기존 출력 덮어쓰기·동일 프로세스 같은 root 재사용은
거부한다. 새 26테스트에는 모든 101개 원본 카운터 상태와 실제 웹의 방향 반전
메모리 대조군을 포함한다. 자세한 신규 2원인·기존 1원인, 1013개 회귀 중 기존
8실패 및 공급 시간/상태의 한계는 `docs/rop1-lock-hold-direct-audit-2026-09-23.md`에 있다.
실제 OS/CPU·실측 FPS·최종 픽셀/음향·전체 정상 경로는 NOT_PROVEN이다.

## 팩1 획득 체크포인트의 누락 행동 분기 검사

```powershell
node tools/rop-audit/rop1-earned-actions-review.mjs --root scratch/rop1-audit-15c9ddd --output scratch/rop1-audit-results/earned-actions-next.json
node --test tests/rop-audit-rop1-earned-actions.test.js
```

18엔딩 실제 입력을 다시 재생하여 획득한 상태만 fork한다. 모든 live hotspot의 조사,
보유 아이템 사용·해금 인물 전달, 유효 조합/분해, 열린 출구, 이어지는 모든 선택지를
실제 UI facade로 실행한다. 지도/스위치/아이템 주입이나 자동 성공은 없다.
`--maps 0,1,2`로 체크포인트 지도 분할, `--max-actions 500000`으로 작업 상한을 설정한다.
예산·선택 한도 누락은 INCOMPLETE이며, 같은 선택 상태/입력의 재방문은 별도 기록한다.
반복 key는 요청 identity3필드만 제외하고 게임 상태는 보존한다.
모든 원본 명령 위치 바이트와 소스/도구 전후 지문을 검증한다. 새 출력만 허용한다.
`MODEL_ACTION_DOMAIN_REPLAYED`는 한 행동+선택 연속의 유한 범위이며 전체 경로 폐쇄나
원본 ARM 동작 동일 인증이 아니다. 결과·잔여446위치는
`docs/rop1-earned-actions-review-2026-09-23.md`와 companion JSON에 있다.

## 팩1 연속 분기·입력 변형·원본 순수 조건식 및 증거 집계

```powershell
node tools/rop-audit/rop1-earned-continuations-review.mjs --root scratch/rop1-audit-15c9ddd --output scratch/rop1-audit-results/boundary-next.json --depth 2 --boundaries-only
node tools/rop-audit/rop1-earned-continuations-review.mjs --root scratch/rop1-audit-15c9ddd --output scratch/rop1-audit-results/inspect-next.json --maps 0,2,12,14,15,16,21,24,27,28,29,31 --depth 3 --inspect-only
node tools/rop-audit/rop1-route-variants-review.mjs --root scratch/rop1-audit-15c9ddd --output scratch/rop1-audit-results/variants-next.json --ids 0,1,2,3,4,5,6,7,8
node tools/rop-audit/rop1-targeted-inputs-review.mjs --root scratch/rop1-audit-15c9ddd --output scratch/rop1-audit-results/targeted-next.json
node tools/rop-audit/rop1-predicates-cpu-audit.mjs --root scratch/rop1-audit-15c9ddd --output scratch/rop1-audit-results/predicates-next.json
node --test tests/rop-audit-rop1-earned-continuations.test.js tests/rop-audit-rop1-route-variants.test.js tests/rop-audit-rop1-targeted-inputs.test.js tests/rop-audit-rop1-predicates-cpu.test.js tests/rop-audit-rop1-coverage-evidence.test.js tests/rop-audit-rop1-earned-actions.test.js tests/rop-audit-rop1-story-route-review.test.js tests/rop-audit-rop1-cpu-corpus.test.js
```

연속 검사 기본은 전체 실제 행동 종류다. `--boundaries-only`는 실제 save/load·미니게임
오답/취소/풀이·획득 타이머 만료·재시도를, `--inspect-only`는 조사/이동/선택만 검사한다.
둘은 동시에 지정할 수 없다. `--depth`1..5, `--max-actions`1..2000000이며 한도 도달은
INCOMPLETE다. 다른 시작 상태/파생 분기를 별도 CLI로 나눌 수 있다. 기존 출력은 덮어쓰지 않는다.

입력 변형은 새 게임부터 재생하여 선택 답변 하나 또는 실제 획득 행동 하나를 바꾼다.
원본 계획 대조군은 동일한 명령열이어야 한다. 변경 후 옛 계획이 맞지 않거나 다른 엔딩이
나오면 `CONTINUATION_STOP_REQUIRES_REVIEW`로 상태/오류를 보존하며 게임 오류로 단정하지 않는다.
targeted 도구의28입력 시나리오는 부품 여섯 순열/회수·선택 대화 생략·미로의 대체 선택이다.

원본 조건식은 CPU의 `EventMgr_onConditions` code5..14를 실행한다. `{token_hex}`는
원본12바이트 Token ABI에1..1024바이트 입력을 공급할 뿐 파서를 대체하지 않는다.
동일성 축약은 원본이 읽는 raw bytes 기준이지 웹의 true/false 기준이 아니다.
획득한 모델 상태를 native 데이터 객체에 공급한다는 경계와 native 경로 검증을 구분한다.

집계 예시(모든 모델 결과는 동일한 기준 JSON/SHA를 사용해야 한다):

```powershell
node tools/rop-audit/rop1-coverage-evidence.mjs --root scratch/rop1-audit-15c9ddd --output scratch/rop1-audit-results/coverage-next.json --model scratch/rop1-audit-results/boundary-next.json --model scratch/rop1-audit-results/targeted-next.json --native scratch/rop1-audit-results/predicates-next.json
```

`--model`은 반복 가능하고 중복 파일은 거부한다. 기준은
`docs/rop1-earned-actions-evidence-2026-09-23.json`이며 `--baseline`으로 바꿀 수 있다.
원본 위치/operand, 남은 집합의 완전 분할, 실제 입력 witness, source/runner 전후 지문,
기준 파일 SHA 및 native 하위 결과 SHA를 검증한다. native 조건 비교를 명령 도달 수에 더하지 않는다.
한도에 걸린 실행의 이미 관측된 명령만 합치고 INCOMPLETE 상태/큐는 그대로 남긴다.
이번 합집합의 잔여52위치와 한계는 `docs/rop1-continuation-review-2026-09-23.md` 및 companion JSON에 있다.

## 팩1 원본 배치 충돌 영역·실제 획득 상태 표본·경계 분할

```powershell
node tools/rop-audit/rop1-object-collision-cpu-audit.mjs --root scratch/rop1-audit-15c9ddd --output scratch/rop1-audit-results/object-collision-next.json --earned-hit-probes
node tools/rop-audit/rop1-earned-continuations-review.mjs --root scratch/rop1-audit-15c9ddd --baseline docs/rop1-continuation-evidence-2026-09-23.json --output scratch/rop1-audit-results/partition-one-next.json --maps 0,2,15,19,22,23,24,27,28,29 --depth 1 --partition-hotspots
node tools/rop-audit/rop1-earned-continuations-review.mjs --root scratch/rop1-audit-15c9ddd --baseline docs/rop1-continuation-evidence-2026-09-23.json --output scratch/rop1-audit-results/partition-three-next.json --maps 0,2,15,19,22,23,24,27,28,29 --depth 3 --inspect-only --partition-hotspots
node --test tests/rop-audit-rop1-object-collision-cpu.test.js tests/rop-audit-rop1-hotspot-partition.test.js tests/rop-audit-rop1-cpu-corpus.test.js
```

충돌 CPU 검사는 원본 `onMsgLoadMap`/`AniObject_SetMotion`/`getEvtObjCol*`를 실행한다.
기본71지도 또는 `--ids 2,15,24,28`의 배치에 대해 초기0과 지도 op30에 명시된 동작을
비교한다. 지도8개 이하의 묶음과2프로세스로 원래 CPU 한도를 유지한다.
종료 코드0은 선언 범위 일치,1은 차이 발견,2는 INCOMPLETE/검사 오류다.
기존 출력은 덮어쓰지 않고 geometry/후속 표본 오류는 완료로 승격하지 않는다.

`--earned-hit-probes`는18개 유지된 엔딩 경로를 새 게임에서 실제 입력으로 재생한다.
idle·커서 표시·현재 동작·위치·오브젝트 표시 조건을 확인하고, 실제 웹이 고른
5픽셀 간격 좌표만 원본 `checkCollision`에 공급한다. 원본의 전체 플레이나
전체 클릭 우선순위/OS 입력 대조가 아니다. 음수 크기를 모두 빈 영역으로 취급하지 않는다.

`--partition-hotspots`는 연속 검사 및 `rop1-earned-actions-review.mjs`에서 선택 가능하다.
충돌 사각형과 활성 방 이동 경계로 좌표를 분할하고 경계·열린 구간 대표점에서
실제 웹 hitTest를 실행한다. 기존5점 방식이 놓치는 가려진 작은 영역을 단위 시험으로
검증했다. 명시된 빈 프레임과 알 수 없는 정보는 구분하며 후자는 fail-closed다.
깊이/행동 예산과 원본/OS 동등성의 한계는 그대로다.

이번 결과는 `docs/rop1-collision-review-2026-09-23.md`와 companion JSON을 참조한다.
332동작 조합의27계산 차이 중 실제 클릭 차이는 지도24의2오브젝트/부호 처리1원인이다.
당시 이벤트가 없는 나머지25조합은 별도 클릭 결함으로 확정하지 않았으나,
아래 후속 원본 선택 우선순위 감사에서 지도32의9조합 판정을 정정했다. 경계 재검사58,049행동에서도
미실행52위치는 그대로이며 전체 팩의 전 동작 검증을 완료하지 않았다.

## 팩1 이벤트 없는 스프라이트의 원본 클릭 우선순위

```powershell
node tools/rop-audit/rop1-noevent-priority-cpu-audit.mjs --root scratch/rop1-audit-15c9ddd --output scratch/rop1-audit-results/noevent-priority-next.json
node --test tests/rop-audit-rop1-noevent-priority-cpu.test.js
```

기존 원본 충돌 원자료와 `docs/rop1-collision-evidence-2026-09-23.json`의 SHA 결합을
검증한다. 다른 색인은 `--geometry-index`로 지정한다. 원자료가 없으면 위 전체 배치
충돌 검사를 실행하고 그 결과를 검증한 색인이 필요하다. 기대값을 웹 geometry로 대체하지 않는다.

18개 실제 웹 엔딩 입력에서 획득한 첫 map/index/motion 배치를 원본 setter에 공급한다.
원본 `Cursor_CheckObject` 전체를 실행하고 실제 cursor/edge/배치 readback을 검증한다.
원본 충돌 영역의 모든 정수 좌표와 주변1픽셀 halo를 검사하며 활성 edge는 제외한다.
대표점은 원본 `Cursor_doingOkKey` 이벤트 전송을 기록하고, 해당 sprite만 숨긴 별도
대조군으로 뒤쪽 target 선택을 확인한다. 대조군을 정상 경로나 새 명령 도달 수에 넣지 않는다.

원본3작업을2프로세스로 실행하며 소스·도구·런타임 전후 지문과 관측 순서/개수를 검증한다.
새 출력만 허용하고0=선언 범위 일치,1=차이 발견,2=INCOMPLETE/검사 오류다.
이 검사는 원본 native의 처음부터 끝까지 획득 경로나 모든 좌표/상태 조합의 인증은 아니다.
원본이 -999를 선택해 막는 곳에서 웹이 뒤 zone을 실행한 결과는
`docs/rop1-noevent-priority-review-2026-09-24.md`와 companion JSON에 있다.

### 남은 이벤트 없는 16조합의 빈 충돌 영역 분류

```powershell
node tools/rop-audit/rop1-empty-noevent-review.mjs --root scratch/rop1-audit-15c9ddd --output scratch/rop1-audit-results/empty-noevent-next.json
node --test tests/rop-audit-rop1-empty-noevent.test.js
```

기존 geometry 원자료/색인의 SHA와 332개 동작 메타데이터를 먼저 재검증한다.
남은16조합은 APK VFS의 전체0/1프레임과 충돌 바이트에 결합한다. 원본 선택 함수의
크기0 거부와 동작별 signed getter를 직접 검토하고, 원본 loader/setter로 대조용
zone을 뒤에 만든다. 다른 오브젝트는 숨기거나 옮긴 명시적 통제 실험이다.
9좌표×표시/숨김을 실제 `Cursor_CheckObject`로 검사하며 새 CPU5작업은2프로세스로 실행한다.
좌표는 실제 지도에서 유효한 커서 범위 안으로 한정하고 매번 원본 getter로 확인한다.
지도32의 -1×-1 이벤트 없는 스프라이트를 별도 차단 대조군으로 남겨, 빈 영역과
음수 영역을 혼동하거나 모든 이벤트 없는 오브젝트를 무영향 처리하지 않게 한다.

실제18엔딩 경로의 표시 상태 관측은 별도로 기록하며, 통제 실험을 정상 플레이나
새 명령 실행 수에 넣지 않는다. synthetic zone의 OK/대사 실행도 하지 않는다.
원본 API 호출 순서/인수/반환, 오브젝트 readback, 원본/도구/런타임 지문을 확인하며
관측 누락/드리프트/예상 밖 결과는 INCOMPLETE다. 새 출력만 허용한다.
종료0은16조합의 선언한 비차단 분류와 기존 차단 대조군이 성립했다는 뜻이지,
전체 팩 동등성이나 모든 클릭/다른 geometry 소비 경로의 통과가 아니다.
상세는 `docs/rop1-empty-noevent-review-2026-09-24.md` 및 companion JSON에 있다.

## 팩1 메뉴 선택 후 경계 이동·잔여 이벤트 발신 체계

```powershell
node tools/rop-audit/rop1-earned-continuations-review.mjs --root scratch/rop1-audit-15c9ddd --baseline docs/rop1-continuation-evidence-2026-09-23.json --output scratch/rop1-audit-results/menu-edge-next.json --depth 2 --menu-edges-only
node tools/rop-audit/rop1-residual-entry-review.mjs --root scratch/rop1-audit-15c9ddd --baseline docs/rop1-menu-edge-evidence-2026-09-23.json --output scratch/rop1-audit-results/residual-entry-next.json
node --test tests/rop-audit-rop1-menu-edge.test.js tests/rop-audit-rop1-residual-entry.test.js
```

획득 상태 행동 생성기는 아이템 선택/전달 준비/획득 인물 선택/순환/해제/인물 초기화를
독립 메뉴 입력으로 포함한다. 기존 즉시 조사/사용뿐 아니라 선택 후 이동을 재생한다.
`--menu-edges-only`는 깊이2 전용이고 inspect-only/boundaries-only와 혼합할 수 없다.
첫 단계 메뉴→다음 단계 활성 경계와 실제 표시 선택지만 검사한다. 단계별 중복 제거
키를 분리해 메뉴 전 상태가 다른 분기의 메뉴 후 상태와 같아도 경계를 누락하지 않는다.
원본 영역·소유·잠금·idle 검사는 그대로 유지하며 지도/스위치/아이템 쓰기는 없다.

잔여 진입점 검사는 원본71지도 바이트에 묶인 함수 참조와 sprite/door/zone/edge/op20,
ARM의 자동 C0/C1/C11 직접 호출을 보수적으로 합친다. 없는 출처와 도달 불가 확정은
다르며 정적 결과를 실행 커버리지에 더하지 않는다. 간접/외부 진입과 손상 메모리는
이 도메인의 증명 대상이 아니다. 보고서에 map filter와 행동 예산도 보존한다.

결과는 `docs/rop1-menu-edge-review-2026-09-23.md` 및 두 companion JSON을 참조한다.
선언 입력 조합34,120행동으로8위치가 추가되어 미실행44개다. 그중30개는 검토한
발신 체계에 C10 출처가 없고14개는 진입점이 있다. 모두 미실행 상태를 유지한다.

## 팩1 잔여 조건·재시도 경로의 보수적 분석

```powershell
node tools/rop-audit/rop1-residual-flow-review.mjs --root scratch/rop1-audit-15c9ddd --baseline docs/rop1-menu-edge-evidence-2026-09-23.json --output scratch/rop1-audit-results/residual-flow-next.json
node tools/rop-audit/rop1-earned-continuations-review.mjs --root scratch/rop1-audit-15c9ddd --baseline docs/rop1-menu-edge-evidence-2026-09-23.json --output scratch/rop1-audit-results/residual-inspect-next.json --maps 0,2,15,23,24,28 --depth 5 --inspect-only --partition-hotspots --max-actions 150000
node --test tests/rop-audit-rop1-residual-flow.test.js
```

이 검사기는 원본 레코드의 이벤트1..4/퀘스트22·24/clear구간/지도 전환을 유한하게
투영한다. 나머지 조건은 양쪽을 허용하고 입력 공간·소유·타이머 제한도 완화하므로,
분석 경로 존재는 정상 입력 도달성 증거가 아니다. 경로 없음도 선언한 쓰기·호스트
전환 계약에 한정하며 전체 native 프로그램의 증명이나 명령 실행 수로 바꾸지 않는다.
부분 초기화 재시도→지도16, 분기의 첫 함수 등록 우선순위와 실패 전 등록 큐를 보존한다.
18엔딩의 획득 idle4,896회가 집합에 포함되는지도 검사하나 이것만으로 완전성을 증명하지 않는다.

추적 상태의768재시도 조합은 원본 CPU 두 작업에서 실제 setter/reset/getter로 대조한다.
호출 인수는 원본 결과의 `calls[]`, 반환 관측은 `observations[]`에 있으므로 전체 순서와
공급 상태 쓰기까지 서로 대조한다. 작업별 오류를 보존하고 소스·도구·런타임 변조,
분석 예산 초과, 누락 관측은 INCOMPLETE다. 기존 출력은 거부한다.
도구 종료0은 선언한 분석과 원본 재시도 계약의 일치일 뿐 팩1 전수 통과가 아니다.

최종43,470상태의 분석은 잔여33개 경로 없음/11개 열림으로 분류했다.
63,006실제 모델 입력 재검사에서도 새 위치가 없어44개 모두 미실행으로 유지했다.
깊이5에서 멈춘6,471상태 이후, 실제 활성 타이머와 충돌/조건의 결합은 열린 범위다.
상세는 `docs/rop1-residual-flow-review-2026-09-24.md`와 companion JSON을 참조한다.

### 활성 타이머와 관련 분기 상태 정밀화

```powershell
node tools/rop-audit/rop1-residual-timer-review.mjs --root scratch/rop1-audit-15c9ddd --baseline docs/rop1-menu-edge-evidence-2026-09-23.json --output scratch/rop1-audit-results/residual-timer-next.json
node --test tests/rop-audit-rop1-residual-flow.test.js tests/rop-audit-rop1-residual-timer.test.js
```

`projectFlow`의 선택적 `trackTimer` 모드는 op22 시작/정지와 busy 만료를 추적한다.
타이머 전용 C11은 시계가 켜졌을 때만 가능하지만, 실제 door/zone/edge/op20의 C11
발신은 꺼진 시계에서도 보존한다. 기본 모드는 이전의 더 넓은 경로 집합을 유지한다.
새 CLI는 이벤트10비트/퀘스트3셀/시계 상태를 함께 추적해181,839상태의 고정점을 구한다.
명령/상태를 직접 실행 커버리지로 더하지 않는다. 잔여36개 경로 없음/8개 열림으로
분류해도44개 모두 미실행이며 전체 동등성은 NOT_PROVEN이다.

원본 op22 Token→실제 GameFrame timer POD(`mainFrame+8`)→drawTimer handoff를
72경계에서 직접 실행한다. 별도24초기화 패턴을 두 번째 CPU 작업으로 병렬 대조한다.
켜짐/꺼짐/재시작/pause/양 소유자/만료±1ms, 인수·시계·원본 상태 읽기·실제 만료 호출을
모두 검증한다. 24패턴은 모든 추적 변수 직곱이 아니다. 관련109회귀와 원자료 해시는
`docs/rop1-residual-timer-review-2026-09-24.md` 및 companion JSON에 있다.

## 팩1 석판 터치·드래그·이미지 로딩 경계 직접 감사

```powershell
node tools/rop-audit/rop1-slate-touch-fast-audit.mjs --output scratch/rop1-audit-results/slate-touch-next.json
node tools/rop-audit/rop1-slate-touch-fast-audit.mjs --root scratch/rop1-audit-3e3410d --output scratch/rop1-audit-results/slate-touch-frozen-next.json
node --test tests/rop-audit-fast-rop1-slate-touch.test.js
```

원본 APK의 VFS 멤버를 메모리에서 읽고 522레코드/석판9이미지의 크기·SHA를
독립 파싱한다. ARM32 24구간과 기존 DEX/ARM64 전달 계약을 검증하며, 실제 원본
지도22·아이템43·F20에서 웹 앱/view를 마운트한다. 위치/선택/성공 상태를 주입하지 않는다.

96,000논리 좌표 판정, 중심 수식53,361조합, 실제 중첩 frame adapter52,785조합,
mounted96입력열을 구분한다. 드래그·끝선·로딩 전 높이·좌표 내림의4원인과
기존 공통 터치 보관 원인을 별도로 분류한다. clamp 때문에 차이가 가려진 열도 남긴다.
원본 크기·실제 loader/Promise는 사용하지만 raster는 투명한 대역이므로 최종 픽셀을
인증하지 않는다. DOM factory의 raster 옵션을 주지 않은 기존 감사 동작은 그대로다.

새32테스트에는 원본 변조 거부, 정상 대조군, 실제 이동 delta 반전, 좌표 adapter
대조군과 상태 주입 금지가 포함된다. 지문이 불안정하면 INCOMPLETE, 예상 밖 대조군
차이는 REVIEW_REQUIRED, 확인 범위의 차이는 DIFFERENCES_FOUND(exit1)다.
현재·동결은 별도 프로세스로 병렬 실행하고 출력 덮어쓰기/ESM 재사용은 거부한다.
기존 회귀8실패 및 실기기/렌더링/전체 경로 미검증 범위는
`docs/rop1-slate-touch-direct-audit-2026-09-23.md`를 참조한다. 전체 팩은 NOT_PROVEN이다.

## 팩1 원본 상태를 이어가는 처리 루프 대조

```powershell
node tools/rop-audit/rop1-native-story-review.mjs --root scratch/rop1-audit-15c9ddd --output scratch/rop1-audit-results/native-story-next.json
node --test tests/rop-audit-rop1-native-story.test.js
```

`rop1_native_story_cpu.py`는 원본 지도105 로드부터 Process/Render/대화 확인을
이어가고 GameFrame 소유권·해제된 Token·빈 큐가 함께 확인될 때만 종료한다.
웹 상태·아이템·큐·성공 결과를 원본에 주입하지 않는다. 첫 방의 두 정수 좌표
조사까지 원본에서 획득한 상태로 이어가며 확인 키 간격1/4의 두 작업을 병렬 실행한다.

관측된 Token prefix를 전체 원본 함수 바이트열과 대조하고 실제 명령 경계에
연결한다. Queue_release의 signed -1 sentinel, 즉시 실행된 명령, 모든 호출·
인수·시계·프레임·입력의 누락을 검사한다. 좌표 clamp, 선택지/미니게임의 미제공
입력 계획, 예산 초과·원본 오류·지문 변화는 미완료다. 기존 출력은 거부한다.

이 검사는 명시된 API bootstrap/지도 로드와12개 논리 상태 묶음의 대조다.
실제 타이틀/새 게임 메뉴·OS 입력·전체 스토리·픽셀/음향·프레임 타이밍 인증이 아니다.
초기 useData의 원시 상태 차이는 지우지 않고 보고하며, 차이 검출도 정상 감사
종료0이다. 도구 실패는 INCOMPLETE/종료2다. 결과와195관련 회귀는
`docs/rop1-native-story-review-2026-09-24.md` 및 companion JSON을 참조한다.

`--route first-room`은 같은 원본 CPU를 첫 아이템 사용·전달·문 해제·지도1 진입까지
이어간다. 메뉴를 API로 강제 개방하거나 소유 슬롯/인물 결과를 쓰지 않고 실제
키 누름→처리/그리기→해제를 사용한다. 2×2 팝업의 전달은 아래→오른쪽이다.
키마다 전후 메뉴 메모리와 소유자·시계·커서 값을 기록하고 대조기가 재검증한다.
전달 전용 단계에는 조사 이벤트를 만들지 않는다. 웹은 앱과 같은 카탈로그 함수를
GameSession에 연결하며, 정상 사용 직후의 상태는 inspect 이전에 관찰한다.
웹 action facade 대조이지 앱 전체 메뉴 UI/픽셀의 동일성 인증은 아니다.
획득 상태에서도 남는 useCursorIdx 차이는 기존 P1-USE-CURSOR-MEMORY로 구분한다.

```powershell
node tools/rop-audit/rop1-native-story-review.mjs --root scratch/rop1-audit-15c9ddd --route first-room --output scratch/rop1-audit-results/native-firstroom-next.json
```

첫 방 후속 근거와 검사기 카탈로그 누락 수정은
`docs/rop1-native-firstroom-review-2026-09-24.md` 및 companion JSON을 참조한다.

`--route early-rooms`은20개 실제 입력으로 사무실 두 조합·복도를 거쳐 병실3
진입까지 이어간다. 조합의 재료 제거/결과 삽입 관측을 실제 확인 키 호출·단계·
프레임·시계에 연결하고 키/상태 연속성을 검증한다. 지도2의 기존 모델 좌표170은
원본 이동에서164로 제한되므로, 직접 검토한164,142를 양쪽에 명시적으로 공급한다.
기존 경로 파일과 원본 readback은 바꾸지 않는다. 출력의 진행 로그는 성공 증거가 아니다.

```powershell
node tools/rop-audit/rop1-native-story-review.mjs --root scratch/rop1-audit-15c9ddd --route early-rooms --output scratch/rop1-audit-results/native-earlyrooms-next.json
node --test --test-concurrency=2 tests/rop-audit-rop1-native-earlyrooms.test.js tests/rop-audit-rop1-native-story.test.js tests/rop-audit-fast-rop1-cursor.test.js
```

두 CPU의698명령/고유349위치와371관련 회귀, 실패 좌표 계획, 초기 지도0 로더
대조군은 `docs/rop1-native-earlyrooms-review-2026-09-25.md` 및 companion JSON 참조.
초기 지도0은 실제 C0가105/106으로 보내므로 오프닝을 생략하는 지름길이 아니다.
이 대조군의 F3 두 명령 실행은 정상 획득 입력 커버리지에 넣지 않는다.
기존 상태 차이를 유지하며 전체 팩/전체 메뉴 UI·픽셀·음향 동등성은 NOT_PROVEN이다.

`--route chapter-approach`은 오프닝부터101개 입력으로 지도17의 첫 미니게임
요청 직전까지 이어간다. 첫 미니게임을 여는102번 입력은 포함하지 않는다.
추가 조합, 두 결과 아이템 분해, 서로 다른 인물 행으로의 전달, 실제 커서 위치를
통한12개 하단 출구 이동을 다룬다. 후보 인물의 활성 목록·선택 인덱스·원본 프로필
설정 호출을 읽고 웹의 실제 카탈로그/획득 상태와 비교한다. 방 경계는 원본
`Cursor_doingOkKey`가 실제로 발신한 `EventMgr_onMsgMoveEdge`까지 확인한다.

분해 결과 알림은 두 번의 확인이 필요하다.35번 조사의 기존 소수 좌표를 단순
내림하면 웹에서 다른 영역이 선택되므로, 검토한 정수 좌표123,151을 양쪽 입력에 명시했다.
원래 경로 파일, 원본 선택 결과, 가방·플래그는 고치거나 주입하지 않는다.
웹은 action facade와 커서 API 대조이며 전체 메뉴 UI/OS 키 입력의 대조는 아니다.

```powershell
node tools/rop-audit/rop1-native-story-review.mjs --root scratch/rop1-audit-15c9ddd --route chapter-approach --output scratch/rop1-audit-results/native-chapter-approach-next.json
node --test --test-concurrency=2 tests/rop-audit-rop1-native-chapter.test.js tests/rop-audit-rop1-native-earlyrooms.test.js tests/rop-audit-rop1-native-story.test.js
```

이 긴 경로만 job에 host 호출 예산80,000,000을 명시한다. 기존 기본 예산은
10,000,000이며 허용 상한100,000,000이다. 이 경로의 단계별 한도는3,000프레임이다.
기존1,500 한도에서4프레임 확인 간격의75번 장면이 종료되지 않아 한도를 명시적으로
늘렸고 실패 출력을 별도로 보존한다. 다른 경로의1,500 한도, 호출별30초와 실패
판정은 유지한다. 누적 호출 수와 순서 해시를 초기화하지 않는다.
원본 PNG/게임 처리를 웹 결과로 치환하지 않으며 예산 초과는 INCOMPLETE다.
실행 중 도구 코드가 바뀌면 전후 지문 검증에서 거부한다.

두 원본 실행의3,804명령 관측/고유1,854위치,378회귀, 입력 계획/프레임 한도의
실패 기록과 현재 소스 재검산은 `docs/rop1-native-chapter-approach-review-2026-09-25.md`
및 companion JSON을 참조한다. 명령/상태의 선언 범위 대조이며 첫 미니게임 실행·
전체 챕터·전체 픽셀/음향/OS 입력의 동등성은 NOT_PROVEN이다.

## 팩1 첫 미니게임까지 원본 연속 실행

```powershell
node tools/rop-audit/rop1-native-wall-story-review.mjs --root scratch/rop1-audit-15c9ddd --output scratch/rop1-audit-results/native-wall-story-next.json
node --test tests/rop-audit-rop1-native-wall-story.test.js tests/rop-audit-rop1-native-chapter.test.js
```

`rop1_native_wall_story_cpu.py`는 같은 CPU에서101개 입력을 먼저 실행한 뒤,
실제로 획득한 망치를 메뉴에서 사용하고 지도17의 정수 좌표149,54를 조사한다.
미니게임 진입을 직접 호출하거나 저장된 CPU/플래그/가방/성공값을 넣지 않는다.
두 작업의 대화 확인 간격은1/4이며 각각 새 CPU에서 시작한다.

벽 부수기는103키 입력 계획이다. 안내 확인, 위/왼쪽 경계, CLR, 여섯 칸의15회
타격과 이미 부서진 첫 칸의 추가1회, 성공 확인을 포함한다. 각 키의 누름 직후·
Process 직후·Render 직후·해제 후 메모리와 실제 `_iKeyCode`를 읽는다.
원본 `MiniGame_KeyProc → Process`는 Render 안에서 실행되며 성공은 실제
`MiniGame_ExitMiniGame(1)` 호출과 이후 지도 재진입/명령으로 확인한다.

101단계 prefix는 기존의 엄격한 원본 검증기로 별도 재검증하고 새 suffix의
모든 API 호출·인수·시계·입력·관측 연결도 확인한다. 읽어 온 메모리가 기대 상태와
다르면 차이로 보존한다. 출력/한도/봉인 실패를 전체 통과로 바꾸지 않는다.

웹 비교는 실제로 얻은 GameSession에 실제 MiniGameSession과 키 의미 함수를
연결한다. prefix 관찰기를 먼저 해제하여 후속 실행이 이전 기록을 변경하지 못하게
한다. 대기 중 상태는 읽기 전용으로 투영하며 idle 전용 저장 API를 우회 호출하거나
복원하지 않는다. 숫자2/8은 사용자가 요청한 PC 숫자패드 규약과 달라 원본50/56을
웹 ArrowUp/ArrowDown에 의미상 대응한다. 동일 OS 키, 마운트된 앱 UI, 프레임별
최종 픽셀/음향 또는 전체 미니게임 동등성의 인증은 아니다.

두 새 원본 실행의206키·추가66명령·48상태 필드 대조, 기존 기억값 차이,
분리 초기화의 첫 입력 무시와 정상 경로 대조,385회귀/11증거 변조 대조군은
`docs/rop1-native-wall-story-review-2026-09-25.md`와 companion JSON을 참조한다.
전체 팩 동등성은 NOT_PROVEN이며 미검증 범위를 유지한다.

## 팩1 첫 엔딩까지 원본 연속 실행

```powershell
node tools/rop-audit/rop1-native-cycle-review.mjs --root scratch/rop1-audit-15c9ddd --output scratch/rop1-audit-results/native-first-ending-next.json
node --test tests/rop-audit-rop1-native-cycle.test.js tests/rop-audit-rop1-native-wall-story.test.js tests/rop-audit-rop1-native-chapter.test.js
```

`rop1_native_cycle_cpu.py`는 새 원본 CPU에서 오프닝과 앞103단계를 다시
실행한 뒤104~155단계를 같은 상태로 이어간다. 두 CLI 작업의 대화 확인
간격은1/4프레임, 시계 간격은55ms다. 조합·분해·전달·사용 해제는 원본 메뉴와
키를 거치며, 후속 미니게임1~5는482회 키 누름/598그리기 프레임을 사용한다.
퍼즐의49~57은 칸 선택,−5는 정답 확인이고, 석판의 층 선택은42/48/35다.
석판은 실제−16키로 돌아오며 성공으로 바꾸지 않는다.135단계에는 원본49키와
기존 웹 경로의`clearUse`를 입력한다. **같은 의미의 입력이 아니다.** 원본49는
`GameData_initOtherUser(0x3b5b4)`로 인물 바이트만 비우지만`clearUse`는 세 바이트를
모두 비운다. 메타데이터의`clear_use_key`는 과거 경로의 clear 입력에 붙인 이름이며
원본 전체 사용정보 해제 API라는 뜻이 아니다.135/136의 튜플 차이는 입력 대응의
한계로 보존하고 게임 결함이나 동등성 통과로 세지 않는다. 웹 앱의 실제 숫자1은
`resetActorAction → resetUseActor`이며, 이 감사의 clear facade와 다르다.

기존 브라우저 경로의108/110/129단계 좌표는 원본 커서의 오른쪽 한도 밖이었다.
두 실행에 공통으로 검토한196,46/196,103을 입력하며, 원본 좌표 읽기는 계속
요청값과 정확히 일치해야 한다. 계획의 모든 후속 좌표를 이미지의4..size−10
범위로 사전 검사한다. 알 수 없는 좌표를 자동 보정하거나 원자료를 정규화하지 않는다.

CPU·웹 모두 미니게임 결과를 실제 입력에서 생성한다. 가방/플래그/큐/스크립트
쓰기, 직접 성공 API, 저장된 CPU·게임 상태 복원은 정상 경로에 없다. 앞 구간은
독립적으로 검증할 수 있는 경계로 보존하고, 이전 관찰기를 해제한 실제 웹 세션을
이어받는다. 추가 구간의 모든 호출·시각·관측 연결·키·상태·명령 위치를 검증한다.

긴 실행은 `heap_limit_bytes=201326592`(192MiB)를 명시한다. 원본 실행기의 기본
64MiB는 유지한다. 페이지 단위64~192MiB 밖의 값은 거부하며, 부족한 할당은
할당 포인터/목록을 변경하지 않고 실패한다. 해제 주소를 재사용하지 않는 단순
호스트 할당기이고, guest에 반환하는 free/total도 이 한도를 따른다.
이는 실제 Android 메모리 관리나 저메모리 동작의 동등성 증거가 아니다.

같은 Python 도구의`--component`모드는 미니게임을 직접 열고 초기 키 해제를
입력하는 짧은 대조군이다. 입력은`{mini, ops, step_ms:55}`이며`ops`는
`cycleMiniPlan`/`mini_plan`의 고정 계획만 허용한다. 출력 kind/status를 정상 경로와
구분하므로 이 대조군을 아이템 획득부터 이어진 경로로 승계하지 않는다.

그리기와 키 해제 경계의 드라이어 원시 단계/지연값은 제거하지 않고 기록한다.
원시 상태 차이와 실제 성공 팝업 시점 차이는 구분해서 해석해야 한다. 웹 쪽은
실제 VM/규칙/일부 입력 함수를 사용하되 mounted 앱/DOM/controller나 같은
프레임 스케줄이 아니다. 최초 엔딩 소유자 로드에서 멈추며, 엔딩 확인·재시작,
나머지 회차/분기·최종 픽셀·음향·OS 입력까지 검사 완료한 것으로 취급하지 않는다.

## 팩1 공용 인물 카탈로그 연결과 승계 없는 실행 재집계

```powershell
node tools/rop-audit/rop1-catalog-context-review.mjs --root scratch/rop1-audit-15c9ddd --output scratch/rop1-audit-results/catalog-context-next.json
node --test --test-concurrency=2 tests/rop-audit-rop1-catalog-context.test.js tests/rop-audit-rop1-coverage-evidence.test.js
```

공용 `loadRoomModules`는 실제 앱과 같은 인물 카탈로그 의존성을 공급한다.
앱 연결 코드/카탈로그 모듈/자원/로더 지문이 결과의 `catalog_context`에 결합된다.
연결 코드를 인식하지 못하면 검사를 중단한다. `omitted-control`은 과거 검사기
의존성 누락을 재현하는 명시적 대조군이며 원본 게임 결과로 취급하지 않는다.

카탈로그 검사는 두 독립 프로세스에서18엔딩을 재생하고 후보/메뉴 행동 차이를
측정한다. 원본 ARM의25프로필 조회와50인물 쓰기 통제 실험도 별도로 비교한다.
전체 스토리의 원본 실행이나 전체 메뉴 UI·픽셀 대조라는 뜻은 아니다.

`rop1-coverage-evidence.mjs --fresh --model <result> ... --output <new-file>`은
기존 baseline 실행 실적을 승계하지 않고 빈 집합에서 실제 관측 명령 위치만 센다.
`--fresh`와 `--baseline`/`--native`는 함께 쓸 수 없다. 원본 위치·소스/도구 전후
지문·앱 카탈로그 연결·실패·실행 집합/미실행 집합을 검사하고, 분기 탐색의 남은 큐나
변형 경로 중단을 완료로 바꾸지 않는다. 작업 자체에 사용된 과거 target baseline은
목표 선정에만 쓰이며 새 집계에0개 실적을 제공한다. 기존 출력 덮어쓰기는 거부한다.

2026-09-25 재검사는8개 작업438,727행동, 승계0/실행9,496/미실행44다.
초기 집계에서 빠진6곳은 별도 깊이3 조사로 다시 실행했다. 관련352회귀 통과와
모든 원자료 해시/제한은 `docs/rop1-catalog-context-review-2026-09-25.md` 및
companion JSON을 참조한다. 게임 소스 수정이나 전체 팩 완료 선언은 아니다.

## 팩1 미니게임 입력 후 픽셀·상태 병렬 대조

```powershell
node tools/rop-audit/rop1-mini-action-pixel-audit.mjs --output scratch/rop1-audit-results/mini-actions-new.json
node tools/rop-audit/rop1-mini-action-pixel-audit.mjs --native-audit scratch/rop1-audit-results/mini-actions-new.json --output scratch/rop1-audit-results/mini-actions-replay.json
```

7종 미니게임의 풀이/석판 이동과 4종 오답 입력을 원본 ARM 프로세스 3개로
실행한다. 네이티브 `MainFrame_Process/Render` 소유자를 호출하며,
`Render` 안의 처리 함수를 별도로 중복 호출하지 않는다. 실제 mounted 웹
뷰·컨트롤러에는 55ms당 scheduler 콜백 세대 한 번만 공급한다.

원본은 전역 포인터가 가리키는 할당 블록을 크기 검증 후 읽어 각 프레임의
보드·열량·stage·숫자·팝업과 픽셀을 함께 비교한다. 임의 주소 접근이나
미니게임 상태 쓰기/성공 주입은 없다. 원본 전화기 숫자 2/8 방향은 웹에서
화살표 의미로 대조하며, 사용자가 요청한 PC 숫자패드 방향 전환을 결함으로 세지 않는다.

`--native-audit`는 완료·소스 봉인이 있는 이전 감사의 원본만 재사용한다.
APK/ELF, 원본 산출물, CPU·의존 런타임 파일 해시와 모든 호출/인자/시각,
읽기 크기·순서, 프레임 레이블/바이트 해시를 확인한다. 수정된 웹은 항상
다시 실행하며 재사용 출처를 기록한다. 원본이나 도구·런타임이 바뀌면 거부한다.
검사 중 소스/원본/런타임/증거가 달라지면 `INCOMPLETE`다.

원본 직접 로더와 웹 선행 아이템/플래그가 명시된 컴포넌트 비교이며,
새 게임부터 연속 도달한 전체 경로나 모든 입력 조합을 뜻하지 않는다.
Canvas 팝업·fallback 글꼴은 실제로 캡처된다. CSS/DOM·브라우저 합성·음향·OS
입력은 제외한다. 특히 팝업 잔여 픽셀을 단순한 DOM 누락으로 확정하지 않는다.
상태가 어긋난 프레임은 순수 그리기 결함과 분리하고 전체 팩 판정은
항상 `NOT_PROVEN`으로 유지한다.

### 애니메이션·팝업 추가 검사

후속 입력은 컨트롤러를 직접 호출하지 않고 실제 `.mg-root`의 keydown/keyup
리스너로 보낸다. ID0에서는 뷰가 망치·파편 트리거도 소유하므로 컨트롤러만
호출하는 경로로 키보드 화면을 검증할 수 없다. 입력/자원 준비의 즉시 재그리기는
애니메이션을 전진시키지 않고, 예약 프레임의 `advance`만 전진시킨다.

기본 11경로와 별도로 아래 7경로는 안내창·진행 화면에서 각각 12프레임 동안
입력 없이 대기해 반복 렌더와 화살표 위상을 검사한다(총 182프레임).

```powershell
node tools/rop-audit/rop1-mini-action-pixel-audit.mjs --cases 0-idle-phases,1-idle-phases,2-idle-phases,3-idle-phases,4-idle-phases,5-idle-phases,6-idle-phases --output scratch/rop1-audit-results/mini-idle-new.json
node tools/rop-audit/rop1-mini-popup-pixel-cpu-audit.mjs --output scratch/rop1-audit-results/mini-popup-new.json
node tools/rop-audit/rop1-wall-render-cpu-audit.mjs --output scratch/rop1-audit-results/wall-new.json --route view --rng host
```

팝업 원시요소 검사는 7종 × 안내/성공/실패 × 5위상의 105조건을 한 고정 배경에
그린다. 일부 조합은 정상 플레이에서 도달하지 않으므로 실제 입력 경로 검사와
구분한다. 벽 도구의 `--rng native-control`은 관측한 원본 흔들림 좌표를 웹에
공급하는 **별도 대조군**이다. 기본 난수 실행의 불일치를 가리거나 원본 PRNG가
일치한다는 증거로 사용하지 않는다. 모든 0px 수치는 명시된 RGB565 프레임버퍼
대조 조건이며, 물리 화면의 8비트 색 변환까지 검증한 수치가 아니다.

각 프레임의 `exported_rgba_control`은 원본 PNG 내보내기의 반올림 확장과
웹 RGBA 4채널을 허용 오차 없이 따로 비교한다. RGB565 재압축에 가려지는
하위 채널 차이를 보존하되, 이 내보내기 변환을 실제 Android 출력으로
확정하지 않는다. `primary_pixel_domain`이 결과 상태의 판정 범위를 명시한다.

### 타이틀 색·방 페이드·원본 난수 후속 검사

```powershell
node tools/rop-audit/rop1-title-cpu-audit.mjs --output scratch/rop1-audit-results/title-new.json --image-prefix scratch/rop1-audit-results/title-new
node tools/rop-audit/rop1-title-cpu-audit.mjs --native-audit scratch/rop1-audit-results/title-new.json --output scratch/rop1-audit-results/title-replay.json
node tools/rop-audit/rop1-entry-pixel-cpu-audit.mjs --native-audit scratch/rop1-audit-results/cursor-root-cause-final-2026-09-27.json --output scratch/rop1-audit-results/entry-new.json --shots 0,19,24,43,111
```

타이틀은 41프레임 주기와 다음 첫 프레임을 비교한다. 재사용하는 원본의
호출·인자·시각·관측 순서·RGB565 바이트와 APK/ELF/CPU 의존 런타임 해시를
모두 확인한다. 방 진입 검사도 watch 명령을 포함한 동일 검증을 적용하며
양쪽 모두 내보내기 RGBA 차이를 별도로 보존한다. 재사용은 새 원본 실행이
아니며, 웹은 현재 소스로 다시 실행한다. 현재 설치된 CPU 런타임의 전체
파일 목록을 재구성하여 누락된 의존성도 거부한다. 타이틀의 raw
`--native-input`은 개발 통제용 INCOMPLETE이며, 정식 재사용은 봉인된
생산 결과와 원본 파일 해시를 연결한 `--native-audit`만 허용한다.

원본 타이틀의 gAMA 미적용과 /256 정수 이미지 합성은 실제 CPU 비교로
분리했다. 제품은 타이틀 로딩에만 감마 제거 옵션을 적용하고 기본 이미지
캐시와 구분한다. 팩1 방 페이드도 명시된 nativeRgb565 경로만 정수 합성한다.
타팩의 기본 로딩·그리기 정책을 이 검사만으로 함께 변경하지 않는다.

`rop1_wall_rng_cpu.py`는 원본 ELF의 UM_Random/UM_Rand 실행과 상태 쓰기를
읽기 전용으로 관측한다. 원본은 ELF 초기 31-word 테이블의 additive ring이며,
시계로 seed하지 않고 방 흔들림과 벽 흔들림이 프로세스 수명 동안 공유한다.
`createPack1NativeRandom()`은 새 원본 프로세스를 모델링하는 감사용 인스턴스다.
방/효과/미니게임이 바뀔 때마다 새로 생성하면 원본과 다른 실행이 된다.

## 정상 입력·프레임 소유권 재사용 기반 (2026-10-02)

```powershell
node tools/rop-audit/rop1-parity-suite.mjs --mode run --jobs normal-web-raf-boot --workers 1 --output-dir scratch/rop1-audit-results/normal-raf-boot-new
node tools/rop-audit/rop1-parity-suite.mjs --mode verify --batch scratch/rop1-audit-results/normal-raf-boot-new/batch.json --output-dir scratch/rop1-audit-results/normal-raf-boot-saved-new
node tools/rop-audit/rop1-normal-touch-contract.mjs --describe --apk roomofprey1_64bit_v6.apk
```

기존 부팅/첫 방 프로필은 유지한다. 새 `normal-web-raf-boot`는 동일한 고정
30초/55ms/96pulse 예산에서 원래 웹 앱 전체 모듈을 실행하고, 입력 없이
타이틀 게이트까지 관측한다. 브라우저·원본 CPU·미니게임은 실행하지 않으며
게임/픽셀 승인 실적은 항상 0이다. 출력 경로는 새 경로만 허용하고 재시도하지 않는다.

선택적 realm RAF 브로커는 원래 app/controller의 제한된 AST 호출 위치와
소스/compiled 해시, 실제 Inspector script/context에만 프레임 등록·취소를
귀속한다. 앱 콜백과 imported-mini 콜백을 구별하되 콜백 자체를 바꾸거나
브로커에서 실행하지 않는다. 별도 큐 기록에는 pulse 시작·종료·취소·clear와
소유자 관측이 포함된다. 기존 lifecycle/clock 기록의 형식은 유지한다.

`rop1-normal-raf-evidence.mjs`는 저장된 소스와 기록만 읽어 AST·큐 순서와
취소·다음 pulse 예약·선택적 소유자 은퇴 관측을 검산한다. 실제 ACK나 재도달을
증명하지 않는다. 새 부팅 전용 검산기는 이를 기존 부팅의 PNG/source 검산에
추가하고, 같은 pulse·전체 RAF 기록과 별도 Inspector 모듈 식별 기록을 1:1
연결한다. 원래 앱이 직접 시계를 읽지 않는 경우에도 compilation 식별 기록은
필수이며, 해당 모듈의 clock-read가 있을 때는 그 script/context도 교차 대조한다.
저장 검산에서는 게임·Canvas·VM·현재 설치 런타임을 실행하지 않는다.

입력 테이프는 제품이 처리하는 정확한 29개 key/code 튜플을 허용한다.
상단/숫자패드 숫자, 화살표, Enter/Escape/i, 제품의 `*`/`#` 별칭이 포함된다.
숫자 방향을 자동 번역하거나 소유자/상태 API로 대체하지 않으며, 기존 첫 방
프로필의 Enter 1회는 그대로다. 물리 키보드와 전화기 입력의 동등성 증명은 아니다.

공개 터치 계약은 고정 원본 APK의 DEX/ARM64 bridge/ARM32 JNI 바이트를
재파싱하여 호출과 인자 `[0x30004000, 0, event, x, y, pointerId]`를 고정한다.
이는 소스만의 계약이며 OS/게임 실행은 0이다. 저장 JSON은 독립 재유도 후에만
검산되고, 인자 계획의 `execution_authorized`는 false다. 과거 커서 함수 직접
호출을 정상 터치와 동등하다고 승인하지 않는다.

남은 경계: 원래 미니게임 `defaultNow`의 `perf.now()` lexical alias는 현재
literal-only 시계 registry 밖이다. 후속 정상 미니게임 프로필에 전용 시계
귀속/공개 터치/실제 획득·성공·ACK·재진입 증거가 필요하다. 이번 부팅 진단이나
합성 테스트 수를 전체 ROP1·정상 미니게임 완료·물리 화면 1px 일치로 세지 않는다.

## 미니게임 성분 재검사와 저장 차이 집합 (2026-10-02)

```powershell
node tools/rop-audit/rop1-parity-suite.mjs --mode run --jobs pixel-mini-actions,pixel-mini-idle,mini-invalid4,mini-invalid5 --workers 2 --output-dir scratch/rop1-audit-results/mini-new
node tools/rop-audit/rop1-parity-suite.mjs --mode verify --batch scratch/rop1-audit-results/mini-new/batch.json --output-dir scratch/rop1-audit-results/mini-saved-new
node --test tests/rop1-mini-difference-sets.test.mjs
```

`rop1-required-inputs.mjs`가 실제 미니 로더의 30개 직접 파일과 원본 MF71 기록을
실행 전에 확인하고 별도 입력 closure에 바이트/SHA를 연결한다. MF 기록은
manifest뿐 아니라 보유한 원본 APK의 VFS payload와 직접 대조해야 한다.
실패 자료는 보존하고 원인이 해결된 뒤 새 출력·고정 체크아웃을 사용한다.

`compareMiniDifferenceSets({original, web, control})`는 게임을 실행하지 않는
순수 저장 바이트 검산이다. 각 입력은 `{width:240,height:400,rgba}`이며
RGBA8·RGB565·alpha 전체 좌표의 고정 비트맵/SHA/행별 개수를 보존한다.
선택적 control의 제거·잔존·신규 좌표를 따로 기록하고 원래 판정·개수를
변경하지 않는다. control 바이트를 받았다는 사실만으로 독립 재그리기,
출처·제품 원인·OS 커서를 승인하지 않는다. alpha는 RGB 양자화와 별도로
표시하며, RGBA8은 허용 오차 없이 네 채널 모두 비교한다.

이번 고정 실행은 7종/20계획/941프레임에서 관측 상태와 RGB565가 일치했고,
941프레임 모두 8비트 PNG 차이가 남았다. 외곽 장식 control의 21프레임은
이미 일치하는 ID0 흔들림에 고정 좌표 장식을 추가하여 차이를 새로 만들었다.
누락된 장식 결함이라고 판정하지 않는다. 전체 스토리의 실제 획득 진입,
결과 ACK·방 복귀, 내부 위상 전부·OS/브라우저/음향은 이 성분 계획 밖이다.
상세 수치와 원형 스크린샷은 `docs/rop1-mini-pairs-review-2026-10-02.html`에 있다.

## 실제 첫 엔딩의 긴 대화: 고정 5구간 검사 경로

```powershell
node --experimental-vm-modules tools/rop-audit/rop1-normal-first-ending-audit.mjs --output ABSOLUTE_NEW_RESULT_JSON --popup-ack-enter --cursor-inspect-key --ending-scene-segments
```

이 별도 진단 경로는 새 게임의 실제 app/DOM 입력으로 102행, ID0,
104~155행과 ID1~5를 이어간다. 기존 원본 숫자5 경로·Enter 경로·커서 경로의
실패와 한도는 바꾸지 않는다. Enter 팝업 ACK 및135행 추가 Digit1은
명시적인 웹 입력 차이이며 원본 키 입력 일치나 제품 수정이 아니다.

155행은 원본 소스의 고정 경계 5곳으로만 나눈다.

| 구간 종료 | 소스 기반 입력 상한 | 각 구간 입장 한도 |
|---|---:|---:|
| 108/F3 pc5 첫 대화 생성 | 73 | 192입력 /512펄스 |
| 109/F2 pc7 첫 대화 생성 | 82 | 192입력 /512펄스 |
| 109/F2 pc43 초상105 대화 생성 | 36 | 192입력 /512펄스 |
| 109/F1 pc3 첫 대화 생성·event156=1 | 50 | 192입력 /512펄스 |
| 같은 세션 GameOver1 ready+paint | 42 | 192입력 /512펄스 |

지도·글꼴·VM·상태·app·scene·text의 정확한 소스 SHA, 최초155행 switch
벡터와 실제 새 대화 page/reveal/identity를 확인한다. 순서 이탈, 재진입,
예기치 않은 idle, 소유자 교체, 대화 소비, 한도 초과는 즉시 중단한다.
경계는 지역 카운터의 시작점만 바꾸며 게임 상태·입력·시계·전역 한도를
변경하지 않는다. 전체155행 입력/펄스와 각 경계 before/after를 모두 보존한다.
전역18,000펄스·16,384입력·50,000행·PNG128MiB·240초 및 원자료512MiB는 유지한다.
구간512펄스는 fail-closed 한도이지 완주가 보장된 시간 상한이 아니다.
VM이 최초 `wait=gameover`를 기록한 순간에는 아직 화면 소유자가 없다.
`frameLoop`의 terminal 분기가 일반 `gameStep`보다 먼저 실행되므로,
정확한109/F1 pc28 요청에서 실제 공유 RAF 펄스를 딱 한 번 전달해
소유자 생성을 관측한다. 이후에도 소유자가 없으면 중단한다. 입력·직접
mount 호출·자동 재시도는 없고 해당 before/after와 펄스는 원자료에 남긴다.
전체 주행 기록은 최상위 `/earned_route`에 한 번 보존하고 성공 요약은
status·summary·`evidence_pointer`만 기록한다. 고유 관측값을 버리지 않고
같은 거대 스냅샷의 중복 직렬화를 피한다. 원자료 저장 실패 시에도 worker
결과의 짧은 진단 메타데이터는 남지만 그 실행에 성공·픽셀 대조 크레딧을 주지 않는다.

성공해도 첫 GameOver의 준비·그리기 **진입만** 확인한다. 이후 엔딩 ACK,
크레딧·새 회차·ID6·다른 엔딩·원본 전체 화면/음향/물리 입력 및1px
일치는 이 결과로 인증하지 않는다. 이전 실패 원자료는 그대로 보존한다.

### 같은 세션의 첫 엔딩 연출 → 자동 다음 회차 진입

위 다섯 대화 구간 뒤 `--nextcycle-owner`를 붙이면 첫 GameOver 화면에서
같은 앱 세션과 공유 RAF를 계속 사용해 자동 map105 진입까지 관측한다.

```powershell
node --experimental-vm-modules tools/rop-audit/rop1-normal-first-ending-audit.mjs --output <새 결과 경로> --popup-ack-enter --cursor-inspect-key --ending-scene-segments --nextcycle-owner
```

추가 입력·직접 resolver 호출·상태 대입은 없다. kind1의 소스상 302개
controller step 중 첫 paint가 쓴 1개를 제외한 301개를 관측하며,
최대 옵션 간격166ms와 공유55ms 기준으로 1,204펄스까지만 허용한다.
기존 전역 시간·입력·행·이미지·원자료 한도는 그대로다. 원래 resolver의
실제 호출을 한 번 전달하면서 기록한 before/after와 마지막 paint를 확인하고,
같은 세션의 clearCount=1, 빈 소지품, useData 초기화 및 profile 보존을 검산한다.
새 회차 오프닝·ID6·크레딧·다른 엔딩이나 원본 전체 일치를 인증하지 않는다.

### 수정된 제품의 원래 키 입력 재검사

```powershell
node --experimental-vm-modules tools/rop-audit/rop1-normal-first-ending-audit.mjs --output <새 결과 경로> --native-keys-nextcycle
```

이 독립 실행 모드는 팝업 확인에 원래 Digit5를 사용하고, step135의 원래
Digit1 한 번만 보낸다. Enter 대체나 추가 Digit1 보정은 없다. 수정된 제품의
같은 세션에서 새 게임 → 미니게임0~5 → 첫 엔딩의 다섯 대화 구간 → 자동
다음 회차 map105 진입을 관측한다. 기존 진단 모드와 상한은 그대로 보존하며
새 플래그는 다른 진단 플래그와 혼용할 수 없다.

정상 키로 해당 경로를 통과했는지 확인하는 회귀 검사이며, 원본 실행 시각,
물리 입력, 전체 픽셀 일치 또는 아직 실행하지 않은 두 번째 회차·미니게임6의
완료를 뜻하지 않는다. 미니게임3은 원본에서도 그림 정렬·열람 후 복귀하는
단서 화면이며 별도 승리 판정은 없다.

### 선택적 저메모리 증거 보관

`rop1-evidence-archive.mjs`는 기존 JSON/gzip 결과와 판정을 변경하지 않는
별도 보관 형식이다. 반복된 snapshot/dom/menu/mini의 원문 바이트를 SHA 사전으로
공유하고 작은 gzip 청크에 저장한다. 원문 필드, 순서, UTF-8, 공백, 숫자 표기까지
복원하며 출력 경로는 반드시 새 디렉터리여야 한다.

```js
const pin = await writeEvidenceArchiveFromJsonFile({
  directory: absoluteNewDirectory, inputPath: absoluteJsonGzip, encoding: 'gzip',
});
const selected = await readEvidenceArchive({
  directory: absoluteNewDirectory, expectedManifestSha256: pin.sha256,
  selectedTopLevel: ['summary', 'nextcycle_route'],
});
```

외부 출처와 묶어 검증할 때는 보관한 `pin.sha256`을 반드시 전달한다.
`iterateEvidenceArchive`는 끝까지 읽어야 최종 원문 SHA 검산이 끝난다.
누락·변조·경로 이탈·상한 초과는 실패하며 부분 출력을 성공으로 승격하지 않는다.
고정 상한은 원문/인코딩 각512MiB, 압축 저장128MiB이며 호출자는 낮출 수만 있다.

460,929,359바이트 저장 자료 실측에서 인코딩은218,113,057바이트,
실제 보관은19,259,449바이트, peak RSS는 약310MB였다. 작성33.21초,
원문 복원34.21초, 선택 필드 읽기29.92초였으며 **실행시간 개선은 주장하지 않는다**.
메모리가 충분한 기존 빠른 JSON 검산을 대체하지 않는 선택 기능이고,
어떤 방식도 게임 진행·원본 대조·픽셀 일치의 추가 증거가 되지는 않는다.

### 고정 원본 전체 경로의 읽기 전용 타이머 관측 (역사적 메모)

2026-10-02의 외부 드라이브 기반 타이머 관측 wrapper와 그 Python 테스트는
퇴역했다. 해당 외부 디렉터리는 더 이상 존재하지 않으며, 런타임·빌드·활성
감사 경로에 대한 의존도 없었다. 정식(clock parity) 검증은 현재 활성 JS
스위트(예: `tests/unit/audit/audit-rop1-fast-p1.test.js`)가 담당한다.

### 미니게임6 오답·재진입·정답의 같은 세션 검사

두 번째 회차의 기존169개 행은 유지하면서 마지막 미니게임6에서
원본의 `000` 오답3키 → 방25 복귀 → 포인터1회와 실제 대화 확인6회 →
새 미니게임 인스턴스 → `415` 정답15키 → 방25 복귀를 검사한다.
재진입 입력은 실제 화면의 입력 대상을 통해 전달하며, 방 복귀를
기다리는 동안 임의의 키나 고정 시간 패딩을 삽입하지 않는다.

`id6_history`는 두 시도와 중간 전환을 별도로 보존한다.
`verifyNormalSecondCycleId6OwnerHistory`는 실제 호스트의 생성·해제 기록,
입력 전달 기록과 같은 세션·서로 다른 세대·결과·방 상태를 교차 검사한다.
검사 실패는 기록을 보존하고 중단하며 자동 재시도하지 않는다.
합성 입력 모형을 사용하는 회귀의 통과는 실제 경로 실행이나 픽셀 일치가
아니다. 실제 실행을 새 소스 봉인으로 수행하고 원본 증거와 대조해야 한다.
