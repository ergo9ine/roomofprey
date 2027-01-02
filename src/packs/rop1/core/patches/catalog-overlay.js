// @ts-check
/**
 * Pack 1 declarative catalog text overlay table (E2 G3 / E4 S5).
 *
 * Extracted verbatim from `src/resources/catalogs.js` (groups 0, 1, 5, 6 and
 * `t/RTGM`). Shipped `public/assets/catalogs.json` rows remain byte-equal to
 * the APK VFS; in `'strict-original'` mode every getter returns the raw native
 * string verbatim, and in `'patched'` mode these declarative rules apply the
 * approved Pack 1 wording/spelling/spacing corrections with `patchFired`
 * telemetry.
 *
 * Pure ES2022 data module: deeply frozen, zero DOM / Node / I/O dependencies.
 */

/**
 * @typedef {object} CatalogReplacement
 * @property {string} from
 * @property {string} to
 * @property {string} approvedId
 */

/**
 * @typedef {object} CatalogExact
 * @property {string} source
 * @property {string} target
 * @property {string} approvedId
 */

/**
 * @typedef {object} CatalogRuleOptions
 * @property {CatalogExact | null} [exact]
 * @property {readonly CatalogReplacement[] | null} [replacements]
 */

/**
 * @typedef {object} CatalogRule
 * @property {number | string} group
 * @property {string} field
 * @property {number} id
 * @property {string} approvedId
 * @property {CatalogExact | null} exact
 * @property {readonly CatalogReplacement[] | null} replacements
 */

/**
 * @param {string} from
 * @param {string} to
 * @param {string} approvedId
 * @returns {Readonly<CatalogReplacement>}
 */
const rep = (from, to, approvedId) => Object.freeze({ from, to, approvedId });
/**
 * @param {string} source
 * @param {string} target
 * @param {string} approvedId
 * @returns {Readonly<CatalogExact>}
 */
const ex = (source, target, approvedId) => Object.freeze({ source, target, approvedId });
/**
 * @param {number | string} group
 * @param {string} field
 * @param {number} id
 * @param {string} approvedId
 * @param {CatalogRuleOptions} [options]
 * @returns {Readonly<CatalogRule>}
 */
const rule = (group, field, id, approvedId, { exact = null, replacements = null } = {}) => Object.freeze({
  group,
  field,
  id,
  approvedId,
  exact,
  replacements: replacements ? Object.freeze(replacements) : null,
});

