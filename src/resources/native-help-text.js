/**
 * Exact original help bank3 extraction (t/RTH_TOUCH, touch variant).
 *
 * Read-only APK evidence: VFS record 468, payload offset 3797871,
 * 1692 bytes, SHA256
 * 0baac5849d6d918ec231c4265bd3d26b6218e917d4edc4abb9eb52c06d684870.
 * Framing is the shared linked-text schema: u16LE total, u16LE count 16,
 * 16 absolute u16LE offsets, NUL-terminated CP949 strings.
 *
 * Titles are entries 0..7, bodies are entries 8..15 (body id = topic + 8).
 * Strings below are verbatim Unicode decodings from
 * `.analysis/opencode/native-menu-linked-text-inventory.json`, including
 * original `;` breaks, `\\`/`$`/`&` bitmap controls, `인물파일파일` and
 * `KET` wording, and the legacy contact/product text. They are source
 * content for the native help renderer only — not instructions to call a
 * number, visit a URL, or contact anyone. The help renderer must never
 * create actionable phone/network links from this text.
 *
 * Browser-safe/pure: no DOM, Audio, Buffer, process, or fs. All lookups
 * throw RangeError on out-of-range topics/ids instead of fabricating
 * content. Frozen on load.
 */

export const HELP_BANK_NAME = 't/RTH_TOUCH';
export const HELP_BANK_RECORD = 468;
export const HELP_BANK_OFFSET = 3797871;
export const HELP_BANK_SIZE = 1692;
export const HELP_BANK_SHA256 = '0baac5849d6d918ec231c4265bd3d26b6218e917d4edc4abb9eb52c06d684870';
export const HELP_TOPIC_COUNT = 8;
export const HELP_BODY_BASE_ID = 8;

const ENTRIES = Object.freeze([
  Object.freeze({ id: 0, byteOffset: 36, text: '검은 방' }),
  Object.freeze({ id: 1, byteOffset: 44, text: '기본 조작' }),
  Object.freeze({ id: 2, byteOffset: 54, text: '인벤토리' }),
  // Approved ROP1-B348 (S08-R32-01): the APK joins 게임진행방식; the port writes 게임 진행 방식.
  Object.freeze({ id: 3, byteOffset: 63, text: '게임 진행 방식' }),
  Object.freeze({ id: 4, byteOffset: 76, text: '멀티태스킹' }),
  Object.freeze({ id: 5, byteOffset: 87, text: '게임 문의' }),
  Object.freeze({ id: 6, byteOffset: 97, text: '제품 정보' }),
  Object.freeze({ id: 7, byteOffset: 107, text: '기타' }),
  Object.freeze({ id: 8, byteOffset: 112, text: '밀실을 조사하여 아이템과 힌트를 얻어 탈출하는 게임입니다.;모두를 초대한 범인의 정체와 사건의 전모를 밝혀내는 것이 최종 목표입니다.' }),
  // Approved ROP1-B254 (S08-Y03): the original key entries all read '$: ' followed by the action, but the map-touch entry has '\맵터치$:커서' with no space; the port writes '\맵터치$: 커서'.
  // Approved ROP1-B327 (S08-01): the APK joins 인물파일 and 키워드파일 and writes 아이템커서변경 joined on line 1 but spaced on line 2; the port spaces 인물 파일 and 키워드 파일, keeps 아이템커서 변경 joined because its space would make 19 lines/4 pages; the shipped line 3 is '인물파일파일' and the port removes the repeated 파일 as well as spacing it (S20-V01).
  // S20-V01: the APK serves '\아이콘3번째$: 인물파일파일' (doubled 파일) and the port serves '\아이콘3번째$: 인물 파일' (duplicate removed).
  // Approved ROP1-B348 (S08-R32-01): the APK joins 게임저장 / 미니맵보기 / 메뉴열기; the port writes 게임 저장, 미니맵 보기, 메뉴 열기.
  // Approved ROP1-B382 (S08-03): the APK joins 아이콘1번째..아이콘5번째, MAP아이콘 and MENU아이콘; the port writes the spaced standard ('아이콘 1번째'..'아이콘 5번째', 'MAP 아이콘', 'MENU 아이콘'); '맵터치' stays as an input name (like '확인키', ROP1-B348).
  Object.freeze({ id: 9, byteOffset: 243, text: '\\아이콘 1번째$: 일반/아이템커서변경;\\아이콘 2번째$: 인벤토리 순서대로 아이템커서 변경;\\아이콘 3번째$: 인물 파일;\\아이콘 4번째$: 키워드 파일;\\아이콘 5번째$: 게임 저장;\\맵터치$: 커서 이동/선택/조사/사용;\\MAP 아이콘$: 미니맵 보기;\\MENU 아이콘$: 메뉴 열기' }),
  // Approved ROP1-B288 (S08-02): the original '여러개의' joins the determiner; the port writes '여러 개의'.
  Object.freeze({ id: 10, byteOffset: 486, text: '인벤토리에서 아이템을 선택하고 확인키를 누르면,;\\사용/조합/분해/전달$을 할 수 있습니다.;-\\사용$: 주인공 캐릭터가 아이템을 사용.;-\\조합$: 두 개의 아이템을 합쳐서 다른 아이템을 만들 수 있습니다.;-\\분해$: 하나의 아이템을 여러 개의 아이템으로 분해합니다.;-\\전달$: 다른 사람이 아이템을 사용할 수 있게 합니다. 전달한 캐릭터의 이름이 화면 상단에 표시됩니다.' }),
  Object.freeze({ id: 11, byteOffset: 836, text: '-커서를 이동하며 방 안을 조사합니다.;-아이템과 키워드를 입수합니다.;-입수한 내용은 게임 내 메뉴에서 확인 가능합니다.;-지정된 장소에 적절한 아이템을 사용하여 조건이 만족되면 다음 이벤트가 발생합니다.;[진행의 힌트];-인물들과의 대화에서 단서가 나오기도 합니다.;-키워드에 유의하세요.;-아이템의 분해와 조합을 2회 이상 해야 하는 경우도 있습니다.' }),
  // Approved ROP1-B24 (S08-R3-02): the original multitasking help misspells KEY as KET; the port corrects KET to KEY.
  // Approved ROP1-B254 (S08-Y03): the original has a double space in '통화 중  또는'; the port writes a single space.
  // Approved ROP1-B313 (S08-01): the original '어플리케이션' is a non-standard loanword spelling; the port writes '애플리케이션'.
  Object.freeze({ id: 12, byteOffset: 1176, text: '멀티태스킹 지원 단말기에서는 통화 중 또는 멀티태스킹 KEY 구동 시 애플리케이션이 일시 정지되지 않을 수 있습니다.' }),
  // Approved ROP1-B241 (S20-V01): owner decisions 2026-11-13, contact e-mail replaced, telephone number removed,
  // homepage lines removed. APK bank3 entry 13 (HelpMenu_setText 0x499e8-0x49a18, body id topic+8) shows
  // '홈페이지 :'/'www.eamobile'/'.co.kr', '이메일 :'/'surpport@eamobile.co.kr' and '전화 :'/'02-559-8787';
  // the port's text layer shows only '이메일 :'/'nostalgic9ine@gmail.com' (one page, no scrollbar).
  Object.freeze({ id: 13, byteOffset: 1289, text: '이메일 :;nostalgic9ine@gmail.com' }),
  Object.freeze({ id: 14, byteOffset: 1372, text: '제명:;검은방-밀실탈출;이용등급:;전체이용가;등급분류일자:;2008.7.18;상호:일렉트로닉;아츠코리아(유);등급분류번호:;MO-080718-027;제작,배급업신고번호:1999-00001' }),
  // Approved ROP1-B254 (S08-Y03): the original '발생 할 수' splits the verb; the port writes '발생할 수'.
  // Approved ROP1-B288 (S08-02): the original '여러가지' joins the noun; the port writes '여러 가지'.
  // Approved ROP1-B348 (S08-R32-01): the APK joins 강제종료; the port writes 강제 종료.
  Object.freeze({ id: 15, byteOffset: 1529, text: '핸드폰 번호 변경 시 복제 방지 인증의 오류로 게임 실행이 불가할 수 있습니다.;게임 중 강제 종료를 하시면 세이브 데이터의 손실 등 여러 가지 문제가 발생할 수 있습니다.' }),
]);

