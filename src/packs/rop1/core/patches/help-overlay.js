// @ts-check
/**
 * Pack 1 declarative help-text overlay table (`t/RTH_TOUCH`, VFS record 468).
 *
 * Restores `src/resources/native-help-text.js` to verbatim VFS record 468 bytes
 * (SHA-256 `0baac5849d6d918ec231c4265bd3d26b6218e917d4edc4abb9eb52c06d684870`).
 * In `'strict-original'` mode the raw bank strings are served unchanged; in
 * `'patched'` mode these six approved Pack 1 overrides apply when the entry's
 * raw text matches `source` verbatim.
 *
 * Pure ES2022 data module: deeply frozen, zero DOM / Node / I/O dependencies.
 */

export const HELP_OVERLAYS = Object.freeze([
  // Approved ROP1-B348 (S08-R32-01): the APK joins 게임진행방식; the port writes 게임 진행 방식.
  Object.freeze({
    id: 3,
    approvedId: 'ROP1-B348',
    source: '게임진행방식',
    target: '게임 진행 방식',
  }),
  // Approved ROP1-B22 (S08-02): the APK has duplicate 파일 in 인물파일파일; the port corrects it to 인물파일.
  // Approved ROP1-B254 (S08-Y03): the original key entries all read '$: ' followed by the action, but the map-touch entry has '\맵터치$:커서' with no space; the port writes '\맵터치$: 커서'.
  // Approved ROP1-B327 (S08-01): the APK joins 인물파일 and 키워드파일 and writes 아이템커서변경 joined on line 1 but spaced on line 2; the port spaces 인물 파일 and 키워드 파일, keeps 아이템커서 변경 joined because its space would make 19 lines/4 pages; the shipped line 3 is '인물파일파일' and the port removes the repeated 파일 as well as spacing it (S20-V01).
  // S20-V01: the APK serves '\아이콘3번째$: 인물파일파일' (doubled 파일) and the port serves '\아이콘3번째$: 인물 파일' (duplicate removed).
  // Approved ROP1-B348 (S08-R32-01): the APK joins 게임저장 / 미니맵보기 / 메뉴열기; the port writes 게임 저장, 미니맵 보기, 메뉴 열기.
  // Approved ROP1-B382 (S08-03): the APK joins 아이콘1번째..아이콘5번째, MAP아이콘 and MENU아이콘; the port writes the spaced standard ('아이콘 1번째'..'아이콘 5번째', 'MAP 아이콘', 'MENU 아이콘'); '맵터치' stays as an input name (like '확인키', ROP1-B348).
  Object.freeze({
    id: 9,
    approvedId: 'ROP1-B22 + ROP1-B254 + ROP1-B327 + ROP1-B348 + ROP1-B382',
    source: '\\아이콘1번째$: 일반/아이템커서변경;\\아이콘2번째$: 인벤토리 순서대로 아이템커서 변경;\\아이콘3번째$: 인물파일파일;\\아이콘4번째$: 키워드파일;\\아이콘5번째$: 게임저장;\\맵터치$:커서 이동/선택/조사/사용;\\MAP아이콘$: 미니맵보기;\\MENU아이콘$: 메뉴열기',
    target: '\\아이콘 1번째$: 일반/아이템커서변경;\\아이콘 2번째$: 인벤토리 순서대로 아이템커서 변경;\\아이콘 3번째$: 인물 파일;\\아이콘 4번째$: 키워드 파일;\\아이콘 5번째$: 게임 저장;\\맵터치$: 커서 이동/선택/조사/사용;\\MAP 아이콘$: 미니맵 보기;\\MENU 아이콘$: 메뉴 열기',
  }),
  // Approved ROP1-B288 (S08-02): the original '여러개의' joins the determiner; the port writes '여러 개의'.
  Object.freeze({
    id: 10,
    approvedId: 'ROP1-B288',
    source: '인벤토리에서 아이템을 선택하고 확인키를 누르면,;\\사용/조합/분해/전달$을 할 수 있습니다.;-\\사용$: 주인공 캐릭터가 아이템을 사용.;-\\조합$: 두 개의 아이템을 합쳐서 다른 아이템을 만들 수 있습니다.;-\\분해$: 하나의 아이템을 여러개의 아이템으로 분해합니다.;-\\전달$: 다른 사람이 아이템을 사용할 수 있게 합니다. 전달한 캐릭터의 이름이 화면 상단에 표시됩니다.',
    target: '인벤토리에서 아이템을 선택하고 확인키를 누르면,;\\사용/조합/분해/전달$을 할 수 있습니다.;-\\사용$: 주인공 캐릭터가 아이템을 사용.;-\\조합$: 두 개의 아이템을 합쳐서 다른 아이템을 만들 수 있습니다.;-\\분해$: 하나의 아이템을 여러 개의 아이템으로 분해합니다.;-\\전달$: 다른 사람이 아이템을 사용할 수 있게 합니다. 전달한 캐릭터의 이름이 화면 상단에 표시됩니다.',
  }),
  // Approved ROP1-B24 (S08-R3-02): the original multitasking help misspells KEY as KET; the port corrects KET to KEY.
  // Approved ROP1-B254 (S08-Y03): the original has a double space in '통화 중  또는'; the port writes a single space.
  // Approved ROP1-B313 (S08-01): the original '어플리케이션' is a non-standard loanword spelling; the port writes '애플리케이션'.
  Object.freeze({
    id: 12,
    approvedId: 'ROP1-B24 + ROP1-B254 + ROP1-B313',
    source: '멀티태스킹 지원 단말기에서는 통화 중  또는 멀티태스킹 KET 구동 시 어플리케이션이 일시 정지되지 않을 수 있습니다.',
    target: '멀티태스킹 지원 단말기에서는 통화 중 또는 멀티태스킹 KEY 구동 시 애플리케이션이 일시 정지되지 않을 수 있습니다.',
  }),
  // Approved ROP1-B241 (S20-V01): owner decisions 2026-11-13, contact e-mail replaced, telephone number removed,
  // homepage lines removed. APK bank3 entry 13 (HelpMenu_setText 0x499e8-0x49a18, body id topic+8) shows
  // '홈페이지 :'/'www.eamobile'/'.co.kr', '이메일 :'/'surpport@eamobile.co.kr' and '전화 :'/'02-559-8787';
  // the port's text layer shows only '이메일 :'/'nostalgic9ine@gmail.com' (one page, no scrollbar).
  Object.freeze({
    id: 13,
    approvedId: 'ROP1-B241',
    source: '홈페이지 :;www.eamobile;.co.kr;이메일 :;surpport@eamobile.co.kr;전화 :;02-559-8787',
    target: '이메일 :;nostalgic9ine@gmail.com',
  }),
  // Approved ROP1-B254 (S08-Y03): the original '발생 할 수' splits the verb; the port writes '발생할 수'.
  // Approved ROP1-B288 (S08-02): the original '여러가지' joins the noun; the port writes '여러 가지'.
  // Approved ROP1-B348 (S08-R32-01): the APK joins 강제종료; the port writes 강제 종료.
  Object.freeze({
    id: 15,
    approvedId: 'ROP1-B254 + ROP1-B288 + ROP1-B348',
    source: '핸드폰 번호 변경 시 복제 방지 인증의 오류로 게임 실행이 불가할 수 있습니다.;게임 중 강제종료를 하시면 세이브 데이터의 손실 등 여러가지 문제가 발생 할 수 있습니다.',
    target: '핸드폰 번호 변경 시 복제 방지 인증의 오류로 게임 실행이 불가할 수 있습니다.;게임 중 강제 종료를 하시면 세이브 데이터의 손실 등 여러 가지 문제가 발생할 수 있습니다.',
  }),
]);