export const CATALOG_OVERLAYS = Object.freeze([
  // --- Group 0 items: name (ItemData_getName 0x4a8cc) ---
  // Approved ROP1-B318 (S20-04): the APK ItemData_getName 0x4a8cc serves the shipped i/RDI0 rows verbatim, so items 49, 50 read '리모콘'; the port serves '리모컨' for those rows only.
  // Approved ROP1-B335 (S11-R30-03): the APK ItemData_getName 0x4a8cc serves i/RDI0 rows 6, 7, 11, 16 '초바른 장갑', '이빠진 톱', '치약바른 칫솔', '빈상자' verbatim against the game's own '이 빠진' and '빈 상자' spacing; the port serves '초 바른 장갑', '이 빠진 톱', '치약 바른 칫솔', '빈 상자' for those rows only.
  rule(0, 'name', 6, 'ROP1-B335', { replacements: [rep('초바른 장갑', '초 바른 장갑', 'ROP1-B335')] }),
  rule(0, 'name', 7, 'ROP1-B335', { replacements: [rep('이빠진 톱', '이 빠진 톱', 'ROP1-B335')] }),
  rule(0, 'name', 11, 'ROP1-B335', { replacements: [rep('치약바른 칫솔', '치약 바른 칫솔', 'ROP1-B335')] }),
  rule(0, 'name', 16, 'ROP1-B335', { replacements: [rep('빈상자', '빈 상자', 'ROP1-B335')] }),
  // Approved ROP1-B372 (S20-V05): the APK serves the shipped spelling verbatim via CSV_getText 0x4a7a4; the port serves the standard spelling for that row only (비닐뭉치->비닐 뭉치).
  rule(0, 'name', 47, 'ROP1-B372', { exact: ex('비닐뭉치', '비닐 뭉치', 'ROP1-B372') }),
  rule(0, 'name', 49, 'ROP1-B318', { replacements: [rep('리모콘', '리모컨', 'ROP1-B318')] }),
  rule(0, 'name', 50, 'ROP1-B318', { replacements: [rep('리모콘', '리모컨', 'ROP1-B318')] }),

  // --- Group 0 items: dsc (ItemData_getDsc 0x4a8b8) ---
  // Approved ROP1-B318 (S20-04): the APK ItemData_getDsc 0x4a8b8 serves the shipped i/RDI0 rows verbatim, so item 48 reads '리모콘'; the port serves '리모컨' for that row only.
  // Approved ROP1-B334 (S11-R30-02): the APK ItemData_getDsc 0x4a8b8 serves i/RDI0 row 16 '쇠막대를 분해하고 남은 상자' verbatim, saying the rod was disassembled while the rod is itself a recipe output; the port serves '쇠막대를 꺼내고 남은 상자' for that row only.
  // Approved ROP1-B335 (S11-R30-03): the APK ItemData_getDsc 0x4a8b8 serves i/RDI0 row 7 '오래되어 이빠진 톱' and rows 67, 68 '붉은빛깔이 돈다' / '푸른빛깔이 돈다' verbatim; the port serves '오래되어 이 빠진 톱', '붉은 빛깔이 돈다', '푸른 빛깔이 돈다' for those rows only.
  rule(0, 'dsc', 7, 'ROP1-B335', { replacements: [rep('이빠진', '이 빠진', 'ROP1-B335')] }),
  rule(0, 'dsc', 16, 'ROP1-B334', { replacements: [rep('쇠막대를 분해하고 남은 상자', '쇠막대를 꺼내고 남은 상자', 'ROP1-B334')] }),
  // Approved ROP1-B372 (S20-V05): the APK serves the shipped spelling verbatim via CSV_getText 0x4a7a4; the port serves the standard spelling for that row only (비닐뭉치->비닐 뭉치).
  rule(0, 'dsc', 48, 'ROP1-B318 + ROP1-B372', {
    exact: ex('리모콘을 꺼내고 남은 비닐뭉치', '리모컨을 꺼내고 남은 비닐 뭉치', 'ROP1-B318 + ROP1-B372'),
    replacements: [rep('리모콘', '리모컨', 'ROP1-B318')],
  }),
  rule(0, 'dsc', 67, 'ROP1-B335', { replacements: [rep('붉은빛깔이', '붉은 빛깔이', 'ROP1-B335')] }),
  rule(0, 'dsc', 68, 'ROP1-B335', { replacements: [rep('푸른빛깔이', '푸른 빛깔이', 'ROP1-B335')] }),

  // --- Group 1 endings: outline (EndData_getOutline 0x4a818) ---
  // Approved ROP1-B339 (S12-V01): the APK EndData_getOutline 0x4a818 serves endings 7, 11 '팀웍' verbatim (standard 팀워크); the port serves '팀워크' for those rows only.
  // Approved ROP1-B345 (S17-V02): the APK EndData_getOutline 0x4a818 serves ending 12 '헛된 시간낭비' verbatim (standard 시간 낭비); the port serves '헛된 시간 낭비' for that row only.
  rule(1, 'outline', 7, 'ROP1-B339', { replacements: [rep('팀웍', '팀워크', 'ROP1-B339')] }),
  rule(1, 'outline', 11, 'ROP1-B339', { replacements: [rep('팀웍', '팀워크', 'ROP1-B339')] }),
  rule(1, 'outline', 12, 'ROP1-B345', { replacements: [rep('시간낭비', '시간 낭비', 'ROP1-B345')] }),

  // --- Group 1 endings: dsc (EndData_getDsc 0x4a804) ---
  // Approved ROP1-B264 (S11-V02): the APK EndData_getDsc 0x4a804 serves the shipped i/RDI1 rows verbatim, so endings 14, 15 show two typos; the port serves the corrected wording for those rows only.
  // Approved ROP1-B319 (S20-05): the APK EndData_getDsc 0x4a804 serves ending 1 '두번째' verbatim; the port serves '두 번째' for that row only.
  // Approved ROP1-B337 (S12-01): the APK EndData_getDsc 0x4a804 serves ending 10 '격양될수록' / '격양된' verbatim (standard 격앙); the port serves '격앙될수록' / '격앙된' for that row only.
  // Approved ROP1-B338 (S12-02): the APK EndData_getDsc 0x4a804 serves ending 7 '안된다' verbatim (prohibitive 안 된다) and ending 10 '상처입히는' verbatim; the port serves '안 된다' and '상처 입히는' for those rows only.
  // Approved ROP1-B345 (S17-V02): the APK EndData_getDsc 0x4a804 serves ending 12 '시간낭비' verbatim (standard 시간 낭비); the port serves '시간 낭비' for that row only.
  rule(1, 'dsc', 1, 'ROP1-B319', { replacements: [rep('두번째', '두 번째', 'ROP1-B319')] }),
  rule(1, 'dsc', 7, 'ROP1-B338', { replacements: [rep('안된다', '안 된다', 'ROP1-B338')] }),
  rule(1, 'dsc', 10, 'ROP1-B337 + ROP1-B338', {
    replacements: [
      rep('격양될수록', '격앙될수록', 'ROP1-B337'),
      rep('격양된', '격앙된', 'ROP1-B337'),
      rep('상처입히는', '상처 입히는', 'ROP1-B338'),
    ],
  }),
  rule(1, 'dsc', 12, 'ROP1-B345', { replacements: [rep('시간낭비', '시간 낭비', 'ROP1-B345')] }),
  rule(1, 'dsc', 14, 'ROP1-B264', { replacements: [rep('위기를 해쳐 나가는', '위기를 헤쳐 나가는', 'ROP1-B264')] }),
  rule(1, 'dsc', 15, 'ROP1-B264', { replacements: [rep('당신의 눈에 보인 마지막으로 보인 사람은', '당신의 눈에 마지막으로 보인 사람은', 'ROP1-B264')] }),

  // --- Group 5 character notes: dsc (CharListInfo_getDsc 0x4a868) ---
  // Approved ROP1-B318 (S20-04): the APK CharListInfo_getDsc 0x4a868 serves the shipped i/RDI5 rows verbatim, so rows 17, 18 read '알콜'; the port serves '알코올' for those rows only.
  // Approved ROP1-B336 (S11-V01): the APK CharListInfo_getDsc 0x4a868 serves i/RDI5 row 11 '둘째딸' and rows 12, 22 '천정' verbatim against the game's own '둘째 딸' (keyword 67) and standard '천장'; the port serves '둘째 딸' and '천장' for those rows only.
  rule(5, 'dsc', 11, 'ROP1-B336', { replacements: [rep('둘째딸', '둘째 딸', 'ROP1-B336')] }),
  rule(5, 'dsc', 12, 'ROP1-B336', { replacements: [rep('천정', '천장', 'ROP1-B336')] }),
  // Approved ROP1-B372 (S20-V05): the APK serves the shipped spelling verbatim via CSV_getText 0x4a7a4; the port serves the standard spelling for that row only (알코올냄새->알코올 냄새).
  rule(5, 'dsc', 17, 'ROP1-B318 + ROP1-B372', {
    exact: ex('알콜냄새 나는 방 안에서 목이 졸려 질식사.', '알코올 냄새 나는 방 안에서 목이 졸려 질식사.', 'ROP1-B318 + ROP1-B372'),
    replacements: [rep('알콜', '알코올', 'ROP1-B318')],
  }),
  rule(5, 'dsc', 18, 'ROP1-B318', { replacements: [rep('알콜', '알코올', 'ROP1-B318')] }),
  rule(5, 'dsc', 22, 'ROP1-B336', { replacements: [rep('천정', '천장', 'ROP1-B336')] }),

  // --- Group 6 keywords: subject (KeywordData_getSubject 0x4a854) ---
  // Approved ROP1-B319 (S20-05): the APK KeywordData_getSubject 0x4a854 serves keyword 42 '두사람' verbatim; the port serves '두 사람' (heading follows the corrected subject).
  // Approved ROP1-B336 (S11-V01): the APK KeywordData_getSubject 0x4a854 serves keywords 14, 69 '낙서뒤 단어', '벽의 긁힌자국' verbatim against the game's own '긁힌 자국' spacing; the port serves '낙서 뒤 단어', '벽의 긁힌 자국' for those rows only (heading follows the corrected subject).
  rule(6, 'subject', 14, 'ROP1-B336', { replacements: [rep('낙서뒤 단어', '낙서 뒤 단어', 'ROP1-B336')] }),
  rule(6, 'subject', 42, 'ROP1-B319', { replacements: [rep('두사람', '두 사람', 'ROP1-B319')] }),
  rule(6, 'subject', 69, 'ROP1-B336', { replacements: [rep('벽의 긁힌자국', '벽의 긁힌 자국', 'ROP1-B336')] }),

  // --- Group 6 keywords: dsc (KeywordData_getDsc 0x4a840) ---
  // Approved ROP1-B263 (S11-V01): the APK KeywordData_getDsc 0x4a840 serves the shipped i/RDI6_touch rows verbatim, so keywords 13, 27, 52, 65, 67, 73 show six misspellings; the port serves the corrected words for those rows only.
  // Approved ROP1-B265 (S11-V03): the APK draws keyword 38/54/79 page headings with a different spelling than the list/popup names; the port heads those pages with the list/popup name.
  // Approved ROP1-B321 (S20-07): the APK KeywordData_getDsc 0x4a840 serves keyword 0 '이 곳' verbatim; the port serves '이곳' for that row only.
  rule(6, 'dsc', 0, 'ROP1-B321', { replacements: [rep('이 곳', '이곳', 'ROP1-B321')] }),
  // Approved ROP1-B338 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 1 '알고있다는' verbatim (보조용언 -고 있다 is always spaced); the port serves '알고 있다는' for that row only.
  rule(6, 'dsc', 1, 'ROP1-B338', { replacements: [rep('알고있다는', '알고 있다는', 'ROP1-B338')] }),
  // Approved ROP1-B320 (S20-06): the APK KeywordData_getDsc 0x4a840 serves keywords 5/43/74/75 split '듯 하다' forms verbatim; the port serves the joined '듯하다' forms for those rows only.
  rule(6, 'dsc', 5, 'ROP1-B320', { replacements: [rep('듯 하다', '듯하다', 'ROP1-B320')] }),
  // Approved ROP1-B311 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 6 '전환할때는' verbatim; the port serves '전환할 때는' for that row only.
  rule(6, 'dsc', 6, 'ROP1-B311', { replacements: [rep('전환할때는', '전환할 때는', 'ROP1-B311')] }),
  // Approved ROP1-B319 (S20-05): the APK KeywordData_getDsc 0x4a840 serves keyword 8 '진행중인' verbatim; the port serves '진행 중인' for that row only.
  // Approved ROP1-B388 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 8 '단 한번이라도' verbatim; the port serves '단 한 번이라도' for that row only.
  rule(6, 'dsc', 8, 'ROP1-B319 + ROP1-B388', {
    replacements: [
      rep('진행중인', '진행 중인', 'ROP1-B319'),
      rep('단 한번이라도', '단 한 번이라도', 'ROP1-B388'),
    ],
  }),
  // Approved ROP1-B337 (S12-01): the APK KeywordData_getDsc 0x4a840 serves keyword 9 '아래부분' verbatim (standard 아랫부분); the port serves '아랫부분' for that row only.
  rule(6, 'dsc', 9, 'ROP1-B337', { replacements: [rep('아래부분', '아랫부분', 'ROP1-B337')] }),
  rule(6, 'dsc', 13, 'ROP1-B263', { replacements: [rep('벗기가나', '벗기거나', 'ROP1-B263')] }),
  // Approved ROP1-B336 (S11-V01): the APK KeywordData_getDsc 0x4a840 serves keyword 14 heading '낙서뒤 단어' verbatim; the port serves '낙서 뒤 단어' for that row only (heading follows the corrected subject).
  rule(6, 'dsc', 14, 'ROP1-B336', { replacements: [rep('낙서뒤 단어', '낙서 뒤 단어', 'ROP1-B336')] }),
  // Approved ROP1-B338 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 16 '방안으로' verbatim (방 안); the port serves '방 안으로' for that row only.
  rule(6, 'dsc', 16, 'ROP1-B338', { replacements: [rep('방안으로', '방 안으로', 'ROP1-B338')] }),
  // Approved ROP1-B301 (S20-02): the APK KeywordData_getDsc 0x4a840 serves keyword 17/49 '여러가지' verbatim; the port serves '여러 가지' for those rows only.
  // Approved ROP1-B320 (S20-06): the APK KeywordData_getDsc 0x4a840 serves keyword 17 '듯 하다' verbatim; the port serves '듯하다' for that row only.
  // Approved ROP1-B338 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 17 '질나쁜' verbatim; the port serves '질 나쁜' for that row only.
  // Approved ROP1-B390 (S12-04): the APK KeywordData_getDsc 0x4a840 serves keyword 17 '서류뭉치에' verbatim; the port serves '서류 뭉치에' for that row only.
  rule(6, 'dsc', 17, 'ROP1-B301 + ROP1-B320 + ROP1-B338 + ROP1-B390', {
    replacements: [
      rep('여러가지', '여러 가지', 'ROP1-B301'),
      rep('듯 하다', '듯하다', 'ROP1-B320'),
      rep('질나쁜', '질 나쁜', 'ROP1-B338'),
      rep('서류뭉치에', '서류 뭉치에', 'ROP1-B390'),
    ],
  }),
  // Approved ROP1-B371 (S20-V04): the APK serves the shipped spelling verbatim via CSV_getText 0x4a7a4; the port serves the standard spelling for that row only (내리는데까진->내리는 데까진).
  rule(6, 'dsc', 21, 'ROP1-B371', {
    exact: ex(
      '}스위치 고정;[5층 창고]&;장치에 막대를 꽂아 내리는데까진 되었지만 손을 떼면 자동으로 오프되어 버린다. 가진 것 중에 스위치를 지탱할만한 무언가가 없을까?',
      '}스위치 고정;[5층 창고]&;장치에 막대를 꽂아 내리는 데까진 되었지만 손을 떼면 자동으로 오프되어 버린다. 가진 것 중에 스위치를 지탱할만한 무언가가 없을까?',
      'ROP1-B371',
    ),
  }),
  // Approved ROP1-B338 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 22 '불꺼진' verbatim; the port serves '불 꺼진' for that row only.
  rule(6, 'dsc', 22, 'ROP1-B338', { replacements: [rep('불꺼진', '불 꺼진', 'ROP1-B338')] }),
  // Approved ROP1-B396 (S09-04): the APK KeywordData_getDsc 0x4a840 serves keyword 23 '음이라고' verbatim; the port serves '[음]이라고' for that row only.
  rule(6, 'dsc', 23, 'ROP1-B396', { replacements: [rep('음이라고', '[음]이라고', 'ROP1-B396')] }),
  // Approved ROP1-B322 (S20-08): the APK KeywordData_getDsc 0x4a840 serves keyword 27 '장대같은' verbatim; the port serves '장대 같은' for that row only.
  // Approved ROP1-B338 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 27 '방안에서' verbatim; the port serves '방 안에서' for that row only.
  rule(6, 'dsc', 27, 'ROP1-B263 + ROP1-B322 + ROP1-B338', {
    replacements: [
      rep('발견했. 손이', '발견했다. 손이', 'ROP1-B263'),
      rep('장대같은', '장대 같은', 'ROP1-B322'),
      rep('방안에서', '방 안에서', 'ROP1-B338'),
    ],
  }),
  // Approved ROP1-B371 (S20-V04): the APK serves the shipped spelling verbatim via CSV_getText 0x4a7a4; the port serves the standard spelling for that row only ([그 일]때->[그 일] 때).
  rule(6, 'dsc', 30, 'ROP1-B371', {
    exact: ex(
      '}그날의 사건;[4층 침대방4]&;[그 일]때 승아를 구하다 한 아이를 놓치고 말았다. 직접 사인은 후송된 병원에서의 의료사고였지만 죄책감은 오래 남아 괴로운 시간을 보내야 했다.',
      '}그날의 사건;[4층 침대방4]&;[그 일] 때 승아를 구하다 한 아이를 놓치고 말았다. 직접 사인은 후송된 병원에서의 의료사고였지만 죄책감은 오래 남아 괴로운 시간을 보내야 했다.',
      'ROP1-B371',
    ),
  }),
  // Approved ROP1-B390 (S12-04): the APK KeywordData_getDsc 0x4a840 serves keyword 31 '다음날' verbatim; the port serves '다음 날' for that row only.
  rule(6, 'dsc', 31, 'ROP1-B390', { replacements: [rep('다음날', '다음 날', 'ROP1-B390')] }),
  // Approved ROP1-B388 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 34 '취침전' verbatim; the port serves '취침 전' for that row only.
  rule(6, 'dsc', 34, 'ROP1-B388', { replacements: [rep('취침전', '취침 전', 'ROP1-B388')] }),
  rule(6, 'dsc', 38, 'ROP1-B265', { replacements: [rep('}움직인 작은 방;', '}움직인 작은방;', 'ROP1-B265')] }),
  // Approved ROP1-B321 (S20-07): the APK KeywordData_getDsc 0x4a840 serves keyword 39 '한 쪽' verbatim; the port serves '한쪽' for that row only.
  rule(6, 'dsc', 39, 'ROP1-B321', { replacements: [rep('한 쪽', '한쪽', 'ROP1-B321')] }),
  // Approved ROP1-B319 (S20-05): the APK KeywordData_getDsc 0x4a840 serves keyword 42 '두사람' verbatim; the port serves '두 사람' (heading follows the corrected subject).
  // Approved ROP1-B336 (S11-V01): the APK KeywordData_getDsc 0x4a840 serves keyword 42 '천정' verbatim for the falling ceiling; the port serves '천장' for that row only.
  rule(6, 'dsc', 42, 'ROP1-B319 + ROP1-B336', {
    replacements: [
      rep('두사람', '두 사람', 'ROP1-B319'),
      rep('천정', '천장', 'ROP1-B336'),
    ],
  }),
  rule(6, 'dsc', 43, 'ROP1-B320', { replacements: [rep('듯 한데', '듯한데', 'ROP1-B320')] }),
  // Approved ROP1-B310 (S12-01): the APK KeywordData_getDsc 0x4a840 serves keyword 45 '[2층 샤워장]' verbatim; the port serves '[2층 샤워실]' and '2층 샤워실을' for that row only.
  // Approved ROP1-B389 (S12-03): the APK KeywordData_getDsc 0x4a840 serves keyword 45 '빠져 나갈' verbatim; the port serves '빠져나갈' for that row only.
  rule(6, 'dsc', 45, 'ROP1-B310 + ROP1-B389', {
    replacements: [
      rep('[2층 샤워장]', '[2층 샤워실]', 'ROP1-B310'),
      rep('2층 샤워장을', '2층 샤워실을', 'ROP1-B310'),
      rep('빠져 나갈', '빠져나갈', 'ROP1-B389'),
    ],
  }),
  // Approved ROP1-B294 (S19-04): the APK KeywordData_getDsc 0x4a840 serves keyword 47's i/RDI6_touch text verbatim, naming '[2회차 재시작]'; the port serves '[2회차 재도전]' like the drawn menu item.
  // Approved ROP1-B321 (S20-07): the APK KeywordData_getDsc 0x4a840 serves keyword 47 '이 곳' verbatim; the port serves '이곳' for that row only.
  rule(6, 'dsc', 47, 'ROP1-B294 + ROP1-B321', {
    replacements: [
      rep('[2회차 재시작]', '[2회차 재도전]', 'ROP1-B294'),
      rep('이 곳', '이곳', 'ROP1-B321'),
    ],
  }),
  // Approved ROP1-B310 (S12-01): the APK KeywordData_getDsc 0x4a840 serves keyword 48 '[5층 시작의관]' verbatim; the port serves '[5층 시작의 관]' for that row only.
  // Approved ROP1-B320 (S20-06): the APK KeywordData_getDsc 0x4a840 serves keyword 48 '듯 하다' verbatim; the port serves '듯하다' for that row only.
  rule(6, 'dsc', 48, 'ROP1-B310 + ROP1-B320', {
    replacements: [
      rep('[5층 시작의관]', '[5층 시작의 관]', 'ROP1-B310'),
      rep('듯 하다', '듯하다', 'ROP1-B320'),
    ],
  }),
  rule(6, 'dsc', 49, 'ROP1-B301', { replacements: [rep('여러가지', '여러 가지', 'ROP1-B301')] }),
  // Approved ROP1-B364 (S20-03): the APK serves the shipped spelling verbatim via CSV_getText 0x4a7a4; the port serves the standard spelling for that row only (몇달간->몇 달간).
  rule(6, 'dsc', 50, 'ROP1-B364', {
    exact: ex(
      '}주환의 근황;[5층 복도]&;주환씨는 지난 몇달간 진행하던 일의 마무리를 짓지 못한 채 이곳으로 왔다고 한다. 그 때문인지 다급하게 서두르는 듯한 느낌도 든다.',
      '}주환의 근황;[5층 복도]&;주환씨는 지난 몇 달간 진행하던 일의 마무리를 짓지 못한 채 이곳으로 왔다고 한다. 그 때문인지 다급하게 서두르는 듯한 느낌도 든다.',
      'ROP1-B364',
    ),
  }),
  // Approved ROP1-B388 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 51 '어긋난데다' verbatim; the port serves '어긋난 데다' for that row only.
  rule(6, 'dsc', 51, 'ROP1-B388', { replacements: [rep('어긋난데다', '어긋난 데다', 'ROP1-B388')] }),
  rule(6, 'dsc', 52, 'ROP1-B263', { replacements: [rep('웬지', '왠지', 'ROP1-B263')] }),
  rule(6, 'dsc', 54, 'ROP1-B265', { replacements: [rep('}지애의 비밀;', '}지애의 비밀?;', 'ROP1-B265')] }),
  // Approved ROP1-B390 (S12-04): the APK KeywordData_getDsc 0x4a840 serves keyword 56 '단독행동을' verbatim; the port serves '단독 행동을' for that row only.
  rule(6, 'dsc', 56, 'ROP1-B390', { replacements: [rep('단독행동을', '단독 행동을', 'ROP1-B390')] }),
  // Approved ROP1-B311 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 62 '해 줄것을' verbatim; the port serves '해 줄 것을' for that row only.
  rule(6, 'dsc', 62, 'ROP1-B311', { replacements: [rep('해 줄것을', '해 줄 것을', 'ROP1-B311')] }),
  // Approved ROP1-B318 (S20-04): the APK KeywordData_getDsc 0x4a840 serves keyword 64 '알콜중독' verbatim (reachable in the port via ROP1-B126); the port serves '알코올중독' for that row only.
  // Approved ROP1-B389 (S12-03): the APK KeywordData_getDsc 0x4a840 serves keyword 64 '그만 두었을' verbatim; the port serves '그만두었을' for that row only.
  // Approved ROP1-B391 (S12-V01): the APK KeywordData_getDsc 0x4a840 serves keyword 64 '오래 전에' verbatim; the port serves '오래전에' for that row only.
  rule(6, 'dsc', 64, 'ROP1-B318 + ROP1-B389 + ROP1-B391', {
    replacements: [
      rep('알콜중독', '알코올중독', 'ROP1-B318'),
      rep('그만 두었을', '그만두었을', 'ROP1-B389'),
      rep('오래 전에', '오래전에', 'ROP1-B391'),
    ],
  }),
  // Approved ROP1-B389 (S12-03): the APK KeywordData_getDsc 0x4a840 serves keyword 65 '화이트 보드' verbatim; the port serves '화이트보드' for that row only.
  rule(6, 'dsc', 65, 'ROP1-B263 + ROP1-B389', {
    replacements: [
      rep('웬지', '왠지', 'ROP1-B263'),
      rep('화이트 보드', '화이트보드', 'ROP1-B389'),
    ],
  }),
  // Approved ROP1-B339 (S12-V01): the APK KeywordData_getDsc 0x4a840 serves keyword 66 '브랜드샵' verbatim (standard 브랜드숍); the port serves '브랜드숍' for that row only.
  rule(6, 'dsc', 66, 'ROP1-B339', { replacements: [rep('브랜드샵', '브랜드숍', 'ROP1-B339')] }),
  rule(6, 'dsc', 67, 'ROP1-B263', { replacements: [rep('웬지', '왠지', 'ROP1-B263')] }),
  // Approved ROP1-B310 (S12-01): the APK KeywordData_getDsc 0x4a840 serves keyword 68 '[3층 작은방]' verbatim; the port serves '[3층 회전하는방]' for that row only.
  rule(6, 'dsc', 68, 'ROP1-B310', { replacements: [rep('[3층 작은방]', '[3층 회전하는방]', 'ROP1-B310')] }),
  // Approved ROP1-B307 (S20-V03): the APK KeywordData_getDsc 0x4a840 serves keyword 69 '아랫쪽' verbatim; the port serves '아래쪽' for that row only.
  // Approved ROP1-B310 (S12-01): the APK KeywordData_getDsc 0x4a840 serves keyword 69 '[3층 작은방]' verbatim; the port serves '[3층 회전하는방]' for that row only.
  // Approved ROP1-B336 (S11-V01): the APK KeywordData_getDsc 0x4a840 serves keyword 69 heading '벽의 긁힌자국' and '천정' verbatim; the port serves '벽의 긁힌 자국' (heading follows the corrected subject) and '천장' for that row only.
  rule(6, 'dsc', 69, 'ROP1-B307 + ROP1-B310 + ROP1-B336', {
    replacements: [
      rep('아랫쪽', '아래쪽', 'ROP1-B307'),
      rep('[3층 작은방]', '[3층 회전하는방]', 'ROP1-B310'),
      rep('벽의 긁힌자국', '벽의 긁힌 자국', 'ROP1-B336'),
      rep('천정', '천장', 'ROP1-B336'),
    ],
  }),
  // Approved ROP1-B371 (S20-V04): the APK serves the shipped spelling verbatim via CSV_getText 0x4a7a4; the port serves the standard spelling for that row only (범인[들]중의->범인[들] 중의).
  rule(6, 'dsc', 70, 'ROP1-B371', {
    exact: ex(
      '}의문의 시체;[3층 어항의방]&;주환씨와 유사한 최후를 맞은 안면훼손의 시체가 발견되었다. 무열씨는 범인[들]중의 하나일 것으로 추측하는데..',
      '}의문의 시체;[3층 어항의방]&;주환씨와 유사한 최후를 맞은 안면훼손의 시체가 발견되었다. 무열씨는 범인[들] 중의 하나일 것으로 추측하는데..',
      'ROP1-B371',
    ),
  }),
  rule(6, 'dsc', 73, 'ROP1-B263', { replacements: [rep('3층에 맡았던', '3층에서 맡았던', 'ROP1-B263')] }),
  // Approved ROP1-B388 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 74 '복도쪽으로' verbatim; the port serves '복도 쪽으로' for that row only.
  rule(6, 'dsc', 74, 'ROP1-B320 + ROP1-B388', {
    replacements: [
      rep('듯 하다', '듯하다', 'ROP1-B320'),
      rep('복도쪽으로', '복도 쪽으로', 'ROP1-B388'),
    ],
  }),
  // Approved ROP1-B366 (S20-05): the APK serves the shipped spelling verbatim via CSV_getText 0x4a7a4; the port serves the standard spelling for that row only (어둠속->어둠 속).
  // Approved ROP1-B388 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 75 '] 라고' verbatim; the port serves ']라고' for that row only.
  rule(6, 'dsc', 75, 'ROP1-B320 + ROP1-B366 + ROP1-B388', {
    exact: ex(
      '}벽의 글자;[1층 자동문의방]&;벽에는 [지나온 어둠속으로 돌아가라 - 검은 물 밑으로] 라고 쓰여 있었다. [지나온 어둠]은 2층을 말하는 듯 한데 [검은 물 밑으로]는 무엇일까?',
      '}벽의 글자;[1층 자동문의방]&;벽에는 [지나온 어둠 속으로 돌아가라 - 검은 물 밑으로]라고 쓰여 있었다. [지나온 어둠]은 2층을 말하는 듯한데 [검은 물 밑으로]는 무엇일까?',
      'ROP1-B320 + ROP1-B366 + ROP1-B388',
    ),
    replacements: [
      rep('듯 한데', '듯한데', 'ROP1-B320'),
      rep('] 라고', ']라고', 'ROP1-B388'),
    ],
  }),
  rule(6, 'dsc', 79, 'ROP1-B265', { replacements: [rep('}퀵 세이브;', '}퀵세이브;', 'ROP1-B265')] }),

  // --- t/RTGM generic UI table (getLinkedText 0x5dc44) ---
  // Approved ROP1-B335 (S11-R30-03): the APK serves t/RTGM entry 5 '빈슬롯' verbatim in the bag leaf empty-slot detail (drawDscBox 0x4adfc getLinkedText(0,5)); the port serves '빈 슬롯' for that entry only.
  // Approved ROP1-B381 (S08-02): the APK serves t/RTGM 0 '게임복귀', 3 '게임종료', 6 '아이템가방', 29 '저장중' and 30 '저장완료' verbatim (QuitMenu_drawBg 0x5bb48..0x5bb6c, QuikSave_OnMsgOpen 0x5b798..0x5b7a0 setPopupMsg(0,0x1d,0x50), QuitMenu_ProcessSave 0x5b910..0x5b91c setPopupMsg(0,0x1e,0x50), drawDscBox 0x4add8..0x4adf8 getLinkedText(0,6)); the port serves the spaced standard ('게임 복귀', '게임 종료', '아이템 가방', '저장 중', '저장 완료') for these entries only. The corrected strings keep their layout (popup 80px: 41/52px; quit rows 50x18: ink ends x115/116; detail box 218px).
  rule('rtgm', 'text', 0, 'ROP1-B381', { exact: ex('게임복귀', '게임 복귀', 'ROP1-B381') }),
  rule('rtgm', 'text', 3, 'ROP1-B381', { exact: ex('게임종료', '게임 종료', 'ROP1-B381') }),
  rule('rtgm', 'text', 5, 'ROP1-B335', { exact: ex('빈슬롯', '빈 슬롯', 'ROP1-B335') }),
  rule('rtgm', 'text', 6, 'ROP1-B381', { exact: ex('아이템가방', '아이템 가방', 'ROP1-B381') }),
  rule('rtgm', 'text', 29, 'ROP1-B381', { exact: ex('저장중', '저장 중', 'ROP1-B381') }),
  rule('rtgm', 'text', 30, 'ROP1-B381', { exact: ex('저장완료', '저장 완료', 'ROP1-B381') }),
]);