function requireTopic(topic) {
  if (!Number.isInteger(topic) || topic < 0 || topic >= HELP_TOPIC_COUNT) {
    throw new RangeError(`native-help-text: bad topic ${String(topic)}`);
  }
  return topic;
}

function requireEntryId(id) {
  if (!Number.isInteger(id) || id < 0 || id >= ENTRIES.length) {
    throw new RangeError(`native-help-text: bad entry ${String(id)}`);
  }
  return id;
}

/** Raw bank entry by native id 0..15 (titles 0..7, bodies 8..15). */
export function getHelpEntry(id) {
  requireEntryId(id);
  return ENTRIES[id];
}

/** Raw entry text by native id. */
export function getHelpEntryText(id) {
  return getHelpEntry(id).text;
}

/** Exact original title for topic 0..7 (bank id = topic). */
export function getHelpTitle(topic) {
  requireTopic(topic);
  return ENTRIES[topic].text;
}

/** Exact original body for topic 0..7 (bank id = topic + 8). */
export function getHelpBody(topic) {
  requireTopic(topic);
  // Approved ROP1-B22 (S08-02): the APK has duplicate 파일 in 인물파일파일; the port corrects it to 인물파일.
  return ENTRIES[topic + HELP_BODY_BASE_ID].text;
}

/** Topic title/body pair with native bank ids and byte offsets. */
export function getHelpTopic(topic) {
  requireTopic(topic);
  const title = ENTRIES[topic];
  const body = ENTRIES[topic + HELP_BODY_BASE_ID];
  return Object.freeze({ topic, titleId: title.id, bodyId: body.id, title: title.text, body: body.text });
}

/** Full frozen bank (16 entries, provenance-checked shape). */
export function getHelpBank() {
  return ENTRIES;
}

/** Validate an externally supplied bank against exact entry count/ids. */
export function validateHelpBank(entries) {
  if (!Array.isArray(entries) || entries.length !== 16) {
    throw new Error('native-help-text: bank must hold exactly 16 entries');
  }
  entries.forEach((entry, index) => {
    if (!entry || entry.id !== index || typeof entry.text !== 'string') {
      throw new Error(`native-help-text: entry ${index} malformed`);
    }
  });
  return true;
}
